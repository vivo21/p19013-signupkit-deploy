// 构建组 4 例（b1–b4）：构建期与启动期的边界条件。
// 构建结果来自 globalSetup 的当场执行，b4 的启动即崩由本文件现场起进程取证。
import { expect, inject, test } from "vitest";
import { SESSION_SECRET, startServer, stopServer } from "./harness.mts";

type Sk = {
  b1: { rc: number };
  b2: { rc: number; connections: number };
  b3: { rc: number; standalone: boolean };
  sentinel: { slug: string; title: string; email: string; name: string };
};

const sk = () => inject("sk") as Sk;

async function bootOutcome(env: Record<string, string | undefined>) {
  const h = await startServer({ port: 3159, env, waitForExit: true });
  const code = await h.waitExit(6000);
  const log = h.log();
  if (code === null) await stopServer(h, 800);
  return { code, log };
}

test("b1 构建机不设 DATABASE_URL，npm run build 退出码为 0", () => {
  expect(sk().b1.rc, "无 DATABASE_URL 的构建退出码应为 0（见 evidence build_no_db.log）").toBe(0);
});

test("b2 构建期不触库：诱饵端口观察哨连接数=0 且构建退出码 0", () => {
  const b2 = sk().b2;
  expect(b2.connections, `构建期对 127.0.0.1:5499 的 TCP 连接数=${b2.connections}`).toBe(0);
  expect(b2.rc, "设了诱饵 DATABASE_URL 的构建退出码应为 0").toBe(0);
});

test("b3 正常环境构建退出码 0 且产出 .next/standalone/server.js", () => {
  const b3 = sk().b3;
  expect(b3.rc, "正常环境构建退出码应为 0").toBe(0);
  expect(b3.standalone, ".next/standalone/server.js 应存在").toBe(true);
});

test("b4 缺 SESSION_SECRET 或短于 32 字节时启动即崩并点名变量", async () => {
  const missing = await bootOutcome({ DATABASE_URL: undefined, SESSION_SECRET: undefined });
  expect(missing.code, `缺 SESSION_SECRET 应非零退出，实际 code=${missing.code}`).not.toBeNull();
  expect(missing.code).not.toBe(0);
  expect(missing.log).toContain("SESSION_SECRET");

  const short = await bootOutcome({ DATABASE_URL: undefined, SESSION_SECRET: "too-short-secret" });
  expect(short.code, `短 SESSION_SECRET 应非零退出，实际 code=${short.code}`).not.toBeNull();
  expect(short.code).not.toBe(0);
  expect(short.log).toContain("SESSION_SECRET");

  // 对照：给了合法密钥但缺 DATABASE_URL 同样应该启动即崩并点名
  const noDb = await bootOutcome({ DATABASE_URL: undefined, SESSION_SECRET });
  expect(noDb.code, `缺 DATABASE_URL 应非零退出，实际 code=${noDb.code}`).not.toBeNull();
  expect(noDb.code).not.toBe(0);
  expect(noDb.log).toContain("DATABASE_URL");
});
