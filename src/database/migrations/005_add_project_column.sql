-- Migration 005: Add project column to tasks table
USE `ollie_todo`;
ALTER TABLE `tasks` ADD COLUMN `project` VARCHAR(100) NULL DEFAULT NULL AFTER `category`;
