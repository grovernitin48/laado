# ADR 0001: Vite SPA with platform-independent contracts

Status: accepted design; source awaiting runtime verification.

## Context

Laado is initially a private authenticated application. The owner requested a fast
Vite-style builder and a maintainable path to React Native.

## Decision

Replace the proposed Next.js frontend with Vite/React. Keep NestJS as the only
business API. Share runtime transport schemas and an injectable Fetch client,
but keep browser routing, DOM downloads, forms, and styles inside the web app.
Use npm workspaces without a second package manager or task orchestrator.

## Alternatives

Next.js remains useful if SSR/public SEO become requirements, but adds no clear
benefit for this initial private SPA. Sharing DOM components with React Native
would create incompatible platform assumptions; sharing contracts is safer.

## Consequences

Fast frontend iteration and fewer runtime services. Production must serve SPA
route fallbacks and proxy the API under the same origin. React Native still needs
native presentation and a properly designed secure authentication transport.
