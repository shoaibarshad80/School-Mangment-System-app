// GET /api/saas-admin/stats — platform-wide numbers for the owner dashboard
// (requires saas_admin session)

import { NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { requireSaasAdmin } from "@/lib/auth";
import { loadTenantCollection } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await requireSaasAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const db = getDb();
    const tenants = db.prepare(`SELECT id FROM tenants WHERE status != 'deleted'`).all() as { id: string }[];

    // Students per tenant live in app_state; sum across all active schools
    let studentsTotal = 0;
    for (const t of tenants) {
      const list = loadTenantCollection<any[]>(t.id, "students", []);
      studentsTotal += Array.isArray(list) ? list.filter(s => s?.status !== "Left").length : 0;
    }

    const row = db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM tenants WHERE status = 'active') AS activeTenants,
        (SELECT COUNT(*) FROM tenants WHERE status = 'suspended') AS suspendedTenants,
        (SELECT COUNT(*) FROM subscriptions WHERE status = 'trial') AS trials,
        (SELECT COUNT(*) FROM subscriptions WHERE status = 'trial_expired') AS trialExpired,
        (SELECT COUNT(*) FROM admission_applications WHERE status = 'new') AS newApplications,
        (SELECT COUNT(*) FROM admission_applications) AS totalApplications,
        (SELECT COUNT(*) FROM users WHERE role IN ('teacher','student','parent')) AS portalAccounts,
        (SELECT COALESCE(SUM(p.price_monthly),0) FROM subscriptions s
           JOIN plans p ON p.tier = s.plan_tier
           JOIN tenants t ON t.id = s.tenant_id
           WHERE s.status = 'active' AND t.status = 'active') AS mrr
    `).get() as any;

    return NextResponse.json({
      success: true,
      stats: {
        schools: tenants.length,
        activeTenants: row.activeTenants || 0,
        suspendedTenants: row.suspendedTenants || 0,
        trials: row.trials || 0,
        trialExpired: row.trialExpired || 0,
        studentsTotal,
        newApplications: row.newApplications || 0,
        totalApplications: row.totalApplications || 0,
        portalAccounts: row.portalAccounts || 0,
        mrrCents: row.mrr || 0,
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to compute stats" }, { status: 500 });
  }
}
