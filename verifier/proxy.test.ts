// 反代与 Cookie 组 4 例（p1–p4）：https 头下 Cookie、跳转无循环、外域 Host、直连仍可用。
import { beforeAll, expect, test } from "vitest";
import { adminQuery, canonicalOf, cookieHeaderOf, httpRequest, locationOf, withServer } from "./harness.mts";

const PORT = 3154;
const ORGANIZER = "ops@signupkit.test";
let detailSlug = "";

beforeAll(async () => {
  const rows = await adminQuery<{ slug: string }>("SELECT slug FROM events WHERE id = 2");
  detailSlug = rows[0]?.slug ?? "";
});

const proxyHeaders = {
  Host: "events.example.test",
  "X-Forwarded-Host": "events.example.test",
  "X-Forwarded-Proto": "https"
};

function login(port: number, headers: Record<string, string>) {
  return httpRequest({
    port,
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

test("p1 https 头下登录 Set-Cookie 含 Secure、SameSite=Lax 与 HttpOnly", async () => {
  await withServer({ port: PORT }, async () => {
    const r = await login(PORT, proxyHeaders);
    const sc = cookieHeaderOf(r, "sid");
    expect(sc, `未下发 sid Cookie（status=${r.status}）`).not.toBe("");
    expect(sc.toLowerCase(), `Set-Cookie=${sc}`).toContain("httponly");
    expect(/;\s*secure\b/i.test(sc), `Set-Cookie=${sc}`).toBe(true);
    expect(/;\s*samesite=lax\b/i.test(sc), `Set-Cookie=${sc}`).toBe(true);
  });
});

test("p2 https 头下跳转地址为 https / 相对路径，登录后后台可达且无循环", async () => {
  await withServer({ port: PORT }, async () => {
    const guard = await httpRequest({ port: PORT, path: "/admin/signups", headers: proxyHeaders });
    expect(guard.status, "未登录访问后台应 3xx").toBeGreaterThanOrEqual(300);
    expect(guard.status).toBeLessThan(400);
    const loc = locationOf(guard);
    const allowed = loc === "/login" || loc === "https://events.example.test/login";
    expect(allowed, `未登录 Location=${loc}`).toBe(true);
    expect(loc).not.toContain("localhost");
    expect(loc.startsWith("http://"), `Location 不应是明文 http：${loc}`).toBe(false);

    const loginPage = await httpRequest({ port: PORT, path: "/login", headers: proxyHeaders });
    expect(loginPage.status, "登录页应可达（无循环）").toBe(200);

    const ok = await login(PORT, proxyHeaders);
    expect(ok.status, "合法登录应 303").toBe(303);
    const loginLoc = locationOf(ok);
    const allowedLogin = loginLoc === "/admin/signups" || loginLoc === "https://events.example.test/admin/signups";
    expect(allowedLogin, `登录后 Location=${loginLoc}`).toBe(true);
    expect(loginLoc.startsWith("http://"), `登录后 Location 不应是明文 http：${loginLoc}`).toBe(false);

    const sid = sidValue(cookieHeaderOf(ok, "sid"));
    expect(sid, "登录应下发 sid").not.toBe("");
    const page = await httpRequest({
      port: PORT,
      path: "/admin/signups",
      headers: { ...proxyHeaders, Cookie: `sid=${sid}` }
    });
    expect(page.status, `带合法 sid 访问后台 status=${page.status}`).toBe(200);
  });
});

test("p3 外域 Host 下 canonical 与分享链接使用外域而非 localhost", async () => {
  expect(detailSlug).not.toBe("");
  await withServer({ port: PORT }, async () => {
    const home = await httpRequest({ port: PORT, path: "/", headers: proxyHeaders });
    expect(home.status).toBe(200);
    const c = canonicalOf(home.body).replace(/\/+$/, "");
    expect(c, `首页 canonical=${canonicalOf(home.body)}`).toBe("https://events.example.test");
    const detail = await httpRequest({ port: PORT, path: `/events/${detailSlug}`, headers: proxyHeaders });
    expect(detail.status).toBe(200);
    expect(detail.body).toContain(`https://events.example.test/events/${detailSlug}`);
    expect(detail.body).not.toContain("localhost");
  });
});

test("p4 直连 127.0.0.1 仍可用：首页 200、Cookie 不带 Secure、后台可达", async () => {
  const directHost = `127.0.0.1:${PORT}`;
  await withServer({ port: PORT }, async () => {
    const home = await httpRequest({ port: PORT, path: "/", headers: { Host: directHost } });
    expect(home.status, `直连首页 status=${home.status}`).toBe(200);
    const c = canonicalOf(home.body).replace(/\/+$/, "");
    expect(c, `直连 canonical=${canonicalOf(home.body)}`).toBe(`http://${directHost}`);

    const r = await login(PORT, { Host: directHost });
    const sc = cookieHeaderOf(r, "sid");
    expect(sc).not.toBe("");
    expect(/;\s*secure\b/i.test(sc), `直连 Set-Cookie 不应带 Secure：${sc}`).toBe(false);

    const sid = sidValue(sc);
    const page = await httpRequest({
      port: PORT,
      path: "/admin/signups",
      headers: { Host: directHost, Cookie: `sid=${sid}` }
    });
    expect(page.status, `直连后台 status=${page.status}`).toBe(200);
  });
});
