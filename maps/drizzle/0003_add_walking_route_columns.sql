ALTER TABLE `trips` ADD COLUMN `walk_steps_json` text;
--> statement-breakpoint
ALTER TABLE `trips` ADD COLUMN `walk_distance_m` integer;
--> statement-breakpoint
ALTER TABLE `trips` ADD COLUMN `walk_polyline` text;
--> statement-breakpoint
ALTER TABLE `trips` ADD COLUMN `walk_status` text DEFAULT 'unverified' NOT NULL;
--> statement-breakpoint
ALTER TABLE `trips` ADD COLUMN `walk_synced_at` integer;
