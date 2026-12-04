# Changelog

<!-- Legacy copy for app versions up to 1.22.1, which fetch this file for their update notes. Generated from changelog/*.md while it exists; delete it after 2026-09-19 and nothing will recreate it. -->

## [1.9.1] - 2026-12-04

The agent can no longer switch off its own safety settings, and the Computer Use switch now covers every way in.

### Fixes

- **Agent settings:** The agent can no longer change the Computer Use, Secret and Terminal tool switches, the permission approval modes or workflow auto-approve through the settings action. Change them yourself in Settings
- **Computer use switch:** The desktop-reading and desktop-driving routes now refuse requests while Computer Use is off, not only the agent's tool calls
- **Snow:** With reduced motion on, typing no longer leaves frozen specks above the composer or erases the ridge
- **Computer use overlay:** Esc no longer stops the agent, because it only worked while Spleen had focus. Use the Stop button

## [1.9.0] - 2026-12-04

Computer use is now a setting with a live overlay instead of a sidebar page, the seasonal snow falls onto your composer, and dialogs sit on a frosted backdrop.

### New

- **Computer use switch:** Turn computer use on under Spleen Tools in Settings › Sessions. It is off by default, and the agent is refused until you do. Settings › Computer use holds the permissions and status
- **Computer use overlay:** While the agent is controlling your computer, a pill at the bottom of the window says so and has a Stop button
- **Snow on the composer:** In winter, snow falls onto the top edge of the composer and piles into a ridge. Typing shakes some off and sending clears most of it. Hover above the composer for a "Hide snow" button, or right-click the ridge to hide Seasonal Touches

### Improvements

- **Dialogs:** The backdrop behind dialogs is a light frosted blur instead of a dark sheet in the default look
- **Issues and PRs:** The empty page now has an icon and an "Add project" button

### Misc

- **Computer use sidebar page:** Removed. It lives in Settings now

## [1.8.1] - 2026-12-04

Spleen now lets go of the agent engine's per-folder workspaces once a chat has been quiet for a while, so memory no longer grows with every chat you open.

### Fixes

- **Memory growth:** Each folder you opened a chat in kept its own copy of every MCP server (Playwright, search tools and so on) running until you quit Spleen. Folders with no activity and no running session for 10 minutes are now released, and they start again the next time you open them

## [1.8.0] - 2026-12-04

A new default look built like a game overlay menu, seasonal touches, a Swarm team preset, a Memory page with pinning, and Automations you can set up from a chat. Autonomy Lab and Research Lab are gone.

### New

- **New default look:** Flat panels, small uppercase captions and icon rows with a neutral selected pill, set in Noto Sans. Settings opens as two floating panels: a nav panel with the Spleen brand and the page beside it. The old look stays available as "Spleen Classic" in Appearance
- **Seasonal touches:** Snow and a snow cap on the composer in winter, plus effects for New Year, Valentine's, spring, autumn and Halloween. Effects follow the date and your hemisphere and stop under reduced motion. Turn them off in Settings › Appearance
- **Swarm:** A new default team preset with a Lead, Researcher, Engineer and Verifier. AI Teams now has its own page in the sidebar
- **Memory page:** Settings › Memory lists what the agent remembers about you and about each project. Pin an entry to keep it exactly as it is; the agent and memory clean-ups leave pinned entries alone
- **Automations:** Scheduled tasks are now called Automations and have their own sidebar page. "Set up in chat" lets the agent create an automation for you

### Improvements

- **Computer Use:** Moved out of the old lab into its own page
- **Dropdowns:** Option rows show a check mark on the selected option

### Misc

- **Autonomy Lab and Research Lab:** Removed along with their server modules

## [1.1.0] - 2026-11-22

Major desktop polish and capability release adding full Desktop SSH tunneling, working multi-device LAN access, expanded 3D Obsidian spatial visuals, draggable sidebar chats, custom project agent orchestration inside AI Teams, proper UnknownCheats login & search, and refined Discord/UC iconography.

### New

- **3D Obsidian Space:** Full-bleed architectural 3D spatial backdrop (`SpleenSpatialStage3D`) behind the Welcome workspace, counter-tilted telemetry rings on the 3D Spleen monolith, and an interactive 3D Agent Constellation (`TeamConstellation3D`) inside AI Teams
- **AI Teams & Project Agents:** Workspace picker, customizable per-member role/agent/model roster, structured Lead Manager kickoff orchestration, inline member spawner, and an in-panel Project Agents manager (`.opencode/agents/*.md`) with one-click Recruit to Team
- **Sidebar Drag-to-Project:** Drag any non-archived chat row from Chats or Projects onto any project header to move the session tree cleanly
- **Desktop SSH Instances:** Full Rust OpenSSH backend implementing `~/.ssh/config` host import, managed/external remote Spleen tunneling, extra port forwards (`-L`/`-R`/`-D`), live status events, and streaming tunnel logs
- **Expanded AI Tool Access:** Full `agent.*`, `team.*`, `discord.*`, and `uc.*` control actions wired into `spleen_control` so Spleen AI can read/search/react/create threads in Discord, browse/bookmark UnknownCheats, and create/orchestrate project agents and teams

### Improvements

- **Icons:** Added verified official Discord Clyde SVG, bespoke beveled UnknownCheats (`UC`) emblem, and AI Teams orchestrator graph icon to the icon sprite
- **UnknownCheats Reader:** Added direct account login, interactive browser verification login with automatic cookie & WebView2 `User-Agent` synchronization, Recent Posts tab, and thread prefix badges
- **Multi-Device LAN Access:** Desktop host now honors saved `desktopLanAccessEnabled` and `desktopUiPassword` settings, binding `0.0.0.0` on stable preferred port `3721` with fallback LAN IP detection

### Fixes

- **Discord Reader:** Fixed vertically squished server icons in the guild rail, added active/hover Discord rail indicators, collapsible channel categories, toggleable channel drawer with profile footer, and inline DM creation
- **UnknownCheats Search:** Fixed `/api/unknowncheats/search` query parameter mismatch (`q` vs `query`) and Cloudflare `User-Agent` mismatch on synced cookies

## [1.0.0] - 2026-11-20

Initial stable Windows desktop release of Spleen featuring the Obsidian dark monochrome design system, sculptural 3D monolith identity, live session-recovery & limit failover, AI Teams DAG orchestrator, full in-app AI control, Discord reader/client, and UnknownCheats reader.

### New

- **Design:** Complete Obsidian dark monochrome UI overhaul with self-hosted Geist & Geist Mono typography, precision 3-blade brand mark, and lazy-loaded Three.js 3D monolith on Welcome and About screens
- **AI Teams:** Multi-agent DAG orchestrator with planner/coder/reviewer/tester presets and live execution panel
- **AI Control:** Full in-app `spleen-control` skill allowing Spleen AI to inspect and control settings, UI surfaces, session recovery, AI Teams, Discord, and UnknownCheats
- **Discord:** Integrated Discord reader and live Gateway client with guild/channel browser, thread viewer, search, and one-click Send to Spleen AI
- **UnknownCheats:** Integrated UnknownCheats forum and code-block reader with Tauri verification window bridge, bookmarks, search, and Send to Spleen AI
- **Recovery:** Automatic usage-limit failover, stall watchdog, exponential backoff auto-continue, and in-chat recovery status banner

### Improvements

- **Desktop:** Signed Windows NSIS installer and GitHub Releases updater integration for `whft/spleen`
- **Browser:** Native window popout support in the embedded browser panel

### Fixes

- **Status:** Cleaned up work-status usage copy and removed legacy red/blue surface accents
