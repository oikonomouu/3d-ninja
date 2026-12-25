# 3D Ninja

Κατάστημα για 3D εκτυπώσεις, σε ελληνικά και αγγλικά. Τρέχει στο Cloudflare: στατικές σελίδες, ένας Worker σε TypeScript, βάση D1 (SQL) και χώρος αρχείων KV.

Κάθε push στον κλάδο `shop` χτίζεται και ανεβαίνει μόνο του από το Cloudflare (Worker `3d-ninja`, deploy command `npm run deploy`).

- `public/`: σελίδες, εμφάνιση, 3D μοντέλα. `js/price.js` είναι οι κανόνες τιμών, κοινοί για σελίδα και server.
- `src/`: ο server. `orders.ts` παραγγελίες, `viva.ts` πληρωμές, `admin.ts` διαχείριση, `account.ts` πελάτες.
- `migrations/`: η βάση. Κάθε αλλαγή της μπαίνει σε νέο αρχείο.
- `test/`: έλεγχοι, με εικονική Viva.

```
npm install
npm run dev      # http://localhost:8787
npm run check && npm test
npm run deploy   # ανέβασμα και ενημέρωση της βάσης
```

## Κλειδιά

Μπαίνουν μόνο στο Cloudflare, στις ρυθμίσεις του Worker ως Secret. Ποτέ εδώ: το repo είναι δημόσιο.

| Όνομα | Τι είναι |
| --- | --- |
| `ADMIN_PASSWORD` | Κωδικός για το `/admin`, τουλάχιστον 12 χαρακτήρες |
| `VIVA_CLIENT_ID`, `VIVA_CLIENT_SECRET` | Smart Checkout credentials |
| `VIVA_SOURCE` | Τετραψήφιος κωδικός της πηγής πληρωμών |
| `VIVA_MERCHANT_ID`, `VIVA_API_KEY` | Για την επιβεβαίωση του webhook |
| `RESEND_API_KEY`, `MAIL_FROM` | Αποστολή email, αφού υπάρξει domain |

Χωρίς κλειδιά Viva ανοίγει εικονική σελίδα πληρωμής. Με κλειδιά ανοίγει το δοκιμαστικό περιβάλλον της Viva (demo). Αληθινά χρήματα μόνο αν το `PAY_MODE` στο `wrangler.jsonc` γίνει `live`.

Στη Viva: σελίδα επιτυχίας και αποτυχίας `https://<διεύθυνση>/pay`, webhook «Transaction Payment Created» στο `https://<διεύθυνση>/api/viva/webhook`.
