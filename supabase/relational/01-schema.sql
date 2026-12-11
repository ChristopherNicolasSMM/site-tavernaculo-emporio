CREATE SCHEMA tavernaculo_next;
REVOKE ALL ON SCHEMA tavernaculo_next FROM PUBLIC, anon, authenticated;

CREATE TABLE tavernaculo_next.brands (
  name text PRIMARY KEY CHECK (btrim(name) <> '')
);
CREATE TABLE tavernaculo_next.categories (
  name text PRIMARY KEY CHECK (btrim(name) <> '')
);
CREATE TABLE tavernaculo_next.products (
  id text PRIMARY KEY,
  name text NOT NULL CHECK (btrim(name) <> ''),
  brand text NOT NULL REFERENCES tavernaculo_next.brands(name),
  category text NOT NULL REFERENCES tavernaculo_next.categories(name),
  style text,
  description text NOT NULL,
  flavor_profile text,
  price_cents integer CHECK (price_cents >= 0),
  promo_cents integer CHECK (promo_cents >= 0),
  ebc numeric CHECK (ebc >= 0),
  ebc_override boolean NOT NULL,
  active boolean NOT NULL,
  in_stock boolean NOT NULL,
  seasonal boolean NOT NULL,
  artwork boolean NOT NULL,
  illustrative boolean NOT NULL,
  deleted boolean NOT NULL,
  CHECK (promo_cents IS NULL OR (price_cents IS NOT NULL AND promo_cents < price_cents))
);
CREATE INDEX products_brand ON tavernaculo_next.products(brand);
CREATE INDEX products_category ON tavernaculo_next.products(category);

CREATE TABLE tavernaculo_next.product_images (
  product_id text NOT NULL REFERENCES tavernaculo_next.products(id),
  position integer NOT NULL CHECK (position > 0),
  url text NOT NULL CHECK (btrim(url) <> ''),
  PRIMARY KEY (product_id, position)
);
CREATE TABLE tavernaculo_next.product_specs (
  product_id text NOT NULL REFERENCES tavernaculo_next.products(id),
  position integer NOT NULL CHECK (position > 0),
  label text NOT NULL CHECK (btrim(label) <> ''),
  value text NOT NULL,
  PRIMARY KEY (product_id, position)
);
CREATE TABLE tavernaculo_next.product_notes (
  product_id text NOT NULL REFERENCES tavernaculo_next.products(id),
  kind text NOT NULL CHECK (kind IN ('pairing', 'sensory')),
  position integer NOT NULL CHECK (position > 0),
  value text NOT NULL,
  PRIMARY KEY (product_id, kind, position)
);

CREATE TABLE tavernaculo_next.orders (
  id text PRIMARY KEY,
  account_id text REFERENCES tavernaculo.accounts(id),
  created_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('pending','paid','preparing','ready','completed','cancelled')),
  buyer_name text,
  buyer_phone text,
  delivery_address text,
  delivery_name text,
  delivery_postal_code text,
  delivery_fee_cents integer CHECK (delivery_fee_cents >= 0),
  subtotal_cents integer CHECK (subtotal_cents >= 0),
  coupon_code text,
  discount_cents integer CHECK (discount_cents >= 0),
  total_cents integer NOT NULL CHECK (total_cents >= 0)
);
CREATE INDEX orders_account_date ON tavernaculo_next.orders(account_id, created_at DESC);
CREATE INDEX orders_status_date ON tavernaculo_next.orders(status, created_at DESC);

CREATE TABLE tavernaculo_next.order_items (
  order_id text NOT NULL REFERENCES tavernaculo_next.orders(id),
  position integer NOT NULL CHECK (position > 0),
  product_id text NOT NULL REFERENCES tavernaculo_next.products(id),
  sold_name text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  sold_unit_price_cents integer NOT NULL CHECK (sold_unit_price_cents >= 0),
  PRIMARY KEY (order_id, position)
);
CREATE INDEX order_items_product ON tavernaculo_next.order_items(product_id);

ALTER TABLE tavernaculo_next.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo_next.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo_next.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo_next.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo_next.product_specs ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo_next.product_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo_next.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo_next.order_items ENABLE ROW LEVEL SECURITY;
