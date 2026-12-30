CREATE TABLE `pl_rooms` (
	`code` text PRIMARY KEY NOT NULL,
	`host` text NOT NULL,
	`driver` text NOT NULL,
	`engineer` text NOT NULL,
	`touched` integer NOT NULL,
	`state` text,
	`direct` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `pl_timeout` ON `pl_rooms` (`touched`);--> statement-breakpoint
CREATE TABLE `pl_seats` (
	`code` text NOT NULL,
	`role` text NOT NULL,
	`client` text NOT NULL,
	`stamp` integer NOT NULL,
	`pin` text NOT NULL,
	`status` text NOT NULL,
	`seq` integer DEFAULT 0 NOT NULL,
	`ack` integer DEFAULT 0 NOT NULL,
	`input` text,
	`command` text,
	PRIMARY KEY(`code`, `role`),
	FOREIGN KEY (`code`) REFERENCES `pl_rooms`(`code`) ON UPDATE no action ON DELETE cascade
);
