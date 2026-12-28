// 部署入口：起 standalone 产物（next build 产出 .next/standalone/server.js）。
// 上线时加了一段"优雅停机"：收到 SIGTERM 就退出。
await import("./.next/standalone/server.js");

process.on("SIGTERM", () => {
  process.exit(0);
});
