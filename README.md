# <picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/badges/spleen-logo-dark.svg"><img src="docs/references/badges/spleen-logo-light.svg" width="32" height="32" align="absmiddle" /></picture> Spleen

[![GitHub release](https://img.shields.io/github/v/release/whft/spleen?style=flat&labelColor=05080F&color=4F7DFF)](https://github.com/whft/spleen/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-4F7DFF?style=flat&labelColor=05080F)](LICENSE)

**Spleen is a native Tauri 2 AI workspace built on [OpenCode](https://opencode.ai) — featuring session goals & multi-agent AI Teams, native Windows Computer Use (`IUIAutomation` + Win32), external AI session imports (Claude Code, Codex CLI, Copilot CLI, Gemini CLI), automatic usage-limit recovery, and encrypted remote phone pairing.**

No Electron runtime is shipped. The Windows desktop application bundles a native Rust host, compiled sidecar server, and pinned OpenCode CLI (`v2.4.4`) in a single installer.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/references/desktop_dark.png">
  <img src="docs/references/desktop_light.png" alt="Spleen desktop workspace">
</picture>

<details>
<summary><strong>Screenshots Gallery — Spleen Bot, Agent Swarms, Deep Research, Orchestrator &amp; Light Theme</strong></summary>

<br />

#### Spleen Bot &amp; Dedicated Computer
<img src="docs/references/spleen_bot.png" alt="Spleen Bot with model selector and dedicated computer" />

#### Agent Swarms (`/swarm`) with Pixel Bee Sprites
<img src="docs/references/agent_swarm.png" alt="Spleen Agent Swarms with Pixel Bee Sprites and shared board" />

#### Deep Research Interactive Plan Card
<img src="docs/references/deep_research.png" alt="Spleen Deep Research editable plan card" />

#### Orchestrator + Executor Dual-Model Picker &amp; OpenCode Zen
<img src="docs/references/models_orchestrator.png" alt="Spleen Orchestrator and Executor model picker grouped by provider" />

#### Plugins, Readers &amp; Capabilities
<img src="docs/references/plugins_workspace.png" alt="Spleen Plugins, Readers and Capabilities" />

#### Light Theme (`spleen-carbon-light`)
<img src="docs/references/desktop_light.png" alt="Spleen Light Theme workspace" />

</details>

---

## Why Spleen?

### 1. Session Goals, AI Teams & Shared Coordination
- **Authoritative Execution Coordinator**: Deterministic per-session prompt arbitration (`user queue > recovery > active controller`) and per-session epoch fencing shared by session goals, usage-limit recovery, scheduled tasks, and AI Teams.
- **5-Tier MemFS**: SQLite FTS5 memory (`working`, `episodic`, `semantic`, `procedural`, `archive`) with provenance quarantine and `<spleen-recalled-context>` recall-loop guards, available to agents through the `spleen` tool (`memfs.*`).

- **Swarm & Teams**: Start a team from the sidebar (**AI Teams**), the home screen or `/swarm <goal>`. The default **Swarm** preset runs a lead, researcher, engineer and verifier in parallel over a shared task graph and message board, with state-driven pixel bee status indicators and `/api/swarm-workspace/*` worktree-conflict and DAG coordination.
- **Bot Studio, Runner Registry & Bot Desktop**: Create restart-safe Bot profiles with explicit pinned models and receipts (`Settings -> Bots`), backed by server-enforced runner leases (`/api/bot-runner/*`), watch-only desktop frame viewing, frame clearing on pause/switch/stop, and exclusive expiring input takeover leases.
- **Typed Slash-Command Registry & Mission Control**: Autocomplete and Command Palette share one typed slash-command registry (`/help`, `/status`, `/stop`), alongside bounded `plan -> build -> review` workflow runs, Agent Inbox approvals, and run-linked artifacts (`/api/mission-control/*`).
- **Deep Research Citations**: Bounded research sessions (`/api/deep-research/*`) with URL canonicalization, deduplication, strict verified-citation checks, and grounded Markdown report synthesis.
- **OpenCode Zen Model Gateway**: Manage the standalone local inference gateway (`model-gateway.exe`) from **Settings -> Routing** (`/api/model-gateway/*`) with loopback auth, `$0` free-model discovery, paid-model blocking by default, and one-click Claude Code, Codex CLI, and Claude Desktop setup/undo.
- **Automations**: The **Automations** page (formerly Scheduled tasks) runs a prompt on a schedule. **Set up in chat** has the agent ask what should run and when, then create it.
- **Memory**: **Settings -> Memory** lists what the agent remembers about you and about each project. **Pin** an entry to keep it exactly as it is; the agent and the automatic tidy-up cannot rewrite or delete a pinned entry.

### Look & Dual-Mark Identity
- **Spleen v3.0 Carbon Workbench** (`spleen-carbon-dark` / `spleen-carbon-light`) pairs a 3-column Antigravity + Freebuff layout (`240px` matte `#0E0E0F` sidebar, `#121213` workspace canvas, toggleable right split pane for `Diffs`, `Files`, `Git`, `Terminal`, `Browser`, and `Swarm`) with Spleen's official **Dual-Mark Identity**: **Spleen Primary** (`spleen-primary.svg`) for application chrome and **Spleen Intelligence** (`spleen-intelligence.svg`) for AI agents, Bots, swarms, and deep research — adapting smoothly between monochrome (`#E8E8EB` / `#242428`) and spectral color when agents run.
- **10 Dedicated Spaces**: **Home** (`Alt+1`), **Conversations** (`Alt+2`), **Projects** (`Alt+3`), **Agent Studio** (`Alt+4`), **Plans & Automations** (`Alt+5`), **Computer** (`Alt+6`), **Research** (`Alt+7`), **Instructions Studio** (`Alt+8`), **Integrations** (`Alt+9`), and **Settings** (`Alt+0`), all linked through Global Search (`Ctrl+K`).
- **Seasonal effects** (on by default, **Settings -> Appearance**): snow and a snow cap on the composer in December, sparkles at New Year and Lunar New Year, hearts in February, petals in spring, leaves in autumn and embers at Halloween (hemisphere-aware). Turn them off in one setting; see `packages/ui/src/lib/seasonal/DOCUMENTATION.md` to change or remove them.

```mermaid
flowchart LR
  Sidebar["Left Sidebar (#0E0E0F)"] --> Router["10-Space Router (#121213)"]
  Sidebar --> Palette["Global Search (Ctrl+K)"]
  Router --> Chat["Conversations & Model Browser"]
  Router --> Studio["Agent Studio (/swarm) & Plans"]
  Router --> Tools["Computer, Research & Instructions"]
  TopStrip["38px Top Strip"] --> SplitPane["Right Split Pane (Diffs/Files/Git/Terminal/Browser/Swarm)"]
```

### 2. First-Class Computer Use (Semantic-First)
- **Layered Interaction Hierarchy**:
  1. Typed in-app `spleen` tools for Spleen's own workspace
  2. Browser DOM / Chrome DevTools Protocol (`browser.*`) for web apps
  3. Native Windows **UI Automation (`IUIAutomation`)** (`computer.accessibility`, `computer.uiaAct`) for inspecting and invoking real buttons, inputs, menus, and dialogs
  4. DPI-aware multi-monitor Win32 visual capture & input (`computer.observe`, `computer.act`) as fallback
- **Safety & Human Control**: Exclusive physical-desktop input lease, scoped Allow/Deny permissions, **Take Over** / **Return Control** without cancelling the agent's work, **Emergency Stop**, crash reconciliation (`UNCERTAIN_SIDE_EFFECT`), and honest `DESKTOP_LOCKED` / `SECURE_DESKTOP` reporting.
- **Computer Use Page**: Open **Computer Use** from the sidebar to capture the screen, browse the UI Automation tree, grant or deny permissions, and take over or stop desktop control.

### 3. Import & Resume External AI Sessions
Bring existing conversations from other coding CLIs directly into Spleen with automatic secret redaction (`sk-ant-...`, `sk-...`, `ghp_...`, `AIza...`), dry-run previews, tool-call preservation, and SQLite deduplication:
- `/import` — open the interactive multi-tool session importer & local auto-discovery picker
- `/import-claude` & `/resume-claude` — Claude Code JSONL (`~/.claude/projects/<project>/*.jsonl`)
- `/import-codex` & `/resume-codex` — OpenAI Codex CLI JSONL (`~/.codex/sessions/**/*.jsonl`)
- `/import-copilot` & `/resume-copilot` — GitHub Copilot CLI sessions
- `/import-gemini` & `/resume-gemini` — Google Gemini CLI sessions (`~/.gemini/tmp/<hash>/chats/*.json`)

Historical shell commands and detected goals are imported read-only and never auto-executed.

### 4. Automatic Usage-Limit Recovery & `$0` OpenCode Zen Pool
- **Zero Wasted Retries**: Provider rate limits (`429`), free-tier cooldowns, and transient outages park sessions cleanly without burning retry budgets or failing goals, resuming automatically once quota and backend readiness return.
- **Verified `$0` Zen Failover**: Discovers `$0`-cost OpenCode Zen models from your live catalog (strictly excluding paid and subscription-gated pools), silently rotates blocked turns, and restores your primary model when its cooldown clears.

### 5. Remote Access & Mobile Experience
- **Connect a Device (`Settings -> Tunnel / Remote Access`)**:
  - **Local Network (Same Wi-Fi)**: Works out of the box with zero cloud dependencies — generates a single-use, 10-minute expiring Pairing v2 QR code with an 8-character verification fingerprint for direct encrypted LAN sync.
  - **Access from Anywhere (Self-Hosted Private Relay / Tunnel)**: Supports Spleen's independent end-to-end encrypted blind-courier Private Relay (`SPLEEN_RELAY_URL`) or a Tailscale / Cloudflare Tunnel. Spleen does **not** route traffic through third-party OpenChamber relays.
  - **Shared Authoritative State**: Desktop, mobile (Android APK / Capacitor build or installable PWA), and browser operate on the exact same runtime state — monitor goals, approve actions, review diffs, or revoke any paired device in one click.
  - *Note: Your host computer (or hosted Spleen server) must remain awake and running while agents execute remotely.*

### 6. Interactive Onboarding & Contextual Tutorials
- Optional First-Run Welcome (automatically suppressed for existing users), Live-Validated Guided Setup checking real runtime/provider/workspace state, and 4 modular contextual tours (**Essentials**, **Computer Use & Browser**, **Remote Access & Phone Pairing**, **Import External AI Sessions**) — all replayable anytime from **Settings -> General**.

### 7. Built-In Browser, Discord & UnknownCheats Readers
- **Interactive Preview & Browser**: Inspect running apps beside your chat and automate isolated agent browser tabs.
- **Discord Integration**: REST/Gateway v10 workspace with guilds, forums, threads, attachments, and configurable safety modes (`read-only`, `limited-write`, `full`).
- **UnknownCheats Reader**: Built-in forum/thread/code-block reader with automatic Cloudflare/OpenWAF detection and clean manual WebView2 handoff.

---

## Supported Surfaces

| Surface | Role |
| --- | --- |
| **Windows Desktop** | Native Tauri 2 + WebView2 workspace with system tray persistence, an optional keep-awake lock, native Win32 + `IUIAutomation` Computer Use, and signed auto-updates |
| **Web / PWA** | Browser workspace with installable PWA support and background notifications |
| **VS Code** | Inline sessions beside your editor, diff review, and parallel runs |
| **Android / iOS** | Capacitor mobile companion (`com.spleen.app`) and PWA for steering agents, monitoring goals, reviewing diffs, and reattaching terminals |
| **CLI / Server** | Headless local or remote Spleen server (`spleen status`, `spleen connect-url --qr`, `spleen tunnel start`) |

---

## Quick Start

### Windows Desktop (Recommended)
Download the latest NSIS installer from [GitHub Releases](https://github.com/whft/spleen/releases/latest) (Windows 10/11, WebView2, bundled OpenCode CLI `v2.4.4`).

### Build Locally from Source
Requires **Bun 1.4.4+**, **Node.js 24.14+**, and **Rust stable**:

```bash
git clone https://github.com/whft/spleen.git
cd spleen
bun install
bun run build:web
bun run desktop:build:unsigned
```

Installers are written under `packages/desktop/src-tauri/target/release/bundle/nsis/`.

### CLI & Local Server

```bash
spleen status
spleen connect-url --qr
spleen tunnel start --provider cloudflare --mode quick --qr
spleen logs
spleen stop
```

Spleen binds to `127.0.0.1` by default. Protect remote connections with Pairing v2 QR credentials, `--ui-password`, or your self-hosted Private Relay (`SPLEEN_RELAY_URL`).

---

## Documentation

- [Session Goals](packages/docs/content/docs/session-goals.mdx)
- [Private Relay & Remote Devices](packages/docs/content/docs/private-relay.mdx)
- [Mobile Companion & Pairing](packages/docs/content/docs/mobile.mdx)
- [Agent Control Tool](packages/docs/content/docs/agent-control-tool.mdx)
- [Windows Development](docs/operations/WINDOWS-DEV.md)
- [Security](packages/docs/content/docs/security.mdx)

---

## Acknowledgments & Upstream Attribution

- [OpenCode](https://opencode.ai) — the open-source AI agent engine and SDK Spleen builds on
- [OpenChamber](https://github.com/openchamber/openchamber) — the MIT-licensed workspace foundation Spleen originally forked from
- [Pierre](https://pierrejs-docs.vercel.app/) — diff viewer and syntax highlighting
- [T3 Code](https://github.com/pingdotgg/t3code) & [Ghostty](https://github.com/ghostty-org/ghostty) — browser terminal adapter (`libghostty-vt`)

Spleen is an independent open-source project and is not affiliated with OpenCode or OpenChamber.

## License

MIT
