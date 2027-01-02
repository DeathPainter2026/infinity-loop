// ===== INFINITY LOOP — UI.JS =====

let _view = 'table';
let _yearFilter = 'all';
let _typeTab = 'all';
let _genre = 'all';
let _sort = 'date_desc';
let _search = '';
let _sidebarFilter = null;
let _deleteId = null;
let _resizableInited = false;

// ===== COLUMN WIDTHS =====
const COL_KEYS = ['num','name','type','year','date','dur','episodes','rating','imdb','status','genres'];
const COL_DEF  = { num:36, name:215, type:135, year:68, date:118, dur:90, episodes:100, rating:70, imdb:82, status:122, genres:185 };
const COL_STORE = 'il_cols';

function loadCols() {
  try { return Object.assign({}, COL_DEF, JSON.parse(localStorage.getItem(COL_STORE)||'{}')); }
  catch(e) { return Object.assign({}, COL_DEF); }
}
function saveCols(w) { try { localStorage.setItem(COL_STORE, JSON.stringify(w)); } catch(e){} }
let _cols = loadCols();

function getColStyle(key) {
  return `style="width:${_cols[key]}px;min-width:${_cols[key]}px;max-width:${_cols[key]}px"`;
}

function initResizable() {
  const head = document.getElementById('tableHead');
  if (!head) return;
  // Remove old handles first
  head.querySelectorAll('.rh').forEach(h => h.remove());

  head.querySelectorAll('.th[data-col]').forEach(th => {
    const col = th.dataset.col;
    const handle = document.createElement('div');
    handle.className = 'rh';
    handle.style.cssText = 'position:absolute;right:0;top:0;bottom:0;width:6px;cursor:col-resize;z-index:10;';
    th.style.position = 'relative';
    th.appendChild(handle);

    let startX, startW;
    handle.addEventListener('mousedown', e => {
      e.preventDefault(); e.stopPropagation();
      startX = e.clientX; startW = _cols[col];
      document.body.style.cssText += 'cursor:col-resize!important;user-select:none!important';

      const move = e2 => {
        _cols[col] = Math.max(40, startW + e2.clientX - startX);
        // Update all th and td for this col live
        document.querySelectorAll(`[data-col="${col}"]`).forEach(el => {
          el.style.width = _cols[col]+'px';
          el.style.minWidth = _cols[col]+'px';
          el.style.maxWidth = _cols[col]+'px';
        });
      };
      const up = () => {
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        saveCols(_cols);
        document.removeEventListener('mousemove', move);
        document.removeEventListener('mouseup', up);
      };
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    });
    // Set initial width on th
    th.style.width = _cols[col]+'px';
    th.style.minWidth = _cols[col]+'px';
    th.style.maxWidth = _cols[col]+'px';
  });
}

// ===== FILTERING =====
function getFiltered() {
  let data = getEntries();
  // Hide private entries from guests
  if (!isAdmin()) data = data.filter(e => !e.private);
  if (_sidebarFilter) {
    if (_sidebarFilter.key==='status') data = data.filter(e=>e.status===_sidebarFilter.val);
    else if (_sidebarFilter.key==='type') data = data.filter(e=>e.type===_sidebarFilter.val);
  } else if (_typeTab!=='all') {
    data = data.filter(e=>e.type===_typeTab);
  }
  if (_genre!=='all') data = data.filter(e=>(e.genres||[]).includes(_genre));
  if (_yearFilter!=='all') data = data.filter(e=>{ const d=(e.dateEnd||e.dateStart||''); return d ? d.startsWith(_yearFilter) : true; });
  if (_search) data = data.filter(e=>e.name.toLowerCase().includes(_search.toLowerCase()));
  data = [...data];
  if (_sort==='date_desc')   data.sort((a,b)=>(b.dateEnd||b.dateStart||'').localeCompare(a.dateEnd||a.dateStart||''));
  if (_sort==='date_asc')    data.sort((a,b)=>(a.dateEnd||a.dateStart||'').localeCompare(b.dateEnd||b.dateStart||''));
  if (_sort==='year_desc')   data.sort((a,b)=>parseInt(b.year||0)-parseInt(a.year||0));
  if (_sort==='year_asc')    data.sort((a,b)=>parseInt(a.year||0)-parseInt(b.year||0));
  if (_sort==='rating_desc') data.sort((a,b)=>(b.rating||0)-(a.rating||0));
  if (_sort==='imdb_desc')   data.sort((a,b)=>(b.imdb||0)-(a.imdb||0));
  if (_sort==='name_asc')    data.sort((a,b)=>a.name.localeCompare(b.name,'uk'));
  if (_sort==='name_desc')   data.sort((a,b)=>b.name.localeCompare(a.name,'uk'));
  return data;
}

// ===== TABLE =====
function renderTable() {
  const data = getFiltered();
  const admin = isAdmin();
  const rwOf = rewatchIndex();
  document.getElementById('tableBody').innerHTML = data.map((e,i)=>{
    const [tc,ti,tn] = getTypeInfo(e.type);
    const [sc,si,sn] = getStatusInfo(e.status);
    const rc = getRatingClass(e.rating, e.fire);
    const rLabel = e.fire ? (e.rating?`${e.rating}🔥`:'🔥') : (e.rating||'—');
    const genres = [...(e.genres||[])].sort((a,b)=>a.localeCompare(b,'uk')).map(g=>`<span class="g-tag">${esc(g)}</span>`).join('');
    const dateD = e.dateStart
      ? (e.dateEnd&&e.dateEnd!==e.dateStart ? `${formatDate(e.dateStart)}–${formatDate(e.dateEnd)}` : formatDate(e.dateStart))
      : '—';
    const durD = e.dur || (e.episodes?e.episodes+'ep':'—');
    const imdbH = e.imdb
      ? `<div class="imdb-cell"><span class="imdb-tag">IMDb</span><span class="imdb-v">${e.imdb}</span></div>`
      : '<span class="td-mono" style="color:var(--muted)">—</span>';

    return `<div class="t-row" onclick="${admin?`openEditModal(${e.id})`:''}">
      <div class="td td-num" data-col="num" style="width:${_cols.num}px;min-width:${_cols.num}px;max-width:${_cols.num}px">${i+1}</div>
      <div class="td" data-col="name" style="width:${_cols.name}px;min-width:${_cols.name}px;max-width:${_cols.name}px"><div class="td-name-cell"><div class="td-name-main">${esc(e.name)}${e.private&&isAdmin()?' 🔒':''}${e.pick?' <span title="Мій Оскар">🏆</span>':''}${(()=>{const r=rwOf(e);return r&&r.before?` <span title="Повторний перегляд. Попередній: ${formatDate(r.last)}" style="opacity:.85">🔁</span>`:'';})()}</div></div></div>
      <div class="td" data-col="type" style="width:${_cols.type}px;min-width:${_cols.type}px;max-width:${_cols.type}px"><span class="type-pill ${tc}">${ti}<span class="tp-name"> ${tn}</span></span></div>
      <div class="td td-mono" data-col="year" style="width:${_cols.year}px;min-width:${_cols.year}px;max-width:${_cols.year}px">${e.year||'—'}</div>
      <div class="td td-mono" data-col="date" style="width:${_cols.date}px;min-width:${_cols.date}px;max-width:${_cols.date}px">${dateD}</div>
      <div class="td td-mono" data-col="dur" style="width:${_cols.dur}px;min-width:${_cols.dur}px;max-width:${_cols.dur}px">${durD}</div>
      <div class="td td-mono" data-col="episodes" style="width:${_cols.episodes}px;min-width:${_cols.episodes}px;max-width:${_cols.episodes}px">${e.seasons||e.episodes ? `${e.seasons?e.seasons+'с ':' '}${e.episodes?e.episodes+'еп':''}`.trim() : '—'}</div>
      <div class="td" data-col="rating" style="width:${_cols.rating}px;min-width:${_cols.rating}px;max-width:${_cols.rating}px"><span class="r-val ${rc}">${rLabel}</span></div>
      <div class="td" data-col="imdb" style="width:${_cols.imdb}px;min-width:${_cols.imdb}px;max-width:${_cols.imdb}px">${imdbH}</div>
      <div class="td" data-col="status" style="width:${_cols.status}px;min-width:${_cols.status}px;max-width:${_cols.status}px"><span class="st-pill ${sc}">${si} ${sn}</span></div>
      <div class="td" data-col="genres" style="width:${_cols.genres}px;min-width:${_cols.genres}px;max-width:${_cols.genres}px"><div class="genre-tags">${genres}</div></div>
    </div>`;
  }).join('') || `<div style="padding:32px;text-align:center;color:var(--muted);font-family:'IM Fell English',serif;font-style:italic;font-size:17px">Нічого не знайдено…</div>`;

  // Apply col widths to header too
  document.querySelectorAll('#tableHead .th[data-col]').forEach(th=>{
    const c = th.dataset.col;
    th.style.width = _cols[c]+'px';
    th.style.minWidth = _cols[c]+'px';
    th.style.maxWidth = _cols[c]+'px';
  });
}

// ===== CARDS =====
function renderCards() {
  const data = getFiltered();
  const rwOf = rewatchIndex();
  document.getElementById('cardsGrid').innerHTML = data.map(e=>{
    const [tc,ti,tn] = getTypeInfo(e.type);
    const rc = getRatingClass(e.rating, e.fire);
    const rLabel = e.fire?(e.rating?`${e.rating}🔥`:'🔥'):(e.rating||'');
    return `<div class="media-card" onclick="${isAdmin()?`openEditModal(${e.id})`:''}">
      <div class="mc-poster${e.poster?' has-poster':''}"${e.poster?` style="background:url('${esc(e.poster)}') center/cover no-repeat"`:''}><span class="mc-type-icon"${e.poster?' style="display:none"':''}>${{film:'🎬',serial:'📺',"anime-serial":'⛩️',"anime-film":'🎌',mult:'🎨',"mult-serial":'🎪',"tvshow":'📡'}[e.type]||'🎬'}</span>${rLabel?`<div class="mc-r-badge ${rc}">${rLabel}</div>`:''}</div>
      <div class="mc-body">
        <div class="mc-type"><span class="type-pill ${tc}" style="font-size:10px">${ti} ${tn}</span></div>
        <div class="mc-title">${esc(e.name)}</div>
        <div class="mc-meta">${e.year||''} · ${e.dur||''}</div>
        ${(()=>{const r=rwOf(e);return r&&r.before?`<div class="mc-meta" title="Повторний перегляд" style="margin-top:2px">🔁 було ${formatDate(r.last)}</div>`:'';})()}
      </div>
    </div>`;
  }).join('') || `<div style="color:var(--muted);padding:24px;font-style:italic">Нічого не знайдено…</div>`;
}

function render() {
  if (_view==='table') renderTable();
  else renderCards();
  updateBadges();
  updateKPI();
  updateYearBanner();
  renderNowWatching();
  document.getElementById('tbSub').textContent = getFiltered().length + ' позицій';
  refreshYearFilter();
  // Re-init resizable each render (handles re-created DOM)
  requestAnimationFrame(initResizable);
}

// ===== VIEW =====
function setView(v) {
  _view = v;
  document.getElementById('tableWrap').style.display    = v==='table'    ? '' : 'none';
  document.getElementById('cardsGrid').style.display    = v==='cards'    ? 'grid' : 'none';
  document.getElementById('calendarView').style.display = v==='calendar' ? '' : 'none';
  document.getElementById('vbTable').classList.toggle('active', v==='table');
  document.getElementById('vbCards').classList.toggle('active', v==='cards');
  const vbCal = document.getElementById('vbCal');
  if (vbCal) vbCal.classList.toggle('active', v==='calendar');
  if (v==='calendar') renderCalendar();
  else render();
}

// ===== NAVIGATION =====
function gotoPage(page, el, keepFilter) {
  const isList = page==='list', isCmp = page==='compare', isStats = page==='analytics', isWrap = page==='wrapped', isMusic = page==='music';
  document.getElementById('listPage').style.display = isList?'':'none';
  document.getElementById('analyticsPage').style.display = isStats?'':'none';
  const cp = document.getElementById('comparePage');
  if (cp) cp.style.display = isCmp?'':'none';
  const wp = document.getElementById('wrappedPage');
  if (wp) wp.style.display = isWrap?'':'none';
  const mp = document.getElementById('musicPage');
  if (mp) mp.style.display = isMusic?'':'none';
  document.getElementById('yearBanner').style.display = isList?'':'none';
  document.getElementById('kpiRow').style.display = isList?'':'none';
  document.getElementById('tbTitle').textContent = isList?'Мій список':(isMusic?'Музика':isCmp?'Порівняння років':(isWrap?'Підсумки року':'Статистика'));
  document.querySelectorAll('.nav-item').forEach(i=>i.classList.remove('active'));
  if (el) el.classList.add('active');
  // "Мій список" = повний список: скидаємо статус-фільтр і вкладку типу
  if (isList && !keepFilter) {
    _sidebarFilter = null; _typeTab = 'all';
    document.querySelectorAll('.tt').forEach((b,i)=>b.classList.toggle('active', i===0));
  }
  if (isStats) renderAnalytics();
  else if (isCmp) renderCompare();
  else if (isWrap) renderWrapped();
  else if (isMusic) renderMusic();
  else render();
}

// ===== FILTERS =====
function setTypeTab(type,el) {
  _typeTab=type; _sidebarFilter=null;
  document.querySelectorAll('.tt').forEach(b=>b.classList.remove('active'));
  el.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(i=>i.classList.remove('active'));
  document.querySelector('.nav-item').classList.add('active');
  render();
}
function setGenre(genre,el) {
  _genre=genre;
  document.querySelectorAll('.gf').forEach(b=>b.classList.remove('active'));
  el.classList.add('active');
  render();
}
function setSort(val) { _sort=val; render(); }
function doSearch(val) { _search=val; render(); }
function sidebarFilter(key,val,el) {
  _sidebarFilter={key,val}; _typeTab='all';
  document.querySelectorAll('.nav-item').forEach(i=>i.classList.remove('active'));
  el.classList.add('active');
  document.querySelectorAll('.tt').forEach(b=>b.classList.remove('active'));
  gotoPage('list',null,true);
}
function refreshGenreFilters() {
  const c = document.getElementById('genreFilters');
  if (!c) return;
  // Build genre list from actual entries to guarantee exact match
  const fromEntries = [...new Set(
    getEntries().flatMap(e => e.genres || [])
  )];
  // Only show genres that exist in entries, sorted alphabetically
  const allGenres = [...new Set(fromEntries)].sort((a,b)=>a.localeCompare(b,'uk'));
  c.innerHTML = `<button class="gf${_genre==='all'?' active':''}" onclick="setGenre('all',this)">Всі</button>`
    + allGenres.map(g=>`<button class="gf${_genre===g?' active':''}" onclick="setGenre('${g.replace(/'/g,"\\'")}',this)">${g}</button>`).join('');
}

// ===== BADGES =====
function updateBadges() {
  const e = getEntries();
  document.getElementById('badgeTotal').textContent = e.length;
  document.getElementById('bPlan').textContent   = e.filter(x=>x.status==='plan').length;
  document.getElementById('bDrop').textContent   = e.filter(x=>x.status==='drop').length;
  // type badges removed from sidebar
}

// ===== KPI =====
function updateKPI() {
  // чіпи рахуються за вибраним роком (так само, як список і банер)
  const e = getEntries().filter(x => {
    if (_yearFilter === 'all') return true;
    const d = (x.dateEnd || x.dateStart || '');
    return d ? d.startsWith(_yearFilter) : true;
  });
  const st = calcStats(e);
  document.getElementById('kTotal').textContent = st.total;
  document.getElementById('kHours').textContent = st.hoursStr;
  document.getElementById('kDays').textContent  = `≈ ${st.daysStr} днів`;
  document.getElementById('kAvg').textContent   = st.avg;
  document.getElementById('kFire').textContent  = st.fire;
  document.getElementById('kPlan').textContent  = st.plan;
}

// ===== YEAR BANNER =====
function navYears() {
  const set = new Set([new Date().getFullYear()]);
  (window._cache?.vibes||[]).forEach(v => set.add(v.year));
  getEntries().forEach(e => { const y = parseInt((e.dateEnd||e.dateStart||'').substring(0,4)); if (y) set.add(y); });
  return [...set].sort((a,b)=>a-b);
}

function updateYearBanner() {
  const vibes = window._cache?.vibes || [];
  const sel = window._currentVibeYear;
  const isAll = sel === 'all';
  const curYear = isAll ? null : (sel || new Date().getFullYear());
  const vibe = isAll ? null : vibes.find(v => v.year === curYear);

  const ybYear = document.getElementById('ybYear');
  const ybTitle = document.getElementById('ybTitle');
  const ybTags  = document.getElementById('ybTags');
  if (ybYear)  ybYear.textContent  = isAll ? '∞' : curYear;
  if (ybTitle) ybTitle.textContent = isAll ? 'Весь час' : (vibe?.title || 'Infinity Loop');
  if (ybTags)  ybTags.textContent  = isAll ? '' : (vibe?.tags || '').replace(/\*/g, ' · ');

  const years = navYears();
  const hasPrev = isAll ? years.length > 0 : years.some(y => y < curYear);
  const hasNext = isAll ? false : years.some(y => y > curYear);
  const prev = document.getElementById('ybPrev');
  const next = document.getElementById('ybNext');
  if (prev) prev.style.opacity = hasPrev ? '1' : '0.2';
  if (next) next.style.opacity = hasNext ? '1' : '0.2';

  const yearEntries = getEntries().filter(e => {
    if (e.status !== 'done') return false;
    if (isAll) return true;
    return new Date(e.dateEnd || e.dateStart).getFullYear() === curYear;
  });
  const fire = yearEntries.filter(e=>e.fire).length;
  let totalMin = 0;
  yearEntries.forEach(e => { totalMin += parseDurationMinutes(e.dur||''); });
  const h = Math.floor(totalMin/60), m2 = totalMin%60;
  const hoursStr = totalMin ? `${h}:${String(m2).padStart(2,'0')}г` : '0г';
  document.getElementById('ybCount').textContent = countTitles(yearEntries);
  document.getElementById('ybHours').textContent = hoursStr;
  document.getElementById('ybFire').textContent  = `${fire}🔥`;
}

function switchVibeYear(dir) {
  const years = navYears();
  const cur = window._currentVibeYear;
  let target;
  if (cur === 'all') {
    if (dir < 0) target = years[years.length-1]; else return;
  } else {
    const ni = years.indexOf(cur) + dir;
    if (ni < 0 || ni >= years.length) return;
    target = years[ni];
  }
  setYearFilter(String(target));
}


function overlayClick(e,id) { if(e.target.id===id) closeModal(id); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }





function onStatusChange() {
  const status = document.getElementById('fStatus').value;
  const today = new Date().toISOString().split('T')[0];
  if (!document.getElementById('fDateStart').value && (status==='now'||status==='done'||status==='drop'))
    document.getElementById('fDateStart').value = today;
  if (!document.getElementById('fDateEnd').value && status==='done')
    document.getElementById('fDateEnd').value = today;
}






// ===== OMDB =====
async function fetchOMDB() {
  const name = document.getElementById('fName').value.trim();
  const key = getSettings().omdbKey || localStorage.getItem('il_omdb_key') || (typeof OMDB_KEY_DEFAULT !== 'undefined' ? OMDB_KEY_DEFAULT : '');
  if (!name || !key) return;
  try {
    const res = await fetch(`https://www.omdbapi.com/?t=${encodeURIComponent(name)}&apikey=${key}&type=movie`);
    const d = await res.json();
    if (d.Response==='True') {
      if (!document.getElementById('fYear').value && d.Year) document.getElementById('fYear').value=d.Year;
      if (!document.getElementById('fImdb').value && d.imdbRating&&d.imdbRating!=='N/A')
        document.getElementById('fImdb').value=parseFloat(d.imdbRating)||'';
      fillOmdbExtra(d);
      if (!document.getElementById('fGenres').value && d.Genre)
        document.getElementById('fGenres').value=d.Genre;
      if (!document.getElementById('fDur').value && d.Runtime&&d.Runtime!=='N/A') {
        const mins=parseInt(d.Runtime);
        if(mins) document.getElementById('fDur').value=`${Math.floor(mins/60)}:${String(mins%60).padStart(2,'0')}`;
      }
    }
  } catch(err) { console.warn('OMDB:', err); }
}


// ===== GENRE MULTI-SELECT =====
let _selectedGenres = [];

// Підказка під назвою: чи ти вже дивився це раніше
function updateRewatchHint() {
  const box = document.getElementById('fRewatch');
  if (!box) return;
  const name = document.getElementById('fName').value.trim();
  if (!name) { box.style.display = 'none'; return; }
  const idv = parseInt(document.getElementById('fId').value, 10) || null;
  const r = rewatchIndex()({ id: idv, name, type: document.getElementById('fType').value,
    imdbId: document.getElementById('fImdbId').value.trim(), status: 'plan' });
  if (!r) { box.style.display = 'none'; return; }
  const when = r.last ? 'останній перегляд ' + formatDate(r.last) : 'дату не вказано';
  const rate = r.rating ? ' · оцінка ' + r.rating : '';
  const times = r.count > 1 ? ' · переглядів: ' + r.count : '';
  box.textContent = '🔁 ' + (idv ? 'Є інші перегляди: ' : 'Ти вже дивився це: ') + when + rate + times;
  box.style.display = '';
}

// ===== Відчуття / що зачепило / обране року =====
const MOODS = ['😭 Сумний', '😂 Веселий', '🥵 Хтивий', '🤯 Мізки вибухнули', '😱 Страшний', '🥰 Затишний', '😡 Бісив', '😴 Нудний', '🥹 Я плакав', '🫣 Шокував', '🫠 Емоційно виснажив', '🧩 Загадковий', '⏳ Залишив післясмак', '🤔 Змусив задуматись', '😬 Ніяково', '😮‍💨 Напружений', '✨ Надихнув', '🤡 Так погано, що добре'];
const LIKES = ['🦸 Головний герой', '🦹 Головна героїня', '😈 Лиходій', '🎭 Актор', '💃 Акторка', '🎭 Акторський склад', '🏗️ Декорації та локації', '👥 Персонажі й стосунки', '🌪️ Несподіваний поворот', '📖 Сюжет', '💬 Діалоги', '💔 Кінцівка', '🎵 Музика', '🎬 Візуал', '🌍 Атмосфера', '🌌 Світ і лор', '🤣 Гумор', '⚔️ Екшн', '💞 Романтика', '🏳️‍🌈 Квір-лінія', '🎞️ Режисура'];
let _moods = [], _likes = [];
function renderTagChips() {
  const mk = (id, opts, sel, fn) => {
    const el = document.getElementById(id); if (!el) return;
    el.innerHTML = opts.map(o => `<button type="button" class="ef-chip${sel.includes(o) ? ' on' : ''}" data-v="${o}" onclick="${fn}(this.dataset.v)">${o}</button>`).join('');
  };
  mk('fMoods', MOODS, _moods, 'toggleMood');
  mk('fLikes', LIKES, _likes, 'toggleLike');
}
function toggleMood(v) { _moods = _moods.includes(v) ? _moods.filter(x => x !== v) : [..._moods, v]; renderTagChips(); }
function toggleLike(v) { _likes = _likes.includes(v) ? _likes.filter(x => x !== v) : [..._likes, v]; renderTagChips(); }
function pickYearOf(e) { return parseInt((e.dateEnd || e.dateStart || '').slice(0, 4)) || parseInt(e.year) || null; }

function openAddModal() {
  document.getElementById('fId').value='';
  document.getElementById('modalTtl').textContent='Додати запис';
  ['fName','fYear','fDur','fSeries'].forEach(id=>document.getElementById(id).value='');
  if (typeof fillSeriesDatalist==='function') fillSeriesDatalist();
  ['fSeasons','fEpisodes','fRating','fImdb','fImdbId','fPoster'].forEach(id=>document.getElementById(id).value='');
  fPosterPreview('');
  document.getElementById('fType').value='film';
  updateRewatchHint();
  document.getElementById('fStatus').value='plan';
  document.getElementById('fDateStart').value='';
  document.getElementById('fDateEnd').value='';
  document.getElementById('fFire').checked=false;
  document.getElementById('fPick').checked=false;
  _moods=[]; _likes=[]; renderTagChips();
  document.getElementById('fGenres').value='';
  document.getElementById('delBtn').style.display='none';
  _selectedGenres=[];
  renderGenreDropdown();
  refreshMonthRows({});
  document.getElementById('entryModal').classList.add('open');
  setTimeout(()=>document.getElementById('fName').focus(),100);
}

function openEditModal(id) {
  const e = getEntries().find(x=>x.id===id);
  if (!e) return;
  document.getElementById('fId').value=id;
  document.getElementById('modalTtl').textContent='Редагувати запис';
  document.getElementById('fName').value=e.name;
  document.getElementById('fSeries').value=e.series||'';
  if (typeof fillSeriesDatalist==='function') fillSeriesDatalist();
  document.getElementById('fType').value=e.type;
  document.getElementById('fStatus').value=e.status;
  document.getElementById('fYear').value=e.year||'';
  document.getElementById('fDateStart').value=e.dateStart||'';
  document.getElementById('fDateEnd').value=e.dateEnd||'';
  document.getElementById('fDur').value=e.dur||'';
  document.getElementById('fSeasons').value=e.seasons||'';
  document.getElementById('fEpisodes').value=e.episodes||'';
  document.getElementById('fRating').value=e.rating||'';
  document.getElementById('fFire').checked=e.fire||false;
  document.getElementById('fPick').checked=!!e.pick;
  _moods=[...(e.moods||[])]; _likes=[...(e.likes||[])]; renderTagChips();
  document.getElementById('fImdb').value=e.imdb||'';
  document.getElementById('fImdbId').value=e.imdbId||'';
  document.getElementById('fPoster').value=e.poster||'';
  fPosterPreview(e.poster||'');
  document.getElementById('fGenres').value=(e.genres||[]).join(', ');
  _selectedGenres=[...(e.genres||[])];
  renderGenreDropdown();
  document.getElementById('delBtn').style.display='';
  updateRewatchHint();
  refreshMonthRows(e.monthHours||{});
  document.getElementById('entryModal').classList.add('open');
}

function renderGenreDropdown(filter='') {
  const trigger = document.getElementById('genreTrigger');
  const panel   = document.getElementById('genreDropList');
  if (!trigger || !panel) return;

  // Update trigger display
  const placeholder = document.getElementById('genrePlaceholder');
  // Remove old tags
  trigger.querySelectorAll('.gdt-tag').forEach(t=>t.remove());
  if (_selectedGenres.length===0) {
    placeholder.style.display='';
  } else {
    placeholder.style.display='none';
    const arrow = document.getElementById('genreArrow');
    [..._selectedGenres].sort((a,b)=>a.localeCompare(b,'uk')).forEach(g=>{
      const tag = document.createElement('span');
      tag.className='gdt-tag';
      tag.innerHTML=`${g}<span class="gdt-tag-x" onclick="event.stopPropagation();removeGenreTag('${g}')">×</span>`;
      trigger.insertBefore(tag, arrow);
    });
  }

  // Render list
  const genres = getGenres()
    .filter(g=>!filter||g.toLowerCase().includes(filter.toLowerCase()))
    .sort((a,b)=>a.localeCompare(b,'uk'));
  panel.innerHTML = genres.map(g=>{
    const sel = _selectedGenres.includes(g);
    return `<div class="gdp-item${sel?' selected':''}" onclick="event.stopPropagation();toggleGenreItem('${g}')">
      <div class="gdp-chk">${sel?'✓':''}</div>${g}
    </div>`;
  }).join('') || '<div style="padding:10px 12px;color:var(--muted);font-size:12px">Не знайдено</div>';

  // Sync hidden input
  document.getElementById('fGenres').value = _selectedGenres.join(', ');
}

function toggleGenreDropdown() {
  const panel = document.getElementById('genrePanel');
  const trigger = document.getElementById('genreTrigger');
  const isOpen = panel.classList.toggle('open');
  trigger.classList.toggle('open', isOpen);
  document.getElementById('genreArrow').textContent = isOpen?'▲':'▼';
  if (isOpen) {
    document.getElementById('genreSearch').value='';
    renderGenreDropdown();
    setTimeout(()=>document.getElementById('genreSearch').focus(), 50);
    // Close on outside click
    setTimeout(()=>{
      document.addEventListener('mousedown', closeGenreOnOutside, {once:true});
    }, 10);
  }
}

function closeGenreOnOutside(e) {
  const wrap = document.getElementById('genreDropWrap');
  if (wrap && !wrap.contains(e.target)) {
    document.getElementById('genrePanel').classList.remove('open');
    document.getElementById('genreTrigger').classList.remove('open');
    document.getElementById('genreArrow').textContent='▼';
  } else if (wrap && wrap.contains(e.target)) {
    // Re-attach listener
    document.addEventListener('mousedown', closeGenreOnOutside, {once:true});
  }
}

function toggleGenreItem(g) {
  const idx = _selectedGenres.indexOf(g);
  if (idx===-1) _selectedGenres.push(g);
  else _selectedGenres.splice(idx,1);
  renderGenreDropdown(document.getElementById('genreSearch')?.value||'');
  // Re-register outside click listener so dropdown stays open
  setTimeout(()=>{
    document.removeEventListener('click', closeGenreOnOutside);
    document.addEventListener('mousedown', closeGenreOnOutside, {once:true});
  }, 10);
}

function removeGenreTag(g) {
  _selectedGenres = _selectedGenres.filter(x=>x!==g);
  renderGenreDropdown();
}

function filterGenreDropdown(val) { renderGenreDropdown(val); }

// Override saveEntry to use _selectedGenres
async function saveEntry() {
  const id = document.getElementById('fId').value;
  const genres = (_selectedGenres.length > 0
    ? _selectedGenres
    : document.getElementById('fGenres').value.split(',').map(g=>g.trim()).filter(Boolean)
  ).sort((a,b)=>a.localeCompare(b,'uk'));
  const rating = parseInt(document.getElementById('fRating').value)||null;
  const fire = document.getElementById('fFire').checked;
  const type = document.getElementById('fType').value;
  const emojiMap={film:'🎬',serial:'📺','anime-serial':'⛩️','anime-film':'🎌',mult:'🎨','mult-serial':'🎪','tvshow':'📡'};
  const entry = {
    name:      document.getElementById('fName').value.trim(),
    type, status:document.getElementById('fStatus').value,
    year:      document.getElementById('fYear').value,
    dateStart: document.getElementById('fDateStart').value,
    dateEnd:   document.getElementById('fDateEnd').value,
    dur:       document.getElementById('fDur').value,
    seasons:   parseInt(document.getElementById('fSeasons').value)||null,
    episodes:  parseInt(document.getElementById('fEpisodes').value)||null,
    rating, fire,
    moods: [..._moods], likes: [..._likes], pick: document.getElementById('fPick').checked,
    imdb:      parseFloat(document.getElementById('fImdb').value)||null,
    imdbId:    document.getElementById('fImdbId').value.trim(),
    poster:    document.getElementById('fPoster').value,
    series:    document.getElementById('fSeries').value.trim(),
    genres, notes:'',
    emoji: emojiMap[type]||'🎬',
    monthHours: collectMonthHours(),
  };
  if (!entry.name) { alert('Введіть назву!'); return; }
  if (entry.pick) {
    const py = pickYearOf(entry);
    const others = getEntries().filter(x => x.pick && String(x.id) !== String(id) && pickYearOf(x) === py);
    if (py && others.length >= 5) {
      alert(`У ${py} році вже є 5 Оскарів: ${others.map(x => x.name).join(', ')}.\nЗабери Оскар в одного з них, щоб вручити цей.`);
      return;
    }
  }
  if (id) await updateEntry(parseInt(id), entry); else await addEntry(entry);
  closeModal('entryModal');
  render();
}

// ===== OMDB GENRE TRANSLATION =====
const OMDB_GENRES = {
  'Action': 'Екшн',
  'Adventure': 'Пригоди',
  'Animation': 'Анімація',
  'Biography': 'Біографія',
  'Comedy': 'Комедія',
  'Crime': 'Детектив',
  'Documentary': 'Документальний',
  'Drama': 'Драма',
  'Family': 'Сімейний',
  'Fantasy': 'Фентезі',
  'Film-Noir': 'Нуар',
  'History': 'Історичний',
  'Horror': 'Жахи',
  'Music': 'Музичний',
  'Musical': 'Мюзикл',
  'Mystery': 'Детектив',
  'Romance': 'Романтика',
  'Sci-Fi': 'Наукова фантастика',
  'Science Fiction': 'Наукова фантастика',
  'Short': 'Короткометражка',
  'Sport': 'Спорт',
  'Superhero': 'Супергерої',
  'Thriller': 'Трилер',
  'War': 'Воєнний',
  'Western': 'Вестерн',
  'Anime': 'Аніме',
  'Supernatural': 'Надприродне',
  'Psychological': 'Психологічний трилер',
  'Mecha': 'Меха',
  'Shounen': 'Сьонен',
  'Seinen': 'Сейнен',
  'Isekai': 'Ісекай',
  'Post-Apocalyptic': 'Постапокаліпсис',
  'Dystopia': 'Антиутопія',
  'Cyberpunk': 'Кіберпанк',
  'Dark Fantasy': 'Темне фентезі',
  'Catastrophe': 'Катастрофа',
  'Disaster': 'Катастрофа',
};

function translateGenres(genreStr) {
  if (!genreStr) return [];
  return genreStr.split(',').map(g => {
    const trimmed = g.trim();
    return OMDB_GENRES[trimmed] || trimmed;
  }).filter(Boolean);
}

fetchOMDB = async function() {
  const name = document.getElementById('fName').value.trim();
  const key = getSettings().omdbKey || localStorage.getItem('il_omdb_key') || (typeof OMDB_KEY_DEFAULT !== 'undefined' ? OMDB_KEY_DEFAULT : '');
  if (!name || !key) return;
  try {
    const res = await fetch(`https://www.omdbapi.com/?t=${encodeURIComponent(name)}&apikey=${key}`);
    const d = await res.json();
    if (d.Response==='True') {
      if (!document.getElementById('fYear').value && d.Year) document.getElementById('fYear').value=d.Year;
      if (!document.getElementById('fImdb').value && d.imdbRating&&d.imdbRating!=='N/A')
        document.getElementById('fImdb').value=parseFloat(d.imdbRating)||'';
      fillOmdbExtra(d);
      if (_selectedGenres.length===0 && d.Genre) {
        _selectedGenres = translateGenres(d.Genre);
        renderGenreDropdown();
      }
      if (!document.getElementById('fDur').value && d.Runtime&&d.Runtime!=='N/A') {
        const mins=parseInt(d.Runtime);
        if(mins) document.getElementById('fDur').value=`${Math.floor(mins/60)}:${String(mins%60).padStart(2,'0')}`;
      }
    }
  } catch(err) { console.warn('OMDB:',err); }
};

// ===== EXPORT / IMPORT =====
function exportData() {
  const data = {
    entries: getEntries(),
    genres:  getGenres(),
    settings: getSettings(),
    exportedAt: new Date().toISOString()
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href=url; a.download='infinity-loop-backup.json'; a.click();
  URL.revokeObjectURL(url);
}

function importData() {
  const input = document.createElement('input');
  input.type='file'; input.accept='.json';
  input.onchange = e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const data = JSON.parse(ev.target.result);
        if (!data.entries) { alert('Невірний формат файлу!'); return; }
        if (!confirm(`Імпортувати ${data.entries.length} записів? Поточні дані будуть замінені.`)) return;
        window._db.entries  = data.entries;
        if (data.genres)   window._db.genres   = data.genres;
        if (data.settings) window._db.settings = data.settings;
        window._db.nextId = Math.max(...data.entries.map(e=>e.id||0), window._db.nextId||0) + 1;
        saveDB();
        render();
        updateYearBanner();
        refreshGenreFilters();
        alert(`✓ Імпортовано ${data.entries.length} записів!`);
      } catch(err) { alert('Помилка читання файлу: '+err.message); }
    };
    reader.readAsText(file);
  };
  input.click();
}

function askDeleteCurrent() {
  _deleteId = parseInt(document.getElementById('fId').value);
  closeModal('entryModal');
  document.getElementById('confirmModal').classList.add('open');
}
async function confirmDelete() {
  if(_deleteId){ await deleteEntry(_deleteId); _deleteId=null; }
  closeModal('confirmModal');
  render();
}

// ===== YEAR FILTER =====
function setYearFilter(val) {
  _yearFilter = val;
  window._vibeYearTouched = true;   // користувач сам обрав рік
  window._currentVibeYear = val === 'all' ? 'all' : parseInt(val);
  render();
}
function refreshYearFilter() {
  const sel = document.getElementById('yearFilter');
  if (!sel) return;
  const years = navYears().reverse();
  sel.innerHTML = `<option value="all"${_yearFilter==='all'?' selected':''}>Весь час</option>` +
    years.map(y => `<option value="${y}"${_yearFilter===String(y)?' selected':''}>${y}</option>`).join('');
}

// ===== EXPORT =====
function showExportMenu() {
  document.getElementById('exportModal').classList.add('open');
}

function exportCSV() {
  const entries = getEntries();
  const headers = ['#','Назва','Тип','Рік','Дата початку','Дата завершення','Тривалість','Сезони','Серії','Моя оцінка','Шедевр','IMDb','Статус','Жанри'];
  
  const typeNames = {
    'film':'Фільм','serial':'Серіал','anime-serial':'Аніме Серіал',
    'anime-film':'Аніме Фільм','mult':'Мультфільм','mult-serial':'Мультсеріал','tvshow':'ТВ-шоу'
  };
  const statusNames = {
    'done':'Переглянуто','now':'Дивлюся','plan':'В планах','drop':'Кинув'
  };

  const rows = entries.map((e, i) => [
    i + 1,
    e.name,
    typeNames[e.type] || e.type,
    e.year || '',
    e.dateStart || '',
    e.dateEnd || '',
    e.dur || '',
    e.seasons || '',
    e.episodes || '',
    e.rating || '',
    e.fire ? '🔥' : '',
    e.imdb || '',
    statusNames[e.status] || e.status,
    (e.genres || []).join(', '),
  ]);

  const csvContent = [headers, ...rows]
    .map(row => row.map(cell => `"${String(cell).replace(/"/g,'""')}"`).join(','))
    .join('\n');

  // Add BOM for Excel UTF-8
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `infinity-loop-${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  closeModal('exportModal');
}

function exportJSON() {
  const data = {
    exportedAt: new Date().toISOString(),
    entries: getEntries(),
    genres: getGenres(),
    settings: getSettings(),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `infinity-loop-backup-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  closeModal('exportModal');
}

// ===== CALENDAR VIEW =====
let _calYear = new Date().getFullYear();
let _calMonth = new Date().getMonth();

function renderCalendar() {
  const container = document.getElementById('calendarView');
  if (!container) return;
  const entries = getEntries();
  const y = _calYear, m = _calMonth;
  const monthNames = ['Січень','Лютий','Березень','Квітень','Травень','Червень',
                      'Липень','Серпень','Вересень','Жовтень','Листопад','Грудень'];
  const dayNames = ['Пн','Вт','Ср','Чт','Пт','Сб','Нд'];

  const typeEmoji = {'film':'🎬','serial':'📺','anime-serial':'⛩️','anime-film':'🎌','mult':'🎨','mult-serial':'🎪','tvshow':'📡'};
  const typeColor = {'film':'#00bcd4','serial':'#66bb6a','anime-serial':'#f06292','anime-film':'#ce93d8','mult':'#ffb74d','mult-serial':'#ffd54f','tvshow':'#4dd0e1'};

  const firstDay = new Date(y, m, 1);
  const lastDay  = new Date(y, m+1, 0);
  const totalDays = lastDay.getDate();

  // Build day map
  const dayMap = {};
  const addDay = (d, entry, role) => {
    if (d < 1 || d > totalDays) return;
    if (!dayMap[d]) dayMap[d] = [];
    dayMap[d].push({entry, role});
  };

  entries.forEach(e => {
    if (!e.dateEnd && !e.dateStart) return;
    const dEnd   = e.dateEnd   ? new Date(e.dateEnd)   : null;
    const dStart = e.dateStart ? new Date(e.dateStart) : null;
    const isRange = ['serial','anime-serial','mult-serial','tvshow'].includes(e.type);

    if (isRange && dStart && dEnd && dStart.getTime() !== dEnd.getTime()) {
      const rStart = new Date(Math.max(dStart.getTime(), new Date(y,m,1).getTime()));
      const rEnd   = new Date(Math.min(dEnd.getTime(),   new Date(y,m,totalDays).getTime()));
      if (rStart > new Date(y,m,totalDays) || rEnd < new Date(y,m,1)) return;
      const sd = rStart.getDate(), ed = rEnd.getDate();
      const isActStart = dStart >= new Date(y,m,1);
      const isActEnd   = dEnd   <= new Date(y,m,totalDays);
      for (let d = sd; d <= ed; d++) {
        let role = d===sd ? (isActStart ? (d===ed?'single':'start') : 'cont-start')
                          : d===ed ? (isActEnd ? 'end' : 'cont-end') : 'mid';
        addDay(d, e, role);
      }
    } else {
      const ds = e.dateEnd || e.dateStart;
      const d = new Date(ds);
      if (d.getFullYear()!==y || d.getMonth()!==m) return;
      addDay(d.getDate(), e, 'single');
    }
  });

  const startDow = (firstDay.getDay() + 6) % 7;
  const today = new Date();
  let cells = '';

  for (let i = 0; i < startDow; i++) cells += `<div class="cal-cell cal-empty"></div>`;

  for (let d = 1; d <= totalDays; d++) {
    const isToday = d===today.getDate() && m===today.getMonth() && y===today.getFullYear();
    const items = dayMap[d] || [];
    const bars  = items.filter(x => x.role !== 'single');
    const dots  = items.filter(x => x.role === 'single');

    const barHtml = bars.map(x => {
      const e = x.entry;
      const color = typeColor[e.type]||'var(--accent)';
      const isStart = x.role==='start';
      const isEnd   = x.role==='end';
      const rL = (isStart||x.role==='single') ? '3px' : '0';
      const rR = (isEnd  ||x.role==='single') ? '3px' : '0';
      const borderL = (!isStart && x.role!=='cont-start') ? 'border-left:none;' : '';
      const label = isStart ? `<span class="cal-bar-label">${typeEmoji[e.type]} ${e.name.slice(0,16)}${e.name.length>16?'…':''}</span>` : '';
      return `<div class="cal-bar" style="background:${color}33;border:1px solid ${color}88;border-radius:${rL} ${rR} ${rR} ${rL};${borderL}" onclick="event.stopPropagation();openEditModal(${e.id})" title="${esc(e.name)}">${label}</div>`;
    }).join('');

    const dotHtml = dots.slice(0,4).map(x =>
      `<span class="cal-dot" onclick="event.stopPropagation();openEditModal(${x.entry.id})" title="${x.entry.name}">${typeEmoji[x.entry.type]||'🎬'}</span>`
    ).join('');
    const more = items.length > 7 ? `<span class="cal-more">+${items.length-7}</span>` : '';

    cells += `<div class="cal-cell${isToday?' cal-today':''}${items.length?' cal-has-entries':''}">
      <div class="cal-day-num">${d}</div>
      ${barHtml}
      <div class="cal-dots">${dotHtml}${more}</div>
    </div>`;
  }

  container.innerHTML = `<div class="cal-wrap">
    <div class="cal-header">
      <button class="cal-nav" onclick="_calMonth--;if(_calMonth<0){_calMonth=11;_calYear--;}renderCalendar()">‹</button>
      <div class="cal-title">${monthNames[m]} ${y}</div>
      <button class="cal-nav" onclick="_calMonth++;if(_calMonth>11){_calMonth=0;_calYear++;}renderCalendar()">›</button>
    </div>
    <div class="cal-grid">
      ${dayNames.map(dn=>`<div class="cal-dow">${dn}</div>`).join('')}
      ${cells}
    </div>
  </div>`;
}

// ===== NOW WATCHING BANNER =====
function renderNowWatching() {
  const banner = document.getElementById('nowWatchingBanner');
  if (!banner) return;
  const nowItems = getEntries().filter(e => e.status === 'now');
  if (!nowItems.length) { banner.style.display = 'none'; return; }

  const typeEmoji = {'film':'🎬','serial':'📺','anime-serial':'⛩️','anime-film':'🎌','mult':'🎨','mult-serial':'🎪','tvshow':'📡'};
  
  const items = nowItems.map(e => {
    const emoji = typeEmoji[e.type] || '🎬';
    const progress = e.episodes ? 
      `<span style="font-size:11px;color:var(--muted2);margin-left:6px">серій: ${e.episodes}</span>` : '';
    return `<div class="now-item" onclick="openEditModal(${e.id})">
      <span class="now-emoji">${emoji}</span>
      <span class="now-name">${esc(e.name)}</span>
      ${progress}
    </div>`;
  }).join('');

  banner.style.display = '';
  banner.innerHTML = `<div class="now-banner">
    <div class="now-label">👁️ Дивлюся зараз</div>
    <div class="now-items">${items}</div>
  </div>`;
}

// ===== SIDEBAR TOGGLE =====
let _sidebarCollapsed = false;

function toggleSidebar() {
  _sidebarCollapsed = !_sidebarCollapsed;
  const sidebar = document.getElementById('sidebar');
  const mainArea = document.querySelector('.main-area');
  const btn = document.querySelector('.sidebar-toggle');
  if (_sidebarCollapsed) {
    sidebar.classList.add('collapsed');
    if (mainArea) mainArea.classList.add('sidebar-collapsed');
    if (btn) btn.textContent = '›';
  } else {
    sidebar.classList.remove('collapsed');
    if (mainArea) mainArea.classList.remove('sidebar-collapsed');
    if (btn) btn.textContent = '‹';
  }
  localStorage.setItem('il_sidebar', _sidebarCollapsed ? '1' : '0');
}

// Restore sidebar state
document.addEventListener('DOMContentLoaded', () => {
  if (localStorage.getItem('il_sidebar') === '1') {
    setTimeout(() => {
      const sidebar = document.getElementById('sidebar');
      if (sidebar) toggleSidebar();
    }, 100);
  }
});


// ===== ГОДИНИ ПО МІСЯЦЯХ (для серіалів, що йшли кілька місяців) =====
const MONTH_NAMES_UA = ['Січень','Лютий','Березень','Квітень','Травень','Червень','Липень','Серпень','Вересень','Жовтень','Листопад','Грудень'];

function mhFmt(min) { return `${Math.floor(min/60)}:${String(min%60).padStart(2,'0')}`; }
function mhParse(v) {
  v = (v||'').trim();
  const m = v.match(/^(\d+):(\d{1,2})$/);
  if (m) return parseInt(m[1])*60 + parseInt(m[2]);
  const n = parseFloat(v.replace(',','.'));
  return isNaN(n) ? 0 : Math.round(n*60);
}
function mhMinPerEp() {
  const t = parseDurationMinutes(document.getElementById('fDur').value);
  const n = parseInt(document.getElementById('fEpisodes').value) || 0;
  return (t && n) ? t/n : 0;
}
function mhMonths() {
  const s = document.getElementById('fDateStart').value, e = document.getElementById('fDateEnd').value;
  if (!s || !e) return [];
  const a = new Date(s), b = new Date(e);
  if (isNaN(a) || isNaN(b) || b < a) return [];
  const out = []; let y = a.getFullYear(), m = a.getMonth();
  while (y < b.getFullYear() || (y === b.getFullYear() && m <= b.getMonth())) {
    out.push([y, m]); m++; if (m > 11) { m = 0; y++; }
  }
  return out;
}
function mhCollect() {
  const res = {};
  document.querySelectorAll('#monthHoursList .mh-time').forEach(i => {
    const mins = mhParse(i.value);
    if (mins > 0) res[i.dataset.key] = mins;
  });
  return res;
}
function collectMonthHours() {
  const wrap = document.getElementById('monthHoursWrap');
  if (!wrap || wrap.style.display === 'none') return null;
  const res = mhCollect();
  return Object.keys(res).length ? res : null;
}
function refreshMonthRows(saved) {
  const wrap = document.getElementById('monthHoursWrap'), list = document.getElementById('monthHoursList');
  if (!wrap || !list) return;
  const isSerial = ['serial','anime-serial','mult-serial','tvshow'].includes(document.getElementById('fType').value);
  const months = mhMonths();
  const okStatus = ['done','now','drop'].includes(document.getElementById('fStatus').value);
  if (!isSerial || !okStatus || months.length < 2) { wrap.style.display = 'none'; list.innerHTML = ''; return; }
  const cur = saved || mhCollect();
  const mpe = mhMinPerEp();
  list.innerHTML = months.map(([y,m]) => {
    const key = `${y}-${m}`, mins = cur[key] || 0;
    const eps = (mpe && mins) ? Math.round(mins/mpe) : '';
    return `<div style="display:grid;grid-template-columns:1fr 80px 90px;gap:8px;align-items:center">
      <span style="font-size:13px">${MONTH_NAMES_UA[m]} ${y}</span>
      <input class="fi mh-eps" type="number" min="0" placeholder="серій" value="${eps}" oninput="onMonthEps(this)">
      <input class="fi mh-time" data-key="${key}" type="text" placeholder="г:хв" value="${mins ? mhFmt(mins) : ''}" oninput="updateMonthSum()">
    </div>`;
  }).join('') + '<div id="monthSum" style="font-size:12px;color:var(--muted2);margin-top:4px"></div>';
  wrap.style.display = '';
  updateMonthSum();
}
function onMonthEps(inp) {
  const mpe = mhMinPerEp();
  const t = inp.parentElement.querySelector('.mh-time');
  if (mpe && t) t.value = inp.value ? mhFmt(Math.round((parseInt(inp.value)||0) * mpe)) : '';
  updateMonthSum();
}
function updateMonthSum() {
  const el = document.getElementById('monthSum'); if (!el) return;
  let eps = 0, mins = 0;
  document.querySelectorAll('#monthHoursList .mh-eps').forEach(i => eps += parseInt(i.value)||0);
  document.querySelectorAll('#monthHoursList .mh-time').forEach(i => mins += mhParse(i.value));
  const totE = parseInt(document.getElementById('fEpisodes').value) || 0;
  const totT = parseDurationMinutes(document.getElementById('fDur').value);
  el.textContent = `Разом: ${eps}${totE ? ' із ' + totE : ''} серій · ${mhFmt(mins)}${totT ? ' із ' + mhFmt(totT) : ''}`;
}
document.addEventListener('DOMContentLoaded', () => {
  ['fDateStart','fDateEnd','fType','fStatus','fDur','fEpisodes'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.addEventListener('change', () => refreshMonthRows()); el.addEventListener('input', () => refreshMonthRows()); }
  });
});


// ===== ПОСТЕРИ (OMDb) =====
function fPosterPreview(url) {
  const img = document.getElementById('fPosterPrev');
  if (!img) return;
  img.src = url || '';
  img.style.display = url ? '' : 'none';
  const ph = document.getElementById('fPosterPh'); if (ph) ph.style.display = url ? 'none' : '';
}
function fillOmdbExtra(d, force) {
  const idEl = document.getElementById('fImdbId'), pEl = document.getElementById('fPoster');
  if (d.imdbID && (force || !idEl.value)) idEl.value = d.imdbID;
  if (d.Poster && d.Poster !== 'N/A' && (force || !pEl.value)) { pEl.value = d.Poster; fPosterPreview(d.Poster); }
}
async function fetchPosterById() {
  const el = document.getElementById('fImdbId');
  const m = (el.value || '').match(/tt\d{6,}/);   // можна вставити повне посилання з imdb.com
  if (!m) { if (el.value.trim()) alert('Встав посилання на сторінку фільму з imdb.com або ID виду tt1375666'); return; }
  const id = m[0]; el.value = id;
  const key = getSettings().omdbKey || localStorage.getItem('il_omdb_key') || '';
  if (!key) { alert('Спершу додай OMDB API ключ у Налаштуваннях'); return; }
  try {
    const d = await (await fetch(`https://www.omdbapi.com/?i=${id}&apikey=${key}`)).json();
    if (d.Response === 'False') { alert('За цим IMDb ID нічого не знайдено'); return; }
    fillOmdbExtra(d, true);
    const $ = x => document.getElementById(x);
    if (!$('fName').value && d.Title) $('fName').value = d.Title;
    if (!$('fYear').value && d.Year) $('fYear').value = d.Year;
    if (!$('fImdb').value && d.imdbRating && d.imdbRating !== 'N/A') $('fImdb').value = parseFloat(d.imdbRating) || '';
    if (_selectedGenres.length === 0 && d.Genre) { _selectedGenres = translateGenres(d.Genre); renderGenreDropdown(); }
    if (d.Type === 'movie' && !$('fDur').value && d.Runtime && d.Runtime !== 'N/A') {
      const mins = parseInt(d.Runtime);
      if (mins) $('fDur').value = `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`;
    }
    if (d.Type === 'series' && !$('fSeasons').value && parseInt(d.totalSeasons)) $('fSeasons').value = parseInt(d.totalSeasons);
  } catch (e) { alert('Не вдалося звʼязатися з OMDb'); }
}
