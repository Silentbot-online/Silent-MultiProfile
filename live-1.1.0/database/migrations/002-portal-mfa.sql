CREATE TABLE IF NOT EXISTS smp_portal_mfa_v1 (
  owner_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  owner_uuid VARCHAR(128) NOT NULL,
  generation CHAR(64) NOT NULL,
  pending_session CHAR(64) NULL,
  pending_until DATETIME NULL,
  wrapped_secret VARCHAR(512) NOT NULL,
  recovery_hashes TEXT NOT NULL,
  last_step BIGINT NOT NULL DEFAULT -1,
  failures INT UNSIGNED NOT NULL DEFAULT 0,
  blocked_until DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=ascii COLLATE=ascii_bin;
