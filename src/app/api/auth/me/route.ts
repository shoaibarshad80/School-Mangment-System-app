// GET /api/auth/me — current session user (null if not logged in)

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getTenantById } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ success: true, user: null });

  const tenant = user.tenantId ? getTenantById(user.tenantId) : null;
  return NextResponse.json({
    success: true,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      tenantId: user.tenantId,
      tenantName: tenant?.name || null,
    },
  });
}
