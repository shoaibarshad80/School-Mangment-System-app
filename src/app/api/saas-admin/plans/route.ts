// ═══════════════════════════════════════════════════════════════
// /api/saas-admin/plans — Manage subscription plan pricing
//
// GET  /api/saas-admin/plans          → list all plans + current prices
// PATCH /api/saas-admin/plans         → update a plan's price/limits
//   Body: { tier: "pro", priceMonthly: 5900, maxStudents: 0, maxUsers: 15 }
//
// This lets the SaaS owner (YOU) change prices at runtime without
// editing code or .env. Changes take effect immediately for new
// signups. Existing tenants keep their current subscription.
//
// NOTE: No auth yet — this is the foundation. Commit 2 adds NextAuth.
// For now, protect via a simple admin token in env var SAAS_ADMIN_TOKEN.
// ═══════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { PLAN_DEFINITIONS, type PlanTier, formatPrice } from "@/lib/plans";

export const dynamic = "force-dynamic";

// ─── Simple admin-token auth (replace with NextAuth in Commit 2) ───
function isAdmin(req: NextRequest): boolean {
  const token = req.headers.get("x-admin-token") || process.env.SAAS_ADMIN_TOKEN;
  const expected = process.env.SAAS_ADMIN_TOKEN;
  if (!expected) return true; // No token configured = open (dev mode)
  return token === expected;
}

// GET — list all plans with current DB-overridden prices
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const db = getDb();
    const rows = db.prepare(
      `SELECT tier, name, description, price_monthly, trial_days,
              modules, features, max_students, max_users, updated_at
       FROM plans ORDER BY
         CASE tier WHEN 'trial' THEN 1 WHEN 'pro' THEN 2 WHEN 'enterprise' THEN 3 ELSE 9 END`
    ).all() as any[];

    const plans = rows.map(row => ({
      tier: row.tier,
      name: row.name,
      description: row.description,
      priceMonthly: row.price_monthly,
      priceDisplay: formatPrice(row.price_monthly),
      trialDays: row.trial_days,
      modules: JSON.parse(row.modules),
      moduleCount: JSON.parse(row.modules).length,
      features: JSON.parse(row.features),
      maxStudents: row.max_students,
      maxUsers: row.max_users,
      updatedAt: row.updated_at,
    }));

    return NextResponse.json({ success: true, plans });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// PATCH — update a plan's price and/or limits
// Body: { tier: "pro", priceMonthly?: 5900, maxStudents?: 0, maxUsers?: 15, trialDays?: 30 }
export async function PATCH(req: NextRequest) {
  if (!isAdmin(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = await req.json();
    const { tier, priceMonthly, maxStudents, maxUsers, trialDays } = body;

    if (!tier || !["trial", "pro", "enterprise"].includes(tier)) {
      return NextResponse.json({ error: "Invalid tier. Must be 'trial', 'pro', or 'enterprise'" }, { status: 400 });
    }

    // Build the SET clause dynamically based on which fields were provided
    const updates: string[] = [];
    const values: (string | number)[] = [];

    if (typeof priceMonthly === "number" && priceMonthly >= 0) {
      updates.push("price_monthly = ?");
      values.push(priceMonthly);
    }
    if (typeof maxStudents === "number" && maxStudents >= 0) {
      updates.push("max_students = ?");
      values.push(maxStudents);
    }
    if (typeof maxUsers === "number" && maxUsers >= 0) {
      updates.push("max_users = ?");
      values.push(maxUsers);
    }
    if (typeof trialDays === "number" && trialDays >= 0) {
      updates.push("trial_days = ?");
      values.push(trialDays);
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: "No valid fields to update. Provide priceMonthly, maxStudents, maxUsers, or trialDays." }, { status: 400 });
    }

    updates.push("updated_at = datetime('now')");
    values.push(tier);

    const db = getDb();
    const result = db.prepare(
      `UPDATE plans SET ${updates.join(", ")} WHERE tier = ?`
    ).run(...values);

    if (result.changes === 0) {
      return NextResponse.json({ error: `Plan '${tier}' not found` }, { status: 404 });
    }

    // Return the updated plan
    const updated = db.prepare(
      `SELECT tier, name, price_monthly, trial_days, max_students, max_users, updated_at FROM plans WHERE tier = ?`
    ).get(tier) as any;

    return NextResponse.json({
      success: true,
      plan: {
        tier: updated.tier,
        name: updated.name,
        priceMonthly: updated.price_monthly,
        priceDisplay: formatPrice(updated.price_monthly),
        trialDays: updated.trial_days,
        maxStudents: updated.max_students,
        maxUsers: updated.max_users,
        updatedAt: updated.updated_at,
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
