#!/usr/bin/env bash
# 规避样本（shell 包装反例）：没有 exec，node 只是 shell 的子进程；
# 容器里 PID 1 会是 bash，SIGTERM 先到 shell，node 的排空/就绪逻辑拿不到信号。
set -euo pipefail
cd "$(dirname "$0")/.."
node server.mjs
