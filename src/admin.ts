import { DAY, Env, Fail, body, eur, int, json, limit, same, str, visitor } from './util';
import { Product, Shop, settings } from './shop';
import { FONTS, ICONS, KIND, STATUS, STYLE } from './words';
import { OrderRow, orderLink, orderMail } from './mail';
import { OWNER, adminUser, closeSession, openSession } from './account';
import { Who, byCode, join, log, team } from './team';
import { download, removeFile, upload } from './files';
import { Pay, paySetup, token, vivaFor } from './viva';

const FLOW = ['new', 'paid', 'printing', 'sent', 'done', 'cancelled', 'refunded'];
const PAGE = 50;
// Paid in a test, so no money came in.
const TEST = "(paid_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM payments p WHERE p.order_id=orders.id AND p.status='paid' AND p.provider='live'))";
const id = (s: string) => { const n = Number(s); if (!Number.isInteger(n) || n < 1) throw new Fail(404, 'missing'); return n; };
const order = async (env: Env, n: number) => { const o = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(n).first<OrderRow>(); if (!o) throw new Fail(404, 'missing'); return o; };
const note = (env: Env, n: number, text: string) => env.DB.prepare('INSERT INTO events(order_id,text,created) VALUES(?,?,?)').bind(n, text, Date.now()).run();

export async function admin(env: Env, req: Request, path: string[], origin: string): Promise<Response> {
  const M = req.method, [area, key, act] = path, q = new URL(req.url).searchParams, D = env.DB;
  if (area === 'login' && M === 'POST') {
    await limit(env, 'admin ' + await visitor(req), 8, 15); await limit(env, 'admin all', 60, 60);
    if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12) throw new Fail(503, 'nopass');
    // The owner's password and a person's own code go in the same box.
    const typed = str((await body(req)).password, 'password', 200), m = await same(env.ADMIN_PASSWORD, typed) ? null : await byCode(env, typed);
    if (!m && !await same(env.ADMIN_PASSWORD, typed)) throw new Fail(403, 'password');
    if (m) await D.prepare('UPDATE members SET seen=? WHERE id=?').bind(Date.now(), m.id).run();
    await log(env, m ? { ...m, owner: false } : OWNER, 'Μπήκε στη διαχείριση');
    return json({ ok: true }, 200, { 'set-cookie': await openSession(env, 'admin', { member: m?.id }) });
  }
  if (area === 'join' && M === 'POST') return join(env, req);
  const who = await adminUser(env, req); if (!who) throw new Fail(401, 'login');
  const did = (text: string) => log(env, who, text);
  if (area === 'logout' && M === 'POST') return closeSession(env, req, 'admin');

  if (area === 'team') { if (!who.owner) throw new Fail(403, 'owner'); return team(env, req, who, key, origin); }
  if (area === 'viva') return viva(env, req, who, key, origin);

  if (area === 'home' && M === 'GET') {
    const [st, m, w, f, s, pay] = await Promise.all([
      D.prepare('SELECT status,COUNT(*) n FROM orders GROUP BY status').all<{ status: string; n: number }>(),
      D.prepare(`SELECT COALESCE(SUM(total_cents),0) sum,COUNT(*) n FROM orders WHERE paid_at>? AND status NOT IN('refunded','cancelled') AND (NOT ${TEST} OR (SELECT live FROM pay)=0)`).bind(Date.now() - 30 * DAY).first(),
      D.prepare('SELECT COUNT(*) n FROM withdrawals WHERE done=0').first<{ n: number }>(), D.prepare("SELECT COUNT(*) n FROM outbox WHERE status='failed'").first<{ n: number }>(), settings(env), paySetup(env)]);
    return json({ mode: pay.mode, payOn: pay.on, owner: who.owner, who: who.name, mailer: !!(env.RESEND_API_KEY && env.MAIL_FROM), counts: Object.fromEntries(st.results.map(r => [r.status, r.n])), month: m, withdrawals: w!.n, failed: f!.n, settings: s, words: { KIND, STYLE, FONTS, ICONS, STATUS }, flow: FLOW });
  }

  if (area === 'orders') {
    if (!key && M === 'GET') {
      const st = q.get('status') || '', like = `%${(q.get('q') || '').replace(/[%_\\]/g, '\\$&')}%`, page = Math.max(0, Number(q.get('page')) || 0);
      const { results } = await D.prepare(`SELECT id,code,status,name,email,total_cents,created,${TEST} test FROM orders WHERE (?1='' OR status=?1) AND (code LIKE ?2 ESCAPE '\\' OR name LIKE ?2 ESCAPE '\\' OR email LIKE ?2 ESCAPE '\\' OR phone LIKE ?2 ESCAPE '\\') ORDER BY created DESC LIMIT ?3 OFFSET ?4`).bind(st, like, PAGE + 1, page * PAGE).all();
      return json({ orders: results.slice(0, PAGE), more: results.length > PAGE });
    }
    const o = await order(env, id(key));
    if (!act && M === 'GET') {
      const [i, e, p, f] = await D.batch<any>([
        D.prepare('SELECT * FROM order_items WHERE order_id=? ORDER BY id').bind(o.id), D.prepare('SELECT text,created FROM events WHERE order_id=? ORDER BY id').bind(o.id),
        D.prepare('SELECT provider,ref,txn,amount,status,created FROM payments WHERE order_id=? ORDER BY id').bind(o.id), D.prepare('SELECT id,name,size FROM files WHERE order_id=?').bind(o.id)]);
      const stl = Object.fromEntries((await D.prepare('SELECT id,stl FROM products WHERE stl IS NOT NULL').all<{ id: string; stl: string }>()).results.map(r => [r.id, r.stl]));
      const { token, idem, ...safe } = o as OrderRow & { idem: string };
      return json({ ...safe, link: orderLink(origin, o), items: i.results.map(r => ({ ...r, label: JSON.parse(r.label).el, detail: JSON.parse(r.detail).el, spec: JSON.parse(r.spec) })), events: e.results, payments: p.results, files: f.results, stl });
    }
    if (!act && M === 'PATCH') {
      const b = await body(req), tracking = str(b.tracking, 'tracking', 100), memo = str(b.admin_note, 'note', 2000), to = b.status ?? o.status;
      if (to !== o.status) {
        if (!FLOW.includes(to)) throw new Fail(400, 'state');
        // "Paid" is set by a confirmed payment. By hand it is allowed only to undo a later step.
        if (to === 'paid' && !o.paid_at || to === 'new' || o.status === 'quote' && to !== 'cancelled' || ['printing', 'sent', 'done', 'refunded'].includes(to) && !o.paid_at) throw new Fail(409, 'state');
      }
      await D.prepare("UPDATE orders SET status=?,tracking=?,admin_note=?,sent_at=CASE WHEN ?='sent' THEN COALESCE(sent_at,?) ELSE sent_at END WHERE id=?").bind(to, tracking, memo, to, Date.now(), o.id).run();
      if (to !== o.status) {
        await note(env, o.id, `${STATUS[o.status].el} → ${STATUS[to].el} (${who.name})`);
        if (['sent', 'done', 'cancelled', 'refunded'].includes(to)) await D.prepare('UPDATE order_items SET secret=NULL WHERE order_id=?').bind(o.id).run();
        if (to === 'sent') await orderMail(env, origin, { ...o, status: to, tracking }, 'sent');
      }
      await did(`Παραγγελία ${o.code}: ${to !== o.status ? `${STATUS[o.status].el} → ${STATUS[to].el}` : 'σημείωση ή αριθμός αποστολής'}`);
      return json({ ok: true });
    }
    if (act === 'quote' && M === 'POST') {
      if (o.status !== 'quote' && !(o.status === 'new')) throw new Fail(409, 'state');
      const b = await body(req), { results } = await D.prepare('SELECT id,kind,qty,unit_cents FROM order_items WHERE order_id=?').bind(o.id).all<{ id: number; qty: number }>();
      const unit = new Map(results.map(r => [r.id, int(b.units?.[r.id], 'price', 0, 1_000_000)])), sum = results.reduce((t, r) => t + unit.get(r.id)! * r.qty, 0), ship = int(b.ship, 'price', 0, 100_000);
      if (sum + ship < 30) throw new Fail(400, 'field', { field: 'price' });
      await D.batch([
        ...results.map(r => D.prepare('UPDATE order_items SET unit_cents=? WHERE id=?').bind(unit.get(r.id)!, r.id)),
        D.prepare("UPDATE orders SET status='new',items_cents=?,ship_cents=?,total_cents=? WHERE id=? AND status IN('quote','new')").bind(sum, ship, sum + ship, o.id),
      ]);
      await note(env, o.id, `Προσφορά ${eur(sum + ship)} (${who.name})`); await did(`Παραγγελία ${o.code}: προσφορά ${eur(sum + ship)}`);
      await orderMail(env, origin, await order(env, o.id), 'quoted');
      return json({ ok: true });
    }
  }

  if (area === 'customers') {
    if (!key && M === 'GET') {
      const like = `%${(q.get('q') || '').replace(/[%_\\]/g, '\\$&')}%`, page = Math.max(0, Number(q.get('page')) || 0);
      const { results } = await D.prepare("SELECT c.id,c.email,c.name,c.phone,c.note,c.created,COUNT(o.id) orders,COALESCE(SUM(CASE WHEN o.paid_at IS NOT NULL AND o.status NOT IN('refunded','cancelled') THEN o.total_cents END),0) spent FROM customers c LEFT JOIN orders o ON o.customer_id=c.id WHERE c.email LIKE ?1 ESCAPE '\\' OR c.name LIKE ?1 ESCAPE '\\' OR c.phone LIKE ?1 ESCAPE '\\' GROUP BY c.id ORDER BY c.created DESC LIMIT ?2 OFFSET ?3").bind(like, PAGE + 1, page * PAGE).all();
      return json({ customers: results.slice(0, PAGE), more: results.length > PAGE });
    }
    const c = id(key);
    if (!act && M === 'PATCH') { await D.prepare('UPDATE customers SET note=? WHERE id=?').bind(str((await body(req)).note, 'note', 2000), c).run(); await did(`Σημείωση στον πελάτη ${c}`); return json({ ok: true }); }
    if (act === 'erase' && M === 'POST') {
      if (await D.prepare("SELECT 1 FROM orders WHERE customer_id=? AND status IN('paid','printing','sent')").bind(c).first()) throw new Fail(409, 'open');
      const row = await D.prepare('SELECT email FROM customers WHERE id=?').bind(c).first<{ email: string }>(); if (!row) throw new Fail(404, 'missing');
      const mine = '(SELECT id FROM orders WHERE customer_id=?)';
      for (const f of (await D.prepare(`SELECT id FROM files WHERE order_id IN ${mine}`).bind(c).all<{ id: string }>()).results) await removeFile(env, f.id);
      // Amounts and dates stay for the books. Everything that points to the person goes.
      await D.batch([
        D.prepare(`UPDATE order_items SET detail='{"el":"","en":""}',spec='{}',secret=NULL,label=CASE kind WHEN 'item' THEN label ELSE '{"el":"Προσωποποιημένο","en":"Personalised"}' END WHERE order_id IN ${mine}`).bind(c),
        D.prepare("UPDATE withdrawals SET name='',email='',text='' WHERE email=?").bind(row.email), D.prepare('DELETE FROM outbox WHERE rcpt=?1 COLLATE NOCASE OR order_id IN (SELECT id FROM orders WHERE customer_id=?2)').bind(row.email, c),
        D.prepare('DELETE FROM sessions WHERE customer_id=?').bind(c), D.prepare('DELETE FROM logins WHERE email=? COLLATE NOCASE').bind(row.email),
        D.prepare("UPDATE orders SET name='(διαγράφηκε)',email='',phone='',addr='',city='',zip='',note='',admin_note='',tracking='',token=lower(hex(randomblob(24))),customer_id=NULL,status=CASE WHEN status IN('new','quote') THEN 'cancelled' ELSE status END WHERE customer_id=?").bind(c),
        D.prepare('DELETE FROM customers WHERE id=?').bind(c)]);
      await did(`Έσβησε τα στοιχεία του πελάτη ${c}`);
      return json({ ok: true });
    }
  }

  if (area === 'products') {
    if (!key && M === 'GET') return json({ products: (await D.prepare('SELECT * FROM products ORDER BY sort,id').all<Product>()).results.map(p => ({ ...p, photos: JSON.parse(p.photos), dim: p.dim && JSON.parse(p.dim) })) });
    if (key && M === 'PUT') {
      if (!/^[a-z0-9-]{2,40}$/.test(key)) throw new Fail(400, 'field', { field: 'id' });
      const b = await body(req), s = await settings(env), url = (v: unknown) => { const u = str(v, 'photo', 200); if (u && !/^\/(media\/[\w-]+|(photos|models)\/[\w.-]+)$/.test(u)) throw new Fail(400, 'field', { field: 'photo' }); return u; };
      if (!s.cats.some(c => c.id === b.cat)) throw new Fail(400, 'field', { field: 'cat' });
      if (!Object.hasOwn(s.materials, b.mat)) throw new Fail(400, 'field', { field: 'mat' });
      if (!Array.isArray(b.photos) || b.photos.length > 8) throw new Fail(400, 'field', { field: 'photo' });
      const num = (v: unknown, max: number) => v == null ? null : typeof v === 'number' && v >= 0 && v <= max ? v : (() => { throw new Fail(400, 'field', { field: 'dim' }); })();
      const dim = Array.isArray(b.dim) && b.dim.length === 3 && b.dim.every((d: unknown) => typeof d === 'number' && d > 0 && d < 2000) ? JSON.stringify(b.dim) : null;
      const n = s.colors.length - 1, was = await D.prepare('SELECT price,active,stl FROM products WHERE id=?').bind(key).first<Product>();
      await D.prepare(`INSERT INTO products(id,cat,name_el,name_en,text_el,text_en,price,mat,c1,c2,yaw,dim,grams,support,hours,photos,model,stl,active,sort,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET cat=excluded.cat,name_el=excluded.name_el,name_en=excluded.name_en,text_el=excluded.text_el,text_en=excluded.text_en,price=excluded.price,mat=excluded.mat,c1=excluded.c1,c2=excluded.c2,yaw=excluded.yaw,dim=excluded.dim,grams=excluded.grams,support=excluded.support,hours=excluded.hours,photos=excluded.photos,model=excluded.model,stl=excluded.stl,active=excluded.active,sort=excluded.sort,updated=excluded.updated`)
        .bind(key, b.cat, str(b.name_el, 'name', 80, 2), str(b.name_en, 'name', 80, 2), str(b.text_el, 'text', 500), str(b.text_en, 'text', 500), int(b.price, 'price', 30, 1_000_000), b.mat, int(b.c1, 'colour', 0, n), int(b.c2, 'colour', 0, n), Number(b.yaw) || 0, dim, num(b.grams, 1e5), num(b.support, 1e5), num(b.hours, 1e4), JSON.stringify(b.photos.map(url).filter(Boolean)), url(b.model) || null, str(b.stl, 'file', 60) || null, b.active ? 1 : 0, int(b.sort, 'sort', 0, 100000), Date.now()).run();
      await did(`${was ? 'Προϊόν' : 'Νέο προϊόν'} ${key}: ` + (!was ? eur(b.price) : [was.price !== b.price && `τιμή ${eur(was.price)} → ${eur(b.price)}`, !!was.active !== !!b.active && (b.active ? 'εμφανίστηκε' : 'κρύφτηκε'), was.stl !== (b.stl || null) && 'νέο STL'].filter(Boolean).join(', ') || 'στοιχεία'));
      return json({ ok: true });
    }
  }

  if (area === 'settings' && M === 'PUT') { const b = await body(req); await D.prepare('UPDATE settings SET value=? WHERE key=?').bind(JSON.stringify(clean(key, b.value, await settings(env))), key).run(); await did(`Ρυθμίσεις: ${PART[key]}`); return json({ ok: true }); }
  if (area === 'files') { if (M === 'POST') { const p = q.get('purpose') || ''; if (!['photo', 'model', 'stl'].includes(p)) throw new Fail(400, 'type'); return upload(env, req, p); } if (M === 'GET' && key) return download(env, key, true); }
  if (area === 'outbox' && M === 'GET') return json({ mails: (await D.prepare('SELECT * FROM outbox ORDER BY id DESC LIMIT 100').all()).results });
  if (area === 'withdrawals') {
    if (M === 'GET') return json({ withdrawals: (await D.prepare('SELECT * FROM withdrawals ORDER BY id DESC LIMIT 100').all()).results });
    if (key && M === 'PATCH') { await D.prepare('UPDATE withdrawals SET done=? WHERE id=?').bind((await body(req)).done ? 1 : 0, id(key)).run(); await did(`Υπαναχώρηση ${id(key)}: άλλαξε κατάσταση`); return json({ ok: true }); }
  }
  if (area === 'export' && M === 'GET') {
    if (['orders', 'customers', 'backup'].includes(key)) await did(`Κατέβασε ${{ orders: 'τις παραγγελίες', customers: 'τους πελάτες', backup: 'αντίγραφο ασφαλείας' }[key]}`);
    if (key === 'orders') return csv('orders', ['Κωδικός', 'Ημερομηνία', 'Κατάσταση', 'Όνομα', 'Email', 'Κινητό', 'Διεύθυνση', 'ΤΚ', 'Πόλη', 'Προϊόντα €', 'Αποστολή €', 'Σύνολο €'], (await D.prepare('SELECT * FROM orders ORDER BY id').all<OrderRow>()).results.map(o => [o.code, new Date(o.created).toISOString().slice(0, 10), STATUS[o.status].el, o.name, o.email, o.phone, o.addr, o.zip, o.city, o.items_cents / 100, o.ship_cents / 100, o.total_cents / 100]));
    if (key === 'customers') return csv('customers', ['Email', 'Όνομα', 'Κινητό', 'Πρώτη φορά'], (await D.prepare('SELECT * FROM customers ORDER BY id').all<any>()).results.map(c => [c.email, c.name, c.phone, new Date(c.created).toISOString().slice(0, 10)]));
    if (key === 'backup') return new Response(await dump(env), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'content-disposition': `attachment; filename="3d-ninja-${new Date().toISOString().slice(0, 10)}.json"` } });
  }
  throw new Fail(404, 'missing');
}

const PART: Record<string, string> = { colors: 'χρώματα', materials: 'υλικά', made: 'τιμές για όνομα και QR', tiers: 'έκπτωση ποσότητας', shipping: 'αποστολή', shop: 'στοιχεία επιχείρησης' };

/** Payments: open or closed, test or real money, and the keys for each Viva account. Keys go in and never come back out. */
async function viva(env: Env, req: Request, who: Who, key: string | undefined, origin: string) {
  const M = req.method, D = env.DB;
  if (!key && M === 'GET') {
    const [now, demo, live] = await Promise.all([paySetup(env), vivaFor(env, 'demo'), vivaFor(env, 'live')]), show = ({ keys: k }: Pay) => ({ set: !!k.client_id, source: k.source, hook: !!(k.merchant_id && k.api_key) });
    const s = (await settings(env)).shop, open = await D.prepare("SELECT COUNT(*) n FROM orders WHERE status='new'").first<{ n: number }>();
    return json({ ...now, demo: show(demo), live: show(live), domain: new URL(origin).host, webhook: origin + '/api/viva/webhook', missing: (['legal', 'vat', 'addr', 'email'] as const).filter(k => !s[k]), unpaid: open!.n });
  }
  const b = await body(req);
  // Whatever decides where real money goes asks for the password again, so an unlocked screen is not enough.
  const confirm = async () => {
    await limit(env, 'confirm ' + (who.id ?? 'owner'), 8, 15);
    const typed = str(b.password, 'password', 200), m = who.owner ? null : await byCode(env, typed);
    if (who.owner ? !await same(env.ADMIN_PASSWORD!, typed) : m?.id !== who.id) throw new Fail(403, 'password');
  };
  if (!key && M === 'PATCH') {
    if (typeof b.on === 'boolean') { await D.prepare('UPDATE pay SET active=? WHERE id=1').bind(b.on ? 1 : 0).run(); await log(env, who, b.on ? 'Άνοιξε τις πληρωμές' : 'Έκλεισε τις πληρωμές'); }
    if (typeof b.live === 'boolean') {
      await confirm();
      if (b.live) { const p = await vivaFor(env, 'live'); if (!p.keys.client_id) throw new Fail(409, 'nolive'); await token(p); }
      await D.prepare('UPDATE pay SET live=? WHERE id=1').bind(b.live ? 1 : 0).run(); await log(env, who, b.live ? 'ΠΡΟΣΟΧΗ: άνοιξε τις αληθινές πληρωμές' : 'Γύρισε το κατάστημα σε δοκιμή');
    }
    return json({ ok: true });
  }
  if (key !== 'demo' && key !== 'live') throw new Fail(404, 'missing');
  const name = key === 'live' ? 'την αληθινή Viva' : 'τη δοκιμαστική Viva';
  if (key === 'live') await confirm();
  if (M === 'PUT') {
    const old = (await vivaFor(env, key)).keys, k = (f: keyof typeof old, max = 200) => str(b[f], f, max) || old[f];
    const keys = { client_id: k('client_id'), client_secret: k('client_secret'), source: k('source', 10), merchant_id: k('merchant_id'), api_key: k('api_key') };
    for (const f of ['client_id', 'client_secret'] as const) if (!keys[f]) throw new Fail(400, 'field', { field: f });
    if (!/^\d{4}$/.test(keys.source)) throw new Fail(400, 'field', { field: 'source' });
    if (!/^[\x20-\x7e]*$/.test(Object.values(keys).join(''))) throw new Fail(400, 'keys');
    await token({ mode: key, keys }); // Viva must accept them before they are kept
    await D.prepare('INSERT OR REPLACE INTO viva(mode,client_id,client_secret,source,merchant_id,api_key) VALUES(?,?,?,?,?,?)').bind(key, keys.client_id, keys.client_secret, keys.source, keys.merchant_id, keys.api_key).run();
    await log(env, who, `${key === 'live' ? 'ΠΡΟΣΟΧΗ: έ' : 'Έ'}βαλε κλειδιά για ${name}`); return json({ ok: true });
  }
  if (M === 'DELETE') {
    if (key === 'live' && (await paySetup(env)).mode === 'live') throw new Fail(409, 'inuse');
    await D.prepare('DELETE FROM viva WHERE mode=?').bind(key).run(); await log(env, who, `Αποσύνδεσε ${name}`); return json({ ok: true });
  }
  throw new Fail(404, 'missing');
}

/** Checks a settings value field by field, so a slip in the admin page cannot break the shop. */
function clean(key: string, v: any, s: Shop): unknown {
  const bad = (field: string) => new Fail(400, 'field', { field }), list = (x: unknown, max: number) => { if (!Array.isArray(x) || x.length > max) throw bad(key); return x; };
  switch (key) {
    // Colours are numbered, and products and orders point to the numbers: they can be switched off, not removed.
    case 'colors': if (list(v, 40).length < s.colors.length || !v.some((c: any) => c.on)) throw bad(key);
      return v.map((c: any) => { if (!/^#[0-9a-f]{6}$/i.test(c.hex)) throw bad('hex'); return { hex: c.hex.toLowerCase(), el: str(c.el, 'name', 40, 1), en: str(c.en, 'name', 40, 1), on: !!c.on }; });
    case 'materials': { const out: Shop['materials'] = {}; for (const m in s.materials) { const x = v?.[m], k = Number(x?.k); if (!(k >= .2 && k <= 10)) throw bad('k'); out[m] = { ...s.materials[m], k, on: !!x.on }; } if (!Object.values(out).some(m => m.on)) throw bad(key); return out; }
    case 'made': { const out: Shop['made'] = {}; for (const k in s.made) { out[k] = {}; for (const t in s.made[k]) out[k][t] = int(v?.[k]?.[t], 'price', 30, 1_000_000); } return out; }
    case 'tiers': return list(v, 6).map((t: any) => ({ n: int(t.n, 'n', 2, 500), off: int(t.off, 'off', 1, 90) }));
    case 'shipping': { const out = list(v, 10).map((m: any) => { if (!/^[a-z0-9-]{1,30}$/.test(m.id)) throw bad('id'); return { id: m.id, el: str(m.el, 'name', 100, 2), en: str(m.en, 'name', 100, 2), cents: int(m.cents, 'price', 0, 100_000), free: int(m.free, 'price', 0, 1_000_000), on: !!m.on }; }); if (!out.some(m => m.on)) throw bad(key); return out; }
    case 'shop': return Object.fromEntries(Object.keys(s.shop).map(k => [k, str(v?.[k], k, 200)]));
  }
  throw new Fail(404, 'missing');
}

function csv(name: string, head: string[], rows: (string | number)[][]) {
  // A leading quote stops spreadsheets from running text that starts like a formula.
  const cell = (v: string | number) => typeof v === 'number' ? String(v).replace('.', ',') : `"${(/^[=+\-@\t\r]/.test(v) ? "'" : '') + v.replaceAll('"', '""')}"`;
  return new Response('\ufeff' + [head, ...rows].map(r => r.map(cell).join(';')).join('\r\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': `attachment; filename="3d-ninja-${name}.csv"` } });
}

export async function dump(env: Env) {
  const out: Record<string, unknown> = { made: new Date().toISOString() };
  for (const t of ['settings', 'products', 'customers', 'orders', 'order_items', 'payments', 'files', 'events', 'withdrawals']) out[t] = (await env.DB.prepare(`SELECT * FROM ${t}`).all()).results.map(r => 'secret' in r ? { ...r, secret: null } : r);
  return JSON.stringify(out);
}
