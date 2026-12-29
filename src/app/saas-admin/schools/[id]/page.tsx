// ═══════════════════════════════════════════════════════════════
// School Detail — subscription controls, portal accounts, applications
// Server component + client AccountsManager for portal logins.
// ═══════════════════════════════════════════════════════════════

import { getDb } from "@/lib/sqlite-adapter";
import { formatPrice, daysRemainingInTrial } from "@/lib/plans";
import { loadTenantCollection } from "@/lib/tenant";
import { AccountsManager } from "@/components/saas/AccountsManager";
import Link from "next/link";
import { ArrowLeft, CreditCard, Clock, Power } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function SchoolDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let school: any = null;
  let plans: any[] = [];
  let applications: any[] = [];
  let studentsCount = 0;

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
    applications = db.prepare(`
      SELECT * FROM admission_applications WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 50
    `).all(id);
    const list = loadTenantCollection<any[]>(id, "students", []);
    studentsCount = Array.isArray(list) ? list.filter(s => s?.status !== "Left").length : 0;
  } catch {}

  if (!school) {
    return <div className="text-center py-12"><p className="text-sm text-muted-foreground">School not found</p><Link href="/saas-admin/schools" className="text-xs text-primary hover:underline mt-2 inline-block">← Back to schools</Link></div>;
  }

  const daysLeft = school.trial_ends_at ? daysRemainingInTrial(school.trial_ends_at) : null;
  const modules = school.modules ? JSON.parse(school.modules) : [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <Link href="/saas-admin/schools" className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"><ArrowLeft className="w-3 h-3" /> All Schools</Link>
        <div className="flex items-center justify-between mt-2">
          <div>
            <h2 className="text-lg font-bold tracking-tight">{school.name}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">{school.slug} · joined {new Date(school.created_at).toLocaleDateString("en-GB")} · {studentsCount} active students</p>
          </div>
          <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold uppercase ${school.status === "active" ? "bg-emerald-500/10 text-emerald-600" : "bg-red-500/10 text-red-600"}`}>
            {school.status}
          </span>
        </div>
      </div>

      {/* Subscription info */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-card rounded-2xl border border-border/40 p-4">
          <p className="text-[10px] uppercase text-muted-foreground font-semibold flex items-center gap-1.5"><CreditCard className="w-3 h-3" /> Current plan</p>
          <p className="text-lg font-bold mt-1.5">{school.plan_name || "—"}</p>
          <p className="text-xs text-muted-foreground">{school.price_monthly ? formatPrice(school.price_monthly) : "—"}</p>
        </div>
        <div className="bg-card rounded-2xl border border-border/40 p-4">
          <p className="text-[10px] uppercase text-muted-foreground font-semibold">Subscription status</p>
          <p className="text-lg font-bold mt-1.5 capitalize">{school.sub_status || "—"}</p>
          {daysLeft !== null && (
            <p className={`text-xs font-medium ${daysLeft > 0 ? "text-amber-600" : "text-red-600"}`}>
              {daysLeft > 0 ? `${daysLeft} days left` : `Expired ${Math.abs(daysLeft)} days ago`}
            </p>
          )}
        </div>
        <div className="bg-card rounded-2xl border border-border/40 p-4">
          <p className="text-[10px] uppercase text-muted-foreground font-semibold">Limits</p>
          <p className="text-lg font-bold mt-1.5">{modules.length} modules</p>
          <p className="text-xs text-muted-foreground">{school.max_students === 0 ? "Unlimited students" : `${school.max_students} max students`}</p>
        </div>
      </div>

      {/* Subscription actions */}
      <div className="bg-card rounded-2xl border border-border/40 p-5 space-y-4">
        <div>
          <p className="text-xs font-semibold text-muted-foreground mb-2">Change plan</p>
          <div className="flex flex-wrap items-center gap-2">
            {plans.map((p: any) => (
              <form key={p.tier} action={`/api/saas-admin/schools/${id}/change-plan`} method="POST">
                <input type="hidden" name="plan" value={p.tier} />
                <button type="submit" className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${school.plan_tier === p.tier ? "bg-primary text-primary-foreground shadow-md shadow-primary/20" : "bg-muted/40 text-foreground hover:bg-muted"}`}>
                  {p.name} — {formatPrice(p.price_monthly)}
                </button>
              </form>
            ))}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {(school.sub_status === "trial" || school.sub_status === "trial_expired") && (
            <div>
              <p className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5"><Clock className="w-3 h-3" /> Extend trial</p>
              <div className="flex items-center gap-2">
                {[7, 14, 30].map(days => (
                  <form key={days} action={`/api/saas-admin/schools/${id}/extend-trial`} method="POST">
                    <input type="hidden" name="days" value={days} />
                    <button type="submit" className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 transition-colors">
                      +{days} days
                    </button>
                  </form>
                ))}
              </div>
            </div>
          )}
          <div>
            <p className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5"><Power className="w-3 h-3" /> Account status</p>
            {school.status === "active" ? (
              <form action={`/api/saas-admin/schools/${id}/suspend`} method="POST">
                <button type="submit" className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-red-500/10 text-red-600 hover:bg-red-500/20 transition-colors">
                  Suspend school access
                </button>
              </form>
            ) : (
              <form action={`/api/saas-admin/schools/${id}/reactivate`} method="POST">
                <button type="submit" className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 transition-colors">
                  Reactivate school
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Portal accounts (client) */}
      <AccountsManager tenantId={id} />

      {/* Applications for this school */}
      <section className="bg-card rounded-2xl border border-border/40 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border/40">
          <h3 className="text-sm font-semibold">Admission applications ({applications.length})</h3>
        </div>
        <div className="divide-y divide-border/30">
          {applications.map(a => (
            <div key={a.id} className="px-5 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold">{a.student_name} <span className="font-normal text-muted-foreground">· {a.class_applied}</span></p>
                <p className="text-[11px] text-muted-foreground">Guardian: {a.guardian_name} · {a.guardian_phone}</p>
              </div>
              <div className="text-right shrink-0">
                <span className={`text-[10px] font-bold uppercase rounded-full px-2.5 py-1 ${
                  a.status === "new" ? "bg-amber-500/10 text-amber-600" :
                  a.status === "accepted" ? "bg-emerald-500/10 text-emerald-600" :
                  a.status === "rejected" ? "bg-red-500/10 text-red-600" : "bg-muted text-muted-foreground"
                }`}>{a.status}</span>
                <p className="text-[10px] text-muted-foreground mt-1">{a.id}</p>
              </div>
            </div>
          ))}
          {applications.length === 0 && (
            <div className="px-5 py-8 text-center text-xs text-muted-foreground">No applications yet for this school.</div>
          )}
        </div>
      </section>
    </div>
  );
}
