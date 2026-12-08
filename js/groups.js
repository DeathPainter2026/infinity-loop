// =============================================
// INFINITY LOOP — GROUPS.JS
// Групи: різні записи (сезони, фільми, OVA) = одне аніме/серіал у підрахунках.
// Назва групи зберігається в полі entries.series.
// =============================================
'use strict';

var GRP_SQL = 'alter table entries add column if not exists series text;';

function grpColumnReady() {
  return !USE_SUPABASE || !SB || window._seriesColumn === true;
}

function grpNames() {
  const m = {};
  getEntries().forEach(e => { if (e.series) (m[e.series] = m[e.series] || []).push(e); });
  return m;
}

function fillSeriesDatalist() {
  const dl = document.getElementById('seriesList');
  if (!dl) return;
  dl.innerHTML = Object.keys(grpNames()).sort((a, b) => a.localeCompare(b, 'uk')).map(n => '<option value="' + esc(n) + '">').join('');
}

// Перші два слова назви без розділових знаків: основа для пошуку схожих записів
function grpKey(name) {
  return String(name || '').toLowerCase().replace(/[:.,;()«»"'!?–—\-]+/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).join(' ');
}

function grpSuggestions() {
  const buckets = {};
  getEntries().forEach(e => {
    if (e.series) return;
    const k = grpKey(e.name);
    if (k.length < 4) return;
    (buckets[k] = buckets[k] || []).push(e);
  });
  return Object.values(buckets)
    .filter(list => list.length >= 2 && countTitles(list) >= 2)
    .sort((a, b) => b.length - a.length)
    .slice(0, 30);
}

async function grpApply(name, ids, statusEl) {
  if (!grpColumnReady()) {
    alert('Спершу додай колонку в базі. Supabase → SQL Editor → встав і натисни Run:\n\n' + GRP_SQL + '\n\nПотім онови сайт.');
    return false;
  }
  let done = 0;
  for (const id of ids) {
    const e = getEntries().find(x => x.id === id);
    if (!e) continue;
    await syncUpdateEntry(id, Object.assign({}, e, { series: name }));
    done++;
    if (statusEl) statusEl.textContent = 'Збережено ' + done + '/' + ids.length + '…';
  }
  if (typeof rerenderAfterRefresh === 'function') rerenderAfterRefresh();
  renderGroupsPanel();
  return true;
}

function _grpEntryRow(e, checked) {
  const lab = document.createElement('label');
  lab.style.cssText = 'display:flex;gap:8px;align-items:center;padding:3px 0;font-size:13px;cursor:pointer';
  const cb = document.createElement('input');
  cb.type = 'checkbox'; cb.checked = !!checked; cb.value = e.id;
  const sp = document.createElement('span');
  sp.textContent = e.name + (e.year ? ' (' + e.year + ')' : '');
  lab.appendChild(cb); lab.appendChild(sp);
  return lab;
}
function _grpHdr(text) {
  const d = document.createElement('div');
  d.style.cssText = 'font-size:11px;color:var(--muted);margin:16px 0 8px;text-transform:uppercase;letter-spacing:.5px';
  d.textContent = text;
  return d;
}
function _grpBtn(text, fn) {
  const b = document.createElement('button');
  b.className = 'mbtn mbtn-save'; b.textContent = text; b.style.marginTop = '6px';
  b.onclick = fn;
  return b;
}

function renderGroupsPanel() {
  const root = document.getElementById('grpRoot');
  if (!root) return;
  root.innerHTML = '';

  if (!grpColumnReady()) {
    const w = document.createElement('div');
    w.style.cssText = 'background:rgba(180,83,9,.2);border:1px solid #b45309;border-radius:8px;padding:10px;font-size:12px;margin-bottom:10px;line-height:1.5';
    w.innerHTML = 'Щоб групи зберігалися, у базі потрібна одна нова колонка. Supabase → <b>SQL Editor</b> → встав і натисни <b>Run</b>:<br><code style="user-select:all"></code><br>Потім онови сайт (Ctrl+F5).';
    w.querySelector('code').textContent = GRP_SQL;
    root.appendChild(w);
  }

  const intro = document.createElement('div');
  intro.style.cssText = 'font-size:12px;color:var(--muted2);margin-bottom:4px;line-height:1.5';
  intro.textContent = 'Об\'єднай записи з різними назвами (сезони, фільми, OVA) в одну групу: у лічильниках це буде одне аніме/серіал, а години й сезони сумуються.';
  root.appendChild(intro);

  // ── Пропозиції ──
  root.appendChild(_grpHdr('Схожі назви: можливо, це одне аніме'));
  const sugg = grpSuggestions();
  if (!sugg.length) {
    const n = document.createElement('div');
    n.style.cssText = 'font-size:12px;color:var(--muted2)';
    n.textContent = 'Схожих назв не знайдено.';
    root.appendChild(n);
  }
  sugg.forEach(list => {
    const box = document.createElement('div');
    box.style.cssText = 'border:1px solid var(--border);border-radius:8px;padding:10px;margin-bottom:8px';
    const inp = document.createElement('input');
    inp.className = 'fi'; inp.value = list.slice().sort((a, b) => a.name.length - b.name.length)[0].name; inp.placeholder = 'Назва групи';
    box.appendChild(inp);
    const rows = document.createElement('div'); rows.style.marginTop = '6px';
    list.forEach(e => rows.appendChild(_grpEntryRow(e, true)));
    box.appendChild(rows);
    const st = document.createElement('span'); st.style.cssText = 'font-size:12px;color:var(--muted2);margin-left:10px';
    const btn = _grpBtn('Об\'єднати', async () => {
      const name = inp.value.trim();
      const ids = Array.from(rows.querySelectorAll('input:checked')).map(c => parseInt(c.value, 10));
      if (!name || ids.length < 1) return;
      btn.disabled = true;
      const ok = await grpApply(name, ids, st);
      if (!ok) btn.disabled = false;
    });
    box.appendChild(btn); box.appendChild(st);
    root.appendChild(box);
  });

  // ── Вручну ──
  root.appendChild(_grpHdr('Вручну'));
  const q = document.createElement('input');
  q.className = 'fi'; q.placeholder = 'Пошук запису за назвою…';
  const res = document.createElement('div'); res.style.cssText = 'max-height:220px;overflow:auto;margin:6px 0';
  const gname = document.createElement('input');
  gname.className = 'fi'; gname.placeholder = 'Назва групи'; gname.setAttribute('list', 'seriesList');
  const mst = document.createElement('span'); mst.style.cssText = 'font-size:12px;color:var(--muted2);margin-left:10px';
  const picked = new Set();
  const draw = () => {
    const s = q.value.trim().toLowerCase();
    res.innerHTML = '';
    if (!s) return;
    getEntries().filter(e => e.name.toLowerCase().includes(s)).slice(0, 40).forEach(e => {
      const row = _grpEntryRow(e, picked.has(e.id));
      row.querySelector('input').onchange = ev => { if (ev.target.checked) picked.add(e.id); else picked.delete(e.id); };
      res.appendChild(row);
    });
  };
  q.oninput = draw;
  root.appendChild(q); root.appendChild(res); root.appendChild(gname);
  const mbtn = _grpBtn('Додати у групу', async () => {
    const name = gname.value.trim();
    if (!name || !picked.size) { alert('Познач записи й введи назву групи.'); return; }
    mbtn.disabled = true;
    const ok = await grpApply(name, Array.from(picked), mst);
    if (!ok) mbtn.disabled = false;
  });
  root.appendChild(mbtn); root.appendChild(mst);

  // ── Існуючі групи ──
  const groups = grpNames();
  const names = Object.keys(groups).sort((a, b) => a.localeCompare(b, 'uk'));
  root.appendChild(_grpHdr('Твої групи (' + names.length + ')'));
  if (!names.length) {
    const n = document.createElement('div'); n.style.cssText = 'font-size:12px;color:var(--muted2)'; n.textContent = 'Груп ще немає.';
    root.appendChild(n);
  }
  names.forEach(name => {
    const list = groups[name];
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px';
    const t = document.createElement('div'); t.style.flex = '1'; t.style.minWidth = '0';
    t.innerHTML = '<b></b> <span style="color:var(--muted2)"></span>';
    t.querySelector('b').textContent = name;
    t.querySelector('span').textContent = '(' + list.length + ' записів)';
    t.title = list.map(e => e.name).join('\n');
    const ren = document.createElement('button'); ren.className = 'mbtn'; ren.textContent = '✎'; ren.title = 'Перейменувати';
    ren.onclick = async () => {
      const nn = (prompt('Нова назва групи:', name) || '').trim();
      if (nn && nn !== name) await grpApply(nn, list.map(e => e.id));
    };
    const del = document.createElement('button'); del.className = 'mbtn'; del.textContent = 'Розʼєднати';
    del.onclick = async () => {
      if (confirm('Розʼєднати групу «' + name + '»? Записи залишаться, просто рахуватимуться окремо.')) await grpApply('', list.map(e => e.id));
    };
    row.appendChild(t); row.appendChild(ren); row.appendChild(del);
    root.appendChild(row);
  });
}
