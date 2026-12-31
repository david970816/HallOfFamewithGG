// 은퇴식 · 영구결번식 (2026-12-31 사용자 요청: 앱의 행사를 웹 그림과 캐릭터로)
//   Bye.show({ k: 'CR' 은퇴식 | 'CN' 영구결번식, name, num, team, color, seed 얼굴, line 기록 한 줄, npc 다른 선수면 1, old: [{ num, name }] 먼저 걸린 번호, next 닫은 뒤 할 일 })
//   그림은 우승 장면(ui.js drawChamp)과 같은 132×88 도트. 글자와 얼굴이 뭉개지지 않게 캔버스만 4배로 그린다
(function () {
  'use strict';
  const W = 132, H = 88, Z = 4, DK = '#1b1b1b', WH = '#f4f1ea', G1 = '#f5c542';
  const SK = ['#f1c9a5', '#e0ac85', '#c98e64', '#a86f4c'], HR = ['#1b1b1b', '#3b2618', '#5a3a22'];
  const DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cl = p => Math.max(0, Math.min(1, p)), ez = p => { p = cl(p); return p * p * (3 - 2 * p); };
  const hex = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#1f3a68', rgb = c => { const n = parseInt(hex(c).slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
  const dark = c => `rgb(${rgb(c).map(v => v * 0.7 | 0).join(',')})`, light = c => { const [r, g, b] = rgb(c); return r * 0.3 + g * 0.59 + b * 0.11 > 165; };
  let cb = null;
  function faceOf(o) {   // 전광판에 나오는 얼굴: 선수 화면과 같은 초상화
    const cv = document.createElement('canvas'); if (o.npc) cv.className = 'x-av'; cv.width = cv.height = 16; try { GG.drawAvatar(cv, o.seed || 1, hex(o.color)); } catch (e) { return null; } return cv;
  }
  function draw(c, t, o, face) {
    const TC = hex(o.color), D = dark(TC), num = String(o.num == null ? '' : o.num), CN = o.k === 'CN';
    let ox = 0, oy = 0; const rect = (x, y, w, h, f) => { c.fillStyle = f; c.fillRect(Math.round(x + ox), Math.round(y + oy), w, h); };
    const digits = (n, x, y, s, f) => { x -= (n.length * 4 - 1) * s / 2; for (const d of n) { const m = DIG[+d] || ''; for (let i = 0; i < 15; i++) if (m[i] === '1') rect(x + (i % 3) * s, y + Math.floor(i / 3) * s, s, s, f); x += 4 * s; } };
    const text = (s, x, y, px, f, max) => { c.fillStyle = f; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 ${px}px sans-serif`; c.fillText(s, x + ox, y + oy, max || 40); };
    // 사람 (정면). a: '' · clap 박수 · wave 한 팔 · up 두 팔 위 · hold 꽃다발. bow: 고개를 숙인 만큼
    const man = (x, y, f) => {
      x = Math.round(x); y = Math.round(y); const run = f.run ? Math.floor(t * 8 + x) % 2 : -1, b = f.bow || 0, a = f.a || '', TP = f.color || TC;
      rect(x - 5, y - 1, 11, 2, 'rgba(20,40,20,.28)');
      rect(x - 3, y - 6, 3, run === 1 ? 5 : 6, '#e4dfd2'); rect(x + 1, y - 6, 3, run === 0 ? 5 : 6, '#e4dfd2'); rect(x - 3, y - (run === 1 ? 2 : 1), 3, 1, DK); rect(x + 1, y - (run === 0 ? 2 : 1), 3, 1, DK);
      rect(x - 4, y - 14, 9, 8, WH); rect(x - 4, y - 7, 9, 1, DK); rect(x, y - 14, 1, 7, TP); rect(x + 2, y - 12, 2, 1, TP); rect(x + 2, y - 10, 2, 1, TP);
      const down = (X) => { rect(X, y - 14, 2, 4, WH); rect(X, y - 10, 2, 3, f.skin); }, high = X => { rect(X, y - 18, 2, 6, WH); rect(X, y - 18, 2, 1, TP); rect(X, y - 22, 2, 4, f.skin); };
      if (a === 'clap') { const g = Math.floor(t * 7 + x * 0.7) % 2; rect(x - 6, y - 14, 2, 4, WH); rect(x + 5, y - 14, 2, 4, WH); rect(x - 5, y - 11, 2 + g, 2, f.skin); rect(x + 4 - g, y - 11, 2 + g, 2, f.skin); if (g) rect(x - 1, y - 12, 3, 3, f.skin); }
      else if (a === 'up') { high(x - 6); high(x + 5); }
      else if (a === 'wave') { down(x - 6); const s = Math.floor(t * 4) % 2; high(x + 5 + s); }
      else if (a === 'hold') { rect(x - 6, y - 14, 2, 4, WH); rect(x + 5, y - 14, 2, 4, WH); rect(x - 5, y - 11, 3, 2, f.skin); if (f.w) { const s = Math.floor(t * 4) % 2; rect(x + 5, y - 14, 2, 4, '#3f9151'); high(x + 5 + s); } else rect(x + 3, y - 11, 3, 2, f.skin); }
      else { down(x - 6); down(x + 5); }
      const h = y + b;   // 얼굴
      rect(x - 3, h - 20, 7, 6, f.skin); rect(x - 3, h - 19, 1, 2, f.hair); rect(x + 3, h - 19, 1, 2, f.hair); rect(x - 3, h - 23, 7, 3 + (b > 1 ? 2 : 0), TP); rect(x - 2, h - 24, 5, 1, TP); rect(x - 4, h - 20 + (b > 1 ? 2 : 0), 9, 1, dark(TP)); rect(x, h - 22, 1, 1, '#ffffff');
      if (b <= 1) { rect(x - 1, h - 18, 1, 1, DK); rect(x + 2, h - 18, 1, 1, DK); rect(x, h - 16, 2, 1, '#9b4a3a'); }
      if (a === 'hold' || f.fl) flowers(x - (f.w ? 2 : 0), y - 13);
    };
    const flowers = (x, y) => { rect(x - 2, y + 2, 5, 5, '#f7f0e4'); rect(x - 1, y + 7, 3, 1, '#c98e64'); for (const [i, j, f] of [[-3, 0, '#ff8fa8'], [-1, -1, '#ffffff'], [1, 0, '#ff6b7f'], [3, 0, '#ffd166'], [-2, 1, '#ffd166'], [0, 1, '#ff8fa8'], [2, 1, '#ffffff']]) rect(x + i, y + j, 2, 2, f); rect(x - 3, y + 2, 1, 1, '#3f9151'); rect(x + 3, y + 2, 1, 1, '#3f9151'); };
    const crowd = (y0, rows, all) => { const CR = [TC, '#e8e2d0', '#c98e64', '#8fb3ff', '#f1c9a5', TC]; for (let r = 0; r < rows; r++) for (let x = r % 2; x < W; x += 3) { const n = (x * 7 + r * 13) % 17, up = Math.sin(t * 5 - x * 0.12 + r) > 0.5 ? 1 : 0; if (n < 14) { rect(x, y0 + r * 3 - up, 2, 2, CR[n % 6]); if (all && n % 5 === 0) rect(x + (up ? 1 : 0), y0 - 2 + r * 3 - up, 2, 1, TC); } } };
    const petals = (t0, y0) => { if (t < t0) return; for (let i = 0; i < 40; i++) { const sp = 9 + (i * 7) % 9, d = (t - t0) * sp - (i * 23) % 95; if (d < 0) continue; rect((i * 29 + Math.sin(t * 1.6 + i) * 5 + W) % W, y0 + d % (H + 6) - 4, i % 3 ? 1 : 2, 1, ['#ffb3c1', '#ffffff', G1, TC, '#ff8fa8'][i % 5]); } };
    let s = ((o.seed || 1) * 9301 + 49297) % 233280; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280, my = SK[Math.floor(rnd() * 4)], mh = HR[Math.floor(rnd() * 3)];
    c.clearRect(0, 0, W, H);
    const pan = CN ? ez((t - 2.8) / 1.5) : 0;
    if (pan < 1) {   // 그라운드
      oy = Math.round(pan * H);
      rect(0, 0, W, H, '#141d38'); rect(0, 12, W, 12, '#1c2850'); for (const [x, y] of [[9, 4], [31, 8], [98, 7], [104, 3], [125, 12]]) if (Math.floor(t * 2 + x) % 5) rect(x, y, 1, 1, '#cfd8ff');
      for (const x of [16, 110]) { rect(x + 2, 10, 2, 16, '#5b6b8c'); rect(x - 2, 5, 10, 5, '#3d4a66'); for (let i = 0; i < 4; i++) { const X = x - 1 + i * 2 + (i > 1 ? 1 : 0); rect(X, 6, 1, 1, '#fff8d8'); rect(X, 8, 1, 1, '#fff8d8'); } }
      rect(0, 24, W, 18, '#252d45'); crowd(27, 5, 1);
      for (let i = 0; i < 2; i++) { const q = Math.floor(t * 5) * 37 + i * 53; rect(q % W, 27 + q % 13, 2, 2, '#ffffff'); }
      // 전광판: 얼굴 · 번호
      rect(47, 22, 2, 8, '#3d4a66'); rect(83, 22, 2, 8, '#3d4a66'); rect(38, 1, 56, 24, '#0b1020'); rect(39, 2, 54, 22, TC); rect(40, 3, 52, 20, '#0e1630');
      if (face) { rect(41, 4, 18, 18, '#b9cfe6'); c.imageSmoothingEnabled = face.width > 16; c.drawImage(face, 41 + ox, 4 + oy, 18, 18); } digits(num, 76, 5, 2, '#ffffff'); text(CN ? '영구결번' : '고마워요', 76, 19.5, 5.2, G1, 30);
      rect(0, 41, W, 6, '#1f5a3a'); rect(0, 41, W, 1, '#f2c94c'); rect(0, 47, W, H - 47, '#3f9151'); for (let x = 0; x < W; x += 16) rect(x, 47, 8, H - 47, '#388549');
      for (let i = 0; i < 9; i++) { const k = Math.max(0, 7 - i * 2); rect(34 + k, 78 + i, 65 - k * 2, 1, i % 4 === 3 ? '#b98350' : '#c9915a'); }
      const T0 = CN ? 9 : t;   // 영구결번식은 동료들이 다 모인 데서 시작한다
      const mate = (i, x, y, late) => { const sd = x < 66 ? -1 : 1, p = cl((T0 - 0.5 - late) / 1.5); man(x + sd * (1 - p) * 70, y, { skin: SK[(i * 3 + 1) % 4], hair: HR[i % 3], run: p < 1, a: p < 1 ? '' : 'clap' }); };
      [[10, 66], [25, 65], [40, 64], [92, 64], [107, 65], [122, 66]].forEach(([x, y], i) => mate(i, x, y, 0.1 * i)); [[17, 80], [33, 79], [99, 79]].forEach(([x, y], i) => mate(i + 6, x, y, 0.2 + 0.1 * i));
      if (CN) {
        man(66, 84, { skin: my, hair: mh, a: 'up' }); rect(56, 45, 21, 18, '#8a5a2b'); rect(57, 46, 19, 16, '#f8f5ec'); rect(59, 47, 15, 14, TC); rect(57, 49, 3, 4, TC); rect(73, 49, 3, 4, TC); digits(num, 66.5, 50, num.length > 2 ? 1 : 1.5, light(TC) ? DK : '#ffffff');   // 번호 액자
      } else {
        const go = cl((t - 3) / 1.1), back = cl((t - 4.9) / 1.1), gx = 116 - 33 * go + 33 * back, got = t > 4.4, bw = t > 6 && t < 7.6 ? Math.min(3, Math.floor(Math.min(t - 6, 7.6 - t) / 0.09)) : 0, late = t > 8.2;
        man(66, 84, { skin: my, hair: mh, a: got ? 'hold' : t < 2.6 ? 'wave' : '', bow: bw, w: late });
        if (T0 > 0.9) { const p = cl((t - 0.9) / 1.4); man(gx + (1 - p) * 60, 80, { skin: SK[1], hair: HR[0], run: p < 1 || (go > 0 && go < 1) || (back > 0 && back < 1), fl: !got && t > 2.6, a: got && back >= 1 || t < 2.6 && p >= 1 ? 'clap' : '' }); }
        petals(7.2, 0);
      }
    }
    if (pan > 0) {   // 관중석 맨 위 벽
      oy = Math.round(pan * H) - H; const u = ez((t - 5) / 0.8);
      rect(0, 0, W, H, '#141d38'); for (const [x, y] of [[8, 3], [29, 6], [50, 2], [79, 5], [101, 3], [123, 6]]) if (Math.floor(t * 2 + x) % 5) rect(x, y, 1, 1, '#cfd8ff');
      rect(0, 10, W, 62, '#27304c'); rect(0, 10, W, 2, '#3d4a66'); rect(0, 12, W, 1, TC); for (let x = 0; x < W; x += 22) rect(x, 13, 1, 59, '#222a43'); rect(0, 70, W, 2, '#1a2036');
      const mx = (o.old || []).length ? 72 : 66, flag = (n, nm, x, w, h, sc, un) => { const L = Math.round(x - w / 2), hh = Math.max(1, Math.round(h * un)), cc = light(TC) ? DK : '#ffffff'; rect(L - 1, 16, w + 2, 2, '#c9a94a'); c.save(); c.beginPath(); c.rect(L, 18 + oy, w, hh); c.clip(); rect(L, 18, w, h, G1); rect(L + 1, 18, w - 2, h - 1, TC); digits(n, x, 18 + Math.round(h * 0.14), sc, cc); text(nm, x, 18 + h * 0.86, w > 24 ? 6 : 4.4, cc, w - 4); c.restore(); if (un < 1 && un > 0) rect(L - 1, 18 + hh, w + 2, 2, dark(TC)); };
      (o.old || []).slice(-3).forEach((e, i) => flag(String(e.num), e.name, [16, 37, 116][i], 18, 30, 2, 1));
      if (u > 0) { if (u >= 1) for (let i = 0; i < 14; i++) { const a = i * Math.PI / 7 + t * 0.25; for (let r = 30; r < 36; r += 2) rect(mx + Math.cos(a) * r, 42 + Math.sin(a) * r * 0.85, 1, 1, '#ffe48a'); } flag(num, o.name, mx, 42, 46, num.length > 2 ? 3 : 4, u); }
      crowd(74, 5, 1); if (u >= 1) for (let i = 0; i < 3; i++) { const q = Math.floor(t * 6) * 37 + i * 53; rect(q % W, 74 + q % 13, 2, 2, '#ffffff'); } petals(5.8, 0);
    }
  }
  function show(o) {
    cb = o.next || null; const GGx = window.GG, CN = o.k === 'CN', face = faceOf(o), T = esc(o.team), nm = esc(o.name), n = esc(o.num); GGx.App.troView = GGx.App.view;
    GGx.$modal.innerHTML = `<div class="tro-overlay bye${CN ? ' cn' : ''}" data-act="bye-ok"><div class="tro-box"><canvas class="tro-scene" width="${W * Z}" height="${H * Z}" role="img" aria-label="${CN ? `홈구장 벽에 걸리는 등번호 ${n}` : '동료들의 박수를 받으며 인사하는 선수'}"></canvas>
      <div class="hof-kicker">${CN ? 'RETIRED NUMBER' : 'FAREWELL'}</div><div class="tro-big">${CN ? '영구결번식' : '은퇴식'}</div><div class="tro-sub">${T}${T ? ' · ' : ''}${n}번 ${nm}</div>
      ${o.line ? `<div class="bye-ln">${esc(o.line)}</div>` : ''}<div class="tro-msg">${CN ? `이제 ${T}의 ${n}번은 누구도 달 수 없다.` : `${nm}, 박수 속에 유니폼을 벗는다.`}</div><button class="btn go" data-act="bye-ok">계속</button></div></div>`;
    const cv = GGx.$modal.querySelector('.tro-scene'), c = cv.getContext('2d'); c.scale(Z, Z);
    if (o._t != null || window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(c, o._t != null ? o._t : 9, o, face); return; }
    const t0 = performance.now(), tick = now => { if (!cv.isConnected) return; draw(c, Math.max(0, (now - t0) / 1000), o, face); requestAnimationFrame(tick); }; tick(t0);
  }
  function ok(e) { if (e.target.closest('.tro-box') && !e.target.closest('.btn')) return; const f = cb; cb = null; GG.$modal.innerHTML = ''; GG.App.troView = null; if (f) f(); }
  // 기록 한 줄
  const line = (n, b, p, pit) => [n && `${n}시즌`].concat(pit ? [p.W && `${p.W}승`, p.SV && `${p.SV}세이브`, p.K && `${p.K.toLocaleString()}탈삼진`] : [b.H && `${b.H.toLocaleString()}안타`, b.HR && `${b.HR}홈런`]).filter(Boolean).join(' · ');
  window.Bye = { show, ok, line, on: () => !!document.querySelector('#modal-root .bye') };
})();
