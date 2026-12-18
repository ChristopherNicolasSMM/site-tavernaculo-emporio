-- One PostgreSQL snapshot covers orders, financial records and payment audit data.
CREATE FUNCTION public.tavernaculo_relational_backup(action text, payload jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
      SELECT jsonb_build_object(
        'products', COALESCE((SELECT jsonb_agg(p) FROM tavernaculo_next.catalog_api p), '[]'::jsonb),
        'settings', COALESCE((SELECT jsonb_agg(s) FROM tavernaculo.settings s), '[]'::jsonb),
        'orders', COALESCE((SELECT jsonb_agg(o) FROM tavernaculo_next.orders_api o), '[]'::jsonb),
        'accounts', COALESCE((SELECT jsonb_agg(a) FROM tavernaculo.accounts a), '[]'::jsonb),
        'coupons', COALESCE((SELECT jsonb_agg(c) FROM tavernaculo.coupons c), '[]'::jsonb),
        'email_identities', COALESCE((SELECT jsonb_agg(e) FROM tavernaculo.email_identities e), '[]'::jsonb),
        'account_restrictions', COALESCE((SELECT jsonb_agg(r) FROM tavernaculo.account_restrictions r), '[]'::jsonb),
        'inventory', COALESCE((SELECT jsonb_agg(i) FROM tavernaculo.inventory i), '[]'::jsonb),
        'stock_reservations', COALESCE((SELECT jsonb_agg(r) FROM tavernaculo.stock_reservations r), '[]'::jsonb),
        'stock_movements', COALESCE((SELECT jsonb_agg(m) FROM tavernaculo.stock_movements m), '[]'::jsonb),
        'receipts', COALESCE((SELECT jsonb_agg(r) FROM tavernaculo.receipts r), '[]'::jsonb),
        'finance_entries', COALESCE((SELECT jsonb_agg(f) FROM tavernaculo.finance_entries f), '[]'::jsonb),
        'infinitepay_payments', COALESCE((SELECT jsonb_agg(p) FROM tavernaculo_next.infinitepay_payments p), '[]'::jsonb),
        'infinitepay_notices', COALESCE((SELECT jsonb_agg(n) FROM tavernaculo_next.infinitepay_notices n), '[]'::jsonb),
        'payment_admin_actions', COALESCE((SELECT jsonb_agg(a) FROM tavernaculo_next.payment_admin_actions a), '[]'::jsonb)
      )
  WHERE action='export';
$$;
REVOKE ALL ON FUNCTION public.tavernaculo_relational_backup(text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tavernaculo_relational_backup(text,jsonb) TO service_role;
