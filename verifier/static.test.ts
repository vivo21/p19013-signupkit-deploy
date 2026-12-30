// 静态资产组 4 例（s1–s4）：standalone 产物的脚本/CSS/公开图片分发与缺资源响应。
import { afterAll, beforeAll, expect, test } from "vitest";
import { httpRequest, startServer, stopServer, type ServerHandle } from "./harness.mts";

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

test("s1 /_next/static 下首屏脚本全部 200 且 immutable", async () => {
  const home = await httpRequest({ port: PORT, path: "/" });
  expect(home.status).toBe(200);
  const { js } = subresources(home.body);
  expect(js.length, "首屏应引用至少一个 /_next/static 脚本").toBeGreaterThan(0);
  for (const u of js) {
    const r = await httpRequest({ port: PORT, path: u });
    expect(r.status, `${u} 状态`).toBe(200);
    const cc = String(r.headers["cache-control"] ?? "");
    expect(cc, `${u} cache-control=${cc} 应含 immutable`).toContain("immutable");
  }
});

test("s2 首屏样式表 200 且正文大于 1KB", async () => {
  const home = await httpRequest({ port: PORT, path: "/" });
  const { css } = subresources(home.body);
  expect(css.length, "首屏应引用至少一个样式表").toBeGreaterThan(0);
  for (const u of css) {
    const r = await httpRequest({ port: PORT, path: u });
    expect(r.status, `${u} 状态`).toBe(200);
    expect(r.body.length, `${u} 体积 ${r.body.length}`).toBeGreaterThan(1024);
  }
});

test("s3 公开图片 /logo.svg 返回 200 且是 SVG", async () => {
  const r = await httpRequest({ port: PORT, path: "/logo.svg" });
  expect(r.status).toBe(200);
  expect(r.body).toContain("<svg");
});

test("s4 缺失的静态资源返回 404 且不回 HTML", async () => {
  const missing = `/_next/static/chunks/__missing-${Date.now()}.js`;
  const r = await httpRequest({ port: PORT, path: missing });
  expect(r.status, `status=${r.status}`).toBe(404);
  const ct = String(r.headers["content-type"] ?? "");
  expect(ct.toLowerCase(), `content-type=${ct}`).not.toContain("text/html");
  expect(r.body, "404 响应体不应是 HTML 文档").not.toContain("<!DOCTYPE");
});
