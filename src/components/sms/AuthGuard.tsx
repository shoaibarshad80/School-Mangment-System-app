// ═══════════════════════════════════════════════════════════════
// AuthGuard — client-side session gate for the school app (/school).
//
// Why client-side? The same pages serve the Tauri desktop app, which
// has NO web session (it runs offline against the embedded Rust
// backend). Tauri is detected in the browser and trusted as a local,
// single-user install — no redirect. The web deployment, however,
// requires a real logged-in session with an admin/accountant role.
//
// Roles allowed here: admin, accountant.
//   saas_admin            → /saas-admin (separate owner panel)
//   teacher/student/parent → /portal
//   not logged in         → /login
// ═══════════════════════════════════════════════════════════════

"use client";

import { useEffect, useState } from "react";
import { isTauri, apiFetch } from "@/lib/api-client";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<"checking" | "ok" | "skip">("checking");

  useEffect(() => {
    // Offline desktop build — no web session exists; trust local data.
    if (isTauri()) { setStatus("skip"); return; }

    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch("/api/auth/me");
        const data = await res.json();
        if (cancelled) return;
        const user = data?.user;
        if (!user) { window.location.href = "/login"; return; }
        if (user.role === "saas_admin") { window.location.href = "/saas-admin"; return; }
        if (["teacher", "student", "parent"].includes(user.role)) { window.location.href = "/portal"; return; }
        setStatus("ok");
      } catch {
        if (!cancelled) window.location.href = "/login";
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (status === "ok" || status === "skip") return <>{children}</>;

  // Full-screen brand splash while the session is being verified
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-primary/60 animate-pulse" />
        <p className="text-xs text-muted-foreground">Checking your session…</p>
      </div>
    </div>
  );
}
