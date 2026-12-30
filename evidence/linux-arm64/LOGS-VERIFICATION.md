# Linux ARM64 原始日志来源核对与脱敏扫描（订单消息 #6668）

- 日期：2026-12-30
- 范围：`evidence/linux-arm64/before_fix/` 2 份、`after_fix/` 7 份，共 9 份 verifier 原始日志。
- 结论：9 份原始日志均存在且可读；内容与 GitHub Actions 原始 job 日志的
  “Run verifier from empty database”步骤逐行一致；未发现密钥、令牌或个人信息。
  原 `.log` 文件仅因根目录 `.gitignore` 的 `*.log` 未被跟踪，已改名为 `.txt` 补交，内容逐字节不变。

## 1. 为什么此前缺失

根目录 `.gitignore` 第 4 行 `*.log` 忽略了这 9 个文件，`git status --ignored` 显示
`!! evidence/linux-arm64/after_fix/verifier_*.log` 与 `!! evidence/linux-arm64/before_fix/`；
因此 `git ls-tree -r --name-only` 与 `MANIFEST.sha256` 均未包含它们，而 `SUMMARY.md`、
`run-metadata.txt` 仍引用了 `.log` 路径。

## 2. 文件名与内容对应

改为 `.txt` 后文件名、字节数、SHA-256 如下（改名前后 SHA-256 逐份比对一致）：

| 测试阶段 | 补交文件（相对本目录） | 字节数 | SHA-256 |
| --- | --- | ---: | --- |
| 修复前 | `before_fix/verifier_solution-ref_8e38b95.txt` | 5468 | `c2d08ea57a4b6e3e4f58d74cea3fd89e7436a23a950aed19a5504b55e54fa3af` |
| 修复前 | `before_fix/verifier_alt-ref_2dca0bb.txt` | 5468 | `374da7cfc4b2b153682888f770ba3f35aa5be6e067d5644ebfad7a43669e04f2` |
| 修复后 | `after_fix/verifier_main_6c9ecb0.txt` | 153147 | `ff03c39ab3972eaf8d34add4a0439f61e8a1c02dbfba8651e48ed71b7a1c1915` |
| 修复后 | `after_fix/verifier_solution-ref_78fde94.txt` | 3833 | `5c67eec580b20d3589a92f994f699510737dbf6e8613e2bcaf0364e9c1d8986b` |
| 修复后 | `after_fix/verifier_alt-ref_d816cc9.txt` | 3831 | `3b1f3d9385c3d3e24be22bf03d0585593eb89cdab87c8b6e4cbd2609a14faf43` |
| 修复后 | `after_fix/verifier_evade-1_545b354.txt` | 5476 | `018cdad320b78b6806a80e7d62fd30023766ca6109252404060562e39aa17afa` |
| 修复后 | `after_fix/verifier_evade-2_e40cf27.txt` | 5472 | `a1ffebc1bd93031d144d434221ad13d186a520c6da4176915ac02f3ade4526e9` |
| 修复后 | `after_fix/verifier_evade-3_7df0479.txt` | 8483 | `cf3f7bc439da3318f3d863353743ec1780c2b32b3e4073e6dbf3a42451627f47` |
| 修复后 | `after_fix/verifier_evade-shell_33ef23e.txt` | 5254 | `a361dd19cc5e502a74e069fbe98f3718fe079cf2aafdb95d027baf96ea125468` |

## 3. 来源核对（对照 GitHub Actions 原始 job 日志）

读取方式（只读，不写仓库）：

```
gh run view 52762633056 --repo vivo21/p19013-signupkit-deploy --job <job-id> --log
gh run view 52764042070 --repo vivo21/p19013-signupkit-deploy --job <job-id> --log
```

从原始 job 日志中提取步骤 `Run verifier from empty database` 的输出，与本地 9 份日志逐行比对。
GitHub CLI 下载文本把 ESC 显示为 `^[`，比对时还原为 ESC（`\x1b`）；失败 job 的步骤输出末尾另有
runner 级两行（空行 + `##[error]Process completed with exit code 1.`），不属于 verifier 输出，
未纳入本地日志。还原后 9/9 份本地日志与 Actions 步骤输出逐行完全一致：

| 运行 | job ID | 分支/测试提交 | job 结果 | 本地日志 | 比对结果 |
| --- | --- | --- | --- | --- | --- |
| 52762633056 | 163307010116 | `solution-ref@8e38b95` | 1 failed / 23 passed (24)，138.68s | `before_fix/verifier_solution-ref_8e38b95.txt` | 一致（仅去除 runner 末尾空行与 `##[error]` 两行） |
| 52762633056 | 163307010414 | `alt-ref@2dca0bb` | 1 failed / 23 passed (24)，128.13s | `before_fix/verifier_alt-ref_2dca0bb.txt` | 一致（仅去除 runner 末尾空行与 `##[error]` 两行） |
| 52764042070 | 163311782065 | `main@6c9ecb0` | 21 failed / 3 passed (24)，42.74s | `after_fix/verifier_main_6c9ecb0.txt` | 一致（仅去除 runner 末尾空行与 `##[error]` 两行） |
| 52764042070 | 163311781832 | `solution-ref@78fde94` | 24 passed (24)，139.59s | `after_fix/verifier_solution-ref_78fde94.txt` | 完全一致（逐字节，含 ANSI） |
| 52764042070 | 163311781992 | `alt-ref@d816cc9` | 24 passed (24)，97.82s | `after_fix/verifier_alt-ref_d816cc9.txt` | 完全一致（逐字节，含 ANSI） |
| 52764042070 | 163311781462 | `evade-1@545b354` | 1 failed / 23 passed (24)，101.27s | `after_fix/verifier_evade-1_545b354.txt` | 一致（仅去除 runner 末尾空行与 `##[error]` 两行） |
| 52764042070 | 163311782120 | `evade-2@e40cf27` | 1 failed / 23 passed (24)，100.65s | `after_fix/verifier_evade-2_e40cf27.txt` | 一致（仅去除 runner 末尾空行与 `##[error]` 两行） |
| 52764042070 | 163311781757 | `evade-3@7df0479` | 3 failed / 21 passed (24)，99.83s | `after_fix/verifier_evade-3_7df0479.txt` | 一致（仅去除 runner 末尾空行与 `##[error]` 两行） |
| 52764042070 | 163311781980 | `evade-shell@33ef23e` | 1 failed / 23 passed (24)，97.80s | `after_fix/verifier_evade-shell_33ef23e.txt` | 一致（仅去除 runner 末尾空行与 `##[error]` 两行） |

运行 URL：

- 修复前：`https://github.com/vivo21/p19013-signupkit-deploy/actions/runs/52762633056`
- 修复后：`https://github.com/vivo21/p19013-signupkit-deploy/actions/runs/52764042070`

说明：GitHub Actions 原始 job 日志（含完整 job 环境步骤）未复制进仓库；仓库保留的是上述步骤的原始 verifier 输出，
未用摘要或重跑结果替代。由于 9 份原始文件均存在且与 Actions 记录一致，本次没有重新运行 verifier。

## 4. 脱敏扫描

对 9 份日志全文执行正则扫描，结果：

| 模式 | 命中数 | 说明 |
| --- | ---: | --- |
| 私钥 `-----BEGIN ... PRIVATE KEY-----` | 0 | — |
| GitHub token（`ghp_`/`gho_`/`ghu_`/`ghs_`/`ghr_`/`github_pat_`） | 0 | — |
| AWS key（`AKIA...`）、`sk-` 类令牌 | 0 | — |
| `Bearer <token>` | 0 | — |
| `password/secret/api_key/access_token/auth_token` 等赋值 | 0 | — |
| `postgres://`/`postgresql://` 连接串、URL 内嵌凭据 | 0 | — |
| 邮箱地址 | 0 | — |
| `C:\Users\<name>` 个人目录 | 0 | — |
| `/home/<name>` 路径 | 1 | 仅 `/home/runner`（GitHub 公共托管 runner 通用路径，非个人信息） |
| IPv4 地址 | 1 | 仅 `127.0.0.1`（回环测试地址） |

其余可识别内容为测试名、断言输出、进程 PID、`localhost`/`127.0.0.1`、GitHub Runner 通用工作路径与 ANSI 控制序列；
未发现密钥、令牌、密码、连接串或个人信息，无需删改，9 份日志原文保留。

## 5. 跟踪与可读性

- 9 份文件已使用 `.txt` 扩展名，`.gitignore` 不再匹配；`git check-ignore` 无输出。
- 根目录 `.gitignore` 增加 `!evidence/linux-arm64/**/*.log` 例外，防止本目录原始日志再次被静默忽略。
- `MANIFEST.sha256` 已重算并包含 9 份日志及本说明文件；在全新匿名克隆中执行 `sha256sum -c MANIFEST.sha256`
  全部 OK，`git ls-tree -r --name-only` 可列出全部 9 份日志。
