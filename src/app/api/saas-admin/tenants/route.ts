// POST /api/saas-admin/tenants — onboard a school manually (SaaS owner)
// Body: { name, adminName, adminEmail, password }
// (requires saas_admin session)

import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { requireSaasAdmin } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { seedStarterData } from "@/lib/saas-seed";

export const dynamic = "force-dynamic";

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "school";
}

export async function POST(req: NextRequest) {
  const admin = await requireSaasAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const name = String(body.name || "").trim().slice(0, 120);
    const adminName = String(body.adminName || "").trim().slice(0, 120) || "Principal";
    const adminEmail = String(body.adminEmail || "").trim().toLowerCase().slice(0, 190);
    const password = String(body.password || "");

    if (name.length < 2) return NextResponse.json({ success: false, error: "School name is required" }, { status: 400 });
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adminEmail)) return NextResponse.json({ success: false, error: "Valid admin email required" }, { status: 400 });
    if (password.length < 8) return NextResponse.json({ success: false, error: "Password must be at least 8 characters" }, { status: 400 });

    const db = getDb();
    if (db.prepare(`SELECT id FROM users WHERE email = ?`).get(adminEmail)) {
      return NextResponse.json({ success: false, error: "A user with this email already exists" }, { status: 409 });
    }

    let slug = slugify(name);
    let n = 1;
    while (db.prepare(`SELECT id FROM tenants WHERE slug = ?`).get(slug)) slug = `${slugify(name)}-${n++}`;

    const id = `t_${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    const trialDays = Number((db.prepare(`SELECT trial_days FROM plans WHERE tier = 'trial'`).get() as any)?.trial_days) || 30;
    const trialEnds = new Date(Date.now() + trialDays * 86400_000).toISOString();

    const tx = db.transaction(() => {
      db.prepare(`INSERT INTO tenants (id, name, slug, status, max_users) VALUES (?, ?, ?, 'active', 50)`).run(id, name, slug);
      db.prepare(`INSERT INTO subscriptions (id, tenant_id, plan_tier, status, trial_ends_at) VALUES (?, ?, 'trial', 'trial', ?)`)
        .run(`sub_${id}`, id, trialEnds);
      db.prepare(`INSERT INTO users (id, tenant_id, email, password_hash, name, role, status) VALUES (?, ?, ?, ?, ?, 'admin', 'active')`)
        .run(`u_${id}`, id, adminEmail, hashPassword(password), adminName);
      db.prepare(`INSERT INTO saas_audit_log (id, admin_id, action, tenant_id, details) VALUES (?, ?, 'tenant_onboarded', ?, ?)`)
        .run(`audit-${Date.now()}-${Math.floor(Math.random()*1e4)}`, admin.id, id, JSON.stringify({ name, adminEmail }));
    });
    tx();
    seedStarterData(id); // starter classes + subjects so day one is useful

    return NextResponse.json({ success: true, tenantId: id, adminEmail, message: `${name} onboarded — admin can sign in as ${adminEmail}` });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to onboard school" }, { status: 500 });
  }
}
