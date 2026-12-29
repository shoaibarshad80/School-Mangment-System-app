import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { requireSaasAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireSaasAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  try {
    const db = getDb();
    db.prepare("UPDATE tenants SET status = 'active', updated_at = datetime('now') WHERE id = ?").run(id);
    db.prepare("INSERT INTO saas_audit_log (id, admin_id, action, tenant_id, details) VALUES (?, ?, ?, ?, ?)")
      .run(`audit-${Date.now()}`, "saas-admin-001", "tenant_reactivated", id, "{}");
    return NextResponse.redirect(new URL(`/saas-admin/schools/${id}?reactivated=true`, req.url));
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
