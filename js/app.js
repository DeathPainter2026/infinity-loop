// =============================================
// INFINITY LOOP — APP.JS
// =============================================
'use strict';

function initApp() {
  refreshGenreFilters();
  refreshYearFilter();

  if (isAdmin()) {
    document.getElementById('addBtn').style.display      = 'inline-flex';
    document.getElementById('settingsBtn').style.display = '';
  }

  const lb = document.getElementById('lightToggleBtn');
  if (lb) lb.textContent = document.body.classList.contains('light-mode') ? '🌙' : '☀️';

  // Рік вайбу: поточний або найновіший наявний; фільтр списку: поточний рік
  window._currentVibeYear = pickVibeYear();
  _yearFilter = String(new Date().getFullYear());

  gotoPage('list', document.querySelector('.nav-item'));
  updateYearBanner();
  setTimeout(checkExportReminder, 5000);
}

// Рік для банера «вайб року»: поточний, а якщо для нього немає вайбу, то найновіший наявний
function pickVibeYear() {
  const curYear = new Date().getFullYear();
  const vibes = window._cache?.vibes || [];
  return vibes.some(v => v.year === curYear) ? curYear : (vibes[0]?.year || curYear);
}

// ─── Нагадування про резервну копію (раз на 30 днів, лише адміну) ───
function checkExportReminder() {
  try {
    if (!isAdmin() || getEntries().length === 0) return;
    if (document.getElementById('ilExportRem')) return;
    const DAY = 86400000;
    const last = parseInt(localStorage.getItem('il_last_export') || '0', 10);
    const snooze = parseInt(localStorage.getItem('il_export_snooze') || '0', 10);
    if (Date.now() < snooze) return;
    if (last && Date.now() - last < 30 * DAY) return;
    const days = last ? Math.floor((Date.now() - last) / DAY) : null;
    const box = document.createElement('div');
    box.id = 'ilExportRem';
    box.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:99997;max-width:calc(100vw - 24px);padding:10px 14px;border-radius:12px;' +
      'font-size:13px;background:rgba(30,30,30,.95);color:#fff;border:1px solid rgba(255,255,255,.25);box-shadow:0 2px 12px rgba(0,0,0,.5);line-height:1.5';
    box.innerHTML = '💾 ' + (days === null ? 'Ти ще не зберігав резервну копію.' : 'Остання резервна копія була ' + days + ' дн. тому.') +
      '<div style="margin-top:8px;display:flex;gap:8px">' +
      '<button id="ilExpNow" style="padding:5px 12px;border-radius:8px;border:0;background:#4caf50;color:#fff;cursor:pointer">Зберегти зараз</button>' +
      '<button id="ilExpLater" style="padding:5px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.4);background:transparent;color:#fff;cursor:pointer">Нагадати за тиждень</button></div>';
    document.body.appendChild(box);
    document.getElementById('ilExpNow').onclick = () => { exportJSON(); box.remove(); };
    document.getElementById('ilExpLater').onclick = () => {
      try { localStorage.setItem('il_export_snooze', String(Date.now() + 7 * DAY)); } catch (e) {}
      box.remove();
    };
  } catch (e) {}
}
