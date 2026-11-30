# Security requirements

## Present in source; awaiting runtime verification

- Argon2id: 64 MiB memory, three iterations, parallelism one. Passwords are 12-128
  characters; no silent truncation, restrictive composition rules, or plaintext storage.
- Random 256-bit session/email tokens; only SHA-256 token hashes in PostgreSQL.
- Email verification required before login. Single-use expiring reset/verification links.
- Opaque HttpOnly cookies; Secure and `__Host-` prefix in production.
- Exact-origin JSON mutations, cross-site rejection, and HMAC-based session CSRF
  tokens compared in constant time.
- Absolute session expiry; logout revocation; password change rotates the current
  session and revokes others; reset revokes all sessions.
- Current password required for password changes, exports, and deletion.
- Owner-scoped account operations with strict input schemas; no client-supplied owners.
- Request/body limits, auth/export throttles, Helmet headers, and no-store API responses.
- Structured JSON application logs with generated request IDs. No request-body,
  email-link, cookie, password, or document-content logging.
- Audit events for account creation, verification, login/logout, profile updates,
  password changes/resets, and exports.
- Environment validation and ignored local secrets; no paid monitoring SDK.

Local services bind to loopback. Account export excludes credentials. Live
database account deletion cascades sessions, email tokens, and account activity.
Delivered/captured email and backups are separate retention domains.

## Explicit limitations and production gates

Installation/build/test execution and CI workflow creation were denied in the
implementation session. No security claim here substitutes for passing tests,
dependency review, and deployment validation.

Throttles currently use process memory and reset on restart. Before multiple API
replicas or public exposure, introduce a shared store and account-aware abuse
controls. Configure trusted proxy boundaries deliberately; never blindly trust
client-supplied X-Forwarded-For. The current API does not enable trust-proxy.

Synchronous email delivery can leak timing differences despite generic account
messages. Review abuse controls/queued delivery before a public launch. Configure
a production sender/domain and SMTP credentials; production requires SMTP TLS.
Mailpit must never be publicly exposed or used as a production mail service.

Define expired-record cleanup, backup/email retention, restoration exercises,
deletion guarantees, consent, data residency, and a privacy policy before storing
real sensitive documents. No end-to-end encryption claim is made. MFA/passkeys,
compromised-password screening, and further abuse controls are future hardening.

## Document-phase requirements

Enforce ownership on uploads, previews, downloads, chunks, chats, exports, jobs,
and notifications. Validate magic bytes plus parsability, screen malware before
availability, limit decoded pixels/pages, sandbox parsers, and disable external
resource fetching. Keep binaries in private object storage and signed URLs short
lived; never log those URLs.

Isolate worker permissions and prevent deleted documents from reappearing through
in-flight jobs. Encrypt storage/backups and disclose AI-provider handling.
Documents are untrusted input. AI has no arbitrary tools or automatic actions.
Never send real personal documents to CI or third-party error trackers.
