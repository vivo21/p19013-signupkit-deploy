# 全新空库一键运行记录（订单消息 #6198 修复，2026-12-30）

## 1. 买家指出的缺陷与复现

- 消息 #6198（bobo，买家）：交付说明与 `verifier/run.sh` 声明可自动初始化空库，但 `global-setup.mts` 第 24–25 行在首次 seed 前清理 `signups`、`events`，空库直接运行会因表不存在中止；要求把清理移到首次建表后或先检查表是否存在，并附全新空库按一键入口运行记录。
- 修复前复现：删除本单专用测试库 `signupkit`（`DROP DATABASE IF EXISTS signupkit WITH (FORCE)`，随后 `pg_database` 计数为 0），直接运行 `bash verifier/run.sh`。
- 原始输出：`prefix_old_main_fresh_empty_db.txt`——`Test Files no tests`、`Tests no tests`、`Unhandled Error`、`error: relation "signups" does not exist`、exit 1。

## 2. 修复

`verifier/global-setup.mts`：删除原先位于 `ensureDatabase()` 之后、`runSeed()` 之前的两条哨兵清理 `DELETE`；移到 `runSeed()` 成功返回之后（此时 `scripts/seed.mjs` 已执行 `IF NOT EXISTS` 建表并完成灌种）。`verifier/run.sh` 入口与 24 例断言均未改。

六分支同一修复提交（提交后推送公开仓库）：

| 分支 | 修复提交 |
| --- | --- |
| `main` | `936756fed0e78778cbc8999b4088a5ede6d5675a` |
| `solution-ref` | `2932eb0c24bf4b781621234d912580fc6d93351d` |
| `alt-ref` | `02d3c5f77f9f9222daffbf262d91cc4c7ada891d` |
| `evade-1` | `6cc79a577b0e38b21e5bd7ba9ec7b18c0f195ab4` |
| `evade-2` | `abb46000f37627002b0f7ebe5c5c3573b93ee7ff` |
| `evade-3` | `e1c5c80f6b78a30646163494cd01662b2e582b2c` |

## 3. 复跑环境与前置条件

- Node.js `v22.23.4`、npm `10.9.9`、Git Bash；PostgreSQL `17.6`（本机回环 `127.0.0.1:5433`）。
- 使用仓库自带 `node_modules`（未改动依赖锁文件）。本机 Docker 守护未启动，因此用本机 Node 22.23.4 直接执行，未使用容器。
- 每一分支复跑前都先删除 `signupkit` 数据库并确认 `signupkit_db_exists: 0`；不手动建库、不手动建表、不手动执行 seed，只执行一键入口 `bash verifier/run.sh`。
- 判分编排自动完成：创建 `signupkit` 库 → `scripts/seed.mjs` 建表并灌入固定种子 → 清理旧哨兵 → 三次构建 → 构建后插入哨兵 → 24 例判分。

## 4. 复跑结果（原始输出见同目录 `fresh_empty_db_*.txt`）

| 分支 | 修复提交 | 全新空库下结果 | exit | Duration | 原始输出 |
| --- | --- | --- | --- | --- | --- |
| `main` | `936756f` | **21 failed / 3 passed (24)**（基线，绿 b3、c3、c4） | 1 | 103.33s | `fresh_empty_db_main.txt` |
| `solution-ref` | `2932eb0` | **24 passed (24)** | 0 | 125.66s | `fresh_empty_db_solution-ref.txt` |
| `alt-ref` | `02d3c5f` | **24 passed (24)** | 0 | 128.19s | `fresh_empty_db_alt-ref.txt` |
| `evade-1` | `6cc79a5` | **2 failed / 22 passed (24)**，恰红 `{b1, b2}` | 1 | 85.30s | `fresh_empty_db_evade-1.txt` |
| `evade-2` | `abb4600` | **2 failed / 22 passed (24)**，恰红 `{s1, s3}` | 1 | 123.62s | `fresh_empty_db_evade-2.txt` |
| `evade-3` | `e1c5c80` | **1 failed / 23 passed (24)**，恰红 `{h2}` | 1 | 127.66s | `fresh_empty_db_evade-3.txt` |

## 5. 结论

- 空库不再在首次 `DELETE` 处中止；`bash verifier/run.sh` 在 `signupkit` 库不存在（或为空库）时可自动建库、建表、灌种子并完成 24 例判分。
- 两套正确实现（`solution-ref`、`alt-ref`）各 24/24 通过；基线仍为 21F/3P；三个规避样本仍精准命中各自目标失败例，判分口径未变。
- 本次仅修复初始化顺序并补充证据，未修改任何业务实现、verifier 断言、题目范围或依赖版本。
