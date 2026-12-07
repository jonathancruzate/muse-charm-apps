# Mail (Charm App)

A Muse Charm glance app for physical mail and package pickups. It is built
for a building with a package room that issues a pickup notice (QR code +
PIN) for every delivered package: the app shows what is waiting, lets you
pull up a big scannable QR code at the package room, and lets you mark a
pickup as picked up when you collect it.

**All data in this template is fictional sample data.** Every pickup PIN is
`000000`, and the only bundled QR image, `client/src/assets/qr-sample.png`,
encodes nothing but the harmless text `SAMPLE-PICKUP-0000`. See
[Sample data](#sample-data) below.

## What it shows

- **Glance view**: a hero count of waiting packages, the two newest waiting
  pickups, and a one-tap "Pickup QR" row for the newest pickup that opens
  its QR code full screen on a white background, ready to scan.
- **Pickup detail sheet**: the pickup's QR code on a white tile, its PIN in
  large type, what is inside (when identified), the locker/slot locations,
  and a **Mark picked up** button. Picked-up pickups move to a dimmed
  **Picked up** section (newest first, with the pickup time) and can be
  undone with **Not picked up**.
- **View all**: every waiting pickup, in-transit packages (carrier,
  expected delivery, last known location), daily mail (per-day mailpiece
  and package counts with known senders, in the shape of a USPS Informed
  Delivery digest), open returns, and the picked-up section.
- **Widget**: a compact widget face with the waiting-package count and the
  newest pickup's PIN.

The design targets the Muse Charm: true-black (`#000000`) page ground,
slate-blue rows, white action pills, large type and tap targets, no title
header inside the content.

## How it works

This is a TypeScript space (React client + server actions + SQLite via
Drizzle), the standard shape for Muse Charm apps:

- `space.json` — app manifest (name, slug, runtime, targets).
- `client/` — the React client. `client/src/App.tsx` is the whole UI,
  `client/src/Widget.tsx` is the widget face, `client/src/api.ts` is the
  typed RPC client, and `client/build.mjs` builds the bundle through the
  space SDK.
- `server/src/actions.ts` — the server actions (below).
- `server/src/schema.ts` — the Drizzle schema.
- `drizzle/` — SQL migrations. `0002_mail_tables_and_snapshot_seed.sql`
  creates the mail tables and seeds them; in this template the seed is the
  fictional sample data.

### Data model

Four tables, all seeded once from the migration; the app creates no rows at
runtime:

| Table | One row per | Notes |
| --- | --- | --- |
| `pickups` | package-room pickup notice | `pin`, `qr_asset` (client asset file name), `package_count`, `contents` / `contents_ref` (what is inside, when identified), `locations` (" · "-joined locker/slot list), `delivered_at`, and `picked_up_at` — the only column that ever changes at runtime. |
| `transit_packages` | package still in transit | carrier, merchant, description, status text, estimated delivery, current location, display order. |
| `mail_days` | daily mail digest day | date, mailpiece count, package count, known senders (" · "-joined). |
| `returns` | open return | merchant, item, refund, carrier, drop-off, deadline, status (`to_return` / `on_hold`), note. |

### Server actions

- `getState` — one call returns the whole glance model: waiting pickups
  (newest delivered first), picked-up pickups (newest picked-up first), the
  total waiting-package count, in-transit packages, mail days (newest
  first), and open returns.
- `markPickedUp({ pickupId })` — stamps `pickups.picked_up_at` with the
  current time and returns the timestamp. The client refetches `getState`,
  so the hero count, waiting list, and Picked up section all move together.
- `markNotPickedUp({ pickupId })` — the undo: clears `picked_up_at` and the
  pickup returns to the waiting list.

State persists server-side in the app's SQLite database, so a picked-up
mark survives reloads and shows on every device.

## Sample data

The seed migration ships a small fictional snapshot in the same shape as a
real one:

- 3 sample pickups, all with PIN `000000`, all pointing at
  `qr-sample.png`, with generic locker labels (`A1 (XSMALL)`, `Envelope`)
  and sample contents like "Sample Store: Sample Wireless Charger".
- 2 in-transit packages with all-zero fake tracking numbers
  (`1Z0000000000000000`, `9400000000000000000000`), each marked SAMPLE.
- 3 mail days with fictional senders ("Sample Bank", "City Utilities").
- 1 sample return ("Sample Store: Sample phone case").

There are no real names, addresses, PINs, tracking numbers, or QR payloads
anywhere in this repository.

## QR assets

Pickup QR codes are bundled as the app's own client assets so the app is
fully self-contained (a Charm app cannot fetch them at runtime). The client
maps each pickup's `qr_asset` file name to an imported image in the
`QR_BY_ASSET` table at the top of `client/src/App.tsx`.

`client/src/assets/qr-sample.png` is a generated QR code encoding only
`SAMPLE-PICKUP-0000`. It exists so the template renders and scans like the
real thing without carrying anyone's real pickup code.

### Using real QR codes in a private deployment

1. Save each pickup notice's QR image as a PNG in `client/src/assets/`
   (600×600 works well) with a unique file name.
2. Import each PNG in `client/src/App.tsx` and add it to `QR_BY_ASSET`,
   keyed by that exact file name.
3. Set each pickup row's `qr_asset` column to the matching file name, and
   replace the sample seed rows with your real snapshot (real PINs,
   locations, contents, tracking references).

Do not commit real pickup QR codes, PINs, or tracking numbers to a public
repository: a package-room QR code plus its PIN is effectively a key to the
packages it covers.

## Adapting it

- **Your own mail snapshot**: replace the `INSERT` statements in
  `drizzle/0002_mail_tables_and_snapshot_seed.sql` with your data, keeping
  the column order. `delivered_at` / `picked_up_at` are epoch milliseconds;
  mail-day ids are the `YYYY-MM-DD` date.
- **Timezone**: delivered and picked-up times render in the viewer's local
  time; the `TZ` constant in `client/src/App.tsx` and
  `client/src/Widget.tsx` formats times in the viewer's local timezone by default — pin a zone in the `TZ` constant if you prefer
  to your timezone (or remove it to follow the device locale).
- **No package room?** The pickups table works for any "waiting for you"
  flow (front desk, locker bank, mailroom shelf): the QR asset can be any
  image, and the PIN field can carry any short pickup code.
- **Live data**: the template is a build-time snapshot with no refresh job.
  To keep it current, regenerate the seed (or add your own sync action)
  from whatever system tracks your mail, and rebuild.

## Build

Built and shipped as a Muse TypeScript space through the Muse web-artifact
tooling; `package.json` carries `typecheck` and `build` scripts for the
client and server bundles.
