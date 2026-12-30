import { generate, addDays, dedupeRuns } from './menu.js';
import { syncAll, pushMenu } from './sync.js';
import { LOGIN, APP } from './ui.js';
const jkt = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('b27:' + s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
async function authed(req, env) {
  if (!env.PIN) return true; // tanpa PIN: terbuka. Isi secret PIN di Cloudflare untuk menyalakan kunci lagi.
  const c = (req.headers.get('cookie') || '').match(/bt=([a-f0-9]+)/)?.[1];
  return c && c === await sha(env.PIN);
}
async function load(env, today) {
  const since = addDays(today, -120);
  const [w, r, g, c, ls] = await Promise.all([
    env.DB.prepare('SELECT * FROM wellness WHERE date>=? ORDER BY date').bind(since).all(),
    env.DB.prepare('SELECT * FROM runs WHERE date>=? ORDER BY date').bind(addDays(today, -120)).all(),
    env.DB.prepare('SELECT * FROM gym ORDER BY date').all(),
    env.DB.prepare('SELECT * FROM checkin WHERE date>=?').bind(addDays(today, -7)).all(),
    env.DB.prepare("SELECT v FROM kv WHERE k='last_sync'").first(),
  ]);
  return { wellness: w.results, runs: dedupeRuns(r.results), gym: g.results, checkins: c.results, lastSync: ls ? JSON.parse(ls.v) : null };
}
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname === '/login' && !env.PIN) return new Response(null, { status: 303, headers: { Location: '/' } });
    if (u.pathname === '/login' && req.method === 'POST') {
      const p = (await req.formData()).get('p') || '';
      if (await sha(p) !== await sha(env.PIN)) return new Response(LOGIN('Password salah'), { status: 401, headers: { 'content-type': 'text/html;charset=utf-8' } });
      return new Response(null, { status: 303, headers: { Location: '/', 'Set-Cookie': `bt=${await sha(env.PIN)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000` } });
    }
    if (!(await authed(req, env))) return u.pathname.startsWith('/api/') ? json({ error: 'unauthorized' }, 401) : new Response(LOGIN(''), { headers: { 'content-type': 'text/html;charset=utf-8' } });
    const today = jkt();
    if (u.pathname === '/api/state') {
      const d = await load(env, today);
      const gen = generate(d.runs, d.wellness, d.checkins, today);
      return json({ today, gen, wellness: d.wellness.slice(-60), runs: d.runs, gym: d.gym, checkin: d.checkins.find(x => x.date === today) || null, lastSync: d.lastSync });
    }
    if (u.pathname === '/api/checkin' && req.method === 'POST') {
      const b = await req.json(); const calf = Math.max(0, Math.min(10, Math.round(+b.calf)));
      if (!Number.isFinite(calf)) return json({ error: 'nilai tidak valid' }, 400);
      await env.DB.prepare('INSERT OR REPLACE INTO checkin(date,calf,note) VALUES(?,?,?)').bind(today, calf, b.note ?? null).run();
      return json({ ok: true });
    }
    if (u.pathname === '/api/sync' && req.method === 'POST') return json(await syncAll(env));
    if (u.pathname === '/api/push' && req.method === 'POST') {
      try { const d = await load(env, today); return json(await pushMenu(env, generate(d.runs, d.wellness, d.checkins, today).days, today)); } catch (e) { return json({ error: e.message }); }
    }
    if (u.pathname === '/') return new Response(APP, { headers: { 'content-type': 'text/html;charset=utf-8', 'cache-control': 'no-store' } });
    return new Response('Not found', { status: 404 });
  },
  async scheduled(_e, env) { await syncAll(env); },
};
