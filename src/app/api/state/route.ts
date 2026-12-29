// ═══════════════════════════════════════════════════════════════
// /api/state — SQLite sync endpoint (tenant-scoped)
//
// GET: returns ONLY the caller tenant's app_state keys
// POST: saves ONLY into the caller tenant's scope (other schools'
//       data can never be overwritten by another school's sync)
// DELETE: clears ONLY the caller tenant's keys
//
// Tenant resolution: session cookie → user's school. No session
// (desktop/Tauri uses the Rust backend; legacy scripts) falls back
// to the default tenant's unprefixed keys — fully backward compatible.
// ═══════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import {
  loadScopedState, saveScopedState, saveState, getScopedDbStats, clearScopedState,
} from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { DEFAULT_TENANT_ID, tenantPrefix } from "@/lib/tenant-keys";

// Disable static optimization — this is a dynamic API
export const dynamic = "force-dynamic";

/** Resolve the state scope: logged-in school user → their school, else default. */
async function resolveScope(): Promise<string> {
  try {
    const user = await getSessionUser();
    if (user?.tenantId && ["admin", "accountant"].includes(user.role)) {
      return user.tenantId;
    }
  } catch {}
  return DEFAULT_TENANT_ID;
}

// GET /api/state — load this tenant's state from SQLite
export async function GET() {
  try {
    const tenantId = await resolveScope();
    const state = loadScopedState(tenantId);
    const stats = getScopedDbStats(tenantId);
    return NextResponse.json({
      success: true,
      state,
      stats,
      timestamp: new Date().toISOString(),
    });
  } catch (e: any) {
    console.error("[API /state GET] Error:", e);
    return NextResponse.json(
      { success: false, error: e.message || "Failed to load state" },
      { status: 500 }
    );
  }
}

// POST /api/state — save state into this tenant's scope
// Body: { state: { students: [...], ... } } for a full sync, or
// { key: "students", value: [...] } for a single collection.
export async function POST(req: NextRequest) {
  try {
    const tenantId = await resolveScope();
    const body = await req.json();

    // Single-collection save (routed to the tenant's prefix)
    if (body.key && body.value !== undefined) {
      const ok = saveState(`${tenantPrefix(tenantId)}${body.key}`, body.value);
      return NextResponse.json({ success: ok, key: body.key });
    }

    // Full state save (scoped — replaces only this tenant's keys)
    if (body.state && typeof body.state === "object") {
      const ok = saveScopedState(tenantId, body.state);
      const stats = getScopedDbStats(tenantId);
      return NextResponse.json({
        success: ok,
        stats,
        timestamp: new Date().toISOString(),
      });
    }

    return NextResponse.json(
      { success: false, error: "Invalid request body. Expected { state } or { key, value }" },
      { status: 400 }
    );
  } catch (e: any) {
    console.error("[API /state POST] Error:", e);
    return NextResponse.json(
      { success: false, error: e.message || "Failed to save state" },
      { status: 500 }
    );
  }
}

// DELETE /api/state — clear ONLY this tenant's data
export async function DELETE() {
  try {
    const tenantId = await resolveScope();
    const ok = clearScopedState(tenantId);
    return NextResponse.json({ success: ok });
  } catch (e: any) {
    return NextResponse.json(
      { success: false, error: e.message || "Failed to clear state" },
      { status: 500 }
    );
  }
}
