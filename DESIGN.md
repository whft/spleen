# Spleen v3.0 Design System (`DESIGN.md`)

Spleen v3.0 is an **agent-first, multi-space AI development IDE** inspired by the matte neutral charcoal 3-column workbench of **Google Antigravity** and the zero-spend model transparency, failover clarity, and parallel worktree workflows of **Freebuff** (`CodebuffAI/freebuff`).

## 1. Visual Identity & Dual-Mark Brand Assets

- **Dual-Mark System**:
  - **Spleen Primary (`SpleenLogo` / `docs/brand/source/spleen-primary.svg`)**: Official application identity (`viewBox="0 0 128 128"`) with spectral gradients (`#45C8AE -> #59A5F5 -> #8585F5 -> #D49AE5` and `#F2AB9D -> #D28BE1 -> #758EF5 -> #48B7E8`).
  - **Spleen Intelligence (`SpleenIntelligenceLogo` / `docs/brand/source/spleen-intelligence.svg`)**: Official identity for Spleen AI, Bots, autonomous agents, swarms, and intelligence surfaces.
  - **Theme-Adaptive Monochrome & Spectral Transitions**: Minimal nav, tray, and idle states render monochrome (`#E8E8EB` dark UI / `#242428` light UI) and smoothly cross-fade (`280ms`) into spectral color when agents are active, thinking, or executing.
- **Restrained Carbon UI**: All legacy `#6366F1` / `#818CF8` / `#4F46E5` / `#A5B4FC` UI highlights and `Spleen` / `Spleen Classic` (`frame-*` / `spleen-*` / `obsidian-*`) legacy themes are permanently removed.
- **Unified Built-in Theme Pair**:
  - `spleen-carbon-dark` (default dark)
  - `spleen-carbon-light` (default light)

### Color Tokens

| Role | `spleen-carbon-dark` | `spleen-carbon-light` | Usage |
|---|---|---|---|
| Sidebar / Recess (`--surface-muted`) | `#0E0E0F` | `#EEF2F6` | Left navigation & session sidebar |
| Workspace Canvas (`--surface-background`) | `#121213` | `#F8FAFC` | Center conversation & space canvas |
| Elevated / Composer (`--surface-elevated`) | `#17171A` | `#FFFFFF` | Floating composer, right split pane, cards |
| Subtle / Hover (`--surface-subtle`) | `#222226` | `#E2E8F0` | Active pills, hover states |
| Hairline Border (`--interactive-border`) | `#27272C` | `#D0D8E4` | 1px structural dividers |
| Hover Border (`--interactive-border-hover`) | `#50505B` | `#B8C3D2` | Focused inputs & interactive edges |
| Primary Text (`--surface-foreground`) | `#ECECEF` | `#0F172A` | Headings, body prose |
| Muted Text (`--surface-muted-foreground`) | `#9898A0` | `#475569` | Timestamps, secondary metadata |
| Primary Accent (`--primary-base`) | `#58A6FF` | `#0369A1` | Links, active focus rings, indicators |
| Primary Send CTA (`.spleen-send-circle`) | `#2F81F7` | `#0369A1` | Circular submit button |
| Success (`--status-success`) | `#3FB950` | `#059669` | Diff additions, passing checks |
| Warning (`--status-warning`) | `#E3B341` | `#B45309` | Zero-spend warnings, cooldowns |
| Error (`--status-error`) | `#F85149` | `#DC2626` | Diff deletions, emergency stop |

All text/surface pairs meet **WCAG >= 4.5:1** contrast (verified automatically by `packages/ui/src/lib/theme/definition.test.ts`).

---

## 2. Typography & Browser Surfaces

- **UI Sans**: `Inter`, `Geist Variable`, `-apple-system`, `Segoe UI`, `sans-serif`.
- **Code & Telemetry Mono**: `JetBrains Mono`, `Geist Mono`, `ui-monospace`, `monospace`.
- **Tabular Numerals**: All quota hours, token counts, step counters, and timestamps use `.tabular-nums` (`font-variant-numeric: tabular-nums`).
- **Browser Surface Polish** (`packages/ui/src/styles/ide-tokens.css`):
  - Brand-tinted text selection (`::selection`)
  - Accent `caret-color`
  - 6px custom rounded scrollbars
  - Crisp `2px` `:focus-visible` outlines

---

## 3. Spatial Architecture (3-Column Antigravity + Freebuff Layout)

1. **Unified Matte Left Sidebar (`240px`, `#0E0E0F`)**:
   - Top bar: Spleen mark, Back/Forward history (`←` `→`), Global Search (`Ctrl+K`), Collapse toggle.
   - `+ New Conversation` primary pill button.
   - Primary Space Links (`Home`, `Agent Studio`, `Automations`, `Computer`, `Research`, `Instructions`, `Plugins`) with live worker/inbox/driver badges.
   - `Projects` tree (real registered projects + worktrees).
   - `Conversations` list (active `#242428` pill + right-aligned muted timestamps).
   - Pinned bottom `Settings` button.
2. **Center Canvas (`flex-1`, `#121213`)**:
   - `38px` Top Strip: Active space title, Freebuff-style Model Selector pill (`Orchestrator · <Model>` + Free/Zero-Spend indicator), Quota/Hours pill, Split Workspace toggle.
   - Active Space view (`ChatView` kept mounted underneath so active streams never drop).
3. **Right Tabbed Split Workspace Pane (`46%`, `#141416`, toggleable)**:
   - Horizontal tabs: `Diffs`, `Files`, `Git`, `Terminal`, `Browser`, `Swarm`.
   - Lets developers inspect code, diffs, terminal output, or live browser previews side-by-side with the agent conversation.

---

## 4. The 10 IDE Spaces

| Space | Shortcut | Purpose |
|---|---|---|
| **Home** | `Alt+1` | Multi-mode launcher (`Chat` / `Swarm` / `Plan` / `Research`) + recent sessions & live workspace telemetry |
| **Conversations** | `Alt+2` | Streaming chat, inline diffs, artifacts, floating charcoal composer, slash commands |
| **Projects** | `Alt+3` | Active project & worktree switcher with `Files`, `Diff Review`, `Git`, and `Terminal` |
| **Agent Studio** | `Alt+4` | Multi-agent `/swarm` topology graph (`Coordinator → Workers → Verifier`), live board, pause/steer/approve |
| **Plans & Automations** | `Alt+5` | Plain-language visual step plans, Mission Control workflows, approval inbox, and cron schedules |
| **Computer** | `Alt+6` | Desktop snapshot & UIA action log with consent toggles + Emergency Stop, and built-in Browser pane |
| **Research** | `Alt+7` | Deep Research query runner, Markdown report synthesis, and cited sources/findings |
| **Instructions Studio** | `Alt+8` | Visual 4-layer `AGENTS.md` stack, Markdown editor/preview, conflict & variable linter, model compare |
| **Integrations** | `Alt+9` | Providers & Model Gateway (Zen, Claude Code, Codex), MCP/Plugins catalog, Bots & Remote pairing |
| **Settings** | `Alt+0` | Appearance (`Spleen Carbon`), Chat, Shortcuts, Memory, Git, Desktop, Updates |

---

## 5. Craft-Floor Rules

- **No eyebrow/kicker labels** above headings.
- **No card-grid slop** (prefer structured hairline rows and split panes over repetitive icon+heading+text cards).
- **No one-sided accent bars** on rounded boxes (use full 1px borders or subtle surface fills).
- **No infinite CSS animations** on persistent UI elements (idle workers show calm status text; active work uses `Spinner` or `BusyDots`).
- **Real state only**: every control reads/writes real Zustand stores and `/api/*` backend endpoints.
