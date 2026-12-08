// Drizzle schema for Messages (Charm App).
//
// The conversations are a build-time snapshot embedded in the
// client (client/src/conversations.ts); in this template they are
// fictional sample data. The only server state is the agent
// request queue behind the draft handoff buttons: one row per
// tap, carrying the conversation context the user's agent needs
// plus the draft mode (review, edit, or send) the tap chose.
// `handledAt` is set when the agent picks the request up; handled
// rows never list again.

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const agentRequests = sqliteTable("agent_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull().$defaultFn(() => "continue"),
  conversationName: text("conversation_name").notNull(),
  channel: text("channel").notNull(),
  latestMessage: text("latest_message").notNull(),
  draftText: text("draft_text").notNull(),
  draftMode: text("draft_mode").notNull().$defaultFn(() => "review"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  handledAt: integer("handled_at", { mode: "timestamp_ms" }),
});
