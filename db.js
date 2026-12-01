'use strict';
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
try { fs.chmodSync(DATA_DIR, 0o700); } catch { /* not supported on this platform */ }

const db = new DatabaseSync(process.env.DB_FILE || path.join(DATA_DIR, 'lapista.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin')),
  membership    TEXT CHECK (membership IN ('Essential','Club','Performance')),
  consent_at    TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS bookings (
  id           INTEGER PRIMARY KEY,
  reference    TEXT NOT NULL UNIQUE,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  court_id     INTEGER NOT NULL,
  date         TEXT NOT NULL,
  time         TEXT NOT NULL,
  duration     INTEGER NOT NULL,
  start_min    INTEGER NOT NULL,
  end_min      INTEGER NOT NULL,
  coach_idx    INTEGER,
  training     TEXT,
  total_cents  INTEGER NOT NULL,
  coach_cents  INTEGER NOT NULL DEFAULT 0,
  paid_cents   INTEGER NOT NULL,
  due_cents    INTEGER NOT NULL,
  pay_mode     TEXT NOT NULL CHECK (pay_mode IN ('full','deposit','onsite')),
  pay_method   TEXT NOT NULL CHECK (pay_method IN ('card','apple','google','onsite')),
  last4        TEXT,
  pay_state    TEXT NOT NULL CHECK (pay_state IN ('paid','deposit','onsite')),
  status       TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','cancelled')),
  refund_cents INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  cancelled_at TEXT
);
CREATE INDEX IF NOT EXISTS bookings_court ON bookings(court_id, status, start_min, end_min);
CREATE INDEX IF NOT EXISTS bookings_coach ON bookings(coach_idx, status, start_min, end_min);
CREATE INDEX IF NOT EXISTS bookings_user  ON bookings(user_id, status);
CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  phone      TEXT,
  topic      TEXT NOT NULL,
  message    TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS membership_requests (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan       TEXT NOT NULL CHECK (plan IN ('Essential','Club','Performance')),
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
`);

// lightweight migrations for databases created by earlier versions
for (const [col, ddl] of [['phone', 'ALTER TABLE users ADD COLUMN phone TEXT'], ['email_verified_at', 'ALTER TABLE users ADD COLUMN email_verified_at TEXT']]) {
  if (!db.prepare('PRAGMA table_info(users)').all().some((c) => c.name === col)) db.exec(ddl);
}
db.exec(`CREATE TABLE IF NOT EXISTS auth_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('reset','verify')),
  expires_at INTEGER NOT NULL
);`);

/** Run fn inside a write transaction (BEGIN IMMEDIATE) so availability checks and inserts are atomic. */
function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* already rolled back */ }
    throw e;
  }
}

for (const f of ['', '-wal', '-shm']) { try { fs.chmodSync((process.env.DB_FILE || path.join(DATA_DIR, 'lapista.db')) + f, 0o600); } catch { /* may not exist yet */ } }
module.exports = { db, tx, DATA_DIR };
