-- Migration 001: Create tasks table
-- Eisenhower Matrix priority system (Q1-Q4)

CREATE DATABASE IF NOT EXISTS `ollie_todo`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `ollie_todo`;

CREATE TABLE IF NOT EXISTS `tasks` (
  `id`          INT UNSIGNED    NOT NULL AUTO_INCREMENT,
  `title`       VARCHAR(255)    NOT NULL,
  `description` TEXT            NULL,
  
  -- Eisenhower Matrix quadrant (1-4)
  -- Q1: Penting & Mendesak    (🔴)
  -- Q2: Penting & Tidak Mendesak (🟢)
  -- Q3: Tidak Penting & Mendesak  (🟡)
  -- Q4: Tidak Penting & Tidak Mendesak (⚫)
  `quadrant`    TINYINT UNSIGNED NOT NULL DEFAULT 2 COMMENT '1=Q1,2=Q2,3=Q3,4=Q4',
  
  `category`    VARCHAR(100)    NULL DEFAULT NULL COMMENT 'kerja, pribadi, project, dll',
  
  -- Status workflow
  `status`      ENUM('pending','in_progress','done','cancelled')
                NOT NULL DEFAULT 'pending',
  
  `progress`    TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0-100 percent',
  
  `due_date`    DATE            NULL DEFAULT NULL,
  `week_number` TINYINT UNSIGNED NULL DEFAULT NULL COMMENT 'ISO week number',
  `year`        YEAR            NULL DEFAULT NULL,
  
  `notes`       TEXT            NULL,
  
  `created_at`  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `completed_at` DATETIME       NULL DEFAULT NULL,

  PRIMARY KEY (`id`),
  INDEX `idx_status`   (`status`),
  INDEX `idx_quadrant` (`quadrant`),
  INDEX `idx_due_date` (`due_date`),
  INDEX `idx_week`     (`year`, `week_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
