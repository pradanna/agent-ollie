-- Migration 004: Add due_time column to tasks table
USE `ollie_todo`;
ALTER TABLE `tasks` ADD COLUMN `due_time` VARCHAR(8) NULL DEFAULT NULL AFTER `due_date`;
