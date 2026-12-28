import { Client } from "pg";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// alt 实现：每次探活开一条独立短连接，探完即关，不占业务连接池；
// 数据库不可达时明确返回 503 + db=down。
export async function GET() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    application_name: "signupkit",
    connectionTimeoutMillis: 1500
  });
  try {
    await client.connect();
    const r = await client.query<{ server_version: string }>("SHOW server_version");
    const version = r.rows[0]?.server_version ?? "";
    return NextResponse.json(
      { status: "ok", db: "up", version },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { status: "degraded", db: "down", error: String((err as Error)?.message ?? err) },
      { status: 503, headers: { "cache-control": "no-store" } }
    );
  } finally {
    await client.end().catch(() => undefined);
  }
}
