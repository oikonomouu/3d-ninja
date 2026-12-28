import { Env, Fail, body, hash, json, limit, secret, str, visitor } from './util';
import { openSession } from './account';

export type Who = { id: number | null; name: string; owner: boolean };
type Member = { id: number; name: string };
const INVITE = 48 * 36e5;

export const log = (env: Env, who: Who, text: string) => env.DB.prepare('INSERT INTO admin_log(who,text,created) VALUES(?,?,?)').bind(who.name, text, Date.now()).run();

/** Finds the person a sign-in code belongs to. */
export const byCode = async (env: Env, code: string) => env.DB.prepare('SELECT id,name FROM members WHERE code_hash=?').bind(await hash('member ' + code)).first<Member>();

/** Swaps an invitation for a personal code. The invitation works once, and the code is shown only here. */
export async function join(env: Env, req: Request) {
  await limit(env, 'join ' + await visitor(req), 10, 60);
  const key = await hash(str((await body(req)).key, 'key', 100, 20)), code = secret(18), now = Date.now();
  const m = await env.DB.prepare('UPDATE members SET code_hash=?,invite_hash=NULL,invite_until=NULL,seen=? WHERE invite_hash=? AND invite_until>? RETURNING id,name').bind(await hash('member ' + code), now, key, now).first<Member>();
  if (!m) throw new Fail(403, 'invite');
  await env.DB.prepare('DELETE FROM sessions WHERE member_id=?').bind(m.id).run();
  await log(env, { ...m, owner: false }, 'Πήρε τον προσωπικό κωδικό του και μπήκε');
  return json({ name: m.name, code }, 200, { 'set-cookie': await openSession(env, 'admin', { member: m.id }) });
}

/** Only the owner gets here. */
export async function team(env: Env, req: Request, who: Who, key: string | undefined, origin: string) {
  const M = req.method, D = env.DB, now = Date.now();
  if (!key && M === 'GET') {
    const [m, l] = await D.batch<any>([D.prepare('SELECT id,name,code_hash IS NOT NULL ready,invite_until,created,seen FROM members ORDER BY id'), D.prepare('SELECT who,text,created FROM admin_log ORDER BY id DESC LIMIT 200')]);
    return json({ members: m.results, log: l.results });
  }
  // After "#" the key stays in the browser and out of server logs.
  const t = secret(32), link = `${origin}/admin#join-${t}`;
  if (!key && M === 'POST') {
    const name = str((await body(req)).name, 'name', 40, 2);
    if ((await D.prepare('SELECT COUNT(*) n FROM members').first<{ n: number }>())!.n >= 20) throw new Fail(409, 'many');
    if (name === who.name || await D.prepare('SELECT 1 FROM members WHERE name=?').bind(name).first()) throw new Fail(409, 'taken');
    await D.prepare('INSERT INTO members(name,invite_hash,invite_until,created) VALUES(?,?,?,?)').bind(name, await hash(t), now + INVITE, now).run();
    await log(env, who, `Έφτιαξε πρόσβαση για: ${name}`);
    return json({ link });
  }
  const m = await D.prepare('SELECT id,name FROM members WHERE id=?').bind(Number(key) || 0).first<Member>(); if (!m) throw new Fail(404, 'missing');
  if (M === 'POST') {
    // A new invitation also shuts the old code, so it can be used when a code is lost or has leaked.
    await D.batch([D.prepare('UPDATE members SET code_hash=NULL,invite_hash=?,invite_until=? WHERE id=?').bind(await hash(t), now + INVITE, m.id), D.prepare('DELETE FROM sessions WHERE member_id=?').bind(m.id)]);
    await log(env, who, `Έβγαλε νέο σύνδεσμο για: ${m.name}`);
    return json({ link });
  }
  if (M === 'DELETE') {
    await D.batch([D.prepare('DELETE FROM sessions WHERE member_id=?').bind(m.id), D.prepare('DELETE FROM members WHERE id=?').bind(m.id)]);
    await log(env, who, `Έκλεισε την πρόσβαση: ${m.name}`);
    return json({ ok: true });
  }
  throw new Fail(404, 'missing');
}
