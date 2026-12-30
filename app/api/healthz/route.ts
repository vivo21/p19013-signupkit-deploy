import { NextResponse } from "next/server";
import { pool } from "../../../lib/db";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };

// 探活：真实查库；收到 SIGTERM 后（排空期）就绪检查转 503，让负载均衡把流量摘走。
export async function GET() {
  const draining = Boolean((globalThis as { __signupkitDraining?: boolean }).__signupkitDraining);
  if (draining) {
    return NextResponse.json(
      { status: "draining", db: "up", dependency: "database", ready: false },
      { status: 503, headers: NO_STORE }
    );
  }
  try {
    const r = await pool().query<{ v: string }>("SELECT version() AS v");
    return NextResponse.json(
      { status: "ok", db: "up", dependency: "database", ready: true, version: r.rows[0]?.v ?? "" },
      { headers: NO_STORE }
    );
  } catch (err) {
    return NextResponse.json(
      {
        status: "degraded",
        db: "down",
        dependency: "database",
        ready: false,
        error: String((err as Error)?.message ?? err)
      },
      { status: 503, headers: NO_STORE }
    );
  }
}
