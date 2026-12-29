// ═══════════════════════════════════════════════════════════════
// /signup — register your school (self-serve SaaS trial)
//
// Creates a tenant + trial subscription + the school's first admin
// account, then routes the new principal to /login.
// ═══════════════════════════════════════════════════════════════

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { GraduationCap, Loader2, CheckCircle2, ArrowRight, Rocket, Check } from "lucide-react";

const PERKS = [
  "Full admin panel — 30+ modules",
  "Teacher, student & parent portals",
  "Online admission form on your own page",
  "Works offline with the desktop app",
  "No credit card required",
];

export default function SignupPage() {
  const [plan, setPlan] = useState<string | null>(null);
  const [form, setForm] = useState({ schoolName: "", adminName: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ school: string; message: string } | null>(null);

  // Optional ?plan= highlight from the pricing cards
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get("plan");
    if (p) setPlan(p);
  }, []);

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.schoolName.trim() || !form.email.trim() || form.password.length < 8) {
      setError("School name, email and a password (8+ characters) are required.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/public/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!data.success) { setError(data.error || "Signup failed"); setBusy(false); return; }
      setDone({ school: data.school, message: data.message });
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  };

  const planLabel = plan === "pro" ? "Pro" : plan === "enterprise" ? "Enterprise" : "Free trial";

  if (done) {
    return (
      <div className="min-h-screen bg-[oklch(0.985_0.002_247)] flex items-center justify-center p-6">
        <div className="w-full max-w-md text-center">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 mx-auto flex items-center justify-center ring-1 ring-emerald-500/20">
            <CheckCircle2 className="w-9 h-9 text-emerald-500" />
          </div>
          <h1 className="mt-5 text-2xl font-bold tracking-tight">{done.school} is ready</h1>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{done.message}</p>
          <Link
            href={`/login?email=${encodeURIComponent(form.email)}`}
            className="mt-7 h-12 px-6 inline-flex items-center gap-2 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition shadow-lg shadow-primary/25"
          >
            Sign in to your school <ArrowRight className="w-4 h-4" />
          </Link>
          <p className="mt-3 text-xs text-muted-foreground">Your password works as-is — no email verification needed for the trial.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[oklch(0.985_0.002_247)]">
      <header className="border-b border-border/40 bg-background/80 backdrop-blur-lg sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-5 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center">
              <GraduationCap className="w-4.5 h-4.5 text-white" />
            </div>
            <span className="font-bold text-sm">EduDesk</span>
          </Link>
          <span className="text-xs text-muted-foreground">Already have an account? <Link href="/login" className="text-primary font-medium hover:underline">Sign in</Link></span>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-5 py-12 grid lg:grid-cols-[1fr_380px] gap-10 items-start">
        {/* Form */}
        <div>
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center">
              <Rocket className="w-5.5 h-5.5 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Register your school</h1>
              <p className="text-sm text-muted-foreground">
                Plan selected: <b className="text-foreground">{planLabel}</b> — you can change it anytime.
              </p>
            </div>
          </div>

          <form onSubmit={submit} className="mt-8 space-y-4 max-w-lg">
            <div>
              <label className="text-xs font-medium text-muted-foreground">School name *</label>
              <input value={form.schoolName} onChange={e => set("schoolName", e.target.value)} placeholder="e.g. Al-Noor Public School" className="mt-1.5 w-full h-11 rounded-xl border border-border bg-card px-3.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Your name (principal / owner)</label>
              <input value={form.adminName} onChange={e => set("adminName", e.target.value)} placeholder="e.g. Ahmed Raza" className="mt-1.5 w-full h-11 rounded-xl border border-border bg-card px-3.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Admin email *</label>
              <input type="email" value={form.email} onChange={e => set("email", e.target.value)} placeholder="principal@yourschool.com" className="mt-1.5 w-full h-11 rounded-xl border border-border bg-card px-3.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Password * <span className="text-[10px]">(minimum 8 characters)</span></label>
              <input type="password" value={form.password} onChange={e => set("password", e.target.value)} placeholder="Create a strong password" className="mt-1.5 w-full h-11 rounded-xl border border-border bg-card px-3.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40" />
            </div>

            {error && <div className="text-xs font-medium text-red-600 bg-red-500/10 rounded-xl px-4 py-3">{error}</div>}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition flex items-center justify-center gap-2 disabled:opacity-60 shadow-lg shadow-primary/25"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Rocket className="w-4 h-4" />}
              Create my school — start free
            </button>
            <p className="text-[11px] text-muted-foreground text-center">Your school goes live instantly. Add classes, students and teachers right after signing in.</p>
          </form>
        </div>

        {/* Perks panel */}
        <aside className="rounded-2xl border border-border/50 bg-card p-6 lg:sticky lg:top-24">
          <h2 className="text-sm font-semibold">What you get today</h2>
          <ul className="mt-4 space-y-3">
            {PERKS.map(p => (
              <li key={p} className="flex items-start gap-2.5 text-[13px] text-muted-foreground">
                <Check className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                {p}
              </li>
            ))}
          </ul>
          <div className="mt-6 rounded-xl bg-muted/40 border border-border/40 p-4">
            <p className="text-xs font-semibold text-foreground">Need a hand?</p>
            <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
              Import your existing student lists from Excel in the Students module after you sign in.
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
}
