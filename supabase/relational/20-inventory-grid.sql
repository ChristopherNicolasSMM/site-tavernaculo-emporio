CREATE INDEX stock_movements_recent_grid ON tavernaculo.stock_movements(created_at DESC,id DESC);

CREATE FUNCTION public.tavernaculo_inventory_grid(action text,payload jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE
  page_size constant integer := 25;
  page_offset bigint := (greatest(1,coalesce((payload->>'page')::integer,1))::bigint-1)*page_size;
  accents constant text := 'áàâãäéèêëíìîïóòôõöúùûüç';
  plain constant text := 'aaaaaeeeeiiiiooooouuuuc';
  words text[] := regexp_split_to_array(translate(lower(trim(coalesce(payload->>'search',''))),accents,plain),'[[:space:]]+');
  availability text := nullif(payload->>'status','');
  movement_kind text := nullif(payload->>'kind','');
  start_date timestamptz := nullif(payload->>'from','')::date::timestamp AT TIME ZONE 'America/Sao_Paulo';
  end_date timestamptz := (nullif(payload->>'to','')::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
  result jsonb;
BEGIN
  IF action='balances' THEN
    WITH filtered AS (
      SELECT b.product_id,b.quantity,b.reserved,b.available,p.name,p.deleted
      FROM tavernaculo.stock_balances b JOIN tavernaculo_next.products p ON p.id=b.product_id
      WHERE (availability IS NULL OR
        (availability='available' AND b.available>0) OR
        (availability='unavailable' AND b.available<=0) OR
        (availability='reserved' AND b.reserved>0))
      AND NOT EXISTS (SELECT FROM unnest(words) word WHERE strpos(
        translate(lower(concat_ws(' ',p.id,p.name,p.brand,p.category)),accents,plain),word)=0)
    )
    SELECT jsonb_build_object('total',(SELECT count(*) FROM filtered),'rows',
      coalesce((SELECT jsonb_agg(page ORDER BY page.name,page.product_id) FROM (
        SELECT * FROM filtered ORDER BY name,product_id LIMIT page_size OFFSET page_offset
      ) page),'[]'::jsonb)) INTO result;
  ELSIF action='movements' THEN
    WITH filtered AS (
      SELECT m.id,m.created_at,m.product_id,m.kind,m.quantity,m.reason,m.order_id,p.name
      FROM tavernaculo.stock_movements m JOIN tavernaculo_next.products p ON p.id=m.product_id
      WHERE (movement_kind IS NULL OR m.kind=movement_kind)
        AND (start_date IS NULL OR m.created_at>=start_date)
        AND (end_date IS NULL OR m.created_at<end_date)
        AND NOT EXISTS (SELECT FROM unnest(words) word WHERE strpos(
          translate(lower(concat_ws(' ',p.id,p.name,p.brand,p.category,m.reason,m.order_id)),accents,plain),word)=0)
    )
    SELECT jsonb_build_object('total',(SELECT count(*) FROM filtered),'rows',
      coalesce((SELECT jsonb_agg(page ORDER BY page.created_at DESC,page.id DESC) FROM (
        SELECT * FROM filtered ORDER BY created_at DESC,id DESC LIMIT page_size OFFSET page_offset
      ) page),'[]'::jsonb)) INTO result;
  ELSE
    RAISE EXCEPTION 'Consulta de estoque inválida';
  END IF;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.tavernaculo_inventory_grid(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tavernaculo_inventory_grid(text,jsonb) TO service_role;
