import { Env, Fail, Lang, body, cookie, email, hash, json, limit, secret, str, visitor } from './util';
import { mail, orderLink, OrderRow, ownerMail } from './mail';
import { settings } from './shop';
import { STATUS } from './words';
import type { Who } from './team';

const LIFE = { admin: 12 * 36e5, customer: 30 * 864e5 };
export const OWNER: Who = { id: null, name: 'Ιδιοκτήτης', owner: true };
type Role = keyof typeof LIFE;
const NAME = (r: Role) => `__Host-${r}`;

/** An owner session is tied to the owner password, so changing the password ends it. */
const stamp = (env: Env, t: string) => hash(`${t} ${env.ADMIN_PASSWORD}`);

export async function openSession(env: Env, role: Role, of: { customer?: number; member?: number } = {}) {
  const t = secret(32), owner = role === 'admin' && !of.member;
  await env.DB.prepare('INSERT INTO sessions(hash,role,customer_id,member_id,stamp,expires) VALUES(?,?,?,?,?,?)').bind(await hash(t), role, of.customer ?? null, of.member ?? null, owner ? await stamp(env, t) : null, Date.now() + LIFE[role]).run();
  return `${NAME(role)}=${t}; Path=/; Secure; HttpOnly; SameSite=${role === 'admin' ? 'Strict' : 'Lax'}; Max-Age=${LIFE[role] / 1000}`;
}
export async function session(env: Env, req: Request, role: Role) {
  const t = cookie(req, NAME(role));
  return t ? env.DB.prepare('SELECT customer_id FROM sessions WHERE hash=? AND role=? AND expires>?').bind(await hash(t), role, Date.now()).first<{ customer_id: number | null }>() : null;
}
/** Who is signed in to the admin area: the owner, or a person who still has access. */
export async function adminUser(env: Env, req: Request): Promise<Who | null> {
  const t = cookie(req, NAME('admin')); if (!t) return null;
  const s = await env.DB.prepare("SELECT s.member_id,s.stamp,m.name FROM sessions s LEFT JOIN members m ON m.id=s.member_id WHERE s.hash=? AND s.role='admin' AND s.expires>?").bind(await hash(t), Date.now()).first<{ member_id: number | null; stamp: string | null; name: string | null }>();
  if (!s) return null;
  if (s.member_id) return s.name ? { id: s.member_id, name: s.name, owner: false } : null;
  return env.ADMIN_PASSWORD && s.stamp === await stamp(env, t) ? OWNER : null;
}
export async function closeSession(env: Env, req: Request, role: Role) {
  const t = cookie(req, NAME(role));
  if (t) await env.DB.prepare('DELETE FROM sessions WHERE hash=?').bind(await hash(t)).run();
  return json({ ok: true }, 200, { 'set-cookie': `${NAME(role)}=; Path=/; Secure; HttpOnly; Max-Age=0` });
}

/** Emails a sign-in link. The answer is the same whether or not the address has orders. */
export async function askLogin(env: Env, req: Request, origin: string) {
  const b = await body(req), to = email(b.mail), lang: Lang = b.lang === 'en' ? 'en' : 'el';
  await limit(env, 'login ' + await visitor(req), 10, 60); await limit(env, 'login ' + await hash(to), 5, 60);
  if (await env.DB.prepare('SELECT 1 FROM customers WHERE email=?').bind(to).first()) {
    const t = secret(32);
    await env.DB.prepare('INSERT INTO logins(hash,email,expires) VALUES(?,?,?)').bind(await hash(t), to, Date.now() + 20 * 6e4).run();
    // After "#" the key stays in the browser and out of server logs.
    const link = `${origin}/account#${t}`;
    await mail(env, { to, private: true, subject: lang === 'el' ? 'Είσοδος στο 3D Ninja' : 'Sign in to 3D Ninja', body: (lang === 'el' ? ['Πάτησε τον σύνδεσμο για να μπεις. Ισχύει για 20 λεπτά και μία φορά.', link, 'Αν δεν το ζήτησες εσύ, αγνόησε αυτό το μήνυμα.'] : ['Open the link to sign in. It works once, for 20 minutes.', link, 'If you did not ask for this, ignore this message.']).join('\n\n') });
  }
  return json({ ok: true });
}
export async function login(env: Env, req: Request) {
  const b = await body(req); await limit(env, 'enter ' + await visitor(req), 30, 60);
  const r = await env.DB.prepare('DELETE FROM logins WHERE hash=? AND expires>? RETURNING email').bind(await hash(str(b.key, 'key', 100, 20)), Date.now()).first<{ email: string }>();
  const c = r && await env.DB.prepare('SELECT id FROM customers WHERE email=?').bind(r.email).first<{ id: number }>();
  if (!c) throw new Fail(403, 'login');
  return json({ ok: true }, 200, { 'set-cookie': await openSession(env, 'customer', { customer: c.id }) });
}
export async function me(env: Env, req: Request, origin: string) {
  const s = await session(env, req, 'customer'); if (!s) throw new Fail(401, 'login');
  const c = await env.DB.prepare('SELECT email,name FROM customers WHERE id=?').bind(s.customer_id).first<{ email: string; name: string }>(); if (!c) throw new Fail(401, 'login');
  const { results } = await env.DB.prepare('SELECT code,token,status,total_cents,created FROM orders WHERE customer_id=? ORDER BY created DESC LIMIT 100').bind(s.customer_id).all<OrderRow>();
  return json({ ...c, orders: results.map(o => ({ code: o.code, link: orderLink(origin, o), status: STATUS[o.status], total: o.total_cents, quote: o.status === 'quote', created: o.created })) });
}

/** Withdrawal statement. It is always recorded and confirmed, even when the order code does not match. */
export async function withdraw(env: Env, req: Request, origin: string) {
  const b = await body(req), to = email(b.mail), name = str(b.name, 'name', 100, 2), code = str(b.code, 'code', 20, 4).toUpperCase(), text = str(b.text, 'text', 2000), now = Date.now(), lang: Lang = b.lang === 'en' ? 'en' : 'el';
  await limit(env, 'withdraw ' + await visitor(req), 5, 60); await limit(env, 'withdraw ' + await hash(to), 5, 60);
  const o = await env.DB.prepare('SELECT * FROM orders WHERE code=? AND email=?').bind(code, to).first<OrderRow>();
  await env.DB.prepare('INSERT INTO withdrawals(order_id,code,name,email,text,created) VALUES(?,?,?,?,?,?)').bind(o?.id ?? null, code, name, to, text, now).run();
  if (o) await env.DB.prepare('INSERT INTO events(order_id,text,created) VALUES(?,?,?)').bind(o.id, 'Δήλωση υπαναχώρησης από τον πελάτη', now).run();
  const when = new Date(now).toLocaleString(lang === 'el' ? 'el-GR' : 'en-GB', { timeZone: 'Europe/Athens' });
  await mail(env, { to, order: o?.id, subject: lang === 'el' ? `Λάβαμε τη δήλωση υπαναχώρησης (${code})` : `We have your withdrawal statement (${code})`, body: [lang === 'el' ? `Λάβαμε στις ${when} τη δήλωσή σου ότι υπαναχωρείς από την αγορά.` : `On ${when} we received your statement that you withdraw from the purchase.`, '', name, code, text, '', '3D Ninja'].join('\n') });
  if (o) await ownerMail(env, (await settings(env)).shop.email, origin, o, 'Δήλωση υπαναχώρησης');
  return json({ ok: true, when });
}
