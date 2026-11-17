// ═══════════════════════════════════════════════════════════════
// School Detail — manage a single school (suspend, change plan, extend trial)
// ═══════════════════════════════════════════════════════════════

import { getDb } from "@/lib/sqlite-adapter";
import { formatPrice, daysRemainingInTrial } from "@/lib/plans";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function SchoolDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let school: any = null;
  let plans: any[] = [];

  try {
    const db = getDb();
    school = db.prepare(`
      SELECT t.id, t.name, t.slug, t.status, t.created_at, t.max_users,
             s.id as sub_id, s.plan_tier, s.status as sub_status, s.trial_ends_at,
             s.current_period_start, s.current_period_end,
             p.name as plan_name, p.price_monthly, p.modules, p.max_students
      FROM tenants t
      LEFT JOIN subscriptions s ON s.tenant_id = t.id
      LEFT JOIN plans p ON s.plan_tier = p.tier
      WHERE t.id = ?
    `).get(id);

    plans = db.prepare("SELECT tier, name, price_monthly FROM plans ORDER BY CASE tier WHEN 'trial' THEN 1 WHEN 'pro' THEN 2 WHEN 'enterprise' THEN 3 END").all();
  } catch {}

  if (!school) {
    return <div className="text-center py-12"><p className="text-sm text-muted-foreground">School not found</p><Link href="/saas-admin/schools" className="text-xs text-primary hover:underline mt-2 inline-block">← Back to schools</Link></div>;
  }

  const daysLeft = school.trial_ends_at ? daysRemainingInTrial(school.trial_ends_at) : null;
  const modules = school.modules ? JSON.parse(school.modules) : [];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <Link href="/saas-admin/schools" className="text-xs text-muted-foreground hover:text-foreground">← All Schools</Link>
        <div className="flex items-center justify-between mt-2">
          <div>
            <h2 className="text-lg font-semibold">{school.name}</h2>
            <p className="text-xs text-muted-foreground">/{school.slug} • Created {new Date(school.created_at).toLocaleDateString("en-GB")}</p>
          </div>
          <span className={`inline-block px-3 py-1 rounded-lg text-xs font-semibold capitalize ${school.status === "active" ? "bg-emerald-500/10 text-emerald-600" : "bg-red-500/10 text-red-600"}`}>
            {school.status}
          </span>
        </div>
      </div>

      {/* Subscription Info */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bg-card rounded-xl shadow-sm p-4">
          <p className="text-[10px] uppercase text-muted-foreground font-medium">Current Plan</p>
          <p className="text-lg font-bold mt-1">{school.plan_name || "—"}</p>
          <p className="text-xs text-muted-foreground">{school.price_monthly ? formatPrice(school.price_monthly) : "—"}</p>
        </div>
        <div className="bg-card rounded-xl shadow-sm p-4">
          <p className="text-[10px] uppercase text-muted-foreground font-medium">Subscription Status</p>
          <p className="text-lg font-bold mt-1 capitalize">{school.sub_status || "—"}</p>
          {daysLeft !== null && (
            <p className={`text-xs ${daysLeft > 0 ? "text-yellow-600" : "text-red-600"}`}>
              {daysLeft > 0 ? `${daysLeft} days left` : `Expired ${Math.abs(daysLeft)} days ago`}
            </p>
          )}
        </div>
        <div className="bg-card rounded-xl shadow-sm p-4">
          <p className="text-[10px] uppercase text-muted-foreground font-medium">Modules Unlocked</p>
          <p className="text-lg font-bold mt-1">{modules.length} modules</p>
          <p className="text-xs text-muted-foreground">{school.max_students === 0 ? "Unlimited students" : `${school.max_students} max students`}</p>
        </div>
      </div>

      {/* Actions */}
      <div className="bg-card rounded-xl shadow-sm p-5 space-y-4">
        <h3 className="text-sm font-semibold">Actions</h3>

        {/* Change Plan */}
        <div>
          <p className="text-xs font-medium text-muted-foreground mb-2">Change Plan</p>
          <div className="flex items-center gap-2">
            {plans.map(p => (
              <form key={p.tier} action={`/api/saas-admin/schools/${id}/change-plan`} method="POST">
                <input type="hidden" name="plan" value={p.tier} />
                <button type="submit" className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors ${school.plan_tier === p.tier ? "bg-primary text-primary-foreground" : "bg-muted/40 text-foreground hover:bg-muted"}`}>
                  {p.name} — {formatPrice(p.price_monthly)}
                </button>
              </form>
            ))}
          </div>
        </div>

        {/* Extend Trial */}
        {school.sub_status === "trial" || school.sub_status === "trial_expired" ? (
          <div>
            <p className="text-xs font-medium text-muted-foreground mb-2">Extend Trial</p>
            <div className="flex items-center gap-2">
              {[7, 14, 30].map(days => (
                <form key={days} action={`/api/saas-admin/schools/${id}/extend-trial`} method="POST">
                  <input type="hidden" name="days" value={days} />
                  <button type="submit" className="px-3 py-2 rounded-lg text-xs font-medium bg-yellow-500/10 text-yellow-600 hover:bg-yellow-500/20 transition-colors">
                    +{days} days
                  </button>
                </form>
              ))}
            </div>
          </div>
        ) : null}

        {/* Suspend / Reactivate */}
        <div>
          <p className="text-xs font-medium text-muted-foreground mb-2">Account Status</p>
          {school.status === "active" ? (
            <form action={`/api/saas-admin/schools/${id}/suspend`} method="POST">
              <button type="submit" className="px-4 py-2 rounded-lg text-xs font-medium bg-red-500/10 text-red-600 hover:bg-red-500/20 transition-colors">
                ⛔ Suspend School
              </button>
            </form>
          ) : (
            <form action={`/api/saas-admin/schools/${id}/reactivate`} method="POST">
              <button type="submit" className="px-4 py-2 rounded-lg text-xs font-medium bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 transition-colors">
                ✅ Reactivate School
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Modules list */}
      <div className="bg-card rounded-xl shadow-sm p-5">
        <h3 className="text-sm font-semibold mb-3">Unlocked Modules ({modules.length})</h3>
        <div className="flex flex-wrap gap-2">
          {modules.map((m: string) => (
            <span key={m} className="text-[10px] px-2 py-1 rounded-md bg-primary/5 text-primary font-medium">{m}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
