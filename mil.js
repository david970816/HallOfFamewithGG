// ================================================================
// 리그모드(감독): 군 복무(상무 · 현역) · 토미존 수술 재활 · 부상이 성장에 주는 영향 (2026-12-23 사용자 요청)
//   lg.sv = [{ id, t, k, f, to, o }]  팀을 떠나 있는 선수. 명단(t.roster · t.fr · lg.own · lg.farm)에서 빠지므로 경기·트레이드·FA·캠프에 저절로 안 나온다
//     k: 'sm' 상무 · 'ar' 현역 · 'so' 사회복무 · 'tj' 수술 재활    f~to: 기간
//   p.sv = 1 병역을 마침 · 2 예술체육요원(메달)   (없으면 미필)
//   lg.G.sm = 올겨울 입대 심사 { y, st, my, pick:{id:k}, app:[[id,t]], go:[[id,k]] }   lg.G.svp = { id: k } 선수 창에서 미리 정한 것
//   lg.G.mi = { id: 올해 부상으로 빠진 경기 }   lg.G.wl = { id: [투구 부담, 날] }
//   상무 지원 자격: 접수연도 기준 19~27세 · 신체등급 1~4급 현역병 입영대상자 · 프로 등록 선수 (병무청 국군체육특기병 모집안내)
//   모집 인원: 투수 5 · 포수 1 · 내야수 2 · 외야수 2 (2027년 1차 모집요강)
// ================================================================
window.Mil = (() => {
  const M = Modes, L = Life.LG, T = M._t, CF = { min: 19, max: 27, last: 28, q: { P: 5, C: 1, I: 2, O: 2 }, mon: 18, soMon: 21, so: 6, soTj: 40, d: { open: '11-12', res: '12-03', go: '12-15' } };
  const KN = { sm: '상무 복무 중', ar: '현역 복무 중', so: '사회복무 중', tj: '수술 재활 중' }, KI = { sm: '🎖️', ar: '💂', so: '🏢', tj: '🩹' }, KA = { sm: '상무', ar: '현역', so: '사회복무' }, GN = { P: '투수', C: '포수', I: '내야수', O: '외야수' };
  let H = {}; const bind = h => { H = h; };
  const pct = (lg, k) => T.hash(`${lg.seed}|${k}`) % 1000 / 10, ov = p => M.dispOvr(p.r, p.pos), isP = p => L.isP(p.pos), clamp = L.clamp, esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const grp = p => isP(p) ? 'P' : p.pos === 'C' ? 'C' : /F$/.test(p.pos) ? 'O' : 'I', pko = p => L.POS_KO[p.pos] || p.pos, tn = (lg, t) => (lg.teams.find(x => x.id === t) || {}).name || t, dx = d => `${+d.slice(0, 4)}년 ${L.mdTxt(d)}`;
  const ent = (lg, id) => (lg.sv || []).find(e => e.id === id) || null, of = (lg, t) => (lg.sv || []).filter(e => e.t === t && lg.players[e.id]);
  const teamOf = (lg, id) => { if (lg.own && lg.own.indexOf(id) >= 0) return lg.my; const t = lg.teams.find(x => x.roster.indexOf(id) >= 0 || (x.fr || []).indexOf(id) >= 0); return t ? t.id : null; };
  const idsOf = (lg, t) => t.id === lg.my && lg.own ? lg.own : t.roster.concat(t.fr || []);
  const line = (lg, p) => `${p.name}(${pko(p)}, ${L.kAge(p.age)}세, OVR ${ov(p)})`;
  // ---------- 병역 상태 ----------
  // 아시안게임 금메달로 예술체육요원이 된 선수: 2023 항저우 24명 · 2026 아이치·나고야 미필 16명
  const EX = '박세웅 나균안 원태인 문동주 고우석 박영현 최지민 정우영 곽빈 김영규 김형준 김동헌 문보경 노시환 김혜성 강백호 박성한 김주원 김지찬 최지훈 최원준 윤동희 김성윤 김영우 소형준 최준용 성영탁 최민석 배찬승 오원석 김진욱 조형우 김건희 이재현 김도영 박준순 정준재 문현빈 박재현'.split(' '), DONE = '조병현 나승엽 송재영 정우준 구본혁 장민기 박민 장규현 변상권 김인범 김재혁 이승민 천성호 안현민 고승민 송승기 이강준 우강훈 한동희 류현인 허인서 전의산 김건우'.split(' ');   // 상무나 현역을 마친 것으로 알려진 선수
  const P0 = { 21: 10, 22: 20, 23: 35, 24: 50, 25: 62, 26: 75, 27: 87 };   // 처음 시작할 때 이미 병역을 마쳤을 확률 (선수마다 알 수 없어 나이로 어림한다)
  function init(lg) {   // 새 리그 · 예전 저장: 한 번만
    if (lg.G.svv) return; lg.G.svv = 1; lg.sv = lg.sv || []; const real = lg.year === lg.G.y0;
    for (const t of lg.teams) for (const id of idsOf(lg, t)) { const p = lg.players[id]; if (!p || p.foreign || p.sv || p.filler) continue; const a = p.age || 22; if (real && a <= 33 && EX.indexOf(p.name) >= 0) p.sv = 2; else if (a >= CF.last || DONE.indexOf(p.name) >= 0 || pct(lg, 'sv0|' + id) < (P0[a] || 0)) p.sv = 1; }
  }
  const so = (lg, p) => pct(lg, 'body4|' + p.id) < (p.tj ? CF.soTj : CF.so), grade = (lg, p) => so(lg, p) ? 4 : 1 + Math.floor(pct(lg, 'gr|' + p.id) / 34);
  const open = p => !!p && !p.foreign && !p.sv && !p.filler && !p.ret && (p.age || 22) >= CF.min;   // 아직 병역이 남았다
  const smOk = (lg, p) => open(p) && p.age <= CF.max && !so(lg, p), army = (lg, p) => so(lg, p) ? 'so' : 'ar';
  function stTxt(lg, p) { return p.sv === 2 ? '예술체육요원 (대회 메달)' : p.sv ? '병역을 마쳤다' : !open(p) ? '미필' : `미필 · 신체등급 ${so(lg, p) ? '4급 보충역 (상무 지원 불가)' : grade(lg, p) + '급 현역 대상'}${p.age >= CF.last ? ' · 올겨울이 마지막' : ''}`; }
  // ---------- 명단에서 빼고 넣기 ----------
  function put(lg, id, k, f, to) {
    const p = lg.players[id], tid = teamOf(lg, id); if (!p || !tid || ent(lg, id)) return null; const t = lg.teams.find(x => x.id === tid);
    if (tid === lg.my && lg.own) { lg.own = lg.own.filter(x => x !== id); lg.farm = (lg.farm || []).filter(x => x !== id); t.roster = t.roster.filter(x => x !== id); }
    else { t.fr = (t.fr || []).filter(x => x !== id); const i = t.roster.indexOf(id); if (i >= 0) { const c = t.fr.filter(x => lg.players[x] && lg.players[x].pos === p.pos && !lg.players[x].il).sort((a, b) => ov(lg.players[b]) - ov(lg.players[a]))[0]; if (c) { t.fr = t.fr.filter(x => x !== c); t.roster[i] = c; } else t.roster[i] = L.frNew(lg.G.w, lg, t, p.pos, lg.year); lg.lineups[tid] = M.autoLineup(t.roster.map(x => lg.players[x]).filter(Boolean)); } }
    delete p.il; delete p.ilR; const e = { id, t: tid, k, f, to, o: ov(p) }; (lg.sv || (lg.sv = [])).push(e); return e;
  }
  function back(lg, e) {
    lg.sv = lg.sv.filter(x => x !== e); const p = lg.players[e.id], t = lg.teams.find(x => x.id === e.t); if (!p || !t) return null; const r = Object.assign({}, p.r), q = Object.assign({}, p, { r }), R = L.rng(lg.G.w, `svb|${e.id}|${e.to}`), add = (k, d) => { r[k] = Math.round(clamp(r[k] + d, 20, 99) * 10) / 10; };
    if (e.k === 'tj') { q.tj = (p.tj || 0) + 1; add('vel', -1 - R() * 2); add('ctl', -1 - R() * 2); add('sta', -2); if (q.pot) q.pot = Math.max(ov(q), q.pot - 1 - Math.floor(R() * 4)); }
    else { q.sv = p.sv === 2 ? 2 : 1; if (e.k !== 'sm') { for (const k of isP(p) ? ['ctl', 'brk'] : ['con', 'eye']) add(k, -2); add(isP(p) ? 'sta' : 'pow', 2); } }
    const s = lg.cur && lg.cur.fut && lg.cur.fut.stand[e.t]; q.f0 = s ? s.w + s.l + s.t : 0; delete q.fg; lg.players[e.id] = q;
    if (e.t === lg.my && lg.own) { lg.own.push(e.id); (lg.farm || (lg.farm = [])).push(e.id); } else (t.fr || (t.fr = [])).push(e.id); return q;
  }
  function daily(lg) {
    init(lg); const G = lg.G, d = G.w.date, c = lg.cur, md = d.slice(5); let ch = 0;
    for (const e of (lg.sv || []).slice()) {
      if (e.to > d) continue; const q = back(lg, e); if (!q) continue; if (e.t !== lg.my) { if (ov(q) >= 72) H.say(lg, { cat: '리그', from: 'KBO', title: `[뉴스] ${tn(lg, e.t)} ${q.name}, ${e.k === 'tj' ? '긴 재활 끝에 복귀' : '전역 후 팀 합류'}`, body: `${line(lg, q)}\n\n${e.k === 'tj' ? '팔꿈치 수술 뒤 1년 만에 마운드로 돌아온다.' : '병역을 마치고 팀에 돌아왔다.'}` }); continue; }
      ch = 1; const o = ov(q), t = e.k === 'tj' ? [`💪 ${q.name} 선수가 재활을 마쳤습니다`, '팔꿈치 수술 뒤 1년 넘는 재활을 마치고 돌아왔습니다. 구속과 제구가 예전 같지는 않아 한동안 지켜봐야 합니다.'] : [`🎖️ ${q.name} 선수가 전역했습니다`, e.k === 'sm' ? '상무에서 퓨처스 경기를 뛰며 감각을 유지했습니다.' : '1년 반 동안 야구를 쉬어 경기 감각은 떨어졌지만 몸은 더 단단해졌습니다.'];
      H.say(lg, { cat: '구단', from: e.k === 'tj' ? '팀 닥터' : '운영팀', title: t[0], body: `${line(lg, q)}\nOVR ${e.o} → ${o}\n\n${t[1]}\n\n퓨처스 명단에 넣어 두었습니다. [선수단]에서 1군으로 올릴 수 있습니다.` }).mg1 = 1;
    }
    if (ch) H.fix(lg); if (G.out || G.end) return;
    if (c.phase !== 'done' || !c.mgEnd || +d.slice(0, 4) !== lg.year) return; const D = c.milD || (c.milD = c.svD && typeof c.svD === 'object' ? c.svD : G.sm && G.sm.y === lg.year ? { a: 1 } : {});   // c.svD는 등록 연수 정산(life.js svDaily)이 쓴다. 같이 쓰면 입대 계획을 매일 다시 묻는다 (2026-12-30 제보)
    if (!D.a && md >= CF.d.open) { D.a = 1; plan(lg); } if (!D.b && D.a && md >= CF.d.res) { if (md < '12-31') { D.b = 1; result(lg); } } else if (!D.c && D.b && md >= CF.d.go) { D.c = 1; enlist(lg); }
  }
  // ---------- 겨울 입대 심사 ----------
  const rec = (lg, p) => { const s = lg.cur.stats[p.id]; if (!s) return 0; const n = isP(p) ? s.p.outs / 150 : s.b.PA / 200; return n >= 1 ? 2 : n >= 0.25 ? 1 : 0; };   // 1군 실적
  const base = (lg, p) => ov(p) + rec(lg, p), score = (lg, p) => base(lg, p) + (L.rng(lg.G.w, `smt|${lg.year}|${p.id}`)() - 0.5) * 5 + { iron: 0.6, norm: 0, glass: -0.6 }[M.bodyOf(lg, p.id).k];   // + 체력 평가
  function pickSm(lg, ids, f) {   // 포지션별 인원만큼 높은 순서로. 내야는 같은 자리에서 한 명만
    const A = ids.map(id => [lg.players[id], f(lg, lg.players[id])]).sort((a, b) => b[1] - a[1] || (a[0].id < b[0].id ? -1 : 1)), n = { P: 0, C: 0, I: 0, O: 0 }, pos = new Set(), S = new Set();
    for (const [p] of A) { const g = grp(p); if (n[g] >= CF.q[g] || (g === 'I' && pos.has(p.pos))) continue; n[g]++; if (g === 'I') pos.add(p.pos); S.add(p.id); } return { S, A };
  }
  const mine = lg => (lg.own || []).map(id => lg.players[id]).filter(open);
  function odds(lg, p) {   // 지금 능력으로 본 합격 가능성 0 낮음 · 1 보통 · 2 높음
    const C = lg.G.sm, L0 = C.app.map(x => lg.players[x[0]]).filter(q => q && grp(q) === grp(p)), my = base(lg, p), n = CF.q[grp(p)], up = L0.filter(q => base(lg, q) > my + 0.5).length, dn = L0.filter(q => base(lg, q) > my - 2.5).length, same = grp(p) === 'I' && L0.some(q => q.pos === p.pos && base(lg, q) > my + 1);
    return same || up >= n ? 0 : dn >= n ? 1 : 2;
  }
  function auto(lg) {
    const C = lg.G.sm, A = mine(lg), LU = H.luIds(lg), pk = {}; for (const p of A) if (p.age >= CF.last) pk[p.id] = army(lg, p);
    A.filter(p => smOk(lg, p) && odds(lg, p) && (p.age >= CF.max || (p.age >= 20 && !LU.has(p.id)) || (p.age >= 25 && ov(p) < 75))).sort((a, b) => odds(lg, b) - odds(lg, a) || b.age - a.age).slice(0, 3).forEach(p => { pk[p.id] = 'sm'; });
    A.filter(p => !pk[p.id] && !LU.has(p.id) && p.age >= 21 && ov(p) < 60 && !(p.pot >= 78)).sort((a, b) => b.age - a.age).slice(0, 2).forEach(p => { pk[p.id] = army(lg, p); }); C.pick = pk;
  }
  function plan(lg) {   // 11월 12일: 다른 구단 지원자를 정하고 감독에게 묻는다
    const G = lg.G, P = lg.players, C = G.sm = { y: lg.year, st: 'plan', my: lg.my, pick: {}, app: [], go: [] }, ap = { 19: 0.05, 20: 0.2, 21: 0.3, 22: 0.35, 23: 0.4, 24: 0.5, 25: 0.65, 26: 0.85, 27: 1 };
    for (const t of lg.teams) if (t.id !== lg.my) {
      const R = L.rng(G.w, `sma|${lg.year}|${t.id}`), on = new Set(t.roster), A = [];
      for (const id of idsOf(lg, t)) { const p = P[id], u = R(); if (!open(p)) continue; const o = ov(p), hold = p.age < 25 && on.has(id) && o >= 73 ? 0.3 : 1; if (p.age >= CF.last) C.go.push([id, army(lg, p)]); else if (smOk(lg, p) && o >= 54 && u < (ap[p.age] || 0) * hold) A.push(p); }
      A.sort((a, b) => ov(b) - ov(a)).slice(0, 4).forEach(p => C.app.push([p.id, t.id]));
    }
    auto(lg); const Z = mine(lg); if (!Z.length) { C.st = 'on'; return; }
    for (const p of Z) { const k = (G.svp || {})[p.id]; if (k && (k !== 'sm' || smOk(lg, p)) && p.age < CF.last) C.pick[p.id] = k === 'sm' ? 'sm' : army(lg, p); }
    if (G.set.sv === 'auto') { C.st = 'on'; H.say(lg, { cat: '구단', from: '운영팀', title: '🎖️ 올겨울 군 입대 계획을 제출했습니다', body: planTxt(lg) }); return; }
    const old = Z.filter(p => p.age >= CF.max);
    C.id = H.ask(lg, { cat: '구단', from: '운영팀', title: '🎖️ 올겨울 군 입대 계획을 정해 주세요', body: `병역을 마치지 않은 선수가 ${Z.length}명입니다. 누구를 상무에 추천하고 누구에게 현역 입대를 제시할지 정해 주세요.\n\n■ 상무 지원 자격\n· ${lg.year}년 기준 만 19~27세 (세는나이 20~28세)\n· 신체등급 1~4급 현역 대상\n· 프로 구단에 등록된 선수\n· 이번 모집: 투수 5명, 포수 1명, 내야수 2명, 외야수 2명\n\n다른 구단에서도 지원합니다. 같은 자리에 더 좋은 선수가 있으면 떨어질 수 있습니다.${old.length ? `\n\n■ 나이가 찬 선수\n${old.map(p => `${line(lg, p)}${p.age >= CF.last ? ' — 더 미룰 수 없어 올겨울 입대합니다' : ' — 상무 지원은 올해가 마지막입니다'}`).join('\n')}` : ''}\n\n상무 결과는 12월 3일에 나오고, 입대일은 12월 15일입니다.` }, 'sv', [['auto', '운영팀 추천대로 한다']]).id;
  }
  function planTxt(lg) { const C = lg.G.sm, f = q => Object.keys(C.pick).filter(id => q(C.pick[id])).map(id => lg.players[id]).filter(Boolean).map(p => line(lg, p)).join('\n') || '없음'; return `■ 상무 추천\n${f(k => k === 'sm')}\n\n■ 현역·사회복무 입대 제시\n${f(k => k !== 'sm')}`; }
  function confirm(lg, how) { const C = lg.G.sm; if (!C || C.st !== 'plan') return ''; if (how === 'auto') auto(lg); C.st = 'on'; return planTxt(lg); }
  function result(lg) {
    const G = lg.G, C = G.sm, P = lg.players; if (!C || C.y !== lg.year) return; C.st = 'done'; const same = C.my === lg.my, pk = same ? C.pick : {}, live = id => open(P[id]) && teamOf(lg, id), my = Object.keys(pk).filter(live);
    const ids = C.app.map(x => x[0]).filter(live).concat(my.filter(id => pk[id] === 'sm' && smOk(lg, P[id]))), { S, A } = pickSm(lg, [...new Set(ids)], score), R = L.rng(G.w, `smr|${lg.year}`), W = A.filter(x => S.has(x[0].id)).map(x => x[0]);
    for (const [p] of A) if (S.has(p.id)) C.go.push([p.id, 'sm']); else if (pk[p.id] !== 'sm' && R() < (p.age >= CF.max ? 0.6 : ov(p) < 60 ? 0.3 : 0.05)) C.go.push([p.id, army(lg, p)]);
    const nA = {}; for (const [id] of C.go) { const t = teamOf(lg, id); nA[t] = (nA[t] || 0) + 1; }
    for (const t of lg.teams) if (t.id !== lg.my) for (const id of (t.fr || [])) { const p = P[id], u = R(); if (!open(p) || p.age < 20 || ov(p) >= 58 || p.pot >= 78 || (nA[t.id] || 0) >= 4 || C.go.some(x => x[0] === id)) continue; if (u < 0.12) { C.go.push([id, army(lg, p)]); nA[t.id] = (nA[t.id] || 0) + 1; } }
    H.say(lg, { cat: '리그', from: '국군체육부대', title: `[뉴스] 상무 야구단 최종 합격자 ${W.length}명 발표`, body: `지원자 ${A.length}명 가운데 ${W.length}명이 합격했다. 12월 15일에 입대한다.\n\n${Object.keys(CF.q).map(g => { const Z = W.filter(p => grp(p) === g); return Z.length ? `■ ${GN[g]}\n${Z.map(p => `${tn(lg, teamOf(lg, p.id))} ${line(lg, p)}`).join('\n')}` : ''; }).filter(Boolean).join('\n\n')}` });
    if (!same || !my.length) return; const ok = [], ng = [], yes = [], no = [];
    for (const id of my) {
      const p = P[id]; if (pk[id] === 'sm') { if (S.has(id)) { ok.push(line(lg, p)); continue; } const Q = W.filter(q => grp(q) === grp(p) && q.id !== id), q = Q.filter(x => x.pos === p.pos).concat(Q).find(x => base(lg, x) > base(lg, p)); ng.push([p, q ? `같은 자리의 ${tn(lg, teamOf(lg, q.id))} ${q.name}(OVR ${ov(q)})에게 밀렸다` : '능력은 충분했지만 체력 평가 점수가 모자랐다']); continue; }
      const last = p.age >= CF.last, sure = last ? 1 : p.age >= CF.max ? 0.95 : smOk(lg, p) && odds(lg, p) === 2 ? 0.35 : H.luIds(lg).has(id) ? 0.5 : 0.8;
      if (last || L.rng(G.w, `arq|${lg.year}|${id}`)() < sure) { C.go.push([id, army(lg, p)]); yes.push(`${line(lg, p)}${last ? ' — 더 미룰 수 없는 나이' : ''}`); } else { H.mood(lg, id, -6); no.push(`${line(lg, p)} — ${smOk(lg, p) && odds(lg, p) === 2 ? '"상무에 도전해 보고 싶습니다."' : '"아직은 야구에 더 집중하고 싶습니다."'}`); }
    }
    const sec = (t, X) => X.length ? `■ ${t}\n${X.join('\n')}` : '', body = [sec('상무 합격', ok), sec('상무 불합격', ng.map(([p, w]) => `${line(lg, p)} — ${w}`)), sec('입대 결정', yes), sec('입대를 미루고 싶다는 선수', no)].filter(Boolean).join('\n\n') + '\n\n입대일은 12월 15일입니다.', m = { cat: '구단', from: '운영팀', title: ok.length + ng.length ? `🎖️ 상무 지원 결과 — 합격 ${ok.length}명 · 불합격 ${ng.length}명` : '🎖️ 군 입대 면담 결과', body };
    if (ng.length && G.set.sv !== 'auto') H.ask(lg, Object.assign(m, { body: body + '\n\n상무에 떨어진 선수는 어떻게 할까요?' }), 'sv2', [['no', '다음 기회를 기다린다'], ['ar', '현역 입대로 돌린다']], { ids: ng.map(x => x[0].id) }); else H.say(lg, m).mg1 = 1;
  }
  function second(lg, v, D) {   // 떨어진 선수를 현역으로
    const C = lg.G.sm, Z = (D.ids || []).filter(id => open(lg.players[id]) && teamOf(lg, id) === lg.my); if (v === 'no') return '다음 기회를 기다리기로 했다.'; if (!C || C.y !== lg.year || lg.cur.phase !== 'done') return '입대 시기가 지났다.';
    for (const id of Z) if (!C.go.some(x => x[0] === id)) C.go.push([id, army(lg, lg.players[id])]); return `${Z.map(id => lg.players[id].name).join(', ') || '남은 선수가 없어 그대로 둔다. '}${Z.length ? ' — 12월 15일에 입대한다.' : ''}`;
  }
  function enlist(lg) {
    const G = lg.G, C = G.sm, d = G.w.date, my = []; delete G.svp; if (!C || C.y !== lg.year) return;
    for (const [id, k] of C.go) { const p = lg.players[id]; if (!open(p)) continue; const e = put(lg, id, k, d, L.addMonths(d, k === 'so' ? CF.soMon : CF.mon)); if (e && e.t === lg.my) my.push(e); } C.go = []; C.app = []; if (!my.length) return;
    H.fix(lg); H.say(lg, { cat: '구단', from: '운영팀', title: `🎖️ ${my.map(e => lg.players[e.id].name).slice(0, 3).join(', ')}${my.length > 3 ? ` 외 ${my.length - 3}명` : ''} 선수가 입대했습니다`, body: `${my.map(e => `${KI[e.k]} ${line(lg, lg.players[e.id])} — ${KA[e.k]} · ${dx(e.to)} 전역`).join('\n')}\n\n복무하는 동안은 선수단 명단에서 빠집니다. [선수단] 아래쪽에서 전역일을 볼 수 있습니다.` });
  }
  const hold = lg => { const C = lg.G.sm; return C && C.y === lg.year ? C.go.map(x => x[0]) : []; };   // 곧 입대할 선수 (트레이드·캠프에서 뺀다)
  // ---------- 부상 ----------
  function hurt(lg, id, n, txt) { const G = lg.G.mi || (lg.G.mi = {}); G[id] = Math.min(200, (G[id] || 0) + n); if (!txt) return; const H9 = lg.G.ih || (lg.G.ih = {}), A = H9[id] || (H9[id] = []); A.push([lg.G.w.date, txt]); if (A.length > 8) A.shift(); }   // ih: 부상 이력 (선수 창)
  function tjGo(lg, id) {   // 수술: 약 1년 (11~14개월)
    const d = lg.G.w.date, R = L.rng(lg.G.w, `tj|${id}|${d}`); hurt(lg, id, 100, '팔꿈치 인대 접합 수술(토미존)'); if (lg.G.wl) delete lg.G.wl[id]; return put(lg, id, 'tj', d, L.addDays(d, 335 + Math.floor(R() * 90)));
  }
  function week(st, lg, t, d) {   // 다른 구단 투수의 토미존 (매주 월요일)
    const R = L.rng(st, `tjw|${t.id}|${d}`), S0 = lg.cur.stats, day = Math.max(20, lg.cur.day); for (const id of t.roster.slice()) {
      const p = lg.players[id], u = R(); if (!p || p.foreign || !isP(p)) continue; const s = S0[id], n = s ? s.p.G / day : 0, o = s ? s.p.outs / day : 0, over = p.pos === 'SP' ? o > 3.6 : n > 0.5; if (u >= TJ.wk * M.bodyOf(lg, id).m * (over ? 3 : 1)) continue;
      const e = tjGo(lg, id); if (e && ov(p) >= 72) Fans.ev(lg.G.w, 'inj', { t: t.id, n: p.name, x: '팔꿈치 수술(토미존), 시즌 마감', o: ov(p), tj: 1 }), H.say(lg, { cat: '리그', from: 'KBO', title: `[뉴스] ${t.name} ${p.name}, 팔꿈치 수술로 시즌 마감`, body: `${line(lg, p)}\n\n팔꿈치 인대 접합 수술(토미존)을 받는다. 복귀까지 1년 넘게 걸릴 전망이다.` });
    }
  }
  const TJ = { wk: 0.00015 };
  function docMail(lg) {   // 투구 부담이 큰 투수 경고
    const W = lg.G.wl || {}, d = lg.G.w.date, K = lg.G.wlm || (lg.G.wlm = {}); if (K.d && L.dayDiff(K.d, d) < 7) return; const day = M.nowDay(lg), A = Object.keys(W).filter(id => M.strainOf(lg, id, day) >= M.STR[1] && (lg.own.indexOf(id) >= 0 || lg.cards[id]) && !(K[id] && L.dayDiff(K[id], d) < 30)).map(id => lg.cards[id] || lg.players[id]).filter(Boolean); if (!A.length) return;
    K.d = d; for (const p of A) K[p.id] = d; H.say(lg, { cat: '구단', from: '팀 닥터', title: `⚠️ ${A.map(p => p.name).join(', ')} 투수, 팔에 무리가 가고 있습니다`, body: `${A.map(p => `${p.name}(${pko(p)}, OVR ${ov(p)})`).join('\n')}\n\n최근 등판이 너무 잦거나 공을 너무 많이 던졌습니다. 이대로 가면 팔꿈치를 크게 다칠 수 있습니다. 며칠 라인업에서 빼 주시거나 퓨처스로 내려 쉬게 해 주세요.` });
  }
  // ---------- 겨울 ----------
  function pre(lg) { const Q = lg.G.mi || {}, o = {}; for (const id in Q) { const p = lg.players[id]; if (p && Q[id] >= 12 && !lg.cards[id] && !ent(lg, id) && (p.age || 22) <= 26) o[id] = { r: Object.assign({}, p.r), n: Q[id], o: ov(p) }; } return o; }
  function post(lg, S0, my) {   // 많이 쉰 만큼 그해 겨울에 덜 자란다. 오래 쉬거나 자꾸 다치면 잠재력도 깎인다
    const N = [], y = lg.year, my1 = new Set((lg.teams.find(t => t.id === my) || { roster: [] }).roster.concat((lg.teams.find(t => t.id === my) || {}).fr || []));
    for (const id in S0) {
      const p = lg.players[id], s = S0[id]; if (!p || p.ret) continue; const f = 1 - Math.min(0.9, s.n / 90), r = Object.assign({}, p.r), R = L.rng(lg.G.w, `inw|${id}|${y}`), q = Object.assign({}, p, { r }); let cut = 0;
      for (const k in r) if (s.r[k] != null && r[k] > s.r[k]) r[k] = Math.round((s.r[k] + (r[k] - s.r[k]) * f) * 10) / 10;
      q.im = (p.im || 0) + s.n; if (q.pot && (s.n >= 40 || q.im >= 70)) { q.im = 0; cut = Math.min(q.pot - ov(q), 1 + Math.floor(R() * 3)); if (cut > 0) q.pot -= cut; else cut = 0; } lg.players[id] = q; if (my1.has(id)) N.push([q, s.n, cut]);
    }
    for (const e of lg.sv || []) {   // 복무·재활 중에도 나이는 먹는다. 상무는 경기를 뛰어 자란다
      const p = lg.players[e.id]; if (!p) continue; const r = Object.assign({}, p.r), q = Object.assign({}, p, { r, age: (p.age || 22) + 1 }), R = L.rng(lg.G.w, `svw|${e.id}|${y}`);
      if (e.k === 'sm' && q.age <= 27) { const b = q.pot >= ov(p) + 6 ? 1 : 0; for (const k of isP(p) ? ['vel', 'ctl', 'stf', 'brk', 'sta', 'men'] : ['con', 'pow', 'eye', 'spd', 'def', 'arm']) if (r[k] != null) r[k] = Math.round(clamp(r[k] + b + (q.age <= 24 ? 0.8 + R() * 1.8 : R() * 1.4), 20, 99) * 10) / 10; if (q.pot && ov(q) > q.pot) M.lowerTo(q, q.pot); }
      else if (q.age >= 32) for (const k in r) if (['vel', 'ctl', 'stf', 'brk', 'sta', 'men'].indexOf(k) >= 0) r[k] = Math.round(clamp(r[k] - 2 - R() * 2, 20, 99) * 10) / 10;
      lg.players[e.id] = q;
    }
    delete lg.G.mi; delete lg.G.wl; delete lg.G.wlm; return N;
  }
  const hurtTxt = N => N.sort((a, b) => b[1] - a[1]).slice(0, 6).map(([p, n, c]) => `${p.name} (${n}경기 결장${c ? ' · 잠재력도 조금 떨어졌다' : ''})`).join(', ');
  // ---------- 화면 ----------
  function smStat(lg, id) {   // 상무 퓨처스 기록 (추정)
    const e = ent(lg, id), F = lg.cur.fut, p = lg.players[id]; if (!e || e.k !== 'sm' || !F || !p || +e.f.slice(0, 4) >= lg.year) return null; const s = Object.values(F.stand || {}); if (!s.length) return null; const n = Math.max(...s.map(x => x.w + x.l + x.t)); return n ? L.futLine(lg, p, 5, n, `sm|${lg.year}`) : null;
  }
  const chip = (e, d) => `${KI[e.k]} ${KN[e.k]} · ${dx(e.to)} ${e.k === 'tj' ? '복귀 예정' : '전역'}${d && L.dayDiff(d, e.to) > 0 ? ` (D-${L.dayDiff(d, e.to)})` : ''}`;
  const banner = (lg, e) => `<div class="ml-now ml-${e.k}">${chip(e, lg.G.w.date)}</div>`;
  const face = (id, col) => `<canvas class="x-av" width="16" height="16" data-av="${(T.hash(String(id)) % 99991) + 1}" data-color="${esc(col || '#5b6470')}"></canvas>`;
  function row(lg, e, act, team) {
    const p = lg.players[e.id], s = smStat(lg, e.id), st = s ? L.statLine(s) : '';
    return `<button class="ml-row ml-${e.k}" data-act="${act}" data-v="${esc(e.id)}">${face(e.id)}<span><b>${esc(p.name)}</b> <span class="tiny muted">${team ? esc(tn(lg, e.t)) + ' · ' : ''}${esc(pko(p))} · ${L.kAge(p.age)}세 · OVR ${ov(p)}</span><i>${chip(e, lg.G.w.date)}</i>${st ? `<span class="tiny muted">${lg.year} 상무 퓨처스: ${esc(st)}</span>` : ''}</span></button>`;
  }
  function panel(lg) {   // [선수단] 아래
    const A = of(lg, lg.my), Z = (lg.sv || []).filter(e => e.k === 'sm' && lg.players[e.id]), o = { sm: 0, ar: 1, so: 2, tj: 3 }; if (!A.length && !Z.length) return '';
    return `<div class="panel"><div class="row" style="align-items:center"><h3 style="margin:0">🎖️ 군 복무 · 재활</h3><span class="tiny muted" style="margin-left:8px">${A.length}명</span></div><div class="tiny muted" style="margin:4px 0 6px">1군·퓨처스 인원에 들어가지 않는다. 날짜가 되면 퓨처스로 돌아온다.</div>${A.sort((a, b) => o[a.k] - o[b.k] || (a.to < b.to ? -1 : 1)).map(e => row(lg, e, 'm-l-pl')).join('') || '<div class="small muted">지금은 없다.</div>'}
      ${Z.length ? `<details class="aw-gg" style="margin-top:8px"><summary class="small">상무 야구단 선수단 (${Z.length}명)</summary>${Z.sort((a, b) => ov(lg.players[b.id]) - ov(lg.players[a.id])).map(e => row(lg, e, 'm-l-pl', 1)).join('')}</details>` : ''}</div>`;
  }
  const clubRows = (lg, id) => { const A = of(lg, id); return A.length ? `<h4>군 복무 · 재활 (${A.length})</h4>${A.map(e => { const p = lg.players[e.id]; return `<div class="l-lurow"><span class="l-lul">${esc(pko(p))}</span><b><span class="l-pn" data-act="l-pl" data-v="${esc(e.id)}">${esc(p.name)}</span></b> <span class="tiny muted">${L.kAge(p.age)}세 · OVR ${ov(p)}</span><div class="tiny muted">${chip(e)}</div></div>`; }).join('')}` : ''; };
  const STN = ['낮음', '주의', '위험'];
  function sheet(lg, id, own) {   // 선수 창에 붙는 칸
    const p = lg.players[id], e = ent(lg, id); if (!p) return ''; let h = ''; const my = own || (e && e.t === lg.my), md = lg.G.w.date.slice(5);
    if (e) { const s = smStat(lg, id); h += `${s ? `<h4>${lg.year} 상무 퓨처스 성적 <span class="tiny muted">(추정)</span></h4><div class="small">${esc(L.statLine(s) || '기록 없음')}</div>` : ''}`; }
    if (my) { const v = isP(p) && own && lg.cur.phase === 'reg' ? M.strainOf(lg, id, M.nowDay(lg)) : null; h += `${v != null ? '<h4>몸 상태</h4>' : ''}<div class="small">${v != null ? `팔 부담: <b class="${v >= M.STR[1] ? 'x-warn' : ''}">${STN[v >= M.STR[1] ? 2 : v >= M.STR[0] ? 1 : 0]}</b> <span class="tiny muted">위험이 이어지면 큰 부상으로 이어질 수 있다</span>` : ''}</div>`; }
    { const A = ((lg.G.ih || {})[id] || []).slice().reverse(), old = p.tj && !A.some(x => /토미존/.test(x[1])); h += `<h4>부상 이력</h4><div class="small">${A.map(x => `${x[0].slice(0, 4)}년 ${L.mdTxt(x[0])} · ${esc(x[1])}`).concat(old ? ['팔꿈치 수술을 받은 적이 있다'] : []).join('<br>') || '<span class="muted">크게 다친 적이 없다</span>'}</div>`; }
    if (!p.foreign && !p.filler && !(e && e.k !== 'tj')) h += `<h4>병역</h4><div class="small">${stTxt(lg, p)}</div>`;
    if (own && open(p) && p.age <= CF.last && lg.G.svv) {
      const go = hold(lg).indexOf(id) >= 0, k = (lg.G.svp || {})[id], late = lg.cur.phase === 'done' && md >= CF.d.open, B = (v, t, off) => `<button class="btn small${k === v ? ' on' : ''}" style="flex:1" data-act="m-sv" data-k="pl" data-o="${v}" data-v="${esc(id)}" ${off ? 'disabled' : ''}>${t}</button>`;
      h += go ? '<div class="small" style="margin-top:6px">🎖️ 12월 15일에 입대한다</div>' : late ? '' : p.age >= CF.last ? '' : `<div class="row" style="margin-top:8px;gap:6px">${B('sm', '🎖️ 상무 추천', !smOk(lg, p))}${B('ar', so(lg, p) ? '🏢 사회복무 제시' : '💂 현역 입대 제시')}</div><div class="tiny muted" style="margin-top:4px">${k ? '올겨울 입대 계획에 올려 두었다. 한 번 더 누르면 취소한다.' : '11월에 정할 입대 계획에 미리 올려 둔다.'}</div>`;
    }
    return h;
  }
  function vPlan(lg) {
    const C = lg.G.sm; if (!C || C.st !== 'plan') return null; const A = mine(lg).sort((a, b) => b.age - a.age || ov(b) - ov(a)), cnt = f => Object.values(C.pick).filter(f).length, F = new Set(lg.farm || []), col = lg.club.color;
    const row1 = p => { const k = C.pick[p.id] || '', last = p.age >= CF.last, o = smOk(lg, p) ? odds(lg, p) : -1, B = (v, t, off) => `<button class="${k === v ? 'on' : ''}" data-act="m-sv" data-k="set" data-o="${v}" data-v="${esc(p.id)}" ${off ? 'disabled' : ''}>${t}</button>`, w = army(lg, p);
      return `<div class="ml-pl${k ? ' on' : ''}"><div class="row" style="gap:8px;align-items:center"><button class="x-myav" data-act="m-l-pl" data-v="${esc(p.id)}">${face(p.id, col)}</button><span style="flex:1;min-width:0"><b>${esc(p.name)}</b><span class="tiny muted"> ${esc(pko(p))} · ${L.kAge(p.age)}세 · OVR ${ov(p)}${F.has(p.id) ? ' · 퓨처스' : ' · 1군'}</span><br><span class="tiny ${o < 0 ? 'muted' : ''}">${last ? '더 미룰 수 없는 나이다' : o < 0 ? '보충역이라 상무에 지원할 수 없다' : `상무 합격 가능성 <b>${['낮음', '보통', '높음'][o]}</b>${p.age === CF.max ? ' · 지원은 올해가 마지막' : ''}`}</span></span></div><div class="seg" style="margin-top:6px">${B('', '그대로', last)}${B('sm', '상무 추천', o < 0 || last)}${B(w, w === 'so' ? '사회복무' : '현역 제시')}</div></div>`; };
    const riv = Object.keys(CF.q).map(g => { const Z = C.app.map(x => [lg.players[x[0]], x[1]]).filter(x => x[0] && grp(x[0]) === g).sort((a, b) => ov(b[0]) - ov(a[0])); return `<h4>${GN[g]} <span class="tiny muted">${CF.q[g]}명 선발 · 다른 구단 ${Z.length}명 지원</span></h4><div class="small">${Z.slice(0, CF.q[g] + 3).map(([p, t]) => `${esc(tn(lg, t))} ${esc(p.name)} <span class="tiny muted">${esc(pko(p))} · OVR ${ov(p)}</span>`).join('<br>') || '없음'}</div>`; }).join('');
    return `<div class="l-top"><button class="l-back" data-act="m-art" data-v="${C.id}">‹ 메일로</button><span class="spacer"></span></div><div class="panel"><h2 style="margin-top:0">🎖️ ${lg.year} 군 입대 계획</h2><div class="small">상무는 퓨처스 경기를 뛰며 자라고, 현역은 그동안 자라지 못한다. 두 쪽 다 1년 6개월이다.</div><div class="tiny muted" style="margin-top:4px">상무 자격: ${lg.year}년 기준 만 19~27세(세는나이 20~28세), 신체등급 1~4급 현역 대상, 프로 등록 선수. 현역 제시는 선수가 거절할 수 있다.</div></div>
      <div class="panel"><div class="row" style="align-items:center;gap:6px"><h3 style="margin:0">미필 선수</h3><span class="l-chip">상무 ${cnt(k => k === 'sm')} · 현역 ${cnt(k => k && k !== 'sm')}</span><span class="spacer"></span><button class="btn small" data-act="m-sv" data-k="auto">추천</button><button class="btn small ghost" data-act="m-sv" data-k="none">비우기</button></div>${A.map(row1).join('') || '<div class="small muted">없다.</div>'}</div>
      <div class="panel"><h3>다른 구단 지원자</h3>${riv}</div>
      <button class="btn go block m-cpok" data-act="m-sv" data-k="ok">🎖️ 이 계획으로 확정</button>`;
  }
  function click(lg, k, v, o) {   // 돌려주는 값: 'open' | 'ok' | ''
    const C = lg.G.sm, p = lg.players[v]; if (k === 'pl') { const S = lg.G.svp || (lg.G.svp = {}); if (!open(p)) return ''; if (S[v] === o) delete S[v]; else S[v] = o; return 'sheet'; }
    if (!C || C.st !== 'plan') return 'x'; if (k === 'open') return 'open';
    if (k === 'set' && open(p)) { if (o === 'sm' && !smOk(lg, p)) return ''; if (o) C.pick[v] = o; else if (p.age < CF.last) delete C.pick[v]; }
    else if (k === 'auto') auto(lg); else if (k === 'none') { C.pick = {}; for (const q of mine(lg)) if (q.age >= CF.last) C.pick[q.id] = army(lg, q); } else if (k === 'ok') return 'ok';
    return '';
  }
  return { banner, bind, init, daily, week, hurt, tjGo, docMail, pre, post, hurtTxt, ent, of, put, back, hold, panel, clubRows, sheet, vPlan, click, confirm, planTxt, second, smStat, stTxt, KN, CF, TJ, _t: { plan, result, enlist, odds, smOk, so, open, mine, teamOf, grp, score, base } };
})();
