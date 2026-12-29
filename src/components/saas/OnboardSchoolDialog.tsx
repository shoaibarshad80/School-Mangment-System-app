"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Loader2, School, Rocket } from "lucide-react";

export function OnboardSchoolDialog({ trigger }: { trigger?: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", adminName: "", adminEmail: "", password: "" });

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  const submit = async () => {
    setError(null);
    if (!form.name.trim() || !form.adminEmail.trim() || form.password.length < 8) {
      setError("School name, admin email and a password (8+ chars) are required.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/saas-admin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!data.success) { setError(data.error || "Failed"); setBusy(false); return; }
      setOk(data.message);
      setForm({ name: "", adminName: "", adminEmail: "", password: "" });
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) { setOk(null); setError(null); } }}>
      <DialogTrigger asChild>
        {trigger || (
          <button className="h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition inline-flex items-center gap-1.5 shadow-md shadow-primary/20">
            <School className="w-3.5 h-3.5" /> Onboard school
          </button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base"><Rocket className="w-4 h-4 text-primary" /> Onboard a new school</DialogTitle>
        </DialogHeader>
        {ok ? (
          <div className="py-2">
            <div className="rounded-xl bg-emerald-500/10 text-emerald-700 text-xs font-medium px-4 py-3">{ok}</div>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setOpen(false)} className="h-9 px-4 rounded-xl border border-border text-xs font-semibold hover:bg-muted/40">Close</button>
            </div>
          </div>
        ) : (
          <div className="space-y-3.5 py-1">
            <div>
              <label className="text-xs font-medium text-muted-foreground">School name *</label>
              <input value={form.name} onChange={e => set("name", e.target.value)} placeholder="Al-Huda Model School" className="mt-1 w-full h-10 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/25" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Principal / admin name</label>
              <input value={form.adminName} onChange={e => set("adminName", e.target.value)} placeholder="Ahmed Raza" className="mt-1 w-full h-10 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/25" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Admin email *</label>
              <input type="email" value={form.adminEmail} onChange={e => set("adminEmail", e.target.value)} placeholder="principal@school.com" className="mt-1 w-full h-10 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/25" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Password * <span className="text-[10px]">(share with the school)</span></label>
              <input type="text" value={form.password} onChange={e => set("password", e.target.value)} placeholder="minimum 8 characters" className="mt-1 w-full h-10 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/25" />
            </div>
            {error && <div className="text-xs font-medium text-red-600 bg-red-500/10 rounded-lg px-3 py-2">{error}</div>}
            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setOpen(false)} className="h-9 px-4 rounded-xl border border-border text-xs font-semibold hover:bg-muted/40">Cancel</button>
              <button onClick={submit} disabled={busy} className="h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-60 inline-flex items-center gap-1.5">
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <School className="w-3.5 h-3.5" />} Create school
              </button>
            </div>
            <p className="text-[10px] text-muted-foreground">The school starts on a free trial — move it to a paid plan from its detail page.</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
