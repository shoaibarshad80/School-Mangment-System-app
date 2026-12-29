// Quick harness: run the demo seed against a throwaway DB copy and
// print what it produced.
process.env.SQLITE_DB_PATH = "/tmp/dbtest/test.db";

import { getDb } from "../src/lib/sqlite-adapter";

const db = getDb();

const q = (sql: string, ...args: any[]) => db.prepare(sql).all(...args);

const j = (key: string) => {
  const rows = q(`SELECT value FROM app_state WHERE key = ?`, key) as any[];
  return rows.length ? JSON.parse(rows[0].value) : null;
};

console.log("== users ==");
console.table(q(`SELECT id, email, role, linked_id, linked_ids FROM users WHERE tenant_id='t_default'`));
console.log("== counts ==");
console.log("students:", j("students")?.length, "| demo students:", j("students")?.filter((s: any) => s.id.startsWith("s_demo")).length);
console.log("teachers:", j("teachers")?.length, "| demo teachers:", j("teachers")?.filter((t: any) => t.id.startsWith("tch_demo")).length);
console.log("attendanceRecords:", j("attendanceRecords")?.length);
const md = j("moduleData");
console.log("exams:", md?.exams?.length, "marks:", md?.marks?.length, "assignments:", md?.assignments?.length);
console.log("feeCollections:", j("feeCollections")?.length);
console.log("website key:", !!j("website"));
console.log("notices:", q(`SELECT id, title, audience FROM notices WHERE tenant_id='t_default'`));

// Idempotency: run a second getDb (same db object) — simulate reboot by
// counting again after re-running seed logic through a fresh connection.
console.log("\n== idempotency check ==");
const before = {
  students: j("students").length,
  attendance: j("attendanceRecords").length,
  marks: j("moduleData").marks.length,
  fees: j("feeCollections").length,
  notices: q(`SELECT COUNT(*) c FROM notices`).length,
};
// force re-init by clearing cached module? Instead call seedDemoSchool again directly:
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { seedDemoSchool } = require("../src/lib/demo-seed");
seedDemoSchool(db);
const after = {
  students: j("students").length,
  attendance: j("attendanceRecords").length,
  marks: j("moduleData").marks.length,
  fees: j("feeCollections").length,
  notices: q(`SELECT COUNT(*) c FROM notices`).length,
};
console.log("before:", before, "\nafter: ", after);
console.log("IDEMPOTENT:", JSON.stringify(before) === JSON.stringify(after) ? "PASS" : "FAIL");
