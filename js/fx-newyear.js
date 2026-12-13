// =============================================
// INFINITY LOOP — FX-NEWYEAR.JS
// Анімація теми «Новий рік»: сніг, гірлянда, відлік до Нового року, салют.
// Працює лише коли активна тема newyear; вимикається в Налаштуваннях → Теми.
// =============================================
'use strict';
(function () {
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var COLORS = ['#ff4d4d', '#ffd23d', '#3ddc7a', '#4da6ff', '#ff7bd5'];
  var snow = null, snowCtx = null, flakes = [], snowRAF = 0, snowLast = 0;
  var garland = null, pill = null, pillTimer = 0, lastGreet = null;
  var fw = null, fwCtx = null, fwRAF = 0, rockets = [], sparks = [];
  var resizeT = 0;

  // Явний вибір користувача (галочка в Налаштуваннях) головніший за системне «зменшити рух»
  function fxPref() { try { return localStorage.getItem('il_fx'); } catch (e) { return null; } }
  function fxOn() { var v = fxPref(); if (v === 'on') return true; if (v === 'off') return false; return !reduced; }
  function themeOn() { return document.body.classList.contains('theme-newyear'); }
  function light() { return document.body.classList.contains('light-mode'); }

  function injectStyle() {
    if (document.getElementById('nyStyle')) return;
    var st = document.createElement('style');
    st.id = 'nyStyle';
    st.textContent =
      '@keyframes nyTw{0%,100%{opacity:1;filter:drop-shadow(0 0 5px currentColor)}50%{opacity:.4;filter:drop-shadow(0 0 1px currentColor)}}' +
      '.ny-bulb{animation:nyTw 2.4s ease-in-out infinite}' +
      '#nyGarland{position:fixed;left:0;top:0;width:100%;height:46px;pointer-events:none;z-index:1002}' +
      '#nySnow,#nyFw{position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none}' +
      '#nySnow{z-index:1001}#nyFw{z-index:1003}' +
      '#nyPill{position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:1004;cursor:pointer;user-select:none;' +
      'padding:3px 12px;border-radius:999px;font-size:11px;letter-spacing:.3px;white-space:nowrap;' +
      'background:rgba(20,6,6,.78);color:#ffe08a;border:1px solid rgba(255,200,61,.5);backdrop-filter:blur(4px);' +
      'box-shadow:0 0 10px rgba(255,200,61,.25)}' +
      '#nyPill:hover{background:rgba(60,14,14,.9)}' +
      '@media(max-width:900px){#nyPill{bottom:76px}}' +
      '@media(max-width:600px){#nyPill{font-size:10px;padding:2px 9px}}' +
      '';
    document.head.appendChild(st);
  }

  // ─── СНІГ ───
  function sizeCanvas(c) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(innerWidth * dpr); c.height = Math.round(innerHeight * dpr);
    var ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }
  function initFlakes() {
    var n = Math.max(40, Math.min(140, Math.round(innerWidth * innerHeight / 16000)));
    flakes = [];
    for (var i = 0; i < n; i++) flakes.push({
      x: Math.random() * innerWidth, y: Math.random() * innerHeight,
      r: 1 + Math.random() * 2.6, vy: 18 + Math.random() * 38, ph: Math.random() * 6.28, sw: 0.4 + Math.random() * 0.9
    });
  }
  function snowFrame(ts) {
    if (!snow) return;
    var dt = Math.min(0.05, (ts - snowLast) / 1000 || 0.016); snowLast = ts;
    var W = innerWidth, H = innerHeight;
    snowCtx.clearRect(0, 0, W, H);
    snowCtx.fillStyle = light() ? 'rgba(120,150,190,0.85)' : 'rgba(255,255,255,0.85)';
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.ph += dt * f.sw; f.y += f.vy * dt; f.x += Math.sin(f.ph) * 14 * dt;
      if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; }
      if (f.x > W + 5) f.x = -5; else if (f.x < -5) f.x = W + 5;
      snowCtx.globalAlpha = 0.35 + f.r / 5;
      snowCtx.beginPath(); snowCtx.arc(f.x, f.y, f.r, 0, 6.2832); snowCtx.fill();
    }
    snowRAF = requestAnimationFrame(snowFrame);
  }
  function startSnow() {
    if (snow) return;
    snow = document.createElement('canvas'); snow.id = 'nySnow';
    document.body.appendChild(snow);
    snowCtx = sizeCanvas(snow); initFlakes(); snowLast = performance.now();
    snowRAF = requestAnimationFrame(snowFrame);
  }
  function stopSnow() {
    cancelAnimationFrame(snowRAF);
    if (snow) snow.remove();
    snow = null; snowCtx = null; flakes = [];
  }

  // ─── ГІРЛЯНДА ───
  function buildGarland() {
    if (!garland) return;
    var W = innerWidth, seg = Math.max(2, Math.round(W / 230)), segW = W / seg, sag = 17;
    var NS = 'http://www.w3.org/2000/svg', svg = '';
    var bulbs = '', ci = 0;
    for (var s = 0; s < seg; s++) {
      var x0 = s * segW, x1 = x0 + segW, cx = x0 + segW / 2;
      svg += '<path d="M' + x0 + ' 0 Q' + cx + ' ' + (sag * 2) + ' ' + x1 + ' 0" fill="none" stroke="#14301c" stroke-width="2.2"/>';
      var count = Math.max(4, Math.round(segW / 34));
      for (var k = 1; k <= count; k++) {
        var t = k / (count + 1), u = 1 - t;
        var bx = u * u * x0 + 2 * u * t * cx + t * t * x1;
        var by = 2 * u * t * (sag * 2);
        var col = COLORS[ci++ % COLORS.length];
        var delay = -(Math.random() * 2.4).toFixed(2);
        bulbs += '<g><line x1="' + bx.toFixed(1) + '" y1="' + by.toFixed(1) + '" x2="' + bx.toFixed(1) + '" y2="' + (by + 5).toFixed(1) + '" stroke="#14301c" stroke-width="1.6"/>' +
          '<ellipse class="ny-bulb" cx="' + bx.toFixed(1) + '" cy="' + (by + 9.5).toFixed(1) + '" rx="3.6" ry="5" style="color:' + col + ';fill:' + col + ';animation-delay:' + delay + 's;animation-duration:' + (1.8 + Math.random() * 1.6).toFixed(2) + 's"/></g>';
      }
    }
    garland.innerHTML = '<svg width="' + W + '" height="46" viewBox="0 0 ' + W + ' 46" xmlns="' + NS + '">' + svg + bulbs + '</svg>';
  }
  function startGarland() {
    if (garland) return;
    garland = document.createElement('div'); garland.id = 'nyGarland';
    document.body.appendChild(garland); buildGarland();
  }
  function stopGarland() { if (garland) garland.remove(); garland = null; }

  // ─── ВІДЛІК ───
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function pillText() {
    var now = new Date(), m = now.getMonth(), d = now.getDate();
    if (m === 0 && d <= 5) return { greet: true, text: '🎆 З Новим ' + now.getFullYear() + ' роком!' };
    var ms = new Date(now.getFullYear() + 1, 0, 1) - now;
    var days = Math.floor(ms / 86400000), h = Math.floor(ms / 3600000) % 24, mi = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60;
    var narrow = innerWidth <= 600;
    var txt = days > 0 ? days + ' д ' + h + ' г ' + (narrow ? '' : mi + ' хв')
                       : pad(h) + ':' + pad(mi) + ':' + pad(sec);
    return { greet: false, text: '🎄 До Нового року: ' + txt.trim() };
  }
  function tickPill() {
    if (!pill) return;
    var p = pillText();
    pill.textContent = p.text;
    if (lastGreet === false && p.greet === true && fxOn()) fireworks(16000);   // північ: салют
    lastGreet = p.greet;
  }
  function startPill() {
    if (pill) return;
    pill = document.createElement('div'); pill.id = 'nyPill';
    pill.title = 'Натисни: салют!';
    pill.onclick = function () { fireworks(7000); };
    document.body.appendChild(pill);
    lastGreet = null; tickPill();
    pillTimer = setInterval(tickPill, 1000);
  }
  function stopPill() { clearInterval(pillTimer); if (pill) pill.remove(); pill = null; }

  // ─── САЛЮТ ───
  function fwFrame(ts) {
    if (!fw) return;
    var W = innerWidth, H = innerHeight;
    fwCtx.clearRect(0, 0, W, H);
    var dt = 1 / 60, i;
    for (i = rockets.length - 1; i >= 0; i--) {
      var r = rockets[i];
      r.y -= r.vy * dt; r.vy *= 0.992;
      fwCtx.globalAlpha = 1; fwCtx.fillStyle = '#fff';
      fwCtx.beginPath(); fwCtx.arc(r.x, r.y, 2, 0, 6.2832); fwCtx.fill();
      if (r.y <= r.ty) { burst(r.x, r.y, r.c); rockets.splice(i, 1); }
    }
    for (i = sparks.length - 1; i >= 0; i--) {
      var p = sparks[i];
      p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.045; p.x += p.vx; p.y += p.vy; p.life -= 0.014;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      fwCtx.globalAlpha = Math.max(0, p.life); fwCtx.fillStyle = p.c;
      fwCtx.beginPath(); fwCtx.arc(p.x, p.y, 2, 0, 6.2832); fwCtx.fill();
    }
    if (rockets.length || sparks.length || fwActive) fwRAF = requestAnimationFrame(fwFrame);
    else { fw.remove(); fw = null; fwCtx = null; }
  }
  var fwActive = false;
  function burst(x, y, c) {
    var n = 70, cols = [c, '#fff', COLORS[Math.floor(Math.random() * COLORS.length)]];
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.2832, sp = 1 + Math.random() * 4.2;
      sparks.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.8 + Math.random() * 0.5, c: cols[i % 3] });
    }
  }
  function fireworks(ms) {
    if (!themeOn()) return;
    if (!fw) {
      fw = document.createElement('canvas'); fw.id = 'nyFw';
      document.body.appendChild(fw); fwCtx = sizeCanvas(fw);
    }
    fwActive = true;
    var count = Math.round(ms / 650);
    for (var i = 0; i < count; i++) {
      setTimeout(function () {
        if (!fw) return;
        rockets.push({ x: innerWidth * (0.1 + Math.random() * 0.8), y: innerHeight, ty: innerHeight * (0.12 + Math.random() * 0.4),
                       vy: 420 + Math.random() * 160, c: COLORS[Math.floor(Math.random() * COLORS.length)] });
      }, i * (ms / count));
    }
    setTimeout(function () { fwActive = false; }, ms);
    cancelAnimationFrame(fwRAF); fwRAF = requestAnimationFrame(fwFrame);
  }

  // ─── КЕРУВАННЯ ───
  window.nyFxSync = function () {
    injectStyle();
    var on = themeOn();
    if (on) startPill(); else stopPill();
    if (on && fxOn()) { startSnow(); startGarland(); }
    else { stopSnow(); stopGarland(); }
    nyFxUiSync();
  };
  window.nyFxToggle = function (checked) {
    try { localStorage.setItem('il_fx', checked ? 'on' : 'off'); } catch (e) {}
    nyFxSync();
  };
  window.nyFxUiSync = function () {
    var cb = document.getElementById('fxToggle');
    if (cb) cb.checked = fxOn();
    var note = document.getElementById('fxNote');
    if (note) note.textContent = (reduced && fxPref() === null)
      ? 'Система просить зменшити рух (Windows → «Ефекти анімації» вимкнено), тому анімацію вимкнено автоматично. Постав галочку, щоб увімкнути.'
      : (themeOn() ? '' : 'Анімація працює лише коли активна тема «Новий рік».');
  };
  window.addEventListener('resize', function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      if (snow) { snowCtx = sizeCanvas(snow); initFlakes(); }
      if (garland) buildGarland();
      if (fw) fwCtx = sizeCanvas(fw);
    }, 200);
  });
  document.addEventListener('DOMContentLoaded', function () { nyFxSync(); });
})();
