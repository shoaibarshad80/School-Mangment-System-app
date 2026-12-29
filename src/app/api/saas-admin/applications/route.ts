// ═══════════════════════════════════════════════════════════════
// /api/saas-admin/applications — admission applications (all schools)
//   GET    → list joined with school names (optional ?status=&tenant=)
//   POST   → decide on one application { id, decision: "accepted"|"rejected"|"reviewed" }
//     deciding "accepted" also ENROLLS the student into the school's
//     app_state (students collection) so they appear in the admin panel.
// Requires saas_admin session.
// ═══════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { requireSaasAdmin } from "@/lib/auth";
import { loadTenantCollection, saveTenantCollection } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!(await requireSaasAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const url = new URL(req.url);
    const status = url.searchParams.get("status");
    const tenantId = url.searchParams.get("tenant");

    const db = getDb();
    const clauses: string[] = [];
    const values: string[] = [];
    if (status && ["new", "reviewed", "accepted", "rejected"].includes(status)) {
      clauses.push("a.status = ?");
      values.push(status);
    }
    if (tenantId) {
      clauses.push("a.tenant_id = ?");
      values.push(tenantId);
    }

    const rows = db.prepare(`
      SELECT a.*, t.name AS school_name
      FROM admission_applications a
      JOIN tenants t ON t.id = a.tenant_id
      ${clauses.length ? "WHERE " + clauses.join(" AND ") : ""}
      ORDER BY a.created_at DESC
      LIMIT 500
    `).all(...values);

    return NextResponse.json({ success: true, applications: rows });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to load applications" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireSaasAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id, decision } = await req.json();
    if (!id || !["accepted", "rejected", "reviewed"].includes(decision)) {
      return NextResponse.json({ success: false, error: "id and decision (accepted|rejected|reviewed) required" }, { status: 400 });
    }

    const db = getDb();
    const app = db.prepare(`SELECT * FROM admission_applications WHERE id = ?`).get(id) as any;
    if (!app) return NextResponse.json({ success: false, error: "Application not found" }, { status: 404 });

    // Accepting = enroll the student into the school's app_state
    let enrolledStudentId: string | null = null;
    if (decision === "accepted") {
      try {
        const students = loadTenantCollection<any[]>(app.tenant_id, "students", []);
        const classes = loadTenantCollection<any[]>(app.tenant_id, "classes", []);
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
          cnic: "",
          bloodGroup: "",
          religion: "",
          nationality: "",
          address: app.address || "",
          fatherName: app.guardian_name || "",
          fatherCnic: "",
          fatherPhone: app.guardian_phone || "",
          fatherOccupation: "",
          motherName: "",
          motherPhone: "",
          motherOccupation: "",
          guardianName: app.guardian_name || "",
          guardianPhone: app.guardian_phone || "",
          guardianRelation: "Guardian",
          primaryContact: "father",
          emergencyContact: app.guardian_phone || "",
          emergencyName: app.guardian_name || "",
          monthlyFee: fee,
          outstandingAmount: fee,          // first month due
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
        saveTenantCollection(app.tenant_id, "students", students);
      } catch (err) {
        console.error("[saas-admin/applications] enrollment failed:", err);
      }
    }

    db.prepare(`
      UPDATE admission_applications
      SET status = ?, decided_by = ?, decided_at = datetime('now')
      WHERE id = ?
    `).run(decision, admin.email, id);

    db.prepare(`
      INSERT INTO saas_audit_log (id, admin_id, action, tenant_id, details)
      VALUES (?, ?, ?, ?, ?)
    `).run(`audit-${Date.now()}-${Math.floor(Math.random()*1e4)}`, admin.id,
      decision === "accepted" ? "application_accepted" : `application_${decision}`,
      app.tenant_id, JSON.stringify({ applicationId: id, student: app.student_name, enrolledStudentId }));

    return NextResponse.json({ success: true, decision, enrolledStudentId });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to decide application" }, { status: 500 });
  }
}
