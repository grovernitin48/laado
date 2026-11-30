# ADR 0002: Revocable opaque web sessions

Status: accepted design; source awaiting runtime verification.

## Context

Accounts need verification, password reset/change, export/deletion, and immediate
revocation of future authenticated requests without paid identity infrastructure.

## Decision

Use Argon2id and PostgreSQL-backed hashed opaque tokens. Store session bearers only
in HttpOnly cookies. Protect mutations with exact-origin JSON checks and a
session-bound CSRF token. Require current password for sensitive account actions.
Require verified email for login. Use provider-neutral SMTP with Mailpit locally.

Use single-use hashed email tokens and fragment-based links. Password changes
revoke old sessions and reset tokens, issuing one replacement session; resets
revoke all sessions. Version password changes to reject stale concurrent logins.

## Alternatives

JWT access/refresh tokens add revocation/rotation complexity without removing the
need for server state here. A hosted identity provider adds an external dependency
and potential fixed cost. Avoid implementing custom cryptographic algorithms.

## Consequences

Every authenticated request performs a database lookup. Cookie sessions need
CSRF defenses and a same-origin deployment. The web mechanism cannot simply be
copied into a native app without reviewing secure storage and transport.
