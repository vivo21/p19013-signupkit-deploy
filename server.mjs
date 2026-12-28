// 部署入口（参考解）：环境自检 → 单实例锁 → 起 standalone。
// 停机：Next 的 standalone 在 SIGTERM/SIGINT 时会先 server.close() 排空在途请求，
// 再关 nextServer，最后 process.exit(0)；这里只挂一个 exit 钩子清 pid 文件，不再自己抢着 exit。
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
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

// 3) 起 standalone 产物（不设 NEXT_MANUAL_SIG_HANDLE：沿用 Next 的排空停机）
await import("./.next/standalone/server.js");
