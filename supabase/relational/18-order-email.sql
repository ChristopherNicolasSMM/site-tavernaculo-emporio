CREATE TABLE tavernaculo_next.order_email_queue (
  order_id text NOT NULL REFERENCES tavernaculo_next.orders(id),
  event text NOT NULL CHECK (event IN ('order-received','payment-confirmed')),
  recipient text NOT NULL,
  total_cents integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  first_attempt_at timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  provider_id text,
  finished_at timestamptz,
  last_error text,
  PRIMARY KEY (order_id,event)
);
ALTER TABLE tavernaculo_next.order_email_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON tavernaculo_next.order_email_queue FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON tavernaculo_next.order_email_queue TO service_role;
CREATE INDEX order_email_due ON tavernaculo_next.order_email_queue(next_attempt_at) WHERE finished_at IS NULL;

CREATE FUNCTION tavernaculo_next.queue_order_email()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE event_name text;
BEGIN
  IF current_setting('tavernaculo.restore',true)='on' THEN RETURN NEW; END IF;
  IF TG_OP='INSERT' THEN
    event_name:='order-received';
  ELSIF OLD.status='pending' AND NEW.status='paid' THEN
    event_name:='payment-confirmed';
  ELSE
    RETURN NEW;
  END IF;
  INSERT INTO tavernaculo_next.order_email_queue(order_id,event,recipient,total_cents)
    SELECT NEW.id,event_name,a.email,NEW.total_cents FROM tavernaculo.accounts a
    WHERE a.id=NEW.account_id AND a.email LIKE '_%@_%'
    ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER queue_order_email AFTER INSERT OR UPDATE OF status ON tavernaculo_next.orders
FOR EACH ROW EXECUTE FUNCTION tavernaculo_next.queue_order_email();

CREATE FUNCTION public.tavernaculo_order_email(action text,payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE jobs jsonb;
BEGIN
  IF action='claim' THEN
    UPDATE tavernaculo_next.order_email_queue SET finished_at=now(),
      last_error=coalesce(last_error,'retry_window_exhausted')
    WHERE finished_at IS NULL AND first_attempt_at <= now()-interval '23 hours'
      AND next_attempt_at<=now();
    WITH due AS (
      SELECT order_id,event FROM tavernaculo_next.order_email_queue
      WHERE finished_at IS NULL AND next_attempt_at<=now()
      ORDER BY next_attempt_at,event LIMIT 5 FOR UPDATE SKIP LOCKED
    ), claimed AS (
      UPDATE tavernaculo_next.order_email_queue q SET attempts=q.attempts+1,
        first_attempt_at=coalesce(q.first_attempt_at,now()), next_attempt_at=now()+interval '2 minutes'
      FROM due WHERE q.order_id=due.order_id AND q.event=due.event RETURNING q.*
    ) SELECT coalesce(jsonb_agg(claimed),'[]'::jsonb) INTO jobs FROM claimed;
    RETURN jobs;
  ELSIF action='settle' THEN
    UPDATE tavernaculo_next.order_email_queue SET
      provider_id=payload->>'providerId', last_error=payload->>'error',
      finished_at=CASE WHEN payload ? 'providerId' OR payload->>'retry'='false' OR attempts>=8 THEN now() END,
      next_attempt_at=now()+make_interval(mins=>least(360,5*(2^least(attempts-1,7))::integer))
    WHERE order_id=payload->>'orderId' AND event=payload->>'event'
      AND attempts=(payload->>'attempt')::integer AND finished_at IS NULL;
    RETURN to_jsonb(FOUND);
  END IF;
  RAISE EXCEPTION 'Operação da fila de e-mail inválida';
END;
$$;
REVOKE ALL ON FUNCTION public.tavernaculo_order_email(text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tavernaculo_order_email(text,jsonb) TO service_role;
