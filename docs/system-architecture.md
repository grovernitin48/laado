# System architecture

## Current source

```text
Vite / React SPA
    | same-origin /api/v1 requests
    v
NestJS API
    |-- AuthModule: credentials, sessions, CSRF, account email links
    |-- UsersModule: profile, activity, export, deletion
    |-- PlatformModule: validated config, Prisma, SMTP
    |-- PostgreSQL: users, hashed tokens/sessions, audit events
    `-- SMTP: local Mailpit during development
```

Development Vite proxies `/api` to the loopback API. Production needs a reverse
proxy serving the built SPA, routing `/api` to NestJS, and falling back to
`index.html` for client-side routes. Vite's development/preview servers are not a
production hosting strategy. API and local infrastructure bind to loopback.

This is a modular monolith, not microservices. Business decisions belong in
services, controllers handle HTTP, schemas validate boundaries, and React manages
presentation. Dependency injection uses explicit runtime tokens so both tsc and
tsx can resolve dependencies without relying on decorator metadata inference.

## Shared/mobile boundaries

`@laado/contracts` contains runtime schemas and transport types.
`@laado/api-client` takes an injected Fetch function, base URL, and CSRF-token
accessor. Neither imports React, DOM elements, localStorage, Prisma, or NestJS.
The client uses standard Fetch types; a native adapter must satisfy that interface.

Browser routing, DOM downloads, CSS, cookie handling, and hooks stay in `apps/web`.
A React Native app would supply native views/navigation and a reviewed secure
session adapter. Do not copy web session tokens into AsyncStorage or weaken the
API's origin checks to accommodate mobile. Design native authentication before
shipping a native client.

## Later document architecture

Add DocumentsModule, DocumentProcessingModule, AIModule, SearchModule, TasksModule,
RemindersModule, NotificationsModule, and ConversationsModule when their phases
begin. Add a separate worker entry point in the same backend codebase.

Metadata and an outbox event commit together in PostgreSQL. A dispatcher sends
jobs to BullMQ; a Redis-compatible service coordinates retries. A worker retrieves
private objects, extracts text, optionally enriches it, and persists page-linked
results. The API never waits for OCR or AI.

Prefer Valkey as the future open-source Redis-protocol candidate, but verify the
chosen BullMQ/version compatibility before adopting it. Neither is installed or
running now. PostgreSQL/pgvector remain authoritative; queue state is not business
truth.

## Current limitations

Dependency installation and CI workflow creation were denied. Builds and tests
are unverified. No production proxy/container recipe, worker, outbox, vectors,
object storage, or AI provider exists yet. The initial local Compose database does
not include pgvector; introduce its image/extension through a reviewed migration
when the first vector feature is implemented.
