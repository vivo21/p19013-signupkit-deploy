// Cookie 组 4 例（c1–c4）：会话 Cookie 的安全属性与后台可达性。
import { afterAll, beforeAll, expect, test } from "vitest";
import { cookieHeaderOf, httpRequest, startServer, stopServer, type ServerHandle } from "./harness.mts";

const PORT = 3154;
let srv: ServerHandle;
const ORGANIZER = "ops@signupkit.test";

beforeAll(async () => {
  srv = await startServer({ port: PORT });
});

afterAll(async () => {
  if (srv) await stopServer(srv);
});

function login(headers: Record<string, string>) {
  return httpRequest({
    port: PORT,
    method: "POST",
    path: "/api/auth/login",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ email: ORGANIZER })
  });
}

function sidValue(setCookie: string): string {
  const m = /sid=([^;]+)/.exec(setCookie);
  return m ? m[1] : "";
}

test("c1 登录下发的 sid Cookie 带 HttpOnly", async () => {
  const r = await login({ Host: "events.example.test" });
  const sc = cookieHeaderOf(r, "sid");
  expect(sc, `未下发 sid Cookie（status=${r.status}）`).not.toBe("");
  expect(sc.toLowerCase(), `Set-Cookie=${sc}`).toContain("httponly");
});

test("c2 经 HTTPS 反代（X-Forwarded-Proto: https）登录时 sid 带 Secure", async () => {
  const r = await login({ Host: "events.example.test", "X-Forwarded-Proto": "https" });
  const sc = cookieHeaderOf(r, "sid");
  expect(sc).not.toBe("");
  expect(/;\s*secure\b/i.test(sc), `Set-Cookie=${sc}`).toBe(true);
});

test("c3 纯 http 请求登录时 sid 不带 Secure（本地调试不能被弄坏）", async () => {
  const r = await login({ Host: "127.0.0.1:3154" });
  const sc = cookieHeaderOf(r, "sid");
  expect(sc).not.toBe("");
  expect(/;\s*secure\b/i.test(sc), `Set-Cookie=${sc}`).toBe(false);
});

test("c4 用登录拿到的 sid 直接访问 /admin/signups 返回 200（不重定向）", async () => {
  const r = await login({ Host: "events.example.test", "X-Forwarded-Proto": "https" });
  const sid = sidValue(cookieHeaderOf(r, "sid"));
  expect(sid, "登录应下发 sid").not.toBe("");
  const page = await httpRequest({
    port: PORT,
    path: "/admin/signups",
    headers: {
      Host: "events.example.test",
      "X-Forwarded-Proto": "https",
      Cookie: `sid=${sid}`
    }
  });
  expect(page.status, `带合法 sid 访问后台状态=${page.status} location=${page.headers.location ?? ""}`).toBe(200);
  expect(page.body).toContain("报名管理后台");
});
