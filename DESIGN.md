# Spleen Design System (`DESIGN.md`)

## 1. Design Philosophy

Spleen is a native Windows desktop AI engineering environment. Its interface prioritizes:
- Deep near-black obsidian surfaces with restrained surface contrast and 1px hairline boundaries.
- Compact, legible typography and 4px spatial rhythm built for multi-hour engineering sessions.
- Zero gratuitous gradients, glows, oversized banners, or decorative motion.
- Real runtime state reflected honestly in every icon, badge, counter, and progress indicator.

## 2. Authoritative Obsidian Dark Color Tokens

Registered in `packages/ui/src/lib/theme/themes/obsidian-dark.json` (with light companion `obsidian-light.json`):

| Token | Value | Role |
|---|---|---|
| `--bg-canvas` / `--surface-background` | `#050507` | Main application canvas |
| `--bg-surface` / `--surface-muted` | `#0B0C10` | Sidebars, secondary panels, docked rails |
| `--bg-elevated` / `--surface-elevated` | `#12141A` | Cards, dialogs, popovers, inputs, drawers |
| `--bg-hover` / `--interactive-hover` | `#191C24` | Interactive row hover & active neutral fill |
| `--border-subtle` / `--interactive-border` | `#1E212B` | Subtle 1px structural dividers and borders |
| `--border-strong` / `--interactive-border-hover` | `#2E3342` | Elevated frames, focused borders, active controls |
| `--text-primary` / `--surface-foreground` | `#F4F5F7` | Primary text and headings |
| `--text-secondary` | `#9CA3AF` | Secondary text, labels, metadata |
| `--text-muted` / `--surface-muted-foreground` | `#818898` (nudged from `#5B6270` for 4.5:1 WCAG contrast on `#12141A`) | Captions, hints, quiet metadata |
| `--accent` / `--primary-base` | `#6366F1` | Primary actions, active indicators |
| `--accent-soft` / `--primary-hover` | `#818CF8` | Primary hover and soft accents |
| `--swarm-arc` | `#38BDF8` | Animated Hive message arcs tied to real Board events |
| `--swarm-wait` / `--swarm-amber` | `#F59E0B` | Standing-by / unresolved dependency dashed arrows |
| `--swarm-done` / `--status-ok` | `#10B981` | Completed group borders, verified sign-off |
| `--status-warn` | `#F59E0B` | Warnings, cooldowns, pending approvals |
| `--status-err` | `#EF4444` | Errors, failed tasks, rejected verification |

## 3. Typography & Spacing

- **UI Sans:** Geist Variable / Inter / system UI stack (`--font-sans`).
- **Monospace:** Geist Mono / JetBrains Mono (`--font-mono`) for code, diffs, paths, terminal output, quota timers, and agent IDs.
- **Scale:** 11–12px compact metadata, 13–14px standard UI controls, 14–15px conversation prose, 14–16px section headers.
- **Grid:** 4px increments; compact desktop controls 28–32px; regular controls 34–40px; 1px borders; RTL logical properties (`ms-`/`me-`/`ps-`/`pe-`/`inset-s-`/`inset-e-`/`text-start`).

## 4. Native Spleen Icon System (`packages/ui/src/components/icons/spleen/`)

- **`SpleenMark`**: Four-point geometric prism sparkle (`#38BDF8 -> #6366F1 -> #A855F7`) with true SVG mask inner diamond cutout, collision-free `useId()` gradient IDs, color and monochrome variants, and optional activity pulse.
- **`SwarmBeeIcon`**: 24×24 geometric bee representing coordinators, workers, verifiers, and monitors. Visual state strictly reflects live runtime state (`active`, `standing_by`, `verifying`, `verified`, `paused`, `retired`, `killed`).
- **`HiveIcon`**: Compact three-hexagon cluster for Swarm controls, header toggle, and grouped activity.
- **`ProviderIcon`**: Centralized developer-family SVG registry (`anthropic`, `google`, `openai`, `deepseek`, `nvidia`, `meta`, `upstage`, `reflection`, `minimax`, `qwen`, `moonshot`, `zai`, `mistral`, `openrouter`, `groq`, `cloudflare`, `opencode`, `kilo`) with neutral geometric fallback for unknown/stealth models. Always distinguishes model developer from inference gateway.

## 5. Workspace Surfaces

- **Left Sidebar**: Spleen branding, conversations, projects, worktrees, search, active runs, and navigation.
- **Main Workspace**: Conversation stream, compact expandable tool calls, inline diffs, composer with slash autocomplete (`/swarm`, `/model`, `/plan`, `/agents`, `/rules`, `/goal`, `/loop`, `/import`), and Planner/Executor mode bar.
- **Header Controls**: Hosted Model Selector trigger, Quota Usage HUD pill, `AGENTS.md · N layers` indicator, and `HiveIcon` Swarm Workspace toggle (`Alt+S`).
- **Four-Tab Swarm Workspace**: `Overview`, `Board`, `Members`, and interactive Hexagon `Graph` with deterministic Time-Travel Replay.
- **In-App `AGENTS.md` Inspector**: `Edit`, `Effective Preview`, and `Compare` modes across Global, Workspace/Directory, Provider, Exact Model, and Role layers.
