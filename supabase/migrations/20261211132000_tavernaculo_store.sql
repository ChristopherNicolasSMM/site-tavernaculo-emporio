CREATE SCHEMA tavernaculo;
REVOKE ALL ON SCHEMA tavernaculo FROM PUBLIC, anon, authenticated;

CREATE TABLE tavernaculo.products (
  id text PRIMARY KEY,
  data jsonb NOT NULL
);
CREATE TABLE tavernaculo.settings (
  id text PRIMARY KEY,
  data jsonb NOT NULL
);
CREATE TABLE tavernaculo.accounts (
  id text PRIMARY KEY,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'cliente' CHECK (role IN ('cliente','logistica','admin')),
  profile jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE tavernaculo.orders (
  id text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','paid','preparing','ready','completed','cancelled')),
  data jsonb NOT NULL,
  account_id text REFERENCES tavernaculo.accounts(id)
);
CREATE INDEX orders_account_date ON tavernaculo.orders(account_id, created_at DESC);
CREATE INDEX orders_status_date ON tavernaculo.orders(status, created_at DESC);
CREATE TABLE tavernaculo.coupons (
  code text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('fixed','percent')),
  amount integer NOT NULL CHECK (amount > 0),
  active integer NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);
CREATE TABLE tavernaculo.email_identities (
  provider_id text PRIMARY KEY,
  account_id text NOT NULL UNIQUE REFERENCES tavernaculo.accounts(id)
);
CREATE TABLE tavernaculo.account_restrictions (
  account_id text PRIMARY KEY REFERENCES tavernaculo.accounts(id),
  kind text NOT NULL CHECK (kind IN ('blocked','banned')),
  expires_at bigint,
  reason text NOT NULL DEFAULT '',
  updated_at bigint NOT NULL,
  updated_by text NOT NULL REFERENCES tavernaculo.accounts(id)
);
CREATE TABLE tavernaculo.email_link_requests (
  id text PRIMARY KEY,
  account_id text NOT NULL UNIQUE REFERENCES tavernaculo.accounts(id),
  email text NOT NULL,
  verifier text NOT NULL,
  expires_at bigint NOT NULL
);
CREATE INDEX email_link_requests_expiry ON tavernaculo.email_link_requests(expires_at);

REVOKE ALL ON ALL TABLES IN SCHEMA tavernaculo FROM PUBLIC, anon, authenticated;
ALTER TABLE tavernaculo.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo.email_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo.account_restrictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo.email_link_requests ENABLE ROW LEVEL SECURITY;
