# Model Gateway Runtime

## Ownership

`packages/web/server/lib/model-gateway/` manages the lifecycle of the standalone
OpenCode Zen inference gateway (`model-gateway.exe` or Bun CLI entrypoint) from
Spleen and exposes authenticated `/api/model-gateway/*` routes for the Settings >
Gateway page.

The standalone gateway binary owns all inference translation, model discovery,
paid-model blocking, cooldown state, and client config backup/undo. Spleen never
duplicates gateway inference logic and never exposes or logs the gateway's bearer
token to UI clients.

## Invariants

- Every `/api/model-gateway/*` route checks `requireAuthorized` before touching
  the managed process or proxying any control call.
- The gateway bearer token is read on demand from the gateway's own `config.json`
  and stays strictly server-side; HTTP responses to the UI never include it.
- Stopping Spleen or calling `stop()` terminates only the child process started by
  this runtime instance, never an unrelated process by name.
- Failed starts clean up the child handle and surface a clear status error without
  crashing the Spleen server.

## Decisions

### Why Spleen proxies control calls instead of exposing the gateway token to the browser

The standalone gateway authenticates all control endpoints with a local bearer
token. Keeping that token inside Spleen's server process avoids leaking local
credentials into browser storage or client-side network traces while letting
Spleen reuse its own authenticated session boundary.
