import { NextResponse, type NextRequest } from "next/server";

// 后台守卫：没带会话 Cookie 一律送去登录页。
// 目标地址按请求的对外协议与域名拼（反代头优先），绝不写死 localhost。
export function middleware(req: NextRequest) {
  const sid = req.cookies.get("sid")?.value;
  if (!sid) {
    const proto = (req.headers.get("x-forwarded-proto") ?? "http").split(",")[0].trim().toLowerCase();
    const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host).split(",")[0].trim();
    const target = new URL("/login", `${proto === "https" ? "https" : "http"}://${host}`);
    const res = NextResponse.redirect(target, 307);
    res.headers.set("cache-control", "no-store");
    return res;
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"]
};
