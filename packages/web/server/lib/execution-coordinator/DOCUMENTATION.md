# Execution Coordinator (`packages/web/server/lib/execution-coordinator/`)

Authoritative per-session execution coordinator, non-blocking lane scheduler, and shared `$0`-verified OpenCode Zen provider cooldown gate shared by Spleen's automated dispatchers.

## Responsibilities

1. **Per-Session Execution Ownership & Epoch Fencing (`coordinator.js`)**
   - Serializes prompt dispatch per `sessionId` so `session-recovery`, `session-goal`, `message-queue`, `teams`, and `scheduled-tasks` can never send competing continuations to the same OpenCode session simultaneously.
   - Enforces deterministic dispatch priority when a session becomes idle:
     1. Explicit user sends and `message-queue` items (`interactive` / `queue`).
     2. Interrupted-turn and usage-limit recovery (`recovery`).
     3. Active session controller (`team`, `session-goal`, `scheduled`).
   - Maintains a monotonic `epoch` per session so a turn can check `isCurrentEpoch()` before committing its result.

2. **Lane-Based Concurrency (`lanes.js`)**
   - Separates execution capacity across `interactive`, `recovery`, `team`, `subagent`, and `scheduled` lanes so long-running tasks never head-of-line block unrelated work or interactive chats.

3. **Shared Provider Gate & Free Zen Model Failover (`provider-gate.js`)**
   - Persists per-`(providerID, modelID, credentialID)` rate-limit and quota reset windows in SQLite across restarts.
   - Requires numeric zero for input, output, cache reads, and cache writes in every cost tier returned by OpenCode's model catalog. A paid or unknown price disqualifies the model from automatic free Zen failover. This does not affect a user-configured `fallbackModel`.
   - Records temporary automatic free-model failovers only after successful settlement of the current ticket. The primary-model restoration helper is not yet called in production.

## Decisions

### Why free failover requires all four prices in every tier

OpenCode's `model.list` returns nested `cache.read` and `cache.write` prices. A zero token price alone does not prove the model is free, and an absent or malformed price cannot authorize a switch.
