-- Init script for the Testcontainers Postgres used by commerce integration tests.
-- Flyway runs with create-schemas=false, so the schema must exist beforehand.
CREATE SCHEMA IF NOT EXISTS commerce_svc;

