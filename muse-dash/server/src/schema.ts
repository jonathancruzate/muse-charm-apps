// Drizzle schema for Muse Dash (Charm App).
//
// Two tables:
// - dash_state: a single row (id = 1) holding the full Dash payload as JSON,
//   replaced wholesale by a daily sync through the replaceDashData action.
//   Payload shape: profile, groups/items, agenda, basics, crossword, modules
//   (see server/src/sample-data.ts for a full fictional example).
// - agent_requests: durable "Continue with Muse" handoffs created from the
//   app; the agent side reads them with listAgentRequests and closes them
//   with markAgentRequestHandled (the handled flag is the dedupe mechanism
//   between the instant spawn and the watcher backstop).

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const dashState = sqliteTable("dash_state", {
  id: integer("id").primaryKey(),
  payload: text("payload").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const agentRequests = sqliteTable("agent_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull().default("item"),
  headline: text("headline").notNull(),
  summary: text("summary").notNull().default(""),
  details: text("details").notNull().default(""),
  status: text("status").notNull().default(""),
  groupArea: text("group_area").notNull().default(""),
  note: text("note").notNull().default(""),
  handled: integer("handled").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
