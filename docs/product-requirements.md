# Product requirements

## Vision

Laado helps individuals organize important personal information and act on it.
Correctness, privacy, user control, low operating cost, and maintainability take
precedence over impressive AI demonstrations.

## Current implementation scope

Source exists for accounts, verified email/password login, opaque sessions,
profile editing, password change/reset, account export/deletion, and account
activity. The web interface uses a coffee/cream palette with responsive layouts.
Runtime validation is blocked by dependency-installation permissions; this is not
a verified release.

No uploaded documents or generated dashboard statistics are seeded. Unbuilt
features are clearly labeled rather than represented as working features.

## MVP delivery order

1. Authentication and user isolation, including change password.
2. Private PDF/JPEG/PNG document vault with safe upload/preview/deletion.
3. Asynchronous native-text/OCR extraction, optional AI intelligence, citations.
4. Document search/chat with evidence, abstention, and unknown categories.
5. Explicitly approved reminders, editable tasks, and scheduled notifications.
6. Document/deadline/task dashboard using real persisted data.

The current overview is an account onboarding view, not the eventual document
dashboard. Authentication must not depend on AI, paid identity services, or a
cloud control plane.

## Product invariants

- Never activate an AI-suggested action without explicit approval.
- Never infer ownership from a user-submitted identifier.
- Never fabricate extracted information or pretend unavailable features work.
- Preserve access to original documents and manual workflows when AI is disabled.
- Explain uncertainty and partial extraction, including unreadable pages.
- Support Unknown document types and user-corrected metadata.
- Preserve the ability to export/delete data as each new module is introduced.
- Browser-specific logic must not leak into shared domain/transport packages.

## Deferred

Native mobile UI, social login/MFA, email address changes, inbox ingestion,
shared vaults, advanced handwriting, multiple OCR vendors, external calendar
integrations, and autonomous actions. MFA/passkeys should be considered before a
public launch involving highly sensitive documents.
