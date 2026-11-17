-- ═══════════════════════════════════════════════════════════════
-- SQLite Schema for School Management System (SMS)
--
-- The Next.js backend (src/lib/sqlite-adapter.ts) auto-creates this
-- schema on first run, so running this file is OPTIONAL. It's
-- provided for:
--   - Manual inspection of the schema
--   - Pre-provisioning in CI/CD pipelines
--   - Documenting the expected table layout
--
-- Usage (optional — adapter auto-creates on first run):
--   sqlite3 school-data.db < schema.sql
--
-- Or via the sqlite3 CLI:
--   $ sqlite3 school-data.db
--   sqlite> .read schema.sql
--
-- The database file location is configurable via SQLITE_DB_PATH
-- env var (defaults to ./school-data.db in process.cwd()).
-- ═══════════════════════════════════════════════════════════════

-- 1. App state table — single-row key/value store (JSON values)
-- The Next.js backend stores every Zustand store collection
-- (students, teachers, staff, feeCollections, activities, etc.)
-- as one row per collection. The 'value' column holds the JSON
-- payload so we don't need a separate table per entity type.
CREATE TABLE IF NOT EXISTS app_state (
  key         TEXT PRIMARY KEY NOT NULL,
  value       TEXT NOT NULL,
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Index on updated_at (used by getDbStats for MAX(updated_at))
CREATE INDEX IF NOT EXISTS idx_app_state_updated_at ON app_state(updated_at);

-- 2. Metadata table — schema versioning and other key/value pairs
CREATE TABLE IF NOT EXISTS app_meta (
  key         TEXT PRIMARY KEY NOT NULL,
  value       TEXT NOT NULL,
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Seed the schema version (INSERT OR IGNORE so re-running is safe)
INSERT OR IGNORE INTO app_meta (key, value) VALUES ('schema_version', '1');
INSERT OR IGNORE INTO app_meta (key, value) VALUES ('created_at', datetime('now'));

-- 3. Verify
SELECT 'schema created successfully' AS message;
SELECT key FROM app_meta ORDER BY key;

-- ═══════════════════════════════════════════════════════════════
-- v2 SaaS TABLES — Multi-tenant subscription layer
-- (see docs/SUBSCRIPTION_ARCHITECTURE.md §3)
-- All CREATE TABLE IF NOT EXISTS — idempotent.
-- The sqlite-adapter auto-creates these on first connection.
-- ═══════════════════════════════════════════════════════════════

-- Tenants (one row per school)
CREATE TABLE IF NOT EXISTS tenants (
  id           TEXT PRIMARY KEY NOT NULL,
  name         TEXT NOT NULL,
  slug         TEXT NOT NULL UNIQUE,
  domain       TEXT,
  status       TEXT NOT NULL DEFAULT 'active'
                 CHECK (status IN ('active','suspended','deleted')),
  max_users    INTEGER NOT NULL DEFAULT 50,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Plans (seeded from src/lib/plans.ts on boot, editable by SaaS admin)
CREATE TABLE IF NOT EXISTS plans (
  tier          TEXT PRIMARY KEY NOT NULL,
  name          TEXT NOT NULL,
  description   TEXT,
  price_monthly INTEGER NOT NULL DEFAULT 0,
  trial_days    INTEGER NOT NULL DEFAULT 0,
  modules       TEXT NOT NULL DEFAULT '[]',
  features      TEXT NOT NULL DEFAULT '{}',
  max_students  INTEGER NOT NULL DEFAULT 0,
  max_users     INTEGER NOT NULL DEFAULT 1,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Subscriptions (one active per tenant)
CREATE TABLE IF NOT EXISTS subscriptions (
  id              TEXT PRIMARY KEY NOT NULL,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id),
  plan_tier       TEXT NOT NULL REFERENCES plans(tier),
  status          TEXT NOT NULL DEFAULT 'trial'
                    CHECK (status IN ('trial','trial_expired','active','past_due','canceled')),
  trial_ends_at   TEXT,
  current_period_start TEXT,
  current_period_end   TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_tenant ON subscriptions(tenant_id);

-- School users (admin/teacher/accountant per tenant)
CREATE TABLE IF NOT EXISTS users (
  id           TEXT PRIMARY KEY NOT NULL,
  tenant_id    TEXT NOT NULL REFERENCES tenants(id),
  email        TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  name         TEXT NOT NULL,
  role         TEXT NOT NULL DEFAULT 'admin'
                 CHECK (role IN ('admin','accountant','teacher')),
  status       TEXT NOT NULL DEFAULT 'active',
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (tenant_id, email)
);
CREATE INDEX IF NOT EXISTS idx_users_tenant ON users(tenant_id);

-- SaaS admins (the SaaS owner — manages all tenants)
CREATE TABLE IF NOT EXISTS saas_admins (
  id            TEXT PRIMARY KEY NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Audit log (SaaS admin actions on tenants)
CREATE TABLE IF NOT EXISTS saas_audit_log (
  id          TEXT PRIMARY KEY NOT NULL,
  admin_id    TEXT NOT NULL REFERENCES saas_admins(id),
  action      TEXT NOT NULL,
  tenant_id   TEXT REFERENCES tenants(id),
  details     TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_tenant ON saas_audit_log(tenant_id);

SELECT 'SaaS schema (v2) created successfully' AS message;
SELECT tier, name, price_monthly, trial_days FROM plans ORDER BY tier;
