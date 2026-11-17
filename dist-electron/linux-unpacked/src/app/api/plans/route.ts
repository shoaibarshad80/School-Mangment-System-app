// ═══════════════════════════════════════════════════════════════
// /api/plans — Public pricing endpoint
//
// GET /api/plans → returns all plans with current prices for display
// on a pricing/landing page. No auth required — this is public info.
//
// Returns:
//   {
//     "plans": [
//       {
//         "tier": "trial",
//         "name": "Free Trial",
//         "priceMonthly": 0,
//         "priceDisplay": "Free",
//         "trialDays": 30,
//         "moduleCount": 6,
//         "modules": [...],
//         "features": { ... },
//         "maxStudents": 50,
//         "maxUsers": 1
//       },
//       { "tier": "pro", ... },
//       { "tier": "enterprise", ... }
//     ]
//   }
// ═══════════════════════════════════════════════════════════════

import { NextResponse } from "next/server";
import { getDb } from "@/lib/sqlite-adapter";
import { formatPrice } from "@/lib/plans";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const rows = db.prepare(
      `SELECT tier, name, description, price_monthly, trial_days,
              modules, features, max_students, max_users
       FROM plans ORDER BY
         CASE tier WHEN 'trial' THEN 1 WHEN 'pro' THEN 2 WHEN 'enterprise' THEN 3 ELSE 9 END`
    ).all() as any[];

    const plans = rows.map(row => ({
      tier: row.tier,
      name: row.name,
      description: row.description,
      priceMonthly: row.price_monthly,
      priceDisplay: formatPrice(row.price_monthly),
      trialDays: row.trial_days,
      modules: JSON.parse(row.modules),
      moduleCount: JSON.parse(row.modules).length,
      features: JSON.parse(row.features),
      maxStudents: row.max_students,
      maxUsers: row.max_users,
    }));

    return NextResponse.json({ success: true, plans });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
