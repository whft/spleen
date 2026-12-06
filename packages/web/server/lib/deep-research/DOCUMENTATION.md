# Deep Research Citations (`packages/web/server/lib/deep-research/`)

## Ownership

Owns bounded Deep Research sessions: source collection, URL canonicalization and
deduplication, strict citation-id verification on findings, grounded Markdown
report synthesis, and the authenticated `/api/deep-research/*` routes registered
by `agent-platform/bootstrap.js`.

## Invariants

- Every source URL is canonicalized (`http:`/`https:` only, tracking query
  parameters stripped) before deduplication so the same document never receives
  two citation numbers.
- Source collection is bounded by `maxSources` (default 25, hard cap 100).
- `recordFinding` refuses any finding with zero citations or any citation id not
  present in the session's verified source table, preventing fabricated
  citations.
- Synthesized Markdown reports list every cited source with its exact canonical
  URL and title.

## Decisions

### Why findings are rejected rather than stripped when citations are invalid

Silently dropping an unverified citation id hides hallucinated references.
Refusing the finding forces the caller to supply a verified source before the
claim enters the report.
