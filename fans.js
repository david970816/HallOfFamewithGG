// ================================================================
// 인생모드 팬 커뮤니티
//   경기마다 글감(fact)만 작게 적어 두고, 글은 커뮤니티를 열 때 · 댓글은 글을 열 때 만든다 (진행 속도에 영향 없음)
//   한 번 쓴 문장은 적어 뒀다가 가장 오래 안 쓴 것부터 다시 쓴다. 문장은 fans-text.js
//   저장: st.cm { f 글감, p 글, mem 문장별 마지막 순번, done 게시판별 처리한 글감, reg 단골, ... }
// ================================================================
const Fans = (() => {
  const X = window.FAN_TEXT, WV = { '-': 'n', '+': 'p', '#': 's', '@': 'o', '!': 'j' };
  const C0 = { mine: 45, other: 12, all: 26, total: 150, facts: 46, gap: 500, chatDays: 400 };
  const KD = { stand: 32, hist: 45, lead: 13, vs: 12, young: 24, old: 35, trec: 9, prev: 9, line: 40, quiz: 24, poll: 14 };   // 기록 글 종류마다 며칠 쉬는지 (게시판별)
  let E = null;   // life.js가 넣어 주는 도구
  const cmOf = st => st.cm || (st.cm = { v: 1, f: [], p: [], n: 0, q: 0, i: 0, mem: {}, cd: {}, done: {}, ld: {}, reg: {}, sk: {}, say: [], sr: [], qc: {} });
  const rnd = (R, a, b) => a + Math.floor(R() * (b - a + 1)), one = (R, L) => L[Math.floor(R() * L.length)];
  const f3 = v => v.toFixed(3).replace(/^0/, ''), ip = o => `${Math.floor(o / 3)}${o % 3 ? '.' + (o % 3) : ''}`;
  const nextR = (st, tag) => E.rng(st, 'cm|' + tag + '|' + (++cmOf(st).q));
  const isTeam = b => !!b && b !== 'ALL' && b !== 'HS' && b !== 'HOT';

  // ---------------- 문장 고르기 ----------------
  const BK = {};
  const h36 = s => (E.hash(s) >>> 0).toString(36);
  const slotsOf = t => (t.match(/\[([A-Za-z0-9]+)\]/g) || []).map(x => x.slice(1, -1));
  function lines(txt) { return txt.split('\n').map(s => s.trim()).filter(Boolean).map(s => { const w = WV[s[0]] || '', t = w ? s.slice(1) : s; return { w, t, h: h36(s), s: slotsOf(t) }; }); }
  function bank(g, k) { const id = g + '.' + k; if (!BK[id]) BK[id] = X[g] && X[g][k] ? lines(X[g][k]) : []; return BK[id]; }
  function chatBank() {
    if (BK.chat) return BK.chat; const out = []; let cur = null;
    for (const s of X.CHAT.split('\n').map(x => x.trim()).filter(Boolean)) {
      if (s[0] === '=') { const m = /^= (?:\((reg|off|camp)\) )?(.*)$/.exec(s); cur = { ss: m[1] || '', t: m[2], h: h36(s), s: slotsOf(m[2]), c: [] }; out.push(cur); }
      else if (s[0] === '>' && cur) { const t = s.slice(1).trim(); cur.c.push({ w: '', t, h: h36(s), s: slotsOf(t) }); }
    }
    return (BK.chat = out);
  }
  function say(R, raw, ctx) {
    let t = raw.replace(/\}(이|가|은|는|을|를|과|와|으로|로)(?=[\s,.!?]|$)/g, (m, j) => '}' + JP[j]), g = 0; while (/\{[^{}]*\}/.test(t) && g++ < 30) t = t.replace(/\{([^{}]*)\}/, (m, a) => one(R, a.split('|')));
    return E.jo(t.replace(/\[([A-Za-z0-9]+)\](?:이(?=지|다|면|네|라|냐|고))?/g, (m, k) => ctx[k] == null ? m : ctx[k] + (m.slice(-1) === '이' && E.bat(ctx[k]) ? '이' : '')).replace(/\\n/g, '\n')).trim();
  }
  const JP = { 이: '이(가)', 가: '이(가)', 은: '은(는)', 는: '은(는)', 을: '을(를)', 를: '을(를)', 과: '과(와)', 와: '과(와)', 으로: '(으)로', 로: '(으)로' };
  const NS = /^(P|G|R|sp|spG|osp|CL|PX|PY|P1|P2|HRK|AVK|ERK|WK|SVK|YNG|OLD|ME|F|IN|OUT|X[123])$/;
  function fits(x, ctx) {   // 칸이 다 차야 하고, 한 문장에 같은 선수가 두 번 나오면 안 된다
    const N = {}; for (const k of x.s) { const v = ctx[k]; if (v == null || v === '') return false; if (NS.test(k)) { if (N[v] && N[v] !== k) return false; N[v] = k; } } return true;
  }
  function pick(st, L, ctx, R, o) {   // 가장 오래 안 쓴 문장들 가운데 하나. gap = 이만큼은 다른 문장이 지나가야 다시 쓴다
    const cm = cmOf(st); o = o || {};
    let A = L.filter(x => (o.w == null || x.w === o.w) && !(o.used && o.used.has(x.h)) && fits(x, ctx) && (!o.gap || !cm.mem[x.h] || cm.n - cm.mem[x.h] >= o.gap)); if (!A.length) return null;
    A.sort((a, b) => (cm.mem[a.h] || 0) - (cm.mem[b.h] || 0));
    const x = A[Math.floor(R() * Math.max(1, Math.ceil(A.length * 0.35)))];
    cm.mem[x.h] = ++cm.n; if (o.used) o.used.add(x.h); return x;
  }

  // ---------------- 닉네임 · 단골 ----------------
  function nick(st, tid, R) {
    const N = X.NICK, u = R(), tn = isTeam(tid) ? E.tName(st, tid) : null;
    if (u < 0.38) return one(R, N.a) + one(R, N.b) + (R() < 0.35 ? rnd(R, 2, 99) : '');
    if (u < 0.62) return one(R, N.h) + (R() < 0.25 ? rnd(R, 2, 99) : '');
    if (u < 0.8 && tn) return one(R, N.t).replace('[T]', tn) + (R() < 0.3 ? rnd(R, 2, 99) : '');
    const ps = tn && roster(st, tid); if (ps && ps.length) return one(R, N.p).replace('[P]', one(R, ps.slice(0, 16)).name);
    return one(R, N.a) + one(R, N.b) + rnd(R, 2, 99);
  }
  function regs(st, b) {   // 팀마다 성격이 정해진 단골 16명 [닉네임, 성격, 좋아하는 선수]
    const cm = cmOf(st); if (cm.reg[b]) return cm.reg[b];
    const R = E.rng(st, 'cmreg|' + b), used = new Set(), out = [], ps = isTeam(b) ? roster(st, b) : [];
    for (const w of 'nnnpppssoojjxxxx') { let n, g = 0; do n = nick(st, b, R); while (used.has(n) && g++ < 9); used.add(n); out.push([n, w === 'x' ? '' : w, ps.length && R() < 0.4 ? one(R, ps.slice(0, 14)).name : '']); }
    return (cm.reg[b] = out);
  }
  function who(st, b, w, R, not) {
    if (R() < 0.6) { const L = regs(st, b).filter(x => (w ? x[1] === w : true) && !(not && not.has(x[0]))); if (L.length) return one(R, L)[0]; }
    return nick(st, b, R);
  }

  // ---------------- 리그 자료 ----------------
  function roster(st, tid) {
    const lg = E.proLg(st), t = lg && lg.teams.find(x => x.id === tid); if (!t) return [];
    return t.roster.map(id => lg.players[id]).filter(p => p && p.r).map(p => ({ id: p.id, name: p.name, pos: p.pos, o: E.ovr(p) })).sort((a, b) => b.o - a.o);
  }
  const pit = pos => pos === 'SP' || pos === 'RP';
  function season(st) {
    const lg = E.proLg(st); if (!lg) return 'off'; const m = +st.date.slice(5, 7), ph = lg.cur.phase;
    return ph === 'post' || ph === 'regDone' ? 'post' : ph === 'reg' && lg.cur.day > 0 ? 'reg' : m === 2 || m === 3 ? 'camp' : 'off';
  }
  const gap = (a, b) => { const g = Math.abs((a.w - b.w) + (b.l - a.l)) / 2; return g % 1 ? g.toFixed(1) : String(g); };
  function teamCtx(st, tid, R) {   // 어떤 글에나 쓰는 팀 자료
    const lg = E.proLg(st), o = { ME: E.me(st), T: E.tName(st, tid) }; if (!lg) return o;
    const ps = roster(st, tid), B = ps.filter(p => !pit(p.pos)).slice(0, 12), P = ps.filter(p => pit(p.pos)).slice(0, 10);
    if (B.length > 3) { const a = one(R, B); let b = one(R, B), g = 0; while (b === a && g++ < 9) b = one(R, B); if (a !== b) { o.PX = o.P1 = a.name; o.P2 = b.name; } }
    if (P.length) o.PY = one(R, P).name;
    const mg = E.mgName(st, tid); if (mg) o.M = mg;
    const cur = lg.cur;
    if (cur.phase === 'reg') for (let d = cur.day; d < Math.min(cur.sched.length, cur.day + 6); d++) { const g = cur.sched[d].find(x => x[0] === tid || x[1] === tid); if (g) { o.NX = E.tName(st, g[0] === tid ? g[1] : g[0]); break; } }
    teamRec(st, lg, tid, o);
    if (cur.day > 5) {
      const S = E.M.leagueStandings(lg), s = S.find(x => x.id === tid), nx = o.NX && S.find(x => x.name === o.NX); if (nx) o.NR = nx.rank;
      if (s) {
        o.rk = s.rank; o.W = s.w; o.L = s.l;
        o.GAP = s.rank === 1 ? `1위. 2위 ${S[1].name}와(과) ${gap(s, S[1])}경기 차` : s.rank <= 5 ? `지금 ${s.rank}위. 1위 ${S[0].name}와(과) ${gap(S[0], s)}경기, 6위 ${S[5].name}와(과) ${gap(s, S[5])}경기 차` : `5위 ${S[4].name}까지 ${gap(S[4], s)}경기 차`;
        o.STD = S.map(x => `${x.rank}위 ${x.name} ${x.w}승 ${x.l}패`).join('\n');
      }
    }
    return o;
  }

  // 팀 안 기록 1위 · 막내 · 최고참
  function teamRec(st, lg, tid, o) {
    const t = lg.teams.find(x => x.id === tid), cur = lg.cur, gd = cur.phase === 'off' ? 0 : Math.max(8, cur.day), ids = t.roster.filter(id => id !== 'ME').concat(st.lg && lg.my === tid ? ['ME'] : []), nm = id => id === 'ME' ? E.me(st) : (lg.players[id] || {}).name;
    const L = ids.map(id => ({ id, n: nm(id), s: cur.stats[id] })).filter(x => x.n && x.s), top = (f, min, k, v, show) => { let b = null, bv = min; for (const x of L) { const z = f(x.s); if (z != null && z > bv) { b = x; bv = z; } } if (b) { o[k] = b.n; o[v] = show(b.s); } };
    top(s => s.b.HR, 3, 'HRK', 'HRN', s => s.b.HR); top(s => s.b.AB >= gd * 1.8 ? s.b.H / s.b.AB : null, 0.26, 'AVK', 'AVN', s => f3(s.b.H / s.b.AB));
    top(s => s.p.outs >= gd * 1.8 ? 9 - s.p.ER * 27 / s.p.outs : null, 4.4, 'ERK', 'ERN', s => (s.p.ER * 27 / s.p.outs).toFixed(2)); top(s => s.p.W, 2, 'WK', 'WN', s => s.p.W); top(s => s.p.SV, 2, 'SVK', 'SVN', s => s.p.SV);
    const A = t.roster.map(id => lg.players[id]).filter(p => p && p.age).sort((a, b) => a.age - b.age), y = A[0], d = A[A.length - 1]; if (y && y.age <= 23) { o.YNG = y.name; o.YA = E.kAge(y.age); } if (d && d.age >= 34) { o.OLD = d.name; o.OA = E.kAge(d.age); }
  }

  // ---------------- 글감 모으기 (경기·사건이 생길 때) ----------------
  function add(st, f) {
    const cm = cmOf(st); f.i = ++cm.i; cm.f.push(f);
    if (cm.f.length > C0.facts) { const g = cm.f.findIndex(x => x.k === 'g' || x.k === 'm'); cm.f.splice(g < 0 || cm.f.length > C0.facts + 60 ? 0 : g, 1); }   // 경기부터 지운다 (이적 같은 사건은 더 오래)
    return f;
  }
  function onBox(st, lg, box, date, post) {
    if (!st || st.plgQuiet || !box || !box.ln) return;
    const cm = cmOf(st), nm = id => id === 'ME' ? E.me(st) : (E.M.lgPlayer(lg, id) || {}).name || '', cur = lg.cur, A = box.ln[0] || [], H = box.ln[1] || [];
    if (cm.y !== lg.year) { cm.y = lg.year; cm.sk = {}; }
    // 이닝 흐름: 가장 크게 뒤진 점수차 · 6회 뒤까지 앞섰는지 · 끝내기
    let a = 0, h = 0, wo = 0; const dA = [0, 0], late = [0, 0];
    for (let i = 0; i < Math.max(A.length, H.length); i++) {
      a += A[i] || 0; dA[0] = Math.max(dA[0], h - a); dA[1] = Math.max(dA[1], a - h);
      if (i >= 8 && i === H.length - 1 && h <= a && h + H[i] > a) wo = 1;
      h += H[i] || 0; dA[0] = Math.max(dA[0], h - a); dA[1] = Math.max(dA[1], a - h);
      if (i >= 5) { if (a > h) late[0] = i + 1; if (h > a) late[1] = i + 1; }
    }
    const S = post ? null : E.M.leagueStandings(lg), st0 = id => cur.stats[id] || { b: {}, p: {} };
    const side = t => {
      const tid = t ? box.h : box.a, w = box.win == null ? 0 : box.win === tid ? 1 : -1, o = { w };
      if (!post) { const k = cm.sk[tid] || 0; o.sk = cm.sk[tid] = w === 0 ? 0 : w > 0 ? (k > 0 ? k + 1 : 1) : k < 0 ? k - 1 : -1; const s = S.find(x => x.id === tid); o.r = [s.rank, s.w, s.l]; }
      if (w > 0 && dA[t] >= 3) o.def = dA[t]; if (w > 0 && wo && t) o.wo = 1; if (w < 0 && late[t]) o.blew = late[t];
      const B = box.b[tid] || [], P = box.p[tid] || [];
      const bat = r => { const s = st0(r[0]).b; return [nm(r[0]), r[3], r[4], r[7], r[11], s.AB ? f3(s.H / s.AB) : '.000', s.HR || 0, r[9]]; };
      const best = B.filter(r => r[4] >= 2).sort((x, y) => (y[4] * 2 + y[7] * 4 + y[11]) - (x[4] * 2 + x[7] * 4 + x[11]))[0]; if (best) o.hi = bat(best);
      const bad = B.filter(r => r[3] >= 4 && !r[4]).sort((x, y) => y[9] - x[9])[0]; if (bad) o.go = bat(bad);
      const pl = r => { const s = st0(r[0]).p; return [nm(r[0]), r[1], r[10], r[6], r[5], r[11], s.outs ? (s.ER * 27 / s.outs).toFixed(2) : '-', r[4]]; };
      const sp = P.find(r => r[9]); if (sp) o.sp = pl(sp);
      const rp = P.filter(r => !r[9] && r[4] >= 2).sort((x, y) => y[4] - x[4])[0]; if (rp) o.rp = pl(rp);
      const sv = P.find(r => r[8] === 'S'); if (sv) o.cl = nm(sv[0]);
      o.K = B.reduce((n, r) => n + r[9], 0); o.H = B.reduce((n, r) => n + r[4], 0); if (box.e && box.e[t] >= 2) o.e = box.e[t];
      if (B.concat(P).some(r => r[0] === 'ME')) {
        const x = {}; E.T.addBox(x, { b: { [tid]: B.filter(r => r[0] === 'ME') }, p: { [tid]: P.filter(r => r[0] === 'ME') } }); const z = x.ME;
        if (z && (z.b.PA || z.p.outs)) o.me = [E.statLine(z), tone(z), E.msTxt(cur.stats.ME)];
      }
      return o;
    };
    add(st, { k: 'g', d: date, a: box.a, h: box.h, s: box.sc.slice(), n: box.inn, rn: post ? [post.r.name, post.gi] : undefined, x: [side(0), side(1)] });
    if (post && cur.phase === 'done' && cur.champion) { const r = cur.post.rounds[cur.post.rounds.length - 1]; add(st, { k: 'champ', d: date, t: cur.champion, l: cur.champion === r.hi ? r.lo : r.hi, y: lg.year, r: E.M.leagueStandings(lg).map(s => s.id) }); }
  }
  // 내 경기 내용: 1 좋음 · -1 나쁨 · 0 보통
  function tone(z) {
    const b = z.b, p = z.p;
    if (p.outs || p.ER) return (p.outs >= 18 && p.ER <= 2) || p.SV || (p.outs >= 3 && !p.ER && p.K >= 3) ? 1 : p.ER >= 4 || (p.GS && p.outs < 12) ? -1 : 0;
    return b.H >= 3 || (b.HR && b.RBI >= 2) || b.HR >= 2 ? 1 : b.AB >= 4 && !b.H ? -1 : 0;
  }
  function onMine(st, e, k, s) {   // 고교·대학·퓨처스 내 경기 (1군은 onBox가 맡는다)
    if (!s || !e || !e.sc || !/^(고교|대학|퓨처스)$/.test(k)) return; const v = tone(s); if (!v && (e.sc[0] + e.sc[1]) % 3) return;
    const cm = cmOf(st); if (cm.f.filter(f => f.k === 'm').length > 7) cm.f.splice(cm.f.findIndex(f => f.k === 'm'), 1);
    add(st, { k: 'm', d: e.date, lv: k, o: e.opp, s: e.sc, l: E.statLine(s), v });
  }
  function ev(st, k, o) { if (!st || st.plgQuiet) return; add(st, Object.assign({ k, d: st.date }, o)); }
  function pop(st, o) {   // 내 큰 소식 (화면 가득 뜨는 소식과 같은 때)
    const m = { DEBUT: 'debut', 'ALL-STAR': 'as', 'TEAM KOREA': 'nat', 'WELCOME BACK': 'back', CONTRACT: 'sign' }[o.k], t = st.lg ? st.lg.my : o.team || (st.offer && st.offer.team) || (st.draft && st.draft.team); if (!m || !t) return;
    ev(st, 'me', { e: m, t, x: o.m || o.t });
  }
  function news(st, title) {   // 내 소식 메일 제목에서
    const t = st.lg && st.lg.my; if (!t) return;
    if (/내려간다/.test(title)) ev(st, 'me', { e: 'down', t, x: '퓨처스행' });
    else if (/1군 콜업/.test(title)) ev(st, 'me', { e: 'up', t, x: '1군 콜업' });
    else if (/^통산 |1군 첫 (홈런|승|세이브)/.test(title)) ev(st, 'me', { e: 'mile', t, x: title.replace(/[^0-9가-힣 ]/g, '').trim() });
  }

  // ---------------- 글 만들기 ----------------
  const home = st => st.lg ? st.lg.my : st.fav || E.homeOf(st);
  function post(st, b, key, ctx, o) {
    const cm = cmOf(st); o = o || {}; const R = nextR(st, key), x = o.raw || pick(st, bank(o.g || 'P', key), ctx, R, { w: o.w }); if (!x) return null;
    const [t0, b0] = x.t.split(' || '), big = o.big || 1, mine = b === home(st), t = say(R, t0, ctx);
    const c = Math.max(3, Math.round((mine ? rnd(R, 6, 18) : rnd(R, 4, 12)) * Math.min(2, big))), u = Math.round(Math.pow(R(), 2.2) * 90 * big + R() * 8), bd = b0 ? say(R, b0, ctx) : '';
    const f = {}; for (const k in ctx) if (TK.indexOf(k) < 0 || x.s.indexOf(k) >= 0 || (/^(rk|W|L)$/.test(k) && ctx.rs != null)) f[k] = ctx[k];   // 팀 공통 칸은 댓글을 만들 때 다시 채운다
    const p = { i: ++cm.i, b, d: o.d || st.date, m: o.m != null ? o.m : rnd(R, 545, 1070), n: o.n || who(st, b, x.w, R), t, x: bd, k: o.c || [key], w: o.mood || 'N', f, c, u, v: 60 + c * rnd(R, 9, 22) + u * rnd(R, 6, 15), z: x.w };
    if (o.ch) p.ch = o.ch; if (o.o) p.o = o.o; cm.p.push(p); return p;
  }
  const TK = 'STD GAP LU PX PY P1 P2 M NX NR rk W L HRK HRN AVK AVN ERK ERN WK WN SVK SVN YNG YA OLD OA'.split(' ');
  function gctx(st, f, tid, R) {
    const t = f.h === tid ? 1 : 0, s = f.x[t], q = f.x[1 - t], c = teamCtx(st, tid, R), put = (k, v) => { if (v) c[k] = v; else delete c[k]; };
    c.O = E.tName(st, t ? f.a : f.h); c.rs = f.s[t]; c.os = f.s[1 - t]; c.mg = Math.abs(f.s[0] - f.s[1]); put('tK', s.K); put('tH', s.H);
    if (s.r) { c.rk = s.r[0]; c.W = s.r[1]; c.L = s.r[2]; }
    if (s.hi) { c.P = s.hi[0]; c.hAB = s.hi[1]; c.hH = s.hi[2]; put('hHR', s.hi[3]); put('hRBI', s.hi[4]); if (!f.rn) { c.hAVG = s.hi[5]; put('hsHR', s.hi[6]); } }
    if (s.go) { c.G = s.go[0]; c.gAB = s.go[1]; if (!f.rn) c.gAVG = s.go[5]; put('gK', s.go[7]); }
    if (s.sp) { c.sp = s.sp[0]; c.spip = ip(s.sp[1]); c.spr = s.sp[2]; put('spk', s.sp[3]); put('spbb', s.sp[4] >= 2 ? s.sp[4] : 0); put('spnp', s.sp[5]); if (s.sp[6] !== '-') c.spera = s.sp[6]; }
    if (s.sp && s.sp[1] >= 15 && s.sp[2] <= 3) { c.spG = s.sp[0]; if (s.sp[1] >= 18) c.spI = ip(s.sp[1]); } if (c.rs <= 2) c.rsL = c.rs; if (c.os <= 3) c.osL = c.os;
    if (q.sp) c.osp = q.sp[0]; if (s.rp) { c.R = s.rp[0]; c.rR = s.rp[7]; if (s.rp[6] !== '-') c.rERA = s.rp[6]; } if (s.cl) c.CL = s.cl;
    put('def', s.def); put('blew', s.blew ? `${s.blew}회` : 0); put('E', s.e); put('inn', f.n > 9 ? f.n : 0); put('skW', s.sk >= 3 ? s.sk : 0); put('skL', s.sk <= -3 ? -s.sk : 0);
    if (s.me) { c.ML = s.me[0]; put('MS', s.me[2]); } if (f.rn) { c.RN = f.rn[0]; c.GN = f.rn[1]; }
    return c;
  }
  function gamePosts(st, b, f, tid, max, brief) {
    const R = nextR(st, 'g' + f.i), s = f.x[f.h === tid ? 1 : 0], c = gctx(st, f, tid, R), L = [], at = () => rnd(R, 1296, 1428), mood = s.w > 0 ? 'W' : s.w < 0 ? 'L' : 'N', base = s.w > 0 ? 'win' : s.w < 0 ? 'lose' : 'tie', tail = [];
    if (f.rn) L.push([s.w > 0 ? 'postw' : 'postl', 1.7]);
    const sc = s.w > 0 ? (s.wo ? 'walkoff' : s.def ? 'wincome' : c.mg >= 7 ? 'winbig' : !c.os ? 'shutw' : c.mg === 1 ? 'winclose' : '') : s.w < 0 ? (s.blew && c.mg <= 4 ? 'loseblow' : c.mg >= 7 ? 'losebig' : !c.rs ? 'shutl' : c.mg === 1 ? 'loseclose' : '') : 'tie';
    if (sc) L.push([sc, /walkoff|wincome|loseblow/.test(sc) ? 1.6 : 1.2]);
    if (s.me && s.me[1] && R() < 0.85 && st.lg && tid === st.lg.my) L.push([s.me[1] > 0 ? 'meg' : 'meb', 1.3]);
    if (base !== 'tie') tail.push([base, 1]);
    if (s.hi && (s.hi[2] >= 3 || s.hi[3] >= 2)) tail.push([s.hi[3] >= 2 ? 'hrs' : 'hero', 1.2, 'hero']);
    if (s.go && +s.go[5] < 0.272 && (s.w < 0 || R() < 0.25)) tail.push(['goat', 1]);
    if (s.sp && s.sp[1] >= 18 && s.sp[2] <= 2) tail.push(['spg', 1.1]); if (s.sp && s.sp[1] < 15 && s.sp[2] >= 4) tail.push(['spb', 1]);
    if (s.rp && s.w < 0) tail.push(['rpb', 1]); if (s.e) tail.push(['err', 1]); if (f.n > 10) tail.push(['extra', 1]);
    if (c.skW && R() < 0.7) tail.push(['skw', 1.2]); if (c.skL && R() < 0.8) tail.push(['skl', 1.2]); if (c.GAP && c.W + c.L > 12 && f.d === st.date && R() < 0.35) tail.push(['rank', 1]);
    tail.sort(() => R() - 0.5); if (!brief) L.push(...tail); else if (!L.length && tail[0]) L.push(tail[0]);
    let out = 0; for (const [k, big, ck] of L) { if (out >= max) break; if (post(st, b, k, c, { d: f.d, m: at(), mood, c: [ck || k, base], big })) out++; }
    const cm = cmOf(st); if (b !== home(st) || brief) return;   // 탈퇴 선언 → 복귀
    if (cm.qt && cm.qt.b === b && s.w > 0 && f.d > cm.qt.d) { c.QD = E.dayDiff(cm.qt.d, f.d); post(st, b, 'back', c, { d: f.d, m: at(), n: cm.qt.n, mood: 'W', big: 1.4 }); cm.qt = null; }
    else if (!(cm.qt && cm.qt.b === b) && c.skL && R() < 0.45) { const r = one(R, regs(st, b).filter(x => x[1] !== 'p')); cm.qc[r[0]] = (cm.qc[r[0]] || 0) + 1; c.QC = cm.qc[r[0]] + 2; post(st, b, 'quit', c, { d: f.d, m: at(), n: r[0], mood: 'L', big: 1.4 }); cm.qt = { b, n: r[0], d: f.d }; }
  }
  function evPosts(st, b, f) {   // 이적·감독·시상 같은 사건. 관련 없는 게시판이면 아무것도 안 만든다
    const R = nextR(st, 'e' + f.i), tn = id => E.tName(st, id), all = b === 'ALL', m0 = rnd(R, 600, 1200), cm = cmOf(st);
    const P = (t, k, x, cs, mood, n) => { const c = Object.assign(teamCtx(st, t, R), x); for (let i = 0; i < (n || (all ? 1 : 2)); i++) post(st, b, k, c, { d: f.d, m: Math.min(1430, m0 + i * rnd(R, 9, 50)), big: 1.6, c: cs, mood: mood || 'N' }); };
    if (f.k === 'fa') {
      const x = { F: f.n, CT: f.ct, FR: tn(f.from), TO: tn(f.to) };
      if (f.from === f.to) { if (b === f.from || (all && f.o >= 80)) P(f.from, 'fastay', x, ['fa']); }
      else if (b === f.from) P(b, 'fagone', x, ['fa', 'anyL'], 'L'); else if (b === f.to || (all && f.o >= 76)) P(f.to, 'facome', x, ['fa'], 'W');
    } else if (f.k === 'trade') { if (b === f.a || all) P(f.a, 'trade', { OUT: f.ag, IN: f.bg }, ['trade']); else if (b === f.b) P(b, 'trade', { OUT: f.bg, IN: f.ag }, ['trade']); }
    else if (f.k === 'fire' || f.k === 'hire') { if (b === f.t || (all && f.k === 'fire')) P(f.t, f.k, { MN: f.m, EV: f.x }, ['mgr']); }
    else if (f.k === 'rm') { if (b === f.t || b === f.from || (all && f.o >= 79)) P(b === f.from ? b : f.t, b === f.from ? 'rmlose' : 'rmfa', { F: f.n, FR: tn(f.from), TO: tn(f.t) }, ['rmfa'], 'N', 1); }   // FA 찌라시
    else if (f.k === 'rmm') { if (b === f.t) P(b, 'rmmg', { MN: f.m }, ['mgr', 'rmfa'], 'L', 1); }   // 감독 거취 소문
    else if (f.k === 'fo') { if (b === f.t) P(b, 'fo', { OUT: f.out, IN: f.in, EV: f.x }, ['fo']); }
    else if (f.k === 'ret') { if (b === f.t || all) P(f.t, 'retire', { F: f.n, AG: f.a }, ['retire'], 'N', 1); }
    else if (f.k === 'aw') { if (all || b === home(st)) P(home(st), 'award', { MV: f.mv, RO: f.ro, PO: f.po, YR: f.y }, ['award'], 'N', all ? 3 : 1); }
    else if (f.k === 'champ') {
      if (b === f.t || all) P(f.t, 'champ', { YR: f.y, P: (roster(st, f.t)[0] || {}).name }, ['champ', 'anyW'], 'W', all ? 2 : 5);
      else if (b === f.l) P(b, 'kslost', {}, ['kslost'], 'L', 3); else P(b, 'out', {}, ['any'], 'N', 1);
      if (cm.pr && cm.pr.b === b && cm.pr.y === f.y) { P(b, 'predict', { QN: cm.pr.n, QT: cm.pr.t, rk: f.r.indexOf(b) + 1 }, ['pilgrim'], 'N', 1); cm.pr = null; }
    } else if (f.k === 'me') {
      const x = { EV: f.x };
      if (f.e === 'move') { if (b === f.from) P(b, 'meev_leave', x, ['meleave'], 'L', 3); else if (b === f.t) P(b, 'meev_join', x, ['mebig'], 'W', 3); else if (all) P(f.t, 'meev_join', x, ['mebig'], 'N', 1); return; }
      if (b !== f.t) return; const bad = /down|inj|army|defy/.test(f.e);
      const k = { sign: 'meev_join', maw: 'meev_mile', debut: 'meev_debut', up: 'meev_up', down: 'meev_down', defy: 'meev_defy', inj: 'meev_inj', army: 'meev_army', back: 'meev_back', as: 'meev_as', nat: 'meev_nat', mile: 'meev_mile' }[f.e]; if (!k) return;
      P(b, k, x, [bad ? 'mesad' : 'mebig'], bad ? 'L' : 'W', /up|down/.test(f.e) ? 1 : 2);
      const q = /mile|as|nat|maw/.test(f.e) && cm.say.find(s => E.dayDiff(s.d, f.d) > 150);   // 예전에 내 선수를 깎아내린 글을 다시 끌어온다
      if (q) { cm.say.splice(cm.say.indexOf(q), 1); P(b, 'pilgrim', { EV: f.x, QN: q.n, QT: q.t, QDT: `${q.d.slice(0, 4)}년 ${+q.d.slice(5, 7)}월` }, ['pilgrim'], 'W', 1); }
    }
  }
  // 기록으로 만드는 토론 글
  const CAT = { AVG: ['타율', f3], HR: ['홈런', v => v + '개'], RBI: ['타점', v => v + '개'], W: ['다승', v => v + '승'], ERA: ['평균자책', v => v.toFixed(2)], K: ['탈삼진', v => v + '개'], SV: ['세이브', v => v + '개'] };
  const recTxt = s => !s ? '' : s.p && s.p.outs > 30 ? `평균자책 ${(s.p.ER * 27 / s.p.outs).toFixed(2)} ${s.p.SV >= 5 ? s.p.SV + '세이브' : s.p.W + '승'} ${s.p.K}탈삼진` : s.b && s.b.AB > 30 ? `타율 ${f3(s.b.H / s.b.AB)} ${s.b.HR}홈런 ${s.b.RBI}타점` : '';
  function dataPost(st, b) {
    const lg = E.proLg(st); if (!lg) return null; const cm = cmOf(st), cur = lg.cur, R = nextR(st, 'data'), tid = isTeam(b) ? b : one(R, lg.teams).id, c = teamCtx(st, tid, R), tn = t => E.tName(st, t);
    const now = +st.date.slice(0, 4), HL = (lg.hist || []).filter(h => h.awards && h.awards.mvp && h.championName && now - h.year >= 2).slice(-12), opts = [];
    if (cur.day > 14 && cur.phase === 'reg') opts.push('lead', 'vs', 'stand', 'young', 'old', 'quiz', 'trec', 'trec', 'prev', 'prev'); if (HL.length) opts.push('hist'); if (c.PX) opts.push('line', 'poll', 'poll');
    const kd = cm.kd || (cm.kd = {}), O = opts.filter(x => !kd[b + x] || E.dayDiff(kd[b + x], st.date) >= KD[x]), k = O.length ? one(R, O) : null; if (!k) return null; kd[b + k] = st.date;
    if (k === 'poll') {
      const x = pick(st, BK.poll || (BK.poll = lines(X.POLL)), c, R, { gap: 2500 }); if (!x) return null; const L = x.t.split(' || ')[2].split(' / ').map(s => say(R, s, c)); if (new Set(L).size < L.length) return null;
      const w = L.map(() => 0.15 + R()), s = w.reduce((a, v) => a + v, 0), P = w.map(v => Math.round(v / s * 100)); P[0] += 100 - P.reduce((a, v) => a + v, 0); const o = L.map((t, i) => [t, P[i]]), z = o.slice().sort((a, v) => v[1] - a[1]); c.O1 = z[0][0]; c.O2 = z[z.length - 1][0];
      return post(st, b, k, c, { raw: { t: x.t.split(' || ').slice(0, 2).join(' || '), w: '', h: x.h, s: x.s }, c: ['D:pollC'], o, big: 1.1 });
    }
    if (k === 'line') {
      const T0 = lg.teams.find(t => t.id === tid), A = roster(st, tid).filter(p => !pit(p.pos)), L = []; for (const ps of ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']) { const p = A.find(q => q.pos === ps && !L.includes(q)); if (p) L.push(p); }
      const dh = A.find(p => !L.includes(p)); if (dh) L.push(Object.assign({}, dh, { pos: 'DH' })); if (!T0 || L.length < 9) return null; L.sort((x, y) => y.o - x.o); const od = [2, 3, 0, 1, 4, 5, 6, 7, 8].map(i => L[i]); if (R() < 0.5) [od[0], od[1]] = [od[1], od[0]]; if (R() < 0.5) [od[4], od[5]] = [od[5], od[4]];
      c.LU = od.map((p, i) => `${i + 1}번 ${p.name} (${E.pos(p.pos)})`).join('\n'); c.P1 = od[Math.floor(R() * 4)].name; c.P2 = od[4 + Math.floor(R() * 5)].name;
    } else if (k === 'quiz') {
      const L = []; const all = E.M.leaders(cur.stats, cur.day, id => lg.players[id] || lg.cards[id] || null, 15); for (const z of ['AVG', 'HR', 'W', 'ERA', 'K']) for (const x of all[z] || []) if (recTxt(cur.stats[x.id]) && !L.some(y => y.id === x.id)) L.push(x); if (L.length < 12) return null;
      const a = one(R, L), p0 = lg.players[a.id]; if (!p0) return null; const same = L.filter(x => x.id !== a.id && !!cur.stats[x.id].p.outs === !!cur.stats[a.id].p.outs && x.name !== a.name).sort(() => R() - 0.5); if (same.length < 3) return null;
      c.P1 = a.name; c.T1 = tn(a.t); c.AG1 = E.kAge(p0.age); c.V1 = recTxt(cur.stats[a.id]); same.slice(0, 3).forEach((x, i) => { c['X' + (i + 1)] = x.name; });
    } else if (k === 'trec' || k === 'prev') { if (k === 'prev' && !c.NR) return null; }
    else if (k === 'lead' || k === 'vs') {
      const ck = one(R, Object.keys(CAT)), L = (E.M.leaders(cur.stats, cur.day, id => lg.players[id] || lg.cards[id] || null, 8)[ck] || []).filter(x => x.v); if (L.length < 4) return null;
      if (k === 'lead') { c.CT1 = CAT[ck][0]; L.slice(0, 3).forEach((x, i) => { c['A' + (i + 1)] = x.name; c['S' + (i + 1)] = tn(x.t); c['V' + (i + 1)] = CAT[ck][1](x.v); }); }
      else { const i = Math.floor(R() * L.length), j = (i + rnd(R, 1, L.length - 1)) % L.length; [L[i], L[j]].forEach((x, n) => { c['P' + (n + 1)] = x.name; c['T' + (n + 1)] = tn(x.t); c['V' + (n + 1)] = recTxt(cur.stats[x.id]); }); if (!c.V1 || !c.V2) return null; }
    } else if (k === 'stand') E.M.leagueStandings(lg).forEach((s, i) => { c[(i + 1) + 'T'] = s.name; });
    else if (k === 'hist') { const h = one(R, HL); cm.hd = st.date; c.HY = h.year; c.HC = h.championName; c.HM = h.awards.mvp.name; c.HN = now - h.year; }
    else {
      const Z = lg.teams.flatMap(t => t.roster.map(id => lg.players[id]).filter(p => p && (k === 'young' ? p.age <= 22 : p.age >= 36) && recTxt(cur.stats[p.id])).map(p => [p, t])).sort((x, y) => E.ovr(y[0]) - E.ovr(x[0])).slice(0, 8); if (!Z.length) return null;
      const pk = cm.pk || (cm.pk = {}), Z1 = Z.filter(z => !pk[z[0].id] || E.dayDiff(pk[z[0].id], st.date) > 150); if (!Z1.length) return null;
      const z = one(R, Z1); pk[z[0].id] = st.date; if (Object.keys(pk).length > 60) delete pk[Object.keys(pk)[0]]; c.P1 = z[0].name; c.T1 = z[1].name; c.AG1 = E.kAge(z[0].age); c.V1 = recTxt(cur.stats[z[0].id]);
    }
    return post(st, b, k, c, { g: 'DATA', c: ['D:' + k + 'C'], big: 1.1 });
  }
  function chatPost(st, b, d) {
    const cm = cmOf(st), R = nextR(st, 'chat'), c = teamCtx(st, isTeam(b) ? b : home(st), R), ss = season(st), old = x => cm.cd[x.h] ? E.dayDiff(cm.cd[x.h], st.date) : 9999;
    const L = chatBank().filter(x => (!x.ss || x.ss === ss) && fits(x, c) && old(x) >= C0.chatDays).sort((x, y) => old(y) - old(x)); if (!L.length) return null;
    const x = L[Math.floor(R() * Math.max(1, Math.ceil(L.length * 0.4)))]; cm.cd[x.h] = st.date;
    const p = post(st, b, 'chat', c, { raw: x, d, ch: x.h }); p.c = Math.min(p.c, x.c.length + 3); return p;
  }
  function seriesPost(st, b) {   // N일차 연재
    const cm = cmOf(st), R = nextR(st, 'sr'), L = BK.sr || (BK.sr = lines(X.SERIES));
    if (cm.srb !== b) { cm.srb = b; cm.sr = []; }
    if (cm.sr.length < 2) { const left = L.map((x, i) => i).filter(i => !cm.sr.some(s => s.k === i)); cm.sr.push({ k: one(R, left), n: one(R, regs(st, b))[0], d: E.addDays(st.date, -rnd(R, 3, 40)) }); }
    const s = one(R, cm.sr), day = E.dayDiff(s.d, st.date) + 1; if (s.l === st.date) return; s.l = st.date;
    post(st, b, 'series', Object.assign(teamCtx(st, b, R), { DAY: day }), { raw: L[s.k], n: s.n, c: ['SERIES'] });
    if (day > 700) cm.sr.splice(cm.sr.indexOf(s), 1);
  }
  function hsPosts(st, F) {
    const R = nextR(st, 'hs'), base = { ME: E.me(st), T: E.tName(st, home(st)), SCH: E.school(st) };
    for (const f of F.filter(x => x.k === 'm' && x.lv !== '퓨처스').slice(-4)) if (f.v > 0 || R() < 0.4) post(st, 'HS', 'hsme', Object.assign({}, base, { O: f.o, rs: f.s[0], os: f.s[1], ML: f.l }), { d: f.d, m: rnd(R, 960, 1320), c: ['hs'], w: f.v < 0 ? 'n' : undefined, big: 1.2 });
    if (R() < 0.6) { const A = E.hsTop(st); if (A && A.length > 2) { const c = Object.assign({}, base); A.forEach((a, i) => { c['A' + (i + 1)] = a[0]; c['S' + (i + 1)] = a[1]; c['V' + (i + 1)] = a[2]; }); post(st, 'HS', 'hstop', c, { c: ['hs'] }); } }
  }
  function draftPosts(st, b) {
    const cm = cmOf(st), D = cm.dr || (cm.dr = {}), ys = Object.keys(st.drafts || {}).map(Number).sort(), y = ys[ys.length - 1]; if (!y || D[b] === y) return;
    const dd = E.drDate(y); if (dd > st.date || (!(st.drSeen || {})[y] && dd === st.date)) return;
    D[b] = y; if (E.dayDiff(dd, st.date) > 60) return; const L = st.drafts[y].picks.filter(p => p[2] === b && p[3] !== 'ME'); if (L.length < 2) return;
    const R = nextR(st, 'dr'), c = Object.assign(teamCtx(st, b, R), { YR: y, D1: L[0][4], DS: L[0][5], D2: L[1][4] }); for (let i = 0; i < 2; i++) post(st, b, 'draft', c, { d: dd, m: rnd(R, 1080, 1400), big: 1.3 });
  }
  // 게시판을 열 때: 지난번에 연 뒤로 쌓인 글감으로 글을 만든다
  function fill(st, b) {
    const cm = cmOf(st), mine = b === home(st), last = cm.done[b] || 0; if (cm.ld[b] === st.date && !cm.f.some(f => f.i > last)) return;
    const seen = f => !f.sp || (st.drSeen || {})[f.sp] || f.d < st.date, hid = cm.f.find(f => f.i > last && !seen(f)), top = hid ? hid.i - 1 : cm.f.length ? cm.f[cm.f.length - 1].i : last;   // 아직 안 본 시상식·지명식 결과는 미룬다
    const days = cm.ld[b] ? Math.max(0, E.dayDiff(cm.ld[b], st.date)) : 4, R = nextR(st, 'fill'), lim = E.addDays(st.date, mine ? -12 : -5), F = cm.f.filter(f => f.i > last && f.i <= top);
    cm.done[b] = Math.max(last, top); cm.ld[b] = st.date;
    if (b === 'HS') { hsPosts(st, F); if (days) chatPost(st, b); return prune(st); }
    const G0 = F.filter(f => f.k === 'g' && f.d >= lim);
    if (b === 'ALL') {
      const z = f => Math.abs(f.s[0] - f.s[1]) * 0.6 + (f.n > 10 ? 4 : 0) + (f.x[0].def || f.x[1].def ? 6 : 0) + (f.x[1].wo ? 7 : 0) + (f.rn ? 9 : 0);
      for (const f of G0.filter(f => f.d >= E.addDays(st.date, -3)).sort((x, y) => z(y) - z(x)).slice(0, 4)) gamePosts(st, b, f, (f.x[0].w > 0) === (R() < 0.7) ? f.a : f.h, 1, true);
    } else { const L = G0.filter(f => f.a === b || f.h === b).slice(mine ? -8 : -3); L.forEach((f, i) => gamePosts(st, b, f, b, i === L.length - 1 ? (mine ? 7 : 4) : mine ? 3 : 2)); }
    for (const f of F) if (f.k !== 'g' && f.k !== 'm' && f.d >= E.addDays(st.date, -45)) evPosts(st, b, f);
    if (mine) for (const f of F.filter(x => x.k === 'm' && x.lv === '퓨처스' && x.d >= lim).slice(-2)) post(st, b, 'mefut', Object.assign(teamCtx(st, b, R), { ML: f.l }), { d: f.d, w: f.v < 0 ? 'n' : undefined });
    if (b !== 'ALL') draftPosts(st, b);
    if (days) {
      const n = cm.p.filter(p => p.b === b).length < 4 && (mine || b === 'ALL') ? 10 : mine ? Math.min(5, 1 + Math.ceil(days * 0.45)) : b === 'ALL' ? Math.min(4, 1 + Math.ceil(days / 2)) : Math.min(3, Math.ceil(days / 2));
      for (let i = 0; i < n; i++) if (R() < (b === 'ALL' ? 0.6 : 0.25)) dataPost(st, b) || chatPost(st, b, E.addDays(st.date, -Math.min(i >> 1, days))); else chatPost(st, b, E.addDays(st.date, -Math.min(i >> 1, days))) || dataPost(st, b);
      if (mine && R() < 0.22) seriesPost(st, b);
      const y = +st.date.slice(0, 4); if (mine && season(st) === 'camp' && !(cm.pr && cm.pr.y === y)) { const p = post(st, b, 'pred', Object.assign(teamCtx(st, b, R), { PR: rnd(R, 1, 6) })); if (p) cm.pr = { y, b, n: p.n, t: p.t }; }
    }
    prune(st);
  }
  const sortP = L => L.sort((a, b) => a.d === b.d ? b.m - a.m || b.i - a.i : a.d < b.d ? 1 : -1);
  function prune(st) {
    const cm = cmOf(st), H = home(st), n = {}; sortP(cm.p);
    cm.p = cm.p.filter(p => { n[p.b] = (n[p.b] || 0) + 1; return n[p.b] <= (p.b === H ? C0.mine : p.b === 'ALL' ? C0.all : C0.other); }).slice(0, C0.total);
    if (cm.say.length > 10) cm.say = cm.say.slice(-10);
  }

  // ---------------- 댓글 ----------------
  const OPEN = ['아니 ', '솔직히 ', '근데 ', '하 ', '나는 모르겠고 '];
  const FAV = {
    goat: ['[G] 욕하지 마라 {내가 다 본다|다음 주에 사과하게 된다}', '{오늘만|이번 주만} 참아주세요 [G] 팬 올림', '[G] 편 들러 왔는데 {지금은|오늘은} 할 말이 없네요', '[G] {안타 칠 때|잘할 때}도 이만큼 댓글 달아줘라', '[G] 작년 하이라이트 보고 {버티는|기도하는} 중'],
    hero: ['{드디어|이제야} [P]의 시대가 왔다', '[P] 팬 {3년|5년|7년}째 {오늘 보상받음|기다린 보람}', '[P] 글이라 {로그인했습니다|바로 달려옴}', '다들 [P] {칭찬|자랑} {더 해주세요|계속해라} 다 읽는 중', '[P] 이름만 보여도 {눌러본다|좋다}'],
  };
  const HELLO = ['매너 좋으시네요', '환영합니다 앉으세요', '커피는 저쪽입니다', '다음에 또 오세요 우리가 이기고 있을 때', '이런 분들만 있으면 얼마나 좋아', '원정 오셨네 반갑습니다', '다음 맞대결 때 봅시다'];
  function dress(R, t, n, w, mood) {   // 사람마다 다른 말버릇
    if (w === 'o' || t.length > 46) return t; const k = E.hash(n) % 9;
    if (k === 1 && !/[ㅋ?!.~]$/.test(t)) return t + ' ' + 'ㅋ'.repeat(rnd(R, 2, 5));
    if (k === 2 && !/[?!.~ㅋ]$/.test(t)) return t + '..';
    if (k === 3 && mood === 'L' && !/[ㅋ?!.]$/.test(t)) return t + ' ㅠㅠ';
    if (k === 4 && !/[?!.ㅋ]$/.test(t)) return t + '!';
    if (k === 5 && w === 'n' && R() < 0.5 && !/^(아니|와|근데|솔직히|진짜|일단|나|흠|오|아|ㅋ|[[(0-9])/.test(t)) return one(R, OPEN) + t;
    return t;
  }
  const keyBank = k => !k || k === 'chat' ? [] : k === 'SERIES' ? (BK.srC || (BK.srC = lines(X.SERIESC))) : k.slice(0, 2) === 'D:' ? bank('DATA', k.slice(2)) : bank('C', k);
  const remember = (cm, d, n, t) => { if (!cm.say.some(s => s.t === t)) cm.say.push({ d, n, t }); if (cm.say.length > 10) cm.say.splice(5, 1); };
  function comments(st, p) {
    const cm = cmOf(st), R = nextR(st, 'c' + p.i), used = new Set(), out = [], ctx = Object.assign(isTeam(p.b) || p.ch ? teamCtx(st, isTeam(p.b) ? p.b : home(st), R) : {}, p.f), ppl = new Set([p.n]), M = p.w, team = isTeam(p.b);
    const main = p.ch ? (chatBank().find(x => x.h === p.ch) || { c: [] }).c : keyBank(p.k[0]), sub = keyBank(p.k[1]), any = bank('C', 'any'), mo = M === 'W' ? bank('C', 'anyW') : M === 'L' ? bank('C', 'anyL') : [];
    const put = (n, t, w, dp, ap) => { ppl.add(n); out.push([n, dress(R, t, n, w, M), Math.round(Math.pow(R(), 3) * (dp ? 14 : 46) * (p.u > 40 ? 1.8 : 1)), dp || 0, ap ? 1 : 0]); };
    const pk = (L, gp) => pick(st, L, ctx, R, { used, gap: gp });   // gp = 그 사이 지나가야 하는 문장 수 (글 하나에 15문장쯤)
    const root = () => {
      const u = R(); let L = u < (p.ch ? 0.8 : 0.6) ? main : u < 0.84 ? sub : u < 0.93 ? mo : any; if (!L.length) L = main.length ? main : any;
      const x = pk(L, p.ch && L === main ? 0 : C0.gap) || pk(main, p.ch ? 0 : 130) || pk(sub, 250) || (R() < 0.5 ? pk(any, 400) : null) || (out.length < 3 ? pk(main, 0) || pk(any, 0) : null); if (!x) return false;
      const t = say(R, x.t, ctx), n = who(st, p.b, x.w, R, ppl); put(n, t, x.w, 0);
      if (x.w === 'n' && ctx.ME && t.indexOf(ctx.ME) >= 0 && /^(meb|hs|mebig|mefut|meg)$/.test(p.k[0])) remember(cm, p.d, n, t);
      let w = x.w, q = R() < 0.42 ? (R() < 0.35 ? 2 : 1) : 0, prev = n;   // 답글: 앞사람 성격에 맞춰 · 가끔 글쓴이나 처음 쓴 사람이 다시 온다
      while (q-- > 0 && out.length < p.c) {
        const ap = R() < 0.13 && prev !== p.n, y = pk(bank('R', ap ? 'op' : R() < 0.75 && w ? w : 'x'), C0.gap) || (R() < 0.3 ? pk(bank('R', 'x'), 250) : null); if (!y) break;
        const n2 = ap ? p.n : prev !== n && R() < 0.5 ? n : who(st, p.b, '', R, ppl); put(n2, say(R, y.t, ctx), y.w, 1, n2 === p.n); prev = n2; w = '';
      }
      return true;
    };
    const skit = () => {
      const x = pk(bank('S', M), 1500) || pk(bank('S', 'N'), 1500); if (!x) return; const m = {};
      x.t.split(' | ').forEach((s, i) => { const k = s[0]; if (!m[k]) { let n, g = 0; do n = who(st, p.b, '', R, ppl); while (Object.values(m).includes(n) && g++ < 5); m[k] = n; } out.push([m[k], say(R, s.slice(2), ctx), Math.round(R() * (i ? 12 : 40)), i ? 1 : 0, 0]); ppl.add(m[k]); });
    };
    const fk = p.k[0] === 'goat' ? ctx.G : p.k[0] === 'hero' ? ctx.P : null, fan = fk && team && regs(st, p.b).find(r => r[2] === fk && r[0] !== p.n);   // 이 선수를 응원하는 단골이 먼저 온다
    if (fan) { const L = lines(FAV[p.k[0]].join('\n')), x = pk(L, 400); if (x) put(fan[0], say(R, x.t, ctx), '', 0); }
    let g = 0, sk = p.c >= 7 && !p.ch && R() < 0.45 ? rnd(R, 1, p.c >> 1) : -1, vis = team && ctx.O && M !== 'N' && R() < 0.4 ? rnd(R, 2, 6) : -1;
    while (out.length < p.c && g++ < p.c * 3) {
      if (sk >= 0 && out.length >= sk) { sk = -1; skit(); continue; }
      if (vis >= 0 && out.length >= vis) { vis = -1; const x = pk(bank('V', M), 300); if (x) { put(nick(st, null, R), say(R, x.t, ctx), '', 0); if (R() < 0.6) { const y = pk(lines(HELLO.join('\n')), 600); if (y) put(who(st, p.b, '', R, ppl), y.t, '', 1); } } continue; }
      if (!root() && g > p.c) break;
    }
    p.C = out; p.c = out.length; delete p.f;
  }
  function open(st, id) {
    const p = cmOf(st).p.find(x => x.i === +id); if (!p) return null;
    if (!p.C) { if (p.z === 'n' && p.f && p.f.ME && /^(meb|hs|mebig|mefut)$/.test(p.k[0]) && p.t.indexOf(p.f.ME) >= 0) remember(cmOf(st), p.d, p.n, p.t); comments(st, p); }
    if (!p.r) { p.r = 1; p.v++; } return p;
  }

  // ---------------- 화면 ----------------
  const UI = { b: null, p: null, n: 20, y: 0 };
  const esc = s => E.esc(s);
  const tm = (st, p) => p.d === st.date ? `${String(Math.floor(p.m / 60)).padStart(2, '0')}:${String(p.m % 60).padStart(2, '0')}` : `${p.d.slice(5, 7)}.${p.d.slice(8)}`;
  const bName = (st, b) => b === 'HOT' ? '🔥 인기글' : b === 'ALL' ? '⚾ 야구 전체' : b === 'HS' ? `🌱 ${st.hw && st.hw.col ? '대학' : '고교'}야구` : E.tName(st, b);
  function boards(st) { const H = home(st), lg = E.proLg(st); return ['HOT', H, 'ALL'].concat(st.phase === 'hs' ? ['HS'] : [], (lg ? lg.teams.map(t => t.id) : []).filter(x => x !== H)); }
  function fresh(st) {
    if (UI.b !== 'HOT') fill(st, UI.b);
    else {
      const cm = cmOf(st), H = home(st); fill(st, H); fill(st, 'ALL'); if (st.phase === 'hs') fill(st, 'HS');
      const big = cm.f.filter(f => f.k === 'g' && f.d >= E.addDays(st.date, -2) && (f.x[1].wo || f.x[0].def || f.x[1].def || Math.abs(f.s[0] - f.s[1]) >= 8)).slice(-2).map(f => f.x[0].w > 0 ? f.a : f.h); for (const b of new Set(big)) if (b !== H) fill(st, b);
    }
    sortP(cmOf(st).p);
  }
  function enter(st) { if (!UI.b || UI.lid !== st.lid || boards(st).indexOf(UI.b) < 0) UI.b = home(st); UI.lid = st.lid; UI.p = null; UI.n = 20; fresh(st); }
  function list(st) {
    const cm = cmOf(st); if (UI.b !== 'HOT') return cm.p.filter(p => p.b === UI.b);
    const lim = E.addDays(st.date, -10), L = cm.p.filter(p => p.d >= lim).sort((a, b) => b.u - a.u); return sortP(L.slice(0, Math.min(20, Math.max(12, Math.ceil(L.length * 0.22)))));
  }
  function row(st, p) { return `<button class="cm-row${p.r ? ' read' : ''}" data-act="l-cmp" data-v="${p.i}"><span class="cm-t">${p.u >= 90 ? '<i class="cm-hot">HOT</i>' : ''}${UI.b === 'HOT' ? `<i class="cm-b">${esc(bName(st, p.b).replace(/^\S+ /, ''))}</i>` : ''}${esc(p.t)} <b>[${p.c}]</b></span><span class="cm-m">${esc(p.n)} · ${tm(st, p)} · 조회 ${p.v.toLocaleString()} · 추천 ${p.u}</span></button>`; }
  function view(st) {
    const p = UI.p && open(st, UI.p);
    if (p) {
      const best = p.C.filter(c => !c[3]).sort((a, b) => b[2] - a[2])[0], li = list(st), i = li.findIndex(x => x.i === p.i), nb = (x, t) => `<button class="btn small" data-act="l-cmp" data-v="${x ? x.i : ''}" ${x ? '' : 'disabled'}>${t}</button>`;
      return `<div class="l-top"><button class="l-back" data-act="l-cmx">‹ 글 목록</button><span class="spacer"></span><span class="tiny muted">${esc(bName(st, p.b))}</span></div>
        <div class="panel cm-post"><h2>${esc(p.t)}</h2><div class="cm-m">${esc(p.n)} · ${p.d === st.date ? '오늘 ' : ''}${tm(st, p)} · 조회 ${p.v.toLocaleString()}</div><div class="cm-x">${esc(p.x).replace(/\n/g, '<br>')}</div>${p.o ? `<div class="cm-poll">${p.o.map(o => `<div><span>${esc(o[0])}</span><b>${o[1]}%</b><i style="width:${o[1]}%"></i></div>`).join('')}</div>` : ''}
        <div class="cm-up"><button class="btn${p.me ? ' go' : ''}" data-act="l-cmu" data-v="${p.i}">👍 추천 ${p.u}</button></div></div>
        <div class="panel cm-cs"><h3>댓글 ${p.C.length}</h3>${p.C.map(c => `<div class="cm-c${c[3] ? ' re' : ''}"><div class="cm-n"><b>${esc(c[0])}</b>${c[4] ? '<i class="cm-op">글쓴이</i>' : ''}${c === best && c[2] >= 12 ? '<i class="cm-hot">BEST</i>' : ''}<span>${c[2] ? '👍 ' + c[2] : ''}</span></div><div>${esc(c[1])}</div></div>`).join('')}</div>
        <div class="row l-artnav">${nb(li[i - 1], '‹ 이전 글')}<span class="spacer"></span>${nb(li[i + 1], '다음 글 ›')}</div>`;
    }
    UI.p = null; const L = list(st);
    return `<div class="l-top"><button class="l-back" data-act="l-pg-x">‹ 홈으로</button><b class="l-brand">💬 팬 커뮤니티</b><span class="spacer"></span><span class="tiny muted">${E.mdTxt(st.date)}</span></div>
      <div class="l-mf cm-tabs">${boards(st).map(b => `<button class="${UI.b === b ? 'on' : ''}" data-act="l-cmb" data-v="${b}">${esc(bName(st, b))}</button>`).join('')}</div>
      <div class="cm-list">${L.slice(0, UI.n).map(x => row(st, x)).join('') || '<div class="small muted" style="padding:14px 4px">아직 글이 없다. 하루 이틀 지나고 다시 와 보자.</div>'}</div>${L.length > UI.n ? '<button class="btn block" data-act="l-cmm" style="margin-top:8px">더 보기</button>' : ''}
      <div class="tiny muted" style="margin:10px 2px">게임이 만든 가상의 글이다. 실제 선수나 팬과는 관련이 없다.</div>`;
  }
  function click(st, act, v) {   // true = 맨 위로 · 숫자 = 그 높이로 · null = 그대로
    if (act === 'l-cm') { enter(st); return true; }
    if (act === 'l-cmb') { UI.b = v; UI.n = 20; UI.p = null; fresh(st); return true; }
    if (act === 'l-cmp') { if (!v) return null; if (!UI.p) UI.y = window.scrollY; UI.p = +v; open(st, v); return true; }
    if (act === 'l-cmx') { UI.p = null; return UI.y || true; }
    if (act === 'l-cmm') UI.n += 20;
    if (act === 'l-cmu') { const p = cmOf(st).p.find(x => x.i === +v); if (p) { p.me = p.me ? 0 : 1; p.u += p.me ? 1 : -1; } }
    return null;
  }
  const isNew = st => { const cm = st.cm; return !!(cm && cm.f.some(f => f.i > (cm.done[home(st)] || 0))); };
  const trim = st => { if (st.cm) { st.cm.p = st.cm.p.slice(0, 40); st.cm.f = st.cm.f.slice(-20); } };
  return { init(e) { E = e; }, onBox, onMine, ev, pop, news, view, click, isNew, trim, _t: { cmOf, fill, fresh, open, list, UI, bank, chatBank, lines, home, boards, season } };
})();
window.Fans = Fans;
