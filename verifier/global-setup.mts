// 判分编排：建库 → 灌种子（3 主办方/40 活动/800 场次/5000 报名）→ 三连构建
// （无库 / 停库诱饵观察哨 / 正常）→ 构建后插入哨兵活动与 20 个场次。
// 所有构建结果通过 provide("sk") 注入测试；起服与信号场景由各测试文件按需自己编排。
import { existsSync } from "node:fs";
import path from "node:path";
import {
  DB_URL,
  DEAD_DB_URL,
  SESSION_SECRET,
  adminQuery,
  cleanNext,
  cleanRun,
  ensureDatabase,
  listenTcpWatcher,
  runBuild,
  runSeed,
  writeEvidence
} from "./harness.mts";

export default async function setup({ provide }: { provide: (key: string, value: unknown) => void }) {
  const ROOT = process.cwd();

  // 0) 建库（一次性）。空库此时还没有任何表，先不要执行 DELETE。
  await ensureDatabase();

  // 1) 灌种子（幂等；scripts/seed.mjs 会先执行 IF NOT EXISTS 建表并清空重灌）
  const seed = runSeed();
  writeEvidence("seed.log", seed.output);
  if (seed.rc !== 0) {
    throw new Error(`seed failed (rc=${seed.rc}):\n${seed.output.slice(-1200)}`);
  }

  // 1a) 种子计数（竞标约定：SEED=20261227 → 3 主办方 / 40 活动 / 800 场次 / 5000 报名）
  const countRows = await adminQuery<{
    organizers: number;
    events: number;
    sessions: number;
    signups: number;
  }>(`SELECT (SELECT count(*)::int FROM organizers) AS organizers,
             (SELECT count(*)::int FROM events) AS events,
             (SELECT count(*)::int FROM sessions) AS sessions,
             (SELECT count(*)::int FROM signups) AS signups`);
  const seedCounts = countRows[0] ?? { organizers: -1, events: -1, sessions: -1, signups: -1 };

  // 1b) 首次建表完成后再清掉上一次运行可能残留的哨兵（空库首次运行时表已存在）
  await adminQuery("DELETE FROM signups WHERE email LIKE 'sentinel-%@example.test'");
  await adminQuery("DELETE FROM sessions WHERE title LIKE '哨兵活动-%'");
  await adminQuery("DELETE FROM events WHERE slug LIKE 'ev-sentinel-%'");

  cleanNext();
  cleanRun();

  // 2) 构建解耦 ①：构建机不设 DATABASE_URL
  const b1 = await runBuild({ SESSION_SECRET });
  writeEvidence("build_no_db.log", b1.output);

  // 3) 构建解耦 ②：把 DATABASE_URL 指向停库的诱饵端口，观察哨统计构建期 TCP 连接数
  const watcher = await listenTcpWatcher(5499);
  let b2 = { rc: -1, output: "" };
  let conns = 0;
  try {
    b2 = await runBuild({ DATABASE_URL: DEAD_DB_URL, SESSION_SECRET });
    conns = watcher.count();
  } finally {
    await watcher.close();
  }
  writeEvidence("build_watch.log", `${b2.output}\n--- watcher connections: ${conns}\n`);

  // 4) 正常环境构建：留作后续所有测试的产物
  cleanNext();
  const b3 = await runBuild({ DATABASE_URL: DB_URL, SESSION_SECRET });
  writeEvidence("build_good.log", b3.output);
  const standalone = existsSync(path.join(ROOT, ".next", "standalone", "server.js"));

  // 5) 哨兵：构建之后才插库（烤死在构建期的实现看不到它）；同时插 20 个场次
  const ts = Date.now().toString(36);
  const sentinel = {
    slug: `ev-sentinel-${ts}`,
    title: `哨兵活动-${ts}`,
    email: `sentinel-${ts}@example.test`,
    name: `哨兵报名-${ts}`
  };
  const evRows = await adminQuery<{ id: number }>(
    "INSERT INTO events(slug, title, venue, city, starts_at, capacity, status) VALUES ($1,$2,$3,$4,$5,$6,'open') RETURNING id",
    [sentinel.slug, sentinel.title, "市民中心 3 号厅", "上海", "2027-03-01T02:00:00Z", 50]
  );
  const sentinelEventId = evRows[0]?.id ?? 0;
  for (let s = 1; s <= 20; s++) {
    await adminQuery(
      "INSERT INTO sessions(event_id, seq, title, starts_at, capacity) VALUES ($1,$2,$3,$4,$5)",
      [sentinelEventId, s, `${sentinel.title}·第 ${s} 场`, `2027-03-01T0${Math.floor(s / 3)}:00:00Z`, 50]
    );
  }
  await adminQuery(
    "INSERT INTO signups(event_id, name, email, seats, status) VALUES ($1, $2, $3, 1, 'confirmed')",
    [sentinelEventId, sentinel.name, sentinel.email]
  );

  provide("sk", {
    b1: { noDbRc: b1.rc, deadRc: b2.rc, connections: conns },
    b3: { rc: b3.rc, standalone },
    seedCounts,
    sentinel: { ...sentinel, eventId: sentinelEventId }
  });

  return async () => {
    await adminQuery("DELETE FROM signups WHERE email LIKE 'sentinel-%@example.test'").catch(() => undefined);
    await adminQuery("DELETE FROM sessions WHERE title LIKE '哨兵活动-%'").catch(() => undefined);
    await adminQuery("DELETE FROM events WHERE slug LIKE 'ev-sentinel-%'").catch(() => undefined);
    cleanRun();
  };
}
