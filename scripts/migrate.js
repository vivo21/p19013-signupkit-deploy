#!/usr/bin/env node
// 独立迁移入口：node scripts/migrate.js
// 只做表结构迁移（幂等），不灌数据；空库时会先创建目标数据库。
// 连接参数优先读 DATABASE_URL，其次读 PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE。
const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("pg");

const ddl = fs.readFileSync(path.join(__dirname, "..", "migrations", "001_signupkit.sql"), "utf8");

function targetConfig() {
  if (process.env.DATABASE_URL) {
    const u = new URL(process.env.DATABASE_URL);
    return {
      host: u.hostname,
      port: Number(u.port || 5433),
      user: decodeURIComponent(u.username || "postgres"),
      password: decodeURIComponent(u.password || ""),
      database: u.pathname.replace(/^\//, "") || "signupkit"
    };
  }
  return {
    host: process.env.PGHOST || "127.0.0.1",
    port: Number(process.env.PGPORT || 5433),
    user: process.env.PGUSER || "postgres",
    password: process.env.PGPASSWORD || "",
    database: process.env.PGDATABASE || "signupkit"
  };
}

async function main() {
  const cfg = targetConfig();
  const admin = new Client({ ...cfg, database: "postgres", application_name: "signupkit-migrate-admin" });
  await admin.connect();
  try {
    const r = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [cfg.database]);
    if (!r.rowCount) {
      await admin.query(`CREATE DATABASE "${cfg.database.replace(/"/g, '""')}"`);
      console.log(`[migrate] created database ${cfg.database}`);
    }
  } finally {
    await admin.end();
  }

  const client = new Client({ ...cfg, application_name: "signupkit-migrate" });
  await client.connect();
  try {
    await client.query(ddl);
    const tables = await client.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name"
    );
    const cols = await client.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='sessions' ORDER BY ordinal_position"
    );
    console.log(
      JSON.stringify({
        migrated: true,
        database: cfg.database,
        tables: tables.rows.map((r) => r.table_name),
        sessions_columns: cols.rows.map((r) => r.column_name)
      })
    );
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(`[migrate] failed: ${err.message}`);
  process.exit(1);
});
