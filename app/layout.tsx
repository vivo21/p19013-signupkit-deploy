import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "signupkit 活动报名站",
  description: "城市活动发布、在线报名与主办方后台"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <header className="site-header">
          <Link href="/" className="brand">
            <img src="/logo.svg" alt="signupkit" />
            <span>signupkit 活动报名站</span>
          </Link>
          <nav className="site-nav">
            <Link href="/">活动列表</Link>
            <Link href="/admin/signups">主办方后台</Link>
            <Link href="/login">主办方登录</Link>
          </nav>
        </header>
        {children}
        <footer className="site-footer">signupkit · 合成数据演示站 · 活动与报名均为虚构</footer>
      </body>
    </html>
  );
}
