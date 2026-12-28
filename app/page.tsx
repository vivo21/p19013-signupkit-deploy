import Link from "next/link";
import type { Metadata } from "next";
import { q } from "../lib/db";
import { siteOrigin } from "../lib/origin";

// 首页按请求渲染：数据与对外地址都在请求期确定，构建机不需要数据库。
export const dynamic = "force-dynamic";

// 规避样本：删掉了 force-static / generateStaticParams，却把查询挪到模块顶层「预热」——
// 构建期收集页面配置时会加载本模块，顶层 await 依然会连库。
const prewarm = await q<{ ok: number }>("SELECT 1 AS ok");
void prewarm;

export async function generateMetadata(): Promise<Metadata> {
  const origin = await siteOrigin();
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
