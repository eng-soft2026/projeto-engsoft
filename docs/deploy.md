# Deploy em produção

Imagem Docker multi-stage (`Dockerfile`, Node 22 Alpine). Nenhuma credencial entra na imagem: `.dockerignore` exclui `.env*` e todo valor é injetado em runtime pelo orquestrador.

## Imagens

| Target | Uso | Comando padrão |
|---|---|---|
| `runner` | aplicação Next.js (`output: "standalone"`), usuário `node`, porta `3000`, `HEALTHCHECK` em `/api/health` | `node server.js` |
| `migrate` | aplica as migrations com o CLI do Prisma | `npx prisma migrate deploy` |

```bash
docker build --target runner -t hotel-booking .
docker build --target migrate -t hotel-booking-migrate .
```

## Ordem de subida

1. MySQL 8.4 e Redis 7 disponíveis.
2. `docker run --rm --env-file <arquivo fora do repositório> hotel-booking-migrate` (só `DATABASE_URL`, com usuário que pode alterar schema). Falhou: não subir a aplicação.
3. Primeira vez: grants do usuário da aplicação (`prisma/ops/grant-app-user.sql`) e seed do admin (`npx prisma db seed` na imagem `migrate`, com `ADMIN_*`).
4. `docker run --env-file <arquivo> -p 3000:3000 hotel-booking`. Readiness em `/api/health/ready` (MySQL + Redis + RabbitMQ).
5. Worker (filas, doc 24): processo separado com a mesma imagem e outro comando; o comando é definido em BE-81 (a topologia das filas é declarada pelo próprio publisher, BE-80). Não roda dentro do processo web.

## Variáveis (só nomes; valores no cofre do ambiente)

Obrigatórias na aplicação:

- `DATABASE_URL`
- `REDIS_URL`
- `RABBITMQ_URL` (`amqp://`/`amqps://` com usuário próprio, nunca `guest` fora do ambiente local)
- `AUTH_SECRET`
- `AUTH_URL` (URL pública; sem ela, `AUTH_TRUST_HOST`, pois o Auth.js recusa o host em produção)
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `NOMINATIM_USER_AGENT` (contato exigido pela política do Nominatim; vazio → geocoding responde 503)

Obrigatórias no worker, além de `DATABASE_URL`, `REDIS_URL`, `RABBITMQ_URL` e `AUTH_URL` (base dos links dos e-mails):

- `SMTP_HOST`, `SMTP_PORT` (padrão `587`), `SMTP_SECURE` (`true` só para TLS direto, porta 465), `SMTP_USER`, `SMTP_PASS` (com usuário e sem TLS direto, o STARTTLS é obrigatório)
- `EMAIL_FROM`

Opcionais: `LOG_LEVEL`, `NOMINATIM_BASE_URL`, `MAX_IMAGE_UPLOAD_MB`, `MAX_VIDEO_UPLOAD_MB`, `MAX_REVIEW_VIDEO_SECONDS`, `PORT` (padrão `3000`).

Só no seed: `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_CPF`, `ADMIN_PASSWORD`. Nunca `DEMO_*` em produção.

## Cuidados

- Proxy reverso deve sobrescrever `x-forwarded-for` (rate limit de login usa o IP).
- A aplicação ainda conecta com o mesmo `DATABASE_URL` das migrations; separar o usuário `hotel_app` (só DML) exige uma URL própria de migration (item aberto em `docs/progresso.md`).
