# 10 — API e Contratos

## Padrão de resposta

### Sucesso

```json
{
    "success": true,
    "data": {}
}
```

### Listas paginadas

As rotas `GET /api/hotels`, `GET /api/admin/hotels`, `GET /api/hotels/:id/units`, `GET /api/hotels/:id/room-types`, `GET /api/units/:id/rooms` e `GET /api/amenities` aceitam os parâmetros opcionais de query:

- `page`: número inteiro positivo da página; padrão `1`.
- `pageSize`: número inteiro positivo de itens por página; padrão `20`, máximo `100`.

Valores não inteiros, menores que `1` ou `pageSize` maior que `100` são inválidos e respondem `400 VALIDATION_ERROR`. Em caso de sucesso, essas rotas retornam:

```json
{
    "success": true,
    "data": {
        "items": [],
        "page": 1,
        "pageSize": 20,
        "total": 0
    }
}
```

`items` contém os registros da página solicitada; `page` e `pageSize` informam os valores aplicados (incluindo os padrões quando omitidos); `total` é a quantidade total de registros que correspondem aos filtros da consulta, antes da paginação.

### Erro

```json
{
    "success": false,
    "error": {
        "code": "ROOM_NOT_AVAILABLE",
        "message": "A acomodação não está disponível no período selecionado."
    }
}
```

## Códigos de erro iniciais

```text
INVALID_CREDENTIALS
UNAUTHORIZED
FORBIDDEN
USER_NOT_FOUND
INVALID_USER_STATUS
CANNOT_DEACTIVATE_SELF
HOTEL_NOT_FOUND
NOTIFICATION_NOT_FOUND
INVALID_HOTEL_STATUS
HOTEL_MANAGER_NOT_FOUND
HOTEL_MANAGER_ALREADY_EXISTS
UNIT_NOT_FOUND
AMENITY_NOT_FOUND
AMENITY_ALREADY_EXISTS
POLICY_NOT_FOUND
ROOM_TYPE_NOT_FOUND
ROOM_NOT_FOUND
ROOM_INACTIVE
ROOM_NUMBER_ALREADY_EXISTS
ROOM_TYPE_INACTIVE
ROOM_NOT_AVAILABLE
INVALID_BOOKING_PERIOD
HOLD_EXPIRED
HOLD_NOT_FOUND
OVERBOOKING_LIMIT_REACHED
RESERVATION_NOT_FOUND
RESERVATION_ROOM_NOT_FOUND
RESERVATION_CANNOT_BE_CANCELLED
RESERVATION_CANNOT_BE_CHANGED
INVALID_RESERVATION_STATUS
PAYMENT_FAILED
PAYMENT_IN_PROGRESS
REFUND_FAILED
INVALID_GUEST_DATA
INVALID_CPF
INVALID_CNPJ
VALIDATION_ERROR
USER_ALREADY_EXISTS
INTERNAL_ERROR
SERVICE_UNAVAILABLE
RATE_LIMITED
INVALID_RESET_TOKEN
INVALID_MEDIA_TYPE
MEDIA_TOO_LARGE
VIDEO_TOO_LONG
MEDIA_NOT_FOUND
MEDIA_IN_USE
HOTEL_IMAGE_NOT_FOUND
HOTEL_IMAGE_LIMIT_REACHED
UNIT_IMAGE_NOT_FOUND
PRICE_PERIOD_NOT_FOUND
PRICE_PERIOD_OVERLAP
PRICE_PERIOD_PAST
PROMOTION_NOT_FOUND
PROMOTION_EXPIRED
GEOCODING_NOT_FOUND
BLOCK_NOT_FOUND
BLOCK_OVERLAP
BLOCK_CONFLICTS_WITH_RESERVATION
BLOCK_PAST
REVIEW_NOT_ALLOWED
REVIEW_ALREADY_EXISTS
REVIEW_NOT_FOUND
REVIEW_MEDIA_LIMIT_REACHED
REVIEW_REPLY_ALREADY_EXISTS
REVIEW_REPORT_ALREADY_EXISTS
REVIEW_REPORT_NOT_FOUND
REVIEW_REPORT_ALREADY_RESOLVED
FAVORITE_LIST_NOT_FOUND
FAVORITE_LIST_ALREADY_EXISTS
FAVORITE_ITEM_NOT_FOUND
FAVORITE_ITEM_ALREADY_EXISTS
JOB_NOT_FOUND
JOB_NOT_DEAD_LETTERED
JOB_NOT_REQUEUEABLE
```

- `VALIDATION_ERROR`: entrada inválida (Zod). A `message` é a do primeiro problema encontrado. CPF com formato ou dígitos verificadores inválidos usa `INVALID_CPF`, e CNPJ, `INVALID_CNPJ`.
- `INVALID_CNPJ`: CNPJ com formato ou dígitos verificadores inválidos. Aceita o formato numérico e o alfanumérico (RN119).
- `INVALID_HOTEL_STATUS`: a ação não é permitida para o status atual do hotel (por exemplo, editar um hotel que não está em `DRAFT` ou aprovar um hotel que não está em `UNDER_REVIEW`). Também é devolvido quando outro usuário muda o status durante a requisição. Responde `409`.
- `INVALID_USER_STATUS`: desativar um usuário já inativo ou reativar um já ativo, ou outro administrador mudou o status durante a requisição. Responde `409`.
- `CANNOT_DEACTIVATE_SELF`: o administrador tentou desativar a própria conta. Responde `409`.
- `INVALID_RESERVATION_STATUS`: a transição não é permitida para o status atual da reserva ou dos seus quartos, ou ainda não chegou o horário dela (no-show antes do check-in, conclusão antes do check-out). Também é devolvido quando o status muda durante a requisição. Responde `409`.
- `USER_ALREADY_EXISTS`: e-mail ou CPF já cadastrado. Um único código para os dois casos, para não revelar qual dado já existe.
- `INTERNAL_ERROR`: erro inesperado. A `message` é genérica; detalhes ficam apenas no log do servidor (sem dados sensíveis).
- `SERVICE_UNAVAILABLE`: uma dependência obrigatória (MySQL, Redis, RabbitMQ, Nominatim) não respondeu. Usado por `GET /api/health/ready` e pela geocodificação, com status `503`.
- `RATE_LIMITED`: muitas tentativas seguidas. Usado por `POST /api/auth/login` depois de 5 falhas na mesma combinação de IP e e-mail em 15 min (doc 15). Responde `429` com o header `Retry-After` (segundos até a janela expirar) e a mensagem "Muitas tentativas de login. Tente novamente em alguns minutos.". Também usado por `POST /api/auth/forgot-password` (5 pedidos por IP e e-mail em 15 min, existindo a conta ou não) e por `POST /api/auth/reset-password` (10 tokens inválidos por IP em 15 min).
- `INVALID_RESET_TOKEN`: token de recuperação de senha inexistente, expirado, já usado, substituído por um pedido mais novo ou de usuário inativo. Um único código e a mesma mensagem ("Link de recuperação inválido ou expirado. Solicite um novo.") para todos os casos. Responde `400`.
- `INVALID_MEDIA_TYPE`, `MEDIA_TOO_LARGE` e `VIDEO_TOO_LONG`: arquivo com MIME, extensão, tamanho ou duração fora do doc 22. Respondem `400`.
- `MEDIA_NOT_FOUND`: o Cloudinary não tem o asset pedido. Responde `404`.
- `MEDIA_IN_USE`: o asset já está gravado numa tabela de imagem e só sai pela rota da galeria. Responde `409`.
- `GEOCODING_NOT_FOUND`: o Nominatim não encontrou o endereço no Brasil. Responde `404`.
- `HOTEL_IMAGE_NOT_FOUND`: a foto não existe na galeria do hotel. Responde `404`.
- `HOTEL_IMAGE_LIMIT_REACHED`: o hotel já tem 10 fotos (RN085). Responde `409`.
- `UNIT_IMAGE_NOT_FOUND`: a foto não existe na galeria da unidade. Responde `404`.
- `BLOCK_NOT_FOUND`: o bloqueio não existe ou é de hotel alheio. Responde `404`.
- `BLOCK_OVERLAP`: já existe bloqueio do mesmo quarto ou unidade no período. Responde `409`.
- `BLOCK_CONFLICTS_WITH_RESERVATION`: o período cruza reserva `CONFIRMED` ou `PENDING_PAYMENT` com hold ativo (RN012). Responde `409`.
- `BLOCK_PAST`: o bloqueio já terminou e não pode ser excluído. Responde `409`.
- `REVIEW_NOT_ALLOWED`: o quarto da reserva não está `COMPLETED` (estadia não concluída, cancelada ou no-show). Responde `409`.
- `REVIEW_ALREADY_EXISTS`: o quarto da reserva já tem avaliação (RN054). Responde `409`.
- `REVIEW_NOT_FOUND`: avaliação inexistente ou de outro cliente. Responde `404`.
- `REVIEW_MEDIA_LIMIT_REACHED`: a avaliação já tem 4 mídias (RN080). Responde `409`.
- `REVIEW_REPLY_ALREADY_EXISTS`: a avaliação já tem a resposta pública do hotel (RN056). Responde `409`.
- `REVIEW_REPORT_ALREADY_EXISTS`: o gestor já denunciou esta avaliação. Responde `409`.
- `REVIEW_REPORT_NOT_FOUND`: denúncia inexistente. Responde `404`.
- `REVIEW_REPORT_ALREADY_RESOLVED`: a denúncia não está mais `PENDING`. Responde `409`.
- `FAVORITE_LIST_NOT_FOUND`: lista de favoritos inexistente ou de outro usuário. Responde `404`.
- `FAVORITE_LIST_ALREADY_EXISTS`: o usuário já tem uma lista desse tipo com o mesmo nome. Responde `409`.
- `FAVORITE_ITEM_NOT_FOUND`: o item não existe na lista. Responde `404`.
- `FAVORITE_ITEM_ALREADY_EXISTS`: o hotel ou quarto já está na lista. Responde `409`.
- `JOB_NOT_FOUND`: job inexistente em `JOB_EXECUTION`. Responde `404`.
- `JOB_NOT_DEAD_LETTERED`: só job `DEAD_LETTERED` pode ser reenfileirado. Responde `409`.
- `JOB_NOT_REQUEUEABLE`: o payload gravado tem campos mascarados (`sensitiveFields`, doc 24) e não pode ser republicado. Responde `409`.

## Status HTTP

O status é derivado da classe do erro de domínio (`src/lib/route-response.js`):

```text
ValidationError     -> 400
UnauthorizedError   -> 401   (UNAUTHORIZED, INVALID_CREDENTIALS)
ForbiddenError      -> 403
NotFoundError       -> 404
ConflictError       -> 409
RateLimitError      -> 429   (RATE_LIMITED, com Retry-After)
outro DomainError   -> 400
erro inesperado     -> 500   (INTERNAL_ERROR)
```

Rotas que recebem corpo exigem `Content-Type: application/json`.

## Rotas sugeridas

### Auth

```text
POST /api/auth/register
POST /api/auth/login
POST /api/auth/logout
POST /api/auth/forgot-password
POST /api/auth/reset-password
GET /api/users/me
PATCH /api/users/me
```

- `register`: `name`, `email`, `cpf` (com ou sem máscara), `password` e `role` opcional (`CUSTOMER` padrão ou `MANAGER`, RN116). Responde `201` com o usuário, sem hash de senha.
- `login`: `email` e `password`. Delega ao Auth.js (`signIn` com o provider de credenciais), que grava o cookie de sessão. Responde `200` com o usuário, `401 INVALID_CREDENTIALS` ou, depois de 5 falhas seguidas, `429 RATE_LIMITED` com `Retry-After` (doc 15).
- `logout`: encerra a sessão do Auth.js e responde `200` com `data: null`.
- `forgot-password`: `email`. Responde sempre `200` com `data: null`, exista a conta ou não, esteja ela ativa ou não (RF004, sem enumerar e-mails). Para usuário ativo, gera um token de uso único válido por 1 hora (só o hash vai para `PASSWORD_RESET_TOKEN`, doc 25 §3), invalida os tokens anteriores do usuário e publica `PASSWORD_RESET_REQUESTED` com o token para o e-mail de recuperação (doc 24). Depois de 5 pedidos na mesma combinação de IP e e-mail em 15 min responde `429 RATE_LIMITED`.
- `reset-password`: `token` e `newPassword` (mesma política de senha do cadastro). Responde `200` com `data: null` e grava a nova senha; o token passa a usado e os demais tokens ativos do usuário são invalidados. Token inválido, expirado ou já usado responde `400 INVALID_RESET_TOKEN`; depois de 10 tokens inválidos do mesmo IP em 15 min, `429 RATE_LIMITED`. Sessões já abertas não são encerradas (o JWT não é revogável, doc 15).
- `users/me`: `GET` retorna o perfil do usuário autenticado; `PATCH` aceita `name`, `email`, `newPassword` e `currentPassword` (obrigatória para trocar a senha). CPF e papel não são alteráveis (RN117).

Os endpoints internos do Auth.js ficam em `/api/auth/*` (`session`, `csrf`, `providers`, `signin`, `callback`, `signout`) e não seguem o envelope acima.

### Hotels

```text
GET /api/hotels
GET /api/hotels/:id
POST /api/hotels
PATCH /api/hotels/:id
POST /api/hotels/:id/submit-review
POST /api/hotels/:id/managers
DELETE /api/hotels/:id/managers/:userId
GET /api/hotels/:id/acceptances
PUT /api/hotels/:id/acceptances
GET /api/hotels/:id/policies
POST /api/hotels/:id/policies
GET /api/hotels/:id/images
POST /api/hotels/:id/images
PATCH /api/hotels/:id/images/:imageId
DELETE /api/hotels/:id/images/:imageId
```

- `POST /api/hotels`: apenas `MANAGER`. Corpo: `name`, `description`, `category`, `cnpj` (com ou sem máscara, numérico ou alfanumérico, RN119) e `email`. O proprietário é o usuário da sessão e o status inicial é sempre `DRAFT`; `status`, `ownerUserId` e `isActive` enviados no corpo são ignorados. Responde `201` com o hotel.
- `GET /api/hotels?page=&pageSize=`: apenas `MANAGER`. Lista os hotéis de que o usuário é proprietário ou gestor adicional, do mais recente ao mais antigo, com paginação conforme o contrato de listas paginadas.
- `GET /api/hotels/:id`: `MANAGER` proprietário, `MANAGER` gestor adicional ou `ADMIN`. Devolve o hotel, o resumo do proprietário (`id`, `name`, `email`) e as `reviewNotes` (`id`, `fromStatus`, `toStatus`, `notes`, `createdAt`), da mais recente para a mais antiga e sem o id do administrador. `managers` (`id`, `name`, `email` dos gestores adicionais) só vai para o proprietário e para o `ADMIN`. Hotel de quem não é gestor responde `404 HOTEL_NOT_FOUND`, sem revelar que ele existe.
- `PATCH /api/hotels/:id`: o `MANAGER` proprietário ou gestor adicional e somente com o hotel em `DRAFT` (RN120); em outro status responde `409 INVALID_HOTEL_STATUS`. Aceita os campos do cadastro, ao menos um.
- `POST /api/hotels/:id/submit-review`: proprietário ou gestor adicional; `DRAFT` → `UNDER_REVIEW`. Não recebe corpo.
- `POST /api/hotels/:id/managers`: apenas o `MANAGER` proprietário (RN110, RF136). Corpo: `email` do gestor. O usuário deve existir (`404 USER_NOT_FOUND`), estar ativo e ter o papel `MANAGER` (`400 VALIDATION_ERROR`). O proprietário ou quem já é gestor adicional responde `409 HOTEL_MANAGER_ALREADY_EXISTS`. Responde `201` com `id`, `name` e `email`. Gestor adicional, outro gestor e hotel inexistente respondem `404 HOTEL_NOT_FOUND`.
- `DELETE /api/hotels/:id/managers/:userId`: apenas o `MANAGER` proprietário. Remove o vínculo e responde `200` com `{ "removed": true }`; quem não é gestor adicional do hotel responde `404 HOTEL_MANAGER_NOT_FOUND`. O proprietário não pode ser removido porque não está na lista.
- `PUT /api/hotels/:id/acceptances`: substitui todas as regras de aceitação do hotel (RF137). Corpo: `acceptances`, lista (até 30) de `{ type, customLabel, isAllowed, details }`, com `type` em `PETS | SMOKING | CHILDREN | VISITORS | EVENTS | OTHER`. `OTHER` exige `customLabel` e os demais tipos o proíbem; um tipo padronizado aparece uma vez e os rótulos de `OTHER` não se repetem, sem diferenciar maiúsculas (RN113); caso contrário `400 VALIDATION_ERROR`. Lista vazia remove todas. Responde `200` com as regras (`id`, `type`, `typeName`, `customLabel`, `isAllowed`, `details`). `GET` devolve a mesma lista. Só com o hotel em `DRAFT` (RN120, RN135); em outro status responde `409 INVALID_HOTEL_STATUS`.
- `GET /api/hotels/:id/policies` (`MANAGER` proprietário, adicional ou `ADMIN`) lista as políticas, ativas e inativas. `POST` (proprietário ou adicional, hotel em `DRAFT`) recebe `type` (`CANCELLATION | QUIET_HOURS | PARKING | OTHER`), `title` e `description` e responde `201`. `isSystem` enviado no corpo é ignorado (RN136). O texto de `CANCELLATION` apenas complementa a política fixa da plataforma (RN114).
- `/api/hotels/:id/images` (RF110, RN085, doc 22): `GET` para o `MANAGER` proprietário, adicional ou `ADMIN`, ordenado por `position`; `POST`, `PATCH` e `DELETE` só para o proprietário ou adicional e com o hotel em `DRAFT` (`409 INVALID_HOTEL_STATUS`). Cada foto devolve `id`, `hotelId`, `url`, `isCover`, `position`, `format`, `bytes`, `width`, `height`, `createdAt` e `updatedAt`. `POST` recebe `assetId` (do `sign-upload`) e `isCover` opcional; o servidor lê `bytes`, `format`, `width`, `height` e a URL segura no Cloudinary, sem aceitar metadados do cliente (`404 MEDIA_NOT_FOUND` se o arquivo não foi enviado; formato diferente de JPG/JPEG ou tamanho acima do limite apagam o asset e respondem `400 INVALID_MEDIA_TYPE` ou `MEDIA_TOO_LARGE`), recusa a 11ª foto (`409 HOTEL_IMAGE_LIMIT_REACHED`) e um asset já registrado (`409 MEDIA_IN_USE`), põe a foto no fim e responde `201`. A primeira foto vira capa. `PATCH` aceita `position` (0 até o número de fotos menos 1, as demais se deslocam) e `isCover: true` (troca a capa); `isCover: false` responde `400`, porque sempre há uma capa. `DELETE` apaga a linha, compacta as posições, promove a primeira foto restante quando a removida era a capa e, depois do commit, apaga o asset no Cloudinary (falha ali só vai para o log); responde `{ id, removed: true }`. Foto de outro hotel responde `404 HOTEL_IMAGE_NOT_FOUND`.
- `GET|PATCH /api/policies/:id`: `PATCH` aceita ao menos um campo entre `type`, `title`, `description` e `isActive` (a política é desativada, nunca apagada). Política de hotel alheio responde `404 POLICY_NOT_FOUND`.

### Amenities

```text
GET /api/amenities
POST /api/amenities
GET /api/hotels/:id/amenities
PUT /api/hotels/:id/amenities
GET /api/units/:id/amenities
PUT /api/units/:id/amenities
GET /api/room-types/:id/amenities
PUT /api/room-types/:id/amenities
GET /api/rooms/:id/amenities
PUT /api/rooms/:id/amenities
```

- `GET /api/amenities?page=&pageSize=` (`MANAGER`): comodidades ativas globais e as criadas pelo próprio gestor, em ordem alfabética, com paginação conforme o contrato de listas paginadas.
- `POST /api/amenities` (`MANAGER`) recebe `name` (2 a 100 caracteres) e cria uma comodidade própria (`isGlobal: false`, RF027). Nome já usado por uma global ou pelo próprio gestor responde `409 AMENITY_ALREADY_EXISTS`. Comodidades globais só entram por seed (RN137).
- `PUT` substitui o conjunto de comodidades do hotel, da unidade, do tipo ou do quarto (RF023-026). Corpo: `amenityIds`, lista (até 100) de UUIDs; repetidos são unidos e a lista vazia limpa o conjunto. Cada comodidade deve estar ativa e ser global ou criada pelo proprietário ou por um gestor adicional do hotel; senão `404 AMENITY_NOT_FOUND`. Só o `MANAGER` proprietário ou adicional, com o hotel em `DRAFT` (RN120, RN135). `GET` aceita também o `ADMIN`. Item de hotel alheio responde `404` (`HOTEL_NOT_FOUND`, `UNIT_NOT_FOUND`, `ROOM_TYPE_NOT_FOUND` ou `ROOM_NOT_FOUND`).

### Units

```text
GET /api/hotels/:hotelId/units
GET /api/units/:id
POST /api/hotels/:hotelId/units
PATCH /api/units/:id
GET /api/units/:id/blocks
POST /api/units/:id/blocks
GET /api/units/:id/images
POST /api/units/:id/images
PATCH /api/units/:id/images/:imageId
DELETE /api/units/:id/images/:imageId
```

- No código, o segmento dinâmico de `/api/hotels/...` chama-se `[id]`, porque o Next não aceita dois nomes diferentes no mesmo nível. Ele continua sendo o id do hotel.
- `POST /api/hotels/:hotelId/units`: o `MANAGER` proprietário ou gestor adicional e somente com o hotel em `DRAFT` (RN124); em outro status responde `409 INVALID_HOTEL_STATUS`. Corpo: `name`, `email`, `checkInTime` e `checkOutTime` (`HH:mm`, RN022), `overbookingPercentage` (inteiro de 0 a 10, padrão 0, RN046-048), `address` (`zipCode`, `street`, `number`, `complement` opcional, `neighborhood`, `city`, `state`) e `phones` (1 a 5, RN125). `latitude` e `longitude` enviadas no corpo são ignoradas (RN126). Unidade, endereço e telefones são gravados na mesma transação. Responde `201` com a unidade.
- `GET /api/hotels/:hotelId/units?page=&pageSize=`: `MANAGER` proprietário, gestor adicional ou `ADMIN`. Lista as unidades do hotel, da mais antiga à mais recente, com paginação conforme o contrato de listas paginadas. Hotel de outro gestor responde `404 HOTEL_NOT_FOUND`.
- `GET /api/units/:id`: `MANAGER` proprietário, gestor adicional ou `ADMIN`. Devolve a unidade com `address` (com `latitude` e `longitude`, `null` enquanto não geocodificada) e `phones` (`id`, `phone`). Unidade de hotel alheio responde `404 UNIT_NOT_FOUND`.
- `PATCH /api/units/:id`: o `MANAGER` proprietário ou gestor adicional e somente com o hotel em `DRAFT`. Aceita os campos do cadastro, ao menos um. `address` é enviado completo e `phones` substitui a lista (RN125, RN126).
- Após criar a unidade ou mudar a localização do endereço (CEP, logradouro, número, bairro, cidade ou UF), o backend geocodifica e grava `latitude`/`longitude` (RN088). Endereço reenviado igual ou só com outro `complement` mantém as coordenadas. Falha da geocodificação não derruba a escrita: as coordenadas ficam `null`, com log, e a resposta continua `201`/`200`.
- `PATCH /api/units/:id/location`: correção manual do marcador (RN089), pelo `MANAGER` proprietário ou gestor adicional e somente com o hotel em `DRAFT`. Corpo `{ latitude, longitude }` (número ou string, até 6 casas) dentro do Brasil, incluindo as ilhas oceânicas: latitude de -33,76 a 5,28, longitude de -74 a -28,84; fora disso `400 VALIDATION_ERROR`. Responde `200` com a unidade. `POST`/`PATCH` da unidade continuam ignorando coordenadas no corpo. `isActive: false` desativa a unidade de forma definitiva; `isActive: true` responde `400`. Não há `DELETE` (RN127).
- Um overbooking acima de 10, ou acima de `MAX_OVERBOOKING_PERCENT` quando ele é menor, responde `400 VALIDATION_ERROR`.
- Os horários voltam como `HH:mm`.
- `/api/units/:id/images` (RF111, RN086, doc 22): mesmo contrato da galeria do hotel (`/api/hotels/:id/images`), com a foto devolvendo `unitId` no lugar de `hotelId`, sem limite de quantidade (nenhum `HOTEL_IMAGE_LIMIT_REACHED`; `position` vai de 0 até o número de fotos menos 1) e exatamente uma capa. Unidade inexistente ou de hotel alheio responde `404 UNIT_NOT_FOUND`; foto fora da unidade, `404 UNIT_IMAGE_NOT_FOUND`. Escrita só com o hotel em `DRAFT` (RN124).

### Room types e rooms

```text
GET /api/hotels/:hotelId/room-types
POST /api/hotels/:hotelId/room-types
GET /api/room-types/:id
PATCH /api/room-types/:id
DELETE /api/room-types/:id
GET /api/room-types/:id/images
POST /api/room-types/:id/images
PATCH /api/room-types/:id/images/:imageId
DELETE /api/room-types/:id/images/:imageId
GET /api/units/:unitId/rooms
POST /api/units/:unitId/rooms
GET /api/rooms/:id
PATCH /api/rooms/:id
DELETE /api/rooms/:id
GET /api/rooms/:id/price-periods
POST /api/rooms/:id/price-periods
PATCH /api/price-periods/:id
DELETE /api/price-periods/:id
GET /api/rooms/:id/blocks
POST /api/rooms/:id/blocks
DELETE /api/blocks/:id
```

- No código, o segmento dinâmico é `[id]` em todas as rotas (`/api/hotels/[id]/room-types`, `/api/units/[id]/rooms`), como nas unidades. Em `/api/units/:unitId/rooms`, `unitId` é o id da unidade.
- Bloqueios (RF014, RF020): `POST /api/units/:id/blocks` e `POST /api/rooms/:id/blocks` recebem `{ startDate, endDate, reason }` (`AAAA-MM-DD`, período semiaberto do doc 25 §13: `endDate` é a primeira noite livre e vem depois de `startDate`; `reason` de 1 a 500 caracteres). `startDate` não pode ser anterior a hoje em `America/Sao_Paulo` (`400`). Só o `MANAGER` proprietário ou adicional, hotel em `DRAFT` ou `PUBLISHED` (RN129); quarto desativado `409 ROOM_INACTIVE`. Na transação, com o hotel e os quartos travados: bloqueio do mesmo alvo sobreposto `409 BLOCK_OVERLAP`; reserva `CONFIRMED` ou `PENDING_PAYMENT` com hold ativo no período (de qualquer quarto da unidade, no bloqueio de unidade) `409 BLOCK_CONFLICTS_WITH_RESERVATION`. Responde `201` com o bloqueio (`id`, `unitId` ou `roomId`, `startDate`, `endDate`, `reason`, `createdByUserId`, `createdAt`) e `warnings`: com reservas futuras fora do período, `[{ code: "FUTURE_RESERVATIONS", count, message }]` (alerta do RN012), senão `[]`. `GET` lista paginada por `startDate` crescente, também para `ADMIN`. `DELETE /api/blocks/:id` (unidade ou quarto): bloqueio que ainda não começou é apagado (`outcome: "DELETED"`); em andamento termina hoje (`endDate` = hoje, `outcome: "ENDED"`, com `block`); já encerrado `409 BLOCK_PAST`; de hotel alheio `404 BLOCK_NOT_FOUND`. Bloqueios entram na disponibilidade (`GET /api/availability`) e no histórico do quarto (RN133).
- Acesso: criar, alterar e apagar são do `MANAGER` proprietário ou adicional do hotel; as leituras (`GET`) também aceitam `ADMIN`. Hotel, unidade, tipo ou quarto de outro gestor responde `404`, sem revelar que existe. As regras de status do hotel estão no RN129.
- `GET /api/hotels/:hotelId/room-types?page=&pageSize=`: lista os tipos de acomodação do hotel em ordem de criação crescente, com paginação conforme o contrato de listas paginadas.
- `GET /api/units/:unitId/rooms?page=&pageSize=`: lista os quartos da unidade em ordem crescente pelo número do quarto, com paginação conforme o contrato de listas paginadas.
- `POST /api/hotels/:hotelId/room-types`: `name`, `description`, `maxGuests` (1 a 50), `areaM2` e `defaultPrice` (positivos, até 2 casas decimais, aceitos como número ou texto) e `beds` (1 a 10 itens `{ bedType, quantity }`, `bedType` em `SINGLE | DOUBLE | QUEEN | KING | SOFA_BED`, sem repetir, RN128). Responde `201`; valores monetários e área voltam como texto com 2 casas (`"350.00"`).
- `PATCH /api/room-types/:id`: ao menos um campo; `beds` substitui a lista; `isActive: false` desativa de forma definitiva e `isActive: true` responde `400`. Tipo desativado responde `409 ROOM_TYPE_INACTIVE`.
- `POST /api/units/:unitId/rooms`: `roomTypeId` (do mesmo hotel da unidade, RN009, RN132), `number` (até 20 caracteres, único na unidade, RN008), `floor` (inteiro de -5 a 200), `isAccessible` (padrão `false`), `administrativeNotes` (opcional), `status` (`AVAILABLE`, `UNAVAILABLE` ou `MAINTENANCE`, padrão `AVAILABLE`, RN130) e `price` (opcional, preço do quarto, RN010). Responde `201`.
- O quarto devolve `price` (preço do quarto ou `null`), `effectivePrice` (`price` ou, sem ele, o preço padrão do tipo) e o resumo do tipo (`id`, `name`, `defaultPrice`).
- `PATCH /api/rooms/:id`: ao menos um campo entre `roomTypeId`, `number`, `floor`, `isAccessible`, `administrativeNotes`, `status`, `price` e `isActive`. `price: null` remove o preço do quarto (RN131). `isActive: false` desativa (`status` passa a `INACTIVE`) e não pode vir junto com `status`. Quarto desativado responde `409 ROOM_INACTIVE`.
- `DELETE /api/rooms/:id` e `DELETE /api/room-types/:id`: respondem `200` com `{ id, outcome }`, em que `outcome` é `DELETED` (sem histórico) ou `DEACTIVATED` (com histórico, RN011, RN133).
- `/api/room-types/:id/images` (RF016, doc 22): mesmo contrato da galeria da unidade (`/api/units/:id/images`), com a foto devolvendo `roomTypeId` no lugar de `unitId`, sem capa (nenhum `isCover` na resposta; `POST` recebe só `assetId` e `PATCH` só `position`, obrigatório) e sem limite de quantidade. Escrita só com o hotel em `DRAFT` e o tipo ativo (`409 ROOM_TYPE_INACTIVE`); a leitura também mostra a galeria de um tipo desativado. Tipo inexistente ou de hotel alheio responde `404 ROOM_TYPE_NOT_FOUND`; foto fora do tipo, `404 ROOM_TYPE_IMAGE_NOT_FOUND`. Os quartos físicos exibem as fotos do tipo.
- Preço por período (RF057, RN025, doc 25 §10): `POST /api/rooms/:id/price-periods` recebe `startDate` e `endDate` (`AAAA-MM-DD`, inclusivas, `startDate <= endDate`) e `price` (positivo, até 2 casas). O `GET` devolve os períodos do quarto por `startDate` crescente, sem paginação, cada um com `{ id, roomId, startDate, endDate, price, createdAt, updatedAt }`. O `PATCH` aceita qualquer subconjunto desses campos (ao menos um). O `DELETE` remove o período e responde `{ id }`. Escrita com o hotel em `DRAFT` ou `PUBLISHED` (RN129) e o quarto ativo (`409 ROOM_INACTIVE`). `startDate` anterior a hoje responde `400`. Período já iniciado (`startDate` anterior a hoje) não é alterado nem excluído: `409 PRICE_PERIOD_PAST`. Datas sobrepostas a outro período do quarto respondem `409 PRICE_PERIOD_OVERLAP`; períodos encostados (um termina no dia 10, o outro começa no 11) são aceitos. Período inexistente ou de hotel alheio responde `404 PRICE_PERIOD_NOT_FOUND`. Não há período por tipo de quarto.
- O corpo de `POST /api/units/:unitId/rooms` informa `roomTypeId`, que deve pertencer ao mesmo hotel da unidade. Número repetido na unidade responde `409 ROOM_NUMBER_ALREADY_EXISTS`.

### Catálogo público

```text
GET /api/public/hotels/:id
GET /api/public/hotels/:id/reviews
GET /api/public/units/:id
GET /api/public/rooms/:id
```

- Leituras sem login para as páginas de hotel, unidade e quarto (doc 18). Só aparece hotel `PUBLISHED` e ativo (RN003); unidade, tipo e quarto também precisam estar ativos, e o quarto em `AVAILABLE` (`MAINTENANCE` e `UNAVAILABLE` ficam de fora). Qualquer outro caso responde `404` (`HOTEL_NOT_FOUND`, `UNIT_NOT_FOUND` ou `ROOM_NOT_FOUND`), sem revelar que o item existe.
- Nunca devolvem CNPJ, e-mail do hotel, proprietário, gestores, `reviewNotes`, `status`, `administrativeNotes`, `overbookingPercentage` nem `cloudinaryPublicId`. As fotos trazem `id`, `url`, `position`, `width`, `height` e, em hotel e unidade, `isCover`. Comodidades: só as ativas, `{ id, name }` em ordem alfabética.
- Hotel: `id`, `name`, `description`, `category`, `rating` (`{ average, count }`, média das avaliações visíveis dos quartos do hotel; `{ null, 0 }` sem avaliações), `images`, `amenities`, `acceptances` (mesmo formato de `GET /api/hotels/:id/acceptances`), `policies` ativas (`id`, `type`, `title`, `description`) e `units` ativas (`id`, `name`, `address` com bairro, cidade, UF, `latitude` e `longitude`, e `coverImage` ou `null`).
- Unidade: `id`, `name`, `email`, `checkInTime` e `checkOutTime` (`HH:mm`), `address` completo com `latitude`/`longitude` (texto, `null` enquanto não geocodificada), `phones`, `images`, `amenities`, `hotel` (`id`, `name`, `category`) e `rooms` (por número: `id`, `number`, `floor`, `isAccessible`, `effectivePrice` e o tipo com `id`, `name`, `maxGuests`, `areaM2`).
- Avaliações do hotel (RF071-077): `?page&pageSize` (padrão 1 e 20, máximo 100), só avaliações com `is_hidden = false` dos quartos do hotel, mais novas primeiro; `data: { items, summary, page, pageSize, total }`; `summary`: `average` e `count` (como `rating` do hotel) e `criteria` (média de cada critério com 1 casa ou `null`). Cada item: `id`, `overallScore`, `scores` (5 critérios), `comment`, `createdAt`, `authorName` (primeiro nome e inicial do sobrenome, "Mariana S."), `roomTypeName`, `stayCheckOut` (`AAAA-MM-DD` da reserva), `isOwn` (`true` só para o autor logado), `media` da avaliação (como em `POST /api/reviews/:id/media`), `reply` (`{ content, createdAt }` da resposta do gestor ou `null`) e `authorComments` (`id`, `content`, `createdAt`, `media`), por criação. Nunca devolve id ou nome completo do autor, id do quarto da reserva nem `cloudinaryPublicId`.
- Quarto: `id`, `number`, `floor`, `isAccessible`, `effectivePrice` (preço do quarto ou, sem ele, o preço padrão do tipo; sem período nem promoção), `amenities`, `roomType` (`id`, `name`, `description`, `maxGuests`, `areaM2`, `beds`, `amenities` e as fotos do tipo), `unit` (`id`, `name`, horários e `address` resumido) e `hotel` (`id`, `name`, `category`).

### Home

```text
GET /api/home
```

- Público (RF083-085): `popularDestinations` (`city`, `state`, `checkIns`; até 8, regra no doc 23), `topRatedHotels` (`[]` até existirem avaliações) e `offers` (RF085: até 8 promoções ativas, com `valid_from <= hoje <= valid_until`, `stay_until >= hoje`, usos restantes e ao menos um alvo no catálogo público, por `validUntil` e `id` crescentes; cada uma `id`, `name`, `discountType`, `discountValue`, `minimumNights`, `stayFrom`, `stayUntil`, `validUntil` e `hotel` (`id`, `name`, `category`, `coverImage` ou `null`); sem datas, a oferta não traz preço).

### Search

```text
GET /api/search
GET /api/search/recent
GET /api/availability
```

- `GET /api/search?q&city&state&neighborhood&checkIn&checkOut&adults&children&rooms&minPrice&maxPrice&minRating&amenityIds&accessible&acceptsPets&bedTypes&minArea&maxArea&lat&lng&radiusKm&sort&page&pageSize` (público, RF030-046): um cartão por unidade ativa de hotel `PUBLISHED` e ativo. `q` procura no nome do hotel e da unidade; `city` e `neighborhood` por trecho; `state` é a UF exata; texto até 150 caracteres, sem distinção de caixa e acento (collation). "Região" (RF031) não existe no modelo e é coberta por cidade, UF e bairro. `checkIn`/`checkOut` são opcionais e andam juntos, com as regras de `GET /api/availability`; com datas, só contam os quartos livres na estadia (mesma regra de ocupação de `GET /api/availability`). `adults` 1-50 (padrão 1), `children` 0-50 (padrão 0, criança conta como hóspede, RN017) e `rooms` 1-20 (padrão 1), com ao menos um hóspede por quarto. A unidade entra se tem ao menos `rooms` quartos públicos (livres, com datas) e os `rooms` maiores somam capacidade para `adults + children`. Filtros (RF034-041, combináveis, todos opcionais): `accessible=true`, `bedTypes` (lista de `BedType` separada por vírgula, basta uma cama do tipo) e `minArea`/`maxArea` (m² do tipo) restringem os quartos que contam, logo todos os quartos do grupo os atendem; `amenityIds` (até 20 UUIDs separados por vírgula) exige todas, cada uma no hotel, na unidade ou em um quarto contado (ou no tipo dele); `acceptsPets=true` exige `HOTEL_ACCEPTANCE` `PETS` com `is_allowed`; `minPrice`/`maxPrice` (decimais, inclusivos) só com datas e comparam o `price` do cartão; `minRating` 1-5 compara a média (sem avaliações, nenhuma unidade passa); `lat`, `lng` (no Brasil) e `radiusKm` 1-200 andam juntos e mantêm só unidades com coordenadas a até `radiusKm` (Haversine); mínimo maior que o máximo é 422. Cartão: `unitId`, `unitName`, `hotel { id, name, category }`, `location` (`neighborhood`, `city`, `state`, `latitude`, `longitude` em string ou `null`), `coverImage` (`url`, `width`, `height` ou `null`), `availableRoomCount`, `price` (com datas, `totalPrice` da estadia do quarto contado mais barato pelo `PricingService`, já com a melhor promoção, em string; sem datas `null`), `originalPrice` (RF085: total do mesmo quarto sem a promoção, subtotal mais taxa de serviço, para exibir riscado; `null` sem desconto ou sem datas), `rating { average, count }` (média das avaliações visíveis dos quartos da unidade, doc 23; `{ null, 0 }` sem avaliações). Ordem (`sort`, RF042-046): `relevance` (padrão, decrescente, doc 23), `price_asc`/`price_desc` (`price` do cartão; exige datas, senão 422), `rating` (média decrescente) ou `distance` (Haversine a partir de `lat`/`lng`, obrigatórios, senão 422; `radiusKm` opcional só nesta ordem, sem ele não filtra); valor desconhecido é 422. Sem preço, nota ou coordenadas vai para o fim; empate por nome do hotel, nome da unidade e id. Lista paginada conforme o contrato. Resposta com `searchId` (id em `SEARCH_HISTORY`, ou `null`). Lista ordenada em cache Redis `search:{hash}` (filtros normalizados e `sort`, sem página) por 5 min (doc 11); Redis fora não falha a busca. Usuário logado com datas na página 1 grava `SEARCH_HISTORY` (RF086): `destination` junta `q`, bairro, cidade e UF; `filters` com `q`, `city`, `state`, `neighborhood`, `adults`, `children`, `rooms` e os filtros acima (`null` quando ausentes); `guests = adults + children`; busca idêntica anterior é substituída; mantém as 10 últimas; falha na gravação não falha a busca (`searchId: null`).
- `GET /api/search/recent` (usuário logado, qualquer papel, RF086): `data: { items }` com até 10 pesquisas do próprio usuário, da mais recente à mais antiga: `id`, `destination`, `checkIn`, `checkOut`, `guests`, `filters`, `createdAt`.
- `GET /api/availability?unitId&checkIn&checkOut&guests` (público): datas `AAAA-MM-DD`, check-out depois do check-in, check-in de hoje (`America/Sao_Paulo`) até 1 ano à frente (`400 INVALID_BOOKING_PERIOD`), `guests` de 1 a 50 (padrão 1). Unidade fora do catálogo público: `404 UNIT_NOT_FOUND`. Responde `data: { unitId, checkIn, checkOut, guests, rooms }`, quartos livres por número (`id`, `number`, `floor`, `isAccessible`, `roomType { id, name, maxGuests }`), sem preço até a BE-40. Ocupa o quarto: status diferente de `AVAILABLE`, quarto ou tipo inativo, `ROOM_BLOCK` ou `UNIT_BLOCK` sobreposto, item de reserva `CONFIRMED` ou `PENDING_PAYMENT` com hold ativo sobreposto (doc 11).

### Reservation

```text
POST /api/reservation-holds
DELETE /api/reservation-holds/:id
POST /api/reservations
GET /api/reservations
GET /api/reservations/:id
GET /api/hotels/:id/reservations
PATCH /api/reservations/:id
POST /api/reservations/:id/cancel-room
POST /api/reservations/:id/no-show
POST /api/reservations/:id/complete
```

- `POST /api/reservation-holds` (CUSTOMER): `{ roomIds, checkIn, checkOut }`, 1 a 20 quartos da mesma unidade pública, estadia de até 365 noites, datas como em `GET /api/availability`. Revalida a disponibilidade no MySQL e trava cada quarto+noite no Redis por 15 min, todos ou nenhum. `201` com `data: { holdId, unitId, roomIds, checkIn, checkOut, expiresAt }`. Quarto ocupado ou em hold: `409 ROOM_NOT_AVAILABLE`; quarto fora do catálogo: `404 ROOM_NOT_FOUND`; Redis fora: `503`. O prazo nunca é renovado (RN034).
- `DELETE /api/reservation-holds/:id` (CUSTOMER): libera o hold do próprio cliente (`data: { holdId }`); de outro cliente ou expirado: `404 HOLD_NOT_FOUND`.
- `POST /api/reservations` (CUSTOMER): `{ holdId, guests }` (hóspedes como na BE-43, cada um com `roomId` de um quarto do hold). Quartos e datas vêm do hold do próprio cliente; ausente, alheio ou expirado: `409 HOLD_EXPIRED`. Numa transação: revalida e trava os quartos (`409 ROOM_NOT_AVAILABLE`, nada gravado), quarto fora do catálogo `404 ROOM_NOT_FOUND`, check-in no horário da unidade pelo menos 1 h à frente e até 1 ano (`400 INVALID_BOOKING_PERIOD`), hóspedes (`400 INVALID_GUEST_DATA`), preço (doc 12). Grava `RESERVATION` `PENDING_PAYMENT` com `hold_expires_at` = `expiresAt` do hold (que não é liberado no Redis), itens com snapshot, noites e hóspedes; publica `RESERVATION_CREATED` depois do commit. `201` com `data: { id, code, status, checkIn, checkOut, holdExpiresAt, totals, maxInstallments, rooms, createdAt }` (`maxInstallments`: parcelas máximas no cartão de crédito pelo bruto, doc 12) (`rooms[]`: `roomNumber`, `roomTypeName`, `unitName`, valores, `nights`, `guests` sem CPF). Repetir com o mesmo `holdId`, inclusive em paralelo, responde `200` com a mesma reserva.
- `GET /api/reservations/:id` (CUSTOMER, MANAGER, ADMIN): o cliente da reserva, o gestor proprietário ou adicional do hotel ou o `ADMIN`; qualquer outro `404 RESERVATION_NOT_FOUND`. Mesmo corpo do `POST` (hóspedes sem CPF) com `unit { id, name, checkInTime, checkOutTime }`, `hotel { id, name }`, `review` por quarto (`{ id }` ou `null`) e `cancellationPolicy { refundDeadline, isRefundable }` (regra do cliente, RN039: reembolso integral até 24 h antes do check-in no horário da unidade).
- `GET /api/reservations?status&tab&page&pageSize` (CUSTOMER): só as reservas do próprio cliente, `createdAt` decrescente, lista paginada. `tab` (hoje em `America/Sao_Paulo`): `upcoming` = `CONFIRMED`/`PARTIALLY_CANCELLED` com check-out depois de hoje ou `PENDING_PAYMENT` com hold ativo, `checkIn` crescente; `past` = `COMPLETED`/`NO_SHOW` ou `CONFIRMED`/`PARTIALLY_CANCELLED` com check-out até hoje, `checkIn` decrescente; `cancelled` = `CANCELLED` ou `PENDING_PAYMENT` com hold vencido, `createdAt` decrescente. Item resumido: `id`, `code`, `status`, `checkIn`, `checkOut`, `holdExpiresAt`, `totalAmount`, `roomCount`, `unit { id, name }`, `hotel { id, name }`, `createdAt`.
- `GET /api/hotels/:id/reservations?unitId&from&to&status&page&pageSize` (MANAGER proprietário ou adicional; outro `404 HOTEL_NOT_FOUND`): reservas com quarto do hotel, `checkIn` crescente, item como na lista do cliente. `from`/`to` (`AAAA-MM-DD`, juntos, `from < to`) pegam estadias que se sobrepõem ao período (`checkIn < to` e `checkOut > from`).
- `PATCH /api/reservations/:id` (CUSTOMER dono da reserva; outro `404 RESERVATION_NOT_FOUND`): `{ checkIn, checkOut, roomIds, guests }` altera a estadia (RF062); `{ guests }` altera só os hóspedes (RF063); datas e quartos andam juntos. Só reserva `CONFIRMED` ou `PARTIALLY_CANCELLED` com item ativo e com 24 h ou mais até o check-in atual no horário da unidade (RN041, RN042), senão `409 RESERVATION_CANNOT_BE_CHANGED`. Estadia, numa transação com a reserva travada: quartos da mesma unidade (`400`), disponibilidade revalidada ignorando a própria reserva (`409 ROOM_NOT_AVAILABLE`, nada gravado), regras de data e hóspedes do `POST`, preço novo (doc 12); itens ativos antigos viram `CANCELLED` (motivo "Alteração da reserva.", histórico preservado, RNF019), itens novos e a reserva ficam `PENDING_PAYMENT` com novo `hold_expires_at` (15 min), datas e totais da nova configuração; depois do commit publica `RESERVATION_CHANGED` e um `REFUND_REQUESTED` por item antigo pago com seu `total_price` (RN043, RN112). Reembolsos acima do saldo pago (doc 12): `409 REFUND_FAILED`, nada gravado. Só hóspedes: substitui os hóspedes dos itens ativos (os antigos ficam com `replaced_at`), sem mudar preço, status ou pagamento. `200` com `data: { reservation, change: { type: "STAY" | "GUESTS", refunds: [{ reservationRoomId, amount }] } }` (`reservation` como no `GET`).
- `POST /api/reservations/:id/cancel-room` (CUSTOMER dono da reserva, MANAGER proprietário ou adicional do hotel; outro `404 RESERVATION_NOT_FOUND`): `{ reservationRoomId, reason }` (motivo 1-1000). Item de outra reserva: `404 RESERVATION_ROOM_NOT_FOUND`. Prazo contado até o check-in no horário da unidade (`America/Sao_Paulo`): cliente cancela sempre, com reembolso do `total_price` com 24 h ou mais e sem reembolso com menos (RN039, RN077); gestor só com 48 h ou mais, sempre com reembolso (RN040), senão `409 RESERVATION_CANNOT_BE_CANCELLED`. Item `COMPLETED`/`NO_SHOW`: `409 RESERVATION_CANNOT_BE_CANCELLED`. Item `PENDING_PAYMENT` cancela sem reembolso (nada pago). Numa transação com a reserva travada: item `CANCELLED` com data, motivo e autor; reserva `PARTIALLY_CANCELLED` ou `CANCELLED` quando sai o último item ativo; totais não mudam. Reembolso acima do saldo pago do pagamento (doc 12): `409 REFUND_FAILED`, nada gravado. Depois do commit publica `RESERVATION_ROOM_CANCELLED` e, com reembolso, `REFUND_REQUESTED` (`reservationRoomId`, `amount`). `200` com `data: { reservation, cancellation: { reservationRoomId, isAlreadyCancelled, isRefundable, refundAmount } }` (`reservation` como no `GET`). Repetir com um item já cancelado responde `200` com `isAlreadyCancelled: true`, sem gravar nem publicar.
- `POST /api/reservations/:id/no-show` e `POST /api/reservations/:id/complete` (MANAGER proprietário ou adicional do hotel; outro `404 RESERVATION_NOT_FOUND`), sem corpo: valem para a reserva inteira. Só reserva `CONFIRMED` ou `PARTIALLY_CANCELLED` cujos itens não cancelados estão todos `CONFIRMED`; no-show a partir do check-in e conclusão a partir do check-out, no horário da unidade (`America/Sao_Paulo`); senão `409 INVALID_RESERVATION_STATUS`. Numa transação com a reserva travada, itens `CONFIRMED` e a reserva viram `NO_SHOW` ou `COMPLETED` (atualização condicional no status lido); itens `CANCELLED` ficam. Sem reembolso nem evento. `200` com `data: { reservation }` (como no `GET`).

### Reviews

```text
GET /api/hotels/:id/reviews
POST /api/reviews
POST /api/reviews/:id/media
POST /api/reviews/:id/comments
POST /api/reviews/:id/replies
POST /api/reviews/:id/report
```

`comments` é usado pelo autor da avaliação e aceita mídia. `replies` é usado pelo gestor do hotel e aceita somente texto.

- `GET /api/hotels/:id/reviews?page&pageSize` (MANAGER proprietário ou adicional; outro ou inexistente `404 HOTEL_NOT_FOUND`; ADMIN `403`): todas as avaliações dos quartos do hotel, inclusive as ocultas, mais novas primeiro; `data: { items, page, pageSize, total }`. Item como em `GET /api/public/hotels/:id/reviews` (sem `isOwn`) mais `isHidden` e `myReport` (a denúncia do próprio gestor: `{ status, reason, createdAt }` ou `null`).

- `POST /api/reviews` (CUSTOMER dono da reserva; outro ou inexistente `404 RESERVATION_ROOM_NOT_FOUND`): `{ reservationRoomId, overallScore, scores: { cleanliness, location, service, comfort, valueForMoney }, comment }`, notas inteiras de 1 a 5 (RN052, RN053) e comentário de 1 a 2000 caracteres. Uma avaliação por quarto da reserva (doc 25 §18), só com o item `COMPLETED` (estadia concluída pelo gestor após o checkout, RN079), senão `409 REVIEW_NOT_ALLOWED`; já avaliado `409 REVIEW_ALREADY_EXISTS`. Não há edição (RN054). `201` com `data: { review: { id, reservationRoomId, userId, overallScore, scores, comment, createdAt } }`.
- `POST /api/reviews/:id/media` (CUSTOMER autor da avaliação; outro ou inexistente `404 REVIEW_NOT_FOUND`): `{ assetId }` do `sign-upload` com `scope: "REVIEW"`. O servidor procura o asset como imagem e depois como vídeo no Cloudinary e confere formato (JPG/JPEG; MP4, WebM, MOV), `bytes` e `duration` reais (vídeo até 10 s; duração ausente é recusada); fora disso apaga o asset e responde `400` (`INVALID_MEDIA_TYPE`, `MEDIA_TOO_LARGE`, `VIDEO_TOO_LONG`). Arquivo não enviado `404 MEDIA_NOT_FOUND`. Numa transação com a avaliação travada recusa a 5ª mídia (`409 REVIEW_MEDIA_LIMIT_REACHED`, asset apagado) e asset já registrado (`409 MEDIA_IN_USE`). Anexar mídia não é edição (RN054); não há remoção. `201` com `data: { media: { id, reviewId, type, url, format, bytes, width, height, durationSeconds, createdAt } }` (`durationSeconds` string com 2 casas ou `null`).
- `POST /api/reviews/:id/comments` (CUSTOMER autor da avaliação; outro ou inexistente `404 REVIEW_NOT_FOUND`; MANAGER/ADMIN `403`): `{ content, assetIds }`, texto de 1 a 2000 caracteres e de 0 a 4 `assetId` distintos (RN080; mais é `400`), outra chave é `400`. As mídias vêm do `sign-upload` com `scope: "REVIEW"` e `targetId` da avaliação e são conferidas como em `/media` (inválida é apagada; `404 MEDIA_NOT_FOUND`). Numa transação com a avaliação travada grava `REVIEW_COMMENT` `AUTHOR_COMMENT` e as mídias com `review_comment_id` (asset já registrado `409 MEDIA_IN_USE`, nada gravado). O teto de 4 é por comentário e não conta as mídias da avaliação. Thread livre: vários comentários, inclusive com a avaliação oculta. A avaliação original não muda (RN054). Sem edição nem remoção. `201` com `data: { comment: { id, reviewId, authorUserId, content, createdAt, media: [...] } }` (`media` como em `/media`).
- `POST /api/reviews/:id/replies` (MANAGER proprietário ou adicional do hotel do quarto avaliado; outro ou inexistente `404 REVIEW_NOT_FOUND`; ADMIN `403`): `{ content }` de 1 a 2000 caracteres, só texto (RN080): outra chave, como `assetId`, é `400`. Uma resposta pública por avaliação, de qualquer gestor do hotel (RN056): numa transação com a avaliação travada, outra já gravada responde `409 REVIEW_REPLY_ALREADY_EXISTS`. Vale com avaliação oculta e em qualquer status do hotel. Grava `REVIEW_COMMENT` `MANAGER_REPLY` e, depois do commit, publica `REVIEW_REPLIED` (`reviewId`, `replyId`, `hotelId`, `reviewAuthorUserId`, `managerUserId`); falha na publicação só vai para o log. Sem edição nem remoção. `201` com `data: { reply: { id, reviewId, authorUserId, content, createdAt } }`.
- `POST /api/reviews/:id/report` (MANAGER proprietário ou adicional do hotel do quarto avaliado; outro ou inexistente `404 REVIEW_NOT_FOUND`; ADMIN `403`): `{ reason }` de 1 a 1000 caracteres, outra chave é `400`. Gestor não apaga avaliação, só denuncia (RN057, RF076). Uma denúncia por avaliação e gestor, em qualquer status: numa transação com a avaliação travada, outra do mesmo gestor responde `409 REVIEW_REPORT_ALREADY_EXISTS`. Vale com avaliação oculta e em qualquer status do hotel. Grava `REVIEW_REPORT` `PENDING`, sem evento; a avaliação não muda até a decisão do admin. `201` com `data: { report: { id, reviewId, reportedByUserId, reason, status, createdAt } }`.
- Média (`rating`/`reviews`): calculada na leitura sobre `overall_score` das avaliações com `is_hidden = false`, número com 1 casa decimal (arredondamento comum) ou `null` sem avaliações.

### Favorites

```text
GET /api/favorite-hotel-lists
POST /api/favorite-hotel-lists
POST /api/favorite-hotel-lists/:id/items
DELETE /api/favorite-hotel-lists/:id/items/:itemId
GET /api/favorite-room-lists
POST /api/favorite-room-lists
POST /api/favorite-room-lists/:id/items
DELETE /api/favorite-room-lists/:id/items/:itemId
```

- Listas de hotéis (RN058, RN059): só `CUSTOMER` (MANAGER/ADMIN `403`), sempre listas do próprio usuário; de outro ou inexistente `404 FAVORITE_LIST_NOT_FOUND`.
- `GET /api/favorite-hotel-lists`: todas as listas, sem paginação, por criação. `data: { lists: [{ id, name, createdAt, items: [{ id, listId, hotelId, hotelName, hotelStatus, createdAt }] }] }`. Item de hotel que deixou de ser `PUBLISHED` continua na lista, com `hotelStatus`.
- `POST /api/favorite-hotel-lists`: `{ name }` de 1 a 100 caracteres (trim), outra chave `400`; nome repetido do mesmo usuário `409 FAVORITE_LIST_ALREADY_EXISTS`. `201` com `data: { list: { id, name, createdAt, items: [] } }`.
- `POST /api/favorite-hotel-lists/:id/items`: `{ hotelId }`, outra chave `400`; hotel inexistente ou não `PUBLISHED` `404 HOTEL_NOT_FOUND`; já na lista `409 FAVORITE_ITEM_ALREADY_EXISTS`. `201` com `data: { item }`.
- `DELETE /api/favorite-hotel-lists/:id/items/:itemId`: remove fisicamente (doc 25 §19), em qualquer status do hotel; item fora da lista `404 FAVORITE_ITEM_NOT_FOUND`. `200` com `data: { item }`.
- Listas de quartos: mesmas regras e respostas, em tabelas separadas (lista de hotel não aceita quarto e vice-versa; o mesmo nome pode existir nos dois tipos). Item: `{ id, listId, roomId, roomNumber, roomTypeName, isRoomActive, unitId, unitName, hotelId, hotelName, hotelStatus, createdAt }`. `POST /api/favorite-room-lists/:id/items` recebe `{ roomId }`; quarto fora do catálogo público (inativo, não `AVAILABLE`, tipo ou unidade inativos, hotel não `PUBLISHED`) `404 ROOM_NOT_FOUND`; o item continua na lista se o quarto sair do catálogo depois.
- Não há renomear nem excluir lista.

### Notificações internas

As três rotas exigem uma sessão de usuário ativo (RF095, RF098). As consultas e alterações usam o destinatário da sessão.

- `GET /api/notifications?page=&pageSize=&unreadOnly=`: retorna `data: { items, page, pageSize, total, unreadCount }`. `unreadOnly=true` lista só as não lidas. Omitir o filtro ou enviar `false` lista todas. Outros valores retornam `400 VALIDATION_ERROR`. `total` respeita o filtro, e `unreadCount` conta todas as não lidas do usuário. Ordem por `createdAt` decrescente e `id` decrescente em caso de empate. Cada item contém `id`, `type`, `title`, `message`, `metadata`, `isRead` e `createdAt`.
- `POST /api/notifications/:id/read`: sem corpo. Marca uma notificação do usuário como lida e retorna `data: { id, isRead: true }`, inclusive quando já está lida. ID inexistente ou de outro destinatário retorna `404 NOTIFICATION_NOT_FOUND`.
- `POST /api/notifications/read-all`: sem corpo. Marca todas as não lidas do usuário e retorna `data: { updatedCount }` com o número de alterações, inclusive zero.

### Dashboard do gestor

```text
GET /api/manager/dashboard?hotelId&unitId&roomTypeId&from&to
```

- Só `MANAGER` (RF099, RF101, RF105, doc 14). Sem `hotelId` soma todos os hotéis de que é proprietário ou gestor adicional; hotel, unidade ou tipo de outro gestor (ou unidade/tipo fora do `hotelId`) responde `404` (`HOTEL_NOT_FOUND`, `UNIT_NOT_FOUND`, `ROOM_TYPE_NOT_FOUND`). `from`/`to` (`AAAA-MM-DD`, juntos, `from < to`, até 366 dias); sem eles, o mês corrente em `America/Sao_Paulo`. O período conta pela data de check-in.
- `data`: `period`, `filters`, `reservations { count, cancellations, noShows, pendingPayments, checkInsToday }`, `revenue { grossAmount, platformCommission, netAmount, averageTicket }`, `occupancy { soldNights, availableNights, rate }`, `topRooms` (5: `roomId`, `number`, `roomTypeName`, `unitId`, `unitName`, `reservations`), `reviews { average, count }` (avaliações visíveis dos quartos do escopo, sem recorte de período) e `overbooking { alerts: [{ unitId, unitName, date, occupied, physicalCapacity }] }` (RN051).
- `count`: reservas com item `CONFIRMED` ou `COMPLETED`; faturamento e comissão somam esses itens (`netAmount` = bruto − comissão; ticket médio = bruto ÷ `count`, arredondado para baixo). `cancellations`, `noShows`: itens nesses status; `pendingPayments`: itens `PENDING_PAYMENT` com hold ativo; `checkInsToday`: itens `CONFIRMED` com check-in hoje (não depende do período).
- Ocupação: noites vendidas (itens `CONFIRMED`, `COMPLETED`, `NO_SHOW`) ÷ capacidade física por noite (RN050: quartos ativos, de tipo ativo, `AVAILABLE`, sem bloqueio), em porcentagem com 2 casas; pode passar de 100 com overbooking. Alerta quando as noites vendidas de uma unidade passam da capacidade física.
- Cache Redis `manager:dashboard:{userId}:{hash}` por 1 min (doc 11), sem invalidação; falha no Redis só vai para o log.

### Admin

```text
GET /api/admin/dashboard
GET /api/admin/hotels
POST /api/admin/hotels/:id/approve
POST /api/admin/hotels/:id/block
POST /api/admin/hotels/:id/request-changes
POST /api/admin/hotels/:id/unblock
GET /api/admin/users
POST /api/admin/users/:id/deactivate
POST /api/admin/users/:id/reactivate
PATCH /api/admin/reservations/:id
GET /api/admin/review-reports
POST /api/admin/review-reports/:id/accept
POST /api/admin/review-reports/:id/reject
GET /api/admin/jobs
POST /api/admin/jobs/:id/requeue
```

- `GET /api/admin/analytics` (só `ADMIN`, RF100): `from` e `to` opcionais em par (`AAAA-MM-DD`, início inclusivo e fim exclusivo, até 366 dias). O padrão é o mês corrente em `America/Sao_Paulo`. Retorna `data: { period, global, byHotel }`.
  - `global` e cada entrada de `byHotel` trazem `reservations { count, cancellations, noShows }`, `revenue { grossAmount, platformCommission, serviceFee, netAmount, averageTicket }`, `occupancy { soldNights, availableNights, rate }`, `refunds` e `overbooking { period, alerts }`. As entradas por hotel incluem `hotelId` e `hotelName`, inclusive para hotéis sem movimento.
  - Receita e contagem de reservas seguem os itens `CONFIRMED` e `COMPLETED` pelo check-in no período, com uma contagem por reserva em cada escopo. A taxa de serviço é somada dos itens, como a comissão. Cancelamentos e no-shows contam itens pelo check-in. A ocupação usa as noites do período e a capacidade física (RN050).
  - `global` inclui `users` (últimos 30 dias), `hotels` e `reviewReports` (estado atual), conforme o dashboard administrativo. Os alertas globais e por hotel mantêm a janela das próximas 30 noites com fim exclusivo (RN051).
  - `refunds` retorna `null` enquanto não houver uma fonte persistida de reembolsos efetivados.

- `GET /api/admin/dashboard`: só `ADMIN` (RF100, RF106, RF069, doc 14), sem parâmetros e sem cache; datas em `America/Sao_Paulo`. `data`: `users { period { from, to }, newCustomers, newManagers }` (contas `CUSTOMER`/`MANAGER` criadas desde 00:00 de hoje − 30 dias), `hotels { underReview, published, blocked }`, `reviewReports { pending }` (denúncias `PENDING`) e `overbooking { period { from, to }, alerts: [{ hotelId, hotelName, unitId, unitName, date, occupied, physicalCapacity }] }` (RN051): noites de `[hoje, hoje + 30)` de qualquer hotel em que a ocupação passa da capacidade física, com as definições da RN050, ordenadas por noite, hotel e unidade.
- `GET /api/admin/hotels?status=&page=&pageSize=`: apenas `ADMIN`. Lista hotéis (`updatedAt` decrescente) com o resumo do proprietário (sem CPF), usando a paginação do contrato de listas paginadas. O filtro `status` (`DRAFT`, `UNDER_REVIEW`, `PUBLISHED` ou `BLOCKED`) é opcional e combina-se com a paginação; `total` considera somente os hotéis que correspondem ao status informado. Sem `status`, lista todos os status. Com `status=BLOCKED`, cada item traz `lastBlockNote` (`notes` e `createdAt` da última observação de bloqueio, ou `null`).
- `GET /api/admin/users?role=&q=&page=&pageSize=`: apenas `ADMIN` (doc 14). Lista usuários de todos os papéis (`createdAt` decrescente) com `id`, `name`, `email`, `role`, `isActive`, `createdAt` e `updatedAt`, sem CPF, no contrato de listas paginadas. `role` (`CUSTOMER`, `MANAGER` ou `ADMIN`) e `q` (até 100 caracteres, busca parcial em nome ou e-mail) são opcionais e entram no `total`.
- `POST /api/admin/users/:id/deactivate` e `POST /api/admin/users/:id/reactivate`: apenas `ADMIN`. Corpo com `reason` (1 a 1000 caracteres, RN108). Mudam `is_active` e gravam o `AUDIT_LOG` (`DEACTIVATE`/`REACTIVATE`, entidade `USER`, `before_data`/`after_data` com `isActive`) na mesma transação; respondem `200` com o usuário atualizado (mesmos campos da lista). O desativado não autentica e sua sessão deixa de valer na próxima requisição (RN118). O administrador não desativa a si mesmo (`409 CANNOT_DEACTIVATE_SELF`); desativar quem já está inativo ou reativar quem já está ativo responde `409 INVALID_USER_STATUS`; usuário inexistente, `404 USER_NOT_FOUND`. Um administrador pode desativar outro.
- `GET /api/admin/review-reports?status&page&pageSize`: só `ADMIN` (RF076, RN057). `status` de `REVIEW_REPORT` (padrão `PENDING`), paginada, mais antigas primeiro. Item: `{ id, reviewId, reason, status, createdAt, reviewedAt, reviewedByUserId, reportedBy { id, name }, review { id, overallScore, comment, isHidden, createdAt, hotel { id, name } } }`.
- `POST /api/admin/review-reports/:id/accept` e `POST /api/admin/review-reports/:id/reject`: só `ADMIN`, corpo `{ reason }` (1 a 1000, RN108). Numa transação com a avaliação travada, só denúncia `PENDING` é resolvida (outra `409 REVIEW_REPORT_ALREADY_RESOLVED`; inexistente `404 REVIEW_REPORT_NOT_FOUND`). `accept` oculta a avaliação (`is_hidden`, nunca apaga) e marca `ACCEPTED` todas as denúncias pendentes dela; `reject` marca só esta `REJECTED` e mantém a avaliação. Grava `reviewed_by_user_id`, `reviewed_at` e `AUDIT_LOG` (entidade `REVIEW_REPORT`, `HIDE_REVIEW` ou `REJECT_REPORT`, motivo em `reason`). `REVIEWED` não é usado. Avaliação oculta sai das notas e leituras públicas. `200` com `data: { report }` no formato da lista.
- `GET /api/admin/jobs?status=&type=&page=&pageSize=`: só `ADMIN` (DLQ, doc 15, doc 24), lê `JOB_EXECUTION`. `status` `failed` (`DEAD_LETTERED`, padrão) ou `retrying` (`RETRY_SCHEDULED`); `type` opcional, um nome de fila do doc 24. Ordem `createdAt` decrescente; paginação padrão. Item: `{ id, type, status, attempts, lastError, payload, referenceType, referenceId, correlationId, scheduledAt, executedAt, createdAt }` (`payload` com os `sensitiveFields` mascarados).
- `POST /api/admin/jobs/:id/requeue`: só `ADMIN`, corpo `{ reason }` (1 a 1000, RN108). Só job `DEAD_LETTERED` (outro `409 JOB_NOT_DEAD_LETTERED`; inexistente `404 JOB_NOT_FOUND`; payload mascarado `409 JOB_NOT_REQUEUEABLE`). Numa transação, volta o registro para `PENDING` com `attempts = 0` e grava o `AUDIT_LOG` (`REQUEUE`, entidade `JOB_EXECUTION`, `before_data`/`after_data` com `type`, `status`, `attempts`); depois do commit publica o mesmo `jobId` e payload com `attempt = 1` (novo ciclo de 3 tentativas; handlers idempotentes pelo `jobId`). Broker recusou: o registro volta a `DEAD_LETTERED` e responde `503 SERVICE_UNAVAILABLE` (o `AUDIT_LOG` fica). A mensagem antiga continua em `X.dlq`. `200` com `data: { job }` no formato da lista.
- `GET /api/admin/audit-logs?actor=&action=&entity=&entityId=&result=&requestId=&from=&to=&page=&pageSize=`: apenas `ADMIN` (doc 14, RN107), somente leitura. Filtros opcionais: `actor` (UUID do usuário), `action` e `entity` (catálogos do doc 25 §25), `entityId`, `result` (`SUCCESS`/`FAILURE`), `requestId`, `from`/`to` em `AAAA-MM-DD`, dias inclusivos em `America/Sao_Paulo`, cada um opcional, com `from <= to`. Ordem `createdAt` decrescente; paginação padrão. Cada item traz todas as colunas do `AUDIT_LOG` (`beforeData`, `afterData`, `reason`, `result`, `requestId`, `ipAddress`, `userAgent`, `createdAt`) e `actor { id, name, email }`, `null` quando o ator é o sistema. Filtro inválido, `400`.
- `PATCH /api/admin/reservations/:id`: apenas `ADMIN` (RF107). Mesmo corpo, regras, efeitos e resposta do `PATCH /api/reservations/:id` (estadia ou só hóspedes, status `CONFIRMED`/`PARTIALLY_CANCELLED`, até 24 h antes do check-in, reembolso dos itens pagos e novo hold), para a reserva de qualquer cliente, mais `reason` obrigatório (1 a 1000 caracteres, RN108; ausente `400`). Grava o `AUDIT_LOG` (`UPDATE`, entidade `RESERVATION`) na mesma transação da alteração; falha no log desfaz a alteração (RN070). `before_data`/`after_data`: `status`, `checkIn`, `checkOut`, `totalAmount`, `roomIds` e `guestCount` dos itens ativos, sem dados pessoais dos hóspedes. Os itens antigos ficam com `cancelled_by_user_id` do administrador. Reserva inexistente, `404 RESERVATION_NOT_FOUND`.
- As quatro ações de hotel são exclusivas do `ADMIN`, exigem corpo JSON com `reason` (1 a 1000 caracteres, RN108), gravam o `AUDIT_LOG` na mesma transação da mudança de status (RN070, RN122) e respondem `200` com o hotel atualizado. Um status de origem incompatível responde `409 INVALID_HOTEL_STATUS`.
    - `approve`: `UNDER_REVIEW` → `PUBLISHED`.
    - `request-changes`: `UNDER_REVIEW` → `DRAFT`, com `HOTEL_REVIEW_NOTE` (RN105).
    - `block`: `PUBLISHED` ou `UNDER_REVIEW` → `BLOCKED`, com `HOTEL_REVIEW_NOTE` (RN121).
    - `unblock`: `BLOCKED` → `PUBLISHED` ou `DRAFT`, conforme o `targetStatus` do corpo, obrigatório e sem valor padrão (RN106), com `HOTEL_REVIEW_NOTE`.
- O `AUDIT_LOG` guarda o IP, o `User-Agent` e o `x-request-id` da requisição quando disponíveis. O IP vem de `x-forwarded-for` (primeiro endereço) ou `x-real-ip` e é apenas informativo, pois o cliente pode forjá-lo (doc 15).

### Health

```text
GET /api/health
GET /api/health/ready
```

- Rotas públicas, sem cache (`Cache-Control: no-store`), usadas como healthcheck do container e do deploy. Seguem o envelope acima.
- `health` (liveness): não consulta nenhuma dependência e responde `200` com `data: { "status": "ok" }`.
- `health/ready` (readiness): checa o MySQL (`SELECT 1`), o Redis (`PING`) e o RabbitMQ (abre ou reaproveita o canal de publicação) em paralelo, cada um com timeout de 2 s. Com tudo `up`, responde `200` com `data: { "status": "ready", "components": { "mysql": "up", "redis": "up", "rabbitmq": "up" } }`. Com algum componente `down`, responde `503` com `error.code = SERVICE_UNAVAILABLE` e, como exceção ao envelope de erro, também `data: { "status": "not_ready", "components": {...} }`. A resposta nunca traz URL, host, credencial ou mensagem do erro; o componente que falhou vai para o log do servidor (`warn`).
- `GET /api/metrics` (só ADMIN; sem sessão `401`, outro papel `403`): métricas da aplicação no formato texto do Prometheus (`prom-client`), sem envelope e sem cache. Contadores do processo web (requisições por rota normalizada/método/status e latência, holds criados/expirados, reservas criadas/confirmadas/canceladas, conflitos de disponibilidade por código) e contagens lidas a cada coleta (`JOB_EXECUTION` por tipo e status e `PAYMENT` por status, do banco; mensagens em cada `X.dlq`, do RabbitMQ). Os contadores do worker ficam no endpoint do próprio worker (doc 24). Rótulos só com valores fixos: nunca ids, e-mail ou outro dado pessoal.

### Payments

```text
POST /api/payments/create-intent
POST /api/payments/webhook
POST /api/refunds
```

- `POST /api/payments/create-intent` (CUSTOMER dono da reserva; outro `404 RESERVATION_NOT_FOUND`): `{ reservationId, method, installments }` (`method` em `CREDIT_CARD | DEBIT_CARD | PIX`; `installments` de 1 a 12, padrão 1). O valor é sempre o `total_amount` da reserva; valor enviado pelo cliente é ignorado. Só reserva `PENDING_PAYMENT` (`409 INVALID_RESERVATION_STATUS`) com hold ativo (`409 HOLD_EXPIRED`). Mais de 1 parcela só em `CREDIT_CARD` com bruto acima de R$ 1.500,00 (`400`). PIX expira com o hold; menos de 60 s de hold restante: `409 PAYMENT_FAILED`. Grava `PAYMENT` `PENDING` e cria o PaymentIntent no Stripe. `201` com `data: { id, reservationId, method, installments, amount, status, holdExpiresAt, clientSecret }`. Repetir o mesmo pedido responde `200` com o mesmo pagamento; mudar método ou parcelas cancela o anterior no Stripe e cria outro. Pagamento já em processamento ou pago no Stripe: `409 PAYMENT_IN_PROGRESS`. Stripe recusa a forma de pagamento: `409 PAYMENT_FAILED` e a tentativa fica `FAILED`. Stripe indisponível ou sem chave de teste: `503 SERVICE_UNAVAILABLE`. Nunca confirma a reserva (webhook).
- `POST /api/payments/webhook` (pública, só com assinatura válida do Stripe no header `stripe-signature`, calculada sobre o corpo bruto): `200` com `data: { received: true }` para evento processado, repetido ou ignorado. Assinatura ausente ou inválida `400 VALIDATION_ERROR`; sem `STRIPE_WEBHOOK_SECRET` ou chave de teste `503 SERVICE_UNAVAILABLE`; erro interno `500`, e o Stripe reenvia. Regras no doc 12.

## Regra

Rotas não devem conter regra de negócio complexa. Devem validar, autorizar, delegar a services e formatar resposta.


## Media

```text
POST /api/media/sign-upload
DELETE /api/media/:id
```

- Escopos de galeria: só o `MANAGER` proprietário ou adicional do hotel do alvo (RN110); alvo de outro hotel ou inexistente responde `404` (`HOTEL_NOT_FOUND`, `UNIT_NOT_FOUND` ou `ROOM_TYPE_NOT_FOUND`). Escopo `REVIEW`: só o `CUSTOMER` autor da avaliação (`targetId` = id da avaliação), sem exigência de status do hotel; outra avaliação `404 REVIEW_NOT_FOUND`. Papel errado para o escopo (ou `ADMIN`), `403`. Nenhum binário passa pela API (RNF029): o cliente envia o arquivo direto ao Cloudinary.
- `sign-upload`: corpo `scope` (`HOTEL`, `UNIT`, `ROOM_TYPE` ou `REVIEW`), `targetId`, `fileName`, `mimeType`, `bytes` e `durationSeconds` (só vídeo, e vídeo só em `REVIEW`). Nas galerias exige o hotel em `DRAFT` (`409 INVALID_HOTEL_STATUS`). Valida MIME, extensão e tamanho declarados (doc 22) e responde `200` com `assetId`, `publicId` (`{pasta}/{targetId}/{assetId}`, gerado pela aplicação), `folder`, `resourceType`, `allowedFormats`, `maxBytes`, `uploadUrl`, `cloudName`, `apiKey`, `timestamp`, `signature` e `expiresAt` (`timestamp` + 1 h, validade da assinatura no Cloudinary). Nunca devolve o `CLOUDINARY_API_SECRET`.
- `DELETE /api/media/:id?scope=...&targetId=...`: `:id` é o `assetId` devolvido pelo `sign-upload`; a rota remonta o `publicId` e apaga o asset do Cloudinary só se ele ainda não estiver numa tabela de imagem ou em `REVIEW_MEDIA` (senão `409 MEDIA_IN_USE`); no escopo `REVIEW` tenta como imagem e depois como vídeo. Serve para limpar um upload cujo cadastro falhou. Responde `200` com `assetId` e `publicId`, ou `404 MEDIA_NOT_FOUND`.

## Promotions

```text
GET /api/manager/promotions
POST /api/manager/promotions
PATCH /api/manager/promotions/:id
POST /api/manager/promotions/:id/activate
POST /api/manager/promotions/:id/deactivate
```

- Só `MANAGER`, proprietário ou adicional do hotel da promoção (RN091, RN110). Promoção inexistente ou de hotel alheio `404 PROMOTION_NOT_FOUND`.
- Corpo do `POST`: `name`, `discountType` (`PERCENTAGE` de 1 a 70, ou `FIXED_AMOUNT` a partir de 1.00, por diária), `discountValue`, `validFrom`, `validUntil`, `stayFrom`, `stayUntil` (`AAAA-MM-DD`, inclusivas), `minimumNights` (padrão 1), `minimumSubtotalAmount` e `usageLimit` (opcionais, `null` = sem limite), `isActive` (padrão `true`) e `targets` (1 a 100 itens `{ type, id }`, `type` em `HOTEL | UNIT | ROOM_TYPE | ROOM`). `validUntil` anterior a hoje ou alvos de hotéis diferentes `400`; alvo inexistente ou alheio `404` do recurso (`HOTEL_NOT_FOUND`, `UNIT_NOT_FOUND`, `ROOM_TYPE_NOT_FOUND`, `ROOM_NOT_FOUND`).
- Resposta: os mesmos campos mais `id`, `hotelId`, `usageCount`, `status` (`SCHEDULED | ACTIVE | EXPIRED | INACTIVE`, calculado), `targets` com `name` (número, no quarto), `createdAt` e `updatedAt`.
- `GET`: paginado, mais recentes primeiro, filtro opcional `hotelId` (hotel alheio `404 HOTEL_NOT_FOUND`).
- `PATCH`: qualquer subconjunto dos campos do `POST`, exceto `isActive`; `targets` substitui o conjunto, no mesmo hotel; `usageLimit` não pode ficar abaixo de `usageCount` (`400`).
- `activate` e `deactivate` não recebem corpo e são idempotentes. Ativar promoção com a validade encerrada `409 PROMOTION_EXPIRED`.
- Criar, editar e ativar exigem o hotel em `DRAFT` ou `PUBLISHED` (`409 INVALID_HOTEL_STATUS`); desativar é sempre permitido.

## Maps / geocoding

```text
POST /api/geocoding/resolve-address
```

Essa rota deverá ser autenticada quando usada no cadastro de unidades, aplicar cache e limitação de taxa. Não expor um proxy genérico para geocodificação pública.

- Só `MANAGER`. O corpo tem só os campos do endereço da unidade (`zipCode`, `street`, `number`, `complement`, `neighborhood`, `city`, `state`, mesmas regras de `POST /api/hotels/:id/units`); campos extras são ignorados e não há busca em texto livre. O complemento não é enviado ao Nominatim (doc 15).
- `200` com `data: { latitude, longitude }`, strings com 6 casas decimais. Endereço não encontrado: `404 GEOCODING_NOT_FOUND`. Nominatim indisponível, sem `NOMINATIM_USER_AGENT` ou fila de 1 req/s ocupada por mais de 2 s: `503 SERVICE_UNAVAILABLE`.
- Limite: 10 chamadas por usuário em 10 min, contando toda chamada; `429 RATE_LIMITED` com `Retry-After`.

## Search metrics

```text
POST /api/search/impressions
POST /api/search/clicks
```

Endpoints de métricas deverão validar IDs existentes e possuir proteção contra abuso/bots simples.

- Públicos; sessão opcional preenche `user_id`. Limite de 60 chamadas por minuto por IP em cada rota; `429 RATE_LIMITED` com `Retry-After`.
- `impressions`: `{ unitIds: uuid[1..100] sem repetição, searchId? }`; unidades não públicas são ignoradas. `clicks`: `{ unitId, searchId? }`; unidade não pública → `404 UNIT_NOT_FOUND`.
- `searchId` só é gravado se pertence ao usuário logado; caso contrário o evento é gravado sem ele. Sem id de sessão anônimo (doc 25 §23 não tem coluna).
- `201` com `data: { recorded }`.
