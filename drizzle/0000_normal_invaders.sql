CREATE TABLE `accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`platform` text DEFAULT 'douyin' NOT NULL,
	`name` text NOT NULL,
	`persona` text,
	`notes` text,
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entity` text NOT NULL,
	`entity_id` integer,
	`action` text NOT NULL,
	`detail` text,
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `compare_snapshots` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`product_ids` text NOT NULL,
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `competitors` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`platform` text DEFAULT 'douyin',
	`url` text,
	`notes` text,
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `contents` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer,
	`account_id` integer,
	`type` text DEFAULT 'script' NOT NULL,
	`title` text,
	`body` text,
	`version` integer DEFAULT 1 NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`scheduled_at` integer,
	`published_at` integer,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `contents_product_idx` ON `contents` (`product_id`);--> statement-breakpoint
CREATE TABLE `daily_metrics` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`product_id` integer NOT NULL,
	`plays` integer DEFAULT 0,
	`clicks` integer DEFAULT 0,
	`orders` integer DEFAULT 0,
	`gmv` real DEFAULT 0,
	`commission` real DEFAULT 0,
	`refunds` real DEFAULT 0,
	`created_at` integer,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `daily_metrics_date_product_idx` ON `daily_metrics` (`date`,`product_id`);--> statement-breakpoint
CREATE TABLE `decision_reasons` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer NOT NULL,
	`decision` text NOT NULL,
	`tag` text NOT NULL,
	`note` text,
	`sales30d_at_decision` integer,
	`commission_rate_at_decision` real,
	`created_at` integer,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `decision_product_idx` ON `decision_reasons` (`product_id`);--> statement-breakpoint
CREATE INDEX `decision_tag_idx` ON `decision_reasons` (`tag`);--> statement-breakpoint
CREATE INDEX `decision_kind_idx` ON `decision_reasons` (`decision`);--> statement-breakpoint
CREATE TABLE `dedupe_candidates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`left_product_id` integer NOT NULL,
	`right_product_id` integer NOT NULL,
	`level` integer NOT NULL,
	`similarity` real,
	`reason` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer,
	`resolved_at` integer,
	FOREIGN KEY (`left_product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`right_product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `dedupe_status_idx` ON `dedupe_candidates` (`status`);--> statement-breakpoint
CREATE UNIQUE INDEX `dedupe_pair_idx` ON `dedupe_candidates` (`left_product_id`,`right_product_id`);--> statement-breakpoint
CREATE TABLE `finance_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer,
	`type` text NOT NULL,
	`amount` real NOT NULL,
	`occurred_on` text NOT NULL,
	`note` text,
	`created_at` integer,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `finance_product_idx` ON `finance_entries` (`product_id`);--> statement-breakpoint
CREATE TABLE `import_batches` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_name` text NOT NULL,
	`mode` text DEFAULT 'paste' NOT NULL,
	`rows_detected` integer DEFAULT 0 NOT NULL,
	`rows_success` integer DEFAULT 0 NOT NULL,
	`rows_skipped` integer DEFAULT 0 NOT NULL,
	`rows_failed` integer DEFAULT 0 NOT NULL,
	`conflict_policy` text DEFAULT 'skip' NOT NULL,
	`field_mapping_id` integer,
	`report` text,
	`status` text DEFAULT 'done' NOT NULL,
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `import_field_mappings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`source_type` text,
	`mapping` text NOT NULL,
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` text,
	`product_id` integer,
	`date` text NOT NULL,
	`quantity` integer DEFAULT 1,
	`gmv` real DEFAULT 0,
	`commission` real DEFAULT 0,
	`refunds` real DEFAULT 0,
	`status` text DEFAULT 'paid',
	`created_at` integer,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `orders_product_idx` ON `orders` (`product_id`);--> statement-breakpoint
CREATE TABLE `product_list_views` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`visible_cols` text,
	`col_order` text,
	`frozen_cols` integer DEFAULT 2 NOT NULL,
	`filters` text,
	`sort` text,
	`is_default` integer DEFAULT false,
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `product_scores` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer NOT NULL,
	`scorecard_id` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`total_score` real NOT NULL,
	`dim_scores` text NOT NULL,
	`item_scores` text NOT NULL,
	`gated` integer DEFAULT false NOT NULL,
	`gated_reasons` text,
	`computed_at` integer,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`scorecard_id`) REFERENCES `scorecards`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_scores_unique_idx` ON `product_scores` (`product_id`,`scorecard_id`,`version`);--> statement-breakpoint
CREATE INDEX `product_scores_card_idx` ON `product_scores` (`scorecard_id`);--> statement-breakpoint
CREATE TABLE `product_sources` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer NOT NULL,
	`source_type` text DEFAULT 'manual' NOT NULL,
	`batch_name` text,
	`detail` text,
	`occurred_at` integer,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `product_tags` (
	`product_id` integer NOT NULL,
	`tag_id` integer NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_tags_pk` ON `product_tags` (`product_id`,`tag_id`);--> statement-breakpoint
CREATE TABLE `products` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`platform` text DEFAULT 'douyin' NOT NULL,
	`external_id` text,
	`url` text,
	`title` text NOT NULL,
	`main_image` text,
	`category` text,
	`price` real,
	`commission_rate` real,
	`estimated_commission` real,
	`sales_30d` integer DEFAULT 0,
	`rating` real,
	`shop_name` text,
	`influencer_count` integer DEFAULT 0,
	`competitor_count` integer DEFAULT 0,
	`free_shipping` integer DEFAULT true,
	`return_rate` real DEFAULT 0,
	`sales_7d` integer,
	`sales_7d_prev` integer,
	`category_heat` real,
	`top_monopoly` integer,
	`has_targeted_high` integer,
	`shipping_hours` real,
	`shop_score` real,
	`visual_diff_points` integer,
	`needs_pro_gear` integer,
	`has_before_after` integer,
	`filmability_manual` integer,
	`collected_count` integer DEFAULT 1 NOT NULL,
	`merged_into` integer,
	`image_phash` text,
	`title_norm` text,
	`status` text DEFAULT 'candidate' NOT NULL,
	`eliminate_reason` text,
	`notes` text,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE INDEX `products_status_idx` ON `products` (`status`);--> statement-breakpoint
CREATE INDEX `products_category_idx` ON `products` (`category`);--> statement-breakpoint
CREATE INDEX `products_title_norm_idx` ON `products` (`title_norm`);--> statement-breakpoint
CREATE INDEX `products_merged_into_idx` ON `products` (`merged_into`);--> statement-breakpoint
CREATE UNIQUE INDEX `products_platform_external_idx` ON `products` (`platform`,`external_id`);--> statement-breakpoint
CREATE TABLE `samples` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer NOT NULL,
	`supplier_id` integer,
	`status` text DEFAULT 'pending' NOT NULL,
	`tracking_no` text,
	`cost` real DEFAULT 0,
	`sent_at` integer,
	`received_at` integer,
	`notes` text,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `scorecard_dimensions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`scorecard_id` integer NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`weight` integer DEFAULT 20 NOT NULL,
	`score_mode` text DEFAULT 'computed' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`scorecard_id`) REFERENCES `scorecards`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `scorecard_dimensions_card_idx` ON `scorecard_dimensions` (`scorecard_id`);--> statement-breakpoint
CREATE TABLE `scorecard_gates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`scorecard_id` integer NOT NULL,
	`field` text NOT NULL,
	`op` text NOT NULL,
	`threshold` real NOT NULL,
	`label` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`scorecard_id`) REFERENCES `scorecards`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `scorecard_gates_card_idx` ON `scorecard_gates` (`scorecard_id`);--> statement-breakpoint
CREATE TABLE `scorecard_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`dimension_id` integer NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`direction` text DEFAULT 'positive' NOT NULL,
	`norm_lo` real,
	`norm_hi` real,
	`bool_good` real DEFAULT 100,
	`bool_bad` real DEFAULT 0,
	`weight` integer DEFAULT 0 NOT NULL,
	`missing_policy` text DEFAULT 'skip' NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`dimension_id`) REFERENCES `scorecard_dimensions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `scorecard_items_dim_idx` ON `scorecard_items` (`dimension_id`);--> statement-breakpoint
CREATE TABLE `scorecard_versions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`scorecard_id` integer NOT NULL,
	`version` integer NOT NULL,
	`snapshot` text NOT NULL,
	`change_note` text,
	`created_at` integer,
	FOREIGN KEY (`scorecard_id`) REFERENCES `scorecards`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `scorecard_versions_card_ver_idx` ON `scorecard_versions` (`scorecard_id`,`version`);--> statement-breakpoint
CREATE TABLE `scorecards` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`bound_categories` text,
	`current_version` integer DEFAULT 1 NOT NULL,
	`is_default` integer DEFAULT false,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `suppliers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`contact` text,
	`phone` text,
	`platform` text,
	`notes` text,
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `tags` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tags_name_unique` ON `tags` (`name`);--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`title` text NOT NULL,
	`product_id` integer,
	`due_date` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`note` text,
	`created_at` integer,
	`completed_at` integer,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`username` text NOT NULL,
	`password_hash` text NOT NULL,
	`created_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);