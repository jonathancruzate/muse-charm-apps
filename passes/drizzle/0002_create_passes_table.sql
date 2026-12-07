DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE passes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  venue TEXT,
  detail TEXT,
  event_at INTEGER,
  qr_payload TEXT,
  qr_image_blob_key TEXT,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
