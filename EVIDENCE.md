# 验收标准 ↔ 证据对照（19013 · 订单消息 #6657 后当前状态）

> 本文件当前有效判分账为「六组 24 例」（竞标原文 4/4/4/3/4/5），实跑原始输出在 `evidence/bid-reconcile/` 与 `evidence/linux-arm64/`。
> `evidence/runs/` 与 `evidence/fresh-empty-db/` 是旧版 24 例（build/static/origin/cookie/health/lifecycle）的历史记录，已被本轮取代，仅保留作同一订单的消息沿革证据。

| # | 验收标准（工单原文） | 当前对应证据 |
| --- | --- | --- |
| 1 | 一道完整的「Next.js 全栈·部署排障」题：任务说明、初始 workspace、参考解、verifier 齐全 | `TASK.md`；`BID-ALIGNMENT.md`；`main`；`solution-ref`+`alt-ref`+`solution/deploy.patch`+`alt/fix.patch`；`verifier/` 6 测试文件 24 例 + 7 个运行文件；`deploy/`（Dockerfile/start.sh/nginx/systemd/env）；`scripts/migrate.js`；`scripts/proxy.mjs` |
| 2 | 环境能独立启动并稳定复现 | 本文件 §2、§8；`evidence/bid-reconcile/run_*.txt`（7 分支实跑）；`evidence/linux-arm64/`（Linux ARM64 Node 22.24.0 / PostgreSQL 17.6 七分支实跑与 d1 进程证据）；`seed-20261227.txt` + `seed-counts-sql.txt`；`migrate.txt`；`dual-instance-*`（8210/8211 经 8212）；`evidence/versions.txt` |
| 3 | verifier 由工程师独立设计复核，覆盖功能与回归，含正确性检查，适用时含性能/交互 | 六组程序化断言见 §1 与 `TASK.md` §5；设计演进见 `trajectory.md`。**独立工程师复核记录待外部真人工程师完成**：`review/AC3-REVIEW-PACKET.md` 为复核包；`review/AI-INDEPENDENT-REVIEW.md` 明确标注 AI（非真人），不能替代 AC3 的真人工程师复核。 |
| 4 | 不完整实现与规避测试不通过；不同正确实现均通过 | §1 当前判分账；`evidence/evasion/evade-{1,2,3,shell}.patch`；`run_main.txt`、`run_evade-*.txt`、`run_solution-ref.txt`、`run_alt-ref.txt` |
| 5 | 附来源与授权说明 | `SOURCES.md`（自写、合成数据 3/40/800/5000、虚构凭证、许可证回读、外部素材清单） |

## 1. 当前判分账（六组 24 例，Node v22.23.4 / npm 10.9.9 / PostgreSQL 17.6 / Git Bash）

命令（各分支工作树内，使用仓库本地 `node_modules`）：

```bash
bash verifier/run.sh
# 等价于 npx vitest run --config vitest.config.ts --reporter=verbose
# globalSetup：ensureDatabase → seed（SEED=20261227）→ 无库构建 → 停库诱饵构建 → 正常构建 → 插哨兵与 20 场次
```

| 场景 | 结果 | 失败项 / 说明 | 耗时 | 原始文件 |
| --- | --- | --- | --- | --- |
| `main` 初始 workspace | **21 failed / 3 passed (24)**，exit 1 | 红 r1–r4、s1–s3、p1–p4、b1–b2、h1–h4、d2–d5；绿 b3（正常构建出 standalone）、s4（缺资源 404 不回 HTML）、d1（start.sh exec） | 112.16s | `evidence/bid-reconcile/run_main.txt` |
| `solution-ref` 参考解 | **24 passed (24)**，exit 0 | 无 | 182.49s | `evidence/bid-reconcile/run_solution-ref.txt` |
| `alt-ref` 第二正确实现 | **24 passed (24)**，exit 0 | 无 | 223.27s | `evidence/bid-reconcile/run_alt-ref.txt` |
| `evade-1` 顶层预热查询（构建期触库） | **1 failed / 23 passed**，exit 1 | b1：不设 DATABASE_URL 构建 rc=1；停库诱饵构建连接数=1 | 193.43s | `evidence/bid-reconcile/run_evade-1.txt` |
| `evade-2` 漏拷 JS chunk | **1 failed / 23 passed**，exit 1 | s1：首个 `/_next/static` 脚本 404 | 227.85s | `evidence/bid-reconcile/run_evade-2.txt` |
| `evade-3` healthz 恒 200 | **3 failed / 21 passed**，exit 1 | h2（库断应 503）、h4（启动前应 503）、d2（SIGTERM 后就绪应 503） | 200.65s | `evidence/bid-reconcile/run_evade-3.txt` |
| `evade-shell` start.sh 无 exec | **1 failed / 23 passed**，exit 1 | d1：start.sh 缺少 `exec node server.mjs`，shell 包一层 | 205.52s | `evidence/bid-reconcile/run_evade-shell.txt` |

分组与断言要点（与竞标 AC3 的 4/4/4/3/4/5 逐项一致）：

| 组 | 用例 | 文件 | 要点 |
| --- | --- | --- | --- |
| 运行配置 4 | r1–r4 | `verifier/runtime.test.ts` | 换域名重启后表单/分享链接用新域名；首屏无 localhost；未设变量回退 Host；产物搜不到 `localhost:3113` |
| 静态 4 | s1–s4 | `verifier/static.test.ts` | `/_next/static` 脚本 200 且 immutable；样式 200 >1KB；`/logo.svg` 200；缺失资源 404 不回 HTML |
| 反代与 Cookie 4 | p1–p4 | `verifier/proxy.test.ts` | https 头下 Set-Cookie 含 Secure/SameSite=Lax/HttpOnly；跳转 https 无循环；外域 Host 链接用外域；直连仍可用 |
| 构建解耦 3 | b1–b3 | `verifier/build.test.ts` | 停库/无库构建成功且连接数 0；运行期渲染哨兵标题与场次 20 + 种子计数；未知活动 404 |
| 健康 4 | h1–h4 | `verifier/health.test.ts` | 库正常 200；库断 503 且体含 `database`；不被缓存；启动前 503 → 依赖就绪 200 |
| 停机排空 5 | d1–d5 | `verifier/drain.test.ts` | PID 1 为 node（start.sh exec）；SIGTERM 后就绪 503；2 秒后摘流；在途 400ms 报名 200 且落库；10 秒内退出码 0 |

说明：

- `evade-1` 为提高共享机负载下正常构建的稳定性，把该分支 `lib/db.ts` 的 `connectionTimeoutMillis` 从 3000 调到 30000；
  规避行为（构建期触库）不变，b1 仍红。`evade-3` 的恒真 healthz 同时破坏降级（h2）、启动就绪（h4）与停机就绪（d2），因此红 3 例。
- 基线 main 的 3 个绿例是设计内的「不得破坏」回归项（正常构建仍出 standalone、缺失静态资源 404 行为、start.sh 的 exec 写法）。

## 2. 独立启动、种子与双实例实测

### 2.1 种子计数（`SEED=20261227`）

命令与原始输出（`evidence/bid-reconcile/seed-20261227.txt`）：

```json
{"seed":20261227,"organizers":3,"events":40,"sessions":800,"capacity_sum":6789,"signups":5000,"seats_sum":6424,"cancelled":211}
```

SQL 独立计数（`evidence/bid-reconcile/seed-counts-sql.txt`）：

```
events=40
organizers=3
sessions=800
signups=5000
```

### 2.2 独立迁移入口

`node scripts/migrate.js`（`evidence/bid-reconcile/migrate.txt`）：

```json
{"migrated":true,"database":"signupkit","tables":["events","organizers","sessions","signups"],"sessions_columns":["id","event_id","seq","title","starts_at","capacity"]}
```

### 2.3 合并构建 + 8210/8211 双实例经 8212 Node 反代

- 构建：`npm run build`（Node v22.23.4，solution-ref）exit 0，`[postbuild] static 与 public 已拷入 .next/standalone`（`dual-instance-build.txt`）。
- 实例：两份独立工作目录（各自 `.run/signupkit.pid` 锁，互不冲突），`PORT=8210 node server.mjs` 与 `PORT=8211 node server.mjs`；
  两实例随后被 `node scripts/proxy.mjs --port 8212 --upstreams 127.0.0.1:8210,127.0.0.1:8211 --scheme https` 轮询。
- 实测原始输出（`evidence/bid-reconcile/dual-instance-check.txt`）：

```
direct_healthz_8210: 200 {"status":"ok","db":"up","dependency":"database","ready":true,"version":"PostgreSQL 17.6 ..."}
direct_healthz_8211: 200 {"status":"ok","db":"up","dependency":"database","ready":true,"version":"PostgreSQL 17.6 ..."}
proxy_api_events: 200 upstream=127.0.0.1:8210 ...
proxy_home_1: 200 upstream=127.0.0.1:8211 canonical=https://events.example.test/
proxy_home_2: 200 upstream=127.0.0.1:8210 canonical=https://events.example.test/
proxy_home_3: 200 upstream=127.0.0.1:8211 canonical=https://events.example.test/
proxy_home_4: 200 upstream=127.0.0.1:8210 canonical=https://events.example.test/
proxy_home_5: 200 upstream=127.0.0.1:8211 canonical=https://events.example.test/
proxy_home_6: 200 upstream=127.0.0.1:8210 canonical=https://events.example.test/
proxy_event_detail: 200 upstream=127.0.0.1:8211 share=https://events.example.test/events/ev-01-coffee-tasting sessions=20
proxy_logo: 200 upstream=127.0.0.1:8210 type=image/svg+xml
proxy_login: 303 upstream=127.0.0.1:8211 location=/admin/signups set-cookie=sid=...; Path=/; Secure; HttpOnly; SameSite=lax
proxy_admin_with_sid: 200 upstream=127.0.0.1:8210 hasTitle=true
proxy_signup: 200 upstream=127.0.0.1:8211 body={"id":"5001",... "status":"confirmed"}
```

- 落库核对（`dual-instance-db.txt`）：该报名邮箱在 `signups` 表计数 `1`。
- 说明：双实例使用各自工作目录（等价于两台容器/两个部署目录），因为单实例锁 `.run/signupkit.pid` 按工作目录生效；
  若在同一目录起第二实例会被锁拒绝（这是原 TASK 的单实例锁契约，未改变）。

## 3. 环境与版本台账

- `evidence/versions.txt`：node v22.23.4、npm 10.9.9、git 2.55.0.windows.3、PostgreSQL 17.6 (x86_64-windows, compiled by msvc-19.44.35213, 64-bit)。
- Docker：本机仅有 CLI（Client 29.10.2），守护进程未运行（`docker version` 连接 `dockerDesktopLinuxEngine` 失败），
  容器样例未实跑；`deploy/start.sh` 本地实跑（d1）与双实例实测代替。
- verifier 每次运行自行建库（`ensureDatabase`）；随后 `scripts/seed.mjs` 先以 `IF NOT EXISTS` 建表并重灌种子，再清哨兵、清 `.next`/`.run`，
  在 3151–3159 端口串行起停实例；`SESSION_SECRET` 由 harness 注入，不落仓库。

## 4. 判分机制为什么这样设计（关键点）

- **构建解耦**：b1 连续两次构建——不设 `DATABASE_URL` 与 `DATABASE_URL` 指向停库诱饵端口 127.0.0.1:5499（观察哨统计 TCP 连接数）。
  `runBuild` 用异步 `spawn`，观察哨收到连接立即计数并 `destroy()`，避免 `spawnSync` 阻塞与 pg 握手超时。
- **构建后哨兵**：globalSetup 在正常构建之后才插入 `ev-sentinel-<ts>` 活动、20 个场次与 1 条报名；
  b2 要求首屏出现哨兵标题、详情页渲染场次计数 20（把数据烤死在构建期的实现看不到）。
- **确定性种子计数**：b2 直接对数据库计数断言 3/40/800/5000，防止种子回归。
- **运行配置**：r1 用两个不同 `PUBLIC_ORIGIN` 各起一次服务器（重启后生效）；r3 只给 `Host`，验证回退；
  r4 扫描 `.next/standalone` 与 `.next/static`（跳过 node_modules）找 `localhost:3113` 字面串。
- **静态资产**：s1 逐一请求首屏引用的脚本并断言 `cache-control` 含 `immutable`；s4 请求不存在的 `/_next/static/...`，
  要求 404 且非 HTML。
- **反代与 Cookie**：p 组用 `Host` / `X-Forwarded-Host` / `X-Forwarded-Proto` 组合区分反代与直连；p1 断言
  `HttpOnly`、`Secure`、`SameSite=Lax`，p2 同时校验未登录守卫与登录后跳转无循环，p4 校验直连 `127.0.0.1` 仍可用。
- **健康与就绪**：h2 用停库 URL 起服断言 503 且响应体含依赖名 `database`；h4 用可开关 TCP 网关占住 5499，
  先关（503）后开（转发到真实 PG，转 200）；h3 断言 `cache-control: no-store`。
- **停机排空**：d1 从 `deploy/start.sh` 启动并断言 `exec node server.mjs`（POSIX 再断言监听 pid == 入口 pid）；
  d2 在 SIGTERM 后 1.5 秒内轮询 `/api/healthz` 期望 503；d3 等 2.3 秒后断言端口已关闭、请求不可达；
  d4 发半截报名请求、SIGTERM 后 400ms 补齐请求体，断言 200 且 `signups` 表有该邮箱；d5 断言 10 秒内退出码 0 且 pid 文件清理。
- **Windows 信号**：本机无真实 SIGTERM；d2–d5 在 win32 经 `verifier/signal-host.mjs` 以 IPC 触发同一进程的
  `process.emit("SIGTERM")`；POSIX 分支直接 `child.kill("SIGTERM")` 发真实信号并配合 d1 的 pid 断言。
- **参考解排空实现**：`server.mjs` 在加载 standalone 前 monkey-patch `http.createServer` 捕获 server 实例，
  设置 `NEXT_MANUAL_SIG_HANDLE=1` 阻止 Next 自己立即 close；SIGTERM 后置 `globalThis.__signupkitDraining`（healthz 503），
  默认 `DRAIN_GRACE_MS=2000` 保持监听，再 `server.close()`（含 `closeIdleConnections`），等在途请求完成后 `process.exit(0)`；
  硬上限 `DRAIN_HARD_MS=9000` 保证落在 10 秒窗口内。
- **Cookie 格式契约**：p 组通过真实 `POST /api/auth/login` 取得 sid，并校验 `Set-Cookie` 的 `HttpOnly` / `Secure` / `SameSite=Lax`、
  Location、带回 sid 的后台可达性；h 组不使用 sid。`harness.mts` 保留了 `signOrganizer` 工具函数（当前 24 例未直接调用），
  sid 的格式契约写在 TASK §7，登录下发的 Cookie 由实现自身校验。

## 5. 期望值不由实现自证

- 种子计数由 `SEED=20261227` 的固定公式生成，判分侧用独立 pg 连接直接 `count(*)` 断言 3/40/800/5000。
- 哨兵活动/场次/报名在构建后由 globalSetup 用独立 pg 连接直接 INSERT，标题与姓名含时间戳；b2 在 HTTP 响应里检索。
- canonical/share 期望值来自测试自己发的请求头；`PUBLIC_ORIGIN` 期望来自测试注入的环境变量。
- 静态脚本的 `immutable` 断言来自测试当场读取的响应头；404 断言来自请求一个测试自己编造的缺失路径。
- 在途报名包含测试现场生成的唯一邮箱，落库用独立 pg 连接 `SELECT count(*) ... WHERE email=$1` 回读。
- 双实例证据中的 `x-proxy-upstream` 由反代桩自己写入响应头，轮询序列与 DB 落库计数独立核对。

## 6. 历史记录（旧版 24 例，已被本轮取代）

- `#6198` 修复了空库初始化顺序（先 seed 建表，再清理哨兵），旧版六分支空库复跑记录在 `evidence/fresh-empty-db/`。
- 旧版 24 例分组为 build 4 / static 5 / origin 3 / cookie 4 / health 4 / lifecycle 4，与竞标原文 4/4/4/3/4/5 不一致；
  `#6496` 已按竞标原文重写为 runtime 4 / static 4 / proxy 4 / build 3 / health 4 / drain 5，旧 `evidence/runs/` 仅作历史留档。
- 旧版 main 基线 21F/3P 绿 b3/c3/c4、solution/alt 24/24、evade-1/2/3 红 2/2/1 例等数字均属旧判分器，不再引用为当前结论。

## 7. 已知事项与未验证项（如实记录）

- **AC3 独立工程师复核记录**：需要真实独立工程师对判分器设计做复核并给记录（角色、提交、覆盖范围、发现、结论，可脱敏）。
  本会话为 AI，未进行、未声称任何真人复核或签字；已提供 `review/AC3-REVIEW-PACKET.md` 复核包与
  `review/AI-INDEPENDENT-REVIEW.md`（明确标注 AI 非真人）供参考。此项待用户侧真实工程师完成。
- **Docker 容器**：本机 Docker 守护未运行，`deploy/Dockerfile` 未实际 `docker build`/`docker run`；仅静态校验。
  本地等价的 `deploy/start.sh` 已实跑（d1 通过），双实例已在本地独立目录实跑。
- **POSIX 真信号/PID 1**：本机为 Windows，d2–d5 用 IPC 等价模拟 SIGTERM。POSIX/容器下的真实 PID 1 与 SIGTERM 路径已在
  Linux ARM64（GitHub Actions，Node 22.24.0 / PostgreSQL 17.6）实测：`d1-process.txt` 显示 entry_pid == listener_pid
  （evade-shell 反例为 4238 != 4240），双解 24/24，见 §8 与 `evidence/linux-arm64/`。
- **npm audit**：沿用题包统一锁定线，未升级依赖；判分离线运行，未触达通告路径。
- **共享机负载**：耗时在 182–228s 间波动（next build 与共享 PostgreSQL 负载）；断言与结果不受影响。
- **平台写入**：未 POST `/messages`、未 POST `/solution`、未改变订单状态；本轮仅输出回复草稿与处理结果到工作台任务目录。

## 8. 订单消息 #6657：Linux ARM64 d1 进程识别修复（2026-12-30，当前状态）

### 8.1 问题与复现

- 买家 #6657（Linux ARM64、Node 22.24.0、PostgreSQL 17.6，备齐 ps/lsof/ss）从空库执行原版 `bash verifier/run.sh`：
  `solution-ref@8e38b95` 与 `alt-ref@2dca0bb` 均为 **23/24，仅 d1 失败**。
- 根因：`verifier/harness.mts` 的 `getProcessImage` 在 POSIX 用 `ps -p <pid> -o comm=`。Next.js 启动后把进程标题设为
  `next-server (v1...)`，Linux 内核把 `/proc/<pid>/comm` 截断为 `next-server (v1`；`/proc/<pid>/exe` 仍指向 node。
  d1 用 `/^node(\.exe)?$/i` 比对 comm 字面值，因此把真实 node 进程误判为不是 node。
- 复现（GitHub Actions `ubuntu-24.04-arm`，Node 22.24.0，`postgres:17.6` 容器，`apt-get install -y lsof iproute2 procps`）：
  - run `52762633056`（`https://github.com/vivo21/p19013-signupkit-deploy/actions/runs/52762633056`）：
    - `solution-ref@8e38b9565ac79db3f6f4882714a7e9cc92d294d6`：`1 failed | 23 passed (24)`，仅 d1，138.68s，
      报错 `监听进程 4038 的映像名=next-server (v1，应为 node`；
    - `alt-ref@2dca0bbdd3149c7678060ace5ec725685ebee8cc`：`1 failed | 23 passed (24)`，仅 d1，128.13s，
      报错 `监听进程 4486 的映像名=next-server (v1，应为 node`。
  - 原始输出：`evidence/linux-arm64/before_fix/verifier_solution-ref_8e38b95.txt`、`verifier_alt-ref_2dca0bb.txt`。

### 8.2 修复

- `verifier/harness.mts`：
  - Linux 的 `getProcessImage(pid)` 优先 `readlinkSync("/proc/<pid>/exe")` 取真实可执行文件绝对路径；
    `/proc` 不可读时回退 `ps -p <pid> -o exe=`；仍失败才回退 `ps -o comm=`（仅兜底）。
  - 新增 `getProcessTitle(pid)`：Linux 读 `/proc/<pid>/comm`（缺失回退 `ps -o comm=`），只用于把进程标题写入证据，**不参与判定**。
  - Windows 保持 `tasklist` 映像名；其他 POSIX 保持 `ps -o comm=`（macOS 上为可执行文件路径）。
- `verifier/drain.test.ts` d1：
  - 读取监听 PID 的真实可执行文件，basename 必须严格匹配 `/^node(\.exe)?$/i`；
  - 写出 `/tmp/p19013-verifier/d1-process.txt`（platform、node、entry_pid、listener_pid、executable、process_title、exec_path）；
  - POSIX 继续断言 `listener_pid == deploy/start.sh 入口 pid`（shell 未 exec 时监听 PID 是 node 子进程，不等于入口 PID），
    并新增断言监听进程真实可执行文件（realpath 后）与入口使用的 `process.execPath`（realpath 后）为同一文件；
  - Windows 断言保持不变（`exec node server.mjs` 文本 + 映像名 node）。
- `TASK.md` §4：补齐进程、端口检查工具环境说明——Linux 需可读 `/proc`、procps 的 `ps`（回退 `ps -o exe=`）以及
  `lsof` 或 iproute2 的 `ss`（按端口反查 PID）；Windows 用系统自带 `tasklist`/`netstat`；并说明 d1 判真实可执行文件、
  不用 `ps -o comm=` 的进程标题。
- 同步更新 `README.md`、`EVIDENCE.md`、`SELF-CHECK.md`、`BID-ALIGNMENT.md`、`MANIFEST.sha256`，新增 `evidence/linux-arm64/`。
- 未改业务实现、24 例数量与分组（4/4/4/3/4/5）、依赖版本、数据模型、题目范围与判分口径。

### 8.3 Linux ARM64 实测（修复后）

环境：GitHub Actions `ubuntu-24.04-arm`（Linux 7.0.0-1020-azure aarch64），Node v22.24.0、npm 10.9.9，
PostgreSQL 17.6（`postgres:17.6` 容器，127.0.0.1:5433，空库 `signupkit`），`ps` from procps-ng 4.0.4、
`lsof` revision 4.95.0、`ss` iproute2-6.1.0；每个 matrix job 独立空库，`npm ci` 后直接 `bash verifier/run.sh`，
未手动 migrate/seed。详见 `evidence/linux-arm64/environment.txt`。

run `52764042070`（`https://github.com/vivo21/p19013-signupkit-deploy/actions/runs/52764042070`）：

| 分支 | 测试提交 | 结果 | 失败项 | 原始输出 |
| --- | --- | --- | --- | --- |
| `main` | `6c9ecb0f160ce85ad6d3be5a9a42817d8fc88e29` | **21 failed / 3 passed (24)**，exit 1，42.74s | 绿 b3、s4、d1；其余 21 红（基线预期） | `evidence/linux-arm64/after_fix/verifier_main_6c9ecb0.txt` |
| `solution-ref` | `78fde9450d069eebb8f0b6d98249151a1940bde2` | **24 passed (24)**，exit 0，139.59s | 无 | `evidence/linux-arm64/after_fix/verifier_solution-ref_78fde94.txt` |
| `alt-ref` | `d816cc9b8dd44135557f7eea6afbf2d510af817f` | **24 passed (24)**，exit 0，97.82s | 无 | `evidence/linux-arm64/after_fix/verifier_alt-ref_d816cc9.txt` |
| `evade-1` | `545b35493943be493ee66d9dc46970b138ebd565` | 1 failed / 23 passed (24)，101.27s | b1（无 DATABASE_URL 构建 rc=1） | `evidence/linux-arm64/after_fix/verifier_evade-1_545b354.txt` |
| `evade-2` | `e40cf27d27b8a09794937e9f456672358abfbe3a` | 1 failed / 23 passed (24)，100.65s | s1（JS chunk 404） | `evidence/linux-arm64/after_fix/verifier_evade-2_e40cf27.txt` |
| `evade-3` | `7df04796933272f84e69fc916bd05e584a3835a6` | 3 failed / 21 passed (24)，99.83s | h2、h4、d2（healthz 恒 200） | `evidence/linux-arm64/after_fix/verifier_evade-3_7df0479.txt` |
| `evade-shell` | `33ef23ed033c95b033e7e488462dd490b6fddf60` | 1 failed / 23 passed (24)，97.80s | d1（监听 pid=4240 != 入口 pid=4238） | `evidence/linux-arm64/after_fix/verifier_evade-shell_33ef23e.txt` |

d1 进程证据（判分用例内写出的 `d1-process.txt`，solution-ref 原文）：

```
platform=linux arm64
node=v22.24.0
entry_pid=4140
listener_pid=4140
executable=/opt/hostedtoolcache/node/22.24.0/arm64/bin/node
process_title=next-server (v1
exec_path=/opt/hostedtoolcache/node/22.24.0/arm64/bin/node
```

其余分支：`alt-ref` entry/listener 3696；`main` 3622；`evade-1` 3885；`evade-2` 3772；`evade-3` 3731；
`evade-shell` entry 4238 / listener 4240（shell 包装反例仍被 d1 拦下）。七分支的完整提取结果在
`evidence/linux-arm64/after_fix/d1-process_*.txt`。

结论：Linux ARM64 上进程标题确实为 `next-server (v1`，但真实可执行文件（`/proc/<pid>/exe`）为
`/opt/hostedtoolcache/node/22.24.0/arm64/bin/node`，与入口 `process.execPath` 同一文件、监听 PID == 入口 PID；
修复后双解 24/24、原题基线 21F/3P、四组反例仍精准命中（shell 包装仅红 d1）。

### 8.4 边界与未声称

- 本轮仅修复进程识别、补充环境说明与证据；未改业务实现、24 例分组与数量、依赖、题目范围与判分口径。
- CI 运行在 GitHub 公共 ARM64 runner，不是买家本机；Node 22.24.0 与 PostgreSQL 17.6 版本与买家复测一致，
  ps/lsof/ss 均安装；workflow 配置副本见 `evidence/linux-arm64/workflow.yml`，运行元数据见 `run-metadata.txt`。
- AC3 独立工程师复核仍按买家 #6657 的说明另行核实；本轮未重复提交既有 AC3 材料、未伪造任何真人复核或签字。
- 买家已说明本次未直接构建所附 Dockerfile；本轮也未在本机或 CI 实际构建容器镜像，Docker 容器状态与之前一致。

## 9. 订单消息 #6668：补交 Linux ARM64 九份原始日志（2026-12-30，当前状态）

### 9.1 核实

- 买家 #6668 指出：`evidence/linux-arm64/` 下 `SUMMARY.md` 与 `run-metadata.txt` 引用修复前 2 份、修复后 7 份原始日志，
  但 `git ls-tree -r --name-only` 查不到任何 `.log`，清单也未包含；怀疑根目录 `.gitignore` 的 `*.log` 导致漏交。
- 核实为真实漏交：根目录 `.gitignore` 第 4 行 `*.log` 命中这 9 个文件；`git check-ignore -v` 显示
  `.gitignore:4:*.log`；`git status --ignored` 显示 `!! evidence/linux-arm64/before_fix/` 与
  `!! evidence/linux-arm64/after_fix/verifier_*.log`。9 份原始日志文件均保存在工作区，内容完整可读。
- 买家已核对的其他项（7 个分支提交、`main@208f70d` 的 103 项清单、Linux 真实可执行文件、监听 PID 与入口 PID 校验、
  7 份 d1-process 记录）本轮未改动、未推翻。

### 9.2 本次改动

- 将 9 份 `.log` 改名为 `.txt` 补入跟踪：`before_fix/` 2 份、`after_fix/` 7 份；内容逐字节不变
  （改名前后逐份 SHA-256 一致）。改名对照见 `evidence/linux-arm64/SUMMARY.md` §5。
- 更新引用路径：`evidence/linux-arm64/SUMMARY.md`、`run-metadata.txt`、`EVIDENCE.md`、`BID-ALIGNMENT.md`
  中这 9 份日志的引用全部由 `.log` 更新为 `.txt`。
- 新增 `evidence/linux-arm64/LOGS-VERIFICATION.md`：记录 9 份日志对应的 GitHub Actions run/job ID、分支/提交、
  与 Actions 原始 job 日志逐行比对结果、脱敏扫描结果、跟踪核对结果与 SHA-256。
- 根目录 `.gitignore` 增加 `!evidence/linux-arm64/**/*.log` 例外，防止本目录原始日志再次被忽略。
- `MANIFEST.sha256` 按最终跟踪文件重算并纳入 9 份日志与 `LOGS-VERIFICATION.md`。
- 未改业务实现、verifier 断言、依赖版本、数据模型/种子、题目范围与判分口径；未重新运行 verifier，
  未用摘要或重跑结果替代原始日志。

### 9.3 日志来源与脱敏核对（实际执行）

- 来源：用 `gh run view <run-id> --repo vivo21/p19013-signupkit-deploy --job <job-id> --log` 只读下载
  run `52762633056`（2 个 job）与 run `52764042070`（7 个 job）的原始 job 日志，提取
  `Run verifier from empty database` 步骤输出；Actions 文本把 ESC 显示为 `^[`，还原为 ESC 后与本地 9 份日志逐行比对：
  2 份通过 job 完全一致，7 份失败 job 去除 runner 级末尾空行与 `##[error]Process completed with exit code 1.` 两行后一致，
  9/9 全部匹配。逐份对应见 `evidence/linux-arm64/LOGS-VERIFICATION.md` §3。
- 脱敏：对 9 份日志扫描私钥、GitHub token、AWS/`sk-` 令牌、Bearer、密码/secret/api_key 赋值、数据库连接串、
  URL 内嵌凭据、邮箱、Windows 个人目录等模式，命中数均为 0；仅命中 GitHub 公共 runner 通用路径 `/home/runner`
  与回环地址 `127.0.0.1`，不属于个人信息或凭证。日志原文保留。
- 跟踪与清单：`git check-ignore` 对 9 份 `.txt` 无输出；`git ls-files` 列出全部 9 份；
  `sha256sum -c MANIFEST.sha256` 全部 OK；从远端新 commit 匿名全新克隆后 `git ls-tree -r --name-only`
  列出 9 份日志、逐份可读且 SHA-256 与清单一致（详见工作台任务目录 `selfcheck.md` 的复核记录）。

### 9.4 边界与未声称

- 本次只补交原始日志、更新引用/清单/说明；未改判分口径，未重新提交自查，未 POST `/solution` 或 `/messages`。
- AC3 独立工程师复核仍待外部真实独立工程师完成；本轮未声称任何真人复核或签字。
