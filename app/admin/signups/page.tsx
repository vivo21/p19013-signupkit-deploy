import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { q } from "../../../lib/db";
import { verifyOrganizer } from "../../../lib/session";
import { SITE_ORIGIN } from "../../../lib/origin";

export const dynamic = "force-dynamic";

type Organizer = { id: number; email: string; name: string };
type SignupRow = { id: string; name: string; email: string; seats: number; status: string; created_at: string };
type EventRow = { id: number; title: string };

const PAGE_SIZE = 20;

export default async function AdminSignupsPage({
  searchParams
}: {
  searchParams: Promise<{ event?: string; page?: string }>;
}) {
  const jar = await cookies();
  const orgId = verifyOrganizer(jar.get("sid")?.value);
  if (!orgId) redirect(`${SITE_ORIGIN}/login`);

  const sp = await searchParams;
  const orgs = await q<Organizer>("SELECT id, email, name FROM organizers WHERE id = $1", [orgId]);
  const me = orgs[0];
  if (!me) redirect(`${SITE_ORIGIN}/login`);

  const events = await q<EventRow>("SELECT id, title FROM events ORDER BY id ASC LIMIT 8");
  const requested = Number(sp.event ?? "1");
  const eventId = Number.isInteger(requested) && requested > 0 ? requested : 1;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const totalRows = await q<{ n: number }>("SELECT count(*)::int AS n FROM signups WHERE event_id = $1", [eventId]);
  const total = totalRows[0]?.n ?? 0;
  const rows = await q<SignupRow>(
    `SELECT id::text AS id, name, email, seats, status,
            to_char(created_at AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI') AS created_at
       FROM signups
      WHERE event_id = $1
      ORDER BY signups.id DESC
      LIMIT $2 OFFSET $3`,
    [eventId, PAGE_SIZE, (page - 1) * PAGE_SIZE]
  );
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <main>
      <section className="panel">
        <h2>报名管理后台</h2>
        <p className="muted">
          当前主办方：{me.name}（{me.email}） · 活动 #{eventId} · 共 {total} 条报名 · 第 {page}/{totalPages} 页
        </p>
        <div className="pager">
          {events.map((e) => (
            <Link key={e.id} href={`/admin/signups?event=${e.id}`} className="badge">
              活动 #{e.id}
            </Link>
          ))}
        </div>
      </section>

      <section className="panel">
        <table className="data" data-testid="signups-table">
          <thead>
            <tr>
              <th>编号</th>
              <th>姓名</th>
              <th>邮箱</th>
              <th>座位</th>
              <th>状态</th>
              <th>报名时间</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td>{r.name}</td>
                <td>{r.email}</td>
                <td>{r.seats}</td>
                <td>{r.status === "confirmed" ? "已确认" : "已取消"}</td>
                <td>{r.created_at}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="pager">
          {page > 1 ? <Link href={`/admin/signups?event=${eventId}&page=${page - 1}`}>上一页</Link> : null}
          <span className="muted">
            第 {page} / {totalPages} 页
          </span>
          {page < totalPages ? <Link href={`/admin/signups?event=${eventId}&page=${page + 1}`}>下一页</Link> : null}
        </div>
      </section>
    </main>
  );
}
