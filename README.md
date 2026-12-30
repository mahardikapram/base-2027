# Base 2027

Web app Cloudflare Worker + D1: menu latihan auto-generate, kesehatan, tidur.

- Live: https://base-2027.apramdika.workers.dev (login dengan APP_PASSWORD)
- Data: intervals.icu (wellness, lari) dan Hevy (gym), sync tiap 3 jam lewat cron.
- Menu: aturan di `src/menu.js` (objek CFG berisi semua ambang). Tes cepat: `node test.mjs` dan `node test2.mjs` (butuh `seed.json`).
- Secrets (set di dashboard Cloudflare, jangan di repo): `APP_PASSWORD`, `ICU_KEY`, `HEVY_KEY`.
- Schema: `schema.sql`. Deploy: `npx wrangler deploy` setelah `wrangler login`.
