// ═══════════════════════════════════════════════════════════════
// Schools List — all tenants with plan, status, and quick numbers
// ═══════════════════════════════════════════════════════════════

import { getDb } from "@/lib/sqlite-adapter";
import { formatPrice, daysRemainingInTrial } from "@/lib/plans";
import { loadTenantCollection } from "@/lib/tenant";
import { OnboardSchoolDialog } from "@/components/saas/OnboardSchoolDialog";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default function SchoolsPage() {
  let schools: any[] = [];

  try {
    const db = getDb();
    const rows = db.prepare(`
      SELECT t.id, t.name, t.slug, t.status, t.created_at,
             s.plan_tier, s.status as sub_status, s.trial_ends_at,
             p.name as plan_name, p.price_monthly
      FROM tenants t
      LEFT JOIN subscriptions s ON s.tenant_id = t.id
      LEFT JOIN plans p ON s.plan_tier = p.tier
      WHERE t.status != 'deleted'
      ORDER BY t.created_at DESC
    `).all() as any[];

    schools = rows.map(r => {
      let students = 0;
      let newApps = 0;
      try {
        const list = loadTenantCollection<any[]>(r.id, "students", []);
        students = Array.isArray(list) ? list.filter(s => s?.status !== "Left").length : 0;
        newApps = (db.prepare(`SELECT COUNT(*) c FROM admission_applications WHERE tenant_id = ? AND status = 'new'`).get(r.id) as any)?.c || 0;
      } catch {}
      return { ...r, students, newApps };
    });
  } catch {}

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight">All schools</h2>
          <p className="text-xs text-muted-foreground mt-0.5">{schools.length} registered · click a school to manage plans, accounts and applications</p>
        </div>
        <OnboardSchoolDialog />
      </div>

      <div className="bg-card rounded-2xl border border-border/40 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/40 text-[10px] uppercase text-muted-foreground">
                <th className="text-left px-5 py-2.5 font-medium">School</th>
                <th className="text-left px-3 py-2.5 font-medium">Plan</th>
                <th className="text-left px-3 py-2.5 font-medium">Status</th>
                <th className="text-right px-3 py-2.5 font-medium">Students</th>
                <th className="text-right px-3 py-2.5 font-medium">Apps</th>
                <th className="text-right px-5 py-2.5 font-medium">Price</th>
              </tr>
            </thead>
            <tbody>
              {schools.map((s: any) => {
                const daysLeft = s.trial_ends_at ? daysRemainingInTrial(s.trial_ends_at) : null;
                return (
                  <tr key={s.id} className="border-b border-border/20 hover:bg-muted/30 transition-colors">
                    <td className="px-5 py-3">
                      <Link href={`/saas-admin/schools/${s.id}`} className="font-semibold text-[13px] text-foreground hover:text-primary transition-colors">
                        {s.name}
                      </Link>
                      <p className="text-[10px] text-muted-foreground">
                        {s.slug} · joined {new Date(s.created_at).toLocaleDateString("en-GB")}
                        {s.status === "active" && (
                          <>
                            {" · "}
                            <a href={`/site/${s.slug}`} target="_blank" rel="noreferrer" className="text-primary hover:underline font-medium">
                              website ↗
                            </a>
                          </>
                        )}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <span className="text-xs font-semibold">{s.plan_name || "—"}</span>
                      {daysLeft !== null && (
                        <p className={`text-[10px] font-medium ${daysLeft > 0 ? "text-amber-600" : "text-red-600"}`}>
                          {daysLeft > 0 ? `${daysLeft}d of trial left` : `trial ended ${Math.abs(daysLeft)}d ago`}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        s.status === "active" ? "bg-emerald-500/10 text-emerald-600" : "bg-red-500/10 text-red-600"
                      }`}>{s.status}</span>
                    </td>
                    <td className="px-3 py-3 text-right text-xs font-semibold tabular-nums">{s.students.toLocaleString()}</td>
                    <td className="px-3 py-3 text-right">
                      {s.newApps > 0 ? (
                        <span className="text-[10px] font-bold text-amber-600 bg-amber-500/10 rounded-full px-2 py-0.5">{s.newApps} new</span>
                      ) : <span className="text-xs text-muted-foreground">—</span>}
                    </td>
                    <td className="px-5 py-3 text-right text-xs font-semibold tabular-nums">
                      {s.price_monthly ? formatPrice(s.price_monthly) : "—"}
                    </td>
                  </tr>
                );
              })}
              {schools.length === 0 && (
                <tr><td colSpan={6} className="text-center py-12 text-xs text-muted-foreground">No schools yet — onboard your first one.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
