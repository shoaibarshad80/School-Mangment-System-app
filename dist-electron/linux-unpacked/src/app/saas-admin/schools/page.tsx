// ═══════════════════════════════════════════════════════════════
// Schools List — all tenants with suspend/activate/plan change
// ═══════════════════════════════════════════════════════════════

import { getDb } from "@/lib/sqlite-adapter";
import { formatPrice, daysRemainingInTrial } from "@/lib/plans";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default function SchoolsPage() {
  let schools: any[] = [];

  try {
    const db = getDb();
    schools = db.prepare(`
      SELECT t.id, t.name, t.slug, t.status, t.created_at,
             s.plan_tier, s.status as sub_status, s.trial_ends_at,
             p.name as plan_name, p.price_monthly
      FROM tenants t
      LEFT JOIN subscriptions s ON s.tenant_id = t.id
      LEFT JOIN plans p ON s.plan_tier = p.tier
      WHERE t.status != 'deleted'
      ORDER BY t.created_at DESC
    `).all();
  } catch {}

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">All Schools</h2>
          <p className="text-xs text-muted-foreground">{schools.length} schools registered</p>
        </div>
      </div>

      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/40 text-[10px] uppercase text-muted-foreground">
                <th className="text-left px-5 py-2 font-medium">School</th>
                <th className="text-left px-3 py-2 font-medium">Plan</th>
                <th className="text-left px-3 py-2 font-medium">Status</th>
                <th className="text-left px-3 py-2 font-medium">Trial Ends</th>
                <th className="text-right px-3 py-2 font-medium">Price</th>
                <th className="text-right px-5 py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {schools.map((s: any) => {
                const daysLeft = s.trial_ends_at ? daysRemainingInTrial(s.trial_ends_at) : null;
                return (
                  <tr key={s.id} className="border-b border-border/20 hover:bg-muted/30 transition-colors">
                    <td className="px-5 py-3">
                      <Link href={`/saas-admin/schools/${s.id}`} className="font-medium text-foreground hover:text-primary">
                        {s.name}
                      </Link>
                      <p className="text-[10px] text-muted-foreground">{s.slug}</p>
                    </td>
                    <td className="px-3 py-3">
                      <span className="text-xs font-medium">{s.plan_name || "—"}</span>
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={s.status} subStatus={s.sub_status} />
                    </td>
                    <td className="px-3 py-3">
                      {daysLeft !== null ? (
                        <span className={`text-xs font-medium ${daysLeft > 0 ? "text-yellow-600" : "text-red-600"}`}>
                          {daysLeft > 0 ? `${daysLeft}d left` : `${Math.abs(daysLeft)}d ago`}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right text-xs font-semibold tabular-nums">
                      {s.price_monthly ? formatPrice(s.price_monthly) : "—"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link href={`/saas-admin/schools/${s.id}`} className="text-xs text-primary hover:underline font-medium">
                        Manage →
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {schools.length === 0 && (
                <tr><td colSpan={6} className="text-center py-12 text-xs text-muted-foreground">No schools registered yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status, subStatus }: { status: string; subStatus?: string }) {
  const styles: Record<string, string> = {
    active: "bg-emerald-500/10 text-emerald-600",
    suspended: "bg-red-500/10 text-red-600",
    trial: "bg-yellow-500/10 text-yellow-600",
    trial_expired: "bg-red-500/10 text-red-600",
  };
  const label = subStatus === "trial" ? "Trial" : subStatus === "trial_expired" ? "Expired" : status === "active" ? "Active" : status === "suspended" ? "Suspended" : status;
  return <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold capitalize ${styles[subStatus || ""] || styles[status] || "bg-muted text-muted-foreground"}`}>{label}</span>;
}
