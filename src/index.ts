import { DAY, Env, Fail, Lang, body, json } from './util';
import { shopScript } from './shop';
import { byLink, placeOrder, settle, startPayment, viewOrder } from './orders';
import { download, removeFile, upload } from './files';
import { askLogin, closeSession, login, me, withdraw } from './account';
import { admin, dump } from './admin';
import { Mode, paySetup, transaction, vivaFor, webhookKey } from './viva';
import { orderLink } from './mail';
import { productPage, simPage, sitemap } from './pages';

const go = (url: string) => new Response(null, { status: 303, headers: { location: url, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });

async function route(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url), origin = url.origin, M = req.method, path = url.pathname.split('/').slice(1), [a, b, c, d] = path;

  if (a === 'api') {
    if (b === 'viva' && c === 'webhook') {
      // Each Viva account has its own address, so a payment is always checked with the account it was made in.
      if (d && d !== 'live') throw new Fail(404, 'missing');
      const pay = await vivaFor(env, d ? 'live' : 'demo');
      if (M === 'GET') return json(await webhookKey(pay));
      if (M !== 'POST' || !pay.keys.client_id) throw new Fail(404, 'missing');
      const e = await body(req), id = String(e.EventData?.TransactionId ?? '');
      // The message only says which payment to look up. If Viva cannot be reached this fails and Viva tries again.
      const t = await transaction(pay, id);
      if (t?.paid) await settle(env, origin, { mode: pay.mode, ref: t.ref, txn: id, cents: t.cents });
      return json({ ok: true });
    }
    // Other sites cannot act on behalf of a visitor: changes must come from our own pages.
    if (M !== 'GET' && M !== 'HEAD' && req.headers.get('origin') !== origin) throw new Fail(403, 'origin');
    if (b === 'shop.js' && M === 'GET') return shopScript(env, await paySetup(env));
    if (b === 'admin') return admin(env, req, path.slice(2), origin);
    if (b === 'files' && M === 'POST') return upload(env, req, 'customer');
    if (b === 'login' && M === 'POST') return askLogin(env, req, origin);
    if (b === 'enter' && M === 'POST') return login(env, req);
    if (b === 'logout' && M === 'POST') return closeSession(env, req, 'customer');
    if (b === 'me' && M === 'GET') return me(env, req, origin);
    if (b === 'withdraw' && M === 'POST') return withdraw(env, req, origin);
    if (b === 'orders' && M === 'POST') {
      if (!c) return placeOrder(env, req, origin);
      const o = await byLink(env, req, c, (await body(req)).key);
      return d === 'pay' ? startPayment(env, o, origin) : viewOrder(env, o);
    }
    throw new Fail(404, 'missing');
  }

  // Viva sends the customer back here with the transaction (t). Only what Viva then tells us counts.
  if (a === 'pay' && M === 'GET') {
    const id = url.searchParams.get('t') || '', made = await env.DB.prepare('SELECT provider FROM payments WHERE ref=?').bind(url.searchParams.get('s') || '').first<{ provider: Mode }>();
    const pay = await vivaFor(env, made?.provider ?? (await paySetup(env)).mode), t = pay.keys.client_id && id ? await transaction(pay, id).catch(() => null) : null;
    if (t?.paid) { const o = await settle(env, origin, { mode: pay.mode, ref: t.ref, txn: id, cents: t.cents }); if (o) return go(orderLink(origin, o) + '&paid=1'); }
    return go(`${origin}/order?back=1`);
  }
  if (a === 'test-pay' && (await paySetup(env)).mode === 'sim') {
    const form = M === 'POST' ? await req.formData() : null, ref = String(form ? form.get('ref') : url.searchParams.get('ref'));
    const p = await env.DB.prepare("SELECT p.amount,o.code,o.token,o.lang FROM payments p JOIN orders o ON o.id=p.order_id WHERE p.ref=? AND p.provider='sim'").bind(ref).first<{ amount: number; code: string; token: string; lang: Lang }>();
    if (!p) throw new Fail(404, 'missing');
    if (!form) return simPage(ref, p.code, p.amount, p.lang);
    if (form.get('ok') === '1') await settle(env, origin, { mode: 'sim', ref, txn: ref, cents: p.amount });
    return go(`${orderLink(origin, p)}&${form.get('ok') === '1' ? 'paid' : 'back'}=1`);
  }
  if (a === 'media' && b && M === 'GET') return download(env, b, false);
  const en = a === 'en' && b === 'p', id = en ? c : a === 'p' ? b : '';
  if (id && M === 'GET') { const page = await productPage(env, id, en ? 'en' : 'el', origin, (await paySetup(env)).mode === 'live'); if (page) return page; }
  if (a === 'sitemap.xml') return sitemap(env, origin);
  if (a === 'robots.txt') return new Response((await paySetup(env)).mode === 'live' ? `User-agent: *\nDisallow: /admin\nDisallow: /order\nDisallow: /account\nSitemap: ${origin}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
  return env.ASSETS.fetch(req);
}

const HEAD: Record<string, string> = {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'x-frame-options': 'DENY', 'strict-transport-security': 'max-age=31536000',
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

export default {
  async fetch(req, env) {
    let r: Response;
    try { r = await route(req, env); } catch (e) {
      if (!(e instanceof Fail)) console.error(e);
      const f = e instanceof Fail ? e : new Fail(500, 'server');
      r = json({ error: f.code, ...f.more }, f.status);
    }
    r = new Response(r.body, r);
    for (const k in HEAD) if (!r.headers.has(k)) r.headers.set(k, HEAD[k]);
    return r;
  },

  /** Every night: clears what has expired. On Sundays it also keeps a copy of the data, the last eight. */
  async scheduled(event, env) {
    const now = event.scheduledTime;
    for (const f of (await env.DB.prepare("SELECT id FROM files WHERE purpose='customer' AND order_id IS NULL AND created<? LIMIT 200").bind(now - 3 * DAY).all<{ id: string }>()).results) await removeFile(env, f.id);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(now), env.DB.prepare('DELETE FROM logins WHERE expires<?').bind(now),
      env.DB.prepare('DELETE FROM rates WHERE win<?').bind(now - 2 * DAY), env.DB.prepare('DELETE FROM outbox WHERE created<?').bind(now - 180 * DAY), env.DB.prepare('DELETE FROM admin_log WHERE created<?').bind(now - 365 * DAY)]);
    if (new Date(now).getUTCDay() === 0) await env.FILES.put('backup/' + new Date(now).toISOString().slice(0, 10), await dump(env), { expirationTtl: 57 * 86400 });
  },
} satisfies ExportedHandler<Env>;
