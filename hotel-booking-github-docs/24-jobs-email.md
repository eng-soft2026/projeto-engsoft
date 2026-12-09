# 24 — RabbitMQ, Jobs e E-mail

## RabbitMQ

RabbitMQ será utilizado para tarefas que não devem bloquear requests web.

## Exchanges e filas sugeridas

```text
app.events (exchange)
email.send
notifications.dispatch
refund.process
reservation.expiration
checkin.reminder
analytics.aggregate
media.cleanup
```

Para cada fila `X` existem `X.retry` (TTL de 30 minutos, com dead-letter exchange de volta para `X`) e `X.dlq`.

Topologia (`src/modules/jobs/topology.js`, declarada pelo publisher antes da primeira publicação em cada canal; idempotente):

- `app.events` é uma exchange `direct` durável; `X`, `X.retry` e `X.dlq` são filas duráveis ligadas a ela com a chave igual ao próprio nome;
- `X.retry` tem `x-message-ttl` de 1.800.000 ms, `x-dead-letter-exchange = app.events` e `x-dead-letter-routing-key = X`: a mensagem expirada volta para `X`;
- o job é publicado em `app.events` com chave `X` (`jobPublisher.publish(type, payload)`), em JSON persistente, e o publisher espera a confirmação do broker (confirm channel); o worker (BE-81) republica em `X.retry` ou `X.dlq`.

Responsabilidades:

- `reservation.expiration`: cancela reservas não pagas cujo `hold_expires_at` passou (o hold em si expira por TTL no Redis): `PENDING_PAYMENT`, ou `PARTIALLY_CANCELLED` quando os quartos restantes ainda estão `PENDING_PAYMENT`. Reserva e quartos pendentes viram `CANCELLED` (motivo "Prazo de pagamento expirado.", sem autor), até 100 por job, uma transação por reserva com a linha travada e atualização condicional ao status: reserva confirmada antes não é tocada. Depois do commit invalida o cache de disponibilidade e cancela no Stripe os pagamentos em aberto (sem nova tentativa: se falhar, o pagamento tardio é reembolsado pelo webhook, doc 12). Payload vazio;
- `notifications.dispatch`: recebe eventos de domínio (hotel, reserva e resposta de avaliação, doc 13), grava as notificações in-app e enfileira os e-mails; ids derivados do `jobId` tornam o job idempotente (`jobPublisher.publish(type, payload, { jobId })` aceita um `jobId` fixo);
- `checkin.reminder`: lembrete de check-in (RN066, RF097) para reservas `CONFIRMED` ou `PARTIALLY_CANCELLED` com quarto `CONFIRMED`, quando faltam até 48 h para o check-in (data + horário de check-in da unidade, fuso `America/Sao_Paulo`). Cria uma notificação in-app `CHECKIN_REMINDER` e enfileira o e-mail `CHECKIN_REMINDER`; os ids da notificação e do job de e-mail derivam do id da reserva, e reserva com a notificação já gravada é ignorada: um lembrete por reserva. Reserva confirmada a menos de 48 h recebe o lembrete na próxima varredura. Payload vazio;
- `media.cleanup`: remove do Cloudinary uploads órfãos de cadastros que falharam (assinados e nunca registrados, ou cujo `destroy` falhou depois de remover a linha). Lista pela Admin API (`resources`, tipo `upload`) as pastas `hotels/`, `units/`, `room-types/` (imagem) e `reviews/` (imagem e vídeo), até 20 páginas de 500 por pasta e tipo, e apaga o asset criado há mais de 24 h cujo `public_id` não está em `hotel_image`, `unit_image`, `room_type_image` ou `review_media`. `destroy` com `not found` conta como removido; falha de um `destroy` só vai para o log (a próxima execução tenta de novo); falha da listagem gera retry. Sem Cloudinary configurado o job não é publicado. Payload vazio;
- `refund.process`: payload `{ refundId }`, executa um reembolso no Stripe (regras no doc 12), `jobId` = id do reembolso; payload vazio (agendado) republica até 100 reembolsos `REQUESTED` há mais de 5 min (publicação perdida depois do commit);
- `analytics.aggregate`: uma vez por dia, consolida somente o dia civil anterior em `DAILY_METRIC` (fuso `America/Sao_Paulo`, sem processar o dia atual), com upsert idempotente; reconstrói contadores do Redis a partir do MySQL.

Na agregação diária, receita e contagens de reservas usam o check-in civil; ocupação usa as noites de hospedagem. Valores financeiros vêm dos itens da reserva. Reembolsos contam quando `REFUND.status = COMPLETED`, pelo dia de `updated_at`.

Cada job é registrado em `JOB_EXECUTION` e cada e-mail em `EMAIL_DELIVERY` (ver `25-database-model.md`).

## Retry

Política padrão:

```text
Tentativa 1
  ↓ falhou
aguardar 30 minutos
  ↓
Tentativa 2
  ↓ falhou
aguardar 30 minutos
  ↓
Tentativa 3
  ↓ falhou
DLQ
```

Implementar o atraso preferencialmente com retry queue com TTL de 30 minutos e dead-letter exchange.

Jobs deverão armazenar ou carregar:

```text
jobId
type
payload
attempt
correlationId
createdAt
```

O envelope é validado com Zod (`jobEnvelopeSchema` em `src/modules/jobs/job-publisher.js`): `jobId` UUID, `type` = nome da fila, `payload` objeto, `attempt` de 1 a 3, `correlationId` até 64 caracteres, `createdAt` ISO 8601.

`correlationId` é o `requestId` da requisição que publicou o job (`getCurrentRequestId()` de `src/lib/request-store.js`, doc 15); job publicado fora de uma requisição gera um UUID próprio.

## Worker

`npm run worker` (`src/workers/`) consome apenas as filas com handler registrado em `job-handlers.js`, uma mensagem por vez em cada fila. O handler é `{ type, payloadSchema, handle(payload, { jobId, attempt, correlationId }), sensitiveFields? }`; sem `payloadSchema` o registro é recusado.

| Situação | Destino | `JOB_EXECUTION.status` |
|---|---|---|
| Sucesso | ack | `COMPLETED` |
| Erro transitório na tentativa 1 ou 2 | `X.retry` com `attempt + 1` | `RETRY_SCHEDULED` |
| Erro na tentativa 3 | `X.dlq` | `DEAD_LETTERED` |
| `PermanentJobError` ou payload inválido | `X.dlq`, sem retry | `DEAD_LETTERED` (motivo em `last_error`) |
| Envelope inválido | `X.dlq`, conteúdo original | sem registro |
| Job já finalizado ou tentativa antiga | ack sem executar | não muda |

- Ordem: grava o status, republica com confirmação do broker e só então faz o ack. Uma mensagem reentregue (`redelivered`) com retry ou DLQ já gravado só é republicada. Uma queda durante o handler executa a mesma tentativa de novo: os handlers devem ser idempotentes.
- Falha de infraestrutura (MySQL ou broker) não consome tentativa: a mensagem volta para a fila após 5 s.
- `sensitiveFields` (caminhos como `data.token`) são mascarados em `JOB_EXECUTION.payload`, mas seguem na mensagem, inclusive em `X.retry` e `X.dlq`.
- DLQ: só `ADMIN` lista os jobs com erro (`GET /api/admin/jobs`, de `JOB_EXECUTION`) e reenfileira um job `DEAD_LETTERED` com motivo e auditoria (`POST /api/admin/jobs/:id/requeue`, doc 10): mesmo `jobId`, `attempt = 1`, registro `PENDING` com `attempts = 0`. Job com payload mascarado não é reenfileirado. Além do worker, só esse reenfileiramento escreve em `JOB_EXECUTION`.
- Sem conexão, o worker reconecta com espera de 1 s até 30 s. Em `SIGTERM`/`SIGINT`, para de consumir e espera os jobs em andamento por até 30 s.

### Observabilidade

- Log por transição com `jobId`, `type`, `attempt` e `correlationId`: sucesso `info` (`Job completed`), retry `warn` (`Job retry scheduled`), DLQ `error` (`Job dead-lettered` ou `Invalid job envelope dead-lettered`, com `deadLetterQueue`). Todo `level=error` com `deadLetterQueue` é o alerta de mensagem nova na DLQ.
- Métricas Prometheus: o worker conta `hotel_booking_job_attempts_total{type,outcome}` (`completed`, `retry_scheduled`, `dead_lettered`) e os demais contadores do seu processo (ex.: holds expirados), servidos em `GET /metrics` por um servidor HTTP próprio, só quando `WORKER_METRICS_PORT` está definido (host `WORKER_METRICS_HOST`, padrão `127.0.0.1`; sem autenticação, só para a rede interna). `GET /api/metrics` (doc 10) traz `hotel_booking_job_dead_letter_messages{type}` (mensagens em `X.dlq`, lidas no RabbitMQ a cada coleta) e `hotel_booking_job_executions{type,status}` (banco).
- `npm run jobs:report`: relatório em texto de `JOB_EXECUTION` (contagem por tipo e status com total e os 10 `DEAD_LETTERED` mais recentes, sem payload).

### Jobs agendados

O próprio worker publica os jobs periódicos declarados em `src/workers/job-schedules.js` (`{ type, intervalMs, shouldPublish }`), só quando `shouldPublish` encontra trabalho. `reservation.expiration`: verificação a cada 1 minuto. `analytics.aggregate`: verifica uma vez por dia se o dia civil anterior foi processado. `checkin.reminder`: verificação a cada 15 minutos. `media.cleanup`: uma vez por dia, quando o Cloudinary está configurado. `refund.process`: a cada 5 minutos, quando há reembolso `REQUESTED` há mais de 5 min. Com mais de um worker o job pode sair repetido, sem efeito, porque o handler é idempotente.

## Idempotência

Obrigatória especialmente para:

- reembolso;
- confirmação de pagamento;
- cancelamento;
- envio de notificação crítica;
- agregação financeira.

## E-mail

Utilizar Nodemailer com SMTP.

`EmailService` recebe um template lógico, mas apenas o worker conhece Nodemailer.

- Publicar: `emailQueue.enqueue({ userId, template, data, notificationId? })` (`src/modules/notifications/email-queue.js`). Cada template tem o seu schema de `data`; payload inválido é recusado antes de ir para a fila. O destinatário é sempre o e-mail atual do usuário no banco, lido pelo worker.
- Templates em `src/modules/notifications/templates/`, com nomes em `EMAIL_TEMPLATES`. Devolvem texto puro; só `email-layout.js` monta o HTML e escapa todos os dados. Links partem da origem de `AUTH_URL`.
- `EMAIL_DELIVERY.id` = `jobId`: as tentativas usam a mesma linha e um e-mail `SENT` não é reenviado. Uma queda entre o aceite do SMTP e a gravação de `SENT` ainda pode duplicar o envio.
- Endereço inválido ou recusa 5xx do destinatário: `FAILED`, sem retry. Qualquer outra falha (SMTP fora do ar, login recusado, configuração ausente): retry, e `FAILED` na tentativa 3.
- E-mail com prazo vencido não é enviado (`FAILED`): link de senha expirado e "reserva criada" depois do fim do hold.
- Falha ao publicar nunca desfaz a ação (cadastro, pedido de nova senha): só é registrada no log.

## Templates mínimos

- boas-vindas;
- recuperação de senha;
- reserva criada;
- pagamento confirmado/recusado;
- reserva confirmada;
- alteração;
- cancelamento;
- reembolso;
- lembrete 48h;
- resposta em avaliação;
- hotel aprovado;
- hotel bloqueado;
- alerta administrativo.

## Design dos e-mails

Layout padrão:

```text
Logo / nome da plataforma
Título curto
Texto principal
Card com dados essenciais
Botão de ação
Informações auxiliares
Rodapé
```

Usar HTML simples, responsivo e CSS compatível com clientes de e-mail. Incluir sempre versão texto.
