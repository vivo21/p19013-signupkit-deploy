// 部署入口（alt 实现）：环境自检 → wx 排他锁 → 自愈拷贝静态资源 → 起 standalone。
// 停机沿用 Next standalone 自带的 SIGTERM 排空（server.close 等连接清空后 process.exit(0)）。
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, unlinkSync, writeSync } from "node:fs";
import path from "node:path";

const missing: string[] = [];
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

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// wx 排他创建：只有一个进程能成功；已有锁文件时看持锁者是否还活着，死了就当陈旧锁清掉重试。
let fd: number | null = null;
for (let attempt = 0; attempt < 2 && fd === null; attempt++) {
  try {
    fd = openSync(pidFile, "wx");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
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

await import("./.next/standalone/server.js");
