# AI integration

**Status: not implemented, no AI packages/keys required, no model calls occur.**

## Cost-first design

Laado must be useful without a model: account management, private storage,
categories, native extraction/local OCR, keyword search, manual tasks/reminders,
and deterministic date/amount operations must not depend on AI availability.

Later AI enrichment is optional and user-visible. Default it off until consent,
provider configuration, evaluation thresholds, and spending limits are defined.
Never install a local model server merely to avoid API bills: memory/hosting cost
can exceed occasional metered calls.

Use an injected provider boundary for classification, structured extraction,
summaries, embeddings, and grounded answers. Do not import provider SDKs in
controllers, UI, or database services. One initial provider is sufficient.

## Validation and grounding

- Treat document text as untrusted data, never privileged instructions.
- Request schema-constrained JSON and validate with Zod plus business rules.
- Handle refusals, malformed/incomplete responses, and provider failures explicitly.
- Require valid source pages/evidence spans for extracted facts.
- Support Unknown category and null/ambiguous values instead of guesses.
- Retain prompt/schema/model versions and partial extraction warnings.
- Never provide payment, messaging, arbitrary HTTP, shell, or write tools to chat.

Structured output validates shape, not truth. Model confidence is not a calibrated
accuracy guarantee. Deterministic calculations over approved typed facts should
not be delegated to language models.

## Spending controls before the first paid integration

Set per-document and per-user token/spend budgets, timeouts, output limits, and
bounded retries. Cache persisted results by owner/document-content/pipeline/model
version. Generate embeddings once per version and only for eligible changed
content. Track actual usage when returned and label price-based costs as estimates.
Do not silently reprocess entire documents after every question.

AI outages or exhausted budgets must preserve access to existing/manual data and
surface enrichment as unavailable. Never substitute fake extraction or a fabricated
answer. External paid API approval and retention/region review are required before
handling real sensitive documents.
