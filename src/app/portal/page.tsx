"use client";

// ═══════════════════════════════════════════════════════════════
// /portal — unified panel for Teachers, Students and Parents
//
// The role comes from the logged-in session:
//   teacher → mark attendance, enter marks, post assignments, notices
//   student → attendance %, results, homework, fees, notices
//   parent  → per-child view of everything + notices
// Server-side role routing: admins go to /school, owner to /saas-admin.
// ═══════════════════════════════════════════════════════════════

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { isTauri } from "@/lib/api-client";
import {
  GraduationCap, Loader2, LogOut, Megaphone, ClipboardCheck, FileText, Wallet,
  BookOpen, CalendarDays, Check, X, Clock3, Save, Users, Send, RefreshCw,
  TrendingUp, AlertCircle, Laptop,
} from "lucide-react";

// ─── Types matching the overview API ───
interface Notice { id: string; title: string; body: string; audience: string; created_by: string; created_at: string }
interface Exam { id: string; name: string; type?: string; startDate?: string; classes?: string[] }
interface StudentInfo { id: string; name: string; rollNo: string; class: string; section: string; monthlyFee: number; outstandingAmount: number; feePaidThisMonth: boolean; fatherName: string; fatherPhone: string }
interface AttRecord { id: string; studentId: string; date: string; status: string }
interface MarkEntry { id: string; examId: string; examName: string; subject: string; obtained: number; total: number }
interface FeeRec { id: string; receiptNo: string; date: string; amount: number; mode: string }
interface Assignment { id: string; class: string; title: string; description?: string; dueDate?: string | null; teacher?: string; createdAt?: string }
interface StudentData { student: StudentInfo | null; attendance: { records: AttRecord[]; counts: Record<string, number>; pct: number | null; markedTotal: number }; marks: MarkEntry[]; fees: { history: FeeRec[]; totalPaid: number }; assignments: Assignment[] }
interface PortalData {
  role: "teacher" | "student" | "parent";
  school: string;
  user: { name: string; email: string };
  notices: Notice[];
  exams: Exam[];
  teacher?: { id: string | null; name: string; designation: string; classes: string[]; subjects: string[] };
  classes?: string[];
  students?: { id: string; name: string; rollNo: string; class: string; section: string }[];
  attendanceStats?: { todayMarked: number; recent: { date: string; status: string; markedBy: string }[] };
  assignments?: Assignment[];
  children?: StudentData[];
}

const STATUS_COLORS: Record<string, string> = {
  Present: "bg-emerald-500/10 text-emerald-600",
  Absent: "bg-red-500/10 text-red-600",
  Late: "bg-amber-500/10 text-amber-600",
  Leave: "bg-sky-500/10 text-sky-600",
  "Half-Day": "bg-violet-500/10 text-violet-600",
};

function fmtDate(d: string) {
  return new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// ═══════════════════════════════════════════════════════════════
// Student view (used by student portal + parent portal per child)
// ═══════════════════════════════════════════════════════════════
function StudentView({ data }: { data: StudentData }) {
  const s = data.student;
  if (!s) return <div className="rounded-2xl border border-dashed border-border/60 bg-card p-10 text-center text-sm text-muted-foreground">No student profile linked yet — ask the school office to link your account.</div>;

  // Group marks by exam
  const byExam = useMemo(() => {
    const map = new Map<string, MarkEntry[]>();
    data.marks.forEach(m => {
      const arr = map.get(m.examName) || [];
      arr.push(m);
      map.set(m.examName, arr);
    });
    return Array.from(map.entries());
  }, [data.marks]);

  return (
    <div className="space-y-5">
      {/* Profile hero */}
      <div className="rounded-2xl bg-gradient-to-br from-[oklch(0.24_0.05_250)] to-[oklch(0.28_0.06_240)] text-white p-6 relative overflow-hidden">
        <div className="absolute -top-16 -right-16 w-64 h-64 rounded-full bg-emerald-400/10 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-4 relative">
          <div>
            <p className="text-xs text-white/60 uppercase tracking-wider font-semibold">Student</p>
            <h2 className="text-2xl font-bold mt-1">{s.name}</h2>
            <p className="text-sm text-white/70 mt-1">Class {s.class}{s.section ? `-${s.section}` : ""} · Roll #{s.rollNo}</p>
            {s.fatherName && <p className="text-xs text-white/50 mt-0.5">Father: {s.fatherName} {s.fatherPhone ? `· ${s.fatherPhone}` : ""}</p>}
          </div>
          <div className="flex items-center gap-6">
            <div className="text-center">
              <div className="w-20 h-20 rounded-full border-[6px] border-emerald-400/70 border-t-white/10 bg-white/5 flex items-center justify-center">
                <span className="text-xl font-bold">{data.attendance.pct !== null ? `${data.attendance.pct}%` : "—"}</span>
              </div>
              <p className="text-[10px] text-white/60 mt-1.5 uppercase tracking-wide font-semibold">Attendance</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-white/60 uppercase tracking-wide font-semibold">Fee status</p>
              <p className={`text-lg font-bold mt-1 ${s.feePaidThisMonth ? "text-emerald-300" : "text-amber-300"}`}>
                {s.feePaidThisMonth ? "Paid this month" : `Rs ${s.outstandingAmount.toLocaleString()} due`}
              </p>
              <p className="text-[11px] text-white/50">Monthly: Rs {s.monthlyFee.toLocaleString()}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Results */}
        <section className="rounded-2xl border border-border/40 bg-card p-5">
          <h3 className="text-sm font-bold flex items-center gap-2"><FileText className="w-4 h-4 text-primary" /> Examination results</h3>
          {byExam.length === 0 ? (
            <p className="text-xs text-muted-foreground mt-4 py-6 text-center">No marks published yet — results appear here as soon as your teachers enter them.</p>
          ) : (
            <div className="mt-4 space-y-4">
              {byExam.map(([examName, entries]) => {
                const obtained = entries.reduce((a, m) => a + m.obtained, 0);
                const total = entries.reduce((a, m) => a + m.total, 0);
                const pct = total > 0 ? Math.round((obtained / total) * 100) : 0;
                return (
                  <div key={examName}>
                    <div className="flex items-center justify-between">
                      <p className="text-[13px] font-semibold">{examName}</p>
                      <p className={`text-xs font-bold ${pct >= 50 ? "text-emerald-600" : "text-red-600"}`}>{obtained}/{total} · {pct}%</p>
                    </div>
                    <div className="mt-2 h-2 rounded-full bg-muted overflow-hidden">
                      <div className={`h-full rounded-full ${pct >= 50 ? "bg-gradient-to-r from-primary to-emerald-400" : "bg-red-400"}`} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mt-2.5 space-y-1.5">
                      {entries.map(m => (
                        <div key={m.id} className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">{m.subject}</span>
                          <span className="font-semibold tabular-nums">{m.obtained}<span className="text-muted-foreground/60">/{m.total}</span></span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Attendance */}
        <section className="rounded-2xl border border-border/40 bg-card p-5">
          <h3 className="text-sm font-bold flex items-center gap-2"><ClipboardCheck className="w-4 h-4 text-primary" /> Attendance</h3>
          <div className="mt-4 grid grid-cols-4 gap-2 text-center">
            {["Present", "Absent", "Late", "Leave"].map(k => (
              <div key={k} className="rounded-xl border border-border/40 py-2.5">
                <p className="text-lg font-bold">{data.attendance.counts[k] || 0}</p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wide">{k}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 space-y-1.5 max-h-56 overflow-y-auto">
            {data.attendance.records.slice(0, 15).map(r => (
              <div key={r.id} className="flex items-center justify-between text-xs py-1">
                <span className="text-muted-foreground">{fmtDate(r.date)}</span>
                <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${STATUS_COLORS[r.status] || "bg-muted"}`}>{r.status}</span>
              </div>
            ))}
            {data.attendance.records.length === 0 && <p className="text-xs text-muted-foreground py-6 text-center">No attendance marked yet.</p>}
          </div>
        </section>

        {/* Fees */}
        <section className="rounded-2xl border border-border/40 bg-card p-5">
          <h3 className="text-sm font-bold flex items-center gap-2"><Wallet className="w-4 h-4 text-primary" /> Fees</h3>
          <div className="mt-3 flex items-center gap-4">
            <div className="flex-1 rounded-xl bg-muted/40 p-3.5">
              <p className="text-[10px] uppercase text-muted-foreground font-semibold">Outstanding</p>
              <p className={`text-lg font-bold mt-0.5 ${s.outstandingAmount > 0 ? "text-amber-600" : "text-emerald-600"}`}>Rs {s.outstandingAmount.toLocaleString()}</p>
            </div>
            <div className="flex-1 rounded-xl bg-muted/40 p-3.5">
              <p className="text-[10px] uppercase text-muted-foreground font-semibold">Paid to date</p>
              <p className="text-lg font-bold mt-0.5 text-emerald-600">Rs {data.fees.totalPaid.toLocaleString()}</p>
            </div>
          </div>
          <div className="mt-4 space-y-1.5 max-h-44 overflow-y-auto">
            {data.fees.history.map(f => (
              <div key={f.id} className="flex items-center justify-between text-xs py-1.5 border-b border-border/30 last:border-0">
                <span className="text-muted-foreground">{fmtDate(f.date)} · Receipt #{f.receiptNo}</span>
                <span className="font-semibold text-emerald-600 tabular-nums">Rs {Number(f.amount).toLocaleString()}</span>
              </div>
            ))}
            {data.fees.history.length === 0 && <p className="text-xs text-muted-foreground py-4 text-center">No payments recorded yet.</p>}
          </div>
        </section>

        {/* Assignments / homework */}
        <section className="rounded-2xl border border-border/40 bg-card p-5">
          <h3 className="text-sm font-bold flex items-center gap-2"><BookOpen className="w-4 h-4 text-primary" /> Homework &amp; assignments</h3>
          <div className="mt-4 space-y-2.5">
            {data.assignments.map(a => (
              <div key={a.id} className="rounded-xl border border-border/40 bg-background p-3.5">
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-semibold">{a.title}</p>
                  {a.dueDate && <span className="text-[10px] font-bold text-amber-600 bg-amber-500/10 rounded-full px-2 py-0.5">Due {fmtDate(a.dueDate)}</span>}
                </div>
                {a.description && <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{a.description}</p>}
                <p className="text-[10px] text-muted-foreground/70 mt-1.5">{a.teacher ? `By ${a.teacher}` : ""}{a.class ? ` · ${a.class}` : ""}</p>
              </div>
            ))}
            {data.assignments.length === 0 && <p className="text-xs text-muted-foreground py-6 text-center">No homework posted yet — enjoy while it lasts!</p>}
          </div>
        </section>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// Notices card (shared)
// ═══════════════════════════════════════════════════════════════
function NoticesCard({ notices }: { notices: Notice[] }) {
  if (notices.length === 0) return null;
  return (
    <section className="rounded-2xl border border-border/40 bg-card p-5">
      <h3 className="text-sm font-bold flex items-center gap-2"><Megaphone className="w-4 h-4 text-primary" /> School notices</h3>
      <div className="mt-4 space-y-3">
        {notices.slice(0, 5).map(n => (
          <div key={n.id} className="rounded-xl bg-muted/30 border border-border/30 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold">{n.title}</p>
              <span className="text-[10px] text-muted-foreground shrink-0">{fmtDate(n.created_at.slice(0, 10))}</span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{n.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════
// Teacher workspace
// ═══════════════════════════════════════════════════════════════
function TeacherWorkspace({ data, reload }: { data: PortalData; reload: () => void }) {
  const students = data.students || [];
  const classes = data.classes && data.classes.length > 0 ? data.classes : Array.from(new Set(students.map(s => s.class)));

  const [tab, setTab] = useState<"attendance" | "marks" | "assignments">("attendance");
  const [clsFilter, setClsFilter] = useState<string>("all");

  // Attendance state
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [attStatus, setAttStatus] = useState<Record<string, string>>({});
  const [savingAtt, setSavingAtt] = useState(false);

  // Marks state
  const [examId, setExamId] = useState(data.exams?.[0]?.id || "");
  const [subject, setSubject] = useState(data.teacher?.subjects?.[0] || "");
  const [marksInput, setMarksInput] = useState<Record<string, string>>({});
  const [savingMarks, setSavingMarks] = useState(false);

  // Assignment state
  const [asg, setAsg] = useState({ class: classes[0] || "", title: "", description: "", dueDate: "" });
  const [savingAsg, setSavingAsg] = useState(false);

  const shown = clsFilter === "all" ? students : students.filter(s => s.class === clsFilter);

  const markAll = (status: string) => {
    const next: Record<string, string> = {};
    shown.forEach(s => { next[s.id] = status; });
    setAttStatus(next);
  };

  const saveAttendance = async () => {
    const records = Object.entries(attStatus).map(([studentId, status]) => ({ studentId, status }));
    if (records.length === 0) return;
    setSavingAtt(true);
    try {
      const res = await fetch("/api/portal/attendance", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: attDate, records }),
      });
      const d = await res.json();
      if (!d.success) throw new Error(d.error || "Failed");
      reload();
    } catch (e: any) {
      alert(e.message);
    } finally {
      setSavingAtt(false);
    }
  };

  const saveMarks = async () => {
    const entries = Object.entries(marksInput).map(([studentId, v]) => ({
      studentId, subject, obtained: Number(v) || 0, total: 100,
    }));
    if (!examId || !subject || entries.length === 0) return;
    setSavingMarks(true);
    try {
      const res = await fetch("/api/portal/marks", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examId, entries }),
      });
      const d = await res.json();
      if (!d.success) throw new Error(d.error || "Failed");
      setMarksInput({});
      reload();
    } catch (e: any) {
      alert(e.message);
    } finally {
      setSavingMarks(false);
    }
  };

  const postAssignment = async () => {
    if (!asg.title.trim()) return;
    setSavingAsg(true);
    try {
      const res = await fetch("/api/portal/assignments", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(asg),
      });
      const d = await res.json();
      if (!d.success) throw new Error(d.error || "Failed");
      setAsg({ class: classes[0] || "", title: "", description: "", dueDate: "" });
      reload();
    } catch (e: any) {
      alert(e.message);
    } finally {
      setSavingAsg(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Teacher hero */}
      <div className="rounded-2xl bg-gradient-to-br from-[oklch(0.24_0.05_250)] to-[oklch(0.28_0.06_240)] text-white p-6 relative overflow-hidden">
        <div className="absolute -top-16 -right-16 w-64 h-64 rounded-full bg-emerald-400/10 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-4 relative">
          <div>
            <p className="text-xs text-white/60 uppercase tracking-wider font-semibold">Teacher portal</p>
            <h2 className="text-2xl font-bold mt-1">Welcome, {data.teacher?.name || data.user.name}</h2>
            <p className="text-sm text-white/70 mt-1">
              {data.teacher?.designation ? `${data.teacher.designation} · ` : ""}
              {classes.length > 0 ? `Classes: ${classes.join(", ")}` : "No classes assigned yet"}
            </p>
          </div>
          <div className="flex items-center gap-6">
            <div className="text-center">
              <p className="text-2xl font-bold">{students.length}</p>
              <p className="text-[10px] text-white/60 uppercase tracking-wide font-semibold">My students</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-emerald-300">{data.attendanceStats?.todayMarked || 0}</p>
              <p className="text-[10px] text-white/60 uppercase tracking-wide font-semibold">Marked today</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2">
        {([
          ["attendance", "Take attendance", ClipboardCheck],
          ["marks", "Enter marks", FileText],
          ["assignments", "Homework", BookOpen],
        ] as const).map(([key, label, Icon]) => (
          <button key={key} onClick={() => setTab(key)}
            className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${tab === key ? "bg-primary text-primary-foreground shadow-md shadow-primary/20" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}>
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>

      {/* Class filter */}
      {classes.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] text-muted-foreground font-medium">Class:</span>
          {["all", ...classes].map(c => (
            <button key={c} onClick={() => setClsFilter(c)}
              className={`h-7 px-3 rounded-full text-[11px] font-semibold transition-colors ${clsFilter === c ? "bg-primary/10 text-primary" : "bg-muted/50 text-muted-foreground hover:text-foreground"}`}>
              {c === "all" ? "All classes" : c}
            </button>
          ))}
        </div>
      )}

      {tab === "attendance" && (
        <section className="rounded-2xl border border-border/40 bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <input type="date" value={attDate} onChange={e => setAttDate(e.target.value)}
                className="h-10 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/25" />
              <button onClick={() => markAll("Present")} className="h-9 px-3 rounded-lg bg-emerald-500/10 text-emerald-600 text-[11px] font-bold hover:bg-emerald-500/20">All present</button>
            </div>
            <button onClick={saveAttendance} disabled={savingAtt || Object.keys(attStatus).length === 0}
              className="h-10 px-5 rounded-xl bg-primary text-primary-foreground text-xs font-bold inline-flex items-center gap-2 disabled:opacity-50 shadow-md shadow-primary/20">
              {savingAtt ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save attendance ({Object.keys(attStatus).length})
            </button>
          </div>
          <div className="mt-4 divide-y divide-border/30">
            {shown.map(s => (
              <div key={s.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold">{s.name}</p>
                  <p className="text-[10px] text-muted-foreground">{s.class}{s.section ? `-${s.section}` : ""} · Roll #{s.rollNo}</p>
                </div>
                <div className="flex items-center gap-1">
                  {(["Present", "Absent", "Late", "Leave"] as const).map(st => (
                    <button key={st} onClick={() => setAttStatus(m => ({ ...m, [s.id]: st }))}
                      className={`h-7 px-2.5 rounded-lg text-[10px] font-bold transition-colors ${attStatus[s.id] === st ? STATUS_COLORS[st] + " ring-1 ring-current" : "bg-muted/40 text-muted-foreground hover:text-foreground"}`}>
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {shown.length === 0 && <p className="py-8 text-center text-xs text-muted-foreground">No students in this class yet.</p>}
          </div>
        </section>
      )}

      {tab === "marks" && (
        <section className="rounded-2xl border border-border/40 bg-card p-5">
          <div className="flex flex-wrap items-center gap-3">
            <select value={examId} onChange={e => setExamId(e.target.value)} className="h-10 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/25">
              <option value="">Select exam…</option>
              {data.exams?.map(ex => <option key={ex.id} value={ex.id}>{ex.name}</option>)}
            </select>
            {data.teacher?.subjects?.length ? (
              <select value={subject} onChange={e => setSubject(e.target.value)} className="h-10 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/25">
                {data.teacher.subjects.map(s => <option key={s} value={s}>{s}</option>)}
                {!data.teacher.subjects.includes(subject) && subject && <option value={subject}>{subject}</option>}
              </select>
            ) : (
              <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject name"
                className="h-10 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/25" />
            )}
            <span className="text-[11px] text-muted-foreground">out of 100</span>
            <button onClick={saveMarks} disabled={savingMarks || !examId || !subject || Object.keys(marksInput).length === 0}
              className="ml-auto h-10 px-5 rounded-xl bg-primary text-primary-foreground text-xs font-bold inline-flex items-center gap-2 disabled:opacity-50 shadow-md shadow-primary/20">
              {savingMarks ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save marks
            </button>
          </div>
          {data.exams?.length === 0 && (
            <div className="mt-4 rounded-xl bg-amber-500/10 text-amber-700 text-xs font-medium px-3.5 py-2.5 inline-flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5" /> No exams created yet — ask the admin to create one in the Examinations module.
            </div>
          )}
          <div className="mt-4 divide-y divide-border/30 max-h-[420px] overflow-y-auto">
            {shown.map(s => (
              <div key={s.id} className="py-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold truncate">{s.name}</p>
                  <p className="text-[10px] text-muted-foreground">{s.class}{s.section ? `-${s.section}` : ""} · Roll #{s.rollNo}</p>
                </div>
                <input
                  type="number" min={0} max={100} placeholder="—"
                  value={marksInput[s.id] ?? ""}
                  onChange={e => setMarksInput(m => ({ ...m, [s.id]: e.target.value }))}
                  className="w-20 h-9 rounded-lg border border-border bg-background px-2 text-sm text-center tabular-nums outline-none focus:ring-2 focus:ring-primary/25"
                />
              </div>
            ))}
            {shown.length === 0 && <p className="py-8 text-center text-xs text-muted-foreground">No students in this class yet.</p>}
          </div>
        </section>
      )}

      {tab === "assignments" && (
        <div className="grid lg:grid-cols-2 gap-5">
          <section className="rounded-2xl border border-border/40 bg-card p-5">
            <h3 className="text-sm font-bold">Post homework</h3>
            <div className="mt-4 space-y-3">
              <input value={asg.title} onChange={e => setAsg(a => ({ ...a, title: e.target.value }))} placeholder="Title — e.g. Chapter 4 exercises"
                className="w-full h-10 rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:ring-2 focus:ring-primary/25" />
              <textarea value={asg.description} onChange={e => setAsg(a => ({ ...a, description: e.target.value }))} rows={3} placeholder="Details (optional)"
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary/25 resize-none" />
              <div className="flex gap-3">
                <select value={asg.class} onChange={e => setAsg(a => ({ ...a, class: e.target.value }))}
                  className="h-10 flex-1 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/25">
                  {classes.map(c => <option key={c} value={c}>{c}</option>)}
                  {classes.length === 0 && <option value="">All classes</option>}
                </select>
                <input type="date" value={asg.dueDate} onChange={e => setAsg(a => ({ ...a, dueDate: e.target.value }))}
                  className="h-10 flex-1 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/25" />
              </div>
              <button onClick={postAssignment} disabled={savingAsg}
                className="w-full h-10 rounded-xl bg-primary text-primary-foreground text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 shadow-md shadow-primary/20">
                {savingAsg ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Post to class
              </button>
            </div>
          </section>
          <section className="rounded-2xl border border-border/40 bg-card p-5">
            <h3 className="text-sm font-bold">Posted homework</h3>
            <div className="mt-4 space-y-2.5 max-h-80 overflow-y-auto">
              {(data.assignments || []).map(a => (
                <div key={a.id} className="rounded-xl border border-border/40 bg-background p-3.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[13px] font-semibold">{a.title}</p>
                    {a.dueDate && <span className="text-[10px] font-bold text-amber-600 bg-amber-500/10 rounded-full px-2 py-0.5">Due {fmtDate(a.dueDate)}</span>}
                  </div>
                  {a.description && <p className="text-xs text-muted-foreground mt-1">{a.description}</p>}
                  <p className="text-[10px] text-muted-foreground/70 mt-1.5">{a.class}{a.teacher ? ` · by ${a.teacher}` : ""}</p>
                </div>
              ))}
              {(data.assignments || []).length === 0 && <p className="text-xs text-muted-foreground py-8 text-center">Nothing posted yet.</p>}
            </div>
          </section>
        </div>
      )}

      <NoticesCard notices={data.notices} />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// Portal page
// ═══════════════════════════════════════════════════════════════
export default function PortalPage() {
  const [auth, setAuth] = useState<"checking" | "ok" | "denied">("checking");
  const [data, setData] = useState<PortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [childIdx, setChildIdx] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/portal/overview");
      if (res.status === 401) { window.location.href = "/login"; return; }
      if (res.status === 403) {
        const d = await res.json().catch(() => ({}));
        if (String(d.error || "").includes("portal is for")) { window.location.href = "/school"; return; }
        throw new Error(d.error || "Access denied");
      }
      const d = await res.json();
      if (!d.success) throw new Error(d.error || "Failed to load portal");
      setData(d);
    } catch (e: any) {
      setError(e?.message || "Failed to load portal");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isTauri()) {
      // Desktop build has no web session — portals are a web feature.
      setAuth("denied");
      return;
    }
    (async () => {
      try {
        const res = await fetch("/api/auth/me");
        const d = await res.json();
        if (!d?.user) { window.location.href = "/login"; return; }
        if (d.user.role === "saas_admin") { window.location.href = "/saas-admin"; return; }
        if (["admin", "accountant"].includes(d.user.role)) { window.location.href = "/school"; return; }
        setAuth("ok");
        load();
      } catch {
        window.location.href = "/login";
      }
    })();
  }, [load]);

  const signOut = async () => {
    try { await fetch("/api/auth/logout", { method: "POST" }); } catch {}
    window.location.href = "/login";
  };

  if (auth === "denied") {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="rounded-2xl border border-border/50 bg-card p-8 text-center max-w-md">
          <Laptop className="w-10 h-10 text-primary mx-auto mb-4" />
          <h1 className="text-lg font-bold">Portals run on the web</h1>
          <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
            Teacher, student and parent portals need an internet connection. The desktop app is the school admin workspace — it works fully offline.
          </p>
          <a href="/school" className="mt-5 h-10 px-5 inline-flex items-center rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition">Open school app</a>
        </div>
      </div>
    );
  }

  if (auth === "checking") {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-primary/60 animate-pulse" />
          <p className="text-xs text-muted-foreground">Loading your portal…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[oklch(0.985_0.002_247)]">
      {/* Top bar */}
      <header className="sticky top-0 z-40 border-b border-border/40 bg-background/85 backdrop-blur-lg">
        <div className="max-w-6xl mx-auto px-5 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center">
              <GraduationCap className="w-4.5 h-4.5 text-white" />
            </div>
            <div className="leading-none">
              <span className="font-bold text-sm">EduDesk Portal</span>
              <p className="text-[10px] text-muted-foreground mt-0.5">{data?.school || ""}</p>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground hidden sm:block">{data?.user?.name}</span>
            <button onClick={signOut} className="h-8 px-3 rounded-lg border border-border text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/40 transition inline-flex items-center gap-1.5">
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 py-7">
        {loading ? (
          <div className="py-24 flex flex-col items-center gap-3">
            <Loader2 className="w-6 h-6 text-primary animate-spin" />
            <p className="text-xs text-muted-foreground">Loading your dashboard…</p>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-8 text-center max-w-md mx-auto">
            <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-3" />
            <p className="text-sm font-semibold">Could not load the portal</p>
            <p className="text-xs text-muted-foreground mt-1.5">{error}</p>
            <button onClick={load} className="mt-4 h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5" /> Try again
            </button>
          </div>
        ) : data?.role === "teacher" ? (
          <TeacherWorkspace data={data} reload={load} />
        ) : data?.role === "parent" ? (
          <div className="space-y-5">
            {/* Child selector */}
            {(data.children?.length || 0) > 1 && (
              <div className="flex items-center gap-2 flex-wrap">
                {data.children!.map((c, i) => (
                  <button key={c.student?.id || i} onClick={() => setChildIdx(i)}
                    className={`h-9 px-4 rounded-xl text-xs font-semibold transition-colors ${childIdx === i ? "bg-primary text-primary-foreground shadow-md shadow-primary/20" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}>
                    {c.student?.name || `Child ${i + 1}`} · {c.student?.class}
                  </button>
                ))}
              </div>
            )}
            {data.children?.[childIdx] ? <StudentView data={data.children[childIdx]} /> : (
              <div className="rounded-2xl border border-dashed border-border/60 bg-card p-10 text-center text-sm text-muted-foreground">
                No children linked to your account yet — the school office can link them in a few seconds.
              </div>
            )}
            <NoticesCard notices={data.notices} />
          </div>
        ) : data ? (
          <div className="space-y-5">
            <StudentView data={{ student: (data as any).student, attendance: (data as any).attendance, marks: (data as any).marks, fees: (data as any).fees, assignments: (data as any).assignments }} />
            <NoticesCard notices={data.notices} />
          </div>
        ) : null}
      </main>
    </div>
  );
}
