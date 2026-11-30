# Development roadmap

## Current slice: foundation and accounts

Source written for:

- npm workspaces, strict TypeScript, Vite/React, NestJS, shared contracts/client.
- PostgreSQL/Prisma schema and initial migration; local PostgreSQL/Mailpit Compose.
- Registration, email verification, login/logout/session, password reset/change.
- Profile, account activity, reauthenticated export and deletion.
- Coffee/cream responsive account UI, real activity, honest future-feature states.
- Unit, PostgreSQL/SMTP integration, and desktop/mobile browser test sources.
- Requested architecture documentation and initial ADRs.

**Blocked:** dependency installation and CI workflow creation were denied; Docker
Compose is not installed in the current environment. No
lockfile, runtime build, lint run, dependency-backed test run, or browser verification is available.
This slice must not be called production-ready.

The dependency-free local-credential setup test passed, including idempotence
and private file permissions. JSON parsing, relative imports, JavaScript setup
syntax, and source whitespace checks also passed; these do not replace the build
or application tests.

## Next actions for this slice

1. Permit installation, resolve dependency audit findings, generate/commit lockfile.
2. Generate Prisma client and apply the migration to local/test databases.
3. Run typecheck, lint, unit/integration tests, production build, and browser tests.
4. Fix observed issues; inspect desktop/mobile visuals and keyboard accessibility.
5. Add the blocked GitHub Actions workflow once installation/CI creation is authorized.
6. Review production origin/proxy/TLS/email/retention configuration before deployment.

## Subsequent feature phases

| Phase | Main implementation | Acceptance evidence |
|---|---|---|
| Document vault | Formats, private originals, categories, preview, deletion, quotas | Unauthorized access rejected; malformed/oversize files fail; orphan cleanup and deletion races covered. |
| Local processing | Outbox, BullMQ/compatible store, worker, native PDF text, one OCR engine | Async uploads, page references, partial extraction, idempotent retry/crash recovery, no model required. |
| Optional AI intelligence | Provider boundary, validated extraction, summaries, cost budgets, embeddings | Labeled evaluations, explicit unknowns/errors, budget enforcement, no duplicate durable results. |
| Search/chat | Keyword search first, optional hybrid retrieval and cited answers | User isolation, accurate sources, abstention, deterministic aggregates, outage behavior. |
| Reminders/tasks | Suggestions, confirmation, multiple schedules, notifications | No delivery before approval, timezone/DST, cancellation, retries, downtime recovery. |
| Full dashboard/release | Real document/deadline/task views, deployment and operational runbooks | End-to-end flows, export/deletion of every data type, backup restore, measured load and AI cost. |

Before each major task, explain what/why/how, affected files, tests, and exact
local verification commands. Keep documentation aligned with the actual code.
Do not create all future modules as empty scaffolding.
