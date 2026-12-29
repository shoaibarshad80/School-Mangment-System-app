// ═══════════════════════════════════════════════════════════════
// /site/<slug> — every school's own public website.
//
// White-label: this page belongs to the SCHOOL, not to EduDesk. It
// renders the school's name, branding, accent colour, live stats
// (students/teachers/classes), faculty, public notices and facilities
// from the tenant's own data — plus a prominent online-admission
// button that opens /apply?school=<slug> prefilled with this school.
//
// Served only for active tenants; suspended/deleted schools get a
// friendly "not available" page.
// ═══════════════════════════════════════════════════════════════

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/sqlite-adapter";
import { getTenantBySlug, loadTenantCollection } from "@/lib/tenant";
import { loadWebsiteSettings, ACCENTS } from "@/lib/website";
import {
  GraduationCap, Users, School, BookOpen, Phone, Mail, MapPin,
  ArrowRight, ClipboardList, Sparkles, Megaphone, CheckCircle2, Landmark,
} from "lucide-react";

export const dynamic = "force-dynamic";

interface PageProps { params: Promise<{ slug: string }> }

// ─── Data loading ───

function loadSchoolData(tenantId: string) {
  const students = loadTenantCollection<any[]>(tenantId, "students", []);
  const teachers = loadTenantCollection<any[]>(tenantId, "teachers", []);
  const classes = loadTenantCollection<any[]>(tenantId, "classes", []);
  const schoolInfo = loadTenantCollection<any>(tenantId, "school", null);

  let notices: { id: string; title: string; body: string; created_at: string }[] = [];
  try {
    notices = getDb().prepare(
      `SELECT id, title, body, created_at FROM notices
       WHERE tenant_id = ? AND audience = 'all' ORDER BY created_at DESC LIMIT 6`
    ).all(tenantId) as any[];
  } catch {}

  return {
    students: (Array.isArray(students) ? students : []).filter((s: any) => s?.status === "Active"),
    teachers: Array.isArray(teachers) ? teachers : [],
    classes: Array.isArray(classes) ? classes : [],
    schoolInfo: schoolInfo && typeof schoolInfo === "object" ? schoolInfo : null,
    notices,
  };
}

// ─── Metadata per school ───

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const tenant = getTenantBySlug(slug);
  if (!tenant || tenant.status !== "active") return { title: "School website" };
  return {
    title: `${tenant.name} — Official Website`,
    description: `${tenant.name}: admissions, programs, faculty and latest updates. Apply for admission online.`,
  };
}

export default async function SchoolWebsite({ params }: PageProps) {
  const { slug } = await params;
  const tenant = getTenantBySlug(slug);

  if (!tenant || tenant.status === "deleted") notFound();
  if (tenant.status === "suspended") {
    return (
      <div className="min-h-screen bg-[oklch(0.985_0.002_247)] flex items-center justify-center p-6">
        <div className="max-w-md text-center">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 mx-auto flex items-center justify-center ring-1 ring-amber-500/20">
            <Landmark className="w-8 h-8 text-amber-500" />
          </div>
          <h1 className="mt-5 text-xl font-bold">This school's website is temporarily unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            The subscription for <b>{tenant.name}</b> is currently paused. Please check back later.
          </p>
          <Link href="/" className="mt-6 inline-flex h-10 px-4 items-center rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition">
            Back to EduDesk
          </Link>
        </div>
      </div>
    );
  }

  const data = loadSchoolData(tenant.id);
  const ws = loadWebsiteSettings(tenant.id, tenant.name);
  const accent = ACCENTS[ws.accent];
  const schoolLogo = data.schoolInfo?.logo as string | undefined;

  const stats = [
    { icon: GraduationCap, value: String(data.students.length), label: "Students" },
    { icon: Users, value: String(data.teachers.length), label: "Teachers" },
    { icon: School, value: String(data.classes.length), label: "Classes" },
    { icon: Landmark, value: ws.established ? `Since ${ws.established}` : "—", label: "Heritage" },
  ];

  return (
    <div className="min-h-screen bg-[oklch(0.985_0.002_247)]">
      {/* ─── School nav ─── */}
      <header className="sticky top-0 z-40 border-b border-border/40 bg-background/85 backdrop-blur-lg">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {schoolLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={schoolLogo} alt="" className="w-9 h-9 rounded-xl object-cover ring-1 ring-border/50" />
            ) : (
              <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${accent.heroGradient} flex items-center justify-center shrink-0`}>
                <School className="w-[18px] h-[18px] text-white" />
              </div>
            )}
            <div className="leading-tight min-w-0">
              <p className="font-bold text-[15px] truncate">{tenant.name}</p>
              <p className="text-[10px] text-muted-foreground truncate">{ws.motto}</p>
            </div>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm text-muted-foreground">
            <a href="#about" className="hover:text-foreground transition-colors">About</a>
            <a href="#programs" className="hover:text-foreground transition-colors">Programs</a>
            <a href="#faculty" className="hover:text-foreground transition-colors">Faculty</a>
            <a href="#news" className="hover:text-foreground transition-colors">Updates</a>
            <a href="#contact" className="hover:text-foreground transition-colors">Contact</a>
          </nav>
          <Link
            href={`/apply?school=${tenant.slug}`}
            className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-sm font-semibold shadow-md transition ${accent.button}`}
          >
            <ClipboardList className="w-4 h-4" /> Apply now
          </Link>
        </div>
      </header>

      {/* ─── Hero ─── */}
      <section className={`relative overflow-hidden bg-gradient-to-br ${accent.heroGradient} text-white`}>
        <div className="absolute -top-32 -right-24 w-[480px] h-[480px] rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 w-[420px] h-[420px] rounded-full bg-black/10 blur-3xl" />
        <div className="max-w-6xl mx-auto px-5 py-16 md:py-24 relative">
          {ws.established && (
            <span className="inline-flex items-center gap-2 text-xs font-medium bg-white/10 rounded-full px-3.5 py-1.5 ring-1 ring-white/20">
              <Sparkles className="w-3.5 h-3.5" /> Established {ws.established}
            </span>
          )}
          <h1 className="mt-5 text-4xl md:text-6xl font-bold tracking-tight leading-[1.05] max-w-3xl">
            {tenant.name}
          </h1>
          <p className="mt-4 text-base md:text-lg text-white/80 max-w-2xl leading-relaxed">
            {ws.tagline}
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-start sm:items-center gap-3">
            <Link
              href={`/apply?school=${tenant.slug}`}
              className="h-12 px-6 inline-flex items-center gap-2 rounded-xl bg-white text-sm font-bold text-[oklch(0.25_0.05_260)] hover:bg-white/90 transition shadow-xl"
            >
              <ClipboardList className="w-4 h-4" /> Apply for admission
            </Link>
            <a
              href="#contact"
              className="h-12 px-6 inline-flex items-center rounded-xl border border-white/25 text-white text-sm font-semibold hover:bg-white/10 transition"
            >
              Contact the school
            </a>
          </div>

          {/* Live stats from the school's own data */}
          <div className="mt-12 grid grid-cols-2 md:grid-cols-4 gap-3 max-w-2xl">
            {stats.map(s => (
              <div key={s.label} className="rounded-2xl bg-white/10 backdrop-blur px-4 py-3.5 ring-1 ring-white/15">
                <s.icon className="w-[18px] h-[18px] text-white/70" />
                <p className="mt-2 text-xl font-bold">{s.value}</p>
                <p className="text-[11px] text-white/60">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── About + principal message ─── */}
      <section id="about" className="py-16 md:py-20">
        <div className="max-w-6xl mx-auto px-5 grid lg:grid-cols-[1.4fr_1fr] gap-10 items-start">
          <div>
            <p className={`text-xs font-semibold uppercase tracking-wider ${accent.text}`}>About our school</p>
            <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight">Where children love to learn</h2>
            <p className="mt-4 text-[15px] text-muted-foreground leading-relaxed whitespace-pre-line">{ws.about}</p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              {ws.facilities.map(f => (
                <span key={f} className={`inline-flex items-center gap-1.5 text-xs font-medium rounded-full px-3 py-1.5 ${accent.softBg} ${accent.text}`}>
                  <CheckCircle2 className="w-3.5 h-3.5" /> {f}
                </span>
              ))}
            </div>
          </div>
          <div className="rounded-3xl border border-border/50 bg-card p-6 shadow-xl shadow-black/5">
            <div className={`w-11 h-11 rounded-2xl ${accent.softBg} flex items-center justify-center`}>
              <GraduationCap className={`w-[22px] h-[22px] ${accent.text}`} />
            </div>
            <p className="mt-4 text-[13px] text-muted-foreground leading-relaxed italic">
              &ldquo;{ws.principalMessage}&rdquo;
            </p>
            <div className="mt-4 pt-4 border-t border-border/40">
              <p className="text-sm font-semibold">{ws.principalName}</p>
              <p className="text-xs text-muted-foreground">Principal, {tenant.name}</p>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Programs (classes) ─── */}
      {data.classes.length > 0 && (
        <section id="programs" className="py-16 md:py-20 bg-muted/30 border-y border-border/40">
          <div className="max-w-6xl mx-auto px-5">
            <div className="flex items-end justify-between gap-4 flex-wrap">
              <div>
                <p className={`text-xs font-semibold uppercase tracking-wider ${accent.text}`}>Academic programs</p>
                <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight">Classes we offer</h2>
              </div>
              <Link href={`/apply?school=${tenant.slug}`} className={`inline-flex items-center gap-1.5 text-sm font-semibold ${accent.text} hover:underline`}>
                Apply for any class <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {data.classes.map((c: any, i: number) => (
                <div key={c.name || i} className="rounded-2xl border border-border/50 bg-card p-5 hover:shadow-lg hover:shadow-black/5 transition-all">
                  <div className="flex items-center justify-between">
                    <div className={`w-10 h-10 rounded-xl ${accent.softBg} flex items-center justify-center`}>
                      <BookOpen className={`w-5 h-5 ${accent.text}`} />
                    </div>
                    {ws.showFees && Number(c.monthlyFee) > 0 && (
                      <span className="text-xs font-semibold text-muted-foreground">Rs {Number(c.monthlyFee).toLocaleString()}<span className="text-[10px]">/mo</span></span>
                    )}
                  </div>
                  <h3 className="mt-3.5 font-semibold">{c.name}</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {Array.isArray(c.sections) && c.sections.length > 0
                      ? `${c.sections.length} section${c.sections.length > 1 ? "s" : ""} · ${c.sections.map((x: any) => `${c.name}-${x}`).join(", ")}`
                      : "Admissions open"}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ─── Faculty ─── */}
      {data.teachers.length > 0 && (
        <section id="faculty" className="py-16 md:py-20">
          <div className="max-w-6xl mx-auto px-5">
            <div className="max-w-2xl">
              <p className={`text-xs font-semibold uppercase tracking-wider ${accent.text}`}>Our faculty</p>
              <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight">Teachers who know every child</h2>
              <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
                {data.teachers.length} dedicated educators across {data.classes.length} classes.
              </p>
            </div>
            <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {data.teachers.slice(0, 8).map((t: any) => (
                <div key={t.id} className="rounded-2xl border border-border/50 bg-card p-5">
                  <div className={`w-11 h-11 rounded-full ${accent.softBg} flex items-center justify-center text-sm font-bold ${accent.text}`}>
                    {(t.name || "?").replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.)\s*/i, "").split(" ").map((w: string) => w[0]).slice(0, 2).join("")}
                  </div>
                  <h3 className="mt-3 text-sm font-semibold">{t.name}</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">{t.designation || "Teacher"}</p>
                  {t.qualification && <p className="text-[11px] text-muted-foreground mt-1">{t.qualification}</p>}
                  {Array.isArray(t.subjects) && t.subjects.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {t.subjects.slice(0, 3).map((s: string) => (
                        <span key={s} className="text-[10px] font-medium bg-muted rounded-md px-2 py-0.5 text-muted-foreground">{s}</span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ─── Latest updates (public notices) ─── */}
      {data.notices.length > 0 && (
        <section id="news" className="py-16 md:py-20 bg-muted/30 border-y border-border/40">
          <div className="max-w-6xl mx-auto px-5">
            <p className={`text-xs font-semibold uppercase tracking-wider ${accent.text}`}>Stay informed</p>
            <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight">Latest updates</h2>
            <div className="mt-8 grid md:grid-cols-2 gap-4">
              {data.notices.map(n => (
                <div key={n.id} className="rounded-2xl border border-border/50 bg-card p-5 flex gap-4">
                  <div className={`w-10 h-10 rounded-xl ${accent.softBg} flex items-center justify-center shrink-0`}>
                    <Megaphone className={`w-5 h-5 ${accent.text}`} />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-sm">{n.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground leading-relaxed line-clamp-3">{n.body}</p>
                    <p className="mt-2 text-[10px] text-muted-foreground">
                      {n.created_at ? new Date(n.created_at.replace(" ", "T") + "Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : ""}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ─── Admissions CTA ─── */}
      <section className={`py-16 md:py-20 bg-gradient-to-br ${accent.heroGradient} text-white relative overflow-hidden`}>
        <div className="absolute -top-24 right-0 w-96 h-96 rounded-full bg-white/10 blur-3xl" />
        <div className="max-w-3xl mx-auto px-5 text-center relative">
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight">Admissions are open</h2>
          <p className="mt-4 text-sm md:text-base text-white/75 leading-relaxed">
            Apply online in five minutes — fill the admission form and our office will contact you
            within two working days. No paperwork needed to start.
          </p>
          <Link
            href={`/apply?school=${tenant.slug}`}
            className="mt-8 h-12 px-7 inline-flex items-center gap-2 rounded-xl bg-white text-sm font-bold text-[oklch(0.25_0.05_260)] hover:bg-white/90 transition shadow-xl"
          >
            <ClipboardList className="w-4 h-4" /> Start online application
          </Link>
        </div>
      </section>

      {/* ─── Contact + footer (white-label) ─── */}
      <footer id="contact" className="border-t border-border/40 py-12">
        <div className="max-w-6xl mx-auto px-5 grid md:grid-cols-3 gap-8">
          <div>
            <div className="flex items-center gap-2.5">
              {schoolLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={schoolLogo} alt="" className="w-8 h-8 rounded-lg object-cover" />
              ) : (
                <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${accent.heroGradient} flex items-center justify-center`}>
                  <School className="w-4 h-4 text-white" />
                </div>
              )}
              <span className="font-bold">{tenant.name}</span>
            </div>
            <p className="mt-3 text-xs text-muted-foreground leading-relaxed max-w-xs">{ws.motto}</p>
          </div>
          <div className="space-y-2.5 text-sm text-muted-foreground">
            <p className="text-xs font-semibold uppercase tracking-wider text-foreground">Contact</p>
            {ws.address && <p className="flex items-start gap-2"><MapPin className="w-4 h-4 mt-0.5 shrink-0" />{ws.address}</p>}
            {ws.phone && <p className="flex items-center gap-2"><Phone className="w-4 h-4 shrink-0" />{ws.phone}</p>}
            {ws.email && <p className="flex items-center gap-2"><Mail className="w-4 h-4 shrink-0" />{ws.email}</p>}
          </div>
          <div className="space-y-2.5 text-sm text-muted-foreground">
            <p className="text-xs font-semibold uppercase tracking-wider text-foreground">Quick links</p>
            <Link href={`/apply?school=${tenant.slug}`} className="block hover:text-foreground transition-colors">Apply for admission</Link>
            <a href="#programs" className="block hover:text-foreground transition-colors">Academic programs</a>
            <a href="#faculty" className="block hover:text-foreground transition-colors">Our faculty</a>
            <a href="#news" className="block hover:text-foreground transition-colors">Latest updates</a>
          </div>
        </div>
        <div className="max-w-6xl mx-auto px-5 mt-10 pt-6 border-t border-border/40 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-muted-foreground">
          <p>© {new Date().getFullYear()} {tenant.name}. All rights reserved.</p>
          <p>
            School website powered by{" "}
            <Link href="/" className="font-semibold hover:text-foreground transition-colors">EduDesk</Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
