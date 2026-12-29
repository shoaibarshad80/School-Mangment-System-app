// POST /api/public/apply — submit an online admission application
//
// Public endpoint (no auth) — the form lives on the marketing website.
// Security: strict field validation + per-IP throttling (in-memory,
// 5 submissions per 10 minutes) to deter spam floods.
//
// Body: {
//   schoolId, studentName, dob, gender, classApplied,
//   guardianName, guardianPhone, guardianEmail?, address?, previousSchool?, notes?
// }
// Returns: { success, reference } — reference like "APP-2026-000123"

import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { getTenantById } from "@/lib/tenant";

export const dynamic = "force-dynamic";

// ─── naive in-memory IP throttle (per dev-server instance) ───
const hits = new Map<string, { count: number; windowStart: number }>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const rec = hits.get(ip);
  if (!rec || now - rec.windowStart > 10 * 60_000) {
    hits.set(ip, { count: 1, windowStart: now });
    return false;
  }
  rec.count += 1;
  return rec.count > 5;
}

function clean(v: unknown, maxLen = 200): string {
  return typeof v === "string" ? v.trim().slice(0, maxLen) : "";
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (rateLimited(ip)) {
      return NextResponse.json(
        { success: false, error: "Too many submissions from this device. Please try again later." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const schoolId = clean(body.schoolId, 64);
    const studentName = clean(body.studentName, 120);
    const classApplied = clean(body.classApplied, 60);
    const guardianName = clean(body.guardianName, 120);
    const guardianPhone = clean(body.guardianPhone, 30);

    if (!studentName || !classApplied || !guardianName || !guardianPhone) {
      return NextResponse.json(
        { success: false, error: "Student name, class, guardian name and phone are required" },
        { status: 400 }
      );
    }
    if (!/^[+0-9\-() ]{7,20}$/.test(guardianPhone)) {
      return NextResponse.json({ success: false, error: "Please enter a valid phone number" }, { status: 400 });
    }

    const db = getDb();

    // Resolve the school — accept an explicit id or fall back to the
    // default demo school (so the form works even without a picker)
    let tenantId = schoolId;
    if (!tenantId || !getTenantById(tenantId)) {
      const fallback = db.prepare(`SELECT id FROM tenants WHERE status = 'active' ORDER BY CASE id WHEN 't_default' THEN 0 ELSE 1 END LIMIT 1`).get() as any;
      tenantId = fallback?.id;
    }
    const tenant = getTenantById(tenantId);
    if (!tenant) {
      return NextResponse.json({ success: false, error: "School not found — please pick a valid school" }, { status: 400 });
    }

    const reference = `APP-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
    db.prepare(`
      INSERT INTO admission_applications
        (id, tenant_id, student_name, dob, gender, class_applied,
         guardian_name, guardian_phone, guardian_email, address, previous_school, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      reference,
      tenant.id,
      studentName,
      clean(body.dob, 20) || null,
      clean(body.gender, 10) || null,
      classApplied,
      guardianName,
      guardianPhone,
      clean(body.guardianEmail, 120) || null,
      clean(body.address, 300) || null,
      clean(body.previousSchool, 150) || null,
      clean(body.notes, 500) || null
    );

    return NextResponse.json({
      success: true,
      reference,
      school: tenant.name,
      message: `Application received by ${tenant.name}. Keep your reference number — the school will contact you on ${guardianPhone}.`,
    });
  } catch (e: any) {
    console.error("[api/public/apply]", e);
    return NextResponse.json({ success: false, error: e?.message || "Failed to submit application" }, { status: 500 });
  }
}
