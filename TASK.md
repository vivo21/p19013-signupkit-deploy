# 活动报名站（signupkit）：Next.js 全栈部署排障题

> 一单一件：本题是一个完整可运行的「Next.js 全栈 · 部署排障」任务包——
> 任务说明（本文件）＋ 初始 workspace（`main` 分支）＋ 部署样例（`deploy/`）＋ 参考解（`solution-ref` / `alt-ref`）＋
> 程序化 verifier（24 例）＋ 规避样本（`evade-1/2/3`）＋ 证据链（`EVIDENCE.md`）。

## 1. 题目背景

「signupkit 活动报名站」是一个面向城市活动的在线报名站（虚构场景，数据全为合成数据）：

- `/` 首页：列出即将举行的活动（时间、地点、已报座位 / 名额）；
- `/events/[slug]` 活动详情页（服务端渲染）：名额统计、剩余名额、分享链接与在线报名表单；
- `/api/events` 列表接口（`q` / `city` / `status` 过滤、分页），`POST /api/signups` 报名接口（名额校验、邮箱去重、事务锁行）；
- 主办方用邮箱登录（`POST /api/auth/login`），换取 HMAC 签名的 `sid` Cookie；`/admin/signups` 是受保护的后台，分页查看报名明细；
- 部署方式：`next build`（`output: "standalone"`）后把 `.next/standalone` 拷到部署机，由 `node server.mjs` 启动；
  线上前面挂 TLS 终结的反向代理（`deploy/nginx.conf` 样例），容器里 `server.mjs` 是 1 号进程。

初始 workspace（`main` 分支）里，这个站在开发机上 `npm run dev` 一切正常；
但按 `deploy/` 里的样例部署到反代后面，出现下面这组连环故障。做题者要**在保留全部既有功能与数据契约的前提下**排掉它们。

## 2. 现场症状（不给答案）

1. **CI 构建失败，但构建机连不上内网数据库。** 报错出现在 “Failed to collect page data”，
   构建机环境变量里没有 `DATABASE_URL`。运维拒绝为构建机开库——需要让构建本身不依赖数据库。
2. **standalone 产物在部署机上能起，但页面没有样式、交互脚本全部 404**，`/logo.svg` 也 404。
3. **页面里的链接和登录后的跳转都指向 `http://localhost:3113`。** 浏览器在反代域名下打开站点，
   点登录却被 302 到本机地址；页面源码里的 canonical 与「分享链接」也是 localhost。
   运维在部署机上配了 `PUBLIC_ORIGIN=https://<对外域名>`，页面却毫无变化。
4. **登录态在 HTTPS 下不安全、在反代后面行为不一致。** 登录下发的 `sid` Cookie 没有 `HttpOnly`，
   经 HTTPS 反代访问时也没有 `Secure`；而本地 `http://127.0.0.1` 调试登录又必须能用（不能被强制 `Secure` 弄坏）。
5. **没有健康检查端点。** 负载均衡探活打 `/api/healthz` 得到 404；规范要求它 200 且真实反映数据库连通性，
   数据库不可达时必须 503，而不是永远 200。
6. **重启与停机不可靠。** 同一台机器上重复执行 `node server.mjs` 会起出第二个实例（端口冲突后才崩，
   报错里看不出是重复启动）；`docker stop` / `kill -TERM` 时进程立刻退出，正在提交的报名请求被拦腰截断，
   退出码也不是 0，`.run/signupkit.pid` 这种单实例锁文件压根不存在。

六类症状分别落在构建期、产物分发、运行期对外地址、Cookie 安全属性、健康检查、进程生命周期六个不同的修复面上——
刻意让它们互相遮蔽：只修一处，verifier 其余组仍会红。

## 3. 仓库结构与分支

| 分支 | 内容 | verifier 实测结果 |
|---|---|---|
| `main` | 初始 workspace：完整业务功能＋上述缺陷 | 21 failed / 3 passed（绿：b3、c3、c4） |
| `solution-ref` | 参考解（`force-dynamic` 去构建期取数＋按请求头推导对外地址＋postbuild 拷静态资源＋安全 Cookie＋`/api/healthz`＋带锁与排空的 `server.mjs`） | 24/24 全绿 |
| `alt-ref` | 第二种正确实现（`revalidate = 0`＋`connection()`；删 middleware 改为页面内 `redirect("/login")`；`next/headers` 取 host；`cookies()` 写会话；独立 `pg.Client` 探活；`wx` 排他锁；启动时自愈拷贝静态资源） | 24/24 全绿 |
| `evade-1` | 删掉 `force-static` 与 `generateStaticParams`，但把查询挪到模块顶层「预热」 | 2 failed / 22 passed，恰好红 `{b1, b2}` |
| `evade-2` | 只把当时 404 的 `public/` 与 CSS 拷进产物（没拷 JS chunk） | 2 failed / 22 passed，恰好红 `{s1, s3}` |
| `evade-3` | `/api/healthz` 不查库，永远回 200 `db=up` | 1 failed / 23 passed，恰好红 `{h2}` |

verifier 文件（测试文件＋`harness.mts`＋`global-setup.mts`＋`run.sh`）在所有分支上逐字节一致（`git diff main <branch> -- verifier` 为空）；
补丁通道：`solution/deploy.patch`（main→solution-ref）、`alt/fix.patch`（main→alt-ref）、
`evidence/evasion/evade-{1,2,3}.patch`（solution-ref→evade-N），
可 `git apply` 到一个干净 checkout 后直接跑 verifier。

说明：`solution-ref` / `alt-ref` / `evade-1/2/3` 只携带代码树与 verifier（不含文档与证据）；
任务说明、证据链、补丁与 `MANIFEST.sha256` 一律以 `main` 为准（这些分支上的 `MANIFEST.sha256` 口径不适用，也不应在这些分支上核对清单）。

## 4. 环境要求与启动步骤

- Node.js v22（需 ≥ 20，`fetch`、`node:crypto` 与 standalone 输出均依赖）；npm 10
- PostgreSQL 17.6（本地 `127.0.0.1:5433`；库名 `signupkit`，`postgres / clawhunt123`）
- Windows / Linux 均可；verifier 用 `npm run build` 的 shell 语义，不依赖特定 OS 命令

步骤：

```bash
# 1) 建库（一次性；仅手工起开发服需要；直接跑第 4 步 verifier 可跳过 1–2 步）
createdb -h 127.0.0.1 -p 5433 -U postgres signupkit

# 2) 灌入合成数据（幂等，可重复跑；手工起开发服时执行）
node scripts/seed.mjs

# 3) 起开发服（SESSION_SECRET 须 ≥32 字节）
export DATABASE_URL="postgres://postgres:clawhunt123@127.0.0.1:5433/signupkit"
export SESSION_SECRET="至少32字节的本地开发值-please-change-me"
npm run dev            # http://127.0.0.1:3113

# 4) 跑 verifier（自带构建 / 起服 / 反代头 / 信号编排，全程无人值守）
bash verifier/run.sh
```

verifier 运行期间会读写 `signupkit` 库、在 3151–3158 端口起独立服务器进程，不需要预先手动起服；
`SESSION_SECRET` 由 verifier 自己注入（见 `verifier/harness.mts`），不污染仓库。
`verifier/run.sh` 可在全新空库一键运行：判分编排先确保 `signupkit` 库存在，再由 `scripts/seed.mjs`
以 `IF NOT EXISTS` 建表并灌种子，随后才清理旧哨兵、构建与判分；无需预先执行上面的 1–2 步。
本次订单消息 #6198 的修复与全新空库复跑记录见 `evidence/fresh-empty-db/SUMMARY.md`。
种子数据固定（`SEED=20261227`，mulberry32）：8 位主办方 / 40 场活动 / 5,000 条报名（其中 211 条 cancelled），
容量按「已确认座位 × 1.1 + 10」回填，报名与容量永远自洽。

## 5. verifier 的 24 例

六个组，每例都是可执行断言，不靠人眼判断：

- **build（b1–b4）**：无 `DATABASE_URL` 构建退出码 0；构建期观察哨（对 `DATABASE_URL` 指向的诱饵端口做 TCP 连接计数）证明构建不触库；正常环境构建退出码 0 且产出 `.next/standalone/server.js`；缺 `SESSION_SECRET`（或短于 32 字节）时 `node server.mjs` 启动即崩并在 stderr 报出变量名。
- **static（s1–s5）**：首屏 HTML 引用的每个 CSS/JS 子资源 200；CSS 200 且 >1KB；JS chunk 全部 200（单块 >50B）且总体积 >20KB；`/logo.svg` 200；**构建后新插入的哨兵活动必须出现在首屏**（把数据烤死在构建期的实现过不了 s5）。
- **origin（o1–o3）**：带 `Host` / `X-Forwarded-Host` 请求首页，`<link rel="canonical">` 用该域名（不是 localhost）；带 `X-Forwarded-Host` 请求活动详情页，「分享链接」用该域名；设置 `PUBLIC_ORIGIN` 时 canonical 以它为准。
- **cookie（c1–c4）**：登录响应的 `Set-Cookie` 含 `HttpOnly`；带 `X-Forwarded-Proto: https` 登录时含 `Secure`；纯 http 请求登录时**不**带 `Secure`；携带合法 `sid` 访问 `/admin/signups` 返回 200 且不出现重定向循环（手动跟随 ≤2 跳后落地 200）。
- **health（h1–h4）**：`/api/healthz` 200 且 `db=up`、`version` 含 `17.`；`DATABASE_URL` 指向不可达端口时 503 且 `db=down`；未登录访问 `/admin/signups` 3xx 到**同源**的 `/login`（Location 不得指向 localhost 或其他主机）；登录失败路径（邮箱格式非法 400、主办方不存在 401）返回对应状态，且合法登录后 303 落到同源 `/admin/signups`。
- **lifecycle（l1–l4）**：`node server.mjs` 启动后 `.run/signupkit.pid` 存在且内容等于该进程 pid、端口可服务；运行中二次启动 5 秒内非零退出、stderr 含 `already running` 与持锁 pid，且首实例仍健康；`SIGTERM` 后 5 秒内以退出码 0 退出并清掉 pid 文件；优雅停机期间已建立的在途请求（慢速上传中的 `POST /api/signups`）仍拿到 201，新连接被拒，退出后 `pg_stat_activity` 里 `application_name='signupkit'` 的连接数为 0。

组间故意正交：s5 的哨兵活动由 globalSetup 在构建**之后**插入；o/c 组用不同的请求头组合区分「按请求推导」与「环境变量写死」；
l4 的慢请求是一条真实的报名请求（分两段发送请求体），不是测试钩子。

## 6. 验收标准映射（对应工单五条）

1. **题全**：任务说明（本文件）＋初始 workspace（main）＋部署样例（`deploy/`）＋参考解（两个）＋verifier（24 例）齐全。
2. **独立复现**：EVIDENCE.md 给出 `npm ci` 后全新 clone 的完整台账，命令与原始输出逐条在案。
3. **verifier 独立设计与覆盖**：六个正交组覆盖构建 / 产物 / 对外地址 / Cookie / 健康检查 / 生命周期，全部为程序化断言；覆盖动机与反例设计见 trajectory.md。
4. **不完整实现与规避测试不通过；不同正确实现均通过**：main 台账见 §3 表；evade-1/2/3 各自恰好红对应组；solution-ref 与 alt-ref 两份独立实现均 24/24。
5. **来源与授权**：SOURCES.md——全部代码本题自写，依赖 MIT/Apache-2.0 清单＋版本台账，数据为种子生成，无任何真实生产数据 / 有效凭证 / 第三方受限素材。

## 7. 边界与非目标

- 只考「单机 standalone + TLS 终结反代」部署路径；多容器编排、CDN、零停机滚动发布不在范围。
- 不改认证体系（保持 HMAC Cookie），不引入 ORM / 新依赖；修复必须保留既有路由、接口响应字段与数据契约。
  `sid` Cookie 的精确格式为 `${org_id}.${hex(HMAC-SHA256(SESSION_SECRET, "organizer:" + org_id)) 的前 32 位}`
  （c 组 / h4 用例按此格式直接构造会话 Cookie，登录接口下发的 Cookie 也被同一实现校验；换格式视为破坏既有契约）。
- 对外地址的推导口径：请求带 `X-Forwarded-Host` 时用它，否则用 `Host`；协议看 `X-Forwarded-Proto`，否则看请求自身协议；
  配置了 `PUBLIC_ORIGIN` 时以它为准（去掉末尾斜杠）。重定向 `Location` 允许相对路径（`/login`、`/admin/signups`）或与请求同源的绝对地址。
- 单实例锁与停机契约：锁文件 `.run/signupkit.pid`（内容为当前进程 pid，退出时清理）；重复启动须在 5 秒内非零退出且 stderr 含 `already running`；
  `SIGTERM` 须以退出码 0 退出、在途请求完成、退出后无残留连接。
- 修订边界：允许重构 `lib/`、`server.mjs`、`next.config.mjs` 与页面渲染方式，不允许删改 verifier 或业务路由签名。
- 偏差声明（与竞标承诺的 24 例口径逐项对照）：总例数仍为 24（build 4 / static 5 / origin 3 / cookie 4 / health 4 / lifecycle 4），无增删。
  三处口径校准如实记录：① s3 原定「每个 chunk >1KB」在实测产物上会误杀正确实现（实测 main-app chunk 约 557B、页面 chunk 约 185B），
  改为「单块 >50B 且首屏 JS 总体积 >20KB」，仍能拦住漏拷 JS chunk 的 evade-2；② 因单实例锁要求同一时刻只能有一个实例，
  origin / health 组每例用 `withServer` 串行起停服务器，断言本身不变；③ Windows 无真实 SIGTERM，lifecycle 组经
  `verifier/signal-host.mjs` 以 IPC 触发 `process.emit("SIGTERM")` 等价模拟，POSIX 上直接对 `node server.mjs` 发真实信号。
  另：基线 3 个绿例（b3 正常构建、c3 纯 http 不加 Secure、c4 带合法 sid 访问后台）为设计内的「不得破坏」回归项，与症状清单一致。
