【单号 19013 · 活动报名站 signupkit Next.js 全栈部署排障题包（六类部署缺陷 + 六组 24 例 verifier）】delivering / 2026-12-30

一道完整的「Next.js 全栈 · 部署排障」题：signupkit 活动报名站在开发机 `npm run dev` 一切正常，
按 `deploy/` 样例以 standalone 产物部署到 TLS 终结反代（Node 反代桩 `scripts/proxy.mjs`）后面时，六类缺陷连环出现
（构建期查库、standalone 缺静态资源、对外地址写死 localhost、Cookie 缺 HttpOnly/Secure、
无 healthz、shell 包一层/无就绪排空）。修复方案、第二正确实现、
四类规避样本（含 shell 包装反例）与六组 24 例程序化 verifier 齐全。

## 目录结构

```
TASK.md                        题面：六类症状（不给答案）、环境、六组 24 例判分口径、AC 映射、边界
BID-ALIGNMENT.md               竞标原文 → 交付物/文件 → 测试/证据 逐项对应（含三阶段↔四轮、24/30 源文件清单）
trajectory.md                  真实四轮轨迹 + #6496 第 5 轮附记（三阶段映射）
main 分支                      初始 workspace：完整业务功能 + 六类缺陷（可 npm run dev）
deploy/                        部署样例：Dockerfile（容器样例）、start.sh（exec node）、nginx.conf、systemd unit、env.example
migrations/001_signupkit.sql   表结构：organizers / events / sessions / signups（UNIQUE(event_id,email)）
scripts/seed.mjs               确定性种子（SEED=20261227，mulberry32）：3 主办方 / 40 活动 / 800 场次 / 5000 报名
scripts/migrate.js             独立迁移入口（建库、建表，幂等；node scripts/migrate.js）
scripts/proxy.mjs              同规则 Node 22 反代桩（--port 8212，转发 X-Forwarded-Proto/Host，轮询 8210/8211）
app/                           Next 15 App Router：首页、活动详情页、报名表单、后台、API route
lib/                           db.ts（pg Pool，application_name=signupkit）、session.ts（HMAC sid）、origin.ts
server.mjs                     standalone 部署入口（初始仅 import + SIGTERM 直接 exit；参考解带锁与就绪/排空）
verifier/                      判分器：6 个测试文件 24 例 + harness.mts + global-setup.mts + run.sh
solution/deploy.patch          参考解补丁（main → solution-ref，含 postbuild 拷贝静态资源、排空就绪语义）
alt/fix.patch                  第二正确实现补丁（main → alt-ref，独立路径）
evidence/bid-reconcile/        #6496 分支实跑原始输出、seed 计数、migrate、8210/8211 双实例经 8212 实测
evidence/linux-arm64/          #6657 Linux ARM64（Node 22.24.0 / PostgreSQL 17.6）修复前 2 份 + 修复后 7 份原始日志、d1 进程证据、环境与来源核对（LOGS-VERIFICATION.md）
evidence/evasion/              四个反例补丁（solution-ref → evade-1/2/3/shell）
review/                        AC3 独立工程师复核包（待真人）与 AI 独立审查记录（明确非真人）
```

## 分支模型与判分账（新版六组 24 例）

| 分支 | 说明 | 实测（24 例） |
|---|---|---|
| `main` | 初始 workspace（六类缺陷在位） | 21 failed / 3 passed（绿：b3、s4、d1） |
| `solution-ref` | 参考解：`force-dynamic` + 按请求头推导对外地址 + postbuild 拷静态资源 + 安全 Cookie + `/api/healthz` + 带锁、就绪 503 与 2 秒摘流的 `server.mjs` | **24 passed** |
| `alt-ref` | 第二正确实现：`revalidate = 0` + `connection()`；删 middleware 改页面内 `redirect("/login")`；`next/headers` 取 host；`cookies()` 写会话；独立 `pg.Client` 探活；`wx` 排他锁；启动时自愈拷贝静态资源；同样的就绪/排空语义 | **24 passed** |
| `evade-1` | 去掉 `force-static`/`generateStaticParams`，但模块顶层「预热」查询仍在构建期触库 | 1 failed / 23 passed，红 `{b1}` |
| `evade-2` | postbuild 只拷 `public/` 与 CSS，漏掉 JS chunk | 1 failed / 23 passed，红 `{s1}` |
| `evade-3` | `/api/healthz` 不查库，永远回 200 `db=up` | 3 failed / 21 passed，红 `{h2,h4,d2}` |
| `evade-shell` | `deploy/start.sh` 不用 `exec`，shell 包一层再起 node | 1 failed / 23 passed，红 `{d1}` |

七个分支的 `verifier/` 逐字节一致（`git diff main <branch> -- verifier` 为空）。
补丁可 `git apply` 到干净 checkout 复现：`solution/deploy.patch`、`alt/fix.patch`，
规避补丁以 `solution-ref` 为基线。原始输出见 `evidence/bid-reconcile/`。

## 历史：2026-12-30 空库初始化修复（订单消息 #6198）

`verifier/global-setup.mts` 已把哨兵清理移到 `runSeed()` 首次建表之后；`bash verifier/run.sh`
可在全新空库（`signupkit` 库不存在或 0 表）一键完成建库、建表、灌种子与判分。
#6198 六分支空库复跑记录保留在 `evidence/fresh-empty-db/`（旧版判分器历史，已被 #6496 新版六组 24 例取代）。

## 订单消息 #6496：按中标原文补齐（当前状态）

买家确认空库问题已解决，要求按中标方案补齐签约范围。本轮已落地的改动：

- 4 轮真实轨迹与约定三阶段、初始 24 / 参考解 30 源文件逐项对应（`BID-ALIGNMENT.md`、`trajectory.md` 附记）；
- 种子改为 SEED=20261227 → 3 主办方 / 40 活动 / 800 场次 / 5000 报名（新增 `sessions` 表），附计数；
- 新增独立迁移入口 `scripts/migrate.js`、同规则 Node 反代桩 `scripts/proxy.mjs`、
  容器启动样例 `deploy/Dockerfile` 与 `deploy/start.sh`；
- 补齐 8210/8211 双实例经 8212 的实测（`evidence/bid-reconcile/dual-instance-*`）；
- verifier 按竞标 4/4/4/3/4/5 六组重写为 24 例，补 PID 1 为 node、SIGTERM 就绪 503、
  2 秒摘流、在途 400ms 报名 200 且落库、10 秒退出码 0 断言；
- 新增 shell 包装反例 `evade-shell`；双解回归各 24/24；三组旧反例同步复跑；
- AC3 独立工程师复核：复核包已备好（`review/`），但真人工程师复核记录不能由 AI 代签，
  待用户安排真实独立工程师完成；AI 独立审查记录明确标注为非真人，仅作参考。

详见 `EVIDENCE.md`、`BID-ALIGNMENT.md`、`SELF-CHECK.md`。

## 订单消息 #6657：Linux ARM64 下 d1 进程识别修复（当前状态）

买家在 Linux ARM64、Node 22.24.0、PostgreSQL 17.6 下复跑发现：`solution-ref@8e38b95` 与 `alt-ref@2dca0bb` 均 23/24，仅 d1 失败。
根因是 `verifier/harness.mts` 的 `getProcessImage` 用 `ps -o comm=`（进程标题）判定 node——Next.js 启动后把标题改成
`next-server (v1...`（`/proc/<pid>/comm` 被截断为 `next-server (v1`），而真实可执行文件 `/proc/<pid>/exe` 仍是 node。

本轮修复：

- `verifier/harness.mts`：Linux 改用 `/proc/<pid>/exe`（不可读时回退 `ps -p <pid> -o exe=`）读取监听进程的真实可执行文件；
  新增 `getProcessTitle` 只把 `/proc/<pid>/comm` 写入 d1 证据，不参与判定。
- `verifier/drain.test.ts`：d1 严格断言真实可执行文件 basename 为 node；POSIX 继续断言监听 PID == `deploy/start.sh` 入口 PID，
  并新增断言真实可执行文件（realpath）与入口使用的 `process.execPath`（realpath）为同一文件；保留 shell 包装反例 `evade-shell`。
- `TASK.md` §4：补齐进程、端口检查工具环境说明（Linux `/proc` + procps `ps` + `lsof` 或 iproute2 `ss`；Windows `tasklist`/`netstat`）。
- Linux ARM64 实测（GitHub Actions，Node 22.24.0 / PostgreSQL 17.6）：`main` 21F/3P（绿 b3、s4、d1），
  `solution-ref` 24/24，`alt-ref` 24/24，`evade-1` 23/24 红 b1，`evade-2` 23/24 红 s1，`evade-3` 21/24 红 h2/h4/d2，
  `evade-shell` 23/24 红 d1（监听 pid 4240 != 入口 pid 4238）。完整原始输出与 d1 进程证据见 `evidence/linux-arm64/`。
- 修复提交：`main` `58f2e77`（随后 `6c9ecb0` 补 TASK 环境说明，及文档/证据提交）；`solution-ref` `78fde94`、`alt-ref` `d816cc9`、
  `evade-1` `545b354`、`evade-2` `e40cf27`、`evade-3` `7df0479`、`evade-shell` `33ef23e`。七分支 `verifier/` 与 `TASK.md` 逐字节一致。
- AC3 独立工程师复核仍待外部真人完成；本轮未重复提交既有 AC3 材料，未声称任何真人复核或签字。

## 订单消息 #6668：补交 9 份 Linux ARM64 原始日志（当前状态）

- 买家指出 `evidence/linux-arm64/` 引用的修复前 2 份、修复后 7 份 `.log` 未进入 git（根目录 `.gitignore` 的 `*.log`）。
  已核实为真实漏交，9 份原始文件都在工作区且可读。
- 已改名为 `.txt` 补入跟踪（内容逐字节不变），更新 `SUMMARY.md`、`run-metadata.txt`、`EVIDENCE.md`、`BID-ALIGNMENT.md`
  的引用；新增 `evidence/linux-arm64/LOGS-VERIFICATION.md` 记录与 GitHub Actions 原始 job 日志的逐行核对、
  脱敏扫描（未发现密钥/令牌/个人信息）与 SHA-256；`.gitignore` 增加 `!evidence/linux-arm64/**/*.log` 例外；`MANIFEST.sha256` 已重算。
- 未改业务实现、verifier 断言、判分口径与依赖；未重新运行 verifier，未用摘要替代原始日志。

## 快速跑通（本机，PostgreSQL 须在 127.0.0.1:5433）

全新空库一键入口（库不存在或 0 表均可；无需手动建库、建表或 seed）：

```bash
bash verifier/run.sh
```

手工独立启动（迁移 → 种子 → 构建 → 双实例 → 反代）见 `TASK.md` §4 与 `deploy/README.md`：

```bash
node scripts/migrate.js
SEED=20261227 node scripts/seed.mjs
npm ci && npm run build
# 各自工作目录/容器：PORT=8210 node server.mjs；PORT=8211 node server.mjs
node scripts/proxy.mjs --port 8212 --upstreams 127.0.0.1:8210,127.0.0.1:8211 --scheme https
```

判分器会依次在 3151–3159 端口起停实例，全部串行（单实例锁约束），
判分账约 2–4 分钟；`SESSION_SECRET` 由 `verifier/harness.mts` 注入，不污染仓库。
Linux 上 verifier 的进程/端口检查还需要可读 `/proc`、procps 的 `ps`，以及 `lsof` 或 iproute2 的 `ss`
（Debian/Ubuntu：`apt-get install -y procps lsof iproute2`）；Windows 使用系统自带 `tasklist`/`netstat`。详见 `TASK.md` §4。

## 验收标准 ↔ 证据

| 工单 AC | 落在哪里 |
|---|---|
| 1 题全：任务说明 / 初始 workspace / 参考解 / verifier | `TASK.md`；`main`；`solution-ref`+`alt-ref`+两个补丁；`verifier/` 24 例；`deploy/`、`scripts/migrate.js`、`scripts/proxy.mjs` |
| 2 环境能独立启动并稳定复现 | `EVIDENCE.md` §2–§3；`evidence/bid-reconcile/`（7 分支实跑、seed、migrate、双实例） |
| 3 verifier 独立设计、覆盖功能与回归 | `TASK.md` §5–§6；六组正交断言 runtime/static/proxy/build/health/drain；`trajectory.md`；AC3 真人工程师复核待外部完成（`review/`） |
| 4 不完整实现与规避测试不通过；不同正确实现均通过 | `EVIDENCE.md` 判分账表 + `evidence/bid-reconcile/run_*.txt` + `evidence/evasion/*.patch` |
| 5 来源与授权说明 | `SOURCES.md` |

修订边界与偏差声明见 `TASK.md` §7；交付前自查与订单消息处理记录见 `SELF-CHECK.md`。
