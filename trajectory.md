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

---

## 附记（2026-12-30 · 订单消息 #6496）：四轮真实轨迹 ↔ 约定三阶段

上面四轮是交付过程的真实记录，原样保留，不合并成三份虚构阶段。竞标原文约定的三阶段是交付时间锚点，
逐项折叠如下（完整对照见 `BID-ALIGNMENT.md`）：

| 约定阶段 | 真实轮次来源 | 交付物 / 证据 |
| --- | --- | --- |
| T0+24h 题面、轨迹与复现脚本 | 第 1 轮（初始构建与判分口径） + 第 2 轮（参考解落地的判分口径部分） | `TASK.md`；`main` 初始 workspace；本文件；`scripts/seed.mjs`、`scripts/migrate.js`、`verifier/run.sh`；`evidence/bid-reconcile/run_main.txt` |
| T0+48h 部署脚本补丁与 24 例 verifier | 第 2 轮（部署脚本、postbuild） + 第 3 轮（第二实现与规避样本） | `solution/deploy.patch`；`alt/fix.patch`；六组 24 例 `verifier/`；`deploy/` 样例 |
| T0+60h 第二实现与双实例证据 | 第 3 轮（alt-ref） + 第 4 轮（证据与克隆复现） + 本次 #6496 双实例实测 | `alt-ref`；`scripts/proxy.mjs`；`deploy/start.sh`；`evidence/bid-reconcile/dual-instance-*` |

## 第 5 轮 · 订单消息 #6496：按中标原文补齐并固定提交（2026-12-30）

**反馈**：买家确认空库问题已解决（#6198 无需重复修复），但指出签约范围与中标方案仍未对齐：
① 现有四轮轨迹/工程目录要逐项对应约定三阶段、初始工程与参考解，并补容器启动样例、独立迁移入口、
同规则 Node 反代桩、8210/8211 双实例经 8212 的实测；② 种子应为 3 主办方 / 40 活动 / 800 场次 / 5000 报名；
③ verifier 应按运行配置/静态/反代与 Cookie/构建/健康/排空 4/4/4/3/4/5 六组，
补 PID 1 为 node、就绪转 503、在途报名 200 且落库、2 秒摘流、shell 包装反例与双解回归；
④ 补 AC3 独立工程师判分器复核记录（可脱敏）。

**决策**：不再把 #6198 的「只需空库修复」解释当最终范围；按买家最新明确要求回归中标原文，全部落为可执行改动与实测证据。

**改动**：

- 数据层：`migrations/001_signupkit.sql` 新增 `sessions` 表（每场活动 20 个场次）；`scripts/seed.mjs` 改为
  3 位主办方、40 场活动、800 个场次、5000 条报名（SEED=20261227 实测计数 `organizers=3, events=40, sessions=800, signups=5000`）；
  详情页渲染场次计数；报名成功状态码由 201 改为 200（对齐竞标「在途报名请求返回 200」）。
- 运行/部署：新增独立迁移入口 `scripts/migrate.js`；新增同规则 Node 反代桩 `scripts/proxy.mjs`；
  新增 `deploy/start.sh`（`exec node server.mjs`）与 `deploy/Dockerfile`（构建期不注入 DATABASE_URL，容器 PID 1 为 node）。
- 排空语义：`solution-ref` 与 `alt-ref` 的 `server.mjs` 捕获 Next standalone 的 HTTP server，
  设置 `NEXT_MANUAL_SIG_HANDLE` 接管 SIGTERM：立即置 `globalThis.__signupkitDraining`（`/api/healthz` 转 503）、
  保持监听 2 秒（默认 `DRAIN_GRACE_MS=2000`，让负载均衡摘流）、`server.close()` 不再接收新连接、等在途请求完成后退出码 0；
  `app/api/healthz/route.ts` 增加排空 503、依赖名 `database` 与 `no-store`。
- verifier：6 个测试文件按竞标六组重写为 `runtime` 4 + `static` 4 + `proxy` 4 + `build` 3 + `health` 4 + `drain` 5 = 24 例。
  d1 从 `deploy/start.sh` 启动并要求 `exec node server.mjs`（POSIX 再断言监听 pid == 入口 pid）；
  d2 断言 SIGTERM 后就绪 503；d3 断言 2 秒后端口关闭；d4 断言在途 400ms 报名返回 200 且落库；d5 断言 10 秒内退出码 0。
  h4 用可开关 TCP 网关模拟依赖从不可用到就绪（503→200）。
- 规避样本：`evade-1/2/3` 同步新判分器并复跑；新增 `evade-shell`（`deploy/start.sh` 去掉 `exec`），只红 d1。
- 证据：分支实跑原始输出、seed 计数、migrate 输出、8210/8211 双实例经 8212 的实测记录存入 `evidence/bid-reconcile/`；
  `solution/deploy.patch`、`alt/fix.patch`、`evidence/evasion/*.patch` 重新生成。

**实测结果**（Node v22.23.4 / PostgreSQL 17.6 / Git Bash；详见 `EVIDENCE.md` 与 `evidence/bid-reconcile/`）：

- solution-ref 24/24；alt-ref 24/24；
- main 3/24（绿 b3、s4、d1）；
- evade-1 23/24（红 b1）；evade-2 23/24（红 s1）；evade-3 21/24（红 h2、h4、d2）；evade-shell 23/24（红 d1）；
- 双实例：8210 与 8211 各自 healthz 200；经 8212 首页轮询 upstream 交替 8211/8210，canonical 为
  `https://events.example.test/`；详情页 share 用外域域名、sessions=20；登录 303 + Set-Cookie `Secure; HttpOnly; SameSite=lax`；
  带 sid 后台 200；报名 200 且 DB 计数 1。

**本轮遗留**：AC3「独立工程师复核记录」不能由 AI 冒充真人，待真实独立工程师按 `review/AC3-REVIEW-PACKET.md` 完成；
本机 Docker 守护未运行，容器样例未实跑；Windows 上 d2–d5 仍用 IPC 等价模拟 SIGTERM（POSIX 真信号路径未实机验证）。
