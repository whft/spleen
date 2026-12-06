# Bot runner registry (`packages/web/server/lib/bot-runner/`)

## Ownership

This module owns which runners a Bot may use and who holds one right now: runner registration, runner heartbeats, project allow-lists, the exclusive lease, and the emergency stop. Persistence is `bot-runner.sqlite3` in the data directory (`store.js`). The routes live under `/api/bot-runner/*` (`routes.js`) and are mounted from `../agent-platform/bootstrap.js`. It does not own a display, a viewer, takeover, or the work itself. A runner process, when one exists, does the work and reports in; this module only decides whether it may.

## Invariants

- A runner is available only while its last heartbeat is under 30 seconds old. A runner that never reported in is offline. There is no fallback: a refused lease never moves the Bot onto this desktop.
- A runner belongs to one Bot (`ownerBotId`). Another Bot cannot lease it.
- A lease is for one project folder. The folder must equal or sit inside one of the runner's allowed projects, compared as whole folders after normalizing slash style and drive-letter case. `C:\Work\App2` is not inside `C:\Work\App`. Relative paths, `..` or `.` segments, UNC paths, drive roots, `:` and trailing dots are refused, not resolved.
- One active lease per runner. An expired lease frees the runner and cannot be renewed; the next start goes through every check again.
- Renew, release and verify need both the lease secret and the session id the lease was granted to. A refusal leaves the lease untouched.
- `verifyLease` is the check every later action must pass: lease held, not expired, runner online, and the action's project inside the leased project and still allowed. An action in a different project is refused even when the runner allows both.
- Narrowing a runner's projects revokes a lease that no longer fits. Removing a runner drops its lease and its token.
- **Emergency stop** revokes every lease and refuses new ones until **resume**. The stop is stored, so a restart keeps it, and an unreadable stop record counts as stopped.
- The runner token is returned once at registration and only its SHA-256 hash is stored. Lease secrets are returned once at acquisition. Status never lists either.
- Runner management and leases are operator routes behind `requireAuthorized`. The heartbeat route takes only the runner token. No `spleen` tool action reaches this module, so an agent cannot register a runner, widen its projects, or take a lease for itself.

## Decisions

### Why the owner is a Bot id

The roadmap binds one Bot profile to a user-selected runner. Owning a runner by `botId` makes that binding a server check and lets a second Bot be refused. A runner shared between Bots is a later decision.

### Why path checks are lexical

The server cannot see the runner's disk. Checks here stop a request from naming the wrong folder; the runner must still resolve symlinks and junctions against the leased folder before acting. 8.3 short names are not resolved either.

### Why `independentOfDesktop` is a declared flag

The UI has to say whether a runner can work while this desktop is off. Only the person registering it knows, so it is recorded at registration and shown as declared, not measured.

### Why the heartbeat has its own token

A remote runner should not hold UI credentials. The token proves a heartbeat comes from the registered runner, so availability cannot be set by anyone who can only reach the route.

## Desktop Viewer & Takeover (`desktop-viewer.js`)

- Watch-only frames are accepted and served only when `verifyLease` succeeds for the matching `runnerId`, `sessionId`, `leaseSecret`, and `projectPath`. Cross-project reads are refused.
- Pausing, switching projects, or triggering emergency stop immediately clears cached frames and revokes active takeovers.
- Input takeover is strictly exclusive (one operator per runner) with a bounded expiring TTL (`maxTakeoverMs = 5m`). `dispatchInput` requires both a valid runner lease and an unexpired matching takeover token.
