CREATE TABLE `admin_password_resets` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`used_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
