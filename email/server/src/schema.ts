// Drizzle schema for Email (Charm App).
//
// `email_threads` mirrors the Email space's thread rows: real Gmail and
// Outlook threads ingested by the refresh pipeline (refreshEmail spawns
// a background task that reads both mailboxes through their connector
// CLIs and lands rows through saveRefresh, deduped by mailbox + thread
// id). `meta` holds refresh stamps and the source-reported unread
// totals. `agent_requests` is the Continue with Muse outbox: one row
// per handoff tap, carrying a snapshot of the email so the agent can
// open the draft discussion without re-reading the thread table.

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const emailThreads = sqliteTable("email_threads", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  mailbox: text("mailbox", { enum: ["gmail", "outlook"] }).notNull(),
  dedupeKey: text("dedupe_key").notNull().unique(),
  externalThreadId: text("external_thread_id").notNull(),
  externalMessageId: text("external_message_id"),
  senderName: text("sender_name").notNull(),
  senderEmail: text("sender_email").notNull(),
  subject: text("subject").notNull(),
  preview: text("preview").notNull(),
  bodyExcerpt: text("body_excerpt"),
  lastAt: integer("last_at", { mode: "timestamp_ms" }).notNull(),
  unread: integer("unread", { mode: "boolean" }).notNull().default(false),
  hasAttachment: integer("has_attachment", { mode: "boolean" })
    .notNull()
    .default(false),
  draftText: text("draft_text"),
  draftLabel: text("draft_label"),
  messageCount: integer("message_count").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// One row per individual message inside a thread row. Threads are
// grouped at read time: messages sharing a mailbox + external thread
// id form a conversation, and conversations in Gmail and Outlook with
// the same normalized subject and a shared participant are merged
// into one cross-mailbox thread.
export const emailMessages = sqliteTable("email_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  threadId: integer("thread_id").notNull(),
  dedupeKey: text("dedupe_key").notNull().unique(),
  externalMessageId: text("external_message_id"),
  mailbox: text("mailbox", { enum: ["gmail", "outlook"] }).notNull(),
  senderName: text("sender_name").notNull(),
  senderEmail: text("sender_email").notNull(),
  subject: text("subject").notNull(),
  preview: text("preview").notNull(),
  bodyExcerpt: text("body_excerpt"),
  at: integer("at", { mode: "timestamp_ms" }).notNull(),
  unread: integer("unread", { mode: "boolean" }).notNull().default(false),
  hasAttachment: integer("has_attachment", { mode: "boolean" })
    .notNull()
    .default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const meta = sqliteTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const agentRequests = sqliteTable("agent_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  threadId: integer("thread_id").notNull(),
  externalThreadId: text("external_thread_id").notNull(),
  sender: text("sender").notNull(),
  emailAddress: text("email_address").notNull(),
  subject: text("subject").notNull(),
  mailbox: text("mailbox").notNull(),
  excerpt: text("excerpt").notNull(),
  draftText: text("draft_text"),
  intent: text("intent", { enum: ["discuss", "edit", "send"] })
    .notNull()
    .default("discuss"),
  hasAttachment: integer("has_attachment", { mode: "boolean" })
    .notNull()
    .default(false),
  handled: integer("handled", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
