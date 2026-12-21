CREATE TABLE IF NOT EXISTS web_mail_codes (
  user_id BIGINT UNSIGNED NOT NULL,
  purpose ENUM('verify','reset') NOT NULL,
  code_hash CHAR(64) NOT NULL,
  attempts_left TINYINT UNSIGNED NOT NULL DEFAULT 5,
  expires_at DATETIME NOT NULL,
  PRIMARY KEY(user_id,purpose),
  CONSTRAINT fk_web_mail_codes_user FOREIGN KEY(user_id) REFERENCES web_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;