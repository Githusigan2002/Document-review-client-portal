-- Document Review and Client Portal (SE-11)
-- MySQL 8 schema matching the existing `document_review_portal` database.
-- Safe to run on a fresh database (uses IF NOT EXISTS).

CREATE DATABASE IF NOT EXISTS `document_review_portal`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE `document_review_portal`;

CREATE TABLE IF NOT EXISTS `clients` (
  `id` char(36) NOT NULL,
  `name` varchar(100) NOT NULL,
  `email` varchar(150) NOT NULL,
  `password` varchar(255) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `reviewers` (
  `id` char(36) NOT NULL,
  `name` varchar(100) NOT NULL,
  `email` varchar(150) NOT NULL,
  `password` varchar(255) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `submissions` (
  `id` char(36) NOT NULL,
  `client_id` char(36) NOT NULL,
  `reviewer_id` char(36) NOT NULL,
  `title` varchar(200) NOT NULL,
  `category` varchar(100) NOT NULL,
  `status` enum('SUBMITTED','UNDER_REVIEW','CHANGES_REQUESTED','APPROVED') NOT NULL DEFAULT 'SUBMITTED',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_client` (`client_id`),
  KEY `idx_reviewer_status` (`reviewer_id`,`status`),
  CONSTRAINT `fk_submission_client` FOREIGN KEY (`client_id`) REFERENCES `clients` (`id`),
  CONSTRAINT `fk_submission_reviewer` FOREIGN KEY (`reviewer_id`) REFERENCES `reviewers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `document_versions` (
  `id` char(36) NOT NULL,
  `submission_id` char(36) NOT NULL,
  `version_number` int NOT NULL,
  `storage_key` varchar(255) NOT NULL,
  `original_filename` varchar(255) NOT NULL,
  `mime_type` varchar(100) NOT NULL,
  `file_size` bigint unsigned NOT NULL,
  `checksum` char(64) NOT NULL,
  `uploader_type` enum('CLIENT','REVIEWER') NOT NULL DEFAULT 'CLIENT',
  `uploader_id` char(36) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `storage_key` (`storage_key`),
  UNIQUE KEY `unique_submission_version` (`submission_id`,`version_number`),
  KEY `idx_submission` (`submission_id`),
  CONSTRAINT `fk_version_submission` FOREIGN KEY (`submission_id`) REFERENCES `submissions` (`id`),
  CONSTRAINT `chk_file_size` CHECK ((`file_size` <= 5242880)),
  CONSTRAINT `chk_version_number` CHECK ((`version_number` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `review_events` (
  `id` char(36) NOT NULL,
  `submission_id` char(36) NOT NULL,
  `reviewer_id` char(36) NOT NULL,
  `status` enum('UNDER_REVIEW','CHANGES_REQUESTED','APPROVED') NOT NULL,
  `feedback` text,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_submission` (`submission_id`),
  KEY `idx_reviewer` (`reviewer_id`),
  CONSTRAINT `fk_review_reviewer` FOREIGN KEY (`reviewer_id`) REFERENCES `reviewers` (`id`),
  CONSTRAINT `fk_review_submission` FOREIGN KEY (`submission_id`) REFERENCES `submissions` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
