-- Money is in cents, times are Unix milliseconds.
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE products (
  id TEXT PRIMARY KEY, cat TEXT NOT NULL,
  name_el TEXT NOT NULL, name_en TEXT NOT NULL, text_el TEXT NOT NULL DEFAULT '', text_en TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL, mat TEXT NOT NULL DEFAULT 'PLA', c1 INTEGER NOT NULL DEFAULT 0, c2 INTEGER NOT NULL DEFAULT 1,
  yaw REAL NOT NULL DEFAULT -0.4, dim TEXT, grams REAL, support REAL, hours REAL,
  photos TEXT NOT NULL DEFAULT '[]', model TEXT, stl TEXT,
  active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE customers (
  id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'el', note TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, token TEXT NOT NULL, idem TEXT UNIQUE,
  customer_id INTEGER REFERENCES customers(id), status TEXT NOT NULL, lang TEXT NOT NULL,
  name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE, phone TEXT NOT NULL, addr TEXT NOT NULL, city TEXT NOT NULL, zip TEXT NOT NULL,
  ship TEXT NOT NULL, ship_name TEXT NOT NULL, ship_cents INTEGER NOT NULL, items_cents INTEGER NOT NULL, total_cents INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '', tracking TEXT NOT NULL DEFAULT '', admin_note TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL, paid_at INTEGER, sent_at INTEGER
);
CREATE INDEX orders_created ON orders(created);
CREATE INDEX orders_status ON orders(status, created);
CREATE INDEX orders_email ON orders(email);

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), kind TEXT NOT NULL,
  label TEXT NOT NULL, detail TEXT NOT NULL, spec TEXT NOT NULL, secret TEXT, qty INTEGER NOT NULL, unit_cents INTEGER
);
CREATE INDEX items_order ON order_items(order_id);

CREATE TABLE payments (
  id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), provider TEXT NOT NULL, ref TEXT NOT NULL UNIQUE,
  txn TEXT, amount INTEGER NOT NULL, status TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL
);
CREATE INDEX payments_order ON payments(order_id);

CREATE TABLE files (
  id TEXT PRIMARY KEY, claim TEXT NOT NULL, purpose TEXT NOT NULL, name TEXT NOT NULL, size INTEGER NOT NULL, type TEXT NOT NULL,
  order_id INTEGER REFERENCES orders(id), created INTEGER NOT NULL
);

CREATE TABLE events (id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), text TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX events_order ON events(order_id);

CREATE TABLE outbox (
  id INTEGER PRIMARY KEY, rcpt TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, order_id INTEGER,
  status TEXT NOT NULL, error TEXT, created INTEGER NOT NULL
);

CREATE TABLE withdrawals (
  id INTEGER PRIMARY KEY, order_id INTEGER REFERENCES orders(id), code TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL,
  text TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL
);

CREATE TABLE sessions (hash TEXT PRIMARY KEY, role TEXT NOT NULL, customer_id INTEGER, expires INTEGER NOT NULL);
CREATE TABLE logins (hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE rates (key TEXT NOT NULL, win INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (key, win));
