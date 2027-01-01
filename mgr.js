// 골글 들고 명전으로 — 감독 리그모드 (2026-12-22)
//   나는 감독만 한다. 리그는 인생모드의 리그 부분(life.js의 Life.LG)과 같은 엔진(modes.js)으로 돌고, 화면도 인생모드 모양을 그대로 쓴다.
//   lg   = 리그 저장 (modes.js 형식, 저장 키 gg_mgr) · lg.G = 감독 모드 것 · lg.G.w = 소식·감독·FA·외국인 시장이 쓰는 '세상' (인생모드 st와 같은 꼴)
//   내 구단 선수: lg.own = 1군 + 퓨처스 전부, lg.farm = 그중 퓨처스 + 내려보낸 보관함 선수. 겨울 정리 때만 다른 구단과 같은 꼴(t.roster · t.fr)로 바꿨다가 되돌린다
const Mgr = (() => {
  const M = Modes, T = M._t, L = Life.LG, S = Sim, clamp = L.clamp, POS = M.POS_KO;
  const GG = () => window.GG, I = () => ModesUI._i, X = ModesUI._x;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const V = { tab: 'home', page: null, art: null, seg: 'lg', os: 'man', osg: 'bat', oi: null, mf: 'all', pick: null };   // 화면 상태 (저장 안 함)
  let R = null;   // 지금 진행 중인 것 (저장 안 함)
  const MODES = { auto: ['자동 진행', '우리 경기 날마다 라인업 확정 메일이 오고 멈춘다. 트레이드 · 드래프트 · FA 같은 소식이나 답할 연락이 와도 멈춘다'], ser: ['시리즈 진행', '이번 시리즈가 끝날 때까지 저장해 둔 라인업으로 경기를 이어서 치른다'], date: ['날짜 지정 진행', '고른 날짜까지 저장해 둔 라인업으로 경기를 이어서 치른다'] };
  const PLS = { all: ['모두 진행', '1회부터 끝까지 모든 이닝, 모든 타석을 공 하나하나 보여 준다. 아래에서 고른 만큼 멈춰서 지시를 묻고, 보다가 [다음 타석 직접 지시]를 눌러도 된다.'], hl: ['하이라이트만 진행', '점수만 빠르게 지나가다가 승부처에서 경기 화면이 열린다.'] };   // 2026-12-23 (사용자 요청)
  const GS = { all: '모든 경기', big: '주요 경기', wk: '일주일에 한 경기' }, gsOf = lg => GS[lg.G.set.gs] ? lg.G.set.gs : 'all';   // 2027-01-01 (사용자 요청): 경기 진행 범위. 고른 경기만 직접 하고 나머지는 저장해 둔 라인업으로 넘긴다 (어느 경기인지는 M.pickGame)
  const gsSeg = lg => { const c = lg.G.set.sk ? 'off' : gsOf(lg); return `<div class="seg wrap l-gs">${Object.entries(Object.assign({}, GS, { off: '모두 스킵' })).map(([k, t]) => `<button class="${c === k ? 'on' : ''}" data-act="m-gs" data-v="${k}">${t}</button>`).join('')}</div><div class="tiny muted" style="margin-top:6px">주요 경기: 개막전 · 순위 다툼 · 시즌 최종전 · 가을야구. 나머지 경기는 저장해 둔 라인업으로 결과만 넘어간다.</div>`; };
  const gsSkip = lg => !lg.G.set.sk && gsOf(lg) !== 'all' && !R.one && !(R.live && !R.cnt) && !(pendG(lg) || {}).on && !M.pickGame(lg, gsOf(lg));
  const gsPass = lg => { const p = pendG(lg); return !!p && !p.on && !lg.G.set.sk && gsOf(lg) !== 'all' && !luNeed(lg) && !M.pickGame(lg, gsOf(lg)); };   // 오늘 경기가 고른 경기가 아니다: 큰 버튼은 그냥 진행
  const allOn = lg => !!(lg.G.set.pl === 'all' && R && R.g && !R.g.v.done && !R.off && !R.fs);   // fs: [다음 승부처까지]를 눌러 점수만 지나가는 중
  const HL = { every: ['매 타석', [99, 99, 99]], many: ['자주', [4, 6, 10]], norm: ['보통', [2, 4, 8]], few: ['중요한 경기만', [0, 4, 8]], off: ['멈추지 않기', [0, 0, 0]] };
  const NWS = { all: ['소식마다', '이적 일정 · 트레이드 · 신인 드래프트 · FA · 감독 교체 · 시상식 · 스타 은퇴'], big: ['큰 소식만', '신인 드래프트 · 시상식 · 우리 구단 일'], off: ['멈추지 않기', '답할 연락이 올 때만'] };   // 자동 진행 중에 멈춰서 볼 소식 (사용자 요청)
  const HL_MIN = { every: 1, many: 3, norm: 2, few: 1, off: 0 };   // 2026-12-23 (사용자 요청): 접전이 아니어도 한 경기에 한두 번은 장면이 나온다 (마지막 한 번은 주자가 있을 때만)
  const SPD = { slow: ['천천히', 400], norm: ['보통', 180], fast: ['빠르게', 12] };
  const GOAL = { champ: '한국시리즈 우승', ks: '한국시리즈 진출', ps: '가을야구 진출 (5위 안)', half: '승률 5할', low: '8위 안에 들기' }, GORD = ['low', 'half', 'ps', 'ks', 'champ'];
  const NEED = { C: 1, '1B': 1, '2B': 1, '3B': 1, SS: 1, LF: 1, CF: 1, RF: 1, DH: 1, SP: 5, RP: 6 }, PLIST = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH', 'SP', 'RP'];
  const CFG = { start: 2027, dead: '07-31', foDead: '08-15', fire: 8, warn: 20, endFire: 15, renew: 40, box: 12, soft: [0.5, 0.65], firstEnd: 8 };   // soft: 성적이 나쁠 때 깎이는 신뢰도 배수 [맡은 첫 시즌, 그 뒤] · firstEnd: 첫 시즌이 끝나고 해임되는 선 (2026-12-31 사용자 요청: 해임이 덜 나오게)
  // ---------- 기본 도구 ----------
  const load = () => { const lg = I().league('lg'); if (!lg || !lg.G) return null; const w = lg.G.w; if (w.plg !== lg) Object.defineProperty(w, 'plg', { value: lg, enumerable: false, writable: true, configurable: true }); if (lg.lineup && !lg.lineup.BP && !lg.G.out) { T.syncMyRoster(lg); needMin(lg); if (lg.cur.phase !== 'post') M.fillEmpty(lg); } if (!lg.G.v126) mig126(lg); if (!lg.G.ach) { lg.G.ach = {}; if (lg.mgr && lg.mgr.log.length && !lg.G.end) acCheck(lg, 1); } return lg; };   // 예전 저장: 불펜 10명으로
  const team = (lg, id) => lg.teams.find(t => t.id === id), tn = (lg, id) => (team(lg, id) || {}).name || id;
  const ov = p => p ? M.dispOvr(p.r, p.pos) : 0, rng = (lg, k) => L.rng(lg.G.w, k), isP = p => L.isP(p.pos), pk = p => p === 'CL' ? 'RP' : p, pko = p => POS[p] || p;
  const who = (lg, id) => M.lgPlayer(lg, id), isCard = id => String(id).indexOf('v:') === 0;
  const kage = p => isCard(p.id) ? p.age : L.kAge(p.age);   // 보관함 선수는 고른 나이 그대로
  const nm = p => `${p.name}(${pko(p.pos)}, OVR ${ov(p)})`;
  const say = (lg, m) => L.mail(lg.G.w, m, true);
  const halt = () => { if (R) R.halt = 1; };
  function ask(lg, m, k, opts, d) { const x = say(lg, Object.assign({ need: { kind: 'mg', opts } }, m)); x.due = null; x.mk = k; x.md = d || null; halt(); return x; }   // 답해야 진행되는 연락
  const held = (lg, m) => !!(m.hold && m.hold > lg.G.w.date);   // 일주일 보류해 둔 제안 (2026-12-24 사용자 요청): 그동안은 진행을 막지 않는다
  const needs = lg => lg.G.w.mail.filter(m => m.need && !m.done && !held(lg, m));
  function mig126(lg) {   // 예전 저장을 한 번만 손본다 (2026-12-26)
    const G = lg.G, w = G.w, c = lg.cur; G.v126 = 1; if (G.sr === 'me') delete G.sr;
    try {
      for (const m of w.mail || []) {   // 보류권을 고르면 '일주일 보류'로 잘못 처리되던 메일: 이미 보류권을 골랐으면 그대로 행사한 것으로 한다
        if (!m.need || m.done || (m.mk !== 'foe' && m.mk !== 'foh')) continue; const D = m.md || {}, had = m.hold || !m.need.opts.some(x => x[0] === 'hold'), end = (k, t, s) => { m.done = k; m.ans = t; m.hold = null; m.read = true; m.body += `\n\n— ${s} —`; };
        if (m.mk === 'foh') { m.need.opts = RTO.slice(); m.hold = null; if (!had) continue; const e = L.foRes(w).find(x => x.id === D.id); if (e) { e.rt = lg.my; e.ru = lg.year + 2; } end('rt', RTO[0][1], '보류권을 행사했다'); continue; }
        if (had) { const F = G.foD && G.foD.y === lg.year && G.foD.t === lg.my ? G.foD : (G.foD = { y: lg.year, t: lg.my, by: {} }); F.by[D.id] = 'rt'; end('rt', '내보내고 보류권을 행사한다', '보류권을 행사했다'); } else end('gone', '1월에 정한다', '재계약은 1월에 다시 여쭤보겠습니다');
      }
      if (M.schedFix(lg)) say(lg, { cat: '리그', from: 'KBO', title: '🗓️ 남은 시즌 일정이 바뀌었습니다', body: '8월과 9월의 2연전을 3연전으로 바꿨습니다. 구단마다 한 경기씩 남는 상대는 시즌 맨 끝에 치릅니다.' });
      for (const id of (c.myGames || []).slice(-12)) { const b = (c.myBox || {})[id]; if (b && !b.post && b.day != null) rlAdd(lg, b, L.gdYmd(lg, lg.year, b.day)); }
    } catch (e) { console.error('예전 저장 손보기', e); }
  }
  // 최근 경기 (2026-12-26 사용자 요청): cur.rl = { id: [최근 5경기] } 모든 구단 선수. 타자 [0, 날짜, 상대, 승패, 타수, 안타, 홈런, 타점, 득점, 볼넷, 삼진, 도루] · 투수 [1, 날짜, 상대, 승패, 아웃, 피안타, 자책, 볼넷, 삼진, 투구 수, 승패 기록, 선발]
  const RL_N = 5;
  function rlAdd(lg, box, d) { rlOne(lg, box, d, box.a); rlOne(lg, box, d, box.h); }
  T.setRlHook((lg, box, d, post) => { try { rlAdd(lg, box, post ? lg.G.w.date : L.gdYmd(lg, lg.year, d)); } catch (e) { console.error('최근 경기', e); } });
  function rlOne(lg, box, d, my) {
    const A = lg.cur.rl || (lg.cur.rl = {}), o = box.a === my ? box.h : box.a, r = box.win == null ? 0 : box.win === my ? 1 : -1, d9 = d.slice(5), put = (id, x) => { const Q = A[id] || (A[id] = []); Q.push(x); if (Q.length > RL_N) Q.splice(0, Q.length - RL_N); };
    for (const b of box.b[my] || []) if (b[2] && b[0] !== 'ME') put(b[0], [0, d9, o, r, b[3], b[4], b[7], b[11], b[10], b[8], b[9], b[12] || 0]);
    for (const q of box.p[my] || []) if (q[0] !== 'ME') put(q[0], [1, d9, o, r, q[1], q[3], q[10] != null ? q[10] : q[4], q[5], q[6], q[11] || 0, q[8] || '', q[9] ? 1 : 0]);
  }
  function recent(lg, id, cls) {
    const p = who(lg, id), Q = ((lg.cur || {}).rl || {})[id]; if (!p || !Q || !Q.length) return ''; const pit = isP(p), A = Q.filter(x => !!x[0] === pit), B = (A.length ? A : Q).slice().reverse(), P9 = !!B[0][0], C = B.filter(x => !!x[0] === P9), sm = i => C.reduce((a, x) => a + (+x[i] || 0), 0), WL = r => r > 0 ? '승' : r < 0 ? '패' : '무', ip = o => `${Math.floor(o / 3)}${o % 3 ? ` ${o % 3}/3` : ''}`, day = x => `${+x[1].slice(0, 2)}/${+x[1].slice(3)}`;
    const sum = P9 ? `${ip(sm(4))}이닝 · 평균자책점 ${sm(4) ? (sm(6) * 27 / sm(4)).toFixed(2) : '-'} · ${sm(8)}삼진` : `타율 ${sm(4) ? (sm(5) / sm(4)).toFixed(3).replace(/^0/, '') : '-'} · ${sm(5)}안타 ${sm(6)}홈런 ${sm(7)}타점`;
    const H = P9 ? ['날짜', '상대', '이닝', '안타', '자책', '볼넷', '삼진', '투구', '기록'] : ['날짜', '상대', '타수', '안타', '홈런', '타점', '득점', '볼넷', '삼진', '도루'];
    const row = x => [day(x), `${esc(tn(lg, x[2]).split(' ')[0])} ${WL(x[3])}`].concat(P9 ? [ip(x[4]), x[5], x[6], x[7], x[8], x[9], { W: '승리', L: '패전', S: '세이브', H: '홀드' }[x[10]] || (x[11] ? '선발' : '-')] : [x[4], x[5], x[6], x[7], x[8], x[9], x[10], x[11]]);
    return `<h4 class="${cls || ''}">최근 ${P9 ? '등판' : '경기'}</h4><div class="small" style="margin-bottom:4px">최근 ${C.length}경기 <b>${sum}</b></div><div class="tbl-scroll"><table class="lg x-box m-rl"><tr>${H.map(h => `<th>${h}</th>`).join('')}</tr>${C.map(x => `<tr>${row(x).map(v => `<td>${v}</td>`).join('')}</tr>`).join('')}</table></div>`;
  }
  // 이름이 겹치는 선수는 이름 뒤에 a · b · c (2026-12-24 사용자 요청). 한 번 붙은 글자는 그대로 둔다
  const nmB = n => String(n).replace(/([가-힣])[a-z]$/, '$1');
  function uniq(lg, keep) {   // keep: 이름을 그대로 두는 선수 (인생모드의 나 · 아는 선수)
    const P = lg.players, B = new Map(), seen = new Set(), kp = p => !!(keep && keep.has(p.id)); put = p => { if (!p || !p.name || p.filler || seen.has(p)) return; seen.add(p); const b = nmB(p.name), a = B.get(b); if (a) a.push(p); else B.set(b, [p]); };
    for (const t of lg.teams) for (const id of t.roster.concat(t.fr || [])) put(P[id]); for (const id of lg.own || []) put(P[id]); for (const e of lg.sv || []) put(P[e.id]); for (const id in lg.cards) put(lg.cards[id]); for (const x of (lg.dq && lg.dq.L) || []) if (!x.vc) put(x.p);
    for (const [b, A] of B) { if (A.length < 2) continue; const on = new Set(), re = []; for (const p of A) { const c = p.name === b ? '' : p.name.slice(-1); if (kp(p)) { if (c) on.add(c); continue; } if (!c || on.has(c)) re.push(p); else on.add(c); } let k = 0; for (const p of re) { while (k < 26 && on.has(String.fromCharCode(97 + k))) k++; if (k > 25) break; const c = String.fromCharCode(97 + k); on.add(c); p.name = b + c; } }
  }
  const lifeUniq = (lg, me, ids) => { if (!lg || !lg.teams) return; const k = new Set(ids); k.add('ME'); const had = lg.players.ME; if (!had) lg.players.ME = { id: 'ME', name: me }; const s = lg.sv; lg.sv = [{ id: 'ME' }].concat(s || []); try { uniq(lg, k); } finally { if (s) lg.sv = s; else delete lg.sv; if (!had) delete lg.players.ME; } };   // 인생모드에서 부른다
  const withLg = (lg, f) => { const w = lg.G.w; w.lg = lg; try { return f(w); } finally { delete w.lg; } };
  const trust = lg => lg.mgr ? lg.mgr.trust : 60;
  const firstY = lg => { const P = lg.G.path || [], x = P[P.length - 1]; return !!x && lg.year <= x[1] + (x[2] || 0); };   // 지금 구단에서 맞는 첫 시즌인가 (x[2] 1 = 시즌 도중이나 끝난 뒤에 맡았다 → 이듬해까지)
  function addTrust(lg, n, why) { if (!n) return; if (!lg.mgr) M.mgrGoal(lg); const a = lg.mgr.trust; lg.mgr.trust = clamp(Math.round((a + n) * 10) / 10, 0, 100); if (why) { const T0 = lg.G.tlog || (lg.G.tlog = []); T0.unshift([lg.G.w.date, n, why]); if (T0.length > 15) T0.length = 15; } }
  function save(quiet) {
    const lg = load(); if (!lg) return; const c = lg.cur, B = Object.keys(c.myBox || {}); jSync(lg);
    if (B.length > CFG.box) for (const id of (c.myGames || []).slice(0, -CFG.box)) delete c.myBox[id];   // 박스스코어는 최근 경기만 (지난 경기는 설명으로 남는다)
    if (lg.G.w.mail.length > 300) lg.G.w.mail = lg.G.w.mail.filter((m, i) => i < 300 || (m.need && !m.done));
    if (!GG().store.set('gg_mgr', lg)) { if (c.news) c.news = c.news.slice(-30); lg.G.w.mail = lg.G.w.mail.slice(0, 60); c.myBox = {}; delete c.rl; if (!GG().store.set('gg_mgr', lg) && !quiet) X.msg = '저장 공간이 부족해 저장하지 못했다. 다른 모드의 저장을 정리해 보자.'; }
  }
  // ---------- 예전 리그모드 저장 정리 (한 번만): 보관함 선수의 기록은 옮기고, 쉬던 선수는 풀어 준다 ----------
  const SAVE_V = 2;   // 하던 리그를 모두 처음부터 다시 시작하게 할 때 올린다 (2: 빌드 113 — 선수 능력치·라인업·소식이 크게 바뀌어 사용자 요청으로 초기화)
  function dropOld() {
    let g = null; try { g = GG().store.get('gg_mgr', null); } catch (e) { /* 저장 없음 */ }
    if (g && (!g.G || (g.G.rv || 1) < SAVE_V)) {
      try { if (g.teams) { const vv = I().vault(); M.resetLives(g, vv); if (g.G && !g.G.end) I().keepMgr(g, vv); I().saveVault(vv); } } catch (e) { console.error('리그 초기화', e); }
      GG().store.del('gg_mgr'); delete ModesUI._st.lg; V.wiped = 1;
    }
    let old = null; try { if (localStorage.getItem('gg_league') == null) return; old = GG().store.get('gg_league', null); } catch (e) { return; }
    try { if (old && old.teams) { const vv = I().vault(); M.resetLives(old, vv); I().keepMgr(old, vv); I().saveVault(vv); } } catch (e) { console.error('예전 리그 정리', e); }
    GG().store.del('gg_league');
  }
  // ---------- 보관함 선수가 감독으로 (빌드 128 사용자 요청) ----------
  //   선수 보관함(명예의 전당 포함)에 있는 선수. lg.G.pl = { vc 카드, n 이름, pos, home 친정 구단, tm [뛴 구단], war, hof, rn, aw 수상 수, k 통산, line, titles, av, age }
  const plKey = c => String(c.id), tidOf = n => (GAME_DATA.teams.find(t => t.name === n || t.id === n) || {}).id || null;
  function plList() { const v = I().vault(), on = new Set(); return (v.cards || []).concat((v.hof || []).map(e => e.card)).filter(c => c && c.name && !c.filler && c.career && !on.has(c.id) && on.add(c.id)).sort((a, b) => (b.career.war || 0) - (a.career.war || 0)); }
  const plGr = p => p.hof || p.rn ? 3 : p.war >= 35 || p.aw >= 8 ? 2 : p.war >= 12 || p.aw >= 2 ? 1 : 0;   // 3 레전드 · 2 스타 · 1 주전 · 0 무명
  const PLG = [['무명 선수 출신', 0, '선수 시절 이름은 크지 않았다. 감독으로 보여 줘야 한다.'], ['주전 선수 출신', 5, '구단이 조금 더 믿고 맡긴다.'], ['스타 선수 출신', 10, '이름값이 있어 처음부터 구단의 믿음이 크다.'], ['레전드 출신', 15, '구단과 팬이 모두 반긴다. 처음부터 구단의 믿음이 아주 크다.']];
  const plLine = p => !p.k || !p.k.G ? p.yrs ? `${p.yrs}시즌` : '1군 기록 없음' : isP(p) ? `${p.k.G}경기 ${p.k.W}승 ${p.k.SV}세이브 ${p.k.K}탈삼진` : `${p.k.G}경기 ${p.k.H}안타 ${p.k.HR}홈런 ${p.k.RBI}타점`;
  const plChip = p => `${p.hof ? '<span class="l-chip">🏛️ 명예의 전당</span> ' : ''}${p.rn ? `<span class="l-chip">${esc(p.rn)} 영구결번</span> ` : ''}<span class="l-chip">WAR ${p.war}</span>`;
  const AMA = /주말리그|이마트배|청룡기|황금사자기|대통령배|봉황|신세계|협회장기|전국체전|이영민|U-18|고교|대학|퓨처스/;   // 프로 1군이 되기 전의 상은 이름값에 넣지 않는다
  function plOf(c) { const q = c.career, A = (q.aw || []).filter(a => !AMA.test(a)), tm = (q.tm && q.tm.length ? q.tm : [c.team]).map(tidOf).filter(Boolean); return { vc: c.id, n: c.name, pos: c.pos, team: c.team || '', home: tidOf(c.team), tm, war: q.war || 0, hof: q.hof ? 1 : 0, rn: q.rn || '', aw: A.length, k: q.k || null, yrs: q.seasons || 0, titles: A.slice(0, 4), av: +c.avatar || 1, age: q.retireAge || c.primeAge || 40 }; }
  function plPick(x) { const p = plOf(x); V.lp = plKey(x); V.name = p.n.slice(0, 8); if (p.home) V.club = p.home; }
  function fromCard(x) {   // 보관함의 선수 창에서. 돌려주는 글이 있으면 시작할 수 없는 까닭
    const lg = load(); if (lg && !lg.G.end) return `지금 ${lg.G.name} 감독으로 하는 감독 리그모드가 있다. 그 리그를 마치거나 [설정]에서 초기화하면 이 선수로 시작할 수 있다.`;
    if (lg) return '지난 감독 리그모드의 마지막 화면이 남아 있다. 그 화면에서 [새 감독으로 시작하기]를 누르면 이 선수를 고를 수 있다.';
    plPick(x); return '';
  }
  function plPanel() {
    const A = plList(); if (!A.length) return ''; const on = A.find(x => plKey(x) === V.lp), p = on && plOf(on);
    return `<div class="panel"><h3>🎽 보관함 선수를 감독으로</h3><div class="tiny muted" style="margin-bottom:8px">선수 보관함에 있는 선수가 감독이 된다. 고르지 않고 아래에서 새 이름으로 시작해도 된다. 선수 때 이름값만큼 구단이 더 믿고, 친정팀이면 조금 더 믿는다.</div><div class="m-plist">${A.map(x => { const q = plOf(x), sel = x === on; return `<button class="l-hrow row m-plr${sel ? ' on' : ''}" data-act="m-pl" data-v="${esc(plKey(x))}" aria-pressed="${sel}">${plFc(q, 34)}<span style="flex:1;text-align:left"><b>${esc(q.n)}</b> <span class="tiny muted">${esc(pko(q.pos))}${x.team ? ` · ${esc(x.team)}` : ''}</span><span class="tiny muted" style="display:block">${esc(plLine(q))}</span></span><span class="tiny">${q.hof ? '🏛️ ' : ''}WAR ${q.war}</span></button>`; }).join('')}</div>
      ${p ? `<div class="m-plc small"><b>📞 ${p.home ? `친정팀 ${esc((GAME_DATA.teams.find(t => t.id === p.home) || {}).name)}에서 먼저 연락이 왔다` : '감독 자리를 알아보고 있다'}</b><div class="tiny" style="margin-top:4px">${PLG[plGr(p)][0]} · ${PLG[plGr(p)][2]}${p.home ? ' 다른 구단을 골라도 된다.' : ''}</div><button class="btn small" style="margin-top:8px" data-act="m-pl" data-v="">선택 취소</button></div>` : ''}</div>`;
  }
  const plFc = (p, sz, col) => p.av ? `<canvas class="x-av" width="16" height="16" data-av="${+p.av || 1}" data-color="${esc(col || (GAME_DATA.teams.find(t => t.id === p.home) || {}).color || '#3d4a5c')}" style="width:${sz}px;height:${sz}px"></canvas>` : fc(p.n, col || (GAME_DATA.teams.find(t => t.id === p.home) || {}).color || '#3d4a5c', sz);
  const myFc = (lg, sz) => (lg.G.pl ? plFc(lg.G.pl, sz, lg.club.color) : fc(lg.G.name, lg.club.color, sz)).replace('x-av', 'x-av m-me');
  function plStart(lg, x) {   // 새 리그를 만든 바로 뒤
    const p = lg.G.pl = plOf(x), g = plGr(p), home = p.home === lg.my, n = PLG[g][1] + (home ? 5 : 0); p.n0 = lg.G.name;
    if (n) addTrust(lg, n, home ? `친정팀으로 돌아온 ${PLG[g][0]}` : PLG[g][0]);
    const grp = q => isP(q) ? 'P' : /^(C|1B|2B|3B|SS)$/.test(q.pos) ? q.pos === 'C' ? 'C' : 'IF' : 'OF'; if (g) for (const id of lg.own) { const q = lg.players[id]; if (q && grp(q) === grp(p)) setMood(lg, id, 4 + g * 3); }   // 같은 포지션 후배들이 반긴다
    const T0 = lg.club.name, nk = p.rn ? '영구결번 레전드' : p.hof ? '명예의 전당 레전드' : g === 2 ? '왕년의 스타' : g === 1 ? `${pko(p.pos)} 출신` : '무명 선수 출신';
    say(lg, { cat: '리그', from: '스포츠 뉴스', title: home ? `🗞️ [뉴스] ${nk} ${lg.G.name}, 친정 ${T0} 감독으로 돌아왔다` : `🗞️ [뉴스] ${nk} ${lg.G.name}, ${T0} 지휘봉 잡았다`, body: `${home ? `${T0} 유니폼을 입고 뛰던 ${lg.G.name}이(가) 이번에는 감독으로 돌아왔다.` : `${lg.G.name}이(가) ${T0}에서 첫 감독 생활을 시작한다.`}\n\n■ 선수 시절\n${plLine(p)} · WAR ${p.war}${p.hof ? '\n명예의 전당 헌액' : ''}${p.rn ? `\n${p.rn} 영구결번` : ''}${p.line ? `\n“${p.line}”` : ''}\n\n${g ? `${isP(p) ? '투수' : p.pos === 'C' ? '포수' : '같은 포지션'} 후배들이 특히 반겼다는 소식이다.` : '구단은 이름값보다 지도력을 봤다고 밝혔다.'}` });
    Fans.ev(lg.G.w, 'hire', { t: lg.my, m: lg.G.name });
  }
  const plBox = lg => { const p = lg.G.pl; return p ? `<div class="panel"><h3>🎽 선수 시절</h3><div class="row" style="gap:10px;align-items:center">${plFc(p, 44)}<div style="flex:1"><b>${esc(p.n)}</b> <span class="tiny muted">${esc(pko(p.pos))}${p.tm.length ? ` · ${p.tm.map(t => esc(tn(lg, t))).join(' → ')}` : ''}</span><div class="small">${esc(plLine(p))}</div></div></div><div class="small" style="margin-top:6px">${plChip(p)}${p.titles.filter(t => !/영구결번|명예의 전당/.test(t)).map(t => ` <span class="l-chip">🎖 ${esc(t)}</span>`).join('')}</div>${p.line ? `<div class="tiny muted" style="margin-top:6px">“${esc(p.line)}”</div>` : ''}</div>` : ''; };
  // ---------- 감독 업적 · 감독 명예의 전당 (빌드 128 사용자 요청) ----------
  //   lg.G.ach = { 업적: 이룬 해 } · gg_mgr_ach = { 업적: { n 감독, c 구단, y } } 지금까지 모은 것 (리그를 지워도 남는다) · gg_mgr_done = 유니폼을 벗은 감독들
  const ACH_K = 'gg_mgr_ach', DONE_K = 'gg_mgr_done';
  // 감독 명예의 전당 점수 (사용자 요청 2026-12-30): 2,000점이면 바로 오른다. 시즌이 끝날 때마다 쌓이고, 유니폼을 벗을 때까지 기다리지 않는다
  //   승 1점 · 승이 패보다 많은 만큼 1점씩 · 정규시즌 1위 150 · 우승 400 · 가을야구 60 · 월간 감독상 20 · 한 시즌 30. 해마다 우승을 다투면 여섯 시즌쯤, 보통이면 열한 시즌쯤
  const HOFS = 2000, mgSc = r => [['승리', r.w, r.w], ['승패 차', Math.max(0, r.w - r.l), Math.max(0, r.w - r.l)], ['우승', r.ks, r.ks * 400], ['정규시즌 1위', r.reg, r.reg * 150], ['가을야구', r.ps, r.ps * 60], ['월간 감독상', r.mo || 0, (r.mo || 0) * 20], ['시즌', r.yr, r.yr * 30]], hsOf = r => mgSc(r).reduce((a, x) => a + x[2], 0);
  const run = (L0, f) => { let n = 0, b = 0, y = 0; for (const x of L0) { n = f(x) ? (y && x.year !== y + 1 ? 1 : n + 1) : 0; y = x.year; b = Math.max(b, n); } return b; };   // 이어진 해
  function acStat(lg, k) {   // k: 앞에서부터 k시즌만
    const G = lg.G, L0 = lg.mgr ? k ? lg.mgr.log.slice(0, k) : lg.mgr.log : [], c = f => L0.filter(f).length, W = L0.reduce((a, x) => a + x.w, 0), Ls = L0.reduce((a, x) => a + x.l, 0);
    const prev = x => { const h = lg.hist.find(q => q.year === x.year - 1), i = h ? h.stand.findIndex(s => s.name === (x.club || lg.club.name)) : -1; return i + 1; };   // 그 구단의 지난해 순위 (모르면 0)
    const aw = {}; for (const id in lg.cardRec) for (const s of lg.cardRec[id].seasons || []) for (const t of s.titles || []) if (L0.some(x => x.year === s.year)) aw[t] = (aw[t] || 0) + 1;
    return { L0, G, W, Ls, n: L0.length, ks: c(x => x.champ), ps: c(x => x.rank <= 5), reg: c(x => x.rank === 1), prev, aw, c };
  }
  const ACH = [
    ['w100', '⚾', '첫 100승', '감독 통산 100승', a => a.W >= 100], ['w500', '⚾', '500승 감독', '감독 통산 500승', a => a.W >= 500], ['w1000', '💯', '천 번의 승리', '감독 통산 1,000승', a => a.W >= 1000],
    ['s90', '🔥', '압도적인 한 해', '한 시즌 90승', a => a.c(x => x.w >= 90) > 0], ['ps1', '🍂', '첫 가을야구', '가을야구에 처음 나갔다', a => a.ps >= 1], ['ps5', '🍁', '가을이면 당연히', '5년 연속 가을야구', a => run(a.L0, x => x.rank <= 5) >= 5], ['ps10', '🎑', '가을의 단골', '가을야구 10번', a => a.ps >= 10],
    ['reg', '🥇', '정상에 선 여름', '정규시즌 1위', a => a.reg >= 1], ['ks1', '🏆', '첫 우승', '한국시리즈 우승', a => a.ks >= 1], ['ks3', '🏆', '우승 청부사', '한국시리즈 우승 3번', a => a.ks >= 3], ['ks5', '👑', '다섯 손가락의 반지', '한국시리즈 우승 5번', a => a.ks >= 5],
    ['row2', '✌️', '2년 연속 우승', '우승을 지켜 냈다', a => run(a.L0, x => x.champ) >= 2], ['row3', '🏰', '왕조', '3년 연속 우승', a => run(a.L0, x => x.champ) >= 3], ['both', '🎯', '통합 우승', '정규시즌 1위와 한국시리즈 우승을 한 해에', a => a.c(x => x.champ && x.rank === 1) > 0],
    ['up', '🧗', '아래에서 위로', '정규시즌 4위나 5위로 우승', a => a.c(x => x.champ && x.rank >= 4) > 0], ['last', '🌱', '꼴찌의 반란', '지난해 9위나 10위였던 팀으로 가을야구', a => a.c(x => x.rank <= 5 && a.prev(x) >= 9) > 0], ['mira', '✨', '기적의 우승', '지난해 8위 이하였던 팀으로 우승', a => a.c(x => x.champ && a.prev(x) >= 8) > 0],
    ['two', '🧳', '어디서든 우승', '서로 다른 두 구단에서 우승', a => new Set(a.L0.filter(x => x.champ).map(x => x.club)).size >= 2], ['again', '🔁', '다시 일어선 감독', '해임된 뒤 다시 우승', a => (a.G.fy || []).some(y => a.L0.some(x => x.champ && x.year > y))],
    ['home', '🎽', '친정에 바친 우승', '선수로 뛰던 친정팀에서 우승', (a, lg) => !!(a.G.pl && a.G.pl.home) && a.L0.some(x => x.champ && x.club === tn(lg, a.G.pl.home))], ['mvp', '🌟', 'MVP를 키운 감독', '우리 팀에서 MVP가 나왔다', a => a.aw.MVP > 0], ['roy', '🐣', '새 얼굴을 알아봤다', '우리 팀에서 신인왕이 나왔다', a => a.aw['신인왕'] > 0],
    ['vow', '🤝', '말한 대로', '인터뷰에서 한 약속을 3번 지켰다', a => (a.G.kept || 0) >= 3], ['y10', '📅', '10년 감독', '감독으로 10시즌', a => a.n >= 10], ['y20', '🧙', '살아 있는 역사', '감독으로 20시즌', a => a.n >= 20],
    ['hof', '🏛️', '감독 명예의 전당', '감독 명예의 전당에 올랐다', a => !!(a.G.hofY || (a.G.end && a.G.end.hof))], ['life', '🎖️', '선수로도 감독으로도', '선수와 감독으로 모두 명예의 전당', a => !!((a.G.hofY || (a.G.end && a.G.end.hof)) && a.G.pl && a.G.pl.hof)],
  ];
  const acAll = () => GG().store.get(ACH_K, null) || {}, acDone = () => GG().store.get(DONE_K, null) || [];
  function acCheck(lg, tell) {   // 새로 이룬 업적을 적는다
    const G = lg.G, A = G.ach || (G.ach = {}), a = acStat(lg), N = ACH.filter(x => !A[x[0]] && x[4](a, lg)); if (!N.length) return [];
    const all = acAll(), first = [], yr = x => { for (let k = 1; k < a.n; k++) if (x[4](acStat(lg, k), lg)) return a.L0[k - 1].year; return a.n ? a.L0[a.n - 1].year : lg.year; }, once = /^(vow|hof|life)$/; for (const x of N) { const y = A[x[0]] = once.test(x[0]) ? (a.n ? a.L0[a.n - 1].year : lg.year) : yr(x); if (!all[x[0]]) { all[x[0]] = { n: G.name, c: lg.club.name, y }; first.push(x[0]); } } GG().store.set(ACH_K, all);
    if (tell) say(lg, { cat: '구단', from: '구단 홍보팀', title: `🏅 감독 업적 ${N.length}개를 이루었습니다 — ${N[0][2]}${N.length > 1 ? ` 외 ${N.length - 1}개` : ''}`, body: `${N.map(x => `${x[1]} ${x[2]} — ${x[3]}${first.indexOf(x[0]) >= 0 ? ' (처음 이룬 업적)' : ''}`).join('\n')}\n\n지금까지 이룬 업적은 [기록]에서 볼 수 있습니다.` });
    return N;
  }
  function mgRow(lg) {   // 지금까지의 감독 기록 한 줄 (끝난 시즌만)
    const a = acStat(lg), G = lg.G; if (!a.n) return null;
    const r = { k: [lg.seed, G.y0, G.name].join('|'), n: G.name, y0: a.L0[0].year, y1: a.L0[a.n - 1].year, yr: a.n, w: a.W, l: a.Ls, ks: a.ks, ps: a.ps, reg: a.reg, mo: G.moa || 0, on: G.end ? 0 : 1, ac: Object.keys(G.ach || {}).length, tm: G.path.map(p => p[0]).filter((t, i, z) => t !== z[i - 1]), pl: G.pl ? { pos: G.pl.pos, hof: G.pl.hof, av: G.pl.av, war: G.pl.war } : null, col: lg.club.color };
    r.sc = hsOf(r); r.hof = r.sc >= HOFS || G.hofY ? 1 : 0; return r;
  }
  function mgRecord(lg) {   // 시즌이 끝날 때마다, 그리고 유니폼을 벗을 때: 역대 감독에 남긴다. 같은 감독은 한 줄만
    const G = lg.G, r = mgRow(lg); if (!r) return null; r.first = r.hof && !G.hofY; if (r.first) G.hofY = r.y1; if (G.end) G.end.hof = r.hof; acCheck(lg); r.ac = Object.keys(G.ach || {}).length;
    const f = r.first; delete r.first; const D = acDone().filter(x => x.k !== r.k); D.push(r); D.sort((x, z) => hsOf(z) - hsOf(x)); GG().store.set(DONE_K, D.slice(0, 30)); return Object.assign({ first: f }, r);
  }
  // 명예의 전당 [감독] 칸: 남긴 기록 + 지금 이끄는 감독
  function hofList() {
    let D = acDone(); try { const lg = I().league('lg'), r = lg && lg.G && !lg.G.end && mgRow(lg); if (r) D = D.filter(x => x.k !== r.k).concat(r); } catch (e) { console.error(e); }
    return D.map(r => Object.assign({}, r, { sc: hsOf(r), rows: mgSc(r), hof: r.hof || hsOf(r) >= HOFS ? 1 : 0, tms: r.tm.map(tN).join(' → ') })).sort((a, b) => b.hof - a.hof || b.sc - a.sc);
  }
  const tN = id => (GAME_DATA.teams.find(t => t.id === id) || {}).name || id;
  function acGrid(own, who0) {   // own: 이 감독이 이룬 것 · 없으면 지금까지 모은 것
    const all = acAll(); return `<div class="m-ach">${ACH.map(x => { const o = own ? own[x[0]] : all[x[0]], old = own && !o && all[x[0]]; return `<div class="m-ac${o ? ' on' : ''}"><i>${o || old ? x[1] : '🔒'}</i><b>${esc(x[2])}</b><span>${esc(x[3])}</span><em>${o ? own ? `${o}년` : `${esc(o.n)} · ${o.y}` : old ? `${esc(old.n)} 감독이 이룸` : ''}</em></div>`; }).join('')}</div>`;
  }
  const doneRow = r => `<div class="l-hrow small"><b>${r.hof ? '🏛️ ' : ''}${esc(r.n)}</b>${r.pl ? ` <span class="tiny muted">${esc(pko(r.pl.pos))} 출신${r.pl.hof ? ' (선수 명예의 전당)' : ''}</span>` : ''} <span class="tiny muted">${r.y0}~${r.y1} · ${r.tm.map(t => esc(tN(t))).join(' → ')}</span><div>${r.yr}시즌 ${r.w}승 ${r.l}패 · 우승 ${r.ks}번 · 가을야구 ${r.ps}번 <span class="tiny muted">· 업적 ${r.ac}개</span></div></div>`;
  function vAch(lg) {
    const all = acAll(), n = ACH.filter(x => all[x[0]]).length, D = acDone(), own = lg && V.acw !== 'all' ? lg.G.ach || {} : null;
    return `<div class="l-top"><button class="l-back" data-act="m-ach" data-v="">‹ 뒤로</button><b class="l-brand">감독 업적</b><span class="spacer"></span><span class="tiny muted">모은 업적 ${n}/${ACH.length}</span></div>
      <div class="panel">${lg ? `<div class="seg" style="margin-bottom:10px"><button class="${own ? 'on' : ''}" data-act="m-acw" data-v="me">${esc(lg.G.name)} 감독</button><button class="${own ? '' : 'on'}" data-act="m-acw" data-v="all">지금까지 모은 것</button></div>` : ''}${acGrid(own)}</div>
      <div class="panel"><h3>🏛️ 역대 감독</h3>${D.map(doneRow).join('') || '<div class="small muted">아직 유니폼을 벗은 감독이 없다.</div>'}</div>`;
  }
  function acPanel(lg) {   // 기록 탭: 이 감독의 업적 요약
    const G1 = lg.G.hofY, A = lg.G.ach || {}, G0 = ACH.filter(x => A[x[0]]), r = mgRow(lg) || { w: 0, l: 0, ks: 0, ps: 0, reg: 0, yr: 0 }, sc = hsOf(r);
    return `<div class="panel"><h3>🏅 감독 업적 ${G0.length}/${ACH.length}</h3><div class="small">${G0.slice(-6).reverse().map(x => `<span class="l-chip">${x[1]} ${esc(x[2])}</span>`).join(' ') || '<span class="muted">시즌이 끝나면 이룬 업적이 여기에 쌓인다.</span>'}</div>
      <div class="small" style="margin-top:10px"><b>감독 명예의 전당</b> <span class="muted">${sc.toLocaleString()} / ${HOFS.toLocaleString()}점${G1 ? ` · ${G1}년 헌액` : ''}</span></div>${mgSc(r).map(x => `<div class="row small m-hc"><span>${x[0]} ${x[1]}</span><span class="spacer"></span><b class="num">${x[2].toLocaleString()}점</b></div>`).join('')}<button class="btn small block" style="margin-top:8px" data-act="m-ach" data-v="ach">업적과 역대 감독 모두 보기</button></div>`;
  }
  // ---------- 새 리그 ----------
  function create(tid, name, sd) {
    const seed = sd || (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0, { teams, players } = L.kboRost(seed), y = CFG.start;
    const w = { v: 1, seed, phase: 'hs', date: L.ymd(y, 1, 5), mail: [], cand: [], mailSeq: 0, watch: [], rel: {}, hist: [], ph: {}, log: [], me: { id: 'MG', name: name, pos: 'DH', age: 40, r: {}, prof0: {} }, wk: null, lid: seed + '-m' };
    w.wk = L.weekKey(w.date);
    const lg = { v: 1, mode: 'league', seed, my: tid, club: null, year: y, season: 1, teams, players, cards: {}, lineup: null, lineups: {}, hist: [], cardRec: {}, ageV: 1, capV: 1, realV: 1, aiV: 2, fnV: 1, fillV: 7, life: true, brk: 1 };
    lg.G = { v: 1, rv: SAVE_V, w, name, y0: y, until: y + 2, set: { hl: 'norm', spd: 'norm', nw: 'all' }, mode: 'auto', tgt: null, rec: [], req: [], mor: {}, prom: [], fired: 0, clubs: {}, path: [[tid, y]] };
    Object.defineProperty(w, 'plg', { value: lg, enumerable: false, writable: true, configurable: true });
    for (const t of teams) { lg.lineups[t.id] = M.autoLineup(t.roster.map(id => players[id])); for (const id of t.roster) if (players[id].age == null) players[id].age = T.aiAge0(id, players[id], y); }
    L.frInit(w, lg, true); T.startLeagueSeason(lg); lg.cur.pre = 2; L.plgMg(w, lg, L.mgInit);
    uniq(lg); take(lg, tid); setGoal(lg);
    say(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: `🧢 ${name} 감독님, ${lg.club.name}에 오신 것을 환영합니다`, body: `계약 기간은 ${lg.G.until}년까지입니다.\n\n선수 계약과 영입은 구단이 맡습니다. 필요한 선수가 있으면 [구단]에서 요청해 주세요. 구단이 후보를 찾아 오면 감독님이 고르시면 됩니다.\n\n보관함 선수는 육성선수나 신인 드래프트로 데려올 수 있습니다. 첫해에는 바로 합류하고, 그다음부터는 1월에 합류합니다. 한 해 2명씩, 모두 5명까지입니다.\n\n고교·대학·독립리그 선수는 [스카우트]에서 볼 수 있습니다.` });
    { const F = M.freshCards(lg, I().vault(), true); if (F.length) { const m = say(lg, { cat: '구단', from: '스카우트팀', title: '🗂️ 보관함 선수를 첫해부터 데려올 수 있습니다', body: `개막 전까지는 신인 드래프트 지명이나 육성선수로, 개막 뒤 7월 31일까지는 육성선수로 바로 합류합니다. 올해 2명까지입니다.\n\n${F.slice(0, 8).map(p => `${p.name} (${pko(p.pos)}, 최고 OVR ${p.ovr})`).join('\n')}${F.length > 8 ? `\n그 밖에 ${F.length - 8}명` : ''}` }); m.mg1 = 1; m.go = 'scout'; m.gt = '보관함 선수 데려오기 ›'; } }
    goalMail(lg);
    return lg;
  }
  // 구단을 맡는다: 1군·퓨처스를 내 명단으로
  function take(lg, tid) {
    const t = team(lg, tid), w = lg.G.w, down = new Set((lg.farm || []).filter(isCard)), d = w.mg && w.mg.team[tid];
    if (lg.G) { lg.G.vq = []; if (lg.G.am) { lg.G.am.dr = []; lg.G.am.dev = []; delete lg.G.am.dd; } delete lg.G.fm; delete lg.G.ctr; }   // 이전 구단에 한 부탁은 사라진다
    lg.my = tid; lg.club = { name: t.name, emblem: '⚾', color: t.color, from: t.name }; lg.own = t.roster.concat(t.fr || []); lg.farm = (t.fr || []).concat([...down]); delete t.fr; for (const x of lg.teams) delete x.mine; t.mine = true;
    if (d) { const m = w.mg.list[d.m]; if (m) { m.team = null; m.until = null; if (w.mg.free.indexOf(m.id) < 0) w.mg.free.push(m.id); } delete w.mg.team[tid]; }
    const C = lg.G.clubs[tid] || {}; lg.legends = C.legends || []; lg.retired = C.retired || []; lg.clubRec = C.clubRec || { car: {}, best: [] }; lg.fame = C.fame || [];
    T.syncMyRoster(lg); needMin(lg); lg.lineup = M.myAutoLineup(M.myPool(lg), M.bpN(lg), M.bnN(lg)); lg.G.mor = {};
  }
  // 겨울 정리·이직용: 내 구단을 다른 구단과 같은 꼴로 (1군 인원도 맞춘다)
  function toWorld(lg) {
    const t = team(lg, lg.my), P = lg.players, F = new Set(lg.farm || []); t.roster = lg.own.filter(id => P[id] && !F.has(id)); t.fr = lg.own.filter(id => P[id] && F.has(id));
    const o = lg.teams.filter(x => x !== t), size = Math.round(o.reduce((a, x) => a + x.roster.length, 0) / o.length), avg = {}; for (const x of o) for (const id of x.roster) if (P[id]) avg[P[id].pos] = (avg[P[id].pos] || 0) + 1 / o.length;
    for (let g = 0; g < 40 && t.roster.length !== size; g++) {
      const c = {}; for (const id of t.roster) c[P[id].pos] = (c[P[id].pos] || 0) + 1; const K = Object.keys(Object.assign({}, avg, c)).sort((a, b) => ((c[b] || 0) - (avg[b] || 0)) - ((c[a] || 0) - (avg[a] || 0)));
      if (t.roster.length > size) { let x = null; for (const k of K) { x = t.roster.filter(id => P[id].pos === k && !P[id].foreign).sort((a, b) => ov(P[a]) - ov(P[b]))[0]; if (x) break; } if (!x) break; t.roster.splice(t.roster.indexOf(x), 1); t.fr.push(x); }
      else { let x = null; for (const k of K.slice().reverse()) { x = t.fr.filter(id => P[id].pos === k).sort((a, b) => ov(P[b]) - ov(P[a]))[0]; if (x) break; } if (!x) x = L.frNew(lg.G.w, lg, t, K[K.length - 1], lg.year); else t.fr.splice(t.fr.indexOf(x), 1); t.roster.push(x); }
    }
    return F;
  }
  function fromWorld(lg, F, up) {   // F: 전에 퓨처스였던 선수 · up: 이번에 승격한 선수
    const t = team(lg, lg.my), P = lg.players; lg.own = t.roster.concat(t.fr || []).filter(id => P[id]); lg.farm = (t.fr || []).filter(id => P[id]).concat(t.roster.filter(id => F.has(id) && !up.has(id)), [...F].filter(id => lg.cards[id])); delete t.fr; T.syncMyRoster(lg); needMin(lg); M.fillEmpty(lg);
  }
  function needMin(lg) {   // 1군에 자리마다 뛸 선수가 모자라면 퓨처스에서 가장 좋은 선수를 올린다
    for (let g = 0; g < 12; g++) {   // 선발 5 + 불펜 10 = 투수 15명
      if (M.myPool(lg).filter(p => isP(p) && p.role !== 'TW').length >= 5 + M.BP_N) break; const x = (lg.farm || []).filter(id => who(lg, id) && isP(who(lg, id))).sort((a, b) => ov(who(lg, b)) - ov(who(lg, a)))[0]; if (!x) break; lg.farm = lg.farm.filter(id => id !== x);
    }
    for (let g = 0; g < 10; g++) {   // 선발 9 + 후보 10 = 타자 19명
      if (M.myPool(lg).filter(p => !isP(p) || p.role === 'TW').length >= 9 + M.bnN(lg)) break; const x = (lg.farm || []).filter(id => who(lg, id) && !isP(who(lg, id))).sort((a, b) => ov(who(lg, b)) - ov(who(lg, a)))[0]; if (!x) break; lg.farm = lg.farm.filter(id => id !== x);
    }
    for (const k in NEED) for (let g = 0; g < 8; g++) {
      const n = M.myPool(lg).filter(p => pk(p.pos) === k).length; if (n >= (k === 'DH' ? 0 : NEED[k])) break;
      const x = (lg.farm || []).filter(id => who(lg, id) && pk(who(lg, id).pos) === k).sort((a, b) => ov(who(lg, b)) - ov(who(lg, a)))[0]; if (!x) break; lg.farm = lg.farm.filter(id => id !== x);
    }
  }
  function fixOwn(lg) {   // FA·트레이드로 t.roster가 바뀐 뒤
    const t = team(lg, lg.my), P = lg.players; lg.own = t.roster.filter(id => P[id]); lg.farm = (lg.farm || []).filter(id => lg.cards[id] || lg.own.indexOf(id) >= 0); T.syncMyRoster(lg); needMin(lg); M.fillEmpty(lg);
  }
  function lrFix(lg) {   // 롱릴리프는 남는 투수로 다시 채운다 (선발·불펜에 든 투수가 롱릴리프에도 남아 진행이 막히던 문제)
    const u = lg.lineup; if (!u) return; if (u.BP) { M.bpSync(u); return; } const s = new Set([].concat(u.sp || [], [u.CL, u.CL2], u.SU || [], u.MR || []).filter(Boolean)), n = (u.LR || []).filter(id => !s.has(id)); if (n.length !== (u.LR || []).length) u.LR = M.benchPitchers(M.myPool(lg), u);
  }
  function slotIn(lg, ids) {   // 새로 온 선수가 지금 그 자리 선수보다 나으면 라인업에 바로 넣는다
    const u = lg.lineup, o = id => id ? ov(who(lg, id)) : 0; for (const id of ids) {
      const p = lg.players[id]; if (!p || luIds(lg).has(id)) continue; let A = null, i = -1;
      if (!isP(p)) { const b = u.bat.find(x => x.slot === p.pos); if (b && o(b.id) < ov(p)) b.id = id; continue; }
      if (u.BP && pk(p.pos) !== 'SP') { u.BP.forEach((x, k) => { if (u.sp.indexOf(x) < 0 && u.BR[k] !== 'lg' && (i < 0 || o(x) < o(u.BP[i]))) i = k; }); if (i >= 0 && o(u.BP[i]) < ov(p)) u.BP[i] = id; M.bpSync(u); continue; }
      A = pk(p.pos) === 'SP' ? u.sp : u.MR || []; const n = pk(p.pos) === 'SP' ? Math.min(5, A.length) : A.length; for (let k = 0; k < n; k++) if (i < 0 || o(A[k]) < o(A[i])) i = k; if (i >= 0 && o(A[i]) < ov(p)) A[i] = id;
    }
    M.fillEmpty(lg); lrFix(lg);
  }
  function trimRec(lg) {   // 새해: 떠난 지 오래된 선수의 기록은 지운다 (저장 크기)
    const w = lg.G.w, P = lg.players, K = new Set(lg.own.concat(Object.keys(lg.cards), (lg.retired || []).map(e => e.id), (lg.legends || []).map(e => e.id), (lg.fame || []).map(e => e.id))); for (const k in lg.G.clubs) { const C = lg.G.clubs[k]; for (const L0 of [C.retired, C.legends, C.fame]) for (const e of L0 || []) K.add(e.id); if (C.clubRec) for (const b of C.clubRec.best || []) K.add(b.id); }
    const in1 = new Set(); for (const t of lg.teams) for (const id of t.roster.concat(t.fr || [])) in1.add(id);
    for (const e of lg.sv || []) K.add(e.id); for (const e of L.foRes(w)) K.add(e.id);   // 떠난 외국인 기록은 3년 남긴다 (다른 구단에서 돌아올 수 있다)
    if (lg.G.ih) for (const id in lg.G.ih) if (!K.has(id) && !in1.has(id)) delete lg.G.ih[id];
    for (const id in lg.cardRec) if (!K.has(id) && !in1.has(id)) delete lg.cardRec[id]; for (const id in w.ph) if (!K.has(id) && !in1.has(id)) delete w.ph[id];
    for (const id in P) if (!in1.has(id) && !K.has(id)) { if (P[id].gy == null) P[id].gy = lg.year; else if (P[id].gy < lg.year) delete P[id]; } else delete P[id].gy;   // 떠난 선수는 한 해 뒤에 지운다
  }
  const lockAit = lg => { const w = lg.G.w; if (!w.ait || w.ait.y !== lg.year) w.ait = { y: lg.year, n: 0, by: {}, log: (w.ait && w.ait.log) || [] }; (w.ait.by || (w.ait.by = {}))[lg.my] = 99; };   // 내 구단 트레이드는 내가 요청할 때만
  // ---------- 목표 ----------
  function powRank(lg) {
    const v = {}; withLg(lg, w => { for (const t of lg.teams) { const A = t.id === lg.my ? M.myPool(lg).map(p => ({ id: p.id, pos: pk(p.pos), o: ov(p) })) : L.tmList(w, lg, t); v[t.id] = L.tmSum(L.tmLine(A)); } });
    return lg.teams.map(t => t.id).sort((a, b) => v[b] - v[a]);
  }
  function setGoal(lg) { M.mgrGoal(lg); const k = powRank(lg).indexOf(lg.my) + 1, h = lg.hist[lg.hist.length - 1]; lg.cur.goal = k === 1 && h && h.champion === lg.my ? 'champ' : k <= 2 ? 'ks' : k <= 6 ? 'ps' : k <= 8 ? 'half' : 'low'; lg.cur.pow = k; }
  function goalMail(lg) {
    const k = lg.cur.goal, i = GORD.indexOf(k);
    ask(lg, { cat: '구단', from: `${lg.club.name} 구단주`, title: `🎯 ${lg.year} 시즌 목표: ${GOAL[k]}`, body: `우리 전력은 리그 ${lg.cur.pow}위쯤으로 보고 있습니다.\n올해 목표는 "${GOAL[k]}"입니다.\n\n목표를 이루면 신뢰도가 오르고, 못 이루면 크게 떨어집니다. 신뢰도가 바닥나면 시즌 중에도 감독을 바꿀 수 있습니다.\n\n지금 신뢰도 ${Math.round(trust(lg))}` }, 'goal',
      [['ok', '받아들인다']].concat(i > 0 ? [['low', `"${GOAL[GORD[i - 1]]}"로 낮춰 달라고 한다 (신뢰도 −5)`]] : [], i < 4 ? [['high', `"${GOAL[GORD[i + 1]]}"에 도전하겠다고 한다 (신뢰도 +5)`]] : []));
  }
  // ---------- 하루하루 ----------
  const gameDate = lg => { const c = lg.cur; if (c.phase === 'reg') return L.gdYmd(lg, lg.year, c.day); if (c.phase === 'post') return L.gdYmd(lg, lg.year, c.sched.length + 2 + c.post.rounds.reduce((a, r) => a + r.games.length, 0)); return null; };
  const alive = lg => { const c = lg.cur, P = c.post; if (c.phase !== 'post' || P.seeds.indexOf(lg.my) < 0) return false; return !P.rounds.some(r => r.winner && r.winner !== lg.my && (r.hi === lg.my || r.lo === lg.my)); };
  // 자동 진행 중에 새로 온 소식이 구경할 만하면 멈춘다. 다른 구단 트레이드는 주간 브리핑 대신 바로 소식함으로
  // 다른 구단 트레이드 소문·발표는 인생모드와 같은 코드(L.trPlan·L.trDue)를 쓴다. 우리 구단과 아직 계약하지 않은 FA는 뺀다
  const trOpt = (lg, winter) => ({ my: lg.my, fo: faOpenIds(lg), winter });
  const trPlan = (lg, winter) => { const o = trOpt(lg, winter); lockAit(lg); L.plgMg(lg.G.w, lg, s => L.trPlan(s, o)); };
  const trDue = lg => { const o = trOpt(lg); L.plgMg(lg.G.w, lg, s => L.trDue(s, o)); };
  const trRm = (lg, k, a, b, id) => L.plgMg(lg.G.w, lg, s => L.trRm(s, k, a, b, id));
  function newsStop(lg) {
    const w = lg.G.w;
    if (!R || R.mode !== 'auto') return; const k = lg.G.set.nw || 'all', id0 = R.nid == null ? w.mailSeq : R.nid; R.nid = w.mailSeq; if (k === 'off') return;
    const re = k === 'all' ? /^\[트레이드\]|감독|시상식|세 은퇴$/ : /시상식/, L0 = w.mail.filter(m => m.id > id0 && !m.read && re.test(m.title || '') && !/^🧢 .*(환영|취임)/.test(m.title)); if (!L0.length) return;
    for (const m of L0) m.mg1 = 1; halt();
  }
  // 다음 경기나 멈출 일이 나올 때까지 날짜를 넘긴다 → 'game' | 'stop' | 'more' (lim일을 넘겼다 — 로딩 화면을 그리고 이어 간다)
  function advance(lg, lim) {
    const G = lg.G, w = G.w, N = lim || 420;
    for (let n = 0; n < N; n++) {
      newsStop(lg);
      if (G.out || G.end || needs(lg).length) return 'stop';
      if (R && R.halt) return 'stop';
      if (R && !R.one && R.mode === 'date' && w.date >= R.tgt) return 'stop';
      const c = lg.cur, gd = gameDate(lg);
      if (gd && gd <= w.date) {
        if (c.phase === 'post') {
          const x = M.postNext(lg); if (x && x.mine) return 'game';
          M.playPostGame(lg); withLg(lg, s => L.psNews(s)); if (c.phase === 'done') L.plgNews(w, lg, 'ks'); if (R) R.ps = 1; halt();   // 2026-12-23 (사용자 요청): 다른 구단 가을야구도 한 경기마다 멈춘다
          continue;
        }
        if (c.day && c.day % 6 === 0 && c.wkD !== c.day) { c.wkD = c.day; weekly(lg); if (R && R.halt) return 'stop'; }
        if (c.day === 0 && !c.opTold) { c.opTold = 1; L.plgNews(w, lg, 'open'); }
        return 'game';
      }
      if (c.phase === 'regDone') { regEnd(lg); continue; }
      w.date = L.addDays(w.date, 1); daily(lg);
    }
    return lim ? 'more' : 'stop';
  }
  function regEnd(lg) {
    const w = lg.G.w; if (lg.cur.mon || lg.cur.day < 60) monthEnd(lg, w.date.slice(5, 7) === '09' ? '9월' : '9~10월'); delete lg.cur.mon; L.plgNews(w, lg, 'reg'); M.leaguePostInit(lg); const s = M.leagueStandings(lg).find(x => x.id === lg.my), inn = s.rank <= 5;
    if (s.rank === 1) lg.G.champ = { t: '정규시즌 우승!', sub: `${lg.year}년 · ${lg.club.name}`, msg: `${lg.G.name} 감독과 선수들이 정규시즌 1위 트로피를 들어 올렸다!` };
    say(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: inn ? `🍂 ${s.rank}위로 가을야구 진출!` : `정규시즌 ${s.rank}위로 마감`, body: `${s.w}승 ${s.l}패${s.t ? ` ${s.t}무` : ''}\n\n${inn ? '가을야구는 승부처가 더 자주 나옵니다. 투수 운용에 신경 써 주세요.' : '올해 가을야구에는 나가지 못했습니다. 남은 포스트시즌은 다른 구단끼리 치릅니다.'}` }); vowSeason(lg, 'reg'); if (inn) ivAsk(lg, 'post', { rk: s.rank }, 1); halt();
  }
  // ---------- 캠프 (2026-12-23 사용자 요청): 감독이 갈 선수와 훈련 방향을 정한다 ----------
  //   11월 마무리캠프(젊은 선수 단체) · 12~1월 강화캠프(프로그램마다 몇 명) · 2월 스프링캠프(1군 전원 + 퓨처스 초청)
  //   lg.G.cp = { k, st: 'plan'|'on', my, id: 메일, end, ids, pr: {프로그램: [id]}, fb, fp, lv } · p.cg = 지금까지 캠프로 오른 OVR (많이 오를수록 덜 는다)
  const CP = {
    fall: { ic: '🍂', n: '마무리캠프', from: '11-03', end: '11-28', max: 24, age: 27, g: 2.2, d: '시즌이 끝난 뒤 젊은 선수들이 함께 가는 단체 캠프다. 어릴수록 많이 는다. 주전은 보통 쉬지만 데려갈 수도 있다.' },
    elite: { ic: '✈️', n: '강화캠프', from: '12-03', end: '01-20', max: 8, g: 3.6, d: '몇 명만 골라 전문 시설로 보낸다. 크게 늘 수도 있고 헛걸음할 수도 있다. 구단 예산으로 모두 8명까지다.' },
    spring: { ic: '🌴', n: '스프링캠프', from: '02-01', end: '03-05', max: 5, g: 1.3, d: '1군 선수가 모두 가는 단체 캠프다. 퓨처스 선수를 5명까지 초청할 수 있다. 훈련 방향과 강도를 정하자.' },
  };
  const CPP = { hit: ['해외 타격 아카데미', 'B', ['con', 'pow'], '컨택 · 파워'], fld: ['수비 · 주루 특별훈련', 'B', ['def', 'spd'], '수비 · 주루'], velo: ['구속 향상 센터', 'P', ['vel', 'stf'], '구속 · 구위'], pit: ['변화구 · 제구 교실', 'P', ['brk', 'ctl'], '변화구 · 제구'] };
  const CPF = { b: { con: ['정확도', ['con']], pow: ['장타', ['pow']], eye: ['선구안', ['eye']], def: ['수비', ['def', 'arm']], spd: ['주루', ['spd']] }, p: { vel: ['구속', ['vel']], stf: ['구위', ['stf']], ctl: ['제구', ['ctl']], brk: ['변화구', ['brk']], sta: ['체력', ['sta', 'men']] } };
  const CPL = { low: ['가볍게', 0.7, '덜 늘지만 선수들이 좋아한다'], mid: ['보통', 1, '무난하다'], high: ['강하게', 1.4, '더 늘지만 불만이 생기고, 지쳐서 오히려 떨어지는 선수도 나온다'] };
  const CPS = { ask: ['직접 정하기', ''], auto: ['코치진에 맡기기', ''] };
  const cpAll = lg => (lg.own || []).map(id => lg.players[id]).filter(p => p && !p.ret && !isCard(p.id));   // 보관함 선수는 자기 성장 곡선대로 자라서 빠진다
  const cpOk = (lg, k, q) => { const F = new Set(lg.farm || []), sv = new Set(k === 'elite' ? Mil.hold(lg) : []); return cpAll(lg).filter(p => !sv.has(p.id) && (k === 'fall' ? !p.foreign && p.age <= CP.fall.age : k === 'elite' ? !p.foreign && (!q || isP(p) === (CPP[q][1] === 'P')) : F.has(p.id) && !p.foreign)); };
  const cpNum = C => C.k === 'elite' ? Object.values(C.pr).reduce((a, x) => a + x.length, 0) : C.ids.length;
  function cpAuto(lg, C) {   // 코치진 추천
    const val = p => ov(p) + (26 - p.age) * 2 - (p.cg || 0) * 3, top = (A, n) => A.sort((a, b) => val(b) - val(a) || (a.id < b.id ? -1 : 1)).slice(0, n).map(p => p.id);
    if (C.k === 'elite') { const used = new Set(); for (const q in CPP) { C.pr[q] = top(cpOk(lg, 'elite', q).filter(p => !used.has(p.id) && p.age <= 29), 2); C.pr[q].forEach(id => used.add(id)); } }
    else { const reg = C.k === 'fall' ? luIds(lg) : new Set(); C.ids = top(cpOk(lg, C.k).filter(p => !reg.has(p.id)), CP[C.k].max); }
    const A = cpAll(lg).filter(p => !M.inFarm(lg, p.id)), low = (O, pit) => { const Z = A.filter(p => isP(p) === pit); return Object.keys(O).map(k => [k, Z.reduce((a, p) => a + O[k][1].reduce((s, q) => s + p.r[q], 0) / O[k][1].length, 0) / (Z.length || 1)]).sort((a, b) => a[1] - b[1])[0][0]; };
    C.fb = low(CPF.b, false); C.fp = low(CPF.p, true); C.lv = 'mid'; return C;
  }
  function cpAsk(lg, k) {
    const G = lg.G, y = lg.year, Q = CP[k], C = cpAuto(lg, { k, st: 'plan', my: lg.my, end: (k === 'elite' ? y + 1 : y) + '-' + Q.end, ids: [], pr: {} }); G.cp = C;
    if (G.set.cp === 'auto') { C.st = 'on'; if (k === 'spring') cpMood(lg, C); say(lg, { cat: '구단', from: '수석코치', title: `${Q.ic} ${Q.n} 출발`, body: `맡겨 주신 대로 코치진이 계획을 짰습니다.\n\n${cpTxt(lg, C)}` }); return; }
    const op = k === 'spring' ? `\n\n개막은 ${L.mdTxt(L.gdYmd(lg, y, 0))}입니다.` : '';
    C.id = ask(lg, { cat: '구단', from: '수석코치', title: `${Q.ic} ${Q.n} 계획을 정해 주세요`, body: `${{ fall: '젊은 선수들을 데리고 마무리캠프를 떠납니다. 누구를 데려가고 무엇을 집중해서 훈련할지 정해 주세요.', elite: '비활동 기간에 몇 명을 골라 전문 훈련을 보낼 수 있습니다. 프로그램마다 누구를 보낼지 정해 주세요.', spring: '1군 선수가 모두 스프링캠프를 떠납니다. 훈련 방향과 강도, 함께 데려갈 퓨처스 선수를 정해 주세요.' }[k]}\n\n${L.mdTxt(C.end)}에 결과를 보고드리겠습니다.${op}` }, 'camp', [['auto', '코치진 추천대로 한다']]).id;
  }
  const cpNames = (lg, ids) => ids.map(id => lg.players[id]).filter(Boolean).map(p => p.name).join(', ') || '없음';
  function cpTxt(lg, C) {
    const f = `집중 훈련: 타자 ${CPF.b[C.fb][0]} · 투수 ${CPF.p[C.fp][0]}`;
    return C.k === 'elite' ? Object.keys(CPP).map(q => `■ ${CPP[q][0]} (${CPP[q][3]})\n${cpNames(lg, C.pr[q] || [])}`).join('\n\n') : C.k === 'fall' ? `${f}\n\n■ 참가 ${C.ids.length}명\n${cpNames(lg, C.ids)}` : `${f}\n강도: ${CPL[C.lv][0]}\n\n■ 퓨처스 초청 ${C.ids.length}명\n${cpNames(lg, C.ids)}`;
  }
  function cpMood(lg, C) { const d = C.lv === 'low' ? 4 : C.lv === 'high' ? -5 : 0; if (d) for (const p of cpAll(lg)) if (!M.inFarm(lg, p.id)) setMood(lg, p.id, d); }
  function cpGo(lg) {   // 계획 확정
    const C = lg.G.cp, m = C && lg.G.w.mail.find(x => x.id === C.id); if (!C || C.st !== 'plan') return; C.st = 'on'; if (C.k === 'spring') cpMood(lg, C);
    if (m && !m.done) { m.done = 'go'; m.ans = '계획 확정'; m.read = true; m.body += `\n\n— 확정한 계획\n${cpTxt(lg, C)}`; }
  }
  function cpEnd(lg) {
    const C = lg.G.cp, Q = CP[C.k], R0 = rng(lg, `camp|${C.k}|${C.end}`), out = [], Rr = () => 0.5 + R0(); lg.G.cp = null; if (C.my !== lg.my) return;
    const F = new Set(lg.farm || []), own = new Map(cpAll(lg).map(p => [p.id, p])), J = [];
    if (C.k === 'elite') for (const q in CPP) for (const id of C.pr[q] || []) J.push([id, CPP[q][2], q]);
    else for (const id of C.k === 'spring' ? [...own.keys()].filter(x => !F.has(x) || C.ids.indexOf(x) >= 0) : C.ids) { const p = own.get(id); if (p) J.push([id, isP(p) ? CPF.p[C.fp][1] : CPF.b[C.fb][1]]); }
    for (const [id, ks] of J) {
      const p = own.get(id); if (!p) continue; const a = p.age, o = ov(p), luck = R0(), r = Object.assign({}, p.r); let g = Q.g * (a <= 21 ? 1.3 : a <= 24 ? 1.1 : a <= 27 ? 0.9 : a <= 31 ? 0.5 : 0.3) * clamp(1 - (p.cg || 0) / 5, 0, 1), tag = '';
      if (C.k === 'elite') { if (ptOf(lg)[id]) g *= 0.6; if (luck < 0.18) { g *= 1.8; tag = 'big'; } else if (luck > 0.8) { g *= 0.15; tag = 'bad'; } } else if (ptOf(lg)[id]) g *= 0.6; if (C.k === 'spring') { g *= CPL[C.lv][1]; if (C.lv === 'high' && luck < 0.12) { g = -1.2; tag = 'tired'; } }
      for (const k of ks) r[k] = Math.round(clamp(r[k] + (g < 0 ? g : g * Rr()), 20, 99) * 10) / 10;
      const q = lg.players[id] = Object.assign({}, p, { r }), o1 = ov(q); q.cg = Math.round(Math.max(0, (p.cg || 0) + S.ovrAt(r, T.simPos(p.pos)) - S.ovrAt(p.r, T.simPos(p.pos))) * 10) / 10; if (q.pot && o1 > q.pot) q.pot = o1;
      out.push({ p: q, d: o1 - o, ks: ks.map(k => [k, S.disp(r[k]) - S.disp(p.r[k])]).filter(x => x[1]), sum: ks.reduce((s, k) => s + r[k] - p.r[k], 0), tag });
    }
    out.sort((a, b) => b.sum - a.sum); const ln = x => `${x.p.name}(${pko(x.p.pos)}) ${x.ks.map(([k, d]) => `${S.LABEL[k]} ${d > 0 ? '+' : ''}${d}`).join(' · ') || '그대로'}${x.d ? ` → OVR ${ov(x.p)} (${x.d > 0 ? '+' : ''}${x.d})` : ''}`;
    const up = out.filter(x => x.sum > 0 && x.ks.length && x.tag !== 'bad'), big = out.filter(x => x.tag === 'big'), bad = out.filter(x => x.tag === 'bad'), tr = out.filter(x => x.tag === 'tired'), sec = (t, A) => A.length ? `■ ${t}\n${A.map(ln).join('\n')}` : '';
    if (!out.length) return; const best = up[0]; say(lg, { cat: '구단', from: '수석코치', title: `${Q.ic} ${Q.n} 결과${best ? ` — ${best.p.name} 가장 많이 성장` : ''}`, body: [C.k === 'elite' ? '' : `집중 훈련: 타자 ${CPF.b[C.fb][0]} · 투수 ${CPF.p[C.fp][0]}${C.k === 'spring' ? ` · 강도 ${CPL[C.lv][0]}` : ''}`, C.k === 'elite' ? [sec('기대 이상', big), sec('효과를 봤다', up.filter(x => x.tag !== 'big')), sec('별 소득이 없었다', bad)].filter(Boolean).join('\n\n') : sec(`많이 는 선수 (참가 ${out.length}명)`, up.slice(0, 10)), sec('지쳐서 돌아온 선수', tr.slice(0, 8))].filter(Boolean).join('\n\n') });
  }
  function cpDaily(lg, md) {
    const G = lg.G, c = lg.cur, d = G.w.date; if (G.cp && G.cp.st === 'on' && d >= G.cp.end) cpEnd(lg);
    if (G.out || G.end) return; if (G.cp && G.cp.st === 'plan' && !needs(lg).some(m => m.id === G.cp.id)) G.cp = null; if (G.cp) return;
    if (c.phase === 'reg' && c.day === 0 && md === CP.spring.from) return cpAsk(lg, 'spring');
    if (c.phase !== 'done' || !c.mgEnd || +d.slice(0, 4) !== lg.year) return; const D = c.cpD || (c.cpD = {});
    if (!D.fall && md >= CP.fall.from && md < '11-15') { D.fall = 1; cpAsk(lg, 'fall'); } else if (!D.elite && md >= CP.elite.from && md < '12-20') { D.elite = 1; cpAsk(lg, 'elite'); }
  }
  function cpClick(lg, k, v) {
    const C = lg.G.cp; if (k === 'open') { if (C && C.st === 'plan') { V.page = 'camp'; V.cq = 'hit'; } return; } if (!C || C.st !== 'plan') { V.page = null; return; }
    const Q = CP[C.k], tog = A => { const i = A.indexOf(v); if (i >= 0) A.splice(i, 1); else if (cpNum(C) >= Q.max) X.msg = `${Q.max}명까지만 보낼 수 있다. 다른 선수를 먼저 빼자`; else A.push(v); };
    if (k === 'fb' && CPF.b[v]) C.fb = v; else if (k === 'fp' && CPF.p[v]) C.fp = v; else if (k === 'lv' && CPL[v]) C.lv = v; else if (k === 'q' && CPP[v]) V.cq = v;
    else if (k === 'auto') { const f = [C.fb, C.fp, C.lv]; cpAuto(lg, C); [C.fb, C.fp, C.lv] = f; } else if (k === 'none') { if (C.k === 'elite') for (const q in C.pr) C.pr[q] = []; else C.ids = []; }
    else if (k === 'p') { if (C.k === 'elite') { const q = V.cq || 'hit'; for (const o in C.pr) if (o !== q) C.pr[o] = C.pr[o].filter(x => x !== v); tog(C.pr[q] || (C.pr[q] = [])); } else tog(C.ids); }
    else if (k === 'ok') { cpGo(lg); V.page = 'art'; V.art = C.id; }
  }
  function vCamp(lg) {
    const C = lg.G.cp; if (!C || C.st !== 'plan') { V.page = null; return vHome(lg); } const Q = CP[C.k], q = V.cq && CPP[V.cq] ? V.cq : 'hit', el = C.k === 'elite', sel = new Set(el ? C.pr[q] || [] : C.ids), at = {}; if (el) for (const o in C.pr) for (const id of C.pr[o]) at[id] = o;
    const sg = (k, O, on) => `<div class="seg wrap">${Object.entries(O).map(([v, [t]]) => `<button class="${on === v ? 'on' : ''}" data-act="m-cp" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div>`;
    const A = cpOk(lg, C.k, el ? q : null).sort((a, b) => sel.has(b.id) - sel.has(a.id) || a.age - b.age || ov(b) - ov(a)), row = p => `<button class="btn m-cpr${sel.has(p.id) ? ' on' : ''}" data-act="m-cp" data-k="p" data-v="${esc(p.id)}">${fc(p.id, lg.club.color)}<span><b>${esc(p.name)}</b><span class="tiny muted"> ${esc(pko(p.pos))} · ${kage(p)}세 · OVR ${ov(p)}${M.inFarm(lg, p.id) ? ' · 퓨처스' : ''}${at[p.id] && at[p.id] !== q ? ` · ${CPP[at[p.id]][0]}` : ''}${(p.cg || 0) >= 4 ? ' · 캠프로는 더 늘기 어렵다' : ''}</span></span><i>${sel.has(p.id) ? '✓' : '+'}</i></button>`;
    const grp = (t, Z) => Z.length ? `<h4 class="x-h4">${t} <span class="tiny muted">${Z.length}명</span></h4><div class="m-cpl">${Z.map(row).join('')}</div>` : '';
    return `<div class="l-top"><button class="l-back" data-act="m-art" data-v="${C.id}">‹ 메일로</button><span class="spacer"></span></div><div class="panel"><h2 style="margin-top:0">${Q.ic} ${lg.year} ${Q.n}</h2><div class="small">${Q.d}</div><div class="tiny muted" style="margin-top:4px">${L.mdTxt(C.end)}에 결과가 메일로 온다. 보관함 선수는 따로 훈련한다.</div></div>
      ${el ? `<div class="panel"><h3>프로그램</h3><div class="m-clubs">${Object.keys(CPP).map(o => `<button class="btn ${o === q ? 'on' : ''}" data-act="m-cp" data-k="q" data-v="${o}" style="--team:${lg.club.color}">${CPP[o][0]}<div class="tiny muted">${CPP[o][1] === 'P' ? '투수' : '타자'} · ${CPP[o][3]} · ${(C.pr[o] || []).length}명</div></button>`).join('')}</div></div>` : `<div class="panel"><h3>집중 훈련</h3><div class="tiny muted" style="margin-bottom:4px">타자</div>${sg('fb', CPF.b, C.fb)}<div class="tiny muted" style="margin:10px 0 4px">투수</div>${sg('fp', CPF.p, C.fp)}</div>`}
      ${C.k === 'spring' ? `<div class="panel"><h3>훈련 강도</h3>${sg('lv', CPL, C.lv)}<div class="tiny muted" style="margin-top:6px">${CPL[C.lv][2]}.</div></div>` : ''}
      <div class="panel"><div class="row" style="align-items:center;gap:6px"><h3 style="margin:0">${el ? CPP[q][0] : C.k === 'spring' ? '퓨처스 초청' : '참가 선수'}</h3><span class="l-chip">${cpNum(C)}/${Q.max}명</span><span class="spacer"></span><button class="btn small" data-act="m-cp" data-k="auto">추천</button><button class="btn small ghost" data-act="m-cp" data-k="none">비우기</button></div>
        ${el ? grp(CPP[q][1] === 'P' ? '투수' : '타자', A) : grp('타자', A.filter(p => !isP(p))) + grp('투수', A.filter(isP))}${A.length ? '' : '<div class="small muted">보낼 수 있는 선수가 없다.</div>'}</div>
      <button class="btn go block m-cpok" data-act="m-cp" data-k="ok">${Q.ic} 이 계획으로 확정 (${C.k === 'spring' ? `1군 전원 + ${cpNum(C)}명` : `${cpNum(C)}명`})</button>`;
  }
  const svPage = lg => { const h = Mil.vPlan(lg); if (h == null) { V.page = null; return vHome(lg); } return h; };
  const cpCard = lg => { const C = lg.G.cp; return !C || C.st !== 'on' ? '' : `<div class="panel small">${CP[C.k].ic} <b>${CP[C.k].n}</b> 진행 중 · ${C.k === 'spring' ? `1군 전원 + 퓨처스 ${cpNum(C)}명` : `${cpNum(C)}명`} · ${L.mdTxt(C.end)}에 결과 보고</div>`; };
  function daily(lg) {
    const G = lg.G, w = G.w, c = lg.cur, md = w.date.slice(5), y = lg.year, my0 = lg.my;
    L.svDaily(w, lg); holdDaily(lg); uniq(lg); ptDaily(lg, md); flowDaily(lg); week(lg); Mil.daily(lg); Sct.daily(lg); Itl.daily(lg); cpDaily(lg, md); L.mailOld(w); monDaily(lg); asDay(lg); scDaily(lg); fmDaily(lg); toffDaily(lg);
    if (md === '09-17') draft(lg);
    reqDaily(lg); mktMail(lg, md); trDue(lg); xDaily(lg);
    if (c.phase === 'reg' && c.day > 0) L.plgMg(w, lg, s => { const ph = s.phase; s.phase = 'pro'; try { L.foDaily(s, my0); } finally { s.phase = ph; } });
    for (const r of lg.G.req) if (r.k === 'trade' && r.rm && r.rm <= w.date) { delete r.rm; if (r.id) trRm(lg, 'trsell', lg.my, lg.my, r.id); else L.rmMail(w, 'trme', { A: tn(lg, lg.my), P: pko(r.pos) }); }
    if (c.phase === 'done' && c.mgEnd && ['10-20', '11-18', '11-26', '12-05', '12-15'].indexOf(md) >= 0) { if (w.ait) w.ait.n = Math.min(w.ait.n, 3); trPlan(lg, true); }

    if (c.phase === 'reg' && c.day === 0 && w.date === L.addDays(L.gdYmd(lg, y, 0), -1)) { say(lg, { cat: '구단', from: '수석코치', title: '⚾ 내일이 개막입니다', body: `개막 상대: ${tn(lg, (M.nextOpp(lg) || {}).opp)}\n라인업을 마지막으로 확인해 주세요.` }); ivAsk(lg, 'open', {}, 1); halt(); }
    ivPre(lg);
    if (c.phase === 'reg' && G.foW && md >= '01-05') { if (G.foW.y === lg.year && !G.out && !G.end) { if (!G.foN) foAsk(lg); } else delete G.foW; }
    if (c.phase !== 'done') return;
    if (!c.mgEnd) { c.mgEnd = 1; seasonEnd(lg); if (!G.out) mktNote(lg, '🔔 트레이드 시장이 열렸습니다', `포스트시즌이 끝나 오늘부터 내년 7월 31일까지 구단끼리 선수를 바꿀 수 있습니다.\n\n■ 앞으로 일정\n· 11월 8일 FA 시장 개장\n· 1월 외국인 선수 재계약(3월 10일까지)과 교체 시작\n\n보강하고 싶은 자리가 있으면 [구단]에서 요청해 주세요.`, 1); return; }
    if (+w.date.slice(0, 4) > y) { roll(lg); return; }
    if (!c.faTold && md >= '11-08') { c.faTold = 1; openFa(lg); return; }
    if (w.lfa && w.lfa.y === String(y)) {
      L.lfaRm(w, lg);
      for (let g = 0; g < 40; g++) {
        if (L.lfaRmNow(w) && w.lfa.rm[0].d <= w.date) { L.lfaRumor(w, lg); continue; }
        if (w.lfa.q && w.lfa.q.length && w.lfa.q[0].d <= w.date) { faOne(lg); continue; }
        break;
      }
      if (w.lfa.n && !(w.lfa.q || []).length && !c.faEnd) { c.faEnd = 1; faEnd(lg); }
    }
    if (!c.awTold && md >= '11-25') { c.awTold = 1; L.plgNews(w, lg, 'aw'); awMail(lg); awShow(lg); }

    if (!c.vetTold && md >= '12-01') { c.vetTold = 1; vetMail(lg); }
    if (!c.ctrTold && md >= '12-02' && md < '12-28' && !G.out && !G.end) { c.ctrTold = 1; ctrAsk(lg); }
  }
  // ---------- 계약이 끝나는 선수 (2026-12-24 사용자 요청): 12월에 재계약할지 내보낼지 감독이 정한다 ----------
  //   lg.G.ct = { 선수 id: [첫해, 끝해, 연봉(만원), 이름] } · lg.G.ctr = { y, by: { id: 0 내보낸다 | 1~3년 } }
  const CTR = { cut: 5 };
  const ctOf = (lg, p) => L.ctAny(lg.G.w, lg, p.id);
  function ctrList(lg) {
    const fo = faOpenIds(lg), y = lg.year, fa = new Set(((lg.G.w.lfa || {}).who || []).filter(x => String(lg.G.w.lfa.y) === String(y)).map(x => x.id)); return lg.own.concat(Object.keys(lg.cards)).map(id => who(lg, id)).filter(p => p && !p.foreign && !p.filler && !p.ret && !fo.has(p.id) && !fa.has(p.id)).map(p => [p, ctOf(lg, p)]).filter(([, c]) => c && c.y1 != null && (c.due != null ? c.due : c.y1) <= y).sort((a, b) => ov(b[0]) - ov(a[0]) || (a[0].id < b[0].id ? -1 : 1));
  }
  function ctrRec(lg, A) {   // 운영팀 추천
    const by = {}; for (const [p] of A) { const a = kage(p); by[p.id] = a >= 35 ? 1 : a >= 30 || ov(p) < 60 ? 2 : 3; if (by[p.id] === 2 && ov(p) < 60) by[p.id] = 1; }
    let n = 0; for (const [p] of A.slice().reverse()) { if (n >= 3) break; if (lg.cards[p.id] || kage(p) < 27 || ov(p) >= 58 || !ctrCan(lg, by, p) || potOf(p) >= 68) continue; by[p.id] = 0; n++; } return by;
  }
  const ctrCan = (lg, by, p) => { if (lg.cards[p.id]) return false; const off = Object.keys(by).filter(id => by[id] === 0 && id !== p.id); return off.length < CTR.cut && cntPos(lg, pk(p.pos)) - off.filter(id => who(lg, id) && pk(who(lg, id).pos) === pk(p.pos)).length > (NEED[pk(p.pos)] || 1) + 1; };
  function ctrAsk(lg) {
    const A = ctrList(lg); if (!A.length) return; const by = ctrRec(lg, A), cut = A.filter(([p]) => by[p.id] === 0); lg.G.ctr = { y: lg.year, by };
    ask(lg, { cat: '구단', from: '운영팀', title: `📝 올해로 계약이 끝나는 선수 ${A.length}명`, body: `재계약할지, 몇 년으로 할지, 내보낼지 정해 주세요. 운영팀 추천에 맡기셔도 됩니다.\n\n■ 계약이 끝나는 선수\n${A.slice(0, 12).map(([p]) => `${nm(p)} ${kage(p)}세`).join('\n')}${A.length > 12 ? `\n그 밖에 ${A.length - 12}명` : ''}\n\n■ 운영팀 추천\n${cut.length ? `${cut.map(([p]) => p.name).join(', ')} 선수는 내보내고 나머지는 모두 재계약` : '모두 재계약'}` }, 'ctr', [['auto', '운영팀 추천대로 한다']]);
  }
  function ctrGo(lg, by) {   // 정한 대로 마무리 → 결과 글
    const A = ctrList(lg), y = lg.year, CT = lg.G.ct || (lg.G.ct = {}), ok = [], cut = []; for (const [p, c] of A) { const n = by[p.id] == null ? 1 : by[p.id]; if (n === 0 && !lg.cards[p.id]) { cut.push(p); continue; } CT[p.id] = [y + 1, y + (n || 1), c.aav, '재계약']; ok.push([p, n || 1, c.aav]); setMood(lg, p.id, n >= 3 ? 4 : n === 2 ? 2 : 0); }
    const P = lg.players, C = new Set(cut.map(p => p.id)), to = []; if (cut.length) {
      const H = withLg(lg, s => L.tmHoles(s, lg)), me = team(lg, lg.my); me.roster = lg.own.filter(id => !C.has(id)); lg.farm = (lg.farm || []).filter(id => !C.has(id));
      for (const p of cut) { delete lg.G.mor[p.id]; delete CT[p.id]; const u = rng(lg, `ctrx|${y}|${p.id}`)(), t = lg.teams.filter(x => x.id !== lg.my && x.fr).sort((a, b) => ((H[b.id] || {})[pk(p.pos)] || 0) - ((H[a.id] || {})[pk(p.pos)] || 0))[0]; if (t && kage(p) <= 33 && u < clamp((ov(p) - 52) * 0.08, 0.1, 0.8)) { t.fr.push(p.id); to.push([p, t.id]); } else { p.ret = y; p.cut = 1; } }
      fixOwn(lg);
    }
    const g = n => ok.filter(x => x[1] === n), ln = n => g(n).length ? `■ ${n}년 재계약 (${g(n).length}명)\n${g(n).map(x => `${x[0].name} — 연봉 ${L.wonTxt(x[2])}`).join('\n')}` : ''; delete lg.G.ctr;
    return [ln(3), ln(2), ln(1), cut.length ? `■ 내보낸 선수 (${cut.length}명)\n${cut.map(p => { const t = to.find(x => x[0] === p); return `${nm(p)}${t ? ` — ${tn(lg, t[1])}와 계약` : ''}`; }).join('\n')}` : ''].filter(Boolean).join('\n\n');
  }
  function ctrClick(lg, k, v, o) {
    const G = lg.G, m = needs(lg).find(x => x.mk === 'ctr'); if (!m) { V.page = null; return; } if (!G.ctr) G.ctr = { y: lg.year, by: ctrRec(lg, ctrList(lg)) }; const by = G.ctr.by;
    if (k === 'open') { V.page = 'ctr'; return; } if (k === 'rec') { G.ctr.by = ctrRec(lg, ctrList(lg)); return; }
    if (k === 'set') { const p = who(lg, v); if (!p) return; if (+o === 0 && !ctrCan(lg, by, p)) { X.msg = lg.cards[v] ? '보관함 선수는 내보낼 수 없다' : Object.keys(by).filter(id => by[id] === 0).length >= CTR.cut ? `한 해에 ${CTR.cut}명까지만 내보낼 수 있다` : `${pko(p.pos)} 자리가 모자라 내보낼 수 없다`; return; } by[v] = +o; return; }
    if (k === 'ok') { m.done = 'pick'; m.ans = '직접 정했다'; m.read = true; m.body += `\n\n— 결과 —\n${ctrGo(lg, by)}`; V.page = 'art'; V.art = m.id; }
  }
  function vCtr(lg) {
    const m = needs(lg).find(x => x.mk === 'ctr'); if (!m) { V.page = null; return vHome(lg); } if (!lg.G.ctr) lg.G.ctr = { y: lg.year, by: ctrRec(lg, ctrList(lg)) }; const by = lg.G.ctr.by, A = ctrList(lg), n0 = A.filter(([p]) => by[p.id] === 0).length;
    return `<div class="l-top"><button class="l-back" data-act="m-art" data-v="${m.id}">‹ 메일로</button><b class="l-brand">재계약 정하기</b><span class="spacer"></span><span class="tiny muted">${A.length}명</span></div><div class="panel small">올해로 계약이 끝나는 선수들이다. 이름을 누르면 능력치와 기록을 볼 수 있다. 길게 계약할수록 선수가 좋아한다. 재계약 기간이 남아도 등록 연수를 채우면 FA로 나갈 수 있다. 내보내기는 한 해 ${CTR.cut}명까지다 (지금 ${n0}명).<button class="btn small block" data-act="m-ctr" data-k="rec" style="margin-top:8px">운영팀 추천으로 되돌리기</button></div>
      <div class="panel">${A.map(([p, c]) => { const s = (lg.cur.stats || {})[p.id], b = by[p.id] == null ? 1 : by[p.id]; return `<div class="m-ctr"><div><b class="l-pn" data-act="m-l-pl" data-v="${esc(p.id)}">${esc(p.name)}</b> <span class="tiny muted">${esc(pko(p.pos))} · ${kage(p)}세 · OVR ${ov(p)} · ${M.inFarm(lg, p.id) ? '퓨처스' : '1군'}</span><div class="tiny muted">${esc(c.kind)} · 연봉 ${L.wonTxt(c.aav)}${c.fa ? ` · ${esc(c.fa)}` : ''}${s && (s.b.PA || s.p.outs) ? ` · ${esc(L.statLine(s))}` : ''}</div></div><div class="seg">${[[1, '1년'], [2, '2년'], [3, '3년'], [0, '방출']].map(([v, t]) => `<button class="${b === v ? 'on' : ''}" data-act="m-ctr" data-k="set" data-v="${esc(p.id)}" data-o="${v}">${t}</button>`).join('')}</div></div>`; }).join('')}</div>
      <button class="btn go block" data-act="m-ctr" data-k="ok">이대로 확정</button>`;
  }
  // ---------- 이적 일정 소식 (2026-12-23 사용자 요청): 열릴 때 · 마감 일주일 전 · 마감. go = 자동 진행을 멈추고 보여 줄 소식 ----------
  function mktNote(lg, title, body, go) { const m = say(lg, { cat: '구단', from: '운영팀', title, body }); if (!go) return; m.go = 'club'; if (R && R.mode === 'auto' && (lg.G.set.nw || 'all') === 'all') { m.mg1 = 1; halt(); } }
  function mktMail(lg, md) {
    if (lg.cur.phase !== 'reg' || lg.G.out || lg.G.end) return;
    if (md === '02-05') { const A = faNext(lg)[0]; if (A.length) mktNote(lg, `📅 올겨울 FA가 될 수 있는 우리 선수 ${A.length}명`, `올 시즌 등록 일수를 채우면 FA 자격을 얻습니다.\n\n${A.map(p => `${nm(p)} · ${L.kAge(p.age)}세`).join('\n')}\n\n꼭 잡고 싶은 선수가 있으면 시즌이 끝나기 전에 선수 창에서 다년계약을 건의해 주세요.`); }
    if (md === '01-06') mktNote(lg, '🔔 외국인 선수 교체가 시작됐습니다', '오늘부터 8월 15일까지 외국인 · 아시아쿼터 선수를 바꿀 수 있습니다. 트레이드도 7월 31일까지 계속됩니다.\n\n바꾸고 싶은 선수가 있으면 [구단]에서 요청해 주세요.', 1);
    else if (md === '07-24') mktNote(lg, '🔔 트레이드 마감이 일주일 남았습니다', '7월 31일이 지나면 포스트시즌이 끝날 때까지 트레이드를 할 수 없습니다.\n\n구단이 후보를 찾는 데 며칠 걸리니, 보강할 자리가 있으면 지금 [구단]에서 요청해 주세요.', 1);
    else if (md === '08-01') mktNote(lg, '🔒 트레이드 시장이 닫혔습니다', '올해 트레이드는 끝났습니다. 포스트시즌이 끝난 다음 날 다시 열립니다.\n\n외국인 · 아시아쿼터 선수 교체는 8월 15일까지 할 수 있습니다.');
    else if (md === '08-08') mktNote(lg, '🔔 외국인 선수 교체 마감이 일주일 남았습니다', '8월 15일이 지나면 올해는 외국인 · 아시아쿼터 선수를 바꿀 수 없습니다.\n\n바꿀 선수가 있으면 지금 [구단]에서 요청해 주세요.', 1);
    else if (md === '08-16') mktNote(lg, '🔒 외국인 선수 교체가 마감됐습니다', '올해는 지금 있는 외국인 · 아시아쿼터 선수로 끝까지 갑니다. 1월에 다시 바꿀 수 있습니다.');
    else if (md === '09-10') mktNote(lg, '🔔 신인 드래프트가 일주일 남았습니다', `9월 17일에 열립니다.\n\n${lg.G.drPos ? `지금 요청해 둔 자리는 ${pko(lg.G.drPos)}입니다. 바꾸려면 [구단]에서 다시 골라 주세요.` : '1라운드에서 뽑고 싶은 자리가 있으면 [구단]에서 미리 말해 주세요.'}`, 1);
  }
  function faEnd(lg) {
    const A = lg.G.w.lfa, L0 = A.rows || [], S0 = A.stay || [], one = x => `${x.name}(${pko(x.pos)}, OVR ${x.ovr})`, f = (t, X0) => X0.length ? `${t}: ${X0.map(one).join(', ')}` : '';
    const T0 = [f('영입', L0.filter(x => x.to === lg.my && x.from !== lg.my)), f('떠난 선수', L0.filter(x => x.from === lg.my && x.to !== lg.my)), f('잔류', S0.filter(x => x.from === lg.my))].filter(Boolean);
    mktNote(lg, `🔒 ${lg.year} FA 시장이 마감됐습니다`, `시장에 나온 ${A.n}명이 모두 계약했습니다. 팀을 옮긴 선수는 ${L0.length}명입니다.\n\n■ 우리 구단\n${T0.join('\n') || '들어오거나 나간 선수가 없습니다.'}\n\n트레이드는 내년 7월 31일까지 계속할 수 있습니다.`);
  }
  // 아직 계약하지 않은 FA 선수는 트레이드할 수 없다
  const faOpenIds = lg => { const A = lg.G.w.lfa; return new Set((A && A.y === String(lg.year) ? (A.q || []).map(e => e.id) : []).concat(Mil.hold(lg))); };   // 곧 입대할 선수도 트레이드에서 뺀다
  const myWho = (lg, e) => e && e.team === lg.my;
  function awMail(lg) {
    const A = lg.cur.awards; if (!A) return; const L0 = []; for (const [k, t] of [['mvp', 'MVP'], ['roy', '신인왕'], ['poy', '올해의 투수']]) if (myWho(lg, A[k])) L0.push(`${t}: ${A[k].name}`);
    for (const k in A.titles || {}) if (myWho(lg, A.titles[k])) L0.push(`${k}: ${A.titles[k].name}`); for (const p in A.gg || {}) for (const e of A.gg[p] || []) if (myWho(lg, e)) L0.push(`골든글러브 ${pko(p)}: ${e.name}`);
    if (L0.length) say(lg, { cat: '시상', from: 'KBO', title: `🏅 우리 선수 ${L0.length}개 부문 수상`, body: L0.join('\n') });
  }
  // ---------- 행사 구경 (사용자 요청): 신인 드래프트 지명식 · KBO 시상식을 하나씩 본다 ----------
  //   lg.G.hall = { k: 'dr'|'aw', y, id: 메일, rows } · rows: dr [라운드, 전체 순번, 구단, 선수 id, 이름, 자리, OVR] · aw [분류, 부문, 이름, 구단 이름, 기록, 구단 id]
  //   보기 전에는 메일에 결과를 쓰지 않는다 (m.hid = 다 본 뒤의 제목·글)
  function hallMail(lg, k, m, rows, hid) { if (k === 'dr') hallDone(lg); const x = say(lg, m); x.mg1 = 1; x.hall = k; x.hid = hid; lg.G.hall = { k, y: lg.year, id: x.id, rows }; if ((lg.G.set.nw || 'all') === 'off') hallDone(lg); else if (R && R.mode === 'auto') halt(); }   // 시리즈·날짜 진행은 멈추지 않지만, 결과를 숨겨 둔 초대 메일이 남는다
  function hallDone(lg) { const H = lg.G.hall, m = H && lg.G.w.mail.find(x => x.id === H.id); if (m && m.hid) { m.title = m.hid[0]; m.body = m.hid[1]; delete m.hid; for (const x of lg.G.w.mail) if (x.spoil === 'hall') delete x.spoil; } }
  function awShow(lg) {
    const A = lg.cur.awards, w = lg.G.w; if (!A) return; hallDone(lg); const rows = L.awRows(w, lg, A), m = w.mail.concat(w.cand).find(x => /KBO 시상식 — MVP/.test(x.title || '') && x.date === w.date), t = m ? [m.title, m.body] : ['🏆 KBO 시상식 결과', ''];
    if (m) { w.mail = w.mail.filter(x => x !== m); w.cand = w.cand.filter(x => x !== m); } const mine = w.mail.find(x => x.date === w.date && /^🏅 우리 선수/.test(x.title)); if (mine) { mine.spoil = 'hall'; mine.id = ++w.mailSeq; }
    hallMail(lg, 'aw', { cat: '시상', from: 'KBO', title: `🏆 ${lg.year} KBO 시상식에 초대합니다`, body: `${lg.G.name} 감독님, ${lg.year} KBO 시상식에 초대합니다. ${lg.club.name} 자리를 마련해 두었습니다.\n\n타이틀 · 골든글러브 · 신인왕 · 올해의 투수상 · MVP 순서로 발표합니다. 참석해서 하나씩 볼 수도 있고, 결과만 바로 볼 수도 있습니다.` }, rows, t);
  }
  const HL_T = { t: null };
  const hallStop = () => { clearTimeout(HL_T.t); HL_T.t = null; };
  function hallAuto() {
    hallStop(); const step = () => {
      HL_T.t = null; const lg = load(), H = lg && lg.G.hall; if (!H || V.page !== 'hall' || GG().App.view !== 'x-league') return; if (GG().$modal.querySelector('.l-psheet')) { HL_T.t = setTimeout(step, 400); return; }
      const aw = H.k === 'aw'; if (aw && !V.hq) { if (V.hn >= H.rows.length) { hallDone(lg); save(true); hallPaint(lg); return; } V.hq = 1; HL_T.t = setTimeout(step, H.rows[V.hn][0] ? 250 : 700); hallPaint(lg); return; }
      V.hq = 0; V.hn = Math.min(H.rows.length, V.hn + 1); const r = H.rows[V.hn - 1], mine = r && r[aw ? 5 : 2] === lg.my; if (aw && mine && !r[0]) { V.hb = 1; hallPaint(lg); return; }   // 우리 선수가 신인왕·투수상·MVP: 큰 화면으로 축하하고, 누르면 이어진다
        if (V.hn >= H.rows.length && !aw) { hallDone(lg); save(true); } else HL_T.t = setTimeout(step, aw ? (!r[0] ? 1200 : mine ? 900 : 420) : mine ? 1200 : 260); hallPaint(lg);
    };
    HL_T.t = setTimeout(step, 400);
  }
  function hallPaint(lg) {   // 화면을 통째로 다시 그리지 않는다 (스크롤이 튀지 않게)
    const a = document.getElementById('m-hall'); if (!a) { GG().render(); return; } const b0 = a.querySelector('.l-drlist'), bot = !b0 || b0.scrollHeight - b0.scrollTop - b0.clientHeight < 40, top = b0 ? b0.scrollTop : 0; a.innerHTML = fixTxt(hallBody(lg)); link(a); const b = a.querySelector('.l-drlist'); if (b) b.scrollTop = bot ? b.scrollHeight : top;
  }
  function hallBody(lg) {
    const H = lg.G.hall, aw = H.k === 'aw', A = H.rows, n = Math.min(A.length, V.hn || 0), done = n >= A.length && !V.hq, nx = A[n], q = aw && V.hq ? nx : null, r = n ? A[n - 1] : null, tc = id => (team(lg, id) || {}).color || '#3d4a5c', px = (k, c, col) => window.Life && Life.px ? Life.px(k, c, col) : '', nth = x => (x[1] - 1) % lg.teams.length + 1, mine = A.slice(0, n).filter(x => x[aw ? 5 : 2] === lg.my);
    const row = x => aw ? `<div class="l-awc-row${x[5] === lg.my ? ' me' : ''}${x[0] ? '' : ' big'}"><span class="cat">${esc(x[0] ? `${x[0]} · ${x[1]}` : x[1])}</span><b>${esc(x[2])}</b><span class="tiny muted">${esc(x[3])}</span><span class="small">${esc(x[4] || '')}</span></div>` : `<div class="l-draft-row${x[2] === lg.my ? ' me' : ''}"><span class="pk">${x[0]}R ${x[1]}</span><span class="tm">${esc(tn(lg, x[2]))}</span><span><b class="l-pn" data-act="m-l-pl" data-v="${esc(x[3])}">${esc(x[4])}</b> <span class="tiny muted">${esc(pko(x[5]))} · OVR ${x[6]}</span></span></div>`;
    const card = q ? `<div class="l-drcard l-awq" style="--tc:#6b4a12"><div class="no">${esc(q[0] || '오늘의 주인공')}</div><div class="nm">${esc(q[1])}</div><div class="sc">수상자는…</div></div>` : !r ? `<div class="l-drcard" style="--tc:${aw ? '#6b4a12' : '#1f3a68'}"><div class="nm">잠시 뒤 시작합니다</div><div class="sc">${aw ? '타이틀 · 골든글러브 · 신인왕 · 투수상 · MVP' : `${lg.teams.length}개 구단 · ${A[A.length - 1][0]}라운드`}</div></div>`
      : aw ? `<div class="l-drcard l-whoosh${r[0] ? '' : ' gold'}" style="--tc:${tc(r[5])}"><div class="no">🏆 ${esc(r[0] ? `${r[0]} ${r[1]}` : r[1])}</div><div class="nm">${esc(r[2])}</div><div class="tm">${esc(r[3])}</div><div class="sc">${esc(r[4] || '')}</div></div>` : `<div class="l-drcard l-whoosh" style="--tc:${tc(r[2])}"><div class="no">${r[0]}라운드 ${nth(r)}번 <span>전체 ${r[1]}순위</span></div><div class="tm">${esc(tn(lg, r[2]))}</div><div class="nm" data-act="m-l-pl" data-v="${esc(r[3])}">${esc(r[4])}</div><div class="sc">${esc(pko(r[5]))} · OVR ${r[6]} · 누르면 능력치</div></div>`;
    const cap = mine.length ? aw ? `🏆 우리 선수: ${mine.slice(-3).map(x => x[2]).join(', ')}` : `✅ 우리 지명: ${mine.slice(-3).map(x => `${x[0]}R ${x[4]}`).join(', ')}` : aw ? '우리 구단 자리 — 무대를 지켜보고 있다' : '우리 구단 자리 — 차례를 기다리고 있다';
    const big = aw && V.hb && r ? `<div class="l-mypick" style="--tc:${tc(r[5])}"><div class="hof-confetti">${Array.from({ length: 36 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-duration:${2.2 + (i % 5) * 0.4}s;animation-delay:${((i % 12) * 0.13).toFixed(2)}s;background:${['#facc15', '#ef4444', '#3b82f6', '#22c55e', '#ffffff'][i % 5]}"></i>`).join('')}</div><div class="l-mp-in"><div class="t1">🏆 ${esc(r[1])}</div><div class="t2">${H.y} KBO 시상식</div><div class="t3">${esc(r[2])}</div><div class="t4">우리 선수가 받았습니다!</div><div class="t5">${esc(r[3])}${r[4] ? ` · ${esc(r[4])}` : ''}</div><button class="btn go" data-act="m-hall" data-v="big">축하해 주기 👏</button></div></div>` : '';
    return `${big}${done ? '' : `<div class="l-drhall${aw ? ' l-awhall' : ''}">${px(aw ? 'award' : 'draft', 'l-drbg')}<div class="l-drscr"><div class="hd">${aw ? `${esc((q || r || ['KBO 시상식'])[0] || 'KBO 시상식')} · ${n}/${A.length}` : `${r ? r[0] : 1}라운드 · ${n}/${A.length}명`}</div>${card}</div></div>
      <div class="l-drseat">${px('drtable', 'l-drbg', lg.club.color)}<div class="cap">${esc(cap)}</div></div>${!aw && nx ? `<div class="l-drnext small">다음 순서: <b>${esc(tn(lg, nx[2]))}</b> (${nx[0]}라운드 ${nth(nx)}번)</div>` : ''}`}
      ${done && mine.length ? `<div class="l-resbox"><b>${aw ? '우리 선수 수상' : '우리 구단 지명'}</b><div class="small">${mine.map(x => `<span class="l-chip">${esc(aw ? `${x[1]} ${x[2]}` : `${x[0]}라운드 ${x[4]} (${pko(x[5])})`)}</span>`).join(' ')}</div></div>` : ''}
      <div class="l-drlist"${done ? ' style="max-height:none"' : ''}>${A.slice(0, n).map(row).join('')}</div>
      ${done ? '' : `<div class="row" style="gap:6px;margin-top:10px;flex-wrap:wrap">${HL_T.t ? '<button class="btn small" data-act="m-hall" data-v="stop">⏸ 잠깐 멈추기</button>' : '<button class="btn small go" data-act="m-hall" data-v="go">▶ 이어 보기</button>'}<button class="btn small" data-act="m-hall" data-v="nx">${aw ? '다음 순서로' : '다음 라운드까지'}</button><button class="btn small" data-act="m-hall" data-v="my">${aw ? '우리 선수까지' : '우리 차례까지'}</button><button class="btn small" data-act="m-hall" data-v="all">결과만 보기</button></div>`}`;
  }
  const vHall = lg => { const H = lg.G.hall; if (!H) { V.page = null; return vHome(lg); } return `<div class="l-top"><button class="l-back" data-act="m-hall" data-v="x">‹ 소식으로</button><span class="spacer"></span></div><div class="panel${H.k === 'aw' ? ' l-awc' : ''}"><h3 style="margin:0">${H.k === 'aw' ? '🏆' : '📣'} ${H.y} ${H.k === 'aw' ? 'KBO 시상식' : 'KBO 신인 드래프트'}</h3><div id="m-hall">${hallBody(lg)}</div></div>`; };
  function hallClick(lg, v) {
    const H = lg.G.hall; if (!H) return; const A = H.rows, c = H.k === 'aw' ? 5 : 2, go = () => { V.page = 'hall'; GG().render(); }; hallStop();
    if (v === 'big') { V.hb = 0; if (V.hn >= A.length) { hallDone(lg); save(true); } else hallAuto(); hallPaint(lg); return; } V.hb = 0;
    if (v === 'live') { V.hn = 0; V.hq = 0; V.page = 'hall'; hallAuto(); GG().render(); window.scrollTo(0, 0); return; }
    if (v === 'res') { V.hn = A.length; V.hq = 0; hallDone(lg); save(true); go(); window.scrollTo(0, 0); return; }
    if (v === 'x') { V.page = 'art'; V.art = H.id; V.hq = 0; if (V.hn >= A.length) hallDone(lg); save(true); GG().render(); window.scrollTo(0, 0); return; }
    V.hq = 0; if (v === 'all') V.hn = A.length; else if (v === 'nx') { const g = (A[V.hn] || [])[0]; let k = V.hn; while (k < A.length && A[k][0] === g) k++; V.hn = k; } else if (v === 'my') { let k = V.hn; while (k < A.length && A[k][c] !== lg.my) k++; V.hn = Math.min(A.length, k + 1); const r = A[V.hn - 1]; if (H.k === 'aw' && r && !r[0] && r[c] === lg.my) V.hb = 1; }
    if (V.hn >= A.length) { hallDone(lg); save(true); } else if (v === 'go') hallAuto(); hallPaint(lg);
  }
  // ---------- 소식함 (2026-12-23 사용자 요청: 인생모드와 같은 방식): 경기 날 라인업 · 경기 결과 · 팀과 리그 소식 · 주간 브리핑 ----------
  function week(lg) { const w = lg.G.w, c = lg.cur, k = L.weekKey(w.date); if (k === w.wk) return; w.wk = k; L.flushWeek(w, (c.phase === 'reg' && c.day > 0) || c.phase === 'post' ? rest => brief(lg, rest) : null); }
  const wl = s => `${s.w}승 ${s.l}패${s.t ? ` ${s.t}무` : ''}`;
  function brief(lg, rest) {
    const w = lg.G.w, W = lg.G.rec.filter(x => { const n = L.dayDiff(x.d, w.date); return n >= 0 && n <= 7; }), n = k => W.filter(x => Math.sign(x.s[0] - x.s[1]) === k).length, A = M.leagueStandings(lg), me = A.find(s => s.id === lg.my), ln = s => `${s.rank}위 ${s.name} ${wl(s)}${s.id === lg.my ? ' ◀' : ''}`;
    return { cat: '브리핑', from: '주간 리그 브리핑', title: `📰 주간 브리핑 · ${L.mdTxt(w.date)}`, body: [`■ 우리 팀 한 주: ${W.length ? `${n(1)}승 ${n(-1)}패${n(0) ? ` ${n(0)}무` : ''}` : '경기 없음'}`, `■ 구단 신뢰도 ${Math.round(trust(lg))} · 목표 ${GOAL[lg.cur.goal] || '-'}`, `■ 순위\n${A.slice(0, 5).map(ln).join('\n')}${me.rank > 5 ? `\n…\n${ln(me)}` : ''}`, rest.length ? `■ 이번 주 소식\n${rest.slice(0, 8).map(x => '· ' + x.title).join('\n')}` : ''].filter(Boolean).join('\n\n') };
  }
  function teamNews(lg) {   // 엔진이 만든 소식 → 소식함 후보 (점수는 인생모드와 같다)
    const w = lg.G.w, N = lg.cur.news || [], quiet = !lg.G.nl; lg.G.nl = 1;
    for (const x of N) {
      if (x._l) continue; x._l = 1; if (quiet || !x.txt) continue; const mine = x.t === lg.my, k = x.k;
      const sc = k === 'game' || k === 'inj' ? 0 : k === 'streak' ? (/([5-9]|\d\d)연/.test(x.txt) ? 62 : 40) : k === 'retire' ? (mine ? 45 : 35) : k === 'pit' && /완봉/.test(x.txt) ? 50 : k === 'hr' && /(30|40|50)호/.test(x.txt) ? 55 : k === 'fut' ? 10 : mine ? 35 : 30;
      if (sc) L.mail(w, { score: sc + (x.post ? 10 : 0), cat: x.post ? '가을야구' : mine ? '구단' : '리그', title: x.txt, body: x.txt, line: true, grp: k === 'streak' ? 'streak' : undefined });
    }
  }
  const myG = lg => { const c = lg.cur; if (c.phase === 'post') { const n = M.postNext(lg); return n && n.mine ? [n.a, n.h, n.id, n] : null; } if (c.phase !== 'reg' || !c.sched[c.day]) return null; const m = c.sched[c.day].find(([a, h]) => a === lg.my || h === lg.my); return m ? [m[0], m[1], `L${c.season}-D${c.day + 1}-${m[0]}-${m[1]}`] : null; };
  function pendG(lg) {   // 오늘 우리 경기 (아직 안 끝난 것)
    const G = lg.G; if (G.out || G.end) return null; const d = gameDate(lg), m = d && d <= G.w.date ? myG(lg) : null; if (!m) return null; const run = R && R.g && !R.g.v.done;
    return { d, a: m[0], h: m[1], n: m[3], t: m[3] ? `${m[3].r.name} ${m[3].gi}차전` : lg.cur.day === 0 ? '개막전' : `시리즈 ${M.seriesLeft(lg)}경기 남음`, on: !!(run || (G.J && G.J.id === m[2] && G.J.n > 0)), v: run ? R.g.v : null };
  }
  // 자동 진행: "이 라인업으로 확정할까요?" 메일이 오고 답해야 경기를 시작한다. 자동 확정(set.lu = 'auto')이면 저장해 둔 라인업 그대로 (2026-12-23 사용자 요청)
  const luNeed = lg => needs(lg).find(m => m.mk === 'lu') || null;
  function luMail(lg, q) {
    const w = lg.G.w, x = luText(lg); if (!x || w.mail.some(m => m.lk === x.lk)) return;
    if (q && lg.G.set.lu !== 'auto') { x.title = `📋 ${x.nt} 라인업, 이대로 확정할까요? — ${x.vs}`; x.need = { kind: 'mg', opts: [['ok', '✅ 이 라인업으로 확정'], ['auto', '🔁 확정하고, 다음부터는 자동으로 확정']] }; x.mk = 'lu'; x.due = null; }
    L.gmPut(w, x, 'lu', 7);
  }
  function luFresh(lg, m) { const p = pendG(lg); if (!p || p.on) return; const x = luText(lg); if (x && x.lk === m.lk) m.body = x.body; }   // 경기 전에 라인업을 고치면 메일도 바뀐 라인업으로
  function luText(lg) {
    const w = lg.G.w, m = myG(lg); if (!m) return null; const op = m[0] === lg.my ? m[1] : m[0], A = L.luPro(w, lg, lg.my), B = L.luPro(w, lg, op), s = M.leagueStandings(lg).find(x => x.id === op), d = gameDate(lg), nt = m[3] ? `${m[3].r.name} ${m[3].gi}차전` : '오늘', vs = `${tn(lg, m[0])} @ ${tn(lg, m[1])}`; if (!A || !B) return null;
    const pen = A.pen.map(x => `${x.rl || '불펜'} ${x.name}`).join(' · ');
    return { lk: `lu|${d}|${m[2]}`, nt, vs, date: d, cat: '구단', from: '수석코치', title: `📋 ${nt} 라인업 — ${vs}`,
      body: `■ 상대: ${tn(lg, op)} (${s.w + s.l ? `${s.rank}위 ${wl(s)}` : '시즌 첫 경기'}) · ${m[1] === lg.my ? '홈' : '원정'}\n\n■ 선발 타순\n${A.bat.map((x, i) => `${i + 1}. ${x.name} · ${pko(x.slot)}`).join('\n')}\n\n■ 선발 투수: ${(A.nsp || {}).name || '-'}${(z => z && z.rest ? ` (${(who(lg, z.base) || {}).name || ''} 피로로 한 번 거름)` : z && z.ft >= M.MB.ft.lim ? ` (피로 ${z.ft})` : '')(M.spPlan(lg, lg.my))}\n■ 상대 선발: ${(B.nsp || {}).name || '-'}${pen ? `\n\n■ ${pen}` : ''}` };
  }
  const ipT = o => `${Math.floor(o / 3)}${o % 3 ? '⅓⅔'[o % 3 - 1] : ''}이닝`;
  function review(lg, box, me) {   // 경기 리뷰: 타선 · 마운드 · 수석코치 한마디
    const op = me ? box.a : box.h, P = id => (who(lg, id) || {}).name || '', B = (box.b[lg.my] || []).filter(b => b[2]), Q = box.p[lg.my] || [], ms = box.sc[me], os = box.sc[1 - me], sum = (A, i) => A.reduce((a, b) => a + (b[i] || 0), 0), pt = b => b[4] + b[5] * 0.6 + b[6] + b[7] * 3 + b[8] * 0.4 + b[11] * 1.2 + b[10] * 0.5, Oh = sum((box.b[op] || []), 4);
    const bl = b => `${P(b[0])} ${b[3]}타수 ${b[4]}안타${b[7] ? ` ${b[7]}홈런` : ''}${b[11] ? ` ${b[11]}타점` : ''}${b[8] ? ` ${b[8]}볼넷` : ''}`, S0 = B.slice().sort((a, b) => pt(b) - pt(a)), good = S0.filter(b => pt(b) >= 2.5).slice(0, 3), cold = B.filter(b => b[3] >= 4 && !b[4] && !b[8]).sort((a, b) => b[9] - a[9]).slice(0, 2);
    const sp = Q.find(r => r[9]), rp = Q.filter(r => !r[9]), pl = r => `${P(r[0])} ${ipT(r[1])} ${r[10]}자책 ${r[6]}삼진${r[11] ? ` (${r[11]}구)` : ''}${{ W: ' · 승리', L: ' · 패전', S: ' · 세이브', H: ' · 홀드' }[r[8]] || ''}`, ro = sum(rp, 1), re = sum(rp, 10), bad = rp.slice().sort((a, b) => b[10] - a[10])[0], top = rp.filter(r => !r[10]).sort((a, b) => b[1] - a[1])[0];
    const H = sum(B, 4), T0 = [];
    if (sp && sp[10] >= 5) T0.push(`선발 ${P(sp[0])}이(가) 일찍 흔들려 끌려간 경기였습니다. 다음 등판 전에 상태를 살펴보시죠.`); else if (sp && sp[1] >= 18 && sp[10] <= 3) T0.push(`선발 ${P(sp[0])}이(가) 제 몫을 다해 줬습니다.`);
    if (bad && bad[10] >= 3) T0.push(`${P(bad[0])}이(가) 불펜에서 크게 흔들렸습니다. 당분간 편한 상황에 내보내는 게 좋겠습니다.`); else if (rp.length && ro >= 6 && re <= 1) T0.push('불펜이 뒤를 단단히 막았습니다.');
    if (H >= 6 && ms <= 2) T0.push('안타는 나왔는데 점수로 이어지지 않았습니다. 중심 타선 순서를 점검해 볼 만합니다.'); else if (H <= 4) T0.push('타선이 막혔습니다. 감이 좋은 타자를 앞쪽에 세워 보는 건 어떨까요?'); else if (ms >= 8) T0.push('타선이 전체적으로 뜨거웠습니다. 지금 타순을 이어 가도 좋겠습니다.');
    if (cold.length && T0.length < 3 && ms < os) T0.push(`${P(cold[0][0])}이(가) 안타 없이 물러났습니다. 하루 쉬게 하는 것도 방법입니다.`);
    if (!T0.length) T0.push(ms > os ? '필요한 점수를 내고 잘 지킨 경기였습니다.' : ms < os ? '한 끗 차이로 밀린 경기였습니다. 내일 다시 준비하겠습니다.' : '끝내 승부를 가리지 못했습니다.');
    return [`■ 타선 (팀 ${H}안타${sum(B, 7) ? ` · ${sum(B, 7)}홈런` : ''} · ${sum(B, 8)}볼넷 · ${sum(B, 9)}삼진)`, ...good.map(b => `👍 ${bl(b)}`), ...cold.map(b => `👎 ${bl(b)}${b[9] ? ` ${b[9]}삼진` : ''}`), '', `■ 마운드 (${Oh}피안타 · ${os}실점)`, sp ? `선발 ${pl(sp)}` : '', rp.length ? `불펜 ${rp.length}명 ${ipT(ro)} ${re}자책` : '', top ? `👍 ${pl(top)}` : '', bad && bad[10] >= 2 ? `👎 ${pl(bad)}` : '', '', '■ 수석코치 한마디', T0.join(' ')].filter((s, i, A) => s || (A[i - 1] && i)).join('\n');
  }
  function grMail(lg, x, post, box) {   // 경기 결과와 리뷰 (가을야구는 시리즈 소식과 한 통으로)
    const w = lg.G.w, t = x.t.filter(s => !/타수|자책|세이브/.test(s)), more = [t.length ? `■ 경기 내용\n${t.join('\n')}` : '', x.k ? `■ 내 지시\n${x.k.join('\n')}` : '', review(lg, box, x.h)].filter(Boolean).join('\n\n');
    if (post) { withLg(lg, s => L.psNews(s)); const m = w.mail.find(q => q.ps && q.date === x.d && q.title.indexOf(tn(lg, lg.my)) >= 0); if (m) { m.box = x.id; m.body += `\n\n${more}`; } return; }
    const r = rTxt(x), s = M.leagueStandings(lg).find(q => q.id === lg.my);
    L.gmPut(w, { date: x.d, cat: '경기', from: '1군', box: x.id, title: `${{ W: '✅', L: '❌', T: '➖' }[r]} ${tn(lg, lg.my)} ${x.s[0]} : ${x.s[1]} ${tn(lg, x.o)} — ${{ W: '승리', L: '패배', T: '무승부' }[r]}`, body: `${x.h ? '홈' : '원정'} · 팀 순위 ${s.rank}위 (${wl(s)})\n\n${more}` }, 'gr', 14);
  }
  // ---------- 하던 경기 이어서 (2026-12-23): 경기는 같은 씨앗이면 똑같이 흘러간다 → 내가 낸 지시와 고른 공만 적어 두고(lg.G.J), 다시 열면 그대로 되돌린다 ----------
  //   J = { id, n 엔진을 돌린 횟수, ev: [[n, 'c' 명령 | 'a' 바로 반영 | 'p' 공 고르기, …]], rot 로테이션, lu 라인업, hot 지금 승부처, … }
  const cp = o => JSON.parse(JSON.stringify(o)); let jT = null;
  const jSync = lg => { const J = R && R.g && R.g.J; if (J && lg.G.J === J) Object.assign(J, { ra: R.ra, rr: R.rk, hn: R.n, hm: R.m, rk: R.key, off: R.off ? 1 : 0, mode: R.one ? 'auto' : R.mode, tgt: R.tgt }); };
  const jSave = () => { if (!jT) jT = setTimeout(() => { jT = null; if (R && R.g) save(true); }, 300); };
  function jWrap(g, J, sv) {   // sv: 랭킹전은 저장하는 곳이 다르다
    const v = g.v, C = v.ctl.cmds, it = g.it, ap = v.apply; let last = null; g.J = J; g.it0 = it; g.ap0 = ap;
    C.push = c => { J.ev.push([J.n, 'c', Object.assign({}, c, c.p ? { p: c.p.id } : {})]); return Array.prototype.push.call(C, c); };
    v.apply = () => { J.ev.push([J.n, 'a']); return ap(); };
    g.it = { next() { const x = Life.pjCur(); if (x) { if (x.pp !== last) { last = x.pp; J.pid = (J.pid || 0) + 1; } J.ev.push([J.n, 'p', J.pid, cp(x.pp), x.key]); (sv || jSave)(); } J.n++; return it.next(); } };
    return pp => { last = pp; };
  }
  function jBack(lg, g, J) {   // 적어 둔 대로 되돌린다 → 고르던 공이 있으면 그 자리
    const v = g.v, C = v.ctl.cmds, B = {}, P = Array.prototype.push, S0 = v.mine >= 0 ? v.sides[v.mine] : null, pen = S0 ? [].concat((S0.bp || []).map(x => x.p), S0.pen.SU || [], S0.pen.MR || [], S0.pen.LR || [], S0.pen.CL || []) : []; let pp = null, id = 0, arm = 2;
    for (const e of J.ev) (B[e[0]] || (B[e[0]] = [])).push(e);
    try {
      for (let n = 0; n <= J.n; n++) {
        let x = null; for (const e of B[n] || []) if (e[1] === 'c') { const c = Object.assign({}, e[2]); if (c.p) c.p = pen.find(q => q && q.id === c.p); P.call(C, c); } else if (e[1] === 'a') g.ap0(); else x = e;
        if (n === J.n) break;
        if (x) { if (x[2] !== id) { id = x[2]; pp = cp(x[3]); arm = 1; } else Object.assign(pp, cp(x[3])); v.ctlPA = () => { const ok = arm === 1; if (ok) arm = 2; return ok; }; Life.pjExt({ pp, key: x[4] }); }
        g.it0.next(); Life.pjExt(null);
      }
    } finally { Life.pjExt(null); }
    v.alert = null; if (v.pendPA) return pp; v.ctlPA = null; return null;
  }
  // ---------- 매주 (여섯 경기마다): 다른 구단 소식 · 신뢰도 · 선수 기분 ----------
  function weekly(lg) {
    const w = lg.G.w, c = lg.cur, d = gameDate(lg); w.date = d > w.date ? d : w.date; week(lg);
    L.frWeek(w, lg, w.date); L.plgMg(w, lg, L.mgWeek); trPlan(lg); { const my9 = lg.my; L.plgMg(w, lg, s => L.extWeek(s, lg, my9)); }
    const s = M.leagueStandings(lg).find(x => x.id === lg.my), g = s.w + s.l;
    if (g >= 24) { const tgt = { champ: 0.6, ks: 0.56, ps: 0.505, half: 0.48, low: 0.4 }[c.goal || 'ps'], x = s.w / g - tgt; const n = x > 0.06 ? 1.2 : x > 0 ? 0.5 : x > -0.05 ? -0.3 : x > -0.12 ? -0.9 : c.goal === 'low' ? -1.2 : -1.9; addTrust(lg, n < 0 ? n * CFG.soft[firstY(lg) ? 0 : 1] : n); }
    const tr = trust(lg);
    if (c.day >= 90 && tr <= CFG.fire) { fire(lg, '성적 부진'); return; }
    if (tr <= CFG.warn && c.warn !== 1) { c.warn = 1; say(lg, { cat: '구단', from: `${lg.club.name} 구단주`, title: '⚠ 이대로면 감독 자리를 지키기 어렵습니다', body: `신뢰도가 ${Math.round(tr)}까지 떨어졌습니다. 성적이 나아지지 않으면 시즌 중에도 감독을 바꿀 수 있습니다.` }); halt(); }
    moods(lg);
  }
  // ---------- 선수 기분과 불만 ----------
  const mood = (lg, id) => lg.G.mor[id] == null ? 60 : lg.G.mor[id];
  const setMood = (lg, id, n) => { lg.G.mor[id] = clamp(Math.round(mood(lg, id) + n), 0, 100); };
  function luIds(lg) { const u = lg.lineup; return new Set([].concat(u.bat.map(b => b.id), u.sp.slice(0, 5), [u.CL], u.SU || [], u.MR || [], u.BP || []).filter(Boolean)); }
  function moods(lg) {
    const G = lg.G, w = G.w, on = luIds(lg), P = lg.own.concat(Object.keys(lg.cards)).map(id => who(lg, id)).filter(p => p && !p.filler), best = {}; let bad = null;
    for (const p of P) if (on.has(p.id)) (best[pk(p.pos)] = best[pk(p.pos)] || []).push(ov(p));
    const keep = new Set(P.map(p => p.id)); for (const id in G.mor) if (!keep.has(id)) delete G.mor[id];
    const s = M.leagueStandings(lg).find(x => x.id === lg.my), win = s.w >= s.l;
    for (const p of P) {
      const o = ov(p), b = best[pk(p.pos)] || [0], lo = Math.min(...b), farm = M.inFarm(lg, p.id);
      if (on.has(p.id)) setMood(lg, p.id, (mood(lg, p.id) < 75 ? 2 : 0) + (win ? 0 : -0.6)); else if (o >= lo + 1) setMood(lg, p.id, farm ? -9 : -6); else if (o >= lo - 1 && !farm) setMood(lg, p.id, -2); else if (mood(lg, p.id) < 60) setMood(lg, p.id, 1);
      const pr = G.prom.find(x => x.id === p.id); if (pr) continue;
      if (mood(lg, p.id) <= 32 && !on.has(p.id) && !((G.met || {})[p.id] && L.dayDiff(G.met[p.id], w.date) < 42) && (!bad || o > ov(bad))) bad = p;
    }
    for (const pr of G.prom.slice()) {   // 기회를 주기로 한 약속
      if (on.has(pr.id)) pr.n = (pr.n || 0) + 1; if (w.date < pr.due) continue; G.prom = G.prom.filter(x => x !== pr); const p = who(lg, pr.id); if (!p || !keep.has(pr.id)) continue;
      if (pr.n >= 1) { setMood(lg, p.id, 20); say(lg, { cat: '선수', from: p.name, title: '기회를 주셔서 감사합니다', body: '약속을 지켜 주셨습니다. 성적으로 보답하겠습니다.' }); }
      else { setMood(lg, p.id, -25); addTrust(lg, -3, `${p.name}과의 약속을 어김`); say(lg, { cat: '선수', from: p.name, title: '약속하신 기회는 오지 않았습니다', body: '감독님 말씀을 믿었는데 실망스럽습니다. 라커룸 분위기도 나빠졌습니다. (신뢰도 −3)' }); }
    }
    if (bad && !needs(lg).length) {
      (G.met || (G.met = {}))[bad.id] = w.date; const farm = M.inFarm(lg, bad.id);
      ask(lg, { cat: '선수', from: bad.name, title: `😤 ${bad.name} 선수가 면담을 요청했다`, body: `"${farm ? '퓨처스에 있을 실력은 아니라고 생각합니다. 1군에서 뛰고 싶습니다.' : '벤치만 지키고 있습니다. 저도 경기에 나가고 싶습니다.'}"\n\n${nm(bad)} · ${kage(bad)}세 · 지금 기분 ${mood(lg, bad.id)}` }, 'sad',
        [['give', '2주 안에 기회를 주겠다고 약속한다'], ['wait', '더 경쟁하라고 말한다']].concat(isCard(bad.id) || bad.foreign ? [] : [['move', '다른 구단을 알아봐 주겠다고 한다']]), { id: bad.id });
    }
  }
  // ---------- 자신감 · 흐름 · 슬럼프 (2026-12-23 사용자 요청) ----------
  //   계산은 엔진(M.moBox)이 경기마다 한다. 여기서는 감독에게 알리고, 퓨처스에서 감을 찾게 할지 묻는다
  //   G.fl = { id: { ask 물어본 날, hot 흐름 소식 날, d 퓨처스로 내려간 날, sub 대신 올라온 선수, n 부를지 물어본 날, b 1군에 돌아온 날 } } · G.flA = 마지막으로 물어본 날
  const FLW = { ask: 26, gap: 7, again: 30, ok: 57, min: 8, bad: 32, badD: 12, back: 25 };
  const flEv = (lg, p, e, x) => Fans.ev(lg.G.w, 'flow', { t: lg.my, n: p.name, e, x, o: ov(p) }), flC = p => isP(p) ? '투수코치' : '타격코치';
  function flSub(lg, p) { const A = (lg.farm || []).map(id => who(lg, id)).filter(q => q && q.id !== p.id && !isHurt9(lg, q.id) && (isP(p) ? isP(q) : q.pos === p.pos)).sort((a, b) => (isP(p) ? (b.pos === p.pos) - (a.pos === p.pos) : 0) || ov(b) - ov(a)); return A[0] || null; }
  const isHurt9 = (lg, id) => M.isHurt(lg, id, M.nowDay(lg));
  function flDown(lg, id) {   // 퓨처스로 내려보내고 같은 자리 선수를 올린다
    const p = who(lg, id), q = flSub(lg, p); if (q) M.farmMove(lg, q.id, false); const r = M.farmMove(lg, id, true); if (!r.ok) { if (q) M.farmMove(lg, q.id, true); return r; }
    lg.farm = [id].concat(lg.farm.filter(x => x !== id)); const f = lg.G.fl[id] || (lg.G.fl[id] = {}); f.d = lg.G.w.date; delete f.b; delete f.n; if (q) f.sub = q.id; if (lg.cur.rg) delete lg.cur.rg[id]; svFix(lg); if (q) slotIn(lg, [q.id]); return { ok: true, q };
  }
  function flUp(lg, id) {
    const f = lg.G.fl[id] || (lg.G.fl[id] = {}), q = f.sub; M.farmMove(lg, id, false); if (q && !lg.cards[q] && lg.own.indexOf(q) >= 0 && !M.inFarm(lg, q)) M.farmMove(lg, q, true); delete f.d; delete f.sub; f.b = lg.G.w.date; if (lg.cur.rg) delete lg.cur.rg[id]; svFix(lg); slotIn(lg, [id]);
  }
  function flowDaily(lg) {
    const G = lg.G, w = G.w, c = lg.cur, d = w.date, FL = G.fl || (G.fl = {}); if (c.phase !== 'reg' || c.day < 12 || G.out || G.end) return;
    const all = lg.own.concat(Object.keys(lg.cards)), keep = new Set(all), on = luIds(lg), ago = x => x ? L.dayDiff(x, d) : 999; for (const id in FL) if (!keep.has(id)) delete FL[id]; let cold = null;
    for (const id of all) {
      const p = who(lg, id); if (!p || p.filler) continue; const f = FL[id] || {}, set = o => { FL[id] = Object.assign(f, o); }, v = M.moOf(lg, id), farm = M.inFarm(lg, id), sl = M.slOn(lg, id), tx = M.moTxt(lg, id), good = M.moGood(lg, id), hurt = isHurt9(lg, id);
      if (farm) {
        if (!f.d) continue; const n = ago(f.d);
        if (v >= FLW.ok && n >= FLW.min && ago(f.n) >= 14 && !hurt && !needs(lg).length) {
          set({ n: d, bad: 0 }); ask(lg, { cat: '구단', from: '퓨처스 감독', title: `🔁 ${p.name} 선수가 자신감을 되찾았습니다`, body: `${nm(p)}\n퓨처스 ${tx || '경기에서 좋은 모습'}\n\n스윙과 표정이 모두 밝아졌습니다. 1군으로 부르시겠습니까?`.replace('스윙과 표정이', isP(p) ? '공과 표정이' : '스윙과 표정이') }, 'flup', [['up', '1군으로 부른다'], ['stay', '조금 더 뛰게 한다']], { id });
        } else if (!f.bad && n >= FLW.badD && v <= FLW.bad && !good && !hurt) {
          set({ bad: 1 }); M.slSet(lg, id); setMood(lg, id, -4); say(lg, { cat: '선수', from: '퓨처스 감독', title: `📉 ${p.name} 선수가 퓨처스에서도 살아나지 못하고 있습니다`, body: `${nm(p)}\n퓨처스 ${tx}\n\n슬럼프가 길어질 것 같습니다. 급하게 부르지 말고 시간을 주시는 편이 좋겠습니다.` }); flEv(lg, p, 'slump', tx);
        }
        continue;
      }
      if (f.d) set({ b: d, d: null, sub: null });   // 감독이 [선수단]에서 직접 올렸다
      if (f.b && ago(f.b) <= FLW.back && ago(f.b) >= 6 && v <= FLW.bad && !good && !f.sl2) { set({ sl2: d }); M.slSet(lg, id); say(lg, { cat: '선수', from: flC(p), title: `📉 ${p.name} 선수가 1군에 돌아와서도 고전하고 있습니다`, body: `${nm(p)}\n${tx}\n\n퓨처스에서 찾은 감이 1군에서는 나오지 않습니다. 슬럼프에 빠진 것 같습니다.` }); flEv(lg, p, 'slump', tx); continue; }
      if (f.b && ago(f.b) > FLW.back) { delete f.b; delete f.sl2; }
      if (v >= 82 && on.has(id) && ago(f.hot) >= 45 && ago(G.flH) >= 6) { set({ hot: d }); G.flH = d; setMood(lg, id, 5); say(lg, { cat: '선수', from: flC(p), title: `🔥 ${p.name} 선수가 흐름을 탔습니다`, body: `${nm(p)}\n${tx}\n\n지금은 무엇을 해도 자신이 있어 보입니다. 이 감이 이어지게 계속 내보내 주시면 좋겠습니다.` }); flEv(lg, p, 'hot', tx); }
      if (v <= FLW.ask && !good && on.has(id) && !hurt && ago(f.ask) >= FLW.again && ago(f.b) > FLW.back && (!cold || v < cold[1])) cold = [p, v, sl, tx];
    }
    if (!cold || ago(G.flA) < FLW.gap || needs(lg).length) return; const [p, , sl, tx] = cold, q = flSub(lg, p); G.flA = d; FL[p.id] = Object.assign(FL[p.id] || {}, { ask: d });
    ask(lg, { cat: '선수', from: flC(p), title: sl ? `📉 ${p.name} 선수가 슬럼프에 빠졌습니다` : `🥶 ${p.name} 선수의 자신감이 많이 떨어졌습니다`, body: `${nm(p)} · ${kage(p)}세\n${tx}\n\n${sl ? '생각이 많아져 자기 야구를 못 하고 있습니다.' : '이대로 두면 슬럼프로 이어질 수 있습니다.'} 퓨처스에서 부담 없이 뛰며 감을 찾게 하는 방법도 있습니다.${q ? `\n대신 올릴 선수: ${nm(q)}` : ''}` }, 'flow', [['down', '퓨처스에서 감을 찾게 한다'], ['keep', '믿고 계속 내보낸다'], ['talk', '따로 불러 이야기한다']], { id: p.id });
  }
  // 선수 창 · 감독실
  function flBar(lg, id) { const v = Math.round(M.moOf(lg, id)), W9 = M.moWord(lg, id), tx = M.moTxt(lg, id); return `<h4>자신감</h4><div class="row l-stat"><div class="l-bar${v < 40 ? ' red' : ''}"><i style="width:${v}%"></i></div><b class="num" style="width:30px;text-align:right">${v}</b></div><div class="tiny muted">${W9.join(' ').trim()}${tx ? ` · ${tx}` : ''}</div>`; }
  function flPanel(lg) {
    if (lg.cur.phase !== 'reg' || !lg.cur.mo) return ''; const A = lg.own.concat(Object.keys(lg.cards)).map(id => who(lg, id)).filter(p => p && !p.filler).map(p => [p, M.moOf(lg, p.id)]).sort((a, b) => b[1] - a[1]), F = M.MB.flow, hot = A.filter(x => x[1] >= F.hi).slice(0, 5), cold = A.filter(x => x[1] <= F.lo + 4 || M.slOn(lg, x[0].id)).slice(-7).reverse();
    const one = ([p]) => `<div class="row l-hrow" style="gap:8px;align-items:center">${fc(p.id, lg.club.color)}<span style="flex:1"><b class="l-pn" data-act="m-l-pl" data-v="${esc(p.id)}">${esc(p.name)}</b> <span class="tiny muted">${esc(pko(p.pos))}${M.inFarm(lg, p.id) ? ' · 퓨처스' : ''}</span><span class="tiny muted" style="display:block">${esc(M.moTxt(lg, p.id))}</span></span><span class="tiny">${M.moWord(lg, p.id).join(' ')}</span></div>`;
    return `<div class="panel"><h3>자신감과 흐름</h3>${hot.concat(cold).map(one).join('') || '<div class="small muted">지금은 모두 평소대로다.</div>'}<div class="tiny muted" style="margin-top:4px">잘하면 흐름을 타고, 계속 못하면 자신감이 떨어져 슬럼프가 온다. 경기력에도 조금 영향을 준다. [선수단]에서 퓨처스로 보내면 감을 찾을 수 있다.</div></div>`;
  }
  // ---------- 선발 피로 (2026-12-24 사용자 요청) ----------
  //   계산은 엔진(M.ftOf · M.spRest · M.spPlan). 피로가 쌓인 차례면 경기 전에 메일로 누구를 내보낼지 묻는다 (2026-12-26 사용자 요청). G.sr = 'co'면 묻지 않고 투수코치 의견대로 · G.srx = { d 경기일, id 원래 차례, v 'rest' | 'go', s 대신 던질 투수 } 오늘 고른 것
  const srC = (lg, n) => M.spSubs(lg, lg.my, lg.lineup, M.nowDay(lg)).slice(0, n || 5), srSet = (lg, base, v) => { lg.G.srx = v === 'go' ? { d: M.nowDay(lg), id: base, v } : { d: M.nowDay(lg), id: base, v: 'rest', s: v.slice(2) }; };
  function srAsk(lg) {   // → true면 소식함에 물었다
    const G = lg.G, d = M.nowDay(lg); if (lg.cur.phase !== 'reg' || G.sr === 'co' || G.out || (pendG(lg) || {}).on || (G.srx && G.srx.d === d)) return false; const z = M.spPlan(lg, lg.my); if (!z || !z.sub || z.ft < M.MB.ft.lim) return false;
    const b = who(lg, z.base), A = srC(lg), m = myG(lg); if (!b || !A.length || !m) return false; const o9 = p => M.dispOvr(p.r, 'SP'), ln = p => `${p.name} · ${pko(p.pos)} · 선발 OVR ${o9(p)} · 피로 ${M.ftOf(lg, p.id, d)} · 체력 ${S9(p.r.sta)}`;
    ask(lg, { cat: '구단', from: '투수코치', title: `⚾ ${b.name} 선수가 지쳤습니다 — 오늘 선발은 누구로 할까요?`, body: `상대: ${tn(lg, m[0] === lg.my ? m[1] : m[0])}\n\n■ 원래 차례\n${ln(b)}\n피로가 ${M.ftWord(z.ft).replace('쌓였다', '쌓였습니다')}. 그대로 던지면 공이 나빠지고 일찍 지칩니다.\n\n■ 대신 던질 수 있는 투수\n${A.map((p, i) => `${i + 1}. ${ln(p)}`).join('\n')}\n\n한 번 쉬게 하면 피로가 크게 풀립니다. 저는 ${A[0].name} 선수를 추천합니다.` }, 'sr', A.map((p, i) => [`s:${p.id}`, `${p.name} 선수를 선발로 내보낸다${i ? '' : ' (코치 추천)'}`]).concat([['go', `그대로 ${b.name} 선수를 내보낸다`], ['co', '앞으로는 코치에게 맡긴다']]), { d, id: z.base }); return true;
  }
  const ftBar = v => `<div class="l-bar${v >= M.MB.ft.lim ? ' red' : ''}"><i style="width:${v}%"></i></div><b class="num" style="width:30px;text-align:right">${v}</b>`;
  function srBox(lg) {   // 오늘 선발을 쉬게 할까
    if (lg.cur.phase !== 'reg') return ''; const z = M.spPlan(lg, lg.my); if (!z || !z.sub || (z.ft < 50 && !z.rest)) return ''; const b = who(lg, z.base), q = who(lg, z.sub); if (!b || !q) return '';
    const tired = z.ft >= M.MB.ft.lim, say9 = tired ? `투수코치: 피로가 ${M.ftWord(z.ft)}. 한 번 쉬게 하는 편이 좋다.` : `투수코치: 피로가 ${M.ftWord(z.ft)}. 아직 던질 수 있다.`;
    return `<div class="m-srest"><div class="row l-stat"><span>${esc(b.name)} 피로</span>${ftBar(z.ft)}</div><div class="tiny muted">${say9}</div><div class="small">${z.rest ? `이번엔 쉬고 <b>${esc(q.name)}</b> (OVR ${M.dispOvr(q.r, 'SP')}) 선수가 대신 던진다.` : `<b>${esc(b.name)}</b> 선수가 그대로 던진다.`}</div><div class="row" style="flex-wrap:wrap;gap:6px;margin-top:8px">${[[`go`, b, !z.rest]].concat(srC(lg, 4).map(p => [`s:${p.id}`, p, z.rest && z.id === p.id])).map(([v, p, on]) => `<button class="btn small${on ? ' go' : ''}" style="margin:0" data-act="m-srest" data-v="${esc(v)}">${esc(p.name)} <span class="tiny">${M.dispOvr(p.r, 'SP')}</span></button>`).join('')}</div></div>`;
  }
  function srPanel(lg) {   // 감독실 [선수 관리]
    const lu = lg.lineup; if (lg.cur.phase !== 'reg' || !lu || !lu.sp) return ''; const d = M.nowDay(lg), co = lg.G.sr === 'co', on = !!(pendG(lg) || {}).on;
    return `<div class="panel"><h3>선발 피로</h3>${lu.sp.slice(0, 5).map((id, i) => { const p = id && who(lg, id); if (!p) return ''; const v = M.ftOf(lg, id, d); return `<div class="row l-hrow" style="gap:8px;align-items:center">${fc(id, lg.club.color)}<span style="flex:1"><b class="l-pn" data-act="m-l-pl" data-v="${esc(id)}">${esc(p.name)}</b> <span class="tiny muted">${i + 1}선발 · 체력 ${S9(p.r.sta)} · 컨디션 ${M.bioWord(M.bioOf(lg, id, d))}</span><span class="row l-stat">${ftBar(v)}</span></span></div>`; }).join('')}
      <div class="seg l-kseg" style="margin-top:8px"><button class="${co ? '' : 'on'}" data-act="m-srm" data-v="" ${on ? 'disabled' : ''}>메일로 물어본다</button><button class="${co ? 'on' : ''}" data-act="m-srm" data-v="co" ${on ? 'disabled' : ''}>코치에게 맡긴다</button></div>
      <div class="tiny muted" style="margin-top:4px">${co ? `피로가 ${M.MB.ft.lim} 이상이면 그 차례를 코치가 고른 대체 선발에게 맡긴다. 경기 전에 바꿀 수 있다.` : `피로가 ${M.MB.ft.lim} 이상인 투수의 차례가 오면 경기 전에 누구를 선발로 내보낼지 묻는다.`} 피로는 던진 공만큼 쌓이고, 체력이 좋으면 덜 쌓인다. 닷새 쉬면 일부만 풀리고 한 번 거르면 크게 풀린다.</div></div>`;
  }
  const S9 = v => Math.round(Sim.disp(v || 50));
  function srSheet(lg, p) { if (!isP(p) || lg.cur.phase !== 'reg') return ''; const d = M.nowDay(lg), v = M.ftOf(lg, p.id, d); return `<h4>피로와 컨디션</h4><div class="row l-stat">${ftBar(v)}</div><div class="tiny muted">선발 피로가 ${M.ftWord(v)} · 컨디션은 ${M.bioWord(M.bioOf(lg, p.id, d))}</div>`; }
  // ---------- 경기 ----------
  const impOf = lg => { const c = lg.cur; if (c.phase === 'post') return 2; if (c.day === 0) return 1; const A = M.leagueStandings(lg), me = A.find(s => s.id === lg.my); if (c.day >= 100) { const g = k => A[k] ? Math.abs((A[k].w - A[k].l - me.w + me.l) / 2) : 99; if (g(0) <= 4 || g(4) <= 3.5) return 1; } let n = 0; for (const x of (lg.G.rec || []).slice(-5)) if (x.s[0] < x.s[1]) n++; return n >= 5 ? 1 : 0; };
  function beginGame(lg) {
    const c = lg.cur, G = lg.G, m = myG(lg), rot = c.rot || (c.rot = {}), post = c.phase === 'post', imp = impOf(lg), lu0 = lg.lineup; let J = m && G.J && G.J.id === m[2] && G.J.n > 0 ? G.J : null, g;
    if (!J && !post) { const z = M.spPlan(lg, lg.my); if (z) G.srx = { d: M.nowDay(lg), id: z.base, v: z.rest ? 'rest' : 'go', s: z.rest ? z.sub : undefined }; }   // 이어 하기 때 같은 선발이 나오게 적어 둔다
    if (J) { Object.assign(rot, J.rot); lg.lineup = cp(J.lu); } else J = G.J = m ? { id: m[2], n: 0, ev: [], rot: { [m[0]]: rot[m[0]] || 0, [m[1]]: rot[m[1]] || 0 }, lu: cp(lg.lineup), imp, sy: 1 } : null;
    try { g = post ? M.watchPost(lg) : M.watchDay(lg); } finally { if (lg.lineup !== lu0) lg.lineup = lu0; }
    if (!g) { G.J = null; return false; } if (g.champ) g.champ.seed = T.hash(G.name) % 9999 + 1; g.v.ctl.auto = true; g.v.ctl.sy = J && J.sy ? 1 : 0; if (J) { if (!J.ind) J.ind = J.n > 0 ? {} : cp(G.ind || {}); if (g.v.mine >= 0) g.v.sides[g.v.mine].ind = J.ind; } /* 개인 지침: 경기 시작 때 것을 적어 두고 쓴다 (이어 하기 때 같게) */ const setPP = jWrap(g, J);
    R.g = g; R.key = -1; R.n = 0; R.m = 0; R.ra = J.ra || 0; R.rk = J.rr || ''; R.imp = J.imp == null ? imp : J.imp; R.off = false; R.fs = 0; R.ask = 0; R.did = []; R.hot = 0; R.pp = null; R.d = post ? G.w.date : gameDate(lg);
    if (J.n > 0) {
      R.pp = jBack(lg, g, J); setPP(R.pp); const v = g.v, H = J.hot; R.n = J.hn || 0; R.m = J.hm || 0; R.off = !!J.off; if (R.one && J.mode && J.mode !== 'auto') { R.one = 0; R.mode = J.mode; R.tgt = J.tgt; }
      if (H) { const e = v.log.slice(H.at).find(x => x.pa); if (e || v.done || v.log.slice(H.at).some(x => x.kind === 'inn')) { if (e) R.did.push(e); J.hot = null; } else { R.hot = 1; R.dn = H.d; } } else R.key = J.rk == null ? -1 : J.rk;
    }
    return true;
  }
  // ---------- 개인 지침 (2026-12-23 사용자 요청): 감독실 [전략] ----------
  //   G.ind = { 선수 id: { b 타격 · r 주루 · n 번트 · p 투구 } }. 엔진(MB.ind)이 타석마다 그럴 가능성만 높인다. 직접 플레이에서 고른 작전이 늘 먼저다
  const IND = {
    b: ['타격', { power: ['💥', '장타 적극 시도', '홈런↑ 삼진↑'], contact: ['🎯', '컨택 적극 시도', '삼진↓ 장타↓'], wait: ['👀', '공 골라내기', '볼넷↑ 삼진↑'], first: ['⚡', '초구 적극 공략', '삼진↓ 볼넷↓'], pull: ['↖️', '당겨치기', '장타↑ 안타↓'], oppo: ['↗️', '밀어치기', '안타↑ 장타↓'] }],
    r: ['주루', { go: ['👟', '도루 적극 시도', '더 자주 뛴다. 실패도 늘 수 있다'], stay: ['✋', '무리하지 않기', '거의 뛰지 않는다'] }],
    n: ['번트', { go: ['🏏', '번트 적극 시도', '무사에 주자가 있고 접전일 때'] }],
    p: ['투구', { edge: ['📐', '유인구 승부', '삼진↑ 볼넷↑'], weak: ['⚾', '맞혀 잡기', '땅볼↑ 삼진↓ 투구 수↓'], nohr: ['🛡️', '장타 조심', '홈런↓ 볼넷↑'], slow: ['🐢', '완급 조절', '삼진↑ 볼넷·투구 수↑'], low: ['⬇️', '낮게 던지기', '홈런↓ 병살↑ 안타↑'], high: ['⬆️', '높은 공 승부', '삼진↑ 홈런↑'] }],
  };
  const indL = o => o ? Object.keys(IND).filter(k => o[k] && IND[k][1][o[k]]).map(k => IND[k][1][o[k]]) : [], indTxt = (I9, id) => indL(I9 && I9[id]).map(x => x[1]).join(' · ');
  function indSet(lg, id, k, v) {
    const G = lg.G, A = G.ind || (G.ind = {}), o = A[id] || (A[id] = {}), all = new Set(lg.own.concat(Object.keys(lg.cards))); if (!IND[k]) return;
    if (!v || o[k] === v) delete o[k]; else if (IND[k][1][v]) o[k] = v;
    for (const q in A) if (!all.has(q) || !Object.keys(A[q]).length) delete A[q];
  }
  // ---------- 포지션 훈련 (2026-12-23 사용자 요청) ----------
  //   lg.G.pt = { 선수 id: 자리 } 지금 훈련 중 · p.mp = { 자리: 익숙함 } · p.ptc 쌓인 대가(1마다 잠재력 1) · p.ptY 새 자리를 익힌 해(그해 겨울 성장이 준다)
  //   비시즌에 한 주마다 오르고 70까지. 그다음은 시즌에 그 자리로 나가서, 성적이 따라 줄 때만 오른다
  const PTM = { max: 5, train: 70, base: 3.2 }, PTS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'], ptOf = lg => lg.G.pt || (lg.G.pt = {}), ptOpen = lg => !lg.G.out && (lg.cur.phase === 'done' || (lg.cur.phase === 'reg' && !lg.cur.day));
  const ptOvr = (p, k) => M.dispOvr(p.r, k), OFs = k => /^[LCR]F$/.test(k), IFs = k => /^([123]B|SS)$/.test(k);
  function ptRate(p, k) {   // 한 주에 오르는 익숙함: 비슷한 자리 · 어린 나이 · 어울리는 능력치일수록 빠르다
    const g = k === 'C' ? 0.45 : OFs(p.pos) && OFs(k) ? 1.5 : k === '1B' ? 1.2 : IFs(p.pos) && IFs(k) ? 1.15 : p.pos === 'DH' ? 0.7 : 0.75, a = p.age || 27;
    return PTM.base * g * (a <= 23 ? 1.25 : a <= 27 ? 1.05 : a <= 31 ? 0.85 : 0.65) * ptFit(p, k);
  }
  const ptFit = (p, k) => clamp(1 + (ptOvr(p, k) - ov(p)) / 25, 0.35, 1.25), ptSpd = r => r >= 3.4 ? ['빠르다', 'g'] : r >= 2 ? ['보통이다', ''] : ['오래 걸린다', 'red'];
  const famTxt = v => v >= 100 ? '완전히 익숙하다' : v >= M.MPOS.own ? '제 포지션처럼 뛴다' : v >= M.MPOS.use ? '출전할 수 있다' : '아직 출전할 수 없다';
  const ptCan = (lg, p) => !!p && !isP(p) && !isCard(p.id) && !p.filler && p.role !== 'TW' && lg.own.indexOf(p.id) >= 0;
  function ptSet(lg, id, k, keep) {   // k 빈 값 = 그만둔다
    const A = ptOf(lg), p = lg.players[id]; if (!k) { delete A[id]; return true; } if (!ptOpen(lg)) { X.msg = '포지션 훈련은 비시즌에만 시작할 수 있다'; return false; } if (!ptCan(lg, p) || PTS.indexOf(k) < 0 || p.pos === k || M.famOf(p, k) >= PTM.train) return false;
    if (!A[id] && Object.keys(A).length >= PTM.max) { X.msg = `포지션 훈련은 한꺼번에 ${PTM.max}명까지다`; return false; } if (keep && A[id]) return false; A[id] = k; return true;
  }
  function ptCost(p, n, y) { p.ptY = y; p.ptc = (p.ptc || 0) + n; if (p.ptc >= 1) { p.ptc -= 1; if (p.pot) p.pot = Math.max(ov(p), p.pot - 1); } }
  function ptUp(lg, p, k, n, cap) {   // 익숙함을 올리고 고비를 넘으면 알린다
    const o = M.famOf(p, k), v = Math.min(cap, Math.round((o + n) * 10) / 10); if (v <= o) return o; p.mp = Object.assign({}, p.mp, { [k]: v }); const hit = x => o < x && v >= x;
    if (hit(M.MPOS.use)) say(lg, { cat: '선수', from: '수비코치', title: `🧤 ${p.name} 선수, 이제 ${pko(k)}로도 나갈 수 있습니다`, body: `${nm(p)}\n${pko(k)} 익숙함 ${Math.round(v)}\n\n아직 제 포지션만큼은 아니어서 수비 능력이 조금 떨어집니다. [라인업]에서 ${pko(k)} 자리에 넣을 수 있습니다.` });
    if (hit(M.MPOS.own)) say(lg, { cat: '선수', from: '수비코치', title: `🌟 ${p.name} 선수가 ${pko(k)} 자리에 완전히 자리 잡았습니다`, body: `${nm(p)}\n${pko(k)} 익숙함 ${Math.round(v)}\n\n이제 제 포지션과 거의 차이가 없습니다. 두 자리를 모두 맡길 수 있습니다.` });
    return v;
  }
  function ptDaily(lg, md) {
    const G = lg.G, A = ptOf(lg), w = G.w; for (const id in A) if (!ptCan(lg, lg.players[id]) || lg.players[id].pos === A[id]) delete A[id]; if (!ptOpen(lg)) return;
    if (L.dayDiff('2027-01-04', w.date) % 7 === 0) for (const id in A) {
      const p = lg.players[id], k = A[id]; if (isHurt9(lg, id)) continue; const v = ptUp(lg, p, k, ptRate(p, k) * (0.7 + rng(lg, `pt|${id}|${w.date}`)() * 0.6), PTM.train); ptCost(p, 0.06, lg.cur.phase === 'done' ? lg.year : lg.year);
      if (v >= PTM.train) { delete A[id]; say(lg, { cat: '선수', from: '수비코치', title: `✅ ${p.name} 선수의 ${pko(k)} 훈련을 마쳤습니다`, body: `훈련으로 익힐 수 있는 것은 모두 익혔습니다. (익숙함 ${Math.round(v)})\n\n이제는 시즌 중에 그 자리로 직접 나가야 더 늡니다. 성적이 따라 주지 않으면 늘지 않습니다.` }); }
    }
    if ((md === '11-10' || (md === '01-08' && !Object.keys(A).length)) && !needs(lg).length) {
      const L0 = ptRec(lg).slice(0, 3); if (L0.length) ask(lg, { cat: '구단', from: '수비코치', title: '🧤 포지션 훈련을 추천드립니다', body: `비시즌 동안 새 자리를 익히면 좋을 선수들입니다.\n\n${L0.map(x => `■ ${x.p.name} (${pko(x.p.pos)}, ${kage(x.p)}세) → ${pko(x.k)}\n${x.why}`).join('\n\n')}\n\n익히는 동안은 원래 능력이 덜 자라고, 잠재력도 조금 줄어듭니다.` }, 'ptr', [['go', '추천대로 훈련시킨다'], ['see', '직접 고르겠다'], ['no', '올해는 하지 않는다']], { L: L0.map(x => [x.p.id, x.k]) });
    }
  }
  function ptGame(lg, box) {   // 경기에서: 제 포지션이 아닌 자리로 나가 제 몫을 했으면 오른다
    for (const r of (box.b[lg.my] || [])) {
      const p = lg.players[r[0]], k = r[1]; if (!p || !p.mp || !M.famOf(p, k) || p.pos === k || M.famOf(p, k) >= 100 || r[2] < 2) continue; const on = r[4] + r[8], q = on >= 2 || r[7] ? 0.45 : on ? 0.2 : 0; if (!q) continue;
      ptUp(lg, p, k, q * ptFit(p, k), 100); ptCost(p, 0.006, lg.year);
    }
  }
  function ptRec(lg) {   // 코치 추천: 그 자리에서도 능력이 나오고, 우리 팀에 그 자리가 얇을 때
    const A = lg.own.map(id => lg.players[id]).filter(p => ptCan(lg, p)), T9 = ptOf(lg), out = [], dep = {}; for (const k of PTS) dep[k] = A.filter(p => p.pos === k || M.famOf(p, k) >= M.MPOS.use).map(p => ptOvr(p, k)).sort((a, b) => b - a);
    for (const p of A) {
      if (T9[p.id] || (p.age || 27) > 33 || isHurt9(lg, p.id)) continue; const own = dep[p.pos] || [], o = ov(p), rk = own.filter(x => x > o).length; let best = null;
      for (const k of PTS) { if (k === p.pos || M.famOf(p, k) >= M.MPOS.use || k === 'C' || (OFs(p.pos) && IFs(k) && k !== '1B')) continue; const v = ptOvr(p, k), d1 = dep[k][0] || 40, d2 = dep[k][1] || 40; if (v < o - 6 || v < d2 + 1) continue;
        const s = (v - o) * 0.6 + (v - d2) * 0.5 + (v > d1 ? 6 : 0) + (rk ? 5 : 0) + (27 - (p.age || 27)) * 0.4 + (ptRate(p, k) - 2) * 2; if (!best || s > best.s) best = { p, k, s, v, why: [v > d1 ? `지금 ${pko(k)} 주전보다도 나을 수 있습니다.` : `${pko(k)}를 맡을 선수가 부족합니다.`, rk ? `${pko(p.pos)}에는 더 좋은 선수가 있어 출전 기회도 늘어납니다.` : v >= o ? '능력치도 그 자리에 잘 어울립니다.' : '주전이 다치거나 쉴 때 대신 나갈 수 있습니다.'].join(' ') }; }
      if (best && best.s > 4) out.push(best);
    }
    const seen = {}; return out.sort((a, b) => b.s - a.s).filter(x => (seen[x.k] = (seen[x.k] || 0) + 1) <= 1);
  }
  const mpLine = p => p.mp ? Object.keys(p.mp).filter(k => p.mp[k] > 0).map(k => `${pko(k)} ${Math.round(p.mp[k])}`).join(' · ') : '';
  function vPos(lg) {
    const A = ptOf(lg), op = ptOpen(lg), n = Object.keys(A).length, P = lg.own.map(id => lg.players[id]).filter(p => ptCan(lg, p)).sort((a, b) => (!!A[b.id] - !!A[a.id]) || (!!b.mp - !!a.mp) || ov(b) - ov(a)), rec = op ? ptRec(lg).slice(0, 4) : [];
    const bar = (k, v, on) => `<div class="m-ptb"><span>${on ? '🧤 ' : ''}${esc(pko(k))}</span><div class="l-bar"><i style="width:${Math.min(100, v)}%"></i></div><b class="num">${Math.round(v)}</b><i>${famTxt(v)}</i></div>`;
    const row = p => { const on = V.oi === p.id, T0 = A[p.id], ks = [...new Set(Object.keys(p.mp || {}).concat(T0 || []))];
      return `<div class="m-ind${on ? ' on' : ''}"><button class="m-indh" data-act="m-indo" data-v="${esc(p.id)}">${fc(p.id, lg.club.color)}<span><b>${esc(p.name)}</b> <i>${esc(pko(p.pos))} · ${kage(p)}세 · OVR ${ov(p)}${M.inFarm(lg, p.id) ? ' · 퓨처스' : ''}</i>${T0 ? `<em><u>🧤 ${esc(pko(T0))} 훈련 중</u></em>` : ''}</span><s>${on ? '▴' : '▾'}</s></button>${ks.map(k => bar(k, M.famOf(p, k), T0 === k)).join('')}${on ? `<div class="m-indb">${T0 ? `<button class="btn small block" data-act="m-pt" data-id="${esc(p.id)}" data-v="" style="margin:8px 0">훈련 그만두기</button>` : ''}${op ? `<div class="m-ct">익힐 자리</div><div class="m-indc">${PTS.filter(k => k !== p.pos).map(k => { const v = M.famOf(p, k), r = ptRate(p, k), done = v >= PTM.train; return `<button class="${T0 === k ? 'on' : ''}" data-act="m-pt" data-id="${esc(p.id)}" data-v="${k}" ${done ? 'disabled' : ''}><b>${esc(pko(k))} <span class="num">${ptOvr(p, k)}</span></b><i>${done ? '훈련은 끝났다. 실전에서 는다' : `익히는 속도: ${ptSpd(r)[0]}`}</i></button>`; }).join('')}</div><div class="tiny muted" style="margin-top:6px">숫자는 완전히 익숙해졌을 때 그 자리에서의 OVR이다.</div>` : '<div class="tiny muted" style="margin-top:6px">훈련은 시즌이 끝나고 개막 전까지만 할 수 있다. 시즌에는 그 자리로 나가서 성적을 내면 익숙함이 오른다.</div>'}</div>` : ''}</div>`; };
    return `<div class="panel"><h3>🧤 포지션 훈련 <span class="l-chip">${n}/${PTM.max}명</span></h3><div class="small">비시즌에 새 자리를 익히면 여러 포지션에 나갈 수 있다. 익숙함 ${M.MPOS.use}부터 출전할 수 있고, 오를수록 능력치가 덜 떨어진다. 훈련으로는 ${PTM.train}까지 오르고, 그다음은 시즌에 그 자리로 나가 성적을 내야 오른다.</div><div class="tiny muted" style="margin-top:4px">익히는 동안은 원래 능력이 덜 자라고 잠재력도 조금 줄어든다. 능력치가 안 맞는 자리는 느리게 는다.</div></div>
      ${rec.length ? `<div class="panel"><h3>💡 수비코치 추천</h3>${rec.map(x => `<div class="row l-hrow" style="gap:8px;align-items:center">${fc(x.p.id, lg.club.color)}<span style="flex:1"><b>${esc(x.p.name)}</b> <span class="tiny muted">${esc(pko(x.p.pos))} → </span><b>${esc(pko(x.k))}</b><span class="tiny muted" style="display:block">${esc(x.why)}</span></span><button class="btn small" data-act="m-pt" data-id="${esc(x.p.id)}" data-v="${x.k}" ${n >= PTM.max ? 'disabled' : ''}>훈련</button></div>`).join('')}</div>` : ''}<div class="panel m-indp">${P.map(row).join('')}</div>`;
  }
  const vStrat = lg => { const s = seg([['bat', '라인업'], ['ben', '후보'], ['pit', '투수'], ['pos', '포지션']], 'osg'); return V.osg === 'pos' ? s + vPos(lg) : vInd(lg, s); };
  function vInd(lg, sg) {
    const u = lg.lineup, A = lg.G.ind || {}, D = x => x && x.r ? x.r : {}, bat = (u.bat || []).map((b, i) => [who(lg, b.id), `${i + 1}번 ${pko(b.slot)}`]).filter(x => x[0]), inB = new Set(bat.map(x => x[0].id)), act = lg.own.concat(Object.keys(lg.cards)).map(id => who(lg, id)).filter(p => p && !p.filler && !M.inFarm(lg, p.id)), sp = (u.sp || []).slice(0, 5).map((id, i) => [who(lg, id), `${i + 1}선발`]).filter(x => x[0]), inS = new Set(sp.map(x => x[0].id));
    const L0 = V.osg === 'pit' ? sp.concat(act.filter(p => isP(p) && !inS.has(p.id)).sort((a, b) => ov(b) - ov(a)).map(p => [p, '불펜'])) : V.osg === 'ben' ? act.filter(p => !isP(p) && !inB.has(p.id)).sort((a, b) => ov(b) - ov(a)).map(p => [p, `후보 ${pko(p.pos)}`]) : bat, n = Object.keys(A).length, d = v => S.disp(v || 50);
    const row = ([p, t]) => {
      const o = A[p.id], on = V.oi === p.id, T9 = indL(o), P9 = isP(p), ks = P9 ? ['p'] : ['b', 'r', 'n'], r = D(p);
      return `<div class="m-ind${on ? ' on' : ''}"><button class="m-indh" data-act="m-indo" data-v="${esc(p.id)}">${fc(p.id, lg.club.color)}<span><b>${esc(p.name)}</b> <i>${esc(t)} · OVR ${ov(p)}</i><em>${T9.length ? T9.map(x => `<u>${x[0]} ${x[1]}</u>`).join('') : '평소대로'}</em></span><s>${on ? '▴' : '▾'}</s></button>${on ? `<div class="m-indb"><div class="tiny muted">${P9 ? `구위 ${d(r.stf)} · 제구 ${d(r.ctl)} · 변화구 ${d(r.brk)}` : `컨택 ${d(r.con)} · 파워 ${d(r.pow)} · 선구 ${d(r.eye)} · 주루 ${d(r.spd)}`}</div>${ks.map(k => `<div class="m-ct">${IND[k][0]}</div><div class="m-indc"><button class="${o && o[k] ? '' : 'on'}" data-act="m-ind" data-k="${k}" data-id="${esc(p.id)}" data-v=""><b>평소대로</b></button>${Object.entries(IND[k][1]).map(([v, x]) => `<button class="${o && o[k] === v ? 'on' : ''}" data-act="m-ind" data-k="${k}" data-id="${esc(p.id)}" data-v="${v}"><b>${x[0]} ${x[1]}</b><i>${x[2]}</i></button>`).join('')}</div>`).join('')}</div>` : ''}</div>`;
    };
    return `${sg}<div class="panel"><h3>📋 개인 지침</h3><div class="small">선수를 누르고 지침을 정한다. 늘 그대로 하는 것은 아니고, 경기에서 그렇게 할 가능성이 높아진다.</div><div class="tiny muted" style="margin-top:4px">직접 플레이할 때는 내가 고른 작전이 먼저다. [선수에게 맡김]을 고르면 지침을 따른다. 하던 경기에는 다음 경기부터 적용된다.</div></div>
      <div class="panel m-indp">${L0.map(row).join('') || '<div class="small muted">여기에 해당하는 선수가 없다.</div>'}</div>${n ? `<button class="btn block" data-act="m-indx" style="margin-bottom:12px">모든 지침 지우기 (${n}명)</button>` : ''}`;
  }
  // 도루 물어보기 (사용자 요청): 승부처가 아니어도 발 빠른 주자가 나가면 뛸지 묻는다 → 주자 | null. 한 경기에 몇 번만, 같은 이닝 같은 주자는 한 번
  const RUNQ = { every: 0, many: 4, norm: 2, few: 1, off: 0 };
  function runAsk(lg, v, R, hl) {
    const my = v.mine; if (v.half !== my || (R.ra || 0) >= (RUNQ[hl] || 0) || Math.abs(v.score[0] - v.score[1]) > 5) return null; const q = v.runner && v.runner(); if (!q || q.from) return null;
    const S9 = v.sides[my], o = S9.ind && S9.ind[q.p.id], go = o && o.r === 'go', k = `${v.inn}|${q.p.id}`; if ((o && o.r === 'stay') || R.rk === k || q.ok < (go ? 0.62 : 0.7) || (!go && q.a < 14)) return null;
    R.rk = k; R.ra = (R.ra || 0) + 1; return q;
  }
  // 승부처인가: 경기가 중요할수록 일찍부터, 더 자주
  function decide(lg, v, R0, hl) {
    const d = decide0(lg, v, R0, hl); if (d || R0) return d; const R9 = Mgr._t.R(), h = lg.G.set.hl; if (!R9 || R9.off || v.done || v.over || v.outs >= 3 || v.mine < 0 || !v.batter()) return d;
    if (!runAsk(lg, v, R9, h)) return null; const c = cardOf(v, 0); c.run = 1; return c;
  }
  function decide0(lg, v, R0, hl) {   // R0 · hl: 랭킹전에서 쓸 때 (진행 상태 · 멈추기 설정)
    const R = R0 || Mgr._t.R(); hl = hl || lg.G.set.hl; const my = v.mine, max = HL[hl][1][R.imp]; if (R.off || !max || v.done || v.over || v.outs >= 3 || my < 0) return null; const bx = v.batter(); if (!bx) return null; if (hl === 'every') return cardOf(v, 0);
    const inn = v.inn, diff = v.score[my] - v.score[1 - my], gap = Math.abs(diff), b = v.base, risp = !!(b[1] || b[2]), on = risp || !!b[0], imp = R.imp, late = max - R.n <= 1;
    const hot = late ? (inn >= 8 && gap <= 1 && risp) || (inn >= 9 && gap <= 1 && on) : imp === 2 ? (risp && inn >= 4 && gap <= 3) || (on && inn >= 7 && gap <= 2) || (inn >= 9 && gap <= 1) : imp === 1 ? (risp && inn >= 6 && gap <= 2) || (on && inn >= 8 && gap <= 2) : (risp && inn >= 7 && gap <= 2) || (on && inn >= 9 && gap <= 1);
    if (hot && R.n < max) R.n++;
    else {   // 이 회까지 장면이 모자라면 문턱을 낮춘다. 승부처 횟수(R.n)에는 넣지 않아 나중에 오는 진짜 승부처를 막지 않는다
      const k = R.n + R.m, need = HL_MIN[hl], lastOne = k + 1 >= need && need > 1; if (k >= need) return null;
      const at = lastOne ? 7 : 4 + k; if (!((inn >= at && risp && gap <= 4) || (inn >= at + 1 && on) || (!lastOne && inn >= at + 2))) return null; R.m++;
    }
    return cardOf(v, imp === 2 ? 2 : 0, 1);
  }
  function cardOf(v, lvl, hot) {   // 지시 카드 (hot: 승부처)
    const my = v.mine, inn = v.inn, diff = v.score[my] - v.score[1 - my], b = v.base, on = !!(b[0] || b[1] || b[2]);
    return { off: v.half === my, lvl, ev: hot ? 0 : 1, sit: `${inn}회${v.half ? '말' : '초'} ${v.outs}사 ${on ? [b[0] && '1', b[1] && '2', b[2] && '3'].filter(Boolean).join('·') + '루' : '주자 없음'} · ${diff > 0 ? `${diff}점 앞섬` : diff < 0 ? `${-diff}점 뒤짐` : '동점'}` };
  }
  function half(lg, R0, hl) {   // 반 이닝 (또는 승부처까지) 돌린다 → 'hot' | 'done' | 'on'
    const R = R0 || Mgr._t.R(), g = R.g, v = g.v, h0 = v.inn * 2 + v.half;
    for (let i = 0; i < 400; i++) {
      if (v.done) return 'done';
      const k = v.log.length; if (k !== R.key) { R.key = k; const d = decide(lg, v, R0, hl); if (d) { R.dn = d; return 'hot'; } }
      if (g.it.next().done || v.done) return 'done'; v.alert = null; if (v.inn * 2 + v.half !== h0) return 'on';
    }
    return 'on';
  }
  function openHot(lg) {
    const g = R.g, J = g.J, at = J.hot ? J.hot.at : g.v.log.length, pp = R.pp, own = (w, from) => { for (const e of g.v.log.slice(from)) if (e.pa) { R.did.push(e); break; } };
    let mark = at, cur = R.dn; R.hot = 0; R.fs = 0; R.pp = null; if (!J.hot && R.dn) J.hot = { d: R.dn, at };
    ModesUI.mgOpen({ g, lg, d: R.dn,
      all: () => allOn(lg), ask() { R.ask = R.ask ? 0 : 1; }, asked: () => !!(R && R.ask), skip() { R.fs = 1; },
      next(w, f) { if (cur) own(w, mark); mark = g.v.log.length; const k = g.v.log.length; R.key = k; let d = decide(lg, g.v); if (!d && (R.ask || f) && !g.v.done && !g.v.over && g.v.outs < 3 && g.v.batter()) d = cardOf(g.v, 0); if (d) R.ask = 0; cur = d; J.hot = d ? { d, at: k } : null; jSave(); return d; },
      off() { R.off = true; },
      hold(w) { R.w = w; R.pause = 1; R.on = 0; GG().App.view = 'x-league'; X.mode = 'lg'; V.tab = 'home'; V.page = null; save(true); GG().render(); window.scrollTo(0, 0); },   // 경기 도중 나가기
      fin(w) { ModesUI.mgFin(w); if (cur && g.v.log.length > mark) own(null, mark); },
      back(box) {
        if (cur && g.v.log.length > mark) own(null, mark); J.hot = null; GG().App.view = 'x-league'; X.mode = 'lg'; if (g.v.done) endGame(lg);
        GG().render(); window.scrollTo(0, 0); if (R) go();
      } });
    if (pp) ModesUI.mgPitchAt(pp); jSave();
  }
  const A_KO = { '1B': '안타', '2B': '2루타', '3B': '3루타', HR: '홈런', BB: '볼넷', IBB: '고의사구', HBP: '몸에 맞는 공', K: '삼진', GO: '땅볼', FO: '뜬공', SF: '희생플라이', E: '상대 실책', DP: '병살타', BUNT: '번트', BUNTF: '번트 실패' };
  // 지나간 경기 설명
  function story(lg, box, log) {
    const my = lg.my, me = box.a === my ? 0 : 1, ms = box.sc[me], os = box.sc[1 - me], P = id => (who(lg, id) || {}).name || '', at = e => `${e.inn}회${e.half ? '말' : '초'}`, out = [];
    const W = box.win == null ? -1 : box.win === box.a ? 0 : 1; let dec = null, prev = 0, big = null, inn = {};
    for (const e of log) { if (!e.sc) continue; const df = e.sc[0] - e.sc[1]; if (e.pa && W >= 0) { const a = W ? -prev : prev, b = W ? -df : df; if (a <= 0 && b > 0) dec = e; } if (e.pa && e.pa.sc && e.pa.sc.length) { const k = `${e.inn}|${e.half}`; inn[k] = (inn[k] || 0) + e.pa.sc.length; if (!big || inn[k] > big[1]) big = [e, inn[k]]; } prev = df; }
    if (dec) { const mine = (box.a === my ? 0 : 1) === dec.t || dec.half === me; out.push(`${at(dec)} ${P(dec.pa.b)}의 ${A_KO[dec.pa.a] || '타석'}${dec.pa.a === 'HR' ? '으로' : '로'} ${W === me ? '우리가 앞서 나갔고 끝까지 지켰다' : '리드를 내준 뒤 따라잡지 못했다'}.`); }
    if (big && big[1] >= 3) out.push(`${at(big[0])}에 ${big[0].half === me ? `우리가 ${big[1]}점을 몰아쳤다` : `${big[1]}점을 한꺼번에 내줬다`}.`);
    const B = (box.b[my] || []).slice().sort((a, b) => (b[4] + b[7] * 3 + b[11] * 1.2) - (a[4] + a[7] * 3 + a[11] * 1.2))[0]; if (B && B[4] + B[7] * 2 + B[11] >= 3) out.push(`${P(B[0])} ${B[3]}타수 ${B[4]}안타${B[7] ? ` ${B[7]}홈런` : ''}${B[11] ? ` ${B[11]}타점` : ''}.`);
    const Q = (box.p[my] || []), sp = Q.find(r => r[9]); if (sp) out.push(`선발 ${P(sp[0])} ${Math.floor(sp[1] / 3)}${sp[1] % 3 ? '⅓⅔'[sp[1] % 3 - 1] : ''}이닝 ${sp[10]}자책 ${sp[6]}삼진${sp[8] === 'W' ? ' 승리' : sp[8] === 'L' ? ' 패전' : ''}.`);
    const sv = Q.find(r => r[8] === 'S'); if (sv) out.push(`${P(sv[0])} 세이브.`);
    return out;
  }
  // ---------- 감독 인터뷰 (빌드 128 사용자 요청) ----------
  //   연승·연패·대패·끝내기·가을야구·친정팀(전 소속팀)과의 경기 같은 날에만 기자가 묻는다. 답에 따라 선수 기분·신뢰도·커뮤니티 반응이 달라진다
  //   G.iv = { d 마지막 날, no 연달아 사양한 수, q: { 질문 종류: 마지막 날 }, L: [[날짜, 제목, 내 답]] } · G.vow = { k: run|champ|ps, y, n, need, w, l } 공개 약속
  const IVC = { gap: 13, same: 45, keep: 12, run: [6, 4] };
  // 답: [값, 말, 태도]. 태도 = shield 감싸기 · own 내 책임 · blame 따끔하게 · team 선수 덕 · star 한 선수 칭찬 · calm 차분하게 · hard 긴장 · run/champ/ps 약속
  const IVN = ['no', '오늘은 인터뷰를 사양하겠다고 한다', 'no'], IVQ = {
    lose: { t: x => `🎤 ${x.n}연패, 기자들이 기다린다`, q: ['연패가 {n}경기로 길어졌습니다. 원인을 무엇으로 보십니까?', '{n}연패입니다. 팬들의 걱정이 큽니다. 한 말씀 부탁드립니다.', '벌써 {n}연패인데, 분위기를 바꿀 방법이 있습니까?'], a: [['own', '"모두 제 책임입니다. 선수들은 잘하고 있습니다."', 'own'], ['blame', '"프로라면 이런 경기를 해서는 안 됩니다. 선수들도 느껴야 합니다."', 'blame'], ['run', '"다음 6경기에서 4승 이상 하겠습니다. 지켜봐 주십시오."', 'run'], IVN] },
    win: { t: x => `🎤 ${x.n}연승, 비결을 묻는다`, q: ['{n}연승입니다. 비결이 무엇입니까?', '{n}연승으로 팀 분위기가 아주 좋아 보입니다. 가장 고마운 선수가 있다면요?', '지금 기세라면 더 높은 곳도 보일 것 같습니다. 어떻게 보십니까?'], a: [['team', '"선수들이 만든 결과입니다. 저는 지켜봤을 뿐입니다."', 'team'], ['star', x => `"요즘 ${x.p} 선수가 정말 잘해 주고 있습니다."`, 'star'], ['hard', '"아직 아무것도 이룬 게 없습니다. 들뜨면 안 됩니다."', 'hard'], ['run', '"이 기세로 다음 6경기도 4승 이상 하겠습니다."', 'run'], IVN] },
    rout: { t: x => `🎤 ${x.o}전 대패 뒤 인터뷰`, q: ['{s}, 큰 점수 차로 졌습니다. 오늘 경기를 어떻게 보셨습니까?', '{o}에 {s}로 졌습니다. 선수들에게 어떤 이야기를 하셨습니까?'], a: [['shield', '"144경기 중 한 경기입니다. 오늘은 빨리 잊겠습니다."', 'shield'], ['own', '"제 준비가 부족했습니다. 팬들께 죄송합니다."', 'own'], ['blame', '"집중력이 없었습니다. 내일 라인업에 변화를 줄 수도 있습니다."', 'blame'], IVN] },
    walk: { t: () => '🎤 끝내기 승리 뒤 인터뷰', q: ['{o}을(를) 상대로 짜릿한 끝내기 승리입니다. 소감이 어떠십니까?', '끝내기로 이겼습니다. 마지막 순간 어떤 생각을 하셨습니까?'], a: [['team', '"끝까지 포기하지 않은 선수들이 자랑스럽습니다."', 'team'], ['star', x => `"${x.p} 선수를 믿었습니다. 해낼 줄 알았습니다."`, 'star'], ['hard', '"이기긴 했지만 쉽게 갈 수 있는 경기였습니다. 고칠 점이 많습니다."', 'hard'], IVN] },
    old: { t: x => `🎤 ${x.home ? '친정팀' : '전 소속팀'} ${x.o}과(와)의 경기를 앞두고`, q: ['오늘은 {h} {o}을(를) 만납니다. 특별한 마음이 있으십니까?', '{o} 팬들도 감독님을 기억하고 있습니다. 어떤 기분이십니까?'], a: [['calm', '"똑같은 한 경기입니다. 평소처럼 준비했습니다."', 'calm'], ['thx', x => `"${x.o} 팬들께는 늘 감사한 마음입니다. 그래도 이기러 왔습니다."`, 'team'], ['bold', '"꼭 이기고 싶습니다. 선수들도 제 마음을 알 겁니다."', 'fire'], IVN] },
    open: { t: () => '🎤 개막 미디어데이', q: ['개막이 내일입니다. 올해 목표를 말씀해 주십시오.', '새 시즌을 앞둔 각오를 들려주십시오.'], a: [['champ', '"우승입니다. 다른 목표는 없습니다."', 'champ'], ['ps', '"가을야구는 꼭 가겠습니다."', 'ps'], ['calm', '"한 경기 한 경기 최선을 다하겠습니다."', 'calm'], IVN] },
    half: { t: x => `🎤 시즌 절반, ${x.rk}위를 돌아본다`, q: ['시즌 절반을 {rk}위로 마쳤습니다. 전반기를 어떻게 평가하십니까?', '지금 순위는 {rk}위입니다. 남은 절반은 어떻게 풀어 가시겠습니까?'], a: [['team', '"선수들이 힘든 일정을 잘 버텨 줬습니다."', 'team'], ['hard', '"아직 부족합니다. 후반기에는 더 독하게 하겠습니다."', 'hard'], ['calm', '"순위표는 마지막 날에 보겠습니다."', 'calm'], IVN] },
    post: { t: () => '🎤 가을야구를 앞둔 기자회견', q: ['정규시즌 {rk}위로 가을야구에 나섭니다. 각오를 들려주십시오.', '가을야구를 기다린 팬들께 한 말씀 부탁드립니다.'], a: [['champ', '"여기까지 온 이상 우승하겠습니다."', 'champ'], ['team', '"선수들이 여기까지 데려와 줬습니다. 마음껏 즐기라고 했습니다."', 'team'], ['hard', '"한 번 지면 끝이라는 마음으로 준비했습니다."', 'hard'], IVN] },
    trophy: { t: () => '🎤 우승 감독 인터뷰', q: ['우승을 축하드립니다! 지금 가장 먼저 떠오르는 사람은 누구입니까?', '드디어 정상에 섰습니다. 소감을 들려주십시오.'], a: [['team', '"선수들입니다. 이 우승은 모두 선수들의 것입니다."', 'team'], ['fan', '"기다려 주신 팬들께 이 우승컵을 바칩니다."', 'fan'], ['star', x => `"${x.p} 선수가 없었다면 여기까지 못 왔습니다."`, 'star']] },
  };
  const ivOn = lg => (lg.G.set.iv || 'on') === 'on', ivOf = lg => lg.G.iv || (lg.G.iv = { d: '', no: 0, q: {}, L: [] });
  const ivTx = (s, x) => typeof s === 'function' ? s(x) : s.replace(/\{(\w+)\}/g, (m, k) => x[k] == null ? '' : x[k]);
  function ivAsk(lg, k, x, big) {   // big: 자주 없는 큰일은 간격을 따지지 않는다
    if (!ivOn(lg) || lg.G.out || lg.G.end || needs(lg).length) return false; const I0 = ivOf(lg), d = lg.G.w.date, Q = IVQ[k];
    if (!big && ((I0.d && L.dayDiff(I0.d, d) < IVC.gap) || (I0.q[k] && L.dayDiff(I0.q[k], d) < IVC.same))) return false;
    const R9 = rng(lg, `iv|${k}|${d}`), A = Q.a.filter(a => !(a[0] === 'star' && !x.p) && !(a[2] === 'run' && (lg.G.vow || M.nowDay(lg) > 134))); I0.d = I0.q[k] = d;
    ask(lg, { cat: '구단', from: '구단 홍보팀', title: Q.t(x), body: `기자: "${ivTx(Q.q[Math.floor(R9() * Q.q.length)], x)}"\n\n답에 따라 선수단 분위기와 구단, 팬들의 반응이 달라집니다.` }, 'iv', A.map(a => [a[0], ivTx(a[1], x)]), { k, p: x.id || null, o: x.o || '' });
    return true;
  }
  const ivTop = (lg, ids) => { const A = ids.map(id => who(lg, id)).filter(p => p && !p.filler); return A[0] ? { p: A[0].name, id: A[0].id } : {}; };
  function ivHot(lg) {   // 요즘 가장 잘하는 1군 선수
    return ivTop(lg, [...luIds(lg)].map(id => [id, M.moOf ? M.moOf(lg, id) : 50]).sort((a, b) => b[1] - a[1]).map(a => a[0]));
  }
  function ivGame(lg, x, post, box, log) {   // 경기가 끝난 뒤
    vowGame(lg, x, post); if (!ivOn(lg)) return; const o = tn(lg, x.o), sc = `${x.s[0]} 대 ${x.s[1]}`, c = lg.cur;
    if (post) { if (c.phase === 'done' && c.champion === lg.my) ivAsk(lg, 'trophy', Object.assign({ o }, ivHot(lg)), 1); return; }
    const A = lg.G.rec, w = x.s[0] > x.s[1], l = x.s[0] < x.s[1]; let n = 0; for (let i = A.length - 1; i >= 0; i--) { const r = A[i]; if (r.p || (w ? r.s[0] <= r.s[1] : r.s[0] >= r.s[1])) break; n++; }
    const last = log && log[log.length - 1], me = x.h, wk = w && me === 1 && last && last.half === 1 && last.inn >= 9 && last.pa && last.pa.sc && last.pa.sc.length ? ivTop(lg, [last.pa.b]) : null;
    if (l && n >= 4) ivAsk(lg, 'lose', { n, o }); else if (w && n >= 5) ivAsk(lg, 'win', Object.assign({ n, o }, ivHot(lg))); else if (wk) ivAsk(lg, 'walk', Object.assign({ o }, wk)); else if (l && x.s[1] - x.s[0] >= 9) ivAsk(lg, 'rout', { o, s: sc });
  }
  function ivPre(lg) {   // 경기 전날: 내일 만나는 팀이 친정팀이나 예전에 맡았던 팀이면
    if (!ivOn(lg) || lg.cur.phase !== 'reg' || !lg.cur.day) return; const g = myG(lg), G = lg.G; if (!g || gameDate(lg) !== L.addDays(G.w.date, 1)) return; const o = g[0] === lg.my ? g[1] : g[0], home = !!(G.pl && G.pl.home === o), was = G.path.some(p => p[0] === o); if (!home && !was) return;
    const I0 = ivOf(lg), key = `old${lg.year}`; if (I0.o === key + o) return; if (ivAsk(lg, 'old', { o: tn(lg, o), home, h: home ? '선수로 뛰던 친정팀' : '예전에 맡으셨던' })) I0.o = key + o;
  }
  // 공개 약속: 지키면 신뢰도가 오르고, 못 지키면 떨어진다
  const VOW = { run: '6경기에서 4승 이상', champ: '우승', ps: '가을야구 진출' }, VOWT = { run: [4, -4], champ: [6, -3], ps: [3, -4] };
  function vowEnd(lg, ok) {
    const V0 = lg.G.vow; if (!V0) return; delete lg.G.vow; if (ok) lg.G.kept = (lg.G.kept || 0) + 1; const t = VOWT[V0.k][ok ? 0 : 1], T0 = VOW[V0.k]; addTrust(lg, t, ok ? `공개 약속을 지킴 (${T0})` : `공개 약속을 못 지킴 (${T0})`); for (const id of luIds(lg)) setMood(lg, id, ok ? 5 : -3);
    say(lg, { cat: '구단', from: '구단 홍보팀', title: ok ? `🤝 약속을 지켰습니다 — ${T0}` : `😓 약속을 지키지 못했습니다 — ${T0}`, body: `${V0.k === 'run' ? `약속한 뒤 성적: ${V0.w}승 ${V0.l}패\n` : ''}${ok ? '감독님 말씀이 그대로 이루어졌습니다. 선수들도 자신감을 얻었습니다.' : '언론이 감독님의 지난 인터뷰를 다시 꺼냈습니다. 선수단 분위기도 조금 가라앉았습니다.'} (신뢰도 ${t > 0 ? '+' : '−'}${Math.abs(t)})` });
    Fans.ev(lg.G.w, 'miv', { t: lg.my, m: lg.G.name, e: ok ? 'kept' : 'broke', x: T0 });
  }
  function vowGame(lg, x, post) {
    const V0 = lg.G.vow; if (!V0) return; if (V0.y !== lg.year) { delete lg.G.vow; return; } if (V0.k !== 'run' || post) return;
    if (x.s[0] > x.s[1]) V0.w++; else if (x.s[0] < x.s[1]) V0.l++; V0.n--; if (V0.w >= V0.need) vowEnd(lg, true); else if (V0.w + V0.n < V0.need) vowEnd(lg, false);
  }
  function vowSeason(lg, when) {   // when: 'reg' 정규시즌 끝 · 'end' 시즌 끝
    const V0 = lg.G.vow; if (!V0) return; if (V0.y !== lg.year) { delete lg.G.vow; return; } if (V0.k === 'run') { if (when === 'reg') delete lg.G.vow; return; } if (V0.k === 'ps') { if (when === 'reg') vowEnd(lg, (M.leagueStandings(lg).find(s => s.id === lg.my) || {}).rank <= 5); return; } if (when === 'end') vowEnd(lg, lg.cur.champion === lg.my);
  }
  const vowTxt = lg => { const V0 = lg.G.vow; return V0 && V0.y === lg.year ? V0.k === 'run' ? `🎤 약속: ${V0.need}승 (지금 ${V0.w}승 ${V0.l}패, ${V0.n}경기 남음)` : `🎤 약속: ${VOW[V0.k]}` : ''; };
  function ivAns(lg, m, v, D, add) {
    const Q = IVQ[D.k], a = Q && Q.a.find(z => z[0] === v), tone = a ? a[2] : 'no', I0 = ivOf(lg), G = lg.G, ids = [...luIds(lg)], all = n => ids.forEach(id => setMood(lg, id, n)), p = D.p && who(lg, D.p), q = String(m.ans || '').replace(/^"|"$/g, '');
    if (tone === 'no') { I0.no++; if (I0.no >= 3) { addTrust(lg, -1, '인터뷰를 거듭 사양함'); I0.no = 0; add('기자들이 빈손으로 돌아갔다. 인터뷰를 거듭 사양하자 구단이 난처해한다. (신뢰도 −1)'); } else add('기자들이 빈손으로 돌아갔다.'); return; }
    I0.no = 0; I0.L.unshift([G.w.date, m.title.replace(/^🎤 /, ''), m.ans]); if (I0.L.length > IVC.keep) I0.L.length = IVC.keep; let e = 'good', t = '';
    if (tone === 'own') { all(4); addTrust(lg, -1, '인터뷰에서 책임을 떠안음'); t = '선수들이 감독의 말을 전해 듣고 고마워한다. 구단은 조금 걱정하는 눈치다. (신뢰도 −1)'; }
    else if (tone === 'shield') { all(3); t = '라커룸 분위기가 가라앉지 않았다.'; }
    else if (tone === 'team') { all(3); t = '선수들이 기사를 돌려 보며 웃었다.'; }
    else if (tone === 'fan') { all(2); addTrust(lg, 2, '팬에게 우승을 바침'); t = '팬들의 반응이 뜨겁다. 구단도 흐뭇해한다. (신뢰도 +2)'; }
    else if (tone === 'blame') { all(-4); addTrust(lg, 1, '선수단에 긴장감을 줌'); e = 'blame'; const up = rng(lg, 'ivb|' + m.id)() < 0.5; if (up) ids.forEach(id => M.moAdd(lg, id, 3)); t = up ? '라커룸이 조용해졌다. 몇몇 선수는 이를 악물고 특별 훈련에 나섰다. (신뢰도 +1)' : '라커룸이 조용해졌다. 서운해하는 선수도 있다. (신뢰도 +1)'; }
    else if (tone === 'hard') { all(-1); addTrust(lg, 1, '방심하지 않는 태도'); t = '선수들이 다시 긴장한다. 구단은 믿음직하다고 평가했다. (신뢰도 +1)'; }
    else if (tone === 'star') { if (p) { setMood(lg, p.id, 14); M.moAdd(lg, p.id, 4); } t = p ? `${p.name} 선수의 표정이 한층 밝아졌다.` : '선수단이 고마워한다.'; }
    else if (tone === 'fire') { all(1); ids.forEach(id => M.moAdd(lg, id, 2)); e = 'bold'; t = '선수들도 이번 경기만큼은 꼭 잡자고 뜻을 모았다.'; }
    else if (/^(run|champ|ps)$/.test(tone)) { G.vow = tone === 'run' ? { k: 'run', y: lg.year, n: IVC.run[0], need: IVC.run[1], w: 0, l: 0 } : { k: tone, y: lg.year }; all(2); e = 'bold'; t = `기사 제목으로 크게 실렸다. 약속을 지키면 신뢰도가 오르고, 지키지 못하면 떨어진다.\n\n■ 공개 약속: ${VOW[tone]}`; }
    else { all(1); e = 'calm'; t = '무난한 인터뷰였다.'; }
    add(t); Fans.ev(G.w, 'miv', { t: lg.my, m: G.name, e, x: q });
  }
  function endGame(lg) {
    const g = R.g, w = lg.G.w, c = lg.cur, post = c.phase === 'post', date = R.d; w.date = date > w.date ? date : w.date;
    g.finish(); const box = g.v.box, me = box.a === lg.my ? 0 : 1; ptGame(lg, box); const x = { d: date, id: g.id, o: me ? box.a : box.h, h: me, s: [box.sc[me], box.sc[1 - me]], t: story(lg, box, g.v.log) };
    if (g.title) x.p = g.title; if (R.did.length) x.k = R.did.slice(0, 6).map(e => `${e.inn}회 ${(who(lg, e.half === me ? e.pa.b : e.pa.p) || {}).name || ''}: ${e.half === me ? A_KO[e.pa.a] || e.pa.a : `상대 ${A_KO[e.pa.a] || e.pa.a}`}${e.pa.sc && e.pa.sc.length ? ` (${e.pa.sc.length}점)` : ''}`);
    lg.G.rec.push(x); R.L.unshift(x); R.g = null; R.w = null; R.hot = 0; lg.G.J = null; R.cnt = (R.cnt || 0) + 1; if (R.one) halt(); grMail(lg, x, post, box); teamNews(lg); injMail(lg); ivGame(lg, x, post, box, g.v.log);
    if (!post) {
      L.plgMg(w, lg, L.mgDay); if (c.day === L.bkDay(lg)) { ivAsk(lg, 'half', { rk: M.leagueStandings(lg).find(s => s.id === lg.my).rank }, 1); L.plgNews(w, lg, 'half'); if (R.mode === 'auto') halt(); }
      if (R.mode === 'ser' && (c.phase !== 'reg' || (M.nextOpp(lg) || {}).opp !== x.o)) halt();
    } else {
      if (c.phase === 'done') L.plgNews(w, lg, 'ks'); R.ps = 1; halt();   // 가을야구는 한 경기마다 멈춘다
      if (c.phase === 'done' && c.champion === lg.my) lg.G.champ = { t: '한국시리즈 우승!', sub: `${lg.year}년 · ${lg.club.name}`, msg: `${lg.G.name} 감독이 선수들과 함께 우승컵을 번쩍 들어 올렸다!`, cup: g.champ && !g.cup && !R.skip && !R.off && x.k ? g.champ : null };
    }
    if (R.cnt % 12 === 0) save(true);
  }
  // ---------- 진행 ----------
  const mustNx = lg => lg.G.w.mail.filter(m => m.mg1 && !m.read && !m.spoil).sort((a, b) => a.id - b.id)[0] || null;   // 아직 안 본 큰 소식 (오래된 것부터)
  // o.one: 오늘 경기 하나만 · o.skip: 그 경기를 화면 없이 끝까지
  function start(mode, o) {
    const lg = load(); if (!lg) return; o = o || {}; if (R && R.lg !== lg) { clearTimeout(R.timer); R = null; } if (R && R.on && !R.pause) return;
    if (hurtGo(lg)) return;
    if (lg.G.set.sk) { const q = luNeed(lg); if (q) answer(lg, q.id, 'ok'); if (R && R.g && !o.live) o = Object.assign({}, o, { skip: 1 }); }   // 경기도 스킵 (사용자 요청): 저장해 둔 라인업으로 바로
    const ln = luNeed(lg); if (ln && !(R && R.g)) { if (R) R = null; V.tab = 'home'; V.page = 'art'; V.art = ln.id; ln.read = true; GG().render(); window.scrollTo(0, 0); return; }   // 라인업 확정부터
    if (R && R.g) {   // 하던 경기 이어서 (승부처 화면에서 나갔으면 그 화면부터)
      const w = R.w; R.w = null; R.pause = 0; R.on = 1; R.halt = 0; V.page = null; R.skip = o.skip ? 1 : 0; R.live = o.live ? 1 : R.live; R.ov = R.skip; R.wt = 0; if (o.skip) { if (w) w.mg.fin(w); R.one = 1; GG().render(); window.scrollTo(0, 0); L.loading(true, R.d); go(80); return; }
      if (w) { ModesUI.mgResume(w); return; } GG().render(); window.scrollTo(0, 0); go(); return;
    }
    lrFix(lg); const er = M.checkLineup ? I().lineupErrs(lg) : []; if (er.length && ['reg', 'post'].indexOf(lg.cur.phase) >= 0) { X.msg = er[0]; V.tab = 'lu'; V.page = null; GG().render(); return; }
    if (!o.one) { const m = mustNx(lg); if (m) { V.tab = 'home'; V.page = 'art'; V.art = m.id; m.read = true; save(true); GG().render(); window.scrollTo(0, 0); return; } }
    if (needs(lg).some(m => m !== luNeed(lg))) { X.msg = '답할 연락부터 답해야 진행된다'; V.tab = 'home'; V.page = null; GG().render(); window.scrollTo(0, 0); return; }
    R = { live: o.live ? 1 : 0, s0: snap(lg), n: 0, on: 1, lg, mode: mode || lg.G.mode, one: o.one ? 1 : 0, skip: o.skip ? 1 : 0, ov: 1, tgt: lg.G.tgt, L: [], halt: 0, g: null, seq: lg.G.w.mailSeq, d0: lg.G.w.date, t0: Date.now(), nid: lg.G.w.mailSeq }; if (R.mode === 'date' && !R.one && !(R.tgt > lg.G.w.date)) { R = null; modeSheet(); return; }
    hallDone(lg); hallStop(); V.page = null; GG().render(); window.scrollTo(0, 0); L.loading(true, lg.G.w.date); go(80);
  }
  const pace = () => { const n = R.n = (R.n || 0) + 1; return n <= 8 ? 60 : n <= 20 ? 25 : 4; };   // 2026-12-23 (사용자 요청): 날짜가 하루씩 넘어가는 게 보이게. 길게 돌리면 뒤로 갈수록 빨라진다
  const go = ms => { if (R && !R.timer) R.timer = setTimeout(tick, ms || 10); };
  function tick() {
    if (!R) return; R.timer = null; const lg = load(); if (!lg || lg !== R.lg || GG().App.view !== 'x-league') { L.loading(false); if (R.g && lg === R.lg) { R.pause = 1; R.on = 0; save(true); } else if (lg === R.lg) stop(true); else R = null; return; }
    if (R.pause) { R.on = 0; save(true); GG().render(); return; }
    let sk = !!lg.G.set.sk && !R.live, gk = false; const hold = d => { if (R.ov) L.loading(true, d); else paint(lg); };
    try {
      if (R.g && R.skip) {   // 경기 스킵: 로딩 화면을 잠깐 보여 준 뒤 결과
        if (!R.wt) { R.wt = 1; hold(R.d); R.timer = setTimeout(tick, 900); return; } R.wt = 0; endGame(lg); stop(); return;
      }
      if (!R.g) {   // 날짜를 조금씩 넘기며 로딩 화면의 날짜를 바꾼다. 금방 끝나도 로딩 화면은 잠깐 보여 준다
        let ok = false; if (!R.pd) {
          const r = R.halt ? 'stop' : advance(lg, 1); if (r === 'more') { hold(lg.G.w.date); R.timer = setTimeout(tick, pace()); return; }
          if (r === 'game' && gsSkip(lg)) { sk = gk = true; R.ov = 1; }
          if (r === 'game' && M.myHurt(lg).length && !(pendG(lg) || {}).on) { R.hurt = 1; R.pd = 1; if (R.mode === 'auto' && !R.one) luMail(lg, !sk); }   // 다친 선수가 라인업에 있으면 멈춘다 (2026-12-23 사용자 요청)
          else if (r === 'game' && srAsk(lg)) R.pd = 1;   // 지친 선발의 차례: 누구를 내보낼지 먼저 묻는다
          else if (r === 'game') { luMail(lg, R.mode === 'auto' && !R.one && !sk); if (R.one || sk || R.mode !== 'auto') ok = beginGame(lg); }   // 자동 진행은 경기 날에 멈춘다 (인생모드처럼 [경기 시작] · [경기 스킵])
          if (!ok) R.pd = 1;
        }
        if (!ok) { const left = 900 - (Date.now() - (R.t0 || 0)); if (left > 0 && (!R.cnt || sk)) { R.t0 = 0; hold(lg.G.w.date); R.timer = setTimeout(tick, left); return; } stop(); return; }
        if (R.skip) { R.timer = setTimeout(tick, 0); return; }
        if (sk) { endGame(lg); if (R.mode === 'auto' && !gk) halt(); hold(lg.G.w.date); R.timer = setTimeout(tick, pace()); return; }   // 경기도 스킵: 로딩 화면 그대로, 결과는 소식함으로
        R.lv = 1; if (R.ov) { R.ov = 0; L.loading(false); GG().render(); }
        if (!R.g.v.log.some(e => e.pa)) { scene(lg, 'fsHi', R.g.v, 10); return; }   // 경기 전 인사
        if (R.hot) { openHot(lg); return; }
      }
      if (R.hot) { openHot(lg); return; }
      if (allOn(lg)) {   // 모두 진행: 경기 화면을 연 채로 끝까지
        const v = R.g.v, k = v.log.length; R.dn = null; if (k !== R.key) { R.key = k; R.dn = decide(lg, v); } if (R.dn) R.g.J.hot = { d: R.dn, at: k }; openHot(lg); return;
      }
      const r = half(lg); if (r === 'hot') { R.hot = 1; R.g.J.hot = { d: R.dn, at: R.g.v.log.length }; paint(lg); R.timer = setTimeout(tick, 350); return; }
      if (r === 'done') { const g = R.g, v = g.v, won = !g.cup && !g.champ && v.score[v.mine] > v.score[1 - v.mine]; paint(lg); endGame(lg); if (won) { scene(lg, 'fsWin', v, 200); return; } }
      paint(lg);
      R.timer = setTimeout(tick, r === 'done' ? SPD[lg.G.set.spd][1] * 4 : SPD[lg.G.set.spd][1]);
    } catch (e) { console.error('감독 진행', e); X.msg = '진행하다 문제가 생겨 멈췄다: ' + e.message; lg.G.J = null; stop(); }
  }
  // 경기 전 인사 · 승리 장면을 보여 주는 동안 진행을 멈췄다가 이어 간다
  function scene(lg, k, v, ms) {
    const R1 = R, col = id => id === lg.my ? lg.club.color : (lg.teams.find(t => t.id === id) || {}).color || '#3d4a5c'; R.timer = setTimeout(() => {}, 1e8);
    GG().fieldScene(GG()[k](v, v.sides.map(s => tn(lg, s.tid)), v.sides.map(s => col(s.tid)), T.hash(lg.G.name)), () => { if (R !== R1) return; clearTimeout(R.timer); R.timer = null; go(ms); });
  }
  function stop(quiet) {   // 진행이 끝났다
    const lg = load(); L.loading(false); if (!R) return; clearTimeout(R.timer); const R0 = R, L0 = R.L, seq = R.seq; R = null; if (!lg) return; save(); if (quiet) return; V.tab = 'home'; V.page = null;
    const m = needs(lg).length || pendG(lg) ? null : lg.G.w.mail.filter(x => x.id > seq && !x.read && x.mg1).sort((a, b) => a.id - b.id)[0]; if (m) { V.page = 'art'; V.art = m.id; m.read = true; }
    GG().render(); window.scrollTo(0, 0); if (!lg.G.champ) { const n = L.dayDiff(R0.s0.d, lg.G.w.date); if (R0.ps) psPop(lg, L0[0]); else if (L0.length >= 2 || (L0.length ? n >= 3 : n >= 7)) sumPop(lg, R0.s0, L0); else if (L0[0]) resPop(lg, L0[0]); } champ(lg); if (R0.hurt && !V.page && !lg.G.champ) hurtGo(lg);
  }
  function hurtGo(lg) {   // 다친 선수를 빼고 채우기 전에는 경기를 못 한다 → 라인업으로 보낸다
    if ((R && R.g) || (pendG(lg) || {}).on || !gameDate(lg) || gameDate(lg) > lg.G.w.date) return false; const H = M.myHurt(lg); if (!H.length) return false;
    if (R) { clearTimeout(R.timer); R = null; L.loading(false); } X.msg = `🚑 다친 선수가 라인업에 있다: ${H.map(h => `${h.name}(${h.at})`).join(', ')}. 빼고 그 자리를 채워야 경기를 할 수 있다`; V.tab = 'lu'; V.page = null; X.lsub = null; GG().render(); window.scrollTo(0, 0); return true;
  }
  // ---------- 2026-12-23 (사용자 요청): 경기도 스킵으로 지나온 기간 결산 (인생모드와 같은 자리) ----------
  const rankOf = lg => M.leagueStandings(lg).find(s => s.id === lg.my);
  function snap(lg) {   // 진행을 시작할 때 적어 두고, 끝났을 때와 비교한다 (저장 안 함)
    const S0 = {}; for (const id of (lg.own || []).concat(Object.keys(lg.cards))) { const s = lg.cur.stats[id]; if (s) S0[id] = { b: Object.assign({}, s.b), p: Object.assign({}, s.p) }; }
    const s = rankOf(lg); return { d: lg.G.w.date, y: lg.year, rk: s.w + s.l ? s.rank : 0, tr: Math.round(trust(lg)), seq: lg.G.w.mailSeq, S: S0, inj: Object.assign({}, lg.cur.inj || {}) };
  }
  function perStat(lg, s0) {   // 기간 성적 = 지금 − 시작할 때
    const B = [], P = []; if (s0.y !== lg.year) return { B, P };
    for (const id of (lg.own || []).concat(Object.keys(lg.cards))) {
      const s = lg.cur.stats[id], q = s0.S[id] || {}, p = who(lg, id); if (!s || !p) continue; const df = (a, b) => { const o = {}; for (const k in a || {}) if (typeof a[k] === 'number') o[k] = a[k] - ((b && b[k]) || 0); return o; };
      const b = df(s.b, q.b), t = df(s.p, q.p);
      if (b.PA > 0) B.push([p, b, (b.H || 0) * 0.6 + (b.HR || 0) * 2 + (b.RBI || 0) * 0.7 + (b.BB || 0) * 0.3 - ((b.AB || 0) - (b.H || 0)) * 0.12]);
      if (t.outs > 0) P.push([p, t, t.outs * 0.35 - (t.ER || 0) * 1.6 + (t.W || 0) * 2 + (t.SV || 0) * 2 + (t.SO || t.K || 0) * 0.15]);
    }
    const f = (a, b) => b[2] - a[2]; return { B: B.sort(f).slice(0, 3), P: P.sort(f).slice(0, 3) };
  }
  const avg3 = (h, ab) => ab ? (h / ab).toFixed(3).replace(/^0/, '') : '-', ip = o => `${Math.floor(o / 3)}${o % 3 ? `⅓⅔`[o % 3 - 1] : ''}이닝`;
  const bTx = b => `${b.AB || 0}타수 ${b.H || 0}안타 (${avg3(b.H || 0, b.AB)})${b.HR ? ` · ${b.HR}홈런` : ''}${b.RBI ? ` · ${b.RBI}타점` : ''}${b.SB ? ` · ${b.SB}도루` : ''}`, pTx = p => `${p.G || 0}경기 ${ip(p.outs)} ${p.ER || 0}자책점${p.W || p.L ? ` · ${p.W || 0}승 ${p.L || 0}패` : ''}${p.SV ? ` · ${p.SV}세이브` : ''}${p.HLD ? ` · ${p.HLD}홀드` : ''}`;
  function sumPop(lg, s0, L0) {
    const w = lg.G.w, n = L.dayDiff(s0.d, w.date), W = k => L0.filter(x => rTxt(x) === k).length, s = rankOf(lg), g = s.w + s.l, T1 = perStat(lg, s0), tr = Math.round(trust(lg)), news = w.mail.filter(m => m.id > s0.seq && !m.spoil).length, inj = lg.cur.inj || {}, H = (lg.own || []).concat(Object.keys(lg.cards)).filter(id => inj[id] && inj[id] !== s0.inj[id]).map(id => who(lg, id)).filter(Boolean);
    const rf = L0.reduce((a, x) => a + x.s[0], 0), ra = L0.reduce((a, x) => a + x.s[1], 0), ln = (A, f) => A.map(([p, x]) => `<div class="small m-sumr"><b>${esc(p.name)}</b> <span class="muted">${esc(pko(p.pos))}</span><span>${f(x)}</span></div>`).join('');
    const gm = x => { const r = rTxt(x); return `<button class="m-sumg" ${lg.cur.myBox[x.id] ? `data-act="x-lg-box" data-v="${esc(x.id)}"` : 'data-noop="1"'}><span class="l-badge ${r}">${rKo[r]}</span><b class="num">${x.s[0]} : ${x.s[1]}</b><span>${x.h ? 'vs' : '@'} ${esc(tn(lg, x.o))}</span><i>${L.mdTxt(x.d)}</i></button>`; };
    const rows = [['🏆', s0.y === lg.year && s0.rk && g && s0.rk !== s.rank ? `순위 ${s0.rk}위 → ${s.rank}위 (${s.w}승 ${s.l}패${s.t ? ` ${s.t}무` : ''})` : g ? `순위 ${s.rank}위 (${s.w}승 ${s.l}패${s.t ? ` ${s.t}무` : ''})` : ''], ['🤝', tr !== s0.tr ? `구단 신뢰도 ${s0.tr} → ${tr}` : `구단 신뢰도 ${tr} 그대로`], ['🚑', H.length ? `새 부상: ${H.map(p => p.name).join(', ')}` : ''], ['✉', news ? `새 소식 ${news}건` : '']].filter(x => x[1]);
    GG().$modal.innerHTML = fixTxt(`<div class="overlay" data-act="m-close"><div class="sheet l-sheet l-sum m-sum"><h3>${L.dTxt(s0.d)} → ${L.dTxt(w.date)} · ${n}일</h3>
      ${L0.length ? `<div class="m-sumtop"><b>${L0.length}경기 ${W('W')}승 ${W('L')}패${W('T') ? ` ${W('T')}무` : ''}</b><span class="small muted">득점 ${rf} · 실점 ${ra}</span></div><div class="m-sumgs">${L0.slice(0, 6).map(gm).join('')}</div>${L0.length > 6 ? `<details><summary class="small">나머지 ${L0.length - 6}경기 보기</summary><div class="m-sumgs">${L0.slice(6, 80).map(gm).join('')}</div></details>` : ''}` : '<div class="small muted" style="padding:6px 0">이 기간에 치른 경기가 없다</div>'}
      ${T1.B.length ? `<h4>방망이가 좋았던 선수</h4>${ln(T1.B, bTx)}` : ''}${T1.P.length ? `<h4>잘 던진 투수</h4>${ln(T1.P, pTx)}` : ''}
      <div class="m-sumi">${rows.map(([i, t]) => `<div class="small">${i} ${esc(t)}</div>`).join('')}</div><button class="btn go block" data-act="m-close" style="margin-top:10px">확인</button></div></div>`);
  }
  function psPop(lg, mine) {   // 가을야구 한 경기가 끝날 때마다: 결과 · 시리즈 · 현황 보기
    const x = L.psSched(lg).filter(y => y.sc).pop(); if (!x) { if (mine) resPop(lg, mine); return; }
    const r = x.r, w = M.seriesWins(r), n = t => esc(tn(lg, t)), box = mine && lg.cur.myBox[mine.id], my = x.a === lg.my || x.h === lg.my, win = x.win === lg.my, last = r.winner && x.gi === r.games.length;
    GG().$modal.innerHTML = fixTxt(`<div class="overlay" data-act="m-close"><div class="sheet l-sheet l-respop"><div class="tiny muted">${L.dTxt(x.date)} · ${esc(r.name)} ${x.gi}차전</div><h3>${my ? `경기 결과 — ${win ? '승리' : x.win ? '패배' : '무승부'}` : '🍂 가을야구 결과'}</h3><div class="l-rpsc"><span>${n(x.a)}</span><b class="num ${x.sc[0] > x.sc[1] ? 'w' : ''}">${x.sc[0]}</b><i>:</i><b class="num ${x.sc[1] > x.sc[0] ? 'w' : ''}">${x.sc[1]}</b><span>${n(x.h)}</span></div>
      <div class="small" style="margin:8px 0;text-align:center">시리즈 <b>${n(r.hi)} ${w[0]} : ${w[1]} ${n(r.lo)}</b>${last ? `<br>${r.key === 'KS' ? `🏆 ${n(r.winner)} 한국시리즈 우승` : `${n(r.winner)} 다음 시리즈 진출`}` : ''}</div>${my && mine ? `<div class="small" style="margin:0 0 12px">${mine.t.map(esc).join('<br>')}</div>` : ''}
      <div class="row" style="gap:8px"><button class="btn" style="flex:1" data-act="m-ps">가을야구 현황</button>${box ? `<button class="btn" style="flex:1" data-act="x-lg-box" data-v="${esc(mine.id)}">박스스코어</button>` : ''}<button class="btn go" style="flex:1" data-act="m-close">확인</button></div></div></div>`);
  }
  function resPop(lg, x) {   // 경기를 스킵해도 결과는 보여 준다 (인생모드와 같은 창)
    const r = rTxt(x); GG().$modal.innerHTML = fixTxt(`<div class="overlay" data-act="m-close"><div class="sheet l-sheet l-respop"><div class="tiny muted">${L.dTxt(x.d)}${x.p ? ` · ${esc(x.p)}` : ''}</div><h3>경기 결과 — ${{ W: '승리', L: '패배', T: '무승부' }[r]}</h3><div class="l-rpsc"><span>${esc(tn(lg, lg.my))}</span><b class="num ${r === 'W' ? 'w' : ''}">${x.s[0]}</b><i>:</i><b class="num ${r === 'L' ? 'w' : ''}">${x.s[1]}</b><span>${esc(tn(lg, x.o))}</span></div><div class="small" style="margin:8px 0 12px">${x.t.map(esc).join('<br>')}</div><div class="row" style="gap:8px">${lg.cur.myBox[x.id] ? `<button class="btn" style="flex:1" data-act="x-lg-box" data-v="${esc(x.id)}">박스스코어</button>` : ''}<button class="btn go" style="flex:1" data-act="m-close">확인</button></div></div></div>`);
  }
  // 은퇴식 · 영구결번식 (bye.js, 2026-12-31): lg.G.bye = [{ k, id, name, num, line, old }] 다음에 화면이 열릴 때 차례로 보여 준다
  const byeN = (lg, id) => { const s = M.legendLine(lg, id); return s.from ? s.to - s.from + 1 : 0; };
  function byeAdd(lg, e, k) { const s = M.legendLine(lg, e.id), n = byeN(lg, e.id); (lg.G.bye || (lg.G.bye = [])).push({ k, id: e.id, name: e.name, num: e.num, av: e.av, line: Bye.line(n, s.b || {}, s.p || {}, isP(e)), old: k === 'CN' ? (lg.legends || []).filter(x => x.id !== e.id).slice(-3).map(x => ({ num: x.num, name: x.name })) : undefined }); }
  function byeRun(lg) { const q = lg.G.bye; if (!q) return; delete lg.G.bye; save(true); const next = () => { const x = q.shift(); if (x) Bye.show(Object.assign({ team: lg.club.name, color: lg.club.color, seed: x.av || (T.hash(String(x.id)) % 99991) + 1, npc: 1, next }, x)); }; next(); }
  function champ(lg) { const o = lg.G.champ; if (!o) { byeRun(lg); return; } if (lg.G.bye) GG().App.troThen = () => byeRun(lg); delete lg.G.champ; save(true); const show = () => GG().champScene(Object.assign({ color: lg.club.color, seed: T.hash(lg.G.name) % 9999 + 1 }, o)); if (o.cup) GG().cupScene(Object.assign({ color: lg.club.color }, o.cup), show); else show(); }
  // ---------- 시즌 끝 ----------
  function seasonEnd(lg) {
    const G = lg.G, w = G.w, h = lg.hist[lg.hist.length - 1], e = lg.mgr.log[lg.mgr.log.length - 1] || {}; e.club = lg.club.name; L.plgMg(w, lg, L.mgSeasonEnd);
    const R0 = lg.own.concat(Object.keys(lg.cards)).map(id => [who(lg, id), (lg.cardRec[id] || { seasons: [] }).seasons.slice(-1)[0]]).filter(x => x[0] && x[1] && x[1].year === lg.year && x[1].war != null).sort((a, b) => b[1].war - a[1].war).slice(0, 5);
    const m = say(lg, { cat: '구단', from: `${lg.club.name} 구단주`, title: `📘 ${lg.year} 시즌 결산 — ${h.myRank}위${e.champ ? ' · 우승' : ''}`, body: `${h.myRec}\n목표: ${GOAL[e.goal] || '-'} → ${e.ok ? '✅ 달성' : '❌ 실패'} (신뢰도 ${e.d > 0 ? '+' : ''}${e.d || 0} → ${Math.round(trust(lg))})\n\n■ 팀을 이끈 선수\n${R0.map(([p, s]) => `${p.name} (${pko(p.pos)}) — WAR ${s.war}`).join('\n') || '-'}` }); m.mg1 = 1; halt();
    vowSeason(lg, 'end'); acCheck(lg, 1); { const r = mgRecord(lg); if (r && r.first) { say(lg, { cat: '구단', from: '구단 홍보팀', title: `🏛️ ${G.name} 감독, 명예의 전당에 올랐습니다`, body: `${r.yr}시즌 ${r.w}승 ${r.l}패\n우승 ${r.ks}번 · 정규시즌 1위 ${r.reg}번 · 가을야구 ${r.ps}번` }); if (!G.champ) hofScene(lg); } } const tr = trust(lg), end = G.until <= lg.year;
    if (tr < (firstY(lg) ? CFG.firstEnd : CFG.endFire) || (end && tr < CFG.renew)) { fire(lg, end && tr >= CFG.endFire ? '계약 만료' : '성적 부진'); return; }
    if (end) { ask(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: '📝 재계약을 제안합니다', body: `그동안 수고 많으셨습니다. ${tr >= 75 ? 3 : 2}년 더 함께하고 싶습니다.\n지금 신뢰도 ${Math.round(tr)}` }, 'renew', [['ok', '재계약한다'], ['no', '다른 구단을 찾아본다']], { n: tr >= 75 ? 3 : 2 }); return; }
    if ((e.champ || h.myRank <= 3) && rng(lg, 'off|' + lg.year)() < 0.4) { const c = clubsFor(lg, 1)[0]; if (c) ask(lg, { cat: '구단', from: `${tn(lg, c)} 단장`, title: `📨 ${tn(lg, c)}에서 감독 자리를 제안했다`, body: `올해 성적을 인상 깊게 봤습니다. 우리 팀을 맡아 3년 동안 새로 만들어 주시겠습니까?\n\n옮기면 보관함 선수들도 함께 갑니다.` }, 'offer', [['no', '지금 팀에 남는다'], ['ok', '제안을 받아들인다']], { t: c }); }
  }
  function clubsFor(lg, n) { const A = M.leagueStandings(lg).map(s => s.id).reverse().filter(id => id !== lg.my), Rn = rng(lg, 'clubs|' + lg.G.w.date); return A.slice(0, 6).sort(() => Rn() - 0.5).slice(0, n); }
  function fire(lg, why) {
    const G = lg.G, w = G.w, win = lg.mgr.log.filter(x => x.champ).length, best = lg.mgr.log.filter(x => x.ok).length; G.fired++; (G.fy || (G.fy = [])).push(lg.year);
    const n = clamp(3 - Math.floor(G.fired / 2) + (win ? 1 : 0) + (best >= 3 ? 1 : 0), 0, 3); G.out = { y: lg.year, d: w.date, why, L: clubsFor(lg, n) }; { const h = G.pl && G.pl.home, O = G.out.L; if (h && h !== lg.my && O.length && O.indexOf(h) < 0 && team(lg, h)) O[O.length - 1] = h; } G.prom = []; halt();   // 친정팀은 다시 불러 준다
    say(lg, { cat: '구단', from: `${lg.club.name} 구단`, title: why === '계약 만료' ? '📢 재계약하지 않기로 했습니다' : '📢 감독 해임 통보', body: `사유: ${why}\n그동안의 노고에 감사드립니다.` }); Fans.ev(w, 'fire', { t: lg.my, m: G.name, x: why });
  }
  function move(lg, tid) {   // 다른 구단으로. 보관함 선수는 함께 간다
    const G = lg.G, w = G.w, old = lg.my; G.clubs[old] = { legends: lg.legends || [], retired: lg.retired || [], clubRec: lg.clubRec || null, fame: lg.fame || [] };
    toWorld(lg); const t = team(lg, old); lg.own = null; lg.farm = (lg.farm || []).filter(isCard); lg.lineups[old] = M.autoLineup(t.roster.map(id => lg.players[id]).filter(Boolean)); lg.lineup = null;
    L.plgMg(w, lg, s => { s.mg.team[old] = { m: null, since: s.date, dir: '경쟁', conf: 10, trust: 70, risk: 0, status: '정상', rev: null, wl: [], streak: 0, last: { w: lg.cur.stand[old].w, l: lg.cur.stand[old].l }, lastConf: null, meds: [], acting: false, spec: null, log: [] }; L.mgHire(s, old); });
    take(lg, tid); lg.mgr.trust = 60; const c = lg.cur; c.myBox = {}; c.myGames = []; G.J = null; G.rec = []; G.req = []; G.prom = []; G.out = null; delete G.vow; c.warn = 0; G.until = lg.year + (c.phase === 'done' ? 3 : 2); G.path.push([tid, lg.year, c.phase === 'done' || c.day > 0 ? 1 : 0]); setGoal(lg);
    say(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: `🧢 ${lg.club.name} 감독 취임`, body: `${G.name} 감독님, 잘 부탁드립니다. 계약은 ${G.until}년까지입니다.\n${c.phase === 'done' ? '새 시즌 목표는 1월에 정하겠습니다.' : `올해 목표: ${GOAL[c.goal]}`}` }); Fans.ev(w, 'hire', { t: tid, m: G.name });
  }
  function finish(lg) {
    const vv = I().vault(); I().keepMgr(lg, vv); I().saveVault(vv); lg.G.end = { d: lg.G.w.date }; lg.G.out = null; lg.G.J = null; mgRecord(lg);
  }
  const hofScene = lg => { lg.G.champ = { k: 'HALL OF FAME', t: '감독 명예의 전당', sub: `${lg.G.name} 감독 · ${lg.club.name}`, msg: lg.G.pl && lg.G.pl.hof ? '선수로도 감독으로도 명예의 전당에 이름을 새겼다!' : '그라운드에 남긴 발자취가 명예의 전당에 새겨졌다!' }; };
  // ---------- 새해: 나이 · 은퇴 · 신인 · 외국인 ----------
  function roll(lg) {
    const w = lg.G.w, y = lg.year, my = lg.my; faFlush(lg); delete w.tp; if (!lg.dq || lg.dq.y !== y) draft(lg, true);
    const was = {}; for (const id of lg.own) { const p = lg.players[id]; if (p) was[id] = { id, name: p.name, num: p.num, pos: p.pos, age: p.age, o: ov(p), f: p.foreign, up: !M.inFarm(lg, id) }; } const cb = {}; for (const id in lg.cards) cb[id] = ov(lg.cards[id]);
    const F = toWorld(lg), ij0 = Mil.pre(lg); let ijN = []; L.phSave(w, lg); w.date = L.ymd(y, 12, 31); L.foPre(w); lg.my = '__'; const own0 = lg.own; lg.own = null; let gone = [];
    Sct.winter(lg); if (!lg.G.out) lg.G.foMe = my; try {
      L.frAge(w, lg); gone = M.aiSeason(lg, L.frFill(lg)); for (const g of gone) { if (lg.players[g.id]) lg.players[g.id].ret = y; if (g.rid && lg.players[g.rid]) L.rkCap(lg.players[g.rid]); }
      L.foPost(w, gone); L.frIntake(w, lg); ijN = Mil.post(lg, ij0, my); for (const t of lg.teams) for (const id of t.roster) if (lg.players[id] && lg.players[id].age == null) lg.players[id].age = 22;
    } finally { lg.my = my; lg.own = own0; delete lg.G.foMe; }
    w.date = L.ymd(y + 1, 1, 1); lg.season++; lg.year++; T.startLeagueSeason(lg); lg.cur.pre = 2; L.plgMg(w, lg, L.mgNewSeason);
    fromWorld(lg, F, new Set(gone.map(g => g.rid).filter(Boolean))); lockAit(lg); L.plgMg(w, lg, L.aitWinter);
    const vv = I().vault(); for (const c of vv.cards) if (c.rest && c.rest.lg) { delete c.rest.lg; I().saveVault(vv); }   // 은퇴한 보관함 선수도 이듬해 겨울부터 다시 넣을 수 있다
    const cg = M.ageCards(lg, vv); if (cg.length) I().saveVault(vv); Sct.newYear(lg); const vj = Sct.vJoin(lg, vv); if (vj.length) I().saveVault(vv); uniq(lg); needMin(lg); lg.lineup = M.myAutoLineup(M.myPool(lg), M.bpN(lg), M.bnN(lg)); M.fillEmpty(lg);
    for (const g of gone) if (g.ovr >= 72 && g.t !== my) L.plgNews(w, lg, 'ret', g);
    // 우리 구단에 생긴 일
    const now = new Set(lg.own), ret = gone.filter(g => g.t === my), rid = new Set(ret.map(g => g.id)), out = Object.values(was).filter(x => !now.has(x.id) && !rid.has(x.id)), inn = lg.own.filter(id => !was[id]).map(id => lg.players[id]), one = x => `${x.name}(${pko(x.pos)}, ${L.kAge(x.age)}세)`;
    for (const g of ret) { const q = was[g.id]; if (!q) continue; const C = lg.clubRec && lg.clubRec.car[g.id]; (lg.retired || (lg.retired = [])).push({ id: g.id, own: true, name: q.name, num: q.num, pos: q.pos, age: q.age + 1, year: y, from: C ? C.from : null }); }
    (lg.retired || []).filter(e => e.year === y && !e.manual && byeN(lg, e.id)).sort((a, b) => byeN(lg, b.id) - byeN(lg, a.id)).slice(0, 2).forEach(e => byeAdd(lg, e, 'CR'));   // 은퇴식은 오래 뛴 두 명까지
    const fIn = inn.filter(p => p.foreign), isDr = p => !p.dv && /^(N\d|A:)/.test(p.id), dr = inn.filter(isDr), oth = inn.filter(p => !p.foreign && !isDr(p)), fOut = out.filter(x => x.f), cut = out.filter(x => !x.f);
    const ch = lg.own.filter(id => was[id] && was[id].up).map(id => [lg.players[id], ov(lg.players[id]) - was[id].o]).concat(Object.keys(lg.cards).filter(id => cb[id] != null).map(id => [lg.cards[id], ov(lg.cards[id]) - cb[id]])).sort((a, b) => b[1] - a[1]), up = ch.filter(x => x[1] >= 2).slice(0, 6), dn = ch.filter(x => x[1] <= -2).slice(-6).reverse();
    const sec = (t, A, f) => A.length ? `■ ${t}\n${A.map(f || one).join(', ')}` : '';
    const m = say(lg, { cat: '구단', from: '운영팀', title: `🗓️ ${lg.year} 선수단 정리 — 은퇴 ${ret.length + cg.length} · 신인 ${dr.length}`, body: [sec('은퇴', ret.map(g => was[g.id]).filter(Boolean).concat(cg.map(e => ({ name: e.name, pos: e.pos, age: e.age - 2 })))), sec('새 외국인 선수', fIn, nm), sec('떠난 외국인 선수', fOut), sec('보관함 선수 합류', vj, x => `${x[0].name}(${pko(x[0].pos)}, ${x[0].age}세, OVR ${ov(x[0])}) — ${x[1] === 'dr' ? '드래프트 지명' : '육성선수'}`), sec('드래프트 신인', dr, nm), sec('육성선수 입단', oth), sec('방출', cut), sec('기량이 오른 선수', up, x => `${x[0].name} ${x[1] > 0 ? '+' : ''}${x[1]}`), sec('기량이 떨어진 선수', dn, x => `${x[0].name} ${x[1]}`), ijN.length ? `■ 부상으로 덜 자란 선수\n${Mil.hurtTxt(ijN)}` : ''].filter(Boolean).join('\n\n') + '\n\n수석코치가 새 명단으로 라인업을 짜 두었습니다. [라인업]에서 고쳐 주세요.' }); m.mg1 = 1;
    if (lg.G.ct) for (const id in lg.G.ct) if (lg.G.ct[id][1] < lg.year || !who(lg, id)) delete lg.G.ct[id]; lg.G.rec = []; lg.G.sold = 0; lg.G.req = lg.G.req.filter(r => r.st === 'offer' || r.st === 'talk'); trimRec(lg); scTrim(lg); if (!lg.G.out && trust(lg) < 54) addTrust(lg, Math.round((55 - trust(lg)) / 2), '새 시즌, 다시 믿어 보기로 함'); setGoal(lg); goalMail(lg); L.frTell(w, lg, x => say(lg, x)); halt(); foNext(lg);
  }
  // ================================================================
  // 외국인 시장 (2026-12-24 사용자 요청): [스카우트] → 외국인. 계약하지 않은 외국인 · 아시아쿼터 · 한국에서 뛰었던 선수
  //   lg.G.fm = { y, ts: [{k, due}] 입단테스트 중, ok: {k: 1} 테스트를 마친 선수, of: [{k, id 바꿀 선수, up, due}] 계약 제시, no: {k: 1} 거절, n 좋은 조건 쓴 횟수 }
  //   lg.G.foN = { y, L: [{ g, n 빈자리, K: [후보] }] } 새해에 고를 빈자리 (life.js foPost가 채운다)
  // ================================================================
  const FMK = { B: '외국인 타자', SP: '외국인 투수', A: '아시아쿼터' }, FMAX = { F: 3, A: 1 }, fcl = g => g === 'A' ? 'A' : 'F', FKC = g => g === 'A' ? '아시아쿼터' : '외국인 선수', FMT = 3, FMU = 2;
  const fmOf = lg => lg.G.fm && lg.G.fm.y === lg.year ? lg.G.fm : (lg.G.fm = { y: lg.year, ts: [], ok: {}, of: [], no: {}, n: 0 });
  // 2026-12-25 (사용자 요청): 외국인 3명은 투수·타자 비율을 감독 마음대로 (아시아쿼터 1명은 따로)
  const foMine = (lg, g) => lg.own.map(id => lg.players[id]).filter(p => p && p.foreign && fcl(L.foGrp(p)) === fcl(g)), foRoom = (lg, g) => FMAX[fcl(g)] - foMine(lg, g).length;
  function fmWhy(lg) { const c = lg.cur, md = lg.G.w.date.slice(5); if (lg.G.out || lg.G.end) return '맡은 구단이 없다'; if (c.phase === 'done') return '외국인 시장은 1월에 다시 열린다'; if (c.phase !== 'reg' || md > CFG.foDead) return '외국인 계약 마감(8월 15일)이 지났다. 1월에 다시 열린다'; if (lg.G.foN) return '소식함에 온 외국인 선수 고르기부터 끝내야 한다'; return ''; }
  let fmC = { k: '', m: new Map() };
  const inWin = (lg, f) => { lg.year--; try { return f(); } finally { lg.year++; } };   // 새해 첫 계약은 겨울에 맺은 것과 같게 본다
  function fmPv(lg, c, win) {   // 후보 한 명 → { k, g, pos, age, name, na, cv, p, o, lo, hi }
    if (c.re) { const q = c.re.p; return Object.assign({ k: c.k, g: c.g, pos: q.pos, age: q.age, name: q.name, na: `전 ${tn(lg, c.re.t)}${c.re.rt === lg.my ? ' · 우리 보류권' : ''}`, cv: [`${tn(lg, c.re.t)} ${c.re.s || `${c.re.y}년까지`}`], p: q, re: 1 }, fmR(lg, c.k, ov(q))); }
    const s = `${lg.seed}|${lg.year}|${lg.my}`; if (fmC.k !== s) fmC = { k: s, m: new Map() }; const key = (win ? 'w' : 'm') + c.k; let v = fmC.m.get(key);
    if (!v) { if (!c.nm) L.foNames(lg.G.w, lg.year); const f = () => L.foPv(lg.G.w, c, win ? `${lg.my}:F${lg.year + 1}${c.k}` : `${lg.my}:F${lg.year}${c.k}m`, !win); v = win ? inWin(lg, f) : f(); fmC.m.set(key, v); }
    return Object.assign({ k: c.k, g: c.g, pos: c.pos, age: c.age, name: v.name, na: v.na, cv: v.cv, p: v.p }, fmR(lg, c.k, v.o));
  }
  function fmR(lg, k, o) { const u = q => T.hash(`${lg.seed}|fmr|${lg.year}|${k}|${q}`) % 1000 / 1000, t = !!(fmOf(lg).ok || {})[k]; return t ? { o, t: 1, lo: o - Math.round(u(3) * 2), hi: o + Math.round(1 + u(4)) } : { o, t: 0, lo: o - 1 - Math.round(u(1) * 5), hi: o + 1 + Math.round(u(2) * 5) }; }   // 예상 OVR: 테스트 전에는 넓게, 뒤에는 좁게
  const rTx = z => `${z.lo}~${z.hi}`;
  function fmList(lg, g) { const G9 = g ? [g] : ['B', 'SP', 'A'], F = fmOf(lg); return L.foPool(lg.G.w, lg.year).L.filter(c => !c.to && G9.indexOf(c.g) >= 0).concat(G9.flatMap(x => foRe(lg, x))).filter(c => !F.no[c.k]).map(c => fmPv(lg, c)).sort((a, b) => b.lo + b.hi - a.lo - a.hi || (a.k < b.k ? -1 : 1)); }
  const fmGet = (lg, k) => { const c = L.foPool(lg.G.w, lg.year).L.find(x => x.k === k && !x.to) || ['B', 'SP', 'A'].flatMap(g => foRe(lg, g)).find(x => x.k === k); return c ? fmPv(lg, c) : null; };
  const fmRow = z => `${z.name}${z.na ? ` (${z.na})` : ''} · ${pko(z.pos)} · ${L.kAge(z.age)}세 · 예상 OVR ${rTx(z)}`;
  const ABN = p => isP(p) ? { vel: '구속', ctl: '제구', stf: '구위', brk: '변화구', sta: '체력', men: '멘탈' } : { con: '정확도', pow: '장타력', eye: '선구안', spd: '발', def: '수비', arm: '어깨' };
  function fmDaily(lg) {
    const F = lg.G.fm; if (!F || F.y !== lg.year || lg.G.out) return; const w = lg.G.w;
    for (const e of F.ts.slice()) {
      if (e.due > w.date) continue; F.ts = F.ts.filter(x => x !== e); let z = fmGet(lg, e.k); if (!z) { say(lg, { cat: '구단', from: '스카우트팀', title: '입단테스트가 취소됐습니다', body: `${e.n} 선수가 그 사이 다른 구단과 계약했습니다.` }).mg1 = 1; halt(); continue; }
      F.ok[e.k] = 1; z = fmGet(lg, e.k); const K = ABN(z.p), A = Object.keys(K).filter(k => z.p.r[k] != null).sort((a, b) => z.p.r[b] - z.p.r[a]), m = say(lg, { cat: '구단', from: '스카우트팀', title: `🧪 입단테스트 결과 — ${z.name}`, body: `${pko(z.pos)} · ${L.kAge(z.age)}세${z.na ? ` · ${z.na}` : ''}\n\n■ 예상 OVR ${rTx(z)}\n직접 보고 나니 범위를 좁힐 수 있었습니다.\n\n좋은 점: ${A.slice(0, 2).map(k => K[k]).join(', ')}\n아쉬운 점: ${A.slice(-2).map(k => K[k]).join(', ')}\n\n계약을 제시하시려면 [스카우트] → [외국인]에서 이름을 눌러 주세요.` }); m.mg1 = 1; m.go = 'scout'; m.gt = '외국인 시장 보러 가기 ›'; m.fm = e.k; halt();
    }
    for (const e of F.of.slice()) {
      if (e.due > w.date) continue; F.of = F.of.filter(x => x !== e); const z = fmGet(lg, e.k), bad = t => { const m = say(lg, { cat: '구단', from: '운영팀', title: `🌏 ${e.n} 선수와 계약하지 못했습니다`, body: t }); m.mg1 = 1; m.go = 'scout'; m.gt = '외국인 시장 보러 가기 ›'; halt(); };
      if (!z) { bad('그 사이 다른 구단과 계약했습니다.'); continue; } if (e.id && lg.own.indexOf(e.id) < 0) e.id = null; if (!e.id && foRoom(lg, z.g) <= 0) { bad(`${FKC(z.g)} 자리가 이미 찼습니다.`); continue; }
      if (rng(lg, `fmo|${e.k}|${e.due}`)() >= fmP(lg, z, e.up)) { F.no[e.k] = 1; bad(`${fmRow(z)}\n\n${e.up ? '조건은 좋았지만 다른 나라 리그에 남기로 했다고 합니다.' : '더 좋은 조건을 원한다며 거절했습니다.'} 올해는 다시 제안할 수 없습니다.`); continue; }
      if (!foDo(lg, { id: e.id }, { k: e.k })) bad('그 사이 상황이 바뀌어 성사되지 않았습니다.');
    }
  }
  const fmP = (lg, z, up) => clamp((up ? 0.92 : 0.72) - Math.max(0, z.o - L.foRef(lg.G.w)[z.g]) * 0.03 + (z.re && /우리 보류권/.test(z.na) ? 0.1 : 0) + (trust(lg) - 60) * 0.001, 0.25, 0.97);
  function fmClick(lg, k, v, el) {   // → true면 선수 창을 다시 그린다
    const F = fmOf(lg), w = lg.G.w, y = fmWhy(lg); if (k === 'pos') { V.fmP = v; return; } if (k === 'g') { V.fmG = v; V.fmP = ''; return; } if (y) { X.msg = y; return; }
    if (k === 'find') { const [g, pos] = (val('m-fmw') || '').split('|'); if (!g) { X.msg = '찾을 자리를 먼저 고르자'; return; } const r = reqWhy(lg, 'fo'); if (r) { X.msg = r; return; } request(lg, 'fo', { g, pos, find: 1 }); X.msg = `스카우트팀에 ${g === 'A' ? '아시아쿼터 ' : '외국인 '}${pko(pos)}를 찾아 달라고 했다. 며칠 뒤 답이 온다.`; return; }
    const z = fmGet(lg, v); if (!z) { X.msg = '이미 다른 구단과 계약했다'; return; }
    if (k === 'test') { if (F.ok[v] || F.ts.some(e => e.k === v)) return true; if (F.ts.length >= FMT) { fmMsg = `입단테스트는 한 번에 ${FMT}명까지다`; return true; } const n = 3 + Math.floor(rng(lg, `fmt|${v}|${w.date}`)() * 3); F.ts.push({ k: v, n: z.name, due: L.addDays(w.date, n) }); fmMsg = `입단테스트를 신청했다. ${L.mdTxt(L.addDays(w.date, n))}쯤 결과가 온다.`; return true; }
    if (k === 'offer') {
      const id = el.dataset.id || null, up = +el.dataset.o; if (F.of.some(e => e.k === v)) return true; if (id ? F.of.some(e => e.id === id) : F.of.filter(e => !e.id && fcl(e.g) === fcl(z.g)).length >= Math.max(1, foRoom(lg, z.g))) { fmMsg = '그 자리는 이미 다른 선수의 답을 기다리고 있다'; return true; } if (up && F.n >= FMU) { fmMsg = `좋은 조건은 한 해에 ${FMU}번까지다`; return true; } if (!id && foRoom(lg, z.g) <= 0) return true;
      if (up) F.n++; let due = L.addDays(w.date, 1 + Math.floor(rng(lg, `fmd|${v}|${w.date}`)() * 3)); const dl = `${lg.year}-${CFG.foDead}`; if (due > dl) due = dl; if (due <= w.date) due = L.addDays(w.date, 1); F.of.push({ k: v, g: z.g, n: z.name, id, up, due }); fmMsg = `계약을 제시했다. ${L.mdTxt(due)}쯤 답이 온다.`; return true;
    }
  }
  let fmMsg = '';
  function fmSheet(lg, k) {
    const z = fmGet(lg, k); if (!z) return '<div class="small">이미 다른 구단과 계약했다.</div><button class="btn block" data-act="m-close" style="margin-top:12px">닫기</button>'; const F = fmOf(lg), why = fmWhy(lg), ts = F.ts.find(e => e.k === k), of = F.of.find(e => e.k === k), room = foRoom(lg, z.g), A = foMine(lg, z.g), msg = fmMsg; fmMsg = ''; const K = ABN(z.p), S9 = Object.keys(K).filter(q => z.p.r[q] != null).sort((a, b) => z.p.r[b] - z.p.r[a]);
    const ob = (id, t) => `<div class="m-scr"><div>${t}</div><button class="btn small" data-act="m-fm" data-k="offer" data-v="${esc(k)}" data-id="${esc(id)}" data-o="0">기본 조건</button><button class="btn small go" data-act="m-fm" data-k="offer" data-v="${esc(k)}" data-id="${esc(id)}" data-o="1" ${F.n >= FMU ? 'disabled' : ''}>좋은 조건</button></div>`;
    return `${msg ? `<div class="am-msg">${esc(msg)}</div>` : ''}<div class="row" style="gap:10px;align-items:center">${fc('fm' + k, '#3d4a5c', 52)}<div style="flex:1"><b style="font-size:18px">${esc(z.name)}</b><div class="small muted">${FMK[z.g]}${z.na ? ` · ${esc(z.na)}` : ''} · ${esc(pko(z.pos))} · ${L.kAge(z.age)}세</div></div><div style="text-align:center"><div class="tiny muted">예상 OVR</div><b class="num" style="font-size:22px">${rTx(z)}</b></div></div>
      <h4>경력</h4><div class="small">${z.cv.map(esc).join('<br>')}</div>${z.t ? `<h4>입단테스트 결과</h4><div class="small">좋은 점: ${S9.slice(0, 2).map(q => K[q]).join(', ')}<br>아쉬운 점: ${S9.slice(-2).map(q => K[q]).join(', ')}</div>` : ''}
      ${why ? `<div class="small muted" style="margin-top:12px">🔒 ${esc(why)}</div>` : `${z.t ? '' : ts ? `<div class="panel l-plan small" style="margin-top:12px">🧪 입단테스트 중 — ${L.mdTxt(ts.due)}쯤 결과가 온다</div>` : `<button class="btn block" data-act="m-fm" data-k="test" data-v="${esc(k)}" style="margin-top:12px">🧪 입단테스트 신청</button><div class="tiny muted" style="margin-top:4px">며칠 뒤 메일로 결과가 온다. 예상 OVR 범위가 좁아지고 좋은 점과 아쉬운 점을 알 수 있다.</div>`}
      <h4>계약 제시</h4>${of ? `<div class="panel l-plan small">✍️ 계약을 제시했다 — ${L.mdTxt(of.due)}쯤 답이 온다</div>` : `${room > 0 ? ob('', `<b>빈자리에 계약</b> <span class="tiny muted">${FKC(z.g)} ${room}자리 비었다</span>`) : A.map(p => ob(p.id, `<b>${esc(p.name)}</b> <span class="tiny muted">대신 · ${esc(pko(p.pos))} OVR ${ov(p)}</span>`)).join('')}<div class="tiny muted" style="margin-top:6px">좋은 조건은 받아들일 가능성이 높지만 한 해에 ${FMU}번만 쓸 수 있다 (${FMU - F.n}번 남음). 선수가 거절하면 올해는 다시 제안할 수 없다.</div>`}`}<button class="btn block" data-act="m-close" style="margin-top:14px">닫기</button>`;
  }
  const FMP = { B: ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'], SP: ['SP'], A: ['SP', 'RP'] };
  function vMarket(lg) {   // [스카우트] → 외국인
    const F = fmOf(lg), why = fmWhy(lg), g = V.fmG || 'B', closed = lg.cur.phase === 'done' || (lg.cur.phase !== 'reg') || lg.G.w.date.slice(5) > CFG.foDead, A = closed ? [] : fmList(lg, g), ps = [...new Set(A.map(z => z.pos))].sort((a, b) => PLIST.indexOf(a) - PLIST.indexOf(b)), po = ps.indexOf(V.fmP) >= 0 ? V.fmP : '', B9 = po ? A.filter(z => z.pos === po) : A, rq = reqWhy(lg, 'fo'), wt = lg.G.req.filter(r => r.k === 'fo' && r.st === 'look');
    return `<div class="panel"><h3>🌏 외국인 시장</h3><div class="tiny muted">계약하지 않은 외국인 · 아시아쿼터 선수와 한국에서 뛰다 떠난 선수들이다. 이름을 누르면 경력을 보고, 입단테스트를 하거나 계약을 제시할 수 있다. 1월부터 8월 15일까지 열린다.</div>
        <div class="l-cells" style="--x:1;margin-top:8px">${['F', 'A'].map(x => `<div class="m-cell"><span>${FKC(x)}</span><b class="num">${foMine(lg, x).length}/${FMAX[x]}</b></div>`).join('')}<div class="m-cell"><span>외국인 구성</span><b>투수 ${foMine(lg, 'F').filter(isP).length} · 타자 ${foMine(lg, 'F').filter(p => !isP(p)).length}</b></div></div><div class="tiny muted" style="margin-top:6px">외국인 선수 3명은 투수와 타자를 마음대로 섞을 수 있다. 투수를 내보내고 타자를 데려와도 된다.</div>${why ? `<div class="small muted" style="margin-top:8px">🔒 ${esc(why)}</div>` : ''}
        ${F.ts.map(e => `<div class="panel l-plan small" style="margin-top:8px">🧪 ${esc(e.n)} 입단테스트 중 — ${L.mdTxt(e.due)}</div>`).join('')}${F.of.map(e => `<div class="panel l-plan small" style="margin-top:8px">✍️ ${esc(e.n)} 선수에게 계약 제시 — ${L.mdTxt(e.due)}쯤 답이 온다</div>`).join('')}</div>
      ${closed ? '' : `<div class="panel"><h3>🔎 원하는 자리 찾아 달라고 하기</h3><div class="tiny muted" style="margin-bottom:8px">누구를 바꾸지 않아도 된다. 스카우트팀이 그 자리 선수를 찾아서 메일로 알려 준다.</div>${wt.length ? wt.map(r => `<div class="small">🔎 ${esc(reqTxt(lg, r))} — ${L.mdTxt(r.due)}쯤 답이 온다</div>`).join('') : rq ? `<div class="small muted">🔒 ${esc(rq)}</div>` : `<div class="row" style="gap:6px"><select id="m-fmw" class="inp" style="flex:1;min-width:0"><option value="">원하는 자리</option>${['B', 'SP', 'A'].map(x => `<optgroup label="${FMK[x]}">${FMP[x].map(p => `<option value="${x}|${p}">${esc(pko(p))}</option>`).join('')}</optgroup>`).join('')}</select><button class="btn" data-act="m-fm" data-k="find">요청</button></div>`}</div>
      <div class="panel"><div class="seg">${['B', 'SP', 'A'].map(x => `<button class="${g === x ? 'on' : ''}" data-act="m-fm" data-k="g" data-v="${x}">${FMK[x]}</button>`).join('')}</div>${ps.length > 1 ? `<div class="seg wrap" style="margin-top:8px"><button class="${po ? '' : 'on'}" data-act="m-fm" data-k="pos" data-v="">모두</button>${ps.map(p => `<button class="${po === p ? 'on' : ''}" data-act="m-fm" data-k="pos" data-v="${p}">${esc(pko(p))}</button>`).join('')}</div>` : ''}
        <div style="margin-top:8px">${B9.map(z => `<button class="ml-row am-row" data-act="m-fms" data-v="${esc(z.k)}">${fc('fm' + z.k, '#3d4a5c', 34)}<span><b>${esc(z.name)}</b> <span class="tiny muted">${z.na ? `${esc(z.na)} · ` : ''}${L.kAge(z.age)}세 · ${esc(pko(z.pos))}</span><span class="tiny muted" style="display:block">${esc(z.cv[0] || '')}</span>${z.t ? '<i class="tiny">🧪 입단테스트를 마쳤다</i>' : ''}</span><span class="am-o"><b class="num">${rTx(z)}</b><span class="tiny">예상 OVR</span></span></button>`).join('') || '<div class="small muted">지금은 계약할 수 있는 선수가 없다.</div>'}</div></div>`}`;
  }
  // 새해: 비어 있는 외국인 자리를 감독이 후보 가운데서 고른다
  function foNext(lg) {
    const N = lg.G.foN, w = lg.G.w; if (!N) return; const P = L.foPool(w, lg.year), e = N.L.find(x => x.n > 0); if (!e || lg.G.out) { for (const c of P.L) if (c.to === '?') c.to = null; delete lg.G.foN; return; }
    const C = e.K.map(k => P.L.find(c => c.k === k && c.to === '?')).filter(Boolean).map(c => fmPv(lg, c, true)).concat((e.g === 'F' ? ['B', 'SP'] : [e.g]).flatMap(g => foRe(lg, g).slice(0, 2)).map(c => fmPv(lg, c, true))), mine = foMine(lg, e.g), nP = mine.filter(isP).length; if (!C.length) { e.n = 0; return foNext(lg); }
    ask(lg, { cat: '구단', from: '운영팀', title: `🌏 ${FKC(e.g)} 자리가 ${e.n > 1 ? `${e.n}곳 ` : ''}비었습니다 — 후보 ${C.length}명`, body: `떠난 선수의 자리를 채워야 합니다. 구단이 뽑아 온 후보 가운데 골라 주세요.${e.g === 'F' ? ` 투수와 타자는 원하시는 대로 섞으셔도 됩니다.\n지금 남은 외국인 선수: ${mine.length ? `투수 ${nP}명 · 타자 ${mine.length - nP}명` : '없음'}` : ''}\n\n${C.map((z, i) => `${i + 1}. ${fmRow(z)}\n${z.cv.map(x => '   ' + x).join('\n')}`).join('\n\n')}\n\n예상 OVR은 스카우트의 짐작이라 실제와 조금 다를 수 있습니다. 지금 고르지 않으시면 자리를 비워 두고, 나중에 [스카우트] → [외국인]에서 계약할 수 있습니다.` }, 'fon', C.map((z, i) => [z.k, `${i + 1}번 ${z.name} 선수와 계약한다`]).concat([['no', '지금은 비워 둔다']]), { g: e.g });
  }
  function foNew(lg, D, v) {
    const N = lg.G.foN, e = N && N.L.find(x => x.g === D.g && x.n > 0); if (!e) return '이미 정해졌다.'; let t = '자리를 비워 두기로 했다. [스카우트] → [외국인]에서 언제든 계약을 제시할 수 있다.';
    if (v === 'no') e.n = 0; else { const c = L.foPool(lg.G.w, lg.year).L.find(x => x.k === v); if (c) c.to = null; const ok = foDo(lg, { win: 1, g: D.g }, { k: v }); e.K = e.K.filter(k => k !== v); e.n--; t = ok ? `구단이 바로 계약했다. ${lg.G.w.date.slice(5) < '02-01' ? '스프링캠프부터 함께한다' : '바로 팀에 합류한다'}.` : '그 사이 상황이 바뀌어 성사되지 않았다.'; } foNext(lg); return t;
  }
  // ================================================================
  // 2026-12-23 (사용자 요청): 부상 · 월간 시상 · 올스타 감독 추천 · 타 구단 트레이드 제안 · 스카우트팀
  // ================================================================
  function svFix(lg) { T.syncMyRoster(lg); needMin(lg); M.fillEmpty(lg); lrFix(lg); }   // 입대·수술로 빠졌거나 돌아온 뒤 명단과 라인업을 맞춘다
  Mil.bind({ say, ask, luIds, mood: (lg, id, n) => setMood(lg, id, n), fix: lg => svFix(lg) });
  const bigNews = (lg, m) => { if (R && R.mode === 'auto' && (lg.G.set.nw || 'all') === 'all') { m.mg1 = 1; halt(); } };
  function injMail(lg) {   // 경기에서 다친 선수 · 돌아온 선수
    const G = lg.G, Q = G.hq || [], inj = lg.cur.inj || {}, day = M.nowDay(lg); G.hq = [];
    let tj = 0; for (const [id, n, k] of Q) {
      const p = who(lg, id); if (!p) continue; if (k === 'tj') {   // 토미존: 구단 선수는 재활 명단으로 · 보관함 선수는 남은 시즌을 쉰다
        Fans.ev(G.w, 'inj', { t: lg.my, n: p.name, x: '팔꿈치 수술(토미존), 시즌 마감', o: ov(p), tj: 1 }); const e = lg.cards[id] ? null : Mil.tjGo(lg, id); if (!e) Mil.hurt(lg, id, 100, '팔꿈치 인대 접합 수술(토미존)'); if (e) { delete inj[id]; tj = 1; } else if (lg.G.wl) delete lg.G.wl[id];
        bigNews(lg, say(lg, { cat: '구단', from: '팀 닥터', title: `🚨 ${p.name}, 팔꿈치 인대 접합 수술(토미존)을 받습니다`, body: `${nm(p)}\n\n경기 뒤 정밀 검사에서 팔꿈치 인대 손상이 확인됐습니다. ${e ? `수술을 받고 재활에 들어갑니다. 복귀는 ${e.to.slice(0, 4)}년 ${L.mdTxt(e.to)}쯤으로 보고 있습니다. 그동안은 선수단 명단에서 빠집니다.` : '남은 시즌은 나올 수 없고, 내년 시즌에 돌아옵니다.'}` })); continue;
      }
      const main = luIds(lg).has(id), part = isP(p) ? ['어깨', '팔꿈치', '손가락', '허리', '햄스트링'] : ['햄스트링', '손목', '허리', '무릎', '발목'], w = part[Math.floor(rng(lg, `ij|${id}|${G.w.date}`)() * part.length)]; Mil.hurt(lg, id, n, `${w} 부상 · ${n}경기 결장`); if (main || n >= 8) Fans.ev(G.w, 'inj', { t: lg.my, n: p.name, x: `${w} 부상, ${n}경기 결장 예상`, o: ov(p) });
      const m = say(lg, { cat: '구단', from: '팀 닥터', title: `🚑 ${p.name} ${w} 부상 — ${n}경기 결장 예상`, body: `${nm(p)}\n\n${n <= 6 ? '가벼운 부상입니다. 며칠 쉬면 돌아올 수 있습니다.' : n <= 15 ? '2~3주쯤 쉬어야 합니다.' : '오래 걸리는 부상입니다. 복귀까지 한 달 넘게 걸릴 수 있습니다.'}\n${main ? '라인업에서 빼고 그 자리를 채워야 다음 경기를 할 수 있습니다. [라인업]에서 바꿔 주세요.' : '다 나으면 다시 경기에 나갈 수 있습니다.'}` });
      if (main) bigNews(lg, m);
    }
    for (const id of Object.keys(inj)) if (inj[id] <= day) { const p = who(lg, id), long = (G.hl || {})[id]; delete inj[id]; if (long) { delete G.hl[id]; if (p && (lg.cards[id] || lg.own.indexOf(id) >= 0)) say(lg, { cat: '구단', from: '팀 닥터', title: `💪 ${p.name} 선수가 돌아왔습니다`, body: `${nm(p)}\n\n부상을 모두 털고 오늘부터 경기에 나갈 수 있습니다. 라인업에 넣으시려면 [라인업]에서 바꿔 주세요.` }); } }
    for (const [id, n, k] of Q) if ((n >= 8 || luIds(lg).has(id)) && k !== 'tj') (G.hl || (G.hl = {}))[id] = 1;
    if (tj) svFix(lg); Mil.docMail(lg);
  }
  // 월간 시상: 5월 1일(3~4월) · 6~9월 1일 · 정규시즌이 끝난 날(9~10월). 기준은 인생모드 월간 MVP와 같다
  const MSN = s => [s.b.PA, s.b.H, s.b.BB, s.b.D, s.b.T, s.b.HR, s.p.outs, s.p.ER, s.p.K];
  function monthEnd(lg, label) {
    const w = lg.G.w, c = lg.cur, M0 = c.mon || { all: {}, wl: {} }, B = [], P = [], tOf = {}; for (const t of lg.teams) for (const id of t.id === lg.my ? lg.own.concat(Object.keys(lg.cards)) : t.roster) tOf[id] = t.id;
    for (const id in c.stats) {
      const s = c.stats[id], o = M0.all[id] || [0, 0, 0, 0, 0, 0, 0, 0, 0], t = tOf[id]; if (!t) continue; const pa = s.b.PA - o[0], v = (s.b.H - o[1]) + (s.b.BB - o[2]) + (s.b.D - o[3]) + 2 * (s.b.T - o[4]) + 3 * (s.b.HR - o[5]), ou = s.p.outs - o[6];
      if (pa >= 50) B.push({ id, t, v: v / pa, x: `${s.b.H - o[1]}안타 ${s.b.HR - o[5]}홈런 (${pa}타석)` }); if (ou >= 45) P.push({ id, t, v: (s.p.ER - o[7]) * 27 / ou, x: `${Math.floor(ou / 3)}이닝 평균자책점 ${((s.p.ER - o[7]) * 27 / ou).toFixed(2)} ${s.p.K - o[8]}탈삼진` });
    }
    B.sort((a, b) => b.v - a.v); P.sort((a, b) => a.v - b.v);
    const T9 = lg.teams.map(t => { const s = c.stand[t.id], o = M0.wl[t.id] || [0, 0], a = s.w - o[0], b = s.l - o[1]; return { t: t.id, a, b, r: a + b ? a / (a + b) : 0 }; }).sort((a, b) => b.r - a.r || b.a - a.a), me = T9.find(x => x.t === lg.my);
    if (B[0] || P[0]) {
      const one = (x, k) => x ? [label, k, x.id, (who(lg, x.id) || {}).name || '-', x.t, x.x] : null, A = [one(B[0], '타자 MVP'), one(P[0], '투수 MVP'), [label, '감독상', '', mgOf(lg, T9[0].t), T9[0].t, `${T9[0].a}승 ${T9[0].b}패`]].filter(Boolean); (c.mvps || (c.mvps = [])).push(...A);
      const mine = A.filter(x => x[4] === lg.my), who9 = x => `${x[3].replace(' (나)', '')} (${tn(lg, x[4])}) — ${x[5]}`;
      for (const x of mine) if (x[2]) setMood(lg, x[2], 10); else { addTrust(lg, 3, `${label} 월간 감독상`); lg.G.moa = (lg.G.moa || 0) + 1; }
      const top = (L0, k) => L0.slice(1, 4).map((x, i) => `${i + 2}. ${(who(lg, x.id) || {}).name || '-'} (${tn(lg, x.t)}) ${x.x}`).join('\n');
      const m = say(lg, { cat: '시상', from: 'KBO', title: mine.length ? `👑 ${label} 월간 ${mine.map(x => x[1]).join(' · ')} — ${mine.map(x => x[2] ? x[3] : `${lg.G.name} 감독`).join(', ')} 수상!` : `👑 ${label} 월간 MVP — ${A.filter(x => x[2]).map(x => x[3]).join(', ')}`, body: `${A.map(x => `■ 월간 ${x[1]}\n${who9(x)}`).join('\n\n')}\n\n${B[1] ? `■ 타자 후보\n${top(B)}\n\n` : ''}${P[1] ? `■ 투수 후보\n${top(P)}\n\n` : ''}■ 우리 팀 ${label}\n${me.a}승 ${me.b}패 · ${T9.indexOf(me) + 1}번째로 좋은 성적` }); if (mine.length) bigNews(lg, m);
    }
    const all = {}; for (const id in c.stats) { const a = MSN(c.stats[id]); if (a[0] || a[6]) all[id] = a; } const wl9 = {}; for (const t of lg.teams) wl9[t.id] = [c.stand[t.id].w, c.stand[t.id].l]; c.mon = { m: w.date.slice(0, 7), all, wl: wl9 };
  }
  function monDaily(lg) { const c = lg.cur, d = lg.G.w.date, mo = +d.slice(5, 7); if (c.phase !== 'reg' || !c.day || d.slice(8) !== '01' || mo < 5 || mo > 9 || (c.mon && c.mon.m === d.slice(0, 7))) return; if (!c.mon && mo > 5) { const k = c.day; c.mon = null; if (k > 45) { monthSkip(lg); return; } } monthEnd(lg, mo === 5 ? '3~4월' : `${mo - 1}월`); }
  function monthSkip(lg) { const c = lg.cur, all = {}, wl9 = {}; for (const id in c.stats) { const a = MSN(c.stats[id]); if (a[0] || a[6]) all[id] = a; } for (const t of lg.teams) wl9[t.id] = [c.stand[t.id].w, c.stand[t.id].l]; c.mon = { m: lg.G.w.date.slice(0, 7), all, wl: wl9 }; }   // 예전 저장을 시즌 중에 이어 하면 다음 달부터 센다
  const mvpBox = lg => { const A = lg.cur.mvps || [], K = [...new Set(A.map(x => x[0]))].reverse(); return A.length ? `<div class="panel"><h3>👑 ${lg.year} 월간 시상</h3>${K.map(k => `<h4 style="margin:10px 0 2px">${k}</h4>${A.filter(x => x[0] === k).map(x => `<div class="l-lurow${x[4] === lg.my ? ' me' : ''}"><span class="l-lul">${esc(x[1])}</span>${x[2] ? `<b class="l-pn" data-act="m-l-pl" data-v="${esc(x[2])}">${esc(x[3])}</b>` : `<b>${esc(x[3])}</b>`} <span class="tiny muted">${esc(tn(lg, x[4]))} · ${esc(x[5])}</span></div>`).join('')}`).join('')}</div>` : ''; };
  // 올스타: 후보 발표(30일 전) → 투표 결과(12일 전) → 감독 추천(10일 전) → 최종 명단(7일 전)
  const asLg = lg => { const F = new Set(lg.farm || []); return Object.assign(Object.create(lg), { players: Object.assign({}, lg.players, lg.cards), teams: lg.teams.map(t => t.id === lg.my ? Object.assign({}, t, { roster: lg.own.concat(Object.keys(lg.cards)).filter(id => !F.has(id)) }) : t) }); };
  const asWon = (A, id) => ['D', 'N'].some(sd => Object.values(A[sd].c).some(L0 => L0.some(x => x[0] === id && x[7])));
  function asDay(lg) {
    const G = lg.G, w = G.w, y = lg.year, c = lg.cur; if (c.phase !== 'reg' || c.day < 20 || G.out) return; const d = withLg(lg, s => L.asDate(s)); if (w.date < L.addDays(d, -L.AS.cand) || w.date >= d) return; let A = w.as && w.as.y === y ? w.as : null; const sd = L.asSide(lg.my), gk = g => (L.AS.g.find(x => x[0] === g) || [])[1] || g, md = n => L.mdTxt(L.addDays(d, n));
    const mineC = () => Object.entries(A[sd].c).flatMap(([g, L0]) => L0.filter(x => x[2] === lg.my).map(x => [g, x]));
    if (!A) {
      A = w.as = L.asMake(w, asLg(lg)); const C = mineC(); say(lg, { cat: '리그', from: 'KBO', act: 'l-asg', title: `🗳 ${y} 올스타 후보 발표 — 팬투표 시작`, body: `구단마다 포지션별 후보가 나왔습니다. 팬투표와 선수단 투표로 양 팀 12명씩을 뽑습니다.\n\n${md(-L.AS.vote)} 투표 결과\n${md(-10)} 감독 추천\n${md(-L.AS.fin)} 최종 명단\n${L.mdTxt(d)} 올스타전${C.length ? `\n\n■ 우리 팀 후보 (${L.AS_KO[sd]})\n${C.map(([g, x]) => `${x[1]} — ${gk(g)}`).join('\n')}` : ''}` }); return;
    }
    if (A.s === 1 && w.date >= L.addDays(d, -L.AS.vote)) {
      A.s = 2; const C = mineC(), win = C.filter(([, x]) => x[7]), best = L0 => L.AS.g.map(([g, n]) => { const z = (A[L0].c[g] || []).filter(x => x[7]); return z.length ? `${n}: ${z.map(x => `${x[1]}(${tn(lg, x[2])}) ${x[4].toLocaleString()}표`).join(', ')}` : ''; }).filter(Boolean).join('\n');
      const m = say(lg, { cat: '리그', from: 'KBO', act: 'l-asg', title: `🗳 ${y} 올스타 투표 결과 — 우리 팀 ${win.length ? `${win.length}명 선발` : '선발 없음'}`, body: `${win.length ? `■ 우리 팀 투표 선발\n${win.map(([g, x]) => `${x[1]} (${gk(g)}) ${x[4].toLocaleString()}표`).join('\n')}\n\n` : ''}■ ${L.AS_KO.D}\n${best('D')}\n\n■ ${L.AS_KO.N}\n${best('N')}\n\n투표로 못 뽑힌 선수는 감독 추천으로 나갈 수 있습니다.` }); bigNews(lg, m); return;
    }
    if (A.s === 2 && !A.ask && w.date >= L.addDays(d, -10)) {
      A.ask = 1; G.asr = []; const C = asPool(lg, A).slice(0, 5); if (!C.length) return;
      ask(lg, { cat: '리그', from: 'KBO', title: `⭐ 올스타 감독 추천 — 우리 팀 선수를 3명까지 추천해 주세요`, body: `투표로 뽑히지 못한 선수 가운데 올스타전에 보낼 선수를 추천할 수 있습니다.\n\n1순위는 반드시 뽑힙니다. 2 · 3순위는 다른 구단 추천 선수와 견주어 자리가 나면 함께 갑니다.\n\n■ 코치진이 꼽은 선수\n${C.map(p => `${nm(p)}${A[sd].m.some(x => x[0] === p.id) ? ' — 이미 유력' : ''}`).join('\n')}` }, 'asr', [['auto', '코치진 추천에 맡긴다'], ['none', '추천하지 않는다']]); return;
    }
    if (A.s === 2 && w.date >= L.addDays(d, -L.AS.fin)) {
      A.s = 3; const C = mineC().filter(([, x]) => x[7]).map(([, x]) => [x[0], x[1], '투표 선발']).concat(A[sd].m.filter(x => x[2] === lg.my).map(x => [x[0], x[1], '감독 추천'])); for (const x of C) setMood(lg, x[0], 8);
      const m = say(lg, { cat: '시상', from: 'KBO', act: 'l-asg', title: `⭐ ${y} 올스타 최종 명단 — 우리 팀 ${C.length}명`, body: `${C.length ? `■ 우리 팀 올스타\n${C.map(x => `${x[1]} (${x[2]})`).join('\n')}\n\n` : ''}${L.asTxt(A, 'D')}\n\n${L.asTxt(A, 'N')}` }); if (C.length) bigNews(lg, m);
    }
  }
  function asPool(lg, A) { const S0 = lg.cur.stats; return M.myPool(lg).filter(p => { const s = S0[p.id]; return s && !p.filler && !M.isHurt(lg, p.id, M.nowDay(lg)) && (isP(p) ? s.p.outs >= 45 : s.b.PA >= 100) && !asWon(A, p.id); }).sort((a, b) => ov(b) - ov(a)); }
  function asPick(lg, ids) {   // 1순위는 꼭, 나머지는 같은 자리의 다른 구단 추천 선수보다 모자라지 않으면
    const A = lg.G.w.as, sd = L.asSide(lg.my), X9 = A[sd].m, got = [], no = [];
    ids.forEach((id, i) => {
      const p = who(lg, id); if (!p) return; if (X9.some(x => x[0] === id)) { got.push(p); return; } const g = L.grpOf(p.pos), R9 = X9.filter(x => x[2] !== lg.my && L.grpOf(x[3]) === g).map(x => [x, ov(who(lg, x[0]) || lg.players[x[0]])]).sort((a, b) => a[1] - b[1])[0] || (i ? null : [X9.filter(x => x[2] !== lg.my).pop(), 0]);
      if (!R9 || !R9[0] || (i && ov(p) < R9[1])) { no.push(p); return; } X9.splice(X9.indexOf(R9[0]), 1, [p.id, p.name, lg.my, p.pos]); got.push(p);
    });
    return `${got.length ? `뽑힌 선수: ${got.map(p => p.name).join(', ')}` : '뽑힌 선수가 없다.'}${no.length ? `\n이번에는 자리가 없었던 선수: ${no.map(p => p.name).join(', ')}` : ''}\n최종 명단은 며칠 뒤 발표된다.`;
  }
  function vAsr(lg) {   // 감독 추천 화면
    const A = lg.G.w.as, m = needs(lg).find(x => x.mk === 'asr'); if (!A || !m) { V.page = null; return vHome(lg); } const S0 = lg.cur.stats, on = lg.G.asr || (lg.G.asr = []), sd = L.asSide(lg.my), row = p => { const i = on.indexOf(p.id); return `<button class="btn m-cpr${i >= 0 ? ' on' : ''}" data-act="m-asr" data-v="${esc(p.id)}">${fc(p.id, lg.club.color)}<span><b>${esc(p.name)}</b><span class="tiny muted"> ${esc(pko(p.pos))} · OVR ${ov(p)}${A[sd].m.some(x => x[0] === p.id) ? ' · 이미 유력' : ''}<br>${esc(L.statLine(S0[p.id]) || '')}</span></span><i>${i >= 0 ? `${i + 1}순위` : '+'}</i></button>`; }, P = asPool(lg, A), grp = (t, Z) => Z.length ? `<h4 class="x-h4">${t} <span class="tiny muted">${Z.length}명</span></h4><div class="m-cpl">${Z.map(row).join('')}</div>` : '';
    return `<div class="l-top"><button class="l-back" data-act="m-art" data-v="${m.id}">‹ 메일로</button><b class="l-brand">올스타 감독 추천</b><span class="spacer"></span><span class="tiny muted">${on.length}/3</span></div><div class="panel small">누른 차례대로 1 · 2 · 3순위다. 1순위는 반드시 뽑힌다. 투표로 이미 뽑힌 선수는 여기 나오지 않는다.</div><div class="panel">${grp('타자', P.filter(p => !isP(p)))}${grp('투수', P.filter(isP))}</div><button class="btn go block" data-act="m-asr" data-k="ok" ${on.length ? '' : 'disabled'}>⭐ 이대로 추천한다</button>`;
  }
  // 타 구단이 먼저 트레이드를 제안한다: 자기 약한 자리를 우리 선수로 메우고 값이 비슷한 선수를 준다. 받을지는 내가 정한다
  function toffDaily(lg) {
    const G = lg.G, w = G.w, c = lg.cur, P = lg.players, md = w.date.slice(5); if (G.out || G.end || needs(lg).length || (c.phase === 'reg' && c.day > 0 && md >= CFG.dead) || c.phase === 'post' || c.phase === 'regDone' || (c.phase === 'done' && (!c.mgEnd || md >= '12-29' || md < '11-03')) || (c.phase === 'reg' && !c.day && md < '01-08')) return;
    if (w.mail.some(m => m.need && !m.done && m.hold) || (G.toff && L.dayDiff(G.toff, w.date) < 21)) return; const Rn = rng(lg, 'toff|' + w.date); if (Rn() > 0.03) return; const no9 = G.tno && G.tno.y === lg.year ? G.tno : (G.tno = { y: lg.year, L: [] });
    const H = withLg(lg, s => L.tmHoles(s, lg)), fo = faOpenIds(lg), ok = id => { const p = P[id]; return p && !p.foreign && p.role !== 'TW' && p.tdY !== lg.year && !fo.has(id) && !p.il; }, need = k => NEED[k] || 1, val = id => tVal(P[id]), out = [], hurt = id => M.isHurt(lg, id, M.nowDay(lg)), mine = lg.own.filter(id => ok(id) && !hurt(id)), best = k => Math.max(40, ...lg.own.map(id => P[id]).concat(Object.values(lg.cards)).filter(p => p && pk(p.pos) === k).map(ov));
    for (const t of lg.teams) {
      if (t.id === lg.my) continue; const cnt = {}; for (const id of t.roster) if (P[id]) cnt[pk(P[id].pos)] = (cnt[pk(P[id].pos)] || 0) + 1; const T0 = t.roster.filter(x => ok(x) && !L.trKeep(w, lg, t, x));
      for (const g of mine) {
        const kg = pk(P[g].pos), h = (H[t.id] || {})[kg] || 0; if (h < 1 || ov(P[g]) < 56 || no9.L.indexOf(g) >= 0) continue; const spare = cntPos(lg, kg) > need(kg), vg = val(g) + (L.isFace(lg, lg.my, g) ? 3 : 0), Z = T0.filter(x => { const k = pk(P[x].pos), d = val(x) - vg; return d >= -3 && d <= 3 && (k === kg || (spare && cnt[k] > need(k) - (k === 'RP' ? 2 : 0))); });
        for (const x of Z) out.push({ t: t.id, recv: [x], give: [g], s: h * 0.8 + (ov(P[x]) - best(pk(P[x].pos))) * 0.25 - Math.abs(val(x) - vg) * 0.5 + Rn() * 5 });
      }
    }
    const o = out.sort((a, b) => b.s - a.s)[0]; if (!o) return; G.toff = w.date; no9.L.push(o.give[0]);
    if (Rn() < 0.35) {   // 가끔은 2대2로: 비슷한 급의 한 명씩을 더 얹는다 (2026-12-24 사용자 요청)
      const T0 = team(lg, o.t).roster.filter(x => x !== o.recv[0] && ok(x) && !L.trKeep(w, lg, o.t, x) && ov(P[x]) >= 52), ka = pk(P[o.give[0]].pos), L9 = []; for (const b of mine) { const k = pk(P[b].pos); if (b === o.give[0] || ov(P[b]) < 52 || val(b) > val(o.give[0]) + 1 || cntPos(lg, k) <= need(k) + (k === ka ? 1 : 0) || L.isFace(lg, lg.my, b)) continue; for (const q of T0) if (pk(P[q].pos) === k || ((H[o.t] || {})[k] || 0) > 0) { const d = Math.abs(val(q) - val(b)); if (d <= 3 && val(q) <= val(o.recv[0]) + 1) L9.push([b, q, d + Rn() * 2 - (pk(P[q].pos) !== k ? 1 : 0)]); } }
      const z = L9.sort((a, b) => a[2] - b[2])[0]; if (z) { const cq = team(lg, o.t).roster.filter(x => P[x] && pk(P[x].pos) === pk(P[z[1]].pos)).length; if (pk(P[z[1]].pos) === pk(P[z[0]].pos) || cq > need(pk(P[z[1]].pos))) { o.give = [o.give[0], z[0]]; o.recv = [o.recv[0], z[1]]; } }
    } const g = P[o.give[0]], x = P[o.recv[0]], d = ov(x) - ov(g), kx = pk(x.pos), up = ov(x) - best(kx), ln = p => `${nm(p)} ${L.kAge(p.age)}세`;
    const say9 = up > 0 ? `${pko(x.pos)} 자리가 지금보다 좋아집니다.` : d >= 2 ? '받는 선수의 실력이 더 좋습니다.' : L.kAge(x.age) <= L.kAge(g.age) - 4 ? '당장은 비슷하지만 더 젊은 선수를 받습니다.' : d <= -3 ? '지금 실력만 보면 우리가 손해입니다.' : '서로 비슷한 급의 거래입니다.', rest = Math.max(40, ...lg.own.filter(id => id !== g.id).map(id => P[id]).concat(Object.values(lg.cards)).filter(p => p && pk(p.pos) === pk(g.pos)).map(ov)), bad9 = kx !== pk(g.pos) && ov(g) - rest >= 4 ? ` 대신 ${pko(g.pos)} 자리는 약해집니다.` : '';
    ask(lg, { cat: '구단', from: `${tn(lg, o.t)} 단장`, title: `🔁 ${tn(lg, o.t)}에서 트레이드를 제안했다`, body: `"${pko(g.pos)} 자리를 보강하고 싶습니다. ${o.give.map(id => P[id].name).join(' · ')} 선수를 보내 주시면 ${o.recv.map(id => P[id].name).join(' · ')} 선수를 드리겠습니다."\n\n■ 받는 선수\n${o.recv.map(id => ln(P[id])).join('\n')}\n\n■ 보내는 선수\n${o.give.map(id => ln(P[id])).join('\n')}\n\n■ 운영팀 의견\n${say9}${bad9}\n\n받아들이시면 바로 진행하고, 거절하셔도 불이익은 없습니다. 더 생각해 보시려면 답을 일주일 미루셔도 됩니다. 선수 이름을 누르면 능력치를 볼 수 있습니다.` }, 'toff', [['ok', '받아들인다']].concat(HOLD, [['no', '거절한다']]), o);
  }
  // 스카우트팀: 다섯 명 (2026-12-24 사용자 요청: 3 → 5 · 하던 저장도 두 명이 더 온다). 다른 구단 선수(지명 신인 포함)에게 보내면 며칠 뒤 잠재력 보고서가 온다
  const SCK = { B: '타자 전문', P: '투수 전문', A: '두루 봄' }, SCE = [7, 5.5, 4, 2.6, 1.5];
  const SCT = ['B', 'P', 'A', 'B', 'P'];
  function scNew(lg, i, k) { const Rn = rng(lg, `sc|${lg.my}|${i}|${k}`); let n = ''; for (let j = 0; j < 20 && !n; j++) { const p = T.genPlayer(Rn, `S${i}${j}`, 'SS', 50, {}); if (!p.foreign && !((lg.G.sc || {}).L || []).some(s => s.n === p.name)) n = p.name; } return { n: n || '김정훈', k: SCT[i] || 'A', g: 1 + Math.floor(Rn() * 3) + (Rn() < 0.25 ? 1 : 0), x: 0 }; }
  function scOf(lg) { const G = lg.G; if (!G.sc) { G.sc = { L: [0, 1, 2].map(i => scNew(lg, i, 0)), rep: {} }; if (Math.max(...G.sc.L.map(s => s.g)) < 3) G.sc.L[0].g = 3; } while (G.sc.L.length < SCT.length) G.sc.L.push(scNew(lg, G.sc.L.length, 0)); return G.sc; }
  const scG = s => Math.min(5, s.g + Math.floor(s.x / 6)), scFit = (s, p) => s.k === 'A' || (s.k === 'P') === isP(p), scDay = (s, p) => Math.max(3, 11 - scG(s) - (scFit(s, p) ? 2 : 0));
  const dqP = (lg, id) => { const e = lg.dq && lg.dq.L && lg.dq.L.find(x => x.p.id === id); return e || null; };
  const anyP = (lg, id) => lg.cards[id] || lg.players[id] || (dqP(lg, id) || {}).p || Sct.get(lg, id);
  function potOf(p) {   // 잠재력 = 다 컸을 때의 OVR (보관함 선수는 카드의 최고 능력치)
    if (!p) return 0; const o = ov(p); if (p.baseR) return Math.max(o, M.dispOvr(p.baseR, p.pos)); const a = p.age || 27; if (a > 27) return a <= M.devEnd(p) && p.pot ? Math.max(o, Math.min(p.pot, o + 4)) : o; const nat = 2 * Math.max(0, 24 - a) + 0.75 * Math.min(3, 27 - a); return Math.max(o, p.pot ? Math.min(p.pot, o + 3 * (28 - a) + 2) : Math.min(94, Math.round(o + nat)));   // 성장 한계가 높아도 남은 나이에 닿을 수 있는 만큼만
  }
  const mineP = (lg, id) => !!lg.cards[id] || (Mil.ent(lg, id) || {}).t === lg.my || lg.own.indexOf(id) >= 0 || (dqP(lg, id) || {}).t === lg.my;
  const potMax = (lg, p) => p.baseR || p.foreign || p.filler || (p.age || 27) > M.devEnd(p) ? 0 : Math.min(97, potOf(p) + M.devPx(lg, p));   // 랜덤 잠재력이 다 열렸을 때
  // 2026-12-25 (사용자 요청): 성장 · 노화 유형은 게임 안에서 보여 주지 않는다
  function potH(lg, id) {   // 잠재력 별: 내 구단은 그대로, 다른 구단은 스카우트 보고서가 있을 때만
    const p = anyP(lg, id); if (!p) return ''; if (mineP(lg, id)) { const a9 = L.starN(potOf(p)), b9 = L.starN(potMax(lg, p)); return `<span>잠재력 ${L.starH(a9)}${b9 > a9 ? ` <span class="tiny muted">잘 크면</span> ${L.starH(b9)}` : ''}</span>`; } const r = scOf(lg).rep[id];
    return r ? `<span>잠재력 ${L.starH(r.s)} <span class="tiny muted">스카우트 ${L.mdTxt(r.d)}</span></span>` : '<span class="muted">잠재력 ? <span class="tiny">스카우트를 보내면 볼 수 있다</span></span>';
  }
  const starRow = (lg, p) => `<div class="tiny">현재 ${L.starH(L.starN(ov(p)))} ${potH(lg, p.id)}</div>`;
  function scSend(lg, id, i) {
    const S1 = scOf(lg), s = S1.L[+i], p = anyP(lg, id); if (!s || s.job || !p || mineP(lg, id) || S1.L.some(x => x.job && x.job.id === id)) return; const n = scDay(s, p); s.job = { id, due: L.addDays(lg.G.w.date, n) }; X.msg = `${s.n} 스카우트가 ${p.name} 선수를 보러 떠났다. ${n}일 뒤 보고서가 온다`;
  }
  function scDaily(lg) {
    const S1 = lg.G.sc; if (!S1) return; const w = lg.G.w;
    for (const s of S1.L) {
      if (!s.job || s.job.due > w.date) continue; const id = s.job.id, p = anyP(lg, id); delete s.job; if (!p || p.ret) { say(lg, { cat: '구단', from: `${s.n} 스카우트`, title: '선수를 찾지 못하고 돌아왔습니다', body: '그 선수는 지금 리그에 없습니다.' }); continue; } if (mineP(lg, id)) continue;
      const Rn = rng(lg, `scr|${id}|${w.date}`), g = scG(s), z = Math.sqrt(-2 * Math.log(Math.max(1e-6, Rn()))) * Math.cos(6.2832 * Rn()), v = clamp(potOf(p) + z * SCE[g - 1] * (scFit(s, p) ? 1 : 1.5) * ((p.age || 27) > 27 ? 0.35 : 1), ov(p), 97), st = L.starN(v), now = L.starN(ov(p)), g0 = g; S1.rep[id] = { s: st, d: w.date }; s.x++;
      const K = isP(p) ? { vel: '구속', ctl: '제구', stf: '구위', brk: '변화구', sta: '체력', men: '멘탈' } : { con: '정확도', pow: '장타력', eye: '선구안', spd: '발', def: '수비', arm: '어깨' }, A = Object.keys(K).filter(k => p.r[k] != null).sort((a, b) => p.r[b] - p.r[a]), t = dqP(lg, id), tm = t ? t.t : (lg.teams.find(x => x.roster.indexOf(id) >= 0 || (x.fr || []).indexOf(id) >= 0) || {}).id;
      const star9 = n => '★'.repeat(Math.floor(n)) + (n % 1 ? '☆' : '') + ` (${n}개)`, tx = st - now >= 1.5 ? '아직 원석입니다. 앞으로 크게 자랄 선수라고 봅니다.' : st - now >= 0.5 ? '조금 더 자랄 여지가 있습니다.' : (p.age || 27) <= 24 ? '어리지만 지금 실력에서 크게 늘지는 않을 것 같습니다.' : '지금이 거의 다 자란 모습입니다.';
      const m = say(lg, { cat: '구단', from: `${s.n} 스카우트`, title: `🔎 스카우트 보고서 — ${p.name}${tm ? ` (${tn(lg, tm)})` : ''}`, body: `${nm(p)} ${L.kAge(p.age)}세\n\n■ 현재 능력 ${star9(now)}\n■ 잠재력 ${star9(st)}\n\n좋은 점: ${A.slice(0, 2).map(k => K[k]).join(', ')}\n아쉬운 점: ${A.slice(-2).map(k => K[k]).join(', ')}\n\n${tx}\n${g >= 4 ? '제 눈으로 확인했으니 믿으셔도 됩니다.' : g >= 3 ? '크게 틀리지는 않을 겁니다.' : '확신은 없습니다. 참고만 해 주세요.'}` }); m.go = 'scout'; m.gt = '스카우트 보기 ›'; m.mg1 = 1; halt();   /* 보고서가 오면 멈추고 메일을 보여 준다 (2026-12-24 사용자 요청) */
      if (scG(s) > g0) say(lg, { cat: '구단', from: '스카우트팀', title: `📈 ${s.n} 스카우트의 눈이 더 정확해졌습니다`, body: '경험이 쌓여 보고서가 더 정확해지고 빨라집니다.' });
    }
  }
  function scTrim(lg) { const S1 = lg.G.sc; if (!S1) return; const K = Object.keys(S1.rep).filter(id => (lg.players[id] ? !lg.players[id].ret && lg.own.indexOf(id) < 0 : Sct.get(lg, id)) && S1.rep[id].d >= L.ymd(lg.year - 2, 1, 1)).sort((a, b) => S1.rep[a].d < S1.rep[b].d ? 1 : -1).slice(0, 60), o = S1.rep; S1.rep = {}; for (const id of K) S1.rep[id] = o[id]; }
  function scBox(lg) {   // [구단] 탭
    const S1 = scOf(lg), nm9 = id => { const p = anyP(lg, id); return p ? `<b class="l-pn" data-act="m-l-pl" data-v="${esc(id)}">${esc(p.name)}</b>` : '-'; }, R9 = Object.entries(S1.rep).sort((a, b) => a[1].d < b[1].d ? 1 : -1).filter(([id]) => anyP(lg, id) && !mineP(lg, id)).slice(0, 12), can = S1.ch !== lg.year;
    return `<div class="panel"><h3>🔎 스카우트팀</h3><div class="tiny muted" style="margin-bottom:6px">우리 선수의 잠재력은 바로 보인다. 다른 구단과 아마추어 선수는 이름을 눌러 스카우트를 보내면 며칠 뒤 잠재력을 알려 준다. 실력이 좋을수록 빠르고 정확하다.</div>
      ${S1.L.map((s, i) => `<div class="m-scr"><div><b>${esc(s.n)}</b> <span class="tiny muted">${SCK[s.k]} · 보고서 ${s.x}건</span><br>실력 ${L.starH(scG(s))}</div>${s.job ? `<span class="tiny">${nm9(s.job.id)} 보는 중 · ${L.mdTxt(s.job.due)}</span>` : `<span class="tiny muted">대기 중</span>${can ? `<button class="btn small" data-act="m-scch" data-v="${i}">교체</button>` : ''}`}</div>`).join('')}
      <div class="tiny muted" style="margin-top:6px">${can ? '스카우트는 한 해에 한 명 새 사람으로 바꿀 수 있다. 누가 올지는 와 봐야 안다.' : '올해는 이미 한 명을 바꿨다.'}</div>
      ${R9.length ? `<h4 style="margin:12px 0 4px">보고서</h4>${R9.map(([id, r]) => { const p = anyP(lg, id); return `<div class="m-scr"><div>${nm9(id)} <span class="tiny muted">${esc(pko(p.pos))} · ${L.kAge(p.age)}세 · OVR ${ov(p)}</span></div><span>${L.starH(r.s)}</span></div>`; }).join('')}` : ''}</div>`;
  }
  // ---------- 신인 드래프트 (9월): 구단이 뽑고, 감독은 원하는 자리를 요청한다 ----------
  function draft(lg, quiet) {
    if (lg.dq && lg.dq.y === lg.year) return; const w = lg.G.w, y = lg.year, order = L.drOrderOf(lg, y), N = L.DR.rounds, want = lg.G.drPos, mine = [], D9 = Sct.draft(lg, order, N, want), A = D9.A;
    A.forEach((a, i) => { if (a.t === lg.my) mine.push([Math.floor(i / order.length) + 1, a.p]); });
    lg.dq = { y, L: A }; delete lg.G.drPos; uniq(lg); if (quiet) return;
    hallMail(lg, 'dr', { cat: '구단', from: '스카우트팀', title: `📣 ${y} KBO 신인 드래프트가 열린다`, body: `${N}라운드까지 ${A.length}명을 지명합니다. 1라운드 첫 번째 순서는 ${tn(lg, order[0])}, 우리는 ${order.indexOf(lg.my) + 1}번째입니다.${{ gold: ' 올해 고교 졸업반은 황금세대라는 평가를 받습니다.', good: ' 올해 고교 졸업반은 예년보다 좋은 선수가 많습니다.', lean: ' 올해는 예년보다 눈에 띄는 선수가 적습니다.' }[Sct._t.genK(lg, y)] || ''}${want ? `\n요청하신 ${pko(want)}를 1라운드에서 노리겠습니다.` : ''}\n\n지명식장에서 하나씩 볼 수도 있고, 결과만 바로 볼 수도 있습니다.` }, A.map((a, i) => [Math.floor(i / order.length) + 1, i + 1, a.t, a.p.id, a.p.name, a.p.pos, ov(a.p)]), [`📣 신인 드래프트 — ${mine[0][1].name} 지명`, `${mine.map(([r, p]) => `${r}라운드 ${p.name} (${pko(p.pos)}, OVR ${ov(p)})`).join('\n')}\n\n신인들은 내년 1월에 합류합니다.${want && mine[0][1].pos === want ? `\n요청하신 ${pko(want)}를 1라운드에서 뽑았습니다.` : ''}${D9.note.length ? `\n\n■ 부탁하신 선수\n${D9.note.join('\n')}` : ''}`]);
  }
  // ---------- FA: 계약은 구단이, 나는 잡아 달라 · 데려와 달라고 요청한다 ----------
  function openFa(lg) {
    const w = lg.G.w, t = team(lg, lg.my), u = t.user; t.user = true; try { L.plgFa(w, lg); } finally { if (u) t.user = u; else delete t.user; } lg.G.fa = { y: lg.year, n: 0, got: 0, r: {} };
    const A = w.lfa; if (!A || !A.n) return; const mine = A.who.filter(x => x.from === lg.my);
    const m = say(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: `💼 FA 시장이 열렸습니다${mine.length ? ` — 우리 선수 ${mine.length}명` : ''}`, body: `오늘부터 FA 선수와 협상할 수 있습니다. 계약은 한 명씩 발표됩니다.\n\n${mine.length ? `우리 구단에서 나온 선수\n${mine.map(x => { const Z = faInfo(lg, x.id), z = xrTxt(lg, x.id); return `${x.name}(${pko(x.pos)}, OVR ${x.ovr})${Z ? ` — ${popTxt(Z.pop)}` : ''}${z ? `\n   ${z}` : ''}`; }).join('\n')}\n\n` : ''}꼭 잡고 싶은 선수나 데려오고 싶은 선수가 있으면 [구단]에서 요청해 주세요. 협상과 계약은 구단이 합니다.` }); m.mg1 = 1; m.go = 'club'; halt();
  }
  // 협상 (2026-12-23 사용자 요청): 선수가 원하는 것 · 구단마다의 제시액 · 그 구단의 순위와 자리를 견줘서 정한다
  const FTY = { cash: ['💰', '돈을 가장 중요하게 본다'], win: ['🏆', '우승할 수 있는 팀을 원한다'], play: ['⚾', '주전으로 뛸 수 있는 팀을 원한다'], home: ['🏠', '정든 팀에 남고 싶어 한다'] }, FPU = [['구단 판단에 맡긴다', 0, 0], ['조금 더 써 달라', 0.09, 30], ['꼭 데려와 달라', 0.19, 45]];
  const wonE = n => L.wonTxt(Math.max(1, Math.round(n / 10000)) * 10000);
  const faBud = lg => { const u = rng(lg, `fab|${lg.my}|${lg.year}`)(); return Math.round((500000 + trust(lg) * 9000) * (0.85 + u * 0.3) / 10000) * 10000; };   // 올겨울 FA에 쓸 돈 (만원). 신뢰도가 높을수록 많다
  const spots = (lg, k, no) => lg.own.map(id => lg.players[id]).concat(Object.values(lg.cards)).filter(p => p && p.id !== no && pk(p.pos) === k).map(ov).sort((a, b) => b - a);
  function faInfo(lg, id) {   // 시세 · 선수 성향 · 구단마다의 조건
    const w = lg.G.w, F = lg.G.fa, x = w.lfa.who.find(q => q.id === id), p = lg.players[id]; if (!x || !p) return null; const Rn = rng(lg, `fai|${lg.year}|${id}`), D = L.ctPeek(w, lg, x), H = withLg(lg, s => L.tmHoles(s, lg)), rk = {}, k = pk(x.pos), home = x.from === lg.my;
    M.leagueStandings(lg).forEach((s, i) => { rk[s.id] = i + 1; }); const a = p.age || 30, u = Rn(), ty = a >= 32 ? (u < 0.4 ? 'win' : u < 0.65 ? 'cash' : u < 0.8 ? 'play' : 'home') : u < 0.4 ? 'cash' : u < 0.6 ? 'win' : u < 0.8 ? 'play' : 'home';
    // 시장 인기 (2026-12-23 사용자 요청): 찾는 팀이 많으면 시세가 뛰고, 없으면 떨어진다. 나이 · 실력 · 그 자리가 급한 팀 · 그해 분위기
    const hole = t => (H[t] || {})[k] || 0, need = lg.teams.filter(t => t.id !== x.from && hole(t.id) >= 4).length, pop = clamp(0.98 + L.gauss(rng(lg, `fpop|${lg.year}|${id}`)) * 0.15 + (x.ovr - 75) * 0.012 + (need - 2) * 0.035 - Math.max(0, a - 31) * 0.035, 0.6, 1.5), lim = 0.8 * Math.min(1, pop);
    const cand = lg.teams.filter(t => t.id !== lg.my && t.id !== x.from).map(t => ({ t: t.id, h: hole(t.id), z: hole(t.id) + Rn() * 7 })).sort((q, r) => r.z - q.z).slice(0, Math.max(home ? 0 : 1, (pop < 0.78 ? 0 : 1) + (x.ovr >= 74 && pop >= 0.9 ? 1 : 0) + (x.ovr >= 79 || pop >= 1.2 ? 1 : 0)));
    const O = cand.map(c => ({ t: c.t, f: pop * clamp(0.9 + Rn() * 0.2 + c.h * 0.008, 0.85, 1.25), play: clamp(c.h / 8, -1, 1) })); if (!home) O.push({ t: x.from, f: pop * (0.92 + Rn() * 0.18), play: 0.6 });
    const S1 = spots(lg, k, id), cut = S1[(NEED[k] || 1) - 1] || 45, mine = pu => { const left = faBud(lg) - (F.sp || 0), f = Math.min((0.885 + trust(lg) * 0.0015 + FPU[pu][1]) * (pop < 1 ? pop : 1 + (pop - 1) * 0.75), left / Math.max(1, D.total)); return { t: lg.my, f, play: home ? 0.6 : clamp((x.ovr - cut) / 8, -1, 1) }; };
    const sc = o => { const g = { cash: (o.f / pop - 1) * 19 * (ty === 'cash' ? 1.7 : 1), win: (5.5 - rk[o.t]) / 4.5 * (ty === 'win' ? 2.8 : 1), play: o.play * (ty === 'play' ? 2.6 : 1), home: o.t === x.from ? (ty === 'home' ? 3.6 : 1.2) : 0 }; o.g = g; o.s = g.cash + g.win + g.play + g.home; return o; };
    return { x, p, D, ty, rk, hole, home, pop, lim, O: O.map(sc), mine: pu => sc(mine(pu)) };
  }
  const faRoll = (Z, me, Rn) => Z.O.concat(me ? [me] : []).map(o => [o, o.s + L.gauss(Rn) * 2.1]).sort((a, b) => b[1] - a[1])[0][0];
  const popTxt = p => p >= 1.2 ? '🔥 인기가 아주 많다. 몸값이 뛰었다' : p >= 1.06 ? '📈 찾는 팀이 많다' : p > 0.9 ? '관심은 평범한 편이다' : p > 0.78 ? '📉 관심이 적다' : '🥶 찾는 팀이 거의 없다. 몸값이 떨어졌다';
  const xrTxt = (lg, id) => { const z = lg.G.xr && lg.G.xr[id]; return z ? `${z.y}년에 우리가 제시했던 다년계약: ${z.yrs}년 ${wonE(z.total)}` : ''; };
  function xrEnd(lg, id, to) {   // 다년계약을 마다하고 나간 선수의 FA 결과를 그때 조건과 견준다
    const z = lg.G.xr && lg.G.xr[id], d = lg.G.w.pct && lg.G.w.pct[id]; if (!z || !d) return ''; const r = d.aav / Math.max(1, z.aav); delete lg.G.xr[id]; if (lg.faGo) delete lg.faGo[id];
    return `\n\n■ 다년계약 제안과 비교\n${z.y}년 우리 제안: ${z.yrs}년 ${wonE(z.total)} (1년에 ${wonE(z.aav)})\n이번 계약: ${d.yrs}년 ${wonE(d.total)} (1년에 ${wonE(d.aav)})\n${r >= 1.08 ? `${to === lg.my ? '시장에 다녀오면서 몸값이 올랐다.' : '시장에 나가 더 좋은 조건을 받았다.'}` : r <= 0.92 ? '시장 반응이 차가워 그때보다 적은 금액에 도장을 찍었다.' : '그때 제안과 비슷한 수준이다.'}`;
  }
  function faOdds(lg, Z, pu) { const me = Z.mine(pu); if (me.f < Z.lim) return 0; const Rn = rng(lg, `fao|${lg.year}|${Z.x.id}`); let n = 0; for (let i = 0; i < 300; i++) if (faRoll(Z, me, Rn) === me) n++; return n / 300; }
  const odTxt = o => o <= 0 ? '어렵다' : o >= 0.65 ? '높다' : o >= 0.42 ? '반반이다' : o >= 0.2 ? '낮다' : '아주 낮다';
  const faGot = F => (F.got || 0) + Object.values(F.r).filter(v => v === 2).length;
  function faPop(lg, id) {   // 협상 창: 선수 상황 · 상대 구단 제시액 · 우리 제시액
    const F = lg.G.fa, Z = faInfo(lg, id), e = (lg.G.w.lfa.q || []).find(q => q.id === id); if (!Z || !e || F.r[id]) return; const { x, p, D, ty } = Z, left = faBud(lg) - (F.sp || 0), no = F.n >= 3 ? '올겨울 요청을 모두 썼다' : !Z.home && faGot(F) >= 2 ? '올겨울 외부 영입은 2명까지다' : Z.mine(2).f < Z.lim ? '남은 예산으로는 제시할 수 없다' : '';
    const pl = Z.mine(0).play, cl = [Z.home ? '우리 팀에서 뛰던 선수다' : pl >= 0.5 ? '우리 팀에 오면 바로 주전이다' : pl >= 0 ? '우리 팀에 오면 주전 경쟁을 한다' : '우리 팀에는 그 자리에 더 좋은 선수가 있다', `우리는 올해 ${Z.rk[lg.my]}위였다`];
    GG().$modal.innerHTML = fixTxt(`<div class="overlay" data-act="m-close"><div class="sheet l-sheet"><h3>💼 ${esc(x.name)} ${Z.home ? '잔류' : '영입'} 협상</h3><div class="small muted">${esc(tn(lg, x.from))} · ${esc(pko(x.pos))} · OVR ${x.ovr} · ${L.kAge(p.age)}세</div>
      <h4>선수 상황</h4><div class="small">${FTY[ty][0]} ${FTY[ty][1]}<br>${cl.map(esc).join('<br>')}<br>시장 반응: ${popTxt(Z.pop)}<br>예상 시세 <b>${D.yrs}년 ${wonE(D.total * Z.pop)}</b>${xrTxt(lg, id) ? `<br><span class="muted">${esc(xrTxt(lg, id))}</span>` : ''}</div>
      <h4>상대 구단 제시액 <span class="tiny muted">(소문)</span></h4>${Z.O.slice().sort((a, b) => b.f - a.f).map(o => `<div class="small m-sumr"><b>${esc(tn(lg, o.t))}</b> <span class="muted">${o.t === x.from ? '원소속팀 · ' : ''}${Z.rk[o.t]}위${o.t !== x.from && Z.hole(o.t) >= 4 ? ' · 그 자리가 급하다' : ''}</span><span>${D.yrs}년 ${wonE(D.total * o.f)}</span></div>`).join('') || '<div class="small muted">아직 제안한 구단이 없다.</div>'}
      <h4>우리 구단 제시액</h4><div class="tiny muted" style="margin-bottom:4px">남은 FA 예산 약 ${wonE(Math.max(0, left))} · 남은 요청 ${Math.max(0, 3 - F.n)}번</div>${no ? `<div class="small">🔒 ${esc(no)}</div>` : FPU.map(([t, , tr], i) => { const m = Z.mine(i), z = trust(lg) < tr ? `신뢰도 ${tr} 이상일 때` : m.f < Z.lim ? '예산 부족' : i && m.f <= Z.mine(i - 1).f + 0.005 ? '예산이 더 없다' : ''; return `<button class="btn block" data-act="m-fao" data-v="${esc(id)}" data-k="${i}" ${z ? 'disabled' : ''} style="margin-top:6px">${Z.home && i === 2 ? '꼭 잡아 달라' : t}<br><span class="tiny">${z || `${D.yrs}년 ${wonE(D.total * m.f)} · 가능성이 ${odTxt(faOdds(lg, Z, i))}${i === 2 ? ' · 신뢰도 -2' : ''}`}</span></button>`; }).join('')}
      <button class="btn block" data-act="m-close" style="margin-top:12px">닫기</button></div></div>`);
  }
  function faSettle(lg, e) {   // 계약하는 날: 요청한 선수는 조건을 견줘서 정한다 → 소식에 붙일 글
    const F = lg.G.fa, q = F && F.y === lg.year && F.o && F.o[e.id], Z = q ? faInfo(lg, e.id) : null; if (!Z) return ''; let me = Z.mine(q.p); if (me.f < Z.lim) me = null; if (!me && !Z.O.length) { delete F.o[e.id]; F.r[e.id] = 4; e.f = Z.pop * 0.95; return ''; } const w = faRoll(Z, me, rng(lg, `fas|${lg.year}|${e.id}`)), won = w === me; e.to = w.t; e.f = w.f; delete F.o[e.id]; F.r[e.id] = won ? 5 : 4; if (won) F.sp = (F.sp || 0) + Math.round(Z.D.total * w.f);
    const L0 = Z.O.concat(me ? [me] : []).sort((a, b) => b.f - a.f).map(o => `${tn(lg, o.t)}${o === me ? ' (우리)' : ''}: ${Z.D.yrs}년 ${wonE(Z.D.total * o.f)}${o === w ? ' ✔' : ''}`), vs = won ? Z.O.slice().sort((a, b) => b.s - a.s)[0] : me, WHY = { cash: '제시액이 더 좋았다', win: '우승에 더 가까운 팀이라고 봤다', play: '뛸 자리가 더 확실했다', home: '정든 팀에 남고 싶어 했다' };
    const y = vs ? Object.keys(WHY).map(k => [k, w.g[k] - vs.g[k]]).sort((a, b) => b[1] - a[1])[0] : null; return `\n\n■ 구단별 제시액\n${L0.join('\n')}\n\n■ 고른 이유\n${!me ? '우리는 남은 예산이 모자라 제시하지 못했다' : y && y[1] > 0.3 ? WHY[y[0]] : '조건이 비슷해서 끝까지 고민했다'}${won ? `\n\n남은 FA 예산은 약 ${wonE(Math.max(0, faBud(lg) - F.sp))}입니다.` : ''}`;
  }
  function faOne(lg) {
    const w = lg.G.w, A = w.lfa, e = A.q[0], x = A.who.find(q => q.id === e.id), rs8 = faSettle(lg, e), own0 = new Set(lg.own); if (e.f == null && x) { const Z = faInfo(lg, e.id); if (Z) e.f = Z.pop * (0.93 + rng(lg, `faf|${lg.year}|${e.id}`)() * 0.14); }   // 우리가 나서지 않은 계약도 시장 인기만큼
    const n = L.lfaNext(w, lg); fixOwn(lg); if (!n) return; const rs9 = rs8 + xrEnd(lg, e.id, e.to); const mine = x && (x.from === lg.my || e.to === lg.my);
    if (mine) { n.big = 1; for (const id of lg.own) if (!own0.has(id)) lg.G.mor[id] = 70; if (e.to === lg.my && x.from !== lg.my) lg.G.fa.got++; }
    L.plgNews(w, lg, 'fa', n); if (rs9 && w.mail[0]) w.mail[0].body += rs9; if (mine || rs9) { w.mail[0].mg1 = 1; w.mail[0].cat = '구단'; halt(); } else if (R && R.mode === 'auto' && (lg.G.set.nw || 'all') === 'all' && x && x.ovr >= 74) { w.mail[0].mg1 = 1; halt(); }
  }
  function faFlush(lg) { const A = lg.G.w.lfa; if (!A || A.y !== String(lg.year)) return; A.rm = []; while (A.q && A.q.length) faOne(lg); }
  function faAsk(lg, id, pu) {
    const G = lg.G, F = G.fa, e = (G.w.lfa.q || []).find(q => q.id === id), Z = e && !F.r[id] && F.n < 3 ? faInfo(lg, id) : null; pu = clamp(+pu || 0, 0, 2); if (!Z || (!Z.home && faGot(F) >= 2) || trust(lg) < FPU[pu][2]) return; const m = Z.mine(pu); if (m.f < Z.lim) return;
    F.n++; F.r[id] = Z.home ? 1 : 2; (F.o || (F.o = {}))[id] = { p: pu }; if (pu === 2) addTrust(lg, -2, 'FA에 무리한 투자를 요청');
    say(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: `${Z.x.name} 선수, ${Z.home ? '잡아 보겠습니다' : '영입에 나서겠습니다'}`, body: `${Z.D.yrs}년 ${wonE(Z.D.total * m.f)}을 제시하겠습니다.${pu === 2 ? ' 구단으로서는 무리한 금액입니다.' : ''} 다른 구단도 움직이고 있어서 결과는 장담할 수 없습니다.\n\n결과가 나오면 바로 알려 드리겠습니다.${Z.home ? '' : ' 데려오면 보상선수 한 명을 보내야 합니다.'}` });
  }
  // ---------- 구단에 요청: 트레이드 · 외국인 교체 · 지명 자리 ----------
  const cntPos = (lg, k) => lg.own.filter(id => { const p = lg.players[id]; return p && pk(p.pos) === k; }).length + Object.values(lg.cards).filter(p => pk(p.pos) === k).length;
  function reqWhy(lg, k) {   // 지금 요청할 수 없는 이유
    const G = lg.G, c = lg.cur, md = G.w.date.slice(5), w = c.phase === 'reg' && c.day === 0 || c.phase === 'done'; if (G.out || G.end) return '맡은 구단이 없다'; if (G.req.some(r => r.k === k && r.st !== 'end')) return '이미 요청해 둔 일이 있다';
    if (trust(lg) < 25) return '신뢰도가 낮아 구단이 들어주지 않는다'; if (c.phase === 'post' || c.phase === 'regDone') return '가을야구 중에는 할 수 없다';
    if (k === 'trade' && !w && md >= CFG.dead) return md === CFG.dead ? '오늘이 트레이드 마감일이라 새로 알아볼 시간이 없다' : '트레이드 마감(7월 31일)이 지났다. 포스트시즌이 끝난 다음 날 다시 열린다'; if (k === 'trade' && c.phase === 'done' && !c.mgEnd) return '포스트시즌이 끝난 다음 날부터 요청할 수 있다'; if (k === 'fo' && !w && md === CFG.foDead) return '오늘이 외국인 교체 마감일이라 새로 알아볼 시간이 없다'; if (k === 'fo' && (c.phase === 'done' || md > CFG.foDead && !w)) return c.phase === 'done' ? '외국인 선수는 새해에 정리된다. 1월부터 요청할 수 있다' : '외국인 교체 마감(8월 15일)이 지났다';
    const l = G.last && G.last[k]; if (l && L.dayDiff(l, G.w.date) < 14) return `조금 뒤에 다시 요청할 수 있다 (${14 - L.dayDiff(l, G.w.date)}일)`; return '';
  }
  // 답은 마감일을 넘기지 않는다
  function request(lg, k, o) { const w = lg.G.w, Rn = rng(lg, `req|${k}|${w.date}`), n = 3 + Math.floor(Rn() * 5), dl = lg.cur.phase === 'reg' && lg.cur.day > 0 ? lg.year + '-' + (k === 'fo' ? CFG.foDead : CFG.dead) : '9', d0 = L.addDays(w.date, n), due = d0 > dl ? dl : d0; lg.G.req.push(Object.assign({ i: ++w.mailSeq, k, at: w.date, due, st: 'look', rm: k === 'trade' && Rn() < 0.6 ? L.addDays(w.date, 1) : null }, o)); (lg.G.last || (lg.G.last = {}))[k] = w.date; }
  function reqDaily(lg) {
    const G = lg.G, w = G.w; for (const r of G.req.slice()) {
      if ((r.st !== 'look' && r.st !== 'talk') || w.date < r.due) continue; if (r.st === 'talk') { trTalk(lg, r); continue; } const late = lg.cur.phase === 'reg' && lg.cur.day > 0 && w.date.slice(5) > (r.k === 'fo' ? CFG.foDead : CFG.dead), O = late ? [] : r.k === 'fo' ? foFind(lg, r) : tradeFind(lg, r); r.st = 'end';
      if (!O.length) { say(lg, { cat: '구단', from: '운영팀', title: '요청하신 건은 찾지 못했습니다', body: `${reqTxt(lg, r)}\n\n조건이 맞는 구단이 없었습니다. ${r.k !== 'fo' && r.id && r.pos ? '자리나 선수 중 하나만 정해 주시면 더 넓게 찾아볼 수 있습니다.' : '나중에 다시 요청해 주세요.'}` }); G.req = G.req.filter(x => x !== r); continue; }
      if (r.find) { const m = say(lg, { cat: '구단', from: '스카우트팀', title: `🌏 ${FMK[r.g]} ${pko(r.pos)} 후보 ${O.length}명을 찾았습니다`, body: `${O.map((o, i) => `${i + 1}. ${offTxt(lg, r, o)}`).join('\n\n')}\n\n더 자세히 보고 싶으시면 [스카우트] → [외국인]에서 입단테스트를 신청해 주세요. 바로 계약을 제시하실 수도 있습니다.` }); m.mg1 = 1; m.go = 'scout'; m.gt = '외국인 시장 보러 가기 ›'; m.fm = O[0].k; m.fg = [r.g, r.pos]; halt(); continue; }
      r.st = 'offer'; r.O = O; ask(lg, { cat: '구단', from: '운영팀', title: r.k === 'fo' ? `🌏 ${L.foK(lg.players[r.id] || {})} 선수 후보 ${O.length}명을 찾았습니다` : `🔁 트레이드 후보 ${O.length}건을 가져왔습니다`, body: `${reqTxt(lg, r)}\n\n${O.map((o, i) => `${i + 1}. ${offTxt(lg, r, o)}`).join(r.k === 'fo' || O.some(o => o.why) ? '\n\n' : '\n')}\n\n${r.k === 'fo' ? '예상 OVR은 스카우트의 짐작이라 실제와 다를 수 있습니다. 경력도 보고 골라 주세요. 고르시면 구단이 바로 계약하겠습니다.' : '고르시면 구단이 제안을 넣겠습니다. 받아들일지는 상대 구단이 정합니다.'}` }, 'req', O.map((o, i) => [String(i), r.k === 'fo' && o.name ? `${i + 1}번 ${o.name} 선수와 계약한다` : r.k === 'fo' ? `${i + 1}번으로 진행한다` : `${i + 1}번으로 제안한다`]).concat(r.k === 'fo' ? [] : HOLD, [['no', '이번에는 하지 않는다']]), { i: r.i });
    }
    G.req = G.req.filter(r => r.st !== 'end');
  }
  // ---------- 트레이드 제안 보류 (2026-12-24 사용자 요청): 일주일 동안 진행을 막지 않고, 그동안 언제든 답할 수 있다 ----------
  const HOLD = [['hold', '⏳ 답을 일주일 미룬다']], RTO = [['rt', '보류권을 행사한다'], ['free', '보류권을 포기한다']], FO_END = '03-10';   // 'hold'는 답을 미루는 것, 'rt'는 보류권 (2026-12-26: 둘이 같은 이름이라 보류권을 고르면 답이 미뤄지던 문제)
  const hdMax = (lg, m) => { const c = lg.cur; if (m && m.mk === 'foe') return `${lg.year}-${FO_END}`; return c.phase === 'done' ? `${lg.year}-12-28` : `${lg.year}-07-30`; };
  function holdGo(lg, m) { const w = lg.G.w, d7 = m.mk === 'foe' ? hdMax(lg, m) : L.addDays(w.date, 7), mx = hdMax(lg, m), d = d7 > mx ? mx : d7; m.need.opts = m.need.opts.filter(x => x[0] !== 'hold'); if (d <= w.date) { X.msg = '마감이 코앞이라 미룰 수 없다. 지금 답해야 한다'; return; } m.hold = d; m.read = true; X.msg = `${L.mdTxt(d)}까지 답을 미뤘다. 그 전에 언제든 소식함에서 답할 수 있다`; }
  function holdOk(lg, m) {   // 보류한 사이 조건이 그대로인가
    const D = m.md || {}, ok = o => { const t = team(lg, o.t), fo = faOpenIds(lg); return t && o.give.every(id => lg.own.indexOf(id) >= 0 && !fo.has(id)) && o.recv.every(id => t.roster.indexOf(id) >= 0); }; if (m.mk === 'toff') return ok(D); if (m.mk === 'req') { const r = lg.G.req.find(x => x.i === D.i); return !!(r && r.O && r.O.some(ok)); } if (m.mk === 'foe') return lg.own.indexOf(D.id) >= 0; return true;
  }
  function holdDaily(lg) {
    const w = lg.G.w; for (const m of w.mail) {
      if (!m.hold || m.done || !m.need) continue; const end = m.hold <= w.date; if (holdOk(lg, m) && !lg.G.out) { if (end) { m.hold = null; m.read = false; m.body += `\n\n${m.mk === 'foe' ? '재계약 마감일이 됐습니다.' : '답을 미룬 기간이 끝났습니다.'} 이제 답해 주세요.`; halt(); } continue; }
      if (m.mk === 'foe') { m.done = 'gone'; m.ans = '이미 팀을 떠났다'; m.hold = null; continue; }
      m.done = 'gone'; m.ans = '무산됐다'; m.hold = null; m.body += '\n\n— 그 사이 선수 상황이 바뀌어 없던 일이 됐다 —'; if (m.mk === 'req') lg.G.req = lg.G.req.filter(x => x.i !== (m.md || {}).i); const n = say(lg, { cat: '구단', from: '운영팀', title: '답을 미뤄 둔 트레이드가 무산됐습니다', body: `${m.title.replace(/^\S+ /, '')}\n\n기다리는 사이 선수 상황이 바뀌어 더 진행할 수 없습니다.` }); n.mg1 = 1; halt();
      break;
    }
  }
  const reqTxt = (lg, r) => r.find ? `요청: ${FMK[r.g]} ${pko(r.pos)} 찾기` : r.k === 'fo' && r.pos ? `요청: ${(lg.players[r.id] || {}).name || ''} 대신 뛸 ${L.foK(lg.players[r.id] || {})} ${pko(r.pos)}` : r.id && r.pos ? `요청: ${[r.id, r.id2].filter(Boolean).map(id => (lg.players[id] || {}).name || '').join(' · ')} 선수를 보내고 ${pko(r.pos)} 데려오기` : r.id2 ? `요청: ${[r.id, r.id2].map(id => (lg.players[id] || {}).name || '').join(' · ')} 트레이드` : r.k === 'fo' ? `요청: ${(lg.players[r.id] || {}).name || ''} 대신 뛸 ${L.foK(lg.players[r.id] || {})} 선수` : r.id ? `요청: ${(lg.players[r.id] || {}).name || ''} 트레이드` : `요청: ${pko(r.pos)} 보강`;
  const offTxt = (lg, r, o) => r.k === 'fo' ? `${o.name ? `${o.name}${o.na ? ` (${o.na})` : ''} · ` : ''}${pko(o.pos)} · ${L.kAge(o.age)}세 · 예상 OVR ${o.lo != null ? rTx(o) : Math.round(o.tgt)}${o.cv ? `\n${o.cv.map(x => '   ' + x).join('\n')}` : ''}` : `${tn(lg, o.t)} ${o.recv.map(id => `${nm(lg.players[id])} ${L.kAge(lg.players[id].age)}세`).join(' + ')} ↔ 우리 ${o.give.map(id => nm(lg.players[id])).join(' + ')}${o.why ? `\n   상대 사정: ${o.why.join(', ')}\n   받아들일 가능성: ${odTxt(trOdds(lg, o))}` : ''}`;
  // 선수 값 = OVR + 나이 (어릴수록 더, 서른이 넘으면 덜). 받는 선수와 비슷한 급이 한 명은 가야 하고, 두 번째 선수는 조금만 보탠다 (2026-12-23 사용자 요청: 후보 둘로 특급 선수를 데려올 수 없게)
  const tVal = p => { const a = p.age || 27; return ov(p) + (a < 27 ? Math.min(3, (27 - a) * 0.5) : a > 30 ? -Math.min(5, (a - 30) * 0.5) : 0); };
  const TRD = { gap: 6, two: 0.25, base: 55, over: 6 };   // gap: 가장 좋은 선수의 값이 이만큼까지만 낮아도 된다 · over: 우리가 더 주는 한도
  // 상대 구단이 보는 값 (2026-12-23 사용자 요청): 순위 · 그 선수의 팀 안 위치 · 우리 선수가 필요한지
  function trView(lg) {
    const c = lg.cur, rk = {}, P = lg.players; (c.phase === 'reg' && c.day < 20 ? powRank(lg) : M.leagueStandings(lg).map(s => s.id)).forEach((t, i) => { rk[t] = i + 1; });
    return (t, x, g, hole) => {   // → [선수를 내주기 싫은 정도, 우리 선수가 더 반가운 정도, 이유]
      const p = P[x], k = pk(p.pos), T0 = t.roster.map(id => P[id]).filter(q => q && !q.foreign), same = t.roster.map(id => P[id]).filter(q => q && pk(q.pos) === k && ov(q) > ov(p)).length, face = L.isFace(lg, t, x), star = face || T0.filter(q => ov(q) > ov(p)).length < 2, reg = same < (NEED[k] || 1), up = rk[t.id] <= 3, dn = rk[t.id] >= 8, a = p.age || 27, ga = P[g].age || 27, W = []; let ask9 = 0, like = 0;
      if (star) { ask9 += face ? 6 : 3; W.push(face ? `${L.jo(p.name, "은", "는")} 팀의 간판이라 웬만해서는 내주지 않는다` : `${L.jo(p.name, "은", "는")} 팀의 간판급 선수다`); } else if (!reg) { ask9 -= 1.5; W.push(`${p.name}의 자리에 더 좋은 선수가 있다`); } else ask9 += 0.5;
      if (dn && a >= 30) { ask9 -= 1.5; W.push(`${rk[t.id]}위라 젊은 팀으로 바꾸는 중이다`); } else if (dn && a <= 25) { ask9 += 2; W.push(`${rk[t.id]}위라 젊은 선수를 아낀다`); } else if (up && reg) { ask9 += 1; W.push(`${rk[t.id]}위라 주전을 쉽게 내주지 않는다`); }
      if (hole >= 3) { like += Math.min(2.5, hole * 0.25); W.push(`${pko(P[g].pos)} 자리가 약하다`); } else if (hole <= -3) { like -= 1; W.push(`${pko(P[g].pos)} 자리는 이미 튼튼하다`); }
      if (dn && ga >= 32) { like -= 1.5; W.push('나이 많은 선수는 반기지 않는다'); } else if (dn && ga <= 25) like += 1.5; else if (up && ga >= 28) like += 0.5;
      return [ask9, like, W.length ? W : ['특별히 급한 사정은 없다']];
    };
  }
  const trOdds = (lg, o) => o.m == null ? 0.8 : clamp(0.55 + o.m * 0.12 + (trust(lg) - 60) * 0.002, 0.08, 0.95);
  function trTalk(lg, r) {   // 상대 구단의 답
    const w = lg.G.w, o = r.sel, t = team(lg, o.t), P = lg.players, Rn = rng(lg, 'trt|' + r.i), p = trOdds(lg, o), u = Rn(), fr = `${tn(lg, o.t)} 단장`, one = ids => ids.map(id => (P[id] || {}).name).join('·'); r.st = 'end'; lg.G.req = lg.G.req.filter(x => x !== r);
    if (o.give.some(id => lg.own.indexOf(id) < 0) || !t || o.recv.some(id => t.roster.indexOf(id) < 0)) { say(lg, { cat: '구단', from: '운영팀', title: '트레이드 이야기가 끝났습니다', body: '그 사이 선수 상황이 바뀌어 더 진행할 수 없습니다.' }); return 'gone'; }
    if (u < p) { tradeDo(lg, o); return 'ok'; }
    if (o.give.length === 1 && u < p + (1 - p) * 0.5) {   // 한 명을 더 달라고 한다
      const H = withLg(lg, s => L.tmHoles(s, lg)), fo = faOpenIds(lg), g0 = ov(P[o.give[0]]), ex = lg.own.filter(id => { const q = P[id]; return q && id !== o.give[0] && !q.foreign && q.role !== 'TW' && q.tdY !== lg.year && !fo.has(id) && ov(q) >= 52 && ov(q) <= g0 - 4 && cntPos(lg, pk(q.pos)) - (pk(q.pos) === pk(P[o.give[0]].pos) ? 1 : 0) > (NEED[pk(q.pos)] || 1); }).map(id => [id, ((H[o.t] || {})[pk(P[id].pos)] || 0) - Math.abs(ov(P[id]) - 60) * 0.6 + Rn() * 3]).sort((a, b) => b[1] - a[1])[0];
      if (ex) { const ln = id => `${nm(P[id])} ${L.kAge(P[id].age)}세`; ask(lg, { cat: '구단', from: fr, title: `🔁 ${tn(lg, o.t)}에서 한 명을 더 원한다`, body: `"${one(o.recv)} 선수를 보내려면 ${one(o.give)} 선수만으로는 모자랍니다. ${P[ex[0]].name} 선수까지 주시면 바로 하겠습니다."\n\n■ 받는 선수\n${o.recv.map(ln).join('\n')}\n\n■ 보내는 선수\n${o.give.concat(ex[0]).map(ln).join('\n')}\n\n받아들이시면 바로 진행하고, 거절하시면 이 이야기는 끝납니다.` }, 'toff', [['ok', '받아들인다']].concat(HOLD, [['no', '거절한다']]), { t: o.t, recv: o.recv, give: o.give.concat(ex[0]) }); return 'more'; }
    }
    const m = say(lg, { cat: '구단', from: fr, title: `🔁 ${tn(lg, o.t)}에서 트레이드를 거절했다`, body: `"${one(o.recv)} 선수는 이 조건으로 보낼 수 없습니다."\n\n제안: ${offTxt(lg, { k: 'trade' }, { t: o.t, recv: o.recv, give: o.give })}${o.why ? `\n상대 사정: ${o.why.join(', ')}` : ''}` }); m.mg1 = 1; halt(); return 'no';
  }
  function trGo(lg, r, i) {   // 고른 조건으로 제안을 넣는다. 마감이 코앞이면 바로 답을 듣는다
    const w = lg.G.w, dl = lg.cur.phase === 'reg' && lg.cur.day > 0 ? lg.year + '-' + CFG.dead : '9', due = L.addDays(w.date, 1 + Math.floor(rng(lg, 'trg|' + r.i)() * 3)); r.sel = r.O[i]; delete r.O; if (!r.sel) return ''; if (due <= dl) { r.st = 'talk'; r.due = due; lg.G.req.push(r); return `${tn(lg, r.sel.t)}에 제안을 넣었다. ${L.mdTxt(due)}쯤 답이 온다.`; }
    const k = trTalk(lg, r); return k === 'ok' ? '마감 직전이라 바로 답이 왔다. 트레이드가 성사됐다.' : k === 'more' ? '마감 직전이라 바로 답이 왔다. 상대가 조건을 바꿔 제안했다.' : '마감 직전이라 바로 답이 왔다. 성사되지 않았다.';
  }
  function tradeFind(lg, r) {
    const V9 = trView(lg), P = lg.players, y = lg.year, C = []; const H = withLg(lg, w => L.tmHoles(w, lg)), val = id => tVal(P[id]), fo = faOpenIds(lg), ok = id => { const p = P[id]; return p && !p.foreign && p.role !== 'TW' && p.tdY !== y && !fo.has(id); }; if (r.id && fo.has(r.id) || r.id2 && (fo.has(r.id2) || lg.own.indexOf(r.id2) < 0)) return [];
    const minePos = k => lg.own.map(id => P[id]).concat(Object.values(lg.cards)).filter(p => p && pk(p.pos) === k).map(ov).sort((a, b) => b - a), cut = k => { const a = minePos(k), n = NEED[k] || 1; return a[Math.min(n, a.length) - 1] || 40; };
    const sur = r.pos ? lg.own.filter(id => ok(id) && pk(P[id].pos) !== r.pos && cntPos(lg, pk(P[id].pos)) > (NEED[pk(P[id].pos)] || 1)) : [], both = !!(r.id && r.pos);   // both: 내보낼 선수와 원하는 자리를 함께 골랐다 (2026-12-24 사용자 요청)
    const G1 = r.id ? [r.id] : sur, hole = (t, g) => (H[t] || {})[pk(P[g].pos)] || 0;
    for (const t of lg.teams) {
      if (t.id === lg.my) continue; const cnt = {}; for (const id of t.roster) if (P[id]) cnt[pk(P[id].pos)] = (cnt[pk(P[id].pos)] || 0) + 1;
      for (const x of t.roster) {
        if (!ok(x)) continue; const p = P[x], k = pk(p.pos); if (r.pos && k !== r.pos) continue; if (cnt[k] <= (NEED[k] || 1) - (k === 'RP' ? 2 : 0) && !r.id) continue; const up = ov(p) - cut(k); if (!r.id && up < 1) continue; const vx = val(x);
        if (!r.id2) for (const g of G1) { const d = val(g) - vx; if (d < -2 || d > TRD.over) continue; const z = V9(t, x, g, hole(t.id, g)), m = d + z[1] - z[0]; if (m < -3) continue; C.push({ t: t.id, recv: [x], give: [g], m, why: z[2], s: up * 1.5 - Math.max(0, d) * 1.5 + clamp(m, -3, 3) * 1.6 }); }
        if (r.id2) { const [a, b] = val(r.id) >= val(r.id2) ? [r.id, r.id2] : [r.id2, r.id], d = val(a) + Math.max(0, val(b) - TRD.base) * TRD.two - vx; if (val(a) >= vx - TRD.gap && d >= -1 && d <= TRD.over / 2) { const z = V9(t, x, a, hole(t.id, a)), m = d + z[1] - z[0]; if (m >= -3) C.push({ t: t.id, recv: [x], give: [a, b], m, why: z[2], s: up * 1.5 - 3 - d * 1.5 + clamp(m, -3, 3) * 1.6 }); } }
        if (both ? !r.id2 : !r.id && up >= 2) { const W = G1.filter(g => val(g) >= vx - TRD.gap && val(g) < vx); for (const a of W) for (const b of sur) { if (a === b || val(b) > val(a)) continue; const d = val(a) + Math.max(0, val(b) - TRD.base) * TRD.two - vx; if (d < 0 || d > TRD.over / 2) continue; const z = V9(t, x, a, hole(t.id, a)), m = d + z[1] - z[0]; if (m < -3) continue; C.push({ t: t.id, recv: [x], give: [a, b], m, why: z[2], s: up * 1.5 - 3 - d * 1.5 + clamp(m, -3, 3) * 1.6 }); } }
      }
    }
    // 2대2 (2026-12-24 사용자 요청): 중심이 되는 한 명씩에 한 명씩을 더 얹는다. 두 쌍의 값을 더해 비슷해야 한다
    const sp9 = id => cntPos(lg, pk(P[id].pos)) > (NEED[pk(P[id].pos)] || 1), Bs = lg.own.filter(id => ok(id) && ov(P[id]) >= 52 && (sp9(id) || id === r.id2)), D2 = [];
    for (const t of lg.teams) {
      if (t.id === lg.my) continue; const cnt = {}; for (const id of t.roster) if (P[id]) cnt[pk(P[id].pos)] = (cnt[pk(P[id].pos)] || 0) + 1; const T0 = t.roster.filter(ok), can = (id, k9) => { const k = pk(P[id].pos); return k === k9 || cnt[k] > (NEED[k] || 1) - (k === 'RP' ? 2 : 0); };
      for (const x of T0) {
        const p = P[x], k = pk(p.pos), up = ov(p) - cut(k); if (!r.id && (k !== r.pos || up < 1 || !can(x))) continue; const vx = val(x);
        for (const a of r.id ? [r.id] : G1) {
          const d1 = val(a) - vx; if (Math.abs(d1) > TRD.gap - 1) continue; const ka = pk(P[a].pos); let best = null;
          for (const b of r.id2 ? [r.id2] : Bs) { if (b === a || (!r.id2 && pk(P[b].pos) === ka && cntPos(lg, ka) <= (NEED[ka] || 1) + 1)) continue; const vb = val(b); if (vb > val(a) && !r.id2) continue; for (const q of T0) { if (q === x || val(q) > vx || ov(P[q]) < 52 || (both && k !== r.pos && pk(P[q].pos) !== r.pos)) continue; const kq = pk(P[q].pos), d2 = vb - val(q); if (d1 + d2 * 0.8 < -1.5 || d1 + d2 * 0.8 > TRD.over / 2 || Math.abs(d2) > TRD.gap || !can(q, pk(P[b].pos)) || (kq === k && cnt[k] <= (NEED[k] || 1) + 1)) continue; const s = (hole(t.id, b) > 0 ? 1 : 0) + clamp(ov(P[q]) - cut(kq), -4, 4) * 0.5 - Math.abs(d1 + d2 * 0.8) * 0.4 + (kq !== pk(P[b].pos) ? 0.5 : 0); if (!best || s > best.s) best = { s, b, q, d: d1 + d2 * 0.8 }; } }
          if (!best) continue; const z = V9(t, x, a, hole(t.id, a)), z2 = V9(t, best.q, best.b, hole(t.id, best.b)), m = best.d + z[1] - z[0] + (z2[1] - z2[0]) * 0.4; if (m < -3) continue; D2.push({ t: t.id, recv: [x, best.q], give: [a, best.b], m, why: [...new Set(z[2].concat(z2[2]))].slice(0, 3), s: up * 1.5 + best.s + clamp(m, -3, 3) * 1.6 - (both && k !== r.pos ? 12 : 0) });
        }
      }
    }
    const d9 = D2.sort((a, b) => b.s - a.s)[0]; if (r.id2) C.push(...D2);
    const fin = out => { if (d9 && !out.some(o => o.recv.length === 2)) { const o = { t: d9.t, recv: d9.recv, give: d9.give, m: Math.round(d9.m * 10) / 10, why: d9.why }; if (out.length >= 3) out[2] = o; else out.push(o); } return out; };
    C.sort((a, b) => b.s - a.s); const out = [], uT = {}, uG = {}; for (const c of C) { if (out.length >= 3) break; if (out.some(o => o.recv[0] === c.recv[0]) || (uT[c.t] || 0) >= 1 || (!r.id && (uG[c.give[0]] || 0) >= 2)) continue; uT[c.t] = 1; uG[c.give[0]] = (uG[c.give[0]] || 0) + 1; out.push({ t: c.t, recv: c.recv, give: c.give, m: Math.round(c.m * 10) / 10, why: c.why }); } return fin(out);
  }
  function tradeDo(lg, o) {
    const w = lg.G.w, me = team(lg, lg.my), t = team(lg, o.t), P = lg.players; if (o.give.some(id => lg.own.indexOf(id) < 0) || o.recv.some(id => t.roster.indexOf(id) < 0)) return false;
    const line = `우리 → ${t.name}: ${o.give.map(id => nm(P[id])).join(', ')}\n${t.name} → 우리: ${o.recv.map(id => nm(P[id])).join(', ')}`;
    me.roster = lg.own.filter(id => o.give.indexOf(id) < 0).concat(o.recv); t.roster = t.roster.filter(id => o.recv.indexOf(id) < 0).concat(o.give); if (o.give.length > o.recv.length && t.fr) { const c = {}; for (const id of t.roster) c[pk(P[id].pos)] = (c[pk(P[id].pos)] || 0) + 1; const d = t.roster.filter(id => !P[id].foreign && c[pk(P[id].pos)] > (NEED[pk(P[id].pos)] || 1)).sort((a, b) => ov(P[a]) - ov(P[b]))[0]; if (d) { t.roster = t.roster.filter(id => id !== d); t.fr.push(d); } }
    for (const id of o.give.concat(o.recv)) P[id].tdY = lg.year; lg.lineups[t.id] = M.autoLineup(t.roster.map(id => P[id]).filter(Boolean)); fixOwn(lg); slotIn(lg, o.recv); for (const id of o.recv) lg.G.mor[id] = 65;
    Fans.ev(w, 'trade', { a: lg.my, b: o.t, ag: o.give.map(id => P[id].name).join('·'), bg: o.recv.map(id => P[id].name).join('·') }); say(lg, { cat: '구단', from: '운영팀', title: `🔁 트레이드 완료 — ${o.recv.map(id => P[id].name).join('·')} 합류`, body: `${line}\n\n새 선수는 1군에 등록했습니다. 라인업 자리는 [라인업]에서 확인해 주세요.` }); return true;
  }
  function foFind(lg, r) {
    const p = lg.players[r.id]; if (!r.find && (!p || lg.own.indexOf(r.id) < 0)) return []; const g = r.find ? r.g : r.pos && !p.aq ? r.pos === 'SP' ? 'SP' : 'B' : L.foGrp(p), Rn = rng(lg, 'fof|' + r.i), w = lg.G.w, no = fmOf(lg).no; if (r.pos) L.foWish(w, lg.year, g, r.pos);
    const slim = c => { const z = fmPv(lg, c); return { k: z.k, pos: z.pos, age: z.age, name: z.name, na: z.na, cv: z.cv, lo: z.lo, hi: z.hi, tgt: (z.lo + z.hi) / 2 }; }, A = L.foPool(w, lg.year).L.filter(c => !c.to && c.g === g && !no[c.k] && (!r.pos || c.pos === r.pos)).sort((a, b) => b.tgt - a.tgt);
    return A.slice(0, r.pos ? 4 : 6).sort(() => Rn() - 0.5).slice(0, 3).map(slim).concat(foRe(lg, g).filter(c => !no[c.k] && (!r.pos || c.pos === r.pos)).slice(0, 2).map(slim)).sort((a, b) => b.tgt - a.tgt);
  }
  const foRe = (lg, g) => L.foBack(lg.G.w, team(lg, lg.my), g, lg.year, true).sort((a, b) => b.tgt - a.tgt);   // 한국에서 뛰다 떠난 선수 가운데 지금 데려올 수 있는 선수
  // 보류권 (2026-12-23 사용자 요청): 외국인 · 아시아쿼터의 재계약과 보류권을 감독에게 묻는다. 2026-12-26부터 1월 5일에 묻고 3월 10일까지 미룰 수 있다 (G.foW = { y, L: [{ id, n 몇 년 차, x 지난해 성적 }] }, life.js foPost가 채운다)
  const FO_RT = '보류권을 행사하면 2년 동안 우리 구단만 그 선수를 다시 데려올 수 있습니다. 포기하면 어느 구단이든 바로 계약할 수 있습니다.';
  function foAsk(lg) {
    const W9 = lg.G.foW; delete lg.G.foW; for (const e of W9.L) {
      const id = e.id, p = lg.players[id]; if (!p || !p.foreign || lg.own.indexOf(id) < 0) continue;
      ask(lg, { cat: '구단', from: '운영팀', title: `🌏 ${p.name} 선수와 재계약할까요?`, body: `${L.foK(p)} ${nm(p)} · ${L.kAge(p.age)}세 · 우리 구단에서 ${e.n}시즌\n지난해 성적: ${e.x || '기록 없음'}\n\n3월 10일까지 정하시면 됩니다. 답을 미루셔도 그동안 진행할 수 있고, 소식함에서 언제든 답하실 수 있습니다. 내보내시면 바로 대신할 후보를 찾아 드리겠습니다.\n\n${FO_RT}` }, 'foe', [['keep', '재계약한다'], ['hold', '⏳ 아직 못 정했다. 답을 미룬다 (3월 10일까지)'], ['rt', '내보내고 보류권을 행사한다'], ['free', '내보내고 보류권도 포기한다']], { id, x: e.x });
    }
  }
  function foOut(lg, D, rt) {   // 재계약하지 않는 외국인 선수: 팀을 떠나고 빈자리 후보를 고른다
    const w = lg.G.w, t = team(lg, lg.my), p = lg.players[D.id], g = L.foGrp(p); t.roster = lg.own.filter(x => x !== D.id); const e = L.foLeft(w, t, p, '재계약 포기', rt); if (rt) e.ru = lg.year + 1; if (D.x) e.s = `${lg.year - 1}년 ${D.x}`; p.fxOut = { y: lg.year, why: '재계약 포기' }; fixOwn(lg);
    const k = fcl(g), N = lg.G.foN || (lg.G.foN = { y: lg.year, L: [] }), o = N.L.find(x => x.g === k && x.n > 0); if (o) { o.n++; return; }
    const P = L.foPool(w, lg.year).L, top = (q, n) => P.filter(c => !c.to && c.g === q).sort((a, b) => b.tgt - a.tgt).filter((c, i, A) => q !== 'B' || A.findIndex(x => x.pos === c.pos) === i).slice(0, n), C = k === 'F' ? top('B', 4).concat(top('SP', 5)) : top('A', 5); for (const c of C) c.to = '?'; N.L.push({ g: k, n: 1, K: C.map(c => c.k) }); if (!w.mail.some(m => m.mk === 'fon' && m.need && !m.done)) foNext(lg);   // 다른 자리를 묻는 중이면 그 답 뒤에 이어서 묻는다
  }
  function foDo(lg, r, o) {   // r.id: 내보낼 선수 (없으면 빈자리) · r.win: 새해에 고른 선수 (겨울 계약과 같게)
    const w = lg.G.w, t = team(lg, lg.my), P = L.foPool(w, lg.year), old = r.id ? lg.players[r.id] : null, c = P.L.find(x => x.k === o.k && !x.to) || ['B', 'SP', 'A'].flatMap(g => foRe(lg, g)).find(x => x.k === o.k), i = r.id ? lg.own.indexOf(r.id) : lg.own.length; if (i < 0 || !c || (old && fcl(L.foGrp(old)) !== fcl(c.g)) || (!old && foRoom(lg, c.g) <= 0)) return false;
    t.roster = lg.own.slice(); const all = P.L; P.L = [c]; let np = null; const f = () => L.foSign(w, t, i, { g: c.g, pos: c.pos }, !(r.win && !c.re), r.win ? '감독 선택' : '감독 요청', true, true); try { np = r.win && !c.re ? inWin(lg, f) : f(); } finally { P.L = all; } if (!np) return false; uniq(lg);
    if (!old) { fixOwn(lg); if (!r.win) Fans.ev(w, 'fonew', { y: lg.year, x: `${tn(lg, lg.my)}: ${np.name}(${pko(np.pos)})`, top: [[lg.my, np.name]] }); slotIn(lg, [np.id]); lg.G.mor[np.id] = 65; const m = say(lg, { cat: '구단', from: '운영팀', title: `🌏 새 ${L.foK(np)} 선수 ${np.name} 계약`, body: `${nm(np)} · ${L.kAge(np.age)}세\n\n1군에 등록했습니다. 라인업 자리는 [라인업]에서 확인해 주세요.` }); if (!r.win) { m.mg1 = 1; halt(); } return true; }
    L.foLeft(w, t, old, '시즌 중 교체', false); old.fxOut = { y: lg.year, why: '감독 요청' }; fixOwn(lg); Fans.ev(w, 'fo', { t: lg.my, out: old.name, in: np.name, x: '감독 요청으로 교체' }); slotIn(lg, [np.id]); lg.G.mor[np.id] = 65; say(lg, { cat: '구단', from: '운영팀', title: `🌏 새 ${L.foK(np)} 선수 ${np.name} 계약`, body: `${nm(np)} · ${L.kAge(np.age)}세\n${old.name} 선수와는 계약을 끝냈습니다.` });
    ask(lg, { cat: '구단', from: '운영팀', title: `🌏 ${old.name} 선수의 보류권을 행사할까요?`, body: `${nm(old)} · ${L.kAge(old.age)}세\n\n${FO_RT}` }, 'foh', RTO.slice(), { id: old.id }); return true;
  }
  // ---------- 은퇴 제안 · 영구결번 · 구단 명예의 전당 ----------
  const canRet = lg => lg.cur.phase !== 'post';
  function vetMail(lg) {
    const A = lg.own.concat(Object.keys(lg.cards)).map(id => who(lg, id)).filter(p => p && !p.foreign && !p.filler && p.age >= 35).sort((a, b) => b.age - a.age).slice(0, 5); if (!A.length) return;
    say(lg, { cat: '구단', from: '수석코치', title: '👴 베테랑 선수들의 거취', body: `${A.map(p => `${p.name} (${pko(p.pos)}, ${kage(p)}세, OVR ${ov(p)})`).join('\n')}\n\n은퇴를 권하고 싶은 선수가 있으면 [감독실]에서 제안할 수 있습니다. 받아들일지는 선수가 정합니다.` });
  }
  function retAsk(lg, id) {
    const p = who(lg, id); if (!p || !canRet(lg)) return; const G = lg.G, w = G.w; if ((G.rq || {})[id] === lg.year) { X.msg = '올해 이미 이야기했다. 내년에 다시 제안할 수 있다'; return; }
    if (!isP(p) && cntPos(lg, p.pos) <= 1) { X.msg = `${pko(p.pos)}를 볼 다른 선수가 없어 지금은 은퇴시킬 수 없다`; return; } (G.rq || (G.rq = {}))[id] = lg.year;
    const a = p.age, pr = clamp((a - 33) * 0.13 + (66 - ov(p)) * 0.025 + (mood(lg, id) - 60) * 0.002, a >= 40 ? 0.6 : 0, 0.95), ok = rng(lg, `rta|${id}|${lg.year}`)() < pr;
    if (!ok) { setMood(lg, id, -15); say(lg, { cat: '선수', from: p.name, title: '아직 그만둘 때가 아닙니다', body: `"${a < 34 ? '감독님, 저는 아직 한창입니다.' : '몸은 아직 괜찮습니다. 한 해 더 해 보고 싶습니다.'}"\n\n${p.name} 선수가 은퇴 제안을 거절했다.` }); X.msg = `${p.name} 선수가 은퇴 제안을 거절했다`; return; }
    let r; if (isCard(id)) { const vv = I().vault(); r = M.retireCard(lg, vv, id.slice(2)); if (r.ok) I().saveVault(vv); } else r = M.retireOwn(lg, id); if (!r.ok) { X.msg = r.why; return; } needMin(lg); M.fillEmpty(lg); delete G.mor[id]; { const e = (lg.retired || []).find(x => x.id === id); if (e && byeN(lg, id)) byeAdd(lg, e, 'CR'); }
    say(lg, { cat: '선수', from: p.name, title: `👋 ${p.name} 선수가 은퇴한다`, body: `"감독님 말씀이 맞는 것 같습니다. 좋은 추억만 안고 떠나겠습니다."\n\n[감독실]에서 영구결번이나 구단 명예의 전당을 구단에 제의할 수 있다.` }); X.msg = `${p.name} 선수가 은퇴를 받아들였다`;
  }
  function legacy(lg, e) {   // 구단이 보는 공헌도
    const s = M.legendLine(lg, e.id), b = s.b || {}, p = s.p || {}, yrs = s.from ? s.to - s.from + 1 : 0, R0 = lg.cardRec[e.id], war = R0 ? R0.seasons.reduce((a, x) => a + (x.war || 0), 0) : 0, ti = R0 ? R0.seasons.reduce((a, x) => a + (x.titles || []).length, 0) : 0;
    return { yrs, war: Math.round(war * 10) / 10, ti, ch: s.champ || 0, b, p, pt: yrs * 2 + war * 0.9 + ti * 4 + (s.champ || 0) * 4 };
  }
  function honor(lg, id, k) {   // k: num 영구결번 · hof 구단 명예의 전당
    const e = (lg.retired || []).find(x => x.id === id); if (!e) return; const D = lg.G.hn || (lg.G.hn = {}), key = k + id; if (D[key] === lg.year) return; D[key] = lg.year; const q = legacy(lg, e), need = k === 'num' ? 45 : 28, sc = q.pt + (trust(lg) - 60) * 0.12, what = k === 'num' ? `${e.num}번 영구결번` : '구단 명예의 전당 헌액';
    let ok = sc >= need, why = `구단에서 뛴 시즌 ${q.yrs} · WAR ${q.war} · 수상 ${q.ti}회 · 우승 ${q.ch}회`; if (ok && k === 'num') { const r = M.retireNum(lg, id, true); if (!r.ok) { ok = false; why = r.why; } else byeAdd(lg, e, 'CN'); } if (ok && k === 'hof') (lg.fame || (lg.fame = [])).push(Object.assign({ at: lg.year }, e, { q: { yrs: q.yrs, war: q.war, ti: q.ti, ch: q.ch } }));
    say(lg, { cat: ok ? '시상' : '구단', from: `${lg.club.name} 구단주`, title: ok ? `🏅 ${e.name} 선수, ${what} 확정` : `${e.name} 선수의 ${k === 'num' ? '영구결번은' : '명예의 전당 헌액은'} 이르다고 봅니다`, body: ok ? `감독님의 제의를 받아들였습니다. 팬들과 함께 기념하겠습니다.\n\n${why}` : `${why}\n\n구단의 기준에는 아직 모자랍니다. 내년에 다시 제의하실 수 있습니다.` }); X.msg = ok ? `${e.name} 선수의 ${what}이(가) 확정됐다` : '구단이 제의를 받아들이지 않았다';
  }
  const foGood = (lg, v, id) => { if (v === 'free') for (const x of lg.own) if (x !== id && (lg.players[x] || {}).foreign) setMood(lg, x, 4); };   // 앞길을 열어 주면 남은 외국인 선수들이 좋아한다
  // ---------- 답장 ----------
  function answer(lg, id, v) {
    const G = lg.G, w = G.w, m = w.mail.find(x => x.id === +id); if (!m || m.done || !m.need) return; const o = m.need.opts.find(x => x[0] === v); if (!o) return; if (m.mk === 'lu') { lrFix(lg); const er = I().lineupErrs(lg); if (er.length) { X.msg = er[0]; return; } luFresh(lg, m); if (v === 'auto') G.set.lu = 'auto'; } if (v === 'hold') { holdGo(lg, m); return; } m.hold = null; m.done = v; m.ans = o[1]; const D = m.md || {}, add = t => { m.body += `\n\n— 내 답: ${o[1]} —\n${t}`; };
    if (m.mk === 'goal') { const i = GORD.indexOf(lg.cur.goal); if (v === 'low') { lg.cur.goal = GORD[i - 1]; addTrust(lg, -5, '목표를 낮춤'); } else if (v === 'high') { lg.cur.goal = GORD[i + 1]; addTrust(lg, 5, '목표를 높임'); } add(`올해 목표는 "${GOAL[lg.cur.goal]}"(으)로 정해졌다.`); }
    else if (m.mk === 'sad') { const p = who(lg, D.id); if (!p) { add('선수가 이미 팀을 떠났다.'); return; } if (v === 'give') { G.prom.push({ id: D.id, due: L.addDays(w.date, 14) }); setMood(lg, D.id, 10); add(`${L.mdTxt(L.addDays(w.date, 14))}까지 라인업에 넣어야 한다. 약속을 어기면 신뢰도가 떨어진다.`); } else if (v === 'wait') { const ok = rng(lg, 'wt|' + m.id)() < 0.45; setMood(lg, D.id, ok ? 14 : -10); add(ok ? '"알겠습니다. 실력으로 보여 드리겠습니다."' : '"…알겠습니다." 표정이 좋지 않다.'); } else { setMood(lg, D.id, 12); if (!G.req.some(r => r.k === 'trade')) { request(lg, 'trade', { id: D.id }); add('구단에 트레이드를 알아봐 달라고 요청했다.'); } else add('구단이 이미 다른 트레이드를 알아보고 있다. 끝나면 [구단]에서 다시 요청하자.'); } }
    else if (m.mk === 'req') { const r = G.req.find(x => x.i === D.i); G.req = G.req.filter(x => x !== r); if (!r || v === 'no') { add('이번에는 하지 않기로 했다.'); return; } if (r.k !== 'fo') { add(trGo(lg, r, +v)); return; } const ok = foDo(lg, r, r.O[+v]); add(ok ? '구단이 바로 마무리했다.' : '그 사이 상황이 바뀌어 성사되지 않았다.'); }
    else if (m.mk === 'iv') ivAns(lg, m, v, D, add);
    else if (m.mk === 'flow') {
      const p = who(lg, D.id), R9 = rng(lg, 'flw|' + m.id); if (!p || M.inFarm(lg, D.id)) { add('이미 1군에 없다.'); return; }
      if (v === 'down') { const r = flDown(lg, D.id); if (!r.ok) { add(`지금은 내려보낼 수 없다. ${r.why}`); return; } setMood(lg, D.id, mood(lg, D.id) < 50 ? -6 : -2); flEv(lg, p, 'down', ''); add(`퓨처스에서 감을 찾기로 했다.${r.q ? ` 대신 ${r.q.name} 선수가 1군에 올라왔다.` : ''}\n자신감이 돌아오면 퓨처스 감독이 알려 온다.`); }
      else if (v === 'keep') { M.moAdd(lg, D.id, 3); setMood(lg, D.id, 5); add('"믿어 주셔서 감사합니다. 꼭 보답하겠습니다."'); }
      else { const ok = R9() < 0.55; M.moAdd(lg, D.id, ok ? 10 : -3); setMood(lg, D.id, ok ? 3 : -2); add(ok ? '이야기를 나누고 나니 표정이 한결 밝아졌다.' : '고개는 끄덕였지만 생각이 더 많아진 듯하다.'); }
    }
    else if (m.mk === 'ext') { if (v !== 'go') { add('이번 겨울에는 진행하지 않기로 했다.'); return; } if (xWhy(lg, D.id) !== '') { add('그 사이 상황이 바뀌어 진행할 수 없다.'); return; } xOf(lg).n--; xAsk(lg, D.id, 0); add('구단이 선수와 이야기를 시작했다. 며칠 안에 답이 온다.'); }
    else if (m.mk === 'xask') xAns(lg, D, v, add);
    else if (m.mk === 'ptr') { if (v === 'go') { const T9 = (D.L || []).filter(([id, k]) => ptSet(lg, id, k, 1)); add(T9.length ? `${T9.map(([id, k]) => `${lg.players[id].name} → ${pko(k)}`).join(', ')} 훈련을 시작했다.` : '지금은 훈련을 시작할 수 없다.'); } else if (v === 'see') { add('[감독실] → [전략] → [포지션]에서 직접 고른다.'); V.tab = 'office'; V.os = 'str'; V.osg = 'pos'; V.page = null; } else add('올겨울에는 원래 자리에 집중하기로 했다.'); }
    else if (m.mk === 'flup') { const p = who(lg, D.id); if (!p || !M.inFarm(lg, D.id)) { add('이미 1군에 있다.'); return; } if (v === 'up') { flUp(lg, D.id); setMood(lg, D.id, 6); flEv(lg, p, 'up', ''); add('오늘부터 1군에 합류한다. 라인업은 [라인업]에서 확인하자.'); } else add('퓨처스에서 조금 더 뛰게 하기로 했다.'); }
    else if (m.mk === 'foe') { if (lg.own.indexOf(D.id) < 0) { add('선수가 이미 팀을 떠났다.'); return; } if (v === 'keep') { add('재계약했다. 올해도 우리 팀에서 뛴다.'); return; } foGood(lg, v, D.id); foOut(lg, D, v === 'rt'); add(v === 'rt' ? `팀을 떠났다. 보류권은 우리 구단이 ${lg.year + 1}년까지 가진다.` : '팀을 떠났다. 어느 구단이든 계약할 수 있다.'); }
    else if (m.mk === 'sr') { if (v === 'co') { G.sr = 'co'; add('앞으로는 묻지 않고 코치가 정한다. [감독실]의 [선발 피로]에서 다시 바꿀 수 있다.'); return; } if (lg.cur.phase !== 'reg' || D.d !== M.nowDay(lg)) { add('이미 지난 경기다.'); return; } srSet(lg, D.id, v); add(v === 'go' ? '예정대로 마운드에 오른다.' : `${(who(lg, v.slice(2)) || {}).name || ''} 선수가 오늘 선발로 나선다.`); }
    else if (m.mk === 'foh') { const e = L.foRes(w).find(x => x.id === D.id); if (!e) { add('이미 다른 구단과 계약했다.'); return; } if (v === 'rt') { e.rt = lg.my; e.ru = lg.year + 2; } foGood(lg, v, D.id); add(v === 'rt' ? `${e.ru}년까지 우리 구단만 다시 데려올 수 있다.` : '이제 어느 구단이든 계약할 수 있다.'); }
    else if (m.mk === 'toff') { if (v === 'no') { add('정중히 거절했다.'); return; } add(tradeDo(lg, D) ? '트레이드가 성사됐다.' : '그 사이 상황이 바뀌어 성사되지 않았다.'); }
    else if (m.mk === 'asr') { const A = w.as; if (!A || A.y !== lg.year) return; add(v === 'none' ? '이번에는 추천하지 않았다.' : asPick(lg, asPool(lg, A).slice(0, 2).map(p => p.id))); delete G.asr; }
    else if (m.mk === 'camp') { const C = G.cp; if (C && C.st === 'plan') { cpAuto(lg, C); C.st = 'on'; add(`코치진 추천대로 떠난다.\n\n${cpTxt(lg, C)}`); } }
    else if (m.mk === 'ctr') add(ctrGo(lg, ctrRec(lg, ctrList(lg))) || '정리할 선수가 없다.');
    else if (m.mk === 'fon') add(foNew(lg, D, v));
    else if (m.mk === 'sv') add(`운영팀 추천대로 제출했다.\n\n${Mil.confirm(lg, 'auto')}`);
    else if (m.mk === 'sv2') add(Mil.second(lg, v, D));
    else if (m.mk === 'renew') { if (v === 'ok') { G.until = lg.year + D.n; add(`${G.until}년까지 재계약했다.`); } else { add('재계약하지 않기로 했다.'); fire(lg, '계약 만료'); G.fired--; } }
    else if (m.mk === 'offer') { if (v === 'ok') { add('제안을 받아들였다.'); move(lg, D.t); } else { addTrust(lg, 4, '다른 구단 제안을 거절'); add('남기로 했다. 구단이 고마워한다. (신뢰도 +4)'); } }
  }

  // ================================================================
  // 화면 (인생모드와 같은 모양, 메뉴만 감독용)
  // ================================================================
  const TABS = [['home', '🏠', '홈'], ['lu', '📋', '라인업'], ['kbo', '🏆', '리그'], ['team', '👥', '선수단'], ['scout', '🔎', '스카우트'], ['office', '🧢', '감독실'], ['club', '🏢', '구단'], ['rec', '📖', '기록'], ['set', '⚙️', '설정']];
  const fixTxt = s => L.koTxt(s);
  const fc = (id, col, sz) => `<canvas class="x-av" width="16" height="16" data-av="${(T.hash(String(id)) % 99991) + 1}" data-color="${esc(col)}" style="width:${sz || 30}px;height:${sz || 30}px"></canvas>`;
  const topBar = lg => `<div class="l-top"><button class="l-back" data-act="home">‹ 골글</button><b class="l-brand">리그모드</b><span class="spacer"></span><button class="l-date" data-act="m-cal">${L.mdTxt(lg.G.w.date)} (${L.WD[L.toD(lg.G.w.date).getUTCDay()]}) ▾</button></div>`;
  function progBar(lg) {
    const n = needs(lg).length, G = lg.G; let b;
    const pd = pendG(lg), sk = !!G.set.sk, sq = sk || gsPass(lg); if (G.out || G.end) return ''; if (n && !(sk && n === 1 && luNeed(lg))) b = `<button class="btn go l-play" data-act="m-need">✉ 답할 연락 ${n}건 — 답해야 진행된다</button>`; else if (pd && sq) b = `<button class="btn go l-play" data-act="m-run">▶ 진행 <span class="l-play-m">경기 스킵</span></button><button class="btn l-skip" data-act="m-live">${pd.on ? '이어서 보기' : '직접 보기'}</button>`; /* 2026-12-24 (사용자 요청): 스킵을 켰으면 큰 버튼도 스킵 */ else if (pd) b = `<button class="btn go l-play" data-act="m-live">${pd.on ? '▶ 하던 경기 이어서' : `▶ 경기 시작${G.mode !== 'auto' ? ` <span class="l-play-m">${G.mode === 'ser' ? MODES.ser[0] : G.tgt > G.w.date ? `${L.mdTxt(G.tgt)}까지` : '오늘만'}</span>` : ''}`}</button><button class="btn l-skip" data-act="m-skip">경기 스킵</button>`;
    else b = `<button class="btn go l-play" data-act="m-run">▶ 진행 <span class="l-play-m">${G.mode === 'date' && G.tgt > G.w.date ? `${L.mdTxt(G.tgt)}까지` : G.mode === 'auto' && !sk && gsOf(lg) !== 'all' ? GS[gsOf(lg)] : MODES[G.mode][0]}</span></button>`;
    return `<div class="l-prog">${b}<button class="btn l-mode" data-act="m-modes" ${n ? 'disabled' : ''}>▾</button></div><button class="m-sk${sk ? ' on' : ''}" data-act="m-sk"><i></i><b>경기도 스킵</b><span>${sk ? '켜짐 · 경기 화면 없이 넘기고 결산을 보여 준다' : gsOf(lg) === 'all' ? '꺼짐 · 승부처마다 멈추고 장면이 나온다' : `꺼짐 · 직접 할 경기: ${GS[gsOf(lg)]}`}</span></button>`;
  }
  function tabBar(lg) { const nd = needs(lg).length, un = lg.G.w.mail.filter(m => !m.read).length; return `<nav class="l-tabs l-tabs9">${TABS.map(([k, i, n]) => `<button class="${V.tab === k && !V.page ? 'on' : ''}" data-act="m-tab" data-v="${k}"><span>${i}</span>${n}${k === 'home' && (nd || un) ? `<em class="${nd ? '' : 'soft'}">${(nd || un) > 99 ? '99+' : nd || un}</em>` : ''}</button>`).join('')}</nav>`; }
  function modeSheet() {
    const lg = load(), G = lg.G; if (!lg) return; GG().$modal.innerHTML = `<div class="overlay" data-act="m-close"><div class="sheet l-sheet"><h3>진행 방식</h3>${Object.entries(MODES).map(([k, [n, d]]) => `<button class="l-mrow${G.mode === k ? ' on' : ''}" data-act="m-mode" data-v="${k}"><b>${n}</b><span class="tiny muted">${d}</span></button>`).join('')}
      <h3 style="margin-top:12px">직접 할 경기</h3>${gsSeg(lg)}
      <div class="row" style="margin-top:10px;gap:6px"><input id="m-tdate" class="inp" type="date" value="${G.tgt > G.w.date ? G.tgt : L.addDays(G.w.date, 14)}" min="${L.addDays(G.w.date, 1)}"><button class="btn small" data-act="m-mode" data-v="date" style="flex:1">이 날짜까지</button></div>
      <button class="btn block" data-act="m-close" style="margin-top:10px">닫기</button></div></div>`;
  }
  const tb = (lg, id) => `<span class="l-tn" data-act="m-cv" data-v="${id}">${esc(tn(lg, id))}</span>`;   // 누르면 구단 화면 (사용자 요청)
  const rTxt = x => x.s[0] > x.s[1] ? 'W' : x.s[0] < x.s[1] ? 'L' : 'T', rKo = { W: '승', L: '패', T: '무' };
  function recRow(lg, x, open) { const r = rTxt(x), t = (x.t || []).concat((x.k || []).map(k => `🧢 ${k}`)); return `<div class="m-rec"><div class="row" style="gap:8px;align-items:center"><span class="l-badge ${r}">${rKo[r]}</span><b class="num">${x.s[0]} : ${x.s[1]}</b><span class="small">${x.h ? 'vs' : '@'} ${tb(lg, x.o)}</span><span class="spacer"></span><span class="tiny muted">${L.mdTxt(x.d)}${x.p ? ` · ${esc(x.p)}` : ''}</span></div>${open && t.length ? `<div class="small m-story">${t.map(esc).join('<br>')}${lg.cur.myBox[x.id] ? ` <button class="l-link" data-act="x-lg-box" data-v="${esc(x.id)}">박스스코어 ›</button>` : ''}</div>` : ''}</div>`; }
  function teamSum(lg) {   // 우리 팀 이번 시즌 기록 (KBO 메뉴 팀 기록표와 같은 값)
    const x = M.teamStats(lg).find(t => t.id === lg.my), f3 = v => x.g ? v.toFixed(3).replace(/^0/, '') : '-';
    return Object.assign({}, x, { avg: f3(x.avg), ops: f3(x.ops), era: x.g ? x.era.toFixed(2) : '-' });
  }
  function clubCard(lg) {
    const s = M.leagueStandings(lg).find(x => x.id === lg.my), c = lg.cur, tr = Math.round(trust(lg)), g = s.w + s.l + s.t, ng = pendG(lg) ? null : myG(lg), nx = ng ? `${L.mdTxt(gameDate(lg))} ${esc(tn(lg, ng[0] === lg.my ? ng[1] : ng[0]))}전` : '';
    return `<div class="l-prof" style="--team:${esc(lg.club.color)}"><div class="l-prof-top">${myFc(lg, 56).replace('x-av', 'x-av l-av')}<div class="l-prof-n"><b>${esc(lg.G.name)}</b> <span>감독</span><div><span data-act="m-cv" data-v="${lg.my}" style="cursor:pointer;text-decoration:underline;text-underline-offset:3px">${esc(lg.club.name)}</span> · ${lg.year} 시즌 · ${lg.year - lg.G.y0 + 1}년 차</div><div>계약 ${lg.G.until}년까지${lg.G.pl ? ` · ${esc(pko(lg.G.pl.pos))} 출신${lg.G.pl.hof ? ' 🏛️' : ''}` : ''}</div></div><div class="l-prof-o"><span>순위</span><b class="num">${g ? s.rank : '-'}</b><i class="l-fat">${g ? `${s.w}승 ${s.l}패${s.t ? ` ${s.t}무` : ''}` : '개막 전'}</i></div></div>
      <div class="l-chips">${nx ? `<span class="l-chip">⚾ 다음 ${nx}</span>` : ''}<span class="l-chip">🎯 ${esc(GOAL[c.goal] || '-')}</span><span class="l-chip ${tr <= CFG.warn ? 'red' : ''}">구단 신뢰도 ${tr}</span>${vowTxt(lg) ? `<span class="l-chip">${esc(vowTxt(lg))}</span>` : ''}<span class="l-chip ghost" data-act="m-tab" data-v="office">감독실 ›</span></div>
      <div class="l-cells"><div><span>리그 순위</span><b class="num">${g ? `${s.rank}위` : '-'}</b></div><div><span>승률</span><b class="num">${s.w + s.l ? (s.w / (s.w + s.l)).toFixed(3).replace(/^0/, '') : '-'}</b></div><div><span>경기차</span><b class="num">${g && s.gb ? s.gb.toFixed(1) : '-'}</b></div><div><span>실점</span><b class="num">${s.ra || c.stand[lg.my].ra || 0}</b></div></div><div class="l-cells m-cells">${(z => [['팀 타율', z.avg], ['팀 OPS', z.ops], ['평균자책', z.era], ['득점', s.rs || c.stand[lg.my].rs || 0], ['안타', z.H], ['홈런', z.HR], ['타점', z.RBI], ['도루', z.SB], ['사사구', z.BB], ['삼진', z.K]])(teamSum(lg)).map(([k, v]) => `<div><span>${k}</span><b class="num">${v}</b></div>`).join('')}</div></div>`;
  }
  const row = m => L.feedRow(m).replace('data-act="l-art"', 'data-act="m-art"');
  const isNd = m => m.need && !m.done;
  function pendCard(lg) {   // 오늘 우리 경기
    const p = pendG(lg); if (!p) return ''; const ln = p.on || lg.G.set.sk ? null : luNeed(lg), v = p.v, w = lg.G.w, A = L.luPro(w, lg, p.a), H = L.luPro(w, lg, p.h), sp = T0 => { const x = T0 && T0.nsp; return x ? `${esc(x.name)} <span class="muted">OVR ${x.ovr}</span>` : '-'; };
    return `<div class="panel l-today"><div class="l-today-h"><span class="l-chip red">오늘 경기</span><span class="tiny muted">${L.dTxt(p.d)} · ${esc(p.t)}</span></div><div class="l-vs"><b>${tb(lg, p.a)}</b><span>${v ? `${v.score[0]} : ${v.score[1]}` : '@'}</span><b>${tb(lg, p.h)}</b></div>
      <div class="small" style="text-align:center">${v ? `${v.inn}회${v.half ? '말' : '초'} 진행 중` : p.on ? '하던 경기가 있다' : `선발 ${sp(A)} vs ${sp(H)}`}</div>${p.on || v ? '' : srBox(lg)}
      <div class="row" style="margin-top:10px">${ln ? `<button class="btn go" style="flex:1" data-act="m-art" data-v="${ln.id}">📋 라인업 확정하기</button>` : lg.G.set.sk || gsPass(lg) ? `<button class="btn go" style="flex:2" data-act="m-run">▶ 진행 (경기 스킵)</button><button class="btn" style="flex:1" data-act="m-live">${p.on ? '이어서 보기' : '직접 보기'}</button>` : `<button class="btn go" style="flex:2" data-act="m-live">${p.on ? '▶ 하던 경기 이어서' : '▶ 경기 시작'}</button><button class="btn" style="flex:1" data-act="m-skip">경기 스킵</button>`}</div>${p.on ? '' : `<button class="l-link" data-act="m-tab" data-v="lu">📋 라인업 고치기 ›</button>`}</div>`;
  }
  function psCard(lg) {   // 가을야구 동안만: 지금 시리즈
    const P = lg.cur.phase === 'post' ? lg.cur.post : null, r = P && P.rounds[P.idx]; if (!r || !r.lo) return ''; const w = M.seriesWins(r), n = L.psSched(lg).find(x => !x.sc);
    return `<button class="panel l-nowc" data-act="m-ps"><span>🍂</span><span><b>${esc(r.name)} — ${esc(tn(lg, r.hi))} ${w[0]} : ${w[1]} ${esc(tn(lg, r.lo))}</b><i>${n ? `다음 ${L.mdTxt(n.date)} ${n.gi}차전` : ''}</i></span><em>현황 ›</em></button>`;
  }
  function needPanel(lg) { const A = needs(lg); return A.length ? `<div class="panel l-needc"><h3>답할 연락 <span class="tiny muted">${A.length}건 · 모두 답해야 진행된다</span></h3>${A.map(m => `<button class="l-hrow l-needrow" data-act="m-art" data-v="${m.id}"><b>${esc(m.title)}</b><span class="l-chip red">답변 필요</span></button>`).join('')}</div>` : '<div class="panel l-needc"><h3 style="margin:0">답할 연락 <span class="tiny muted">없음</span></h3></div>'; }
  // 홈 = 인생모드와 같은 순서: 프로필 → 오늘 경기 → 가을야구 → 답할 연락 → 소식함 (경기 결과 · 리뷰는 소식함으로만 온다)
  function vHome(lg) {
    const G = lg.G, w = G.w, pd = pendCard(lg); L.mlSort(w); const all = w.mail.filter(m => !m.spoil), un = all.filter(m => !m.read).length, mf = V.mf || 'all', A = all.filter(m => !isNd(m) && (mf === 'all' || L.fOf(m) === mf) && (!V.un || !m.read));
    return `${clubCard(lg)}${Itl.banner(lg)}${cpCard(lg)}${pd}${psCard(lg)}${needPanel(lg)}
      <div class="row l-mh" style="margin-top:14px"><h2>소식함</h2><span class="l-chip">${un}</span><button class="cm-go" data-act="m-l-cm">💬 커뮤니티${Fans.isNew && Fans.isNew(w) ? '<i class="l-dot"></i>' : ''}</button><span class="spacer"></span><button class="l-link" data-act="m-readall">모두 읽음</button></div>
      <div class="l-mf">${L.MF.filter(x => x[0] !== 'need' && x[0] !== 'e').map(([k, n]) => `<button class="${mf === k ? 'on' : ''}" data-act="m-mf" data-v="${k}">${k === 'p' ? '구단 · 선수' : n}</button>`).join('')}</div>
      <label class="small l-unread"><input type="checkbox" data-act="m-unread" ${V.un ? 'checked' : ''}> 안 읽은 글만</label>
      <div class="l-feeds">${A.slice(0, 80).map(row).join('') || '<div class="panel small muted">소식이 없다</div>'}</div>`;
  }
  function vArt(lg) {
    const w = lg.G.w; L.mlSort(w); const m = w.mail.find(x => x.id === +V.art); if (!m) { V.page = null; return vHome(lg); } if (!m.read) m.read = true; if (m.lu) luFresh(lg, m); const lun = isNd(m) && m.mk === 'lu';
    const H = lg.G.hall, all = w.mail.filter(x => x === m || !x.spoil), i = all.indexOf(m), k0 = Math.max(0, Math.min(i - 3, all.length - 30)), more = all.slice(k0, k0 + 30), nb = (x, t) => `<button class="btn small" data-act="m-art" data-v="${x ? x.id : ''}" ${x ? '' : 'disabled'}>${t}</button>`, big = (k, v, t, c) => `<button class="btn ${c || ''} block" data-act="${k}" data-v="${v}" style="margin-top:6px">${t}</button>`, pd = m.lu && pendG(lg), mu = !isNd(m) && m.mg1 ? mustNx(lg) : null, left = m.done ? needs(lg).length : 0;
    const nav = `<div class="row l-artnav">${nb(all[i - 1], '‹ 이전 메일')}<span class="tiny muted num">${i + 1} / ${all.length}</span>${nb(all[i + 1], '다음 메일 ›')}</div>`;
    const opts = isNd(m) ? `<div class="tiny" style="margin-top:8px">${held(lg, m) ? `⏸️ ${L.mdTxt(m.hold)}까지 답을 미뤄 뒀다 — 그동안 진행할 수 있다` : '⏰ 답할 때까지 진행이 멈춘다'}</div>${lun ? big('m-tab', 'lu', '📋 라인업 고치고 오기') : ''}${m.mk === 'camp' ? '<button class="btn go block" data-act="m-cp" data-k="open" style="margin-top:6px">📝 직접 계획 짜기</button>' : m.mk === 'sv' ? '<button class="btn go block" data-act="m-sv" data-k="open" style="margin-top:6px">📝 직접 계획 짜기</button>' : m.mk === 'ctr' ? '<button class="btn go block" data-act="m-ctr" data-k="open" style="margin-top:6px">📝 직접 정하기</button>' : m.mk === 'asr' ? '<button class="btn go block" data-act="m-asr" data-k="open" style="margin-top:6px">⭐ 직접 추천하기</button>' : ''}<div class="l-opts">${m.need.opts.map(([k, t], j) => `<button class="btn ${j ? '' : 'go'} block" data-act="m-ans" data-v="${esc(k)}" data-id="${m.id}">${esc(t)}</button>`).join('')}</div>` : m.done ? `<div class="l-chip" style="margin-top:10px">답변: ${esc(m.ans || '')}</div>${m.mk === 'lu' && !left ? '' : big(left ? 'm-need' : 'm-page', '', left ? `다음 답할 연락 (${left}건)` : '홈으로', 'go')}` : '';
    const act = `${m.go ? big('m-tab', m.go, m.gt || '구단에 요청하러 가기 ›') : ''}${m.hall && H && H.id === m.id ? big('m-hall', 'live', m.hall === 'aw' ? '🎩 시상식 참석하기' : '▶ 지명식 처음부터 보기', 'go') + big('m-hall', 'res', '결과만 보기') : ''}${m.box && lg.cur.myBox && lg.cur.myBox[m.box] ? big('x-lg-box', esc(m.box), '박스스코어 보기') : ''}${m.act === 'l-ps' ? big('m-ps', '', '🍂 가을야구 현황 보기', 'go') : m.act === 'l-asg' && w.as ? big('m-asg', '', '⭐ 올스타 명단 보기', 'go') : /브리핑|순위/.test(m.title) ? big('m-rank', '', '순위 보기') : ''}${pd && !lun && pd.d === m.date ? (lg.G.set.sk ? big('m-run', '', '▶ 진행 (경기 스킵)', 'go') + big('m-live', '', pd.on ? '이어서 보기' : '직접 보기') : big('m-live', '', pd.on ? '▶ 하던 경기 이어서' : '▶ 경기 시작', 'go') + big('m-skip', '', '경기 스킵')) + (pd.on ? '' : big('m-tab', 'lu', '📋 라인업 고치기')) : ''}${m.lu && !lun && lg.G.set.lu === 'auto' ? '<div class="tiny muted" style="margin-top:8px">라인업 자동 확정이 켜져 있다. <button class="l-link" data-act="m-opt" data-k="lu" data-v="ask">끄기</button></div>' : ''}`;
    return `<div class="l-top"><button class="l-back" data-act="m-page" data-v="">‹ 목록으로</button><span class="spacer"></span></div>${nav}
      <div class="panel l-art">${L.fOf(m) === 'a' ? '<div class="l-trophy">🏆</div>' : ''}<div class="tiny muted">${m.date ? L.dTxt(m.date) : ''}${m.from ? ` · ${esc(m.from)}` : ''}</div><h2>${esc(m.title)}</h2><div class="l-body">${esc(m.body || '').replace(/\n/g, '<br>')}</div>${opts}${act ? `<hr>${act}` : ''}${mu ? `<hr>${big('m-art', mu.id, `다음 큰 소식: ${esc(mu.title)} ›`, 'go')}` : ''}</div>
      ${nav}${more.length > 1 ? `<h3 style="margin:14px 0 6px">전체 메일</h3><div class="l-feeds">${more.map(x => x === m ? row(x).replace('class="l-feed', 'class="l-feed cur') : row(x)).join('')}</div>` : ''}`;
  }
  // ---------- 구단 화면 (2026-12-23 사용자 요청): 구단을 누르면 라인업 · 선수단 · 구단 정보. 인생모드와 같은 내용 ----------
  const mActs = h => h.replace(/data-act="l-team" data-k="pro"/g, 'data-act="m-cv"').replace(/data-act="lgteam"/g, 'data-act="m-cv"');
  function vCv(lg) {
    const w = lg.G.w, id = V.cid, F = new Set(lg.farm || []), all = (lg.own || []).concat(Object.keys(lg.cards)), v = V.cv || 'g', k2 = V.clr === '2';
    const lx = Object.assign(Object.create(lg), { players: Object.assign({}, lg.players, lg.cards), teams: lg.teams.map(t => t.id === lg.my && !lg.G.out ? Object.assign({}, t, { roster: all.filter(x => !F.has(x)), fr: all.filter(x => F.has(x)) }) : t) });
    w.lg = lx; w.mgMe = lg.G.out ? null : [lg.my, lg.G.name]; let T0, h = '';
    try {
      T0 = L.luPro(w, lx, id); if (T0) { const n = v === 'r' ? L.clubN(w, lx, id) : null;
        h = v === 'i' ? L.clubInfo(w, lx, id) : v === 'r' ? `<div class="panel"><h3>선수단 <span class="tiny muted">이번 시즌 성적</span></h3><div class="seg l-lseg">${[['1', `1군 (${n[0]})`], ['2', `퓨처스 (${n[1]})`]].map(([q, t]) => `<button class="${(k2 ? '2' : '1') === q ? 'on' : ''}" data-act="m-clr" data-v="${q}">${t}</button>`).join('')}</div><div class="l-lutxt">${k2 ? L.clubFut(w, lx, id, V.clg, 'm-clg') : L.clubRoster(w, 'pro', id, T0, V.clg, 'm-clg')}</div></div>` : `<div class="panel lu-panel">${L.luField(T0)}<details style="margin-top:8px" open><summary class="small">타순 · 투수 순서</summary>${L.luText(T0)}</details></div>`; }
    } finally { delete w.lg; delete w.mgMe; }
    return `<div class="l-top"><button class="l-back" data-act="m-page" data-v="">‹ 뒤로</button><b class="l-brand">${esc(tn(lg, id))}</b><span class="spacer"></span></div>${T0 ? `<div class="panel"><div class="small muted">${esc(T0.sub)}</div>${mgOf(lg, id) ? `<div class="small" style="margin-top:4px">🧢 감독 <b>${esc(mgOf(lg, id))}</b></div>` : ''}<div class="seg l-lseg" style="margin-top:8px">${[['g', '라인업'], ['r', '선수단'], ['i', '구단 정보']].map(([k, t]) => `<button class="${v === k ? 'on' : ''}" data-act="m-cvt" data-v="${k}">${t}</button>`).join('')}</div></div>${mActs(h)}` : ''}`;
  }
  const vAsg = lg => mActs(withLg(lg, s => L.viewAsg(s))).replace('<div class="l-wrap">', '<div>').replace(/data-act="l-asg-x"/g, 'data-act="m-page" data-v=""').replace(/data-act="l-ass"/g, 'data-act="m-ass"');
  const mgOf = (lg, id) => !lg.G.out && id === lg.my ? `${lg.G.name} (나)` : L.realMgr(id);   // 2026-12-23 (사용자 요청): 상대 구단은 실제 감독 이름
  const vClubs = lg => `<div class="panel"><h3>구단 보기 <span class="tiny muted">라인업 · 선수단 · 구단 정보</span></h3><div class="m-clubs">${M.leagueStandings(lg).map(s => `<button class="btn" data-act="m-cv" data-v="${s.id}" style="--team:${esc(team(lg, s.id).color)}">${s.rank}. ${esc(s.name)}<div class="tiny muted">${wl(s)}</div><div class="tiny muted">${esc(mgOf(lg, s.id))}</div></button>`).join('')}</div></div>`;
  const seg = (L0, k) => `<div class="seg l-kseg">${L0.map(([v, t]) => `<button class="${V[k] === v ? 'on' : ''}" data-act="m-seg" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div>`;
  function vKbo(lg) {
    const s = seg([['lg', '리그'], ['cal', '일정'], ['tm', '구단'], ['ps', '가을야구'], ['nat', '국제대회'], ['news', '소식']], 'seg');
    return s + (V.seg === 'cal' ? I().calHTML(lg) : V.seg === 'news' ? `${lg.G.w.as && lg.G.w.as.y === lg.year ? '<button class="btn block" data-act="m-asg" style="margin-bottom:10px">⭐ 올해 올스타 보기</button>' : ''}${mvpBox(lg)}${I().newsHTML(lg)}` : V.seg === 'tm' ? vClubs(lg) : V.seg === 'nat' ? Itl.view(lg, V) : V.seg === 'ps' ? mActs(L.psBody(lg.G.w, lg)) : mActs(I().lgLeagueTab(lg)));
  }
  function vTeam(lg) { const r = M.vaultRoom(lg), f = r.n; return `<div class="panel small">${X.rl === '2' ? '2군 선수의 얼굴을 누르면 기록을 볼 수 있다.' : '1군 선수를 누르면 라인업 자리를, 얼굴을 누르면 기록을 볼 수 있다.'} 보관함 선수는 [스카우트]에서 부른다${f ? ` (지금 ${f}명이 뛰고 있다)` : ''}.</div>${I().lgCards(lg)}`; }
  function vOffice(lg) { const s = seg([['man', '👥 선수 관리'], ['str', '📋 전략']], 'os'); return s + (V.os === 'str' ? vStrat(lg) : vManage(lg)); }
  function vManage(lg) {
    const G = lg.G, tr = Math.round(trust(lg)), A = lg.own.concat(Object.keys(lg.cards)).map(id => who(lg, id)).filter(p => p && !p.filler), one = A.filter(p => !M.inFarm(lg, p.id)), av = one.length ? Math.round(one.reduce((a, p) => a + mood(lg, p.id), 0) / one.length) : 60, sad = A.filter(p => mood(lg, p.id) < 50).sort((a, b) => mood(lg, a.id) - mood(lg, b.id)).slice(0, 8), vet = A.filter(p => p.age >= 34 && !p.foreign).sort((a, b) => b.age - a.age).slice(0, 12), ret = (lg.retired || []).slice().reverse(), bar = (v, c) => `<div class="l-bar${c ? ' ' + c : ''}"><i style="width:${v}%"></i></div>`;
    const num = new Set((lg.legends || []).map(x => x.id)), hof = new Set((lg.fame || []).map(x => x.id)), dn = (k, id) => (G.hn || {})[k + id] === lg.year;
    return `<div class="l-roomart">🧢</div><div class="panel"><h3>구단이 보는 나</h3><div class="row l-stat"><span style="width:70px">신뢰도</span>${bar(tr, tr <= CFG.warn ? 'red' : '')}<b class="num" style="width:30px;text-align:right">${tr}</b></div><div class="row l-stat"><span style="width:70px">팀 분위기</span>${bar(av, av < 45 ? 'red' : '')}<b class="num" style="width:30px;text-align:right">${av}</b></div>
        <div class="small" style="margin-top:6px">올해 목표: <b>${esc(GOAL[lg.cur.goal] || '-')}</b> · 계약 ${G.until}년까지</div>${(G.tlog || []).slice(0, 4).map(x => `<div class="tiny muted">${L.mdTxt(x[0])} ${esc(x[2])} ${x[1] > 0 ? '+' : ''}${x[1]}</div>`).join('')}<div class="tiny muted" style="margin-top:4px">신뢰도가 ${CFG.fire}까지 떨어지면 시즌 중에도 해임된다.</div></div>
      ${srPanel(lg)}${flPanel(lg)}${G.iv && G.iv.L.length ? `<div class="panel"><h3>🎤 지난 인터뷰</h3>${G.iv.L.slice(0, 6).map(x => `<div class="l-hrow small"><span class="tiny muted">${L.mdTxt(x[0])} · ${esc(x[1])}</span><div>${esc(x[2])}</div></div>`).join('')}</div>` : ''}<div class="panel"><h3>선수 기분</h3>${sad.length ? sad.map(p => `<div class="row l-hrow" style="gap:8px;align-items:center">${fc(p.id, lg.club.color)}<span style="flex:1"><b>${esc(p.name)}</b> <span class="tiny muted">${esc(pko(p.pos))} · OVR ${ov(p)}${M.inFarm(lg, p.id) ? ' · 퓨처스' : ''}</span></span><span class="small">😤 ${mood(lg, p.id)}</span></div>`).join('') : '<div class="small muted">불만이 있는 선수는 없다.</div>'}${G.prom.map(x => `<div class="small">🤝 ${esc((who(lg, x.id) || {}).name || '')} 기회 약속 — ${L.mdTxt(x.due)}까지${x.n ? ' · 지키는 중' : ''}</div>`).join('')}<div class="tiny muted" style="margin-top:4px">실력이 되는데 못 나가는 선수는 불만이 쌓여 면담을 요청한다.</div></div>
      <div class="panel"><h3>은퇴 제안</h3>${vet.length ? vet.map(p => `<div class="row l-hrow" style="gap:8px;align-items:center">${fc(p.id, lg.club.color)}<span style="flex:1"><b>${esc(p.name)}</b> <span class="tiny muted">${esc(pko(p.pos))} · ${kage(p)}세 · OVR ${ov(p)}</span></span><button class="btn small" data-act="m-retask" data-v="${esc(p.id)}" ${(G.rq || {})[p.id] === lg.year || !canRet(lg) ? 'disabled' : ''}>은퇴 제안</button></div>`).join('') : '<div class="small muted">은퇴를 이야기할 나이의 선수가 없다.</div>'}</div>
      <div class="panel"><h3>은퇴 선수 예우</h3>${ret.length ? ret.slice(0, 12).map(e => { const q = legacy(lg, e), b = (k, on, t) => on ? `<span class="l-chip">${t} ✓</span>` : `<button class="btn small" data-act="m-honor" data-k="${k}" data-v="${esc(e.id)}" ${dn(k, e.id) ? 'disabled' : ''}>${t} 제의</button>`; return `<div class="l-hrow"><b>${esc(e.name)}</b> <span class="tiny muted">${esc(pko(e.pos))} · ${e.num != null ? `${e.num}번 · ` : ''}${e.year} 은퇴 · ${q.yrs}시즌 · WAR ${q.war}</span><div class="row" style="gap:6px;margin-top:5px">${b('num', num.has(e.id), '영구결번')}${b('hof', hof.has(e.id), '명예의 전당')}</div></div>`; }).join('') : '<div class="small muted">우리 구단에서 은퇴한 선수가 나오면 영구결번과 구단 명예의 전당을 제의할 수 있다.</div>'}</div>`;
  }
  function vClub(lg) {
    const G = lg.G, w = G.w, A = w.lfa, F = G.fa, dis = k => reqWhy(lg, k), P = lg.players, own = lg.own.map(id => P[id]).filter(Boolean), fOpen = faOpenIds(lg), op = (L0, id, t) => `<select id="${id}" class="inp" style="flex:1;min-width:0"><option value="">${t}</option>${L0.map(([v, x]) => `<option value="${esc(v)}">${esc(x)}</option>`).join('')}</select>`;
    const box = (k, t, d, h) => { const x = dis(k); return `<div class="panel"><h3>${t}</h3><div class="tiny muted" style="margin-bottom:8px">${d}</div>${x ? `<div class="small muted">🔒 ${esc(x)}</div>` : h}</div>`; }, by = (a, b) => ov(b) - ov(a);
    const fa = A && A.y === String(lg.year) && lg.cur.phase === 'done' && F && F.y === lg.year ? (() => { const q = new Set((A.q || []).map(e => e.id)), mk = x => { const st = F.r[x.id], open = q.has(x.id), me = x.from === lg.my; return `<div class="row l-hrow" style="gap:8px;align-items:center"><span style="flex:1"><b>${esc(x.name)}</b> <span class="tiny muted">${esc(pko(x.pos))} · OVR ${x.ovr} · ${esc(tn(lg, x.from))}</span></span>${!open ? `<span class="tiny muted">${esc((() => { const r = A.rows.find(z => z.id === x.id); return r ? `${tn(lg, r.to)}행` : '잔류'; })())}</span>` : st ? `<span class="tiny">${st === 3 ? '구단이 거절' : '협상 중'}</span>` : `<button class="btn small" data-act="m-fa" data-v="${esc(x.id)}">${me ? '잔류 협상' : '영입 협상'}</button>`}</div>`; }; return `<div class="panel"><h3>💼 ${lg.year} FA 시장</h3><div class="tiny muted">요청은 올겨울 ${Math.max(0, 3 - F.n)}번 남았다. 협상 창에서 선수가 원하는 것과 다른 구단 제시액을 보고, 우리가 얼마나 쓸지 정한다. 남은 FA 예산은 약 ${wonE(Math.max(0, faBud(lg) - (F.sp || 0)))}이다.</div>${A.who.slice().sort((a, b) => (b.from === lg.my) - (a.from === lg.my) || b.ovr - a.ovr).map(mk).join('')}</div>`; })() : '';
    return `<div class="l-roomart l-room-agent">🏢</div>${G.req.filter(r => r.st === 'look').map(r => `<div class="panel l-plan small">🔎 ${esc(reqTxt(lg, r))} — ${L.mdTxt(r.due)}쯤 답이 온다</div>`).join('')}${G.req.filter(r => r.st === 'talk').map(r => `<div class="panel l-plan small">🔁 ${esc(tn(lg, r.sel.t))}에 트레이드 제안 — ${L.mdTxt(r.due)}쯤 답이 온다</div>`).join('')}${fa}
      ${box('trade', '🔁 트레이드로 보강', '필요한 자리와 내보낼 선수를 말하면 구단이 조건이 맞는 후보를 찾아 온다. 둘 다 골라도 되고 하나만 골라도 된다. 좋은 선수를 받으려면 비슷한 급의 선수를 보내야 하고, 받아들일지는 상대 구단이 순위와 사정을 보고 정한다. 기간은 포스트시즌이 끝난 다음 날부터 이듬해 7월 31일까지다. 보관함 선수는 트레이드 대상이 아니다.', `<div class="row" style="gap:6px">${op(PLIST.map(k => [k, pko(k)]), 'm-pos', '필요한 자리')}</div><div class="row" style="gap:6px;margin-top:6px">${op(own.filter(p => !p.foreign && p.tdY !== lg.year && !fOpen.has(p.id)).sort(by).map(p => [p.id, `${p.name} (${pko(p.pos)}, OVR ${ov(p)})`]), 'm-sell', '내보낼 선수')}${op(own.filter(p => !p.foreign && p.tdY !== lg.year && !fOpen.has(p.id)).sort(by).map(p => [p.id, `${p.name} (${pko(p.pos)}, OVR ${ov(p)})`]), 'm-sell2', '한 명 더 (선택)')}</div><button class="btn go block" data-act="m-req" data-v="tr" style="margin-top:8px">🔎 후보 찾아 달라고 요청</button><div class="tiny muted" style="margin-top:6px">두 명을 내보내면 2대1이나 2대2 후보를 찾는다. 한 명으로 값이 모자라면 구단이 다른 선수를 얹은 후보도 가져온다.</div>`)}
      <button class="btn block" data-act="m-tab" data-v="scout" style="margin-bottom:12px">🔎 스카우트 — 고교 · 대학 · 독립리그 · 외국인 시장 보기 ›</button>
      ${box('fo', '🌏 외국인 · 아시아쿼터 선수 교체', '바꾸고 싶은 선수를 말하면 구단이 후보를 찾아 온다. 외국인은 3명, 아시아쿼터는 1명까지다. 외국인은 투수와 타자를 마음대로 섞을 수 있어서, 원하는 자리를 고르면 투수를 타자로도 바꿀 수 있다. 자리를 안 고르면 같은 투수나 타자로 찾는다. 기간은 1월부터 8월 15일까지다.', `<div class="row" style="gap:6px">${op(own.filter(p => p.foreign).sort(by).map(p => [p.id, `${p.name} (${p.aq ? '아시아쿼터 ' : ''}${pko(p.pos)}, OVR ${ov(p)})`]), 'm-fo', '바꿀 선수')}${op(PLIST.map(k => [k, pko(k)]), 'm-fop', '원하는 자리 (선택)')}<button class="btn" data-act="m-req" data-v="fo">요청</button></div>${L.foRtTxt(lg.G.w, lg.my) ? `<div class="tiny" style="margin-top:6px"><b>우리 구단이 보류권을 가진 선수</b> ${esc(L.foRtTxt(lg.G.w, lg.my))}</div>` : ''}<div class="tiny muted" style="margin-top:4px">시즌이 끝나면 재계약과 보류권을 정한다. 보류권이 있으면 2년 동안 우리만 다시 데려올 수 있다.</div>`)}
      ${lg.G.out ? '' : faNextBox(lg)}
      <div class="panel"><h3>📣 신인 드래프트</h3><div class="tiny muted" style="margin-bottom:8px">9월 17일. 1라운드에서 뽑아 줬으면 하는 자리를 미리 말해 둔다.</div>${lg.dq && lg.dq.y === lg.year ? `<div class="small muted">올해 드래프트는 끝났다. 1월에 합류한다.</div>` : `<div class="row" style="gap:6px">${op(PLIST.filter(k => k !== 'DH').map(k => [k, pko(k)]), 'm-dr', G.drPos ? `지금 요청: ${pko(G.drPos)}` : '원하는 자리')}<button class="btn" data-act="m-req" data-v="dr">요청</button></div>`}${lg.dq && lg.dq.L ? `<h4 style="margin:12px 0 4px">${lg.dq.y} 우리 지명 선수</h4>${lg.dq.L.map((x, i) => [x, i]).filter(([x]) => x.t === lg.my).map(([x, i]) => `<div class="m-scr"><div><b class="l-pn" data-act="m-l-pl" data-v="${esc(x.p.id)}">${esc(x.p.name)}</b> <span class="tiny muted">${Math.floor(i / lg.teams.length) + 1}라운드 · ${esc(pko(x.p.pos))} · OVR ${ov(x.p)}</span></div><span>${L.starH(L.starN(potOf(x.p)))}</span></div>`).join('')}` : ''}</div>`;
  }
  function vRec(lg) {
    const L0 = lg.mgr ? lg.mgr.log : [], c = k => L0.filter(k).length;
    return `${bioBox(lg)}${plBox(lg)}${acPanel(lg)}<div class="panel"><h3>🧢 ${esc(lg.G.name)} 감독 경력</h3><div class="l-cells" style="--x:1"><div class="m-cell"><span>시즌</span><b class="num">${L0.length}</b></div><div class="m-cell"><span>우승</span><b class="num">${c(x => x.champ)}</b></div><div class="m-cell"><span>가을야구</span><b class="num">${c(x => x.rank <= 5)}</b></div><div class="m-cell"><span>통산</span><b class="num">${L0.reduce((a, x) => a + x.w, 0)}승</b></div></div>
      ${L0.slice().reverse().map(x => `<div class="l-hrow small">${x.year} · ${esc(x.club || lg.club.name)} · ${x.rank}위 ${x.w}승 ${x.l}패${x.champ ? ' 🏆' : ''} <span class="muted">· 목표 ${esc(GOAL[x.goal] || '-')} ${x.ok ? '✅' : '❌'}</span></div>`).join('') || '<div class="small muted" style="margin-top:8px">첫 시즌이 끝나면 여기에 쌓인다.</div>'}</div>
      ${(lg.legends || []).length || (lg.fame || []).length ? `<div class="panel"><h3>🏅 ${esc(lg.club.name)} 레전드</h3>${(lg.legends || []).map(x => `<div class="l-hrow small"><b class="num">${x.num}번</b> ${esc(x.name)} 영구결번 <span class="muted">(${x.at || x.year})</span></div>`).join('')}${(lg.fame || []).map(x => `<div class="l-hrow small">🏛️ ${esc(x.name)} 구단 명예의 전당 <span class="muted">(${x.at}) · ${x.q.yrs}시즌 WAR ${x.q.war}</span></div>`).join('')}</div>` : ''}
      <button class="btn block" data-act="m-recs" style="margin-bottom:10px">📖 올해 지난 경기 ${lg.G.rec.length}경기 보기</button>${L.carTop(lg.G.w, lg, +V.cark || 0)}${I().clubBookHTML(lg)}${I().histPanel(lg.hist, I().lgFake(lg), id => tn(lg, id), h => `${h.year} · ${h.championName || ''} 우승`)}`;
  }
  const vRecs = lg => `<div class="l-top"><button class="l-back" data-act="m-page" data-v="">‹ 뒤로</button><b class="l-brand">지난 경기</b><span class="spacer"></span><span class="tiny muted">${lg.year}</span></div><div class="panel">${lg.G.rec.slice().reverse().map(x => recRow(lg, x, true)).join('') || '<div class="small muted">아직 치른 경기가 없다.</div>'}</div><div class="tiny muted">🧢 = 승부처에서 내가 지시한 타석</div>`;
  const LUS = { ask: ['매번 확인'], auto: ['자동 확정'] };
  function luTop(lg) {   // 라인업 탭 위: 확정 방식 · 확정할 메일로 돌아가기
    const m = luNeed(lg), k0 = lg.G.set.lu || 'ask'; return `<div class="panel"><div class="row" style="gap:8px;align-items:center"><b class="small">라인업 확정</b><span class="spacer"></span><div class="seg">${Object.entries(LUS).map(([k, [t]]) => `<button class="${k0 === k ? 'on' : ''}" data-act="m-opt" data-k="lu" data-v="${k}">${t}</button>`).join('')}</div></div><div class="tiny muted" style="margin-top:4px">${k0 === 'auto' ? '저장해 둔 라인업 그대로 경기에 나간다.' : '경기 날마다 소식함으로 확정 메일이 온다. 시리즈 · 날짜 지정 진행은 저장해 둔 라인업으로 이어서 치른다.'}</div>${m ? `<button class="btn go block" data-act="m-art" data-v="${m.id}" style="margin-top:8px">다 고쳤다 — 확정하러 가기 ›</button>` : ''}</div>`;
  }
  function vSet(lg) {
    const s = lg.G.set, sw = (k, O) => `<div class="seg">${Object.entries(O).map(([v, [t]]) => `<button class="${(s[k] || (k === 'nw' ? 'all' : k === 'pl' ? 'hl' : k === 'lu' || k === 'cp' || k === 'sv' ? 'ask' : k === 'iv' ? 'on' : '')) === v ? 'on' : ''}" data-act="m-opt" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div>`;
    return `<div class="panel"><h3>라인업 확정</h3><div class="tiny muted" style="margin-bottom:8px">자동 확정을 켜면 저장해 둔 라인업 그대로 경기에 나간다.</div>${sw('lu', LUS)}</div><div class="panel"><h3>🎤 감독 인터뷰</h3><div class="tiny muted" style="margin-bottom:8px">연승, 연패, 가을야구 같은 날에 기자 질문을 받을지. 받지 않으면 홍보팀이 대신 답하고 아무 영향도 없다.</div>${sw('iv', { on: ['직접 답하기', ''], off: ['홍보팀에 맡기기', ''] })}</div><div class="panel"><h3>캠프 계획</h3><div class="tiny muted" style="margin-bottom:8px">마무리캠프 · 강화캠프 · 스프링캠프에 누구를 보내고 무엇을 훈련할지.</div>${sw('cp', CPS)}</div><div class="panel"><h3>군 입대 계획</h3><div class="tiny muted" style="margin-bottom:8px">11월마다 누구를 상무에 추천하고 누구에게 현역 입대를 제시할지.</div>${sw('sv', { ask: ['직접 정하기', ''], auto: ['운영팀에 맡기기', ''] })}</div><div class="panel"><h3>직접 할 경기</h3>${gsSeg(lg)}</div><div class="panel"><h3>경기 진행</h3>${sw('pl', PLS)}<div class="tiny muted" style="margin-top:6px">${esc(PLS[s.pl || 'hl'][1])}</div><h4 style="margin:12px 0 4px">얼마나 자주 멈춰서 지시할까</h4><div class="tiny muted" style="margin-bottom:8px">${s.hl === 'every' ? '모든 타석마다 멈춰서 지시를 묻는다.' : '가을야구와 순위 싸움처럼 중요한 경기일수록 더 자주 멈춘다.'}</div>${sw('hl', HL).replace('class="seg"', 'class="seg wrap"')}</div><div class="panel"><h3>자동 진행 중 소식에서 멈추기</h3><div class="tiny muted" style="margin-bottom:8px">${esc(NWS[s.nw || 'all'][1])}</div>${sw('nw', NWS)}</div><div class="panel"><h3>점수 넘어가는 속도</h3>${sw('spd', SPD)}</div>
      ${GG().saveBox("리그모드")}
      <div class="panel"><h3>🧢 감독 은퇴</h3><div class="tiny muted" style="margin-bottom:8px">유니폼을 벗고 경력을 역대 감독에 남긴다. 되돌릴 수 없다.${lg.mgr && lg.mgr.log.length ? lg.cur.phase === 'done' ? '' : ' 끝나지 않은 올해 성적은 경력에 들어가지 않는다.' : ' 첫 시즌을 마친 뒤에 할 수 있다.'}</div><button class="btn block" data-act="m-finish" ${lg.mgr && lg.mgr.log.length ? '' : 'disabled'}>감독 생활을 마친다</button></div>
      <div class="panel"><h3>처음부터 다시</h3><div class="tiny muted" style="margin-bottom:8px">지금 리그를 지우고 새로 시작한다. 보관함 선수는 기록과 함께 보관함에 남는다.</div><button class="btn block" data-act="m-reset">🔄 리그모드 초기화</button></div>`;
  }
  function vOut(lg) {
    const O = lg.G.out, pr = powRank(lg); return `<div class="l-wrap">${topBar(lg)}<div class="panel"><div class="l-trophy">📢</div><h2 style="text-align:center">${esc(lg.club.name)} 감독에서 물러났다</h2><div class="small" style="text-align:center">사유: ${esc(O.why)} · ${L.mdTxt(O.d)}</div></div>
      <div class="panel"><h3>감독 제안 ${O.L.length}건</h3>${O.L.map(id => { const s = M.leagueStandings(lg).find(x => x.id === id); return `<div class="l-hrow row" style="gap:8px;align-items:center"><span style="flex:1"><b>${tb(lg, id)}</b>${lg.G.pl && lg.G.pl.home === id ? ' <span class="l-chip">🎽 친정팀</span>' : ''}<div class="tiny muted">${lg.cur.stand[id].w + lg.cur.stand[id].l ? `지금 ${s.rank}위 ${s.w}승 ${s.l}패 · ` : ''}전력 ${pr.indexOf(id) + 1}위</div></span><button class="btn small go" data-act="m-join" data-v="${id}">맡는다</button></div>`; }).join('') || '<div class="small muted">불러 주는 구단이 없다.</div>'}<div class="tiny muted" style="margin-top:6px">보관함에서 넣은 선수는 새 구단으로 함께 간다.</div></div>
      <button class="btn block" data-act="m-finish">감독 생활을 마친다</button></div>`;
  }
  function vEnd(lg) {
    const L0 = lg.mgr ? lg.mgr.log : [], W = L0.reduce((a, x) => a + x.w, 0), Ls = L0.reduce((a, x) => a + x.l, 0); return `<div class="l-wrap">${topBar(lg)}<div class="panel" style="text-align:center"><div class="l-trophy">🧢</div><h2>${esc(lg.G.name)} 감독, 유니폼을 벗다</h2><div class="small">${lg.G.y0}년부터 ${lg.year}년까지 ${L0.length}시즌 · 통산 ${W}승 ${Ls}패 · 우승 ${L0.filter(x => x.champ).length}회</div><div class="small muted">${lg.G.path.map(([t, y]) => `${y} ${esc(tn(lg, t))}`).join(' → ')}</div>${lg.G.end.hof ? '<div style="margin-top:10px"><span class="hof-badge" style="font-size:13px;padding:4px 12px">🏛️ 감독 명예의 전당</span></div>' : ''}</div>${vRec(lg)}<button class="btn go block" data-act="m-reset">새 감독으로 시작하기</button></div>`;
  }
  function pvClub() {   // 구단을 고르기 전에 그 구단 선수들을 미리 본다 (시작하면 이 명단 그대로)
    try {
      if (!V.pv) { const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0 || 1, r = L.kboRost(seed), y = CFG.start; for (const t of r.teams) for (const id of t.roster) if (r.players[id].age == null) r.players[id].age = T.aiAge0(id, r.players[id], y); V.pv = { seed, lg: { my: '__', year: y, teams: r.teams, players: r.players, cards: {}, lineups: {}, hist: [] } }; }
      const lg = V.pv.lg, t = team(lg, V.club); lg.lineups[t.id] = lg.lineups[t.id] || M.autoLineup(t.roster.map(id => lg.players[id])); const T0 = L.luPro({ me: {} }, lg, t.id), P = t.roster.map(id => lg.players[id]).filter(Boolean), ln = f => P.filter(f).sort((a, b) => ov(b) - ov(a)).map(p => `<span class="l-chip">${p.star ? '★' : ''}${esc(p.name)} <span class="muted">${esc(pko(p.pos))} ${L.kAge(p.age)}세 · ${ov(p)}</span></span>`).join(' ');
      return `<div class="panel lu-panel"><h3>${esc(t.name)} 예상 라인업</h3>${L.luField(T0).replace(/data-act="l-pl" data-v="[^"]*"/g, 'data-noop="1"')}<details style="margin-top:8px"><summary class="small">선수단 ${P.length}명 보기</summary><h4>타자</h4><div class="small">${ln(p => !isP(p))}</div><h4>투수</h4><div class="small">${ln(isP)}</div></details></div>`;
    } catch (e) { console.error('구단 미리 보기', e); return ''; }
  }
  const FAME = [['없음', 0, '프로 선수로 뛴 적이 없다'], ['2군 선수', 1, '1군 무대를 밟지 못하고 유니폼을 벗었다'], ['1군 백업', 3, '몇 시즌 1군 벤치를 지켰다'], ['주전 선수', 5, '한 팀의 주전으로 여러 해를 뛰었다'], ['스타 선수', 10, '골든글러브와 태극마크를 달았던 이름'], ['레전드', 15, '이름만으로 야구장이 들썩인다']];
  const JOB = [['없음', 0, '은퇴한 뒤 야구계를 떠나 있었다'], ['야구 해설위원', 1, '중계석에서 야구를 봐 왔다'], ['스카우트 · 전력분석원', 2, '선수를 보는 눈을 길렀다'], ['아마추어 야구부 감독', 3, '학생 선수들을 가르쳤다'], ['2군 코치', 4, '유망주들과 땀을 흘렸다'], ['1군 코치', 6, '1군 더그아웃에서 경험을 쌓았다'], ['수석코치 · 2군 감독', 8, '감독 바로 옆에서 팀을 움직였다'], ['전 1군 감독', 11, '한 팀을 이끌어 본 적이 있다'], ['우승 감독', 15, '한국시리즈를 들어 올린 명장']];
  const plF = p => [1, 3, 4, 5][plGr(p)];
  function bioStart(lg, o) {
    const b = lg.G.bio = { age: o.age, fame: o.fame, job: o.job, fav: o.fav || '' }, f = FAME[b.fame], j = JOB[b.job], fav = b.fav === lg.my;
    if (!lg.G.pl) addTrust(lg, f[1], f[1] && `선수 시절: ${f[0]}`); addTrust(lg, j[1], j[1] && `감독이 되기 전: ${j[0]}`); if (fav && !(lg.G.pl && lg.G.pl.home === lg.my)) addTrust(lg, 5, '바라던 구단을 맡았다');
    if (!lg.G.pl) { say(lg, { cat: '리그', from: '스포츠 뉴스', title: `🗞️ [뉴스] ${lg.G.name}, ${lg.club.name} 새 감독으로`, body: `${lg.club.name} 구단이 ${lg.G.name}(${b.age}세)에게 지휘봉을 맡겼다.${fav ? ' 본인도 오래 바라던 구단이라고 한다.' : ''}\n\n■ 선수 시절: ${f[0]}\n${f[2]}.\n\n■ 감독이 되기 전: ${j[0]}\n${j[2]}.\n\n${b.fame + b.job ? '구단은 지난 경력을 높이 샀다고 밝혔다.' : '알려진 경력이 없는 감독이라 야구계가 놀랐다. 성적으로 보여 주는 수밖에 없다.'}` }); if (b.fame > 3 || b.job > 6) Fans.ev(lg.G.w, 'hire', { t: lg.my, m: lg.G.name }); }
  }
  const bioBox = lg => { const b = lg.G.bio; return b ? `<div class="panel"><h3>감독 소개</h3><div class="small">${esc(lg.G.name)} · ${b.age + lg.year - lg.G.y0}세<br>${lg.G.pl ? '' : `선수 시절: ${FAME[b.fame][0]}<br>`}감독이 되기 전: ${JOB[b.job][0]}${b.fav ? `<br>선호 구단: ${esc(tn(lg, b.fav))}` : ''}</div></div>` : ''; };
  const MKB = { FAME, JOB, FAV: 5, wiped: () => !!V.wiped, lp: () => V.lp || '', seed: () => V.pv.seed,
    list: () => plList().map(x => { const p = plOf(x); return { key: plKey(x), n: p.n, pos: pko(p.pos), team: p.team, line: plLine(p), fame: plF(p), home: p.home, age: p.age, av: p.av }; }),
    face: (cv, p) => GG().drawAvatar(cv, p.av, (GAME_DATA.teams.find(t => t.id === p.home) || {}).color || '#3d4a5c'),
    clubs() {
      V.club = V.club || GAME_DATA.teams[0].id; pvClub(); const lg = V.pv.lg, avg = (L0, n) => Math.round(L0.slice(0, n).reduce((a, p) => a + ov(p), 0) / Math.min(n, L0.length || 1) * 10) / 10;
      const A = GAME_DATA.teams.map(d => { const t = team(lg, d.id), P = t.roster.map(id => lg.players[id]).filter(Boolean).sort((a, b) => ov(b) - ov(a)), B = P.filter(p => !isP(p)), Q = P.filter(isP); let ln = []; try { ln = M.autoLineup(t.roster.map(id => lg.players[id])).order.map(x => lg.players[x.id || x.p || x]).filter(Boolean).map(p => p.name); } catch (e) { } if (!ln.length) ln = B.slice(0, 9).map(p => p.name); return { id: d.id, name: d.name, color: d.color, b: avg(B, 10), q: avg(Q, 10), star: B.slice(0, 2).concat(Q.slice(0, 1)).map(p => p.name), line: ln }; });
      const s = A.slice().sort((a, b) => b.b + b.q - a.b - a.q); return A.map(x => Object.assign(x, { rank: s.indexOf(x) + 1, bat: Math.round(x.b), pit: Math.round(x.q) }));
    },
    start(o) {
      dropOld(); const g = create(o.club, o.name, V.pv && V.pv.seed); V.pv = null; X.mode = 'lg'; ModesUI._st.lg = g; const x = o.pl && plList().find(q => plKey(q) === o.pl); if (x) plStart(g, x); bioStart(g, o); if (o.kit) g.club.uni = Object.assign({}, g.club.uni, { kit: o.kit }); V.lp = null; V.name = ''; V.wiped = 0; V.tab = 'home'; V.page = null; save(); GG().render(); window.scrollTo(0, 0);
    } };
  function viewCreate() {
    const D = GAME_DATA.teams; if (!V.club) V.club = D[0].id; const sv = V.name || '';
    return `<div class="l-wrap"><div class="l-top"><button class="l-back" data-act="home">‹ 골글</button><b class="l-brand">리그모드</b></div>${I().msgBox()}${V.wiped ? '<div class="panel small">🔄 <b>업데이트로 리그가 새로 시작됩니다</b><br>선수 능력치와 라인업이 크게 바뀌어 하던 리그를 정리했습니다. 보관함 선수와 기록은 그대로 있습니다. 구단을 다시 골라 주세요.</div>' : ''}
      <div class="panel"><h2 style="margin-top:0">KBO 감독이 되어 보자</h2><div class="small">구단 하나를 맡아 라인업을 짜고, 승부처에서 작전을 지시한다. 경기는 점수만 빠르게 지나가다가 승부처에서 멈춘다. 선수 계약과 영입은 구단이 하고, 감독은 구단에 요청한다. 내 보관함 선수도 겨울마다 2명씩, 5명까지 넣을 수 있다.</div></div>
      ${plPanel()}<div class="panel"><h3>감독 이름</h3><input id="m-name" class="inp" maxlength="8" placeholder="이름 (2~8자)" value="${esc(sv)}" style="width:100%"></div>
      <div class="panel"><h3>맡을 구단</h3><div class="m-clubs">${D.map(t => `<button class="btn ${V.club === t.id ? 'on' : ''}" data-act="m-cl" data-v="${t.id}" style="--team:${esc(t.color)}">${esc(t.name)}</button>`).join('')}</div></div>${pvClub()}<button class="btn go block" data-act="m-create" style="margin-top:12px">감독 시작 ▶</button><button class="btn block" data-act="m-ach" data-v="ach" style="margin-top:10px">🏅 감독 업적 · 역대 감독</button></div>`;
  }
  // 진행 중: 점수만 빠르게 (랭킹전도 같은 점수판을 쓴다)
  function scoreBox(v, nm0, head) {
      const my = v.mine, n = Math.max(9, v.inn), cell = (t, i) => v.line[t][i] != null ? v.line[t][i] : i === v.inn - 1 && t === v.half ? v.score[t] - v.line[t].reduce((a, b) => a + b, 0) : '', ev = v.log.filter(e => e.pa && e.pa.sc && e.pa.sc.length).slice(-1)[0];
      return `<div class="row"><b>${head}</b><span class="spacer"></span><span class="tiny muted">${v.done ? '경기 종료' : `${v.inn}회${v.half ? '말' : '초'}`}</span></div><div class="m-score"><span class="${!v.done && !v.half ? 'atk' : ''}">${nm0(0)}</span><b class="num">${v.score[0]} : ${v.score[1]}</b><span class="${!v.done && v.half ? 'atk' : ''}">${nm0(1)}</span></div>
        <div class="tbl-scroll"><table class="lg x-line x-wline"><tr><th></th>${Array.from({ length: n }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>R</th></tr>${[0, 1].map(t => `<tr class="${t === my ? 'me' : ''}${!v.done && t === v.half ? ' atk' : ''}"><td>${nm0(t)}</td>${Array.from({ length: n }, (_, i) => `<td>${cell(t, i)}</td>`).join('')}<td><b>${v.score[t]}</b></td></tr>`).join('')}</table></div><div class="tiny muted m-ev">${ev ? esc(`${ev.inn}회${ev.half ? '말' : '초'} ${ev.txt}`) : '&nbsp;'}</div>`;
  }
  function runBody(lg) {
    const g = R.g, w = lg.G.w; let h = '';
    if (g) h = scoreBox(g.v, t => esc(tn(lg, g.v.sides[t].tid)), `${R.imp === 2 ? '🍂 ' : R.imp === 1 ? '🔥 ' : ''}${L.mdTxt(R.d)}${g.title ? ` · ${esc(g.title)}` : ''}`);
    else h = `<div class="row"><b>${L.dTxt(w.date)}</b></div><div class="m-score"><span></span><b>${R.L[0] ? `${R.L[0].s[0]} : ${R.L[0].s[1]}` : '⏩'}</b><span></span></div>`;
    const s = M.leagueStandings(lg).find(x => x.id === lg.my); return `${g || R.L[0] ? `<div class="panel m-run">${h}</div>` : ''}<div class="panel"><div class="row small"><b>${s.rank}위 · ${s.w}승 ${s.l}패${s.t ? ` ${s.t}무` : ''}</b><span class="spacer"></span><span class="tiny muted">이번 진행 ${R.L.length}경기</span></div>${R.L.slice(0, 8).map(x => recRow(lg, x)).join('')}</div>`;
  }
  function paint(lg) { const el = document.getElementById('m-run'); if (el) el.innerHTML = fixTxt(runBody(lg)); const d = document.getElementById('m-ld'); if (d) d.textContent = ldTxt(lg); }
  const ldTxt = lg => R && R.g ? `${L.dTxt(R.d)} · 경기 진행 중` : L.dTxt(lg.G.w.date);
  function vRun(lg) { return `<div class="l-wrap">${topBar(lg)}<div class="l-prog"><button class="btn l-play" data-act="m-stop">⏸ 멈추기</button><button class="btn" data-act="m-spd">${SPD[lg.G.set.spd][0]}</button></div><div class="panel m-load"><div class="l-ball">⚾</div><b>진행 중…</b><div class="l-load-d" id="m-ld">${ldTxt(lg)}</div><div class="l-load-bar"><i></i></div></div><div id="m-run">${runBody(lg)}</div></div>`; }
  function view() {
    const lg = load(); if (V.page === 'ach' && !(R && R.on && !R.pause && !R.ov)) return `<div class="l-wrap">${vAch(lg)}</div>${!lg || lg.G.out || lg.G.end ? '' : tabBar(lg)}`; if (!lg) return viewCreate(); const G = lg.G; if (R && R.on && !R.pause && !R.ov) return fixTxt(vRun(lg)); X.mode = 'lg'; if (V.page === 'cv') return `<div class="l-wrap">${fixTxt(vCv(lg))}</div>${G.out || G.end ? '' : tabBar(lg)}`; if (G.out) return fixTxt(vOut(lg)); if (G.end) return fixTxt(vEnd(lg)); X.mode = 'lg';
    if (V.page === 'cm') return fixTxt(`<div class="l-wrap">${Fans.view(G.w).replace(/data-act="l-/g, 'data-act="m-l-')}</div>${tabBar(lg)}`);
    const b = V.page === 'art' ? vArt(lg) : V.page === 'hall' ? vHall(lg) : V.page === 'camp' ? vCamp(lg) : V.page === 'sv' ? svPage(lg) : V.page === 'asr' ? vAsr(lg) : V.page === 'ctr' ? vCtr(lg) : V.page === 'asg' ? vAsg(lg) : V.page === 'recs' ? vRecs(lg) : V.tab === 'lu' ? luTop(lg) + I().lgLineupTab(lg) : V.tab === 'kbo' ? vKbo(lg) : V.tab === 'team' ? vTeam(lg) : V.tab === 'scout' ? Sct.view(lg, V) : V.tab === 'office' ? vOffice(lg) : V.tab === 'club' ? vClub(lg) : V.tab === 'rec' ? vRec(lg) : V.tab === 'set' ? vSet(lg) : vHome(lg);
    return `<div class="l-wrap">${topBar(lg)}${progBar(lg)}${I().msgBox()}${fixTxt(b)}</div>${tabBar(lg)}`;
  }
  // ---------- 비FA 다년계약 (2026-12-23 사용자 요청): 감독이 건의하고, 구단이 돈을 정하고, 선수가 받을지 고른다 ----------
  const XPU = [['구단 판단에 맡긴다', 1, 0], ['조금 더 써 달라', 1.12, 30], ['꼭 잡아 달라', 1.25, 45]], XN = 2;
  const xOf = lg => lg.G.xt && lg.G.xt.y === lg.year ? lg.G.xt : (lg.G.xt = { y: lg.year, n: 0, by: {} });
  const xType = (lg, p) => { const u = rng(lg, 'xty|' + p.id)(); return u < 0.35 ? 'cash' : u < 0.55 ? 'win' : u < 0.7 ? 'play' : 'home'; };
  function xWhy(lg, id) {
    const p = lg.players[id], c = lg.cur, q = xOf(lg); if (!p || isCard(id) || lg.own.indexOf(id) < 0 || !L.extOk(lg.G.w, lg, p)) return null;
    return lg.G.out ? '맡은 구단이 없다' : c.phase === 'post' || c.phase === 'regDone' ? '가을야구 중에는 할 수 없다' : faOpenIds(lg).has(id) ? 'FA 시장에 나가 있다' : (lg.G.xq || []).some(z => z.id === id) ? '구단이 협상하고 있다' : q.by[id] ? '올해는 이미 이야기를 끝냈다' : q.n >= XN ? `다년계약 건의는 한 해에 ${XN}번까지다` : '';
  }
  function xOdds(lg, id, i) {
    const p = lg.players[id], ty = xType(lg, p), S9 = M.leagueStandings(lg), rk = lg.cur.phase === 'reg' && lg.cur.day < 20 ? powRank(lg).indexOf(lg.my) + 1 : (S9.find(s => s.id === lg.my) || {}).rank || 5, f = XPU[i][1];
    return clamp(0.4 + (f - 1) * (ty === 'cash' ? 2 : 1.2) + (mood(lg, id) - 60) * 0.006 + (ty === 'home' ? 0.2 : ty === 'cash' ? -0.08 : ty === 'win' ? (rk <= 3 ? 0.15 : rk >= 8 ? -0.15 : 0) : (inLu(lg, id) ? 0.12 : -0.12)), 0.05, 0.95);
  }
  // 거절 (2026-12-23 사용자 요청): 값이 마음에 안 들면 원하는 금액을 부르고, FA에서 평가받고 싶으면 그렇게 말한다. 제시했던 조건은 적어 뒀다가 나중에 FA 계약과 견준다
  //   G.xr = { id: { y, yrs, total, aav } } · lg.faGo = { id: 1 } FA 자격이 되는 겨울에 꼭 시장에 나온다 (Life faAi가 읽는다)
  const faSoon = (lg, p) => L.svWhen(lg.G.w, lg, p) <= lg.year;
  // 올겨울 · 내년 겨울에 FA가 되는 우리 선수
  function faNext(lg) { const w = lg.G.w, y = lg.year + (lg.cur.faTold ? 1 : 0), A = lg.own.map(id => lg.players[id]).filter(p => p && !p.foreign && !p.filler && ov(p) >= 65).sort((a, b) => ov(b) - ov(a)), f = p => Math.max(y, L.svWhen(w, lg, p)); return [A.filter(p => f(p) === y), A.filter(p => f(p) === y + 1), y]; }
  function faNextBox(lg) {
    const [A, B, y] = faNext(lg), row = p => `<div class="row l-hrow" style="gap:8px;align-items:center"><span style="flex:1"><b class="l-pn" data-act="m-l-pl" data-v="${esc(p.id)}">${esc(p.name)}</b> <span class="tiny muted">${esc(pko(p.pos))} · ${kage(p)}세 · OVR ${ov(p)}${M.inFarm(lg, p.id) ? ' · 퓨처스' : ''}</span></span></div>`, g = (t, Z) => `<h4 style="margin:10px 0 4px">${t} <span class="tiny muted">${Z.length}명</span></h4>${Z.map(row).join('') || '<div class="small muted">없다.</div>'}`;
    return `<div class="panel"><h3>📅 FA가 다가오는 선수</h3><div class="tiny muted">1군에 등록된 시즌이 처음에는 8시즌, 그다음부터는 4시즌이 차면 FA가 된다. 퓨처스에 있는 동안은 세지 않는다. 이름을 눌러 다년계약을 건의하면 미리 잡아 둘 수 있다.</div>${g(`${y}년 겨울`, A)}${g(`${y + 1}년 겨울`, B)}</div>`;
  }
  function xKeep(lg, p, i, go, f) { const d = L.extDeal(lg.G.w, lg, p.id, f || XPU[i][1]); (lg.G.xr || (lg.G.xr = {}))[p.id] = { y: lg.year, yrs: d.yrs, total: d.total, aav: d.aav }; if (go) (lg.faGo || (lg.faGo = {}))[p.id] = 1; return d; }
  function xClear(lg, id) { if (lg.G.xr) delete lg.G.xr[id]; if (lg.faGo) delete lg.faGo[id]; }
  const xGoTxt = (lg, p) => faSoon(lg, p) ? '이번 시즌이 끝나면 FA 시장에 나갈 것 같습니다. 그때 다시 협상할 수 있습니다.' : 'FA 자격을 얻으면 시장에 나갈 것 같습니다. 내년에 다시 이야기해 볼 수는 있습니다.';
  function xNo(lg, p, z) {
    const w = lg.G.w, R9 = rng(lg, `xn|${p.id}|${lg.year}`), u = R9(), ty = xType(lg, p), cash = ty === 'cash', d = L.extDeal(w, lg, p.id, XPU[z.i][1]);
    if (u < (cash ? 0.5 : 0.35)) {
      const f = XPU[z.i][1] * (1.12 + R9() * 0.2), a = L.extDeal(w, lg, p.id, f); xKeep(lg, p, z.i, 0);
      ask(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: `💬 ${p.name} 선수가 금액을 더 원합니다`, body: `우리 제시액: ${d.yrs}년 ${wonE(d.total)}\n선수가 원하는 금액: ${a.yrs}년 ${wonE(a.total)}\n\n"제 가치를 조금 더 인정해 주셨으면 합니다."\n\n감독님이 강하게 말씀하시면 구단도 다시 생각해 보겠습니다. 맞추지 못하면 FA 시장으로 나갈 수 있습니다.` }, 'xask', [['up', '원하는 금액에 맞춰 달라고 한다'], ['stop', '그 금액은 무리다. 여기서 멈춘다']], { id: p.id, f, i: z.i }); return true;
    }
    if (u < (cash ? 0.95 : 0.6)) {
      xKeep(lg, p, z.i, 1); const c = { cash: '시장에서 제 가치를 확인하고 싶습니다. 다른 구단의 이야기도 들어 보겠습니다.', win: '여러 팀의 이야기를 들어 보고, 우승에 가까운 팀을 고르고 싶습니다.', play: 'FA로 나가서 저를 꼭 필요로 하는 팀을 찾아보고 싶습니다.', home: '이 팀이 좋습니다. 그래도 FA는 한 번쯤 꼭 경험해 보고 싶습니다.' }[ty];
      say(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: `🚪 ${p.name} 선수가 FA 시장의 평가를 받아 보겠다고 합니다`, body: `우리 제시액: ${d.yrs}년 ${wonE(d.total)}\n\n"${c}"\n\n${xGoTxt(lg, p)} 인기가 많으면 지금보다 비싸지고, 찾는 팀이 없으면 오히려 싸질 수도 있습니다.` }); return true;
    }
    return false;
  }
  function xAns(lg, D, v, add) {
    const p = lg.players[D.id], w = lg.G.w; if (!p || lg.own.indexOf(D.id) < 0) { add('선수가 이미 팀을 떠났다.'); return; } const R9 = rng(lg, `xa|${D.id}|${lg.year}`), go = R9() < 0.65, end = t => { if (go) (lg.faGo || (lg.faGo = {}))[D.id] = 1; add(`${t}${go ? ` "그럼 FA로 나가 보겠습니다." ${xGoTxt(lg, p)}` : ' 올해는 더 이야기하지 않기로 했다.'}`); };
    if (v === 'stop') { setMood(lg, D.id, -4); end('협상을 멈췄다.'); return; }
    if (R9() < clamp(0.2 + trust(lg) * 0.008 - (D.f - 1) * 0.6, 0.1, 0.85)) {
      const d = L.extDeal(w, lg, D.id, D.f, true); xClear(lg, D.id); setMood(lg, D.id, 15); addTrust(lg, -2, '다년계약 금액을 올려 달라고 요청'); add(`구단이 받아들여 ${d.yrs}년 ${wonE(d.total)}에 계약했다. ${d.y0}시즌부터 ${d.y1}시즌까지다. (신뢰도 −2)`); L.plgMg(w, lg, s => L.extNews(s, lg, lg.my, D.id, d));
    } else end('구단은 그 금액까지는 어렵다고 했다.');
  }
  const inLu = (lg, id) => { const u = lg.lineup || {}; return (u.bat || []).concat((u.sp || []).slice(0, 5), u.CL || [], u.SU || []).some(x => (x && x.id || x) === id); };
  function xPop(lg, id) {
    const p = lg.players[id], w = lg.G.w, no = xWhy(lg, id); if (no) return; const D = i => L.extDeal(w, lg, id, XPU[i][1]);
    GG().$modal.innerHTML = fixTxt(`<div class="overlay" data-act="m-close"><div class="sheet l-sheet"><h3>✍️ ${esc(p.name)} 다년계약 건의</h3><div class="small muted">${esc(pko(p.pos))} · OVR ${ov(p)} · ${L.kAge(p.age)}세</div>
      <h4>선수 상황</h4><div class="small">${FTY[xType(lg, p)][0]} ${FTY[xType(lg, p)][1]}<br>${esc(L.svTxt(w, lg, p))}</div><div class="tiny muted" style="margin-top:4px">맺으면 그 기간에는 FA 시장에 나가지 않는다. 금액은 구단이 정하고 받아들일지는 선수가 정한다. 금액이 마음에 안 들면 더 부르거나, 거절하고 FA 시장에 나갈 수도 있다. FA에서는 인기에 따라 몸값이 오르기도 내리기도 한다.${xrTxt(lg, id) ? `<br>${esc(xrTxt(lg, id))}` : ''}</div>
      <h4>구단에 건의하기</h4><div class="tiny muted">올해 남은 건의 ${XN - xOf(lg).n}번</div>${XPU.map(([t, , tr], i) => { const d = D(i), z = trust(lg) < tr ? `신뢰도 ${tr} 이상일 때` : ''; return `<button class="btn block" data-act="m-xgo" data-v="${esc(id)}" data-k="${i}" ${z ? 'disabled' : ''} style="margin-top:6px">${t}<br><span class="tiny">${z || `${d.yrs}년 ${wonE(d.total)} · 가능성이 ${odTxt(xOdds(lg, id, i))}${i === 2 ? ' · 신뢰도 -2' : ''}`}</span></button>`; }).join('')}
      <button class="btn block" data-act="m-close" style="margin-top:12px">닫기</button></div></div>`);
  }
  function xAsk(lg, id, i) {
    i = clamp(+i || 0, 0, 2); if (xWhy(lg, id) !== '' || trust(lg) < XPU[i][2]) return; const G = lg.G, w = G.w, q = xOf(lg), p = lg.players[id], d = L.extDeal(w, lg, id, XPU[i][1]); q.n++; q.by[id] = 1; if (i === 2) addTrust(lg, -2, '다년계약에 무리한 투자를 요청');
    (G.xq || (G.xq = [])).push({ id, i, t: lg.my, due: L.addDays(w.date, 3 + Math.floor(rng(lg, `xd|${id}|${lg.year}`)() * 3)) }); X.msg = '구단이 협상을 시작했다. 며칠 안에 답이 온다';
    say(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: `✍️ ${p.name} 선수와 다년계약을 이야기해 보겠습니다`, body: `${d.yrs}년 ${wonE(d.total)}을 제시하겠습니다. 며칠 안에 결과를 알려 드리겠습니다.` });
  }
  function xDaily(lg) {
    const G = lg.G, w = G.w, c = lg.cur, md = w.date.slice(5); if (G.out) { delete G.xq; return; }
    if ((c.phase === 'done' || c.phase === 'reg' && !c.day) && L.dayDiff('2027-01-01', w.date) % 7 === 0) { const my9 = lg.my; L.plgMg(w, lg, s => L.extWeek(s, lg, my9)); };
    for (const z of (G.xq || []).slice()) {
      if (z.due > w.date) continue; G.xq = G.xq.filter(x => x !== z); const p = lg.players[z.id]; if (z.t !== lg.my || !p || lg.own.indexOf(z.id) < 0 || faOpenIds(lg).has(z.id)) continue; const ok = rng(lg, `xr|${z.id}|${lg.year}`)() < xOdds(lg, z.id, z.i);
      if (ok) { const D = L.extDeal(w, lg, z.id, XPU[z.i][1], true); xClear(lg, z.id); setMood(lg, z.id, 12); L.plgMg(w, lg, s => L.extNews(s, lg, z.t, z.id, D)); say(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: `✍️ ${p.name} 선수와 다년계약을 맺었습니다`, body: `${L.pctTxt(D)} (${L.pctSub(D)})\n${D.y0}시즌부터 ${D.y1}시즌까지입니다. 그동안에는 FA 시장에 나가지 않습니다.\n\n"믿어 주셔서 감사합니다. 이 팀에서 꼭 좋은 성적으로 보답하겠습니다."` }); }
      else if (xNo(lg, p, z)) { /* 선수가 다른 답을 했다: 값을 더 부르거나 FA에 나가겠다고 */ }
      else { const ty = xType(lg, p); xKeep(lg, p, z.i, 0); say(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: `${p.name} 선수가 다년계약을 거절했습니다`, body: `"${{ cash: '조건이 제 생각과 조금 다릅니다. 서두르지 않고 더 생각해 보겠습니다.', win: '우승할 수 있는 팀인지 조금 더 지켜보고 싶습니다.', play: '꾸준히 뛸 수 있을지 먼저 확인하고 싶습니다.', home: '팀은 좋지만 지금은 야구에만 집중하고 싶습니다.' }[ty]}"\n\n올해는 더 이야기하지 않기로 했습니다.` }); }
      halt();
    }
    if (c.phase === 'done' && !c.xTold && md >= '12-10' && md < '12-28') {   // 구단이 먼저 꺼내는 제안
      c.xTold = 1; if (rng(lg, 'xclub|' + lg.year)() > 0.65) return; const id = lg.own.filter(x => xWhy(lg, x) === '').sort((a, b) => ov(lg.players[b]) - ov(lg.players[a]))[0]; if (!id) return; const p = lg.players[id], D = L.extDeal(w, lg, id, 1);
      ask(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: `✍️ ${p.name} 선수와 다년계약, 어떻게 생각하십니까?`, body: `${nm(p)} · ${L.kAge(p.age)}세\n생각하는 조건: ${D.yrs}년 ${wonE(D.total)}\n\nFA가 되기 전에 미리 잡아 두려고 합니다. 맺으면 그 기간에는 FA 시장에 나가지 않습니다. 대신 성적이 떨어져도 계약은 그대로 갑니다.` }, 'ext', [['go', '좋다. 진행해 달라'], ['no', '조금 더 지켜보자']], { id });
    }
  }

  // ---------- 선수 상세 (인생모드와 같은 화면: 능력치 · 시즌별 성적 · 계약 · 수상) ----------
  const mAct = root => { if (root) root.querySelectorAll('[data-act^="l-pl"]').forEach(e => { e.dataset.act = 'm-' + e.dataset.act; }); };
  function scPart(lg, id) {   // 선수 창의 스카우트 보내기
    const p = anyP(lg, id), S1 = scOf(lg), jb = S1.L.find(s => s.job && s.job.id === id);
    return `<h4>🔎 스카우트</h4>${jb ? `<div class="small">${esc(jb.n)} 스카우트가 보는 중 — ${L.mdTxt(jb.job.due)}에 보고서가 온다</div>` : `<div class="tiny muted" style="margin-bottom:6px">${S1.rep[id] ? '다시 보내면 새로 평가한다.' : '보내면 며칠 뒤 잠재력을 알려 준다.'}</div>${S1.L.map((s, i) => `<button class="btn small block" data-act="m-scout" data-v="${esc(id)}" data-k="${i}" ${s.job ? 'disabled' : ''} style="margin-top:5px">${esc(s.n)} <span class="tiny">${SCK[s.k]}</span> ${L.starH(scG(s))} <span class="tiny">${s.job ? '출장 중' : `${scDay(s, p)}일`}</span></button>`).join('')}`}`;
  }
  function sheet(id) {
    const lg = load(); if (lg && lg.G && Sct.get(lg, id) && !dqP(lg, id)) { const box = `<div class="overlay" data-act="m-close"><div class="sheet l-sheet">${Sct.sheet(lg, id, scPart(lg, id))}</div></div>`; const A = GG(); A.$modal.innerHTML = fixTxt(box); A.$modal.querySelectorAll('canvas.x-av').forEach(cv => A.drawAvatar(cv, +cv.dataset.av || 1, cv.dataset.color)); return true; }
    const p = lg && lg.G ? (isCard(id) ? lg.cards[id] : lg.players[id]) || (dqP(lg, id) || {}).p : null; if (!p) return false; const own = lg.own.indexOf(id) >= 0 || !!lg.cards[id], m = own ? Math.round(mood(lg, id)) : 0;
    const more = own ? `${mpLine(p) ? `<h4>다른 포지션 익숙함</h4><div class="small">${esc(mpLine(p))}</div>` : ''}${lg.cur.mo && !p.filler ? flBar(lg, id) : ''}${p.filler ? '' : srSheet(lg, p)}<h4>기분</h4><div class="row l-stat"><div class="l-bar${m < 50 ? ' red' : ''}"><i style="width:${m}%"></i></div><b class="num" style="width:30px;text-align:right">${m}</b></div>${!p.filler && !lg.G.out && lg.cur.phase !== 'post' ? `<button class="btn small block" data-act="m-retask" data-v="${esc(id)}" style="margin-top:12px">👋 은퇴를 제안하기 <span class="tiny muted">(선수가 받아들여야 은퇴한다)</span></button>` : ''}${(z => z == null ? '' : `<button class="btn small block" data-act="m-ext" data-v="${esc(id)}" ${z ? 'disabled' : ''} style="margin-top:8px">✍️ 비FA 다년계약 건의하기${z ? ` <span class="tiny">(${esc(z)})</span>` : ''}</button>`)(xWhy(lg, id))}${lg.cards[id] ? `<button class="btn small block" data-act="m-card" data-v="${esc(id)}" style="margin-top:8px">🃏 야구카드 보기</button>` : ''}` : '';
    const mv = (lg.cur.mvps || []).filter(x => x[2] === id).map(x => `${x[0]} 월간 ${x[1]}`), hl = lg.cur.inj && own ? Math.max(0, (lg.cur.inj[id] || 0) - M.nowDay(lg)) : 0;
    const ntO = M.isNat(lg, id); const sc = mineP(lg, id) || p.ret || lg.G.out ? '' : scPart(lg, id) + Sct.favBtn(lg, id);
    const ok = L.plSheet(lg.G.w, id, `${ntO ? '<div class="small" style="margin-top:8px">✈️ 국가대표로 빠져 있다 — 대회가 끝나면 돌아온다</div>' : ''}${hl ? `<div class="small" style="margin-top:8px">🚑 부상 — ${hl}경기 더 쉰다</div>` : ''}${mv.length ? `<h4>올해 월간 시상</h4><div class="small">${mv.map(esc).join('<br>')}</div>` : ''}${Mil.sheet(lg, id, own)}${own && (anyP(lg, id) || {}).cb ? '<div class="small" style="margin-top:8px">✨ 제2의 전성기를 보내고 있다</div>' : ''}${more}${sc}`, potH(lg, id), recent(lg, id)); if (ok) mAct(GG().$modal); return ok;
  }
  Sct.bind({ market: lg => vMarket(lg), say, fc, potH: (lg, id) => potH(lg, id), pot: p => potOf(p), rep: lg => scOf(lg).rep, box: lg => scBox(lg), trust: lg => trust(lg), eye: lg => Math.max(...scOf(lg).L.map(scG)), card: id => (I().vault().cards || []).find(c => c.id === id) || null, joined: lg => { I().saveVault(I().vault()); uniq(lg); } });
  Itl.bind({ say, mood: (lg, id, n) => setMood(lg, id, n), team: (lg, id) => { if (lg.own.indexOf(id) >= 0) return lg.my; const t = lg.teams.find(x => x.roster.indexOf(id) >= 0 || (x.fr || []).indexOf(id) >= 0); return t ? t.id : ((lg.sv || []).find(e => e.id === id) || {}).t; } });
  const after = () => link(document.querySelector('.l-wrap'));
  function link(root) {   // 화면에 나온 선수 이름을 누를 수 있게
    const lg = load(); if (!root || !lg || !lg.G) return; mAct(root);   // 화면에 이미 있는 선수 단추는 진행 중에도 리그모드 것으로 바꾼다 (안 바꾸면 눌러도 반응이 없었다)
    if (lg.G.end || (R && R.on && !R.pause)) return;
    try { L.linkNames(root, lg.G.w); mAct(root); } catch (e) { console.error('이름 연결', e); }
  }
  // ---------- 누르기 ----------
  const val = id => { const e = document.getElementById(id); return e ? e.value : ''; };
  const avs = () => { const A = GG(); A.$modal.querySelectorAll('canvas.x-av').forEach(cv => A.drawAvatar(cv, +cv.dataset.av || 1, cv.dataset.color)); };
  function click(act, v, el, e) {
    const A = GG(), re = top => { A.render(); if (top) window.scrollTo(0, 0); }, lg = load();
    if (act === 'm-card') { const c = plList().find(q => plKey(q) === v); A.$modal.innerHTML = ''; if (!c) return; const e = fromCard(c); if (e) { X.msg = e; return re(true); } V.page = null; X.msg = ''; A.App.view = 'x-league'; X.mode = 'lg'; return re(true); }
    if (act === 'm-cl') { V.name = val('m-name'); V.club = v; return re(); }
    if (act === 'm-ach') { V.page = v || null; if (!lg) V.name = document.getElementById('m-name') ? val('m-name') : V.name; return re(true); }
    if (act === 'm-acw') { V.acw = v; return re(); }
    if (act === 'm-pl') { V.name = val('m-name'); const x = v && v !== V.lp ? plList().find(q => plKey(q) === v) : null; if (x) plPick(x); else { V.lp = null; V.name = ''; } return re(); }
    if (act === 'm-create') { const n = val('m-name').trim(); if (n.length < 2) { X.msg = '감독 이름을 두 글자 이상 적어 주세요'; V.name = n; return re(true); } dropOld(); const g = create(V.club, n, V.pv && V.pv.seed); V.pv = null; X.mode = 'lg'; ModesUI._st.lg = g; { const x = V.lp && plList().find(q => plKey(q) === V.lp); if (x) plStart(g, x); V.lp = null; } V.tab = 'home'; V.page = null; save(); return re(true); }
    if (!lg) return; const G = lg.G, done = top => { save(); re(top); };
    switch (act) {
      case 'm-run': start(); break;
      case 'm-live': start(null, { live: 1, one: G.set.sk || G.mode === 'auto' || (G.mode === 'date' && !(G.tgt > G.w.date)) }); break;
      case 'm-gs': if (v === 'off') G.set.sk = 1; else if (GS[v]) { G.set.sk = 0; G.set.gs = v; } done(); re(); if (el.closest('.sheet')) modeSheet(); break;
      case 'm-sk': G.set.sk = G.set.sk ? 0 : 1; done(); re(); break;
      case 'm-skip': start(null, { one: 1, skip: 1 }); break;
      case 'm-stop': if (R) { if (R.g) { clearTimeout(R.timer); R.timer = null; R.pause = 1; R.on = 0; V.tab = 'home'; V.page = null; save(true); re(true); } else R.halt = 1; } break;
      case 'm-cv': A.$modal.innerHTML = ''; V.page = 'cv'; V.cid = v; V.cv = null; V.clr = '1'; re(true); break;
      case 'm-cvt': V.cv = v; re(true); break;
      case 'm-clr': V.clr = v; re(); break;
      case 'm-clg': V.clg = v; re(); break;
      case 'm-mf': V.mf = v; re(); break;
      case 'm-ps': GG().$modal.innerHTML = ''; V.tab = 'kbo'; V.seg = 'ps'; V.page = null; re(true); break;
      case 'm-rank': V.tab = 'kbo'; V.seg = 'lg'; V.page = null; re(true); break;
      case 'm-unread': V.un = !V.un; re(); break;
      case 'm-spd': { const K = Object.keys(SPD); G.set.spd = K[(K.indexOf(G.set.spd) + 1) % K.length]; el.textContent = SPD[G.set.spd][0]; break; }
      case 'm-modes': modeSheet(); break;
      case 'm-close': if (el.classList.contains('overlay') && e.target.closest('.sheet')) break; A.$modal.innerHTML = ''; break;
      case 'm-mode': { if (v === 'date') { const d = val('m-tdate'); if (!(d > G.w.date)) break; G.tgt = d; } G.mode = v; A.$modal.innerHTML = ''; done(); if (!needs(lg).length && !(v === 'auto' && pendG(lg)) && !(R && R.g)) start(); break; }
      case 'm-itv': V.itv = v || null; V.itA = 0; re(true); break;
      case 'm-tab': if (v === 'scout' && V.page === 'art') { const m = G.w.mail.find(x => x.id === +V.art); if (m && m.fm) { V.sc = 'f'; const z = /^[XR]?(SP|A|B)/.exec(m.fm), q = fmGet(lg, m.fm); V.fmG = m.fg ? m.fg[0] : q ? q.g : (z || [])[1] || 'B'; V.fmP = m.fg ? m.fg[1] : ''; } } V.tab = v; V.itv = null; V.page = null; V.more = 0; X.lsub = null; re(true); break;
      case 'm-page': V.page = v || null; re(true); break;
      case 'm-cal': V.tab = 'kbo'; V.seg = 'cal'; V.page = null; re(true); break;
      case 'm-kbo': V.tab = 'kbo'; V.seg = v; V.itv = v === 'nat' && lg.G.nt && lg.G.nt.cur ? lg.G.nt.cur.y : null; V.page = null; re(true); break;
      case 'm-itl': { const y0 = window.scrollY; V.itA = !V.itA; re(); window.scrollTo(0, y0); break; }
      case 'm-hfix': { const L9 = M.hurtFix(lg); X.msg = L9.length ? `바꿨다: ${L9.map(([a, b, p]) => `${a} → ${b}(${p})`).join(', ')}` : '바꿀 선수가 없다'; done(); break; }
      case 'm-pt': ptSet(lg, el.dataset.id, v); done(); break;
      case 'm-srest': { const z = M.spPlan(lg, lg.my), y0 = window.scrollY; const m9 = needs(lg).find(m => m.mk === 'sr'); if (z && !(pendG(lg) || {}).on) { srSet(lg, z.base, v); if (m9) answer(lg, m9.id, v); } done(); re(); window.scrollTo(0, y0); break; }
      case 'm-srm': { const y0 = window.scrollY; if (v) lg.G.sr = v; else delete lg.G.sr; delete lg.G.srx; done(); re(); window.scrollTo(0, y0); break; }
      case 'm-indo': V.oi = V.oi === v ? null : v; re(); break;
      case 'm-ind': indSet(lg, el.dataset.id, el.dataset.k, v); done(); re(); break;
      case 'm-indx': if (!A.armed('m-indx', el, '한 번 더 누르면 모두 지운다')) break; lg.G.ind = {}; done(); re(); break;
      case 'm-seg': V[el.dataset.k] = v; if (el.dataset.k === 'osg') V.oi = null; if (el.dataset.k === 'seg') V.itv = null; re(); break;
      case 'm-hall': hallClick(lg, v); break;
      case 'm-need': { const m = needs(lg).sort((a, b) => a.id - b.id)[0]; if (m) { V.page = 'art'; V.art = m.id; m.read = true; } re(true); break; }
      case 'm-art': { const m = G.w.mail.find(x => x.id === +v); if (m) { hallStop(); m.read = true; V.page = 'art'; V.art = m.id; save(true); } re(true); break; }
      case 'm-asg': V.page = 'asg'; re(true); break;
      case 'm-ass': L.asSet(v); re(); break;
      case 'm-asr': { const k = el.dataset.k, y0 = window.scrollY, on = G.asr || (G.asr = []); if (k === 'open') { V.page = 'asr'; re(true); break; }
        if (k === 'ok') { const m = needs(lg).find(x => x.mk === 'asr'); if (!m || !on.length) break; m.done = 'pick'; m.ans = '직접 추천했다'; m.body += `\n\n— 내 추천: ${on.map(id => (who(lg, id) || {}).name).join(', ')} —\n${asPick(lg, on)}`; delete G.asr; V.page = 'art'; V.art = m.id; done(true); break; }
        const i = on.indexOf(v); if (i >= 0) on.splice(i, 1); else if (on.length < 3) on.push(v); done(); window.scrollTo(0, y0); break; }
      case 'm-scout': scSend(lg, v, el.dataset.k); X.msg = ''; save(true); sheet(v); break;
      case 'm-scch': { const S1 = scOf(lg), i = +v; if (S1.ch === lg.year || !S1.L[i] || S1.L[i].job || !GG().armed('m-scch-' + v, el, '한 번 더 누르면 교체')) break; S1.ch = lg.year; S1.L[i] = scNew(lg, i, lg.year); X.msg = `새 스카우트 ${S1.L[i].n}이(가) 왔다`; done(); break; }
      case 'm-ans': answer(lg, el.dataset.id, v); done(true); break;
      case 'm-readall': for (const m of G.w.mail) if (!m.need || m.done) m.read = true; done(); break;
      case 'm-more': V.more = 1; re(); break;

      case 'm-recs': V.page = 'recs'; re(true); break;
      case 'm-cark': V.cark = +v; re(); break;
      case 'm-opt': { G.set[el.dataset.k] = v; const m = el.dataset.k === 'lu' && v === 'auto' ? luNeed(lg) : null; if (m) answer(lg, m.id, 'auto'); done(); break; }
      case 'm-ext': xPop(lg, v); break;
      case 'm-xgo': xAsk(lg, v, el.dataset.k); A.$modal.innerHTML = ''; done(); break;
      case 'm-fa': faPop(lg, v); break;
      case 'm-fao': faAsk(lg, v, el.dataset.k); A.$modal.innerHTML = ''; done(); break;
      case 'm-req': {
        if (v === 'tr') {   // 자리 · 내보낼 선수를 함께 (2026-12-24 사용자 요청)
          const pos = val('m-pos'), S0 = [...new Set([val('m-sell'), val('m-sell2')].filter(Boolean))], y = reqWhy(lg, 'trade'); if (!pos && !S0.length) X.msg = '필요한 자리나 내보낼 선수를 먼저 고르자'; else if (y) X.msg = y;
          else { request(lg, 'trade', Object.assign({}, S0[0] ? { id: S0[0] } : {}, S0[1] ? { id2: S0[1] } : {}, pos ? { pos } : {})); X.msg = '구단에 요청했다. 며칠 뒤 답이 온다.'; } done(true); break;
        }
        const put = (k, o) => { const y = reqWhy(lg, k); if (y) X.msg = y; else { request(lg, k, o); X.msg = '구단에 요청했다. 며칠 뒤 답이 온다.'; } }, p = v === 'pos' ? val('m-pos') : v === 'sell' ? val('m-sell') : v === 'fo' ? val('m-fo') : val('m-dr'), p2 = v === 'sell' ? val('m-sell2') : '', fp = v === 'fo' ? val('m-fop') : ''; if (!p) break; if (fp && !((lg.players[p] || {}).aq ? FMP.A : FMP.B.concat(FMP.SP)).includes(fp)) { X.msg = `${lg.players[p].name} 자리에는 ${pko(fp)}를 부를 수 없다. ${lg.players[p].aq ? '아시아쿼터는 투수만' : '외국인은 선발투수와 타자만'} 찾을 수 있다`; done(true); break; }
        if (v === 'dr') { G.drPos = p; X.msg = `1라운드에서 ${pko(p)}를 뽑아 달라고 요청했다.`; } else put(v === 'fo' ? 'fo' : 'trade', v === 'pos' ? { pos: p } : Object.assign({ id: p }, p2 && p2 !== p ? { id2: p2 } : {}, fp ? { pos: fp } : {})); done(true); break; }
      case 'm-retask': { const p = who(lg, v); if (!p) break; if (!A.armed('m-ret-' + v, el, '한 번 더 누르면 제안한다')) break; A.$modal.innerHTML = ''; retAsk(lg, v); done(true); champ(lg); break; }
      case 'm-cp': { const k = el.dataset.k, y0 = window.scrollY; cpClick(lg, k, v); done(['open', 'ok'].indexOf(k) >= 0); if (['open', 'ok'].indexOf(k) < 0) window.scrollTo(0, y0); break; }
      case 'm-sv': {   // 군 입대 계획
        const k = el.dataset.k, y0 = window.scrollY, C = G.sm, r = Mil.click(lg, k, v, el.dataset.o); if (r === 'sheet') { save(); sheet(v); break; }
        if (r === 'open') V.page = 'sv'; else if (r === 'x') V.page = null; else if (r === 'ok') { const t = Mil.confirm(lg), m = G.w.mail.find(x => x.id === C.id); if (m && !m.done) { m.done = 'go'; m.ans = '계획 확정'; m.read = true; m.body += `\n\n— 확정한 계획\n${t}`; } V.page = 'art'; V.art = C.id; }
        done(!!r); if (!r) window.scrollTo(0, y0); break;
      }
      case 'm-am': {   // 스카우트 화면
        const k = el.dataset.k, y0 = window.scrollY, md = A.$modal; if (k === 'dr' || k === 'dev' || k === 'fav') { const m = k === 'fav' ? (Sct.fav(lg, v), '') : Sct.ask(lg, v, k), sy = (md.querySelector('.sheet') || {}).scrollTop || 0; save(); A.render(); window.scrollTo(0, y0); sheet(v); const s9 = md.querySelector('.sheet'); if (s9) { s9.scrollTop = m ? 0 : sy; if (m) s9.insertAdjacentHTML('afterbegin', `<div class="am-msg">${esc(m)}</div>`); } break; }
        if (k === 'tab') { V.sc = v; V.amT = ''; V.amN = 0; } else if (k === 'team') { V.amT = v; V.amN = 0; } else if (k === 'pos') { V.amP = v; V.amN = 0; } else if (k === 'last') V.amL = !V.amL; else if (k === 'all') V.amS = !V.amS; else if (k === 'more') V.amN = (V.amN || 30) + 30; re(); window.scrollTo(0, k === 'tab' ? 0 : y0); break;
      }
      case 'm-vq': {   // 보관함 선수 부르기
        const c = (I().vault().cards || []).find(x => x.id === v); if (!c) break; const k = el.dataset.k, y0 = window.scrollY; if (k === 'go' && !A.armed('m-vq-' + v + el.dataset.a, el, '한 번 더')) break; const r = Sct.vClick(lg, k, c, el.dataset.o, +el.dataset.a);
        if (r.msg) { A.$modal.innerHTML = ''; X.msg = r.msg; done(true); } else A.$modal.innerHTML = `<div class="overlay" data-act="m-close"><div class="sheet l-sheet">${Sct.vSheet(lg, c, r)}</div></div>`; break;
      }
      case 'm-fm': { const y0 = window.scrollY, r = fmClick(lg, el.dataset.k, v, el); done(); window.scrollTo(0, y0); if (r) A.$modal.innerHTML = `<div class="overlay" data-act="m-close"><div class="sheet l-sheet">${fmSheet(lg, v)}</div></div>`, avs(); break; }
      case 'm-fms': A.$modal.innerHTML = `<div class="overlay" data-act="m-close"><div class="sheet l-sheet">${fmSheet(lg, v)}</div></div>`; avs(); break;
      case 'm-card': I().cardSheet(v); break;
      case 'm-ctr': { const k = el.dataset.k, y0 = window.scrollY; ctrClick(lg, k, v, el.dataset.o); done(k !== 'set'); if (k === 'set') window.scrollTo(0, y0); break; }
      case 'm-honor': honor(lg, v, el.dataset.k); done(true); champ(lg); break;
      case 'm-join': move(lg, v); V.tab = 'home'; V.page = null; done(true); break;
      case 'm-finish': if (A.armed('m-fin', el, '한 번 더 누르면 감독 생활을 마친다')) { if (R) clearTimeout(R.timer); R = null; finish(lg); V.tab = 'rec'; V.page = null; X.msg = ''; done(true); champ(lg); } break;
      case 'm-reset': if (A.armed('m-reset', el, '한 번 더 누르면 지운다')) { const vv = I().vault(); M.resetLives(lg, vv); if (!G.end) { I().keepMgr(lg, vv); mgRecord(lg); } I().saveVault(vv); X.mode = 'lg'; ModesUI._st.lg = null; A.store.del('gg_mgr'); if (R) clearTimeout(R.timer); R = null; V.tab = 'home'; V.page = null; X.msg = ''; re(true); } break;
      default: if (/^m-l-/.test(act)) { const a = act.slice(2); if (a === 'l-pg-x') { V.page = null; return re(true); } if (a === 'l-pl') { if (!sheet(v) && isCard(v)) I().cardSheet(v); break; } if (a === 'l-pl-x') { if (e.target === el || el.tagName === 'BUTTON') L.psBack(); break; } if (a === 'l-cm') V.page = 'cm'; const y = Fans.click(G.w, a, v); re(y === true); if (typeof y === 'number') window.scrollTo(0, y); }
    }
  }
  document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el || !/^m-/.test(el.dataset.act)) return; click(el.dataset.act, el.dataset.v, el, e); });
  window.addEventListener('pagehide', () => { if (R) save(true); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && R && R.g) save(true); });
  setTimeout(() => { try { dropOld(); } catch (e) { console.error(e); } }, 0);
  return { mk: MKB, lifeUniq, rlAdd, fromCard, _ac: { ACH, acStat, acCheck, mgRecord, finish, acAll, acDone, mgRow, hsOf }, hofList, HOFS, _iv: { vowGame, vowSeason, fire, IVQ, ivAsk, ivOf, vowTxt, plList, plStart, plOf }, recent, starRow, view, save, sheet, after, link, eng: { cardOf, decide, half, jWrap, jBack, scoreBox, HL: Object.fromEntries(Object.entries(HL).filter(([k]) => k !== 'every')), SPD }, _t: { srAsk, mig126, foOut, recent, ptSet, ptRec, indTxt, indSet, scSend, scOf, potOf, asPool, toffDaily, monthEnd, injMail, dqP, cpAsk, cpEnd, cpGo, cpAuto, load, create, start, advance, tick, answer, needs, move, fire, roll, draft, request, tradeFind, tradeDo, foFind, foDo, retAsk, honor, legacy, openFa, faAsk, faInfo, faOdds, faPop, faBud, trOdds, trGo, trTalk, reqDaily, foPv: (...a) => L.foPv(...a), take, toWorld, fromWorld, weekly, moods, powRank, setGoal, beginGame, half, endGame, decide, story, dropOld, finish, V, CFG, R: () => R, setR: r => { R = r; } } };
})();
window.Mgr = Mgr;
