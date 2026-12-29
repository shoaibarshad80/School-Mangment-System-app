import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { requireSaasAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireSaasAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const formData = await req.formData();
  const plan = formData.get("plan") as string;

  if (!plan || !["trial", "pro", "enterprise"].includes(plan)) {
    return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
  }

  try {
    const db = getDb();
    const tx = db.transaction(() => {
      // Update or insert subscription
      const existing = db.prepare("SELECT id FROM subscriptions WHERE tenant_id = ?").get(id);
      if (existing) {
        db.prepare("UPDATE subscriptions SET plan_tier = ?, status = ?, updated_at = datetime('now') WHERE tenant_id = ?")
          .run(plan, plan === "trial" ? "trial" : "active", id);
      } else {
        db.prepare("INSERT INTO subscriptions (id, tenant_id, plan_tier, status) VALUES (?, ?, ?, ?)")
          .run(`sub-${Date.now()}`, id, plan, plan === "trial" ? "trial" : "active");
      }
      // Audit log
      db.prepare("INSERT INTO saas_audit_log (id, admin_id, action, tenant_id, details) VALUES (?, ?, ?, ?, ?)")
        .run(`audit-${Date.now()}-${Math.floor(Math.random() * 1e4)}`, admin.id, "plan_changed", id, JSON.stringify({ to: plan }));
    });
    tx();

    return NextResponse.redirect(new URL(`/saas-admin/schools/${id}?changed=plan`, req.url));
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
