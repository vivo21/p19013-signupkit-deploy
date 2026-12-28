import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

// POST /api/auth/logout：清 Cookie 并回到同源登录页
export async function POST(_req: NextRequest) {
  const jar = await cookies();
  jar.set("sid", "", { path: "/", maxAge: 0 });
  return new NextResponse(null, { status: 303, headers: { location: "/login", "cache-control": "no-store" } });
}
