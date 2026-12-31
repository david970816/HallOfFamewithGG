// ================================================================
// 리그모드(감독): 스카우트 — 고교 · 대학 · 독립리그 선수와 순위, 관심 선수, 영입 부탁, 보관함 선수 합류 (2026-12-23 사용자 요청)
//   아마추어 선수는 저장하지 않고 번호와 씨앗으로 그때그때 만든다 (같은 번호 = 언제나 같은 선수). 저장은 부탁과 관심 목록만
//     A:h:<졸업 해>:<번호> 고교 · A:c:<졸업 해>:<번호> 대학 · A:i:<입단 해>:<번호> 독립리그
//   lg.G.am = { fav: [id], dr: [id] 지명 부탁, dev: [{id, d}] 육성 부탁(d = 답이 오는 날), got: [{t, p}] 1월 합류, no: {id: 해} 떠난 선수 }
//   lg.G.vq = [{ c: 카드 id, age, k: 'dev'|'dr', ok }] 보관함 선수 합류 부탁
// ================================================================
window.Sct = (() => {
  const M = Modes, L = Life.LG, T = M._t, MAXR = 3, DAY = '09-17';
  const LV = {
    h: { n: '고교', len: 26, s: '03-20', e: '09-10', up: 13, T: ['덕수고', '경남고', '광주일고', '휘문고', '부산고', '대구고', '충암고', '장충고', '배재고', '서울고', '천안북일고', '유신고', '인천고', '강릉고', '세광고', '마산용마고', '경북고', '선린인터넷고', '야탑고', '대전고', '청주고', '군산상고', '포항제철고', '상원고'], c: [84, 48, 24], ov: [65, 17], pot: [0, 6], gem: 0.02, step: 3.5, age: 19 },
    c: { n: '대학', len: 22, s: '03-25', e: '10-20', up: 9, T: ['연세대', '고려대', '성균관대', '한양대', '동국대', '경희대', '홍익대', '중앙대'], c: [24, 16], ov: [66, 16], pot: [-2, 4], gem: 0.02, step: 2, age: 23 },
    i: { n: '독립리그', len: 40, s: '03-30', e: '10-10', up: 9, T: ['연천 미라클', '성남 맥파이스', '가평 웨일스', '용인 드래곤즈', '화성 코리요', '수원 파인이그스'], c: [48], ov: [61, 17], pot: [-8, 3], gem: 0.035, step: 1 },
  }, POOL = ['SP', 'SP', 'SP', 'RP', 'RP', 'C', 'SS', '2B', '3B', '1B', 'CF', 'LF', 'RF'], PB = ['con', 'pow', 'eye', 'spd', 'def', 'arm'], PP = ['vel', 'ctl', 'stf', 'brk', 'sta', 'men'], KO = { con: '컨택', pow: '파워', eye: '선구안', spd: '주력', def: '수비', arm: '어깨', vel: '구속', ctl: '제구', stf: '구위', brk: '변화구', sta: '체력', men: '멘탈' };
  let H = {}; const bind = h => { H = h; };
  const ov = p => M.dispOvr(p.r, p.pos), isP = p => L.isP(p.pos), clamp = L.clamp, u01 = (lg, k) => T.hash(`${lg.seed}|am|${k}`) % 100003 / 100003, esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), pko = p => L.POS_KO[p.pos] || p.pos, isA = id => /^A:[hci]:\d+:\d+$/.test(id), st = lg => lg.G.am || (lg.G.am = { fav: [], dr: [], dev: [], got: [], no: {} }), tn = (lg, t) => (lg.teams.find(x => x.id === t) || {}).name || t;
  const dqE = (lg, id) => (lg.dq && lg.dq.L || []).find(x => x.p.id === id) || null, done = lg => !!(lg.dq && lg.dq.y === lg.year), dT = lg => L.mdTxt(`${lg.year}-${DAY}`);
  // ---------- 세대 (2026-12-23 사용자 요청): 고교 졸업 해마다 재목의 많고 적음이 다르다. 그 세대는 대학에 가서도 이어진다 ----------
  const GN = { gold: ['황금세대', 4.5, 6, 3], good: ['풍년', 2, 3, 1.6], norm: ['평년 수준', 0, 0, 1], lean: ['흉작', -3, -3, 0.6] };   // [이름, 상위권 실력, 잠재력, 숨은 재목 배수]
  const genK = (lg, y) => { const u = u01(lg, 'gen|' + y); return u < 0.12 ? 'gold' : u < 0.36 ? 'good' : u < 0.78 ? 'norm' : 'lean'; };
  // ---------- 선수 만들기 ----------
  let MM = { k: '', m: new Map() };
  const memo = (lg, k, f) => { const s = `${lg.seed}|${lg.G.w.seed}`; if (MM.k !== s || MM.m.size > 4000) MM = { k: s, m: new Map() }; if (!MM.m.has(k)) MM.m.set(k, f()); return MM.m.get(k); };
  const indOf = (lg, n, y) => { const len = 2 + Math.floor(u01(lg, 'il|' + n) * 3), off = Math.floor(u01(lg, 'io|' + n) * len), y0 = Math.floor((y + off) / len) * len - off; return { y0, len }; };
  function make(lg, id, y) {   // y년의 모습. 그해에 없으면 null
    if (!isA(id)) return null; return memo(lg, id + '@' + y, () => {
      const [, lv, c0, n0] = id.split(':'), c = +c0, n = +n0, V = LV[lv], left = lv === 'i' ? 0 : c - y; if (lv === 'i' ? indOf(lg, n, y).y0 !== c || n >= V.c[0] : left < 0 || left >= V.c.length || n >= V.c[left]) return null;
      const R = T.makeRng(T.hash(`${lg.seed}|amp|${id}`)), z = u01(lg, 'z|' + id), p = T.genPlayer(R, id, POOL[Math.floor(R() * POOL.length)], 60, { star: false }); delete p.closer; delete p.foreign; const G9 = lv === 'h' ? GN[genK(lg, c)] : lv === 'c' ? GN[genK(lg, c - 4)] : GN.norm, g9 = (1 - z) * (lv === 'h' ? 1 : 0.6);
      const to = Math.round(V.ov[0] - V.ov[1] * z + G9[1] * g9 + (R() - 0.5) * 3), K = isP(p) ? PP : PB; p.age = lv === 'i' ? 20 + Math.floor(R() * 6) : V.age; for (let g = 0; g < 80 && ov(p) < to; g++) for (const k of K) p.r[k] = Math.min(99, p.r[k] + 0.5); if (ov(p) > to) M.lowerTo(p, to); L.rkCap(p);
      L.frPot(lg.G.w, p, V.pot[0] + V.pot[1] * (1 - 2 * z) + G9[2] * g9); if (u01(lg, 'gem|' + id) < V.gem * G9[3]) p.pot = Math.max(p.pot, Math.round(78 + R() * 12));   // 아주 가끔 숨은 재목
      const d = lv === 'i' ? (y - c) * V.step : -left * V.step; p.age += lv === 'i' ? y - c : -left; if (d) { for (const k of K) p.r[k] = Math.round(clamp(p.r[k] + d, 20, 99) * 10) / 10; if (lv === 'i') p.pot = Math.max(p.pot, ov(p)); }
      p.alv = lv; p.asc = V.T[n % V.T.length]; p.agr = lv === 'h' ? 3 - left : lv === 'c' ? 4 - left : 0; return p;
    });
  }
  const get = (lg, id) => isA(id) && !lg.players[id] ? make(lg, id, lg.year) : null;
  function list(lg, lv) {   // 올해 뛰는 선수 모두 (이미 프로에 간 독립리그 선수는 뺀다)
    const y = lg.year, V = LV[lv], out = [], no = st(lg).no; if (lv === 'i') { for (let n = 0; n < V.c[0]; n++) out.push(`A:i:${indOf(lg, n, y).y0}:${n}`); } else V.c.forEach((m, l) => { for (let n = 0; n < m; n++) out.push(`A:${lv}:${y + l}:${n}`); });
    return out.filter(id => !(lv === 'i' && (no[id] || lg.players[id]))).map(id => make(lg, id, y)).filter(Boolean);
  }
  const last = p => p.alv === 'i' || (p.alv === 'h' ? p.agr === 3 : p.agr === 4);   // 올해 드래프트에 나온다
  const grT = p => p.alv === 'i' ? `${L.kAge(p.age)}세` : `${p.agr}학년`;
  function state(lg, id) {   // 지금 이 선수의 처지
    const S = st(lg), q = dqE(lg, id), g = S.got.find(x => x.p.id === id); if (q) return { k: 'pro', t: `${tn(lg, q.t)} ${rnd(lg, id)}라운드 지명` }; if (g) return { k: 'pro', t: `${tn(lg, g.t)} 육성선수 입단 예정` }; if (S.no[id]) return { k: 'gone', t: '다른 길을 찾아 떠났다' }; const p = get(lg, id); if (!p) return { k: 'gone', t: '지금은 뛰지 않는다' };
    return S.dr.indexOf(id) >= 0 ? { k: 'dr', t: '드래프트 지명을 부탁했다' } : S.dev.some(x => x.id === id) ? { k: 'dev', t: '육성선수 영입을 부탁했다' } : done(lg) && last(p) ? { k: 'free', t: '드래프트에서 지명되지 않았다' } : null;
  }
  const rnd = (lg, id) => Math.floor(lg.dq.L.findIndex(x => x.p.id === id) / lg.teams.length) + 1;
  // ---------- 기록 (추정) ----------
  const prog = (lg, V, y) => { if (y < lg.year) return 1; const d = lg.G.w.date, a = `${y}-${V.s}`, b = `${y}-${V.e}`; return d <= a ? 0 : d >= b ? 1 : L.dayDiff(a, d) / L.dayDiff(a, b); };
  function line(lg, id, y) {
    const p = make(lg, id, y); if (!p) return null; const V = LV[p.alv], f = prog(lg, V, y); if (!f) return null;
    const s0 = memo(lg, `ln|${id}@${y}`, () => { const r = Object.assign({}, p.r); for (const k in r) r[k] = clamp(r[k] + V.up, 20, 90); return L.futLine(lg, Object.assign({}, p, { r }), 0, isP(p) ? 45 : V.len, `am|${y}`); });
    if (f === 1) return s0; const s = T.emptyStat(); for (const w of ['b', 'p']) for (const k in s0[w]) if (typeof s0[w][k] === 'number') s[w][k] = Math.round(s0[w][k] * f); if (!isP(p)) s.b.AB = Math.max(s.b.H, s.b.PA - s.b.BB); return s;
  }
  const lineT = (lg, id, y) => { const s = line(lg, id, y); return s ? L.statLine(s) : ''; };
  // ---------- 순위 ----------
  function stand(lg, lv) {
    const V = LV[lv], y0 = lg.year, now = prog(lg, V, y0), y = now ? y0 : y0 - 1, g = Math.floor(V.len * (now || 1)), n = V.T.length;
    return memo(lg, `st|${lv}|${y}|${g}`, () => {
      const S = V.T.map((nm, i) => ({ nm, i, w: 0, l: 0, p: 47 + u01(lg, `ts|${lv}|${nm}|${y}`) * 8, q: [] })); for (const p of now ? list(lg, lv) : []) S[V.T.indexOf(p.asc)].q.push(ov(p)); for (const s of S) if (s.q.length) s.p += (s.q.reduce((a, b) => a + b, 0) / s.q.length - 55) * 0.7;
      for (let d = 0; d < g; d++) { const o = [0]; for (let i = 0; i < n - 1; i++) o.push(1 + (i + d) % (n - 1)); for (let i = 0; i < n / 2; i++) { const a = S[o[i]], b = S[o[n - 1 - i]], win = u01(lg, `gm|${lv}|${y}|${d}|${i}`) < 1 / (1 + Math.exp((b.p - a.p) / 7)); (win ? a : b).w++; (win ? b : a).l++; } }
      return { y, S: S.sort((a, b) => b.w - a.w || b.p - a.p) };
    });
  }
  // ---------- 드래프트 ----------
  const val = (lg, p) => ov(p) + Math.max(0, (p.pot || 60) - ov(p)) * L.DR.up * clamp((27 - p.age) / 8, 0.15, 1) + (p.age >= 22 ? 1 : 0) + (u01(lg, `v|${lg.year}|${p.id}`) - 0.5) * 6;   // 스카우트들의 평균적인 값어치 (구단마다의 판단은 L.drEye)
  function board(lg) { const S = st(lg), g = new Set(S.got.map(x => x.p.id)); return ['h', 'c', 'i'].flatMap(k => list(lg, k)).filter(p => last(p) && !S.no[p.id] && !g.has(p.id)).map(p => [p, val(lg, p)]).sort((a, b) => b[1] - a[1]); }
  const vRound = o => o >= 85 ? 0 : o >= 78 ? 1 : 2;
  function draft(lg, order, N, want) {
    const S = st(lg), y = lg.year, B = board(lg), rk = new Map(B.map((x, i) => [x[0].id, i])), nt = order.length, out = [], me = order.indexOf(lg.my), left = new Set(B.map(x => x[0].id)), byId = new Map(B.map(x => [x[0].id, x[0]])), ask = S.dr.filter(id => left.has(id)), note = [], VR = {};
    // 구단 판단 (2026-12-31 사용자 요청): 성향 · 잠재력과 나이 · 부족한 자리. 인생모드와 같은 규칙이다. 우리 구단은 스카우트팀의 눈이 좋을수록 정확하다
    const w9 = lg.G.w, ND = JSON.parse(JSON.stringify(L.clubNeeds(lg, w9.date))), EV = {}, eye9 = H.eye(lg); for (const t of order) { const z = L.drLean(w9, t); EV[t] = new Map(B.map(([p]) => [p.id, L.drEye(w9, t, { id: p.id, r: p.r, pos: p.pos, age: p.age, o: ov(p), pot: p.pot || ov(p) }, y, z, t === lg.my ? clamp(1.3 - eye9 * 0.15, 0.5, 1.2) : 1) - (p.alv === "i" ? 4 : 0)])); }
    for (const q of lg.G.vq || []) if (q.k === 'dr' && !q.ok) { const c = H.card(q.c); if (!c) continue; let r = vRound(c.ovr); while (VR[r] && r < N - 1) r++; if (!VR[r]) VR[r] = q; }
    for (let r = 0; r < N; r++) for (let i = 0; i < nt; i++) {
      const no = r * nt + i, tid = order[i]; let p = null;
      if (i === me && VR[r]) { const q = VR[r], c = H.card(q.c), n = M.startCard(c, q.age); q.ok = 1; out.push({ t: tid, vc: 1, p: { id: 'v:' + q.c, name: c.name, pos: c.pos === 'CL' ? 'RP' : c.pos, r: Object.assign({}, n.r), age: q.age, bats: n.bats, throws: n.throws, pot: c.ovr } }); note.push(`${c.name} (보관함 선수) — ${r + 1}라운드에 지명했다`); continue; }
      if (i === me) { const a = ask.filter(id => left.has(id)), nx = r + 1 < N ? no + nt : -1; let k = a.find(id => nx < 0 || rk.get(id) <= nx + 5); if (!k && a.length >= N - r) k = a[0]; if (k) p = byId.get(k); else if (r === 0 && want) { const z = B.find(x => left.has(x[0].id) && x[0].pos === want); if (z) p = z[0]; } }
      if (!p) { let bv = -1e9; const nw = L.drNeedW(r + 1); for (const [q] of B) { if (!left.has(q.id)) continue; if (i === me && ask.indexOf(q.id) >= 0) continue; const x = EV[tid].get(q.id) + (ND[tid][L.grpOf(q.pos)] - 50) / 50 * nw; if (x > bv) { bv = x; p = q; } } }
      if (!p) p = B.map(x => x[0]).find(q => left.has(q.id)); if (!p) continue; left.delete(p.id); L.drFill(ND[tid], L.grpOf(p.pos)); const q = JSON.parse(JSON.stringify(p)); q.rookie = y + 1; q.fr0 = q.asc; delete q.agr; out.push({ t: tid, p: q });
    }
    for (const id of ask) { const i = out.findIndex(x => x.p.id === id), p = byId.get(id); note.push(i < 0 ? `${p.name} (${p.asc}) — 뽑지 않았고 다른 구단도 지명하지 않았다. 육성선수로 부탁할 수 있다` : out[i].t === lg.my ? `${p.name} (${p.asc}) — ${Math.floor(i / nt) + 1}라운드에 지명했다` : `${p.name} (${p.asc}) — ${tn(lg, out[i].t)}이(가) ${Math.floor(i / nt) + 1}라운드에 먼저 데려갔다`); }
    const d9 = lg.G.w.date, keep = []; for (const e of S.dev) { const i = out.findIndex(x => x.p.id === e.id); if (i >= 0) { const p = out[i].p; note.push(`${p.name} (${p.asc}) — 육성선수로 부탁하셨지만 ${out[i].t === lg.my ? '우리가' : tn(lg, out[i].t) + '이(가)'} 드래프트에서 지명했다`); } else { if (!e.d) e.d = L.addDays(d9, 4); keep.push(e); } }
    S.dd = { y, L: ask.concat(S.dev.map(e => e.id).filter(id => out.some(x => x.p.id === id))).map(id => { const i = out.findIndex(x => x.p.id === id), p = byId.get(id) || out[i].p; return { id, n: p.name, a: p.asc, p: p.pos, t: i < 0 ? null : out[i].t, r: i < 0 ? 0 : Math.floor(i / nt) + 1 }; }) };   // 부탁한 선수들의 결과: 올해가 끝날 때까지 맨 아래에 보여 준다 (2026-12-24 사용자 요청)
    S.dev = keep; S.dr = []; return { A: out, note };
  }
  // ---------- 소식: 올해 졸업반 전망 · 청소년 대표 (결과만 알린다) ----------
  const one9 = p => `${p.name} (${p.asc}, ${pko(p)}, OVR ${ov(p)})`;
  function genT(lg, y) {   // 졸업반이 어떤 세대인지 한 줄
    const A = list(lg, 'h').filter(last).sort((a, b) => ov(b) - ov(a)).slice(0, 20), n = A.filter(isP).length, k = genK(lg, y); return { k, A, w: n >= 12 ? '특히 투수가 많다' : n <= 7 ? '특히 타자가 많다' : '투수와 타자가 고르게 있다' };
  }
  const news = (lg, title, body) => H.say(lg, { cat: '리그', from: '스포츠 속보', title, body });
  function genNews(lg) {
    const y = lg.year, G9 = genT(lg, y), p = G9.A[0], X = { gold: [`${y} 고교 3학년은 황금세대… 드래프트가 뜨거워진다`, '몇 년에 한 번 나올까 말까 한 세대라는 평가다. 1라운드에 못 들 선수가 아까울 정도로 재목이 많다.'], good: [`올해 고교 3학년은 풍년… 신인 드래프트 기대감`, '예년보다 눈에 띄는 선수가 많다. 상위 지명은 어느 구단이든 웃을 수 있다.'], norm: [`${y} 신인 드래프트 전망 — 평년 수준`, '예년과 비슷한 수준이다. 앞 순서 몇 명을 빼면 구단마다 평가가 갈린다.'], lean: [`${y} 신인 드래프트 흉작 우려`, '눈에 띄는 선수가 예년보다 적다. 구단들은 대학과 독립리그까지 넓게 살피고 있다.'] }[G9.k];
    news(lg, `[뉴스] ${X[0]}`, `${X[1]} ${G9.w}.\n\n■ 주목받는 졸업반\n${G9.A.slice(0, 5).map(one9).join('\n')}\n\n신인 드래프트는 ${dT(lg)}에 열린다.`);
    if (G9.k !== 'norm') Fans.ev(lg.G.w, 'youth', { e: G9.k === 'lean' ? 'genlean' : 'gen', x: X[0], hl: `${X[1]}${p ? ` 가장 먼저 꼽히는 이름은 ${p.name}(${p.asc})` : ''}` });
  }
  const YT = {   // 나라 힘 (한국 0)
    wc: { n: 'U-18 야구 월드컵', d: '09-14', r: { 일본: 1.6, 미국: 1.8, 대만: 0.9, 쿠바: -1, 멕시코: -1.5, 파나마: -2, 푸에르토리코: -1, 베네수엘라: -1, 호주: -2.5, 이탈리아: -3.5, 남아프리카공화국: -7 } },
    as: { n: 'U-18 아시아청소년야구선수권', d: '09-14', r: { 일본: 0.8, 대만: 0.2, 중국: -5, 필리핀: -7, 홍콩: -8, 파키스탄: -8, 스리랑카: -9 } },
    u23: { n: 'U-23 야구 월드컵', d: '10-20', r: { 일본: 2, 대만: 0.6, 멕시코: -0.5, 쿠바: -0.5, 베네수엘라: -0.5, 파나마: -1.5, 푸에르토리코: -1, 콜롬비아: -1.5, 호주: -2, 중국: -3.5, 영국: -5 } },
  };
  function youth(lg, k) {
    const y = lg.year, D = YT[k], R = T.makeRng(T.hash(`${lg.seed}|yth|${k}|${y}`)), gn = genK(lg, y), my = k === 'u23' ? 0 : { gold: 1.8, good: 0.8, norm: 0, lean: -1 }[gn], S = [['한국', my]].concat(Object.entries(D.r)).map(([t, r]) => [t, r + L.gauss(R) * 1.5]).sort((a, b) => b[1] - a[1]).map(x => x[0]), at = S.indexOf('한국') + 1, res = at === 1 ? '우승' : at === 2 ? '준우승' : `${at}위`;
    const tk = at === 1 ? ['정상에 올랐다', '결승에서 ' + S[1] + '을(를) 꺾었다.'] : at === 2 ? ['은메달을 목에 걸었다', '결승에서 ' + S[0] + '에 아쉽게 졌다.'] : at === 3 ? ['동메달을 따냈다', '마지막 경기를 잡고 시상대에 섰다.'] : at <= 5 ? ['메달 없이 돌아온다', '고비를 넘지 못했다.'] : ['기대에 못 미쳤다', '첫 고비에서 무너졌다.'];
    let P = []; if (k !== 'u23') P = list(lg, 'h').filter(p => p.agr >= 2).sort((a, b) => ov(b) - ov(a)).slice(0, 18); else P = lg.teams.flatMap(t => t.id === lg.my && lg.own ? [] : t.fr || []).concat(lg.farm || []).map(id => lg.players[id]).filter(p => p && !p.foreign && !p.filler && (p.age || 30) <= 23 && ov(p) < 72).sort((a, b) => ov(b) - ov(a)).slice(0, 18).concat(list(lg, 'c').sort((a, b) => ov(b) - ov(a)).slice(0, 6));
    const pt = P.filter(isP), bt = P.filter(p => !isP(p)), who = p => k === 'u23' && !p.asc ? `${p.name} (${tn(lg, (lg.teams.find(t => (t.fr || []).concat(t.roster).indexOf(p.id) >= 0) || { id: lg.my }).id)}, ${pko(p)})` : `${p.name} (${p.asc}, ${pko(p)})`, a = pt[Math.floor(R() * Math.min(4, pt.length))], bs = bt.slice(0, 6).sort(() => R() - 0.5).slice(0, 2), good = at <= 3, LN = [];
    if (a) { const ip = 8 + Math.floor(R() * 6); LN.push(`${who(a)} — ${ip}이닝 ${Math.max(0, Math.round((good ? 1 : 4) + R() * 3))}실점 ${Math.round(ip * (0.9 + R() * 0.5))}탈삼진`); } for (const b of bs) { const ab = 20 + Math.floor(R() * 10), h = Math.round(ab * ((good ? 0.3 : 0.22) + R() * 0.14)); LN.push(`${who(b)} — ${ab}타수 ${h}안타 ${Math.floor(R() * (good ? 4 : 2))}홈런 ${Math.round(h * (0.4 + R() * 0.5))}타점`); }
    const mv = a || bs[0]; news(lg, `[뉴스] 한국 ${D.n.split(' ')[0]} 대표팀, ${y} ${D.n.slice(D.n.indexOf(' ') + 1)} ${res}`, `한국 ${D.n.split(' ')[0]} 야구 대표팀이 ${tk[0]}. ${tk[1]}${gn === 'gold' && k !== 'u23' ? (at <= 2 ? ' 황금세대라는 말이 과장이 아니었다.' : ' 황금세대로 불리던 선수들이라 아쉬움이 더 크다.') : ''}\n\n■ 순위\n${S.slice(0, Math.max(3, Math.min(at, 5))).map((t, i) => `${i + 1}위 ${t}`).join('\n')}${at > 5 ? `\n${at}위 한국` : ''}\n\n■ 눈에 띈 선수\n${LN.join('\n')}`);
    Fans.ev(lg.G.w, 'youth', { e: good ? 'ythw' : 'ythl', x: `${D.n} ${res}`, hl: `${tk[1]}${mv ? ` ${mv.name}의 활약이 눈에 띄었다` : ''}` });
  }
  function amNews(lg, md) { const y = lg.year; if (lg.cur.phase === 'done' && lg.G.w.date.slice(0, 4) !== String(y)) return; if (md === '03-24') genNews(lg); const k = y % 2 ? 'wc' : 'as'; if (md === YT[k].d) youth(lg, k); if (!(y % 2) && md === YT.u23.d) youth(lg, 'u23'); }
  // ---------- 부탁 ----------
  const used = lg => { const S = st(lg); return S.dev.length + S.got.filter(x => x.t === lg.my).length; };
  function ask(lg, id, k) {   // 돌려주는 값 = 화면에 띄울 말
    const S = st(lg), p = get(lg, id), s = state(lg, id); if (!p || (s && (s.k === 'pro' || s.k === 'gone'))) return '지금은 부탁할 수 없는 선수다';
    if (s && s.k === k) { if (k === 'dr') S.dr = S.dr.filter(x => x !== id); else S.dev = S.dev.filter(x => x.id !== id); return `${p.name} 영입 부탁을 거뒀다`; } if (!last(p)) return `아직 ${p.agr}학년이라 올해는 데려올 수 없다`;
    if (k === 'dr') { if (done(lg)) return '올해 드래프트는 끝났다'; if (S.dr.length >= MAXR) return `드래프트 지명 부탁은 한 해 ${MAXR}명까지다`; S.dev = S.dev.filter(x => x.id !== id); S.dr.push(id); fav(lg, id, 1); return `${dT(lg)} 드래프트에서 ${p.name} 선수를 뽑아 달라고 부탁했다`; }
    if (used(lg) >= MAXR) return `육성선수 영입 부탁은 한 해 ${MAXR}명까지다`; S.dr = S.dr.filter(x => x !== id); const now = p.alv === 'i' || done(lg); S.dev.push({ id, d: now ? L.addDays(lg.G.w.date, 4) : null }); fav(lg, id, 1); return now ? `${p.name} 선수에게 육성선수 계약을 제안해 달라고 부탁했다. 며칠 뒤 답이 온다` : `${p.name} 선수가 드래프트에서 지명되지 않으면 육성선수로 데려와 달라고 부탁했다`;
  }
  function fav(lg, id, on) { const S = st(lg), i = S.fav.indexOf(id); if (on) { if (i < 0) S.fav.unshift(id); } else if (i >= 0) S.fav.splice(i, 1); else S.fav.unshift(id); if (S.fav.length > 40) S.fav.length = 40; }
  const chance = (lg, p) => clamp(0.92 - Math.max(0, ov(p) - 56) * 0.04 + (H.trust(lg) - 50) * 0.004, 0.3, 0.95);
  function daily(lg) {
    const G = lg.G; if (G.out || G.end) return; const S = st(lg), d = G.w.date; amNews(lg, d.slice(5));
    for (const e of S.dev.slice()) {
      if (!e.d || e.d > d) continue; S.dev = S.dev.filter(x => x !== e); const p = get(lg, e.id); if (!p || S.no[e.id] || dqE(lg, e.id)) continue; const yes = L.rng(G.w, `amr|${lg.year}|${e.id}`)() < chance(lg, p), w = `${p.name} (${p.asc}, ${pko(p)}, OVR ${ov(p)})`;
      if (yes) { const q = JSON.parse(JSON.stringify(p)); q.rookie = lg.year + 1; q.fr0 = q.asc; q.dv = 1; delete q.agr; S.got.push({ t: lg.my, p: q }); }
      S.no[e.id] = lg.year; const m = H.say(lg, { cat: '구단', from: '스카우트팀', title: yes ? `✍️ ${p.name} 선수와 육성선수 계약을 맺었습니다` : `${p.name} 선수를 데려오지 못했습니다`, body: `${w}\n\n${yes ? '부탁하신 선수가 계약서에 사인했습니다. 내년 1월에 퓨처스로 합류합니다.' : ov(p) >= 60 ? '다른 구단이 더 좋은 조건을 내밀어 그쪽을 골랐습니다.' : '고민 끝에 다른 길을 가기로 했다고 합니다.'}` }); m.mg1 = 1;
    }
    if (d.slice(5) === '09-10' && !done(lg)) {
      const nm = id => { const p = get(lg, id); return p ? `${p.name} (${p.asc}, ${pko(p)}, OVR ${ov(p)})` : ''; }, vq = (G.vq || []).filter(q => q.k === 'dr' && !q.ok).map(q => H.card(q.c)).filter(Boolean), rec = hot(lg).filter(p => last(p)).slice(0, 4).map(p => nm(p.id));
      const m = H.say(lg, { cat: '구단', from: '스카우트팀', title: '📣 신인 드래프트가 일주일 남았습니다', body: `■ 부탁하신 선수\n${S.dr.map(nm).filter(Boolean).concat(vq.map(c => `${c.name} (보관함 선수)`)).join('\n') || '아직 없습니다'}\n\n■ 스카우트팀이 눈여겨보는 선수\n${rec.join('\n')}\n\n지명을 부탁하고 싶은 선수가 있으면 ${dT(lg)} 전까지 [스카우트]에서 말씀해 주세요. ${MAXR}명까지 됩니다.` }); m.mg1 = 1; m.go = 'scout'; m.gt = '스카우트 보러 가기 ›';
    }
  }
  function hot(lg) {   // 스카우트팀이 이달에 추천하는 선수: 눈이 좋은 팀일수록 재목을 잘 찾는다
    const S = st(lg), mo = lg.G.w.date.slice(0, 7), eye = H.eye(lg), g = new Set(S.got.map(x => x.p.id)); return ['h', 'c', 'i'].flatMap(k => list(lg, k)).filter(p => !S.no[p.id] && !g.has(p.id) && !dqE(lg, p.id) && (last(p) || !done(lg))).map(p => [p, ov(p) * 0.6 + H.pot(p) * (0.15 + eye * 0.06) + u01(lg, `hot|${mo}|${p.id}`) * 12 + (last(p) ? 3 : 0)]).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]);
  }
  // ---------- 1월: 합류 ----------
  function winter(lg) {   // 겨울 정리 직전 (lg.dq에 육성선수를 붙이고, 보관함 지명은 따로 넣는다)
    const S = st(lg); if (lg.dq && lg.dq.L) lg.dq.L = lg.dq.L.filter(x => !x.vc).concat(S.got.map(x => ({ t: x.t, p: x.p }))); S.got = []; S.dev = []; S.dr = [];
  }
  function newYear(lg) { const S = st(lg); for (const id in S.no) if (S.no[id] < lg.year - 5) delete S.no[id]; S.fav = S.fav.filter(id => (lg.players[id] && !lg.players[id].ret && lg.own.indexOf(id) < 0) || get(lg, id)); }
  // ---------- 보관함 선수 ----------
  const vLeft = lg => { const r = M.vaultRoom(lg); return Math.max(0, Math.min(r.ymax, r.max - r.n) - (lg.G.vq || []).length); };
  // 첫해 (2026-12-31 사용자 요청): 부르면 1월까지 기다리지 않고 바로 퓨처스에 합류한다. 드래프트는 개막 전까지(지난가을 지명으로 친다), 육성선수는 7월 31일까지
  const vNow = (lg, k) => { const c = lg.cur || {}; return !lg.G.out && !lg.G.end && lg.year === lg.G.y0 && c.phase === 'reg' && (k === 'dr' ? !c.day : lg.G.w.date.slice(5) <= '07-31') && M.vaultRoom(lg).left > 0; };
  function vPut(lg, vv, q) {
    lg.vjoin = 1; try { const p = M.activateCard(lg, vv, q.c, q.age); if (!p) return null; const id = 'v:' + q.c; (lg.G.ct || (lg.G.ct = {}))[id] = [lg.year, lg.year + 2, 0, '입단 계약']; lg.farm = (lg.farm || []).filter(x => x !== id).concat([id]); return p; } finally { delete lg.vjoin; }
  }
  function vJoin(lg, vv) {   // 새해: 부탁해 둔 보관함 선수가 퓨처스로 들어온다
    const Q = lg.G.vq || [], out = []; if (lg.G.out || !Q.length) return out; for (const q of Q) { const p = vPut(lg, vv, q); if (p) out.push([p, q.k]); } lg.G.vq = []; return out;
  }
  const vT = q => q.k === 'dr' ? q.ok ? '드래프트 지명 완료' : '드래프트 지명 부탁' : '육성선수 입단 부탁';
  function vBox(lg, V) {   // [스카우트] 맨 아래 (2026-12-23 사용자 요청)
    const F = M.freshCards(lg, V, true), Q = lg.G.vq || [], r = M.vaultRoom(lg), nw = vNow(lg, 'dev') ? r.left : 0, n = nw || vLeft(lg); if (!F.length) return '';
    return `<div class="panel"><div class="row" style="align-items:center"><h3 style="margin:0">🗂️ 보관함 선수 부르기</h3><span class="tiny muted" style="margin-left:8px">${F.length}명</span></div><div class="tiny muted" style="margin:4px 0 6px">한 해 ${r.ymax}명, 모두 ${r.max}명까지다 (지금 ${r.n}명 · ${nw ? `${n}명은 바로 합류한다` : n ? `${n}명 더 부를 수 있다` : '더 부를 수 없다'}).</div>
      ${F.map(p => { const q = Q.find(x => 'v:' + x.c === p.id); return `<button class="btn m-cpr${q ? ' on' : ''}" data-act="m-vq" data-k="open" data-v="${esc(p.id.slice(2))}" style="width:100%;margin-top:5px" ${!q && !n ? 'disabled' : ''}>${H.fc(p.id, lg.club.color)}<span><b>${esc(p.name)}</b><span class="tiny muted"> ${esc(pko(p))} · 최고 OVR ${p.ovr}</span>${q ? `<br><span class="tiny"><b>${vT(q)}</b> · ${q.age}세 · 1월 합류</span>` : ''}</span><i>${q ? '✓' : '+'}</i></button>`; }).join('')}</div>`;
  }
  function vSheet(lg, c, k) {
    const q = (lg.G.vq || []).find(x => x.c === c.id), nw = vNow(lg, k), dn = done(lg), a0 = M.MB.age.startMin, ages = Array.from({ length: (k === 'dr' ? 24 : M.MB.age.startMax) - a0 + 1 }, (_, i) => a0 + i), id = esc(c.id);
    return `<h3>${esc(c.name)} · 보관함 선수 부르기</h3>${q ? `<div class="small" style="margin:8px 0"><b>${vT(q)}</b> · ${q.age}세로 다음 1월에 합류한다.</div>${q.ok ? '' : `<button class="btn block" data-act="m-vq" data-k="off" data-v="${id}">부탁 거두기</button>`}` : `<div class="seg" style="margin:8px 0">${[['dev', '육성선수로'], ['dr', '드래프트에서']].map(([v, t]) => `<button class="${k === v ? 'on' : ''}" data-act="m-vq" data-k="way" data-o="${v}" data-v="${id}">${t}</button>`).join('')}</div>
      <div class="small" style="margin:0 0 8px">${nw ? '바로 합류' : k === 'dr' && dn ? '' : k === 'dr' ? `${dT(lg)} 지명 · 다음 1월 합류` : '다음 1월 합류'}</div>
      ${k === 'dr' && dn ? '<div class="small">올해 드래프트는 끝났다. 육성선수로 부를 수 있다.</div>' : `<div class="x-agebtns x-agebtns-11">${ages.map(a => `<button class="x-agebtn" data-act="m-vq" data-k="go" data-o="${k}" data-a="${a}" data-v="${id}"><b class="num">${a}세</b><span class="tiny">OVR ${M.startPreview(c, a).ovr}</span></button>`).join('')}</div>`}`}<button class="btn small block" data-act="m-close" style="margin-top:12px">닫기</button>`;
  }
  function vClick(lg, k, c, o, a) {   // 돌려주는 값: 다음에 보여 줄 창 종류(글) 또는 { msg }
    const Q = lg.G.vq || (lg.G.vq = []); if (k === 'off') { lg.G.vq = Q.filter(q => q.c !== c.id || q.ok); return { msg: `${c.name} 부탁을 거뒀다` }; } if (k !== 'go') return k === 'way' ? o : 'dev';
    if (!Q.some(q => q.c === c.id) && vNow(lg, o) && !(o === 'dr' && a > 24)) {
      const p = vPut(lg, ModesUI._i.vault(), { c: c.id, age: a, k: o }); if (!p) return { msg: '지금은 데려올 수 없다' }; H.joined(lg); const how = o === 'dr' ? `${lg.year} 신인 드래프트 ${vRound(c.ovr) + 1}라운드 지명` : '육성선수';
      const m = H.say(lg, { cat: '구단', from: '운영팀', title: `🗂️ ${p.name} 선수가 합류했습니다`, body: `${how} · ${pko(p)} · ${p.age}세 · OVR ${ov(p)}\n퓨처스에서 시작합니다. [선수단]에서 1군으로 올릴 수 있습니다.` }); m.mg1 = 1; m.go = 'team'; m.gt = '선수단 보러 가기 ›'; return { msg: `${p.name} 선수가 ${o === "dr" ? how + "으로" : how + "로"} 합류했다` };
    }
    if (Q.some(q => q.c === c.id) || !vLeft(lg)) return { msg: '더 부를 수 없다' }; if (o === 'dr' && (done(lg) || a > 24)) return { msg: '드래프트로는 부를 수 없다' }; Q.push({ c: c.id, age: a, k: o }); return { msg: o === 'dr' ? `${dT(lg)} 드래프트에서 ${c.name} 선수를 뽑아 달라고 부탁했다. 다음 1월에 합류한다` : `${c.name} 선수를 육성선수로 데려와 달라고 부탁했다. 다음 1월에 합류한다` };
  }
  // ---------- 화면 ----------
  const potS = (lg, id) => H.potH(lg, id), rep = (lg, id) => H.rep(lg)[id];
  function row(lg, p, pro) {
    const s = pro ? null : state(lg, p.id), y = lg.year, ln = pro ? '' : lineT(lg, p.id, y) || (lineT(lg, p.id, y - 1) ? `지난해 ${lineT(lg, p.id, y - 1)}` : ''), r = rep(lg, p.id), f = st(lg).fav.indexOf(p.id) >= 0;
    return `<button class="ml-row am-row" data-act="m-l-pl" data-v="${esc(p.id)}">${H.fc(p.id, pro ? '#3d4a5c' : '#5b7d4e', 34)}<span><b>${f ? '★ ' : ''}${esc(p.name)}</b> <span class="tiny muted">${esc(pro || p.asc)} · ${pro ? `${L.kAge(p.age)}세` : grT(p)} · ${esc(pko(p))}</span>${ln ? `<span class="tiny muted" style="display:block">${esc(ln)}</span>` : ''}${s ? `<i class="tiny">${esc(s.t)}</i>` : ''}</span><span class="am-o"><b class="num">${ov(p)}</b><span class="tiny">${r ? L.starH(r.s) : '잠재력 ?'}</span></span></button>`;
  }
  const TB = [['me', '관심'], ['h', '고교'], ['c', '대학'], ['i', '독립리그'], ['f', '외국인'], ['tm', '스카우트팀']];
  const view = (lg, V) => { const b = vBox(lg, ModesUI._i.vault()); return vNow(lg, 'dev') ? b + view0(lg, V) : view0(lg, V) + b; };   // 바로 데려올 수 있을 때는 맨 위에
  function view0(lg, V) {
    const t = V.sc || 'me', S = st(lg), seg = `<div class="seg l-lseg">${TB.map(([k, n]) => `<button class="${t === k ? 'on' : ''}" data-act="m-am" data-k="tab" data-v="${k}">${n}</button>`).join('')}</div>`; if (t === 'tm') return seg + H.box(lg); if (t === 'f') return seg + H.market(lg);
    if (t === 'me') {
      const F = S.fav.slice().sort((a, b) => (get(lg, a) ? 0 : 1) - (get(lg, b) ? 0 : 1)).map(id => { const p = get(lg, id); if (p) return row(lg, p); const q = lg.players[id] || (dqE(lg, id) || {}).p, tid = q && lg.teams.find(x => x.roster.indexOf(id) >= 0 || (x.fr || []).indexOf(id) >= 0); return q ? row(lg, q, tid ? tid.name : (dqE(lg, id) ? tn(lg, dqE(lg, id).t) + ' 지명' : '복무 · 재활')) : ''; }).join(''), A = S.dr.map(id => [id, '드래프트 지명', dT(lg)]).concat(S.dev.map(e => [e.id, '육성선수 영입', e.d ? L.mdTxt(e.d) + ' 답' : '드래프트 뒤'])), G1 = S.got.filter(x => x.t === lg.my);
      return `${seg}<div class="panel"><h3>📨 구단에 부탁한 일</h3><div class="tiny muted" style="margin-bottom:6px">드래프트 지명 ${S.dr.length}/${MAXR}명 · 육성선수 ${used(lg)}/${MAXR}명. 데려온 선수는 다음 1월에 퓨처스로 합류한다.</div>${A.map(([id, k, w]) => { const p = get(lg, id); return p ? `<div class="m-scr"><div><b class="l-pn" data-act="m-l-pl" data-v="${id}">${esc(p.name)}</b> <span class="tiny muted">${esc(p.asc)} · ${esc(pko(p))} · OVR ${ov(p)}</span></div><span class="tiny">${k} · ${w}</span></div>` : ''; }).join('')}${G1.map(x => `<div class="m-scr"><div><b>${esc(x.p.name)}</b> <span class="tiny muted">${esc(x.p.asc)} · ${esc(pko(x.p))}</span></div><span class="tiny">✍️ 계약 완료 · 1월 합류</span></div>`).join('')}${(D0 => D0.length ? `<h4 style="margin:12px 0 4px">드래프트 마무리</h4>${D0.map(x => `<div class="m-scr" style="opacity:.75"><div><b class="l-pn" data-act="m-l-pl" data-v="${esc(x.id)}">${esc(x.n)}</b> <span class="tiny muted">${esc(x.a)} · ${esc(L.POS_KO[x.p] || x.p)}</span></div><span class="tiny">${x.t === lg.my ? `✅ ${x.r}라운드에 우리가 지명 · 1월 합류` : x.t ? `${esc(tn(lg, x.t))}이 ${x.r}라운드에 지명`.replace(/^(.*?)이 /, (m, q) => L.jo(q, '이', '가') + ' ') : '지명되지 않았다 · 육성선수로 부탁할 수 있다'}</span></div>`).join('')}` : '')(S.dd && S.dd.y === lg.year ? S.dd.L.filter(x => !S.dev.some(e => e.id === x.id) && !G1.some(g => g.p.id === x.id)) : [])}${A.length + G1.length + (S.dd && S.dd.y === lg.year ? S.dd.L.length : 0) ? '' : '<div class="small muted">아직 없다. 선수 이름을 누르면 부탁할 수 있다.</div>'}</div>
        <div class="panel"><h3>★ 관심 선수</h3>${F || '<div class="small muted">선수 창에서 ☆ 관심을 누르면 여기에 모인다. 다른 구단 선수도 된다.</div>'}</div>
        <div class="panel"><h3>💡 이달의 추천</h3><div class="tiny muted">스카우트팀이 눈여겨보는 선수들이다. 스카우트 실력이 좋을수록 잘 맞는다.</div>${hot(lg).map(p => row(lg, p)).join('')}</div>`;
    }
    const X = stand(lg, t), D = LV[t], n9 = V.amT && D.T.indexOf(V.amT) >= 0 ? V.amT : '', po = V.amP || '', PS = [['', '모두'], ['P', '투수'], ['C', '포수'], ['I', '내야'], ['O', '외야']], g = p => isP(p) ? 'P' : p.pos === 'C' ? 'C' : /F$/.test(p.pos) ? 'O' : 'I', A = list(lg, t).filter(p => (!n9 || p.asc === n9) && (!po || g(p) === po) && (!V.amL || last(p))).sort((a, b) => ov(b) - ov(a) || (a.id < b.id ? -1 : 1)), m = V.amN || 30;
    const gk = t === 'h' ? genK(lg, lg.year) : t === 'c' ? genK(lg, lg.year - 4) : '', gb = gk && gk !== 'norm' ? `<div class="panel small">${{ gold: '🌟', good: '🌱', lean: '🍂' }[gk]} 올해 졸업반은 <b>${GN[gk][0]}</b>${gk === 'lean' ? '이라는 평가다. 눈에 띄는 선수가 적다.' : gk === 'gold' ? '라는 평가다. 재목이 유난히 많다.' : '이라는 평가다. 좋은 선수가 예년보다 많다.'}</div>` : '';
    return `${seg}${gb}<div class="panel"><h3>${D.n} 순위 <span class="tiny muted">${X.y}년${X.y < lg.year ? ' 최종' : ''}</span></h3><table class="lg l-mini"><tr><th>순위</th><th>팀</th><th>승</th><th>패</th><th>승률</th></tr>${X.S.slice(0, V.amS || X.S.length <= 8 ? 99 : 8).map((s, i) => `<tr class="${s.nm === n9 ? 'me' : ''}"><td>${i + 1}</td><td><button class="l-link" data-act="m-am" data-k="team" data-v="${esc(s.nm)}">${esc(s.nm)}</button></td><td>${s.w}</td><td>${s.l}</td><td>${(s.w / Math.max(1, s.w + s.l)).toFixed(3).replace(/^0/, '')}</td></tr>`).join('')}</table>${X.S.length > 8 ? `<button class="l-link" data-act="m-am" data-k="all">${V.amS ? '8위까지만 보기' : `전체 ${X.S.length}팀 보기`}</button>` : ''}</div>
      <div class="panel"><div class="row" style="align-items:center"><h3 style="margin:0">${n9 ? esc(n9) : D.n} 선수</h3><span class="tiny muted" style="margin-left:8px">${A.length}명</span><span class="spacer"></span>${n9 ? '<button class="btn small ghost" data-act="m-am" data-k="team" data-v="">모든 팀</button>' : ''}</div><div class="seg" style="margin:8px 0">${PS.map(([k, n]) => `<button class="${po === k ? 'on' : ''}" data-act="m-am" data-k="pos" data-v="${k}">${n}</button>`).join('')}</div>${t === 'i' ? '' : `<label class="small l-unread"><input type="checkbox" data-act="m-am" data-k="last" ${V.amL ? 'checked' : ''}> 올해 드래프트에 나오는 선수만</label>`}
        ${A.slice(0, m).map(p => row(lg, p)).join('') || '<div class="small muted">없다.</div>'}${A.length > m ? `<button class="btn small block" data-act="m-am" data-k="more" style="margin-top:8px">더 보기 (${A.length - m}명)</button>` : ''}</div>`;
  }
  function sheet(lg, id, sc) {   // 아마추어 선수 창: 맨 위에 영입 부탁
    const p = get(lg, id); if (!p) return ''; const s = state(lg, id), y = lg.year, dn = done(lg), S = st(lg), off = s && (s.k === 'pro' || s.k === 'gone') || lg.G.out, L1 = last(p), B = (k, t, d) => `<button class="btn${s && s.k === k ? ' on' : ''}" style="flex:1" data-act="m-am" data-k="${k}" data-v="${id}" ${d ? 'disabled' : ''}>${t}</button>`, K = isP(p) ? PP : PB, fv = S.fav.indexOf(id) >= 0;
    const ys = [y, y - 1, y - 2].map(q => [q, make(lg, id, q), lineT(lg, id, q)]).filter(x => x[1]);
    return `<div class="row" style="gap:10px;align-items:center">${H.fc(id, '#5b7d4e', 52)}<div style="flex:1"><b style="font-size:18px">${esc(p.name)}</b><div class="small muted">${esc(p.asc)} · ${grT(p)} · ${esc(pko(p))} · ${p.throws === 'L' ? '좌투' : '우투'}${{ L: '좌타', S: '양타' }[p.bats] || '우타'}</div></div><div style="text-align:center"><div class="tiny muted">OVR</div><b class="num" style="font-size:26px">${ov(p)}</b></div></div>
      ${off ? '' : `<div class="row" style="gap:6px;margin-top:10px">${B('dr', s && s.k === 'dr' ? '✓ 지명 부탁함' : '📣 드래프트 지명 부탁', !L1 || dn)}${B('dev', s && s.k === 'dev' ? '✓ 육성 부탁함' : '🌱 육성선수 영입 부탁', !L1)}</div>`}<button class="btn small block" data-act="m-am" data-k="fav" data-v="${id}" style="margin-top:6px">${fv ? '★ 관심 선수에서 빼기' : '☆ 관심 선수에 넣기'}</button>
      <div class="tiny muted" style="margin-top:6px">${s ? esc(s.t) : !L1 ? `아직 ${p.agr}학년이라 올해는 데려올 수 없다. 관심 선수에 넣어 두자.` : dn ? '' : `드래프트는 ${dT(lg)}에 열린다. 다른 구단이 먼저 데려갈 수도 있다.`}</div>
      <div class="st-row" style="margin-top:8px"><span>현재 능력 ${L.starH(L.starN(ov(p)))}</span>${potS(lg, id)}</div><h4>능력치</h4>${K.map(k => { const v = L.dispV(p.r[k]); return `<div class="row l-stat"><span style="width:58px">${KO[k]}</span><div class="l-bar"><i style="width:${Math.min(100, v)}%"></i></div><b class="num" style="width:30px;text-align:right">${v}</b></div>`; }).join('')}
      <h4>시즌 기록 <span class="tiny muted">${LV[p.alv].n} · 추정</span></h4><div class="small">${ys.map(([q, z, t]) => `<b>${q}</b> ${esc(z.agr ? z.agr + '학년' : '')} ${esc(t || '아직 시즌 전이다')}`).join('<br>')}</div>${off ? '' : sc}<button class="btn block" data-act="m-close" style="margin-top:14px">닫기</button>`;
  }
  const favBtn = (lg, id) => `<button class="btn small block" data-act="m-am" data-k="fav" data-v="${esc(id)}" style="margin-top:10px">${st(lg).fav.indexOf(id) >= 0 ? '★ 관심 선수에서 빼기' : '☆ 관심 선수에 넣기'}</button>`;
  return { bind, get, isA, list, stand, state, last, ask, fav, daily, draft, winter, newYear, vJoin, vBox, vSheet, vClick, vLeft, view, sheet, favBtn, hot, board, LV, _t: { genK, genNews, youth, make, line, chance, val, st } };
})();
