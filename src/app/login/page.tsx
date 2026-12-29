// ═══════════════════════════════════════════════════════════════
// /login — unified sign-in for every role
//   • SaaS owner (super admin)     → /saas-admin
//   • School admin / accountant    → /school
//   • Teacher / Student / Parent   → /portal
// Includes one-tap demo accounts so the whole product can be tried
// without setup. On the Tauri desktop build, login is skipped — the
// desktop app runs offline against the embedded Rust backend.
// ═══════════════════════════════════════════════════════════════

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isTauri, apiFetch } from "@/lib/api-client";
import { GraduationCap, Eye, EyeOff, Loader2, ShieldCheck, School, Users, ArrowRight, Globe } from "lucide-react";

const DEMO_ACCOUNTS = [
  { label: "SaaS Owner", email: "admin@edudesk.com", password: "edudesk123", icon: ShieldCheck, tone: "text-violet-600 bg-violet-500/10" },
  { label: "School Admin", email: "principal@demo.edu", password: "demo123", icon: School, tone: "text-primary bg-primary/10" },
  { label: "Teacher", email: "teacher@demo.edu", password: "teacher123", icon: Users, tone: "text-emerald-600 bg-emerald-500/10" },
  { label: "Student", email: "student@demo.edu", password: "student123", icon: GraduationCap, tone: "text-sky-600 bg-sky-500/10" },
  { label: "Parent", email: "parent@demo.edu", password: "parent123", icon: Users, tone: "text-amber-600 bg-amber-500/10" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Desktop build → no web login needed; go straight to the local app.
  useEffect(() => {
    if (isTauri()) window.location.href = "/school";
    // Prefill email after signup hand-off (/login?email=…)
    const pre = new URLSearchParams(window.location.search).get("email");
    if (pre) setEmail(pre);
  }, []);

  const submit = async (e?: React.FormEvent, creds?: { email: string; password: string }) => {
    e?.preventDefault();
    const useEmail = creds?.email ?? email;
    const usePassword = creds?.password ?? password;
    if (!useEmail || !usePassword) { setError("Enter your email and password"); return; }
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: useEmail, password: usePassword }),
      });
      const data = await res.json();
      if (!data.success) { setError(data.error || "Login failed"); setBusy(false); return; }
      router.push(data.redirectTo || "/school");
    } catch {
      setError("Network error — please try again");
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[oklch(0.985_0.002_247)] flex">
      {/* ─── Brand panel ─── */}
      <div className="hidden lg:flex flex-col justify-between w-[44%] max-w-[560px] p-10 bg-gradient-to-br from-[oklch(0.24_0.05_250)] via-[oklch(0.28_0.06_240)] to-[oklch(0.2_0.04_260)] text-white relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-primary/20 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 w-80 h-80 rounded-full bg-emerald-400/10 blur-3xl" />

        <div className="relative">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/10 backdrop-blur flex items-center justify-center ring-1 ring-white/20">
              <GraduationCap className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <p className="font-bold text-lg leading-none">EduDesk</p>
              <p className="text-[11px] text-white/50 mt-1">School Management SaaS</p>
            </div>
          </div>
        </div>

        <div className="relative space-y-8">
          <h1 className="text-4xl font-bold leading-tight">
            One platform for your <span className="text-emerald-300">entire school</span> — online &amp; offline.
          </h1>
          <div className="space-y-4 text-sm text-white/70">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0 mt-0.5">🏫</div>
              <div><b className="text-white">Admin panel</b> — students, fees, exams, 30+ modules, premium &amp; clean.</div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0 mt-0.5">👩‍🏫</div>
              <div><b className="text-white">Teacher, Student &amp; Parent portals</b> — everyone stays in the loop.</div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0 mt-0.5">📝</div>
              <div><b className="text-white">Online admissions</b> — families apply on your website, applications land in your dashboard.</div>
            </div>
          </div>
        </div>

        <p className="relative text-[11px] text-white/40">Works offline on desktop · Multi-school SaaS · © {new Date().getFullYear()} EduDesk</p>
      </div>

      {/* ─── Form panel ─── */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-2 mb-8">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center">
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <p className="font-bold text-lg">EduDesk</p>
          </div>

          <h2 className="text-2xl font-bold tracking-tight">Welcome back</h2>
          <p className="text-sm text-muted-foreground mt-1.5">Sign in to your school workspace or portal.</p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Email</label>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@school.edu"
                className="mt-1.5 w-full h-11 rounded-xl border border-border bg-card px-3.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 transition"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Password</label>
              <div className="relative mt-1.5">
                <input
                  type={showPw ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 rounded-xl border border-border bg-card px-3.5 pr-11 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 transition"
                />
                <button type="button" onClick={() => setShowPw(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Toggle password visibility">
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="text-xs font-medium text-red-600 bg-red-500/10 rounded-lg px-3 py-2">{error}</div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition flex items-center justify-center gap-2 disabled:opacity-60 shadow-lg shadow-primary/20"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
              Sign in
            </button>
          </form>

          {/* Demo accounts */}
          <div className="mt-8">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Try a demo account — one tap</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {DEMO_ACCOUNTS.map((d) => (
                <button
                  key={d.label}
                  onClick={() => { setEmail(d.email); setPassword(d.password); submit(undefined, { email: d.email, password: d.password }); }}
                  disabled={busy}
                  className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-full text-xs font-medium ${d.tone} hover:brightness-95 transition disabled:opacity-60`}
                >
                  <d.icon className="w-3.5 h-3.5" />
                  {d.label}
                </button>
              ))}
            </div>
            <a
              href="/site/demo-school"
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary transition"
            >
              <Globe className="w-3.5 h-3.5" />
              See the demo school&apos;s public website →
            </a>
          </div>

          <div className="mt-8 pt-6 border-t border-border/60 flex items-center justify-between text-xs">
            <Link href="/apply" className="text-primary hover:underline font-medium">Apply for admission →</Link>
            <span className="text-muted-foreground">
              New school? <Link href="/signup" className="text-primary hover:underline font-medium">Start free trial</Link>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
