CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'cliente' CHECK (role IN ('cliente','logistica','admin')),
  profile TEXT NOT NULL DEFAULT '{}'
);
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN account_id TEXT REFERENCES accounts(id);
--> statement-breakpoint
CREATE INDEX orders_account_date ON orders(account_id, created_at DESC);
--> statement-breakpoint
CREATE TABLE coupons (
  code TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('fixed','percent')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);
