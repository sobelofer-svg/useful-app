CREATE TABLE `child` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`iep_start_date` text NOT NULL,
	`iep_end_date` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `contact` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`child_id` integer NOT NULL,
	`date` text NOT NULL,
	`type` text NOT NULL,
	`person` text,
	`note` text NOT NULL,
	`attachment_path` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`child_id`) REFERENCES `child`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "contact_type_valid" CHECK("contact"."type" IN ('email', 'call', 'meeting', 'other'))
);
--> statement-breakpoint
CREATE INDEX `contact_child_date_idx` ON `contact` (`child_id`,`date`);--> statement-breakpoint
CREATE TABLE `service` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`child_id` integer NOT NULL,
	`name` text NOT NULL,
	`minutes_required` integer NOT NULL,
	`frequency` text NOT NULL,
	`provider` text,
	`setting` text,
	`start_date` text NOT NULL,
	`end_date` text,
	`archived` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`child_id`) REFERENCES `child`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "service_minutes_required_positive" CHECK("service"."minutes_required" > 0),
	CONSTRAINT "service_frequency_valid" CHECK("service"."frequency" IN ('week', 'month', 'iep_period'))
);
--> statement-breakpoint
CREATE TABLE `session` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`service_id` integer NOT NULL,
	`date` text NOT NULL,
	`status` text NOT NULL,
	`minutes` integer NOT NULL,
	`note` text,
	`photo_path` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`service_id`) REFERENCES `service`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "session_minutes_non_negative" CHECK("session"."minutes" >= 0),
	CONSTRAINT "session_status_valid" CHECK("session"."status" IN ('delivered', 'partial', 'missed'))
);
--> statement-breakpoint
CREATE INDEX `session_service_date_idx` ON `session` (`service_id`,`date`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
