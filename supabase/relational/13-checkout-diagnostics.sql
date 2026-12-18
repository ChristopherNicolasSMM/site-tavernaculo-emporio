CREATE TABLE tavernaculo_next.checkout_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  order_id text,
  stage text NOT NULL,
  code text NOT NULL,
  provider_status integer
);
CREATE INDEX checkout_logs_created_at ON tavernaculo_next.checkout_logs(created_at);
ALTER TABLE tavernaculo_next.checkout_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON tavernaculo_next.checkout_logs FROM PUBLIC, anon, authenticated;
GRANT INSERT, SELECT ON tavernaculo_next.checkout_logs TO service_role;

CREATE FUNCTION public.tavernaculo_checkout_log(payload jsonb)
RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
  INSERT INTO tavernaculo_next.checkout_logs(order_id,stage,code,provider_status)
  VALUES (left(payload->>'orderId',36),left(payload->>'stage',40),
          left(payload->>'code',80),(payload->>'providerStatus')::integer)
  RETURNING id;
$$;
REVOKE ALL ON FUNCTION public.tavernaculo_checkout_log(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tavernaculo_checkout_log(jsonb) TO service_role;

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
SELECT cron.schedule('tavernaculo-checkout-log-retention','17 3 * * *',
  $$DELETE FROM tavernaculo_next.checkout_logs WHERE created_at < now() - interval '7 days'$$);
