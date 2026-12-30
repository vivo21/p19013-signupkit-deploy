// 停机排空组 5 例（d1–d5）：
// d1 一号进程为 node（从 deploy/start.sh 启动，必须是 exec 而不是 shell 包一层）；
// d2 SIGTERM 后就绪检查转 503；d3 2 秒后新请求不再被路由；
// d4 在途 400 毫秒报名完成且返回 200 并落库；d5 10 秒内退出码 0。
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { afterAll, beforeAll, expect, inject, test } from "vitest";
import {
  DB_URL,
  PID_FILE,
  ROOT,
  SESSION_SECRET,
  adminQuery,
  baseEnv,
  cleanRun,
  getListenerPid,
  getProcessImage,
  getProcessTitle,
  httpRequest,
  portOpen,
  requestShutdown,
  sleep,
  startServer,
  stopServer,
  writeEvidence,
  type ServerHandle
} from "./harness.mts";

type Sk = { sentinel: { slug: string; title: string; email: string; name: string } };
const sk = () => inject("sk") as Sk;

const PORT = 3157;

let srv: ServerHandle | null = null;

beforeAll(() => {
  cleanRun();
});

afterAll(async () => {
  if (srv) await stopServer(srv, 3000);
  cleanRun();
});

function findBash(): string | null {
  const candidates: string[] = [];
  if (process.env.SIGNUPKIT_BASH) candidates.push(process.env.SIGNUPKIT_BASH);
  if (process.platform === "win32") {
    candidates.push(
      "C:\\Program Files\\Git\\bin\\bash.exe",
      "C:\\Program Files\\Git\\usr\\bin\\bash.exe",
      "C:\\Program Files (x86)\\Git\\bin\\bash.exe"
    );
  } else {
    candidates.push("/bin/bash", "/usr/bin/bash");
  }
  for (const c of candidates) if (existsSync(c)) return c;
  const probe = spawnSync(process.platform === "win32" ? "where" : "which", ["bash"], { encoding: "utf8" });
  const first = (probe.stdout ?? "").split(/\r?\n/)[0]?.trim();
  return first && existsSync(first) ? first : null;
}

function stopChild(child: ChildProcess): void {
  if (child.exitCode !== null) return;
  const listener = getListenerPid(PORT);
  if (process.platform === "win32" && child.pid) {
    // 先按进程树杀（bash → node 子进程），再杀入口进程；顺序反了会留下孤儿 node 占住端口。
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { encoding: "utf8" });
  }
  if (listener) {
    try {
      if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(listener), "/T", "/F"], { encoding: "utf8" });
      else process.kill(listener, "SIGKILL");
    } catch {
      /* ignore */
    }
  }
  try {
    child.kill();
  } catch {
    /* ignore */
  }
}

function killListener(port: number): void {
  const pid = getListenerPid(port);
  if (!pid) return;
  try {
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { encoding: "utf8" });
    else process.kill(pid, "SIGKILL");
  } catch {
    /* ignore */
  }
}

test("d1 一号进程为 node：deploy/start.sh 必须 exec 成 node 并亲自监听端口", async () => {
  const bash = findBash();
  expect(bash, "需要 bash 执行 deploy/start.sh").not.toBeNull();
  const entry = path.join(ROOT, "deploy", "start.sh").replace(/\\/g, "/");
  expect(existsSync(entry), `缺少启动样例 ${entry}`).toBe(true);
  const script = readFileSync(entry, "utf8");

  cleanRun();
  const nodeDir = path.dirname(process.execPath);
  const env = baseEnv({
    PORT: String(PORT),
    HOSTNAME: "127.0.0.1",
    DATABASE_URL: DB_URL,
    SESSION_SECRET,
    PATH: `${nodeDir}${path.delimiter}${process.env.PATH ?? ""}`
  });
  const child = spawn(bash!, [entry], {
    cwd: ROOT,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true
  });
  let log = "";
  child.stdout?.on("data", (d) => (log += d.toString()));
  child.stderr?.on("data", (d) => (log += d.toString()));

  try {
    let ready = false;
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) break;
      try {
        const r = await httpRequest({ port: PORT, path: "/api/healthz", timeoutMs: 3000 });
        if (r.status > 0) {
          ready = true;
          break;
        }
      } catch {
        /* not ready yet */
      }
      await sleep(250);
    }
    expect(ready, `deploy/start.sh 未就绪（exitCode=${child.exitCode}）log=${log.slice(-400)}`).toBe(true);

    const listenerPid = getListenerPid(PORT);
    expect(
      listenerPid,
      "找不到监听端口的进程（Linux 需要可读的 /proc 与 procps 的 ps，以及 lsof 或 iproute2 的 ss；Windows 使用系统自带 tasklist/netstat）"
    ).not.toBeNull();
    const exe = getProcessImage(listenerPid!);
    const title = getProcessTitle(listenerPid!);
    writeEvidence(
      "d1-process.txt",
      [
        `platform=${process.platform} ${process.arch}`,
        `node=${process.version}`,
        `entry_pid=${child.pid}`,
        `listener_pid=${listenerPid}`,
        `executable=${exe}`,
        `process_title=${title}`,
        `exec_path=${process.execPath}`
      ].join("\n") + "\n"
    );
    const image = exe.replace(/\\/g, "/").split("/").pop() ?? "";
    expect(
      exe,
      `监听进程 ${listenerPid} 读不到真实可执行文件（Linux 需 /proc/<pid>/exe 或 ps -p <pid> -o exe=）`
    ).not.toBe("");
    expect(
      image,
      `监听进程 ${listenerPid} 的真实可执行文件=${exe}（进程标题=${title}），应为 node；不得用进程标题 ps -o comm= 代替可执行文件`
    ).toMatch(/^node(\.exe)?$/i);
    if (process.platform === "win32") {
      // Windows 上 Git Bash 的 exec 不会复用 Windows PID（仍是 bash→node 进程对），
      // 因此用「启动样例必须是 exec node」+「监听进程映像必须是 node」两条断言；
      // POSIX/容器里 exec 会直接替换 PID，再额外断言监听进程 pid == 入口 pid（即 PID 1）。
      expect(script, "start.sh 必须用 exec node server.mjs 让 node 成为一号进程").toMatch(
        /^\s*exec\s+node\s+server\.mjs\s*$/m
      );
    } else {
      expect(
        String(listenerPid),
        `监听进程 pid=${listenerPid} 应与 start.sh 入口 pid=${child.pid} 相同（shell 未 exec 时会变成 node 子进程）`
      ).toBe(String(child.pid));
      expect(
        path.isAbsolute(exe),
        `监听进程真实可执行文件应为绝对路径（/proc/<pid>/exe 或 ps -o exe=），实际=${exe}`
      ).toBe(true);
      expect(
        realpathSync(exe),
        `监听进程真实可执行文件=${exe} 应与入口启动的 node 二进制=${process.execPath} 是同一文件（解析符号链接后比较）`
      ).toBe(realpathSync(process.execPath));
    }
  } finally {
    stopChild(child);
    await sleep(800);
    killListener(PORT);
    cleanRun();
  }
});

test("d2 SIGTERM 后就绪检查转为 503", async () => {
  killListener(PORT);
  cleanRun();
  srv = await startServer({ port: PORT });
  const before = await httpRequest({ port: PORT, path: "/api/healthz" });
  expect(before.status, "停机前就绪检查应为 200").toBe(200);
  requestShutdown(srv);
  let got503 = false;
  let last = "";
  const deadline = Date.now() + 1500;
  while (Date.now() < deadline) {
    try {
      const r = await httpRequest({ port: PORT, path: "/api/healthz", timeoutMs: 800 });
      last = `${r.status} ${r.body.slice(0, 100)}`;
      if (r.status === 503) {
        got503 = true;
        break;
      }
    } catch (err) {
      last = String(err);
    }
    await sleep(80);
  }
  expect(got503, `SIGTERM 后就绪检查未在 1.5 秒内转 503，最后一次=${last}`).toBe(true);
  const code = await srv.waitExit(10000);
  expect(code, `退出码=${code}`).toBe(0);
  srv = null;
});

test("d3 SIGTERM 2 秒后新请求不再被路由（监听关闭）", async () => {
  killListener(PORT);
  cleanRun();
  const s = await startServer({ port: PORT });
  const before = await httpRequest({ port: PORT, path: "/api/healthz" });
  expect(before.status).toBe(200);
  requestShutdown(s);
  await sleep(2300);
  let reachable = false;
  try {
    const r = await httpRequest({ port: PORT, path: "/api/events?limit=1", timeoutMs: 1000 });
    if (r.status > 0) reachable = true;
  } catch {
    reachable = false;
  }
  expect(reachable, "SIGTERM 2 秒后新请求仍被路由").toBe(false);
  expect(await portOpen(PORT, 300), "SIGTERM 2 秒后端口应已关闭").toBe(false);
  const code = await s.waitExit(10000);
  expect(code, `退出码=${code}`).toBe(0);
});

test("d4 在途 400 毫秒报名请求返回 200 且落库", async () => {
  killListener(PORT);
  cleanRun();
  const s = await startServer({ port: PORT });
  const email = `drain-${Date.now()}@example.test`;
  const body = JSON.stringify({
    slug: sk().sentinel.slug,
    name: "停机排空测试",
    email,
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
  await sleep(600);
  requestShutdown(s);
  // 在途 400 毫秒后完成请求体
  await sleep(400);
  finish();

  const resp = await respPromise;
  expect(resp.status, `在途报名应返回 200，实际 ${resp.status} ${resp.body.slice(0, 160)}`).toBe(200);
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(resp.body) as Record<string, unknown>;
  } catch {
    /* handled below */
  }
  expect(parsed.status, `响应体=${resp.body.slice(0, 160)}`).toBe("confirmed");

  const rows = await adminQuery<{ n: number; status: string }>(
    "SELECT count(*)::int AS n, max(status) AS status FROM signups WHERE email = $1",
    [email]
  );
  expect(rows[0]?.n, `报名邮箱 ${email} 应已落库`).toBe(1);
  expect(rows[0]?.status).toBe("confirmed");

  const code = await s.waitExit(10000);
  expect(code, `排空后退出码=${code}`).toBe(0);
});

test("d5 SIGTERM 后 10 秒内以退出码 0 退出并清理 pid 文件", async () => {
  killListener(PORT);
  cleanRun();
  const s = await startServer({ port: PORT });
  expect(existsSync(PID_FILE), "启动后应存在 .run/signupkit.pid").toBe(true);
  const t0 = Date.now();
  requestShutdown(s);
  const code = await s.waitExit(10000);
  const elapsed = Date.now() - t0;
  expect(code, `SIGTERM 后退出码=${code}`).toBe(0);
  expect(elapsed, `退出耗时 ${elapsed}ms`).toBeLessThanOrEqual(10000);
  expect(existsSync(PID_FILE), "退出后 .run/signupkit.pid 应被清理").toBe(false);
});
