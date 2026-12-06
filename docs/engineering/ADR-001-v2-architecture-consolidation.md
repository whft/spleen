# ADR-001: Spleen v2.0.0 Architecture Consolidation and Anti-Slop Policy

- **Status**: Accepted
- **Date**: 2026-12-06
- **Scope**: `whft/spleen` v2.0.0 integration (`coord/v2-integration`)

## Context

Between `v1.9.1` (`29845f1`) and `v2.0.0` preparation, multiple autonomous sessions (Codex, Claude Code, and two Antigravity sessions) produced 13 draft PRs and one uncommitted local prototype. An audit found three structural hazards:

1. **Duplicate pipelines**: Draft PR #13 introduced a second brand asset generator (`scripts/generate-brand-assets.mjs`) and a gradient SVG mark (`packages/ui/src/assets/brand/spleen-mark.svg`) alongside Spleen's existing, CI-verified Fold identity kit (`scripts/brand/generate.mjs`, `docs/brand/source/`, `docs/brand/BRAND.md`), which explicitly forbids gradients and hand-maintained icon outputs.
2. **Unwired standalone modules**: Draft PRs #10 (`swarm-workspace`), #11 (`mission-control`), and #12 (`deep-research`) added well-tested core logic modules without Express routes, server bootstrap registration, or UI consumers. Merging them unmodified breaks `bun run dead-code` (`knip`) and ships unreachable code.
3. **Narrow CI coverage and stale docs**: `.github/workflows/ci.yml` only ran `session-recovery`, `desktop`, and `SpleenLogo` tests on PRs targeting `main`, leaving lint, `knip` dead-code checks, docs validation, and all new feature test suites unchecked. `CONTRIBUTING.md` still referenced the removed `packages/electron` shell.

## Decisions

### 1. Single Brand Asset Pipeline
Keep `scripts/brand/generate.mjs` and `docs/brand/source/` as the sole brand mark source and generator. Mark PR #13 as superseded. Any future brand mark update replaces the source SVGs in `docs/brand/source/` and regenerates all platform assets through `bun run brand:generate`, verified by `bun run brand:generate --check` and `bun run brand:audit`.

### 2. Server Registration Contract (`agent-platform/bootstrap.js`)
Every stateful Spleen platform capability (`memfs`, `computer-use`, `bot-runner` + `desktop-viewer`, `session-import`, `swarm-workspace`, `mission-control`, `deep-research`) registers its HTTP routes and shutdown hooks through `packages/web/server/lib/agent-platform/bootstrap.js` with `requireAuthorized` enforced on operator routes. Standalone engines without registered routes and tests do not land on `main`.

### 3. Model Gateway Lifecycle Ownership
`packages/web/server/lib/model-gateway/` integrates the standalone OpenCode Zen gateway (`model-gateway.exe`) via `/api/model-gateway/*` and Settings > Routing > Model Gateway. The server owns graceful child shutdown on exit, never exposes the gateway bearer token to browser clients, and keeps paid models off by default.

### 4. Single Authoritative Engineering Tracker
`docs/engineering/TRACKER.md` paired with GitHub Issue #14 and Milestone `v2.0.0` is the single live tracker for branch ownership, dependencies, and verification receipts. `docs/roadmap/PROGRESS.md` remains historical evidence for `v0.1.0`-`v1.6.0`; PR #4 (`docs/roadmap/OVERHAUL.md`) is consolidated into `TRACKER.md` to avoid parallel stale roadmaps.

### 5. CI Must Match Local Quality Standards
`.github/workflows/ci.yml` runs type-checking, linting, `knip` dead-code detection, brand checks, docs validation, all feature backend and UI test suites, desktop contract tests, and Windows Tauri/sidecar build checks on pull requests.

## Consequences

- Zero dead-code regressions when integrating PRs #1-#3, #5-#12.
- Every advertised v2.0.0 backend capability has live, authorized HTTP endpoints, automated route tests, and runtime proof.
- Contributors and agents share one onboarding contract (`CONTRIBUTING.md`, `AGENTS.md`, `docs/engineering/TRACKER.md`).
