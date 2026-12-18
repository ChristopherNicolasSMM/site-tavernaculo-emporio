CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
SELECT cron.schedule('tavernaculo-checkout-log-retention','17 3 * * *',
  $$DELETE FROM tavernaculo_next.checkout_logs WHERE created_at < now() - interval '7 days'$$);
