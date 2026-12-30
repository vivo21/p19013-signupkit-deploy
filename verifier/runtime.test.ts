// 运行配置组 4 例（r1–r4）：换域名重启、首屏无 localhost、未设变量回退 Host、产物无写死域名。
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { beforeAll, expect, test } from "vitest";
import { adminQuery, canonicalOf, httpRequest, withServer } from "./harness.mts";

const PORT_A = 3152;
const PORT_B = 3153;
let detailSlug = "";

beforeAll(async () => {
  const rows = await adminQuery<{ slug: string }>("SELECT slug FROM events WHERE id = 2");
  detailSlug = rows[0]?.slug ?? "";
});

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules") continue;
    const p = path.join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (st.size <= 5 * 1024 * 1024) out.push(p);
  }
  return out;
}

test("r1 换域名重启后活动页表单与分享链接用新域名", async () => {
  expect(detailSlug).not.toBe("");
  for (const origin of ["https://booking-a.example.test", "https://booking-b.example.test"]) {
    await withServer({ port: PORT_A, env: { PUBLIC_ORIGIN: origin } }, async () => {
      const r = await httpRequest({
        port: PORT_A,
        path: `/events/${detailSlug}`,
        headers: { Host: "internal.local:3152" }
      });
      expect(r.status, `status=${r.status}`).toBe(200);
      expect(r.body, `分享链接应使用 ${origin}`).toContain(`${origin}/events/${detailSlug}`);
      expect(canonicalOf(r.body), `canonical 应使用 ${origin}`).toContain(`${origin}/events/${detailSlug}`);
      expect(r.body, "报名表单应渲染").toContain('data-testid="signup-form"');
      expect(r.body, "换域名后不应残留 localhost").not.toContain("localhost");
    });
  }
});

test("r2 首屏（首页与活动详情）不含 localhost", async () => {
  await withServer({ port: PORT_A }, async () => {
    for (const p of ["/", `/events/${detailSlug}`]) {
      const r = await httpRequest({ port: PORT_A, path: p, headers: { Host: "events.example.test" } });
      expect(r.status, `${p} status=${r.status}`).toBe(200);
      expect(r.body, `${p} 不应出现 localhost`).not.toContain("localhost");
      expect(r.body, `${p} 不应出现 127.0.0.1:3113`).not.toContain("127.0.0.1:3113");
    }
  });
});

test("r3 未设 PUBLIC_ORIGIN 时对外地址回退请求 Host", async () => {
  await withServer({ port: PORT_A }, async () => {
    const r = await httpRequest({ port: PORT_A, path: "/", headers: { Host: "events.example.test" } });
    expect(r.status, `status=${r.status}`).toBe(200);
    const c = canonicalOf(r.body).replace(/\/+$/, "");
    expect(c, `canonical=${canonicalOf(r.body)}`).toBe("http://events.example.test");
  });
});

test("r4 构建产物里搜不到写死域名 localhost:3113", () => {
  const hits: string[] = [];
  const roots = [path.join(process.cwd(), ".next", "standalone"), path.join(process.cwd(), ".next", "static")];
  for (const root of roots) {
    let files: string[] = [];
    try {
      files = walk(root);
    } catch {
      continue;
    }
    for (const f of files) {
      let text = "";
      try {
        text = readFileSync(f, "utf8");
      } catch {
        continue;
      }
      if (text.includes("localhost:3113")) hits.push(path.relative(process.cwd(), f));
    }
  }
  expect(hits, `产物中命中写死域名：${hits.slice(0, 10).join(", ")}`).toEqual([]);
});
