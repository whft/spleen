# Bot Studio

## Ownership

This module owns the Bot roster page, the editor, the preview tile and the sprite renderer. `lib/bots` owns the profile contract, the sprite bitmaps and the model status resolver. `stores/useBotsStore` owns the in-memory list and its writes. The settings registry (`botProfiles`, profile scope) and the server's `sanitizeSettingsUpdate` own persistence in `preferences.json`. The existing model catalog and `ModelSelector` own which models are connected.

## Invariants

- A Bot never switches models on its own. A new Bot has no model, an unreadable stored model becomes none, and a model the connected providers do not offer shows "Model unavailable" while the profile keeps its choice. The automatic router is not a pinnable model. Nothing in this module picks a replacement.
- A Bot can run only when its status is `ready`. `checking` shows until the model catalog has loaded, so an empty catalog is never read as a missing model.
- The list is written whole through `updateDesktopSettings`. A failed write puts the previous list back. `loaded` stays false until the server's list has been applied, and the registry's `ui.read` returns nothing until then, so a start-up race cannot write an empty list over saved Bots.
- Profile data stays on the instance. Nothing here sends names, instructions or models to a provider; a Bot's model and instructions reach a provider only when a task runs with it.
- `botProfiles` is in `AGENT_LOCKED_SETTINGS`. An agent cannot rewrite a Bot's instructions or model through the control API.
- The server mirrors the client limits (24 Bots, 40 character names, 4,000 character instructions) and drops a malformed entry on its own instead of the whole list.

## Decisions

### Why sprites are polygons

`index.css` sets `fill: none !important` on every `rect` and `circle` inside a button and forces `path` fills to `currentColor`. The sprite picker lives in buttons, so rect-based sprites rendered blank tiles. Polygons are outside those rules. `BotSprite.test.tsx` fails if a rect, circle or path returns.

### Why six hand-drawn bitmaps and not generated avatars

Each silhouette differs from the others by more than 20% of its cells, so a Bot is recognizable at 24px. They are original and are not bees; bees are reserved for swarm workers. In `lib/bots/sprites.ts` a cell is `.` empty, `b` body, `s` shade, `a` accent, `e` eye white or `k` pupil. Symmetric creatures list their left 8 columns and are mirrored; the newt faces right and lists all 16.

### Why the editor holds a local draft

Save is explicit, so a half-typed profile never reaches the server. The back button asks before discarding. Closing Settings with Escape while the model picker is open also closes the panel and drops the draft, because the shared picker lets the key through; this is a known limit.

### Why "What runs today" is a plain list

Only enforced behavior is listed. There are no disabled toggles for tool limits, memory or schedules; each arrives as a real control when its enforcement exists.

### How a Bot task runs

`lib/bots/startTask.ts` creates a session in the chosen project with `{ botId, botRevision }` metadata and the Bot's model, sends the task, then reads the session back from the server and builds the receipt from that read, never from the request. A receipt that differs from the Bot (revision, project, model, reasoning level) is shown with the differing fields and is not corrected. The server's `default` reasoning level and no chosen level count as equal.

The engine has no per-prompt system field in this path, so the instructions travel as a synthetic context message that names the Bot and revision. They are context for the task, not a system prompt, and the engine's own rules still apply.

A run needs a `ready` status, a saved (not dirty) profile and a project from the project list. A second start for the same Bot while one is starting is refused. A failure after the session exists reports its session id.
