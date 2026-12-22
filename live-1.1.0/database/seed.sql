-- Run after schema.sql on an empty test instance. No users or credentials are seeded.
INSERT INTO roles (name) VALUES ('user'),('admin'),('super_admin');
