import { Env, Lang, esc, eur } from './util';
import { Product, Shop, dimOf, settings } from './shop';
import { Mode } from './viva';

const html = (body: string, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } });

const T = {
  el: { all: 'Όλα τα σχέδια', pick: 'Διάλεξε χρώμα, υλικό και μέγεθος', dims: 'Διαστάσεις', mat: 'Προτεινόμενο υλικό', time: 'Εκτύπωση', hours: 'ώρες περίπου', weight: 'Υλικό', from: 'Στο βασικό μέγεθος', same: 'Από την ίδια ομάδα', render: 'Φωτορεαλιστικές απεικονίσεις από το 3D αρχείο, όχι φωτογραφίες.', ship: 'Αποστολή', free: 'δωρεάν από', other: 'English' },
  en: { all: 'All designs', pick: 'Choose colour, material and size', dims: 'Dimensions', mat: 'Suggested material', time: 'Print time', hours: 'hours, about', weight: 'Plastic', from: 'At the listed size', same: 'From the same group', render: 'Photorealistic renders from the 3D file, not photographs.', ship: 'Delivery', free: 'free from', other: 'Ελληνικά' },
};
const url = (id: string, l: Lang) => `${l === 'en' ? '/en' : ''}/p/${id}`;

/** One page per product, complete without scripts, so search engines and shared links show it properly. */
export async function productPage(env: Env, id: string, l: Lang, origin: string, live: boolean) {
  const p = await env.DB.prepare('SELECT * FROM products WHERE id=? AND active=1').bind(id).first<Product>(); if (!p) return null;
  const [s, near] = await Promise.all([settings(env), env.DB.prepare('SELECT id,name_el,name_en,price,photos FROM products WHERE cat=? AND id<>? AND active=1 ORDER BY sort LIMIT 4').bind(p.cat, id).all<Product>()]);
  const t = T[l], name = l === 'el' ? p.name_el : p.name_en, text = l === 'el' ? p.text_el : p.text_en, photos: string[] = JSON.parse(p.photos), dim = dimOf(p), cat = s.cats.find(c => c.id === p.cat), m = s.shipping.find(x => x.on), o: Lang = l === 'el' ? 'en' : 'el';
  const nf = (n: number) => new Intl.NumberFormat(l === 'el' ? 'el-GR' : 'en-IE', { maximumFractionDigits: 1 }).format(n);
  const data = { '@context': 'https://schema.org', '@type': 'Product', name, description: text, image: photos.map(x => origin + x), brand: { '@type': 'Brand', name: '3D Ninja' }, offers: { '@type': 'Offer', price: (p.price / 100).toFixed(2), priceCurrency: 'EUR', availability: 'https://schema.org/MadeToOrder', url: origin + url(id, l) } };
  const row = (k: string, v: string) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`;
  return html(`<!DOCTYPE html>
<html lang="${l}"><head><meta charset="utf-8"><title>${esc(name)} | 3D Ninja</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#000000">${live ? '' : '<meta name="robots" content="noindex">'}
<meta name="description" content="${esc(`${name}. ${text} ${eur(p.price, l)}.`)}">
<link rel="canonical" href="${origin + url(id, l)}"><link rel="alternate" hreflang="el" href="${origin + url(id, 'el')}"><link rel="alternate" hreflang="en" href="${origin + url(id, 'en')}">
<meta property="og:title" content="${esc(name)}"><meta property="og:description" content="${esc(text)}"><meta property="og:type" content="product">${photos[0] ? `<meta property="og:image" content="${esc(origin + photos[0])}">` : ''}
<link rel="stylesheet" href="/css/fonts.css"><link rel="stylesheet" href="/css/site.css"><link rel="stylesheet" href="/css/shop.css">
<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script></head>
<body><header><a class="logo" href="/" translate="no">3D Ninja</a><a class="hlink" href="/#catalog">${t.all}</a><a class="hlink" href="${url(id, o)}" hreflang="${o}" lang="${o}">${t.other}</a></header>
<main class="ppage"><div class="pshots">${photos.map((x, i) => `<img src="${esc(x)}" alt="${esc(name)}" width="720" height="720"${i ? ' loading="lazy"' : ''}>`).join('')}</div>
<div class="pinfo"><p class="crumb">${esc(cat?.[l])}</p><h1>${esc(name)}</h1><p class="lead">${esc(text)}</p><p class="pp"><strong>${eur(p.price, l)}</strong> <span>${t.from}</span></p>
<p><a class="btn go" href="/?p=${id}">${t.pick}</a></p>
<dl>${dim ? row(t.dims, dim.map(nf).join(' × ') + ' mm') : ''}${row(t.mat, p.mat)}${p.grams ? row(t.weight, nf(Math.max(1, p.grams)) + ' g') : ''}${p.hours ? row(t.time, `${nf(p.hours)} ${t.hours}`) : ''}${m ? row(t.ship, eur(m.cents, l) + (m.free ? `, ${t.free} ${eur(m.free, l)}` : '')) : ''}</dl><p class="small">${t.render}</p></div>
${near.results.length ? `<section class="pnear"><h2>${t.same}</h2><div class="same">${near.results.map(n => { const nn = l === 'el' ? n.name_el : n.name_en, ph = JSON.parse(n.photos)[0]; return `<a href="${url(n.id, l)}">${ph ? `<img src="${esc(ph)}" alt="" width="720" height="720" loading="lazy">` : ''}<b>${esc(nn)}</b><span>${eur(n.price, l)}</span></a>`; }).join('')}</div></section>` : ''}</main></body></html>`);
}

export async function sitemap(env: Env, origin: string) {
  const { results } = await env.DB.prepare('SELECT id FROM products WHERE active=1 ORDER BY sort').all<{ id: string }>();
  const u = [origin + '/', ...results.flatMap(p => [origin + url(p.id, 'el'), origin + url(p.id, 'en')])];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${u.map(x => `<url><loc>${esc(x)}</loc></url>`).join('')}</urlset>`, { headers: { 'content-type': 'application/xml' } });
}

/** Stands in for the payment page until test keys exist. It asks for no card details. */
export function simPage(ref: string, code: string, cents: number, l: Lang) {
  const g = l === 'el';
  return html(`<!DOCTYPE html><html lang="${l}"><head><meta charset="utf-8"><title>${g ? 'Δοκιμαστική πληρωμή' : 'Test payment'}</title><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/css/fonts.css"><link rel="stylesheet" href="/css/site.css"><link rel="stylesheet" href="/css/shop.css"></head><body><header><span class="logo">3D Ninja</span></header>
<main class="narrow"><h1>${g ? 'Δοκιμαστική πληρωμή' : 'Test payment'}</h1><p>${g ? 'Εδώ θα ανοίγει η σελίδα της Viva. Δεν χρεώνεσαι και δεν ζητάμε κάρτα.' : 'Viva’s page will open here. You are not charged and no card is asked for.'}</p>
<p class="pp"><strong>${eur(cents, l)}</strong> <span>${esc(code)}</span></p>
<form method="post" action="/test-pay" class="row"><input type="hidden" name="ref" value="${esc(ref)}"><button class="btn go" name="ok" value="1">${g ? 'Πλήρωσε δοκιμαστικά' : 'Pay as a test'}</button><button class="btn line" name="ok" value="0">${g ? 'Κάνε την να αποτύχει' : 'Make it fail'}</button></form></main></body></html>`);
}
