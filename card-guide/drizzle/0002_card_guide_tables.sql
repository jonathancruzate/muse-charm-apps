DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE guide_meta (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  data_as_of TEXT NOT NULL,
  period_label TEXT NOT NULL,
  missed_total TEXT NOT NULL,
  footer_text TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE locations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sort INTEGER NOT NULL,
  merchant TEXT NOT NULL,
  tag TEXT,
  spend_label TEXT NOT NULL,
  action_prefix TEXT NOT NULL,
  card_ref TEXT NOT NULL,
  pct TEXT NOT NULL,
  pct_label TEXT NOT NULL,
  pct_tone TEXT NOT NULL,
  hero INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sort INTEGER NOT NULL,
  name TEXT NOT NULL,
  tag TEXT,
  meta TEXT,
  card_ref TEXT NOT NULL,
  card_suffix TEXT,
  pct TEXT NOT NULL,
  pct_label TEXT NOT NULL,
  pct_tone TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE caps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sort INTEGER NOT NULL,
  title TEXT NOT NULL,
  used_label TEXT NOT NULL,
  cap_label TEXT NOT NULL,
  pct_used INTEGER NOT NULL,
  used_text TEXT NOT NULL,
  left_text TEXT NOT NULL,
  has_bar INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sort INTEGER NOT NULL,
  name TEXT NOT NULL,
  tag TEXT,
  tag_tone TEXT NOT NULL,
  meta TEXT NOT NULL,
  value_label TEXT NOT NULL,
  value_sub TEXT NOT NULL,
  value_tone TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE misses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sort INTEGER NOT NULL,
  label TEXT NOT NULL,
  amount_label TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE wallet_cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sort INTEGER NOT NULL,
  name TEXT NOT NULL,
  last4 TEXT NOT NULL,
  spend_label TEXT NOT NULL,
  tx_count INTEGER NOT NULL,
  role TEXT NOT NULL
);
