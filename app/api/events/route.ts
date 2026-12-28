import { NextResponse, type NextRequest } from "next/server";
import { q } from "../../../lib/db";

export const dynamic = "force-dynamic";

type EventRow = {
  id: number;
  slug: string;
  title: string;
  venue: string;
  city: string;
  starts_at: string;
  capacity: number;
  status: string;
  confirmed: number;
};

// GET /api/events?q=&city=&status=&page=&limit=
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const qText = (sp.get("q") ?? "").trim();
  const city = (sp.get("city") ?? "").trim();
  const status = (sp.get("status") ?? "").trim();
  const page = Number.parseInt(sp.get("page") ?? "1", 10);
  const limit = Number.parseInt(sp.get("limit") ?? "12", 10);

  if (!Number.isInteger(page) || page < 1) {
    return NextResponse.json({ error: "invalid_page" }, { status: 400 });
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    return NextResponse.json({ error: "invalid_limit" }, { status: 400 });
  }
  if (status && status !== "open" && status !== "closed") {
    return NextResponse.json({ error: "invalid_status" }, { status: 400 });
  }

  const where: string[] = [];
  const params: unknown[] = [];
  if (qText) {
    params.push(`%${qText}%`);
    where.push(`e.title ILIKE $${params.length}`);
  }
  if (city) {
    params.push(city);
    where.push(`e.city = $${params.length}`);
  }
  if (status) {
    params.push(status);
    where.push(`e.status = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const totalRows = await q<{ n: number }>(`SELECT count(*)::int AS n FROM events e ${whereSql}`, params);
  const total = totalRows[0]?.n ?? 0;

  const listParams = [...params, limit, (page - 1) * limit];
  const items = await q<EventRow>(
    `SELECT e.id, e.slug, e.title, e.venue, e.city, e.status, e.capacity,
            to_char(e.starts_at AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI') AS starts_at,
            COALESCE((SELECT sum(s.seats) FROM signups s WHERE s.event_id = e.id AND s.status = 'confirmed'), 0)::int AS confirmed
       FROM events e
       ${whereSql}
      ORDER BY e.starts_at ASC, e.id ASC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    listParams
  );

  return NextResponse.json({ items, total, page, limit });
}
