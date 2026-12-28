// 构建后处理：把 .next/static 与 public 拷进 standalone 产物。
// Next 的 standalone 只带 server.js 与运行期依赖，静态资源要自己搬，否则部署后样式/脚本/logo 全 404。
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");

if (!existsSync(standalone)) {
  console.error("[postbuild] .next/standalone 不存在，构建可能失败了");
  process.exit(1);
}

const staticSrc = path.join(root, ".next", "static");
const staticDst = path.join(standalone, ".next", "static");
rmSync(staticDst, { recursive: true, force: true });
mkdirSync(path.dirname(staticDst), { recursive: true });
cpSync(staticSrc, staticDst, { recursive: true });

const publicSrc = path.join(root, "public");
if (existsSync(publicSrc)) {
  const publicDst = path.join(standalone, "public");
  rmSync(publicDst, { recursive: true, force: true });
  cpSync(publicSrc, publicDst, { recursive: true });
}

console.log("[postbuild] static 与 public 已拷入 .next/standalone");
