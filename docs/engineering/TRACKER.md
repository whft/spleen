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

| Order | PR | Branch | Feature Area | State | Integration Notes & Verification |
| --- | --- | --- | --- | --- | --- |
| 1 | [#1](https://github.com/whft/spleen/pull/1) | `limi/knip-baseline-cleanup` | Dead-code baseline | Integrated | Merged first; `bun run dead-code` (`knip`) exits 0 with 0 findings |
| 2 | [#2](https://github.com/whft/spleen/pull/2) | `limi/recovery-after-cleanup` | Usage recovery & Zen pricing | Integrated | Merged on #1; `$0` Zen verification and cooldown tests pass |
| 3 | [#5](https://github.com/whft/spleen/pull/5) | `codex/recovery-settlement` | Failover settlement | Integrated | Merged on #2; post-settlement failover recording tests pass |
| 4 | [#3](https://github.com/whft/spleen/pull/3) | `limi/pairing-after-cleanup` | Remote phone pairing QR | Integrated | Merged on #1; 52 `core-routes` + 4 `useRemoteConnect` tests pass |
| 5 | [#6](https://github.com/whft/spleen/pull/6) | `claude/command-registry` | Typed command registry | Integrated | `/help`, `/status`, `/stop`, autocomplete, palette, 16 locales pass |
| 6 | [#7](https://github.com/whft/spleen/pull/7) | `claude/bot-runner` | Bot Studio & runner registry | Integrated | Extracted `mobilePages.ts`, `pageOrder.ts`, `draft-starters.js`, moved `bots.new` to `search-spleen-tools.ts` so 800-line size gate passes |
| 7 | [#9](https://github.com/whft/spleen/pull/9) | `feat/bot-desktop-viewer` | Bot Desktop viewer & takeover | Integrated | Watch-only frame stream, frame clearing on pause/switch/stop, exclusive takeover lease verified live and in 37 `bot-runner` tests |
| 8 | [#8](https://github.com/whft/spleen/pull/8) | `feat/model-gateway` | OpenCode Zen Model Gateway | Integrated | Moved registration to `agent-platform/bootstrap.js` with `requireAuthorized`, `!res.headersSent` guard, and `stop()` shutdown hook |
| 9 | [#10](https://github.com/whft/spleen/pull/10) | `feat/swarm-bee-workspace` | Dynamic Swarm & pixel bees | Integrated | Wired `/api/swarm-workspace/*` routes in `bootstrap.js`, rendered `PixelBeeSprite` in `TeamExecutionGraph`, added route & UI tests |
| 10 | [#11](https://github.com/whft/spleen/pull/11) | `feat/mission-control-workflows` | Mission Control & Agent Inbox | Integrated | Added `listRuns()`, wired `/api/mission-control/*` routes in `bootstrap.js`, added route tests |
| 11 | [#12](https://github.com/whft/spleen/pull/12) | `feat/deep-research-citations` | Deep Research & citations | Integrated | Wired `/api/deep-research/*` session routes in `bootstrap.js`, added route tests |
| 12 | `ea7a5104` UI + Mission Hub | `coord/v2-integration` | Obsidian UI default, Hosted Models, Quota HUD, 4-tab Swarm Hive, `AGENTS.md` Inspector, Mission Hub | Integrated | Set `obsidian-dark`/`obsidian-light` as default themes; integrated Hosted Platform, Instructions Inspector, Orchestrator, SQLite WAL Swarm + Hexagon Hive, and live Mission Hub drawer (Mission Control, Deep Research, Bot Desktop) |
| 13 | v2.0 Brand Overhaul | `coord/v2-integration` | Obsidian Prism brand mark across all platforms | Integrated | Upgraded master SVGs in `docs/brand/source/` and regenerated all 15 text files + 56 images (`icon.ico`, tray, NSIS installer, `SpleenLogo`, PWA, VS Code, mobile) via `bun run brand:generate` |
| -- | [#4](https://github.com/whft/spleen/pull/4) | `codex/overhaul-checkpoint` | Overhaul roadmap doc | Superseded | Consolidated into this tracker (ADR-001) |
| -- | [#13](https://github.com/whft/spleen/pull/13) | `feat/abstract-brand-mark` | Duplicate brand generator | Superseded | Duplicates canonical `scripts/brand/generate.mjs` and violates `docs/brand/BRAND.md` no-gradient rule (ADR-001) |

## 3. Standalone Companion & Uncommitted Work Inventory

- **Standalone Model Gateway** (`C:\Users\Admin\Documents\model-gateway`):
  - Compiled executable verified on disk: `dist/model-gateway.exe` (`115,387,904` bytes).
  - Eval 1 translation suite re-verified (`4/4` pass); full 12/12 eval suite verified by conversation `7881bdfe`.
- **Uncommitted `main` working tree in `C:\Users\Admin\Documents\Spleen`**:
  - Created 2026-12-04 (`HANDOFF.md`, `DESIGN.md`, `IMPLEMENTATION_PLAN.md`, `obsidian-dark`/`obsidian-light` themes, `packages/web/server/lib/{hosted-platform,instructions,orchestrator,swarm}/`, `packages/ui/src/components/{icons/spleen,instructions,models,quota,swarm,workspace}/`).
  - Preserved untouched throughout integration (`git rev-parse --short HEAD === 29845f1`, identical working tree diff).

## 4. Known Issues and Blockers

1. **Windows Authenticode code signing**: Tauri updater signing (`TAURI_SIGNING_PRIVATE_KEY`) is configured in GitHub Secrets; Authenticode SmartScreen certificate (`TAURI_BUNDLE_SIGNING_IDENTITY`) remains an owner action.
2. **GitHub Projects v2 CLI scope**: Local `gh` token lacks `read:project`/`project` scope. Issue #14, Milestone `v2.0.0`, structured labels, and this file serve as the authoritative tracker unless `gh auth refresh -s project` is run.
3. **Packaged `model-gateway.exe` distribution**: `runtime.js` checks `MODEL_GATEWAY_BIN` first, then sibling/dev paths. Bundling `model-gateway.exe` inside the NSIS installer waits for `model-gateway` to be versioned in its own repo or workspace package.
4. **Pre-existing Windows-only test portability**: Two untouched pre-existing test files (`settings-helpers.test.js` calling `npm` without `.cmd` and `spleen-control/service.test.js` assuming POSIX `/repo` and unprivileged symlinks) fail on Windows without Developer Mode; both pass on Linux CI.

## 5. Verification Evidence Log (`coord/v2-integration`, 2026-12-06)

| Gate | Command | Status | Evidence |
| --- | --- | --- | --- |
| Full pre-commit gate | `bun run check:changed` | **PASS** | `type-check`: 0 errors across 4,688 files (6 projects); `lint`: 0 errors; `dead-code` (`knip`): 0 findings; `ratchet`: 0 new findings; `file size`: 0 oversized file growth |
| Brand & docs gates | `bun run brand:audit`, `bun run brand:generate --check`, `bun run docs:validate` | **PASS** | 9,106+ tracked files clean; 15 text outputs + 56 v2.0 Obsidian Prism images matched; 732 docs pages valid |
| Backend Vitest suites | `hosted-platform`, `instructions`, `orchestrator`, `swarm`, `session-recovery`, `execution-coordinator`, `limit-failover`, `bot-runner`, `model-gateway`, `swarm-workspace`, `mission-control`, `deep-research`, `core-routes` | **PASS** | 21 test files, 192/192 tests passed |
| Desktop contract tests | `bun run --cwd packages/desktop test` | **PASS** | 7/7 tests passed (including v2.0 Obsidian Prism `#050507`/`#FAFAFA`/`#6366F1` app icon check) |
| UI unit tests (isolated) | 18 test files (`definition`, `SpleenLogo`, `spleenIcons`, `platformComponents`, `PixelBeeSprite`, `useRemoteConnect`, `commandAutocompleteItems`, `commands/*`, `bots/*`, `i18n/*`) | **PASS** | 18/18 files passed (including WCAG >= 4.5:1 contrast for `obsidian-dark` & `obsidian-light`) |
| Native Windows build | `build:web`, `build:web-assets`, `build:sidecar`, `cargo check --locked` | **PASS** | Built `web-dist` (1,410 entries + PWA), compiled `spleen-server.exe` (`127,525,888` bytes), Rust `cargo check --locked` passed with 0 errors |
| Live visual browser QA | Compiled `spleen-server.exe` on `http://localhost:4827` | **PASS** | Zero console/React/HTTP errors; verified default Obsidian dark theme, v2.0 Obsidian Prism logo, all 6 header controls, Hosted Model Selector, 4-tab Swarm Workspace, and live Mission Hub workflow creation (`v2 Visual QA`) |

## 6. Release Status (`v2.0.0`)

- PR [#15](https://github.com/whft/spleen/pull/15) passed GitHub Actions CI run [`47710150566`](https://github.com/whft/spleen/actions/runs/47710150566) (`web` 1m8s on Ubuntu, `desktop` 8m32s on Windows) and merged into `main` at `387eff1`.
- All 9 manifests, `bun.lock`, and `Cargo.lock` bumped to `2.0.0` and tagged `v2.0.0` to build and publish the signed Windows NSIS installer and `latest.json` via `.github/workflows/release.yml`.

---

## 7. Spleen v3.0.0 — Antigravity+Freebuff IDE & Dual-Mark Brand Redesign

- **PR & Merge**: PR [#16](https://github.com/whft/spleen/pull/16) passed GitHub Actions CI run [`47753326941`](https://github.com/whft/spleen/actions/runs/47753326941) (`web` 1m9s on Ubuntu, `desktop` 7m5s on Windows) and merged into `main` at `02b1077`.
- **Release**: All 9 manifests, `bun.lock`, and `Cargo.lock` bumped to `3.0.0` and tagged `v3.0.0` to build and publish the Windows NSIS installer and `latest.json` via `.github/workflows/release.yml`.

- **Branch & Worktree**: `feat/v3-ide-redesign` (`C:\Users\Admin\Documents\Spleen-worktrees\v3-ide-redesign`), preserving `C:\Users\Admin\Documents\Spleen` untouched.
- **3-Column IDE Workbench**: Unified matte charcoal sidebar (`IdeLeftSidebar`, `#0E0E0F`), `38px` top strip (`IdeTopStrip`), 10-space center router (`IdeSpaceRouter`), and toggleable right split workspace pane (`IdeWorkspacePane`: `Diffs`, `Files`, `Git`, `Terminal`, `Browser`, `Swarm`) linked via Global Search (`Ctrl+K`) and `useIdeStore`.
- **Official Dual-Mark Identity**:
  - **Spleen Primary** (`docs/brand/source/spleen-primary.svg`, `SpleenLogo`): application icon, installer, tray, splash, and workspace identity.
  - **Spleen Intelligence** (`docs/brand/source/spleen-intelligence.svg`, `SpleenIntelligenceLogo`): Spleen AI, Bots, Agent Studio, Plans, and Research with theme-adaptive monochrome (`#E8E8EB` dark UI / `#242428` light UI) and `280ms` spectral active transitions.
- **Unified Theme Pair**: `spleen-carbon-dark` / `spleen-carbon-light` with automatic data-preserving `v3WorkspaceMigration.ts` from legacy `frame-*`, `spleen-*`, and `obsidian-*` themes.

---

## 8. Spleen v3.1.0 — Pitch-Black Rounded UI, ChatGPT/Codex Plugins, Readers Dock, Full Slash & `@` Commands, Windows Tailscale & LAN IP Fix

- **PR #17**: Fixed Windows Tailscale/tunnel CLI discovery (`executable-search.js`, `tailscale-tunnel.js`, `NoState` sign-in guidance); passed CI [`47764819805`](https://github.com/whft/spleen/actions/runs/47764819805) and merged at `e87f71c`.
- **Theme, Rounded Shell & Traffic Lights**: Left traffic lights enabled by default (`initialState.ts`, `desktop.ts`, `persistence.ts` v31); deepened `spleen-carbon-dark` (`#070708`/`#0C0C0E`/`#131317`) and `ide-tokens.css` (`22px` composer radius, `rounded-2xl` floating workspace & dialogs).
- **Custom Icons & Provider Badges**: Added `IdeIcon.tsx` custom geometric duotone icons and upgraded `ProviderIcon.tsx` + `providerKey.ts`.
- **ChatGPT/Codex-Style Plugins & Right Readers Dock**: Moved `Computer`, `Research`, `Instructions` out of left sidebar into `Plugins & Capabilities` (`spleenPlugins.ts`, `IntegrationsSpace.tsx`); re-added `DiscordPanel` & `UnknownCheatsPanel` to `IdeWorkspacePane.tsx` with far-right `IdeRightDock.tsx`; decluttered `IdeTopStrip.tsx`; filtered media models out of default chat tab in `ModelProviderBrowser.tsx`.
- **Slash Commands & `@` Plugin Mentions**: Registered and localized `/swarm`, `/plan`, `/goal`, `/loop`, `/schedule`, `/research`, `/computer`, `/plugins`, `/agents`, `/model`, `/quota` across 15 locales (`commands.i18n.ts`), wired `@deep-research` & built-in plugin mentions (`FileMentionAutocomplete.tsx`, `pluginMentionEntries.ts`), and added `ComposerToolsButton.tsx`.
- **Remote Access & LAN IP Fix**: Removed `Quick Walkthrough` AI slop and fixed literal backticks in `ConnectDevicePanel.tsx`; added `lan-addresses.js` (+ Vitest) to skip Windows APIPA `169.254.x.x` addresses and prefer RFC1918 LAN IPs.

---

## 9. Spleen v3.2.0 — Frontend-Design Studio Polish & Layout Overhaul

- **Unified Flush Titlebar & Workspace Framing**: Moved the floating rounded studio frame below `<Header />` (`MainLayout.tsx`), bounded `TitlebarLeftControls.tsx` strictly inside `--oc-left-sidebar-width`, and moved `Back`/`Forward` + `Ctrl K` search into `Header.tsx` while scoping conversation-only header actions to `activeSpace === 'conversations'`.
- **No Duplicate Right ContextPanel**: Suppressed legacy `<ContextPanel />` and `<ContextSurfacePanes />` when an IDE space or `IdeWorkspacePane` is open.
- **FileTreeToolbar & ProjectsSpace**: Extracted `FileTreeToolbar.tsx` so the file search input always spans 100% width; upgraded `ProjectsSpace.tsx` with `Open folder` CTA and filtered out internal `chats` AppData paths.
- **Studio Tokens & Hierarchy of Radii**: Updated `spleen-carbon-dark.json`, `spleen-carbon-light.json`, `ide-tokens.css`, `IdeLeftSidebar.tsx`, `HomeSpace.tsx`, `IntegrationsSpace.tsx`, `ModelProviderBrowser.tsx`, `AgentStudioSpace.tsx`, `PlansAutomationsSpace.tsx`, and `IdeRightDock.tsx`.
