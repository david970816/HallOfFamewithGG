// ================================================================
// 리그모드(감독): 국제대회 — 아시안게임 · 올림픽 · WBC · 프리미어12 (2026-12-23 사용자 요청)
//   직접 뛰지는 않고 대표팀 명단과 결과만 본다. 아시안게임 금메달 · 올림픽 메달이면 미필 선수가 병역 특례를 받는다 (p.sv = 2)
//   lg.G.nt = { cur: { k, y, d, e, sq: [[id, 이름, 구단, 포지션, 미필]], T: [나라], grp: [[번호]], G: [[날짜, 라운드, a, b, 점수a, 점수b, 수훈]], st, top, ko }, hist: [{ y, k, top, ko, sq }] }
//   경기 결과는 개막일에 한꺼번에 정하고, 화면에는 오늘까지의 경기만 보여 준다. 뽑힌 선수는 대회가 끝날 때까지 소속팀 경기에 못 나온다 (away)
// ================================================================
window.Itl = (() => {
  const M = Modes, L = Life.LG, T = M._t; let H = {}; const bind = h => { H = h; };
  const ov = p => M.dispOvr(p.r, p.pos), isP = p => L.isP(p.pos), grp = p => isP(p) ? 'P' : p.pos === 'C' ? 'C' : /F$/.test(p.pos) ? 'O' : 'I', pko = x => L.POS_KO[x] || x, esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // r = 전력 (한국 0 기준), n = 명단 인원, c = 구단별 최대 인원
  const C = {
    ol: { n: '올림픽', ic: '🏅', n1: 24, c: 5, need: 3, grp: 2, r: { 한국: 0, 일본: 3, 미국: 2, 도미니카공화국: 2, 베네수엘라: 1, 대만: -1 } },
    ag: { n: '아시안게임', ic: '🏅', n1: 24, c: 3, need: 1, grp: 2, r: { 한국: 4, 일본: 0, 대만: 0, 중국: -5, 필리핀: -10, 홍콩: -11, 태국: -13, 파키스탄: -14 } },
    p12: { n: '프리미어12', ic: '🏆', n1: 28, c: 6, grp: 2, r: { 한국: 0, 일본: 4, 미국: 1, 대만: 1, 베네수엘라: 1, 도미니카공화국: 1, 멕시코: 0, 쿠바: 0, 푸에르토리코: -1, 파나마: -2, 호주: -2, 네덜란드: -2 } },
    wbc: { n: 'WBC', ic: '🌎', n1: 30, c: 7, grp: 4, r: { 한국: 0, 미국: 5, 일본: 5, 도미니카공화국: 5, 베네수엘라: 3, 푸에르토리코: 1, 멕시코: 1, 쿠바: 0, 대만: -1, 캐나다: 0, 이탈리아: 0, 네덜란드: 0, 파나마: -1, 콜롬비아: -2, 호주: -2, 이스라엘: -2, 영국: -4, 니카라과: -4, 체코: -6, 브라질: -5 } },
  };
  const CITY = { ol2028: 'LA', ol2032: '브리즈번', ag2030: '도하', ag2034: '리야드' };
  const kOf = y => ['ol', 'wbc', 'ag', 'p12'][((y % 4) + 4) % 4], dOf = y => { const k = kOf(y); return `${y}-${k === 'ol' ? '07-13' : k === 'wbc' ? '03-05' : k === 'p12' ? '11-08' : y === 2030 || y === 2034 ? '11-06' : '09-24'}`; };
  const nmOf = (k, y) => `${y} ${CITY[k + y] ? CITY[k + y] + ' ' : ''}${C[k].n}`, st = lg => lg.G.nt || (lg.G.nt = { cur: null, hist: [] }), rng = (lg, k) => T.makeRng(T.hash(`${lg.seed}|itl|${k}`));
  const PL = { 1: '우승', 2: '준우승', 3: '3위', 4: '4위', q: '8강', g: '조별리그 탈락' }, MD = { 1: '금메달', 2: '은메달', 3: '동메달' }, plT = (k, p) => C[k].need && MD[p] ? MD[p] : PL[p] || '';
  // ---------- 대표팀 명단 ----------
  function squad(lg, k) {
    const c = C[k], A = [], inj = (lg.cur && lg.cur.inj) || {}, add = (id, t, sm) => { const p = lg.cards[id] || lg.players[id]; if (!p || p.foreign || p.filler || p.ret || p.il || inj[id] || !p.age) return; const s = lg.cur && lg.cur.stats[id], n = !s ? 0 : isP(p) ? Math.min(1, s.p.outs / 200) : Math.min(1, s.b.PA / 250), un = c.need && !p.sv && !lg.cards[id]; A.push({ id, p, t, un, v: ov(p) + n * 2 + (un ? 2 : 0) + (sm ? -2 : 0) }); };
    for (const t of lg.teams) for (const id of t.id === lg.my && lg.own ? lg.own.concat(Object.keys(lg.cards)) : t.roster.concat(t.fr || [])) add(id, t.id); if (c.need) for (const e of lg.sv || []) if (e.k === 'sm') add(e.id, e.t, 1);
    A.sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1)); const n = c.n1, P = Math.round(n * 14 / 30), Q = { P, C: Math.max(2, Math.round(n / 10)), I: Math.round(n * 7 / 30) }; Q.O = n - Q.P - Q.C - Q.I; const by = {}, out = []; let wild = k === 'ag' ? 3 : 99;
    const ok = x => x.p.age <= 25, take = x => { if (out.indexOf(x) >= 0 || !Q[grp(x.p)] || (by[x.t] || 0) >= c.c) return 0; Q[grp(x.p)]--; by[x.t] = (by[x.t] || 0) + 1; out.push(x); return 1; };
    if (k === 'ag') { for (const x of A) if (wild && !ok(x) && x.p.age <= 29 && take(x)) wild--; for (const x of A) if (ok(x)) take(x); } else for (const x of A) take(x);
    const o = { P: 0, C: 1, I: 2, O: 3 }; return out.sort((a, b) => o[grp(a.p)] - o[grp(b.p)] || b.v - a.v).map(x => [x.id, x.p.name, x.t, x.p.pos, x.un ? 1 : 0]);
  }
  // ---------- 대회 진행 ----------
  const pois = (R, l) => { let k = 0, p = Math.exp(-l), s = p, u = R(); while (u > s && k < 25) { k++; p *= l / k; s += p; } return k; };
  function table(c, g, upto) {   // 조 순위: 승 → 득실점
    const S = g.map(i => ({ i, w: 0, l: 0, d: 0 })), m = new Map(S.map(s => [s.i, s])); for (const x of c.G) { if (x[1] !== '조별리그' || x[0] > upto || !m.has(x[2])) continue; const a = m.get(x[2]), b = m.get(x[3]), z = x[4] - x[5]; (z > 0 ? a : b).w++; (z > 0 ? b : a).l++; a.d += z; b.d -= z; }
    return S.sort((a, b) => b.w - a.w || b.d - a.d || a.i - b.i);
  }
  function build(lg, c) {
    const D = C[c.k], R = rng(lg, `${c.k}${c.y}`), T0 = c.T = Object.keys(D.r), r = T0.map(t => D.r[t]), ref = { ol: 85, ag: 80, p12: 85, wbc: 84.5 }[c.k], sp = c.sq.map(x => lg.cards[x[0]] || lg.players[x[0]]).filter(Boolean); if (sp.length) r[0] += L.clamp((sp.reduce((a, p) => a + ov(p), 0) / sp.length - ref) * 0.4, -2, 2);
    const ord = T0.map((t, i) => [i, r[i] + R() * 2]).sort((a, b) => b[1] - a[1]).map(x => x[0]); c.grp = Array.from({ length: D.grp }, () => []); ord.forEach((t, i) => { const q = Math.floor(i / D.grp), j = i % D.grp; c.grp[q % 2 ? D.grp - 1 - j : j].push(t); }); c.G = [];
    const one = (d, rn, a, b) => {
      let x = pois(R, Math.min(12, 4.5 * Math.exp((r[a] - r[b]) * 0.05))), y = pois(R, Math.min(12, 4.5 * Math.exp((r[b] - r[a]) * 0.05))); if (x === y) { if (R() < 0.5 + (r[a] - r[b]) * 0.03) x++; else y++; } let h = '';
      if (a === 0 || b === 0) { const me = a === 0 ? x : y, op = a === 0 ? y : x; if (me > op && c.sq.length) { const pt = op <= 2 && R() < 0.5, Z = c.sq.filter(s => pt ? s[3] === 'SP' : !L.isP(s[3])), s = Z[Math.floor(R() * R() * Z.length)]; if (s) h = pt ? `${s[1]} ${5 + Math.floor(R() * 3)}이닝 ${Math.min(op, R() < 0.5 ? 0 : 1) || '무'}실점` : `${s[1]} ${1 + Math.floor(R() * 3)}안타 ${Math.min(me, 1 + Math.floor(R() * 3))}타점`; } }
      c.G.push([d, rn, a, b, x, y, h]); return x > y ? [a, b] : [b, a];
    };
    let end = 0; for (const g of c.grp) { const q = g.slice(); if (q.length % 2) q.push(-1); const n = q.length; for (let d = 0; d < n - 1; d++) { for (let i = 0; i < n / 2; i++) { const a = q[i], b = q[n - 1 - i]; if (a >= 0 && b >= 0) one(L.addDays(c.d, d), '조별리그', a, b); } q.splice(1, 0, q.pop()); end = Math.max(end, d); } }
    const at = n => L.addDays(c.d, end + n), S = c.grp.map(g => table(c, g, '9999').map(s => s.i)); let pl = {}, last = 4;
    const fin = (a, b, n, th) => { if (th) { const z = one(at(n), c.k === 'p12' ? '3위 결정전' : '동메달전', a[1], b[1]); pl[z[0]] = 3; pl[z[1]] = 4; } else { pl[a[1]] = 3; pl[b[1]] = 3; } const f = one(at(n + 1), '결승', a[0], b[0]); pl[f[0]] = 1; pl[f[1]] = 2; last = n + 1; };
    if (c.k === 'wbc') { const q = [[0, 1], [2, 3], [1, 0], [3, 2]].map(([a, b], i) => one(at(2 + (i >> 1)), '8강', S[a][0], S[b][1])); q.forEach(x => { pl[x[1]] = 'q'; }); fin(one(at(5), '4강', q[0][0], q[1][0]), one(at(5), '4강', q[2][0], q[3][0]), 6, 0); }
    else if (c.k === 'ol') { const a = one(at(1), '8강', S[0][1], S[1][2]), b = one(at(1), '8강', S[1][1], S[0][2]); pl[a[1]] = 'q'; pl[b[1]] = 'q'; fin(one(at(2), '준결승', S[0][0], b[0]), one(at(2), '준결승', S[1][0], a[0]), 3, 1); }
    else fin(one(at(2), '준결승', S[0][0], S[1][1]), one(at(2), '준결승', S[1][0], S[0][1]), 3, 1);
    c.G.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0); c.e = at(last); c.top = [1, 2, 3].map(n => T0.filter((t, i) => pl[i] === n)).flat().slice(0, 4); c.ko = pl[0] || 'g'; c.st = 'on';
  }
  const mineIn = (lg, c) => c.sq.filter(x => x[2] === lg.my), tn = (lg, t) => (lg.teams.find(x => x.id === t) || {}).name || t;
  function sqTxt(lg, c) { const g = { P: '투수', C: '포수', I: '내야수', O: '외야수' }; return Object.keys(g).map(k => `■ ${g[k]}\n${c.sq.filter(x => grp({ pos: x[3] }) === k).map(x => `${x[1]}(${tn(lg, x[2])})`).join(', ')}`).join('\n'); }
  function finish(lg, c) {
    const S = st(lg), D = C[c.k], win = !!D.need && c.ko !== 'g' && +c.ko <= D.need, nm = nmOf(c.k, c.y), E = [], d = lg.G.w.date; c.st = 'end';
    if (win) for (const x of c.sq) { const p = lg.players[x[0]]; if (!p || p.sv || lg.cards[x[0]]) continue; lg.players[x[0]] = Object.assign({}, p, { sv: 2 }); const e = (lg.sv || []).find(q => q.id === x[0]); if (e && e.k !== 'tj') e.to = L.addDays(d, 7); E.push(x); if (x[2] === lg.my) H.mood(lg, x[0], 10); }
    S.hist.unshift({ y: c.y, k: c.k, top: c.top, ko: c.ko, ex: E.map(x => x[1]), kg: c.G.filter(g => !g[2] || !g[3]).map(g => { const m = !g[2]; return [g[0], g[1], c.T[m ? g[3] : g[2]], m ? g[4] : g[5], m ? g[5] : g[4], g[6]]; }), sq: c.sq.map(x => [x[1], x[2], x[3]]) }); if (S.hist.length > 20) S.hist.length = 20; const my = E.filter(x => H.team(lg, x[0]) === lg.my);
    const m = H.say(lg, { cat: '리그', from: 'KBO', title: `[뉴스] ${nm} 한국 ${plT(c.k, c.ko)}${win ? ' — 병역 특례 확정' : ''}`, body: `우승은 ${c.top[0]}이다. 한국은 ${c.ko === 'g' ? '조별리그에서 탈락했다' : plT(c.k, c.ko) + '(으)로 대회를 마쳤다'}.\n\n■ 한국 경기\n${c.G.filter(g => !g[2] || !g[3]).map(g => gTxt(c, g)).join('\n')}${E.length ? `\n\n■ 병역 특례 (예술체육요원)\n${E.map(x => `${x[1]}(${tn(lg, x[2])})`).join(', ')}` : win ? '\n\n명단에 병역이 남은 선수는 없었다.' : ''}${my.length ? `\n\n우리 구단에서는 ${my.map(x => x[1]).join(', ')} 선수가 군 입대 걱정을 덜었다.` : ''}` }); m.mg1 = my.length ? 1 : undefined;
  }
  const gTxt = (c, g) => { const me = !g[2] ? [g[4], g[5], c.T[g[3]]] : [g[5], g[4], c.T[g[2]]]; return `${L.mdTxt(g[0])} ${g[1]} ${me[0] > me[1] ? '승' : '패'} ${me[0]}:${me[1]} ${me[2]}${g[6] ? ` (${g[6]})` : ''}`; };
  function daily(lg) {
    const G = lg.G; if (G.out || G.end) return; const S = st(lg), d = G.w.date, y = +d.slice(0, 4), k = kOf(y), D = dOf(y); let c = S.cur;
    if (!(c && c.y === y) && d >= L.addDays(D, -21) && d <= D) {
      c = S.cur = { k, y, d: D, sq: squad(lg, k), st: 'sq' }; const my = mineIn(lg, c), un = c.sq.filter(x => x[4]); for (const x of my) H.mood(lg, x[0], 3);
      const m = H.say(lg, { cat: '리그', from: 'KBO', title: `[뉴스] ${nmOf(k, y)} 야구 국가대표 ${c.sq.length}명 발표`, body: `${L.mdTxt(D)}에 개막한다.${C[k].need ? ` ${k === 'ag' ? '금메달을' : '메달을'} 따면 병역이 남은 ${un.length}명이 특례를 받는다.` : ''}\n\n${sqTxt(lg, c)}${my.length ? `\n\n우리 구단에서는 ${my.map(x => x[1] + (x[4] ? '(미필)' : '')).join(', ')} 선수가 뽑혔다.` : '\n\n우리 구단에서는 뽑힌 선수가 없다.'}\n\n대표로 뽑힌 선수는 ${L.mdTxt(L.addDays(D, -NT.pre))}부터 대회가 끝날 때까지 소속팀 경기에 나오지 못한다. 결과는 [KBO] › [국제대회]에서 볼 수 있다.` }); m.mg1 = my.length ? 1 : undefined;
    }
    if (!c) return; if (c.st === 'sq' && d >= c.d) build(lg, c); away(lg, c, d); if (c.st === 'on' && d >= c.e) finish(lg, c);
  }
  // 대표팀 차출 (2026-12-24 사용자 요청): 개막 이틀 전부터 대회가 끝날 때까지 소속팀 경기에 못 나온다. lg.cur.nat = { y, e 돌아오는 날, ids: {선수 id: 1} }
  const NT = { pre: 2 };
  function away(lg, c, d) {
    const u = lg.cur, md = d.slice(5); if (!u) return; const me = () => mineIn(lg, c).filter(x => lg.own.indexOf(x[0]) >= 0 || lg.cards[x[0]]), nm = A => A.map(x => `${x[1]} (${pko(x[3])})`).join(', '), play = u.phase === 'reg' && u.day > 0;
    if (!u.nat && c.nt !== c.y && c.st !== 'end' && d >= L.addDays(c.d, -NT.pre) && u.phase !== 'post' && u.phase !== 'done') {
      c.nt = c.y; u.nat = { y: c.y, ids: Object.fromEntries(c.sq.map(x => [x[0], 1])) }; const A = me(); if (!A.length || !play) return;
      const m = H.say(lg, { cat: '구단', from: '운영팀', title: `✈️ ${nmOf(c.k, c.y)} 대표팀 소집 — ${A.length}명이 자리를 비웁니다`, body: `${nm(A)}\n\n대회가 끝날 때까지 우리 팀 경기에 나올 수 없습니다. 라인업에 있는 선수는 다른 선수로 바꿔 주세요. 다른 구단도 대표 선수 없이 경기합니다.` }); m.mg1 = 1; m.go = 'lu'; m.gt = '라인업 고치러 가기 ›';
    } else if (u.nat && (c.st === 'end' || (c.e && d > c.e) || u.nat.y !== c.y || u.phase === 'post')) {
      delete u.nat; const A = me(); if (!A.length || !play) return; const m = H.say(lg, { cat: '구단', from: '운영팀', title: `🛬 대표팀에 갔던 ${A.length}명이 돌아왔습니다`, body: `${nm(A)}\n\n오늘부터 다시 경기에 나갈 수 있습니다. 라인업에 넣으시려면 [라인업]에서 바꿔 주세요.` }); m.mg1 = 1; m.go = 'lu'; m.gt = '라인업 고치러 가기 ›';
    }
  }
  // ---------- 화면 ----------
  const fl = t => esc(t);
  function banner(lg) { const c = st(lg).cur, d = lg.G.w.date; if (!c || c.st === 'end') return ''; const g = c.G && c.G.filter(x => x[0] <= d && (!x[2] || !x[3])).slice(-1)[0]; return `<button class="btn block" data-act="m-kbo" data-v="nat" style="margin-bottom:10px">${C[c.k].ic} ${esc(nmOf(c.k, c.y))} · ${g ? esc(gTxt(c, g).replace(/ \(.*\)$/, '')) : c.st === 'sq' ? `${L.mdTxt(c.d)} 개막` : '진행 중'} ›</button>`; }
  // 2026-12-23 (사용자 요청): 대회 목록 → 대회를 누르면 그 안에서 현황 (V.itv = 연도)
  const BK = '<button class="btn small" data-act="m-itv" data-v="" style="margin-bottom:8px">‹ 대회 목록</button>', G4 = { P: '투수', C: '포수', I: '내야수', O: '외야수' };
  function view(lg, V) {
    const S = st(lg), y = +V.itv || 0, h = S.hist.find(x => x.y === y); if (y && S.cur && S.cur.y === y) return BK + now(lg, V); if (y && h) return BK + past(lg, h); if (y) return BK + next(lg, y);
    const c = S.cur, d = lg.G.w.date, y0 = +d.slice(0, 4), row = (k, y, sub, tag, on) => `<button class="panel l-nowc${on ? ' on' : ''}" data-act="m-itv" data-v="${y}"><span>${C[k].ic}</span><span><b>${esc(nmOf(k, y))}</b><i>${sub}</i></span><em>${tag ? `${tag} ` : ''}›</em></button>`, sec = (t, L) => L.length ? `<h3 class="l-nth">${t}</h3>${L.join('')}` : '';
    const nw = c && c.st !== 'end' ? [row(c.k, c.y, c.st === 'on' ? `${L.mdTxt(c.d)} ~ ${L.mdTxt(c.e)}` : `${L.mdTxt(c.d)} 개막 · 대표팀 ${c.sq.length}명 발표`, c.st === 'on' ? '진행 중' : '명단 발표', 1)] : [];
    const nx = [0, 1, 2, 3, 4].map(i => y0 + i).filter(y => dOf(y) > d && !(c && c.y === y)).slice(0, 4).map(y => { const k = kOf(y); return row(k, y, `${y === y0 ? '' : `${y}년 `}${L.mdTxt(dOf(y))} 개막${C[k].need ? ` · ${k === 'ag' ? '금메달' : '메달'} 병역 특례` : ''}`); });
    return sec('열리는 대회', nw) + sec('다가오는 대회', nx) + sec('지난 대회', S.hist.map(h => row(h.k, h.y, `한국 <b>${plT(h.k, h.ko)}</b> · 우승 ${esc(h.top[0])}${h.ex && h.ex.length ? ` · 병역 특례 ${h.ex.length}명` : ''}`)));
  }
  function next(lg, y) {
    const k = kOf(y), D = C[k], T0 = Object.keys(D.r); return `<div class="panel"><h3>${D.ic} ${esc(nmOf(k, y))}</h3><div class="small">${y}년 ${L.mdTxt(dOf(y))} 개막 · ${T0.length}개국 · ${D.grp}개 조 · 명단 ${D.n1}명</div><div class="tiny muted" style="margin-top:4px">${k === 'ag' ? '25세 이하 선수가 주축이고 와일드카드는 3명이다. ' : ''}${D.need ? `${k === 'ag' ? '금메달을' : '동메달 이상을'} 따면 명단에 든 미필 선수가 병역 특례를 받는다. ` : ''}대표팀 명단은 개막 3주 전에 발표된다.</div></div><div class="panel"><h3>참가국</h3><div class="small">${T0.map(esc).join(' · ')}</div></div>`;
  }
  function past(lg, h) {
    return `<div class="panel"><h3>${C[h.k].ic} ${esc(nmOf(h.k, h.y))}</h3><div class="small">한국 <b>${plT(h.k, h.ko)}</b> · 우승 <b>${esc(h.top[0])}</b> · 준우승 ${esc(h.top[1])}</div></div>
      ${h.kg && h.kg.length ? `<div class="panel"><h3>한국 경기</h3>${h.kg.map(g => `<div class="tiny muted" style="margin-top:6px">${L.mdTxt(g[0])} · ${esc(g[1])}</div><div class="itl-g me"><span class="${g[3] > g[4] ? 'w' : ''}">한국</span><b class="num">${g[3]} : ${g[4]}</b><span class="${g[4] > g[3] ? 'w' : ''}">${esc(g[2])}</span>${g[5] ? `<i class="tiny muted">${esc(g[5])}</i>` : ''}</div>`).join('')}</div>` : ''}
      ${h.ex && h.ex.length ? `<div class="panel"><h3>병역 특례</h3><div class="small">${h.ex.map(esc).join(' · ')}</div></div>` : ''}
      ${h.sq && h.sq.length ? `<div class="panel"><h3>한국 대표팀 <span class="tiny muted">${h.sq.length}명</span></h3>${Object.keys(G4).map(k => `<div class="tiny muted" style="margin:6px 0 3px">${G4[k]}</div><div class="small">${h.sq.filter(x => grp({ pos: x[2] }) === k).map(x => `${esc(x[0])}<span class="muted">(${esc(tn(lg, x[1]))})</span>`).join(' · ')}</div>`).join('')}</div>` : ''}`;
  }
  function now(lg, V) {
    const c = st(lg).cur, d = lg.G.w.date;
    const D = C[c.k], on = (c.G || []).filter(g => g[0] <= d), me = on.filter(g => !g[2] || !g[3]), sc = g => `<div class="itl-g${!g[2] || !g[3] ? ' me' : ''}"><span class="${g[4] > g[5] ? 'w' : ''}">${fl(c.T[g[2]])}</span><b class="num">${g[4]} : ${g[5]}</b><span class="${g[5] > g[4] ? 'w' : ''}">${fl(c.T[g[3]])}</span>${g[6] ? `<i class="tiny muted">${esc(g[6])}</i>` : ''}</div>`;
    let h = `<div class="panel"><h3>${D.ic} ${nmOf(c.k, c.y)}</h3><div class="small">${c.st === 'end' ? `한국 <b>${plT(c.k, c.ko)}</b> · 우승 <b>${fl(c.top[0])}</b> · 준우승 ${fl(c.top[1])}` : c.st === 'on' ? `진행 중 · ${L.mdTxt(c.d)} ~ ${L.mdTxt(c.e)}` : `${L.mdTxt(c.d)} 개막`}</div>${D.need ? `<div class="tiny muted" style="margin-top:4px">${c.k === 'ag' ? '금메달을' : '동메달 이상을'} 따면 명단에 든 미필 선수가 병역 특례를 받는다.</div>` : ''}</div>`;
    if (on.length) {
      const ko = on.filter(g => g[1] !== '조별리그'), all = V.itA, days = [...new Set(on.map(g => g[0]))].reverse(), Z = all ? days : [];
      if (ko.length) h += `<div class="panel"><h3>토너먼트</h3>${[...new Set(ko.map(g => g[1]))].reverse().map(r => `<div class="tiny muted" style="margin-top:6px">${r}</div>${ko.filter(g => g[1] === r).map(sc).join('')}`).join('')}</div>`;
      h += `<div class="panel"><h3>한국 경기</h3>${me.slice().reverse().map(g => `<div class="tiny muted" style="margin-top:6px">${L.mdTxt(g[0])} · ${g[1]}</div>${sc(g)}`).join('') || '<div class="small muted">아직 없다.</div>'}</div>
        <div class="panel"><h3>조별리그</h3>${c.grp.map((g, i) => `<div class="tiny muted" style="margin-top:6px">${'ABCD'[i]}조</div><table class="lg l-mini"><tr><th>순위</th><th>나라</th><th>승</th><th>패</th><th>득실</th></tr>${table(c, g, d).map((s, n) => `<tr class="${s.i ? '' : 'me'}"><td>${n + 1}</td><td>${fl(c.T[s.i])}</td><td>${s.w}</td><td>${s.l}</td><td>${s.d > 0 ? '+' : ''}${s.d}</td></tr>`).join('')}</table>`).join('')}</div>
        <div class="panel"><button class="l-link" data-act="m-itl">${all ? '전체 경기 접기' : `전체 경기 보기 (${on.length})`}</button>${Z.map(q => `<div class="tiny muted" style="margin-top:6px">${L.mdTxt(q)}</div>${on.filter(g => g[0] === q).map(sc).join('')}`).join('')}</div>`;
    }
    const g4 = G4; h += `<div class="panel"><h3>한국 대표팀 <span class="tiny muted">${c.sq.length}명</span></h3>${Object.keys(g4).map(k => `<div class="tiny muted" style="margin:6px 0 3px">${g4[k]}</div><div class="itl-sq">${c.sq.filter(x => grp({ pos: x[3] }) === k).map(x => `<button class="${x[2] === lg.my ? 'me' : ''}" data-act="m-l-pl" data-v="${esc(x[0])}"><b>${esc(x[1])}</b><span>${esc(tn(lg, x[2]))} · ${esc(pko(x[3]))}${x[4] ? c.st === 'end' && +c.ko <= D.need ? ' · 특례' : ' · 미필' : ''}</span></button>`).join('')}</div>`).join('')}</div>`;
    return h;
  }
  return { bind, daily, view, banner, squad, kOf, dOf, nmOf, _t: { build, C, st } };
})();
