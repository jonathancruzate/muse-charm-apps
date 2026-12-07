# Maps (Charm App)

A Charm-sized live map and navigation app for the Muse Charm: a live map
with GPS follow mode, saved trips, and fully in-app step-by-step navigation,
both transit directions and turn-by-turn walking directions. Nothing opens
externally; directions, distances, and remaining time are all rendered
inside the app.

This is a scrubbed open-source template. **All sample data is fictional:**
the seed trips run between "Maple Street Home" (100 Maple St) and
"Downtown Office" (500 Main St) in a generic city, on an invented "Blue
Line", with generic street names (Main St, Oak Ave, Maple St, Elm St) and
invented coordinates. Replace them with your own places.

## Features

- **Live map with GPS follow mode.** The map renders with the platform
  `MapViewer` component (live tiles, dark style). The client watches the
  device GPS (`navigator.geolocation.watchPosition`, high accuracy) and
  drops a "You" pin; in follow mode the map recenters on each fix. GPS
  state is honest: permission denied, unavailable, and stale fixes (older
  than 30 seconds, shown dimmed) each render their own state. Position
  lives only in client state; it is never persisted or sent to the server.
- **Static fallback.** If the live map is unavailable, the app shows
  `client/src/assets/map-fallback.png` (in this template, a simple
  generated placeholder image with no real geography) plus the saved
  place list and map attribution notices.
- **Saved trips.** A small durable list of trips (origin/destination
  labels, street addresses, coordinates, mode, duration, distance,
  status, optional arrive-by time). Add, delete, and set an arrive-by
  time per trip; the client computes a leave-by time from the stored
  duration.
- **Transit navigation.** Tapping a trip opens a step-by-step view: one
  highlighted current step, a tappable list of all steps, Back / Next
  step controls, trip summary, ETA if you leave now, and leave-by when an
  arrive-by time is set.
- **Turn-by-turn walking navigation.** Every trip also carries a walking
  route: per-leg steps with distances and a maneuver point (lat/lng) per
  leg, plus an encoded route polyline drawn on the map as a line overlay.
  The walker auto-advances when live GPS comes within 30 m of the current
  leg's maneuver point; manual Next/Back always works. Walking durations
  are computed client-side from distance at a configurable walking pace
  (`WALK_MPH` in `client/src/App.tsx`, 3.0 mph in this template), never
  taken from the routing API's generic pace.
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
- `sync_state`: a single row recording the last sync time, status, and
  message.

Steps are JSON arrays of `{ instruction, detail, kind, distanceM?, lat?,
lng? }`, where `kind` is `walk`, `transit`, or `arrive`, and `lat`/`lng`
on a walking step are that leg's maneuver point.

### Server actions (`server/src/actions.ts`)

- `listTrips`: returns all trips (ordered by `sortOrder`) plus sync state.
  Calls `ensureSeed` first.
- `ensureSeed`: inserts the two fictional sample trips (To Office /
  To Home) once, when the table is empty, including their sample walking
  routes from `server/src/walkSeed.ts`; also backfills walking data onto
  seeded rows that predate it.
- `syncTrips`: starts the route refresh (below).
- `saveSyncResults`: the callback the background sync task reports into.
  It updates coordinates, durations, distances, steps, and walking data
  per trip slug. Verified results replace stored values; a failed lookup
  keeps the last verified values and marks the route `stale` (or
  `unavailable` if there never was one). Empty step arrays preserve the
  stored steps.
- `addTrip`: adds a trip from two street addresses; its route is filled
  in by the next sync.
- `setTargetArrival`, `deleteTrip`: arrive-by time and removal.

### Daily sync / refresh

Route data comes from a Google Maps Platform style routing lane:
geocoding for endpoint coordinates and a routes API for durations,
distances, and walking steps. Server actions cannot call that API
directly (the API credential lives behind the host platform's credential
store, not in this app), so `syncTrips` delegates the lookups to a
background agent task (`ctx.agent.spawnTask` with an `expectsAction`
callback): the task runs a Maps CLI with `geocode` and `route`
operations per trip (once in the trip's own mode, once in `WALK` mode),
then reports the parsed results back through `saveSyncResults`.

- A managed cron job (`maps-charm-app-daily-sync`, declared in
  `space.json`) runs `syncTrips` daily; the in-app refresh button calls
  the same action on demand.
- Quota or lookup failures are never papered over: the affected trip is
  reported `unavailable`, its last verified route is kept and marked
  `stale`, and the sync state records a partial status. The sync never
  estimates a duration, distance, coordinate, or step.
- Walking steps come from the `WALK` route response: each step's
  instruction text, distance, and end location (the maneuver point).

## Adapting it

1. **Replace the sample trips.** Edit the seed in
   `server/src/actions.ts` (`WORK_STEPS`, `HOME_STEPS`, and the
   `ensureSeed` inserts) and the sample walking routes in
   `server/src/walkSeed.ts`, or delete the seed and use the in-app
   Add Trip form plus a sync.
2. **Wire your own Maps data source.** Provide a CLI (or adapt the
   `startSync` prompt in `actions.ts`) that can:
   - `geocode --address "<address>"`, returning a result whose
     `geometry.location` gives `lat`/`lng`;
   - `route --from "<origin>" --to "<destination>" --mode TRANSIT|WALK`,
     returning a duration string (e.g. `"1500s"`), `distanceMeters`, an
     encoded `polyline`, and, for `WALK`, a `steps` array with
     instruction text, `distanceMeters`, and end locations per step.
   Keep your API key in your platform's credential store; no key, token,
   or `.env` value belongs in this repo. Respect your provider's daily
   quota: the original design caps route lookups per day and treats a
   quota error as "keep the last verified route", never as a reason to
   estimate.
3. **Set your walking pace.** Change `WALK_MPH` in
   `client/src/App.tsx` to your own pace; all walking ETAs and
   remaining-time readouts derive from it.
4. **Replace the fallback image.** Swap
   `client/src/assets/map-fallback.png` for a static map image of your
   own area if you want the offline fallback to be geographically real,
   and update the alt text and saved-places copy next to it in
   `App.tsx`.

## Layout

- `client/`: React client (`src/App.tsx` is the app, `src/Widget.tsx`
  the widget view, `src/api.ts` the typed action client).
- `server/src/`: server actions, Drizzle schema, and the walking-route
  seed.
- `drizzle/`: SQL migrations for the trips and sync-state tables.
- `space.json`: the space manifest (name, slug, runtime, managed cron).
