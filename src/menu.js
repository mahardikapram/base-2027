// Generator menu latihan berbasis aturan. Semua ambang ada di CFG, ubah di sini.
export const CFG = {
  maxWeeklyGrowth: 1.10,   // kenaikan volume maksimal per minggu dari realisasi minggu terakhir
  maxWeeklyAddKm: 3,       // atau tambah maksimal sekian km, mana yang lebih kecil
  floorKm: 8,              // volume minimum yang direncanakan
  longShare: 0.35,         // porsi long easy dari volume mingguan
  minSessionMin: 20,
  hrCapEasy: 148,          // batas atas Z1 (zona intervals.icu)
  calfMax: 2,              // skor betis > ini = istirahat
  sleepMinH: 6,
  hrvDropPct: 0.10,        // HRV rata-rata 3 hari < baseline 28 hari x (1 - ini) = turunkan
  rhrUp: 5,                // RHR hari ini >= baseline + ini = istirahat
  qualityAfterWeeks: 3,    // strides baru boleh setelah sekian minggu konsisten
  consistentRuns: 3,
};
const DAY = 86400000;
export const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
export const dow = d => new Date(Date.parse(d + 'T00:00:00Z')).getUTCDay(); // 0=Min
export const weekStart = d => addDays(d, -((dow(d) + 6) % 7)); // Senin
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const med = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const NAMA = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function weeklyKm(runs, today, n = 8) {
  const ws = weekStart(today), out = [];
  for (let i = n; i >= 0; i--) {
    const s = addDays(ws, -7 * i), e = addDays(s, 6);
    const r = runs.filter(x => x.date >= s && x.date <= e);
    out.push({ week: s, km: +r.reduce((t, x) => t + x.km, 0).toFixed(1), runs: r.length });
  }
  return out;
}

export function readiness(wellness, checkin, today) {
  const w = wellness.filter(x => x.date <= today).sort((a, b) => a.date < b.date ? -1 : 1);
  const last = w.filter(x => x.hrv != null).slice(-3);
  const base = w.filter(x => x.hrv != null && x.date > addDays(today, -28));
  const rb = w.filter(x => x.rhr != null && x.date > addDays(today, -28));
  const sl = [...w].reverse().find(x => x.sleep_h != null);
  const rhrNow = [...w].reverse().find(x => x.rhr != null);
  const flags = [];
  const hrv3 = mean(last.map(x => x.hrv)), hrvB = mean(base.map(x => x.hrv));
  if (hrv3 != null && hrvB != null && hrv3 < hrvB * (1 - CFG.hrvDropPct)) flags.push({ k: 'hrv', lvl: 'cut', msg: `HRV 3 hari ${hrv3.toFixed(0)} di bawah baseline 28 hari ${hrvB.toFixed(0)}` });
  const rhrB = mean(rb.map(x => x.rhr));
  if (rhrNow && rhrB != null && rhrNow.rhr >= rhrB + CFG.rhrUp) flags.push({ k: 'rhr', lvl: 'rest', msg: `RHR ${rhrNow.rhr} naik ${(rhrNow.rhr - rhrB).toFixed(0)} dari baseline ${rhrB.toFixed(0)}` });
  if (sl && sl.sleep_h < CFG.sleepMinH && sl.date >= addDays(today, -1)) flags.push({ k: 'sleep', lvl: 'cut', msg: `Tidur terakhir ${sl.sleep_h.toFixed(1)} jam (< ${CFG.sleepMinH})` });
  if (checkin && checkin.calf != null && checkin.calf > CFG.calfMax) flags.push({ k: 'calf', lvl: 'rest', msg: `Betis ${checkin.calf}/10 (batas ${CFG.calfMax})` });
  return { flags, hrv3, hrvB, rhrB, rhrNow: rhrNow?.rhr ?? null, sleep: sl?.sleep_h ?? null, sleepDate: sl?.date ?? null, hasCheckin: !!checkin };
}

export function generate(runs, wellness, checkins, today) {
  const wk = weeklyKm(runs, today, 8);
  const full = wk.slice(0, -1);              // minggu penuh sebelum minggu ini
  const lastFull = full[full.length - 1];
  const avg4 = mean(full.slice(-4).map(x => x.km)) ?? 0;
  const anchor = Math.max(lastFull?.km ?? 0, avg4);
  const target = +Math.max(CFG.floorKm, Math.min(anchor * CFG.maxWeeklyGrowth, anchor + CFG.maxWeeklyAddKm)).toFixed(1);
  const easy = runs.filter(r => r.km >= 2 && r.date > addDays(today, -42) && r.hr && r.hr <= 160 && r.sec / r.km > 330);
  const pace = Math.min(510, Math.max(390, med(easy.map(r => r.sec / r.km)) ?? 450)); // detik/km
  const nRuns = anchor >= 12 ? 4 : 3;
  let consistent = 0;
  for (let i = full.length - 1; i >= 0 && full[i].runs >= CFG.consistentRuns; i--) consistent++;
  const qualityOk = consistent >= CFG.qualityAfterWeeks;
  const ws = weekStart(today);
  const longMin = Math.round(target * CFG.longShare * pace / 60);
  const restMin = Math.round((target * (1 - CFG.longShare)) / (nRuns - 1) * pace / 60);
  const mk = (off, type, min, desc) => ({ off, type, min, desc });
  let plan;
  if (restMin < CFG.minSessionMin) { // volume terlalu kecil untuk bagi rata, geser ke 3 lari
    const m = Math.max(CFG.minSessionMin, Math.round(target * (1 - CFG.longShare) / 2 * pace / 60));
    plan = [mk(1, 'easy', m, `${m} mnt Z1`), mk(3, 'easy', m, `${m} mnt Z1`), mk(5, 'long', Math.max(longMin, m + 5), 'Long easy, Z1')];
  } else {
    plan = [mk(1, 'easy', restMin, `${restMin} mnt Z1`), mk(3, 'easy', restMin, `${restMin} mnt Z1`), mk(5, 'long', longMin, 'Long easy, Z1')];
    if (nRuns === 4) plan.push(mk(6, 'recovery', Math.max(CFG.minSessionMin, Math.round(restMin * 0.8)), 'Recovery pendek, Z1, opsional'));
  }
  if (qualityOk) plan[0].desc += ' + 4x20 dtk strides (hanya kalau betis 0)';
  const ci = Object.fromEntries(checkins.map(c => [c.date, c]));
  const days = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(ws, i);
    const base = plan.find(x => x.off === i);
    let d = { date, day: NAMA[(i + 1) % 7], type: base ? base.type : 'none', session: base ? (base.type === 'long' ? 'Long Easy' : base.type === 'recovery' ? 'Recovery Run' : 'Easy Run') + ` ${base.min} min` : 'Istirahat', min: base?.min ?? 0, desc: base?.desc ?? 'Hari bebas lari.', hr_cap: base ? CFG.hrCapEasy : null, adjust: null, done: runs.some(r => r.date === date) };
    if (base && date >= today && date <= addDays(today, 1) && !d.done) {
      const rd = readiness(wellness, ci[date], today);
      const rest = rd.flags.find(f => f.lvl === 'rest'), cut = rd.flags.filter(f => f.lvl === 'cut');
      if (rest) { d = { ...d, type: 'none', session: 'Istirahat (disarankan)', min: 0, adjust: rest.msg, desc: 'Sesi dibatalkan oleh aturan. Kalau terasa baik besok, lanjut sesuai rencana.' }; }
      else if (cut.length) { const m = Math.max(CFG.minSessionMin, Math.round(d.min * 0.75)); d = { ...d, min: m, session: d.session.replace(/\d+ min/, m + ' min'), adjust: cut.map(f => f.msg).join('; ') + `, durasi dipangkas jadi ${m} mnt`, desc: d.desc.replace(/\d+ mnt/, m + ' mnt').replace(/ \+ 4x20.*/, '') }; }
      else if (date === today && ci[date] == null) d.adjust = 'Belum check-in betis hari ini. Isi dulu sebelum lari.';
    }
    days.push(d);
  }
  return { target, anchor: +anchor.toFixed(1), avg4: +avg4.toFixed(1), lastFull: lastFull?.km ?? 0, pacePerKm: Math.round(pace), nRuns: plan.length, consistentWeeks: consistent, qualityOk, days, weeks: wk, readiness: readiness(wellness, ci[today], today) };
}

// Satu sesi lari bisa masuk dua kali (nama rencana dan nama aktivitas). Tanggal sama dan durasi beda <5% dianggap satu sesi.
export function dedupeRuns(runs) {
  const out = [];
  for (const r of runs) {
    const i = out.findIndex(o => o.date === r.date && o.sec && r.sec && Math.abs(o.sec - r.sec) / Math.max(o.sec, r.sec) < 0.05);
    if (i < 0) out.push(r);
    else if (!out[i].cat && r.cat) out[i] = r;
  }
  return out;
}
