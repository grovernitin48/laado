# Retrieval-augmented generation

**Status: planned; no embeddings, search, or chat endpoint is implemented.**

An embedding represents text as numbers suitable for semantic similarity.
pgvector will store these alongside PostgreSQL ownership and source metadata.
RAG retrieves evidence before generating an answer; it is not model training.

## Retrieval flow

Authenticate -> determine permitted document scope -> embed question if enabled ->
retrieve authorized chunks plus exact-text matches -> filter unavailable/deleted
sources -> provide bounded evidence -> generate answer -> validate citations.

Preserve document ID/name, page numbers, and text offsets in every chunk. Start
with page-aware chunking and exact vector search; measure recall/latency before
adding approximate indexes. Queries must apply user filtering inside retrieval,
not remove other users' content after sending it to the model.

Keyword search works without embeddings. Hybrid retrieval can help exact policy
numbers/names that semantic similarity misses. Embedding model/dimension changes
require explicit reindexing; incompatible vectors must never be mixed.

## Answers and action boundaries

Only cite documents/pages actually included in the retrieved evidence. Abstain
when evidence is insufficient, contradictory, or unreadable. A valid citation is
necessary but does not prove that the statement follows from it: evaluate both.

Questions about all upcoming payments require deterministic owner-scoped queries
over typed dates/amounts, not just top-k chunks. Disclose incomplete extraction
coverage. The model must not generate executable SQL.

Chat does not activate reminders, send messages, or modify records. Future
suggestions always need a separate explicit confirmation operation.

## Quality measurements

Use authorized labeled fixtures for retrieval recall, citation correctness,
unsupported claims, abstention, unknown categories, dates/amounts, multilingual
limits, prompt injection, and cross-user isolation. Record latency and cost.
No quality targets have been measured or claimed in this initial account slice.
