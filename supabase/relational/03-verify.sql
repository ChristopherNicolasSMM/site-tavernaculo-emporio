DO $$
BEGIN
  IF (SELECT count(*) FROM effective_catalog) <> (SELECT count(*) FROM tavernaculo_next.products)
    OR (SELECT count(*) FROM tavernaculo.orders) <> (SELECT count(*) FROM tavernaculo_next.orders)
  THEN RAISE EXCEPTION 'Contagens de catálogo ou pedidos divergentes'; END IF;

  IF EXISTS (
    SELECT 1
    FROM tavernaculo.orders old JOIN tavernaculo_next.orders copied USING (id)
    WHERE (old.data->>'total')::integer IS DISTINCT FROM copied.total_cents
       OR (old.data->>'subtotal')::integer IS DISTINCT FROM copied.subtotal_cents
       OR old.account_id IS DISTINCT FROM copied.account_id
       OR old.status IS DISTINCT FROM copied.status
  ) THEN RAISE EXCEPTION 'Totais, estado ou conta do pedido divergentes'; END IF;

  IF EXISTS (
    WITH original AS (
      SELECT id AS order_id, position, value->>'id' AS product_id, value->>'name' AS sold_name,
        (value->>'quantity')::integer AS quantity, (value->>'price')::integer AS sold_unit_price_cents
      FROM tavernaculo.orders CROSS JOIN LATERAL jsonb_array_elements(data->'items') WITH ORDINALITY AS items(value, position)
    )
    (SELECT * FROM original EXCEPT SELECT * FROM tavernaculo_next.order_items)
    UNION ALL
    (SELECT * FROM tavernaculo_next.order_items EXCEPT SELECT * FROM original)
  ) THEN RAISE EXCEPTION 'Item, quantidade ou preço histórico divergente'; END IF;

  BEGIN
    UPDATE tavernaculo_next.products p SET price_cents=1, promo_cents=NULL
    WHERE EXISTS (SELECT 1 FROM tavernaculo_next.order_items i WHERE i.product_id=p.id);
    IF EXISTS (
      SELECT 1
      FROM tavernaculo.orders old
      CROSS JOIN LATERAL jsonb_array_elements(old.data->'items') WITH ORDINALITY AS source(value,position)
      JOIN tavernaculo_next.order_items i ON i.order_id=old.id AND i.position=source.position
      WHERE i.sold_unit_price_cents IS DISTINCT FROM (source.value->>'price')::integer
    ) THEN RAISE EXCEPTION 'Preço de catálogo afetou item vendido'; END IF;
    RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='Reverter mudança de preço do ensaio';
  EXCEPTION WHEN SQLSTATE 'P0002' THEN NULL;
  END;
END;
$$;

SELECT
  (SELECT count(*) FROM tavernaculo_next.products) AS products,
  (SELECT count(*) FROM tavernaculo_next.product_images) AS images,
  (SELECT count(*) FROM tavernaculo_next.product_specs) AS specs,
  (SELECT count(*) FROM tavernaculo_next.orders) AS orders,
  (SELECT count(*) FROM tavernaculo_next.order_items) AS sold_items,
  (SELECT count(*) FROM tavernaculo_next.orders WHERE subtotal_cents IS NULL) AS orders_without_subtotal;
