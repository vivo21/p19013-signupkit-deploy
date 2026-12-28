# 部署样例（deploy/）

线上形态：TLS 终结在 nginx，后端 `node server.mjs` 监听 `127.0.0.1:3113`，容器里 `server.mjs` 是 1 号进程。

| 文件 | 用途 |
|---|---|
| `nginx.conf` | 反代样例：`Host` / `X-Forwarded-Host` / `X-Forwarded-Proto` 三个头都会传 |
| `signupkit.service` | systemd 单元样例：`KillSignal=SIGTERM`，`TimeoutStopSec=15` |
| `env.example` | 环境变量样例：`DATABASE_URL` / `SESSION_SECRET` / `PUBLIC_ORIGIN` / `PORT` / `HOSTNAME` |

部署步骤（与 `TASK.md` §4 对应）：

```bash
npm ci
npm run build                       # 构建机不需要数据库连接
cp -r .next/standalone /srv/signupkit
cd /srv/signupkit && node server.mjs
```

上线检查：

- `curl -s https://events.example.test/api/healthz` 应返回 200 且 `db` 为 `up`；
- `docker stop` / `systemctl stop signupkit` 后进程应在 5 秒内以 0 退出；
- 反代后访问登录，`Location` 与页面 canonical 都应是 `https://events.example.test/...`。
