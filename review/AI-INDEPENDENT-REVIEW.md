# 独立复核记录（AI 独立审核员 · 非真人工程师）

> **角色声明：AI 独立审核员（AI 模型）。非真人工程师，不满足 AC3 的真人工程师复核要求。**
> 本记录不是真人工程师签字，不能替代 AC3 要求的独立工程师复核；仅可作为真人工程师复核的输入材料。
> 本次为只读静态与既有证据复核：未修改文件、未启动服务器、未复跑测试套件（复核时 shell 内无 node/npm/psql，Docker 守护不可用）。
> 复核时间：2026-12-30 20:42–20:46（Asia/Shanghai）。环境：Windows；git 2.56.0.windows.4；Docker CLI 29.10.2（守护未运行）。
> 引用运行环境台账 `evidence/versions.txt`：Node v22.23.4、npm 10.9.9、git 2.55.0.windows.3、PostgreSQL 17.6 @127.0.0.1:5433、Git Bash。

## 复核对象提交（`git rev-parse --verify <branch>^{commit}`）

| 分支 | HEAD |
| --- | --- |
| main | `6c10f3f6a33dc854d3bff98daf83794ac0d9c0dd` |
| solution-ref | `c7723ded964aa2848a05cc5d097ca16d087ac27e` |
| alt-ref | `2f3da78713a165f33239035a396d6050481d8129` |
| evade-1 | `85218206c799c872fad16060bf1faacc9e6d56ed` |
| evade-2 | `ff15b911bc1755b2cfa5809d8a5c373fe8306b4e` |
| evade-3 | `7af573e68826903b2199c639eff91c7dc5979eb3` |
| evade-shell | `088caa743b93da57184e90844bb7b228d5413ec8` |

注：复核期间 main 从 `2dc636a` 推进到 `6c10f3f`（新增文档与证据提交），以文首最终 SHA 为准；复核结束时工作树干净。

## 覆盖范围

- 竞标原文与买家消息：`bid-original.json`（AC3/AC4/AC5 与 §五基线承诺）、`message.json`（#6496）。
- 判分器全文：6 个测试文件 + `verifier/harness.mts`、`global-setup.mts`、`signal-host.mjs`、`run.sh`、`vitest.config.ts`。
- 实现与样例：`scripts/seed.mjs`、`scripts/migrate.js`、`scripts/proxy.mjs`、`deploy/Dockerfile`、`deploy/start.sh`、`deploy/nginx.conf`，
  以及 main / solution-ref / alt-ref 的 `server.mjs`、`app/api/healthz/route.ts`、`scripts/postbuild.mjs`。
- 实跑证据：`evidence/bid-reconcile/`（run_main、run_solution-ref、run_alt-ref、run_evade-1/2/3/shell、seed-20261227、
  seed-counts-sql、migrate、dual-instance-*）与 `evidence/evasion/*.patch`。
- 文档：`BID-ALIGNMENT.md`、`EVIDENCE.md`、`README.md`、`SELF-CHECK.md`、`TASK.md`、`SOURCES.md`、`review/AC3-REVIEW-PACKET.md`。
- 跨分支：`git diff main <branch> -- verifier` 对六个代码分支均为空；7 分支 verifier 文件 blob 一致。

## 发现（按严重度）

### 阻塞缺陷：未发现

六组 24 例已逐项实现，计数与竞标 4/4/4/3/4/5 完全一致；两套正确实现（solution-ref、alt-ref）实跑 24/24，四组反例被预期用例拦截，
未发现会使判分结论翻转的假绿/假红设计。

| 竞标组 | 文件 | 用例数 | 核对结果 |
| --- | --- | --- | --- |
| 运行配置 | `verifier/runtime.test.ts` | 4（r1–r4） | 换两个 PUBLIC_ORIGIN 重启校验分享链接/canonical/无 localhost；r2 首屏无 localhost；r3 未设变量回退 Host；r4 扫产物 `localhost:3113`。齐全 |
| 静态资产 | `verifier/static.test.ts` | 4（s1–s4） | 首屏 JS 逐个 200+immutable、CSS 200 >1KB、`/logo.svg` 200+SVG、缺失资源 404 非 HTML。齐全 |
| 反代与 Cookie | `verifier/proxy.test.ts` | 4（p1–p4） | https 头下 Secure/SameSite=Lax/HttpOnly；登录跳转 303 且无循环；外域 Host 的 canonical/分享链接；直连 Cookie 不带 Secure 且后台可达。齐全 |
| 构建解耦 | `verifier/build.test.ts` | 3（b1–b3） | 无 DATABASE_URL 与停库诱饵端口两次构建 rc=0 且连接数 0；种子计数 3/40/800/5000；构建后哨兵标题/场次 20 运行期渲染；未知活动 404。齐全 |
| 健康检查 | `verifier/health.test.ts` | 4（h1–h4） | 正常 200+db=up+PG17；库断 503+db=down+dependency=database；no-store；可开关 5499 网关先 503 后就绪 200。齐全 |
| 停机排空 | `verifier/drain.test.ts` | 5（d1–d5） | 合计 24；见下 |

AC3 特别点名的五项均已实现并有证据：

- **d1 一号进程 node**：从 `deploy/start.sh` 启动，等待就绪，查监听 PID 的进程映像必须 node；Windows 另断言脚本含
  `^\s*exec\s+node\s+server\.mjs\s*$`；POSIX 断言 listenerPid == child.pid（`verifier/drain.test.ts` L96–L163）。
- **d2 SIGTERM 后就绪 503**：SIGTERM 后 1.5s 内轮询 `/api/healthz` 须得 503，随后 10s 内退出码 0（L165–L192）。
- **d3 2 秒摘流**：SIGTERM 后等 2.3s，断言请求不可达且端口关闭（L194–L213）。
- **d4 在途约 400ms 报名**：真实半截 POST，先写一半 body，600ms 后 SIGTERM，再 400ms 补完；断言 HTTP 200、
  响应体 `status=confirmed`、独立 pg 连接查 signups 该邮箱恰 1 条且状态 confirmed、退出码 0（L215–L281）。
- **d5 10 秒退出码 0**：断言 pid 文件存在、SIGTERM 后 10s 内退出码 0、pid 文件清理（L283–L295）。
- 参考解 `solution-ref:server.mjs` 确为：SIGTERM 置 draining → 默认 2s 保持监听 → `server.close` 摘流 → 等在途结束 → 退出 0，
  硬上限 9s；alt-ref 为独立路径同语义。与断言吻合。

**期望值自证性 / 区分度**：种子计数由判分侧独立 pg `count(*)` 读回；哨兵活动/20 场次在构建后 INSERT 再查 HTML；
canonical/分享链接取测试注入的 PUBLIC_ORIGIN 与请求头；Cookie 属性取测试发送的 X-Forwarded-Proto；
d4 用现场唯一邮箱独立回读落库。均非实现自证。反例证据（已有原始输出，本次未复跑）：
evade-1（构建期顶层查询）1F/23P 仅红 b1；evade-2（漏拷 JS chunk）1F/23P 仅红 s1；
evade-3（healthz 恒 200）3F/21P 红 h2/h4/d2；evade-shell（start.sh 无 exec）1F/23P 仅红 d1。与 `BID-ALIGNMENT.md` §5、`EVIDENCE.md` §1 一致。
main 证据 21F/3P，绿 b3、s4、d1，与文档及买家 #6496 的 3/24 一致。

**数据/入口/样例核对**：

- SEED=20261227 → 3/40/800/5000：`scripts/seed.mjs` 确为 3 主办方、40 活动、每活动 20 场次、TARGET=5000；
  `seed-20261227.txt` 与 `seed-counts-sql.txt` 数值一致。
- `scripts/migrate.js` 为独立迁移入口：只建库/执行 DDL，不灌数据；实跑输出表与 sessions 列清单。
- `scripts/proxy.mjs` 转发 X-Forwarded-Proto/Host、轮询 8210/8211、失败切换；与 nginx 样例的协议/Host 规则一致
  （proxy 额外写 X-Real-IP/X-Forwarded-For，不影响判定）。`dual-instance-check.txt` 显示 8210/8211 各自 healthz 200、
  经 8212 轮询交替、canonical https、Cookie Secure/HttpOnly/SameSite=lax、报名 200；`dual-instance-db.txt` 落库计数 1。
- `deploy/Dockerfile` + `deploy/start.sh` 实存：Dockerfile `ENTRYPOINT ["/bin/bash","/app/deploy/start.sh"]`，
  start.sh `exec node server.mjs`；未实跑 Docker（文档如实声明）。

**反例预期失败项**：`BID-ALIGNMENT.md` 与 `EVIDENCE.md` 的预期集合（evade-1 {b1}、evade-2 {s1}、evade-3 {h2,h4,d2}、evade-shell {d1}）
与证据文件名/失败行完全对得上。买家 #6496 的「22/22/23 项通过」是旧版判分器数字，`EVIDENCE.md` §6 已明确标注旧数字不再引用，
现证据为 23/23/21/23 passed，属版本沿革而非矛盾。

### 低严重度：文档/自述与实际不符（不影响判分正确性，已在收尾时修正）

1. **p/h 组「用 signOrganizer 构造/校验 sid」失实**：文档曾称 p 组/h 组用 harness 的 `signOrganizer` 直接构造会话 Cookie。
   实际 `git grep -n signOrganizer main -- verifier` 只命中 `harness.mts` 的定义，无测试 import/调用；p 组是通过真实
   `/api/auth/login` 登录并从 Set-Cookie 取 sid，h 组不用 sid。判分仍能校验 Cookie 属性（p2 还走完整登录→后台 200 链路），
   文档已改为「通过登录接口获取并校验」。harness 中 `signOrganizer` 仅为保留工具。
2. **「各 run 原始输出含版本行」失实**：7 个 `run_*.txt` 均只有命令回显与 vitest 输出，无 Node/npm/PG 版本行
   （仅 evade-3 的响应体里出现 "PostgreSQL 17.6" 字样）。版本台账在单独的 `evidence/versions.txt`；文档已改述。
3. **`review/AI-INDEPENDENT-REVIEW.md` 被多处引用但落盘前不在树中**：现已按本文件名落盘，引用缺口消除。
4. **原竞标 §五.1 的基线口径未与实跑对账**：竞标写「基线：期望配置 2/4、静态 1/4、反代 1/4、构建 1/3、健康 2/4、停机 1/5 失败」，
   而当前 main 实跑为 r 4/4 失败、s 3/4 失败、p 4/4 失败、b 2/3 失败、h 4/4 失败、d 4/5 失败，共 21F/3P；
   无论把这组数字理解为各组失败数还是通过数，都与 3/24 不符。文档已补一行：以新版实跑与买家 #6496 复测（3/24）为准，
   旧基线预期属于旧版 24 例设计，不再作为当前判分账。

### 低严重度：测试覆盖/稳健性建议（非缺陷）

5. **d1 在 Windows 上只是弱等价**：只校验监听进程映像为 node + start.sh 文本含 `exec node server.mjs`，不能真正证明 PID 1 是 node；
   理论上一条不执行的 exec 行也可能满足正则。d1 只测 `deploy/start.sh`，不解析 Dockerfile ENTRYPOINT，也不验证容器内 PID 1。
   POSIX 的 listenerPid==child.pid 断言未在本机实测。文档已声明 Windows IPC 与 Docker 限制，并补充「Windows 下 d1 为文本+映像等价断言」。
6. **「停库」为模拟、r4 扫描面较窄**：b1 用 DATABASE_URL 指向停库端口 5499 + 连接观察哨，而不是真正停止 PostgreSQL；
   仅统计对 5499 的连接。若构建代码忽略 DATABASE_URL、硬连默认 5433，则 b1 可能漏判（但这类实现本身违反配置契约，实际概率低）。
   r4 只搜字面串 `localhost:3113`，不搜其他写死域名；不过 r1/r3 的运行时行为断言已覆盖主要风险。文档已如实记录。
7. **时间余量偏紧**：d2 1.5s、d3 2.3s（参考解 2s grace）、d5 10s、h4 20s。现有证据均通过，但共享/慢机上有抖动风险；
   可考虑适当加大余量或把 grace 通过环境变量显式固定（现有 `DRAIN_GRACE_MS` 已可调）。
8. **少量弱断言**：s1 不校验 JS 的 content-type，s2 只按 body 长度 >1KB 不校验 CSS content-type；
   由 s4 的 404/非 HTML 断言间接兜底，影响有限。

## 结论

- **AC3 六组 24 例与题干可验证性：满足。** 6 个测试文件精确实现 4/4/4/3/4/5=24 例；AC3 点名的 PID1=node、
  SIGTERM 后 readiness 503、2 秒摘流、在途约 400ms 报名 200 且落库、10 秒退出码 0 均有对应断言；
  两套独立正确实现实跑 24/24，四组反例按预期精准失败。未发现阻塞判分有效性的缺陷。
- **本记录可作为 AC3 真人复核的输入材料（配合 `review/AC3-REVIEW-PACKET.md`），但不能替代 AC3 真人工程师复核。**
  角色为 AI，非真人工程师；文档如实把 AC3 人工复核列为「待外部真人完成」，未冒充。
- 已知限制（Windows IPC 模拟 SIGTERM、Docker 守护不可用/容器未实跑、POSIX 真信号/PID1 未本机实测、AC3 真人复核待完成）
  在 `BID-ALIGNMENT.md` §6、`EVIDENCE.md` §7、`TASK.md` §5/§7、`SELF-CHECK.md` §8.5、`review/AC3-REVIEW-PACKET.md` 中均已如实声明；
  本次独立复核确认这些声明属实。

## 未覆盖 / 限制

- 本次为只读静态+既有证据复核：**未运行任何测试、未起任何服务器、未复跑 7 分支**；复核时 shell 无 node/npm/psql，
  Docker 守护不可用，无法本地复验。所有实跑数字引自 `evidence/bid-reconcile/` 原始输出与 `evidence/versions.txt`，未自行重算。
- 未在 POSIX/容器环境验证真实 SIGTERM 与 PID 1；仅审阅代码路径。
- 未逐字审计 `trajectory.md` 全部历史叙述与 `SOURCES.md` 中许可证回读（已读 SOURCES，但未对 node_modules 各包 license 字段再核）；
  未验证性能/交互类指标（判分器本身也不含）。

## 实际核对的关键命令与文件（简短）

- 命令：`git status --short`；`git branch -a`；`git rev-parse --verify <branch>^{commit}`；`git log --oneline`；
  `git diff main <branch> -- verifier`；`git ls-tree -r <branch> -- verifier`；`git grep -n "signOrganizer" main -- verifier`；
  `git show solution-ref:server.mjs`、`git show solution-ref:app/api/healthz/route.ts`、`git show solution-ref:scripts/postbuild.mjs`、
  `git show alt-ref:server.mjs`；`git show main:evidence/...`；`docker version`（守护不可用）；`node -v`/`npm -v`/`psql --version`（复核 shell 不在 PATH）。
- 关键文件：竞标原文与 #6496 消息；verifier 6 个测试文件 + harness/global-setup/signal-host/run.sh/vitest.config.ts；
  `scripts/seed.mjs`、`migrate.js`、`proxy.mjs`；`deploy/Dockerfile`、`start.sh`、`nginx.conf`；
  main/solution-ref/alt-ref 的 `server.mjs`、`healthz` 路由、`postbuild`；`evidence/bid-reconcile/` 全部 run 与 seed/migrate/dual-instance；
  `evidence/evasion/*.patch`；`BID-ALIGNMENT.md`、`EVIDENCE.md`、`README.md`、`SELF-CHECK.md`、`TASK.md`、`SOURCES.md`、
  `review/AC3-REVIEW-PACKET.md`。
