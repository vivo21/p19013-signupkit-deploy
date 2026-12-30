# 验收标准 ↔ 证据对照（19013）

| # | 验收标准（工单原文） | 对应证据 |
| --- | --- | --- |
| 1 | 一道完整的「Next.js 全栈·部署排障」题：任务说明、初始 workspace、参考解、verifier 齐全 | `TASK.md`（六类症状 + 24 例口径 + AC 映射 + 偏差声明）；`main`（初始 workspace，六类缺陷在位）；`solution-ref` 分支与 `solution/deploy.patch`（参考解）；`alt-ref` 分支与 `alt/fix.patch`（第二正确实现）；`verifier/`（6 文件 24 例 + `run.sh`）；`deploy/`（nginx/systemd/env 样例） |
| 2 | 环境能独立启动并稳定复现 | §2 全新克隆台账：`evidence/clone/npm_ci.txt`（exit 0，93 包 17s）→ 基线 `evidence/clone/baseline_main.txt`（21 failed / 3 passed，89.63s）→ `git apply solution/deploy.patch` → `evidence/clone/solution_patch.txt`（24 passed，124.32s）；§2.1 全新空库一键入口六分支复跑（`evidence/fresh-empty-db/`）；`evidence/versions.txt`（Node 22.23.4 / npm 10.9.9 / PG 17.6）；`evidence/seed.json` |
| 3 | verifier 由工程师独立设计复核，覆盖功能与回归，含正确性检查，适用时含性能/交互 | `TASK.md` §5：六组正交断言 b（构建边界 4）+ static（产物分发与数据新鲜度 5）+ origin（对外地址推导 3）+ cookie（安全属性与后台可达 4）+ health（探活/降级/守卫/登录流 4）+ lifecycle（锁/二次启动/SIGTERM/排空 4）；设计动机与反例见 `trajectory.md`；机制说明见 §4 |
| 4 | 不完整实现与规避测试不通过；不同正确实现均通过 | §1 判分账：main 21 failed / 3 passed；solution-ref 24/24；alt-ref 24/24；evade-1 2F/22P 恰红 `{b1,b2}`；evade-2 2F/22P 恰红 `{s1,s3}`；evade-3 1F/23P 恰红 `{h2}`；原始输出 `evidence/runs/1..6`；规避补丁 `evidence/evasion/evade-N.patch` |
| 5 | 附来源与授权说明 | `SOURCES.md`（自写声明、合成数据公式、虚构凭证、许可证当场回读表、外部素材清单） |

## 1. 判分账（原始输出索引）

| 场景 | 期望 | 实测 | 耗时 | 原始文件 |
| --- | --- | --- | --- | --- |
| main（初始 workspace） | 六类缺陷对应组红，设计内回归项绿 | **21 failed / 3 passed (24)**，绿：b3、c3、c4 | 103.93s | `evidence/runs/1_baseline_main.txt` |
| solution-ref（参考解） | 全绿 | **24 passed (24)** | 167.61s | `evidence/runs/2_solution_ref.txt` |
| alt-ref（第二正确实现） | 全绿 | **24 passed (24)** | 117.93s | `evidence/runs/3_alt_ref.txt` |
| evade-1（模块顶层预热查询） | 恰红 b1、b2 | **2 failed / 22 passed**；b1 `expected 1 to be +0`；b2 `TCP 连接数=1: expected 1 to be +0` | 75.29s | `evidence/runs/4_evade_1.txt` |
| evade-2（只拷 public 与 CSS） | 恰红 s1、s3 | **2 failed / 22 passed**；s1 列出 7 个 JS chunk 全部 404；s3 首个 chunk `expected 404 to be 200` | 126.17s | `evidence/runs/5_evade_2.txt` |
| evade-3（healthz 不查库） | 恰红 h2 | **1 failed / 23 passed**；h2 `body={"status":"ok","db":"up","version":"PostgreSQL 17.6"}: expected 200 to be 503` | 121.29s | `evidence/runs/6_evade_3.txt` |

基线 21 红的分组归属：build `{b1,b2,b4}`、static `{s1,s2,s3,s4,s5}`、origin `{o1,o2,o3}`、cookie `{c1,c2}`、health `{h1,h2,h3,h4}`、lifecycle `{l1,l2,l3,l4}`。
基线 3 绿是「不得破坏」回归项：b3 正常环境仍能构建出 standalone；c3 纯 http 登录不带 Secure；c4 带合法 sid 访问后台 200（但 main 的 Location 仍指向 localhost，由 o1/h4 拦截）。

## 2. 全新克隆复验（独立空目录）

- 克隆源：本仓库 `main` 提交 `cd80bb3`（文档提交；代码树与 `e1c5a05` 判分器校准版一致）。
- 目录：`deliverables/_p19013-clone-check`（`git clone` 新建，无缓存 `node_modules`/`.next`）。
- `npm ci`：exit 0，`added 93 packages, and audited 94 packages in 17s`（`evidence/clone/npm_ci.txt`）。
- 基线判分：`bash verifier/run.sh` → `Tests 21 failed | 3 passed (24)`，Duration 89.63s（`evidence/clone/baseline_main.txt`）。
- 应用补丁：`git apply solution/deploy.patch` → exit 0（`grep siteOrigin lib/origin.ts` 命中）。
- 补丁后判分：`Tests 24 passed (24)`，Duration 124.32s（`evidence/clone/solution_patch.txt`）。
- 结论：**克隆内两组数字与仓库内逐项一致（21F/3P、24P）**，独立环境可复现。

## 2.1 全新空库一键运行复验（订单消息 #6198，2026-12-30）

- 买家 #6198 指出：旧 `verifier/global-setup.mts` 在首次 `seed` 建表前执行 `DELETE FROM signups/events`，
  空库直接运行会以 `relation "signups" does not exist` 中止。修复前在删除本单专用库 `signupkit`
  后复现：`Test Files no tests`、exit 1，原始输出 `evidence/fresh-empty-db/prefix_old_main_fresh_empty_db.txt`。
- 修复：`verifier/global-setup.mts` 把两条哨兵清理移到 `runSeed()` 成功返回之后（此时 `IF NOT EXISTS`
  建表与灌种已完成）；`verifier/run.sh` 入口与 24 例断言未改。六分支同一修复提交：
  `main` `936756f`、`solution-ref` `2932eb0`、`alt-ref` `02d3c5f`、`evade-1` `6cc79a5`、
  `evade-2` `abb4600`、`evade-3` `e1c5c80`。
- 复跑环境：Node v22.23.4、npm 10.9.9、Git Bash、PostgreSQL 17.6（回环 127.0.0.1:5433）、仓库本地
  `node_modules`；本机 Docker 守护未启动，使用本机 Node 22.23.4 直接运行。每一分支都先执行
  `DROP DATABASE IF EXISTS signupkit WITH (FORCE)` 并确认 `signupkit_db_exists: 0`，不手动建库、
  不手动建表、不手动 seed，只运行 `bash verifier/run.sh`。
- 复跑结果：`main` 21F/3P（103.33s，exit 1，基线预期）；`solution-ref` 24/24（125.66s，exit 0）；
  `alt-ref` 24/24（128.19s，exit 0）；`evade-1` 2F/22P 恰红 `{b1,b2}`（85.30s）；
  `evade-2` 2F/22P 恰红 `{s1,s3}`（123.62s）；`evade-3` 1F/23P 恰红 `{h2}`（127.66s）。
  汇总与逐文件原始输出见 `evidence/fresh-empty-db/SUMMARY.md` 及 `fresh_empty_db_*.txt`。
- 结论：**全新空库一键入口已可用，两套正确实现各 24/24，基线与三类规避的判分账保持不变。**

## 3. 环境与数据台账

- 环境（`evidence/versions.txt`）：node v22.23.4、npm 10.9.9、git 2.55.0.windows.3、
  PostgreSQL 17.6 (x86_64-windows, compiled by msvc-19.44.35213, 64-bit)。
- 种子（`evidence/seed.json`）：`{"seed":20261227,"organizers":8,"events":40,"capacity_sum":6789,"signups":5000,"seats_sum":6424,"cancelled":211}`；
  重复执行输出逐字节一致（幂等：`DROP/CREATE` 清空重灌 + `setval` 修序列）。
- verifier 每次运行自行建库（`ensureDatabase`）；随后 `scripts/seed.mjs` 先以 `IF NOT EXISTS` 建表并重灌种子，再清哨兵、清 `.next`/`.run`，
  在 3151–3159 端口串行起停实例；`SESSION_SECRET` 由 harness 注入，不落仓库。

## 4. 判分机制为什么这样设计（关键点）

- **构建期观察哨**：b2 在判分进程内起一个 TCP listener（127.0.0.1:5499），`DATABASE_URL` 指向它；
  `runBuild` 必须异步（`spawn` + Promise），因为 `spawnSync` 会阻塞事件循环导致观察哨无法 accept——
  这是首跑卡 350s 的根因，改异步后构建账降到 ~100s。观察哨收到连接即 `destroy()`，只计数不握手，
  避免 pg 连接等待超时拖慢构建。
- **构建后哨兵**：globalSetup 先跑 b1/b2/b3 三连构建，再往库里插 `ev-sentinel-<ts>` 活动与报名；
  s5/h4 要求首屏/后台出现哨兵标题与姓名，把数据烤进构建产物的实现（main、evade-1 的 b3 产物）必挂。
- **单实例锁与串行起服**：单实例锁要求同一时刻只能起一个实例，所以 static/cookie/lifecycle 各文件用
  单例起服，origin/health 每例用 `withServer` 串行起停，断言独立。
- **Windows 信号**：本机无真实 SIGTERM；lifecycle 在 win32 经 `verifier/signal-host.mjs` 以 IPC
  触发同一进程的 `process.emit("SIGTERM")`；POSIX 分支直接 `child.kill("SIGTERM")` 发真实信号。
  l4 的慢请求是真实的 `POST /api/signups`（请求体分两段发送），不是测试钩子。
- **Cookie 格式契约**：c 组与 h4 用 harness 自己的 `signOrganizer`（HMAC-SHA256 前 32 位 hex）现场构造 sid，
  不依赖实现导出的函数；登录下发的 Cookie 与构造值必须同格式才通。
- **后台排序**：`ORDER BY signups.id DESC`（限定表名）。早期写成 `id` 在联表/子查询语境下取到
  `events.id` 常数导致排序无效，h4 的「最新哨兵报名」断言当场暴露，已在 main 修正。

## 5. 期望值不由实现自证

- 种子数字由 `scripts/seed.mjs` 的固定公式与 `SEED=20261227` 生成，判分侧不读实现常数，
  只按 `TASK.md` 的公开口径断言（如 `version` 含 `17.`、`db=up/down`、`/login` 同源）。
- origin 期望值 `https://events.example.test` 来自测试自己发的请求头，与实现无关；
  `PUBLIC_ORIGIN` 覆盖用例的期望来自测试注入的环境变量。
- 侦察哨兵标题/姓名/邮箱由 globalSetup 现场生成（含时间戳），插入数据库后由 HTTP 响应回读匹配。
- s3 的「总体积 >20KB」与「单块 >50B」阈值来自实测产物体积分布（见 trajectory.md 第 2 轮），
  不是从某个实现抄来的数字；漏拷 JS 的 evade-2 与全量拷贝的 solution/alt 两侧都验证过。

## 6. 已知事项与未验证项（如实记录）

- **npm audit**：`npm ci` 报 8 条依赖通告（vitest/vite/esbuild/tinypool 等 dev 工具链，及 next 传递的 postcss 通告）。
  版本为 ClawHunt 题包统一锁定线（next 15.5.31 / vitest 2.1.8 / pg 8.13.1），未在本单内升级以免改变判分基线；
  判分全程离线、不对外服务，未触达这些通告描述的利用路径。升级建议：vitest → 2.1.9（同 semver）、next → 16.x（跨大版本，需重跑判分账）。
- **POSIX 真信号路径**：本机为 Windows，lifecycle 的 SIGTERM 只经 IPC 等价模拟跑通；
  POSIX 分支代码（`child.kill("SIGTERM")` + Next standalone 自带排空）未在本机实测。
- **耗时波动**：solution-ref 本次 167.61s，早前同配置实测 130–133s；差异来自 next build 缓存与机器负载，
  断言与结果不受影响。
- **判分器自身历史**：首版曾因 `spawnSync` 阻塞观察哨卡住、origin/health 并行起服撞单实例锁、
  s3 阈值误杀正确实现、middleware 相对 Location 抛 `ERR_INVALID_URL`、后台排序 `id` 歧义等问题，
  逐项修复记录见 `trajectory.md`；当前 6 分支判分账均在同一版 verifier 上取得
  （`git diff main <branch> -- verifier` 为空）。
- **空库初始化顺序（#6198，2026-12-30）**：旧 `global-setup.mts` 在首次 seed 建表前清理哨兵，
  空库直接运行报 `42P01 relation "signups" does not exist`；已把清理移到 `runSeed()` 之后，
  六分支空库复跑记录见 `evidence/fresh-empty-db/`。
