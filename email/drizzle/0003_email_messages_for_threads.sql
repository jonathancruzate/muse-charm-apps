CREATE TABLE email_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id INTEGER NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  external_message_id TEXT,
  mailbox TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  preview TEXT NOT NULL,
  body_excerpt TEXT,
  at INTEGER NOT NULL,
  unread INTEGER NOT NULL DEFAULT 0,
  has_attachment INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO email_messages (thread_id, dedupe_key, external_message_id, mailbox, sender_name, sender_email, subject, preview, body_excerpt, at, unread, has_attachment, created_at)
SELECT id, 'legacy:' || id, external_message_id, mailbox, sender_name, sender_email, subject, preview, body_excerpt, last_at, unread, has_attachment, created_at FROM email_threads;
