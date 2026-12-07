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

- `reservation.expiration`: cancela reservas em `PENDING_PAYMENT` cujo `hold_expires_at` passou (o hold em si expira por TTL no Redis);
- `media.cleanup`: remove do Cloudinary uploads órfãos de cadastros que falharam;
- `analytics.aggregate`: consolida `DAILY_METRIC` e reconstrói contadores do Redis a partir do MySQL.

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
