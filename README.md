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
| Login | Email and password (sign up, log in, email verification, forgot and reset password), Google, magic link, or any mix of them. Log out and "who am I" with either |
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
Without flags you are asked: what you are building (authentication or CRM; dashboard and
e-commerce are coming), the framework, the database, and the login methods (Space to pick, Enter to
confirm). `--auth` takes any of `email-password` (the default), `google` and `magic-link`, separated
by commas. Only the code and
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

## Email verification

Signing up logs you in and sends a link to `APP_URL/verify-email?token=...`, valid for 24 hours. Your page sends the
token to `POST /auth/verify-email` while the person is logged in to that account, so nobody can get
you to verify an account they made with your email. `POST /auth/send-verification` sends a new link,
and a password reset also verifies the email.

People can log in before verifying. `GET /auth/me` returns `verified`, and the `requireVerified`
middleware (`require_verified` in Python) closes a route to unverified accounts.

## Magic link

`POST /auth/magic-link` with an email sends a link to `APP_URL/magic-link?token=...` that works once,
for 15 minutes. Your page sends the token to `POST /auth/magic-link/verify`, which starts the session
and makes the account if there was none. It is a POST on purpose: mail scanners open links, and would
use the token up. As with Google, an account that was never verified loses its password and logins.

## Admin role (Express and FastAPI)

Everyone signs up as `user`. Admins are kept in their own table, which only this command writes; no
web route can grant the role. The account's email must be verified first.

```sh
npm run make-admin -- you@example.com            # Express
uv run python -m app.make_admin you@example.com  # FastAPI
```

Add `--remove` to take the role away. Routes under `/admin` need a logged-in admin, checked against
the database on every request. Becoming an admin ends the account's existing logins.

## Add your own data (Express and FastAPI)

Inside a generated app:

```sh
npx tojikit add resource note title:string body:text done:boolean    # or: uvx tojikit add resource ...
```

Restart the app, and you have `GET` and `POST /notes`, and `GET`, `PATCH` and `DELETE /notes/:id`, with the database code, validation and tests. A field type is `string`, `text`, `number` or `boolean`.

Every route needs a logged-in user, who sees and changes only their own records. A list returns up to 100 records, newest first. Change the rules in the resource's service file.

## Generate a CRM

From this checkout, choose either framework and either database:

```sh
pnpm generate --type crm --framework express --database postgres --out ./sales-pg
pnpm generate --type crm --framework fastapi --database mongodb --out ./sales-mongo
```

In addition to login, the CRM provides CRUD routes for `/companies`, `/contacts`, `/deals`, and `/activities`. For example, create a company with `{"name":"Acme"}`, then pass its `id` as `company_id` when creating a contact. Links can point only to your own records. Deleting a company clears the link on its contacts and deals without deleting them.

Filter deals with `GET /deals?stage=won` or `GET /deals?company_id=<id>`. To page through results, set `limit` (1–100) and pass the response’s `next` value as `after` on the next request, keeping the same filters.

An **Express + PostgreSQL CRM** also exposes `POST /graphql` alongside REST. Log in using the normal REST login, then send the same session cookie and `x-csrf-protection: 1` header. For example, send this JSON body:

```json
{"query":"{ companies(limit: 5) { companies { id name } next } }"}
```

Queries and mutations use the same CRM services, validators and owner-scoped records as REST. A contact created by `createContact` is immediately readable at `GET /contacts/:id` by its owner. In the local `/create` playground, select **Express → PostgreSQL → Account → List my companies (GraphQL)** after logging in. Other presets stay REST-only.

See [CRM architecture and verification](docs/crm-verification.md) for the path from CLI to database, how the playground connects, and how to reproduce the isolated test matrix.

## Google sign-in

1. In the [Google Cloud console](https://console.cloud.google.com/apis/credentials), create an OAuth
   client ID of type "Web application".
2. Add the redirect URI shown in your app's `.env.example`, for example
   `http://localhost:4000/auth/google/callback`.
3. Put `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`.

Send people to `GET /auth/google`. They come back to `APP_URL` with a session cookie. Once deployed,
set `PUBLIC_URL` to the app's own address.

Google has checked the email, so signing in with it opens the account that has that email. If that
account was never verified, someone else may have created it, so its password and logins are removed
first. A verified account keeps both ways in.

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
