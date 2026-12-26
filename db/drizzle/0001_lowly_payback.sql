CREATE TABLE `bank` (
	`id` text PRIMARY KEY NOT NULL,
	`prompt` text NOT NULL,
	`options` text NOT NULL,
	`correct` integer NOT NULL,
	`why` text,
	`icon` text,
	`difficulty` integer,
	`category` text,
	`at` integer
);
