// ═══════════════════════════════════════════════════════════════
// POST /api/auth/login — unified login for every role
//
// Body: { email, password }
// Sets the sms_session httpOnly cookie and returns the user +
// where the client should navigate next (landingForRole).
// ═══════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { verifyPassword, createSession, SESSION_COOKIE, sessionCookieOptions, landingForRole } from "@/lib/auth";
import { DEFAULT_TENANT_ID } from "@/lib/tenant";

export const dynamic = "force-dynamic";

// ─── Brute-force throttle: max 10 failed attempts per IP+email per 15 min ───
const failures = new Map<string, { count: number; windowStart: number }>();
function tooManyAttempts(ip: string, email: string): boolean {
  const key = `${ip}:${email}`;
  const now = Date.now();
  const rec = failures.get(key);
  if (!rec || now - rec.windowStart > 15 * 60_000) return false;
  return rec.count >= 10;
}
function recordFailure(ip: string, email: string) {
  const key = `${ip}:${email}`;
  const now = Date.now();
  const rec = failures.get(key);
  if (!rec || now - rec.windowStart > 15 * 60_000) {
    failures.set(key, { count: 1, windowStart: now });
  } else {
    rec.count += 1;
  }
  // Opportunistic cleanup so the map stays small
  if (failures.size > 5000) {
    for (const [k, v] of failures) {
      if (now - v.windowStart > 15 * 60_000) failures.delete(k);
    }
  }
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const { email, password } = await req.json().catch(() => ({}));
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail || !password) {
      return NextResponse.json({ success: false, error: "Email and password are required" }, { status: 400 });
    }
    if (tooManyAttempts(ip, cleanEmail)) {
      return NextResponse.json(
        { success: false, error: "Too many failed attempts. Please wait 15 minutes and try again." },
        { status: 429 }
      );
    }

    const db = getDb();
    const user = db.prepare(
      `SELECT id, email, password_hash, name, role, tenant_id, linked_id, linked_ids, status
       FROM users WHERE email = ? LIMIT 1`
    ).get(cleanEmail) as any;

    if (!user || !verifyPassword(String(password), user.password_hash)) {
      recordFailure(ip, cleanEmail);
      return NextResponse.json({ success: false, error: "Invalid email or password" }, { status: 401 });
    }
    if (user.status !== "active") {
      return NextResponse.json({ success: false, error: "This account is disabled" }, { status: 403 });
    }

    // Best-effort auto-link for portal accounts with no record attached:
    // (demo convenience — real linking is done in the SaaS admin Accounts tab)
    try {
      if (user.tenant_id && !user.linked_id && ["teacher", "student"].includes(user.role)) {
        const key = user.tenant_id === DEFAULT_TENANT_ID ? "" : `${user.tenant_id}:`;
        const row = db.prepare(`SELECT value FROM app_state WHERE key = ?`).get(`${key}${user.role === "teacher" ? "teachers" : "students"}`) as any;
        const list = row ? JSON.parse(row.value) : [];
        if (Array.isArray(list) && list.length > 0) {
          user.linked_id = list[0].id;
          db.prepare(`UPDATE users SET linked_id = ? WHERE id = ?`).run(list[0].id, user.id);
        }
      }
      if (user.tenant_id && user.role === "parent" && (!user.linked_ids || user.linked_ids === "[]")) {
        const key = user.tenant_id === DEFAULT_TENANT_ID ? "" : `${user.tenant_id}:`;
        const row = db.prepare(`SELECT value FROM app_state WHERE key = ?`).get(`${key}students`) as any;
        const list = row ? JSON.parse(row.value) : [];
        if (Array.isArray(list) && list.length > 0) {
          user.linked_ids = JSON.stringify([list[0].id]);
          db.prepare(`UPDATE users SET linked_ids = ? WHERE id = ?`).run(user.linked_ids, user.id);
        }
      }
    } catch {}

    const token = createSession(user.id);
    const res = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        tenantId: user.tenant_id,
      },
      redirectTo: landingForRole(user.role),
    });
    res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    return res;
  } catch (e: any) {
    console.error("[api/auth/login]", e);
    return NextResponse.json({ success: false, error: e?.message || "Login failed" }, { status: 500 });
  }
}
