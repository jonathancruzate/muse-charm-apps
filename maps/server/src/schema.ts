import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const trips = sqliteTable("trips", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  kind: text("kind", { enum: ["home", "work", "station", "trip"] })
    .notNull()
    .default("trip"),
  originLabel: text("origin_label").notNull(),
  originAddress: text("origin_address").notNull(),
  destLabel: text("dest_label").notNull(),
  destAddress: text("dest_address").notNull(),
  originLat: real("origin_lat"),
  originLng: real("origin_lng"),
  destLat: real("dest_lat"),
  destLng: real("dest_lng"),
  mode: text("mode", { enum: ["TRANSIT", "WALK"] }).notNull().default("TRANSIT"),
  durationSec: integer("duration_sec"),
  distanceM: integer("distance_m"),
  stepsJson: text("steps_json"),
  status: text("status", {
    enum: ["verified", "stale", "unavailable", "unverified"],
  })
    .notNull()
    .default("unverified"),
  targetArrival: text("target_arrival"),
  walkStepsJson: text("walk_steps_json"),
  walkDistanceM: integer("walk_distance_m"),
  walkPolyline: text("walk_polyline"),
  walkStatus: text("walk_status", {
    enum: ["verified", "stale", "unavailable", "unverified"],
  })
    .notNull()
    .default("unverified"),
  walkSyncedAt: integer("walk_synced_at", { mode: "timestamp_ms" }),
  sortOrder: integer("sort_order").notNull().default(0),
  syncedAt: integer("synced_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const syncState = sqliteTable("sync_state", {
  id: integer("id").primaryKey(),
  lastSyncAt: integer("last_sync_at", { mode: "timestamp_ms" }),
  lastStatus: text("last_status").notNull().default("never"),
  lastMessage: text("last_message"),
});

// Ask Muse outbox: one row per tap of "Ask Muse to add a trip".
// Inserted before the instant agent spawn fires so the request is
// never lost; `handled` is the single dedupe flag between the
// instant spawn and the polling backstop.
export const agentRequests = sqliteTable("agent_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  handled: integer("handled", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
