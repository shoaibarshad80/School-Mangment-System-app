"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, UserPlus, Trash2, Users } from "lucide-react";

// ═══════════════════════════════════════════════════════════════
// AccountsManager — create & manage portal logins for one school.
// SaaS owner links each account to a real person record (student /
// teacher) so the portal shows exactly that person's data.
// ═══════════════════════════════════════════════════════════════

interface DirUser { id: string; email: string; name: string; role: string; status: string; linked_id: string | null; linked_ids: string | null; created_at: string }
interface Person { id: string; name: string; label: string }

const ROLE_STYLES: Record<string, string> = {
  admin: "bg-primary/10 text-primary",
  accountant: "bg-sky-500/10 text-sky-600",
  teacher: "bg-emerald-500/10 text-emerald-600",
  student: "bg-violet-500/10 text-violet-600",
  parent: "bg-amber-500/10 text-amber-600",
};

export function AccountsManager({ tenantId }: { tenantId: string }) {
  const [users, setUsers] = useState<DirUser[]>([]);
  const [students, setStudents] = useState<Person[]>([]);
  const [teachers, setTeachers] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [form, setForm] = useState({ role: "teacher", email: "", password: "", name: "", linkedId: "" });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/saas-admin/tenants/${tenantId}/directory`);
      const data = await res.json();
      if (data?.success) {
        setUsers(data.users || []);
        setStudents((data.students || []).map((s: any) => ({ id: s.id, name: s.name, label: `${s.name} — ${s.class}${s.section ? "-" + s.section : ""}` })));
        setTeachers((data.teachers || []).map((t: any) => ({ id: t.id, name: t.name, label: t.designation ? `${t.name} (${t.designation})` : t.name })));
      }
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => { load(); }, [load]);

  const create = async () => {
    setError(null); setOk(null);
    if (!form.email.trim() || form.password.length < 6) {
      setError("Email and a 6+ character password are required.");
      return;
    }
    if ((form.role === "teacher" || form.role === "student") && !form.linkedId && students.length + teachers.length > 0) {
      setError("Pick the person this account belongs to (or clear the field on purpose).");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/saas-admin/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId, role: form.role, email: form.email, password: form.password,
          name: form.name, linkedId: form.role === "parent" ? null : (form.linkedId || null),
          linkedIds: form.role === "parent" && form.linkedId ? [form.linkedId] : null,
        }),
      });
      const data = await res.json();
      if (!data.success) { setError(data.error || "Failed to create account"); return; }
      setOk(`${form.role} account created for ${form.email}`);
      setForm(f => ({ ...f, email: "", password: "", name: "", linkedId: "" }));
      await load();
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string, email: string) => {
    if (!window.confirm(`Delete the account ${email}? Their login stops working immediately.`)) return;
    await fetch(`/api/saas-admin/accounts?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await load();
  };

  const linkOptions = form.role === "teacher" ? teachers : form.role === "student" ? students : form.role === "parent" ? students : [];

  return (
    <section className="bg-card rounded-2xl border border-border/40 p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold flex items-center gap-2"><Users className="w-4 h-4 text-primary" /> Portal accounts</h3>
        <span className="text-[11px] text-muted-foreground">{users.length} account{users.length === 1 ? "" : "s"}</span>
      </div>

      {/* Create form */}
      <div className="mt-4 grid grid-cols-2 md:grid-cols-3 gap-2.5">
        <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value, linkedId: "" }))}
          className="h-10 rounded-xl border border-border bg-background px-2.5 text-xs outline-none focus:ring-2 focus:ring-primary/25">
          {["teacher", "student", "parent", "accountant", "admin"].map(r => <option key={r} value={r}>{r}</option>)}
        </select>
        <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Full name"
          className="h-10 rounded-xl border border-border bg-background px-3 text-xs outline-none focus:ring-2 focus:ring-primary/25" />
        <input value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="login email" type="email"
          className="h-10 rounded-xl border border-border bg-background px-3 text-xs outline-none focus:ring-2 focus:ring-primary/25" />
        <input value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} placeholder="password (6+)"
          className="h-10 rounded-xl border border-border bg-background px-3 text-xs outline-none focus:ring-2 focus:ring-primary/25" />
        <select value={form.linkedId} onChange={e => setForm(f => ({ ...f, linkedId: e.target.value }))}
          className="h-10 rounded-xl border border-border bg-background px-2.5 text-xs outline-none focus:ring-2 focus:ring-primary/25 disabled:opacity-50"
          disabled={linkOptions.length === 0}>
          <option value="">{form.role === "parent" ? "Link child…" : "Link person…"}</option>
          {linkOptions.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <button onClick={create} disabled={busy}
          className="h-10 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-60 inline-flex items-center justify-center gap-1.5">
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />} Create
        </button>
      </div>
      {error && <div className="mt-2.5 text-xs font-medium text-red-600 bg-red-500/10 rounded-lg px-3 py-2">{error}</div>}
      {ok && <div className="mt-2.5 text-xs font-medium text-emerald-600 bg-emerald-500/10 rounded-lg px-3 py-2">{ok}</div>}

      {/* Accounts table */}
      <div className="mt-5 overflow-x-auto">
        {loading ? (
          <div className="py-6 flex items-center justify-center text-muted-foreground gap-2 text-xs"><Loader2 className="w-4 h-4 animate-spin" /> Loading accounts…</div>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border/40 text-[10px] uppercase text-muted-foreground">
                <th className="text-left py-2 font-medium">User</th>
                <th className="text-left py-2 font-medium">Role</th>
                <th className="text-left py-2 font-medium">Linked to</th>
                <th className="text-right py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => {
                let linkedName = "";
                if (u.linked_id) {
                  const s = students.find(p => p.id === u.linked_id);
                  const t = teachers.find(p => p.id === u.linked_id);
                  linkedName = s?.name || t?.name || u.linked_id;
                }
                if (u.linked_ids) {
                  try {
                    const ids = JSON.parse(u.linked_ids);
                    const names = ids.map((id: string) => students.find(p => p.id === id)?.name).filter(Boolean);
                    linkedName = names.length ? `child: ${names.join(", ")}` : "";
                  } catch {}
                }
                return (
                  <tr key={u.id} className="border-b border-border/20">
                    <td className="py-2.5">
                      <p className="font-semibold">{u.name}</p>
                      <p className="text-[10px] text-muted-foreground">{u.email}</p>
                    </td>
                    <td className="py-2.5">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${ROLE_STYLES[u.role] || "bg-muted"}`}>{u.role}</span>
                    </td>
                    <td className="py-2.5 text-muted-foreground">{linkedName || <span className="text-muted-foreground/50">—</span>}</td>
                    <td className="py-2.5 text-right">
                      <button onClick={() => remove(u.id, u.email)} className="text-muted-foreground/50 hover:text-red-600 transition-colors p-1.5" title="Delete account">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {users.length === 0 && (
                <tr><td colSpan={4} className="py-6 text-center text-muted-foreground">No accounts yet — create the first login above.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>
      <p className="mt-3 text-[10px] text-muted-foreground leading-relaxed">
        Portal logins sign in at <b>/login</b> and see exactly their linked person's data (attendance, marks, fees, notices).
      </p>
    </section>
  );
}
