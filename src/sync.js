const b64 = s => btoa(s);
async function icu(env, path, init = {}) {
  const r = await fetch(`https://intervals.icu/api/v1/athlete/${env.ICU_ATHLETE || 'i493370'}${path}`, { ...init, headers: { Authorization: 'Basic ' + b64('API_KEY:' + env.ICU_KEY), 'Content-Type': 'application/json', ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`intervals.icu ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}
const ymd = (d) => d.toISOString().slice(0, 10);
export async function syncAll(env, days = 45) {
  const res = { icu: 'dilewati (ICU_KEY belum diset)', hevy: 'dilewati (HEVY_KEY belum diset)' };
  const newest = ymd(new Date(Date.now() + 7 * 3600e3)), oldest = ymd(new Date(Date.now() + 7 * 3600e3 - days * 86400e3));
  if (env.ICU_KEY) {
    try {
      const w = await icu(env, `/wellness?oldest=${oldest}&newest=${newest}`);
      const st = env.DB.prepare('INSERT INTO wellness(date,ctl,atl,hrv,rhr,sleep_h) VALUES(?,?,?,?,?,?) ON CONFLICT(date) DO UPDATE SET ctl=excluded.ctl,atl=excluded.atl,hrv=COALESCE(excluded.hrv,hrv),rhr=COALESCE(excluded.rhr,rhr),sleep_h=COALESCE(excluded.sleep_h,sleep_h)');
      const a = await icu(env, `/activities?oldest=${oldest}&newest=${newest}`);
      const runs = a.filter(x => /Run/.test(x.type || '') && (x.distance || 0) >= 1000);
      const sr = env.DB.prepare('INSERT OR REPLACE INTO runs(date,name,venue,cat,km,sec,hr) VALUES(?,?,?,?,?,?,?)');
      await env.DB.batch([
        ...w.map(x => st.bind(x.id, x.ctl ?? null, x.atl ?? null, x.hrv ?? null, x.restingHR ?? null, x.sleepSecs ? +(x.sleepSecs / 3600).toFixed(2) : null)),
        ...runs.map(x => sr.bind((x.start_date_local || '').slice(0, 10), x.name || 'Run', x.trainer ? 'treadmill' : 'outdoor', null, +(x.distance / 1000).toFixed(2), x.moving_time ?? null, x.average_heartrate ? Math.round(x.average_heartrate) : null)),
      ]);
      res.icu = `ok: ${w.length} hari wellness, ${runs.length} lari`;
    } catch (e) { res.icu = 'gagal: ' + e.message; }
  }
  if (env.HEVY_KEY) {
    try {
      let n = 0;
      for (let p = 1; p <= 3; p++) {
        const r = await fetch(`https://api.hevyapp.com/v1/workouts?page=${p}&pageSize=10`, { headers: { 'api-key': env.HEVY_KEY } });
        if (!r.ok) throw new Error(`Hevy ${r.status}`);
        const j = await r.json();
        const sg = env.DB.prepare('INSERT OR REPLACE INTO gym(date,title,minutes) VALUES(?,?,?)');
        await env.DB.batch(j.workouts.map(w => { const s = new Date(w.start_time), e = new Date(w.end_time); return sg.bind(new Date(s.getTime() + 7 * 3600e3).toISOString().slice(0, 10), w.title, Math.round((e - s) / 60000)); }));
        n += j.workouts.length; if (p >= j.page_count) break;
      }
      res.hevy = `ok: ${n} sesi`;
    } catch (e) { res.hevy = 'gagal: ' + e.message; }
  }
  await env.DB.prepare('INSERT OR REPLACE INTO kv(k,v) VALUES(?,?)').bind('last_sync', JSON.stringify({ at: new Date().toISOString(), res })).run();
  return res;
}
export async function pushMenu(env, days, today) {
  if (!env.ICU_KEY) throw new Error('ICU_KEY belum diset');
  const ev = days.filter(d => d.date >= today && d.min > 0 && d.type !== 'none').map(d => ({
    category: 'WORKOUT', start_date_local: d.date + 'T06:00:00', type: 'Run', name: d.session, external_id: 'base2027-' + d.date,
    description: `- ${d.min}m Z1 HR`, moving_time: d.min * 60,
  }));
  if (!ev.length) return { pushed: 0 };
  await icu(env, '/events/bulk?upsert=true', { method: 'POST', body: JSON.stringify(ev) });
  return { pushed: ev.length };
}
