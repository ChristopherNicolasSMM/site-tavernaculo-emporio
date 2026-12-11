CREATE TEMP VIEW operational_state AS
SELECT jsonb_build_object(
  'inventory', COALESCE((SELECT jsonb_agg(b ORDER BY product_id) FROM tavernaculo.stock_balances b),'[]'::jsonb),
  'stock_reservations', COALESCE((SELECT jsonb_agg(r ORDER BY order_id,product_id) FROM tavernaculo.stock_reservations r),'[]'::jsonb),
  'stock_movements', COALESCE((SELECT jsonb_agg(m ORDER BY id) FROM tavernaculo.stock_movements m),'[]'::jsonb),
  'receipts', COALESCE((SELECT jsonb_agg(r ORDER BY order_id) FROM tavernaculo.receipts r),'[]'::jsonb),
  'finance_entries', COALESCE((SELECT jsonb_agg(f ORDER BY id) FROM tavernaculo.finance_entries f),'[]'::jsonb)
) AS data;
CREATE TEMP TABLE operational_before ON COMMIT DROP AS SELECT data FROM operational_state;
