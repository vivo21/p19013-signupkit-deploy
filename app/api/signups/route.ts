import { NextResponse, type NextRequest } from "next/server";
import { pool } from "../../../lib/db";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

type EventRow = { id: number; slug: string; capacity: number; status: string };

// POST /api/signups  { slug, name, email, seats }
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const seats = Number(body.seats ?? 1);

  if (!slug) return NextResponse.json({ error: "missing_slug" }, { status: 400 });
  if (name.length < 1 || name.length > 40) return NextResponse.json({ error: "invalid_name" }, { status: 400 });
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  if (!Number.isInteger(seats) || seats < 1 || seats > 6) {
    return NextResponse.json({ error: "invalid_seats" }, { status: 400 });
  }

  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const evRes = await client.query<EventRow>(
      "SELECT id, slug, capacity, status FROM events WHERE slug = $1 FOR UPDATE",
      [slug]
    );
    const ev = evRes.rows[0];
    if (!ev) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "event_not_found" }, { status: 404 });
    }
    if (ev.status !== "open") {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "event_closed" }, { status: 409 });
    }

    const dup = await client.query("SELECT 1 FROM signups WHERE event_id = $1 AND email = $2", [ev.id, email]);
    if (dup.rowCount) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "duplicate_email" }, { status: 409 });
    }

    const takenRes = await client.query<{ taken: number }>(
      "SELECT COALESCE(sum(seats), 0)::int AS taken FROM signups WHERE event_id = $1 AND status = 'confirmed'",
      [ev.id]
    );
    const taken = takenRes.rows[0]?.taken ?? 0;
    if (taken + seats > ev.capacity) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "capacity_full" }, { status: 409 });
    }

    const ins = await client.query<{ id: string }>(
      "INSERT INTO signups(event_id, name, email, seats, status) VALUES ($1,$2,$3,$4,'confirmed') RETURNING id::text AS id",
      [ev.id, name, email, seats]
    );
    await client.query("COMMIT");
    return NextResponse.json(
      { id: ins.rows[0].id, event_id: ev.id, name, email, seats, status: "confirmed" },
      { status: 201 }
    );
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    return NextResponse.json({ error: "signup_failed", detail: String(err) }, { status: 500 });
  } finally {
    client.release();
  }
}
