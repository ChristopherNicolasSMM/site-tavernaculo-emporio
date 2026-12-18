-- Read only the payment state for the authenticated owner passed by the Worker.
CREATE FUNCTION public.tavernaculo_infinitepay_status(action text, payload jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
  SELECT jsonb_build_object(
    'id',o.id,'status',o.status,'total',o.total_cents,'items',v.data->'items',
    'paymentState',CASE
      WHEN o.status IN ('paid','preparing','ready','completed') THEN 'confirmed'
      WHEN p.reconciliation='review' THEN 'review'
      WHEN o.status='cancelled' THEN 'cancelled'
      WHEN p.expires_at<=now() THEN 'expired'
      ELSE 'verifying'
    END,
    'canRetry', o.status='pending' AND p.expires_at<=now()
      AND p.checkout_url IS NULL AND p.transaction_id IS NULL
      AND p.claim_until<=now() AND o.created_at+interval '23 hours 55 minutes'>now()
  )
  FROM tavernaculo_next.orders o
  JOIN tavernaculo_next.orders_api v ON v.id=o.id
  LEFT JOIN tavernaculo_next.infinitepay_payments p ON p.order_id=o.id
  WHERE action='status' AND o.id=payload->>'id' AND o.account_id=payload->>'owner';
$$;
REVOKE ALL ON FUNCTION public.tavernaculo_infinitepay_status(text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tavernaculo_infinitepay_status(text,jsonb) TO service_role;
