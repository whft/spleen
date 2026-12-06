# Spleen v2.0.0 Engineering Tracker

Authoritative engineering ledger for Spleen `v2.0.0` integration, agent coordination, verification evidence, and release readiness.
Linked GitHub tracking issue: [#14](https://github.com/whft/spleen/issues/14) (Milestone: `v2.0.0`).

Baseline commit on `main`: `29845f1` (`v1.9.1`).
Integration branch: `coord/v2-integration` (isolated worktree `C:\Users\Admin\Documents\Spleen-worktrees\coord-v2-integration`).

## 1. Active Agents and Workspace Ownership

| Agent / Conversation | Current State | Owned Paths / Worktrees | Responsibilities |
| --- | --- | --- | --- |
| Principal Coordinator (`6e21bdcb-e782-4605-a63e-6787bd2f0c4c`) | Active | `C:\Users\Admin\Documents\Spleen-worktrees\coord-v2-integration` (`coord/v2-integration`) | Dependency-ordered integration, wiring incomplete modules, dead-code/slop removal, CI/CD hardening, native Windows build & runtime proof |
| Antigravity `7881bdfe-197e-4ebb-92e4-c498a3c5e8a2` | Idle (2026-12-06) | `C:\Users\Admin\Documents\model-gateway`, `C:\Users\Admin\Documents\Spleen-worktrees\feat-*` | Standalone OpenCode Zen Model Gateway (`dist/model-gateway.exe`, 12/12 evals) and draft PRs #8-#13 |
| Antigravity `ea7a5104-51a2-47b3-a955-efdb8e12e3fa` | Idle (2026-12-04) | `C:\Users\Admin\Documents\Spleen` (`main`, uncommitted working tree) | Preserved untouched; holds unmerged Obsidian theme, `hosted-platform`, `instructions`, `orchestrator`, and `swarm` prototype work |
| Claude Code / Desktop | Active on `Spleen` | `C:\Users\Admin\Documents\Spleen\.claude\worktrees\*` | Authored draft PR #6 (`claude/command-registry`) and PR #7 (`claude/bot-runner`) |
| Codex Desktop | Active | Remote branches `limi/*`, `codex/*` | Authored draft PRs #1-#5 (knip cleanup, Zen recovery/settlement, local pairing QR, overhaul checkpoint) |

Coordination rule: never edit `C:\Users\Admin\Documents\Spleen` directly or run `git stash` there while other agents reference it. All integration work runs inside `C:\Users\Admin\Documents\Spleen-worktrees\coord-v2-integration`.

## 2. Feature & PR Integration Ledger

States are strictly separated: **Planned** | **Implemented** | **Tested** | **Integrated** | **Released**.

| Order | PR | Branch | Feature Area | State | Integration Notes & Acceptance Criteria |
| --- | --- | --- | --- | --- | --- |
| 1 | [#1](https://github.com/whft/spleen/pull/1) | `limi/knip-baseline-cleanup` | Dead-code baseline | Tested | Must land first so `bun run dead-code` (knip) is clean before adding new modules |
| 2 | [#2](https://github.com/whft/spleen/pull/2) | `limi/recovery-after-cleanup` | Usage recovery & Zen pricing | Tested | Depends on #1; verifies `$0` Zen pricing and honors provider cooldowns |
| 3 | [#5](https://github.com/whft/spleen/pull/5) | `codex/recovery-settlement` | Failover settlement | Tested | Depends on #2; records free model switches only after live settlement |
| 4 | [#3](https://github.com/whft/spleen/pull/3) | `limi/pairing-after-cleanup` | Remote phone pairing QR | Tested | Depends on #1; reliable local-network QR payload, 16 locales, unit + hook tests |
| 5 | [#6](https://github.com/whft/spleen/pull/6) | `claude/command-registry` | Typed command registry | Tested | `/help`, `/status`, `/stop`, composer autocomplete, command palette, 16 locales |
| 6 | [#7](https://github.com/whft/spleen/pull/7) | `claude/bot-runner` | Bot Studio & runner registry | Tested | Saved Bot profiles, restart-safe store, first Bot task receipt, server-enforced runner leases |
| 7 | [#9](https://github.com/whft/spleen/pull/9) | `feat/bot-desktop-viewer` | Bot Desktop viewer & takeover | Tested | Depends on #7; server-enforced watch-only frame stream, frame clearing on pause/switch/stop, exclusive expiring input lease |
| 8 | [#8](https://github.com/whft/spleen/pull/8) | `feat/model-gateway` | OpenCode Zen Model Gateway | Tested | Managed gateway runtime, `/api/model-gateway/*` routes, Settings > Routing > Gateway panel. Integration fixes clean shutdown hook in server lifecycle |
| 9 | [#10](https://github.com/whft/spleen/pull/10) | `feat/swarm-bee-workspace` | Dynamic Swarm & pixel bees | Implemented (unwired) | Core coordinator and `PixelBeeSprite.tsx` were dead code on branch. Integration wires `/api/swarm-workspace/*` routes into `bootstrap.js` and renders `PixelBeeSprite` in UI |
| 10 | [#11](https://github.com/whft/spleen/pull/11) | `feat/mission-control-workflows` | Mission Control & Agent Inbox | Implemented (unwired) | Core workflow engine was dead code on branch. Integration wires `/api/mission-control/*` routes into `bootstrap.js` and registers `/mission` command |
| 11 | [#12](https://github.com/whft/spleen/pull/12) | `feat/deep-research-citations` | Deep Research & citations | Implemented (unwired) | Core session synthesizer was dead code on branch. Integration wires `/api/deep-research/*` routes into `bootstrap.js` with route integration tests |
| -- | [#4](https://github.com/whft/spleen/pull/4) | `codex/overhaul-checkpoint` | Overhaul roadmap doc | Superseded | Checkpoints absorbed into this tracker (see ADR-001) |
| -- | [#13](https://github.com/whft/spleen/pull/13) | `feat/abstract-brand-mark` | Duplicate brand generator | Superseded | Duplicates canonical `scripts/brand/generate.mjs` and adds gradient SVG conflicting with `docs/brand/BRAND.md` (see ADR-001) |

## 3. Standalone Companion & Uncommitted Work Inventory

- **Standalone Model Gateway** (`C:\Users\Admin\Documents\model-gateway`):
  - Built and compiled to `dist/model-gateway.exe` (`115.4 MB`).
  - All 12 evals verified by conversation `7881bdfe`: Anthropic/Responses/Chat translation, live `claude -p` tool run, live `codex exec` tool run, Claude Desktop setup/undo, live Zen free-model discovery, paid-model `403` guard, `429` cooldown + post-cooldown resume, `127.0.0.1` + bearer `401` auth, byte-identical setup/undo, secret redaction, and Spleen runtime integration.
- **Uncommitted `main` working tree in `C:\Users\Admin\Documents\Spleen`**:
  - Created 2026-12-04 (`HANDOFF.md`, `DESIGN.md`, `IMPLEMENTATION_PLAN.md`, `obsidian-dark`/`obsidian-light` themes, `packages/web/server/lib/{hosted-platform,instructions,orchestrator,swarm}/`, `packages/ui/src/components/{icons/spleen,instructions,models,quota,swarm,workspace}/`).
  - Left untouched so maintainer can review or branch separately without conflict with `coord/v2-integration`.

## 4. Known Issues and Blockers

1. **Windows Authenticode code signing**: Tauri updater signing (`TAURI_SIGNING_PRIVATE_KEY`) is configured in GitHub Secrets, while Authenticode SmartScreen certificate (`TAURI_BUNDLE_SIGNING_IDENTITY`) remains an owner action.
2. **GitHub Projects v2 CLI scope**: Local `gh` token lacks `read:project`/`project` scope. Issue #14, Milestone `v2.0.0`, labels, and this file serve as the authoritative tracker until `gh auth refresh -s project` is run if a board view is desired.
3. **Packaged `model-gateway.exe` distribution**: `runtime.js` resolves `MODEL_GATEWAY_BIN` first, then sibling/dev paths. Bundling `model-gateway.exe` inside the NSIS installer is deferred until `model-gateway` has its own tagged release artifact or workspace package.

## 5. Verification Evidence Log

Updated after each integration phase completes on `coord/v2-integration`.

| Gate | Command | Status | Evidence |
| --- | --- | --- | --- |
| Dead-code baseline | `bun run dead-code` | Pending | Updated after Phase 5 |
| Type checking | `bun run type-check` | Pending | Updated after Phase 5 |
| Linting | `bun run lint` | Pending | Updated after Phase 5 |
| Anti-slop & size ratchet | `bun run check:changed` | Pending | Updated after Phase 5 |
| Brand & docs gates | `bun run brand:audit`, `bun run brand:generate --check`, `bun run docs:validate` | Pending | Updated after Phase 5 |
| Backend, UI & desktop tests | Vitest + Bun test suites | Pending | Updated after Phase 5 |
| Native Windows build | `build:web`, `build:web-assets`, `build:sidecar`, `cargo check --locked` | Pending | Updated after Phase 5 |
| Live loopback runtime proof | Live Express server exercising all integrated routes + clean shutdown | Pending | Updated after Phase 5 |
