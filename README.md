【单号 19013 · 活动报名站 signupkit Next.js 全栈部署排障题包（六类部署缺陷 + 24 例 verifier）】delivering / 2026-12-28

一道完整的「Next.js 全栈 · 部署排障」题：signupkit 活动报名站在开发机 `npm run dev` 一切正常，
按 `deploy/` 样例以 standalone 产物部署到 TLS 终结反代后面时，六类缺陷连环出现
（构建期查库、standalone 缺静态资源、对外地址写死 localhost、Cookie 缺 HttpOnly/Secure、
无 healthz、无单实例锁且 SIGTERM 直接掐断在途请求）。修复方案、第二正确实现、
三类规避样本与 24 例程序化 verifier 齐全。

## 目录结构

```
TASK.md                        题面：六类症状（不给答案）、环境、24 例判分口径、AC 映射
main 分支                      初始 workspace：完整业务功能 + 六类缺陷（可 npm run dev）
deploy/                        部署样例：nginx.conf（传反代头）、systemd unit、env.example
migrations/001_signupkit.sql   表结构：organizers / events / signups（UNIQUE(event_id,email)）
scripts/seed.mjs               确定性种子（SEED=20261227，mulberry32）：8 主办方 / 40 活动 / 5000 报名
app/                           Next 15 App Router：首页、活动详情页、报名表单、后台、5 个 API route
lib/                           db.ts（pg Pool，application_name=signupkit）、session.ts（HMAC sid）、origin.ts
server.mjs                     standalone 部署入口（初始仅 import + SIGTERM 直接 exit）
verifier/                      判分器：6 个测试文件 24 例 + harness.mts + global-setup.mts + run.sh
solution/deploy.patch          参考解补丁（main → solution-ref，含 postbuild 拷贝静态资源）
alt/fix.patch                  第二正确实现补丁（main → alt-ref，独立路径）
evidence/                      原始输出：六次判分账、版本、种子、规避补丁、克隆复验
evidence/evasion/evade-N.patch 三个规避样本补丁（solution-ref → evade-N）
```

## 分支模型与判分账

| 分支 | 说明 | 实测（24 例） |
|---|---|---|
| `main` | 初始 workspace（六类缺陷在位） | 21 failed / 3 passed（绿：b3、c3、c4） |
| `solution-ref` | 参考解：`force-dynamic` + 按请求头推导对外地址 + postbuild 拷静态资源 + 安全 Cookie + `/api/healthz` + 带锁与排空的 `server.mjs` | **24 passed** |
| `alt-ref` | 第二正确实现：`revalidate = 0` + `connection()`；删 middleware 改页面内 `redirect("/login")`；`next/headers` 取 host；`cookies()` 写会话；独立 `pg.Client` 探活；`wx` 排他锁；启动时自愈拷贝静态资源 | **24 passed** |
| `evade-1` | 去掉 `force-static`/`generateStaticParams`，但模块顶层「预热」查询仍在构建期触库 | 2 failed / 22 passed，恰好红 `{b1, b2}` |
| `evade-2` | postbuild 只拷 `public/` 与 CSS，漏掉 JS chunk | 2 failed / 22 passed，恰好红 `{s1, s3}` |
| `evade-3` | `/api/healthz` 不查库，永远回 200 `db=up` | 1 failed / 23 passed，恰好红 `{h2}` |

六个分支的 `verifier/` 逐字节一致（`git diff main <branch> -- verifier` 为空）。
补丁可 `git apply` 到干净 checkout 复现：`solution/deploy.patch`、`alt/fix.patch`，
规避补丁以 `solution-ref` 为基线。

## 2026-12-30 空库初始化修复（订单消息 #6198）

`verifier/global-setup.mts` 已把哨兵清理移到 `runSeed()` 首次建表之后；`bash verifier/run.sh`
现在可在全新空库（`signupkit` 库不存在或 0 表）一键完成建库、建表、灌种子与 24 例判分。
修复提交与六分支空库复跑记录见 `evidence/fresh-empty-db/SUMMARY.md`：main 21F/3P，
solution-ref / alt-ref 各 24/24，evade-1/2/3 分别恰红 `{b1,b2}`、`{s1,s3}`、`{h2}`。

## 快速跑通（本机，PostgreSQL 须在 127.0.0.1:5433）

全新空库一键入口（库不存在或 0 表均可；无需手动建库、建表或 seed）：

```bash
bash verifier/run.sh
```

以下 0–2 步仅手工起开发服时需要；判分编排会自动完成建库、建表与灌种。

```bash
# 0) 建库（一次性；库名 signupkit，postgres / clawhunt123）
#    可用 node + pg 客户端执行 CREATE DATABASE signupkit

# 1) 灌种子（幂等）
node scripts/seed.mjs

# 2) 跑判分器（自带三连构建 / 起服 / 反代头 / 信号编排，无人值守）
bash verifier/run.sh
```

判分器会用 3151–3159 端口分别起停实例，全部串行（单实例锁约束），
判分账约 1.5–2.5 分钟；`SESSION_SECRET` 由 `verifier/harness.mts` 注入，不污染仓库。

## 验收标准 ↔ 证据

| 工单 AC | 落在哪里 |
|---|---|
| 1 题全：任务说明 / 初始 workspace / 参考解 / verifier | `TASK.md`；`main`；`solution-ref`+`alt-ref`+两个补丁；`verifier/` 24 例 |
| 2 环境能独立启动并稳定复现 | `EVIDENCE.md` §2–§3（全新 clone：`npm ci` → 种子 → 判分账）；`evidence/clone/`；`evidence/fresh-empty-db/`（全新空库一键入口六分支复跑） |
| 3 verifier 独立设计、覆盖功能与回归 | `TASK.md` §5–§6；六组正交断言 b/static/origin/cookie/health/lifecycle；`trajectory.md` |
| 4 不完整实现与规避测试不通过；不同正确实现均通过 | `EVIDENCE.md` 判分账表 + `evidence/runs/` 六份原始输出 |
| 5 来源与授权说明 | `SOURCES.md` |

修订边界与偏差声明见 `TASK.md` §7；交付前自查记录见 `SELF-CHECK.md`。
