# Database design

## Current tables

The authoritative schema is `apps/api/prisma/schema.prisma`. The initial migration
is `202611300001_accounts`; it has not been applied/verified in this session.

| Table | Purpose and constraints |
|---|---|
| User | UUID, unique normalized email, name, IANA timezone, Argon2id hash, password version, verification/login/creation/update timestamps. |
| Session | UUID, unique SHA-256 token hash, owner, absolute expiry; owner/expiry indexes. Raw bearer token only reaches the cookie. |
| AccountToken | UUID, unique SHA-256 token hash, verification/reset type, owner, expiry; owner/type and expiry indexes. |
| AuditEvent | UUID, owner, action identifier, timestamp; owner/time index. No email, password, request body, or document content. |

UUID defaults and updated timestamps are populated by Prisma. Sessions, email
tokens, and activity cascade on account deletion. There is no administrator role,
cross-user sharing, or client-selected owner field.

Auth and sensitive account transactions lock/conditionally update the user row.
`passwordVersion` prevents a login verified against an old password from creating
a valid session after a concurrent password change. Token consumption checks
expiry and atomically deletes the token. Token operations lock the user before
mutating token rows to maintain consistent lock ordering.

At most ten sessions are retained per user on login; expired sessions are removed
when issuing a new session. Resending an email replaces that user's previous token
of the same kind. A scheduled expiry cleanup/retention policy remains a release
task; expired records can otherwise persist for inactive accounts.

## Data export/deletion

Version 1 export includes the current profile and all retained account activity,
not password hashes, sessions, raw tokens, or CSRF tokens. Export is audited.
Deletion requires the current password and removes the account-owned rows from
the live database. Account audit events deliberately share that deletion lifecycle;
there is no separate retained deletion ledger in this initial slice.

Database deletion does not erase backups or already delivered emails. Production
backup/email retention must be decided and disclosed before public release.

## Planned document tables

Document, ProcessingRun, DocumentPage, DocumentAnalysis, ExtractedFact,
DocumentChunk, ReminderSuggestion, Reminder, ReminderSchedule, Task,
NotificationDelivery, Conversation, Message, MessageCitation, AIUsage, OutboxEvent,
and ExportRequest are planned, not present. Introduce them only with dependent
features. Use relational columns for queryable dates/amounts and versioned JSONB
for variable extraction payloads.

Use owner-consistent foreign keys, version uniqueness, page references, decimal
amounts with currencies, and separate date-only/timezone-aware values. Document
binaries belong in private object storage, never PostgreSQL. Store vector model
and dimension alongside embeddings and never compare incompatible versions.
