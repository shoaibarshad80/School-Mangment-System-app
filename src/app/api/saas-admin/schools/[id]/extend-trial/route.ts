import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { requireSaasAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireSaasAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const formData = await req.formData();
  const days = parseInt(formData.get("days") as string) || 7;

  try {
    const db = getDb();
    // Get current trial_ends_at or now
    const sub = db.prepare("SELECT trial_ends_at FROM subscriptions WHERE tenant_id = ?").get(id) as any;
    const baseDate = sub?.trial_ends_at ? new Date(sub.trial_ends_at) : new Date();
    // If already expired, extend from NOW not the old expiry
    const effectiveBase = baseDate > new Date() ? baseDate : new Date();
    const newExpiry = new Date(effectiveBase.getTime() + days * 86400000);

    db.prepare("UPDATE subscriptions SET trial_ends_at = ?, status = 'trial', updated_at = datetime('now') WHERE tenant_id = ?")
      .run(newExpiry.toISOString(), id);

    db.prepare("INSERT INTO saas_audit_log (id, admin_id, action, tenant_id, details) VALUES (?, ?, ?, ?, ?)")
      .run(`audit-${Date.now()}`, "saas-admin-001", "trial_extended", id, JSON.stringify({ days }));

    return NextResponse.redirect(new URL(`/saas-admin/schools/${id}?extended=${days}`, req.url));
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
