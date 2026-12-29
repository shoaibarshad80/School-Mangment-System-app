// ═══════════════════════════════════════════════════════════════
// Super Admin Dashboard — real platform numbers at a glance
// ═══════════════════════════════════════════════════════════════

import Link from "next/link";
import { getDb } from "@/lib/sqlite-adapter";
import { formatPrice } from "@/lib/plans";
import { loadTenantCollection } from "@/lib/tenant";
import {
  School, Users, Wallet, ClipboardList, ShieldCheck, ArrowRight, TrendingUp, Clock,
} from "lucide-react";

export const dynamic = "force-dynamic";

function StatCard({ icon: Icon, label, value, sub, tone }: { icon: any; label: string; value: string; sub?: string; tone: string }) {
  return (
    <div className="bg-card rounded-2xl border border-border/40 p-5">
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${tone}`}>
        <Icon className="w-4.5 h-4.5" />
      </div>
      <p className="mt-3.5 text-2xl font-bold tracking-tight">{value}</p>
      <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
      {sub && <p className="text-[10px] text-muted-foreground/70 mt-1">{sub}</p>}
    </div>
  );
}

export default function SaasDashboard() {
  let stats = { schools: 0, active: 0, suspended: 0, trials: 0, expired: 0, mrr: 0, students: 0, apps: 0, newApps: 0, accounts: 0 };
  let recentApplications: any[] = [];
  let recentSchools: any[] = [];

  try {
    const db = getDb();
    const tenants = db.prepare(`SELECT id, name, slug, status, created_at FROM tenants WHERE status != 'deleted' ORDER BY created_at DESC`).all() as any[];
    stats.schools = tenants.length;
    stats.active = tenants.filter(t => t.status === "active").length;
    stats.suspended = tenants.filter(t => t.status === "suspended").length;

    const subRow = db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM subscriptions WHERE status = 'trial') AS trials,
        (SELECT COUNT(*) FROM subscriptions WHERE status = 'trial_expired') AS expired,
        (SELECT COALESCE(SUM(p.price_monthly),0) FROM subscriptions s JOIN plans p ON p.tier = s.plan_tier
           JOIN tenants t ON t.id = s.tenant_id WHERE s.status = 'active' AND t.status = 'active') AS mrr
    `).get() as any;
    stats.trials = subRow?.trials || 0;
    stats.expired = subRow?.expired || 0;
    stats.mrr = subRow?.mrr || 0;

    const appRow = db.prepare(`
      SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'new' THEN 1 ELSE 0 END) AS fresh
      FROM admission_applications`).get() as any;
    stats.apps = appRow?.total || 0;
    stats.newApps = appRow?.fresh || 0;

    stats.accounts = (db.prepare(`SELECT COUNT(*) c FROM users WHERE role IN ('teacher','student','parent')`).get() as any)?.c || 0;

    // Students across all tenants (portal + admin data lives in app_state)
    for (const t of tenants) {
      const list = loadTenantCollection<any[]>(t.id, "students", []);
      stats.students += Array.isArray(list) ? list.filter(s => s?.status !== "Left").length : 0;
    }

    recentApplications = db.prepare(`
      SELECT a.id, a.student_name, a.class_applied, a.status, a.created_at, t.name AS school_name
      FROM admission_applications a JOIN tenants t ON t.id = a.tenant_id
      ORDER BY a.created_at DESC LIMIT 6
    `).all();

    recentSchools = tenants.slice(0, 5);
  } catch {}

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Platform overview</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Everything happening across your schools, live.</p>
        </div>
        <Link href="/saas-admin/schools" className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1">
          Manage schools <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Wallet} label="Monthly recurring revenue" value={formatPrice(stats.mrr)} sub={`${stats.active} paying schools`} tone="bg-emerald-500/10 text-emerald-600" />
        <StatCard icon={School} label="Schools on platform" value={String(stats.schools)} sub={`${stats.trials} on trial · ${stats.suspended} suspended`} tone="bg-primary/10 text-primary" />
        <StatCard icon={Users} label="Students managed" value={stats.students.toLocaleString()} sub={`${stats.accounts} portal accounts`} tone="bg-sky-500/10 text-sky-600" />
        <StatCard icon={ClipboardList} label="Admission applications" value={String(stats.apps)} sub={`${stats.newApps} awaiting review`} tone="bg-amber-500/10 text-amber-600" />
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Recent applications */}
        <section className="bg-card rounded-2xl border border-border/40 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border/40 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Latest admission applications</h3>
            <Link href="/saas-admin/applications" className="text-[11px] text-primary hover:underline font-medium">View all</Link>
          </div>
          <div className="divide-y divide-border/30">
            {recentApplications.map(a => (
              <div key={a.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold truncate">{a.student_name} <span className="font-normal text-muted-foreground">· {a.class_applied}</span></p>
                  <p className="text-[11px] text-muted-foreground truncate">{a.school_name} · {new Date(a.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
                </div>
                <span className={`text-[10px] font-bold uppercase rounded-full px-2.5 py-1 shrink-0 ${
                  a.status === "new" ? "bg-amber-500/10 text-amber-600" :
                  a.status === "accepted" ? "bg-emerald-500/10 text-emerald-600" :
                  a.status === "rejected" ? "bg-red-500/10 text-red-600" : "bg-muted text-muted-foreground"
                }`}>{a.status}</span>
              </div>
            ))}
            {recentApplications.length === 0 && (
              <div className="px-5 py-8 text-center text-xs text-muted-foreground">No applications yet — share your /apply link to start collecting admissions.</div>
            )}
          </div>
        </section>

        {/* Newest schools */}
        <section className="bg-card rounded-2xl border border-border/40 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border/40 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Recently joined schools</h3>
            <Link href="/saas-admin/schools" className="text-[11px] text-primary hover:underline font-medium">All schools</Link>
          </div>
          <div className="divide-y divide-border/30">
            {recentSchools.map(s => (
              <Link key={s.id} href={`/saas-admin/schools/${s.id}`} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-muted/30 transition-colors">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold truncate">{s.name}</p>
                  <p className="text-[11px] text-muted-foreground">{s.slug} · joined {new Date(s.created_at).toLocaleDateString("en-GB")}</p>
                </div>
                <span className={`text-[10px] font-bold uppercase rounded-full px-2.5 py-1 shrink-0 ${s.status === "active" ? "bg-emerald-500/10 text-emerald-600" : "bg-red-500/10 text-red-600"}`}>{s.status}</span>
              </Link>
            ))}
            {recentSchools.length === 0 && (
              <div className="px-5 py-8 text-center text-xs text-muted-foreground">No schools yet.</div>
            )}
          </div>
        </section>
      </div>

      {/* Quick actions */}
      <section className="grid sm:grid-cols-3 gap-4">
        {[
          { href: "/saas-admin/applications", icon: ClipboardList, title: "Review applications", desc: `${stats.newApps} new` , tone: "text-amber-600 bg-amber-500/10" },
          { href: "/saas-admin/plans", icon: TrendingUp, title: "Adjust pricing", desc: "live on the website", tone: "text-emerald-600 bg-emerald-500/10" },
          { href: "/saas-admin/schools", icon: ShieldCheck, title: "Onboard a school", desc: "or manage accounts", tone: "text-primary bg-primary/10" },
        ].map(q => (
          <Link key={q.href} href={q.href} className="bg-card rounded-2xl border border-border/40 p-4 flex items-center gap-3.5 hover:border-primary/30 hover:shadow-md transition-all group">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${q.tone}`}>
              <q.icon className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold group-hover:text-primary transition-colors">{q.title}</p>
              <p className="text-[11px] text-muted-foreground">{q.desc}</p>
            </div>
            <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
          </Link>
        ))}
      </section>
    </div>
  );
}
