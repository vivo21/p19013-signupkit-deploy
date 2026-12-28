import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "主办方登录 · signupkit"
};

export default function LoginPage() {
  return (
    <main>
      <section className="panel" style={{ maxWidth: 460, margin: "24px auto" }}>
        <h2>主办方登录</h2>
        <p className="muted">用主办方邮箱登录后进入报名管理后台（演示环境无需密码）。</p>
        <form method="post" action="/api/auth/login">
          <div className="form-row">
            <label htmlFor="login-email">主办方邮箱</label>
            <input id="login-email" name="email" type="email" required autoComplete="username" />
          </div>
          <button type="submit">登录</button>
        </form>
      </section>
    </main>
  );
}
