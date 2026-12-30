# 自查记录（19013 · 交付前及订单消息处理）

> **阅读指引（2026-12-30 · #6657 后）**：下面 §1–§7 是原交付与 #6198 当轮的历史自查记录（旧版 24 例分组
> build/static/origin/cookie/health/lifecycle）。订单消息 #6496 按中标原文重写了数据规模、运行/部署样例与六组 24 例判分器，
> 其结论在 §8；订单消息 #6657 修复 Linux ARM64 下 d1 进程识别并补环境说明/Linux 实测，结论在 §9；
> 订单消息 #6668 补交 9 份 Linux ARM64 原始日志并更新引用/清单，**当前有效结论在 §10**。
> §1–§8 中旧数字仅作历史留档，不再作为当前判分账（§8 的六组 24 例口径仍有效，判分代码以 §9 为准）。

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

## 10. 订单消息 #6668：补交 Linux ARM64 九份原始日志（2026-12-30，当前状态）

### 10.1 核实结论

- 买家 #6668 指出的证据缺口为真实漏交：根目录 `.gitignore` 第 4 行 `*.log` 命中
  `evidence/linux-arm64/` 下修复前 2 份、修复后 7 份原始日志，`git check-ignore -v` 显示 `.gitignore:4:*.log`，
  `git status --ignored` 显示 `!! evidence/linux-arm64/before_fix/` 与 `!! evidence/linux-arm64/after_fix/verifier_*.log`，
  因此 `git ls-tree -r --name-only` 与 `MANIFEST.sha256` 均未包含它们。
- 9 份原始文件均在工作区且可读（`before_fix/` 2 份、`after_fix/` 7 份）；改名前后逐份 SHA-256 一致。
- 来源核对：只读下载 GitHub Actions run `52762633056`（2 个 job）与 run `52764042070`（7 个 job）的原始 job 日志，
  提取 `Run verifier from empty database` 步骤输出；Actions 下载文本把 ESC 显示为 `^[`，还原为 ESC 后与本地
  9 份日志逐行比对：2 份通过 job 完全一致；7 份失败 job 去除 runner 级末尾空行与
  `##[error]Process completed with exit code 1.` 两行后一致；9/9 全部匹配。
- 脱敏扫描：对 9 份日志全文扫描私钥、GitHub token、AWS/`sk-` 令牌、Bearer、密码/secret/api_key 赋值、
  数据库连接串、URL 内嵌凭据、邮箱、Windows 个人目录等模式，命中均为 0；仅命中 GitHub 公共 runner 通用路径
  `/home/runner` 与回环地址 `127.0.0.1`，不属于个人信息或凭证；原文保留，未做删改。
- 买家已核对的其他项（7 个分支提交、`main@208f70d` 的 103 项清单、Linux 真实可执行文件、监听 PID 与入口 PID 校验、
  7 份 d1-process 记录）本轮未改动、未推翻。

### 10.2 本次实际改动

| 文件/范围 | 改动 |
| --- | --- |
| `evidence/linux-arm64/before_fix/*.txt`、`after_fix/*.txt` | 9 份原始日志由 `.log` 改名为 `.txt` 补入跟踪，内容逐字节不变 |
| `evidence/linux-arm64/SUMMARY.md`、`run-metadata.txt` | 9 份日志引用由 `.log` 更新为 `.txt`；SUMMARY 新增 §5 补交/来源/脱敏/改名对照 |
| `EVIDENCE.md`、`BID-ALIGNMENT.md` | 9 份日志引用更新为 `.txt`；新增 #6668 核实、改动与验证记录 |
| `evidence/linux-arm64/LOGS-VERIFICATION.md`（新增） | run/job ID、分支/提交、与 Actions 原始日志比对结果、脱敏扫描、SHA-256 与跟踪核对 |
| `.gitignore` | 增加 `!evidence/linux-arm64/**/*.log` 例外，防止本目录原始日志再次被忽略 |
| `MANIFEST.sha256` | 按最终跟踪文件重算，纳入 9 份日志与 `LOGS-VERIFICATION.md` |
| `README.md` | 同步 #6668 补交说明 |

未改：业务实现、verifier 断言/数量/分组、依赖版本、数据模型/种子、题目范围、来源授权与判分口径；
未重新运行 verifier（原始文件存在且与 Actions 记录一致），未用摘要或重跑结果替代原始日志；
未修改其他 6 个代码分支（`evidence/linux-arm64/` 仅在 `main`）。

### 10.3 清单、可读性与远端复核

- 当前 `main` 跟踪文件 114 项；`MANIFEST.sha256` 113 项（不含自身），9 份日志与 `LOGS-VERIFICATION.md` 均已纳入。
- 提交前：`git check-ignore` 对 9 份 `.txt` 无输出；`git ls-files` 列出全部 9 份；
  `sha256sum -c MANIFEST.sha256` 113/113 OK；逐份 SHA-256 与 `LOGS-VERIFICATION.md` 一致。
- 推送后：从远端新 commit 匿名全新克隆，`git ls-tree -r --name-only` 列出 9 份日志，
  逐份 `git cat-file`/文件读取成功且 SHA-256 与清单一致，`sha256sum -c MANIFEST.sha256` 全部 OK；
  远端 `main` 头与新 commit 一致（详见工作台本次任务 `selfcheck.md` §六）。
- 未 force push；原交付与 #6496/#6657 的所有历史提交、证据与审查记录保留。

### 10.4 仍未完成 / 未声称事项

- AC3 独立工程师复核仍待外部真实独立工程师完成；本轮未伪造、未代签、未声称真人复核。
- 本次只处理 #6668 的日志漏交，不改判分口径、不重复提交自查；未 POST `/solution` 或 `/messages`、未改变订单状态。

## 9. 订单消息 #6657：Linux ARM64 d1 进程识别修复（2026-12-30，当前状态）

### 9.1 核实结论

- 买家 #6657 反馈为真实缺陷，已复现：Linux ARM64、Node 22.24.0、PostgreSQL 17.6、ps/lsof/ss 齐备，从空库执行原版
  `bash verifier/run.sh`，`solution-ref@8e38b95` 与 `alt-ref@2dca0bb` 均 **23/24，仅 d1 失败**，
  报错 `监听进程 4038/4486 的映像名=next-server (v1，应为 node`。
- 根因：旧 `verifier/harness.mts` 的 `getProcessImage` 用 `ps -o comm=` 取进程标题；Next.js 启动后把进程标题设为
  `next-server (v1...)`，Linux `/proc/<pid>/comm` 被截断为 `next-server (v1`；真实可执行文件 `/proc/<pid>/exe` 仍是 node。
- 买家其余已复验项（7 分支提交一致、main 92 项清单、solution-ref 迁移/种子 3/40/800/5000、8212 反代交替 8210/8211、
  真实 PID 1 收到 SIGTERM 后约 225ms 健康检查 503、在途报名 200 且仅确认一条、另一实例仍 200、未直接构建 Dockerfile）
  本轮未推翻；AC3 独立工程师复核按买家说明另行核实，已有材料未重复提交。
- 平台现场（只读）：`GET /api/v1/problems/19013` 仍为 `submitted`、`rework_count=0`、`latest_delivery_status=submitted`；
  本轮未 POST `/solution`、未 POST `/messages`、未改变订单状态。

### 9.2 本轮实际改动

| 文件 | 改动 |
| --- | --- |
| `verifier/harness.mts` | Linux 的 `getProcessImage` 改用 `/proc/<pid>/exe`（不可读回退 `ps -p <pid> -o exe=`，再兜底 `ps -o comm=`）；新增 `getProcessTitle` 仅产出进程标题证据；Windows `tasklist` / 其他 POSIX 行为保留 |
| `verifier/drain.test.ts` | d1 断言监听 PID 真实可执行文件 basename 严格为 `node`；写出 `d1-process.txt`；POSIX 继续断言监听 PID == 入口 PID，并新增 realpath 后与 `process.execPath` 同一文件断言；Windows 断言不变 |
| `TASK.md` | §4 补进程、端口检查工具环境说明（Linux `/proc` + procps `ps` + `lsof` 或 iproute2 `ss`；Windows `tasklist`/`netstat`；判分只认真实可执行文件） |
| `README.md`、`EVIDENCE.md`、`SELF-CHECK.md`、`BID-ALIGNMENT.md` | 同步 #6657 修复说明、Linux ARM64 实测表、d1 进程证据与环境说明 |
| `evidence/linux-arm64/` | 新增 `SUMMARY.md`、`environment.txt`、`run-metadata.txt`、`workflow.yml`、`before_fix/` 2 份原始日志、`after_fix/` 7 份原始日志 + 7 份 d1 进程证据 |
| `MANIFEST.sha256` | 按最终跟踪文件重算（LF 归一化，不含自身），`sha256sum -c` 全部 OK |
| 其余分支 | `solution-ref`/`alt-ref`/`evade-1`/`evade-2`/`evade-3`/`evade-shell` 各自 cherry-pick 同一 verifier 修复与 TASK 环境说明提交；不带 main 的文档、证据、MANIFEST |

未改：业务实现、24 例数量与分组（4/4/4/3/4/5）、判分口径、依赖版本、数据模型/种子、题目范围、来源授权、已有证据与审查历史。

### 9.3 实测结果（原始输出在 `evidence/linux-arm64/`）

环境：GitHub Actions `ubuntu-24.04-arm`（Linux 7.0.0-1020-azure aarch64），Node v22.24.0、npm 10.9.9，
PostgreSQL 17.6（`postgres:17.6` 容器，127.0.0.1:5433，空库 `signupkit`），`ps` procps-ng 4.0.4、`lsof` 4.95.0、`ss` iproute2-6.1.0。

修复前复现（run `52762633056`）：

| 分支/提交 | 结果 | 失败项 |
| --- | --- | --- |
| `solution-ref@8e38b95` | 1 failed / 23 passed (24)，138.68s | d1：`映像名=next-server (v1，应为 node` |
| `alt-ref@2dca0bb` | 1 failed / 23 passed (24)，128.13s | d1：`映像名=next-server (v1，应为 node` |

修复后（run `52764042070`）：

| 分支/提交 | 结果 | 失败项 |
| --- | --- | --- |
| `main@6c9ecb0` | 21 failed / 3 passed (24)，42.74s | 绿 b3、s4、d1；其余 21 红（基线预期） |
| `solution-ref@78fde94` | **24 passed (24)**，139.59s | 无 |
| `alt-ref@d816cc9` | **24 passed (24)**，97.82s | 无 |
| `evade-1@545b354` | 1 failed / 23 passed (24)，101.27s | b1 |
| `evade-2@e40cf27` | 1 failed / 23 passed (24)，100.65s | s1 |
| `evade-3@7df0479` | 3 failed / 21 passed (24)，99.83s | h2、h4、d2 |
| `evade-shell@33ef23e` | 1 failed / 23 passed (24)，97.80s | d1（监听 pid=4240 != 入口 pid=4238） |

d1 进程证据（例：`solution-ref` 的 `d1-process.txt`）：`platform=linux arm64`、`node=v22.24.0`、
`entry_pid=4140`、`listener_pid=4140`、`executable=/opt/hostedtoolcache/node/22.24.0/arm64/bin/node`、
`process_title=next-server (v1`、`exec_path=/opt/hostedtoolcache/node/22.24.0/arm64/bin/node`。
`alt-ref` 为 3696/3696；`main` 3622/3622；`evade-1` 3885/3885；`evade-2` 3772/3772；`evade-3` 3731/3731；
`evade-shell` 4238/4240。七分支完整文件在 `evidence/linux-arm64/after_fix/d1-process_*.txt`。

本地 Windows 回归（Node v22.23.4、npm 10.9.9、Git Bash、PostgreSQL 17.6@5433、仓库本地 node_modules）：
修复后 `solution-ref@78fde94` 运行 `bash verifier/run.sh` → exit 0、`24 passed (24)`、157.36s（任务目录
`p19013-message-6657/evidence/local/` 保存原始输出）。

### 9.4 提交与推送记录

| 分支 | verifier 修复提交 | TASK 环境说明提交（最终 HEAD，除非另有文档提交） |
| --- | --- | --- |
| `main` | `58f2e77` | `6c9ecb0`（随后另有本轮文档/证据/MANIFEST 提交，最终 HEAD 以 `git ls-remote` 与回复为准） |
| `solution-ref` | `0d98852` | `78fde9450d069eebb8f0b6d98249151a1940bde2` |
| `alt-ref` | `29a360f` | `d816cc9b8dd44135557f7eea6afbf2d510af817f` |
| `evade-1` | `f064daa` | `545b35493943be493ee66d9dc46970b138ebd565` |
| `evade-2` | `6f03b67` | `e40cf27d27b8a09794937e9f456672358abfbe3a` |
| `evade-3` | `14854ad` | `7df04796933272f84e69fc916bd05e584a3835a6` |
| `evade-shell` | `1d7255e` | `33ef23ed033c95b033e7e488462dd490b6fddf60` |

- 七个交付分支均普通 push（非 force）；`git ls-remote` 回读与本地一致。
- 七分支 `verifier/` 逐字节一致（`git diff main <branch> -- verifier` 为空）；`TASK.md` 一致。
- CI 工作流仅存在于临时分支 `ci/linux-arm64`（用于触发公共 ARM64 runner），其内容副本在 `evidence/linux-arm64/workflow.yml`；
  临时分支不属于交付分支，验证完成后删除；GitHub Actions run 记录与仓库内原始日志保留。

### 9.5 仍未完成 / 未声称事项

- **AC3 独立工程师复核记录**：仍需真实独立工程师完成；本轮按买家 #6657 说明未重复提交既有材料，未伪造或代签。
- **Docker 构建**：买家已说明未直接构建所附 Dockerfile；本轮未实际执行 Docker 构建/运行。
- **本机 Windows 信号路径**：本机 Windows 仍用 IPC 等价模拟 SIGTERM；真实 POSIX SIGTERM/PID 1 以 Linux ARM64 CI 结果为准。
- **平台写入**：未 POST `/messages`、未 POST `/solution`、未改变订单状态；回复草稿与处理结果写在工作台任务目录。
