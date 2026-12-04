# Computer Use (`packages/web/server/lib/computer-use/`)

## Ownership

Typed desktop control for agents and the Computer Use page: screen observation, native Windows UI Automation (`IUIAutomation`) inspection and invocation, Win32 pointer and keyboard input, clipboard access, scoped permissions, and the exclusive input lease. Persistence is `computer-use.sqlite3` (`store.js`). The routes live under `/api/computer-use/*` (`routes.js`); agents reach the same runtime through the `spleen` tool's `computer.*` actions, wired in `../agent-platform/bootstrap.js`. The UI is `packages/ui/src/components/views/computer-use/`.

## Invariants

- Only one owner holds physical desktop input at a time. **Take Over** suspends synthetic input at once without cancelling the agent's work; **Return Control** clears stale observations, so the next action needs a fresh capture.
- **Emergency Stop** revokes every lease and blocks input until control is returned.
- Consequential actions (`submit`, `delete`, `purchase`, `clipboard_write`, `file_upload`) need an explicit permission grant; a missing grant is an error, never an implicit allow.
- An action dispatched before a crash or restart is reconciled to `uncertain` (`UNCERTAIN_SIDE_EFFECT`) on startup and is never replayed.
- A locked screen or UAC secure desktop is reported as `DESKTOP_LOCKED` / `SECURE_DESKTOP`; the runtime never tries to bypass either.
- Native desktop control is available only while the Windows desktop host runs and the session is unlocked; other runtimes report the driver as unavailable.

## Decisions

### Why semantic control before coordinates

Agents prefer typed `spleen` tools for Spleen itself, DOM/CDP `browser.*` for browser tabs, UI Automation (`computer.accessibility`, `computer.uiaAct`) for native controls, and coordinate input (`computer.act`) only as a fallback. Semantic targets survive DPI, layout and window moves; coordinates do not.
