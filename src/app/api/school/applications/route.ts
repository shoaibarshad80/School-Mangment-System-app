// ═══════════════════════════════════════════════════════════════
// /api/school/applications — the school's own admission applications
//   GET  → list for the logged-in school (admin/accountant session)
//   POST { id, decision: accepted|rejected|reviewed }
//     accepted → creates the student in THIS school's app_state
//                (same enrollment as the super admin panel)
// Requires school session; tenant scoping is enforced.
// ═══════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { requireSchoolUser } from "@/lib/auth";
import { loadTenantCollection, saveTenantCollection, requireActiveTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireSchoolUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const gate = requireActiveTenant(user);
  if (gate.error) return NextResponse.json({ error: gate.error.message }, { status: gate.error.status });

  try {
    const rows = getDb().prepare(`
      SELECT * FROM admission_applications
      WHERE tenant_id = ? ORDER BY
        CASE status WHEN 'new' THEN 0 WHEN 'reviewed' THEN 1 ELSE 2 END,
        created_at DESC LIMIT 300
    `).all(user.tenantId);
    return NextResponse.json({ success: true, applications: rows });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = await requireSchoolUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const gate = requireActiveTenant(user);
  if (gate.error) return NextResponse.json({ error: gate.error.message }, { status: gate.error.status });

  try {
    const { id, decision } = await req.json();
    if (!id || !["accepted", "rejected", "reviewed"].includes(decision)) {
      return NextResponse.json({ success: false, error: "id and decision required" }, { status: 400 });
    }

    const db = getDb();
    const app = db.prepare(`SELECT * FROM admission_applications WHERE id = ? AND tenant_id = ?`).get(id, user.tenantId) as any;
    if (!app) return NextResponse.json({ success: false, error: "Application not found for your school" }, { status: 404 });

    // Accept = enroll into the school's own students collection
    let enrolledStudentId: string | null = null;
    if (decision === "accepted") {
      const students = loadTenantCollection<any[]>(user.tenantId, "students", []);
      const classes = loadTenantCollection<any[]>(user.tenantId, "classes", []);
      const cls = classes.find((c: any) => c?.name === app.class_applied);
      const fee = Number(cls?.monthlyFee) || 0;
      enrolledStudentId = `S${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 100)}`;
      students.unshift({
        id: enrolledStudentId,
        rollNo: String(students.length + 1).padStart(3, "0"),
        name: app.student_name,
        class: app.class_applied,
        section: cls?.sections?.[0] || "A",
        gender: app.gender || "Male",
        dob: app.dob || "",
        cnic: "", bloodGroup: "", religion: "", nationality: "",
        address: app.address || "",
        fatherName: app.guardian_name || "",
        fatherCnic: "",
        fatherPhone: app.guardian_phone || "",
        fatherOccupation: "",
        motherName: "", motherPhone: "", motherOccupation: "",
        guardianName: app.guardian_name || "",
        guardianPhone: app.guardian_phone || "",
        guardianRelation: "Guardian",
        primaryContact: "father",
        emergencyContact: app.guardian_phone || "",
        emergencyName: app.guardian_name || "",
        monthlyFee: fee,
        outstandingAmount: fee,
        feePaidThisMonth: false,
        lastPaidMonth: "",
        concessionPercent: 0,
        hostelResident: false,
        transportOptIn: false,
        photo: null,
        status: "Active",
        academicStatus: "New",
        admissionDate: new Date().toISOString().slice(0, 10),
        documents: [],
        __fromApplication: app.id,
      });
      saveTenantCollection(user.tenantId, "students", students);
    }

    db.prepare(`UPDATE admission_applications SET status = ?, decided_by = ?, decided_at = datetime('now') WHERE id = ?`)
      .run(decision, user.email, id);

    return NextResponse.json({ success: true, decision, enrolledStudentId });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}
