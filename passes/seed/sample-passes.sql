-- Fictional sample passes for the Passes (Charm App) template.
--
-- ALL DATA IN THIS FILE IS INVENTED. The titles, venue, seats, order
-- numbers, and QR payloads below do not correspond to any real ticket,
-- purchase, or person. The QR payloads are plain text ("SAMPLE-PASS-...")
-- that the app renders into a QR code with its bundled qrcode-generator;
-- they will not scan as valid tickets anywhere.
--
-- Apply after the drizzle migrations have created the `passes` table,
-- or insert the same values through the app's `addPass` action.
-- Timestamps are epoch milliseconds (the schema's timestamp_ms mode):
--   created_at 1796644800000 = 2026-12-07 12:00 UTC
--   event_at   1800127800000 = 2027-01-16 19:30 UTC (sample movie)
--   event_at   1803153600000 = 2027-02-20 20:00 UTC (sample concert)

INSERT INTO passes (title, venue, detail, event_at, qr_payload, qr_image_blob_key, used_at, created_at)
VALUES (
  'Galaxy Adventure',
  'Sample Cinema',
  'Row F, Seat 12 · Order SAMPLE-0000',
  1800127800000,
  'SAMPLE-PASS-0000',
  NULL,
  NULL,
  1796644800000
);

INSERT INTO passes (title, venue, detail, event_at, qr_payload, qr_image_blob_key, used_at, created_at)
VALUES (
  'Starlight Live in Concert',
  'Sample Arena',
  'Section 101, Row C, Seat 5 · Order SAMPLE-0001',
  1803153600000,
  'SAMPLE-PASS-0001',
  NULL,
  NULL,
  1796644800000
);
