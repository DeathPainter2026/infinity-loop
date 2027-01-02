// =============================================
// INFINITY LOOP — DB Layer
// Abstracts localStorage <-> Supabase
// =============================================
'use strict';

// ─── LOCAL FALLBACK ───
const LOCAL_KEY = 'il_db';

function localLoad() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null'); } catch(e) { return null; }
}
function localSave(data) {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(data)); } catch(e) {}
}

var OWNER_LOGIN = 'DeathPainter';   // власник даних (вайби бачать усі)

// ─── CURRENT USER ───
function currentUser() {
  return window._currentUser?.login || 'guest';
}

// =============================================
// ENTRIES
// =============================================
async function dbGetEntries() {
  if (!USE_SUPABASE || !SB) {
    return (localLoad()?.entries || []).filter(e => e.user_id === currentUser() || e.user_id === 'DeathPainter');
  }
  // Supabase віддає максимум 1000 рядків за запит — тягнемо порціями (з повторними спробами)
  try {
    const all = await dbFetchAllEntries();
    const mapped = all.map(dbToEntry);
    // Захист: база відповіла «0 записів», хоча раніше на пристрої було багато. Це схоже на втрату доступу
    // (прострочена сесія, права доступу), а не на справжнє порожнє сховище: копію не затираємо.
    const prev = (typeof ilCacheLoad === 'function') ? ilCacheLoad() : null;
    if (mapped.length === 0 && prev && prev.entries.length > 0) {
      logDbError('Завантаження записів', { message: 'база повернула 0 записів (на пристрої є копія: ' + prev.entries.length + ')', code: 'EMPTY' });
      window._ilLastLoadFailed = true;
      ilBannerShow('⚠ База повернула порожній список, хоча раніше було ' + prev.entries.length + ' записів. Показано збережену копію. Спробуй вийти й увійти знову.', true);
      return prev.entries;
    }
    ilCacheSave(mapped);      // запасна копія на цьому пристрої
    window._ilLastLoadFailed = false;
    ilBannerHide();
    return mapped;
  } catch (e) {
    logDbError('Завантаження записів', e);
    window._ilLastLoadFailed = true;
    const cached = ilCacheLoad();
    if (cached) {
      ilBannerShow('⚠ База не відповідає. Показано збережену копію (' + ilAgo(cached.t) + '). Зміни зараз не збережуться.', true);
      return cached.entries;
    }
    ilBannerShow('⚠ База не відповідає, і збереженої копії на цьому пристрої ще немає.', true);
    return [];
  }
}

async function dbFetchAllEntries() {
  let all = [], from = 0;
  while (true) {
    let res = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        res = await SB.from('entries').select('*').order('id', { ascending: false }).range(from, from + 999);
      } catch (e) { res = { error: e }; }
      if (!res.error) break;
      if (attempt < 3) await new Promise(r => setTimeout(r, 1500 * Math.pow(2, attempt)));   // 1.5с, 3с, 6с
    }
    if (res.error) throw res.error;
    if (from === 0 && res.data.length) {
      window._tagCols = ('moods' in res.data[0]);
      try { localStorage.setItem('il_tag_col', window._tagCols ? '1' : '0'); } catch (e) {}
      window._seriesColumn = ('series' in res.data[0]);
      try { localStorage.setItem('il_series_col', window._seriesColumn ? '1' : '0'); } catch (e) {}
    }
    all = all.concat(res.data);
    if (res.data.length < 1000) break;
    from += 1000;
  }
  return all;
}

async function dbAddEntry(entry) {
  if (!USE_SUPABASE || !SB) {
    const db = localLoad() || { entries: [], nextId: 1 };
    entry.id = db.nextId++;
    entry.user_id = currentUser();
    db.entries.unshift(entry);
    localSave(db);
    return entry;
  }
  const row = entryToDb(entry);
  row.user_id = currentUser();
  const { data, error } = await SB.from('entries').insert(row).select().single();
  if (error) { logDbError('Додавання запису', error, true); return null; }
  return dbToEntry(data);
}

async function dbUpdateEntry(id, patch) {
  if (!USE_SUPABASE || !SB) {
    const db = localLoad();
    if (!db) return;
    const idx = db.entries.findIndex(e => e.id === id);
    if (idx !== -1) { db.entries[idx] = { ...db.entries[idx], ...patch }; localSave(db); }
    return;
  }
  const row = entryToDb(patch);
  row.updated_at = new Date().toISOString();
  const { error } = await SB.from('entries').update(row).eq('id', id);
  if (error) logDbError('Оновлення запису', error, true);
}

async function dbDeleteEntry(id) {
  if (!USE_SUPABASE || !SB) {
    const db = localLoad();
    if (!db) return;
    db.entries = db.entries.filter(e => e.id !== id);
    localSave(db);
    return;
  }
  const { error } = await SB.from('entries').delete().eq('id', id);
  if (error) logDbError('Видалення запису', error, true);
}

// ─── Row converters ───
function entryToDb(e) {
  const row = {
    name: e.name, type: e.type, status: e.status,
    year: e.year || null,
    date_start: e.dateStart || null,
    date_end:   e.dateEnd   || null,
    dur: e.dur || null,
    seasons:  e.seasons  || null,
    episodes: e.episodes || null,
    rating: e.rating || null,
    fire:   e.fire   || false,
    imdb:   e.imdb   || null,
    genres: e.genres || [],
    notes:   e.notes   || null,
    emoji:   e.emoji   || '🎬',
    month_hours: e.monthHours ? JSON.stringify(e.monthHours) : null,
  };
  // нові колонки додаємо лише коли є значення (щоб не ламати збереження до оновлення бази)
  if (e.imdbId) row.imdb_id = e.imdbId;
  if (e.poster) row.poster = e.poster;
  if ((e.moods && e.moods.length) || (e.likes && e.likes.length) || e.pick || window._tagCols) {
    row.moods = e.moods || [];
    row.likes = e.likes || [];
    row.pick  = !!e.pick;
  }
  if ('series' in e) {   // група: колонка `series` має існувати в базі
    if (e.series) row.series = String(e.series).trim();
    else if (window._seriesColumn) row.series = null;
  }
  return row;
}
function dbToEntry(r) {
  return {
    id:        r.id,
    user_id:   r.user_id,
    name:      r.name,
    type:      r.type,
    status:    r.status,
    year:      r.year      || '',
    dateStart: r.date_start || '',
    dateEnd:   r.date_end   || '',
    dur:       r.dur        || '',
    seasons:   r.seasons    || null,
    episodes:  r.episodes   || null,
    rating:    r.rating     || null,
    fire:      r.fire       || false,
    imdb:      r.imdb       || null,
    genres:    r.genres     || [],
    notes:     r.notes      || '',
    emoji:     r.emoji      || '🎬',
    imdbId:    r.imdb_id    || '',
    series:    r.series     || '',
    moods:     r.moods      || [],
    likes:     r.likes      || [],
    pick:      !!r.pick,
    poster:    r.poster     || '',
    monthHours: r.month_hours ? JSON.parse(r.month_hours) : null,
  };
}

// =============================================
// GENRES
// =============================================
async function dbGetGenres() {
  if (!USE_SUPABASE || !SB) {
    return localLoad()?.genres || [];
  }
  const { data, error } = await SB.from('genres').select('name').order('name');
  if (error) { logDbError('Завантаження жанрів', error); return []; }
  return data.map(r => r.name);
}

async function dbAddGenre(name) {
  if (!USE_SUPABASE || !SB) {
    const db = localLoad() || {};
    if (!db.genres) db.genres = [];
    if (!db.genres.includes(name)) { db.genres.push(name); localSave(db); }
    return;
  }
  await SB.from('genres').upsert({ name }, { onConflict: 'name', ignoreDuplicates: true });
}

async function dbRemoveGenre(name) {
  if (!USE_SUPABASE || !SB) {
    const db = localLoad();
    if (!db) return;
    db.genres = db.genres.filter(g => g !== name);
    localSave(db);
    return;
  }
  await SB.from('genres').delete().eq('name', name);
}

// =============================================
// SETTINGS
// =============================================
async function dbGetSettings() {
  if (!USE_SUPABASE || !SB) {
    return localLoad()?.settings || {};
  }
  try {
    const { data, error } = await SB.from('settings').select('*').eq('user_id', currentUser()).maybeSingle();
    if (!data || error) return {};
    return {
      omdbKey:   data.omdb_key   || localStorage.getItem('il_omdb_key') || '',
      vibeYear:  data.vibe_year  || '2026',
      vibeTitle: data.vibe_title || '',
      vibeTags:  data.vibe_tags  || '',
    };
  } catch(e) { 
    return { omdbKey: localStorage.getItem('il_omdb_key') || '' };
  }
}

async function dbSaveSettings(patch) {
  if (!USE_SUPABASE || !SB) {
    const db = localLoad() || {};
    db.settings = { ...db.settings, ...patch };
    localSave(db);
    return;
  }
  // Get existing settings first to preserve other fields
  const existing = window._cache?.settings || {};
  const merged = { ...existing, ...patch };
  const row = {
    user_id:    currentUser(),
    omdb_key:   merged.omdbKey   || '',
    vibe_year:  merged.vibeYear  || '2026',
    vibe_title: merged.vibeTitle || '',
    vibe_tags:  merged.vibeTags  || '',
  };
  const { error } = await SB.from('settings').upsert(row, { onConflict: 'user_id' });
  if (error) console.error('Settings save error:', error);
  // Backup omdb key in localStorage
  if (merged.omdbKey) localStorage.setItem('il_omdb_key', merged.omdbKey);
}

// =============================================
// USERS (auth)
// =============================================
async function dbGetUsers() {
  if (!USE_SUPABASE || !SB) {
    return localLoad()?.users || [];
  }
  return [];   // паролі більше не завантажуються в браузер: вхід через Supabase Auth
}

async function dbAddUser(login, pass, role = 'guest') {
  if (!USE_SUPABASE || !SB) {
    const db = localLoad() || {};
    if (!db.users) db.users = [];
    if (!db.users.find(u => u.login === login)) {
      db.users.push({ login, pass, role });
      localSave(db);
    }
    return;
  }
  await SB.from('users').upsert({ login, pass, role }, { onConflict: 'login', ignoreDuplicates: true });
}

async function dbRemoveUser(login) {
  if (!USE_SUPABASE || !SB) {
    const db = localLoad();
    if (!db) return;
    db.users = db.users.filter(u => u.login !== login);
    localSave(db);
    return;
  }
  await SB.from('users').delete().eq('login', login).neq('role', 'admin');
}

async function dbUpdateAdminPass(newPass) {
  if (!USE_SUPABASE || !SB) {
    const db = localLoad();
    if (!db) return;
    const admin = db.users?.find(u => u.role === 'admin');
    if (admin) { admin.pass = newPass; localSave(db); }
    return;
  }
  await SB.from('users').update({ pass: newPass }).eq('role', 'admin');
}

// =============================================
// CACHE — keep entries in memory for fast UI
// =============================================
window._cache = { entries: [], genres: [], settings: {}, users: [] };
try { if (localStorage.getItem('il_series_col') === '1') window._seriesColumn = true; } catch (e) {}
try { if (localStorage.getItem('il_tag_col') === '1') window._tagCols = true; } catch (e) {}

// Миттєвий старт: якщо на пристрої є збережена копія, показуємо її одразу,
// а свіжі дані підтягуємо у фоні (навіть якщо база відповідає повільно).
function metaCacheKey() { return 'il_meta_cache_' + currentUser(); }
function metaCacheLoad() {
  try { return JSON.parse(localStorage.getItem(metaCacheKey()) || 'null'); } catch (e) { return null; }
}
function metaCacheSave() {
  try {
    const c = window._cache;
    localStorage.setItem(metaCacheKey(), JSON.stringify({ genres: c.genres, settings: c.settings, vibes: c.vibes, t: Date.now() }));
  } catch (e) {}
}

async function loadAllFresh() {
  const [entries, genres, settings, users, vibes] = await Promise.all([
    dbGetEntries(),
    dbGetGenres(),
    dbGetSettings(),
    dbGetUsers(),
    dbGetVibes(),
  ]);
  return { entries, genres, settings, users, vibes };
}

function rerenderAfterRefresh() {
  try {
    if (!window._vibeYearTouched && typeof pickVibeYear === 'function') window._currentVibeYear = pickVibeYear();
    refreshGenreFilters();
    refreshYearFilter();
    if (typeof updateYearBanner === 'function') updateYearBanner();
    const vis = id => { const el = document.getElementById(id); return el && el.style.display !== 'none'; };
    if (vis('analyticsPage') && typeof renderAnalytics === 'function') renderAnalytics();
    else if (vis('comparePage') && typeof renderCompare === 'function') renderCompare();
    else if (vis('wrappedPage') && typeof renderWrapped === 'function') renderWrapped();
    else if (typeof render === 'function') render();
  } catch (e) { logDbError('Оновлення екрана', e); }
}

async function loadAll() {
  const cachedEntries = (USE_SUPABASE && SB && typeof ilCacheLoad === 'function') ? ilCacheLoad() : null;
  const cachedMeta = cachedEntries ? metaCacheLoad() : null;

  if (cachedEntries && cachedMeta) {
    // 1) показуємо збережене одразу
    window._cache.entries  = cachedEntries.entries;
    window._cache.genres   = cachedMeta.genres   || [];
    window._cache.settings = cachedMeta.settings || {};
    window._cache.vibes    = cachedMeta.vibes    || [];
    window._cache.users    = [];
    // 2) свіже підтягуємо у фоні
    const startedAt = Date.now();
    ilSync('loading');
    loadAllFresh().then(fresh => {
      if (window._ilBgToken && window._ilBgToken !== startedAt) return;   // є новіше оновлення
      const wroteMeanwhile = (window._ilWriteTs || 0) > startedAt;       // користувач щось змінив, поки вантажилось
      if (!wroteMeanwhile) window._cache.entries = fresh.entries;
      window._cache.genres   = fresh.genres;
      window._cache.settings = fresh.settings;
      window._cache.users    = fresh.users;
      window._cache.vibes    = fresh.vibes;
      metaCacheSave();
      rerenderAfterRefresh();
      ilSync(window._ilLastLoadFailed ? 'fail' : 'ok');
    }).catch(e => { logDbError('Фонове оновлення', e); ilSync('fail'); });
    window._ilBgToken = startedAt;
    return;
  }

  const fresh = await loadAllFresh();
  window._cache.entries  = fresh.entries;
  window._cache.genres   = fresh.genres;
  window._cache.settings = fresh.settings;
  window._cache.users    = fresh.users;
  window._cache.vibes    = fresh.vibes;
  if (USE_SUPABASE && SB) metaCacheSave();
}

// Sync helpers that update cache + DB
async function syncAddEntry(entry) {
  window._ilWriteTs = Date.now();
  const saved = await dbAddEntry(entry);
  if (saved) { window._cache.entries.unshift(saved); ilCacheSave(window._cache.entries); }
  return saved;
}
async function syncUpdateEntry(id, patch) {
  window._ilWriteTs = Date.now();
  await dbUpdateEntry(id, patch);
  const idx = window._cache.entries.findIndex(e => e.id === id);
  if (idx !== -1) window._cache.entries[idx] = { ...window._cache.entries[idx], ...patch };
  ilCacheSave(window._cache.entries);
}
async function syncDeleteEntry(id) {
  window._ilWriteTs = Date.now();
  await dbDeleteEntry(id);
  window._cache.entries = window._cache.entries.filter(e => e.id !== id);
  ilCacheSave(window._cache.entries);
}
async function syncAddGenre(name) {
  await dbAddGenre(name);
  if (!window._cache.genres.includes(name)) window._cache.genres.push(name);
}
async function syncRemoveGenre(name) {
  await dbRemoveGenre(name);
  window._cache.genres = window._cache.genres.filter(g => g !== name);
}
async function syncSaveSettings(patch) {
  await dbSaveSettings(patch);
  window._cache.settings = { ...window._cache.settings, ...patch };
}

// =============================================
// VIBES (per-year banners)
// =============================================
async function dbGetVibes() {
  const local = JSON.parse(localStorage.getItem('il_vibes') || '[]');
  if (!USE_SUPABASE || !SB) return local;
  try {
    const { data, error } = await SB.from('vibes')
      .select('*')
      .eq('user_id', OWNER_LOGIN)
      .order('year', { ascending: false });
    if (error) { return local; } // Table might not exist yet
    return data.map(r => ({ id: r.id, year: r.year, title: r.title, tags: r.tags }));
  } catch(e) { return local; }
}

async function dbSaveVibe(year, title, tags) {
  // Always save to localStorage as backup
  const vibes = JSON.parse(localStorage.getItem('il_vibes') || '[]');
  const idx = vibes.findIndex(v => v.year === year);
  if (idx >= 0) vibes[idx] = { year, title, tags };
  else vibes.push({ year, title, tags });
  localStorage.setItem('il_vibes', JSON.stringify(vibes));

  if (!USE_SUPABASE || !SB) return;
  try {
    const { error } = await SB.from('vibes').upsert(
      { user_id: currentUser(), year, title, tags },
      { onConflict: 'user_id,year' }
    );
    if (error) console.error('Vibe save error:', error);
  } catch(e) { console.warn('Vibes table not ready:', e.message); }
}

async function dbDeleteVibe(year) {
  // Always update localStorage
  const vibes = JSON.parse(localStorage.getItem('il_vibes') || '[]');
  localStorage.setItem('il_vibes', JSON.stringify(vibes.filter(v => v.year !== year)));
  if (!USE_SUPABASE || !SB) return;
  try {
    await SB.from('vibes').delete().eq('user_id', currentUser()).eq('year', year);
  } catch(e) {}
}

// Cache helpers
async function syncGetVibes() {
  const vibes = await dbGetVibes();
  window._cache.vibes = vibes;
  return vibes;
}
async function syncSaveVibe(year, title, tags) {
  await dbSaveVibe(year, title, tags);
  if (!window._cache.vibes) window._cache.vibes = [];
  const idx = window._cache.vibes.findIndex(v => v.year === year);
  if (idx >= 0) window._cache.vibes[idx] = { year, title, tags };
  else window._cache.vibes.push({ year, title, tags });
  window._cache.vibes.sort((a,b) => b.year - a.year);
}
async function syncDeleteVibe(year) {
  await dbDeleteVibe(year);
  window._cache.vibes = (window._cache.vibes||[]).filter(v => v.year !== year);
}
