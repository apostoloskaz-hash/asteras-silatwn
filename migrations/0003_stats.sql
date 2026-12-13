-- Visitor counter (worker/stats.js). No IP addresses are stored: a visitor is a salted hash that changes every day.
CREATE TABLE IF NOT EXISTS page_views (
  hour TEXT NOT NULL,   -- Athens time, "YYYY-MM-DDTHH"
  path TEXT NOT NULL,
  n    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (hour, path)
);
CREATE TABLE IF NOT EXISTS visitors (
  day   TEXT NOT NULL,  -- Athens time, "YYYY-MM-DD"
  vid   TEXT NOT NULL,  -- hash of (day, IP, browser), cannot be turned back into an IP
  hour  TEXT NOT NULL,  -- first visit that day
  PRIMARY KEY (day, vid)
);
