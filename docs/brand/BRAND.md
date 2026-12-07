# Spleen brand identity

Spleen uses an official dual-mark visual identity. Every vector lives in `docs/brand/source`; its UI icon set is in `docs/brand/ui-icons`; its authored palette is in `docs/brand/tokens.json`. The app never redraws either mark by hand.

## Dual-Mark System

Both marks share a `128x128` coordinate system (`viewBox="0 0 128 128"`), preserve exact source geometry across every generated target, and ship in spectral and theme-adaptive monochrome variants:

| Mark | Component | Source SVGs | Role |
|---|---|---|---|
| **Spleen Primary** | `SpleenLogo` (`[data-brand-mark="primary"]`) | `spleen-primary.svg`, `spleen-primary-mono-dark.svg`, `spleen-primary-mono-light.svg` | Official application identity: app icons, installers, favicons, splash, sidebar brand, empty state |
| **Spleen Intelligence** | `SpleenIntelligenceLogo` (`[data-brand-mark="intelligence"]`) | `spleen-intelligence.svg`, `spleen-intelligence-mono-dark.svg`, `spleen-intelligence-mono-light.svg` | Spleen AI, Bots, autonomous agents, swarms, research, and intelligence features |

### Spectral & Monochrome Variants

- **Spectral primary gradients**:
  - Spleen Primary: `#45C8AE -> #59A5F5 -> #8585F5 -> #D49AE5` and `#F2AB9D -> #D28BE1 -> #758EF5 -> #48B7E8`
  - Spleen Intelligence: `spectrum` linear gradient (`#3CD1B5 -> #5CA3F9 -> #997FEF -> #E3A7C9`) with `warm` (`#F5A48E`) and `mint` (`#45D8BC`) radial glows
- **Theme-adaptive monochrome variants**:
  - Dark UI monochrome: `#E8E8EB`
  - Light UI monochrome: `#242428`
- **Active AI transitions**:
  - Monochrome marks (`data-brand-mode="monochrome"`) smoothly transition (`280ms cubic-bezier(0.22, 1, 0.36, 1)`) to spectral colors (`data-brand-mode="spectral"`) when AI agents become active, think, generate, or execute tasks.
  - Startup and completion animations use finite, non-looping CSS keyframes (`spleen-brand-startup`, `spleen-brand-complete`) honoring `prefers-reduced-motion`.

## Color Tokens

| Token | Value | Theme role |
|---|---|---|
| Sidebar / Recess | `#0E0E0F` | Matte charcoal left sidebar |
| Studio Canvas | `#121213` | Center conversation & space canvas |
| Raised Card / Composer | `#17171A` | Floating composer & elevated panes |
| Selection / Active Pill | `#242428` | Selected rows and active pills |
| Border | `#27272C` | `interactive.border` (1px hairline) |
| Primary text | `#ECECEF` | Dark foreground |
| Secondary text | `#9898A0` | `surface.mutedForeground` |
| Primary Accent | `#58A6FF` | Electric Blue focus, links, active actions (`#2F81F7` primary CTA fill) |
| Success | `#3FB950` | `status.success` |
| Warning | `#E3B341` | `status.warning` |
| Danger | `#F85149` | `status.error` |

`spleen-carbon-light` uses `#F8FAFC` for the canvas, `#EEF2F6` for the sidebar, `#0F172A` for text, and `#0369A1` for primary links and actions. Both built-in themes contain zero legacy purple UI highlights.

## Asset Rules

- Exact SVG path geometry from `docs/brand/source/*.svg` is preserved verbatim across all generated ICO, PNG, favicon, installer, tray, PWA, VS Code, and mobile assets.
- Tray and monochrome navigation icons use the monochrome glyph (`#E8E8EB` on dark, `#242428` on light), never the rounded app tile.
- Generic UI icons stay on the `<Icon name="..." />` sprite component (`docs/brand/ui-icons`).
- Every generated file comes from `bun run brand:generate`; `bun run brand:generate --check` fails if any generated text output drifts.
