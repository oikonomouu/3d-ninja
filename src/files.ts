import { Env, Fail, json, limit, secret, str, visitor } from './util';

const TYPES: Record<string, string> = { stl: 'model/stl', obj: 'model/obj', '3mf': 'model/3mf', step: 'model/step', stp: 'model/step', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic' };
export const MAX = 24 * 1024 * 1024; // the free file store takes up to 25 MiB per file

/** Streams an upload into the file store. `purpose`: customer (private), photo and model (shown in the shop), stl (admin only). */
export async function upload(env: Env, req: Request, purpose: string) {
  const name = str(new URL(req.url).searchParams.get('name'), 'file', 200, 1).replace(/[\\/]/g, '_'), type = TYPES[name.split('.').pop()!.toLowerCase()];
  const ok = type && (purpose === 'customer' || (purpose === 'photo' ? /jpeg|png|webp/.test(type) : purpose === 'model' || purpose === 'stl' ? type === 'model/stl' : false));
  if (!ok) throw new Fail(400, 'type');
  const size = Number(req.headers.get('content-length'));
  if (!req.body || !(size > 0)) throw new Fail(411, 'bad');
  if (size > MAX) throw new Fail(413, 'big');
  if (purpose === 'customer') { const me = await visitor(req); await limit(env, 'file ' + me, 20, 60); await limit(env, 'file all', 200, 1440); }
  const id = secret(18), claim = secret();
  await env.FILES.put('file/' + id, req.body);
  await env.DB.prepare('INSERT INTO files(id,claim,purpose,name,size,type,created) VALUES(?,?,?,?,?,?,?)').bind(id, claim, purpose, name, size, type, Date.now()).run();
  return json({ id, claim, name });
}

/** Shop photos and models are public. Everything else goes only to the admin, as a download. */
export async function download(env: Env, id: string, admin: boolean) {
  const f = await env.DB.prepare('SELECT name,type,purpose FROM files WHERE id=?').bind(id).first<{ name: string; type: string; purpose: string }>();
  const open = f?.purpose === 'photo' || f?.purpose === 'model';
  if (!f || !(admin || open)) throw new Fail(404, 'file');
  const data = await env.FILES.get('file/' + id, 'stream'); if (!data) throw new Fail(404, 'file');
  return new Response(data, { headers: {
    'content-type': f.purpose === 'photo' ? f.type : 'application/octet-stream', 'x-content-type-options': 'nosniff',
    'content-disposition': `${f.purpose === 'photo' ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    'cache-control': open ? 'public, max-age=31536000, immutable' : 'no-store',
  } });
}
export async function removeFile(env: Env, id: string) {
  await env.FILES.delete('file/' + id); await env.DB.prepare('DELETE FROM files WHERE id=?').bind(id).run();
}
