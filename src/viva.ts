import { Env, Fail, secret } from './util';
import type { OrderRow } from './mail';

export type Mode = 'live' | 'demo' | 'sim';
type Keys = { client_id: string; client_secret: string; source: string; merchant_id: string; api_key: string };
export type Pay = { mode: Mode; keys: Keys };
const NONE: Keys = { client_id: '', client_secret: '', source: '', merchant_id: '', api_key: '' };

/** The Viva account for tests or for real money, whichever is in use now. */
export async function vivaFor(env: Env, mode: Mode): Promise<Pay> {
  return { mode, keys: mode !== 'sim' && await env.DB.prepare('SELECT * FROM viva WHERE mode=?').bind(mode).first<Keys>() || NONE };
}
/** How payments work right now. Tests use Viva's demo, or a simulated page until it is connected. Real money never does. */
export async function paySetup(env: Env) {
  const p = (await env.DB.prepare("SELECT active,live,EXISTS(SELECT 1 FROM viva WHERE mode='demo') demo FROM pay WHERE id=1").first<{ active: number; live: number; demo: number }>())!;
  return { on: !!p.active, mode: (p.live ? 'live' : p.demo ? 'demo' : 'sim') as Mode };
}

const hosts = (mode: Mode) => mode === 'live'
  ? { auth: 'https://accounts.vivapayments.com', api: 'https://api.vivapayments.com', web: 'https://www.vivapayments.com' }
  : { auth: 'https://demo-accounts.vivapayments.com', api: 'https://demo-api.vivapayments.com', web: 'https://demo.vivapayments.com' };

const call = (u: string, o: RequestInit) => fetch(u, o).catch(e => { console.error('viva', e); throw new Fail(502, 'pay'); });

/** Signs in to Viva. Also shows whether the keys are right. */
export async function token({ mode, keys }: Pay) {
  if (!keys.client_id || !keys.client_secret || !keys.source) throw new Fail(503, 'pay');
  const r = await call(hosts(mode).auth + '/connect/token', {
    method: 'POST', body: 'grant_type=client_credentials',
    headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + btoa(`${keys.client_id}:${keys.client_secret}`) },
  });
  if (!r.ok) { console.error('viva token', r.status); throw new Fail(502, r.status === 400 || r.status === 401 ? 'keys' : 'pay'); }
  return (await r.json<{ access_token: string }>()).access_token;
}
// Order codes have 16 digits, more than a JavaScript number holds safely, so they are read as text.
const code = (t: string) => t.match(/"orderCode"\s*:\s*"?(\d+)/i)?.[1];

/** Opens a payment and returns its reference and the page to send the customer to. */
export async function openPayment(p: Pay, o: OrderRow, origin: string) {
  if (p.mode === 'sim') { const ref = 'sim-' + secret(); return { ref, url: `${origin}/test-pay?ref=${ref}` }; }
  const r = await call(hosts(p.mode).api + '/checkout/v2/orders', {
    method: 'POST', headers: { authorization: `Bearer ${await token(p)}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      amount: o.total_cents, customerTrns: `3D Ninja ${o.code}`, merchantTrns: o.code, sourceCode: p.keys.source, paymentTimeout: 1800,
      customer: { email: o.email, fullName: o.name, phone: o.phone, countryCode: 'GR', requestLang: o.lang === 'el' ? 'el-GR' : 'en-GB' },
    }),
  });
  const t = await r.text(), ref = code(t);
  if (!r.ok || !ref) { console.error('viva order', r.status, t.slice(0, 300)); throw new Fail(502, 'pay'); }
  return { ref, url: `${hosts(p.mode).web}/web/checkout?ref=${ref}` };
}

/** Asks Viva itself about a transaction. Nothing that arrives through the browser or the webhook is trusted. */
export async function transaction(p: Pay, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const r = await call(`${hosts(p.mode).api}/checkout/v2/transactions/${id}`, { headers: { authorization: `Bearer ${await token(p)}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Fail(502, 'pay');
  const t = await r.text(), d = JSON.parse(t), ref = code(t);
  return ref ? { ref, paid: d.statusId === 'F' && String(d.currencyCode) === '978', cents: Math.round(d.amount * 100) } : null;
}

/** Viva checks the webhook address by asking it for this key. */
export async function webhookKey(p: Pay) {
  if (!p.keys.merchant_id || !p.keys.api_key) throw new Fail(503, 'pay');
  const r = await call(hosts(p.mode).web + '/api/messages/config/token', { headers: { authorization: 'Basic ' + btoa(`${p.keys.merchant_id}:${p.keys.api_key}`) } });
  if (!r.ok) throw new Fail(502, 'pay');
  return { Key: (await r.json<{ Key: string }>()).Key };
}
