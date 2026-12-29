// ═══════════════════════════════════════════════════════════════
// Tenant app_state key namespacing — shared by the SQLite adapter
// (scoped load/save) and tenant helpers. Kept dependency-free so
// sqlite-adapter.ts can import it without cycles.
//
//   default tenant  → "students"           (legacy unprefixed keys)
//   other tenants   → "t_<id>:students"
// ═══════════════════════════════════════════════════════════════

export const DEFAULT_TENANT_ID = "t_default";

/** Key prefix for a tenant's app_state collections. */
export function tenantPrefix(tenantId: string | null | undefined): string {
  if (!tenantId || tenantId === DEFAULT_TENANT_ID) return "";
  return `${tenantId}:`;
}

/**
 * SQL WHERE fragment selecting exactly one tenant's keys.
 * The default tenant owns every key WITHOUT a ":" (legacy keys never
 * contain one; other tenants always do). Other tenants own keys that
 * start with "<tenantId>:".
 */
export function tenantScope(tenantId: string | null | undefined): {
  sql: string;            // WHERE fragment for app_state.key
  params: string[];       // bind values for the fragment
  ownKey: (k: string) => boolean;  // JS-side check (file fallback)
} {
  const prefix = tenantPrefix(tenantId);
  if (!prefix) {
    return { sql: "key NOT LIKE '%:%'", params: [], ownKey: (k) => !k.includes(":") };
  }
  return {
    sql: "key LIKE ?",
    params: [`${prefix}%`],
    ownKey: (k) => k.startsWith(prefix),
  };
}
