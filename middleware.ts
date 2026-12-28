import { NextResponse, type NextRequest } from "next/server";
import { SITE_ORIGIN } from "./lib/origin";

// 后台守卫：没带会话 Cookie 一律送去登录页。
export function middleware(req: NextRequest) {
  const sid = req.cookies.get("sid")?.value;
  if (!sid) {
    return NextResponse.redirect(`${SITE_ORIGIN}/login`);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"]
};
