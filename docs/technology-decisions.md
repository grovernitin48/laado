# Technology decisions

| Choice | Reason / trade-off |
|---|---|
| Vite + React instead of Next.js | Fast SPA development for a private app; no current SSR/SEO requirement. Backend remains NestJS. |
| npm workspaces | Uses the available package manager; no extra orchestration or package manager install. Reconsider build orchestration only when needed. |
| Strict TypeScript + Zod | Static correctness plus runtime validation at transport boundaries. |
| TanStack Query + React Hook Form | Server-state caching and form interaction stay separate from backend rules. |
| Shared contracts + Fetch client | Reusable by a native client without importing browser UI or backend internals. |
| Tailwind + local CSS/system fonts | Coffee/cream/sage design without paid components, remote font tracking, or external image services. |
| NestJS modular monolith | Explicit dependencies and feature boundaries without microservice overhead. |
| PostgreSQL + Prisma | Durable relational constraints, migrations, typed database access; vector SQL deferred. |
| Argon2 + opaque sessions | Established password hashing with easy revocation; no unnecessary JWT refresh-token system. |
| Mailpit + Nodemailer | Local captured email and provider-neutral SMTP instead of paid identity/mail services for development. |
| ConsoleLogger + Helmet | Structured sanitized diagnostics and standard HTTP protections without required hosted monitoring. |
| PostgreSQL-only running infrastructure initially | No idle queue/vector/model servers. Add them with the features that need them. |

All direct runtime/development components selected here are available as free
open-source software; verify the resolved dependency licenses and vulnerabilities
after installation. No project license has been assigned: choosing the license
for Laado itself remains an owner decision.

Self-hosting is not cost-free: compute, backups, domains, transactional mail, and
operational time still matter. Production can start with one modest host and
separate processes, but database restore/monitoring cannot be ignored. Do not
select a paid host, purchase a domain, or provision cloud infrastructure without
approval.

Future choices: local PDF.js/Tesseract/Sharp; one compatible BullMQ queue store
(evaluate Valkey); private S3-compatible storage through an adapter; pgvector
when semantic search is useful. Managed OCR, paid monitoring, and AI APIs remain
optional and cost-reviewed. Native OCR and keyword search precede paid enrichment.

Versions in manifests are proposed compatible ranges, not a verified lockfile.
Installation was blocked; resolve, audit, and pin the lockfile before release.
No new dependency should be added merely to support a hypothetical future feature.
