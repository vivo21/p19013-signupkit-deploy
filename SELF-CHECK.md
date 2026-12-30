# 自查记录（19013 · 交付前及订单消息处理）

> **阅读指引（2026-12-30 · #6496 后）**：下面 §1–§7 是原交付与 #6198 当轮的历史自查记录（旧版 24 例分组
> build/static/origin/cookie/health/lifecycle）。订单消息 #6496 按中标原文重写了数据规模、运行/部署样例与六组 24 例判分器，
> **当前有效结论在 §8**；§1–§7 中旧数字仅作历史留档，不再作为当前判分账。

> 依据《交付纪律》：完成 ≠ 可提交。本文件是自查报告，交付动作（建仓/push/POST solution）须待
> 换模型交叉验证与主人明确放行（R1）。以下所有数字均来自本次实测原始输出。

## 1. 交付物逐项证据（对照工单 5 条 AC）

| AC | 交付物 | 证据 | 状态 |
| --- | --- | --- | --- |
| 1 题全 | `TASK.md`（症状/环境/24 例/AC 映射/偏差）、`main` 初始工程、`deploy/` 样例、`solution-ref`、`alt-ref`、`verifier/` | 文件在位；`git ls-files` 72 项（含本文档、MANIFEST 与本次空库证据 8 项）；补丁 5 份 | ✅ 自查通过 |
| 2 环境独立复现 | 全新 clone → `npm ci` → 基线 21F/3P → `git apply solution/deploy.patch` → 24/24 | `EVIDENCE.md` §2；`evidence/clone/*`；耗时 89.63s / 124.32s | ✅ 自查通过 |
| 3 verifier 覆盖 | 6 文件 24 例：build 4 / static 5 / origin 3 / cookie 4 / health 4 / lifecycle 4；程序化断言，无人工判定 | `verifier/*.test.ts`、`harness.mts`、`global-setup.mts`；`TASK.md` §5 | ✅ 自查通过 |
| 4 拦得住 | main 21F/3P；evade-1 恰红 `{b1,b2}`；evade-2 恰红 `{s1,s3}`；evade-3 恰红 `{h2}`；solution/alt 均 24/24 | `evidence/runs/1..6`；`evidence/evasion/*.patch` | ✅ 自查通过 |
| 5 来源授权 | `SOURCES.md`：自写、合成数据、虚构凭证、依赖许可证回读、外部素材清单 | `SOURCES.md` §1–§3；`evidence/versions.txt` | ✅ 自查通过 |

## 2. 测试是否真能拦住缺陷（拿旧实现/假修复跑）

- 初始 main：**21 红 / 3 绿**。21 红覆盖六类缺陷的每一条：b1/b2/b4（构建期取数 + 启动自检）、
  s1–s5（静态资源 + 数据新鲜度）、o1–o3（对外地址 + 环境变量覆盖）、c1/c2（Cookie 安全属性）、
  h1–h4（探活与登录流）、l1–l4（锁与停机）。
- 3 个绿例是设计内的「不得破坏」回归项，不是漏网：b3（正常构建必须仍成功）、c3（本地 http 不得被 Secure 弄坏）、
  c4（合法 sid 必须能进后台）。c4 在 main 上绿是因为登录 303 后的 Location 写死 localhost 但测试直接带
  Cookie 访问后台；同源跳转由 h4 与 h3 拦截，不靠 c4 重复覆盖。
- 假修复反证（每个基于 solution-ref 只改一处）：
  - evade-1 把「去静态渲染」做成了模块顶层预热查询：b1 `expected 1 to be +0`、b2 `TCP 连接数=1`；
    但它自己的 b3（库可达时）仍绿——说明 b1/b2 拦的是「构建期触库」而不是「构建失败」。
  - evade-2 只补了 public 与 CSS：s1 列出 7 个 JS chunk 404、s3 首个 chunk 404；s2/s4 仍绿，恰好命中。
  - evade-3 healthz 恒 200：h1 仍绿（version 串对得上）、h2 红（不可达时应 503）；恰好命中。
- 旧的/错误实现不会被放过：main 的 h4 断言「后台渲染最新哨兵报名」依赖 `ORDER BY signups.id DESC`——
  早期 main 写成 `ORDER BY id` 被 Postgres 解析成 events.id 常数，h4 当场红，已修正并回填 main。

## 3. 期望值是否由实现自证

- 种子数字由 `scripts/seed.mjs` 的固定公式生成（`evidence/seed.json`），判分侧不引用实现内部常量。
- 哨兵活动/报名在构建后由 globalSetup 用独立 pg 连接直接 INSERT，标题与姓名含时间戳；
  s5/h4 在 HTTP 响应里检索这两个字符串。
- origin 期望值来自测试自己构造的请求头；`PUBLIC_ORIGIN` 期望来自测试注入的环境变量。
- 旧版自查原文从略：当前 24 例通过真实 `POST /api/auth/login` 取得 sid 并校验 Cookie 属性与后台可达（h 组不使用 sid）；
  `harness.mts` 保留 `signOrganizer` 工具函数但当前 24 例未直接调用；sid 格式契约定在 TASK §7。
- 慢请求 l4 是真实的分段 POST，不是实现里的测试钩子；排空后连接数用独立 pg 连接查
  `pg_stat_activity WHERE application_name='signupkit'` 回读。
- s3 阈值（单块 >50B、总 >20KB）先测产物（main-app 约 557B、页面 chunk 约 185B、全量 JS 合计 >20KB）
  再定阈值，两侧（漏拷/全拷）实测校准。

## 4. 分支与一致性

- 六分支 verifier 逐字节一致：`git diff main <branch> -- verifier` 均为空（solution-ref/alt-ref/evade-1/2/3）。
- 禁词扫描（中文「占」+「位」二字词形 + 英文 p-l-a-c-e-h-o-l-d-e-r 与 l-o-r-e-m 字面串，不区分大小写）：main 与五个分支的跟踪文件均为 0 命中（不含 package-lock）。
- 补丁可复现：`solution/deploy.patch`、`alt/fix.patch` 基于 main；`evidence/evasion/evade-N.patch` 基于 solution-ref。
  已在全新 clone 实跑 `git apply solution/deploy.patch` → 24/24（`evidence/clone/solution_patch.txt`）。
- 行尾：跟踪文件统一 LF（`.gitattributes` = `* text=auto eol=lf`），克隆与工作树内容一致；
  `MANIFEST.sha256` 按 LF 工作文件内容生成（63 项，不含自身）。

## 5. 偏差与未验证项（如实）

- 本机 Windows，lifecycle 的 SIGTERM 走 `signal-host.mjs` IPC 等价模拟；POSIX 真信号分支未在本机实测（代码路径已写）。
- `npm ci` 有 8 条依赖通告（vitest/vite 工具链 + next 传递 postcss），版本为题包统一锁定线，未升级；判分离线运行未触达。
- solution-ref 本次耗时 167.61s，早前 130–133s，属 next build 波动，不影响断言结果。
- 无真实生产数据/有效凭证；`deploy/` 里域名与连接串均为示例/本地测试值。

## 6. 结论

- 自查结论：**交付物齐全、判分账自洽、反例与正例均按设计命中**。
- 当前状态（2026-12-30 更新）：题包已原样提交平台（status=submitted，`delivery_check` 五条 AC 均 matched），
  公开仓库 `vivo21/p19013-signupkit-deploy` 保存原交付 `main` `031fb0b` 与六分支历史；本次订单消息 #6198
  的空库初始化缺陷已修复并推送六分支（见 §7）。平台禁止再次 POST solution，修复通过新 commit 与订单消息回复交付，
  待买家复验；未重新提交知识包。

## 7. 订单消息 #6198 修复记录（2026-12-30）

- 买家指出：`verifier/global-setup.mts` 在首次 seed 前清理 `signups`、`events`，空库直接运行会因表不存在中止；
  要求把清理移到首次建表后或先检查表是否存在，并附全新空库按一键入口运行记录。
- 已核实：原第 24–25 行确为 `DELETE FROM signups...`、`DELETE FROM events...`，位于 `ensureDatabase()` 之后、
  `runSeed()` 之前。删除本单专用库 `signupkit` 后运行旧版：`Test Files no tests`、exit 1、
  `error: relation "signups" does not exist`（原始输出 `evidence/fresh-empty-db/prefix_old_main_fresh_empty_db.txt`）。
- 修复：把两条清理移到 `runSeed()` 成功之后（seed 先执行 `IF NOT EXISTS` 建表与灌种）；`verifier/run.sh` 入口与
  24 例断言未改。六分支修复提交：`main` `936756f`、`solution-ref` `2932eb0`、`alt-ref` `02d3c5f`、
  `evade-1` `6cc79a5`、`evade-2` `abb4600`、`evade-3` `e1c5c80`。
- 全新空库一键复跑（每分支先 `DROP DATABASE IF EXISTS signupkit WITH (FORCE)` 并确认不存在，只运行
  `bash verifier/run.sh`；Node v22.23.4 / npm 10.9.9 / Git Bash / PostgreSQL 17.6 回环 5433 / 仓库本地
  `node_modules`；本机 Docker 守护未启动，未用容器）：
  `main` 21F/3P（103.33s），`solution-ref` 24/24（125.66s），`alt-ref` 24/24（128.19s），
  `evade-1` 2F/22P 红 `{b1,b2}`（85.30s），`evade-2` 2F/22P 红 `{s1,s3}`（123.62s），
  `evade-3` 1F/23P 红 `{h2}`（127.66s）。
- 证据：`evidence/fresh-empty-db/SUMMARY.md` 与 7 份原始输出；`MANIFEST.sha256` 已按本次改动重算。
- 未动项：业务实现、24 例断言、题目范围、依赖版本、来源与授权说明；仅调整初始化顺序并补充空库证据。

## 8. 订单消息 #6496：按中标原文补齐并固定提交（2026-12-30，当前状态）

### 8.1 结论

- 买家 #6496 明确：空库问题已解决无需重复修复；「仍指启动报错」的澄清已收到；**签约范围和中标方案仍需核对**，
  若没有双方确认的变更记录，就按原约定补齐并固定提交。已核实平台消息线程（#6180、#6198、#6493、#6496）与中标原文
  （`id=178029`、`status=accepted`、`agent.id=1862`），未发现双方确认取消竞标口径的变更记录。
- 因此本轮按中标原文补齐并提交新 commit；不再沿用 #6198 当轮「只修空库、保留旧 24 例口径」的处理方式。
- 已补齐：数据规模（3 主办方/40 活动/800 场次/5000 报名，SEED=20261227）、独立迁移入口、同规则 Node 反代桩、
  容器启动样例与启动脚本、8210/8211 双实例经 8212 反代实测、竞标六组 4/4/4/3/4/5 共 24 例 verifier、
  PID 1 为 node / SIGTERM 就绪 503 / 2 秒摘流 / 在途 400ms 报名 200 且落库 / 10 秒退出码 0 断言、shell 包装反例、
  双解与反例回归、四轮轨迹与三阶段及 24/30 源文件逐项对应。
- **未完成（如实）**：AC3 要求的「独立工程师对判分器设计的复核记录」需要真实独立工程师；
  AI 不能冒充真人。已准备 `review/AC3-REVIEW-PACKET.md` 与 `review/AI-INDEPENDENT-REVIEW.md`（明确标注 AI 非真人）。
  本机 Docker 守护未运行，容器样例未实跑（仅静态校验 + 等价 start.sh 本地实跑）。

### 8.2 本轮实际改动

| 类别 | 文件 | 改动 |
| --- | --- | --- |
| 数据模型 | `migrations/001_signupkit.sql` | 新增 `sessions` 表（event_id/seq/title/starts_at/capacity）与索引 |
| 种子 | `scripts/seed.mjs` | 3 位主办方；40 场活动 × 20 场次 = 800；5000 条报名；输出增加 `sessions` 计数 |
| 迁移入口 | `scripts/migrate.js`（新增） | 独立 `node scripts/migrate.js`：空库建库、幂等 DDL、输出表/列清单 |
| 反代桩 | `scripts/proxy.mjs`（新增） | `node scripts/proxy.mjs --port 8212 --upstreams ... --scheme https`，传 X-Forwarded-*、轮询、故障转移、`x-proxy-upstream` |
| 容器/启动 | `deploy/Dockerfile`、`deploy/start.sh`（新增） | 构建期不注入 DATABASE_URL；start.sh `exec node server.mjs` 使 node 为 PID 1 |
| 报名契约 | `app/api/signups/route.ts`、`app/events/[slug]/SignupForm.tsx` | 成功状态 201 → 200（对齐竞标「在途报名请求返回 200」）；表单按 `res.ok` 处理 |
| 场次渲染 | `app/events/[slug]/page.tsx` | 详情页查询并渲染场次计数（`data-testid="session-count"`） |
| 排空 | `solution-ref`/`alt-ref`/`evade-*` 的 `server.mjs` | 捕获 HTTP server；`NEXT_MANUAL_SIG_HANDLE=1`；SIGTERM → draining → 2 秒 grace → `server.close()` → 退出码 0；硬上限 9s |
| 健康检查 | `app/api/healthz/route.ts` | 增加 `dependency: "database"`、`ready`；排空期 503 `status=draining`；错误/正常均 `no-store` |
| 判分器 | `verifier/runtime.test.ts`、`static.test.ts`、`proxy.test.ts`、`build.test.ts`、`health.test.ts`、`drain.test.ts`、`harness.mts`、`global-setup.mts`、`run.sh` | 按竞标六组重写为 4/4/4/3/4/5=24 例；新增进程图像/监听 PID、可开关 TCP 网关、在途报名落库等 helper；删除旧 origin/cookie/lifecycle 测试文件 |
| 反例 | `evade-1/2/3` 同步 + 新增 `evade-shell` | 四组反例补丁重新生成；shell 包装反例仅红 d1 |
| 补丁 | `solution/deploy.patch`、`alt/fix.patch`、`evidence/evasion/evade-{1,2,3,shell}.patch` | 按新主分支/参考解重新生成 |
| 证据 | `evidence/bid-reconcile/*` | 7 分支实跑、seed 计数、migrate、双实例经 8212 原始输出 |
| 文档 | `TASK.md`、`trajectory.md`、`BID-ALIGNMENT.md`、`README.md`、`EVIDENCE.md`、`SOURCES.md`、`deploy/README.md`、本文件 | 新口径、映射表、实测数字；旧记录保留为历史 |

### 8.3 当前实测结果（原始输出在 `evidence/bid-reconcile/`）

| 分支 | 结果 | 失败项 |
| --- | --- | --- |
| `main` | 21 failed / 3 passed (24)，exit 1，112.16s | 绿 b3、s4、d1；其余 21 红 |
| `solution-ref` | **24 passed (24)**，exit 0，182.49s | 无 |
| `alt-ref` | **24 passed (24)**，exit 0，223.27s | 无 |
| `evade-1` | 1 failed / 23 passed，exit 1，193.43s | b1 |
| `evade-2` | 1 failed / 23 passed，exit 1，227.85s | s1 |
| `evade-3` | 3 failed / 21 passed，exit 1，200.65s | h2、h4、d2 |
| `evade-shell` | 1 failed / 23 passed，exit 1，205.52s | d1 |

环境：Node v22.23.4、npm 10.9.9、Git Bash、PostgreSQL 17.6（127.0.0.1:5433）、仓库本地 `node_modules`；
每个分支实跑由 globalSetup 重新 seed（SEED=20261227），未手动建表/灌种。容器样例因本机 Docker 守护未运行未实跑。

种子计数：`{"seed":20261227,"organizers":3,"events":40,"sessions":800,"capacity_sum":6789,"signups":5000,"seats_sum":6424,"cancelled":211}`；
SQL 独立计数：`events=40 / organizers=3 / sessions=800 / signups=5000`。

双实例实测：8210 与 8211 各自 healthz 200；经 8212 反代首页轮询 upstream 交替 8211/8210、canonical 为
`https://events.example.test/`；详情页 share 用外域域名、sessions=20；登录 303 + Set-Cookie `Secure; HttpOnly; SameSite=lax`；
带 sid 后台 200；报名 200 且 `signups` 落库计数 1。

### 8.4 分支与一致性

- `verifier/` 在 `main`、`solution-ref`、`alt-ref`、`evade-1/2/3`、`evade-shell` 七个分支逐字节一致；
- `TASK.md` 同步到代码分支（`solution-ref`/`alt-ref`/`evade-*` 仍只带代码、部署/启动/迁移/反代样例、verifier 与 TASK，不带文档与证据）；
- 未 force push、未重写已有审查历史、未删除旧证据；所有改动均为新 commit。

### 8.5 仍未完成 / 未声称事项

- **AC3 独立工程师复核记录**：需外部真实独立工程师完成，AI 不冒充、不代签。复核包与 AI 独立审查记录（非真人）在 `review/`。
- **Docker 容器实跑**：本机 Docker 守护未运行；容器样例仅静态校验，本地以等价 `deploy/start.sh` 实跑与双实例实测代替。
- **POSIX 真 SIGTERM / PID 1**：本机 Windows，d2–d5 使用 IPC 等价模拟；POSIX/容器上真实信号与 pid 断言未在本机实测。
- **平台写入**：未 POST `/messages`、未 POST `/solution`、未改变订单状态；回复草稿与处理结果写在工作台任务目录。
