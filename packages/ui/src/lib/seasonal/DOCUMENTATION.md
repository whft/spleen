# Seasonal effects

Date-driven decoration, on by default and removable. `activeSeasonalEvent(date, timeZone?)` in `events.ts` returns the event for a local date, or `null`.

| Event | Window | Effect |
|---|---|---|
| winterHolidays | Dec 1 – Jan 6 | snow, snow cap on the composer |
| newYear | Dec 31 – Jan 1 | gold sparkles, snow cap stays |
| lunarNewYear | Chinese days 1/1 – 1/3 | red and gold sparkles |
| valentines | Feb 10 – 14 | rising hearts |
| spring | Mar 20 – Apr 20 (south: Sep 22 – Oct 23) | petals |
| autumn | Sep 22 – Oct 23 (south: Mar 20 – Apr 20) | falling leaves |
| halloween | Oct 24 – 31 | rising embers |

The higher priority wins where windows overlap. These windows are the product's own; they differ from the easter-eggs rule that seasons start on the 1st of March, June, September and December.

## Parts

- `SeasonalLayer` (`components/ui/`): canvas particles behind the home screen. Stops when the tab is hidden, renders nothing under reduced motion.
- `ComposerSeasonEdge` (`components/chat/composer/input/`): static snow cap, shown only for events with `composerEdge: 'snowcap'`.
- Setting `seasonalEffects` (Settings > Appearance), default on. `useSeasonalEvent` returns `null` when off.

## Preview (development builds only)

`?seasonalDate=2026-12-24`, with `&seasonalZone=Australia/Sydney` for the southern hemisphere.

## Add an event

Add a row to the table in `events.ts` with a priority and a particle config, then a case in `events.test.ts`.

## Remove the feature

Delete `lib/seasonal/`, `SeasonalLayer.tsx`, `ComposerSeasonEdge.tsx`, their two mounts (`DraftWelcome.tsx`, `renderComposerForm.tsx`) and the `seasonalEffects` setting (registry, UI store, settings row, search entry, locale keys, server sanitizer), then run `bun run settings-registry:generate`.
