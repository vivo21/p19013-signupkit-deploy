# 四轮构建轨迹（任务包如何被反馈推着长大）

本题要求「真实开发场景下、多轮反馈中持续修改并保留既有功能」。
下面按时间顺序记录题包本身经历的四轮：每轮 = 反馈（实测/评审视角）→ 决策 → 改动 → 影响。
最终数字以 `EVIDENCE.md` 的实测台账为准，这里只记演进逻辑。

## 第 1 轮 · 初始构建与判分口径：把「部署排障」变成可执行的断言

**目标**：搭一个开发机 `npm run dev` 正常、照 `deploy/` 样例以 standalone + 反代上线就出事的
Next.js 全栈初始工程（`main`），六类缺陷分别落在六个不同修复面上、互相遮蔽：

1. 构建期取数：首页 `force-static` + 详情页 `generateStaticParams`，`next build` 连库；
2. standalone 缺静态资源：`next build` 只产 `.next/standalone`，`.next/static` 与 `public` 没带；
3. 对外地址写死：`lib/origin.ts` 导出常量 `SITE_ORIGIN = "http://localhost:3113"`，canonical、分享链接、登录/守卫跳转全用它；
4. Cookie 安全属性：登录下发 `sid` 只有 `path` 与 `sameSite`，无 `HttpOnly`、无按协议加 `Secure`；
5. 无健康检查：没有 `/api/healthz`；
6. 生命周期：`server.mjs` 只 `import` 产物并挂 `SIGTERM → process.exit(0)`，无 pid 锁、不排空。

**初始判分器**：6 个测试文件 24 例（b1–b4、s1–s5、o1–o3、c1–c4、h1–h4、l1–l4），
harness 提供 `runBuild`/`listenTcpWatcher`/`startServer`/`stopServer`/`withServer`/`requestShutdown`/`adminQuery`/`signOrganizer`。

**反馈 1**：首跑基线 350s 卡死。定位到 `runBuild` 用 `spawnSync` 阻塞事件循环，
而 b2 的诱饵 TCP 观察哨就开在判分进程内——`next build` 连 5499 时没人 accept，pg 等握手等到超时。
**改动**：`runBuild` 改异步 `spawn` + Promise；观察哨收到连接立刻计数并 `destroy()`；
构建账从 350s 降到 ~100s（基线 103.93s）。

**反馈 2**：`scripts/seed.mjs` 初版容量小于已确认座位（confirmed 508 > capacity 100），活动日期也已过期。
**改动**：容量按 `confirmed seats + GREATEST(10, ceil(seats*0.1))` 回填，活动起始改 2027-01-05，
座位分布 78% 为 1、其余 2–3、4% cancelled；种子输出固定为
`{"seed":20261227,"organizers":8,"events":40,"capacity_sum":6789,"signups":5000,"seats_sum":6424,"cancelled":211}`。
另：globalSetup 插哨兵撞 `events_pkey`（种子显式插 id 未推进序列）→ seed 末尾补 `setval`。

## 第 2 轮 · 参考解落地：正确实现暴露判分器自身的四个坑

**参考解（`solution-ref`）**：`force-dynamic` + `generateMetadata` 用 `siteOrigin()` 读
`PUBLIC_ORIGIN` 或 `x-forwarded-host`/`x-forwarded-proto`；`postbuild.mjs` 拷 `.next/static` 与 `public`；
登录/登出 `res.cookies.set` 带 `httpOnly` + 按 `isHttpsRequest` 加 `secure`，Location 用相对路径；
新增 `/api/healthz` 查 `SELECT version()`；`server.mjs` 环境自检 + `.run/signupkit.pid` 锁 + `exit` 清锁，
不设 `NEXT_MANUAL_SIG_HANDLE` 沿用 Next standalone 的 SIGTERM 排空。

**反馈 1（单实例锁反噬判分器）**：参考解 24/24 首跑成功，但 origin/health 套件报
`server exited early (code 1) [signupkit] already running`——因为单实例锁要求同一时刻只能起一个实例，
而 origin/health 用例各自起服、文件间并行时撞锁。
**改动**：harness 新增 `withServer(opts, fn)` 串行起停；origin/health 每组用例改为在 `withServer` 内断言；
static/cookie/lifecycle 保持文件内单例起服。断言内容未改。

**反馈 2（s3 阈值误杀）**：s3 原定「每个 JS chunk >1KB、页面 chunk >200B」，实测产物
main-app chunk 约 557B、页面 chunk 约 185B，正确实现也红。
**改动**：s3 改为「每个引用 chunk 200 且单块 >50B、首屏 JS 总体积 >20KB」；实测全量拷贝合计 >20KB，
漏拷时单块即 404。TASK §5 同步。

**反馈 3（middleware 相对跳转崩溃）**：h3 未登录访问 `/admin/signups` 时，参考解把
`NextResponse.redirect("/login")` 写成相对地址，Next 15 报 `ERR_INVALID_URL input: '/login'`。
**改动**：middleware 按 `x-forwarded-proto`/`x-forwarded-host`/`host` 拼绝对 URL 后 `NextResponse.redirect(target, 307)`；
h3 接受 `/login` 或同源绝对地址两种形态。

**反馈 4（后台排序歧义）**：h4 要求后台首屏渲染最新哨兵报名，main 原 SQL `ORDER BY id DESC` 中
`id` 被 Postgres 解析为 `events.id` 常数，排序无效。**改动**：`ORDER BY signups.id DESC`，回填 main。

**校准后**：main 21 failed / 3 passed（绿 b3、c3、c4）；solution-ref 24/24。

## 第 3 轮 · 第二正确实现与规避样本：证明「不同正确实现都过、假修复都挂」

**alt-ref（刻意换一套机制）**：`revalidate = 0` + `connection()` 代替 `force-dynamic`；
删掉 middleware，改为后台页面内 `redirect("/login")`；登录/登出改用 `cookies()` 写会话（不再 `res.cookies.set`）；
healthz 每次开独立 `pg.Client`（`SHOW server_version`）；单实例锁改 `openSync(..., "wx")` 排他创建 + 陈旧锁清理；
静态资源改为 `server.mjs` 启动时自愈拷贝（无 postbuild 脚本）。实测 24/24。
（期间修一处自身失误：`server.mjs` 是纯 JS，初稿误带 TS 类型标注导致启动 `SyntaxError`，改后通过。）

**evade-1/2/3（各自只改一处，基于 solution-ref）**：
- evade-1：去掉 `force-static`/`generateStaticParams`，但把查询挪到 `app/page.tsx` 模块顶层 `await` 预热
  → 构建收集页面配置时仍连库：b1 `expected 1 to be +0`、b2 `TCP 连接数=1`，恰红 `{b1, b2}`。
- evade-2：postbuild 只拷 `public/` 与 CSS（`filter` 掉 `.js`）→ s1 列出 7 个 JS chunk 404、s3 首个 chunk 404，恰红 `{s1, s3}`。
- evade-3：healthz 恒 200 `{status:"ok",db:"up",version:"PostgreSQL 17.6"}` → h1 仍绿、h2 红（200 ≠ 503），恰红 `{h2}`。

**结果**：六分支判分账全部落定：main 21F/3P、solution 24P、alt 24P、evade-1 2F（b1,b2）、evade-2 2F（s1,s3）、evade-3 1F（h2）；
`git diff main <branch> -- verifier` 为空（判分器逐字节一致）；禁词扫描 0。

## 第 4 轮 · 交付证据与独立复现：让数字在空目录里重新长出来

**反馈 1**：主仓库工作树文件是 CRLF、克隆是 LF，直接对工作树做哈希清单会在 clone 里 `sha256sum -c` 失败。
**改动**：跟踪文件统一为 LF（`.gitattributes` 已声明 `* text=auto eol=lf`），`MANIFEST.sha256` 按 LF 内容生成 63 项（不含自身）。

**反馈 2**：需要证明「换个空目录也能复现」，而不是只在施工目录里绿。
**改动/实测**：`git clone` 到 `deliverables/_p19013-clone-check` → `npm ci` exit 0（93 包 17s）→
`bash verifier/run.sh` → **21 failed / 3 passed（89.63s）** → `git apply solution/deploy.patch`（exit 0）→
`bash verifier/run.sh` → **24 passed（124.32s）**。原始输出在 `evidence/clone/`。

**文档与台账**：`TASK.md` 回填分支表（§3）与偏差声明（§7）；新增 `README.md`、`SOURCES.md`、
`EVIDENCE.md`、`SELF-CHECK.md`、本文件、`MANIFEST.sha256`；补丁 5 份（solution/alt/evade×3）；
六次判分原始输出与版本/种子入 `evidence/`。

**最终数字**：24 例 = build 4 + static 5 + origin 3 + cookie 4 + health 4 + lifecycle 4；
基线 21F/3P（绿 b3/c3/c4）；solution & alt 各 24/24；evade 恰红 2/2/1 例。
