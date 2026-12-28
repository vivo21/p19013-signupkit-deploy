# 自查记录（19013 · 交付前）

> 依据《交付纪律》：完成 ≠ 可提交。本文件是自查报告，交付动作（建仓/push/POST solution）须待
> 换模型交叉验证与主人明确放行（R1）。以下所有数字均来自本次实测原始输出。

## 1. 交付物逐项证据（对照工单 5 条 AC）

| AC | 交付物 | 证据 | 状态 |
| --- | --- | --- | --- |
| 1 题全 | `TASK.md`（症状/环境/24 例/AC 映射/偏差）、`main` 初始工程、`deploy/` 样例、`solution-ref`、`alt-ref`、`verifier/` | 文件在位；`git ls-files` 63 项（含本文档与证据）；补丁 5 份 | ✅ 自查通过 |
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
- sid 由 harness 自己的 HMAC 函数构造（`signOrganizer`），与实现零共享代码；格式契约定在 TASK §7。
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
- 当前状态：已完成自查，**待交叉验证与主人放行**；尚未建远程仓库、未 push、未 POST solution、未提交知识包。
- 放行后交付链：建 `vivo21/p19013-signupkit-deploy` → 专属 deploy key → 推六分支（main/solution-ref/alt-ref/evade-1/2/3）
  → 校验远程与本地分支头一致 → `deliver3.py` 打包 payload → `POST /api/solutions` → 按 R10 自动交知识包。
