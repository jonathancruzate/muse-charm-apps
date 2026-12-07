DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE email_threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mailbox TEXT NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  external_thread_id TEXT NOT NULL,
  external_message_id TEXT,
  sender_name TEXT NOT NULL,
  sender_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  preview TEXT NOT NULL,
  body_excerpt TEXT,
  last_at INTEGER NOT NULL,
  unread INTEGER NOT NULL DEFAULT 0,
  has_attachment INTEGER NOT NULL DEFAULT 0,
  draft_text TEXT,
  draft_label TEXT,
  message_count INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE agent_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id INTEGER NOT NULL,
  external_thread_id TEXT NOT NULL,
  sender TEXT NOT NULL,
  email_address TEXT NOT NULL,
  subject TEXT NOT NULL,
  mailbox TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  draft_text TEXT,
  handled INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
