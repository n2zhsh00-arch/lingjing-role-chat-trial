CREATE TABLE `daily_chat_preferences` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`character_id` text NOT NULL,
	`mode` text NOT NULL,
	`selected_at` text NOT NULL,
	`expires_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_daily_chat_preferences_user_character` ON `daily_chat_preferences` (`user_id`,`character_id`);--> statement-breakpoint
CREATE INDEX `idx_daily_chat_preferences_user_expiry` ON `daily_chat_preferences` (`user_id`,`expires_at`);