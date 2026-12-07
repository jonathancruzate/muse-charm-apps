DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE trips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'trip',
  origin_label TEXT NOT NULL,
  origin_address TEXT NOT NULL,
  dest_label TEXT NOT NULL,
  dest_address TEXT NOT NULL,
  origin_lat REAL,
  origin_lng REAL,
  dest_lat REAL,
  dest_lng REAL,
  mode TEXT NOT NULL DEFAULT 'TRANSIT',
  duration_sec INTEGER,
  distance_m INTEGER,
  steps_json TEXT,
  status TEXT NOT NULL DEFAULT 'unverified',
  target_arrival TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  synced_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE sync_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  last_sync_at INTEGER,
  last_status TEXT NOT NULL DEFAULT 'never',
  last_message TEXT
);
