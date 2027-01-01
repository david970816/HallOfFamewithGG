// 골글 들고 명전으로 — 화면
(function () {
  'use strict';
  const $app = document.getElementById('app');
  const $modal = document.getElementById('modal-root');
  const VER = GAME_DATA.version;
  const KEY_SAVE = 'dugout_save_' + VER, KEY_REC = 'dugout_records', KEY_DEV = 'dugout_dev', KEY_BENCH = 'dugout_bench2_' + VER;   // 2026-12-22: 시작 능력치·성장 공식이 바뀌어 비교 분포를 새로 만든다
  // 39차: 역대 최고점수 TOP 50 → 52차: 역대 TOP 20 + 시즌 TOP 50 (ALL_MAX·SEASON_MAX)

  // ---------- 저장 압축 (빌드 128 사용자 요청) ----------
  //   LZ77 + 허프만. 저장은 한 글자에 15비트씩 담는다 (아이폰은 글자마다 2바이트로 센다). 풀어서 원본과 똑같을 때만 바꿔 쓴다
  const Pk = (() => {
    const TAG = '\u0001GZ1', NL = 256 + 26, ND = 44, BLK = 32768, HB = 16;
    const sym = v => { if (v < 4) return v; const k = 31 - Math.clz32(v); return 2 * k + ((v >> (k - 1)) & 1); };   // 큰 수는 자리수 + 나머지 비트
    const xb = s => s < 4 ? 0 : (s >> 1) - 1, base = s => s < 4 ? s : (2 + (s & 1)) << ((s >> 1) - 1);
    function lens(F) {   // 허프만 부호 길이 (15비트까지)
      const n = F.length, L = new Uint8Array(n); let f = F;
      for (; ;) {
        const A = []; for (let i = 0; i < n; i++) if (f[i]) A.push([f[i], i]); if (!A.length) return L; if (A.length === 1) { L[A[0][1]] = 1; return L; } A.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const m = A.length, W = A.map(a => a[0]), P = new Int32Array(2 * m - 1); let i = 0, j = m; const take = () => i < m && (j >= W.length || W[i] <= W[j]) ? i++ : j++;
        for (let q = m; q < 2 * m - 1; q++) { const a = take(), b = take(); P[a] = q; P[b] = q; W.push(W[a] + W[b]); }
        const D = new Uint8Array(2 * m - 1); let mx = 0; for (let q = 2 * m - 3; q >= 0; q--) { D[q] = D[P[q]] + 1; if (q < m && D[q] > mx) mx = D[q]; }
        if (mx <= 15) { for (let q = 0; q < m; q++) L[A[q][1]] = D[q]; return L; } f = Array.from(f, x => x ? (x >> 2) + 1 : 0);
      }
    }
    function codes(L) { const N = new Uint16Array(17), C = new Uint16Array(L.length); for (const l of L) if (l) N[l + 1]++; for (let i = 1; i < 17; i++) N[i] = (N[i] + N[i - 1]) << (i > 1 ? 1 : 0); let c = 0; const K = new Uint16Array(16), cnt = new Uint16Array(16); for (const l of L) if (l) cnt[l]++; for (let i = 1; i < 16; i++) { c = (c + cnt[i - 1]) << 1; K[i] = c; } for (let i = 0; i < L.length; i++) if (L[i]) C[i] = K[L[i]]++; return C; }
    const sum = B => { let a = 1, b = 0; for (let i = 0; i < B.length;) { const e = Math.min(B.length, i + 3800); for (; i < e; i++) { a += B[i]; b += a; } a %= 32749; b %= 32749; } return [a, b]; };
    function enc(s) {
      const B = new TextEncoder().encode(s), n = B.length, H = new Int32Array(1 << HB).fill(-1), Pv = new Int32Array(n), O = new Uint16Array(n + 4096); let on = 0, acc = 0, nb = 0;
      const w = (v, c) => { if (c > 15) { w(v >>> 15, c - 15); v &= 32767; c = 15; } acc = (acc << c) | v; nb += c; if (nb >= 15) { nb -= 15; O[on++] = (acc >>> nb) + 32; acc &= (1 << nb) - 1; } };
      const h = i => (Math.imul(B[i] | B[i + 1] << 8 | B[i + 2] << 16 | B[i + 3] << 24, 0x9E3779B1) >>> (32 - HB));
      const [c1, c2] = sum(B); w(n >>> 15, 15); w(n & 32767, 15); w(c1, 15); w(c2, 15);
      const TL = new Uint16Array(BLK), TD = new Int32Array(BLK); let tn = 0; let bl = 0;
      const find = i => { bl = 0; let bd = 0, q = H[h(i)], k = 12; const mx = Math.min(n - i, 8000); while (q >= 0 && k-- > 0) { if (!bl || B[q + bl] === B[i + bl]) { let l = 0; while (l < mx && B[q + l] === B[i + l]) l++; if (l > bl) { bl = l; bd = i - q; if (l >= 128 || l === mx) break; } } q = Pv[q]; } if (bl < 4 || (bl === 4 && bd > 65536)) bl = 0; return bd; };
      const ins = i => { const x = h(i); Pv[i] = H[x]; H[x] = i; };
      const flush = () => {
        const FL = new Uint32Array(NL), FD = new Uint32Array(ND); for (let i = 0; i < tn; i++) if (TD[i]) { FL[256 + sym(TL[i])]++; FD[sym(TD[i] - 1)]++; } else FL[TL[i]]++;
        const LL = lens(FL), LD = lens(FD), CL = codes(LL), CD = codes(LD); w(tn, 16); for (const l of LL) w(l, 4); for (const l of LD) w(l, 4);
        for (let i = 0; i < tn; i++) if (TD[i]) { let v = TL[i], x = sym(v); w(CL[256 + x], LL[256 + x]); if (xb(x)) w(v - base(x), xb(x)); v = TD[i] - 1; x = sym(v); w(CD[x], LD[x]); if (xb(x)) w(v - base(x), xb(x)); } else w(CL[TL[i]], LL[TL[i]]); tn = 0;
      };
      let i = 0; while (i < n) {
        if (on > O.length - 70000 && on + 70000 > n) return null;   // 줄지 않는 글
        if (i + 4 > n) { TL[tn] = B[i++]; TD[tn++] = 0; } else {
          let d = find(i), l = bl; ins(i); if (l && l < 32 && i + 5 <= n) { const d2 = find(i + 1); if (bl > l + 1) { TL[tn] = B[i++]; TD[tn++] = 0; if (tn === BLK) flush(); d = d2; l = bl; ins(i); } }
          if (l) { TL[tn] = l - 4; TD[tn++] = d; const e = Math.min(i + l, n - 3); for (let q = i + 1; q < e; q++) ins(q); i += l; } else { TL[tn] = B[i++]; TD[tn++] = 0; }
        }
        if (tn === BLK) flush();
      }
      if (tn) flush(); if (nb) O[on++] = ((acc << (15 - nb)) & 32767) + 32;
      const R = [TAG]; for (let q = 0; q < on; q += 8192) R.push(String.fromCharCode.apply(null, O.subarray(q, Math.min(on, q + 8192)))); return R.join('');
    }
    function dec(s) {
      let p = TAG.length, acc = 0, nb = 0; const r = c => { if (c > 15) { const a = r(c - 15); return a * 32768 + r(15); } while (nb < c) { acc = ((acc & ((1 << nb) - 1)) << 15) | (p < s.length ? s.charCodeAt(p) - 32 : 0); p++; nb += 15; } nb -= c; return (acc >>> nb) & ((1 << c) - 1); };
      const tab = L => { const T = new Uint16Array(32768), C = codes(L); for (let i = 0; i < L.length; i++) if (L[i]) { const a = C[i] << (15 - L[i]); T.fill(i, a, a + (1 << (15 - L[i]))); } return T; };
      const n = r(15) * 32768 + r(15), c1 = r(15), c2 = r(15), B = new Uint8Array(n); let o = 0;
      while (o < n) {
        if (p > s.length + 2) throw new Error('저장이 잘렸다'); const t = r(16), LL = new Uint8Array(NL), LD = new Uint8Array(ND); for (let i = 0; i < NL; i++) LL[i] = r(4); for (let i = 0; i < ND; i++) LD[i] = r(4); const A = tab(LL), D = tab(LD), g = (T, L) => { const x = T[r(15)]; nb += 15 - L[x]; return x; };
        if (!t) throw new Error('저장이 깨졌다');
        for (let i = 0; i < t; i++) { let x = g(A, LL); if (x < 256) { B[o++] = x; continue; } x -= 256; const l = base(x) + r(xb(x)) + 4; x = g(D, LD); const d = base(x) + r(xb(x)) + 1; if (d > o || o + l > n) throw new Error('저장이 깨졌다'); for (let q = 0; q < l; q++, o++) B[o] = B[o - d]; }
      }
      const c = sum(B); if (c[0] !== c1 || c[1] !== c2) throw new Error('저장이 깨졌다'); return new TextDecoder('utf-8', { ignoreBOM: true }).decode(B);
    }
    const is = s => typeof s === 'string' && s.startsWith(TAG); return { enc, dec, is };
  })();
  // 진행 저장만 압축한다. 저장할 때는 그대로 쓰고(빠르다), 잠시 손을 멈추면 압축본으로 바꾼다. 자리가 없으면 바로 압축한다
  const PK = { re: /^(dugout_save_|gg_life$|gg_life_v|gg_mgr$|gg_on|gg_ol)/, min: 20000, wait: 1500, t: null, q: new Set(), c: {} };
  function packStr(s) { try { const z = Pk.enc(s); return z && z.length < s.length * 0.8 && Pk.dec(z) === s ? z : null; } catch (e) { console.warn('저장 압축', e); return null; } }
  function packKey(k) { try { const s = localStorage.getItem(k); if (!s || s.length < PK.min || Pk.is(s)) return; const z = packStr(s); if (z) localStorage.setItem(k, z); } catch (e) { /* 그대로 둔다 */ } }
  function packNow(all) { clearTimeout(PK.t); PK.t = null; const Q = new Set(PK.q); PK.q.clear(); if (all) try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (PK.re.test(k)) Q.add(k); } } catch (e) { } Q.forEach(packKey); }
  function packLater(k) { PK.q.add(k); clearTimeout(PK.t); PK.t = setTimeout(() => packNow(), PK.wait); }
  setTimeout(() => packNow(true), 4000);   // 압축하기 전에 만든 저장도 한 번 줄여 둔다
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k); if (v == null) return d; if (!Pk.is(v)) return JSON.parse(v);
        const c = PK.c[k]; if (c && c[0] === v) return JSON.parse(c[1]); const s = Pk.dec(v); PK.c = { [k]: [v, s] }; return JSON.parse(s);
      } catch (e) { return d; }
    },
    set(k, v) {
      const s = JSON.stringify(v), big = s && s.length >= PK.min && PK.re.test(k); let z = null; const put = () => { try { localStorage.setItem(k, z || s); return true; } catch (e) { return false; } };
      if (put()) { if (big) packLater(k); return true; }
      PK.q.delete(k); packNow(true); if (big) z = packStr(s); if (put()) return true;
      // 저장 공간이 꽉 찼을 때: 인생모드 백업본(진행 저장은 그대로)을 지우고 다시 저장한다. 인생모드 자기 저장은 life.js가 따로 처리한다
      try { if (/^gg_life/.test(k) || localStorage.getItem('gg_life_auto') == null) return false; localStorage.removeItem('gg_life_auto'); } catch (e) { return false; }
      return put();
    },
    del(k) { try { localStorage.removeItem(k); } catch (e) { } },
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const KEY_ADMIN = 'dugout_admin2';
  const ADMIN_HASH = 'bd54c316efd8aed7048bfb6d52aa1c5acab855674870e56c896e495be52baeec';
  try { localStorage.removeItem('dugout_admin'); } catch (e) { }
  const sha256 = s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(buf => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join(''));
  const isAdmin = false;
  const App = {
    view: 'home', st: null, admin: isAdmin, dev: isAdmin && !!store.get(KEY_DEV, false), flipped: false, tab: 'career', lgCat: 'HR', res: null, reaction: null,
    create: null,
  };

  // ---------- 저장 ----------
  // 39차: 은퇴해서 기록(카드·점수·업적)을 남긴 커리어는 저장 데이터를 지운다
  function save() { if (!App.st) return; if (App.st.done && App.st._recorded) { store.del(KEY_SAVE); return; } store.set(KEY_SAVE, App.st); }
  function loadSave() { const sv = store.get(KEY_SAVE, null); if (sv && sv.done && sv._recorded) { store.del(KEY_SAVE); return null; } return sv; }

  // ---------- 포맷 ----------
  const r3 = v => Sim.rate3(v);
  const ip = s => Sim.ipTxt(s);
  const f2 = v => (Math.round(v * 100) / 100).toFixed(2);
  const f1 = v => (Math.round(v * 10) / 10).toFixed(1);
  const ALLTEAMS = GAME_DATA.teams.concat(GAME_DATA.npbTeams || [], GAME_DATA.mlbTeams || [], GAME_DATA.univTeams || []);
  const TEAMCOLOR = id => (ALLTEAMS.find(t => t.id === id) || {}).color || '#1f3a68';
  const SCHOOL = { strong: '명문고', mid: '중위권', weak: '약체' };
  const HANDS = [['R', 'R', '우투우타'], ['R', 'L', '우투좌타'], ['L', 'L', '좌투좌타'], ['L', 'R', '좌투우타']];
  function handText(me) { return (me.throws === 'R' ? '우투' : '좌투') + (me.bats === 'R' ? '우타' : me.bats === 'L' ? '좌타' : '양타'); }
  function mainPosText(f, me) { return f.mainPos === 'TW' ? '이도류' : (Sim.POSNAME[f.mainPos] || posText(me)); }
  function posText(me) { return (me.pos === 'RP' && me.flags && me.flags.closer ? '마무리투수' : Sim.posName(me)) + (me.twoWay ? ' · 이도류' : ''); }

  // ---------- 픽셀 아바타 ----------
  function drawAvatar(cv, seed, color) { if (window.DotFace && DotFace(cv, seed, color)) return;
    const N = 16, ctx = cv.getContext('2d');
    cv.width = N; cv.height = N;
    let s = (seed * 9301 + 49297) % 233280; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    const skins = ['#f1c9a5', '#e0ac85', '#c98e64', '#a86f4c'];
    const skin = skins[Math.floor(rnd() * skins.length)], hair = ['#1b1b1b', '#3b2618', '#5a3a22'][Math.floor(rnd() * 3)];
    const px = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); };
    const rect = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    ctx.clearRect(0, 0, N, N);
    // 유니폼
    rect(2, 13, 12, 3, '#f4f1ea'); rect(7, 13, 2, 3, color); rect(2, 13, 1, 3, color); rect(13, 13, 1, 3, color);
    // 목
    rect(6, 12, 4, 1, skin);
    // 얼굴
    rect(4, 6, 8, 6, skin); rect(3, 8, 1, 2, skin); rect(12, 8, 1, 2, skin);
    // 머리카락(옆)
    rect(4, 6, 1, 2, hair); rect(11, 6, 1, 2, hair);
    // 모자
    rect(4, 2, 8, 4, color); rect(5, 1, 6, 1, color); rect(3, 5, 11, 1, color); rect(11, 5, 3, 1, shade(color));
    px(7, 3, '#ffffff'); px(8, 3, '#ffffff');
    // 눈·입
    const eyeY = 8;
    px(6, eyeY, '#1b1b1b'); px(9, eyeY, '#1b1b1b');
    if (rnd() < 0.3) { rect(5, 7, 2, 1, hair); rect(9, 7, 2, 1, hair); }
    rect(7, 10, 2, 1, '#9b4a3a');
    if (rnd() < 0.25) rect(5, 11, 6, 1, hair); // 수염
    if (rnd() < 0.2) { px(5, 9, '#e98a7a'); px(10, 9, '#e98a7a'); }
  }
  // ---------- 홈 화면 픽셀 장면 (투수 → 타자 → 홈런, 하늘의 별) ----------
  const PIX = { H: '#c4352b', S: '#f1c9a5', W: '#f4f1ea', N: '#1f3a68', G: '#7a4a2a', B: '#d9b26b', K: '#1b1b1b' };
  const SPR = {
    pitSet: ['..HHH...', '..HHHH..', '..SSS...', '.WWWW...', 'GWWWW...', '.WWWW...', '..NNN...', '..N.N...', '..N.N...', '.NN.NN..'],
    pitThrow: ['..HHH...', '..HHHH..', '..SSS...', '.WWWWWSS', 'GWWWW...', '..WWW...', '..NNN...', '.N...N..', 'N.....N.', 'N.....N.'],
    batUp: ['.....B..', '.....B..', '..HHHB..', '.HHHH...', '..SSS...', '.WWWW...', 'SWWWW...', '.WWWW...', '..NNN...', '..N.N...', '..N.N...', '.NN.NN..'],
    batSwing: ['........', '........', '..HHH...', '.HHHH...', '..SSS...', 'BBBWWW..', '..WWWWS.', '.WWWW...', '..NNN...', '.N...N..', '.N...N..', 'NN...NN.'],
    catcher: ['.KKK....', 'KKKK....', '.SSS....', 'GWWWW...', '.WWWWW..', '.NN.NN..', 'NN..NN..'],
  };
  const STARS = [[6, 3], [27, 2], [36, 6], [58, 3], [17, 7]];
  function drawSprite(c, rows, x, y, flip) {
    rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[flip ? row.length - 1 - i : i]; if (ch !== '.') { c.fillStyle = PIX[ch]; c.fillRect(x + i, y + j, 1, 1); } } });
  }
  // 66차: 시간대별 하늘 —기기 시각 기준 낮(7~16시) · 저녁(17~19시) · 밤(그 밖). window.__sky 로 미리보기 강제 가능
  const SKY = {
    day: { top: '#6fb6e8', band: '#9fd0f2', pole: '#8a97ad', lamp: '#d8dde6', fence: '#2f7a4c', fenceTop: '#3c8b5a', star: 0 },
    dusk: { top: '#3b3562', band: '#e98a5c', pole: '#6d6a8a', lamp: '#fff3c4', fence: '#28603f', fenceTop: '#34744e', star: 0.5 },
    night: { top: '#16213a', band: '#1d2c4d', pole: '#5b6b8c', lamp: '#fff3c4', fence: '#245a3a', fenceTop: '#2e6b46', star: 1 },
  };
  function skyNow() { if (window.__sky && SKY[window.__sky]) return window.__sky; const h = new Date().getHours(); return h >= 7 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night'; }
  function drawHero(c, f, T) {
    c.clearRect(0, 0, 64, 26);
    const sk = skyNow(), S = SKY[sk]; T = T || 0;
    // 하늘·조명탑·외야 펜스
    c.fillStyle = S.top; c.fillRect(0, 0, 64, 26);
    c.fillStyle = S.band; c.fillRect(0, 10, 64, 8);
    if (sk === 'dusk') { c.fillStyle = '#c0607a'; c.fillRect(0, 8, 64, 2); c.fillStyle = '#f5b26b'; c.fillRect(0, 15, 64, 2); }
    if (sk === 'day') {   // 해 + 천천히 흐르는 구름
      c.fillStyle = '#fff3b0'; c.fillRect(48, 2, 4, 4); c.fillRect(47, 3, 6, 2); c.fillRect(49, 1, 2, 6);
      const cx1 = ((T * 0.12) % 84) - 14, cx2 = ((T * 0.08 + 40) % 84) - 14;
      c.fillStyle = '#ffffff'; [[cx1, 4], [cx2, 8]].forEach(([x, y]) => { x = Math.round(x); c.fillRect(x, y, 8, 2); c.fillRect(x + 2, y - 1, 4, 1); });
    }
    c.fillStyle = S.pole; c.fillRect(2, 4, 1, 14); c.fillRect(61, 4, 1, 14);
    c.fillStyle = S.lamp; c.fillRect(1, 3, 3, 1); c.fillRect(60, 3, 3, 1);
    c.fillStyle = S.fence; c.fillRect(0, 17, 64, 5);
    c.fillStyle = S.fenceTop; c.fillRect(0, 17, 64, 1);
    // 별 (반짝임) — 밤에만, 저녁엔 몇 개만
    if (S.star) STARS.forEach(([x, y], i) => { if (S.star < 1 && i % 2) return; const on = (f + i * 7) % 20 < 14; c.fillStyle = '#d4a52f'; c.fillRect(x, y, 1, 1); if (on) { c.fillRect(x - 1, y, 1, 1); c.fillRect(x + 1, y, 1, 1); c.fillRect(x, y - 1, 1, 1); c.fillRect(x, y + 1, 1, 1); } });
    // 별똥별 — 밤에 약 9초마다 한 번, 왼쪽 위에서 오른쪽 아래로
    if (sk === 'night') { const k = T % 96; if (k < 8) { const sx = 10 + k * 4, sy = 1 + k; c.fillStyle = '#ffffff'; c.fillRect(sx, sy, 1, 1); c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(sx - 1, sy, 1, 1); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(sx - 2, sy - 1, 1, 1); c.fillRect(sx - 3, sy - 1, 1, 1); } }
    // 땅: 잔디·마운드·홈 주변 흙
    c.fillStyle = '#3f8f4f'; c.fillRect(0, 22, 64, 4);
    c.fillStyle = '#4fa35f'; for (let x = 0; x < 64; x += 4) c.fillRect(x + ((x / 4) % 2), 22, 2, 1);
    c.fillStyle = '#c9915a'; c.fillRect(5, 21, 12, 2); c.fillRect(7, 20, 8, 1); c.fillRect(42, 22, 20, 2);
    c.fillStyle = '#ffffff'; c.fillRect(52, 22, 3, 1);   // 홈 플레이트
    // 선수들
    const throwing = f >= 6 && f < 10, swung = f >= 17 && f < 34;
    drawSprite(c, throwing ? SPR.pitThrow : SPR.pitSet, 7, 12);
    drawSprite(c, swung ? SPR.batSwing : SPR.batUp, 46, 10);
    drawSprite(c, SPR.catcher, 56, 15);
    // 공: 투구 (8~16) → 타격 후 하늘로 (17~33)
    let bx = null, by = null;
    if (f >= 8 && f <= 16) { const t = (f - 8) / 8; bx = 15 + (46 - 15) * t; by = 15 + Math.sin(t * Math.PI) * -2 + t * 1; }
    else if (f >= 17 && f <= 33) { const t = (f - 17) / 16; bx = 46 - 40 * t; by = 16 - 22 * Math.sin(t * Math.PI * 0.62) ; }
    if (bx != null && by > -2) { c.fillStyle = '#ffffff'; c.fillRect(Math.round(bx), Math.round(by), 1, 1); c.fillStyle = 'rgba(196,53,43,.7)'; c.fillRect(Math.round(bx) + 1, Math.round(by), 1, 1); }
  }
  function startHero() {
    const cv = document.getElementById('hero-pix');
    if (!cv) return;
    const c = cv.getContext('2d');
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { drawHero(c, 22); return; }
    clearInterval(App._heroT);
    let f = 0, T = 0;
    drawHero(c, f, T);
    App._heroT = setInterval(() => {
      if (App.view !== 'home' || !document.body.contains(cv)) { clearInterval(App._heroT); return; }
      f = (f + 1) % 44; T++; drawHero(c, f, T);
    }, 95);
  }
  // 65차: 카드 배경색 — 모자(팀 색)와 겹치지 않게. 어두운 팀 색은 밝게, 밝은 팀 색은 어둡게
  function cardBg(hex) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex || '')) return hex;
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const f = lum < 0.3 ? (v => v + (255 - v) * 0.32) : (v => v * 0.58);
    return `rgb(${f(r) | 0},${f(g) | 0},${f(b) | 0})`;
  }
  function shade(hex) { const n = parseInt(hex.slice(1), 16); const r = (n >> 16) * 0.7, g = ((n >> 8) & 255) * 0.7, b = (n & 255) * 0.7; return `rgb(${r | 0},${g | 0},${b | 0})`; }

  // 능력치 이름을 누르면 무슨 역할인지 한 줄로 (빌드 115, 사용자 요청). 모든 모드의 능력치 막대에 함께 쓴다
  const ABI = {
    con: '삼진을 덜 당하고 안타를 더 친다.', pow: '홈런과 장타가 늘어난다.', eye: '볼넷을 더 골라 나간다.', spd: '도루와 추가 진루, 내야 안타에 쓰인다. 수비 구역도 넓어진다(특히 외야).',
    def: '안타성 타구를 잡고 포구 실책이 줄어든다. 포수는 투수의 장점을 살려 준다.', arm: '송구 실책이 줄어든다. 외야수는 홈으로 뛰는 주자를 잡고, 포수는 도루를 막는다.',
    vel: '공이 빨라지고 삼진이 늘어난다.', ctl: '볼넷이 줄어든다.', stf: '맞아도 안타와 홈런이 덜 된다.', brk: '구속과 함께 삼진을 늘린다.', sta: '더 긴 이닝을 던진다.', men: '위기에 강해진다. 주자가 2루나 3루에 있을 때 안타를 덜 맞는다.',
  };
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('.bar .lbl, .cr-alloc .lbl, .l-stat > span:first-child, .l-alloc > span:first-child'); if (!el || el.closest('button')) return;
    const t = (el.firstChild && el.firstChild.textContent || '').trim(), k = t === '주력' ? 'spd' : Object.keys(ABI).find(x => Sim.LABEL[x] === t); if (!k) return;
    const row = el.parentElement, old = row.nextElementSibling; if (old && old.classList.contains('abi-tip')) { old.remove(); return; }
    const box = row.parentElement; box.querySelectorAll('.abi-tip').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'abi-tip'; d.textContent = `${t}: ${ABI[k]}`; row.after(d);
  });
  // ---------- 공통 조각 ----------
  function barsHTML(r, keys, cls, chg) {
    return `<div class="bars ${cls || ''}">${keys.map(k => { const v = Sim.disp(r[k]); const d = Sim.dispD(chg && chg[k], r[k]); return `<div class="bar"><span class="lbl">${Sim.LABEL[k]}</span><span class="trk"><span class="fill ${v >= 80 ? 'hi' : ''}" style="width:${v}%"></span></span><span class="v">${v}</span>${chg ? `<span class="dvc">${d ? `<i class="dv ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</i>` : ''}</span>` : ''}</div>`; }).join('')}</div>`;
  }
  function lastChg(st) { const h = st.hist[st.hist.length - 1]; return h && h.chg ? h.chg : null; }
  // 67차: 변화량은 화면 숫자 차이로 (r = 변화 뒤 내부 능력치). 화면 숫자가 안 바뀐 항목은 뺀다
  function dispChg(chg, keys, r) {
    return Object.entries(chg || {}).filter(([k]) => !keys || keys.indexOf(k) >= 0).map(([k, d]) => [k, Sim.dispD(d, r ? r[k] : null)]).filter(([, d]) => d).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  }
  function chgChips(chg, keys, r) {
    const list = dispChg(chg, keys, r);
    return list.length ? `<div class="changes">${list.map(([k, d]) => `<span class="chg ${d > 0 ? 'up' : 'down'}">${Sim.LABEL[k]} ${d > 0 ? '+' : ''}${d}</span>`).join('')}</div>` : '<div class="muted small">능력치 변화 없음</div>';
  }
  function miniBars(r, keys) {
    return `<div class="mini-bars">${keys.map(k => { const v = Sim.disp(r[k]); return `<div class="bar"><span class="lbl">${Sim.LABEL[k]}</span><span class="trk"><span class="fill" style="width:${v}%"></span></span><span class="v">${v}</span></div>`; }).join('')}</div>`;
  }
  function devToggle() { if (!App.admin) return ''; return `<button class="dev-toggle ${App.dev ? 'on' : ''}" data-act="dev">${App.dev ? '관리자 ON' : '관리자'}</button>`; }
  // 관리자 모드: 숨은 잠재능력(PA)·등급·성장/노화 유형·전성기 창
  const GROWTH_T = { early: '조숙형 (어릴 때 빨리 큼)', late: '대기만성형 (늦게 꽃핌)', normal: '보통', std: '보통' };
  const AGING_T = { iron: '철인형 (늦게 늙음)', long: '장수형', std: '보통', early: '조기 하락형', meteor: '혜성형 (늦게 터지고 빨리 짐)', flash: '반짝 각성형 (급락)' };
  function adminPanel(st) {
    const me = st.me, d = Sim.debug(st);
    const keys = me.twoWay ? Sim.ALL : Sim.mainKeys(me);
    const rows = keys.map(k => { const cur = Sim.disp(me.r[k]), pa = Sim.disp(d.pa[k]); return `<div class="pa-row"><span>${Sim.LABEL[k]}</span><span class="pa-trk"><span class="pot" style="width:${pa}%"></span><span class="cur" style="width:${cur}%"></span></span><span class="v">${cur} / ${pa}</span></div>`; }).join('');
    const pk = d.peak ? `${d.peak.from}~${d.peak.from + d.peak.len - 1}세 (+${d.peak.boost})` : '없음';
    const tf = (me.trainFocus || []).map(k => Sim.LABEL[k]).join('·') || '없음';
    const kv = [['잠재 등급', d.tier], ['성장 유형', GROWTH_T[d.growth] || d.growth], ['노화 유형', AGING_T[d.aging] || d.aging], ['전성기', pk], ['훈련 부스트', `${tf}${me.age < Sim.BAL.trainFocus.untilAge ? ` (${Sim.BAL.trainFocus.untilAge - 1}세 시즌까지)` : ' (종료)'}`], ['관리', d.care], ['감독 신뢰', d.trust], ['인기', d.pop], ['기초체력', d.fit], ['큰 부상', d.bigInj], ['스카우트 점수', d.scout], ['1군 연차', `${d.svc} / FA ${d.faAt == null ? '-' : d.faAt}`]];
    return `<div class="panel admin-panel"><h3>관리자 · 숨은 값</h3><div class="tiny muted">막대: 진한 색 = 현재, 연한 금색 = 잠재 상한(PA)</div>${rows}
      <div class="admin-kv">${kv.map(([k, v]) => `<div><span class="muted">${k}</span> <b>${esc(v)}</b></div>`).join('')}</div>
      <div class="tiny muted" style="margin-top:8px">커리어 점수(현재) ${Sim.careerScore(st)} · 플래그 ${esc(JSON.stringify(d.flags))}</div></div>`;
  }

  // ================================================================
  // 홈
  // ================================================================
  // ---------- 31차: 홈 오른쪽 위 아이콘 · 공략집 · 공지사항 · 패치노트 ----------
  const CT = window.GAME_CONTENT || { notices: [], guide: [], patches: [] };
  const IG_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.3" cy="6.7" r="1.2" fill="currentColor"/></svg>';
  const X_SVG ='<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.37 5.78L17.75 3zm-1.08 16.2h1.7L7.4 4.73H5.58L16.67 19.2z"/></svg>';
  // 34차: 새 공지·패치노트 빨간 점 — 내용 요약(서명)이 마지막으로 본 것과 다르면 점을 띄우고, 화면에 들어가면 본 것으로 기록
  const KEY_SEEN = 'dugout_seen';
  function contentSig(kind) {
    if (kind === 'notice') return CT.notices.map(n => `${n.date}|${n.title}|${n.body.join('').length}|${n.highlight || ''}`).join('#');
    if (kind === 'patch') return CT.patches.map(d => `${d.date}|${d.items.join('').length}|${d.items.length}`).join('#');
    return '';
  }
  function isNew(kind) { const sig = contentSig(kind); return !!sig && (store.get(KEY_SEEN, {}) || {})[kind] !== sig; }
  function markSeen(kind) { const s = store.get(KEY_SEEN, {}) || {}; s[kind] = contentSig(kind); store.set(KEY_SEEN, s); }
  function homeIcons() {
    const dot = k => isNew(k) ? '<span class="new-dot" aria-label="새 글"></span>' : '';
    return `<button class="icon-btn" data-act="page" data-v="notice" title="공지사항" aria-label="공지사항">📢${dot('notice')}</button>
      <button class="icon-btn" data-act="page" data-v="patch" title="패치노트" aria-label="패치노트">📝${dot('patch')}</button>
      <button class="icon-btn txt" data-act="page" data-v="guide" title="공략집" aria-label="공략집">공략</button>
      <button class="icon-btn txt" data-act="ask-open" title="문의하기" aria-label="문의하기">문의</button>
      ${CT.instagram ? `<a class="icon-btn ig" href="${esc(CT.instagram)}" target="_blank" rel="noopener" title="인스타그램" aria-label="인스타그램">${IG_SVG}</a>` : ''}
      ${CT.x ? `<a class="icon-btn ig" href="${esc(CT.x)}" target="_blank" rel="noopener" title="X (트위터)" aria-label="X">${X_SVG}</a>` : ''}`;
  }
  function pageShell(title, body) {
    return `<div class="topbar page-top"><button class="btn small" data-act="home">← 뒤로</button><span class="title">${esc(title)}</span></div>${body}`;
  }
  function viewGuide() {
    return pageShell('공략집', `<div class="panel small muted">처음 하는 사람을 위한 간단한 안내. 정확한 수치보다 게임이 무엇을 보고 판단하는지 위주로 적었다.</div>`
      + CT.guide.map(s => `<div class="panel guide-sec"><h3>${esc(s.title)}</h3>${s.body.map(p => `<p>${esc(p)}</p>`).join('')}</div>`).join(''));
  }
  function viewNotice() {
    return pageShell('공지사항', CT.notices.length ? CT.notices.map(n => `<div class="panel guide-sec"><div class="tiny muted">${esc(n.date)}</div><h3>📢 ${esc(n.title)}</h3>${n.body.map(p => `<p>${esc(p)}</p>`).join('')}${n.highlight ? `<p class="notice-hl">${esc(n.highlight)}</p>` : ''}${pollHTML(n.poll)}</div>`).join('')
      : '<div class="panel muted small">공지사항이 없다.</div>');
  }
  // 공지 투표 (2026-12-26 사용자 요청): 기기마다 한 표, 다시 투표하면 답만 바뀐다. 서버 supabase-poll.sql. 내 답은 이 기기에도 적어 둔다
  const KEY_POLL = 'dugout_poll', PL = {};   // PL[id] = { sel 고르는 중인 답, edit 다시 고르는 중, busy, err, res 결과, at 결과를 받은 시각 }
  const pollOf = id => (CT.notices.find(n => n.poll && n.poll.id === id) || {}).poll, pollMine = id => (PL[id] || {}).my || (store.get(KEY_POLL, {}) || {})[id] || null;   // my: 저장 공간이 꽉 차 적어 두지 못해도 결과는 보인다
  function pollHTML(P) {
    if (!P) return ''; const s = PL[P.id] || (PL[P.id] = { sel: [] }), my = pollMine(P.id), show = P.closed || (my && !s.edit);
    const adm = App.admin && !!s.res; if (App.admin) pollLoad(P.id);   // 결과는 관리자만 본다 (2026-12-26 사용자 요청)
    const cnt = (q, o) => ((s.res || []).find(r => r.q === q + 1 && r.o === o + 1) || { n: 0 }).n * 1;
    const body = P.qs.map((x, q) => {
      const tot = x.a.reduce((a, _, o) => a + cnt(q, o), 0);
      return `<div class="poll-q"><b>${q + 1}. ${esc(x.q)}</b>${x.a.map((t, o) => {
        const on = show ? !!my && my[q] === o + 1 : s.sel[q] === o + 1;
        return show ? `<div class="poll-r${on ? ' on' : ''}"><span>${on ? '✓ ' : ''}${esc(t)}</span></div>`
          : `<button class="poll-o${on ? ' on' : ''}" data-act="poll-pick" data-v="${esc(P.id)}" data-q="${q}" data-o="${o + 1}" aria-pressed="${on}">${esc(t)}</button>`; }).join('')}${adm ? `<div class="poll-adm"><b>관리자만 보이는 결과 · ${tot}표</b>${x.a.map((t, o) => { const pc = tot ? Math.round(cnt(q, o) * 100 / tot) : 0; return `<div class="poll-r"><i style="width:${pc}%"></i><span>${esc(t)}</span><em class="num">${cnt(q, o)}표 · ${pc}%</em></div>`; }).join('')}</div>` : ''}</div>`; }).join('') + (App.admin && s.rerr ? '<div class="small poll-err">관리자: 결과를 불러오지 못했다. Supabase에서 supabase-poll.sql을 실행했는지 확인.</div>' : '');
    const ready = P.qs.every((_, q) => s.sel[q]), foot = P.closed ? '<div class="small muted">투표가 끝났습니다.</div>'
      : show ? `<div class="row" style="align-items:center;gap:8px"><span class="small" style="flex:1">참여해 주셔서 감사합니다.</span><button class="btn small" data-act="poll-edit" data-v="${esc(P.id)}">답 바꾸기</button></div>`
      : `${s.err ? `<div class="small poll-err">${esc(s.err)}</div>` : ''}<button class="btn go block" data-act="poll-send" data-v="${esc(P.id)}" ${ready && !s.busy ? '' : 'disabled'}>${s.busy ? '보내는 중…' : ready ? '투표하기' : '모두 골라 주세요'}</button>`;
    return `<div class="poll" data-poll="${esc(P.id)}"><div class="poll-h">🗳️ 투표</div>${body}${foot}</div>`;
  }
  function pollDraw(id) { document.querySelectorAll('.poll').forEach(e => { if (e.dataset.poll === id) e.outerHTML = pollHTML(pollOf(id)); }); }   // 투표 칸만 다시 그린다
  function pollLoad(id) {
    const s = PL[id]; if (!LB_ON || s.ld || (s.at && Date.now() - s.at < 60000)) return; s.ld = true;
    lbFetch('rpc/poll_result', { method: 'POST', body: JSON.stringify({ p_poll: id, p_key: store.get(KEY_ADMIN, '') || '' }) }).then(r => { s.res = r || []; s.rerr = false; }).catch(() => { s.rerr = true; }).then(() => { s.ld = false; s.at = Date.now(); pollDraw(id); });
  }
  function pollSend(id) {
    const P = pollOf(id), s = PL[id]; if (!P || !s || s.busy || !P.qs.every((_, q) => s.sel[q])) return; const ans = s.sel.slice();
    if (!statOK()) { s.err = '테스트 화면에서는 투표를 보내지 않습니다.'; pollDraw(id); return; }
    s.busy = true; s.err = ''; pollDraw(id);
    lbFetch('rpc/poll_send', { method: 'POST', body: JSON.stringify({ p_poll: id, p_dev: devId(), p_ans: ans }) })
      .then(() => { const m = store.get(KEY_POLL, {}) || {}; m[id] = ans; store.set(KEY_POLL, m); s.my = ans; s.edit = false; s.at = 0; }).catch(() => { s.err = '투표를 보내지 못했습니다. 잠시 뒤 다시 시도해 주세요.'; })
      .then(() => { s.busy = false; pollDraw(id); });
  }
  // 51차: 새 공지 팝업 — 가장 최신 공지 하나를 보여 주고, 닫거나 '공지사항 전체 보기'를 누르면 본 것으로 기록 (빨간 점도 사라짐)
  function noticeModal() {
    const n = CT.notices[0];
    if (!n) { App.noticePop = false; return; }
    const more = CT.notices.length > 1;
    $modal.innerHTML = `<div class="notice-overlay" data-act="notice-close" role="dialog" aria-modal="true" aria-labelledby="notice-pop-title"><div class="notice-pop">
      <div class="notice-pop-kicker">📢 공지사항</div>
      <div class="tiny muted">${esc(n.date)}</div>
      <h3 id="notice-pop-title">${esc(n.title)}</h3>
      <div class="notice-pop-body">${n.body.map(p => `<p>${esc(p)}</p>`).join('')}${n.highlight ? `<p class="notice-hl">${esc(n.highlight)}</p>` : ''}${pollHTML(n.poll)}</div>
      <div class="row" style="gap:8px;margin-top:12px">${more ? '<button class="btn" data-act="notice-all" style="flex:1">공지사항 전체 보기</button>' : ''}<button class="btn go" data-act="notice-close" style="flex:1">확인</button></div>
    </div></div>`;
  }
  // 문의하기 — Web3Forms(api.web3forms.com)로 보내면 등록한 메일로 문의가 온다. 코드에는 메일 주소 대신 Web3Forms 키만 들어간다.
  const ASK_KEY = 'b1541f55-b481-4fb6-bb46-166597456b6b';   // Web3Forms access key (web3forms.com 에서 받는 키)
  function askModal() {
    $modal.innerHTML = `<div class="notice-overlay" data-act="ask-close" role="dialog" aria-modal="true" aria-labelledby="ask-title"><div class="notice-pop ask-pop">
      <div class="notice-pop-kicker">✉️ 문의하기</div>
      <h3 id="ask-title">건의·문의·오류 제보</h3>
      <label class="ask-lab">모드<select id="ask-mode"><option value="">모드를 골라 주세요</option>${['커리어모드', '인생리그 모드 (선수)', '감독 리그모드 (감독)', '온라인 랭킹전', '기타·모드와 상관없음'].map(t => `<option>${t}</option>`).join('')}</select></label>
      <label class="ask-lab">종류<select id="ask-kind"><option>오류 제보</option><option>건의</option><option>기타 문의</option></select></label>
      <label class="ask-lab">내용<textarea id="ask-body" rows="6" maxlength="2000" placeholder="오류라면 어떤 화면에서 어떤 상황에 생겼는지 적어 주세요."></textarea></label>
      <label class="ask-lab">답장 받을 메일 <span class="muted">(선택)</span><input id="ask-mail" type="email" maxlength="100" placeholder="답장이 필요하면 적어 주세요" autocomplete="email"></label>
      <input id="ask-bot" type="checkbox" tabindex="-1" autocomplete="off" style="display:none">
      <div class="tiny ask-note" id="ask-status"></div>
      <div class="row" style="gap:8px;margin-top:12px"><button class="btn" data-act="ask-close" style="flex:1">닫기</button><button class="btn go" data-act="ask-send" id="ask-send" style="flex:1">보내기</button></div>
    </div></div>`;
  }
  function askSend() {
    const $ = id => document.getElementById(id), stat = $('ask-status'), btn = $('ask-send');
    if (!stat || !btn || btn.disabled) return;
    const say = (t, ok) => { stat.textContent = t; stat.classList.toggle('ok', !!ok); };
    const mode = $('ask-mode').value, kind = $('ask-kind').value || '문의', body = $('ask-body').value.trim(), mail = $('ask-mail').value.trim();
    if (!mode) { say('어떤 모드에 대한 문의인지 골라 주세요.'); $('ask-mode').focus(); return; }
    if (!body) { say('내용을 적어 주세요.'); return; }
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { say('메일 주소를 다시 확인해 주세요.'); return; }
    if (!ASK_KEY) { say('문의 기능을 준비하고 있습니다. 잠시 뒤에 다시 시도해 주세요.'); return; }
    btn.disabled = true; btn.textContent = '보내는 중…'; say('');
    const data = { access_key: ASK_KEY, subject: `[골글 들고 명전으로] ${mode} · ${kind}`, from_name: '골글 들고 명전으로 문의', 모드: mode, 종류: kind, 내용: body, 빌드: String(window.GAME_BUILD), 기기: navigator.userAgent, botcheck: $('ask-bot').checked };
    if (mail) { data.email = mail; data.replyto = mail; }
    fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) })
      .then(r => r.json()).then(j => {
        if (!j || !j.success) throw new Error((j && j.message) || 'fail');
        $('ask-body').value = ''; btn.textContent = '보냄'; say('문의가 전송됐습니다. 감사합니다!', true);
      }).catch(() => { btn.disabled = false; btn.textContent = '보내기'; say('전송에 실패했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.'); });
  }
  function viewPatch() {
    if (!CT.patches.length) return pageShell('패치노트', '<div class="panel muted small">아직 패치노트가 없다.</div>');
    const days = []; for (const d of CT.patches) { const x = days.find(y => y.date === d.date); if (x) x.items = x.items.concat(d.items); else days.push({ date: d.date, items: d.items }); }   // 같은 날짜는 하나로
    // 날짜를 누르면 열고 닫는다. 맨 위(최신)만 열려 있다 (사용자 요청)
    return pageShell('패치노트', days.map((d, i) => `<details class="panel guide-sec pt-day"${i ? '' : ' open'}><summary><b>${esc(d.date)}</b><span class="tiny muted">${d.items.length}개</span></summary><ul class="patch-list">${d.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul></details>`).join(''));
  }

  // 39차: 역대 최고점수 TOP 50 — 1~3위는 시상대 위에서 금·은·동 메달을 건다.
  // 47차: content.js 의 leaderboard(url·key)가 채워져 있으면 온라인(Supabase) 전체 순위, 비어 있거나 연결이 안 되면 이 기기 기록
  const LB = (CT && CT.leaderboard) || {};
  const LB_ON = !!(LB.url && LB.key);
  App.lb = { list: null, at: 0, err: false, loading: false };
  function lbFetch(path, opt) {
    opt = opt || {};
    // 예전 anon 키(eyJ…)는 Authorization 에도 넣고, 새 publishable 키(sb_publishable_…)는 apikey 헤더만 쓴다
    const headers = Object.assign({ apikey: LB.key, 'Content-Type': 'application/json' }, /^eyJ/.test(LB.key) ? { Authorization: 'Bearer ' + LB.key } : {}, opt.headers || {});
    return fetch(LB.url.replace(/\/+$/, '') + '/rest/v1/' + path, Object.assign({}, opt, { headers }))
      .then(r => { if (!r.ok) throw new Error('leaderboard ' + r.status); return r.text(); })
      .then(t => t ? JSON.parse(t) : null);   // 저장(201)은 빈 응답으로 온다
  }
  // 온라인모드 로그인 (Supabase Auth, 이메일 인증코드): path = 'otp' · 'verify' · 'token?grant_type=refresh_token'
  function sbAuth(path, body) {
    return fetch(LB.url.replace(/\/+$/, '') + '/auth/v1/' + path, { method: 'POST', headers: { apikey: LB.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then(r => r.text().then(t => { let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { } if (!r.ok) { const err = new Error((j && (j.msg || j.error_description || j.message || j.error)) || ('auth ' + r.status)); err.status = r.status; err.code = j && (j.error_code || j.code); throw err; } return j; }));
  }
  const LOCALHOST = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && !window.__countLocal;   // __countLocal: 테스트 페이지용
  const STAT_POS = ['C', '1B', '2B', '3B', 'SS', 'OF', 'SP', 'RP', 'CL'];
  const statOK = () => LB_ON && !LOCALHOST;
  function bump(k) {
    if (!statOK()) return;
    lbFetch('rpc/bump', { method: 'POST', body: JSON.stringify({ k }) }).catch(() => { });
  }
  App.stats = { data: null, at: 0, err: false, loading: false };
  function statsLoad() {
    if (!LB_ON || App.stats.loading || (App.stats.at && Date.now() - App.stats.at < 60000)) return;
    App.stats.loading = true;
    Promise.all([lbFetch('stats_daily?select=day,kind,n&order=day.desc&limit=3000'), lbFetch('stats_total?select=kind,n').catch(() => null),
      lbFetch('score_total?select=pos,n,sum').catch(() => null), lbFetch('score_daily?select=day,pos,n,sum').catch(() => null)])
      .then(([rows, tot, sT, sD]) => { App.stats.data = rows || []; App.stats.total = tot && tot.length ? tot : null; App.stats.scT = sT || []; App.stats.scD = sD || []; App.stats.err = false; })
      .catch(() => { App.stats.err = true; })
      .then(() => { App.stats.loading = false; App.stats.at = Date.now(); if (App.view === 'home') render(); });
  }
  // 모드별 플레이 시간 (2026-12-26 사용자 요청): 화면을 켜 놓고 실제로 누르고 있을 때만 센다. 서버 supabase-playtime.sql. 관리자가 한 것은 세지 않는다
  const PT = { p: {}, mode: null, act: 0, last: 0, sent: Date.now() }, PT_IDLE = 180000, PT_SEND = 300000;   // p[모드] = 아직 안 보낸 초
  const PT_CAREER = ['create', 'main', 'loading', 'camp', 'campload', 'regular', 'post', 'intl', 'cdraft', 'result', 'retire'];
  function ptMode() {   // 경기 보는 화면은 바로 전 모드에 넣는다
    const v = App.view || ''; if (v === 'x-watch' || v === 'x-loading') return PT.mode;
    return PT.mode = /^l-/.test(v) ? 'life' : v === 'x-league' ? 'mgr' : v === 'x-online' ? 'online' : PT_CAREER.indexOf(v) >= 0 ? 'career' : null;
  }
  function ptYear(m) {   // 몇 년 차까지 갔는지 (모든 모드가 2027년에 시작한다)
    try { const y = m === 'career' ? App.st && App.st.year : m === 'life' ? +String((Life._st() || {}).date || '').slice(0, 4) : m === 'mgr' ? (ModesUI._i.league('lg') || {}).year : 0; return y >= 2027 ? y - 2026 : 0; } catch (e) { return 0; }
  }
  function ptTick() {
    const now = Date.now(), dt = now - PT.last; PT.last = now; const m = ptMode();
    if (m && !document.hidden && now - PT.act < PT_IDLE && dt > 0) PT.p[m] = (PT.p[m] || 0) + Math.min(dt, 15000) / 1000;   // 컴퓨터가 잠들었던 시간은 빼고
    if (now - PT.sent >= PT_SEND) ptSend(false);
  }
  function ptSend(bye) {
    if (!statOK() || App.admin) { PT.p = {}; return; } PT.sent = Date.now();
    for (const m in PT.p) {
      const s = Math.min(1800, Math.floor(PT.p[m])); if (s < 10) continue; PT.p[m] -= s;
      lbFetch('rpc/play_add', { method: 'POST', keepalive: !!bye, body: JSON.stringify({ p_dev: devId(), p_mode: m, p_sec: s, p_yr: ptYear(m) }) }).catch(() => { PT.p[m] = Math.min(1800, (PT.p[m] || 0) + s); });
    }
  }
  function ptStart() {
    const hit = () => { PT.act = Date.now(); }; PT.last = Date.now(); ['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach(e => window.addEventListener(e, hit, { passive: true, capture: true }));
    setInterval(ptTick, 5000); document.addEventListener('visibilitychange', () => { if (document.hidden) { ptSend(true); } else PT.last = Date.now(); }); window.addEventListener('pagehide', () => ptSend(true));
  }
  App.play = { d: null, at: 0, err: false, ld: false };
  function playLoad() {
    const Y = App.play; if (!LB_ON || Y.ld || (Y.at && Date.now() - Y.at < 60000)) return; Y.ld = true;
    lbFetch('rpc/play_report', { method: 'POST', body: JSON.stringify({ p_key: store.get(KEY_ADMIN, '') || '' }) }).then(r => { Y.d = r; Y.err = !r; }).catch(() => { Y.err = true; }).then(() => { Y.ld = false; Y.at = Date.now(); if (App.view === 'home') render(); });
  }
  function playPanel() {
    if (!App.admin || !LB_ON) return ''; playLoad(); const Y = App.play, box = h => `<div class="panel admin-panel"><h3>관리자 · 모드별 플레이 시간</h3>${h}</div>`;
    if (!Y.d) return box(`<div class="small muted">${Y.err ? '불러오지 못했다. Supabase에서 supabase-playtime.sql을 실행했는지 확인.' : '불러오는 중…'}</div>`);
    const N = x => (+x || 0).toLocaleString(), T = s => { const m = Math.round((+s || 0) / 60); return m < 60 ? `${m}분` : m < 6000 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${N(Math.round(m / 60))}시간`; }, av = (s, n) => n ? T(s / n) : '-', P = (a, b) => b ? `${Math.round(a * 100 / b)}%` : '-';
    const M = [['career', '커리어모드'], ['online', '온라인 랭킹전'], ['life', '인생리그 모드 (선수)'], ['mgr', '감독 리그모드 (감독)']], all = M.reduce((a, [k]) => a + (+(Y.d[k] || {}).s || 0), 0);
    const bar = (ns, ls) => { const t = ns.reduce((a, n) => a + +n, 0); return `<div class="funnel tiny">${ls.map((l, i) => `<span>${l} <b class="num">${N(ns[i])}</b>명 <i class="muted">${P(ns[i], t)}</i></span>`).join('')}</div>`; };
    return box(M.map(([k, t]) => { const x = Y.d[k]; if (!x) return '';
      return `<div class="stat-blk"><div class="stat-ttl">${t} <span class="tiny muted">최근 30일 시간의 ${P(x.s, all)}</span></div>
        <div class="season-sum"><div><b>${N(x.tu)}명</b><span>오늘 사람</span></div><div><b>${av(x.ts, x.tu)}</b><span>오늘 1명 평균</span></div><div><b>${N(x.u)}명</b><span>30일 사람</span></div><div><b>${av(x.s, x.u)}</b><span>30일 1명 평균</span></div></div>
        <div class="tiny muted" style="margin-top:6px">30일 동안 한 사람이 플레이한 시간</div>${bar(x.b, ['10분 미만', '10분~1시간', '1시간 이상'])}
        ${k === 'online' ? '' : `<div class="tiny muted" style="margin-top:6px">진행한 연차</div>${bar(x.y, ['1년 차', '2~3년 차', '4~9년 차', '10년 차 이상'])}`}
        <div class="tiny muted" style="margin-top:6px">다시 온 사람</div><div class="funnel tiny"><span>다음 날 <b class="num">${N(x.r1)}</b>/${N(x.n1)}명 <i class="muted">${P(x.r1, x.n1)}</i></span><span>7일 안 <b class="num">${N(x.r7)}</b>/${N(x.n7)}명 <i class="muted">${P(x.r7, x.n7)}</i></span></div>
        <details class="tiny" style="margin-top:6px"><summary>날짜별 (최근 14일) · 전체 ${T(x.all)}</summary>${(x.day || []).map(r => `<div class="row" style="gap:8px"><span style="flex:1">${esc(String(r.d).slice(5).replace('-', '/'))}</span><span class="num">${N(r.u)}명</span><span class="num" style="min-width:90px;text-align:right">평균 ${av(r.s, r.u)}</span></div>`).join('') || '<div class="muted">아직 없다</div>'}</details></div>`; }).join('')
      + '<div class="tiny muted" style="margin-top:8px">사람 = 기기 기준 · 화면을 켜 놓고 3분 안에 누른 적이 있을 때만 시간을 센다 · 관리자가 한 것은 빠진다 · 다시 온 사람은 처음 한 날부터 기간이 다 지난 사람만 센다 · 이 기능이 들어간 뒤부터 쌓인다</div>');
  }
  function statsPanel() {
    if (!App.admin) return '';
    const box = inner => `<div class="panel admin-panel"><h3>관리자 · 이용 통계 <span class="tiny muted">전체 온라인</span></h3>${inner}</div>`;
    if (!LB_ON) return box('<div class="small muted">온라인 서버가 설정되지 않았다.</div>');
    statsLoad();
    const S = App.stats;
    if (!S.data) return box(`<div class="small muted">${S.err ? '통계를 불러오지 못했다. Supabase에서 supabase-stats.sql을 실행했는지 확인.' : '불러오는 중…'}</div>`);
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);   // 한국 날짜
    const tot = k => S.total ? S.total.filter(r => r.kind === k).reduce((a, r) => a + (+r.n || 0), 0) : S.data.filter(r => r.kind === k).reduce((a, r) => a + (+r.n || 0), 0);
    const day = k => S.data.filter(r => r.kind === k && r.day === today).reduce((a, r) => a + (+r.n || 0), 0);
    const K = [['uv', '접속'], ['create', '생성'], ['retire', '은퇴'], ['hof', '명예의 전당']];
    const P = STAT_POS;
    const M = [['pro', '프로 입단'], ['debut', '1군 데뷔'], ['starter', '주전'], ['s3', '3시즌'], ['s6', '6시즌'], ['s10', '10시즌'], ['s15', '15시즌']];
    const pname = p => ({ C: '포수', '1B': '1루', '2B': '2루', '3B': '3루', SS: '유격', OF: '외야', SP: '선발', RP: '불펜', CL: '마무리' })[p];
    // 포지션별 평균 점수 — 처음 고른 포지션 기준, 은퇴한 선수만
    const avgOf = (rows, p) => { const r = (rows || []).filter(x => x.pos === p), n = r.reduce((a, x) => a + (+x.n || 0), 0), s = r.reduce((a, x) => a + (+x.sum || 0), 0); return n ? { avg: Math.round(s / n), n } : null; };
    const block = (title, f, scRows) => {
      const made = P.reduce((a, p) => a + f('pos_' + p), 0);
      return `<div class="stat-blk"><div class="stat-ttl">${title}</div>
        <div class="season-sum">${K.map(([k, t]) => `<div><b>${(k === 'uv' ? f('uv') + f('visit') : f(k)).toLocaleString()}</b><span>${t}</span></div>`).join('')}</div>
        <div class="pos-grid">${P.map(p => { const n = f('pos_' + p), a = avgOf(scRows, p); return `<div><span>${pname(p)}</span><b class="num">${n.toLocaleString()}</b><i class="tiny muted">${made ? Math.round(n * 100 / made) + '%' : '-'}</i><em class="tiny" title="${a ? `은퇴 ${a.n}명 평균` : '아직 은퇴 기록 없음'}">평균 ${a ? a.avg.toLocaleString() + '점' : '-'}</em></div>`; }).join('')}</div>
        <div class="funnel tiny"><span class="muted">도달</span>${M.map(([k, t]) => { const n = f('m_' + k); return `<span>${t} <b class="num">${n.toLocaleString()}</b>${made ? `<i class="muted">${Math.round(n * 100 / made)}%</i>` : ''}</span>`; }).join('')}</div></div>`;
    };
    return box(`${block('누적', tot, S.scT)}${block(`오늘 <span class="tiny muted">${today.slice(5).replace('-', '/')} · 한국 시간 0시에 초기화</span>`, day, (S.scD || []).filter(r => r.day === today))}
      <div class="tiny muted" style="margin-top:6px">접속 = 기기마다 하루 1회(누적은 날마다 더한 값, 예전 방식으로 센 접속도 포함) ·칸마다 생성 수 · 비율 · 은퇴한 선수의 평균 점수(처음 고른 포지션 기준) · 도달 % = 포지션별 생성 합계 대비 그 단계까지 간 선수 · 포지션·평균·도달은 업데이트 이후 만든 선수만 센다 · 관리자 플레이도 센다 · 1분마다 새로 받음</div>`);
  }
  const lbRow = r => ({ id: r.id, name: String(r.name || ''), pos: String(r.pos || ''), twoWay: !!r.two_way, score: +r.score || 0, war: +r.war || 0, hof: !!r.hof, avatar: +r.avatar || 1, color: /^#[0-9a-fA-F]{3,8}$/.test(r.color || '') ? r.color : '#3d4a5c', online: true });
  // 52차: 역대 최고점수 TOP 20 + 시즌 최고점수 TOP 50 (61차: 시즌 = 한국 시간 하루, 매일 밤 12시에 새 시즌)
  const ALL_MAX = 50, SEASON_MAX = 50,   // 64차: 역대 TOP 20 → TOP 50 (서버 supabase-alltop50.sql 도 실행해야 50위까지 남는다)
 SEASON_MS = 86400000, KST = 9 * 3600000;
  function seasonInfo(now) {
    now = now || Date.now();
    const idx = Math.floor((now + KST) / SEASON_MS), start = idx * SEASON_MS - KST;
    return { idx, start, end: start + SEASON_MS };
  }
  function leftText(ms) { const h = Math.max(0, Math.ceil(ms / 3600000)); return h >= 24 ? `${Math.floor(h / 24)}일 ${h % 24}시간` : `${h}시간`; }
  function lbLoad(force) {
    if (!LB_ON || App.lb.loading) return;
    if (!force && App.lb.at && Date.now() - App.lb.at < 60000) return;
    App.lb.loading = true;
    const sel = 'select=id,name,pos,two_way,score,war,hof,avatar,color,created_at&order=score.desc,id.asc';
    const S = seasonInfo();
    Promise.all([
      lbFetch(`top50?${sel}&limit=${ALL_MAX}`),
      lbFetch(`top50?${sel}&created_at=gte.${new Date(S.start).toISOString()}&limit=${SEASON_MAX}`),
    ])
      .then(([all, season]) => { App.lb.list = (all || []).map(lbRow); App.lb.season = (season || []).map(lbRow); App.lb.err = false; })
      .catch(() => { App.lb.err = true; })
      .then(() => { App.lb.loading = false; App.lb.at = Date.now(); if (App.view === 'home') render(); });
  }
  // 61차: 골든글러브 라인업 포지션 — 이도류(중간에 그만둔 경우 포함)는 처음 고른 포지션, 아니면 가장 오래 뛴 포지션. 마무리는 불펜(RP)
  // 62차: 외야를 좌익수·중견수·우익수로 나눴다 (예전 기록의 OF는 세 자리에 점수 순으로 채운다)
  const LINEUP_POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'OF', 'DH', 'SP', 'RP'];
  function lineupPos(st) {
    const me = st.me, f = st.final, tw = !!(me.twoWay || me.twoWayChosen);
    let p = tw ? (me.flags && me.flags.pos0) || me.pos : (f.mainPos && f.mainPos !== 'TW' ? f.mainPos : me.pos);
    if (p === 'CL') p = 'RP';
    if (p === 'OF') p = me.ofPos || 'OF';
    return LINEUP_POS.indexOf(p) >= 0 ? p : null;
  }
  // 은퇴 때: 역대 20위 · 이번 시즌 50위 · 내 포지션 1위(역대·이번 시즌)보다 높을 때만 보낸다 (대부분의 판은 서버에 아무것도 보내지 않는다)
  function lbSubmit(st) {
    const f = st.final, S = seasonInfo(), since = new Date(S.start).toISOString(), lp = lineupPos(st);
    st._lb = 'checking';
    const posQ = lp ? `select=score&or=(lpos.eq.${lp},and(lpos.is.null,pos.eq.${lp}))&order=score.desc,id.asc&offset=${lp === 'OF' ? 2 : 0}&limit=1` : '';
    Promise.all([
      lbFetch(`top50?select=score&order=score.desc,id.asc&offset=${ALL_MAX - 1}&limit=1`),
      lbFetch(`top50?select=score&created_at=gte.${since}&order=score.desc,id.asc&offset=${SEASON_MAX - 1}&limit=1`),
      // 포지션 기준 (서버에 lpos 칸이 아직 없으면 실패 → 이 기준은 쓰지 않는다)
      lp ? lbFetch(`top50?${posQ}`).then(r => ({ r }), () => null) : null,
      lp ? lbFetch(`top50?${posQ}&created_at=gte.${since}`).then(r => ({ r }), () => null) : null,
    ])
      .then(([a, s, p, ps]) => {
        const cutA = a && a.length ? +a[0].score : -1, cutS = s && s.length ? +s[0].score : -1;
        const cutP = p ? (p.r && p.r.length ? +p.r[0].score : -1) : Infinity;
        const cutPS = ps ? (ps.r && ps.r.length ? +ps.r[0].score : -1) : Infinity;
        if (f.score <= cutA && f.score <= cutS && f.score <= cutP && f.score <= cutPS) { st._lb = 'out'; return; }
        const c = cardData(st);
        const body = { name: f.name, pos: f.mainPos && f.mainPos !== 'TW' ? f.mainPos : f.pos, two_way: !!(st.me.twoWay || st.me.twoWayChosen), score: f.score, war: Math.round(f.war * 10) / 10, hof: !!(f.hof && f.hof.in), avatar: c.avatar, color: c.color, card: c };
        if (p && lp) body.lpos = lp;
        const post = b => lbFetch('top50', { method: 'POST', body: JSON.stringify(b), headers: { Prefer: 'return=minimal' } });
        // 서버가 아직 좌익·중견·우익(LF·CF·RF)을 모르면 예전처럼 외야(OF)로 한 번 더 보낸다
        return post(body).catch(e => { if (!/^(LF|CF|RF)$/.test(body.lpos || '')) throw e; return post(Object.assign({}, body, { lpos: 'OF', pos: 'OF' })); })
          .then(() => Promise.all([
            f.score > cutA ? lbFetch(`top50?select=id&score=gt.${f.score}&limit=${ALL_MAX}`) : null,
            lbFetch(`top50?select=id&created_at=gte.${since}&score=gt.${f.score}&limit=${SEASON_MAX}`),
          ]))
          .then(([ra, rs]) => {
            st._lb = 'in'; st._lbRank = ra ? ra.length + 1 : 0; st._lbSRank = rs ? rs.length + 1 : 0;
            // 65차: 뱃지 — 역대는 바로, 시즌은 마감(한국 시간 밤 12시) 뒤 판정
            if (st._lbRank && st._lbRank <= ALL_MAX) giveBadge(st, 'top50', { rank: st._lbRank });
            if (p && lp && f.score > cutP) giveBadge(st, 'ggAll', { pos: lp });
            const wi = { score: f.score, start: S.start, end: S.end, who: f.name };
            if (st._lbSRank && st._lbSRank <= SEASON_MAX) waitBadge('season50', wi);
            if (ps && lp && f.score > cutPS) waitBadge('ggSeason', Object.assign({ lp }, wi));
          });
      })
      .catch(() => { st._lb = 'error'; })
      .then(() => { App.lb.at = 0; if (App.view === 'retire' && App.st === st) render(); });   // 홈으로 가면 순위표를 새로 받는다
  }
  // ---------- 65차: 뱃지 — 이 기기(브라우저)에만 저장, 서버에는 안 올린다 ----------
  //   새 뱃지는 BADGES에 한 줄 추가 + 조건이 되는 곳에서 giveBadge(st, id) 한 번
  const KEY_BADGE = 'dugout_badges';
  //   ico: 10×10 도트 그림 (W 흰색 · K 진한색 · Y 금색 · R 빨강 · B 파랑 · G 초록 · N 갈색 · O 주황 · . 빈칸)
  //   tone: 메달 색 · chk(st): 은퇴할 때 검사 (top50은 온라인 순위 확인 뒤 따로 준다)
  const AWL = st => (st.final && st.final.awList) || (st.car && st.car.awList) || [];
  const seaB = (st, f) => (st.hist || []).some(h => h.lvl === '1군' && h.bat && !h.bat.fut && f(h.bat)), seaP = (st, f) => (st.hist || []).some(h => h.lvl === '1군' && h.pit && !h.pit.fut && f(h.pit));
  const intlSum = (st, k, F) => { const t = {}; for (const f of F) t[f] = (st.car.intlRec || []).reduce((s, r) => s + ((r[k] && r[k][f]) || 0), 0); return t; };   // 국제대회 통산
  const BADGES = [
    { id: 'top50', name: '명예의 전당 TOP50', desc: '역대 최고점수 TOP50 순위표에 이름을 올린다', tone: 'gold',
      ico: ['..........', '.WWW.WWW..', '.W...W.W..', '.WWW.W.W..', '...W.W.W..', '.WWW.WWW..', '..........', 'Y.Y.Y.Y.Y.', '.Y.Y.Y.Y..', '..........'] },
    { id: 'hof', name: '명예의 전당 헌액', desc: '명예의 전당에 헌액된다', tone: 'gold', chk: st => !!(st.final.hof && st.final.hof.in),
      ico: ['..........', 'W...WW...W', 'WW..WW..WW', 'WWW.WW.WWW', 'WWWWWWWWWW', 'WRWWBBWWRW', 'WWWWWWWWWW', 'KKKKKKKKKK', '..........', '..........'] },
    { id: 'mvp', name: '첫 MVP', desc: '정규시즌 MVP를 처음 받는다', tone: 'blue', chk: st => (st.car.aw.MVP || 0) >= 1,
      ico: ['....WW....', '....WW....', '...WWWW...', 'WWWWWWWWWW', '.WWWWWWWW.', '..WWWWWW..', '..WWWWWW..', '.WWW..WWW.', '.WW....WW.', '..........'] },
    { id: 'mvp4', name: 'MVP 4회', desc: '한 커리어에서 정규시즌 MVP를 4번 받는다', tone: 'purple', chk: st => (st.car.aw.MVP || 0) >= 4,
      ico: ['.W....W...', 'WWW..WWW..', '.W....W...', '..........', '.W....W...', 'WWW..WWW..', '.W....W...', '..........', '..........', '..........'] },
    { id: 'gg5', name: '황금 장갑', desc: '골든글러브를 5번 받는다', tone: 'gold', chk: st => (st.car.aw.GG || 0) >= 5,
      ico: ['.N.N.N....', '.N.N.N.N..', '.NNNNNNN..', '.NNNNNNN..', 'NNNNNNNN..', 'NNYNNNNN..', '.NNNNNNN..', '..NNNNN...', '...NNN....', '..........'] },
    { id: 'ring', name: '첫 우승 반지', desc: '소속팀이 리그 우승(한국·재팬·월드시리즈)을 차지한다', tone: 'red', chk: st => (st.car.aw.KS || 0) >= 1,
      ico: ['...YYYY...', '..Y....Y..', '.Y......Y.', '.Y......Y.', '.Y......Y.', '..Y....Y..', '...YYYY...', '...WWWW...', '....WW....', '..........'] },
    { id: 'ws', name: '월드시리즈 챔피언', desc: '월드시리즈에서 우승한다', tone: 'navy', chk: st => AWL(st).some(a => /월드시리즈 우승/.test(a)),
      ico: ['..........', '.WWWWWWWW.', 'WW.WWWW.WW', 'WW.WWWW.WW', '.WWWWWWWW.', '..WWWWWW..', '....WW....', '....WW....', '..YYYYYY..', '..........'] },
    { id: 'wbc', name: '세계 정상', desc: 'WBC에서 우승한다', tone: 'blue', chk: st => AWL(st).some(a => /WBC.*우승/.test(a)),
      ico: ['...WWWW...', '..WGGWWW..', '.WGGGWWGW.', '.WGGWWGGW.', '.WWWWGGGW.', '.WGWWWGGW.', '.WGGWWWWW.', '..WGGWWW..', '...WWWW...', '..........'] },
    { id: 'og', name: '올림픽 금메달', desc: '올림픽에서 금메달을 딴다', tone: 'red', chk: st => AWL(st).some(a => /올림픽.*금메달/.test(a)),
      ico: ['.BB....RR.', '..BB..RR..', '...BBRR...', '....YY....', '...YYYY...', '..YYWYYY..', '..YYYYYY..', '...YYYY...', '....YY....', '..........'] },
    { id: 'tw', name: '이도류', desc: '한 시즌에 타자·투수 WAR를 모두 기준 이상 기록한다', tone: 'purple', chk: st => (st.car.twoWaySeasons || 0) >= 1,
      ico: ['N.......WW', '.N.....WRW', '..N....WWW', '...N......', '....N.....', '.....N....', '......N...', '.......N..', '........NN', '.........N'] },
    { id: 'war100', name: '통산 WAR 100', desc: '통산 WAR 100을 넘긴다', tone: 'green', chk: st => (st.car.war || 0) >= 100,
      ico: ['..........', '..........', '.W.WWW.WWW', 'WW.W.W.W.W', '.W.W.W.W.W', '.W.W.W.W.W', '.W.WWW.WWW', '..........', '..........', '..........'] },
    { id: 'hr500', name: '500홈런', desc: '통산 홈런 500개를 친다', tone: 'red', chk: st => (st.car.bat.HR || 0) >= 500,
      ico: ['........WW', '.......W.W', '......W..W', '.........W', '.....N....', '....N.....', '...N......', '..N.......', '.NN.......', 'NN........'] },
    { id: 'hit3000', name: '3000안타', desc: '통산 안타 3,000개를 친다', tone: 'blue', chk: st => (st.car.bat.H || 0) >= 3000,
      ico: ['...WWWW...', '..WWWWWW..', '.WRWWWWRW.', '.RWWWWWWR.', '.RWWWWWWR.', '.RWWWWWWR.', '.WRWWWWRW.', '..WWWWWW..', '...WWWW...', '..........'] },
    { id: 'w200', name: '200승', desc: '통산 200승을 거둔다', tone: 'navy', chk: st => (st.car.pit.W || 0) >= 200,
      ico: ['..........', 'W...W...W.', 'W...W...W.', 'W..WWW..W.', 'W.W...W.W.', 'WW.....WW.', 'W.......W.', '..........', 'YYYYYYYYY.', '..........'] },
    { id: 'sv400', name: '수호신', desc: '통산 400세이브를 올린다', tone: 'green', chk: st => (st.car.pit.SV || 0) >= 400,
      ico: ['.WWWWWWWW.', '.WWWWWWWW.', '.WWWYYWWW.', '.WWYYYYWW.', '.WWWYYWWW.', '..WWWWWW..', '..WWWWWW..', '...WWWW...', '....WW....', '..........'] },
    { id: 'k3000', name: '닥터 K', desc: '통산 탈삼진 3,000개를 잡는다', tone: 'red', chk: st => (st.car.pit.K || 0) >= 3000,
      ico: ['.WW...WW..', '.WW..WW...', '.WW.WW....', '.WWWW.....', '.WWWW.....', '.WW.WW....', '.WW..WW...', '.WW...WW..', '..........', '..........'] },
    { id: 'oneclub', name: '원클럽맨', desc: '한 팀에서만 15시즌 이상 뛰고 은퇴한다', tone: 'red', chk: st => (st.final.teams || []).length === 1 && (st.final.seasons || 0) >= 15,
      ico: ['..........', '.WW....WW.', 'WWWW..WWWW', 'WWWWWWWWWW', 'WWWWWWWWWW', '.WWWWWWWW.', '..WWWWWW..', '...WWWW...', '....WW....', '..........'] },
    { id: 'mlb', name: '빅리거', desc: '메이저리그 1군 무대를 밟는다', tone: 'navy', chk: st => (st.hist || []).some(h => h.lg === 'MLB' && h.lvl === '1군'),
      ico: ['....W.....', '....WW....', 'W...WW....', 'WWWWWWWWW.', 'WWWWWWWWWW', 'W...WW....', '....WW....', '....W.....', '..........', '..........'] },
    { id: 'roy', name: '신인왕', desc: '신인왕을 받는다', tone: 'gold', chk: st => (st.car.aw.ROY || 0) >= 1,
      ico: ['...GG.GG..', '..GGG.GGG.', '..GGGNGGG.', '....N.....', '....N.....', '....N.....', '..NNNNNN..', '..NNNNNN..', '...NNNN...', '..........'] },
    { id: 'underdog', name: '흙수저 신화', desc: '유망 등급으로 시작해 명예의 전당에 오른다', tone: 'orange', chk: st => (st.me.tier === '유망' || st.me.tier === '평범') && !!(st.final.hof && st.final.hof.in),
      ico: ['....Y.....', '...YY.....', '...YYY....', '..YYOY.Y..', '..YOOYYY..', '.YOOOOYY..', '.YOORROY..', '.YOORROY..', '..YOOOY...', '...YYY....'] },
    // ---- 2차 추가분 ----
    { id: 'unanimous', name: '만장일치', desc: '명예의 전당 헌액 기준을 7개 이상 채우고 헌액된다', tone: 'gold', chk: st => !!(st.final.hof && st.final.hof.in && (st.final.hof.why || []).length >= 7),
      ico: ['..........', '.........W', '........WW', '.......WW.', 'W.....WW..', 'WW...WW...', '.WW.WW....', '..WWW.....', '...W......', '..........'] },
    { id: 'season50', name: '시즌 TOP50', desc: '오늘 시즌 순위(TOP50)에 밤 11시 59분 마감까지 남는다', tone: 'blue', season: true,
      ico: ['...WWWW...', '..W.WW.W..', '.W..WW..W.', '.W..WWW.W.', '.W......W.', '..W....W..', '...WWWW...', '..........', 'Y.Y.Y.Y.Y.', '..........'] },
    { id: 'ggAll', name: '역대 골든글러브', desc: '은퇴할 때 역대 골든글러브 라인업(포지션별 1위)에 든다', tone: 'red',
      ico: ['.Y.Y.Y....', '.Y.Y.Y.Y..', '.YYYYYYY..', '.YYYYYYY..', 'YYYYYYYY..', 'YYWYYYYY..', '.YYYYYYY..', '..YYYYY...', '...YYY....', '..........'] },
    { id: 'ggSeason', name: '시즌 골든글러브', desc: '오늘 시즌 골든글러브 라인업에 밤 11시 59분 마감까지 남는다', tone: 'navy', season: true,
      ico: ['.Y.Y.Y....', '.Y.Y.Y.Y..', '.YYYYYYY..', '.YYYYYYY..', 'YYYYYYYY..', 'YYWYYYYY..', '.YYYYYYY..', '..YYYYY...', '...YYY....', '..........'] },
    { id: 'roymvp', name: '신인 MVP', desc: '신인왕을 받은 그해 MVP까지 받는다', tone: 'purple', chk: st => { const a = AWL(st); return a.some(x => { const m = /^(\d{4}) 신인왕$/.exec(x); return m && a.indexOf(`${m[1]} MVP`) >= 0; }); },
      ico: ['....WW....', '...WWWW...', 'WWWWWWWWWW', '.WWWWWWWW.', '..WWGGWW..', '..WGGGGW..', '.WWWNNWWW.', '.WW.NN.WW.', '....NN....', '..........'] },
    { id: 'titles10', name: '타이틀 수집가', desc: '개인 타이틀을 10개 이상 차지한다', tone: 'orange', chk: st => (st.car.aw.TITLE || 0) >= 10,
      ico: ['..........', '.WWWWWWWW.', '.WYYWWYYW.', '.WWWWWWWW.', '.WYYWWYYW.', '.WWWWWWWW.', '.WYYWWYYW.', '.WWWWWWWW.', '..........', '..........'] },
    { id: 'dynasty', name: '왕조 달성', desc: '소속팀이 리그 우승을 5번 차지한다', tone: 'purple', chk: st => (st.car.aw.KS || 0) >= 5,
      ico: ['..........', 'Y...YY...Y', 'YY..YY..YY', 'YYY.YY.YYY', 'YYYYYYYYYY', 'YRYYWWYYRY', 'YYYYYYYYYY', '..........', 'W.W.W.W.W.', '..........'] },
    { id: 'smvp', name: '시리즈의 사나이', desc: '우승 시리즈 MVP를 받는다', tone: 'red', chk: st => (st.car.aw.KSMVP || 0) >= 1,
      ico: ['....YY....', '...YYYY...', 'YYYYYYYYYY', '.YYYYYYYY.', '..YYYYYY..', '..YYYYYY..', '.YYY..YYY.', '.YY....YY.', '..........', '..........'] },
    { id: 'avg400', name: '4할 타자', desc: '1군 한 시즌 타율 4할 이상 (규정 타석)', tone: 'blue', chk: st => (st.hist || []).some(h => h.lvl === '1군' && h.bat && !h.bat.fut && (h.bat.PA || 0) >= 440 && h.bat.AB && h.bat.H / h.bat.AB >= 0.4),
      ico: ['..........', 'W..W..WWW.', 'W..W..W.W.', 'WWWW..W.W.', '...W..W.W.', '...W..WWW.', '..........', '...WWWW...', '..W.RR.W..', '...WWWW...'] },
    { id: 'hr50', name: '50홈런', desc: '1군 한 시즌 홈런 50개 이상', tone: 'red', chk: st => (st.hist || []).some(h => h.lvl === '1군' && h.bat && !h.bat.fut && (h.bat.HR || 0) >= 50),
      ico: ['..........', 'WWW.WWW...', 'W...W.W...', 'WWW.W.W...', '..W.W.W...', 'WWW.WWW...', '.......WW.', '......WWWW', '......WWWW', '.......WW.'] },
    { id: 'era1', name: '1점대 에이스', desc: '1군 한 시즌 평균자책점 1점대 (규정 이닝)', tone: 'navy', chk: st => (st.hist || []).some(h => h.lvl === '1군' && h.pit && !h.pit.fut && (h.pit.outs || 0) >= 432 && h.pit.ER * 27 / h.pit.outs < 2),
      ico: ['..........', '...WW.....', '..WWW.....', '...WW.....', '...WW.....', '...WW.....', '..WWWW....', '......WWW.', '.....WRWRW', '......WWW.'] },
    { id: 'three', name: '3개 리그 정복', desc: 'KBO·NPB·MLB 1군을 모두 뛴다', tone: 'green', chk: st => ['KBO', 'NPB', 'MLB'].every(l => (st.hist || []).some(h => h.lg === l && h.lvl === '1군')),
      ico: ['..........', '...RRRR...', '..RRRRRR..', '..RRRRRR..', '...RRRR...', 'BBBB..WWWW', 'BBBBBWWWWW', 'BBBBBWWWWW', '.BBB..WWW.', '..........'] },
    { id: 'age43', name: '불혹의 현역', desc: '43세 이상까지 현역으로 뛴다', tone: 'orange', chk: st => (st.final.retireAge || 0) >= 43,
      ico: ['...WWWW...', '..W....W..', '.W..W...W.', '.W..W...W.', '.W..WWW.W.', '.W......W.', '..W....W..', '...WWWW...', '..........', '..........'] },
    { id: 'late', name: '늦게 핀 꽃', desc: '드래프트 미지명이나 육성선수로 시작해 MVP를 받는다', tone: 'green', chk: st => (!st.me.draft || /육성/.test(String(st.me.draft.round))) && (st.car.aw.MVP || 0) >= 1,
      ico: ['...R.R....', '..RRYRR...', '...RRR....', '....G.....', '....G.GG..', '..GGG.G...', '....G.....', '..NNNNNN..', '...NNNN...', '..........'] },
    { id: 'retnum', name: '영구결번', desc: '명예의 전당 헌액 + 한 팀의 영구결번이 된다', tone: 'navy', chk: st => !!retiredNumber(st),
      ico: ['.WWWWWWWW.', '.W......W.', '.W.WWWW.W.', '.W.W..W.W.', '.W.WWWW.W.', '.W....W.W.', '.W.WWWW.W.', '.W......W.', '.WWWWWWWW.', '..........'] },
    // ---- 3차 추가분: 국가대표 · 누적 연봉 (earnings = 수수료 뗀 통산 수령액, 단위 만원) ----
    { id: 'intl8', name: '국가대표 단골', desc: '국제대회에 8번 이상 출전한다', tone: 'blue', chk: st => (st.car.intlRec || st.car.intl || []).length >= 8,
      ico: ['WWWWWWWWWW', 'WWWWWWWWWW', 'WWWRRWWWWW', 'WWRRBBWWWW', 'WWWBBWWWWW', 'WWWWWWWWWW', 'WWWWWWWWWW', 'N.........', 'N.........', 'N.........'] },
    ...[[100, 'green'], [300, 'blue'], [500, 'navy'], [1000, 'purple']].map(([e, tone]) => ({
      id: 'earn' + e, name: `누적 연봉 ${e.toLocaleString()}억`, desc: `통산 연봉+계약금 ${e.toLocaleString()}억 원 돌파`, tone,
      chk: st => ((st.final && st.final.earnings) || st.me.earnings || 0) >= e * 10000,
      ico: e >= 1000 ? ['..YYYYYY..', '.YYYYYYYY.', 'YYYWWWWYYY', 'YYWYYYYYYY', 'YYYWWWYYYY', 'YYYYYYWYYY', 'YYWWWWYYYY', '.YYYWYYYY.', '..YYYYYY..', '..........']
        : e >= 500 ? ['..........', '..YYYYYY..', '.YYYYYYYY.', '..YYYYYY..', '.YYYYYYYY.', '..YYYYYY..', '.YYYYYYYY.', '..YYYYYY..', '..........', '..........']
        : e >= 300 ? ['..........', '..........', '..YYYYYY..', '.YYYYYYYY.', '..YYYYYY..', '.YYYYYYYY.', '..YYYYYY..', '..........', '..........', '..........']
        : ['..........', '..........', '..........', '..YYYYYY..', '.YYYYYYYY.', '..YYYYYY..', '..........', '..........', '..........', '..........'],
    })),
    // ---- 66차: 보유 자금 · 투자 ----
    ...[[50, 'green'], [300, 'blue'], [1000, 'purple']].map(([e, tone]) => ({
      id: 'cash' + e, name: `보유 자금 ${e.toLocaleString()}억`, desc: `은퇴할 때 남은 자산 ${e.toLocaleString()}억 원 이상`, tone,
      chk: st => ((st.final && st.final.money && st.final.money.cash) || 0) >= e * 10000,
      ico: ['..........', '.YYYYYYYY.', '.YKKKKKKY.', '.YKYYYYKY.', '.YKYWWYKY.', '.YKYYYYKY.', '.YKKKKKKY.', '.YYYYYYYY.', '..........', '..........'],
    })),
    // ---- 빌드 106 (사용자 요청): 어려운 기록 · 재미 · 국제대회 통산 ----
    { id: 'hs30', name: '30-30', desc: '1군 한 시즌 홈런 30개와 도루 30개를 함께 넘긴다', tone: 'green', chk: st => seaB(st, b => (b.HR || 0) >= 30 && (b.SB || 0) >= 30),
      ico: ['..........', 'WWW.WWW...', '..W.W.W...', '.WW.W.W...', '..W.W.W...', 'WWW.WWW...', '..........', 'YYYYYYYYY.', '..........', '..........'] },
    { id: 'hs40', name: '40-40', desc: '1군 한 시즌 홈런 40개와 도루 40개를 함께 넘긴다', tone: 'purple', chk: st => seaB(st, b => (b.HR || 0) >= 40 && (b.SB || 0) >= 40),
      ico: ['..........', 'W.W.WWW...', 'W.W.W.W...', 'WWW.W.W...', '..W.W.W...', '..W.WWW...', '..........', 'YYYYYYYYY.', '.YYYYYYY..', '..........'] },
    { id: 'w20', name: '20승 투수', desc: '1군 한 시즌 20승을 거둔다', tone: 'navy', chk: st => seaP(st, p => (p.W || 0) >= 20),
      ico: ['..........', 'WWW.WWW...', '..W.W.W...', 'WWW.W.W...', 'W...W.W...', 'WWW.WWW...', '..........', '.Y..Y..Y..', '.YY.Y.YY..', '..YY.YY...'] },
    { id: 'k300', name: '300탈삼진', desc: '1군 한 시즌 탈삼진 300개를 잡는다', tone: 'red', chk: st => seaP(st, p => (p.K || 0) >= 300),
      ico: ['W..W...W..', 'W.W...W...', 'WW...W....', 'W.W...W...', 'W..W...W..', '..........', '..WWWW....', '.WRWWRW...', '.WRWWRW...', '..WWWW....'] },
    { id: 'sb500', name: '대도', desc: '통산 도루 500개를 넘긴다', tone: 'orange', chk: st => (st.car.bat.SB || 0) >= 500,
      ico: ['..........', '....WW....', '....WW....', '..WWWW....', '.W..WWW...', '...WW..W..', '..WW.W....', '.W....W...', 'W......WWW', '.......WWW'] },
    { id: 'journey', name: '저니맨', desc: '1군에서 6개 팀 이상 유니폼을 입는다', tone: 'green', chk: st => new Set((st.hist || []).filter(h => h.lvl === '1군' && h.teamId).map(h => h.teamId)).size >= 6,
      ico: ['...NNNN...', '...N..N...', '.NNNNNNNN.', '.NOONNOON.', '.NOONNOON.', '.NNNYYNNN.', '.NOONNOON.', '.NOONNOON.', '.NNNNNNNN.', '..........'] },
    { id: 'nomvp', name: '무관의 제왕', desc: '통산 WAR 60을 넘기고도 MVP를 한 번도 받지 못하고 은퇴한다', tone: 'navy', chk: st => (st.car.war || 0) >= 60 && !(st.car.aw.MVP || 0),
      ico: ['..........', 'W...WW...W', 'W.W.WW.W.W', 'W..W..W..W', 'W........W', 'W........W', 'WWWWWWWWWW', '..........', '..........', '..........'] },
    { id: 'noring', name: '반지 없는 전설', desc: '리그 우승 없이 명예의 전당에 헌액된다 (국제대회 우승은 상관없다)', tone: 'purple', chk: st => !!(st.final.hof && st.final.hof.in) && !(st.car.aw.KS || 0),
      ico: ['...WWWW...', '..W....W..', '.W......W.', '.W......W.', '..........', '.W......W.', '..W....W..', '...WWWW...', '..........', '..........'] },
    { id: 'intlAvg', name: '국제용 방망이', desc: '국제대회 통산 타율 3할 3푼 5리 이상 (60타석 이상)', tone: 'red', chk: st => { const t = intlSum(st, 'bat', ['PA', 'AB', 'H']); return t.PA >= 60 && t.AB > 0 && t.H / t.AB >= 0.335; },
      ico: ['........NN', '.......NN.', '......NN..', '.....NN...', '....NN....', '...NN.....', '..N..RRBB.', '.N...RRBB.', 'N....RRBB.', '..........'] },
    { id: 'intlEra', name: '국제용 에이스', desc: '국제대회 통산 평균자책점 1점대 이하 (20이닝 이상)', tone: 'blue', chk: st => { const t = intlSum(st, 'pit', ['outs', 'ER']); return t.outs >= 60 && t.ER * 27 / t.outs < 2; },
      ico: ['...WWWW...', '..WWWWWW..', '.WRWWWWRW.', '.WRWWWWRW.', '.WRWWWWRW.', '..WWWWWW..', '...WWWW...', '..........', '.RRRRBBBB.', '..........'] },
    // ---- 빌드 106: 직접 플레이(커리어모드·랭킹전) · 랭킹전 — 은퇴 때가 아니라 그 자리에서 준다 (GG.award) ----
    { id: 'ppHit', name: '첫 손맛', desc: '커리어모드·랭킹전 직접 플레이로 첫 안타를 친다', tone: 'green',
      ico: ['.......NN.', '......NN..', '.....NN...', '....NN....', '...NN.....', '..NN..WW..', '.NN..WRRW.', 'NN...WRRW.', '......WW..', '..........'] },
    { id: 'ppHR', name: '내 손으로 넘겼다', desc: '커리어모드·랭킹전 직접 플레이로 홈런을 친다', tone: 'red',
      ico: ['.......WW.', '......WRRW', '.......WW.', '.....Y....', '...Y......', '.Y........', 'GGGGGGGGGG', 'GWGGWGGWGG', 'GGGGGGGGGG', '..........'] },
    { id: 'ppWalk', name: '끝내기의 주인공', desc: '커리어모드·랭킹전 직접 플레이로 끝내기 안타를 친다', tone: 'gold',
      ico: ['.B..W..R..', '..B.W.R...', '...BWR....', '.YYYWYYY..', '...RWB....', '..R.W.B...', '.R..W..B..', '..........', '..WWWWW...', '...WWW....'] },
    { id: 'ppK10', name: '내 손으로 삼진 10개', desc: '커리어모드·랭킹전에서 직접 던져 한 경기에 삼진 10개를 잡는다', tone: 'purple',
      ico: ['.W..W.WWW.', 'WW..W.W.W.', '.W..W.W.W.', '.W..W.W.W.', 'WWW.W.WWW.', '..........', 'R..R.R..R.', 'R.R..R.R..', 'RR...RR...', 'R.R..R.R..'] },
    { id: 'ppChamp', name: '마지막 공까지', desc: '커리어모드에서 우승이 정해지는 경기를 직접 뛰어 이긴다 (리그 우승·국제대회 결승)', tone: 'orange',
      ico: ['.YYYYYYYY.', 'Y.YYYYYY.Y', 'Y.YYYYYY.Y', '.YYYWWYYY.', '..YYWWYY..', '...YYYY...', '....YY....', '....YY....', '..NNNNNN..', '..........'] },
    { id: 'rkWin', name: '랭킹전 첫 승리', desc: '온라인 랭킹전 시리즈에서 처음 이긴다', tone: 'green',
      ico: ['..........', '....WW....', '...WWW....', '....WW....', '....WW....', '....WW....', '...WWWW...', '..........', 'YYYYYYYYYY', '..........'] },
    { id: 'rkRow5', name: '연승 행진', desc: '온라인 랭킹전 한 시즌에 시리즈 5연승을 한다', tone: 'orange',
      ico: ['....R.....', '...RR..R..', '..RRR.RR..', '..ROORRR..', '.RROOOOR..', '.ROOYYOR..', '.ROYYYOR..', '..ROYYOR..', '...RRRR...', '..........'] },
    { id: 'rkSweep', name: '스윕', desc: '온라인 랭킹전 시리즈를 3전 전승으로 이긴다', tone: 'blue',
      ico: ['........NN', '.......NN.', '......NN..', '.....NN...', '....NN....', '..YYYY....', '.YYYYYY...', 'YYYYYY....', 'Y.Y.Y.....', '..........'] },
    { id: 'rkOwn', name: '내가 키운 라인업', desc: '타자 9명과 선발투수를 모두 보관함 선수로 채우고 랭킹전 시리즈를 이긴다', tone: 'gold',
      ico: ['..........', '.RR.BB.GG.', '.RR.BB.GG.', 'RRRBBBGGG.', 'RRRBBBGGG.', '..........', '.YYYYYYYY.', '..YYYYYY..', '...YYYY...', '..........'] },
    { id: 'investGod', name: '투자의 신', desc: '고위험 투자에 성공한다', tone: 'orange', chk: st => !!(st.final && st.final.money && st.final.money.investGod),
      ico: ['.........W', '........WW', '.......W.W', '......W...', '.W...W....', 'W.W.W.....', '...W......', '..........', 'YYYYYYYYYY', '..........'] },
  ];
  // 홈에서 보여 주는 순서 (커리어 정점 → 개인 수상 → 우승·국제대회 → 타자 → 투수 → 여정)
  const BADGE_ORDER = ['ppHit', 'ppHR', 'ppWalk', 'ppK10', 'ppChamp', 'rkWin', 'rkSweep', 'rkRow5', 'rkOwn','top50', 'hof', 'retnum', 'unanimous', 'season50', 'war100', 'ggAll', 'ggSeason', 'mvp', 'mvp4', 'gg5', 'roy', 'roymvp', 'titles10',
    'ring', 'dynasty', 'ws', 'smvp', 'wbc', 'og', 'hr500', 'hit3000', 'sb500', 'avg400', 'hr50', 'hs30', 'hs40', 'w200', 'k3000', 'sv400', 'era1', 'w20', 'k300',
    'intl8', 'intlAvg', 'intlEra', 'tw', 'mlb', 'three', 'oneclub', 'journey', 'age43', 'underdog', 'late', 'nomvp', 'noring', 'earn100', 'earn300', 'earn500', 'earn1000', 'cash50', 'cash300', 'cash1000', 'investGod'];
  BADGES.sort((a, b) => BADGE_ORDER.indexOf(a.id) - BADGE_ORDER.indexOf(b.id));
  // ---------- 65차: 영구결번 ----------
  //   명예의 전당 헌액 + 한 팀(T)에서: 1군 8시즌 이상 · WAR 40 이상 · T 소속으로 골든글러브 2회 이상
  //   + T와 같은 리그 안에서는 '22세가 되고 주전을 잡은 뒤'부터 T에서만 뛰어야 한다 (해외 리그로 나갔다 오는 건 괜찮지만 돌아올 때도 T)
  //   주전 기록(h.starter)이 없는 예전 저장은 22세 기준만 본다
  function retiredNumber(st) {
    const f = st.final; if (!f || !f.hof || !f.hof.in) return null;
    const PRO = ['KBO', 'NPB', 'MLB'];
    const H = (st.hist || []).filter(h => h.teamId && PRO.indexOf(h.lg) >= 0);
    const ones = H.filter(h => h.lvl === '1군');
    const teamOf = {}; H.forEach(h => { teamOf[h.year] = h.teamId; });
    const hasStarter = H.some(h => h.starter != null);
    const y22 = (H.find(h => h.age >= 22) || {}).year, yS = hasStarter ? (H.find(h => h.starter) || {}).year : null;
    const cut = Math.max(y22 || 9999, yS == null ? -1 : yS);   // 둘 다 지난 해부터 제한
    const by = {}; ones.forEach(h => { const b = by[h.teamId] = by[h.teamId] || { n: 0, war: 0, name: h.team, lg: h.lg }; b.n++; b.war += +h.war || 0; b.name = h.team; });
    const ggYears = AWL(st).map(a => /^(\d{4}) (투수 )?골든글러브$/.exec(a)).filter(Boolean).map(m => +m[1]);
    const cand = Object.keys(by).sort((a, b) => by[b].n - by[a].n || by[b].war - by[a].war);
    for (const T of cand) {
      const b = by[T];
      if (b.n < 8 || b.war < 40) continue;
      if (ggYears.filter(y => teamOf[y] === T).length < 2) continue;
      if (H.some(h => h.lg === b.lg && h.year >= cut && h.teamId !== T)) continue;   // 같은 리그 이적 불가
      return { teamId: T, team: b.name, num: st.me.num, lg: b.lg };
    }
    return null;
  }
  // 65차: 뱃지 도입 전에 역대 TOP50에 든 선수 — 이 기기 기록실(은퇴 기록)과 서버 역대 TOP50을 이름·점수로 맞춰 보고 한 번만 소급
  const KEY_BACKFILL = 'dugout_badge_backfill1';
  function backfillTop50() {
    if (!LB_ON || store.get(KEY_BACKFILL, false)) return;
    if (myBadges().top50) { store.set(KEY_BACKFILL, true); return; }
    const recs = (store.get(KEY_REC, []) || []).filter(r => r && r.name && r.score != null && !r.online);
    if (!recs.length) { store.set(KEY_BACKFILL, true); return; }
    lbFetch(`top50?select=id,name,score&order=score.desc,id.asc&limit=${ALL_MAX}`).then(rows => {
      if (!Array.isArray(rows)) return;
      let hit = null;
      rows.forEach((x, i) => { if (!hit) { const r = recs.find(r => r.name === x.name && Math.round(r.score) === Math.round(+x.score)); if (r) hit = { r, rank: i + 1 }; } });
      if (hit && giveBadge(null, 'top50', { at: hit.r.date || Date.now(), who: hit.r.name, rank: hit.rank }) && App.view === 'home') render();
      store.set(KEY_BACKFILL, true);
    }).catch(() => { });   // 실패하면 다음 접속 때 다시
  }
  // 2026-12-07: 서버의 6000점 상한에 막혀 순위표에 못 올라간 기록 — 이 기기에 남은 기록(이름·카드)을 한 번 다시 올린다 (은퇴한 날짜 그대로)
  //   서버 상한을 푸는 SQL(supabase-nocap.sql)이 아직이면 실패하고, 다음에 홈에 올 때 다시 시도한다
  const KEY_RESEND = 'dugout_lb_resend1', RESEND = { from: Date.parse('2026-12-07T00:00:00+09:00'), to: Date.parse('2026-12-10T00:00:00+09:00'), over: 6000 };
  let resendBusy = false;
  function resendHigh() {
    if (!statOK() || resendBusy) return;
    const done = store.get(KEY_RESEND, []), key = r => r.date + '|' + r.score;
    const todo = (store.get(KEY_REC, []) || []).filter(r => r && r.name && r.card && !r.online && r.score > RESEND.over && r.date >= RESEND.from && r.date < RESEND.to && done.indexOf(key(r)) < 0);
    if (!todo.length) return;
    resendBusy = true;
    const one = r => lbFetch(`top50?select=id&name=eq.${encodeURIComponent(r.name)}&score=eq.${r.score}&limit=1`)
      .then(x => x && x.length ? null : lbFetch('top50', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ name: r.name, pos: r.pos, two_way: !!r.twoWay, score: r.score, war: Math.round(r.war * 10) / 10, hof: !!r.hof, avatar: r.card.avatar, color: r.card.color, card: r.card, created_at: new Date(r.date).toISOString() }) }).then(() => { App.lb.at = 0; }))
      .then(() => { done.push(key(r)); store.set(KEY_RESEND, done); }, () => { });
    todo.reduce((q, r) => q.then(() => one(r)), Promise.resolve()).then(() => { resendBusy = false; if (App.view === 'home' && !App.lb.at) render(); });
  }
  function ensureRetNum(st) { const f = st && st.final; if (!f) return null; if (f.retNum === undefined) { try { f.retNum = retiredNumber(st); } catch (e) { f.retNum = null; } } return f.retNum; }
  // 시즌 뱃지 판정 대기 —은퇴 때 들면 적어 두고, 시즌(한국 시간 하루)이 끝난 뒤 접속하면 서버에서 최종 순위를 읽어 판정
  const KEY_BADGE_WAIT = 'dugout_badges_wait';
  function waitBadge(id, info) { const w = store.get(KEY_BADGE_WAIT, []); if (!Array.isArray(w) || w.some(x => x.id === id && x.end === info.end)) return; w.push(Object.assign({ id }, info)); store.set(KEY_BADGE_WAIT, w); }
  function judgeSeasonBadges() {
    const w = store.get(KEY_BADGE_WAIT, []); if (!Array.isArray(w) || !w.length || !LB_ON) return;
    //   시즌 중에 들어와도 한 번씩 확인해서 이미 밀려났으면 대기에서 뺀다
    //   (시즌이 끝난 뒤에는 서버가 그날 기록 일부를 지우므로, 시즌 중 확인이 더 정확하다)
    const now = Date.now(), due = w.filter(x => !myBadges()[x.id]);
    if (!due.length) { store.set(KEY_BADGE_WAIT, []); return; }
    const range = x => `created_at=gte.${new Date(x.start).toISOString()}&created_at=lt.${new Date(x.end).toISOString()}`;
    Promise.all(due.map(x => {
      const q = x.id === 'season50' ? `top50?select=id&${range(x)}&score=gt.${x.score}&limit=50`
        : `top50?select=id&${range(x)}&or=(lpos.eq.${x.lp},and(lpos.is.null,pos.eq.${x.lp}))&score=gt.${x.score}&limit=5`;
      return lbFetch(q).then(r => ({ x, ok: Array.isArray(r) && r.length < (x.id === 'season50' ? 50 : x.lp === 'OF' ? 3 : 1) }), () => ({ x, ok: null }));
    })).then(rs => {
      let left = store.get(KEY_BADGE_WAIT, []), got = false;
      for (const { x, ok } of rs) {
        if (ok == null) continue;
        const done = now >= x.end;
        if (ok && !done) continue;   // 아직 시즌 중이고 순위 안 → 계속 대기
        left = left.filter(y => !(y.id === x.id && y.end === x.end));
        if (ok && done && giveBadge(null, x.id, { at: x.end - 1, who: x.who })) got = true;
      }
      store.set(KEY_BADGE_WAIT, left);
      if (got && App.view === 'home') render();
    });
  }
  // 메달 색 [밝은, 기본, 진한, 테두리]
  const BTONE = { gold: ['#ffe9a3', '#e0b341', '#b8862a', '#7a5a14'], blue: ['#9cc4ff', '#3d7be0', '#2a5bb0', '#173a75'], navy: ['#8ea4d6', '#2e4a8a', '#1f3566', '#101d3d'],
    red: ['#ffa8a0', '#d9483b', '#a8322a', '#6e1b16'], green: ['#a8e6a3', '#3f9d4a', '#2c7436', '#174420'], purple: ['#d4b3ff', '#8a4fd6', '#6534a8', '#3c1a6e'], orange: ['#ffd29a', '#e88a2c', '#b8641c', '#7a3e0c'] };
  const BPAL = { W: '#ffffff', K: '#2a2a33', Y: '#ffd84a', R: '#e2443a', B: '#3d7be0', G: '#4cb050', N: '#8a5a32', O: '#ff9a2e' };
  // 16×16 도트 메달
  function drawBadge(cv, b, on) {
    const N = 16, c = cv.getContext('2d'); cv.width = N; cv.height = N; c.clearRect(0, 0, N, N);
    const inC = (x, y) => (x - 7.5) ** 2 + (y - 7.5) ** 2 <= 7.6 ** 2;
    const T = on ? BTONE[b.tone] || BTONE.gold : ['#d6d0c4', '#bdb5a6', '#a39b8b', '#8a8274'];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!inC(x, y)) continue;
      const edge = !inC(x - 1, y) || !inC(x + 1, y) || !inC(x, y - 1) || !inC(x, y + 1);
      const d = (x - 5) ** 2 + (y - 5) ** 2;
      c.fillStyle = edge ? T[3] : d < 10 ? T[0] : (x + y > 19 ? T[2] : T[1]);
      c.fillRect(x, y, 1, 1);
    }
    (b.ico || []).forEach((row, y) => { for (let x = 0; x < row.length; x++) { const ch = row[x]; if (ch === '.') continue; c.fillStyle = on ? BPAL[ch] || '#fff' : (ch === 'K' ? '#8a8274' : '#9a9284'); c.fillRect(x + 3, y + 3, 1, 1); } });
  }
  function checkBadges(st) { for (const b of BADGES) if (b.chk) { try { if (b.chk(st)) giveBadge(st, b.id); } catch (e) { } } }
  function myBadges() { const b = store.get(KEY_BADGE, {}); return b && typeof b === 'object' ? b : {}; }
  function giveBadge(st, id, extra) {
    const b = myBadges(); if (b[id]) return false;
    b[id] = Object.assign({ at: Date.now(), who: st && st.final ? st.final.name : '' }, extra || {});
    store.set(KEY_BADGE, b);
    if (st) st._newBadges = (st._newBadges || []).concat([id]);
    return true;
  }
  // 빌드 106: 경기 중·시리즈 뒤에 바로 주는 뱃지 — 받으면 아래쪽에 잠깐 알린다. ms: 결과 장면이 끝난 뒤에 뜨게 늦추는 시간
  let badgeQ = [], badgeT = null;
  function awardNow(id, who, ms) {
    if (!BADGES.some(b => b.id === id) || !giveBadge(null, id, { who: who || '' })) return false;
    setTimeout(() => { badgeQ.push(id); if (!badgeT) badgeToast(); }, ms || 0); return true;
  }
  function badgeToast() {
    const old = document.getElementById('badge-toast'); if (old) old.remove();
    const x = BADGES.find(b => b.id === badgeQ[0]); badgeQ.shift(); if (!x) { badgeT = null; return; }
    const t = document.createElement('div'); t.id = 'badge-toast'; t.setAttribute('role', 'status');
    t.innerHTML = `<canvas class="badge-pix" width="16" height="16"></canvas><span><span class="tiny">🎖️ 새 뱃지</span><b>${esc(x.name)}</b></span>`;
    document.body.appendChild(t); drawBadge(t.querySelector('canvas'), x, true);
    badgeT = setTimeout(badgeToast, 3200);
  }
  function badgePanel() {
    const mine = myBadges(), got = BADGES.filter(x => mine[x.id]).length;
    const waitL = store.get(KEY_BADGE_WAIT, []), waiting = id => Array.isArray(waitL) && waitL.some(w => w.id === id);
    const day = t => { const d = new Date(t); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; };
    return `<div class="panel badge-panel"><h3>내 뱃지 <span class="tiny muted">${got} / ${BADGES.length} · 기기 기준으로 기록됩니다 · 옆으로 밀어서 보기</span></h3>
      <div class="badge-grid">${BADGES.filter(x => mine[x.id]).sort((a, b) => mine[b.id].at - mine[a.id].at).concat(BADGES.filter(x => !mine[x.id])).map(x => {   /* 획득한 것(최근 순) → 미획득 순서 */ const m = mine[x.id]; return `<div class="badge ${m ? 'on' : 'off'} tone-${x.tone}" data-act="badge-info" data-v="${x.id}" role="button" tabindex="0">
        <canvas class="badge-pix" data-badge="${x.id}" data-on="${m ? 1 : 0}" width="16" height="16"></canvas>
        <b class="badge-name">${esc(x.name)}</b>
        <span class="badge-desc tiny">${esc(x.desc)}</span>
        ${m ? `<span class="badge-when tiny" title="${m.who ? esc(m.who) : ''}">${day(m.at)}${m.rank ? ` · ${m.rank}위` : m.who ? ` · ${esc(m.who)}` : ''}</span>` : waiting(x.id) ? '<span class="badge-when tiny">판정 대기 중</span>' : '<span class="badge-when tiny muted">미획득</span>'}
      </div>`; }).join('')}</div></div>`;
  }
  // 빌드 105 (사용자 요청): 뱃지를 누르면 설명 전체를 창으로
  function badgeModal(id) {
    const x = BADGES.find(b => b.id === id); if (!x) return;
    const m = myBadges()[id], waitL = store.get(KEY_BADGE_WAIT, []), wt = Array.isArray(waitL) && waitL.some(w => w.id === id), d = m && new Date(m.at);
    $modal.innerHTML = `<div class="notice-overlay" data-act="badge-close" role="dialog" aria-modal="true" aria-labelledby="badge-pop-title"><div class="notice-pop badge-pop tone-${x.tone}">
      <canvas class="badge-pix big" width="16" height="16"></canvas>
      <h3 id="badge-pop-title">${esc(x.name)}</h3>
      <p class="badge-pop-desc">${esc(x.desc)}</p>
      <div class="small ${m ? 'badge-pop-got' : 'muted'}">${m ? `🏅 ${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} 획득${m.rank ? ` · ${m.rank}위` : ''}${m.who ? ` · ${esc(m.who)}` : ''}` : wt ? '판정 대기 중' : '아직 못 받은 뱃지입니다'}</div>
      <button class="btn go block" data-act="badge-close" style="margin-top:12px">확인</button>
    </div></div>`;
    const cv = $modal.querySelector('canvas.badge-pix'); if (cv) drawBadge(cv, x, !!m);
  }
  const recKey = (r, i) => r.online ? 'o' + r.id : String(r.date || 'r' + i);
  function rankPanel(recs, o) {
    const max = o.max, top = recs.slice().sort((a, b) => b.score - a.score).slice(0, max);
    const head = `<h3>${esc(o.title)} <span class="tiny muted">${esc(o.sub)}</span></h3>${o.note ? `<div class="tiny muted" style="margin:-4px 0 6px">${esc(o.note)}</div>` : ''}`;
    if (!top.length) return `<div class="panel rank50">${head}
      ${o.podium ? `<div class="podium empty">${[[1, 'silver'], [0, 'gold'], [2, 'bronze']].map(([i, m]) => `<div class="pod pod-${m}"><div class="pod-who"><b class="pod-name muted">?</b></div><div class="pod-step"><span>${i + 1}</span></div></div>`).join('')}</div>` : ''}
      <div class="muted small" style="margin-top:8px">${LB_ON && !App.lb.list && !App.lb.err ? '순위를 불러오는 중…' : o.empty}</div></div>`;
    const MEDAL = ['gold', 'silver', 'bronze'], MNAME = ['금', '은', '동'];
    const who = r => `${esc(Sim.POSNAME[r.pos] || r.pos)}${r.twoWay ? '·이도류' : ''}${r.hof ? ' · 명전' : ''}`;
    const hasCard = r => !!(r.card || r.online);
    const pod = o.podium ? [1, 0, 2].filter(i => top[i]).map(i => {
      const r = top[i], m = MEDAL[i], c = r.card;
      const av = r.online ? r.avatar : c ? c.avatar : (r.date || 1) % 99991, col = r.online ? r.color : c ? c.color : '#3d4a5c';
      return `<div class="pod pod-${m}">
        <button class="pod-who" data-act="reccard" data-v="${esc(recKey(r, i))}" ${hasCard(r) ? '' : 'disabled'} aria-label="${i + 1}위 ${esc(r.name)} ${r.score}점${hasCard(r) ? ' — 카드 보기' : ''}">
          <span class="pod-fig"><canvas class="pod-av" width="16" height="16" data-av="${+av || 1}" data-color="${esc(col)}"></canvas>
            <span class="pod-medal" title="${MNAME[i]}메달"><i class="rb rb-l"></i><i class="rb rb-r"></i><b>${i + 1}</b></span></span>
          <b class="pod-name">${esc(r.name)}</b><span class="pod-score num">${r.score}</span><span class="tiny muted">${who(r)}</span>
        </button>
        <div class="pod-step"><span>${i + 1}</span></div></div>`;
    }).join('') : '';
    const from = o.podium ? 3 : 0;
    const rest = top.slice(from).map((r, j) => { const i = j + from; return `<button class="rank-row" data-act="reccard" data-v="${esc(recKey(r, i))}" ${hasCard(r) ? '' : 'disabled'}><b class="num rk">${i + 1}</b><span class="spacer"><b>${esc(r.name)}</b> <span class="muted tiny">${who(r)} · WAR ${f1(r.war)}</span></span><b class="num">${r.score}</b></button>`; }).join('');
    return `<div class="panel rank50">${head}
      ${pod ? `<div class="podium">${pod}</div>` : ''}
      ${rest ? `<div class="rank-list">${rest}</div>` : ''}
      ${o.foot ? `<div class="tiny muted" style="margin-top:6px">${esc(o.foot)}</div>` : ''}</div>`;
  }
  // 이 기기 기록에서 이번 시즌(오늘) 기록만
  const inSeason = r => (r.date || 0) >= seasonInfo().start;
  // 홈 순위표 2개: 역대 TOP 20(시상대) + 이번 시즌 TOP 50 (온라인이면 전체 플레이어, 아니면 이 기기 기록)
  function homeBoard(recs) {
    const S = seasonInfo(), left = `새 시즌까지 ${leftText(S.end - Date.now())}`;
    let all = recs, season = recs.filter(inSeason), sub = '이 기기 기록';
    if (LB_ON) {
      lbLoad();
      if (App.lb.list) { all = App.lb.list; season = App.lb.season || []; sub = '전체 플레이어'; }
      else if (!App.lb.err) { all = []; season = []; sub = '전체 플레이어'; }
      else sub = '온라인 연결 실패 · 이 기기 기록';
    }
    return rankPanel(all, { title: '명예의 전당 [역대 TOP50]', sub, max: ALL_MAX, podium: true, empty: '아직 기록이 없다. 시상대 맨 위에 서 보자.', foot: '이름을 누르면 야구카드를 볼 수 있다.' })
      + rankPanel(season, { title: '시즌 최고점수 TOP 50', sub, max: SEASON_MAX, podium: true, /* 53차: 시즌 순위도 1~3위 시상대 */ note: `매일 밤 12시(한국 시간) 새 시즌 · ${left}`, empty: '이번 시즌 기록이 아직 없다. 첫 번째 주인공이 되어 보자.' });
  }
  // 61차: 골든글러브 라인업 — 포지션마다 커리어 점수 1위(외야는 1~3위)를 야구장에 세운다
  // 62차: 역대 라인업 + 이번 시즌(오늘) 라인업
  App.lu = { list: null, season: null, at: 0, loading: false, err: false, tab: 'all' };
  function lineupLoad() {
    if (!LB_ON || App.lu.loading || (App.lu.at && Date.now() - App.lu.at < 60000)) return;
    App.lu.loading = true;
    const since = new Date(seasonInfo().start).toISOString();
    const q = (cols, extra) => lbFetch(`top50?select=${cols}&order=score.desc,id.asc&limit=300${extra || ''}`);
    const both = cols => Promise.all([q(cols), q(cols, `&created_at=gte.${since}`)]);
    both('id,name,pos,lpos,two_way,score,avatar,color').catch(() => both('id,name,pos,two_way,score,avatar,color'))   // lpos 칸이 아직 없으면 pos 로
      .then(([rows, srows]) => { const m = r => Object.assign(lbRow(r), { lpos: r.lpos || null }); App.lu.list = (rows || []).map(m); App.lu.season = (srows || []).map(m); App.lu.err = false; })
      .catch(() => { App.lu.err = true; })
      .then(() => { App.lu.loading = false; App.lu.at = Date.now(); if (App.view === 'lineup') render(); });
  }
  function lineupPick(rows) {
    const by = {};
    for (const r of rows.slice().sort((a, b) => b.score - a.score)) {
      const p = r.lpos || (r.pos === 'CL' ? 'RP' : r.pos);
      if (LINEUP_POS.indexOf(p) < 0) continue;
      (by[p] = by[p] || []).push(r);
    }
    // 좌익·중견·우익: 그 자리 1위와 예전 외야(OF) 기록 중 점수가 높은 쪽
    const old = (by.OF || []).slice();
    for (const x of ['CF', 'LF', 'RF']) {
      const a = (by[x] || [])[0], b = old[0];
      by[x] = b && (!a || b.score > a.score) ? [old.shift()] : a ? [a] : [];
    }
    return by;
  }
  // 빌드 129 (사용자 요청): 홈의 [명예의 전당] 하나로 들어와 위에서 고른다
  const hallShell = (on, body) => pageShell('명예의 전당', `<div class="seg" style="margin-bottom:12px">${[['lineup', '🧤 골든글러브'], ['records', '📖 역대 기록'], ['mgrs', '🧢 감독']].map(([k, t]) => `<button class="${k === on ? 'on' : ''}" aria-pressed="${k === on}" data-act="page" data-v="${k}">${t}</button>`).join('')}</div>${body}`);
  // 감독 명예의 전당 (사용자 요청 2026-12-30). 점수는 mgr.js mgSc, 이 기기의 기록만
  function viewMgrs() {
    const D = window.Mgr ? Mgr.hofList() : [], N = window.Mgr ? Mgr.HOFS : 2000, H = D.filter(r => r.hof), W = D.filter(r => !r.hof), no = '<div class="small muted">아직 없다</div>';
    const row = (r, i) => `<details class="hm"><summary>${i == null ? '' : `<i class="hm-n n${i + 1}">${i + 1}</i>`}<span class="hm-t"><b>${esc(r.n)}</b>${r.on ? '<em>현역</em>' : ''}<small>${esc(r.tms)} · ${r.y0}~${r.y1}</small><small>${r.yr}시즌 ${r.w}승 ${r.l}패 · 우승 ${r.ks}번</small>${r.hof ? '' : `<span class="hm-b" role="img" aria-label="${N}점 가운데 ${r.sc}점"><i style="width:${Math.min(100, r.sc / N * 100)}%"></i></span>`}</span><b class="num hm-s">${r.sc.toLocaleString()}${r.hof ? '' : `<small>/ ${N.toLocaleString()}</small>`}</b></summary><div class="hm-d">${r.rows.map(x => `<p><span>${x[0]} ${x[1]}</span><b class="num">${x[2].toLocaleString()}</b></p>`).join('')}</div></details>`;
    return hallShell('mgrs', `<div class="panel"><h3>감독 명예의 전당</h3>${H.map(row).join('') || no}</div>${W.length ? `<div class="panel"><h3>도전 중인 감독</h3>${W.map(r => row(r)).join('')}</div>` : ''}`);
  }
  function viewLineup() {
    const tab = App.lu.tab === 'season' ? 'season' : 'all';
    let rows = null, sub = '전체 플레이어';
    if (LB_ON) { lineupLoad(); if (App.lu.list) rows = tab === 'season' ? App.lu.season || [] : App.lu.list; else if (App.lu.err) sub = '온라인 연결 실패 · 이 기기 기록'; }
    if (!rows && (!LB_ON || App.lu.err)) {
      rows = store.get(KEY_REC, []).filter(r => tab === 'all' || inSeason(r)).map(r => ({ name: r.name, pos: r.pos, twoWay: r.twoWay, score: r.score, avatar: r.card ? r.card.avatar : 1, color: r.card ? r.card.color : '#3d4a5c' }));
      if (!LB_ON) sub = '이 기기 기록';
    }
    const tabs = `<div class="lg-pick" style="margin-bottom:8px">${[['all', '역대 골든글러브'], ['season', '시즌 골든글러브']].map(([k, t]) => `<button class="${tab === k ? 'on' : ''}" data-act="lu-tab" data-v="${k}">${t}</button>`).join('')}</div>`;
    if (!rows) return hallShell('lineup', `${tabs}<div class="panel muted small">라인업을 불러오는 중…</div>`);
    const by = lineupPick(rows);
    const slot = (r, label, cls) => `<div class="lu-slot ${cls}">${r
      ? `<canvas class="pod-av lu-av" width="16" height="16" data-av="${+r.avatar || 1}" data-color="${esc(r.color || '#3d4a5c')}"></canvas>
         <b class="lu-name">${esc(r.name)}</b><span class="lu-score num">${r.score.toLocaleString()}점</span>
         <span class="lu-pos">${label}${r.twoWay ? '<i class="lu-tw">이도류</i>' : ''}</span>`
      : `<div class="lu-empty">?</div><span class="lu-pos">${label}</span>`}</div>`;
    const field = `<div class="lu-field">
      <svg class="lu-bg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M50 98 L2 50 Q50 -6 98 50 Z" class="lu-grass"/>
        <path d="M50 92 L24 66 L50 40 L76 66 Z" class="lu-dirt"/>
        <path d="M50 86 L30 66 L50 46 L70 66 Z" class="lu-infield"/>
        <circle cx="50" cy="64" r="4" class="lu-dirt"/>
        <path d="M50 98 L2 50 M50 98 L98 50" class="lu-line"/>
      </svg>
      ${slot(by.CF[0], '중견수', 'lu-cf')}${slot(by.LF[0], '좌익수', 'lu-lf')}${slot(by.RF[0], '우익수', 'lu-rf')}
      ${slot((by.SS || [])[0], '유격수', 'lu-ss')}${slot((by['2B'] || [])[0], '2루수', 'lu-2b')}
      ${slot((by['3B'] || [])[0], '3루수', 'lu-3b')}${slot((by['1B'] || [])[0], '1루수', 'lu-1b')}
      ${slot((by.SP || [])[0], '선발투수', 'lu-sp')}${slot((by.C || [])[0], '포수', 'lu-c')}
    </div>
    <div class="lu-bench">${slot((by.DH || [])[0], '지명타자', 'lu-dh')}${slot((by.RP || [])[0], '불펜투수', 'lu-rp')}</div>`;
    const S = seasonInfo();
    const head = tab === 'season' ? `오늘 은퇴한 선수 중 포지션별 커리어 점수 1위 · 새 시즌까지 ${leftText(S.end - Date.now())}` : '역대 포지션별 커리어 점수 1위';
    return hallShell('lineup', `${tabs}<div class="panel lu-panel"><div class="tiny muted" style="margin-bottom:8px">${head} · ${esc(sub)} · 이도류는 처음 고른 포지션</div>${field}</div>`);
  }
  // ---------- 부문별 역대 기록 (빌드 128 사용자 요청) ----------
  //   서버 supabase-records.sql: rec_book(부문 기록) · rec_card(카드) · rec_submit. 부문마다 30위까지, 한 선수는 한 부문에 한 번
  const REC_CAT = [['hr', '홈런', 'B', '개'], ['h', '안타', 'B', '개'], ['rbi', '타점', 'B', '점'], ['sb', '도루', 'B', '개'], ['avg', '타율', 'B', ''], ['ops', 'OPS', 'B', ''], ['w', '다승', 'P', '승'], ['k', '탈삼진', 'P', '개'], ['sv', '세이브', 'P', '개'], ['hld', '홀드', 'P', '개'], ['era', '평균자책점', 'P', ''], ['war', 'WAR', 'A', '']];
  const REC_SC = { c: '통산', s: '한 시즌' }, KEY_RUNS = 'dugout_runs', KEY_RWAIT = 'dugout_rec_wait', REC_MAX = 30;
  const recTxt = (c, v) => { v = +v || 0; const d = REC_CAT.find(x => x[0] === c); return c === 'avg' || c === 'ops' ? r3(v) : c === 'era' ? f2(v) : c === 'war' ? f1(v) : Math.round(v).toLocaleString() + (d ? d[3] : ''); };
  function recVals(b, p, ab, ip) {   // 규정(타석 ab · 아웃 ip)을 못 채우면 타율·OPS·평균자책점은 뺀다
    const o = {}, R = x => Math.round(+x || 0), put = (k, v) => { if (isFinite(v) && (v > 0 || k === 'era')) o[k] = Math.round(v * 1000) / 1000; };
    if (b && b.PA) { put('hr', R(b.HR)); put('h', R(b.H)); put('rbi', R(b.RBI)); put('sb', R(b.SB)); if (b.PA >= ab) { put('avg', Sim.AVG(b)); put('ops', Sim.OPS(b)); } }
    if (p && p.outs) { put('w', R(p.W)); put('k', R(p.K)); put('sv', R(p.SV)); put('hld', R(p.HLD)); if (p.outs >= ip) put('era', Math.round(Sim.ERA(p) * 100) / 100); }
    return o;
  }
  function recList(st) {   // 은퇴한 선수의 통산 12개 + 한 시즌 12개 (한 시즌은 가장 좋은 해)
    const f = st.final, out = [], best = {}, t10 = w => Math.round((+w || 0) * 10) / 10;
    const c = recVals(f.bat, f.pit, 3000, 3000); if (f.war > 0) c.war = t10(f.war);
    for (const k in c) out.push({ s: 'c', c: k, v: c[k], t: String(f.mainTeamName || '').slice(0, 20) });
    for (const h of st.hist || []) {
      if (h.lvl !== '1군' || h.war == null) continue;
      const o = recVals(h.bat && !h.bat.fut ? h.bat : null, h.pit && !h.pit.fut ? h.pit : null, 440, 432); if (h.war > 0) o.war = t10(h.war);
      for (const k in o) if (!best[k] || (k === 'era' ? o[k] < best[k].v : o[k] > best[k].v)) best[k] = { s: 's', c: k, v: o[k], y: h.year, t: String(h.team || '').slice(0, 20) };
    }
    return out.concat(Object.keys(best).map(k => best[k]));
  }
  function recPost(b) {
    return lbFetch('rpc/rec_submit', { method: 'POST', body: JSON.stringify(b) }).then(r => {
      const L = (r || []).filter(x => REC_CAT.some(c => c[0] === x.c) && REC_SC[x.s]); if (L.length) { const m = store.get(KEY_RUNS, []); store.set(KEY_RUNS, (Array.isArray(m) ? m : []).filter(x => x !== b.run).concat([b.run]).slice(-60)); }
      App.rk.d = {}; return L.sort((x, y) => x.n - y.n);
    });
  }
  function recSubmit(st) {
    if (!statOK()) return; const f = st.final, r = recList(st); if (!r.length) return; const c = cardData(st);
    let run = 'r' + Date.now().toString(36); while (run.length < 18) run += Math.floor(Math.random() * 36).toString(36);
    const b = { run, name: f.name, pos: f.mainPos && f.mainPos !== 'TW' ? f.mainPos : f.pos, two_way: !!(st.me.twoWay || st.me.twoWayChosen), hof: !!(f.hof && f.hof.in), avatar: c.avatar, color: c.color, card: c, r };
    st._rec = 'checking';
    recPost(b).then(L => { st._rec = L; }, () => { st._rec = null; const w = store.get(KEY_RWAIT, []); store.set(KEY_RWAIT, (Array.isArray(w) ? w : []).concat([b]).slice(-3)); })   // 연결이 안 되면 적어 두었다가 다음에 홈에서 다시 보낸다
      .then(() => { if (App.view === 'retire' && App.st === st) render(); });
  }
  let recBusy = false;
  function recResend() {   // 못 보낸 기록 (최근 3명까지)
    if (!statOK() || recBusy) return; const w = store.get(KEY_RWAIT, []); if (!Array.isArray(w) || !w.length) return; recBusy = true;
    const b = w[0]; recPost(b).then(() => true, e => /leaderboard 400/.test(e && e.message || '')).then(ok => { recBusy = false; if (ok) { const n = store.get(KEY_RWAIT, []).filter(x => x.run !== b.run); if (n.length) store.set(KEY_RWAIT, n); else store.del(KEY_RWAIT); } });
  }
  function recLine(st) {   // 은퇴 결산 한 칸: 부문 30위 안에 든 것만
    const L = st._rec; if (!Array.isArray(L) || !L.length) return '';
    return `<div class="panel reveal rec-won"><h3>📖 부문별 역대 기록에 올랐다</h3><div class="rec-chips">${L.map(x => `<button class="rec-chip${x.n <= 3 ? ' top' : ''}" data-act="rec-open" data-v="${x.s}-${x.c}">${REC_SC[x.s]} ${REC_CAT.find(c => c[0] === x.c)[1]} <b>${x.n}위</b></button>`).join('')}</div></div>`;
  }
  App.rk = { s: 'c', c: 'hr', d: {} };   // d['c-hr'] = { L 줄, at, err, ld }
  function recLoad() {
    const K = App.rk, key = K.s + '-' + K.c, D = K.d[key] || (K.d[key] = {}); if (!LB_ON || D.ld || (D.at && Date.now() - D.at < 60000)) return D; D.ld = true;
    lbFetch(`rec_book?select=run,v,name,pos,two_way,hof,avatar,color,yr,tm&s=eq.${K.s}&c=eq.${K.c}&order=k.desc,id.asc&limit=${REC_MAX}`).then(r => { D.L = r || []; D.err = false; }, () => { D.err = true; }).then(() => { D.ld = false; D.at = Date.now(); if (App.view === 'records') render(); });
    return D;
  }
  function viewRecords() {
    const K = App.rk, D = recLoad(), cat = REC_CAT.find(x => x[0] === K.c) || REC_CAT[0], mine = store.get(KEY_RUNS, []), me = r => Array.isArray(mine) && mine.indexOf(r.run) >= 0;
    const tabs = `<div class="lg-pick" style="margin-bottom:8px">${Object.keys(REC_SC).map(k => `<button class="${K.s === k ? 'on' : ''}" aria-pressed="${K.s === k}" data-act="rec-s" data-v="${k}">${REC_SC[k]} 기록</button>`).join('')}</div>`;
    const cats = `<div class="panel">${[['B', '타자'], ['P', '투수'], ['A', '종합']].map(([g, t]) => `<div class="rec-cats"><span class="tiny muted">${t}</span><div class="lg-pick">${REC_CAT.filter(x => x[2] === g).map(x => `<button class="${K.c === x[0] ? 'on' : ''}" aria-pressed="${K.c === x[0]}" data-act="rec-c" data-v="${x[0]}">${x[1]}</button>`).join('')}</div></div>`).join('')}</div>`;
    const who = r => `${esc(Sim.POSNAME[r.pos] || r.pos)}${r.two_way ? '·이도류' : ''}${K.s === 's' && r.yr ? ` · ${+r.yr}` : ''}${r.tm ? ` · ${esc(r.tm)}` : ''}${r.hof ? ' · 명전' : ''}`;
    const note = /^(avg|ops)$/.test(K.c) ? K.s === 's' ? '규정타석을 채운 시즌만' : '통산 3000타석 이상' : K.c === 'era' ? K.s === 's' ? '규정이닝을 채운 시즌만' : '통산 1000이닝 이상' : '';
    const list = !LB_ON ? '<div class="muted small">온라인 서버가 설정되지 않았다.</div>' : D.L ? D.L.length ? `<div class="rank-list rec-list">${D.L.map((r, i) => `<button class="rank-row${me(r) ? ' mine' : ''}" data-act="rec-card" data-v="${esc(r.run)}"><b class="num rk${i < 3 ? ' rk' + (i + 1) : ''}">${i + 1}</b><canvas class="pod-av rec-av" width="16" height="16" data-av="${+r.avatar || 1}" data-color="${/^#[0-9a-fA-F]{3,8}$/.test(r.color || '') ? r.color : '#3d4a5c'}"></canvas><span class="spacer"><b>${esc(r.name)}</b>${me(r) ? ' <span class="rec-me">내 선수</span>' : ''}<span class="muted tiny rec-who">${who(r)}</span></span><b class="num">${recTxt(K.c, r.v)}</b></button>`).join('')}</div>` : '<div class="muted small">아직 기록이 없다. 첫 번째 주인공이 되어 보자.</div>'
      : D.err ? '<div class="muted small">기록을 불러오지 못했다. 잠시 뒤에 다시 열어 보자.</div>' : '<div class="muted small">기록을 불러오는 중…</div>';
    return hallShell('records', `<div class="panel small muted">커리어모드에서 은퇴한 선수의 기록을 부문마다 ${REC_MAX}위까지 남긴다. 커리어 점수가 낮아도 한 부문에서 뛰어나면 이름을 올릴 수 있다.</div>${tabs}${cats}<div class="panel"><h3>${REC_SC[K.s]} ${cat[1]} <span class="tiny muted">전체 플레이어${note ? ' · ' + note : ''}</span></h3>${list}<div class="tiny muted" style="margin-top:6px">이름을 누르면 야구카드를 볼 수 있다. ${K.s === 's' ? '한 시즌 기록은 한 선수의 가장 좋은 시즌 하나만 올라간다.' : 'KBO·일본·미국 1군 기록을 모두 더한다.'}</div></div>`);
  }
  function drawPodium() {
    document.querySelectorAll('canvas.pod-av, canvas.cont-av').forEach(cv => drawAvatar(cv, +cv.dataset.av || 1, cv.dataset.color));
    document.querySelectorAll('canvas.badge-pix').forEach(cv => { const b = BADGES.find(x => x.id === cv.dataset.badge); if (b) drawBadge(cv, b, cv.dataset.on === '1'); });   // 65차: 뱃지 도트
    document.querySelectorAll('.badge-grid').forEach(dragScroll);
    if (App.view === 'home' && Date.now() - (App._judgeAt || 0) > 60000) { App._judgeAt = Date.now(); judgeSeasonBadges(); backfillTop50(); resendHigh(); recResend(); }
  }
  // 65차: 가로 줄을 마우스로 끌어서 밀기 + 세로 휠을 가로로 (터치는 브라우저 기본 스와이프)
  function dragScroll(el) {
    if (el._drag) return; el._drag = true;
    let down = false, x0 = 0, s0 = 0, moved = false;
    el.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; down = true; moved = false; x0 = e.clientX; s0 = el.scrollLeft; });
    window.addEventListener('pointermove', e => { if (!down) return; const dx = e.clientX - x0; if (Math.abs(dx) > 4) { moved = true; el.classList.add('dragging'); } el.scrollLeft = s0 - dx; });
    el.addEventListener('click', e => { if (el._dragMoved) { el._dragMoved = false; e.stopPropagation(); e.preventDefault(); } }, true);   // 끌어서 밀었을 때는 뱃지 창을 열지 않는다
    window.addEventListener('pointerup', () => { if (!down) return; down = false; el.classList.remove('dragging'); el._dragMoved = moved;
      if (moved) { const w = el.firstElementChild ? el.firstElementChild.offsetWidth + 8 : 1; el.scrollTo({ left: Math.round(el.scrollLeft / w) * w, behavior: 'smooth' }); } });
    el.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) { const max = el.scrollWidth - el.clientWidth; if ((e.deltaY > 0 && el.scrollLeft < max) || (e.deltaY < 0 && el.scrollLeft > 0)) { e.preventDefault(); el.scrollLeft += e.deltaY; } } }, { passive: false });
  }
  function openCard(name, card, score, row) {
    if (!card || !Array.isArray(card.stats) || !Array.isArray(card.rows)) return;
    App._recCard = card;
    const url = drawCard(card).toDataURL('image/png');
    $modal.innerHTML = `<div class="card-overlay" data-act="reccard-close"><div class="card-box">
      <img src="${url}" alt="${esc(name)} 야구카드 (앞·뒤)">
      <div class="row" style="gap:8px;margin-top:10px"><button class="btn" data-act="reccard-save" style="flex:1">이미지 저장</button><button class="btn go" data-act="reccard-close" style="flex:1">닫기</button></div>${window.ModesUI ? ModesUI.restorePanel(name, score, row) : ''}
    </div></div>`;
  }
  function showRecCard(key) {
    if (/^o\d+$/.test(key || '')) {   // 온라인 기록: 누를 때 카드 한 장만 받는다
      lbFetch(`top50?select=name,score,pos,war,hof,two_way,card&id=eq.${key.slice(1)}`).then(rows => { if (rows && rows[0]) openCard(rows[0].name, rows[0].card, rows[0].score, rows[0]); }).catch(() => { });
      return;
    }
    const recs = store.get(KEY_REC, []);
    const r = recs.find((x, i) => recKey(x, i) === key) || recs.slice().sort((a, b) => b.score - a.score).find((x, i) => recKey(x, i) === key);
    if (r && r.card) openCard(r.name, r.card, r.score);
  }

  // 66차: 이어하기 카드 —진행 중인 내 선수를 작은 카드로 (아바타 · 이름 · 등번호 · 나이 · 소속 · OVR)
  function contCard(sv) {
    const me = sv.me;
    let ovr = null, where = '', color = '#3d4a5c';
    try { ovr = Sim.disp(Sim.view(sv).ovr); } catch (e) { }
    try {
      color = me.team ? TEAMCOLOR(me.team) : color;
      where = me.stage === 'pro' ? `${Sim.teamName(sv, me.team)} · ${me.lvl === 1 ? '1군' : '2군'}` : me.stage === 'hs' ? `고교 ${Math.min(3, me.grade)}학년` : me.stage === 'univ' ? '대학' : me.stage === 'mil' ? '군 복무' : me.stage === 'indie' ? '독립리그' : '';
    } catch (e) { }
    return `<button class="cont-card" data-act="continue" style="--team:${cardBg(color)}">
      <span class="cont-av-wrap"><canvas class="cont-av" data-av="${me.avatar || 1}" data-color="${color}" width="16" height="16"></canvas></span>
      <span class="cont-txt"><span class="cont-k">이어하기</span><b>${esc(me.name)} <i class="num">#${me.num}</i></b><span class="cont-sub">${me.age}세${where ? ` · ${esc(where)}` : ''}</span></span>
      ${ovr != null ? `<span class="cont-ovr"><b class="num">${ovr}</b><i>OVR</i></span>` : ''}
      <span class="cont-go">▶</span>
    </button>`;
  }
  function viewHome() {
    const sv = loadSave();
    const recs = store.get(KEY_REC, []);
    return `
      <div class="row home-top">${devToggle()}<span class="spacer"></span>${homeIcons()}</div>
      <div class="home-hero">
        <canvas id="hero-pix" class="hero-pix hero-wide" width="64" height="26" aria-label="투수가 던지고 타자가 받아치는 픽셀 그림"></canvas>
        <h1><span class="nw">골글 들고</span> <span class="nw">명전으로</span></h1>
        <p class="hero-sub">골든글러브 들고 명예의 전당으로.<br>고교 야구부 벤치 끝자리에서 시작하는<br>야구선수 한 명의 인생</p>
      </div>
      <div class="home-actions">
        ${sv && !sv.done ? contCard(sv) : ''}
        <button class="btn ${sv && !sv.done ? '' : 'go'} block" data-act="new"><canvas class="cont-av home-face" data-av="${sv && sv.me && sv.me.avatar || 7}" data-color="#1f3a8a" width="16" height="16"></canvas> 커리어모드 시작</button>
        ${window.ModesUI ? '<button class="btn block" data-act="x-go" data-v="x-online">🏆 온라인 랭킹전</button>' : ''}
        ${window.Life ? '<button class="btn block" data-act="l-go">🌱 인생리그 모드 (선수로 리그참가)</button>' : ''}
        ${window.Mgr ? '<button class="btn block" data-act="x-go" data-v="x-league">🧢 감독 리그모드 (감독으로 리그참가)</button>' : ''}
        <button class="btn block" data-act="page" data-v="lineup">🏛️ 명예의 전당</button>
        ${window.ModesUI ? '<button class="btn block" data-act="x-go" data-v="x-vault">🗂️ 선수 보관함</button>' : ''}
        ${App.admin ? `<button class="btn block small ghost" data-act="admin">${App.dev ? '<span class="admin-on">관리자 모드 ON</span> · 끄기' : '관리자 모드 들어가기'}</button>` : ''}
      </div>
      ${App.dev ? '<div class="panel admin-panel small">관리자 모드: 진행 화면에서 내 선수의 잠재능력(PA)·등급·성장/노화 유형·전성기 시기를, 리그 탭 구단 기록에서 선수 OVR을 볼 수 있다.</div>' : ''}
      ${statsPanel()}
      ${playPanel()}
      ${badgePanel()}
      ${homeBoard(recs)}
      <p class="tiny muted" style="text-align:center;margin-top:18px">리그 선수는 2027 시즌 실제 명단 기준(능력치는 가상) · 진행 중인 게임은 이 브라우저에 저장된다</p>
      <p class="tiny muted legal" style="text-align:center;margin-top:8px;line-height:1.5">이 게임은 KBO·NPB·MLB 및 각 구단·선수와 공식 관계가 없는 비영리 팬 게임입니다.<br>게임에 나오는 실제 리그·구단 명칭과 선수 이름에 대한 상표권·초상권·퍼블리시티권 등 모든 권리는 각 권리자에게 있습니다.<br>선수 능력치와 경기 결과는 모두 가상입니다. 권리자의 요청이 있으면 해당 내용을 바로 수정·삭제합니다.<br>© 2026 골글 들고 명전으로</p>`;
  }

  // ================================================================
  // 선수 생성
  // ================================================================
  function randName() { const D = GAME_DATA; const p = a => a[Math.floor(Math.random() * a.length)]; return p(D.surnames) + p(D.given1) + p(D.given2); }
  function newCreate() {
    const hs0 = GAME_DATA.eliteSchools[Math.floor(Math.random() * GAME_DATA.eliteSchools.length)];
    App.create = { name: randName(), num: 1 + Math.floor(Math.random() * 99), role: 'B', pos: 'SS', hand: 0, school: 'mid', hsName: hs0.name, hometown: hs0.team, pick: 0, candSeed: (Math.random() * 1e9) >>> 0, avatar: (Math.random() * 1e6) | 0, tf: ['con', 'pow'] };
    rollCands();
  }
  const simPos = p => /^(LF|CF|RF)$/.test(p) ? 'OF' : p === 'CL' ? 'RP' : p;   // 62차: 좌익·중견·우익은 계산상 외야수
  // 2026-12-22: 후보 3개 고르기 → 인생모드처럼 직접 분배. 주 능력치는 모두 43(화면 56)에서 시작, 합은 그대로 두고 옮긴다
  const CR_MIN = 26, CR_MAX = 58;
  function rollCands() {
    const c = App.create;
    c.cands = Sim.makeCandidates({ rng: { s: c.candSeed } }, c.role, simPos(c.pos));
    const keys = c.role === 'P' ? Sim.PIT : Sim.BAT, base = Math.round(Sim.BAL.startSum / keys.length);
    const r = Object.assign({}, c.cands[0].r);   // 반대 역할 능력치는 후보에서
    if (!c.r || c.rRole !== c.role) { keys.forEach(k => r[k] = base); let d = Sim.BAL.startSum - base * keys.length, i = 0; while (d && i < 50) { r[keys[i % keys.length]] += Math.sign(d); d -= Math.sign(d); i++; } }
    else keys.forEach(k => r[k] = c.r[k]);
    c.r = r; c.rRole = c.role;
  }
  // 커리어 선수 만들기 화면(make.js)이 읽고 적는 자리. 인생모드의 Life.mk 와 같은 모양이다 (사용자 요청 2026-12-28)
  let CRC = null;
  const crMk = {
    career: 1, get BAT() { return Sim.BAT; }, get PIT() { return Sim.PIT; }, get KO() { return Sim.LABEL; }, get SUM() { return Sim.BAL.startSum; }, get until() { return Sim.BAL.trainFocus.untilAge - 1; }, disp: v => Sim.disp(v), isP: p => p === 'P',
    POS: [['P', '투수'], ['C', '포수'], ['1B', '1루수'], ['2B', '2루수'], ['3B', '3루수'], ['SS', '유격수'], ['LF', '좌익수'], ['CF', '중견수'], ['RF', '우익수']],   // 지명타자로는 시작하지 못한다: 나이가 들거나 수비가 약해지면 감독이 제안한다 (sim.js toDH)
    ovr: () => Sim.disp(Sim.ovrAt(App.create.r, simPos(App.create.pos))),
    c() {
      const a = App.create; if (CRC && CRC.a === a) return CRC;
      return CRC = { a, school: null, get num() { return a.num; }, set num(v) { a.num = v; }, get r() { return a.r; }, get tf() { return a.tf || (a.tf = []); }, get pos() { return a.role === 'P' ? 'P' : a.pos; } };
    },
    setPos(v) { const a = App.create, role = v === 'P' ? 'P' : 'B'; if (role !== a.role) { a.role = role; a.tf = role === 'P' ? ['vel', 'ctl'] : ['con', 'pow']; a.candSeed = (Math.random() * 1e9) >>> 0; } a.pos = v === 'P' ? 'SP' : v; rollCands(); },
    focus(k) { const f = App.create.tf || (App.create.tf = []), i = f.indexOf(k); if (i >= 0) f.splice(i, 1); else { f.push(k); if (f.length > 2) f.shift(); } },
    zero() { App.create.r = null; rollCands(); },
    rand() { const a = App.create; a.candSeed = (Math.random() * 1e9) >>> 0; a.r = null; rollCands(); (a.role === 'P' ? Sim.PIT : Sim.BAT).forEach(k => { a.r[k] = a.cands[0].r[k]; }); },
    schools: () => GAME_DATA.eliteSchools.map(s => { return { n: s.name, team: s.team, type: s.rg || GAME_DATA.regions[s.team], g: { LG: 0, DS: 0, KW: 0, SSG: 1, KT: 1, HH: 2, KIA: 3, SS: 4, LT: 5, NC: 5 }[s.team], club: GAME_DATA.teams.find(t => t.id === s.team).name }; }),
    set(o) { const a = App.create, i = HANDS.findIndex(h => h[0] === o.th && h[1] === o.bh); a.name = o.name; a.hand = Math.max(0, i); a.hsName = o.school; a.hometown = o.team; },
  };
  const crLeft = c => Sim.BAL.startSum - (c.role === 'P' ? Sim.PIT : Sim.BAT).reduce((a, k) => a + c.r[k], 0);
  function viewCreate() {
    const c = App.create;
    const keys = c.role === 'P' ? Sim.PIT : Sim.BAT;
    const posList = c.role === 'P' ? ['SP'] : ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
    return `
      <div class="topbar"><button class="btn small" data-act="home">← 홈</button><span class="title">새 인생</span><span class="spacer"></span>${devToggle()}</div>
      <div class="panel" style="margin-top:6px">
        <div class="row" style="gap:14px">
          <canvas id="cr-ava" width="16" height="16" style="width:72px;height:72px;image-rendering:pixelated;background:${TEAMCOLOR(c.hometown)};border-radius:12px"></canvas>
          <div class="spacer">
            <div class="grid2"><div><label class="f" style="margin-top:0">이름</label><input class="t" id="cr-name" maxlength="8" value="${esc(c.name)}"></div>
            <div><label class="f" style="margin-top:0">등번호</label><input class="t num" id="cr-num" type="number" min="0" max="99" value="${c.num}"></div></div>
          </div>
        </div>
        <button class="btn small" data-act="cr-ava" style="margin-top:8px">얼굴 바꾸기</button>
        <label class="f">투수 / 타자</label>
        <div class="seg">${[['B', '타자'], ['P', '투수']].map(([v, t]) => `<button class="${c.role === v ? 'on' : ''}" data-act="cr-role" data-v="${v}">${t}</button>`).join('')}</div>
        <label class="f">포지션</label>
        ${c.role === 'P' ? '<div class="tiny muted" style="margin-top:2px">고교 시절은 선발로 던진다. 보직(선발·불펜·마무리)은 고교를 졸업할 때 고른다.</div>' : `<div class="seg pos9">${posList.map(p => `<button class="${c.pos === p ? 'on' : ''}" data-act="cr-pos" data-v="${p}">${{ C: '포수', '1B': '1루', '2B': '2루', '3B': '3루', SS: '유격', OF: '외야', LF: '좌익', CF: '중견', RF: '우익', DH: '지명', SP: '선발', RP: '불펜', CL: '마무리' }[p]}</button>`).join('')}</div>${/^(LF|CF|RF)$/.test(c.pos) ? '<div class="tiny muted" style="margin-top:4px">좌익수·중견수·우익수는 이름만 다르고 능력치 계산과 기록은 모두 같은 외야수로 친다.</div>' : ''}`}
        <div class="grid2">
          <div><label class="f">투타</label><select class="t" id="cr-hand">${HANDS.map((h, i) => `<option value="${i}" ${c.hand === i ? 'selected' : ''}>${h[2]}</option>`).join('')}</select></div>
          <div><label class="f">고등학교</label><select class="t" id="cr-hs">${GAME_DATA.eliteSchools.map(s => `<option value="${esc(s.name)}" ${c.hsName === s.name ? 'selected' : ''}>${esc(s.name)} (${s.rg || GAME_DATA.regions[s.team]})</option>`).join('')}</select></div>
        </div>
        <div class="tiny muted" style="margin-top:6px">실력이 상위 라운드감이면 고등학교 연고 구단이 드래프트에서 먼저 관심을 보인다.</div>
        <label class="f">훈련 부스트</label>
        <div class="seg wrap">${keys.map(k => `<button class="${(c.tf || []).indexOf(k) >= 0 ? 'on' : ''}" data-act="cr-tf" data-v="${k}">${Sim.LABEL[k]}</button>`).join('')}</div>
      </div>
      <div class="panel">
        <div class="row"><h3 style="margin:0">능력치 배분</h3><span class="chip ${crLeft(c) ? 'red' : ''}" style="margin-left:6px">남은 점수 ${crLeft(c)}</span><span class="spacer"></span><span class="small">OVR <b class="num">${Sim.disp(Sim.ovrAt(c.r, simPos(c.pos)))}</b></span></div>
        <div class="tiny muted" style="margin:4px 0 6px">하나를 내리면 남은 점수가 생기고, 그 점수로 다른 능력치를 올린다. 낮은 능력치일수록 빨리 큰다. 잠재력은 끝까지 비밀.</div>
        ${keys.map(k => `<div class="row cr-alloc"><span class="lbl">${Sim.LABEL[k]}</span><button class="btn small" data-act="cr-r" data-k="${k}" data-v="-1" ${c.r[k] <= CR_MIN ? 'disabled' : ''}>−</button><b class="num v">${Sim.disp(c.r[k])}</b><button class="btn small" data-act="cr-r" data-k="${k}" data-v="1" ${c.r[k] >= CR_MAX || crLeft(c) <= 0 ? 'disabled' : ''}>＋</button><span class="trk"><span class="fill" style="width:${Sim.disp(c.r[k])}%"></span></span></div>`).join('')}
        <div class="row" style="margin-top:8px;gap:6px"><button class="btn small ghost" data-act="cr-reset">초기화</button><button class="btn small" data-act="cr-reroll">무작위 배분</button></div>
      </div>
      <div class="dock"><div class="in"><button class="btn go block" data-act="cr-start" ${crLeft(c) ? 'disabled' : ''}>${crLeft(c) ? `남은 점수를 다 쓰세요 (${crLeft(c)}점)` : '이 선수로 인생 시작'}</button></div></div>`;
  }
  function afterCreate() {
    const cv = document.getElementById('cr-ava');
    if (cv) drawAvatar(cv, App.create.avatar, TEAMCOLOR(App.create.hometown));
  }
  function readCreateInputs() {
    const c = App.create;
    const n = document.getElementById('cr-name'); if (n) c.name = n.value.trim() || c.name;
    const num = document.getElementById('cr-num'); if (num) c.num = Math.max(0, Math.min(99, parseInt(num.value, 10) || 0));
    const h = document.getElementById('cr-hand'); if (h) c.hand = +h.value;
    const ht = document.getElementById('cr-home'); if (ht) c.hometown = ht.value;
    const hs = document.getElementById('cr-hs'); if (hs) { const s = GAME_DATA.eliteSchools.find(x => x.name === hs.value); if (s) { c.hsName = s.name; c.hometown = s.team; } }
  }
  function startCareer() {
    readCreateInputs();
    const c = App.create;
    const hand = HANDS[c.hand];
    const seed = (Math.random() * 4294967295) >>> 0;
    if (crLeft(c)) return;
    App.st = Sim.newGame(seed, { name: c.name, num: c.num, role: c.role, pos: c.pos === 'CL' ? 'RP' : c.pos, closer: c.pos === 'CL', throws: hand[0], bats: hand[1], school: c.school, hometown: c.hometown, hsName: c.hsName || null, r: Object.assign({}, c.r), avatar: c.avatar, trainFocus: c.tf || [] });
    App.view = 'main'; App.tab = 'career'; App.flipped = false;
    save(); render();
  }

  // ================================================================
  // 야구카드
  // ================================================================
  function cardHTML(st) {
    const me = st.me, v = Sim.view(st);
    // 52차: 은퇴한 카드는 프로에서 가장 많이 뛴 팀·포지션으로
    const fin = st.done && st.final && st.final.mainTeamName ? st.final : null;
    const cTeam = fin ? fin.mainTeam : me.team;
    const color = cTeam ? TEAMCOLOR(cTeam) : '#3d4a5c';
    const emblem = fin ? esc(fin.mainTeamName) : me.team ? esc(Sim.teamName(st, me.team)) : (me.stage === 'univ' ? '大' : me.stage === 'indie' ? 'IND' : '高');
    const keys = Sim.mainKeys(me), opp = Sim.oppKeys(me);
    const sub = `${fin ? mainPosText(fin, me) : posText(me)} · ${handText(me)} · ${me.age}세`;
    const team = fin ? `${fin.mainTeamName} · 통산` : me.stage === 'hs' ? (me.hsName ? `${me.hsName} ${Math.min(3, me.grade)}학년` : `${me.school === 'strong' ? '명문고' : SCHOOL[me.school] + ' 고교'} ${Math.min(3, me.grade)}학년`) : me.stage === 'univ' ? `대학 ${me.univYears + 1}학년` : me.stage === 'indie' ? '독립리그' : me.stage === 'retired' ? '은퇴' : me.stage === 'mil' ? (me.milType === 'sangmu' ? `상무 · 군 복무 ${me.milYears + 1}년차` : `현역 복무 ${me.milYears + 1}년차`) : `${Sim.teamName(st, me.team)} · ${me.lvl === 1 ? '1군' : minorName(st)}`;
    const hof = st.done && st.final && st.final.hof && st.final.hof.in ? st.final.hof : null;
    const grade = hof ? 'HALL OF FAME' : { bronze: 'BRONZE', silver: 'SILVER', gold: 'GOLD', legend: 'LEGEND' }[v.grade];
    const fcls = hof ? 'hof' : v.grade;
    const troph = trophyList(st.car && st.car.awList);   // 64차: 우승·메달이 있으면 프로필을 줄이고 트로피 진열장
    return `
      <div class="card-wrap"><div class="bcard ${App.flipped ? 'flipped' : ''} ${hof ? 'is-hof' : ''} ${troph.length ? 'has-troph' : ''} ${me.twoWay ? 'is-tw' : ''}" data-act="flip">
        <div class="face front ${fcls}"><div class="face-in">
          <div class="card-top" style="--team:${cardBg(color)}">
            <div class="card-emblem">${emblem}</div>
            <div class="card-ovr"><b class="num">${Sim.disp(v.ovr)}</b><span>OVR</span></div>
            <canvas id="card-ava"></canvas>
            ${hof ? `<div class="hof-ribbon">★ 명예의 전당 헌액자 · ${hof.year} ★</div>` : ''}
            <div class="card-grade">${grade}</div>
            ${hof && st.final && ensureRetNum(st) ? `<div class="card-retnum">영구결번 #${st.final.retNum.num}</div>` : ''}
          </div>
          <div class="card-name"><span class="no num">${me.num}</span><h2>${esc(me.name)}</h2></div>
          <div class="card-sub">${esc(team)} · ${sub}${me.role === 'P' ? ` · 최고 ${Sim.velo(me.shown.vel + (plOf(me, '포심').v || 0) * PLAB.up.v)}km/h` : ''}</div>
          ${troph.length ? `<canvas id="card-troph" class="card-troph" width="340" height="104" aria-label="우승 기록: ${esc(troph.map(([k, n]) => `${TROPHY.find(t => t[0] === k)[1]} ${n}회`).join(', '))}"></canvas>` : ''}
          ${barsHTML(me.shown, keys, '', lastChg(st))}
          ${me.twoWay ? `<div class="card-sub tiny" style="padding-top:6px">${me.role === 'P' ? '타자' : '투수'} 능력</div>${barsHTML(me.shown, opp, 'opp', lastChg(st))}` : ''}
          <div class="card-foot"><span>${st.year} SEASON</span><span>탭하면 뒷면</span></div>
        </div></div>
        <div class="face back ${fcls}"><div class="face-in">
          <div class="back-head"><b>${esc(me.name)} <span class="muted small">#${me.num}</span></b><span class="small muted">연도별 기록</span></div>
          <div class="back-scroll">${histTables(st)}</div>
        </div></div>
      </div></div>`;
  }
  function histTables(st) {
    const me = st.me, H = st.hist, car = st.car;
    let out = '';
    // 65차: 카드 뒷면 기록표를 저장 이미지 카드와 같은 한글 항목·순서로 (투수: 세이브·홀드 포함)
    //   이도류(또는 이도류를 하다 그만둔 선수)는 타자·투수 둘 다, 시즌 WAR도 타자분·투수분으로
    const tw = !!(me.twoWay || (me.twoWayChosen && car.pit.outs > 0 && car.bat.PA > 0));
    const showBat = me.role === 'B' || tw || H.some(h => h.bat && h.bat.PA > 30);
    const showPit = me.role === 'P' || tw;
    const wOf = (h, fut, k) => h.war == null || fut ? '-' : f1(tw && h[k] != null ? h[k] : h.war);
    const td = a => a.map(x => `<td>${x}</td>`).join('');
    const th = a => `<tr>${a.map(x => `<th>${x}</th>`).join('')}</tr>`;
    const tm = (h, fut) => `${esc(h.team)}${fut ? '(2)' : ''}`;
    if (showBat) {
      const rows = H.filter(h => h.bat).map(h => { const b = h.bat; return `<tr class="${b.fut ? 'fut' : ''}">${td([String(h.year).slice(2), tm(h, b.fut), b.G || '-', b.PA ? r3(Sim.AVG(b)) : '-', b.AB || 0, b.H || 0, b.HR || 0, b.RBI || 0, b.SB || 0, b.PA ? r3(Sim.OBP(b)) : '-', b.PA ? r3(Sim.OPS(b)) : '-', wOf(h, b.fut, 'warB')])}</tr>`; }).join('');
      const t = car.bat;
      out += `<table class="stat">${th(['연도', '팀', '경기', '타율', '타수', '안타', '홈런', '타점', '도루', '출루율', 'OPS', 'WAR'])}${rows || '<tr><td colspan="12" class="muted">기록 없음</td></tr>'}${t.PA ? `<tr class="tot">${td(['통산', '1군', t.G, r3(Sim.AVG(t)), t.AB, t.H, t.HR, t.RBI, t.SB, r3(Sim.OBP(t)), r3(Sim.OPS(t)), f1(tw ? car.warB : car.war)])}</tr>` : ''}</table>`;
    }
    if (showPit) {
      const rows = H.filter(h => h.pit).map(h => { const p = h.pit; return `<tr class="${p.fut ? 'fut' : ''}">${td([String(h.year).slice(2), tm(h, p.fut), p.outs ? f2(Sim.ERA(p)) : '-', p.G || '-', p.W || 0, p.L || 0, p.SV || 0, p.HLD || 0, ip(p), p.K || 0, wOf(h, p.fut, 'warP')])}</tr>`; }).join('');
      const t = car.pit;
      out += `<table class="stat" style="margin-top:8px">${th(['연도', '팀', 'ERA', '경기', '승', '패', '세이브', '홀드', '이닝', '탈삼진', 'WAR'])}${rows || '<tr><td colspan="11" class="muted">기록 없음</td></tr>'}${t.outs ? `<tr class="tot">${td(['통산', '1군', f2(Sim.ERA(t)), t.G, t.W, t.L, t.SV, t.HLD || 0, ip(t), t.K, f1(tw ? car.warP : car.war)])}</tr>` : ''}</table>`;
    }
    return out;
  }
  function afterCard() {
    const cv = document.getElementById('card-ava');
    if (cv && App.st) drawAvatar(cv, App.st.me.avatar || 1, App.st.me.team ? TEAMCOLOR(App.st.me.team) : '#3d4a5c');
    const tc = document.getElementById('card-troph');
    if (tc && App.st) { const c = tc.getContext('2d'); c.clearRect(0, 0, tc.width, tc.height); drawShelf(c, trophyList(App.st.car.awList), 0, 0, tc.width, tc.height); }
  }

  // ================================================================
  // 메인
  // ================================================================
  function viewMain() {
    const st = App.st, me = st.me, v = Sim.view(st);
    let info;
    if (me.stage === 'pro') {
      info = [['나이', `${me.age}세`], ['소속', `${Sim.teamName(st, me.team)} ${me.lvl === 1 ? '1군' : minorName(st)}`], ['연봉', Sim.man(me.salary)]];    } else if (me.stage === 'mil') {
      info = [['나이', `${me.age}세`], ['복무', me.milType === 'sangmu' ? '상무' : '현역'], ['전역까지', `${Sim.BAL.mil.years - me.milYears}시즌`]];
    } else {
      const sc = me.scout.perf.length ? Sim.interest(me.scout.score) : '관심 없음';
      info = [['나이', `${me.age}세`], ['소속', me.stage === 'hs' ? `고교 ${Math.min(3, me.grade)}학년` : me.stage === 'univ' ? '대학' : '독립리그'], ['스카우트', sc]];
    }
    const pending = st.pending.length;
    const goLabel = pending ? '결정이 기다리고 있다' : Sim.campReady && Sim.campReady(st) ? '🏋️ 윈터캠프 훈련 참가' : `${st.year} 시즌 진행 ▶`;   // 75차: 프로 시즌 전에는 윈터캠프부터
    return `
      <div class="topbar"><button class="btn small" data-act="home">홈</button><span class="title">${esc(me.name)}의 인생</span><span class="spacer"></span>${App.dev ? '<button class="btn small" data-act="auto">자동 진행</button>' : ''}${devToggle()}</div>
      ${cardHTML(st)}
      <div class="flip-hint">카드를 누르면 뒷면(연도별 기록)이 보인다</div>
      <div class="info">${info.map(([k, x]) => `<div><div class="k">${k}</div><div class="v">${esc(x)}</div></div>`).join('')}</div>
      ${focusPanel(st)}${cashEntry(st)}${contractPanel(st)}${pitchPanel(st)}      ${me.stage === 'hs' && me.grade >= 3 && me.scout.perf.length ? `<div class="panel small">예상 지명 범위: <b>${Sim.draftRange(me.scout.score)}</b></div>` : ''}
      <div class="tabs">${[['career', '역대 시즌'], ['total', '구단별 기록'], ['comp', '대회별'], ['league', '리그'], ['story', Sim.canPost(st) || (Sim.canReturnKBO && Sim.canReturnKBO(st)) ? '인생 ✈' : '인생']].map(([k, t]) => `<button class="${App.tab === k ? 'on' : ''}" data-act="tab" data-v="${k}">${t}</button>`).join('')}</div>
      ${App.tab === 'career' ? tabCareer(st) : App.tab === 'comp' ? tabComp(st) : App.tab === 'total' ? tabTotal(st) : App.tab === 'league' ? tabLeague(st) : tabStory(st)}
      ${me.stage === 'pro' && me.age >= 35 ? `<div style="text-align:center;margin-top:16px"><button class="btn small" data-act="retire-now">은퇴 선언</button></div>` : ''}
      ${App.dev ? adminPanel(st) : ''}
      <div class="dock"><div class="in"><button class="btn go block" data-act="${pending ? 'next-event' : 'play'}">${goLabel}</button></div></div>`;
  }
  // ---------- 68차: 상점은 없앴고 보유 자금 칸만 남김 — 누르면 투자 ----------
  // 69차: 보유 자금 칸 — 고교 때부터 · 세 칸 (보유 자금 / 투자 / 특별 관리)
  function cashEntry(st) {
    if (st.done) return '';
    const S = Sim.shopState(st), M = Sim.man, nPk = S.perks.filter(p => p.have).length;
    return `<div class="cash-grid">
      <div class="cash-cell"><span class="tiny">💰 보유 자금</span><b class="num">${S.cash ? M(S.cash) : "0원"}</b><span class="tiny muted">${S.salary ? `연봉 ${M(S.salary)}` : '아직 연봉 없음'}</span></div>
      <button class="cash-cell" data-act="inv-open"><span class="tiny">📈 투자</span><b>${S.inv.length ? `${S.inv.length}건 진행 중` : '채권·주식'}</b><span class="tiny muted">${S.invPL ? `손익 ${S.invPL > 0 ? "+" : "−"}${M(Math.abs(S.invPL))}` : "1~2년 뒤 결과"}</span></button>
      <button class="cash-cell" data-act="perk-open"><span class="tiny">💊 특별 관리</span><b>${nPk}/${S.perks.length}</b><span class="tiny muted">관절·캡슐 등</span></button>
    </div>`;
  }
  // 69차: 특별 관리 — 커리어에 한 번, 효과는 영구
  function showPerks(msg) {
    const S = Sim.shopState(App.st), M = Sim.man;
    $modal.innerHTML = `<div class="overlay" data-act="inv-close"><div class="sheet shop-sheet">
      <div class="row"><b style="font-size:17px">💊 특별 관리</b><span class="spacer"></span><span class="small">보유 자금 <b class="num">${M(S.cash)}</b></span></div>
      ${msg ? `<div class="shop-msg small">${esc(msg)}</div>` : ''}
      <div class="tiny shop-note"><b>커리어에 한 번</b> <span class="muted">· 받으면 효과는 은퇴할 때까지 · 버튼을 두 번 눌러야 결제된다</span></div>
      ${S.perks.map(p => `<div class="shop-item ${p.have ? 'on' : ''}"><div class="si-t"><b>${p.have ? '✔ ' : ''}${esc(p.name)}</b><span class="tiny muted">${esc(p.desc)}${p.have ? ` · ${p.year}년 받음` : ''}</span></div>
        ${p.have ? '<span class="tiny muted">완료</span>' : `<button class="btn small" data-act="perk-buy" data-v="${p.k}" ${S.cash >= p.price ? '' : 'disabled'}>${M(p.price)}</button>`}</div>`).join('')}
      <button class="btn block" data-act="inv-close" style="margin-top:12px">닫기</button>
    </div></div>`;
  }
  function showInvest(msg) {
    const S = Sim.shopState(App.st), M = Sim.man;
    // 투자 금액 (상품마다 다름, 보유 자금 안에서만)
    //   채권·주식: 1,000만 · 5,000만 · 1억 · 5억 · 연봉 절반 / 스타트업: 3억 · 5억 · 10억 · 연봉 절반 · 보유금 절반 (최소 3억)
    const half = x => Math.floor(x / 2 / 100) * 100;
    const AMT = { safe: [[1000], [5000], [10000], [50000], [half(S.salary), '연봉 절반']], normal: [[1000], [5000], [10000], [50000], [half(S.salary), '연봉 절반']],
      risky: [[30000], [50000], [100000], [half(S.salary), '연봉 절반'], [half(S.cash), '보유금 절반']] };
    const amtsOf = k => AMT[k].map(([a, t]) => [a, t, a >= (S.INV[k].min || S.invMin) && a <= S.cash]);   // 못 사는 금액은 숨기지 않고 회색으로
    $modal.innerHTML = `<div class="overlay" data-act="inv-close"><div class="sheet shop-sheet">
      <div class="row"><b style="font-size:17px">💰 투자</b><span class="spacer"></span><span class="small">보유 자금 <b class="num">${M(S.cash)}</b></span></div>
      ${msg ? `<div class="shop-msg small">${esc(msg)}</div>` : ''}
      <div class="tiny shop-note"><b>중복 선택 가능</b> <span class="muted">· 동시에 ${S.invMax}개까지 · 결과는 1~2년 뒤 시즌 결산에 나온다 · 은퇴하면 그 자리에서 정리</span></div>
      ${Object.entries(S.INV).map(([k, I]) => `<div class="shop-item"><div class="si-t"><b>${I.name}</b><span class="tiny muted">${I.yrs}년 뒤 · 성공 ${Math.round(I.p * 100)}% → +${Math.round(I.win * 100)}% · 실패 → −${Math.round(I.lose * 100)}%</span></div></div>
        <div class="inv-row">${S.inv.length >= S.invMax ? '<span class="tiny muted">진행 중인 투자가 가득 찼다</span>' : amtsOf(k).map(([a, t, ok]) => `<button class="btn small" data-act="inv-buy" data-arg="${k}:${a}" ${ok ? '' : 'disabled'} ${t ? `title="${M(a)}"` : ''}>${t ? `${t} <span class="tiny muted">${M(a)}</span>` : M(a)}</button>`).join('')}${I.min ? `<span class="tiny muted inv-min">최소 ${M(I.min)}</span>` : ''}</div>`).join('')}
      ${S.inv.length ? `<div class="shop-sub tiny"><b>진행 중</b><br>${S.inv.map(x => `${x.name} ${M(x.amt)} · ${x.due} 시즌 결산에서 결과`).join('<br>')}</div>` : ''}
      <div class="shop-sub tiny muted">지금까지 투자 손익 ${S.invPL >= 0 ? '+' : '−'}${M(Math.abs(S.invPL))}</div>
      <button class="btn block" data-act="inv-close" style="margin-top:12px">닫기</button>
    </div></div>`;
  }
  // ---------- 68차: 포스팅 자격이 처음 생기면 한 번 팝업으로 묻는다 (이후는 인생 탭) ----------
  function maybePostPop() {
    const st = App.st;
    if (!st || st.done || st.pending.length || $modal.innerHTML.trim() || !Sim.canPost(st) || st.me.flags.postSeen) return;   // 68차: 자격이 처음 생겼을 때 한 번만
    const first = true;
    $modal.innerHTML = `<div class="overlay"><div class="sheet post-alert"><div class="row"><span class="pa-ico">✈️</span><div class="pa-t"><b>${first ? '포스팅 자격을 얻었다!' : '포스팅 신청 가능'}</b><div class="tiny muted">구단이 허락하면 해외(일본·미국) 구단 응찰을 받아볼 수 있다. 능력치·최근 성적이 모자라면 응찰이 없을 수도 있다. 비시즌에 한 번.<br>지금 넘겨도 <b>인생</b> 탭에서 언제든 신청할 수 있다.</div></div></div>
      <div class="row" style="gap:8px;margin-top:10px"><button class="btn small" data-act="post-hide">이번엔 넘기기</button><button class="btn small primary" data-act="post" style="flex:1">포스팅 신청</button></div></div></div>`;
  }
  function devText(st) {
    const d = Sim.debug(st), me = st.me;
    const pa = Object.entries(d.pa).map(([k, v]) => `${Sim.LABEL[k]} ${Math.round(me.r[k])}/${v}`).join('  ');
    return `[숨은 값 · 개발자 모드]\n잠재 등급: ${d.tier}  성장: ${d.growth}  에이징: ${d.aging}\n현재/잠재(PA): ${pa}\n관리 ${d.care}  감독신뢰 ${d.trust}  인기 ${d.pop}  기초체력 ${d.fit}  큰부상 ${d.bigInj}\n스카우트점수 ${d.scout}  1군연차 ${d.svc}/${d.faAt == null ? '-' : d.faAt}  이도류배율 ${d.twMult.main}/${d.twMult.opp}${d.twMult.legend ? '(역대급)' : ''}\n플래그 ${JSON.stringify(d.flags)}\n커리어점수(현재) ${Sim.careerScore(st)}`;
  }
  // 역대 시즌: 해마다 성적·소속·수상·능력치 변화를 한 번에
  function tabCareer(st) {
    const H = st.hist;
    if (!H.length) return `<div class="panel"><div class="muted small">아직 치른 시즌이 없다. 아래 버튼을 눌러 첫 시즌을 시작하자.</div></div>`;
    const me = st.me;
    const keys = me.twoWay ? Sim.ALL : Sim.mainKeys(me);
    const car = st.car;
    const pro = H.filter(h => h.war != null);
    const sum = `<div class="season-sum">
      <div><b>${H.length}</b><span>시즌</span></div>
      <div><b>${pro.length ? f1(car.war) : '-'}</b><span>통산 WAR</span></div>
      <div><b>${pro.length ? f1(Math.max(...pro.map(h => h.war))) : '-'}</b><span>최고 WAR</span></div>
      <div><b>${Sim.disp(car.peak || 0)}</b><span>최고 OVR</span></div></div>`;
    const items = H.slice().reverse().map(h => {
      const line = [];
      const fut = h.lg === 'MLB' ? '마이너 ' : h.lg === 'NPB' ? '2군 ' : '퓨처스 ';
      if (h.bat && h.bat.PA) line.push(`${h.bat.fut ? fut : ''}${Sim.fmtBatShort(h.bat)}`);
      if (h.pit && h.pit.outs) line.push(`${h.pit.fut ? fut : ''}${Sim.fmtPitShort(h.pit)}`);
      if (h.inj) line.push('부상으로 시즌 전체 결장 · 0경기');
      const where = h.stage === 'pro' || h.war != null ? `${h.team} · ${h.lvl}` : h.team;
      const hD = h.ovr != null && h.ovrD ? Sim.dispD(h.ovrD, h.ovr) : 0;
      const ovr = h.ovr != null ? `<span class="s-ovr">OVR <b class="num">${Sim.disp(h.ovr)}</b>${hD ? `<i class="dv ${hD > 0 ? 'up' : 'down'}">${hD > 0 ? '▲' : '▼'}${Math.abs(hD)}</i>` : ''}</span>` : '';
      const aw = (h.awards || (h.note ? h.note.split(', ') : [])).filter(Boolean);
      return `<div class="season-item">
        <div class="s-head"><b class="num">${h.year}</b><span class="muted small">${h.age}세 · ${esc(where)}</span><span class="spacer"></span>${h.war != null && !(h.bat && h.bat.fut && !h.pit) ? `<span class="s-war">WAR <b class="num">${f1(h.war)}</b></span>` : ''}</div>
        ${h.status ? `<div class="small">${esc(h.status)}</div>` : ''}
        ${h.record || h.ps ? `<div class="tiny muted">${esc([h.record, h.ps].filter(Boolean).join(' · '))}</div>` : ''}
        ${h.tourn && h.tourn.length ? `<div class="tiny muted">${h.tourn.map(esc).join(' · ')}</div>` : ''}
        ${line.length ? `<div class="small s-line">${line.map(esc).join('<br>')}</div>` : '<div class="tiny muted">출전 기록 없음</div>'}
        ${aw.length ? `<div class="stamps sm">${aw.map(a => `<span class="stamp ${/MVP|우승|골든/.test(a) ? 'gold' : /각성|전성기|커리어 하이/.test(a) ? 'peak' : ''}">${esc(a)}</span>`).join('')}</div>` : ''}
        <div class="s-chg"><span class="tiny muted">시즌 후 능력치</span>${ovr}</div>
        ${h.chg ? chgChips(h.chg, keys, h.r) : '<div class="tiny muted">(이전 버전 기록이라 변화 정보 없음)</div>'}
      </div>`;
    }).join('');
    return `<div class="panel"><h3>역대 시즌</h3>${sum}${ovrSpark(H)}${items}</div>`;
  }
  // 시즌별 OVR 추이 (작은 선 그래프)
  function ovrSpark(H) {
    const pts = H.filter(h => h.ovr != null);
    if (pts.length < 2) return '';
    const W = 300, Ht = 64, pad = 6;
    const vs = pts.map(h => Sim.disp(h.ovr)), lo = Math.min(...vs) - 2, hi = Math.max(...vs) + 2;
    const x = i => pad + i * (W - pad * 2) / (pts.length - 1), y = v => Ht - pad - (v - lo) / (hi - lo) * (Ht - pad * 2);
    const d = pts.map((h, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(Sim.disp(h.ovr)).toFixed(1)}`).join('');
    const best = vs.indexOf(Math.max(...vs));
    return `<div class="spark"><svg viewBox="0 0 ${W} ${Ht}" preserveAspectRatio="none" aria-label="시즌별 OVR 추이"><path d="${d}" fill="none" stroke="var(--navy)" stroke-width="2" vector-effect="non-scaling-stroke"/><circle cx="${x(best)}" cy="${y(vs[best])}" r="3.5" fill="var(--gold)"/></svg><div class="tiny muted spark-lbl"><span>${pts[0].year}</span><span>OVR 추이 · 최고 ${vs[best]} (${pts[best].year})</span><span>${pts[pts.length - 1].year}</span></div></div>`;
  }
  // ---------- 14차: 육성 방향 (처음 + 커리어 중 2번 변경) ----------
  function focusPanel(st) {
    const me = st.me, F = Sim.BAL.focusChange;
    if (st.done) return '';
    const left = me.tfChanges == null ? F.times : me.tfChanges;
    const tf2On = me.tf2 && me.age <= me.tf2.until;
    const cur = tf2On ? me.tf2.keys : (me.trainFocus && me.trainFocus.length && me.age < Sim.BAL.trainFocus.untilAge ? me.trainFocus : null);
    const curTxt = cur ? `<b>${cur.map(k => Sim.LABEL[k]).join(' · ')}</b> 집중 <span class="muted">· ${tf2On ? `${me.tf2.until}세 시즌까지` : `${Sim.BAL.trainFocus.untilAge - 1}세 시즌까지`}</span>` : '<span class="muted">지금은 특별히 집중하는 능력치가 없다</span>';
    const keys = me.twoWay ? Sim.ALL : Sim.mainKeys(me);
    const pick = App.tfPick || [];
    return `<div class="panel small"><div class="row"><b>훈련 부스트</b><span class="spacer"></span><span class="tiny muted">부스트 바꾸기 남은 ${left}회</span></div>
      <div style="margin-top:4px">${curTxt}</div>
      ${left > 0 ? (App.tfOpen ? `<div class="seg wrap" style="margin-top:8px">${keys.map(k => `<button class="${pick.indexOf(k) >= 0 ? 'on' : ''}" data-act="tf-pick" data-v="${k}">${Sim.LABEL[k]}</button>`).join('')}</div>
        <div class="tiny muted" style="margin:6px 0">새 강점 두 개를 고르면 그쪽 잠재력이 오르고(+), 지금 가장 높은 강점 두 개의 잠재력은 조금 내려간다. 이후 ${F.seasons}시즌 동안 고른 능력치가 더 잘 오른다.</div>
        <div class="row" style="gap:8px"><button class="btn small" data-act="tf-close">취소</button><button class="btn small primary" data-act="tf-apply" ${pick.length === 2 ? '' : 'disabled'}>이 부스트로 바꾸기</button></div>`
        : `<button class="btn small" data-act="tf-open" style="margin-top:8px">훈련 부스트 바꾸기</button>`) : ''}</div>`;
  }
  // ---------- 프로필: 계약·구종 ----------
  function minorName(st) { const c = Sim.cfgOf(st.lg); return c.id === 'KBO' ? '2군(퓨처스)' : c.id === 'MLB' ? '2군(마이너)' : c.minor; }
  function contractPanel(st) {
    const me = st.me;
    if (me.stage !== 'pro') return '';
    const c = me.contract, yr = st.year;
    const left = c ? c.until - yr + 1 : 0;
    const kind = c ? ({ FA: 'FA 계약', '다년': '비FA 다년계약', '1년': '1년 계약', MLB: '메이저리그 계약', NPB: '일본 구단 계약', 'KBO 복귀': 'KBO 복귀 계약' }[c.kind] || c.kind) : '연봉 계약 (매년 갱신)';
    const fa = me.abroad ? '계약이 끝나면 다시 협상' : me.faAt == null ? '-' : me.svc >= me.faAt ? '자격 있음 (계약 종료 시 FA)' : `1군 ${me.faAt - me.svc}시즌 더 채우면 FA (현재 ${me.svc - (me.faBase || 0)}/${me.faAt - (me.faBase || 0)})`;
    const M = Sim.BAL.mil;
    const mil = me.milDone ? (me.milExempt ? `면제 (${me.milExempt})` : '해결') : `미필 · ${M.deadline}세 시즌 전까지 입대 (상무 기준 OVR ${Sim.disp(M.sangmuOVR)})`;
    const A = Sim.BAL.abroad;
    const ab = me.abroad ? `${Sim.LCFG[me.abroad].name}에서 뛰는 중` : Sim.cfgOf(st.lg).id !== 'KBO' ? '-'
      : !me.milDone ? '병역 해결 후 가능'
      : me.svc >= A.faSvc ? '포스팅 신청 가능 · 해외 FA 자격 있음'
      : me.svc >= A.svc ? `포스팅 신청 가능 · 해외 FA까지 1군 ${A.faSvc - me.svc}시즌`
      : `포스팅까지 1군 ${A.svc - me.svc}시즌 · 해외 FA까지 ${A.faSvc - me.svc}시즌`;
    const more = !c ? [] : [c.bon != null ? ['계약금', c.bon ? Sim.man(c.bon) : '없음'] : null, c.total ? ['총액', `${c.yrs}년 ${Sim.man(c.total)}`] : null, c.total ? ['옵션', c.opts && c.opts.length ? `${c.opts.map(Sim.optTxt).join(' · ')}${c.optGot ? ` · 지금까지 ${Sim.man(c.optGot)} 받음` : ''}` : '없음'] : null, c.total ? ['주전', c.role ? '주전 보장 있음 (계약이 끝날 때까지)' : '보장 없음 (경쟁)'] : null, c.post ? ['해외 협조', '구단이 포스팅을 돕는다 (계약이 끝날 때까지)'] : null].filter(Boolean);
    if (me.role1 && !(c && c.role)) more.push(['역할', me.role1 === 1 ? '주전 보장 있음 (올해까지)' : '보장 없음 (경쟁)']);
    const rows = [['계약', kind], ['연봉', Sim.man(me.salary)], ...more, ['기간', c ? `${c.until}년까지 · ${left > 0 ? `남은 ${left}년` : '올해로 만료'}` : '-'], ['FA', fa], ['해외', ab], ['병역', mil]];
    // 62차: 에이전시 (협상력이 높을수록 연봉 협상·FA 몸값에 유리, 수수료는 연봉에서 뗀다)
    { const ag = me.agency || { tier: me.flags && me.flags.bigAgent ? 'big' : 'small', skill: me.flags && me.flags.bigAgent ? 80 : 40 }, A = Sim.AGENCY[ag.tier]; const g = ag.skill >= 82 ? 'S' : ag.skill >= 66 ? 'A' : ag.skill >= 50 ? 'B' : 'C'; rows.splice(2 + more.length, 0, ['에이전시', `${A.name} · 협상력 ${g}급 · 수수료 ${Math.round(A.fee * 100)}%`]); }
    if (!me.abroad && Sim.cfgOf(st.lg).id === 'KBO') rows.splice(rows.findIndex(r => r[0] === 'FA') + 1, 0, ['FA 등급', `지금 나가면 ${Sim.faGrade(st)}등급`]);
    if (me.post) rows.push(['포스팅', `${me.post.year}년 · 이적료 ${Sim.man(me.post.fee)} (${Sim.teamName(st, me.post.team)})`]);
    if (me.draft) rows.push(['입단', me.draft.round === '육성' ? `${me.draft.year} 육성선수 (${Sim.teamName(st, me.draft.team)})` : `${me.draft.year} 드래프트 ${me.draft.round}라운드 (${Sim.teamName(st, me.draft.team)})`]);
    return `<div class="panel"><h3>계약 상황</h3><div class="kv-list">${rows.map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div></div>`;
  }
  // 구종: 선수마다 고정된 순서(아바타 시드)로 변화구가 정해지고, 변화구·구위 능력치가 오르면 새 구종이 열린다
  const PITCH_POOL = [['슬라이더', 'brk', 0], ['커브', 'brk', -3], ['체인지업', 'stf', -2], ['포크볼', 'stf', -1], ['스플리터', 'stf', -4], ['커터', 'ctl', -2], ['투심', 'vel', -3], ['싱커', 'ctl', -4], ['너클커브', 'brk', -6], ['스위퍼', 'brk', -5]];
  function arsenal(me) {
    const r = me.r;
    let s = ((me.avatar || 7) * 2654435761) >>> 0;
    const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    const pool = PITCH_POOL.slice(); if (me.ars2) pool.push(['써클체인지업', 'ctl', -3]);   // 하던 선수의 구종이 바뀌지 않게 새 선수에게만
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const n = Math.min(5, 1 + (r.brk >= 45) + (r.brk >= 58) + (r.brk >= 70) + (r.stf >= 72));
    const grade = v => v >= 80 ? 'S' : v >= 72 ? 'A' : v >= 64 ? 'B' : v >= 55 ? 'C' : v >= 46 ? 'D' : 'E';
    const fb = Math.round(r.vel * 0.6 + r.stf * 0.4);
    const out = [{ name: '포심 패스트볼', v: fb, g: grade(fb), velo: Sim.velo(r.vel) }];
    pool.forEach((p, i) => { const v = Math.round(r[p[1]] * 0.6 + r.brk * 0.4 + p[2] - i * 1.5 + (rnd() * 8 - 4)), L = plOf(me, p[0]); if (i < n || L.v || L.c || L.m) out.push({ name: p[0], v, g: grade(v) }); });   // 훈련한 구종은 나이가 들어 능력치가 떨어져도 남는다 (2027-01-01)
    ((me.plab && me.plab.h) || []).forEach(t => { const v = Math.round(r.brk - 4); out.push({ name: t, v, g: grade(v) }); });   // 훈련으로 배운 히든 구종
    out.forEach(p => { const L = plOf(me, p.name); if (L.m) { p.v = Math.min(99, p.v + L.m * PLAB.up.m); p.g = grade(p.v); } if (p.velo && L.v) p.velo = Sim.velo(r.vel + L.v * PLAB.up.v); });
    return out;
  }
  function pitchPanel(st) {
    const me = st.me;
    if (me.role !== 'P' && !me.twoWay) return '';
    const ars = arsenal(me), n = plLeft(me), LP = window.Life && Life.pl;
    return `<div class="panel"><h3>구사 구종 <span class="tiny muted">${ars.length}개 · 변화구 능력이 오르면 새 구종이 열린다</span></h3><div class="pitches">${ars.map(p => { const L = plOf(me, p.name), k = (L.v || 0) + (L.c || 0) + (L.m || 0); return `<div class="pitch"><span class="pn">${esc(p.name)}${LP ? ' ' + LP.tag(plNm(p.name)) : ''}${p.velo ? ` <i class="tiny muted">${p.velo}km/h</i>` : ''}${k ? ` <i class="pl-lv">+${k}</i>` : ''}</span><span class="pa-trk"><span class="cur" style="width:${Math.max(5, Math.min(100, p.v))}%"></span></span><b class="pg g-${p.g}">${p.g}</b></div>`; }).join('')}</div>${st.done || !LP ? '' : `<button class="btn block" data-act="plab" data-k="open" style="margin-top:12px">구종 훈련 · 남은 ${n}번</button>`}</div>`;
  }
  // ---------- 구종 훈련 (앱 web/pitch-lab.js 에서 옮김, 2026-12-31 사용자 요청) ----------
  //   시즌마다 훈련 3번 (나이로 센다 — 하던 선수도 지난 시즌 몫을 받는다). 구종의 구속 · 제구 · 움직임을 6단계까지, 휘는 방향은 모양만. 히든 구종은 변화구 능력이 되면 훈련 3번으로 배운다
  //   저장: me.plab = { u 쓴 훈련, n 구종 수(히든 빼고), h 배운 히든 구종, p: { 구종: { v, c, m 단계, d 방향 } } }. 시즌 성적에는 sim.js plabAvg, 직접 경기에는 cgPit
  const PLAB = { per: 3, learn: 3, max: 6, cost: [1, 1, 1, 2, 2, 3], up: { v: 1.2, c: 2, m: 2 } };
  const plNm = s => String(s).split(' ')[0], plOf = (me, t) => (me.plab && me.plab.p[plNm(t)]) || {}, plLeft = me => PLAB.per * Math.max(1, me.age - 16) - ((me.plab && me.plab.u) || 0);
  const plHids = me => Object.keys(Life.pl.PITCH).filter(t => Life.pl.hid(t) && ((me.plab && me.plab.h) || []).indexOf(t) < 0);
  const plSave = (me, t) => { const l = me.plab || (me.plab = { u: 0, n: 1, p: {} }); l.n = arsenal(me).length - (l.h || []).length; return l.p[t] || (l.p[t] = {}); };
  function plShow() {
    const st = App.st, me = st.me, LP = Life.pl, ars = arsenal(me), names = ars.map(p => plNm(p.name)), hs = plHids(me), n = plLeft(me); if (names.indexOf(App.plT) < 0 && hs.indexOf(App.plT) < 0) App.plT = names[0];
    const t = App.plT, btn = (k, v2, on, tx, dis) => `<button class="${on}" data-act="plab" data-k="${k}" data-v="${v2}" ${dis ? 'disabled' : ''}>${tx}</button>`, close = '<button class="btn block" data-act="inv-close" style="margin-top:12px">닫기</button>';
    const head = `<div class="row"><b style="font-size:17px">구종 훈련</b><span class="spacer"></span><span class="small">남은 훈련 <b class="num">${n}번</b></span></div><div class="pl-tabs">${names.map(x => btn('pick', x, x === t ? 'on' : '', x)).join('')}${hs.map(x => btn('pick', x, 'hid' + (x === t ? ' on' : ''), `${x} ${LP.tag(x)}`)).join('')}</div>`;
    let body;
    if (hs.indexOf(t) >= 0) {
      const need = LP.hid(t), b = Sim.disp(me.r.brk), ok = b >= need;
      body = `<div class="pl-hid"><b>${esc(t)}</b> ${LP.tag(t)}<div class="small">${esc(LP.desc(t))}</div><div class="small">변화구 능력치 <b class="num">${need}</b> 이상이면 배울 수 있다 · 지금 <b class="num">${b}</b></div></div>${btn('learn', t, 'btn go block', !ok ? `변화구 ${need - b} 더 필요` : n < PLAB.learn ? `훈련 ${PLAB.learn}번 필요 · ${n}번 남음` : `배우기 · 훈련 ${PLAB.learn}번`, !ok || n < PLAB.learn)}`;
    } else {
      const q = ars[names.indexOf(t)], L = plOf(me, t), pic = LP.draw(t, plMag(q.v), L.d || '', me.throws === 'L' ? -1 : 1, [1, 1]), h = Math.round(Math.abs(pic.b[0]) * 25), z = Math.round(pic.b[1] * 25);
      const km = Math.round(Sim.velo(Math.min(99, me.r.vel + (L.v || 0) * PLAB.up.v)) * LP.PV[t][0]), ct = Sim.disp(Math.min(99, me.r.ctl + (L.c || 0) * PLAB.up.c));
      const row = (k, ko, val) => { const l = L[k] || 0, c = PLAB.cost[l], end = l >= PLAB.max; return `<div class="pl-row"><span class="pl-k">${ko}</span><b class="num">${val}</b><span class="pl-dots" role="img" aria-label="${PLAB.max}단계 중 ${l}단계">${Array.from({ length: PLAB.max }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span>${btn('buy', k, 'btn small', end ? '최고' : `훈련 ${c}번`, end || n < c)}</div>`; };
      body = `<div class="pl-main">${pic.svg}<div class="pl-cm small"><b>${t}</b><span>${LP.tag(t)}</span><span>옆으로 ${h}cm</span><span>${t === '포심' ? z > 0 ? `위로 ${z}cm` : '곧게 온다' : `직구보다 ${Math.abs(z)}cm 아래`}</span><span class="tiny muted">점선은 휘지 않을 때</span></div></div>
        ${row('v', '구속', `${km}km`)}${row('c', '제구', ct)}${row('m', LP.PITCH[t] === 'F' ? '구위' : '움직임', `${q.v} ${q.g}`)}
        <div class="pl-h">휘는 방향 <span class="tiny muted">공의 모양만 바뀐다</span></div><div class="seg pl-dir">${(t === '포심' ? [['', '기본'], ['down', '떠오르게'], ['side', '옆으로'], ['late', '늦게']] : [['', '기본'], ['side', '옆으로'], ['down', '아래로'], ['late', '늦게']]).map(([k, ko]) => btn('dir', k, (L.d || '') === k ? 'on' : '', ko)).join('')}</div>`;
    }
    const html = head + body + close, box = $modal.querySelector('.sheet.pl'); if (box) box.innerHTML = html; else $modal.innerHTML = `<div class="overlay" data-act="inv-close"><div class="sheet pl">${html}</div></div>`;   // 열려 있으면 안쪽만 바꾼다
  }
  function plClick(k, v) {
    const st = App.st, me = st && st.me; if (!me || st.done || !window.Life || !Life.pl) return; const t = App.plT;
    if (k === 'pick') App.plT = v;
    else if (k === 'dir') { const L = plSave(me, t); if (v) L.d = v; else delete L.d; save(); }
    else if (k === 'buy') { const l = plOf(me, t)[v] || 0, c = PLAB.cost[l]; if (['v', 'c', 'm'].indexOf(v) < 0 || l >= PLAB.max || plLeft(me) < c) return; plSave(me, t)[v] = l + 1; me.plab.u += c; save(); }
    else if (k === 'learn') { if (plHids(me).indexOf(t) < 0 || Sim.disp(me.r.brk) < Life.pl.hid(t) || plLeft(me) < PLAB.learn) return; plSave(me, t); (me.plab.h || (me.plab.h = [])).push(t); me.plab.u += PLAB.learn; save(); }
    plShow();
  }
  // 직접 경기로 넘기는 구종: dv 그 구종에만 붙는 구속 · m 휘는 크기 · d 방향 · q 성능 (내 구종 평균과 견준다)
  const plMag = v => 0.7 + Math.max(20, Math.min(99, v)) / 100 * 0.6;
  function cgPit(me) {
    const a = Sim.plabAvg(me) || { v: 0 }, b0 = Sim.velo(me.r.vel + a.v * 0.5), o = {};
    for (const p of arsenal(me)) { const t = plNm(p.name), L = plOf(me, t); o[t] = { dv: Sim.velo(me.r.vel + (L.v || 0) * PLAB.up.v) - b0, m: plMag(p.v), d: L.d || '', q: p.v }; }
    return o;
  }

  // ---------- 대회별 기록 (시즌별 + 합계) ----------
  const COMP_NAME = { HS: '고교 야구', UNIV: '대학리그', IND: '독립리그', MIL: '상무(군 복무)', KBO1: 'KBO 정규시즌', KBO2: '퓨처스리그', KBOPS: 'KBO 포스트시즌', NPB1: 'NPB 정규시즌', NPB2: 'NPB 2군', NPBPS: 'NPB 포스트시즌', MLB1: 'MLB 정규시즌', MLB2: '마이너리그', MLBPS: 'MLB 포스트시즌', NAT: '국가대표' };
  const COMP_ORDER = ['HS', 'UNIV', 'IND', 'MIL', 'KBO2', 'KBO1', 'KBOPS', 'NPB2', 'NPB1', 'NPBPS', 'MLB2', 'MLB1', 'MLBPS', 'NAT'];
  function histLg(h) { return h.lg || (h.lvl === 'A' ? (/^고교/.test(h.team) ? 'HS' : h.team === '독립' ? 'IND' : 'UNIV') : 'KBO'); }
  function compData(st) {
    const C = {};
    // 62차: 부상으로 통째로 날린 시즌(h.inj)도 0으로 한 줄 남긴다
    const add = (key, h, bat, pit, war, def, inj) => {
      if (!(bat && bat.PA) && !(pit && pit.outs) && !inj) return;
      const c = C[key] = C[key] || { key, rows: [] };
      c.rows.push({ year: h.year, age: h.age, team: inj ? `${h.team} (부상)` : h.team, bat: bat && (bat.PA || inj) ? bat : null, pit: pit && (pit.outs || inj) ? pit : null, war, def: def || null });
    };
    for (const h of st.hist) {
      const lg = histLg(h);
      if (lg === 'HS' || lg === 'UNIV' || lg === 'IND' || lg === 'MIL') { add(lg, h, h.bat, h.pit, null); continue; }
      const top = x => x && !x.fut ? x : null;
      add(lg + '1', h, top(h.bat), top(h.pit), h.war, h.def, h.inj);
      add(lg + '2', h, h.futBat || (h.bat && h.bat.fut ? h.bat : null), h.futPit || (h.pit && h.pit.fut ? h.pit : null), null);
      add(lg + 'PS', h, h.psBat, h.psPit, null);
    }
    // 28차: 국가대표 — 대회 한 번이 한 줄 (팀 칸에 대회명·성적)
    for (const t of (st.car.intlRec || [])) add('NAT', { year: t.year, age: t.age, team: `${t.name} · ${t.result}` }, t.bat, t.pit, null);
    return COMP_ORDER.filter(k => C[k]).map(k => C[k]);
  }
  const sumLines = (arr, key) => arr.reduce((a, r) => { const s = r[key]; if (s) for (const k in s) if (typeof s[k] === 'number') a[k] = (a[k] || 0) + s[k]; return a; }, {});
  function batTable(rows, label, withWar) {
    const list = rows.filter(r => r.bat);
    if (!list.length) return '';
    const tot = sumLines(list, 'bat'), warT = list.reduce((a, r) => a + (r.war || 0), 0);
    const hasDef = list.some(r => r.def), defT = sumLines(list, 'def');
    const dcell = d => hasDef ? (d ? `<td>${d.DEF > 0 ? '+' : ''}${f1(d.DEF)}</td><td>${d.E}</td><td>${d.CH ? r3((d.CH - d.E) / d.CH) : '-'}</td>` : '<td>-</td><td>-</td><td>-</td>') : '';
    const line = (b, first, second, war, d, w) => `<tr><td>${first}</td><td>${second}</td><td>${b.G || '-'}</td><td>${b.PA}</td><td>${r3(Sim.AVG(b))}</td><td>${b.H}</td><td>${b.HR}</td><td>${b.RBI}</td><td>${b.R || 0}</td><td>${b.SB || 0}</td><td>${b.BB}</td><td>${b.K}</td><td>${r3(Sim.OBP(b))}</td><td>${r3(Sim.SLG(b))}</td><td>${r3(Sim.OPS(b))}</td><td>${w == null ? "-" : w}</td>${dcell(d)}${withWar ? `<td>${war == null ? '-' : f1(war)}</td>` : ''}</tr>`;
    return `<h4 class="sub-h">${label}</h4><div class="tbl-scroll"><table class="lg rec"><tr><th>연도</th><th>팀</th><th>경기</th><th>타석</th><th>타율</th><th>안타</th><th>홈런</th><th>타점</th><th>득점</th><th>도루</th><th>볼넷</th><th>삼진</th><th>출루율</th><th>장타율</th><th>OPS</th><th>wRC+</th>${hasDef ? '<th>수비 기여</th><th>실책</th><th>수비율</th>' : ''}${withWar ? '<th>WAR</th>' : ''}</tr>
      ${list.map(r => line(r.bat, r.year, esc(r.team), r.war, r.def, r.wrc)).join('')}${list.length > 1 ? line(tot, '합계', `${list.length}시즌`, withWar ? warT : null, hasDef && defT.CH ? defT : null, Sim.wRCsum(list.map(r => ({ PA: r.bat.PA, wrc: r.wrc })))).replace('<tr>', '<tr class="tot">') : ''}</table></div>`;
  }
  function pitTable(rows, label, withWar) {
    const list = rows.filter(r => r.pit);
    if (!list.length) return '';
    const tot = sumLines(list, 'pit'), warT = list.reduce((a, r) => a + (r.war || 0), 0);
    const line = (s, first, second, war) => `<tr><td>${first}</td><td>${second}</td><td>${s.G || 0}</td><td>${s.GS || 0}</td><td>${s.W || 0}</td><td>${s.L || 0}</td><td>${s.SV || 0}</td><td>${s.HLD || 0}</td><td>${ip(s)}</td><td>${f2(Sim.ERA(s))}</td><td>${s.K}</td><td>${s.BB}</td><td>${s.H}</td><td>${s.HR}</td><td>${f2(s.outs ? (s.BB + s.H) * 3 / s.outs : 0)}</td>${withWar ? `<td>${war == null ? '-' : f1(war)}</td>` : ''}</tr>`;
    return `<h4 class="sub-h">${label}</h4><div class="tbl-scroll"><table class="lg rec"><tr><th>연도</th><th>팀</th><th>경기</th><th>선발</th><th>승</th><th>패</th><th>세이브</th><th>홀드</th><th>이닝</th><th>ERA</th><th>탈삼진</th><th>볼넷</th><th>피안타</th><th>피홈런</th><th>WHIP</th>${withWar ? '<th>WAR</th>' : ''}</tr>
      ${list.map(r => line(r.pit, r.year, esc(r.team), r.war)).join('')}${list.length > 1 ? line(tot, '합계', `${list.length}시즌`, withWar ? warT : null).replace('<tr>', '<tr class="tot">') : ''}</table></div>`;
  }
  function tabComp(st) {
    const comps = compData(st);
    if (!comps.length) return `<div class="panel muted small">아직 기록이 없다.</div>`;
    const cur = comps.find(c => c.key === App.compKey) || comps[comps.length - 1];
    App.compKey = cur.key;
    const war = /1$/.test(cur.key);
    const nat = cur.key === 'NAT';
    return `<div class="lg-pick">${comps.map(c => `<button class="${c.key === cur.key ? 'on' : ''}" data-act="compkey" data-v="${c.key}">${COMP_NAME[c.key]}</button>`).join('')}</div>
      <div class="panel"><h3>${COMP_NAME[cur.key]} · ${nat ? '대회별 기록' : '시즌별 기록'}</h3>${[batTable(cur.rows, '타격', war), pitTable(cur.rows, '투구', war)].map(h => nat ? h.replace('<th>팀</th>', '<th>대회</th>').replace(/(\d+)시즌<\/td>/, '$1개 대회</td>') : h).join('')}</div>`;
  }

  // ---------- 통산 (합산 기록·우승·구단별) ----------
  function tabTotal(st) {
    const me = st.me, car = st.car;
    const pro = st.hist.filter(h => !['HS', 'UNIV', 'IND', 'MIL'].includes(histLg(h)));
    const topRows = pro.map(h => ({ year: h.year, team: `${h.team}${histLg(h) !== 'KBO' ? ` (${histLg(h)})` : ''}`, bat: h.bat && !h.bat.fut && (h.bat.PA || h.inj) ? h.bat : null, pit: h.pit && !h.pit.fut && (h.pit.outs || h.inj) ? h.pit : null, war: h.war, def: h.def || null,
      wrc: h.bat && !h.bat.fut && h.bat.PA ? (h.wrc != null ? h.wrc : Sim.wRCp(h.bat, null)) : null }));   // 2026-12-15: wRC+ (이번 업데이트 전 시즌은 KBO 평균 근사값 기준)
    // 구단별
    const byTeam = [];
    const amRows = st.hist.filter(h => ['HS', 'UNIV', 'IND', 'MIL'].includes(histLg(h))).map(h => ({ year: h.year, team: histLg(h) === 'HS' ? '고교 야구부' : histLg(h) === 'IND' ? '독립리그' : histLg(h) === 'MIL' ? h.team : `${h.team} (대학)`, bat: h.bat && h.bat.PA ? h.bat : null, pit: h.pit && h.pit.outs ? h.pit : null, war: null }));
    for (const r of amRows.concat(topRows)) { let t = byTeam.find(x => x.team === r.team); if (!t) byTeam.push(t = { team: r.team, rows: [] }); t.rows.push(r); }
    const titles = (car.awList || []).filter(awKeep).filter(a => /우승/.test(a));
    const amTitles = [];
    for (const h of st.hist) { (h.tourn || []).filter(x => / 우승$/.test(x)).forEach(x => amTitles.push(`${h.year} ${x} (고교)`)); if (/\(우승\)/.test(h.record || '')) amTitles.push(`${h.year} 대학리그 우승 (${h.team})`); }
    const awards = (car.awList || []).filter(awKeep).filter(a => !/우승/.test(a));
    const teamBlock = byTeam.map(t => {
      const yrs = t.rows.map(r => r.year), war = t.rows.reduce((a, r) => a + (r.war || 0), 0);
      const tTitles = titles.filter(a => (car.titles || []).some(x => a.startsWith(String(x.year)) && t.team.startsWith(x.team)));
      return `<details class="team-car" open><summary><b>${esc(t.team)}</b> <span class="muted small">${Math.min(...yrs)}~${Math.max(...yrs)} · ${t.rows.length}시즌${t.rows.some(r => r.war != null) ? ` · WAR ${f1(war)}` : ''}${tTitles.length ? ` · 우승 ${tTitles.length}회` : ''}</span></summary>${batTable(t.rows, '타격', t.rows.some(r => r.war != null))}${pitTable(t.rows, '투구', t.rows.some(r => r.war != null))}</details>`;
    }).join('');
    const tb = car.bat, tp = car.pit;
    const box = (v, k) => `<div><b>${v}</b><span>${k}</span></div>`;
    const batBox = tb && tb.PA ? `<div class="season-sum">${box(r3(Sim.AVG(tb)), '타율')}${box(tb.H, '안타')}${box(tb.HR, '홈런')}${box(tb.RBI, '타점')}</div><div class="season-sum">${box(tb.SB, '도루')}${box(r3(Sim.OBP(tb)), '출루율')}${box(r3(Sim.SLG(tb)), '장타율')}${box(r3(Sim.OPS(tb)), 'OPS')}</div>${(() => { const w = Sim.wRCsum(topRows.filter(r => r.bat && r.wrc != null).map(r => ({ PA: r.bat.PA, wrc: r.wrc }))); return w == null ? '' : `<div class="small muted" style="margin-top:6px">통산 wRC+ <b style="color:var(--ink)">${w}</b></div>`; })()}` : '';
    const pitBox = tp && tp.outs ? `<div class="season-sum">${box(tp.W + '-' + tp.L, '승-패')}${box(tp.SV, '세이브')}${box(ip(tp), '이닝')}${box(f2(Sim.ERA(tp)), 'ERA')}</div><div class="season-sum">${box(tp.K, '탈삼진')}${box(tp.HLD || 0, '홀드')}${box(f2(tp.outs ? (tp.BB + tp.H) * 3 / tp.outs : 0), 'WHIP')}${box(tp.G, '경기')}</div>` : '';
    return `<div class="panel"><h3>구단별 기록</h3>${teamBlock || '<div class="muted small">아직 기록이 없다.</div>'}${byTeam.length ? `<div class="tiny muted" style="margin-top:6px">구단 이름을 누르면 접고 펼 수 있다 · 각 구단의 시즌별 기록과 합계</div>` : ''}</div>
      <div class="panel"><h3>프로 1군 통산</h3>
        <div class="season-sum">${box(pro.length, '프로 시즌')}${box(f1(car.war), '통산 WAR')}${box(car.aw.MVP, 'MVP')}${box(car.aw.KS, '우승')}</div>
        ${batBox}${pitBox}${!batBox && !pitBox ? '<div class="muted small">아직 1군 기록이 없다.</div>' : ''}
        ${car.ps && (car.ps.bat.PA || car.ps.pit.outs) ? `<div class="small muted" style="margin-top:6px">포스트시즌 통산: ${[car.ps.bat.PA ? Sim.fmtBatShort(car.ps.bat) : '', car.ps.pit.outs ? Sim.fmtPitShort(car.ps.pit) : ''].filter(Boolean).map(esc).join(' / ')}</div>` : ''}</div>
      ${hofPanel(st)}
      ${natPanel(st)}
      <div class="panel"><h3>우승 기록</h3>${titles.length || amTitles.length ? `<div class="aw-list">${titles.concat(amTitles).map(a => `<div class="small">🏆 ${esc(a)}</div>`).join('')}</div>` : '<div class="muted small">아직 우승이 없다.</div>'}</div>
      <div class="panel"><h3>수상</h3>${awards.length ? `<div class="stamps sm">${awards.map(a => `<span class="stamp ${/MVP|골든/.test(a) ? 'gold' : ''}">${esc(a)}</span>`).join('')}</div>` : '<div class="muted small">아직 수상이 없다.</div>'}</div>`;
  }
  // 62차: 명예의 전당 기준 — 목록 중 2개 이상을 채워야 헌액
  function hofPanel(st) {
    const me = st.me, B = me.role === 'B' || me.twoWay, P = me.role === 'P' || me.twoWay, tw = !!(me.twoWay || me.twoWayChosen);
    const G = Sim.hofGoals(st).filter(g => !g.k || (g.k === 'B' && B) || (g.k === 'P' && P) || (g.k === 'tw' && tw));
    const need = Sim.BAL.hof.need || 2, n = G.filter(g => g.ok).length;
    return `<div class="panel"><h3>명예의 전당 기준 <span class="tiny muted">${need}개 이상 달성하면 은퇴 때 헌액</span></h3>
      <div class="small" style="margin-bottom:6px">달성 <b>${n}</b> / ${need} ${n >= need ? '<span class="stamp gold" style="margin-left:4px">헌액 기준 충족</span>' : ''}</div>
      <div class="kv-list">${G.map(g => `<div><span>${g.ok ? '✅' : '⬜'} ${esc(g.t)}</span><b>${esc(g.cur)}</b></div>`).join('')}</div></div>`;
  }
  // 28차: 역대 커리어 — 국가대표 통산
  function natPanel(st) {
    const car = st.car, rec = car.intlRec || [];
    const old = (car.intl || []).filter(s => !rec.some(t => s.startsWith(`${t.year} ${t.name}`)));   // 28차 이전 저장분은 결과만 남아 있다
    if (!rec.length && !old.length) return `<div class="panel"><h3>국가대표</h3><div class="muted small">아직 태극마크를 단 적이 없다.</div></div>`;
    const res = rec.map(t => t.result).concat(old.map(s => s.split(' ').pop()));
    const medals = res.filter(x => /메달|우승/.test(x));
    const golds = res.filter(x => /금메달|^우승/.test(x));
    const aw = rec.reduce((a, t) => a + t.awards.length, 0);
    const tb = sumLines(rec, 'bat'), tp = sumLines(rec, 'pit');
    const box = (v, k) => `<div><b>${v}</b><span>${k}</span></div>`;
    const stat = [tb.PA ? `타격 ${r3(Sim.AVG(tb))} · ${tb.H}안타 ${tb.HR}홈런 ${tb.RBI}타점${tb.SB ? ` ${tb.SB}도루` : ""} · OPS ${r3(Sim.OPS(tb))} (${tb.PA}타석)` : '', tp.outs ? `투구 ${ip(tp)}이닝 ERA ${f2(Sim.ERA(tp))} · ${tp.K}탈삼진${tp.W ? ` · ${tp.W}승` : ''}` : ''].filter(Boolean);
    const list = rec.map(t => `<div class="small">${/금메달|^우승/.test(t.result) ? '🥇' : /은메달|준우승/.test(t.result) ? '🥈' : /동메달/.test(t.result) ? '🥉' : '🇰🇷'} ${t.year} ${esc(t.name)} — <b>${esc(t.result)}</b>${t.rank ? ` <span class="muted">(${t.rank}위/${t.field}개국)</span>` : ''}${t.awards.length ? ` · <span style="color:var(--gold)">${t.awards.map(esc).join(', ')}</span>` : ''}</div>`)
      .concat(old.map(s => `<div class="small">🇰🇷 ${esc(s)}</div>`)).join('');
    return `<div class="panel"><h3>국가대표</h3>
      <div class="season-sum">${box(rec.length + old.length, '출전 대회')}${box(golds.length, '금·우승')}${box(medals.length, '메달')}${box(aw, '대회 개인상')}</div>
      ${stat.length ? `<div class="small muted" style="margin:6px 0">${stat.map(esc).join('<br>')}</div>` : ''}
      <div class="aw-list">${list}</div></div>`;
  }
  // 52차: 포스팅 신청은 '인생' 탭의 은퇴하기 바로 아래
  function postBox(st) {
    if (Sim.canReturnKBO && Sim.canReturnKBO(st)) return `<div class="panel small post-box"><b>KBO 복귀</b><div class="muted tiny" style="margin:4px 0 8px">계약이 남아 있어도 정리하고 한국으로 돌아온다. 원소속 구단이 먼저 제안하고, 거절하면 다른 구단들이 제안한다.</div><button class="btn block" data-act="kboret">KBO 복귀 신청</button></div>`;   // 73차
    return Sim.canPost(st) ? `<div class="panel small post-box"><b>해외 진출 · 포스팅</b><div class="muted tiny" style="margin:4px 0 8px">구단이 허락하면 해외 구단 응찰을 받는다. 이적료가 크거나 FA가 가까우면 잘 보내 준다. 능력치·최근 성적이 모자라면 아무 데서도 응찰하지 않을 수 있다. 비시즌에 한 번.</div><button class="btn block" data-act="post">포스팅 신청</button></div>` : '';
  }
  function tabStory(st) {
    return `${st.done ? '' : `<div class="panel small retire-box"><div class="row"><div><b>은퇴하기</b><div class="tiny muted">지금 유니폼을 벗고 바로 은퇴 결산(엔딩)으로 넘어간다.</div></div><span class="spacer"></span><button class="btn small red" data-act="retire-now">은퇴하기</button></div></div>`}
      ${postBox(st)}
      <div class="panel"><h3>인생 이야기</h3>${st.story.slice().reverse().map(s => `<div class="story-item"><span class="y">${s.year}<br>${s.age}세</span><span>${esc(s.text)}</span></div>`).join('')}</div>`;
  }
  // ---------- 기록 계산 (타자·투수) ----------
  const dv0 = (a, b) => b ? a / b : 0;
  const BS = {   // 타자: [키, 이름, 값, 표시, 규정타석 필요, 낮을수록 좋음]
    cols: [
      ['OPS', 'OPS', r => dv0(r.H + r.BB, r.PA) + dv0(r.H + r.D + 2 * r.T + 3 * r.HR, r.AB), r3, 1],
      ['AVG', '타율', r => dv0(r.H, r.AB), r3, 1], ['H', '안타', r => r.H], ['HR', '홈런', r => r.HR], ['RBI', '타점', r => r.RBI], ['R', '득점', r => r.R],
      ['OBP', '출루율', r => dv0(r.H + r.BB, r.PA), r3, 1], ['SLG', '장타율', r => dv0(r.H + r.D + 2 * r.T + 3 * r.HR, r.AB), r3, 1],
      ['G', '경기', r => r.G], ['AB', '타수', r => r.AB], ['K', '삼진', r => r.K], ['BBK', 'BB/K', r => dv0(r.BB, r.K), f2, 1], ['SB', '도루', r => r.SB],
      ['ISO', 'ISO', r => dv0(r.H + r.D + 2 * r.T + 3 * r.HR, r.AB) - dv0(r.H, r.AB), r3, 1], ['BABIP', 'BABIP', r => dv0(r.H - r.HR, r.AB - r.K - r.HR), r3, 1],
      ['DEF', '수비 기여', r => r.DEF || 0, v => (v > 0 ? '+' : '') + f1(v)], ['E', '실책', r => r.E || 0, null, 1, 1], ['FPCT', '수비율', r => r.CH ? (r.CH - r.E) / r.CH : 0, r3, 1],
      ['WAR', 'WAR', r => r.war, f1],
    ],
    qual: (r, g) => r.PA >= 3.1 * g,
  };
  const PS = {
    cols: [
      ['ERA', 'ERA', r => dv0(r.ER * 27, r.outs), f2, 1, 1], ['G', '경기', r => r.G], ['W', '승리', r => r.W], ['L', '패', r => r.L], ['SV', '세이브', r => r.SV], ['HLD', '홀드', r => r.HLD],
      ['IP', '이닝', r => r.outs, v => Math.floor(v / 3) + (v % 3 ? '.' + v % 3 : '')], ['SHO', '완봉', r => r.SHO], ['CG', '완투', r => r.CG], ['K', '탈삼진', r => r.K], ['BB', '볼넷', r => r.BB],
      ['H', '피안타', r => r.H], ['HR', '피홈런', r => r.HR], ['WHIP', 'WHIP', r => dv0((r.BB + r.H) * 3, r.outs), f2, 1, 1],
      ['K9', 'K/9', r => dv0(r.K * 27, r.outs), f2, 1], ['BB9', 'BB/9', r => dv0(r.BB * 27, r.outs), f2, 1, 1], ['HR9', 'HR/9', r => dv0(r.HR * 27, r.outs), f2, 1, 1],
      ['KBB', 'K/BB', r => dv0(r.K, r.BB), f2, 1], ['BABIP', 'BABIP', r => dv0(r.H - r.HR, r.BF - r.K - r.HR - r.BB), r3, 1, 1],
      ['FIP', 'FIP', (r, c) => dv0((13 * r.HR + 3 * r.BB - 2 * r.K) * 3, r.outs) + c, f2, 1, 1], ['WAR', 'WAR', r => r.war, f1],
    ],
    qual: (r, g) => r.outs >= 3 * g,
  };
  // 기록 표: kind 'bat'|'pit', 정렬 키, 규정 적용 여부, 최대 행 수
  function recTable(st, S, kind, rows, sortKey, opt) {
    const D = kind === 'bat' ? BS : PS;
    const col = D.cols.find(c => c[0] === sortKey) || (opt.qualify ? D.cols[0] : [null]);
    const g = S.games, cF = S.cFIP || 0;
    let list = rows.slice();
    if (opt.qualify && col[4]) list = list.filter(r => D.qual(r, g) && ((col[0] !== 'E' && col[0] !== 'FPCT') || r.CH > 0));
    if (col[0]) list.sort((a, b) => col[5] ? col[2](a, cF) - col[2](b, cF) : col[2](b, cF) - col[2](a, cF));
    if (opt.limit) list = list.slice(0, opt.limit);
    const fmt = (c, r) => { const v = c[2](r, cF); return c[3] ? c[3](v) : Math.round(v); };
    const head = D.cols.map(c => `<th class="${c[0] === col[0] ? 'sort' : ''}" data-act="${opt.act}" data-v="${c[0]}">${c[1]}</th>`).join('');
    const body = list.map((r, i) => `<tr class="${r.me ? 'me' : ''}"><td>${opt.rank ? i + 1 : ''}</td><td>${esc(r.n)}${r.f ? '<span class="tiny muted">(외)</span>' : ''}${opt.team ? `<div class="tiny muted">${esc(Sim.teamName(st, r.t))}</div>` : `<div class="tiny muted">${esc(Sim.POSNAME[r.pos] || r.pos)} · ${r.age}세${App.dev && r.ovr != null ? ` · OVR ${Sim.disp(r.ovr)}` : ''}</div>`}</td>${D.cols.map(c => `<td class="${c[0] === col[0] ? 'sort' : ''}">${fmt(c, r)}</td>`).join('')}</tr>`).join('');
    return `<div class="tbl-scroll"><table class="lg rec"><tr><th>${opt.rank ? '#' : ''}</th><th>선수</th>${head}</tr>${body || `<tr><td colspan="${D.cols.length + 2}" class="muted">${opt.qualify && col[4] ? '규정 기록을 채운 선수가 없다' : '기록 없음'}</td></tr>`}</table></div>
      <div class="tiny muted" style="margin-top:4px">머리글을 누르면 그 기록으로 정렬${col[4] && opt.qualify ? ` · 비율 기록은 규정${kind === 'bat' ? `타석(${Math.round(3.1 * g)})` : `이닝(${g})`} 이상만` : ''}</div>`;
  }
  function standingsHTML(st, L, cfg) {
    const myT = st.me.team, mineU = st.me.univTeam, psSet = new Set((L.post && L.post.seeds) || []);
    const groups = cfg.two ? cfg.two.map(s => [s, L.standings.filter(x => x.sub === s)]) : [[null, L.standings]];
    const tie = L.standings.some(s => s.ties != null);   // 무승부를 세는 리그(인생모드·랭킹전)는 경기·승·무·패를 모두 보여 준다
    const gb = (a, s) => { const g = a ? (a.wins - s.wins + s.losses - a.losses) / 2 : 0; return g ? g.toFixed(1) : '-'; };   // 경기차: 1위와의 차이 (나뉜 리그는 그 안의 1위)
    return groups.map(([gname, list]) => `${gname ? `<h4 class="sub-h">${esc(gname)}</h4>` : ''}<table class="lg click"><tr><th>#</th><th>구단</th><th>경기</th><th>승</th>${tie ? '<th>무</th>' : ''}<th>패</th><th>승률</th><th style="white-space:nowrap">경기차</th><th></th></tr>${list.map((s, i) => `<tr class="${s.id === myT || s.id === mineU || s.id === 'F_' + myT ? 'me' : ''} ${App.lgTeam === s.id ? 'sel' : ''}" data-act="lgteam" data-v="${s.id}"><td>${gname ? i + 1 : s.rank}</td><td>${esc(s.name)} <span class="tiny muted">›</span></td><td>${s.wins + s.losses + (s.ties || 0)}</td><td>${s.wins}</td>${tie ? `<td>${s.ties || 0}</td>` : ''}<td>${s.losses}</td><td>${r3(s.pct)}</td><td>${gb(list[0], s)}</td><td>${psSet.has(s.id) ? '<span class="ps-tag">PS</span>' : ''}</td></tr>`).join('')}</table>`).join('');
  }
  function tabLeague(st) {
    const list = Sim.leagueList(st);
    const cur = list.find(x => x.id === App.lgId) || list.find(x => x.mine) || list[0];
    App.lgId = cur.id;
    const { L, cfg } = cur;
    const pick = `<div class="lg-pick">${list.map(x => `<button class="${x.id === cur.id ? 'on' : ''}" data-act="lgid" data-v="${x.id}">${esc(x.cfg.short)}${x.mine ? ' <i>●</i>' : ''}</button>`).join('')}</div>`;
    if (!L.standings) return `${pick}<div class="panel muted small">첫 시즌이 끝나면 ${esc(cfg.name)} 기록이 열린다.</div>`;
    const yr = L.year || (st.year - 1);
    const post = L.post && L.post.rounds.length ? L.post.rounds.map(r => `${esc(r.name)}: <b>${esc(Sim.teamName(st, r.win))}</b> ${r.score} <span class="muted">vs ${esc(Sim.teamName(st, r.lose))}</span>`).join('<br>') : (L.post ? `우승: <b>${esc(Sim.teamName(st, L.post.champion))}</b> (정규시즌 1위)` : '');
    const S = L.stats;
    const kind = App.recKind || 'bat';
    const sortKey = kind === 'bat' ? (App.recBat || 'OPS') : (App.recPit || 'ERA');
    const recs = S ? `<div class="seg" style="margin-bottom:8px">${[['bat', '타자'], ['pit', '투수']].map(([k, t]) => `<button class="${kind === k ? 'on' : ''}" data-act="reckind" data-v="${k}">${t} 기록실</button>`).join('')}</div>${recTable(st, S, kind, S[kind], sortKey, { qualify: true, limit: 20, rank: true, team: true, act: 'recsort' })}` : '<div class="muted small">기록 없음</div>';
    const teamPanel = App.lgTeam && L.teams.some(t => t.id === App.lgTeam) ? teamRoster(st, L, App.lgTeam) : '';
    return `${pick}
      <div class="panel"><h3>${yr} ${esc(cfg.name)} 순위</h3>${standingsHTML(st, L, cfg)}<div class="tiny muted" style="margin-top:4px">구단을 누르면 소속 선수 기록이 열린다</div><div class="small" style="margin-top:10px">${post}</div>${L.dynNote ? `<div class="small" style="margin-top:6px">👑 ${esc(L.dynNote)}</div>` : ''}</div>
      ${teamPanel}
      <div class="panel"><h3>기록실 TOP 20</h3>${recs}</div>
      ${L.awards ? `<div class="panel"><h3>시상</h3>${awardsHTML(st, L.awards)}</div>` : ''}`;
  }
  // 수상자 주요 기록: 해당 부문 기록을 앞에, 나머지 대표 기록과 WAR를 뒤에
  function awardLine(e, focus) {
    if (!e) return '';
    const parts = [];
    if (e.pit && e.pit.outs && (!e.bat || !e.bat.PA || /다승|평균자책|세이브|투수/.test(focus || ''))) {
      const p = e.pit;
      const main = { '다승왕': `${p.W}승`, '평균자책점왕': `ERA ${f2(Sim.ERA(p))}`, '세이브왕': `${p.SV || 0}세이브`, '탈삼진왕': `${p.K}K` }[focus];
      if (main) parts.push(`<b>${main}</b>`);
      // 72차: 굵게 쓴 기록(타이틀)은 아래 줄에서 빼서 두 번 안 나오게
      parts.push([focus === '다승왕' ? `${p.L}패` : `${p.W}승 ${p.L}패`, p.SV && focus !== '세이브왕' ? `${p.SV}세이브` : '', `${ip(p)}이닝`, focus === '평균자책점왕' ? '' : `ERA ${f2(Sim.ERA(p))}`, focus === '탈삼진왕' ? '' : `${p.K}K`].filter(Boolean).join(' '));
    }
    if (e.bat && e.bat.PA && !(e.pit && e.pit.outs && /다승|평균자책|세이브|투수/.test(focus || ''))) {
      const b = e.bat;
      const main = { '타격왕': `타율 ${r3(Sim.AVG(b))}`, '안타왕': `${b.H}안타`, '홈런왕': `${b.HR}홈런`, '타점왕': `${b.RBI}타점`, '도루왕': `${b.SB}도루` }[focus];
      if (main) parts.push(`<b>${main}</b>`);
      parts.push([focus === '타격왕' ? '' : r3(Sim.AVG(b)), focus === '홈런왕' ? '' : `${b.HR}홈런`, focus === '타점왕' ? '' : `${b.RBI}타점`, b.SB && focus !== '도루왕' ? `${b.SB}도루` : '', `OPS ${r3(Sim.OPS(b))}`].filter(Boolean).join(' '));
    }
    parts.push(`WAR ${f1(e.war)}`);
    return `<div class="aw-line tiny">${parts.filter((x, i, a) => a.indexOf(x) === i).join(' · ')}</div>`;
  }
  function awardsHTML(st, aw) {
    const row = (title, e, focus) => e ? `<div class="aw-item ${e.me ? 'me' : ''}"><span class="aw-t">${esc(title)}</span><div><b>${esc(e.name)}</b> <span class="muted small">${esc(Sim.teamName(st, e.team))}</span>${awardLine(e, focus || title)}</div></div>` : '';
    const gg = aw.gg ? Object.entries(aw.gg).flatMap(([pos, list]) => (list || []).filter(Boolean).map(e => row(`골든글러브 ${pos === 'P' ? '투수' : Sim.POSNAME[pos] || pos}`, e, pos === 'P' ? '투수' : ''))).join('') : '';
    return `<div class="aw-list">${row('MVP', aw.mvp)}${row('신인왕', aw.roy)}${Object.entries(aw.titles).map(([k, e]) => row(k, e, k)).join('')}</div>
      ${gg ? `<details class="aw-gg"><summary class="small">골든글러브 수상자 보기</summary><div class="aw-list">${gg}</div></details>` : ''}`;
  }
  // 구단 선수 기록 (시즌 종료 시점 명단)
  function teamRoster(st, L, id) {
    const S = L.stats, name = Sim.teamName(st, id);
    if (!S) return `<div class="panel"><h3>${esc(name)}</h3><div class="muted small">다음 시즌이 끝나면 선수 기록이 쌓인다.</div></div>`;
    const bats = S.bat.filter(r => r.t === id).sort((a, b) => b.PA - a.PA);
    const pits = S.pit.filter(r => r.t === id).sort((a, b) => b.GS - a.GS || b.outs - a.outs);
    return `<div class="panel"><div class="row"><h3 style="margin:0">${esc(name)} · ${S.year} 시즌 선수 기록</h3><span class="spacer"></span><button class="btn small" data-act="lgteam" data-v="">닫기</button></div>
      <div class="tiny muted" style="margin:6px 0">타자 ${bats.length}명 · 투수 ${pits.length}명${App.dev ? ' · 관리자: OVR 표시' : ''}</div>
      <h4 class="sub-h">타자</h4>${recTable(st, S, 'bat', bats, App.rosBat || 'PA_', { act: 'rossort-b' })}<h4 class="sub-h">투수</h4>${recTable(st, S, 'pit', pits, App.rosPit || 'GS_', { act: 'rossort-p' })}</div>`;
  }
  function statBoxes(res) {
    const box = (v, k) => `<div><b>${v}</b><span>${k}</span></div>`;
    const b = res.bat, p = res.pit, fb = res.futBat, fp = res.futPit;
    const isAm = res.stage !== 'pro';
    let html = '';
    // 2026-12-18: 안타·타석도 칸에 넣는다. 칸이 많으면 글자를 줄여 한 줄에 (seven · eight)
    const batRow = (s, war, label) => `${label ? `<div class="tiny muted" style="margin:6px 0 4px">${label}</div>` : ''}<div class="statline ${war == null ? 'seven' : 'eight'}">${box(r3(Sim.AVG(s)), '타율')}${box(s.H || 0, '안타')}${box(s.HR, '홈런')}${box(s.RBI, '타점')}${box(s.SB || 0, '도루')}${box(r3(Sim.OPS(s)), 'OPS')}${box(s.PA, '타석')}${war == null ? '' : box(f1(war), 'WAR')}</div>`;
    const pitRow = (s, war, label) => `${label ? `<div class="tiny muted" style="margin:6px 0 4px">${label}</div>` : ''}<div class="statline ${war == null ? 'six' : 'seven'}">${box(ip(s), '이닝')}${box(f2(Sim.ERA(s)), '평균자책점')}${box((s.W || 0) + '-' + (s.L || 0), '승-패')}${box(s.HLD || 0, '홀드')}${box(s.SV || 0, '세이브')}${box(s.K || 0, '탈삼진')}${war == null ? '' : box(f1(war), 'WAR')}</div>`;
    if (b && b.PA) html += batRow(b, isAm ? null : (res.warB != null ? res.warB : res.war), (p && p.outs) ? '타격' : '');
    if (b && b.PA && !isAm && App.st) { const h = App.st.hist.find(x => x.year === res.year && x.wrc != null); if (h) html += `<div class="tiny muted" style="margin-top:4px">wRC+ <b style="color:var(--ink)">${h.wrc}</b></div>`; }   // 2026-12-15 · 2026-12-18: 안타·타석은 칸으로 옮겼다
    if (p && p.outs) html += pitRow(p, isAm ? null : (res.warP != null ? res.warP : res.war), (b && b.PA) ? '투구' : '');
    if (!html && (fb || fp)) {
      const mn = res.minor || '2군(퓨처스)';
      if (fb && fb.PA) html += batRow(fb, null, mn);
      if (fp && fp.outs) html += pitRow(fp, null, mn);
    } else {
      const mn = (res.minor || '2군(퓨처스)').replace(/^2군\((.+)\)$/, '$1');
      if (fb && fb.PA >= 40) html += `<div class="tiny muted" style="margin-top:6px">${esc(mn)}: ${Sim.fmtBatShort(fb)}</div>`;
      if (fp && fp.outs >= 30) html += `<div class="tiny muted" style="margin-top:6px">${esc(mn)}: ${Sim.fmtPitShort(fp)}</div>`;
    }
    return html || '<div class="muted small">출전 기록 없음</div>';
  }

  // ================================================================
  // 시즌 결과
  // ================================================================
  function viewResult() {
    const st = App.st, res = App.res, me = st.me;
    const shownKeys = me.twoWay ? Sim.ALL : Sim.mainKeys(me);
    const ch = dispChg(res.changes, shownKeys, me.r);
    const ovrD = res.ovrD ? Sim.dispD(res.ovrD, res.ovr) : 0;
    const team = res.team;
    const ps = res.psLine;
    let psTxt = '';
    if (res.post) {
      const champ = Sim.teamName(st, res.post.champion);
      psTxt = ps ? `포스트시즌: <b>${esc(ps.result)}</b>${ps.bat && ps.bat.PA ? ` · ${ps.bat.PA}타석 ${r3(Sim.AVG(ps.bat))} ${ps.bat.HR}홈런` : ''}${ps.pit && ps.pit.outs ? ` · ${ip(ps.pit)}이닝 평균자책점 ${f2(Sim.ERA(ps.pit))}` : ''}` : `${esc(res.post.champName || '한국시리즈')} 우승: ${esc(champ)}`;
    }
    const rv = res.rivalLine;
    return `
      <div class="topbar"><span class="title">${res.stage === 'pro' ? '시즌 결산' : '시즌 결과'}</span><span class="spacer"></span>${devToggle()}</div>
      <div class="panel reveal">
        <div class="res-head"><h2>${res.year}</h2><span class="muted">${res.age}세 · ${res.stage === 'hs' ? '고교' : res.stage === 'univ' ? '대학' : res.stage === 'indie' ? '독립리그' : res.stage === 'mil' ? '군 복무' : '프로'}</span></div>
        <div class="status-line">${esc(res.statusText || '')}</div>
        <div style="margin-top:12px">${statBoxes(res)}</div>${res.def ? `<div class="small muted" style="margin-top:6px">수비: 기여 <b style="color:var(--ink)">${res.def.DEF > 0 ? '+' : ''}${f1(res.def.DEF)}점</b> · 실책 ${res.def.E} · 수비율 ${r3((res.def.CH - res.def.E) / res.def.CH)}</div>` : ''}
        ${res.awards.length || res.ms.length ? `<div class="stamps">${res.awards.map(a => `<span class="stamp ${/MVP|우승|골든/.test(a) ? 'gold' : /각성|전성기|커리어 하이/.test(a) ? 'peak' : ''}">${esc(a)}</span>`).join('')}${res.ms.map(m => `<span class="ribbon">통산 ${esc(m)}</span>`).join('')}</div>` : ''}
      </div>
      ${res.peak ? `<div class="panel reveal peak-banner ${res.peak.phase}"><div class="peak-title">${esc(res.peak.title)}</div><div class="peak-text">${esc(res.peak.text)}</div></div>` : ''}
      ${team ? `<div class="panel reveal"><h3>팀</h3><div><b>${esc(team.name)}</b> <span class="muted">${esc(team.record || '')}</span></div>${team.tourn && team.tourn.length ? `<div class="small muted" style="margin-top:4px">${team.tourn.map(esc).join(' · ')}</div>` : ''}${psTxt ? `<div class="small" style="margin-top:6px">${psTxt}</div>` : ''}</div>` : ''}
      ${res.leaderLine || rv ? `<div class="panel reveal"><h3>리그 속의 나</h3>${res.leaderLine ? `<div class="small">${esc(res.leaderLine)}</div>` : ''}${rv ? `<div class="vs" style="margin-top:10px"><div><b>${esc(me.name)}</b><div class="tiny muted">WAR ${f1(rv.myWar || 0)}</div></div><div class="mid">VS</div><div class="r"><b>${esc(rv.name)}</b> <span class="tiny muted">${esc(rv.team)}</span><div class="tiny muted">${esc(rv.line)} · WAR ${f1(rv.war)}</div></div></div>` : ''}</div>` : ''}
      <div class="panel reveal"><h3>능력치 변화</h3>${ch.length ? `<div class="changes">${ch.map(([k, d]) => `<span class="chg ${d > 0 ? 'up' : 'down'}">${Sim.LABEL[k]} ${d > 0 ? '+' : ''}${d}</span>`).join('')}</div>` : '<div class="muted small">변화 없음</div>'}
        <div class="small muted" style="margin-top:8px">오버롤 ${Sim.disp(res.ovr)}${ovrD ? ` <i class="dv ${ovrD > 0 ? 'up' : 'down'}">${ovrD > 0 ? '▲' : '▼'}${Math.abs(ovrD)}</i>` : ''}${res.scout ? ` · 스카우트 관심도: <b style="color:var(--ink)">${esc(res.scout)}</b>` : ''}${res.salary ? ` · 내년 연봉 ${Sim.man(res.salary)}` : ''}</div></div>
      ${res.intl && res.intl.length ? `<div class="panel reveal"><h3>국제대회</h3>${res.intl.map(t => `<div class="small" style="margin-top:4px"><b>${esc(t.name)}</b>${t.exempt ? ' <span class="tiny muted">(병역 혜택 대회)</span>' : ''} — ${t.selected ? (t.outcome ? (t.outcome === '소집 고사' ? '국가대표에 뽑혔지만 소집을 고사했다.' : `<b style="color:var(--gold)">국가대표 출전 · ${esc(t.outcome)}</b>`) : '<b style="color:var(--gold)">국가대표 발탁</b>') : `<span class="muted">선발 실패 · ${esc(t.why || '')}</span>`}</div>`).join('')}</div>` : ''}
      ${res.optPay && res.optPay.length ? `<div class="panel reveal"><h3>계약 옵션</h3>${res.optPay.map(o => `<div class="small" style="margin-top:4px">${o.ok ? '✅' : '❌'} ${esc(o.t)} — ${o.ok ? `<b>${Sim.man(o.amt)}</b> 받음` : '채우지 못했다'}</div>`).join('')}</div>` : ''}
      ${res.invest && res.invest.length ? `<div class="panel reveal"><h3>투자 결과</h3>${res.invest.map(t => `<div class="small" style="margin-top:4px">${esc(t)}</div>`).join('')}</div>` : ''}
      ${reactPanel(res)}
      ${App.dev ? `<div class="dev">계산 ${res.ms_time}ms · playCoef ${f2(res.playCoef || 0)} · 구간 ${(res.segs || []).join(',')}</div>` : ''}
      <div class="dock"><div class="in"><button class="btn go block" data-act="res-next">${st.done ? '은퇴 결산 보기' : st.pending.length ? `다음 (${st.pending.length}개의 결정)` : '다음 시즌으로'}</button></div></div>`;
  }

  // 75차: 반응 — 팬 반응 · 스카우팅 리포트 · 구단 내 평판 (예전 저장은 팬 반응만)
  function reactPanel(res) {
    const R = res.react, fan = (R && R.fan) || res.news || [];
    if (!fan.length && !R && !res.lgNote) return '';
    const sec = (t, a, by) => a && a.length ? `<div class="react-sec"><div class="react-h">${t}${by ? ` <span class="tiny muted">${esc(by)}</span>` : ''}</div>${a.map(n => `<div class="news">${esc(n)}</div>`).join('')}</div>` : '';
    return `<div class="panel reveal"><h3>반응</h3>${res.lgNote ? sec('📰 리그 소식', [res.lgNote]) : ''}${sec('📣 팬 반응', fan)}${R ? sec('📋 스카우팅 리포트', R.scout, R.scoutBy) + sec('🏟️ 구단 내 평판', R.club) : ''}</div>`;
  }

  // ================================================================
  // 로딩 (시즌 진행 연출)
  // ================================================================
  const LOAD_MSG = {
    pro: ['스프링캠프 출발', '시범경기 점검', '개막전', '전반기 일정 소화 중', '올스타 브레이크', '후반기 순위 싸움', '정규시즌 최종전'],
    hs: ['동계 훈련', '주말리그 개막', '전국대회 예선', '전국대회 본선', '시즌 마무리'],
    univ: ['동계 훈련', '대학리그 개막', '전국대학선수권', '시즌 마무리'],
    post: ['포스팅 공시', '구단 응찰 접수 중', '응찰 마감 임박', '결과 집계 중'],
    mil: ['입소', '훈련소 생활', '부대 배치', '전반기 일정', '후반기 일정', '시즌 마무리'],
    indie: ['입단 테스트 준비', '독립리그 개막', '원정 버스 이동 중', '시즌 마무리'],
  };
  function viewLoading() {
    const L = App.loading;
    const msgs = LOAD_MSG[L.stage] || LOAD_MSG.pro;
    const i = Math.min(msgs.length - 1, Math.floor(L.p * msgs.length));
    return `<div class="loading-screen">
      <div class="ld-year num">${L.year}</div>
      <div class="ld-sub">${L.stage === 'post' ? '포스팅 진행 중' : L.stage === 'pro' ? '정규시즌 진행 중' : '시즌 진행 중'}</div>
      <div class="ld-ball" aria-hidden="true"></div>
      <div class="ld-bar"><span style="width:${Math.round(L.p * 100)}%"></span></div>
      <div class="ld-msg">${esc(msgs[i])}…</div>
    </div>`;
  }
  // opts.pauseAt(0~1)에서 opts.onPause(resume)를 부르고 멈춘다 → resume()을 부르면 이어서 진행 (17차: 시즌 중 국가대표)
  function startLoading(onDone, stageOver, opts) {
    const st = App.st;
    opts = opts || {};
    App.loading = { year: opts.year || st.year, stage: stageOver || opts.stage || st.me.stage, p: 0 };
    App.view = 'loading'; render(); window.scrollTo(0, 0);
    const dur = 800;   // 2026-12-23 (사용자 요청): 로딩은 1초쯤
    let t0 = performance.now(), base = 0, paused = false;
    const tick = () => {
      if (App.view !== 'loading' || paused) return;
      App.loading.p = Math.min(1, base + (performance.now() - t0) / dur);
      const bar = document.querySelector('.ld-bar span'), msg = document.querySelector('.ld-msg');
      if (bar) bar.style.width = Math.round(App.loading.p * 100) + '%';      if (msg) { const m = LOAD_MSG[App.loading.stage] || LOAD_MSG.pro; msg.textContent = m[Math.min(m.length - 1, Math.floor(App.loading.p * m.length))] + '…'; }
      if (opts.pauseAt != null && App.loading.p >= opts.pauseAt) {
        const pa = opts.pauseAt; opts.pauseAt = null; paused = true;
        opts.onPause(() => { App.view = 'loading'; App.loading.p = pa; render(); base = pa; t0 = performance.now(); paused = false; setTimeout(tick, 33); });
        return;
      }
      if (App.loading.p >= 1) { setTimeout(onDone, 250); return; }
      setTimeout(tick, 33);
    };
    setTimeout(tick, 33);
  }

  // ================================================================
  // 정규시즌 종료 → 포스트시즌(시리즈별) → 시즌 결산
  // ================================================================
  function viewRegular() {
    const st = App.st, res = App.res, me = st.me;
    const stand = res.league.standings, post = res.league.post;
    const cfg = Sim.LCFG[res.league.cid || 'KBO'];
    const myT = me.team;
    const mine = stand.find(s => s.id === myT);
    const inPS = mine && post && post.seeds.indexOf(myT) >= 0;
    const rk = mine ? (cfg.two ? `${mine.sub} ${mine.subRank}위` : `${mine.rank}위`) : '';
    return `
      <div class="topbar"><span class="title">정규시즌 종료</span><span class="spacer"></span>${devToggle()}</div>
      <div class="panel reveal">
        <div class="res-head"><h2>${res.year}</h2><span class="muted">${res.age}세 · ${esc(cfg.name)} ${cfg.games}경기</span></div>
        <div class="status-line">${esc(res.statusText || '')}</div>
        <div style="margin-top:12px">${statBoxes(res)}</div>${res.def ? `<div class="small muted" style="margin-top:6px">수비: 기여 <b style="color:var(--ink)">${res.def.DEF > 0 ? '+' : ''}${f1(res.def.DEF)}점</b> · 실책 ${res.def.E} · 수비율 ${r3((res.def.CH - res.def.E) / res.def.CH)}</div>` : ''}
        ${res.leaderLine ? `<div class="small" style="margin-top:10px">${esc(res.leaderLine)}</div>` : ''}
      </div>
      <div class="panel reveal"><h3>최종 순위</h3>
        ${standingsHTML(st, { standings: stand, post }, cfg)}
        <div class="small" style="margin-top:10px">${mine ? (inPS ? `<b>${esc(mine.name)}</b>, ${rk}로 가을야구 진출!` : `${esc(Sim.josa(mine.name, "은", "는"))} ${rk}. 올해 가을야구는 TV로 본다.`) : ''}</div>
      </div>
      <div class="dock"><div class="in"><button class="btn go block" data-act="ps-start">포스트시즌 시작 ▶</button><button class="btn block small ghost" data-act="ps-skip" style="margin-top:8px">포스트시즌 건너뛰고 결산 보기</button></div></div>`;
  }
  function teamTag(st, id, myT) { return `<span class="${id === myT ? 'my-team' : ''}">${esc(Sim.teamName(st, id))}</span>`; }
  // 빌드 104: 우리 팀이 나오는 다음 시리즈 (지금 시리즈 포함). 없으면 -1
  function psMyRound(post, myT, from) {
    for (let i = from; i < post.rounds.length; i++) { const r = post.rounds[i]; if (r.hi === myT || r.lo === myT) return i; }
    return -1;
  }
  function seriesHead(st, r) {
    return `${teamTag(st, r.hi, st.me.team)} <span class="tiny muted">${r.hiSeed}위</span> vs ${teamTag(st, r.lo, st.me.team)} <span class="tiny muted">${r.loSeed}위</span>`;
  }
  function viewPost() {
    const st = App.st, res = App.res, ps = App.ps;
    const post = res.league.post;
    const myT = st.me.team;
    const NEED = i => post.rounds[i].needTxt || '';
    const myLine = post.me;
    const rounds = post.rounds.map((r, i) => {
      if (i > ps.idx) {
        const known = post.rounds.slice(0, i).every(x => x.win !== r.lo && x.lose !== r.lo) && r.loSeed;
        return `<div class="ps-round wait"><div class="ps-name">${esc(r.name)} <span class="tiny muted">${NEED(i)}</span></div><div class="small muted">${teamTag(st, r.hi, myT)} <span class="tiny">${r.hiSeed}위</span> vs ${known ? `${teamTag(st, r.lo, myT)} <span class="tiny">${r.loSeed}위</span>` : '앞 시리즈 승자'}</div></div>`;
      }
      const shown = i < ps.idx ? r.games.length : ps.shown;
      let a = r.adv, b = 0;
      const games = r.games.slice(0, shown).map((g, gi) => {
        if (g.win === r.hi) a++; else b++;
        const hiRuns = g.win === r.hi ? g.runs[0] : g.runs[1], loRuns = g.win === r.hi ? g.runs[1] : g.runs[0];
        return `<div class="game ${gi === shown - 1 && i === ps.idx && ps.playing ? 'new' : ''}"><span class="tiny muted">${gi + 1}차전</span><span class="${g.win === r.hi ? 'w' : ''}">${esc(Sim.teamName(st, r.hi))} ${hiRuns}</span><span class="muted">:</span><span class="${g.win === r.lo ? 'w' : ''}">${loRuns} ${esc(Sim.teamName(st, r.lo))}</span></div>`;
      }).join('');
      const done = i < ps.idx;
      const mySeries = done && myLine ? myLine.series.find(s => s.round === i) : null;
      const myTxt = mySeries ? `<div class="ps-me small">${esc(st.me.name)}: ${[mySeries.bat && mySeries.bat.PA ? Sim.fmtBatShort(mySeries.bat) : '', mySeries.pit && mySeries.pit.outs ? Sim.fmtPitShort(mySeries.pit) : ''].filter(Boolean).map(esc).join(' / ') || '출전 기록 없음'}</div>` : '';
      return `<div class="ps-round ${done ? 'done' : 'cur'} ${(r.hi === myT || r.lo === myT) ? 'mine' : ''}">
        <div class="ps-name">${esc(r.name)} <span class="tiny muted">${NEED(i)}</span></div>
        <div class="small">${seriesHead(st, r)}</div>
        <div class="ps-score num">${a} - ${b}${r.adv ? ' <span class="tiny muted">(어드밴티지 포함)</span>' : ''}</div>
        ${games ? `<div class="games">${games}</div>` : ''}
        ${done ? `<div class="ps-res"><b>${esc(Sim.teamName(st, r.win))}</b> 시리즈 승리 (${Math.max(a, b)}-${Math.min(a, b)})${r.win === myT ? (i === post.rounds.length - 1 ? ' · 우승!' : ' · 다음 라운드로!') : r.lose === myT ? ' · 우리 팀의 가을은 여기까지' : ''}</div>` : ''}
        ${myTxt}
        ${!done && !ps.playing ? (r.hi === myT || r.lo === myT ? '' : `<button class="btn go block" data-act="ps-play" style="margin-top:10px">${esc(r.name)} ${ps.shown ? '나머지 ' : ''}진행 ▶</button>`) : ''}
      </div>`;
    }).join('');
    const over = ps.idx >= post.rounds.length;
    const jumpTo = psMyRound(post, myT, ps.idx);
    // 우리 팀 시리즈는 아래에 늘 보이는 두 단추로 한 경기씩: 직접 하기 · 경기 스킵 (2027-01-01 사용자 요청, 앱에서 옮김)
    const cr = post.rounds[ps.idx], gi = ps.shown || 0, cm = cr && (cr.hi === myT || cr.lo === myT) && cr.games[gi], w0 = cm ? cr.games.slice(0, gi).filter(g => g.win === myT).length + (cr.hi === myT ? cr.adv || 0 : 0) : 0, l0 = cm ? cr.games.slice(0, gi).filter(g => g.win !== myT).length + (cr.lo === myT ? cr.adv || 0 : 0) : 0;
    const mineDock = cm && !ps.playing ? `<div class="small" style="text-align:center;margin-bottom:6px"><b>${esc(cr.name)} ${gi + 1}차전</b> <span class="muted">${w0}승 ${l0}패</span></div><div class="row" style="gap:6px">${myLine && cgCanPlay() && cm.k != null ? '<button class="btn go" style="flex:1" data-act="cg-ps-play">⚾ 직접 하기</button>' : ''}<button class="btn" style="flex:1" data-act="ps-play">경기 스킵</button></div>` : '';
    const champ = over ? `<div class="panel reveal champ-banner ${post.champion === myT ? 'mine' : ''}"><div class="tiny muted">${res.year} ${esc(post.champName || '한국시리즈')} 우승</div><div class="champ-name">${esc(Sim.teamName(st, post.champion))}</div>${post.champion === myT ? '<div class="small">우리가 해냈다! 우승 반지를 낀다.</div>' : myLine && myLine.result ? `<div class="small">우리 팀: ${esc(myLine.result)}</div>` : ''}</div>` : '';
    return `
      <div class="topbar"><span class="title">${res.year} 포스트시즌</span><span class="spacer"></span>${!over && !ps.playing && jumpTo > ps.idx ? '<button class="btn small go" data-act="ps-mine">내 팀 경기로 직행</button> ' : ''}${!over && !ps.playing && jumpTo < ps.idx ? '<button class="btn small" data-act="ps-all">한 번에 진행</button>' : ''}</div>
      ${champ}
      <div class="panel">${rounds}</div>
      <div class="dock"><div class="in">${over ? '<button class="btn go block" data-act="ps-done">시즌 결산 보기</button>' : mineDock || `<button class="btn block" disabled>${ps.playing ? '경기 진행 중…' : '시리즈를 진행하세요'}</button>`}</div></div>`;
  }
  // ================================================================
  // 빌드 103 (사용자 요청): 커리어 직접 경기 — 가을야구 우리 팀 경기 · 국제대회 결승(동메달 결정전)을 인생모드처럼 공 하나씩.
  //   시즌은 이미 계산돼 있다. 직접 한 경기 결과를 정해 두고 시즌 시작 전 상태에서 다시 계산한다 (난수를 똑같이 써서 다른 경기는 그대로)
  // ================================================================
  const CME = 'CME';
  const cgCanPlay = () => !!(window.ModesUI && ModesUI.extWatch && window.Life && Life.pjExt && typeof Modes !== 'undefined');
  function cgPl(p, tag) {
    let pos = p.pos === 'CL' ? 'RP' : p.pos; if (pos === 'OF') pos = ['CF', 'RF', 'LF'][(+String(p.id).replace(/\D/g, '') || 0) % 3];
    return { id: tag + p.id, name: p.name, pos, role: p.role === 'P' ? 'P' : 'B', r: Object.assign({}, p.r), age: p.age, foreign: p.foreign };
  }
  function cgMe(st) { const me = st.me; return { id: CME, name: me.name, num: me.num, pos: me.pos === 'OF' ? 'CF' : me.pos === 'CL' ? 'RP' : me.pos, role: me.role === 'P' ? 'P' : 'B', r: Sim.effR(me), bats: me.bats, throws: me.throws, age: me.age, closer: !!me.flags.closer, pit9: me.role === 'P' ? cgPit(me) : undefined }; }
  // 팀 한쪽: 자동 라인업 + 나 (타자면 내 자리, 선발 차례면 선발, 불펜이면 불펜 앞쪽)
  function cgSide(tid, pool, meP, o) {
    const T = Modes._t, P = id => pool.find(p => p.id === id), lu = Modes.autoLineup(pool, 5);
    const order = lu.bat.map(x => ({ p: T.slotPlayer(P(x.id), x.slot), slot: x.slot }));
    if (meP && meP.role === 'B' && !order.some(x => x.p.id === CME)) {
      let j = order.findIndex(x => x.slot === meP.pos || (/F$/.test(meP.pos) && /F$/.test(x.slot) && x.slot !== 'DH')); if (j < 0) j = order.findIndex(x => x.slot === 'DH'); if (j < 0) j = 8;
      order[j] = { p: T.slotPlayer(meP, order[j].slot), slot: order[j].slot };
    }
    const sps = lu.sp.map(P).filter(Boolean), mePit = meP && meP.role === 'P';
    let sp = mePit && meP.pos === 'SP' && o.start ? meP : sps.filter(p => p.id !== CME)[(o.gi || 0) % Math.max(1, sps.filter(p => p.id !== CME).length)] || sps[0];
    const L = ids => (ids || []).map(P).filter(p => p && p !== sp && p.id !== CME);
    const pen = { CL: P(lu.CL) && P(lu.CL) !== sp && lu.CL !== CME ? P(lu.CL) : null, SU: L(lu.SU), MR: L(lu.MR), LR: L(lu.LR) };
    if (mePit && meP.pos !== 'SP') { if (meP.closer) { if (pen.CL) pen.SU.unshift(pen.CL); pen.CL = meP; } else pen.SU.unshift(meP); }
    const used = new Set(order.map(x => x.p.id));
    return { tid, order, sp: T.slotPlayer(sp, 'SP'), pen, can: () => true, bench: pool.filter(p => p.role === 'B' && !used.has(p.id) && p.id !== CME).slice(0, 5) };
  }
  // 관전 화면에 넘길 가짜 리그 (이름·색·선수 찾기만)
  function cgLg(st, sides, names, colors, my) {
    const players = {}; for (const s of sides) for (const p of [].concat(s.order.map(x => x.p), [s.sp], s.pen.CL ? [s.pen.CL] : [], s.pen.SU, s.pen.MR, s.pen.LR, s.bench)) if (p) players[p.id] = p;
    const ms = sides[my], lineup = { SU: [].concat(ms.pen.SU, ms.pen.MR, ms.pen.LR).map(p => p.id), MR: [], CL: ms.pen.CL ? ms.pen.CL.id : null };
    return { my: sides[my].tid, club: { name: names[my], color: colors[my] }, teams: sides.map((s, i) => ({ id: s.tid, name: names[i], color: colors[i] })), players, cards: {}, cur: { phase: 'x', myBox: {} }, lineup, year: st.year };
  }
  function cgLine(box) { const S0 = {}; Modes._t.addBox(S0, box); const m = S0[CME]; return { bat: m && m.b.PA ? m.b : null, pit: m && (m.p.outs || m.p.BF) ? m.p : null }; }
  function cgRun(o) {   // o: { st, sides(원정·홈), names, colors, my, title, seed, rules, done(box) }
    const sides = o.sides, g = Modes.createGame('cg-' + o.seed, o.seed, sides[0], sides[1], { mine: o.my, rules: o.rules });
    g.title = o.title; g.champ = o.champ ? Object.assign({ seed: o.st.me.avatar || 1 }, o.champ) : null; g.finish = () => { let n = 0; while (!g.v.done && n++ < 20000) g.it.next(); g.closed = true; };
    const open = () => ModesUI.extWatch({ g, lg: cgLg(o.st, sides, o.names, o.colors, o.my), ids: [CME], colors: o.colors, done: (box, tb, pk) => o.done(box, pk), quit: () => { App.view = o.back; render(); window.scrollTo(0, 0); } });
    fieldScene(fsHi(g.v, o.names, o.colors, o.st.me.avatar || 1), open);
  }
  function cgSeed(...a) { return Modes._t.hash(a.join('|')) >>> 0; }
  // 다시 계산: 시즌 시작 전 상태 → 시즌 → 이번 시즌 국가대표 소집 답을 같은 순서로
  function cgRerun() {
    const C = App.cg, st = JSON.parse(C.snap);
    st.psForce = { y: st.year, g: C.ps };
    const res = Sim.playSeason(st);
    for (const c of C.calls) {
      if (!st.pending.length || st.pending[0].id !== 'intlCall') break;
      if (C.intlF[c.tid]) st.intlForce = C.intlF[c.tid];
      const r = Sim.choose(st, c.v), e = res.intl && res.intl.find(x => x.id === c.tid); if (e) e.outcome = r && r.intl ? r.intl.result : '소집 고사';
    }
    App.st = st; App.res = res; save();
  }
  // 가을야구 우리 팀 경기 하나
  function cgPostPlay() {
    const st = App.st, ps = App.ps, post = App.res.league.post, r = post.rounds[ps.idx], gi = ps.shown || 0, gm = r && r.games[gi];
    if (!r || !gm || gm.k == null || !cgCanPlay()) return;
    const lg = st.lg, myT = st.me.team, oppT = r.hi === myT ? r.lo : r.hi, homeHi = [0, 1, 4, 6].indexOf(gi) >= 0, homeT = homeHi ? r.hi : r.lo, awayT = homeHi ? r.lo : r.hi;
    const poolOf = tid => { const t = lg.teams.find(x => x.id === tid), ids = t && t.act && t.act.length ? t.act : Object.keys(lg.p).filter(id => lg.p[id].team === tid); return ids.map(id => lg.p[id]).filter(p => p && p.r).map(p => cgPl(p, 'c')); };
    const meP = cgMe(st), side = tid => { const pool = poolOf(tid); if (tid === myT) pool.push(meP); return cgSide(tid, pool, tid === myT ? meP : null, { gi, start: gi % 4 === 0 }); };
    const sides = [side(awayT), side(homeT)], my = homeT === myT ? 1 : 0, k = gm.k;
    cgRun({ st, sides, my, names: [Sim.teamName(st, awayT), Sim.teamName(st, homeT)], colors: [TEAMCOLOR(awayT) || '#3d4a5c', TEAMCOLOR(homeT) || '#3d4a5c'], title: `${r.name} ${gi + 1}차전`, champ: ps.idx === post.rounds.length - 1 && (r.hi === myT ? r.adv || 0 : 0) + r.games.slice(0, gi).filter(x => x.win === myT).length === r.need - 1 ? { t: `${post.champName || '한국시리즈'} 우승!`, s: `${st.year} ${Sim.teamName(st, myT)}`, medal: 0 } : null, seed: cgSeed(st.seed, st.year, 'ps', k), rules: { maxInn: 30 }, back: 'post',
      done: (box, pk) => {
        if (box.win != null) { const L = cgLine(box), w = box.win, wi = sides[0].tid === w ? 0 : 1; App.cg.ps[k] = { w, runs: [box.sc[wi], box.sc[1 - wi]], ln: L }; cgRerun(); }
        const r2 = App.res.league.post.rounds[ps.idx];
        { const p2 = App.res.league.post; if (pk && box.win === myT && p2.champion === myT && ps.idx === p2.rounds.length - 1 && r2 && gi === r2.games.length - 1) awardNow('ppChamp', st.me.name, 300); }   // 우승이 정해진 경기
        ps.shown = gi + 1; ps.playing = false;
        if (!r2 || ps.shown >= r2.games.length) { ps.idx++; ps.shown = 0; }
        App.view = 'post'; render(); psSee();
      } });
  }
  // 국제대회 결승·동메달 결정전
  const CG_FIN = ['결승', '동메달 결정전'];
  function cgIntlPlay() {
    const st = App.st, R0 = App.intlRes, n = App.intlShown, gm = R0 && R0.games[n], call = App.cg && App.cg.calls.find(c => c.tid === R0.id);
    if (!gm || !call || !cgCanPlay()) return;
    const kbo = st.home && st.lg && Sim.cfgOf(st.lg).id !== 'KBO' ? st.home : st.lg, all = Object.values(kbo.p).filter(p => p && p.r && !p.foreign);
    const top = (role, n0) => all.filter(p => (p.role === 'P') === (role === 'P')).sort((a, b) => Sim.ovrAt(b.r, b.pos) - Sim.ovrAt(a.r, a.pos)).slice(0, n0);
    const kor = top('B', 13).concat(top('P', 13)).map(p => cgPl(p, 'k')), meP = cgMe(st); kor.push(meP);
    const pw = (Sim.intlOpp && Sim.intlOpp[gm.opp]) || 0.5, f = 1 + (0.5 - pw) * 0.35, RR = Modes._t.makeRng(cgSeed(st.seed, R0.id, 'opp')), D = GAME_DATA, pick = a => a[Math.floor(RR() * a.length)];
    const nm = () => /일본/.test(gm.opp) ? `${pick(D.jpSurnames)} ${pick(D.jpGiven)}` : /미국|캐나다|호주|네덜란드|이스라엘|체코/.test(gm.opp) ? `${pick(D.usFirst)} ${pick(D.foreign)}` : pick(D.foreign);
    const opp = top('B', 13).concat(top('P', 13)).map(p => { const q = cgPl(p, 'o'); q.name = nm(); for (const k in q.r) q.r[k] = Math.min(99, q.r[k] * f); return q; });
    const sp = st.me.pos === 'SP' && (n === 1 || gm.stage !== '조별리그' && n % 2 === 0);
    const sides = [cgSide('KOR', kor, meP, { start: sp, gi: n }), cgSide('NATO', opp, null, { gi: n })];
    cgRun({ st, sides, my: 0, names: ['대한민국', gm.opp], colors: ['#1d4ed8', '#b91c1c'], title: `${R0.name} ${gm.stage} · vs ${gm.opp}`, champ: gm.stage === '동메달 결정전' ? { t: '동메달!', s: `${R0.year} ${R0.name}`, medal: 3, kor: 1 } : gm.stage === '결승' ? { t: /아시안|올림픽/.test(R0.name) ? '금메달!' : '우승!', s: `${R0.year} ${R0.name}`, medal: /아시안|올림픽/.test(R0.name) ? 1 : 0, kor: 1 } : null, seed: cgSeed(st.seed, R0.id, gm.stage), rules: { tb: 10, maxInn: 30 }, back: 'intl',
      done: (box, pk) => {
        App.intlAsk = null;
        if (box.win != null) {
          if (pk && gm.stage === '결승' && box.win === 'KOR') awardNow('ppChamp', st.me.name, 300);
          const L = cgLine(box), C = App.cg, F = C.intlF[R0.id] || (C.intlF[R0.id] = { id: R0.id, g: {} });
          F.g[gm.stage] = { win: box.win === 'KOR', score: [box.sc[0], box.sc[1]], bat: L.bat, pit: L.pit };
          const s2 = JSON.parse(C.snapI[R0.id]); s2.intlForce = F; const r = Sim.choose(s2, call.v); App.st = s2;
          if (r && r.intl) { App.intlRes = r.intl; const e = App.res && App.res.intl && App.res.intl.find(x => x.id === R0.id); if (e) e.outcome = r.intl.result; }
          save();
        }
        App.view = 'intl'; App.intlInn = 9; render(); window.scrollTo(0, 0); intlNext(600);
      } });
  }
  // 지금 시리즈가 보이게 내린다 (끝났으면 우승 칸이 있는 맨 위)
  function psSee() { const c = document.querySelector('.ps-round.cur'), k = document.querySelector('.dock'); if (!c) { window.scrollTo(0, 0); return; } const r = c.getBoundingClientRect(), b = k ? k.getBoundingClientRect().top : innerHeight; window.scrollTo(0, Math.max(0, Math.min(r.top - 10, r.bottom + 14 - b) + window.scrollY)); }
  function psPlay() {
    const ps = App.ps, r = App.res.league.post.rounds[ps.idx];
    if (!r || ps.playing) return; const my = App.st.me.team, one = r.hi === my || r.lo === my;   // 우리 팀 시리즈는 한 경기씩만 넘긴다
    ps.playing = true; ps.shown = ps.shown || 0; render();
    const step = () => {
      if (App.view !== 'post') return;
      ps.shown++;
      if (one && ps.shown < r.games.length) { ps.playing = false; render(); psSee(); return; }
      if (ps.shown >= r.games.length) { ps.shown = r.games.length; render(); setTimeout(() => { ps.playing = false; ps.idx++; ps.shown = 0; render(); psSee(); }, 700); return; }
      render(); setTimeout(step, 650);
    };
    setTimeout(step, 450);
  }

  // ================================================================
  // 14차: 국제대회 결과 (경기별로 하나씩 공개)
  // ================================================================
  // 24차: 경기마다 1~9회 이닝별 점수(화면용). 최종 스코어를 이닝에 고정된 난수로 나눈다
  function inningSplit(total, seed) {
    let s = (seed * 2654435761) >>> 0; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    const a = Array(9).fill(0);
    for (let i = 0; i < total; i++) { const k = Math.min(8, Math.floor(rnd() * 9)); a[k]++; }
    return a;
  }
  function liveGame(r, idx, inn) {
    const g = r.games[idx];
    const kor = inningSplit(g.score[0], r.year * 31 + idx * 7 + 1), opp = inningSplit(g.score[1], r.year * 31 + idx * 7 + 2);
    const cell = (arr, i) => i < inn ? arr[i] : '';
    const sum = arr => arr.slice(0, inn).reduce((x, y) => x + y, 0);
    return `<div class="live-game"><div class="live-head"><b>${esc(g.stage)}</b> · vs ${esc(g.opp)} <span class="live-dot" style="animation-delay:-${Date.now() % 1000}ms">●</span> <span class="tiny">${inn}회 진행 중</span></div>
      <table class="linescore"><tr><th></th>${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<th class="${i === inn ? 'cur' : ''}">${i}</th>`).join('')}<th>R</th></tr>
      <tr><td>대한민국</td>${kor.map((v, i) => `<td class="${i === inn - 1 ? 'cur' : ''}">${cell(kor, i)}</td>`).join('')}<td><b>${sum(kor)}</b></td></tr>
      <tr><td>${esc(g.opp)}</td>${opp.map((v, i) => `<td class="${i === inn - 1 ? 'cur' : ''}">${cell(opp, i)}</td>`).join('')}<td><b>${sum(opp)}</b></td></tr></table></div>`;
  }
  function viewIntl() {
    const r = App.intlRes, n = App.intlShown, all = n >= r.games.length, me = App.st.me, nk = `${r.year}${r.id}${n}`, fresh = App.intlNew !== nk; App.intlNew = nk;   // 회마다 다시 그려도 앞 경기 결과의 등장 효과는 한 번만 (깜빡임 방지)
    const ask = App.intlAsk === n && !all ? r.games[n] : null;
    const live = ask ? `<div class="cg-ask"><div class="tiny muted">${esc(r.name)}</div><b class="cg-ask-t">🏆 ${esc(ask.stage)} · 대한민국 vs ${esc(ask.opp)}</b><div class="small" style="margin:6px 0 10px">이 경기를 직접 할까? 내 타석·내 투구를 인생모드처럼 공 하나씩 고른다. 결과가 그대로 대회 결과가 된다.</div><div class="row" style="gap:6px"><button class="btn go" style="flex:1" data-act="cg-intl-play">⚾ 직접 한다</button><button class="btn" style="flex:1" data-act="cg-intl-no">결과만 보기</button></div></div>` : !all ? liveGame(r, n, App.intlInn || 0) : '';
    const games = r.games.slice(0, n).map((g, i) => `<div class="game ${i === n - 1 && !all && fresh ? 'new' : ''}"><span class="tiny muted">${esc(g.stage)}</span><span class="${g.win ? 'w' : ''}">대한민국 ${g.score[0]}</span><span class="muted">:</span><span class="${g.win ? '' : 'w'}">${g.score[1]} ${esc(g.opp)}</span></div><div class="tiny muted intl-me">${esc(me.name)}: ${esc(g.me)}${g.hl ? ` <b class="intl-hl ${/난타|침묵/.test(g.hl) ? 'bad' : ''}">${esc(g.hl)}</b>` : ''}</div>`).join('');
    const tot = [r.bat ? Sim.fmtBatShort(r.bat).replace(/ OPS.*/, '') + ` (${r.bat.PA}타석)` : '', r.pit ? `${ip(r.pit)}이닝 평균자책점 ${f2(Sim.ERA(r.pit))} ${r.pit.K}K` : ''].filter(Boolean).join(' / ');
    return `
      <div class="topbar"><span class="title">${r.year} ${esc(r.name)}</span><span class="spacer"></span>${all || ask ? '' : '<button class="btn small" data-act="intl-skip">이 경기 스킵 ⏭</button>'}</div>
      ${all ? `<div class="panel reveal champ-banner ${r.medal ? 'mine' : ''}"><div class="tiny muted">대한민국 국가대표</div><div class="champ-name">${esc(r.result)}</div>${r.closing ? `<div class="small" style="margin:2px 0 4px">${esc(r.closing)}</div>` : ''}${r.rank ? `<div class="small muted">최종 ${r.rank}위 · 참가 ${r.field}개국</div>` : ''}${r.awards && r.awards.length ? `<div class="stamps" style="justify-content:center">${r.awards.map(a => `<span class="stamp gold">${esc(a)}</span>`).join('')}</div>` : ''}${r.milGranted ? '<div class="small" style="color:var(--gold);font-weight:800">병역 혜택을 받았다!</div>' : r.exempt === false && /메달/.test(r.result) && me.milDone ? '' : ''}${tot ? `<div class="small muted" style="margin-top:6px">내 대회 성적: ${esc(tot)}</div>` : ''}</div>` : ''}
      ${live ? `<div class="panel">${live}</div>` : ''}<div class="panel"><h3>경기 결과</h3><div class="games">${games || '<div class="muted small">첫 경기가 진행 중이다…</div>'}</div></div>
      <div class="dock"><div class="in">${all ? '<button class="btn go block" data-act="intl-done">계속</button>' : '<button class="btn block" disabled>경기 진행 중…</button>'}</div></div>`;
  }
  function intlReveal() {
    if (App.view !== 'intl' || !App.intlRes) return;
    if (App.intlShown >= App.intlRes.games.length) { render(); return; }
    { const n = App.intlShown, gm = App.intlRes.games[n], C = App.cg; if (!App.intlInn && gm && CG_FIN.indexOf(gm.stage) >= 0 && C && C.calls.some(c => c.tid === App.intlRes.id) && !(C.asked[App.intlRes.id + n]) && cgCanPlay()) { C.asked[App.intlRes.id + n] = 1; App.intlAsk = n; render(); return; } }   // 결승: 직접 할지 먼저 묻는다
    // 이닝을 하나씩 진행하고, 9회가 끝나야 그 경기 결과를 확정한다
    App.intlInn = (App.intlInn || 0) + 1;
    if (App.intlInn > 9) { App.intlInn = 0; App.intlShown++; render(); if (App.intlShown < App.intlRes.games.length) intlNext(800); return; }
    render(); intlNext(App.intlInn === 9 ? 700 : 280);
  }
  // 빌드 104 (사용자 요청): 타이머는 하나만 — 한 경기 스킵이 진행 중인 타이머와 겹치지 않게
  function intlNext(ms) { clearTimeout(App.intlT); App.intlT = setTimeout(intlReveal, ms); }

  // ================================================================
  // 전환점 모달
  // ================================================================
  // ================================================================
  // 빌드 103 (사용자 요청): 커리어 신인 드래프트도 인생모드처럼 지명식장에서 — 한 명씩 이름이 불리고, 내 이름이 불리면 무대로
  //   지명 결과(몇 순위·어느 구단)는 원래 계산 그대로. 다른 지명 선수 이름·학교는 화면용으로 만든다
  // ================================================================
  function cdMake(st, c) {
    const lg = st.lg, order = (lg.lastStand || GAME_DATA.teams.map(t => t.id)).slice().reverse(), D = GAME_DATA, y = st.year;
    let s = ((st.seed * 2654435761) ^ (y * 40503)) >>> 0; const R = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296, pk = a => a[Math.floor(R() * a.length)];
    const sch = D.eliteSchools.map(x => x.name).concat(['광주일고', '진흥고', '마산고', '용마고', '세광고', '청주고', '강릉고', '원주고', '제주고', '군산상고', '전주고', '포철고']), uni = ['연세대', '고려대', '성균관대', '한양대', '동국대', '경희대', '단국대', '인하대', '홍익대', '건국대'];
    const POS = ['SP', 'SP', 'RP', 'RP', 'SP', 'C', 'SS', '2B', '3B', '1B', 'OF', 'OF'], picks = [], mine = c && c.pick ? c.pick : -1, myS = st.me.hsName || '';
    for (let i = 1; i <= 110; i++) {
      const rd = Math.ceil(i / 10), team = i === mine ? c.team : order[(i - 1) % 10];
      picks.push(i === mine ? [rd, i, team, 1, st.me.name, st.me.stage === 'univ' ? '대학' : (myS || '고교'), st.me.pos] : [rd, i, team, 0, pk(D.surnames) + pk(D.given1) + pk(D.given2), R() < 0.22 ? pk(uni) : pk(sch), pk(POS)]);
    }
    return { y, picks, n: 0, big: false, T: null, mine };
  }
  const cdJo = (w, a, b) => { const c = String(w).charCodeAt(String(w).length - 1); return w + (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? a : b); };
  function cdStop() { const C = App.cd; if (C && C.T) { clearTimeout(C.T); C.T = null; } }
  function cdAuto() {
    const C = App.cd; cdStop(); if (!C) return;
    const step = () => {
      C.T = null; if (App.view !== 'cdraft' || !App.cd) return;
      C.n = Math.min(C.picks.length, C.n + 1); const p = C.picks[C.n - 1];
      if (p && p[3]) { C.big = true; render(); return; }   // 내 이름: 축하 화면을 띄우고 기다린다
      if (C.n >= C.picks.length) { render(); return; }
      render(); const b = document.getElementById('cd-list'); if (b) b.scrollTop = b.scrollHeight; C.T = setTimeout(step, p[2] === App.st.me.hometown ? 750 : 260);
    };
    C.T = setTimeout(step, 400);
  }
  function viewCDraft() {
    const st = App.st, C = App.cd, all = C.picks, n = C.n, p = all[n - 1], nx = all[n], tc = t => TEAMCOLOR(t) || '#3d4a5c', done = n >= all.length && !C.big;
    const nth = q => (q[1] - 1) % 10 + 1, pos = q => Sim.POSNAME[q[6]] || q[6], got = C.mine > 0 && n >= C.mine ? all[C.mine - 1] : null;
    const row = q => `<div class="l-draft-row${q[3] ? ' me' : ''}"><span class="pk">${q[0]}R ${q[1]}</span><span class="tm">${esc(Sim.teamName(st, q[2]))}</span><span>${esc(q[4])}${q[3] ? ' (나)' : ''} <span class="tiny muted">${esc(q[5])} · ${esc(pos(q))}</span></span></div>`;
    const card = p ? `<div class="l-drcard l-whoosh" style="--tc:${tc(p[2])}"><div class="no">${p[0]}라운드 ${nth(p)}번 <span>전체 ${p[1]}순위</span></div><div class="tm">${esc(Sim.teamName(st, p[2]))}</div><div class="nm">${esc(p[4])}</div><div class="sc">${esc(p[5])} · ${esc(pos(p))}</div></div>` : `<div class="l-drcard" style="--tc:#1f3a68"><div class="nm">잠시 뒤 시작합니다</div><div class="sc">10개 구단 · 11라운드</div></div>`;
    const big = C.big && got ? `<div class="l-mypick" style="--tc:${tc(got[2])}"><div class="hof-confetti">${Array.from({ length: 36 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-duration:${2.2 + (i % 5) * 0.4}s;animation-delay:${((i % 12) * 0.13).toFixed(2)}s;background:${['#facc15', '#ef4444', '#3b82f6', '#22c55e', '#ffffff'][i % 5]}"></i>`).join('')}</div><div class="l-mp-in"><div class="t1">${esc(Sim.teamName(st, got[2]))}</div><div class="t2">${got[0]}라운드 ${nth(got)}번 · 전체 ${got[1]}순위</div><div class="t3">${esc(st.me.name)}</div><div class="t4">${esc(cdJo(Sim.teamName(st, got[2]), '이', '가'))} ${esc(cdJo(st.me.name, '을', '를'))} 지명했다!</div><div class="t5">${esc(got[5])} · ${esc(Sim.POSNAME[st.me.pos] || st.me.pos)}</div><button class="btn go" data-act="cd-go">무대로 나간다 ›</button></div></div>` : '';
    const px = (k, cls, col) => window.Life && Life.px ? Life.px(k, cls, col) : '';
    return `<div class="topbar"><span class="title">${C.y} KBO 신인 드래프트</span><span class="spacer"></span>${done ? '' : '<button class="btn small" data-act="cd-all">결과만 보기</button>'}</div>
      <div class="panel">${done ? '' : `<div class="l-drhall">${px('draft', 'l-drbg')}<div class="l-drscr"><div class="hd">${p ? p[0] : 1}라운드 · ${n}/${all.length}명</div>${card}</div></div>
        <div class="l-drseat">${px('drtable', 'l-drbg', '#1f3a68')}<div class="cap">${got ? `✅ ${esc(Sim.teamName(st, got[2]))} 지명! (${got[0]}라운드 ${nth(got)}번)` : `내 자리 · ${esc(st.me.name)} — ${n ? '이름이 불리기를 기다리고 있다' : '지명식이 곧 시작된다'}`}</div></div>
        <div class="l-drnext small">${nx ? `다음 순서: <b>${esc(Sim.teamName(st, nx[2]))}</b> (${nx[0]}라운드 ${nth(nx)}번)` : ''}</div>`}
        ${done ? `<div class="panel reveal champ-banner ${got ? 'mine' : ''}" style="margin:0 0 10px"><div class="tiny muted">${C.y} 신인 드래프트</div><div class="champ-name">${got ? `${esc(Sim.teamName(st, got[2]))} ${got[0]}라운드` : '미지명'}</div><div class="small">${got ? `전체 ${got[1]}순위로 프로에 간다` : '110명의 이름이 불렸지만, 내 이름은 없었다'}</div></div>` : ''}
        <div class="row small" style="margin-top:6px"><b>지금까지 지명 ${n}명</b></div>
        <div class="l-drlist" id="cd-list">${all.slice(0, n).map(row).join('')}</div>
        <div class="row" style="gap:6px;margin-top:10px;flex-wrap:wrap">${done ? '<button class="btn go block" data-act="cd-done">계속</button>' : `${C.T ? '' : '<button class="btn small go" data-act="cd-go">▶ 이어 보기</button>'}<button class="btn small" data-act="cd-next">다음 라운드까지</button>${C.mine > n ? '<button class="btn small" data-act="cd-mine">내 차례까지</button>' : ''}`}</div></div>${big}`;
  }
  function cdClick(act) {
    const C = App.cd; if (!C) return; cdStop();
    if (act === 'cd-go') { C.big = false; if (C.n < C.picks.length) cdAuto(); }
    else if (act === 'cd-next') { const r = C.picks[C.n] ? C.picks[C.n][0] : 99; let k = C.n; while (k < C.picks.length && C.picks[k][0] === r) k++; if (C.mine > C.n && C.mine <= k) { k = C.mine; C.big = true; } C.n = k; }
    else if (act === 'cd-mine') { C.n = C.mine; C.big = true; }
    else if (act === 'cd-all') { if (C.mine > C.n) { C.n = C.mine; C.big = true; } else { C.n = C.picks.length; C.big = false; } }
    else if (act === 'cd-done') { App.cdSeen = C.key; App.cd = null; App.view = C.back || 'main'; render(); window.scrollTo(0, 0); showEvent(); return; }
    render(); const box = document.getElementById('cd-list'); if (box) box.scrollTop = box.scrollHeight;
  }
  // ---------- 빌드 135 (사용자 요청): 계약 제안 — 요약 목록 → 상세 계약서(조건 고르기) → 사인 ----------
  function offerCard(o) {
    return `<button class="btn block of-card" data-act="of-open" data-v="${o.i}" style="--tc:${TEAMCOLOR(o.team)}"><span class="of-top"><b>${esc((o.lg ? o.lg + ' ' : '') + o.name)}</b>${o.rank ? `<small>${esc(o.rank)}</small>` : ''}${o.tag ? `<i>${esc(o.tag)}</i>` : ''}</span>
      <span class="of-main">${o.yrs}년 총액 ${Sim.man(o.total)}</span><span class="of-sub">${o.bon ? `계약금 ${Sim.man(o.bon)} · ` : ''}연 ${Sim.man(o.sal)}${o.seat ? ` · ${esc(o.seat)}` : ''}${o.fee ? `<br>구단이 받는 이적료 ${Sim.man(o.fee)}` : ''}</span></button>`;
  }
  function eventChoices(st, it) {
    const L = Sim.offerList(st), btn = (c, i) => `<button class="btn block" data-act="choose" data-v="${i}">${esc(c)}</button>`;
    if (!L) return it.ch.map(btn).join('');
    const by = {}; L.forEach(o => { by[o.i] = o; });
    const cards = it.ch.map((c, i) => by[i] ? offerCard(by[i]) : null), rest = it.ch.map((c, i) => by[i] ? null : btn(c, i));
    return `<div class="tiny muted">제안을 누르면 자세한 계약 내용을 볼 수 있다.</div>` + (it.id === 'fa' ? cards.concat(rest) : cards.map((x, i) => x || rest[i])).filter(Boolean).join('');
  }
  function offerBody() {
    const F = App.of, D = F.D, st = App.st, me = st.me, s = F.sel, k = Sim.offerCalc(D, s), o = F.o || {}, man = Sim.man, opt = (k.opts || []).reduce((a, x) => a + x.amt, 0);
    const seg = (key, t, names, tip) => `<div class="of-pick"><b>${t}</b><div class="seg">${names.map((n, i) => `<button class="${(s[key] || 0) === i ? 'on' : ''}" data-act="of-set" data-k="${key}" data-v="${i}">${n}</button>`).join('')}</div><div class="tiny muted">${tip}</div></div>`;
    const seat = D.seat;
    const rows = [['기간', `${k.yrs}년 (${k.yrs > 1 ? `${k.y0}~${k.until}` : k.until}년)`], ['보장 총액', man(k.total)], ['계약금', k.bon ? man(k.bon) : '없음'], ['연봉', `${man(k.salary)}${F.i != null && me.salary ? ` (지금 ${man(me.salary)})` : ''}`],
      ['옵션', opt ? k.opts.map(x => esc(Sim.optTxt(x))).join('<br>') + '<br><small>해마다 따로 본다</small>' : '없음'], opt ? ['최대 총액', `${man(k.total + opt * k.yrs)} (옵션을 모두 채우면)`] : null,
      seat ? ['맡을 자리', esc(seat)] : null, ['주전', k.role ? '보장 (계약이 끝날 때까지)' : '보장 없음'], k.post ? ['해외 협조', '구단이 포스팅을 돕는다'] : null, o.fee ? ['이적료', `${man(o.fee)} (원래 구단이 받는다)`] : null, o.comp ? ['FA 보상', `${esc(o.comp)} (새 구단이 내준다)`] : null].filter(Boolean);
    return `<div class="of-head" style="--tc:${TEAMCOLOR(D.team)}"><b>${esc(D.name)}</b><small>${esc([D.rank, o.tag].filter(Boolean).join(' · '))}</small>${F.i != null ? '<span class="spacer"></span><button class="btn small" data-act="of-back">‹ 뒤로</button>' : ''}</div>
      <div class="kv-list of-kv">${rows.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>
      ${D.adj ? seg('cash', '돈 받는 방법', ['구단안', '계약금 많이', '연봉 많이'], '계약금을 늘리면 총액이 조금 줄고, 연봉을 늘리면 조금 는다.')
        + seg('opt', '성적 옵션', ['없음', '조금', '크게'], '보장액을 줄이는 대신 성적을 내면 더 받는다.')
        + (D.role ? seg('role', '주전 보장', ['넣지 않는다', '넣는다'], '연봉이 조금 줄지만 부진해도 계속 기회를 받는다.') : '')
        + (D.post ? seg('post', '해외 진출 협조', ['넣지 않는다', '넣는다'], '연봉이 조금 줄지만 해외에서 관심을 보이면 구단이 포스팅을 돕는다.') : '')
        : '<div class="tiny muted" style="margin-top:10px">짧거나 작은 계약이라 세부 조건은 구단이 정한 대로 간다.</div>'}`;
  }
  function showOffer() {
    const F = App.of, sh = $modal.querySelector('.sheet'); if (!F || !sh) return;
    [...sh.querySelectorAll('.bubble, .choices')].forEach(e => e.remove());
    sh.insertAdjacentHTML('beforeend', `<div class="choices of-wrap"><div class="of-body">${offerBody()}</div><button class="btn primary block" data-act="of-sign">이 조건으로 사인한다</button>${F.i != null ? '<button class="btn block" data-act="of-back">‹ 뒤로 (제안 다시 보기)</button>' : ''}</div>`);
    sh.scrollTop = 0;
  }
  function showEvent() {
    const st = App.st; App.of = null;
    const it = Sim.pendingItem(st);
    if (!it) { $modal.innerHTML = ''; return; }
    { const key = st.seed + '|' + st.year + '|' + st.me.stage; if (it.id === 'draft' && App.cdSeen !== key && window.Life && Life.px) { $modal.innerHTML = ''; App.cd = Object.assign(cdMake(st, it.ctx), { key, back: App.view === 'cdraft' ? 'main' : App.view }); App.view = 'cdraft'; render(); window.scrollTo(0, 0); cdAuto(); return; } }   // 지명식 먼저
    const who = it.who || '';
    $modal.innerHTML = `<div class="overlay"><div class="sheet">
      <div class="speaker"><div class="avatar-sq">${esc(who.slice(0, 1))}</div><div><b>${esc(who)}</b><span class="chip">${esc(it.cat || '')}</span></div><span class="spacer"></span><span class="tiny muted">${it.id === 'intlCall' ? `${st.year - 1}년 시즌 중 · ${st.me.age - 1}세` : it.id === 'draft' || it.id === 'usDirect' ? `${st.year - 1}년 ${it.id === 'draft' ? '9월' : '여름'} · ${st.me.age - 1}세` : `${st.year - 1}년 겨울 · ${st.me.age}세`}</span></div>
      <div class="bubble">${esc(it.text)}</div>
      ${App.reaction == null ? `<div class="choices">${eventChoices(st, it)}</div>` : ''}
    </div></div>`;
    if (it.id === 'terms' && it.ctx.step === 0 && st.me.contract) { App.of = { i: null, sel: {}, D: Sim.offerOpen(st, null) }; showOffer(); }   // 협상으로 합의한 계약: 세부 조건만 고른다
  }
  function showReaction(text, after, r) {
    const sheet = $modal.querySelector('.sheet');
    if (!sheet) { after(); return; }
    const ch = sheet.querySelector('.choices'); if (ch) ch.remove();
    const hints = r && !r.intl && r.hints && r.hints.length ? `<div class="hints">${r.hints.map(h => `<div class="hint ${h.s > 0 ? 'up' : h.s < 0 ? 'down' : 'mid'}"><i>${h.s > 0 ? '▲' : h.s < 0 ? '▼' : '●'}</i>${esc(h.t)}</div>`).join('')}${r.verdict ? `<div class="verdict">${esc(r.verdict)}</div>` : ''}</div>` : '';
    sheet.insertAdjacentHTML('beforeend', `<div class="reaction">${esc(text)}</div>${hints}<div class="choices"><button class="btn primary block" data-act="react-ok">계속</button></div>`);
    App._after = after;
  }

  // ================================================================
  // 은퇴
  // ================================================================
  function benchPercentile(score) {
    const b = store.get(KEY_BENCH, null);
    if (!b || !b.length) return null;
    let lo = 0; while (lo < b.length && b[lo] <= score) lo++;
    return Math.max(0.1, 100 * (1 - lo / b.length));
  }
  function viewRetire() {
    const st = App.st, f = st.final, me = st.me;
    const pct = benchPercentile(f.score);
    const bat = f.bat, pit = f.pit;
    const lines = [];
    if (bat.PA) lines.push(`타격 ${bat.G}경기 ${r3(Sim.AVG(bat))} ${bat.H}안타 ${bat.HR}홈런 ${bat.RBI}타점 ${bat.SB}도루 · OPS ${r3(Sim.OPS(bat))}`);
    if (pit.outs) lines.push(`투구 ${pit.G}경기 ${pit.W}승 ${pit.L}패 ${pit.SV}세이브 ${pit.HLD}홀드 · ${ip(pit)}이닝 평균자책점 ${f2(Sim.ERA(pit))} ${pit.K}탈삼진`);
    const tierTxt = { '역대급': '역대급', '특급': '특급', '유망': '유망', '평범': '평범' }[f.tier];
    const grow = { early: '조숙형', std: '표준형', late: '만개형' }[f.growth];
    const aging = { iron: '철인형', long: '장수형', std: '표준형', early: '조기 쇠퇴형', meteor: '혜성형', flash: '반짝 각성형' }[f.aging];
    return `
      <div class="topbar"><button class="btn small" data-act="home">홈</button><span class="title">은퇴 결산</span><span class="spacer"></span>${devToggle()}</div>
      ${cardHTML(st)}
      ${f.oneLine ? `<div class="panel reveal one-line"><span class="tiny muted">커리어 한줄평</span><b>“${esc(f.oneLine)}”</b></div>` : ''}
      ${f.hof && f.hof.in ? `<div class="panel reveal hof-panel"><div class="hof-title">명예의 전당 헌액</div><div class="small">${esc(f.name)}의 이름이 명예의 전당에 새겨졌다.</div><div class="stamps" style="justify-content:center">${f.hof.why.map(w => `<span class="stamp gold">${esc(w)}</span>`).join('')}</div><button class="btn small" data-act="hof-replay" style="margin-top:10px">헌액식 다시 보기</button></div>`
        : `<div class="panel reveal small muted" style="text-align:center">명예의 전당 헌액 기준에는 닿지 못했다.${f.hof && f.hof.why && f.hof.why.length ? `<div style="margin-top:6px">달성한 기준 ${f.hof.why.length}개 · 헌액에는 ${f.hof.need || 2}개 이상 필요</div><div class="stamps" style="justify-content:center">${f.hof.why.map(w => `<span class="stamp">${esc(w)}</span>`).join('')}</div>` : ''}</div>`}
      ${retNumPanel(st)}
      ${(st.hist || []).some(h => h.lvl === '1군' || h.lvl === '2군') ? `<div style="text-align:center;margin:0 0 12px"><button class="btn small" data-act="bye-replay">${ensureRetNum(st) ? '은퇴식 · 영구결번식' : '은퇴식'} 다시 보기</button></div>` : ''}
      ${recLine(st)}
      ${window.ModesUI ? ModesUI.retirePanel(st) : ''}
      <div class="panel reveal" id="share-src">
        <div class="big-score"><span>CAREER SCORE</span><b class="num">${f.score}</b>
          ${pct != null ? `<span class="pct-badge">전체 커리어 대비 상위 ${pct < 1 ? pct.toFixed(1) : Math.round(pct)}%</span>` : `<span class="tiny muted" id="pct-wait">비교 데이터 만드는 중…</span>`}
          ${rankLine(st)}
        </div>
        <div class="small" style="margin-top:12px;text-align:center">${f.retireAge}세 은퇴 · ${f.seasons}시즌 · 통산 WAR <b>${f1(f.war)}</b>${f.twoWay ? ` (타 ${f1(f.warB)} / 투 ${f1(f.warP)})` : ''}<br>${esc(f.teams.join(' → ') || '프로 무대를 밟지 못했다')}</div>
        ${f.money && f.money.earned ? `<div class="tiny money-line">💰 통산 수령 ${Sim.man(f.money.earned)} · 사용 ${Sim.man(f.money.spent)} · 투자 손익 ${f.money.invPL >= 0 ? '+' : '−'}${Sim.man(Math.abs(f.money.invPL))} · 남은 자산 <b>${Sim.man(f.money.cash)}</b></div>` : ''}
        ${lines.length ? `<div class="small" style="margin-top:10px;display:grid;gap:4px">${lines.map(l => `<div>${esc(l)}</div>`).join('')}</div>` : ''}
        ${f.awList.length || f.ms.length ? `<div class="stamps">${f.awList.filter(awKeep).slice(0, 14).map(a => `<span class="stamp ${/MVP|우승|골든/.test(a) ? 'gold' : ''}">${esc(a)}</span>`).join('')}${f.ms.map(m => `<span class="ribbon">${esc(m)}</span>`).join('')}</div>` : ''}
        <div class="small muted" style="margin-top:10px">통산 수입 ${Sim.man(Math.max(0, f.earnings))}${f.draft ? ` · ${f.draft.year} 드래프트 ${f.draft.round}${typeof f.draft.round === 'number' ? '라운드' : ''}` : ' · 드래프트 미지명'}</div>
      </div>
      <div class="panel reveal"><h3>이제야 밝혀지는 비밀</h3>
        <div class="hidden-reveal">
          <div><div class="k">잠재력 등급</div><div class="v">${tierTxt}</div></div>
          <div><div class="k">잠재력 달성률</div><div class="v">${f.paRate}%</div></div>
          <div><div class="k">성장 유형</div><div class="v">${grow}</div></div>
          <div><div class="k">에이징 유형</div><div class="v">${aging}</div></div>
          <div style="grid-column:1/-1"><div class="k">전성기</div><div class="v">${f.peakInfo.none ? '타고난 전성기는 없었다' : f.peakInfo.missed ? `${f.peakInfo.from}세에 찾아올 예정이었다 — 끝내 오지 않았다` : `${f.peakInfo.from === f.peakInfo.to ? f.peakInfo.from + '세' : f.peakInfo.from + '~' + f.peakInfo.to + '세'} · WAR 합계 ${f1(f.peakInfo.war)}`}</div></div>
        </div></div>
      <div class="panel reveal"><h3>인생 이야기</h3>${f.story.map(s => `<div class="story-item"><span class="y">${s.year}<br>${s.age}세</span><span>${esc(s.text)}</span></div>`).join('')}</div>
      <div class="dock"><div class="in row"><button class="btn block" data-act="cardimg" style="flex:1.2">야구카드 저장 (앞·뒤)</button><button class="btn block" data-act="share" style="flex:1">요약 이미지</button><button class="btn go" data-act="new" style="flex:1">한 판 더</button></div></div>`;
  }
  // 33차: 우승컵 드는 애니메이션 — 고교 전국대회·대학리그·프로 포스트시즌·국가대표 우승 때 한 번씩
  function trophyTitles() {
    const st = App.st, res = App.res;
    if (App.view === 'intl' && App.intlRes && App.intlShown >= App.intlRes.games.length && /[금은동]메달|^우승/.test(App.intlRes.result) && !App.intlRes._tro) {
      App.intlRes._tro = true; return { list: [`${App.intlRes.year} ${App.intlRes.name} ${App.intlRes.result}`], who: '대한민국 국가대표', medal: { '금메달': 1, '은메달': 2, '동메달': 3 }[App.intlRes.result] || 0 };   // 은·동메달도 (사용자 요청)
    }
    if (!res || res._tro || !st) return null;
    const post = res.league && res.league.post;
    if (App.view === 'post' && post && App.ps && App.ps.idx >= post.rounds.length && post.champion === st.me.team) {
      res._tro = true; return { list: [`${res.year} ${post.champName || '한국시리즈'} 우승`], who: Sim.teamName(st, post.champion) };
    }
    if (App.view !== 'result') return null;
    res._tro = true;
    const list = [];
    if (post && post.champion === st.me.team) list.push(`${res.year} ${post.champName || '한국시리즈'} 우승`);   // 포스트시즌을 건너뛴 경우
    ((res.team && res.team.tourn) || []).filter(x => / 우승$/.test(x)).forEach(x => list.push(`${res.year} ${x}`));
    if (res.team && /\(우승\)/.test(res.team.record || '')) list.push(`${res.year} 대학리그 우승`);
    return list.length ? { list, who: res.team ? res.team.name : '' } : null;
  }
  // 2026-12-15: 개인 시상식 — 시즌 결산을 보기 전에 내 캐릭터가 시상대에서 상을 받는다. 여러 개면 아래에 한꺼번에
  const AW_SKIP = /우승|발탁|커리어 하이|각성|이도류 시즌/;
  const awIcon = a => /MVP/.test(a) ? '👑' : /골든글러브/.test(a) ? '🧤' : /신인왕/.test(a) ? '🌱' : /투수상|투수$/.test(a) ? '⚾' : /왕$|1위/.test(a) ? '🥇' : '🏅';
  function maybeAwards() {
    const st = App.st, res = App.res;
    if (App.view !== 'result' || !st || !res || res._aw) return false;
    res._aw = true;
    const list = (res.awards || []).filter(a => a && !AW_SKIP.test(a));
    if (!list.length) return false;
    const me = st.me, colors = ['#d4a52f', '#f5d76e', '#ffffff', '#c4352b', '#8fb3ff'];
    let conf = '';
    for (let i = 0; i < 36; i++) conf += `<i style="left:${(i * 43) % 100}%;background:${colors[i % colors.length]};animation-delay:${(1 + (i * 0.12) % 1.8).toFixed(2)}s;animation-duration:${(2.4 + (i % 5) * 0.3).toFixed(2)}s"></i>`;
    const top = list.find(a => /MVP/.test(a)) || list[0];
    App.troView = App.view;
    $modal.innerHTML = `<div class="tro-overlay aw-overlay" data-act="trophy-ok">
      <div class="hof-confetti">${conf}</div>
      <div class="tro-box">
        <div class="aw-stage"><div class="aw-spot"></div><canvas class="aw-av" width="16" height="16"></canvas><div class="aw-medal${awIcon(top) === '👑' ? ' crown' : ''}">${awIcon(top)}</div><div class="aw-podium">${res.year}</div></div>
        <div class="hof-kicker">AWARDS</div>
        <div class="tro-big">${list.length > 1 ? `${list.length}관왕!` : esc(list[0])}</div>
        ${list.length > 1 ? `<div class="awc-list">${list.map((a, i) => `<span style="animation-delay:${(1.05 + i * 0.16).toFixed(2)}s">${awIcon(a)} ${esc(a)}</span>`).join('')}</div>` : `<div class="tro-sub">${res.year}년 · ${esc(res.team ? res.team.name : '')}</div>`}
        <div class="tro-msg">${esc(me.name)}, 시상대에 올랐다!</div>
        <button class="btn go" data-act="trophy-ok">시즌 결산 보기</button>
      </div></div>`;
    const cv = $modal.querySelector('.aw-av'); if (cv) drawAvatar(cv, me.avatar || 1, me.team ? TEAMCOLOR(me.team) : '#3d4a5c');
    return true;
  }
  // 2026-12-22 (사용자 요청): 우승 장면 — 야간 경기장 그라운드에 팀 전체가 모여 우승컵을 든다. 금메달(올림픽·아시안게임)은 다 같이 메달을 들고 태극기를 흔든다
  //   132×88 픽셀, t = 초. o = { color 팀 색, seed 내 얼굴, medal 금메달이면 true, kor 국가대표 }
  // 하늘 · 조명탑 · 관중석 · 펜스 · 잔디 · 마운드 (우승 · 경기 전 인사 · 승리 장면이 같이 쓴다)
  function nightField(rect, t, TC) {
    const W = 132, H = 88;
    rect(0, 0, W, H, '#141d38'); rect(0, 12, W, 10, '#1c2850');
    for (const [x, y] of [[9, 4], [31, 8], [52, 3], [80, 7], [101, 3], [122, 9]]) if (Math.floor(t * 2 + x) % 5) rect(x, y, 1, 1, '#cfd8ff');
    for (const x of [14, 112]) { rect(x + 2, 10, 2, 18, '#5b6b8c'); rect(x - 2, 5, 10, 5, '#3d4a66'); for (let i = 0; i < 4; i++) { rect(x - 1 + i * 2 + (i > 1 ? 1 : 0), 6, 1, 1, '#fff8d8'); rect(x - 1 + i * 2 + (i > 1 ? 1 : 0), 8, 1, 1, '#fff8d8'); } }
    rect(0, 24, W, 18, '#252d45');
    const CR = [TC, '#e8e2d0', '#c98e64', '#8fb3ff', '#f1c9a5', TC];
    for (let r = 0; r < 5; r++) for (let x = r % 2; x < W; x += 3) { const n = (x * 7 + r * 13) % 17, up = Math.sin(t * 7 - x * 0.12 + r) > 0.5 ? 1 : 0; if (n < 14) rect(x, 26 + r * 3 - up, 2, 2, CR[n % CR.length]); }
    for (let i = 0; i < 3; i++) { const q = Math.floor(t * 6) * 37 + i * 53; rect(q % W, 26 + q % 13, 2, 2, '#ffffff'); }   // 카메라 불빛
    rect(0, 41, W, 6, '#1f5a3a'); rect(0, 41, W, 1, '#f2c94c');
    rect(0, 47, W, H - 47, '#3f9151'); for (let x = 0; x < W; x += 16) rect(x, 47, 8, H - 47, '#388549');
    for (let i = 0; i < 9; i++) rect(24 + Math.max(0, 7 - i * 2), 75 + i, 85 - Math.max(0, 7 - i * 2) * 2, 1, i % 4 === 3 ? '#b98350' : '#c9915a');
  }
  // 경기 전 인사 · 승리 (2027-01-01 사용자 요청). o = { k: 'hi' | 'win', cols [내 팀, 상대], home 내가 홈, walk 끝내기, seed }
  const FS_LEN = { hi: 3.7, win: 4.4 };
  function drawField(ctx, t, o) {
    const W = 132, TC = o.cols[0], DK = '#1b1b1b', SK = ['#f1c9a5', '#e0ac85', '#c98e64', '#f1c9a5', '#a86f4c'];
    const rect = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }, ez = p => { p = Math.max(0, Math.min(1, p)); return 1 - (1 - p) * (1 - p); };
    nightField(rect, t, TC);
    // 사람 (x, 발 y). back 뒷모습 · bow 0-5 숙인 만큼 · a 'up' 만세, 'one' 한 팔
    const man = (x, y, f) => {
      x = Math.round(x); y = Math.round(y); const [c, home] = f.tm, J = home ? '#f4f1ea' : '#c3c9d3', P = home ? '#e4dfd2' : '#aeb5c1', cap = shade(c), run = f.run ? (Math.floor(t * 10 + x) % 2 ? 1 : 0) : -1, b = f.bow || 0, top = y - 14 + Math.round(b * 0.6);
      rect(x - 3, y - 6, 3, run === 1 ? 5 : 6, P); rect(x + 1, y - 6, 3, run === 0 ? 5 : 6, P); rect(x - 3, y - (run === 1 ? 2 : 1), 3, 1, DK); rect(x + 1, y - (run === 0 ? 2 : 1), 3, 1, DK);
      const head = () => { const h = y - 20 + b * (f.back ? 1.6 : 1.3); rect(x - 3, h, 7, 6, f.skin); rect(x - 3, h - 3, 7, 3, c); rect(x - 2, h - 4, 5, 1, c);
        if (f.back) { rect(x - 3, h, 7, 3, '#1b1b1b'); } else if (b > 2) { rect(x - 3, h, 7, 2, c); rect(x - 4, h + 2, 9, 1, cap); } else { rect(x - 3, h + 1, 1, 2, '#1b1b1b'); rect(x + 3, h + 1, 1, 2, '#1b1b1b'); rect(x - 4, h, 9, 1, cap); rect(x, h - 2, 1, 1, '#ffffff'); rect(x - 1, h + 2, 1, 1, DK); rect(x + 2, h + 2, 1, 1, DK); if (f.a) { rect(x - 1, h + 4, 4, 1, '#ffffff'); rect(x, h + 5, 2, 1, '#9b4a3a'); } } };
      if (f.back) head();   // 뒷모습: 숙이면 머리가 몸 앞으로 넘어가 가려진다
      rect(x - 4, top, 9, y - 6 - top, J); rect(x - 4, y - 7, 9, 1, DK);
      if (f.back) { const n = f.no; rect(x - 2, top + 2, n % 3 ? 2 : 1, 4, c); rect(x + 1, top + 2, n % 2 ? 2 : 1, 4, c); } else { rect(x, top, 1, y - 7 - top, c); rect(x + 2, top + 2, 2, 1, c); }
      const L = f.a === 'up', R = L || f.a === 'one', arm = (ax, upArm) => { if (upArm) { rect(ax, y - 18, 2, 6, J); rect(ax, y - 18, 2, 1, c); rect(ax, y - 22, 2, 4, f.skin); } else { rect(ax, top, 2, 4, J); rect(ax, top + 4, 2, 3, f.skin); } };
      arm(x - 6, L); arm(x + 5, R); if (!f.back) head();
    };
    const me = [TC, o.home], op = [o.cols[1], !o.home], sk = i => SK[(i * 3 + 1) % 5];
    if (o.k === 'hi') {   // 두 줄로 마주 선다: 우리 팀은 정면, 상대는 등
      rect(64, 72, 5, 2, '#f4f1ea');
      const q = t - 1.35, bow = q < 0 || q > 1.3 ? 0 : Math.round(Math.min(1, Math.min(q, 1.3 - q) / 0.25) * 5), out = ez((t - 3) / 1.1);
      const row = (y, tm, back, dir) => { for (let i = 0; i < 9; i++) { const x = 10 + i * 14, p = ez((t - i * 0.03) / 1), go = p < 1 || out > 0; man(x + dir * ((1 - p) * 120 + out * 26), y, { tm, back, skin: sk(i + (back ? 2 : 0)), no: i + 1, bow, run: go }); } };
      row(66, me, 0, -1); row(87, op, 1, 1); return;
    }
    // 승리: 마운드(끝내기는 홈)로 달려와 뛴다
    const P = [[15, 70], [33, 67], [50, 69], [82, 69], [99, 67], [117, 70], [26, 83], [44, 84], [88, 84], [106, 83]], hop = Math.round(Math.abs(Math.sin(t * 5)) * 4), my = SK[(o.seed || 1) % 5];
    const mate = i => { const [x, y] = P[i], sd = x < 66 ? -1 : 1, p = ez((t - 0.05 * (i % 6)) / 1), h = p < 1 ? 0 : Math.round(Math.abs(Math.sin(t * 6.5 + i * 1.7)) * 4); man(x + sd * (1 - p) * 80, y - h, { tm: me, skin: sk(i), run: p < 1, a: p < 1 ? '' : i % 3 === 1 ? 'one' : 'up' }); };
    for (let i = 0; i < 6; i++) mate(i); man(66, 82 - hop, { tm: me, skin: my, a: 'up' }); for (let i = 6; i < 10; i++) mate(i);
    if (o.walk && t > 1.1) for (let i = 0; i < 16; i++) { const p = ((t - 1.1) * 1.5 + i * 0.13) % 1, s = i % 2 ? 1 : -1; rect(66 + s * (24 - p * 22) + (i % 3), 62 - Math.sin(p * Math.PI) * 16 + p * 4, i % 3 ? 1 : 2, 1, i % 4 ? '#a9ddff' : '#ffffff'); }   // 끝내기: 물 뿌리기
  }
  // 경기 화면 위에 잠깐 나왔다 사라진다. 누르면 바로 넘어간다. o 에 t 큰 글 · s 작은 글
  function fieldScene(o, next) {
    const old = document.getElementById('cup-now'); if (old) old.remove(); let end = false;
    const el = document.createElement('div'), t0 = Date.now(); el.id = 'cup-now'; el.className = 'tro-overlay fs-now';
    el.innerHTML = `<div class="tro-box"><canvas class="tro-scene" width="132" height="88" role="img" aria-label="${o.k === 'hi' ? '경기 전에 인사하는 두 팀' : '승리를 기뻐하는 선수들'}"></canvas><div class="tro-big">${esc(o.t)}</div>${o.s ? `<div class="tro-sub">${esc(o.s)}</div>` : ''}</div>`;
    const fin = () => { if (end) return; end = true; clearTimeout(tm); el.remove(); if (next) next(); }, tm = setTimeout(fin, FS_LEN[o.k] * 1000);
    el.onclick = e => { e.stopPropagation(); if (Date.now() - t0 >= 300) fin(); };
    document.body.appendChild(el); playChamp(el.querySelector('.tro-scene'), Object.assign({ fs: 1 }, o));
  }
  //   경기 상태 v 에서 두 장면의 내용을 만든다. names · cols 는 [원정, 홈] 순서
  const fsHi = (v, names, cols, seed) => ({ k: 'hi', t: `${names[0]} vs ${names[1]}`, cols: [cols[v.mine], cols[1 - v.mine]], home: v.mine === 1, seed });
  const fsWin = (v, names, cols, seed) => { const e = v.log.filter(x => x.pa).pop(); return { k: 'win', t: `${names[v.mine]} 승리!`, s: `${names[0]} ${v.score[0]} : ${v.score[1]} ${names[1]}`, cols: [cols[v.mine], cols[1 - v.mine]], home: v.mine === 1, walk: v.mine === 1 && !!e && e.half === 1 && (e.pa.sc || []).length > 0, seed }; };
  function drawChamp(ctx, t, o) {
    const W = 132, H = 88, TC = o.color, DK = '#1b1b1b', WH = '#f4f1ea', G1 = '#f5c542', G2 = '#b8860b', G3 = '#fff3b0';
    const [M1, M2, M3] = o.medal === 2 ? ['#d3dae3', '#7f8a99', '#ffffff'] : o.medal === 3 ? ['#d98a4e', '#8a5222', '#ffd2a8'] : [G1, G2, G3];   // 메달 색: 금 · 은 · 동
    const rect = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
    const ez = p => { p = Math.max(0, Math.min(1, p)); return 1 - (1 - p) * (1 - p); };
    nightField(rect, t, TC);
    const TS = o.toss ? 6 : 0, tossing = t < TS;   // 직접 이긴 우승 경기: 앞의 6초는 헹가래, 그 뒤에 우승컵
    // 불꽃놀이
    if (t > 1.3) for (let i = 0; i < 3; i++) { const p = ((t - 1.3) * 0.7 + i * 0.37) % 1, k = Math.floor((t - 1.3) * 0.7 + i * 0.37), cx = 26 + ((k * 47 + i * 41) % 80), cy = 9 + ((k * 5 + i * 7) % 9); if (p < 0.8) for (let a = 0; a < 10; a++) { const an = a * Math.PI / 5, r = 1 + p * 11; rect(cx + Math.cos(an) * r, cy + Math.sin(an) * r * 0.8 + p * p * 3, 1, 1, p > 0.6 ? '#8a7a4a' : [G1, '#ff8f7a', '#8fd0ff'][(k + i) % 3]); } }
    const skins = ['#f1c9a5', '#e0ac85', '#c98e64', '#f1c9a5', '#a86f4c'], dark = shade(TC);
    // 사람: (x, 발 y) 정면. a: 'up' 만세 · 'one' 한 팔 · 'cup' 머리 위로 두 손
    const man = (x, y, f) => {
      x = Math.round(x); y = Math.round(y); const run = f.run ? (Math.floor(t * 10 + x) % 2 ? 1 : 0) : -1;
      rect(x - 3, y - 6, 3, run === 1 ? 5 : 6, '#e4dfd2'); rect(x + 1, y - 6, 3, run === 0 ? 5 : 6, '#e4dfd2');
      rect(x - 3, y - (run === 1 ? 2 : 1), 3, 1, DK); rect(x + 1, y - (run === 0 ? 2 : 1), 3, 1, DK);
      rect(x - 4, y - 14, 9, 8, WH); rect(x - 4, y - 7, 9, 1, DK); rect(x, y - 14, 1, 7, TC); rect(x + 2, y - 12, 2, 1, TC); rect(x + 2, y - 10, 2, 1, TC);
      const L = f.a === 'up' || f.a === 'cup', R = L || f.a === 'one', cl = f.a === 'cup' ? 1 : 0;
      if (L) { rect(x - 6 + cl, y - 18, 2, 6, WH); rect(x - 6 + cl, y - 18, 2, 1, TC); rect(x - 6 + cl, y - 22, 2, 4, f.skin); } else { rect(x - 6, y - 14, 2, 4, WH); rect(x - 6, y - 10, 2, 3, f.skin); }
      if (R) { rect(x + 5 - cl, y - 18, 2, 6, WH); rect(x + 5 - cl, y - 18, 2, 1, TC); rect(x + 5 - cl, y - 22, 2, 4, f.skin); } else { rect(x + 5, y - 14, 2, 4, WH); rect(x + 5, y - 10, 2, 3, f.skin); }
      rect(x - 3, y - 20, 7, 6, f.skin); rect(x - 3, y - 19, 1, 2, f.hair); rect(x + 3, y - 19, 1, 2, f.hair);
      rect(x - 3, y - 23, 7, 3, TC); rect(x - 2, y - 24, 5, 1, TC); rect(x - 4, y - 20, 9, 1, dark); rect(x, y - 22, 1, 1, '#ffffff');
      rect(x - 1, y - 18, 1, 1, DK); rect(x + 2, y - 18, 1, 1, DK); rect(x - 1, y - 16, 4, 1, '#ffffff'); rect(x, y - 15, 2, 1, '#9b4a3a');
      if (o.medal && t > 1 && !tossing) { rect(x - 2, y - 14, 1, 2, '#2f6fd0'); rect(x + 2, y - 14, 1, 2, '#d8402f'); if (!f.hold) { rect(x - 1, y - 12, 3, 3, M1); rect(x, y - 11, 1, 1, M3); } }
      if (f.hold && t > 1 && !tossing) { const hx = x + 6, hy = y - 22; rect(hx - 2, hy - 1, 1, 3, '#2f6fd0'); rect(hx + 1, hy - 1, 1, 3, '#d8402f'); rect(hx - 2, hy - 6, 4, 6, M1); rect(hx - 3, hy - 5, 6, 4, M1); rect(hx - 1, hy - 4, 2, 2, M3); }
    };
    // 태극기 (국가대표): 깃대를 든 동료
    const flag = (x, y) => { rect(x, y - 22, 1, 26, '#d9b26b'); for (let i = 0; i < 24; i++) { const w = Math.round(Math.sin(t * 6 - i * 0.45) * 1.4), X = x + 1 + i, Y = y - 22 + w; rect(X, Y, 1, 15, '#ffffff'); const d = i - 11.5; for (let j = 0; j < 15; j++) { const e = j - 7; if (d * d + e * e < 18) rect(X, Y + j, 1, 1, e < Math.sin(d * 0.75) * 1.6 ? '#cd2e3a' : '#0047a0'); }
      if ((i >= 3 && i <= 5) || (i >= 18 && i <= 20)) for (const j of [2, 4, 10, 12]) rect(X, Y + j, 1, 1, DK); } };
    if (tossing) { drawToss({ rect, man, flag, ez, skins, t, o, TC, DK, WH, G1 }); return; }
    if (TS) t = t - TS + 0.95;   // 헹가래 뒤에는 이미 모여 있다
    // 등장: 양쪽에서 달려와 모인다 → 1.1초에 번쩍
    const mate = (i, x, y, late) => { const side = x < 66 ? -1 : 1, p = ez((t - late) / 0.9), here = p >= 1, hop = here ? Math.abs(Math.sin(t * 6.5 + i * 1.7)) * 3 : 0; man(x + side * (1 - p) * 80, y - Math.round(hop), { skin: skins[(i * 3 + 1) % 5], hair: '#1b1b1b', run: !here, a: !here ? '' : o.medal ? 'one' : i % 3 === 1 ? 'one' : 'up', hold: o.medal && here }); };
    if (o.kor) { const p = ez(t / 0.9); flag(2 - (1 - p) * 40, 52); flag(104 + (1 - p) * 40, 52); }   // 관중석 앞에서 뒤쪽으로
    [[17, 71], [36, 69], [53, 70], [80, 70], [97, 69], [115, 71]].forEach(([x, y], i) => mate(i, x, y, 0.05 * i));
    [[27, 82], [46, 81], [88, 81], [107, 82]].forEach(([x, y], i) => mate(i + 6, x, y, 0.1 + 0.06 * i));
    // 나: 가운데. 우승컵(메달)을 머리 위로
    let s = ((o.seed || 1) * 9301 + 49297) % 233280; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    const mySkin = ['#f1c9a5', '#e0ac85', '#c98e64', '#a86f4c'][Math.floor(rnd() * 4)], myHair = ['#1b1b1b', '#3b2618', '#5a3a22'][Math.floor(rnd() * 3)];
    const lift = ez((t - 1) / 0.45), hop = t > 1.5 ? Math.round(Math.abs(Math.sin(t * 4)) * 2) : 0, X = 66, Y = 84 - hop;
    man(X, Y, { skin: mySkin, hair: myHair, a: lift > 0.45 ? 'cup' : '', hold: false });
    const by = Y - 22 + Math.round((1 - lift) * 14);   // 컵 바닥 (들기 전에는 가슴 앞)
    if (lift >= 1) for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + t * 0.5, r0 = 14, r1 = 17 + (i % 2) * 3; if (Math.sin(a) < 0.05) for (let r = r0; r < r1; r++) rect(X + Math.cos(a) * r, by - 9 + Math.sin(a) * r, 1, 1, '#ffe48a'); }   // 빛줄기
    if (o.medal) {
      for (let i = 0; i < 5; i++) { rect(X - 5 + Math.floor(i / 2), by - 1 - i, 2, 1, '#2f6fd0'); rect(X + 4 - Math.floor(i / 2), by - 1 - i, 2, 1, '#d8402f'); }
      const cy = by - 10; for (let j = -6; j <= 6; j++) { const w = Math.floor(Math.sqrt(42 - j * j)); rect(X - w, cy + j, w * 2 + 1, 1, M2); } for (let j = -5; j <= 5; j++) { const w = Math.floor(Math.sqrt(27 - j * j)); rect(X - w, cy + j, w * 2 + 1, 1, M1); }
      const NUM = { 1: ['.#.', '##.', '.#.', '.#.', '.#.', '.#.', '###'], 2: ['###', '..#', '..#', '###', '#..', '#..', '###'], 3: ['###', '..#', '..#', '###', '..#', '..#', '###'] }[o.medal] || [];
      NUM.forEach((r, j) => { for (let i = 0; i < 3; i++) if (r[i] === '#') rect(X - 1 + i, cy - 3 + j, 1, 1, M2); }); rect(X - 3, cy - 4, 1, 2, M3);   // 순위 숫자
    } else {
      const C = ['..GGGGGGGGG..', 'GGGLGGGGGGGGG', 'G.GLGGGGGGD.G', 'G.GLGGGGGGD.G', 'GGGLGGGGGGDGG', '..GGLGGGGDD..', '...GGGGGDD...', '....GGGDD....', '.....GGD.....', '......G......', '.....GGD.....', '...BBBBBBB...', '...BBBBBBB...'];
      C.forEach((row, j) => { for (let i = 0; i < 13; i++) { const c = { G: G1, D: G2, L: G3, B: '#5a3a22' }[row[i]]; if (c) rect(X - 6 + i, by - 13 + j, 1, 1, c); } });
    }
    if (lift >= 1 && Math.floor(t * 3) % 3 === 0) { const sx = X + 5, sy = by - 13; rect(sx - 2, sy, 5, 1, '#ffffff'); rect(sx, sy - 2, 1, 5, '#ffffff'); }   // 반짝
    // 꽃가루
    if (t > 1.1) for (let i = 0; i < 46; i++) { const sp = 14 + (i * 7) % 13, y = ((t - 1.1) * sp + i * 23) % (H + 30) - 30 , y2 = (t - 1.1) * sp < 30 && y > (t - 1.1) * sp * 3 ? -9 : y; rect((i * 29 + Math.sin(t * 2 + i) * 4 + W) % W, y2, i % 3 ? 1 : 2, 1, [G1, '#ffffff', '#ff8f7a', '#8fb3ff', TC][i % 5]); }
  }
  // 헹가래 (앞 6초): 달려와 모인다 → 세 번 던져 올린다 → 내려놓고 제자리로
  function drawToss(k) {
    const { rect, man, flag, ez, skins, t, o, TC, DK, WH, G1 } = k, IN = 1, N = 3, ONE = 1.4, END = IN + N * ONE, back = ez((t - END) / 0.7);
    let s = ((o.seed || 1) * 9301 + 49297) % 233280; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;   // 얼굴은 우승컵 장면과 같게
    const mySkin = ['#f1c9a5', '#e0ac85', '#c98e64', '#a86f4c'][Math.floor(rnd() * 4)], myHair = ['#1b1b1b', '#3b2618', '#5a3a22'][Math.floor(rnd() * 3)];
    const on = t > IN && t < END, q = on ? ((t - IN) % ONE) / ONE : 0, air = Math.max(0, Math.min(1, (q - 0.18) / 0.64)), up = on ? Math.sin(Math.PI * air) * 25 : 0, push = on && (q < 0.34 || q > 0.8);
    if (o.kor) { const p = ez(t / 0.9); flag(2 - (1 - p) * 40, 52); flag(104 + (1 - p) * 40, 52); }
    // [우승컵 장면 자리 x, y, 헹가래 자리 x, y]
    const P = [[17, 71, 23, 69], [36, 69, 41, 67], [53, 70, 54, 69], [80, 70, 78, 69], [97, 69, 91, 67], [115, 71, 109, 69], [27, 82, 33, 82], [46, 81, 50, 84], [88, 81, 82, 84], [107, 82, 99, 82]];
    const mate = i => { const [fx, fy, hx, hy] = P[i], side = fx < 66 ? -1 : 1, p = ez((t - 0.05 * (i % 6)) / 0.9), near = i !== 0 && i !== 5 && i !== 6 && i !== 9, x = hx + (fx - hx) * back + side * (1 - p) * 80, y = hy + (fy - hy) * back;
      man(x, y - (near ? (push ? 1 : 0) : Math.round(Math.abs(Math.sin(t * 6.5 + i * 1.7)) * 3 * p)), { skin: skins[(i * 3 + 1) % 5], hair: '#1b1b1b', run: p < 1, a: p < 1 ? '' : near && back > 0.5 ? 'one' : 'up' }); };
    for (let i = 0; i < 6; i++) mate(i);
    if (t < IN || t >= END) { const p = ez(t / 0.8); man(66, 84 + (1 - p) * 10, { skin: mySkin, hair: myHair, a: t < IN ? 'up' : '' }); }
    else {   // 누운 몸: 머리 왼쪽, 팔다리를 벌리고 오르내린다
      const X = 66, y = Math.round(53 - up), w = up > 8 ? 1 : 0;
      rect(X - 13, y - 4, 10, 8, DK); rect(X - 4, y - 4, 11, 8, DK); rect(X + 5, y - 4 - w, 8, 5, DK); rect(X + 5, y + w, 8, 4, DK); rect(X - 3, y - 10 - w, 4, 8, DK); rect(X + 1, y + 2, 4, 8 + w, DK);   // 관중석 앞에서도 또렷하게
      rect(X - 3, y - 3, 9, 6, WH); rect(X + 5, y - 3, 1, 6, DK); rect(X + 1, y - 3, 1, 6, TC);
      rect(X + 6, y - 3 - w, 6, 3, '#e4dfd2'); rect(X + 6, y + 1 + w, 6, 2, '#e4dfd2'); rect(X + 12, y - 4 - w, 2, 3, DK); rect(X + 12, y + 1 + w, 2, 3, DK);
      rect(X - 9, y - 3, 6, 6, mySkin); rect(X - 12, y - 3, 3, 6, TC); rect(X - 9, y - 4, 1, 5, TC); rect(X - 7, y - 3, 2, 1, myHair); rect(X - 7, y - 1, 1, 1, DK); rect(X - 5, y - 2, 1, 2, '#ffffff');
      rect(X - 2, y - 7 - w, 2, 4, WH); rect(X - 2, y - 9 - w, 2, 2, mySkin); rect(X + 2, y + 3, 2, 3 + w, WH); rect(X + 2, y + 6 + w, 2, 2, mySkin);
      if (up > 15) for (const d of [-16, 18]) { rect(X + d, y - 2, 2, 1, G1); rect(X + d, y + 2, 2, 1, G1); }
    }
    for (let i = 6; i < 10; i++) mate(i);
    if (t > 0.8) for (let i = 0; i < 26; i++) { const y = (t - 0.8) * (14 + (i * 7) % 13) - (i * 23) % 60; if (y > 0) rect((i * 29 + Math.sin(t * 2 + i) * 4 + 132) % 132, y % 92, i % 3 ? 1 : 2, 1, [G1, '#ffffff', '#ff8f7a', '#8fb3ff', TC][i % 5]); }
  }
  // 움직임을 줄인 기기에서는 다 모인 장면 한 장만
  function playChamp(cv, o) {
    const draw = o.fs ? drawField : drawChamp, ctx = cv.getContext('2d'), still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) { draw(ctx, o.fs ? (o.k === 'hi' ? 2 : 2.2) : o.toss ? 8.2 : 3.1, o); return; }
    const t0 = performance.now(); draw(ctx, 0, o);
    const tick = now => { if (!cv.isConnected) return; draw(ctx, Math.max(0, (now - t0) / 1000), o); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  function maybeTrophy() {
    if (App.st && App.st.done && App.view === 'retire') return;
    if (maybeAwards()) return;   // 시상식이 먼저, 우승컵은 '시즌 결산 보기'를 누른 뒤
    const t = trophyTitles();
    if (!t) return;
    const me = App.st.me, MD = ['', '금메달', '은메달', '동메달'][t.medal || 0];
    const colors = ['#d4a52f', '#f5d76e', '#ffffff', '#c4352b', '#8fb3ff'];
    let conf = '';
    for (let i = 0; i < 40; i++) conf += `<i style="left:${(i * 41) % 100}%;background:${colors[i % colors.length]};animation-delay:${(0.9 + (i * 0.11) % 1.8).toFixed(2)}s;animation-duration:${(2.4 + (i % 5) * 0.3).toFixed(2)}s"></i>`;
    App.troView = App.view;
    $modal.innerHTML = `<div class="tro-overlay" data-act="trophy-ok">
      <div class="hof-confetti">${conf}</div>
      <div class="tro-box">
        <canvas class="tro-scene" width="132" height="88" role="img" aria-label="${t.medal ? `그라운드에서 ${MD}을 든 선수들` : '그라운드에서 우승컵을 든 선수들'}"></canvas>
        <div class="hof-kicker">${['CHAMPIONS', 'CHAMPIONS', 'SILVER MEDAL', 'BRONZE MEDAL'][t.medal || 0]}</div>
        <div class="tro-big">${t.list.length > 1 ? '우승!' : esc(t.list[0].replace(/^\d+ /, ''))}</div>
        ${t.list.length > 1 ? `<div class="tro-list">${t.list.map(x => `<span>🏆 ${esc(x)}</span>`).join('')}</div>` : `<div class="tro-sub">${esc(t.list[0].slice(0, 4))}년 · ${esc(t.who)}</div>`}
        <div class="tro-msg">${esc(me.name)}, 동료들과 함께 ${t.medal ? MD + '을' : '우승컵을'} 번쩍 들어 올렸다!</div>
        <button class="btn go" data-act="trophy-ok">계속</button>
      </div></div>`;
    const kor = App.view === 'intl', cv = $modal.querySelector('.tro-scene');
    if (cv) playChamp(cv, { color: kor ? '#1d4ed8' : (me.team && TEAMCOLOR(me.team)) || '#1f3a68', seed: me.avatar || 1, medal: t.medal || 0, kor });
  }
  // 우승·메달이 걸린 경기를 직접 이긴 순간 (2027-01-01 사용자 요청): 헹가래 → 우승컵. 누르면 넘어간다. 시즌 뒤의 우승 장면은 그대로 또 나온다
  //   o: { t 큰 글, s 작은 글, medal 0 우승컵 · 1 금 · 3 동, kor, color, seed }
  function cupScene(o, next) {
    const old = document.getElementById('cup-now'); if (old) old.remove();
    const el = document.createElement('div'), t0 = Date.now(); el.id = 'cup-now'; el.className = 'tro-overlay';
    el.innerHTML = `<div class="tro-box"><canvas class="tro-scene" width="132" height="88" role="img" aria-label="${o.medal ? '헹가래를 하고 메달을 든 선수들' : '헹가래를 하고 우승컵을 든 선수들'}"></canvas><div class="hof-kicker">${o.medal === 3 ? 'BRONZE MEDAL' : 'CHAMPIONS'}</div><div class="tro-big">${esc(o.t)}</div><div class="tro-sub">${esc(o.s)}</div><button class="btn go">계속</button></div>`;
    el.onclick = e => { e.stopPropagation(); if (Date.now() - t0 < 500) return; el.remove(); if (next) next(); };
    document.body.appendChild(el); playChamp(el.querySelector('.tro-scene'), { color: o.kor ? '#1d4ed8' : o.color || '#1f3a68', seed: o.seed || 1, medal: o.medal || 0, kor: o.kor, toss: 1 });
  }
  // 감독 리그모드 우승 장면 (커리어 모드와 같은 그림). o: { t 큰 글, sub 작은 글, msg, color, seed }
  function champScene(o) {
    const colors = ['#d4a52f', '#f5d76e', '#ffffff', '#c4352b', '#8fb3ff']; let conf = '';
    for (let i = 0; i < 40; i++) conf += `<i style="left:${(i * 41) % 100}%;background:${colors[i % colors.length]};animation-delay:${(0.9 + (i * 0.11) % 1.8).toFixed(2)}s;animation-duration:${(2.4 + (i % 5) * 0.3).toFixed(2)}s"></i>`;
    App.troView = App.view;
    $modal.innerHTML = `<div class="tro-overlay" data-act="trophy-ok"><div class="hof-confetti">${conf}</div><div class="tro-box"><canvas class="tro-scene" width="132" height="88" role="img" aria-label="그라운드에서 우승컵을 든 선수들"></canvas>
        <div class="hof-kicker">${esc(o.k || 'CHAMPIONS')}</div><div class="tro-big">${esc(o.t)}</div><div class="tro-sub">${esc(o.sub)}</div><div class="tro-msg">${esc(o.msg)}</div><button class="btn go" data-act="trophy-ok">계속</button></div></div>`;
    const cv = $modal.querySelector('.tro-scene'); if (cv) playChamp(cv, { color: o.color || '#1f3a68', seed: o.seed || 1, medal: 0 });
  }
  // 은퇴 장면 순서 (2026-12-31): 은퇴식 → 명예의 전당 헌액식 → 영구결번식. 프로에서 뛴 선수만 은퇴식을 연다
  function byeCard(k, next) {
    const st = App.st, f = st.final, me = st.me, r = k === 'CN' ? ensureRetNum(st) : null, H = (st.hist || []).filter(h => (h.lvl === '1군' || h.lvl === '2군') && (!r || h.teamId === r.teamId)); if (!H.length || (k === 'CN' && !r)) return false;
    const sum = x => H.reduce((a, h) => { const b = h[x]; if (b && !b.fut) for (const i in b) if (typeof b[i] === 'number') a[i] = (a[i] || 0) + b[i]; return a; }, {});
    Bye.show({ k, name: f.name, num: r ? r.num : me.num, team: r ? r.team : f.mainTeamName || '', color: TEAMCOLOR(r ? r.teamId : f.mainTeam), seed: me.avatar || 1, line: Bye.line(H.length, r ? sum('bat') : f.bat || {}, r ? sum('pit') : f.pit || {}, me.role === 'P'), next }); return true;
  }
  function retireShow() {
    const st = App.st, f = st.final, end = k => () => { st[k] = true; save(); window.scrollTo(0, 0); retireShow(); };
    if (!st._byeSeen && byeCard('CR', end('_byeSeen'))) return;
    if (f.hof && f.hof.in && !st._hofSeen) { showHof(); return; }
    if (f.hof && f.hof.in && ensureRetNum(st) && !st._retSeen) byeCard('CN', end('_retSeen'));
  }
  // 23차: 명예의 전당 헌액식 (은퇴 결산 첫 진입 때 한 번, '다시 보기'로 재생)
  function showHof() {
    const st = App.st, f = st.final, me = st.me;
    const colors = ['#d4a52f', '#f5d76e', '#ffffff', '#c4352b', '#8fb3ff'];
    let conf = '';
    for (let i = 0; i < 46; i++) conf += `<i style="left:${(i * 37) % 100}%;background:${colors[i % colors.length]};animation-delay:${((i * 0.13) % 2.2).toFixed(2)}s;animation-duration:${(2.6 + (i % 5) * 0.35).toFixed(2)}s"></i>`;
    $modal.innerHTML = `<div class="hof-overlay" data-act="hof-ok">
      <div class="hof-confetti">${conf}</div>
      <div class="hof-box">
        <div class="hof-kicker">HALL OF FAME</div>
        <div class="hof-big">명예의 전당 헌액</div>
        <div class="hof-name"><span class="num">#${me.num}</span> ${esc(f.name)}</div>
        <div class="hof-msg">${f.retireAge}세까지 ${f.seasons}시즌. 통산 WAR ${f1(f.war)}.<br>${esc(f.name)}의 이름이 명예의 전당에 영원히 새겨졌다.<br>축하합니다! 한 시대를 빛낸 선수였습니다.</div>
        <div class="hof-why">${f.hof.why.map(w => `<span>${esc(w)}</span>`).join('')}</div>
        <button class="btn go" data-act="hof-ok">헌액 카드 받기</button>
      </div></div>`;
  }
  // 66차: 은퇴 결산 — 영구결번이면 명예의 전당 칸 아래에 그 구단에서의 활약 (아니면 아무것도 안 그림)
  function retNumPanel(st) {
    const rn = ensureRetNum(st); if (!rn) return '';
    const H = (st.hist || []).filter(h => h.teamId === rn.teamId && h.lvl === '1군');
    if (!H.length) return '';
    const add = (a, b) => { if (!b) return a; for (const k in b) if (typeof b[k] === 'number') a[k] = (a[k] || 0) + b[k]; return a; };
    const bat = H.reduce((a, h) => add(a, h.bat && !h.bat.fut ? h.bat : null), {}), pit = H.reduce((a, h) => add(a, h.pit && !h.pit.fut ? h.pit : null), {});
    const war = H.reduce((a, h) => a + (+h.war || 0), 0), years = H.map(h => h.year), y0 = Math.min(...years), y1 = Math.max(...years);
    const inT = y => H.some(h => h.year === y);
    const awYears = re => AWL(st).map(a => re.exec(a)).filter(Boolean).map(m => +m[1]).filter(inT).length;
    const gg = awYears(/^(\d{4}) (투수 )?골든글러브$/), mvp = awYears(/^(\d{4}) MVP$/), ks = (st.car.titles || []).filter(t => inT(t.year)).length;
    const box = (v, k) => `<div><b>${v}</b><span>${k}</span></div>`;
    const showB = bat.PA > 0 && (st.me.role === 'B' || st.me.twoWay || bat.PA > 300), showP = pit.outs > 0 && (st.me.role === 'P' || st.me.twoWay || pit.outs > 300);
    return `<div class="panel reveal retnum-panel">
      <div class="retnum-head"><span class="retnum-no num">#${rn.num}</span><div><div class="hof-title" style="margin:0">영구결번 · ${esc(rn.team)}</div><div class="tiny muted">${y0}~${y1} · 1군 ${H.length}시즌</div></div></div>
      <div class="season-sum">${box(f1(war), 'WAR')}${box(gg, '골든글러브')}${box(mvp, 'MVP')}${box(ks, '우승')}</div>
      ${showB ? `<div class="season-sum">${box(r3(Sim.AVG(bat)), '타율')}${box(bat.H || 0, '안타')}${box(bat.HR || 0, '홈런')}${box(r3(Sim.OPS(bat)), 'OPS')}</div>` : ''}
      ${showP ? `<div class="season-sum">${box(`${pit.W || 0}-${pit.L || 0}`, '승-패')}${box(f2(Sim.ERA(pit)), 'ERA')}${box(pit.HLD || 0, '홀드')}${box(pit.SV || 0, '세이브')}</div>` : ''}
      <div class="small" style="text-align:center">${esc(rn.team)}의 ${rn.num}번은 이제 누구도 달 수 없다.</div>
    </div>`;
  }
  // 52차: 은퇴 결산의 순위 한 줄 — 순위에 들었을 때만 보여 준다 (못 들면 아무 문구 없음)
  function rankLine(st) {
    const span = t => `<span class="small" style="margin-top:6px">${t}</span>`;
    const txt = (a, s) => a ? `🏅 역대 최고점수 <b>${a}위</b>${s ? ` · 이번 시즌 <b>${s}위</b>` : ''}` : s ? `🏅 이번 시즌 최고점수 <b>${s}위</b>` : '';
    if (LB_ON && st._lb) {
      if (st._lb === 'checking') return span('순위 확인 중…');
      if (st._lb === 'in') { const t = txt(st._lbRank, st._lbSRank); return t ? span(t + ' — 야구카드가 순위표에 남았다') + (st._newBadges && st._newBadges.length ? span(`🎖️ 새 뱃지: <b>${st._newBadges.map(id => esc((BADGES.find(b => b.id === id) || {}).name || id)).join(', ')}</b> — 홈 화면 맨 아래에서 볼 수 있다`) : '') : ''; }
      if (st._lb === 'error') return span('온라인 순위에 연결하지 못했다 — 이 기기 기록에만 남았다');
      return '';
    }
    const t = txt(st._rank, st._srank);
    return t ? span(t + ' — 야구카드가 순위표에 남았다') : '';
  }
  // 능력치 12개를 화면 표시 숫자(1~99)로
  const ABIL_B = ['con', 'pow', 'eye', 'spd', 'def', 'arm'], ABIL_P = ['vel', 'ctl', 'stf', 'brk', 'sta', 'men'], ABIL_KEYS = ABIL_B.concat(ABIL_P);
  function abilOf(r, keys) { if (!r) return null; const o = {}; for (const k of keys || ABIL_KEYS) if (r[k] != null) o[k] = Sim.disp(r[k]); return o; }
  const pickKeys = (o, keys) => o ? Object.fromEntries(keys.filter(k => o[k] != null).map(k => [k, o[k]])) : null;
  // 밸런스 분석용 한 줄 — 이름 같은 개인정보는 보내지 않는다
  function careerRow(st) {
    const me = st.me, f = st.final, fl = me.flags || {}, r1 = h => h.lvl === '1군';
    const seasonsIn = lg => st.hist.filter(h => h.lg === lg && r1(h)).length;
    const r1d = x => Math.round((+x || 0) * 10) / 10;
    // 이도류를 한 번이라도 했으면(중간에 그만뒀어도) 12개 전부, 아니면 타자는 타자 6개 · 투수는 투수 6개
    const twEver = !!(me.twoWay || me.twoWayChosen), twQuit = twEver && !me.twoWay;
    const roleChanged = fl.role0 && fl.role0 !== me.role;   // 이도류 없이 투타를 바꾼 경우도 전부
    const keys = twEver || roleChanged ? ABIL_KEYS : me.role === 'P' ? ABIL_P : ABIL_B;
    return {
      build: window.GAME_BUILD || 0, pos0: fl.pos0 || null, main_pos: f.mainPos || null, two_way: twEver, tw_quit: twQuit,
      tier: f.tier, growth: f.growth, score: f.score, war: r1d(f.war), war_b: r1d(f.warB), war_p: r1d(f.warP),
      hof: !!(f.hof && f.hof.in), retire_age: f.retireAge, seasons: f.seasons, peak: f.peak,
      draft: me.draft ? String(me.draft.round) : '없음', origin: me.origin || 'hs',
      kbo: seasonsIn('KBO'), npb: seasonsIn('NPB'), mlb: seasonsIn('MLB'), debut: me.debut != null, vol: !!me.volRet,
      minutes: fl.t0 ? Math.round((Date.now() - fl.t0) / 60000) : null, aw: Object.fromEntries(Object.entries(f.aw || {}).filter(([, n]) => n > 0)),
      admin: !!(App.admin || /[?&]admin=/.test(location.search)),
      abil: { start: pickKeys(fl.r0, keys), peak: abilOf(st.car.peakR || me.r, keys), pot: abilOf(me.pa, keys) },
      log: seasonLog(st),
    };
  }
  // 시즌별 기록 — 타자: 타율·안타·홈런·OPS(+타석) / 투수: ERA·탈삼진·승·홀드·세이브·이닝 / 공통: 나이·리그·1군/2군·WAR
  function seasonLog(st) {
    const r3 = x => Math.round(x * 1000) / 1000, r2 = x => Math.round(x * 100) / 100;
    return st.hist.filter(h => (h.bat && h.bat.PA) || (h.pit && h.pit.outs) || h.inj).slice(0, 30).map(h => {
      const o = { age: h.age, lg: h.lg || null, lv: (h.bat && h.bat.fut) || (h.pit && h.pit.fut) ? '2군' : (h.lvl === '1군' || h.lvl === '2군' ? h.lvl : '아마') };
      if (h.war != null) o.war = Math.round(h.war * 10) / 10;
      const b = h.bat; if (b && b.PA) {
        const avg = b.AB ? b.H / b.AB : 0, obp = (b.H + b.BB) / b.PA, slg = b.AB ? (b.H + (b.D || 0) + 2 * (b.T || 0) + 3 * b.HR) / b.AB : 0;
        o.b = { pa: Math.round(b.PA), avg: r3(avg), h: Math.round(b.H), hr: Math.round(b.HR), ops: r3(obp + slg) };
      }
      const p = h.pit; if (p && p.outs) {
        o.p = { ip: Math.floor(Math.round(p.outs) / 3) + (Math.round(p.outs) % 3) / 10, era: r2(p.ER * 27 / p.outs), k: Math.round(p.K), w: p.W || 0, hld: p.HLD || 0, sv: p.SV || 0 };
      }
      return o;
    });
  }
  function recordRetire() {
    const st = App.st;
    if (!st.final || st._recorded) return;
    st._recorded = true;
    const recs = store.get(KEY_REC, []);
    const f = st.final;
    // 40차: 점수만 비교해 순위표에 들면 야구카드만 남기고, 못 들면 아무것도 남기지 않는다
    // 52차: 역대 TOP 20 + 이번 시즌(오늘) TOP 50 — 둘 중 하나라도 들면 남긴다
    const byScore = (a, b) => b.score - a.score;
    ensureRetNum(st);   // 65차: 영구결번 (카드·뱃지보다 먼저)
    const mine = { name: f.name, pos: f.mainPos && f.mainPos !== 'TW' ? f.mainPos : f.pos, twoWay: f.twoWay, score: f.score, war: f.war, hof: !!(f.hof && f.hof.in), date: Date.now(), card: cardData(st) };
    const all = recs.concat([mine]).sort(byScore);
    const keepAll = all.slice(0, ALL_MAX), keepSeason = all.filter(inSeason).slice(0, SEASON_MAX);
    const top = all.filter(r => keepAll.indexOf(r) >= 0 || keepSeason.indexOf(r) >= 0);
    st._rank = keepAll.indexOf(mine) + 1;      // 역대 순위 (0이면 TOP 20 밖)
    st._srank = keepSeason.indexOf(mine) + 1;  // 이번 시즌 순위 (0이면 TOP 50 밖)
    milestones(st);
    checkBadges(st);   // 65차: 뱃지 (이 기기에만 저장)
    bump('retire');
    if (mine.hof) bump('hof');
    { const p0 = [st.me.flags && st.me.flags.pos0, f.mainPos, st.me.pos].find(p => STAT_POS.indexOf(p) >= 0); if (p0 && statOK()) lbFetch('rpc/add_score', { method: 'POST', body: JSON.stringify({ p: p0, s: f.score }) }).catch(() => { }); }
    if (LB_ON && !LOCALHOST) lbFetch('rpc/add_career',{ method: 'POST', body: JSON.stringify({ d: careerRow(st) }) }).catch(() => { });
    recSubmit(st);   // 빌드 128: 부문별 역대 기록
    if (LB_ON) lbSubmit(st);   // 47차: 온라인 TOP 50 (이 기기 기록은 연결 실패 때 보여 줄 예비용)
    store.set(KEY_REC, top);
    save();   // 39차: 커리어 저장 데이터는 지운다 (화면의 은퇴 결산은 메모리에 남아 있음)
    if (!store.get(KEY_BENCH, null)) buildBench();
  }
  // 비교 분포가 없으면 봇 커리어로 만든다 (밸런스 페이지를 돌려도 저장됨)
  function buildBench() {
    const scores = []; let k = 0; const N = 120;
    const POS_B = ['C', '1B', '2B', '3B', 'SS', 'OF', 'OF'], POS_P = ['SP', 'SP', 'RP'];
    function one(seed) {
      const role = seed % 100 < 55 ? 'B' : 'P', pos = role === 'B' ? POS_B[seed % 7] : POS_P[seed % 3];
      const c = Sim.makeCandidates({ rng: { s: seed ^ 0x9e3779b9 } }, role, pos);
      const st = Sim.newGame(seed, { name: 'b', role, pos, r: c[seed % 3].r, school: ['strong', 'mid', 'weak'][(seed >> 3) % 3] });
      let g = 0; while (!st.done && g++ < 40) { Sim.playSeason(st); let g2 = 0; while (st.pending.length && g2++ < 20) Sim.choose(st, Math.floor(((seed * 31 + g * 7 + g2) >>> 0) % st.pending[0].ch.length)); }
      return Sim.careerScore(st);
    }
    function step() {
      const t0 = performance.now();
      while (k < N && performance.now() - t0 < 30) scores.push(one(5000 + 7919 * k++));
      const w = document.getElementById('pct-wait'); if (w) w.textContent = `비교 데이터 만드는 중… ${Math.round(k / N * 100)}%`;
      if (k < N) setTimeout(step, 0);
      else { store.set(KEY_BENCH, scores.sort((a, b) => a - b)); if (App.view === 'retire') render(); }
    }
    setTimeout(step, 50);
  }
  function shareImage() {
    const st = App.st, f = st.final, me = st.me;
    const W = 720, H = 1000, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const color = me.team ? TEAMCOLOR(me.team) : '#3d4a5c';
    const grad = { bronze: '#a8693a', silver: '#8d96a3', gold: '#d4a52f', legend: '#7b2ff7' }[Sim.view(st).grade];
    c.fillStyle = grad; c.fillRect(0, 0, W, H);
    c.fillStyle = '#fbf7ee'; roundRect(c, 24, 24, W - 48, H - 48, 22); c.fill();
    c.fillStyle = cardBg(color); roundRect(c, 24, 24, W - 48, 380, 22); c.fill(); c.fillRect(24, 300, W - 48, 104);
    const av = document.createElement('canvas'); drawAvatar(av, me.avatar || 1, color);
    c.imageSmoothingEnabled = false; c.drawImage(av, W / 2 - 150, 104, 300, 300);
    c.fillStyle = '#fff'; c.font = '900 64px sans-serif'; c.textAlign = 'right'; c.fillText(String(f.score), W - 60, 110);
    c.font = '700 18px sans-serif'; c.fillText('CAREER SCORE', W - 60, 136);
    c.textAlign = 'left'; c.fillStyle = '#c4352b'; c.font = '900 48px sans-serif'; c.fillText(String(me.num), 60, 470);
    c.fillStyle = '#1b2233'; c.font = '900 48px sans-serif'; c.fillText(f.name, 60 + c.measureText(String(me.num)).width + 70, 470);
    c.font = '600 22px sans-serif'; c.fillStyle = '#4a5163';
    c.fillText(`${Sim.POSNAME[f.pos]}${f.twoWay ? ' · 이도류' : ''} · ${f.retireAge}세 은퇴 · 통산 WAR ${f1(f.war)}`, 60, 512);
    c.fillText((f.teams.join(' → ') || '아마추어').slice(0, 40), 60, 546);
    c.font = '700 24px sans-serif'; c.fillStyle = '#1b2233';
    let y = 600;
    if (f.bat.PA) { c.fillText(`${r3(Sim.AVG(f.bat))}  ${f.bat.H}안타  ${f.bat.HR}홈런  ${f.bat.RBI}타점`, 60, y); y += 38; }
    if (f.pit.outs) { c.fillText(`${f.pit.W}승 ${f.pit.L}패 ${f.pit.SV}세이브  ERA ${f2(Sim.ERA(f.pit))}  ${f.pit.K}K`, 60, y); y += 38; }
    c.font = '800 20px sans-serif'; c.fillStyle = '#c4352b';
    const aw = f.awList.filter(awKeep).concat(f.ms.map(m => '통산 ' + m));
    let x = 60; y += 10;
    // 수상 도장: 아래 '상위 n%' 줄과 겹치지 않게 들어가는 줄까지만 그리고, 남은 건 '외 n개'로 줄인다
    const maxY = H - 170; let shown = 0;
    for (const a of aw) { const w = c.measureText(a).width + 24; if (x + w > W - 60) { if (y + 42 > maxY) break; x = 60; y += 42; } c.strokeStyle = '#c4352b'; c.lineWidth = 3; roundRect(c, x, y - 26, w, 36, 8); c.stroke(); c.fillText(a, x + 12, y); x += w + 10; shown++; }
    if (shown < aw.length) { const more = `외 ${aw.length - shown}개`; c.fillStyle = '#858a96'; if (x + c.measureText(more).width <= W - 60) c.fillText(more, x + 4, y); }
    const pct = benchPercentile(f.score);
    c.fillStyle = '#1b2233'; c.font = '800 26px sans-serif'; c.textAlign = 'center';
    if (pct != null) c.fillText(`전체 커리어 대비 상위 ${pct < 1 ? pct.toFixed(1) : Math.round(pct)}%`, W / 2, H - 120);
    c.fillStyle = '#858a96'; c.font = '600 18px sans-serif'; c.fillText('골글 들고 명전으로', W / 2, H - 70);
    cv.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${f.name}_커리어카드.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); });
  }
  // 12차: 야구카드 앞면(왼쪽)·뒷면(오른쪽)을 한 장의 이미지로 저장
  // 39차: 카드는 기록 데이터(cardData)로 그린다 → 은퇴 후 저장 데이터를 지워도 기록실에서 카드를 다시 볼 수 있다
  function cardData(st) {
    const me = st.me, f = st.final, v = Sim.view(st);
    // 65차: 이도류를 하다 그만뒀어도(twoWayChosen) 투수·타자 기록이 둘 다 있으면 카드 기록표·앞면 능력치 모두 양쪽
    const twNow = !!me.twoWay, tw = twNow || !!(me.twoWayChosen && f.pit && f.pit.outs > 0 && f.bat && f.bat.PA > 0);
    const isP = me.role === 'P' && !tw;
    // 55차: 이도류는 타자·투수 기록을 따로 (시즌 WAR도 타자분·투수분으로 나눠서)
    const tableOf = P => {
      const wk = tw ? (P ? 'warP' : 'warB') : 'war';
      const rows = st.hist.filter(h => h.war != null && (P ? h.pit && !h.pit.fut : h.bat && !h.bat.fut)).slice(-30).map(h => {
        const tm = String(h.team).slice(0, 5), w = h[wk] != null ? f1(h[wk]) : tw ? '-' : f1(h.war);
        // 62차: 카드 기록표 순서 — 투수: 연도·팀·ERA·경기·승·패·세이브·홀드·이닝·탈삼진·WAR / 타자: 연도·팀·경기·타율·타수·안타·홈런·타점·도루·출루율·OPS·WAR
        if (P) { const p = h.pit; return [String(h.year).slice(2), tm, p.outs ? f2(Sim.ERA(p)) : '-', p.G || 0, p.W || 0, p.L || 0, p.SV || 0, p.HLD || 0, ip(p), p.K || 0, w]; }
        const b = h.bat; return [String(h.year).slice(2), tm, b.G || 0, b.PA ? r3(Sim.AVG(b)) : '-', b.AB || 0, b.H || 0, b.HR || 0, b.RBI || 0, b.SB || 0, b.PA ? r3(Sim.OBP(b)) : '-', b.PA ? r3(Sim.OPS(b)) : '-', w];
      });
      const t = P ? f.pit : f.bat, tw2 = f1(tw ? (P ? f.warP : f.warB) : f.war);
      const total = P ? (t.outs ? ['통산', '', f2(Sim.ERA(t)), t.G, t.W, t.L, t.SV, t.HLD || 0, ip(t), t.K, tw2] : null)
        : (t.PA ? ['통산', '', t.G, r3(Sim.AVG(t)), t.AB, t.H, t.HR, t.RBI, t.SB, r3(Sim.OBP(t)), r3(Sim.OPS(t)), tw2] : null);
      return { rows, total };
    };
    const { rows, total } = tableOf(isP);
    const pt = tw ? tableOf(true) : null;
    const shown = me.shown || me.r;
    const mt = f.mainTeam || me.team;   // 52차: 가장 많이 뛴 팀·포지션
    return {
      name: me.name, num: me.num, avatar: me.avatar || 1, color: mt ? TEAMCOLOR(mt) : '#3d4a5c', team: f.mainTeamName || (me.team ? Sim.teamName(st, me.team) : ''),
      grade: v.grade, hof: f.hof && f.hof.in ? f.hof.year : null, ovr: Sim.disp(v.ovr), line: f.oneLine || '',
      info: `${f.mainPos ? mainPosText(f, me) : posText(me)} · ${handText(me)} · ${f.retireAge}세 은퇴 · 통산 WAR ${f1(f.war)}`,
      // 57차: 이도류는 앞면에 주 능력치/반대쪽 능력치를 한 줄에 함께 (막대 = 주, 세로선 = 반대쪽)
      stats: tw ? Sim.mainKeys(me).map((k, i) => { const o = Sim.oppKeys(me)[i]; return [Sim.LABEL[k], Sim.disp(shown[k]), Sim.LABEL[o], Sim.disp(shown[o])]; })
        : Sim.mainKeys(me).map(k => [Sim.LABEL[k], Sim.disp(shown[k])]),
      twMain: tw ? (me.role === 'P' ? '투구' : '타격') : undefined, year: st.year - 1, isP, rows, total, cv: 2,
      aw: sortAw(mergeAw((f.awList || []).filter(awKeep))), teams: (f.teams || []).join(' → ').slice(0, 44),   // 64차: 업적 12개 자르기 없앰 — 전부, 개인 수상부터
      troph: trophyList(f.awList || []),   // 64차: 우승 트로피 [종류, 횟수]
      ...(ensureRetNum(st) ? { retNum: { team: f.retNum.team, num: f.retNum.num } } : {}),   // 65차: 영구결번
      ...(pt ? { rowsP: pt.rows, totalP: pt.total } : {}),
    };
  }
  // 60차: 같은 업적은 연도를 모아 한 칸으로 — '2029 MVP', '2031 MVP' → '2029, 2031 MVP' (연속 연도는 2029~2031)
  //   이미 합쳐진 문자열은 '2029, ' 로 시작해 다시 건드리지 않는다 (예전 카드도 그대로 안전)
  // 64차: 카드 업적 순서 — 개인 수상(MVP·올해의 투수상·시리즈 MVP·골든글러브·신인왕·타이틀) → 리그 우승 → 국제대회 우승·메달 → 국제대회 개인상 → 그 밖
  const AW_RANK = [/^MVP$/, /올해의 투수상$/, /시리즈 MVP$/, /골든글러브$/, /신인왕$/, /왕$/, /시리즈 우승$/, /(우승|금메달|은메달|동메달|준우승)$/, /대회 MVP$/, /./];
  function sortAw(list) {
    const rank = s => { const k = s.replace(/ \(\d+회\)$/, '').replace(/^['\d][\d,~' ]* /, ''); const i = AW_RANK.findIndex(re => re.test(k)); return i < 0 ? AW_RANK.length : i; };
    return list.map((s, i) => [s, rank(s), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]);
  }
  function mergeAw(list) {
    const order = [], by = {};
    for (const a of list) {
      const m = /^(\d{4}) (.+)$/.exec(a);
      const key = m ? m[2] : '\u0000' + a;
      if (!by[key]) { by[key] = []; order.push(key); }
      if (m) by[key].push(+m[1]);
    }
    return order.map(k => {
      if (k[0] === '\u0000') return k.slice(1);
      const all = by[k], ys = [...new Set(all)].sort((a, b) => a - b), parts = [];
      for (let i = 0; i < ys.length;) {
        let j = i; while (j + 1 < ys.length && ys[j + 1] === ys[j] + 1) j++;
        parts.push(j - i >= 2 ? `${ys[i]}~${ys[j]}` : ys.slice(i, j + 1).join(', '));
        i = j + 1;
      }
      // 이도류가 한 해에 골든글러브 2개처럼 같은 해에 겹치면 총 횟수를 붙인다
      return `${parts.join(', ')} ${k}${all.length > ys.length ? ` (${all.length}회)` : ''}`;
    });
  }
  // ---------- 64차: 우승 트로피 진열장 (카드 앞면) ----------
  // 업적 목록('2036 한국시리즈 우승' 등)에서 리그 우승·국제대회 우승/메달만 골라 종류별 횟수로. 순서 = 위상 순
  const TROPHY = [
    ['WS', '월드시리즈', /월드시리즈 우승$/], ['JS', '재팬시리즈', /재팬시리즈 우승$/], ['KS', '한국시리즈', /한국시리즈 우승$/],
    ['WBC', 'WBC', /WBC 우승$/], ['P12', '프리미어12', /프리미어12 우승$/],
    ['OG', '올림픽 금', /올림픽 금메달$/], ['AG', '아시안게임 금', /아시안게임 금메달$/],   // 64차: 준우승·은·동은 기록에서 뺀다
  ];
  // 64차: 업적 목록에서 준우승·은메달·동메달을 뺀다 (예전 저장·예전 카드에 남아 있는 것도 화면에서 숨김)
  const awKeep = a => !/(준우승|은메달|동메달)( \(\d+회\))?$/.test(a);
  // 합쳐진 문자열('2029, 2031~2033 한국시리즈 우승', '… (3회)')의 횟수
  function awCount(s) {
    const m = /\((\d+)회\)$/.exec(s); if (m) return +m[1];
    const yrs = /^([\d,~ ]+) /.exec(s); if (!yrs) return 1;
    return yrs[1].split(',').reduce((n, p) => { const r = /(\d{4})\s*~\s*(\d{4})/.exec(p); return n + (r ? +r[2] - +r[1] + 1 : /\d{4}/.test(p) ? 1 : 0); }, 0) || 1;
  }
  function trophyList(aw) {
    const out = [];
    for (const [k, label, re] of TROPHY) { const n = (aw || []).filter(a => re.test(a)).reduce((s, a) => s + awCount(a), 0); if (n) out.push([k, n]); }
    return out;
  }
  // 트로피 한 개 그리기: (cx, by) = 가운데 아래, s = 높이. 실제 트로피를 본뜨지 않은 단순한 모양
  function drawTrophy(c, k, cx, by, s) {
    const u = s / 60, top = by - s;
    const G1 = '#f2c94c', G2 = '#b8860b', SV = '#cfd6df', SV2 = '#8d96a3', BR = '#cd7f32', BR2 = '#8a5222';
    const base = (col, w, h) => { c.fillStyle = col; roundRect(c, cx - w / 2 * u, by - h * u, w * u, h * u, 3 * u); c.fill(); };
    const cup = (body, dark, plate, tall) => {
      base(plate, 34, 9); c.fillStyle = dark; c.fillRect(cx - 9 * u, by - 13 * u, 18 * u, 5 * u);
      c.fillStyle = body; c.fillRect(cx - 3 * u, by - (tall ? 26 : 22) * u, 6 * u, (tall ? 14 : 10) * u);
      const bw = tall ? 15 : 21, bt = top + (tall ? 4 : 8) * u, bb = by - (tall ? 26 : 22) * u;
      c.beginPath(); c.moveTo(cx - bw * u, bt); c.lineTo(cx + bw * u, bt); c.quadraticCurveTo(cx + bw * u, bb, cx, bb); c.quadraticCurveTo(cx - bw * u, bb, cx - bw * u, bt); c.fill();
      c.strokeStyle = body; c.lineWidth = 3.5 * u;
      c.beginPath(); c.arc(cx - bw * u, bt + 9 * u, 7 * u, Math.PI * 0.5, Math.PI * 1.5); c.stroke();
      c.beginPath(); c.arc(cx + bw * u, bt + 9 * u, 7 * u, -Math.PI * 0.5, Math.PI * 0.5); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(cx - (bw - 5) * u, bt + 3 * u, 3 * u, 12 * u);
    };
    const medal = (face, rim, rib1, rib2) => {
      c.fillStyle = rib1; c.beginPath(); c.moveTo(cx - 14 * u, top); c.lineTo(cx - 4 * u, top); c.lineTo(cx + 4 * u, by - 30 * u); c.lineTo(cx - 4 * u, by - 30 * u); c.fill();
      c.fillStyle = rib2; c.beginPath(); c.moveTo(cx + 14 * u, top); c.lineTo(cx + 4 * u, top); c.lineTo(cx - 4 * u, by - 30 * u); c.lineTo(cx + 4 * u, by - 30 * u); c.fill();
      c.fillStyle = rim; c.beginPath(); c.arc(cx, by - 17 * u, 17 * u, 0, Math.PI * 2); c.fill();
      c.fillStyle = face; c.beginPath(); c.arc(cx, by - 17 * u, 13 * u, 0, Math.PI * 2); c.fill();
      c.fillStyle = rim; star(cx, by - 17 * u, 7 * u);
    };
    const star = (x, y, r) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); };
    if (k === 'KS') cup(G1, G2, '#8b1e1e', false);
    else if (k === 'JS') cup(G1, G2, '#1f3a68', true);
    else if (k === 'WS') {
      // 깃발 고리: 기둥 위에 작은 삼각 깃발들이 둥글게
      base('#3d4a5c', 32, 9); c.fillStyle = SV2; c.fillRect(cx - 9 * u, by - 14 * u, 18 * u, 5 * u);
      c.fillStyle = G2; c.fillRect(cx - 2.5 * u, by - 32 * u, 5 * u, 18 * u);
      const cy = by - 32 * u, rx = 17 * u, ry = 5 * u;
      // 뒤쪽 깃발 → 고리 → 앞쪽 깃발 순서로 그려 입체감
      const flags = Array.from({ length: 8 }, (_, i) => -Math.PI / 2 + i * Math.PI / 4);
      const flag = a => { const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry; c.fillStyle = SV2; c.fillRect(x - 0.8 * u, y - 18 * u, 1.6 * u, 18 * u); c.fillStyle = Math.sin(a) > 0 ? G1 : '#d9b23a'; c.beginPath(); c.moveTo(x, y - 18 * u); c.lineTo(x + 8 * u, y - 14.5 * u); c.lineTo(x, y - 11 * u); c.fill(); };
      flags.filter(a => Math.sin(a) <= 0).forEach(flag);
      c.fillStyle = G2; c.beginPath(); c.ellipse(cx, cy, rx + 2 * u, ry + 2 * u, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = G1; c.beginPath(); c.ellipse(cx, cy - 1 * u, rx, ry, 0, 0, Math.PI * 2); c.fill();
      flags.filter(a => Math.sin(a) > 0).forEach(flag);
    } else if (k === 'WBC' || k === 'WBC2') {
      // 준우승은 은색 지구본
      const g1 = k === 'WBC' ? G1 : SV, g2 = k === 'WBC' ? G2 : SV2;
      base('#2b2b2b', 30, 9); c.fillStyle = SV2; c.fillRect(cx - 7 * u, by - 18 * u, 14 * u, 9 * u);
      const r = 17 * u, cy = by - 35 * u;
      c.fillStyle = g1; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
      c.strokeStyle = g2; c.lineWidth = 1.8 * u;
      c.beginPath(); c.ellipse(cx, cy, r * 0.45, r, 0, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(cx - r, cy); c.lineTo(cx + r, cy); c.stroke();
      c.beginPath(); c.ellipse(cx, cy, r, r * 0.4, 0, 0, Math.PI * 2); c.stroke();
    } else if (k === 'P12' || k === 'P122') {
      base('#1f3a68', 32, 9); c.fillStyle = SV; c.fillRect(cx - 9 * u, by - 22 * u, 18 * u, 13 * u);
      c.fillStyle = k === 'P12' ? G1 : SV; star(cx, by - 40 * u, 19 * u); c.fillStyle = k === 'P12' ? G2 : SV2; star(cx, by - 40 * u, 8 * u);   // 준우승은 은색 별
    } else if (k === 'OG') medal(G1, G2, '#1f3a68', '#c4352b');
    else if (k === 'OS') medal(SV, SV2, '#1f3a68', '#c4352b');
    else if (k === 'OB') medal('#e3a06b', BR2, '#1f3a68', '#c4352b');
    else if (k === 'AG') medal(G1, G2, '#2e7d4f', '#f2f2f2');
    else if (k === 'AS') medal(SV, SV2, '#2e7d4f', '#f2f2f2');
    else if (k === 'AB') medal('#e3a06b', BR, '#2e7d4f', '#f2f2f2');
  }
  // 진열장: (x, y, w, h) 상자 안에 트로피 + 이름 + 횟수
  function drawShelf(c, list, x, y, w, h) {
    list = (list || []).filter(t => TROPHY.some(x => x[0] === t[0]));   // 64차: 없앤 종류(준우승·은·동)는 빼고 그린다
    c.fillStyle = '#f1e9d8'; roundRect(c, x, y, w, h, 12); c.fill();
    c.fillStyle = '#d9cdb3'; c.fillRect(x + 10, y + h - 40, w - 20, 3);
    if (!list.length) { c.fillStyle = '#a39a88'; c.font = '700 17px sans-serif'; c.textAlign = 'center'; c.fillText('우승 기록 없음', x + w / 2, y + h / 2 + 6); c.textAlign = 'left'; return; }
    const n = list.length, slot = w / n, s = Math.min(58, h - 50, slot * 0.7);
    const nameOf = k => TROPHY.find(t => t[0] === k)[1];
    list.forEach(([k, cnt], i) => {
      const cx = x + slot * (i + 0.5);
      drawTrophy(c, k, cx, y + h - 42, s);
      c.textAlign = 'center';
      let fs = Math.min(14, Math.max(10, slot / 6.2)); c.font = `800 ${fs}px sans-serif`;
      const nm = nameOf(k);
      while (fs > 9 && c.measureText(nm).width > slot - 4) { fs -= 0.5; c.font = `800 ${fs}px sans-serif`; }
      c.fillStyle = '#4a5163'; c.fillText(nm, cx, y + h - 22);
      c.fillStyle = '#c4352b'; c.font = `900 ${Math.min(15, Math.max(11, slot / 5.5))}px sans-serif`; c.fillText(`${cnt}회`, cx, y + h - 6);
    });
    c.textAlign = 'left';
  }
  function drawCard(d) {
    const three = Array.isArray(d.rowsP);   // 55차: 이도류는 앞면 + 타자 기록 + 투수 기록 3장
    const CW = 600, CH = 900, G = 40, W = CW * (three ? 3 : 2) + G * (three ? 4 : 3), H = CH + G * 2;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const color = d.color, isHof = d.hof != null;
    const gradC = isHof ? '#d4a52f' : ({ bronze: '#a8693a', silver: '#8d96a3', gold: '#d4a52f', legend: '#7b2ff7' }[d.grade] || '#8d96a3');
    c.fillStyle = '#efe8da'; c.fillRect(0, 0, W, H);
    const frame = x => { c.fillStyle = gradC; roundRect(c, x, G, CW, CH, 28); c.fill(); c.fillStyle = '#fbf7ee'; roundRect(c, x + 14, G + 14, CW - 28, CH - 28, 20); c.fill(); };
    // ---- 앞면 ----
    const X = G; frame(X);
    // 64차: 프로필(팀 색 영역)을 430 → 320으로 줄이고, 그 자리에 우승 트로피 진열장
    c.save(); roundRect(c, X + 14, G + 14, CW - 28, 320, 20); c.clip(); c.fillStyle = cardBg(color); c.fillRect(X + 14, G + 14, CW - 28, 320); c.restore();
    const av = document.createElement('canvas'); drawAvatar(av, d.avatar, color);
    c.imageSmoothingEnabled = false; c.drawImage(av, X + CW / 2 - 115, G + 104, 230, 230);
    c.fillStyle = '#fff'; c.textAlign = 'right'; c.font = '900 72px sans-serif'; c.fillText(String(d.ovr), X + CW - 44, G + 100);
    c.font = '800 20px sans-serif'; c.fillText('OVR', X + CW - 44, G + 126);
    c.textAlign = 'left'; c.font = '900 22px sans-serif'; c.fillText(d.team, X + 44, G + 64);
    if (isHof) {
      // 명예의 전당: 금색 리본 + 배지
      const gr = c.createLinearGradient(X + 14, 0, X + CW - 14, 0); gr.addColorStop(0, 'rgba(245,215,110,0)'); gr.addColorStop(0.15, '#f5d76e'); gr.addColorStop(0.5, '#ffe9a6'); gr.addColorStop(0.85, '#f5d76e'); gr.addColorStop(1, 'rgba(245,215,110,0)');
      c.fillStyle = gr; c.fillRect(X + 14, G + 136, CW - 28, 40); c.fillStyle = '#3b2a05'; c.font = '900 22px sans-serif'; c.textAlign = 'center'; c.fillText('★ 명예의 전당 헌액자 · ' + d.hof + ' ★', X + CW / 2, G + 164); c.textAlign = 'left';
      c.fillStyle = '#d4a52f'; roundRect(c, X + 44, G + 286, 190, 34, 8); c.fill(); c.fillStyle = '#3b2a05'; c.font = '900 18px sans-serif'; c.fillText('HALL OF FAME', X + 58, G + 310);
      if (d.retNum) {   // 65차: 영구결번 — 오른쪽 아래 남색 패
        const t = `영구결번 #${d.retNum.num}`; c.font = '900 18px sans-serif'; const tw = c.measureText(t).width + 28;
        c.fillStyle = '#1f2d55'; roundRect(c, X + CW - 44 - tw, G + 286, tw, 34, 8); c.fill(); c.strokeStyle = '#f5d76e'; c.lineWidth = 2; c.stroke();
        c.fillStyle = '#f5d76e'; c.textAlign = 'right'; c.fillText(t, X + CW - 58, G + 310); c.textAlign = 'left';
      }
    } else { c.fillStyle = gradC; roundRect(c, X + 44, G + 286, 130, 34, 8); c.fill(); c.fillStyle = '#fff'; c.font = '900 18px sans-serif'; c.fillText({ bronze: 'BRONZE', silver: 'SILVER', gold: 'GOLD', legend: 'LEGEND' }[d.grade] || '', X + 58, G + 310); }
    c.fillStyle = '#c4352b'; c.font = '900 46px sans-serif'; c.fillText(String(d.num), X + 44, G + 392);
    c.fillStyle = '#1b2233'; c.font = '900 44px sans-serif'; c.fillText(d.name, X + 44 + c.measureText(String(d.num)).width + 60, G + 392);
    c.font = '600 19px sans-serif'; c.fillStyle = '#4a5163';
    c.fillText(d.info, X + 44, G + 426);
    // 우승 트로피 (예전에 저장된 카드는 업적 목록에서 다시 센다)
    drawShelf(c, Array.isArray(d.troph) ? d.troph : trophyList(d.aw), X + 36, G + 442, CW - 72, 128);
    const pair = d.stats.length && d.stats[0].length >= 4;
    if (pair) {
      // 범례: 막대 = 주 능력, 세로선 = 반대쪽 능력
      const main = d.twMain || '주', opp = main === '투구' ? '타격' : '투구';
      c.textAlign = 'right'; c.font = '700 15px sans-serif'; c.fillStyle = '#858a96';
      const lx = X + CW - 44; c.fillText(`막대 ${main} · 선 ${opp}`, lx, G + 584); c.textAlign = 'left';
    }
    d.stats.forEach(([label, val, label2, val2], i) => {
      const y = G + 600 + i * 42;
      if (label2 != null) {
        c.fillStyle = '#4a5163'; c.font = '700 18px sans-serif'; c.fillText(`${label}/${label2}`, X + 44, y + 15);
        const bx = X + 196, bw = 250;
        c.fillStyle = '#e6dfd0'; roundRect(c, bx, y, bw, 16, 8); c.fill();
        c.fillStyle = val >= 80 ? '#c4352b' : '#1f3a68'; roundRect(c, bx, y, Math.max(16, bw * val / 100), 16, 8); c.fill();
        const lxx = bx + Math.min(bw - 2, Math.max(2, bw * val2 / 100));
        c.fillStyle = '#fbf7ee'; c.fillRect(lxx - 3.5, y - 7, 7, 30);
        c.fillStyle = '#e0a526'; c.fillRect(lxx - 2, y - 6, 4, 28);
        c.fillStyle = '#1b2233'; c.font = '900 20px sans-serif'; c.textAlign = 'right'; c.fillText(`${val}/${val2}`, X + CW - 44, y + 17); c.textAlign = 'left';
        return;
      }
      c.fillStyle = '#4a5163'; c.font = '700 20px sans-serif'; c.fillText(label, X + 44, y + 16);
      c.fillStyle = '#e6dfd0'; roundRect(c, X + 140, y, 340, 16, 8); c.fill();
      c.fillStyle = val >= 80 ? '#c4352b' : '#1f3a68'; roundRect(c, X + 140, y, Math.max(16, 340 * val / 100), 16, 8); c.fill();
      c.fillStyle = '#1b2233'; c.font = '900 22px sans-serif'; c.textAlign = 'right'; c.fillText(String(val), X + CW - 44, y + 17); c.textAlign = 'left';
    });
    // 55차: 맨 아래칸에 한줄평 (예전 'FINAL · 게임 이름' 자리). 길면 글자를 줄이고, 그래도 길면 두 줄로
    if (d.line) {
      const txt = `“${String(d.line)}”`, maxW = CW - 88;
      c.fillStyle = '#4a5163';
      let fs = 19; c.font = `italic 700 ${fs}px sans-serif`;
      while (fs > 15 && c.measureText(txt).width > maxW) { fs--; c.font = `italic 700 ${fs}px sans-serif`; }
      if (c.measureText(txt).width <= maxW) c.fillText(txt, X + 44, G + CH - 38);
      else {
        let cut = Math.ceil(txt.length / 2); const sp = txt.lastIndexOf(' ', cut); if (sp > 6) cut = sp;
        c.fillText(txt.slice(0, cut).trim(), X + 44, G + CH - 60); c.fillText(txt.slice(cut).trim(), X + 44, G + CH - 36);
      }
    }
    // ---- 뒷면 (이도류: 타자 기록, 투수 기록 두 장) ----
    // 64차: 업적은 자르지 않고 전부 — 다 들어가도록 기록표 줄 간격(lh)과 업적 글씨(fs)를 줄여 가며 맞춘다.
    //   그래도 넘치면 이도류는 투수 기록 뒷면에 이어서, 아니면 마지막 칸에 '외 N개'
    // 64차: 뒷면에는 개인 수상만 — 리그 우승·국제대회 우승/메달/준우승은 앞면 트로피로 간다.
    //   이도류는 타자 수상은 타자 뒷면, 투수 수상은 투수 뒷면, 둘 다 해당하는 상(MVP·신인왕·대회 MVP 등)은 주 포지션 쪽
    const bare = a => a.replace(/ \(\d+회\)$/, '');
    const isChamp = a => /(우승|금메달|은메달|동메달)$/.test(bare(a));
    const isPitAw = a => /(올해의 투수상|다승왕|평균자책점왕|세이브왕|탈삼진왕|투수 골든글러브|대회 탈삼진 1위)$/.test(bare(a));
    const isBatAw = a => !isPitAw(a) && /(타격왕|홈런왕|타점왕|도루왕|안타왕|골든글러브|대회 홈런 1위)$/.test(bare(a));
    const TRK = '특성 ', awAll = (d.traits || []).map(t => TRK + t).concat(mergeAw((d.aw || []).filter(awKeep)).filter(a => !isChamp(a)));   // 특성: 인생모드 카드만
    const mainPit = d.twMain === '투구';
    const awBat = three ? awAll.filter(a => isBatAw(a) || (!isPitAw(a) && !mainPit)) : awAll;
    const awPit = three ? awAll.filter(a => isPitAw(a) || (!isBatAw(a) && mainPit)) : [];
    const chipLayout = (list, BX, y0, fs, short) => {
      c.font = `800 ${fs}px sans-serif`;
      const pad = Math.round(fs * 0.6), ch = Math.round(fs * 1.75), step = ch + 6, out = [];
      let ax = BX + 40, y = y0;
      for (let a of list) {
        if (short || c.measureText(a).width + pad * 2 > CW - 80) a = a.replace(/\b(19|20)(\d\d)\b/g, "'$2");   // '29~'31 처럼 줄여 쓴다
        const w = Math.min(CW - 80, c.measureText(a).width + pad * 2);
        if (ax + w > BX + CW - 40) { ax = BX + 40; y += step; }
        out.push({ a, x: ax, y, w, ch, pad }); ax += w + 8;
      }
      return out;
    };
    const back = (BX, isP, rows, total, title, awList) => {
      frame(BX);
      c.textAlign = 'left';
      c.fillStyle = '#1b2233'; c.font = '900 30px sans-serif'; c.fillText(`${d.name}  #${d.num}`, BX + 40, G + 76);
      c.font = '600 18px sans-serif'; c.fillStyle = '#4a5163'; c.fillText(title, BX + 40, G + 106);
      c.fillStyle = '#1b2233'; c.fillRect(BX + 40, G + 118, CW - 80, 3);
      // 62차(cv 2): 한글 머리글 · 요청 순서. 예전에 저장된 카드(cv 없음)는 예전 칸 순서 그대로 그린다
      const v2 = d.cv >= 2;
      const cols = v2 ? (isP ? ['연도', '팀', 'ERA', '경기', '승', '패', '세이브', '홀드', '이닝', '탈삼진', 'WAR'] : ['연도', '팀', '경기', '타율', '타수', '안타', '홈런', '타점', '도루', '출루율', 'OPS', 'WAR'])
        : isP ? ['연도', '팀', '경기', '승', '패', '세이브', '이닝', 'ERA', '탈삼진', 'WAR'] : ['연도', '팀', '경기', '타율', '홈런', '타점', '도루', 'OPS', 'WAR'];
      const cx = v2 ? (isP ? [0, 36, 118, 166, 204, 236, 268, 316, 356, 408, 462] : [0, 32, 100, 146, 186, 232, 276, 310, 352, 386, 432, 478])
        : isP ? [0, 44, 150, 196, 236, 276, 322, 386, 446, 500] : [0, 44, 160, 214, 278, 322, 372, 418, 494];
      const nR = rows && rows.length ? rows.length : 1, limit = G + CH - 62;
      // 업적이 다 들어가는 가장 큰 (줄 간격, 글씨) 조합을 찾는다
      let lh = 22, chips = [], afs = 17;
      if (awList && awList.length) {
        let best = null;
        search: for (const L of [22, 20, 18, 16]) for (const f of [17, 16, 15, 14, 13, 12, 11]) for (const sh of [false, true]) {
          const y0 = G + 180 + nR * L + 14 + (f >= 15 ? 40 : 32), lay = chipLayout(awList, BX, y0, f, sh);
          if (lay[lay.length - 1].y + 8 <= limit) { best = { L, f, lay }; break search; }
        }
        if (!best) { const L = 16, f = 11; best = { L, f, lay: chipLayout(awList, BX, G + 180 + nR * L + 14 + 32, f, true) }; }
        lh = best.L; afs = best.f; chips = best.lay;
      }
      const fs0 = v2 ? (isP ? 14 : 13) : 16;   // 타자는 칸이 12개라 한 단계 작게 (통산 4자리 숫자끼리 붙지 않게)
      const fs = Math.min(fs0, lh - 5);
      const line = (vals, y, bold, head) => { c.font = `${bold ? 800 : 600} ${head && v2 ? 13 : fs}px sans-serif`; vals.forEach((t, i) => c.fillText(String(t), BX + 44 + cx[i], y)); };
      c.fillStyle = '#858a96'; line(cols, G + 150, true, true);
      let y = G + 180;
      c.fillStyle = '#1b2233';
      for (const r of rows || []) { line(r, y); y += lh; }
      if (!rows || !rows.length) { c.font = '600 18px sans-serif'; c.fillText(d.none || '1군 기록 없음', BX + 44, y); y += lh; }
      c.fillStyle = '#1b2233'; c.fillRect(BX + 40, y - 12, CW - 80, 2); y += 14;
      if (total) line(total, y, true);
      // 업적 칩: 넘치는 것은 다음 장으로 넘긴다
      const shown = chips.filter(k => k.y + 8 <= limit), rest = (awList || []).slice(shown.length);
      c.font = `800 ${afs}px sans-serif`; c.fillStyle = '#c4352b'; c.strokeStyle = '#c4352b'; c.lineWidth = 2;
      for (const k of shown) { c.fillStyle = c.strokeStyle = k.a.indexOf(TRK) === 0 ? '#1f3a68' : '#c4352b'; roundRect(c, k.x, k.y - Math.round(afs * 1.3), k.w, k.ch, 7); c.stroke(); c.fillText(k.a, k.x + k.pad, k.y); }
      c.fillStyle = '#858a96'; c.font = '600 16px sans-serif'; c.fillText(d.teams || '', BX + 40, G + CH - 36);
      return rest;
    };
    const more = (BX, rest) => { if (rest.length) { c.fillStyle = '#c4352b'; c.font = '800 13px sans-serif'; c.textAlign = 'right'; c.fillText(`외 ${rest.length}개`, BX + CW - 40, G + CH - 36); c.textAlign = 'left'; } };
    if (three) {
      more(G * 2 + CW, back(G * 2 + CW, false, d.rows, d.total, '타자 기록 (1군)', awBat));
      more(G * 3 + CW * 2, back(G * 3 + CW * 2, true, d.rowsP, d.totalP, '투수 기록 (1군)', awPit));
    } else more(G * 2 + CW, back(G * 2 + CW, d.isP, d.rows, d.total, d.title || '연도별 기록 (1군)', awAll));
    return cv;
  }
  function cardImage(d) {
    d = d || cardData(App.st);
    drawCard(d).toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${d.name}_야구카드.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); });
  }
  function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

  // ================================================================
  // 렌더 & 이벤트
  // ================================================================
  function render() {
    let html;
    if (App.view === 'home') html = viewHome();
    else if (App.view === 'create') html = viewCreate();
    else if (App.view === 'main') html = viewMain();
    else if (App.view === 'result') html = viewResult();
    else if (App.view === 'loading') html = viewLoading();
    else if (App.view === 'camp') html = viewCamp();
    else if (App.view === 'campload') html = viewCampLoad();
    else if (App.view === 'regular') html = viewRegular();
    else if (App.view === 'post') html = viewPost();
    else if (App.view === 'intl') html = viewIntl();
    else if (App.view === 'cdraft' && App.cd) html = viewCDraft();
    else if (App.view === 'retire') html = viewRetire();
    else if (App.view === 'guide') html = viewGuide();
    else if (App.view === 'notice') html = viewNotice();
    else if (App.view === 'patch') html = viewPatch();
    else if (App.view === 'mgrs') html = viewMgrs();
    else if (App.view === 'lineup') html = viewLineup();
    else if (App.view === 'records') html = viewRecords();
    else if (/^x-/.test(App.view) && window.ModesUI) html = ModesUI.view(App.view);   // 확장 모드 (modes-ui.js)
    else if (/^l-/.test(App.view) && window.Life) html = Life.view(App.view);   // 인생모드 (life.js)
    else { App.view = 'home'; html = viewHome(); }
    $app.innerHTML = html;
    if (/^x-/.test(App.view) && window.ModesUI) ModesUI.after();
    if (App.view === 'x-league' && window.Mgr) Mgr.after();   // 감독 모드: 선수 이름 누르기
    if (App.view === 'create') afterCreate();
    if (App.view === 'home') { startHero(); drawPodium(); }
    if (App.view === 'lineup' || App.view === 'records') drawPodium();
    if (App.view === 'main' || App.view === 'retire') afterCard();
    if (App.view === 'main') maybePostPop();   // 68차
    // 59차: 우승 애니메이션이 떠 있는 동안 같은 화면이 다시 그려져도(국제대회 마지막 경기 0.8초 뒤 등) 지우지 않는다 — '계속'을 눌러야 닫힘
    const troOpen = App.troView && App.troView === App.view && $modal.querySelector('.tro-overlay');
    if (App.troView && App.troView !== App.view) App.troView = null;
    if (App.view !== 'main' && !troOpen) $modal.innerHTML = '';
    if (/^l-/.test(App.view) && window.Life) Life.after();   // 인생모드: 시상 애니메이션은 모달을 지운 뒤에 띄운다
    if (App.view === 'home' && App.noticePop) noticeModal();   // 51차: 홈이 다시 그려져도 공지 팝업 유지
    if (!troOpen && (App.view === 'post' || App.view === 'result' || App.view === 'intl')) maybeTrophy();
    if (App.view === 'retire' && App.st && App.st.final && !Bye.on()) retireShow();
  }
  // 진행 단계 수 — 이번 업데이트 이후 만든 선수만, 단계마다 한 번씩
  function milestones(st) {
    const me = st.me, m = me && me.flags && me.flags.ms;
    if (!m) return;
    const n = st.hist.length, hit = {
      pro: !!me.draft, debut: me.debut != null, starter: !!me.everStarter,
      s3: n >= 3, s6: n >= 6, s10: n >= 10, s15: n >= 15,
    };
    for (const k in hit) if (hit[k] && !m[k]) { m[k] = 1; bump('m_' + k); }
  }
  function goAfterSeason() {
    const st = App.st;
    milestones(st);
    if (st.done) { App.view = 'retire'; App.flipped = false; recordRetire(); render(); window.scrollTo(0, 0); return; }
    App.view = 'main'; render(); window.scrollTo(0, 0);
    if (st.pending.length) showEvent();
  }
  // ================================================================
  // 75차: 윈터캠프 — 프로 시즌 시작 전 한 번. 능력치 하나를 골라 훈련 → 픽셀 훈련 로딩 → 결과 → 시즌 시작
  // ================================================================
  const CAMP_TIP = { con: '배팅 티에 공을 올려 놓고 하루 천 번 스윙', pow: '웨이트장에서 바벨과 씨름', eye: '피칭머신 공을 끝까지 보고 거르기', spd: '스타트 대시와 베이스 러닝 반복', def: '펑고 수백 개 받기', arm: '외야 끝까지 롱토스', vel: '하체 밸런스를 잡고 전력 투구', ctl: '과녁 한가운데만 노리는 제구 훈련', stf: '포수 미트가 울리도록 묵직하게', brk: '그립을 바꿔 가며 변화구 연마', sta: '줄넘기와 장거리 러닝', men: '명상과 루틴 만들기' };
  function viewCamp() {
    const st = App.st, me = st.me, C = App.camp || (App.camp = { k: null, res: null });
    if (C.res) {
      const r = C.res, d = r.after - r.before;
      const failTxt = r.why === 'cap' ? '이미 한계에 가까웠다. 감각을 지킨 것으로 만족한다.' : r.why === 'age' ? ['몸이 예전처럼 따라 주지 않았다. 변화 없음.', '회복이 더뎌 훈련량을 다 채우지 못했다. 변화 없음.'][r.before % 2] : ['열심히 했지만 아직 몸에 붙지 않았다. 변화 없음.', '감은 왔는데 결과로 이어지지 않았다. 변화 없음.', '잔부상 때문에 훈련을 몇 번 거르고 말았다. 변화 없음.'][r.before % 3];
      return `<div class="topbar"><span class="title">윈터캠프</span></div>
        <div class="panel reveal camp-res"><div class="tiny muted">${st.year} 윈터캠프 결과 · ${d > 0 ? '<b style="color:var(--green, #2e6b46)">훈련 성공</b>' : '<b>훈련 실패</b>'}</div>
          <div class="camp-big">${esc(r.label)} <span class="num">${r.before}</span> → <b class="num">${r.after}</b> ${d > 0 ? `<i class="dv up">▲${d}</i>` : '<span class="tiny muted">변화 없음</span>'}</div>
          <div class="small muted">${d > 1 ? '캠프 MVP급 성과. 몸이 확실히 달라졌다.' : d > 0 ? '조금이지만 확실히 늘었다.' : failTxt}</div></div>
        <div class="dock"><div class="in"><button class="btn go block" data-act="camp-done">확인</button></div></div>`;
    }
    const keys = Sim.campKeys(st);
    const CB = Sim.BAL.camp, btn = k => { const left = Sim.campLeft(st, k); return `<button class="camp-key ${C.k === k ? 'on' : ''}" data-act="camp-pick" data-v="${k}" ${left > 0 ? '' : 'disabled style="opacity:.45"'}><span>${esc(Sim.LABEL[k])} <i class="tiny muted" style="font-style:normal">+${CB.keyMax - left}/${CB.keyMax}</i></span><b class="num">${Sim.disp(me.r[k])}</b></button>`; };
    return `<div class="topbar"><span class="title">윈터캠프</span><span class="spacer"></span><span class="tiny muted">${st.year} 시즌 개막 전</span></div>
      <div class="panel reveal"><h3>집중 훈련할 능력치를 하나 고르자</h3>
        <div class="small muted" style="margin-bottom:10px">한 시즌에 한 번, 고른 능력치 하나만 훈련한다. 성공하면 조금 오르고, 실패하면 그대로다. 윈터캠프는 ${CB.maxAge}세까지만 열리고, 능력치 하나당 모두 합쳐 +${CB.keyMax}까지만 오른다.</div>
        <div class="small" style="margin-bottom:10px">${me.age}세 · 훈련 성공 가능성 <b>${(p => p >= 0.9 ? '매우 높음' : p >= 0.75 ? '높음' : p >= 0.55 ? '보통' : p >= 0.4 ? '조금 낮음' : '낮음')(Sim.campChance(st))}</b></div>
        <div class="camp-keys">${keys.map(btn).join('')}</div>
        ${C.k ? `<div class="small" style="margin-top:10px">🏋️ ${esc(CAMP_TIP[C.k] || '')}</div>` : ''}</div>
      <div class="dock"><div class="in"><button class="btn go block" data-act="camp-go" ${C.k ? '' : 'disabled'}>${C.k ? `${esc(Sim.LABEL[C.k])} 훈련 시작` : '능력치를 고르세요'}</button></div></div>`;
  }
  function campGo() {
    const st = App.st, C = App.camp; if (!C || !C.k || C.res) return;
    const r = Sim.doCamp(st, C.k); if (!r) { App.view = 'main'; render(); return; }
    save();
    App.campLoad = { k: C.k, label: r.label, p: 0 };
    App.view = 'campload'; render(); window.scrollTo(0, 0);
    const cv = document.querySelector('.camp-cv'), ctx = cv && cv.getContext('2d');
    const me = st.me, color = TEAMCOLOR(me.team);
    let s = ((me.avatar || 1) * 9301 + 49297) % 233280; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    const skin = ['#f1c9a5', '#e0ac85', '#c98e64', '#a86f4c'][Math.floor(rnd() * 4)];
    const msgs = ['캠프 입소', '몸 풀기', `${r.label} 집중 훈련`, `${r.label} 집중 훈련`, '연습경기 점검', '캠프 마무리'];
    const dur = 1000, t0 = performance.now();
    const tick = now => {
      if (App.view !== 'campload') return;
      const p = Math.max(0, Math.min(1, (now - t0) / dur));
      if (ctx) drawCamp(ctx, C.k, (now - t0) / 1000, { color, skin });
      const bar = document.querySelector('.ld-bar span'), msg = document.querySelector('.ld-msg');
      if (bar) bar.style.width = Math.round(p * 100) + '%';
      if (msg) msg.textContent = msgs[Math.min(msgs.length - 1, Math.floor(p * msgs.length))] + '…';
      if (p >= 1) { setTimeout(() => { C.res = r; App.view = 'camp'; render(); window.scrollTo(0, 0); }, 300); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  function viewCampLoad() {
    const L = App.campLoad;
    return `<div class="loading-screen camp-load">
      <div class="ld-year num">${App.st.year}</div>
      <div class="ld-sub">윈터캠프 · ${esc(L.label)} 훈련 중</div>
      <canvas class="camp-cv" width="120" height="68"></canvas>
      <div class="ld-bar"><span style="width:0%"></span></div>
      <div class="ld-msg">캠프 입소…</div>
    </div>`;
  }
  // 픽셀 훈련 장면 (능력치마다 다르게). 120×68 픽셀, t = 초
  function drawCamp(ctx, k, t, col) {
    const W = 120, H = 68, GY = 54;
    const rect = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
    const line = (x0, y0, x1, y1, c, w) => { x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1); const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy; for (let i = 0; i < 80; i++) { rect(x0, y0, w || 1, w || 1, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } } };
    const pol = (x, y, a, l) => [x + Math.cos(a) * l, y + Math.sin(a) * l];
    const WH = '#f4f1ea', SK = col.skin, TC = col.color, DK = '#1b1b1b', BALL = '#ffffff', BR = '#7a4a2a';
    // 배경: 하늘 · 먼 산 · 잔디 · 흙
    rect(0, 0, W, H, '#7fb6e6'); rect(0, 30, W, 6, '#a9cfee');
    for (let x = 0; x < W; x += 2) { const h = 6 + Math.round(4 * Math.sin(x * 0.09) + 2 * Math.sin(x * 0.23)); rect(x, 38 - h, 2, h, '#6c8fb4'); }
    rect(0, 38, W, 16, '#4fa35f'); for (let x = 0; x < W; x += 8) rect(x, 38, 4, 16, '#479a57');
    rect(0, GY, W, H - GY, '#c9915a'); rect(0, GY, W, 1, '#b07a48');
    rect(8, 8, 6, 6, '#fff3c4'); rect(7, 9, 8, 4, '#fff3c4');   // 해
    // 사람: (x, 발 y) 기준. o = { a1, a2 팔 각도(라디안, 0=오른쪽), l1, l2 다리 오프셋, dy 몸 내림, sit }
    const person = (x, y, o) => {
      const dy = o.dy || 0, top = y - 16 + dy;
      if (o.sit) { rect(x - 3, y - 2, 10, 2, '#3d4a5c'); }
      else { line(x + 1, top + 11, x + 1 + (o.l1 || 0), y - 1, '#3d4a5c', 2); line(x + 2, top + 11, x + 2 + (o.l2 || 0), y - 1, '#3d4a5c', 2); }
      rect(x, top + 5, 4, 6, WH); rect(x, top + 9, 4, 1, TC);   // 몸 · 벨트
      rect(x, top, 4, 4, SK); rect(x - 1, top - 1, 5, 2, TC); rect(x + 3, top, 3, 1, TC);   // 얼굴 · 모자 · 챙
      if (!o.closed) rect(x + 2, top + 1, 1, 1, DK); else rect(x + 2, top + 2, 2, 1, DK);
      const sh = [x + 2, top + 6];
      const h1 = pol(sh[0], sh[1], o.a1 == null ? 1.9 : o.a1, 5), h2 = pol(sh[0], sh[1], o.a2 == null ? 1.3 : o.a2, 5);
      line(sh[0], sh[1], h1[0], h1[1], SK); line(sh[0], sh[1], h2[0], h2[1], SK);
      return { h1, h2, top };
    };
    const X = 44, ph = n => (t * n) % 1;
    switch (k) {
      case 'con': {   // 배팅 티: 스윙 → 라인드라이브
        const p = ph(1.2), sw = p < 0.35 ? -2.6 + p / 0.35 * 3.4 : 0.8;
        rect(X + 11, GY - 7, 1, 7, '#3d4a5c');
        const P = person(X, GY, { a1: sw - 0.3, a2: sw, l1: -2, l2: 3 });
        const e = pol(P.h2[0], P.h2[1], sw - 0.5, 9); line(P.h2[0], P.h2[1], e[0], e[1], BR, 2);
        if (p < 0.33) rect(X + 10, GY - 9, 2, 2, BALL); else { const q = (p - 0.33) / 0.67; rect(X + 12 + q * 70, GY - 10 - q * 18, 2, 2, BALL); }
        break;
      }
      case 'pow': {   // 바벨 들어 올리기
        const p = ph(0.9), up = p < 0.5 ? p * 2 : 2 - p * 2, dy = Math.round((1 - up) * 4);
        const by = GY - 18 - up * 6 + dy;
        person(X, GY, { a1: -1.9, a2: -1.2, dy, l1: -2, l2: 2 });
        line(X - 8, by, X + 12, by, '#8a8f99', 1); rect(X - 10, by - 3, 3, 7, DK); rect(X + 11, by - 3, 3, 7, DK);
        if (up > 0.8) { rect(X - 3, by - 8, 1, 2, '#bfe3ff'); rect(X + 7, by - 7, 1, 2, '#bfe3ff'); }
        break;
      }
      case 'eye': {   // 공을 끝까지 보고 거른다 (스트라이크존 밖으로 빠지는 공)
        const p = ph(1.1), P = person(X, GY, { a1: -2.4, a2: -2.2, l1: -1, l2: 2 });
        const e = pol(P.h2[0], P.h2[1], -2.0, 8); line(P.h2[0], P.h2[1], e[0], e[1], BR, 2);
        rect(X + 8, GY - 16, 8, 1, '#ffffff88'); rect(X + 8, GY - 4, 8, 1, '#ffffff88'); rect(X + 8, GY - 16, 1, 12, '#ffffff88'); rect(X + 15, GY - 16, 1, 12, '#ffffff88');
        const bx = 112 - p * 80, byy = Math.floor(t * 1.1) % 2 ? GY - 21 : GY - 2;   // 높게 · 낮게 빠지는 공
        rect(bx, byy, 2, 2, BALL); rect(X + 3, P.top - 3, 1, 1, p > 0.55 ? '#ffd23f' : '#ffffff00');
        rect(100, GY - 14, 8, 10, '#5c6475'); rect(102, GY - 12, 4, 3, '#2a2f38');   // 피칭머신
        break;
      }
      case 'spd': case 'sta': {
        if (k === 'sta') {   // 줄넘기
          const p = ph(1.6), hop = Math.round(Math.abs(Math.sin(p * Math.PI)) * 4);
          const P = person(X, GY - hop, { a1: 2.4, a2: 0.7, l1: 0, l2: 1 });
          const ry = p < 0.5 ? P.top - 6 + p * 2 * 26 : GY + 1 - (p - 0.5) * 2 * 26;
          line(P.h1[0], P.h1[1], X + 2, ry, '#c4352b'); line(X + 2, ry, P.h2[0], P.h2[1], '#c4352b');
          if (Math.floor(t * 3) % 2) rect(X - 2, P.top + 1, 1, 2, '#bfe3ff');
        } else {   // 스타트 대시 · 땅이 흐른다
          const p = ph(3), s1 = Math.sin(p * Math.PI * 2) * 4;
          for (let x = 0; x < W; x += 14) rect((x - (t * 90) % 14 + W) % W, GY + 4, 6, 1, '#b07a48');
          person(X, GY, { a1: 1.6 + s1 * 0.25, a2: 1.6 - s1 * 0.25, l1: s1, l2: -s1 });
          rect(X - 6 - p * 6, GY - 2, 3, 2, '#e3c49a'); rect(X - 12 - p * 6, GY - 3, 2, 2, '#e3c49a');
        }
        break;
      }
      case 'def': {   // 펑고 땅볼 → 포구 → 송구
        const p = ph(1), crouch = p < 0.6 ? 3 : 0;
        const P = person(X, GY, { a1: p < 0.6 ? 1.2 : -1.2, a2: p < 0.6 ? 0.9 : 0.4, dy: crouch, l1: -3, l2: 4 });
        rect(P.h2[0], P.h2[1] - 1, 3, 3, BR);
        if (p < 0.55) rect(112 - (p / 0.55) * 60, GY - 2 - Math.abs(Math.sin(p * 18)) * 3, 2, 2, BALL);
        else if (p > 0.65) { const q = (p - 0.65) / 0.35; rect(X + 6 - q * 40, GY - 18 - Math.sin(q * Math.PI) * 10, 2, 2, BALL); }
        break;
      }
      case 'arm': {   // 롱토스 — 높은 포물선
        const p = ph(0.8), a = p < 0.3 ? 2.6 - p / 0.3 * 4 : -1.2;
        person(X - 20, GY, { a1: 1.9, a2: a, l1: -3, l2: 3 });
        if (p >= 0.3) { const q = (p - 0.3) / 0.7; rect(X - 16 + q * 90, GY - 22 - Math.sin(q * Math.PI) * 26, 2, 2, BALL); }
        break;
      }
      case 'vel': case 'ctl': case 'stf': case 'brk': {   // 투구: 다리 들고 → 던지기
        const p = ph(1), kick = p < 0.3, a = p < 0.3 ? 2.8 : p < 0.42 ? 2.8 - (p - 0.3) / 0.12 * 3.8 : 0.4;
        person(X - 16, GY, { a1: kick ? 1.0 : 2.4, a2: a, l1: kick ? 4 : -3, l2: kick ? -1 : 4, dy: kick ? -1 : 1 });
        const tx = 104, q = p < 0.42 ? -1 : Math.min(1, (p - 0.42) / (k === 'vel' ? 0.18 : 0.32));
        if (k === 'ctl') { rect(tx - 4, GY - 26, 10, 12, '#ffffff'); rect(tx - 3, GY - 25, 8, 10, '#c4352b'); rect(tx - 1, GY - 23, 4, 6, '#ffffff'); rect(tx, GY - 22, 2, 4, '#c4352b'); }
        else { rect(tx - 2, GY - 26, 12, 16, '#5c647566'); for (let i = 0; i < 12; i += 3) rect(tx - 2 + i, GY - 26, 1, 16, '#2a2f3866'); }
        if (q >= 0) {
          const sx = X - 10, sy = GY - 18, ex = tx + 1, ey = GY - 20;
          let bx = sx + (ex - sx) * q, byy = sy + (ey - sy) * q;
          if (k === 'brk') byy += Math.sin(q * Math.PI) * -8 + q * q * 8;
          if (q < 1) { const sz = k === 'stf' ? 3 : 2; rect(bx, byy, sz, sz, BALL); if (k === 'vel') for (let i = 1; i < 4; i++) rect(bx - i * 5, byy + 1, 3, 1, '#ffffff99'); }
          else if (k === 'stf') rect(tx - 3 + (Math.floor(t * 30) % 2), GY - 27, 14, 1, '#ffd23f');
          else if (k === 'ctl') rect(tx, GY - 22, 2, 4, '#ffd23f');
        }
        break;
      }
      case 'men': {   // 명상 — 눈 감고 앉아 있고, 주위에 기운이 맴돈다
        person(X, GY, { sit: true, closed: true, a1: 1.0, a2: 0.6, dy: 4 });
        for (let i = 0; i < 6; i++) { const a = t * 1.5 + i * Math.PI / 3, r = 12 + Math.sin(t * 2 + i) * 2; rect(X + 2 + Math.cos(a) * r, GY - 12 + Math.sin(a) * r * 0.6, 1, 1, i % 2 ? '#fff3c4' : '#ffd23f'); }
        break;
      }
      default: person(X, GY, {});
    }
  }

  function playSeason() {
    const st = App.st;
    if (st.pending.length) { showEvent(); return; }
    if (App.view === 'loading' || App.view === 'campload') return;
    if (Sim.campReady && Sim.campReady(st)) { App.camp = { k: null, res: null }; App.view = 'camp'; render(); window.scrollTo(0, 0); return; }   // 75차: 시즌 전 윈터캠프
    App.camp = null;
    // 시즌은 미리 계산해 두고, 국가대표에 뽑혔으면 로딩 도중 멈춰서 소집 결정 → 대회 결과 → 로딩 재개 → 시즌 결산
    const year = st.year, stage = st.me.stage;
    App.cg = { snap: JSON.stringify(st), ps: {}, calls: [], snapI: {}, intlF: {}, asked: {} };   // 빌드 103: 직접 경기를 하면 이 상태에서 다시 계산한다
    const res = Sim.playSeason(st);
    if (!res) { App.view = 'main'; render(); return; }
    App.res = res;
    save();
    const finish = () => {
      // 프로: 정규시즌 결산 → 포스트시즌(시리즈별) → 시즌 결산. 아마추어는 바로 결과.
      App.view = res.stage === 'pro' && res.league && res.league.post ? 'regular' : 'result';
      App.ps = { idx: 0, shown: 0, playing: false };
      render(); window.scrollTo(0, 0);
    };
    const call = st.pending.length && st.pending[0].id === 'intlCall';
    startLoading(finish, null, { year, stage, pauseAt: call ? 0.55 : null, onPause: resume => { App.afterIntl = resume; showEvent(); } });
  }
  const nextIsCall = () => !!(App.st && App.st.pending.length && App.st.pending[0].id === 'intlCall');
  function autoPlay() {
    const st = App.st;
    let g = 0;
    while (!st.done && g++ < 40) {
      while (st.pending.length) Sim.choose(st, st.pending[0].safe || 0);
      if (st.done) break;
      App.res = Sim.playSeason(st);
    }
    while (st.pending.length) Sim.choose(st, st.pending[0].safe || 0);
    save(); goAfterSeason();
  }

  // 14차: 확인창(confirm) 대신 '한 번 더 누르기' — 앱 안 브라우저에서 확인창이 안 뜨는 경우가 있어서
  // 2026-12-19 (사용자 요청): 누르면 빨간색만 되고 글자·크기는 그대로. '한 번 더 누르면 …' 안내는 화면 아래에 띄운다
  function armTip(msg) { let t = document.getElementById('arm-tip'); if (!msg) { if (t) t.remove(); return; } if (!t) { t = document.createElement('div'); t.id = 'arm-tip'; document.body.appendChild(t); } t.textContent = msg; }
  function armed(key, el, msg) {
    if (App._armed === key && Date.now() - App._armedAt < 4000) { App._armed = null; armTip(); return true; }
    document.querySelectorAll('.btn.armed, [data-act].armed').forEach(x => x.classList.remove('armed'));
    App._armed = key; App._armedAt = Date.now();
    const at = App._armedAt; armTip(msg);
    if (el) el.classList.add('armed');
    setTimeout(() => { if (App._armed === key && App._armedAt === at) { App._armed = null; if (el) el.classList.remove('armed'); armTip(); } }, 4000);
    return false;
  }
  // 확장 모드(modes-ui.js)가 쓰는 공용 도구
  // 2026-12-23 (사용자 요청): 저장 칸 — 모드마다 저장 공간을 얼마나 쓰는지 (인생모드·리그모드 설정이 같이 쓴다)
  const SAVE_G = [['커리어모드', /^dugout_save_/], ['인생모드', /^gg_life/], ['리그모드', /^gg_(mgr|league)/], ['온라인 랭킹전', /^gg_on/], ['선수보관함', /^gg_vault/], ['기록·뱃지', /./]];
  function saveBox(cur) {
    packNow(true);
    const N = SAVE_G.map(() => 0); let a = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), n = k.length + (localStorage.getItem(k) || '').length; a += n; N[SAVE_G.findIndex(g => g[1].test(k))] += n; } } catch (e) { }
    const MAX = 5242880, p = Math.min(100, Math.round(a / MAX * 100)), mb = n => n >= 10486 ? `${(n / 1048576).toFixed(2)}MB` : n ? `${Math.max(1, Math.round(n / 1024))}KB` : '없음';
    return `<div class="panel"><h3>저장</h3><div class="small">진행 상황은 이 브라우저에 자동으로 저장된다. 공간을 아끼려고 압축해서 담는다.</div><div class="row l-stat" style="gap:8px"><div class="l-bar${p > 85 ? ' red' : ''}"><i style="width:${p}%"></i></div><b class="num">${p}%</b></div><div class="tiny muted">저장 공간 약 5MB 중 ${mb(a)} 사용</div>
      <div class="sv-g">${SAVE_G.map(([t], i) => `<div class="${t === cur ? 'me' : ''}"><span>${t}</span><div class="l-bar"><i style="width:${N[i] ? Math.max(1, Math.round(N[i] / MAX * 100)) : 0}%"></i></div><b class="num">${mb(N[i])}</b></div>`).join('')}</div>${N[0] ? `<div class="sv-tip${p >= 70 ? ' warn' : ''}">${p >= 70 ? '⚠️ <b>저장 공간이 얼마 남지 않았다.</b> ' : '💡 저장 공간이 부족하면 '}진행 중인 커리어모드를 은퇴까지 마무리하자. 커리어모드가 쓰던 ${mb(N[0])}가 비워진다. 은퇴한 선수는 선수보관함에 남길 수 있다.</div>` : p >= 70 ? '<div class="sv-tip warn">⚠️ <b>저장 공간이 얼마 남지 않았다.</b> 하지 않는 모드를 마무리하면 공간이 비워진다.</div>' : ''}</div>`;
  }
  window.GG = { crMk, saveBox, _pk: { Pk, PK, packNow, packStr }, App, champScene, cupScene, fieldScene, fsHi, fsWin, award: awardNow, store, $modal, render, save, armed, drawAvatar, TEAMCOLOR, cardData, standingsHTML, recTable, teamRoster, awardsHTML, barsHTML, cardBg, lbFetch, sbAuth, LB_ON, LOCALHOST, openCard, cardAw: a => sortAw(mergeAw(a.filter(awKeep))), cardTrophy: trophyList };   // lbFetch·LB_ON·LOCALHOST: 단장모드 온라인 서버용
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act, v = el.dataset.v;
    if (App.view === 'create' && act !== 'cr-start') readCreateInputs();
    switch (act) {
      case 'dev': if (!App.admin) break; App.dev = !App.dev; store.set(KEY_DEV, App.dev); render(); if (App.view === 'main' && App.st && App.st.pending.length && $modal.innerHTML === '') { } break;
      case 'home': App.view = 'home'; render(); window.scrollTo(0, 0); break;
      case 'page': App.view = v; if (v === 'notice' || v === 'patch') markSeen(v); render(); window.scrollTo(0, 0); break;
      case 'continue': App.st = loadSave(); App.view = App.st.done ? 'retire' : 'main'; App.flipped = false; render(); if (App.view === 'main' && App.st.pending.length) showEvent(); break;
      case 'new': newCreate(); App.view = 'create'; render(); window.scrollTo(0, 0); break;
      case 'cr-tf': { const tf = App.create.tf || []; const i = tf.indexOf(v); if (i >= 0) tf.splice(i, 1); else { tf.push(v); if (tf.length > 2) tf.shift(); } App.create.tf = tf; render(); break; }
      case 'cr-role': App.create.role = v; App.create.pos = v === 'P' ? 'SP' : 'SS'; App.create.pick = 0; App.create.tf = v === 'P' ? ['vel', 'ctl'] : ['con', 'pow']; App.create.candSeed = (Math.random() * 1e9) >>> 0; rollCands(); render(); break;
      case 'cr-pos': App.create.pos = v; rollCands(); render(); break;
      case 'cr-school': {
        const c = App.create; c.school = v;
        if (v === 'strong' && !c.hsName) { const s = GAME_DATA.eliteSchools.find(x => x.team === c.hometown) || GAME_DATA.eliteSchools[0]; c.hsName = s.name; c.hometown = s.team; }
        render(); break;
      }
      case 'cr-pick': App.create.pick = +v; render(); break;
      case 'cr-reroll': { const c = App.create; c.candSeed = (Math.random() * 1e9) >>> 0; c.r = null; rollCands(); const cd = c.cands[0].r; (c.role === 'P' ? Sim.PIT : Sim.BAT).forEach(k => c.r[k] = cd[k]); render(); break; }
      case 'cr-reset': App.create.r = null; rollCands(); render(); break;
      case 'cr-r': { const c = App.create, k = el.dataset.k, d = +v; readCreateInputs(); if (d > 0 && crLeft(c) <= 0) break; c.r[k] = Math.max(CR_MIN, Math.min(CR_MAX, c.r[k] + d)); render(); break; }
      case 'cr-ava': App.create.avatar = (Math.random() * 1e6) | 0; render(); break;
      case 'cr-start': startCareer(); bump('create'); if (App.st && App.st.me) { App.st.me.flags.pos0 = App.st.me.flags.closer ? 'CL' : App.st.me.pos; App.st.me.flags.t0 = Date.now(); App.st.me.flags.ms = {}; App.st.me.flags.r0 = abilOf(App.st.me.r); App.st.me.flags.role0 = App.st.me.role; save(); bump('pos_' + App.st.me.flags.pos0); } break;
      case 'flip': App.flipped = !App.flipped; el.classList.toggle('flipped', App.flipped); break;
      case 'tab': App.tab = v; render(); break;
      // 68차: 투자 (상점에서 투자만 남김)
      case 'inv-open': showInvest(); break;
      case 'plab': plClick(el.dataset.k, v || ''); break;
      case 'inv-close': if (e.target.closest('.sheet') && !e.target.closest('[data-act="inv-close"].btn')) break; $modal.innerHTML = ''; render(); break;
      // 69차: 특별 관리 (동결건조 캡슐 · 바이오닉 관절 등, 커리어 한 번)
      case 'perk-open': showPerks(); break;
      case 'perk-buy': { if (!armed('perk-' + v, el, '한 번 더 누르면 결제')) break; const r = Sim.shopBuy(App.st, v); if (r.ok) save(); showPerks(r.msg); break; }
      case 'inv-buy': {
        const [kind, a] = (el.dataset.arg || '').split(':');
        const r = Sim.shopBuy(App.st, 'invest', { kind, amt: +a }); if (r.ok) save(); showInvest(r.msg); break;
      }
      // 68차: 포스팅 팝업 '이번엔 넘기기' — 이번 비시즌엔 다시 안 뜬다 (인생 탭에서는 계속 신청 가능)
      case 'post-hide': App.st.me.flags.postAsk = App.st.year; App.st.me.flags.postSeen = true; save(); $modal.innerHTML = ''; break;
      case 'lgcat': App.lgCat = v; render(); break;
      case 'lgteam': App.lgTeam = App.lgTeam === v || !v ? null : v; render(); break;
      case 'lgid': App.lgId = v; App.lgTeam = null; render(); break;
      case 'tmsort': App.recTm = v; render(); break;
      case 'reckind': App.recKind = v; render(); break;
      case 'recsort': if ((App.recKind || 'bat') === 'bat') App.recBat = v; else App.recPit = v; render(); break;
      case 'rossort-b': App.rosBat = v; render(); break;
      case 'rossort-p': App.rosPit = v; render(); break;
      case 'compkey': App.compKey = v; render(); break;
      case 'lu-tab': App.lu.tab = v; render(); break;
      case 'rec-s': App.rk.s = v === 's' ? 's' : 'c'; render(); break;
      case 'rec-c': App.rk.c = v; render(); break;
      case 'rec-open': { const [s, c] = v.split('-'); App.rk.s = s; App.rk.c = c; App.view = 'records'; render(); window.scrollTo(0, 0); break; }
      case 'rec-card': if (/^[a-z0-9]{8,40}$/.test(v)) lbFetch(`rec_card?select=card&run=eq.${v}`).then(r => { if (r && r[0] && App.view === 'records') openCard(r[0].card.name || '', r[0].card, null, null); }).catch(() => { }); break;
      case 'admin': if (!App.admin) break; App.dev = !App.dev; store.set(KEY_DEV, App.dev); render(); break;
      case 'play': playSeason(); break;
      case 'camp-pick': if (App.camp && !App.camp.res) { App.camp.k = v; render(); } break;
      case 'camp-go': campGo(); break;
      case 'camp-done': App.camp = null; App.view = 'main'; render(); window.scrollTo(0, 0); break;   // 75차: 캠프 뒤 홈으로 → 거기서 시즌 시작
      case 'next-event': showEvent(); break;
      case 'auto': autoPlay(); break;
      case 'res-next': goAfterSeason(); break;
      case 'ps-start': App.view = 'post'; render(); window.scrollTo(0, 0); break;
      case 'ps-play': psPlay(); break;
      case 'ps-mine': { const j = psMyRound(App.res.league.post, App.st.me.team, App.ps.idx); if (j > App.ps.idx) { App.ps.idx = j; App.ps.shown = 0; App.ps.playing = false; } render(); psSee(); break; }
      case 'ps-all': App.ps.idx = App.res.league.post.rounds.length; App.ps.playing = false; render(); window.scrollTo(0, 0); break;
      case 'ps-skip': case 'ps-done': App.view = 'result'; render(); window.scrollTo(0, 0); break;
      case 'of-open': { const i = +v, o = (Sim.offerList(App.st) || []).find(x => x.i === i); if (o) { App.of = { i, o, sel: {}, D: Sim.offerOpen(App.st, i) }; showOffer(); } break; }
      case 'of-set': { const b = $modal.querySelector('.of-body'); if (App.of && b) { App.of.sel[el.dataset.k] = +v; b.innerHTML = offerBody(); } break; }
      case 'of-back': showEvent(); break;
      case 'of-sign': if (!App.of) break;   // 아래 choose와 같은 길로 간다
      case 'choose': {
        const cur = Sim.pendingItem(App.st), curId = cur && cur.id, curTid = cur && cur.ctx && cur.ctx.tid;
        if (curId === 'intlCall' && App.cg) { App.cg.snapI[curTid] = JSON.stringify(App.st); App.cg.calls.push({ tid: curTid, v: +v }); }   // 빌드 103: 결승을 직접 하면 여기서 다시 계산
        const r = act === 'of-sign' ? Sim.signOffer(App.st, App.of.i, App.of.sel) : Sim.choose(App.st, +v); App.of = null;
        save();
        // 결과 화면의 국제대회 칸에 소집 결과를 적어 둔다
        if (curId === 'intlCall' && App.res && App.res.intl) { const e = App.res.intl.find(x => x.id === curTid); if (e) e.outcome = r && r.intl ? r.intl.result : '소집 고사'; }
        showReaction(r ? r.reaction : '', () => {
          if (App.st.done) { $modal.innerHTML = ''; App.view = 'retire'; recordRetire(); render(); window.scrollTo(0, 0); return; }
          if (r && r.intl) { $modal.innerHTML = ''; App.intlRes = r.intl; App.intlShown = 0; App.intlInn = 0; App.view = 'intl'; render(); window.scrollTo(0, 0); clearTimeout(App.intlT); intlReveal(); return; }
          if (curId === 'intlCall' && nextIsCall()) { showEvent(); return; }   // 61차: 같은 해 다음 대회 소집
          if (curId === 'intlCall' && App.afterIntl) { $modal.innerHTML = ''; const f = App.afterIntl; App.afterIntl = null; f(); return; }
          if (App.view === 'intl' && !App.intlRes) App.view = 'main';   // 빌드 128: 끝난 국제대회 화면에 머무르지 않게
          if (curId === 'postAsk' && (Sim.pendingItem(App.st) || {}).id === 'posting') { $modal.innerHTML = ''; startLoading(() => { App.view = 'main'; render(); window.scrollTo(0, 0); showEvent(); }, 'post'); return; }   // 빌드 133: 구단이 허락하면 응찰을 기다린다
          if (App.st.pending.length) showEvent(); else { $modal.innerHTML = ''; render(); }
        }, r);
        break;
      }
      case 'react-ok': { const f = App._after; App._after = null; if (f) f(); break; }
      case 'retire-now': if (armed('retire', el, '한 번 더 누르면 은퇴')) { Sim.voluntaryRetire(App.st); save(); App.view = 'retire'; recordRetire(); render(); window.scrollTo(0, 0); } break;
      case 'share': shareImage(); break;
      case 'cardimg': cardImage(); break;
      case 'reccard': showRecCard(v); break;
      case 'notice-close': if (el.classList.contains('notice-overlay') && e.target.closest('.notice-pop')) break; App.noticePop = false; markSeen('notice'); $modal.innerHTML = ''; render(); break;
      case 'poll-pick': { const s = PL[v]; if (s && !s.busy) { s.sel[+el.dataset.q] = +el.dataset.o; s.err = ''; pollDraw(v); } break; }
      case 'poll-send': pollSend(v); break;
      case 'poll-edit': { const s = PL[v]; if (s) { s.edit = true; s.sel = (pollMine(v) || []).slice(); pollDraw(v); } break; }
      case 'ask-open': askModal(); break;
      case 'badge-info': badgeModal(el.dataset.v); break;
      case 'badge-close': if (el.classList.contains('notice-overlay') && e.target.closest('.notice-pop')) break; $modal.innerHTML = ''; break;
      case 'ask-close': if (el.classList.contains('notice-overlay') && e.target.closest('.notice-pop')) break; $modal.innerHTML = ''; break;
      case 'ask-send': askSend(); break;

      case 'notice-all': App.noticePop = false; markSeen('notice'); App.view = 'notice'; render(); window.scrollTo(0, 0); break;
      case 'reccard-save': if (App._recCard) cardImage(App._recCard); break;
      case 'reccard-close': if (el.classList.contains('card-overlay') && e.target.closest('.card-box')) break; $modal.innerHTML = ''; break;
      case 'hof-ok': if (e.target.closest('.hof-box') && !e.target.closest('[data-act="hof-ok"].btn')) break; App.st._hofSeen = true; save(); $modal.innerHTML = ''; window.scrollTo(0, 0);
        retireShow();   // 헌액식 다음 영구결번식
        break;
      case 'bye-ok': Bye.ok(e); break;
      case 'bye-replay': byeCard('CR', ensureRetNum(App.st) ? () => byeCard('CN') : null); break;
      case 'hof-replay': showHof(); break;
      case 'trophy-ok': if (e.target.closest('.tro-box') && !e.target.closest('[data-act="trophy-ok"].btn')) break; $modal.innerHTML = ''; App.troView = null; if (App.view === 'result') maybeTrophy(); if (App.troThen) { const f = App.troThen; App.troThen = null; f(); } break;   // 시상식 뒤 우승컵 (있으면)
      case 'intl-skip': if (App.intlAsk == null && App.intlShown < App.intlRes.games.length) { clearTimeout(App.intlT); App.intlInn = 0; App.intlShown++; intlReveal(); } break;   // 빌드 104: 한 번에 다 넘기지 않고 지금 경기만 (결승 직접 하기 물음은 그대로 나온다)
      case 'cg-ps-play': cgPostPlay(); break;
      case 'cd-go': case 'cd-next': case 'cd-mine': case 'cd-all': case 'cd-done': cdClick(act); break;
      case 'cg-intl-play': cgIntlPlay(); break;
      case 'cg-intl-no': App.intlAsk = null; render(); intlNext(300); break;
      case 'intl-done': App.intlRes = null; if (nextIsCall()) { showEvent(); break; } if (App.afterIntl) { const f = App.afterIntl; App.afterIntl = null; f(); break; } App.view = 'main'; render(); window.scrollTo(0, 0); if (App.st.pending.length) showEvent(); break;
      case 'tf-open': App.tfOpen = true; App.tfPick = []; render(); break;
      case 'tf-close': App.tfOpen = false; App.tfPick = []; render(); break;
      case 'tf-pick': { const a = App.tfPick || []; const i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else { a.push(v); if (a.length > 2) a.shift(); } App.tfPick = a; render(); break; }
      case 'tf-apply': if (armed('tf', el, '한 번 더 누르면 확정') && Sim.changeFocus(App.st, App.tfPick)) { App.tfOpen = false; App.tfPick = []; save(); render(); } break;
      case 'kboret': if (armed('kboret', el, '한 번 더 누르면 신청') && Sim.requestKboReturn(App.st)) { $modal.innerHTML = ''; save(); App.view = 'main'; render(); window.scrollTo(0, 0); showEvent(); } break;
      case 'post': if (armed('post', el, '한 번 더 누르면 신청') && Sim.requestPosting(App.st)) { App.st.me.flags.postSeen = true; App.st.me.flags.postAsk = App.st.year; $modal.innerHTML = ''; save(); App.view = 'main'; render(); window.scrollTo(0, 0); showEvent(); } break;
      case 'recopen': App.recOpen = App.recOpen === v ? null : v; render(); break;
    }
  });
  document.addEventListener('change', e => {
    if (App.view !== 'create') return;
    if (e.target.id === 'cr-home') { App.create.hometown = e.target.value; readCreateInputs(); render(); }
    if (e.target.id === 'cr-hs') { readCreateInputs(); render(); }
  });

  // 27차: 패치가 배포되면 열려 있는 탭에 새로고침 안내 — 예전 코드로 계속 플레이하는 일을 막는다
  // 42차: 게임 파일 5개(약 380KB)를 20초마다 받던 방식 → index.html(1KB)의 빌드 번호만 확인. 배포 주소는 5분마다 + 탭으로 돌아올 때, 로컬은 20초마다
  (function watchUpdate() {
    const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    const mine = window.GAME_BUILD || 0;
    let busy = false, last = 0, base = null;
    // 로컬(내 컴퓨터)에서는 빌드 번호를 안 올려도 파일이 바뀌면 알려 준다 (개발용)
    const files = ['sim.js', 'ui.js', 'data.js', 'content.js', 'style.css'];
    const sig = () => Promise.all(files.map(f => fetch(f + '?_=' + Date.now(), { cache: 'no-store' }).then(r => r.text()).then(t => t.length + ':' + t.slice(-200)))).then(a => a.join('|')).catch(() => null);
    if (local) sig().then(s => { base = s; });
    const tick = () => {
      if (busy || document.getElementById('upd-bar')) return;
      if (local) { sig().then(s => { if (s && base && s !== base) showBar(); }); return; }
      busy = true; last = Date.now();
      fetch('index.html?_=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => {
        const m = /GAME_BUILD\s*=\s*(\d+)/.exec(t || '');
        if (m && +m[1] > mine) showBar();
      }).catch(() => { }).then(() => { busy = false; });
    };
    const showBar = () => {
      if (document.getElementById('upd-bar')) return;
      const bar = document.createElement('div');
      bar.id = 'upd-bar';
      bar.style.cssText = 'position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:9999;background:var(--gold,#e0b341);color:#111;padding:8px 12px;border-radius:10px;font-weight:700;font-size:14px;box-shadow:0 4px 16px rgba(0,0,0,.35);display:flex;gap:10px;align-items:center;max-width:calc(100% - 32px)';
      bar.innerHTML = '<span>게임이 업데이트됐어요</span><button style="border:0;border-radius:8px;padding:5px 10px;font-weight:800;cursor:pointer">새로고침</button>';
      bar.querySelector('button').onclick = () => { try { save(); } catch (e) { } location.reload(); };
      document.body.appendChild(bar);
    };
    setInterval(tick, local ? 20000 : 300000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - last > 60000) tick(); });
  })();

  ptStart();
  (function countVisit() {
    // 접속 = 순방문자: 기기마다 한국 날짜로 하루 한 번
    try {
      const d = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
      if (localStorage.getItem('dugout_uv') !== d) setTimeout(() => {
        if (!statOK()) return;
        localStorage.setItem('dugout_uv', d); bump('uv');
      }, 1500);
    } catch (e) { }
  })();

  (function adminLink() {
    let q = null;
    try { q = new URLSearchParams(location.search).get('admin'); } catch (e) { }
    if (q == null) return;
    const clean = () => { try { const u = new URL(location.href); u.searchParams.delete('admin'); history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); } catch (e) { } };
    if (q === 'off') { store.del(KEY_ADMIN); store.set(KEY_DEV, false); App.admin = false; App.dev = false; clean(); render(); return; }
    if (!(window.crypto && crypto.subtle)) { clean(); return; }
    sha256(q).then(h => {
      if (h === ADMIN_HASH) { store.set(KEY_ADMIN, q); App.admin = true; App.dev = !!store.get(KEY_DEV, false); logAdmin('login'); markAdminSession(); }
      else logAdmin('fail');
      clean(); render();
    }).catch(clean);
  })();
  function devId() {
    let d = store.get('dugout_devid', null);
    if (typeof d !== 'string' || !d) { d = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); store.set('dugout_devid', d); }
    return d;
  }
  function logAdmin(kind) {
    if (!LB_ON || LOCALHOST) return;
    lbFetch('rpc/log_admin', { method: 'POST', body: JSON.stringify({ k: kind, dev: devId(), agent: (navigator.userAgent || '').slice(0, 300) }) }).catch(() => { });
  }
  function markAdminSession() { try { sessionStorage.setItem('dugout_admin_seen', '1'); } catch (e) { } }
  function adminSessionLogged() { try { return sessionStorage.getItem('dugout_admin_seen') === '1'; } catch (e) { return false; } }
  (function adminCheck() {
    const k = store.get(KEY_ADMIN, null);
    if (typeof k !== 'string' || !k || !(window.crypto && crypto.subtle)) return;
    sha256(k).then(h => {
      if (h === ADMIN_HASH) { App.admin = true; App.dev = !!store.get(KEY_DEV, false); if (!adminSessionLogged() && !/[?&]admin=/.test(location.search)) { logAdmin('session'); markAdminSession(); } render(); }
      else store.del(KEY_ADMIN);
    }).catch(() => { });
  })();

  // 디버그·테스트용 핸들
  window.__app = App; window.__pt = { PT, ptTick, ptSend, ptMode, ptYear };
  window.__card = { drawCard, cardData, histTables, retiredNumber, retNumPanel, render: () => render() };   // 64차: 카드 확인용
  // 51차: 게임에 처음 들어올 때 아직 안 본 공지가 있으면 팝업으로 알린다
  if (CT.notices.length && isNew('notice')) App.noticePop = true;
  render();
})();
