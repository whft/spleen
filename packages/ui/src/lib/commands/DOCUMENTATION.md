# Command registry

The slash commands Spleen runs itself, as typed entries that the composer's `/` list, the command palette, `/help` and submit routing all read.

## Ownership

`registry.ts` owns the entries and `commandAvailability`: for each command a stable `id`, its slash `name`, `aliases`, its `kind`, its argument shape, the conditions it `requires`, whether it runs `immediate`ly or as a `turn`, how it is cancelled, and where its `evidence` shows. `present.ts` turns an entry into the words the lists show. `runtimeCommands.ts` holds the handlers of `/status` and `/stop` and the dispatcher for a typed `/help`, `/status` or `/stop`.

Not here:

- OpenCode's own templates (`/init`, `/review`, and any command from `opencode.json` or a plugin) come from `useCommandsStore`. They stay a separate group, because OpenCode runs them through `session.command`.
- Extension commands come from `lib/guests`. `reservedComposerCommandNames` makes every registry name unavailable to them.
- The prompt text of the magic prompt commands stays in `components/chat/composer/submit/slashCommands.ts`, which also plans which typed line is a local command.
- Each action's handler stays where it was (`runComposerActionCommand.ts` for `/undo`, `/fork` and the import dialogs).

## Invariants

- `kind` says what the command does. Only `runtime-control` acts on a turn that is running (today `/stop`), `runtime-read` reports on it, and `prompt` only writes a prompt and sends it. A command that injects prompt text is never `runtime-control`.
- A name or alias belongs to one command; `indexCommands` throws at load otherwise. The id does not change when the name does, and an old name stays in `aliases`.
- A command that cannot run now stays in the lists, below the ones that can, with the reason in place of its description. Picking it shows the reason and does nothing else.
- `/help`, `/status` and `/stop` are `immediate`. They skip the model check, the send gate, the dismissal of waiting permissions and forms, and the queue, so none of them waits behind the turn it reports on or stops.
- `/status` only reads. `/stop` sends no interrupt to a session known to be idle, so a stale click cannot cancel the next turn.
- `abortCurrentOperation` resolves `true` only when the server reports it interrupted a turn. `/stop` says "Stopped" on `true` and says nothing was interrupted otherwise.

## Decisions

### Why the plan kind is `runtime`, not `action`

`action` commands run in `runComposerActionCommand`, after the send path's auth, model and space checks, and only when a session exists. `/stop` has to answer while the turn it stops is running, and `/status` has to answer with no model picked, so the runtime commands run before those checks. They also answer in a new draft, with the reason it cannot run, so a typed `/stop` is never sent as a message.

### Why a command that cannot run stays in the list

The earlier lists hid a command whenever its condition failed, so `/undo` was missing from a new draft with no hint why. A greyed row with "Open a chat first" costs one line and answers the question.

### Why the palette reads the turn state at render and the composer takes it as a prop

The palette is mounted for the whole app, so a hook on the session's activity would run for every user with no project open, where the directory store has no directory and throws. It reads `getSessionLiveActivity` while it builds the list, on each keystroke. The composer already knows whether its Stop button is live (`canAbort`), so the list follows that and the two cannot disagree.

### Why the palette search lives in `useUIStore`

`/help` opens the palette on `/`. A module variable the palette consumed on open lost the search under React's double effect in development; the search is state next to `isCommandPaletteOpen`, cleared when the palette closes or a plain open toggles it.
