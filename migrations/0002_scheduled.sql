-- Scheduled push notifications: sent by the cron trigger (every minute) once send_at has passed.
CREATE TABLE IF NOT EXISTS scheduled (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  url        TEXT NOT NULL,
  send_at    TEXT NOT NULL, -- ISO 8601, UTC
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS scheduled_send_at ON scheduled (send_at);
