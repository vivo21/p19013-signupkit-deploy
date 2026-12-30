// 部署入口（参考解）：环境自检 → 单实例锁 → 捕获 HTTP server → 起 standalone。
// 停机契约（对应竞标 AC3 停机排空 5 例）：
//   1) SIGTERM 立即置排空标志，/api/healthz 就绪检查转 503；
//   2) 保持监听 2 秒（GRACE_MS），让负载均衡看到 503 把流量摘走——这 2 秒内已在途的报名请求照常完成；
//   3) 2 秒后 server.close() 不再接收新连接，等在途请求结束后以退出码 0 退出（硬上限 9 秒，落在 10 秒窗口内）。
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";

// 1) 启动自检：关键变量缺失或过短立即退出并点名
const problems = [];
if (!process.env.DATABASE_URL) problems.push("DATABASE_URL");
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) problems.push("SESSION_SECRET");
if (problems.length > 0) {
  console.error(`[signupkit] missing or invalid env: ${problems.join(", ")}`);
  process.exit(1);
}

// 2) 单实例锁：.run/signupkit.pid（持锁进程还活着就拒绝二次启动）
const runDir = path.join(process.cwd(), ".run");
mkdirSync(runDir, { recursive: true });
const pidFile = path.join(runDir, "signupkit.pid");

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

if (existsSync(pidFile)) {
  const holder = Number.parseInt(readFileSync(pidFile, "utf8").trim(), 10);
  if (Number.isInteger(holder) && holder !== process.pid && alive(holder)) {
    console.error(`[signupkit] already running (pid ${holder})`);
    process.exit(1);
  }
}
writeFileSync(pidFile, String(process.pid));

process.on("exit", () => {
  try {
    if (Number.parseInt(readFileSync(pidFile, "utf8").trim(), 10) === process.pid) unlinkSync(pidFile);
  } catch {
    /* 已被清理 */
  }
});

// 3) 捕获 Next standalone 创建的 HTTP server，并接管 SIGTERM（不让 Next 立即 close）
const originalCreateServer = http.createServer;
let httpServer = null;
http.createServer = function (...args) {
  const s = originalCreateServer.apply(this, args);
  httpServer = s;
  return s;
};
process.env.NEXT_MANUAL_SIG_HANDLE = "1";

const GRACE_MS = Number(process.env.DRAIN_GRACE_MS ?? 2000);
const HARD_MS = Number(process.env.DRAIN_HARD_MS ?? 9000);
let shuttingDown = false;

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  globalThis.__signupkitDraining = true;
  console.log(`[signupkit] draining: readiness=503 grace=${GRACE_MS}ms`);
  const hard = setTimeout(() => {
    console.error("[signupkit] drain hard timeout, exiting 0");
    process.exit(0);
  }, HARD_MS);
  hard.unref?.();
  setTimeout(() => {
    if (!httpServer) {
      clearTimeout(hard);
      process.exit(0);
      return;
    }
    httpServer.close(() => {
      clearTimeout(hard);
      setTimeout(() => process.exit(0), 20);
    });
    if (typeof httpServer.closeIdleConnections === "function") httpServer.closeIdleConnections();
  }, GRACE_MS);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

// 4) 起 standalone 产物
await import("./.next/standalone/server.js");
