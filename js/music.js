// ∞ Infinity Loop — Музика: знімки iTunes-плейліста, Топ-25, динаміка
'use strict';

const MU = { tracks: new Map(), snaps: [], loaded: false, year: null, mode: 'week', busy: false };
const MU_MONTHS = ['Січ','Лют','Бер','Кві','Тра','Чер','Лип','Сер','Вер','Жов','Лис','Гру'];

// ───────── Розбір XML-експорту iTunes (plist) ─────────
function muEls(el) { return [...el.childNodes].filter(n => n.nodeType === 1); }
function muVal(el) {
  switch (el.tagName) {
    case 'dict': { const o = {}, ch = muEls(el); for (let i = 0; i + 1 < ch.length; i += 2) o[ch[i].textContent] = muVal(ch[i + 1]); return o; }
    case 'array': return muEls(el).map(muVal);
    case 'integer': return parseInt(el.textContent, 10);
    case 'real': return parseFloat(el.textContent);
    case 'true': return true;
    case 'false': return false;
    default: return el.textContent;
  }
}
function muParseExport(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Файл не схожий на XML-експорт iTunes');
  const rootDict = muEls(doc.documentElement).find(n => n.tagName === 'dict');
  if (!rootDict) throw new Error('Файл не схожий на XML-експорт iTunes');
  const top = muVal(rootDict);
  const T = Object.values(top.Tracks || {});
  if (!T.length) throw new Error('У файлі немає треків');
  const meta = [], plays = {};
  for (const t of T) {
    const pid = t['Persistent ID']; if (!pid) continue;
    meta.push({ pid, name: t.Name || '', artist: t.Artist || '', album: t.Album || null, genre: t.Genre || null,
      year: t.Year || null, duration: t['Total Time'] || 0, added: (t['Date Added'] || '').slice(0, 10) || null });
    if (t['Play Count'] > 0) plays[pid] = t['Play Count'];
  }
  return { takenAt: (top.Date || '').slice(0, 10), meta, plays };
}

// ───────── База ─────────
async function muSelectAll(table, cols, order) {
  let all = [], from = 0;
  while (true) {
    const { data, error } = await SB.from(table).select(cols).order(order, { ascending: true }).range(from, from + 999);
    if (error) throw error;
    all = all.concat(data);
    if (data.length < 1000) break;
    from += 1000;
  }
  return all;
}
async function muLoad() {
  if (!(USE_SUPABASE && SB)) throw new Error('Музика працює лише з базою Supabase');
  const [t, s] = await Promise.all([
    muSelectAll('music_tracks', 'pid,name,artist,album,genre,year,duration,added', 'pid'),
    muSelectAll('music_snapshots', 'taken_at,plays', 'taken_at')
  ]);
  MU.tracks = new Map(t.map(r => [r.pid, r]));
  MU.snaps = s.map(r => ({ date: r.taken_at, plays: r.plays || {} }));
  MU.loaded = true;
}
async function muImport(file) {
  if (!file || MU.busy) return;
  MU.busy = true; muStatus('Читаю файл…');
  try {
    const { takenAt, meta, plays } = muParseExport(await file.text());
    if (!takenAt) throw new Error('У файлі немає дати експорту');
    for (let i = 0; i < meta.length; i += 500) {
      muStatus(`Зберігаю треки… ${Math.min(i + 500, meta.length)} із ${meta.length}`);
      const { error } = await SB.from('music_tracks').upsert(meta.slice(i, i + 500), { onConflict: 'pid' });
      if (error) throw error;
    }
    muStatus('Зберігаю знімок…');
    const { error } = await SB.from('music_snapshots').upsert({ taken_at: takenAt, plays }, { onConflict: 'taken_at' });
    if (error) throw error;
    await muLoad();
    MU.busy = false; MU.year = null;
    renderMusic();
    alert(`Готово! Знімок на ${takenAt.split('-').reverse().join('.')}: ${meta.length} треків, ${Object.keys(plays).length} із прослуховуваннями.`);
  } catch (e) {
    MU.busy = false; muStatus('');
    alert('Не вдалося завантажити: ' + (e.message || e));
  }
}
function muStatus(t) { const el = document.getElementById('muStatus'); if (el) el.textContent = t; }

// ───────── Підрахунки ─────────
function muAddDays(d, n) { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function muYears() {
  const set = new Set(MU.snaps.map(s => +s.date.slice(0, 4)));
  MU.tracks.forEach(t => { if (t.added) set.add(+t.added.slice(0, 4)); });
  return [...set].sort((a, b) => b - a);
}
function muEndIdx(year) {            // останній знімок у році (або останній загалом)
  let idx = -1;
  MU.snaps.forEach((s, i) => { if (year === 'all' || s.date <= `${year}-12-31`) idx = i; });
  return (year !== 'all' && idx >= 0 && +MU.snaps[idx].date.slice(0, 4) !== year) ? -1 : idx;
}
function muValues(i, mode) {         // mode: week | month | year | all
  const S = MU.snaps, end = S[i]; if (!end) return null;
  let base = null;
  if (mode === 'week') { if (i < 1) return null; base = S[i - 1]; }
  else if (mode === 'month') {
    const lim = muAddDays(end.date, -28);
    for (let j = i - 1; j >= 0; j--) if (S[j].date <= lim) { base = S[j]; break; }
    if (!base) return null;
  } else if (mode === 'year') {
    const lim = end.date.slice(0, 4) + '-01-01';
    S.forEach(s => { if (s.date < lim) base = s; });
  }
  const vals = new Map();
  for (const pid in end.plays) { const v = end.plays[pid] - (base ? (base.plays[pid] || 0) : 0); if (v > 0) vals.set(pid, v); }
  return { vals, base, end };
}
function muSorted(vals) {
  return [...vals.entries()].sort((a, b) => b[1] - a[1] || ((MU.tracks.get(a[0])?.name || '') < (MU.tracks.get(b[0])?.name || '') ? -1 : 1));
}
function muRanks(vals) { const m = new Map(); muSorted(vals).forEach(([pid], k) => m.set(pid, k + 1)); return m; }

// поточний вигляд: { i, mode } залежно від вибраного року й періоду
function muView() {
  const S = MU.snaps; if (!S.length) return null;
  const last = S.length - 1, latestYear = +S[last].date.slice(0, 4);
  const y = MU.year === null ? latestYear : MU.year;
  const canDyn = (y === 'all' || y === latestYear) && S.length > 1;
  let mode = MU.mode;
  if ((mode === 'week' || mode === 'month') && !canDyn) mode = 'period';
  if (mode === 'month' && !muValues(last, 'month')) mode = canDyn ? 'week' : 'period';
  if (mode === 'week' || mode === 'month') return { i: last, mode, y, canDyn };
  const i = muEndIdx(y);
  return { i, mode: y === 'all' ? 'all' : 'year', y, canDyn, period: true };
}
function muAvatar(artist) {
  let h = 0; for (const c of String(artist)) h = (h * 31 + c.charCodeAt(0)) % 360;
  const ch = (String(artist).trim()[0] || '♪').toUpperCase();
  return `<span class="mu-av" style="background:linear-gradient(135deg,hsl(${h},85%,58%),hsl(${(h + 55) % 360},85%,42%))">${esc(ch)}</span>`;
}
function muFmtDate(d) { return d.split('-').reverse().join('.'); }
function muHours(h) { return h >= 100 ? Math.round(h) : h.toFixed(1); }

// ───────── Інтерфейс ─────────
function muSetYear(y) { MU.year = (y === 'all') ? 'all' : parseInt(y); renderMusic(); }
function muSetMode(m) { MU.mode = m; renderMusic(); }

async function renderMusic() {
  const el = document.getElementById('musicContent'); if (!el) return;
  if (!MU.loaded) {
    el.innerHTML = '<div class="an-card" style="text-align:center;padding:40px;color:var(--muted2)">Завантажую музику…</div>';
    try { await muLoad(); }
    catch (e) {
      const missing = e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));
      el.innerHTML = `<div class="an-card" style="padding:28px;line-height:1.6">${missing
        ? 'Таблиці для музики ще не створені. Відкрий Supabase → SQL Editor і виконай файл <b>music_tables.sql</b> (один раз), потім онови сторінку.'
        : 'Не вдалося завантажити музику: ' + esc(e.message || e)}</div>`;
      return;
    }
  }
  const upload = `<input type="file" id="muFile" accept=".xml,text/xml" hidden onchange="muImport(this.files[0]);this.value=''">
    <button class="mu-btn" onclick="document.getElementById('muFile').click()">⬆ Завантажити плейліст</button><span id="muStatus" class="mu-status"></span>`;
  const v = muView();
  if (!v || v.i < 0) {
    el.innerHTML = `<div class="mu-hero" style="text-align:center;padding:34px 20px">
      <div style="font-size:46px">🎧</div><div class="mu-title">Музика</div>
      <div style="color:var(--muted2);max-width:480px;margin:8px auto 18px;line-height:1.6">${MU.snaps.length
        ? 'За цей рік ще немає даних. Обери інший рік або завантаж свіжий плейліст.'
        : 'Завантаж XML-експорт плейліста з iTunes (Файл → Бібліотека → Експортувати список відтворення). Це стане відправною точкою, а після наступного завантаження зʼявиться динаміка.'}</div>${upload}</div>`;
    return;
  }
  const S = MU.snaps, cur = muValues(v.i, v.mode);
  if (!cur) { el.innerHTML = '<div class="an-card">Немає даних для цього періоду.</div>'; return; }
  const list = muSorted(cur.vals);
  const top = list.slice(0, 25), maxV = top.length ? top[0][1] : 1;

  // ранги минулого знімка → стрілки
  let prevRank = null;
  if (v.i >= 1 && (v.mode !== 'year' || S[v.i - 1].date.slice(0, 4) === S[v.i].date.slice(0, 4))) {
    const pv = muValues(v.i - 1, v.mode); if (pv) prevRank = muRanks(pv.vals);
  }
  const lastDelta = (S.length > 1 && v.i === S.length - 1) ? muValues(v.i, 'week') : null;   // «+N за тиждень» у списках за період
  const trend = (pid, rank) => {
    if (!prevRank) return '';
    if (!prevRank.has(pid)) return '<span class="mu-tr new">NEW</span>';
    const d = prevRank.get(pid) - rank;
    return d > 0 ? `<span class="mu-tr up">▲${d}</span>` : d < 0 ? `<span class="mu-tr down">▼${-d}</span>` : '<span class="mu-tr same">•</span>';
  };

  // плитки
  let plays = 0, mins = 0;
  cur.vals.forEach((n, pid) => { plays += n; mins += n * (MU.tracks.get(pid)?.duration || 0) / 60000; });
  const from = cur.base ? muAddDays(cur.base.date, 1) : (v.mode === 'year' ? cur.end.date.slice(0, 4) + '-01-01' : '0000-00-00');
  let newTracks = 0;
  MU.tracks.forEach(t => { if (t.added && t.added >= from && t.added <= cur.end.date) newTracks++; });
  const periodLbl = { week: 'за тиждень', month: 'за місяць', year: `за ${cur.end.date.slice(0, 4)}`, all: 'за весь час' }[v.mode];
  const newLbl = v.mode === 'all' ? 'треків у бібліотеці' : 'нових треків';
  if (v.mode === 'all') newTracks = MU.tracks.size;

  // виконавці
  const art = new Map();
  cur.vals.forEach((n, pid) => { const a = MU.tracks.get(pid)?.artist || '—'; art.set(a, (art.get(a) || 0) + n); });
  const artists = [...art.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8), aMax = artists.length ? artists[0][1] : 1;

  // графік по тижнях
  const bars = [];
  for (let k = 1; k < S.length; k++) {
    if (v.y !== 'all' && S[k].date.slice(0, 4) !== String(v.y)) continue;
    let t = 0; for (const pid in S[k].plays) { const d = S[k].plays[pid] - (S[k - 1].plays[pid] || 0); if (d > 0) t += d; }
    bars.push([S[k].date, t]);
  }
  const wk = bars.slice(-26), wMax = Math.max(1, ...wk.map(b => b[1]));

  // нові треки по місяцях
  const nm = {};
  MU.tracks.forEach(t => { if (t.added) { const k = t.added.slice(0, 7); nm[k] = (nm[k] || 0) + 1; } });
  let months = [];
  if (v.y === 'all') { const keys = Object.keys(nm).sort().slice(-12); months = keys.map(k => [k, nm[k]]); }
  else for (let m = 1; m <= 12; m++) { const k = `${v.y}-${String(m).padStart(2, '0')}`; months.push([k, nm[k] || 0]); }
  const mMax = Math.max(1, ...months.map(m => m[1]));

  const years = muYears();
  const chip = (lbl, val, on) => `<button class="gf${on ? ' active' : ''}" onclick="muSetYear('${val}')">${lbl}</button>`;
  const modeBtn = (m, lbl) => `<button class="mu-seg${(v.period ? 'period' : v.mode) === m ? ' on' : ''}" onclick="muSetMode('${m}')">${lbl}</button>`;
  const periodTxt = v.y === 'all' ? 'Весь час' : String(v.y);

  const podium = top.slice(0, 3).map(([pid, n], k) => {
    const t = MU.tracks.get(pid) || {};
    return `<div class="mu-pod p${k + 1}"><div class="mu-medal">${['🥇', '🥈', '🥉'][k]}</div>${muAvatar(t.artist)}
      <div class="mu-pn">${esc(t.name)}</div><div class="mu-pa">${esc(t.artist)}</div>
      <div class="mu-pc"><b>${n}</b> ${v.mode === 'week' || v.mode === 'month' ? 'раз' : 'прослух.'} ${trend(pid, k + 1)}</div></div>`;
  }).join('');
  const rows = top.slice(3).map(([pid, n], k) => {
    const t = MU.tracks.get(pid) || {}, r = k + 4, wd = lastDelta && !(v.mode === 'week') ? lastDelta.vals.get(pid) : 0;
    return `<div class="mu-row"><span class="mu-rk">${r}</span>${muAvatar(t.artist)}
      <div class="mu-nm"><div>${esc(t.name)}</div><small>${esc(t.artist)}</small></div>
      <div class="mu-bar"><i style="width:${(n / maxV * 100).toFixed(0)}%"></i></div>
      <div class="mu-n"><b>${n}</b>${wd ? `<small>+${wd}</small>` : ''}</div><div class="mu-t">${trend(pid, r)}</div></div>`;
  }).join('');

  el.innerHTML = `
    <div class="mu-hero">
      <div class="mu-head"><div><div class="mu-title">🎧 Музика · ${periodTxt}</div>
        <div class="mu-sub">Останній знімок: ${muFmtDate(S[S.length - 1].date)} · знімків: ${S.length}</div></div>
        <div class="mu-up">${upload}</div></div>
      <div class="mu-tiles">
        <div class="mu-tile"><b>${plays}</b><span>прослуховувань ${periodLbl}</span></div>
        <div class="mu-tile"><b>${muHours(mins / 60)}г</b><span>музики</span></div>
        <div class="mu-tile"><b>${cur.vals.size}</b><span>унікальних треків</span></div>
        <div class="mu-tile"><b>${newTracks}</b><span>${newLbl}</span></div>
      </div>
    </div>
    <div class="mu-bar2"><div class="mu-chips">${years.map(y => chip(y, y, v.y === y)).join('')}${chip('Весь час', 'all', v.y === 'all')}</div>
      <div class="mu-segs">${v.canDyn ? modeBtn('week', 'Тиждень') + modeBtn('month', 'Місяць') : ''}${modeBtn('period', v.y === 'all' ? 'Весь час' : 'Рік')}</div></div>
    ${S.length < 2 ? '<div class="mu-hint">💡 Динаміка (стрілки ▲▼, «за тиждень», графік) зʼявиться після другого завантаження плейліста.</div>' : ''}
    <div class="an-card mu-card"><div class="an-ttl"><span>🏆</span> Топ-25 ${periodLbl}</div>
      <div class="mu-podium">${podium}</div><div class="mu-list">${rows}</div></div>
    <div class="mu-two">
      <div class="an-card mu-card"><div class="an-ttl"><span>🎤</span> Топ виконавців</div>
        ${artists.map(([a, n], k) => `<div class="mu-art"><div class="mu-ah"><span>${muAvatar(a)} ${esc(a)}</span><b>${n}</b></div><div class="mu-ab"><i class="c${k % 4}" style="width:${(n / aMax * 100).toFixed(0)}%"></i></div></div>`).join('')}</div>
      <div class="an-card mu-card"><div class="an-ttl"><span>📈</span> Прослуховування по тижнях</div>
        ${wk.length ? `<div class="mu-cols">${wk.map(([d, n]) => `<div class="mu-col" title="${muFmtDate(d)}: ${n}"><small>${n}</small><i style="height:${Math.max(4, n / wMax * 100).toFixed(0)}px"></i><em>${d.slice(8)}.${d.slice(5, 7)}</em></div>`).join('')}</div>` : '<div class="mu-empty">Зʼявиться після другого завантаження</div>'}
        <div class="an-ttl" style="margin-top:18px"><span>➕</span> Нові треки по місяцях</div>
        <div class="mu-cols">${months.map(([k, n]) => `<div class="mu-col" title="${k}: ${n}"><small>${n || ''}</small><i class="g" style="height:${n ? Math.max(4, n / mMax * 80).toFixed(0) : 2}px"></i><em>${MU_MONTHS[+k.slice(5) - 1]}</em></div>`).join('')}</div>
      </div>
    </div>`;
}
