// ═══════════════════════════════════════════════════════════════
// /api/saas-admin/accounts — portal account management (SaaS owner)
//   GET  ?tenantId=… → users of one school
//   POST { tenantId, role, email, password, name, linkedId?, linkedIds? }
//        → create teacher / student / parent / accountant / admin login
//   DELETE ?id=… → remove an account (and its sessions)
// Requires saas_admin session.
// ═══════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { requireSaasAdmin } from "@/lib/auth";
import { hashPassword } from "@/lib/password";

export const dynamic = "force-dynamic";

const ROLES = ["admin", "accountant", "teacher", "student", "parent"];

export async function GET(req: NextRequest) {
  if (!(await requireSaasAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tenantId = new URL(req.url).searchParams.get("tenantId");
  if (!tenantId) return NextResponse.json({ error: "tenantId required" }, { status: 400 });
  try {
    const users = getDb().prepare(`
      SELECT id, email, name, role, status, linked_id, linked_ids, created_at
      FROM users WHERE tenant_id = ? ORDER BY created_at DESC
    `).all(tenantId);
    return NextResponse.json({ success: true, users });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireSaasAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { tenantId, role, email, password, name, linkedId, linkedIds } = await req.json();
    if (!tenantId || !ROLES.includes(role)) {
      return NextResponse.json({ success: false, error: "tenantId and a valid role are required" }, { status: 400 });
    }
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      return NextResponse.json({ success: false, error: "Valid email required" }, { status: 400 });
    }
    if (String(password || "").length < 6) {
      return NextResponse.json({ success: false, error: "Password must be at least 6 characters" }, { status: 400 });
    }

    const db = getDb();
    if (db.prepare(`SELECT id FROM users WHERE tenant_id = ? AND email = ?`).get(tenantId, cleanEmail)) {
      return NextResponse.json({ success: false, error: "This email already exists in the school" }, { status: 409 });
    }

    const id = `u_${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    db.prepare(`
      INSERT INTO users (id, tenant_id, email, password_hash, name, role, status, linked_id, linked_ids)
      VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)
    `).run(
      id, tenantId, cleanEmail, hashPassword(String(password)),
      String(name || "").trim().slice(0, 120) || cleanEmail.split("@")[0],
      role,
      linkedId ? String(linkedId) : null,
      Array.isArray(linkedIds) && linkedIds.length ? JSON.stringify(linkedIds) : null
    );

    db.prepare(`INSERT INTO saas_audit_log (id, admin_id, action, tenant_id, details) VALUES (?, ?, 'account_created', ?, ?)`)
      .run(`audit-${Date.now()}-${Math.floor(Math.random()*1e4)}`, admin.id, tenantId,
        JSON.stringify({ role, email: cleanEmail, linkedId: linkedId || null }));

    return NextResponse.json({ success: true, id });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await requireSaasAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  try {
    const db = getDb();
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(id);
    const r = db.prepare(`DELETE FROM users WHERE id = ? AND role != 'saas_admin'`).run(id);
    return NextResponse.json({ success: r.changes > 0 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message }, { status: 500 });
  }
}
