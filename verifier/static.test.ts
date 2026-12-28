// 产物组 5 例（s1–s5）：standalone 产物的静态资源分发与数据新鲜度。
import { afterAll, beforeAll, expect, inject, test } from "vitest";
import { httpRequest, sleep, startServer, stopServer, type ServerHandle } from "./harness.mts";

type Sk = { sentinel: { slug: string; title: string; email: string; name: string } };
const sk = () => inject("sk") as Sk;

const PORT = 3151;
let srv: ServerHandle;

beforeAll(async () => {
  srv = await startServer({ port: PORT });
});

afterAll(async () => {
  if (srv) await stopServer(srv);
});

function subresources(html: string): { css: string[]; js: string[] } {
  const css = new Set<string>();
  const js = new Set<string>();
  const re = /(?:href|src)="(\/_next\/static\/[^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const u = m[1];
    if (u.endsWith(".css")) css.add(u);
    else if (u.endsWith(".js")) js.add(u);
  }
  return { css: [...css], js: [...js] };
}

test("s1 首屏 HTML 引用的每个 CSS/JS 子资源都返回 200", async () => {
  const home = await httpRequest({ port: PORT, path: "/" });
  expect(home.status).toBe(200);
  const { css, js } = subresources(home.body);
  expect(css.length + js.length, "首屏应至少引用一个 /_next/static 资源").toBeGreaterThan(0);
  const bad: string[] = [];
  for (const u of [...css, ...js]) {
    const r = await httpRequest({ port: PORT, path: u });
    if (r.status !== 200) bad.push(`${u} -> ${r.status}`);
  }
  expect(bad, `404/非 200 的子资源：${bad.join(", ")}`).toEqual([]);
});

test("s2 首屏引用的样式表 200 且正文大于 1KB", async () => {
  const home = await httpRequest({ port: PORT, path: "/" });
  const { css } = subresources(home.body);
  expect(css.length, "首屏应引用至少一个样式表").toBeGreaterThan(0);
  for (const u of css) {
    const r = await httpRequest({ port: PORT, path: u });
    expect(r.status, `${u} 状态`).toBe(200);
    expect(r.body.length, `${u} 体积 ${r.body.length}`).toBeGreaterThan(1024);
  }
});

test("s3 首屏引用的脚本 chunk 全部 200 且总体积大于 20KB", async () => {
  const home = await httpRequest({ port: PORT, path: "/" });
  const { js } = subresources(home.body);
  expect(js.length, "首屏应引用至少一个 JS chunk").toBeGreaterThan(0);
  let total = 0;
  for (const u of js) {
    const r = await httpRequest({ port: PORT, path: u });
    expect(r.status, `${u} 状态`).toBe(200);
    expect(r.body.length, `${u} 体积 ${r.body.length}`).toBeGreaterThan(50);
    total += r.body.length;
  }
  expect(total, `首屏 JS 总体积 ${total}`).toBeGreaterThan(20000);
});

test("s4 /logo.svg 返回 200 且是 SVG", async () => {
  const r = await httpRequest({ port: PORT, path: "/logo.svg" });
  expect(r.status).toBe(200);
  expect(r.body).toContain("<svg");
});

test("s5 构建后插入的哨兵活动必须出现在首屏（数据新鲜度）", async () => {
  const home = await httpRequest({ port: PORT, path: "/" });
  expect(home.status).toBe(200);
  expect(home.body, `首屏缺少哨兵活动「${sk().sentinel.title}」——数据被烤死在构建期了`).toContain(sk().sentinel.title);
});

// 让未使用的 sleep 导入不报错（保留给后续排障时加等待）
void sleep;
