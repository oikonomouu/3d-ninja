-- People the owner lets into the admin area. Their codes are random and kept only as hashes.
CREATE TABLE members (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, code_hash TEXT UNIQUE, invite_hash TEXT UNIQUE, invite_until INTEGER,
  created INTEGER NOT NULL, seen INTEGER
);
ALTER TABLE sessions ADD COLUMN member_id INTEGER;
ALTER TABLE sessions ADD COLUMN stamp TEXT;

-- Who changed what in the admin area. No customer details go in here.
CREATE TABLE admin_log (id INTEGER PRIMARY KEY, who TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL);

-- How payments work: open or closed, and test or real money.
CREATE TABLE pay (id INTEGER PRIMARY KEY CHECK (id = 1), active INTEGER NOT NULL DEFAULT 1, live INTEGER NOT NULL DEFAULT 0);
INSERT INTO pay(id) VALUES(1);
-- Viva keys, one row for its demo and one for real money. Left out of backups.
CREATE TABLE viva (
  mode TEXT PRIMARY KEY CHECK (mode IN ('demo','live')),
  client_id TEXT NOT NULL, client_secret TEXT NOT NULL, source TEXT NOT NULL, merchant_id TEXT NOT NULL DEFAULT '', api_key TEXT NOT NULL DEFAULT ''
);
