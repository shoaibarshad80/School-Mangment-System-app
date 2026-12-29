// POST /api/portal/assignments — teacher posts homework/assignment
// Body: { class, title, description?, dueDate? }
// Teacher session required; data stays inside the teacher's tenant.

import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { loadTenantCollection, saveTenantCollection, requireActiveTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Only teachers can post assignments" }, { status: 403 });
  }
  const gate = requireActiveTenant(user);
  if (gate.error) return NextResponse.json({ error: gate.error.message }, { status: gate.error.status });

  try {
    const { class: cls, title, description, dueDate } = await req.json();
    const t = String(title || "").trim().slice(0, 150);
    if (!t) return NextResponse.json({ success: false, error: "Title is required" }, { status: 400 });

    const moduleData = loadTenantCollection<Record<string, any[]>>(user.tenantId, "moduleData", {});
    const assignments: any[] = moduleData["assignments"] || [];
    assignments.unshift({
      id: `AS${Date.now().toString(36)}${Math.floor(Math.random() * 1e5)}`,
      class: String(cls || "").slice(0, 60) || "All",
      title: t,
      description: String(description || "").slice(0, 1000),
      dueDate: /^\d{4}-\d{2}-\d{2}$/.test(String(dueDate || "")) ? dueDate : null,
      teacher: user.name,
      createdAt: new Date().toISOString(),
    });

    saveTenantCollection(user.tenantId, "moduleData", { ...moduleData, assignments });
    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}
