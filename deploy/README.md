# 部署样例（deploy/）

线上形态：TLS 终结在 nginx（或本地同规则 Node 反代桩 `scripts/proxy.mjs`），后端 `node server.mjs` 监听 `127.0.0.1:8210`，
两实例 8210 / 8211 经 8212 反代；容器里由 `start.sh` 以 `exec node server.mjs` 启动，node 即 1 号进程。

| 文件 | 用途 |
|---|---|
| `Dockerfile` | 容器启动样例：构建阶段不注入 `DATABASE_URL`（停库/离线构建也须成功）；`ENTRYPOINT ["/bin/bash","/app/deploy/start.sh"]`，start.sh 用 `exec node server.mjs` |
| `start.sh` | 进程/容器启动脚本：`exec node server.mjs`，让 node 成为 PID 1 并接收 SIGTERM 自己排空 |
| `nginx.conf` | 反代配置样例：`Host` / `X-Forwarded-Host` / `X-Forwarded-Proto` 三个头都会传 |
| `signupkit.service` | systemd 单元样例：`KillSignal=SIGTERM`，`TimeoutStopSec=15` |
| `env.example` | 环境变量样例：`DATABASE_URL` / `SESSION_SECRET` / `PUBLIC_ORIGIN` / `PORT` / `HOSTNAME` |

同规则 Node 反代桩：`node scripts/proxy.mjs --port 8212 --upstreams 127.0.0.1:8210,127.0.0.1:8211 --scheme https`
（传 `X-Forwarded-Proto` / `X-Forwarded-Host` / `X-Real-IP`，轮询上游、连接失败自动换下一个，全部失败返回 502；
响应头 `x-proxy-upstream` 标明命中的上游，用于实测举证）。

## 独立启动（本机或容器）

```bash
# 1) 独立迁移入口（建库/建表，幂等）
node scripts/migrate.js

# 2) 合成种子（固定 SEED=20261227；3 主办方 / 40 活动 / 800 场次 / 5000 报名）
SEED=20261227 node scripts/seed.mjs

# 3) 构建（不设 DATABASE_URL 也必须成功）
npm ci && npm run build

# 4) 两实例（各自工作目录/容器，各自持有 .run/signupkit.pid）
#    实例 A：PORT=8210 HOSTNAME=127.0.0.1 node server.mjs
#    实例 B：PORT=8211 HOSTNAME=127.0.0.1 node server.mjs

# 5) 反代
node scripts/proxy.mjs --port 8212 --upstreams 127.0.0.1:8210,127.0.0.1:8211 --scheme https
```

## 容器样例

```bash
docker build -f deploy/Dockerfile -t signupkit-p19013 .
docker run --rm -p 8210:8210 \
  -e DATABASE_URL="postgres://postgres:<本地测试口令>@host.docker.internal:5433/signupkit" \
  -e SESSION_SECRET="至少32字节的本地开发值-please-change-me" \
  signupkit-p19013
```

构建阶段不设置 `DATABASE_URL`，验证构建与数据库解耦；运行阶段 `start.sh` 里 `exec node server.mjs`，
容器 PID 1 是 node；收到 SIGTERM 后 `/api/healthz` 转 503、保持监听 2 秒摘流、2 秒后不再接收新连接、
在途报名请求（约 400ms）返回 200 并落库、10 秒内以退出码 0 退出并清理 `.run/signupkit.pid`。

说明：本次交付环境只装了 Docker CLI，守护进程未运行，`Dockerfile` 作为容器启动样例交付并做了静态校验，
未在本机实际构建/运行容器；本地以等价的 `deploy/start.sh` 实跑与 8210/8211 双实例经 8212 反代实测代替（见 `EVIDENCE.md` §7）。

上线检查：

- `curl -s https://events.example.test/api/healthz` 应返回 200、`db=up`、`dependency=database` 且 `cache-control: no-store`；
- 向进程发 `SIGTERM` 后立即打 `/api/healthz` 应为 503（`status=draining`）；2 秒后新连接被拒；在途报名仍 200 且落库；10 秒内退出码 0；
- 反代后访问登录，`Location` 与页面 canonical 都应是 `https://events.example.test/...`，`Set-Cookie` 含 `Secure; HttpOnly; SameSite=Lax`；
- 直连 `http://127.0.0.1:8210` 仍可用，Cookie 不带 `Secure`。
