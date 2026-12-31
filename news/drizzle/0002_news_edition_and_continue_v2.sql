DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE stories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  headline TEXT NOT NULL,
  source TEXT NOT NULL,
  section TEXT,
  summary TEXT NOT NULL,
  url TEXT,
  published_at INTEGER NOT NULL,
  fetched_at INTEGER NOT NULL,
  status TEXT,
  note TEXT,
  updated_from_chat_at INTEGER
);
--> statement-breakpoint
CREATE TABLE agent_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  intent TEXT,
  payload TEXT,
  handled INTEGER NOT NULL DEFAULT 0,
  delivered_at INTEGER,
  created_at INTEGER NOT NULL,
  origin_slug TEXT,
  origin_item_key TEXT,
  origin_tag TEXT
);
--> statement-breakpoint
CREATE TABLE continue_updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  update_id TEXT UNIQUE,
  request_id INTEGER,
  origin_tag TEXT,
  item_key TEXT,
  patch TEXT,
  change_note TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL,
  text TEXT NOT NULL,
  request_id INTEGER,
  reply_id TEXT UNIQUE,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE space_chat (
  id INTEGER PRIMARY KEY,
  chat_id TEXT,
  chat_url TEXT,
  chat_name TEXT,
  updated_at INTEGER
);
