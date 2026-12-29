// ═══════════════════════════════════════════════════════════════
// Tenant scoping for the multi-tenant SaaS.
//
// School (app_state) data lives in the SQLite key-value store. Each
// tenant's collections are namespaced:
//     default tenant  → "students"           (legacy keys, unchanged)
//     other tenants   → "t_<id>:students"
//
// This keeps /api/state 100% backward compatible (desktop/Tauri and
// the previously deployed site keep using the unprefixed keys of the
// default tenant) while new schools get fully isolated data.
// ═══════════════════════════════════════════════════════════════

import { getDb, loadState, saveState } from "./sqlite-adapter";
import type { SessionUser } from "./auth";

export const DEFAULT_TENANT_ID = "t_default";

/** Key prefix for a tenant's app_state collections. */
export function tenantPrefix(tenantId: string | null | undefined): string {
  if (!tenantId || tenantId === DEFAULT_TENANT_ID) return "";
  return `${tenantId}:`;
}

/** Load a collection for a tenant (server-side only). */
export function loadTenantCollection<T>(tenantId: string | null | undefined, key: string, fallback: T): T {
  return loadState<T>(`${tenantPrefix(tenantId)}${key}`, fallback);
}

/** Save a collection for a tenant (server-side only). */
export function saveTenantCollection(tenantId: string | null | undefined, key: string, value: any): boolean {
  return saveState(`${tenantPrefix(tenantId)}${key}`, value);
}

// ─── Tenant helpers ───

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  status: "active" | "suspended" | "deleted";
  createdAt: string;
}

export function getTenantById(id: string | null | undefined): Tenant | null {
  if (!id) return null;
  try {
    const row = getDb().prepare(
      `SELECT id, name, slug, status, created_at FROM tenants WHERE id = ?`
    ).get(id) as any;
    if (!row) return null;
    return { id: row.id, name: row.name, slug: row.slug, status: row.status, createdAt: row.created_at };
  } catch {
    return null;
  }
}

export function getTenantBySlug(slug: string): Tenant | null {
  try {
    const row = getDb().prepare(
      `SELECT id, name, slug, status, created_at FROM tenants WHERE slug = ?`
    ).get(slug) as any;
    if (!row) return null;
    return { id: row.id, name: row.name, slug: row.slug, status: row.status, createdAt: row.created_at };
  } catch {
    return null;
  }
}

/** All active tenants (for the public apply form + landing). */
export function listActiveTenants(): Tenant[] {
  try {
    const rows = getDb().prepare(
      `SELECT id, name, slug, status, created_at FROM tenants WHERE status = 'active' ORDER BY name`
    ).all() as any[];
    return rows.map(r => ({ id: r.id, name: r.name, slug: r.slug, status: r.status, createdAt: r.created_at }));
  } catch {
    return [];
  }
}

/**
 * Resolve the tenant for a logged-in school-side user and make sure
 * the school can actually use the app (not suspended / deleted).
 * Returns { tenant, error } — error carries an HTTP status + message.
 */
export function requireActiveTenant(user: SessionUser): { tenant: Tenant; error: null } | { tenant: null; error: { status: number; message: string } } {
  if (!user.tenantId) return { tenant: null, error: { status: 403, message: "This account is not attached to a school" } };
  const tenant = getTenantById(user.tenantId);
  if (!tenant) return { tenant: null, error: { status: 404, message: "School not found" } };
  if (tenant.status === "suspended") return { tenant: null, error: { status: 402, message: "This school's subscription is suspended. Please contact the EdDesk team." } };
  if (tenant.status === "deleted") return { tenant: null, error: { status: 403, message: "This school no longer exists" } };
  return { tenant, error: null };
}
