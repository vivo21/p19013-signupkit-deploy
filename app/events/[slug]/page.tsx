import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { q } from "../../../lib/db";
import { requestOrigin } from "../../../lib/origin";
import SignupForm from "./SignupForm";

// alt 实现：去掉 generateStaticParams，靠 revalidate = 0 + connection() 按请求渲染。
export const revalidate = 0;

type EventRow = {
  id: number;
  slug: string;
  title: string;
  venue: string;
  city: string;
  starts_at: string;
  capacity: number;
  status: string;
  confirmed: number;
};

type SessionCountRow = { n: number };

async function getEvent(slug: string): Promise<EventRow | null> {
  const rows = await q<EventRow>(
    `SELECT e.id, e.slug, e.title, e.venue, e.city, e.status, e.capacity,
            to_char(e.starts_at AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI') AS starts_at,
            COALESCE((SELECT sum(s.seats) FROM signups s WHERE s.event_id = e.id AND s.status = 'confirmed'), 0)::int AS confirmed
       FROM events e WHERE e.slug = $1`,
    [slug]
  );
  return rows[0] ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const [ev, origin] = await Promise.all([getEvent(slug), requestOrigin()]);
  return {
    title: ev ? `${ev.title} · signupkit` : "活动不存在 · signupkit",
    alternates: { canonical: `${origin}/events/${slug}` }
  };
}

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const [ev, origin] = await Promise.all([getEvent(slug), requestOrigin()]);
  if (!ev) notFound();
  const sessionRows = await q<SessionCountRow>("SELECT count(*)::int AS n FROM sessions WHERE event_id = $1", [ev.id]);
  const sessionCount = sessionRows[0]?.n ?? 0;
  const remaining = Math.max(0, ev.capacity - ev.confirmed);
  const shareUrl = `${origin}/events/${ev.slug}`;

  return (
    <main>
      <section className="hero">
        <h1>{ev.title}</h1>
        <p>
          {ev.city} · {ev.venue} · {ev.starts_at}
        </p>
      </section>

      <section className="panel">
        <h2>活动详情</h2>
        <table className="data">
          <tbody>
            <tr>
              <th>名额</th>
              <td>{ev.capacity}</td>
            </tr>
            <tr>
              <th>已确认座位</th>
              <td data-testid="confirmed-seats">{ev.confirmed}</td>
            </tr>
            <tr>
              <th>剩余名额</th>
              <td data-testid="remaining-seats">{remaining}</td>
            </tr>
            <tr>
              <th>状态</th>
              <td>{ev.status === "open" ? "报名中" : "已截止"}</td>
            </tr>
            <tr>
              <th>场次</th>
              <td data-testid="session-count">{sessionCount}</td>
            </tr>
            <tr>
              <th>分享链接</th>
              <td data-testid="share-link">{shareUrl}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="panel">
        <h2>在线报名</h2>
        {ev.status === "open" ? (
          <SignupForm slug={ev.slug} disabled={remaining <= 0} />
        ) : (
          <p className="notice">本场活动报名已截止。</p>
        )}
      </section>

      <p>
        <Link href="/">← 返回活动列表</Link>
      </p>
    </main>
  );
}
