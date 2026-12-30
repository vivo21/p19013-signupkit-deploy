// 构建解耦组 3 例（b1–b3）：停库/无库构建成功、运行期渲染活动标题与场次、未知活动 404。
import { expect, inject, test } from "vitest";
import { httpRequest, withServer } from "./harness.mts";

type Sk = {
  b1: { noDbRc: number; deadRc: number; connections: number };
  b3: { rc: number; standalone: boolean };
  seedCounts: { organizers: number; events: number; sessions: number; signups: number };
  sentinel: { slug: string; title: string; email: string; name: string; eventId: number };
};

const sk = () => inject("sk") as Sk;

test("b1 停库/无库构建成功：无 DATABASE_URL 与停库诱饵端口两种构建退出码 0，构建期触库连接数 0", () => {
  const b1 = sk().b1;
  expect(b1.noDbRc, "不设 DATABASE_URL 的构建退出码应为 0").toBe(0);
  expect(b1.deadRc, "DATABASE_URL 指向停库端口时构建退出码应为 0").toBe(0);
  expect(b1.connections, `构建期对停库端口 5499 的 TCP 连接数=${b1.connections}`).toBe(0);
});

test("b2 运行期渲染活动标题与场次；种子为 3 主办方 / 40 活动 / 800 场次 / 5000 报名", async () => {
  expect(sk().seedCounts).toEqual({ organizers: 3, events: 40, sessions: 800, signups: 5000 });
  const sentinel = sk().sentinel;
  await withServer({ port: 3153 }, async () => {
    const home = await httpRequest({ port: 3153, path: "/" });
    expect(home.status).toBe(200);
    expect(home.body, `首屏缺少构建后插入的哨兵活动「${sentinel.title}」——数据被烤死在构建期了`).toContain(
      sentinel.title
    );
    const detail = await httpRequest({ port: 3153, path: `/events/${sentinel.slug}` });
    expect(detail.status, `哨兵活动详情 status=${detail.status}`).toBe(200);
    expect(detail.body, "详情页应渲染运行期活动的标题").toContain(sentinel.title);
    expect(detail.body, "详情页应渲染场次计数 20").toContain('data-testid="session-count">20<');
  });
});

test("b3 未知活动详情返回 404", async () => {
  await withServer({ port: 3153 }, async () => {
    const r = await httpRequest({ port: 3153, path: `/events/no-such-event-${Date.now()}` });
    expect(r.status, `status=${r.status}`).toBe(404);
  });
});
