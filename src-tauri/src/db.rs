// ═══════════════════════════════════════════════════════════════
// SQLite layer — Rust mirror of src/lib/sqlite-adapter.ts
//
// Same schema (see schema.sql at the repo root), same pragmas,
// same seeding logic, same public operations. Backed by rusqlite
// with `bundled` SQLite, so no system sqlite is required.
//
// Tables: app_state, app_meta, tenants, plans, subscriptions,
//         users, saas_admins, saas_audit_log
// ═══════════════════════════════════════════════════════════════

use chrono::{NaiveDateTime, SecondsFormat, Utc};
use rusqlite::types::Value as SqliteValue;
use rusqlite::Connection;
use serde_json::{json, Map, Value};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use crate::plans;

// ─── Timestamp helpers (match the JS output byte-for-byte) ───

/// `new Date().toISOString()` equivalent → "2026-12-22T09:30:00.000Z"
pub fn now_iso() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}

/// `audit-1700000000000` style ids (same pattern as the TS routes).
pub fn millis_id(prefix: &str) -> String {
    let ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0);
    format!("{}-{}", prefix, ms)
}

/// SQLite `datetime('now')` stores "YYYY-MM-DD HH:MM:SS" (UTC).
/// Convert to the ISO string the TS adapter produces via
/// `new Date(row.last_sync + "Z").toISOString()`.
fn sqlite_ts_to_iso(s: &str) -> Option<String> {
    NaiveDateTime::parse_from_str(s, "%Y-%m-%d %H:%M:%S")
        .ok()
        .map(|dt| dt.format("%Y-%m-%dT%H:%M:%S.000Z").to_string())
}

// ─── Stats (mirrors getDbStats) ───
#[derive(Debug, Clone, Serialize)]
pub struct DbStats {
    pub size: i64,
    pub collections: i64,
    #[serde(rename = "lastSync")]
    pub last_sync: Option<String>,
}

use serde::Serialize;

pub struct Db {
    conn: Mutex<Connection>,
    pub path: PathBuf,
}

impl Db {
    // ─────────────────────────────────────────────────────────
    // Open + initialize (mirrors getDb() in sqlite-adapter.ts)
    // ─────────────────────────────────────────────────────────
    pub fn open(path: &Path) -> Result<Self, String> {
        // Ensure the parent directory exists
        if let Some(parent) = path.parent() {
            if !parent.as_os_str().is_empty() {
                std::fs::create_dir_all(parent)
                    .map_err(|e| format!("failed to create db dir {}: {}", parent.display(), e))?;
            }
        }

        let conn = Connection::open(path)
            .map_err(|e| format!("failed to open {}: {}", path.display(), e))?;

        // Same pragmas as better-sqlite3 adapter
        conn.pragma_update(None, "journal_mode", "WAL").ok();
        conn.pragma_update(None, "foreign_keys", "ON").ok();
        conn.pragma_update(None, "synchronous", "NORMAL").ok();
        // better-sqlite3 defaults to a 5000 ms busy handler; rusqlite
        // defaults to 0 (fails instantly on lock). Match better-sqlite3
        // so concurrent access (Next dev server + desktop API on the
        // same dev DB) waits instead of erroring.
        conn.busy_timeout(Duration::from_millis(5000)).ok();

        // Same DDL, idempotent (CREATE TABLE IF NOT EXISTS)
        conn.execute_batch(SCHEMA_SQL)
            .map_err(|e| format!("schema init failed: {}", e))?;

        let db = Db {
            conn: Mutex::new(conn),
            path: path.to_path_buf(),
        };
        db.seed_plans();
        Ok(db)
    }

    /// Seed plans from plans.rs defaults (INSERT OR IGNORE — DB wins
    /// after first boot, exactly like the TS adapter).
    fn seed_plans(&self) {
        let conn = self.conn.lock().unwrap();
        for def in plans::plan_definitions() {
            let _ = conn.execute(
                "INSERT OR IGNORE INTO plans
                   (tier, name, description, price_monthly, trial_days,
                    modules, features, max_students, max_users)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                rusqlite::params![
                    def.tier,
                    def.name,
                    def.description,
                    def.price_monthly,
                    def.trial_days,
                    serde_json::to_string(def.modules).unwrap(),
                    json!({
                        "multiCampus": def.multi_campus,
                        "advancedAI": def.advanced_ai,
                        "customBranding": def.custom_branding,
                        "dataExport": def.data_export,
                    })
                    .to_string(),
                    def.max_students,
                    def.max_users,
                ],
            );
        }
    }

    // ─────────────────────────────────────────────────────────
    // app_state operations (mirrors loadAllState/saveState/…)
    // ─────────────────────────────────────────────────────────

    /// loadAllState() → { students: [...], school: {...}, ... }
    pub fn load_all_state(&self) -> Value {
        let conn = self.conn.lock().unwrap();
        let mut stmt = match conn.prepare("SELECT key, value FROM app_state") {
            Ok(s) => s,
            Err(e) => {
                eprintln!("[SQLite] loadAllState failed: {}", e);
                return json!({});
            }
        };
        let rows = stmt
            .query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })
            .and_then(|rows| rows.collect::<Result<Vec<_>, _>>());

        let mut out = Map::new();
        match rows {
            Ok(pairs) => {
                for (key, value) in pairs {
                    if let Ok(parsed) = serde_json::from_str::<Value>(&value) {
                        out.insert(key, parsed);
                    } // else skip malformed row (same as TS)
                }
            }
            Err(e) => eprintln!("[SQLite] loadAllState failed: {}", e),
        }
        Value::Object(out)
    }

    /// saveState(key, value) — upsert one collection.
    pub fn save_state(&self, key: &str, value: &Value) -> bool {
        let conn = self.conn.lock().unwrap();
        match conn.execute(
            "INSERT INTO app_state (key, value, updated_at)
             VALUES (?1, ?2, datetime('now'))
             ON CONFLICT(key) DO UPDATE SET
               value = excluded.value,
               updated_at = datetime('now')",
            rusqlite::params![key, value.to_string()],
        ) {
            Ok(_) => true,
            Err(e) => {
                eprintln!("[SQLite] saveState('{}') failed: {}", key, e);
                false
            }
        }
    }

    /// saveAllState(state) — atomic delete + insert transaction
    /// (same transactional semantics as the better-sqlite3 adapter).
    /// TS accepts any object here (`typeof state === "object"`), which
    /// includes arrays — Object.entries([a, b]) yields ["0", a], ["1", b].
    pub fn save_all_state(&self, state: &Value) -> bool {
        let obj: Map<String, Value> = match state {
            Value::Object(o) => o.clone(),
            Value::Array(a) => {
                let mut m = Map::new();
                for (i, v) in a.iter().enumerate() {
                    m.insert(i.to_string(), v.clone());
                }
                m
            }
            _ => return false,
        };
        let mut conn = self.conn.lock().unwrap();
        let tx = match conn.transaction() {
            Ok(t) => t,
            Err(e) => {
                eprintln!("[SQLite] saveAllState failed: {}", e);
                return false;
            }
        };
        let result = (|| -> rusqlite::Result<()> {
            tx.execute("DELETE FROM app_state", [])?;
            for (k, v) in &obj {
                tx.execute(
                    "INSERT INTO app_state (key, value, updated_at)
                     VALUES (?1, ?2, datetime('now'))
                     ON CONFLICT(key) DO UPDATE SET
                       value = excluded.value,
                       updated_at = datetime('now')",
                    rusqlite::params![k, v.to_string()],
                )?;
            }
            Ok(())
        })();
        match result {
            Ok(()) => tx.commit().is_ok(),
            Err(e) => {
                eprintln!("[SQLite] saveAllState failed: {}", e);
                false // tx rolls back on drop
            }
        }
    }

    /// getDbStats() → { size, collections, lastSync }
    pub fn stats(&self) -> DbStats {
        let conn = self.conn.lock().unwrap();
        let res = conn.query_row(
            "SELECT
               COUNT(*)                                AS collections,
               COALESCE(SUM(LENGTH(value)), 0)         AS size,
               MAX(updated_at)                         AS last_sync
             FROM app_state",
            [],
            |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    row.get::<_, i64>(1)?,
                    row.get::<_, Option<String>>(2)?,
                ))
            },
        );
        match res {
            Ok((collections, size, last_sync)) => DbStats {
                size,
                collections,
                last_sync: last_sync.and_then(|s| sqlite_ts_to_iso(&s)),
            },
            Err(e) => {
                eprintln!("[SQLite] getDbStats failed: {}", e);
                DbStats { size: 0, collections: 0, last_sync: None }
            }
        }
    }

    /// clearAllState()
    pub fn clear_all_state(&self) -> bool {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM app_state", []).is_ok()
    }

    /// deleteState(key) — present in the TS adapter, kept for parity.
    pub fn delete_state(&self, key: &str) -> bool {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM app_state WHERE key = ?1", [key]).is_ok()
    }

    /// testConnection() — SELECT 1 ping.
    pub fn test_connection(&self) -> Result<(), String> {
        let conn = self.conn.lock().unwrap();
        conn.query_row("SELECT 1", [], |_| Ok(()))
            .map_err(|e| e.to_string())
    }

    // ─────────────────────────────────────────────────────────
    // plans operations (mirror /api/plans + /api/saas-admin/plans)
    // ─────────────────────────────────────────────────────────

    /// Read a numeric SQLite column the way better-sqlite3 would return
    /// it: INTEGER stays a JS integer, REAL becomes a JS float (JSON
    /// number). Keeps PATCH-with-float → GET round-trips byte-compatible
    /// with the Next.js handlers (SQLite stores REAL in an INTEGER
    /// column when the value is not losslessly integral).
    fn num_json(col: SqliteValue) -> Value {
        match col {
            SqliteValue::Integer(i) => json!(i),
            SqliteValue::Real(f) => json!(f),
            _ => json!(0),
        }
    }

    fn row_to_plan(row: &rusqlite::Row<'_>) -> rusqlite::Result<Value> {
        let modules_raw: String = row.get("modules")?;
        let features_raw: String = row.get("features")?;
        let modules: Value =
            serde_json::from_str(&modules_raw).unwrap_or_else(|_| json!([]));
        let features: Value =
            serde_json::from_str(&features_raw).unwrap_or_else(|_| json!({}));
        let module_count = modules.as_array().map(|a| a.len()).unwrap_or(0);
        let price = Self::num_json(row.get("price_monthly")?);
        let price_f = price.as_f64().unwrap_or(0.0);
        Ok(json!({
            "tier": row.get::<_, String>("tier")?,
            "name": row.get::<_, String>("name")?,
            "description": row.get::<_, Option<String>>("description")?,
            "priceMonthly": price,
            "priceDisplay": plans::format_price(price_f),
            "trialDays": Self::num_json(row.get("trial_days")?),
            "modules": modules,
            "moduleCount": module_count,
            "features": features,
            "maxStudents": Self::num_json(row.get("max_students")?),
            "maxUsers": Self::num_json(row.get("max_users")?),
        }))
    }

    /// Public plans list (GET /api/plans) — same ORDER BY as the TS route.
    pub fn list_plans(&self) -> Result<Vec<Value>, String> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn
            .prepare(
                "SELECT tier, name, description, price_monthly, trial_days,
                        modules, features, max_students, max_users
                 FROM plans ORDER BY
                   CASE tier WHEN 'trial' THEN 1 WHEN 'pro' THEN 2 WHEN 'enterprise' THEN 3 ELSE 9 END",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| Self::row_to_plan(row))
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        Ok(rows)
    }

    /// Admin plans list (GET /api/saas-admin/plans) — includes updatedAt.
    pub fn list_plans_admin(&self) -> Result<Vec<Value>, String> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn
            .prepare(
                "SELECT tier, name, description, price_monthly, trial_days,
                        modules, features, max_students, max_users, updated_at
                 FROM plans ORDER BY
                   CASE tier WHEN 'trial' THEN 1 WHEN 'pro' THEN 2 WHEN 'enterprise' THEN 3 ELSE 9 END",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| {
                let mut plan = Self::row_to_plan(row)?;
                // TS returns `updatedAt: row.updated_at` — the RAW SQLite
                // text ("YYYY-MM-DD HH:MM:SS"), NOT an ISO conversion.
                if let Some(obj) = plan.as_object_mut() {
                    obj.insert(
                        "updatedAt".to_string(),
                        json!(row.get::<_, String>("updated_at")?),
                    );
                }
                Ok(plan)
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        Ok(rows)
    }

    /// PATCH /api/saas-admin/plans — dynamic SET based on provided fields.
    /// Returns Ok(Some(updated_plan_json)) | Ok(None) when tier not found.
    /// Field values are f64 (JS numbers): TS binds any finite number and
    /// SQLite stores REAL when the value is not losslessly integral.
    pub fn update_plan(
        &self,
        tier: &str,
        price_monthly: Option<f64>,
        max_students: Option<f64>,
        max_users: Option<f64>,
        trial_days: Option<f64>,
    ) -> Result<Option<Value>, String> {
        let conn = self.conn.lock().unwrap();
        let updates: &mut Vec<String> = &mut Vec::new();
        let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = Vec::new();

        // TS validates `>= 0` at the handler level before calling the DB.
        if let Some(v) = price_monthly { updates.push("price_monthly = ?".into()); params.push(Box::new(v)); }
        if let Some(v) = max_students { updates.push("max_students = ?".into()); params.push(Box::new(v)); }
        if let Some(v) = max_users { updates.push("max_users = ?".into()); params.push(Box::new(v)); }
        if let Some(v) = trial_days { updates.push("trial_days = ?".into()); params.push(Box::new(v)); }
        updates.push("updated_at = datetime('now')".into());
        params.push(Box::new(tier.to_string()));

        let sql = format!("UPDATE plans SET {} WHERE tier = ?", updates.join(", "));
        let refs: Vec<&dyn rusqlite::types::ToSql> =
            params.iter().map(|p| p.as_ref()).collect();
        let changes = conn
            .execute(&sql, refs.as_slice())
            .map_err(|e| e.to_string())?;

        if changes == 0 {
            return Ok(None);
        }

        let updated = conn
            .query_row(
                "SELECT tier, name, price_monthly, trial_days, max_students, max_users, updated_at
                 FROM plans WHERE tier = ?1",
                [tier],
                |row| {
                    let price = Self::num_json(row.get("price_monthly")?);
                    Ok(json!({
                        "tier": row.get::<_, String>("tier")?,
                        "name": row.get::<_, String>("name")?,
                        "priceMonthly": price,
                        "priceDisplay": plans::format_price(price.as_f64().unwrap_or(0.0)),
                        "trialDays": Self::num_json(row.get("trial_days")?),
                        "maxStudents": Self::num_json(row.get("max_students")?),
                        "maxUsers": Self::num_json(row.get("max_users")?),
                        "updatedAt": row.get::<_, String>("updated_at")?,
                    }))
                },
            )
            .map_err(|e| e.to_string())?;

        Ok(Some(updated))
    }

    // ─────────────────────────────────────────────────────────
    // Tenant/subscription operations (mirror saas-admin routes)
    // ─────────────────────────────────────────────────────────

    /// POST /saas-admin/schools/[id]/change-plan — upsert subscription + audit.
    pub fn change_plan(&self, tenant_id: &str, plan: &str) -> Result<(), String> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        let status = if plan == "trial" { "trial" } else { "active" };

        let existing: Option<String> = tx
            .query_row(
                "SELECT id FROM subscriptions WHERE tenant_id = ?1",
                [tenant_id],
                |row| row.get(0),
            )
            .ok();

        if existing.is_some() {
            tx.execute(
                "UPDATE subscriptions SET plan_tier = ?1, status = ?2, updated_at = datetime('now')
                 WHERE tenant_id = ?3",
                rusqlite::params![plan, status, tenant_id],
            )
            .map_err(|e| e.to_string())?;
        } else {
            tx.execute(
                "INSERT INTO subscriptions (id, tenant_id, plan_tier, status) VALUES (?1, ?2, ?3, ?4)",
                rusqlite::params![millis_id("sub"), tenant_id, plan, status],
            )
            .map_err(|e| e.to_string())?;
        }

        Self::audit_tx(&tx, "plan_changed", Some(tenant_id), &json!({ "to": plan }))
            .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())
    }

    /// POST /saas-admin/schools/[id]/suspend | /reactivate
    pub fn set_tenant_status(&self, tenant_id: &str, status: &str, action: &str) -> Result<usize, String> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        let changes = tx
            .execute(
                "UPDATE tenants SET status = ?1, updated_at = datetime('now') WHERE id = ?2",
                rusqlite::params![status, tenant_id],
            )
            .map_err(|e| e.to_string())?;
        Self::audit_tx(&tx, action, Some(tenant_id), &json!({}))
            .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
        Ok(changes)
    }

    /// POST /saas-admin/schools/[id]/extend-trial — returns the new expiry ISO.
    /// Logic copied from the TS route: extend from the LATER of the current
    /// trial end or NOW (so expired trials restart from today).
    pub fn extend_trial(&self, tenant_id: &str, days: i64) -> Result<String, String> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;

        let current: Option<String> = tx
            .query_row(
                "SELECT trial_ends_at FROM subscriptions WHERE tenant_id = ?1",
                [tenant_id],
                |row| row.get(0),
            )
            .ok();

        let now = Utc::now();
        let base = current
            .and_then(|s| chrono::DateTime::parse_from_rfc3339(&s).ok())
            .map(|dt| dt.with_timezone(&Utc))
            .filter(|dt| *dt > now)
            .unwrap_or(now);
        let new_expiry = base + chrono::Duration::milliseconds(days * 86_400_000);
        let iso = new_expiry.to_rfc3339_opts(SecondsFormat::Millis, true);

        tx.execute(
            "UPDATE subscriptions SET trial_ends_at = ?1, status = 'trial', updated_at = datetime('now')
             WHERE tenant_id = ?2",
            rusqlite::params![iso, tenant_id],
        )
        .map_err(|e| e.to_string())?;

        Self::audit_tx(&tx, "trial_extended", Some(tenant_id), &json!({ "days": days }))
            .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
        Ok(iso)
    }

    /// Standalone audit insert (no enclosing transaction) — used by
    /// /api/saas-admin/plans/update which does UPDATE + audit in sequence.
    pub fn audit_standalone(&self, action: &str, details: &Value) -> Result<(), String> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO saas_audit_log (id, admin_id, action, details) VALUES (?1, ?2, ?3, ?4)",
            rusqlite::params![millis_id("audit"), "saas-admin-001", action, details.to_string()],
        )
        .map(|_| ())
        .map_err(|e| e.to_string())
    }

    /// Audit-log helper operating inside an open transaction
    /// (4-column variant like /plans/update, 5-column with tenant otherwise).
    fn audit_tx(
        tx: &rusqlite::Transaction<'_>,
        action: &str,
        tenant_id: Option<&str>,
        details: &Value,
    ) -> rusqlite::Result<()> {
        let id = millis_id("audit");
        match tenant_id {
            Some(tid) => {
                tx.execute(
                    "INSERT INTO saas_audit_log (id, admin_id, action, tenant_id, details)
                     VALUES (?1, ?2, ?3, ?4, ?5)",
                    rusqlite::params![id, "saas-admin-001", action, tid, details.to_string()],
                )?;
            }
            None => {
                tx.execute(
                    "INSERT INTO saas_audit_log (id, admin_id, action, details)
                     VALUES (?1, ?2, ?3, ?4)",
                    rusqlite::params![id, "saas-admin-001", action, details.to_string()],
                )?;
            }
        }
        Ok(())
    }
}

// ─── Schema — byte-for-byte copy of the DDL in sqlite-adapter.ts ───
const SCHEMA_SQL: &str = r#"
    CREATE TABLE IF NOT EXISTS app_state (
      key         TEXT PRIMARY KEY NOT NULL,
      value       TEXT NOT NULL,
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_app_state_updated_at ON app_state(updated_at);
    CREATE TABLE IF NOT EXISTS app_meta (
      key         TEXT PRIMARY KEY NOT NULL,
      value       TEXT NOT NULL,
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    INSERT OR IGNORE INTO app_meta (key, value) VALUES ('schema_version', '1');
    INSERT OR IGNORE INTO app_meta (key, value) VALUES ('created_at', datetime('now'));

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

    -- Plans (seeded from plans.rs on boot, editable by SaaS admin)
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

    -- SaaS admins (the SaaS owner)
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
"#;
