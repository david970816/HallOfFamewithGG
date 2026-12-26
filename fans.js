// ================================================================
// 인생모드 팬 커뮤니티 (빌드 102: 게시판 하나 — 리그 소식과 그 반응만)
//   소식: 트레이드 · FA · 재계약 · 뉴스 · 감독 · 외국인 · 그 주에 잘한 선수 · 시상/우승 · 내 큰 소식
//   일이 생기면 글감(fact)만 작게 적어 두고, 글은 커뮤니티를 열 때 · 댓글은 글을 열 때 만든다 (진행 속도에 영향 없음)
//   한 번 쓴 문장은 적어 뒀다가 가장 오래 안 쓴 것부터 다시 쓴다. 문장은 fans-text.js
//   저장: st.cm { v 2, f 글감, hot 잘한 경기 후보, p 글, mem 문장별 마지막 순번, one 처리한 글감, reg 단골, ... }
// ================================================================
const Fans = (() => {
  const X = window.FAN_TEXT, WV = { '-': 'n', '+': 'p', '#': 's', '@': 'o', '!': 'j' };
  const C0 = { posts: 60, facts: 60, gap: 500, week: 3, hotMin: 8, hotKeep: 8, days: 45 };
  let E = null;   // life.js가 넣어 주는 도구
  const fresh0 = () => ({ v: 2, f: [], hot: [], p: [], n: 0, q: 0, i: 0, one: 0, mem: {}, reg: {} });
  function cmOf(st) {   // 예전 저장(팀별 게시판)은 이적·감독 같은 글감만 가져오고 나머지는 비운다
    const c = st.cm; if (c && c.v === 2) return c; const n = st.cm = fresh0();
    if (c && c.f) { n.f = c.f.filter(f => f.k !== 'g' && f.k !== 'm'); n.i = c.i || 0; } return n;
  }
  const rnd = (R, a, b) => a + Math.floor(R() * (b - a + 1)), one = (R, L) => L[Math.floor(R() * L.length)];
  const f3 = v => v.toFixed(3).replace(/^0/, ''), ip = o => `${Math.floor(o / 3)}${o % 3 ? '.' + (o % 3) : ''}`;
  const nextR = (st, tag) => E.rng(st, 'cm|' + tag + '|' + (++cmOf(st).q));

  // ---------------- 문장 고르기 ----------------
  const BK = {};
  const h36 = s => (E.hash(s) >>> 0).toString(36);
  const slotsOf = t => (t.match(/\[([A-Za-z0-9]+)\]/g) || []).map(x => x.slice(1, -1));
  function lines(txt) { return txt.split('\n').map(s => s.trim()).filter(Boolean).map(s => { const w = WV[s[0]] || '', t = w ? s.slice(1) : s; return { w, t, h: h36(s), s: slotsOf(t) }; }); }
  function bank(g, k) { const id = g + '.' + k; if (!BK[id]) BK[id] = X[g] && X[g][k] ? lines(X[g][k]) : []; return BK[id]; }
  function say(R, raw, ctx) {
    let t = raw.replace(/\}(이|가|은|는|을|를|과|와|으로|로)(?=[\s,.!?]|$)/g, (m, j) => '}' + JP[j]), g = 0; while (/\{[^{}]*\}/.test(t) && g++ < 30) t = t.replace(/\{([^{}]*)\}/, (m, a) => one(R, a.split('|')));
    return E.jo(t.replace(/\[([A-Za-z0-9]+)\](?:이(?=지|다|면|네|라|냐|고))?/g, (m, k) => ctx[k] == null ? m : ctx[k] + (m.slice(-1) === '이' && E.bat(String(ctx[k])) ? '이' : '')).replace(/\\n/g, '\n')).trim();
  }
  const JP = { 이: '이(가)', 가: '이(가)', 은: '은(는)', 는: '은(는)', 을: '을(를)', 를: '을(를)', 과: '과(와)', 와: '과(와)', 으로: '(으)로', 로: '(으)로' };
  const fits = (x, ctx) => x.s.every(k => ctx[k] != null && ctx[k] !== '');   // 칸이 다 차야 쓴다
  function pick(st, L, ctx, R, o) {   // 가장 오래 안 쓴 문장들 가운데 하나. gap = 이만큼은 다른 문장이 지나가야 다시 쓴다
    const cm = cmOf(st); o = o || {};
    const A = L.filter(x => !(o.used && o.used.has(x.h)) && !(o.no && o.no.test(x.t)) && fits(x, ctx) && (!o.gap || !cm.mem[x.h] || cm.n - cm.mem[x.h] >= o.gap)); if (!A.length) return null;
    A.sort((a, b) => (cm.mem[a.h] || 0) - (cm.mem[b.h] || 0));
    const x = A[Math.floor(R() * Math.max(1, Math.ceil(A.length * 0.35)))];
    cm.mem[x.h] = ++cm.n; if (o.used) o.used.add(x.h); return x;
  }

  // ---------------- 닉네임 · 단골 ----------------
  function nick(st, tid, R) {
    const N = X.NICK, u = R(), tn = tid ? E.tName(st, tid) : null;
    if (u < 0.38) return one(R, N.a) + one(R, N.b) + (R() < 0.35 ? rnd(R, 2, 99) : '');
    if (u < 0.62) return one(R, N.h) + (R() < 0.25 ? rnd(R, 2, 99) : '');
    if (u < 0.8 && tn) return one(R, N.t).replace('[T]', tn) + (R() < 0.3 ? rnd(R, 2, 99) : '');
    const ps = tn && roster(st, tid); if (ps && ps.length) return one(R, N.p).replace('[P]', one(R, ps.slice(0, 16)).name);
    return one(R, N.a) + one(R, N.b) + rnd(R, 2, 99);
  }
  function regs(st, tid) {   // 성격이 정해진 단골: 모두가 보는 글 16명 · 팀마다 16명 [닉네임, 성격]
    const cm = cmOf(st), b = tid || '*'; if (cm.reg[b]) return cm.reg[b];
    const R = E.rng(st, 'cmreg|' + b), used = new Set(), out = [];
    for (const w of 'nnnpppssoojjxxxx') { let n, g = 0; do n = nick(st, tid, R); while (used.has(n) && g++ < 9); used.add(n); out.push([n, w === 'x' ? '' : w]); }
    return (cm.reg[b] = out);
  }
  function who(st, tid, w, R, not) {
    if (R() < 0.5) { const L = regs(st, tid).filter(x => (w ? x[1] === w : true) && !(not && not.has(x[0]))); if (L.length) return one(R, L)[0]; }
    return nick(st, tid, R);
  }
  function roster(st, tid) {
    const lg = E.proLg(st), t = lg && lg.teams.find(x => x.id === tid); if (!t) return [];
    return t.roster.map(id => lg.players[id]).filter(p => p && p.r).map(p => ({ name: p.name, o: E.ovr(p) })).sort((a, b) => b.o - a.o);
  }

  // ---------------- 글감 모으기 (경기·사건이 생길 때) ----------------
  function add(st, f) { const cm = cmOf(st); f.i = ++cm.i; cm.f.push(f); if (cm.f.length > C0.facts) cm.f.splice(0, cm.f.length - C0.facts); return f; }
  const wkOf = d => { const t = new Date(d + 'T00:00:00Z'); return Math.floor((t / 864e5 + 3) / 7); };   // 월요일에 시작하는 주
  // 그 주에 잘한 선수 후보: 4안타 · 2홈런 · 5타점 · 사이클링 · 7이닝 무실점 · 10탈삼진 · 완투/완봉. 한 주에 몇 명만 남긴다
  function onBox(st, lg, box, date, post) {
    if (!st || st.plgQuiet || !box || !box.b || !box.p) return;
    const cm = cmOf(st), cur = lg.cur, nm = id => id === 'ME' ? E.me(st) : (E.M.lgPlayer(lg, id) || {}).name || '', S = id => cur.stats[id] || { b: {}, p: {} };
    for (const t of [0, 1]) {
      const tid = t ? box.h : box.a, put = (r, sc, k, v) => {
        if (post) sc += 2; if (box.win === tid) sc += 0.5; const me = r[0] === 'ME' ? 1 : 0; if (sc < C0.hotMin && !(me && sc >= 6)) return;
        cm.hot.push(Object.assign({ d: date, w: wkOf(date), sc, k, t: tid, o: t ? box.a : box.h, s: t ? [box.sc[1], box.sc[0]] : box.sc.slice(), n: nm(r[0]), rn: post ? `${post.r.name} ${post.gi}차전` : undefined }, me ? { me: 1 } : {}, v));
      };
      for (const r of box.b[tid] || []) {
        const [ab, h, d, tr, hr, rbi] = [r[3], r[4], r[5] || 0, r[6] || 0, r[7], r[11]], cyc = d && tr && hr && h - d - tr - hr > 0;
        const sc = (h >= 4 ? 8 + (h - 4) * 5 : h === 3 ? 4 : 0) + (hr >= 2 ? 8 + (hr - 2) * 8 : hr ? 1.5 : 0) + (rbi >= 5 ? 7 + (rbi - 5) * 1.5 : rbi >= 3 ? 1 : 0) + (cyc ? 25 : 0); if (sc < 6) continue;
        const s = S(r[0]).b; put(r, sc, cyc ? 'cyc' : hr >= 2 ? 'hr' : h >= 4 ? 'hit' : rbi >= 5 ? 'rbi' : h >= 3 ? 'hit' : 'hr', { b: [ab, h, hr, rbi, s.AB && !post ? f3(s.H / s.AB) : 0, post ? 0 : s.HR || 0] });
      }
      const P = box.p[tid] || [];
      for (const r of P) {
        const [o, er, k] = [r[1], r[10] != null ? r[10] : r[4], r[6]], cg = P.length === 1 && o >= 24;
        const sc = (cg ? r[4] ? 9 : 16 : 0) + (o >= 21 && !r[4] ? 8 + (o - 21) / 3 * 2 : o >= 18 && er <= 1 ? 5 : 0) + (k >= 10 ? 8 + (k - 10) * 2 : k >= 8 ? 1.5 : 0); if (sc < 6) continue;
        const s = S(r[0]).p; put(r, sc, cg ? r[4] ? 'cg' : 'sho' : k >= 10 ? 'pk' : 'pit', { p: [o, er, k, r[5], r[11], s.outs && !post ? (s.ER * 27 / s.outs).toFixed(2) : 0] });
      }
    }
    const w = wkOf(date), H = cm.hot.filter(x => x.w === w).sort((a, b) => b.sc - a.sc), drop = new Set(H.filter(x => !x.me && !x.u).slice(C0.hotKeep));
    if (drop.size || cm.hot.length > 40) cm.hot = cm.hot.filter(x => !drop.has(x) && x.w >= w - 4);
    if (post && cur.phase === 'done' && cur.champion) { const r = cur.post.rounds[cur.post.rounds.length - 1]; add(st, { k: 'champ', d: date, t: cur.champion, l: cur.champion === r.hi ? r.lo : r.hi, y: lg.year }); }
  }
  function ev(st, k, o) { if (!st || st.plgQuiet) return; add(st, Object.assign({ k, d: st.date }, o)); }
  function pop(st, o) {   // 내 큰 소식 (화면 가득 뜨는 소식과 같은 때)
    const m = { DEBUT: 'debut', 'ALL-STAR': 'as', 'TEAM KOREA': 'nat', CONTRACT: 'sign' }[o.k], t = st.lg ? st.lg.my : o.team || (st.offer && st.offer.team) || (st.draft && st.draft.team); if (!m || !t) return;
    ev(st, 'me', { e: m, t, x: o.m || o.t });
  }
  function news(st, title) {   // 내 소식 메일 제목에서
    const t = st.lg && st.lg.my; if (t && /^통산 |1군 첫 (홈런|승|세이브)/.test(title)) ev(st, 'me', { e: 'mile', t, x: title.replace(/[^0-9가-힣 ]/g, '').trim() });
  }

  // ---------------- 글 만들기 ----------------
  const KIND = { trade: '트레이드', fa: 'FA', stay: '재계약', rm: '뉴스', rmm: '뉴스', mgr: '감독', fo: '외국인', hot: '활약', aw: '시상식', champ: '우승', inj: '부상', flow: '선수단', youth: '유망주', me: '내 소식' };
  const PRESS = ['야구속보', '오늘의야구', '스토브리그통신', '야구소식통', '더그아웃뉴스', '기록실', '이적시장알림'];
  // o: g 묶음(N 소식 · P 반응) · k 종류 · t 이 글을 쓴 팬의 팀(반응 글) · at 시각 · d 날짜 · c 댓글 묶음 · w 분위기 · big 관심도
  function post(st, key, ctx, o) {
    const cm = cmOf(st), R = nextR(st, key), nw = o.g === 'N', x = o.raw ? { t: o.raw, w: '', s: [] } : pick(st, bank(o.g, key), ctx, R); if (!x) return null;
    const [t0, b0] = x.t.split(" || "), big = o.big || 1, t = o.raw ? E.jo(t0) : say(R, t0, ctx), bd = b0 ? (o.raw ? E.jo(b0) : say(R, b0, ctx)) : "";
    const c = Math.max(3, Math.round(rnd(R, 5, 13) * Math.min(1.5, big))), u = Math.round(Math.pow(R(), 2.2) * 90 * big + R() * 8);
    const p = { i: ++cm.i, kd: o.k, d: o.d, m: Math.min(1435, Math.round(o.at)), n: nw ? one(R, PRESS) : who(st, o.t, x.w, R), t, x: bd, k: o.c, w: o.w || 'N', f: Object.assign({}, ctx), c, u, v: 60 + c * rnd(R, 9, 22) + u * rnd(R, 6, 15) };
    if (!nw && o.t) p.tm = o.t; if (nw) p.nw = 1; cm.p.push(p); return p;
  }
  // 소식 하나 + 반응 몇 개. N: [묶음, 원문?] · RS: [[팀, 묶음, 댓글 묶음, 분위기, 칸], …]
  function story(st, f, k, N, ctx, cs, RS, o) {
    const R = nextR(st, 'e' + (f.i || f.n)), at = (o && o.at) || rnd(R, 560, 1180), big = (o && o.big) || 1.3;
    if (N) post(st, N[0], ctx, { g: 'N', raw: N[1], k, d: f.d, at, c: cs, big });
    let m = at; for (const r of RS) { m += rnd(R, 6, 45); post(st, r[1], Object.assign({}, ctx, { T: E.tName(st, r[0]) }, r[4]), { g: 'P', k, t: r[0], d: f.d, at: m, c: r[2] || cs, w: r[3], big: big * 0.9 }); }
  }
  function evPosts(st, f) {
    const tn = id => E.tName(st, id), my = st.lg ? st.lg.my : st.fav, mine = t => t === my;
    if (f.k === 'trade') { const x = { T: tn(f.a), O: tn(f.b), OUT: f.ag, IN: f.bg, WHY: f.wa }; story(st, f, 'trade', ['trade'], x, ['trade'], [[f.a, 'trade'], [f.b, 'trade', null, 'N', { OUT: f.bg, IN: f.ag, O: tn(f.a), WHY: f.wb }]], { big: mine(f.a) || mine(f.b) ? 1.7 : 1.4 }); }
    else if (f.k === 'fa') {
      const x = { F: f.n, CT: f.ct, FR: tn(f.from), TO: tn(f.to) };
      if (f.from === f.to) story(st, f, 'stay', ['fastay'], Object.assign(x, { T: x.FR }), ['fastay'], f.o >= 74 || mine(f.from) ? [[f.from, 'fastay']] : []);
      else story(st, f, 'fa', ['fa'], Object.assign(x, { T: x.TO }), ['fa'], [[f.to, 'facome', null, 'W'], [f.from, 'fagone', null, 'L']], { big: f.o >= 80 ? 1.7 : 1.3 });
    }
    else if (f.k === 'rm') { const to = tn(f.t), x = { F: f.n, FR: tn(f.from), TO: to, T: to }, home = f.t === f.from; story(st, f, 'rm', ['rm', f.h], home ? Object.assign(x, { TO: undefined }) : x, ['rmfa'], home ? [] : [[f.t, 'rmfa']].concat(f.o >= 77 || mine(f.from) ? [[f.from, 'rmlose', null, 'L']] : [])); }
    else if (f.k === 'rmm') story(st, f, 'rmm', ['rmm', f.h], { MN: f.m, T: tn(f.t) }, ['rmm'], [[f.t, 'rmmg', null, 'L']]);
    else if (f.k === 'fire' || f.k === 'hire') story(st, f, 'mgr', [f.k], { MN: f.m, EV: f.x, T: tn(f.t) }, ['mgr'], [[f.t, f.k]], { big: 1.5 });
    else if (f.k === 'miv') { const v = f.e === 'kept' || f.e === 'broke'; story(st, f, 'mgr', [v ? 'mivv' + f.e : 'miv'], { MN: f.m, EV: f.x, T: tn(f.t) }, ['miv' + f.e], [[f.t, 'miv' + f.e, null, f.e === 'broke' ? 'L' : f.e === 'kept' ? 'W' : 'N']], { big: v ? 1.5 : 1.3 }); }   // 감독 인터뷰 (빌드 128)
    else if (f.k === 'mgre') story(st, f, 'stay', ['mgre'], { YR: f.y, LS: f.x }, ['mgr'], []);
    else if (f.k === 'fo') story(st, f, 'fo', ['fo'], { OUT: f.out, IN: f.in, EV: f.x, T: tn(f.t) }, ['fo'], [[f.t, 'fo']]);
    else if (f.k === 'fonew') story(st, f, 'fo', ['fonew'], { YR: f.y, LS: f.x }, ['fo'], (f.top || []).map(r => [r[0], 'fonew', null, 'N', { IN: r[1] }]));
    else if (f.k === 'fore') story(st, f, 'stay', ['fore'], { YR: f.y, LS: f.x }, ['fo'], []);
    else if (f.k === 'fogo') story(st, f, 'fo', ['fogo'], { F: f.n, EV: f.x, T: tn(f.t) }, ['fogo'], [[f.t, 'fogo', null, 'L']]);
    else if (f.k === 'foback') story(st, f, 'fo', ['foback'], { F: f.n, EV: f.x, FR: f.from === f.t ? undefined : tn(f.from), T: tn(f.t) }, ['foback'], [[f.t, 'foback', null, 'W']].concat(f.from !== f.t ? [[f.from, 'fobacklose', null, 'L', { O: tn(f.t) }]] : []));
    else if (f.k === 'forts') story(st, f, 'fo', ['forts'], { YR: f.y, HL: f.a || '없음', RL: f.b || '없음' }, ['forts'], my ? [[my, 'forts']] : []);
    else if (f.k === 'flow') { const up = f.e === 'hot' || f.e === 'up'; story(st, f, 'flow', ['fl' + f.e], { F: f.n, EV: f.x || undefined, T: tn(f.t) }, [up ? 'flup' : 'fldn'], mine(f.t) || f.o >= 82 ? [[f.t, 'fl' + f.e, null, up ? 'W' : 'L']] : [], { big: mine(f.t) ? 1.4 : 1.1 }); }
    else if (f.k === 'youth') story(st, f, 'youth', [f.e], { EV: f.x, HL: f.hl }, [f.e], my ? [[my, f.e]] : [], { big: 1.4 });
    else if (f.k === 'ext') story(st, f, 'stay', ['ext'], { F: f.n, CT: f.x, T: tn(f.t) }, ['ext'], f.o >= 78 || mine(f.t) ? [[f.t, 'ext', null, 'W']] : [], { big: mine(f.t) ? 1.5 : 1.2 });
    else if (f.k === 'wnews') story(st, f, 'champ', ['wnews'], { EV: f.x, HL: f.hl, T: tn(f.t) }, ['wnews'], [[f.t, 'wnews', null, 'W']], { at: 1310, big: 1.6 });
    else if (f.k === 'inj') story(st, f, 'inj', [f.tj ? 'injtj' : 'inj'], { F: f.n, EV: f.x, T: tn(f.t) }, ['inj'], [[f.t, 'inj', null, 'L']].concat(mine(f.t) && f.o >= 72 ? [[f.t, 'inj', null, 'L']] : []), { big: mine(f.t) ? 1.6 : 1.2 });
    else if (f.k === 'aw') { const x = { MV: f.mv, RO: f.ro, PO: f.po, YR: f.y }; story(st, f, 'aw', ['aw'], x, ['award'], my ? [[my, 'award']] : [], { big: 1.6 }); }
    else if (f.k === 'champ') { const x = { YR: f.y, T: tn(f.t), O: tn(f.l), P: (roster(st, f.t)[0] || {}).name }; story(st, f, 'champ', ['champ'], x, ['champ'], [[f.t, 'champ', null, 'W'], [f.t, 'champ', null, 'W'], [f.l, 'kslost', ['kslost'], 'L']], { at: 1290, big: 1.8 }); }
    else if (f.k === 'me') mePosts(st, f, tn);
  }
  function mePosts(st, f, tn) {
    const s = st.lg && st.lg.cur && st.lg.cur.stats.ME, x = { ME: E.me(st), EV: f.x, T: tn(f.t), MS: s ? E.msTxt(s) : undefined }, o = { big: 1.5 };
    if (f.e === 'move') { if (!/FA/.test(f.x)) story(st, f, 'me', ['memove'], x, ['mebig'], [[f.t, 'meev_join', null, 'W'], [f.from, 'meev_leave', ['meleave'], 'L']], o); return; }   // FA 이적은 FA 소식으로 나간다
    if (f.e === 'resign') return story(st, f, 'stay', ['mesign'], x, ['mebig'], [[f.t, 'resign']], o);
    const k = { sign: 'meev_join', maw: 'meev_mile', debut: 'meev_debut', defy: 'meev_defy', as: 'meev_as', nat: 'meev_nat', mile: 'meev_mile' }[f.e]; if (!k) return;
    const bad = f.e === 'defy'; story(st, f, 'me', /mile|maw/.test(f.e) ? ['me'] : null, x, [bad ? 'mesad' : 'mebig'], [[f.t, k, null, bad ? 'L' : 'W']].concat(bad ? [[f.t, k, null, 'L']] : []), o);
  }
  function hotPosts(st, h) {   // 그 주에 잘한 선수
    const x = { T: E.tName(st, h.t), O: E.tName(st, h.o), SC: `${h.rn ? h.rn + ' ' : ''}${E.mdTxt(h.d)} ${E.tName(st, h.t)} ${h.s[0]}:${h.s[1]} ${E.tName(st, h.o)}`, rs: h.s[0], os: h.s[1] }, put = (k, v) => { if (v) x[k] = v; };
    if (h.b) { const b = h.b; x.P = h.n; x.hAB = b[0]; x.hH = b[1]; put('hHR', b[2]); put('hRBI', b[3]); put('hAVG', b[4]); put('hsHR', b[5]); x.LN = `${b[0]}타수 ${b[1]}안타${b[2] ? ` ${b[2]}홈런` : ''}${b[3] ? ` ${b[3]}타점` : ''}`; }
    else { const p = h.p; x.sp = h.n; x.spip = ip(p[0]); x.spr = p[1]; put('spk', p[2]); put('spbb', p[3]); put('spnp', p[4]); put('spera', p[5]); x.LN = `${ip(p[0])}이닝 ${p[1]}자책 ${p[2]}탈삼진`; }
    if (h.me) { x.ME = h.n; x.ML = x.LN; const s = st.lg && st.lg.cur.stats.ME; if (s) x.MS = E.msTxt(s); }
    const rb = h.me ? 'meg' : h.p ? 'spg' : h.b[2] >= 2 ? 'hrs' : 'hero', c = h.me ? 'meg' : h.p ? 'spg' : 'hero';
    story(st, h, 'hot', [h.k], x, [h.me ? 'meg' : c], h.me || h.sc >= 12 || h.t === (st.lg && st.lg.my) ? [[h.t, rb, [c], 'W']] : [], { at: 1300 + (E.hash(h.n + h.d) >>> 0) % 70, big: h.me ? 1.5 : 1.2 });
  }
  // 커뮤니티를 열 때: 지난번에 연 뒤로 쌓인 글감으로 글을 만든다
  function fill(st) {
    const cm = cmOf(st), last = cm.one || 0, lim = E.addDays(st.date, -C0.days);
    const seen = f => !f.sp || (st.drSeen || {})[f.sp] || f.d < st.date, hid = cm.f.find(f => f.i > last && !seen(f)), top = hid ? hid.i - 1 : cm.f.length ? cm.f[cm.f.length - 1].i : last;   // 아직 안 본 시상식 결과는 미룬다
    for (const f of cm.f.filter(f => f.i > last && f.i <= top && f.d >= lim)) evPosts(st, f);
    cm.one = Math.max(last, top); cm.f = cm.f.filter(f => f.i > cm.one);
    const W = {}; for (const h of cm.hot) if (h.d >= lim) (W[h.w] = W[h.w] || []).push(h);
    for (const w in W) { let left = C0.week - W[w].filter(h => h.u && !h.me).length; for (const h of W[w].filter(h => !h.u).sort((a, b) => b.sc - a.sc)) { if (!h.me && left-- <= 0) continue; h.u = 1; hotPosts(st, h); } }
    cm.p = sortP(cm.p).slice(0, C0.posts);
    const K = Object.keys(cm.mem); if (K.length > 1500) for (const k of K) if (cm.n - cm.mem[k] > 4000) delete cm.mem[k];
  }
  const sortP = L => L.sort((a, b) => a.d === b.d ? b.m - a.m || b.i - a.i : a.d < b.d ? 1 : -1);

  // ---------------- 댓글 ----------------
  const OPEN = ['아니 ', '솔직히 ', '근데 ', '하 '];
  function dress(R, t, n, w, mood) {   // 사람마다 다른 말버릇
    if (w === 'o' || t.length > 46) return t; const k = E.hash(n) % 9;
    if (k === 1 && !/[ㅋ?!.~]$/.test(t)) return t + ' ' + 'ㅋ'.repeat(rnd(R, 2, 5));
    if (k === 2 && !/[?!.~ㅋ]$/.test(t)) return t + '..';
    if (k === 3 && mood === 'L' && !/[ㅋ?!.]$/.test(t)) return t + ' ㅠㅠ';
    if (k === 4 && !/[?!.ㅋ]$/.test(t)) return t + '!';
    if (k === 5 && w === 'n' && R() < 0.5 && !/^(아니|와|근데|솔직히|진짜|일단|나|흠|오|아|ㅋ|[[(0-9])/.test(t)) return one(R, OPEN) + t;
    return t;
  }
  function comments(st, p) {
    const cm = cmOf(st), R = nextR(st, 'c' + p.i), used = new Set(), out = [], ctx = p.f || {}, ppl = new Set([p.n]), main = bank('C', (p.k || [])[0]), no = p.nw ? /우리(?! (집|형|엄마|아빠|고양이|동네|회사|애))/ : null;   // 소식 글에는 여러 팀 팬이 모이니 '우리 팀' 말투를 뺀다
    const put = (n, t, w, dp, ap) => { ppl.add(n); out.push([n, dress(R, t, n, w, p.w), Math.round(Math.pow(R(), 3) * (dp ? 14 : 46) * (p.u > 40 ? 1.8 : 1)), dp || 0, ap ? 1 : 0]); };
    const pk = (L, gap) => pick(st, L, ctx, R, { used, gap, no });
    let g = 0; while (out.length < p.c && g++ < p.c * 2) {
      const x = pk(main, C0.gap) || pk(main, 130) || (out.length < 4 ? pk(main, 0) : null); if (!x) break;
      const n = who(st, p.tm, x.w, R, ppl); put(n, say(R, x.t, ctx), x.w, 0);
      let w = x.w, q = R() < 0.35 ? 1 : 0, prev = n;   // 답글: 앞사람 성격에 맞춰 · 가끔 글쓴이가 온다
      while (q-- > 0 && out.length < p.c) {
        const ap = !p.nw && R() < 0.13, y = pk(bank('R', ap ? 'op' : w || 'x'), C0.gap); if (!y) break;
        const n2 = ap ? p.n : who(st, p.tm, '', R, ppl); put(n2, say(R, y.t, ctx), y.w, 1, n2 === p.n); prev = n2; w = '';
      }
    }
    p.C = out; p.c = out.length; delete p.f;
  }
  function open(st, id) {
    const p = cmOf(st).p.find(x => x.i === +id); if (!p) return null;
    if (!p.C) comments(st, p); if (!p.r) { p.r = 1; p.v++; } return p;
  }

  // ---------------- 화면 ----------------
  const UI = { p: null, n: 20, y: 0 };
  const esc = s => E.esc(s);
  const tm = (st, p) => p.d === st.date ? `${String(Math.floor(p.m / 60)).padStart(2, '0')}:${String(p.m % 60).padStart(2, '0')}` : `${p.d.slice(5, 7)}.${p.d.slice(8)}`;
  const chip = (st, p) => `<i class="cm-b k-${p.kd}">${esc(KIND[p.kd] || '소식')}</i>`, by = (st, p) => `${p.tm ? `${esc(E.tName(st, p.tm))} 팬 · ` : ''}${esc(p.n)}`;
  function enter(st) { UI.lid = st.lid; UI.p = null; UI.n = 20; fill(st); }
  const list = st => cmOf(st).p;
  function row(st, p) { return `<button class="cm-row${p.r ? ' read' : ''}" data-act="l-cmp" data-v="${p.i}"><span class="cm-t">${chip(st, p)}${p.u >= 90 ? '<i class="cm-hot">HOT</i>' : ''}${esc(p.t)} <b>[${p.c}]</b></span><span class="cm-m">${by(st, p)} · ${tm(st, p)} · 조회 ${p.v.toLocaleString()} · 추천 ${p.u}</span></button>`; }
  function view(st) {
    const p = UI.p && open(st, UI.p);
    if (p) {
      const best = p.C.filter(c => !c[3]).sort((a, b) => b[2] - a[2])[0], li = list(st), i = li.findIndex(x => x.i === p.i), nb = (x, t) => `<button class="btn small" data-act="l-cmp" data-v="${x ? x.i : ''}" ${x ? '' : 'disabled'}>${t}</button>`;
      return `<div class="l-top"><button class="l-back" data-act="l-cmx">‹ 글 목록</button><span class="spacer"></span><span class="tiny muted">커뮤니티</span></div>
        <div class="panel cm-post"><div>${chip(st, p)}</div><h2>${esc(p.t)}</h2><div class="cm-m">${by(st, p)} · ${p.d === st.date ? '오늘 ' : ''}${tm(st, p)} · 조회 ${p.v.toLocaleString()}</div><div class="cm-x">${esc(p.x).replace(/\n/g, '<br>')}</div>
        <div class="cm-up"><button class="btn${p.me ? ' go' : ''}" data-act="l-cmu" data-v="${p.i}">👍 추천 ${p.u}</button></div></div>
        <div class="panel cm-cs"><h3>댓글 ${p.C.length}</h3>${p.C.map(c => `<div class="cm-c${c[3] ? ' re' : ''}"><div class="cm-n"><b>${esc(c[0])}</b>${c[4] ? '<i class="cm-op">글쓴이</i>' : ''}${c === best && c[2] >= 12 ? '<i class="cm-hot">BEST</i>' : ''}<span>${c[2] ? '👍 ' + c[2] : ''}</span></div><div>${esc(c[1])}</div></div>`).join('')}</div>
        <div class="row l-artnav">${nb(li[i - 1], '‹ 이전 글')}<span class="spacer"></span>${nb(li[i + 1], '다음 글 ›')}</div>`;
    }
    UI.p = null; const L = list(st);
    return `<div class="l-top"><button class="l-back" data-act="l-pg-x">‹ 홈으로</button><b class="l-brand">💬 커뮤니티</b><span class="spacer"></span><span class="tiny muted">${E.mdTxt(st.date)}</span></div>
      <div class="cm-list">${L.slice(0, UI.n).map(x => row(st, x)).join('') || '<div class="small muted" style="padding:14px 4px">아직 올라온 소식이 없다. 트레이드·FA·감독 소식이나 잘한 선수가 나오면 글이 올라온다.</div>'}</div>${L.length > UI.n ? '<button class="btn block" data-act="l-cmm" style="margin-top:8px">더 보기</button>' : ''}
      <div class="tiny muted" style="margin:10px 2px">게임이 만든 가상의 글이다. 실제 선수나 팬과는 관련이 없다.</div>`;
  }
  function click(st, act, v) {   // true = 맨 위로 · 숫자 = 그 높이로 · null = 그대로
    if (act === 'l-cm') { enter(st); return true; }
    if (act === 'l-cmp') { if (!v) return null; if (!UI.p) UI.y = window.scrollY; UI.p = +v; open(st, v); return true; }
    if (act === 'l-cmx') { UI.p = null; return UI.y || true; }
    if (act === 'l-cmm') UI.n += 20;
    if (act === 'l-cmu') { const p = cmOf(st).p.find(x => x.i === +v); if (p) { p.me = p.me ? 0 : 1; p.u += p.me ? 1 : -1; } }
    return null;
  }
  const isNew = st => { const cm = st.cm; return !!(cm && cm.v === 2 && (cm.f.some(f => f.i > (cm.one || 0)) || cm.hot.some(h => h.me && !h.u))); };
  const trim = st => { if (st.cm) { const c = cmOf(st); c.p = c.p.slice(0, 40); c.f = c.f.slice(-20); } };
  return { init(e) { E = e; }, onBox, ev, pop, news, view, click, isNew, trim, _t: { cmOf, fill, open, list, UI, bank, lines } };
})();
