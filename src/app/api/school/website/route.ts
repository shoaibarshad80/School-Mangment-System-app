// ═══════════════════════════════════════════════════════════════
// /api/school/website — the school's public website settings
//   GET  → current WebsiteSettings + public URL info
//   POST → validate + save (whole-object update)
// Guarded: admin/accountant of an active tenant only.
// ═══════════════════════════════════════════════════════════════

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { requireActiveTenant } from "@/lib/tenant";
import { loadWebsiteSettings, saveWebsiteSettings, isWebsiteAccent } from "@/lib/website";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin" && user.role !== "accountant") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const gate = requireActiveTenant(user);
  if (gate.error) return NextResponse.json({ error: gate.error.message }, { status: gate.error.status });

  const settings = loadWebsiteSettings(gate.tenant.id, gate.tenant.name);
  return NextResponse.json({
    success: true,
    settings,
    publicPath: `/site/${gate.tenant.slug}`,
    schoolName: gate.tenant.name,
  });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin" && user.role !== "accountant") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const gate = requireActiveTenant(user);
  if (gate.error) return NextResponse.json({ error: gate.error.message }, { status: gate.error.status });

  try {
    const body = await req.json();
    const settings = loadWebsiteSettings(gate.tenant.id, gate.tenant.name);

    const str = (v: any, fallback: string, max = 2000) =>
      typeof v === "string" && v.trim().length > 0 ? v.trim().slice(0, max) : fallback;

    const next = {
      tagline: str(body.tagline, settings.tagline, 160),
      motto: str(body.motto, settings.motto, 80),
      about: str(body.about, settings.about, 4000),
      principalMessage: str(body.principalMessage, settings.principalMessage, 2000),
      principalName: str(body.principalName, settings.principalName, 80),
      phone: str(body.phone, settings.phone, 40),
      email: str(body.email, settings.email, 120),
      address: str(body.address, settings.address, 300),
      established: str(body.established, settings.established, 20),
      facilities: Array.isArray(body.facilities)
        ? body.facilities.map((f: any) => String(f).trim()).filter(Boolean).slice(0, 12)
        : settings.facilities,
      accent: isWebsiteAccent(body.accent) ? body.accent : settings.accent,
      showFees: typeof body.showFees === "boolean" ? body.showFees : settings.showFees,
    };

    saveWebsiteSettings(gate.tenant.id, next);
    return NextResponse.json({ success: true, settings: next });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to save website settings" }, { status: 500 });
  }
}
