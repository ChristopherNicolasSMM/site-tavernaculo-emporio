ALTER TABLE tavernaculo_next.infinitepay_payments ADD COLUMN merchant_handle text;

CREATE TABLE tavernaculo_next.infinitepay_notices (
  order_id text REFERENCES tavernaculo_next.infinitepay_payments(order_id),
  event text CHECK (event IN ('refunded','canceled')),
  transaction_id text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (order_id,event,transaction_id)
);
ALTER TABLE tavernaculo_next.infinitepay_notices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON tavernaculo_next.infinitepay_notices FROM PUBLIC, anon, authenticated;
GRANT INSERT ON tavernaculo_next.infinitepay_notices TO service_role;
GRANT SELECT (merchant_handle) ON tavernaculo_next.infinitepay_payments TO service_role;

CREATE FUNCTION public.tavernaculo_infinitepay_notice(action text, payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE
  payment tavernaculo_next.infinitepay_payments%ROWTYPE;
BEGIN
  SELECT * INTO payment FROM tavernaculo_next.infinitepay_payments WHERE order_id=payload->>'id';
  IF NOT FOUND THEN RETURN '{"state":"missing"}'; END IF;
  IF action='bind' THEN
    UPDATE tavernaculo_next.infinitepay_payments
      SET merchant_handle=coalesce(merchant_handle,payload->>'handle')
      WHERE order_id=payment.order_id RETURNING * INTO payment;
    IF payment.merchant_handle IS DISTINCT FROM payload->>'handle' THEN
      RAISE EXCEPTION 'Conta InfinitePay divergente da cobrança';
    END IF;
    RETURN '{"state":"bound"}';
  ELSIF action='lookup' THEN
    RETURN jsonb_build_object('handle',payment.merchant_handle,'total',payment.total_cents);
  ELSIF action IN ('refunded','canceled') THEN
    INSERT INTO tavernaculo_next.infinitepay_notices (order_id,event,transaction_id)
    VALUES (payment.order_id,action,coalesce(payload->>'transaction',''))
    ON CONFLICT DO NOTHING;
    RETURN '{"state":"review"}';
  END IF;
  RAISE EXCEPTION 'Evento InfinitePay inválido';
END;
$$;
REVOKE ALL ON FUNCTION public.tavernaculo_infinitepay_notice(text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tavernaculo_infinitepay_notice(text,jsonb) TO service_role;
