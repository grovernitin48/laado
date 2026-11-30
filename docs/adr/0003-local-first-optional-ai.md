# ADR 0003: Local-first operation and optional AI

Status: accepted; future document integrations remain planned.

## Context

The owner requested free/open-source components, low fixed costs, and long-term
independence from model calls for routine product functionality.

## Decision

Run only PostgreSQL and a local email sink for the account slice. Add queue,
storage, OCR, and vector capabilities when used. Implement manual workflows,
native extraction/local OCR, and exact-text search independently of AI.

Later AI enrichment must be opt-in/configured, budgeted, versioned, and cached
within ownership boundaries. Document/chat interfaces must distinguish
unavailable, partial, manual, and AI-generated results. Do not deploy a local LLM
by default: its compute footprint is a cost too.

## Consequences

The product remains usable when AI is disabled or out of budget. Semantic chat
and intelligent summaries will not exist until the optional provider integration
is implemented and evaluated. One OCR provider and one AI provider initially
avoid unnecessary maintenance. Hosted storage/mail/compute still have real costs.
