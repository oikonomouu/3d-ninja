// Runs the real Worker in Cloudflare's local runtime, with Viva replaced by a stand-in.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { Miniflare, Response } from 'miniflare';

const HOST = 'https://shop.test', PASS = 'a-long-test-password';
let demo, sim, viva = new Map(), made = [], nextCode = 9900000000000001n;

async function outbound(req) {
  const u = new URL(req.url);
  if (u.pathname === '/connect/token') return req.headers.get('authorization') === 'Basic ' + btoa('id:secret') ? Response.json({ access_token: 'tok' }) : new Response('', { status: 401 });
  if (u.pathname === '/checkout/v2/orders') { const b = await req.json(), ref = String(nextCode++); made.push({ host: u.host, ref, ...b }); return new Response(`{"orderCode":${ref}}`); }
  if (u.pathname.startsWith('/checkout/v2/transactions/')) { const t = viva.get(u.pathname.split('/').pop()); return t ? new Response(`{"orderCode":${t.ref},"statusId":"${t.status}","currencyCode":"978","amount":${t.amount}}`) : new Response('', { status: 404 }); }
  if (u.pathname === '/api/messages/config/token') return Response.json({ Key: 'VERIFYKEY' });
  return new Response('', { status: 599 });
}
async function shop(bindings, keys = {}) {
  const mf = new Miniflare({ workers: [{ name: 'shop', modules: true, scriptPath: 'dist/index.js', compatibilityDate: '2026-08-01', d1Databases: ['DB'], kvNamespaces: ['FILES'], bindings: { ADMIN_PASSWORD: PASS, ...bindings }, serviceBindings: { ASSETS: () => new Response('asset') }, outboundService: outbound }] });
  const db = await mf.getD1Database('DB');
  for (const f of fs.readdirSync('migrations').sort()) for (const q of fs.readFileSync('migrations/' + f, 'utf8').replace(/^--.*$/gm, '').split(/;\s*\n/)) if (q.trim()) await db.prepare(q).run();
  for (const m in keys) await db.prepare('INSERT INTO viva VALUES(?,?,?,?,?,?)').bind(m, ...keys[m]).run();
  let ip = 1;
  const call = async (path, data, o = {}) => {
    const r = await mf.dispatchFetch(HOST + path, { method: o.method || (data === undefined ? 'GET' : 'POST'), redirect: 'manual', body: data === undefined ? undefined : typeof data === 'string' || data instanceof Uint8Array || data instanceof FormData ? data : JSON.stringify(data), headers: { origin: HOST, ...(data instanceof Uint8Array ? { 'content-length': String(data.length) } : {}), 'cf-connecting-ip': o.ip || '10.0.0.' + ip++, ...(o.cookie ? { cookie: o.cookie } : {}), ...o.headers } });
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* not JSON */ }
    return { status: r.status, j, t, h: r.headers };
  };
  return { mf, db, call };
}
before(async () => {
  execSync('npx wrangler deploy --dry-run --outdir dist', { stdio: 'pipe' });
  demo = await shop({}, { demo: ['id', 'secret', '1234', 'm', 'k'] });
  sim = await shop({});
});
after(async () => { await demo?.mf.dispose(); await sim?.mf.dispose(); });

const who = { name: 'Δοκιμή Δοκιμίδη', mail: 'a@example.com', tel: '6900000000', addr: 'Οδός 1', city: 'Αθήνα', zip: '10000' };
const vase = { kind: 'item', id: 'vase', mat: 'PLA', c1: 2, c2: null, s: 1, n: 1 };
const key = () => crypto.randomUUID();
let nth = 0;
const order = (o = {}) => ({ lang: 'el', who: { ...who, mail: `c${nth++}@example.com` }, ship: 'home', total: 2340, terms: true, items: [vase], idem: key(), ...o });
const place = async (s, o) => { const r = await s.call('/api/orders', order(o)); assert.equal(r.status, 200, r.t); return { ...r.j, k: new URL(r.j.link).searchParams.get('k') }; };
const admin = async s => (await s.call('/api/admin/login', { password: PASS })).h.get('set-cookie').split(';')[0];

test('the server sets the price', async () => {
  for (const o of [{ total: 1 }, { total: 2339 }, { items: [{ ...vase, price: 1, unit: 1 }], total: 351 }]) { const r = await demo.call('/api/orders', order(o)); assert.equal(r.status, 409); assert.equal(r.j.error, 'price'); assert.equal(r.j.total, 2340); }
  for (const i of [{ n: 0 }, { n: -5 }, { n: 1.5 }, { n: '1' }, { s: 0.01 }, { s: 99 }, { s: 1.03 }, { s: null }, { mat: 'constructor' }, { mat: '__proto__' }, { c1: 99 }]) { const r = await demo.call('/api/orders', order({ items: [{ ...vase, ...i }] })); assert.equal(r.status, 400, JSON.stringify(i) + r.t); }
  assert.equal((await demo.call('/api/orders', order({ items: [{ ...vase, id: 'nothing' }] }))).status, 409);
  const m = { kind: 'made', what: 'key', style: 'bone', word: 'Μπρούνο', line2: '', font: 'bold', icon: 'none', c1: 2, c2: 4 };
  await place(demo, { items: [{ ...m, n: 10 }], total: 441 * 10 + 350 }); await place(demo, { items: [{ ...m, n: 50 }], total: 392 * 50 + 350 });
});

test('required details are checked, and nothing is half saved', async () => {
  for (const [k, v] of [['name', ''], ['mail', 'nope'], ['mail', 'a@b.c\nbcc:x@y.z'], ['tel', '1'], ['addr', ''], ['zip', ''], ['city', '']]) assert.equal((await demo.call('/api/orders', order({ who: { ...who, [k]: v } }))).status, k === 'mail' && v.includes('\n') ? 400 : 400);
  assert.equal((await demo.call('/api/orders', order({ terms: false }))).status, 400);
  assert.equal((await demo.call('/api/orders', order({ site: 'spam' }))).status, 400);
  assert.equal((await demo.call('/api/orders', '{bad')).status, 400);
});

test('sending the same order twice places it once', async () => {
  const idem = key(), a = await place(demo, { idem }), b = await place(demo, { idem }); assert.equal(a.code, b.code);
});

test('an order opens only with its own key', async () => {
  const a = await place(demo), b = await place(demo);
  assert.equal((await demo.call('/api/orders/' + a.code, { key: a.k })).j.total, 2340);
  for (const k of [b.k, '', null, 'x', { a: 1 }]) assert.equal((await demo.call('/api/orders/' + a.code, { key: k })).status, 404);
  assert.equal((await demo.call(`/api/orders/${a.code}/pay`, { key: b.k })).status, 404);
});

test('payment: only what Viva confirms counts', async () => {
  const o = await place(demo), state = async () => (await demo.call('/api/orders/' + o.code, { key: o.k })).j.status;
  const p = await demo.call(`/api/orders/${o.code}/pay`, { key: o.k }); assert.equal(p.status, 200, p.t);
  const v = made.at(-1); assert.deepEqual([v.host, v.amount, v.sourceCode, v.merchantTrns], ['demo-api.vivapayments.com', 2340, '1234', o.code]);
  assert.equal(p.j.url, 'https://demo.vivapayments.com/web/checkout?ref=' + v.ref); assert.equal(v.ref.length, 16);
  const id = crypto.randomUUID(), hook = (t = id) => demo.call('/api/viva/webhook', { EventTypeId: 1796, EventData: { TransactionId: t, OrderCode: v.ref, StatusId: 'F', Amount: 23.4 } }, { headers: { origin: '' } });
  assert.equal((await hook()).status, 200); assert.equal(await state(), 'new', 'a forged notice changes nothing');
  assert.equal((await demo.call(`/pay?t=${id}&s=${v.ref}`)).h.get('location'), HOST + '/order?back=1');
  viva.set(id, { ref: v.ref, status: 'E', amount: 23.4 }); await hook(); assert.equal(await state(), 'new', 'a failed payment changes nothing');
  viva.set(id, { ref: v.ref, status: 'F', amount: 23.4 }); await Promise.all([hook(), hook(), hook()]); assert.equal(await state(), 'paid');
  assert.match((await demo.call(`/pay?t=${id}&s=${v.ref}`)).h.get('location'), new RegExp(`c=${o.code}&k=`));
  assert.equal((await demo.db.prepare("SELECT COUNT(*) n FROM outbox WHERE subject LIKE 'Η πληρωμή έγινε%'").first()).n, 1, 'one email');
  assert.equal((await demo.call(`/api/orders/${o.code}/pay`, { key: o.k })).status, 409, 'cannot be paid again');
});

test('a wrong amount or a second payment is flagged, not accepted', async () => {
  const o = await place(demo), pay = async amount => { const id = crypto.randomUUID(); viva.set(id, { ref: made.at(-1).ref, status: 'F', amount }); await demo.call('/api/viva/webhook', { EventData: { TransactionId: id } }); };
  await demo.call(`/api/orders/${o.code}/pay`, { key: o.k }); await pay(1);
  const row = () => demo.db.prepare('SELECT id,status FROM orders WHERE code=?').bind(o.code).first(); assert.equal((await row()).status, 'new');
  await demo.call(`/api/orders/${o.code}/pay`, { key: o.k }); const first = made.at(-1); await demo.call(`/api/orders/${o.code}/pay`, { key: o.k }); await pay(23.4); assert.equal((await row()).status, 'paid');
  const id = crypto.randomUUID(); viva.set(id, { ref: first.ref, status: 'F', amount: 23.4 }); await demo.call('/api/viva/webhook', { EventData: { TransactionId: id } });
  const ev = (await demo.db.prepare("SELECT text FROM events WHERE order_id=? AND text LIKE 'ΠΡΟΣΟΧΗ%'").bind((await row()).id).all()).results; assert.equal(ev.length, 2);
});

test('the simulated payment page exists only without Viva keys', async () => {
  assert.equal((await demo.call('/test-pay?ref=x')).t, 'asset');
  const o = await place(sim), u = (await sim.call(`/api/orders/${o.code}/pay`, { key: o.k })).j.url, ref = new URL(u).searchParams.get('ref');
  assert.equal((await sim.call('/test-pay?ref=guess')).status, 404); assert.match((await sim.call('/test-pay?ref=' + ref)).t, /Δοκιμαστική πληρωμή/);
  const send = ok => { const f = `ref=${ref}&ok=${ok}`; return sim.call('/test-pay', f, { headers: { 'content-type': 'application/x-www-form-urlencoded' } }); };
  await send(0); assert.equal((await sim.call('/api/orders/' + o.code, { key: o.k })).j.status, 'new'); await send(1); assert.equal((await sim.call('/api/orders/' + o.code, { key: o.k })).j.status, 'paid');
});

test('live mode never falls back to a simulated payment', async () => {
  const live = await shop({}); await live.db.prepare('UPDATE pay SET live=1').run(); const o = await place(live); assert.equal((await live.call(`/api/orders/${o.code}/pay`, { key: o.k })).status, 503); await live.mf.dispose();
});

test('Viva can check the webhook address', async () => { assert.deepEqual((await demo.call('/api/viva/webhook')).j, { Key: 'VERIFYKEY' }); });

test('files: private, limited, and tied to one order', async () => {
  const stl = new Uint8Array(200), up = (n, o) => demo.call('/api/files?name=' + encodeURIComponent(n), stl, o);
  for (const n of ['a.exe', 'a.html', 'a.svg', 'a', '']) assert.equal((await up(n)).status, 400, n);
  const f = (await up('μοντέλο.stl')).j; assert.equal((await demo.call('/media/' + f.id)).status, 404); assert.equal((await demo.call('/api/admin/files/' + f.id)).status, 401);
  const item = { kind: 'file', file: { id: f.id, claim: f.claim }, note: '10 × 10 × 10 mm', k: 1, n: 2 };
  assert.equal((await demo.call('/api/orders', order({ items: [{ ...item, file: { id: f.id, claim: 'wrong' } }], total: 350 }))).status, 409);
  const o = await place(demo, { items: [item], total: 350 }); assert.equal(o.quote, true);
  assert.equal((await demo.call('/api/orders', order({ items: [item], total: 350 }))).status, 409, 'a file cannot join a second order');
  assert.equal((await demo.call(`/api/orders/${o.code}/pay`, { key: o.k })).status, 409, 'no payment before a quote');
  const c = await admin(demo), d = await demo.call('/api/admin/files/' + f.id, undefined, { cookie: c }); assert.equal(d.status, 200); assert.match(d.h.get('content-disposition'), /^attachment/);
  const row = await demo.db.prepare('SELECT id FROM orders WHERE code=?').bind(o.code).first(), it = await demo.db.prepare('SELECT id FROM order_items WHERE order_id=?').bind(row.id).first();
  const q = await demo.call(`/api/admin/orders/${row.id}/quote`, { units: { [it.id]: 1250 }, ship: 350 }, { cookie: c }); assert.equal(q.status, 200, q.t);
  assert.equal((await demo.call('/api/orders/' + o.code, { key: o.k })).j.total, 2850); await demo.call(`/api/orders/${o.code}/pay`, { key: o.k }); assert.equal(made.at(-1).amount, 2850);
});

test('the admin area is closed without the password', async () => {
  for (const p of ['home', 'orders', 'orders/1', 'customers', 'products', 'outbox', 'withdrawals', 'export/orders', 'export/backup']) for (const cookie of ['', '__Host-admin=guess', '__Host-customer=x']) assert.equal((await demo.call('/api/admin/' + p, undefined, { cookie })).status, 401, p);
  assert.equal((await demo.call('/api/admin/products/vase', { price: 1 }, { method: 'PUT' })).status, 401);
  const none = await shop({ ADMIN_PASSWORD: '' }); assert.equal((await none.call('/api/admin/login', { password: '' })).status, 503); await none.mf.dispose();
  let s; for (let i = 0; i < 9; i++) s = (await demo.call('/api/admin/login', { password: 'wrong' }, { ip: '6.6.6.6' })).status; assert.equal(s, 429);
  assert.equal((await demo.call('/api/admin/login', { password: PASS }, { headers: { origin: 'https://evil.example' } })).status, 403);
});

test('a customer signs in by a link that works once, and sees only their orders', async () => {
  const mine = await place(sim, { who: { ...who, mail: 'one@example.com' } }); await place(sim, { who: { ...who, mail: 'two@example.com' } });
  assert.deepEqual((await sim.call('/api/login', { mail: 'nobody@example.com' })).j, (await sim.call('/api/login', { mail: 'ONE@example.com' })).j);
  assert.equal((await sim.db.prepare("SELECT COUNT(*) n FROM outbox WHERE rcpt='nobody@example.com'").first()).n, 0);
  const m = await sim.db.prepare("SELECT body FROM outbox WHERE rcpt='one@example.com' AND subject LIKE 'Είσοδος%'").first(), k = m.body.match(/account#(\S+)/)[1];
  const r = await sim.call('/api/enter', { key: k }); assert.equal(r.status, 200); const sc = r.h.get('set-cookie'); assert.match(sc, /HttpOnly/); assert.match(sc, /Secure/);
  assert.equal((await sim.call('/api/enter', { key: k })).status, 403);
  const a = (await sim.call('/api/me', undefined, { cookie: sc.split(';')[0] })).j; assert.deepEqual(a.orders.map(o => o.code), [mine.code]);
  assert.equal((await sim.call('/api/admin/home', undefined, { cookie: sc.split(';')[0].replace('customer', 'admin') })).status, 401);
});

test('the admin can run the shop, and mistakes are refused', async () => {
  const c = await admin(sim), A = (p, d, method) => sim.call('/api/admin/' + p, d, { cookie: c, method });
  const list = (await A('products')).j.products, v = list.find(p => p.id === 'vase'); assert.equal((await A('products/vase', { ...v, price: 2500 }, 'PUT')).status, 200);
  assert.match((await sim.call('/p/vase')).t, /25,00/); assert.equal((await sim.call('/api/orders', order())).j.total, 2850);
  await A('products/vase', { ...v, active: 0 }, 'PUT'); assert.equal((await sim.call('/p/vase')).t, 'asset'); assert.equal((await sim.call('/api/orders', order())).status, 409); await A('products/vase', v, 'PUT');
  assert.equal((await A('products/vase', { ...v, photos: ['javascript:alert(1)'] }, 'PUT')).status, 400); assert.equal((await A('products/vase', { ...v, price: -1 }, 'PUT')).status, 400);
  const s = (await A('home')).j.settings; assert.equal((await A('settings/colors', { value: [] }, 'PUT')).status, 400); assert.equal((await A('settings/made', { value: {} }, 'PUT')).status, 400);
  s.colors[2].on = false; await A('settings/colors', { value: s.colors }, 'PUT'); assert.equal((await sim.call('/api/orders', order())).status, 409); s.colors[2].on = true; await A('settings/colors', { value: s.colors }, 'PUT');
  const evil = await place(sim, { who: { ...who, name: '=HYPERLINK("http://x")', mail: 'csv@example.com' }, items: [{ kind: 'made', what: 'qr', style: 'wall', word: '', line2: '', font: 'bold', icon: 'none', type: 'wifi', ssid: 'Cafe', pass: 'hunter22', c1: 1, c2: 2, n: 1 }], total: 1640 });
  assert.match((await A('export/orders')).t, /"'=HYPERLINK/); const row = await sim.db.prepare('SELECT id,customer_id FROM orders WHERE code=?').bind(evil.code).first();
  assert.doesNotMatch(JSON.stringify((await sim.call('/api/orders/' + evil.code, { key: evil.k })).j), /hunter22/); assert.doesNotMatch((await A('export/backup')).t, /hunter22/);
  assert.equal((await A('orders/' + row.id)).j.items[0].secret, 'hunter22'); assert.equal((await A('orders/' + row.id, { status: 'sent' }, 'PATCH')).status, 409, 'unpaid cannot be sent');
  const u = (await sim.call(`/api/orders/${evil.code}/pay`, { key: evil.k })).j.url; await sim.call('/test-pay', `ref=${new URL(u).searchParams.get('ref')}&ok=1`, { headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal((await A(`customers/${row.customer_id}/erase`, {})).status, 409); assert.equal((await A('orders/' + row.id, { status: 'sent', tracking: 'AB1' }, 'PATCH')).status, 200);
  assert.equal((await A('orders/' + row.id)).j.items[0].secret, null); await A('orders/' + row.id, { status: 'done' }, 'PATCH'); assert.equal((await A(`customers/${row.customer_id}/erase`, {})).status, 200);
  assert.doesNotMatch((await A('export/backup')).t, /csv@example|HYPERLINK/); assert.equal((await A('orders/' + row.id)).j.total_cents, 1640);
});

test('people get their own access, and lose it at once', async () => {
  const s = await shop({}), own = await admin(s), A = (c, p, d, method) => s.call('/api/admin/' + p, d, { cookie: c, method });
  const inv = (await A(own, 'team', { name: 'Νίκος' })).j.link.split('#join-')[1]; assert.equal((await A(own, 'team', { name: 'Νίκος' })).status, 409); assert.equal((await A(own, 'team', { name: 'Ιδιοκτήτης' })).status, 409);
  assert.equal((await s.call('/api/admin/join', { key: 'x'.repeat(43) })).status, 403);
  const tries = await Promise.all([1, 2, 3].map(() => s.call('/api/admin/join', { key: inv }))), ok = tries.filter(r => r.status === 200); assert.equal(ok.length, 1, 'an invitation works once');
  const code = ok[0].j.code, c = ok[0].h.get('set-cookie').split(';')[0]; assert.ok(code.length >= 24);
  const home = (await A(c, 'home')).j; assert.deepEqual([home.owner, home.who], [false, 'Νίκος']); assert.equal((await A(c, 'orders')).status, 200); assert.equal((await A(c, 'customers')).status, 200);
  for (const [p, d, m] of [['team'], ['team', { name: 'Άλλος' }], ['team/1', {}], ['team/1', undefined, 'DELETE']]) assert.equal((await A(c, p, d, m)).status, 403, 'only the owner manages people');
  const v = (await A(c, 'products')).j.products.find(p => p.id === 'vase'); await A(c, 'products/vase', { ...v, price: 2100 }, 'PUT');
  const t = (await A(own, 'team')).j; assert.ok(t.log.some(l => l.who === 'Νίκος' && /vase.*19,90.*21,00/.test(l.text)), JSON.stringify(t.log)); assert.doesNotMatch(JSON.stringify(t), /hash/);
  for (const secret of [code, inv]) assert.doesNotMatch(JSON.stringify((await s.db.prepare('SELECT * FROM members').all()).results), new RegExp(secret)); assert.doesNotMatch((await A(own, 'export/backup')).t, /code_hash|client_secret/);
  const again = (await s.call('/api/admin/login', { password: code })).h.get('set-cookie').split(';')[0]; assert.equal((await A(again, 'home')).j.who, 'Νίκος');
  const id = t.members[0].id, inv2 = (await A(own, 'team/' + id, {})).j.link.split('#join-')[1]; assert.equal((await A(c, 'home')).status, 401, 'a new link ends the old sessions'); assert.equal((await s.call('/api/admin/login', { password: code })).status, 403);
  const r = await s.call('/api/admin/join', { key: inv2 }), c2 = r.h.get('set-cookie').split(';')[0]; assert.equal((await A(c2, 'home')).status, 200);
  await A(own, 'team/' + id, undefined, 'DELETE'); assert.equal((await A(c2, 'home')).status, 401); assert.equal((await s.call('/api/admin/login', { password: r.j.code })).status, 403); assert.equal((await A(own, 'home')).status, 200);
  const late = (await A(own, 'team', { name: 'Αργός' })).j.link.split('#join-')[1]; await s.db.prepare("UPDATE members SET invite_until=1").run(); assert.equal((await s.call('/api/admin/join', { key: late })).status, 403);
  await s.db.prepare("UPDATE sessions SET stamp='other password'").run(); assert.equal((await A(own, 'home')).status, 401, 'a changed owner password ends the session'); await s.mf.dispose();
});

test('Viva can be connected, closed and removed from the admin area', async () => {
  const s = await shop({}), c = await admin(s), V = (d, method, to = '') => s.call('/api/admin/viva' + to, d, { cookie: c, method }), good = { client_id: 'id', client_secret: 'secret', source: '1234' };
  assert.equal((await s.call('/api/admin/viva')).status, 401); assert.equal((await V()).j.mode, 'sim');
  for (const [bad, code] of [[{ ...good, client_secret: 'no' }, 'keys'], [{ ...good, source: '12' }, 'field'], [{ ...good, client_id: '' }, 'field'], [{ ...good, client_id: 'λάθος' }, 'keys']]) assert.equal((await V(bad, 'PUT', '/demo')).j.error, code); assert.equal((await V()).j.mode, 'sim', 'refused keys are not kept');
  assert.equal((await V(good, 'PUT', '/demo')).status, 200); const g = await V(); assert.deepEqual([g.j.mode, g.j.demo.set, g.j.demo.hook, g.j.live.set], ['demo', true, false, false]); assert.doesNotMatch(g.t, /"secret"/);
  assert.equal((await V({ source: '1234', merchant_id: 'm', api_key: 'k' }, 'PUT', '/demo')).status, 200, 'blank fields keep what was there'); assert.deepEqual((await s.call('/api/viva/webhook')).j, { Key: 'VERIFYKEY' });
  const o = await place(s), pay = () => s.call(`/api/orders/${o.code}/pay`, { key: o.k }); assert.match((await pay()).j.url, /^https:\/\/demo\.vivapayments/); const ref = made.at(-1).ref;
  await V({ on: false }, 'PATCH'); assert.equal((await pay()).j.error, 'payoff'); assert.match((await s.call('/api/shop.js')).t, /"payOn":false/); await place(s);
  const id = crypto.randomUUID(); viva.set(id, { ref, status: 'F', amount: 23.4 }); await s.call('/api/viva/webhook', { EventData: { TransactionId: id } }); assert.equal((await s.call('/api/orders/' + o.code, { key: o.k })).j.status, 'paid', 'a payment already open still counts');
  await V({ on: true }, 'PATCH'); await V({}, 'DELETE', '/demo'); assert.equal((await V()).j.mode, 'sim'); assert.doesNotMatch((await s.call('/api/admin/team', undefined, { cookie: c })).t, /"secret"/); await s.mf.dispose();
});

test('real money: opened on purpose, with a password, and never mixed with tests', async () => {
  const s = await shop({}, { demo: ['id', 'secret', '1234', 'm', 'k'] }), own = await admin(s), A = (c, d, method, to = '') => s.call('/api/admin/viva' + to, d, { cookie: c, method });
  const inv = (await s.call('/api/admin/team', { name: 'Νίκος' }, { cookie: own })).j.link.split('#join-')[1], j = await s.call('/api/admin/join', { key: inv }), c = j.h.get('set-cookie').split(';')[0], password = j.j.code, good = { client_id: 'id', client_secret: 'secret', source: '5678', merchant_id: 'm', api_key: 'k' };
  for (const bad of [undefined, '', 'wrong', PASS]) assert.equal((await A(c, { ...good, password: bad }, 'PUT', '/live')).j.error, 'password', 'only their own code counts');
  assert.equal((await A(c, { live: true, password }, 'PATCH')).j.error, 'nolive'); assert.equal((await A(c, { ...good, password }, 'PUT', '/live')).status, 200);
  const start = o => s.call(`/api/orders/${o.code}/pay`, { key: o.k }), status = async o => (await s.call('/api/orders/' + o.code, { key: o.k })).j.status, hook = (id, to = '') => s.call('/api/viva/webhook' + to, { EventData: { TransactionId: id } });
  const t = await place(s); await start(t); const testRef = made.at(-1).ref; assert.equal(made.at(-1).host, 'demo-api.vivapayments.com', 'saving live keys does not switch the shop');
  assert.equal((await A(c, { live: true }, 'PATCH')).status, 403); assert.equal((await A(c, { live: true, password }, 'PATCH')).status, 200);
  const o = await place(s); await start(o); const ref = made.at(-1).ref; assert.deepEqual([made.at(-1).host, made.at(-1).sourceCode], ['api.vivapayments.com', '5678']);
  const id = crypto.randomUUID(); viva.set(id, { ref, status: 'F', amount: 23.4 }); await hook(id); assert.equal(await status(o), 'new', 'the demo account cannot confirm real money');
  await A(own, { live: false, password: PASS }, 'PATCH'); await s.call(`/pay?t=${id}&s=${ref}`); assert.equal(await status(o), 'paid', 'a real payment still counts after the switch back');
  const id2 = crypto.randomUUID(); viva.set(id2, { ref: testRef, status: 'F', amount: 23.4 }); await hook(id2, '/live'); assert.equal(await status(t), 'new'); await hook(id2); assert.equal(await status(t), 'paid');
  const list = (await s.call('/api/admin/orders', undefined, { cookie: c })).j.orders; assert.deepEqual([o, t].map(x => list.find(y => y.code === x.code).test), [0, 1], 'test payments are marked');
  await A(own, { live: true, password: PASS }, 'PATCH'); assert.equal((await A(own, { password: PASS }, 'DELETE', '/live')).j.error, 'inuse'); assert.equal((await s.call('/api/admin/home', undefined, { cookie: own })).j.month.n, 1);
  assert.ok((await s.call('/api/admin/team', undefined, { cookie: own })).j.log.some(l => l.who === 'Νίκος' && /αληθινές πληρωμές/.test(l.text))); await s.mf.dispose();
});

test('withdrawal is recorded and a copy is sent', async () => {
  const o = await place(sim, { who: { ...who, mail: 'w@example.com' } }), r = await sim.call('/api/withdraw', { code: o.code.toLowerCase(), name: 'Δοκιμή', mail: 'w@example.com', text: '' }); assert.equal(r.status, 200, r.t);
  assert.ok((await sim.db.prepare('SELECT order_id FROM withdrawals ORDER BY id DESC').first()).order_id); assert.equal((await sim.db.prepare("SELECT COUNT(*) n FROM outbox WHERE rcpt='w@example.com' AND subject LIKE '%υπαναχώρησης%'").first()).n, 1);
});

test('text from the shop cannot run as code on product pages', async () => {
  const c = await admin(sim), v = (await sim.call('/api/admin/products', undefined, { cookie: c })).j.products.find(p => p.id === 'bowl');
  await sim.call('/api/admin/products/bowl', { ...v, name_el: '<script>x</script>', text_el: '</script><img src=x onerror=1>' }, { cookie: c, method: 'PUT' });
  const t = (await sim.call('/p/bowl')).t; assert.doesNotMatch(t, /<script>x/); assert.doesNotMatch(t, /<img src=x/);
  assert.match((await sim.call('/p/bowl')).h.get('content-security-policy'), /script-src 'self'/);
});

test('the nightly job clears uploads that were never ordered', async () => {
  const f = (await sim.call('/api/files?name=a.stl', new Uint8Array(10))).j; await sim.db.prepare('UPDATE files SET created=1 WHERE id=?').bind(f.id).run();
  const w = await sim.mf.getWorker(); await w.scheduled({ scheduledTime: new Date('2027-01-03T03:20:00Z'), cron: '20 3 * * *' });
  assert.equal(await sim.db.prepare('SELECT id FROM files WHERE id=?').bind(f.id).first(), null); const kv = await sim.mf.getKVNamespace('FILES'); assert.ok(await kv.get('backup/2027-01-03')); assert.equal(await kv.get('file/' + f.id), null);
});
