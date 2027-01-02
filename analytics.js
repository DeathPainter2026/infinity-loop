// analytics.js v202604060458
// ===== CROSS-MONTH SERIAL SPLIT =====
// For serials that span multiple months, distribute hours proportionally by days
function getMonthlyHours(entries) {
  const monthMins = {}; // { "2026-01": minutes, ... }
  
  entries.forEach(e => {
    if (!e.dateEnd && !e.dateStart) return;
    const totalMin = parseDurationMinutes(e.dur || '');
    if (!totalMin) return;
    
    const dEnd   = new Date(e.dateEnd   || e.dateStart);
    const dStart = new Date(e.dateStart || e.dateEnd);
    if (isNaN(dEnd) || isNaN(dStart)) return;
    
    // Use manual month hours if provided
    if (e.monthHours && Object.keys(e.monthHours).length > 0) {
      Object.entries(e.monthHours).forEach(([key, mins]) => {
        // key format: "2026-3" (year-monthIndex 0-11)
        const parts = key.split('-').map(Number);
        const y = parts[0], mIdx = parts[1];
        const monthKey = `${y}-${String(mIdx + 1).padStart(2,'0')}`;
        monthMins[monthKey] = (monthMins[monthKey] || 0) + mins;
      });
      return;
    }
    
    const isSerial = ['serial','anime-serial','mult-serial','tvshow'].includes(e.type);
    const startKey = `${dStart.getFullYear()}-${String(dStart.getMonth()+1).padStart(2,'0')}`;
    const endKey   = `${dEnd.getFullYear()}-${String(dEnd.getMonth()+1).padStart(2,'0')}`;
    
    if (!isSerial || startKey === endKey) {
      // Same month or not a serial - count in end month
      const key = endKey;
      monthMins[key] = (monthMins[key] || 0) + totalMin;
      return;
    }
    
    // Cross-month serial: split proportionally by days
    const totalDays = Math.round((dEnd - dStart) / 86400000) + 1;
    let current = new Date(dStart);
    const dayCount = {};
    
    for (let i = 0; i < totalDays; i++) {
      const k = `${current.getFullYear()}-${String(current.getMonth()+1).padStart(2,'0')}`;
      dayCount[k] = (dayCount[k] || 0) + 1;
      current.setDate(current.getDate() + 1);
    }
    
    Object.entries(dayCount).forEach(([k, days]) => {
      const mins = Math.round(days / totalDays * totalMin);
      monthMins[k] = (monthMins[k] || 0) + mins;
    });
  });
  
  return monthMins;
}

// ===== INFINITY LOOP — ANALYTICS.JS =====


// ===== QUICK FACTS (top - stat cards only) =====
function cardQuickFacts(entries) {
  const done = entries.filter(e=>e.status==='done');
  const ratings = entries.filter(e=>e.rating).map(e=>e.rating);
  const avg = ratings.length ? (ratings.reduce((a,b)=>a+b,0)/ratings.length).toFixed(1) : '—';
  const fire = entries.filter(e=>e.fire).length;
  const mc=Array(12).fill(0);
  entries.forEach(e=>{if(e.dateEnd){const m=new Date(e.dateEnd).getMonth();if(m>=0&&m<12)mc[m]++;}});
  const mNames=['Січень','Лютий','Березень','Квітень','Травень','Червень','Липень','Серпень','Вересень','Жовтень','Листопад','Грудень'];
  const bestM = mNames[mc.indexOf(Math.max(...mc))]||'—';
  let marathon='—', marScore=0;
  entries.filter(e=>e.episodes&&e.dateStart&&e.dateEnd).forEach(e=>{
    const days=Math.max(1,Math.round((new Date(e.dateEnd)-new Date(e.dateStart))/86400000)+1);
    if(e.episodes/days>marScore){marScore=e.episodes/days;marathon=`${esc(e.name)} — ${e.episodes}ep за ${days}д`;}
  });
  const diffs=done.filter(e=>e.rating&&e.imdb).map(e=>e.rating-e.imdb);
  const avgDiff=diffs.length?(+(diffs.reduce((a,b)=>a+b,0)/diffs.length).toFixed(1)):'—';
  const avgDiffStr=avgDiff!=='—'?(avgDiff>=0?`+${avgDiff}`:String(avgDiff)):'—';
  const cards=[
    {icon:'✅',val:countTitles(done),lbl:'переглянуто',color:'var(--c-done)'},
    {icon:'🔥',val:fire,lbl:'шедеврів 10🔥',color:'#ff6b35'},
    {icon:'⭐',val:avg,lbl:'середня оцінка',color:'var(--c-now)'},
    {icon:'⏱️',val:Math.round(done.reduce((s,e)=>s+entryTotalMins(e),0)/60)+'г',lbl:'годин перегляду',color:'var(--c-now)'},
    {icon:'📅',val:bestM,lbl:'топ місяць',color:'var(--accent)'},
    {icon:'🏆',val:marathon,lbl:'рекордний марафон',color:'var(--c-plan)'},
    {icon:'📊',val:avgDiffStr,lbl:'моя оцінка vs IMDb',color:'var(--c-done)'},
    {icon:'🎬',val:countTitles(entries.filter(e=>e.type==='film')),lbl:'Фільмів',color:'#00bcd4'},
    {icon:'📺',val:countTitles(entries.filter(e=>e.type==='serial')),lbl:'Серіалів',color:'#66bb6a'},
    {icon:'🎌',val:countTitles(entries.filter(e=>e.type==='anime-film')),lbl:'Аніме фільмів',color:'#ce93d8'},
    {icon:'⛩️',val:countTitles(entries.filter(e=>e.type==='anime-serial')),lbl:'Аніме серіалів',color:'#f06292'},
    {icon:'🎨',val:countTitles(entries.filter(e=>e.type==='mult')),lbl:'Мультфільмів',color:'#ffb74d'},
    {icon:'🎪',val:countTitles(entries.filter(e=>e.type==='mult-serial')),lbl:'Мультсеріалів',color:'#ffa726'},
    {icon:'📡',val:countTitles(entries.filter(e=>e.type==='tvshow')),lbl:'ТВ-шоу',color:'#4dd0e1'},
  ];
  return `<div class="an-card">
    <div class="fun-grid" style="grid-template-columns:repeat(7,1fr);gap:8px">
      ${cards.map(c=>`<div class="fun-item">
        <div class="fun-icon">${c.icon}</div>
        <div class="fun-val" style="color:${c.color}">${c.val}</div>
        <div class="fun-lbl">${c.lbl}</div>
      </div>`).join('')}
    </div>
  </div>`;
}

// ===== TYPES SUMMARY (before monthly) =====
function cardTypesSummary(entries) {
  const tc=typeConfig();
  const tableRows=tc.map(t=>{
    const items=entries.filter(e=>e.type===t.key);
    if(!items.length) return null;
    let mins=0; items.forEach(e=>{mins+=entryTotalMins(e);});
    const h=Math.floor(mins/60),m=mins%60;
    const durStr=mins?`${h}:${String(m).padStart(2,'0')}`:'—';
    let extra='';
    if(t.serial){
      const seas=items.reduce((s,e)=>s+(e.seasons||0),0);
      const eps=items.reduce((s,e)=>s+(e.episodes||0),0);
      if(seas||eps) extra=`${seas?'<br><span style="font-size:10px;color:var(--muted2)">'+seas+'сез. '+(eps?eps+'еп':'')+'</span>':''}`;
    }
    return `<tr style="border-bottom:1px solid var(--border)">
      <td style="padding:8px 10px;white-space:nowrap">
        <div style="display:flex;align-items:center;gap:8px">
          <div style="width:8px;height:8px;border-radius:50%;background:${t.color};flex-shrink:0;box-shadow:0 0 4px ${t.color}"></div>
          <span style="font-size:12px">${t.label}</span>
        </div>
      </td>
      <td style="padding:8px 16px;text-align:center;font-family:'JetBrains Mono',monospace;font-size:13px;font-weight:700;color:${t.color}">${countTitles(items)}</td>
      <td style="padding:8px 10px;text-align:right;font-family:'JetBrains Mono',monospace;font-size:12px;color:var(--muted2);white-space:nowrap">${durStr}${extra}</td>
    </tr>`;
  }).filter(Boolean).join('');
  return `<div class="an-card">
    <div class="an-ttl"><span>📊</span> Загальна статистика</div>
    <table style="width:100%;border-collapse:collapse">
      <thead>
        <tr style="border-bottom:2px solid var(--border2)">
          <th style="padding:5px 10px;text-align:left;font-size:10px;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:0.5px">Тип</th>
          <th style="padding:5px 16px;text-align:center;font-size:10px;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:0.5px">К-сть</th>
          <th style="padding:5px 10px;text-align:right;font-size:10px;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:0.5px">Час</th>
        </tr>
      </thead>
      <tbody>${tableRows}</tbody>
    </table>
  </div>`;
}


// entryTotalMins() визначена в data.js


// ===== TOP RATED FILMS =====
function cardTopRated(entries) {
  const done = entries.filter(e => e.status === 'done' && e.rating);
  const top = [...done].sort((a,b) => b.rating - a.rating).slice(0, 10);
  if (!top.length) return '';

  const typeEmoji = {'film':'🎬','serial':'📺','anime-serial':'⛩️','anime-film':'🎌','mult':'🎨','mult-serial':'🎪','tvshow':'📡'};

  const rows = top.map((e, i) => `
    <div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--border)">
      <div style="width:20px;font-family:'JetBrains Mono',monospace;font-size:12px;color:var(--muted2)">${i+1}</div>
      <div style="font-size:14px">${typeEmoji[e.type]||'🎬'}</div>
      <div style="flex:1;font-size:13px;color:var(--text)">${esc(e.name)}</div>
      <div style="font-family:'JetBrains Mono',monospace;font-size:13px;font-weight:700;color:${e.fire?'#ff6b35':'var(--accent)'}">${e.rating}${e.fire?' 🔥':''}</div>
    </div>`).join('');

  return `<div class="an-card">
    <div class="an-ttl"><span>🏆</span> Топ за оцінкою</div>
    ${rows}
  </div>`;
}

// ===== RATING vs IMDb DIVERGENCE =====
function cardRatingDivergence(entries) {
  const done = entries.filter(e => e.status === 'done' && e.rating && e.imdb);
  if (!done.length) return '';

  const withDiff = done.map(e => ({ ...e, diff: e.rating - e.imdb }));
  const loved = [...withDiff].filter(e => e.diff > 0).sort((a,b) => b.diff - a.diff).slice(0, 20);
  const overrated = [...withDiff].filter(e => e.diff < 0).sort((a,b) => a.diff - b.diff).slice(0, 20);

  const typeEmoji = {'film':'🎬','serial':'📺','anime-serial':'⛩️','anime-film':'🎌','mult':'🎨','mult-serial':'🎪','tvshow':'📡'};

  const renderList = (list, color) => list.map(e => `
    <div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border)">
      <div style="font-size:13px">${typeEmoji[e.type]||'🎬'}</div>
      <div style="flex:1;font-size:12px;color:var(--text)">${esc(e.name)}</div>
      <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--muted2)">${e.rating} vs ${e.imdb}</div>
      <div style="font-family:'JetBrains Mono',monospace;font-size:12px;font-weight:700;color:${color}">${e.diff>0?'+':''}${e.diff.toFixed(1)}</div>
    </div>`).join('') || '<div style="color:var(--muted);font-size:12px;padding:8px 0">Немає даних</div>';

  return `<div class="an-card span2">
    <div class="an-ttl"><span>📊</span> Розбіжність з IMDb</div>
    <div class="an-two" style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:8px">
      <div>
        <div style="font-size:11px;color:#66bb6a;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px">❤️ Я ціную більше ніж IMDb</div>
        ${renderList(loved, '#66bb6a')}
      </div>
      <div>
        <div style="font-size:11px;color:#ef5350;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px">👎 IMDb хвалить, я не вражений</div>
        ${renderList(overrated, '#ef5350')}
      </div>
    </div>
  </div>`;
}

function renderAnalytics() {
  const _inYear = e => { if (_anYear==='all') return true; const d=new Date(e.dateEnd||e.dateStart); return !isNaN(d) && d.getFullYear()===_anYear; };
  const allEntries = getEntries().filter(_inYear);
  const entries = allEntries.filter(e=>e.status==='done');
  const done = entries;
  if (!entries.length) {
    document.getElementById('anContent').innerHTML = anYearBar() + '<div class="an-card" style="text-align:center;padding:40px;color:var(--muted2)">У цьому році ще немає переглянутого 🎬</div>';
    return;
  }
  document.getElementById('anContent').innerHTML = `
    ${anYearBar()}
    ${cardQuickFacts(allEntries)}
    ${cardPicks(allEntries)}
    ${cardFeelings(entries)}
    <div class="an-grid" style="margin-top:16px">
      ${cardDonutCount(entries)}
      ${cardDonutHours(entries)}
      ${cardTopGenres(entries)}
      ${cardComparison(done)}
    </div>
    <div style="margin-top:16px">${cardHoursLineChart(getEntries().filter(e=>e.status==='done'))}</div>
    <div style="margin-top:16px">${cardTypesSummary(entries)}</div>
    <div style="margin-top:16px">${cardRatingDivergence(entries)}</div>
    <div style="margin-top:16px">${cardMonthlyByType(getEntries().filter(e=>e.status==='done'))}</div>
    ${cardByReleaseYear(entries)}`;
}

function anCard(cls,icon,title,content) {
  return `<div class="an-card${cls?" "+cls:""}"><div class="an-ttl"><span>${icon}</span> ${title}</div>${content}</div>`;
}

function typeConfig() {
  return [
    {key:'film',         label:'🎬 Фільм',        color:'#00bcd4', serial:false},
    {key:'serial',       label:'📺 Серіал',       color:'#66bb6a', serial:true},
    {key:'anime-serial', label:'⛩️ Аніме Серіал', color:'#f06292', serial:true},
    {key:'anime-film',   label:'🎌 Аніме Фільм',  color:'#ce93d8', serial:false},
    {key:'mult',         label:'🎨 Мультфільм',   color:'#ffb74d', serial:false},
    {key:'mult-serial',  label:'🎪 Мультсеріал',  color:'#ffd54f', serial:true},
    {key:'tvshow',       label:'📡 ТВ-шоу',       color:'#4dd0e1', serial:true},
  ];
}

// ===== FUN FACTS (TOP) — card grid style =====
function cardFunFacts(entries) {
  const done = entries.filter(e=>e.status==='done');
  const ratings = entries.filter(e=>e.rating).map(e=>e.rating);
  const avg = ratings.length ? (ratings.reduce((a,b)=>a+b,0)/ratings.length).toFixed(1) : '—';
  const fire = entries.filter(e=>e.fire).length;

  // Best month
  const mc=Array(12).fill(0);
  entries.forEach(e=>{if(e.dateEnd){const m=new Date(e.dateEnd).getMonth();if(m>=0&&m<12)mc[m]++;}});
  const mNames=['Січень','Лютий','Березень','Квітень','Травень','Червень','Липень','Серпень','Вересень','Жовтень','Листопад','Грудень'];
  const bestM = mNames[mc.indexOf(Math.max(...mc))]||'—';

  // Marathon
  let marathon='—', marScore=0;
  entries.filter(e=>e.episodes&&e.dateStart&&e.dateEnd).forEach(e=>{
    const days=Math.max(1,Math.round((new Date(e.dateEnd)-new Date(e.dateStart))/86400000)+1);
    if(e.episodes/days>marScore){marScore=e.episodes/days;marathon=`${esc(e.name)} — ${e.episodes}ep за ${days}д`;}
  });

  // Avg diff my vs IMDb
  const diffs=done.filter(e=>e.rating&&e.imdb).map(e=>e.rating-e.imdb);
  const avgDiff=diffs.length?(+(diffs.reduce((a,b)=>a+b,0)/diffs.length).toFixed(1)):'—';
  const avgDiffStr=avgDiff!=='—'?(avgDiff>=0?`+${avgDiff}`:String(avgDiff)):'—';

  // Per-type counts + hours
  const tc = typeConfig();
  const typeItems = tc.map(t=>{
    const items=entries.filter(e=>e.type===t.key);
    if(!items.length) return null;
    let mins=0; items.forEach(e=>{mins+=entryTotalMins(e);});
    const h=Math.floor(mins/60), m=mins%60;
    const durStr=mins?`${h}:${String(m).padStart(2,'0')}`:'—';
    let extra='';
    if(t.serial){
      const seas=items.reduce((s,e)=>s+(e.seasons||0),0);
      const eps=items.reduce((s,e)=>s+(e.episodes||0),0);
      if(seas||eps) extra=` · ${seas?seas+'сез. ':''}${eps?eps+'ep':''}`;
    }
    return `<div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--border)">
      <div style="width:8px;height:8px;border-radius:50%;background:${t.color};flex-shrink:0;box-shadow:0 0 4px ${t.color}"></div>
      <span style="flex:1;font-size:12px">${t.label}</span>
      <span style="font-family:'JetBrains Mono',monospace;font-size:12px;color:${t.color};font-weight:600">${countTitles(items)}</span>
      <span style="font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--muted2);min-width:50px;text-align:right">${durStr}${extra}</span>
    </div>`;
  }).filter(Boolean).join('');

  // Quick stat cards
  const cards = [
    {icon:'✅', val:countTitles(done),   lbl:'переглянуто',         color:'var(--c-done)'},
    {icon:'🔥', val:fire,          lbl:'шедеврів 10🔥',       color:'#ff6b35'},
    {icon:'⭐', val:avg,           lbl:'середня оцінка',      color:'var(--c-now)'},
    {icon:'📅', val:bestM,         lbl:'топ місяць',          color:'var(--accent)'},
    {icon:'🏆', val:marathon,      lbl:'рекордний марафон',   color:'var(--c-plan)'},
    {icon:'📊', val:avgDiffStr,    lbl:'моя оцінка vs IMDb',  color:'var(--c-done)'},
    {icon:'🎬', val:countTitles(entries.filter(e=>e.type==='film')),         lbl:'фільмів',          color:'#00bcd4'},
    {icon:'⛩️', val:countTitles(entries.filter(e=>e.type.includes('anime'))), lbl:'аніме',           color:'#f06292'},
  ];

  return `<div class="an-card span2">
    <div class="an-ttl"><span>✨</span> Загальна статистика</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px">
      <div>
        <div style="font-size:9px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted);margin-bottom:10px">По типах</div>
        ${typeItems}
      </div>
      <div>
        <div style="font-size:9px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted);margin-bottom:10px">Факти</div>
        <div class="fun-grid" style="grid-template-columns:1fr 1fr;gap:8px">
          ${cards.map(c=>`<div class="fun-item">
            <div class="fun-icon">${c.icon}</div>
            <div class="fun-val" style="color:${c.color}">${c.val}</div>
            <div class="fun-lbl">${c.lbl}</div>
          </div>`).join('')}
        </div>
      </div>
    </div>
  </div>`;
}

// ===== DONUT: COUNT =====
function cardDonutCount(entries) {
  const tc = typeConfig();
  const total = countTitles(entries);
  const r=65, circ=2*Math.PI*r;
  let off=0;
  const segs=tc.map(t=>{
    const c=countTitles(entries.filter(e=>e.type===t.key));
    const dash=total?(c/total)*circ:0;
    const s=c>0?`<circle cx="80" cy="80" r="${r}" fill="none" stroke="${t.color}" stroke-width="20" stroke-dasharray="${dash.toFixed(1)} ${(circ-dash).toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}"/>`:'' ;
    off+=dash; return {s,c,...t};
  });
  const svg=`<svg width="160" height="160" viewBox="0 0 160 160" style="transform:rotate(-90deg)">
    <circle cx="80" cy="80" r="${r}" fill="none" stroke="var(--bg3)" stroke-width="20"/>
    ${segs.map(s=>s.s).join('')}</svg>`;
  const legend=segs.filter(s=>s.c>0).map(s=>`<div class="leg-item">
    <div class="leg-dot" style="background:${s.color}"></div>
    <div class="leg-name">${s.label}</div>
    <div class="leg-val">${s.c}</div>
  </div>`).join('');
  return anCard('','🍩','По кількості',`<div class="donut-wrap">
    <div class="donut-container" style="width:160px;height:160px">${svg}
      <div class="donut-center"><div class="dc-val">${total}</div><div class="dc-lbl">всього</div></div>
    </div>
    <div class="legend-list">${legend}</div>
  </div>`);
}

// ===== DONUT: HOURS =====
function cardDonutHours(entries) {
  const tc = typeConfig();
  const typeMins=tc.map(t=>{
    let m=0; entries.filter(e=>e.type===t.key).forEach(e=>{m+=entryTotalMins(e);});
    return {...t, mins:m};
  });
  const totalMin=typeMins.reduce((s,t)=>s+t.mins,0);
  const r=65, circ=2*Math.PI*r;
  let off=0;
  const segs=typeMins.map(t=>{
    const dash=totalMin?(t.mins/totalMin)*circ:0;
    const s=t.mins>0?`<circle cx="80" cy="80" r="${r}" fill="none" stroke="${t.color}" stroke-width="20" stroke-dasharray="${dash.toFixed(1)} ${(circ-dash).toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}"/>`:'' ;
    off+=dash; return {s,...t};
  });
  const totalH=Math.floor(totalMin/60), totalMn=totalMin%60;
  const svg=`<svg width="160" height="160" viewBox="0 0 160 160" style="transform:rotate(-90deg)">
    <circle cx="80" cy="80" r="${r}" fill="none" stroke="var(--bg3)" stroke-width="20"/>
    ${segs.map(s=>s.s).join('')}</svg>`;
  const legend=segs.filter(s=>s.mins>0).map(s=>{
    const h=Math.floor(s.mins/60),m=s.mins%60;
    return `<div class="leg-item">
      <div class="leg-dot" style="background:${s.color}"></div>
      <div class="leg-name">${s.label}</div>
      <div class="leg-val leg-hours">${h}:${String(m).padStart(2,'0')}</div>
    </div>`;
  }).join('');
  return anCard('','⏱️','По годинах',`<div class="donut-wrap">
    <div class="donut-container" style="width:160px;height:160px">${svg}
      <div class="donut-center"><div class="dc-val" style="font-size:20px">${totalH}:${String(totalMn).padStart(2,'0')}</div><div class="dc-lbl">годин</div></div>
    </div>
    <div class="legend-list">${legend}</div>
  </div>`);
}

// ===== TOP GENRES =====
function cardTopGenres(entries) {
  const counts={};
  entries.forEach(e=>(e.genres||[]).forEach(g=>{counts[g]=(counts[g]||0)+1;}));
  const sorted=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,15);
  const max=sorted[0]?.[1]||1;
  const colors=['var(--c-now)','#00bcd4','var(--c-done)','#f06292','var(--c-plan)','#ffb74d','#ff6b35','var(--c-drop)','#9575cd','#4db6ac','#ffd54f','#e57373','#7986cb','#aed581','#ba68c8'];
  const bars=sorted.map(([g,c],i)=>`<div class="bar-row">
    <div class="bar-lbl">${g}</div>
    <div class="bar-track"><div class="bar-fill" style="width:${(c/max*100).toFixed(0)}%;background:${colors[i%colors.length]}"></div></div>
    <div class="bar-val">${c}</div>
  </div>`).join('');
  return anCard('','🏷️','Топ жанри',`<div class="bar-list">${bars}</div>`);
}

// ===== COMPARISON =====
function cardComparison(done) {
  const wb=done.filter(e=>e.rating&&e.imdb).slice(0,7);
  const rows=wb.map(e=>{
    const diff=+(e.rating-e.imdb).toFixed(1);
    const dc=diff>0?'var(--c-done)':diff<0?'var(--c-drop)':'var(--muted2)';
    return `<div class="cmp-row">
      <div class="cmp-name">${e.emoji||''} ${esc(e.name)}</div>
      <div class="cmp-bars-col">
        <div class="cmp-br"><div class="cmp-bl" style="color:var(--accent)">Я</div><div class="cmp-bt"><div class="cmp-bf" style="width:${e.rating*10}%;background:var(--accent)"></div></div></div>
        <div class="cmp-br"><div class="cmp-bl">IMDb</div><div class="cmp-bt"><div class="cmp-bf" style="width:${e.imdb*10}%;background:var(--muted)"></div></div></div>
      </div>
      <div class="cmp-diff" style="color:${dc}">${diff>0?'+':''}${diff}</div>
    </div>`;
  }).join('');
  return anCard('','⚖️','Моя оцінка vs IMDb',`<div class="cmp-list">${rows||'<div style="color:var(--muted);font-size:13px">Немає даних</div>'}</div>`);
}


// ===== HOURS LINE CHART =====
function cardHoursLineChart(entries) {
  const mLabels=['Січ','Лют','Бер','Кві','Тра','Чер','Лип','Сер','Вер','Жов','Лис','Гру'];
  const now = new Date();
  const _sy = (typeof _anYear==='number') ? _anYear : now.getFullYear();
  const curM = (_anYear==='all') ? 11 : (_sy===now.getFullYear() ? now.getMonth() : 11);
  const curY = _sy;
  const _all = (_anYear==='all');

  const monthlyMins = getMonthlyHours(entries);
  const mHours = Array(12).fill(0);
  Object.entries(monthlyMins).forEach(([k, mins]) => {
    const [y, m] = k.split('-').map(Number);
    if ((_all || y === curY) && m >= 1 && m <= 12) mHours[m-1] += mins / 60;
  });

  // Only show months up to current month (not future)
  const activeMonths = mLabels.slice(0, curM + 1);
  const activeHours = mHours.slice(0, curM + 1);
  const maxH = Math.max(...activeHours, 1);
  const n = activeMonths.length;

  // SVG line chart
  const W = 800, H = 120, padL = 40, padR = 20, padT = 10, padB = 28;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  // Points
  const pts = activeHours.map((h, i) => {
    const x = padL + (n === 1 ? chartW/2 : (i / (n - 1)) * chartW);
    const y = padT + chartH - (h / maxH) * chartH;
    return { x, y, h };
  });

  const linePath = pts.map((p, i) => `${i===0?'M':'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${pts[pts.length-1].x.toFixed(1)},${(padT+chartH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT+chartH).toFixed(1)} Z`;

  // Y axis labels
  const yLabels = [0, Math.round(maxH/2), Math.round(maxH)].map(v => {
    const y = padT + chartH - (v / maxH) * chartH;
    return `<text x="${padL-6}" y="${y+4}" text-anchor="end" font-size="9" fill="var(--muted)">${v}г</text>
    <line x1="${padL}" y1="${y}" x2="${W-padR}" y2="${y}" stroke="var(--border)" stroke-width="1" opacity="0.5"/>`;
  }).join('');

  // X labels and dots
  const xElements = pts.map((p, i) => `
    <text x="${p.x.toFixed(1)}" y="${(padT+chartH+16).toFixed(1)}" text-anchor="middle" font-size="9" fill="var(--muted)">${activeMonths[i]}</text>
    <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="var(--accent)" stroke="var(--bg1)" stroke-width="2"/>
    ${p.h > 0 ? `<text x="${p.x.toFixed(1)}" y="${(p.y-9).toFixed(1)}" text-anchor="middle" font-size="9" fill="var(--accent-light)" font-family="'JetBrains Mono',monospace">${Math.round(p.h)}г</text>` : ''}
  `).join('');

  const totalH = Math.round(activeHours.reduce((a,b)=>a+b,0));

  return `<div class="an-card span2" style="overflow:hidden">
    <div class="an-ttl" style="display:flex;align-items:center;justify-content:space-between">
      <span>📈 Години по місяцях ${_all ? '(весь час)' : curY}</span>
      <span style="font-family:'JetBrains Mono',monospace;font-size:13px;color:var(--accent)">${totalH}г всього</span>
    </div>
    <svg width="100%" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="overflow:visible">
      ${yLabels}
      <defs>
        <linearGradient id="lineGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.3"/>
          <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      <path d="${areaPath}" fill="url(#lineGrad)"/>
      <path d="${linePath}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>
      ${xElements}
    </svg>
  </div>`;
}


// ===== MONTHLY BY TYPE =====
function cardMonthlyByType(entries) {
  const mLabels=['Січ','Лют','Бер','Кві','Тра','Чер','Лип','Сер','Вер','Жов','Лис','Гру'];
  const tc=typeConfig();
  const now=new Date();
  const _sy = (typeof _anYear==='number') ? _anYear : now.getFullYear();
  const curM = (_anYear==='all') ? 11 : (_sy===now.getFullYear() ? now.getMonth() : 11);
  const curY = _sy;
  const _all = (_anYear==='all');

  const mData=Array(12).fill(null).map(()=>({}));
  entries.forEach(e=>{
    const d=new Date(e.dateEnd||e.dateStart);
    if(isNaN(d)||(!_all&&d.getFullYear()!==curY)) return;
    const m=d.getMonth();
    mData[m][e.type]=(mData[m][e.type]||0)+1;
  });

  const activeIdx=Array.from({length:curM+1},(_,i)=>i).filter(i=>Object.values(mData[i]).reduce((a,b)=>a+b,0)>0);
  if(!activeIdx.length) return `<div class="an-card"><div class="an-ttl"><span>📆</span> Типи по місяцях</div><div style="color:var(--muted);padding:20px 0">Немає даних</div></div>`;

  const monthlyMins=getMonthlyHours(entries);
  const mHours=Array(12).fill(0);
  Object.entries(monthlyMins).forEach(([k,mins])=>{
    const [y,m]=k.split('-').map(Number);
    if((_all||y===curY)&&m>=1&&m<=12) mHours[m-1]+=mins/60;
  });

  const usedTypes=tc.filter(t=>entries.some(e=>e.type===t.key));

   const typeHours={};
  entries.forEach(e=>{
    if(!e.dateEnd&&!e.dateStart) return;
    const dEnd=new Date(e.dateEnd||e.dateStart);
    const dStart=new Date(e.dateStart||e.dateEnd);
    if(isNaN(dEnd)) return;
    if(!_all&&dEnd.getFullYear()!==curY&&dStart.getFullYear()!==curY) return;
    const addH=(mi,mins)=>{
      if(!typeHours[mi]) typeHours[mi]={};
      typeHours[mi][e.type]=(typeHours[mi][e.type]||0)+mins/60;
    };
    // Same split as getMonthlyHours: manual month hours, otherwise proportional by days
    Object.entries(getMonthlyHours([e])).forEach(([k,mins])=>{
      const [yy,mo]=k.split('-').map(Number);
      if(_all||yy===curY) addH(mo-1,mins);
    });
  });


  const rows=activeIdx.map(i=>{
    const total=Object.values(mData[i]).reduce((a,b)=>a+b,0);
    const hVal=Math.round(mHours[i]);
    const typeCells=usedTypes.map(t=>{
      const cnt=mData[i][t.key]||0;
      const th=Math.round(typeHours[i]?.[t.key]||0);
      return `<td style="text-align:center;padding:6px 8px;font-family:'JetBrains Mono',monospace;font-size:12px;font-weight:${cnt?'600':'400'};color:${cnt?t.color:'var(--muted)'}">
        ${cnt?`${cnt}<span style="font-size:9px;opacity:0.65"> (${th}г)</span>`:'—'}
      </td>`;
    }).join('');
    return `<tr style="border-bottom:1px solid var(--border)">
      <td style="padding:7px 10px;font-size:13px;font-weight:600;color:var(--text)">${mLabels[i]}</td>
      <td style="padding:7px 10px;font-family:'JetBrains Mono',monospace;font-size:13px;font-weight:700;color:var(--accent)">${total} <span style="font-size:10px;opacity:0.7">(${hVal}г)</span></td>
      ${typeCells}
    </tr>`;
  }).join('');

  const typeHeaders=usedTypes.map(t=>
    `<th style="padding:6px 8px;font-size:10px;text-align:center;color:${t.color};font-weight:700;white-space:nowrap">${t.label}</th>`
  ).join('');

  return `<div class="an-card">
    <div class="an-ttl"><span>📆</span> Типи по місяцях</div>
    <div style="overflow-x:auto">
      <table style="width:100%;border-collapse:collapse">
        <thead>
          <tr style="border-bottom:2px solid var(--border2)">
            <th style="padding:6px 10px;text-align:left;font-size:10px;color:var(--muted);font-weight:600">Місяць</th>
            <th style="padding:6px 10px;font-size:10px;color:var(--muted);font-weight:600">Всього</th>
            ${typeHeaders}
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>`;
}
// ===== FUN FACTS (TOP) =====

// ===== DONUT: COUNT =====

// ===== DONUT: HOURS =====

// ===== TOP GENRES =====

// ===== COMPARISON =====


// ===== HOURS LINE CHART =====

// ===== MONTHLY BY TYPE (full width, fixed) =====

// ===== BY RELEASE YEAR =====
function cardByReleaseYear(entries) {
  const done = entries.filter(e => e.status === 'done' && e.year);
  const getYear = e => { const y = String(e.year).match(/\d{4}/); return y ? parseInt(y[0]) : null; };
  const yearCounts = {};
  done.forEach(e => {
    const y = getYear(e);
    if (!y) return;
    if (!yearCounts[y]) yearCounts[y] = { total:0, film:0, serial:0, anime:0, mult:0 };
    yearCounts[y].total++;
    if (e.type === 'film') yearCounts[y].film++;
    else if (e.type === 'serial' || e.type === 'tvshow') yearCounts[y].serial++;
    else if (e.type === 'anime-serial' || e.type === 'anime-film') yearCounts[y].anime++;
    else if (e.type === 'mult' || e.type === 'mult-serial') yearCounts[y].mult++;
  });
  const years = Object.keys(yearCounts).map(Number).sort((a,b) => b-a);
  if (!years.length) return '';
  const oldest = years[years.length-1];
  const newest = years[0];
  const maxCount = Math.max(...years.map(y => yearCounts[y].total));
  const rows = years.map(y => {
    const c = yearCounts[y];
    const barW = Math.round(c.total / maxCount * 100);
    const parts = [];
    if (c.film)   parts.push(`<span style="color:#00bcd4">${c.film}🎬</span>`);
    if (c.serial) parts.push(`<span style="color:#66bb6a">${c.serial}📺</span>`);
    if (c.anime)  parts.push(`<span style="color:#f06292">${c.anime}⛩️</span>`);
    if (c.mult)   parts.push(`<span style="color:#ffb74d">${c.mult}🎨</span>`);
    return `<div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--border)">
      <div style="width:36px;font-family:'JetBrains Mono',monospace;font-size:12px;color:var(--muted2);flex-shrink:0">${y}</div>
      <div style="flex:1;background:var(--bg3);border-radius:4px;height:8px;overflow:hidden">
        <div style="width:${barW}%;height:100%;background:var(--accent);border-radius:4px"></div>
      </div>
      <div style="font-family:'JetBrains Mono',monospace;font-size:12px;font-weight:600;color:var(--accent);width:20px;text-align:right">${c.total}</div>
      <div style="font-size:11px;color:var(--muted2);min-width:80px">${parts.join(' ')}</div>
    </div>`;
  }).join('');
  const funFacts = `<div style="display:flex;gap:12px;margin-bottom:14px;flex-wrap:wrap">
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:8px;padding:8px 14px;font-size:12px">
      <div style="color:var(--muted);font-size:10px;margin-bottom:2px">Найстаріший</div>
      <div style="color:var(--accent);font-weight:600">${oldest} р.</div>
      <div style="color:var(--muted2);font-size:11px">${done.filter(e=>getYear(e)===oldest).map(e=>e.name).join(', ').slice(0,40)}</div>
    </div>
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:8px;padding:8px 14px;font-size:12px">
      <div style="color:var(--muted);font-size:10px;margin-bottom:2px">Найновіший</div>
      <div style="color:var(--accent);font-weight:600">${newest} р.</div>
      <div style="color:var(--muted2);font-size:11px">${done.filter(e=>getYear(e)===newest).map(e=>e.name).join(', ').slice(0,40)}</div>
    </div>
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:8px;padding:8px 14px;font-size:12px">
      <div style="color:var(--muted);font-size:10px;margin-bottom:2px">Найпродуктивніший</div>
      <div style="color:var(--accent);font-weight:600">${years.reduce((a,b)=>yearCounts[a].total>=yearCounts[b].total?a:b)} р.</div>
      <div style="color:var(--muted2);font-size:11px">${maxCount} переглядів</div>
    </div>
  </div>`;
  return `<div class="an-card" style="margin-top:16px">
    <div class="an-ttl"><span>📅</span> По роках випуску</div>
    ${funFacts}
    <div style="max-height:320px;overflow-y:auto">${rows}</div>
  </div>`;
}


// ===== YEAR SWITCHER (Статистика) =====
let _anYear = new Date().getFullYear();

function entryYear(e) {
  const d = new Date(e.dateEnd || e.dateStart);
  return isNaN(d) ? null : d.getFullYear();
}
function anYears() {
  const set = new Set([new Date().getFullYear()]);
  getEntries().filter(e => e.status === 'done').forEach(e => { const y = entryYear(e); if (y) set.add(y); });
  (window._cache?.vibes || []).forEach(v => { if (v.year) set.add(v.year); });
  return [...set].sort((x, y) => y - x);
}
function setAnYear(v) {
  _anYear = (v === 'all') ? 'all' : parseInt(v);
  renderAnalytics();
}
function anYearBar() {
  return `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px">
    ${anYears().map(y => `<button class="gf${_anYear === y ? ' active' : ''}" onclick="setAnYear(${y})">${y}</button>`).join('')}
    <button class="gf${_anYear === 'all' ? ' active' : ''}" onclick="setAnYear('all')">Весь час</button>
    <button class="gf" style="margin-left:auto" onclick="showYearCard()">🖼 Картка року</button>
  </div>`;
}

// ===== COMPARE YEARS (Порівняння років) =====
let _cmpA = new Date().getFullYear();
let _cmpB = new Date().getFullYear() - 1;
const MONTHS_SHORT = ['Січ','Лют','Бер','Кві','Тра','Чер','Лип','Сер','Вер','Жов','Лис','Гру'];

function yearStats(y) {
  const list = getEntries().filter(e => e.status === 'done' && entryYear(e) === y);
  const rated = list.filter(e => e.rating).map(e => parseInt(e.rating));
  const hrs = Array(12).fill(0), cnt = Array(12).fill(0), types = {}, tset = {}, sn = {}, ep = {};
  Object.entries(getMonthlyHours(list)).forEach(([k, mins]) => {
    const [yy, mm] = k.split('-').map(Number);
    if (yy === y && mm >= 1 && mm <= 12) hrs[mm - 1] += mins / 60;
  });
  list.forEach(e => {
    cnt[new Date(e.dateEnd || e.dateStart).getMonth()]++;
    tset[e.type] = 1;
    sn[e.type] = (sn[e.type] || 0) + (parseInt(e.seasons) || 0);
    ep[e.type] = (ep[e.type] || 0) + (parseInt(e.episodes) || 0);
  });
  Object.keys(tset).forEach(t => { types[t] = countTitles(list.filter(e => e.type === t)); });
  const maxC = Math.max(...cnt);
  return {
    count: countTitles(list),
    hours: hrs.reduce((a, b) => a + b, 0),
    avg: rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : 0,
    fire: list.filter(e => e.fire).length,
    top: maxC > 0 ? ['Січень','Лютий','Березень','Квітень','Травень','Червень','Липень','Серпень','Вересень','Жовтень','Листопад','Грудень'][cnt.indexOf(maxC)] : '—',
    hrs, types, sn, ep
  };
}
function setCmp(which, v) {
  if (which === 'A') _cmpA = parseInt(v); else _cmpB = parseInt(v);
  renderCompare();
}
function cmpDelta(a, b, dec) {
  const d = a - b;
  const col = d > 0 ? 'var(--c-done)' : d < 0 ? 'var(--c-drop)' : 'var(--muted2)';
  const txt = (d > 0 ? '+' : '') + (dec ? d.toFixed(dec) : d);
  return `<span style="color:${col};font-weight:700">${txt}</span>`;
}
function renderCompare() {
  const el = document.getElementById('cmpContent');
  if (!el) return;
  const years = anYears();
  [_cmpA, _cmpB].forEach(y => { if (!years.includes(y)) years.push(y); });
  years.sort((x, y) => y - x);
  const sel = (which, cur) => `<select onchange="setCmp('${which}',this.value)" style="background:var(--bg2);color:var(--text);border:1px solid var(--border2);border-radius:8px;padding:6px 10px;font-size:14px;font-weight:700">
    ${years.map(y => `<option value="${y}"${y === cur ? ' selected' : ''}>${y}</option>`).join('')}</select>`;
  const A = yearStats(_cmpA), B = yearStats(_cmpB);
  const row = (lbl, va, vb, delta) => `<div style="display:grid;grid-template-columns:1.4fr 1fr 1fr 0.8fr;gap:8px;padding:9px 0;border-bottom:1px solid var(--border);align-items:center">
    <div style="color:var(--muted2);font-size:13px">${lbl}</div>
    <div style="font-weight:700;color:var(--accent)">${va}</div>
    <div style="font-weight:700">${vb}</div>
    <div style="text-align:right">${delta}</div></div>`;
  const types = typeConfig().filter(t => A.types[t.key] || B.types[t.key]);
  const maxH = Math.max(...A.hrs, ...B.hrs, 1);
  const bar = (v, color, op) => `<div style="display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:132px"><div style="font-size:10px;color:var(--muted2);margin-bottom:2px">${v >= 1 ? Math.round(v) : ''}</div><div style="width:14px;height:${(v / maxH * 100).toFixed(0)}px;background:${color};opacity:${op};border-radius:3px 3px 0 0"></div></div>`;
  const bars = MONTHS_SHORT.map((m, i) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px"><div style="display:flex;align-items:flex-end;gap:3px">${bar(A.hrs[i], 'var(--accent)', 1)}${bar(B.hrs[i], 'var(--muted2)', .7)}</div><div style="font-size:10px;color:var(--muted2)">${m}</div></div>`).join('');
  el.innerHTML = `
    <div class="an-card" style="margin-bottom:16px">
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        ${sel('A', _cmpA)} <span style="color:var(--muted2)">проти</span> ${sel('B', _cmpB)}
      </div>
      <div style="margin-top:14px">
        ${row('', `<b>${_cmpA}</b>`, `<b>${_cmpB}</b>`, 'різниця')}
        ${row('✅ Переглянуто', A.count, B.count, cmpDelta(A.count, B.count))}
        ${row('⏱️ Годин', A.hours.toFixed(1), B.hours.toFixed(1), cmpDelta(A.hours, B.hours, 1))}
        ${row('⭐ Середня оцінка', A.avg ? A.avg.toFixed(1) : '—', B.avg ? B.avg.toFixed(1) : '—', cmpDelta(A.avg, B.avg, 1))}
        ${row('🔥 Шедеврів', A.fire, B.fire, cmpDelta(A.fire, B.fire))}
        ${row('📅 Топ місяць', A.top, B.top, '')}
        ${types.map(t => {
          let out = row(t.label, A.types[t.key] || 0, B.types[t.key] || 0, cmpDelta(A.types[t.key] || 0, B.types[t.key] || 0));
          if (t.serial) {
            const sa = A.sn[t.key] || 0, sb = B.sn[t.key] || 0, ea = A.ep[t.key] || 0, eb = B.ep[t.key] || 0;
            if (sa || sb) out += row('&nbsp;&nbsp;↳ сезонів', sa, sb, cmpDelta(sa, sb));
            if (ea || eb) out += row('&nbsp;&nbsp;↳ серій', ea, eb, cmpDelta(ea, eb));
          }
          return out;
        }).join('')}
      </div>
    </div>
    <div class="an-card">
      <div class="an-ttl"><span>📈</span> Години по місяцях
        <span style="margin-left:auto;font-size:11px;font-weight:600"><span style="color:var(--accent)">■ ${_cmpA} · ${Math.round(A.hours)}г</span> &nbsp; <span style="color:var(--muted2)">■ ${_cmpB} · ${Math.round(B.hours)}г</span></span></div>
      <div style="display:flex;gap:2px;padding-top:8px;overflow-x:auto">${bars}</div>
    </div>`;
}


// ===== ТЕПЛО-КАРТА (дні перегляду) =====
function cardHeatmap() {
  const y = (typeof _anYear === 'number') ? _anYear : new Date().getFullYear();
  const day = new Map();
  getEntries().filter(e => e.status === 'done').forEach(e => {
    const s = new Date(e.dateStart || e.dateEnd), t = new Date(e.dateEnd || e.dateStart);
    if (isNaN(s) || isNaN(t) || t < s) return;
    const mins = entryTotalMins(e) || 0;
    const n = Math.round((t - s) / 86400000) + 1;
    for (let i = 0; i < n; i++) {
      const d = new Date(s.getTime() + i * 86400000);
      if (d.getUTCFullYear() !== y) continue;
      const k = d.toISOString().slice(0, 10);
      day.set(k, (day.get(k) || 0) + mins / n);
    }
  });
  const max = Math.max(1, ...day.values());
  const first = new Date(Date.UTC(y, 0, 1));
  const off = (first.getUTCDay() + 6) % 7;
  const days = (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / 86400000;
  const color = v => v ? `rgba(var(--accent-rgb),${(0.2 + 0.8 * Math.pow(v / max, 0.6)).toFixed(2)})` : 'var(--bg3)';
  let cells = '<span></span>'.repeat(off);
  for (let i = 0; i < days; i++) {
    const k = new Date(Date.UTC(y, 0, 1 + i)).toISOString().slice(0, 10);
    const v = day.get(k) || 0;
    cells += `<span title="${k.split('-').reverse().join('.')}${v ? ' · ' + (v / 60).toFixed(1) + ' г' : ''}" style="background:${color(v)};border-radius:2px"></span>`;
  }
  const monthLbls = MONTHS_SHORT.map((m, mi) => {
    const dayOfYear = (Date.UTC(y, mi, 1) - Date.UTC(y, 0, 1)) / 86400000;
    return `<span style="position:absolute;left:${Math.floor((off + dayOfYear) / 7) * 15}px">${m}</span>`;
  }).join('');
  const legend = [0, 0.2, 0.45, 0.7, 1].map(f => `<span style="width:12px;height:12px;border-radius:2px;background:${color(f * max)};display:inline-block"></span>`).join(' ');
  return `<div class="an-card">
    <div class="an-ttl"><span>🟧</span> Тепло-карта ${y} <span style="margin-left:auto;font-size:11px;font-weight:600">днів з переглядами: ${day.size}</span></div>
    <div style="overflow-x:auto;padding:8px 0">
      <div style="display:flex;gap:6px;width:max-content">
        <div style="display:grid;grid-template-rows:repeat(7,12px);gap:3px;margin-top:18px;font-size:9px;color:var(--muted2);line-height:12px"><span>Пн</span><span></span><span>Ср</span><span></span><span>Пт</span><span></span><span>Нд</span></div>
        <div>
          <div style="position:relative;height:16px;font-size:10px;color:var(--muted2)">${monthLbls}</div>
          <div style="display:grid;grid-template-rows:repeat(7,12px);grid-auto-flow:column;grid-auto-columns:12px;gap:3px">${cells}</div>
        </div>
      </div>
    </div>
    <div style="display:flex;gap:6px;align-items:center;justify-content:flex-end;font-size:10px;color:var(--muted2)">менше ${legend} більше</div>
  </div>`;
}

// ===== Графік порівняння: підписи годин над стовпчиками =====


// ===== ПІДСУМКИ РОКУ =====
let _wrapYear = new Date().getFullYear();
function setWrapYear(y) { _wrapYear = parseInt(y); renderWrapped(); }
function renderWrapped() {
  const el = document.getElementById('wrapContent');
  if (!el) return;
  const y = _wrapYear, S = yearStats(y), P = yearStats(y - 1);
  const chips = `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px">${anYears().map(v => `<button class="gf${v === y ? ' active' : ''}" onclick="setWrapYear(${v})">${v}</button>`).join('')}</div>`;
  const list = getEntries().filter(e => e.status === 'done' && entryYear(e) === y);
  if (!list.length) { el.innerHTML = chips + `<div class="an-card" style="text-align:center;padding:40px;color:var(--muted2)">У ${y} році ще немає переглянутого 🎬</div>`; return; }
  const vibe = (window._cache?.vibes || []).find(v => v.year === y);
  const eps = list.reduce((s, e) => s + (parseInt(e.episodes) || 0), 0);
  const gc = {}; list.forEach(e => (e.genres || []).forEach(g => gc[g] = (gc[g] || 0) + 1));
  const topG = Object.entries(gc).sort((p, q) => q[1] - p[1]).slice(0, 6);
  const topR = list.filter(e => e.rating).sort((p, q) => (Number(!!q.fire) - Number(!!p.fire)) || (parseInt(q.rating) - parseInt(p.rating))).slice(0, 5);
  const longest = [...list].sort((p, q) => entryTotalMins(q) - entryTotalMins(p))[0];
  const dated = [...list].sort((p, q) => (p.dateEnd || p.dateStart).localeCompare(q.dateEnd || q.dateStart));
  const tile = (lbl, val, sub) => `<div style="background:var(--bg2);border:1px solid var(--border2);border-radius:12px;padding:14px"><div style="font-size:11px;color:var(--muted2);letter-spacing:1px;text-transform:uppercase">${lbl}</div><div style="font-size:28px;font-weight:800;color:var(--accent);margin:4px 0">${val}</div><div style="font-size:11px;color:var(--muted2)">${sub || ''}</div></div>`;
  const vs = (a, b, d) => b ? `${cmpDelta(a, b, d)} проти ${y - 1}` : '';
  const gmax = topG.length ? topG[0][1] : 1;
  const types = typeConfig().filter(t => S.types[t.key]);
  const hrsTxt = S.hours.toFixed(0) + 'г';
  el.innerHTML = chips + `
    <div class="an-card" style="margin-bottom:14px;text-align:center;padding:26px">
      <div style="font-size:54px;font-weight:900;color:var(--accent)">${y}</div>
      <div style="font-size:18px">${esc(vibe?.title || 'Мій рік у кіно')}</div>
      <div style="font-size:12px;color:var(--muted2);margin-top:4px">${esc((vibe?.tags || '').replace(/\*/g, ' · '))}</div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px">
      ${tile('Переглянуто', S.count, vs(S.count, P.count))}
      ${tile('Годин', hrsTxt, `≈ ${(S.hours / 24).toFixed(1)} діб · ` + vs(S.hours, P.hours, 0))}
      ${tile('Серій', eps, 'у серіалах')}
      ${tile('Середня оцінка', S.avg ? S.avg.toFixed(1) : '—', vs(S.avg, P.avg, 1))}
      ${tile('Шедеврів 🔥', S.fire, vs(S.fire, P.fire))}
      ${tile('Топ місяць', S.top, '')}
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">
      <div class="an-card"><div class="an-ttl"><span>🏆</span> Найкраще року</div>
        ${topR.map((e, i) => `<div style="display:flex;gap:8px;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px"><span style="color:var(--muted2);width:18px">${i + 1}</span><span style="flex:1">${esc(e.name)}</span><b style="color:var(--accent)">${e.rating}${e.fire ? '🔥' : ''}</b></div>`).join('') || '<div style="color:var(--muted2);font-size:12px">Оцінок ще немає</div>'}
      </div>
      <div class="an-card"><div class="an-ttl"><span>🎭</span> Улюблені жанри</div>
        ${topG.map(([g, n]) => `<div style="margin:7px 0;font-size:12px"><div style="display:flex;justify-content:space-between"><span>${esc(g)}</span><span style="color:var(--muted2)">${n}</span></div><div style="height:6px;background:var(--bg3);border-radius:3px"><div style="height:6px;width:${(n / gmax * 100).toFixed(0)}%;background:var(--accent);border-radius:3px"></div></div></div>`).join('')}
      </div>
      <div class="an-card"><div class="an-ttl"><span>📺</span> За типами</div>
        ${types.map(t => `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px"><span>${t.label}</span><b>${S.types[t.key]}</b></div>`).join('')}
      </div>
      <div class="an-card"><div class="an-ttl"><span>⏱️</span> Цікаві факти</div>
        <div style="font-size:13px;line-height:1.7">
          Найдовше: <b>${esc(longest.name)}</b> (${(entryTotalMins(longest) / 60).toFixed(1)} г)<br>
          Перше: <b>${esc(dated[0].name)}</b> · ${formatDate(dated[0].dateEnd || dated[0].dateStart)}<br>
          Останнє: <b>${esc(dated[dated.length - 1].name)}</b> · ${formatDate(dated[dated.length - 1].dateEnd || dated[dated.length - 1].dateStart)}
        </div>
      </div>
    </div>`;
}


// ===== ОБРАНЕ РОКУ =====
function cardPicks(list) {
  const picks = list.filter(e => e.pick).sort((a, b) => (b.rating || 0) - (a.rating || 0));
  if (!picks.length) return '';
  const title = _anYear === 'all' ? 'Оскари за весь час' : `Оскари ${_anYear}`;
  const items = picks.map(e => `<div class="pk-item" title="${esc(e.name)}">
      ${e.poster ? `<img src="${esc(e.poster)}" alt="" referrerpolicy="no-referrer" loading="lazy">` : `<div class="pk-ph">${e.emoji || '🎬'}</div>`}
      <div class="pk-nm">${esc(e.name)}</div><div class="pk-meta">${e.rating ? '★ ' + e.rating : ''}${e.year ? ' · ' + esc(e.year) : ''}</div></div>`).join('');
  return `<div style="margin-top:16px">${anCard('span2', '🏆', title, `<div class="pk-row">${items}</div>`)}</div>`;
}

// ===== ВІДЧУТТЯ Й ЩО ЗАЧЕПИЛО =====
function cardFeelings(entries) {
  const count = key => { const m = {}; entries.forEach(e => (e[key] || []).forEach(v => { m[v] = (m[v] || 0) + 1; })); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const moods = count('moods'), likes = count('likes');
  if (!moods.length && !likes.length) return '';
  const bars = arr => { const mx = arr[0][1]; return arr.map(([n, c]) => `<div class="mu-art"><div class="mu-ah"><span>${esc(n)}</span><b>${c}</b></div><div class="mu-ab"><i class="c1" style="width:${(c / mx * 100).toFixed(0)}%"></i></div></div>`).join(''); };
  return `<div class="an-grid" style="margin-top:16px">
    ${anCard('', '🎭', 'Відчуття', moods.length ? bars(moods) : '<div style="color:var(--muted)">Познач відчуття у записах</div>')}
    ${anCard('', '💫', 'Що зачепило', likes.length ? bars(likes) : '<div style="color:var(--muted)">Познач, що зачепило</div>')}
  </div>`;
}


// ===== КАРТКА «МІЙ РІК» (PNG, яку можна скинути друзям) =====
function yearCardData() {
  const inY = e => _anYear === 'all' || entryYear(e) === _anYear;
  const list = getEntries().filter(e => e.status === 'done' && inY(e));
  const mins = list.reduce((a, e) => a + (entryTotalMins(e) || 0), 0);
  const top = (arr) => { const m = {}; arr.forEach(v => { m[v] = (m[v] || 0) + 1; }); const r = Object.entries(m).sort((a, b) => b[1] - a[1]); return r[0] ? r[0][0] : ''; };
  const rated = list.filter(e => e.rating).map(e => +e.rating);
  return {
    label: _anYear === 'all' ? 'весь час' : String(_anYear),
    titles: countTitles(list), hours: Math.round(mins / 60),
    genre: top(list.flatMap(e => e.genres || [])),
    mood: top(list.flatMap(e => e.moods || [])),
    liked: top(list.flatMap(e => e.likes || [])),
    avg: rated.length ? (rated.reduce((a, b) => a + b, 0) / rated.length).toFixed(1) : '',
    fire: list.filter(e => e.fire).length,
    oscars: list.filter(e => e.pick).sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 5).map(e => e.name),
  };
}
function drawYearCard(cv, d) {
  const W = 1080, H = 1350, c = cv.getContext('2d'); cv.width = W; cv.height = H;
  const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#1b0b3a'); g.addColorStop(0.55, '#5a1461'); g.addColorStop(1, '#c2305a');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(255,255,255,${0.08 + (i * 37 % 10) / 60})`; c.beginPath(); c.arc((i * 193) % W, (i * 331) % H, 1 + (i % 3), 0, 7); c.fill(); }
  const F = 'Raleway, "Segoe UI", Arial, sans-serif';
  const T = (t, x, y, size, color, weight, align) => { c.font = `${weight || 700} ${size}px ${F}`; c.fillStyle = color; c.textAlign = align || 'left'; c.fillText(t, x, y); };
  const fit = (t, max) => { while (c.measureText(t).width > max && t.length > 4) t = t.slice(0, -2) + '…'; return t; };
  T('∞ INFINITY LOOP', 70, 100, 30, 'rgba(255,255,255,.7)', 800);
  T('Мій ' + (d.label === 'весь час' ? 'шлях' : d.label), 70, 240, 120, '#ffd54f', 900);
  // великі цифри
  const box = (x, big, small) => { c.fillStyle = 'rgba(255,255,255,.1)'; c.beginPath(); c.roundRect(x, 300, 450, 200, 28); c.fill(); T(String(big), x + 36, 420, 96, '#fff', 900); T(small, x + 38, 468, 30, 'rgba(255,255,255,.75)', 600); };
  box(70, d.titles, 'тайтлів переглянуто'); box(560, d.hours + ' г', 'перед екраном');
  const row = (y, k, v) => { if (!v) return y; T(k, 70, y, 26, 'rgba(255,255,255,.6)', 700); c.font = `800 40px ${F}`; T(fit(v, 940), 70, y + 50, 40, '#fff', 800); return y + 104; };
  let y = 580;
  y = row(y, 'УЛЮБЛЕНИЙ ЖАНР', d.genre);
  y = row(y, 'НАЙЧАСТІШЕ ВІДЧУВАВ', d.mood);
  y = row(y, 'ЩО ЗАЧІПЛЯЛО НАЙБІЛЬШЕ', d.liked);
  if (d.avg) { T('СЕРЕДНЯ ОЦІНКА', 70, y, 26, 'rgba(255,255,255,.6)', 700); T(d.avg + (d.fire ? '   🔥 ' + d.fire + ' шедеврів' : ''), 70, y + 50, 40, '#fff', 800); y += 104; }
  if (d.oscars.length) {
    T('🏆 МОЇ ОСКАРИ', 70, Math.max(y + 10, 930), 30, '#ffd54f', 900);
    let yy = Math.max(y + 10, 930) + 56;
    d.oscars.forEach((n, i) => { T(fit((i + 1) + '. ' + n, 940), 70, yy, 38, '#fff', 700); yy += 52; });
  }
  T('Infinity Loop · Media Tracker', W - 70, H - 50, 26, 'rgba(255,255,255,.5)', 700, 'right');
}
function showYearCard() {
  let ov = document.getElementById('yearCardOv');
  if (!ov) { ov = document.createElement('div'); ov.id = 'yearCardOv'; ov.className = 'overlay'; ov.onclick = e => { if (e.target === ov) ov.classList.remove('open'); }; document.body.appendChild(ov); }
  ov.innerHTML = `<div class="modal-box" style="width:min(460px,94vw);padding:16px;text-align:center">
    <canvas id="yearCardCv" style="width:100%;border-radius:14px"></canvas>
    <div style="display:flex;gap:8px;justify-content:center;margin-top:12px">
      <button class="mbtn mbtn-cancel" onclick="document.getElementById('yearCardOv').classList.remove('open')">Закрити</button>
      <button class="mbtn mbtn-save" onclick="downloadYearCard()">⬇ Завантажити PNG</button></div></div>`;
  drawYearCard(document.getElementById('yearCardCv'), yearCardData());
  ov.classList.add('open');
}
function downloadYearCard() {
  const a = document.createElement('a'); a.download = `Мій рік ${_anYear}.png`.replace(' all', ''); a.href = document.getElementById('yearCardCv').toDataURL('image/png'); a.click();
}
