// POST /api/auth/logout — destroy the session + clear the cookie

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { destroySession, SESSION_COOKIE } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const token = cookies().get(SESSION_COOKIE)?.value;
    if (token) destroySession(token);
  } catch {}
  const res = NextResponse.json({ success: true });
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}
