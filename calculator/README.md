# Calculator

A calculator for every screen: keypad, scientific panel, copy
result, durable history, tip calculator, and unit converter,
laid out for the Muse Charm, phone, tablet, desktop, Samsung
DeX, and a home-screen widget from one Space.

> **Template note:** This is a scrubbed open-source template. It
> ships with an empty history and needs no sample data: the
> calculator is fully usable the moment it runs, and history
> entries appear as you calculate.

## What it does

- **One page on the Charm.** On the Charm target the whole
  calculator fits a single fixed 480 by 480 stage, scaled to
  the viewport: display with a length-tiered formula font,
  the full keypad (digits, decimal, + − × ÷, equals, clear,
  backspace, percent, sign change, parentheses, square root,
  factorial), and a bottom drawer that peeks 34px and opens to
  the tools. No scrolling, nothing under the camera keep-clear
  zone. The Charm geometry in `client/src/App.tsx` is the
  fleet's reference for dense tool layouts.
- **Scientific panel.** On wider layouts a scientific panel
  joins the keypad: trig in degrees or radians, logs, powers,
  roots, and constants, with caret-based expression editing.
  Expressions evaluate with correct precedence; a
  divide-by-zero or malformed expression shows an Error state
  and is never saved.
- **Durable history.** Every completed calculation is saved
  through `addHistory` and kept server-side (most recent 50).
  The History view lists entries newest first (expression at
  24px, result at 28px), tapping an entry recalls its result
  into the display, and Clear empties the history through
  `clearHistory`. History survives reloads and is shared by
  every layout of the Space.
- **Tip calculator.** The bottom drawer's Tools section opens
  Tips: enter the price on the built-in numpad, set the tip
  percent with the stepper (0 to 100, 18 preselected; wider
  layouts offer 15, 18, 20, and 25 percent chips), set the
  split with its stepper (1 to 20 people), and read the live
  Tip amount, Total, and Each amounts from the summary shelf,
  rounded to cents.
- **Unit converter.** The drawer's second tool converts
  between units by category (length, weight, temperature,
  volume, and more): pick a category row, pick from and to
  units, enter the value on the numpad, and read the converted
  result. Swapping units is one tap.
- **Copy result.** A copy control puts the current result on
  the clipboard on layouts that support it.
- **Widget view** (`client/src/Widget.tsx`) shows the latest
  result and recent history at a glance.

One Space serves every screen. `client/src/breakpoints.ts`
defines the classes (Charm, Compact, Medium, Expanded, Large,
Extra-large); the Charm layout is selected only by the host
target (`#hatch_target=charm`), never by width or viewport
shape, so a square phone window never gets the Charm layout by
accident. DeX density compensation is handled in the same
module.

## Layout

```
client/
  index.html        Entry page
  build.mjs         Client bundle build (via @hatch/space-sdk)
  tsconfig.json
  src/
    App.tsx         Calculator, keypad, drawer, history,
                    tips, converter, and numpad screens
    Widget.tsx      Latest-result widget view
    api.ts          Typed RPC client (types flow from the server actions)
    breakpoints.ts  Breakpoint classes and DeX compensation
    main.tsx, spaceTarget.ts, theme.css, globals.d.ts
    widget-kit/     Shared widget frame, layouts, and primitives
server/
  tsconfig.json
  src/
    actions.ts      History actions (see below)
    schema.ts       Drizzle schema (calculations)
drizzle/            SQL migrations (0002 replaces the scaffold
                    entries tables with `calculations`)
space.json          Space metadata (name, slug, runtime, targets)
package.json, tsconfig.base.json, bunfig.toml, icon.webp
```

## Data model

One table, `calculations` (`server/src/schema.ts`), one row
per saved calculation:

| Column       | Type    | Meaning                                  |
| ------------ | ------- | ---------------------------------------- |
| `id`         | integer | Primary key, autoincrement               |
| `expression` | text    | The expression as entered (max 120 chars via the action) |
| `result`     | text    | The result as displayed (max 60 chars)   |
| `created_at` | integer | Creation instant, epoch ms (`timestamp_ms` mode) |

The table is a ring buffer in effect: `addHistory` prunes
anything older than the most recent 50 rows after each insert.
Tip and converter state is session-only and never stored.

## Server actions

All actions are defined in `server/src/actions.ts` with
`defineAction` from `@hatch/space-sdk`, validated with Zod,
and typed end to end: the client's `api.ts` imports the action
types only, so request/response shapes never drift. The
calculator itself is pure client math; the server exists so
history is durable and shared across devices.

- **`listHistory({ limit? })` → `{ items }`**: the saved
  history, newest first. `limit` defaults to 50 and is capped
  at 50. Each item carries `id`, `expression`, `result`, and
  `created_at`.
- **`addHistory({ expression, result })` → `{ id }`**: saves
  one completed calculation, then prunes to the most recent
  50. The client calls it only for successful evaluations;
  the Error state is never saved.
- **`clearHistory({})` → `{ deleted }`**: deletes every saved
  calculation and reports how many were removed.

Every mutating action calls `ctx.invalidateQueries()` so open
clients refresh their history.

## Sample data

None, by design. History starts empty; to see the History view
populated, run a few calculations, or insert rows through
`addHistory`.

## How to adapt it

- **Rename the space:** update `name`/`slug` in `space.json`,
  the `<title>` in `client/index.html`, and `name` in
  `package.json`.
- **History depth:** `MAX_HISTORY` at the top of
  `server/src/actions.ts` is the single knob (the action
  schema caps `limit` at the same 50; keep them in sync).
- **Tip defaults:** the preselected percent (18) and the
  wider-layout chips (15, 18, 20, 25) live in
  `client/src/App.tsx` beside the tip state.
- **Converter units:** categories and conversion factors live
  in the converter section of `client/src/App.tsx`
  (`convertValue` and the unit tables above it).
- **Charm geometry:** the fixed-stage layout constants are at
  the top of `client/src/App.tsx` and are measured, not
  decorative: keypad top 150px, drawer peek 34px, main key
  height derived as (480 − 34 − 150 − 5×8) / 5 = 51.2px. If
  you retune them, keep the stage filled exactly and re-check
  the camera keep-clear zone (x 176 to 304, y 0 to 64).

## Notes

- Runtime: TypeScript space (`space.json`, `platformVersion`
  33), React 19 client, Bun build, Drizzle ORM over SQLite.
  The `@hatch/space-sdk` dependency in `package.json` points
  at a local SDK tarball path; point it at your own build of
  the SDK when building outside the Muse environment.
- This template is a source-level port of the working app,
  not a build-tested artifact: it was not compiled or run as
  part of the sync.
- No credentials, tokens, or environment values are used or
  included.
