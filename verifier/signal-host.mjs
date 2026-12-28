// Windows 没有可投递的 SIGTERM：由本脚本把 server.mjs 加载进当前进程，
// 收到 IPC 消息 {signal:"SIGTERM"} 时触发 process.emit("SIGTERM")，等价于 POSIX 上的真实信号。
// POSIX 上判分直接 spawn `node server.mjs` 并发真 SIGTERM，不走这里。
import path from "node:path";
import { pathToFileURL } from "node:url";

const target = process.argv[2];
if (!target) {
  console.error("[signal-host] missing target script");
  process.exit(2);
}

process.on("message", (msg) => {
  if (msg && typeof msg === "object" && typeof msg.signal === "string") {
    process.emit(msg.signal);
  }
});

await import(pathToFileURL(path.resolve(target)).href);
