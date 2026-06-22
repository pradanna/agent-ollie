-- Migration 003: Allow NULL quadrant for Inbox/Backlog feature
-- Tasks with quadrant = NULL are considered "inbox" items (unprocessed)

USE `ollie_todo`;

ALTER TABLE `tasks`
  MODIFY COLUMN `quadrant`
    TINYINT UNSIGNED NULL DEFAULT NULL
    COMMENT 'NULL=inbox, 1=Q1 Penting&Mendesak, 2=Q2 Penting&TakMendesak, 3=Q3 TakPenting&Mendesak, 4=Q4 Eliminasi';
