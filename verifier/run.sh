#!/usr/bin/env bash
# p19013 判分器唯一入口：6 个测试文件 24 例。
# 分组：运行配置 4 / 静态 4 / 反代与 Cookie 4 / 构建 3 / 健康 4 / 停机排空 5。
# 前置条件见 TASK.md：PostgreSQL 在 127.0.0.1:5433（postgres/clawhunt123）
# 数据库 signupkit 的创建与合成数据灌入由判分编排自动完成（幂等）。
set -euo pipefail
cd "$(dirname "$0")/.."
npx vitest run --config vitest.config.ts --reporter=verbose
