# Mission Control Bounded Workflows (`packages/web/server/lib/mission-control/`)

## Ownership

Owns durable, bounded autonomous workflow runs (`plan -> build -> review`),
run-linked artifacts, the Agent Inbox for operator approvals and alerts, and the
authenticated `/api/mission-control/*` routes registered by
`agent-platform/bootstrap.js`.

## Invariants

- Every workflow run carries an explicit step budget (`maxSteps`, clamped to
  `1..50`). Exceeding the budget halts progression and emits an Agent Inbox item
  rather than looping indefinitely.
- Stages advance strictly in declared order (`plan`, `build`, `review`) and
  cannot advance while a run is `awaiting_approval`, `stopped`, or `complete`.
- Every artifact is immutably linked to its `runId` and `stage` so Mission
  Control can inspect outputs per run without scanning unrelated sessions.
- Stopping a run immediately transitions it to `stopped` and resolves any open
  approval items for that run as `cancelled`.
- Status, inbox, and artifact reads are non-blocking and never mutate run state.

## Decisions

### Why approval pauses live in the workflow engine rather than the composer queue

Composer turns can be interrupted or restarted independently. Holding approval
state on the run record ensures `/status` and Mission Control agree on why a run
is waiting and prevents a second stage from executing before approval is granted.
