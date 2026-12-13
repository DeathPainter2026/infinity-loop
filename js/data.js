// =============================================
// INFINITY LOOP — DATA.JS
// All data access goes through _cache (set by db.js)
// =============================================
'use strict';

// ─── Захист від HTML у назвах/жанрах ───
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

// ─── Сезони одного серіалу = один серіал у підрахунках ───
const SERIAL_TYPES = ['serial','anime-serial','mult-serial','tvshow'];
function seriesBase(name) {
  let s = String(name || '').toLowerCase().trim();
  // "Назва: Сезон 3. Підназва", "Назва (season 3)": усе до слова «Сезон N» і є назвою серіалу
  const m = s.match(/^(.*?)[\s,:;–—.\-]*\(?\s*(?:сезон|season|sezon)\s*\.?\s*№?\s*\d+/i);
  if (m && m[1].trim()) return m[1].trim();
  s = s.replace(/^\s*(?:сезон|season)\s*\d+\s*[-–—:,.]*\s*/i, '')                          // "Сезон 12 — Назва"
       .replace(/[\s,:;–—-]*\(?\s*\d+\s*-?\s*(?:й|ий|го)?\s*(?:сезон|season)\s*\)?\s*$/i, '') // "Назва 12 сезон", "12-й сезон"
       .replace(/[\s,:;–—-]+s\s*\d+\s*$/i, '');                                              // "Назва S12"
  return s.trim();
}
// Правила, за якими записи рахуються як ОДИН тайтл. Записи зʼєднуються, якщо збігається хоча б одне:
//  1) ручна група (поле «Група»): діє окремо від усіх інших правил;
//  2) назва серіалу: у назві є «Сезон N» (будь-який тип) → текст до нього;
//     для серіалів/аніме-серіалів/мультсеріалів/ТВ-шоу ще й текст до першої двокрапки;
//  3) той самий IMDb ID (лише серіали).
function seriesTokens(e) {
  if (e.series) return ['g:' + String(e.series).trim().toLowerCase()];
  const isSerial = SERIAL_TYPES.includes(e.type);
  const lower = String(e.name || '').toLowerCase().trim();
  let base = seriesBase(e.name);
  const hasMarker = !!base && base !== lower;
  if (!isSerial && !hasMarker) return ['e' + e.id];
  base = base || lower;
  if (isSerial && !hasMarker) {
    const i = base.indexOf(':');
    if (i >= 3) base = base.slice(0, i).trim();
  }
  const t = ['s:' + base];
  if (isSerial && e.imdbId) t.push('i:' + e.imdbId);
  return t;
}
function seriesKey(e) { return seriesTokens(e)[0]; }
function countTitles(list) {
  const parent = new Map();
  const find = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const roots = [];
  list.forEach(e => {
    const t = seriesTokens(e);
    t.forEach(x => { if (!parent.has(x)) parent.set(x, x); });
    for (let i = 1; i < t.length; i++) {
      const ra = find(t[0]), rb = find(t[i]);
      if (ra !== rb) parent.set(ra, rb);
    }
    roots.push(t[0]);
  });
  return new Set(roots.map(find)).size;
}

// ─── Getters from cache ───
function getEntries()  { return window._cache?.entries  || []; }
function getGenres()   { return window._cache?.genres   || []; }
function getSettings() { return window._cache?.settings || {}; }
function getUsers()    { return window._cache?.users    || []; }

// ─── Legacy compat for old localStorage (migration on first load) ───
const OLD_KEY = 'infinityloop_data';

function migrateFromOldLocalStorage() {
  try {
    const raw = localStorage.getItem(OLD_KEY);
    if (!raw) return null;
    const old = JSON.parse(raw);
    console.log('Found old data, migrating...');
    return old;
  } catch(e) { return null; }
}

// ─── Helpers used throughout the app ───
function parseDurationMinutes(durStr) {
  if (!durStr || typeof durStr !== 'string') return 0;
  const m = durStr.trim().match(/^(\d+):(\d+)$/);
  if (m) return parseInt(m[1]) * 60 + parseInt(m[2]);
  return 0;
}

function calcStats(entries) {
  const ratings = entries.filter(e => e.rating).map(e => parseInt(e.rating));
  const avg = ratings.length ? (ratings.reduce((a,b)=>a+b,0)/ratings.length).toFixed(1) : '—';
  const fire = entries.filter(e => e.fire).length;
  const plan = entries.filter(e => e.status === 'plan').length;
  let totalMin = 0;
  // Only count watched entries for total time
  entries.filter(e => e.status === 'done').forEach(e => { totalMin += entryTotalMins(e); });
  const totalH = Math.floor(totalMin / 60);
  const totalM = totalMin % 60;
  return {
    total: countTitles(entries), avg, fire, plan, totalMin,
    hoursStr: `${totalH}:${String(totalM).padStart(2,'0')}`,
    daysStr:  (totalMin / 60 / 24).toFixed(1),
  };
}

function getTypeInfo(type) {
  return {
    film:          ['tp-film',   '🎬', 'Фільм'],
    serial:        ['tp-serial', '📺', 'Серіал'],
    'anime-serial':['tp-as',     '⛩️', 'Аніме Серіал'],
    'anime-film':  ['tp-af',     '🎌', 'Аніме Фільм'],
    mult:          ['tp-mult',   '🎨', 'Мультфільм'],
    'mult-serial': ['tp-ms',     '🎪', 'Мультсеріал'],
    tvshow:        ['tp-tv',     '📡', 'ТВ-шоу'],
  }[type] || ['', '🎬', type];
}

function getStatusInfo(status) {
  return {
    done: ['sp-done', '✅', 'Переглянуто'],
    now:  ['sp-now',  '👁️', 'Дивлюся'],
    plan: ['sp-plan', '📌', 'В планах'],
    drop: ['sp-drop', '❌', 'Кинув'],
  }[status] || ['', '', status];
}

function getRatingClass(r, fire) {
  if (fire) return 'r-fire';
  if (!r) return 'r-low';
  if (r >= 9) return 'r-high';
  if (r >= 7) return 'r-mid';
  if (r >= 5) return 'r-low';
  return 'r-bad';
}

function formatDate(d) {
  if (!d) return '—';
  const [y,m,day] = d.split('-');
  return `${day}.${m}.${y.slice(2)}`;
}

// ─── Повторні перегляди ───
// Той самий запис = та сама назва (для фільмів ще й той самий IMDb ID). Різні сезони серіалу
// (різні назви) повторним переглядом НЕ вважаються.
function _normName(n) { return String(n || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
function _watchDate(e) { return e.dateEnd || e.dateStart || ''; }
function rewatchIndex() {
  const byName = new Map(), byImdb = new Map();
  const put = (m, k, e) => { if (!m.has(k)) m.set(k, []); m.get(k).push(e); };
  getEntries().forEach(e => {
    if (e.status !== 'done') return;
    const n = _normName(e.name);
    if (n) put(byName, n, e);
    if (e.imdbId && !SERIAL_TYPES.includes(e.type)) put(byImdb, e.imdbId, e);
  });
  // Повертає null, якщо інших переглядів нема; інакше {count, last, rating, before}
  //  before = є перегляд РАНІШЕ за цей запис (тобто цей запис = повторний)
  return function (e) {
    const others = new Set();
    (byName.get(_normName(e.name)) || []).forEach(x => { if (x.id !== e.id) others.add(x); });
    if (e.imdbId && !SERIAL_TYPES.includes(e.type)) (byImdb.get(e.imdbId) || []).forEach(x => { if (x.id !== e.id) others.add(x); });
    if (!others.size) return null;
    let prev = [...others];
    const my = _watchDate(e);
    if (my && e.status === 'done') prev = prev.filter(x => _watchDate(x) && _watchDate(x) < my);
    const pool = prev.length ? prev : [...others];
    const last = pool.reduce((a, b) => (_watchDate(a) >= _watchDate(b) ? a : b));
    return { count: others.size, last: _watchDate(last), rating: last.rating || null, before: prev.length > 0 };
  };
}

// ─── Sync wrappers (called from UI) ───
async function addEntry(entry) {
  const saved = await syncAddEntry(entry);
  return saved;
}
async function updateEntry(id, patch) {
  await syncUpdateEntry(id, patch);
}
async function deleteEntry(id) {
  await syncDeleteEntry(id);
}
async function addGenre(name) {
  await syncAddGenre(name);
}
async function removeGenre(name) {
  await syncRemoveGenre(name);
}
async function saveSettings(patch) {
  await syncSaveSettings(patch);
}
async function addGuestUser(login, pass) {
  const exists = getUsers().find(u => u.login === login);
  if (exists) return false;
  await dbAddUser(login, pass, 'guest');
  window._cache.users.push({ login, pass, role: 'guest' });
  return true;
}
async function removeUser(login) {
  await dbRemoveUser(login);
  window._cache.users = window._cache.users.filter(u => u.login !== login || u.role === 'admin');
}
async function updateAdminPass(newPass) {
  await dbUpdateAdminPass(newPass);
  const admin = window._cache.users.find(u => u.role === 'admin');
  if (admin) admin.pass = newPass;
}

function entryTotalMins(e) {
  if (e.monthHours && Object.keys(e.monthHours).length > 0) {
    return Object.values(e.monthHours).reduce((a,b) => a+b, 0);
  }
  return parseDurationMinutes(e.dur || '');
}
