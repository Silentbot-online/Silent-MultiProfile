CREATE TABLE IF NOT EXISTS smp_portal_profile_tools_v1 (
  owner_id BIGINT UNSIGNED NOT NULL,
  owner_uuid VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  revision INT UNSIGNED NOT NULL,
  settings_json TEXT NOT NULL,
  PRIMARY KEY (owner_id,owner_uuid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
