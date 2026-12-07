// Drizzle schema for the Passes wallet.
//
// One row per saved pass. A pass carries its QR in one of two forms:
// `qrPayload` (text the client renders into a QR code) or
// `qrImageBlobKey` (an uploaded QR image stored in ctx.blobs).
// `eventAt` is the pass's date/time as an instant (epoch ms); null for
// undated passes such as membership codes. `usedAt` is set when the
// user marks the pass used.

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const passes = sqliteTable("passes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  venue: text("venue"),
  detail: text("detail"),
  eventAt: integer("event_at", { mode: "timestamp_ms" }),
  qrPayload: text("qr_payload"),
  qrImageBlobKey: text("qr_image_blob_key"),
  usedAt: integer("used_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
