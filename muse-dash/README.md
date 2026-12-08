# Muse Dash (Charm App) — Template

A glance dashboard for the Muse Charm: a small, native-scale view of what
your Muse agent is doing for you right now.

> **All sample data in this template is fictional.** The user "Alex Rivera",
> every work item, agenda entry, and module is invented for demonstration.
> No real person's data is included.

## What it does

The first screen fits without scrolling and answers one question: *how much
needs me?*

- A large **needs-you count**, the date, and the last-updated time
- The **top 2 needs-you items**, with a **Review** pill that opens the full
  needs-you list
- **Status counts** for the four item statuses: Needs you, Working,
  Watching, Waiting
- **Today's agenda** and upcoming entries
- **Basics**: a few short at-a-glance lines (weather, commute, reminders)
- **For you modules**: small insight / metric / score cards
- **Topical groups** (Money, Health, Home, Family, Travel, Accounts), each
  with its own items
- A small **crossword** card (grid plus across clues)
- **Widget views** in small, medium, large, and watch sizes: the needs-you
  count alone, or with the top needs-you items and the other status counts

Tapping an item or module opens a detail view with a **Continue with Muse**
button. That records a durable handoff request server-side first, then asks
the agent to open the discussion in chat (see "Continue with Muse handoffs"
below).

Design notes: true-black OLED background, neutral-grey rows, Muse blue (#007FFD) action
pills, large type (hero numeral about 104px, body about 27px, nothing below
22px in the app), and a 48px top inset, sized for the Charm's glanceable
surface.

## How it works

This is a full-stack TypeScript space: a React client in `client/`, server
actions in `server/src/actions.ts`, a Drizzle schema in
`server/src/schema.ts`, and SQL migrations in `drizzle/`. See `space.json`
for the runtime, slug, and targets (mobile, desktop, widget).

### Data model

Two tables (see `drizzle/0002_dash_state_and_agent_requests.sql`):

- **`dash_state`** — a single row (`id = 1`) holding the entire Dash payload
  as one JSON document, plus an `updated_at` timestamp. There is no history:
  each sync replaces the row wholesale.
- **`agent_requests`** — durable "Continue with Muse" handoffs: `kind`,
  `headline`, `summary`, `details`, `status`, `group_area`, `note`, a
  `handled` flag, and `created_at`.

### Server actions (`server/src/actions.ts`)

- **`getState`** — returns the stored payload, parsed through the Zod
  payload schema. Before the first sync (no stored row) it returns the
  fictional sample payload from `server/src/sample-data.ts`, so a fresh
  install renders meaningfully.
- **`replaceDashData`** — the sync entry point. Validates a full payload,
  upserts it as the single `dash_state` row, and returns the stored item
  count and needs-you count. A daily refresh job (or any producer you write)
  pushes fresh data through this action; payload order is authoritative,
  so groups and items render in stored order.
- **`createAgentRequest`** — insert-first handoff: the request row is
  written durably, the in-app confirmation shows immediately, and only then
  does the action fire `ctx.agent.spawnTask` with the request id and a full
  snapshot so the agent opens the discussion in chat.
- **`listAgentRequests`** — lists handoffs, oldest first; by default only
  unhandled ones. This is the backstop an agent-side watcher polls in case
  an instant spawn fails.
- **`markAgentRequestHandled`** — closes a handoff. The `handled` flag is
  the single dedupe mechanism between the instant spawn and the watcher
  backstop, so a discussion is never opened twice.

The payload schema uses `z.looseObject` throughout, so a future field added
by a refresh survives the round trip instead of being stripped silently.
`updatedAt` inside the payload is a display string authored by the producer
(for example `"Jan 12, 9:00 AM"`); it is stored and rendered verbatim, never
recomputed on the client.

### Continue with Muse handoffs

1. The user taps **Continue with Muse** on an item or module.
2. `createAgentRequest` inserts the request row and returns its id.
3. The action tries to spawn an agent task with the snapshot; the agent
   opens the discussion in chat and calls `markAgentRequestHandled`.
4. If the spawn fails, the unhandled row remains and a watcher polling
   `listAgentRequests` picks it up instead.

## Seed / sample data

`server/src/sample-data.ts` exports `SAMPLE_DASH_PAYLOAD`, a complete
payload in exactly the shape `replaceDashData` accepts:

```ts
{
  profile:  { name: "Alex Rivera", dateLabel: "Monday, January 12", updatedAt: "Jan 12, 9:00 AM" },
  groups:   [ { area: "Money", tone: "", items: [ /* … */ ] }, /* Health, Home, Family, Travel, Accounts */ ],
  agenda:   { today: [ { time, title, detail } ], upcoming: [ { time, title, detail, date } ] },
  basics:   [ "Weather: mild and sunny today", /* … */ ],
  crossword:{ grid: ["STAR", "TAPE", "APES", "REST"], across: [ /* clues */ ], down: [ /* clues */ ] },
  modules:  [ { type, title, summary, details, metrics?, teams?, source, updatedAt } ],
}
```

Each item is `{ headline, summary, details, status, date, thumb?, thumbAlt? }`
with `status` one of `needs_you`, `working`, `watching`, `waiting`. The
sample contains 12 items: 4 needs-you (for example "Renew passport photos"
and "Book dentist appointment"), 3 working, 3 watching, and 2 waiting, plus
a four-entry agenda for a generic day.

### Adapting it

- **Change the sample**: edit `server/src/sample-data.ts`. It is only used
  until the first real payload is stored.
- **Feed real data**: call the published `replaceDashData` action with a
  full payload in the same shape, on whatever schedule you like. The
  original app was refreshed once a day by a scheduled job.
- **Add a group**: use a new `area` name; unknown areas render with a
  generic icon. The six sample areas have dedicated icons in
  `client/src/App.tsx` (`GroupIcon`).
- **Images**: item `thumb` values are paths like
  `"assets/placeholder.png"`. The client resolves them by file name against
  images bundled in `client/src/assets/` (see `thumbUrl` in
  `client/src/dash.ts`); the app is self-contained and never fetches images
  externally. This template bundles only a single neutral
  `assets/placeholder.png` — drop your own images into that folder and
  extend the `THUMBS` map to use them. Items with no `thumb` render without
  an image.

## Building and shipping

This directory is a TypeScript web artifact. Build, audit, and ship it
through the Muse web-artifact tooling for TypeScript spaces; do not edit
built output by hand. Useful local check:

```sh
bun run typecheck   # tsc --noEmit for both client and server
```

The app's data lives in its own `app.db`, managed by the app through the
actions above — there is no database file in this template, and none is
needed: the sample payload covers the first run.

## Layout

```
client/
  index.html        entry page
  build.mjs         client bundle (owned by the space SDK)
  src/
    App.tsx         the full Charm app (home, needs list, item/module detail)
    Widget.tsx      widget views (small / medium / large / watch)
    dash.ts         payload types, status helpers, thumbnail resolution
    api.ts          typed RPC client (types come from server/src/actions.ts)
    main.tsx, spaceTarget.ts, theme.css
    assets/         bundled images (placeholder.png only in this template)
server/
  src/
    actions.ts      getState / replaceDashData / agent-request actions
    sample-data.ts  fictional seed payload (Alex Rivera)
    schema.ts       Drizzle schema: dash_state, agent_requests
drizzle/            SQL migrations
space.json          space metadata (name, slug, targets)
package.json, tsconfig.base.json, bunfig.toml
icon.webp           app icon
```
