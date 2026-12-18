const endpoint = 'https://api.checkout.infinitepay.io';

export function infinitePay({ handle, apiKey, origin, webhookUrl, request = fetch }) {
  handle=handle?.trim().replace(/^[$*]+/,'');
  apiKey=apiKey?.trim();
  if (!handle || !apiKey) throw new Error('Configure a conta e a chave da InfinitePay.');
  const site = new URL(origin);
  if (site.protocol !== 'https:') throw new Error('O checkout exige um endereço HTTPS.');

  const webhook = new URL(webhookUrl);
  if (webhook.protocol !== 'https:' || webhook.username || webhook.password) {
    throw new Error('O webhook exige um endereço HTTPS.');
  }

  async function post(path, body) {
    let response;
    try {
      response = await request(endpoint + path, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey },
      body: JSON.stringify({ handle, ...body }),
      signal: AbortSignal.timeout(8000)
      });
    } catch (error) {
      const diagnosticCode=error.name==='TimeoutError'?'provider_timeout':'provider_transport_error';
      throw Object.assign(new Error('A requisição ao provedor não teve resposta HTTP.'),{diagnosticCode});
    }
    const result=await response.json().catch(()=>null);
    if (!response.ok) {
      const code=result?.code;
      const error=new Error('A InfinitePay recusou a solicitação.');
      error.providerStatus=response.status;
      error.diagnosticCode=typeof code==='string' && /^[a-z][a-z_]{2,70}$/.test(code)
        ? code : 'provider_http_error';
      throw error;
    }
    return result;
  }

  return {
    async createLink({ orderId, totalCents, expiresAt }) {
      if (!orderId || !Number.isSafeInteger(totalCents) || totalCents < 100) {
        throw new Error('Pedido inválido para cobrança.');
      }
      if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
        throw new Error('A cobrança exige uma validade futura.');
      }
      const result = await post('/links', {
        order_nsu: orderId,
        items: [{ description: 'Pedido Tavernáculo ' + orderId, quantity: 1, price: totalCents }],
        redirect_url: new URL('/pagamento', site).href,
        webhook: { url: webhookUrl, events: ['paid','refunded','canceled'] },
        options: {
          single_payment: true,
          valid_until: new Date(expiresAt).toISOString(),
          payment_methods_enabled: ['credit_card','pix']
        }
      });
      let url;
      try { url=new URL(result?.url); } catch {
        throw Object.assign(new Error('Resposta sem link de checkout.'),{diagnosticCode:'invalid_link_response'});
      }
      if (url.origin !== 'https://checkout.infinitepay.io' &&
          url.origin !== 'https://pay.infinitepay.io' &&
          url.origin !== 'https://buy.infinitepay.io') {
        throw Object.assign(new Error('Endereço de checkout inesperado.'),{diagnosticCode:'unexpected_link_origin'});
      }
      if (url.username || url.password) throw new Error('Endereço de pagamento inválido.');
      return url.href;
    },

    async checkPayment({ orderId, totalCents, slug, transactionId }) {
      if (!orderId || !slug || !transactionId || !Number.isSafeInteger(totalCents) || totalCents < 100) {
        throw new Error('Dados insuficientes para conferir o pagamento.');
      }
      const data = await post('/payment_check', {
        order_nsu: orderId,
        slug,
        transaction_nsu: transactionId
      });
      if (data.success !== true || data.paid !== true) return { paid: false };
      if (data.amount !== totalCents || !Number.isSafeInteger(data.paid_amount) || data.paid_amount < 100) {
        throw new Error('Valores da cobrança divergentes do pedido.');
      }
      if (!['pix', 'credit_card'].includes(data.capture_method)) {
        throw new Error('Meio de pagamento inesperado.');
      }
      return { paid: true, method: data.capture_method, paidCents: data.paid_amount };
    }
  };
}
