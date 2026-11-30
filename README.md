# Laado

A calm, coffee-colored home for personal life administration.

## Current slice

Vite + React frontend, NestJS REST API, PostgreSQL/Prisma account storage, and
platform-independent TypeScript contracts/API client. Account flows include
email verification, login/logout, password reset/change, profile editing,
JSON export, and account deletion. The responsive interface shows real account
activity; document uploads, reminders, and chat are explicitly not available yet.

**Verification status:** dependency installation was denied by the implementation
session's permissions. The build, lint, dependency-backed tests, and browser flows
have not run. No dependency lockfile was generated. Creating the CI workflow was
also denied, and Docker Compose is unavailable in this environment. The isolated
credential-setup test and dependency-free static checks passed. Treat this as an unverified initial implementation, not a production
release. Resolve those prerequisites and run the checks below before deployment.

## Local development

Prerequisites: Node.js 22.12+ (Node 22 LTS recommended), npm, Docker, Docker Compose.
No AI account, cloud storage, paid monitoring, or external email account is needed.

```sh
npm install
npm run setup
npm run infra:up
npm run db:generate
npm run db:migrate
npm run dev
```

Commit the generated `package-lock.json` after reviewing the initial installation.
Subsequent installations should use `npm ci`. Setup generates random local
database/CSRF credentials in an ignored, owner-readable `.env`; it never overwrites
an existing file.

| Service | Address |
|---|---|
| Web application | http://localhost:5173 |
| API readiness | http://127.0.0.1:4000/api/v1/health/ready |
| Development API documentation (through web proxy) | http://localhost:5173/api/docs |
| Local email inbox | http://127.0.0.1:8029 |
| PostgreSQL | 127.0.0.1:54329 |

Use **localhost:5173** for the web app, not an alternate hostname: mutation origins
must match `APP_ORIGIN` exactly. Register, open the verification message in Mailpit,
click the link, confirm verification, then sign in. Mailpit captures mail locally;
it does not send messages to real inboxes.

OpenAPI requests should use the web-proxied documentation address above to share
the permitted origin/cookie. For authenticated mutations, enter the `csrfToken`
returned by login or `/auth/session` in the `X-CSRF-Token` header field.

If dependency installation's audit reports vulnerabilities, resolve and re-run
checks before release; do not suppress the audit or force incompatible upgrades.
If a host port is occupied, update `.env` and the matching database URL; do not
stop unrelated services. Test servers reserve 4001 and 5174.

`npm run dev` compiles the shared packages first. If you edit a shared package,
run `npm run build:shared` again and restart development servers as needed.
UI-only edits use Vite fast refresh; API edits use `tsx watch`.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run build

# Create a separate test database once, with local services running.
docker compose --env-file .env -f infra/compose.yaml exec postgres createdb -U laado laado_test
npm run test:integration

# Browser installation is required once for browser tests.
npx playwright install chromium
npm run test:e2e
```

Integration/browser tests require `TEST_DATABASE_URL` with a database name ending
in `_test`. They apply migrations and delete only their own generated accounts.
They use the real local PostgreSQL and SMTP services, not fake production data.
The browser suite starts its own API and web processes and does not reuse an
already-running development server. Test infrastructure must be local/authorized.

Manual checks: verify that an unverified user cannot sign in; change a password
and check that another browser session is revoked; export account JSON; delete the
account and check that its previous session no longer works. Open the interface
on a narrow viewport and navigate forms with the keyboard.

`npm run infra:down` stops this project's local services without removing the
PostgreSQL volume. Mailpit messages are development-only and are not persisted
outside its container. Never point development/test tooling at production.

## Architecture and cost

- `apps/web`: browser UI; coffee/cream/sage design using local system fonts.
- `apps/api`: authentication, account rules, database access, email, and OpenAPI.
- `packages/contracts`: Zod transport schemas without browser or database imports.
- `packages/api-client`: injectable Fetch client, without React or browser globals.
- `infra`: local PostgreSQL and Mailpit only; no idle Redis/vector/AI services.
- `docs`: current behavior, roadmap, security requirements, and ADRs.

Vite replaces the proposed Next.js application because the initial product is a
private SPA without SSR/SEO requirements. A future React Native client can reuse
contracts and client operations, not DOM/Tailwind components. Its secure session
transport still needs a dedicated design; the current cookie flow is web-only.

Core functionality must remain useful without AI. AI enrichment will be optional,
explicitly budgeted, cached/versioned, and introduced only with the document
processing phase. Redis-compatible queues, pgvector, object storage, and workers
will be added when used, rather than consuming memory or hosting cost now.

See [the roadmap](docs/development-roadmap.md) and
[architecture](docs/system-architecture.md) before extending this slice.