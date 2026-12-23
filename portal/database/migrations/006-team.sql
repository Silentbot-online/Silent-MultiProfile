CREATE TABLE IF NOT EXISTS smp_portal_team_v1 (
  id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  owner_id BIGINT UNSIGNED NOT NULL,
  owner_uuid VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  recipient VARCHAR(191) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  member_id BIGINT UNSIGNED NULL,
  member_uuid VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NULL,
  code_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  expires_at DATETIME NOT NULL,
  project VARCHAR(80) NOT NULL,
  permission ENUM('viewer','contributor') NOT NULL,
  profile_ids TEXT NOT NULL,
  shared_note VARCHAR(500) NOT NULL DEFAULT '',
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY invitation (code_hash),
  KEY owned (owner_id,owner_uuid),
  KEY joined (member_id,member_uuid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
