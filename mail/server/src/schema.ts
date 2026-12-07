// Drizzle schema for Mail (Charm App).
//
// The mail snapshot (pickups, transit, mail days, returns) is seeded once
// at build time from the seed migration in drizzle/ (fictional sample data
// in this template). The only column that changes at runtime is
// pickups.picked_up_at, written by the markPickedUp / markNotPickedUp
// actions.

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// One row per package-room pickup notice still tracked by the app.
// `id` is a stable pickup id so a picked-up mark always attaches to the
// right pickup.
export const pickups = sqliteTable("pickups", {
  id: text("id").primaryKey(), // e.g. "pickup-sample-1"
  pin: text("pin").notNull(),
  qrAsset: text("qr_asset").notNull(), // client asset file name, e.g. "qr-sample.png"
  packageCount: integer("package_count").notNull().default(1),
  contents: text("contents"), // identified contents; null = unidentified
  contentsRef: text("contents_ref"), // e.g. "Sample order SAMPLE-0001"
  locations: text("locations").notNull().default(""), // locker/slot list, " · "-joined
  deliveredAt: integer("delivered_at", { mode: "timestamp_ms" }).notNull(),
  pickedUpAt: integer("picked_up_at", { mode: "timestamp_ms" }),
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

// One row per daily mail digest day (snapshot), in the shape of a USPS
// Informed Delivery digest.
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
