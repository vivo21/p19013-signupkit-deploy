// 对外地址组 3 例（o1–o3）：运行期域名推导与 PUBLIC_ORIGIN 覆盖。
// 单实例锁下同一时刻只起一个实例：每个用例用 withServer 各自起停。
import { beforeAll, expect, test } from "vitest";
import { adminQuery, canonicalOf, httpRequest, withServer } from "./harness.mts";

const PORT_A = 3152; // 不设 PUBLIC_ORIGIN：必须按请求头推导
const PORT_B = 3153; // 设 PUBLIC_ORIGIN：以它为准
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

function stripSlash(u: string): string {
  return u.replace(/\/+$/, "");
}

test("o1 反代头下首页 canonical 使用请求域名（不是 localhost）", async () => {
  await withServer({ port: PORT_A }, async () => {
    const r = await httpRequest({ port: PORT_A, path: "/", headers: proxyHeaders });
    expect(r.status).toBe(200);
    const c = canonicalOf(r.body);
    expect(c, "首页应输出 canonical").not.toBe("");
    expect(stripSlash(c), `canonical=${c}`).toBe("https://events.example.test");
  });
});

test("o2 活动详情页的分享链接使用反代域名", async () => {
  expect(detailSlug).not.toBe("");
  await withServer({ port: PORT_A }, async () => {
    const r = await httpRequest({ port: PORT_A, path: `/events/${detailSlug}`, headers: proxyHeaders });
    expect(r.status).toBe(200);
    expect(r.body, `详情页应含 https://events.example.test/events/${detailSlug}`).toContain(
      `https://events.example.test/events/${detailSlug}`
    );
  });
});

test("o3 设置 PUBLIC_ORIGIN 时 canonical 以环境变量为准", async () => {
  await withServer({ port: PORT_B, env: { PUBLIC_ORIGIN: "https://signup.example.org" } }, async () => {
    const r = await httpRequest({ port: PORT_B, path: "/", headers: proxyHeaders });
    expect(r.status).toBe(200);
    const c = canonicalOf(r.body);
    expect(stripSlash(c), `canonical=${c}`).toBe("https://signup.example.org");
  });
});
