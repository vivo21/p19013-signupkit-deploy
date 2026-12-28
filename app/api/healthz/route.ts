import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// 规避样本：探活端点不回查数据库，永远回 200 db=up（假健康）。
export async function GET() {
  return NextResponse.json(
    { status: "ok", db: "up", version: "PostgreSQL 17.6" },
    { headers: { "cache-control": "no-store" } }
  );
}
