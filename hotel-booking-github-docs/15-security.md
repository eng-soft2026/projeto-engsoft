# 15 — Segurança

## Autenticação

- Auth.js;
- senha com bcryptjs;
- sessão segura;
- autorização no servidor.

### Implementação

- Auth.js v5 (`next-auth@5.0.0-beta.32`, versão fixa) com o provider de credenciais (e-mail e senha). Esse provider só funciona com sessão JWT, então a sessão é um JWT criptografado em cookie `HttpOnly` com `SameSite=Lax`, válido por 24 horas.
- Um JWT não pode ser revogado antes de expirar. Por isso os helpers de autorização (`requireAuth`, `requireRole`) releem o usuário no banco a cada requisição: usuário inativo perde o acesso e mudanças de papel valem na hora (RN118). O papel guardado no token serve apenas para a interface.
- `requireRole` recebe a lista explícita de papéis permitidos. Não há hierarquia implícita: rotas que o administrador também acessa listam `ADMIN`.
- Em Server Components, sem sessão o usuário é redirecionado para `/login`; sem permissão, a página responde 404 (`notFound()`).
- Senha: mínimo de 8 caracteres, máximo de 72 bytes (limite do bcrypt), com pelo menos uma letra e um número. Hash bcrypt com custo 12 (OWASP recomenda no mínimo 10).
- Login com e-mail inexistente também executa uma comparação bcrypt, para não revelar pelo tempo de resposta se o e-mail existe. Usuário inativo recebe o mesmo `INVALID_CREDENTIALS`.
- `POST /api/auth/login` chama o `signIn` do servidor, que não passa pela checagem de CSRF do Auth.js. A rota exige `Content-Type: application/json` (formulários de outro site não conseguem enviar JSON sem preflight de CORS) e o cookie de sessão é `SameSite=Lax`.
- Variáveis: `AUTH_SECRET` (obrigatória em produção) e `AUTH_URL` (necessária fora da Vercel para o Auth.js confiar no host). O usuário `ADMIN` inicial vem de `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_CPF` e `ADMIN_PASSWORD` no seed.
- Limite de tentativas de login (o Auth.js deixa isso para a aplicação): 5 falhas seguidas na mesma chave bloqueiam o login por uma janela fixa de 15 min, contada a partir da primeira falha. A chave é o IP (primeiro endereço de `x-forwarded-for`, depois `x-real-ip`) mais o hash SHA-256 do e-mail normalizado, guardada no Redis (`login-attempts:<ip>:<hash>`) com TTL igual à janela; um login certo zera o contador. A checagem fica no `authorize` do provider credentials, então vale para `POST /api/auth/login` (responde `429 RATE_LIMITED` com `Retry-After`) e para o fluxo de formulário do Auth.js (redireciona com `code=rate_limited`). Se o Redis falhar ou demorar mais de 500 ms, o login segue sem limite e o servidor registra um `warn` (fail-open). O `x-forwarded-for` só é confiável atrás de um proxy que o reescreve; sem isso, quem forja o header troca de chave a cada tentativa.
- Recuperação de senha (RF004): `POST /api/auth/forgot-password` responde sempre o mesmo corpo, exista a conta ou não, e falha ao publicar o evento só gera log, para a resposta não mudar. O token tem 32 bytes de `crypto.randomBytes` em base64url; o banco guarda só o SHA-256 (`PASSWORD_RESET_TOKEN.token_hash`), vale 1 hora, é de uso único (marcado por um `updateMany` condicional dentro da transação que grava a nova senha) e um novo pedido invalida os anteriores. O token puro só existe no evento `PASSWORD_RESET_REQUESTED` (a chave `token` é redigida no log). Limites no Redis, fail-open como o do login: 5 pedidos por IP mais hash do e-mail em 15 min (`forgot-password-attempts:*`, toda requisição conta) e 10 tokens inválidos por IP em 15 min (`reset-password-attempts:*`). Redefinir a senha não derruba sessões JWT já abertas.

## Dados sensíveis

Nunca retornar:

- hash de senha;
- segredos;
- stack trace;
- credenciais;
- dados internos desnecessários.

## Logs

- A aplicação registra logs só por `src/lib/logger.js` (pino), nunca por `console.*`; `tests/architecture/architecture-rules.test.js` falha em qualquer `console.*` em `src/`.
- Formato: JSON por linha em produção (`NODE_ENV=production`) e linha legível em desenvolvimento. O nível vem de `LOG_LEVEL` (`fatal`, `error`, `warn`, `info`, `debug`, `trace` ou `silent`; valor inválido ou ausente vira `info`).
- Redação recursiva, em qualquer profundidade e sem diferenciar maiúsculas: chaves que contêm `password`, `token`, `secret`, `authorization` ou `cookie`, ou que começam com `stripe`, viram `[REDACTED]`; chaves que contêm `cpf` são mascaradas, mantendo só os 2 últimos dígitos (`*********25`).
- `serializeError`: em produção, só `name` e `code` (mais `message` quando o erro é um `DomainError`, cuja mensagem é escrita pela aplicação), porque a mensagem do Prisma pode repetir argumentos da query; em desenvolvimento, também `message` e `stack`. O envelope da API nunca traz mensagem interna nem stack (`INTERNAL_ERROR`).
- Toda resposta da aplicação traz o cabeçalho `x-request-id`. `src/proxy.js` (o antigo middleware, no Next 16) roda em todas as rotas, menos `_next/static`, `_next/image` e `favicon.ico`: aceita o `x-request-id` recebido só se tiver até 64 caracteres e apenas letras, dígitos, `_`, `.`, `:` ou `-` (o mesmo formato que cabe em `AUDIT_LOG.request_id`); senão gera um UUID. O id segue no cabeçalho da requisição até o Route Handler e volta na resposta.
- Todo Route Handler é envolvido por `withRequestLogging(rota, handler)` (`src/lib/request-logging.js`), que roda o handler dentro de um `AsyncLocalStorage` (`src/lib/request-store.js`) com `requestId` e a rota; os guards acrescentam o `userId`. Toda linha de log escrita durante a requisição carrega `requestId`, `userId` e `route`.
- Uma linha `info` por requisição: `method`, `route` (o padrão do arquivo, como `/api/hotels/[id]`, nunca o caminho com ids nem a query string), `status` e `durationMs`. Corpo e cabeçalhos da requisição nunca entram no log. Exceção que escapa do handler é registrada com status 500 e relançada.
- O `requestId` vai para `AUDIT_LOG.request_id` (por `getRequestContext`) e é o `correlationId` dos jobs publicados durante a requisição (`getCurrentRequestId()`).
- Erro inesperado num Route Handler é registrado com o `requestId` da requisição; fora de uma requisição e sem o cabeçalho, um UUID é gerado só para o log.
- Erro inesperado num Route Handler também vai para `errorReporter.capture(error, context)` (`src/lib/error-reporter.js`); `DomainError` não vai. O erro passa por `serializeError` e o contexto (`requestId`, `route`, `userId`) pela mesma redação do log. Desligado por padrão (provedor no-op); um provedor externo (por exemplo Sentry) só entra com aprovação, ligado por variável de ambiente. Falha do provedor vira só `warn`. Os workers (doc 24) devem chamar o mesmo `capture`.

## Variáveis de ambiente

Exemplo:

```env
DATABASE_URL=
REDIS_URL=
AUTH_SECRET=
AUTH_URL=
LOG_LEVEL=
ADMIN_NAME=
ADMIN_EMAIL=
ADMIN_CPF=
ADMIN_PASSWORD=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
NEXT_PUBLIC_APP_URL=
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
RABBITMQ_URL=
SMTP_HOST=
SMTP_PORT=
SMTP_SECURE=
SMTP_USER=
SMTP_PASS=
EMAIL_FROM=
MAX_IMAGE_UPLOAD_MB=10
MAX_VIDEO_UPLOAD_MB=50
MAX_REVIEW_VIDEO_SECONDS=10
NOMINATIM_USER_AGENT=
```

`.env` nunca deve ser commitado.

Manter `.env.example` sem segredos reais.

O `.gitignore` cobre `.env`, `.env.test` e `.env*.local`, e `tests/architecture/gitignore-secrets.test.js` falha se algum deles deixar de ser ignorado ou se outro arquivo de ambiente além dos `.example` for versionado.

## Dependências e varredura de segredos

- O job `security` do CI roda `npm run audit:check`: falha em qualquer advisory `high` ou `critical` das dependências de produção (`npm audit --omit=dev`) que não esteja em `scripts/npm-audit-allowlist.json`. Cada exceção registra o ID GHSA, o pacote, o motivo e a data da revisão, e o script avisa quando uma exceção deixou de ser reportada.
- O mesmo job roda o gitleaks (imagem Docker com versão fixa) sobre todo o histórico, com `--redact`, para que nenhum valor apareça no log.
- O Dependabot (`.github/dependabot.yml`) abre PRs semanais para npm e GitHub Actions.
- Se um segredo for encontrado, ele deve ser revogado e trocado; apagar o commit não basta.

## Validação

Toda entrada deve ser revalidada no servidor.

## Autorização

Cliente não acessa rotas administrativas.

Gestor acessa apenas hotéis sob sua responsabilidade (como proprietário ou gestor adicional).

Administrador possui acesso global.

`canManageHotel` (`src/modules/hotels/hotel-access.js`) aceita o proprietário e os gestores adicionais (RN110), lidos de `HOTEL_MANAGER` junto com o hotel. Só o proprietário (`isHotelOwner`) altera a lista de gestores e a vê na resposta do hotel; o papel `MANAGER` é rechecado a cada chamada, então quem perde o papel perde o acesso. Hotel de outro gestor responde `404 HOTEL_NOT_FOUND`, sem revelar que ele existe, e papel inadequado responde `403`. Tipos de acomodação e quartos seguem a mesma regra pelo hotel (tipo) ou pela unidade e seu hotel (quarto): `404 ROOM_TYPE_NOT_FOUND`, `404 ROOM_NOT_FOUND` ou `404 UNIT_NOT_FOUND` para quem não gerencia o hotel.

## Stripe

- validar webhook;
- idempotência;
- nunca confirmar pagamento apenas pelo front-end;
- webhook: assinatura conferida com `STRIPE_WEBHOOK_SECRET` (em desenvolvimento, `stripe listen --forward-to localhost:3000/api/payments/webhook`); `STRIPE_WEBHOOK_EVENT.payload` guarda só um resumo (ids, status, valor, código do erro), sem `client_secret` nem dados do pagador;
- `STRIPE_SECRET_KEY` só em modo de teste (`sk_test_` ou `rk_test_`): qualquer outra chave é recusada e o pagamento responde `503`;
- a chave de idempotência do PaymentIntent é o `id` do `PAYMENT` (uma por tentativa); o `clientSecret` só vai na resposta ao dono da reserva, nunca no banco nem no log.

## CPF e CNPJ

Validar formato e dígitos verificadores.

Armazenar normalizado.

O CNPJ aceita o formato numérico e o alfanumérico. Desde julho de 2026 a Receita Federal emite CNPJ com letras para novas inscrições, e os números já existentes não mudam ([Receita Federal](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/programas-e-atividades/cnpj-alfanumerico)). Os 12 primeiros caracteres aceitam letras e números e os 2 dígitos verificadores continuam numéricos. O cálculo segue o módulo 11, com pesos de 2 a 9 da direita para a esquerda, e converte cada caractere pelo código ASCII menos 48: `0` a `9` valem 0 a 9 e `A` a `Z` valem 17 a 42 ([tabela da Receita](https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/documentos-tecnicos/cnpj/manual-dv-cnpj.pdf)). O exemplo oficial é `12.ABC.345/01DE-35`. O valor é gravado em maiúsculas e sem máscara (`src/utils/cnpj.js`).

## Auditoria

Ações administrativas e financeiras relevantes devem ser registradas.

- O log é gravado na mesma transação da ação (RN122). Se o `INSERT` falhar, a ação inteira é desfeita: é preferível bloquear a ação a executá-la sem registro.
- Append-only (DT022, RNF034): `audit-log-repository.js` só grava com `create` (as demais funções são leituras), e `tests/architecture/audit-log-append-only.test.js` falha se algum código em `src/` ou `prisma/` alterar ou apagar linhas de `audit_log`.
- Na implantação, a conta de banco usada pela aplicação (`hotel_app`) recebe apenas `SELECT` e `INSERT` em `audit_log` e `SELECT`, `INSERT`, `UPDATE` e `DELETE` nas demais tabelas, sem DDL; as migrations rodam com outra conta. O operador cria a conta e, depois de cada migration, aplica `prisma/ops/grant-app-user.sql` com `node scripts/apply-app-grants.mjs` (conta administrativa em `DATABASE_URL`). Localmente, o Docker cria a conta na primeira subida do volume, `npm run db:grant` aplica os privilégios (e cria a conta num volume antigo) e `npm run db:check` confirma, com `APP_DATABASE_URL`, que ela não consegue `UPDATE` nem `DELETE` em `audit_log`. A aplicação local e o CI continuam usando `root`. Triggers do MySQL contra `UPDATE` e `DELETE` ficaram de fora, por não terem sido validados contra um MySQL real.
- `ip_address` vem do primeiro endereço de `x-forwarded-for` (ou de `x-real-ip`) e é apenas informativo: o cliente pode forjar o cabeçalho, e só endereços acrescentados por um proxy confiável servem para decisões de segurança ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Forwarded-For)). O endereço é validado, e `user_agent` e `request_id` são truncados ou descartados para não estourar as colunas.


## Uploads

- validar MIME type e extensão;
- não confiar no nome original do arquivo;
- gerar identificadores seguros;
- limitar tamanho antes de encaminhar ao Cloudinary sempre que possível;
- armazenar `publicId`, `resourceType`, URL segura e metadados;
- exclusões de mídia deverão validar propriedade/permissão.

## Geocodificação

Nominatim deverá ser chamado apenas pelo backend. Endereços enviados para geocodificação não devem incluir dados pessoais desnecessários.

## RabbitMQ

- conexão por variável de ambiente;
- workers não devem aceitar payload não validado;
- jobs financeiros e notificações críticas devem ser idempotentes;
- Dead Letter Queue deve ser acessível apenas a usuários administrativos/operacionais autorizados.

## Headers de segurança

Definidos em `src/config/security-headers.js` e aplicados pelo `next.config.js` a todas as rotas (páginas e API):

- `Content-Security-Policy-Report-Only`: `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`; `img-src` com `res.cloudinary.com` e `tile.openstreetmap.org` (mais `data:` e `blob:`); `connect-src` com `api.cloudinary.com` (upload assinado) e `api.stripe.com`; `script-src` com `js.stripe.com`; `frame-src` com `js.stripe.com` e `hooks.stripe.com`. Scripts e estilos aceitam `'unsafe-inline'` (scripts inline do Next e estilos do Leaflet); `'unsafe-eval'` só fora de produção (React em desenvolvimento).
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy` (câmera e microfone desligados; geolocalização e pagamento só na origem, pagamento também para o Stripe).
- `Strict-Transport-Security: max-age=63072000; includeSubDomains` só em produção.

A CSP começa em modo `Report-Only`: o navegador só registra violações no console, sem bloquear. Para passar a bloquear, trocar o nome do header para `Content-Security-Policy` depois de navegar pelas telas (mapa, upload, pagamento) sem violações, e trocar `'unsafe-inline'` em `script-src` por nonce gerado no `proxy.js`. Nova origem externa entra em `CSP_EXTERNAL_ORIGINS`.

