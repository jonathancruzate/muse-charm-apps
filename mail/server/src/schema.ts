// Drizzle schema for Mail (Charm App).
//
// The mail snapshot (pickups, transit, mail days, returns) is seeded
// once at build time from the seed migration in drizzle/ (fictional
// sample data in this template). Each pickup carries its own QR image
// server-side: the seeded pickups store the QR PNG bytes inline as
// base64 in qr_image_data (backfilled by the 0003 migration), and
// pickups added at runtime through addPickup store their QR image in
// ctx.blobs with only the key in qr_image_blob_key.
// getState resolves either form to a renderable qrImageUrl, so the
// client never needs a build-time asset map. Runtime writes are
// pickups.picked_up_at (markPickedUp / markNotPickedUp), new pickup
// rows (addPickup), and agent_requests rows (the Ask Muse handoff).

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// One row per package-room pickup notice still tracked by the app.
// `id` is a stable pickup id so a picked-up mark always attaches to
// the right pickup.
export const pickups = sqliteTable("pickups", {
  id: text("id").primaryKey(), // e.g. "pickup-sample-1"
  pin: text("pin").notNull(),
  qrAsset: text("qr_asset").notNull(), // legacy client asset file name; "" for runtime-added pickups
  qrImageData: text("qr_image_data"), // base64 PNG bytes for the original snapshot pickups
  qrImageMime: text("qr_image_mime"), // MIME type for qr_image_data, e.g. "image/png"
  qrImageBlobKey: text("qr_image_blob_key"), // ctx.blobs key for runtime-added pickups
  packageCount: integer("package_count").notNull().default(1),
  contents: text("contents"), // identified contents; null = unidentified
  contentsRef: text("contents_ref"), // e.g. "Sample order SAMPLE-0001"
  locations: text("locations").notNull().default(""), // locker/slot list, " · "-joined
  deliveredAt: integer("delivered_at", { mode: "timestamp_ms" }).notNull(),
  pickedUpAt: integer("picked_up_at", { mode: "timestamp_ms" }),
});

// The Ask Muse outbox: one row per tap of "Ask Muse to add a
// pickup", inserted before the instant agent spawn fires so the
// request is never lost. `kind` is "add_pickup"; `handled` is the
// single dedupe flag between the instant spawn and the polling
// backstop (listAgentRequests).
export const agentRequests = sqliteTable("agent_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  handled: integer("handled", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// One row per package still in transit (seeded snapshot).
export const transitPackages = sqliteTable("transit_packages", {
  id: text("id").primaryKey(), // e.g. "transit-sample-1"
  carrier: text("carrier").notNull(),
  merchant: text("merchant"),
  description: text("description"),
  statusText: text("status_text"),
  estimatedDelivery: text("estimated_delivery"),
  currentLocation: text("current_location"),
  sortOrder: integer("sort_order").notNull().default(0),
});

// One row per USPS Informed Delivery digest day (snapshot).
export const mailDays = sqliteTable("mail_days", {
  id: text("id").primaryKey(), // digest date, YYYY-MM-DD (local)
  digestDate: text("digest_date").notNull(),
  mailpieceCount: integer("mailpiece_count").notNull().default(0),
  packageCount: integer("package_count").notNull().default(0),
  senders: text("senders"), // known senders, " · "-joined; null when none identified
});

// One row per open return (snapshot).
export const returns = sqliteTable("returns", {
  id: text("id").primaryKey(), // e.g. "return-sample-1"
  merchant: text("merchant").notNull(),
  item: text("item").notNull(),
  refund: text("refund"),
  carrier: text("carrier"),
  dropoff: text("dropoff"),
  deadline: text("deadline"),
  status: text("status").notNull().default("to_return"), // to_return | on_hold
  note: text("note"),
  sortOrder: integer("sort_order").notNull().default(0),
});
