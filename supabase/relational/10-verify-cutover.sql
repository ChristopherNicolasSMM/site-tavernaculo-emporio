DO $$
BEGIN
  IF (SELECT data FROM operational_before) IS DISTINCT FROM (SELECT data FROM operational_state)
  THEN RAISE EXCEPTION 'Saldos, reservas, movimentos ou registros financeiros divergentes'; END IF;

  IF (SELECT count(*) FROM pg_constraint
      WHERE connamespace='tavernaculo'::regnamespace AND convalidated
        AND conname IN ('inventory_relational_product_fk','stock_reservations_relational_order_fk',
          'stock_movements_relational_order_fk','receipts_relational_order_fk')) <> 4
  THEN RAISE EXCEPTION 'Chaves estrangeiras da migração não foram validadas'; END IF;
END;
$$;

SET LOCAL ROLE service_role;
DO $$
DECLARE
  sku text := 'cutover-' || gen_random_uuid();
  sale_id text := 'cutover-' || gen_random_uuid();
  cancelled_id text := 'cutover-' || gen_random_uuid();
  d jsonb;
BEGIN
  PERFORM tavernaculo_next.catalog_write('save',sku,jsonb_build_array(jsonb_build_object(
    'id',sku,'name','Ensaio da virada','brand','Brasiliano','category','Cervejas',
    'description','Ensaio da virada','active',true,'price',1727)));
  INSERT INTO tavernaculo.inventory (product_id,quantity,unit_cost) VALUES (sku,10,800);
  d:=jsonb_build_object('name','Ensaio','phone','','address','',
    'items',jsonb_build_array(jsonb_build_object('id',sku,'name','Ensaio da virada','quantity',2,'price',1727)),
    'freight',jsonb_build_object('name','Retirada no Tavernáculo','fee',0),
    'subtotal',3454,'discount',null,'total',3454);
  IF tavernaculo_next.place_order(sale_id,d,NULL,jsonb_build_array(sku),NULL,0) <> 1
    OR tavernaculo_next.place_order(cancelled_id,d,NULL,jsonb_build_array(sku),NULL,0) <> 1
  THEN RAISE EXCEPTION 'Criação dos pedidos de teste falhou'; END IF;
  IF (SELECT available FROM tavernaculo.stock_balances WHERE product_id=sku) IS DISTINCT FROM 6
  THEN RAISE EXCEPTION 'Reserva da virada incorreta'; END IF;
  PERFORM tavernaculo_next.catalog_write('save',sku,jsonb_build_array(data||'{"price":2400}'::jsonb))
  FROM tavernaculo_next.catalog_api WHERE id=sku;
  IF tavernaculo_next.change_order_status('paid',sale_id,'pending') <> 1
    OR tavernaculo_next.change_order_status('paid',sale_id,'pending') <> 0
    OR tavernaculo_next.change_order_status('cancelled',cancelled_id,'pending') <> 1
  THEN RAISE EXCEPTION 'Transições da virada divergentes'; END IF;
  IF (SELECT quantity FROM tavernaculo.inventory WHERE product_id=sku) IS DISTINCT FROM 8
    OR (SELECT available FROM tavernaculo.stock_balances WHERE product_id=sku) IS DISTINCT FROM 8
    OR (SELECT count(*) FROM tavernaculo.stock_movements WHERE order_id=sale_id AND kind='sale') <> 1
    OR NOT EXISTS (SELECT FROM tavernaculo.receipts WHERE order_id=sale_id AND received=3454 AND cost=1600)
    OR EXISTS (SELECT FROM tavernaculo.receipts WHERE order_id=cancelled_id)
    OR (SELECT sold_unit_price_cents FROM tavernaculo_next.order_items WHERE order_id=sale_id) IS DISTINCT FROM 1727
  THEN RAISE EXCEPTION 'Baixa, recebimento ou preço histórico divergente'; END IF;
END;
$$;
RESET ROLE;

SELECT true AS operational_state_matched, true AS relational_checkout_verified,
  jsonb_array_length(data->'inventory') AS inventory_rows,
  jsonb_array_length(data->'stock_reservations') AS reservations,
  jsonb_array_length(data->'stock_movements') AS movements,
  jsonb_array_length(data->'receipts') AS receipts,
  jsonb_array_length(data->'finance_entries') AS finance_entries,
  (SELECT count(*) FROM tavernaculo_next.orders WHERE id NOT LIKE 'cutover-%') AS copied_orders
FROM operational_before;
