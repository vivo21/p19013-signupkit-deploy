# AC3 独立工程师复核包（19013 判分器设计）

> 状态：**待外部真实独立工程师完成**。本文件只提供复核包、覆盖范围与记录模板，不是已完成的复核记录。
> 本会话是无人值守 AI 会话，不能冒充真人工程师、不能代签，也不把 AI 自审当作 AC3 的独立工程师复核。
> 相关 AI 独立审查见同目录 `AI-INDEPENDENT-REVIEW.md`（明确标注非真人，仅作参考）。

## 1. 背景与要求（买家 #6496 第 4 条 + 竞标 AC3）

竞标 AC3 原文要求 verifier 24 例覆盖六组：运行时配置 4、静态资产 4、反代与 Cookie 4、构建解耦 3、健康检查 4、停机排空 5。
买家 #6496 第 4 条要求：补 AC3 独立工程师对判分器设计的复核记录，可脱敏，注明角色、提交、覆盖范围、发现和结论。
平台工单 AC3 原文：verifier 由工程师独立设计复核，覆盖功能与回归，含正确性检查，适用时含性能/交互。

## 2. 复核对象与提交

- 公开仓库：`vivo21/p19013-signupkit-deploy`
- 复核分支与提交（复核时请填写并核对远端 SHA）：
  - `main`：`________________________________`（本轮 #6496 提交；文档 + 初始 workspace + verifier + 证据）
  - `solution-ref`：`________________________________`
  - `alt-ref`：`________________________________`
  - `evade-1` / `evade-2` / `evade-3`：`________________________________` / `________________________________` / `________________________________`
  - `evade-shell`：`________________________________`
- 判分器文件：`verifier/runtime.test.ts`、`static.test.ts`、`proxy.test.ts`、`build.test.ts`、`health.test.ts`、
  `drain.test.ts`、`harness.mts`、`global-setup.mts`、`signal-host.mjs`、`run.sh`、`vitest.config.ts`
- 相关文档：`TASK.md`、`BID-ALIGNMENT.md`、`EVIDENCE.md`、`trajectory.md`、`SOURCES.md`、`deploy/README.md`
- 相关补丁与证据：`solution/deploy.patch`、`alt/fix.patch`、`evidence/evasion/*.patch`、`evidence/bid-reconcile/*`

## 3. 建议复核步骤

1. 匿名核对仓库与提交可访问（`git ls-remote`、`git clone`、`git fetch`），确认复核的 commit 就是远端头。
2. 读取竞标原文（`bid-original.json` 或平台 `GET /api/problems/19013/bids` 中 `id=178029`）与 `TASK.md`，
   自己列出 4/4/4/3/4/5 六组 24 例的应有语义，再看 verifier 是否逐项对应（不要只看提交方结论）。
3. 在隔离环境（Node 22、PostgreSQL 17.6，建议空库）运行 `bash verifier/run.sh`，记录版本行、耗时、退出码与
   `Test Files / Tests` 原始输出；至少复跑 `solution-ref`、`alt-ref` 与一个反例分支。
4. 逐组检查断言的正确性、独立性与有效性：期望值是否由被测实现自证、是否能区分正确/错误实现、
   是否覆盖竞标点名的边界（换域名重启、首屏无 localhost、未设变量回退 Host、产物无写死域名、
   static immutable/404 非 HTML、反代 Cookie 三属性、跳转 https 无循环、外域 Host、直连仍可用、
   停库/无库构建且不触库、运行期渲染活动标题与场次、未知活动 404、库正常 200、库断 503 含依赖名、
   不缓存、启动前 503 后就绪 200、PID 1 为 node、SIGTERM 后 503、2 秒摘流、在途约 400ms 报名 200 且落库、
   10 秒内退出码 0）。
5. 检查判分器自身可靠性：构建编排、端口/进程清理、单实例锁下的串行起停、Windows 与 POSIX 信号路径差异、
   Docker 守护不可用时的边界、超时与重试是否会造成假绿/假红。
6. 检查反例是否被精确拦住（`evade-1` b1、`evade-2` s1、`evade-3` h2/h4/d2、`evade-shell` d1）与双解是否都 24/24；
   检查 `EVIDENCE.md`、`BID-ALIGNMENT.md`、`SELF-CHECK.md` 的自述是否与实跑一致（测试数量、耗时、版本、commit SHA）。
7. 检查未验证项是否如实声明（Docker 容器未实跑、Windows 上 d2–d5 为 IPC 等价模拟、POSIX 真信号未本机实测）。
8. 填写下方记录；如发现问题，按严重度列出最小复现（输入/命令 → 实际 → 期望）与结论。

## 4. 复核记录模板（请独立工程师填写或由提交方按工程师原始意见誊录）

| 字段 | 内容 |
| --- | --- |
| 角色 | 独立工程师（可脱敏，如 `独立工程师 A` / `外部评审 E-1`） |
| 独立性声明 | 未参与本判分器设计与实现；仅依据竞标原文、TASK 与仓库现场独立复核；是否收受提交方影响：否 |
| 复核日期 | `____-__-__` |
| 提交（commit SHA） | `main` `________`；`solution-ref` `________`；`alt-ref` `________`；反例分支 `________` |
| 覆盖范围 | `verifier/` 六组 24 例、`harness.mts`/`global-setup.mts`/`signal-host.mjs`/`run.sh`/`vitest.config.ts`；6+1 分支复跑；`solution/deploy.patch`、`alt/fix.patch`、`evidence/evasion/*.patch`；`EVIDENCE.md`/`BID-ALIGNMENT.md`/`TASK.md` 自述一致性 |
| 环境 | Node `________`；npm `________`；PostgreSQL `________`；OS `________`；是否 Docker/容器 `________` |
| 实跑命令 | `________`（请附原始输出或摘要：`Test Files`/`Tests`/exit code/耗时） |
| 发现（按严重度） | 1. `________`（严重度/最小复现/证据） 2. `________` ...（无则写“未发现阻塞缺陷”，并列出建议） |
| 结论 | `通过 / 有条件通过 / 不通过`；是否满足 AC3 与竞标 AC3 六组 24 例要求：`是 / 否` |
| 未覆盖/限制 | `________`（例如未实跑 Docker、Windows 信号等价模拟等） |
| 签名/标识 | `________`（可脱敏；如具名需本人授权；不得由 AI 代签） |

## 5. 记录存放

复核完成后，把脱敏后的原始记录（含角色、提交、覆盖范围、发现、结论与日期）落到本目录
`AC3-ENGINEER-REVIEW-RECORD.md`（文件名可按买家要求调整），并在 `EVIDENCE.md`、`SELF-CHECK.md` 与订单消息回复中引用。
本文件与 AI 审查记录不得被表述为已完成的真人工程师复核。
