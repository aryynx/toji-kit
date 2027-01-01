# tojikit

<img src="landing/public/tojikit-logo.svg" alt="tojikit samurai logo" width="96">

tojikit generates a backend you own. The result is ordinary Express, Fastify, Elysia or FastAPI code with
no tojikit package or runtime inside it.

**Status:** early. Email and password accounts work today. Google sign-in,
the CLI prompts and the load-testing tools are not built yet.

## What you get

| | |
|---|---|
| Frameworks | Express, Fastify, Elysia (TypeScript, on Node.js), FastAPI (Python) |
| Databases | PostgreSQL, MongoDB |
| Accounts | Sign up, log in, log out, "who am I", forgot and reset password |
| Security | Argon2id password hashes, HttpOnly cookie sessions, CSRF header, rate limits, security headers, request size limit |
| Included | Tests, Dockerfile, Docker Compose with database and test mailbox, `.env.example` |

## Requirements

- Node.js 24.7 or newer and [pnpm](https://pnpm.io)
- Python 3.12 or newer and [uv](https://docs.astral.sh/uv/) (for FastAPI)
- Docker, or your own PostgreSQL or MongoDB

## Create an app

```sh
git clone https://github.com/aryynx/toji-kit.git
cd toji-kit
pnpm install
pnpm generate --framework express --database postgres
```

`--framework` is `express`, `fastify`, `elysia` or `fastapi`. `--database` is `postgres` or `mongodb`.
The app is created in `.generated/<framework>-<database>/`, or in the folder given with `--out`.
An existing folder is never overwritten.

## Run it

```sh
cd .generated/express-postgres
cp .env.example .env
docker compose up -d db mail
npm install && npm start            # FastAPI: uv sync && uv run python -m app
```

To use Neon, MongoDB Atlas or your own server, change `DATABASE_URL` in `.env`.
Reset emails appear in the test mailbox at http://127.0.0.1:8025.

## Layout of a generated app

`src/` for the Node.js frameworks, `app/` for FastAPI:

```
routes/         which URL calls what
controllers/    read the request, send the reply
services/       business logic
models/         tables or collections
repositories/   database queries
validators/     rules for incoming data
middleware/     login check, rate limit, security headers, errors
utils/          password hashing, tokens, cookies
```

## Try it in the browser

`landing/` has a test page with buttons for every endpoint, the automated checks and a
database viewer:

```sh
cd landing
pnpm install
pnpm dev            # http://localhost:3001/create
```

It expects these ports (PostgreSQL, then MongoDB): Express 4000 and 4001, Fastify 4100 and 4101,
Elysia 4200 and 4201, FastAPI 8000 and 8001.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Licensed under the [MIT License](LICENSE).
