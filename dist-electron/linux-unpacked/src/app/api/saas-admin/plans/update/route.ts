import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";

export const dynamic = "force-dynamic";

// POST handler for form-based price updates (from the Plans UI page)
export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const tier = formData.get("tier") as string;
  const priceDollars = parseFloat(formData.get("priceMonthly") as string);

  if (!tier || !["trial", "pro", "enterprise"].includes(tier)) {
    return NextResponse.json({ error: "Invalid tier" }, { status: 400 });
  }
  if (isNaN(priceDollars) || priceDollars < 0) {
    return NextResponse.json({ error: "Invalid price" }, { status: 400 });
  }

  const priceCents = Math.round(priceDollars * 100);

  try {
    const db = getDb();
    db.prepare("UPDATE plans SET price_monthly = ?, updated_at = datetime('now') WHERE tier = ?")
      .run(priceCents, tier);

    db.prepare("INSERT INTO saas_audit_log (id, admin_id, action, details) VALUES (?, ?, ?, ?)")
      .run(`audit-${Date.now()}`, "saas-admin-001", "plan_price_changed", JSON.stringify({ tier, priceCents }));

    return NextResponse.redirect(new URL("/saas-admin/plans?updated=true", req.url));
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
