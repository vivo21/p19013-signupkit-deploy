import { headers } from "next/headers";

// 站点对外地址：优先 PUBLIC_ORIGIN；没配就按反代头推导（X-Forwarded-Host / X-Forwarded-Proto，退回 Host）。
// 读 headers() 会让调用它的页面自动转为按请求渲染——对外地址本来就是请求期才确定的东西。
export async function siteOrigin(): Promise<string> {
  const fromEnv = (process.env.PUBLIC_ORIGIN ?? "").trim();
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "127.0.0.1:3113").split(",")[0].trim();
  const proto = (h.get("x-forwarded-proto") ?? "http").split(",")[0].trim();
  return `${proto === "https" ? "https" : "http"}://${host}`;
}

export function isHttpsRequest(h: { get(name: string): string | null }): boolean {
  const proto = (h.get("x-forwarded-proto") ?? "").split(",")[0].trim().toLowerCase();
  return proto === "https";
}
