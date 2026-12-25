import { Env, Lang, eur } from './util';
import { STATUS } from './words';

/** Emails are always kept in the outbox. They are sent only when a mail service is set up. */
export async function mail(env: Env, m: { to: string; subject: string; body: string; order?: number; private?: boolean }) {
  if (!m.to) return;
  const ready = !!(env.RESEND_API_KEY && env.MAIL_FROM);
  let status = 'held', error: string | null = null;
  if (ready) try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM, to: [m.to], subject: m.subject, text: m.body }),
    });
    status = r.ok ? 'sent' : 'failed'; if (!r.ok) error = `${r.status} ${(await r.text()).slice(0, 300)}`;
  } catch (e) { status = 'failed'; error = String(e).slice(0, 300); }
  // A sign-in link that has gone out must not stay readable here.
  const kept = m.private && ready ? '(σύνδεσμος εισόδου, δεν φυλάσσεται)' : m.body;
  await env.DB.prepare('INSERT INTO outbox(rcpt,subject,body,order_id,status,error,created) VALUES(?,?,?,?,?,?,?)').bind(m.to, m.subject, kept, m.order ?? null, status, error, Date.now()).run();
}

export type OrderRow = {
  id: number; code: string; token: string; customer_id: number; status: string; lang: Lang; name: string; email: string; phone: string; addr: string; city: string; zip: string;
  ship: string; ship_name: string; ship_cents: number; items_cents: number; total_cents: number; note: string; tracking: string; admin_note: string; created: number; paid_at: number | null; sent_at: number | null;
};
export const orderLink = (origin: string, o: { code: string; token: string }) => `${origin}/order?c=${o.code}&k=${o.token}`;

const TEXT: Record<string, { el: [string, string]; en: [string, string] }> = {
  placed: { el: ['Λάβαμε την παραγγελία σου', 'Η παραγγελία σου καταχωρήθηκε και περιμένει πληρωμή. Από τον σύνδεσμο μπορείς να πληρώσεις και να δεις την πορεία της.'], en: ['We have your order', 'Your order is in and waiting for payment. Use the link to pay and to follow it.'] },
  asked: { el: ['Λάβαμε το αίτημά σου', 'Θα δούμε τι χρειάζεσαι και θα σου στείλουμε τιμή. Δεν έχεις χρεωθεί τίποτα.'], en: ['We have your request', 'We will look at what you need and send you a price. Nothing has been charged.'] },
  quoted: { el: ['Η προσφορά σου είναι έτοιμη', 'Βάλαμε τιμή στο αίτημά σου. Δες την και, αν συμφωνείς, πλήρωσε από τον σύνδεσμο.'], en: ['Your quote is ready', 'Your request now has a price. Take a look and, if you agree, pay from the link.'] },
  paid: { el: ['Η πληρωμή έγινε', 'Η πληρωμή σου επιβεβαιώθηκε. Θα σου γράψουμε μόλις σταλεί.'], en: ['Payment received', 'Your payment is confirmed. We will write to you when it ships.'] },
  sent: { el: ['Η παραγγελία σου στάλθηκε', 'Το δέμα σου έφυγε.'], en: ['Your order has shipped', 'Your parcel is on its way.'] },
};
export async function orderMail(env: Env, origin: string, o: OrderRow, what: string) {
  const l = o.lang, t = TEXT[what][l], total = what === 'asked' ? [] : [`${l === 'el' ? 'Σύνολο' : 'Total'}: ${eur(o.total_cents, l)}`];
  await mail(env, {
    to: o.email, order: o.id, subject: `${t[0]} (${o.code})`,
    body: [t[1], '', `${l === 'el' ? 'Παραγγελία' : 'Order'}: ${o.code}`, ...total, ...(what === 'sent' && o.tracking ? [`${l === 'el' ? 'Αριθμός αποστολής' : 'Tracking number'}: ${o.tracking}`] : []), '', orderLink(origin, o), '', '3D Ninja'].join('\n'),
  });
}
export async function ownerMail(env: Env, to: string, origin: string, o: OrderRow, subject: string) {
  await mail(env, { to, order: o.id, subject: `${subject} (${o.code})`, body: [`${o.name}, ${eur(o.total_cents)}`, STATUS[o.status].el, '', `${origin}/admin#order-${o.id}`].join('\n') });
}
