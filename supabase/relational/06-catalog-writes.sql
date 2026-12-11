-- Keep a compatibility copy for checkout, backup and rollback.
CREATE FUNCTION tavernaculo_next.store_product(sku text, d jsonb, protect_deleted boolean)
RETURNS boolean LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO tavernaculo_next.brands VALUES (d->>'brand') ON CONFLICT DO NOTHING;
  INSERT INTO tavernaculo_next.categories VALUES (d->>'category') ON CONFLICT DO NOTHING;
  INSERT INTO tavernaculo_next.products AS p (
    id,name,brand,category,style,description,flavor_profile,price_cents,promo_cents,ebc,ebc_override,
    active,in_stock,seasonal,artwork,illustrative,deleted
  ) VALUES (
    sku,d->>'name',d->>'brand',d->>'category',d->>'style',d->>'description',d->>'profile',
    (d->>'price')::integer,(d->>'promo')::integer,(d->>'ebc')::numeric,d ? 'ebc',
    COALESCE((d->>'active')::boolean,false),COALESCE((d->>'inStock')::boolean,true),
    COALESCE((d->>'seasonal')::boolean,false),COALESCE((d->>'artwork')::boolean,false),
    COALESCE((d->>'illustrative')::boolean,false),COALESCE((d->>'deleted')::boolean,false)
  ) ON CONFLICT(id) DO UPDATE SET
    name=excluded.name,brand=excluded.brand,category=excluded.category,style=excluded.style,
    description=excluded.description,flavor_profile=excluded.flavor_profile,
    price_cents=excluded.price_cents,promo_cents=excluded.promo_cents,ebc=excluded.ebc,ebc_override=excluded.ebc_override,
    active=excluded.active,in_stock=excluded.in_stock,seasonal=excluded.seasonal,artwork=excluded.artwork,
    illustrative=excluded.illustrative,deleted=excluded.deleted
  WHERE NOT protect_deleted OR NOT p.deleted;
  IF NOT FOUND THEN RETURN false; END IF;

    DELETE FROM tavernaculo_next.product_images WHERE product_id=sku;
    INSERT INTO tavernaculo_next.product_images
    SELECT sku, position, value FROM jsonb_array_elements_text(d->'photos') WITH ORDINALITY AS children(value,position);
    DELETE FROM tavernaculo_next.product_specs WHERE product_id=sku;
    INSERT INTO tavernaculo_next.product_specs
    SELECT sku, position, value->>'label', value->>'val'
    FROM jsonb_array_elements(d->'specs') WITH ORDINALITY AS children(value,position);
    DELETE FROM tavernaculo_next.product_notes WHERE product_id=sku;
    INSERT INTO tavernaculo_next.product_notes
    SELECT sku, kind, position, value
    FROM (VALUES ('pairing',d->'pairings'),('sensory',d->'sensory')) AS lists(kind,contents)
    CROSS JOIN LATERAL jsonb_array_elements_text(contents) WITH ORDINALITY AS children(value,position);
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION tavernaculo_next.sync_product() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM tavernaculo_next.catalog_api WHERE id=NEW.id AND data=NEW.data) THEN
    PERFORM tavernaculo_next.store_product(NEW.id, NEW.data, false);
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION tavernaculo_next.copy_product_to_legacy(sku text)
RETURNS void LANGUAGE sql SET search_path=pg_catalog AS $$
  INSERT INTO tavernaculo.products (id,data)
  SELECT id,data FROM tavernaculo_next.catalog_api WHERE id=sku
  ON CONFLICT(id) DO UPDATE SET data=excluded.data;
$$;

CREATE FUNCTION tavernaculo_next.catalog_write(action text, sku text, payload jsonb)
RETURNS integer LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE
  item jsonb;
  changed integer := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(1413567042);
  IF action='save' OR action='import' THEN
    FOR item IN SELECT value FROM jsonb_array_elements(payload) LOOP
      IF tavernaculo_next.store_product(item->>'id', item, true) THEN
        PERFORM tavernaculo_next.copy_product_to_legacy(item->>'id');
        changed := changed+1;
      END IF;
    END LOOP;
    RETURN changed;
  END IF;
  IF action='trash' THEN
    UPDATE tavernaculo_next.products SET deleted=true WHERE id=sku AND NOT deleted
      AND NOT EXISTS (SELECT 1 FROM tavernaculo_next.order_items WHERE product_id=sku);
  ELSIF action='restore' THEN
    UPDATE tavernaculo_next.products SET deleted=false WHERE id=sku AND deleted;
  ELSE
    RAISE EXCEPTION 'Operação de catálogo inválida';
  END IF;
  IF NOT FOUND THEN RETURN 0; END IF;
  PERFORM tavernaculo_next.copy_product_to_legacy(sku);
  RETURN 1;
END;
$$;

REVOKE ALL ON FUNCTION tavernaculo_next.store_product(text,jsonb,boolean),
  tavernaculo_next.copy_product_to_legacy(text), tavernaculo_next.catalog_write(text,text,jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION tavernaculo_next.store_product(text,jsonb,boolean),
  tavernaculo_next.copy_product_to_legacy(text), tavernaculo_next.catalog_write(text,text,jsonb)
  TO service_role;
