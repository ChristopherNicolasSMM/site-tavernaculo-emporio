CREATE TABLE tavernaculo_next.payment_admin_actions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id text NOT NULL REFERENCES tavernaculo_next.orders(id),
  actor_id text NOT NULL REFERENCES tavernaculo.accounts(id),
  action text NOT NULL CHECK (action IN ('test','sale','reviewed','reopened')),
  transaction_id text,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payment_admin_actions_order_idx ON tavernaculo_next.payment_admin_actions(order_id,id DESC);
ALTER TABLE tavernaculo_next.payment_admin_actions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON tavernaculo_next.payment_admin_actions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON tavernaculo_next.payment_admin_actions TO service_role;
GRANT USAGE ON SEQUENCE tavernaculo_next.payment_admin_actions_id_seq TO service_role;
GRANT SELECT ON tavernaculo_next.infinitepay_notices TO service_role;

-- The Worker checks the signed-in account. The RPC verifies the admin role again.
CREATE FUNCTION public.tavernaculo_admin_payments(action text, payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE
  actor text := payload->>'actor';
  order_key text := payload->>'id';
  term text := lower(coalesce(payload->>'search',''));
  filter text := coalesce(payload->>'filter','all');
  page_number integer := greatest(coalesce((payload->>'page')::integer,1),1);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM tavernaculo.accounts WHERE id=actor AND role='admin') THEN
    RAISE EXCEPTION 'Acesso de administrador necessário' USING ERRCODE='42501';
  END IF;
  IF action IN ('test','sale','reviewed','reopened') THEN
    INSERT INTO tavernaculo_next.payment_admin_actions(order_id,actor_id,action,transaction_id,note)
    VALUES (order_key,actor,action,
      (SELECT transaction_id FROM tavernaculo_next.infinitepay_payments WHERE order_id=order_key),
      left(coalesce(payload->>'note',''),500));
    RETURN '{"ok":true}';
  END IF;
  IF action<>'list' THEN RAISE EXCEPTION 'Operação de pagamentos inválida'; END IF;

  RETURN (
    WITH records AS (
      SELECT o.id,o.status AS order_status,o.created_at,o.total_cents,p.paid_cents,
        p.capture_method,p.transaction_id,p.invoice_slug,p.expires_at,r.received_at,
        coalesce(marker.action='test',false) AS is_test,
        coalesce(decision.action='reviewed'
          AND decision.created_at >= coalesce(notices.last_notice,'-infinity'::timestamptz)
          AND (p.reconciliation IS DISTINCT FROM 'review' OR p.transaction_id=decision.transaction_id),false) AS reviewed,
        coalesce(notices.events,'[]'::jsonb) AS notices,
        CASE WHEN p.reconciliation='review' OR notices.last_notice IS NOT NULL THEN 'review'
             WHEN p.reconciliation='applied' THEN 'paid'
             WHEN p.expires_at<=now() THEN 'expired'
             WHEN p.order_id IS NOT NULL THEN 'pending'
             ELSE 'unlinked' END AS payment_status,
        coalesce(history.events,'[]'::jsonb) AS history
      FROM tavernaculo_next.orders o
      LEFT JOIN tavernaculo_next.infinitepay_payments p ON p.order_id=o.id
      LEFT JOIN tavernaculo.receipts r ON r.order_id=o.id
      LEFT JOIN LATERAL (
        SELECT a.action FROM tavernaculo_next.payment_admin_actions a
        WHERE a.order_id=o.id AND a.action IN ('test','sale') ORDER BY id DESC LIMIT 1
      ) marker ON true
      LEFT JOIN LATERAL (
        SELECT a.action,a.created_at,a.transaction_id FROM tavernaculo_next.payment_admin_actions a
        WHERE a.order_id=o.id AND a.action IN ('reviewed','reopened') ORDER BY id DESC LIMIT 1
      ) decision ON true
      LEFT JOIN LATERAL (
        SELECT max(received_at) AS last_notice,
          jsonb_agg(jsonb_build_object('event',event,'transaction',transaction_id,'at',received_at) ORDER BY received_at DESC) AS events
        FROM tavernaculo_next.infinitepay_notices WHERE order_id=o.id
      ) notices ON true
      LEFT JOIN LATERAL (
        SELECT jsonb_agg(to_jsonb(items) ORDER BY id DESC) AS events FROM (
          SELECT a.id,a.action,a.note,a.actor_id,a.created_at FROM tavernaculo_next.payment_admin_actions a
          WHERE a.order_id=o.id ORDER BY id DESC LIMIT 10
        ) items
      ) history ON true
      WHERE term='' OR strpos(lower(o.id),term)>0 OR strpos(lower(coalesce(p.transaction_id,'')),term)>0
        OR strpos(lower(coalesce(p.invoice_slug,'')),term)>0
    ), matching AS (
      SELECT * FROM records
      WHERE filter='all' OR (filter='test' AND is_test)
        OR (filter='review' AND payment_status='review' AND NOT reviewed)
        OR (filter IN ('paid','pending','expired','unlinked') AND payment_status=filter)
    ), page_rows AS (
      SELECT * FROM matching ORDER BY created_at DESC,id DESC LIMIT 20 OFFSET (page_number::bigint-1)*20
    )
    SELECT jsonb_build_object('count',(SELECT count(*) FROM matching),
      'rows',coalesce((SELECT jsonb_agg(to_jsonb(page_rows) ORDER BY created_at DESC,id DESC) FROM page_rows),'[]'::jsonb))
  );
END;
$$;
REVOKE ALL ON FUNCTION public.tavernaculo_admin_payments(text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tavernaculo_admin_payments(text,jsonb) TO service_role;
