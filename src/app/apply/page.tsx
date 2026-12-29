// ═══════════════════════════════════════════════════════════════
// /apply — public online admission application
//
// Parents pick a school, fill the student + guardian details, submit.
// The application lands in the school's admin panel (Online Admissions
// module) with a unique reference number. No account needed.
// ═══════════════════════════════════════════════════════════════

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { GraduationCap, Loader2, CheckCircle2, ArrowLeft, ClipboardList, Send, ExternalLink } from "lucide-react";

interface SchoolOption { id: string; name: string; slug?: string; classes: string[] }

const FALLBACK_CLASSES = ["Nursery", "Prep", "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8", "Grade 9", "Grade 10"];

export default function ApplyPage() {
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [loadingSchools, setLoadingSchools] = useState(true);

  const [form, setForm] = useState({
    schoolId: "",
    studentName: "",
    dob: "",
    gender: "Male",
    classApplied: "",
    guardianName: "",
    guardianPhone: "",
    guardianEmail: "",
    address: "",
    previousSchool: "",
    notes: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ reference: string; school: string; message: string } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/public/schools");
        const data = await res.json();
        const list: SchoolOption[] = data?.schools || [];
        setSchools(list);
        if (list.length > 0) {
          // Arriving from a school's own website (/site/<slug>?…) prefills
          // that school via ?school=<slug> (also accepts a tenant id).
          const pre = new URLSearchParams(window.location.search).get("school");
          const matched = pre
            ? list.find(s => s.slug === pre || s.id === pre)
            : undefined;
          const chosen = matched || list[0];
          setForm(f => ({
            ...f,
            schoolId: chosen.id,
            classApplied: f.classApplied || (chosen.classes[0] || ""),
          }));
        }
      } catch {
        setError("Could not load the school list — please refresh.");
      } finally {
        setLoadingSchools(false);
      }
    })();
  }, []);

  const selectedSchool = useMemo(() => schools.find(s => s.id === form.schoolId), [schools, form.schoolId]);
  const classOptions = selectedSchool?.classes?.length ? selectedSchool.classes : FALLBACK_CLASSES;

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.studentName.trim() || !form.classApplied || !form.guardianName.trim() || !form.guardianPhone.trim()) {
      setError("Please fill student name, class, guardian name and phone.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/public/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!data.success) { setError(data.error || "Submission failed"); setBusy(false); return; }
      setDone({ reference: data.reference, school: data.school, message: data.message });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  };

  // ─── Success screen ───
  if (done) {
    return (
      <div className="min-h-screen bg-[oklch(0.985_0.002_247)] flex items-center justify-center p-6">
        <div className="w-full max-w-md text-center">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 mx-auto flex items-center justify-center ring-1 ring-emerald-500/20">
            <CheckCircle2 className="w-9 h-9 text-emerald-500" />
          </div>
          <h1 className="mt-5 text-2xl font-bold tracking-tight">Application submitted</h1>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{done.message}</p>
          <div className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-lg shadow-primary/5">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Reference number</p>
            <p className="mt-1 text-2xl font-bold text-primary tracking-wide">{done.reference}</p>
            <p className="mt-2 text-xs text-muted-foreground">School: <b className="text-foreground">{done.school}</b></p>
          </div>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3 text-sm">
            <button onClick={() => setDone(null)} className="h-10 px-4 rounded-xl border border-border bg-card font-medium hover:bg-muted/40 transition">
              Submit another
            </button>
            <Link href="/" className="h-10 px-4 inline-flex items-center gap-1.5 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition">
              <ArrowLeft className="w-4 h-4" /> Back to EduDesk
            </Link>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Track this application with reference <b>{done.reference}</b> — the school may ask for it.
          </p>
        </div>
      </div>
    );
  }

  // ─── Form ───
  return (
    <div className="min-h-screen bg-[oklch(0.985_0.002_247)]">
      {/* slim nav */}
      <header className="border-b border-border/40 bg-background/80 backdrop-blur-lg sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-5 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center">
              <GraduationCap className="w-4.5 h-4.5 text-white" />
            </div>
            <span className="font-bold text-sm">EduDesk</span>
          </Link>
          <Link href="/" className="text-xs text-muted-foreground hover:text-foreground">← Back to website</Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 py-10">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center">
            <ClipboardList className="w-5.5 h-5.5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Admission Application</h1>
            <p className="text-sm text-muted-foreground">Fill this form — the school's admissions office will contact you.</p>
          </div>
        </div>

        {loadingSchools ? (
          <div className="mt-16 flex items-center justify-center text-muted-foreground gap-2 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading schools…
          </div>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-7">
            {/* School + class */}
            <section className="rounded-2xl border border-border/50 bg-card p-5 md:p-6">
              <h2 className="text-sm font-semibold mb-4">School &amp; class</h2>
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">School *</label>
                  <select
                    value={form.schoolId}
                    onChange={e => {
                      const school = schools.find(s => s.id === e.target.value);
                      setForm(f => ({ ...f, schoolId: e.target.value, classApplied: school?.classes?.[0] || "" }));
                    }}
                    className="mt-1.5 w-full h-11 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40"
                  >
                    {schools.length === 0 && <option value="">No schools available</option>}
                    {schools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  {selectedSchool?.slug && (
                    <a
                      href={`/site/${selectedSchool.slug}`}
                      className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      View {selectedSchool.name}&apos;s website
                    </a>
                  )}
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Applying for class *</label>
                  <select
                    value={form.classApplied}
                    onChange={e => set("classApplied", e.target.value)}
                    className="mt-1.5 w-full h-11 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40"
                  >
                    {classOptions.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
            </section>

            {/* Student */}
            <section className="rounded-2xl border border-border/50 bg-card p-5 md:p-6">
              <h2 className="text-sm font-semibold mb-4">Student details</h2>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="text-xs font-medium text-muted-foreground">Student full name *</label>
                  <input value={form.studentName} onChange={e => set("studentName", e.target.value)} placeholder="e.g. Ayaan Ahmed" className="mt-1.5 w-full h-11 rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Date of birth</label>
                  <input type="date" value={form.dob} onChange={e => set("dob", e.target.value)} className="mt-1.5 w-full h-11 rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Gender</label>
                  <div className="mt-1.5 flex gap-2">
                    {["Male", "Female"].map(g => (
                      <button
                        type="button"
                        key={g}
                        onClick={() => set("gender", g)}
                        className={`h-11 flex-1 rounded-xl border text-sm font-medium transition ${form.gender === g ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground hover:bg-muted/40"}`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="md:col-span-2">
                  <label className="text-xs font-medium text-muted-foreground">Previous school (if any)</label>
                  <input value={form.previousSchool} onChange={e => set("previousSchool", e.target.value)} placeholder="School name and last class" className="mt-1.5 w-full h-11 rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40" />
                </div>
              </div>
            </section>

            {/* Guardian */}
            <section className="rounded-2xl border border-border/50 bg-card p-5 md:p-6">
              <h2 className="text-sm font-semibold mb-4">Guardian / parent contact</h2>
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Guardian name *</label>
                  <input value={form.guardianName} onChange={e => set("guardianName", e.target.value)} placeholder="Father / mother / guardian" className="mt-1.5 w-full h-11 rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Phone *</label>
                  <input value={form.guardianPhone} onChange={e => set("guardianPhone", e.target.value)} placeholder="+92 300 1234567" className="mt-1.5 w-full h-11 rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40" />
                </div>
                <div className="md:col-span-2">
                  <label className="text-xs font-medium text-muted-foreground">Email</label>
                  <input type="email" value={form.guardianEmail} onChange={e => set("guardianEmail", e.target.value)} placeholder="you@example.com (optional)" className="mt-1.5 w-full h-11 rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40" />
                </div>
                <div className="md:col-span-2">
                  <label className="text-xs font-medium text-muted-foreground">Home address</label>
                  <textarea value={form.address} onChange={e => set("address", e.target.value)} rows={2} placeholder="Street, city (optional)" className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 resize-none" />
                </div>
                <div className="md:col-span-2">
                  <label className="text-xs font-medium text-muted-foreground">Anything the school should know?</label>
                  <textarea value={form.notes} onChange={e => set("notes", e.target.value)} rows={2} placeholder="Sibling already enrolled, transport needed, etc. (optional)" className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 resize-none" />
                </div>
              </div>
            </section>

            {error && (
              <div className="text-xs font-medium text-red-600 bg-red-500/10 rounded-xl px-4 py-3">{error}</div>
            )}

            <button
              type="submit"
              disabled={busy || loadingSchools}
              className="w-full h-12 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition flex items-center justify-center gap-2 disabled:opacity-60 shadow-lg shadow-primary/25"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Submit application
            </button>
            <p className="text-center text-[11px] text-muted-foreground">
              By submitting you agree that this school may contact you about the admission.
            </p>
          </form>
        )}
      </main>
    </div>
  );
}
