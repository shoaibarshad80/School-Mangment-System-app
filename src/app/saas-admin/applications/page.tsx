// ═══════════════════════════════════════════════════════════════
// Applications — every online admission across all schools.
// Accept = enroll student into that school's admin panel instantly.
// ═══════════════════════════════════════════════════════════════

import { getDb } from "@/lib/sqlite-adapter";
import { ApplicationDecideButtons } from "@/components/saas/ApplicationDecideButtons";
import { ClipboardList } from "lucide-react";

export const dynamic = "force-dynamic";

const STATUS_STYLES: Record<string, string> = {
  new: "bg-amber-500/10 text-amber-600",
  reviewed: "bg-sky-500/10 text-sky-600",
  accepted: "bg-emerald-500/10 text-emerald-600",
  rejected: "bg-red-500/10 text-red-600",
};

export default function ApplicationsPage() {
  let applications: any[] = [];
  try {
    applications = getDb().prepare(`
      SELECT a.*, t.name AS school_name
      FROM admission_applications a JOIN tenants t ON t.id = a.tenant_id
      ORDER BY CASE a.status WHEN 'new' THEN 0 WHEN 'reviewed' THEN 1 ELSE 2 END, a.created_at DESC
      LIMIT 300
    `).all() as any[];
  } catch {}

  const counts = { new: 0, reviewed: 0, accepted: 0, rejected: 0 } as Record<string, number>;
  applications.forEach(a => { counts[a.status] = (counts[a.status] || 0) + 1; });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Admission applications</h2>
          <p className="text-xs text-muted-foreground mt-0.5">From every school's public admission form · accepting a student enrolls them instantly</p>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase">
          {(["new", "reviewed", "accepted", "rejected"] as const).map(s => (
            <span key={s} className={`rounded-full px-2.5 py-1 ${STATUS_STYLES[s]}`}>{counts[s] || 0} {s}</span>
          ))}
        </div>
      </div>

      <div className="bg-card rounded-2xl border border-border/40 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/40 text-[10px] uppercase text-muted-foreground">
                <th className="text-left px-5 py-2.5 font-medium">Student</th>
                <th className="text-left px-3 py-2.5 font-medium">School</th>
                <th className="text-left px-3 py-2.5 font-medium">Guardian</th>
                <th className="text-left px-3 py-2.5 font-medium">Applied</th>
                <th className="text-left px-3 py-2.5 font-medium">Status</th>
                <th className="text-right px-5 py-2.5 font-medium">Decision</th>
              </tr>
            </thead>
            <tbody>
              {applications.map(a => (
                <tr key={a.id} className="border-b border-border/20 hover:bg-muted/30 transition-colors">
                  <td className="px-5 py-3">
                    <p className="text-[13px] font-semibold">{a.student_name}</p>
                    <p className="text-[10px] text-muted-foreground">{a.class_applied}{a.gender ? ` · ${a.gender}` : ""}</p>
                  </td>
                  <td className="px-3 py-3 text-xs">{a.school_name}</td>
                  <td className="px-3 py-3">
                    <p className="text-xs font-medium">{a.guardian_name}</p>
                    <p className="text-[10px] text-muted-foreground">{a.guardian_phone}</p>
                  </td>
                  <td className="px-3 py-3 text-[11px] text-muted-foreground">
                    {new Date(a.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </td>
                  <td className="px-3 py-3">
                    <span className={`inline-block text-[10px] font-bold uppercase rounded-full px-2.5 py-1 ${STATUS_STYLES[a.status] || "bg-muted"}`}>{a.status}</span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <ApplicationDecideButtons id={a.id} status={a.status} />
                  </td>
                </tr>
              ))}
              {applications.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center py-14">
                    <ClipboardList className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
                    <p className="text-xs text-muted-foreground">No applications yet — every submission from a school's /apply page lands here.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
