-- Both gateways keep the compatibility row while stock and finance reference its ID.
CREATE FUNCTION tavernaculo_next.store_order(order_key text, buyer text, ordered_at timestamptz, order_status text, d jsonb)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO tavernaculo_next.orders (
    id,account_id,created_at,status,buyer_name,buyer_phone,delivery_address,delivery_name,
    delivery_postal_code,delivery_fee_cents,subtotal_cents,coupon_code,discount_cents,total_cents
  ) VALUES (
    order_key,buyer,ordered_at,order_status,d->>'name',d->>'phone',d->>'address',
    d->'freight'->>'name',d->'freight'->>'cep',(d->'freight'->>'fee')::integer,
    (d->>'subtotal')::integer,d->'discount'->>'code',(d->'discount'->>'amount')::integer,(d->>'total')::integer
  );
  INSERT INTO tavernaculo_next.order_items
  SELECT order_key, position, value->>'id', value->>'name', (value->>'quantity')::integer, (value->>'price')::integer
  FROM jsonb_array_elements(d->'items') WITH ORDINALITY AS items(value,position);
END;
$$;

CREATE OR REPLACE FUNCTION tavernaculo_next.sync_order() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE d jsonb := NEW.data;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF NEW.data IS DISTINCT FROM OLD.data THEN
      RAISE EXCEPTION 'Dados históricos do pedido não podem ser alterados';
    END IF;
    UPDATE tavernaculo_next.orders SET status=NEW.status, account_id=NEW.account_id WHERE id=NEW.id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não consta na cópia relacional'; END IF;
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM tavernaculo_next.orders WHERE id=NEW.id) THEN
    PERFORM tavernaculo_next.store_order(NEW.id,NEW.account_id,NEW.created_at,NEW.status,d);
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION tavernaculo_next.place_order(order_key text, d jsonb, buyer text, requested jsonb, restriction_account text, checked_at bigint)
RETURNS integer LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE ordered_at timestamptz := now();
BEGIN
  PERFORM pg_advisory_xact_lock(1413567042);
  IF EXISTS (SELECT 1 FROM tavernaculo_next.orders WHERE id=order_key)
     OR EXISTS (
       SELECT 1 FROM jsonb_array_elements_text(requested) AS item(id)
       JOIN tavernaculo_next.products p USING (id)
       WHERE NOT p.in_stock OR p.deleted
     )
     OR EXISTS (
       SELECT 1 FROM tavernaculo.account_restrictions
       WHERE account_id=restriction_account AND (expires_at IS NULL OR expires_at>checked_at)
     ) THEN RETURN 0;
  END IF;
  PERFORM tavernaculo_next.store_order(order_key,buyer,ordered_at,'pending',d);
  INSERT INTO tavernaculo.orders (id,created_at,status,data,account_id)
  VALUES (order_key,ordered_at,'pending',d,buyer);
  RETURN 1;
END;
$$;

CREATE FUNCTION tavernaculo_next.change_order_status(target_status text, order_key text, expected_status text)
RETURNS integer LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(1413567042);
  UPDATE tavernaculo_next.orders SET status=target_status WHERE id=order_key AND status=expected_status;
  IF NOT FOUND THEN RETURN 0; END IF;
  UPDATE tavernaculo.orders SET status=target_status WHERE id=order_key AND status=expected_status;
  IF NOT FOUND THEN RAISE EXCEPTION 'Status divergente na cópia de compatibilidade'; END IF;
  RETURN 1;
END;
$$;

CREATE OR REPLACE FUNCTION tavernaculo.inventory_order() RETURNS trigger
LANGUAGE plpgsql SET search_path=tavernaculo,pg_catalog AS $$
DECLARE item record;
BEGIN
  IF TG_OP='INSERT' THEN
    FOR item IN
      SELECT lines.product_id, SUM(lines.quantity)::integer AS quantity
      FROM tavernaculo_next.order_items lines
      JOIN inventory i USING (product_id)
      WHERE lines.order_id=NEW.id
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

CREATE OR REPLACE FUNCTION tavernaculo.record_receipt() RETURNS trigger
LANGUAGE plpgsql SET search_path=tavernaculo,pg_catalog AS $$
DECLARE
  snapshot tavernaculo_next.orders%ROWTYPE;
  discounts integer;
  delivery integer;
  paid integer;
  recorded_cost numeric;
  missing_cost boolean;
BEGIN
  SELECT * INTO STRICT snapshot FROM tavernaculo_next.orders WHERE id=NEW.id;
  discounts:=coalesce(snapshot.discount_cents,0);
  delivery:=coalesce(snapshot.delivery_fee_cents,0);
  paid:=snapshot.total_cents;

  SELECT coalesce(sum(-m.quantity*m.unit_cost),0) INTO recorded_cost
  FROM stock_movements m WHERE m.order_id=NEW.id AND m.kind='sale';

  SELECT EXISTS (
    SELECT 1 FROM tavernaculo_next.order_items item
    LEFT JOIN stock_movements m ON m.order_id=NEW.id AND m.kind='sale' AND m.product_id=item.product_id
    WHERE item.order_id=NEW.id AND (m.id IS NULL OR m.unit_cost IS NULL OR m.unit_cost=0)
  ) INTO missing_cost;

  INSERT INTO receipts (order_id,gross,discount,freight,received,cost,cost_complete)
    VALUES (NEW.id,paid+discounts-delivery,discounts,delivery,paid,recorded_cost,NOT missing_cost)
    ON CONFLICT (order_id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION tavernaculo_next.store_order(text,text,timestamptz,text,jsonb),
  tavernaculo_next.place_order(text,jsonb,text,jsonb,text,bigint),
  tavernaculo_next.change_order_status(text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION tavernaculo_next.store_order(text,text,timestamptz,text,jsonb),
  tavernaculo_next.place_order(text,jsonb,text,jsonb,text,bigint),
  tavernaculo_next.change_order_status(text,text,text) TO service_role;
