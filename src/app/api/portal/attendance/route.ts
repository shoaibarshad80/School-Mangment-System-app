// POST /api/portal/attendance — teacher marks attendance for a class
// Body: { date: "YYYY-MM-DD", records: [{ studentId, status: Present|Absent|Late|Leave|Half-Day }] }
// Same-day records are REPLACED (edit-safe re-marking), others kept.
// Teacher session required; data stays inside the teacher's tenant.

import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { loadTenantCollection, saveTenantCollection, requireActiveTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

const VALID = ["Present", "Absent", "Late", "Leave", "Half-Day"];

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Only teachers can mark attendance" }, { status: 403 });
  }
  const gate = requireActiveTenant(user);
  if (gate.error) return NextResponse.json({ error: gate.error.message }, { status: gate.error.status });

  try {
    const { date, records } = await req.json();
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(date || "")) ? date : new Date().toISOString().slice(0, 10);
    if (!Array.isArray(records) || records.length === 0) {
      return NextResponse.json({ success: false, error: "records[] required" }, { status: 400 });
    }

    const existing = loadTenantCollection<any[]>(user.tenantId, "attendanceRecords", []) || [];
    const keep = existing.filter(r => r.date !== day);
    const added = records
      .filter((r: any) => r?.studentId && VALID.includes(r.status))
      .map((r: any) => ({
        id: `AR${Date.now().toString(36)}${Math.floor(Math.random() * 1e5)}`,
        studentId: String(r.studentId),
        date: day,
        status: r.status,
        markedBy: user.name,
        markedAt: new Date().toISOString(),
      }));

    saveTenantCollection(user.tenantId, "attendanceRecords", [...added, ...keep]);
    return NextResponse.json({ success: true, saved: added.length, date: day });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}
