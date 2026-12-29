"use client";

// ═══════════════════════════════════════════════════════════════
// WebsiteModule — edit the school's PUBLIC website (white-label).
//
// Every school on the SaaS gets its own public site at
// /site/<school-slug> — hero, about, programs (live classes),
// faculty (live teachers), public notices, facilities, contact and
// an online-admission button that opens the apply form prefilled
// with this school.
//
// This module edits what visitors see: tagline, motto, about text,
// principal message, contact details, established year, facilities,
// accent colour and whether class fees show publicly.
// Web-only (needs the web backend); on desktop it explains itself.
// ═══════════════════════════════════════════════════════════════

import { useCallback, useEffect, useState } from "react";
import { isTauri } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";
import {
  Globe, Loader2, ExternalLink, Copy, Save, Check, Plus, X, Eye, EyeOff, Landmark,
} from "lucide-react";

interface WebsiteSettings {
  tagline: string;
  motto: string;
  about: string;
  principalMessage: string;
  principalName: string;
  phone: string;
  email: string;
  address: string;
  established: string;
  facilities: string[];
  accent: string;
  showFees: boolean;
}

const ACCENT_OPTIONS = [
  { key: "indigo", label: "Indigo", swatch: "bg-indigo-500" },
  { key: "emerald", label: "Emerald", swatch: "bg-emerald-500" },
  { key: "sky", label: "Sky", swatch: "bg-sky-500" },
  { key: "rose", label: "Rose", swatch: "bg-rose-500" },
  { key: "amber", label: "Amber", swatch: "bg-amber-500" },
  { key: "violet", label: "Violet", swatch: "bg-violet-500" },
];

const inputCls = "mt-1.5 w-full h-11 rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 transition";
const areaCls = "mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 transition resize-none";

export function WebsiteModule() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<WebsiteSettings | null>(null);
  const [publicPath, setPublicPath] = useState("/site/demo-school");
  const [schoolName, setSchoolName] = useState("");
  const [copied, setCopied] = useState(false);
  const [newFacility, setNewFacility] = useState("");
  const isDesktop = typeof window !== "undefined" && isTauri();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/school/website");
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.error) throw new Error(data?.error || `Failed to load (${res.status})`);
      setSettings(data.settings);
      setPublicPath(data.publicPath || "/site/demo-school");
      setSchoolName(data.schoolName || "");
    } catch (e: any) {
      setError(e?.message || "Failed to load website settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!settings) return;
    setBusy(true);
    try {
      const res = await fetch("/api/school/website", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.error) throw new Error(data?.error || `Save failed (${res.status})`);
      setSettings(data.settings);
      toast({ title: "Website updated", description: "Changes are live on your public site." });
    } catch (e: any) {
      toast({ title: "Save failed", description: e?.message || "Something went wrong", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const set = <K extends keyof WebsiteSettings>(k: K, v: WebsiteSettings[K]) =>
    setSettings(s => (s ? { ...s, [k]: v } : s));

  const addFacility = () => {
    const v = newFacility.trim();
    if (!v || !settings) return;
    if (settings.facilities.includes(v)) { setNewFacility(""); return; }
    set("facilities", [...settings.facilities, v].slice(0, 12));
    setNewFacility("");
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + publicPath);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  if (isDesktop) {
    return (
      <div className="flex items-center justify-center min-h-[55vh]">
        <div className="text-center max-w-md">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 mx-auto flex items-center justify-center ring-1 ring-primary/20">
            <Globe className="w-8 h-8 text-primary" />
          </div>
          <h2 className="mt-4 text-lg font-bold">Public website is a web feature</h2>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
            Your school's public website and its settings live on the web version of EduDesk.
            Open the online app to edit the site parents see before applying.
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[55vh] text-muted-foreground gap-2 text-sm">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading website settings…
      </div>
    );
  }

  if (error || !settings) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-600">
        {error || "Website settings unavailable"} — make sure you are signed in on the web app.
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-4xl">
      {/* ─── Header card: public link ─── */}
      <div className="rounded-2xl border border-border/50 bg-gradient-to-br from-primary/5 to-emerald-500/5 p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Globe className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="font-bold">Your school website</h2>
                <p className="text-xs text-muted-foreground">
                  Everything here is what parents see at <code className="text-[11px] bg-muted rounded px-1.5 py-0.5">{publicPath}</code>
                </p>
              </div>
            </div>
            <p className="mt-3 text-[13px] text-muted-foreground leading-relaxed max-w-xl">
              Visitors can read about the school, see your classes and teachers, check latest updates
              and apply online — applications land in <b className="text-foreground">Online Admissions</b>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={copyLink}
              className="h-9 px-3 inline-flex items-center gap-1.5 rounded-xl border border-border bg-card text-xs font-semibold hover:bg-muted/40 transition"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Copy link"}
            </button>
            <a
              href={publicPath}
              target="_blank"
              rel="noreferrer"
              className="h-9 px-4 inline-flex items-center gap-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition shadow-md shadow-primary/20"
            >
              <ExternalLink className="w-3.5 h-3.5" /> View public site
            </a>
          </div>
        </div>
      </div>

      {/* ─── Identity ─── */}
      <section className="rounded-2xl border border-border/50 bg-card p-5 md:p-6">
        <h3 className="text-sm font-semibold mb-4">School identity</h3>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="text-xs font-medium text-muted-foreground">Hero tagline</label>
            <input value={settings.tagline} onChange={e => set("tagline", e.target.value)} className={inputCls} placeholder="One line under your school name" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Motto (short)</label>
            <input value={settings.motto} onChange={e => set("motto", e.target.value)} className={inputCls} placeholder="Learn · Lead · Serve" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Established year</label>
            <input value={settings.established} onChange={e => set("established", e.target.value)} className={inputCls} placeholder="e.g. 1998 (optional)" />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs font-medium text-muted-foreground">About the school</label>
            <textarea rows={4} value={settings.about} onChange={e => set("about", e.target.value)} className={areaCls} placeholder="Tell families what makes your school special…" />
          </div>
        </div>
      </section>

      {/* ─── Principal message ─── */}
      <section className="rounded-2xl border border-border/50 bg-card p-5 md:p-6">
        <h3 className="text-sm font-semibold mb-4">Principal's message</h3>
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Signed as</label>
            <input value={settings.principalName} onChange={e => set("principalName", e.target.value)} className={inputCls} placeholder="e.g. Mrs. Sadia Ahmed" />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs font-medium text-muted-foreground">Message</label>
            <textarea rows={3} value={settings.principalMessage} onChange={e => set("principalMessage", e.target.value)} className={areaCls} placeholder="A warm welcome from the principal…" />
          </div>
        </div>
      </section>

      {/* ─── Contact ─── */}
      <section className="rounded-2xl border border-border/50 bg-card p-5 md:p-6">
        <h3 className="text-sm font-semibold mb-4">Contact details (shown in footer)</h3>
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Phone</label>
            <input value={settings.phone} onChange={e => set("phone", e.target.value)} className={inputCls} placeholder="+92 300 1234567" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Email</label>
            <input value={settings.email} onChange={e => set("email", e.target.value)} className={inputCls} placeholder="info@yourschool.edu" />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs font-medium text-muted-foreground">Address</label>
            <input value={settings.address} onChange={e => set("address", e.target.value)} className={inputCls} placeholder="Street, area, city" />
          </div>
        </div>
      </section>

      {/* ─── Facilities ─── */}
      <section className="rounded-2xl border border-border/50 bg-card p-5 md:p-6">
        <h3 className="text-sm font-semibold mb-4">Facilities (max 12)</h3>
        <div className="flex flex-wrap gap-2">
          {settings.facilities.map(f => (
            <span key={f} className="inline-flex items-center gap-1.5 text-xs font-medium rounded-full bg-primary/10 text-primary pl-3 pr-1.5 py-1.5">
              {f}
              <button
                onClick={() => set("facilities", settings.facilities.filter(x => x !== f))}
                className="w-5 h-5 rounded-full hover:bg-primary/20 flex items-center justify-center"
                aria-label={`Remove ${f}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          {settings.facilities.length === 0 && (
            <p className="text-xs text-muted-foreground">No facilities added yet.</p>
          )}
        </div>
        <div className="mt-3 flex gap-2 max-w-md">
          <input
            value={newFacility}
            onChange={e => setNewFacility(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addFacility(); } }}
            className="flex-1 h-10 rounded-xl border border-border bg-background px-3.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40"
            placeholder="e.g. Science Lab, Transport, Library"
          />
          <button
            onClick={addFacility}
            className="h-10 px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-border bg-card text-xs font-semibold hover:bg-muted/40 transition"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
      </section>

      {/* ─── Appearance ─── */}
      <section className="rounded-2xl border border-border/50 bg-card p-5 md:p-6">
        <h3 className="text-sm font-semibold mb-4">Look &amp; feel</h3>
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Website accent colour</label>
            <div className="mt-2 flex flex-wrap gap-2">
              {ACCENT_OPTIONS.map(a => (
                <button
                  key={a.key}
                  onClick={() => set("accent", a.key)}
                  className={`inline-flex items-center gap-2 h-9 px-3 rounded-xl border text-xs font-semibold transition ${settings.accent === a.key ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground hover:bg-muted/40"}`}
                >
                  <span className={`w-3.5 h-3.5 rounded-full ${a.swatch}`} />
                  {a.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Class fees on the public site</label>
            <button
              onClick={() => set("showFees", !settings.showFees)}
              className={`mt-2 h-11 w-full md:w-64 px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 transition ${settings.showFees ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600" : "border-border bg-background text-muted-foreground hover:bg-muted/40"}`}
            >
              {settings.showFees ? <><Eye className="w-4 h-4" /> Fees visible publicly</> : <><EyeOff className="w-4 h-4" /> Fees hidden</>}
            </button>
            <p className="mt-1.5 text-[11px] text-muted-foreground">Fees come from your Classes module — update them there.</p>
          </div>
        </div>
      </section>

      {/* ─── Save bar ─── */}
      <div className="sticky bottom-4 rounded-2xl border border-border/60 bg-card/95 backdrop-blur p-4 shadow-2xl shadow-black/10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground min-w-0">
          <Landmark className="w-4 h-4 shrink-0 text-primary" />
          <span className="truncate">Changes go live on {schoolName ? <b className="text-foreground">{schoolName}</b> : "your public site"} immediately.</span>
        </div>
        <button
          onClick={save}
          disabled={busy}
          className="h-10 px-5 inline-flex items-center gap-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition shadow-lg shadow-primary/25 disabled:opacity-60"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save &amp; publish
        </button>
      </div>
    </div>
  );
}
