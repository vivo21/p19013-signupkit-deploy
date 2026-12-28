// 对外地址组 3 例（o1–o3）：运行期域名推导与 PUBLIC_ORIGIN 覆盖。
import { afterAll, beforeAll, expect, test } from "vitest";
import { adminQuery, canonicalOf, httpRequest, startServer, stopServer, type ServerHandle } from "./harness.mts";

const PORT_A = 3152; // 不设 PUBLIC_ORIGIN：必须按请求头推导
const PORT_B = 3153; // 设 PUBLIC_ORIGIN：以它为准
let a: ServerHandle;
let b: ServerHandle;
let detailSlug = "";

beforeAll(async () => {
  const rows = await adminQuery<{ slug: string }>("SELECT slug FROM events WHERE id = 2");
  detailSlug = rows[0]?.slug ?? "";
  a = await startServer({ port: PORT_A });
  b = await startServer({ port: PORT_B, env: { PUBLIC_ORIGIN: "https://signup.example.org" } });
});

afterAll(async () => {
  if (a) await stopServer(a);
  if (b) await stopServer(b);
});

const proxyHeaders = {
  Host: "events.example.test",
  "X-Forwarded-Host": "events.example.test",
  "X-Forwarded-Proto": "https"
};

function stripSlash(u: string): string {
  return u.replace(/\/+$/, "");
}

test("o1 反代头下首页 canonical 使用请求域名（不是 localhost）", async () => {
  const r = await httpRequest({ port: PORT_A, path: "/", headers: proxyHeaders });
  expect(r.status).toBe(200);
  const c = canonicalOf(r.body);
  expect(c, "首页应输出 canonical").not.toBe("");
  expect(stripSlash(c), `canonical=${c}`).toBe("https://events.example.test");
});

test("o2 活动详情页的分享链接使用反代域名", async () => {
  expect(detailSlug).not.toBe("");
  const r = await httpRequest({ port: PORT_A, path: `/events/${detailSlug}`, headers: proxyHeaders });
  expect(r.status).toBe(200);
  expect(r.body, `详情页应含 https://events.example.test/events/${detailSlug}`).toContain(
    `https://events.example.test/events/${detailSlug}`
  );
});

test("o3 设置 PUBLIC_ORIGIN 时 canonical 以环境变量为准", async () => {
  const r = await httpRequest({ port: PORT_B, path: "/", headers: proxyHeaders });
  expect(r.status).toBe(200);
  const c = canonicalOf(r.body);
  expect(stripSlash(c), `canonical=${c}`).toBe("https://signup.example.org");
});
