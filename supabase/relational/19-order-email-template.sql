ALTER TABLE tavernaculo_next.order_email_queue ADD COLUMN template jsonb;

-- Freeze the published template when the event joins the queue so a retry keeps the same payload.
CREATE FUNCTION tavernaculo_next.snapshot_order_email_template()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  SELECT s.data::jsonb INTO NEW.template FROM tavernaculo.settings s
  WHERE s.id='order_email_published:'||NEW.event;
  RETURN NEW;
END;
$$;

CREATE TRIGGER snapshot_order_email_template
BEFORE INSERT ON tavernaculo_next.order_email_queue
FOR EACH ROW EXECUTE FUNCTION tavernaculo_next.snapshot_order_email_template();
