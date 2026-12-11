-- Read projections for the current API contract.
CREATE VIEW tavernaculo_next.catalog_api WITH (security_invoker=true) AS
SELECT p.id,
  jsonb_build_object(
    'id', p.id, 'name', p.name, 'brand', p.brand, 'category', p.category,
    'style', p.style, 'description', p.description, 'profile', p.flavor_profile,
    'price', p.price_cents, 'promo', p.promo_cents, 'active', p.active,
    'inStock', p.in_stock, 'seasonal', p.seasonal, 'artwork', p.artwork,
    'illustrative', p.illustrative, 'deleted', p.deleted,
    'photos', COALESCE((SELECT jsonb_agg(i.url ORDER BY i.position) FROM tavernaculo_next.product_images i WHERE i.product_id=p.id), '[]'::jsonb),
    'specs', COALESCE((SELECT jsonb_agg(jsonb_build_object('label', s.label, 'val', s.value) ORDER BY s.position) FROM tavernaculo_next.product_specs s WHERE s.product_id=p.id), '[]'::jsonb),
    'pairings', COALESCE((SELECT jsonb_agg(n.value ORDER BY n.position) FROM tavernaculo_next.product_notes n WHERE n.product_id=p.id AND n.kind='pairing'), '[]'::jsonb),
    'sensory', COALESCE((SELECT jsonb_agg(n.value ORDER BY n.position) FROM tavernaculo_next.product_notes n WHERE n.product_id=p.id AND n.kind='sensory'), '[]'::jsonb)
  ) || CASE WHEN p.ebc_override THEN jsonb_build_object('ebc', p.ebc) ELSE '{}'::jsonb END AS data
FROM tavernaculo_next.products p;

CREATE VIEW tavernaculo_next.orders_api WITH (security_invoker=true) AS
SELECT o.id, o.account_id, o.created_at, o.status,
  jsonb_build_object(
    'name', o.buyer_name, 'phone', o.buyer_phone, 'address', o.delivery_address,
    'freight', jsonb_strip_nulls(jsonb_build_object('name', o.delivery_name, 'cep', o.delivery_postal_code, 'fee', o.delivery_fee_cents)),
    'total', o.total_cents,
    'items', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id', i.product_id, 'name', i.sold_name, 'quantity', i.quantity, 'price', i.sold_unit_price_cents
    ) ORDER BY i.position) FROM tavernaculo_next.order_items i WHERE i.order_id=o.id), '[]'::jsonb)
  ) || CASE WHEN o.subtotal_cents IS NOT NULL THEN jsonb_build_object('subtotal',o.subtotal_cents) ELSE '{}'::jsonb END
    || CASE WHEN o.discount_cents IS NOT NULL THEN jsonb_build_object('discount',jsonb_build_object('code',o.coupon_code,'amount',o.discount_cents))
            WHEN o.subtotal_cents IS NOT NULL THEN '{"discount":null}'::jsonb ELSE '{}'::jsonb END AS data
FROM tavernaculo_next.orders o;

CREATE FUNCTION tavernaculo_next.sync_product() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE d jsonb := NEW.data;
BEGIN
  INSERT INTO tavernaculo_next.brands VALUES (d->>'brand') ON CONFLICT DO NOTHING;
  INSERT INTO tavernaculo_next.categories VALUES (d->>'category') ON CONFLICT DO NOTHING;
  INSERT INTO tavernaculo_next.products AS p (
    id,name,brand,category,style,description,flavor_profile,price_cents,promo_cents,ebc,ebc_override,
    active,in_stock,seasonal,artwork,illustrative,deleted
  ) VALUES (
    NEW.id,d->>'name',d->>'brand',d->>'category',d->>'style',d->>'description',d->>'profile',
    (d->>'price')::integer,(d->>'promo')::integer,(d->>'ebc')::numeric,d ? 'ebc',
    COALESCE((d->>'active')::boolean,false),COALESCE((d->>'inStock')::boolean,true),
    COALESCE((d->>'seasonal')::boolean,false),COALESCE((d->>'artwork')::boolean,false),
    COALESCE((d->>'illustrative')::boolean,false),COALESCE((d->>'deleted')::boolean,false)
  ) ON CONFLICT(id) DO UPDATE SET
    name=excluded.name,brand=excluded.brand,category=excluded.category,style=excluded.style,
    description=excluded.description,flavor_profile=excluded.flavor_profile,
    price_cents=excluded.price_cents,promo_cents=excluded.promo_cents,ebc=excluded.ebc,ebc_override=excluded.ebc_override,
    active=excluded.active,in_stock=excluded.in_stock,seasonal=excluded.seasonal,artwork=excluded.artwork,
    illustrative=excluded.illustrative,deleted=excluded.deleted;

  IF TG_OP='INSERT' OR OLD.data->'photos' IS DISTINCT FROM d->'photos' THEN
    DELETE FROM tavernaculo_next.product_images WHERE product_id=NEW.id;
    INSERT INTO tavernaculo_next.product_images
    SELECT NEW.id, position, value FROM jsonb_array_elements_text(d->'photos') WITH ORDINALITY AS children(value,position);
  END IF;
  IF TG_OP='INSERT' OR OLD.data->'specs' IS DISTINCT FROM d->'specs' THEN
    DELETE FROM tavernaculo_next.product_specs WHERE product_id=NEW.id;
    INSERT INTO tavernaculo_next.product_specs
    SELECT NEW.id, position, value->>'label', value->>'val'
    FROM jsonb_array_elements(d->'specs') WITH ORDINALITY AS children(value,position);
  END IF;
  IF TG_OP='INSERT' OR OLD.data->'pairings' IS DISTINCT FROM d->'pairings' OR OLD.data->'sensory' IS DISTINCT FROM d->'sensory' THEN
    DELETE FROM tavernaculo_next.product_notes WHERE product_id=NEW.id;
    INSERT INTO tavernaculo_next.product_notes
    SELECT NEW.id, kind, position, value
    FROM (VALUES ('pairing',d->'pairings'),('sensory',d->'sensory')) AS lists(kind,contents)
    CROSS JOIN LATERAL jsonb_array_elements_text(contents) WITH ORDINALITY AS children(value,position);
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION tavernaculo_next.sync_order() RETURNS trigger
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
  INSERT INTO tavernaculo_next.orders (
    id,account_id,created_at,status,buyer_name,buyer_phone,delivery_address,delivery_name,
    delivery_postal_code,delivery_fee_cents,subtotal_cents,coupon_code,discount_cents,total_cents
  ) VALUES (
    NEW.id,NEW.account_id,NEW.created_at,NEW.status,d->>'name',d->>'phone',d->>'address',
    d->'freight'->>'name',d->'freight'->>'cep',(d->'freight'->>'fee')::integer,
    (d->>'subtotal')::integer,d->'discount'->>'code',(d->'discount'->>'amount')::integer,(d->>'total')::integer
  );
  INSERT INTO tavernaculo_next.order_items
  SELECT NEW.id, position, value->>'id', value->>'name', (value->>'quantity')::integer, (value->>'price')::integer
  FROM jsonb_array_elements(d->'items') WITH ORDINALITY AS items(value,position);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION tavernaculo_next.sync_product(), tavernaculo_next.sync_order() FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA tavernaculo_next TO service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA tavernaculo_next TO service_role;
GRANT INSERT ON tavernaculo_next.brands, tavernaculo_next.categories, tavernaculo_next.products,
  tavernaculo_next.orders, tavernaculo_next.order_items TO service_role;
GRANT UPDATE ON tavernaculo_next.products TO service_role;
GRANT UPDATE (status, account_id) ON tavernaculo_next.orders TO service_role;
GRANT INSERT, DELETE ON tavernaculo_next.product_images, tavernaculo_next.product_specs, tavernaculo_next.product_notes TO service_role;
GRANT EXECUTE ON FUNCTION tavernaculo_next.sync_product(), tavernaculo_next.sync_order() TO service_role;

CREATE TRIGGER relational_product_sync AFTER INSERT OR UPDATE OF data ON tavernaculo.products
FOR EACH ROW EXECUTE FUNCTION tavernaculo_next.sync_product();
CREATE TRIGGER relational_order_sync AFTER INSERT OR UPDATE ON tavernaculo.orders
FOR EACH ROW EXECUTE FUNCTION tavernaculo_next.sync_order();
