// 合成数据种子：3 位主办方、40 场活动、800 个场次、5,000 条报名（SEED=20261227 可复现）。
// 幂等：先建表（IF NOT EXISTS）再清空重灌。凭据走环境变量，默认指向本机 5433。
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";

const SEED = Number(process.env.SEED ?? 20261227);
const here = path.dirname(fileURLToPath(import.meta.url));
const ddl = readFileSync(path.join(here, "..", "migrations", "001_signupkit.sql"), "utf8");

// mulberry32：不依赖 Math.random，跨机器逐行一致
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rnd = mulberry32(SEED);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const pad = (n, w) => String(n).padStart(w, "0");

const ORGANIZERS = [
  { email: "ops@signupkit.test", name: "运营一组" },
  { email: "events@signupkit.test", name: "活动策划" },
  { email: "community@signupkit.test", name: "社群运营" }
];

const CITIES = ["上海", "杭州", "苏州", "南京", "成都", "武汉", "深圳", "北京"];
const VENUES = ["市民中心 3 号厅", "滨江艺术空间", "创意园 B 座", "图书馆报告厅", "体育中心副馆", "科创园路演厅", "老码头仓库", "文化馆小剧场"];
const KINDS = ["周末手作市集", "前端技术沙龙", "城市徒步", "亲子绘本共读", "咖啡品鉴课", "摄影外拍", "开源硬件工作坊", "夜跑团", "桌游之夜", "旧书交换会"];
const SUFFIX = ["春季场", "夏季场", "秋季场", "冬季场", "周末场", "夜场", "专场", "体验场"];

const SURNAMES = ["王", "李", "张", "刘", "陈", "杨", "黄", "赵", "周", "吴", "徐", "孙", "马", "朱", "胡", "郭", "何", "高", "林", "罗"];
const GIVEN = ["一鸣", "思远", "雨桐", "子涵", "浩然", "欣怡", "梓轩", "佳宁", "宇航", "诗涵", "明哲", "若曦", "嘉懿", "亦凡", "书瑶", "景行", "清和", "知夏", "望舒", "云帆"];

const client = new pg.Client({
  host: process.env.PGHOST ?? "127.0.0.1",
  port: Number(process.env.PGPORT ?? 5433),
  user: process.env.PGUSER ?? "postgres",
  password: process.env.PGPASSWORD ?? "clawhunt123",
  database: process.env.PGDATABASE ?? "signupkit"
});

await client.connect();
await client.query(ddl);
await client.query("TRUNCATE signups, sessions, events, organizers RESTART IDENTITY CASCADE");

for (const o of ORGANIZERS) {
  await client.query("INSERT INTO organizers(email, name) VALUES ($1, $2)", [o.email, o.name]);
}

// 40 场活动：日期从 2026-12-01 起每天一场，slug 形如 ev-01-handmade-market
const SLUG_KINDS = ["handmade-market", "frontend-salon", "city-walk", "family-reading", "coffee-tasting", "photo-walk", "hardware-workshop", "night-run", "board-game-night", "book-swap"];
const events = [];
for (let i = 1; i <= 40; i++) {
  const kindIdx = Math.floor(rnd() * KINDS.length);
  const city = pick(CITIES);
  const venue = pick(VENUES);
  const day = new Date(Date.UTC(2027, 0, 5) + (i - 1) * 86400000);
  const hour = 9 + Math.floor(rnd() * 10); // 09:00–18:00 UTC 起始
  const startsAt = new Date(day.getTime() + hour * 3600000 + Math.floor(rnd() * 4) * 900000);
  const capacity = 60 + Math.floor(rnd() * 12) * 10; // 60–170
  const status = i % 9 === 0 ? "closed" : "open";
  events.push({
    id: i,
    slug: `ev-${pad(i, 2)}-${SLUG_KINDS[kindIdx]}`,
    title: `${city}${KINDS[kindIdx]}·${SUFFIX[i % SUFFIX.length]}`,
    venue,
    city,
    starts_at: startsAt.toISOString(),
    capacity,
    status
  });
}
for (const e of events) {
  await client.query(
    "INSERT INTO events(id, slug, title, venue, city, starts_at, capacity, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
    [e.id, e.slug, e.title, e.venue, e.city, e.starts_at, e.capacity, e.status]
  );
}

// 显式插了 id，把 events 序列推到 max(id)，否则后续自增插入会撞主键
await client.query("SELECT setval(pg_get_serial_sequence('events','id'), (SELECT COALESCE(max(id), 1) FROM events))");

// 5,000 条报名：每条 1–3 个座位，邮箱唯一（活动内），约 4% 为 cancelled。
// 为了让 sentinel 检查稳定：活动 1 的报名最多，且按 id 递增插入。
// 先把 1 号活动灌到 260 条（详情页/后台分页的主力样本），再按轮转把余量铺到 40 场
const TARGET = 5000;
let made = 0;
let nextId = 1;
const perEvent = new Array(41).fill(0);
const order = [];
for (let e = 1; e <= 40; e++) order.push(e);
const capOf = (e) => (e === 1 ? 260 : 130);

async function insertSignup(eventId) {
  perEvent[eventId]++;
  const name = pick(SURNAMES) + pick(GIVEN);
  const email = `guest${pad(nextId, 5)}@example.test`;
  const seats = rnd() < 0.78 ? 1 : rnd() < 0.75 ? 2 : 3;
  const status = rnd() < 0.04 ? "cancelled" : "confirmed";
  const created = new Date(Date.UTC(2026, 11, 20) + Math.floor(rnd() * 7 * 86400000));
  await client.query(
    "INSERT INTO signups(event_id, name, email, seats, status, created_at) VALUES ($1,$2,$3,$4,$5,$6)",
    [eventId, name, email, seats, status, created.toISOString()]
  );
  made++;
  nextId++;
}

while (made < TARGET && perEvent[1] < capOf(1)) await insertSignup(1);
while (made < TARGET) {
  let progressed = false;
  for (const e of order) {
    if (made >= TARGET) break;
    if (perEvent[e] >= capOf(e)) continue;
    await insertSignup(e);
    progressed = true;
  }
  if (!progressed) break;
}

// 名额按实际报名座位回填：容量 = 已确认座位 × 1.1 + 10（留余量，避免「已报超名额」的脏数据）
await client.query(`
  UPDATE events e
     SET capacity = COALESCE(sub.seats, 0) + GREATEST(10, CEIL(COALESCE(sub.seats, 0) * 0.1)::int)
    FROM (SELECT event_id, sum(seats)::int AS seats FROM signups WHERE status = 'confirmed' GROUP BY event_id) sub
   WHERE sub.event_id = e.id`);

// 800 个场次：每场活动 20 个时段（沿用活动容量，按 45 分钟一场排开）。
const SESSIONS_PER_EVENT = 20;
for (const e of events) {
  for (let s = 1; s <= SESSIONS_PER_EVENT; s++) {
    const sessionStart = new Date(new Date(e.starts_at).getTime() + (s - 1) * 45 * 60000);
    await client.query(
      "INSERT INTO sessions(event_id, seq, title, starts_at, capacity) VALUES ($1,$2,$3,$4,$5)",
      [e.id, s, `${e.title}·第 ${s} 场`, sessionStart.toISOString(), e.capacity]
    );
  }
}

const ev = await client.query("SELECT count(*)::int AS n, coalesce(sum(capacity),0)::int AS cap FROM events");
const su = await client.query("SELECT count(*)::int AS n, coalesce(sum(seats),0)::int AS seats, count(*) FILTER (WHERE status='cancelled')::int AS cancelled FROM signups");
const org = await client.query("SELECT count(*)::int AS n FROM organizers");
const sess = await client.query("SELECT count(*)::int AS n FROM sessions");
console.log(
  JSON.stringify({
    seed: SEED,
    organizers: org.rows[0].n,
    events: ev.rows[0].n,
    sessions: sess.rows[0].n,
    capacity_sum: ev.rows[0].cap,
    signups: su.rows[0].n,
    seats_sum: su.rows[0].seats,
    cancelled: su.rows[0].cancelled
  })
);
await client.end();
