CREATE TABLE IF NOT EXISTS site_signals (
  day TEXT NOT NULL,
  event_type TEXT NOT NULL,
  target_key TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'direct',
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, event_type, target_key, source)
);

CREATE TABLE IF NOT EXISTS briefing_waitlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  interest_tier TEXT NOT NULL DEFAULT 'weekly_briefing',
  org_type TEXT NOT NULL DEFAULT 'citizen',
  topics_interest TEXT NOT NULL DEFAULT '',
  source_page TEXT NOT NULL DEFAULT '/',
  created_at TEXT NOT NULL
);
