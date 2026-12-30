import { Pool } from "pg";

// 连接池按进程复用一个实例；application_name 便于在 pg_stat_activity 里认出本服务。
// connectionTimeoutMillis：库不可达时让探活/请求在秒级失败，而不是挂到系统超时。
const g = globalThis as unknown as { __signupkitPool?: Pool };

export function pool(): Pool {
  if (!g.__signupkitPool) {
    g.__signupkitPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      application_name: "signupkit",
      max: 5,
      connectionTimeoutMillis: 30000
    });
  }
  return g.__signupkitPool;
}

export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const r = await pool().query(text, params);
  return r.rows as T[];
}
