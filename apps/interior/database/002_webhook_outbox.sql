CREATE TABLE IF NOT EXISTS web_hook_outbox (
  id CHAR(36) PRIMARY KEY,
  event_type VARCHAR(64) NOT NULL,
  attempts SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  last_status SMALLINT UNSIGNED NULL,
  next_attempt_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  lease_id CHAR(36) NULL,
  lease_until DATETIME NULL,
  delivered_at DATETIME NULL,
  failed_at DATETIME NULL,
  INDEX idx_web_hook_due (delivered_at,failed_at,next_attempt_at,lease_until)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
