-- 0002_industry_theme — schema version 3 (see src/db/migrate.ts STEPS[2])
-- Industry / sector on Investment_Portfolio holdings; UI theme preference (dark | light).
ALTER TABLE `investment_holdings` ADD `industry` text;--> statement-breakpoint
ALTER TABLE `user_settings` ADD `theme` text DEFAULT 'dark' NOT NULL;--> statement-breakpoint
INSERT INTO `app_meta` (`key`, `value`) VALUES ('schema_version', '3') ON CONFLICT(`key`) DO UPDATE SET `value` = excluded.`value`;
