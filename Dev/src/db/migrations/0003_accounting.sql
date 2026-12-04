-- Schema version 4; runtime applies the equivalent append-only step in db/migrate.ts.
-- Accounting history is independent of the master workbook's planning transactions.
CREATE TABLE IF NOT EXISTS `accounting_wallets` (
  `id` text PRIMARY KEY NOT NULL,
  `name` text NOT NULL,
  `currency` text NOT NULL,
  `import_name` text,
  `opening_balance_minor` integer DEFAULT 0 NOT NULL,
  `created_at` text NOT NULL,
  CONSTRAINT `accounting_wallet_name_currency` UNIQUE (`name`, `currency`),
  CONSTRAINT `accounting_wallet_import_currency` UNIQUE (`import_name`, `currency`)
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `accounting_transactions` (
  `id` text PRIMARY KEY NOT NULL,
  `date` text NOT NULL,
  `type` text NOT NULL,
  `amount_minor` integer NOT NULL,
  `wallet_id` text NOT NULL REFERENCES `accounting_wallets`(`id`),
  `transfer_wallet_id` text REFERENCES `accounting_wallets`(`id`),
  `category` text NOT NULL,
  `note` text DEFAULT '' NOT NULL,
  `source` text NOT NULL,
  `import_key` text UNIQUE,
  `with_person` text DEFAULT '' NOT NULL,
  `event` text DEFAULT '' NOT NULL,
  `members` text DEFAULT '' NOT NULL,
  `exclude_from_report` integer DEFAULT 0 NOT NULL,
  `metadata_edited` integer DEFAULT 0 NOT NULL,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `accounting_transactions_date` ON `accounting_transactions` (`date`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `accounting_transactions_wallet` ON `accounting_transactions` (`wallet_id`);--> statement-breakpoint
INSERT INTO `app_meta` (`key`, `value`) VALUES ('schema_version', '4') ON CONFLICT(`key`) DO UPDATE SET `value` = excluded.`value`;
