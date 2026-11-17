// ═══════════════════════════════════════════════════════════════
// SaaS Admin Dashboard — overview of all schools, revenue, trials
// ═══════════════════════════════════════════════════════════════

import { getDb } from "@/lib/sqlite-adapter";
import { formatPrice } from "@/lib/plans";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default function SaasDashboardPage() {
  let kpis = { totalSchools: 0, active: 0, trials: 0, expired: 0, suspended: 0, mrr: 0 };
  let recentSchools: any[] = [];
  let planBreakdown: any[] = [];

  try {
    const db = getDb();

    // KPI counts
    const total = db.prepare("SELECT COUNT(*) as c FROM tenants WHERE status != 'deleted'").get() as any;
    const active = db.prepare("SELECT COUNT(*) as c FROM tenants WHERE status = 'active'").get() as any;
    const trials = db.prepare("SELECT COUNT(*) as c FROM subscriptions WHERE status = 'trial'").get() as any;
    const expired = db.prepare("SELECT COUNT(*) as c FROM subscriptions WHERE status = 'trial_expired'").get() as any;
    const suspended = db.prepare("SELECT COUNT(*) as c FROM tenants WHERE status = 'suspended'").get() as any;
    const mrr = db.prepare(`
      SELECT COALESCE(SUM(p.price_monthly), 0) as mrr
      FROM subscriptions s
      JOIN plans p ON s.plan_tier = p.tier
      WHERE s.status = 'active'
        AND s.tenant_id IN (SELECT id FROM tenants WHERE status = 'active')
    `).get() as any;
    kpis = {
      totalSchools: total?.c || 0,
      active: active?.c || 0,
      trials: trials?.c || 0,
      expired: expired?.c || 0,
      suspended: suspended?.c || 0,
      mrr: mrr?.mrr || 0,
    };

    // Recent schools (last 5)
    recentSchools = db.prepare(`
      SELECT t.id, t.name, t.slug, t.status,
             s.plan_tier, s.status as sub_status, s.trial_ends_at,
             p.name as plan_name, p.price_monthly
      FROM tenants t
      LEFT JOIN subscriptions s ON s.tenant_id = t.id
      LEFT JOIN plans p ON s.plan_tier = p.tier
      WHERE t.status != 'deleted'
      ORDER BY t.created_at DESC LIMIT 5
    `).all();

    // Plan breakdown
    planBreakdown = db.prepare(`
      SELECT s.plan_tier, p.name as plan_name, p.price_monthly,
             COUNT(*) as count,
             SUM(CASE WHEN s.status = 'trial' THEN 1 ELSE 0 END) as trials,
             SUM(CASE WHEN s.status = 'active' THEN 1 ELSE 0 END) as active,
             SUM(CASE WHEN s.status = 'trial_expired' THEN 1 ELSE 0 END) as expired
      FROM subscriptions s
      JOIN plans p ON s.plan_tier = p.tier
      GROUP BY s.plan_tier
      ORDER BY CASE s.plan_tier WHEN 'trial' THEN 1 WHEN 'pro' THEN 2 WHEN 'enterprise' THEN 3 ELSE 9 END
    `).all();
  } catch (e) {
    // DB not ready yet
  }

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard label="Total Schools" value={kpis.totalSchools} />
        <StatCard label="Active" value={kpis.active} color="text-emerald-600" />
        <StatCard label="On Trial" value={kpis.trials} color="text-yellow-600" />
        <StatCard label="Expired" value={kpis.expired} color="text-red-600" />
        <StatCard label="Suspended" value={kpis.suspended} color="text-orange-600" />
        <StatCard label="MRR" value={`$${(kpis.mrr / 100).toFixed(0)}`} color="text-emerald-600" />
      </div>

      {/* Recent Schools */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-border/40">
          <h3 className="text-sm font-semibold">Recent Schools</h3>
          <Link href="/saas-admin/schools" className="text-xs text-primary hover:underline">View all →</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/40 text-[10px] uppercase text-muted-foreground">
                <th className="text-left px-5 py-2 font-medium">School</th>
                <th className="text-left px-3 py-2 font-medium">Plan</th>
                <th className="text-left px-3 py-2 font-medium">Status</th>
                <th className="text-right px-5 py-2 font-medium">Price</th>
              </tr>
            </thead>
            <tbody>
              {recentSchools.map((s: any) => (
                <tr key={s.id} className="border-b border-border/20 hover:bg-muted/30 transition-colors">
                  <td className="px-5 py-2.5">
                    <Link href={`/saas-admin/schools/${s.id}`} className="font-medium text-foreground hover:text-primary">
                      {s.name}
                    </Link>
                    <p className="text-[10px] text-muted-foreground">{s.slug}</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="text-xs font-medium">{s.plan_name || "—"}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={s.status} subStatus={s.sub_status} />
                  </td>
                  <td className="px-5 py-2.5 text-right text-xs font-semibold tabular-nums">
                    {s.price_monthly ? formatPrice(s.price_monthly) : "—"}
                  </td>
                </tr>
              ))}
              {recentSchools.length === 0 && (
                <tr><td colSpan={4} className="text-center py-8 text-xs text-muted-foreground">No schools yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Plan Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {planBreakdown.map((p: any) => (
          <div key={p.plan_tier} className="bg-card rounded-xl shadow-sm p-4">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-semibold">{p.plan_name}</h4>
              <span className="text-xs font-bold text-muted-foreground">{formatPrice(p.price_monthly)}</span>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <div>
                <p className="text-[10px] text-muted-foreground uppercase">Total</p>
                <p className="font-bold text-lg">{p.count}</p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground uppercase">Active</p>
                <p className="font-bold text-emerald-600">{p.active}</p>
              </div>
              {p.plan_tier === "trial" && (
                <>
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase">Trial</p>
                    <p className="font-bold text-yellow-600">{p.trials}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase">Expired</p>
                    <p className="font-bold text-red-600">{p.expired}</p>
                  </div>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatCard({ label, value, color = "text-foreground" }: { label: string; value: string | number; color?: string }) {
  return (
    <div className="bg-card rounded-xl shadow-sm p-3">
      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={`text-xl font-bold tabular-nums mt-1 ${color}`}>{value}</p>
    </div>
  );
}

function StatusBadge({ status, subStatus }: { status: string; subStatus?: string }) {
  const styles: Record<string, string> = {
    active: "bg-emerald-500/10 text-emerald-600",
    suspended: "bg-red-500/10 text-red-600",
    trial: "bg-yellow-500/10 text-yellow-600",
    trial_expired: "bg-red-500/10 text-red-600",
    active_paid: "bg-emerald-500/10 text-emerald-600",
  };
  const label = subStatus === "trial" ? "Trial" : subStatus === "trial_expired" ? "Expired" : status === "active" ? "Active" : status === "suspended" ? "Suspended" : status;
  return <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold capitalize ${styles[subStatus || ""] || styles[status] || "bg-muted text-muted-foreground"}`}>{label}</span>;
}
