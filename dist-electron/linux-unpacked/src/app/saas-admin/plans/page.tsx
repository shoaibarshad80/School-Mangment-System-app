// ═══════════════════════════════════════════════════════════════
// Plans & Pricing Editor — YOU control the prices here
// ═══════════════════════════════════════════════════════════════

import { getDb } from "@/lib/sqlite-adapter";
import { formatPrice } from "@/lib/plans";

export const dynamic = "force-dynamic";

export default function PlansPage() {
  let plans: any[] = [];

  try {
    const db = getDb();
    plans = db.prepare(`
      SELECT tier, name, description, price_monthly, trial_days,
             modules, features, max_students, max_users, updated_at
      FROM plans ORDER BY CASE tier WHEN 'trial' THEN 1 WHEN 'pro' THEN 2 WHEN 'enterprise' THEN 3 END
    `).all();
  } catch {}

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Plans & Pricing</h2>
        <p className="text-xs text-muted-foreground">Set your own prices — changes apply to new signups immediately</p>
      </div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {plans.map(p => {
          const modules = JSON.parse(p.modules);
          const features = JSON.parse(p.features);
          return (
            <div key={p.tier} className="bg-card rounded-xl shadow-sm p-5 flex flex-col">
              <div className="mb-3">
                <h3 className="text-base font-bold">{p.name}</h3>
                <p className="text-xs text-muted-foreground mt-0.5">{p.description}</p>
              </div>

              {/* Price — editable */}
              <div className="mb-4">
                <p className="text-[10px] uppercase text-muted-foreground font-medium mb-1">Monthly Price</p>
                <form action={`/api/saas-admin/plans/update`} method="POST" className="flex items-center gap-2">
                  <input type="hidden" name="tier" value={p.tier} />
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
                    <input
                      type="number"
                      name="priceMonthly"
                      defaultValue={p.price_monthly / 100}
                      step="0.01"
                      min="0"
                      className="w-full pl-7 pr-12 py-2 rounded-lg border border-border/60 bg-background text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">/mo</span>
                  </div>
                  <button type="submit" className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors">
                    Save
                  </button>
                </form>
                <p className="text-[10px] text-muted-foreground mt-1">
                  Currently: <strong>{formatPrice(p.price_monthly)}</strong>
                </p>
              </div>

              {/* Limits */}
              <div className="space-y-2 mb-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Trial Days</span>
                  <span className="font-medium">{p.trial_days || "—"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Max Students</span>
                  <span className="font-medium">{p.max_students === 0 ? "Unlimited" : p.max_students}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Max Users</span>
                  <span className="font-medium">{p.max_users}</span>
                </div>
              </div>

              {/* Features */}
              <div className="space-y-1 mb-4 text-xs">
                <p className="text-[10px] uppercase text-muted-foreground font-medium mb-1">Features</p>
                {Object.entries(features).map(([k, v]) => (
                  <div key={k} className="flex items-center gap-2">
                    <span className={v ? "text-emerald-600" : "text-muted-foreground"}>{v ? "✓" : "✗"}</span>
                    <span className={v ? "text-foreground" : "text-muted-foreground line-through"}>
                      {k.replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase())}
                    </span>
                  </div>
                ))}
              </div>

              {/* Modules */}
              <div className="mt-auto">
                <p className="text-[10px] uppercase text-muted-foreground font-medium mb-1">
                  {modules.length} Modules Unlocked
                </p>
                <div className="flex flex-wrap gap-1">
                  {modules.slice(0, 6).map((m: string) => (
                    <span key={m} className="text-[9px] px-1.5 py-0.5 rounded bg-muted/40 text-muted-foreground">{m}</span>
                  ))}
                  {modules.length > 6 && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-muted/40 text-muted-foreground">+{modules.length - 6} more</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* API Reference */}
      <div className="bg-muted/20 rounded-xl p-4">
        <h4 className="text-xs font-semibold mb-2">Change prices via API (no restart needed):</h4>
        <pre className="text-[10px] text-muted-foreground overflow-x-auto"><code>{`# Set Pro to $59/mo
curl -X PATCH http://localhost:3000/api/saas-admin/plans \\
  -H "Content-Type: application/json" \\
  -d '{"tier":"pro","priceMonthly":5900}'

# Set Enterprise to $199/mo + 100 users
curl -X PATCH http://localhost:3000/api/saas-admin/plans \\
  -H "Content-Type: application/json" \\
  -d '{"tier":"enterprise","priceMonthly":19900,"maxUsers":100}'`}</code></pre>
      </div>
    </div>
  );
}
