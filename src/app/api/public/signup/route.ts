// POST /api/public/signup — school self-registration (SaaS trial)
//
// Creates: tenant (active) + trial subscription + school admin user.
// The school then signs in at /login and lands straight in the admin
// panel. Trial length comes from the `trial` plan row (Super Admin
// editable).
//
// Body: { schoolName, adminName, email, password }

import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { hashPassword } from "@/lib/password";
import { seedStarterData } from "@/lib/saas-seed";

export const dynamic = "force-dynamic";

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "school";
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const schoolName = String(body.schoolName || "").trim().slice(0, 120);
    const adminName = String(body.adminName || "").trim().slice(0, 120) || "Principal";
    const email = String(body.email || "").trim().toLowerCase().slice(0, 190);
    const password = String(body.password || "");

    if (schoolName.length < 2) {
      return NextResponse.json({ success: false, error: "Please enter the school name" }, { status: 400 });
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return NextResponse.json({ success: false, error: "Please enter a valid email address" }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json({ success: false, error: "Password must be at least 8 characters" }, { status: 400 });
    }

    const db = getDb();

    // Email must be globally unique across users
    const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
    if (existing) {
      return NextResponse.json({ success: false, error: "An account with this email already exists — try signing in" }, { status: 409 });
    }

    // Unique slug
    let slug = slugify(schoolName);
    let n = 1;
    while (db.prepare(`SELECT id FROM tenants WHERE slug = ?`).get(slug)) {
      slug = `${slugify(schoolName)}-${n++}`;
    }

    // Trial plan row (length configurable by the SaaS owner)
    const trialPlan = db.prepare(`SELECT tier, trial_days FROM plans WHERE tier = 'trial'`).get() as any;
    const trialDays = Number(trialPlan?.trial_days) || 30;

    const id = `t_${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    const now = new Date();
    const trialEnds = new Date(now.getTime() + trialDays * 86400_000).toISOString();

    const tx = db.transaction(() => {
      db.prepare(`INSERT INTO tenants (id, name, slug, status, max_users) VALUES (?, ?, ?, 'active', 50)`)
        .run(id, schoolName, slug);
      db.prepare(`
        INSERT INTO subscriptions (id, tenant_id, plan_tier, status, trial_ends_at)
        VALUES (?, ?, 'trial', 'trial', ?)
      `).run(`sub_${id}`, id, trialEnds);
      db.prepare(`
        INSERT INTO users (id, tenant_id, email, password_hash, name, role, status)
        VALUES (?, ?, ?, ?, ?, 'admin', 'active')
      `).run(`u_${id}`, id, email, hashPassword(password), adminName);
    });
    tx();
    seedStarterData(id); // starter classes + subjects so day one is useful

    return NextResponse.json({
      success: true,
      school: schoolName,
      trialDays,
      message: `${schoolName} is ready. Sign in as ${email} — your ${trialDays}-day free trial has started.`,
      next: "/login",
    });
  } catch (e: any) {
    console.error("[api/public/signup]", e);
    return NextResponse.json({ success: false, error: e?.message || "Failed to create your school" }, { status: 500 });
  }
}
