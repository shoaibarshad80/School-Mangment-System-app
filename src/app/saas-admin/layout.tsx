// ═══════════════════════════════════════════════════════════════
// SaaS Admin Layout — wraps all /saas-admin/* pages
// This is YOUR control center, separate from the school app.
// ═══════════════════════════════════════════════════════════════

import { getDb } from "@/lib/sqlite-adapter";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default function SaasAdminLayout({ children }: { children: React.ReactNode }) {
  let stats = { tenants: 0, active: 0, trials: 0, mrr: 0 };
  try {
    const db = getDb();
    const tenants = db.prepare("SELECT COUNT(*) as c FROM tenants WHERE status != 'deleted'").get() as any;
    const active = db.prepare("SELECT COUNT(*) as c FROM tenants WHERE status = 'active'").get() as any;
    const trials = db.prepare("SELECT COUNT(*) as c FROM subscriptions WHERE status = 'trial'").get() as any;
    const mrr = db.prepare(`
      SELECT COALESCE(SUM(p.price_monthly), 0) as mrr
      FROM subscriptions s
      JOIN plans p ON s.plan_tier = p.tier
      WHERE s.status IN ('active') AND s.tenant_id IN (
        SELECT id FROM tenants WHERE status = 'active'
      )
    `).get() as any;
    stats = {
      tenants: tenants?.c || 0,
      active: active?.c || 0,
      trials: trials?.c || 0,
      mrr: mrr?.mrr || 0,
    };
  } catch {}

  return (
    <div className="min-h-screen bg-muted/30 flex">
      {/* Sidebar */}
      <aside className="w-56 bg-[oklch(0.18_0.02_200)] text-white flex flex-col shrink-0">
        <div className="px-4 py-4 border-b border-white/10">
          <h1 className="font-bold text-sm">EduDesk SaaS</h1>
          <p className="text-[10px] text-white/50 uppercase tracking-wider mt-0.5">Owner Panel</p>
        </div>
        <nav className="flex-1 px-2 py-3 space-y-1">
          <Link href="/saas-admin" className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-white/70 hover:bg-white/10 hover:text-white transition-colors">
            📊 Dashboard
          </Link>
          <Link href="/saas-admin/schools" className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-white/70 hover:bg-white/10 hover:text-white transition-colors">
            🏫 Schools
          </Link>
          <Link href="/saas-admin/plans" className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-white/70 hover:bg-white/10 hover:text-white transition-colors">
            💳 Plans & Pricing
          </Link>
          <Link href="/saas-admin/audit" className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-white/70 hover:bg-white/10 hover:text-white transition-colors">
            📋 Audit Log
          </Link>
        </nav>
        <div className="px-4 py-3 border-t border-white/10">
          <div className="text-[10px] text-white/40 mb-1">Logged in as</div>
          <div className="text-xs font-medium text-white/80">admin@edudesk.com</div>
          <Link href="/" className="text-[10px] text-primary hover:underline mt-2 inline-block">← Back to app</Link>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 overflow-y-auto">
        {/* Top bar */}
        <header className="bg-card border-b border-border/40 px-6 py-3 flex items-center justify-between sticky top-0 z-10">
          <div>
            <h2 className="text-sm font-semibold">SaaS Owner Dashboard</h2>
            <p className="text-[11px] text-muted-foreground">Manage all schools, plans, and billing</p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <div className="text-right">
              <p className="text-[10px] text-muted-foreground uppercase">MRR</p>
              <p className="font-bold text-emerald-600">${(stats.mrr / 100).toFixed(0)}/mo</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-muted-foreground uppercase">Schools</p>
              <p className="font-bold">{stats.tenants}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-muted-foreground uppercase">On Trial</p>
              <p className="font-bold text-yellow-600">{stats.trials}</p>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="p-6">{children}</main>
      </div>
    </div>
  );
}
