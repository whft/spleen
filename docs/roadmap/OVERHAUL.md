# Spleen overhaul roadmap

Baseline: `29845f17b3ae8ebcb0aaff21da2bc01617059f96`, package version 1.9.1. The public repository is the source for this workstream. The Windows checkout and its uncommitted changes are outside this baseline. Work lands on feature branches and remains unmerged pending maintainer review.

## Baseline evidence

- [CI for the baseline](https://github.com/whft/spleen/actions/runs/47380129495) passed frozen dependency install, brand check, web and UI types, recovery and desktop contracts, and logo tests on Linux. Windows CI staged the web assets, sidecar and pinned CLI, then ran `cargo check`.
- The cloud run of `node scripts/docs/validate-docs.mjs` passed with 732 pages and 61 sidebar links. CI results do not establish a clean Windows install, physical iPhone pairing, a full test run, or recovery against a live provider.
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
| 7. Swarms and persistent agents | Teams, agent platform and memory | Prove dependencies, file ownership, isolated worktrees, cancellation and review; reflect real worker events in the UI; validate persistent schedules and scoped memory | Queued |
| 8. Research, plugins and personalization | Browser, skills catalog, extension SDK, agent memory | Verify citations against retrieved evidence, permission boundaries, inspectable writing profiles, project isolation, retention and export | Queued |
| 9. Integrations | Discord and UnknownCheats modules | Verify supported OAuth/bot scope and a permitted forum reader or browser handoff. Treat retrieved posts and attachments as untrusted; do not automate offensive workflows | Queued |
| 10. Mobile and remote | Relay, pairing UI and Capacitor shells | Test QR, fallback pairing, revocation and reconnect on a clean Windows profile and physical iPhone on Wi-Fi and cellular. Report sleeping host and missing relay states | Queued |
| 11. Execution targets and operator tools | Windows host, browser, Computer Use, external import, control APIs | Verify local and remote ownership, one active desktop controller, precise stop, safe transcript import and true native resume. Inventory Mission Control, inbox and artifact coverage | Queued |
| 12. Release gate | CI, packager, docs and test harness | Run full tests and secret redaction/privacy checks; verify Windows installer, update and migration; capture real screenshots and document unresolved issues | Queued |

## Handoff requirements

For each change, record its branch and commit, affected runtime, red/green reproduction, exact verification commands, independent review, and what could not be tested. Keep paid services, deployments, merges and releases out of the automation path. Before adding integrations, distinguish model providers, gateways, harnesses, execution environments and imported histories.
