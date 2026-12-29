"use client";

// ═══════════════════════════════════════════════════════════════
// Admissions + Notices modules for the school admin panel.
//
// AdmissionsModule — applications submitted from the school's public
//   /apply page; Accept instantly enrolls the student (with first
//   month's fee due), Reject/Review are one tap.
// NoticesModule — publish notices to portals (all/teachers/students/
//   parents); they appear on every role's portal dashboard.
// ═══════════════════════════════════════════════════════════════

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAppStore } from "@/lib/sms-store";
import { useToast } from "@/hooks/use-toast";
import {
  ClipboardList, Loader2, Check, X, Eye, Phone, Calendar,
  Megaphone, Trash2, Send, Info,
} from "lucide-react";

// ─── Shared status pill ───
const STATUS_STYLES: Record<string, string> = {
  new: "bg-amber-500/10 text-amber-600",
  reviewed: "bg-sky-500/10 text-sky-600",
  accepted: "bg-emerald-500/10 text-emerald-600",
  rejected: "bg-red-500/10 text-red-600",
};

function useSchoolApi() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const getJson = useCallback(async (url: string) => {
    const res = await fetch(url);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.error) throw new Error(data?.error || `Request failed (${res.status})`);
    return data;
  }, []);

  const postJson = useCallback(async (url: string, body: any) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.error) throw new Error(data?.error || `Request failed (${res.status})`);
    return data;
  }, []);

  const handleError = useCallback((e: any) => {
    const msg = e?.message || "Something went wrong";
    setError(msg);
    toast({ title: "Action failed", description: msg, variant: "destructive" });
  }, [toast]);

  return { loading, setLoading, error, setError, getJson, postJson, handleError };
}

// ═══════════════════════════════════════════════════════════════
// Admissions module
// ═══════════════════════════════════════════════════════════════
interface Application {
  id: string; student_name: string; class_applied: string; gender: string | null;
  dob: string | null; guardian_name: string; guardian_phone: string; guardian_email: string | null;
  address: string | null; previous_school: string | null; notes: string | null;
  status: string; created_at: string;
}

export function AdmissionsModule() {
  const { loadFromDatabase } = useAppStore();
  const { toast } = useToast();
  const { loading, setLoading, getJson, postJson, handleError } = useSchoolApi();
  const [apps, setApps] = useState<Application[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "new" | "reviewed" | "accepted" | "rejected">("all");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getJson("/api/school/applications");
      setApps(data.applications || []);
    } catch (e) {
      setApps([]);
      handleError(e);
    } finally {
      setLoading(false);
    }
  }, [getJson, handleError]);

  useEffect(() => { load(); }, [load]);

  const decide = async (id: string, decision: "accepted" | "rejected" | "reviewed") => {
    setBusyId(id);
    try {
      const data = await postJson("/api/school/applications", { id, decision });
      if (decision === "accepted" && data?.enrolledStudentId) {
        // Refresh the store so the new student appears everywhere at once
        await loadFromDatabase();
        toast({ title: "Student enrolled", description: "The student was added to your Students module with the first month's fee due." });
      } else {
        toast({ title: decision === "rejected" ? "Application rejected" : "Marked as reviewed" });
      }
      await load();
    } catch (e) {
      handleError(e);
    } finally {
      setBusyId(null);
    }
  };

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: apps.length, new: 0, reviewed: 0, accepted: 0, rejected: 0 };
    apps.forEach(a => { c[a.status] = (c[a.status] || 0) + 1; });
    return c;
  }, [apps]);

  const shown = filter === "all" ? apps : apps.filter(a => a.status === filter);

  return (
    <div className="space-y-4">
      {/* Header + filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center">
            <ClipboardList className="w-5 h-5 text-amber-600" />
          </div>
          <div>
            <h3 className="font-bold text-foreground">Online Admissions</h3>
            <p className="text-xs text-muted-foreground">Applications from your public admission page</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase">
          {(["all", "new", "reviewed", "accepted", "rejected"] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`rounded-full px-2.5 py-1.5 transition-colors ${filter === f ? "bg-primary text-primary-foreground" : STATUS_STYLES[f] || "bg-muted text-muted-foreground"} ${filter === f ? "" : "hover:brightness-95"}`}>
              {f} ({counts[f] || 0})
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center text-muted-foreground gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading applications…
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/60 bg-card py-16 text-center">
          <ClipboardList className="w-9 h-9 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-sm font-medium">No {filter === "all" ? "" : filter} applications</p>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto leading-relaxed">
            Share your school's <b>/apply</b> page link with parents — every submission lands here instantly.
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {shown.map(a => (
            <div key={a.id} className="rounded-2xl border border-border/40 bg-card p-4 hover:shadow-md transition-shadow">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-[15px]">{a.student_name}</p>
                    <span className={`text-[10px] font-bold uppercase rounded-full px-2 py-0.5 ${STATUS_STYLES[a.status] || "bg-muted"}`}>{a.status}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Applying for <b className="text-foreground">{a.class_applied}</b>
                    {a.gender ? ` · ${a.gender}` : ""}
                    {a.previous_school ? ` · from ${a.previous_school}` : ""}
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><Phone className="w-3 h-3" /> {a.guardian_name} · {a.guardian_phone}</span>
                    <span className="inline-flex items-center gap-1"><Calendar className="w-3 h-3" /> {new Date(a.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
                    <span className="text-[10px] text-muted-foreground/60">{a.id}</span>
                  </div>
                  {a.notes && (
                    <p className="mt-2 text-[11px] text-muted-foreground bg-muted/40 rounded-lg px-2.5 py-1.5 inline-block">{a.notes}</p>
                  )}
                </div>
                {a.status !== "accepted" && a.status !== "rejected" && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {a.status === "new" && (
                      <button onClick={() => decide(a.id, "reviewed")} disabled={busyId === a.id}
                        className="h-8 w-8 rounded-lg bg-muted/60 text-muted-foreground hover:bg-muted transition flex items-center justify-center disabled:opacity-50" title="Mark reviewed">
                        {busyId === a.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    )}
                    <button onClick={() => decide(a.id, "accepted")} disabled={busyId === a.id}
                      className="h-8 px-3 rounded-lg bg-emerald-500/10 text-emerald-600 text-[11px] font-bold hover:bg-emerald-500/20 transition flex items-center gap-1.5 disabled:opacity-50">
                      {busyId === a.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Accept &amp; enroll
                    </button>
                    <button onClick={() => decide(a.id, "rejected")} disabled={busyId === a.id}
                      className="h-8 px-3 rounded-lg bg-red-500/10 text-red-600 text-[11px] font-bold hover:bg-red-500/20 transition flex items-center gap-1.5 disabled:opacity-50">
                      <X className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-start gap-2 text-[11px] text-muted-foreground bg-muted/30 rounded-xl px-3.5 py-2.5">
        <Info className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
        Accepting enrolls the student into the Students module immediately — their first month's fee is marked outstanding and they appear in Fee Collection right away.
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// Notices module
// ═══════════════════════════════════════════════════════════════
interface Notice { id: string; title: string; body: string; audience: string; created_by: string; created_at: string }

const AUDIENCE_STYLES: Record<string, string> = {
  all: "bg-primary/10 text-primary",
  teachers: "bg-emerald-500/10 text-emerald-600",
  students: "bg-violet-500/10 text-violet-600",
  parents: "bg-amber-500/10 text-amber-600",
};

export function NoticesModule() {
  const { toast } = useToast();
  const { loading, setLoading, getJson, postJson, handleError } = useSchoolApi();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [form, setForm] = useState({ title: "", body: "", audience: "all" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getJson("/api/school/notices");
      setNotices(data.notices || []);
    } catch (e) {
      handleError(e);
    } finally {
      setLoading(false);
    }
  }, [getJson, handleError]);

  useEffect(() => { load(); }, [load]);

  const publish = async () => {
    if (!form.title.trim() || !form.body.trim()) {
      toast({ title: "Missing fields", description: "Title and message are required.", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      await postJson("/api/school/notices", form);
      toast({ title: "Notice published", description: "It is now visible in the selected portals." });
      setForm({ title: "", body: "", audience: "all" });
      await load();
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await fetch(`/api/school/notices?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      toast({ title: "Notice removed" });
      await load();
    } catch (e) {
      handleError(e);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
          <Megaphone className="w-5 h-5 text-primary" />
        </div>
        <div>
          <h3 className="font-bold text-foreground">Notice Board</h3>
          <p className="text-xs text-muted-foreground">Publish announcements to teacher, student and parent portals</p>
        </div>
      </div>

      {/* Composer */}
      <div className="rounded-2xl border border-border/40 bg-card p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
            placeholder="Notice title — e.g. Winter vacations from 24 Dec"
            className="flex-1 h-10 rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:ring-2 focus:ring-primary/25" />
          <select value={form.audience} onChange={e => setForm(f => ({ ...f, audience: e.target.value }))}
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/25 md:w-44">
            <option value="all">Everyone</option>
            <option value="teachers">Teachers only</option>
            <option value="students">Students only</option>
            <option value="parents">Parents only</option>
          </select>
        </div>
        <textarea value={form.body} onChange={e => setForm(f => ({ ...f, body: e.target.value }))} rows={3}
          placeholder="Write the full notice here — dates, instructions, anything important…"
          className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary/25 resize-none" />
        <div className="flex justify-end">
          <button onClick={publish} disabled={busy}
            className="h-10 px-5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition inline-flex items-center gap-2 disabled:opacity-60 shadow-md shadow-primary/20">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Publish notice
          </button>
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="py-12 flex items-center justify-center text-muted-foreground gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading notices…
        </div>
      ) : (
        <div className="grid gap-3">
          {notices.map(n => (
            <div key={n.id} className="rounded-2xl border border-border/40 bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-[15px]">{n.title}</p>
                    <span className={`text-[10px] font-bold uppercase rounded-full px-2 py-0.5 ${AUDIENCE_STYLES[n.audience] || "bg-muted"}`}>
                      {n.audience === "all" ? "everyone" : n.audience}
                    </span>
                  </div>
                  <p className="text-[13px] text-muted-foreground mt-1.5 leading-relaxed whitespace-pre-wrap">{n.body}</p>
                  <p className="text-[10px] text-muted-foreground/70 mt-2">
                    {n.created_by} · {new Date(n.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </p>
                </div>
                <button onClick={() => remove(n.id)} title="Delete notice"
                  className="text-muted-foreground/50 hover:text-red-600 transition-colors p-1.5 shrink-0">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
          {notices.length === 0 && (
            <div className="rounded-2xl border border-dashed border-border/60 bg-card py-12 text-center">
              <Megaphone className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
              <p className="text-xs text-muted-foreground">No notices yet — publish your first announcement above.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
