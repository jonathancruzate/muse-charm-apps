// Drizzle schema for News (slug: news).
//
// `stories` holds the current published edition; publishStories
// replaces the set, preserving chat-owned fields (status, note,
// updatedFromChatAt) where the headline matches.
// `agent_requests` is the durable handoff outbox (insert first,
// then spawn; handled is the dedupe flag). `messages` is the
// in-Space chat pane conversation. `continue_updates` is the
// append-only write-back log.
//
// Continue with Muse: governed by the local-continue-with-muse
// skill (the local-continue-with-muse skill in the Muse environment)
// and its references/origin-loop-contract.md.
// continue_contract_version: 3

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const stories = sqliteTable("stories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  headline: text("headline").notNull(),
  source: text("source").notNull(),
  section: text("section"),
  summary: text("summary").notNull(),
  url: text("url"),
  publishedAt: integer("published_at", { mode: "timestamp_ms" }).notNull(),
  fetchedAt: integer("fetched_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  status: text("status"),
  note: text("note"),
  updatedFromChatAt: integer("updated_from_chat_at"),
});

export const agentRequests = sqliteTable("agent_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  intent: text("intent"),
  payload: text("payload"),
  handled: integer("handled", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  originSlug: text("origin_slug"),
  originItemKey: text("origin_item_key"),
  originTag: text("origin_tag"),
});

export const continueUpdates = sqliteTable("continue_updates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  updateId: text("update_id").unique(),
  requestId: integer("request_id"),
  originTag: text("origin_tag"),
  itemKey: text("item_key"),
  patch: text("patch"),
  changeNote: text("change_note"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const messages = sqliteTable("messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  role: text("role").notNull(),
  text: text("text").notNull(),
  requestId: integer("request_id"),
  replyId: text("reply_id").unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});


