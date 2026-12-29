"use client";

import { useRouter } from "next/navigation";
import { LogOut, Loader2 } from "lucide-react";
import { useState } from "react";

export function SignOutButton({ className }: { className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      onClick={async () => {
        setBusy(true);
        try { await fetch("/api/auth/logout", { method: "POST" }); } catch {}
        router.push("/login");
      }}
      className={className || "flex items-center gap-1.5 text-[10px] text-white/40 hover:text-white/80 transition-colors"}
      disabled={busy}
    >
      {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <LogOut className="w-3 h-3" />} Sign out
    </button>
  );
}
