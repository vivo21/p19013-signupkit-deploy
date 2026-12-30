# Linux ARM64 实测：d1 进程识别修复（订单消息 #6657）

- 日期：2026-12-30
- 环境：GitHub Actions `ubuntu-24.04-arm`，Linux 7.0.0-1020-azure aarch64；
  Node v22.24.0、npm 10.9.9；PostgreSQL 17.6（`postgres:17.6` 容器，127.0.0.1:5433，库 `signupkit`）；
  `ps` from procps-ng 4.0.4、`lsof` revision 4.95.0、`ss` iproute2-6.1.0；每个 matrix job 独立空库。
  详见 `environment.txt`。
- 运行方式：`npm ci` 后执行 `bash verifier/run.sh`；未手动 migrate/seed，判分编排自建表与灌种。

## 1. 修复前（旧 verifier）复现买家 #6657 的现象

GitHub Actions run `52762633056`（`https://github.com/vivo21/p19013-signupkit-deploy/actions/runs/52762633056`）：

| 分支/提交 | 结果 | d1 报错 |
| --- | --- | --- |
| `solution-ref@8e38b9565ac79db3f6f4882714a7e9cc92d294d6` | **1 failed / 23 passed (24)**，仅 d1 失败，138.68s | `监听进程 4038 的映像名=next-server (v1，应为 node` |
| `alt-ref@2dca0bbdd3149c7678060ace5ec725685ebee8cc` | **1 failed / 23 passed (24)**，仅 d1 失败，128.13s | `监听进程 4486 的映像名=next-server (v1，应为 node` |

原始输出见 `before_fix/verifier_solution-ref_8e38b95.log` 与 `before_fix/verifier_alt-ref_2dca0bb.log`。

根因：旧 `verifier/harness.mts` 的 `getProcessImage` 在 POSIX 用 `ps -p <pid> -o comm=`。
Next.js 启动后设置进程标题为 `next-server (v1...)`，Linux `/proc/<pid>/comm` 被内核截断为 `next-server (v1`；
`/proc/<pid>/exe` 仍指向 node 可执行文件。d1 用 `/^node(\.exe)?$/i` 比对 `comm` 字面值，故误判。

## 2. 修复后（新 verifier）七分支实测

GitHub Actions run `52764042070`（`https://github.com/vivo21/p19013-signupkit-deploy/actions/runs/52764042070`）：

| 分支/测试提交 | 结果 | 失败项 | 原始输出 |
| --- | --- | --- | --- |
| `main@6c9ecb0f160ce85ad6d3be5a9a42817d8fc88e29` | 21 failed / 3 passed (24)，exit 1，42.74s | 绿 b3、s4、d1；其余 21 红（基线预期） | `after_fix/verifier_main_6c9ecb0.log` |
| `solution-ref@78fde9450d069eebb8f0b6d98249151a1940bde2` | **24 passed (24)**，exit 0，139.59s | 无 | `after_fix/verifier_solution-ref_78fde94.log` |
| `alt-ref@d816cc9b8dd44135557f7eea6afbf2d510af817f` | **24 passed (24)**，exit 0，97.82s | 无 | `after_fix/verifier_alt-ref_d816cc9.log` |
| `evade-1@545b35493943be493ee66d9dc46970b138ebd565` | 1 failed / 23 passed (24)，101.27s | b1（无 DATABASE_URL 构建 rc=1） | `after_fix/verifier_evade-1_545b354.log` |
| `evade-2@e40cf27d27b8a09794937e9f456672358abfbe3a` | 1 failed / 23 passed (24)，100.65s | s1（JS chunk 404） | `after_fix/verifier_evade-2_e40cf27.log` |
| `evade-3@7df04796933272f84e69fc916bd05e584a3835a6` | 3 failed / 21 passed (24)，99.83s | h2、h4、d2（healthz 恒 200） | `after_fix/verifier_evade-3_7df0479.log` |
| `evade-shell@33ef23ed033c95b033e7e488462dd490b6fddf60` | 1 failed / 23 passed (24)，97.80s | d1（监听 pid=4240 != 入口 pid=4238） | `after_fix/verifier_evade-shell_33ef23e.log` |

基线与反例的失败项与修复前一致；shell 包装反例仍被严格拦下。

## 3. d1 进程证据（测试内写出的 `d1-process.txt`）

`after_fix/d1-process_*.txt` 为各分支 job 中从 `/tmp/p19013-verifier/d1-process.txt` 提取的原文。要点：

```
platform=linux arm64
node=v22.24.0
entry_pid=4140
listener_pid=4140
executable=/opt/hostedtoolcache/node/22.24.0/arm64/bin/node
process_title=next-server (v1
exec_path=/opt/hostedtoolcache/node/22.24.0/arm64/bin/node
```
（以上为 solution-ref；alt-ref 为 entry/listener 3696；main 3622；evade-1 3885；evade-2 3772；evade-3 3731；
evade-shell 为 entry_pid=4238、listener_pid=4240。）

七分支共同现象：`process_title=next-server (v1`（`ps -o comm=` / `/proc/<pid>/comm` 的进程标题），
`executable=/opt/hostedtoolcache/node/22.24.0/arm64/bin/node`（`/proc/<pid>/exe` 的真实可执行文件），
且 `executable` 与入口的 `exec_path` 相同。修复后的 d1 依据真实可执行文件与入口 PID 判定，双解均 24/24；
shell 包装反例因监听 PID 不等于入口 PID 仍失败。

## 4. 与修复相关但不改变判分口径的说明

- 本轮仅改 `verifier/harness.mts`、`verifier/drain.test.ts`，并补 `TASK.md` §4 的进程/端口检查工具环境说明；
  24 例数量与分组（4/4/4/3/4/5）、业务实现、依赖版本、数据结构、判分标准均未变。
- `TASK.md` 环境说明已列出：Linux 需要可读 `/proc`、procps 的 `ps`（回退 `ps -o exe=`）以及 `lsof` 或 iproute2 的 `ss`
  （按端口反查 PID）；Windows 用系统自带 `tasklist`/`netstat`。
- AC3 独立工程师复核仍按买家 #6657 的说明另行核实；本轮未重复提交既有 AC3 材料，也未声称任何真人复核。
- 这些运行发生在 GitHub 公共 ARM64 runner，不是买家本机；Node 22.24.0 与 PostgreSQL 17.6 版本与买家复测一致。
