# Contributing to tojikit

## Where to write code

| To change | Edit |
|---|---|
| Code shared by the Node.js frameworks | `packages/generators/node/templates/` |
| Express, Fastify or Elysia routes, controllers, middleware | `packages/generators/<framework>/templates/` |
| FastAPI app code | `packages/generators/fastapi/templates/` |
| Database code | `packages/databases/postgres/` or `mongodb/` |
| How apps are assembled | `packages/core/generator/generate.ts`, and the same in `packages/cli-python/tojikit/generate.py` |
| Choices and pinned versions | `packages/core/generator/manifest.json` |
| The command line | `packages/cli/` (npm), `packages/cli-python/` (pip) |
| The test page | `landing/` |

Do not edit `.generated/`. It is built from the templates.

## Design rules (SOLID)

- Each layer has one job: routes, controllers, services, repositories, models.
- Services depend on the narrow repository interface they use, never on a database.
- A new framework or database is added as new files and one entry, without editing the others.

## How an app is assembled

The generator copies these layers into one folder, in order:

1. `base`: app entry point, settings, repository interfaces
2. `security`: headers, CSRF, rate limit, errors
3. `sessions/cookie`: sessions and the login check
4. `auth/<method>`, one for each chosen login method: routes, controller, services, tests
5. the database folder: models and repository

Each file belongs to one layer. Code that differs between databases goes in the database
folder, and nowhere else.

## Code that depends on the login method

Shared files mark what only one login method needs, and the generator removes the rest:

| In the template | Removed when the method is not chosen |
|---|---|
| First line `// #file google` | The whole file |
| Line ending `// #google` | That line |
| `// #if google` to `// #endif` | The block |

Python files use `# #` in the same way. Check that a file still compiles with each method alone.

## Making a change

```sh
pnpm install
pnpm test                                     # generator tests
pnpm generate --framework express --database postgres --out ../try-express
cd ../try-express && npm install && npm test && npm run typecheck

pnpm generate --framework fastapi --database postgres --out ../try-fastapi
cd ../try-fastapi && uv run pytest
```

Node.js frameworks get the shared layer first, then their own. Make behaviour changes in every
framework and both databases, so that each combination answers the same way.

## Rules

- The two generators must make identical files. `pnpm test` checks every combination, and needs Python.

- Pin dependency versions. Add a dependency only when the standard library cannot do the job.
- Never store or log passwords, session tokens or reset codes in plain text.
- Open a pull request from a branch. Do not push to `main`.
