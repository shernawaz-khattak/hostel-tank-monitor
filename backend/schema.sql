PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS streams (
 source TEXT PRIMARY KEY CHECK(source IN('sim','esp')),
 state TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS readings (
 id INTEGER PRIMARY KEY, source TEXT NOT NULL REFERENCES streams(source),
 at INTEGER NOT NULL, received INTEGER NOT NULL, pct REAL NOT NULL CHECK(pct BETWEEN 0 AND 100),
 liters REAL NOT NULL, actual INTEGER, segment INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS readings_time ON readings(source,at,id);
CREATE TABLE IF NOT EXISTS events (
 id INTEGER PRIMARY KEY, source TEXT NOT NULL REFERENCES streams(source),
 at INTEGER NOT NULL, kind TEXT NOT NULL, running INTEGER NOT NULL, pct REAL
);
CREATE INDEX IF NOT EXISTS events_time ON events(source,at);
CREATE TABLE IF NOT EXISTS alerts (
 id INTEGER PRIMARY KEY, source TEXT NOT NULL REFERENCES streams(source),
 code TEXT NOT NULL, opened INTEGER NOT NULL, closed INTEGER, acknowledged INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_alert ON alerts(source,code) WHERE closed IS NULL;
