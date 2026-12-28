# 来源与授权（19013）

## 1. 题目与全部代码的出处

- 题包（题面、初始 workspace、参考解、第二实现、规避样本、verifier、证据）由本单中标者
  从零构建，不取自任何真实生产系统，不含真实业务数据、凭证或个人信息。
- 场景「signupkit 活动报名站」为虚构；种子数据为确定性合成：
  `SEED=20261227`，`scripts/seed.mjs` 用 mulberry32 生成 8 位主办方、40 场活动（2027-01-05 起）、
  5,000 条报名（其中 211 条 cancelled，座位合计 6,424），容量按
  `confirmed seats + GREATEST(10, ceil(seats*0.1))` 回填，全部可离线复算，
  不代表任何真实活动、主办方或报名人。
- 主办方邮箱（`*@signupkit.test`）与会话密钥均为**本题虚构的合成值**：
  `SESSION_SECRET` 由 `verifier/harness.mts` 现场注入（`clawhunt-verifier-session-secret-...`），
  仓库内不存放任何有效凭证。
- 数据库连接串（`postgres://postgres:clawhunt123@127.0.0.1:5433/signupkit`）是本机判分用
  PostgreSQL 测试实例的本地开发值，不是任何线上系统的凭证。
- 授权：交付物整体按 MIT 授权交付给平台与客户，允许改写加工，
  覆盖 AI 模型训练与评测用途。

## 2. 第三方依赖（许可证当场回读 node_modules 各包 package.json）

| 包 | 版本 | 许可证 |
| --- | --- | --- |
| next | 15.5.31 | MIT |
| react / react-dom | 19.0.0 | MIT |
| pg | 8.13.1 | MIT |
| vitest | 2.1.8 | MIT |
| typescript | 5.7.2 | Apache-2.0 |
| @types/node | 22.10.2 | MIT |
| @types/pg | 8.11.10 | MIT |
| @types/react | 19.0.2 | MIT |
| @types/react-dom | 19.0.2 | MIT |

运行时环境：Node.js v22.23.4、npm 10.9.9、PostgreSQL 17.6（本机 `127.0.0.1:5433`）。
上述依赖全部来自 npm 公开仓库，未引入任何受限素材、私有包或需另行授权的代码。

## 3. 外部素材清单

- 图标 `public/logo.svg` 为本题手写的简单内联 SVG 标识，无第三方来源。
- nginx / systemd 配置（`deploy/`）为通用写法示例，不含真实域名、证书或服务器信息。
- 除上表 npm 依赖外，未使用任何第三方图片、字体、音频、数据集或受限语料。
