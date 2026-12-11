CREATE TABLE tavernaculo.receipts (
  order_id text PRIMARY KEY REFERENCES tavernaculo.orders(id),
  received_at timestamptz NOT NULL DEFAULT now(),
  gross integer NOT NULL CHECK (gross >= 0),
  discount integer NOT NULL CHECK (discount >= 0),
  freight integer NOT NULL CHECK (freight >= 0),
  received integer NOT NULL CHECK (received >= 0),
  cost numeric NOT NULL CHECK (cost >= 0),
  cost_complete boolean NOT NULL,
  CHECK (received=gross-discount+freight)
);
CREATE INDEX receipts_received_at ON tavernaculo.receipts(received_at);

CREATE TABLE tavernaculo.finance_entries (
  id text PRIMARY KEY,
  category text NOT NULL CHECK (category IN ('fee','expense','tax','refund')),
  day date NOT NULL,
  amount integer NOT NULL CHECK (amount > 0),
  description text NOT NULL,
  author_id text NOT NULL REFERENCES tavernaculo.accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  voided_by text REFERENCES tavernaculo.accounts(id)
);
CREATE INDEX finance_entries_day ON tavernaculo.finance_entries(day);
ALTER TABLE tavernaculo.receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE tavernaculo.finance_entries ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON tavernaculo.receipts TO service_role;
GRANT SELECT, INSERT, UPDATE ON tavernaculo.finance_entries TO service_role;

CREATE FUNCTION tavernaculo.record_receipt() RETURNS trigger
LANGUAGE plpgsql SET search_path=tavernaculo,pg_catalog AS $$
DECLARE
  discounts integer:=coalesce((NEW.data->'discount'->>'amount')::integer,0);
  delivery integer:=coalesce((NEW.data->'freight'->>'fee')::integer,0);
  paid integer:=(NEW.data->>'total')::integer;
  recorded_cost numeric;
  missing_cost boolean;
BEGIN
  SELECT coalesce(sum(-m.quantity*m.unit_cost),0) INTO recorded_cost
  FROM stock_movements m WHERE m.order_id=NEW.id AND m.kind='sale';

  SELECT EXISTS (
    SELECT 1 FROM jsonb_array_elements(NEW.data->'items') item
    LEFT JOIN stock_movements m ON m.order_id=NEW.id AND m.kind='sale' AND m.product_id=item.value->>'id'
    WHERE m.id IS NULL OR m.unit_cost IS NULL OR m.unit_cost=0
  ) INTO missing_cost;

  INSERT INTO receipts (order_id,gross,discount,freight,received,cost,cost_complete)
    VALUES (NEW.id,paid+discounts-delivery,discounts,delivery,paid,recorded_cost,NOT missing_cost)
    ON CONFLICT (order_id) DO NOTHING;
  RETURN NEW;
END;
$$;
-- PostgreSQL executes same-event triggers in name order, after reserve_inventory.
CREATE TRIGGER zz_record_receipt AFTER UPDATE OF status ON tavernaculo.orders
FOR EACH ROW WHEN (OLD.status='pending' AND NEW.status='paid')
EXECUTE FUNCTION tavernaculo.record_receipt();
