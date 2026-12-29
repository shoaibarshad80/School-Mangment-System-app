"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Check, X, Eye } from "lucide-react";

// Accept / Reject buttons for an admission application (super admin).
// Accept enrolls the student into the school's admin panel instantly.

export function ApplicationDecideButtons({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  const decide = async (decision: "accepted" | "rejected" | "reviewed") => {
    setBusy(decision);
    try {
      await fetch("/api/saas-admin/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, decision }),
      });
      router.refresh();
    } finally {
      setBusy(null);
    }
  };

  if (status === "accepted" || status === "rejected") return null;

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      {status === "new" && (
        <button onClick={() => decide("reviewed")} disabled={busy !== null} title="Mark reviewed"
          className="h-8 w-8 rounded-lg bg-muted/60 text-muted-foreground hover:bg-muted transition flex items-center justify-center disabled:opacity-50">
          {busy === "reviewed" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
        </button>
      )}
      <button onClick={() => decide("accepted")} disabled={busy !== null} title="Accept & enroll"
        className="h-8 px-3 rounded-lg bg-emerald-500/10 text-emerald-600 text-[11px] font-bold hover:bg-emerald-500/20 transition flex items-center gap-1.5 disabled:opacity-50">
        {busy === "accepted" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Accept
      </button>
      <button onClick={() => decide("rejected")} disabled={busy !== null} title="Reject"
        className="h-8 px-3 rounded-lg bg-red-500/10 text-red-600 text-[11px] font-bold hover:bg-red-500/20 transition flex items-center gap-1.5 disabled:opacity-50">
        {busy === "rejected" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />} Reject
      </button>
    </div>
  );
}
