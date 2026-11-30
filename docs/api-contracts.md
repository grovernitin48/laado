# API contracts

Base path: `/api/v1`. Development OpenAPI UI: `/api/docs`; generated JSON:
`/api/docs-json`. Production disables the interactive documentation endpoint.

Schemas live in `@laado/contracts`; controllers derive OpenAPI body/response schemas
from them. This initial implementation has not been executed in this session.

## Security contract

All mutations require `Content-Type: application/json` and `Origin` equal to
`APP_ORIGIN`. Cross-site browser mutations are rejected. Authenticated mutations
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
limit is 16 KiB. Rate limits are currently in-process and intended for one API
instance; auth routes allow ten requests/minute per route/IP, session reads 120,
and exports/deletions five. No user ID is accepted for account operations.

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
| DELETE `/users/me` | `{password}` / message, cookie cleared | 200 |
| GET `/health/live` | `{status:"ok"}` | 200 |
| GET `/health/ready` | `{status:"ok"}` after database probe | 200 |

Public user fields: `id`, `name`, `email`, `timezone`, `emailVerified`, `createdAt`.
The export adds `schemaVersion: 1`, `exportedAt`, `profile`, and `activity`.

Typical failures: 400 invalid input/link; 401 missing/expired session or invalid
credentials; 403 wrong origin/CSRF or unverified login; 409 concurrent credential
change; 413 excessive body; 415 wrong content type; 429 rate limited; 503 mail or
readiness failure. Registration/reset responses avoid explicit account-existence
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

Document uploads/status/preview/deletion, search/chat, task/reminder review, and
notifications will be specified with their implementations. No stub endpoints
or success-shaped placeholders are exposed now.
