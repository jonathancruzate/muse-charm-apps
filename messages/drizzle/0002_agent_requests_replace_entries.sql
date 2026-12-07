DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE agent_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_name TEXT NOT NULL,
  channel TEXT NOT NULL,
  latest_message TEXT NOT NULL,
  draft_text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  handled_at INTEGER
);
