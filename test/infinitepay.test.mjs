import assert from 'node:assert/strict';
import test from 'node:test';
import { infinitePay } from '../worker/infinitepay.mjs';

const charge = { orderId: 'pedido-1', totalCents: 1800, expiresAt: Date.now() + 600_000 };
const transaction = { ...charge, slug: 'fatura-a', transactionId: 'transacao-a' };
function client(handler) {
  return infinitePay({ handle: '  $tavernaculo  ', apiKey: 'test-key',
    origin: 'https://store.example', webhookUrl: 'https://hooks.example/webhook-infinitepay', request: handler });
}

test('cobra o total do servidor e limita a validade e o uso do link', async () => {
  const provider = client(async (url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(url, 'https://api.checkout.infinitepay.io/links');
    assert.equal(options.headers['X-Api-Key'], 'test-key');
    assert.equal(body.items[0].price, 1800);
    assert.equal(body.handle, 'tavernaculo');
    assert.equal(options.redirect, 'manual');
    assert.equal(body.order_nsu, 'pedido-1');
    assert.deepEqual(body.webhook, {url:'https://hooks.example/webhook-infinitepay', events:['paid','refunded','canceled']});
    assert.equal(body.options.single_payment, true);
    assert.equal(Date.parse(body.options.valid_until), charge.expiresAt);
    return Response.json({ url: 'https://checkout.infinitepay.io/example' });
  });
  assert.equal(await provider.createLink(charge), 'https://checkout.infinitepay.io/example');
});

test('rejeita links externos e cobranças vencidas', async () => {
  const provider = client(async () => Response.json({ url: 'https://invalid.example/pay' }));
  await assert.rejects(provider.createLink(charge), {diagnosticCode:'unexpected_link_origin'});
  await assert.rejects(provider.createLink({ ...charge, expiresAt: 0 }), /validade futura/);
});

test('valida o valor original e mantém o valor pago separado', async () => {
  const provider = client(async (url, options) => {
    assert.equal(url, 'https://api.checkout.infinitepay.io/payment_check');
    assert.deepEqual(JSON.parse(options.body), {
      handle: 'tavernaculo', order_nsu: 'pedido-1', slug: 'fatura-a', transaction_nsu: 'transacao-a'
    });
    return Response.json({ success: true, paid: true, amount: 1800, paid_amount: 1850, capture_method: 'credit_card' });
  });
  assert.deepEqual(await provider.checkPayment(transaction), { paid: true, method: 'credit_card', paidCents: 1850 });
  await assert.rejects(provider.checkPayment({ ...transaction, totalCents: 2000 }), /divergentes/);
});

test('trata consulta sem aprovação e falha do provedor separadamente', async () => {
  assert.deepEqual(await client(async () => Response.json({ success: true, paid: false }))
    .checkPayment(transaction), { paid: false });
  await assert.rejects(client(async () => new Response(null, { status: 503 }))
    .checkPayment(transaction), {providerStatus:503,diagnosticCode:'provider_http_error'});
});
