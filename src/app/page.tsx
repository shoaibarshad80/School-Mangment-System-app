// ═══════════════════════════════════════════════════════════════
// / — EduDesk public marketing website
//
// Server component. Reads live plan pricing straight from the plans
// SQLite table (the same source the Super Admin panel edits), so the
// website pricing is always in sync with billing.
//
// Sections: nav · hero · stats · features · portals · admissions ·
// pricing · schools (tenants) · CTA · footer
// ═══════════════════════════════════════════════════════════════

import Link from "next/link";
import { getDb } from "@/lib/sqlite-adapter";
import { formatPrice } from "@/lib/plans";
import { listActiveTenants } from "@/lib/tenant";
import {
  GraduationCap, School, Users, ClipboardList, Wifi, WifiOff, ShieldCheck,
  Check, ArrowRight, MonitorSmartphone, FileText, Wallet, BellRing,
} from "lucide-react";

export const dynamic = "force-dynamic";

// ─── Live plans (DB, fallback to empty on fresh/broken DB) ───
function getLivePlans() {
  try {
    const db = getDb();
    const rows = db.prepare(
      `SELECT tier, name, description, price_monthly, max_students, max_users
       FROM plans WHERE tier IN ('trial','pro','enterprise')
       ORDER BY CASE tier WHEN 'trial' THEN 1 WHEN 'pro' THEN 2 ELSE 3 END`
    ).all() as any[];
    return rows.map(r => ({
      tier: r.tier,
      name: r.name,
      description: r.description,
      price: formatPrice(r.price_monthly),
      priceMonthly: r.price_monthly,
      maxStudents: r.max_students,
      maxUsers: r.max_users,
    }));
  } catch {
    return [];
  }
}

const FEATURES = [
  { icon: School, title: "Complete Admin Panel", body: "Students, fees, attendance, exams, payroll, library, transport — 30+ modules in one clean, premium workspace." },
  { icon: Users, title: "Teacher, Student & Parent Portals", body: "Everyone gets a tailored view: attendance, results, homework, fees and notices — no more WhatsApp chaos." },
  { icon: ClipboardList, title: "Online Admissions", body: "Publish your admission form on your website. Applications flow straight into your dashboard for review." },
  { icon: Wallet, title: "Fees & Defaulters", body: "Collect fees with printable receipts, track class-wise dues, and see defaulters the moment they appear." },
  { icon: WifiOff, title: "Works Offline", body: "The desktop app keeps working with zero internet — data is stored locally in SQLite and syncs when you reconnect." },
  { icon: ShieldCheck, title: "Role-Based Security", body: "Super admin, school admin, accountant, teacher, student and parent — each signs in to exactly what they need." },
];

const PORTALS = [
  { icon: GraduationCap, title: "Student Portal", points: ["My attendance & results", "Homework and exam schedule", "Fee status and receipts", "School notices"] },
  { icon: Users, title: "Parent Portal", points: ["Child overview at a glance", "Attendance & grades", "Outstanding fees", "Direct notices from school"] },
  { icon: FileText, title: "Teacher Portal", points: ["Mark daily attendance", "Enter exam marks", "Post assignments", "Class student lists"] },
];

export default function LandingPage() {
  const plans = getLivePlans();
  const schools = listActiveTenants();

  return (
    <div className="min-h-screen bg-background">
      {/* ─── Nav ─── */}
      <header className="sticky top-0 z-40 border-b border-border/40 bg-background/80 backdrop-blur-lg">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center shadow-md shadow-primary/20">
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <div className="leading-none">
              <span className="font-bold text-[17px]">EduDesk</span>
              <p className="text-[10px] text-muted-foreground mt-0.5">School Management SaaS</p>
            </div>
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-sm text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition-colors">Features</a>
            <a href="#portals" className="hover:text-foreground transition-colors">Portals</a>
            <a href="#admissions" className="hover:text-foreground transition-colors">Admissions</a>
            <a href="#pricing" className="hover:text-foreground transition-colors">Pricing</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link href="/login" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors px-2 py-1.5">Sign in</Link>
            <Link href="/signup" className="text-sm font-semibold bg-primary text-primary-foreground px-4 h-9 inline-flex items-center rounded-xl hover:bg-primary/90 transition shadow-md shadow-primary/20">
              Start free trial
            </Link>
          </div>
        </div>
      </header>

      {/* ─── Hero ─── */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <div className="absolute top-[-180px] left-1/2 -translate-x-1/2 w-[900px] h-[420px] rounded-full bg-primary/10 blur-3xl" />
          <div className="absolute top-[120px] right-[-120px] w-[420px] h-[420px] rounded-full bg-emerald-400/10 blur-3xl" />
        </div>
        <div className="max-w-6xl mx-auto px-5 pt-20 pb-16 md:pt-28 md:pb-24 text-center">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-primary bg-primary/10 rounded-full px-3.5 py-1.5 ring-1 ring-primary/20">
            <MonitorSmartphone className="w-3.5 h-3.5" />
            Online + Offline · Web, Windows &amp; Mac
          </div>
          <h1 className="mt-6 text-4xl md:text-6xl font-bold tracking-tight leading-[1.08] max-w-3xl mx-auto">
            Run your entire school from <span className="bg-gradient-to-r from-primary to-emerald-500 bg-clip-text text-transparent">one beautiful platform</span>
          </h1>
          <p className="mt-5 text-base md:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            EduDesk gives your school a premium admin panel, dedicated portals for teachers, students and parents,
            and online admissions from your website — with a desktop app that keeps working without internet.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/signup" className="h-12 px-6 inline-flex items-center gap-2 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition shadow-lg shadow-primary/25">
              Start free trial <ArrowRight className="w-4 h-4" />
            </Link>
            <Link href="/apply" className="h-12 px-6 inline-flex items-center gap-2 rounded-xl border border-border bg-card font-semibold text-sm hover:bg-muted/40 transition">
              <ClipboardList className="w-4 h-4 text-primary" />
              Apply for admission
            </Link>
          </div>

          {/* App preview mock */}
          <div className="mt-14 max-w-4xl mx-auto rounded-2xl border border-border/60 bg-card shadow-2xl shadow-primary/5 overflow-hidden text-left">
            <div className="h-9 bg-muted/50 border-b border-border/40 flex items-center gap-1.5 px-4">
              <span className="w-2.5 h-2.5 rounded-full bg-red-400/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/70" />
              <span className="ml-3 text-[10px] text-muted-foreground">edudesk — Dashboard</span>
            </div>
            <div className="grid grid-cols-[120px_1fr] md:grid-cols-[180px_1fr]">
              <div className="border-r border-border/40 bg-[oklch(0.18_0.02_200)] p-3 space-y-1.5 min-h-[220px]">
                {["Dashboard", "Students", "Fees", "Attendance", "Exams", "Reports"].map((m, i) => (
                  <div key={m} className={`text-[11px] px-2.5 py-1.5 rounded-lg ${i === 0 ? "bg-white/10 text-white font-semibold" : "text-white/45"}`}>{m}</div>
                ))}
              </div>
              <div className="p-4 md:p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold">Good morning, Principal</p>
                    <p className="text-[11px] text-muted-foreground">Today · {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
                  </div>
                  <div className="hidden md:flex items-center gap-1.5 text-[10px] text-emerald-600 bg-emerald-500/10 rounded-full px-2.5 py-1 font-medium">
                    <Wifi className="w-3 h-3" /> Synced
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {[
                    { l: "Students", v: "1,248", c: "text-primary" },
                    { l: "Present", v: "97.2%", c: "text-emerald-600" },
                    { l: "Fees today", v: "Rs 84,500", c: "text-sky-600" },
                    { l: "Applications", v: "12", c: "text-amber-600" },
                  ].map(k => (
                    <div key={k.l} className="rounded-xl border border-border/40 bg-background p-3">
                      <p className="text-[10px] text-muted-foreground">{k.l}</p>
                      <p className={`text-base font-bold mt-0.5 ${k.c}`}>{k.v}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-border/40 bg-background p-3.5">
                  <div className="flex items-center justify-between text-[11px] font-medium">
                    <span>Grade 8-B · Monthly fee collection</span>
                    <span className="text-muted-foreground">86%</span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
                    <div className="h-full w-[86%] rounded-full bg-gradient-to-r from-primary to-emerald-400" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Stats strip */}
          <div className="mt-12 grid grid-cols-2 md:grid-cols-4 gap-6 max-w-3xl mx-auto">
            {[["30+", "Modules"], ["5", "Role-based panels"], ["100%", "Offline capable"], ["1 min", "To onboard a school"]].map(([v, l]) => (
              <div key={l}>
                <p className="text-2xl font-bold text-foreground">{v}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Features ─── */}
      <section id="features" className="py-20 border-t border-border/40 bg-muted/20">
        <div className="max-w-6xl mx-auto px-5">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Everything included</p>
            <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight">Built for how schools actually work</h2>
            <p className="mt-3 text-sm text-muted-foreground leading-relaxed">From daily attendance to fee defaulters, exam results to report cards — every corner of your school, in one system.</p>
          </div>
          <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map(f => (
              <div key={f.title} className="rounded-2xl border border-border/50 bg-card p-6 hover:shadow-lg hover:shadow-primary/5 hover:border-primary/30 transition-all">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                  <f.icon className="w-5 h-5 text-primary" />
                </div>
                <h3 className="mt-4 font-semibold">{f.title}</h3>
                <p className="mt-1.5 text-[13px] text-muted-foreground leading-relaxed">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Portals ─── */}
      <section id="portals" className="py-20">
        <div className="max-w-6xl mx-auto px-5">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Everyone stays connected</p>
            <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight">A portal for every role</h2>
            <p className="mt-3 text-sm text-muted-foreground">Clean, focused views for teachers, students and parents — no training needed.</p>
          </div>
          <div className="mt-12 grid md:grid-cols-3 gap-5">
            {PORTALS.map(p => (
              <div key={p.title} className="rounded-2xl border border-border/50 bg-card p-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/15 to-emerald-500/10 flex items-center justify-center">
                    <p.icon className="w-5 h-5 text-primary" />
                  </div>
                  <h3 className="font-semibold">{p.title}</h3>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {p.points.map(pt => (
                    <li key={pt} className="flex items-start gap-2.5 text-[13px] text-muted-foreground">
                      <Check className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                      {pt}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Online admissions ─── */}
      <section id="admissions" className="py-20 bg-muted/20 border-y border-border/40">
        <div className="max-w-6xl mx-auto px-5 grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Admissions, modernised</p>
            <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight">Parents apply online.<br />You review in one click.</h2>
            <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
              Every school on EduDesk gets a public admission form. Parents submit the student's details from your website —
              applications appear instantly in your admin panel with Accept / Reject actions. Accepting a student creates their
              profile (and a parent portal account) automatically.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/apply" className="h-11 px-5 inline-flex items-center gap-2 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition shadow-lg shadow-primary/25">
                <ClipboardList className="w-4 h-4" /> Open admission form
              </Link>
              <Link href="/login" className="h-11 px-5 inline-flex items-center rounded-xl border border-border bg-card font-semibold text-sm hover:bg-muted/40 transition">
                Review as school admin
              </Link>
            </div>
          </div>
          <div className="rounded-2xl border border-border/50 bg-card p-5 shadow-xl shadow-primary/5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">New applications</p>
              <span className="text-[10px] font-bold text-amber-600 bg-amber-500/10 rounded-full px-2.5 py-1">3 new</span>
            </div>
            <div className="mt-4 space-y-3">
              {[
                { n: "Ayaan Ahmed", c: "Grade 6", g: "Ahmed Raza", t: "2 min ago" },
                { n: "Fatima Noor", c: "Grade 3", g: "Noor Muhammad", t: "1 hr ago" },
                { n: "Hassan Ali", c: "Grade 9", g: "Ali Khan", t: "Yesterday" },
              ].map(a => (
                <div key={a.n} className="flex items-center justify-between rounded-xl border border-border/40 bg-background px-4 py-3">
                  <div>
                    <p className="text-[13px] font-semibold">{a.n}</p>
                    <p className="text-[11px] text-muted-foreground">Applied for {a.c} · Guardian: {a.g}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-muted-foreground">{a.t}</p>
                    <div className="flex gap-1.5 mt-1">
                      <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-500/10 rounded-md px-2 py-0.5">Accept</span>
                      <span className="text-[10px] font-semibold text-red-600 bg-red-500/10 rounded-md px-2 py-0.5">Reject</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-2 text-[11px] text-muted-foreground">
              <BellRing className="w-3.5 h-3.5 text-primary" /> Accepted students are enrolled instantly — parent accounts are created automatically.
            </div>
          </div>
        </div>
      </section>

      {/* ─── Pricing ─── */}
      <section id="pricing" className="py-20">
        <div className="max-w-6xl mx-auto px-5">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Simple pricing</p>
            <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight">Start free. Upgrade when you grow.</h2>
            <p className="mt-3 text-sm text-muted-foreground">Every plan includes the admin panel, all portals and online admissions. Cancel anytime.</p>
          </div>
          <div className="mt-12 grid md:grid-cols-3 gap-5 max-w-4xl mx-auto">
            {plans.map(pl => {
              const featured = pl.tier === "pro";
              return (
                <div key={pl.tier} className={`relative rounded-2xl border p-6 flex flex-col ${featured ? "border-primary/50 bg-card shadow-2xl shadow-primary/10 ring-1 ring-primary/20" : "border-border/50 bg-card"}`}>
                  {featured && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[10px] font-bold uppercase tracking-wide bg-primary text-primary-foreground rounded-full px-3 py-1">Most popular</span>
                  )}
                  <h3 className="font-semibold">{pl.name}</h3>
                  <p className="mt-1 text-xs text-muted-foreground leading-relaxed min-h-[32px]">{pl.description}</p>
                  <p className="mt-4"><span className="text-3xl font-bold">{pl.price}</span></p>
                  <ul className="mt-5 space-y-2.5 text-[13px] text-muted-foreground flex-1">
                    <li className="flex gap-2.5"><Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />{pl.tier === "trial" ? "Full access for 30 days" : "All 30+ modules unlocked"}</li>
                    <li className="flex gap-2.5"><Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />{pl.tier === "trial" ? "Up to 50 students" : pl.maxStudents === 0 ? "Unlimited students" : `Up to ${pl.maxStudents} students`}</li>
                    <li className="flex gap-2.5"><Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />{pl.tier === "trial" ? "1 staff account" : `${pl.maxUsers} staff accounts`}</li>
                    <li className="flex gap-2.5"><Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />Teacher · Student · Parent portals</li>
                    {pl.tier !== "trial" && <li className="flex gap-2.5"><Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />Online admissions on your website</li>}
                    {pl.tier === "enterprise" && <li className="flex gap-2.5"><Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />Multi-campus + advanced AI</li>}
                  </ul>
                  <Link
                    href={pl.tier === "trial" ? "/signup" : `/signup?plan=${pl.tier}`}
                    className={`mt-6 h-11 inline-flex items-center justify-center rounded-xl text-sm font-semibold transition ${featured ? "bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/25" : "border border-border hover:bg-muted/40"}`}
                  >
                    {pl.tier === "trial" ? "Start free trial" : `Choose ${pl.name}`}
                  </Link>
                </div>
              );
            })}
          </div>
          {schools.length > 0 && (
            <div className="mt-8 text-center">
              <p className="text-xs text-muted-foreground">
                Every school gets its own public website + online admissions. See a live one:
              </p>
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                {schools.slice(0, 4).map(s => (
                  <Link
                    key={s.id}
                    href={`/site/${s.slug}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold rounded-full border border-border bg-card px-3 py-1.5 hover:border-primary/40 hover:text-primary transition"
                  >
                    <School className="w-3.5 h-3.5 text-primary" />
                    {s.name}
                    <ArrowRight className="w-3 h-3 opacity-50" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ─── Final CTA ─── */}
      <section className="py-20 bg-gradient-to-br from-[oklch(0.24_0.05_250)] to-[oklch(0.2_0.04_260)] text-white relative overflow-hidden">
        <div className="absolute -top-24 right-0 w-96 h-96 rounded-full bg-primary/20 blur-3xl" />
        <div className="max-w-3xl mx-auto px-5 text-center relative">
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight">Your school deserves better software</h2>
          <p className="mt-4 text-sm text-white/70 leading-relaxed max-w-xl mx-auto">
            Set up your school in minutes — add classes, invite teachers, publish your admission form and go live today.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/signup" className="h-12 px-7 inline-flex items-center gap-2 rounded-xl bg-white text-[oklch(0.24_0.05_250)] font-semibold text-sm hover:bg-white/90 transition shadow-xl">
              Register your school <ArrowRight className="w-4 h-4" />
            </Link>
            <Link href="/login" className="h-12 px-7 inline-flex items-center rounded-xl border border-white/25 text-white font-semibold text-sm hover:bg-white/10 transition">
              Sign in
            </Link>
          </div>
        </div>
      </section>

      {/* ─── Footer ─── */}
      <footer className="border-t border-border/40 py-10">
        <div className="max-w-6xl mx-auto px-5 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center">
              <GraduationCap className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold text-foreground">EduDesk</span>
            <span>· School Management SaaS</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/apply" className="hover:text-foreground transition-colors">Admissions</Link>
            <Link href="/login" className="hover:text-foreground transition-colors">Sign in</Link>
            <Link href="/signup" className="hover:text-foreground transition-colors">For schools</Link>
            <a href="#pricing" className="hover:text-foreground transition-colors">Pricing</a>
          </div>
          <p>© {new Date().getFullYear()} EduDesk. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
