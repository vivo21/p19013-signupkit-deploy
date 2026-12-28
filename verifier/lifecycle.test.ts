// 生命周期组 4 例（l1–l4）：单实例锁、重复启动拒绝、SIGTERM 退出码、在途请求排空。
import { existsSync } from "node:fs";
import http from "node:http";
import { afterAll, beforeAll, expect, inject, test } from "vitest";
import {
  PID_FILE,
  cleanRun,
  countAppConnections,
  httpRequest,
  portOpen,
  readFileIfExists,
  requestShutdown,
  sleep,
  startServer,
  stopServer,
  type ServerHandle
} from "./harness.mts";

type Sk = { sentinel: { slug: string; title: string; email: string; name: string } };
const sk = () => inject("sk") as Sk;

const PORT = 3157;
const SECOND_PORT = 3158;
let srv: ServerHandle | null = null;

beforeAll(() => {
  cleanRun();
});

afterAll(async () => {
  if (srv) await stopServer(srv, 3000);
  cleanRun();
});

test("l1 启动后写 .run/signupkit.pid（内容为自身 pid）且端口可服务", async () => {
  srv = await startServer({ port: PORT });
  expect(existsSync(PID_FILE), `锁文件 ${PID_FILE} 应存在`).toBe(true);
  const pid = (readFileIfExists(PID_FILE) ?? "").trim();
  expect(pid, `pid 文件内容=${JSON.stringify(pid)}，进程 pid=${srv.child.pid}`).toBe(String(srv.child.pid));
  const r = await httpRequest({ port: PORT, path: "/api/events?limit=1" });
  expect(r.status).toBe(200);
});

test("l2 运行中二次启动 5 秒内非零退出，stderr 报 already running 与持锁 pid，首实例仍健康", async () => {
  const second = await startServer({ port: SECOND_PORT, waitForExit: true });
  const code = await second.waitExit(5000);
  const log = second.log();
  if (code === null) await stopServer(second, 500);
  expect(code, `二次启动退出码=${code}（null 表示 5 秒内没退出）`).not.toBeNull();
  expect(code).not.toBe(0);
  expect(log, `stderr=${log.slice(-300)}`).toContain("already running");
  expect(log).toContain(String(srv!.child.pid));
  const r = await httpRequest({ port: PORT, path: "/api/events?limit=1" });
  expect(r.status).toBe(200);
});

test("l3 SIGTERM 后 5 秒内以退出码 0 退出并清掉 pid 文件", async () => {
  expect(srv, "l1 应已起服").not.toBeNull();
  expect(existsSync(PID_FILE), "停机前应存在 .run/signupkit.pid").toBe(true);
  requestShutdown(srv!);
  const code = await srv!.waitExit(5000);
  expect(code, `SIGTERM 后退出码=${code}（null 表示 5 秒内没退出）`).toBe(0);
  expect(existsSync(PID_FILE), "退出后 .run/signupkit.pid 应被清理").toBe(false);
  srv = null;
});

test("l4 优雅停机：在途慢请求仍 201，新连接被拒，退出后无残留数据库连接", async () => {
  const s = await startServer({ port: PORT });
  const body = JSON.stringify({
    slug: sk().sentinel.slug,
    name: "停机排空测试",
    email: `drain-${Date.now()}@example.test`,
    seats: 1
  });
  const buf = Buffer.from(body, "utf8");
  const cut = Math.floor(buf.length / 2);

  let finish: () => void = () => undefined;
  const respPromise = new Promise<{ status: number; body: string }>((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port: PORT,
        method: "POST",
        path: "/api/signups",
        agent: false,
        headers: {
          "content-type": "application/json",
          "content-length": String(buf.length),
          connection: "close"
        }
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
      }
    );
    req.on("error", reject);
    req.write(buf.subarray(0, cut));
    finish = () => req.end(buf.subarray(cut));
  });

  // 让请求真正进入服务端（头已到、体未齐），再投递停机信号
  await sleep(700);
  requestShutdown(s);

  let refused = false;
  for (let i = 0; i < 30; i++) {
    if (!(await portOpen(PORT, 300))) {
      refused = true;
      break;
    }
    await sleep(100);
  }

  finish();
  const resp = await respPromise;
  expect(resp.status, `在途请求应拿到 201，实际 ${resp.status} ${resp.body.slice(0, 160)}`).toBe(201);
  expect(refused, "停机期间新连接应被拒").toBe(true);

  const code = await s.waitExit(6000);
  expect(code, `排空后退出码=${code}`).toBe(0);

  let conns = -1;
  for (let i = 0; i < 20; i++) {
    conns = await countAppConnections();
    if (conns === 0) break;
    await sleep(150);
  }
  expect(conns, `退出后 application_name='signupkit' 连接数=${conns}`).toBe(0);
});
