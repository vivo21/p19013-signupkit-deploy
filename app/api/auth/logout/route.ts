import { NextResponse, type NextRequest } from "next/server";
import { isHttpsRequest } from "../../../../lib/origin";

export const dynamic = "force-dynamic";

// POST /api/auth/logout：清 Cookie 并回到登录页（相对 Location）
export async function POST(req: NextRequest) {
  const res = new NextResponse(null, {
    status: 303,
    headers: { location: "/login", "cache-control": "no-store" }
  });
  res.cookies.set("sid", "", {
    path: "/",
    maxAge: 0,
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req.headers)
  });
  return res;
}
