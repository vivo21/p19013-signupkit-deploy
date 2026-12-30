#!/usr/bin/env node
// 同规则 Node 反代桩：模拟 TLS 终结反向代理后面的应用。
// 用法：node scripts/proxy.mjs --port 8212 --upstreams 127.0.0.1:8210,127.0.0.1:8211 --scheme https
// 规则与 deploy/nginx.conf 一致：传递 X-Forwarded-Proto / X-Forwarded-Host / X-Real-IP，
// 上游按轮询选择；连接失败时换下一个上游，全部失败返回 502。
import http from "node:http";

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  if (i !== -1 && process.argv[i + 1]) return process.argv[i + 1];
  const eq = process.argv.find((a) => a.startsWith(name + "="));
  return eq ? eq.slice(name.length + 1) : fallback;
}

const port = Number(arg("--port", "8212"));
const scheme = arg("--scheme", "https");
const upstreams = arg("--upstreams", "127.0.0.1:8210,127.0.0.1:8211")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)
  .map((s) => {
    const [host, p] = s.split(":");
    return { host, port: Number(p) };
  });
let next = 0;

const server = http.createServer((req, res) => {
  const hostHeader = req.headers.host ?? `127.0.0.1:${port}`;
  const headers = { ...req.headers };
  delete headers["proxy-connection"];
  headers["x-forwarded-proto"] = scheme;
  headers["x-forwarded-host"] = hostHeader;
  headers["x-real-ip"] = req.socket.remoteAddress ?? "127.0.0.1";
  headers["x-forwarded-for"] = req.headers["x-forwarded-for"]
    ? `${req.headers["x-forwarded-for"]}, ${req.socket.remoteAddress ?? "127.0.0.1"}`
    : req.socket.remoteAddress ?? "127.0.0.1";
  headers.connection = "close";

  let attempt = 0;
  const tryUpstream = () => {
    if (attempt >= upstreams.length) {
      res.writeHead(502, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify({ error: "bad_gateway", upstreams: upstreams.map((u) => `${u.host}:${u.port}`) }));
      return;
    }
    const up = upstreams[(next + attempt) % upstreams.length];
    attempt += 1;
    const upReq = http.request(
      {
        host: up.host,
        port: up.port,
        method: req.method,
        path: req.url,
        headers,
        agent: false
      },
      (upRes) => {
        next = (next + 1) % upstreams.length;
        const outHeaders = { ...upRes.headers, "x-proxy-upstream": `${up.host}:${up.port}` };
        res.writeHead(upRes.statusCode ?? 502, outHeaders);
        upRes.pipe(res);
      }
    );
    upReq.on("error", () => {
      upReq.destroy();
      tryUpstream();
    });
    req.pipe(upReq);
  };
  tryUpstream();
});

server.listen(port, "127.0.0.1", () => {
  console.log(
    JSON.stringify({
      proxy: true,
      listen: `127.0.0.1:${port}`,
      scheme,
      upstreams: upstreams.map((u) => `${u.host}:${u.port}`),
      rule: "x-forwarded-proto/x-forwarded-host/x-real-ip; round-robin; failover"
    })
  );
});

process.on("SIGTERM", () => server.close(() => process.exit(0)));
process.on("SIGINT", () => server.close(() => process.exit(0)));
