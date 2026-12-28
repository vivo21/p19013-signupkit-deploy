// 构建后处理（规避样本）：只拷了 public/ 与样式表，漏掉了 JS chunk——
// 页面样式回来了、logo 也回来了，但交互脚本仍然 404。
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
// 只拷 .css（连同目录结构），JS chunk 不拷
cpSync(staticSrc, staticDst, {
  recursive: true,
  filter: (src) => !src.endsWith(".js") && !src.endsWith(".js.map")
});

const publicSrc = path.join(root, "public");
if (existsSync(publicSrc)) {
  const publicDst = path.join(standalone, "public");
  rmSync(publicDst, { recursive: true, force: true });
  cpSync(publicSrc, publicDst, { recursive: true });
}

console.log("[postbuild] public 与 CSS 已拷入 .next/standalone（JS chunk 未拷）");
