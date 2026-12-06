# Swarm Workspace Coordinator (`packages/web/server/lib/swarm-workspace/`)

## Ownership

Owns dynamic swarm coordination state: worker registration, isolated worktree
slot conflict checks, shared message board, task dependency graph (DAG), verifier
failure handling, emergency stop transitions, and the authenticated
`/api/swarm-workspace/*` routes registered by `agent-platform/bootstrap.js`.

## Invariants

- Two active workers cannot share the same normalized worktree path. Registering
  a conflicting path is refused before any work starts.
- Task dependency graphs must remain acyclic. Adding a task that introduces a
  cycle is rejected without mutating existing tasks.
- A task is eligible (`ready`) only when every task in `dependsOn` is `complete`
  and the swarm is not stopped.
- Failing verification transitions the task to `blocked`, sets its assigned
  worker's bee state to `blocked`, and posts a structured failure notice to the
  shared board.
- Stopping the swarm immediately transitions all non-complete workers to `idle`
  and blocks new task claims until resumed.

## Decisions

### Why bee states are explicit enum values on workers

The swarm UI renders original state-driven pixel bee sprites (`researching`,
`coding`, `testing`, `reviewing`, `messaging`, `blocked`, `idle`, `complete`).
Keeping the state vocabulary authoritative on the coordinator avoids UI-side
heuristics and ensures board events and sprites stay synchronized.
