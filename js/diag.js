// =============================================
// INFINITY LOOP — DIAG.JS
// Журнал помилок бази, банер "база не відповідає",
// локальний кеш записів і діагностика в Налаштуваннях.
// =============================================
'use strict';

const IL_ERRLOG_KEY = 'il_errlog';
const IL_CACHE_KEY  = 'il_entries_cache';

// ─── ЖУРНАЛ ПОМИЛОК ───
function ilErrLogLoad() {
  try { return JSON.parse(localStorage.getItem(IL_ERRLOG_KEY) || '[]'); } catch (e) { return []; }
}
function logDbError(where, err, showBanner) {
  try {
    const e = err || {};
    const rec = {
      t: new Date().toISOString(),
      where: where,
      msg: String(e.message || e.error_description || e.msg || e || 'невідома помилка').slice(0, 300),
      code: e.code || e.status || '',
      details: e.details || e.hint || ''
    };
    const log = ilErrLogLoad();
    log.unshift(rec);
    localStorage.setItem(IL_ERRLOG_KEY, JSON.stringify(log.slice(0, 40)));
  } catch (x) {}
  console.error('[IL] ' + where, err);
  if (showBanner) ilBannerShow('⚠ Не вдалося зберегти зміни: база не відповідає. Спробуй ще раз за хвилину.', false);
}
function clearErrLog() {
  try { localStorage.removeItem(IL_ERRLOG_KEY); } catch (e) {}
  renderDiagPanel();
}
window.addEventListener('error', ev => {
  logDbError('JS-помилка', { message: (ev.message || '') + (ev.filename ? ' @' + ev.filename.split('/').pop() + ':' + ev.lineno : '') });
});
window.addEventListener('unhandledrejection', ev => {
  logDbError('Promise', ev.reason);
});

// ─── КЕШ ЗАПИСІВ (щоб бачити список, коли база лежить) ───
function ilCacheSave(entries) {
  try { localStorage.setItem(IL_CACHE_KEY, JSON.stringify({ t: Date.now(), entries: entries })); } catch (e) {}
}
function ilCacheLoad() {
  try {
    const c = JSON.parse(localStorage.getItem(IL_CACHE_KEY) || 'null');
    return c && Array.isArray(c.entries) ? c : null;
  } catch (e) { return null; }
}
function ilAgo(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'щойно';
  if (m < 60) return m + ' хв тому';
  const h = Math.round(m / 60);
  if (h < 48) return h + ' год тому';
  return Math.round(h / 24) + ' дн тому';
}

// ─── БАНЕР ───
function ilBannerShow(text, withRetry) {
  let b = document.getElementById('ilBanner');
  if (!b) {
    b = document.createElement('div');
    b.id = 'ilBanner';
    b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#b45309;color:#fff;' +
      'padding:8px 12px;font-size:13px;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.4);line-height:1.4';
    (document.body || document.documentElement).appendChild(b);
  }
  b.innerHTML = '';
  const s = document.createElement('span');
  s.textContent = text + ' ';
  b.appendChild(s);
  if (withRetry) {
    const btn = document.createElement('button');
    btn.textContent = 'Спробувати знову';
    btn.style.cssText = 'margin-left:6px;padding:3px 10px;border:1px solid #fff;background:transparent;color:#fff;border-radius:6px;cursor:pointer';
    btn.onclick = () => location.reload();
    b.appendChild(btn);
  }
  const x = document.createElement('button');
  x.textContent = '✕';
  x.style.cssText = 'margin-left:8px;border:0;background:transparent;color:#fff;cursor:pointer;font-size:14px';
  x.onclick = ilBannerHide;
  b.appendChild(x);
}
function ilBannerHide() {
  const b = document.getElementById('ilBanner');
  if (b) b.remove();
}

// ─── ДІАГНОСТИКА ───
var _diagResults = [];

function _withTimeout(p, ms) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('таймаут ' + (ms / 1000) + ' с')), ms))]);
}
async function _diagStep(name, fn) {
  const t0 = performance.now();
  let rec;
  try {
    const info = await _withTimeout(fn(), 20000);
    rec = { name: name, ok: true, ms: Math.round(performance.now() - t0), info: info || '' };
  } catch (e) {
    rec = { name: name, ok: false, ms: Math.round(performance.now() - t0), info: String(e.message || e) };
    logDbError('Діагностика: ' + name, e);
  }
  _diagResults.push(rec);
  _renderDiagResults();
}
function _renderDiagResults() {
  const out = document.getElementById('diagOut');
  if (!out) return;
  out.innerHTML = _diagResults.map(r =>
    '<div style="padding:6px 0;border-bottom:1px solid var(--border,#333);font-size:13px">' +
    (r.ok ? '✅' : '❌') + ' <b>' + r.name + '</b> <span style="color:var(--muted2,#999)">(' + r.ms + ' мс)</span>' +
    (r.info ? '<div style="font-size:12px;color:var(--muted2,#999);margin-left:22px;word-break:break-word">' + String(r.info).replace(/</g, '&lt;') + '</div>' : '') +
    '</div>').join('');
}

async function runDiagnostics() {
  const btn = document.getElementById('diagBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Перевіряю…'; }
  _diagResults = [];
  _renderDiagResults();

  await _diagStep('Бібліотека Supabase завантажена', async () => {
    if (!window.supabase) throw new Error('supabase-js не завантажився (інтернет або блокувальник?)');
    if (!SB) throw new Error('клієнт не створений (USE_SUPABASE=' + USE_SUPABASE + ')');
    return 'ок';
  });
  await _diagStep('Сервер входу (Auth) відповідає', async () => {
    const r = await fetch(SUPABASE_URL + '/auth/v1/health', { headers: { apikey: SUPABASE_ANON } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return 'HTTP ' + r.status;
  });
  await _diagStep('Сесія адміна чинна', async () => {
    const { data, error } = await SB.auth.getSession();
    if (error) throw error;
    if (!data || !data.session) throw new Error('немає активної сесії: вийди й увійди знову');
    return 'ок';
  });
  await _diagStep('База: кількість записів', async () => {
    const { count, error } = await SB.from('entries').select('id', { count: 'exact', head: true });
    if (error) throw error;
    return count + ' записів у таблиці';
  });
  await _diagStep('База: завантаження 1000 записів (як на старті)', async () => {
    const { data, error } = await SB.from('entries').select('*').order('id', { ascending: false }).range(0, 999);
    if (error) throw error;
    return data.length + ' рядків, ~' + Math.round(JSON.stringify(data).length / 1024) + ' КБ';
  });
  await _diagStep('База: жанри', async () => {
    const { data, error } = await SB.from('genres').select('name');
    if (error) throw error;
    return data.length + ' жанрів';
  });

  const c = ilCacheLoad();
  _diagResults.push({ name: 'Збережена копія на цьому пристрої', ok: !!c, ms: 0,
    info: c ? c.entries.length + ' записів, оновлено ' + ilAgo(c.t) : 'ще немає (створиться після першого успішного завантаження)' });
  _renderDiagResults();

  renderDiagPanel(true);
  if (btn) { btn.disabled = false; btn.textContent = '▶ Перевірити ще раз'; }
}

function renderDiagPanel(keepResults) {
  const logBox = document.getElementById('diagLog');
  if (!logBox) return;
  if (!keepResults) { _renderDiagResults(); }
  const log = ilErrLogLoad();
  logBox.innerHTML = '<div style="font-size:11px;color:var(--muted,#888);margin:14px 0 6px;text-transform:uppercase;letter-spacing:.5px">Журнал помилок (' + log.length + ')</div>' +
    (log.length ? log.slice(0, 15).map(r =>
      '<div style="font-size:12px;padding:5px 0;border-bottom:1px solid var(--border,#333);word-break:break-word">' +
      '<span style="color:var(--muted2,#999)">' + new Date(r.t).toLocaleString('uk-UA') + '</span> · <b>' + String(r.where).replace(/</g, '&lt;') + '</b>: ' +
      String(r.msg).replace(/</g, '&lt;') + (r.code ? ' [' + r.code + ']' : '') + '</div>').join('')
      : '<div style="font-size:12px;color:var(--muted2,#999)">Порожньо: помилок не було</div>');
}

function ilReportText() {
  const lines = ['Infinity Loop: звіт діагностики', 'Час: ' + new Date().toLocaleString('uk-UA'), 'Пристрій: ' + navigator.userAgent, ''];
  _diagResults.forEach(r => lines.push((r.ok ? 'OK   ' : 'FAIL ') + r.name + ' (' + r.ms + ' мс): ' + r.info));
  lines.push('', 'Журнал помилок:');
  ilErrLogLoad().slice(0, 20).forEach(r => lines.push(r.t + ' | ' + r.where + ' | ' + r.msg + (r.code ? ' [' + r.code + ']' : '') + (r.details ? ' | ' + r.details : '')));
  return lines.join('\n');
}
async function copyDiagReport() {
  const txt = ilReportText();
  try { await navigator.clipboard.writeText(txt); alert('Звіт скопійовано. Встав його в чат.'); }
  catch (e) { prompt('Скопіюй звіт вручну:', txt); }
}

// ─── ІНДИКАТОР СИНХРОНІЗАЦІЇ (маленька плашка внизу) ───
function ilSync(state) {
  let el = document.getElementById('ilSync');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ilSync';
    el.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:99998;padding:6px 12px;border-radius:999px;' +
      'font-size:12px;background:rgba(30,30,30,.92);color:#fff;border:1px solid rgba(255,255,255,.2);' +
      'box-shadow:0 2px 8px rgba(0,0,0,.4);transition:opacity .3s;pointer-events:none';
    (document.body || document.documentElement).appendChild(el);
  }
  clearTimeout(el._t);
  el.style.opacity = '1';
  if (state === 'loading') el.textContent = '↻ Оновлюю дані…';
  else if (state === 'ok') { el.textContent = '✓ Дані оновлено'; el._t = setTimeout(() => { el.style.opacity = '0'; }, 2000); }
  else if (state === 'fail') { el.textContent = '⚠ Не вдалося оновити'; el._t = setTimeout(() => { el.style.opacity = '0'; }, 4000); }
  else el.style.opacity = '0';
}
