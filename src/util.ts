export interface Env {
  DB: D1Database; ASSETS: Fetcher; FILES: KVNamespace;
  PAY_MODE?: string; ADMIN_PASSWORD?: string;
  VIVA_CLIENT_ID?: string; VIVA_CLIENT_SECRET?: string; VIVA_SOURCE?: string; VIVA_MERCHANT_ID?: string; VIVA_API_KEY?: string;
  RESEND_API_KEY?: string; MAIL_FROM?: string;
}
export type Lang = 'el' | 'en';
export type Two = { el: string; en: string };

/** An error whose text is safe to show to the visitor. */
export class Fail extends Error {
  constructor(public status: number, public code: string, public more: object = {}) { super(code); }
}

export const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } });

export const DAY = 864e5;

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
export const secret = (bytes = 24) => b64url(crypto.getRandomValues(new Uint8Array(bytes)));
export const hash = async (s: string) => b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));

/** Order codes leave out letters and digits that are easy to mix up. */
export function orderCode() {
  const A = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  return 'N' + [...crypto.getRandomValues(new Uint8Array(7))].map(b => A[b & 31]).join('');
}

/** Compares without revealing how much of the text matched. */
export async function same(a: string, b: string) {
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}

/** Allows `max` calls per `minutes` for a key, else fails with 429. */
export async function limit(env: Env, key: string, max: number, minutes: number) {
  const span = minutes * 6e4, win = Math.floor(Date.now() / span) * span;
  const r = await env.DB.prepare('INSERT INTO rates(key,win,n) VALUES(?,?,1) ON CONFLICT(key,win) DO UPDATE SET n=n+1 RETURNING n').bind(key, win).first<{ n: number }>();
  if (r!.n > max) throw new Fail(429, 'slow');
}
export const visitor = async (req: Request) => (await hash('ip ' + (req.headers.get('cf-connecting-ip') || 'local'))).slice(0, 16);

export async function body(req: Request, max = 200_000): Promise<any> {
  const t = await req.text();
  if (t.length > max) throw new Fail(413, 'big');
  try { const v = JSON.parse(t); if (v && typeof v === 'object') return v; } catch { /* reported below */ }
  throw new Fail(400, 'bad');
}

/** Trimmed text without control characters, or a failure naming the field. */
export function str(v: unknown, field: string, max: number, min = 0) {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim() : '';
  if (s.length < min || s.length > max) throw new Fail(400, 'field', { field });
  return s;
}
export function int(v: unknown, field: string, min: number, max: number) {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new Fail(400, 'field', { field });
  return v;
}
export const email = (v: unknown) => {
  const s = str(v, 'mail', 200, 5).toLowerCase();
  if (!/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(s)) throw new Fail(400, 'field', { field: 'mail' });
  return s;
};

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const eur = (cents: number, lang: Lang = 'el') => new Intl.NumberFormat(lang === 'el' ? 'el-GR' : 'en-IE', { style: 'currency', currency: 'EUR' }).format(cents / 100);

export const cookie = (req: Request, name: string) => (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(name + '='))?.slice(name.length + 1);
