CREATE TABLE tavernaculo.inventory (
  product_id text PRIMARY KEY,
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  unit_cost numeric(14,4) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0)
);
CREATE TABLE tavernaculo.stock_reservations (
  order_id text NOT NULL REFERENCES tavernaculo.orders(id),
  product_id text NOT NULL REFERENCES tavernaculo.inventory(product_id),
  quantity integer NOT NULL CHECK (quantity > 0),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (order_id, product_id)
);
CREATE INDEX stock_reservations_product_expiry ON tavernaculo.stock_reservations(product_id, expires_at);
CREATE TABLE tavernaculo.stock_movements (
  id text PRIMARY KEY,
  product_id text NOT NULL REFERENCES tavernaculo.inventory(product_id),
  order_id text REFERENCES tavernaculo.orders(id),
  actor_id text REFERENCES tavernaculo.accounts(id),
  kind text NOT NULL CHECK (kind IN ('entry','loss','adjustment','return','sale')),
  quantity integer NOT NULL,
  unit_cost numeric(14,4),
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id,product_id,kind),
  CHECK (unit_cost IS NULL OR unit_cost >= 0),
  CHECK ((kind IN ('entry','return') AND quantity>0) OR
         (kind IN ('loss','sale') AND quantity<0) OR kind='adjustment')
);
ALTER TABLE tavernaculo.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo.stock_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo.stock_movements ENABLE ROW LEVEL SECURITY;

CREATE VIEW tavernaculo.stock_balances WITH (security_invoker=true) AS
SELECT i.product_id, i.quantity, i.unit_cost,
  coalesce(sum(r.quantity),0)::integer AS reserved,
  (i.quantity-coalesce(sum(r.quantity),0))::integer AS available
FROM tavernaculo.inventory i LEFT JOIN tavernaculo.stock_reservations r
  ON r.product_id=i.product_id AND r.expires_at>now()
GROUP BY i.product_id;
GRANT SELECT, INSERT, UPDATE, DELETE ON tavernaculo.inventory, tavernaculo.stock_reservations, tavernaculo.stock_movements TO service_role;
GRANT SELECT ON tavernaculo.stock_balances TO service_role;

CREATE FUNCTION tavernaculo.inventory_movement() RETURNS trigger
LANGUAGE plpgsql SET search_path=tavernaculo,pg_catalog AS $$
DECLARE previous inventory%ROWTYPE;
DECLARE available integer;
BEGIN
  SELECT * INTO STRICT previous FROM inventory WHERE product_id=NEW.product_id FOR UPDATE;
  SELECT b.available INTO available FROM stock_balances b WHERE b.product_id=NEW.product_id;
  IF available+NEW.quantity<0 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='stock_unavailable'; END IF;
  IF NEW.quantity>0 AND NEW.unit_cost IS NOT NULL THEN
    UPDATE inventory SET quantity=quantity+NEW.quantity,
      unit_cost=(quantity*unit_cost+NEW.quantity*NEW.unit_cost)/(quantity+NEW.quantity)
    WHERE product_id=NEW.product_id;
  ELSE
    NEW.unit_cost:=previous.unit_cost;
    UPDATE inventory SET quantity=quantity+NEW.quantity WHERE product_id=NEW.product_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER tally_inventory BEFORE INSERT ON tavernaculo.stock_movements
FOR EACH ROW EXECUTE FUNCTION tavernaculo.inventory_movement();

CREATE FUNCTION tavernaculo.inventory_order() RETURNS trigger
LANGUAGE plpgsql SET search_path=tavernaculo,pg_catalog AS $$
DECLARE item record;
BEGIN
  IF TG_OP='INSERT' THEN
    FOR item IN
      SELECT lines.value->>'id' AS product_id, SUM((lines.value->>'quantity')::integer)::integer AS quantity
      FROM jsonb_array_elements(NEW.data->'items') lines
      JOIN inventory i ON i.product_id=lines.value->>'id'
      GROUP BY 1 ORDER BY 1
    LOOP
      PERFORM 1 FROM inventory WHERE product_id=item.product_id FOR UPDATE;
      IF (SELECT available FROM stock_balances WHERE product_id=item.product_id)<item.quantity THEN
        RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='stock_unavailable';
      END IF;
      INSERT INTO stock_reservations VALUES (NEW.id,item.product_id,item.quantity,NEW.created_at+interval '24 hours');
    END LOOP;
  ELSIF OLD.status='pending' AND NEW.status='paid' THEN
    FOR item IN SELECT * FROM stock_reservations WHERE order_id=NEW.id ORDER BY product_id LOOP
      IF item.expires_at<=now() THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='stock_expired'; END IF;
      DELETE FROM stock_reservations WHERE order_id=NEW.id AND product_id=item.product_id;
      INSERT INTO stock_movements (id,product_id,order_id,kind,quantity)
        VALUES ('sale:'||NEW.id||':'||item.product_id,item.product_id,NEW.id,'sale',-item.quantity);
    END LOOP;
  ELSIF OLD.status='pending' AND NEW.status='cancelled' THEN
    DELETE FROM stock_reservations WHERE order_id=NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER reserve_inventory AFTER INSERT OR UPDATE OF status ON tavernaculo.orders
FOR EACH ROW EXECUTE FUNCTION tavernaculo.inventory_order();
