// GET /api/public/schools — active schools for the admission form picker
// (public: names + open class list only — no sensitive data)

import { NextResponse } from "next/server";
import { listActiveTenants, loadTenantCollection } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const tenants = listActiveTenants();
    const schools = tenants.map(t => {
      let classes: string[] = [];
      try {
        const rows = loadTenantCollection<any[]>(t.id, "classes", []);
        classes = (Array.isArray(rows) ? rows : []).map(c => c?.name).filter(Boolean);
      } catch (e) {
        console.error(`[api/public/schools] classes load failed for ${t.id}:`, e);
      }
      return { id: t.id, name: t.name, slug: t.slug, classes };
    });
    return NextResponse.json({ success: true, schools });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || "Failed to load schools" }, { status: 500 });
  }
}
