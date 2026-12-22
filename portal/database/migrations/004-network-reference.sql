CREATE TABLE IF NOT EXISTS smp_portal_network_refs_v1 (
  owner_id BIGINT UNSIGNED NOT NULL,
  owner_uuid VARCHAR(128) NOT NULL,
  profile_id BIGINT UNSIGNED NOT NULL,
  address VARCHAR(45) NOT NULL,
  PRIMARY KEY (owner_id, owner_uuid, profile_id)
) ENGINE=InnoDB DEFAULT CHARSET=ascii COLLATE=ascii_bin;
