// Build a minimal DB that mimics the deployed instance state:
// 1 tenant, 1 old student, empty teachers, 7 starter classes, users table
// with the previously-linked demo student account, one notice.
import Database from "better-sqlite3";
import fs from "fs";

const path = "/tmp/repro-deploy/school.db";
fs.rmSync("/tmp/repro-deploy", { recursive: true, force: true });
fs.mkdirSync("/tmp/repro-deploy", { recursive: true });

const db = new Database(path);
db.pragma("journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS app_state (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS tenants (
    id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
    domain TEXT, status TEXT NOT NULL DEFAULT 'active', max_users INTEGER NOT NULL DEFAULT 50,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY NOT NULL, tenant_id TEXT, email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active', linked_id TEXT, linked_ids TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS notices (
    id TEXT PRIMARY KEY NOT NULL, tenant_id TEXT NOT NULL REFERENCES tenants(id),
    title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', audience TEXT NOT NULL DEFAULT 'all',
    created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS plans (tier TEXT PRIMARY KEY, name TEXT, description TEXT, price_monthly INTEGER DEFAULT 0, trial_days INTEGER DEFAULT 0, modules TEXT DEFAULT '[]', features TEXT DEFAULT '{}', max_students INTEGER DEFAULT 0, max_users INTEGER DEFAULT 1, updated_at TEXT DEFAULT (datetime('now')));
`);

db.prepare(`INSERT INTO tenants (id, name, slug) VALUES ('t_default', 'Demo Public School', 'demo-school')`).run();
db.prepare(`INSERT INTO app_state (key, value) VALUES ('students', ?)`).run(JSON.stringify([
  { id: "SCH-2026-801017", rollNo: "001", name: "shoaib", class: "Nursery", section: "A", status: "Active", monthlyFee: 2000, feePaidThisMonth: false, outstandingAmount: 2000, attendancePct: 0, fatherName: "test", fatherPhone: "0300" },
]));
db.prepare(`INSERT INTO app_state (key, value) VALUES ('teachers', '[]')`).run();
db.prepare(`INSERT INTO app_state (key, value) VALUES ('attendanceRecords', '[]')`).run();
db.prepare(`INSERT INTO app_state (key, value) VALUES ('feeCollections', '[]')`).run();
db.prepare(`INSERT INTO app_state (key, value) VALUES ('moduleData', '{}')`).run();
db.prepare(`INSERT INTO app_state (key, value) VALUES ('classes', ?)`).run(JSON.stringify([
  { name: "Nursery", sections: ["A"], monthlyFee: 2000 },
  { name: "Prep", sections: ["A"], monthlyFee: 2200 },
  { name: "Grade 1", sections: ["A", "B"], monthlyFee: 2500 },
  { name: "Grade 2", sections: ["A", "B"], monthlyFee: 2500 },
  { name: "Grade 3", sections: ["A", "B"], monthlyFee: 2800 },
  { name: "Grade 4", sections: ["A"], monthlyFee: 2800 },
  { name: "Grade 5", sections: ["A"], monthlyFee: 3000 },
]));
db.prepare(`INSERT INTO app_state (key, value) VALUES ('subjects', '["English","Mathematics","Science","Urdu","Islamiat","Social Studies"]')`).run();
// demo users pre-linked like the deployed DB (student linked to the OLD record)
const fakeHash = "scrypt$00$00";
db.prepare(`INSERT INTO users (id, tenant_id, email, password_hash, name, role, linked_id) VALUES
  ('u_demo_admin','t_default','principal@demo.edu',?,'Principal (Demo)','admin',NULL),
  ('u_demo_teacher','t_default','teacher@demo.edu',?,'Teacher (Demo)','teacher',NULL),
  ('u_demo_student','t_default','student@demo.edu',?,'Student (Demo)','student','SCH-2026-801017'),
  ('u_demo_parent','t_default','parent@demo.edu',?,'Parent (Demo)','parent',NULL)`).run(fakeHash, fakeHash, fakeHash, fakeHash);
db.prepare(`INSERT INTO notices (id, tenant_id, title, body, audience) VALUES ('NMY82LA9978','t_default','Winter Vacation Schedule','x','all')`).run();
db.close();
console.log("repro DB ready at", path);
