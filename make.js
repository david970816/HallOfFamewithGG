// 새 게임 만들기 화면 (2026-12-30 사용자 요청): 앱 버전의 캐릭터 · 감독 · 구단 만들기를 웹으로 옮긴 것
//   커리어 · 인생: 모습 → 능력치와 폼 → 학교 · 감독: 모습 → 경력 → 구단 → 유니폼 · 랭킹전: 구단 → 유니폼
//   화면은 #cover 한 장에 그린다 (세로 화면 배치만 쓴다). 고른 값은 각 모드의 새 게임 칸에 적고, 시작은 원래 시작 함수가 한다
//   겉모습은 gg_char-모드 · gg_uni-모드 에 저장한다. 경기 결과에는 영향이 없다
(function () {
  let Own, Data, Pitch, View, Art, Rig, Uni, School, Custom, Birth, Boss, Club;
  View = { SWMS: 330 };
  Data = { clamp: (v, a, b) => Math.max(a, Math.min(b, v)), teams: () => [null, { name: '청해 웨일스', short: '웨일스', mine: 1, cap: '#0f766e', trim: '#ffffff', jersey: '#f6f3ea', pants: '#ebe7da' }] };
  Pitch = (() => {
  const SLOTS = {
    over: { ko: '오버핸드' },
    three: { ko: '스리쿼터' },
    side: { ko: '사이드암' },
    under: { ko: '언더핸드' },
  };
  const KICKS = { normal: { ko: '보통', ms: 1250 }, high: { ko: '하이킥', ms: 1450 }, quick: { ko: '퀵모션', ms: 900 }, pause: { ko: '멈춤 동작', ms: 1600 } };
  return { SLOTS, KICKS }; })();
// ===== own =====
// 캐릭터(gg_char) · 유니폼(gg_uni)을 게임마다 따로 저장한다. 이름표: '' 기본 · career · life1~3 · mgr1~3 · 끝에 '+'가 붙으면 만드는 중(새 게임을 시작하면 확정된다)
// 읽을 때는 그 게임 것 → 기본 순서로 찾는다. 따로 만든 적 없는 게임은 기본 모습을 쓴다. 랭킹전 구단(online)은 기본 모습을 물려받지 않고 팀 색 유니폼으로 시작한다
(function () {
  let K = ''; const all = [];
  function Own_(KEY, parse) {
    const M = {}, id = k => k ? KEY + '-' + k : KEY; all.push({ M, id });
    const read = k => { if (!(k in M)) { let o = null; try { o = JSON.parse(localStorage.getItem(id(k)) || 'null'); } catch (e) {} M[k] = o && typeof o === 'object' ? parse(o) : null; } return M[k]; };
    return { read, get: k => { if (k == null) k = K; if (/^online/.test(k)) return read(k); return read(k) || (k.endsWith('+') ? read(k.slice(0, -1)) : null) || read(''); }, own: () => read(K), del: k => [k, k + '+'].forEach(x => { try { localStorage.removeItem(id(x)); } catch (e) {} delete M[x]; }), put: o => { M[K] = o; try { localStorage.setItem(id(K), JSON.stringify(o)); } catch (e) {} } };
  }
  Own_.use = k => { K = k || ''; };
  Own_.commit = k => all.forEach(({ M, id }) => { try { const s = localStorage.getItem(id(k + '+')); if (s) { localStorage.setItem(id(k), s); localStorage.removeItem(id(k + '+')); } } catch (e) {} delete M[k]; delete M[k + '+']; });
  Own_.drop = k => all.forEach(({ M, id }) => [k, k + '+'].forEach(x => { try { localStorage.removeItem(id(x)); } catch (e) {} delete M[x]; }));
  Own = Own_;
})();

// ===== art =====
// 도트 그림: 선수(관절 자세 → 도트), 경기장 두 시점(포수 뒤 · 위에서)
(function () {
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const hash = s => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  const shade = (hex, k) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.substr(i, 2), 16) * k))).toString(16).padStart(2, '0')).join('');
  // 얼굴 생김새: 웹 버전 '골글 들고 명전으로' 초상화(drawAvatar)와 같은 색·같은 규칙
  const SKIN = ['#f1c9a5', '#e0ac85', '#c98e64', '#a86f4c'], HAIR = ['#1b1b1b', '#3b2618', '#5a3a22'];
  function faceOf(name) { let s = ((hash(name) % 99991 + 1) * 9301 + 49297) % 233280; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280; const S = SKIN[Math.floor(r() * 4)], H = HAIR[Math.floor(r() * 3)]; return { S, SD: shade(S, 0.8), H, brow: r() < 0.3, beard: r() < 0.25, blush: r() < 0.2 }; }
  // 캐릭터 만들기(custom.js)에서 고르는 색. 앞의 네 피부색과 세 머리색은 원래 규칙과 같다
  const CZ = { S: SKIN.concat(['#7d4f33', '#f7dcc4', '#5c3826', '#e6a882']), H: HAIR.concat(['#8a5a2b', '#c9a04a', '#8d8d93', '#ecd57a', '#b5402a', '#e8e9ee', '#3a62b8', '#e07fa6']), E: ['#1b1b1b', '#6b3d1e', '#2f6fd0', '#2f8f4e', '#8a4fc0'], glv: ['#7a4a2a', '#1f1f24', '#a8352c', '#24457f', '#c98a3c'], bt: ['#d9b26b', '#2a2a2e', '#a8432f', '#8a5a2c'] };
  function look(p, tm) { const L = look0(p, tm), z = p.cz; if (!z) return L; const S = CZ.S[z.S], g = CZ.glv[z.glv], b = CZ.bt[z.bt];
    return Object.assign(L, { key: 'cz' + tm.short + JSON.stringify(z) + L.usig, S, SD: shade(S, 0.8), H: CZ.H[z.H], brow: z.brow === 1, br: z.brow, E: CZ.E[z.ec], ec: z.ec, mo: z.mo, gl: z.gl, beard: z.beard === 'chin', blush: z.deco === 'blush', hs: z.hs, eye: z.eye, bd: z.beard, deco: z.deco, bw: z.kg < 85 ? 0.58 + (z.kg - 60) / 25 * 0.42 : 1 + (z.kg - 85) / 45, ht: 0.74 + (z.cm - 163) / 42 * 0.53, glv: z.glv ? g : null, bt: z.bt ? b : null,
      fx: { b: [[0.75, 1, 1.25][z.bs], [1.3, 0, -0.7][z.bd], [0.55, 1, 1.5][z.bl]], p: [[0.8, 1, 1.18][z.ps], [1.2, 0, -0.6][z.pd], [0.6, 1, 1.4][z.pl]] } }); }
  // 얼굴에 덧그리는 것: 머리 모양 · 눈 · 수염 · 꾸미기. d 4 앞 · 3 앞 비스듬히 · 2 옆 · 1, 0 뒤. 큰 머리(head)와 뼈대 머리(rig.js)가 같이 쓴다
  function extra(R, L, d) {
    const H = L.H, S = L.S, K = '#1b1b1b', hs = L.hs, t = d === 3 ? 1 : 0, M = '#9b4a3a', MD = '#7a2f28';
    if (d <= 1) {   // 뒤: 머리 모양만 보인다
      if (hs === 'long') R(1, 8.6, 8, 3, H); if (hs === 'bob') R(0.6, 7, 8.8, 3, H); if (hs === 'buzz') R(1.4, 6, 7.2, 3, L.SD); if (hs === 'mullet') R(2.6, 8.6, 4.8, 3.2, H); if (hs === 'curly') { R(0, 5.4, 10, 2, H); R(-0.6, 6.8, 11.2, 1.8, H); R(0.4, 8.4, 9.2, 1.4, H); } if (hs === 'pony') { R(4, 5.8, 2, 1.2, L.cap); R(4, 7, 2, 4.8, H); } return;
    }
    if (d === 2) {   // 옆
      if (hs === 'long') R(0.6, 6, 3, 5.6, H); if (hs === 'bob') R(0.6, 6, 3.6, 4, H); if (hs === 'buzz') R(1, 6.4, 3, 2.6, L.SD); if (hs === 'mullet') R(0.2, 8.4, 2.4, 3.2, H); if (hs === 'curly') { R(0, 5, 4, 2, H); R(-0.6, 6.6, 4.2, 2, H); R(0.4, 8.4, 3, 1.2, H); } if (hs === 'pony') { R(-0.6, 6, 1.8, 1.4, H); R(-1.8, 7.2, 1.8, 3.6, H); } if (hs === 'side') R(4, 6.4, 1.2, 3.4, H); if (hs === 'fringe') R(6, 5, 3, 1.2, H);
      if (L.eye !== 'dot' || L.ec) { R(6.6, 6.8, 2, 1.7, S); const e = L.eye, E = L.E; if (e === 'dot') R(7, 7, 0.9, 1.1, E); if (e === 'big') { R(6.8, 6.2, 1.6, 2, '#ffffff'); R(7.4, 6.6, 1, 1.4, E); } if (e === 'thin' || e === 'smile') R(6.8, e === 'smile' ? 7 : 7.5, 1.6, 0.5, E); if (e === 'sleepy') { R(6.8, 7, 1.6, 0.4, K); R(7, 7.4, 1, 0.7, E); } if (e === 'fierce') { R(6.4, 6.7, 1.2, 0.5, K); R(7, 7.1, 1.4, 0.8, E); } if (e === 'spark') { R(6.8, 6.4, 1.6, 1.9, E); R(7.6, 6.5, 0.7, 0.7, '#ffffff'); } if (e === 'lash') { R(7, 7, 0.9, 1.2, E); R(6.4, 6.7, 1.8, 0.4, K); } }
      if (L.br === 2) { R(6.4, 6.2, 1, 0.6, H); R(7.4, 6.5, 1, 0.6, H); } if (L.br === 3) { R(6.4, 6.4, 1, 0.6, H); R(7.4, 6, 1, 0.6, H); }
      const b = L.bd; if (b === 'full') R(4, 9, 5, 2.4, H); if (b === 'must') R(6.4, 8.4, 2.6, 0.6, H); if (b === 'goat') R(7, 10, 1.8, 1.6, H); if (b === 'stub') R(4, 9.8, 4.6, 1.2, L.SD);
      const m = L.mo; if (b === 'full' && m === 'base') R(7, 9.4, 2, 0.6, M); if (m !== 'base') { R(6.8, 8.9, 2.2, 1, b === 'full' ? H : S); if (m === 'smile') { R(7.4, 9.2, 1.6, 0.6, M); R(6.8, 8.8, 0.7, 0.6, M); } if (m === 'grin') { R(6.8, 8.8, 2.2, 1.2, MD); R(7, 8.8, 2, 0.6, '#ffffff'); } if (m === 'flat') R(6.8, 9.2, 2.2, 0.4, MD); if (m === 'sad') { R(7.4, 9, 1.6, 0.6, M); R(6.8, 9.5, 0.7, 0.6, M); } if (m === 'open') R(7.4, 8.8, 1.6, 1.4, MD); if (m === 'gum') { R(8.2, 8.4, 2.6, 2.4, '#ff9ec2'); R(8.6, 8.7, 0.7, 0.7, '#ffffff'); } }
      const c = L.deco; if (c === 'black') R(6.4, 8.3, 1.8, 0.6, K); if (c === 'freck') { R(5.8, 8.3, 0.5, 0.5, '#b06a45'); R(6.9, 8.5, 0.5, 0.5, '#b06a45'); } if (c === 'scar') { R(5.6, 7.6, 0.5, 2, '#a8443c'); R(5.2, 8.4, 1.3, 0.4, '#a8443c'); } if (c === 'band') R(5.4, 8.2, 2, 0.9, '#f2d9a8'); if (c === 'mole') R(6.4, 9.2, 0.6, 0.6, K);
      const g = L.gl; if (g === 'sun') { R(4, 6.6, 5.2, 0.6, K); R(6, 6.6, 3.2, 1.8, K); } if (g === 'glass') { R(4, 6.8, 2.4, 0.4, '#3a3f4c'); R(6.2, 6.3, 2.8, 0.4, '#3a3f4c'); R(6.2, 8.3, 2.8, 0.4, '#3a3f4c'); R(6.2, 6.3, 0.4, 2.4, '#3a3f4c'); R(8.7, 6.3, 0.4, 2.4, '#3a3f4c'); } if (g === 'gogg') { R(3.6, 6.8, 6, 0.8, '#e07a1f'); R(6, 6.1, 3.4, 2.4, '#e07a1f'); R(6.5, 6.6, 2.5, 1.4, '#8fe0f2'); } return;
    }
    // 앞 · 앞 비스듬히
    const two = (f, a, b) => { if (!t) f(a, 1); f(b, -1); };
    if (hs === 'long') { if (!t) R(0, 7, 1.4, 4.4, H); else R(0.4, 8.4, 1.4, 3, H); R(8.6, 7, 1.4, 4.4, H); } if (hs === 'buzz') { R(1, 5, 1 + t, 2, L.SD); if (!t) R(8, 5, 1, 2, L.SD); }
    if (hs === 'bob') { if (!t) R(-0.4, 5, 1.8, 4.6, H); else R(0, 8, 1.6, 1.8, H); R(8.6, 5, 1.8, 4.6, H); } if (hs === 'curly') { if (!t) { R(-0.6, 5, 2, 1.6, H); R(-1.1, 6.4, 2, 1.8, H); R(-0.4, 8, 1.4, 1.2, H); } R(8.6, 5, 2, 1.6, H); R(9.1, 6.4, 2, 1.8, H); R(9, 8, 1.4, 1.2, H); }
    if (hs === 'mullet') two(x => R(x, 8.6, 1.2, 3, H), 0, 8.8); if (hs === 'pony') { R(9, 6, 1.6, 1.2, H); R(10, 7, 1.6, 3.8, H); } if (hs === 'side') two(x => R(x, 6.4, 1, 3.4, H), 1, 8); if (hs === 'fringe') { R(1 + t, 5, 8 - t, 1, H); R(2 + t, 5.8, 1.4, 0.6, H); R(5.4 + t, 5.8, 1.4, 0.6, H); }
    const a = 3 + t - (t ? 0 : 0.2), b = 6 + t, E = L.E, e = L.eye, both = f => { f(a, -1); f(b, 1); };
    if (e !== 'dot' || L.ec) { both(x => R(x - 0.5, 6.8, 1.9, 1.7, S)); both((x, s) => {
      if (e === 'dot') R(x, 7, 0.9, 1.1, E); if (e === 'big') { R(x - 0.4, 6.2, 1.8, 2, '#ffffff'); R(x + 0.1, 6.6, 1, 1.5, E); } if (e === 'thin') R(x - 0.3, 7.5, 1.6, 0.5, E);
      if (e === 'smile') { R(x, 6.9, 1, 0.5, E); R(x - 0.5, 7.4, 0.5, 0.6, E); R(x + 1, 7.4, 0.5, 0.6, E); } if (e === 'sleepy') { R(x - 0.4, 7, 1.8, 0.4, K); R(x, 7.4, 1, 0.7, E); }
      if (e === 'fierce') { R(s < 0 ? x - 0.5 : x + 0.5, 6.5, 1, 0.5, K); R(s < 0 ? x + 0.4 : x - 0.4, 6.9, 1, 0.5, K); R(x, 7.2, 1, 0.8, E); } if (e === 'spark') { R(x - 0.3, 6.4, 1.6, 2, E); R(x + 0.4, 6.5, 0.7, 0.7, '#ffffff'); } if (e === 'lash') { R(x, 7, 0.9, 1.2, E); R(s < 0 ? x - 0.8 : x, 6.7, 1.7, 0.4, K); } }); }
    if (L.br > 1) both((x, s) => { const up = (L.br === 2) === (s < 0); R(x - 0.4, up ? 5.7 : 6.1, 1, 0.6, H); R(x + 0.5, up ? 6.1 : 5.7, 1, 0.6, H); });
    const v = L.bd, x = 4 + t, m = L.mo; if (v === 'full') R(1 + t, 8.6, 8 - t, 2.4, H); if (v === 'must') R(3 + t, 8.3, 4, 0.7, H); if (v === 'goat') { R(x, 9.9, 2, 1.7, H); R(x - 0.6, 8.4, 3.2, 0.4, H); } if (v === 'stub') { R(1 + t, 9.4, 8 - t, 1.6, L.SD); R(x, 9, 2, 0.8, M); }
    if (v === 'full' && m === 'base') R(x, 9.2, 2, 0.7, M);
    if (m !== 'base') { R(x - 0.2, 8.9, 2.4, 1, v === 'full' ? H : v === 'stub' ? L.SD : S); if (m === 'smile') { R(x, 9.3, 2, 0.6, M); R(x - 0.7, 8.8, 0.7, 0.6, M); R(x + 2, 8.8, 0.7, 0.6, M); } if (m === 'grin') { R(x - 0.7, 8.7, 3.4, 1.4, MD); R(x - 0.4, 8.7, 2.8, 0.7, '#ffffff'); } if (m === 'flat') R(x - 0.6, 9.2, 3.2, 0.4, MD); if (m === 'sad') { R(x, 9, 2, 0.6, M); R(x - 0.7, 9.5, 0.7, 0.6, M); R(x + 2, 9.5, 0.7, 0.6, M); } if (m === 'open') { R(x, 8.7, 2, 1.7, MD); R(x + 0.3, 9.8, 1.4, 0.6, '#e0736b'); } if (m === 'gum') { R(x - 0.6, 8.5, 3.2, 2.6, '#ff9ec2'); R(x - 0.1, 8.9, 0.8, 0.8, '#ffffff'); } }
    const c = L.deco; if (c === 'black') { R(2 + t, 8.2, 1.8, 0.6, K); R(6 + t, 8.2, 1.8, 0.6, K); } if (c === 'freck') for (const [i, j] of [[1.6, 8.2], [2.6, 8.6], [6.6, 8.6], [7.6, 8.2]]) R(i + t, j, 0.5, 0.5, '#b06a45'); if (c === 'scar') { R(7.4 + t * 0.6, 7.8, 0.5, 2.2, '#a8443c'); R(6.9 + t * 0.6, 8.4, 1.5, 0.4, '#a8443c'); R(6.9 + t * 0.6, 9.2, 1.5, 0.4, '#a8443c'); } if (c === 'band') { R(6.4 + t, 8.2, 2.2, 1, '#f2d9a8'); R(7.2 + t, 8.4, 0.6, 0.6, '#d9b57a'); } if (c === 'mole') R(6.8 + t, 9.1, 0.5, 0.5, K);
    const g = L.gl; if (g === 'sun') { R(1 + t, 6.6, 8 - t, 0.6, K); R(2 + t, 6.6, 2.6, 1.8, K); R(5.4 + t, 6.6, 2.6, 1.8, K); } if (g === 'glass') { const F = '#3a3f4c'; R(4.4 + t, 7, 1, 0.4, F); for (const i of [1.8 + t, 5.3 + t]) { R(i, 6.2, 2.8, 0.4, F); R(i, 8.3, 2.8, 0.4, F); R(i, 6.2, 0.4, 2.4, F); R(i + 2.4, 6.2, 0.4, 2.4, F); } } if (g === 'gogg') { R(1, 6.6, 8 + t, 0.9, '#e07a1f'); R(1.7 + t, 6, 6.8, 2.6, '#e07a1f'); R(2.2 + t, 6.5, 5.8, 1.5, '#8fe0f2'); R(2.7 + t, 6.7, 1.4, 0.5, '#ffffff'); both(i => R(i, 7, 0.9, 1, E)); }
  }
  function look0(p, tm) { const u = Uni.of(tm); return Object.assign({ left: p.hand === 'L', key: tm.short + p.name + '|' + u.usig, trim: tm.trim }, u, faceOf(p.name)); }   // 유니폼은 uniform.js

  // 큰 머리 (초상화 칸 11×11, u = 한 칸 크기). turn: 타자 — 얼굴이 투수 쪽(오른쪽)으로 돌고 헬멧 귀덮개가 보인다
  function head(c, L, x0, y0, u, turn) {
    x0 = Math.round(x0); y0 = Math.round(y0); const q = v => Math.round(v * u), R = (x, y, w, h, col) => { c.fillStyle = col; const a = q(x), b = q(y); c.fillRect(x0 + a, y0 + b, Math.max(1, q(x + w) - a), Math.max(1, q(y + h) - b)); }, t = turn ? 1 : 0;
    R(1, 5, 8, 6, L.S); R(0, 7, 1, 2, L.S); R(9, 7, 1, 2, L.S); R(1, 10, 8, 1, L.SD); R(1, 5, 1 + t, 2, L.H); if (!t) R(8, 5, 1, 2, L.H);
    R(1, 1, 8, 4, L.cap); R(2, 0, 6, 1, L.cap); R(1, 3, 8, 1, shade(L.cap, 0.88)); R(0, 4, 11, 1, L.cap); R(8, 4, 3, 1, L.capD); R(4 + t, 2, 2, 1, L.mk || '#ffffff');
    if (t) { R(0, 5, 2.5, 3.5, L.cap); R(0.8, 6, 0.8, 1, L.capD); }
    const e = Math.max(1, Math.round(u * 0.9)), eye = x => { c.fillStyle = '#1b1b1b'; c.fillRect(x0 + q(x), y0 + q(7), e, Math.max(e, Math.round(u * 1.15))); }; eye(3 + t); eye(6 + t);
    if (L.brow) { R(2 + t, 6, 2, 0.6, L.H); R(6 + t, 6, 2, 0.6, L.H); } if (L.beard) R(2 + t, 10, 6, 1, L.H); if (L.blush) { R(2 + t, 8.4, 1, 0.8, '#e98a7a'); R(7 + t, 8.4, 1, 0.8, '#e98a7a'); }
    R(4 + t, 9, 2, 0.8, '#9b4a3a'); if (L.fx) { extra(R, L, t ? 3 : 4); }
  }

  // ---------- 붓 ----------
  function brush(c) {
    const dot = (x, y, w, col) => { c.fillStyle = col; c.fillRect(Math.round(x - w / 2), Math.round(y - w / 2), w, w); };
    const line = (a, b, w, col) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.5)); for (let i = 0; i <= n; i++) dot(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, w, col); };
    const limb = (a, b, w, col, dk) => { line([a[0] + 0.8, a[1]], [b[0] + 0.8, b[1]], w, dk); line(a, b, w - 1, col); };
    const map = (rows, x, y, pal) => rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (pal[r[i]]) { c.fillStyle = pal[r[i]]; c.fillRect(Math.round(x) + i, Math.round(y) + j, 1, 1); } });
    return { dot, line, limb, map };
  }
  function outline(cv) {   // 바깥 테두리 1칸
    const c = cv.getContext('2d'), w = cv.width, h = cv.height, im = c.getImageData(0, 0, w, h), d = im.data, on = i => d[i * 4 + 3] > 0, add = [];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!on(i) && (on(i - 1) || on(i + 1) || on(i - w) || on(i + w))) add.push(i); }
    for (const i of add) { d[i * 4] = 27; d[i * 4 + 1] = 24; d[i * 4 + 2] = 38; d[i * 4 + 3] = 255; }
    c.putImageData(im, 0, 0);
    return cv;
  }

  // ---------- 자세 보간 ----------
  const lerpV = (a, b, t) => { const o = {}; for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * t) : a[k] + (b[k] - a[k]) * t; return o; };
  function poseAt(keys, t) {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { let u = (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]); u = u * u * (3 - 2 * u); return lerpV(keys[i - 1][1], keys[i][1], u); }
    return keys[keys.length - 1][1];
  }

  // ---------- 투수 (정면, 오른손 기준: 던지는 팔이 화면 왼쪽) ----------
  // y는 땅에서 위로. T 던지는 팔 · G 글러브 팔 · P 축발 · S 내딛는 발 [무릎, 발]
  const REL = 0.76;   // 공이 손을 떠나는 때
  const SLOT_POSE = {
    over: { cN: [1, 28], cE: [-10, 30], cH: [-13, 46], rN: [6, 26], rE: [-9, 38], rH: [-8, 52] },
    three: { cN: [1, 28], cE: [-9, 29], cH: [-14, 37], rN: [4, 26], rE: [-6, 31], rH: [-12, 39] },
    side: { cN: [-1, 26], cE: [-11, 25], cH: [-19, 27], rN: [0, 23], rE: [-10, 23], rH: [-21, 23] },
    under: { cN: [-3, 23], cE: [-12, 19], cH: [-19, 13], rN: [-5, 18], rE: [-12, 11], rH: [-19, 5] },
  };
  function pitchKeys(slot, kick) {
    const s = SLOT_POSE[slot], up = kick === 'high' ? 8 : kick === 'quick' ? -7 : 0;
    const set = { hip: [0, 19], neck: [0, 32], Te: [-8, 23], Th: [-1, 22], Ge: [8, 23], Gh: [1, 22], Pk: [-3, 10], Pf: [-4, 0], Sk: [3, 10], Sf: [4, 0] };
    const lift = { hip: [-1, 20], neck: [-2 - (up > 0 ? 1 : 0), 33], Te: [-7, 27], Th: [-1, 25], Ge: [6, 26], Gh: [1, 25], Pk: [-2, 10], Pf: [-3, 0], Sk: [6, 25 + up], Sf: [4, 15 + up * 0.8] };
    const stride = { hip: [2, 16], neck: [slot === 'under' ? -3 : 0, slot === 'under' ? 26 : 29], Te: [-9, 25], Th: [-13, 18], Ge: [9, 28], Gh: [14, 27], Pk: [-4, 8], Pf: [-6, 0], Sk: [8, 12], Sf: [9, -2] };
    const legs = { Pk: [-3, 7], Pf: [-7, 1], Sk: [8, 8], Sf: [8, -5] };
    const cock = Object.assign({ hip: [3, 14], neck: s.cN, Te: s.cE, Th: s.cH, Ge: [10, 25], Gh: [14, 22] }, legs);
    const rel = Object.assign({ hip: [4, 13], neck: s.rN, Te: s.rE, Th: s.rH, Ge: [9, 20], Gh: [7, 16] }, legs);
    const fol = { hip: [5, 14], neck: slot === 'under' ? [2, 26] : [7, 23], Te: slot === 'under' ? [2, 24] : [4, 15], Th: slot === 'under' ? [6, 33] : [11, 8], Ge: [11, 20], Gh: [13, 23], Pk: [-1, 12], Pf: [-6, 11], Sk: [8, 7], Sf: [8, -5] };
    const end = { hip: [4, 17], neck: [4, 29], Te: [-3, 21], Th: [0, 15], Ge: [10, 22], Gh: [10, 21], Pk: [0, 9], Pf: [-1, -3], Sk: [8, 9], Sf: [9, -5] };
    const K = [[0, set], [0.34, lift]]; if (kick === 'pause') { K[1][0] = 0.24; K.push([0.33, Object.assign({}, lift, { Sk: [5, 20], Sf: [3, 9] })], [0.43, lift]); }
    K.push([0.6, stride], [0.69, cock], [REL, rel], [0.88, fol], [1, end]); return K;
  }
  const keyMemo = {}, frames = new Map();
  const memo = (k, f) => { let v = frames.get(k); if (!v) { if (frames.size > 1500) frames.clear(); v = f(); frames.set(k, v); } return v; };
  // 선수는 작은 칸에 그린 뒤 2배로 키운다: 얼굴과 몸의 도트 크기가 같아진다
  const big2 = cv => { const o = mk(cv.width * 2, cv.height * 2), c = o.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(outline(cv), 0, 0, o.width, o.height); return o; };
  const PO = [40, 72], PN = 16;   // 발 위치(키운 뒤) · 동작 장수
  const pX = 0.5, pT = 0.62, pY = 0.375;   // 자세 → 칸: 몸은 짧게, 던지는 팔은 길게
  function pitcher(L, slot, kick, t) {
    const q = Math.round(Math.max(0, Math.min(1, t)) * PN), id = slot + kick, keys = keyMemo[id] || (keyMemo[id] = pitchKeys(slot, kick));
    return memo('p' + L.key + id + q, () => {
      const u = q / PN, cv = mk(40, 40), c = cv.getContext('2d'), b = brush(c), k = poseAt(keys, u), at = (p, kx) => [20 + p[0] * (kx || pX), 36 - p[1] * pY], hip = at(k.hip), nk = at(k.neck);
      const leg = F => { const kn = at(k[F + 'k'], 0.6), f = at(k[F + 'f'], 0.6), h = [hip[0] + (F === 'P' ? -1.5 : 1.5), hip[1] + 1]; b.line(h, kn, 3, L.W); b.line(kn, f, 3, L.W); b.dot(f[0], f[1] - 1, 3, L.sock); c.fillStyle = '#1b1b1b'; c.fillRect(Math.round(f[0]) - 2, Math.round(f[1]), 4, 2); };
      const arm = (E, H, s, kx) => { const a = [nk[0] + s * 3, nk[1] + 2], e = at(E, kx), h = at(H, kx); b.line(a, e, 3, L.J); b.line(e, h, 2, L.S); b.dot(h[0], h[1], 3, L.S); };
      const front = u >= 0.2 && u <= 0.45;   // 다리를 든 동안은 다리가 몸 앞에
      leg('P'); if (u > 0.62) arm(k.Te, k.Th, -1, pT); if (!front) leg('S');
      for (let y = Math.round(nk[1]), y1 = Math.round(hip[1]) + 1; y <= y1; y++) { const v = (y - nk[1]) / Math.max(1, y1 - nk[1]), x = Math.round(nk[0] + (hip[0] - nk[0]) * v) - 4; c.fillStyle = y === y1 ? L.cap : L.J; c.fillRect(x, y, 8, 1); if (y < y1) { c.fillStyle = L.cap; c.fillRect(x + 4, y, 1, 1); c.fillStyle = L.JD; c.fillRect(x + 7, y, 1, 1); } }
      if (front) leg('S');
      head(c, L, nk[0] - 5, nk[1] - 10, 1);
      arm(k.Ge, k.Gh, 1); if (u <= 0.62) arm(k.Te, k.Th, -1, u < 0.45 ? pX : pT);
      const g = at(k.Gh); b.dot(g[0], g[1], 4, '#7a4a2a'); b.dot(g[0], g[1], 2, '#a86a3c');
      if (u > 0.45 && u < REL) { const h = at(k.Th, pT); b.dot(h[0], h[1] - 1, 2, '#ffffff'); }
      return big2(cv);
    });
  }
  const release = slot => { const r = SLOT_POSE[slot].rH; return [r[0] * pT * 2, r[1] * pY * 2]; };

  // ---------- 타자 (포수 뒤에서, 오른손 타자 기준: 화면 왼쪽에 서서 오른쪽을 본다) ----------
  // N 목 · H 손 · A 배트 각도 · L 배트 보이는 길이 · F 앞발(투수 쪽) · B 뒷발
  const BAT_FORMS = {
    basic: { ko: '기본 자세', d: '흠이 없는 균형형', con: 0, pow: 0 }, kick: { ko: '레그킥', d: '다리를 높이 들어 힘을 싣는다', con: -4, pow: 7 }, tap: { ko: '토탭', d: '앞발을 살짝 찍어 정확하게', con: 5, pow: -4 },
    crouch: { ko: '웅크린 자세', d: '낮게 앉아 공을 오래 본다', con: 3, pow: -3 }, upright: { ko: '배트 세우기', d: '서서 배트를 높이 든다', con: -4, pow: 6 }, open: { ko: '오픈 스탠스', d: '앞발을 열어 공을 잘 본다', con: 3, pow: -2 }, flat: { ko: '배트 눕히기', d: '짧은 길로 빠르게 나온다', con: 4, pow: -3 },
    violin: { ko: '어깨에 걸치기', d: '투수를 마주 보고 배트를 어깨에 걸친다', con: 3, pow: -3 }, close: { ko: '두 발 모으기', d: '발과 손을 몸 앞에 모았다가 돌린다', con: 5, pow: -5 },
  };
  function batKeys(f) {
    let st = { hip: [0, 30], N: [3, 49], H: [-2, 46], A: 112, L: 25, Fk: [6, 17], Ff: [6, 5], Bk: [1, 15], Bf: [-6, 0] };
    if (f === 'bunt') { st = { hip: [-1, 26], N: [3, 44], H: [15, 45], A: 12, L: 24, Fk: [8, 15], Ff: [9, 5], Bk: [1, 14], Bf: [-7, 0] }; return { pre: [[0, st], [1, st]], sw: [[0, st], [1, st]] }; }
    if (f === 'crouch') st = { hip: [-3, 25], N: [5, 41], H: [-1, 40], A: 125, L: 25, Fk: [9, 15], Ff: [8, 5], Bk: [2, 13], Bf: [-8, 0] };
    if (f === 'upright') st = { hip: [0, 32], N: [1, 52], H: [-1, 54], A: 92, L: 27, Fk: [4, 18], Ff: [3, 5], Bk: [0, 16], Bf: [-4, 0] };
    if (f === 'open' || f === 'violin') st = Object.assign({}, st, { Ff: [-5, 7], Fk: [1, 19], Bf: [-3, 0], Bk: [3, 15], A: 118 });
    if (f === 'flat') st = Object.assign({}, st, { A: 166, L: 25, H: [-1, 45] });
    if (f === 'kick') st = Object.assign({}, st, { A: 104, H: [-3, 48] });
    const low = f === 'crouch' ? -5 : 0, up = f === 'kick' ? 13 : f === 'tap' ? 2 : 5;
    const load = { hip: [-2, 30 + low], N: [1, 49 + low], H: [-6, 47 + low], A: f === 'flat' ? 158 : 128, L: 25, Fk: [7, 18 + up], Ff: [f === 'tap' ? 2 : 4, 5 + up], Bk: [0, 15], Bf: [-6, 0] };
    const land = { hip: [0, 28 + low], N: [2, 47 + low], H: [-6, 45 + low], A: 140, L: 24, Fk: [9, 16], Ff: [9, 6], Bk: [2, 14], Bf: [-6, 0] };
    const mid = { hip: [2, 28 + low], N: [2, 47 + low], H: [5, 43 + low], A: 232, L: 14, Fk: [9, 17], Ff: [9, 6], Bk: [4, 13], Bf: [-5, 1] };
    const hit = { hip: [3, 28 + low], N: [1, 47 + low], H: [12, 48 + low], A: 354, L: 27, Fk: [9, 18], Ff: [9, 6], Bk: [5, 13], Bf: [-4, 2] };
    const thr = { hip: [3, 29 + low], N: [2, 48 + low], H: [13, 47 + low], A: 425, L: 19, Fk: [9, 18], Ff: [9, 6], Bk: [6, 13], Bf: [-3, 3] };
    const fin = { hip: [3, 30 + low], N: [3, 49 + low], H: [0, 51 + low], A: 505, L: 24, Fk: [9, 18], Ff: [9, 6], Bk: [6, 13], Bf: [-3, 3] };
    return { pre: [[0, st], [0.6, load], [1, land]], sw: [[0, land], [0.22, mid], [0.36, hit], [0.47, hit], [0.68, thr], [1, fin]] };
  }
  const BO = [52, 92], SWC = 0.4, BN = 12, bY = 0.36;   // SWC: 스윙 동작 중 맞는 순간
  // t: 준비 0~1, sw: 스윙 0~1 또는 null, dz: 맞히는 높이(도트), bob: 까딱임
  function batter(L, form, t, sw, dz, bob) {
    const q = sw == null ? Math.round(t * 8) : 100 + Math.round(sw * BN), z = sw == null ? 0 : Math.round((dz || 0) / 4) * 4, keys = keyMemo['b' + form] || (keyMemo['b' + form] = batKeys(form));
    return memo('b' + L.key + form + q + '/' + z + (bob ? 'b' : ''), () => {
      const u = (q - 100) / BN, cv = mk(64, 54), c = cv.getContext('2d'), b = brush(c), k = Object.assign({}, sw == null ? poseAt(keys.pre, q / 8) : poseAt(keys.sw, u));
      const back = form === 'bunt' ? 0 : sw == null ? 1 : Math.max(0, 1 - u / 0.2, (u - 0.75) / 0.25);   // 손을 뒤 어깨로 빼서 큰 얼굴을 가리지 않게
      k.H = [k.H[0] - 10 * back, k.H[1] - 5 * back + (bob ? 2 : 0)]; if (bob) k.A += 9;
      if (sw != null) { const w = form === 'bunt' ? 1 : Math.max(0, 1 - Math.max(0, Math.abs(u - SWC) - 0.06) / 0.2); k.H[1] += z * w; k.A += z * w * 0.7; }
      const at = p => [26 + p[0] * 0.5, 46 - p[1] * bY], hip = at(k.hip), nk = at(k.N), h = at(k.H);
      const leg = (K, F, s) => { const kn = at(K), f = at(F), a = [hip[0] + s, hip[1] + 1]; b.line(a, kn, 4, s > 0 ? L.WD : L.W); b.line(kn, f, 4, s > 0 ? L.WD : L.W); b.dot(f[0], f[1] - 1, 4, L.sock); c.fillStyle = '#1b1b1b'; c.fillRect(Math.round(f[0]) - 2, Math.round(f[1]), 6, 2); };
      const a = k.A * Math.PI / 180, bat = () => { const n = k.L * 0.62, e = [h[0] + Math.cos(a) * n, h[1] - Math.sin(a) * n], m = [h[0] + (e[0] - h[0]) * 0.4, h[1] + (e[1] - h[1]) * 0.4]; b.line(h, m, 2, '#8a5a2c'); b.line(m, e, 3, '#d9b26b'); };
      const arm = (sx, sy, col) => { const s = [nk[0] + sx, nk[1] + sy]; b.line(s, h, 3, col); };
      const away = sw != null && u > 0.55 && u < 0.85;
      leg(k.Fk, k.Ff, 2); if (away) bat(); arm(3, 3, L.JD);
      const y0 = Math.round(nk[1]), y1 = Math.round(hip[1]) + 1; for (let y = y0; y <= y1; y++) { const v = (y - y0) / Math.max(1, y1 - y0), x = Math.round(nk[0] + (hip[0] - nk[0]) * v) - 5; c.fillStyle = y === y1 ? L.cap : L.J; c.fillRect(x, y, 10, 1); if (y < y1) { c.fillStyle = L.JD; c.fillRect(x + 8, y, 2, 1); } }
      if (!L.left) digits(c, hash(L.key) % 9 + 1, Math.round((nk[0] + hip[0]) / 2) - 2, y0 + 2, L.cap);
      leg(k.Bk, k.Bf, -2);
      head(c, L, nk[0] - 6, nk[1] - 15, 1.45, true);
      if (!away) bat(); arm(-4, 3, L.J); b.dot(h[0], h[1], 3, L.S);
      return big2(cv);
    });
  }
  const DGR = [[7, 5, 5, 5, 7], [2, 6, 2, 2, 7], [7, 1, 7, 4, 7], [7, 1, 3, 1, 7], [5, 5, 7, 1, 1], [7, 4, 7, 1, 7], [7, 4, 7, 5, 7], [7, 1, 2, 2, 2], [7, 5, 7, 5, 7], [7, 5, 7, 1, 7]];
  function digits(c, n, x, y, col) { c.fillStyle = col; String(n).split('').forEach((d, i) => DGR[+d].forEach((r, j) => { for (let k = 0; k < 3; k++) if (r & (4 >> k)) c.fillRect(x + i * 4 + k, y + j, 1, 1); })); }

  // ---------- 포수 (뒷모습, 앉은 자세) ----------
  function catcher(L, mx, my) {   // mx,my: 미트 위치 (발 기준 도트)
    const X = Math.round(mx / 2), Y = Math.round(my / 2);
    return memo('c' + L.key + X + ',' + Y, () => {
      const cv = mk(48, 44), c = cv.getContext('2d'), b = brush(c), o = [24, 40], R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(o[0] + x, o[1] - y, w, h); }, m = [o[0] + X, o[1] - Y];
      b.line([o[0] - 4, o[1] - 9], m, 3, L.J); b.dot(m[0], m[1], 6, '#7a4a2a'); b.dot(m[0], m[1], 4, '#a86a3c'); b.dot(m[0], m[1], 2, '#7a4a2a');
      R(-9, 5, 5, 4, L.W); R(4, 5, 5, 4, L.W); R(-9, 2, 4, 2, L.cap); R(5, 2, 4, 2, L.cap); R(-9, 0, 4, 1, '#1b1b1b'); R(5, 0, 4, 1, '#1b1b1b');
      R(-5, 10, 10, 8, L.J); R(3, 10, 2, 8, L.JD); R(-5, 2, 10, 1, L.cap); for (let i = 0; i < 6; i++) { R(-3 + i, 9 - i, 1, 1, L.cap); R(2 - i, 9 - i, 1, 1, L.cap); } R(5, 9, 3, 5, L.J); R(5, 4, 3, 2, L.S);
      R(-6, 14, 12, 4, L.H); R(-7, 14, 1, 2, L.S); R(6, 14, 1, 2, L.S); R(-6, 20, 12, 6, L.cap); R(-5, 21, 10, 1, L.cap); R(4, 20, 2, 6, L.capD); R(-3, 19, 2, 1, '#ffffff'); R(-6, 16, 12, 1, '#1b1b1b');
      return big2(cv);
    });
  }

  // ---------- 위에서 본 장면의 작은 선수 ----------
  const MINI = { a: ['.JJJJJJ.', 'JJJCCJJJ', 'S.JJJJ.G', '..WWWW..', '..W..W..', '.KK..KK.'], q: ['........', '.JJJJJJ.', 'JJJCCJJJ', 'S.WWWW.G', '.WW..WW.', 'KK....KK'], b: ['.JJJJJJ.', 'SJJCCJJG', '..JJJJ..', '.WWWWW..', 'KK...W..', '.....KK.'] };
  const mini = (L, f, glove, back) => memo('m' + L.key + f + (glove ? 1 : 0) + (back ? 1 : 0), () => {
    const cv = mk(15, 20), c = cv.getContext('2d'), P = { C: back ? L.JD : L.cap, S: L.S, K: '#1b1826', J: L.J, G: glove ? '#8a4d22' : L.S, W: L.W }, body = f === 'b' || f === 'dive' || f === 'slide' ? 'b' : f === 'low' || f === 'ready' ? 'q' : 'a', R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); }, hy = f === 'b' ? 1 : f === 'low' ? 4 : f === 'ready' ? 3 : 2;
    brush(c).map(MINI[body], 3, 12, P); if (back) backHead(c, L, 2, hy); else head(c, L, 2, hy, 1);
    const g = (x, y) => { R(x, y, 3, 3, '#8a4d22'); R(x + 1, y, 1, 2, '#c98a52'); };
    if (f === 'up') { R(11, 9, 2, 4, L.J); R(11, 7, 2, 2, L.S); g(11, 4); } if (f === 'low') g(11, 15); if (f === 'hold') { g(9, 13); R(9, 13, 1, 1, '#ffffff'); } if (f === 'throw') { R(1, 12, 3, 2, L.J); R(0, 11, 2, 2, L.S); g(11, 13); } if (f === 'down') { R(1, 13, 2, 2, L.S); R(11, 13, 2, 2, L.S); }
    if (f !== 'dive' && f !== 'slide') return outline(cv);
    const o = mk(24, 17), d = o.getContext('2d'); d.imageSmoothingEnabled = false; d.translate(12, 8.5); d.rotate(f === 'dive' ? Math.PI / 2 : -Math.PI / 2); d.drawImage(cv, -7.5, -10); d.setTransform(1, 0, 0, 1, 0, 0); if (f === 'dive') { d.fillStyle = '#8a4d22'; d.fillRect(20, 9, 3, 3); } return outline(o);
  });
  function backHead(c, L, x, y) { const R = (a, b, w, h, col) => { c.fillStyle = col; c.fillRect(x + a, y + b, w, h); }; R(1, 5, 8, 6, L.H); R(2, 9, 6, 2, L.S); R(0, 7, 1, 2, L.S); R(9, 7, 1, 2, L.S); R(1, 1, 8, 4, L.cap); R(2, 0, 6, 1, L.cap); R(1, 4, 8, 1, L.capD); R(4, 3, 2, 1, L.H); }

  Art = { CZ, extra, look, head, digits, BAT_FORMS, shade };
})();

// ===== uniform =====
// 유니폼 (사용자 요청 2026-12-27): 팀마다 기본 유니폼이 조금씩 다르고, 우리 팀은 홈 · 원정을 직접 꾸민다. 겉모습만 바뀌고 판정에는 영향이 없다
// 고른 값은 'gg_uni'에 저장하고, 모드마다 따로 만든 것은 이름표를 붙여 저장한다(js/own.js). 'd' 팀 기본 · 't' 팀 색 · 숫자는 PAL 의 색. 그림은 Art.look 이 of(tm) 을 읽어 Rig 에 넘긴다
// tm.mine 우리 팀 · tm.away 원정 · tm.name 팀 이름(없으면 무늬 없는 기본)
(function () {
  const $ = id => document.getElementById(id);
  const PAL = [['#f6f3ea', '흰색'], ['#efe2bf', '크림색'], ['#c9ced8', '회색'], ['#6b7285', '진회색'], ['#23262f', '검정'], ['#1b2a55', '남색'], ['#2456b8', '파랑'], ['#6fb3e8', '하늘색'], ['#14707c', '청록'], ['#1f7a45', '초록'], ['#c8202f', '빨강'], ['#7d1a2c', '자주색'], ['#ef6c1a', '주황'], ['#f2c230', '노랑'], ['#6a2f9a', '보라'], ['#ee86b2', '분홍']];
  const PAT = [['no', '민무늬'], ['pin', '세로 줄'], ['hoop', '가로 줄'], ['chest', '가슴 띠'], ['yoke', '어깨 배색'], ['side', '옆선']];
  const F = {
    top: ['상의', [['pat', '무늬', PAT], ['jc', '상의 색'], ['sl', '소매 색'], ['us', '언더셔츠', 'no'], ['pt', '무늬 · 등번호 색']]],
    bot: ['하의', [['pc', '하의 색'], ['pl', '옆줄', [['no', '없음'], ['on', '있음']]], ['sk', '양말 색']]],
    cap: ['모자', [['cc', '모자 색'], ['br', '챙 색'], ['mk', '모자 마크 색']]],
  };
  const KS = Object.values(F).flatMap(x => x[1].map(y => y[0])), BASE = () => Object.fromEntries(KS.map(k => [k, 'd']));
  const PRE = [['팀 기본', {}], ['줄무늬', { pat: 'pin', jc: '0', pt: 't', pc: '0' }], ['팀 색', { jc: 't', sl: 't', pc: '0', pt: '0' }], ['올 블랙', { jc: '4', sl: '4', pc: '4', pt: '13', cc: '4', br: '13', mk: '13', sk: '4' }], ['옛날식', { pat: 'chest', jc: '1', sl: 't', pc: '1', pt: 't', pl: 'on' }], ['하늘 원정', { pat: 'side', jc: '7', sl: '7', pc: '7', pt: '5', pl: 'on' }]];
  let TC = null;   // 팀 색도 고르는 화면(랭킹전 구단)에서 고른 색을 알려 줄 곳
  let C = null, sd = 'h', tab = 'pre', col = '#0f766e', sig = '', LK = null;
  const okV = (k, v) => { const f = Object.values(F).flatMap(x => x[1]).find(x => x[0] === k), o = f[2]; return v === 'd' || (Array.isArray(o) ? o.some(x => x[0] === v) : v === 't' || !!PAL[v]); };
  let X = null; const PLAIN = { h: BASE(), a: BASE() };   // X: 작은 그림을 그리는 동안만 쓰는 값
  function parse(o) { const C = { h: BASE(), a: BASE() }; for (const s of ['h', 'a']) for (const k of KS) if (o[s] && typeof o[s][k] === 'string' && okV(k, o[s][k])) C[s][k] = o[s][k]; return C; }
  const box = Own('gg_uni', parse), get = k => box.get(k) || PLAIN, save = () => box.put(C);
  const need = () => { C = box.own(); if (!C) { const o = get(); C = { h: Object.assign({}, o.h), a: Object.assign({}, o.a) }; save(); } };
  const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  // 팀 기본: 무늬 · 소매 · 옆줄만 다르다. 바탕은 늘 홈 흰색, 원정 회색이라 두 팀이 헷갈리지 않는다
  const TEAM = [[/^LG/, 'pin'], [/두산/, 'side', 1], [/키움/, 'yoke'], [/^KT/, 'no', 1, 1], [/SSG/, 'side', 0, 1], [/삼성/, 'yoke', 0, 1], [/KIA/, 'no', 1], [/^NC/, 'pin', 1], [/한화/, 'chest', 1], [/롯데/, 'side', 1, 1]];
  function team(tm) { if (!tm.name) return ['no', 0, 0]; const x = TEAM.find(t => t[0].test(tm.name)); if (x) return [x[1], x[2], x[3]]; const h = hash(tm.name); return [['no', 'pin', 'side', 'yoke', 'no', 'chest'][h % 6], h >> 4 & 1, h >> 6 & 1]; }
  const lum = h => [1, 3, 5].reduce((a, i, n) => a + parseInt(h.substr(i, 2), 16) * [0.3, 0.59, 0.11][n], 0), far = (a, b) => [1, 3, 5].reduce((s, i) => s + Math.abs(parseInt(a.substr(i, 2), 16) - parseInt(b.substr(i, 2), 16)), 0) > 90;
  function of(tm) {   // tm.sch 고등학교 유니폼(js/school.js). 예전에 유니폼까지 만든 인생은 그 유니폼 그대로
    if (tm.sch && !(tm.mine && (tm.uk ? box.read(tm.uk) : box.own()))) return School.kit(tm.sch);
    const [p, s, l] = team(tm), u = tm.mine ? (X || get(tm.uk))[tm.away ? 'a' : 'h'] : null, v = k => u ? u[k] : 'd', c = (k, d) => { const x = v(k); return x === 'd' ? d : x === 't' ? tm.cap : PAL[x][0]; }, sh = Art.shade;
    const J = c('jc', tm.jersey), pat = v('pat') === 'd' ? p : v('pat'); let PT = c('pt', tm.cap); if (!far(PT, J)) PT = lum(J) > 128 ? '#23262f' : '#f6f3ea';   // 바탕과 같은 색이면 등번호가 안 보인다
    const SL = c('sl', v('jc') !== 'd' ? J : s ? tm.cap : J), W = c('pc', tm.pants), cap = c('cc', tm.cap), pl = v('pl') === 'd' ? l : v('pl') === 'on'; let PLC = PT; if (!far(PLC, W)) PLC = lum(W) > 128 ? '#23262f' : '#f6f3ea';
    const o = { J, JD: sh(J, 0.78), SL, SLD: sh(SL, 0.78), W, WD: sh(W, 0.76), pat, PT, PL: pl ? PLC : null, US: v('us') === 'd' ? null : c('us', null), cap, capD: v('br') === 'd' ? sh(cap, 0.7) : c('br', cap), mk: c('mk', '#ffffff'), sock: c('sk', sh(tm.cap, 0.85)) }; o.usig = Object.values(o).join(); return o;
  }

  // ---------- 꾸미기 화면 ----------
  const me = (s, u) => { const T = Data.teams()[1], t = Object.assign({}, T, { cap: col, name: '', short: 'UNI', mine: 1, away: s === 'a' ? 1 : 0, jersey: s === 'a' ? '#c9ced8' : '#f6f3ea', pants: s === 'a' ? '#b4bac6' : '#ebe7da' }); X = u ? { h: u, a: u } : C; const ch = Custom.get(), L = Art.look(ch ? { name: ch.n, hand: 'R', cz: ch } : { name: '내 선수', hand: 'R' }, t); X = null; return L; };
  const row = ([k, ko, o]) => { const cur = C[sd][k]; return `<h2>${ko}</h2><div class="czr">` + (Array.isArray(o) ? [['d', '팀 기본'], ...o].map(([v, t]) => `<button class="czb${cur === v ? ' on' : ''}" data-un="${k}" data-v="${v}" aria-pressed="${cur === v}">${t}</button>`).join('') : `<button class="czb${cur === 'd' ? ' on' : ''}" data-un="${k}" data-v="d" aria-pressed="${cur === 'd'}">${o === 'no' ? '없음' : '팀 기본'}</button><button class="czb${cur === 't' ? ' on' : ''}" data-un="${k}" data-v="t" aria-pressed="${cur === 't'}">팀 색</button>` + PAL.map(([h, t], i) => `<button class="czc${cur === String(i) ? ' on' : ''}" style="background:${h}" data-un="${k}" data-v="${i}" aria-label="${ko} ${t}" aria-pressed="${cur === String(i)}"></button>`).join('')) + '</div>'; };
  const same = u => KS.every(k => C[sd][k] === (u[k] || 'd'));
  function opts() {
    const e = $('uno'); if (!e) return; const seg = (L, cur, k) => `<div class="czt">${L.map(([v, t]) => `<button class="${cur === v ? 'on' : ''}" data-un="${k}" data-v="${v}" aria-pressed="${cur === v}">${t}</button>`).join('')}</div>`;
    e.innerHTML = seg([['h', '홈 유니폼'], ['a', '원정 유니폼']], sd, 'side') + seg([['pre', '모음'], ...Object.entries(F).map(([k, x]) => [k, x[0]])], tab, 'tab') + (tab === 'pre' ? `${TC ? `<h2>팀 색</h2><div class="czr">${PAL.map(([h, t], i) => i < 3 ? '' : `<button class="czc${col === h ? ' on' : ''}" style="background:${h}" data-un="tc" data-v="${i}" aria-label="팀 색 ${t}" aria-pressed="${col === h}"></button>`).join('')}</div><h2>유니폼</h2>` : ''}<div class="czr unp">${PRE.map(([t, u], i) => `<button class="czo${same(u) ? ' on' : ''}" data-un="pre" data-v="${i}" aria-pressed="${same(u)}"><canvas data-up="${i}" width="72" height="80"></canvas>${t}</button>`).join('')}</div>` : F[tab][1].map(row).join('')); minis();
  }
  // o: 모드에서 부를 때 { h 제목, end 아래 단추, nt 설명 }
  function html(c, o) { need(); tab = 'pre'; sd = 'h'; o = o || { h: '유니폼 꾸미기', end: '<button class="big" data-a="start">이 유니폼으로 3이닝 경기</button><div class="row"><button class="plain" data-a="char">캐릭터 만들기</button><button class="plain" data-a="set">설정으로</button></div>', nt: '' }; TC = o.tc || null; if (/^#[0-9a-f]{6}$/i.test(c || '')) col = c; sig = ''; return `<div class="card set czz${o.mk ? " mk" : ""}"><h1>${o.h}</h1><div class="cols"><div class="czl"><canvas id="unv" width="320" height="150" role="img" aria-label="유니폼 미리 보기: 앞모습, 타격, 뒷모습"></canvas><div class="row"><button class="plain" data-un="copy">${'다른 쪽에도 똑같이'}</button><button class="plain" data-un="reset">팀 기본으로</button></div></div><div id="uno"></div></div><div class="end">${o.end}<small class="nt">${o.nt}</small></div></div>`; }
  const spr = (L, k, v, o) => Rig.sprite(['UN', L.key, k].join('|'), () => ({ L, v, o }));
  function minis() { document.querySelectorAll('#cover canvas[data-up]').forEach(cv => { const c = cv.getContext('2d'), L = me(sd, Object.assign(BASE(), PRE[+cv.dataset.up][1])); c.imageSmoothingEnabled = false; c.fillStyle = '#5a9a58'; c.fillRect(0, 0, 72, 80); c.fillStyle = 'rgba(20,20,20,.25)'; c.fillRect(24, 70, 24, 4); Rig.put(c, spr(L, 'm', Rig.flat(Rig.STAND), { yaw: 180, tilt: 0.3, k: 1.15, hu: 1.2 }), 36, 72, 1.5); }); }
  function paint(now) {
    const cv = $('unv'); if (!cv) return; const s = sd + col + JSON.stringify(C[sd]); if (s !== sig) { sig = s; LK = me(sd); }
    const c = cv.getContext('2d'), B = Rig.batTracks('basic'), t = now / 1000 % 3.2, sw = View.SWMS / 1000; c.imageSmoothingEnabled = false; c.fillStyle = '#4d9b4b'; c.fillRect(0, 0, 320, 150); c.fillStyle = '#b98358'; c.fillRect(0, 116, 320, 20);
    const put = (k, v, o, x) => { c.fillStyle = 'rgba(20,20,20,.25)'; c.fillRect(x - 24, 131, 48, 7); Rig.put(c, spr(LK, k, v, o), x, 134, 3); }; let K = B.wag, u = Math.floor(t * 10) / 10, k = 'w'; if (t >= 1.9 + sw) { K = B.gob; u = Math.floor((t - 1.9 - sw) * 15) / 15; k = 'g'; } else if (t >= 1.9) { K = B.sw; u = Math.round((t - 1.9) / sw * 15) / 15; k = 's'; } else if (t >= 1) { K = B.pre; u = Math.round((t - 1) / 0.9 * 20) / 20; k = 'p'; }
    put('f', Rig.flat(Rig.STAND), { yaw: 180, tilt: 0.3, k: 1.25, hu: 1.3 }, 54); put('b' + k + u, Rig.sample(K, u), { yaw: 42, tilt: 0.3, k: 1.25, hu: 1.4, helm: true, bat: true, num: 7 }, 158); put('r', Rig.pose(Rig.pitchClip('three', 'normal'), 0).v, { yaw: 340, tilt: 0.3, k: 1.25, hu: 1.3, num: 7 }, 266);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-un]'); if (!b || !C) return; const k = b.dataset.un, v = b.dataset.v, y = $('cover').scrollTop; if (k === 'side') sd = v; else if (k === 'tc' && TC) { col = PAL[+v][0]; TC(col); } else if (k === 'tab') tab = v; else if (k === 'copy') C[sd === 'h' ? 'a' : 'h'] = Object.assign({}, C[sd]); else if (k === 'reset') C[sd] = BASE(); else if (k === 'pre') C[sd] = Object.assign(BASE(), PRE[+v][1]); else if (KS.includes(k) && okV(k, v)) C[sd][k] = v;
    if (k !== 'side' && k !== 'tab') save(); if (k === 'copy') { b.textContent = '똑같이 맞췄다'; setTimeout(() => { b.textContent = '다른 쪽에도 똑같이'; }, 1200); } opts(); $('cover').scrollTop = y; const f = document.querySelector(`[data-un="${k}"]${v != null ? `[data-v="${v}"]` : ''}`); if (f) f.focus({ preventScroll: true });
  });
  Uni = { PAL, own: box.own, has: k => !!box.read(k), drop: box.del, of, html, opts, paint, get on() { return !!$('unv'); } };
})();

// ===== school =====
// 고등학교 유니폼 (사용자 요청 2026-12-28): 인생모드의 학교마다 다른 유니폼을 하나씩 정해 두었다. 실제 학교 유니폼을 옮긴 것이 아니라 지어낸 것이다
// 이름 → [학교 색, 둘째 색, 상의, 소매, 하의, 무늬, 바지 옆줄, 모자]. 숫자는 Uni.PAL 의 색. 표에 없는 '○○고'는 이름으로 정한다. 겉모습일 뿐 판정에는 영향이 없다
(function () {
  const L = {
    덕수고: [5, 13, 0, 0, 0, 'pin', 0, 5], 경남고: [10, 0, 10, 10, 0, 'no', 1, 10], 광주일고: [11, 13, 1, 11, 1, 'chest', 0, 11], 휘문고: [6, 0, 0, 6, 0, 'no', 1, 6], 부산고: [8, 0, 8, 8, 0, 'side', 0, 8], 대구고: [4, 10, 2, 4, 2, 'yoke', 0, 4],
    충암고: [5, 10, 5, 5, 0, 'no', 1, 10], 장충고: [10, 4, 0, 0, 0, 'pin', 0, 4], 배재고: [9, 13, 9, 0, 0, 'chest', 0, 9], 서울고: [7, 5, 7, 7, 0, 'pin', 0, 5], 천안북일고: [12, 4, 0, 12, 0, 'side', 1, 12], 유신고: [6, 13, 6, 6, 2, 'chest', 0, 13], 인천고: [14, 0, 0, 14, 0, 'no', 1, 14], 강릉고: [8, 13, 0, 8, 0, 'hoop', 0, 8], 세광고: [11, 0, 2, 11, 2, 'side', 0, 11], 마산용마고: [4, 13, 4, 4, 0, 'no', 1, 4],
    경북고: [10, 13, 1, 10, 1, 'no', 0, 10], 선린인터넷고: [9, 0, 0, 9, 0, 'chest', 0, 9], 야탑고: [12, 5, 5, 12, 0, 'no', 0, 12], 대전고: [14, 13, 14, 14, 0, 'pin', 1, 14], 청주고: [7, 5, 0, 7, 0, 'hoop', 1, 7], 군산상고: [9, 1, 1, 1, 1, 'pin', 1, 9], 포항제철고: [3, 12, 3, 12, 2, 'side', 0, 12], 상원고: [5, 7, 2, 5, 2, 'hoop', 0, 5],
    신일고: [13, 4, 13, 4, 0, 'no', 0, 4], 성남고: [11, 1, 11, 11, 1, 'hoop', 0, 11], 개성고: [15, 5, 0, 15, 0, 'yoke', 0, 5], 공주고: [6, 12, 0, 0, 0, 'yoke', 1, 6], 광주진흥고: [8, 12, 2, 8, 2, 'pin', 0, 12],
  };
  L.광주제일고 = L.광주일고; L.북일고 = L.천안북일고;   // 커리어모드에서 쓰는 다른 이름
  const hex = i => typeof i === 'string' ? i : Uni.PAL[i][0], rgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)), lum = h => rgb(h).reduce((a, v, i) => a + v * [0.3, 0.59, 0.11][i], 0), gap = (a, b) => rgb(a).reduce((s, v, i) => s + Math.abs(v - rgb(b)[i]), 0);
  const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  function of(name) { if (L[name]) return L[name]; if (!/고$/.test(name || '')) return null; const h = hash(name), m = 5 + h % 11, w = h >> 5 & 1; return [m, 0, w ? 0 : m, m, 0, ['no', 'pin', 'hoop', 'chest', 'yoke', 'side'][(h >> 8) % 6], h >> 12 & 1, m]; }
  const color = name => { const s = of(name); return s ? hex(s[0]) : null; };
  // 상대와 상의 색이 비슷하면 상대가 다른 벌을 입는다: 학교 색 상의 → 회색 → 흰색
  const sets = s => [s, [s[0], s[1], s[0], s[0], 0, s[5], s[6], s[7]], [s[0], s[1], 2, s[0], 2, s[5], s[6], s[7]], [s[0], s[1], 0, 0, 0, s[5], s[6], s[7]]];
  const against = (s, my) => { const A = sets(s), d = x => gap(hex(x[2]), hex(my[2])); return A.find(x => d(x) > 150) || A.sort((a, b) => d(b) - d(a))[0]; };
  function kit(s) {
    const sh = Art.shade, [m, u, j, l, p, pat, line, k] = s, J = hex(j), SL = hex(l), W = hex(p), cap = hex(k), M = hex(m), U = hex(u), pick = (bg, a, b) => gap(a, bg) > 150 ? a : gap(b, bg) > 150 ? b : lum(bg) > 128 ? '#23262f' : '#f6f3ea', PT = pick(J, M, U);
    const o = { J, JD: sh(J, 0.78), SL, SLD: sh(SL, 0.78), W, WD: sh(W, 0.76), pat, PT, PL: line ? pick(W, M, U) : null, US: null, cap, capD: k === m ? sh(cap, 0.7) : M, mk: pick(cap, U, M), sock: M }; o.usig = Object.values(o).join(); return o;
  }
  // 감독모드: 내 구단을 뺀 아홉 구단의 유니폼을 새 게임마다 무작위로 만든다 (사용자 요청 2026-12-28). 저장하지 않고 리그의 시드와 구단으로 계산한다. 구단 색은 그대로다
  function club(seed, id, color) {
    let h = hash(seed + '|유니폼|' + id); const r = k => { h = Math.imul(h ^ h >>> 15, 2246822519) + 0x9e3779b9 >>> 0; return ((h ^ h >>> 13) >>> 0) % k; }; for (let i = 0; i < 3; i++) r(2);
    const W = ['#f6f3ea', '#efe2bf', '#c9ced8'], far = x => gap(x, color) > 200, S = [0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(hex).filter(far), sub = S[r(S.length)], w = W[r(3)], full = r(5) < 2, j = full ? color : w, sl = r(2) ? j : full ? sub : color;
    return [color, sub, j, sl, full ? W[r(2)] : w, ['no', 'pin', 'hoop', 'chest', 'yoke', 'side', 'pin', 'no'][r(8)], r(2), r(4) ? color : sub];
  }
  function mini(cv, l, k) { const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#5a9a58'; g.fillRect(0, 0, 72, 96); g.fillStyle = k; g.fillRect(0, 92, 72, 4); g.fillStyle = 'rgba(20,20,20,.25)'; g.fillRect(22, 84, 28, 5); Rig.put(g, Rig.sprite(['SC', l.key].join('|'), () => ({ L: l, v: Rig.flat(Rig.STAND), o: { yaw: 180, tilt: 0.3, k: 1.25, hu: 1.3 } })), 36, 87, 2); }
  School = { club, mini, of, color, against, kit, team: (name, x) => { const s = of(name); return Object.assign({ short: name, name, cap: s ? hex(s[7]) : '#2f5d3a', trim: '#ffffff', jersey: '#f6f3ea', pants: '#ebe7da', sch: s }, x); } };
})();

// ===== rig =====
// 뼈대 엔진: 3차원 자세(관절) → 방향으로 돌려 → 64×64 도트로 찍는다. 그림을 돌리거나 밀지 않고 매 장 새로 그린다
// 몸 기준 좌표: r 오른쪽 · f 앞 · u 위 (도트 단위). 방향(yaw): 0 = 화면 위쪽(외야), 90 = 오른쪽, 180 = 화면 앞
(function () {
  const RAD = Math.PI / 180, CELL = 64, OX = 32, OY = 50, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // ---------- 자세: p 골반 · hy 골반 방향 · sy 어깨 방향 · ln 상체 기울기 · T 던지는 손 · G 글러브 손 · A 던지는 쪽 발 · B 반대 발 · hd 머리 방향 · bt 배트[방향, 높이] · z 뜬 높이 ----------
  const IX = { p: [0, 3], hy: [3, 1], sy: [4, 1], ln: [5, 2], T: [7, 3], G: [10, 3], A: [13, 3], B: [16, 3], hd: [19, 1], bt: [20, 2], z: [22, 1], rl: [23, 1] }, NP = 26;   // rl 배트에서 뒷손을 놓은 정도 · 24 옷자락 끌림(몸이 도는 반대쪽) · 25 바람 박자
  const STAND = { p: [0, 0, 8.4], hy: 0, sy: 0, ln: [0, 0.6], T: [4.4, 1, 8.6], G: [-4.4, 1, 8.6], A: [2, 0, 0], B: [-2, 0, 0], hd: 0, bt: [0, 60], z: 0 };
  function flat(o, base) { const v = base ? base.slice() : new Float32Array(NP); for (const k in o) { const [i, n] = IX[k]; if (n === 1) v[i] = o[k]; else for (let j = 0; j < n; j++) v[i + j] = o[k][j]; } return v; }
  // 핵심 자세 사이: 멈추지 않고 지나가되, 방향이 바뀌는 곳에서만 느려진다 (넘치지 않는 3차 곡선)
  function track(keys, first) {
    let v = first || flat(STAND); const K = keys.map(([t, o]) => ({ t, v: v = flat(o, v) })), n = K.length;
    for (let i = 0; i < n; i++) { K[i].m = new Float32Array(NP); if (i && i < n - 1) for (let j = 0; j < NP; j++) { const h0 = K[i].t - K[i - 1].t, h1 = K[i + 1].t - K[i].t, d0 = (K[i].v[j] - K[i - 1].v[j]) / h0, d1 = (K[i + 1].v[j] - K[i].v[j]) / h1; K[i].m[j] = d0 * d1 <= 0 ? 0 : 2 * d0 * d1 / (d0 + d1); } }
    return K;
  }
  function sample(K, t) {
    if (t <= K[0].t) return K[0].v; const n = K.length; if (t >= K[n - 1].t) return K[n - 1].v; let i = 1; while (K[i].t < t) i++; const a = K[i - 1], b = K[i], h = b.t - a.t, s = (t - a.t) / h, s2 = s * s, s3 = s2 * s, o = new Float32Array(NP);
    for (let j = 0; j < NP; j++) o[j] = (2 * s3 - 3 * s2 + 1) * a.v[j] + (s3 - 2 * s2 + s) * h * a.m[j] + (3 * s2 - 2 * s3) * b.v[j] + (s3 - s2) * h * b.m[j]; o[15] = Math.max(0, o[15]); o[18] = Math.max(0, o[18]); o[24] = clamp(((6 * s - 6 * s2) * (a.v[4] - b.v[4]) / h + (3 * s2 - 4 * s + 1) * a.m[4] + (3 * s2 - 2 * s) * b.m[4]) / 420, -1, 1); o[25] = t * 7; return o;
  }
  const mix = (a, b, u) => { const o = new Float32Array(NP); for (let j = 0; j < NP; j++) o[j] = a[j] + (b[j] - a[j]) * u; return o; };

  // ---------- 관절 풀기 ----------
  const TH = 4.7, UA = 4.4, TL = 6.6, rgt = a => [Math.cos(a * RAD), -Math.sin(a * RAD)], fwd = a => [Math.sin(a * RAD), Math.cos(a * RAD)];
  function ik(a, t, l, pole) {   // 두 마디: 끝점 t에 닿게, pole 쪽으로 굽힌다
    let d = [t[0] - a[0], t[1] - a[1], t[2] - a[2]], n = Math.hypot(...d) || 1e-6; const mx = l * 2 * 0.995; if (n > mx) { d = d.map(x => x * mx / n); n = mx; } const e = [a[0] + d[0], a[1] + d[1], a[2] + d[2]], u = d.map(x => x / n), dot = pole[0] * u[0] + pole[1] * u[1] + pole[2] * u[2]; let q = [pole[0] - u[0] * dot, pole[1] - u[1] * dot, pole[2] - u[2] * dot]; const qn = Math.hypot(...q) || 1, h = Math.sqrt(Math.max(0, l * l - n * n / 4)); q = q.map(x => x / qn * h);
    return [[a[0] + d[0] / 2 + q[0], a[1] + d[1] / 2 + q[1], a[2] + d[2] / 2 + q[2]], e];
  }
  function solve(v, bat, aim, st) {   // st: 투구할 때 팔다리를 만화처럼 조금 늘여 큰 머리에 가리지 않게 한다
    const lim = (a, t, l, m) => st ? clamp(Math.hypot(t[0] - a[0], t[1] - a[1], t[2] - a[2]) / 1.99, l, l * m) : l;
    const J = {}, z = v[22], hr = rgt(v[3]), sr = rgt(v[4]), hf = fwd(v[3]), sf = fwd(v[4]), pel = [v[0], v[1], v[2] + z], ln = Math.min(TL - 0.15, Math.hypot(v[5], v[6])), nl = Math.hypot(v[5], v[6]) || 1, neck = [pel[0] + v[5] / nl * ln, pel[1] + v[6] / nl * ln, pel[2] + Math.sqrt(TL * TL - ln * ln)];
    J.pel = pel; J.neck = neck; const sh = s => [neck[0] + sr[0] * 3 * s, neck[1] + sr[1] * 3 * s, neck[2] - 1], hp = s => [pel[0] + hr[0] * 1.9 * s, pel[1] + hr[1] * 1.9 * s, pel[2]];
    let T = [v[7], v[8], v[9] + z], G = [v[10], v[11], v[12] + z]; J.sT = sh(1); J.sG = sh(-1);
    if (bat) { const c = Math.cos(v[21] * RAD), d = [Math.sin(v[20] * RAD) * c, Math.cos(v[20] * RAD) * c, Math.sin(v[21] * RAD)]; J.bd = d; if (aim) { const n = (bat === true ? 11.5 : bat) * 0.78, g = [T[0] + d[0] * n + aim[0], T[1] + d[1] * n + aim[1], T[2] + d[2] * n + aim[2]]; T = [T[0] + aim[0] * 0.45, T[1] + aim[1] * 0.45, T[2] + aim[2] * 0.45]; const e = [g[0] - T[0], g[1] - T[1], g[2] - T[2]], m = Math.hypot(...e) || 1; for (let i = 0; i < 3; i++) d[i] = e[i] / m; J.bl = clamp(m / n, 0.8, 1.25); }   // 배트의 가장 단단한 곳을 공에 맞춘다
      G = [T[0] - d[0] * 1.3, T[1] - d[1] * 1.3, T[2] - d[2] * 1.3]; const r = v[23]; if (r > 0) { const e = [J.sT[0] + sf[0] * 3.4 + sr[0] * 1.6, J.sT[1] + sf[1] * 3.4 + sr[1] * 1.6, J.sT[2] - 3.4]; T = T.map((x, i) => x + (e[i] - x) * r); } }   // 한 손 놓기: 배트는 앞손에 남고 뒷손만 앞으로 풀린다
    [J.eT, J.T] = ik(J.sT, T, lim(J.sT, T, UA, 1.65), [sr[0] * 0.8 - sf[0] * 0.5, sr[1] * 0.8 - sf[1] * 0.5, -0.8]); [J.eG, J.G] = ik(J.sG, G, lim(J.sG, G, UA, 1.65), [-sr[0] * 0.8 - sf[0] * 0.5, -sr[1] * 0.8 - sf[1] * 0.5, -0.8]);
    J.hA = hp(1); J.hB = hp(-1); [J.kA, J.A] = ik(J.hA, [v[13], v[14], v[15] + z], lim(J.hA, [v[13], v[14], v[15] + z], TH, 1.3), [hf[0] + hr[0] * 0.35, hf[1] + hr[1] * 0.35, 0.25]); [J.kB, J.B] = ik(J.hB, [v[16], v[17], v[18] + z], lim(J.hB, [v[16], v[17], v[18] + z], TH, 1.3), [hf[0] - hr[0] * 0.35, hf[1] - hr[1] * 0.35, 0.25]);
    if (bat) { const n = (bat === true ? 11.5 : bat) * (J.bl || 1), r = Math.min(1, v[23] * 2), O = J.bo = J.T.map((x, i) => x + (J.G[i] + J.bd[i] * 1.3 - x) * (v[23] > 0 ? r : 0)), at = k => O.map((x, i) => x + J.bd[i] * k); J.b0 = at(-2); J.b1 = at(n); J.sweet = at(n * 0.78); }
    return J;
  }

  // ---------- 도트 판: 캔버스처럼 쓰는 작은 메모리 (읽기·쓰기가 빨라 휴대폰에서도 가볍다) ----------
  const cols = {}, rgb = h => cols[h] || (cols[h] = (255 << 24 | parseInt(h.substr(5, 2), 16) << 16 | parseInt(h.substr(3, 2), 16) << 8 | parseInt(h.substr(1, 2), 16)) >>> 0), INK = rgb('#1b1826');
  const img = new ImageData(CELL, CELL), px = new Uint32Array(img.data.buffer), Pix = { col: 0, flip: 0, set fillStyle(h) { this.col = rgb(h); }, fillRect(x, y, w, h) { x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h); if (this.flip) x = this.flip - x - w; for (let j = Math.max(1, y); j < Math.min(CELL - 1, y + h); j++) for (let i = Math.max(1, x); i < Math.min(CELL - 1, x + w); i++) px[j * CELL + i] = this.col; } };
  const dot = (x, y, w, c) => { Pix.fillStyle = c; Pix.fillRect(Math.round(x - w / 2), Math.round(y - w / 2), w, w); };
  const line = (a, b, w, c) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.4)); for (let i = 0; i <= n; i++) dot(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, w, c); };

  // 머리: 웹 버전 얼굴 규칙 그대로, 다섯 방향(나머지는 좌우 뒤집기)
  function head(L, x0, y0, u, d, helm) {
    x0 = Math.round(x0); y0 = Math.round(y0); const q = v => Math.round(v * u), R = (x, y, w, h, c) => { Pix.fillStyle = c; const a = q(x), b = q(y); Pix.fillRect(x0 + a, y0 + b, Math.max(1, q(x + w) - a), Math.max(1, q(y + h) - b)); }, sh = Art.shade;
    const e = Math.max(1, Math.round(u * 0.9)), eye = x => { Pix.fillStyle = '#1b1b1b'; Pix.fillRect(x0 + q(x), y0 + q(7), e, Math.max(e, Math.round(u * 1.15))); }, cap = () => { R(1, 1, 8, 4, L.cap); R(2, 0, 6, 1, L.cap); R(1, 3, 8, 1, sh(L.cap, 0.88)); };
    if (d === 4 || d === 3) {   // 앞 · 앞 비스듬히
      const t = d === 3 ? 1 : 0; R(1, 5, 8, 6, L.S); if (!t) R(0, 7, 1, 2, L.S); R(9, 7, 1, 2, L.S); R(1, 10, 8, 1, L.SD); R(1, 5, 1 + t, 2, L.H); if (!t) R(8, 5, 1, 2, L.H); cap(); if (t) { R(0, 4, 11, 1, L.cap); R(8, 4, 3, 1, L.capD); } else { R(0, 4, 10, 1, L.capD); } R(4 + t, 2, 2, 1, L.mk || '#ffffff');
      if (helm) { R(0, 5, 2.4, 3.5, L.cap); R(0.8, 6, 0.8, 1, L.capD); } eye(3 + t - (t ? 0 : 0.4)); eye(6 + t); if (L.brow) { R(2 + t, 6, 2, 0.6, L.H); R(6 + t, 6, 2, 0.6, L.H); } if (L.beard) R(2 + t, 10, 6, 1, L.H); if (L.blush) { R(2 + t, 8.4, 1, 0.8, '#e98a7a'); R(7 + t, 8.4, 1, 0.8, '#e98a7a'); } R(4 + t, 9, 2, 0.8, '#9b4a3a');
    } else if (d === 2) {   // 옆
      R(2, 5, 7, 6, L.S); R(9, 7.4, 1, 1, L.S); R(2, 10, 6, 1, L.SD); R(1, 5, 3, 4, L.H); R(4, 7, 1, 2, L.SD); cap(); R(7, 4, 4, 1, L.capD); R(6, 2, 2, 1, L.mk || '#ffffff'); if (helm) { R(2.6, 5, 2.6, 3.4, L.cap); R(3.4, 6, 0.9, 1, L.capD); } eye(7); if (L.brow) R(6.6, 6, 2, 0.6, L.H); if (L.beard) R(5, 10, 4, 1, L.H); if (L.blush) R(6, 8.4, 1, 0.8, '#e98a7a'); R(7, 9, 2, 0.8, '#9b4a3a');
    } else {   // 뒤 · 뒤 비스듬히
      R(1, 5, 8, 6, L.H); R(2, 9, 6, 2, L.S); R(2, 10, 6, 1, L.SD); if (d === 1) { R(7, 6, 2, 4, L.S); R(5.6, 7, 1.2, 2, L.SD); R(9, 4, 1.4, 1, L.capD); } else { R(0, 7, 1, 2, L.S); R(9, 7, 1, 2, L.S); } cap(); R(1, 4, 8, 1, L.capD); if (d === 0) R(4, 3, 2, 1, L.H); if (helm) R(d ? 3.6 : 1, 5, d ? 2.4 : 8, d ? 3 : 1.6, L.cap);
    }
    if (L.fx) { Art.extra(R, L, d); }
  }

  // ---------- 찍기 ----------
  // o: { yaw, k 크기, tilt 앞뒤가 화면 위아래로 보이는 정도, mir 왼손, flip 통째로 뒤집기, helm, glove, ball 'T'|'G', bat, hu 머리 칸 크기, num }
  // 캐릭터 만들기: 발 간격 · 자세 높이 · 다리 드는 높이를 모든 장에 같은 비율로 준다 (동작 사이가 튀지 않는다)
  function tune(v, f) { const o = v.slice(), [w, d, l] = f; for (const i of [13, 14]) { const m = (v[i] + v[i + 3]) / 2; o[i] = m + (v[i] - m) * w; o[i + 3] = m + (v[i + 3] - m) * w; } o[15] *= l; o[18] *= l; o[2] = Math.max(Math.min(4, v[2]), v[2] - d); const q = (v[2] - o[2]) * 0.8; o[9] -= q; o[12] -= q; return o; }
  const blend = (a, b) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * 0.5 + parseInt(b.substr(i, 2), 16) * 0.5).toString(16).padStart(2, '0')).join('');   // 가는 줄무늬는 바탕과 섞은 색
  function raster(L, v, o) {
    if (L.fx && o.tn) v = tune(v, L.fx[o.tn]); const bw = L.bw || 1, fat = bw > 1.2 ? 1 : 0;
    px.fill(0); Pix.flip = 0; const k = o.k || 1, tilt = o.tilt == null ? 0.7 : o.tilt, zs = (o.zs || 0.92) * (L.ht || 1), J = solve(v, o.bat, o.aim, o.st), cy = Math.cos(o.yaw * RAD), sn = Math.sin(o.yaw * RAD), P = {}, D = {}, m = o.mir ? -1 : 1;
    for (const n in J) { if (n === 'bd' || n === 'bl') continue; const r = J[n][0] * m, f = J[n][1], X = r * cy + f * sn, Y = -r * sn + f * cy; P[n] = [OX + X * k, OY - J[n][2] * k * zs - Y * k * tilt]; D[n] = Y; }
    if (o.flip) Pix.flip = OX * 2; const big = k > 1.1, lw = (big ? 4 : 3) + fat, aw = 3 + fat, fw = big ? 3 : 2, parts = [], S = Art.shade, dB = D.pel, add = (d, f) => parts.push([d, f]);
    const leg = (h, kn, ft) => { const far = (D[kn] + D[ft]) / 2 > dB + 0.6, W = far ? L.WD : L.W; add((D[h] + D[kn] + D[ft]) / 3 + 0.15, () => { line(P[h], P[kn], lw, W); line(P[kn], P[ft], lw, W); if (L.PL) { const e = P[kn][0] + P[ft][0] > P.pel[0] * 2 ? 1 : -1, q = big ? 1 : 0.6; line([P[h][0] + e * q, P[h][1]], [P[kn][0] + e * q, P[kn][1]], 1, L.PL); line([P[kn][0] + e * q, P[kn][1]], [P[ft][0] + e * q, P[ft][1] - 3], 1, L.PL); } dot(P[ft][0], P[ft][1] - 1.5, lw, L.sock); const hh = v[ft === 'A' ? 13 : 16], a = o.yaw + (v[3]) * m * 0.7, dx = Math.sin(a * RAD); Pix.fillStyle = '#1b1b1b'; const w = big ? 5 : 4, x = Math.round(P[ft][0] - w / 2 + dx * (big ? 1.6 : 1)); Pix.fillRect(x, Math.round(P[ft][1]) - 1, w, 2); }); };
    leg('hA', 'kA', 'A'); leg('hB', 'kB', 'B');
    const arm = (s, e, h, glove, has) => { const near = Math.min(D[e], D[h]), d = (D[s] + D[e] + D[h] * 2) / 4, over = J[h][2] > J.neck[2] + 1 ? 0.6 : 0, far = d > D.neck + 0.8; add(d - over * (near < D.neck ? 1 : -1), () => { line(P[s], P[e], aw, far ? L.SLD || L.JD : L.SL || L.J); line(P[e], P[h], fw, L.US ? (far ? S(L.US, 0.78) : L.US) : far ? L.SD : L.S); if (glove) { dot(P[h][0], P[h][1], big ? 6 : 5, L.glv || '#7a4a2a'); dot(P[h][0], P[h][1], 3, L.glv ? S(L.glv, 1.35) : '#a86a3c'); } else dot(P[h][0], P[h][1], big ? 3 : 2, L.S); if (has) dot(P[h][0], P[h][1] - (glove ? 0 : 1), 2, '#ffffff'); }); };
    arm('sT', 'eT', 'T', false, o.ball === 'T'); arm('sG', 'eG', 'G', o.glove, o.ball === 'G');
    add(dB * 0.5 + D.neck * 0.5, () => {   // 몸통: 어깨와 골반이 따로 돈다
      const a1 = (o.yaw + v[4] * m) * RAD, a0 = (o.yaw + v[3] * m) * RAD, wd = a => Math.sqrt(Math.pow(3.7 * Math.cos(a), 2) + Math.pow(2.5 * Math.sin(a), 2)) * k * bw, w1 = wd(a1), w0 = wd(a0) * 0.86, A = P.neck, B = P.pel, n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) * 1.3)), front = Math.cos(a1) < 0.3, pt = L.PT || L.cap, pinc = L.pat === 'pin' ? blend(L.J, pt) : pt;
      const vert = Math.abs(B[1] - A[1]) >= Math.abs(B[0] - A[0]) * 0.8; for (let i = 0; i <= n; i++) { const t = i / n, w = w1 + (w0 - w1) * t, x = A[0] + (B[0] - A[0]) * t, y = A[1] + 0.6 + (B[1] - A[1]) * t, belt = i >= n - 0.5; if (vert) { const l = Math.round(x - w), r = Math.round(x + w); const pat = L.pat, all = !belt && ((pat === 'yoke' && t < 0.2) || (pat === 'chest' && t > 0.3 && t < 0.52) || (pat === 'hoop' && Math.round(y - A[1]) % (big ? 4 : 3) === 2)); Pix.fillStyle = belt || all ? pt : L.J; Pix.fillRect(l, y, r - l, belt && big ? 2 : 1); if (pat === 'pin' && !belt) { Pix.fillStyle = pinc; const st = big ? 3 : 2, c0 = Math.round(x); for (let q = c0 - st * 4 + 1; q < r; q += st) if (q >= l) Pix.fillRect(q, y, 1, 1); } if (pat === 'side' && !belt) { Pix.fillStyle = pt; Pix.fillRect(l, y, 1, 1); Pix.fillRect(r - 1, y, 1, 1); } if (!belt && !all) { Pix.fillStyle = L.JD; if (pat !== 'side') Pix.fillRect(r - (big ? 2 : 1), y, big ? 2 : 1, 1); if (front) { Pix.fillStyle = pt; Pix.fillRect(Math.round(x + Math.sin(a1) * 2.2 * k - 0.5), y, 1, 1); } } } else dot(x, y, Math.round(w1 * 1.7), belt ? pt : L.J); }
    });
    // 등번호: 머리카락과 바지에 가리지 않게 몸통 위에 따로 그린다. 왼손은 그림을 뒤집지만 숫자는 바로 쓴다
    { const a1 = (o.yaw + v[4] * m) * RAD, A = P.neck, B = P.pel; if (o.num && Math.cos(a1) > 0.55 && Math.abs(B[1] - A[1]) >= Math.abs(B[0] - A[0]) * 0.8) add(Math.min(D.neck, dB) - 1.6, () => {
      const pt = L.PT || L.cap, mx = (A[0] + B[0]) / 2 - Math.sin(a1); if (!big) { Pix.fillStyle = pt; Pix.fillRect(Math.round(mx) - 1, Math.round(A[1]) + 3, 3, 3); return; }
      const f0 = Pix.flip, w = o.num > 9 ? 7 : 3, x0 = Math.round(mx - w / 2), x = f0 ? f0 - x0 - w : x0, y = Math.max(Math.round(A[1]) + 2, Math.round(B[1]) - 6); Pix.flip = 0;
      Pix.fillStyle = L.J; Pix.fillRect(x - 1, y - 1, w + 2, 7); Art.digits(Pix, o.num, x, y, pt); Pix.flip = f0;
    }); }
    const hu = o.hu || 1, hy = ((o.yaw + v[19] * m) % 360 + 360) % 360, d8 = Math.round(hy / 45) % 8, west = d8 > 4, d5 = west ? 8 - d8 : d8; add(D.neck - 0.35, () => { const f0 = Pix.flip, w = Math.round(10 * hu), x0 = P.neck[0] - 5 * hu + (o.hx || 0), y0 = P.neck[1] - 10 * hu; if (west) { const x1 = Math.round(x0); if (f0) { Pix.flip = 0; head(L, f0 - x1 - w, y0, hu, d5, o.helm); } else { Pix.flip = x1 * 2 + w; head(L, x1, y0, hu, d5, o.helm); } } else head(L, x0, y0, hu, d5, o.helm); Pix.flip = f0; });
    if (o.bat) add((D.bo + D.b1) / 2 - (D.b1 < D.neck ? 0.5 : 0), () => { const mm = [P.bo[0] + (P.b1[0] - P.bo[0]) * 0.3, P.bo[1] + (P.b1[1] - P.bo[1]) * 0.3]; line(P.b0, mm, 2, L.bt ? S(L.bt, 0.7) : '#8a5a2c'); line(mm, P.b1, 3, L.bt || '#d9b26b'); const n = Math.hypot(P.b1[0] - mm[0], P.b1[1] - mm[1]); if (n > 6) line([mm[0] + (P.b1[0] - mm[0]) * 0.4, mm[1] + (P.b1[1] - mm[1]) * 0.4 - 1], [P.b1[0], P.b1[1] - 1], 1, L.bt ? S(L.bt, 1.35) : '#f0d494'); });
    parts.sort((a, b) => b[0] - a[0]).forEach(x => x[1]());
    // 바깥 테두리 한 칸
    const add2 = []; for (let y = 1; y < CELL - 1; y++) for (let x = 1; x < CELL - 1; x++) { const i = y * CELL + x; if (!px[i] && (px[i - 1] || px[i + 1] || px[i - CELL] || px[i + CELL])) add2.push(i); } for (const i of add2) px[i] = INK;
    const j = {}; for (const n of ['T', 'G', 'A', 'B', 'neck', 'pel', 'b1', 'b0', 'sweet']) if (P[n]) j[n] = [(P[n][0] - OX) * (o.flip ? -1 : 1), P[n][1] - OY]; return j;
  }

  // ---------- 그림 창고: 1024×1024 판에 모아 두고 다시 쓴다 ----------
  const PER = 256, MAXS = 7, sheets = [], cache = new Map(); let cur = 0, miss = 0;
  // 크게 그리는 선수: 도트를 두 배로 늘리며 계단만 다듬는다 (새 색은 만들지 않는다)
  const big2 = []; function twice(key) {
    const N = CELL * 2, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'), im = x.createImageData(N, N), o = new Uint32Array(im.data.buffer);
    for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) { const n = j * CELL + i, p = px[n], a = j ? px[n - CELL] : 0, b = i < CELL - 1 ? px[n + 1] : 0, c = i ? px[n - 1] : 0, d = j < CELL - 1 ? px[n + CELL] : 0, q = j * 2 * N + i * 2; let e = p, f = p, g = p, h = p; if (a !== d && c !== b) { if (c === a) e = a; if (a === b) f = b; if (d === c) g = c; if (b === d) h = d; } o[q] = e; o[q + 1] = f; o[q + N] = g; o[q + N + 1] = h; }
    x.putImageData(im, 0, 0); big2.push(key); if (big2.length > 360) cache.delete(big2.shift()); return cv;
  }
  function sprite(key, make) {
    let s = cache.get(key); if (s) return s; const v = make(), id = cur++ % (PER * MAXS), si = Math.floor(id / PER), n = id % PER; if (!sheets[si]) { const c = document.createElement('canvas'); c.width = c.height = 1024; sheets[si] = { c, x: c.getContext('2d'), keys: [] }; } const sh = sheets[si]; if (sh.keys[n]) cache.delete(sh.keys[n]); sh.keys[n] = key; miss++;
    const j = raster(v.L, v.v, v.o); s = { c: sh.c, x: (n % 16) * CELL, y: (n >> 4) * CELL, j }; sh.x.putImageData(img, s.x, s.y); if (v.o.hi) s.hi = twice(key); cache.set(key, s); return s;
  }
  const put = (c, s, x, y, z, k) => { z = z || 1; k = k || 1; if (s.hi) c.drawImage(s.hi, Math.round((x - OX * z) * k) / k, Math.round((y - OY * z) * k) / k, CELL * z, CELL * z); else c.drawImage(s.c, s.x, s.y, CELL, CELL, Math.round(x * k) / k - OX * z, Math.round(y * k) / k - OY * z, CELL * z, CELL * z); };

  // ---------- 동작 목록 ----------
  const CLIPS = {}, clip = (name, o, keys, first) => CLIPS[name] = Object.assign({ name, fps: 15, K: track(keys, first), dur: keys[keys.length - 1][0] }, o);
  const RDY = { p: [0, -1, 6.6], ln: [0, 3], T: [3, 4, 6.5], G: [-3, 4.5, 6], A: [3.6, 0, 0], B: [-3.6, 0.5, 0], hy: 0, sy: 0 }, CH = { hy: 0, sy: 5, G: [-0.5, 3.4, 11], T: [1.4, 3.2, 11.2], ln: [0, 1.2], p: [0, -0.3, 8] };
  clip('idle', { ko: '대기', st: 'Idle', loop: 1, fps: 10 }, [[0, {}], [0.5, { p: [0.4, 0, 8.1], T: [4.6, 1, 8.2], G: [-4.2, 1, 8.3], ln: [0.3, 0.9] }], [0.9, { p: [0, 0, 8.4], ln: [0, 0.6], hd: 0 }], [1.3, { p: [-0.4, 0, 8.1], T: [4.2, 1, 8.3], G: [-4.6, 1, 8.2], ln: [-0.3, 0.9] }], [1.8, { p: [0, 0, 8.4], ln: [0, 0.6], T: [4.4, 1, 8.6], G: [-4.4, 1, 8.6] }]]);
  clip('ready', { ko: '수비 준비', st: 'Ready', loop: 1, fps: 12 }, [[0, RDY], [0.3, { p: [0.5, -1, 6.2], T: [3.3, 4, 6], G: [-2.7, 4.5, 5.5] }], [0.6, { p: [0, -1, 6.6], T: [3, 4, 6.5], G: [-3, 4.5, 6] }], [0.9, { p: [-0.5, -1, 6.2], T: [2.7, 4, 6], G: [-3.3, 4.5, 5.5] }], [1.2, RDY]]);
  clip('hop', { ko: '첫발 준비', st: 'Ready', fps: 20 }, [[0, RDY], [0.12, { p: [0, 0, 7.6], z: 1.4, A: [3, 0, 0], B: [-3, 0, 0] }], [0.24, { p: [0, -1, 5.7], z: 0, A: [4.2, 0, 0], B: [-4.2, 0.3, 0] }], [0.4, RDY]]);
  clip('low', { ko: '땅볼 포구', st: 'Catch', fps: 20, mark: 0.42, ev: '포구' }, [[0, RDY], [0.2, { p: [0, -1.4, 5.6], ln: [0, 4.2], A: [4.4, -0.6, 0], B: [-4.2, 1.8, 0], G: [-1.4, 6, 3], T: [3, 5, 5] }], [0.42, { p: [0, -2, 4.6], ln: [0, 5.2], G: [-0.4, 6.4, 1.2], T: [2.2, 5.6, 3] }], [0.5, { G: [-0.2, 5, 1.8], T: [1.4, 5, 2.6] }], [0.72, { p: [0, -1, 6.6], ln: [0, 2.6], G: [0, 3.6, 8.6], T: [1, 3.6, 8.6], A: [3.4, -0.6, 0], B: [-3, 1.6, 0] }], [0.95, Object.assign({}, CH)]]);
  clip('mid', { ko: '가슴 높이 포구', st: 'Catch', fps: 20, mark: 0.36, ev: '포구' }, [[0, { p: [0, 0, 7.8], ln: [0, 1.4], T: [3, 3, 9], G: [-3, 3.5, 9.5], A: [2.8, -0.4, 0], B: [-2.8, 0.8, 0] }], [0.36, { p: [0, 0.4, 7.7], ln: [0, 1.8], G: [-1.4, 7, 12.6], T: [1.6, 4.6, 11] }], [0.44, { G: [-1, 4.6, 12], T: [1.2, 4, 11] }], [0.7, Object.assign({}, CH)], [0.85, {}]]);
  clip('high', { ko: '뜬공 포구', st: 'Catch', fps: 20, mark: 0.5, ev: '포구' }, [[0, { p: [0, 0, 8], ln: [0, 0], A: [2.6, -0.5, 0], B: [-2.6, 1, 0], T: [4, 2, 9], G: [-4, 2.5, 10] }], [0.22, { p: [0, -0.3, 7.5], ln: [0, -0.4], G: [-3, 3, 15.5], T: [3.4, 2.6, 13] }], [0.5, { p: [0, 0, 8.7], ln: [0, -1], G: [-2.6, 2.6, 21.5], T: [2.4, 2.6, 18.6] }], [0.59, { p: [0, -0.2, 7.9], G: [-2.2, 1.8, 18.6], T: [1.4, 2.2, 17.8] }], [0.85, Object.assign({}, CH)], [1.05, {}]]);
  clip('stretch', { ko: '1루 뻗어 잡기', st: 'Catch', fps: 20, mark: 0.4, ev: '포구' }, [[0, { p: [0, 0, 7.6], ln: [0, 1.4], A: [0.6, 0, 0], B: [-2.6, 1, 0], G: [-3, 4, 10], T: [3, 3, 9] }], [0.2, { p: [0, 1.4, 7], B: [-1.4, 5, 1.4], G: [-1.6, 7, 11.5] }], [0.4, { p: [0, 3.6, 5.8], ln: [0, 3.2], B: [-0.6, 9, 0], G: [-0.6, 13.6, 11.5], T: [4.6, 1, 8] }], [0.48, { G: [-0.6, 11.4, 11], p: [0, 3.2, 6] }], [0.8, Object.assign({}, CH, { p: [0, 1, 7.8], B: [-2, 2, 0] })]]);
  clip('jump', { ko: '점프 캐치', st: 'Catch', fps: 24, mark: 0.42, ev: '포구' }, [[0, RDY], [0.18, { p: [0, -1.2, 5.2], ln: [0, 2.6], T: [3.6, -1.5, 6.4], G: [-3.6, -1, 6.6], A: [2.6, 0, 0], B: [-2.6, 0, 0] }], [0.29, { p: [0, 0, 8.9], z: 2.6, ln: [0, 0], G: [-3, 2.6, 17], T: [3.6, 1, 12] }], [0.42, { z: 7.4, ln: [0.4, -0.6], G: [-2, 2.2, 22.6], T: [4.8, 0.4, 13], A: [2, -1.8, 1.6], B: [-1.8, 0.6, 0.4] }], [0.5, { z: 6.6, G: [-1.8, 1.4, 20] }], [0.62, { z: 0, p: [0, -0.8, 5.6], ln: [0, 2.6], A: [3, 0, 0], B: [-3, 0.6, 0], G: [-2, 3.4, 11], T: [3.6, 3, 8] }], [0.9, Object.assign({}, CH)]]);
  const DV = [[0, { p: [0, -4, 7], ln: [0, 3.6], A: [1.6, -6.4, 0], B: [-1.6, -1, 1.4], G: [-2.6, 1, 8], T: [3, 0, 8] }], [0.13, { p: [0, -5.6, 5.8], ln: [0, 5.6], A: [1.6, -11.6, 0], B: [-1.6, -9, 3], G: [-1.8, 4, 8], T: [3, 2.6, 7] }], [0.32, { p: [0, -7.4, 3.4], ln: [0, 6.4], A: [1.7, -15.6, 4], B: [-1.7, -14.8, 2.4], G: [-0.9, 6.6, 3], T: [3, 4.4, 2.6] }], [0.42, { p: [0, -7, 1.8], A: [1.8, -15.4, 1.2], B: [-1.8, -15, 0.6], G: [-0.9, 6, 1.8], T: [3.2, 4.4, 1.2] }], [0.62, { p: [0, -6.6, 1.7], ln: [0, 6.3], A: [2, -15, 0.8], B: [-1.8, -14.8, 0.6] }], [0.88, { p: [0, -4.4, 4], ln: [0, 4.4], A: [2.2, -8.6, 0], B: [-2.2, -3.6, 0], T: [3.2, 0.6, 0.8], G: [-1.6, 2.4, 6] }], [1.12, { p: [0, -1.8, 7], ln: [0, 2.4], A: [2.4, -3, 0], B: [-2.4, -0.6, 0], T: [2.4, 2.6, 8.6], G: [-1, 3, 9.6] }], [1.35, Object.assign({}, CH, { A: [2.4, -1, 0], B: [-2.4, 0.4, 0] })]];
  clip('dive', { ko: '다이빙 캐치', st: 'Dive', fps: 24, mark: 0.32, ev: '포구' }, DV);
  const THR = (rel, cock) => [[0, Object.assign({}, CH, { A: [2.2, 0, 0], B: [-2.2, 0.6, 0] })], [0.13, { hy: 50, sy: 66, p: [0, -0.8, 7.4], ln: [0, 0], A: [1, -1.6, 0], B: [-0.8, 1.6, 2.6], T: [3, -1.6, 9.4], G: [0.6, 4, 12] }], [0.26, { hy: 46, sy: 84, p: [0, 1, 6.9], B: [-1, 5.6, 0], T: cock, G: [-0.8, 7.6, 13] }], [0.33, { hy: 6, sy: 38, T: [cock[0] + 2.6, cock[1] + 3, cock[2] + 1.4], G: [-2.4, 5.4, 12] }], [0.4, { hy: -6, sy: -20, p: [0, 2.2, 6.8], ln: [0, 3], T: rel, G: [-3.4, 3, 10] }], [0.47, { sy: -46, ln: [0, 4.2], T: [0.6, 9, 10], A: [1.8, -1, 1.2] }], [0.58, { sy: -58, T: [-4.4, 5.4, 4.6], A: [2.2, 1.8, 2.8] }], [0.8, { hy: 0, sy: 0, p: [0, 1.4, 7.2], ln: [0, 2], A: [2.8, 1.6, 0], B: [-2.8, 2.2, 0], T: [3, 4.6, 7.4], G: [-3, 5, 7.4] }]];
  clip('throw', { ko: '송구 (위로)', st: 'Throw', fps: 24, mark: 0.4, ev: '송구 손 떠남', ball: 1 }, THR([3.6, 7.4, 19.6], [2.4, -5.6, 14.6])); clip('snap', { ko: '송구 (옆으로)', st: 'Throw', fps: 24, mark: 0.4, ev: '송구 손 떠남', ball: 1 }, THR([7.6, 7, 12.4], [3.6, -5, 10]));
  // 화려한 수비: 점프 스로(공중에서 송구) · 무릎 송구(다이빙 뒤) · 슬라이딩 캐치(발부터 미끄러지며) · 담장 위로 뛰어오르기
  const over = (K, f) => K.map(([t, o]) => [t, Object.assign({}, o, f(t))]);
  clip('jthrow', { ko: '점프 스로', st: 'Throw', fps: 24, mark: 0.4, ev: '송구 손 떠남', ball: 1 }, over(THR([5.6, 7.2, 17.6], [3.4, -5.4, 14]), t => t < 0.1 ? {} : t < 0.2 ? { z: 2.4, A: [2, -1.4, 1.2], B: [-1.4, 1.4, 3] } : t < 0.3 ? { z: 6.4, A: [2, -4.4, 3.6], B: [-1.4, 3.4, 4.4] } : t < 0.45 ? { z: 7, A: [2.2, -5, 4], B: [-1.4, 3.8, 3.4] } : t < 0.5 ? { z: 5, A: [2.2, -2.6, 2.4], B: [-1.6, 3, 1.2] } : { z: 0 }));
  clip('knee', { ko: '무릎 송구', st: 'Throw', fps: 24, mark: 0.4, ev: '송구 손 떠남', ball: 1 }, over(THR([5, 7, 14.4], [3, -4.8, 11.6]), t => ({ p: [0, t < 0.3 ? -1.4 : 0.4, t < 0.7 ? 4 : 6.4], A: [2, t < 0.7 ? -4.6 : -1, 0], B: [-1.8, 3.2, 0], G: [-3, 3.6, 7.6] })));
  clip('slidec', { ko: '슬라이딩 캐치', st: 'Dive', fps: 24, mark: 0.32, ev: '포구' }, [[0, { p: [0, 0, 7.2], ln: [0, 2.4], A: [1.6, -4, 1], B: [-1.6, 3.6, 0], T: [3.4, 1, 9], G: [-3, 4, 8] }], [0.13, { p: [0, -2.4, 4.4], ln: [0, 0.4], A: [2, 2.4, 0.8], B: [-1.4, 5.6, 2], G: [-2.4, 6, 5], T: [4.6, -2, 7] }], [0.32, { p: [0, -4.6, 2.2], ln: [0, 1.6], A: [2.4, -0.4, 0.8], B: [-1.2, 4.8, 1.2], G: [-1, 6.6, 2.4], T: [4.8, -4, 4.6] }], [0.5, { p: [0, -4.4, 2.1], ln: [0, 0.6], G: [-1.2, 4.6, 5.6] }], [0.72, { p: [0, -2.4, 5], ln: [0, 2.4], A: [2.2, -2.4, 0], B: [-1.6, 2.2, 0], G: [-1.4, 4, 8], T: [3.6, 1, 6] }], [0.95, Object.assign({}, CH)]]);
  // 다이빙 갈래: 백핸드(글러브를 몸 반대쪽으로) · 공중(몸이 뜬 채 뻗어 잡기) · 구르기(잡고 한 바퀴)
  clip('diveb', { ko: '백핸드 다이빙', st: 'Dive', fps: 24, mark: 0.32, ev: '포구' }, over(DV, t => t < 0.1 ? { sy: 20, G: [1, 2, 8] } : t < 0.7 ? { sy: 48, G: [3.4, t < 0.2 ? 4.6 : 7, t < 0.2 ? 7 : t < 0.4 ? 3.4 : 1.8], T: [-2.6, 2.4, t < 0.4 ? 3.4 : 1.2] } : t < 1 ? { sy: 20, G: [1, 2.6, 6], T: [-2.4, 0.8, 1] } : { sy: 0 }));
  clip('divea', { ko: '공중 다이빙', st: 'Dive', fps: 24, mark: 0.32, ev: '포구' }, over(DV, t => t < 0.1 ? { z: 0 } : t < 0.2 ? { z: 4, B: [-1.6, -11, 4] } : t < 0.4 ? { z: 6.4, G: [-0.9, 8, 6], A: [1.7, -15.6, 3.4], B: [-1.7, -14, 5] } : t < 0.5 ? { z: 2.6, G: [-0.9, 6.6, 3.6] } : { z: 0 }));
  clip('diver', { ko: '다이빙 뒤 구르기', st: 'Dive', fps: 24, mark: 0.32, ev: '포구' }, [...DV.slice(0, 4), [0.54, { p: [0, -3.6, 3.4], ln: [3, 5], sy: 60, hy: 60, A: [2.4, -7, 3], B: [-1.8, -6, 4], T: [2.6, 1, 3], G: [-1, 3, 4] }], [0.66, { p: [0, -2.4, 3.6], ln: [0, 5.4], sy: 170, hy: 170, A: [2.4, -3.4, 5], B: [-2.2, -2.6, 6], T: [2, 2, 4], G: [-1, 2.6, 5] }], [0.8, { p: [0, -1.8, 3.8], ln: [0, 4.4], sy: 290, hy: 290, A: [2.6, -2.6, 1], B: [-2.4, 0, 1], G: [-1.4, 3, 6] }], [0.94, { p: [0, -1.4, 5.4], ln: [0, 3], sy: 360, hy: 360, A: [2.4, -2.4, 0], B: [-2.4, 0.6, 0], T: [2.6, 2, 8], G: [-2, 3.4, 11] }], [1.35, Object.assign({}, CH, { sy: 365, hy: 360, G: [-3.4, 2, 17] })]]);
  clip('rob', { ko: '담장 위 캐치', st: 'Catch', fps: 24, mark: 0.42, ev: '포구' }, [[0, RDY], [0.16, { p: [0, -1.2, 5], ln: [0, 2.8], T: [3.6, -1.5, 6.4], G: [-3.6, -1, 6.6] }], [0.28, { p: [0, 0, 8.9], z: 6, ln: [0, 0], G: [-2.6, 2, 18], T: [4, 1.4, 14], A: [2, -1, 2], B: [-1.8, 1.8, 3.4] }], [0.42, { z: 13, ln: [0.4, -1], G: [-1.6, 1.6, 23], T: [4.8, 2, 14], A: [2, -2.4, 1.6], B: [-1.8, 1.6, 3.6] }], [0.54, { z: 10, G: [-1.8, 0.8, 19] }], [0.7, { z: 0, p: [0, -0.8, 5.2], ln: [0, 3], A: [3.2, 0, 0], B: [-3.2, 0.6, 0], G: [-2, 3.4, 11], T: [3.6, 3, 8] }], [1, Object.assign({}, CH, { G: [-3.6, 1.6, 20] })]]);
  clip('tag', { ko: '태그', st: 'Tag', fps: 24, mark: 0.2, ev: '태그' }, [[0, Object.assign({}, CH)], [0.2, { p: [0, -0.4, 5.2], ln: [0, 4], G: [-0.6, 6.6, 2.4], T: [2, 4.6, 4.6], A: [3.4, -0.6, 0], B: [-3.2, 1.6, 0] }], [0.3, { G: [-0.2, 5.4, 3] }], [0.6, Object.assign({}, CH)]]);
  clip('slide', { ko: '슬라이딩', st: 'Slide', fps: 24, mark: 0.42, ev: '베이스 터치' }, [[0, { p: [0, 0, 7.4], ln: [0, 1.6], A: [1.6, -4, 1], B: [-1.6, 3.6, 0], T: [3.4, 3, 11], G: [-3.6, -2, 9] }], [0.14, { p: [0, -1.6, 5.2], ln: [0, -2], A: [1.8, 0.4, 0.6], B: [-1.4, 5.4, 2.6], T: [4.6, 0, 13], G: [-4.4, -4, 8] }], [0.28, { p: [0, -5, 2.6], ln: [0, -4.8], A: [2.4, -1.4, 1.6], B: [-1.2, 3.4, 1.4], T: [5.2, -5.4, 11], G: [-4, -8.6, 2.6] }], [0.42, { p: [0, -7.6, 1.9], ln: [0, -5.4], A: [2.4, -4, 1.4], B: [-1.2, 1, 0.8], T: [5, -8, 9.6], G: [-4, -12, 1.4] }], [0.58, { ln: [0, -4.6] }], [0.8, { p: [0, -3, 5.4], ln: [0, 1.4], A: [2.2, -3.8, 0], B: [-1.4, 1, 0], T: [4, -1, 8], G: [-3.8, -2, 6] }], [1.05, { p: [0, 0, 8.3], ln: [0, 0.6], A: [2, -0.4, 0], B: [-2, 0.4, 0], T: [4.4, 1, 8.6], G: [-4.4, 1, 8.6] }]]);
  clip('sad', { ko: '아쉬움', st: 'Disappointed', loop: 1, fps: 12 }, [[0, { ln: [0, 2.2], p: [0, 0, 8], T: [3.8, 0.6, 8.8], G: [-3.8, 0.6, 8.8] }], [0.5, { p: [0.4, 0, 7.8], ln: [0, 2.8] }], [0.75, { B: [-2, -1.6, 1.6], ln: [0.4, 2.2] }], [0.95, { B: [-2, 3.4, 0.8], ln: [0, 1.6] }], [1.2, { B: [-2, 0, 0], ln: [0, 2.4], p: [0, 0, 8] }], [1.7, { ln: [0, 2.2] }]]);
  clip('clap', { ko: '박수', st: 'Clap', loop: 1, fps: 12 }, [[0, { p: [0, 0, 8.4], ln: [0, 0.4], T: [3.4, 3.4, 11.2], G: [-3.4, 3.4, 11.2] }], [0.16, { ln: [0, 0.8], T: [0.7, 4.2, 11.8], G: [-0.7, 4.2, 11.8] }], [0.24, { T: [0.7, 4.2, 11.8], G: [-0.7, 4.2, 11.8] }], [0.42, { ln: [0, 0.4], T: [3.4, 3.4, 11.2], G: [-3.4, 3.4, 11.2] }]]);
  clip('joy', { ko: '환호', st: 'Celebrate', loop: 1, fps: 15 }, [[0, { p: [0, 0, 8], T: [4.4, 2, 14], G: [-4.4, 2, 14] }], [0.14, { p: [0, -0.6, 5.8], ln: [0, 2], T: [4.6, 2, 9], G: [-4.6, 2, 9] }], [0.34, { p: [0, 0, 8.8], z: 6, ln: [0, -0.4], T: [4.4, 0.6, 21.5], G: [-3.4, 1.6, 17], A: [2.4, -1.6, 1.4], B: [-2, 0.6, 0] }], [0.54, { p: [0, -0.6, 6], z: 0, ln: [0, 1.6], T: [4.8, 2, 15], G: [-4.8, 2, 14], A: [2.4, 0, 0], B: [-2.4, 0, 0] }], [0.68, { p: [0, 0, 8], T: [4.4, 2, 14], G: [-4.4, 2, 14], ln: [0, 0.6], A: [2, 0, 0], B: [-2, 0, 0] }]]);

  // 달리기 10장: 땅에 닿은 발은 몸이 나아간 만큼 정확히 뒤로 가므로 미끄러지지 않는다. lvl 0 걷기 1 조깅 2 전력 · lean −1 멈추기 0 1 출발
  const GAIT = [{ S: 9.5, st: 0.56, up: 1.8, arm: 2, ln: 0.7 }, { S: 14, st: 0.42, up: 3.2, arm: 3.2, ln: 1.6 }, { S: 18, st: 0.36, up: 5, arm: 4.6, ln: 2.6 }], RUNN = 10, runM = {};
  function run(q, lvl, lean, arms) {
    const key = [q, lvl, lean, arms || ''].join(); if (runM[key]) return runM[key]; const g = GAIT[lvl], ph = q / RUNN, tr = g.S * g.st, v = flat(STAND);
    const leg = f => { f = ((f % 1) + 1) % 1; if (f < g.st) return [tr * (0.52 - f / g.st), 0]; const w = (f - g.st) / (1 - g.st), e = w * w * (3 - 2 * w); return [tr * (-0.48 + e) - Math.sin(w * Math.PI) * (w < 0.5 ? 0.9 : -1.5), g.up * Math.pow(Math.sin(w * Math.PI), 0.85) * (w < 0.5 ? 1.1 : 0.8)]; };
    const a = leg(ph), b = leg(ph + 0.5), sw = Math.cos((ph - 0.02) * 2 * Math.PI), bob = Math.cos((ph - g.st / 2) * 4 * Math.PI); v[13] = 1.3; v[14] = a[0]; v[15] = a[1]; v[16] = -1.3; v[17] = b[0]; v[18] = b[1]; v[2] = 7.9 - bob * 0.45 * (lvl ? 1 : 0.5) - (lean < 0 ? 0.8 : lean > 0 ? 0.5 : 0); v[22] = lvl === 2 ? Math.max(0, -bob) * 0.7 : 0; v[1] = 0; v[6] = g.ln + lean * 1.8; v[3] = -sw * 5 * (lvl + 1); v[4] = sw * 9 * (lvl + 1);
    v[7] = 3.7; v[8] = -sw * g.arm + 0.8; v[9] = 10 + (lvl ? 1 : -1) - sw * g.arm * 0.42; v[10] = -3.7; v[11] = sw * g.arm + 0.8; v[12] = 10 + (lvl ? 1 : -1) + sw * g.arm * 0.42; if (arms === 'up') { v[7] = 4.4; v[8] = 0.5; v[9] = 21 + sw; } v[24] = sw * 0.22 * lvl; v[25] = ph * 2 * Math.PI + 1; return runM[key] = v;
  }

  // ---------- 투구: 사인 → 세트 → 레그킥 → 스트라이드 → 골반 → 상체 → 팔꿈치 → 손목 → 팔로스루 → 수비 준비 ----------
  // 폼마다 준비 손 · 몸 비틀기 · 자세 높이 · 놓는 곳 · 마무리가 모두 다르다. 새 폼은 여기에 한 덩이 더하면 된다
  // set 준비 손 [오른쪽, 앞, 높이] · lo 웅크림 · tw 비틀기 · up 머리 위로 드는 손 · back 팔을 뒤로 뺀 곳 · ck 젖힘 · el 팔꿈치 · rl 놓는 곳 · ln 놓을 때 상체 · u 내디딜 때 골반 높이 · f1~f3 마무리 손 · A1~A3 뒷발 · fall 옆으로 쏠림 · fs 마무리 어깨
  const REL = 0.76, PEND = 1.5, SLOT = {
    over: { set: [0, 3, 12.6], lo: 0, sln: 1.2, tw: 96, up: [0.4, 1.4, 28.5], lean: [-1.6, -1.6], back: [2.4, -5.4, 8], ck: [3.6, -3, 22.5], el: [3.6, 1.4, 27], rl: [2.4, 9.4, 26], ln: [-4.4, 2.4], u: 6.8, B: [-1, 11, 0], f1: [-0.6, 14, 9], f2: [-3.6, 11, 1.8], f3: [-3, 9.6, 2.2], fln: [-0.6, 6.2], A1: [1, 0.6, 3.4], A2: [2, 1.6, 10], A3: [2.8, 4.6, 9], fall: -0.6, fs: -52 },
    three: { set: [0.6, 3.2, 10.6], lo: 0.4, sln: 2, tw: 124, lean: [0.4, -1.4], back: [2.6, -7, 11], ck: [7, -4, 18], el: [10.4, 1, 20], rl: [10.4, 9, 18.4], ln: [-1, 3.6], u: 5.9, B: [-0.6, 11.8, 0], f1: [1.6, 14, 9], f2: [-6, 11, 5.6], f3: [-7.6, 7, 7], fln: [-2, 4.8], A1: [1.6, 0.6, 2.4], A2: [4.2, 3, 6.4], A3: [5.6, 8.4, 4], fall: -2.2, fs: -80 },
    side: { set: [1.4, 3, 7.6], lo: 1.4, sln: 3.4, tw: 132, lean: [0.6, 2.4], back: [4, -8, 9], ck: [10, -5, 11.4], el: [15, 0.4, 11], rl: [16, 6.4, 10.6], ln: [2.8, 4], u: 5, B: [1.6, 11.8, 0], f1: [5, 14, 11.4], f2: [-6.4, 10.4, 11.6], f3: [-8.6, 3.6, 11.4], fln: [-1.4, 2.6], A1: [3, 0.2, 1], A2: [7, 2.2, 2.6], A3: [8.4, 7, 1.6], fall: -1.8, fs: -112 },
    under: { set: [1.6, 3.6, 5.6], lo: 2.4, sln: 4.8, tw: 104, lean: [1.6, 4.4], back: [2, -8.4, 14.6], ck: [9, -6, 3], el: [13.4, -0.4, 1.4], rl: [13.4, 7, 1.6], ln: [4.6, 4.3], u: 3.9, B: [-0.4, 12, 0], f1: [5, 14, 7.6], f2: [-1.6, 12.4, 17.6], f3: [-4.4, 8, 22], fln: [0.8, 3], A1: [2.4, -0.4, 0.4], A2: [4.4, 0.6, 1.6], A3: [5, 6, 2.4], fall: 0.4, fs: -58 },
  };
  const signOf = s => ({ p: [0, -0.4, 8.1 - s.lo], hy: 14, sy: 8, ln: [0, s.sln], T: [s.set[0] + 1.2, s.set[1] - 0.4, s.set[2]], G: s.set, A: [2.2 + s.lo * 0.5, -0.4, 0], B: [-2 - s.lo * 0.5, 1.4, 0], hd: 0 });
  function signClip(slot) {
    const n = 'sign_' + slot; if (CLIPS[n]) return CLIPS[n]; const s = SLOT[slot], a = signOf(s), h = (d, l) => ({ p: [d * 0.3, -0.4, 8.1 - s.lo - Math.abs(d) * 0.3], ln: [0, s.sln + l], G: [s.set[0], s.set[1], s.set[2] - l], T: [s.set[0] + 1.2, s.set[1] - 0.4, s.set[2] - l] });
    return clip(n, { ko: '사인 보기', st: 'Idle', loop: 1, fps: 10 }, [[0, a], [0.5, h(1, 0.5)], [0.8, h(0, -0.4)], [1.1, h(-1, 0.5)], [1.5, a]]);
  }
  function pitchClip(slot, kick) {
    const n = 'pitch_' + slot + '_' + kick; if (CLIPS[n]) return CLIPS[n]; const s = SLOT[slot], q = kick === 'quick', hi = kick === 'high', ps = kick === 'pause', und = slot === 'under', S = s.set, tw = q ? 88 : s.tw, H = 8.8 - s.lo * 0.7, near = (v, d) => [v[0] + d, v[1] - 0.6, v[2] + 0.2], K = [[0, signOf(s)]];
    // 다리 들기: 보통은 무릎을 허리까지, 하이킥은 발끝을 머리 높이로 차올리고, 퀵모션은 땅을 스치듯 밀고 나가고, 멈춤 동작은 든 채로 버틴다
    const foot = q ? [0.6, 4, 1.2] : hi ? [9.4, 3.4, 19] : ps ? [8.4, -0.6, 10.4] : [6.4, 1.6, 8.4], hold = [S[0] + 3, 1.2, hi ? 16.5 : q ? S[2] : Math.max(9, S[2] + 1.6)], ln = q ? [0.4, 1.4] : hi ? [s.lean[0] * 0.5, s.lean[1] - 2.6] : s.lean;
    if (q) K.push([0.2, { hy: 78, sy: 80, p: [0, 0, 7.4 - s.lo * 0.5], ln: [0.4, 1.4], G: hold, T: near(hold, 0.6), A: [0.4, -2, 0], B: [-0.2, 3.2, 0] }]);
    else if (s.up) K.push([0.1, { p: [0, -0.8, 8.2], ln: [0, 0.4], G: [0, 3, 17], T: [1, 2.6, 17], B: [-2.4, -1.6, 0] }], [0.2, { hy: 40, sy: 36, p: [0, -1, 8.6], ln: [0, -1.8], G: s.up, T: [s.up[0] + 1, s.up[1] - 0.4, s.up[2]], A: [0.8, -1.2, 0], B: [-1.8, -2.4, 0] }], [0.29, { hy: 84, sy: 86, G: [2.6, 1.6, 18.6], T: [3.2, 0.8, 18.6], B: [1.2, 2, 4.4], ln: [0.2, -1.4], A: [0.4, -1.6, 0] }]);
    else K.push([0.12, { hy: 50, sy: 50, p: [0, 0.6, H - 0.6], ln: [0.2, s.sln * 0.6], G: near(hold, 0), T: near(hold, 0.8), A: [0.8, -1.6, 0], B: [-0.4, 3.2, 0] }], [0.24, { hy: 86, sy: 90, p: [0, 0.2, H], ln: [s.lean[0] * 0.5, s.lean[1] * 0.5], G: hold, T: near(hold, 0.6), A: [0.4, -1.8, 0], B: [1.2, 3, 3.6] }]);
    const top = { hy: tw, sy: tw + (q ? 4 : 14), p: [0, -1.3, H], ln, B: foot, G: hold, T: near(hold, 0.6), A: [0.4, -1.8, 0] };
    if (ps) K.push([0.33, top], [0.42, { B: [8, -1.6, 7], p: [0, -1.4, H - 0.3] }], [0.5, Object.assign({}, top, { B: [8.6, -0.8, 12], p: [0, -1.2, H + 0.2] })]); else K.push([q ? 0.36 : 0.38, top], [q ? 0.44 : 0.45, { p: [0, -0.5, H - 0.4], B: q ? [0.2, 6, 1.4] : [foot[0], foot[1] + 0.6, foot[2] - 1] }]);
    K.push([ps ? 0.575 : 0.54, { hy: tw - 10, sy: tw + 20, p: [0.2, 2.6, (H + s.u) / 2], ln: [s.lean[0] * 0.5, s.lean[1] * 0.4], B: [q ? 1 : 2.6, 7, hi ? 6 : 2.4], T: s.back, G: [s.fall * 0.4, 8, 11] }],
      [0.635, { hy: tw * 0.55, sy: tw + 12, p: [0, 5, s.u], ln: und ? [3.6, 4] : slot === 'side' ? [1.4, 3] : [0, -1.6], A: [0.6, -1.2, 0], B: s.B, T: [(s.back[0] + s.ck[0]) / 2, Math.min(s.back[1], s.ck[1]), (s.back[2] + s.ck[2]) / 2], G: [-1.4, 11.6, und ? 9.6 : slot === 'over' ? 17 : 12.6] }],
      [0.675, { hy: 20, sy: tw * 0.72, p: [0, 5.8, s.u - 0.3], T: s.ck, G: [-2.8, 9.6, 11], ln: und ? s.ln : [s.ln[0] * 0.6, s.ln[1] * 0.3] }], [0.715, { hy: -4, sy: 36, p: [0, 6.4, s.u - 0.2], T: s.el, G: [-4, 7, 10], ln: [s.ln[0] * 0.9, s.ln[1] * 0.6] }],
      [REL, { hy: -14, sy: -18, p: [0, 6.8, s.u], T: s.rl, G: [-4, 6, 9], ln: s.ln, A: [0.8, -0.6, 0.6] }], [0.8, { hy: -20, sy: -44, T: s.f1, p: [0, 7.4, s.u - 0.3], A: s.A1, ln: [(s.ln[0] + s.fln[0]) / 2, (s.ln[1] + s.fln[1]) / 2 + 0.5] }],
      [0.87, { hy: -36, sy: s.fs - 12, p: [s.fall * 0.7, 8.6, s.u], T: s.f2, A: [s.A2[0], s.A2[1] - 0.6, s.A2[2] + 3.4], ln: [s.fln[0] * 1.2, Math.min(6.4, s.fln[1] + 1.2)], G: [-5.4, 3.4, 10.6] }], [0.98, { hy: -34, sy: s.fs - 18, p: [s.fall * 1.3, 9.4, s.u + 0.5], T: s.f3, A: [s.A3[0] + 0.8, s.A3[1], s.A3[2] + 2.4], G: [-5.6, 2.6, 11.4] }], [1.08, { T: [s.f3[0] * 0.8, s.f3[1] + 1, s.f3[2]], ln: [s.fln[0] * 0.7, s.fln[1] * 0.8] }],
      [1.22, { hy: 0, sy: -20, p: [s.fall * 0.5, 8.6, 6.6], A: [3.4, 9.6, 0], B: [-1.8, 11.2, 0], T: [0.8, 11.4, 7.4], G: [-3.6, 11, 7.6], ln: [0, 3.2] }], [1.36, { hy: 0, sy: 0, p: [0, 8.8, 6.7], T: [3, 12.6, 6.6], G: [-3, 13, 6.4], ln: [0, 2.8] }], [PEND, { p: [0, 8.8, 7], T: [3, 12.4, 7], G: [-3, 12.8, 7] }]);
    return clip(n, { ko: '투구', st: 'Pitch', dur: PEND, mark: REL, N: 60, ev: '릴리스', ball: 1 }, K);
  }

  // ---------- 타격 (앞 = 투수 쪽, 가슴은 홈플레이트 쪽) ----------
  // 폼마다 서는 자세(발 너비 · 몸 높이 · 손 · 배트) · 기다리는 리듬(wv: 셋째까지 세 박자) · 배트 흔들기(wg) · 다리(up · tap · st) · 마무리(fin)가 다르다. 맞는 순간의 배트 길은 모두 같다
  const FORM = {
    basic: { fin: [-4.8, -0.8, 16.4, -152, 30, -66, -0.4, -0.8] },
    // 레그킥: 뒷발에 서서 앞무릎을 까딱이다가 허리 위까지 번쩍 든다
    kick: { one: 1, up: 12, el: 66, u: 0.4, T: [0.2, -4.8, 16.6], A: [0, -2.4, 0], B0: [0.4, 1.4, 0], ln: [0.2, -1.4], ld: [-0.6, -3.4], st: 8.2, wv: [{ B: [0.8, 1.6, 3.4], p: [0, -1.4, 8.2] }, { B: [0.4, 1.4, 0], p: [0, -0.6, 8.3] }, { B: [0.8, 1.6, 3.4], p: [0, -1.4, 8.2] }], fin: [-3.6, -1.6, 21, -172, 58, -84, -1, -3.8] },
    // 토탭: 몸무게를 뒤에 두고 앞발 끝으로 땅을 톡톡 찍는다
    tap: { tap: 1, el: 40, T: [2, -3.8, 13], A: [0, -3.4, 0], B0: [0.6, 5, 0], u: -0.4, ln: [0.8, -2], wg: 3, st: 5.6, wv: [{ B: [0.6, 4.4, 2.8], p: [0, -1.8, 7.4] }, { B: [0.6, 5.2, 0], p: [0, -1.4, 7.4] }, { B: [0.6, 4.4, 2.8], p: [0, -1.8, 7.4] }], fin: [-5.4, 2.4, 12.4, -112, 6, -44, 0.2, 0.4] },
    // 웅크린 자세: 발을 넓게 벌리고 깊이 앉아 위아래로 들썩인다
    crouch: { u: -3.9, ln: [5, 0.8], el: 26, T: [1.6, -5, 11.6], A: [0.4, -6, 0], B0: [0.2, 6.2, 0], up: 0.7, st: 7, wg: 5, wv: [{ p: [0, -0.4, 3.2], T: [1.6, -5, 10.8] }, { p: [0, 0.4, 4.5] }, { p: [0, -0.4, 3.2], T: [1.6, -5, 10.8] }], fin: [-5.2, 0.4, 13.6, -140, 2, -62, 2.4, 1], low: 1 },
    // 배트 세우기: 두 발을 모으고 꼿꼿이 서서 손을 머리 위로, 배트로 큰 원을 그린다
    upright: { one: 1, u: 1, el: 88, dir: 200, T: [0.4, -2.8, 21.6], A: [0, -0.9, 0], B0: [0, 0.9, 0], ln: [-0.2, -0.4], up: 4.6, st: 6.8, wv: [{ bt: [150, 58], p: [0, 0.8, 8.8], ln: [0, 0.9] }, { bt: [210, 80], p: [0, 0, 8.9] }, { bt: [262, 52], p: [0, -0.8, 8.8], ln: [0, -1.4] }], fin: [-4.4, -1, 20, -168, 46, -92, -0.6, -1.8] },
    // 오픈 스탠스: 앞발을 활짝 열어 가슴이 투수를 본다. 던질 때 닫으며 들어온다
    open: { one: 1, B0: [-8.8, 0.6, 0], A: [1.4, -3.2, 0], hy: 0, sy: 14, hd: 20, el: 70, T: [3.4, -3.6, 15], u: -0.8, wg: 12, up: 4.6, st: 6.6, wv: [{ B: [-8.8, 1.2, 2], p: [-0.6, -0.6, 7] }, { B: [-8.8, 0.6, 0], p: [-1.6, 0, 6.9] }, { B: [-8.8, 1.2, 2], p: [-0.6, -0.6, 7] }], fin: [-5.6, -1.4, 15, -186, 16, -100, -0.6, 0] },
    // 배트 눕히기: 가장 넓게 벌려 다리를 거의 떼지 않고, 어깨에 배트를 얹은 채 앞뒤로 흔든다
    flat: { el: 2, dir: 196, T: [0.8, -2.8, 12.6], A: [0, -7, 0], B0: [0, 6.8, 0], u: -2, ln: [1.6, 0], up: 0.3, st: 7, wg: 2, wv: [{ p: [0, -2.4, 5.8], ln: [1.6, -1] }, { p: [0, 0, 5.9] }, { p: [0, 2, 5.8], ln: [1.6, 0.8] }], fin: [-4.6, 3, 11.6, -100, -2, -36, 0.6, 1] },
    // 어깨에 걸치기: 가슴까지 투수 쪽으로 돌려 마주 보고, 몸을 웅크린 채 배트를 뒤 어깨에 눕혀 얹는다
    violin: { B0: [-7.4, -0.4, 0], A: [1.6, -3.4, 0], hy: -8, sy: -6, hd: 6, el: 8, dir: 196, T: [3.4, -0.6, 14.6], u: -2, ln: [3.4, 0.6], wg: 3, up: 3, st: 6.2, wv: [{ p: [-0.4, -0.8, 5.6], ln: [3.8, 0.2] }, { p: [-0.6, 0, 5.9] }, { p: [-0.4, 0.6, 5.7], ln: [3.8, 1] }], fin: [-5, 0.6, 13.4, -150, 8, -70, 0.6, 0.6] },
    // 두 발 모으기: 발과 무릎을 딱 붙이고 두 손을 가슴 앞에 모아 배트를 세운다
    close: { u: -1, el: 84, dir: 190, T: [3.4, 0.4, 11.6], A: [0, -0.7, 0], B0: [0, 0.7, 0], ln: [2.4, 0.4], up: 3, st: 5.4, wg: 4, wv: [{ p: [0, -0.3, 6.2], T: [3.4, 0.4, 10.8] }, { p: [0, 0.2, 7] }, { p: [0, -0.3, 6.2], T: [3.4, 0.4, 10.8] }], fin: [-5.2, 1.4, 14, -128, 12, -56, 0, 0] },
  };
  function batTracks(form) {
    const id = 'bat_' + form; if (CLIPS[id]) return CLIPS[id]; const F = FORM[form] || {}, d = F.u || 0, u = 7.9 + d, el = F.el == null ? 56 : F.el, dr = F.dir || 212, T0 = F.T || [1.2, -4, 15.2], B0 = F.B0 || [0, 4, 0], A = F.A || [0, -3.4, 0], wg = F.wg || 9, ln0 = F.ln || [0.9, 0], ld = F.ld || [ln0[0], ln0[1] - 1];
    const st = { p: [0, 0, u], hy: F.hy || 88, sy: F.sy || 94, ln: ln0, T: T0, G: T0, A, B: B0, hd: F.hd || 78, bt: [dr, el] };
    const wag = [[0, st], [0.35, { bt: [dr - wg * 0.8, el - wg], T: [T0[0] + 0.6, T0[1] - 0.4, T0[2] - 0.7], p: [0, -0.7, u - 0.3] }], [0.7, { bt: [dr + wg * 0.5, el + wg * 0.4], T: T0, p: [0, 0.4, u] }], [1.05, { bt: [dr - wg * 0.5, el - wg * 0.6], T: [T0[0] + 0.4, T0[1], T0[2] - 0.5], p: [0, -0.5, u - 0.3] }], [1.4, st]]; if (F.wv) F.wv.forEach((o, i) => Object.assign(wag[i + 1][1], o));
    // 힘 모으기: 어깨를 투수 반대쪽으로 말고 손을 뒤로 뺀 뒤, 앞발을 크게 내디딘다
    const up = F.up == null ? 3.4 : F.up, bk = [T0[0] - 1.4, T0[1] - 2, T0[2] + (form === 'upright' ? -2 : 0.4)], load = { hy: 112, sy: 138, p: [0, -2.6, u - 0.2], ln: ld, T: bk, bt: [dr + 10, el + 4], B: up > 6 ? [2.8, 3, up] : [1.4, 2.6, up], hd: 78 }, land = { hy: 62, sy: 136, p: [0, 1.2, u - 0.9], ln: [ln0[0] + 0.2, -0.8], T: [bk[0], bk[1] - 0.6, Math.min(16.4, T0[2] - 0.3)], bt: [222, clamp(el - 6, 24, 60)], A, B: [0, F.st || 6.4, 0], hd: 78 };
    const pre = F.tap ? [[0, st], [0.24, { p: [0, -1, u], B: [0.4, 0.6, 1.4], hy: 96, sy: 104 }], [0.38, { p: [0, -1.6, u - 0.5], B: [0.6, -0.6, 0], hy: 102, sy: 114, T: bk }], [0.55, { B: [0.6, -0.4, 0], p: [0, -1.8, u - 0.5], sy: 120 }], [0.78, { p: [0, -0.4, u - 0.4], B: [0.4, 3, 1.4] }], [1, land]]
      : [[0, st], [0.28, { p: [0, -1.1, u], B: [B0[0] * 0.4 + 0.6, 3, up * 0.5], hy: 98, sy: 108 }], [0.54, load], [up > 6 ? 0.68 : 0.6, { p: [0, -1.9, u], B: up > 6 ? [2.6, 3.4, up - 0.6] : [1.2, 3, up] }], [0.84, { p: [0, 0, u - 0.4], B: [0.6, (F.st || 6.4) - 0.6, up * 0.2] }], [1, land]];
    const ly = d * 0.15, uc = u - Math.min(0, d) * 0.7, N = F.fin, sw = [[0, land], [0.12, { hy: 24, sy: 118, T: [1.4, -3.4, 12.8 + ly], bt: [212, 28], p: [0, 1.6, u - 1.1] }], [0.24, { hy: 2, sy: 82, T: [4.4, -0.2, 11 + ly], bt: [166, 2] }], [0.33, { hy: -4, sy: 48, T: [5.6, 2.6, 10.4 + ly], bt: [122, -5] }], [0.4, { hy: -12, sy: 28, T: [5.4, 4.4, 10.4 + ly], bt: [84, -6], p: [0, 2.1, uc - 1.1], ln: [-0.2, -1.6], A: [0.4, -3, 0.9] }], [0.5, { sy: -8, T: [2.6, 7.6, 12 + ly], bt: [24, 6], p: [0, 2.7, uc - 0.9], ln: [-0.6, -2.2], A: [0.8, -2.6, 1.8] }],
      [0.62, { hy: -32, sy: N[5] * 0.7 - 8, T: [-2.6, 5.4, (N[2] + 12) / 2], bt: [-48, Math.max(34, N[4])], A: [0.9, -2.6, 1.5] }], [0.78, { hy: -44, rl: F.one ? 0.6 : 0, sy: N[5] * 1.05 - 10, T: [N[0] * 0.95, Math.max(N[1], 1.4), N[2] - 0.4], bt: [Math.max(N[3], -122), N[4]], p: [0, 2.2, u - (F.low && u > 7 ? 0.9 : 0.5)], ln: [N[6], N[7] * 0.8] }], [1, { hy: -46, rl: F.one ? 1 : 0, sy: N[5] - 14, T: [N[0], N[1], N[2]], bt: [N[3], N[4]], A: [1.2, -2.2 - (F.low ? 1.6 : 0), F.low ? 0.6 : 1.8], ln: [N[6], N[7]], hd: 40 }]];
    const w0 = track(wag), p0 = track(pre), s0 = track(sw), fin = s0[s0.length - 1].v, lv = p0[p0.length - 1].v, post = (keys, first) => track([[0, {}]].concat(keys), first);
    const C = CLIPS[id] = { name: id, wag: w0, pre: p0, sw: s0 }, down = { rl: 0, T: [3, 2.4, 8.6], bt: [40, -28], hy: 30, sy: 24, p: [0, 0.6, 8], ln: [0.4, 1.6] };
    C.take = post([[0.14, { hd: 60 }], [0.45, { p: [0, 0.4, 8.1], hy: 70, sy: 70, T: [3, 0.6, 11], bt: [70, 34], B: [0, 5, 0] }], [0.9, { T: [3.4, 1.6, 10], bt: [50, 20], hd: 30 }]], lv);
    C.miss = post([[0.12, { sy: -122, hy: -62, p: [0.8, 2.8, u - 1.2], ln: [-2.4, 2.8], bt: [-222, 6], T: [-5.2, -1.4, 12.4], A: [2.4, 0.4, 4.4] }], [0.3, { A: [5.6, 4, 0], p: [2.6, 3.8, 6], ln: [2.8, 4.4], sy: -100, hy: -56 }], [0.5, { A: [5, 3, 0], p: [1.4, 2.6, 6.8], ln: [-1.8, 2.2], sy: -56, hy: -30 }], [0.78, Object.assign({}, down, { B: [0, 5.4, 0], A: [2.4, 0, 0], sy: 0, hy: 0 })], [1.1, { ln: [0, 0.8] }]], fin);   // 헛스윙: 힘에 끌려 한 발 휘청하고 선다
    C.foul = post([[0.16, { sy: -52, hd: 100, bt: [-140, 40] }], [0.42, { hd: 130, T: [-3, 1.6, 15] }], [0.85, Object.assign({}, down, { A: [1.6, -2, 0] })]], fin);
    const dis = { rl: 0, ln: [0.2, 3.2], T: [2.6, 2.6, 8], bt: [24, -40], hd: 40 };
    C.kswing = post([[0.12, { sy: -112, hy: -56, p: [0.6, 2.4, u - 1.2], ln: [-1.8, 2.6], T: [-5, -1, 12.6], bt: [-214, 10], A: [2, 0, 3.6] }], [0.34, { A: [3.2, 1.6, 0], p: [1, 2.4, 6.6], ln: [0.4, 3.2] }], [0.7, Object.assign({ hy: 20, sy: 10, p: [0, 1.4, 7.7], B: [0, 4, 0] }, dis)], [0.95, { ln: [-0.6, 3.6], hd: 90 }], [1.2, { ln: [0.4, 3.2], hd: 40 }]], fin);
    C.klook = post([[0.2, { hd: 70, p: [0, -0.4, 8] }], [0.5, { T: [1.6, -2, 13], ln: [-0.6, -1.2], hd: 110 }], [0.85, Object.assign({ hy: 40, sy: 30, p: [0, 0.4, 7.8], B: [0, 4, 0] }, dis)], [1.2, { ln: [0, 3.6] }]], lv);
    C.walk = post([[0.2, { T: [2, -1, 12], bt: [120, 40], hd: 20 }], [0.42, { p: [0, 1, 8.2], hy: 60, sy: 40, T: [5, 3, 11], bt: [80, 8], A: [1, -1.4, 1], B: [0, 5, 0] }]], lv);
    C.hbp = post([[0.08, { p: [-1.6, -0.6, 7.4], hy: 128, sy: 150, ln: [-2.4, 0], T: [-1, -4, 13], bt: [250, 40], B: [-0.6, 4, 2] }], [0.24, { p: [-2.2, -0.6, 6.6], ln: [-3, 0.6], B: [-2.6, 3, 0], hd: 100 }], [0.6, { p: [-2, 0, 7], ln: [-1.6, 2.4], hy: 80, sy: 90, T: [1, 1, 9], bt: [30, -30] }], [1.1, { ln: [-0.6, 1.4], p: [-1.6, 0, 7.8] }]], lv);
    C.admire = post([[0.2, { rl: 0, p: [0, 1.2, 8.7], sy: -40, ln: [0, -0.8], hd: 50, T: [-4, 2, 17] }], [0.5, { T: [-3, 4, 18.4], bt: [-100, 60], sy: -20 }], [0.62, { T: [-1, 6, 20], bt: [-20, 70], G: [-3.6, 3, 10] }], [0.86, { T: [8.4, 4.4, 19], G: [-4.4, 1, 8.6], ln: [0, -1.4], hy: -20, sy: -10 }], [1.02, { T: [8, 4.4, 16.4] }], [1.2, { T: [8.6, 4.4, 19.6] }]], fin);
    C.go = post([[0.1, { rl: 0, sy: -20, T: [-1, 4.6, 12], bt: [-40, 0], A: [1.6, 0, 2.6], p: [0, 2, 7.2], ln: [0.6, 2.4] }]], fin);
    C.gob = post([[0.12, { sy: -100, hy: -58, p: [0.2, 3, u - 0.6], ln: [-1.2, -2.4], T: [-5.4, -1.2, N[2] + 1.2], bt: [-204, 24], A: [2.2, -0.6, 3.8], hd: 30 }], [0.3, { sy: -88, ln: [-0.8, -1.6] }], [0.46, { rl: 0, sy: -20, hy: -20, T: [-1, 4.6, 12], bt: [-50, 0], A: [1.6, 0, 2.6], p: [0, 2, 7.2], ln: [0.6, 2.4] }]], fin);   // 잘 맞은 타구: 끝까지 감아 돌린다
    C.bunt = track([[0, st], [0.35, { hy: 40, sy: 34, p: [0, 0.6, 6.6], ln: [0.4, 2.2], T: [5, 4, 11.4], G: [5, 4, 11.4], bt: [70, 6], A: [1.6, -2.4, 0], B: [-1, 4.4, 0], hd: 14 }], [1, {}]]); return C;
  }
  // 장 수 (연습장 표시 · 확인용)
  const frames = c => c.N || Math.max(1, Math.round(c.dur * c.fps));
  function pose(c, t) { const n = frames(c), d = c.dur; let q = Math.floor(t / d * n + 1e-4); q = c.loop ? ((q % n) + n) % n : clamp(q, 0, n); return { q, v: c.K ? (c.P || (c.P = []))[q] || (c.P[q] = sample(c.K, q / n * d)) : null }; }
  Rig = { CELL, OX, OY, flat, STAND, track, sample, mix, solve, sprite, put, run, signClip, GAIT, RUNN, CLIPS, pose, frames, pitchClip, batTracks, SLOT, FORM, REL, PEND, NP, RAD, stats: () => ({ made: miss, kept: cache.size, sheets: sheets.filter(Boolean).length }) };
})();

// ===== custom =====
// 캐릭터 만들기 (베타, 사용자 요청 2026-12-27): 얼굴 · 몸 · 타격폼 · 투구폼을 고르면 시험 경기와 연습장의 내 선수가 그 모습으로 뛴다
// 고른 값은 'gg_char'에 저장하고, 모드마다 따로 만든 것은 이름표를 붙여 저장한다(js/own.js). 선수에게는 p.cz 로 붙고, 그림은 Art.look → Rig.raster 가 읽는다. 겉모습은 판정에 영향이 없다(타격폼의 컨택 · 파워만 원래 규칙대로)
(function () {
  const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, m => '&#' + m.charCodeAt(0) + ';');
  const DEF = { n: '내 선수', S: 0, H: 0, hs: 'short', eye: 'dot', ec: 0, brow: 0, mo: 'base', beard: 'no', gl: 'no', deco: 'no', kg: 85, cm: 184, glv: 0, bt: 0, th: 'R', bh: 'R', form: 'basic', slot: 'three', kick: 'normal', bs: 1, bd: 1, bl: 1, ps: 1, pd: 1, pl: 1 };
  const L3 = (a, b, c) => [[0, a], [1, b], [2, c]], col = (k, ko) => ({ k, ko, col: Art.CZ[k === 'ec' ? 'E' : k] });
  const TABS = {
    face: ['얼굴', () => [col('S', '피부'), col('H', '머리 색'), { k: 'hs', ko: '머리 모양', f: 1, o: [['short', '짧게'], ['buzz', '아주 짧게'], ['side', '구레나룻'], ['fringe', '앞머리'], ['bob', '단발'], ['curly', '곱슬'], ['mullet', '뒷머리'], ['pony', '묶음'], ['long', '길게']] }, { k: 'eye', ko: '눈', f: 1, o: [['dot', '기본'], ['big', '큰 눈'], ['thin', '가는 눈'], ['smile', '웃는 눈'], ['sleepy', '졸린 눈'], ['fierce', '매서운 눈'], ['spark', '반짝 눈'], ['lash', '속눈썹']] }, col('ec', '눈 색'), { k: 'brow', ko: '눈썹', f: 1, o: [[0, '옅게'], [1, '진하게'], [2, '치켜뜬'], [3, '처진']] }, { k: 'mo', ko: '입', f: 1, o: [['base', '기본'], ['smile', '미소'], ['grin', '활짝'], ['flat', '꾹 다문'], ['sad', '시무룩'], ['open', '벌린'], ['gum', '풍선껌']] }, { k: 'beard', ko: '수염', f: 1, o: [['no', '없음'], ['stub', '까칠'], ['chin', '턱수염'], ['must', '콧수염'], ['goat', '염소수염'], ['full', '덥수룩']] }, { k: 'gl', ko: '안경', f: 1, o: [['no', '없음'], ['glass', '안경'], ['sun', '선글라스'], ['gogg', '고글']] }, { k: 'deco', ko: '꾸미기', f: 1, o: [['no', '없음'], ['black', '아이블랙'], ['blush', '볼 붉게'], ['freck', '주근깨'], ['mole', '점'], ['band', '반창고'], ['scar', '흉터']] }]],
    body: ['몸', () => [{ k: 'cm', ko: '키', r: [163, 205], u: 'cm' }, { k: 'kg', ko: '체격', r: [60, 145], n: 1 }, col('glv', '글러브'), col('bt', '배트')]],
    bat: ['타격폼', () => [{ k: 'bh', ko: '타석', o: [['R', '우타'], ['L', '좌타']] }, { k: 'form', ko: '폼', o: Object.entries(Art.BAT_FORMS).map(([k, x]) => [k, x.ko]) }, { k: 'bs', ko: '발 간격', o: L3('좁게', '보통', '넓게') }, { k: 'bd', ko: '자세 높이', o: L3('낮게', '보통', '높게') }, { k: 'bl', ko: '다리 들기', o: L3('조금', '보통', '크게') }]],
    pit: ['투구폼', () => [{ k: 'th', ko: '던지는 손', o: [['R', '오른손'], ['L', '왼손']] }, { k: 'slot', ko: '팔 각도', o: Object.entries(Pitch.SLOTS).map(([k, x]) => [k, x.ko]) }, { k: 'kick', ko: '다리 동작', o: Object.entries(Pitch.KICKS).map(([k, x]) => [k, x.ko]) }, { k: 'ps', ko: '보폭', o: L3('좁게', '보통', '넓게') }, { k: 'pd', ko: '자세 높이', o: L3('낮게', '보통', '높게') }, { k: 'pl', ko: '다리 들기', o: L3('조금', '보통', '크게') }]],
  };
  // 기본으로 고를 수 있는 것은 항목마다 다섯 가지까지 (사용자 요청 2026-12-28). 나머지도 지우지 않는다: 이미 그 모습인 캐릭터는 그대로이고, 그 하나만 목록 끝에 함께 보인다
  const MAX = 5, BASE = { S: [5, 0, 2, 3, 6], H: [0, 2, 4, 7, 5], hs: ['short', 'buzz', 'fringe', 'curly', 'long'], eye: ['dot', 'big', 'thin', 'smile', 'fierce'], mo: ['base', 'smile', 'grin', 'flat', 'open'], beard: ['no', 'stub', 'chin', 'must', 'full'], deco: ['no', 'black', 'freck', 'band', 'scar'], form: ['basic', 'kick', 'tap', 'crouch', 'upright'] };
  const vals = x => x.col ? x.col.map((_, i) => i) : x.o.map(y => y[0]), base5 = x => BASE[x.k] || vals(x).slice(0, MAX), shown = x => { const b = base5(x); return b.includes(C[x.k]) ? b : b.concat([C[x.k]]); };
  const BODY = [[66, '아주 마름'], [78, '날씬'], [92, '보통'], [107, '다부짐'], [126, '거구'], [999, '초거구']], fat = v => BODY.find(b => v < b[0])[1];   // 체격은 숫자 대신 이름으로 보여 준다
  let C = null, tab = 'face', L = {}, B = null, sig = '', BS = false, X = null;   // BS: 감독 만들기 (얼굴 · 몸만). X: 인생 만들기 (js/birth.js 가 칸을 정한다)
  const tabs = () => X ? X.tabs().map(([k, t]) => [k, [t]]) : Object.entries(TABS).filter(([k]) => !BS || (k !== 'bat' && k !== 'pit')), rows = t => TABS[t][1]().filter(x => X && !BS ? x.k !== 'bh' && x.k !== 'th' : !BS || (x.k !== 'glv' && x.k !== 'bt'));
  function parse(o) {   // 모르는 값은 기본값으로
    const C = Object.assign({}, DEF);
    if (o.cm == null && o.ht != null) { o.cm = [174, 184, 194, 163, 205][o.ht]; o.kg = [73, 85, 99, 113, 60, 130][o.bw]; }   // 단추로 고르던 때의 저장
    if (o.deco === 'sun') { o.gl = 'sun'; o.deco = 'no'; }
    for (const t in TABS) for (const x of TABS[t][1]()) { const v = o[x.k]; if (x.r ? Number.isInteger(v) && v >= x.r[0] && v <= x.r[1] : x.col ? Number.isInteger(v) && x.col[v] : x.o.some(y => y[0] === v)) C[x.k] = v; } if (typeof o.n === 'string' && o.n.trim()) C.n = o.n.trim().slice(0, 8); return C;
  }
  const box = Own('gg_char', parse), get = box.get, save = () => box.put(C);   // get: 저장이 없으면 null
  const row = x0 => { const x = x0.r || x0.col ? x0 : Object.assign({}, x0, { o: shown(x0).map(v => x0.o.find(y => y[0] === v)) }); return `<h2>${x.ko}${x.r && !x.n ? ` <output id="czv-${x.k}">${C[x.k]}${x.u}</output>` : ''}</h2><div class="czr">${x.r ? `${x.n ? '' : `<span>${x.r[0]}</span>`}<input type="range" data-czr="${x.k}" data-u="${x.u || ''}"${x.n ? ` aria-valuetext="${fat(C[x.k])}"` : ''} min="${x.r[0]}" max="${x.r[1]}" value="${C[x.k]}" aria-label="${x.ko}">${x.n ? '' : `<span>${x.r[1]}</span>`}` : x.f ? x.o.map(([v, t]) => `<button class="czo fc${C[x.k] === v ? ' on' : ''}" data-cz="${x.k}" data-v="${v}" aria-pressed="${C[x.k] === v}"><canvas data-fc="${x.k}:${v}" width="52" height="54"></canvas>${t}</button>`).join('') : x.col ? shown(x).map(i => [x.col[i], i]).map(([h, i]) => `<button class="czc${C[x.k] === i ? ' on' : ''}" style="background:${h}" data-cz="${x.k}" data-v="${i}" aria-label="${x.ko} ${i + 1}" aria-pressed="${C[x.k] === i}"></button>`).join('') : x.o.map(([v, t]) => `<button class="czb${C[x.k] === v ? ' on' : ''}" data-cz="${x.k}" data-v="${v}" aria-pressed="${C[x.k] === v}">${t}</button>`).join('')}</div>${x.n ? `<output class="czf" id="czv-${x.k}">${fat(C[x.k])}</output>` : ''}`; };
  const note = () => tab === 'bat' || tab === 'pit' ? (() => `겉모습만 바뀐다`)() : '';
  function opts() { const e = $('czo'); if (!e) return; e.innerHTML = `<div class="czt"${tabs().length < 2 ? ' hidden' : ''}>${tabs().map(([k, t]) => `<button class="${tab === k ? 'on' : ''}" data-cz="tab" data-v="${k}" aria-pressed="${tab === k}">${t[0]}</button>`).join('')}</div>${X && X.body(tab) || rows(tab).map(row).join('')}${note() ? `<p class="czn">${note()}</p>` : ''}`; if (X) X.after(); }
  const need = () => { C = box.own(); if (!C) { C = Object.assign({}, get() || DEF); save(); } };
  // o: 모드에서 부를 때 { h 제목, boss 감독, end 아래 단추, nt 설명 }
  function html(o) {
    BS = !!(o && o.boss); X = o && o.x || null; tab = X ? X.tab0 || X.tabs()[0][0] : 'face'; need(); sig = ''; o = o || { h: '캐릭터 만들기 <small>베타</small>', end: '<button class="big" data-a="start">이 선수로 3이닝 경기</button><div class="row"><button class="plain" data-a="uni">유니폼 꾸미기</button><button class="plain" data-a="lab">연습장</button><button class="plain" data-a="set">설정으로</button></div>', nt: '' };
    return `<div class="card set czz${o.mk ? " mk" : ""}"><h1>${o.h}</h1><div class="cols"><div class="czl"><canvas id="czv" width="320" height="150" role="img" aria-label="${BS ? '감독 미리 보기: 얼굴, 앞모습, 뒷모습' : '내 선수 미리 보기: 얼굴, 타격, 투구'}"></canvas><div class="row"${X && X.step ? ' hidden' : ''}><input id="czname" maxlength="8" value="${X && C.n === DEF.n ? '' : esc(C.n)}" placeholder="이름" aria-label="이름">${X ? `<label class="czbn"><span>${X.field[0]}</span><input id="${X.field[1]}" inputmode="numeric" maxlength="2" value="${X.field[2]()}"></label>` : ''}<button class="plain" data-cz="rand">섞기</button><button class="plain" data-cz="reset">처음으로</button></div></div><div id="czo"></div></div><div class="end">${o.end}<small class="nt">${o.nt}</small></div></div>`;
  }
  // 미리 보기: 얼굴 · 타격(준비 → 스윙) · 투구. 경기와 같은 그림을 쓴다
  // 얼굴 작은 그림: 지금 얼굴에서 그 하나만 바꾼 모습. 고른 것이 바뀔 때만 다시 그린다
  function faces() { const s = JSON.stringify(C); document.querySelectorAll('#cover canvas[data-fc]').forEach(cv => { if (cv._s === s) return; cv._s = s; const [k, v] = cv.dataset.fc.split(':'), c = cv.getContext('2d'); c.fillStyle = '#5a9a58'; c.fillRect(0, 0, 52, 54); Art.head(c, Art.look({ name: C.n, hand: 'R', cz: Object.assign({}, C, { [k]: typeof DEF[k] === 'number' ? +v : v }) }, Data.teams()[1]), 6, 4, 4, 0); }); }
  const tmOf = () => X && X.team() || Data.teams()[1];
  function paint(now) {
    if (C) faces();
    const cv = $('czv'); if (!cv || !C) return; const s = JSON.stringify(C) + (X && X.team() ? X.team().name : ''); if (s !== sig) { sig = s; const tm = tmOf(); L = { b: Art.look({ name: C.n, hand: C.bh, cz: C }, tm), p: Art.look({ name: C.n, hand: C.th, cz: C }, tm) }; B = Rig.batTracks(C.form); }
    const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.fillStyle = '#17275c'; c.fillRect(0, 0, 96, 150); c.fillStyle = '#4d9b4b'; c.fillRect(96, 0, 224, 150); c.fillStyle = '#b98358'; c.fillRect(96, 116, 224, 20);
    c.fillStyle = L.b.J; c.fillRect(20, 104, 56, 46); c.fillStyle = L.b.JD; c.fillRect(44, 104, 8, 46); Art.head(c, L.b, 18, 42, 6, 0);
    const put = (l, k, v, o, x) => { c.fillStyle = 'rgba(20,20,20,.25)'; c.fillRect(x - 24, 131, 48, 7); Rig.put(c, Rig.sprite(['CZ', l.key, k].join('|'), () => ({ L: l, v, o })), x, 134, 3); };
    const at = X ? 276 : 0; if (X && !BS) { put(L.p, 'xf', Rig.flat(Rig.STAND), { yaw: 180, tilt: 0.3, k: 1.25, hu: 1.3 }, 130); put(L.p, 'xb' + X.num(), Rig.pose(Rig.pitchClip('three', 'normal'), 0).v, { yaw: 340, tilt: 0.3, k: 1.25, hu: 1.3, num: X.num() }, 198); }
    if (BS) { const ps = Rig.pose(Rig.CLIPS.idle, now / 1000); put(L.p, 'm' + ps.q, ps.v, { yaw: 180, tilt: 0.3, k: 1.25, hu: 1.3 }, 158); put(L.p, 'n' + ps.q, ps.v, { yaw: 0, tilt: 0.3, k: 1.25, hu: 1.3 }, 262); return; }
    if (!X || !X.pit()) { const t = now / 1000 % 3.4, sw = View.SWMS / 1000; let K, u, k; if (t < 1) { K = B.wag; u = Math.floor(t * 10) / 10; k = 'w'; } else if (t < 1.9) { K = B.pre; u = Math.round((t - 1) / 0.9 * 20) / 20; k = 'p'; } else if (t < 1.9 + sw) { K = B.sw; u = Math.round((t - 1.9) / sw * 15) / 15; k = 's'; } else { K = B.gob; u = Math.floor((t - 1.9 - sw) * 15) / 15; k = 'g'; } put(L.b, 'b' + k + u, Rig.sample(K, u), { yaw: 42, tilt: 0.3, k: 1.25, hu: 1.4, helm: true, bat: true, tn: 'b', num: X ? X.num() : 7, flip: C.bh === 'L' }, at || 158); }
    if (!X || X.pit()) { const cl = Rig.pitchClip(C.slot, C.kick), t = Math.min(cl.dur, (now / Pitch.KICKS[C.kick].ms) % (cl.dur + 0.5)), a = Rig.pose(cl, t), ball = t > 0.5 && t < Rig.REL ? 'T' : ''; put(L.p, 'p' + cl.name + a.q + ball, a.v, { yaw: 160, tilt: 0.3, k: 1.15, hu: 1.2, glove: true, st: 1, tn: 'p', flip: C.th === 'L', ball }, at || 262); }
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-cz]'); if (!b || !C) return; const k = b.dataset.cz, v = b.dataset.v; 
    if (k === 'tab') tab = v; else if (k === 'reset') C = Object.assign({}, DEF, { n: C.n }, X ? Object.fromEntries(['th', 'bh', 'form', 'slot', 'kick', 'bs', 'bd', 'bl', 'ps', 'pd', 'pl'].map(q => [q, C[q]])) : {}); else if (k === 'rand') { for (const t in TABS) if (!X || t !== 'bat' && t !== 'pit') for (const x of TABS[t][1]()) { if (x.r) { C[x.k] = x.r[0] + Math.floor(Math.random() * (x.r[1] - x.r[0] + 1)); continue; } const l = base5(x); C[x.k] = l[Math.floor(Math.random() * l.length)]; } }
    else C[k] = typeof DEF[k] === 'number' ? +v : v; if (k !== 'tab') save(); opts(); const f = document.querySelector(`[data-cz="${k}"]${v != null ? `[data-v="${v}"]` : ''}`); if (f) f.focus({ preventScroll: true });
  });
  document.addEventListener('input', e => { const r = e.target.dataset.czr; if (r && C) { C[r] = +e.target.value; const tx = r === 'kg' ? fat(C[r]) : C[r] + e.target.dataset.u; $('czv-' + r).textContent = tx; e.target.setAttribute('aria-valuetext', tx); save(); return; } if (e.target.id === 'czname' && C) { C.n = e.target.value.trim().slice(0, 8) || DEF.n; save(); } });
  Custom = { read: box.read, own: box.own, DEF, get, html, opts, paint, name: () => C ? C.n : DEF.n, rename: n => { need(); C.n = n; save(); }, row: k => row(TABS.bat[1]().concat(TABS.pit[1]()).find(x => x.k === k)), look: tm => Art.look({ name: C.n, hand: 'R', cz: C }, tm), get on() { return !!$('czv'); } };
})();

// ===== birth =====
// 인생 · 커리어 만들기 (사용자 요청 2026-12-28). 커리어는 같은 화면에 고를 것만 다르다(web/ui.js 의 GG.crMk). 인생: 1 선수(이름 · 등번호 · 포지션 · 좌우 · 모습) → 2 능력치 · 희망 유형 · 중학교 배경 · 폼 → 3 학교(유니폼과 설명)
// 화면은 캐릭터 만들기(js/custom.js)와 같은 틀을 쓴다. 고를 수 있는 것과 학교 설명은 인생모드에서 읽고(web/life.js 의 Life.mk), 고른 값도 인생모드의 새 게임 칸(Life.mk.c())에 바로 적는다
(function () {
  const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, m => '&#' + m.charCodeAt(0) + ';');
  const STEP = ['선수', '능력치 · 유형 · 폼', '학교'], GR = [['0', '서울'], ['1', '경인 · 강원'], ['2', '충청'], ['3', '전라'], ['4', '경북'], ['5', '경남']];   // 학교는 두 모드 모두 지역으로 나눈다 (사용자 요청 2026-12-29)
  let A = null, c = null, n = 0, sch = null, key = '', msg = '';
  const pit = () => A.isP(c.pos), keys = () => pit() ? A.PIT : A.BAT, sum0 = () => A.sum ? A.sum(c) : A.SUM || A.CR0 * 6, left = () => sum0() - keys().reduce((a, k) => a + c.r[k], 0), named = () => Custom.name() !== Custom.DEF.n;
  // 배경마다 능력치 합이 다르다: 배경을 바꾸면 늘거나 준 만큼 위에서부터 한 점씩 고르게 나눈다. 손으로 옮긴 값은 그대로 남는다. p0 = 지금 들어 있는 배경 몫
  function fit(p0) {
    const K = keys(), p1 = sum0() - A.CR0 * 6, e = (p, i) => Math.sign(p) * Math.floor((Math.abs(p) + K.length - 1 - i) / K.length), add = (k, d) => { c.r[k] = Math.max(26, Math.min(58, c.r[k] + d)); };
    K.forEach((k, i) => add(k, e(p1, i) - e(p0, i))); for (let i = 0; i < 400 && left() < 0; i++) add(K[i % K.length], -1);
  }
  const seg = (k, L, cur) => `<div class="czr">${L.map(([v, t]) => `<button class="czb${cur === v ? ' on' : ''}" data-bt="${k}" data-v="${esc(v)}" aria-pressed="${cur === v}">${esc(t)}</button>`).join('')}</div>`;
  const find = () => sch && sch.find(x => x.n === c.school);
  const body = {
    info: () => `<h2>포지션</h2>${seg('pos', A.POS, pit() ? 'P' : c.pos)}${Custom.row('bh')}${Custom.row('th')}${A.career ? '' : `<h2>출신</h2>${seg('region', A.REGIONS.map(x => [x, x]), c.region)}`}`,
    abil: () => { const rec = A.career ? c.tf : A.DIRS[c.dir] || [], l = left(); return `<div class="bta"><span>남은 점수 <b class="${l ? 'w' : ''}">${l}</b></span><span>OVR <b>${A.ovr(c)}</b></span><button class="czb" data-bt="zero">초기화</button>${A.career ? '<button class="czb" data-bt="rand">무작위</button>' : ''}</div>${keys().map(k => `<div class="btr"><b>${A.KO[k]}${rec.includes(k) ? `<i>${A.career ? '부스트' : '추천'}</i>` : ''}</b><button class="czb" data-bt="r" data-k="${k}" data-v="-1" aria-label="${A.KO[k]} 내리기"${c.r[k] <= 26 ? ' disabled' : ''}>−</button><input type="range" data-btr="${k}" min="26" max="58" value="${c.r[k]}" aria-label="${A.KO[k]}" aria-valuetext="${A.disp(c.r[k])}"><button class="czb" data-bt="r" data-k="${k}" data-v="1" aria-label="${A.KO[k]} 올리기"${c.r[k] >= 58 || l <= 0 ? ' disabled' : ''}>＋</button><output>${A.disp(c.r[k])}</output></div>`).join('')}`; },
    tf: () => `<h2>훈련 부스트</h2><div class="btl">${keys().map(k => `<button class="${c.tf.includes(k) ? 'on' : ''}" data-bt="tf" data-v="${k}" aria-pressed="${c.tf.includes(k)}"><b>${A.KO[k]}</b><small>지금 ${A.disp(c.r[k])}</small></button>`).join('')}</div>`,
    dir: () => `<h2>희망 유형</h2>${seg('dir', (pit() ? ['구위', '제구', '변화구', '이닝이터', '밸런스'] : ['교타', '장타', '출루', '기동', '수비', '밸런스']).map(x => [x, x]), c.dir)}<h2>중학교 배경</h2><div class="btl">${A.bg.map(([k, t, s, p]) => `<button class="${(c.bg || 'none') === k ? 'on' : ''}" data-bt="bg" data-v="${k}" aria-pressed="${(c.bg || 'none') === k}"><b>${esc(t)}</b><small>능력치 ${p > 0 ? '+' + p : p} · 스카우트 ${s}</small></button>`).join('')}</div>`,
    set: () => `<h2>주전 경쟁</h2>${seg('diff', Object.entries(A.DIFF).map(([k, x]) => [k, x.n]), c.diff || 'norm')}<h2>경기에서 고르는 횟수</h2>${seg('pace', Object.entries(A.PACE).filter(([k]) => k !== 'custom').map(([k, x]) => [k, x.n]), c.pace || 'full')}`,
  };
  const card = x => `<button class="${c.school === x.n ? 'on' : ''}" data-bt="school" data-v="${esc(x.n)}" aria-pressed="${c.school === x.n}"><canvas data-sc="${esc(x.n)}" width="72" height="96"></canvas><span><b>${esc(x.n)} <i>${esc(x.type)}</i></b><small>${esc(x.f)}</small><small class="d">고려할 점: ${esc(x.w)}</small><em>전국 전력 ${x.nat}위 / ${x.of} · 예상 보직 ${x.role}</em><em>같은 포지션 ${x.cnt}명 · 훈련 시설 ${x.fac}</em><em>감독 육성 ${x.youth} · 스카우트 ${x.sc}</em></span></button>`;
  const cardC = x => `<button class="${c.school === x.n ? 'on' : ''}" data-bt="school" data-v="${esc(x.n)}" aria-pressed="${c.school === x.n}"><canvas data-sc="${esc(x.n)}" width="72" height="96"></canvas><span><b>${esc(x.n)} <i>${esc(x.type)}</i></b><small>연고 구단 ${esc(x.club)}</small></span></button>`;
  const page = k => A.career ? `<div class="btl sch">${sch.filter(x => String(x.g) === k).map(cardC).join('')}</div>` : k === 'set' ? body.set() : `<div class="btl sch">${sch.filter(x => String(x.g) === k).map(card).join('')}</div>`;
  const tabs = () => n === 0 ? [['info', '기본'], ['face', '얼굴'], ['body', '몸']] : n === 1 ? [['abil', '능력치'], A.career ? ['tf', '훈련 부스트'] : ['dir', '유형 · 배경'], pit() ? ['pit', '투구폼'] : ['bat', '타격폼']] : A.career ? GR : [...GR, ['set', '진행']];
  // 학교 카드의 작은 그림: 내 선수가 그 학교 유니폼을 입은 앞모습
  function after() { document.querySelectorAll('#cover canvas[data-sc]').forEach(cv => School.mini(cv, Custom.look(School.team(cv.dataset.sc)), School.color(cv.dataset.sc))); sync(); }
  function sync() {
    const b = $('mknx'), e = $('btm'); if (!b) return; const s = find(); b.disabled = n === 1 ? left() > 0 : n === 2 && !s;
    b.textContent = n === 0 ? '다음: 능력치와 폼' : n === 1 ? left() > 0 ? `남은 점수 ${left()}을 나눠 주세요` : '다음: 학교 고르기' : s ? `${s.n} 입학 · ${A.career ? '커리어' : '인생'} 시작` : '학교를 고르세요'; if (e) { e.textContent = msg; e.hidden = !msg; }
  }
  // 앱(js/main.js)이 단계마다 부른다. web: 모드 화면의 창
  function open(web, step, kind) {
    A = kind === 'career' ? web.GG.crMk : web.Life.mk; c = A.c(); n = step; msg = ''; if (n === 2) { const k = [c.seed, c.pos, c.bg, JSON.stringify(c.r), kind].join(); if (k !== key || !sch) { key = k; sch = A.schools(c); } }
    const s = n === 2 && find(); return { step: n, tabs, tab0: s ? String(s.g) : '', body: k => n === 2 ? page(k) : body[k] ? body[k]() : null, after, num: () => c.num, field: ['등번호', 'czbn', () => c.num], pit, team: () => n === 2 && find() ? School.team(c.school) : null, title: `${A.career ? '커리어' : '인생'} 만들기 <small>${n + 1} / 3 ${A.career && n === 1 ? '능력치 · 폼' : STEP[n]}</small>` };
  }
  function ok() {   // 다음으로 가도 되나
    if (n === 0 && !named()) { msg = '이름을 적어 주세요'; sync(); const e = $('czname'); if (e) e.focus(); return false; }
    if (n === 1) return left() <= 0; if (n === 2) { const s = find(), z = Custom.get(); if (!s) return false; if (A.career) A.set({ name: z.n, th: z.th, bh: z.bh, school: s.n, team: s.team }); else Object.assign(c, { tier: s.tier, name: z.n, bats: z.bh, throws: z.th, h: z.cm, w: z.kg }); } return true;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-bt]'); if (!b || !c) return; const k = b.dataset.bt, v = b.dataset.v, y = $('cover').scrollTop;
    if (A.career && ['pos', 'tf', 'zero', 'rand'].includes(k)) A[{ pos: 'setPos', tf: 'focus', zero: 'zero', rand: 'rand' }[k]](v);
    else if (k === 'pos') { const was = pit(); c.pos = v; if (was !== pit()) { for (const q of A.BAT.concat(A.PIT)) c.r[q] = A.CR0; c.dir = '밸런스'; fit(0); } }
    else if (k === 'r') { const q = b.dataset.k, d = +v; if (d < 0 || left() > 0) c.r[q] = Math.max(26, Math.min(58, c.r[q] + d)); } else if (k === 'zero') { for (const q of A.BAT.concat(A.PIT)) c.r[q] = A.CR0; fit(0); } else if (['region', 'dir', 'bg', 'diff', 'pace', 'school'].includes(k)) { const p0 = A.career ? 0 : sum0() - A.CR0 * 6; c[k] = v; if (k === 'bg') fit(p0); } else return;
    Custom.opts(); $('cover').scrollTop = y; const f = document.querySelector(`[data-bt="${k}"]${b.dataset.k ? `[data-k="${b.dataset.k}"]` : ''}${v != null ? `[data-v="${CSS.escape(v)}"]` : ''}`); if (f) f.focus({ preventScroll: true });
  });
  document.addEventListener('input', e => {
    if (!c) return; const t = e.target, k = t.dataset.btr;
    if (t.id === 'czbn') { const v = t.value.replace(/\D/g, '').slice(0, 2); t.value = v; c.num = v === '' ? 0 : +v; } else if (t.id === 'czname' && msg) { msg = ''; sync(); }
    else if (k) { c.r[k] = Math.min(+t.value, c.r[k] + Math.max(0, left())); t.value = c.r[k]; const row = t.closest('.btr'); row.querySelector('output').textContent = A.disp(c.r[k]); t.setAttribute('aria-valuetext', A.disp(c.r[k])); const h = document.querySelectorAll('.bta b'); h[0].textContent = left(); h[0].className = left() ? 'w' : ''; h[1].textContent = A.ovr(c); document.querySelectorAll('.btr').forEach(r => { const q = r.querySelector('input').dataset.btr, z = r.querySelectorAll('button'); z[0].disabled = c.r[q] <= 26; z[1].disabled = c.r[q] >= 58 || left() <= 0; }); sync(); }
  });
  Birth = { open, ok, sync };
})();

// ===== boss =====
// 감독 만들기 (사용자 요청 2026-12-28): 시작(보관함 선수를 감독으로 · 감독 만들기) → 1 모습 · 이름 · 나이 → 2 선수 시절 명성 · 은퇴 뒤 경력 · 선호 구단 → 3 구단 → 4 유니폼 → 5 홈구장(js/yard.js)
// 화면은 캐릭터 만들기(js/custom.js)와 같은 틀을 쓴다. 보관함 선수와 구단 정보는 감독모드에서 읽는다(web/mgr.js 의 Mgr.mk)
(function () {
  const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, m => '&#' + m.charCodeAt(0) + ';'), AGE = [30, 75];
  let A = null, o = null, n = 0, cl = null, msg = '', key = '';
  const fresh = () => ({ age: 45, fame: 0, job: 0, fav: '', club: '', pl: null });
  const list = (k, L, cur, lock) => `<div class="btl">${L.map(([t, v, d], i) => lock && cur !== i ? '' : `<button class="bsl${cur === i ? ' on' : ''}" data-bs="${k}" data-v="${i}" aria-pressed="${cur === i}"><span><b>${esc(t)}</b></span><em>${v ? `구단 신뢰 +${v}` : '보너스 없음'}</em></button>`).join('')}</div>`;
  const fav = () => `<h2>선호 구단</h2><div class="czr"><button class="czb${o.fav ? '' : ' on'}" data-bs="fav" data-v="" aria-pressed="${!o.fav}">없음</button>${cl.map(t => `<button class="czb tm${o.fav === t.id ? ' on' : ''}" style="--c:${esc(t.color)}" data-bs="fav" data-v="${esc(t.id)}" aria-pressed="${o.fav === t.id}">${esc(t.name)}</button>`).join('')}</div>`;
  const card = t => `<button class="${o.club === t.id ? 'on' : ''}" data-bs="club" data-v="${esc(t.id)}" aria-pressed="${o.club === t.id}"><canvas data-kt="${esc(t.id)}" width="72" height="96"></canvas><span><b>${esc(t.name)}${o.fav === t.id ? ' <i>선호 구단</i>' : ''}</b><small>전력 ${t.rank}위 · 타선 ${t.bat} · 투수진 ${t.pit}</small><em>간판 ${t.star.map(esc).join(' · ')}</em>${o.club === t.id ? `<em>예상 타순 ${t.line.map(esc).join(' · ')}</em>` : ''}</span></button>`;
  const body = {
    fame: () => list('fame', A.FAME, o.fame, !!o.pl),
    job: () => list('job', A.JOB, o.job),
    fav, clubs: () => `<div class="btl sch">${cl.map(card).join('')}</div>`,
  };
  const team = id => { const t = cl.find(x => x.id === id); return Object.assign({ short: t.id, name: t.name, cap: t.color, trim: '#ffffff', jersey: '#f6f3ea', pants: '#ebe7da', sch: School.club(A.seed(), t.id, t.color) }); };
  function after() { document.querySelectorAll('#cover canvas[data-kt]').forEach(cv => { const t = team(cv.dataset.kt); School.mini(cv, Art.look({ name: t.name + '선수', hand: 'R' }, t), t.cap); }); sync(); }
  function sync() { const b = $('mknx'), e = $('btm'); if (!b) return; b.disabled = n === 3 && !o.club; b.textContent = n === 1 ? '다음: 경력 정하기' : n === 2 ? '다음: 구단 고르기' : o.club ? `다음: ${cl.find(t => t.id === o.club).name} 유니폼 만들기` : '구단을 고르세요'; if (e) { e.textContent = msg; e.hidden = !msg; } }
  // 첫 화면: 보관함 선수를 고르거나 새로 만든다
  function first() {
    const L = A.list(); return `<div class="card set czz mk bs0"><h1>감독 리그모드 시작</h1>${A.wiped() ? '<p class="czn">업데이트로 선수 능력치와 라인업이 크게 바뀌어 하던 리그를 정리했다. 보관함 선수와 기록은 그대로 있다.</p>' : ''}<h2>보관함 선수를 감독으로</h2>${L.length ? `<div class="btl bsp0">${L.map(p => `<button data-a="mgrpl" data-v="${esc(p.key)}"><canvas data-av="${esc(p.key)}" width="48" height="48"></canvas><span><b>${esc(p.n)}</b><small>${esc(p.pos)}${p.team ? ` · ${esc(p.team)}` : ''} · ${esc(A.FAME[p.fame][0])}</small><small>${esc(p.line)}</small></span></button>`).join('')}</div>` : '<p class="czn bs-no">보관함에 선수가 없다.</p>'}<button class="big bs-new" data-a="mgrpl" data-v="">감독 만들기</button><div class="row bs-row"><button class="plain" data-a="mkback">‹ 뒤로</button><button class="plain" data-a="mgrach">감독 업적 · 역대 감독</button></div></div>`;
  }
  const faces = () => document.querySelectorAll('#cover canvas[data-av]').forEach(cv => { const p = A.list().find(x => x.key === cv.dataset.av); if (p) A.face(cv, p); });
  function load(web) { A = web.Mgr.mk; cl = null; if (!o) o = fresh(); return A; }
  function pick(k) {   // k: 보관함 선수. 빈 값이면 새 감독
    const p = k ? A.list().find(x => x.key === k) : null; if (key !== (k || '')) o = fresh(); key = k || ''; o.pl = p || null; if (!p) return; o.fame = p.fame; o.age = Math.max(AGE[0], Math.min(AGE[1], p.age + 3)); if (!o.fav) o.fav = p.home || ''; Custom.rename(p.n.slice(0, 8));
  }
  function open(step) {
    n = step; msg = ''; cl = A.clubs(); const T = { 1: ['모습', () => [['face', '얼굴'], ['body', '몸']]], 2: ['경력', () => [['fame', '선수 시절'], ['job', '은퇴 뒤'], ['fav', '선호 구단']]], 3: ['구단', () => [['clubs', '맡을 구단']]] }[n];
    return { step: n - 1, tabs: T[1], body: k => body[k] ? body[k]() : null, after, field: ['나이', 'bsage', () => o.age], team: () => n === 3 && o.club ? team(o.club) : null, title: `감독 만들기 <small>${n} / 4 ${T[0]}</small>` };
  }
  function ok() {
    if (n === 1) { if (Custom.name() === Custom.DEF.n || Custom.name().length < 2) { msg = '이름을 두 글자 이상 적어 주세요'; sync(); const e = $('czname'); if (e) e.focus(); return false; } if (o.age < AGE[0] || o.age > AGE[1]) { msg = `나이는 ${AGE[0]}~${AGE[1]}세로 적어 주세요`; sync(); $('bsage').focus(); return false; } if (o.pl) Custom.rename(Custom.name()); }
    return n !== 3 || !!o.club;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-bs]'); if (!b || !o) return; const k = b.dataset.bs, v = b.dataset.v, y = $('cover').scrollTop; if (k === 'fame' || k === 'job') o[k] = +v; else o[k] = v;
    Custom.opts(); $('cover').scrollTop = y; const f = document.querySelector(`[data-bs="${k}"][data-v="${CSS.escape(v)}"]`); if (f) f.focus({ preventScroll: true });
  });
  document.addEventListener('input', e => { if (!o) return; if (e.target.id === 'bsage') { const v = e.target.value.replace(/\D/g, '').slice(0, 2); e.target.value = v; o.age = +v; } if (msg && /^(bsage|czname)$/.test(e.target.id)) { msg = ''; sync(); } });
  Boss = { load, first, faces, pick, open, ok, color: () => cl.find(t => t.id === o.club).color, club: () => cl.find(t => t.id === o.club).name, preset: () => A.lp(), out: () => ({ club: o.club, name: Custom.name(), age: o.age, fame: o.fame, job: o.job, fav: o.fav, pl: o.pl ? o.pl.key : '' }), reset: () => { o = null; key = ''; } };
})();

// ===== club =====
// 랭킹전 구단 만들기 (사용자 요청 2026-12-30): 1 구단(이름 · 이모지 · 연고지) → 2 유니폼(js/uniform.js). 이어받는 구단은 없고 새 구단으로 시작한다
// 연고지는 이름표일 뿐 경기에는 영향이 없다. 다 고르면 js/main.js 가 web/bridge.js 로 넘긴다
(function () {
  const $ = id => document.getElementById(id), esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => '&#' + m.charCodeAt(0) + ';');
  const EMB = ['⚾', '🦅', '🐯', '🦁', '🐻', '🦈', '🐉', '⭐', '🔥', '⚡', '🌊', '🛡️', '🐺', '🦊', '🐂', '🐎', '🦉', '🐬', '👑', '💎', '🌙', '☀️', '🍀', '🚀'];
  const CITY = [['서울', 5], ['인천', 8], ['수원', 4], ['고양', 9], ['대전', 12], ['청주', 14], ['대구', 6], ['포항', 3], ['부산', 5], ['울산', 8], ['창원', 6], ['광주', 10], ['전주', 9], ['강릉', 7], ['제주', 12]];   // [연고지, 처음 팀 색(Uni.PAL)]
  let o = null, msg = '', ed = false;
  const clean = s => String(s || '').replace(/[<>&"'`\\]/g, '').slice(0, 12), color = () => o.color || Uni.PAL[(CITY.find(x => x[0] === o.region) || CITY[0])[1]][0];
  function open(d) { ed = !!d; o = d ? { name: d.name || '', emblem: d.emblem || EMB[0], region: d.region || '', color: d.color || '', park: d.park || '' } : { name: '', emblem: EMB[0], region: '', color: '' }; msg = ''; }
  const face = () => `<span>${esc(o.emblem)}</span><div><b>${esc(o.name.trim() || '구단 이름')}</b><small>${esc(o.region || '연고지')}</small></div>`;
  function html(h, end) {
    msg = ''; return `<div class="card set czz mk clb"><h1>${h}</h1><div class="cols"><div class="czl"><div class="clf" id="clf" style="--c:${color()}">${face()}</div></div><div id="clo"><h2>구단 이름</h2><input id="clname" maxlength="12" value="${esc(o.name)}" placeholder="12자까지" aria-label="구단 이름" autocomplete="off"><h2>이모지</h2><div class="cle" id="cle"></div><input id="clemb" maxlength="12" value="" placeholder="다른 이모지 직접 입력" aria-label="이모지 직접 입력" autocomplete="off"><h2>연고지</h2><div class="clr" id="clr"></div></div></div><div class="end">${end}<small class="nt"><span id="btm" role="alert" hidden></span></small></div></div>`;
  }
  function draw() {
    const f = $('clf'); if (!f) return; f.style.setProperty('--c', color()); f.innerHTML = face(); const b = (k, v, on, t, l) => `<button class="${on ? 'on' : ''}" data-cl="${k}" data-v="${esc(v)}" aria-pressed="${on}"${l ? ` aria-label="이모지 ${esc(v)}"` : ''}>${esc(t)}</button>`;
    $('cle').innerHTML = (EMB.includes(o.emblem) ? EMB : [o.emblem].concat(EMB.slice(0, -1))).map(e => b('emblem', e, o.emblem === e, e, 1)).join(''); $('clr').innerHTML = CITY.map(([c]) => b('region', c, o.region === c, c)).join(''); sync();
  }
  function sync() { const e = $('btm'); if (e) { e.textContent = msg; e.hidden = !msg; } }
  function ok() {
    o.name = clean(o.name).trim(); if (o.name.length < 2) { msg = '구단 이름을 두 글자 이상 적어 주세요'; sync(); const e = $('clname'); if (e) e.focus(); return false; }
    if (!o.region && !ed) { msg = '연고지를 골라 주세요'; sync(); const e = $('clr'); if (e) e.scrollIntoView({ block: 'center' }); return false; } return true;
  }
  // 랭킹전 화면이 읽는 유니폼 색: 상의 W · 배색 C · 무늬. 따로 만든 유니폼이 없으면 null (예전 구단은 쓰던 유니폼 그대로)
  function kit(tc) {
    const PT = { no: 'plain', pin: 'pin', hoop: 'band2', chest: 'hoop', yoke: 'raglan', side: 'vest' }, k = {};
    for (const s of ['h', 'a']) { const a = s === 'a', u = Uni.of({ mine: 1, away: a ? 1 : 0, name: '', cap: tc || color(), jersey: a ? '#c9ced8' : '#f6f3ea', pants: a ? '#b4bac6' : '#ebe7da' }), sl = u.pat === 'no' && u.SL !== u.J; k[a ? 'away' : 'home'] = { W: u.J, C: sl ? u.SL : u.PT, pat: sl ? 'sleeve' : PT[u.pat] || 'plain' }; } return k;
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-cl]'); if (!b || !o) return; const k = b.dataset.cl, v = b.dataset.v; o[k] = v; if (k === 'emblem') $('clemb').value = ''; msg = ''; draw(); const f = document.querySelector(`[data-cl="${k}"][data-v="${CSS.escape(v)}"]`); if (f) f.focus({ preventScroll: true }); });
  document.addEventListener('input', e => {
    if (!o) return; const t = e.target; if (t.id === 'clname') { const v = clean(t.value); if (v !== t.value) t.value = v; o.name = v; msg = ''; $('clf').innerHTML = face(); sync(); }
    else if (t.id === 'clemb') { const s = t.value.trim(); if (!s) { msg = ''; return sync(); } const g = window.Intl && Intl.Segmenter ? [...new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(s)].map(x => x.segment).pop() : [...s].slice(0, 2).join(''); if (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g) && g.length <= 4) { o.emblem = g; msg = ''; draw(); } else { msg = '이 이모지는 쓸 수 없어요. 다른 이모지를 넣어 주세요'; sync(); } }
  });
  Club = { open, html, draw, ok, color, kitOf: c => kit(c), tint: h => { o.color = h; }, out: () => ({ name: o.name, emblem: o.emblem, region: o.region, color: color(), park: o.park, kit: Uni.own() ? kit() : null }), get on() { return !!$('clf'); } };
})();

// ===== 진행 =====
(function () {
  const KEY = { career: 'career', life: 'life', mgr: 'mgr', online: 'online' }; let el = null, MK = null, raf = 0, peek = 0, skip = '';
  const $ = id => document.getElementById(id), act = (a, v) => { const b = document.createElement('button'); b.dataset.act = a; if (v != null) b.dataset.v = v; b.hidden = true; document.body.appendChild(b); b.click(); b.remove(); };
  const box = () => el || (el = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'cover', hidden: true })));
  function show(h) { box().innerHTML = h; el.hidden = false; el.scrollTop = 0; document.documentElement.classList.add('mk-on'); if (!raf) raf = requestAnimationFrame(tick); }
  function hide() { MK = null; if (el) { el.hidden = true; el.innerHTML = ''; } document.documentElement.classList.remove('mk-on'); cancelAnimationFrame(raf); raf = 0; }
  let bad = 0; const tick = now => { raf = 0; if (!MK) return; try { Custom.paint(now); Uni.paint(now); } catch (e) { if (!bad++) console.error('미리 보기', e); } raf = requestAnimationFrame(tick); };
  const btn = (a, t, v) => `<button class="${a === 'mknext' ? 'big' : 'plain'}"${a === 'mknext' ? ' id="mknx"' : ''} data-a="${a}"${v != null ? ` data-v="${v}"` : ''}>${t}</button>`, BACK = `<div class="row">${btn('mkback', '‹ 뒤로')}</div>`, NT = '<span id="btm" role="alert" hidden></span>';
  function draw() {
    const { kind, nw, step } = MK;
    if (kind === 'online') {
      const h = nw ? `구단 만들기 <small>${step + 1} / 2 ${['구단', '유니폼'][step]}</small>` : ['구단 정보 바꾸기', '유니폼 바꾸기'][step], end = nw ? btn('mknext', ['다음: 유니폼 만들기', '구단 창단'][step]) + BACK : btn('mknext', '완료') + `<div class="row">${btn('mkback', '‹ 취소')}${btn('mkstep', step ? '구단 정보' : '유니폼', 1 - step)}</div>`;
      if (!step) { show(Club.html(h, end)); return Club.draw(); }
      const own = !!Uni.own(); show(Uni.html(Club.color(), { mk: 1, h, end, nt: '', tc: Club.tint })); if (!own) MK.u0 = JSON.stringify(Uni.own()); return Uni.opts();
    }
    if (kind === 'mgr') {
      if (step < 4) Boss.load(window); if (!step) { show(Boss.first()); return Boss.faces(); }
      if (step === 4) { show(Uni.html(Boss.color(), { mk: 1, h: '감독 만들기 <small>4 / 4 유니폼</small>', end: btn('mknext', `${Boss.club()} 감독 시작`) + BACK, nt: '' })); return Uni.opts(); }
      const x = Boss.open(step); show(Custom.html({ mk: 1, x, boss: true, h: x.title, end: btn('mknext', '') + BACK, nt: NT })); return Custom.opts();
    }
    const x = Birth.open(window, step, kind); show(Custom.html({ mk: 1, x, h: x.title, end: btn('mknext', '') + BACK, nt: NT })); Custom.opts();
  }
  function open(kind) {
    MK = { kind, nw: 1, step: 0 }; Own.use(KEY[kind] + '+'); if (kind === 'online') Club.open();
    if (kind === 'mgr') { const p = Boss.load(window).lp(); if (p) { Boss.pick(p); MK.step = 1; } } draw();
  }
  function next() {
    const { kind, nw, step } = MK;
    if (kind === 'online') { if (!step && !Club.ok()) return; if (nw && !step) { MK.step = 1; return draw(); } const o = Club.out(); if (MK.u0 && MK.u0 === JSON.stringify(Uni.own())) { if (!nw) { o.kit = null; Uni.drop('online'); } } done(kind); if (nw) { Own.commit('online'); ModesUI._i.clubMake(o); act('x-lg-create'); } else ModesUI._i.clubSet(o); return; }
    if (kind === 'mgr') { if (step < 4 && !Boss.ok()) return; if (step < 4) { MK.step++; return draw(); } const o = Boss.out(); o.kit = Club.kitOf(Boss.color()); Boss.reset(); done(kind); Own.commit('mgr'); return Mgr.mk.start(o); }
    if (!Birth.ok()) return; if (step < 2) { MK.step++; return draw(); }
    done(kind); Own.commit(kind); if (kind === 'career') { GG.render(); act('cr-start'); } else { Life.mk.c().step = 3; GG.render(); act('l-c-start'); } window.scrollTo(0, 0);
  }
  const done = k => { skip = k; hide(); };
  function back() { if (!MK) return; if (!MK.nw) return hide(); if (MK.step) { MK.step--; return draw(); } hide(); skip = ''; act('home'); }
  document.addEventListener('click', e => {
    const b = MK && e.target.closest('#cover [data-a]'); if (!b) return; const a = b.dataset.a, v = b.dataset.v;
    if (a === 'mknext') next(); else if (a === 'mkback') back(); else if (a === 'mkstep') { if (MK.step || Club.ok()) { MK.step = +v; draw(); } }
    else if (a === 'mgrpl') { Boss.pick(v); MK.step = 1; draw(); } else if (a === 'mgrach') { peek = 1; hide(); act('m-ach', 'ach'); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && MK) back(); });
  // 새 게임 화면이 그려지면 그 위에 연다
  const now = () => { const v = GG.App.view, q = s => document.querySelector('#app ' + s); return v === 'create' ? 'career' : (v === 'l-create' || v === 'l-main') && q('.l-steps') ? 'life' : v === 'x-league' && q('[data-act=m-cl]') ? 'mgr' : v === 'x-online' && q('[data-act=x-lg-create]') ? 'online' : ''; };
  function check() { const k = now(); if (!k) { skip = ''; if (MK && MK.nw) hide(); return; } if (peek && k === 'mgr') { peek = 0; skip = ''; } if (k === skip || MK && MK.kind === k) return; open(k); }
  new MutationObserver(check).observe($('app'), { childList: true });
  // 만든 얼굴을 내 선수 · 내 감독 초상화에 쓴다. 만든 적 없는 예전 저장은 원래 초상화 그대로
  window.DotFace = (cv, seed, color) => {
    let z = null, k = cv.classList; if (k.contains('m-me')) z = Custom.read('mgr');
    else {
      if (k.contains('pod-av') || k.contains('x-av')) return false; const L = window.Life && Life._st && Life._st(), s = GG.App.st, is = m => m && (m.avatar || 1) === seed;
      if (/^l-/.test(GG.App.view)) z = L && is(L.me) ? Custom.read('life') : null; else if (s && is(s.me)) z = Custom.read('career');
    }
    if (!z) return false; if (!/^#[0-9a-f]{6}$/i.test(color || '')) color = '#3d4a5c';
    const l = Art.look({ name: '나', hand: 'R', cz: z }, { short: '', cap: color, trim: color, jersey: '#f4f1ea', pants: '#f4f1ea' }), u = 3.4; cv.width = cv.height = 48; const c = cv.getContext('2d'); c.clearRect(0, 0, 48, 48); c.imageSmoothingEnabled = false;
    c.fillStyle = '#f4f1ea'; c.fillRect(6, 40, 36, 8); c.fillStyle = color; c.fillRect(21, 40, 6, 8); c.fillRect(6, 40, 3, 8); c.fillRect(39, 40, 3, 8); c.fillStyle = l.SD; c.fillRect(18, 37, 12, 4); Art.head(c, l, 7, 3, u, 0); return true;
  };
  window.DotSchool = n => { try { return School.color(n); } catch (e) { return null; } };   // 고등학교 색
  window.Make = { club: (c, step) => { MK = { kind: 'online', nw: 0, step }; Own.use('online'); Club.open(c); draw(); }, drop: k => Own.drop(k) };
})();
})();
