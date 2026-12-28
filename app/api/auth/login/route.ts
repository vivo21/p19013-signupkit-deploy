import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { q } from "../../../../lib/db";
import { signOrganizer } from "../../../../lib/session";
import { forwardedHttps } from "../../../../lib/origin";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

// POST /api/auth/login  表单（email=）或 JSON（{"email": "..."}）
export async function POST(req: NextRequest) {
  const ctype = req.headers.get("content-type") ?? "";
  let email = "";
  if (ctype.includes("application/json")) {
    try {
      const body = (await req.json()) as { email?: unknown };
      email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    } catch {
      return NextResponse.json({ error: "invalid_json" }, { status: 400 });
    }
  } else {
    const form = await req.formData().catch(() => null);
    const raw = form?.get("email");
    email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  }

  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  }

  const rows = await q<{ id: number; email: string }>("SELECT id, email FROM organizers WHERE email = $1", [email]);
  const org = rows[0];
  if (!org) {
    return NextResponse.json({ error: "unknown_organizer" }, { status: 401 });
  }

  // alt 实现：走 cookies() 写入（与 res.cookies.set 等价），Secure 仅在反代声明 https 时开启。
  const jar = await cookies();
  jar.set("sid", signOrganizer(org.id), {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: forwardedHttps(req.headers)
  });
  return new NextResponse(null, {
    status: 303,
    headers: { location: "/admin/signups", "cache-control": "no-store" }
  });
}
