// ∞ Infinity Loop — Музика: знімки iTunes-плейліста, Топ-25, динаміка
'use strict';

const MU = { tracks: new Map(), snaps: [], loaded: false, year: null, mode: 'week', busy: false,
  sort: 'plays', q: '', allLimit: 50, wrapped: false, tab: 'top', pick: null, hasLast: true, cur: null };
const MU_SQL_LAST = 'alter table music_tracks add column if not exists last_played date;';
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
      year: t.Year || null, duration: t['Total Time'] || 0, added: (t['Date Added'] || '').slice(0, 10) || null,
      last_played: (t['Play Date UTC'] || '').slice(0, 10) || null });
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
  const COLS = 'pid,name,artist,album,genre,year,duration,added';
  const loadTracks = async () => {
    try { MU.hasLast = true; return await muSelectAll('music_tracks', COLS + ',last_played', 'pid'); }
    catch (e) {
      if (e && (e.code === '42703' || /last_played/i.test(e.message || ''))) { MU.hasLast = false; return await muSelectAll('music_tracks', COLS, 'pid'); }
      throw e;
    }
  };
  const [t, s] = await Promise.all([loadTracks(), muSelectAll('music_snapshots', 'taken_at,plays', 'taken_at')]);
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
      const chunk = meta.slice(i, i + 500).map(m => { if (MU.hasLast) return m; const { last_played, ...rest } = m; return rest; });
      const { error } = await SB.from('music_tracks').upsert(chunk, { onConflict: 'pid' });
      if (error) throw error;
    }
    const wasThere = MU.snaps.some(x => x.date === takenAt);
    muStatus('Зберігаю знімок…');
    const { error } = await SB.from('music_snapshots').upsert({ taken_at: takenAt, plays }, { onConflict: 'taken_at' });
    if (error) throw error;
    await muLoad();
    MU.busy = false; MU.year = null;
    renderMusic();
    const dup = wasThere ? '\n(Знімок на цю дату вже був, тому його оновлено найсвіжішими числами.)' : '';
    alert(`Готово! Знімок на ${takenAt.split('-').reverse().join('.')}: ${meta.length} треків, ${Object.keys(plays).length} із прослуховуваннями.` + dup);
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
function muDurMs(pid) { return MU.tracks.get(pid)?.duration || 0; }
function muMetric(pid, n) { return MU.sort === 'time' ? n * muDurMs(pid) : n; }
function muTime(ms) { const m = Math.round(ms / 60000); if (m < 60) return m + ' хв'; const h = ms / 3600000; return (h >= 100 ? Math.round(h) : h.toFixed(1)) + ' г'; }
function muSorted(vals) {
  return [...vals.entries()].sort((a, b) => muMetric(b[0], b[1]) - muMetric(a[0], a[1]) || ((MU.tracks.get(a[0])?.name || '') < (MU.tracks.get(b[0])?.name || '') ? -1 : 1));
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
function muSetYear(y) { MU.year = (y === 'all') ? 'all' : parseInt(y); MU.mode = 'period'; renderMusic(); }
function muSetMode(m) { MU.mode = m; renderMusic(); }
function muSetTab(t) { MU.tab = t; window.scrollTo(0, 0); renderMusic(); }
// Один перемикач періоду: week | month | year | all
function muPeriod(p) {
  if (p === 'week' || p === 'month') { MU.mode = p; MU.year = null; }
  else if (p === 'year') { MU.mode = 'period'; if (MU.year === 'all') MU.year = null; }
  else { MU.mode = 'period'; MU.year = 'all'; }
  renderMusic();
}
function muTabsBar() {
  const t = (id, lbl) => `<button class="mu-tab${MU.tab === id ? ' on' : ''}" onclick="muSetTab('${id}')">${lbl}</button>`;
  return `<div class="mu-tabs">${t('top', '🏆 Топ')}${t('taste', '🎸 Смаки')}${t('wrap', '🎆 Підсумки')}</div>`;
}


// ───────── Нові обчислення ─────────
const MU_MS = [10, 25, 50, 100, 150, 200, 300, 500, 1000];
function muPad(n) { return String(n).padStart(2, '0'); }
function muDaysBetween(a, b) { return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000); }
function muTotalPlays(pid) { const S = MU.snaps; return S.length ? (S[S.length - 1].plays[pid] || 0) : 0; }
function muBadge(pid) {
  const n = muTotalPlays(pid);
  const b = n >= 100 ? '💯' : n >= 50 ? '🔥' : n >= 25 ? '⭐' : '';
  return b ? ` <span title="Всього прослухано: ${n}">${b}</span>` : '';
}

// Прослуховування та час по місяцях: приріст між знімками ділиться між днями проміжку
function muMonthly() {
  const S = MU.snaps, res = new Map();
  for (let k = 1; k < S.length; k++) {
    const a = S[k - 1], b = S[k]; let plays = 0, ms = 0;
    for (const pid in b.plays) { const d = b.plays[pid] - (a.plays[pid] || 0); if (d > 0) { plays += d; ms += d * muDurMs(pid); } }
    const days = [];
    for (let d = muAddDays(a.date, 1); d <= b.date; d = muAddDays(d, 1)) days.push(d);
    if (!days.length) continue;
    days.forEach(d => { const key = d.slice(0, 7), r = res.get(key) || { plays: 0, ms: 0 }; r.plays += plays / days.length; r.ms += ms / days.length; res.set(key, r); });
  }
  return res;
}
function muGenreStats(vals) {
  const gm = new Map(); let none = 0, total = 0;
  vals.forEach((n, pid) => { total += n; const g = MU.tracks.get(pid)?.genre; if (!g) none += n; else gm.set(g, (gm.get(g) || 0) + n); });
  return { list: [...gm.entries()].sort((a, b) => b[1] - a[1]), none, total };
}
function muDecadeStats(vals) {
  const dm = new Map(); let none = 0, total = 0;
  vals.forEach((n, pid) => { total += n; const y = MU.tracks.get(pid)?.year; if (!y) none += n; else { const d = Math.floor(y / 10) * 10; dm.set(d, (dm.get(d) || 0) + n); } });
  return { list: [...dm.entries()].sort((a, b) => a[0] - b[0]), none, total };
}
function muMiniRow(pid, n, k) {
  const t = MU.tracks.get(pid) || {};
  return `<div class="mu-row2"><span class="mu-rk">${k}</span>${muAvatar(t.artist)}
    <div class="mu-nm"><div>${esc(t.name)}${muBadge(pid)}</div><small>${esc(t.artist)}</small></div>
    <div class="mu-n"><b>${n}</b></div><div class="mu-n"><small style="color:var(--muted2)">${muTime(n * muDurMs(pid))}</small></div></div>`;
}

// ───────── Блоки сторінки ─────────
function muGenreCard(vals) {
  const g = muGenreStats(vals), mx = g.list.length ? g.list[0][1] : 1, top = g.list.slice(0, 8);
  const pct = g.total ? Math.round(g.none / g.total * 100) : 0;
  return `<div class="an-card mu-card"><div class="an-ttl"><span>🎸</span> Жанри</div>
    ${top.length ? top.map(([n, c], k) => `<div class="mu-art"><div class="mu-ah"><span>${esc(n)}</span><b>${c}</b></div><div class="mu-ab"><i class="c${k % 4}" style="width:${(c / mx * 100).toFixed(0)}%"></i></div></div>`).join('') : '<div class="mu-empty">Жанри не вказані</div>'}
    ${g.none ? `<div class="mu-note">У ${pct}% прослуховувань жанр у iTunes не вказано, тому діаграма неповна.</div>` : ''}</div>`;
}
function muDecadeCard(vals) {
  const d = muDecadeStats(vals), mx = Math.max(1, ...d.list.map(x => x[1])), pct = d.total ? Math.round(d.none / d.total * 100) : 0;
  return `<div class="an-card mu-card"><div class="an-ttl"><span>📅</span> Роки виходу</div>
    ${d.list.length ? `<div class="mu-cols">${d.list.map(([dec, c]) => `<div class="mu-col" title="${dec}-ті: ${c}"><small>${c}</small><i style="height:${Math.max(4, c / mx * 100).toFixed(0)}px"></i><em>${String(dec).slice(2)}-ті</em></div>`).join('')}</div>` : '<div class="mu-empty">Роки не вказані</div>'}
    ${d.none ? `<div class="mu-note">У ${pct}% прослуховувань рік у iTunes не вказано.</div>` : ''}</div>`;
}
function muMonthlyCard(v) {
  const res = muMonthly(), S = MU.snaps;
  let keys = [];
  if (v.y === 'all') keys = [...res.keys()].sort().slice(-12);
  else for (let m = 1; m <= 12; m++) keys.push(`${v.y}-${muPad(m)}`);
  const rows = keys.map(k => [k, res.get(k)]).filter(([, r]) => r);
  const mx = Math.max(1, ...rows.map(([, r]) => r.plays));
  let basePlays = 0, baseMs = 0; for (const pid in S[0].plays) { basePlays += S[0].plays[pid]; baseMs += S[0].plays[pid] * muDurMs(pid); }
  return `<div class="an-card mu-card"><div class="an-ttl"><span>🗓️</span> По місяцях</div>
    ${rows.length ? rows.map(([k, r]) => `<div class="mu-mrow"><span>${MU_MONTHS[+k.slice(5) - 1]}${v.y === 'all' ? ' ' + k.slice(2, 4) : ''}</span>
      <div class="mu-ab"><i class="c1" style="width:${(r.plays / mx * 100).toFixed(0)}%"></i></div><b>${Math.round(r.plays)}</b><small>${muTime(r.ms)}</small></div>`).join('')
      : '<div class="mu-empty">Зʼявиться після другого завантаження: місяці рахуються за різницею між знімками.</div>'}
    <div class="mu-note">До першого знімка (${muFmtDate(S[0].date)}) вже було: ${basePlays} прослуховувань · ${muTime(baseMs)}.${rows.length ? ' Розподіл по місяцях приблизний: якщо між завантаженнями був перехід місяця, приріст ділиться за днями.' : ''}</div></div>`;
}
function muMilestoneCard() {
  const S = MU.snaps, last = S[S.length - 1].plays, prev = S.length > 1 ? S[S.length - 2].plays : null;
  const passed = [];
  if (prev) for (const pid in last) { let hit = 0; for (const m of MU_MS) if (last[pid] >= m && (prev[pid] || 0) < m) hit = m; if (hit) passed.push([pid, hit]); }
  passed.sort((a, b) => b[1] - a[1]);
  const soon = [];
  for (const pid in last) { const nx = MU_MS.find(m => m > last[pid]); if (nx && last[pid] >= 7 && nx - last[pid] <= 3) soon.push([pid, nx, nx - last[pid]]); }
  soon.sort((a, b) => a[2] - b[2] || last[b[0]] - last[a[0]]);
  let jump = null;
  if (prev) { let best = 0; for (const pid in last) { const d = last[pid] - (prev[pid] || 0); if (d > best) { best = d; jump = [pid, d]; } } }
  const line = (pid, txt) => { const t = MU.tracks.get(pid) || {}; return `<div class="mu-ms"><div class="mu-nm"><div>${esc(t.name)}</div><small>${esc(t.artist)}</small></div><span>${txt}</span></div>`; };
  return `<div class="an-card mu-card"><div class="an-ttl"><span>🏅</span> Вехи</div>
    ${jump ? `<div class="mu-mh">🚀 Найбільший стрибок за останнє оновлення</div>${line(jump[0], '+' + jump[1])}` : ''}
    ${passed.length ? `<div class="mu-mh">🎉 Нові вехи</div>${passed.slice(0, 6).map(([pid, m]) => line(pid, (m >= 100 ? '💯 ' : '🔥 ') + m)).join('')}` : (prev ? '' : '<div class="mu-note">Нові вехи зʼявляться після другого завантаження.</div>')}
    ${soon.length ? `<div class="mu-mh">🔜 Майже веха</div>${soon.slice(0, 6).map(([pid, m, left]) => line(pid, `${last[pid]} → ${m} (ще ${left})`)).join('')}` : ''}
    <div class="mu-note">⭐ 25 · 🔥 50 · 💯 100 прослуховувань (за весь час).</div></div>`;
}

function muPickPool() {
  const S = MU.snaps, last = S[S.length - 1], cutoff = muAddDays(last.date, -60), old = [], never = [];
  MU.tracks.forEach((t, pid) => {
    const n = last.plays[pid] || 0;
    if (n === 0) never.push(pid);
    else if (MU.hasLast && t.last_played && t.last_played <= cutoff) old.push(pid);
  });
  return { old, never };
}
function muSample(arr, k) { const a = arr.slice(), out = []; while (out.length < k && a.length) out.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]); return out; }
function muRenderPicks() {
  const box = document.getElementById('muPicks'); if (!box || !MU.snaps.length) return;
  const last = MU.snaps[MU.snaps.length - 1], { old, never } = muPickPool();
  if (!MU.pick) { const o = muSample(old, 3); MU.pick = o.concat(muSample(never, 5 - o.length)); }
  const rows = MU.pick.map(pid => {
    const t = MU.tracks.get(pid) || {}, n = last.plays[pid] || 0;
    const why = n === 0 ? 'ще ні разу не слухав' : `не слухав ${muDaysBetween(t.last_played, last.date)} дн. · було ${n} прослух.`;
    return `<div class="mu-row2" style="grid-template-columns:34px minmax(0,1fr) auto">${muAvatar(t.artist)}
      <div class="mu-nm"><div>${esc(t.name)}</div><small>${esc(t.artist)}${t.album ? ' · ' + esc(t.album) : ''}</small></div><small style="color:var(--muted2);text-align:right">${why}</small></div>`;
  }).join('');
  box.innerHTML = (rows || '<div class="mu-empty">Немає чого запропонувати</div>') +
    (!MU.hasLast ? `<div class="mu-note">Щоб пропонувати й давно не слухані треки (а не лише ті, що ще ні разу), виконай у Supabase → SQL Editor: <code style="user-select:all">${MU_SQL_LAST}</code> і завантаж плейліст ще раз.</div>` : '');
}
function muReroll() { MU.pick = null; muRenderPicks(); }

function muRenderAll() {
  const box = document.getElementById('muAllList'); if (!box || !MU.cur) return;
  const q = MU.q.trim().toLowerCase();
  let items = MU.cur.list;
  if (q) items = items.filter(([pid]) => { const t = MU.tracks.get(pid) || {}; return (t.name || '').toLowerCase().includes(q) || (t.artist || '').toLowerCase().includes(q); });
  const shown = items.slice(0, MU.allLimit);
  box.innerHTML = shown.map(([pid, n]) => muMiniRow(pid, n, MU.cur.rank.get(pid))).join('') +
    (items.length > shown.length ? `<button class="mu-seg" style="margin:10px auto 0;display:block" onclick="muMore()">Показати ще 50 (залишилось ${items.length - shown.length})</button>` : '') +
    (!items.length ? '<div class="mu-empty">Нічого не знайдено</div>' : '');
}
function muSetQ(q) { MU.q = q; MU.allLimit = 50; muRenderAll(); }
function muMore() { MU.allLimit += 50; muRenderAll(); }
function muSetSort(s) { MU.sort = s; renderMusic(); }
function muWrap(on) { MU.tab = on ? 'wrap' : 'top'; window.scrollTo(0, 0); renderMusic(); }

// ───────── Підсумки року ─────────
function muWrappedHTML(v, upload) {
  const y = v.y, i = muEndIdx(y);
  const cur = i >= 0 ? muValues(i, y === 'all' ? 'all' : 'year') : null;
  const bar = `<div class="mu-bar2"><div class="mu-chips">${muYears().map(a => `<button class="gf${v.y === a ? ' active' : ''}" onclick="muSetYear('${a}')">${a}</button>`).join('')}<button class="gf${v.y === 'all' ? ' active' : ''}" onclick="muSetYear('all')">Весь час</button></div></div>`;
  if (!cur || !cur.vals.size) return bar + '<div class="an-card" style="padding:28px">Немає даних за цей період.</div>';
  let plays = 0, ms = 0; cur.vals.forEach((n, pid) => { plays += n; ms += n * muDurMs(pid); });
  const byPlays = [...cur.vals.entries()].sort((a, b) => b[1] - a[1]);
  const art = new Map(), artMs = new Map();
  cur.vals.forEach((n, pid) => { const a = MU.tracks.get(pid)?.artist || '—'; art.set(a, (art.get(a) || 0) + n); artMs.set(a, (artMs.get(a) || 0) + n * muDurMs(pid)); });
  const arts = [...art.entries()].sort((a, b) => b[1] - a[1]);
  let disc = null;
  cur.vals.forEach((n, pid) => { const t = MU.tracks.get(pid); if (t && t.added && (y === 'all' || t.added.slice(0, 4) === String(y)) && (!disc || n > disc[1])) disc = [pid, n]; });
  const gs = muGenreStats(cur.vals), ds = muDecadeStats(cur.vals);
  const loved = [...cur.vals.values()].filter(n => n >= 10).length;
  const mres = muMonthly(); let bestM = null;
  mres.forEach((r, k) => { if ((y === 'all' || k.slice(0, 4) === String(y)) && (!bestM || r.plays > bestM[1].plays)) bestM = [k, r]; });
  const t1 = byPlays[0], tt1 = MU.tracks.get(t1[0]) || {};
  const big = (b, l) => `<div class="mu-tile"><b>${b}</b><span>${l}</span></div>`;
  const topEras = ds.list.slice().sort((a, b) => b[1] - a[1])[0];
  const label = y === 'all' ? 'весь час' : y;
  return bar + `
    <div class="mu-hero mu-wr">
      <div class="mu-title" style="font-size:30px">🎆 Твій музичний ${label === 'весь час' ? 'шлях' : label}</div>
      <div class="mu-sub">за даними на ${muFmtDate(cur.end.date)}</div>
      <div class="mu-tiles">${big(plays, 'прослуховувань')}${big(muTime(ms), 'музики')}${big(cur.vals.size, 'різних треків')}${big(arts.length, 'виконавців')}</div>
      <div class="mu-note" style="margin-top:12px">Це ≈ ${(ms / 86400000).toFixed(1)} доби музики без перерви.${loved ? ` ${loved} треків ти прослухав 10+ разів.` : ''}</div>
    </div>
    <div class="mu-two">
      <div class="an-card mu-card mu-hl"><div class="an-ttl"><span>👑</span> Трек ${label === 'весь час' ? 'усіх часів' : 'року'}</div>
        <div style="display:flex;gap:14px;align-items:center">${muAvatar(tt1.artist).replace("class=\"mu-av\"", "class=\"mu-av mu-big\"")}
        <div><div style="font-size:20px;font-weight:800">${esc(tt1.name)}${muBadge(t1[0])}</div><div style="color:var(--muted2)">${esc(tt1.artist)}</div>
        <div style="margin-top:4px"><b style="font-size:24px;color:var(--accent)">${t1[1]}</b> прослуховувань · ${muTime(t1[1] * muDurMs(t1[0]))}</div></div></div></div>
      <div class="an-card mu-card mu-hl"><div class="an-ttl"><span>🎤</span> Виконавець ${label === 'весь час' ? 'усіх часів' : 'року'}</div>
        <div style="display:flex;gap:14px;align-items:center">${muAvatar(arts[0][0]).replace("class=\"mu-av\"", "class=\"mu-av mu-big\"")}
        <div><div style="font-size:20px;font-weight:800">${esc(arts[0][0])}</div>
        <div style="margin-top:4px"><b style="font-size:24px;color:var(--accent)">${arts[0][1]}</b> прослуховувань · ${muTime(artMs.get(arts[0][0]))}</div></div></div></div>
    </div>
    <div class="mu-two">
      <div class="an-card mu-card"><div class="an-ttl"><span>🏆</span> Топ-5 треків</div>${byPlays.slice(0, 5).map(([pid, n], k) => muMiniRow(pid, n, k + 1)).join('')}</div>
      <div class="an-card mu-card"><div class="an-ttl"><span>🎤</span> Топ-5 виконавців</div>${arts.slice(0, 5).map(([a, n], k) => `<div class="mu-row2"><span class="mu-rk">${k + 1}</span>${muAvatar(a)}<div class="mu-nm"><div>${esc(a)}</div></div><div class="mu-n"><b>${n}</b></div><div class="mu-n"><small style="color:var(--muted2)">${muTime(artMs.get(a))}</small></div></div>`).join('')}</div>
    </div>
    <div class="an-card mu-card"><div class="an-ttl"><span>✨</span> Підсумок у деталях</div>
      <div class="mu-facts">
        ${disc ? `<div>🆕 <b>Відкриття ${y === 'all' ? '' : 'року'}:</b> «${esc(MU.tracks.get(disc[0])?.name)}» (${esc(MU.tracks.get(disc[0])?.artist)}), ${disc[1]} прослух.: додано в бібліотеку й одразу заграло</div>` : ''}
        ${gs.list[0] ? `<div>🎸 <b>Улюблений жанр:</b> ${esc(gs.list[0][0])} (${gs.list[0][1]} прослух.)</div>` : ''}
        ${topEras ? `<div>📅 <b>Улюблена епоха:</b> ${topEras[0]}-ті (${topEras[1]} прослух.)</div>` : ''}
        ${bestM ? `<div>🗓️ <b>Найактивніший місяць:</b> ${MU_MONTHS[+bestM[0].slice(5) - 1]}${y === 'all' ? ' ' + bestM[0].slice(0, 4) : ''} (≈${Math.round(bestM[1].plays)} прослух. · ${muTime(bestM[1].ms)})</div>` : ''}
      </div></div>`;
}

// ───────── Головна сторінка ─────────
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
  if (MU.tab === 'wrap') {
    el.innerHTML = muTabsBar() + muWrappedHTML(v, upload) + `<div class="mu-two">${muMilestoneCard()}
      <div class="an-card mu-card"><div class="an-ttl"><span>🎲</span> Давно не слухав
        <button class="mu-seg" style="margin-left:auto" onclick="muReroll()">🎲 Інші</button></div><div id="muPicks"></div></div></div>`;
    muRenderPicks(); return;
  }

  const S = MU.snaps, cur = muValues(v.i, v.mode);
  if (!cur) { el.innerHTML = '<div class="an-card">Немає даних для цього періоду.</div>'; return; }
  const list = muSorted(cur.vals);
  MU.cur = { list, rank: new Map(list.map(([pid], k) => [pid, k + 1])) };
  const top = list.slice(0, 25), maxV = top.length ? muMetric(top[0][0], top[0][1]) : 1;

  let prevRank = null;
  if (v.i >= 1 && (v.mode !== 'year' || S[v.i - 1].date.slice(0, 4) === S[v.i].date.slice(0, 4))) {
    const pv = muValues(v.i - 1, v.mode); if (pv) prevRank = muRanks(pv.vals);
  }
  const lastDelta = (S.length > 1 && v.i === S.length - 1) ? muValues(v.i, 'week') : null;
  const trend = (pid, rank) => {
    if (!prevRank) return '';
    if (!prevRank.has(pid)) return '<span class="mu-tr new">NEW</span>';
    const d = prevRank.get(pid) - rank;
    return d > 0 ? `<span class="mu-tr up">▲${d}</span>` : d < 0 ? `<span class="mu-tr down">▼${-d}</span>` : '<span class="mu-tr same">•</span>';
  };

  let plays = 0, mins = 0;
  cur.vals.forEach((n, pid) => { plays += n; mins += n * muDurMs(pid) / 60000; });
  const from = cur.base ? muAddDays(cur.base.date, 1) : (v.mode === 'year' ? cur.end.date.slice(0, 4) + '-01-01' : '0000-00-00');
  let newTracks = 0;
  MU.tracks.forEach(t => { if (t.added && t.added >= from && t.added <= cur.end.date) newTracks++; });
  const periodLbl = { week: 'за тиждень', month: 'за місяць', year: `за ${cur.end.date.slice(0, 4)}`, all: 'за весь час' }[v.mode];
  const newLbl = v.mode === 'all' ? 'треків у бібліотеці' : 'нових треків';
  if (v.mode === 'all') newTracks = MU.tracks.size;

  const art = new Map(), artMs = new Map();
  cur.vals.forEach((n, pid) => { const a = MU.tracks.get(pid)?.artist || '—'; art.set(a, (art.get(a) || 0) + n); artMs.set(a, (artMs.get(a) || 0) + n * muDurMs(pid)); });
  const artists = [...art.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8), aMax = artists.length ? artists[0][1] : 1;

  const bars = [];
  for (let k = 1; k < S.length; k++) {
    if (v.y !== 'all' && S[k].date.slice(0, 4) !== String(v.y)) continue;
    let t = 0; for (const pid in S[k].plays) { const d = S[k].plays[pid] - (S[k - 1].plays[pid] || 0); if (d > 0) t += d; }
    bars.push([S[k].date, t]);
  }
  const wk = bars.slice(-26), wMax = Math.max(1, ...wk.map(b => b[1]));

  const nm = {};
  MU.tracks.forEach(t => { if (t.added) { const k = t.added.slice(0, 7); nm[k] = (nm[k] || 0) + 1; } });
  let months = [];
  if (v.y === 'all') { const keys = Object.keys(nm).sort().slice(-12); months = keys.map(k => [k, nm[k]]); }
  else for (let m = 1; m <= 12; m++) { const k = `${v.y}-${muPad(m)}`; months.push([k, nm[k] || 0]); }
  const mMax = Math.max(1, ...months.map(m => m[1]));

  const years = muYears();
  const chip = (lbl, val, on) => `<button class="gf${on ? ' active' : ''}" onclick="muSetYear('${val}')">${lbl}</button>`;
  const modeBtn = (m, lbl) => `<button class="mu-seg${(v.period ? 'period' : v.mode) === m ? ' on' : ''}" onclick="muSetMode('${m}')">${lbl}</button>`;
  const periodTxt = v.y === 'all' ? 'Весь час' : String(v.y);
  const sortBtn = (s, lbl) => `<button class="mu-seg${MU.sort === s ? ' on' : ''}" onclick="muSetSort('${s}')">${lbl}</button>`;

  const podium = top.slice(0, 3).map(([pid, n], k) => {
    const t = MU.tracks.get(pid) || {};
    return `<div class="mu-pod p${k + 1}"><div class="mu-medal">${['🥇', '🥈', '🥉'][k]}</div>${muAvatar(t.artist)}
      <div class="mu-pn">${esc(t.name)}${muBadge(pid)}</div><div class="mu-pa">${esc(t.artist)}</div>
      <div class="mu-pc"><b>${n}</b> ${v.mode === 'week' || v.mode === 'month' ? 'раз' : 'прослух.'} · ${muTime(n * muDurMs(pid))} ${trend(pid, k + 1)}</div></div>`;
  }).join('');
  const rows = top.slice(3).map(([pid, n], k) => {
    const t = MU.tracks.get(pid) || {}, r = k + 4, wd = lastDelta && !(v.mode === 'week') ? lastDelta.vals.get(pid) : 0;
    return `<div class="mu-row"><span class="mu-rk">${r}</span>${muAvatar(t.artist)}
      <div class="mu-nm"><div>${esc(t.name)}${muBadge(pid)}</div><small>${esc(t.artist)}${wd ? ` · <span style="color:#4cd9a0">+${wd}</span>` : ''}</small></div>
      <div class="mu-bar"><i style="width:${(muMetric(pid, n) / maxV * 100).toFixed(0)}%"></i></div>
      <div class="mu-n"><b>${n}</b><small style="color:var(--muted2)">${muTime(n * muDurMs(pid))}</small></div><div class="mu-t">${trend(pid, r)}</div></div>`;
  }).join('');

  const active = v.period ? (v.y === 'all' ? 'all' : 'year') : v.mode;
  const pb = (id, lbl) => `<button class="mu-seg${active === id ? ' on' : ''}" onclick="muPeriod('${id}')">${lbl}</button>`;
  const yearSel = active === 'year' ? `<select class="mu-sel" onchange="muSetYear(this.value)">${years.map(y => `<option value="${y}"${y === v.y ? ' selected' : ''}>${y}</option>`).join('')}</select>` : '';
  const periodBar = `<div class="mu-bar2"><div class="mu-segs">${v.canDyn ? pb('week', 'Тиждень') + pb('month', 'Місяць') : ''}${pb('year', 'Рік')}${pb('all', 'Весь час')}</div>${yearSel}</div>`;

  const topHTML = `
    <div class="mu-hero">
      <div class="mu-head"><div><div class="mu-title">🎧 Музика · ${periodTxt}</div>
        <div class="mu-sub">Останній знімок: ${muFmtDate(S[S.length - 1].date)} · знімків: ${S.length}</div></div>
        <div class="mu-up">${upload}</div></div>
      <div class="mu-tiles">
        <div class="mu-tile"><b>${plays}</b><span>прослуховувань ${periodLbl}</span></div>
        <div class="mu-tile"><b>${muHours(mins / 60)}г</b><span>музики</span></div>
        <div class="mu-tile" title="Скільки різних треків ти слухав: кожен рахується один раз, скільки б разів його не вмикав"><b>${cur.vals.size}</b><span>різних треків<br><small>без повторів</small></span></div>
        <div class="mu-tile"><b>${newTracks}</b><span>${newLbl}</span></div>
      </div>
    </div>
    ${S.length < 2 ? '<div class="mu-hint">💡 Динаміка (стрілки ▲▼, тиждень/місяць, графік, місяці) зʼявиться після другого завантаження плейліста (в інший день).</div>' : ''}
    <div class="an-card mu-card"><div class="an-ttl"><span>🏆</span> Топ-25 ${periodLbl}${MU.sort === 'time' ? ' · за годинами' : ''}
        <span class="mu-segs" style="margin-left:auto">${sortBtn('plays', 'За кількістю')}${sortBtn('time', 'За годинами')}</span></div>
      <div class="mu-podium">${podium}</div><div class="mu-list">${rows}</div>
      <div class="mu-note">Значки біля треків: ⭐ 25, 🔥 50, 💯 100 прослуховувань за весь час. ▲▼ показують, як трек піднявся чи впав у топі порівняно з попереднім періодом.</div></div>
    <div class="an-card mu-card"><div class="an-ttl"><span>🎼</span> Усі прослухані ${periodLbl} (${list.length})</div>
      <input class="fi" id="muQ" placeholder="Пошук за треком чи виконавцем…" value="${esc(MU.q)}" oninput="muSetQ(this.value)" style="margin-bottom:8px">
      <div id="muAllList"></div></div>`;

  const tasteHTML = `
    <div class="mu-two">
      <div class="an-card mu-card"><div class="an-ttl"><span>🎤</span> Топ виконавців</div>
        ${artists.map(([a, n], k) => `<div class="mu-art"><div class="mu-ah"><span>${muAvatar(a)} ${esc(a)}</span><b>${n} <small style="color:var(--muted2);font-weight:400">· ${muTime(artMs.get(a))}</small></b></div><div class="mu-ab"><i class="c${k % 4}" style="width:${(n / aMax * 100).toFixed(0)}%"></i></div></div>`).join('')}</div>
      <div class="an-card mu-card"><div class="an-ttl"><span>📈</span> Прослуховування по тижнях</div>
        ${wk.length ? `<div class="mu-cols">${wk.map(([d, n]) => `<div class="mu-col" title="${muFmtDate(d)}: ${n}"><small>${n}</small><i style="height:${Math.max(4, n / wMax * 100).toFixed(0)}px"></i><em>${d.slice(8)}.${d.slice(5, 7)}</em></div>`).join('')}</div>` : '<div class="mu-empty">Зʼявиться після другого завантаження</div>'}
        <div class="an-ttl" style="margin-top:18px"><span>➕</span> Нові треки по місяцях</div>
        <div class="mu-cols">${months.map(([k, n]) => `<div class="mu-col" title="${k}: ${n}"><small>${n || ''}</small><i class="g" style="height:${n ? Math.max(4, n / mMax * 80).toFixed(0) : 2}px"></i><em>${MU_MONTHS[+k.slice(5) - 1]}</em></div>`).join('')}</div>
      </div>
    </div>
    <div class="mu-two">${muGenreCard(cur.vals)}${muDecadeCard(cur.vals)}</div>
    ${muMonthlyCard(v)}`;

  el.innerHTML = muTabsBar() + periodBar + (MU.tab === 'taste' ? tasteHTML : topHTML);
  muRenderAll();
  muRenderPicks();
}
