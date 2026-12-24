ALTER TABLE `Comment` ADD `notifiedAt` integer;--> statement-breakpoint
-- Comments that predate alerts count as sent, so the first run skips them.
UPDATE `Comment` SET `notifiedAt` = unixepoch();
