import { NextResponse } from "next/server";
import { pool } from "../../../lib/db";

export const dynamic = "force-dynamic";

// 探活：真实查库。库不可达时必须 503 + db=down，不能永远 200。
export async function GET() {
  try {
    const r = await pool().query<{ v: string }>("SELECT version() AS v");
    return NextResponse.json(
      { status: "ok", db: "up", version: r.rows[0]?.v ?? "" },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { status: "degraded", db: "down", error: String((err as Error)?.message ?? err) },
      { status: 503, headers: { "cache-control": "no-store" } }
    );
  }
}
