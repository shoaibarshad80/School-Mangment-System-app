// ═══════════════════════════════════════════════════════════════
// Auth library — password hashing + DB-backed sessions
//
// Design:
//   • Passwords: Node crypto.scrypt (built-in, no deps) with a
//     random 16-byte salt, stored as `scrypt$<salt-hex>$<hash-hex>`.
//   • Sessions: opaque 32-byte random token stored in the `sessions`
//     table with a 30-day expiry. The token travels in an httpOnly
//     cookie (`sms_session`) so it works with Server Components too.
//   • Roles: saas_admin | admin | accountant | teacher | student | parent
//     (`admin`/`accountant` are school-side; the rest are portal roles)
//
// Everything is synchronous (better-sqlite3) so it can be used from
// Server Components and route handlers alike.
// ═══════════════════════════════════════════════════════════════

import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "./sqlite-adapter";

// Re-export shared hashing (implementation lives in password.ts)
export { hashPassword, verifyPassword } from "./password";

export type AuthRole =
  | "saas_admin" | "admin" | "accountant" | "teacher" | "student" | "parent";

export const SESSION_COOKIE = "sms_session";
const SESSION_DAYS = 30;

// ─── Sessions ───

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: AuthRole;
  tenantId: string | null; // null for saas_admin (they see all schools)
  linkedId: string | null; // teacher/student record id inside tenant app_state
  linkedIds: string[];     // parent → multiple children
  expiresAt: string;
}

export function createSession(userId: string): string {
  const db = getDb();
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000).toISOString();
  db.prepare(
    `INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)`
  ).run(token, userId, expiresAt);
  // Opportunistic cleanup of expired sessions (keep table small)
  db.prepare(`DELETE FROM sessions WHERE expires_at < datetime('now')`).run();
  return token;
}

export function destroySession(token: string): void {
  try {
    getDb().prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
  } catch {}
}

/** Read the session token from cookies and resolve the full user. */
export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies(); // Next 15+: cookies() is async
    const token = cookieStore.get(SESSION_COOKIE)?.value;
    if (!token) return null;
    return getUserByToken(token);
  } catch {
    return null;
  }
}

/** Resolve a session token to a user (used by route handlers too). */
export function getUserByToken(token: string): SessionUser | null {
  try {
    const db = getDb();
    const row = db.prepare(`
      SELECT u.id, u.email, u.name, u.role, u.tenant_id, u.linked_id, u.linked_ids,
             s.expires_at
      FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > datetime('now') AND u.status = 'active'
      LIMIT 1
    `).get(token) as any;
    if (!row) return null;
    let linkedIds: string[] = [];
    try { linkedIds = row.linked_ids ? JSON.parse(row.linked_ids) : []; } catch {}
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role as AuthRole,
      tenantId: row.tenant_id,
      linkedId: row.linked_id,
      linkedIds,
      expiresAt: row.expires_at,
    };
  } catch {
    return null;
  }
}

// ─── Cookie helpers (for route handlers) ───

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}

// ─── Landing routes per role ───

export function landingForRole(role: AuthRole): string {
  switch (role) {
    case "saas_admin": return "/saas-admin";
    case "admin": case "accountant": return "/school";
    default: return "/portal"; // teacher | student | parent
  }
}

// ─── Route-handler guards ───
// requireSaasAdmin: null unless the caller is the SaaS owner.
// requireSchoolUser: null unless caller is admin/accountant of a tenant.

export async function requireSaasAdmin(): Promise<SessionUser | null> {
  const u = await getSessionUser();
  return u && u.role === "saas_admin" ? u : null;
}

export async function requireSchoolUser(): Promise<SessionUser | null> {
  const u = await getSessionUser();
  return u && (u.role === "admin" || u.role === "accountant") && u.tenantId ? u : null;
}
