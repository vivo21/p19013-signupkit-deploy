# 验收标准 ↔ 证据对照（19013 · 订单消息 #6496 后当前状态）

> 本文件当前有效判分账为「六组 24 例」（竞标原文 4/4/4/3/4/5），实跑原始输出在 `evidence/bid-reconcile/`。
> `evidence/runs/` 与 `evidence/fresh-empty-db/` 是旧版 24 例（build/static/origin/cookie/health/lifecycle）的历史记录，已被本轮取代，仅保留作同一订单的消息沿革证据。

| # | 验收标准（工单原文） | 当前对应证据 |
| --- | --- | --- |
| 1 | 一道完整的「Next.js 全栈·部署排障」题：任务说明、初始 workspace、参考解、verifier 齐全 | `TASK.md`；`BID-ALIGNMENT.md`；`main`；`solution-ref`+`alt-ref`+`solution/deploy.patch`+`alt/fix.patch`；`verifier/` 6 测试文件 24 例 + 7 个运行文件；`deploy/`（Dockerfile/start.sh/nginx/systemd/env）；`scripts/migrate.js`；`scripts/proxy.mjs` |
| 2 | 环境能独立启动并稳定复现 | 本文件 §2；`evidence/bid-reconcile/run_*.txt`（7 分支实跑）；`seed-20261227.txt` + `seed-counts-sql.txt`；`migrate.txt`；`dual-instance-*`（8210/8211 经 8212）；`evidence/versions.txt` |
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
- **POSIX 真信号/PID 1**：本机为 Windows，d2–d5 用 IPC 等价模拟 SIGTERM；POSIX/容器下真实 PID 1 与 SIGTERM 路径未在本机实测
  （代码路径已写：d1 在非 win32 会断言监听 pid == 入口 pid）。
- **npm audit**：沿用题包统一锁定线，未升级依赖；判分离线运行，未触达通告路径。
- **共享机负载**：耗时在 182–228s 间波动（next build 与共享 PostgreSQL 负载）；断言与结果不受影响。
- **平台写入**：未 POST `/messages`、未 POST `/solution`、未改变订单状态；本轮仅输出回复草稿与处理结果到工作台任务目录。
