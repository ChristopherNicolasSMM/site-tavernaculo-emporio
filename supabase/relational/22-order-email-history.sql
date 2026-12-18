CREATE INDEX order_email_history_recent ON tavernaculo_next.order_email_queue(created_at DESC,order_id,event);

CREATE FUNCTION public.tavernaculo_order_email_history(action text,payload jsonb)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
  WITH filtered AS (
    SELECT order_id,event,created_at,attempts,next_attempt_at,finished_at,last_error,provider_id,
      CASE WHEN provider_id IS NOT NULL THEN 'accepted'
        WHEN finished_at IS NOT NULL THEN 'failed'
        WHEN attempts>0 THEN 'retry'
        ELSE 'pending' END AS status
    FROM tavernaculo_next.order_email_queue
    WHERE action='list'
      AND (coalesce(payload->>'event','')='' OR event=payload->>'event')
      AND (coalesce(payload->>'order','')='' OR strpos(lower(order_id),lower(payload->>'order'))>0)
      AND (nullif(payload->>'from','') IS NULL OR created_at>=((payload->>'from')::date::timestamp AT TIME ZONE 'America/Sao_Paulo'))
      AND (nullif(payload->>'to','') IS NULL OR created_at<(((payload->>'to')::date+1)::timestamp AT TIME ZONE 'America/Sao_Paulo'))
  ), matching AS (
    SELECT * FROM filtered WHERE coalesce(payload->>'status','')='' OR status=payload->>'status'
  ), bounds AS (
    SELECT count(*) AS total,least(greatest(1,(payload->>'page')::integer),greatest(1,(count(*)+24)/25)) AS page FROM matching
  )
  SELECT jsonb_build_object('total',bounds.total,'page',bounds.page,'rows',coalesce((
    SELECT jsonb_agg(row_data ORDER BY created_at DESC,order_id,event) FROM (
      SELECT * FROM matching ORDER BY created_at DESC,order_id,event LIMIT 25 OFFSET ((bounds.page-1)*25)
    ) row_data),'[]'::jsonb)) FROM bounds;
$$;
REVOKE ALL ON FUNCTION public.tavernaculo_order_email_history(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tavernaculo_order_email_history(text,jsonb) TO service_role;
