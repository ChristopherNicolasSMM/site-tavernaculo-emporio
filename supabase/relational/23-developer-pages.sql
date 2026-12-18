CREATE FUNCTION public.tavernaculo_developer_pages(action text,payload jsonb)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
  WITH directory AS (
    SELECT substr(d.id,length('custom_page_draft:')+1) AS slug,
      btrim(coalesce(nullif(substring(d.data->>'html' from '(?i)<title[^>]*>([^<]+)</title>'),''),
        substr(d.id,length('custom_page_draft:')+1))) AS title,
      d.data->>'updatedAt' AS updated_at,
      p.data->>'updatedAt' AS published_at
    FROM tavernaculo.settings d LEFT JOIN tavernaculo.settings p
      ON p.id='custom_page_public:'||substr(d.id,length('custom_page_draft:')+1)
    WHERE action='list' AND starts_with(d.id,'custom_page_draft:') AND d.data->>'html' IS NOT NULL
  ), filtered AS (
    SELECT * FROM directory
    WHERE (coalesce(payload->>'status','')='' OR (payload->>'status'='published' AND published_at IS NOT NULL)
      OR (payload->>'status'='draft' AND published_at IS NULL))
      AND strpos(lower(title||' '||slug),lower(coalesce(payload->>'q','')))>0
  ), bounds AS (
    SELECT count(*) AS total,least(greatest(1,(payload->>'page')::integer),greatest(1,(count(*)+19)/20)) AS page FROM filtered
  )
  SELECT jsonb_build_object('total',bounds.total,'page',bounds.page,'rows',coalesce((
    SELECT jsonb_agg(row_data ORDER BY title,slug) FROM (
      SELECT * FROM filtered ORDER BY title,slug LIMIT 20 OFFSET ((bounds.page-1)*20)
    ) row_data),'[]'::jsonb)) FROM bounds;
$$;
REVOKE ALL ON FUNCTION public.tavernaculo_developer_pages(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tavernaculo_developer_pages(text,jsonb) TO service_role;
