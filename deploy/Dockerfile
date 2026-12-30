# 容器启动样例（Next.js 15 standalone）。
# 构建阶段不注入 DATABASE_URL：题目要求停库/离线构建也必须成功。
# 运行阶段由 deploy/start.sh 以 exec 启动 node server.mjs，容器 PID 1 即 node。
FROM node:22-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

ENV NODE_ENV=production \
    PORT=8210 \
    HOSTNAME=0.0.0.0
EXPOSE 8210

ENTRYPOINT ["/bin/bash", "/app/deploy/start.sh"]
