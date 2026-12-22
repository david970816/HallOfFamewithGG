// 골글 들고 명전으로 — 감독 리그모드 (2026-12-22)
//   나는 감독만 한다. 리그는 인생모드의 리그 부분(life.js의 Life.LG)과 같은 엔진(modes.js)으로 돌고, 화면도 인생모드 모양을 그대로 쓴다.
//   lg   = 리그 저장 (modes.js 형식, 저장 키 gg_mgr) · lg.G = 감독 모드 것 · lg.G.w = 소식·감독·FA·외국인 시장이 쓰는 '세상' (인생모드 st와 같은 꼴)
//   내 구단 선수: lg.own = 1군 + 퓨처스 전부, lg.farm = 그중 퓨처스 + 내려보낸 보관함 선수. 겨울 정리 때만 다른 구단과 같은 꼴(t.roster · t.fr)로 바꿨다가 되돌린다
const Mgr = (() => {
  const M = Modes, T = M._t, L = Life.LG, S = Sim, clamp = L.clamp, POS = M.POS_KO;
  const GG = () => window.GG, I = () => ModesUI._i, X = ModesUI._x;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const V = { tab: 'home', page: null, art: null, seg: 'lg', mf: 'all', pick: null };   // 화면 상태 (저장 안 함)
  let R = null;   // 지금 진행 중인 것 (저장 안 함)
  const MODES = { auto: ['자동 진행', '우리 경기 날마다 라인업 확정 메일이 오고 멈춘다. 트레이드 · 드래프트 · FA 같은 소식이나 답할 연락이 와도 멈춘다'], ser: ['시리즈 진행', '이번 시리즈가 끝날 때까지 저장해 둔 라인업으로 경기를 이어서 치른다'], date: ['날짜 지정 진행', '고른 날짜까지 저장해 둔 라인업으로 경기를 이어서 치른다'] };
  const HL = { many: ['자주', [4, 6, 10]], norm: ['보통', [2, 4, 8]], few: ['중요한 경기만', [0, 4, 8]], off: ['멈추지 않기', [0, 0, 0]] };
  const NWS = { all: ['소식마다', '이적 일정 · 트레이드 · 신인 드래프트 · FA · 감독 교체 · 시상식 · 스타 은퇴'], big: ['큰 소식만', '신인 드래프트 · 시상식 · 우리 구단 일'], off: ['멈추지 않기', '답할 연락이 올 때만'] };   // 자동 진행 중에 멈춰서 볼 소식 (사용자 요청)
  const HL_MIN = { many: 3, norm: 2, few: 1, off: 0 };   // 2026-12-23 (사용자 요청): 접전이 아니어도 한 경기에 한두 번은 장면이 나온다 (마지막 한 번은 주자가 있을 때만)
  const SPD = { slow: ['천천히', 400], norm: ['보통', 180], fast: ['빠르게', 12] };
  const GOAL = { champ: '한국시리즈 우승', ks: '한국시리즈 진출', ps: '가을야구 진출 (5위 안)', half: '승률 5할', low: '8위 안에 들기' }, GORD = ['low', 'half', 'ps', 'ks', 'champ'];
  const NEED = { C: 1, '1B': 1, '2B': 1, '3B': 1, SS: 1, LF: 1, CF: 1, RF: 1, DH: 1, SP: 5, RP: 6 }, PLIST = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH', 'SP', 'RP'];
  const CFG = { start: 2027, dead: '07-31', foDead: '08-15', fire: 8, warn: 20, endFire: 20, renew: 40, box: 12 };
  // ---------- 기본 도구 ----------
  const load = () => { const lg = I().league('lg'); if (!lg || !lg.G) return null; const w = lg.G.w; if (w.plg !== lg) Object.defineProperty(w, 'plg', { value: lg, enumerable: false, writable: true, configurable: true }); return lg; };
  const team = (lg, id) => lg.teams.find(t => t.id === id), tn = (lg, id) => (team(lg, id) || {}).name || id;
  const ov = p => p ? M.dispOvr(p.r, p.pos) : 0, rng = (lg, k) => L.rng(lg.G.w, k), isP = p => L.isP(p.pos), pk = p => p === 'CL' ? 'RP' : p, pko = p => POS[p] || p;
  const who = (lg, id) => M.lgPlayer(lg, id), isCard = id => String(id).indexOf('v:') === 0;
  const kage = p => isCard(p.id) ? p.age : L.kAge(p.age);   // 보관함 선수는 고른 나이 그대로
  const nm = p => `${p.name}(${pko(p.pos)}, OVR ${ov(p)})`;
  const say = (lg, m) => L.mail(lg.G.w, m, true);
  const halt = () => { if (R) R.halt = 1; };
  function ask(lg, m, k, opts, d) { const x = say(lg, Object.assign({ need: { kind: 'mg', opts } }, m)); x.due = null; x.mk = k; x.md = d || null; halt(); return x; }   // 답해야 진행되는 연락
  const needs = lg => lg.G.w.mail.filter(m => m.need && !m.done);
  const withLg = (lg, f) => { const w = lg.G.w; w.lg = lg; try { return f(w); } finally { delete w.lg; } };
  const trust = lg => lg.mgr ? lg.mgr.trust : 60;
  function addTrust(lg, n, why) { if (!n) return; if (!lg.mgr) M.mgrGoal(lg); const a = lg.mgr.trust; lg.mgr.trust = clamp(Math.round((a + n) * 10) / 10, 0, 100); if (why) { const T0 = lg.G.tlog || (lg.G.tlog = []); T0.unshift([lg.G.w.date, n, why]); if (T0.length > 15) T0.length = 15; } }
  function save(quiet) {
    const lg = load(); if (!lg) return; const c = lg.cur, B = Object.keys(c.myBox || {}); jSync(lg);
    if (B.length > CFG.box) for (const id of (c.myGames || []).slice(0, -CFG.box)) delete c.myBox[id];   // 박스스코어는 최근 경기만 (지난 경기는 설명으로 남는다)
    if (lg.G.w.mail.length > 300) lg.G.w.mail = lg.G.w.mail.filter((m, i) => i < 300 || (m.need && !m.done));
    if (!GG().store.set('gg_mgr', lg)) { if (c.news) c.news = c.news.slice(-30); lg.G.w.mail = lg.G.w.mail.slice(0, 60); c.myBox = {}; if (!GG().store.set('gg_mgr', lg) && !quiet) X.msg = '저장 공간이 부족해 저장하지 못했다. 다른 모드의 저장을 정리해 보자.'; }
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
  // ---------- 새 리그 ----------
  function create(tid, name, sd) {
    const seed = sd || (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0, { teams, players } = L.kboRost(seed), y = CFG.start;
    const w = { v: 1, seed, phase: 'hs', date: L.ymd(y, 1, 5), mail: [], cand: [], mailSeq: 0, watch: [], rel: {}, hist: [], ph: {}, log: [], me: { id: 'MG', name: name, pos: 'DH', age: 40, r: {}, prof0: {} }, wk: null, lid: seed + '-m' };
    w.wk = L.weekKey(w.date);
    const lg = { v: 1, mode: 'league', seed, my: tid, club: null, year: y, season: 1, teams, players, cards: {}, lineup: null, lineups: {}, hist: [], cardRec: {}, ageV: 1, capV: 1, realV: 1, aiV: 2, fnV: 1, fillV: 7, life: true, brk: 1, noInj: 1 };
    lg.G = { v: 1, rv: SAVE_V, w, name, y0: y, until: y + 2, set: { hl: 'norm', spd: 'norm', nw: 'all' }, mode: 'auto', tgt: null, rec: [], req: [], mor: {}, prom: [], fired: 0, clubs: {}, path: [[tid, y]] };
    Object.defineProperty(w, 'plg', { value: lg, enumerable: false, writable: true, configurable: true });
    for (const t of teams) { lg.lineups[t.id] = M.autoLineup(t.roster.map(id => players[id])); for (const id of t.roster) if (players[id].age == null) players[id].age = T.aiAge0(id, players[id], y); }
    L.frInit(w, lg, true); T.startLeagueSeason(lg); lg.cur.pre = 2; L.plgMg(w, lg, L.mgInit);
    take(lg, tid); setGoal(lg);
    say(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: `🧢 ${name} 감독님, ${lg.club.name}에 오신 것을 환영합니다`, body: `계약 기간은 ${lg.G.until}년까지입니다.\n\n선수 계약과 영입은 구단이 맡습니다. 필요한 선수가 있으면 [구단]에서 요청해 주세요. 구단이 후보를 찾아 오면 감독님이 고르시면 됩니다.\n\n보관함 선수는 해마다 1월부터 개막 전까지, 한 해 겨울에 2명씩 모두 5명까지 합류할 수 있습니다. [선수단] 맨 아래에서 나이를 골라 넣어 주세요.` });
    goalMail(lg);
    return lg;
  }
  // 구단을 맡는다: 1군·퓨처스를 내 명단으로
  function take(lg, tid) {
    const t = team(lg, tid), w = lg.G.w, down = new Set((lg.farm || []).filter(isCard)), d = w.mg && w.mg.team[tid];
    lg.my = tid; lg.club = { name: t.name, emblem: '⚾', color: t.color, from: t.name }; lg.own = t.roster.concat(t.fr || []); lg.farm = (t.fr || []).concat([...down]); delete t.fr; for (const x of lg.teams) delete x.mine; t.mine = true;
    if (d) { const m = w.mg.list[d.m]; if (m) { m.team = null; m.until = null; if (w.mg.free.indexOf(m.id) < 0) w.mg.free.push(m.id); } delete w.mg.team[tid]; }
    const C = lg.G.clubs[tid] || {}; lg.legends = C.legends || []; lg.retired = C.retired || []; lg.clubRec = C.clubRec || { car: {}, best: [] }; lg.fame = C.fame || [];
    T.syncMyRoster(lg); lg.lineup = M.myAutoLineup(M.myPool(lg), M.bpN(lg)); lg.G.mor = {};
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
    for (const k in NEED) for (let g = 0; g < 8; g++) {
      const n = M.myPool(lg).filter(p => pk(p.pos) === k).length; if (n >= (k === 'DH' ? 0 : NEED[k])) break;
      const x = (lg.farm || []).filter(id => who(lg, id) && pk(who(lg, id).pos) === k).sort((a, b) => ov(who(lg, b)) - ov(who(lg, a)))[0]; if (!x) break; lg.farm = lg.farm.filter(id => id !== x);
    }
  }
  function fixOwn(lg) {   // FA·트레이드로 t.roster가 바뀐 뒤
    const t = team(lg, lg.my), P = lg.players; lg.own = t.roster.filter(id => P[id]); lg.farm = (lg.farm || []).filter(id => lg.cards[id] || lg.own.indexOf(id) >= 0); T.syncMyRoster(lg); needMin(lg); M.fillEmpty(lg);
  }
  function lrFix(lg) {   // 롱릴리프는 남는 투수로 다시 채운다 (선발·불펜에 든 투수가 롱릴리프에도 남아 진행이 막히던 문제)
    const u = lg.lineup; if (!u) return; const s = new Set([].concat(u.sp || [], [u.CL, u.CL2], u.SU || [], u.MR || []).filter(Boolean)), n = (u.LR || []).filter(id => !s.has(id)); if (n.length !== (u.LR || []).length) u.LR = M.benchPitchers(M.myPool(lg), u);
  }
  function slotIn(lg, ids) {   // 새로 온 선수가 지금 그 자리 선수보다 나으면 라인업에 바로 넣는다
    const u = lg.lineup, o = id => id ? ov(who(lg, id)) : 0; for (const id of ids) {
      const p = lg.players[id]; if (!p || luIds(lg).has(id)) continue; let A = null, i = -1;
      if (!isP(p)) { const b = u.bat.find(x => x.slot === p.pos); if (b && o(b.id) < ov(p)) b.id = id; continue; }
      A = pk(p.pos) === 'SP' ? u.sp : u.MR || []; const n = pk(p.pos) === 'SP' ? Math.min(5, A.length) : A.length; for (let k = 0; k < n; k++) if (i < 0 || o(A[k]) < o(A[i])) i = k; if (i >= 0 && o(A[i]) < ov(p)) A[i] = id;
    }
    M.fillEmpty(lg); lrFix(lg);
  }
  function trimRec(lg) {   // 새해: 떠난 지 오래된 선수의 기록은 지운다 (저장 크기)
    const w = lg.G.w, P = lg.players, K = new Set(lg.own.concat(Object.keys(lg.cards), (lg.retired || []).map(e => e.id), (lg.legends || []).map(e => e.id), (lg.fame || []).map(e => e.id))); for (const k in lg.G.clubs) { const C = lg.G.clubs[k]; for (const L0 of [C.retired, C.legends, C.fame]) for (const e of L0 || []) K.add(e.id); if (C.clubRec) for (const b of C.clubRec.best || []) K.add(b.id); }
    const in1 = new Set(); for (const t of lg.teams) for (const id of t.roster.concat(t.fr || [])) in1.add(id);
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
          M.playPostGame(lg); withLg(lg, s => L.psNews(s)); if (c.phase === 'done') { L.plgNews(w, lg, 'ks'); halt(); }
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
    const w = lg.G.w; L.plgNews(w, lg, 'reg'); M.leaguePostInit(lg); const s = M.leagueStandings(lg).find(x => x.id === lg.my), inn = s.rank <= 5;
    if (s.rank === 1) lg.G.champ = { t: '정규시즌 우승!', sub: `${lg.year}년 · ${lg.club.name}`, msg: `${lg.G.name} 감독과 선수들이 정규시즌 1위 트로피를 들어 올렸다!` };
    say(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: inn ? `🍂 ${s.rank}위로 가을야구 진출!` : `정규시즌 ${s.rank}위로 마감`, body: `${s.w}승 ${s.l}패${s.t ? ` ${s.t}무` : ''}\n\n${inn ? '가을야구는 승부처가 더 자주 나옵니다. 투수 운용에 신경 써 주세요.' : '올해 가을야구에는 나가지 못했습니다. 남은 포스트시즌은 다른 구단끼리 치릅니다.'}` }); halt();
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
  const cpOk = (lg, k, q) => { const F = new Set(lg.farm || []); return cpAll(lg).filter(p => k === 'fall' ? !p.foreign && p.age <= CP.fall.age : k === 'elite' ? !p.foreign && (!q || isP(p) === (CPP[q][1] === 'P')) : F.has(p.id) && !p.foreign); };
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
    const op = k === 'spring' ? `\n\n개막은 ${L.mdTxt(L.gdYmd(lg, y, 0))}입니다. 보관함 선수도 개막 전까지만 합류할 수 있습니다.` : '';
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
      if (C.k === 'elite') { if (luck < 0.18) { g *= 1.8; tag = 'big'; } else if (luck > 0.8) { g *= 0.15; tag = 'bad'; } } else if (C.k === 'spring') { g *= CPL[C.lv][1]; if (C.lv === 'high' && luck < 0.12) { g = -1.2; tag = 'tired'; } }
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
  const cpCard = lg => { const C = lg.G.cp; return !C || C.st !== 'on' ? '' : `<div class="panel small">${CP[C.k].ic} <b>${CP[C.k].n}</b> 진행 중 · ${C.k === 'spring' ? `1군 전원 + 퓨처스 ${cpNum(C)}명` : `${cpNum(C)}명`} · ${L.mdTxt(C.end)}에 결과 보고</div>`; };
  function daily(lg) {
    const G = lg.G, w = G.w, c = lg.cur, md = w.date.slice(5), y = lg.year, my0 = lg.my;
    week(lg); cpDaily(lg, md); L.mailOld(w);
    if (md === '09-17') draft(lg);
    reqDaily(lg); mktMail(lg, md); trDue(lg);
    if (c.phase === 'reg' && c.day > 0) L.plgMg(w, lg, s => { const ph = s.phase; s.phase = 'pro'; try { L.foDaily(s, my0); } finally { s.phase = ph; } });
    for (const r of lg.G.req) if (r.k === 'trade' && r.rm && r.rm <= w.date) { delete r.rm; if (r.id) trRm(lg, 'trsell', lg.my, lg.my, r.id); else L.rmMail(w, 'trme', { A: tn(lg, lg.my), P: pko(r.pos) }); }
    if (c.phase === 'done' && c.mgEnd && ['10-20', '11-18', '11-26', '12-05', '12-15'].indexOf(md) >= 0) { if (w.ait) w.ait.n = Math.min(w.ait.n, 3); trPlan(lg, true); }

    if (c.phase === 'reg' && c.day === 0 && w.date === L.addDays(L.gdYmd(lg, y, 0), -1)) { say(lg, { cat: '구단', from: '수석코치', title: '⚾ 내일이 개막입니다', body: `개막 상대: ${tn(lg, (M.nextOpp(lg) || {}).opp)}\n라인업을 마지막으로 확인해 주세요. 개막하면 보관함 선수는 다음 겨울까지 못 들어옵니다.` }); halt(); }
    if (c.phase !== 'done') return;
    if (!c.mgEnd) { c.mgEnd = 1; seasonEnd(lg); if (!G.out) mktNote(lg, '🔔 트레이드 시장이 열렸습니다', `포스트시즌이 끝나 오늘부터 내년 7월 31일까지 구단끼리 선수를 바꿀 수 있습니다.\n\n■ 앞으로 일정\n· 11월 8일 FA 시장 개장\n· 1월 외국인 선수 교체 시작\n\n보강하고 싶은 자리가 있으면 [구단]에서 요청해 주세요.`, 1); return; }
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
  }
  // ---------- 이적 일정 소식 (2026-12-23 사용자 요청): 열릴 때 · 마감 일주일 전 · 마감. go = 자동 진행을 멈추고 보여 줄 소식 ----------
  function mktNote(lg, title, body, go) { const m = say(lg, { cat: '구단', from: '운영팀', title, body }); if (!go) return; m.go = 'club'; if (R && R.mode === 'auto' && (lg.G.set.nw || 'all') === 'all') { m.mg1 = 1; halt(); } }
  function mktMail(lg, md) {
    if (lg.cur.phase !== 'reg' || lg.G.out || lg.G.end) return;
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
  const faOpenIds = lg => { const A = lg.G.w.lfa; return new Set(A && A.y === String(lg.year) ? (A.q || []).map(e => e.id) : []); };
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
      const aw = H.k === 'aw'; if (aw && !V.hq) { if (V.hn >= H.rows.length) { hallDone(lg); save(true); hallPaint(lg); return; } V.hq = 1; HL_T.t = setTimeout(step, H.rows[V.hn][0] ? 750 : 1900); hallPaint(lg); return; }
      V.hq = 0; V.hn = Math.min(H.rows.length, V.hn + 1); const r = H.rows[V.hn - 1], mine = r && r[aw ? 5 : 2] === lg.my; if (aw && mine && !r[0]) { V.hb = 1; hallPaint(lg); return; }   // 우리 선수가 신인왕·투수상·MVP: 큰 화면으로 축하하고, 누르면 이어진다 if (V.hn >= H.rows.length && !aw) { hallDone(lg); save(true); } else HL_T.t = setTimeout(step, aw ? (!r[0] ? 2400 : mine ? 1900 : 1100) : mine ? 1700 : 350); hallPaint(lg);
    };
    HL_T.t = setTimeout(step, 700);
  }
  function hallPaint(lg) {   // 화면을 통째로 다시 그리지 않는다 (스크롤이 튀지 않게)
    const a = document.getElementById('m-hall'); if (!a) { GG().render(); return; } const b0 = a.querySelector('.l-drlist'), bot = !b0 || b0.scrollHeight - b0.scrollTop - b0.clientHeight < 40, top = b0 ? b0.scrollTop : 0; a.innerHTML = fixTxt(hallBody(lg)); link(a); const b = a.querySelector('.l-drlist'); if (b) b.scrollTop = bot ? b.scrollHeight : top;
  }
  function hallBody(lg) {
    const H = lg.G.hall, aw = H.k === 'aw', A = H.rows, n = Math.min(A.length, V.hn || 0), done = n >= A.length && !V.hq, nx = A[n], q = aw && V.hq ? nx : null, r = n ? A[n - 1] : null, tc = id => (team(lg, id) || {}).color || '#3d4a5c', px = (k, c, col) => window.Life && Life.px ? Life.px(k, c, col) : '', nth = x => (x[1] - 1) % lg.teams.length + 1, mine = A.slice(0, n).filter(x => x[aw ? 5 : 2] === lg.my);
    const row = x => aw ? `<div class="l-awc-row${x[5] === lg.my ? ' me' : ''}${x[0] ? '' : ' big'}"><span class="cat">${esc(x[0] ? `${x[0]} · ${x[1]}` : x[1])}</span><b>${esc(x[2])}</b><span class="tiny muted">${esc(x[3])}</span><span class="small">${esc(x[4] || '')}</span></div>` : `<div class="l-draft-row${x[2] === lg.my ? ' me' : ''}"><span class="pk">${x[0]}R ${x[1]}</span><span class="tm">${esc(tn(lg, x[2]))}</span><span>${esc(x[4])} <span class="tiny muted">${esc(pko(x[5]))} · OVR ${x[6]}</span></span></div>`;
    const card = q ? `<div class="l-drcard l-awq" style="--tc:#6b4a12"><div class="no">${esc(q[0] || '오늘의 주인공')}</div><div class="nm">${esc(q[1])}</div><div class="sc">수상자는…</div></div>` : !r ? `<div class="l-drcard" style="--tc:${aw ? '#6b4a12' : '#1f3a68'}"><div class="nm">잠시 뒤 시작합니다</div><div class="sc">${aw ? '타이틀 · 골든글러브 · 신인왕 · 투수상 · MVP' : `${lg.teams.length}개 구단 · ${A[A.length - 1][0]}라운드`}</div></div>`
      : aw ? `<div class="l-drcard l-whoosh${r[0] ? '' : ' gold'}" style="--tc:${tc(r[5])}"><div class="no">🏆 ${esc(r[0] ? `${r[0]} ${r[1]}` : r[1])}</div><div class="nm">${esc(r[2])}</div><div class="tm">${esc(r[3])}</div><div class="sc">${esc(r[4] || '')}</div></div>` : `<div class="l-drcard l-whoosh" style="--tc:${tc(r[2])}"><div class="no">${r[0]}라운드 ${nth(r)}번 <span>전체 ${r[1]}순위</span></div><div class="tm">${esc(tn(lg, r[2]))}</div><div class="nm">${esc(r[4])}</div><div class="sc">${esc(pko(r[5]))} · OVR ${r[6]}</div></div>`;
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
    const pen = [A.cl ? `마무리 ${A.cl.name}` : '', A.pen.length ? `불펜 ${A.pen.slice(0, 5).map(x => x.name).join(', ')}` : ''].filter(Boolean).join(' · ');
    return { lk: `lu|${d}|${m[2]}`, nt, vs, date: d, cat: '구단', from: '수석코치', title: `📋 ${nt} 라인업 — ${vs}`,
      body: `■ 상대: ${tn(lg, op)} (${s.w + s.l ? `${s.rank}위 ${wl(s)}` : '시즌 첫 경기'}) · ${m[1] === lg.my ? '홈' : '원정'}\n\n■ 선발 타순\n${A.bat.map((x, i) => `${i + 1}. ${x.name} · ${pko(x.slot)}`).join('\n')}\n\n■ 선발 투수: ${(A.sp[A.next] || {}).name || '-'}\n■ 상대 선발: ${(B.sp[B.next] || {}).name || '-'}${pen ? `\n\n■ ${pen}` : ''}` };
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
  const jSync = lg => { const J = R && R.g && R.g.J; if (J && lg.G.J === J) Object.assign(J, { hn: R.n, hm: R.m, rk: R.key, off: R.off ? 1 : 0, mode: R.one ? 'auto' : R.mode, tgt: R.tgt }); };
  const jSave = () => { if (!jT) jT = setTimeout(() => { jT = null; if (R && R.g) save(true); }, 300); };
  function jWrap(g, J, sv) {   // sv: 랭킹전은 저장하는 곳이 다르다
    const v = g.v, C = v.ctl.cmds, it = g.it, ap = v.apply; let last = null; g.J = J; g.it0 = it; g.ap0 = ap;
    C.push = c => { J.ev.push([J.n, 'c', Object.assign({}, c, c.p ? { p: c.p.id } : {})]); return Array.prototype.push.call(C, c); };
    v.apply = () => { J.ev.push([J.n, 'a']); return ap(); };
    g.it = { next() { const x = Life.pjCur(); if (x) { if (x.pp !== last) { last = x.pp; J.pid = (J.pid || 0) + 1; } J.ev.push([J.n, 'p', J.pid, cp(x.pp), x.key]); (sv || jSave)(); } J.n++; return it.next(); } };
    return pp => { last = pp; };
  }
  function jBack(lg, g, J) {   // 적어 둔 대로 되돌린다 → 고르던 공이 있으면 그 자리
    const v = g.v, C = v.ctl.cmds, B = {}, P = Array.prototype.push, S0 = v.mine >= 0 ? v.sides[v.mine] : null, pen = S0 ? [].concat(S0.pen.SU || [], S0.pen.MR || [], S0.pen.LR || [], S0.pen.CL || []) : []; let pp = null, id = 0, arm = 2;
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
    L.frWeek(w, lg, w.date); L.plgMg(w, lg, L.mgWeek); trPlan(lg);
    const s = M.leagueStandings(lg).find(x => x.id === lg.my), g = s.w + s.l;
    if (g >= 24) { const tgt = { champ: 0.6, ks: 0.56, ps: 0.505, half: 0.48, low: 0.4 }[c.goal || 'ps'], x = s.w / g - tgt; addTrust(lg, x > 0.06 ? 1.2 : x > 0 ? 0.5 : x > -0.05 ? -0.3 : x > -0.12 ? -0.9 : c.goal === 'low' ? -1.2 : -1.9); }
    const tr = trust(lg);
    if (c.day >= 60 && tr <= CFG.fire) { fire(lg, '성적 부진'); return; }
    if (tr <= CFG.warn && c.warn !== 1) { c.warn = 1; say(lg, { cat: '구단', from: `${lg.club.name} 구단주`, title: '⚠ 이대로면 감독 자리를 지키기 어렵습니다', body: `신뢰도가 ${Math.round(tr)}까지 떨어졌습니다. 성적이 나아지지 않으면 시즌 중에도 감독을 바꿀 수 있습니다.` }); halt(); }
    moods(lg);
  }
  // ---------- 선수 기분과 불만 ----------
  const mood = (lg, id) => lg.G.mor[id] == null ? 60 : lg.G.mor[id];
  const setMood = (lg, id, n) => { lg.G.mor[id] = clamp(Math.round(mood(lg, id) + n), 0, 100); };
  function luIds(lg) { const u = lg.lineup; return new Set([].concat(u.bat.map(b => b.id), u.sp.slice(0, 5), [u.CL], u.SU || [], u.MR || []).filter(Boolean)); }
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
  // ---------- 경기 ----------
  const impOf = lg => { const c = lg.cur; if (c.phase === 'post') return 2; if (c.day === 0) return 1; const A = M.leagueStandings(lg), me = A.find(s => s.id === lg.my); if (c.day >= 100) { const g = k => A[k] ? Math.abs((A[k].w - A[k].l - me.w + me.l) / 2) : 99; if (g(0) <= 4 || g(4) <= 3.5) return 1; } let n = 0; for (const x of (lg.G.rec || []).slice(-5)) if (x.s[0] < x.s[1]) n++; return n >= 5 ? 1 : 0; };
  function beginGame(lg) {
    const c = lg.cur, G = lg.G, m = myG(lg), rot = c.rot || (c.rot = {}), post = c.phase === 'post', imp = impOf(lg), lu0 = lg.lineup; let J = m && G.J && G.J.id === m[2] && G.J.n > 0 ? G.J : null, g;
    if (J) { Object.assign(rot, J.rot); lg.lineup = cp(J.lu); } else J = G.J = m ? { id: m[2], n: 0, ev: [], rot: { [m[0]]: rot[m[0]] || 0, [m[1]]: rot[m[1]] || 0 }, lu: cp(lg.lineup), imp } : null;
    try { g = post ? M.watchPost(lg) : M.watchDay(lg); } finally { if (lg.lineup !== lu0) lg.lineup = lu0; }
    if (!g) { G.J = null; return false; } g.v.ctl.auto = true; const setPP = jWrap(g, J);
    R.g = g; R.key = -1; R.n = 0; R.m = 0; R.imp = J.imp == null ? imp : J.imp; R.off = false; R.did = []; R.hot = 0; R.pp = null; R.d = post ? G.w.date : gameDate(lg);
    if (J.n > 0) {
      R.pp = jBack(lg, g, J); setPP(R.pp); const v = g.v, H = J.hot; R.n = J.hn || 0; R.m = J.hm || 0; R.off = !!J.off; if (R.one && J.mode && J.mode !== 'auto') { R.one = 0; R.mode = J.mode; R.tgt = J.tgt; }
      if (H) { const e = v.log.slice(H.at).find(x => x.pa); if (e || v.done || v.log.slice(H.at).some(x => x.kind === 'inn')) { if (e) R.did.push(e); J.hot = null; } else { R.hot = 1; R.dn = H.d; } } else R.key = J.rk == null ? -1 : J.rk;
    }
    return true;
  }
  // 승부처인가: 경기가 중요할수록 일찍부터, 더 자주
  function decide(lg, v, R0, hl) {   // R0 · hl: 랭킹전에서 쓸 때 (진행 상태 · 멈추기 설정)
    const R = R0 || Mgr._t.R(); hl = hl || lg.G.set.hl; const my = v.mine, max = HL[hl][1][R.imp]; if (R.off || !max || v.done || v.outs >= 3 || my < 0) return null; const bx = v.batter(); if (!bx) return null;
    const inn = v.inn, diff = v.score[my] - v.score[1 - my], gap = Math.abs(diff), b = v.base, risp = !!(b[1] || b[2]), on = risp || !!b[0], imp = R.imp, late = max - R.n <= 1;
    const hot = late ? (inn >= 8 && gap <= 1 && risp) || (inn >= 9 && gap <= 1 && on) : imp === 2 ? (risp && inn >= 4 && gap <= 3) || (on && inn >= 7 && gap <= 2) || (inn >= 9 && gap <= 1) : imp === 1 ? (risp && inn >= 6 && gap <= 2) || (on && inn >= 8 && gap <= 2) : (risp && inn >= 7 && gap <= 2) || (on && inn >= 9 && gap <= 1);
    if (hot && R.n < max) R.n++;
    else {   // 이 회까지 장면이 모자라면 문턱을 낮춘다. 승부처 횟수(R.n)에는 넣지 않아 나중에 오는 진짜 승부처를 막지 않는다
      const k = R.n + R.m, need = HL_MIN[hl], lastOne = k + 1 >= need && need > 1; if (k >= need) return null;
      const at = lastOne ? 7 : 4 + k; if (!((inn >= at && risp && gap <= 4) || (inn >= at + 1 && on) || (!lastOne && inn >= at + 2))) return null; R.m++;
    }
    return { off: v.half === my, lvl: imp === 2 ? 2 : 0, sit: `${inn}회${v.half ? '말' : '초'} ${v.outs}사 ${on ? [b[0] && '1', b[1] && '2', b[2] && '3'].filter(Boolean).join('·') + '루' : '주자 없음'} · ${diff > 0 ? `${diff}점 앞섬` : diff < 0 ? `${-diff}점 뒤짐` : '동점'}` };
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
    let mark = at; R.hot = 0; R.pp = null; if (!J.hot) J.hot = { d: R.dn, at };
    ModesUI.mgOpen({ g, lg, d: R.dn,
      next(w) { own(w, mark); mark = g.v.log.length; const k = g.v.log.length; R.key = k; const d = decide(lg, g.v); J.hot = d ? { d, at: k } : null; jSave(); return d; },
      off() { R.off = true; },
      hold(w) { R.w = w; R.pause = 1; R.on = 0; GG().App.view = 'x-league'; X.mode = 'lg'; V.tab = 'home'; V.page = null; save(true); GG().render(); window.scrollTo(0, 0); },   // 경기 도중 나가기
      fin(w) { ModesUI.mgFin(w); if (g.v.log.length > mark) own(null, mark); },
      back(box) {
        if (g.v.log.length > mark) own(null, mark); J.hot = null; GG().App.view = 'x-league'; X.mode = 'lg'; if (g.v.done) endGame(lg);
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
  function endGame(lg) {
    const g = R.g, w = lg.G.w, c = lg.cur, post = c.phase === 'post', i0 = post ? c.post.idx : 0, date = R.d; w.date = date > w.date ? date : w.date;
    g.finish(); const box = g.v.box, me = box.a === lg.my ? 0 : 1, x = { d: date, id: g.id, o: me ? box.a : box.h, h: me, s: [box.sc[me], box.sc[1 - me]], t: story(lg, box, g.v.log) };
    if (g.title) x.p = g.title; if (R.did.length) x.k = R.did.slice(0, 6).map(e => `${e.inn}회 ${(who(lg, e.half === me ? e.pa.b : e.pa.p) || {}).name || ''}: ${e.half === me ? A_KO[e.pa.a] || e.pa.a : `상대 ${A_KO[e.pa.a] || e.pa.a}`}${e.pa.sc && e.pa.sc.length ? ` (${e.pa.sc.length}점)` : ''}`);
    lg.G.rec.push(x); R.L.unshift(x); R.g = null; R.w = null; R.hot = 0; lg.G.J = null; R.cnt = (R.cnt || 0) + 1; if (R.one) halt(); grMail(lg, x, post, box); teamNews(lg);
    if (!post) {
      L.plgMg(w, lg, L.mgDay); if (c.day === L.bkDay(lg)) { L.plgNews(w, lg, 'half'); if (R.mode === 'auto') halt(); }
      if (R.mode === 'ser' && (c.phase !== 'reg' || (M.nextOpp(lg) || {}).opp !== x.o)) halt();
    } else {
      const r = c.post.rounds[i0]; if (c.phase === 'done') { L.plgNews(w, lg, 'ks'); halt(); } else if (r.winner && (r.winner !== lg.my || R.mode === 'ser')) halt();
      if (c.phase === 'done' && c.champion === lg.my) lg.G.champ = { t: '한국시리즈 우승!', sub: `${lg.year}년 · ${lg.club.name}`, msg: `${lg.G.name} 감독이 선수들과 함께 우승컵을 번쩍 들어 올렸다!` };
    }
    if (R.cnt % 12 === 0) save(true);
  }
  // ---------- 진행 ----------
  const mustNx = lg => lg.G.w.mail.filter(m => m.mg1 && !m.read && !m.spoil).sort((a, b) => a.id - b.id)[0] || null;   // 아직 안 본 큰 소식 (오래된 것부터)
  // o.one: 오늘 경기 하나만 · o.skip: 그 경기를 화면 없이 끝까지
  function start(mode, o) {
    const lg = load(); if (!lg) return; o = o || {}; if (R && R.lg !== lg) { clearTimeout(R.timer); R = null; } if (R && R.on && !R.pause) return;
    if (lg.G.set.sk) { const q = luNeed(lg); if (q) answer(lg, q.id, 'ok'); if (R && R.g) o = Object.assign({}, o, { skip: 1 }); }   // 경기도 스킵 (사용자 요청): 저장해 둔 라인업으로 바로
    const ln = luNeed(lg); if (ln && !(R && R.g)) { if (R) R = null; V.tab = 'home'; V.page = 'art'; V.art = ln.id; ln.read = true; GG().render(); window.scrollTo(0, 0); return; }   // 라인업 확정부터
    if (R && R.g) {   // 하던 경기 이어서 (승부처 화면에서 나갔으면 그 화면부터)
      const w = R.w; R.w = null; R.pause = 0; R.on = 1; R.halt = 0; V.page = null; if (o.skip) { if (w) w.mg.fin(w); R.one = 1; R.skip = 1; endGame(lg); stop(); return; }
      if (w) { ModesUI.mgResume(w); return; } GG().render(); window.scrollTo(0, 0); go(); return;
    }
    lrFix(lg); const er = M.checkLineup ? I().lineupErrs(lg) : []; if (er.length && ['reg', 'post'].indexOf(lg.cur.phase) >= 0) { X.msg = er[0]; V.tab = 'lu'; V.page = null; GG().render(); return; }
    if (!o.one) { const m = mustNx(lg); if (m) { V.tab = 'home'; V.page = 'art'; V.art = m.id; m.read = true; save(true); GG().render(); window.scrollTo(0, 0); return; } }
    R = { on: 1, lg, mode: mode || lg.G.mode, one: o.one ? 1 : 0, skip: o.skip ? 1 : 0, ov: 1, tgt: lg.G.tgt, L: [], halt: 0, g: null, seq: lg.G.w.mailSeq, d0: lg.G.w.date, t0: Date.now(), nid: lg.G.w.mailSeq }; if (R.mode === 'date' && !R.one && !(R.tgt > lg.G.w.date)) { R = null; modeSheet(); return; }
    hallDone(lg); hallStop(); V.page = null; GG().render(); window.scrollTo(0, 0); L.loading(true, lg.G.w.date); go(80);
  }
  const go = ms => { if (R && !R.timer) R.timer = setTimeout(tick, ms || 10); };
  function tick() {
    if (!R) return; R.timer = null; const lg = load(); if (!lg || lg !== R.lg || GG().App.view !== 'x-league') { L.loading(false); if (R.g && lg === R.lg) { R.pause = 1; R.on = 0; save(true); } else if (lg === R.lg) stop(true); else R = null; return; }
    if (R.pause) { R.on = 0; save(true); GG().render(); return; }
    const sk = !!lg.G.set.sk;
    try {
      if (!R.g) {   // 날짜를 조금씩 넘기며 로딩 화면의 날짜를 바꾼다. 금방 끝나도 로딩 화면은 잠깐 보여 준다
        let ok = false; if (!R.pd) {
          const r = R.halt ? 'stop' : advance(lg, 3); if (r === 'more') { if (R.ov) L.loading(true, lg.G.w.date); else paint(lg); R.timer = setTimeout(tick, 0); return; }
          if (r === 'game') { luMail(lg, R.mode === 'auto' && !R.one && !sk); if (R.one || sk || R.mode !== 'auto') ok = beginGame(lg); }   // 자동 진행은 경기 날에 멈춘다 (인생모드처럼 [경기 시작] · [경기 스킵])
          if (!ok) R.pd = 1;
        }
        if (!ok) { const left = 650 - (Date.now() - (R.t0 || 0)); if (left > 0 && (!R.cnt || sk)) { R.t0 = 0; if (R.ov) L.loading(true, lg.G.w.date); else paint(lg); R.timer = setTimeout(tick, left); return; } stop(); return; }
        if (R.skip) { endGame(lg); stop(); return; }
        if (sk) { endGame(lg); if (R.mode === 'auto') halt(); if (R.ov) L.loading(true, lg.G.w.date); R.timer = setTimeout(tick, 0); return; }   // 경기도 스킵: 로딩 화면 그대로, 결과는 소식함으로
        if (R.ov) { R.ov = 0; L.loading(false); GG().render(); }
        if (R.hot) { openHot(lg); return; }
      }
      if (R.hot) { openHot(lg); return; }
      const r = half(lg); if (r === 'hot') { R.hot = 1; R.g.J.hot = { d: R.dn, at: R.g.v.log.length }; paint(lg); R.timer = setTimeout(tick, 350); return; }
      if (r === 'done') endGame(lg);
      paint(lg);
      R.timer = setTimeout(tick, r === 'done' ? SPD[lg.G.set.spd][1] * 4 : SPD[lg.G.set.spd][1]);
    } catch (e) { console.error('감독 진행', e); X.msg = '진행하다 문제가 생겨 멈췄다: ' + e.message; lg.G.J = null; stop(); }
  }
  function stop(quiet) {   // 진행이 끝났다
    const lg = load(); L.loading(false); if (!R) return; clearTimeout(R.timer); const L0 = R.L, seq = R.seq, sk = R.skip; R = null; if (!lg) return; save(); if (quiet) return; V.tab = 'home'; V.page = null;
    const m = needs(lg).length || pendG(lg) ? null : lg.G.w.mail.filter(x => x.id > seq && !x.read && x.mg1).sort((a, b) => a.id - b.id)[0]; if (m) { V.page = 'art'; V.art = m.id; m.read = true; }
    GG().render(); window.scrollTo(0, 0); if (sk && L0[0] && !lg.G.champ) resPop(lg, L0[0]); champ(lg);
  }
  function resPop(lg, x) {   // 경기를 스킵해도 결과는 보여 준다 (인생모드와 같은 창)
    const r = rTxt(x); GG().$modal.innerHTML = fixTxt(`<div class="overlay" data-act="m-close"><div class="sheet l-sheet l-respop"><div class="tiny muted">${L.dTxt(x.d)}${x.p ? ` · ${esc(x.p)}` : ''}</div><h3>경기 결과 — ${{ W: '승리', L: '패배', T: '무승부' }[r]}</h3><div class="l-rpsc"><span>${esc(tn(lg, lg.my))}</span><b class="num ${r === 'W' ? 'w' : ''}">${x.s[0]}</b><i>:</i><b class="num ${r === 'L' ? 'w' : ''}">${x.s[1]}</b><span>${esc(tn(lg, x.o))}</span></div><div class="small" style="margin:8px 0 12px">${x.t.map(esc).join('<br>')}</div><div class="row" style="gap:8px">${lg.cur.myBox[x.id] ? `<button class="btn" style="flex:1" data-act="x-lg-box" data-v="${esc(x.id)}">박스스코어</button>` : ''}<button class="btn go" style="flex:1" data-act="m-close">확인</button></div></div></div>`);
  }
  function champ(lg) { const o = lg.G.champ; if (!o) return; delete lg.G.champ; save(true); GG().champScene(Object.assign({ color: lg.club.color, seed: T.hash(lg.G.name) % 9999 + 1 }, o)); }
  // ---------- 시즌 끝 ----------
  function seasonEnd(lg) {
    const G = lg.G, w = G.w, h = lg.hist[lg.hist.length - 1], e = lg.mgr.log[lg.mgr.log.length - 1] || {}; e.club = lg.club.name; L.plgMg(w, lg, L.mgSeasonEnd);
    const R0 = lg.own.concat(Object.keys(lg.cards)).map(id => [who(lg, id), (lg.cardRec[id] || { seasons: [] }).seasons.slice(-1)[0]]).filter(x => x[0] && x[1] && x[1].year === lg.year && x[1].war != null).sort((a, b) => b[1].war - a[1].war).slice(0, 5);
    const m = say(lg, { cat: '구단', from: `${lg.club.name} 구단주`, title: `📘 ${lg.year} 시즌 결산 — ${h.myRank}위${e.champ ? ' · 우승' : ''}`, body: `${h.myRec}\n목표: ${GOAL[e.goal] || '-'} → ${e.ok ? '✅ 달성' : '❌ 실패'} (신뢰도 ${e.d > 0 ? '+' : ''}${e.d || 0} → ${Math.round(trust(lg))})\n\n■ 팀을 이끈 선수\n${R0.map(([p, s]) => `${p.name} (${pko(p.pos)}) — WAR ${s.war}`).join('\n') || '-'}` }); m.mg1 = 1; halt();
    const tr = trust(lg), end = G.until <= lg.year;
    if (tr < CFG.endFire || (end && tr < CFG.renew)) { fire(lg, end && tr >= CFG.endFire ? '계약 만료' : '성적 부진'); return; }
    if (end) { ask(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: '📝 재계약을 제안합니다', body: `그동안 수고 많으셨습니다. ${tr >= 75 ? 3 : 2}년 더 함께하고 싶습니다.\n지금 신뢰도 ${Math.round(tr)}` }, 'renew', [['ok', '재계약한다'], ['no', '다른 구단을 찾아본다']], { n: tr >= 75 ? 3 : 2 }); return; }
    if ((e.champ || h.myRank <= 3) && rng(lg, 'off|' + lg.year)() < 0.4) { const c = clubsFor(lg, 1)[0]; if (c) ask(lg, { cat: '구단', from: `${tn(lg, c)} 단장`, title: `📨 ${tn(lg, c)}에서 감독 자리를 제안했다`, body: `올해 성적을 인상 깊게 봤습니다. 우리 팀을 맡아 3년 동안 새로 만들어 주시겠습니까?\n\n옮기면 보관함 선수들도 함께 갑니다.` }, 'offer', [['no', '지금 팀에 남는다'], ['ok', '제안을 받아들인다']], { t: c }); }
  }
  function clubsFor(lg, n) { const A = M.leagueStandings(lg).map(s => s.id).reverse().filter(id => id !== lg.my), Rn = rng(lg, 'clubs|' + lg.G.w.date); return A.slice(0, 6).sort(() => Rn() - 0.5).slice(0, n); }
  function fire(lg, why) {
    const G = lg.G, w = G.w, win = lg.mgr.log.filter(x => x.champ).length, best = lg.mgr.log.filter(x => x.ok).length; G.fired++;
    const n = clamp(3 - Math.floor(G.fired / 2) + (win ? 1 : 0) + (best >= 3 ? 1 : 0), 0, 3); G.out = { y: lg.year, d: w.date, why, L: clubsFor(lg, n) }; G.prom = []; halt();
    say(lg, { cat: '구단', from: `${lg.club.name} 구단`, title: why === '계약 만료' ? '📢 재계약하지 않기로 했습니다' : '📢 감독 해임 통보', body: `사유: ${why}\n그동안의 노고에 감사드립니다.` }); Fans.ev(w, 'fire', { t: lg.my, m: G.name, x: why });
  }
  function move(lg, tid) {   // 다른 구단으로. 보관함 선수는 함께 간다
    const G = lg.G, w = G.w, old = lg.my; G.clubs[old] = { legends: lg.legends || [], retired: lg.retired || [], clubRec: lg.clubRec || null, fame: lg.fame || [] };
    toWorld(lg); const t = team(lg, old); lg.own = null; lg.farm = (lg.farm || []).filter(isCard); lg.lineups[old] = M.autoLineup(t.roster.map(id => lg.players[id]).filter(Boolean)); lg.lineup = null;
    L.plgMg(w, lg, s => { s.mg.team[old] = { m: null, since: s.date, dir: '경쟁', conf: 10, trust: 70, risk: 0, status: '정상', rev: null, wl: [], streak: 0, last: { w: lg.cur.stand[old].w, l: lg.cur.stand[old].l }, lastConf: null, meds: [], acting: false, spec: null, log: [] }; L.mgHire(s, old); });
    take(lg, tid); lg.mgr.trust = 60; const c = lg.cur; c.myBox = {}; c.myGames = []; G.J = null; G.rec = []; G.req = []; G.prom = []; G.out = null; c.warn = 0; G.until = lg.year + (c.phase === 'done' ? 3 : 2); G.path.push([tid, lg.year]); setGoal(lg);
    say(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: `🧢 ${lg.club.name} 감독 취임`, body: `${G.name} 감독님, 잘 부탁드립니다. 계약은 ${G.until}년까지입니다.\n${c.phase === 'done' ? '새 시즌 목표는 1월에 정하겠습니다.' : `올해 목표: ${GOAL[c.goal]}`}` }); Fans.ev(w, 'hire', { t: tid, m: G.name });
  }
  function finish(lg) { const vv = I().vault(); I().keepMgr(lg, vv); I().saveVault(vv); lg.G.end = { d: lg.G.w.date }; lg.G.out = null; }
  // ---------- 새해: 나이 · 은퇴 · 신인 · 외국인 ----------
  function roll(lg) {
    const w = lg.G.w, y = lg.year, my = lg.my; faFlush(lg); delete w.tp; if (!lg.dq || lg.dq.y !== y) draft(lg, true);
    const was = {}; for (const id of lg.own) { const p = lg.players[id]; if (p) was[id] = { id, name: p.name, num: p.num, pos: p.pos, age: p.age, o: ov(p), f: p.foreign, up: !M.inFarm(lg, id) }; } const cb = {}; for (const id in lg.cards) cb[id] = ov(lg.cards[id]);
    const F = toWorld(lg); L.phSave(w, lg); w.date = L.ymd(y, 12, 31); L.foPre(w); lg.my = '__'; const own0 = lg.own; lg.own = null; let gone = [];
    try {
      L.frAge(w, lg); gone = M.aiSeason(lg, L.frFill(lg)); for (const g of gone) { if (lg.players[g.id]) lg.players[g.id].ret = y; if (g.rid && lg.players[g.rid]) L.rkCap(lg.players[g.rid]); }
      L.foPost(w, gone); L.frIntake(w, lg); for (const t of lg.teams) for (const id of t.roster) if (lg.players[id] && lg.players[id].age == null) lg.players[id].age = 22;
    } finally { lg.my = my; lg.own = own0; }
    w.date = L.ymd(y + 1, 1, 1); lg.season++; lg.year++; T.startLeagueSeason(lg); lg.cur.pre = 2; L.plgMg(w, lg, L.mgNewSeason);
    fromWorld(lg, F, new Set(gone.map(g => g.rid).filter(Boolean))); lockAit(lg); L.plgMg(w, lg, L.aitWinter);
    const vv = I().vault(); for (const c of vv.cards) if (c.rest && c.rest.lg) { delete c.rest.lg; I().saveVault(vv); }   // 은퇴한 보관함 선수도 이듬해 겨울부터 다시 넣을 수 있다
    const cg = M.ageCards(lg, vv); if (cg.length) I().saveVault(vv); needMin(lg); lg.lineup = M.myAutoLineup(M.myPool(lg), M.bpN(lg)); M.fillEmpty(lg);
    for (const g of gone) if (g.ovr >= 72 && g.t !== my) L.plgNews(w, lg, 'ret', g);
    // 우리 구단에 생긴 일
    const now = new Set(lg.own), ret = gone.filter(g => g.t === my), rid = new Set(ret.map(g => g.id)), out = Object.values(was).filter(x => !now.has(x.id) && !rid.has(x.id)), inn = lg.own.filter(id => !was[id]).map(id => lg.players[id]), one = x => `${x.name}(${pko(x.pos)}, ${L.kAge(x.age)}세)`;
    for (const g of ret) { const q = was[g.id]; if (!q) continue; const C = lg.clubRec && lg.clubRec.car[g.id]; (lg.retired || (lg.retired = [])).push({ id: g.id, own: true, name: q.name, num: q.num, pos: q.pos, age: q.age + 1, year: y, from: C ? C.from : null }); }
    const fIn = inn.filter(p => p.foreign), dr = inn.filter(p => /^N\d/.test(p.id)), oth = inn.filter(p => !p.foreign && !/^N\d/.test(p.id)), fOut = out.filter(x => x.f), cut = out.filter(x => !x.f);
    const ch = lg.own.filter(id => was[id] && was[id].up).map(id => [lg.players[id], ov(lg.players[id]) - was[id].o]).concat(Object.keys(lg.cards).filter(id => cb[id] != null).map(id => [lg.cards[id], ov(lg.cards[id]) - cb[id]])).sort((a, b) => b[1] - a[1]), up = ch.filter(x => x[1] >= 2).slice(0, 6), dn = ch.filter(x => x[1] <= -2).slice(-6).reverse();
    const sec = (t, A, f) => A.length ? `■ ${t}\n${A.map(f || one).join(', ')}` : '';
    const m = say(lg, { cat: '구단', from: '운영팀', title: `🗓️ ${lg.year} 선수단 정리 — 은퇴 ${ret.length + cg.length} · 신인 ${dr.length}`, body: [sec('은퇴', ret.map(g => was[g.id]).filter(Boolean).concat(cg.map(e => ({ name: e.name, pos: e.pos, age: e.age - 2 })))), sec('새 외국인 선수', fIn, nm), sec('떠난 외국인 선수', fOut), sec('드래프트 신인', dr, nm), sec('육성선수 입단', oth), sec('방출', cut), sec('기량이 오른 선수', up, x => `${x[0].name} ${x[1] > 0 ? '+' : ''}${x[1]}`), sec('기량이 떨어진 선수', dn, x => `${x[0].name} ${x[1]}`)].filter(Boolean).join('\n\n') + '\n\n수석코치가 새 명단으로 라인업을 짜 두었습니다. [라인업]에서 고쳐 주세요.' }); m.mg1 = 1;
    lg.G.rec = []; lg.G.sold = 0; lg.G.req = lg.G.req.filter(r => r.st === 'offer'); trimRec(lg); setGoal(lg); goalMail(lg); L.frTell(w, lg, x => say(lg, x)); halt();
  }
  // ---------- 신인 드래프트 (9월): 구단이 뽑고, 감독은 원하는 자리를 요청한다 ----------
  function draft(lg, quiet) {
    if (lg.dq && lg.dq.y === lg.year) return; const w = lg.G.w, y = lg.year, Rn = T.makeRng(T.hash(`${lg.seed}|draft|${y}`)), h = lg.hist[lg.hist.length - 1], order = (h ? h.stand.map(s => s.id) : lg.teams.map(t => t.id)).slice().reverse(), A = [], N = 6, want = lg.G.drPos, mine = [];
    const pool = ['SP', 'SP', 'SP', 'RP', 'RP', 'C', 'SS', '2B', '3B', '1B', 'CF', 'LF', 'RF'];
    for (let r = 0; r < N; r++) order.forEach((tid, i) => {
      const no = r * order.length + i, z = no / (N * order.length - 1), pos = tid === lg.my && r === 0 && want ? want : pool[Math.floor(Rn() * pool.length)], p = T.genPlayer(Rn, `N${y}:${no + 1}`, pos, 62, {}); p.age = 19; p.rookie = y + 1; delete p.closer; if (p.foreign) delete p.foreign;
      const cap = Math.round(L.FR.in[0] + (L.FR.in[1] - L.FR.in[0]) * z + (Rn() - 0.5) * 4); if (ov(p) > cap) M.lowerTo(p, cap); L.rkCap(p); L.frPot(w, p, L.FR.pot[2] * (1 - 2 * z)); A.push({ t: tid, p }); if (tid === lg.my) mine.push([r + 1, p]);
    });
    lg.dq = { y, L: A }; delete lg.G.drPos; if (quiet) return;
    hallMail(lg, 'dr', { cat: '구단', from: '스카우트팀', title: `📣 ${y} KBO 신인 드래프트가 열린다`, body: `${N}라운드까지 ${A.length}명을 지명합니다. 1라운드 첫 번째 순서는 ${tn(lg, order[0])}, 우리는 ${order.indexOf(lg.my) + 1}번째입니다.${want ? `\n요청하신 ${pko(want)}를 1라운드에서 노리겠습니다.` : ''}\n\n지명식장에서 하나씩 볼 수도 있고, 결과만 바로 볼 수도 있습니다.` }, A.map((a, i) => [Math.floor(i / order.length) + 1, i + 1, a.t, a.p.id, a.p.name, a.p.pos, ov(a.p)]), [`📣 신인 드래프트 — ${mine[0][1].name} 지명`, `${mine.map(([r, p]) => `${r}라운드 ${p.name} (${pko(p.pos)}, OVR ${ov(p)})`).join('\n')}\n\n신인들은 내년 1월에 합류합니다.${want ? `\n요청하신 ${pko(want)}를 1라운드에서 뽑았습니다.` : ''}`]);
  }
  // ---------- FA: 계약은 구단이, 나는 잡아 달라 · 데려와 달라고 요청한다 ----------
  function openFa(lg) {
    const w = lg.G.w, t = team(lg, lg.my), u = t.user; t.user = true; try { L.plgFa(w, lg); } finally { if (u) t.user = u; else delete t.user; } lg.G.fa = { y: lg.year, n: 0, got: 0, r: {} };
    const A = w.lfa; if (!A || !A.n) return; const mine = A.who.filter(x => x.from === lg.my);
    const m = say(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: `💼 FA 시장이 열렸습니다${mine.length ? ` — 우리 선수 ${mine.length}명` : ''}`, body: `오늘부터 FA 선수와 협상할 수 있습니다. 계약은 한 명씩 발표됩니다.\n\n${mine.length ? `우리 구단에서 나온 선수: ${mine.map(x => `${x.name}(${pko(x.pos)}, OVR ${x.ovr})`).join(', ')}\n\n` : ''}꼭 잡고 싶은 선수나 데려오고 싶은 선수가 있으면 [구단]에서 요청해 주세요. 협상과 계약은 구단이 합니다.` }); m.mg1 = 1; m.go = 'club'; halt();
  }
  function faOne(lg) {
    const w = lg.G.w, A = w.lfa, e = A.q[0], x = A.who.find(q => q.id === e.id), own0 = new Set(lg.own), n = L.lfaNext(w, lg); fixOwn(lg); if (!n) return; const mine = x && (x.from === lg.my || e.to === lg.my);
    if (mine) { n.big = 1; for (const id of lg.own) if (!own0.has(id)) lg.G.mor[id] = 70; if (e.to === lg.my && x.from !== lg.my) lg.G.fa.got++; }
    L.plgNews(w, lg, 'fa', n); if (mine) { w.mail[0].mg1 = 1; w.mail[0].cat = '구단'; halt(); } else if (R && R.mode === 'auto' && (lg.G.set.nw || 'all') === 'all' && x && x.ovr >= 74) { w.mail[0].mg1 = 1; halt(); }
  }
  function faFlush(lg) { const A = lg.G.w.lfa; if (!A || A.y !== String(lg.year)) return; A.rm = []; while (A.q && A.q.length) faOne(lg); }
  function faAsk(lg, id) {
    const G = lg.G, F = G.fa, A = G.w.lfa, x = A.who.find(q => q.id === id), e = (A.q || []).find(q => q.id === id); if (!x || !e || F.r[id] || F.n >= 3) return; F.n++; const Rn = rng(lg, 'faq|' + lg.year + '|' + id), tr = trust(lg), keep = x.from === lg.my;
    const ok = Rn() < (keep ? 0.5 + tr / 220 : F.got + Object.values(F.r).filter(v => v === 2).length >= 2 ? 0 : 0.22 + tr / 190); F.r[id] = ok ? keep ? 1 : 2 : 3;
    if (ok) { if (keep) e.to = lg.my; else if (Rn() < 0.75) e.to = lg.my; } else if (keep && e.to === lg.my && Rn() < 0.3) e.to = clubsFor(lg, 1)[0];
    say(lg, { cat: '구단', from: `${lg.club.name} 단장`, title: ok ? `${x.name} 선수, ${keep ? '잡아 보겠습니다' : '영입에 나서겠습니다'}` : `${x.name} 선수는 어렵겠습니다`, body: ok ? `감독님 뜻을 알겠습니다. 협상 결과가 나오면 바로 알려 드리겠습니다.${keep ? '' : ' 데려오면 보상선수 한 명을 보내야 합니다.'}` : `${keep ? '선수 쪽 요구가 구단 예산을 넘습니다. 무리하지는 않겠습니다.' : '올겨울 예산으로는 힘들다는 게 구단 판단입니다.'}` });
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
      if (r.st !== 'look' || w.date < r.due) continue; const late = lg.cur.phase === 'reg' && lg.cur.day > 0 && w.date.slice(5) > (r.k === 'fo' ? CFG.foDead : CFG.dead), O = late ? [] : r.k === 'fo' ? foFind(lg, r) : tradeFind(lg, r); r.st = 'end';
      if (!O.length) { say(lg, { cat: '구단', from: '운영팀', title: '요청하신 건은 찾지 못했습니다', body: `${reqTxt(lg, r)}\n\n조건이 맞는 구단이 없었습니다. 나중에 다시 요청해 주세요.` }); G.req = G.req.filter(x => x !== r); continue; }
      r.st = 'offer'; r.O = O; ask(lg, { cat: '구단', from: '운영팀', title: r.k === 'fo' ? `🌏 ${L.foK(lg.players[r.id] || {})} 선수 후보 ${O.length}명을 찾았습니다` : `🔁 트레이드 후보 ${O.length}건을 가져왔습니다`, body: `${reqTxt(lg, r)}\n\n${O.map((o, i) => `${i + 1}. ${offTxt(lg, r, o)}`).join('\n')}\n\n고르시면 구단이 바로 마무리하겠습니다.` }, 'req', O.map((o, i) => [String(i), `${i + 1}번으로 진행한다`]).concat([['no', '이번에는 하지 않는다']]), { i: r.i });
    }
    G.req = G.req.filter(r => r.st !== 'end');
  }
  const reqTxt = (lg, r) => r.k === 'fo' ? `요청: ${(lg.players[r.id] || {}).name || ''} 대신 뛸 ${L.foK(lg.players[r.id] || {})} 선수` : r.id ? `요청: ${(lg.players[r.id] || {}).name || ''} 트레이드` : `요청: ${pko(r.pos)} 보강`;
  const offTxt = (lg, r, o) => r.k === 'fo' ? `${pko(o.pos)} · ${L.kAge(o.age)}세 · 예상 OVR ${Math.round(o.tgt)}` : `${tn(lg, o.t)} ${o.recv.map(id => `${nm(lg.players[id])} ${L.kAge(lg.players[id].age)}세`).join(' + ')} ↔ 우리 ${o.give.map(id => nm(lg.players[id])).join(' + ')}`;
  // 선수 값 = OVR + 나이 (어릴수록 더, 서른이 넘으면 덜). 받는 선수와 비슷한 급이 한 명은 가야 하고, 두 번째 선수는 조금만 보탠다 (2026-12-23 사용자 요청: 후보 둘로 특급 선수를 데려올 수 없게)
  const tVal = p => { const a = p.age || 27; return ov(p) + (a < 27 ? Math.min(3, (27 - a) * 0.5) : a > 30 ? -Math.min(5, (a - 30) * 0.5) : 0); };
  const TRD = { gap: 6, two: 0.25, base: 55, over: 6 };   // gap: 가장 좋은 선수의 값이 이만큼까지만 낮아도 된다 · over: 우리가 더 주는 한도
  function tradeFind(lg, r) {
    const P = lg.players, y = lg.year, C = []; const H = withLg(lg, w => L.tmHoles(w, lg)), val = id => tVal(P[id]), fo = faOpenIds(lg), ok = id => { const p = P[id]; return p && !p.foreign && p.role !== 'TW' && p.tdY !== y && !fo.has(id); }; if (r.id && fo.has(r.id)) return [];
    const minePos = k => lg.own.map(id => P[id]).concat(Object.values(lg.cards)).filter(p => p && pk(p.pos) === k).map(ov).sort((a, b) => b - a), cut = k => { const a = minePos(k), n = NEED[k] || 1; return a[Math.min(n, a.length) - 1] || 40; };
    const G1 = r.id ? [r.id] : lg.own.filter(id => ok(id) && pk(P[id].pos) !== r.pos && cntPos(lg, pk(P[id].pos)) > (NEED[pk(P[id].pos)] || 1)), hole = (t, g) => (H[t] || {})[pk(P[g].pos)] || 0;
    for (const t of lg.teams) {
      if (t.id === lg.my) continue; const cnt = {}; for (const id of t.roster) if (P[id]) cnt[pk(P[id].pos)] = (cnt[pk(P[id].pos)] || 0) + 1;
      for (const x of t.roster) {
        if (!ok(x)) continue; const p = P[x], k = pk(p.pos); if (!r.id && k !== r.pos) continue; if (cnt[k] <= (NEED[k] || 1) - (k === 'RP' ? 2 : 0) && !r.id) continue; const up = ov(p) - cut(k); if (!r.id && up < 1) continue; const vx = val(x);
        for (const g of G1) { const d = val(g) - vx; if (d < 0 || d > TRD.over) continue; C.push({ t: t.id, recv: [x], give: [g], s: up * 1.5 + hole(t.id, g) * 0.6 - d * 1.5 }); }
        if (!r.id && up >= 2) { const W = G1.filter(g => val(g) >= vx - TRD.gap && val(g) < vx); for (const a of W) for (const b of G1) { if (a === b || val(b) > val(a)) continue; const d = val(a) + Math.max(0, val(b) - TRD.base) * TRD.two - vx; if (d < 0 || d > TRD.over / 2) continue; C.push({ t: t.id, recv: [x], give: [a, b], s: up * 1.5 - 3 + hole(t.id, a) * 0.6 - d * 1.5 }); } }
      }
    }
    C.sort((a, b) => b.s - a.s); const out = [], uT = {}, uG = {}; for (const c of C) { if (out.length >= 3) break; if (out.some(o => o.recv[0] === c.recv[0]) || (uT[c.t] || 0) >= 1 || (!r.id && (uG[c.give[0]] || 0) >= 2)) continue; uT[c.t] = 1; uG[c.give[0]] = (uG[c.give[0]] || 0) + 1; out.push({ t: c.t, recv: c.recv, give: c.give }); } return out;
  }
  function tradeDo(lg, o) {
    const w = lg.G.w, me = team(lg, lg.my), t = team(lg, o.t), P = lg.players; if (o.give.some(id => lg.own.indexOf(id) < 0) || o.recv.some(id => t.roster.indexOf(id) < 0)) return false;
    const line = `우리 → ${t.name}: ${o.give.map(id => nm(P[id])).join(', ')}\n${t.name} → 우리: ${o.recv.map(id => nm(P[id])).join(', ')}`;
    me.roster = lg.own.filter(id => o.give.indexOf(id) < 0).concat(o.recv); t.roster = t.roster.filter(id => o.recv.indexOf(id) < 0).concat(o.give); if (o.give.length > o.recv.length && t.fr) { const c = {}; for (const id of t.roster) c[pk(P[id].pos)] = (c[pk(P[id].pos)] || 0) + 1; const d = t.roster.filter(id => !P[id].foreign && c[pk(P[id].pos)] > (NEED[pk(P[id].pos)] || 1)).sort((a, b) => ov(P[a]) - ov(P[b]))[0]; if (d) { t.roster = t.roster.filter(id => id !== d); t.fr.push(d); } }
    for (const id of o.give.concat(o.recv)) P[id].tdY = lg.year; lg.lineups[t.id] = M.autoLineup(t.roster.map(id => P[id]).filter(Boolean)); fixOwn(lg); slotIn(lg, o.recv); for (const id of o.recv) lg.G.mor[id] = 65;
    Fans.ev(w, 'trade', { a: lg.my, b: o.t, ag: o.give.map(id => P[id].name).join('·'), bg: o.recv.map(id => P[id].name).join('·') }); say(lg, { cat: '구단', from: '운영팀', title: `🔁 트레이드 완료 — ${o.recv.map(id => P[id].name).join('·')} 합류`, body: `${line}\n\n새 선수는 1군에 등록했습니다. 라인업 자리는 [라인업]에서 확인해 주세요.` }); return true;
  }
  function foFind(lg, r) { const p = lg.players[r.id]; if (!p || lg.own.indexOf(r.id) < 0) return []; const g = L.foGrp(p), Rn = rng(lg, 'fof|' + r.i), A = L.foPool(lg.G.w, lg.year).L.filter(c => !c.to && c.g === g).sort((a, b) => b.tgt - a.tgt); return A.slice(0, 6).sort(() => Rn() - 0.5).slice(0, 3).sort((a, b) => b.tgt - a.tgt).map(c => ({ k: c.k, pos: c.pos, age: c.age, tgt: c.tgt })); }
  function foDo(lg, r, o) {
    const w = lg.G.w, t = team(lg, lg.my), i = lg.own.indexOf(r.id), P = L.foPool(w, lg.year), c = P.L.find(x => x.k === o.k && !x.to), old = lg.players[r.id]; if (i < 0 || !c) return false; t.roster = lg.own.slice(); const all = P.L; P.L = [c]; let np = null; try { np = L.foSign(w, t, i, { g: c.g, pos: c.pos }, true, '감독 요청', true); } finally { P.L = all; } if (!np) return false;
    old.fxOut = { y: lg.year, why: '감독 요청' }; fixOwn(lg); slotIn(lg, [np.id]); lg.G.mor[np.id] = 65; say(lg, { cat: '구단', from: '운영팀', title: `🌏 새 ${L.foK(np)} 선수 ${np.name} 계약`, body: `${nm(np)} · ${L.kAge(np.age)}세\n${old.name} 선수와는 계약을 끝냈습니다.` }); return true;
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
    let r; if (isCard(id)) { const vv = I().vault(); r = M.retireCard(lg, vv, id.slice(2)); if (r.ok) I().saveVault(vv); } else r = M.retireOwn(lg, id); if (!r.ok) { X.msg = r.why; return; } needMin(lg); M.fillEmpty(lg); delete G.mor[id];
    say(lg, { cat: '선수', from: p.name, title: `👋 ${p.name} 선수가 은퇴한다`, body: `"감독님 말씀이 맞는 것 같습니다. 좋은 추억만 안고 떠나겠습니다."\n\n[감독실]에서 영구결번이나 구단 명예의 전당을 구단에 제의할 수 있다.` }); X.msg = `${p.name} 선수가 은퇴를 받아들였다`;
  }
  function legacy(lg, e) {   // 구단이 보는 공헌도
    const s = M.legendLine(lg, e.id), b = s.b || {}, p = s.p || {}, yrs = s.from ? s.to - s.from + 1 : 0, R0 = lg.cardRec[e.id], war = R0 ? R0.seasons.reduce((a, x) => a + (x.war || 0), 0) : 0, ti = R0 ? R0.seasons.reduce((a, x) => a + (x.titles || []).length, 0) : 0;
    return { yrs, war: Math.round(war * 10) / 10, ti, ch: s.champ || 0, b, p, pt: yrs * 2 + war * 0.9 + ti * 4 + (s.champ || 0) * 4 };
  }
  function honor(lg, id, k) {   // k: num 영구결번 · hof 구단 명예의 전당
    const e = (lg.retired || []).find(x => x.id === id); if (!e) return; const D = lg.G.hn || (lg.G.hn = {}), key = k + id; if (D[key] === lg.year) return; D[key] = lg.year; const q = legacy(lg, e), need = k === 'num' ? 45 : 28, sc = q.pt + (trust(lg) - 60) * 0.12, what = k === 'num' ? `${e.num}번 영구결번` : '구단 명예의 전당 헌액';
    let ok = sc >= need, why = `구단에서 뛴 시즌 ${q.yrs} · WAR ${q.war} · 수상 ${q.ti}회 · 우승 ${q.ch}회`; if (ok && k === 'num') { const r = M.retireNum(lg, id, true); if (!r.ok) { ok = false; why = r.why; } } if (ok && k === 'hof') (lg.fame || (lg.fame = [])).push(Object.assign({ at: lg.year }, e, { q: { yrs: q.yrs, war: q.war, ti: q.ti, ch: q.ch } }));
    say(lg, { cat: ok ? '시상' : '구단', from: `${lg.club.name} 구단주`, title: ok ? `🏅 ${e.name} 선수, ${what} 확정` : `${e.name} 선수의 ${k === 'num' ? '영구결번은' : '명예의 전당 헌액은'} 이르다고 봅니다`, body: ok ? `감독님의 제의를 받아들였습니다. 팬들과 함께 기념하겠습니다.\n\n${why}` : `${why}\n\n구단의 기준에는 아직 모자랍니다. 내년에 다시 제의하실 수 있습니다.` }); X.msg = ok ? `${e.name} 선수의 ${what}이(가) 확정됐다` : '구단이 제의를 받아들이지 않았다';
  }
  // ---------- 답장 ----------
  function answer(lg, id, v) {
    const G = lg.G, w = G.w, m = w.mail.find(x => x.id === +id); if (!m || m.done || !m.need) return; const o = m.need.opts.find(x => x[0] === v); if (!o) return; if (m.mk === 'lu') { lrFix(lg); const er = I().lineupErrs(lg); if (er.length) { X.msg = er[0]; return; } luFresh(lg, m); if (v === 'auto') G.set.lu = 'auto'; } m.done = v; m.ans = o[1]; const D = m.md || {}, add = t => { m.body += `\n\n— 내 답: ${o[1]} —\n${t}`; };
    if (m.mk === 'goal') { const i = GORD.indexOf(lg.cur.goal); if (v === 'low') { lg.cur.goal = GORD[i - 1]; addTrust(lg, -5, '목표를 낮춤'); } else if (v === 'high') { lg.cur.goal = GORD[i + 1]; addTrust(lg, 5, '목표를 높임'); } add(`올해 목표는 "${GOAL[lg.cur.goal]}"(으)로 정해졌다.`); }
    else if (m.mk === 'sad') { const p = who(lg, D.id); if (!p) { add('선수가 이미 팀을 떠났다.'); return; } if (v === 'give') { G.prom.push({ id: D.id, due: L.addDays(w.date, 14) }); setMood(lg, D.id, 10); add(`${L.mdTxt(L.addDays(w.date, 14))}까지 라인업에 넣어야 한다. 약속을 어기면 신뢰도가 떨어진다.`); } else if (v === 'wait') { const ok = rng(lg, 'wt|' + m.id)() < 0.45; setMood(lg, D.id, ok ? 14 : -10); add(ok ? '"알겠습니다. 실력으로 보여 드리겠습니다."' : '"…알겠습니다." 표정이 좋지 않다.'); } else { setMood(lg, D.id, 12); if (!G.req.some(r => r.k === 'trade')) { request(lg, 'trade', { id: D.id }); add('구단에 트레이드를 알아봐 달라고 요청했다.'); } else add('구단이 이미 다른 트레이드를 알아보고 있다. 끝나면 [구단]에서 다시 요청하자.'); } }
    else if (m.mk === 'req') { const r = G.req.find(x => x.i === D.i); G.req = G.req.filter(x => x !== r); if (!r || v === 'no') { add('이번에는 하지 않기로 했다.'); return; } const ok = r.k === 'fo' ? foDo(lg, r, r.O[+v]) : tradeDo(lg, r.O[+v]); add(ok ? '구단이 바로 마무리했다.' : '그 사이 상황이 바뀌어 성사되지 않았다.'); }
    else if (m.mk === 'camp') { const C = G.cp; if (C && C.st === 'plan') { cpAuto(lg, C); C.st = 'on'; add(`코치진 추천대로 떠난다.\n\n${cpTxt(lg, C)}`); } }
    else if (m.mk === 'renew') { if (v === 'ok') { G.until = lg.year + D.n; add(`${G.until}년까지 재계약했다.`); } else { add('재계약하지 않기로 했다.'); fire(lg, '계약 만료'); G.fired--; } }
    else if (m.mk === 'offer') { if (v === 'ok') { add('제안을 받아들였다.'); move(lg, D.t); } else { addTrust(lg, 4, '다른 구단 제안을 거절'); add('남기로 했다. 구단이 고마워한다. (신뢰도 +4)'); } }
  }

  // ================================================================
  // 화면 (인생모드와 같은 모양, 메뉴만 감독용)
  // ================================================================
  const TABS = [['home', '🏠', '홈'], ['lu', '📋', '라인업'], ['kbo', '🏆', 'KBO'], ['team', '👥', '선수단'], ['office', '🧢', '감독실'], ['club', '🏢', '구단'], ['rec', '📖', '기록'], ['set', '⚙️', '설정']];
  const fixTxt = s => L.koTxt(s);
  const fc = (id, col, sz) => `<canvas class="x-av" width="16" height="16" data-av="${(T.hash(String(id)) % 99991) + 1}" data-color="${esc(col)}" style="width:${sz || 30}px;height:${sz || 30}px"></canvas>`;
  const topBar = lg => `<div class="l-top"><button class="l-back" data-act="home">‹ 골글</button><b class="l-brand">리그모드</b><span class="spacer"></span><button class="l-date" data-act="m-cal">${L.mdTxt(lg.G.w.date)} (${L.WD[L.toD(lg.G.w.date).getUTCDay()]}) ▾</button></div>`;
  function progBar(lg) {
    const n = needs(lg).length, G = lg.G; let b;
    const pd = pendG(lg), sk = !!G.set.sk; if (G.out || G.end) return ''; if (n && !(sk && n === 1 && luNeed(lg))) b = `<button class="btn go l-play" data-act="m-need">✉ 답할 연락 ${n}건 — 답해야 진행된다</button>`; else if (pd && sk) b = `<button class="btn go l-play" data-act="m-run">▶ 진행 <span class="l-play-m">경기 스킵</span></button>`; else if (pd) b = `<button class="btn go l-play" data-act="m-live">${pd.on ? '▶ 하던 경기 이어서' : `▶ 경기 시작${G.mode !== 'auto' ? ` <span class="l-play-m">${G.mode === 'ser' ? MODES.ser[0] : G.tgt > G.w.date ? `${L.mdTxt(G.tgt)}까지` : '오늘만'}</span>` : ''}`}</button><button class="btn l-skip" data-act="m-skip">경기 스킵</button>`;
    else b = `<button class="btn go l-play" data-act="m-run">▶ 진행 <span class="l-play-m">${G.mode === 'date' && G.tgt > G.w.date ? `${L.mdTxt(G.tgt)}까지` : MODES[G.mode][0]}</span></button>`;
    return `<div class="l-prog">${b}<button class="btn l-mode" data-act="m-modes" ${n ? 'disabled' : ''}>▾</button></div><button class="m-sk${sk ? ' on' : ''}" data-act="m-sk"><i></i><b>경기도 스킵</b><span>${sk ? '켜짐 · 경기 화면 없이 결과만 소식함으로 온다' : '꺼짐 · 승부처마다 멈추고 장면이 나온다'}</span></button>`;
  }
  function tabBar(lg) { const nd = needs(lg).length, un = lg.G.w.mail.filter(m => !m.read).length; return `<nav class="l-tabs l-tabs9">${TABS.map(([k, i, n]) => `<button class="${V.tab === k && !V.page ? 'on' : ''}" data-act="m-tab" data-v="${k}"><span>${i}</span>${n}${k === 'home' && (nd || un) ? `<em class="${nd ? '' : 'soft'}">${(nd || un) > 99 ? '99+' : nd || un}</em>` : ''}</button>`).join('')}</nav>`; }
  function modeSheet() {
    const lg = load(), G = lg.G; if (!lg) return; GG().$modal.innerHTML = `<div class="overlay" data-act="m-close"><div class="sheet l-sheet"><h3>진행 방식</h3>${Object.entries(MODES).map(([k, [n, d]]) => `<button class="l-mrow${G.mode === k ? ' on' : ''}" data-act="m-mode" data-v="${k}"><b>${n}</b><span class="tiny muted">${d}</span></button>`).join('')}
      <div class="row" style="margin-top:6px;gap:6px"><input id="m-tdate" class="inp" type="date" value="${G.tgt > G.w.date ? G.tgt : L.addDays(G.w.date, 14)}" min="${L.addDays(G.w.date, 1)}"><button class="btn small" data-act="m-mode" data-v="date" style="flex:1">이 날짜까지</button></div>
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
    return `<div class="l-prof" style="--team:${esc(lg.club.color)}"><div class="l-prof-top">${fc(lg.G.name, lg.club.color, 56).replace('x-av', 'x-av l-av')}<div class="l-prof-n"><b>${esc(lg.G.name)}</b> <span>감독</span><div><span data-act="m-cv" data-v="${lg.my}" style="cursor:pointer;text-decoration:underline;text-underline-offset:3px">${esc(lg.club.name)}</span> · ${lg.year} 시즌 · ${lg.year - lg.G.y0 + 1}년 차</div><div>계약 ${lg.G.until}년까지</div></div><div class="l-prof-o"><span>순위</span><b class="num">${g ? s.rank : '-'}</b><i class="l-fat">${g ? `${s.w}승 ${s.l}패${s.t ? ` ${s.t}무` : ''}` : '개막 전'}</i></div></div>
      <div class="l-chips">${nx ? `<span class="l-chip">⚾ 다음 ${nx}</span>` : ''}<span class="l-chip">🎯 ${esc(GOAL[c.goal] || '-')}</span><span class="l-chip ${tr <= CFG.warn ? 'red' : ''}">구단 신뢰도 ${tr}</span><span class="l-chip ghost" data-act="m-tab" data-v="office">감독실 ›</span></div>
      <div class="l-cells"><div><span>리그 순위</span><b class="num">${g ? `${s.rank}위` : '-'}</b></div><div><span>승률</span><b class="num">${s.w + s.l ? (s.w / (s.w + s.l)).toFixed(3).replace(/^0/, '') : '-'}</b></div><div><span>경기차</span><b class="num">${g && s.gb ? s.gb.toFixed(1) : '-'}</b></div><div><span>실점</span><b class="num">${s.ra || c.stand[lg.my].ra || 0}</b></div></div><div class="l-cells m-cells">${(z => [['팀 타율', z.avg], ['팀 OPS', z.ops], ['평균자책', z.era], ['득점', s.rs || c.stand[lg.my].rs || 0], ['안타', z.H], ['홈런', z.HR], ['타점', z.RBI], ['도루', z.SB], ['사사구', z.BB], ['삼진', z.K]])(teamSum(lg)).map(([k, v]) => `<div><span>${k}</span><b class="num">${v}</b></div>`).join('')}</div></div>`;
  }
  const row = m => L.feedRow(m).replace('data-act="l-art"', 'data-act="m-art"');
  const isNd = m => m.need && !m.done;
  function pendCard(lg) {   // 오늘 우리 경기
    const p = pendG(lg); if (!p) return ''; const ln = p.on ? null : luNeed(lg), v = p.v, w = lg.G.w, A = L.luPro(w, lg, p.a), H = L.luPro(w, lg, p.h), sp = T0 => { const x = T0 && T0.sp[T0.next]; return x ? `${esc(x.name)} <span class="muted">OVR ${x.ovr}</span>` : '-'; };
    return `<div class="panel l-today"><div class="l-today-h"><span class="l-chip red">오늘 경기</span><span class="tiny muted">${L.dTxt(p.d)} · ${esc(p.t)}</span></div><div class="l-vs"><b>${tb(lg, p.a)}</b><span>${v ? `${v.score[0]} : ${v.score[1]}` : '@'}</span><b>${tb(lg, p.h)}</b></div>
      <div class="small" style="text-align:center">${v ? `${v.inn}회${v.half ? '말' : '초'} 진행 중` : p.on ? '하던 경기가 있다' : `선발 ${sp(A)} vs ${sp(H)}`}</div>
      <div class="row" style="margin-top:10px">${ln ? `<button class="btn go" style="flex:1" data-act="m-art" data-v="${ln.id}">📋 라인업 확정하기</button>` : `<button class="btn go" style="flex:2" data-act="m-live">${p.on ? '▶ 하던 경기 이어서' : '▶ 경기 시작'}</button><button class="btn" style="flex:1" data-act="m-skip">경기 스킵</button>`}</div>${p.on ? '' : `<button class="l-link" data-act="m-tab" data-v="lu">📋 라인업 고치기 ›</button>`}</div>`;
  }
  function psCard(lg) {   // 가을야구 동안만: 지금 시리즈
    const P = lg.cur.phase === 'post' ? lg.cur.post : null, r = P && P.rounds[P.idx]; if (!r || !r.lo) return ''; const w = M.seriesWins(r), n = L.psSched(lg).find(x => !x.sc);
    return `<button class="panel l-nowc" data-act="m-ps"><span>🍂</span><span><b>${esc(r.name)} — ${esc(tn(lg, r.hi))} ${w[0]} : ${w[1]} ${esc(tn(lg, r.lo))}</b><i>${n ? `다음 ${L.mdTxt(n.date)} ${n.gi}차전` : ''}</i></span><em>현황 ›</em></button>`;
  }
  function needPanel(lg) { const A = needs(lg); return A.length ? `<div class="panel l-needc"><h3>답할 연락 <span class="tiny muted">${A.length}건 · 모두 답해야 진행된다</span></h3>${A.map(m => `<button class="l-hrow l-needrow" data-act="m-art" data-v="${m.id}"><b>${esc(m.title)}</b><span class="l-chip red">답변 필요</span></button>`).join('')}</div>` : '<div class="panel l-needc"><h3 style="margin:0">답할 연락 <span class="tiny muted">없음</span></h3></div>'; }
  // 홈 = 인생모드와 같은 순서: 프로필 → 오늘 경기 → 가을야구 → 답할 연락 → 소식함 (경기 결과 · 리뷰는 소식함으로만 온다)
  function vHome(lg) {
    const G = lg.G, w = G.w, pd = pendCard(lg); L.mlSort(w); const all = w.mail.filter(m => !m.spoil), un = all.filter(m => !m.read).length, mf = V.mf || 'all', A = all.filter(m => !isNd(m) && (mf === 'all' || L.fOf(m) === mf) && (!V.un || !m.read));
    return `${clubCard(lg)}${cpCard(lg)}${pd}${psCard(lg)}${needPanel(lg)}
      <div class="row l-mh" style="margin-top:14px"><h2>소식함</h2><span class="l-chip">${un}</span><button class="cm-go" data-act="m-l-cm">💬 커뮤니티${Fans.isNew && Fans.isNew(w) ? '<i class="l-dot"></i>' : ''}</button><span class="spacer"></span><button class="l-link" data-act="m-readall">모두 읽음</button></div>
      <div class="l-mf">${L.MF.filter(x => x[0] !== 'need' && x[0] !== 'e').map(([k, n]) => `<button class="${mf === k ? 'on' : ''}" data-act="m-mf" data-v="${k}">${k === 'p' ? '구단 · 선수' : n}</button>`).join('')}</div>
      <label class="small l-unread"><input type="checkbox" data-act="m-unread" ${V.un ? 'checked' : ''}> 안 읽은 글만</label>
      <div class="l-feeds">${A.slice(0, 80).map(row).join('') || '<div class="panel small muted">소식이 없다</div>'}</div>`;
  }
  function vArt(lg) {
    const w = lg.G.w; L.mlSort(w); const m = w.mail.find(x => x.id === +V.art); if (!m) { V.page = null; return vHome(lg); } if (!m.read) m.read = true; if (m.lu) luFresh(lg, m); const lun = isNd(m) && m.mk === 'lu';
    const H = lg.G.hall, all = w.mail.filter(x => x === m || !x.spoil), i = all.indexOf(m), k0 = Math.max(0, Math.min(i - 3, all.length - 30)), more = all.slice(k0, k0 + 30), nb = (x, t) => `<button class="btn small" data-act="m-art" data-v="${x ? x.id : ''}" ${x ? '' : 'disabled'}>${t}</button>`, big = (k, v, t, c) => `<button class="btn ${c || ''} block" data-act="${k}" data-v="${v}" style="margin-top:6px">${t}</button>`, pd = m.lu && pendG(lg), mu = !isNd(m) && m.mg1 ? mustNx(lg) : null, left = m.done ? needs(lg).length : 0;
    const nav = `<div class="row l-artnav">${nb(all[i - 1], '‹ 이전 메일')}<span class="tiny muted num">${i + 1} / ${all.length}</span>${nb(all[i + 1], '다음 메일 ›')}</div>`;
    const opts = isNd(m) ? `<div class="tiny" style="margin-top:8px">⏰ 답할 때까지 진행이 멈춘다</div>${lun ? big('m-tab', 'lu', '📋 라인업 고치고 오기') : ''}${m.mk === 'camp' ? '<button class="btn go block" data-act="m-cp" data-k="open" style="margin-top:6px">📝 직접 계획 짜기</button>' : ''}<div class="l-opts">${m.need.opts.map(([k, t], j) => `<button class="btn ${j ? '' : 'go'} block" data-act="m-ans" data-v="${esc(k)}" data-id="${m.id}">${esc(t)}</button>`).join('')}</div>` : m.done ? `<div class="l-chip" style="margin-top:10px">답변: ${esc(m.ans || '')}</div>${m.mk === 'lu' && !left ? '' : big(left ? 'm-need' : 'm-page', '', left ? `다음 답할 연락 (${left}건)` : '홈으로', 'go')}` : '';
    const act = `${m.go ? big('m-tab', m.go, '구단에 요청하러 가기 ›') : ''}${m.hall && H && H.id === m.id ? big('m-hall', 'live', m.hall === 'aw' ? '🎩 시상식 참석하기' : '▶ 지명식 처음부터 보기', 'go') + big('m-hall', 'res', '결과만 보기') : ''}${m.box && lg.cur.myBox && lg.cur.myBox[m.box] ? big('x-lg-box', esc(m.box), '박스스코어 보기') : ''}${m.act === 'l-ps' ? big('m-ps', '', '🍂 가을야구 현황 보기', 'go') : /브리핑|순위/.test(m.title) ? big('m-rank', '', '순위 보기') : ''}${pd && !lun && pd.d === m.date ? big('m-live', '', pd.on ? '▶ 하던 경기 이어서' : '▶ 경기 시작', 'go') + big('m-skip', '', '경기 스킵') + (pd.on ? '' : big('m-tab', 'lu', '📋 라인업 고치기')) : ''}${m.lu && !lun && lg.G.set.lu === 'auto' ? '<div class="tiny muted" style="margin-top:8px">라인업 자동 확정이 켜져 있다. <button class="l-link" data-act="m-opt" data-k="lu" data-v="ask">끄기</button></div>' : ''}`;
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
        h = v === 'i' ? L.clubInfo(w, lx, id) : v === 'r' ? `<div class="panel"><h3>선수단 <span class="tiny muted">이번 시즌 성적</span></h3><div class="seg l-lseg">${[['1', `1군 (${n[0]})`], ['2', `퓨처스 (${n[1]})`]].map(([q, t]) => `<button class="${(k2 ? '2' : '1') === q ? 'on' : ''}" data-act="m-clr" data-v="${q}">${t}</button>`).join('')}</div><div class="l-lutxt">${k2 ? L.clubFut(w, lx, id) : L.clubRoster(w, 'pro', id, T0)}</div></div>` : `<div class="panel lu-panel">${L.luField(T0)}<details style="margin-top:8px" open><summary class="small">타순 · 투수 순서</summary>${L.luText(T0)}</details></div>`; }
    } finally { delete w.lg; delete w.mgMe; }
    return `<div class="l-top"><button class="l-back" data-act="m-page" data-v="">‹ 뒤로</button><b class="l-brand">${esc(tn(lg, id))}</b><span class="spacer"></span></div>${T0 ? `<div class="panel"><div class="small muted">${esc(T0.sub)}</div>${mgOf(lg, id) ? `<div class="small" style="margin-top:4px">🧢 감독 <b>${esc(mgOf(lg, id))}</b></div>` : ''}<div class="seg l-lseg" style="margin-top:8px">${[['g', '라인업'], ['r', '선수단'], ['i', '구단 정보']].map(([k, t]) => `<button class="${v === k ? 'on' : ''}" data-act="m-cvt" data-v="${k}">${t}</button>`).join('')}</div></div>${mActs(h)}` : ''}`;
  }
  const mgOf = (lg, id) => !lg.G.out && id === lg.my ? `${lg.G.name} (나)` : L.realMgr(id);   // 2026-12-23 (사용자 요청): 상대 구단은 실제 감독 이름
  const vClubs = lg => `<div class="panel"><h3>구단 보기 <span class="tiny muted">라인업 · 선수단 · 구단 정보</span></h3><div class="m-clubs">${M.leagueStandings(lg).map(s => `<button class="btn" data-act="m-cv" data-v="${s.id}" style="--team:${esc(team(lg, s.id).color)}">${s.rank}. ${esc(s.name)}<div class="tiny muted">${wl(s)}</div><div class="tiny muted">${esc(mgOf(lg, s.id))}</div></button>`).join('')}</div></div>`;
  const seg = (L0, k) => `<div class="seg l-kseg">${L0.map(([v, t]) => `<button class="${V[k] === v ? 'on' : ''}" data-act="m-seg" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div>`;
  function vKbo(lg) {
    const s = seg([['lg', '리그'], ['cal', '일정'], ['tm', '구단'], ['ps', '가을야구'], ['news', '소식']], 'seg');
    return s + (V.seg === 'cal' ? I().calHTML(lg) : V.seg === 'news' ? I().newsHTML(lg) : V.seg === 'tm' ? vClubs(lg) : V.seg === 'ps' ? mActs(L.psBody(lg.G.w, lg)) : mActs(I().lgLeagueTab(lg)));
  }
  function vTeam(lg) { const r = M.vaultRoom(lg), f = r.n; return `<div class="panel small">1군 선수를 누르면 라인업 자리를, 얼굴을 누르면 기록을 볼 수 있다. ${M.canSign(lg) ? '<b>지금은 보관함 선수를 넣을 수 있다</b> (맨 아래). ' + `이번 겨울 ${r.left}명 더, 모두 ${r.max}명까지.` : `보관함 선수는 1월부터 개막 전까지, 한 해 겨울에 ${r.ymax}명씩 모두 ${r.max}명까지 넣을 수 있다${f ? ` · 지금 ${f}명이 뛰고 있다` : ''}.`}</div>${I().lgCards(lg)}`; }
  function vOffice(lg) {
    const G = lg.G, tr = Math.round(trust(lg)), A = lg.own.concat(Object.keys(lg.cards)).map(id => who(lg, id)).filter(p => p && !p.filler), one = A.filter(p => !M.inFarm(lg, p.id)), av = one.length ? Math.round(one.reduce((a, p) => a + mood(lg, p.id), 0) / one.length) : 60, sad = A.filter(p => mood(lg, p.id) < 50).sort((a, b) => mood(lg, a.id) - mood(lg, b.id)).slice(0, 8), vet = A.filter(p => p.age >= 34 && !p.foreign).sort((a, b) => b.age - a.age).slice(0, 12), ret = (lg.retired || []).slice().reverse(), bar = (v, c) => `<div class="l-bar${c ? ' ' + c : ''}"><i style="width:${v}%"></i></div>`;
    const num = new Set((lg.legends || []).map(x => x.id)), hof = new Set((lg.fame || []).map(x => x.id)), dn = (k, id) => (G.hn || {})[k + id] === lg.year;
    return `<div class="l-roomart">🧢</div><div class="panel"><h3>구단이 보는 나</h3><div class="row l-stat"><span style="width:70px">신뢰도</span>${bar(tr, tr <= CFG.warn ? 'red' : '')}<b class="num" style="width:30px;text-align:right">${tr}</b></div><div class="row l-stat"><span style="width:70px">팀 분위기</span>${bar(av, av < 45 ? 'red' : '')}<b class="num" style="width:30px;text-align:right">${av}</b></div>
        <div class="small" style="margin-top:6px">올해 목표: <b>${esc(GOAL[lg.cur.goal] || '-')}</b> · 계약 ${G.until}년까지</div>${(G.tlog || []).slice(0, 4).map(x => `<div class="tiny muted">${L.mdTxt(x[0])} ${esc(x[2])} ${x[1] > 0 ? '+' : ''}${x[1]}</div>`).join('')}<div class="tiny muted" style="margin-top:4px">신뢰도가 ${CFG.fire}까지 떨어지면 시즌 중에도 해임된다.</div></div>
      <div class="panel"><h3>선수 기분</h3>${sad.length ? sad.map(p => `<div class="row l-hrow" style="gap:8px;align-items:center">${fc(p.id, lg.club.color)}<span style="flex:1"><b>${esc(p.name)}</b> <span class="tiny muted">${esc(pko(p.pos))} · OVR ${ov(p)}${M.inFarm(lg, p.id) ? ' · 퓨처스' : ''}</span></span><span class="small">😤 ${mood(lg, p.id)}</span></div>`).join('') : '<div class="small muted">불만이 있는 선수는 없다.</div>'}${G.prom.map(x => `<div class="small">🤝 ${esc((who(lg, x.id) || {}).name || '')} 기회 약속 — ${L.mdTxt(x.due)}까지${x.n ? ' · 지키는 중' : ''}</div>`).join('')}<div class="tiny muted" style="margin-top:4px">실력이 되는데 못 나가는 선수는 불만이 쌓여 면담을 요청한다.</div></div>
      <div class="panel"><h3>은퇴 제안</h3>${vet.length ? vet.map(p => `<div class="row l-hrow" style="gap:8px;align-items:center">${fc(p.id, lg.club.color)}<span style="flex:1"><b>${esc(p.name)}</b> <span class="tiny muted">${esc(pko(p.pos))} · ${kage(p)}세 · OVR ${ov(p)}</span></span><button class="btn small" data-act="m-retask" data-v="${esc(p.id)}" ${(G.rq || {})[p.id] === lg.year || !canRet(lg) ? 'disabled' : ''}>은퇴 제안</button></div>`).join('') : '<div class="small muted">은퇴를 이야기할 나이의 선수가 없다.</div>'}</div>
      <div class="panel"><h3>은퇴 선수 예우</h3>${ret.length ? ret.slice(0, 12).map(e => { const q = legacy(lg, e), b = (k, on, t) => on ? `<span class="l-chip">${t} ✓</span>` : `<button class="btn small" data-act="m-honor" data-k="${k}" data-v="${esc(e.id)}" ${dn(k, e.id) ? 'disabled' : ''}>${t} 제의</button>`; return `<div class="l-hrow"><b>${esc(e.name)}</b> <span class="tiny muted">${esc(pko(e.pos))} · ${e.num != null ? `${e.num}번 · ` : ''}${e.year} 은퇴 · ${q.yrs}시즌 · WAR ${q.war}</span><div class="row" style="gap:6px;margin-top:5px">${b('num', num.has(e.id), '영구결번')}${b('hof', hof.has(e.id), '명예의 전당')}</div></div>`; }).join('') : '<div class="small muted">우리 구단에서 은퇴한 선수가 나오면 영구결번과 구단 명예의 전당을 제의할 수 있다.</div>'}</div>`;
  }
  function vClub(lg) {
    const G = lg.G, w = G.w, A = w.lfa, F = G.fa, dis = k => reqWhy(lg, k), P = lg.players, own = lg.own.map(id => P[id]).filter(Boolean), fOpen = faOpenIds(lg), op = (L0, id, t) => `<select id="${id}" class="inp" style="flex:1;min-width:0"><option value="">${t}</option>${L0.map(([v, x]) => `<option value="${esc(v)}">${esc(x)}</option>`).join('')}</select>`;
    const box = (k, t, d, h) => { const x = dis(k); return `<div class="panel"><h3>${t}</h3><div class="tiny muted" style="margin-bottom:8px">${d}</div>${x ? `<div class="small muted">🔒 ${esc(x)}</div>` : h}</div>`; }, by = (a, b) => ov(b) - ov(a);
    const fa = A && A.y === String(lg.year) && lg.cur.phase === 'done' && F && F.y === lg.year ? (() => { const q = new Set((A.q || []).map(e => e.id)), mk = x => { const st = F.r[x.id], open = q.has(x.id), me = x.from === lg.my; return `<div class="row l-hrow" style="gap:8px;align-items:center"><span style="flex:1"><b>${esc(x.name)}</b> <span class="tiny muted">${esc(pko(x.pos))} · OVR ${x.ovr} · ${esc(tn(lg, x.from))}</span></span>${!open ? `<span class="tiny muted">${esc((() => { const r = A.rows.find(z => z.id === x.id); return r ? `${tn(lg, r.to)}행` : '잔류'; })())}</span>` : st ? `<span class="tiny">${st === 3 ? '구단이 거절' : '구단이 협상 중'}</span>` : `<button class="btn small" data-act="m-fa" data-v="${esc(x.id)}" ${F.n >= 3 ? 'disabled' : ''}>${me ? '잡아 달라' : '영입 요청'}</button>`}</div>`; }; return `<div class="panel"><h3>💼 ${lg.year} FA 시장</h3><div class="tiny muted">요청은 올겨울 ${Math.max(0, 3 - F.n)}번 남았다. 협상은 구단이 하고 결과는 소식함으로 온다.</div>${A.who.slice().sort((a, b) => (b.from === lg.my) - (a.from === lg.my) || b.ovr - a.ovr).map(mk).join('')}</div>`; })() : '';
    return `<div class="l-roomart l-room-agent">🏢</div>${G.req.filter(r => r.st === 'look').map(r => `<div class="panel l-plan small">🔎 ${esc(reqTxt(lg, r))} — ${L.mdTxt(r.due)}쯤 답이 온다</div>`).join('')}${fa}
      ${box('trade', '🔁 트레이드로 보강', '약한 자리를 말하면 구단이 조건이 맞는 후보를 찾아 온다. 좋은 선수를 받으려면 비슷한 급의 선수를 보내야 한다. 기간은 포스트시즌이 끝난 다음 날부터 이듬해 7월 31일까지다. 보관함 선수는 트레이드 대상이 아니다.', `<div class="row" style="gap:6px">${op(PLIST.map(k => [k, pko(k)]), 'm-pos', '필요한 자리')}<button class="btn" data-act="m-req" data-v="pos">요청</button></div><div class="row" style="gap:6px;margin-top:6px">${op(own.filter(p => !p.foreign && p.tdY !== lg.year && !fOpen.has(p.id)).sort(by).map(p => [p.id, `${p.name} (${pko(p.pos)}, OVR ${ov(p)})`]), 'm-sell', '내보낼 선수')}<button class="btn" data-act="m-req" data-v="sell">요청</button></div>`)}
      ${box('fo', '🌏 외국인 · 아시아쿼터 선수 교체', '바꾸고 싶은 선수를 말하면 구단이 후보를 찾아 온다. 외국인은 3명, 아시아쿼터는 1명까지다. 기간은 1월부터 8월 15일까지다.', `<div class="row" style="gap:6px">${op(own.filter(p => p.foreign).sort(by).map(p => [p.id, `${p.name} (${p.aq ? '아시아쿼터 ' : ''}${pko(p.pos)}, OVR ${ov(p)})`]), 'm-fo', '바꿀 선수')}<button class="btn" data-act="m-req" data-v="fo">요청</button></div>`)}
      <div class="panel"><h3>📣 신인 드래프트</h3><div class="tiny muted" style="margin-bottom:8px">9월 17일. 1라운드에서 뽑아 줬으면 하는 자리를 미리 말해 둔다.</div>${lg.dq && lg.dq.y === lg.year ? `<div class="small muted">올해 드래프트는 끝났다. 1월에 합류한다.</div>` : `<div class="row" style="gap:6px">${op(PLIST.filter(k => k !== 'DH').map(k => [k, pko(k)]), 'm-dr', G.drPos ? `지금 요청: ${pko(G.drPos)}` : '원하는 자리')}<button class="btn" data-act="m-req" data-v="dr">요청</button></div>`}</div>`;
  }
  function vRec(lg) {
    const L0 = lg.mgr ? lg.mgr.log : [], c = k => L0.filter(k).length;
    return `<div class="panel"><h3>🧢 ${esc(lg.G.name)} 감독 경력</h3><div class="l-cells" style="--x:1"><div class="m-cell"><span>시즌</span><b class="num">${L0.length}</b></div><div class="m-cell"><span>우승</span><b class="num">${c(x => x.champ)}</b></div><div class="m-cell"><span>가을야구</span><b class="num">${c(x => x.rank <= 5)}</b></div><div class="m-cell"><span>통산</span><b class="num">${L0.reduce((a, x) => a + x.w, 0)}승</b></div></div>
      ${L0.slice().reverse().map(x => `<div class="l-hrow small">${x.year} · ${esc(x.club || lg.club.name)} · ${x.rank}위 ${x.w}승 ${x.l}패${x.champ ? ' 🏆' : ''} <span class="muted">· 목표 ${esc(GOAL[x.goal] || '-')} ${x.ok ? '✅' : '❌'}</span></div>`).join('') || '<div class="small muted" style="margin-top:8px">첫 시즌이 끝나면 여기에 쌓인다.</div>'}</div>
      ${(lg.legends || []).length || (lg.fame || []).length ? `<div class="panel"><h3>🏅 ${esc(lg.club.name)} 레전드</h3>${(lg.legends || []).map(x => `<div class="l-hrow small"><b class="num">${x.num}번</b> ${esc(x.name)} 영구결번 <span class="muted">(${x.at || x.year})</span></div>`).join('')}${(lg.fame || []).map(x => `<div class="l-hrow small">🏛️ ${esc(x.name)} 구단 명예의 전당 <span class="muted">(${x.at}) · ${x.q.yrs}시즌 WAR ${x.q.war}</span></div>`).join('')}</div>` : ''}
      <button class="btn block" data-act="m-recs" style="margin-bottom:10px">📖 올해 지난 경기 ${lg.G.rec.length}경기 보기</button>${I().clubBookHTML(lg)}${I().histPanel(lg.hist, I().lgFake(lg), id => tn(lg, id), h => `${h.year} · ${h.championName || ''} 우승`)}`;
  }
  const vRecs = lg => `<div class="l-top"><button class="l-back" data-act="m-page" data-v="">‹ 뒤로</button><b class="l-brand">지난 경기</b><span class="spacer"></span><span class="tiny muted">${lg.year}</span></div><div class="panel">${lg.G.rec.slice().reverse().map(x => recRow(lg, x, true)).join('') || '<div class="small muted">아직 치른 경기가 없다.</div>'}</div><div class="tiny muted">🧢 = 승부처에서 내가 지시한 타석</div>`;
  function sizeTxt() { let a = 0, m = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), n = k.length + (localStorage.getItem(k) || '').length; a += n; if (k === 'gg_mgr') m = n; } } catch (e) { } const f = n => (n / 1048576).toFixed(2); return [f(a), f(m), Math.min(100, Math.round(a / 5242880 * 100))]; }
  const LUS = { ask: ['매번 확인'], auto: ['자동 확정'] };
  function luTop(lg) {   // 라인업 탭 위: 확정 방식 · 확정할 메일로 돌아가기
    const m = luNeed(lg), k0 = lg.G.set.lu || 'ask'; return `<div class="panel"><div class="row" style="gap:8px;align-items:center"><b class="small">라인업 확정</b><span class="spacer"></span><div class="seg">${Object.entries(LUS).map(([k, [t]]) => `<button class="${k0 === k ? 'on' : ''}" data-act="m-opt" data-k="lu" data-v="${k}">${t}</button>`).join('')}</div></div><div class="tiny muted" style="margin-top:4px">${k0 === 'auto' ? '저장해 둔 라인업 그대로 경기에 나간다.' : '경기 날마다 소식함으로 확정 메일이 온다. 시리즈 · 날짜 지정 진행은 저장해 둔 라인업으로 이어서 치른다.'}</div>${m ? `<button class="btn go block" data-act="m-art" data-v="${m.id}" style="margin-top:8px">다 고쳤다 — 확정하러 가기 ›</button>` : ''}</div>`;
  }
  function vSet(lg) {
    const s = lg.G.set, sw = (k, O) => `<div class="seg">${Object.entries(O).map(([v, [t]]) => `<button class="${(s[k] || (k === 'nw' ? 'all' : k === 'lu' || k === 'cp' ? 'ask' : '')) === v ? 'on' : ''}" data-act="m-opt" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div>`, [a, m, p] = sizeTxt();
    return `<div class="panel"><h3>라인업 확정</h3><div class="tiny muted" style="margin-bottom:8px">자동 확정을 켜면 저장해 둔 라인업 그대로 경기에 나간다.</div>${sw('lu', LUS)}</div><div class="panel"><h3>캠프 계획</h3><div class="tiny muted" style="margin-bottom:8px">마무리캠프 · 강화캠프 · 스프링캠프에 누구를 보내고 무엇을 훈련할지.</div>${sw('cp', CPS)}</div><div class="panel"><h3>승부처에서 멈추기</h3><div class="tiny muted" style="margin-bottom:8px">가을야구와 순위 싸움처럼 중요한 경기일수록 더 자주 멈춘다.</div>${sw('hl', HL)}</div><div class="panel"><h3>자동 진행 중 소식에서 멈추기</h3><div class="tiny muted" style="margin-bottom:8px">${esc(NWS[s.nw || 'all'][1])}</div>${sw('nw', NWS)}</div><div class="panel"><h3>점수 넘어가는 속도</h3>${sw('spd', SPD)}</div>
      <div class="panel"><h3>저장</h3><div class="small">진행 상황은 이 브라우저에 자동으로 저장된다.</div><div class="row l-stat" style="gap:8px"><div class="l-bar${p > 85 ? ' red' : ''}"><i style="width:${p}%"></i></div><b class="num">${p}%</b></div><div class="tiny muted">이 사이트 저장 공간 약 5MB 중 ${a}MB 사용 · 리그모드 ${m}MB</div></div>
      <div class="panel"><h3>처음부터 다시</h3><div class="tiny muted" style="margin-bottom:8px">지금 리그를 지우고 새로 시작한다. 보관함 선수는 기록과 함께 보관함에 남는다.</div><button class="btn block" data-act="m-reset">🔄 리그모드 초기화</button></div>`;
  }
  function vOut(lg) {
    const O = lg.G.out, pr = powRank(lg); return `<div class="l-wrap">${topBar(lg)}<div class="panel"><div class="l-trophy">📢</div><h2 style="text-align:center">${esc(lg.club.name)} 감독에서 물러났다</h2><div class="small" style="text-align:center">사유: ${esc(O.why)} · ${L.mdTxt(O.d)}</div></div>
      <div class="panel"><h3>감독 제안 ${O.L.length}건</h3>${O.L.map(id => { const s = M.leagueStandings(lg).find(x => x.id === id); return `<div class="l-hrow row" style="gap:8px;align-items:center"><span style="flex:1"><b>${tb(lg, id)}</b><div class="tiny muted">${lg.cur.stand[id].w + lg.cur.stand[id].l ? `지금 ${s.rank}위 ${s.w}승 ${s.l}패 · ` : ''}전력 ${pr.indexOf(id) + 1}위</div></span><button class="btn small go" data-act="m-join" data-v="${id}">맡는다</button></div>`; }).join('') || '<div class="small muted">불러 주는 구단이 없다.</div>'}<div class="tiny muted" style="margin-top:6px">보관함에서 넣은 선수는 새 구단으로 함께 간다.</div></div>
      <button class="btn block" data-act="m-finish">감독 생활을 마친다</button></div>`;
  }
  function vEnd(lg) {
    const L0 = lg.mgr ? lg.mgr.log : [], W = L0.reduce((a, x) => a + x.w, 0), Ls = L0.reduce((a, x) => a + x.l, 0); return `<div class="l-wrap">${topBar(lg)}<div class="panel" style="text-align:center"><div class="l-trophy">🧢</div><h2>${esc(lg.G.name)} 감독, 유니폼을 벗다</h2><div class="small">${lg.G.y0}년부터 ${lg.year}년까지 ${L0.length}시즌 · 통산 ${W}승 ${Ls}패 · 우승 ${L0.filter(x => x.champ).length}회</div><div class="small muted">${lg.G.path.map(([t, y]) => `${y} ${esc(tn(lg, t))}`).join(' → ')}</div></div>${vRec(lg)}<button class="btn go block" data-act="m-reset">새 감독으로 시작하기</button></div>`;
  }
  function pvClub() {   // 구단을 고르기 전에 그 구단 선수들을 미리 본다 (시작하면 이 명단 그대로)
    try {
      if (!V.pv) { const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0 || 1, r = L.kboRost(seed), y = CFG.start; for (const t of r.teams) for (const id of t.roster) if (r.players[id].age == null) r.players[id].age = T.aiAge0(id, r.players[id], y); V.pv = { seed, lg: { my: '__', year: y, teams: r.teams, players: r.players, cards: {}, lineups: {}, hist: [] } }; }
      const lg = V.pv.lg, t = team(lg, V.club); lg.lineups[t.id] = lg.lineups[t.id] || M.autoLineup(t.roster.map(id => lg.players[id])); const T0 = L.luPro({ me: {} }, lg, t.id), P = t.roster.map(id => lg.players[id]).filter(Boolean), ln = f => P.filter(f).sort((a, b) => ov(b) - ov(a)).map(p => `<span class="l-chip">${p.star ? '★' : ''}${esc(p.name)} <span class="muted">${esc(pko(p.pos))} ${L.kAge(p.age)}세 · ${ov(p)}</span></span>`).join(' ');
      return `<div class="panel lu-panel"><h3>${esc(t.name)} 예상 라인업</h3>${L.luField(T0).replace(/data-act="l-pl" data-v="[^"]*"/g, 'data-noop="1"')}<details style="margin-top:8px"><summary class="small">선수단 ${P.length}명 보기</summary><h4>타자</h4><div class="small">${ln(p => !isP(p))}</div><h4>투수</h4><div class="small">${ln(isP)}</div></details></div>`;
    } catch (e) { console.error('구단 미리 보기', e); return ''; }
  }
  function viewCreate() {
    const D = GAME_DATA.teams; if (!V.club) V.club = D[0].id; const sv = V.name || '';
    return `<div class="l-wrap"><div class="l-top"><button class="l-back" data-act="home">‹ 골글</button><b class="l-brand">리그모드</b></div>${I().msgBox()}${V.wiped ? '<div class="panel small">🔄 <b>업데이트로 리그가 새로 시작됩니다</b><br>선수 능력치와 라인업이 크게 바뀌어 하던 리그를 정리했습니다. 보관함 선수와 기록은 그대로 있습니다. 구단을 다시 골라 주세요.</div>' : ''}
      <div class="panel"><h2 style="margin-top:0">KBO 감독이 되어 보자</h2><div class="small">구단 하나를 맡아 라인업을 짜고, 승부처에서 작전을 지시한다. 경기는 점수만 빠르게 지나가다가 승부처에서 멈춘다. 선수 계약과 영입은 구단이 하고, 감독은 구단에 요청한다. 내 보관함 선수도 겨울마다 2명씩, 5명까지 넣을 수 있다.</div></div>
      <div class="panel"><h3>감독 이름</h3><input id="m-name" class="inp" maxlength="8" placeholder="이름 (2~8자)" value="${esc(sv)}" style="width:100%"></div>
      <div class="panel"><h3>맡을 구단</h3><div class="m-clubs">${D.map(t => `<button class="btn ${V.club === t.id ? 'on' : ''}" data-act="m-cl" data-v="${t.id}" style="--team:${esc(t.color)}">${esc(t.name)}</button>`).join('')}</div></div>${pvClub()}<button class="btn go block" data-act="m-create" style="margin-top:12px">감독 시작 ▶</button></div>`;
  }
  // 진행 중: 점수만 빠르게 (랭킹전도 같은 점수판을 쓴다)
  function scoreBox(v, nm0, head) {
      const my = v.mine, n = Math.max(9, v.inn), cell = (t, i) => v.line[t][i] != null ? v.line[t][i] : i === v.inn - 1 && t === v.half ? v.score[t] - v.line[t].reduce((a, b) => a + b, 0) : '', ev = v.log.filter(e => e.pa && e.pa.sc && e.pa.sc.length).slice(-1)[0];
      return `<div class="row"><b>${head}</b><span class="spacer"></span><span class="tiny muted">${v.done ? '경기 종료' : `${v.inn}회${v.half ? '말' : '초'}`}</span></div><div class="m-score"><span>${nm0(0)}</span><b class="num">${v.score[0]} : ${v.score[1]}</b><span>${nm0(1)}</span></div>
        <div class="tbl-scroll"><table class="lg x-line x-wline"><tr><th></th>${Array.from({ length: n }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>R</th></tr>${[0, 1].map(t => `<tr class="${t === my ? 'me' : ''}"><td>${nm0(t)}</td>${Array.from({ length: n }, (_, i) => `<td>${cell(t, i)}</td>`).join('')}<td><b>${v.score[t]}</b></td></tr>`).join('')}</table></div><div class="tiny muted m-ev">${ev ? esc(`${ev.inn}회${ev.half ? '말' : '초'} ${ev.txt}`) : '&nbsp;'}</div>`;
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
    const lg = load(); if (!lg) return viewCreate(); const G = lg.G; if (R && R.on && !R.pause && !R.ov) return fixTxt(vRun(lg)); X.mode = 'lg'; if (V.page === 'cv') return `<div class="l-wrap">${fixTxt(vCv(lg))}</div>${G.out || G.end ? '' : tabBar(lg)}`; if (G.out) return fixTxt(vOut(lg)); if (G.end) return fixTxt(vEnd(lg)); X.mode = 'lg';
    if (V.page === 'cm') return fixTxt(`<div class="l-wrap">${Fans.view(G.w).replace(/data-act="l-/g, 'data-act="m-l-')}</div>${tabBar(lg)}`);
    const b = V.page === 'art' ? vArt(lg) : V.page === 'hall' ? vHall(lg) : V.page === 'camp' ? vCamp(lg) : V.page === 'recs' ? vRecs(lg) : V.tab === 'lu' ? luTop(lg) + I().lgLineupTab(lg) : V.tab === 'kbo' ? vKbo(lg) : V.tab === 'team' ? vTeam(lg) : V.tab === 'office' ? vOffice(lg) : V.tab === 'club' ? vClub(lg) : V.tab === 'rec' ? vRec(lg) : V.tab === 'set' ? vSet(lg) : vHome(lg);
    return `<div class="l-wrap">${topBar(lg)}${progBar(lg)}${I().msgBox()}${fixTxt(b)}</div>${tabBar(lg)}`;
  }
  // ---------- 선수 상세 (인생모드와 같은 화면: 능력치 · 시즌별 성적 · 계약 · 수상) ----------
  const mAct = root => { if (root) root.querySelectorAll('[data-act^="l-pl"]').forEach(e => { e.dataset.act = 'm-' + e.dataset.act; }); };
  function sheet(id) {
    const lg = load(), p = lg && lg.G && !isCard(id) ? lg.players[id] : null; if (!p) return false; const own = lg.own.indexOf(id) >= 0, m = own ? Math.round(mood(lg, id)) : 0;
    const more = own ? `<h4>기분</h4><div class="row l-stat"><div class="l-bar${m < 50 ? ' red' : ''}"><i style="width:${m}%"></i></div><b class="num" style="width:30px;text-align:right">${m}</b></div>${!p.filler && !lg.G.out && lg.cur.phase !== 'post' ? `<button class="btn small block" data-act="m-retask" data-v="${esc(id)}" style="margin-top:12px">👋 은퇴를 제안하기 <span class="tiny muted">(선수가 받아들여야 은퇴한다)</span></button>` : ''}` : '';
    const ok = L.plSheet(lg.G.w, id, more); if (ok) mAct(GG().$modal); return ok;
  }
  const after = () => link(document.querySelector('.l-wrap'));
  function link(root) {   // 화면에 나온 선수 이름을 누를 수 있게
    const lg = load(); if (!root || !lg || !lg.G) return; mAct(root);   // 화면에 이미 있는 선수 단추는 진행 중에도 리그모드 것으로 바꾼다 (안 바꾸면 눌러도 반응이 없었다)
    if (lg.G.end || (R && R.on && !R.pause)) return;
    try { L.linkNames(root, lg.G.w); mAct(root); } catch (e) { console.error('이름 연결', e); }
  }
  // ---------- 누르기 ----------
  const val = id => { const e = document.getElementById(id); return e ? e.value : ''; };
  function click(act, v, el, e) {
    const A = GG(), re = top => { A.render(); if (top) window.scrollTo(0, 0); }, lg = load();
    if (act === 'm-cl') { V.name = val('m-name'); V.club = v; return re(); }
    if (act === 'm-create') { const n = val('m-name').trim(); if (n.length < 2) { X.msg = '감독 이름을 두 글자 이상 적어 주세요'; V.name = n; return re(true); } dropOld(); const g = create(V.club, n, V.pv && V.pv.seed); V.pv = null; X.mode = 'lg'; ModesUI._st.lg = g; V.tab = 'home'; V.page = null; save(); return re(true); }
    if (!lg) return; const G = lg.G, done = top => { save(); re(top); };
    switch (act) {
      case 'm-run': start(); break;
      case 'm-live': start(null, { one: G.mode === 'auto' || (G.mode === 'date' && !(G.tgt > G.w.date)) }); break;
      case 'm-sk': G.set.sk = G.set.sk ? 0 : 1; done(); re(); break;
      case 'm-skip': start(null, { one: 1, skip: 1 }); break;
      case 'm-stop': if (R) { if (R.g) { clearTimeout(R.timer); R.timer = null; R.pause = 1; R.on = 0; V.tab = 'home'; V.page = null; save(true); re(true); } else R.halt = 1; } break;
      case 'm-cv': A.$modal.innerHTML = ''; V.page = 'cv'; V.cid = v; V.cv = null; V.clr = '1'; re(true); break;
      case 'm-cvt': V.cv = v; re(true); break;
      case 'm-clr': V.clr = v; re(); break;
      case 'm-mf': V.mf = v; re(); break;
      case 'm-ps': V.tab = 'kbo'; V.seg = 'ps'; V.page = null; re(true); break;
      case 'm-rank': V.tab = 'kbo'; V.seg = 'lg'; V.page = null; re(true); break;
      case 'm-unread': V.un = !V.un; re(); break;
      case 'm-spd': { const K = Object.keys(SPD); G.set.spd = K[(K.indexOf(G.set.spd) + 1) % K.length]; el.textContent = SPD[G.set.spd][0]; break; }
      case 'm-modes': modeSheet(); break;
      case 'm-close': if (el.classList.contains('overlay') && e.target.closest('.sheet')) break; A.$modal.innerHTML = ''; break;
      case 'm-mode': { if (v === 'date') { const d = val('m-tdate'); if (!(d > G.w.date)) break; G.tgt = d; } G.mode = v; A.$modal.innerHTML = ''; done(); if (!needs(lg).length && !(v === 'auto' && pendG(lg)) && !(R && R.g)) start(); break; }
      case 'm-tab': V.tab = v; V.page = null; V.more = 0; X.lsub = null; re(true); break;
      case 'm-page': V.page = v || null; re(true); break;
      case 'm-cal': V.tab = 'kbo'; V.seg = 'cal'; V.page = null; re(true); break;
      case 'm-seg': V[el.dataset.k] = v; re(); break;
      case 'm-hall': hallClick(lg, v); break;
      case 'm-need': { const m = needs(lg).sort((a, b) => a.id - b.id)[0]; if (m) { V.page = 'art'; V.art = m.id; m.read = true; } re(true); break; }
      case 'm-art': { const m = G.w.mail.find(x => x.id === +v); if (m) { hallStop(); m.read = true; V.page = 'art'; V.art = m.id; save(true); } re(true); break; }
      case 'm-ans': answer(lg, el.dataset.id, v); done(true); break;
      case 'm-readall': for (const m of G.w.mail) if (!m.need || m.done) m.read = true; done(); break;
      case 'm-more': V.more = 1; re(); break;

      case 'm-recs': V.page = 'recs'; re(true); break;
      case 'm-opt': { G.set[el.dataset.k] = v; const m = el.dataset.k === 'lu' && v === 'auto' ? luNeed(lg) : null; if (m) answer(lg, m.id, 'auto'); done(); break; }
      case 'm-fa': faAsk(lg, v); done(); break;
      case 'm-req': {
        const put = (k, o) => { const y = reqWhy(lg, k); if (y) X.msg = y; else { request(lg, k, o); X.msg = '구단에 요청했다. 며칠 뒤 답이 온다.'; } }, p = v === 'pos' ? val('m-pos') : v === 'sell' ? val('m-sell') : v === 'fo' ? val('m-fo') : val('m-dr'); if (!p) break;
        if (v === 'dr') { G.drPos = p; X.msg = `1라운드에서 ${pko(p)}를 뽑아 달라고 요청했다.`; } else put(v === 'fo' ? 'fo' : 'trade', v === 'pos' ? { pos: p } : { id: p }); done(true); break; }
      case 'm-retask': { const p = who(lg, v); if (!p) break; if (!A.armed('m-ret-' + v, el, '한 번 더 누르면 제안한다')) break; A.$modal.innerHTML = ''; retAsk(lg, v); done(true); break; }
      case 'm-cp': { const k = el.dataset.k, y0 = window.scrollY; cpClick(lg, k, v); done(['open', 'ok'].indexOf(k) >= 0); if (['open', 'ok'].indexOf(k) < 0) window.scrollTo(0, y0); break; }
      case 'm-honor': honor(lg, v, el.dataset.k); done(true); break;
      case 'm-join': move(lg, v); V.tab = 'home'; V.page = null; done(true); break;
      case 'm-finish': if (A.armed('m-fin', el, '한 번 더 누르면 감독 생활을 마친다')) { finish(lg); done(true); } break;
      case 'm-reset': if (A.armed('m-reset', el, '한 번 더 누르면 지운다')) { const vv = I().vault(); M.resetLives(lg, vv); if (!G.end) I().keepMgr(lg, vv); I().saveVault(vv); X.mode = 'lg'; ModesUI._st.lg = null; A.store.del('gg_mgr'); if (R) clearTimeout(R.timer); R = null; V.tab = 'home'; V.page = null; X.msg = ''; re(true); } break;
      default: if (/^m-l-/.test(act)) { const a = act.slice(2); if (a === 'l-pg-x') { V.page = null; return re(true); } if (a === 'l-pl') { if (!sheet(v) && isCard(v)) I().cardSheet(v); break; } if (a === 'l-pl-x') { if (e.target === el || el.tagName === 'BUTTON') L.psBack(); break; } if (a === 'l-cm') V.page = 'cm'; const y = Fans.click(G.w, a, v); re(y === true); if (typeof y === 'number') window.scrollTo(0, y); }
    }
  }
  document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el || !/^m-/.test(el.dataset.act)) return; click(el.dataset.act, el.dataset.v, el, e); });
  window.addEventListener('pagehide', () => { if (R) save(true); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && R && R.g) save(true); });
  setTimeout(() => { try { dropOld(); } catch (e) { console.error(e); } }, 0);
  return { view, save, sheet, after, link, eng: { decide, half, jWrap, jBack, scoreBox, HL, SPD }, _t: { cpAsk, cpEnd, cpGo, cpAuto, load, create, start, advance, tick, answer, needs, move, fire, roll, draft, request, tradeFind, tradeDo, foFind, foDo, retAsk, honor, legacy, openFa, faAsk, take, toWorld, fromWorld, weekly, moods, powRank, setGoal, beginGame, half, endGame, decide, story, dropOld, finish, V, CFG, R: () => R, setR: r => { R = r; } } };
})();
window.Mgr = Mgr;
