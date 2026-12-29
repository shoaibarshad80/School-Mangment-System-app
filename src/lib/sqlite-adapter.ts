// ═══════════════════════════════════════════════════════════════
// SQLite Adapter — used by db.ts as the primary backend.
//
// Implements the SAME public API as the file-based fallback:
//   saveState(key, value): boolean         (sync)
//   loadState<T>(key, fallback): T         (sync)
//   loadAllState(): Record<string, any>    (sync)
//   saveAllState(state): boolean           (sync)
//   getDbStats(): { size, collections, lastSync }
//   clearAllState(): boolean               (sync)
//   testConnection(): { ok, error? }      (sync)
//
// All functions are SYNCHRONOUS because better-sqlite3 is sync.
// This matches the existing file-based db.ts contract — route.ts
// callers don't need to be changed to async.
//
// Schema: see schema.sql at the repo root. Two tables:
//   app_state (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)
//   app_meta  (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)
//
// The adapter auto-creates these tables via CREATE TABLE IF NOT
// EXISTS on first connection — no manual schema setup required.
// ═══════════════════════════════════════════════════════════════

import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { PLAN_DEFINITIONS } from "./plans";
import { hashPassword } from "./password";
import { tenantPrefix, tenantScope } from "./tenant-keys";
import { seedDemoSchool } from "./demo-seed";

// ─── Database file location ───
// Configurable via SQLITE_DB_PATH env var; defaults to ./school-data.db
// in process.cwd(). Resolves to an absolute path so the file isn't
// affected by where the server is started from.
const DB_PATH = process.env.SQLITE_DB_PATH
  ? (path.isAbsolute(process.env.SQLITE_DB_PATH)
      ? process.env.SQLITE_DB_PATH
      : path.resolve(process.cwd(), process.env.SQLITE_DB_PATH))
  : path.join(process.cwd(), "school-data.db");

// Ensure the parent directory exists (so SQLite can create the file)
const dbDir = path.dirname(DB_PATH);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// ─── Connection (single shared instance, sync API) ───
let db: Database.Database | null = null;
let connectionError: string | null = null;

// ═══════════════════════════════════════════════════════════════
// v3 SaaS bootstrap seed — default tenant + starter accounts.
// Idempotent: every INSERT is OR IGNORE, safe to run on every boot.
//
// Starter accounts (documented on /login):
//   SaaS owner    admin@edudesk.com    / edudesk123
//   School admin  principal@demo.edu   / demo123
//   Teacher       teacher@demo.edu     / teacher123
//   Student       student@demo.edu     / student123
//   Parent        parent@demo.edu      / parent123
// ═══════════════════════════════════════════════════════════════
function seedSaasBootstrap(db: Database.Database): void {
  try {
    const now = new Date();
    const iso = now.toISOString();
    const periodEnd = new Date(now.getTime() + 30 * 86400_000).toISOString();

    // Default tenant — the pre-installed demo school. Its app_state keys
    // are the legacy unprefixed ones (see tenantPrefix() in tenant.ts).
    db.prepare(`
      INSERT OR IGNORE INTO tenants (id, name, slug, status, max_users)
      VALUES ('t_default', 'Demo Public School', 'demo-school', 'active', 50)
    `).run();

    // Active Pro subscription so every module is unlocked for the demo
    db.prepare(`
      INSERT OR IGNORE INTO subscriptions (id, tenant_id, plan_tier, status,
        current_period_start, current_period_end)
      VALUES ('sub_default', 't_default', 'pro', 'active', ?, ?)
    `).run(iso, periodEnd);

    const seedUser = db.prepare(`
      INSERT OR IGNORE INTO users (id, tenant_id, email, password_hash, name, role, status)
      VALUES (?, ?, ?, ?, ?, ?, 'active')
    `);
    seedUser.run('u_saas', null, 'admin@edudesk.com', hashPassword('edudesk123'), 'Shoaib Arshad', 'saas_admin');
    // Mirror the owner into saas_admins so saas_audit_log FK (admin_id →
    // saas_admins) stays valid for audit entries written via the session id.
    db.prepare(`INSERT OR IGNORE INTO saas_admins (id, email, password_hash, name)
      VALUES ('u_saas', 'admin@edudesk.com', ?, 'Shoaib Arshad')`).run(hashPassword('edudesk123'));
    seedUser.run('u_demo_admin', 't_default', 'principal@demo.edu', hashPassword('demo123'), 'Principal (Demo)', 'admin');
    seedUser.run('u_demo_teacher', 't_default', 'teacher@demo.edu', hashPassword('teacher123'), 'Teacher (Demo)', 'teacher');
    seedUser.run('u_demo_student', 't_default', 'student@demo.edu', hashPassword('student123'), 'Student (Demo)', 'student');
    seedUser.run('u_demo_parent', 't_default', 'parent@demo.edu', hashPassword('parent123'), 'Parent (Demo)', 'parent');

    // Starter classes + subjects for the demo school — only when it has
    // none yet (missing key or an empty synced array). Never overwrites
    // a school that already created its own classes.
    try {
      const classesRow = db.prepare(`SELECT value FROM app_state WHERE key = 'classes'`).get() as { value: string } | undefined;
      let classesVal: any = null;
      try { classesVal = classesRow ? JSON.parse(classesRow.value) : null; } catch {}
      if (!Array.isArray(classesVal) || classesVal.length === 0) {
        db.prepare(`INSERT OR REPLACE INTO app_state (key, value) VALUES ('classes', ?)`).run(JSON.stringify([
          { name: "Nursery", sections: ["A"], monthlyFee: 2000 },
          { name: "Prep", sections: ["A"], monthlyFee: 2200 },
          { name: "Grade 1", sections: ["A", "B"], monthlyFee: 2500 },
          { name: "Grade 2", sections: ["A", "B"], monthlyFee: 2500 },
          { name: "Grade 3", sections: ["A", "B"], monthlyFee: 2800 },
          { name: "Grade 4", sections: ["A"], monthlyFee: 2800 },
          { name: "Grade 5", sections: ["A"], monthlyFee: 3000 },
        ]));
      }
      const subjectsRow = db.prepare(`SELECT value FROM app_state WHERE key = 'subjects'`).get() as { value: string } | undefined;
      let subjectsVal: any = null;
      try { subjectsVal = subjectsRow ? JSON.parse(subjectsRow.value) : null; } catch {}
      if (!Array.isArray(subjectsVal) || subjectsVal.length === 0) {
        db.prepare(`INSERT OR REPLACE INTO app_state (key, value) VALUES ('subjects', ?)`).run(JSON.stringify(
          ["English", "Mathematics", "Science", "Urdu", "Islamiat", "Social Studies"]
        ));
      }
    } catch (e) {
      console.error("[SQLite] starter data seed failed:", e);
    }
  } catch (e) {
    console.error("[SQLite] seedSaasBootstrap failed:", e);
  }
}

export function getDb(): Database.Database {
  if (db) return db;
  try {
    db = new Database(DB_PATH);
    // Performance pragmas — these apply to the connection (and any
    // future ones on the same file).
    db.pragma("journal_mode = WAL");        // Concurrent reads during writes
    db.pragma("foreign_keys = ON");          // Enforce FK constraints (future-proof)
    db.pragma("synchronous = NORMAL");       // Faster than FULL, safe with WAL
    // Auto-create schema (idempotent — IF NOT EXISTS)
    db.exec(`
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

      -- ═══════════════════════════════════════════════════════════
      -- v2 SaaS TABLES — Multi-tenant subscription layer
      -- (see docs/SUBSCRIPTION_ARCHITECTURE.md §3)
      -- All CREATE TABLE IF NOT EXISTS — idempotent.
      -- ═══════════════════════════════════════════════════════════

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
        modules       TEXT NOT NULL DEFAULT '[]', -- JSON array of ModuleKey
        features      TEXT NOT NULL DEFAULT '{}', -- JSON object
        max_students  INTEGER NOT NULL DEFAULT 0,
        max_users     INTEGER NOT NULL DEFAULT 1,
        updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- Subscriptions (one active per tenant; tracks trial + paid status)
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

      -- ═══════════════════════════════════════════════════════════
      -- v3 AUTH TABLES — login for every role + portal links
      -- (see docs/SUBSCRIPTION_ARCHITECTURE.md §3)
      -- NOTE: the users table is NOT created here - it is created/migrated
      -- separately below inside a locked transaction so hot-reload
      -- double-inits can never race.
      -- ═══════════════════════════════════════════════════════════

      -- Login sessions (opaque token → user, httpOnly cookie)
      CREATE TABLE IF NOT EXISTS sessions (
        token       TEXT PRIMARY KEY NOT NULL,
        user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at  TEXT NOT NULL,
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

      -- Online admission applications (public form → school review)
      CREATE TABLE IF NOT EXISTS admission_applications (
        id             TEXT PRIMARY KEY NOT NULL,
        tenant_id      TEXT NOT NULL REFERENCES tenants(id),
        student_name   TEXT NOT NULL,
        dob            TEXT,
        gender         TEXT,
        class_applied  TEXT NOT NULL,
        guardian_name  TEXT NOT NULL,
        guardian_phone TEXT NOT NULL,
        guardian_email TEXT,
        address        TEXT,
        previous_school TEXT,
        notes          TEXT,
        status         TEXT NOT NULL DEFAULT 'new'
                         CHECK (status IN ('new','reviewed','accepted','rejected')),
        decided_by     TEXT,
        decided_at     TEXT,
        created_at     TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_applications_tenant ON admission_applications(tenant_id);

      -- Notices (school admin → portal audiences)
      CREATE TABLE IF NOT EXISTS notices (
        id          TEXT PRIMARY KEY NOT NULL,
        tenant_id   TEXT NOT NULL REFERENCES tenants(id),
        title       TEXT NOT NULL,
        body        TEXT NOT NULL,
        audience    TEXT NOT NULL DEFAULT 'all'
                      CHECK (audience IN ('all','teachers','students','parents')),
        created_by  TEXT,
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_notices_tenant ON notices(tenant_id);

      -- SaaS admins (the SaaS owner — YOU — who manages all tenants)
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
        details     TEXT, -- JSON
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_audit_tenant ON saas_audit_log(tenant_id);
    `);

    // ─── Seed plans from src/lib/plans.ts (idempotent — INSERT OR IGNORE) ───
    // The plans table is the runtime source of truth for which modules
    // each tier unlocks. SaaS admin can override via /saas-admin/plans.
    const seedPlan = db.prepare(`
      INSERT OR IGNORE INTO plans (tier, name, description, price_monthly, trial_days, modules, features, max_students, max_users)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const def of Object.values(PLAN_DEFINITIONS)) {
      seedPlan.run(
        def.tier,
        def.name,
        def.description,
        def.priceMonthly,
        def.trialDays,
        JSON.stringify(def.modules),
        JSON.stringify(def.features),
        def.maxStudents,
        def.maxUsers,
      );
    }

    // ─── v3 migration: create/upgrade the users table inside a locked
    // transaction, so a hot-reload double-init (two module instances,
    // two connections) can never race midway.
    migrateUsersTable(db);

    // ─── v3 SaaS seed: default tenant + starter accounts ───
    // Idempotent — INSERT OR IGNORE everywhere, so existing installs
    // keep their data and only missing rows get created.
    seedSaasBootstrap(db);
    // ─── Demo data pack for the pre-installed demo school — fills the
    // starter panels with linked students/teachers, attendance, marks,
    // homework, fees and notices so every role has something real. ───
    seedDemoSchool(db);
    db.prepare(`INSERT OR REPLACE INTO app_meta (key, value) VALUES ('schema_version', '3')`).run();

    connectionError = null;
    return db;
  } catch (e: any) {
    connectionError = e?.code || e?.message || "unknown";
    throw e;
  }
}

// ═══════════════════════════════════════════════════════════════
// users table create/migrate — runs inside an IMMEDIATE transaction
// (write-locked) so concurrent module instances can't race.
//   • missing table      → create with the v3 shape
//   • legacy shape       → rename, recreate, copy rows, drop legacy
//   • current shape      → nothing to do
// ═══════════════════════════════════════════════════════════════
function migrateUsersTable(db: Database.Database): void {
  const migrate = db.transaction(() => {
    // ── Repair: if a previous rename rewrote the sessions FK to point
    // at the (now dropped) users_legacy table, rebuild sessions cleanly.
    // Sessions are just a login-token cache — safe to wipe.
    try {
      const sessSql = db.prepare(
        `SELECT sql FROM sqlite_master WHERE type='table' AND name='sessions'`
      ).get() as { sql: string } | undefined;
      if (sessSql?.sql?.includes("users_legacy")) {
        db.exec(`DROP TABLE sessions;`);
      }
    } catch {}
    db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        token       TEXT PRIMARY KEY NOT NULL,
        user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at  TEXT NOT NULL,
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    `);

    const cols = db.prepare(`PRAGMA table_info(users)`).all() as { name: string }[];
    if (cols.length > 0 && cols.some(c => c.name === "linked_id")) return; // current shape

    // legacy_alter_table=ON stops SQLite from rewriting REFERENCES in
    // other tables (sessions) during the rename below.
    db.pragma("legacy_alter_table = ON");
    try {
      if (cols.length > 0) {
        // Legacy shape (v2: roles admin/accountant/teacher only) — upgrade
        db.exec(`
          DROP INDEX IF EXISTS idx_users_tenant;
          ALTER TABLE users RENAME TO users_legacy;
          CREATE TABLE users (
            id           TEXT PRIMARY KEY NOT NULL,
            tenant_id    TEXT REFERENCES tenants(id),
            email        TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            name         TEXT NOT NULL,
            role         TEXT NOT NULL DEFAULT 'admin'
                           CHECK (role IN ('saas_admin','admin','accountant','teacher','student','parent')),
            status       TEXT NOT NULL DEFAULT 'active',
            linked_id    TEXT,
            linked_ids   TEXT,
            created_at   TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE (tenant_id, email)
          );
          INSERT OR IGNORE INTO users (id, tenant_id, email, password_hash, name, role, status, created_at)
            SELECT id, tenant_id, email, password_hash, name, role, status, created_at FROM users_legacy;
          DROP TABLE users_legacy;
        `);
      } else {
        // Fresh install — create directly
        db.exec(`
          CREATE TABLE users (
            id           TEXT PRIMARY KEY NOT NULL,
            tenant_id    TEXT REFERENCES tenants(id),
            email        TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            name         TEXT NOT NULL,
            role         TEXT NOT NULL DEFAULT 'admin'
                           CHECK (role IN ('saas_admin','admin','accountant','teacher','student','parent')),
            status       TEXT NOT NULL DEFAULT 'active',
            linked_id    TEXT,
            linked_ids   TEXT,
            created_at   TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE (tenant_id, email)
          );
        `);
      }
      db.exec(`CREATE INDEX IF NOT EXISTS idx_users_tenant ON users(tenant_id);`);
    } finally {
      db.pragma("legacy_alter_table = OFF");
    }
  });
  try {
    migrate.immediate(); // BEGIN IMMEDIATE — write lock held for the whole migration
  } catch (e) {
    console.error("[SQLite] migrateUsersTable failed:", e);
    throw e;
  }
}

// ─── Prepared statements (cached for performance) ───
// better-sqlite3 caches prepared statements, so we just prepare
// them on first use via getters.

let stmtUpsert: Database.Statement | null = null;
let stmtSelectValue: Database.Statement | null = null;
let stmtSelectAll: Database.Statement | null = null;
let stmtDeleteAll: Database.Statement | null = null;
let stmtDeleteKey: Database.Statement | null = null;
let stmtStats: Database.Statement | null = null;

function upsertStmt(): Database.Statement {
  if (stmtUpsert) return stmtUpsert;
  stmtUpsert = getDb().prepare(
    `INSERT INTO app_state (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET
       value = excluded.value,
       updated_at = datetime('now')`
  );
  return stmtUpsert;
}

function selectValueStmt(): Database.Statement {
  if (stmtSelectValue) return stmtSelectValue;
  stmtSelectValue = getDb().prepare(
    `SELECT value FROM app_state WHERE key = ? LIMIT 1`
  );
  return stmtSelectValue;
}

function selectAllStmt(): Database.Statement {
  if (stmtSelectAll) return stmtSelectAll;
  stmtSelectAll = getDb().prepare(`SELECT key, value FROM app_state`);
  return stmtSelectAll;
}

function deleteAllStmt(): Database.Statement {
  if (stmtDeleteAll) return stmtDeleteAll;
  stmtDeleteAll = getDb().prepare(`DELETE FROM app_state`);
  return stmtDeleteAll;
}

function deleteKeyStmt(): Database.Statement {
  if (stmtDeleteKey) return stmtDeleteKey;
  stmtDeleteKey = getDb().prepare(`DELETE FROM app_state WHERE key = ?`);
  return stmtDeleteKey;
}

function statsStmt(): Database.Statement {
  if (stmtStats) return stmtStats;
  stmtStats = getDb().prepare(
    `SELECT
       COUNT(*)                                AS collections,
       COALESCE(SUM(LENGTH(value)), 0)         AS size,
       MAX(updated_at)                          AS last_sync
     FROM app_state`
  );
  return stmtStats;
}

// ─── Public API ───

export function saveState(key: string, value: any): boolean {
  try {
    const json = JSON.stringify(value);
    upsertStmt().run(key, json);
    return true;
  } catch (e) {
    console.error(`[SQLite] saveState('${key}') failed:`, e);
    return false;
  }
}

export function loadState<T>(key: string, fallback: T): T {
  try {
    const row = selectValueStmt().get(key) as { value: string } | undefined;
    if (!row) return fallback;
    try { return JSON.parse(row.value) as T; }
    catch { return fallback; }
  } catch (e) {
    console.error(`[SQLite] loadState('${key}') failed:`, e);
    return fallback;
  }
}

export function loadAllState(): Record<string, any> {
  try {
    const rows = selectAllStmt().all() as { key: string; value: string }[];
    const out: Record<string, any> = {};
    for (const r of rows) {
      try { out[r.key] = JSON.parse(r.value); } catch { /* skip */ }
    }
    return out;
  } catch (e) {
    console.error("[SQLite] loadAllState() failed:", e);
    return {};
  }
}

export function saveAllState(state: Record<string, any>): boolean {
  try {
    const db = getDb();
    // Wrap in a transaction so the delete + inserts are atomic.
    // better-sqlite3's .transaction() returns a function that runs
    // the body in BEGIN ... COMMIT (or ROLLBACK on throw).
    const tx = db.transaction((entries: [string, any][]) => {
      deleteAllStmt().run();
      for (const [k, v] of entries) {
        upsertStmt().run(k, JSON.stringify(v));
      }
    });
    tx(Object.entries(state));
    return true;
  } catch (e) {
    console.error("[SQLite] saveAllState() failed:", e);
    return false;
  }
}

export function getDbStats(): { size: number; collections: number; lastSync: string | null } {
  try {
    const row = statsStmt().get() as
      | { collections: number; size: number; last_sync: string | null }
      | undefined;
    if (!row) return { size: 0, collections: 0, lastSync: null };
    return {
      size: Number(row.size) || 0,
      collections: Number(row.collections) || 0,
      lastSync: row.last_sync
        ? new Date(row.last_sync + "Z").toISOString()  // SQLite stores UTC as text
        : null,
    };
  } catch (e) {
    console.error("[SQLite] getDbStats() failed:", e);
    return { size: 0, collections: 0, lastSync: null };
  }
}

export function clearAllState(): boolean {
  try {
    deleteAllStmt().run();
    return true;
  } catch (e) {
    console.error("[SQLite] clearAllState() failed:", e);
    return false;
  }
}

export function deleteState(key: string): boolean {
  try {
    deleteKeyStmt().run(key);
    return true;
  } catch (e) {
    console.error(`[SQLite] deleteState('${key}') failed:`, e);
    return false;
  }
}

// ═══════════════════════════════════════════════════════════════
// Tenant-scoped state — the multi-tenant views over app_state.
// Each school only ever reads/wipes ITS OWN keys; other tenants'
// data can never leak into a sync or be deleted by another sync.
// ═══════════════════════════════════════════════════════════════

/** Load only the calling tenant's keys (prefix stripped from names). */
export function loadScopedState(tenantId: string | null | undefined): Record<string, any> {
  try {
    const db = getDb();
    const { sql, params, ownKey } = tenantScope(tenantId);
    const rows = db.prepare(`SELECT key, value FROM app_state WHERE ${sql}`).all(...params) as { key: string; value: string }[];
    const out: Record<string, any> = {};
    for (const r of rows) {
      if (!ownKey(r.key)) continue;
      const cleanKey = tenantPrefix(tenantId) ? r.key.slice(tenantPrefix(tenantId).length) : r.key;
      try { out[cleanKey] = JSON.parse(r.value); } catch { /* skip */ }
    }
    return out;
  } catch (e) {
    console.error("[SQLite] loadScopedState() failed:", e);
    return {};
  }
}

/** Atomically replace ONLY the tenant's keys; other tenants untouched. */
export function saveScopedState(tenantId: string | null | undefined, state: Record<string, any>): boolean {
  try {
    const db = getDb();
    const { sql, params } = tenantScope(tenantId);
    const prefix = tenantPrefix(tenantId);
    const tx = db.transaction((entries: [string, any][]) => {
      db.prepare(`DELETE FROM app_state WHERE ${sql}`).run(...params);
      for (const [k, v] of entries) {
        upsertStmt().run(`${prefix}${k}`, JSON.stringify(v));
      }
    });
    tx(Object.entries(state));
    healDemoPack(db, tenantId);
    return true;
  } catch (e) {
    console.error("[SQLite] saveScopedState() failed:", e);
    return false;
  }
}

/** Wipe only the tenant's keys (used by DELETE /api/state with a session). */
export function clearScopedState(tenantId: string | null | undefined): boolean {
  try {
    const db = getDb();
    const { sql, params } = tenantScope(tenantId);
    db.prepare(`DELETE FROM app_state WHERE ${sql}`).run(...params);
    healDemoPack(db, tenantId);
    return true;
  } catch (e) {
    console.error("[SQLite] clearScopedState() failed:", e);
    return false;
  }
}

/**
 * The demo school (t_default) is the product's showcase: a browser tab
 * left open from an older session can full-sync its stale localStorage
 * and wipe the seeded demo students/teachers/fees within seconds of a
 * fresh boot. The demo pack is idempotent and append-only (fixed IDs),
 * so simply re-running it after any full-state write on the demo tenant
 * keeps every panel demo-able. Real tenants are never touched.
 */
function healDemoPack(db: Database.Database, tenantId: string | null | undefined): void {
  if (tenantId && tenantId !== "t_default") return;
  seedDemoSchool(db);
}

/** DB stats computed over one tenant's keys only. */
export function getScopedDbStats(tenantId: string | null | undefined): { size: number; collections: number; lastSync: string | null } {
  try {
    const db = getDb();
    const { sql, params, ownKey } = tenantScope(tenantId);
    const rows = db.prepare(`SELECT key, value, updated_at FROM app_state WHERE ${sql}`).all(...params) as { key: string; value: string; updated_at: string }[];
    let size = 0;
    let lastSync: string | null = null;
    let collections = 0;
    for (const r of rows) {
      if (!ownKey(r.key)) continue;
      collections += 1;
      size += Buffer.byteLength(r.value, "utf8");
      if (!lastSync || r.updated_at > lastSync) lastSync = r.updated_at;
    }
    return {
      size,
      collections,
      lastSync: lastSync ? new Date(lastSync.replace(" ", "T") + "Z").toISOString() : null,
    };
  } catch (e) {
    console.error("[SQLite] getScopedDbStats() failed:", e);
    return { size: 0, collections: 0, lastSync: null };
  }
}

// Test the connection — used by /api/state/health (next commit)
export function testConnection(): { ok: boolean; error?: string } {
  try {
    const db = getDb();
    // SELECT 1 is the standard "ping" — throws if the DB is broken
    db.prepare("SELECT 1").get();
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.code || e?.message || "unknown" };
  }
}

// Close the connection (used for graceful shutdown / tests)
export function close(): void {
  if (db) {
    try { db.close(); } catch {}
    db = null;
    // Reset prepared statement cache too
    stmtUpsert = null;
    stmtSelectValue = null;
    stmtSelectAll = null;
    stmtDeleteAll = null;
    stmtDeleteKey = null;
    stmtStats = null;
  }
}

// Expose DB_PATH for diagnostics / health endpoint
export { DB_PATH };
