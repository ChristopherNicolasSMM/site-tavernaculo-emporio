-- Apply after the relational checkout migrations.
CREATE TABLE tavernaculo_next.infinitepay_payments (
  order_id text PRIMARY KEY REFERENCES tavernaculo_next.orders(id),
  total_cents integer NOT NULL CHECK (total_cents >= 100),
  expires_at timestamptz NOT NULL,
  claim_until timestamptz NOT NULL,
  checkout_url text,
  transaction_id text UNIQUE,
  invoice_slug text,
  paid_cents integer,
  capture_method text,
  reconciliation text CHECK (reconciliation IN ('applied','review'))
);
ALTER TABLE tavernaculo_next.infinitepay_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON tavernaculo_next.infinitepay_payments FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON tavernaculo_next.infinitepay_payments TO service_role;

CREATE FUNCTION public.tavernaculo_infinitepay(action text, payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE
  order_key text := payload->>'id';
  purchase tavernaculo_next.orders%ROWTYPE;
  payment tavernaculo_next.infinitepay_payments%ROWTYPE;
  expiry timestamptz;
  outcome text := 'review';
BEGIN
  PERFORM pg_advisory_xact_lock(1413567042);
  SELECT * INTO purchase FROM tavernaculo_next.orders WHERE id=order_key;
  IF NOT FOUND THEN RETURN '{"state":"missing"}'; END IF;
  SELECT * INTO payment FROM tavernaculo_next.infinitepay_payments WHERE order_id=order_key;

  IF action='claim' THEN
    IF purchase.account_id IS DISTINCT FROM payload->>'owner' THEN RETURN '{"state":"missing"}'; END IF;
    IF purchase.status<>'pending' OR payment.transaction_id IS NOT NULL OR purchase.total_cents<100 THEN
      RETURN '{"state":"unavailable"}';
    END IF;
    -- Leave time for a notification to arrive before the 24-hour stock reservation expires.
    expiry:=coalesce(payment.expires_at, least(now()+interval '30 minutes', purchase.created_at+interval '23 hours 55 minutes'));
    IF expiry<=now() THEN RETURN '{"state":"expired"}'; END IF;
    IF payment.checkout_url IS NOT NULL THEN RETURN jsonb_build_object('state','ready','url',payment.checkout_url); END IF;
    IF payment.claim_until>now() THEN RETURN '{"state":"busy"}'; END IF;
    INSERT INTO tavernaculo_next.infinitepay_payments(order_id,total_cents,expires_at,claim_until)
    VALUES (order_key,purchase.total_cents,expiry,now()+interval '30 seconds')
    ON CONFLICT (order_id) DO UPDATE SET claim_until=excluded.claim_until;
    RETURN jsonb_build_object('state','claimed','total',purchase.total_cents,'expiresAt',expiry);
  ELSIF action='link' THEN
    UPDATE tavernaculo_next.infinitepay_payments SET checkout_url=coalesce(checkout_url,payload->>'url')
    WHERE order_id=order_key RETURNING * INTO payment;
    RETURN jsonb_build_object('state','ready','url',payment.checkout_url);
  ELSIF action='lookup' THEN
    IF payment.order_id IS NULL THEN RETURN '{"state":"missing"}'; END IF;
    RETURN jsonb_build_object('state','known','total',payment.total_cents);
  ELSIF action='confirm' THEN
    IF payment.order_id IS NULL THEN RETURN '{"state":"missing"}'; END IF;
    IF payment.transaction_id IS NOT NULL THEN
      IF payment.transaction_id=payload->>'transaction' THEN RETURN jsonb_build_object('state',payment.reconciliation); END IF;
      RETURN '{"state":"conflict"}';
    END IF;
    BEGIN
      IF tavernaculo_next.change_order_status('paid',order_key,'pending')=1 THEN outcome:='applied'; END IF;
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM<>'stock_expired' THEN RAISE; END IF;
    END;
    UPDATE tavernaculo_next.infinitepay_payments
    SET transaction_id=payload->>'transaction', invoice_slug=payload->>'slug',
        paid_cents=(payload->>'paidCents')::integer, capture_method=payload->>'method', reconciliation=outcome
    WHERE order_id=order_key;
    RETURN jsonb_build_object('state',outcome);
  END IF;
  RAISE EXCEPTION 'Operação InfinitePay inválida';
END;
$$;
REVOKE ALL ON FUNCTION public.tavernaculo_infinitepay(text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tavernaculo_infinitepay(text,jsonb) TO service_role;
