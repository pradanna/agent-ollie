-- Migration 002: Create weekly_plans table
-- Untuk perencanaan dan review mingguan

USE `ollie_todo`;

CREATE TABLE IF NOT EXISTS `weekly_plans` (
  `id`          INT UNSIGNED    NOT NULL AUTO_INCREMENT,
  `year`        YEAR            NOT NULL,
  `week_number` TINYINT UNSIGNED NOT NULL COMMENT 'ISO week 1-53',
  
  `type`        ENUM('planning','review') NOT NULL DEFAULT 'planning',
  
  -- Planning notes / refleksi mingguan (free text)
  `content`     TEXT            NULL,
  
  -- Goals for the week
  `goals`       TEXT            NULL,
  
  -- Reflection / lessons learned
  `reflection`  TEXT            NULL,
  
  -- Stats snapshot
  `stats_total`     SMALLINT UNSIGNED NULL DEFAULT 0,
  `stats_done`      SMALLINT UNSIGNED NULL DEFAULT 0,
  `stats_cancelled` SMALLINT UNSIGNED NULL DEFAULT 0,
  
  `created_at`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_week_type` (`year`, `week_number`, `type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
