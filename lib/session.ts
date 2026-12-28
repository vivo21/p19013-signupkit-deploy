import { createHmac } from "node:crypto";

// 会话 Cookie 契约（见 TASK.md §7）：
//   sid = `${org_id}.${hex(HMAC-SHA256(SESSION_SECRET, "organizer:" + org_id)).slice(0, 32)}`
export function signOrganizer(id: number): string {
  const secret = process.env.SESSION_SECRET ?? "";
  const sig = createHmac("sha256", secret).update(`organizer:${id}`).digest("hex").slice(0, 32);
  return `${id}.${sig}`;
}

export function verifyOrganizer(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const m = /^(\d+)\.([0-9a-f]{32})$/.exec(raw);
  if (!m) return null;
  const id = Number(m[1]);
  const expected = signOrganizer(id).split(".")[1];
  if (expected.length !== m[2].length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ m[2].charCodeAt(i);
  return diff === 0 ? id : null;
}
