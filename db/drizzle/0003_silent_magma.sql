CREATE TABLE `factory_batches` (
	`id` text PRIMARY KEY NOT NULL,
	`topic` text NOT NULL,
	`difficulty` integer NOT NULL,
	`languages` text NOT NULL,
	`model` text NOT NULL,
	`validator` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `factory_questions` (
	`id` text PRIMARY KEY NOT NULL,
	`batch` text NOT NULL,
	`status` text NOT NULL,
	`content` text,
	`validation` text,
	`error` text,
	`revision` integer DEFAULT 0 NOT NULL,
	`updated` integer NOT NULL,
	FOREIGN KEY (`batch`) REFERENCES `factory_batches`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `factory_batch` ON `factory_questions` (`batch`);--> statement-breakpoint
CREATE TABLE `question_translations` (
	`question` text NOT NULL,
	`lang` text NOT NULL,
	`prompt` text NOT NULL,
	`options` text NOT NULL,
	`why` text NOT NULL,
	PRIMARY KEY(`question`, `lang`),
	FOREIGN KEY (`question`) REFERENCES `bank`(`id`) ON UPDATE no action ON DELETE cascade
);
