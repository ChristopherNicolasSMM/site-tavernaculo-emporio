CREATE FUNCTION public.tavernaculo_admin_products(action text,payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE
  sku text := payload->>'id';
  words text[] := regexp_split_to_array(translate(lower(trim(coalesce(payload->>'q',''))),
    'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc'),'[[:space:]]+');
  state text := coalesce(payload->>'status','');
  result jsonb;
BEGIN
  IF action='options' THEN
    RETURN (SELECT coalesce(jsonb_agg(p ORDER BY name,id),'[]'::jsonb) FROM (
      SELECT id,name,brand,active FROM tavernaculo_next.products WHERE NOT deleted
    ) p);
  ELSIF action='detail' THEN
    RETURN (SELECT data FROM tavernaculo_next.catalog_api WHERE id=sku);
  ELSIF action='quick' THEN
    PERFORM pg_advisory_xact_lock(1413567042);
    UPDATE tavernaculo_next.products SET price_cents=(payload->>'price')::integer,
      promo_cents=(payload->>'promo')::integer, active=(payload->>'active')::boolean
    WHERE id=sku AND NOT deleted;
    IF NOT FOUND THEN RETURN '{"ok":false}'; END IF;
    PERFORM tavernaculo_next.copy_product_to_legacy(sku);
    RETURN '{"ok":true}';
  ELSIF action='list' THEN
    WITH filtered AS (
      SELECT p.id,p.name,p.brand,p.category,p.active,p.deleted,p.seasonal,p.price_cents AS price,p.promo_cents AS promo,
        (p.in_stock AND coalesce(b.available>0,true)) AS "inStock"
      FROM tavernaculo_next.products p LEFT JOIN tavernaculo.stock_balances b ON b.product_id=p.id
      WHERE (state IN ('all','deleted') OR NOT p.deleted)
        AND (state IN ('','all') OR (state='active' AND p.active) OR (state='hidden' AND NOT p.active)
          OR (state='out' AND (NOT p.in_stock OR b.available<=0)) OR (state='seasonal' AND p.seasonal)
          OR (state='deleted' AND p.deleted))
        AND (coalesce(payload->>'brand','')='' OR p.brand=payload->>'brand')
        AND (coalesce(payload->>'category','')='' OR p.category=payload->>'category')
        AND NOT EXISTS (SELECT FROM unnest(words) word WHERE strpos(
          translate(lower(concat_ws(' ',p.id,p.name,p.brand,p.category,p.style)),
            'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc'),word)=0)
    ), bounds AS (
      SELECT count(*) AS total,least(greatest(1,coalesce((payload->>'page')::integer,1)),
        greatest(1,(count(*)+11)/12)) AS page FROM filtered
    )
    SELECT jsonb_build_object('total',bounds.total,'page',bounds.page,'products',coalesce((
      SELECT jsonb_agg(product ORDER BY product.name,product.id) FROM (
        SELECT f.*, EXISTS (SELECT FROM tavernaculo_next.order_items WHERE product_id=f.id) AS "hasOrders"
        FROM filtered f ORDER BY name,id LIMIT 12 OFFSET ((bounds.page-1)*12)
      ) product),'[]'::jsonb)) INTO result FROM bounds;
    RETURN result;
  END IF;
  RAISE EXCEPTION 'Consulta de produtos inválida';
END;
$$;
REVOKE ALL ON FUNCTION public.tavernaculo_admin_products(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tavernaculo_admin_products(text,jsonb) TO service_role;
