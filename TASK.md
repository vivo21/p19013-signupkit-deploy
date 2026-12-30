# 活动报名站（signupkit）：Next.js 全栈部署排障题

> 一单一件：本题是一个完整可运行的「Next.js 全栈 · 部署排障」任务包——
> 任务说明（本文件）＋ 初始 workspace（`main` 分支）＋ 部署与启动样例（`deploy/`、`scripts/migrate.js`、`scripts/proxy.mjs`）＋
> 参考解（`solution-ref` / `alt-ref`）＋ 程序化 verifier（6 个测试文件 24 例）＋ 规避样本（`evade-1/2/3` 与 `evade-shell`）＋ 证据链（`EVIDENCE.md`、`BID-ALIGNMENT.md`）。

## 1. 题目背景

「signupkit 活动报名站」是一个面向城市活动的在线报名站（虚构场景，数据全为合成数据）：

- `/` 首页：列出即将举行的活动（时间、地点、已报座位 / 名额）；
- `/events/[slug]` 活动详情页（服务端渲染）：名额统计、剩余名额、场次数量、分享链接与在线报名表单；
- `/api/events` 列表接口（`q` / `city` / `status` 过滤、分页），`POST /api/signups` 报名接口（名额校验、邮箱去重、事务锁行；成功返回 200）；
- 主办方用邮箱登录（`POST /api/auth/login`），换取 HMAC 签名的 `sid` Cookie；`/admin/signups` 是受保护的后台，分页查看报名明细；
- 数据模型：`organizers` / `events` / `sessions`（每场活动 20 个场次）/ `signups`；
- 部署方式：`next build`（`output: "standalone"`）后由 `node server.mjs`（或 `deploy/start.sh` 以 `exec node server.mjs`）启动；
  线上前面挂 TLS 终结的反向代理（`deploy/nginx.conf` 样例；本地同规则 Node 反代桩为 `scripts/proxy.mjs --port 8212`），容器里 node 是 1 号进程（容器样例 `deploy/Dockerfile`）。

初始 workspace（`main` 分支）里，这个站在开发机上 `npm run dev` 一切正常；
但按 `deploy/` 里的样例部署到反代后面，出现下面这组连环故障。做题者要**在保留全部既有功能与数据契约的前提下**排掉它们。

## 2. 现场症状（不给答案）

1. **CI 构建失败，但构建机连不上内网数据库。** 报错出现在 “Failed to collect page data”，
   构建机环境变量里没有 `DATABASE_URL`（或数据库暂时不可达）。运维拒绝为构建机开库——需要让构建本身不依赖数据库。
2. **standalone 产物在部署机上能起，但页面没有样式、交互脚本全部 404**，`/logo.svg` 也 404。
3. **页面里的链接和登录后的跳转都指向 `http://localhost:3113`。** 浏览器在反代域名下打开站点，
   点登录却被 302 到本机地址；页面源码里的 canonical 与「分享链接」也是 localhost。
   运维在部署机上配了 `PUBLIC_ORIGIN=https://<对外域名>`，页面却毫无变化。
4. **登录态在 HTTPS 下不安全、在反代后面行为不一致。** 登录下发的 `sid` Cookie 没有 `HttpOnly`，
   经 HTTPS 反代访问时也没有 `Secure`；而本地 `http://127.0.0.1` 调试登录又必须能用（不能被强制 `Secure` 弄坏）。
5. **没有健康检查端点。** 负载均衡探活打 `/api/healthz` 得到 404；规范要求它 200 且真实反映数据库连通性，
   数据库不可达时必须 503（响应体带依赖名 `database`），而不是永远 200；就绪检查在启动期依赖不可用时也要 503、依赖就绪后转 200，且响应禁缓存。
6. **重启与停机不可靠。** 同一工作目录重复执行 `node server.mjs` 会起出第二个实例（端口冲突后才崩，
   报错里看不出是重复启动）；`docker stop` / `kill -TERM` 时进程立刻退出，正在提交的报名请求被拦腰截断，
   退出码也不是 0，`.run/signupkit.pid` 这种单实例锁文件压根不存在；
   收到 SIGTERM 后就绪检查应立即转 503，保持监听 2 秒让负载均衡摘流，2 秒后不再接受新请求，
   在途的报名请求（约 400 毫秒后完成）必须返回 200 且落库，进程在 10 秒内以退出码 0 退出。

六类症状分别落在构建期、产物分发、运行期对外地址、Cookie 安全属性、健康检查、进程生命周期六个不同的修复面上——
刻意让它们互相遮蔽：只修一处，verifier 其余组仍会红。

## 3. 仓库结构与分支

| 分支 | 内容 | 新版 verifier 实测结果 |
| --- | --- | --- |
| `main` | 初始 workspace：完整业务功能＋上述缺陷 | 21 failed / 3 passed（绿：b3、s4、d1） |
| `solution-ref` | 参考解（`force-dynamic` 去构建期取数＋按请求头推导对外地址＋postbuild 拷静态资源＋安全 Cookie＋`/api/healthz`＋带锁与排空就绪语义的 `server.mjs`） | 24/24 全绿 |
| `alt-ref` | 第二种正确实现（`revalidate = 0`＋`connection()`；删 middleware 改为页面内 `redirect("/login")`；`next/headers` 取 host；`cookies()` 写会话；独立 `pg.Client` 探活；`wx` 排他锁；启动时自愈拷贝静态资源） | 24/24 全绿 |
| `evade-1` | 删掉 `force-static` 与 `generateStaticParams`，但把查询挪到模块顶层「预热」 | 1 failed / 23 passed，红 `{b1}`（构建期触库） |
| `evade-2` | 只把 `public/` 与 CSS 拷进产物（没拷 JS chunk） | 1 failed / 23 passed，红 `{s1}`（脚本 404） |
| `evade-3` | `/api/healthz` 不查库，永远回 200 `db=up` | 3 failed / 21 passed，红 `{h2,h4,d2}`（假健康检查同时破坏降级与就绪语义） |
| `evade-shell` | `deploy/start.sh` 不用 `exec`，shell 包一层再起 node | 1 failed / 23 passed，红 `{d1}`（一号进程不是 node） |

verifier 文件（6 个测试文件＋`harness.mts`＋`global-setup.mts`＋`run.sh`）在所有分支上逐字节一致（`git diff main <branch> -- verifier` 为空）；
补丁通道：`solution/deploy.patch`（main→solution-ref）、`alt/fix.patch`（main→alt-ref）、
`evidence/evasion/evade-{1,2,3,shell}.patch`（solution-ref→evade-N），
可 `git apply` 到一个干净 checkout 后直接跑 verifier。

说明：`solution-ref` / `alt-ref` / `evade-*` 只携带代码树、`deploy/` 启动样例、`scripts/` 入口与 verifier（不含文档与证据）；
任务说明、证据链、补丁与 `MANIFEST.sha256` 一律以 `main` 为准（这些分支上的 `MANIFEST.sha256` 口径不适用，也不应在这些分支上核对清单）。

## 4. 环境要求与启动步骤

- Node.js v22（需 ≥ 20，`fetch`、`node:crypto` 与 standalone 输出均依赖）；npm 10
- PostgreSQL 17.6（本地 `127.0.0.1:5433`；库名 `signupkit`；测试口令从本机环境变量或口令文件读取，不写进题面与交付正文）
- Windows / Linux 均可；verifier 用 `npm run build` 的 shell 语义，不依赖特定 OS 命令
- **进程、端口检查工具（d1 判定监听 PID 的真实可执行文件与入口 PID 一致性时使用）**：
  - Linux：`/proc` 必须已挂载且可读。判分读取 `/proc/<pid>/exe` 得到监听进程的真实可执行文件，
    `/proc/<pid>/comm` 只作为进程标题证据写入 `d1-process.txt`，不用于判定；`/proc/<pid>/exe` 不可读时回退
    `ps -p <pid> -o exe=`，因此需要 procps 的 `ps`。按监听端口反查 PID 先用
    `lsof -t -iTCP:<port> -sTCP:LISTEN`，`lsof` 缺失时回退 iproute2 的 `ss -ltnp`。
    Debian/Ubuntu 安装：`apt-get install -y procps lsof iproute2`；Alpine 安装：`apk add --no-cache procps lsof iproute2`。
  - Windows：使用系统自带 `tasklist` / `netstat`，无需额外安装。
  - 判分口径：d1 断言监听 PID 的真实可执行文件（Linux 从 `/proc/<pid>/exe` 读取，如 `/usr/local/bin/node`）的 basename 为 `node`；
    **不使用** `ps -o comm=` 的进程标题字面值——Next.js 启动后会把进程标题改成 `next-server (v1...)`（`/proc/<pid>/comm` 被内核截断为 `next-server (v1`），
    但可执行文件仍是 node。POSIX 上同时断言监听 PID == `deploy/start.sh` 入口 PID（shell 未 `exec` 时监听 PID 是 node 子进程，不等于入口 PID），
    且监听进程的真实可执行文件与入口使用的 node 二进制（`realpath(process.execPath)`）是同一文件。

步骤（独立迁移入口 + 种子 + 构建 + 双实例 + Node 反代）：

```bash
# 1) 独立迁移入口（只建库/建表，幂等；空库可用）
node scripts/migrate.js

# 2) 灌入合成数据（幂等，可重复跑；固定 SEED=20261227）
#    3 位主办方 / 40 场活动 / 800 个场次 / 5,000 条报名
SEED=20261227 node scripts/seed.mjs

# 3) 构建（不设 DATABASE_URL 或停库也必须成功）
npm ci && npm run build

# 4) 两实例（同一台机器上请放在各自工作目录/容器里，各自持有 .run/signupkit.pid）
#    实例 A（端口 8210）
DATABASE_URL="postgres://postgres:<本地测试口令>@127.0.0.1:5433/signupkit" \
SESSION_SECRET="至少32字节的本地开发值-please-change-me" PORT=8210 HOSTNAME=127.0.0.1 \
  node server.mjs
#    实例 B（端口 8211，另起一个工作目录或容器）
DATABASE_URL="postgres://postgres:<本地测试口令>@127.0.0.1:5433/signupkit" \
SESSION_SECRET="至少32字节的本地开发值-please-change-me" PORT=8211 HOSTNAME=127.0.0.1 \
  node server.mjs

# 5) 同规则 Node 反代桩（8212 → 8210/8211；按 nginx 样例传 X-Forwarded-Proto/Host）
node scripts/proxy.mjs --port 8212 --upstreams 127.0.0.1:8210,127.0.0.1:8211 --scheme https

# 6) 容器样例（构建期不注入 DATABASE_URL；start.sh 用 exec 让 node 成为 PID 1）
# docker build -f deploy/Dockerfile -t signupkit-p19013 .
# docker run --rm -p 8210:8210 -e DATABASE_URL=... -e SESSION_SECRET=... signupkit-p19013

# 7) 跑 verifier（自带三连构建 / 起服 / 反代头 / 信号编排，全程无人值守）
bash verifier/run.sh
```

verifier 运行期间会读写 `signupkit` 库、在 3151–3159 端口起独立服务器进程，不需要预先手动起服；
`SESSION_SECRET` 由 verifier 自己注入（见 `verifier/harness.mts`），不污染仓库。
`verifier/run.sh` 可在全新空库一键运行：判分编排先确保 `signupkit` 库存在，再由 `scripts/seed.mjs`
以 `IF NOT EXISTS` 建表并灌种子，随后才清理旧哨兵、构建与判分；无需预先执行上面的 1–2 步。
种子数据固定（`SEED=20261227`，mulberry32）：3 位主办方 / 40 场活动 / 800 个场次 / 5,000 条报名（其中 211 条 cancelled），
容量按「已确认座位 × 1.1 + 10」回填，报名与容量永远自洽。计数证据见 `evidence/bid-reconcile/seed-20261227.txt` 与 `seed-counts-sql.txt`。

## 5. verifier 的 24 例（六组）

六个组，每例都是可执行断言，不靠人眼判断：

- **运行配置（r1–r4，4 例）**：
  - r1 换域名重启后活动页表单与分享链接使用新域名（`PUBLIC_ORIGIN` 分别设 A/B 两个域名重启，分享链接与 canonical 都跟随，且表单渲染、无 localhost）；
  - r2 首屏（首页与活动详情）不含 `localhost` / `127.0.0.1:3113`；
  - r3 未设 `PUBLIC_ORIGIN` 时对外地址回退请求 `Host`；
  - r4 构建产物（`.next/standalone` 与 `.next/static`，跳过 node_modules）里搜不到写死域名 `localhost:3113`。
- **静态资产（s1–s4，4 例）**：
  - s1 首屏引用的每个 `/_next/static` 脚本 200 且 `cache-control` 含 `immutable`；
  - s2 首屏样式表 200 且正文大于 1KB；
  - s3 公开图片 `/logo.svg` 200 且是 SVG；
  - s4 缺失的静态资源返回 404 且不回 HTML。
- **反代与 Cookie（p1–p4，4 例）**：
  - p1 带 `X-Forwarded-Proto: https` 登录时 `Set-Cookie` 含 `Secure`、`SameSite=Lax` 与 `HttpOnly`；
  - p2 https 头下未登录跳转 `/login`（相对路径或 https 同源绝对地址，无明文 http、无 localhost、无循环）、登录后 303 同源 `/admin/signups` 且带 sid 可达；
  - p3 外域 `Host` 下首页 canonical 与活动详情分享链接使用外域而非 localhost；
  - p4 直连 `127.0.0.1:<port>` 仍可用：首页 200、canonical 用直连 Host、Cookie 不带 Secure、带 sid 可进后台。
- **构建解耦（b1–b3，3 例）**：
  - b1 停库/无库构建成功：不设 `DATABASE_URL` 与 `DATABASE_URL` 指向停库诱饵端口（5499）两种构建退出码均为 0，且构建期对 5499 的 TCP 连接数为 0；
  - b2 运行期渲染构建后插入的哨兵活动标题，详情页渲染场次计数（20）；同时断言种子计数为 3 主办方 / 40 活动 / 800 场次 / 5000 报名；
  - b3 未知活动详情返回 404。
- **健康检查（h1–h4，4 例）**：
  - h1 库正常 `/api/healthz` 200、`db=up`、`version` 含 `17.`；
  - h2 库不可达时 503、`db=down`，响应体含依赖名 `database`；
  - h3 `/api/healthz` 不被缓存（`cache-control` 含 `no-store`）；
  - h4 启动前依赖不可用（5499 网关关闭）时 503，随后依赖就绪（网关注入转发到真实 PG）转为 200。
- **停机排空（d1–d5，5 例）**：
  - d1 一号进程为 node：从 `deploy/start.sh` 启动，启动样例必须 `exec node server.mjs`，监听端口的进程映像必须是 node；POSIX/容器上进一步断言监听进程 pid 等于入口进程 pid（即 PID 1）；
  - d2 收到 SIGTERM 后 1.5 秒内 `/api/healthz` 转 503；
  - d3 SIGTERM 2 秒后新请求不再被路由（端口关闭）；
  - d4 在途约 400 毫秒的 `POST /api/signups`（请求体分两段）在 SIGTERM 后完成：返回 200 且落库；
  - d5 SIGTERM 后 10 秒内以退出码 0 退出并清理 `.run/signupkit.pid`。

组间故意正交：r 组用环境域名与请求 Host 区分「环境变量 / 请求头 / 写死产物」；s 组只测产物分发；
p 组用不同请求头组合区分反代与直连；b 组用停库诱饵与构建后哨兵验证构建解耦与运行期渲染；
h 组用可开关 TCP 网关模拟依赖从不可用到就绪；d 组用真实的报名请求与进程编排验证停机语义。
Windows 上 `signal-host.mjs` 以 IPC 触发 `process.emit("SIGTERM")`（与旧版一致）；POSIX 上直接对 `node server.mjs` 发真实 SIGTERM。

## 6. 验收标准映射（对应工单五条）

1. **题全**：任务说明（本文件）＋初始 workspace（main）＋部署样例（`deploy/` 容器、nginx、systemd、启动脚本）＋独立迁移入口（`scripts/migrate.js`）＋同规则 Node 反代桩（`scripts/proxy.mjs`）＋参考解（两个）＋verifier（24 例）齐全。
2. **独立复现**：EVIDENCE.md 给出各分支实跑命令、原始输出与证据；README/TASK 给出独立启动（迁移/种子/构建/双实例/反代）步骤。
3. **verifier 独立设计与覆盖**：六个正交组覆盖运行配置 / 静态资产 / 反代与 Cookie / 构建解耦 / 健康检查 / 停机排空，全部为程序化断言；设计动机与反例设计见 trajectory.md。AC3 要求的独立工程师复核记录待外部真人工程师完成（复核包见 `review/`；AI 独立审查记录明确标注为非真人，不能替代 AC3）。
4. **不完整实现与规避测试不通过；不同正确实现均通过**：main 与四组反例的失败项见 §3 表；solution-ref 与 alt-ref 两份独立实现均 24/24。
5. **来源与授权**：SOURCES.md——全部代码本题自写，依赖 MIT/Apache-2.0 清单＋版本台账，数据为种子生成，无任何真实生产数据 / 有效凭证 / 第三方受限素材。

## 7. 边界与非目标

- 只考「单机 standalone + TLS 终结反代」部署路径；多容器编排、CDN、零停机滚动发布不在范围。双实例样例为同一台机器上的两个独立工作目录/容器，经 Node 反代桩 8212 轮询；不含真实域名、证书与云主机，https 以协议头模拟。
- 不改认证体系（保持 HMAC Cookie），不引入 ORM / 新依赖；修复必须保留既有路由、接口响应字段与数据契约。
  `sid` Cookie 的精确格式为 `${org_id}.${hex(HMAC-SHA256(SESSION_SECRET, "organizer:" + org_id)) 的前 32 位}`
  （p 组通过真实 `POST /api/auth/login` 取回 sid，再校验 Cookie 的 `HttpOnly` / `Secure` / `SameSite=Lax`、跳转与后台可达；
  h 组不使用 sid；`harness.mts` 保留 `signOrganizer` 工具函数，当前 24 例未直接调用它；换 Cookie 格式视为破坏既有契约）。
- 报名接口成功状态码为 200（JSON 字段不变），表单按成功状态处理；这是本次按竞标原文「在途报名请求返回 200」对齐的结果。
- 对外地址的推导口径：请求带 `X-Forwarded-Host` 时用它，否则用 `Host`；协议看 `X-Forwarded-Proto`，否则看请求自身协议；
  配置了 `PUBLIC_ORIGIN` 时以它为准（去掉末尾斜杠）。重定向 `Location` 允许相对路径（`/login`、`/admin/signups`）或与请求同源的绝对地址。
- 单实例锁与停机契约：锁文件 `.run/signupkit.pid`（内容为当前进程 pid，退出时清理；锁按工作目录生效，双实例需各自工作目录/容器）；
  同一工作目录重复启动须在 5 秒内非零退出且 stderr 含 `already running`；
  `SIGTERM` 后立即置排空标志（`/api/healthz` 503）、保持监听 2 秒（默认，环境变量可调）让流量摘除、
  2 秒后停止接收新连接、等在途请求完成，10 秒内以退出码 0 退出并清理 pid 文件；在途报名请求返回 200 并落库。
- 健康检查契约：`/api/healthz` 返回 JSON，正常 200（`status=ok`、`db=up`、`dependency=database`、`version` 含 PG 版本），
  依赖不可用或排空期 503（`db=down` 或 `status=draining`、`dependency=database`），响应 `cache-control: no-store`；
  启动期依赖不可用 503，依赖就绪后 200。
- 修订边界：允许重构 `lib/`、`server.mjs`、`next.config.mjs`、`deploy/start.sh` 与页面渲染方式，不允许删改 verifier 或业务路由签名。
- 与竞标口径对应：六组 24 例按竞标原文 4/4/4/3/4/5 实现；真实四轮轨迹保留并逐项映射到约定三阶段（见 `BID-ALIGNMENT.md` 与 `trajectory.md` 附记）；
  `deploy/` 容器样例与 Node 反代桩、独立 `scripts/migrate.js`、8210/8211 双实例经 8212 的实测记录、shell 包装反例（`evade-shell`）均已补齐。
- 本机 Docker 守护未运行，容器样例未在本机执行（仅静态校验与等价的 `deploy/start.sh` 本地实跑）；Docker 环境下的容器构建/运行需在有守护进程的机器上复验。
- 当前为订单消息 #6496 的核查与补齐；平台已禁止再次 POST solution，改动通过公开仓库新 commit 与订单消息回复交付。
