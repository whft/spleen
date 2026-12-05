# Spleen overhaul roadmap

Baseline: `29845f17b3ae8ebcb0aaff21da2bc01617059f96`, package version 1.9.1. The public repository is the source for this workstream. The Windows checkout and its uncommitted changes are outside this baseline. Work lands on feature branches and remains unmerged pending maintainer review.

## Baseline evidence

- [CI for the baseline](https://github.com/whft/spleen/actions/runs/47380129495) passed frozen dependency install, brand check, web and UI types, recovery and desktop contracts, and logo tests on Linux. Windows CI staged the web assets, sidecar and pinned CLI, then ran `cargo check`.
- On the Linux cloud checkout, Bun 1.4.4 installed the frozen lockfile and the session-recovery suite passed all 40 tests. Separate targeted runtime, pairing, import, integration and desktop-contract runs passed. `node scripts/docs/validate-docs.mjs` passed with 732 pages and 61 sidebar links.
- `bun run build:web` was killed during Vite transformation on the cloud baseline (exit 137). The exact-HEAD Windows CI run passed its checks. No clean Windows installation, physical iPhone pairing, full test run or live provider recovery is verified here.
- The source already has a Tauri host, web sidecar, OpenCode integration, an execution coordinator, session recovery, scheduled tasks, goals, teams, agent memory, external session import, a relay, and Capacitor shells. Preserve these contracts while replacing individual implementations.
- The external-session Resume handler currently imports the transcript, bypasses duplicate protection and returns a suggested command. It does not reopen the provider session. Keep import and native reopen separate.
- `docs/roadmap/PROGRESS.md` records earlier Windows work. Those receipts describe earlier revisions and are not acceptance evidence for this branch.

## Delivery queue

| Phase | Existing code or dependency | Acceptance evidence | State |
|---|---|---|---|
| 1. Baseline | CI, package commands, runtime documentation | Record exact HEAD, installed toolchain and results; distinguish cloud and Windows checks | In progress |
| 2. Recovery | Execution coordinator, session recovery, provider quota and failover modules | Reproduce one failure before changing code; prove bounded, isolated, non-duplicating resume after restart, retry and cancellation. Expand coverage to invalid auth, disconnected transport and unaffected processes | First fix in progress |
| 3. Provider boundary | Managed OpenCode, routes, provider catalog and CLI import | Publish a capability matrix; prove OpenCode parity and a second legitimate runtime or provider with streaming, cancellation and honest unsupported states. Gate live tests on authorized credentials and usage | Queued |
| 4. Design system and identity | Themes, shared UI, brand asset generator | Verify responsive light and dark core flows with keyboard navigation; capture real app screenshots; test an original vector mark at taskbar size and generate signed-off platform variants | Queued |
| 5. Core redesign | Chat, workspace, settings, panels and native chrome | Verify composer, navigation, settings, notifications and failure states before replacing secondary panels; measure startup and long-chat performance | Queued |
| 6. Commands and autonomous execution | Goals, scheduled tasks, workflows and execution coordinator | Route commands to runtime capabilities with validation. Prove scheduling, stop, restart, recovery, isolated side questions and evidence-backed completion | Queued |
| 7. Swarms and persistent agents | Teams, agent platform, memory and Isolated Spaces | Prove dependencies, worktree isolation and cancellation. For the built-in Spleen Assistant, persist one profile and conversation bound to a user-selected Space, test restart and pause, and block execution when that Space is unavailable | Isolated assignment slice in progress |
| 8. Research, plugins and personalization | Browser, skills catalog, extension SDK, agent memory | Verify citations against retrieved evidence, permission boundaries, inspectable writing profiles, project isolation, retention and export | Queued |
| 9. Integrations | Discord and UnknownCheats modules | Verify supported OAuth/bot scope and a permitted forum reader or browser handoff. Treat retrieved posts and attachments as untrusted; do not automate offensive workflows | Queued |
| 10. Mobile and remote | Relay, pairing UI and Capacitor shells | Test QR, fallback pairing, revocation and reconnect on a clean Windows profile and physical iPhone on Wi-Fi and cellular. Report sleeping host and missing relay states | Settings QR fix in progress |
| 11. Execution targets and operator tools | Windows host, browser, Computer Use, external import, control APIs | Verify local and remote ownership, one active desktop controller, precise stop, safe transcript import and true native resume. Inventory Mission Control, inbox and artifact coverage | Queued |
| 12. Release gate | CI, packager, docs and test harness | Run full tests and secret redaction/privacy checks; verify Windows installer, update and migration; capture real screenshots and document unresolved issues | Queued |

## Reproduced defects

- Automatic free Zen failover accepts cache prices as free if it reads the wrong cost fields. The pinned OpenCode catalog uses nested cache prices on every tier. The first fix verifies all four prices before automatic selection.
- A rejected engine switch leaves a falsely active failover record. Write the transition only after a successful settlement and test expiry and duplicate settlement. Primary-model restoration is a separate slice: its current helper has no production caller and deletes its record before a successful restore is known.
- Settings produces a pairing URI the current mobile parser rejects. The v2 payload from the existing Remote Instances flow decodes with connection candidates. Use the shared codec and enforce Wi-Fi-only scope at credential creation. A physical iPhone test is still needed.

## Spleen Assistant

Keep identity, memory, schedules and approvals in Spleen. Use an explicitly configured provider to run the assistant and an explicitly selected Isolated Space for its work. A Space is a local or authorized remote runner with its own workspace. It must never silently switch to the operator's desktop. Show where the assistant runs and whether that host can work while the desktop is offline. Add graphical and hosted execution only when an isolated runner with those capabilities is available.

Treat Grok as an optional backend, not the assistant itself. [Grok Build](https://docs.grok.com/build/overview) documents an official Agent Client Protocol connection; prove account access and session behavior before listing support. Do not depend on paid API access or reuse consumer login tokens.

## Handoff requirements

For each change, record its branch and commit, affected runtime, red/green reproduction, exact verification commands, independent review, and what could not be tested. Keep paid services, deployments, merges and releases out of the automation path. Before adding integrations, distinguish model providers, gateways, harnesses, execution environments and imported histories.
