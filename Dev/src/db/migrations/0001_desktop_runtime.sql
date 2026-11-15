-- 0001_desktop_runtime — schema version 2 (see src/db/migrate.ts STEPS[1])
-- Optional local PIN lock, user-chosen master workbook path, UI locale, app metadata.
ALTER TABLE `user_settings` ADD `pin_hash` text;--> statement-breakpoint
ALTER TABLE `user_settings` ADD `pin_enabled` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `user_settings` ADD `master_workbook_path` text;--> statement-breakpoint
ALTER TABLE `user_settings` ADD `locale` text DEFAULT 'en' NOT NULL;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `app_meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text
);--> statement-breakpoint
INSERT INTO `app_meta` (`key`, `value`) VALUES ('schema_version', '2') ON CONFLICT(`key`) DO UPDATE SET `value` = excluded.`value`;
