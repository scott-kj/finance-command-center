CREATE TABLE `assets` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`type` text NOT NULL,
	`current_value` real NOT NULL,
	`purchase_value` real NOT NULL,
	`growth_rate` real DEFAULT 0,
	`last_updated` text,
	`notes` text,
	`synced_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `insurance_policies` (
	`id` text PRIMARY KEY NOT NULL,
	`policy_name` text NOT NULL,
	`provider` text NOT NULL,
	`type` text NOT NULL,
	`coverage` real NOT NULL,
	`annual_premium` real NOT NULL,
	`status` text NOT NULL,
	`beneficiary` text NOT NULL,
	`start_date` text NOT NULL,
	`maturity_date` text NOT NULL,
	`tax_deductible` integer DEFAULT false,
	`synced_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `kpi_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`total_gross_inflow` real NOT NULL,
	`total_gross_outflow` real NOT NULL,
	`monthly_surplus` real NOT NULL,
	`gross_rental_revenue` real NOT NULL,
	`total_mortgage_expense` real NOT NULL,
	`net_rental_cash_flow` real NOT NULL,
	`living_expenses` real NOT NULL,
	`dca_investments` real NOT NULL,
	`total_net_worth` real NOT NULL,
	`total_assets` real NOT NULL,
	`total_liabilities` real NOT NULL,
	`debt_to_asset_ratio` real NOT NULL,
	`dscr` real NOT NULL,
	`cap_rate` real NOT NULL,
	`occupancy_rate` real NOT NULL,
	`computed_at` text NOT NULL,
	`notion_synced_at` text
);
--> statement-breakpoint
CREATE TABLE `milestones` (
	`id` text PRIMARY KEY NOT NULL,
	`milestone` text NOT NULL,
	`phase` text NOT NULL,
	`target_year` integer NOT NULL,
	`target_age` integer NOT NULL,
	`target_net_worth` real NOT NULL,
	`status` text NOT NULL,
	`key_actions` text,
	`synced_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `properties` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`unit_number` text NOT NULL,
	`status` text NOT NULL,
	`purchase_price` real NOT NULL,
	`market_value` real NOT NULL,
	`outstanding_loan` real NOT NULL,
	`monthly_rent` real NOT NULL,
	`monthly_mortgage` real NOT NULL,
	`net_cash_flow` real NOT NULL,
	`tenant_name` text,
	`lease_expiry` text,
	`equity_percent` real,
	`notion_updated` text,
	`synced_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `properties_unit_number_unique` ON `properties` (`unit_number`);--> statement-breakpoint
CREATE TABLE `rental_fees` (
	`id` text PRIMARY KEY NOT NULL,
	`unit_number` text NOT NULL,
	`period` text NOT NULL,
	`amount` real NOT NULL,
	`status` text NOT NULL,
	`notes` text,
	`source` text DEFAULT 'notion',
	`synced_at` text NOT NULL,
	FOREIGN KEY (`unit_number`) REFERENCES `properties`(`unit_number`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rental_fees_unit_number_period_unique` ON `rental_fees` (`unit_number`,`period`);--> statement-breakpoint
CREATE TABLE `sync_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source` text NOT NULL,
	`db_name` text,
	`status` text NOT NULL,
	`records` integer DEFAULT 0,
	`error` text,
	`started_at` text NOT NULL,
	`ended_at` text
);
--> statement-breakpoint
CREATE TABLE `tax_deductions` (
	`id` text PRIMARY KEY NOT NULL,
	`item` text NOT NULL,
	`tax_year` integer NOT NULL,
	`category` text NOT NULL,
	`amount` real NOT NULL,
	`max_deductible` real NOT NULL,
	`claimed` integer DEFAULT false,
	`document_ref` text,
	`synced_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`description` text NOT NULL,
	`date` text NOT NULL,
	`type` text NOT NULL,
	`category` text NOT NULL,
	`amount` real NOT NULL,
	`account` text,
	`recurring` integer DEFAULT false,
	`source` text DEFAULT 'notion',
	`notes` text,
	`synced_at` text NOT NULL
);
