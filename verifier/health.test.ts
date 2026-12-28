// 健康检查组 4 例（h1–h4）：探活、降级、未登录拦截与登录流。
// 单实例锁下同一时刻只起一个实例：每个用例用 withServer 各自起停。
import { expect, inject, test } from "vitest";
import {
  DEAD_DB_URL,
  cookieHeaderOf,
  httpRequest,
  locationOf,
  withServer
} from "./harness.mts";

type Sk = { sentinel: { slug: string; title: string; email: string; name: string } };
const sk = () => inject("sk") as Sk;

const PORT = 3155;
const DEAD_PORT = 3156;

const proxyHeaders = {
  Host: "events.example.test",
  "X-Forwarded-Host": "events.example.test",
  "X-Forwarded-Proto": "https"
};

test("h1 /api/healthz 返回 200，db=up 且带 PostgreSQL 主版本串", async () => {
  await withServer({ port: PORT }, async () => {
    const r = await httpRequest({ port: PORT, path: "/api/healthz" });
    expect(r.status, `body=${r.body.slice(0, 200)}`).toBe(200);
    let j: Record<string, unknown> = {};
    try {
      j = JSON.parse(r.body) as Record<string, unknown>;
    } catch {
      throw new Error(`healthz 应返回 JSON，实际：${r.body.slice(0, 200)}`);
    }
    expect(j.status).toBe("ok");
    expect(j.db).toBe("up");
    expect(String(j.version ?? ""), `version=${String(j.version ?? "")}`).toMatch(/17\./);
  });
});

test("h2 数据库不可达时 /api/healthz 返回 503 且 db=down", async () => {
  await withServer({ port: DEAD_PORT, env: { DATABASE_URL: DEAD_DB_URL } }, async () => {
    const r = await httpRequest({ port: DEAD_PORT, path: "/api/healthz" });
    expect(r.status, `body=${r.body.slice(0, 200)}`).toBe(503);
    let j: Record<string, unknown> = {};
    try {
      j = JSON.parse(r.body) as Record<string, unknown>;
    } catch {
      throw new Error(`healthz 应返回 JSON，实际：${r.body.slice(0, 200)}`);
    }
    expect(j.db).toBe("down");
    expect(j.status).not.toBe("ok");
  });
});

test("h3 未登录访问 /admin/signups 3xx 到同源 /login", async () => {
  await withServer({ port: PORT }, async () => {
    const r = await httpRequest({ port: PORT, path: "/admin/signups", headers: proxyHeaders });
    expect(r.status, "应 3xx").toBeGreaterThanOrEqual(300);
    expect(r.status).toBeLessThan(400);
    const loc = locationOf(r);
    const sameOrigin = loc === "/login" || loc === "https://events.example.test/login";
    expect(sameOrigin, `Location=${loc}（应为 /login 或 https://events.example.test/login）`).toBe(true);
    expect(loc).not.toContain("localhost");
  });
});

test("h4 登录失败路径 400/401；合法登录 303 落同源后台并渲染最新哨兵报名", async () => {
  await withServer({ port: PORT }, async () => {
    const bad = await httpRequest({
      port: PORT,
      method: "POST",
      path: "/api/auth/login",
      headers: { "content-type": "application/json", ...proxyHeaders },
      body: JSON.stringify({ email: "not-an-email" })
    });
    expect(bad.status, "邮箱格式非法应 400").toBe(400);

    const unknown = await httpRequest({
      port: PORT,
      method: "POST",
      path: "/api/auth/login",
      headers: { "content-type": "application/json", ...proxyHeaders },
      body: JSON.stringify({ email: "nobody@signupkit.test" })
    });
    expect(unknown.status, "主办方不存在应 401").toBe(401);

    const ok = await httpRequest({
      port: PORT,
      method: "POST",
      path: "/api/auth/login",
      headers: { "content-type": "application/json", ...proxyHeaders },
      body: JSON.stringify({ email: "ops@signupkit.test" })
    });
    expect(ok.status, "合法登录应 303").toBe(303);
    const loc = locationOf(ok);
    const sameOrigin = loc === "/admin/signups" || loc === "https://events.example.test/admin/signups";
    expect(sameOrigin, `Location=${loc}（应为 /admin/signups 或 https://events.example.test/admin/signups）`).toBe(true);

    const sid = /sid=([^;]+)/.exec(cookieHeaderOf(ok, "sid"))?.[1] ?? "";
    expect(sid).not.toBe("");
    const page = await httpRequest({
      port: PORT,
      path: "/admin/signups",
      headers: { ...proxyHeaders, Cookie: `sid=${sid}` }
    });
    expect(page.status).toBe(200);
    expect(page.body, `后台首屏应含哨兵报名「${sk().sentinel.name}」`).toContain(sk().sentinel.name);
  });
});
