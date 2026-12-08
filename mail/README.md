# Mail (Charm App)

A Muse Charm glance app for physical mail and package pickups. It is built
for a building with a package room that issues a pickup notice (QR code +
PIN) for every delivered package: the app shows what is waiting, lets you
pull up a big scannable QR code at the package room, and lets you mark a
pickup as picked up when you collect it.

**All data in this template is fictional sample data.** Every pickup PIN is
`000000`, and the sample QR image (`client/src/assets/qr-sample.png`, whose
base64 the seed backfills into the sample pickup rows) encodes nothing but
the harmless text `SAMPLE-PICKUP-0000`. See [Sample data](#sample-data)
below.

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
- **Ask Muse to add a pickup**: a pill in the glance and at the end of
  the waiting list. There is no on-device add form (the Charm has no
  camera, scanner, or working file picker): tapping the pill records a
  durable handoff (`createAgentRequest`, insert-first) and fires an
  agent task that finds the newest delivery from the live mail sources,
  adds it through `addPickup`, and confirms in the main chat. The pill
  confirms in place; if the instant spawn fails, the unhandled request
  row remains for a polling backstop, and the handled flag is the
  single dedupe between the two paths.
- **Widget**: a compact widget face with the waiting-package count and the
  newest pickup's PIN.

The design targets the Muse Charm: true-black (`#000000`) page ground,
neutral-grey rows, Muse blue (#007FFD) action pills, large type and tap targets, no title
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
  fictional sample data. `0003_data_driven_qr_and_agent_requests.sql`
  makes pickup QRs data-driven (per-row QR storage) and adds the
  `agent_requests` table.

### Data model

Five tables. The snapshot tables are seeded once from the migrations;
pickups and agent requests also change at runtime:

| Table | One row per | Notes |
| --- | --- | --- |
| `pickups` | package-room pickup notice | `pin`, `package_count`, `contents` / `contents_ref` (what is inside, when identified), `locations` (" · "-joined locker/slot list), `delivered_at`, and `picked_up_at` (stamped by Mark picked up). The QR is stored with the row: inline base64 in `qr_image_data` (+ `qr_image_mime`) for seeded pickups, or a `qr_image_blob_key` into the blob store for pickups added at runtime through `addPickup`. `qr_asset` is a legacy column, empty for runtime-added pickups. |
| `transit_packages` | package still in transit | carrier, merchant, description, status text, estimated delivery, current location, display order. |
| `mail_days` | daily mail digest day | date, mailpiece count, package count, known senders (" · "-joined). |
| `returns` | open return | merchant, item, refund, carrier, drop-off, deadline, status (`to_return` / `on_hold`), note. |
| `agent_requests` | Ask Muse tap | `kind` (`add_pickup`), `handled` dedupe flag, `created_at`. Inserted before the instant agent spawn fires so a request is never lost. |

### Server actions

- `getState` — one call returns the whole glance model: waiting pickups
  (newest delivered first), picked-up pickups (newest picked-up first), the
  total waiting-package count, in-transit packages, mail days (newest
  first), and open returns. Each pickup's QR is resolved from the row's
  own stored image (inline base64 becomes a data URL; a blob key becomes
  a blob URL), so a pickup added at runtime renders its QR in the detail
  sheet and the full-screen view with no rebuild.
- `markPickedUp({ pickupId })` — stamps `pickups.picked_up_at` with the
  current time and returns the timestamp. The client refetches `getState`,
  so the hero count, waiting list, and Picked up section all move together.
- `markNotPickedUp({ pickupId })` — the undo: clears `picked_up_at` and the
  pickup returns to the waiting list.
- `addPickup({ pin, locations, packageCount?, contents?, contentsRef?,
  deliveredAt, qrImageBase64, qrImageMimeType? })` — adds one pickup at
  runtime with its QR image (MIME- and size-checked, stored in the blob
  store with only the key on the row). Called by Muse only: when a new
  delivery notice arrives, or after an Ask Muse handoff.
- `createAgentRequest({})` — the Ask Muse to add a pickup handoff:
  inserts the request row first, then spawns an agent task to pull the
  newest delivery from the live mail sources, add it through `addPickup`,
  confirm in the main chat, and mark the request handled. Spawn failure
  leaves the row for the backstop.
- `listAgentRequests` / `markAgentRequestHandled({ requestId })` — the
  polling backstop's read and close for unhandled handoffs.

State persists server-side in the app's SQLite database, so a picked-up
mark survives reloads and shows on every device.

## Sample data

The seed migration ships a small fictional snapshot in the same shape as a
real one:

- 3 sample pickups, all with PIN `000000`, with generic locker labels
  (`A1 (XSMALL)`, `Envelope`) and sample contents like "Sample Store:
  Sample Wireless Charger". The 0003 migration backfills each one's
  `qr_image_data` with the base64 of `qr-sample.png`.
- 2 in-transit packages with all-zero fake tracking numbers
  (`1Z0000000000000000`, `9400000000000000000000`), each marked SAMPLE.
- 3 mail days with fictional senders ("Sample Bank", "City Utilities").
- 1 sample return ("Sample Store: Sample phone case").

There are no real names, addresses, PINs, tracking numbers, or QR payloads
anywhere in this repository.

## QR images

Pickup QR codes are data-driven: each pickup row carries its own QR
image server-side, and `getState` resolves it to a renderable URL, so
the app stays fully self-contained (a Charm app cannot fetch them at
runtime) while still showing QRs for pickups added after the build.
Seeded pickups store the PNG bytes inline as base64 in `qr_image_data`;
pickups added at runtime through `addPickup` store the image in the
blob store with only its key (`qr_image_blob_key`) on the row.

`client/src/assets/qr-sample.png` is a generated QR code encoding only
`SAMPLE-PICKUP-0000`. The 0003 migration embeds its base64 into the
sample pickup rows. It exists so the template renders and scans like
the real thing without carrying anyone's real pickup code.

### Using real QR codes in a private deployment

1. Seed pickups: set each row's `qr_image_data` to the base64 of the
   notice's QR image (600×600 PNG works well) and `qr_image_mime` to
   its type, alongside your real snapshot rows (real PINs, locations,
   contents, tracking references).
2. New deliveries: call `addPickup` with the notice's QR image as
   base64; the action stores it in the blob store and the pickup shows
   its QR immediately, no rebuild.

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
  flow (front desk, locker bank, mailroom shelf): the QR image can be
  any image, and the PIN field can carry any short pickup code.
- **Live data**: the snapshot tables (transit, mail days, returns) are a
  build-time seed with no refresh job; regenerate the seed from whatever
  system tracks your mail and rebuild to refresh them. Pickups stay
  current at runtime: the Ask Muse handoff (or any caller) adds new
  deliveries through `addPickup` as their notices arrive.

## Build

Built and shipped as a Muse TypeScript space through the Muse web-artifact
tooling; `package.json` carries `typecheck` and `build` scripts for the
client and server bundles.
