# 11 — Redis, Cache e Concorrência

## Papel do Redis

Redis será utilizado para:

- cache;
- holds de reserva;
- apoio a locks temporários;
- expiração;
- contadores e dados efêmeros de apoio à pesquisa/relevância.

Redis não será fonte de verdade.

## Holds

Ao iniciar a reserva:

```text
reservation-hold:{roomId}:{AAAA-MM-DD}   (uma chave por quarto e noite, valor = holdId)
reservation-hold-id:{holdId}             (JSON: usuário, unidade, quartos, período, expiresAt)
```

Chave por noite para que holds de períodos diferentes que se sobrepõem disputem as mesmas chaves. Todas as chaves de um hold são gravadas num script Lua (todas ou nenhuma) e a liberação só apaga chaves cujo valor é o próprio `holdId`.

TTL:

```text
15 minutos
```

O hold deverá guardar contexto mínimo necessário para identificar usuário, quarto, período e tentativa.

A disponibilidade lê o hold no MySQL: item de reserva `PENDING_PAYMENT` com `reservation.hold_expires_at` no futuro. A chave Redis é só apoio e nunca decide disponibilidade. A confirmação revalida com `availabilityService.assertRoomsAvailable`, que trava os quartos (`FOR UPDATE`, em ordem de id) na transação e ignora o hold da própria reserva.

## Cache sugerido

```text
hotel:{hotelId}
search:{hash}
destinations:popular
admin:dashboard
manager:dashboard:{userId}:{hash}
availability:{unitId}:v{version}:{checkIn}:{checkOut}:{guests}
```

TTL inicial sugerido:

- pesquisa: 5 min;
- disponibilidade: 1 min;
- hotel: 10 min;
- dashboard: 1 min.

## Invalidação

Invalidar cache quando ocorrerem mudanças relevantes:

- preço;
- quarto;
- bloqueio;
- reserva;
- cancelamento;
- hotel publicado/bloqueado.

Disponibilidade e pesquisa invalidam por versão: `availability:{unitId}:version` (por unidade) e `search:version` (global) entram na chave e recebem `INCR` após o commit; uma escrita calculada antes da invalidação fica numa versão antiga e nunca é lida. Mudança de tipo de quarto ou de status do hotel invalida todas as unidades do hotel; toda invalidação de disponibilidade também invalida a pesquisa. O cache só serve `GET /api/availability` e a busca; `assertRoomsAvailable` nunca o lê.

## Concorrência

Disponibilidade deve ser revalidada dentro de transação antes de confirmar reserva.

Condição de conflito:

```text
newCheckIn < existingCheckOut
AND
newCheckOut > existingCheckIn
```

Reservas encostadas são permitidas:

```text
10/10 → 12/10
12/10 → 15/10
```

## Regra crítica

Nunca confiar apenas em:

- estado do front-end;
- cache Redis;
- disponibilidade consultada minutos antes.

A confirmação deve revalidar no backend.


## Separação entre Redis e RabbitMQ

Redis não será utilizado como fila principal.

```text
Redis    → cache, hold, locks efêmeros, contadores
RabbitMQ → e-mails, lembretes, reembolsos e tarefas assíncronas
```

## Métricas de pesquisa

Impressões e cliques são persistidos em `SEARCH_IMPRESSION` e `SEARCH_CLICK` no MySQL, que é a fonte de verdade. Os contadores do Redis são cache de agregados usados pela relevância: são incrementados no registro do evento, possuem TTL e podem ser reconstruídos a partir do MySQL pelo job `analytics.aggregate`.

Chaves sugeridas:

```text
search:impressions:{unitId}
search:clicks:{unitId}
search:favorites:{unitId}
```
