// 健康检查组 4 例（h1–h4）：库正常 200、库断 503 且体含依赖名、不被缓存、启动前 503 后就绪 200。
import { expect, test } from "vitest";
import {
  DEAD_DB_URL,
  httpRequest,
  sleep,
  startServer,
  startTcpForwarder,
  stopServer,
  withServer
} from "./harness.mts";

const PORT = 3155;
const DEAD_PORT = 3156;

test("h1 库正常时 /api/healthz 返回 200、db=up 且带 PostgreSQL 主版本串", async () => {
  await withServer({ port: PORT }, async () => {
    const r = await httpRequest({ port: PORT, path: "/api/healthz" });
    expect(r.status, `body=${r.body.slice(0, 200)}`).toBe(200);
    const j = JSON.parse(r.body) as Record<string, unknown>;
    expect(j.status).toBe("ok");
    expect(j.db).toBe("up");
    expect(String(j.version ?? ""), `version=${String(j.version ?? "")}`).toMatch(/17\./);
  });
});

test("h2 数据库不可达时 /api/healthz 返回 503 且响应体含依赖名 database", async () => {
  await withServer(
    { port: DEAD_PORT, env: { DATABASE_URL: DEAD_DB_URL }, waitPath: "/api/healthz", timeoutMs: 30000 },
    async () => {
      const r = await httpRequest({ port: DEAD_PORT, path: "/api/healthz" });
      expect(r.status, `body=${r.body.slice(0, 200)}`).toBe(503);
      const j = JSON.parse(r.body) as Record<string, unknown>;
      expect(j.db).toBe("down");
      expect(j.status).not.toBe("ok");
      expect(String(j.dependency ?? "").toLowerCase(), `dependency=${String(j.dependency ?? "")}`).toBe("database");
      expect(r.body.toLowerCase(), "响应体应含依赖名 database").toContain("database");
    }
  );
});

test("h3 /api/healthz 不被缓存（cache-control 含 no-store）", async () => {
  await withServer({ port: PORT }, async () => {
    const r = await httpRequest({ port: PORT, path: "/api/healthz" });
    expect(r.status).toBe(200);
    const cc = String(r.headers["cache-control"] ?? "").toLowerCase();
    expect(cc, `cache-control=${cc}`).toContain("no-store");
  });
});

test("h4 启动前依赖不可用时就绪检查 503，依赖就绪后转为 200", async () => {
  // 用可开关的 TCP 网关占住 5499：先关闭（库不可达）→ 503；再打开转发到真实 PG → 200。
  const h = await startServer({
    port: DEAD_PORT,
    env: { DATABASE_URL: DEAD_DB_URL },
    waitPath: "/api/healthz",
    timeoutMs: 30000
  });
  try {
    const before = await httpRequest({ port: DEAD_PORT, path: "/api/healthz", timeoutMs: 8000 });
    expect(before.status, `依赖未就绪时 status=${before.status} body=${before.body.slice(0, 160)}`).toBe(503);

    const fwd = await startTcpForwarder(5499, 5433);
    try {
      let ok = false;
      let last = "";
      const deadline = Date.now() + 20000;
      while (Date.now() < deadline) {
        try {
          const x = await httpRequest({ port: DEAD_PORT, path: "/api/healthz", timeoutMs: 5000 });
          last = `${x.status} ${x.body.slice(0, 120)}`;
          if (x.status === 200) {
            const j = JSON.parse(x.body) as Record<string, unknown>;
            if (j.db === "up") {
              ok = true;
              break;
            }
          }
        } catch (err) {
          last = String(err);
        }
        await sleep(300);
      }
      expect(ok, `依赖就绪后应转为 200，最后一次=${last}`).toBe(true);
    } finally {
      await fwd.close();
    }
  } finally {
    await stopServer(h, 4000);
  }
});
