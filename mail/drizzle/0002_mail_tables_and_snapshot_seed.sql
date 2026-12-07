-- Mail tables + FICTIONAL SAMPLE seed data.
--
-- Every row below is invented sample data for the open-source template:
-- PINs are "000000", the only QR asset is qr-sample.png (which encodes the
-- harmless text "SAMPLE-PICKUP-0000"), tracking numbers are all-zero
-- placeholders, and all merchants, senders, and locations are fictional.
-- In a private deployment, replace these INSERTs with your own snapshot.
DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE pickups (
  id TEXT PRIMARY KEY,
  pin TEXT NOT NULL,
  qr_asset TEXT NOT NULL,
  package_count INTEGER NOT NULL DEFAULT 1,
  contents TEXT,
  contents_ref TEXT,
  locations TEXT NOT NULL DEFAULT '',
  delivered_at INTEGER NOT NULL,
  picked_up_at INTEGER
);
--> statement-breakpoint
CREATE TABLE transit_packages (
  id TEXT PRIMARY KEY,
  carrier TEXT NOT NULL,
  merchant TEXT,
  description TEXT,
  status_text TEXT,
  estimated_delivery TEXT,
  current_location TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE mail_days (
  id TEXT PRIMARY KEY,
  digest_date TEXT NOT NULL,
  mailpiece_count INTEGER NOT NULL DEFAULT 0,
  package_count INTEGER NOT NULL DEFAULT 0,
  senders TEXT
);
--> statement-breakpoint
CREATE TABLE returns (
  id TEXT PRIMARY KEY,
  merchant TEXT NOT NULL,
  item TEXT NOT NULL,
  refund TEXT,
  carrier TEXT,
  dropoff TEXT,
  deadline TEXT,
  status TEXT NOT NULL DEFAULT 'to_return',
  note TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
INSERT INTO pickups (id, pin, qr_asset, package_count, contents, contents_ref, locations, delivered_at, picked_up_at) VALUES
  ('pickup-sample-1', '000000', 'qr-sample.png', 1, 'Sample Store: Sample Wireless Charger', 'Sample order SAMPLE-0001 · Tracking 1Z0000000000000000', 'A1 (XSMALL)', 1767627000000, NULL),
  ('pickup-sample-2', '000000', 'qr-sample.png', 2, 'Sample Shop: Sample Notebook Set', 'Sample order SAMPLE-0002 · Tracking 1Z0000000000000001', 'A2 (SMALL) · Envelope', 1767550320000, NULL),
  ('pickup-sample-3', '000000', 'qr-sample.png', 1, NULL, NULL, 'Envelope', 1767444300000, NULL);
--> statement-breakpoint
INSERT INTO transit_packages (id, carrier, merchant, description, status_text, estimated_delivery, current_location, sort_order) VALUES
  ('transit-sample-1', 'UPS', 'Sample Store', 'SAMPLE package · Tracking 1Z0000000000000000', 'In transit (SAMPLE)', 'Friday, January 9, 2026', 'Sample Distribution Center', 0),
  ('transit-sample-2', 'USPS', 'Sample Books', 'SAMPLE package · Tracking 9400000000000000000000', 'Out for delivery (SAMPLE)', 'Monday, January 5, 2026', 'Sample City, ST 00000', 1);
--> statement-breakpoint
INSERT INTO mail_days (id, digest_date, mailpiece_count, package_count, senders) VALUES
  ('2026-01-05', '2026-01-05', 2, 1, 'Sample Bank · City Utilities'),
  ('2026-01-04', '2026-01-04', 1, 0, 'Sample Post Office'),
  ('2026-01-03', '2026-01-03', 3, 1, NULL);
--> statement-breakpoint
INSERT INTO returns (id, merchant, item, refund, carrier, dropoff, deadline, status, note, sort_order) VALUES
  ('return-sample-1', 'Sample Store', 'Sample phone case', '$12.99 (SAMPLE)', 'UPS', 'UPS drop-off · prepaid label', 'Fri, Jan 30', 'to_return', 'Fictional sample return. In a private deployment this note would carry the real drop-off instructions and refund watch details.', 0);
