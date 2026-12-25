import { Env, Fail, secret } from './util';
import type { OrderRow } from './mail';

export type Mode = 'live' | 'demo' | 'sim';
/** Real money needs PAY_MODE "live". Anything else is Viva's demo, or a simulated page when there are no keys. */
export const mode = (env: Env): Mode => env.PAY_MODE === 'live' ? 'live' : env.VIVA_CLIENT_ID && env.VIVA_CLIENT_SECRET && env.VIVA_SOURCE ? 'demo' : 'sim';

const hosts = (env: Env) => mode(env) === 'live'
  ? { auth: 'https://accounts.vivapayments.com', api: 'https://api.vivapayments.com', web: 'https://www.vivapayments.com' }
  : { auth: 'https://demo-accounts.vivapayments.com', api: 'https://demo-api.vivapayments.com', web: 'https://demo.vivapayments.com' };

async function token(env: Env) {
  if (!env.VIVA_CLIENT_ID || !env.VIVA_CLIENT_SECRET || !env.VIVA_SOURCE) throw new Fail(503, 'pay');
  const r = await fetch(hosts(env).auth + '/connect/token', {
    method: 'POST', body: 'grant_type=client_credentials',
    headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + btoa(`${env.VIVA_CLIENT_ID}:${env.VIVA_CLIENT_SECRET}`) },
  });
  if (!r.ok) { console.error('viva token', r.status); throw new Fail(502, 'pay'); }
  return (await r.json<{ access_token: string }>()).access_token;
}
// Order codes have 16 digits, more than a JavaScript number holds safely, so they are read as text.
const code = (t: string) => t.match(/"orderCode"\s*:\s*"?(\d+)/i)?.[1];

/** Opens a payment and returns its reference and the page to send the customer to. */
export async function openPayment(env: Env, o: OrderRow, origin: string) {
  if (mode(env) === 'sim') { const ref = 'sim-' + secret(); return { ref, url: `${origin}/test-pay?ref=${ref}` }; }
  const r = await fetch(hosts(env).api + '/checkout/v2/orders', {
    method: 'POST', headers: { authorization: `Bearer ${await token(env)}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      amount: o.total_cents, customerTrns: `3D Ninja ${o.code}`, merchantTrns: o.code, sourceCode: env.VIVA_SOURCE, paymentTimeout: 1800,
      customer: { email: o.email, fullName: o.name, phone: o.phone, countryCode: 'GR', requestLang: o.lang === 'el' ? 'el-GR' : 'en-GB' },
    }),
  });
  const t = await r.text(), ref = code(t);
  if (!r.ok || !ref) { console.error('viva order', r.status, t.slice(0, 300)); throw new Fail(502, 'pay'); }
  return { ref, url: `${hosts(env).web}/web/checkout?ref=${ref}` };
}

/** Asks Viva itself about a transaction. Nothing that arrives through the browser or the webhook is trusted. */
export async function transaction(env: Env, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const r = await fetch(`${hosts(env).api}/checkout/v2/transactions/${id}`, { headers: { authorization: `Bearer ${await token(env)}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Fail(502, 'pay');
  const t = await r.text(), d = JSON.parse(t), ref = code(t);
  return ref ? { ref, paid: d.statusId === 'F' && String(d.currencyCode) === '978', cents: Math.round(d.amount * 100) } : null;
}

/** Viva checks the webhook address by asking it for this key. */
export async function webhookKey(env: Env) {
  if (!env.VIVA_MERCHANT_ID || !env.VIVA_API_KEY) throw new Fail(503, 'pay');
  const r = await fetch(hosts(env).web + '/api/messages/config/token', { headers: { authorization: 'Basic ' + btoa(`${env.VIVA_MERCHANT_ID}:${env.VIVA_API_KEY}`) } });
  if (!r.ok) throw new Fail(502, 'pay');
  return { Key: (await r.json<{ Key: string }>()).Key };
}
