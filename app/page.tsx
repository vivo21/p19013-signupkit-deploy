import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { q } from "../lib/db";
import { requestOrigin } from "../lib/origin";

// alt 实现：不用 force-static/force-dynamic，靠 revalidate = 0 + connection() 声明按请求渲染，
// 构建期不会去连数据库。
export const revalidate = 0;

export async function generateMetadata(): Promise<Metadata> {
  const origin = await requestOrigin();
  return {
    title: "活动列表 · signupkit 活动报名站",
    alternates: { canonical: `${origin}/` }
  };
}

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

export default async function HomePage() {
  await connection();
  const events = await q<EventRow>(
    `SELECT e.id, e.slug, e.title, e.venue, e.city, e.status, e.capacity,
            to_char(e.starts_at AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI') AS starts_at,
            COALESCE((SELECT sum(s.seats) FROM signups s WHERE s.event_id = e.id AND s.status = 'confirmed'), 0)::int AS confirmed
       FROM events e
      ORDER BY e.starts_at ASC, e.id ASC
      LIMIT 60`
  );

  return (
    <main>
      <section className="hero">
        <h1>本季活动一览</h1>
        <p>共 {events.length} 场活动开放报名 · 名额实时统计 · 主办方后台可查看报名明细</p>
      </section>

      <section className="panel">
        <h2>活动列表</h2>
        <div className="event-grid" data-testid="event-grid">
          {events.map((e) => (
            <article className="event-card" key={e.id} data-event-id={e.id}>
              <Link className="title" href={`/events/${e.slug}`}>
                {e.title}
              </Link>
              <div className="meta">
                {e.city} · {e.venue}
              </div>
              <div className="meta">开始时间：{e.starts_at}</div>
              <div className="meta">
                已报 {e.confirmed} / 名额 {e.capacity}{" "}
                <span className={`badge ${e.status}`}>{e.status === "open" ? "报名中" : "已截止"}</span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
