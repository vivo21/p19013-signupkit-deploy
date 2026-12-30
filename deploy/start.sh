#!/usr/bin/env bash
# 容器/进程启动样例：exec 让 node 直接成为一号进程（PID 1），
# SIGTERM 由 node server.mjs 自己处理（就绪 503 → 2 秒摘流 → 等在途结束 → 退出码 0）。
set -euo pipefail
cd "$(dirname "$0")/.."
exec node server.mjs
