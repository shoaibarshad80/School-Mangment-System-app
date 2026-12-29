// ═══════════════════════════════════════════════════════════════
// Audit Log — every owner action on tenants (suspend, plan change,
// onboarding, account creation, application decisions)
// ═══════════════════════════════════════════════════════════════

import { getDb } from "@/lib/sqlite-adapter";
import { ScrollText } from "lucide-react";

export const dynamic = "force-dynamic";

const ACTION_LABELS: Record<string, string> = {
  tenant_suspended: "School suspended",
  tenant_reactivated: "School reactivated",
  tenant_onboarded: "School onboarded",
  account_created: "Portal account created",
  application_accepted: "Application accepted",
  application_rejected: "Application rejected",
  application_reviewed: "Application marked reviewed",
  plan_changed: "Plan changed",
};

const ACTION_STYLES: Record<string, string> = {
  tenant_suspended: "bg-red-500/10 text-red-600",
  tenant_reactivated: "bg-emerald-500/10 text-emerald-600",
  tenant_onboarded: "bg-primary/10 text-primary",
  account_created: "bg-sky-500/10 text-sky-600",
  application_accepted: "bg-emerald-500/10 text-emerald-600",
  application_rejected: "bg-red-500/10 text-red-600",
  application_reviewed: "bg-amber-500/10 text-amber-600",
  plan_changed: "bg-violet-500/10 text-violet-600",
};

export default function AuditPage() {
  let entries: any[] = [];
  try {
    entries = getDb().prepare(`
      SELECT l.*, t.name AS school_name
      FROM saas_audit_log l
      LEFT JOIN tenants t ON t.id = l.tenant_id
      ORDER BY l.created_at DESC LIMIT 300
    `).all() as any[];
  } catch {}

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold tracking-tight">Audit log</h2>
        <p className="text-xs text-muted-foreground mt-0.5">Every owner action, newest first</p>
      </div>

      <div className="bg-card rounded-2xl border border-border/40 overflow-hidden">
        <div className="divide-y divide-border/30">
          {entries.map(e => {
            let detail = "";
            try {
              const d = JSON.parse(e.details || "{}");
              detail = d.student ? `${d.student}` : d.email ? d.email : d.name ? d.name : "";
            } catch {}
            return (
              <div key={e.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold">{ACTION_LABELS[e.action] || e.action}</p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {e.school_name || "—"}{detail ? ` · ${detail}` : ""} · {new Date(e.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
                <span className={`text-[10px] font-bold uppercase rounded-full px-2.5 py-1 shrink-0 ${ACTION_STYLES[e.action] || "bg-muted text-muted-foreground"}`}>
                  {e.action.replace(/_/g, " ")}
                </span>
              </div>
            );
          })}
          {entries.length === 0 && (
            <div className="py-14 text-center">
              <ScrollText className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
              <p className="text-xs text-muted-foreground">No actions logged yet.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
