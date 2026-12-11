CREATE TEMP TABLE effective_catalog ON COMMIT DROP AS
SELECT COALESCE(p.id, b.id) AS id, COALESCE(p.data, b.data) AS data
FROM catalog_seed b FULL JOIN tavernaculo.products p USING (id);

INSERT INTO tavernaculo_next.brands SELECT DISTINCT data->>'brand' FROM effective_catalog;
INSERT INTO tavernaculo_next.categories SELECT DISTINCT data->>'category' FROM effective_catalog;
INSERT INTO tavernaculo_next.products
SELECT id, data->>'name', data->>'brand', data->>'category', data->>'style', data->>'description',
  data->>'profile', (data->>'price')::integer, (data->>'promo')::integer, (data->>'ebc')::numeric, data ? 'ebc',
  COALESCE((data->>'active')::boolean, false), COALESCE((data->>'inStock')::boolean, true),
  COALESCE((data->>'seasonal')::boolean, false), COALESCE((data->>'artwork')::boolean, false),
  COALESCE((data->>'illustrative')::boolean, false), COALESCE((data->>'deleted')::boolean, false)
FROM effective_catalog;

INSERT INTO tavernaculo_next.product_images
SELECT id, position, value
FROM effective_catalog CROSS JOIN LATERAL jsonb_array_elements_text(data->'photos') WITH ORDINALITY AS children(value, position);
INSERT INTO tavernaculo_next.product_specs
SELECT id, position, value->>'label', value->>'val'
FROM effective_catalog CROSS JOIN LATERAL jsonb_array_elements(data->'specs') WITH ORDINALITY AS children(value, position);
INSERT INTO tavernaculo_next.product_notes
SELECT id, kind, position, value
FROM effective_catalog
CROSS JOIN LATERAL (VALUES ('pairing', data->'pairings'), ('sensory', data->'sensory')) AS lists(kind, contents)
CROSS JOIN LATERAL jsonb_array_elements_text(contents) WITH ORDINALITY AS children(value, position);

INSERT INTO tavernaculo_next.orders
SELECT id, account_id, created_at, status, data->>'name', data->>'phone', data->>'address',
  data->'freight'->>'name', data->'freight'->>'cep', (data->'freight'->>'fee')::integer,
  (data->>'subtotal')::integer, data->'discount'->>'code', (data->'discount'->>'amount')::integer,
  (data->>'total')::integer
FROM tavernaculo.orders;

INSERT INTO tavernaculo_next.order_items
SELECT id, position, value->>'id', value->>'name', (value->>'quantity')::integer, (value->>'price')::integer
FROM tavernaculo.orders CROSS JOIN LATERAL jsonb_array_elements(data->'items') WITH ORDINALITY AS items(value, position);
