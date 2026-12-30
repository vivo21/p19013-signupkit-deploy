-- signupkit（活动报名站）初始表结构：主办方、活动、报名。
-- 幂等：脚本按 IF NOT EXISTS 建表，种子脚本再清空重灌。

CREATE TABLE IF NOT EXISTS organizers (
  id         SERIAL PRIMARY KEY,
  email      TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS events (
  id         SERIAL PRIMARY KEY,
  slug       TEXT NOT NULL UNIQUE,
  title      TEXT NOT NULL,
  venue      TEXT NOT NULL,
  city       TEXT NOT NULL,
  starts_at  TIMESTAMPTZ NOT NULL,
  capacity   INTEGER NOT NULL CHECK (capacity > 0),
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS signups (
  id         BIGSERIAL PRIMARY KEY,
  event_id   INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  seats      INTEGER NOT NULL DEFAULT 1 CHECK (seats BETWEEN 1 AND 6),
  status     TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, email)
);

-- 场次：每场活动拆成 20 个可报名时段（40 活动 × 20 = 800 场次）。
CREATE TABLE IF NOT EXISTS sessions (
  id         SERIAL PRIMARY KEY,
  event_id   INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  seq        INTEGER NOT NULL,
  title      TEXT NOT NULL,
  starts_at  TIMESTAMPTZ NOT NULL,
  capacity   INTEGER NOT NULL CHECK (capacity > 0),
  UNIQUE (event_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_signups_event ON signups (event_id);
CREATE INDEX IF NOT EXISTS idx_events_starts_at ON events (starts_at);
CREATE INDEX IF NOT EXISTS idx_sessions_event ON sessions (event_id);
