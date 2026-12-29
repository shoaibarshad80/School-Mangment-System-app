// ═══════════════════════════════════════════════════════════════
// /api/school/notices — notice board for the logged-in school
//   GET  → list notices (newest first)
//   POST { title, body, audience } → publish (admin/accountant only)
// Notices appear in the Teacher/Student/Parent portals filtered by
// audience ('all' is visible to everyone).
// ═══════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { requireSchoolUser } from "@/lib/auth";
import { requireActiveTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireSchoolUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const gate = requireActiveTenant(user);
  if (gate.error) return NextResponse.json({ error: gate.error.message }, { status: gate.error.status });

  try {
    const rows = getDb().prepare(`
      SELECT id, title, body, audience, created_by, created_at
      FROM notices WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100
    `).all(user.tenantId);
    return NextResponse.json({ success: true, notices: rows });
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
    const { title, body, audience } = await req.json();
    const t = String(title || "").trim().slice(0, 150);
    const b = String(body || "").trim().slice(0, 2000);
    const aud = ["all", "teachers", "students", "parents"].includes(audience) ? audience : "all";
    if (!t || !b) {
      return NextResponse.json({ success: false, error: "Title and body are required" }, { status: 400 });
    }

    const db = getDb();
    const id = `N${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1000)}`;
    db.prepare(`
      INSERT INTO notices (id, tenant_id, title, body, audience, created_by) VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, user.tenantId, t, b, aud, user.name);

    return NextResponse.json({ success: true, id });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const user = await requireSchoolUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const gate = requireActiveTenant(user);
  if (gate.error) return NextResponse.json({ error: gate.error.message }, { status: gate.error.status });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  try {
    getDb().prepare(`DELETE FROM notices WHERE id = ? AND tenant_id = ?`).run(id, user.tenantId);
    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}
