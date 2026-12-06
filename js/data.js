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
// Правила, за якими записи рахуються як один тайтл:
//  1) ручна група (поле «Група»);
//  2) у назві є «Сезон N» (будь-який тип): назва = текст до нього;
//  3) для серіалів/аніме-серіалів/мультсеріалів/ТВ-шоу: текст до першої двокрапки
//     («Брама Штейна: Нуль» і «Брама Штейна» = одне).
function seriesKey(e) {
  if (e.series) return 'g:' + String(e.series).trim().toLowerCase();
  const isSerial = SERIAL_TYPES.includes(e.type);
  const lower = String(e.name || '').toLowerCase().trim();
  let base = seriesBase(e.name);
  const hasMarker = !!base && base !== lower;
  if (!isSerial && !hasMarker) return 'e' + e.id;
  if (isSerial && e.imdbId) return 's:' + e.imdbId;
  base = base || lower;
  if (isSerial && !hasMarker) {
    const i = base.indexOf(':');
    if (i >= 3) base = base.slice(0, i).trim();
  }
  return 's:' + base;
}
function countTitles(list) { return new Set(list.map(seriesKey)).size; }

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
