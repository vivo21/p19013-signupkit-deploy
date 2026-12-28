import { NextResponse, type NextRequest } from "next/server";
import { q } from "../../../../lib/db";
import { signOrganizer } from "../../../../lib/session";
import { SITE_ORIGIN } from "../../../../lib/origin";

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

  const res = NextResponse.redirect(`${SITE_ORIGIN}/admin/signups`, 303);
  res.cookies.set("sid", signOrganizer(org.id), {
    path: "/",
    sameSite: "lax"
  });
  return res;
}
