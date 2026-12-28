import { Env, Fail, Lang, Two, body, email, eur, hash, int, json, limit, orderCode, same, secret, str, visitor } from './util';
import { Price, Product, Shop, dimOf, settings } from './shop';
import { BRIEF, FILE, FONTS, ICONS, KIND, STATUS, STYLE, USE } from './words';
import { OrderRow, orderLink, orderMail, ownerMail } from './mail';
import { Mode, openPayment, paySetup, vivaFor } from './viva';

export type Item = { kind: string; label: Two; detail: Two; spec: any; secret: string | null; qty: number; unit: number | null; files: string[] };
type FileRow = { id: string; claim: string; name: string; order_id: number | null };

const pick = <T,>(o: Record<string, T>, k: unknown, field: string): T => {
  if (typeof k !== 'string' || !Object.hasOwn(o, k)) throw new Fail(400, 'field', { field });
  return o[k];
};
const both = (f: (l: Lang) => (string | false | null | undefined)[]): Two => ({ el: f('el').filter(Boolean).join(', '), en: f('en').filter(Boolean).join(', ') });

/** Turns what the browser sent into order lines. Prices come from the database, never from the browser. */
async function lines(env: Env, s: Shop, list: any): Promise<Item[]> {
  if (!Array.isArray(list) || !list.length || list.length > 40) throw new Fail(400, 'cart');
  const ids = [...new Set(list.filter(i => i?.kind === 'item').map(i => String(i.id)))];
  const products = new Map<string, Product>();
  if (ids.length) for (const p of (await env.DB.prepare(`SELECT * FROM products WHERE active=1 AND id IN (${ids.map(() => '?')})`).bind(...ids).all<Product>()).results) products.set(p.id, p);
  const colour = (v: unknown) => { const i = int(v, 'colour', 0, s.colors.length - 1); if (!s.colors[i].on) throw new Fail(409, 'gone'); return i; };
  const file = async (f: any) => {
    const row = await env.DB.prepare("SELECT id,claim,name,order_id FROM files WHERE id=? AND purpose='customer'").bind(str(f?.id, 'file', 60, 1)).first<FileRow>();
    if (!row || row.order_id || !await same(row.claim, str(f?.claim, 'file', 80, 1))) throw new Fail(409, 'file');
    return row;
  };
  const out: Item[] = [];
  for (const i of list) {
    const qty = int(i?.n, 'qty', 1, 500);
    if (i.kind === 'item') {
      const p = products.get(String(i.id)); if (!p) throw new Fail(409, 'gone');
      const mat = pick(s.materials, i.mat, 'mat'), dim = dimOf(p), size = Number(i.s);
      if (!mat.on) throw new Fail(409, 'gone');
      const pct = Math.round(size * 100);
      if (!(size >= Price.minSize(dim) && size <= Price.maxSize(dim)) || Math.abs(size * 100 - pct) > 1e-6 || pct % 5) throw new Fail(400, 'field', { field: 'size' });
      const c1 = colour(i.c1), c2 = i.c2 == null ? null : colour(i.c2);
      out.push({
        kind: 'item', label: { el: p.name_el, en: p.name_en }, qty, secret: null, files: [], unit: Price.item(p, pct / 100, i.mat, s.materials),
        detail: both(l => [i.mat, s.colors[c1][l] + (c2 == null ? '' : ' + ' + s.colors[c2][l]), pct + '%', dim && dim.map(d => Math.round(d * pct / 100)).join(' × ') + ' mm']),
        spec: { id: p.id, mat: i.mat, c1, c2, s: pct / 100 },
      });
    } else if (i.kind === 'made') {
      const kind = pick(KIND, i.what, 'kind'); pick(pick(s.made, i.what, 'kind'), i.style, 'style');
      const qr = i.what === 'qr', c1 = colour(i.c1), c2 = colour(i.c2), wifi = qr && i.type === 'wifi';
      const word = str(i.word, 'word', 18), line2 = str(i.line2, 'word', 12), font = pick(FONTS, i.font, 'font'), icon = pick(ICONS, i.icon, 'icon');
      const url = qr && !wifi ? str(i.url, 'link', 300, 1) : '', ssid = wifi ? str(i.ssid, 'link', 32, 1) : '', pass = wifi ? str(i.pass, 'link', 63) : '';
      out.push({
        kind: 'made', label: both(l => [kind[l] + (word ? ` “${word}”` : '')]), qty, secret: pass || null, files: [], unit: Price.made(i.what, i.style, qty, s.made, s.tiers),
        detail: both(l => [STYLE[i.style][l], line2, url, ssid && 'Wi-Fi ' + ssid, `${s.colors[c1][l]} + ${s.colors[c2][l]}`, font[l], icon[l]]),
        spec: { kind: i.what, style: i.style, word, line2, font: i.font, icon: i.icon, type: wifi ? 'wifi' : 'link', url, ssid, c1, c2 },
      });
    } else if (i.kind === 'file') {
      const f = await file(i.file), note = str(i.note, 'note', 200), k = Number(i.k) || 1;
      out.push({ kind: 'file', label: FILE, detail: both(() => [f.name, note]), spec: { file: f.id, scale: k }, qty, secret: null, unit: null, files: [f.id] });
    } else if (i.kind === 'brief') {
      const text = str(i.text, 'what', 4000, 4), size = str(i.size, 'size', 100), use = pick(USE, i.use, 'use'), f = i.file ? await file(i.file) : null;
      out.push({ kind: 'brief', label: BRIEF, detail: both(l => [text, size, use[l], f?.name]), spec: { text, size, use: i.use, file: f?.id ?? null }, qty, secret: null, unit: null, files: f ? [f.id] : [] });
    } else throw new Fail(400, 'cart');
  }
  const files = out.flatMap(i => i.files);
  if (new Set(files).size !== files.length) throw new Fail(400, 'cart');
  return out;
}

export async function placeOrder(env: Env, req: Request, origin: string) {
  const b = await body(req), who = b.who ?? {}, me = await visitor(req);
  if (b.site) throw new Fail(400, 'bad'); // hidden field that only bots fill in
  const lang: Lang = b.lang === 'en' ? 'en' : 'el', idem = str(b.idem, 'idem', 60, 16);
  const again = await env.DB.prepare('SELECT * FROM orders WHERE idem=?').bind(idem).first<OrderRow>();
  if (again) return json({ code: again.code, link: orderLink(origin, again), quote: again.status === 'quote' });
  const c = { name: str(who.name, 'name', 100, 2), email: email(who.mail), phone: str(who.tel, 'tel', 30, 6), addr: str(who.addr, 'addr', 200, 5), city: str(who.city, 'city', 80, 2), zip: str(who.zip, 'zip', 12, 4) };
  if (b.terms !== true) throw new Fail(400, 'field', { field: 'terms' });
  await limit(env, 'order ' + me, 30, 60); await limit(env, 'order ' + await hash(c.email), 12, 60);

  const s = await settings(env), items = await lines(env, s, b.items);
  const m = s.shipping.find(x => x.id === b.ship && x.on); if (!m) throw new Fail(409, 'gone');
  const quote = items.some(i => i.unit == null), sum = items.reduce((t, i) => t + (i.unit ?? 0) * i.qty, 0);
  const ship = Price.ship(m, sum), total = sum + ship;
  if (total !== b.total) throw new Fail(409, 'price', { total });

  const now = Date.now(), code = orderCode(), token = secret(), status = quote ? 'quote' : 'new', D = env.DB;
  const id = '(SELECT id FROM orders WHERE code=?)';
  // One batch is one transaction: either the whole order is saved or nothing is.
  await D.batch([
    D.prepare('INSERT INTO customers(email,name,phone,lang,created) VALUES(?,?,?,?,?) ON CONFLICT(email) DO NOTHING').bind(c.email, c.name, c.phone, lang, now),
    D.prepare(`INSERT INTO orders(code,token,idem,customer_id,status,lang,name,email,phone,addr,city,zip,ship,ship_name,ship_cents,items_cents,total_cents,note,created)
      VALUES(?,?,?,(SELECT id FROM customers WHERE email=?),?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(code, token, idem, c.email, status, lang, c.name, c.email, c.phone, c.addr, c.city, c.zip, m.id, m[lang], ship, sum, total, str(b.note, 'note', 1000), now),
    ...items.map(i => D.prepare(`INSERT INTO order_items(order_id,kind,label,detail,spec,secret,qty,unit_cents) VALUES(${id},?,?,?,?,?,?,?)`)
      .bind(code, i.kind, JSON.stringify(i.label), JSON.stringify(i.detail), JSON.stringify(i.spec), i.secret, i.qty, i.unit)),
    ...items.flatMap(i => i.files).map(f => D.prepare(`UPDATE files SET order_id=${id} WHERE id=? AND order_id IS NULL`).bind(code, f)),
    D.prepare(`INSERT INTO events(order_id,text,created) VALUES(${id},?,?)`).bind(code, quote ? 'Νέο αίτημα προσφοράς' : 'Νέα παραγγελία', now),
  ]);
  const o = (await D.prepare('SELECT * FROM orders WHERE code=?').bind(code).first<OrderRow>())!;
  await orderMail(env, origin, o, quote ? 'asked' : 'placed');
  if (quote) await ownerMail(env, s.shop.email, origin, o, 'Νέο αίτημα προσφοράς');
  return json({ code, link: orderLink(origin, o), quote });
}

/** The order that belongs to a private link. A wrong code and a wrong key look the same. */
export async function byLink(env: Env, req: Request, code: string, key: unknown) {
  await limit(env, 'link ' + await visitor(req), 120, 10);
  const o = await env.DB.prepare('SELECT * FROM orders WHERE code=?').bind(code).first<OrderRow>();
  if (!o || typeof key !== 'string' || !await same(o.token, key)) throw new Fail(404, 'order');
  return o;
}

export async function viewOrder(env: Env, o: OrderRow) {
  const p = await paySetup(env);
  const { results } = await env.DB.prepare('SELECT kind,label,detail,qty,unit_cents FROM order_items WHERE order_id=? ORDER BY id').bind(o.id).all<any>();
  return json({
    code: o.code, status: o.status, statusText: STATUS[o.status], lang: o.lang, name: o.name, addr: [o.addr, o.zip, o.city].join(', '), ship: o.ship_name, tracking: o.tracking, created: o.created,
    shipCents: o.ship_cents, total: o.total_cents, mode: p.mode, payOn: p.on,
    items: results.map(i => ({ kind: i.kind, label: JSON.parse(i.label), detail: JSON.parse(i.detail), qty: i.qty, unit: i.unit_cents })),
  });
}

export async function startPayment(env: Env, o: OrderRow, origin: string) {
  if (o.status !== 'new' || o.total_cents < 30) throw new Fail(409, 'state');
  const setup = await paySetup(env); if (!setup.on) throw new Fail(503, 'payoff');
  await limit(env, 'pay ' + o.id, 20, 60);
  const p = await openPayment(await vivaFor(env, setup.mode), o, origin), now = Date.now();
  await env.DB.prepare("INSERT INTO payments(order_id,provider,ref,amount,status,created,updated) VALUES(?,?,?,?,'open',?,?)").bind(o.id, setup.mode, p.ref, o.total_cents, now, now).run();
  return json({ url: p.url });
}

/** Records a confirmed payment. A payment made in a test can never settle one for real money. Safe to call many times for the same payment. */
export async function settle(env: Env, origin: string, t: { mode: Mode; ref: string; txn: string; cents: number }): Promise<OrderRow | null> {
  const D = env.DB, now = Date.now();
  const p = await D.prepare('SELECT * FROM payments WHERE ref=? AND provider=?').bind(t.ref, t.mode).first<{ id: number; order_id: number; amount: number; status: string }>();
  if (!p) return null;
  const get = () => D.prepare('SELECT * FROM orders WHERE id=?').bind(p.order_id).first<OrderRow>();
  const log = (text: string) => D.prepare('INSERT INTO events(order_id,text,created) VALUES(?,?,?)').bind(p.order_id, text, now).run();
  const next = t.cents === p.amount ? 'paid' : 'mismatch';
  // Both rows change in one transaction, and only the first notice for a payment changes anything.
  const [mine, done] = await D.batch([
    D.prepare("UPDATE payments SET status=?,txn=?,updated=? WHERE id=? AND status='open'").bind(next, t.txn, now, p.id),
    D.prepare("UPDATE orders SET status='paid',paid_at=? WHERE id=? AND status='new' AND total_cents=? AND EXISTS(SELECT 1 FROM payments WHERE id=? AND status='paid' AND txn=?)").bind(now, p.order_id, t.cents, p.id, t.txn),
  ]);
  if (!mine.meta.changes) return get();
  const s = await settings(env);
  if (next === 'mismatch') { await log(`ΠΡΟΣΟΧΗ: πληρώθηκαν ${eur(t.cents)} αντί για ${eur(p.amount)}`); await ownerMail(env, s.shop.email, origin, (await get())!, 'Διαφορετικό ποσό πληρωμής'); return get(); }
  const o = (await get())!;
  if (done.meta.changes) {
    await log(`Πληρώθηκε ${eur(t.cents)}${t.mode === 'live' ? '' : ' (δοκιμή, χωρίς αληθινά χρήματα)'}`);
    await orderMail(env, origin, o, 'paid'); await ownerMail(env, s.shop.email, origin, o, 'Νέα πληρωμένη παραγγελία');
  } else {
    await log(`ΠΡΟΣΟΧΗ: ήρθε και άλλη πληρωμή ${eur(t.cents)}. Χρειάζεται επιστροφή χρημάτων από τη Viva.`);
    await ownerMail(env, s.shop.email, origin, o, 'Πληρωμή που θέλει επιστροφή');
  }
  return o;
}
