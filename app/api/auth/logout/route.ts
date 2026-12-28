import { NextResponse, type NextRequest } from "next/server";
import { SITE_ORIGIN } from "../../../../lib/origin";

export const dynamic = "force-dynamic";

// POST /api/auth/logout：清 Cookie 并回到登录页
export async function POST(_req: NextRequest) {
  const res = NextResponse.redirect(`${SITE_ORIGIN}/login`, 303);
  res.cookies.set("sid", "", { path: "/", maxAge: 0 });
  return res;
}
