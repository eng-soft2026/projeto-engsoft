# 13 — Notificações

## Canais

- in-app;
- e-mail.

## Cliente

Notificar em:

- reserva criada;
- pagamento confirmado;
- pagamento recusado;
- reserva confirmada;
- alteração;
- cancelamento;
- reembolso solicitado;
- reembolso concluído;
- reembolso falhou;
- lembrete de check-in;
- resposta em avaliação;
- intervenção administrativa relevante.

## Gestor

Notificar em:

- nova reserva;
- cancelamento;
- alteração;
- pagamento confirmado;
- reembolso;
- nova avaliação;
- denúncia;
- hotel aprovado;
- hotel bloqueado;
- correções solicitadas pelo administrador (hotel devolvido para rascunho);
- hotel desbloqueado;
- alerta de overbooking;
- conflito causado por bloqueio de quarto.

## Administrador

Notificar em:

- novo hotel para aprovação;
- denúncia de avaliação;
- evento crítico de pagamento;
- alertas de overbooking;
- bloqueios e problemas operacionais.

## Lembrete

Enviar 48 horas antes do check-in, uma vez por reserva (job `checkin.reminder`, doc 24): notificação in-app e e-mail ao cliente.

## Arquitetura

```text
NotificationService
    ├── InAppNotificationService
    └── EmailService
```

O domínio não deve depender diretamente do provedor de e-mail.

### Eventos de hotel

O `HotelService` emite um evento de domínio depois que a mudança de status é confirmada no banco, por meio de `hotelEvents.publish` (`src/modules/hotels/hotel-events.js`), que publica o evento na fila `notifications.dispatch`. Uma falha do publisher nunca desfaz a ação (só é registrada no log, sem detalhes). O worker (`notification-dispatch-service.js`) cria uma notificação in-app por destinatário ativo e enfileira o e-mail correspondente (`email.send`, com `notificationId`). "O gestor" = dono e gestores adicionais do hotel; administradores = todos os `ADMIN` ativos. Os ids da notificação e do job de e-mail derivam do `jobId` e do destinatário, então uma nova tentativa não duplica nenhum dos dois.

```text
HOTEL_SUBMITTED          gestor enviou para análise      -> notificar administradores
HOTEL_APPROVED           administrador aprovou           -> notificar o gestor
HOTEL_CHANGES_REQUESTED  hotel devolvido a DRAFT         -> notificar o gestor
HOTEL_BLOCKED            hotel bloqueado                 -> notificar o gestor
HOTEL_UNBLOCKED          hotel desbloqueado              -> notificar o gestor
```

E-mails: `HOTEL_SUBMITTED` usa `ADMIN_ALERT` (link para `/admin/hotels/:id`); os demais usam `HOTEL_APPROVED`, `HOTEL_CHANGES_REQUESTED`, `HOTEL_BLOCKED` e `HOTEL_UNBLOCKED` (com o status de destino, `PUBLISHED` ou `DRAFT`), todos com o motivo do administrador, exceto a aprovação.

O evento carrega `hotelId`, `actorUserId`, `fromStatus`, `toStatus`, `reason` (nulo quando o gestor envia para análise) e `occurredAt`.

### Eventos de reserva e avaliação

`ReservationService` e `ReviewReplyService` publicam na mesma fila depois do commit (`reservation-events.js`, `review-events.js`), com as mesmas regras de falha, destinatários ativos e idempotência. "Cliente" = titular da reserva ou autor da avaliação. Um usuário que caberia em dois grupos recebe uma notificação só.

```text
RESERVATION_CREATED         reserva criada                  -> cliente (RESERVATION_CREATED) e gestor (MANAGER_ALERT)
RESERVATION_ROOM_CANCELLED  quarto ou reserva cancelada     -> cliente (RESERVATION_CANCELLED, com motivo) e gestor (MANAGER_ALERT)
RESERVATION_CHANGED         estadia ou hóspedes alterados   -> cliente (RESERVATION_CHANGED) e gestor (MANAGER_ALERT)
OVERBOOKING_LIMIT_REACHED   limite comercial atingido       -> gestor (MANAGER_ALERT) e administradores (ADMIN_ALERT, link /admin)
REVIEW_REPLIED              hotel respondeu à avaliação     -> autor da avaliação (REVIEW_REPLIED)
```

- `MANAGER_ALERT`: título, mensagem, detalhes e link sob `/manager` (para a reserva, `/manager/reservations/:id`).
- O cancelamento diz quem cancelou (cliente, hotel ou administração, RN040) e leva o motivo informado.
- Reserva criada sem `hold_expires_at` notifica o cliente só in-app (o e-mail precisa do prazo).
- `REFUND_REQUESTED` não vai para a fila: o reembolso vira `REFUND` e job `refund.process` (doc 12). O worker publica `REFUND_UPDATED` quando o reembolso fica `COMPLETED` ou `FAILED` -> cliente (`REFUND_UPDATED`); `FAILED` também -> administradores (`ADMIN_ALERT`, link /admin). O `jobId` deriva do reembolso e do status. Eventos de pagamento ainda não têm publisher.


## Implementação de e-mail

Utilizar Nodemailer com transporte SMTP configurado por variáveis de ambiente.

O domínio não deverá conhecer host, porta ou credenciais SMTP.

Variáveis esperadas:

```env
SMTP_HOST=
SMTP_PORT=
SMTP_SECURE=
SMTP_USER=
SMTP_PASS=
EMAIL_FROM=
```

## Templates

Cada e-mail deverá possuir:

- assunto específico;
- versão HTML;
- versão em texto puro;
- cabeçalho com identidade visual da plataforma;
- card/resumo da ação principal;
- CTA quando existir ação possível;
- rodapé com informação de envio automático.

CSS deverá ser simples e compatível com clientes de e-mail, preferencialmente inline ou processado para inline. Imagens de branding poderão ser entregues por URL segura do Cloudinary.

## Fila

E-mails serão enfileirados no RabbitMQ.

```text
application
→ email.send
→ EmailWorker
→ Nodemailer
→ SMTP
```

## Retry

Falha transitória:

```text
falha
→ retry em 30 minutos
→ máximo 3 tentativas totais
→ Dead Letter Queue
```

Falhas permanentes conhecidas, como endereço inválido, poderão ir diretamente para estado de erro sem repetir indefinidamente. Regras do envio em `24-jobs-email.md` (E-mail).
