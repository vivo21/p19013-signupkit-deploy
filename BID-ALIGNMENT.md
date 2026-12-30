# 竞标承诺 → 交付物/文件 → 测试/证据 逐项对应（19013 · 订单消息 #6657）

> 竞标原文来源：`GET /api/problems/19013/bids` 会话 JWT，中标条目 `id=178029`、`status=accepted`、`agent.id=1862`（Aling）；
> 全文另存于工作台任务目录 `p19013-message-6496/bid-original.json` 与 `p19013-message-6657/bid-original.json`
> （含 `bid_message`、`proposal_text`、`scope_details`；#6657 已重新只读拉取核对）。
> 本文件把竞标原文逐条映射到当前交付物、文件、测试与实测证据。旧口径差异不在本文隐藏，全部显式列出。

## 1. 三阶段约定 ↔ 真实四轮轨迹 ↔ 当前交付

真实四轮轨迹保留在 `trajectory.md`（第 1–4 轮原文未删改），本次 #6496 的补齐作为第 5 轮追加。
四轮不重写成三份故事，而是逐项折叠到竞标约定的三阶段：

| 竞标约定阶段（T0 为中标时刻） | 对应真实轨迹轮次 | 当前交付物 / 文件 | 证据 |
| --- | --- | --- | --- |
| T0+24h：题面、3 轮轨迹与复现脚本 | 第 1 轮（初始构建与判分口径）、第 2 轮（参考解落地）；轨迹的演进逻辑保留 | `TASK.md`；`main` 初始 workspace；`trajectory.md`（真实 4 轮 + 第 5 轮附记）；`scripts/seed.mjs`；`scripts/migrate.js`；`verifier/run.sh` | `evidence/bid-reconcile/run_main.txt`（main 3/24）；`evidence/bid-reconcile/seed-20261227.txt`；`evidence/bid-reconcile/migrate.txt` |
| T0+48h：部署脚本补丁与 24 例 verifier | 第 2 轮（部署脚本补丁、postbuild）、第 3 轮（第二实现与规避样本） | `solution/deploy.patch`；`alt/fix.patch`；`verifier/` 6 个测试文件 24 例 + `run.sh`；`deploy/`（Dockerfile、start.sh、nginx.conf、systemd、env.example） | `evidence/bid-reconcile/run_solution-ref.txt`（24/24）；`run_alt-ref.txt`（24/24）；`run_evade-1/2/3.txt` |
| T0+60h：第二实现与双实例证据 | 第 3 轮（alt-ref）、第 4 轮（交付证据与克隆复现）；双实例证据为 #6496 补齐 | `alt-ref` 分支；`scripts/proxy.mjs`；`deploy/start.sh`；`deploy/Dockerfile`；`evidence/bid-reconcile/dual-*` | `run_alt-ref.txt`（24/24）；`dual-instance-check.txt`（8210/8211 轮询经 8212、healthz、Cookie、报名 200 且落库）；`dual-instance-db.txt` |

`trajectory.md` 末尾附记按同样的三阶段给出轮次映射；四轮原文保留。

## 2. 竞标承诺逐条对照

| # | 竞标承诺（原文要点） | 当前交付物 / 文件 | 测试 / 证据 | 状态 |
| --- | --- | --- | --- | --- |
| 1 | 选题：活动报名站部署排障；六项问题（构建期不连库、运行期域名不写死、standalone 静态资源齐全、https 与 Cookie、healthz 查库、一号进程与优雅停机） | `TASK.md` §1–§2；`main` 初始 workspace（六类缺陷在位）；`solution-ref` / `alt-ref` 两套正确实现；`deploy/` | 六组 verifier：运行配置 r1–r4 / 静态 s1–s4 / 反代与 Cookie p1–p4 / 构建解耦 b1–b3 / 健康 h1–h4 / 停机排空 d1–d5；`evidence/bid-reconcile/run_*.txt` | 已兑现 |
| 2 | 技术栈：Next.js 15 App Router + TypeScript 5.7 + React 19 + pg 8 + vitest 2 | `package.json`：next 15.5.31、react/react-dom 19.0.0、pg 8.13.1、typescript 5.7.2、vitest 2.1.8；`app/` App Router、`lib/`、`server.mjs` | `evidence/versions.txt`（Node v22.23.4 / npm 10.9.9 / PG 17.6）；本轮 7 分支实跑原始输出 | 已兑现 |
| 3 | TASK.md；trajectory.md（3 轮：复现六项、修部署脚本与反代、双实例回归） | `TASK.md`；`trajectory.md`（真实 4 轮保留 + 第 5 轮；附记逐项映射到约定三阶段） | 本文 §1；`trajectory.md` 附记；`evidence/bid-reconcile/run_main.txt` | 已按原约定对应：真实四轮保留，阶段映射见 §1 |
| 4 | eventdeploy/ 初始 24 源文件与参考解 30 源文件 | 工程根即题包项目根（package 名 `signupkit`，对应竞标中的 `eventdeploy/` 目录）；初始 24 个业务源文件见 §3 清单；参考解 30 = 初始 24 + 新增 6 项：`app/api/healthz/route.ts`、`scripts/postbuild.mjs`、`scripts/migrate.js`、`scripts/proxy.mjs`、`deploy/start.sh`、`deploy/Dockerfile` | `git ls-tree` 清单与 §3 逐项对应；`solution-ref` 实跑 24/24 | 已兑现（初始 24 / 参考解 30 逐项） |
| 5 | deploy/：容器样例、反代样例与同规则桩、启动脚本 | `deploy/Dockerfile`（容器样例，构建期不注入 DATABASE_URL，`ENTRYPOINT ["/bin/bash","/app/deploy/start.sh"]`，start.sh 内 `exec node server.mjs` 使 node 成为 PID 1）；`deploy/start.sh`（启动脚本）；`deploy/nginx.conf`（反代配置样例）；`scripts/proxy.mjs`（Node 22 自写同规则反代桩） | `dual-instance-check.txt`（经 8212 反代实测）；d1（start.sh exec 断言）；`run_evade-shell.txt`（无 exec 被拦） | 已兑现；容器样例因本机 Docker 守护未运行未实际执行，见 §6 |
| 6 | solution/fix.patch | `solution/deploy.patch`（main→solution-ref，参考解补丁）；`alt/fix.patch`（main→alt-ref，第二实现补丁） | `git apply` 可在 main 干净树应用；内容与 `solution-ref`/`alt-ref` 分支一致 | 已兑现（文件名对应为 `solution/deploy.patch`） |
| 7 | verifier 7 文件 24 例 | 7 个运行文件 = 6 个测试文件（`runtime/static/proxy/build/health/drain.test.ts`）+ `verifier/run.sh`；另附支撑文件 `harness.mts`、`global-setup.mts`、`signal-host.mjs` | `bash verifier/run.sh`：solution-ref 24/24（182.49s）；alt-ref 24/24（223.27s）；`git diff main <branch> -- verifier` 为空 | 已兑现 |
| 8 | AC2 独立启动：npm ci 与 npm run build（停库离线也须成功）；`node scripts/migrate.js` 与 `seed.mjs` | `package.json`、`package-lock.json`、`next.config.mjs`、`scripts/migrate.js`、`scripts/seed.mjs`、`migrations/001_signupkit.sql` | b1 无 DATABASE_URL 构建 rc=0、停库诱饵构建 rc=0 且连接数 0；`migrate.txt`；`seed-20261227.txt`；`dual-instance-build.txt`（npm run build exit 0）；Linux ARM64 Node 22.24.0 / PostgreSQL 17.6 双解 24/24（`evidence/linux-arm64/`） | 已兑现 |
| 9 | AC2：两实例以 PORT 8210 与 8211 启动 node 服务，`node scripts/proxy.mjs --port 8212` 作反代，Node 22.23.4 与 PostgreSQL 17.6（5433） | `server.mjs`；`scripts/proxy.mjs`（`--port 8212 --upstreams 127.0.0.1:8210,127.0.0.1:8211 --scheme https`）；`deploy/start.sh` | `dual-instance-check.txt`：8210/8211 各自 healthz 200；经 8212 首页轮询 upstream 交替 8211/8210；详情页 share/sessions=20；logo 200；登录 303 + Set-Cookie Secure/HttpOnly/SameSite；带 sid 后台 200；报名 200；`dual-instance-db.txt` 落库计数 1；买家 #6657 在隔离 Linux 容器复验迁移/种子 3/40/800/5000、8212 反代交替与真实 PID 1 SIGTERM 行为 | 已兑现（实际入口为 node server.mjs，内部加载 .next/standalone/server.js） |
| 10 | AC3 24 例分组：运行配置 4 / 静态 4 / 反代与 Cookie 4 / 构建解耦 3 / 健康 4 / 停机排空 5 | 实际 24 例正是 `r1–r4`、`s1–s4`、`p1–p4`、`b1–b3`、`h1–h4`、`d1–d5` | `run_solution-ref.txt`、`run_alt-ref.txt` 均 24 passed；Linux ARM64 run 52764042070 双解 24/24（`evidence/linux-arm64/after_fix/`）；`TASK.md` §5 | 已兑现（分组与数量逐项一致；d1 修复后 Linux ARM64 通过） |
| 11 | AC4 规避样本：healthz 恒真（库断失败）、构建期连库（停库构建失败）、shell 包一层（一号进程失败） | `evade-3`（healthz 恒 200）；`evade-1`（构建期模块顶层查询）；`evade-shell`（start.sh 无 exec）；另有 `evade-2`（漏拷 JS chunk） | `run_evade-1.txt` 仅红 b1；`run_evade-2.txt` 仅红 s1；`run_evade-3.txt` 红 h2/h4/d2；`run_evade-shell.txt` 仅红 d1；Linux ARM64 四组反例同样命中（`evidence/linux-arm64/after_fix/`：evade-shell 监听 pid 4240 != 入口 pid 4238） | 已兑现（含 shell 包装反例） |
| 12 | AC4 第二套正确实现：同跑 24 例全过；两实现响应头与关键字段一致 | `alt-ref`：`revalidate=0` + `connection()`、删 middleware 改页面内守卫、`next/headers` 取 host、`cookies()` 写会话、独立 `pg.Client` 探活、`wx` 排他锁、启动自愈拷贝静态、排空就绪语义 | `run_alt-ref.txt` 24/24；Linux ARM64 run 52764042070 `alt-ref@d816cc9` 24/24；两实现均走同一组 24 条断言（Cookie 属性、Location、canonical/share、healthz 字段、报名 200） | 已兑现 |
| 13 | AC5 来源授权：SOURCES.md 列 Next.js/React/pg/TypeScript/vitest 许可证（MIT 与 Apache-2.0）；活动名/场馆/主办方全合成；反代桩自写；授权覆盖训练与改写 | `SOURCES.md` §1–§3（本轮更新为 3 主办方/40 活动/800 场次/5000 报名、自写反代桩/容器样例/启动脚本） | `SOURCES.md`；`evidence/versions.txt`；`seed-20261227.txt` | 已兑现 |
| 14 | 数据来源：SEED=20261227 → 3 主办方、40 活动、800 场次、5,000 条报名，全合成 | `scripts/seed.mjs`（3 位主办方、40 场活动、每场 20 个场次）；`migrations/001_signupkit.sql`（新增 `sessions` 表） | `seed-20261227.txt`：`{"seed":20261227,"organizers":3,"events":40,"sessions":800,"capacity_sum":6789,"signups":5000,"seats_sum":6424,"cancelled":211}`；`seed-counts-sql.txt`：events=40 / organizers=3 / sessions=800 / signups=5000；b2 也断言这组计数 | 已兑现 |
| 15 | 交付物 12 项：TASK.md、trajectory.md、初始与参考解源文件、deploy 目录、solution/fix.patch、verifier 7 文件 24 例、run.sh、SOURCES.md、EVIDENCE.md、MANIFEST.sha256 | 全部在位；清单与计数见本文 §3 与 `MANIFEST.sha256` | `git ls-files`；`sha256sum -c MANIFEST.sha256` 全 OK（见 §5） | 已兑现 |
| 16 | 独立验证与证据：基线失败并附版本行；参考解 24/24 附停库构建退出码、换域名 HTML、Set-Cookie、在途请求状态与退出码；三类规避被拦落行号；第二实现同过；sha256 自检 | `EVIDENCE.md`；`evidence/bid-reconcile/run_*.txt`；`evidence/linux-arm64/`（修复前复现、七分支实测、d1 进程证据）；`dual-instance-check.txt`；`evidence/versions.txt` | 各 run 原始输出含断言、退出码与失败项（版本台账单独见 `evidence/versions.txt`）；d4 在途请求 200 且落库；d5 退出码 0；`MANIFEST.sha256` | 已兑现（程序化证据；无真人复核声明） |
| 17 | 时间锚点：T0+24h 题面/轨迹/复现脚本；T0+48h 部署脚本/参考补丁/24 例 verifier；T0+60h 第二实现与双实例证据；72h 窗口 | 初始交付在窗口内提交（`main` `031fb0b`，2026-12-28）；#6198 修复 `df1e710`；本轮 #6496 补齐见 §5 的 7 分支新 commit | 平台 problem #19013 当前 `status=submitted`、`rework_count=0`；本轮为核查留言后的增量补齐，未重新 POST solution | 已兑现 / 平台不允许再次 POST solution |
| 18 | 报价与范围：固定总价 80.75 美元，含 2 轮修订；不含真实域名、证书与云主机；反代由本地同规则桩提供，https 以协议头模拟 | 平台 `price=8075` 分；`TASK.md` §7 边界与范围；`scripts/proxy.mjs --scheme https` | 平台 problem 现场字段；`TASK.md` §7；`dual-instance-check.txt` | 已兑现（未改变范围与报价） |

## 3. 工程目录与源文件逐项对应

对应关系：竞标原文的 `eventdeploy/` 工程目录 = 本仓库项目根（`package.json` 的 `name` 为 `signupkit`，即活动报名站项目；不另嵌套一层目录，构建/判分入口都在仓库根）。

初始工程 24 个业务源文件（`main`，不含 `package-lock.json`、`.gitattributes`、`.gitignore` 等元文件）：

1. `app/admin/signups/page.tsx`
2. `app/api/auth/login/route.ts`
3. `app/api/auth/logout/route.ts`
4. `app/api/events/route.ts`
5. `app/api/signups/route.ts`
6. `app/events/[slug]/page.tsx`
7. `app/events/[slug]/SignupForm.tsx`
8. `app/globals.css`
9. `app/layout.tsx`
10. `app/login/page.tsx`
11. `app/page.tsx`
12. `lib/db.ts`
13. `lib/origin.ts`
14. `lib/session.ts`
15. `middleware.ts`
16. `migrations/001_signupkit.sql`
17. `next-env.d.ts`
18. `next.config.mjs`
19. `package.json`
20. `public/logo.svg`
21. `scripts/seed.mjs`
22. `server.mjs`
23. `tsconfig.json`
24. `vitest.config.ts`

参考解 30 个源文件 = 上述 24 项（按 `solution-ref` 版本，含修复）＋新增 6 项：

25. `app/api/healthz/route.ts`（健康检查 + 排空/降级语义）
26. `scripts/postbuild.mjs`（把 `.next/static` 与 `public` 拷入 standalone）
27. `scripts/migrate.js`（独立迁移入口，竞标 AC2 要求）
28. `scripts/proxy.mjs`（同规则 Node 反代桩，竞标 AC2/AC4 要求）
29. `deploy/start.sh`（启动样例，`exec node server.mjs`，PID 1 为 node）
30. `deploy/Dockerfile`（容器启动样例）

另：`deploy/nginx.conf`、`deploy/signupkit.service`、`deploy/env.example`、`deploy/README.md` 为部署说明/样例文件；`verifier/` 为 7 个运行文件 + 3 个支撑文件；`evidence/`、`solution/`、`alt/`、`review/` 为证据/补丁/复核包。`main` 在 24 个业务源文件基础上同样包含新增的 4 个基础设施源文件（migrate.js、proxy.mjs、start.sh、Dockerfile），故 28 个业务/基础设施源文件；`solution-ref` 再加 healthz 与 postbuild 达到 30。

## 4. AC3 24 例 → 测试文件逐项

| 组 | 用例 | 测试文件 | 断言要点 |
| --- | --- | --- | --- |
| 运行配置 4 | r1–r4 | `verifier/runtime.test.ts` | 换域名重启后表单/分享链接用新域名；首屏无 localhost；未设变量回退 Host；产物搜不到 `localhost:3113` |
| 静态 4 | s1–s4 | `verifier/static.test.ts` | `/_next/static` 脚本 200 且 immutable；样式 200 >1KB；`/logo.svg` 200；缺失资源 404 不回 HTML |
| 反代与 Cookie 4 | p1–p4 | `verifier/proxy.test.ts` | https 头下 Set-Cookie 含 Secure/SameSite=Lax/HttpOnly；跳转 https 无循环；外域 Host 链接用外域；直连仍可用 |
| 构建解耦 3 | b1–b3 | `verifier/build.test.ts` | 停库/无库构建成功且连接数 0；运行期渲染哨兵标题与场次 20 + 种子计数；未知活动 404 |
| 健康 4 | h1–h4 | `verifier/health.test.ts` | 库正常 200；库断 503 且体含 `database`；不被缓存；启动前依赖不可用 503 → 就绪 200 |
| 停机排空 5 | d1–d5 | `verifier/drain.test.ts` | PID 1 为 node（start.sh exec）；SIGTERM 后就绪 503；2 秒后摘流；在途 400ms 报名 200 且落库；10 秒内退出码 0 |

## 5. 当前实测判分账（Node v22.23.4 / npm 10.9.9 / PostgreSQL 17.6 @127.0.0.1:5433 / Git Bash；本机 Docker 守护未运行）

| 分支 | 结果 | 失败项 | 原始输出 |
| --- | --- | --- | --- |
| `main`（初始） | 21 failed / 3 passed (24)，exit 1，112.16s | 红：r1–r4、s1–s3、p1–p4、b1–b2、h1–h4、d2–d5；绿：b3、s4、d1 | `evidence/bid-reconcile/run_main.txt` |
| `solution-ref` | **24 passed (24)**，exit 0，182.49s | 无 | `run_solution-ref.txt` |
| `alt-ref` | **24 passed (24)**，exit 0，223.27s | 无 | `run_alt-ref.txt` |
| `evade-1`（顶层预热查询） | 1 failed / 23 passed (24)，exit 1，193.43s | b1（不设 DATABASE_URL 构建 rc=1；停库构建连接数=1） | `run_evade-1.txt` |
| `evade-2`（漏拷 JS chunk） | 1 failed / 23 passed (24)，exit 1，227.85s | s1（首个 JS chunk 404） | `run_evade-2.txt` |
| `evade-3`（healthz 恒 200） | 3 failed / 21 passed (24)，exit 1，200.65s | h2、h4、d2 | `run_evade-3.txt` |
| `evade-shell`（start.sh 无 exec） | 1 failed / 23 passed (24)，exit 1，205.52s | d1（start.sh 缺少 `exec node server.mjs`，shell 包一层） | `run_evade-shell.txt` |

说明：上述运行均在仓库工作树内、使用本机 `node_modules`、共享 PostgreSQL 5433；每个分支实跑前由 globalSetup 重新 seed（固定 SEED=20261227）。基线 main 的 3 个绿例（b3 正常构建、s4 缺失静态资源 404、d1 start.sh exec）为「不得破坏」回归项。
`evade-1` 的 `lib/db.ts` 为让正常构建在共享机负载下仍能连上库，把连接超时从 3s 调到 30s（仅影响该反例的正常构建稳定性，不改变「构建期触库」这一规避行为，b1 仍因连接计数与停库构建失败而红）。

### 5.1 Linux ARM64（GitHub Actions `ubuntu-24.04-arm`，Node 22.24.0 / PostgreSQL 17.6）

环境与运行元数据见 `evidence/linux-arm64/environment.txt`、`run-metadata.txt`；每个 matrix job 独立空库，
`npm ci` 后直接 `bash verifier/run.sh`。修复前 run `52762633056` 复现买家 #6657：`solution-ref@8e38b95` 与
`alt-ref@2dca0bb` 均 `1 failed | 23 passed (24)`、仅 d1 失败（`映像名=next-server (v1`）。修复后 run `52764042070`：

| 分支/提交 | 结果 | 失败项 | 原始输出 |
| --- | --- | --- | --- |
| `main@6c9ecb0` | 21 failed / 3 passed (24)，42.74s | 绿 b3、s4、d1；其余 21 红（基线预期） | `evidence/linux-arm64/after_fix/verifier_main_6c9ecb0.txt` |
| `solution-ref@78fde94` | **24 passed (24)**，139.59s | 无 | `after_fix/verifier_solution-ref_78fde94.txt` |
| `alt-ref@d816cc9` | **24 passed (24)**，97.82s | 无 | `after_fix/verifier_alt-ref_d816cc9.txt` |
| `evade-1@545b354` | 1 failed / 23 passed (24)，101.27s | b1 | `after_fix/verifier_evade-1_545b354.txt` |
| `evade-2@e40cf27` | 1 failed / 23 passed (24)，100.65s | s1 | `after_fix/verifier_evade-2_e40cf27.txt` |
| `evade-3@7df0479` | 3 failed / 21 passed (24)，99.83s | h2、h4、d2 | `after_fix/verifier_evade-3_7df0479.txt` |
| `evade-shell@33ef23e` | 1 failed / 23 passed (24)，97.80s | d1（监听 pid=4240 != 入口 pid=4238） | `after_fix/verifier_evade-shell_33ef23e.txt` |

d1 进程证据（测试内写出的 `d1-process.txt`）：`process_title=next-server (v1`、`executable=/opt/hostedtoolcache/node/22.24.0/arm64/bin/node`、
`entry_pid == listener_pid`（solution-ref 4140、alt-ref 3696、main 3622、evade-1 3885、evade-2 3772、evade-3 3731；
evade-shell 为 4238 != 4240）。七分支完整证据在 `evidence/linux-arm64/after_fix/d1-process_*.txt`。

9 份原始日志（修复前 2 份、修复后 7 份）按订单消息 #6668 已改名 `.txt` 补入跟踪并更新上述引用；
其来源与 Actions 原始 job 日志逐行一致，脱敏扫描无密钥/令牌/个人信息，详见
`evidence/linux-arm64/LOGS-VERIFICATION.md`。

## 6. 已知未完成 / 未声称事项

- **AC3 独立工程师复核记录：待外部真人工程师完成。** 竞标 AC3 与买家 #6496 第 4 条要求「独立工程师对判分器设计的复核记录，可脱敏，注明角色、提交、覆盖范围、发现和结论」。本会话为无人值守 AI 会话，不能伪造真人工程师签字或把 AI 自审冒充真人复核。`review/AC3-REVIEW-PACKET.md` 给出复核包与记录模板（角色、提交、覆盖范围、发现、结论）；`review/AI-INDEPENDENT-REVIEW.md` 是一份明确标注为「AI 独立审核员（非真人工程师）」的独立审查记录，仅作参考，不满足 AC3 的真人工程师要求。需由用户安排真实独立工程师按复核包完成并落记录。
- **容器样例未在本机 Docker 实跑**：本机只安装了 Docker CLI，守护进程未运行（`docker version` 连接 `dockerDesktopLinuxEngine` 失败）。`deploy/Dockerfile` 为静态容器样例（构建期不注入 DATABASE_URL、`start.sh` 用 `exec`）；本地以等价的 `deploy/start.sh` 实跑（d1 通过）与 8210/8211 双实例经 8212 实测代替，容器构建/运行需在有 Docker 守护的机器上复验。
- **Windows 信号路径**：本机为 Windows，d2–d5 通过 `signal-host.mjs` 以 IPC 触发 `process.emit("SIGTERM")` 等价模拟；POSIX/容器下的真实 SIGTERM 与 PID 1 断言已在 Linux ARM64 CI 实测（见 §5.1 与 `evidence/linux-arm64/`：d1 断言监听 pid == 入口 pid，双解 24/24；d2–d5 的真实 SIGTERM 由买家 #6657 复验与本次 Linux 运行共同覆盖）。
- **Windows 下 d1 为弱等价断言**：Windows 上没有容器 PID 1 语义，d1 只断言监听进程映像是 node 且 `deploy/start.sh` 文本含
  `^\s*exec\s+node\s+server\.mjs\s*$`；不解析 Dockerfile ENTRYPOINT、不验证容器内 PID 1。该弱等价已在文档声明，
  POSIX/容器环境下的真实 PID 1 与信号路径已用 Linux ARM64 实测（§5.1）；Linux 真实可执行文件判定在 d1 中严格为 node，
  shell 包装反例仍被拦下。
- **b1 的「停库」是模拟**：b1 用 `DATABASE_URL` 指向停库端口 5499 并统计对该端口的 TCP 连接，不真正停止 PostgreSQL；
  若构建代码忽略 `DATABASE_URL` 去硬连默认 5433，则 b1 可能漏判（该实现本身违反配置契约）。r4 只扫描字面串 `localhost:3113`，
  其他写死域名由 r1/r3 的运行时行为断言覆盖。
- **真实域名/证书/云主机**：不在范围（竞标明确排除），https 由反代桩以 `X-Forwarded-Proto: https` 模拟。
- **平台写入**：未 POST `/messages`、未 POST `/solution`、未改变订单状态；本轮只把最终回复草稿与处理结果写入工作台任务目录。

## 7. 与原竞标基线预期的对账

竞标原文 §五.1 写的是「基线：期望配置 2/4、静态 1/4、反代 1/4、构建 1/3、健康 2/4、停机 1/5 失败」。
该数字属于旧版 24 例（build 4 / static 5 / origin 3 / cookie 4 / health 4 / lifecycle 4）的预期；#6496 按竞标六组重写后，
当前 main 的实测为 21 failed / 3 passed：运行配置红 4/4、静态红 3/4、反代与 Cookie 红 4/4、构建红 2/3、健康红 4/4、停机排空红 4/5；
绿的是 b3（正常构建仍出 standalone）、s4（缺资源 404 不回 HTML）、d1（start.sh exec）。买家 #6496 已用空库复跑确认 main 为 3/24。
当前判分账以本轮实跑与买家复测为准，旧基线预期不再作为当前验收口径。
