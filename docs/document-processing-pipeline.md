# Document processing pipeline

**Status: planned; no document upload, worker, or OCR code exists yet.**

## Required lifecycle

1. Authenticate and enforce per-user upload quotas.
2. Validate PDF/JPEG/PNG bytes and size; store the original in private quarantine.
3. Commit document metadata and a processing outbox event together.
4. Return 202 immediately after durable acceptance.
5. Dispatch a deterministic BullMQ job; perform deep validation/malware screening.
6. Read native PDF text with PDF.js; render pages requiring OCR.
7. OCR images with Tesseract.js; preserve one-based original page numbers.
8. Persist native/OCR text and extraction warnings even if optional AI is disabled.
9. If approved/enabled and within budget, classify, extract, validate, and summarize.
10. Generate versioned embeddings only when semantic features are enabled.
11. Store reviewable deadline suggestions, never automatically active reminders.
12. Persist completion/failure and let the web client refresh status.

Required processing statuses: UPLOADED, QUEUED, EXTRACTING_TEXT, CLASSIFYING,
EXTRACTING_INFORMATION, GENERATING_EMBEDDINGS, COMPLETED, FAILED. Optional AI stages
will need explicit skipped/disabled metadata so a non-AI completion never implies
AI was run. Track availability/quarantine and partial-extraction quality separately.

## PDF and OCR decisions

Native extraction reads PDF text objects; OCR recognizes characters from images.
Tesseract.js does not read PDFs directly. Use PDF.js to render scanned pages and
Sharp for bounded orientation/preprocessing. Mixed documents need page-level
quality checks; do not treat sparse text alone as proof that a page is scanned.

Start with printed English and benchmark declared additional languages. Store OCR
confidence where available; missing confidence is not 100%. Malformed/encrypted
documents, extreme image dimensions, parser failures, and unreadable pages need
explicit outcomes. Do not silently truncate long documents.

## Reliability and cost

Queue delivery is at least once. Use versioned runs, atomic claims, stage
checkpoints, uniqueness constraints, and deletion-aware updates. Reuse completed
results on retry. Do not leak data by deduplicating results across users.

Outbox dispatch recovers a database commit followed by a queue outage; orphan
cleanup handles object-storage writes without metadata. Bound OCR concurrency,
PDF pages, decoded pixels, processing time, retry attempts, and AI budget.
Cancellation must stop future work and prevent deleted content being resurrected.

PDF.js/Tesseract/Sharp will be local open-source dependencies. A managed OCR API
is deferred unless evaluated accuracy or total operating cost warrants it.
