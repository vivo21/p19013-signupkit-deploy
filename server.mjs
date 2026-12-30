// 部署入口（alt 实现）：环境自检 → wx 排他锁 → 自愈拷贝静态资源 → 捕获 HTTP server → 起 standalone。
// 停机契约：SIGTERM 置排空标志（就绪检查 503）→ 保持监听 2 秒等在途请求完成 → server.close() 摘流 → 退出码 0。
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, unlinkSync, writeSync } from "node:fs";
import http from "node:http";
import path from "node:path";

const missing = [];
if (!process.env.DATABASE_URL) missing.push("DATABASE_URL");
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) missing.push("SESSION_SECRET");
if (missing.length) {
  console.error(`[signupkit] missing or invalid env: ${missing.join(", ")}`);
  process.exit(1);
}

const root = process.cwd();
const runDir = path.join(root, ".run");
const pidFile = path.join(runDir, "signupkit.pid");
mkdirSync(runDir, { recursive: true });

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// wx 排他创建：只有一个进程能成功；已有锁文件时看持锁者是否还活着，死了就当陈旧锁清掉重试。
let fd = null;
for (let attempt = 0; attempt < 2 && fd === null; attempt++) {
  try {
    fd = openSync(pidFile, "wx");
  } catch (err) {
    if (err.code !== "EEXIST") throw err;
    const holder = Number.parseInt(readFileSync(pidFile, "utf8").trim(), 10);
    if (Number.isInteger(holder) && holder !== process.pid && isAlive(holder)) {
      console.error(`[signupkit] already running (pid ${holder})`);
      process.exit(1);
    }
    try {
      unlinkSync(pidFile);
    } catch {
      /* 别人抢先清了 */
    }
  }
}
if (fd === null) {
  console.error("[signupkit] failed to acquire .run/signupkit.pid");
  process.exit(1);
}
writeSync(fd, String(process.pid));
closeSync(fd);

process.on("exit", () => {
  try {
    if (Number.parseInt(readFileSync(pidFile, "utf8").trim(), 10) === process.pid) unlinkSync(pidFile);
  } catch {
    /* 已清理 */
  }
});

// 静态资源自愈：standalone 产物不含 .next/static 与 public，启动时若缺失就地从工程目录拷入。
const standalone = path.join(root, ".next", "standalone");
const staticDst = path.join(standalone, ".next", "static");
if (!existsSync(staticDst)) {
  mkdirSync(path.dirname(staticDst), { recursive: true });
  cpSync(path.join(root, ".next", "static"), staticDst, { recursive: true });
}
const publicDst = path.join(standalone, "public");
if (!existsSync(publicDst) && existsSync(path.join(root, "public"))) {
  cpSync(path.join(root, "public"), publicDst, { recursive: true });
}

// 捕获 Next standalone 创建的 HTTP server，并接管 SIGTERM（不让 Next 立即 close）。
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

await import("./.next/standalone/server.js");
