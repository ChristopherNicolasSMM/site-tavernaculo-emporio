const orderId = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const validId = (value: unknown): value is string =>
  typeof value === 'string' && /^[\w-]{1,150}$/.test(value);
const reply = (status: number) => Response.json({ ok: status === 200 }, { status });

async function rpc(name: string, action: string, payload: object) {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const base = Deno.env.get('SUPABASE_URL');
  if (!key || !base) throw new Error('Missing database configuration');
  const response = await fetch(new URL('/rest/v1/rpc/' + name, base), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: 'Bearer ' + key },
    body: JSON.stringify({ action, payload }),
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error('Database request failed');
  return response.json();
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return reply(405);
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 50000) return reply(413);
    let notice;
    try { notice = JSON.parse(raw); } catch { return reply(400); }
    const id = notice?.order_nsu;
    const transaction = notice?.transaction_nsu;
    const slug = notice?.invoice_slug;
    const event = notice?.event ?? notice?.event_type;
    if (typeof id !== 'string' || !orderId.test(id)) return reply(400);
    if (event === 'refunded' || event === 'canceled') {
      const record = await rpc('tavernaculo_infinitepay_notice', event, {
        id, transaction: validId(transaction) ? transaction : ''
      });
      return reply(record.state === 'review' ? 200 : 404);
    }
    if (event != null && event !== 'paid') return reply(400);
    if (!validId(transaction) || !validId(slug)) return reply(400);
    const payment = await rpc('tavernaculo_infinitepay_notice','lookup',{id});
    if (!payment.handle) return reply(404);
    const check = await fetch('https://api.checkout.infinitepay.io/payment_check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: payment.handle, order_nsu: id, transaction_nsu: transaction, slug }),
      signal: AbortSignal.timeout(7000)
    });
    if (!check.ok) return reply(502);
    const result = await check.json();
    if (result.success !== true || result.paid !== true || result.amount !== payment.total ||
        !Number.isSafeInteger(result.paid_amount) || result.paid_amount < 100 ||
        !['pix','credit_card'].includes(result.capture_method)) return reply(409);
    const saved = await rpc('tavernaculo_infinitepay','confirm',{
      id, transaction, slug, paidCents: result.paid_amount, method: result.capture_method
    });
    return reply(['applied','review'].includes(saved.state) ? 200 : 409);
  } catch {
    return reply(503);
  }
});
