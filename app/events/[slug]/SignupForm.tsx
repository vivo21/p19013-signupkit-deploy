"use client";

import { useState } from "react";

export default function SignupForm({ slug, disabled }: { slug: string; disabled: boolean }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [seats, setSeats] = useState("1");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/signups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, name, email, seats: Number(seats) })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 201) {
        setMsg(`报名成功：${data.name}（${data.seats} 座）`);
        setName("");
        setEmail("");
      } else {
        setMsg(`报名未成功（${res.status}）：${data.error ?? "未知原因"}`);
      }
    } catch (err) {
      setMsg(`网络错误：${String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} data-testid="signup-form">
      <div className="form-row">
        <label htmlFor="signup-name">姓名</label>
        <input id="signup-name" name="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} />
      </div>
      <div className="form-row">
        <label htmlFor="signup-email">邮箱</label>
        <input id="signup-email" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      <div className="form-row">
        <label htmlFor="signup-seats">座位数（1–6）</label>
        <select id="signup-seats" name="seats" value={seats} onChange={(e) => setSeats(e.target.value)}>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" disabled={busy || disabled}>
        {disabled ? "报名已截止" : busy ? "提交中…" : "立即报名"}
      </button>
      {msg ? <p className="notice" data-testid="signup-result">{msg}</p> : null}
    </form>
  );
}
