import { headers } from "next/headers";

// alt 实现：对外地址只在请求期确定。PUBLIC_ORIGIN 优先，否则读反代头（X-Forwarded-Host / X-Forwarded-Proto，退回 Host）。
export async function requestOrigin(): Promise<string> {
  const configured = (process.env.PUBLIC_ORIGIN ?? "").trim();
  if (configured) return configured.replace(/\/+$/, "");
  const h = await headers();
  const first = (v: string | null, fallback: string) => (v ?? fallback).split(",")[0].trim();
  const host = first(h.get("x-forwarded-host"), first(h.get("host"), "127.0.0.1:3113"));
  const proto = first(h.get("x-forwarded-proto"), "http").toLowerCase();
  return `${proto === "https" ? "https" : "http"}://${host}`;
}

// 反代声明了 https 才给 Cookie 加 Secure；本地纯 http 调试不受影响。
export function forwardedHttps(h: { get(name: string): string | null }): boolean {
  return (h.get("x-forwarded-proto") ?? "").split(",")[0].trim().toLowerCase() === "https";
}
