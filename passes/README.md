# Passes (Charm App)

A passes wallet for the Muse Charm: a small, touch-first wallet for QR
passes such as movie tickets, concert tickets, and membership codes.

> **Template note:** This is a scrubbed open-source template. It ships
> with no real data. The only sample data is the clearly fictional seed
> in [`seed/sample-passes.sql`](seed/sample-passes.sql) — invented
> titles, a fictional venue ("Sample Cinema"), fake order numbers
> (`SAMPLE-0000`), and QR payload text (`SAMPLE-PASS-0000`) that renders
> as a QR code but is not a valid ticket anywhere.

## What it does

- **No on-device add form.** The Charm WebView's file/image picker
  does not function, so passes are never added by typing or uploading
  on the device. The list's bottom pill is **Ask Muse to add a
  pass**: tapping it records a durable handoff (`createAgentRequest`,
  insert-first) and fires an agent task that opens a conversation in
  the main chat, where the user provides the title, optional
  venue/place, date and time, detail line (seat, section, order
  number), and the QR itself, as payload text or as a photo sent in
  chat (where uploads work). Muse then adds the pass through the
  `addPass` action. The pill confirms in place ("Muse is on it,
  check chat"); if the instant spawn fails, the unhandled request
  row remains for a polling backstop, and the handled flag is the
  single dedupe between the two paths.
- **Pass list, soonest first.** The home view shows a big count of
  upcoming passes, then large tappable rows ordered by event time
  (undated passes, such as membership codes, sort last). Used passes
  and passes more than four hours past their start time drop into a
  dimmed "Used and past" section.
- **Full-screen scan view.** Tapping a pass opens its QR as large as
  the screen allows, on a plain white background, and requests a
  screen wake lock so the display stays on while the code is scanned.
  Text payloads are rendered on the client with the bundled
  `qrcode-generator` package; uploaded QR images are shown as stored.
- **Mark used / not used, and delete** (with a tap-again-to-confirm
  delete) from the scan view. A small widget view (`client/src/Widget.tsx`)
  shows the upcoming-pass count and next pass.

The UI is designed for the Charm form factor: very large type and tap
targets (56px+), a 480px `charm` breakpoint alongside the standard
900px / 1024px breakpoints, and safe-area padding. See
`client/src/theme.css` and `client/src/App.tsx`.

## Layout

```
client/
  index.html        Entry page
  build.mjs         Client bundle build (via @hatch/space-sdk)
  tsconfig.json
  src/
    App.tsx         List and full-screen scan views, Ask Muse pill
    Widget.tsx      Compact widget view
    api.ts          Typed RPC client (types flow from the server actions)
    passUtils.ts    Ordering, past-pass logic, and date formatting
    main.tsx, spaceTarget.ts, theme.css, globals.d.ts
server/
  tsconfig.json
  src/
    actions.ts      All server actions (see below)
    schema.ts       Drizzle schema (`passes` + `agent_requests`)
drizzle/            SQL migrations (0002 creates `passes`, 0003 `agent_requests`)
seed/
  sample-passes.sql Fictional sample data (see above)
space.json          Space metadata (name, slug, runtime, targets)
package.json, tsconfig.base.json, bunfig.toml, icon.webp
```

## Data model

One table, `passes` (`server/src/schema.ts`), one row per pass:

| Column              | Type    | Meaning                                             |
| ------------------- | ------- | --------------------------------------------------- |
| `id`                | integer | Primary key, autoincrement                          |
| `title`             | text    | Pass title (required, max 120 chars via the action) |
| `venue`             | text?   | Venue / place                                       |
| `detail`            | text?   | Free-form line: seat, section, order number         |
| `event_at`          | integer?| Event instant, epoch ms (`timestamp_ms` mode); null for undated passes |
| `qr_payload`        | text?   | QR text payload the client renders into a QR code   |
| `qr_image_blob_key` | text?   | Key of an uploaded QR image in the blob store       |
| `used_at`           | integer?| When the pass was marked used; null while upcoming  |
| `created_at`        | integer | Creation instant, epoch ms                          |

A pass carries its QR in exactly one of the two forms: a text payload
or an uploaded image. Uploaded images live in the host's blob store
(`ctx.blobs` in the Muse space runtime); only the blob key is stored
on the row. No blob data is included in this template.

A second table, `agent_requests`, is the Ask Muse outbox: one row per
tap of the "Ask Muse to add a pass" button (`kind` = `add_pass`),
inserted before the instant agent spawn fires so the request is never
lost; `handled` is the dedupe flag between the instant spawn and the
polling backstop.

## Server actions

All actions are defined in `server/src/actions.ts` with
`defineAction` from `@hatch/space-sdk`, validated with Zod, and typed
end to end: the client's `api.ts` imports the action types only, so
request/response shapes never drift.

- **`listPasses({})` → `{ passes }`** — Returns every pass. The server
  returns rows in insertion order and resolves each image blob key to
  a display URL; the client (`passUtils.splitPasses`) splits them into
  upcoming (soonest event first, undated last) and past/used.
- **`addPass({ title, venue?, detail?, eventAt?, qrPayload?, qrImageBase64?, qrImageMimeType? })` → `{ id }`** —
  Adds one pass. Called by Muse only (there is no on-device add
  form): when a ticket confirmation arrives, or when the user
  provides the pass details in chat after an Ask Muse handoff.
  Exactly one QR form is required: a text payload
  (1–4000 chars) or a base64 image. Images are MIME-checked
  (PNG/JPEG/WebP/GIF), size-checked (8 MB max), stored via
  `ctx.blobs.put` under a generated `pass-qr/…` key, and only the key
  is saved on the row.
- **`createAgentRequest({})` → `{ id }`** — Records an Ask Muse to
  add a pass handoff and fires it instantly: after the durable
  insert, it spawns an agent task to open the pass-details
  conversation in the main chat and mark the request handled. If
  the spawn fails, the unhandled row remains for the polling
  backstop.
- **`listAgentRequests({})` → `{ requests }`** — Lists the
  unhandled Ask Muse handoff requests, oldest first, for the
  polling backstop.
- **`markAgentRequestHandled({ requestId })` → `{ ok: true }`** —
  Marks one Ask Muse handoff request as handled so it no longer
  lists.
- **`markPassUsed({ id })` / `markPassUnused({ id })` → `{ ok: true }`** —
  Sets or clears `used_at`.
- **`deletePass({ id })` → `{ ok: true }`** — Deletes the row and, if
  the pass had an uploaded QR image, deletes its blob too.

Every mutating action calls `ctx.invalidateQueries()` so open clients
refresh their pass list.

## Sample data

The app ships empty by design: passes are added by Muse through
`addPass` (there is no on-device add form). To see the UI
populated, apply the fictional seed after migrations:

```sh
sqlite3 app.db < seed/sample-passes.sql
```

It inserts two invented passes:

1. **Galaxy Adventure** at "Sample Cinema", detail
   "Row F, Seat 12 · Order SAMPLE-0000", QR payload `SAMPLE-PASS-0000`.
2. **Starlight Live in Concert** at "Sample Arena", detail
   "Section 101, Row C, Seat 5 · Order SAMPLE-0001", QR payload
   `SAMPLE-PASS-0001`.

Both use the text-payload path (no uploaded images), so the seed needs
no blob files. Delete them from the scan view when you are done, or
skip the seed entirely.

## How to adapt it

- **Rename the space:** update `name`/`slug` in `space.json`, the
  `<title>` in `client/index.html`, and `name` in `package.json`.
- **New pass fields** (for example a barcode number or a color): add a
  column in `server/src/schema.ts`, add a migration under `drizzle/`,
  extend the `passShape` and `addPass` request schemas in
  `server/src/actions.ts`, and surface the field in `App.tsx`.
- **Different pass kinds:** the model is deliberately generic — title,
  venue, time, detail, one QR. Boarding passes, loyalty cards, and
  event badges all fit without schema changes; use `detail` for the
  kind-specific line.
- **Programmatic adds:** anything that can call the space's actions
  can add a pass through `addPass` — for example, a mail watcher that
  turns a ticket confirmation into a wallet pass.
- **Ordering / expiry rules:** the "past" rule (used, or start time
  plus a four-hour grace window) and the sort order live in
  `client/src/passUtils.ts` (`PAST_GRACE_MS`, `splitPasses`).
- **Styling:** theme variables and the Charm breakpoint live in
  `client/src/theme.css`; layout constants are at the top of
  `App.tsx`.

## Notes

- Runtime: TypeScript space for the Muse Charm (`space.json`,
  `platformVersion` 31), React 19 client, Bun build, Drizzle ORM over
  SQLite. The `@hatch/space-sdk` dependency in `package.json` points at
  a local SDK tarball path; point it at your own build of the SDK when
  building outside the Muse environment.
- No credentials, tokens, or environment values are used or included.
