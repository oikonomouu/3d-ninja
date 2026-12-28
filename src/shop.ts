import '../public/js/price.js';
import { Env, Two } from './util';

export type Product = {
  id: string; cat: string; name_el: string; name_en: string; text_el: string; text_en: string; price: number; mat: string;
  c1: number; c2: number; yaw: number; dim: string | null; grams: number | null; support: number | null; hours: number | null;
  photos: string; model: string | null; stl: string | null; active: number; sort: number;
};
export type Shop = {
  colors: (Two & { hex: string; on: boolean })[];
  materials: Record<string, Two & { k: number; deg: number; for: string[]; on: boolean }>;
  cats: { id: string; el: string; en: string; tel: string; ten: string }[];
  made: Record<string, Record<string, number>>;
  tiers: { n: number; off: number }[];
  shipping: (Two & { id: string; cents: number; free: number; on: boolean })[];
  shop: { name: string; legal: string; vat: string; gemi: string; addr: string; email: string; phone: string; days: string };
};
type Rules = {
  item(p: { price: number; mat: string }, s: number, mat: string, mats: Shop['materials']): number;
  maxSize(dim: number[] | null): number; minSize(dim: number[] | null): number;
  made(kind: string, style: string, n: number, made: Shop['made'], tiers: Shop['tiers']): number;
  ship(m: { cents: number; free: number }, items: number): number;
};
export const Price = (globalThis as unknown as { Price: Rules }).Price;

export async function settings(env: Env): Promise<Shop> {
  const { results } = await env.DB.prepare('SELECT key,value FROM settings').all<{ key: string; value: string }>();
  return Object.fromEntries(results.map(r => [r.key, JSON.parse(r.value)])) as Shop;
}
export const dimOf = (p: Product): number[] | null => p.dim ? JSON.parse(p.dim) : null;

export const publicProduct = (p: Product) => ({
  id: p.id, cat: p.cat, name: { el: p.name_el, en: p.name_en }, text: { el: p.text_el, en: p.text_en },
  price: p.price, mat: p.mat, c1: p.c1, c2: p.c2, yaw: p.yaw, photos: JSON.parse(p.photos), model: p.model,
  dim: dimOf(p), g: p.grams, sup: p.support, h: p.hours,
});

/** The catalogue as a script, so the page can draw itself without waiting for a second request. */
export async function shopScript(env: Env, pay: { mode: string; on: boolean }) {
  const [s, p] = await Promise.all([settings(env), env.DB.prepare('SELECT * FROM products WHERE active=1 ORDER BY sort,id').all<Product>()]);
  const data = { colors: s.colors, materials: s.materials, cats: s.cats, made: s.made, tiers: s.tiers, shipping: s.shipping.filter(x => x.on), shop: s.shop, items: p.results.map(publicProduct), mode: pay.mode, payOn: pay.on };
  return new Response(`const SHOP=${JSON.stringify(data)};`, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache' } });
}
