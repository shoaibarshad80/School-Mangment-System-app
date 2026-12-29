// ═══════════════════════════════════════════════════════════════
// GET /api/portal/overview — everything a portal role needs in ONE call
//
// Role payloads (tenant-scoped, session-enforced):
//   student → own record, attendance stats, marks, fees, assignments, notices
//   parent  → children[] (each shaped like the student payload) + notices
//   teacher → own record, classes + students, exams, marked attendance
//             stats, assignments they posted, notices
// Notices are audience-filtered by role.
// ═══════════════════════════════════════════════════════════════

import { NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { getSessionUser } from "@/lib/auth";
import { loadTenantCollection, requireActiveTenant, getTenantById } from "@/lib/tenant";

export const dynamic = "force-dynamic";

interface AttendanceRecord { id: string; studentId: string; date: string; status: string; markedBy: string; markedAt: string }
interface MarkEntry { id: string; examId: string; studentId: string; subject: string; obtained: number; total: number; enteredBy?: string }
interface Assignment { id: string; class: string; title: string; description?: string; dueDate?: string; teacher?: string; createdAt?: string }

function noticesFor(tenantId: string, role: string) {
  try {
    const rows = getDb().prepare(
      `SELECT id, title, body, audience, created_by, created_at FROM notices
       WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 30`
    ).all(tenantId) as any[];
    const audiences = role === "teacher" ? ["all", "teachers"] : role === "parent" ? ["all", "parents"] : ["all", "students"];
    return rows.filter(n => audiences.includes(n.audience));
  } catch {
    return [];
  }
}

function studentPayload(tenantId: string, student: any) {
  const attendance = (loadTenantCollection<AttendanceRecord[]>(tenantId, "attendanceRecords", []) || [])
    .filter(r => r.studentId === student.id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const counts = { Present: 0, Absent: 0, Late: 0, Leave: 0, "Half-Day": 0 } as Record<string, number>;
  attendance.forEach(r => { counts[r.status] = (counts[r.status] || 0) + 1; });
  const marked = attendance.length;
  const presentish = counts.Present + counts.Late + (counts["Half-Day"] || 0);
  const attendancePct = marked > 0 ? Math.round((presentish / marked) * 1000) / 10 : null;

  const exams = loadTenantCollection<any[]>(tenantId, "moduleData", {})["exams"] || [];
  const examName = (id: string) => exams.find((e: any) => e.id === id)?.name || id;
  const marks = ((loadTenantCollection<any[]>(tenantId, "moduleData", {})["marks"] || []) as MarkEntry[])
    .filter(m => m.studentId === student.id)
    .map(m => ({ ...m, examName: examName(m.examId) }));

  const fees = (loadTenantCollection<any[]>(tenantId, "feeCollections", []) || [])
    .filter(f => f.studentId === student.id)
    .sort((a: any, b: any) => (a.date < b.date ? 1 : -1));

  const assignments = ((loadTenantCollection<any[]>(tenantId, "moduleData", {})["assignments"] || []) as Assignment[])
    .filter(a => !a.class || a.class === `${student.class}` || a.class === `${student.class}-${student.section}`);

  return {
    student: {
      id: student.id, name: student.name, rollNo: student.rollNo, class: student.class,
      section: student.section, monthlyFee: student.monthlyFee || 0,
      outstandingAmount: student.outstandingAmount || 0,
      feePaidThisMonth: Boolean(student.feePaidThisMonth),
      fatherName: student.fatherName || "", fatherPhone: student.fatherPhone || "",
    },
    attendance: { records: attendance.slice(0, 60), counts, pct: attendancePct, markedTotal: marked },
    marks,
    fees: { history: fees.slice(0, 20), totalPaid: fees.reduce((s, f) => s + (Number(f.amount) || 0), 0) },
    assignments: assignments.slice(0, 20),
  };
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["teacher", "student", "parent"].includes(user.role)) {
    return NextResponse.json({ error: "This portal is for teacher, student and parent accounts" }, { status: 403 });
  }
  const gate = requireActiveTenant(user);
  if (gate.error) return NextResponse.json({ error: gate.error.message }, { status: gate.error.status });
  const tenantId = user.tenantId!;
  const tenant = getTenantById(tenantId);

  try {
    const notices = noticesFor(tenantId, user.role);
    const moduleData = loadTenantCollection<Record<string, any[]>>(tenantId, "moduleData", {});
    const exams = moduleData["exams"] || [];

    if (user.role === "teacher") {
      const teachers = loadTenantCollection<any[]>(tenantId, "teachers", []);
      const me = teachers.find(t => t.id === user.linkedId) || null;
      const myClasses: string[] = me?.classes?.length ? me.classes : [];
      const students = (loadTenantCollection<any[]>(tenantId, "students", []) || [])
        .filter(s => s.status === "Active" && (myClasses.length === 0 || myClasses.includes(s.class)))
        .sort((a, b) => `${a.class}${a.section}${a.rollNo}`.localeCompare(`${b.class}${b.section}${b.rollNo}`));

      const attendance = (loadTenantCollection<AttendanceRecord[]>(tenantId, "attendanceRecords", []) || [])
        .filter(r => r.markedBy === user.name || myClasses.length === 0)
        .sort((a, b) => (a.date < b.date ? 1 : -1));
      const today = new Date().toISOString().slice(0, 10);
      const todayCount = attendance.filter(r => r.date === today).length;

      const assignments = ((moduleData["assignments"] || []) as Assignment[])
        .filter(a => !me || !a.teacher || a.teacher === me.name)
        .slice(0, 20);

      return NextResponse.json({
        success: true,
        role: "teacher",
        school: tenant?.name || "",
        user: { name: user.name, email: user.email },
        teacher: me ? { id: me.id, name: me.name, designation: me.designation, classes: myClasses, subjects: me.subjects || [] } : { id: null, name: user.name, designation: "", classes: myClasses, subjects: [] },
        classes: myClasses,
        students: students.map(s => ({ id: s.id, name: s.name, rollNo: s.rollNo, class: s.class, section: s.section })),
        exams: exams.map((e: any) => ({ id: e.id, name: e.name, type: e.type, startDate: e.startDate, classes: e.classes || [] })),
        attendanceStats: { todayMarked: todayCount, recent: attendance.slice(0, 30) },
        assignments,
        notices,
      });
    }

    if (user.role === "student") {
      const students = loadTenantCollection<any[]>(tenantId, "students", []);
      const me = students.find(s => s.id === user.linkedId) || students[0] || null;
      return NextResponse.json({
        success: true,
        role: "student",
        school: tenant?.name || "",
        user: { name: user.name, email: user.email },
        notices,
        exams: exams.map((e: any) => ({ id: e.id, name: e.name, type: e.type, startDate: e.startDate })),
        ...(me ? studentPayload(tenantId, me) : { student: null }),
      });
    }

    // parent
    const students = loadTenantCollection<any[]>(tenantId, "students", []);
    let childIds = user.linkedIds?.length ? user.linkedIds : (user.linkedId ? [user.linkedId] : []);
    if (childIds.length === 0 && students.length > 0) childIds = [students[0].id];
    const children = childIds
      .map(id => students.find(s => s.id === id))
      .filter(Boolean)
      .map(s => studentPayload(tenantId, s!));

    return NextResponse.json({
      success: true,
      role: "parent",
      school: tenant?.name || "",
      user: { name: user.name, email: user.email },
      notices,
      exams: exams.map((e: any) => ({ id: e.id, name: e.name, type: e.type, startDate: e.startDate })),
      children,
    });
  } catch (e: any) {
    console.error("[api/portal/overview]", e);
    return NextResponse.json({ error: e?.message || "Failed to load portal data" }, { status: 500 });
  }
}
