// POST /api/portal/marks — teacher enters exam marks
// Body: { examId, entries: [{ studentId, subject, obtained, total }] }
// Existing entry for (exam, student, subject) is replaced.
// Teacher session required; data stays inside the teacher's tenant.

import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { loadTenantCollection, saveTenantCollection, requireActiveTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Only teachers can enter marks" }, { status: 403 });
  }
  const gate = requireActiveTenant(user);
  if (gate.error) return NextResponse.json({ error: gate.error.message }, { status: gate.error.status });

  try {
    const { examId, entries } = await req.json();
    if (!examId || !Array.isArray(entries) || entries.length === 0) {
      return NextResponse.json({ success: false, error: "examId and entries[] required" }, { status: 400 });
    }

    const moduleData = loadTenantCollection<Record<string, any[]>>(user.tenantId, "moduleData", {});
    const marks: any[] = moduleData["marks"] || [];

    const now = new Date().toISOString();
    for (const e of entries) {
      if (!e?.studentId || !e?.subject) continue;
      const obtained = Math.max(0, Number(e.obtained) || 0);
      const total = Math.max(1, Number(e.total) || 100);
      const existingIdx = marks.findIndex(m => m.examId === examId && m.studentId === e.studentId && m.subject === e.subject);
      const entry = {
        id: existingIdx >= 0 ? marks[existingIdx].id : `MK${Date.now().toString(36)}${Math.floor(Math.random() * 1e5)}`,
        examId: String(examId),
        studentId: String(e.studentId),
        subject: String(e.subject).slice(0, 80),
        obtained,
        total,
        enteredBy: user.name,
        enteredAt: now,
      };
      if (existingIdx >= 0) marks[existingIdx] = entry; else marks.unshift(entry);
    }

    saveTenantCollection(user.tenantId, "moduleData", { ...moduleData, marks });
    return NextResponse.json({ success: true, saved: entries.length });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}
