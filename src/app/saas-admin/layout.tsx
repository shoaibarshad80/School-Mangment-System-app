// ═══════════════════════════════════════════════════════════════
// Super Admin Layout — the SaaS owner's control center.
// SEPARATE from the school app: this is where YOU manage every
// school, plan, price, application and portal account.
// Server-side guard: only role=saas_admin gets past this layout.
// ═══════════════════════════════════════════════════════════════

import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { SignOutButton } from "@/components/saas/SignOutButton";
import {
  LayoutDashboard, School, CreditCard, ClipboardList, ScrollText, ExternalLink,
} from "lucide-react";

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/saas-admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/saas-admin/schools", label: "Schools", icon: School },
  { href: "/saas-admin/applications", label: "Applications", icon: ClipboardList },
  { href: "/saas-admin/plans", label: "Plans & Pricing", icon: CreditCard },
  { href: "/saas-admin/audit", label: "Audit Log", icon: ScrollText },
];

export default async function SaasAdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "saas_admin") redirect("/school");

  return (
    <div className="min-h-screen bg-muted/30 flex">
      {/* ─── Sidebar ─── */}
      <aside className="w-60 bg-[oklch(0.17_0.02_250)] text-white flex flex-col shrink-0 fixed inset-y-0 left-0 z-40">
        <div className="px-4 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/10 ring-1 ring-white/20 flex items-center justify-center">
              <span className="text-sm font-bold text-emerald-300">ED</span>
            </div>
            <div>
              <h1 className="font-bold text-sm leading-none">EduDesk Cloud</h1>
              <p className="text-[10px] text-white/50 uppercase tracking-wider mt-1">Super Admin</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto">
          {NAV.map(item => (
            <Link key={item.href} href={item.href}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-medium text-white/60 hover:bg-white/10 hover:text-white transition-colors">
              <item.icon className="w-4 h-4" />
              {item.label}
            </Link>
          ))}
          <div className="pt-3 mt-3 border-t border-white/10">
            <Link href="/" target="_blank"
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-medium text-white/60 hover:bg-white/10 hover:text-white transition-colors">
              <ExternalLink className="w-4 h-4" />
              Public website
            </Link>
          </div>
        </nav>

        <div className="px-4 py-3.5 border-t border-white/10">
          <div className="text-[10px] text-white/40 mb-0.5">Signed in as</div>
          <div className="text-xs font-semibold text-white/90 truncate">{user.name}</div>
          <div className="text-[10px] text-white/40 truncate">{user.email}</div>
          <div className="mt-2.5">
            <SignOutButton />
          </div>
        </div>
      </aside>

      {/* ─── Main ─── */}
      <div className="flex-1 ml-60">
        <main className="p-6 max-w-6xl">{children}</main>
      </div>
    </div>
  );
}
