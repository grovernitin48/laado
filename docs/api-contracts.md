# API contracts

Base path: `/api/v1`. Development OpenAPI UI: `/api/docs`; generated JSON:
`/api/docs-json`. Production disables the interactive documentation endpoint.

Schemas live in `@laado/contracts`; controllers derive OpenAPI body/response schemas
from them with Zod's JSON Schema conversion. The account and document endpoints are
covered by the integration suites in `apps/api/test`.

## Security contract

All mutations require `Origin` equal to `APP_ORIGIN`; cross-site browser mutations
are rejected. Every mutation except the document upload requires
`Content-Type: application/json`. Authenticated mutations
also require `X-CSRF-Token` from the login/session response. Send the session
cookie using Fetch `credentials: include`. Do not store credentials in localStorage.
For interactive documentation, open `http://localhost:5173/api/docs` through Vite's
proxy, not the API's different origin. Supply the returned CSRF token in the
documented header field for protected mutations.

The development cookie is `laado-session`; production uses `__Host-laado` with
Secure, HttpOnly, SameSite=Lax, and Path=/. Sessions have an absolute lifetime
(default seven days), are rotated on login/password change, and are revocable.

Errors: `{ statusCode, code, message, requestId }`. API responses use `no-store`.
Malformed/oversized JSON is rejected before route handling. Default request
limit is 16 KiB; the document upload accepts up to 20 MiB and is authenticated
before its body is buffered. Rate limits are currently in-process and intended for
one API instance; auth routes allow ten requests/minute per route/IP, session
reads 120, uploads 20, and exports/deletions five. No user ID is accepted for
account or document operations.

## Endpoints

| Method/path | Body / response | Success |
|---|---|---|
| POST `/auth/register` | `{name,email,password,timezone}` / generic email message | 202 |
| POST `/auth/login` | `{email,password}` / `{user,csrfToken}` + session cookie | 200 |
| GET `/auth/session` | Current `{user,csrfToken}` | 200 |
| POST `/auth/logout` | `{}` / message, cookie cleared | 200 |
| POST `/auth/verify-email` | `{token}` / message | 200 |
| POST `/auth/resend-verification` | `{email}` / generic email message | 202 |
| POST `/auth/forgot-password` | `{email}` / generic email message | 202 |
| POST `/auth/reset-password` | `{token,password}` / message | 200 |
| POST `/auth/change-password` | `{currentPassword,newPassword}` / rotated session | 200 |
| PATCH `/users/me` | `{name,timezone}` / public user | 200 |
| GET `/users/me/activity` | Up to eight newest owner-scoped events | 200 |
| POST `/users/me/export` | `{password}` / versioned JSON account export | 200 |
| DELETE `/users/me` | `{password}` / message, cookie cleared; documents and stored files removed | 200 |
| GET `/documents` | Caller's documents, newest first | 200 |
| POST `/documents` | Raw file bytes + headers (below) / document | 201 |
| GET `/documents/:id/content` | Original bytes as an attachment | 200 |
| PATCH `/documents/:id` | `{name?,category?}` (at least one) / document | 200 |
| DELETE `/documents/:id` | `{}` / message; stored file removed | 200 |
| GET `/health/live` | `{status:"ok"}` | 200 |
| GET `/health/ready` | `{status:"ok"}` after database probe | 200 |

Public user fields: `id`, `name`, `email`, `timezone`, `emailVerified`, `createdAt`.
The export has `schemaVersion: 2`, `exportedAt`, `profile`, `activity`, and
`documents` (metadata only; original files are downloaded per document).

## Documents

Document fields: `id`, `name`, `mimeType`, `sizeBytes`, `category`, `createdAt`.
Storage keys, checksums, and owner IDs are never returned.

Upload sends the file itself as the request body, not multipart or JSON:

- `Content-Type`: `application/pdf`, `image/jpeg`, or `image/png`. The type is
  re-derived from the bytes and must match; names and declared types are not trusted.
- `X-Document-Name` (required): percent-encoded UTF-8 display name. Path parts,
  control characters, and direction overrides are removed; at most 160 characters.
- `X-Document-Category` (optional, default `OTHER`): `IDENTITY`, `INSURANCE`,
  `BILL_INVOICE`, `BANK_STATEMENT`, `PROPERTY`, `RENTAL`, `VEHICLE`, `MEDICAL`,
  `EDUCATION`, `WARRANTY`, `TRAVEL`, or `OTHER`.

Limits: 20 MiB per file, 500 documents and 1 GiB per user, 100 million decoded
pixels per image. Uploading the same bytes twice to one account returns 409;
identical files in different accounts are stored independently.

Content responses are always `Content-Disposition: attachment` with
`Content-Security-Policy: default-src 'none'; sandbox` and `nosniff`, so a stored
file is never rendered in the API's origin. The web app builds previews from the
fetched bytes. A document that belongs to another user is indistinguishable from a
missing one (404).

Typical failures: 400 invalid input/link/name/category; 401 missing/expired session
or invalid credentials; 403 wrong origin/CSRF or unverified login; 404 unknown or
foreign document; 409 concurrent credential change or duplicate upload; 413
excessive body or exhausted quota; 415 wrong content type or unsupported, damaged,
or mismatched file; 429 rate limited; 503 mail or readiness failure.
Registration/reset responses avoid explicit account-existence
messages, but synchronous SMTP still permits timing differences. Do not claim
perfect resistance to email enumeration.

Verification links expire after 24 hours; reset links after 30 minutes. Tokens
are in URL fragments, not query strings, and require explicit POST actions so
email-link preview scanners do not consume them. The SPA removes fragments from
visible history after reading them; reloading then requires reopening the email.

If SMTP fails after registration, the unverified account remains and the API
returns 503. Use resend-verification after restoring email service; do not
silently treat delivery failure as success.

## Later APIs

Document processing status, search/chat, task/reminder review, and notifications
will be specified with their implementations. No stub endpoints or success-shaped
placeholders are exposed now.
