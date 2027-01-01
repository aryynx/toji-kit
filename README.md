# tojikit

<img src="landing/public/tojikit-logo.svg" alt="tojikit samurai logo" width="96">

tojikit generates a backend you own. The result is ordinary Express or FastAPI code with no tojikit
package or runtime inside it.

**Status:** early. Email and password accounts, Google sign-in, the command line and bot users work
today. The load-testing tools are not built yet.

## What you get

| | |
|---|---|
| Frameworks | Express (TypeScript, on Node.js), FastAPI (Python). Fastify and Elysia are coming soon, with more to follow |
| Databases | PostgreSQL, MongoDB |
| Login | Email and password (sign up, log in, forgot and reset password), Google, or both. Log out and "who am I" with either |
| Security | Argon2id password hashes, HttpOnly cookie sessions, CSRF header, rate limits, security headers, request size limit |
| Included | Tests, Dockerfile, Docker Compose with database and test mailbox, `.env.example` |

## Requirements

- Node.js 24.7 or newer and [pnpm](https://pnpm.io)
- Python 3.12 or newer and [uv](https://docs.astral.sh/uv/) (for FastAPI)
- Docker, or your own PostgreSQL or MongoDB

## Create an app

```sh
npm create tojikit          # or: pnpm create tojikit, yarn create tojikit, bun create tojikit
npx tojikit                 # runs it without installing
uvx tojikit                 # or: pip install tojikit, then: tojikit
```

It asks for a name, framework, database and login method. Or give them up front:

```sh
npx tojikit my-app --framework fastapi --database mongodb --auth google
npx tojikit my-app --yes    # Express, PostgreSQL, email and password
```

Or from this repository:

```sh
git clone https://github.com/aryynx/toji-kit.git
cd toji-kit
pnpm install
pnpm generate --framework express --database postgres
```

`--framework` is `express` or `fastapi`. `--database` is `postgres` or `mongodb`.
`--auth` is `email-password` (the default), `google` or `email-password,google`. Only the code and
packages for the methods you choose are added. With both, they share one user table and one session,
so there is nothing to connect yourself.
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

## Google sign-in

1. In the [Google Cloud console](https://console.cloud.google.com/apis/credentials), create an OAuth
   client ID of type "Web application".
2. Add the redirect URI shown in your app's `.env.example`, for example
   `http://localhost:4000/auth/google/callback`.
3. Put `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`.

Send people to `GET /auth/google`. They come back to `APP_URL` with a session cookie. Once deployed,
set `PUBLIC_URL` to the app's own address.

A Google login does not take over an existing password account just because the email matches: the
person logs in with the password first, then continues with Google to link them.

## Test it with bot users

With your app running:

```sh
npx tojikit bots --url http://localhost:4000       # or: uvx tojikit bots --url ...
```

Each simulated user gets its own email, password and session. It signs up, logs in, looks at its
account, logs out, checks the old session no longer works, and comes back. The run prints journeys,
failures and latency, and saves `tojikit-report.json`.

| Option | Meaning | Default |
|---|---|---|
| `--users` | How many users | 10 |
| `--visits` | How often each one comes back | 2 |
| `--concurrency` | How many at once | 5 |
| `--think` | Longest pause before a step, in milliseconds | 0 |
| `--seed` | Repeat a run | random |
| `--report` | Where to save the JSON report | `tojikit-report.json` |
| `--allow-remote` | Test an address that is not this computer | off |

It needs email and password login. The accounts it creates stay in your database, so do not run it
against real data. When the app's rate limit answers, the bots wait and try again.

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

To start the apps it talks to, generate them into `.generated/`, put `POSTGRES_URL`, `MONGODB_URL`
and, for Google, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `landing/.env.local`, then run
`node scripts/apps.mjs`. Reset emails need `node scripts/mailbox.mjs`.

Ports (PostgreSQL, then MongoDB): Express 4000 and 4001, FastAPI 8000 and 8001. For Google, register
`http://localhost:<port>/auth/google/callback` for each.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Licensed under the [MIT License](LICENSE).
