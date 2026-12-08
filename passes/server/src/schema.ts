// Drizzle schema for the Passes wallet.
//
// One row per saved pass. A pass carries its QR in one of two forms:
// `qrPayload` (text the client renders into a QR code) or
// `qrImageBlobKey` (an uploaded QR image stored in ctx.blobs).
// `eventAt` is the pass's date/time as an instant (epoch ms); null for
// undated passes such as membership codes. `usedAt` is set when the
// user marks the pass used.
//
// `agent_requests` is the Ask Muse outbox: one row per tap of the
// "Ask Muse to add a pass" button, inserted before the instant
// agent spawn fires so the request is never lost. `kind` marks the
// request type ("add_pass"); `handled` is the single dedupe flag
// between the instant spawn and the polling backstop.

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

export const agentRequests = sqliteTable("agent_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  handled: integer("handled", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
