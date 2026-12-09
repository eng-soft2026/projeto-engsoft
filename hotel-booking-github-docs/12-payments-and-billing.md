# 12 — Pagamentos, Comissão e Reembolsos

## Stripe

Usar Stripe exclusivamente em ambiente de testes/sandbox para o trabalho.

A integração deverá seguir os fluxos recomendados pelo Stripe, utilizando Payment Intents/Checkout conforme o fluxo escolhido na implementação e webhooks assinados como confirmação de servidor.

## Formas representadas

- cartão de crédito;
- cartão de débito, conforme disponibilidade do fluxo de teste;
- PIX, conforme disponibilidade do fluxo de teste.

## Definições monetárias

### Subtotal antes de desconto

Soma das diárias dos quartos selecionados antes de promoções.

### Desconto

Valor da melhor promoção válida aplicada. Promoções não são cumulativas.

### Valor bruto da hospedagem

```text
valorBruto = subtotalHospedagem - desconto
```

É o valor da hospedagem após promoções e antes da taxa de serviço.

### Comissão da plataforma

```text
comissao = floor2(valorBruto × 10%)
```

É descontada do valor pertencente ao gestor/hotel.

### Taxa de serviço do cliente

```text
taxaServico = floor2(valorBruto × 10%)
```

### Total pago pelo cliente

```text
totalCliente = valorBruto + taxaServico
```

### Valor líquido do hotel

```text
valorLiquidoHotel = valorBruto - comissao
```

## Cálculo por item

Todos os valores acima são calculados por quarto reservado (`RESERVATION_ROOM`) e gravados como snapshot no item. Os totais da reserva (`RESERVATION`) são a soma dos itens, de modo que comissão, taxa de serviço e valor reembolsável de cada quarto são exatos e a soma dos itens sempre fecha com o total da reserva.

A promoção é avaliada por quarto: aplica-se a elegível que gerar o menor preço final para aquele item.

## Arredondamento

Toda operação monetária deverá utilizar duas casas decimais e arredondamento sempre para baixo.

Exemplo:

```text
R$ 12,349 → R$ 12,34
```

Nunca utilizar `Number`/ponto flutuante binário como fonte de verdade para dinheiro. Preferir `Decimal` do Prisma/MySQL e uma biblioteca decimal ou operações em centavos quando apropriado.

## Parcelamento

Permitido quando:

```text
valor bruto > R$ 1.500,00
```

Limite:

```text
até 12x sem juros
```

A condição usa o valor bruto da reserva (soma dos itens), não o total com taxa de serviço.

O parcelamento é simulado: `PAYMENT.installments` guarda a escolha e o Stripe (modo de teste) cobra o total de uma vez. Só o cartão de crédito parcela. Crédito e débito usam o mesmo fluxo de cartão no Stripe; a escolha fica em `PAYMENT.method`.

Regras de forma de pagamento, parcelas, comissão e taxa de serviço ficam só em `src/modules/payments/payment-rules.js`.

## PIX

O PaymentIntent PIX expira junto com o hold da reserva (`payment_method_options.pix.expires_at` = `hold_expires_at`). O Stripe exige ao menos 60 s até a expiração (https://docs.stripe.com/payments/pix/accept-a-payment?payment-ui=direct-api); com menos tempo restante no hold, o PIX é recusado (`409 PAYMENT_FAILED`) e o cliente escolhe cartão.

## Estados de pagamento

```text
PENDING
PROCESSING
PAID
FAILED
CANCELLED
REFUNDED
PARTIALLY_REFUNDED
```

## Estados de reembolso

```text
REQUESTED
PROCESSING
COMPLETED
FAILED
```

## Cancelamento pelo cliente

### 24 horas ou mais antes do check-in

```text
cancelamento permitido
reembolso = 100% do valor reembolsável do item cancelado
```

### Menos de 24 horas antes do check-in

```text
cancelamento pode ser registrado
reembolso = R$ 0,00
```

Não existe crédito interno substitutivo.

## Cancelamento pelo gestor/administrador

Quando a regra autorizar reembolso, o sistema deverá sempre iniciar o reembolso financeiro correspondente.

A intervenção administrativa deverá preservar auditoria e notificar o cliente.

## Alteração de reserva

Não cobrar ou devolver apenas a diferença.

Fluxo:

```text
validar nova configuração
→ reservar nova configuração de forma segura
→ solicitar estorno do pagamento anterior
→ gerar novo pagamento
→ confirmar alteração após novo pagamento
```

O estorno do pagamento anterior gera um `Refund` para cada `ReservationRoom` pago, cada um com o respectivo `total_price`.

## Reembolso parcial

Reserva com múltiplos quartos deve permitir reembolso apenas do `ReservationRoom` cancelado.

O valor reembolsável de um quarto é o `total_price` do `ReservationRoom` (valor bruto do item + taxa de serviço do item), já calculado por item e gravado como snapshot.

A soma dos `REFUND.amount` de um `PAYMENT`, em qualquer status (um `FAILED` pode ser reenfileirado), nunca passa do `PAYMENT.amount`; cada valor é arredondado para baixo em centavos. No cancelamento ou na alteração, um reembolso que passaria do saldo pago responde `409 REFUND_FAILED` e nada é gravado. No webhook o reembolso integral reparte o valor pago entre os quartos cobrados, na ordem dos itens, até esgotá-lo.

## Processamento do reembolso

- O `REFUND` (`REQUESTED`, valor = `total_price` do item) é gravado na mesma transação do cancelamento ou da alteração, no primeiro `PAYMENT` `PAID` da reserva criado depois do item e sem reembolso desse item; item sem pagamento pago não gera linha. O webhook grava os seus pela regra acima.
- Depois do commit cada reembolso vira um job `refund.process` (doc 24) com `jobId` = id do reembolso. O worker marca `PROCESSING` e chama o Stripe (`refunds.create` com `payment_intent`, valor em centavos, `metadata.refundId` e chave de idempotência do reembolso; antes procura em `refunds.list` um reembolso com o mesmo `refundId`, então nunca devolve 2×).
- Stripe `succeeded`: `COMPLETED` com `stripe_refund_id`. Recusa (`StripeInvalidRequestError`/`StripeCardError`) ou reembolso `failed`/`canceled`: `FAILED` sem nova tentativa. Stripe fora do ar ou reembolso ainda `pending`: nova tentativa (doc 24); na 3ª falha, `FAILED`. Reembolso `COMPLETED` não é reprocessado; `FAILED` reenfileirado pelo admin (DLQ) é tentado de novo.
- `COMPLETED` e `FAILED` notificam o cliente (`REFUND_UPDATED`, doc 13); `FAILED` também alerta os administradores.

## Webhooks

- validar assinatura;
- processar de forma idempotente;
- armazenar `stripeEventId` (único) na tabela `STRIPE_WEBHOOK_EVENT`;
- evitar duplicação de pagamento, reserva ou reembolso;
- confirmar pagamento somente após evento confiável do servidor.

O evento é gravado em `STRIPE_WEBHOOK_EVENT` (`PROCESSED`) na mesma transação do efeito: repetido, o índice único desfaz a transação e a resposta é `200`; em erro, nada fica gravado e o reenvio do Stripe processa de novo. Outros tipos de evento e pagamentos desconhecidos respondem `200` sem gravar.

- `payment_intent.succeeded`: o `PAYMENT` vira `PAID`, mesmo se estava `FAILED` ou `CANCELLED` (eventos podem chegar fora de ordem). Com a reserva `PENDING_PAYMENT`, prazo válido na hora do processamento, valor igual ao `total_amount` e quartos ainda disponíveis (RN036), reserva e quartos pendentes viram `CONFIRMED`. Senão a reserva não muda e o valor é reembolsado por inteiro: um `REFUND` `REQUESTED` por quarto cobrado, executado depois pelo job `refund.process`.
- `payment_intent.payment_failed`: o `PAYMENT` `PENDING` vira `FAILED` sem alterar o prazo (RN034) e o PaymentIntent é cancelado no Stripe; nova tentativa passa por `create-intent`. Pagamento já `PAID` não muda.

## Identificadores externos

```text
stripePaymentIntentId
stripeRefundId
stripeEventId
```

## Histórico

Nunca sobrescrever tentativas antigas. Cada tentativa de pagamento é um registro próprio em `PAYMENT`; tentativas com falha permanecem com status FAILED.

Preservar:

- pagamentos;
- tentativas;
- reembolsos;
- estornos;
- falhas.
