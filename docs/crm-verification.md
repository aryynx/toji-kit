# How a CRM request reaches the database

The Node and Python CLIs read the same CRM resource definitions from `packages/core/generator/manifest.json`. Generation combines the selected framework, auth methods, session middleware and database adapter. The CRM preset then uses the same resource generator as `add resource`: company first, then contact, deal and activity, so every reference target exists when its routes and models are generated. The generated app does not import the CLI.

At runtime the route checks the session and passes the authenticated owner's ID through the controller, validator, service and repository. PostgreSQL stores resource links as foreign keys that include the owner ID. MongoDB repositories check the target and owner before writing and clear incoming links when the target is deleted. Those MongoDB operations are separate writes, not a PostgreSQL-style atomic foreign key.

On the Express/PostgreSQL preset, `POST /graphql` is a second entry point to those same services. The Express session middleware supplies the caller; a resolver validates its arguments and uses the existing resource repository. `tests/e2e/graphql-crm.mjs` verifies that GraphQL writes are visible to REST, REST edits and deletions are visible to GraphQL, and a second session cannot read the owner's contact or link to its company. The isolated runner includes these checks for this preset only.

## What `/create` tests

The Checks tab sends a POST to `/api/run/<target>/<suite>`. The Next.js route validates the target and suite, then `landing/lib/checks.ts` executes a plan using `landing/lib/backend.ts`. The proxy selects from fixed local app addresses; the browser never receives a database URL. `landing/scripts/apps.mjs` supplies Neon or Atlas credentials to the generated servers. For verification, reset and magic-link checks, use the local test mailbox (`node landing/scripts/mailbox.mjs`) and start the apps with `LOCAL_MAIL=1`, configured to send to `smtp://127.0.0.1:1025`.

The live panel tests the selected, running backend. A recorded matrix is a separate result: it is not evidence that the currently selected app is healthy. A skipped step is not a pass. A missing email, for example, prevents using its code but should not prevent independent CRUD checks.

## Reproduce the isolated matrix without Docker

1. Generate `express-postgres`, `express-mongodb`, `fastapi-postgres` and `fastapi-mongodb` under a scratch directory with `--type crm --auth email-password,google,magic-link`. Install dependencies in each (`npm install` or `uv sync`) and run `npm test` or `uv run pytest`. Run `npm run typecheck` in the Express apps.
2. From the repository root, install the workspace dependencies and run the local test mailbox. Configure `SMTP_URL=smtp://127.0.0.1:1025` and the test cluster's `POSTGRES_URL` or `MONGODB_URL` in the environment. The database account must be able to create and remove a temporary database.
3. Run this once per framework/database pair, with a different output filename each time:

   ```sh
   node tests/e2e/cloud-crm.mjs <scratch-directory> express postgres <report.json> --playground
   ```

The runner creates a new database for each invocation, starts a generated app on a temporary local port, and exercises the same live suite as `/create` in addition to the database-backed CRM journey. It verifies final row/document counts and checks for dangling company links before removing the database. Reports contain check names, results and request counts, not raw credentials or session tokens. The CRM journey counts in-flight requests; it does not measure sustained throughput or production capacity.

Name the four reports `<framework>-<database>.json`, then run `node tests/e2e/publish-crm-report.mjs <report-directory>` to refresh the recorded `/create` matrix. Publication requires all four plans to match, every step to pass and each test database to have been removed. To point the local playground launcher at the newly generated apps instead of `.generated`, set `TOJIKIT_APPS_DIR=<scratch-directory>` before running `node landing/scripts/apps.mjs`.
