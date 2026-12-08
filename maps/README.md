# Maps (Charm App)

A Charm-sized navigation app for the Muse Charm that is **fully
self-contained**: saved trips with in-app SVG route schematics and
step-by-step transit and walking directions, rendered entirely from
data stored in the app. There is no live map, no tile host, no GPS or
geolocation, and no external URL anywhere in the app; navigation is
manual (Back / Next step), and nothing opens externally.

This is a scrubbed open-source template. **All sample data is fictional:**
the seed trips run between "Maple Street Home" (100 Maple St) and
"Downtown Office" (500 Main St) in a generic city, on an invented "Blue
Line", with generic street names (Main St, Oak Ave, Maple St, Elm St) and
invented coordinates. Replace them with your own places.

## Features

- **In-app route schematics.** Each trip draws its own map in-page as
  inline SVG generated from the trip's stored data: a vertical
  step-node route line for transit trips, and the decoded stored
  polyline (downsampled) for walking routes, falling back to the
  step-node line when no polyline is stored. No map tiles are ever
  fetched.
- **Saved trips.** A small durable list of trips (origin/destination
  labels, street addresses, coordinates, mode, duration, distance,
  status, optional arrive-by time). Delete a trip or set its arrive-by
  time with tap-only steppers; the client computes a leave-by time
  from the stored duration and the walking pace.
- **Ask Muse to add a trip.** There is deliberately no on-device add
  form (the Charm is touch-only, with no working typed address entry).
  The pill records a durable handoff (`createAgentRequest`, kind
  `add_trip`, insert-first + instant spawn, same contract as the other
  Charm app templates): the agent collects the trip details in chat,
  adds the trip through `addTrip`, and republishes verified route data
  through `saveSyncResults` when it has it.
- **Transit navigation.** Tapping a trip opens a step-by-step view: one
  highlighted current step, a tappable list of all steps, Back / Next
  step controls, trip summary, ETA if you leave now, and leave-by when
  an arrive-by time is set.
- **Turn-by-turn walking navigation.** Every trip also carries a walking
  route: per-leg steps with distances, plus an encoded route polyline
  drawn as the walking schematic. Advancement is manual (Next/Back);
  there is no GPS auto-advance. Walking durations are computed
  client-side from distance at a configurable walking pace (`WALK_MPH`
  in `client/src/App.tsx`, 3.0 mph in this template).
- **Refresh re-reads only.** The refresh control re-reads the app's own
  stored trips (`listTrips`). It never fetches routes or anything else
  at runtime.
- **Widget view.** A compact widget shows the first (commute) trip, its
  duration, and its first step.

## How it works

### Data model (`server/src/schema.ts`, `drizzle/`)

- `trips`: one row per saved trip. Route results are stored on the row:
  `durationSec` / `distanceM` / `stepsJson` for the primary mode, and
  `walkStepsJson` / `walkDistanceM` / `walkPolyline` for the walking
  route. Each route carries a status (`verified`, `stale`, `unavailable`,
  `unverified`) and a `syncedAt` stamp, so the UI can show a last verified
  time honestly instead of inventing one.
- `sync_state`: a single row recording when stored route data was last
  republished, with status and message.
- `agent_requests`: the Ask Muse outbox (migration `0004`): one row
  per tap, a `kind` (`add_trip`), and a `handled` flag, the single
  dedupe between the instant spawn and the polling backstop
  (`listAgentRequests` / `markAgentRequestHandled`).

Steps are JSON arrays of `{ instruction, detail, kind, distanceM?, lat?,
lng? }`, where `kind` is `walk`, `transit`, or `arrive`.

### Server actions (`server/src/actions.ts`)

- `listTrips`: returns all trips (ordered by `sortOrder`) plus sync state.
  Calls `ensureSeed` first.
- `ensureSeed`: inserts the two fictional sample trips (To Office /
  To Home) once, when the table is empty, including their sample walking
  routes from `server/src/walkSeed.ts`; also backfills walking data onto
  seeded rows that predate it.
- `saveSyncResults`: how the agent republishes route data into stored
  trips; called by Muse, not the UI, and never fetches anything itself.
  It updates coordinates, durations, distances, steps, and walking data
  per trip slug. Verified results replace stored values; an unavailable
  result keeps the last verified values and marks the route `stale` (or
  `unavailable` if there never was one). Empty step arrays preserve the
  stored steps.
- `addTrip`: adds a trip from two street addresses (agent-only, via the
  Ask Muse handoff); its route data is filled in when the agent
  republishes it through `saveSyncResults`.
- `setTargetArrival`, `deleteTrip`: arrive-by time and removal.
- `createAgentRequest` / `listAgentRequests` / `markAgentRequestHandled`:
  the Ask Muse to add a trip handoff described above.

### Where route data comes from

Only from the agent, never from the app at runtime. When the user adds
a trip in chat, the agent resolves the addresses and routes with
whatever mapping tools it has, then stores the results through
`addTrip` + `saveSyncResults`. Lookup failures are never papered over:
the affected trip is reported `unavailable`, its last verified route is
kept and marked `stale`, and the sync state records a partial status.
Nothing is ever estimated: no duration, distance, coordinate, or step
is invented by the app or the agent.

## Adapting it

1. **Replace the sample trips.** Edit the seed in
   `server/src/actions.ts` (`WORK_STEPS`, `HOME_STEPS`, and the
   `ensureSeed` inserts) and the sample walking routes in
   `server/src/walkSeed.ts`, or delete the seed and add trips through
   the Ask Muse handoff.
2. **Set your walking pace.** Change `WALK_MPH` in
   `client/src/App.tsx` to your own pace; all walking ETAs and
   remaining-time readouts derive from it.
3. **Point the handoff at your agent.** Update the spawn-task text in
   `server/src/actions.ts` (`createAgentRequest`) to match your own
   agent setup, and keep the insert-first + handled-flag contract.

## Layout

- `client/`: React client (`src/App.tsx` is the app, `src/Widget.tsx`
  the widget view, `src/api.ts` the typed action client).
- `server/src/`: server actions, Drizzle schema, and the walking-route
  seed.
- `drizzle/`: SQL migrations for the trips, sync-state, and
  agent-requests tables.
- `space.json`: the space manifest (name, slug, runtime).
