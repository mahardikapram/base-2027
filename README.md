# Base 2027

Web app Cloudflare Worker + D1: menu latihan auto-generate, kesehatan, tidur.

- Live: https://base-2027.apramdika.workers.dev (terbuka tanpa PIN; isi secret `PIN` untuk mengunci lagi)
- Data: intervals.icu (wellness, lari) dan Hevy (gym), sync tiap 3 jam lewat cron.
- Menu: aturan di `src/menu.js` (objek CFG berisi semua ambang). Tes cepat: `node test.mjs` dan `node test2.mjs` (butuh `seed.json`).
- Secrets (set di dashboard Cloudflare, jangan di repo): `ICU_KEY`, `HEVY_KEY`, opsional `PIN`.
- Schema: `schema.sql`. Deploy: `npx wrangler deploy` setelah `wrangler login`.
