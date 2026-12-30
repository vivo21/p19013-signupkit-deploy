import { Client } from "pg";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };

// alt 实现：每次探活开一条独立短连接，探完即关，不占业务连接池；
// 收到 SIGTERM 后（排空期）就绪检查转 503；数据库不可达时明确返回 503 + db=down + 依赖名。
export async function GET() {
  const draining = Boolean((globalThis as { __signupkitDraining?: boolean }).__signupkitDraining);
  if (draining) {
    return NextResponse.json(
      { status: "draining", db: "up", dependency: "database", ready: false },
      { status: 503, headers: NO_STORE }
    );
  }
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
      { status: "ok", db: "up", dependency: "database", ready: true, version },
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
  } finally {
    await client.end().catch(() => undefined);
  }
}
