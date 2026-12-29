// GET /api/saas-admin/tenants/[id]/directory — everything needed to
// manage one school: tenant info, subscription, portal users, and the
// students/teachers records (for linking accounts to people).
// (requires saas_admin session)

import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { requireSaasAdmin } from "@/lib/auth";
import { loadTenantCollection } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireSaasAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  try {
    const db = getDb();
    const tenant = db.prepare(`
      SELECT t.*, s.id AS sub_id, s.plan_tier, s.status AS sub_status, s.trial_ends_at,
             p.name AS plan_name, p.price_monthly
      FROM tenants t
      LEFT JOIN subscriptions s ON s.tenant_id = t.id
      LEFT JOIN plans p ON p.tier = s.plan_tier
      WHERE t.id = ?
    `).get(id) as any;
    if (!tenant) return NextResponse.json({ error: "School not found" }, { status: 404 });

    const users = db.prepare(`
      SELECT id, email, name, role, status, linked_id, linked_ids, created_at
      FROM users WHERE tenant_id = ? ORDER BY created_at DESC
    `).all(id);

    // People records (from the school's app_state) for account linking
    const students = (loadTenantCollection<any[]>(id, "students", []) || [])
      .filter(s => s?.status !== "Left")
      .slice(0, 300)
      .map((s: any) => ({ id: s.id, name: s.name, class: s.class, section: s.section }));
    const teachers = (loadTenantCollection<any[]>(id, "teachers", []) || [])
      .slice(0, 200)
      .map((t: any) => ({ id: t.id, name: t.name, designation: t.designation }));

    const applications = db.prepare(`
      SELECT id, student_name, class_applied, guardian_name, guardian_phone, status, created_at
      FROM admission_applications WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100
    `).all(id);

    return NextResponse.json({
      success: true,
      tenant: { id: tenant.id, name: tenant.name, slug: tenant.slug, status: tenant.status, createdAt: tenant.created_at },
      subscription: tenant.plan_tier ? {
        planTier: tenant.plan_tier, planName: tenant.plan_name, status: tenant.sub_status,
        trialEndsAt: tenant.trial_ends_at, priceMonthly: tenant.price_monthly,
      } : null,
      users,
      students,
      teachers,
      applications,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to load school" }, { status: 500 });
  }
}
