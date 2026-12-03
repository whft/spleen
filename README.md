# <picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/badges/spleen-logo-dark.svg"><img src="docs/references/badges/spleen-logo-light.svg" width="32" height="32" align="absmiddle" /></picture> Spleen

[![GitHub release](https://img.shields.io/github/v/release/whft/spleen?style=flat&labelColor=05080F&color=4F7DFF)](https://github.com/whft/spleen/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-4F7DFF?style=flat&labelColor=05080F)](LICENSE)

**Spleen is a native Tauri 2 autonomous AI workspace built on [OpenCode](https://opencode.ai) — designed for long-running agent execution, multi-agent Swarms & Teams, automatic quota recovery, and seamless remote control across Windows, Web/PWA, VS Code, and mobile.**

No Electron runtime is shipped. The Windows desktop app bundles a native Rust host, compiled sidecar server, and pinned OpenCode CLI (`v2.4.4`) in a single signed installer.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/references/desktop_dark.png"><img src="docs/references/desktop_light.png" alt="Spleen desktop workspace"></picture>

## Core Capabilities

### Autonomous Agent Harness & Swarms
- **Finite & Ongoing Objectives**: Run self-directing work in **Autonomy & Research Lab** with parallel DAG execution (`maxParallel: 1..8`), optional isolated Git worktrees, independent verification commands, and unlimited turns (`∞`) for ongoing research loops.
- **Authoritative Execution Coordinator**: Serializes prompt dispatch per session with deterministic priority (`user queue > recovery > active controller`), epoch-fenced cancellation (`session.interrupt` across parent + descendant subagents), and renewable activity-aware leases.
- **AI Teams & Swarms**: Launch preset or custom multi-agent teams (**Autonomous Swarm**, **Full-Stack**, **Research & Build**, **Bug Hunt**, **Multi-Review**) with shared `@mention` boards, role specialization, and live DAG execution graphs.
- **5-Tier MemFS & Compaction Continuity**: SQLite FTS5 memory (`working`, `episodic`, `semantic`, `procedural`, `archive`) with provenance tracking, `<spleen-recalled-context>` recall-loop protection, supersession, 2-gate consolidation, and durable pre-compaction checkpoints.

### Automatic Usage-Limit Recovery & Free OpenCode Zen Failover
- **Zero Wasted Retries**: Provider rate limits (`429`), free-tier cooldowns, and transient outages never burn retry budgets or mark objectives/goals failed — sessions park cleanly and resume once provider capacity and backend readiness return.
- **Verified `$0` Zen Model Pool**: Automatically discovers `$0`-cost OpenCode Zen models from your live catalog (excluding paid and subscription-only pools), rotates blocked turns silently, and restores your primary model once its cooldown expires.

### Full In-App AI Control
- Agents can inspect and manage authorized Spleen state through the typed, permission-aware `spleen` tool: projects, sessions, worktrees, autonomous objectives, AI Teams/Swarms, tiered MemFS, scheduled tasks, UI surfaces/themes, non-secret settings, browser automation, terminals, and connected readers.

### Built-In Browser, Discord & UnknownCheats Readers
- **Interactive Preview & Browser**: Inspect running apps or web pages beside your chat, capture DOM/visual context, and drive isolated agent browser tabs.
- **Discord Integration**: Full REST/Gateway v10 workspace with guilds, forums, threads, attachments, drag-to-AI context, and configurable safety policy modes (`read-only`, `limited-write`, `full`).
- **UnknownCheats Reader**: Built-in forum/thread/code-block reader with automatic detection of Cloudflare/OpenWAF verification gates and clean manual WebView2 handoff.

### Private Remote Access & Mobile
- **End-to-End Encrypted Private Relay**: Pair phones or secondary devices with a one-time QR code — no open ports required. Reattach to live terminals, monitor autonomous runs, approve permissions, and receive push notifications from anywhere.
- **Multi-Run, Fusion & Changes Walkthrough**: Compare up to five models side by side, fuse the strongest edits, and review diffs as an AI-guided walkthrough.

## Surfaces

| Surface | Role |
| --- | --- |
| **Windows Desktop** | Native Tauri 2 + WebView2 workspace with system tray persistence, automatic awake lock during autonomous runs, and signed auto-updates |
| **Web / PWA** | Browser workspace with installable PWA support and background notifications |
| **VS Code** | Inline sessions beside your editor, diff review, and parallel runs |
| **iOS / Android** | Mobile companion for steering agents, reviewing diffs, and reattaching terminals |
| **CLI / Server** | Headless local or remote Spleen server (`spleen status`, `spleen connect-url --qr`, `spleen tunnel start`) |

## Quick Start

### Windows Desktop (Recommended)
Download the latest signed NSIS installer from [GitHub Releases](https://github.com/whft/spleen/releases/latest). The installer targets Windows 10/11 (WebView2) and bundles the matching OpenCode CLI (`v2.4.4`).

To build locally from source (requires Bun 1.4.4+, Node.js 24.14+, and Rust stable):

```bash
bun install
bun run desktop:build:unsigned
```

Installers are written under `packages/desktop/src-tauri/target/release/bundle/nsis/`.

### CLI for Web & PWA

```bash
spleen status
spleen connect-url --qr
spleen tunnel start --provider cloudflare --mode quick --qr
spleen logs
spleen stop
```

Spleen binds to `127.0.0.1` by default. Use `--lan` only on a trusted network and protect remote access with `--ui-password` or Private Relay device pairing.

## Documentation

- [Autonomous Harness Architecture & Operations](docs/autonomous-harness.md)
- [Autonomous Harness Guide](packages/docs/content/docs/autonomous-harness.mdx)
- [Session Goals](packages/docs/content/docs/session-goals.mdx)
- [Private Relay & Remote Devices](packages/docs/content/docs/private-relay.mdx)
- [Agent Control Tool](packages/docs/content/docs/agent-control-tool.mdx)
- [Windows Development](docs/operations/WINDOWS-DEV.md)
- [Security](packages/docs/content/docs/security.mdx)

## Acknowledgments

- [OpenCode](https://opencode.ai) — the open-source agent engine and SDK Spleen builds on
- [OpenChamber](https://github.com/openchamber/openchamber) — the MIT-licensed workspace foundation Spleen originally forked from
- [Pierre](https://pierrejs-docs.vercel.app/) — diff viewer and syntax highlighting
- [T3 Code](https://github.com/pingdotgg/t3code) & [Ghostty](https://github.com/ghostty-org/ghostty) — browser terminal adapter (`libghostty-vt`)

Spleen is an independent project and is not affiliated with the OpenCode team.

## License

MIT
