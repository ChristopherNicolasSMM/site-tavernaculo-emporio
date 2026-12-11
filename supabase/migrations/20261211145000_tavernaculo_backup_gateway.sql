-- Gerado por scripts/generate-postgres-gateway.mjs.
CREATE OR REPLACE FUNCTION public.tavernaculo_database(operations jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET search_path = tavernaculo, pg_catalog
AS $gateway$
DECLARE
  operation jsonb;
  statement text;
  params text[];
  expected integer;
  read_only boolean;
  returns_rows boolean;
  rows jsonb;
  changed integer;
  results jsonb := '[]'::jsonb;
BEGIN
  IF jsonb_typeof(operations) IS DISTINCT FROM 'array' OR jsonb_array_length(operations) NOT BETWEEN 1 AND 10 THEN
    RAISE EXCEPTION 'Lote de operações inválido';
  END IF;
  FOREACH operation IN ARRAY ARRAY(SELECT jsonb_array_elements(operations)) LOOP
    CASE operation->>'id'
      WHEN '0afe50ff7662e4178dfec1f098a83018f2966b8952a71dc3b53cfb80392f9b92' THEN
        expected := 6; read_only := false; returns_rows := false;
        statement := $query$
      INSERT INTO orders (id,data,account_id)
      SELECT %1$L,%2$L,%3$L
      WHERE NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(%4$L::jsonb) AS requested
        JOIN products AS product ON product.id=requested.value
        WHERE (product.data->>'inStock') IN ('0','false') OR (product.data->>'deleted') IN ('1','true')
      )
      AND NOT EXISTS (
        SELECT 1 FROM account_restrictions WHERE account_id=%5$L AND (expires_at IS NULL OR expires_at>%6$L)
      )
      ON CONFLICT(id) DO NOTHING
    $query$;
      WHEN '981f2d1e614e883d7d66e6768770c19044f0a58819eb22ec5974229741f534c0' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$
      SELECT jsonb_build_object(
        'products', COALESCE((SELECT jsonb_agg(p) FROM products p), '[]'::jsonb),
        'settings', COALESCE((SELECT jsonb_agg(s) FROM settings s), '[]'::jsonb),
        'orders', COALESCE((SELECT jsonb_agg(o) FROM orders o), '[]'::jsonb),
        'accounts', COALESCE((SELECT jsonb_agg(a) FROM accounts a), '[]'::jsonb),
        'coupons', COALESCE((SELECT jsonb_agg(c) FROM coupons c), '[]'::jsonb),
        'email_identities', COALESCE((SELECT jsonb_agg(e) FROM email_identities e), '[]'::jsonb),
        'account_restrictions', COALESCE((SELECT jsonb_agg(r) FROM account_restrictions r), '[]'::jsonb),
        'inventory', COALESCE((SELECT jsonb_agg(i) FROM inventory i), '[]'::jsonb),
        'stock_reservations', COALESCE((SELECT jsonb_agg(r) FROM stock_reservations r), '[]'::jsonb),
        'stock_movements', COALESCE((SELECT jsonb_agg(m) FROM stock_movements m), '[]'::jsonb),
        'receipts', COALESCE((SELECT jsonb_agg(r) FROM receipts r), '[]'::jsonb),
        'finance_entries', COALESCE((SELECT jsonb_agg(f) FROM finance_entries f), '[]'::jsonb)
      ) AS tables
    $query$;
      WHEN '4fc6f0ed4f6128579238402193f636370432241ae4095b13f3d8e4fa16833086' THEN
        expected := 3; read_only := false; returns_rows := false;
        statement := $query$
    INSERT INTO products (id,data)
    SELECT %1$L,%2$L WHERE NOT EXISTS (SELECT 1 FROM (
  SELECT DISTINCT (item.value->>'id') AS id
  FROM orders CROSS JOIN LATERAL jsonb_array_elements(COALESCE(orders.data->'items','[]'::jsonb)) AS item
  WHERE jsonb_typeof(item.value->'id')='string'
) AS linked_products WHERE id=%3$L)
    ON CONFLICT(id) DO UPDATE SET data=jsonb_set(products.data,'{deleted}','true'::jsonb)
  $query$;
      WHEN '25fdd30c2f5fab658e4db1ba270ef14e4fcde4cee668889af95c3e8c1fa1a668' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$
  SELECT DISTINCT (item.value->>'id') AS id
  FROM orders CROSS JOIN LATERAL jsonb_array_elements(COALESCE(orders.data->'items','[]'::jsonb)) AS item
  WHERE jsonb_typeof(item.value->'id')='string'
$query$;
      WHEN 'e9ce73a88975d38b9e8ac8b8aaa152a84d61ce5b5faaf0bec73af38ae9f69ddb' THEN
        expected := 1; read_only := false; returns_rows := false;
        statement := $query$DELETE FROM account_restrictions WHERE account_id=%1$L$query$;
      WHEN 'ae4ea0958a40aab0dde6f978487aaf994cf1e65b49cb592246f38c06a01c8cd7' THEN
        expected := 1; read_only := false; returns_rows := false;
        statement := $query$DELETE FROM email_link_requests WHERE expires_at<=%1$L$query$;
      WHEN '46a1be04050a21e2e41472ec102d67c624af6ef0068d6188cb080e93e3d81c9e' THEN
        expected := 1; read_only := false; returns_rows := false;
        statement := $query$DELETE FROM email_link_requests WHERE id=%1$L$query$;
      WHEN '67b00dc55ca0a15a797f9196c05ccd42dba1895aa6af73c399e6d22f7c7c3b59' THEN
        expected := 3; read_only := false; returns_rows := true;
        statement := $query$DELETE FROM email_link_requests WHERE id=%1$L AND account_id=%2$L AND expires_at>%3$L RETURNING email,verifier$query$;
      WHEN 'f89c2f1612f059409836c58bcf131bc2628348c5f65532c30c85d48405e8359d' THEN
        expected := 9; read_only := false; returns_rows := false;
        statement := $query$INSERT INTO account_restrictions (account_id,kind,expires_at,reason,updated_at,updated_by)
      SELECT %1$L,%2$L,%3$L,%4$L,%5$L,%6$L WHERE EXISTS (SELECT 1 FROM accounts WHERE id=%7$L AND role='admin')
      AND NOT EXISTS (SELECT 1 FROM account_restrictions WHERE account_id=%8$L AND (expires_at IS NULL OR expires_at>%9$L))
      ON CONFLICT(account_id) DO UPDATE SET kind=excluded.kind,expires_at=excluded.expires_at,reason=excluded.reason,updated_at=excluded.updated_at,updated_by=excluded.updated_by$query$;
      WHEN 'c7d6ff389eda20b9e3c314dad3b3195f600c4b08924342f409ab6512c68509c2' THEN
        expected := 4; read_only := false; returns_rows := false;
        statement := $query$INSERT INTO accounts (id,email) SELECT %1$L,%2$L WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE lower(email)=lower(%3$L)) AND NOT EXISTS (SELECT 1 FROM email_identities WHERE provider_id=%4$L) ON CONFLICT(id) DO NOTHING$query$;
      WHEN 'a06dfcd97c4bfba037de428577b6e116d206e5bf0471bc8a7562bfa6d9bfe7a6' THEN
        expected := 3; read_only := false; returns_rows := false;
        statement := $query$INSERT INTO accounts (id,email,profile) VALUES (%1$L,%2$L,%3$L) ON CONFLICT(id) DO NOTHING$query$;
      WHEN '0e02ccbe6f394c327480f539574d17f7ad44bb7f6f46771f673754c33dc91d5a' THEN
        expected := 4; read_only := false; returns_rows := false;
        statement := $query$INSERT INTO coupons (code,kind,amount,active) VALUES (%1$L,%2$L,%3$L,%4$L) ON CONFLICT(code) DO NOTHING$query$;
      WHEN 'ad079cbfd2f529b75dc7af4503ce13dafe5711dd07ad12a35b546d9b513df9ff' THEN
        expected := 5; read_only := false; returns_rows := false;
        statement := $query$INSERT INTO email_identities (provider_id,account_id)
    SELECT %1$L,%2$L WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE id=%3$L)
    AND NOT EXISTS (SELECT 1 FROM account_restrictions WHERE account_id=%4$L AND (expires_at IS NULL OR expires_at>%5$L))
    ON CONFLICT DO NOTHING$query$;
      WHEN '918644f86b5c5b69dc348d32efde3b8e4a8b79c62965dd7c04fb03910bbceb8a' THEN
        expected := 6; read_only := false; returns_rows := false;
        statement := $query$INSERT INTO email_link_requests (id,account_id,email,verifier,expires_at) VALUES (%1$L,%2$L,%3$L,%4$L,%5$L)
    ON CONFLICT(account_id) DO UPDATE SET id=excluded.id,email=excluded.email,verifier=excluded.verifier,expires_at=excluded.expires_at
    WHERE email_link_requests.expires_at<=%6$L$query$;
      WHEN 'c98acf736c5845878ce305a79c4aa85ffee7261006a55242404124e70fa2d416' THEN
        expected := 6; read_only := false; returns_rows := false;
        statement := $query$INSERT INTO finance_entries (id, category, day, amount, description, author_id) VALUES (%1$L,%2$L,%3$L,%4$L,%5$L,%6$L) ON CONFLICT (id) DO NOTHING$query$;
      WHEN '7c8a704435ce9083880fcfeb13218c8260841c01006e48ece178212f4f4580bc' THEN
        expected := 1; read_only := false; returns_rows := false;
        statement := $query$INSERT INTO inventory (product_id) VALUES (%1$L) ON CONFLICT(product_id) DO NOTHING$query$;
      WHEN '55deda88388c48c82776503ff314569e68e2d0c3d335206ca78a5c5eda9b636b' THEN
        expected := 1; read_only := false; returns_rows := false;
        statement := $query$INSERT INTO products (id,data) SELECT (value->>'id'), value FROM jsonb_array_elements(%1$L::jsonb) AS entries(value) WHERE true ON CONFLICT(id) DO UPDATE SET data=excluded.data WHERE COALESCE(products.data->>'deleted','false') NOT IN ('true','1')$query$;
      WHEN 'e0df46fad02f50944601020cbb301b1ea9dc339747885cdcfe2c88bc5195a516' THEN
        expected := 2; read_only := false; returns_rows := false;
        statement := $query$INSERT INTO products VALUES (%1$L,%2$L) ON CONFLICT(id) DO UPDATE SET data=excluded.data WHERE COALESCE(products.data->>'deleted','false') NOT IN ('true','1')$query$;
      WHEN 'c889d3893061499dedb3a33ac4abe0d60b23a8bf3ebf8ca244351bcd59731065' THEN
        expected := 2; read_only := false; returns_rows := false;
        statement := $query$INSERT INTO settings VALUES (%1$L,%2$L) ON CONFLICT(id) DO UPDATE SET data=excluded.data$query$;
      WHEN 'd3b26a11734bf0deb0ea5bcbb51dce67e961517efb419b7a1f50b3cb6d555b5d' THEN
        expected := 8; read_only := false; returns_rows := false;
        statement := $query$INSERT INTO stock_movements (id,product_id,actor_id,kind,quantity,unit_cost,reason) SELECT %1$L,%2$L,%3$L,%4$L,%5$L,%6$L,%7$L WHERE NOT EXISTS (SELECT 1 FROM stock_movements WHERE id=%8$L)$query$;
      WHEN '88b3358516c19fc5e81198860e6594c71c8476943ca8695753c9b9e27004dac1' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT * FROM account_restrictions$query$;
      WHEN '714d10cb76076a8c10d147a14bfda609e7d809186b602406b671d4dd79a0ca8e' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT * FROM accounts$query$;
      WHEN 'f31760bb74a75a02c27ed8d520b360b25e0b46cdfca506ac4344a1997d2dfb0d' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT * FROM coupons$query$;
      WHEN '1672558c7fba3249cdcdc03a2f0e58c864aea334888d5404ca02faa97bc60feb' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT * FROM email_identities$query$;
      WHEN 'ecf344c50257470a15b80909610cfa2b82e96248515f7770b184db5e19149908' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT * FROM orders$query$;
      WHEN '7d9edaba3dab2a8b5420354abb61f4cc5f38b86017a6dce0156f0080fff1dcf9' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT * FROM products$query$;
      WHEN '1d07614764e4547a26949dbfaf972965e51c1af329c7b3546cb1160c38d657ae' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT * FROM settings$query$;
      WHEN '2c952b3711821f842bc53eb8726aa86abc170b090bbb7ebe6bfbb435aaddc3f5' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS quantity FROM orders WHERE status IN ('paid','preparing','ready','completed') AND NOT EXISTS (SELECT 1 FROM receipts WHERE order_id=orders.id)$query$;
      WHEN '8dd84428a42530dd7bd17a7150dea0694757059e6fd3b38893037ad5418edce4' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS quantity, COALESCE(SUM((data->>'total')::integer),0) AS amount FROM orders WHERE status='pending' AND NOT EXISTS (SELECT 1 FROM stock_reservations WHERE order_id=orders.id AND expires_at<=now())$query$;
      WHEN '816759e044565e21e14fd2ca083c377789f00358e180ce29755ceb388738f9d2' THEN
        expected := 2; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS quantity, COALESCE(SUM(gross),0) AS gross, COALESCE(SUM(discount),0) AS discount, COALESCE(SUM(freight),0) AS freight, COALESCE(SUM(received),0) AS received, COALESCE(SUM(cost),0) AS cost, COUNT(*) FILTER (WHERE NOT cost_complete) AS incomplete FROM receipts WHERE received_at >= (%1$L::date::timestamp AT TIME ZONE 'America/Sao_Paulo') AND received_at < (%2$L::date::timestamp AT TIME ZONE 'America/Sao_Paulo')$query$;
      WHEN '59275a04a345bd8c5edd2cc8b2069fbab2f8b92b6af48d6da146ab657017445d' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders$query$;
      WHEN 'cd399ce6abebb92133b09f38b430b5cdf9f4eb18122db74bfba0d450c66adb42' THEN
        expected := 1; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0$query$;
      WHEN '660a78001ecb6b6b6f319cfecd097d3d408c4f672aa356b68f7a5bafe5206c5b' THEN
        expected := 2; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0$query$;
      WHEN '14d22ded4cefb2d31092330d2985ac525ff50915ef9ebae6535f06e4b865b0bb' THEN
        expected := 3; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0$query$;
      WHEN '89a60317f3c6d85639cc9199affc71a61e6bd6f499a5202e1bcc91df19c995d5' THEN
        expected := 4; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0$query$;
      WHEN '6ecfe1351778293516663ad3e6cc14fbb4702e3978982ef190f928a9b2a6d35d' THEN
        expected := 5; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0$query$;
      WHEN '8120d80a4cdc57808afa86c4b8077cb30a5036bd4428f51d1a49bf05efd0d9b3' THEN
        expected := 6; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0$query$;
      WHEN '9cbe5947f31e2c6ebb15eebcd547d066505c25d9c5757681f4dd9a36a4f84d52' THEN
        expected := 7; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0$query$;
      WHEN '535851787404881cd231bfc7e3780aa2de39411129c6a8c1afbde4af62467c0d' THEN
        expected := 8; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%8$L)>0$query$;
      WHEN '3cd1788abe624a6a544748d1fb1029c4d4639bcd81b02df28abc377e6d0f6d0e' THEN
        expected := 9; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%8$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%9$L)>0$query$;
      WHEN '9d0ca76fa43373dc2b6b100068600670845fc3585efb11819a7eb1e19c967c8b' THEN
        expected := 10; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%8$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%9$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%10$L)>0$query$;
      WHEN '92302e1f911e1b59ed99687652d42869db01f7fafa84d92a86907522825fd6ab' THEN
        expected := 1; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE status=%1$L$query$;
      WHEN '385c4cfb05d7dfb7ee1fe48e8f640f5aeecc1192ebdeb4906c73acc6c6a5e513' THEN
        expected := 2; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0$query$;
      WHEN 'ff707342f4e50d2141ccc560bc775d43e261091402676f1b5c6d6ac895fbe59b' THEN
        expected := 3; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0$query$;
      WHEN '6b1ff5d4f32002ade0e1e24f63492c6b2ce832ed38f51a0c5254adebfe703b6c' THEN
        expected := 4; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0$query$;
      WHEN 'e9637afca88ed10c0848e55d6345c0a0a095c33bc5ef718c546fb1d4833abb1c' THEN
        expected := 5; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0$query$;
      WHEN '5a458171398421e625e2d9be1bea490c12ea6c0d74439d8d120b2f0f96b156a9' THEN
        expected := 6; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0$query$;
      WHEN 'eb225cfe2b12bd5ee38a4e3bb887eb7b417910f96f8729218fa219e541633be3' THEN
        expected := 7; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0$query$;
      WHEN '69e6411f6dd2831e8c02a4573e6d96ca5b93c609a38e2b0064a6a695ca2db050' THEN
        expected := 8; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%8$L)>0$query$;
      WHEN '455eedd199fe0d5bed2e459243edea04ceb0ed796932631bda8cf1fb3b79cbfb' THEN
        expected := 9; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%8$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%9$L)>0$query$;
      WHEN '0d56123841b45b088173da3bccfea83837fd237f0a918c2f4133f20fb53a766e' THEN
        expected := 10; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%8$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%9$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%10$L)>0$query$;
      WHEN '19b2295ef86201d558496b23215ec706c695d7188031496bab4f8d8996a16624' THEN
        expected := 11; read_only := true; returns_rows := false;
        statement := $query$SELECT COUNT(*) AS total FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%8$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%9$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%10$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%11$L)>0$query$;
      WHEN '57f0adcabff366f881c68806dc684e3a11c9dc850830f0ace30a3134d02b5dfa' THEN
        expected := 1; read_only := true; returns_rows := false;
        statement := $query$SELECT a.id,a.email,a.role,(a.profile->>'name') AS name,(a.profile->>'phone') AS phone,
          r.kind AS restriction,r.expires_at AS "restrictionUntil",r.reason AS "restrictionReason"
          FROM accounts a LEFT JOIN account_restrictions r ON r.account_id=a.id AND (r.expires_at IS NULL OR r.expires_at>%1$L) ORDER BY a.email$query$;
      WHEN 'd3797eb7fa937f0c5000ddccdf79bdc2abde0f9e108e0b12b152b9cbe942db58' THEN
        expected := 1; read_only := true; returns_rows := false;
        statement := $query$SELECT account_id FROM email_identities WHERE provider_id=%1$L$query$;
      WHEN '3ec59fad77997abf69018ec4bc8cef3cfd8a07546c21838851d1be89dd4d89be' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT code,kind,amount,active FROM coupons ORDER BY code$query$;
      WHEN '49b524f0dd7b5adefc5925e2eb4ddafa7bf570a282fc441fd926931ddc51aa3b' THEN
        expected := 1; read_only := true; returns_rows := false;
        statement := $query$SELECT data FROM settings WHERE id=%1$L$query$;
      WHEN '9f2e56fe5080b40aff6edd2abebe285007e4a0aed85e28822fa269bc6a6d2980' THEN
        expected := 1; read_only := true; returns_rows := false;
        statement := $query$SELECT data,account_id FROM orders WHERE id=%1$L$query$;
      WHEN 'c90817286216fdca665e8484d6f72ab2d7f1345be86111197f5320f627e1516c' THEN
        expected := 1; read_only := true; returns_rows := false;
        statement := $query$SELECT id FROM accounts WHERE id=%1$L$query$;
      WHEN '43a0c21e9b63134f8fb39338295100c2fe7024548473af7f9b5c68951171a5bc' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT id FROM accounts WHERE role='admin' LIMIT 1$query$;
      WHEN '083fa499293d85f22a923863416c1ac6e73fac9cd5db7c10ef1dafd80f16dfe0' THEN
        expected := 2; read_only := true; returns_rows := false;
        statement := $query$SELECT id, category, day, amount, description, voided_at FROM finance_entries WHERE day>=%1$L AND day<%2$L ORDER BY day DESC, created_at DESC$query$;
      WHEN '91087dc35a3645d2e6e71aa72b82d26ff69eaf36db76172d20a5d236e807d3ae' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT id, data FROM products$query$;
      WHEN '0f873963f982eb4edb7e485290341bb097b5bd4e7800ff1828cf3f91a350eecb' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT id, product_id, order_id, actor_id, kind, quantity, unit_cost, reason, created_at FROM stock_movements ORDER BY created_at DESC LIMIT 50$query$;
      WHEN '20f8be3a6402ff2e405e3f5dfcf50f58f78b34fa3108e3a7f945038a0a55ebfc' THEN
        expected := 1; read_only := true; returns_rows := false;
        statement := $query$SELECT id,data,status,created_at FROM orders WHERE account_id=%1$L ORDER BY created_at DESC LIMIT 100$query$;
      WHEN '571230f9bb05be07f3e60e8cf3b51b7d3999b705697264d5bbe0020bc614223d' THEN
        expected := 1; read_only := true; returns_rows := false;
        statement := $query$SELECT id,email,role,profile FROM accounts WHERE id=%1$L$query$;
      WHEN '4a110caaa12771a71039c05518ad633076f1fa72e7017573979d483b7b24adea' THEN
        expected := 2; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders ORDER BY created_at DESC,id DESC LIMIT %1$L OFFSET %2$L$query$;
      WHEN '344778df1f2e5d997a9f816bc45a7ec1a651d2507dfc8e75f945edb40152f98e' THEN
        expected := 12; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%8$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%9$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%10$L)>0 ORDER BY created_at DESC,id DESC LIMIT %11$L OFFSET %12$L$query$;
      WHEN '4b40c8774c7eb1f35460c3b98000fa25779c0ef17f6ffa5bc2ab9851cc880f66' THEN
        expected := 11; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%8$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%9$L)>0 ORDER BY created_at DESC,id DESC LIMIT %10$L OFFSET %11$L$query$;
      WHEN '38a0f99c05b02dc8f8056d3bc92daf1daec3a55fb66b86dd2cd9d1248ce7e386' THEN
        expected := 10; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%8$L)>0 ORDER BY created_at DESC,id DESC LIMIT %9$L OFFSET %10$L$query$;
      WHEN '83e297332d3b0e89d123ab68e35b3a4da0ac973a0e04395d9a0a806bb10be47a' THEN
        expected := 9; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 ORDER BY created_at DESC,id DESC LIMIT %8$L OFFSET %9$L$query$;
      WHEN '67f685171bd8c01008283efc13719a230bd3e62c7002df6e99de4141a41faa87' THEN
        expected := 8; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 ORDER BY created_at DESC,id DESC LIMIT %7$L OFFSET %8$L$query$;
      WHEN 'a1bda7aefddf10ceb1c41e20db37bc8552a80db074b340ab68e97b82abb65b42' THEN
        expected := 7; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 ORDER BY created_at DESC,id DESC LIMIT %6$L OFFSET %7$L$query$;
      WHEN '238011433893055cc3dcecd61351417cfd55357cf4917753f7cef1b87130598f' THEN
        expected := 6; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 ORDER BY created_at DESC,id DESC LIMIT %5$L OFFSET %6$L$query$;
      WHEN '0fca4cb777d945ad90d92923fee27fae8cecd3ccfe48c3902715c42c766ad30b' THEN
        expected := 5; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 ORDER BY created_at DESC,id DESC LIMIT %4$L OFFSET %5$L$query$;
      WHEN '14a9328f6dea502989de0d615075acc8f1e8cc20f5057526c2fd730250834438' THEN
        expected := 4; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 ORDER BY created_at DESC,id DESC LIMIT %3$L OFFSET %4$L$query$;
      WHEN '6ca3e8ffcb7f447bae9cc0a8698accc91849554704e707d6df382ff07d2adb4c' THEN
        expected := 3; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%1$L)>0 ORDER BY created_at DESC,id DESC LIMIT %2$L OFFSET %3$L$query$;
      WHEN '0fc24606763c3044d3eff08b4c293c063a0c64a900af8ee2e937be0e8fb55007' THEN
        expected := 13; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%8$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%9$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%10$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%11$L)>0 ORDER BY created_at DESC,id DESC LIMIT %12$L OFFSET %13$L$query$;
      WHEN '40e632ed282620a7109ae3adf055ac180da51ac9798245d2a05ed1b46f607c46' THEN
        expected := 12; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%8$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%9$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%10$L)>0 ORDER BY created_at DESC,id DESC LIMIT %11$L OFFSET %12$L$query$;
      WHEN '4ae14614218845f9e18730cd696438303283a26d209bc815cded093c93faeeef' THEN
        expected := 11; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%8$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%9$L)>0 ORDER BY created_at DESC,id DESC LIMIT %10$L OFFSET %11$L$query$;
      WHEN '5803d219a5fb427439d650066d6ecad95e0244e22f28acf587e4ac08f9023e38' THEN
        expected := 10; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%8$L)>0 ORDER BY created_at DESC,id DESC LIMIT %9$L OFFSET %10$L$query$;
      WHEN 'bce70368f4effe8dd90630dd6be37caac3effea6196ef9846d9b39880109e18a' THEN
        expected := 9; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%7$L)>0 ORDER BY created_at DESC,id DESC LIMIT %8$L OFFSET %9$L$query$;
      WHEN '5714bc7b9f01523870371a837aec5a21dc39648b5c9f86efe23ed61079995efa' THEN
        expected := 8; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%6$L)>0 ORDER BY created_at DESC,id DESC LIMIT %7$L OFFSET %8$L$query$;
      WHEN '21396d14ca9e12c9ee3731145c944563848d4268481c17cba0458971acaca462' THEN
        expected := 7; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%5$L)>0 ORDER BY created_at DESC,id DESC LIMIT %6$L OFFSET %7$L$query$;
      WHEN '0dd000eb973929349b9c254491b08e792d49a9838880191fbe22bdb6934e3974' THEN
        expected := 6; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%4$L)>0 ORDER BY created_at DESC,id DESC LIMIT %5$L OFFSET %6$L$query$;
      WHEN 'fd455647195162f200534dcc5526a41374d6c9cb21e0a8dc752923710185416c' THEN
        expected := 5; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%3$L)>0 ORDER BY created_at DESC,id DESC LIMIT %4$L OFFSET %5$L$query$;
      WHEN '5ba6e268b140e344ef9651c3badeb53c2939314da375c42780535e27d6b95e63' THEN
        expected := 4; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE status=%1$L AND strpos(translate(lower(id || ' ' || COALESCE((data->>'name'),'') || ' ' || COALESCE((data->>'phone'),'')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),%2$L)>0 ORDER BY created_at DESC,id DESC LIMIT %3$L OFFSET %4$L$query$;
      WHEN 'a9a59a36fa097fbf8ea245dc87e4869f0e0000ead3a5318ab55ab543e44d6afb' THEN
        expected := 3; read_only := true; returns_rows := false;
        statement := $query$SELECT id,status,created_at,data FROM orders WHERE status=%1$L ORDER BY created_at DESC,id DESC LIMIT %2$L OFFSET %3$L$query$;
      WHEN '5f098b4b184db4396ab6146d9bc50d81935749b714a6d5e8799c35173f0bec52' THEN
        expected := 1; read_only := true; returns_rows := false;
        statement := $query$SELECT kind,amount FROM coupons WHERE code=%1$L AND active=1$query$;
      WHEN 'ead043c630b1164e8c4b03f74406547f75e12840d57f761879727b8652e3335b' THEN
        expected := 2; read_only := true; returns_rows := false;
        statement := $query$SELECT kind,expires_at FROM account_restrictions WHERE account_id=%1$L AND (expires_at IS NULL OR expires_at>%2$L)$query$;
      WHEN '98887a54eed9b924553f159d40a7035ea9f6a5a4221ae7229f849a6e04bd48ea' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT product_id, available FROM stock_balances$query$;
      WHEN 'af3cea764e2f5f6bf52157897b54522a1be72d4d08e2fd8931ddb75ea7fa13e7' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT product_id, quantity, reserved, available, unit_cost FROM stock_balances$query$;
      WHEN 'd7f283c1aa1a3073d48ece3decee2c941e0ebd99870b211b9c4dea1e553593d1' THEN
        expected := 1; read_only := true; returns_rows := false;
        statement := $query$SELECT provider_id FROM email_identities WHERE account_id=%1$L$query$;
      WHEN '32f54e3123c43d6b035e9038861ebfec0d4bf120c33e66d4cfbee39b7f9f0eb8' THEN
        expected := 1; read_only := true; returns_rows := false;
        statement := $query$SELECT status FROM orders WHERE id=%1$L$query$;
      WHEN '52273bcd2713d965beb637385fe5d1efe1dedc1ce0d6e0435b81a97dcb239025' THEN
        expected := 0; read_only := true; returns_rows := false;
        statement := $query$SELECT status, COUNT(*) AS quantity FROM orders WHERE status IN ('pending','paid','preparing','ready') GROUP BY status$query$;
      WHEN 'ec126b766ac0df907b465f661545279c5a20abde71680419ef7a6901cb2250fc' THEN
        expected := 2; read_only := false; returns_rows := false;
        statement := $query$UPDATE accounts SET email=%1$L WHERE id=%2$L$query$;
      WHEN '22cb54789bc917472534eddd92c87ae4b0ae55f1f7cfa0d4ca511b1e9239f35c' THEN
        expected := 2; read_only := false; returns_rows := false;
        statement := $query$UPDATE accounts SET profile=%1$L WHERE id=%2$L$query$;
      WHEN '54ec3f930e0a4df1e55b036302b0820b94dbe900bda1989b55dad0f855fae7b2' THEN
        expected := 1; read_only := false; returns_rows := false;
        statement := $query$UPDATE accounts SET role='admin' WHERE id=%1$L AND NOT EXISTS (SELECT 1 FROM accounts WHERE role='admin')$query$;
      WHEN '41698d77843154ceea43642944d27829c9f728b2a9142b1c8cb96f7e8b4667b4' THEN
        expected := 5; read_only := false; returns_rows := false;
        statement := $query$UPDATE accounts SET role=%1$L WHERE id=%2$L AND (role!='admin' OR %3$L='admin' OR EXISTS (SELECT 1 FROM accounts AS other WHERE other.role='admin' AND other.id!=%4$L AND NOT EXISTS (SELECT 1 FROM account_restrictions r WHERE r.account_id=other.id AND (r.expires_at IS NULL OR r.expires_at>%5$L))))$query$;
      WHEN 'c7231d5c6fa333b25c8c24b9cc7bbebe6b668fd4ff9b76fff5e82a9d96378495' THEN
        expected := 4; read_only := false; returns_rows := false;
        statement := $query$UPDATE coupons SET kind=%1$L,amount=%2$L,active=%3$L WHERE code=%4$L$query$;
      WHEN 'eabfc53ff70dab14c240c2aebe1c89873d52107a9b03acb28e6536f0e381f0e6' THEN
        expected := 2; read_only := false; returns_rows := false;
        statement := $query$UPDATE finance_entries SET voided_at=now(), voided_by=%1$L WHERE id=%2$L AND voided_at IS NULL$query$;
      WHEN 'ce5691bf0cca42060db8e88f2dca0fa35857e7531df069b7df7e6f43472f414c' THEN
        expected := 3; read_only := false; returns_rows := false;
        statement := $query$UPDATE orders SET status=%1$L WHERE id=%2$L AND status=%3$L$query$;
      WHEN 'de845ba7d0508b5a4a79eef4e9d1384b293fc73bece474bf689e3013d76fc984' THEN
        expected := 1; read_only := false; returns_rows := false;
        statement := $query$UPDATE products SET data=(data-'deleted') WHERE id=%1$L AND (data->>'deleted') IN ('1','true')$query$;
      ELSE RAISE EXCEPTION 'Operação não reconhecida';
    END CASE;
    IF jsonb_typeof(operation->'params') IS DISTINCT FROM 'array' OR jsonb_array_length(operation->'params') <> expected THEN
      RAISE EXCEPTION 'Argumentos inválidos';
    END IF;
    SELECT ARRAY(SELECT jsonb_array_elements_text(operation->'params')) INTO params;
    statement := format(statement, VARIADIC params);
    IF NOT read_only THEN PERFORM pg_advisory_xact_lock(1413567042); END IF;
    IF read_only OR returns_rows THEN
      IF returns_rows THEN
        EXECUTE 'WITH changed AS (' || statement || ') SELECT coalesce(jsonb_agg(changed), ''[]''::jsonb) FROM changed' INTO rows;
      ELSE
        EXECUTE 'SELECT coalesce(jsonb_agg(result), ''[]''::jsonb) FROM (' || statement || ') AS result' INTO rows;
      END IF;
      changed := CASE WHEN returns_rows THEN jsonb_array_length(rows) ELSE 0 END;
    ELSE
      EXECUTE statement;
      GET DIAGNOSTICS changed = ROW_COUNT;
      rows := '[]'::jsonb;
    END IF;
    results := results || jsonb_build_array(jsonb_build_object('results', rows, 'meta', jsonb_build_object('changes', changed)));
  END LOOP;
  RETURN results;
END;
$gateway$;
REVOKE ALL ON FUNCTION public.tavernaculo_database(jsonb) FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA tavernaculo TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA tavernaculo TO service_role;
GRANT EXECUTE ON FUNCTION public.tavernaculo_database(jsonb) TO service_role;
