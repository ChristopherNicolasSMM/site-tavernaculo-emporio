DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM effective_catalog e JOIN tavernaculo_next.catalog_api p USING (id)
    WHERE p.data->'price' IS DISTINCT FROM COALESCE(e.data->'price','null'::jsonb)
       OR p.data->'promo' IS DISTINCT FROM COALESCE(e.data->'promo','null'::jsonb)
       OR p.data->'ebc' IS DISTINCT FROM e.data->'ebc'
       OR p.data->'photos' IS DISTINCT FROM COALESCE(e.data->'photos','[]'::jsonb)
       OR p.data->'specs' IS DISTINCT FROM COALESCE(e.data->'specs','[]'::jsonb)
       OR p.data->'pairings' IS DISTINCT FROM COALESCE(e.data->'pairings','[]'::jsonb)
       OR p.data->'sensory' IS DISTINCT FROM COALESCE(e.data->'sensory','[]'::jsonb)
  ) THEN RAISE EXCEPTION 'Projeção do catálogo divergente'; END IF;

  IF EXISTS (
    SELECT 1 FROM tavernaculo.orders o JOIN tavernaculo_next.orders_api p USING (id)
    WHERE p.data->'items' IS DISTINCT FROM o.data->'items'
       OR p.data->'total' IS DISTINCT FROM o.data->'total'
       OR p.data->'subtotal' IS DISTINCT FROM o.data->'subtotal'
       OR p.data->'freight' IS DISTINCT FROM o.data->'freight'
  ) THEN RAISE EXCEPTION 'Projeção do pedido divergente'; END IF;
END;
$$;

SET LOCAL ROLE service_role;
DO $$
DECLARE
  sku text := 'rehearsal-' || gen_random_uuid();
  paid_order text := 'rehearsal-' || gen_random_uuid();
  cancelled_order text := 'rehearsal-' || gen_random_uuid();
  order_data jsonb;
  gateway_result jsonb;
BEGIN
  INSERT INTO tavernaculo.products (id,data)
  VALUES (sku,jsonb_build_object('id',sku,'name','Teste relacional','brand','Brasiliano','category','Cervejas',
    'description','Ensaio','active',true,'price',1800,'promo',1727,'ebc',null,'photos',jsonb_build_array('/media/teste')));
  INSERT INTO tavernaculo.inventory (product_id,quantity,unit_cost) VALUES (sku,10,800);
  order_data := jsonb_build_object('name','Teste relacional','phone','', 'address','',
    'items',jsonb_build_array(jsonb_build_object('id',sku,'name','Teste relacional','price',1727,'quantity',2)),
    'freight',jsonb_build_object('name','Retirada no Tavernáculo','fee',0),
    'subtotal',3454,'discount',null,'total',3454);
  INSERT INTO tavernaculo.orders (id,data) VALUES (paid_order,order_data),(cancelled_order,order_data);
  IF (SELECT available FROM tavernaculo.stock_balances WHERE product_id=sku) IS DISTINCT FROM 6
  THEN RAISE EXCEPTION 'Reserva incorreta'; END IF;

  UPDATE tavernaculo.products SET data=data || '{"price":2000,"promo":null,"photos":[]}'::jsonb WHERE id=sku;
  IF NOT EXISTS (SELECT 1 FROM tavernaculo_next.catalog_api WHERE id=sku AND data->'price'='2000'
    AND data->'photos'='[]' AND data->'ebc'='null')
  THEN RAISE EXCEPTION 'Alteração do catálogo não sincronizada'; END IF;

  UPDATE tavernaculo.orders SET status='cancelled' WHERE id=cancelled_order;
  UPDATE tavernaculo.orders SET status='paid' WHERE id=paid_order AND status='pending';
  UPDATE tavernaculo.orders SET status='paid' WHERE id=paid_order AND status='pending';
  IF (SELECT available FROM tavernaculo.stock_balances WHERE product_id=sku) IS DISTINCT FROM 8
  THEN RAISE EXCEPTION 'Baixa ou cancelamento incorreto'; END IF;
  IF NOT EXISTS (SELECT 1 FROM tavernaculo.receipts WHERE order_id=paid_order AND received=3454 AND cost=1600)
    OR EXISTS (SELECT 1 FROM tavernaculo.receipts WHERE order_id=cancelled_order)
  THEN RAISE EXCEPTION 'Recebimento incorreto'; END IF;
  IF NOT EXISTS (SELECT 1 FROM tavernaculo_next.orders_api WHERE id=paid_order AND status='paid' AND data=order_data)
    OR NOT EXISTS (SELECT 1 FROM tavernaculo_next.orders_api WHERE id=cancelled_order AND status='cancelled')
  THEN RAISE EXCEPTION 'Estado ou preço histórico divergente após sincronização'; END IF;

  gateway_result := public.tavernaculo_relational_database(jsonb_build_array(
    jsonb_build_object('id',encode(sha256(convert_to('SELECT id, data FROM products','UTF8')),'hex'),'params','[]'::jsonb),
    jsonb_build_object('id',encode(sha256(convert_to('SELECT data,account_id FROM orders WHERE id=?','UTF8')),'hex'),'params',jsonb_build_array(paid_order))
  ));
  IF NOT (gateway_result->0->'results' @> jsonb_build_array(jsonb_build_object(
       'id',sku,'data',jsonb_build_object('price',2000,'photos','[]'::jsonb))))
    OR gateway_result->1->'results'->0->'data' IS DISTINCT FROM order_data
  THEN RAISE EXCEPTION 'Contrato do gateway relacional divergente'; END IF;

  BEGIN
    UPDATE tavernaculo_next.order_items SET sold_unit_price_cents=1 WHERE order_id=paid_order;
    RAISE EXCEPTION 'Papel do aplicativo conseguiu alterar o preço histórico';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;
RESET ROLE;
SELECT true AS relational_bridge_verified;
