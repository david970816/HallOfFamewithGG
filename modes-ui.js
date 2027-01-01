// 골글 들고 명전으로 — 확장판 화면 (선수 보관함 · 리그모드 · 온라인모드 베타)
// ui.js 가 window.GG 로 넘겨준 공용 도구(App, store, render, drawAvatar …)를 쓴다.
// 화면 이름은 모두 'x-' 로 시작하고, 버튼 동작(data-act)도 'x-' 로 시작한다.
const ModesUI = (function () {
  'use strict';
  const M = Modes;
  const G = () => window.GG;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const isV = p => String(p.id).indexOf('v:') === 0;   // 보관함 선수는 고른 나이 그대로, 구단 선수는 안쪽 나이 + 1 (한국 나이)
  const rAge = c => c.career.retireAge + (c.life && !c.career.ka ? 1 : 0);   // 예전 인생모드 카드는 안쪽 나이로 담겨 있다
  const KEY_V = 'gg_vault';
  const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const X = { mode: 'lg', tab: 'prog', msg: '', sel: null, newCard: null };
  const r3 = v => Sim.rate3(v), f2 = v => (Math.round(v * 100) / 100).toFixed(2);
  const ipT = s => Sim.ipTxt(s);
  const EMBLEMS = ['⚾', '🦅', '🐯', '🦁', '🐻', '🦈', '🐉', '⭐', '🔥', '⚡', '🌊', '🛡️'];
  const COLORS = ['#c8102e', '#1d4ea0', '#0b6e4f', '#ff6600', '#131230', '#6b3fa0', '#b5651d', '#111111'];
  // 유니폼: [id, 이름, 상의, 줄(null=팀 색), 바지]. 상의가 null이면 팀 색 상의
  const UNIS = [['white', '화이트', '#f4f1ea', null, '#f4f1ea'], ['cream', '아이보리', '#e9dfc4', null, '#e9dfc4'], ['gray', '그레이', '#bcc3cd', null, '#bcc3cd'], ['team', '팀 컬러', null, '#ffffff', '#f4f1ea'], ['navy', '네이비', '#1b2a4a', '#f4f1ea', '#bcc3cd'], ['black', '블랙', '#26272b', null, '#26272b']];
  const UNI_DEF = { home: 'white', away: 'gray', pat: 'plain' };
  // 유니폼 디자인 12가지 (실제 야구 유니폼에서 따옴): 기본(앞 단추선) · 핀스트라이프 · 윈도우페인(격자) · 라글란(어깨) · 소매 · 조끼(몸통 배색) · 가슴 띠 · 두 줄 띠 · 투톤 · 솔리드(배색 상의) · 사선 띠 · 가운데 굵은 줄
  const PATS = [['plain', '기본'], ['pin', '핀스트라이프'], ['pane', '윈도우페인'], ['raglan', '라글란'], ['sleeve', '소매'], ['vest', '조끼'], ['hoop', '가슴 띠'], ['band2', '두 줄 띠'], ['split', '투톤'], ['solid', '솔리드'], ['sash', '사선 띠'], ['center', '센터 라인']];
  const mixHex = (a, b, t) => { const p = h => (/^#[0-9a-f]{6}$/i.test(h || '') ? h : '#888888').slice(1).match(/../g).map(x => parseInt(x, 16)); const A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  // 배색 (디자인마다 따로 고른다 — 줄·어깨·소매·띠·반쪽 색). 'team'(기본)은 상의에 맞춰 정해진 색
  const ACCS = [['team', '기본', null], ['red', '빨강', '#c8102e'], ['orange', '주황', '#f26a1b'], ['gold', '금색', '#d4a52f'], ['green', '초록', '#0b6e4f'], ['sky', '하늘', '#5aa9e6'], ['blue', '파랑', '#1d4ea0'], ['navy', '네이비', '#1b2a4a'], ['purple', '보라', '#6b3fa0'], ['maroon', '자주', '#7a1f2b'], ['black', '검정', '#26272b'], ['white', '흰색', '#f4f1ea']];   // 배색 12색
  const accOf = U => (U && U['acc_' + (U.pat || 'plain')]) || 'team';   // 지금 디자인에 고른 배색
  function uniCols(id, team, pat, acc) {
    const u = UNIS.find(x => x[0] === id) || UNIS[0], W = u[2] || team;
    const lum = h => { const n = parseInt((/^#[0-9a-f]{6}$/i.test(h || '') ? h : '#888888').slice(1), 16); return 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255); };
    const pick = (ACCS.find(x => x[0] === acc) || ACCS[0])[2];
    let C = pick || u[3] || team; if (!pick && Math.abs(lum(C) - lum(W)) < 45) C = lum(W) < 128 ? '#f4f1ea' : '#26272b';   // 기본 배색이 상의와 비슷하면 (어두운 상의엔 흰색) 잘 보이는 색으로
    if (pat === 'solid') { const S = C; C = lum(S) < 128 ? '#f4f1ea' : '#26272b'; return { W: S, C, N: u[4], P: mixHex(S, C, 0.6), pat: 'plain' }; }   // 솔리드: 상의 전체가 배색, 줄은 잘 보이는 흰색/검정
    return { W, C, N: u[4], P: mixHex(W, C, 0.6), pat: pat || 'plain' };
  }
  // 컴퓨터 구단 유니폼: 팀 색마다 정해진 디자인 (홈은 밝은 상의, 원정은 회색·팀 색·네이비·블랙 중 하나)
  //   구단 순서(GAME_DATA.teams)대로 [홈, 원정, 디자인] — 서로 겹치지 않게 골라 둔 조합. 목록에 없는 색이면 색으로 정한다
  const AI_UNIS = [['cream', 'black', 'hoop'], ['white', 'team', 'sleeve'], ['white', 'team', 'raglan'], ['white', 'gray', 'pin'], ['white', 'navy', 'plain'],
    ['white', 'gray', 'split'], ['white', 'navy', 'hoop'], ['cream', 'navy', 'sleeve'], ['white', 'team', 'split'], ['white', 'black', 'pin']];
  function aiUni(team, home) {
    const i = ((window.GAME_DATA && GAME_DATA.teams) || []).findIndex(t => t.color === team);
    const u = AI_UNIS[i >= 0 ? i % AI_UNIS.length : M._t.hash('uni' + team) % AI_UNIS.length];
    return uniCols(home ? u[0] : u[1], team, u[2]);
  }
  function uniBg(c) {
    return { pin: `repeating-linear-gradient(90deg, ${c.W} 0 3px, ${c.P} 3px 4px)`, pane: `repeating-linear-gradient(0deg, transparent 0 4px, ${c.P} 4px 5px), repeating-linear-gradient(90deg, ${c.W} 0 3px, ${c.P} 3px 4px)`, vest: `linear-gradient(90deg, ${c.W} 0 5px, ${c.C} 5px calc(100% - 5px), ${c.W} 0)`, band2: `linear-gradient(${c.W} 0 4px, ${c.C} 4px 6px, ${c.W} 6px 9px, ${c.C} 9px 11px, ${c.W} 11px)`, sash: `linear-gradient(135deg, ${c.W} 0 36%, ${c.C} 36% 56%, ${c.W} 56%)`, center: `linear-gradient(90deg, ${c.W} 0 calc(50% - 3px), ${c.C} 0 calc(50% + 3px), ${c.W} 0)`, raglan: `linear-gradient(${c.C} 0 6px, ${c.W} 6px)`, sleeve: `linear-gradient(90deg, ${c.C} 0 5px, ${c.W} 5px calc(100% - 5px), ${c.C} 0)`,
      hoop: `linear-gradient(${c.W} 0 7px, ${c.C} 7px 11px, ${c.W} 11px)`, split: `linear-gradient(90deg, ${c.C} 0 50%, ${c.W} 50%)` }[c.pat] || c.W;
  }
  const uniSwatch = (id, team, pat, acc) => { const c = uniCols(id, team, pat, acc); return `<span class="x-uni" style="--w:${c.W};--c:${c.C};--n:${c.N};--bg:${uniBg(c)}">${c.pat === 'plain' ? '<i></i>' : ''}</span>`; };
  // 홈·원정 유니폼은 따로: 상의 · 디자인 · 배색 (원정 디자인 patA · 원정 배색 accA_디자인. 예전 저장은 원정도 홈 디자인·배색)
  function uniSide(U, side) {
    U = U || {}; const home = side === "home", id = UNI_DEF[side];   // 상의 바탕은 홈 흰색 · 원정 회색 고정 (2026-12-06: 상의 고르기 없앰 — 색은 디자인·배색으로)
    const pat = (home ? U.pat : (U.patA || U.pat)) || 'plain';
    const hAcc = U.acc || accOf(U);   // 배색은 홈·원정마다 하나 (acc · accA). 예전 저장은 디자인별 배색(acc_디자인)
    const acc = home ? hAcc : (U.accA || U["accA_" + pat] || (U.patA ? "team" : hAcc));
    return { id, pat, acc };
  }
  // 앱의 유니폼 만들기로 만든 옷(U.kit, make.js)이 있으면 그 색으로
  const kitCols = (U, side) => { const k = U && U.kit && U.kit[side]; return k ? { W: k.W, C: k.C, N: k.W, P: mixHex(k.W, k.C, 0.6), pat: k.pat } : null; };
  const uniSw = (U, side, team) => { const k = kitCols(U, side); if (k) return `<span class="x-uni" style="--w:${k.W};--c:${k.C};--n:${k.N};--bg:${uniBg(k)}">${k.pat === 'plain' ? '<i></i>' : ''}</span>`; const s = uniSide(U, side); return uniSwatch(s.id, team, s.pat, s.acc); };
  function uniPicker(cur, team, act) {   // cur: { home, away, pat, acc_디자인, patA, accA_디자인 }
    cur = cur || {};
    const block = side => {
      const s = uniSide(cur, side), H = side === "home", pk = H ? "pat" : "patA", ak = H ? "acc" : "accA";
      const btn = (k, v, on, sw, nm) => `<button class="x-uni-btn ${on ? 'on' : ''}" data-act="${act}" data-k="${k}" data-v="${v}">${sw}<span class="tiny">${nm}</span></button>`;
      return `<div class="x-uni-side"><div class="x-uni-side-h"><b>${H ? '🏠 홈 유니폼' : '✈️ 원정 유니폼'}</b>${uniSwatch(s.id, team, s.pat, s.acc)}</div>
        <div class="x-uni-row"><b class="small">🎨 디자인</b><div class="x-uni-list">${PATS.map(([id, nm]) => btn(pk, id, s.pat === id, uniSwatch(s.id, team, id, s.acc), nm)).join('')}</div></div>
        <div class="x-uni-row"><b class="small">🖌️ 배색</b><div class="x-uni-list">${ACCS.map(([id, nm]) => btn(ak, id, s.acc === id, uniSwatch(s.id, team, s.pat, id), nm)).join('')}</div></div></div>`;
    };
    return block('home') + block('away');
  }

  // ---------- 저장 ----------
  function vault() {
    let v = G().store.get(KEY_V, null);
    if (!v || !Array.isArray(v.cards)) v = { cards: [] };
    // 70차: 생성 선수 카드는 보관함에서 뺀다 (내 구단은 원래 구단 선수로 시작) · 보관함에서 고르던 시작 나이(age0)는 없앤다
    if (!v.v70) {
      v.cards = v.cards.filter(c => !c.filler);
      for (const c of v.cards) delete c.age0;
      if (v.lineup) for (const k in v.lineup) if (!v.cards.some(c => c.id === v.lineup[k])) delete v.lineup[k];
      v.v70 = 1; G().store.set(KEY_V, v);
    }
    // 마무리 포지션이 생기기 전 저장한 카드: 원작에서 마무리였던 불펜 카드를 마무리 칸으로 (3명까지)
    if (!v.clMig) {
      for (const c of v.cards) if (c.pos === 'RP' && c.closer && v.cards.filter(x => x.pos === 'CL').length < M.capOf('CL')) c.pos = 'CL';
      v.clMig = 1; G().store.set(KEY_V, v);
    }
    // 불펜 한 칸(RP)이던 내 라인업 → 불펜1 A(RP0)
    if (v.lineup && v.lineup.RP) { if (!v.lineup.RP0) v.lineup.RP0 = v.lineup.RP; delete v.lineup.RP; G().store.set(KEY_V, v); }
    // 생성 선수 카드: 없는 포지션(불펜 3 · 선발 5 미만)만 채운다. 보관함 슬롯을 똑같이 차지한다
    if (M.ensureFillers(v)) G().store.set(KEY_V, v);
    return v;
  }
  function saveVault(v) { return G().store.set(KEY_V, v); }
  // 리그모드·온라인모드는 같은 엔진·같은 화면. X.mode('lg' | 'on')로 어느 쪽 저장을 쓰는지만 다르다
  const MODE = {
    lg: { key: 'gg_mgr', title: '리그모드', view: 'x-league', others: '컴퓨터 9팀', otherOne: '컴퓨터 구단' },
    ol: { key: 'gg_onleague', title: '온라인 리그전', view: 'x-onleague', others: '유저 구단 5팀', otherOne: '유저 구단' },   // 온라인 리그전: 함께 쓰는 6팀 리그 (서버)
    on: { key: 'gg_online3', title: '온라인 랭킹전', view: 'x-online', others: '유저 구단', otherOne: '유저 구단' },   // gg_online3: 실제 유저 온라인 (gg_online2는 예전 가상 유저 베타 — 형식이 달라 안 읽는다)
  };
  const ST = { lg: undefined, ol: undefined, on: undefined };
  function league(m) {
    m = m || X.mode;
    if (ST[m] === undefined) {
      ST[m] = G().store.get(MODE[m].key, null);
      // 이도류 카드는 처음 고른 포지션 쪽으로만 — 예전 리그에 이도류로 들어가 있던 선수도 바꾼다
      if (ST[m] && ST[m].cards) for (const id in ST[m].cards) { const p = ST[m].cards[id]; if (p && p.role === 'TW') p.role = ['SP', 'RP', 'CL'].includes(p.pos) ? 'P' : 'B'; }
      if (ST[m] && ST[m].club && ST[m].teams) { const t = ST[m].teams.find(x => x.id === ST[m].my); if (t && ST[m].club.name) { t.name = ST[m].club.name; t.color = ST[m].club.color || t.color; } }   // 2026-12-07: 예전에 구단 수정한 이름·색을 팀 줄에도
    }
    return ST[m];
  }
  function setLeague(v) { ST[X.mode] = v; saveLeague(); }
  function saveLeague() { const m = X.mode, s = ST[m]; if (m === 'lg' && s && s.G && window.Mgr) { Mgr.save(); return; } if (s) { if (!G().store.set(MODE[m].key, s)) X.msg = '저장 공간이 부족해 저장하지 못했다'; } else G().store.del(MODE[m].key); }
  try { localStorage.removeItem('gg_online'); } catch (e) { }   // 예전 6팀·14슬롯 온라인 베타 저장 (형식이 달라 더 쓰지 않는다)
  const vaultById = () => Object.fromEntries(vault().cards.map(c => [c.id, c]));

  // ---------- 공용 조각 ----------
  function topbar(title, back) {
    return `<div class="topbar"><button class="btn small" data-act="${back ? 'x-go' : 'home'}" data-v="${back || ''}">${back ? '← 뒤로' : '홈'}</button><span class="title">${esc(title)}</span><span class="spacer"></span>${title === '선수 보관함' ? '<span class="chip red">베타</span>' : ''}</div>`;
  }
  const av = (c, size) => `<canvas class="x-av" width="16" height="16" data-av="${+c.avatar || 1}" data-color="${esc(c.color || '#3d4a5c')}" style="width:${size || 34}px;height:${size || 34}px"></canvas>`;
  // 카드 위 작은 표시: 사용 횟수 점 3개 · 은퇴해 쉬는 중 · 다 씀
  const lifeBadge = c => { const u = M.usesOf(c), L = M.MB.age.lives, out = false, rest = M.restOf(c, 'lg') || M.restOf(c, 'on'); return `<span class="x-lifebadge ${rest ? 'rest' : ''}" title="온라인 사용 횟수">${rest ? '쉬는 중' : ''}${Array.from({ length: L }, (_, i) => `<i class="${i < u ? 'u' : ''}"></i>`).join('')}</span>`; };
  function miniCard(c, o) {
    o = o || {};
    return `<button class="x-card ${o.sel ? 'sel' : ''} ${c.filler ? 'x-filler' : ''}" data-act="${o.act || 'x-card'}" data-v="${esc(c.id)}" style="--team:${esc(c.color || '#3d4a5c')}">
      ${av(c)}<span class="x-card-t"><b>${esc(c.name)}</b><span class="tiny">${esc(M.POS_KO[c.pos] || c.pos)}${c.tw ? ' · 이도류' : ''}${c.filler ? ' · 생성 선수' : ''}</span></span>
      <span class="x-card-ovr"><b class="num">${c.ovr}</b><i>${c.filler ? '생성' : '최고'}</i></span>${c.filler || o.noLife ? '' : lifeBadge(c)}</button>`;
  }
  function tabs(key, list) { return `<div class="tabs">${list.map(([k, t]) => `<button class="${X[key] === k ? 'on' : ''}" data-act="x-tab" data-k="${key}" data-v="${k}">${t}</button>`).join('')}</div>`; }
  function msgBox() { if (!X.msg) return ''; const m = X.msg; X.msg = ''; return `<div class="panel x-msg small">${esc(m)}</div>`; }
  function bars(r, keys) {
    return `<div class="bars">${keys.map(k => { const v = Sim.disp(r[k]); return `<div class="bar"><span class="lbl">${Sim.LABEL[k]}</span><span class="trk"><span class="fill ${v >= 80 ? 'hi' : ''}" style="width:${v}%"></span></span><span class="v num">${v}</span></div>`; }).join('')}</div>`;
  }
  function sheet(html) { G().$modal.innerHTML = `<div class="overlay" data-act="x-close"><div class="sheet x-sheet">${html}</div></div>`; drawAvatars(G().$modal); if (G().App.view === 'x-league' && window.Mgr) Mgr.link(G().$modal); }
  function closeSheet() { G().$modal.innerHTML = ''; }
  function drawAvatars(root) { (root || document).querySelectorAll('canvas.x-av').forEach(cv => G().drawAvatar(cv, +cv.dataset.av || 1, cv.dataset.color)); }
  const batLine = b => b && b.PA ? `${r3(Sim.AVG(b))} ${b.AB}타수 ${b.H}안타 ${b.HR}홈런 ${b.RBI}타점${b.SB ? ` ${b.SB}도루` : ""} · OPS ${r3(Sim.OPS(b))}` : '';
  // 2026-12-15: 랭킹전 기록은 연도 대신 시즌 이름 (12-1시즌 · 프리시즌). x.on = 그 기록의 랭킹전 시즌 키
  const seasonLbl = (lg, x) => { const k = lg && lg.on ? (x.now ? lg.on.season : x.on) : null; if (!k) return x.year; const n = M.onSeasonName(k); return n === "프리시즌" ? n : `${n}시즌`; };
  // wRC+ 기준값: 리그모드는 그 시즌 리그 평균 (지난 시즌은 저장값), 랭킹전은 내 선수 기록만 있어 KBO 평균 근사값
  const lwOf = (lg, x) => lg && lg.on ? null : x.now ? Sim.lgWOBA(Object.keys(lg.cur.stats).map(k => lg.cur.stats[k].b)) : x.lw || null;
  const wrcTxt = (b, L) => { const v = b && b.PA ? Sim.wRCp(b, L) : null; return v == null ? "-" : v; };
  const pitLine = p => p && p.outs ? `${p.W}승 ${p.L}패${p.SV ? ` ${p.SV}세이브` : ''}${p.HLD ? ` ${p.HLD}홀드` : ''} · ${ipT(p)}이닝 ERA ${f2(Sim.ERA(p))} ${p.K}K` : '';


  // ================================================================
  // 선수 보관함
  // ================================================================
  // ---------- 경기장 형태 라인업 (골든글러브 라인업 그림) — 보관함·리그·온라인 공용 ----------
  const FIELD_POS = [['CF', 'lu-cf'], ['LF', 'lu-lf'], ['RF', 'lu-rf'], ['SS', 'lu-ss'], ['2B', 'lu-2b'], ['3B', 'lu-3b'], ['1B', 'lu-1b'], ['SP', 'lu-sp'], ['C', 'lu-c'], ['DH', 'x-lu-dh'], ['CL', 'x-lu-cl']];   // 지명타자는 포수 왼쪽, 마무리는 포수 오른쪽
  // get(key) → { attrs, label, item: { name, ovr, av, color, tw, star } | null, empty }
  //   attrs: '교체'(선수 고르기)를 여는 속성, info: '카드 보기'를 여는 속성. 칸을 누르면 교체·카드 보기 창 (빈 칸은 바로 교체)
  function fieldHTML(get, bench, extra) {   // extra: 경기장 안에 더 넣을 것 (버튼 등)
    X.faGet = get;
    const slot = (key, cls) => {
      const s = get(key), it = s.item;
      return `<div class="lu-slot ${cls} x-lu-slot ${it ? (it.hurt ? 'x-hurt' : it.mine ? 'x-mine' : '') : 'empty'}" data-act="x-fa" data-v="${esc(key)}">${it
        ? `<canvas class="x-av lu-av" width="16" height="16" data-av="${it.av}" data-color="${esc(it.color || '#3d4a5c')}"></canvas>
           <b class="lu-name">${it.hurt ? '🚑' : ''}${it.star ? '★' : ''}${esc(it.name)}</b><span class="lu-score num ${it.off ? 'x-offpos' : ''}">OVR ${it.ovr}${it.off ? '▼' : ''}</span>${it.cond != null ? gauge(it.cond) : ''}
           <span class="lu-pos">${esc(s.label)}${it.tw ? '<i class="lu-tw">이도류</i>' : ''}</span>`
        : `<div class="lu-empty">${s.empty || '+'}</div><span class="lu-pos">${esc(s.label)}</span>`}</div>`;
    };
    return `<div class="lu-field">
        <svg class="lu-bg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M50 98 L2 50 Q50 -6 98 50 Z" class="lu-grass"/><path d="M50 92 L24 66 L50 40 L76 66 Z" class="lu-dirt"/>
          <path d="M50 86 L30 66 L50 46 L70 66 Z" class="lu-infield"/><circle cx="50" cy="64" r="4" class="lu-dirt"/>
          <path d="M50 98 L2 50 M50 98 L98 50" class="lu-line"/>
        </svg>
        ${FIELD_POS.map(([k, c]) => slot(k, c)).join('')}${extra || ''}
      </div>
      <div class="lu-bench x-bench">${bench.map(k => typeof k === 'object' ? `<div class="x-bench-t">${esc(k.title)}</div>` : slot(k, 'lu-bn')).join('')}</div>`;
  }
  // 경기장 칸을 눌렀을 때: 교체 · 카드 보기
  // 경기장에서 선발을 누르면: 선발 로테이션 1~5선발 보기 (여기서는 바꾸지 않는다 — 투수 화면에서). 누르면 야구카드
  // 72차: 그라운드에서 선발을 누르면 — 로테이션이 한 바퀴 돌아 1선발 차례일 때는 순서 바꾸기(두 명을 차례로 누르면 맞바꾼다). 도는 중에는 보기만 (누르면 야구카드)
  function rotSheet(msg) {
    const lg = league(), lu = lg.lineup, nx = M.nextSp(lg), can = M.canReorderRot(lg) && lg.cur.phase !== 'post', sel = can ? X.rotSel : null;
    const rows = [0, 1, 2, 3, 4].map(i => { const p = M.lgPlayer(lg, lu.sp[i]); const act = can ? `data-act="x-rot-sel" data-v="${i}"` : p ? `data-act="x-pinfo" data-m="lg" data-v="${esc(p.id)}" data-s="SP"` : '';
      return p || can ? `<button class="x-pk-item ${sel === i ? 'sel' : !can && i === nx ? 'sel' : ''}" ${act}>${p ? candHtml(p, 'SP', true, sel === i ? '✔ 골랐다 — 바꿀 자리를 누르기' : !can && i === nx ? '▶ 다음 선발' : '', false, `${i + 1}선발`) : `<span class="chip">${i + 1}선발</span> <span class="muted">비어 있음</span>`}</button>` : `<div class="x-pk-item dis"><span class="chip">${i + 1}선발</span> <span class="muted">비어 있음</span></div>`; }).join('');
    const note = can ? '지금은 1선발 차례라 <b>로테이션 순서를 바꿀 수 있다</b>. 두 선발을 차례로 누르면 자리가 바뀐다.' : '<b>로테이션이 도는 중이라 순서를 바꿀 수 없다</b> (한 바퀴 돌아 1선발 차례가 되면 바꿀 수 있다). 누르면 야구카드.';
    sheet(`<h3>선발 로테이션</h3>${msg ? `<div class="small x-okline" style="margin-bottom:6px">${esc(msg)}</div>` : ''}<div class="small muted" style="margin-bottom:8px">${note} 다른 투수로 선발을 바꾸는 건 '⚾ 투수' 화면이나 [내 선수]에서 한다.</div>
      <div class="x-pk-list">${rows}</div><button class="btn small block" data-act="x-close-btn" style="margin-top:12px">닫기</button>`);
  }
  function faSheet(key) {
    const get = X.faGet; if (!get) return;
    const s = get(key), it = s.item;
    if (!it || !s.info) { sheet(`<button id="x-fa-go" ${s.attrs}></button>`); const b = document.getElementById('x-fa-go'); if (b) b.click(); return; }
    sheet(`<div class="row" style="gap:10px;align-items:center"><canvas class="x-av" width="16" height="16" data-av="${it.av}" data-color="${esc(it.color || '#3d4a5c')}" style="width:44px;height:44px"></canvas>
        <div style="flex:1"><b style="font-size:16px">${esc(it.name)}</b><div class="tiny muted">${esc(s.label)}</div></div><span class="x-pk-ovr"><b class="num">${it.ovr}</b></span></div>
      <div class="row" style="gap:8px;margin-top:14px"><button class="btn" ${s.attrs} style="flex:1">${s.rot ? "📋 선발 로테이션" : "🔁 교체"}</button><button class="btn" ${s.info} style="flex:1">🃏 카드 보기</button></div>${s.bpk ? `<button class="btn small block" data-act="x-bpr" data-v="${s.bpk}" style="margin-top:8px">🎖 역할 바꾸기</button>` : ''}
      <button class="btn small block" data-act="x-close-btn" style="margin-top:10px">닫기</button>`);
  }
  // 투수 체력 게이지 (다음 경기 기준). 리그·온라인 모드 안에서만 의미가 있다
  const condNow = p => { const lg = X.mode ? league() : null; return lg && lg.cur && p ? M.condOf(lg, p, M.nowDay(lg)) : null; };
  // 경기 중 지금 체력 %: 경기 전 컨디션에서 투구 수만큼 줄어든다 (한계 투구 수의 1.35배에서 0). 한계 투구 수(npTarget)쯤이면 약 25%
  const liveSta = st => { const c = condNow(st.p), base = c == null ? 100 : c; return Math.max(0, Math.round(base * (1 - (st.line.NP || 0) / ((st.npTarget || 100) * 1.35)))); };
  const gauge = (v, wide) => v == null ? '' : `<span class="x-gauge ${v >= 70 ? 'ok' : v >= 50 ? 'mid' : 'low'} ${wide ? 'wide' : ''}" title="체력 ${v}"><i style="width:${v}%"></i></span>`;
  const condTag = p => { const v = condNow(p); return v == null ? '' : `<span class="x-cond">${gauge(v, true)}<b class="num ${tiredNow(p) ? 'x-offpos' : ''}">${v}${tiredNow(p) ? '▼' : ''}</b></span>`; };
  const tiredNow = p => { const lg = X.mode ? league() : null; return lg && lg.cur && p ? M.tiredDrop(lg, p, M.nowDay(lg)) : 0; };
  // 체력 저하 설명: 화면 눈금으로 얼마나 떨어지나
  const tiredTxt = p => { const d = tiredNow(p); if (!d) return ''; const v = Sim.disp(p.r.ctl) - Sim.disp(Math.max(20, p.r.ctl - d)); return v ? `<div class="tiny x-warn">${esc(p.name)}: 체력이 떨어져 지금 던지면 구속·제구·구위·변화·체력 −${v}</div>` : ''; };
  // 부상 남은 경기 수 (리그·온라인 화면용)
  const natOut = p => { const lg = X.mode ? league() : null; return !!(lg && p && lg.G && M.isNat(lg, p.id)); };
  const hurtLeft = p => { const lg = X.mode ? league() : null; if (!lg || !lg.cur || !p || !lg.cur.inj) return 0; const u = lg.cur.inj[p.id] || 0, d = M.nowDay(lg); return u > d ? u - d : 0; };
  // 경기용 선수 → 그림 칸 (보관함 카드는 카드 얼굴, 나머지는 이름으로 정한 얼굴)
  function fieldItem(p, at, color, pit) {
    if (!p) return null;
    const vc = p.card ? vault().cards.find(c => c.id === p.card) : null;
    return { name: p.name, ovr: M.dispOvr(M.effR(p, at), at), off: !!M.offPenalty(p, at), av: vc ? (+vc.avatar || 1) : (M._t.hash(p.id) % 99991) + 1, color: vc ? vc.color : color, tw: p.role === 'TW', star: false, cond: pit ? condNow(p) : null, hurt: hurtLeft(p) };
  }

  // ---------- 내 라인업 (보관함) ----------
  // vault.lineup = { 자리: 카드 id } — 야수 8 + 지명타자 + 선발 + 불펜 5 + 마무리 1 (리그·온라인 그림과 같은 모양)
  const LU_BP = ['RP0', 'RP1', 'RP2', 'RP3', 'RP4'];   // 불펜 5 (리그·온라인과 같음)
  const LU_SLOTS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH', 'SP', 'CL'];   // 보관함 내 라인업은 불펜 칸 없이 (경기장 그림의 선발·마무리까지만)
  const LU_KO = Object.assign({}, M.POS_KO, { CL: '마무리' }); LU_BP.forEach((k, i) => { LU_KO[k] = '불펜' + (i + 1); });
  const slotPos = k => /^RP/.test(k) ? 'RP' : k;
  // 지명타자는 타자라면 누구나, 나머지는 그 포지션으로 보관한 카드만. 이도류는 처음 고른 포지션 쪽으로만 (투수로 시작했으면 투수, 타자로 시작했으면 타자)
  const pitPos = p => p === 'SP' || p === 'RP' || p === 'CL';
  const canPlay = (c, slot) => slot === 'DH' ? (c.tw ? !pitPos(c.pos) : c.role === 'B') : c.pos === slotPos(slot);
  function myLineup(v) {
    const lu = v.lineup || {}, out = {};
    for (const k of LU_SLOTS) { const c = v.cards.find(x => x.id === lu[k] && canPlay(x, k)); if (c) out[k] = c; }
    return out;
  }
  // 한 선수는 한 자리에만: 다른 자리에 있던 같은 카드는 빼고 넣는다
  function luPut(vv, pos, id) {
    vv.lineup = vv.lineup || {};
    for (const k in vv.lineup) if (vv.lineup[k] === id) delete vv.lineup[k];
    if (id) vv.lineup[pos] = id; else delete vv.lineup[pos];
  }
  function luField(v) {
    const L = myLineup(v), n = Object.keys(L).length;
    const get = k => {
      const c = L[k];
      return { attrs: `data-act="x-lu-slot" data-v="${k}"`, info: c ? `data-act="x-card" data-v="${esc(c.id)}"` : '', label: LU_KO[k], empty: v.cards.some(x => canPlay(x, k)) ? '+' : '?',
        item: c ? { name: c.name, ovr: c.ovr, av: +c.avatar || 1, color: c.color, tw: c.tw } : null };
    };
    const ovrs = Object.values(L).map(c => c.ovr), avg = ovrs.length ? Math.round(ovrs.reduce((a, b) => a + b, 0) / ovrs.length) : 0;
    return `<div class="panel lu-panel x-lu">
      <div class="row" style="align-items:center;margin-bottom:8px"><b>내 라인업</b><span class="tiny muted" style="margin-left:6px">${n}/${LU_SLOTS.length}${n ? ` · 평균 최고 OVR ${avg}` : ''}</span><span class="spacer"></span>
        <button class="btn small" data-act="x-lu-auto">자동 편성</button>${n ? '<button class="btn small" data-act="x-lu-clear" style="margin-left:4px">비우기</button>' : ''}</div>
      ${fieldHTML(get, [])}
      <div class="tiny muted" style="margin-top:8px;text-align:center">자리를 누르면 그 포지션에 보관한 선수 중에서 고른다 · <b>+</b> 고를 선수 있음 · <b>?</b> 보관한 선수 없음</div></div>`;
  }
  function luPickSheet(pos) {
    X.luIds = null;   // 보관함 선택 창에는 ★(리그 라인업 표시)을 쓰지 않는다
    const v = vault(), cur = (v.lineup || {})[pos], L = myLineup(v), sp = slotPos(pos);
    const list = v.cards.filter(c => canPlay(c, pos)).sort((a, b) => (b.id === cur) - (a.id === cur) || (b.pos === sp) - (a.pos === sp) || b.ovr - a.ovr);   // 지금 고른 선수를 맨 위에
    const where = c => { const k = Object.keys(L).find(p => p !== pos && L[p].id === c.id); return k ? `<div class="tiny x-warn" style="margin:-2px 0 4px 6px">지금 내 라인업 ${LU_KO[k]} — 고르면 그 자리는 비워진다</div>` : ''; };
    sheet(`<h3>${LU_KO[pos]} 고르기</h3>${pos === 'DH' ? '<div class="small muted" style="margin-bottom:8px">지명타자는 어느 포지션 타자든 고를 수 있다.</div>' : ''}
      ${list.length ? `<div class="x-pk-list">${list.map(c => `<button class="x-pk-item ${c.id === cur ? "sel" : ""} ${c.filler ? "ghost" : ""}" data-act="x-lu-pick" data-v="${esc(c.id)}">${candHtml(M.cardPlayer(c), sp === "CL" ? "RP" : sp, c.role === "P" && !c.tw || sp === "SP" || sp === "RP" || sp === "CL", c.filler ? "생성 선수" : "", true)}${where(c)}</button>`).join("")}</div>`
        : `<div class="small muted">이 포지션에 보관한 선수가 없다. 원작에서 ${M.POS_KO[sp]}로 은퇴한 선수를 보관함에 저장하면 고를 수 있다.</div>`}
      <div class="row" style="gap:8px;margin-top:14px">${cur ? `<button class="btn small" data-act="x-lu-pick" data-v="" data-p="${pos}" style="flex:1">이 자리 비우기</button>` : ''}<button class="btn small" data-act="x-close-btn" style="flex:1">닫기</button></div>`);
    X.luPos = pos;
  }
  function viewVault() {
    const v = vault();
    const rows = M.VAULT_POS.map(pos => {
      const list = v.cards.filter(c => c.pos === pos);
      const empty = Math.max(0, M.capOf(pos) - list.length);
      return `<div class="x-vpos"><div class="x-vpos-h"><b>${M.POS_KO[pos]}</b><span class="tiny muted">${list.length}/${M.capOf(pos)}</span></div>
        <div class="x-vgrid">${list.map(c => miniCard(c)).join('')}${'<div class="x-card empty"><span class="tiny muted">빈 슬롯</span></div>'.repeat(empty)}</div></div>`;
    }).join('');
    return `${topbar('선수 보관함')}${msgBox()}
      <button class="btn block x-hof-btn" data-act="x-hof">🏛 명예의 전당 <span class="tiny">${(v.hof || []).length}/${M.MB.age.hof}</span></button>
      ${luField(v)}
      <div class="panel small">원작에서 은퇴한 선수를 <b>은퇴 결산 화면의 '보관함에 저장'</b>으로 넣는다. 주 포지션 슬롯에 저장되고 포지션마다 ${M.MB.vaultPerPos}명까지(선발 6 · 불펜 7 · 마무리 2). 온라인 랭킹전에는 나이 없이 최고 OVR로 뛴다. 카드를 누르면 상세·삭제.</div>
      ${LOCAL ? `<div class="panel small"><b>개발용</b> (내 컴퓨터에서만 보임) — 봇이 원작 커리어를 자동으로 끝까지 돌려 카드를 만든다.<div class="row wrap" style="gap:6px;margin-top:8px">${M.VAULT_POS.map(p => `<button class="btn small" data-act="x-devcard" data-v="${p}">+ ${M.POS_KO[p]}</button>`).join('')}<button class="btn small" data-act="x-devcard" data-v="TW">+ 이도류</button></div></div>` : ''}
      <div class="panel">${rows}</div>`;
  }
  function cardRecords(c) {
    const out = [];
    const lg = league('lg'), ol = league('ol'), on = league('on');
    const rec = (R, label) => {
      if (!R) return;
      const tb = {}, tp = {};
      for (const s of R.seasons) { if (s.b) addTo(tb, s.b); if (s.p) addTo(tp, s.p); }
      out.push(`<div class="x-rec"><b>${label}</b> · ${R.seasons.length}시즌${R.seasons.some(s => s.champ) ? ` · 우승 ${R.seasons.filter(s => s.champ).length}회` : ''}<div class="tiny">${[batLine(tb), pitLine(tp)].filter(Boolean).join('<br>') || '출전 기록 없음'}</div></div>`);
    };
    if (lg) rec(lg.cardRec['v:' + c.id], `리그모드 (${esc(lg.club.name)})`);
    if (on) rec(on.cardRec['v:' + c.id], `온라인모드 (${esc(on.club.name)})`);
    for (const L of c.bank || []) rec({ seasons: L.seasons }, `${L.mode === 'on' ? '온라인 랭킹전' : L.mode === 'ol' ? '온라인 리그전' : '리그'} · ${L.life}번째 생활 (${esc(L.club)})`);   // 은퇴·초기화로 끝난 지난 생활
    return out.join('') || '<div class="tiny muted">아직 모드 경기 기록이 없다. 원작 기록과 모드 기록은 따로 남는다.</div>';
  }
  function addTo(a, b) { for (const k in b) if (typeof b[k] === 'number') a[k] = (a[k] || 0) + b[k]; return a; }
  // 카드 생활: 사용 횟수(3번) · 모드별 지금 나이 · 은퇴해 쉬는 중 · 시작 나이 · 다시 쓰기 · 명예의 전당
  function lifeHTML(c) {
    const left = M.livesLeft(c), used = M.usesOf(c), lives = M.MB.age.lives, rest = c.rest || {}, hof = (vault().hof || []).length;
    const now = ['ol', 'on'].map(k => { const L = league(k), p = L && L.cards['v:' + c.id]; return p && p.age ? `${k === 'lg' ? '리그' : k === 'ol' ? '온라인 리그전' : '온라인 랭킹전'} 지금 <b>${p.age}세</b> · OVR ${p.ovr}` : rest[k] ? `${k === 'lg' ? '리그' : '온라인'}에서 은퇴함` : ''; }).filter(Boolean);
    // 리그모드는 횟수 제한 없음. 사용 횟수(3번)는 온라인만
    return `<h4 class="x-h4">선수 생활</h4>
      <div class="small">🏆 온라인 랭킹전: <b>횟수 제한 없이</b> 다시 쓸 수 있다</div>
      <div class="x-lives" style="margin-top:3px"><span class="small">🌐 온라인 리그전 사용 ${used}/${lives}</span>${Array.from({ length: lives }, (_, i) => `<i class="${i < used ? 'used' : ''}"></i>`).join('')}<span class="small">${left ? `${left}번 남음` : '<b>모두 씀</b> — 온라인 리그전엔 못 넣는다'}</span></div>
      ${now.length ? `<div class="small" style="margin-top:4px">${now.join(' · ')}</div>` : ''}
      ${M.restOf(c, 'on') ? `<div class="small" style="margin-top:4px">🏆 랭킹전 은퇴 — <b>${new Date(M.restOf(c, 'on')).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</b>부터 다시 넣을 수 있다</div>` : ''}
      <div class="row wrap" style="gap:6px;margin-top:8px">${rest.lg || (rest.ol && left) ? `<button class="btn small go" data-act="x-card-reuse" data-v="${esc(c.id)}" style="flex:1">🔄 다시 쓰기</button>` : ''}
        <button class="btn small" data-act="x-hof-add" data-v="${esc(c.id)}" style="flex:1" ${hof >= M.MB.age.hof ? 'disabled' : ''}>🏛 명예의 전당에 올리기 (${hof}/${M.MB.age.hof})</button></div>
      <div class="tiny muted" style="margin-top:4px">명예의 전당에 올리면 보관함에서 빠지고(슬롯이 빈다) 원작 카드와 리그·온라인 통산 기록이 함께 남는다.</div>`;
  }
  // ---------- 명예의 전당 (최대 10명): 원작 카드 + 리그·온라인 통산 ----------
  function saveBoth() { for (const m of ['lg', 'ol', 'on']) { const s = league(m); if (s) G().store.set(MODE[m].key, s); } }
  function hofSheet() {
    const H = vault().hof || [];
    sheet(`<h3>🏛 명예의 전당 <span class="tiny muted">${H.length}/${M.MB.age.hof}</span></h3>
      <div class="small muted" style="margin-bottom:8px">보관함 카드 중 고른 선수를 올린다. 원작 카드와 리그·온라인에서 쌓은 통산 기록이 함께 남는다. 10명까지.</div>
      ${H.length ? `<div class="x-vgrid col">${H.map((e, i) => { const t = M.hofTotals(e.card); return `<button class="x-card x-hof-card" data-act="x-hof-card" data-v="${i}" style="--team:${esc(e.card.color || '#3d4a5c')}">${av(e.card)}<span class="x-card-t"><b>${esc(e.card.name)}</b><span class="tiny">${esc(M.POS_KO[e.card.pos] || e.card.pos)} · 모드 ${t.seasons}시즌${t.champ ? ` · 🏆${t.champ}` : ''}</span></span><span class="x-card-ovr"><b class="num">${e.card.ovr}</b><i>최고</i></span></button>`; }).join('')}</div>` : '<div class="small muted">아직 아무도 없다. 보관함에서 카드를 눌러 \'명예의 전당에 올리기\'.</div>'}
      ${(vault().mgrs || []).length ? `<h4 class="x-h4">👔 역대 감독</h4>${vault().mgrs.slice().reverse().map(m => `<div class="x-mgr-row small"><b>${esc(m.club)}</b> <span class="muted">${m.from}~${m.to} · ${m.seasons}시즌${m.mode === 'on' ? ' · 온라인 랭킹전' : m.mode === 'ol' ? ' · 온라인 리그전' : ''}</span><span class="spacer"></span><span>${m.w}승 ${m.l}패${m.champ ? ` · 🏆${m.champ}` : ''}</span></div>`).join('')}` : ''}
      <button class="btn small block" data-act="x-close-btn" style="margin-top:12px">닫기</button>`);
  }
  // 리그 초기화 때: 이 감독 기록을 보관함에 남긴다 (최근 10명)
  function keepMgr(lg, vv) {
    const L = lg && lg.mgr && lg.mgr.log; if (!L || !L.length) return false;
    const m = { club: lg.club.name, mode: lg.mode === 'online' ? 'on' : lg.mode === 'onleague' ? 'ol' : 'lg', from: L[0].year, to: L[L.length - 1].year, seasons: L.length, w: L.reduce((a, x) => a + x.w, 0), l: L.reduce((a, x) => a + x.l, 0), champ: L.filter(x => x.champ).length, ps: L.filter(x => x.rank <= 5).length };
    (vv.mgrs || (vv.mgrs = [])).push(m); if (vv.mgrs.length > 10) vv.mgrs.shift();
    return true;
  }
  function hofCard(i) {
    const e = (vault().hof || [])[+i]; if (!e) return;
    const c = e.card, t = M.hofTotals(c), keys = c.role === 'P' ? Sim.PIT : Sim.BAT;
    sheet(`${cardFace({ name: c.name, num: c.num, color: c.color, av: +c.avatar || 1, ovr: c.ovr, ovrLbl: '최고 OVR', sub: `${M.POS_KO[c.pos]}${c.tw ? ' · 이도류' : ''}${c.team ? ' · 원작 ' + c.team : ''}`, emblem: (c.team || '⚾').slice(0, 2), r: c.r, keys, hof: true, foot: '🏛 헌액' })}
      <h4 class="x-h4">원작 커리어</h4><div class="small">통산 WAR <b>${c.career.war}</b> · ${c.career.seasons}시즌 · ${rAge(c)}세 은퇴${c.career.hof ? ' · <b>원작 명예의 전당</b>' : ''}</div>
      ${c.career.aw && c.career.aw.length ? `<div class="stamps sm">${c.career.aw.map(a => `<span class="stamp ${/MVP|우승|골든/.test(a) ? 'gold' : ''}">${esc(a)}</span>`).join('')}</div>` : ''}
      <h4 class="x-h4">리그·온라인 통산 <span class="tiny muted">${t.seasons}시즌 · 생활 ${t.lives}번</span></h4>
      ${t.seasons ? `<div class="small">${[batLine(t.b), pitLine(t.p)].filter(Boolean).join('<br>')}</div><div class="tiny muted" style="margin-top:4px">${t.clubs.map(esc).join(' · ')}</div>` : '<div class="small muted">모드 경기 기록 없음</div>'}
      ${t.champ || t.titles.length ? `<div class="stamps sm">${t.champ ? `<span class="stamp gold">🏆 우승 ${t.champ}회</span>` : ''}${t.titles.map(x => `<span class="stamp ${/MVP|골든/.test(x) ? 'gold' : ''}">${esc(x)}</span>`).join('')}</div>` : ''}
      <div class="row" style="gap:8px;margin-top:12px"><button class="btn small" data-act="x-hof" style="flex:1">← 명예의 전당</button><button class="btn small" data-act="x-close-btn" style="flex:1">닫기</button></div>`);
  }
  function cardDetail(id) {
    const c = vault().cards.find(x => x.id === id); if (!c) return;
    const keys = c.role === 'P' ? Sim.PIT : Sim.BAT, opp = c.role === 'P' ? Sim.BAT : Sim.PIT;
    sheet(`${cardFace({ name: c.name, num: c.num, color: c.color, av: +c.avatar || 1, ovr: c.ovr, ovrLbl: c.filler ? 'OVR' : '최고 OVR', sub: `${M.POS_KO[c.pos]}${c.tw ? ' · 이도류' : ''}${c.filler ? ' · 생성 선수' : c.team ? ' · 원작 ' + c.team : ''}`, emblem: (c.team || '⚾').slice(0, 2), r: c.r, keys, opp: c.tw ? opp : null, oppLbl: c.role === 'P' ? '타격' : '투구', hof: c.career && c.career.hof, foot: '' })}
      <div class="tiny muted" style="margin-top:6px">${c.filler ? "생성 선수 — 모든 능력치 65. 이 포지션에 선수가 모자라서 들어 있다. 보관함 슬롯을 차지하니, 꽉 찬 슬롯에 새 선수를 넣으려면 지우면 된다." : c.primeAge ? `원작 ${c.primeYear}시즌(${c.primeAge}세) 개막 능력치로 고정` : '나이별 기록이 없어 대표 카드 능력치로 고정'}${c.tw ? ` · 반대쪽 OVR ${c.oppOvr}` : ''}</div>
      ${c.filler ? "" : `<div class="small" style="margin-top:10px">원작 통산 WAR <b>${c.career.war}</b> · 점수 ${c.career.score} · ${c.career.seasons}시즌 · ${rAge(c)}세 은퇴${c.career.hof ? ' · <b>명예의 전당</b>' : ''}</div>`}
      ${c.career.aw && c.career.aw.length ? `<div class="stamps sm">${c.career.aw.map(a => `<span class="stamp ${/MVP|우승|골든/.test(a) ? 'gold' : ''}">${esc(a)}</span>`).join('')}</div>` : ''}
      <h4 class="x-h4">모드 기록</h4>${cardRecords(c)}${c.filler ? '' : lifeHTML(c)}
      ${(() => { const L = myLineup(vault()), k = Object.keys(L).find(s => L[s].id === c.id); return k ? `<div class="small x-ok" style="margin-top:12px">✔ 내 라인업 ${esc(LU_KO[k])}</div>` : `<button class="btn small block" data-act="x-lu-set" data-v="${esc(c.id)}" style="margin-top:12px">내 라인업 ${esc(M.POS_KO[c.pos])}로 넣기</button>`; })()}
      ${window.Mgr && !c.filler ? `<button class="btn small block" data-act="m-card" data-v="${esc(c.id)}" style="margin-top:8px">🧢 이 선수를 감독으로 만들기</button>` : ''}
      <div class="row" style="gap:8px;margin-top:8px"><button class="btn small red" data-act="x-del" data-v="${esc(c.id)}" style="flex:1">보관함에서 삭제</button><button class="btn small" data-act="x-close-btn" style="flex:1">닫기</button></div>
      <div class="tiny muted" style="margin-top:6px">삭제해도 지난 경기·시즌 기록은 기록실에 남는다.</div>`);
  }
  // 개발용: 봇 커리어로 카드 만들기
  function devCard(pos) {
    const tw = pos === 'TW';
    const role = tw ? 'B' : (pos === 'SP' || pos === 'RP' || pos === 'CL') ? 'P' : 'B';
    const p0 = tw ? 'SS' : pos === 'DH' ? '1B' : pos === 'CL' ? 'RP' : pos;   // 원작엔 지명타자로 시작하는 선택지가 없어 1루수로 키운다
    let best = null, bestAny = null;
    const old = Sim.OPT.fast; Sim.OPT.fast = true;
    try {
      for (let k = 0; k < (tw ? 8 : 4); k++) {   // 여러 명 돌려, 고른 포지션으로 끝난 커리어 중 가장 좋은 것
        const seed = (Math.random() * 1e9) >>> 0;
        const cands = Sim.makeCandidates({ rng: { s: seed ^ 0x9e3779b9 } }, role, M.simPos(p0));
        const keys = Sim.mainKeys({ role });
        const pick = cands.slice().sort((a, b) => keys.reduce((s, q) => s + b.r[q], 0) - keys.reduce((s, q) => s + a.r[q], 0))[0];
        const D = GAME_DATA, rp = a => a[Math.floor(Math.random() * a.length)];
        const st = Sim.newGame(seed, { name: rp(D.surnames) + rp(D.given1) + rp(D.given2), num: 1 + seed % 99, role, pos: p0, r: pick.r, school: 'strong', avatar: seed % 99991, closer: pos === 'CL' });
        let g = 0;
        while (!st.done && g++ < 40) { Sim.playSeason(st); let g2 = 0; while (st.pending.length && g2++ < 20) { const it = st.pending[0]; let i = it.safe || 0; if (tw && it.id === 'twoway') i = 0; Sim.choose(st, Math.min(i, it.ch.length - 1)); } }
        if (!st.done) continue;
        const c = M.cardFromCareer(st, { color: G().TEAMCOLOR(st.final.mainTeam || st.me.team), team: st.final.mainTeamName });
        if (tw && !c.tw) continue;
        if (!bestAny || c.ovr > bestAny.ovr) bestAny = c;
        if ((tw || c.pos === pos) && (!best || c.ovr > best.ovr)) best = c;
      }
    } finally { Sim.OPT.fast = old; }
    // 커리어 도중 포지션을 옮겨 다른 자리로 끝났으면, 테스트 카드라 고른 포지션으로 맞춰 준다
    if (!best && bestAny && !tw) { best = bestAny; best.pos = pos; best.ovr = M.dispOvr(best.r, pos); }
    if (!best) { X.msg = tw ? '이도류 커리어가 나오지 않았다. 다시 눌러 보자.' : '커리어를 만들지 못했다'; return; }
    best.dev = true;
    const v = vault(); const r = M.vaultAdd(v, best);
    if (r.ok) { saveVault(v); X.msg = `테스트 카드: ${best.name} (${M.POS_KO[best.pos]}, 최고 OVR ${best.ovr}) 저장`; }
    else X.msg = r.why === 'full' ? `${M.POS_KO[best.pos]} 슬롯이 가득 찼다 (${best.name} OVR ${best.ovr}은 저장 안 함)` : '저장 실패';
  }

  // 시작 나이 고르기: 전성기 나이 ~ 5살 어리게 (기본 4살). 어릴수록 낮은 능력치로 시작해 전성기에 카드 능력치에 닿는다 (오래 쓰지만 초반엔 약하다)
  function ageRow(c, cur, act, id) {
    const pa = M.primeAgeOf(c), sel = cur || M.startAgeOf(c), opts = Array.from({ length: M.MB.age.young + 1 }, (_, i) => pa - M.MB.age.young + i);
    return `<div class="x-agerow"><div class="small"><b>시작 나이</b> <span class="tiny muted">전성기 ${pa}세${c.primeAge ? '' : ' (기록 없음 → 28세로)'} · 어리게 넣으면 1살에 능력치 −${M.MB.age.grow}에서 시작해 해마다 자란다</span></div>
      <div class="x-agebtns">${opts.map(a => `<button class="x-agebtn ${a === sel ? 'on' : ''}" data-act="${act}" data-v="${a}" ${id ? `data-id="${esc(id)}"` : ''}><b class="num">${a}세</b><span class="tiny">${a === pa ? '전성기' : `−${(pa - a) * M.MB.age.grow}`}</span></button>`).join('')}</div></div>`;
  }
  // ---------- 은퇴 화면: 보관함에 저장 ----------
  // 2026-12-16: 투수는 보관할 때 선발·불펜·마무리를 고른다 (기본은 커리어에서 뛴 보직). 고른 보직 기준으로 슬롯을 세고 OVR도 다시 잰다
  const PIT_ROLES = [['SP', '선발'], ['RP', '불펜'], ['CL', '마무리']];
  function vaultCardOf(st) {
    const card = M.cardFromCareer(st, G().cardData(st));
    if (!PIT_ROLES.some(x => x[0] === card.pos)) return card;
    const pick = X.pPick && X.pPick.id === card.id ? X.pPick.pos : null;
    if (pick && pick !== card.pos) { card.pos = pick; card.ovr = M.dispOvr(card.r, pick); }
    card.closer = card.pos === 'CL';
    return card;
  }
  function pitRolePick(card) {
    if (!PIT_ROLES.some(x => x[0] === card.pos)) return '';
    return `<div class="seg" style="margin-top:8px">${PIT_ROLES.map(([k, t]) => `<button class="${card.pos === k ? 'on' : ''}" data-act="x-ppos" data-v="${k}" data-id="${esc(card.id)}">${t}</button>`).join('')}</div>`;
  }
  function retirePanel(st) {
    if (!st || !st.final) return '';
    let card;
    try { card = vaultCardOf(st); } catch (e) { return ''; }
    const v = vault(), have = v.cards.find(c => c.id === card.id);
    if (have) return `<div class="panel reveal x-save"><b>🗂️ 보관함에 저장됨</b><div class="small muted">${esc(M.POS_KO[have.pos])} 슬롯 · 최고 OVR ${have.ovr}</div><button class="btn small" data-act="x-go" data-v="x-vault" style="margin-top:8px">보관함 보기</button></div>`;
    const chk = M.vaultCheck(v, card);
    return `<div class="panel reveal x-save"><div class="row" style="align-items:center;gap:10px"><div style="flex:1"><b>🗂️ 확장 모드 보관함</b><div class="small muted">${esc(M.POS_KO[card.pos])} 슬롯 ${chk.same.length}/${M.capOf(card.pos)} · 최고 OVR <b>${card.ovr}</b></div></div>
      <button class="btn small primary" data-act="x-save">보관함에 저장</button></div>${pitRolePick(card)}
      <div class="tiny muted" style="margin-top:6px">저장한 선수는 온라인 랭킹전 라인업과 리그모드에 넣을 수 있다. 원작 기록은 그대로 남는다.</div></div>`;
  }
  function saveFromRetire() {
    const st = G().App.st; if (!st || !st.final) return;
    const card = vaultCardOf(st);   // 70차: 시작 나이는 리그 라인업에 넣을 때 고른다 · 투수는 고른 보직으로
    const v = vault(), chk = M.vaultCheck(v, card);
    if (chk.ok) { M.vaultAdd(v, card); saveVault(v); G().render(); return; }
    if (chk.why === 'dup') { G().render(); return; }
    X.newCard = card; X.sel = null; fullSheet();
  }
  // ---------- 2026-12-07: 선수 복구 ----------
  // 서버 6000점 상한 때문에 순위에 못 올라갔던 5명만, 하루 동안(12/8 밤 12시까지) 야구카드에서 보관함에 저장할 수 있다
  //   그 선수를 은퇴시킨 기기(기록실 dugout_records에 같은 이름·점수·WAR)에서만 버튼이 보인다. 능력치는 카드 앞면(커리어 최고)
  const RESTORE = { until: Date.parse('2026-12-09T00:00:00+09:00'), from: Date.parse('2026-12-07T00:00:00+09:00'), list: [[8512, 245, 'early'], [6753, 166.5, 'early'], [6644, 230.4, 'std'], [6601, 195.8, 'late'], [6143, 177.7, 'late'], [4797, 133.6, 'early', Date.parse('2026-12-12T00:00:00+09:00')]] };
  // 2026-12-09: 김명빈(4797점) — 은퇴 때 보관함 저장을 못 한 유저 요청으로 전용 코드, 12/11 밤 12시까지
  const restoreUntil = e => (e && e[3]) || RESTORE.until;
  function restoreRec(name, score) {
    const e = RESTORE.list.find(x => x[0] === +score); if (!e || Date.now() >= restoreUntil(e)) return null;
    const r = (G().store.get('dugout_records', []) || []).find(x => x && x.name === name && x.score === e[0] && Math.abs(x.war - e[1]) < 0.11 && x.date >= RESTORE.from && x.card && Array.isArray(x.card.stats));
    return r ? { r, growth: e[2] } : null;
  }
  function restoreCard(R0) {
    const { r: rec, growth } = R0, d = rec.card, inner = D => { for (let v = 20; v < 99; v += 0.1) if (Sim.disp(v) >= D) return Math.round(v * 10) / 10; return 99; };
    const keyOf = {}; for (const k of Sim.ALL) keyOf[Sim.LABEL[k]] = k;
    const r = {}; for (const k of Sim.ALL) r[k] = 30;
    for (const x of d.stats) { if (keyOf[x[0]]) r[keyOf[x[0]]] = inner(x[1]); if (keyOf[x[2]]) r[keyOf[x[2]]] = inner(x[3]); }
    const pos = rec.pos === 'OF' ? 'CF' : rec.pos, pit = pos === 'SP' || pos === 'RP' || pos === 'CL', info = String(d.info || ''), ra = +(/(\d+)세 은퇴/.exec(info) || [])[1] || null;
    // 전성기 나이: WAR가 가장 높은 시즌 (은퇴 나이는 마지막 시즌 다음 나이)
    const best = (d.rows || []).slice().sort((a, b) => (+b[b.length - 1] || 0) - (+a[a.length - 1] || 0))[0], yr = best ? 2000 + +best[0] : null, pa = yr && ra && d.year ? ra - 1 - (d.year - yr) : null;
    return { id: 'restore' + rec.score, v: 1, name: rec.name, num: d.num, avatar: d.avatar || 1, color: d.color || '#3d4a5c', team: d.team || '', pos, role: pit ? 'P' : 'B', tw: !!rec.twoWay,
      bats: /양타/.test(info) ? 'S' : /좌타/.test(info) ? 'L' : 'R', throws: /좌투/.test(info) ? 'L' : 'R', closer: pos === 'CL', r, ovr: M.dispOvr(r, pos), oppOvr: null,
      primeAge: pa, primeYear: yr, primeSrc: 'restore', growth, aging: 'std',
      career: { war: Math.round(rec.war * 10) / 10, score: rec.score, hof: !!rec.hof, seasons: (d.rows || []).length, retireAge: ra, aw: (d.aw || []).slice(0, 8) }, savedAt: Date.now() };
  }
  const restoreHave = R0 => vault().cards.find(c => c.id === 'restore' + R0.r.score || (c.name === R0.r.name && c.career && c.career.score === R0.r.score));
  function restoreInner(R0) {
    const have = restoreHave(R0);
    return have ? `<div class="panel" style="text-align:center;margin:0"><b>🗂️ 보관함에 저장됨</b> <span class="small muted">${esc(M.POS_KO[have.pos])} · 최고 OVR ${have.ovr}</span></div>`
      : `<button class="btn red block" data-act="x-restore" data-v="${esc(R0.r.name)}" data-s="${R0.r.score}">♻️ 선수 복구 <span class="tiny">보관함에 저장</span></button>`;
  }
  // 야구카드 아래 (ui.js openCard): 대상이 아니면 빈 문자열
  // 기기 기록이 없는 유저(다른 브라우저 등)용: 운영자가 준 복구 코드 → 서버 야구카드로 복구. 게임에는 코드의 SHA-256 값만 있다
  const RESTORE_H = { 4797: '05d35e914793c73e0f9909f46dd9fe8417103575a17b1bb84e1b09a5a687f134', 8512: 'b5446c4910f3af7d738bd07bffb2edb5558ed57f14a49ceb6f2ff6d93051c46a', 6753: 'fcc134cfcb5ce2783def7967f70b12f3559042aefaa148c329d2e850c41398cc', 6644: 'a330fd9627a475f5247f4c75341129f0762678007878e9e24f424dab9bad8f7a', 6601: 'bea936bfd60079cb8facaa6cd414bdb77cb9210a5f1284e9c4e845c9e4bfe76b', 6143: 'd679e35e4cb7e7e95464f95ae963a7b009bab27db86d548abd7d832c10554811' };
  function restorePanel(name, score, row) {
    try {
      const R0 = restoreRec(name, score); if (R0) return `<div id="x-restore" style="margin-top:10px">${restoreInner(R0)}</div>`;
      const e = RESTORE.list.find(x => x[0] === +score);
      if (!e || Date.now() >= restoreUntil(e) || !row || Math.abs(row.war - e[1]) > 0.11) return '';
      X.restR = { r: { name, score: +score, pos: row.pos, war: +row.war, hof: row.hof, twoWay: row.two_way, card: row.card }, growth: e[2] };
      if (restoreHave(X.restR)) return `<div id="x-restore" style="margin-top:10px">${restoreInner(X.restR)}</div>`;
      return `<div id="x-restore" style="margin-top:10px"><div class="panel" style="margin:0"><div class="small" style="margin-bottom:6px"><b>♻️ 선수 복구</b> <span class="tiny muted">이 선수의 주인만 · 받은 복구 코드를 입력</span></div><div class="row" style="gap:8px"><input id="x-rest-code" class="input" maxlength="16" placeholder="복구 코드" autocomplete="off" autocapitalize="characters" style="flex:1;min-width:0;font-size:16px;padding:10px"><button class="btn small red" data-act="x-restore-code">복구</button></div><div id="x-rest-msg" class="x-err small"></div></div></div>`;
    } catch (e) { return ''; }
  }
  function restoreCode() {
    const R0 = X.restR, inp = document.getElementById('x-rest-code'); if (!R0 || !inp || Date.now() >= restoreUntil(RESTORE.list.find(x => x[0] === R0.r.score))) return;
    const say = t => { const m = document.getElementById('x-rest-msg'); if (m) m.textContent = t; }, code = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code) return say('복구 코드를 입력해 주세요.');
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(R0.r.score + '|' + code)).then(b => {
      if (Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('') !== RESTORE_H[R0.r.score]) return say('코드가 맞지 않습니다.');
      restoreSave(R0);
    }).catch(() => say('이 브라우저에서는 할 수 없습니다.'));
  }
  function restoreSave(R0) {
    if (restoreHave(R0)) return;
    const card = restoreCard(R0), v = vault(), chk = M.vaultCheck(v, card);
    if (!chk.ok) { if (chk.why === 'full') { X.newCard = card; X.sel = null; fullSheet(); } return; }
    M.vaultAdd(v, card);
    const box = document.getElementById('x-restore');
    if (saveVault(v) === false) { if (box) box.innerHTML = '<div class="panel x-err small" style="margin:0">기기 저장 공간이 부족해 저장하지 못했습니다.</div>'; return; }
    if (box) box.innerHTML = restoreInner(R0);
  }
  function restoreDo(name, score) { const R0 = restoreRec(name, score); if (R0) restoreSave(R0); }
  function fullSheet() {
    const card = X.newCard, same = vault().cards.filter(c => c.pos === card.pos);
    sheet(`<h3>${esc(M.POS_KO[card.pos])} 슬롯이 가득 찼다</h3><div class="small muted">기존 카드 한 장을 골라 삭제하면 새 선수를 저장한다. 취소하면 기존 카드는 그대로.</div>
      <h4 class="x-h4">새 선수</h4>${miniCard(card, { act: 'x-noop' })}
      <h4 class="x-h4">기존 카드 (삭제할 카드 선택)</h4><div class="x-vgrid col">${same.map(c => miniCard(c, { act: 'x-pickdel', sel: X.sel === c.id })).join('')}</div>
      <div class="row" style="gap:8px;margin-top:14px"><button class="btn small red" data-act="x-replace" style="flex:1.4" ${X.sel ? '' : 'disabled'}>${X.sel ? `${esc((same.find(c => c.id === X.sel) || {}).name)} 삭제하고 저장` : '삭제할 카드를 고르세요'}</button><button class="btn small" data-act="x-close-btn" style="flex:1">취소</button></div>`);
  }

  // ================================================================
  // 박스스코어
  // ================================================================
  function boxSheet(box, teamName, playerName, label, extra) {
    const inn = Math.max(9, box.inn);
    const cols = Array.from({ length: inn }, (_, i) => i + 1);
    const H = t => (box.b[t] || []).reduce((a, r) => a + r[4], 0), BB = t => (box.b[t] || []).reduce((a, r) => a + r[8], 0);
    const ER = (box.e || []);   // 팀 실책 [원정, 홈] (예전 박스스코어엔 없음)
    const lineRow = (t, i) => `<tr><td>${esc(teamName(t))}</td>${cols.map(c => `<td>${box.ln[i][c - 1] == null ? (c <= box.inn ? 'X' : '') : box.ln[i][c - 1]}</td>`).join('')}<td><b>${box.sc[i]}</b></td><td>${H(t)}</td><td>${ER[i] != null ? ER[i] : '-'}</td><td>${BB(t)}</td></tr>`;
    // 타자: 타수 · 득점 · 안타 · 타점 · 홈런 · 볼넷 · 삼진 · 도루 (포지션은 적지 않는다, 교체만 표시)
    const batT = t => `<div class="tbl-scroll"><table class="lg x-box"><tr><th></th><th class="nm">타자</th><th>타수</th><th>득점</th><th>안타</th><th>타점</th><th>홈런</th><th>볼넷</th><th>삼진</th><th>도루</th></tr>${(box.b[t] || []).map((r, i) => `<tr><td>${r[14] ? "" : (r[15] != null ? r[15] + 1 : i + 1)}</td><td class="nm">${r[14] ? "↳ " : ""}${esc(playerName(r[0]))}${r[14] === "PH" || r[14] === "PHF" ? ' <span class="tiny muted">대타</span>' : r[14] === "DEF" ? ' <span class="tiny muted">대수비</span>' : ''}</td><td>${r[3]}</td><td>${r[10]}</td><td>${r[4]}</td><td>${r[11]}</td><td>${r[7]}</td><td>${r[8]}</td><td>${r[9]}</td><td>${r[12] || 0}</td></tr>`).join('')}</table></div>`;
    // 투수: 이닝 · 피안타 · 실점 · 자책 · 4사구 · 삼진 · 피홈런, 이름 옆에 승·패·세이브·홀드
    const DEC = { W: '승', L: '패', S: '세이브', H: '홀드' };
    const pitT = t => `<div class="tbl-scroll"><table class="lg x-box"><tr><th class="nm">투수</th><th></th><th>이닝</th><th>투구</th><th>피안타</th><th>실점</th><th>자책</th><th>4사구</th><th>삼진</th><th>피홈런</th></tr>${(box.p[t] || []).map(r => `<tr><td class="nm">${esc(playerName(r[0]))}</td><td class="x-decc">${r[8] ? `<b class="x-dec ${r[8]}">${DEC[r[8]]}</b>` : ''}</td><td>${ipT({ outs: r[1] })}</td><td>${r[11] != null ? r[11] : '-'}</td><td>${r[3]}</td><td>${r[4]}</td><td>${r[10] != null ? r[10] : r[4]}</td><td>${r[5]}</td><td>${r[6]}</td><td>${r[7]}</td></tr>`).join('')}</table></div>`;
    const notes = (box.notes || []).map(n => `<div class="x-note">⚠ ${esc(teamName(n.t))}: ${esc(n.txt)}</div>`).join('');
    sheet(`<div class="row" style="align-items:center"><b>${esc(teamName(box.a))} ${box.sc[0]} : ${box.sc[1]} ${esc(teamName(box.h))}</b><span class="spacer"></span><span class="tiny muted">${box.win ? '' : '무승부 · '}${box.inn}회</span></div>
      <div class="tiny muted">${esc(label || box.id)}</div>
      <div class="tbl-scroll" style="margin-top:8px"><table class="lg x-line"><tr><th>팀</th>${cols.map(c => `<th>${c}</th>`).join('')}<th>R</th><th>H</th><th>E</th><th>B</th></tr>${lineRow(box.a, 0)}${lineRow(box.h, 1)}</table></div>
      ${notes ? `<div style="margin-top:8px">${notes}</div>` : ''}
      ${[box.a, box.h].map(t => `<h4 class="x-h4">${esc(teamName(t))}</h4>${batT(t)}${pitT(t)}`).join('')}
      ${extra || ''}
      <button class="btn small block" data-act="x-close-btn" style="margin-top:12px">닫기</button>`);
  }

  // ================================================================
  // 리그모드
  // ================================================================
  function lgTeamName(lg, id) {
    if (id === M.OPP) { const O = lg.on || {}; return O.ser ? O.ser.snap.club.name : O.last ? O.last.name : '상대 구단'; }   // 온라인 상대 유저 구단
    if (id === lg.my && lg.club && lg.club.name) return lg.club.name;   // 내 구단: 구단 수정으로 바꾼 이름 (예전 저장의 팀 줄 이름은 만들 때 이름)
    const t = lg.teams.find(x => x.id === id); return t ? t.name : id;
  }
  const luSet = lg => { const lu = lg && lg.lineup; return new Set(lu ? [].concat(lu.bat.map(x => x.id), lu.sp, [lu.CL, lu.CL2], lu.SU || [], lu.MR || [], lu.BP || [], lu.BN || []).filter(Boolean) : []); };   // 라인업 칸에 든 선수 (후보 포함, 남는 불펜 LR은 제외)
  function lgName(lg, id) { const p = M.lgPlayer(lg, id); return p ? p.name + (luSet(lg).has(id) ? ' ★' : '') : id; }
  function viewLeagueCreate() {
    const c = X.create || (X.create = { slot: 'HH', name: '', emblem: '🦅', color: null });
    const team = GAME_DATA.teams.find(t => t.id === c.slot);
    return `${topbar(MODE[X.mode].title + ' · 구단 만들기', '')}${msgBox()}
      <div class="panel"><h3>1. 이어받을 구단 슬롯</h3><div class="small muted">홈구장·일정을 이어받고 이름과 엠블럼을 내 구단으로 바꾼다. 원래 그 구단 선수가 포지션마다 한 명씩(선발 5 · 불펜 5 · 마무리 1) 이름만 조금 바뀌어 남는다. 보관함 선수는 라인업에 넣을 때 나이를 골라 투입한다.</div>
        <div class="x-teamgrid">${GAME_DATA.teams.map(t => `<button class="x-team ${c.slot === t.id ? 'on' : ''}" data-act="x-cr" data-k="slot" data-v="${t.id}" style="--team:${t.color}">${esc(t.name)}</button>`).join('')}</div></div>
      <div class="panel"><h3>2. 구단 이름</h3><input id="x-club-name" class="x-input" maxlength="12" placeholder="${esc(team.name)} 자리의 새 이름 (12자까지)" value="${esc(c.name)}"></div>
      <div class="panel"><h3>3. 로고</h3><div class="x-emb">${EMBLEMS.concat(EMB_MORE).map(e => `<button class="${c.emblem === e ? 'on' : ''}" data-act="x-cr" data-k="emblem" data-v="${e}">${e}</button>`).join('')}</div>
        <div class="row" style="gap:6px;margin-top:8px"><input id="x-cr-emb" class="x-input" style="flex:1" maxlength="4" placeholder="원하는 이모지 직접 입력"><button class="btn small" data-act="x-cr-emb">적용</button></div></div>
      <div class="panel"><h3>4. 👕 유니폼</h3><div class="small muted">관전 경기장에서 우리 선수들이 입는다 — 홈 경기와 원정 경기 유니폼을 따로 고른다</div>${uniPicker(c.uni || {}, team.color, 'x-cr-uni')}</div>
      <div class="panel small muted">${X.mode === 'ol' ? `온라인 리그전은 <b>모든 유저가 같은 결과를 보는 리그</b>다. 시즌은 이틀: 시즌 시작(첫날 9시)에 라인업이 등록돼 있으면 자동 참가해 팀 OVR이 비슷한 6팀씩 묶이고(모자라면 컴퓨터 구단), 20분마다 한 경기씩 알아서 진행된다 (팀당 45경기). 둘째 날 9시부터 4위까지 포스트시즌 (준플레이오프 → 플레이오프 → 한국시리즈). 1군 명단 등록은 하루 ${M.REG_MAX}번, 같은 선수들 안에서 타순·주전/후보·선발 바꾸기는 자유 — 다음 경기 시작 전에 바꾸면 그 경기부터. 보관함 카드는 온라인에서 ${M.MB.age.lives}번까지 쓸 수 있다. ` : X.mode === 'on' ? `랭킹전 시즌은 매달 1일부터 ${M.MB.online.seasonDays}일씩이다 (달 끝에 하루 남으면 마지막 시즌 6일, 모자라면 짧은 시즌). 갱신할 때마다 점수가 비슷한 유저 구단과 3연전을 관전으로 치르고, 이긴 만큼 점수가 올라 시즌 랭킹에 오른다. 갱신(새 상대와 3연전)은 하루 ${M.MB.online.free}번. 경기는 <b>확정한 라인업</b>으로만 뛰고, 확정은 하루 ${M.regMax({ on: 1 })}번. 보관함 카드는 <b>갱신 1번에 1살</b>씩 먹고(시즌 동안 15년), 시즌이 바뀌면 처음 넣은 나이로 돌아온다. 은퇴하면 하루 쉬고 다시 넣을 수 있다 (횟수 제한 없음). 새 카드 투입은 하루 ${M.MB.online.actMax}장. ` : '다른 9팀은 컴퓨터 구단이다. '}첫해 영입 인원 제한·연봉 한도 없음. 보관함 선수(${vault().cards.length}명)는 만든 뒤 '라인업' 탭에서 자유롭게 넣는다.</div>
      <button class="btn go block" data-act="x-lg-create" style="margin-top:14px">${esc(c.emblem)} 구단 창단</button>`;
  }
  // ---------- 원작 커리어 모드 화면 그대로 쓰기 (순위표·기록실·구단 기록·시상·포스트시즌·로딩) ----------
  // 원작 화면 함수는 st(커리어 상태)에서 구단 이름(st.lg.teams)과 내 구단(st.me.team)만 쓴다
  const fakeSt = (teams, my) => ({ lg: { teams: teams.map(t => ({ id: t.id, name: t.name })) }, me: { team: my }, L: {} });
  function leagueTabHTML(st, sum, title, psN, extra, noRec) {
    const g = G(), App = g.App;
    const L = { standings: sum.standings, post: { seeds: sum.standings.slice(0, psN).map(s => s.id) }, stats: sum.stats, teams: sum.standings };
    const S = sum.stats, kind = App.recKind || 'bat', sortKey = kind === 'bat' ? (App.recBat || 'OPS') : (App.recPit || 'ERA');
    const recs = `<div class="seg" style="margin-bottom:8px">${[['bat', '타자'], ['pit', '투수']].map(([k, t]) => `<button class="${kind === k ? 'on' : ''}" data-act="reckind" data-v="${k}">${t} 기록실</button>`).join('')}</div>${g.recTable(st, S, kind, S[kind], sortKey, { qualify: true, limit: 20, rank: true, team: true, act: 'recsort' })}`;
    const teamPanel = App.lgTeam && sum.standings.some(t => t.id === App.lgTeam) ? g.teamRoster(st, L, App.lgTeam) : '';
    return `<div class="panel"><h3>${esc(title)} 순위</h3>${g.standingsHTML(st, L, {})}<div class="tiny muted" style="margin-top:4px">구단을 누르면 소속 선수 기록이 열린다</div>${extra || ''}</div>
      ${teamPanel}
      ${noRec ? '' : `<div class="panel"><h3>기록실 TOP 20</h3>${recs}</div>`}
      ${sum.awards ? `<div class="panel"><h3>시상</h3>${g.awardsHTML(st, sum.awards)}</div>` : ''}`;
  }
  // 포스트시즌 (원작 viewPost와 같은 모양). rv = { i: 공개 중인 라운드, shown: 공개한 경기 수 }
  function psHTML(P, tn, myId, rv, boxAct) {
    const seed = id => P.seeds.indexOf(id) + 1;
    const tag = id => id ? `<span class="${id === myId ? 'my-team' : ''}">${esc(tn(id))}</span> <span class="tiny muted">${seed(id) || ''}위</span>` : '앞 시리즈 승자';
    return P.rounds.map((r, i) => {
      const live = rv && rv.i === i, ahead = rv && rv.i < i;
      if ((!r.games.length && !r.winner) || ahead) return `<div class="ps-round wait"><div class="ps-name">${esc(r.name)}</div><div class="small muted">${tag(r.hi)} vs ${ahead ? '앞 시리즈 승자' : tag(r.lo)}</div></div>`;
      const shown = live ? rv.shown : r.games.length;
      let a = r.adv || 0, b = 0;
      const games = r.games.slice(0, shown).map((g, gi) => {
        if (g.win === r.hi) a++; else if (g.win === r.lo) b++;
        const hiR = g.h === r.hi ? g.sc[1] : g.sc[0], loR = g.h === r.hi ? g.sc[0] : g.sc[1];
        return `<div class="game ${live && gi === shown - 1 ? 'new' : ''}" data-act="${boxAct}" data-v="${esc(g.id)}"><span class="tiny muted">${gi + 1}차전${g.win ? '' : ' (무)'}</span><span class="${g.win === r.hi ? 'w' : ''}">${esc(tn(r.hi))} ${hiR}</span><span class="muted">:</span><span class="${g.win === r.lo ? 'w' : ''}">${loR} ${esc(tn(r.lo))}</span></div>`;
      }).join('');
      const done = r.winner && !(live && shown < r.games.length);
      const mine = r.hi === myId || r.lo === myId;
      return `<div class="ps-round ${done ? 'done' : 'cur'} ${mine ? 'mine' : ''}">
        <div class="ps-name">${esc(r.name)}</div><div class="small">${tag(r.hi)} vs ${tag(r.lo)}</div>
        <div class="ps-score num">${a} - ${b}${r.adv ? ' <span class="tiny muted">(어드밴티지 포함)</span>' : ''}</div>
        ${games ? `<div class="games">${games}</div>` : ''}
        ${done ? `<div class="ps-res"><b>${esc(tn(r.winner))}</b> 시리즈 승리 (${Math.max(a, b)}-${Math.min(a, b)})${r.winner === myId ? (i === P.rounds.length - 1 ? ' · 우승!' : ' · 다음 라운드로!') : mine ? ' · 우리 팀의 가을은 여기까지' : ''}</div>` : ''}</div>`;
    }).join('');
  }
  // 경기를 한 경기씩 공개 (원작 psPlay처럼 0.65초 간격). chain이면 다음 라운드까지 이어서
  function reveal(mode, P, from, chain) {
    X.rvMode = mode; X.rv = { i: from, shown: 0 };
    G().render();
    const step = () => {
      const rv = X.rv; if (!rv) return;
      const r = P.rounds[rv.i];
      if (rv.shown < r.games.length) { rv.shown++; G().render(); setTimeout(step, 650); return; }
      if (chain && rv.i < P.rounds.length - 1) { rv.i++; rv.shown = 0; G().render(); setTimeout(step, 700); return; }
      setTimeout(() => { X.rv = null; G().render(); }, 600);
    };
    setTimeout(step, 450);
  }
  // 로딩 화면 (원작 viewLoading과 같은 모양). 계산은 먼저 끝내고 화면만 보여 준다
  function runLoading(o, work, after) {
    busy(work);
    const App = G().App, back = App.view;
    X.loading = { year: o.year, sub: o.sub, msgs: o.msgs, p: 0 };
    App.view = 'x-loading'; G().render(); window.scrollTo(0, 0);
    const dur = 800, t0 = performance.now();   // 2026-12-23 (사용자 요청): 로딩은 1초쯤
    const tick = () => {
      if (App.view !== 'x-loading') return;
      const L = X.loading; L.p = Math.min(1, (performance.now() - t0) / dur);
      const bar = document.querySelector('.ld-bar span'), msg = document.querySelector('.ld-msg');
      if (bar) bar.style.width = Math.round(L.p * 100) + '%';
      if (msg) msg.textContent = L.msgs[Math.min(L.msgs.length - 1, Math.floor(L.p * L.msgs.length))] + '…';
      if (L.p >= 1) { setTimeout(() => { if (App.view !== 'x-loading') return; App.view = back; X.loading = null; G().render(); window.scrollTo(0, 0); if (after) after(); }, 250); return; }
      setTimeout(tick, 33);
    };
    setTimeout(tick, 33);
  }
  function viewLoadingX() {
    const L = X.loading; if (!L) return viewOnline();
    const i = Math.min(L.msgs.length - 1, Math.floor(L.p * L.msgs.length));
    return `<div class="loading-screen"><div class="ld-year num">${esc(L.year)}</div><div class="ld-sub">${esc(L.sub)}</div><div class="ld-ball" aria-hidden="true"></div>
      <div class="ld-bar"><span style="width:${Math.round(L.p * 100)}%"></span></div><div class="ld-msg">${esc(L.msgs[i])}…</div></div>`;
  }
  const LD_SEASON = ['스프링캠프 출발', '시범경기 점검', '개막전', '전반기 일정 소화 중', '올스타 브레이크', '후반기 순위 싸움', '정규시즌 최종전'];
  function champBanner(title, name, mine, line) {
    return `<div class="panel reveal champ-banner ${mine ? 'mine' : ''}"><div class="tiny muted">${esc(title)}</div><div class="champ-name">${esc(name)}</div>${mine ? '<div class="small">우리가 해냈다! 우승 반지를 낀다.</div>' : line ? `<div class="small">우리 팀: ${esc(line)}</div>` : ''}</div>`;
  }
  function myPostLine(P, my) {
    if (!P || P.seeds.indexOf(my) < 0) return '포스트시즌 진출 실패';
    let last = null; for (const r of P.rounds) if (r.hi === my || r.lo === my) last = r;
    return last ? (last.winner === my ? '우승' : `${last.name} 탈락`) : '';
  }
  function postLines(P, tn) {
    return P ? P.rounds.filter(r => r.winner).map(r => { const w = M.seriesWins(r); return `${esc(r.name)}: <b>${esc(tn(r.winner))}</b> ${Math.max(w[0], w[1])}-${Math.min(w[0], w[1])} <span class="muted">vs ${esc(tn(r.winner === r.hi ? r.lo : r.hi))}</span>`; }).join('<br>') : '';
  }

  // ================================================================
  // 리그모드 화면
  // ================================================================
  function lgFake(lg) { return fakeSt(lg.teams, lg.my); }
  function viewLeague() {
    const lg = league();
    if (!lg) return viewLeagueCreate();
    M.signCards(lg, vault());
    const cur = lg.cur, stand = M.leagueStandings(lg), me = stand.find(s => s.id === lg.my);
    if (X.mode === 'ol') return viewSharedLeague(lg);
    const phaseTxt = cur.phase === 'reg' ? `다음 경기 ${M.dateTxt(lg.year, cur.day)}` : cur.phase === 'regDone' ? '정규시즌 종료' : cur.phase === 'post' ? '포스트시즌' : '시즌 종료';
    if (!['prog', 'lineup', 'league', 'cards', 'hist'].includes(X.tab)) X.tab = 'prog';
    return `${topbar(MODE[X.mode].title, '')}${msgBox()}
      <div class="row" style="justify-content:flex-end;margin:0 0 6px"><button class="btn small" data-act="x-lg-reset">🔄 리그 초기화</button></div>
      <div class="panel x-club" style="--team:${esc(lg.club.color)}"><span class="x-emb-big">${esc(lg.club.emblem)}</span><div style="flex:1"><b>${esc(lg.club.name)}</b><div class="tiny">${lg.year} 시즌 (${cur.season}시즌째) · ${phaseTxt}</div></div>
        <button class="btn small ghost x-club-uni" data-act="x-uni-open" title="유니폼">${uniSw(lg.club.uni, "home", lg.club.color)}${uniSw(lg.club.uni, "away", lg.club.color)}</button><div class="x-club-rec"><b class="num">${me.w}-${me.l}${me.t ? '-' + me.t : ''}</b><span class="tiny">${me.w + me.l + me.t ? me.rank + '위' : '개막 전'}</span></div></div>
      ${tabs('tab', [['prog', '진행'], ['lineup', '라인업'], ['league', '리그'], ['cards', '내 선수'], ['hist', '지난 시즌']])}
      ${X.tab === 'prog' ? lgProg(lg) : X.tab === 'lineup' ? lgLineupTab(lg) : X.tab === 'league' ? lgLeagueTab(lg) : X.tab === 'cards' ? lgCards(lg) : lgHist(lg)}
      `;
  }
  // 온라인 리그전 (함께 쓰는 리그): 진행·순위는 서버 리그로, 라인업·내 선수는 내 구단 그대로
  function viewSharedLeague(lg) {
    if (!['prog', 'lineup', 'league', 'cards', 'hist'].includes(X.tab)) X.tab = 'prog';
    const L = SL.lg, my = L && M.slTeamOf(L, onId().uid), me = my && M.slSummary(L).standings.find(s => s.id === my);
    const U = lg.club.uni || UNI_DEF;
    return `${topbar(MODE[X.mode].title, '')}${msgBox()}
      <div class="row" style="justify-content:flex-end;margin:0 0 6px"><button class="btn small" data-act="x-lg-reset">🔄 구단 초기화</button></div>
      <div class="panel x-club" style="--team:${esc(lg.club.color)}"><span class="x-emb-big">${esc(lg.club.emblem)}</span><div style="flex:1"><b>${esc(lg.club.name)}</b><div class="tiny">${L ? `${mdTxt(L.sl.season)} 시즌 · 리그 ${L.sl.lid}` : '함께 쓰는 리그 (6팀)'}</div></div>
        <button class="btn small ghost x-club-uni" data-act="x-uni-open" title="유니폼">${uniSw(lg.club.uni, "home", lg.club.color)}${uniSw(lg.club.uni, "away", lg.club.color)}</button><div class="x-club-rec"><b class="num">${me ? `${me.wins}-${me.losses}${me.ties ? '-' + me.ties : ''}` : '-'}</b><span class="tiny">${me && me.wins + me.losses + me.ties ? me.rank + '위' : '개막 전'}</span></div></div>
      ${tabs('tab', [['prog', '리그'], ['lineup', '라인업'], ['league', '기록실'], ['cards', '내 선수'], ['hist', '명예의 전당']])}
      ${X.tab === 'prog' ? slProg(lg) : X.tab === 'lineup' ? lgLineupTab(lg) : X.tab === 'league' ? slRecTab() : X.tab === 'cards' ? lgCards(lg) : olHofHTML(lg)}`;
  }
  // 팀 기록표 (2026-12-23 사용자 요청): 리그모드 · 인생모드 KBO 메뉴. 머리글을 누르면 그 기록 순으로
  function teamTable(lg, me) {
    const f3 = x => x.toFixed(3).replace(/^0/, ''), C = [['rank', '순위', x => x, 1], ['pct', '승률', f3], ['gb', '경기차', x => x ? x.toFixed(1) : '-', 1], ['avg', '타율', f3], ['ops', 'OPS', f3], ['era', '평균자책', x => x.toFixed(2), 1], ['R', '득점'], ['RA', '실점', null, 1], ['H', '안타'], ['HR', '홈런'], ['RBI', '타점'], ['SB', '도루'], ['BB', '사사구'], ['K', '삼진', null, 1]];
    const L = M.teamStats(lg), c = C.find(x => x[0] === G().App.recTm) || C[0], none = !L.some(x => x.g); L.sort((a, b) => (c[3] ? a[c[0]] - b[c[0]] : b[c[0]] - a[c[0]]) || a.rank - b.rank);
    return `<div class="panel"><h3>${lg.year} 팀 기록</h3><div class="tbl-scroll"><table class="lg rec click x-tms"><tr><th>구단</th>${C.map(x => `<th class="${x === c ? 'sort' : ''}" data-act="tmsort" data-v="${x[0]}">${x[1]}</th>`).join('')}</tr>${L.map(t => `<tr class="${t.id === me ? 'me' : ''}" data-act="lgteam" data-v="${t.id}"><td>${esc(t.name)}</td>${C.map(x => `<td class="${x === c ? 'sort' : ''}">${none && x[0] !== 'rank' ? '-' : x[2] ? x[2](t[x[0]]) : t[x[0]]}</td>`).join('')}</tr>`).join('')}</table></div>
      <div class="tiny muted" style="margin-top:4px">머리글을 누르면 그 기록으로 정렬 · 구단을 누르면 구단 정보 · 옆으로 밀면 더 보인다</div></div>`;
  }
  function lgLeagueTab(lg) {
    if (lg.G) {   // 2026-12-26 (사용자 요청): 타자 순위 · 투수 순위를 팀 순위 옆 단추로 (인생모드처럼)
      const v = ['tm', 'bat', 'pit'].indexOf(X.lgv) >= 0 ? X.lgv : 'st', sg = `<div class="seg l-lseg">${[['st', '팀 순위'], ['bat', '타자 순위'], ['pit', '투수 순위'], ['tm', '팀 기록']].map(([k, t]) => `<button class="${v === k ? 'on' : ''}" data-act="x-lgv" data-v="${k}">${t}</button>`).join('')}</div>`;
      return sg + (v === 'tm' ? teamTable(lg, lg.G.out ? null : lg.my) : v === 'st' ? lgLeagueTab0(lg) : lgRecTab(lg, v));
    }
    return lgLeagueTab0(lg);
  }
  function lgRecTab(lg, kind) {
    const g = G(), App = g.App, S = M.leagueSummary(lg, false).stats; App.recKind = kind;
    return `<div class="panel"><h3>${lg.year} ${kind === 'bat' ? '타자' : '투수'} 순위 TOP 20</h3><div class="tiny muted" style="margin-bottom:6px">맨 윗줄을 누르면 그 기록 순서로 바뀐다</div>${g.recTable(lgFake(lg), S, kind, S[kind], kind === 'bat' ? App.recBat || 'OPS' : App.recPit || 'ERA', { qualify: true, limit: 20, rank: true, team: true, act: 'recsort' })}</div>`;
  }
  function lgLeagueTab0(lg) {
    const sum = M.leagueSummary(lg, false);
    if (lg.cur.awards) sum.awards = lg.cur.awards;
    const pl = lg.cur.phase === 'done' ? postLines(lg.cur.post, id => lgTeamName(lg, id)) : '';
    return leagueTabHTML(lgFake(lg), sum, `${lg.year} ${MODE[X.mode].title}`, 5, pl ? `<div class="small" style="margin-top:10px">${pl}</div>` : '', !!lg.G);
  }
  // 경기 날짜 표시: 정규시즌은 달력 날짜, 포스트시즌은 시리즈 이름 + 날짜
  const PS_KEY = { WC: 0, SPO: 1, PO: 2, KS: 3 }, PS_NAME = { WC: '와일드카드', SPO: '준PO', PO: 'PO', KS: '한국시리즈' };
  function gameLabel(lg, b) {
    if (!b.post) return M.dateTxt(lg.year, b.day);
    const m = /-(WC|SPO|PO|KS)(\d+)$/.exec(b.id); if (!m) return '포스트시즌';
    return `${M.postDate(lg.year, lg.cur.sched.length, PS_KEY[m[1]], +m[2] - 1)} ${PS_NAME[m[1]]} ${m[2]}차전`;
  }
  function myGameRow(lg, id) {
    const b = lg.cur.myBox[id]; if (!b) return '';
    const home = b.h === lg.my, opp = home ? b.a : b.h, my = home ? b.sc[1] : b.sc[0], ot = home ? b.sc[0] : b.sc[1];
    const res = b.win == null ? '무' : b.win === lg.my ? '승' : '패';
    const tag = gameLabel(lg, b);
    return `<button class="x-game ${res === '승' ? 'w' : res === '패' ? 'l' : ''}" data-act="x-lg-box" data-v="${esc(id)}"><span class="tiny muted">${esc(tag)}</span><span>${home ? 'vs' : '@'} ${esc(lgTeamName(lg, opp))}</span><b class="num">${my}:${ot}</b><span class="x-res">${res}</span></button>`;
  }
  // ---------- 일정 달력: 내 구단 경기 (지난 경기는 결과, 앞으로는 상대·홈/원정) ----------
  function calHTML(lg) {
    const cur = lg.cur, y = lg.year, my = lg.my, tn = id => lgTeamName(lg, id);
    const games = {};   // 'm-d' → { d, opp, home, res }
    let first = null, last = null;
    cur.sched.forEach((day, d) => {
      const g = day.find(([a, h]) => a === my || h === my); if (!g) return;
      const dt = M.gameDate(y, d), key = dt.m + '-' + dt.d, id = `L${cur.season}-D${d + 1}-${g[0]}-${g[1]}`, sc = cur.done[id];
      const home = g[1] === my, res = sc ? { me: home ? sc[1] : sc[0], op: home ? sc[0] : sc[1], id } : null;
      games[key] = { d, opp: home ? g[0] : g[1], home, res };
      if (first == null) first = dt.m; last = dt.m;
    });
    const nextM = M.gameDate(y, Math.min(cur.day, cur.sched.length - 1)).m;
    const mm = Math.max(first, Math.min(last, X.calM && X.calM.y === y ? X.calM.m : nextM));
    const start = new Date(Date.UTC(y, mm - 1, 1)), days = new Date(Date.UTC(y, mm, 0)).getUTCDate(), pad = start.getUTCDay();
    const cells = [];
    for (let i = 0; i < pad; i++) cells.push('<div class="x-cal-c empty"></div>');
    for (let dd = 1; dd <= days; dd++) {
      const g = games[mm + '-' + dd], isNext = g && g.d === cur.day;
      if (!g) { cells.push(`<div class="x-cal-c"><span class="x-cal-n">${dd}</span></div>`); continue; }
      const r = g.res, wl = r ? (r.me > r.op ? 'w' : r.me < r.op ? 'l' : 't') : '';
      const inner = `<span class="x-cal-n">${dd}</span><span class="x-cal-o">${g.home ? '' : '@'}${esc(tn(g.opp).slice(0, 4))}</span>${r ? `<span class="x-cal-r ${wl}">${wl === 'w' ? '승' : wl === 'l' ? '패' : '무'} ${r.me}:${r.op}</span>` : `<span class="x-cal-h">${g.home ? '홈' : '원정'}</span>`}`;
      cells.push(r && cur.myBox[r.id] ? `<button class="x-cal-c game ${wl}" data-act="x-lg-box" data-v="${esc(r.id)}">${inner}</button>` : `<div class="x-cal-c game ${isNext ? 'next' : ''} ${g.home ? 'home' : ''}">${inner}</div>`);
    }
    const nav = (dv, on) => `<button class="btn small" data-act="x-cal" data-v="${dv}" ${on ? '' : 'disabled'}>${dv < 0 ? '◀' : '▶'}</button>`;
    return `<div class="panel"><div class="row" style="align-items:center;margin-bottom:8px">${nav(-1, mm > first)}<b style="flex:1;text-align:center">${y}년 ${mm}월 일정</b>${nav(1, mm < last)}</div>
      <div class="x-cal">${['일', '월', '화', '수', '목', '금', '토'].map(w => `<div class="x-cal-w">${w}</div>`).join('')}${cells.join('')}</div>
      <div class="tiny muted" style="margin-top:6px">@ = 원정 · 파란 칸 = 다음 경기 · 지난 경기는 누르면 박스스코어</div></div>`;
  }
  // 소식: 경기마다 쌓이는 뉴스 (최근 날짜부터, 날짜별로 묶어서). 경기 결과는 누르면 박스스코어
  const NEWS_IC = { game: '⚾', streak: '🔥', hr: '💥', hit: '🏏', sb: '👟', pit: '🎯', inj: '🚑', retire: '👋', mile: '🎉', fut: '🌱', legend: '🏅' };
  function newsHTML(lg) {
    const cur = lg.cur, my = lg.my, all = cur.news || [], pr = n => n.k === 'game' ? 0 : n.k === 'streak' ? 1 : n.t === my ? 2 : 3;
    const N = all.slice(-60).map((n, i) => [n, i]).sort((a, b) => (b[0].post ? 1e4 : 0) + b[0].d - (a[0].post ? 1e4 : 0) - a[0].d || pr(a[0]) - pr(b[0]) || a[1] - b[1]).map(x => x[0]);   // 최근 날짜부터, 같은 날은 내 경기 결과 → 내 소식 → 다른 구단
    if (!N.length) return `<div class="panel"><h3>소식</h3><div class="small muted">아직 소식이 없다. 경기를 치르면 기록·부상 소식이 쌓인다.</div></div>`;
    let lastD = null, h = '';
    for (const n of N) {
      if (n.d !== lastD) { lastD = n.d; h += `<div class="x-news-d">${n.post ? '포스트시즌' : n.d < 0 ? '비시즌' : M.dateTxt(lg.year, n.d)}</div>`; }
      const cls = `x-news ${n.t === my ? 'me' : ''} ${n.k}${n.k === 'game' ? (n.w > 0 ? ' w' : n.w < 0 ? ' l' : '') : ''}`;
      const inner = `<span class="x-news-ic">${NEWS_IC[n.k] || '•'}</span><span>${esc(n.txt)}</span>`;
      h += n.k === 'game' && n.id && cur.myBox[n.id] ? `<button class="${cls}" data-act="x-lg-box" data-v="${esc(n.id)}">${inner}<span class="tiny muted">박스 ›</span></button>` : `<div class="${cls}">${inner}</div>`;
    }
    return `<div class="panel"><h3>소식</h3><div class="x-news-list">${h}</div></div>`;
  }
  function lgProg(lg) {
    const cur = lg.cur, st = lgFake(lg), tn = id => lgTeamName(lg, id);
    const errs = lineupErrs(lg);
    const recentP = newsHTML(lg);
    if (X.mode === 'ol' && lg.olSeason !== lg.season) return `<div class="panel"><div class="small">🔎 이번 시즌 상대 구단을 찾는 중… <span class="tiny muted">팀 OVR이 비슷한 유저 리그전 구단 9팀 (모자라면 컴퓨터 구단)</span></div></div>`;
    if (!cur.goal && cur.phase !== 'done') M.mgrGoal(lg);   // 예전 리그: 이번 시즌 목표를 지금 정한다
    const mgrP = regBar(lg) + (X.mode === 'ol' ? olOppsHTML(lg) : '') + mgrHTML(lg);
    const signNote = lg.mode !== 'online' ? `<div class="x-sign-note">📋 <b>라인업 등록은 시즌 시작 전에 해야 한다.</b> 보관함 선수 영입도 개막 전(1·2월)과 시즌이 끝난 뒤 겨울에만 된다. 개막하면 시즌이 끝날 때까지 새 선수를 들일 수 없다.</div>` : '';
    // 75차: 개막 전 비시즌 1월 · 2월
    if (M.inPre(lg)) {
      const jan = cur.pre === 0, dis = !jan && errs.length ? 'disabled' : '';
      const offB = cur.off ? `<button class="btn small block" data-act="x-off" style="margin-bottom:8px">🗓️ 오프시즌 변화 다시 보기 (성장·노쇠·은퇴)</button>` : '';
      const step = (t, on, done) => `<span class="x-pre-step ${on ? 'on' : done ? 'done' : ''}">${t}</span>`;
      return `${mgrP}<div class="panel">${offB}<div class="res-head"><h2>${lg.year}</h2><span class="muted">${jan ? '1월' : '2월'} · 비시즌</span></div>
        <div class="x-pre-steps">${step('1월', jan, !jan)}<i>›</i>${step('2월', !jan, false)}<i>›</i>${step('3·4월 개막', false, false)}</div>
        <div class="small" style="margin:8px 0">${jan ? '❄️ 겨울 이적시장 — 보관함 선수를 합류시키고 라인업을 정리하자.' : '🌴 스프링캠프 — 개막 라인업을 확정하자. 2월이 지나면 개막이다.'}</div>
        ${signNote}
        <button class="btn go block" data-act="x-lg-pre" ${dis} style="margin-top:10px">${jan ? '2월로 ▶' : '3·4월 개막 ▶'}</button>
        ${!jan && errs.length ? fixBox(errs) : ''}</div>${recentP}`;
    }
    if (cur.phase === 'reg') {
      const m = M.monthOf(cur.day, lg.year), nx = M.nextOpp(lg), sl = M.seriesLeft(lg) || 1;
      let mg = 0; while (cur.day + mg < cur.sched.length && M.monthOf(cur.day + mg, lg.year) === m) mg++;
      const g0 = M.gameDate(lg.year, cur.day), vs = nx ? `${nx.home ? 'vs' : '@'} ${esc(tn(nx.opp))}` : '';
      const dis = errs.length ? 'disabled' : '';
      // 진행 버튼 셋: 같은 모양 (큰 글씨 = 얼마나, 작은 글씨 = 무엇을)
      const pb = (act, title, sub) => `<button class="btn x-prog-btn" data-act="${act}" ${dis}><b>${title}</b><span>${sub}</span></button>`;
      const offB = cur.off && cur.day < 6 ? `<button class="btn small block" data-act="x-off" style="margin-bottom:8px">🗓️ 오프시즌 변화 다시 보기 (성장·노쇠·은퇴)</button>` : '';
      return `${mgrP}<div class="panel">${offB}<button class="btn go block x-watch-btn" data-act="x-watch-start" ${dis}>📺 다음 경기 관전 <span class="tiny">${g0.m}/${g0.d}(${g0.w}) ${vs}</span></button><div class="x-prog" style="margin-top:6px">${pb("x-lg-game", "한 경기", `${g0.m}/${g0.d}(${g0.w}) ${vs}`)}${pb('x-lg-series', '시리즈', `${sl}경기 · ${vs}`)}${pb('x-lg-month', '한 달', `${M.MONTHS[m]} · ${mg}경기`)}</div>
        ${errs.length ? fixBox(errs) : `<div class="tiny muted" style="margin-top:6px">다음 경기 ${M.dateTxt(lg.year, cur.day)}${nx ? ` · ${nx.home ? '홈' : '원정'} vs ${esc(tn(nx.opp))} (이번 시리즈 ${sl}경기 남음)` : ''}</div>`}
        ${cur.day === 0 && signNote ? `<div style="margin-top:8px">${signNote.replace('개막 전(1·2월)과', '첫 경기 전과')}</div>` : ''}</div>
        ${calHTML(lg)}${recentP}`;
    }
    if (cur.phase === 'regDone') {
      const sum = M.leagueSummary(lg, false), mine = sum.standings.find(s => s.id === lg.my), inPS = mine.rank <= 5;
      return `<div class="panel reveal"><div class="res-head"><h2>${lg.year}</h2><span class="muted">정규시즌 종료 · ${M.MB.league.games}경기</span></div></div>
        <div class="panel reveal"><h3>최종 순위</h3>${G().standingsHTML(st, { standings: sum.standings, post: { seeds: sum.standings.slice(0, 5).map(s => s.id) } }, {})}
          <div class="small" style="margin-top:10px">${inPS ? `<b>${esc(mine.name)}</b>, ${mine.rank}위로 가을야구 진출!` : `${esc(Sim.josa(mine.name, "은", "는"))} ${mine.rank}위. 올해 가을야구는 TV로 본다.`}</div></div>
        <div class="panel">${inPS ? `<button class="btn go block" data-act="x-lg-post">가을야구 시작 ▶</button><div class="tiny muted" style="margin-top:6px">다른 팀끼리 붙는 시리즈는 결과만 바로 나온다. 우리 경기는 관전하거나 시뮬로.</div>` : `<button class="btn go block" data-act="x-lg-postall">포스트시즌 결과 보기 ▶</button>`}</div>${recentP}`;
    }
    const P = cur.post;
    // 포스트시즌: 내 구단이 없는 시리즈는 결과만 (바로 진행), 내 시리즈는 한 경기씩 — 관전 또는 시뮬
    if (cur.phase === 'post' && M.postSkipOthers(lg)) saveLeague();
    const ps = `<div class="panel">${psHTML(P, tn, lg.my, null, 'x-lg-box')}</div>`;
    if (cur.phase === 'post') {
      const n = M.postNext(lg), r = n ? n.r : P.rounds[P.idx], w = M.seriesWins(r), dis = errs.length ? 'disabled' : '';
      const meHi = r.hi === lg.my, myW = meHi ? w[0] : w[1], opW = meHi ? w[1] : w[0], need = r.need[meHi ? 0 : 1];
      const pb = (act, title, sub) => `<button class="btn x-prog-btn" data-act="${act}" ${dis}><b>${title}</b><span>${sub}</span></button>`;
      return `<div class="panel x-ps-now"><div class="tiny muted">${esc(r.name)} · ${r.key === 'WC' && meHi ? '1승 안고 시작 · ' : ''}${need}승 하면 다음 라운드</div>
          <div class="x-ps-score"><span>${esc(tn(lg.my))}</span><b class="num">${myW} : ${opW}</b><span>${esc(tn(meHi ? r.lo : r.hi))}</span></div>
          ${n ? `<button class="btn go block x-watch-btn" data-act="x-watch-start" ${dis}>📺 ${n.gi}차전 관전 <span class="tiny">${n.h === lg.my ? '홈' : '원정'}</span></button>
          <div class="x-prog" style="margin-top:6px">${pb('x-ps-game', '한 경기', `${n.gi}차전 시뮬`)}${pb('x-ps-series', '시리즈', '끝까지 시뮬')}${pb('x-lg-postall', '가을야구', '끝까지 시뮬')}</div>` : ''}
          ${errs.length ? fixBox(errs) : ''}</div>${ps}${recentP}`;
    }
    const aw = cur.awards ? `<div class="panel"><h3>${lg.year} 시상</h3>${G().awardsHTML(st, cur.awards)}</div>` : '';
    if (M.mgrDone(lg)) return mgrRetireHTML(lg) + champBanner(`${lg.year} 한국시리즈 우승`, tn(cur.champion), cur.champion === lg.my, myPostLine(P, lg.my)) + reportHTML(lg) + aw + ps;   // 20시즌: 감독 은퇴
    return `${champBanner(`${lg.year} 한국시리즈 우승`, tn(cur.champion), cur.champion === lg.my, myPostLine(P, lg.my))}${mgrP}${reportHTML(lg)}${aw}${ps}
      <div class="panel"><button class="btn go block" data-act="x-lg-next">다음 시즌 시작 (같은 라인업) ▶</button></div>${recentP}`;
  }
  // ---------- 라인업 편집 ----------
  // 경기 전에 라인업을 고쳐야 할 때 (부상 선수 · 규칙 위반): 이유 + 라인업으로 가는 버튼
  const fixBox = errs => `<div class="x-err small x-fixbox" style="margin-top:6px"><b>경기 전에 라인업을 고쳐야 한다</b><br>${errs.map(esc).join('<br>')}<button class="btn small go block" data-act="x-tab" data-k="tab" data-v="lineup" style="margin-top:6px">라인업 고치러 가기 ›</button></div>`;
  function lineupErrs(lg, draft) { if (lg.regLu && !draft) return [];   // 온라인: 경기는 등록한 라인업으로 (다친 선수는 경기 때 자동 교체) — 고친 라인업 검사는 등록할 때
    const pool = M.myPool(lg); return M.myHurt(lg).map(h => h.nat ? `✈️ 국가대표로 빠진 ${h.name} 선수를 라인업에서 빼야 한다${h.at ? ` — ${h.at}` : ''}` : `🚑 부상 선수 ${h.name} (${h.left}경기 결장)을 라인업에서 빼야 한다${h.at ? ` — ${h.at}` : ''}`).concat(M.hasEmpty(lg.lineup) ? [] : M.checkLineup(lg.lineup, Object.fromEntries(pool.map(p => [p.id, p])))).concat(M.myLineupFit(lg)); }   // 빈 칸은 오류가 아니다 (경기 때 생성 선수로)
  // ---------- 온라인 라인업 등록 (랭킹전·리그전): 경기와 다른 유저가 만나는 내 팀은 등록한 라인업. 하루 3번 ----------
  function regBar(lg, full) {
    if (!lg.regLu) return '';
    const left = M.regLeft(lg, M.onDayKey()), first = lg.reg && lg.reg.first, same = M.regSame(lg);
    if (same) return full ? `<div class="panel small x-reg ok">✅ 지금 라인업이 등록돼 있다 — 경기는 이 라인업으로 뛴다 <span class="tiny muted">· 오늘 남은 등록 ${left}/${M.regMax(lg)}</span></div>` : '';
    const errs = lineupErrs(lg, true), can = left > 0 && !errs.length;
    if (X.mode === 'ol' && M.regSameSet(lg)) return '';   // 같은 선수들 안에서 바꾼 건 바로 적용된다 (olAfter)
    if (X.mode === 'ol') return `<div class="panel x-reg"><div class="small"><b>✏️ 1군 명단이 바뀌었다</b> — 등록해야 경기에 반영된다. 명단(라인업 칸에 든 선수들)이 바뀌는 등록은 하루 ${M.regMax(lg)}번, 같은 선수들 안에서 타순·주전/후보·선발 바꾸기는 자유 (다음 경기 시작 전에 바꾸면 그 경기부터).</div>
      ${errs.length ? `<div class="x-err small" style="margin-top:6px">${errs.map(esc).join('<br>')}</div>` : ''}
      <div class="row" style="gap:6px;margin-top:8px"><button class="btn go small" data-act="x-reg" ${can ? '' : 'disabled'}>📌 명단 등록 <span class="tiny">${first ? '첫 등록 무료' : `오늘 ${left}/${M.regMax(lg)}번 남음`}</span></button><button class="btn small ghost" data-act="x-reg-undo">↩ 등록한 대로 되돌리기</button></div></div>`;
    return `<div class="panel x-reg"><div class="small"><b>✏️ 바꾼 라인업은 아직 확정 전</b> — 경기는 확정한 라인업으로 뛴다. 다른 유저가 만나는 내 팀도 확정한 라인업.</div>
      ${errs.length ? `<div class="x-err small" style="margin-top:6px">${errs.map(esc).join('<br>')}</div>` : ''}
      <div class="row" style="gap:6px;margin-top:8px"><button class="btn go small" data-act="x-reg" ${can ? "" : "disabled"}>📌 라인업 확정 <span class="tiny">${first ? "첫 확정 무료" : `오늘 ${left}/${M.regMax(lg)}번 남음`}</span></button><button class="btn small ghost" data-act="x-reg-undo">↩ 확정한 라인업으로 되돌리기</button></div>
      ${left ? "" : `<div class="tiny muted" style="margin-top:6px">오늘 확정 ${M.regMax(lg)}번을 다 썼다. 한국 시간 자정이 지나면 다시 ${M.regMax(lg)}번.</div>`}</div>`;
  }
  // 랭킹전 라인업 탭 맨 위: 라인업 확정 버튼 + 오늘 남은 횟수 + 설명 (늘 보인다)
  function onRegTop(lg) {
    if (!lg.regLu) return '';
    const day = M.onDayKey(), left = M.regLeft(lg, day), max = M.regMax(lg), first = lg.reg && lg.reg.first, same = M.regSame(lg);
    const errs = same ? [] : lineupErrs(lg, true), can = !same && (left > 0 || first) && !errs.length;
    const pips = Array.from({ length: max }, (_, i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('');
    const state = same ? `<b>✅ 확정된 라인업</b> — 경기도, 다른 유저가 만나는 내 팀도 이 라인업`
      : `<b>✏️ 바꾼 라인업은 아직 확정 전</b> — 확정을 눌러야 경기에 반영된다`;
    const btnTxt = same ? '✅ 확정됨' : first ? '📌 라인업 확정 <span class="tiny">첫 확정 무료</span>' : left ? '📌 라인업 확정' : '오늘 확정 다 씀';
    return `<div class="panel x-regtop ${same ? 'ok' : 'dirty'}">
      <div class="x-regtop-row"><button class="btn ${same ? '' : 'red'} x-regtop-btn" data-act="x-reg" ${can ? '' : 'disabled'}>${btnTxt}</button>
        <div class="x-regtop-cnt"><span class="tiny muted">오늘 남은 확정</span><b class="num">${left}/${max}</b><span class="x-pips">${pips}</span></div></div>
      <div class="small" style="margin-top:8px">${state}</div>
      ${errs.length ? `<div class="x-err small" style="margin-top:6px">${errs.map(esc).join('<br>')}</div>` : ''}
      ${same ? '' : `<button class="btn small ghost" data-act="x-reg-undo" style="margin-top:6px">↩ 확정한 라인업으로 되돌리기</button>`}
      <div class="tiny muted" style="margin-top:6px">라인업(타순·수비 위치·선발·불펜·후보)을 바꾼 뒤 위 버튼을 눌러 확정한다. 확정은 하루 ${max}번이고, 한국 시간 자정이 지나면 다시 ${max}번 생긴다. 랭킹전 경기와 다른 유저가 붙는 내 팀은 마지막으로 확정한 라인업이다. 확정하기 전에는 몇 번을 바꿔도 횟수가 줄지 않는다.</div></div>`;
  }
  function regDo(lg) {
    if (!lg.regLu || lineupErrs(lg, true).length) return;
    const free = X.mode === 'ol' && M.regSameSet(lg);   // 리그전: 같은 선수들 안에서 바꾼 건 횟수 안 씀
    if (!M.regSet(lg, M.onDayKey(), free)) { X.msg = X.mode === "on" ? `오늘 라인업 확정 ${M.regMax(lg)}번을 다 썼다` : `오늘 1군 명단 등록 ${M.regMax(lg)}번을 다 썼다`; return; }
    X.msg = X.mode === "on" ? `📌 라인업을 확정했다 — 다음 경기부터 이 라인업 (오늘 남은 확정 ${M.regLeft(lg, M.onDayKey())}/${M.regMax(lg)})` : `📌 라인업을 등록했다 — 다음 경기부터 이 라인업 (오늘 남은 등록 ${M.regLeft(lg, M.onDayKey())}/${M.regMax(lg)})`;
    if (X.mode === 'on') { saveOn(lg); onSync(lg); }
    else { saveOl(lg); olUpload(lg).then(() => { SL.at = 0; olAfter(); onRerenderAny(); }); }
  }
  // ---------- 편성 화면용: 능력치 한 줄 · 선수 카드 ----------
  const SHORT = k => Sim.LABEL[k].slice(0, 2);
  // slot을 주면 그 자리에서 뛸 때의 능력치(포지션 불일치 감점 반영). 깎인 값은 ▼로 표시
  function abilLine(p, pitch, slot) {
    if (!p) return '';
    const keys = pitch ? Sim.PIT : Sim.BAT, r = slot ? M.effR(p, slot) : p.r;
    return `<div class="x-abil">${keys.map(k => { const v = Sim.disp(r[k]), down = r[k] < p.r[k]; return `<span class="${down ? 'dn' : v >= 80 ? 'hi' : v < 55 ? 'lo' : ''}">${SHORT(k)}<b class="num">${v}</b>${down ? '▼' : ''}</span>`; }).join('')}</div>`;
  }
  const slotOvr = (p, slot) => M.dispOvr(M.effR(p, slot), slot);
  // 포지션 불일치 감점 설명 (없으면 '')
  function penTxt(p, slot) {
    const pen = M.offPenalty(p, slot); if (!pen) return '';
    const L = { def: '수비', arm: '어깨', con: '컨택', pow: '파워', eye: '선구안', sta: '체력' };
    const parts = []; const seen = {};
    for (const k in pen) { const d = Sim.disp(p.r[k]) - Sim.disp(Math.max(20, p.r[k] + pen[k])); if (!d) continue; const lab = /con|pow|eye/.test(k) ? '타격' : L[k]; if (seen[lab]) continue; seen[lab] = 1; parts.push(`${lab} −${d}`); }
    return `${slot === 'SP' ? '불펜투수라 선발로 쓰면' : M.famOf(p, slot) ? `아직 익숙하지 않아(익숙함 ${Math.round(M.famOf(p, slot))})` : '본 포지션이 아니라'} 능력치가 떨어진다 (${parts.join(' · ')})`;
  }
  const infoBtn = (m, id, slot) => id ? `<button class="x-info" data-act="x-pinfo" data-m="${m}" data-v="${esc(id)}" data-s="${slot}" title="선수 카드">카드</button>` : '';
  // p: 경기용 선수(리그 로스터·보관함 카드), slot: 지금 맡은 자리, stat: 이 모드 이번 시즌 기록
  // ---------- 야구카드 (원작 카드 앞면과 같은 모양) ----------
  //   o: { name, num, color, av, ovr, ovrLbl, sub, emblem, r, keys, opp, oppLbl, hof, foot }
  const gradeOf = ovr => ovr >= 88 ? 'legend' : ovr >= 80 ? 'gold' : ovr >= 70 ? 'silver' : 'bronze';
  function cardFace(o) {
    const g = o.hof ? 'hof' : gradeOf(o.ovr), gl = o.hof ? 'HALL OF FAME' : { bronze: 'BRONZE', silver: 'SILVER', gold: 'GOLD', legend: 'LEGEND' }[g];
    const bg = G().cardBg ? G().cardBg(o.color || '#3d4a5c') : (o.color || '#3d4a5c');
    const bars2 = (keys, cls) => G().barsHTML ? G().barsHTML(o.r, keys, cls) : bars(o.r, keys);
    return `<div class="card-wrap x-cardwrap"><div class="bcard ${o.hof ? 'is-hof' : ''}"><div class="face front ${g}"><div class="face-in">
        <div class="card-top" style="--team:${bg}">
          <div class="card-emblem">${esc(o.emblem || '⚾')}</div>
          <div class="card-ovr"><b class="num">${o.ovr}</b><span>${esc(o.ovrLbl || 'OVR')}</span></div>
          <canvas class="x-av" width="16" height="16" data-av="${o.av}" data-color="${esc(o.color || '#3d4a5c')}"></canvas>
          <div class="card-grade">${gl}</div>
        </div>
        <div class="card-name">${o.num ? `<span class="no num">${o.num}</span>` : ''}<h2>${esc(o.name)}</h2></div>
        <div class="card-sub">${esc(o.sub || '')}</div>
        ${bars2(o.keys)}
        ${o.opp ? `<div class="card-sub tiny" style="padding-top:6px">${esc(o.oppLbl || '')}</div>${bars2(o.opp, 'opp')}` : ''}
        <div class="card-foot"><span>${esc(o.foot || '')}</span><span></span></div>
      </div></div></div></div>`;
  }
  // 73차: 카드 보기에 이 모드(리그·온라인) 역대 시즌 기록 — 연도별 한 줄 + 통산 (진행 중 시즌 포함)
  function lgHistHTML(lg, id) {
    const R = (lg.cardRec && lg.cardRec[id]) || { seasons: [] }, s = lg.cur && lg.cur.stats[id];
    const done = lg.cur.phase === 'done' && R.seasons.some(x => x.season === lg.cur.season);
    const rows = R.seasons.map(x => ({ year: x.year, on: x.on, lw: x.lw, b: x.b, p: x.p, champ: x.champ, titles: x.titles || [] }));
    if (s && !done) rows.push({ year: lg.cur.year, b: s.b, p: s.p, now: true, titles: [] });
    const tb = {}, tp = {}; for (const r of rows) { if (r.b) addTo(tb, r.b); if (r.p) addTo(tp, r.p); }
    for (const r of rows) if (r.b && r.b.PA) r.wrc = Sim.wRCp(r.b, lwOf(lg, r));   // 2026-12-15: wRC+
    const ln = (b, pp, w) => [b && b.PA ? batLine(b) + (w != null ? ` · wRC+ ${w}` : '') : '', pp && pp.outs ? pitLine(pp) : ''].filter(Boolean).join(' / ');
    const C = lg.clubRec && lg.clubRec.car[id], old = !R.seasons.length && C && C.to < lg.cur.year;   // 연도별 기록이 없던 예전 시즌 (원래 구단 선수): 구단 기록실 합계로
    const lines = rows.map(r => `<div><b>${seasonLbl(lg, r)}</b>${r.now ? ' <span class="tiny muted">진행</span>' : ''}${r.champ ? ' 🏆' : ''} ${ln(r.b, r.p, r.wrc) || '<span class="muted">출전 없음</span>'}${r.titles.length ? ` <span class="tiny">🏅${esc(r.titles.join(' · '))}</span>` : ''}</div>`).join('');
    const tot = rows.length > 1 ? `<div class="x-tot" style="margin-top:4px"><b>통산</b> ${ln(tb, tp, Sim.wRCsum(rows.filter(r => r.b).map(r => ({ PA: r.b.PA, wrc: r.wrc })))) || '-'}</div>` : '';
    const oldTxt = old ? `<div class="tiny muted" style="margin-top:4px">${C.from}~${C.to} 합계 (연도별 기록 없음): ${ln(C.b, C.p) || '-'}</div>` : '';
    return `<h4 class="x-h4">${MODE[X.mode].title} 역대 기록</h4><div class="small">${lines || '<span class="muted">아직 이 모드에서 뛴 기록이 없다.</span>'}${tot}${oldTxt}</div>`;
  }
  function playerSheet(p, slot, stat, note) {
    const vc = p.card ? vault().cards.find(c => c.id === p.card) : null;
    const pitch = M.isPitcher(p) && (/^SP|^MR$|^CL$|^RP$|^SU/.test(slot) || !M.isBatter(p));
    const main = pitch ? Sim.PIT : Sim.BAT, opp = pitch ? Sim.BAT : Sim.PIT;
    const at = slot && slot !== '-' ? slot : p.pos;
    const ovrAt = slotOvr(p, at), own = vc ? vc.ovr : M.dispOvr(p.r, p.pos), pt = penTxt(p, at);
    const a = avOf(p), posTxt = `${M.isCloser(p) ? '마무리' : M.POS_KO[p.pos] || p.pos}${p.role === 'TW' ? ' · 이도류' : ''}${p.aq ? ' · 아시아쿼터' : p.foreign ? ' · 외국인' : ''}${p.filler ? ' · 생성 선수 (모든 능력치 65)' : vc ? ' · 보관함 선수' : p.user ? ' · 유저 선수' : ''}`;
    sheet(`${cardFace({ name: p.name, num: p.num, color: a.color, av: a.av, ovr: own, ovrLbl: vc && !p.filler ? '최고 OVR' : 'OVR', sub: posTxt, emblem: X.mode && league() ? league().club.emblem : '⚾', r: p.r, keys: main, opp: p.role === 'TW' ? opp : null, oppLbl: pitch ? '타격' : '투구', hof: vc && vc.career && vc.career.hof, foot: '' })}
      ${slot && at !== p.pos && ovrAt !== own ? `<div class="tiny muted" style="margin-top:6px">${esc(M.POS_KO[slot] || slot)} 자리 기준 OVR <b>${ovrAt}</b></div>` : ''}
      ${pt ? `<div class="tiny x-warn" style="margin:4px 0 0">${esc(pt)}</div>` : ''}
      ${note ? `<div class="tiny muted" style="margin-top:4px">${note}</div>` : ''}
      ${X.mode && league() && league().G && window.Mgr && Mgr.recent ? Mgr.recent(league(), p.id, 'x-h4') : ''}
      ${X.mode && league() ? lgHistHTML(league(), p.id) : stat ? `<h4 class="x-h4">이번 시즌</h4><div class="small">${[batLine(stat.b), pitLine(stat.p)].filter(Boolean).join('<br>') || '출전 기록 없음'}</div>` : ''}
      ${vc && !p.filler ? `<h4 class="x-h4">원작</h4><div class="small">통산 WAR <b>${vc.career.war}</b> · ${vc.career.seasons}시즌${vc.career.hof ? ' · <b>명예의 전당</b>' : ''}</div>${vc.career.aw && vc.career.aw.length ? `<div class="stamps sm">${vc.career.aw.map(a => `<span class="stamp ${/MVP|우승|골든/.test(a) ? 'gold' : ''}">${esc(a)}</span>`).join('')}</div>` : ''}` : ''}
      <button class="btn small block" data-act="x-close-btn" style="margin-top:14px">닫기</button>`);
  }
  // ---------- 선택 창 (드롭다운 대신: 앱 안 브라우저에서 드롭다운 목록이 안 열려서) ----------
  const pickBtn = (x, attrs, html, cls) => `<button class="x-sel x-pickbtn ${cls || ''}" data-act="x-pk" data-x="${x}" ${attrs}><span class="x-pk-t">${html}</span><span class="x-caret">▾</span></button>`;
  // items: [{ v, html, sel, note, head }] — head가 있으면 그 앞에 구분 제목
  // keep: 순서를 그대로 둔다 (지금 멤버 → 그 밖). dis: 누를 수 없는 줄
  function pickSheet(title, items, sub, keep) {
    if (!keep) items = items.filter(it => it.sel).concat(items.filter(it => !it.sel));   // 지금 고른 선수를 맨 위에
    sheet(`<h3>${esc(title)}</h3>${sub ? `<div class="small muted" style="margin-bottom:8px">${sub}</div>` : ''}
      <div class="x-pk-list">${items.map(it => `${it.head ? `<div class="x-pk-head tiny">${esc(it.head)}</div>` : ''}<${it.dis ? 'div' : 'button'} class="x-pk-item ${it.sel ? 'sel' : ''} ${it.ghost ? 'ghost' : ''} ${it.dis ? 'dis' : ''}" ${it.dis ? '' : `data-act="x-pk-do" data-v="${esc(it.v)}"`}>${it.html}${it.note ? `<div class="tiny x-warn" style="margin:2px 0 0">${it.note}</div>` : ''}</${it.dis ? 'div' : 'button'}>`).join('')}</div>
      <button class="btn small block" data-act="x-close-btn" style="margin-top:12px">닫기</button>`);
  }
  // 선택 창 한 줄: 초상화 · 이름(포지션) · 능력치 · 맨 오른쪽 OVR
  const avOf = p => { const vc = p && p.card ? vault().cards.find(c => c.id === p.card) : null; return { av: vc ? (+vc.avatar || 1) : (M._t.hash(p.id) % 99991) + 1, color: vc ? vc.color : (X.mode && league() ? league().club.color : '#3d4a5c') }; };
  //   posLabel: 포지션 대신 보여줄 글자 (예: '1선발', '불펜2', '후보3')
  function candHtml(p, slot, pitch, tag, noCond, posLabel) {   // noCond: 보관함처럼 체력이 없는 곳
    const own = p.ovr || M.dispOvr(p.r, p.pos), at = slotOvr(p, slot), a = avOf(p);
    return `<div class="x-cand"><canvas class="x-av" width="16" height="16" data-av="${a.av}" data-color="${esc(a.color)}" style="width:38px;height:38px"></canvas>
      <div class="x-cand-mid"><div><b>${X.luIds && X.luIds.has(p.id) ? '★' : ''}${esc(p.name)}</b>${hurtLeft(p) ? ` <b class="x-warn">🚑 부상 ${hurtLeft(p)}경기</b>` : ''} ${posLabel ? `<span class="chip">${esc(posLabel)}</span>` : `<span class="tiny muted">${esc(M.isCloser(p) ? '마무리' : M.POS_KO[p.pos] || p.pos)}${p.role === 'TW' ? ' · 이도류' : ''}</span>`}${tag ? `<span class="tiny muted"> · ${tag}</span>` : ''}${pitch && !noCond ? condTag(p) : ''}</div>${abilLine(p, pitch, slot)}</div>
      <span class="x-pk-ovr"><b class="num">${at}</b>${at !== own ? `<i>본래 ${own}</i>` : ''}</span></div>`;
  }
  const tagOf = p => p.fresh ? '보관함 · 새로 투입' : X.mode && league() && M.inFarm(league(), p.id) ? '2군 · 고르면 1군으로' : p.filler ? '생성 선수' : p.card ? '보관함' : p.own ? '원래 구단 선수' : p.user ? '유저 선수' : '';
  function openPick(el) {
    const x = el.dataset.x, i = el.dataset.i, k = el.dataset.k;
    X.pk = { x, i, k };
    if (/^lg-/.test(x)) {
      const lg = league(), lu = lg.lineup, pool = M.myPool(lg).concat((lg.farm || []).map(id => M.lgPlayer(lg, id)).filter(Boolean)).filter(p => !(lg.G && M.isHurt(lg, p.id, M.nowDay(lg)))); X.luIds = luSet(lg);   // 71차: 내 선수(1군·2군)에 등록된 선수만 (보관함에서 바로 넣기는 없앰 — [내 선수]에서 1군에 합류시킨 뒤). 2군 선수는 고르면 1군으로 올라온다
      // 제 포지션 선수만 고를 수 있다 (지명타자는 타자 누구나). 다른 칸에 있던 선수와 맞바꿀 때 그 칸 규칙도 지켜야 한다
      const byOvr = slot => (a, b) => (!!a.filler - !!b.filler) || slotOvr(b, slot) - slotOvr(a, slot);   // 보관함 선수 먼저, 생성 선수(빈 칸)는 아래에 연하게
    if (x === 'lg-bp') {
        const slot = lu.bat[+i].slot, cur = lu.bat[+i].id, curP = M.lgPlayer(lg, cur);
        const list = pool.filter(p => M.fitsSlot(p, slot) && (lg.G || (() => { const j = lu.bat.findIndex((b, q) => q !== +i && b.id === p.id); return j < 0 || !curP || M.fitsSlot(curP, lu.bat[j].slot); })())).sort(byOvr(slot));   // 리그모드: 맞바꿀 수 없는 자리는 후보가 채운다 (2026-12-24)
        return pickSheet(`${+i + 1}번 타자 · ${M.POS_KO[slot]}`, list.map(p => {
          const j = lu.bat.findIndex((b, q) => q !== +i && b.id === p.id);
          return { v: p.id, sel: p.id === cur, ghost: p.filler, html: candHtml(p, slot, false, tagOf(p)), note: j >= 0 ? (!curP || M.fitsSlot(curP, lu.bat[j].slot) ? `지금 ${j + 1}번 타자 — 고르면 자리를 맞바꾼다` : `지금 ${j + 1}번 ${M.POS_KO[lu.bat[j].slot]} — 고르면 그 자리는 다른 선수가 채운다`) : '' };
        }), slot === 'DH' ? '지명타자는 어느 포지션 타자든 고를 수 있다 · ★ 지금 라인업에 든 선수' : `${M.POS_KO[slot]}만 고를 수 있다${lg.G ? ' (포지션 훈련을 한 선수도)' : ''} · ★ 지금 라인업에 든 선수`);
      }
      // 후보·불펜·선발·마무리 선택 창: 위에는 지금 그 무리(후보 1~5, 불펜 1~5, 1~5선발)에 든 선수를 차례대로, 그 아래는 라인업에 없는 선수 OVR 순
      if (x === 'lg-bn') {   // 후보: 타순에 없는 타자 누구나 (다른 후보 칸에 있던 선수면 맞바꾼다)
        const BN = lu.BN || [], cur = BN[+i], bat = new Set(lu.bat.map(b => b.id)), inBN = new Set(BN.filter(Boolean));
        const members = BN.map((id, j) => ({ id, j })).filter(m => m.id && pool.some(p => p.id === m.id));
        const rest = pool.filter(p => M.isBatter(p) && !bat.has(p.id) && !inBN.has(p.id)).sort((a, b) => (!!a.filler - !!b.filler) || slotOvr(b, 'DH') - slotOvr(a, 'DH'));
        const items = members.map(m => { const p = M.lgPlayer(lg, m.id); return { v: p.id, sel: m.j === +i, ghost: p.filler, html: candHtml(p, p.pos, false, tagOf(p), false, `후보${m.j + 1}`), note: m.j !== +i ? '고르면 두 후보 칸을 맞바꾼다' : '' }; })
          .concat(rest.map((p, n) => Object.assign({ v: p.id, ghost: p.filler, html: candHtml(p, p.pos, false, tagOf(p)) }, n === 0 ? { head: '교체' } : {})));
        return pickSheet(`후보 ${+i + 1}`, items, `타순에 없는 타자 중에서 ${M.bnN(lg)}명까지 · 경기에 나갈 수 있는 후보`, true);
      }
      if (x === 'lg-pb') {   // 2026-12-23: 후보 투수 8명 — 선발·불펜·마무리 칸에 없는 투수 누구나
        const LR = lu.LR || [], cur = LR[+i], used = new Set(pkeys(lg).map(kk => pkGet(lu, kk)).filter(Boolean)), rest = pool.filter(p => M.isPitcher(p) && p.role !== 'TW' && !used.has(p.id) && LR.indexOf(p.id) < 0).sort(byOvr('RP'));
        const items = LR.map((id, j) => ({ p: pool.find(p => p.id === id), j })).filter(m => m.p).map(m => ({ v: m.p.id, sel: m.p.id === cur, ghost: m.p.filler, html: candHtml(m.p, m.p.pos === 'SP' ? 'SP' : 'RP', true, tagOf(m.p), false, `후보${m.j + 1}`), note: m.j !== +i ? '고르면 두 후보 칸을 맞바꾼다' : '' }))
          .concat(rest.map((p, n) => Object.assign({ v: p.id, ghost: p.filler, html: candHtml(p, p.pos === 'SP' ? 'SP' : 'RP', true, tagOf(p)) }, n === 0 ? { head: '교체' } : {})));
        return pickSheet(`후보 투수 ${+i + 1}`, items, `라인업에 없는 투수 중에서 ${M.PB_N}명까지 · 불펜이 지친 날 대신 나온다`, true);
      }
      if (x === 'lg-pp') {
        const isCL = /^CL/.test(k), bpK = isBp(k), slot = /^sp/.test(k) ? 'SP' : isCL ? 'CL' : 'RP', ko = slot === 'SP' ? '선발투수' : isCL ? '마무리' : '불펜투수', at = slot === 'SP' ? 'SP' : 'RP';
        const get = kk => pkGet(lu, kk), label = pkLabel, keys = pkeys(lg);
        const grpKeys = slot === 'SP' ? ['sp0', 'sp1', 'sp2', 'sp3', 'sp4'] : isCL ? ['CL'] : bpKeys(lg).filter(kk => kk !== 'CL');
        const used = new Set(keys.map(get).filter(Boolean)), rot = M.canReorderRot(lg), nx = 'sp' + M.nextSp(lg);
        const members = grpKeys.filter(kk => get(kk)).map(kk => ({ kk, p: M.lgPlayer(lg, get(kk)) })).filter(m => m.p);
        const rest = pool.filter(p => M.fitsSlot(p, slot) && !used.has(p.id)).sort(byOvr(at));
        const rots = bpK ? lu.sp.slice(0, 5).map((id, i) => ({ p: id && lu.BP.indexOf(id) < 0 ? M.lgPlayer(lg, id) : null, i })).filter(x => x.p && M.fitsSlot(x.p, 'RP')) : [];   // 선발 로테이션 투수도 불펜에 함께
        const items = members.map(m => {
          const me = m.kk === k, lockRot = slot === 'SP' && !me && !rot;   // 선발끼리 순서 바꾸기는 1선발 차례에만
          return { v: m.p.id, sel: me, dis: lockRot, ghost: m.p.filler, html: candHtml(m.p, at, true, tagOf(m.p) + (m.kk === nx && slot === 'SP' ? ' · ▶ 다음 선발' : ''), false, label(m.kk)),
            note: me ? '' : lockRot ? '선발 순서는 로테이션 한 바퀴가 끝나 1선발이 나올 차례에만 바꿀 수 있다' : `고르면 ${label(m.kk)}와 자리를 맞바꾼다` };
        }).concat(rest.map((p, n) => Object.assign({ v: p.id, ghost: p.filler, html: candHtml(p, at, true, tagOf(p)) }, n === 0 ? { head: '교체' } : {})), rots.map((x, n) => Object.assign({ v: x.p.id, html: candHtml(x.p, at, true, '', false, `${x.i + 1}선발`), note: '선발과 불펜을 겸한다. 불펜에서 많이 던지면 선발 차례를 건너뛴다' }, n === 0 ? { head: '선발 로테이션' } : {})));
        return pickSheet(label(k), items, `${ko}만 고를 수 있다 · ★ 지금 라인업에 든 선수`, true);
      }
    }
  }
  // 70차: 보관함 카드 첫 투입 — 시작 나이 고르기 (20~30세). 한 번 넣으면 은퇴하기 전에는 못 바꾼다
  function agePickSheet(pid) {
    const c = vault().cards.find(x => 'v:' + x.id === pid); if (!c) return;
    if (X.mode === 'on') {   // 2026-12-15: 랭킹전은 나이 없이 전성기 능력치로 바로 투입
      sheet(`<h3>${esc(c.name)} · 투입</h3>
        <div class="small muted" style="margin-bottom:8px">랭킹전에는 나이가 없다. 넣으면 계속 <b>전성기 능력치 (최고 OVR ${c.ovr})</b>로 뛴다.</div>
        <button class="btn go block" data-act="x-age-pick" data-v="0" data-id="${esc(pid)}">전성기 능력치로 투입</button>
        <div class="tiny muted" style="margin-top:6px">오늘 새 투입 <b>${M.actLeft(league())}/${M.MB.online.actMax}장</b> 남음 · 한 번 더 누르면 투입된다</div>
        <button class="btn small block" data-act="x-close-btn" style="margin-top:12px">취소</button>`);
      return;
    }
    const pa = M.primeAgeOf(c), ages = Array.from({ length: M.MB.age.startMax - M.MB.age.startMin + 1 }, (_, i) => M.MB.age.startMin + i);
    sheet(`<h3>${esc(c.name)} · 시작 나이</h3>
      <div class="small muted" style="margin-bottom:8px">최고 OVR ${c.ovr}. 최고 OVR만 카드와 같고, 성장 속도와 노화 시점은 넣을 때마다 새로 정해진다. 어리게 넣을수록 낮게 시작하고, 많이 뛸수록 잘 자란다. <b>한 번 넣으면 은퇴하기 전에는 나이를 바꿀 수 없다.</b></div>
      <div class="x-agebtns x-agebtns-11">${ages.map(a => { const s = M.startPreview(c, a); return `<button class="x-agebtn" data-act="x-age-pick" data-v="${a}" data-id="${esc(pid)}"><b class="num">${a}세</b><span class="tiny">OVR ${s.ovr}</span></button>`; }).join('')}</div>
      <div class="tiny muted" style="margin-top:6px">나이를 누르고 한 번 더 누르면 투입된다.${X.mode === 'on' ? ` 랭킹전은 <b>갱신(시리즈) 1번에 1살</b>, 시즌이 바뀌면 이 나이로 돌아온다 · 오늘 새 투입 <b>${M.actLeft(league())}/${M.MB.online.actMax}장</b> 남음` : ''}</div>
      <button class="btn small block" data-act="x-close-btn" style="margin-top:12px">취소</button>`);
  }
  function doPick(v) {
    const pk = X.pk; if (!pk) return;
    // 70차: 아직 리그에 안 넣은 보관함 카드면 먼저 시작 나이를 고른다
    if (/^lg-/.test(pk.x) && v && /^v:/.test(v) && !league().cards[v]) { agePickSheet(v); return; }
    if (/^lg-/.test(pk.x) && v && M.inFarm(league(), v)) { const r = M.farmMove(league(), v, false, vault()); if (!r.ok) { X.msg = r.why; X.pk = null; G().render(); return; } }   // 2군 선수를 고르면 1군으로 올린 뒤 넣는다
    X.lsel = [];
    if (/^lg-/.test(pk.x)) lgSelectChange({ dataset: { x: pk.x, i: pk.i, k: pk.k }, value: v });
    X.pk = null;
  }
  // 투수 보직 칸: 선발 5 · 불펜1·2(SU) · 불펜3~(MR) · 마무리(CL). 불펜 5명 (리그·온라인·보관함 같음). 빈 칸은 생성 선수로 채운다
  //   리그모드(lu.BP): 선발 5 + 불펜 10칸(bp0~9). 칸마다 역할(lu.BR)을 맡긴다
  const pkeys = lg => lg.lineup && lg.lineup.BP ? ['sp0', 'sp1', 'sp2', 'sp3', 'sp4'].concat(lg.lineup.BP.map((_, i) => 'bp' + i)) : ['sp0', 'sp1', 'sp2', 'sp3', 'sp4', 'SU0', 'SU1'].concat(Array.from({ length: M.bpN(lg) - 2 }, (_, i) => 'MR' + i), ['CL']);
  const bpKeys = lg => pkeys(lg).filter(k => k[0] !== 's');
  const isBp = k => /^bp[0-9]/.test(k), bpR = (lu, k) => M.BP_ROLE[(lu.BR || [])[+k.slice(2)]] || M.BP_ROLE.ch;
  const pkGet = (lu, k) => isBp(k) ? (lu.BP || [])[+k.slice(2)] : k === 'CL' ? lu.CL : k === 'CL2' ? lu.CL2 : k[0] === 's' ? lu.sp[+k.slice(2)] : (lu[k.slice(0, 2)] || [])[+k.slice(2)];
  function pkSet(lu, k, v) { v = v || null; if (isBp(k)) { lu.BP[+k.slice(2)] = v; return; } if (k === 'CL') lu.CL = v; else if (k === 'CL2') lu.CL2 = v; else if (k[0] === 's') lu.sp[+k.slice(2)] = v; else { const a = k.slice(0, 2); lu[a] = lu[a] || []; lu[a][+k.slice(2)] = v; } }
  function pkLabel(k) {
    if (k[0] === 's') return `${+k.slice(2) + 1}선발`;
    if (k === 'CL') return '마무리';
    if (isBp(k)) { const lu = league().lineup, i = +k.slice(2), r = lu.BR[i], n = lu.BR.filter(x => x === r).length; return `${M.BP_ROLE[r].s}${n > 1 ? lu.BR.slice(0, i + 1).filter(x => x === r).length : ''}`; }
    return `불펜${k[0] === 'S' ? +k.slice(2) + 1 : +k.slice(2) + 3}`;
  }
  // 리그 라인업 그림: 수비 위치 9 + 1선발(마운드), 아래 줄에 지명타자·2~5선발·마무리·셋업. 누르면 그 자리 선택 창
  function lgField(lg, byId) {
    const lu = lg.lineup, color = lg.club.color;
    const nx = "sp" + M.nextSp(lg);   // 마운드에는 다음 선발
    const PK = { SP: [nx, `다음 선발 · ${pkLabel(nx)}`] }; for (const k of pkeys(lg)) if (k[0] !== "s") PK[k] = [k, pkLabel(k)];
    if (lu.BP) { const c = lu.BR.indexOf('cl'); if (c >= 0) PK.CL = ['bp' + c, '마무리']; }
    const pid = k => pkGet(lu, k);
    const info = (id, slot) => id ? `data-act="x-pinfo" data-m="lg" data-v="${esc(id)}" data-s="${slot}"` : '';
    const get = k => {
      if (PK[k]) { const [key, label] = PK[k], id = pid(key), at = /^s/.test(key) ? "SP" : "RP"; return { attrs: at === "SP" ? `data-act="x-rot"` : `data-act="x-pk" data-x="lg-pp" data-k="${key}"`, rot: at === "SP", bpk: isBp(key) ? key : '', info: info(id, at), label: label + (id && restOf(id) ? ' 💤' : ''), item: fieldItem(byId[id], at, color, true) }; }
      if (/^pb[0-9]/.test(k)) { const i = +k.slice(2), id = (lu.LR || [])[i], p = byId[id]; return { attrs: `data-act="x-pk" data-x="lg-pb" data-i="${i}"`, info: p ? info(id, p.pos) : '', label: `후보 투수${i + 1}`, item: p ? fieldItem(p, p.pos === 'SP' ? 'SP' : 'RP', color, true) : null }; }
      if (/^bn[0-9]/.test(k)) { const i = +k.slice(2), id = (lu.BN || [])[i], p = byId[id]; return { attrs: `data-act="x-pk" data-x="lg-bn" data-i="${i}"`, info: p ? info(id, p.pos) : '', label: `후보${i + 1}${p ? " · " + (M.POS_KO[p.pos] || p.pos) : ""}`, item: p ? fieldItem(p, p.pos, color) : null }; }
      const i = lu.bat.findIndex(x => x.slot === k), id = i >= 0 ? lu.bat[i].id : null;
      return { attrs: i >= 0 ? `data-act="x-pk" data-x="lg-bp" data-i="${i}"` : '', info: info(id, k), label: `${M.POS_KO[k]}${i >= 0 ? ` · ${i + 1}번` : ''}`, item: i >= 0 ? fieldItem(byId[id], k, color) : null };
    };
    return `<div class="panel lu-panel x-lu"><div class="row" style="margin-bottom:8px"><b>${esc(lg.club.name)} 라인업</b><span class="spacer"></span>
        <button class="btn small" data-act="x-lg-auto" data-v="all">자동 편성</button><button class="btn small" data-act="x-lg-clear" style="margin-left:4px">비우기</button></div>
      ${fieldHTML(get, [{ title: lu.BP ? `불펜 ${lu.BP.filter(Boolean).length}/${M.BP_N}명 (역할)` : '불펜' }].concat(bpKeys(lg).filter(k => k !== 'CL'), [{ title: lu.BP ? '후보 타자' : '후보' }], Array.from({ length: M.bnN(lg) }, (_, i) => 'bn' + i), lu.PB && !lu.BP ? [{ title: '후보 투수' }].concat(Array.from({ length: M.PB_N }, (_, i) => 'pb' + i)) : []))}
      </div>`;
  }
  function lgLineupTab(lg) {
    const lu = lg.lineup, pool = M.myPool(lg), byId = Object.fromEntries(pool.map(p => [p.id, p]));
    const errs = lineupErrs(lg);
    const nEmpty = [].concat(lu.bat.map(b => b.id), lu.sp.slice(0, 5), lu.BP || [lu.CL], lu.BP ? [] : [].concat((lu.SU || []).slice(0, 2), (lu.MR || []).slice(0, M.bpN(lg) - 2))).filter(x => !x).length + Math.max(0, 5 - lu.sp.length);
    const head = `${X.mode === "on" ? onRegTop(lg) : regBar(lg, true)}${errs.length ? `<div class="panel"><div class="x-err small">${errs.map(esc).join('<br>')}</div>${lg.G && M.myHurt(lg).length ? '<div class="small" style="margin-top:6px">다치거나 대표팀에 간 선수를 빼고 자리를 채워야 경기를 할 수 있다.</div><button class="btn go block" data-act="m-hfix" style="margin-top:8px">🚑 코치에게 맡겨 채우기</button>' : ''}</div>` : ''}${nEmpty ? `<div class="panel small muted">빈 칸 ${nEmpty}개 — 경기를 시작할 때 남는 선수로 채워진다 (불펜은 선수가 모자라면 빈 채로)</div>` : ''}`;
    if (X.lsub === 'bat' || X.lsub === 'pit') return head + lsubView(lg, X.lsub, byId, pool);
    const navBtn = (v, title, sub) => `<button class="btn block x-hub-btn" data-act="x-lsub" data-v="${v}"><span>${title}</span><span class="tiny muted">${sub} ▸</span></button>`;
    return `${head}${lgField(lg, byId)}
      ${navBtn('bat', '📋 타자', `타순 9 · 후보 ${M.bnN(lg)}`)}${navBtn('pit', '⚾ 투수', lu.BP ? `선발 5 · 불펜 ${M.BP_N} · 역할 정하기` : `선발 5 · 불펜 ${M.bpN(lg)} · 마무리 1 · 후보${lu.PB ? ` ${M.PB_N}` : ''}`)}`;
  }
  // ---------- 71차: 라인업 아래 선수 목록 — 내 선수 전부(원래 구단 선수 · 투입한 보관함 선수 · 아직 안 넣은 보관함 선수). 누르면 넣을 자리 고르기 ----------
  function luRoleMap(lg) {   // 선수 id → 지금 라인업 자리 이름
    const lu = lg.lineup, m = {};
    lu.bat.forEach((b, i) => { if (b.id) m[b.id] = `${i + 1}번 ${M.POS_KO[b.slot]}`; });
    (lu.BN || []).forEach((id, i) => { if (id) m[id] = `후보${i + 1}`; });
    if (lu.PB && !lu.BP) (lu.LR || []).forEach((id, i) => { if (id) m[id] = `후보 투수${i + 1}`; });
    for (const k of pkeys(lg)) { const id = pkGet(lu, k); if (id) m[id] = (m[id] ? m[id] + ' · ' : '') + pkLabel(k); }
    return m;
  }
  function rosterPanel(lg, pool) {
    const role = luRoleMap(lg), fresh = M.freshCards(lg, vault());
    const grp = p => M.isPitcher(p) && p.role !== 'TW' ? (p.pos === 'SP' ? 'SP' : 'RP') : 'B';
    const order = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
    const all = pool.concat(fresh), sec = X.rosSec || 'B';
    const list = all.filter(p => grp(p) === sec).sort((a, b) => (!!b.fresh - !!a.fresh) || (!!role[b.id] - !!role[a.id]) || (sec === 'B' ? order.indexOf(a.pos) - order.indexOf(b.pos) : 0) || (b.ovr || M.dispOvr(b.r, b.pos)) - (a.ovr || M.dispOvr(a.r, a.pos)));
    const row = p => {
      const a = avOf(p), ovr = p.fresh ? p.ovr : (p.ovr || M.dispOvr(p.r, p.pos)), tag = p.fresh ? '<span class="chip red">새로 투입</span>' : p.card ? '<span class="chip">보관함</span>' : '';
      return `<button class="x-ros-row ${role[p.id] ? 'on' : ''}" data-act="x-ros" data-v="${esc(p.id)}">
        <canvas class="x-av" width="16" height="16" data-av="${a.av}" data-color="${esc(a.color)}"></canvas>
        <span class="x-ros-mid"><b>${role[p.id] ? '★' : ''}${esc(p.name)}</b> ${tag}<span class="tiny muted">${esc(M.isCloser(p) ? '마무리' : M.POS_KO[p.pos] || p.pos)}${p.aq ? ' · 아시아쿼터' : p.foreign ? ' · 외국인' : ''}${p.fresh ? ' · 최고 OVR' : p.age && X.mode !== 'on' ? ` · ${p.age + (isV(p) ? 0 : 1)}세` : ''}${hurtLeft(p) ? ' · 🚑' : ''}${role[p.id] ? ` · <b>${esc(role[p.id])}</b>` : ''}</span></span>
        <b class="num x-ros-ovr">${ovr}</b></button>`;
    };
    const tab = (k, t) => `<button class="${sec === k ? 'on' : ''}" data-act="x-ros-sec" data-v="${k}">${t} ${all.filter(p => grp(p) === k).length}</button>`;
    return `<div class="panel x-ros"><div class="row" style="align-items:center;margin-bottom:6px"><b>내 선수</b><span class="tiny muted" style="margin-left:6px">누르면 넣을 자리를 고른다 · ★ 지금 라인업</span></div>
      <div class="seg" style="margin-bottom:6px">${tab('B', '타자')}${tab('SP', '선발')}${tab('RP', '불펜·마무리')}</div>
      <div class="x-ros-list">${list.map(row).join('') || '<div class="small muted">선수가 없다.</div>'}</div>${!M.canSign(lg) && M.freshCards(lg, vault(), true).length ? `<div class="tiny muted" style="margin-top:6px">🗂️ 보관함 영입 대기 ${M.freshCards(lg, vault(), true).length}명 — 새 선수 영입은 겨울(시즌 종료 후 ~ 개막 전)에만 된다</div>` : ''}</div>`;
  }
  // 선수 목록에서 고른 선수를 넣을 자리 고르기 (그 선수가 설 수 있는 자리만)
  function rosSlotSheet(id) {
    const lg = league(), lu = lg.lineup, p = M.lgPlayer(lg, id) || M.freshCards(lg, vault()).find(x => x.id === id); if (!p) return;
    const nm = x => { const q = x && M.lgPlayer(lg, x); return q ? esc(q.name) : '<span class="muted">빈 칸</span>'; };
    const opts = [];
    if (M.isBatter(p) && !(M.isPitcher(p) && p.role !== 'TW')) {
      lu.bat.forEach((b, i) => { if (M.fitsSlot(p, b.slot)) opts.push({ x: 'lg-bp', i, label: `${i + 1}번 ${M.POS_KO[b.slot]}`, cur: b.id }); });
      if (!lu.bat.some(b => b.id === id)) Array.from({ length: M.bnN(lg) }, (_, i) => (lu.BN || [])[i] || null).forEach((x, i) => opts.push({ x: 'lg-bn', i, label: `후보${i + 1}`, cur: x }));
    } else {
      for (const k of pkeys(lg)) { const slot = k[0] === 's' ? 'SP' : k === 'CL' ? 'CL' : 'RP'; if (M.fitsSlot(p, slot)) opts.push({ x: 'lg-pp', k, label: pkLabel(k), cur: pkGet(lu, k) }); }
      if (lu.PB && !lu.BP && !pkeys(lg).some(k => pkGet(lu, k) === id)) for (let i = 0; i < M.PB_N; i++) opts.push({ x: 'lg-pb', i, label: `후보 투수${i + 1}`, cur: (lu.LR || [])[i] || null });
    }
    sheet(`<h3>${esc(p.name)} · 넣을 자리</h3><div class="small muted" style="margin-bottom:8px">${p.fresh ? (X.mode === 'on' ? '보관함에서 새로 투입한다. 랭킹전은 나이 없이 전성기 능력치로 뛴다.' : '보관함에서 새로 투입한다. 자리를 고르면 시작 나이를 정한다.') : '고른 자리에 있던 선수와 바뀐다.'}</div>
      <div class="x-pk-list">${opts.map(o => `<button class="x-pk-item ${o.cur === id ? 'sel' : ''}" data-act="x-ros-put" data-x="${o.x}" data-i="${o.i == null ? '' : o.i}" data-k="${o.k || ''}" data-v="${esc(id)}"><div class="x-cand"><div class="x-cand-mid"><b>${esc(o.label)}</b> <span class="tiny muted">지금: ${o.cur === id ? '이 선수' : nm(o.cur)}</span></div></div></button>`).join('') || '<div class="small muted">이 선수가 설 수 있는 자리가 없다.</div>'}</div>
      <div class="row" style="gap:8px;margin-top:12px">${p.fresh ? '' : `<button class="btn small" data-act="x-pinfo" data-m="lg" data-v="${esc(id)}" data-s="${esc(p.pos)}" style="flex:1">${lg.G && !p.card ? '📊 기록 보기' : '🃏 카드 보기'}</button>`}<button class="btn small" data-act="x-close-btn" style="flex:1">닫기</button></div>`);
  }
  // ---------- 타자 / 투수 화면: 작은 카드. 하나 누르면 카드 보기·선수 고르기, 두 장 고르면 교체 ----------
  //   key: 타순 'b0'~'b8' · 후보 'n0'~'n4' · 투수 보직 'sp0'…'CL' · 투수 후보 'x:<id>'
  function lsKeySlot(lg, kind, key) {
    const lu = lg.lineup;
    if (key.startsWith('x:')) return { id: key.slice(2), slot: null, bench: true };
    if (key[0] === 'q') { const j = +key.slice(1); return { id: (lu.LR || [])[j] || null, slot: null, pb: j, bench: true }; }
    if (kind === 'bat') {
      if (key[0] === 'n') { const j = +key.slice(1); return { id: (lu.BN || [])[j] || null, slot: null, bn: j, bench: true }; }
      const i = +key.slice(1); return { id: lu.bat[i].id, slot: lu.bat[i].slot, i };
    }
    return { id: pkGet(lu, key), slot: key[0] === 's' ? 'SP' : key === 'CL' ? 'CL' : 'RP', k: key };
  }
  function lsubView(lg, kind, byId, pool) {
    const lu = lg.lineup, sel = X.lsel || [], bat = kind === 'bat';
    const card = (key, label, p, slot, cls) => {
      const s = sel.indexOf(key) >= 0, at = slot === 'CL' ? 'RP' : slot;
      const ovr = p ? (at ? slotOvr(p, at) : M.dispOvr(p.r, p.pos)) : null, off = p && at && M.offPenalty(p, at);
      const cv = !bat && p ? condNow(p) : null, tired = !bat && p && tiredNow(p), rst = !bat && p ? restOf(p.id) : 0;
      const vc = p && p.card ? vault().cards.find(c => c.id === p.card) : null;
      return `<button class="x-mc ${cls || ''} ${s ? 'sel' : ''} ${p && p.filler ? 'x-filler' : ''} ${p ? (hurtLeft(p) ? 'x-hurt' : '') : 'empty'}" data-act="x-ls" data-v="${esc(key)}">
        <span class="x-mc-lbl">${label}</span>
        ${p ? `<canvas class="x-av x-mc-av" width="16" height="16" data-av="${vc ? (+vc.avatar || 1) : (M._t.hash(p.id) % 99991) + 1}" data-color="${esc(vc ? vc.color : lg.club.color)}"></canvas>
          <b class="x-mc-name">${hurtLeft(p) ? '🚑' : lg.G ? M.moIc(lg, p.id) : ''}${esc(p.name)}</b><span class="x-mc-pos">${esc(M.isCloser(p) ? '마무리' : M.POS_KO[p.pos] || p.pos)}${p.filler ? ' · 생성' : ''}</span>
          <span class="x-mc-ovr num ${off || tired ? 'x-offpos' : ''}">${ovr}${off || tired ? '▼' : ''}</span>${cv != null ? gauge(cv) : ''}${rst ? `<span class="x-mc-rest">💤 ${rst}경기 휴식</span>` : ''}${!bat && lg.G && /^sp/.test(key) ? (v => v >= 30 ? `<span class="x-mc-rest">피로 ${v}${(z => z && z.rest && z.base === p.id ? ' · 쉼' : '')(M.spPlan(lg, lg.my))}</span>` : '')(M.ftOf(lg, p.id, M.nowDay(lg))) : ''}` : '<span class="x-mc-empty">+</span><span class="x-mc-pos muted">비어 있음</span>'}</button>`;
    };
    let body;
    if (bat) {
      const BN = lu.BN || [];
      body = `<div class="x-h4">타순</div><div class="x-mc-grid five">${lu.bat.map((b, i) => card("b" + i, `${i + 1}번`, byId[b.id], b.slot, "plain")).join('')}</div>
        <div class="x-ls-sep"></div><h4 class="x-h4">후보 (${BN.filter(Boolean).length}/${M.bnN(lg)})</h4>
        <div class="x-mc-grid ${M.bnN(lg) === 8 ? 'four' : 'five'}">${Array.from({ length: M.bnN(lg) }, (_, j) => card('n' + j, `후보 ${j + 1}`, byId[BN[j]], null, 'plain')).join('')}</div>`;
    } else {
      const used = new Set(pkeys(lg).map(k => pkGet(lu, k)).filter(Boolean));
      const grp = p => p.pos === 'SP' ? 0 : M.isCloser(p) ? 2 : 1;
      const bench = pool.filter(p => M.isPitcher(p) && p.role !== 'TW' && !used.has(p.id)).sort((a, b) => grp(a) - grp(b) || b.ovr - a.ovr);
      const nx = 'sp' + M.nextSp(lg), pl9 = lg.G ? M.spPlan(lg, lg.my) : null;   // 지친 선발이 쉬는 날은 대체 선발에 표시한다
      const subOn = id => !!(pl9 && pl9.rest && id && id === pl9.id), pc = k => card(k, k[0] !== 's' && subOn(pkGet(lu, k)) ? '▶ 오늘 선발' : pkLabel(k), byId[pkGet(lu, k)], k[0] === 's' ? 'SP' : 'RP', 'small' + ((pl9 && pl9.rest ? pkGet(lu, k) === pl9.id : k === nx) ? ' next' : ''));
      const bp = bpKeys(lg).filter(k => k !== 'CL');
      if (lu.BP) body = `<div class="x-h4">선발 로테이션</div><div class="x-mc-grid five x-rotrow">${['sp0', 'sp1', 'sp2', 'sp3', 'sp4'].map(pc).join('')}</div>
        <div class="x-ls-sep"></div><h4 class="x-h4">불펜 (${lu.BP.filter(Boolean).length}/${M.BP_N})</h4><div class="x-mc-grid five">${bp.map(pc).join('')}</div>
        <button class="btn small block" data-act="x-bpr-help" style="margin-top:8px">📖 불펜 역할이 뭐야?</button>
        ${bench.length ? `<div class="x-ls-sep"></div><h4 class="x-h4">명단 밖 (${bench.length})</h4><div class="x-mc-grid five">${bench.map(p => card('x:' + p.id, subOn(p.id) ? '▶ 오늘 선발' : '명단 밖', p, null, 'small' + (subOn(p.id) ? ' next' : ''))).join('')}</div>` : ''}`;
      else body = `<div class="x-h4">선발 로테이션</div><div class="x-mc-grid five x-rotrow">${['sp0', 'sp1', 'sp2', 'sp3', 'sp4'].map(pc).join('')}</div>
        <div class="x-ls-sep"></div>
        <div class="x-pen"><div class="x-pen-bp"><div class="x-h4">불펜</div><div class="x-mc-grid">${bp.map(pc).join('')}</div></div>
          <div class="x-pen-cl"><div class="x-h4 x-red">마무리</div>${pc('CL')}</div></div>
        <div class="x-ls-sep"></div>${lu.PB ? (() => { const LR = lu.LR || [], out = bench.filter(p => LR.indexOf(p.id) < 0); return `<h4 class="x-h4">후보 투수 (${LR.length}/${M.PB_N})</h4>
        <div class="x-mc-grid four">${Array.from({ length: M.PB_N }, (_, j) => card('q' + j, `후보 ${j + 1}`, byId[LR[j]], null, 'small')).join('')}</div>${out.length ? `<h4 class="x-h4">명단 밖 (${out.length})</h4><div class="x-mc-grid five">${out.map(p => card('x:' + p.id, '명단 밖', p, null, 'small')).join('')}</div>` : ''}`; })() : `<h4 class="x-h4">후보 (${bench.length})</h4>
        <div class="x-mc-grid five">${bench.map(p => card('x:' + p.id, '후보', p, null, 'small')).join('') || '<span class="tiny muted">없음</span>'}</div>`}`;
    }
    // 위 버튼: 고른 카드 수에 따라
    let bar;
    if (sel.length === 2) bar = `<button class="btn small" data-act="x-ls-swap">↔ 자리 바꾸기</button><button class="btn small" data-act="x-ls-clear">선택 취소</button>`;
    else if (sel.length === 1) {
      const t = lsKeySlot(lg, kind, sel[0]);
      const pk = t.i != null ? `<button class="btn small" data-act="x-pk" data-x="lg-bp" data-i="${t.i}">🔁 교체</button>`
        : t.bn != null ? `<button class="btn small" data-act="x-pk" data-x="lg-bn" data-i="${t.bn}">🔁 교체</button>`
        : t.pb != null ? `<button class="btn small" data-act="x-pk" data-x="lg-pb" data-i="${t.pb}">🔁 교체</button>`
        : t.k ? `<button class="btn small" data-act="x-pk" data-x="lg-pp" data-k="${t.k}">🔁 교체</button>${isBp(t.k) ? `<button class="btn small" data-act="x-bpr" data-v="${t.k}">🎖 역할</button>` : ''}` : '';
      bar = `${t.id ? `<button class="btn small" data-act="x-pinfo" data-m="lg" data-v="${esc(t.id)}" data-s="${t.slot || '-'}">🃏 카드 보기</button>` : ''}${pk}<button class="btn small" data-act="x-ls-clear">선택 취소</button><span class="tiny muted">한 장 더 고르면 자리 바꾸기</span>`;
    } else bar = '<span class="tiny muted">초상화를 누르면 교체·카드 보기, 두 장을 고르면 자리 바꾸기</span>';
    return `<div class="panel"><div class="row" style="align-items:center;margin-bottom:8px"><button class="btn small" data-act="x-lsub" data-v="">← 라인업</button><b style="margin-left:8px">${bat ? '타자' : '투수'}</b><span class="spacer"></span><button class="btn small" data-act="x-lg-auto" data-v="all">자동 편성</button></div>
        <div class="x-ls-bar">${bar}</div>
        ${body}
        ${bat ? `<div class="tiny muted" style="margin-top:8px">후보는 타순에 없는 타자 중 ${M.bnN(lg)}명까지 — 경기에 나갈 수 있는 후보다.</div>` : lu.BP ? `<div class="tiny muted" style="margin-top:8px">불펜 카드를 누르고 🎖 역할을 누르면 맡길 일을 정한다. 자동으로 진행할 때 이 역할대로 나온다. 선발 로테이션에 든 투수도 불펜에 함께 넣을 수 있다 (곧 선발로 나갈 차례면 자동으로는 안 나온다).<br>💤 투구 수에 따라 쉬어야 등판한다: ${REST_TXT()}. 이틀 연속 던진 투수도 다음 날은 쉰다. 게이지는 체력 — 70 아래면 능력치가 떨어진다(▼).</div></div>` : '<div class="tiny muted" style="margin-top:8px">불펜1·2는 접전 후반(셋업), 나머지 불펜은 중간계투. ' + (lu.PB ? `후보 투수는 ${M.PB_N}명까지 고를 수 있고, 불펜이 지친 날 대신 나온다. ` : '후보 투수는 남는 불펜으로 자동 등판. ') + '게이지는 다음 경기 체력 — 70 아래면 능력치가 떨어진다(▼), 35 아래 불펜은 등판 안 함.</div>'}</div>`;
  }
  // 두 장 교체: 라인업끼리는 자리(타순·보직)를 맞바꾸고, 후보와는 그 자리를 맞바꾼다 (제 포지션일 때만)
  function lsSwap() {
    const lg = league(), lu = lg.lineup, kind = X.lsub, sel = X.lsel || []; if (sel.length !== 2) return;
    const P = id => M.lgPlayer(lg, id);
    const [a, b] = sel.map(k => lsKeySlot(lg, kind, k));
    if (kind === 'bat') {
      lu.BN = lu.BN || [];
      if (a.bench && b.bench) { const x = lu.BN[a.bn], y = lu.BN[b.bn]; lu.BN[a.bn] = y || null; lu.BN[b.bn] = x || null; }
      else if (!a.bench && !b.bench) { [lu.bat[a.i], lu.bat[b.i]] = [lu.bat[b.i], lu.bat[a.i]]; }
      else { X.msg = '타순 선수와 후보는 여기서 맞바꾸지 않는다 — 라인업 그림에서 그 자리를 눌러 교체한다'; return; }
    } else {
      if (a.bench && b.bench && lu.PB && (a.pb != null || b.pb != null)) { const LR = Array.from({ length: M.PB_N }, (_, i) => (lu.LR || [])[i] || null); if (a.pb != null && b.pb != null) [LR[a.pb], LR[b.pb]] = [LR[b.pb], LR[a.pb]]; else if (a.pb != null) LR[a.pb] = b.id; else LR[b.pb] = a.id; lu.LR = LR.filter(Boolean); rebuildPen(lg); saveLeague(); return; }
      if (a.bench && b.bench) { X.msg = '라인업에 있는 투수를 하나 골라야 바꿀 수 있다'; return; }
      if (a.bench !== b.bench && !(a.bench ? a : b).id) { X.msg = '빈 칸과는 바꿀 수 없다'; return; }
      if (!a.bench && !b.bench) {
        if (a.slot === "SP" && b.slot === "SP" && !M.canReorderRot(lg)) { X.msg = "선발 순서는 로테이션 한 바퀴가 끝나 1선발이 나올 차례(1선발 등판 전날)에만 바꿀 수 있다. 다른 선발로 교체는 언제든 된다."; return; }
        if (!(!b.id || M.fitsSlot(P(b.id), a.slot)) || !(!a.id || M.fitsSlot(P(a.id), b.slot))) { X.msg = '투수는 투수끼리만 바꿀 수 있다'; return; }
        const va = a.id, vb = b.id; if (va && va === vb) { X.msg = '같은 투수다'; return; }
        if (isBp(a.k) !== isBp(b.k)) { const sv = isBp(a.k) ? vb : va, bv = isBp(a.k) ? va : vb, i = lu.sp.indexOf(bv), j = lu.BP.indexOf(sv); if (i >= 0) lu.sp[i] = sv; if (j >= 0) lu.BP[j] = null; }   // 선발·불펜을 겸하던 투수가 끼면 겹치지 않게
        pkSet(lu, a.k, vb); pkSet(lu, b.k, va);
      } else {
        const L = a.bench ? b : a, B = a.bench ? a : b;
        if (!M.fitsSlot(P(B.id), L.slot)) { X.msg = `${Sim.josa(P(B.id).name, "은", "는")} ${pkLabel(L.k)} 자리에 설 수 없다`; return; }
        if (B.pb != null && L.id) lu.LR[B.pb] = L.id;   // 후보 투수와 맞바꾸면 원래 투수가 그 후보 칸으로
        pkSet(lu, L.k, B.id);
      }
    }
    rebuildPen(lg); saveLeague();
  }
  const restOf = id => { const lg = X.mode ? league() : null; return lg && lg.cur && lg.G ? M.pitRest(lg, id, M.nowDay(lg)) : 0; };   // 투구 수 때문에 더 쉬어야 하는 경기 수
  const REST_TXT = () => M.REST_NP.slice().reverse().map(([n, d]) => `${n}구 이상 ${d}경기`).join(' · ');
  function bpRoleSheet(k, help) {   // 불펜 역할 고르기 · 설명
    const lg = league(), lu = lg.lineup, i = help ? -1 : +k.slice(2), p = i >= 0 && lu.BP[i] ? M.lgPlayer(lg, lu.BP[i]) : null, at = help ? null : lu.BR[i];
    sheet(`<h3>${help ? '📖 불펜 역할' : `🎖 ${p ? esc(p.name) : '이 칸'}의 역할`}</h3><div class="small muted" style="margin-bottom:8px">${help ? '자동으로 진행할 때 이닝과 점수 차를 보고 역할에 맞는 투수가 나온다. 그 역할이 모두 쉬는 날이면 다음 역할이 대신한다.' : '이닝과 점수 차에 따라 이 역할대로 나온다. 직접 교체할 때는 역할과 상관없이 고를 수 있다.'}</div>
      <div class="x-pk-list">${Object.entries(M.BP_ROLE).map(([r, o]) => `<${help ? 'div' : 'button'} class="x-pk-item ${r === at ? 'sel' : ''}" ${help ? '' : `data-act="x-bpr-set" data-k="${k}" data-v="${r}"`}><div style="text-align:left"><b>${esc(o.n)}</b> <span class="tiny muted">지금 ${lu.BR.filter(x => x === r).length}명</span><div class="tiny">${esc(o.d)}</div></div></${help ? 'div' : 'button'}>`).join('')}</div>
      <button class="btn small block" data-act="x-close-btn" style="margin-top:12px">닫기</button>`);
  }
  function rebuildPen(lg) { if (lg.lineup.BP) return M.bpSync(lg.lineup); lg.lineup.LR = M.benchPitchers(M.myPool(lg), lg.lineup); }   // 라인업 밖 투수는 남는 불펜으로
  function lgSelectChange(el) {
    const lg = league(), lu = lg.lineup, x = el.dataset.x, v = el.value;

    if (x === 'lg-pb') { const i = +el.dataset.i, LR = Array.from({ length: M.PB_N }, (_, q) => (lu.LR || [])[q] || null), j = LR.indexOf(v); if (j >= 0) LR[j] = LR[i]; LR[i] = v || null; lu.LR = LR.filter(Boolean); }
    if (x === 'lg-bn') { lu.BN = lu.BN || []; const i = +el.dataset.i, j = lu.BN.findIndex((id, q) => q !== i && id === v); if (j >= 0) lu.BN[j] = lu.BN[i] || null; lu.BN[i] = v || null; }
    if (x === 'lg-bp') {
      const i = +el.dataset.i, j = lu.bat.findIndex((b, k) => k !== i && b.id === v);
      const old = lu.bat[i].id, h = (lu.BN || []).indexOf(v);
      if (j >= 0 && lg.G && old && !M.fitsSlot(M.lgPlayer(lg, old), lu.bat[j].slot)) {   // 원래 선수가 그 자리를 못 보면: 남는 선수 중 가장 좋은 선수가 채우고, 원래 선수는 후보로 (2026-12-24 · 포지션 훈련)
        lu.bat[i].id = v; lu.bat[j].id = null; const sb = M.hurtSub(lg, lu.bat[j].slot), k9 = sb ? (lu.BN || []).indexOf(sb.id) : -1; if (sb && M.inFarm(lg, sb.id)) M.farmMove(lg, sb.id, false); const at9 = lg.lineup; at9.bat[j].id = sb ? sb.id : null; at9.BN = at9.BN || []; if (k9 >= 0) at9.BN[k9] = old; else { const e9 = at9.BN.findIndex(x => !x); if (e9 >= 0) at9.BN[e9] = old; }
        X.msg = sb ? `${M.POS_KO[at9.bat[j].slot]} 자리는 ${sb.name} 선수가 맡는다` : `${M.POS_KO[at9.bat[j].slot]} 자리가 비었다. 채워야 한다`;
      } else if (j >= 0) lu.bat[j].id = old;   // 이미 타순에 있던 선수면 자리를 맞바꾼다
      else if (h >= 0) lu.BN[h] = old || null;   // 후보에 있던 선수면 원래 타자가 후보로
      lu.bat[i].id = v;
    }
    if (x === 'lg-pp') {
      const k = el.dataset.k;
      const get = kk => pkGet(lu, kk), set = (kk, val) => pkSet(lu, kk, val);
      const same = kk => !lu.BP || isBp(kk) === isBp(k), other = v && pkeys(lg).find(kk => kk !== k && same(kk) && get(kk) === v);
      if (lu.BP && !isBp(k) && !other) { const j = lu.BP.indexOf(v), o = get(k); if (j >= 0) lu.BP[j] = o && lu.BP.indexOf(o) < 0 ? o : null; }   // 불펜 투수를 선발로 올리면 원래 선발이 그 불펜 칸으로
      if (other && k[0] === 's' && other[0] === 's' && !M.canReorderRot(lg)) { X.msg = '선발 순서는 1선발이 나올 차례에만 바꿀 수 있다'; return G().render(); }
      if (other) set(other, get(k));   // 다른 보직에 있던 투수면 맞바꾼다
      else if (lu.PB && lu.LR && lu.LR.indexOf(v) >= 0 && get(k)) lu.LR[lu.LR.indexOf(v)] = get(k);   // 후보 투수였으면 원래 투수가 그 칸으로
      set(k, v);
    }
    rebuildPen(lg); saveLeague(); G().render();
  }
  // ---------- 내 선수: 초상화 1열 + 이번 시즌 기록. 초상화를 누르면 이 모드 역대 기록·수상·우승 ----------
  // ---------- 내 선수 (71차): 1군 / 퓨처스(2군) 두 칸 + 아직 안 넣은 보관함 선수. 구단 선수 전부를 한 번에 본다 ----------
  //   초상화: 이 모드 역대 기록 · 이름 줄: 넣을 자리 고르기 (1군·보관함) · 1군 성적은 모두 옆에, 2군 선수는 퓨처스 성적도
  function lgCards(lg) {
    const inLu = luSet(lg), role = luRoleMap(lg);
    const grp = p => M.isPitcher(p) && p.role !== 'TW' ? (p.pos === 'SP' ? 2 : 3) : 1;
    const order = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
    const oi = p => { const i = order.indexOf(p.pos); return i < 0 ? 99 : i; };
    const sorter = (a, b) => grp(a) - grp(b) || (grp(a) === 1 ? oi(a) - oi(b) : 0) || (inLu.has(b.id) - inLu.has(a.id)) ||(b.ovr || M.dispOvr(b.r, b.pos)) - (a.ovr || M.dispOvr(a.r, a.pos));
    const own = (lg.own || []).map(id => lg.players[id]).filter(Boolean), cards = Object.keys(lg.cards).map(id => M.lgPlayer(lg, id)).filter(Boolean);
    const all = own.concat(cards), fresh = M.freshCards(lg, vault());
    const farmOn = M.farmOn(lg), park = farmOn || X.mode === 'on', F = lg.cur.fut;   // 2026-12-16: park = 2군에 넣을 수 있다 (랭킹전은 퓨처스 경기 없는 2군 보관함)
    const row = p => {
      const farm = M.inFarm(lg, p.id), s1 = lg.cur.stats[p.id], s2 = farm && F ? F.stats[p.id] : null, a = avOf(p), R = lg.cardRec[p.id];
      const ln = s => s ? [batLine(s.b), pitLine(s.p)].filter(Boolean).join(' / ') : '';
      const mv = park && (p.card || (lg.own || []).indexOf(p.id) >= 0) && !p.fresh && !p.filler && lg.cur.phase !== 'post' ? `<button class="btn small ghost x-farm-btn" data-act="x-farm" data-v="${esc(p.id)}" data-on="${farm ? 0 : 1}">${farm ? '1군 ↑' : '2군 ↓'}</button>` : '';
      const rel = lg.on && (lg.own || []).indexOf(p.id) >= 0 && !p.fresh && lg.cur.phase !== 'post' ? `<button class="btn small ghost x-farm-btn" data-act="x-retire" data-v="${esc(p.id)}" data-own="1" title="구단에서 내보내기">🗑️</button>`
        : lg.on && p.card && farm && !p.fresh ? `<button class="btn small ghost x-farm-btn" data-act="x-ondrop" data-v="${esc(p.id)}" title="구단에서 빼기 (보관함에는 남는다)">🗑️</button>` : '';   // 2026-12-15: 랭킹전 기존 구단 선수 내보내기 · 2026-12-16: 2군 보관함의 보관함 카드 빼기
      const champs = R ? R.seasons.filter(x => x.champ).length : 0, titles = R ? R.seasons.reduce((n, x) => n + (x.titles || []).length, 0) : 0;
      const growing = p.baseR && Object.keys(p.baseR).some(k => p.r[k] < p.baseR[k] - 0.05) && (p.agStart == null || p.age < p.agStart);
      const tag = p.fresh ? '<span class="chip red">새로 투입</span>' : p.card ? '<span class="chip">보관함</span>' : '';
      const info = p.fresh ? `<span class="tiny muted">${esc(M.POS_KO[p.pos] || p.pos)} · 최고 OVR ${p.ovr} · ${lg.on ? '누르면 전성기 능력치로 1군에 합류' : '누르면 나이를 골라 1군에 합류'}</span>`
        : `<span class="tiny muted">${esc(M.isCloser(p) ? '마무리' : M.POS_KO[p.pos] || p.pos)}${p.aq ? ' · 아시아쿼터' : p.foreign ? ' · 외국인' : ''} · OVR ${p.ovr || M.dispOvr(p.r, p.pos)}${p.age && !lg.on ? ` · <b>${p.age + (isV(p) ? 0 : 1)}세</b>` : ''}${growing ? ` (성장 중${p.lastF ? ` · 지난 시즌 출전 성장 ×${p.lastF}` : ''})` : ''}${role[p.id] ? ` · <b>${esc(role[p.id])}</b>` : ''}</span>`;
      const stats = p.fresh ? '' : `<div class="tiny">${lg.on ? seasonLbl(lg, { now: true }) : lg.cur.year + ' 1군'}: ${ln(s1) || '<span class="muted">출전 기록 없음</span>'}${farm && farmOn ? `<br>퓨처스: ${ln(s2) || '<span class="muted">출전 기록 없음</span>'}` : ''}${hurtLeft(p) ? ` <b class="x-warn">🚑 부상 ${hurtLeft(p)}경기 결장</b>` : ''}</div>`;
      const pick = p.fresh ? `data-act="x-fresh" data-v="${esc(p.id)}"` : !farm ? `data-act="x-ros" data-v="${esc(p.id)}"` : '';   // 새로 투입은 나이만 골라 1군으로 (라인업은 따로)
      return `<div class="x-myrow ${role[p.id] ? 'x-inlu' : ''}"><button class="x-myav" ${p.fresh ? '' : `data-act="x-myp" data-v="${esc(p.id)}"`} title="역대 기록"><canvas class="x-av" width="16" height="16" data-av="${a.av}" data-color="${esc(a.color)}"></canvas></button>
        <${pick ? 'button' : 'div'} class="x-myinfo" ${pick}><div><b>${inLu.has(p.id) ? (lg.G ? '✔ ' : '★') : ''}${esc(p.name)}</b> ${tag}${champs ? ` <span class="chip gold">🏆${champs}</span>` : ''}${titles ? ` <span class="chip">🏅${titles}</span>` : ''}${lg.G && !p.fresh && M.moIc(lg, p.id) ? ` <span class="chip">${M.moWord(lg, p.id).join(' ')}</span>` : ''}</div>${info}${lg.G && !p.fresh && window.Mgr && Mgr.starRow ? Mgr.starRow(lg, p) : ''}${stats}</${pick ? 'button' : 'div'}>${mv}${rel}</div>`;
    };
    const sec = (t, arr) => arr.length ? `<h4 class="x-h4">${t} <span class="tiny muted">${arr.length}명</span></h4>${arr.map(row).join('')}` : '';
    const groups = arr => sec('타자', arr.filter(p => grp(p) === 1)) + sec('선발투수', arr.filter(p => grp(p) === 2)) + sec('불펜·마무리', arr.filter(p => grp(p) === 3));
    const rk = X.rk === 's' || X.rk === 'r' ? X.rk : 'b', RK = [['b', '타자', 1], ['s', '선발', 2], ['r', '불펜', 3]];   // 2026-12-29 (사용자 요청): 감독모드 1군 · 2군은 타자 · 선발 · 불펜으로 나눠 본다
    const onl = X.mode === 'on', split = arr => { if (!lg.G && !onl) return groups(arr);   // 2026-12-30 (사용자 요청): 랭킹전도 감독모드처럼 1군 · 2군, 타자 · 선발 · 불펜으로
      const A = arr.filter(p => grp(p) === RK.find(x => x[0] === rk)[2]); return `<div class="seg l-lseg">${RK.map(([k, t, g]) => `<button class="${rk === k ? 'on' : ''}" data-act="x-rk" data-v="${k}">${t} (${arr.filter(p => grp(p) === g).length})</button>`).join('')}</div>${A.map(row).join('') || '<div class="small muted">선수가 없다.</div>'}`; };
    const one = all.filter(p => !M.inFarm(lg, p.id)).sort(sorter), two = all.filter(p => M.inFarm(lg, p.id)).sort(sorter);
    const fs = farmOn ? M.futStandings(lg) : null, me = fs && fs.find(s => s.id === lg.my), cap = M.MB.fut.cap;
    const tbl = fs ? `<details class="aw-gg" style="margin-top:8px"><summary class="small">퓨처스 순위 보기</summary><table class="lg x-box"><tr><th>순위</th><th>구단</th><th>승</th><th>패</th><th>무</th><th>승차</th></tr>${fs.map(s => `<tr class="${s.id === lg.my ? 'me' : ''}"><td>${s.rank}</td><td>${esc(s.name)} 2군</td><td>${s.w}</td><td>${s.l}</td><td>${s.t}</td><td>${s.gb ? s.gb.toFixed(1) : '-'}</td></tr>`).join('')}</table></details>` : '';
    const capBox = lg.on ? `<div class="panel x-actcap"><b>📥 하루에 보관함에서 ${M.MB.online.actMax}명까지 투입 가능</b><span class="x-actcap-n">오늘 남은 투입 <b class="num">${M.actLeft(lg)}/${M.MB.online.actMax}</b></span></div>` : "";   // 2026-12-07: 랭킹전 하루 투입 제한을 내 선수 맨 위에
    const rl = lg.G && farmOn || onl ? (X.rl === '2' ? '2' : '1') : '';   // 2026-12-26 (사용자 요청): 감독모드 선수단은 1군 · 2군을 따로 본다
    return `${capBox}${rl ? `<div class="seg l-kseg">${[['1', `1군 ${one.length}명`], ['2', `2군 ${two.length}명`]].map(([k, t]) => `<button class="${rl === k ? 'on' : ''}" data-act="x-rl" data-v="${k}">${t}</button>`).join('')}</div>` : ''}${rl === '2' ? '' : `<div class="panel"><div class="row" style="align-items:center"><h3 style="margin:0">1군</h3><span class="tiny muted" style="margin-left:8px">${one.length}명 · ${lg.G ? '✔' : '★'} 지금 라인업</span></div>
        <div class="tiny muted" style="margin:4px 0 6px">이름을 누르면 넣을 자리를 고르고, 초상화를 누르면 이 모드 역대 기록${lg.on ? ' · 🗑️ 로 기존 구단 선수를 내보낼 수 있다' : ''}${farmOn ? ' · 2군 ↓ 으로 퓨처스에 보내 키울 수 있다' : park ? ' · 2군 ↓ 으로 2군 보관함에 넣으면 라인업에서 빠진다' : ''}</div>
        ${split(one)}</div>`}
      ${!farmOn && park && rl !== '1' ? `<div class="panel x-fut"><div class="row" style="align-items:center;gap:8px"><h3 style="margin:0">🗂️ 2군 보관함</h3><span class="tiny muted">${two.length}명</span></div>
        <div class="tiny muted" style="margin:4px 0 6px">2군 보관함 선수는 라인업에 들어가지 않고 경기에도 안 나온다. 1군 ↑ 으로 언제든 다시 올릴 수 있다. 🗑️ 를 누르면 구단에서 뺀다 (보관함 선수는 보관함에 남는다).</div>
        ${two.length ? split(two) : '<div class="small muted">2군 보관함이 비어 있다. 1군 목록에서 2군 ↓ 로 넣어 보자.</div>'}</div>` : ''}
      ${farmOn && rl !== '1' ? `<div class="panel x-fut"><div class="row" style="align-items:center;gap:8px"><h3 style="margin:0">🌱 퓨처스 (2군)</h3><span class="tiny muted">${two.length}명</span><span class="spacer"></span><span class="small">${me && me.w + me.l + me.t ? `<b>${me.rank}위</b> ${me.w}-${me.l}${me.t ? '-' + me.t : ''}` : '개막 전'}</span></div>
        <div class="tiny muted" style="margin:4px 0 6px">2군 선수는 1군 경기에 못 나오고 퓨처스에서 뛴다. 많이 뛸수록 다음 해 더 자란다.</div>
        ${two.length ? split(two) : '<div class="small muted">2군 선수가 없다. 1군 목록에서 2군 ↓ 로 내려 보자.</div>'}${tbl}</div>` : ''}
      ${lg.G && window.Mil ? Mil.panel(lg) : ''}
      ${fresh.length ? `<div class="panel"><div class="row" style="align-items:center"><h3 style="margin:0">🗂️ 보관함 · 아직 안 넣은 선수</h3><span class="tiny muted" style="margin-left:8px">${fresh.length}명</span></div>
        <div class="tiny muted" style="margin:4px 0 6px">${lg.on ? '누르면 전성기 능력치로 1군에 합류한다 (랭킹전은 나이가 없다).' : '누르면 시작 나이(20~30세)를 골라 1군에 합류한다.'} 라인업에는 1군 목록에서 따로 넣는다${lg.G ? ' · 1월부터 개막 전까지만 넣을 수 있다' : lg.mode !== 'online' ? ' · 새 선수 영입은 겨울(시즌 종료 후 ~ 다음 시즌 개막 전)에만 된다' : ''}${lg.G ? (r => ` · <b>이번 겨울 ${r.left}명 더 가능</b> (지금 ${r.n}/${r.max}명)`)(M.vaultRoom(lg)) : ''}</div>${groups(fresh)}</div>` : signWait(lg)}`;
  }
  // 75차: 리그모드 영입 기간(겨울)이 아닐 때 — 기다리는 보관함 선수 수만 알려 준다
  function signWait(lg) {
    if (lg.G) return '';   // 2026-12-23 (사용자 요청): 보관함 선수는 [스카우트] 맨 아래에서 부른다
    if (M.canSign(lg)) return '';
    const n = M.freshCards(lg, vault(), true).length; if (!n) return '';

    return `<div class="panel"><div class="row" style="align-items:center"><h3 style="margin:0">🗂️ 보관함 · 영입 대기</h3><span class="tiny muted" style="margin-left:8px">${n}명</span></div>
      <div class="small muted" style="margin-top:4px">새 선수 영입은 실제 리그처럼 <b>겨울</b>(시즌이 끝난 뒤 ~ 다음 시즌 첫 경기 전)에만 할 수 있다. 이번 시즌이 끝나면 합류시킬 수 있다.</div></div>`;
  }
  // 이 모드 역대 기록 창
  const mgSheet = id => { const lg = league(); return !!(lg && lg.G && window.Mgr && Mgr.sheet(id)); };   // 감독 모드: 인생모드와 같은 선수 상세
  function myCareerSheet(id) {
    const lg = league(), p = M.lgPlayer(lg, id); if (!p) return;
    const R = lg.cardRec[id] || { seasons: [] }, s = lg.cur.stats[id], a = avOf(p);
    const done = lg.cur.phase === 'done' && R.seasons.some(x => x.season === lg.cur.season);
    const rows = R.seasons.map(x => ({ year: x.year, on: x.on, lw: x.lw, b: x.b, p: x.p, war: x.war, titles: x.titles || [], champ: x.champ }));
    if (s && !done) rows.push({ year: lg.cur.year, b: s.b, p: s.p, war: null, titles: [], champ: false, now: true });
    const isP = M.isPitcher(p) && p.role !== 'TW', showB = !isP || rows.some(r => r.b && r.b.PA), showP = isP || rows.some(r => r.p && r.p.outs);
    const tb = {}, tp = {}; let war = 0; for (const r of rows) { if (r.b) addTo(tb, r.b); if (r.p) addTo(tp, r.p); war += r.war || 0; }
    for (const r of rows) if (r.b && r.b.PA) r.wrc = Sim.wRCp(r.b, lwOf(lg, r));   // 2026-12-15: wRC+
    const wrcT = Sim.wRCsum(rows.filter(r => r.b).map(r => ({ PA: r.b.PA, wrc: r.wrc })));
    const yr = r => `${seasonLbl(lg, r)}${r.now ? '<span class="tiny muted"> 진행</span>' : ''}${r.champ ? ' 🏆' : ''}`;   // 랭킹전은 '12-1시즌'
    const batTab = `<div class="tbl-scroll"><table class="lg x-box"><tr><th>${lg.on ? '시즌' : '연도'}</th><th>경기</th><th>타수</th><th>타율</th><th>안타</th><th>홈런</th><th>타점</th><th>득점</th><th>도루</th><th>OPS</th><th>wRC+</th><th>WAR</th></tr>
      ${rows.filter(r => r.b && r.b.PA).map(r => `<tr><td>${yr(r)}</td><td>${r.b.G}</td><td>${r.b.AB}</td><td>${r3(Sim.AVG(r.b))}</td><td>${r.b.H}</td><td>${r.b.HR}</td><td>${r.b.RBI}</td><td>${r.b.R}</td><td>${r.b.SB}</td><td>${r3(Sim.OPS(r.b))}</td><td>${r.wrc != null ? r.wrc : '-'}</td><td>${r.war != null ? r.war : '-'}</td></tr>`).join('')}
      <tr class="x-tot"><td>통산</td><td>${tb.G || 0}</td><td>${tb.AB || 0}</td><td>${tb.AB ? r3(Sim.AVG(tb)) : '-'}</td><td>${tb.H || 0}</td><td>${tb.HR || 0}</td><td>${tb.RBI || 0}</td><td>${tb.R || 0}</td><td>${tb.SB || 0}</td><td>${tb.AB ? r3(Sim.OPS(tb)) : '-'}</td><td>${wrcT != null ? wrcT : '-'}</td><td>${Math.round(war * 10) / 10}</td></tr></table></div>`;
    const pitTab = `<div class="tbl-scroll"><table class="lg x-box"><tr><th>${lg.on ? "시즌" : "연도"}</th><th>경기</th><th>승</th><th>패</th><th>세</th><th>홀</th><th>이닝</th><th>ERA</th><th>삼진</th><th>WAR</th></tr>
      ${rows.filter(r => r.p && r.p.outs).map(r => `<tr><td>${yr(r)}</td><td>${r.p.G}</td><td>${r.p.W}</td><td>${r.p.L}</td><td>${r.p.SV}</td><td>${r.p.HLD}</td><td>${ipT(r.p)}</td><td>${f2(Sim.ERA(r.p))}</td><td>${r.p.K}</td><td>${r.war != null ? r.war : '-'}</td></tr>`).join('')}
      <tr class="x-tot"><td>통산</td><td>${tp.G || 0}</td><td>${tp.W || 0}</td><td>${tp.L || 0}</td><td>${tp.SV || 0}</td><td>${tp.HLD || 0}</td><td>${tp.outs ? ipT(tp) : '0'}</td><td>${tp.outs ? f2(Sim.ERA(tp)) : '-'}</td><td>${tp.K || 0}</td><td>${showB ? '' : Math.round(war * 10) / 10}</td></tr></table></div>`;
    const champs = rows.filter(r => r.champ).map(r => r.year), titles = rows.flatMap(r => r.titles.map(t => `${r.year} ${t}`));
    const fnow = lg.cur.fut && lg.cur.fut.stats[id], futRows = R.seasons.filter(x => x.fb || x.fp).map(x => ({ year: x.year, b: x.fb, p: x.fp })).concat(fnow && !done ? [{ year: lg.cur.year, b: fnow.b, p: fnow.p, now: true }] : []);
    const isOwn = (lg.own || []).indexOf(id) >= 0, canRetire = !p.filler && (X.mode !== 'on' ? ((p.card && lg.cards[id]) || isOwn) : isOwn) && lg.cur.phase !== 'post';   // 71차: 원래 구단 선수도 · 2026-12-15: 랭킹전은 기존 선수만 내보내기
    sheet(`<div class="row" style="gap:10px;align-items:center"><canvas class="x-av" width="16" height="16" data-av="${a.av}" data-color="${esc(a.color)}" style="width:52px;height:52px"></canvas>
        <div style="flex:1"><b style="font-size:17px">${esc(p.name)}</b><div class="tiny muted">${esc(M.isCloser(p) ? '마무리' : M.POS_KO[p.pos] || p.pos)} · ${esc(lg.club.name)} · ${R.seasons.length}시즌${p.filler ? ' · 생성 선수' : ''}</div></div>
        <div class="x-card-ovr big"><b class="num">${p.ovr || M.dispOvr(p.r, p.pos)}</b><i>OVR</i></div></div>
      ${lg.G && window.Mgr && Mgr.recent ? Mgr.recent(lg, id, 'x-h4') : ''}
      <h4 class="x-h4">우승 · 수상</h4>
      ${champs.length || titles.length ? `<div class="stamps sm">${champs.map(y => `<span class="stamp gold">🏆 ${y} 우승</span>`).join('')}${titles.map(t => `<span class="stamp ${/MVP|골든/.test(t) ? 'gold' : ''}">${esc(t)}</span>`).join('')}</div>` : '<div class="tiny muted">아직 없음</div>'}
      ${showB ? `<h4 class="x-h4">타격 기록</h4>${batTab}` : ''}${showP ? `<h4 class="x-h4">투구 기록</h4>${pitTab}` : ''}
      ${futRows.length ? `<h4 class="x-h4">🌱 퓨처스 (2군)</h4><div class="tiny">${futRows.map(r => `${r.year}${r.now ? ' 진행' : ''}: ${[batLine(r.b), pitLine(r.p)].filter(Boolean).join(' / ') || '출전 없음'}`).join('<br>')}</div>` : ''}
      ${rows.length || futRows.length ? '' : '<div class="tiny muted" style="margin-top:8px">아직 이 모드에서 뛴 기록이 없다.</div>'}
      <div class="row" style="gap:8px;margin-top:14px"><button class="btn small" data-act="x-pinfo" data-m="lg" data-v="${esc(id)}" data-s="-" style="flex:1">🃏 카드 보기</button><button class="btn small" data-act="x-close-btn" style="flex:1">닫기</button></div>
      ${canRetire && X.mode === 'on' ? `<button class="btn small ghost block" data-act="x-retire" data-v="${esc(id)}" data-own="1" style="margin-top:8px">🗑️ 구단에서 내보내기 <span class="tiny muted">(빈자리는 다른 선수로 채운다 · 되돌릴 수 없다)</span></button>` : canRetire && lg.G ? `<button class="btn small ghost block" data-act="m-retask" data-v="${esc(id)}" style="margin-top:8px">👋 은퇴를 제안하기 <span class="tiny muted">(선수가 받아들여야 은퇴한다)</span></button>` : canRetire ? `<button class="btn small ghost block" data-act="x-retire" data-v="${esc(isOwn ? id : p.card)}" ${isOwn ? 'data-own="1"' : ''} style="margin-top:8px">👋 현역 은퇴시키기 <span class="tiny muted">(${isOwn ? '구단에서 빠지고 신인은 오지 않는다' : '보관함에서 다시 쓸 수 있다'} · 은퇴식에서 영구결번 지정)</span></button>` : ''}`);
  }
  // ---------- 은퇴식 · 영구결번 (구단 레전드) ----------
  function legendStat(lg, id) {
    const L = M.legendLine(lg, id), b = L.b, p = L.p, bits = [];
    if (b.PA) bits.push(`${b.G}경기 타율 ${r3(Sim.AVG(b))} ${b.H}안타 ${b.HR}홈런 ${b.RBI}타점`);
    if (p.outs) bits.push(`${p.G}경기 ${p.W}승 ${p.L}패${p.SV ? ` ${p.SV}세이브` : ''} ERA ${f2(Sim.ERA(p))}`);
    return { txt: bits.join(' / ') || '1군 기록 없음', yrs: L.from ? `${L.from}~${L.to}` : '', champ: L.champ };
  }
  function retireSheet(ids, title) {
    const lg = league(), R = (lg.retired || []).filter(x => ids.includes(x.id)), L = lg.legends || [];
    if (!R.length) return;
    sheet(`<h3>👋 ${esc(title || '은퇴식')}</h3><div class="tiny muted" style="margin-bottom:8px">우리 구단에 남긴 기록. 영구결번으로 지정하면 그 번호는 아무도 달 수 없고, 지난 시즌 탭에 구단 레전드로 남는다.</div>
      ${R.map(r => { const s = legendStat(lg, r.id), on = L.some(x => x.id === r.id), taken = !on && L.find(x => x.num === r.num);
        return `<div class="x-ret ${on ? 'on' : ''}"><canvas class="x-av" width="16" height="16" data-av="${+r.av || 1}" data-color="${esc(r.color || lg.club.color)}"></canvas>
          <div style="flex:1;min-width:0"><div><b>${esc(r.name)}</b> <span class="x-retnum num">${r.num != null ? r.num : '-'}</span> <span class="tiny muted">${esc(M.POS_KO[r.pos] || r.pos)} · ${r.age + (r.own ? 1 : 0)}세 은퇴${s.yrs ? ` · ${s.yrs}` : ''}${s.champ ? ` · 🏆${s.champ}` : ''}</span></div>
          <div class="tiny">${esc(s.txt)}</div></div>
          ${on ? `<button class="btn small" data-act="x-retnum" data-v="${esc(r.id)}" data-on="0" data-ids="${esc(ids.join(','))}">✓ 영구결번</button>` : taken ? `<span class="tiny muted">${r.num}번은<br>${esc(taken.name)}</span>` : r.num == null ? '' : `<button class="btn small go" data-act="x-retnum" data-v="${esc(r.id)}" data-on="1" data-ids="${esc(ids.join(','))}">🏅 ${r.num}번 영구결번</button>`}</div>`; }).join('')}
      <button class="btn block" data-act="x-close-btn" style="margin-top:12px">닫기</button>`);
  }
  function legendsHTML(lg) {
    const L = lg.legends || [], R = (lg.retired || []).slice().reverse();
    if (!L.length && !R.length) return '';
    return `<div class="panel"><h3>🏅 구단 레전드 · 영구결번</h3>
      ${L.length ? `<div class="x-legends">${L.slice().sort((a, b) => a.num - b.num).map(x => { const s = legendStat(lg, x.id); return `<div class="x-legend"><b class="num">${x.num}</b><span>${esc(x.name)}</span><i class="tiny muted">${s.yrs || x.year}${s.champ ? ` · 🏆${s.champ}` : ''}</i></div>`; }).join('')}</div>` : '<div class="small muted">아직 영구결번이 없다.</div>'}
      ${R.length ? `<button class="btn small block" data-act="x-retlist" style="margin-top:8px">은퇴 선수 ${R.length}명 · 영구결번 지정 ›</button>` : ''}</div>`;
  }
  // ---------- 시즌 리포트 (포스트시즌까지 끝난 뒤) ----------
  const LOOK_KO = { grow: ['📈', '성장'], hold: ['⭐', '최고 기량'], down: ['📉', '노쇠'], risk: ['⚠️', '은퇴 위기'] };
  function reportHTML(lg) {
    const R = M.seasonReport(lg); if (!R) return '';
    const who = (x, line) => x ? `<div class="x-rep-who"><b>${esc(x.name)}</b> <span class="tiny muted">${esc(M.POS_KO[x.pos] || x.pos)}${x.war != null ? ` · WAR ${x.war}` : ''}</span><div class="tiny">${line(x)}</div></div>` : '<div class="tiny muted">-</div>';
    const g = R.mgr && R.mgr.year === R.year ? `${R.mgr.ok ? '✔ 달성' : '✘ 실패'} (${GOAL_KO[R.mgr.goal]})` : '';
    const fb = R.farm.filter(x => (x.b && x.b.PA) || (x.p && x.p.outs)).map(x => `<div class="tiny">🌱 <b>${esc(x.name)}</b> ${[batLine(x.b), pitLine(x.p)].filter(Boolean).join(' / ')}</div>`).join('');
    const look = k => R.look.filter(x => x.k === k);
    const lk = k => look(k).length ? `<div class="x-look ${k}"><b class="small">${LOOK_KO[k][0]} ${LOOK_KO[k][1]} ${look(k).length}명</b><div class="tiny">${look(k).map(x => `${esc(x.name)} <i class="muted">${x.age}세${x.farm ? '·2군' : ''}</i>`).join(' · ')}</div></div>` : '';
    return `<div class="panel x-report"><h3>📋 ${R.year} 시즌 리포트</h3>
      <div class="x-trophy-sum" style="margin:6px 0 10px"><div><span class="tiny">정규시즌</span><b class="num">${R.rank}위</b><span class="tiny muted">${R.w}승 ${R.l}패${R.t ? ` ${R.t}무` : ''} · 득실 ${R.rs - R.ra > 0 ? '+' : ''}${R.rs - R.ra}</span></div>
        <div class="${R.post === '한국시리즈 우승' ? 'gold' : ''}"><span class="tiny">가을야구</span><b class="small">${esc(R.post)}</b>${g ? `<span class="tiny muted">목표 ${g}</span>` : ''}</div>
        ${R.fut ? `<div><span class="tiny">🌱 퓨처스</span><b class="num">${R.fut.rank}위</b><span class="tiny muted">${R.fut.w}승 ${R.fut.l}패</span></div>` : ''}</div>
      <div class="x-rep-grid"><div><span class="tiny muted">🏅 팀 MVP</span>${who(R.mvp, x => [batLine(x.b), pitLine(x.p)].filter(Boolean).join(' / '))}</div>
        <div><span class="tiny muted">🏏 최고 타자</span>${who(R.bat, x => batLine(x.b))}</div><div><span class="tiny muted">🎯 최고 투수</span>${who(R.pit, x => pitLine(x.p))}</div></div>
      ${fb ? `<h4 class="x-h4">퓨처스에서 뛴 선수</h4>${fb}` : ''}
      <h4 class="x-h4">다음 시즌 전망</h4>${lk('grow')}${lk('hold')}${lk('down')}${lk('risk')}${R.look.length ? '' : '<div class="tiny muted">보관함 카드가 없다.</div>'}
      <div class="tiny muted" style="margin-top:6px">은퇴 위기: 다음 시즌 ${M.MB.age.retire}세가 되거나, ${M.MB.age.dropAge}세 이후 최고 OVR보다 ${M.MB.age.drop - 4} 넘게 떨어진 선수.</div></div>`;
  }
  // 다음 시즌 시작 뒤: 오프시즌 변화 (나이 먹고 자라거나 늙은 정도, 은퇴)
  function offSheet() {
    const lg = league(), O = lg && lg.cur.off; if (!O) return;
    const up = O.ch.filter(x => x.d > 0), dn = O.ch.filter(x => x.d < 0).reverse(), row = x => `<div class="x-offrow"><span>${esc(x.name)} <i class="tiny muted">${x.age}세${x.farm ? ' · 2군' : ''}</i></span><b class="num ${x.d > 0 ? 'x-okline' : 'x-warn'}">${x.from} → ${x.to} (${x.d > 0 ? '+' : ''}${x.d})</b></div>`;
    sheet(`<h3>🗓️ ${O.year + 1} 시즌 준비 · 오프시즌 변화</h3>
      ${up.length ? `<h4 class="x-h4">📈 성장 ${up.length}명</h4>${up.map(row).join('')}` : ''}${dn.length ? `<h4 class="x-h4">📉 노쇠 ${dn.length}명</h4>${dn.map(row).join('')}` : ''}
      ${!up.length && !dn.length ? '<div class="small muted">능력치가 바뀐 선수가 없다.</div>' : ''}
      ${O.gone.length ? `<h4 class="x-h4">👋 은퇴 ${O.gone.length}명</h4><div class="small">${O.gone.map(g => `${esc(g.name)} (${g.age}세)`).join(', ')}</div><button class="btn small go block" data-act="x-retlist" data-ids="${esc(O.gone.map(g => g.id).join(','))}" style="margin-top:6px">🏅 은퇴식 · 영구결번 지정</button>` : ''}
      <button class="btn block" data-act="x-close-btn" style="margin-top:12px">새 시즌 시작</button>`);
  }
  // ---------- 지난 시즌 (원작 시상 화면 그대로) ----------
  function histPanel(hist, st, tn, label) {
    if (!hist.length) return '<div class="panel small muted">아직 끝난 시즌이 없다.</div>';
    return hist.slice().reverse().map(h => `<div class="panel"><h3>${esc(label(h))}</h3>
      <div class="small">🏆 우승 <b>${esc(h.championName)}</b> · 우리 구단 ${h.myRank}위 (${esc(h.myRec)})</div>
      ${h.post && h.post.length && h.post[0].score ? `<div class="small" style="margin-top:8px">${h.post.map(r => `${esc(r.name)}: <b>${esc(tn(r.win))}</b> ${esc(r.score)} <span class="muted">vs ${esc(tn(r.lose))}</span>`).join('<br>')}</div>` : ''}
      ${h.awards ? `<details class="aw-gg" style="margin-top:10px"><summary class="small">시상 보기</summary>${G().awardsHTML(st, h.awards)}</details>` : ''}</div>`).join('');
  }
  // ---------- 감독 커리어: 구단주 목표 · 신뢰도 · 20시즌 감독 은퇴 ----------
  const GOAL_KO = { champ: '한국시리즈 우승', ks: '한국시리즈 진출', ps: '가을야구 진출', half: '5할 승률' };
  function mgrHTML(lg) {
    const Mg = lg.mgr || { trust: 60, log: [] }, n = Mg.log.length, cur = lg.cur, last = Mg.log[n - 1], done = cur.phase === 'done';
    const yr = done ? n : n + 1, tr = Mg.trust, col = tr >= 70 ? '#16a34a' : tr >= 40 ? '#d97706' : '#dc2626';
    const res = done && last && last.year === cur.year ? `<div class="small ${last.ok ? 'x-okline' : 'x-warn'}" style="margin-top:4px">${last.ok ? '✔ 목표 달성' : '✘ 목표 실패'} (${GOAL_KO[last.goal]}) · 신뢰도 ${last.d > 0 ? '+' : ''}${last.d}</div>` : '';
    return `<div class="panel x-mgr"><div class="row" style="align-items:center;gap:8px"><b>👔 감독 ${yr}년차</b><span class="tiny muted">/ ${M.MB.mgr.seasons}시즌</span><span class="spacer"></span><span class="small">신뢰도 <b style="color:${col}">${tr}</b></span></div>
      <div class="x-trust"><i style="width:${tr}%;background:${col}"></i></div>
      <div class="small" style="margin-top:4px">구단주 목표 <b>${esc(GOAL_KO[done && last ? last.goal : cur.goal] || '가을야구 진출')}</b>${tr < 25 ? ' <span class="x-warn">— 구단주가 불만이 많다</span>' : ''}</div>${res}</div>`;
  }
  function mgrRetireHTML(lg) {
    const L = (lg.mgr || { log: [] }).log, w = L.reduce((a, x) => a + x.w, 0), l = L.reduce((a, x) => a + x.l, 0);
    const champ = L.filter(x => x.champ).length, ps = L.filter(x => x.rank <= 5).length, ok = L.filter(x => x.ok).length;
    return `<div class="panel reveal champ-banner mine"><div class="tiny muted">${L.length}시즌 감독 생활 끝</div><div class="champ-name">👔 감독 은퇴</div>
      <div class="x-trophy-sum" style="margin:10px 0"><div class="gold"><span class="tiny">🏆 우승</span><b class="num">${champ}</b></div><div><span class="tiny">통산</span><b class="num">${w}승</b><span class="tiny muted">${l}패 · 승률 ${w + l ? (w / (w + l)).toFixed(3).slice(1) : '-'}</span></div><div><span class="tiny">🍂 가을야구</span><b class="num">${ps}</b><span class="tiny muted">목표 달성 ${ok}/${L.length}</span></div></div>
      <div class="x-mgr-seasons">${L.map(x => `<span class="${x.champ ? 'champ' : x.rank <= 5 ? 'ps' : ''}"><i>${x.year}</i><b class="num">${x.w}-${x.l}</b><i>${x.champ ? '🏆' : x.rank + '위'}</i></span>`).join('')}</div>
      <div class="small">최종 신뢰도 ${lg.mgr.trust} · 새 감독으로 다시 시작하면 이 감독 기록은 보관함의 '명예의 전당' 아래 '역대 감독'에 남는다.</div>
      <button class="btn go block" data-act="x-lg-reset" style="margin-top:10px">🔄 새 감독으로 다시 시작</button></div>`;
  }
  // ---------- 구단 기록실: 우리 구단 통산 순위 · 한 시즌 최고 (이번 시즌 기록도 더해서) ----------
  function clubBookHTML(lg) {
    const C = M.clubInit(lg), cur = lg.cur, add = (a, b) => { const o = Object.assign({}, a); for (const k in b) if (typeof b[k] === 'number') o[k] = (o[k] || 0) + b[k]; return o; };
    const car = {}; for (const id in C.car) car[id] = { name: C.car[id].name, b: C.car[id].b, p: C.car[id].p, from: C.car[id].from, to: C.car[id].to };
    if (cur.phase !== 'done') for (const id in cur.stats) { const s = cur.stats[id]; if (s.t !== lg.my) continue; const e = car[id] || (car[id] = { name: (M.lgPlayer(lg, id) || {}).name || id, b: {}, p: {}, from: cur.year }); e.b = add(e.b, s.b); e.p = add(e.p, s.p); e.to = cur.year; }
    const list = Object.values(car); if (!list.length) return '';
    const r3 = x => x.toFixed(3).slice(1);
    const board = (t, f, fmt, ok) => { const top = list.filter(x => (ok ? ok(x) : true) && f(x) > 0).sort((a, b) => f(b) - f(a)).slice(0, 5); return top.length ? `<div class="x-book"><b class="small">${t}</b>${top.map((x, i) => `<div class="tiny"><span>${i + 1}. ${esc(x.name)}</span><b class="num">${fmt(f(x))}</b></div>`).join('')}</div>` : ''; };
    const hi = (k, b) => x => (b ? x.b : x.p)[k] || 0;
    const careers = [board('홈런', hi('HR', 1), v => v), board('안타', hi('H', 1), v => v), board('타점', hi('RBI', 1), v => v), board('도루', hi('SB', 1), v => v),
      board('타율 (1000타석+)', x => x.b.AB ? x.b.H / x.b.AB : 0, r3, x => (x.b.PA || 0) >= 1000), board('승', hi('W'), v => v), board('세이브', hi('SV'), v => v), board('탈삼진', hi('K'), v => v),
      board('평균자책점 (300이닝+)', x => x.p.outs ? 100 - x.p.ER * 27 / x.p.outs : 0, v => (100 - v).toFixed(2), x => (x.p.outs || 0) >= 900)].join('');
    const best = (C.best || []).slice(), one = (t, f) => { const top = best.filter(x => f(x) > 0).sort((a, b) => f(b) - f(a)).slice(0, 3); return top.length ? `<div class="x-book"><b class="small">${t}</b>${top.map(x => `<div class="tiny"><span>${esc(x.name)} <i class="muted">${x.year}</i></span><b class="num">${f(x)}</b></div>`).join('')}</div>` : ''; };
    const seasons = [one('홈런', x => x.b.HR || 0), one('안타', x => x.b.H || 0), one('타점', x => x.b.RBI || 0), one('도루', x => x.b.SB || 0), one('승', x => x.p.W || 0), one('세이브', x => x.p.SV || 0), one('탈삼진', x => x.p.K || 0)].join('');
    return `<div class="panel"><h3>📖 구단 기록실 <span class="tiny muted">${esc(lg.club.name)}에서 뛴 기록 (이 리그)</span></h3><h4 class="x-h4">통산</h4><div class="x-books">${careers}</div>${seasons ? `<h4 class="x-h4">한 시즌 최고</h4><div class="x-books">${seasons}</div>` : ''}</div>`;
  }
  function lgHist(lg) {   // 맨 위: 우리 구단 우승 횟수 (한국시리즈 · 정규시즌 1위 · 가을야구 진출)
    const H = lg.hist, ks = H.filter(h => h.champion === lg.my), reg = H.filter(h => (h.stand[0] || {}).id === lg.my), ps = H.filter(h => h.myRank && h.myRank <= 5);
    const top = `<div class="panel"><h3>${esc(lg.club.emblem)} ${esc(lg.club.name)} 우승 기록 <span class="tiny muted">${H.length}시즌</span></h3>
      <div class="x-trophy-sum"><div class="gold"><span class="tiny">🏆 한국시리즈 우승</span><b class="num">${ks.length}</b><span class="tiny muted">${ks.map(h => h.year).join(' · ') || '-'}</span></div>
        <div><span class="tiny">🥇 정규시즌 1위</span><b class="num">${reg.length}</b><span class="tiny muted">${reg.map(h => h.year).join(' · ') || '-'}</span></div>
        <div><span class="tiny">🍂 가을야구 진출</span><b class="num">${ps.length}</b></div></div></div>`;
    return top + (X.mode === 'ol' ? olHofHTML(lg) : '') + legendsHTML(lg) + clubBookHTML(lg) + histPanel(H, lgFake(lg), id => lgTeamName(lg, id), h => `${h.year} · ${h.season}시즌${h.champion === lg.my ? ' 🏆' : ''}`);
  }

  // ================================================================
  // 화면 진입점 · 이벤트
  // ================================================================
  // ================================================================
  // 관전 픽셀 경기장 (원작 홈 화면 픽셀 그림체). 결과는 엔진이 정하고, 그림은 그 결과를 보여준다
  // ================================================================
  //   위치는 160×136 좌표로 정하고, 그릴 때 1.5배(240×204 캔버스). 선수는 픽셀 하나를 2×2로
  const PF = { W: 240, H: 204, K: 1.5, PX: 2, R: 3 };   // R: 실제 캔버스는 3배(720×612) — 글씨·얼굴을 선명하게
  const PT = { HOME: [80, 120], B1: [111, 90], B2: [80, 60], B3: [49, 90], MOUND: [80, 93] };
  const BASES = [PT.HOME, PT.B1, PT.B2, PT.B3, PT.HOME];
  const FPOS = { P: [80, 93], C: [80, 128], '1B': [108, 82], '2B': [96, 66], SS: [64, 66], '3B': [52, 82], LF: [38, 44], CF: [80, 30], RF: [122, 44] };
  // 몸통만 (머리는 야구카드 초상화 얼굴을 그대로 올린다) — W 유니폼, C 팀 색 줄, N 바지, S 피부(팔), G 글러브, B 배트
  const SPRP = {
    stand: ['.WCWW...', 'GWCWWS..', '.WCWW...', '..NNN...', '..N.N...', '.NN.NN..'],
    run1: ['.WCWWS..', 'SWCWW...', '..CWW...', '..NNN...', '.N...N..', 'N.....N.'],
    run2: ['SWCWW...', '.WCWWS..', '..CWW...', '..NNN...', '..NN....', '...N....'],
    pitSet: ['.WWCW...', 'GWWCW...', '.WWCW...', '..NNN...', '..N.N...', '.NN.NN..'],
    pitThrow: ['.WWCWWSS', 'GWWCW...', '..WCW...', '..NNN...', '.N...N..', 'N.....N.'],
    batUp: ['.WCWW.B.', 'SWCWW.B.', '.WCWWSB.', '..NNN...', '..N.N...', '.NN.NN..'],
    batSwing: ['BBBCWW..', '..WCWWS.', '.WCWW...', '..NNN...', '.N...N..', 'NN...NN.'],
    catcher: ['GWCWW...', '.WCWWW..', '.NN.NN..', 'NN..NN..'],
    ump: ['.KKK....', 'KKKK....', '.SSS....', '.KKKK...', 'KKKKK...', '.KK.KK..', 'KK..KK..'],
    // 하이라이트 플레이 동작: 뜬공·송구 받기(글러브 위로) · 땅볼 잡기(웅크림) · 슬라이딩 · 홈런 세리머니 · 베이스 심판 아웃/세이프
    catchHi: ['G.WCWW..', 'GWWCWWS.', '.WCWW...', '..NNN...', '..N.N...', '.NN.NN..'],
    catchLo: ['.WCWW...', 'GWCWWS..', 'NNNNN...', 'N...N...'],
    slide: ['SWCWWW..', 'NNNNWW..', '........'],
    dive: ['..NWWWSG', 'NNNWCWW.', 'N.......'],   // 몸을 날려 잡기 (글러브를 앞으로)
    jump: ['G.WCW...', '.WWCWWS.', '..WCW...', '..NNN...', '.NN.NN..', '........', '........'],   // 펜스 앞 점프 (발이 땅에서 떨어진다)
    cheer: ['S.WCW.S.', 'SWWCWWS.', '.WCWW...', '..NNN...', '.N...N..', 'N.....N.'],
    umpOut: ['.KKK.S..', 'KKKK.K..', '.SSSK...', '.KKKK...', 'KKKKK...', '.KK.KK..', 'KK..KK..'],
    umpSafe: ['.KKK....', 'KKKK....', '.SSS....', 'SKKKKKS.', '.KKKKK..', '.KK.KK..', 'KK..KK..'],
  };
  // 주심 (사용자 요청 — 잘 보이게): 검은 모자·마스크 · 남색 상의 · 회색 바지. 포수 옆 어깨 너머로 본다
  SPRP.umpB = ['.KKK....', '.MSM....', '.MMM....', 'UUUUU...', 'SUUUUS..', '.UUUU...', '.YYYY...', '.YY.YY..', '.KK.KK..'];
  const UMP = { K: '#111827', M: '#374151', S: '#f1c9a5', U: '#1e3a5f', Y: '#9ca3af' };
  SPRP.umpOut.ump = SPRP.umpSafe.ump = SPRP.umpB.ump = 1;   // 심판 그림은 머리가 그림 안에 있다
  const HEAD0 = ['..HHH...', '.HHHH...', '.RSSS...'];   // 얼굴이 없을 때 기본 머리
  const sx = x => Math.round(x * PF.K), sy = y => Math.round(y * PF.K);
  const shadeHex = (hex, k) => { const n = parseInt((/^#[0-9a-f]{6}$/i.test(hex || '') ? hex : '#3d4a5c').slice(1), 16); const f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
  function sprPal(team, home) { const U = (X.uniMap && X.uniMap[team + (home ? 'H' : 'A')]) || (team === '#26272b' ? null : aiUni(team, home)); return { H: team, R: '#1b1b1b', C: U ? U.C : team, N: U ? U.N : shadeHex(team, 0.55), W: U ? U.W : home ? '#f4f1ea' : '#bcc3cd', P: U ? U.P : team, pat: U ? U.pat : 'plain', S: '#f1c9a5', G: '#7a4a2a', B: '#d9b26b', K: '#26272b' }; }
  // 유니폼 디자인을 몸통 픽셀에 입힌다 (W = 상의 바탕, C = 배색, P = 핀 줄). 무늬·자세별로 한 번만 만든다
  const patCache = new Map();
  function patRows(rows, pat) {
    if (!pat || pat === 'plain') return rows;
    const key = pat + '|' + rows.join('/'); if (patCache.has(key)) return patCache.get(key);
    const body = rows.map((r, j) => /W/.test(r) ? j : -1).filter(j => j >= 0);
    const out = rows.map((r, j) => {
      const k = body.indexOf(j); if (k < 0) return r;
      const a = r.split(''), ws = a.map((ch, i) => ch === 'W' || ch === 'C' ? i : -1).filter(i => i >= 0), lo = Math.min(...ws), hi = Math.max(...ws), mid = (lo + hi) / 2;
      return a.map((ch, i) => {
        if (ch !== 'W' && ch !== 'C') return ch;
        if (pat === 'pin') return ch === 'C' ? 'C' : i % 2 ? 'P' : 'W';
        if (pat === 'raglan') return k === 0 ? 'C' : 'W';
        if (pat === 'sleeve') return i === lo || i === hi ? 'C' : 'W';
        if (pat === 'hoop') return k === 1 ? 'C' : 'W';
        if (pat === 'split') return i < mid ? 'C' : 'W';
        if (pat === 'pane') return ch === 'C' ? 'C' : i % 2 || k === 1 ? 'P' : 'W';
        if (pat === 'vest') return i === lo || i === hi ? 'W' : 'C';
        if (pat === 'band2') return k === 0 || k === 2 ? 'C' : 'W';
        if (pat === 'sash') return i - lo === k ? 'C' : 'W';
        if (pat === 'center') return Math.abs(i - mid) <= 0.5 ? 'C' : 'W';
        return ch;
      }).join('');
    });
    patCache.set(key, out); return out;
  }
  // 선수 한 명: 야구카드 초상화(drawAvatar) 얼굴을 머리로, 팔 피부색도 초상화와 같게
  const palCache = new Map();
  function faceOf(seed) { let s = (seed * 9301 + 49297) % 233280; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280; const skin = ['#f1c9a5', '#e0ac85', '#c98e64', '#a86f4c'][Math.floor(rnd() * 4)], hair = ['#1b1b1b', '#3b2618', '#5a3a22'][Math.floor(rnd() * 3)]; return { skin, hair }; }
  function playerPal(p, team, home) {
    if (!p) return sprPal(team, home);
    const key = p.id + '|' + team + '|' + home; if (palCache.has(key)) return palCache.get(key);
    const vc = p.card ? vault().cards.find(c => c.id === p.card) : null;
    const seed = vc ? (+vc.avatar || 1) : (M._t.hash(p.id) % 99991) + 1, cap = vc ? (vc.color || team) : team, f = faceOf(seed);
    const head = document.createElement('canvas'); G().drawAvatar(head, seed, cap);
    const pal = Object.assign(sprPal(team, home), { H: cap, R: f.hair, S: f.skin, head });
    palCache.set(key, pal); return pal;
  }
  // cx, fy: 160 좌표의 가운데·발끝
  function drawSpr(c, rows, cx, fy, pal, flip, alpha) {
    const P = PF.PX, R = PF.R, isU = rows === SPRP.ump || !!rows.ump, noFace = !pal.head && !isU;
    if (!isU) rows = patRows(rows, pal.pat);
    if (noFace) rows = HEAD0.concat(rows);
    const h = rows.length, x0 = sx(cx) - 4 * P, y0 = sy(fy) - h * P;
    c.globalAlpha = alpha == null ? 1 : alpha;
    c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(x0 + P, sy(fy) - 1, 6 * P, 2);   // 그림자
    rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[flip ? row.length - 1 - i : i]; if (ch !== '.') { c.fillStyle = pal[ch] || '#000'; c.fillRect(x0 + i * P, y0 + j * P, P, P); } } });
    if (pal.head && !isU) {   // 머리: 초상화 16×13칸을 실제 픽셀 2배로 (몸통 위에 살짝 겹쳐)
      // 지금 변환(확대 카메라 포함)을 따라 화면 자리·크기를 잡는다 (카메라가 없으면 예전과 같다)
      const m = c.getTransform(), zs = m.a / R, hw = 16 * 1.75 * zs, hh = 13 * 1.75 * zs,   /* 168차: 머리 조금 작게 (2 → 1.75) */ mx = Math.round((x0 + (flip ? 4.5 : 3.5) * P) * m.a + m.e - hw / 2), my = Math.round(y0 * m.d + m.f - hh + 4 * zs);
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false; c.globalAlpha = alpha == null ? 1 : alpha;
      c.drawImage(pal.head, 0, 0, 16, 13, mx, my, hw, hh); c.restore();
    }
    c.globalAlpha = 1;
  }
  // 관중 (사용자 요청): 관중석에 사람(머리 + 옷 색)을 빽빽하게. 자리마다 고정 난수라 매번 같은 모습 [기본값 M9]
  const CROWD = ['#ef4444', '#f59e0b', '#fde68a', '#3b82f6', '#1d4ed8', '#f4f1ea', '#10b981', '#a855f7', '#ec4899', '#111827', '#f97316', '#e5e7eb'];
  function drawCrowd(c, hx, hy, rIn, W, H, u) {   // u: 한 사람 크기 (그림 좌표). 홈에서 rIn 밖이 관중석
    for (let y = u; y < H; y += u * 1.25) for (let x = u * ((Math.floor(y / u) % 2) ? 0.5 : 1); x < W; x += u * 1.1) {
      const d = Math.hypot(x - hx, hy - y); if (d < rIn + u * 0.8) continue;
      const hsh = ((Math.floor(x * 7.3) * 73856093) ^ (Math.floor(y * 5.1) * 19349663)) >>> 0; if (hsh % 100 < 12) continue;   // 빈자리 조금
      c.fillStyle = CROWD[hsh % CROWD.length]; c.fillRect(x - u * 0.42, y - u * 0.05, u * 0.84, u * 0.6);
      c.fillStyle = (hsh >> 8) % 5 === 0 ? '#8d5a3b' : '#f1c9a5'; c.fillRect(x - u * 0.25, y - u * 0.5, u * 0.5, u * 0.45);
      if ((hsh >> 4) % 4 === 0) { c.fillStyle = (hsh >> 6) % 2 ? '#111827' : CROWD[(hsh >> 10) % CROWD.length]; c.fillRect(x - u * 0.3, y - u * 0.62, u * 0.6, u * 0.18); }   // 모자
    }
  }
  let pfBG = null;
  function fieldBG() {   // 한 번만 그려 두는 배경
    if (pfBG) return pfBG;
    const cv = document.createElement('canvas'); cv.width = PF.W; cv.height = PF.H; const c = cv.getContext('2d');
    const hx = sx(PT.HOME[0]), hy = sy(PT.HOME[1]), RF = 112 * PF.K, img = c.createImageData(PF.W, PF.H), D = img.data;
    const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const C = { g1: hex('#3f8f4f'), g2: hex('#4c9e5c'), f1: hex('#367f45'), f2: hex('#3f8a4d'), wall: hex('#2a6b42'), pad: hex('#1f5434'), top: hex('#d4a52f'), st1: hex('#5b6b8c'), st2: hex('#6f7e9c'), st3: hex('#8c97b0'), dirt: hex('#c9915a'), warn: hex('#b98450') };
    const mx = sx(PT.MOUND[0]), my = sy(PT.MOUND[1]);
    for (let y = 0; y < PF.H; y++) for (let x = 0; x < PF.W; x++) {
      const dx = x - hx, dy = hy - y, d = Math.hypot(dx, dy), fair = dy > 0 && Math.abs(dx) <= dy + 1;
      let col;
      if (d > RF + 10) { const r = Math.floor((d - RF) / 4); col = (x + r) % 4 === 0 ? C.st3 : r % 2 ? C.st1 : C.st2; }   // 관중석 (층·사람 점)
      else if (d > RF + 2) col = C.wall; else if (d > RF) col = C.top;   // 펜스 · 노란 윗줄
      else if (d > RF - 7 && dy > 0) col = C.warn;   // 경고 트랙
      else { const band = (Math.floor((x + y) / 14) + Math.floor((x - y + 400) / 14)) % 2; col = fair ? (band ? C.g1 : C.g2) : (band ? C.f1 : C.f2); }   // 잔디 체크 무늬
      // 내야 흙: 마운드 중심 원(베이스 너머까지) · 페어 지역만
      if (d <= RF - 7 && Math.hypot(x - mx, y - my) < 50 && dy > -4 && Math.abs(dx) <= dy + 6) col = C.dirt;
      const i = (y * PF.W + x) * 4; D[i] = col[0]; D[i + 1] = col[1]; D[i + 2] = col[2]; D[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    drawCrowd(c, hx, hy, RF + 10, PF.W, PF.H, 4);
    // 안쪽 잔디 다이아몬드 + 베이스 길 흙
    const P = p => [sx(p[0]), sy(p[1])];
    c.fillStyle = '#4c9e5c'; c.beginPath(); const g = [[80, 112], [104, 90], [80, 67], [56, 90]].map(P); c.moveTo(...g[0]); g.slice(1).forEach(q => c.lineTo(...q)); c.closePath(); c.fill();
    c.fillStyle = '#c9915a'; c.beginPath(); c.arc(mx, my, 7, 0, 7); c.fill(); c.beginPath(); c.arc(hx, hy, 10, 0, 7); c.fill();
    c.fillStyle = '#e3b07a'; c.fillRect(mx - 2, my - 1, 4, 2);   // 투수판
    // 파울라인 · 타석 · 베이스
    c.fillStyle = '#ffffff'; for (let k = 0; k < 175; k++) { c.fillRect(hx + k, hy - k, 1, 1); c.fillRect(hx - k, hy - k, 1, 1); }
    c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1; c.strokeRect(hx - 13.5, hy - 6.5, 8, 12); c.strokeRect(hx + 5.5, hy - 6.5, 8, 12);
    [PT.B1, PT.B2, PT.B3].forEach(p => { const [x, y] = P(p); c.fillStyle = '#ffffff'; c.fillRect(x - 2, y - 2, 5, 5); });
    c.beginPath(); c.moveTo(hx - 3, hy - 2); c.lineTo(hx + 3, hy - 2); c.lineTo(hx + 3, hy + 1); c.lineTo(hx, hy + 3); c.lineTo(hx - 3, hy + 1); c.closePath(); c.fill();
    pfBG = cv; return cv;
  }
  function basePos(s) { s = Math.max(0, Math.min(4, s)); const i = Math.min(3, Math.floor(s)), f = s - i, a = BASES[i], b = BASES[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
  const lerp = (a, b, t) => a + (b - a) * t, ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  function hitTarget(an, dir) {
    const L = [[52, 82], [64, 66], [96, 66], [108, 82]], O = [FPOS.LF, FPOS.CF, FPOS.RF];
    switch (an) {
      case 'GO': case 'E': case 'DP': case 'FC': return { to: L[dir % 4], arc: 0, f: ['3B', 'SS', '2B', '1B'][dir % 4], thru: an === 'E' };
      case 'FO': case 'SF': return { to: O[dir % 3], arc: 34, f: ['LF', 'CF', 'RF'][dir % 3] };
      case '1B': return { to: [[56, 52], [80, 46], [104, 52]][dir % 3], arc: 6, f: ['LF', 'CF', 'RF'][dir % 3], late: true };
      case '2B': return { to: [[46, 24], [114, 24]][dir % 2], arc: 16, f: ['LF', 'RF'][dir % 2], late: true };
      case '3B': return { to: [[22, 40], [138, 40]][dir % 2], arc: 14, f: ['LF', 'RF'][dir % 2], late: true };
      case 'HR': return { to: [[34, -10], [80, -14], [126, -10]][dir % 3], arc: 50, f: ['LF', 'CF', 'RF'][dir % 3], late: true, gone: true };
      case 'BUNT': case 'BUNTF': return { to: [80, 106], arc: 0, f: 'P' };
      default: return { to: FPOS.C, arc: 0, f: null, noSwing: an === 'BB' || an === 'IBB' };
    }
  }
  const CAPTION = { HR: '홈런!', '3B': '3루타!', '2B': '2루타!', '1B': '안타', K: '삼진!', BB: '볼넷', IBB: '고의사구', GO: '땅볼 아웃', FO: '뜬공 아웃', SF: '희생플라이', FC: '선행 주자 아웃', DP: '병살!', E: '실책!', BUNT: '희생번트', BUNTF: '번트 실패' };
  const capOf = pa => { const a = pa.a, z = pa.fz || {}, b = a === 'E' && z.et ? (z.et === 'T' ? '송구 실책!' : '포구 실책!') : a === '1B' && z.oh || a === '2B' && z.oh ? '홈에서 아웃!' : z.sp ? '호수비!' : CAPTION[a] || ''; return z.cr ? '위기 탈출!' : pa.sc.length && a !== 'HR' ? `${b} ${pa.sc.length}점` : b; };
  function hitOf(pa) {   // 그라운드 전체 화면용: 엔진이 정한 수비수 쪽으로
    const t = hitTarget(pa.a, pa.dir || 0), z = pa.fz; if (!z || z.x || !z.k || !FPOS[z.k] || ['GO', 'E', 'DP', 'FC', 'FO', 'SF'].indexOf(pa.a) < 0) return t;
    return Object.assign({}, t, { f: z.k, to: z.D ? ray(z.th, z.D) : FPOS[z.k].slice(), arc: z.ty === 'G' ? 0 : 34 });
  }
  // 글씨는 실제 픽셀(3배)로 그려 선명하게. x·y·size는 240 좌표 기준
  function txt(c, s, x, y, size, col, align) { const R = PF.R; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.font = `bold ${size * R}px sans-serif`; c.textAlign = align || 'center'; c.lineJoin = 'round'; c.lineWidth = 3 * R; c.strokeStyle = '#111827'; c.strokeText(s, x * R, y * R); c.fillStyle = col || '#fff'; c.fillText(s, x * R, y * R); c.restore(); }
  // 한 프레임 그리기
  function drawPitch(c, st) {
    c.setTransform(PF.R, 0, 0, PF.R, 0, 0); c.imageSmoothingEnabled = false;
    c.drawImage(fieldBG(), 0, 0);
    // 전광판 (관중석 가운데)
    scoreBd(c, st);
    const dp = sprPal(st.defColor, st.defHome), op = sprPal(st.offColor, !st.defHome), up = sprPal('#26272b', true);
    const dpo = k => playerPal(st.field && st.field[k], st.defColor, st.defHome), opo = id => playerPal(id && st.pl ? st.pl(id) : null, st.offColor, !st.defHome);   // 선수마다 초상화 색
    const ev = st.ev, t = st.t == null ? 1 : st.t, pa = ev && ev.pa, tg = pa ? hitOf(pa) : null;
    const tPitch = 0.22, tSwing = 0.3, tEnd = 0.82, fl = t <= tSwing ? 0 : Math.min(1, (t - tSwing) / (tEnd - tSwing));
    const lefty = st.lefty, BX = PT.HOME[0] + (lefty ? 7 : -7);
    // 공: 투구 → 타구(tSwing~tLand) → 수비가 잡아 송구(tLand~tEnd)
    const tLand = 0.6, kf = t <= tSwing ? 0 : Math.min(1, (t - tSwing) / (tLand - tSwing)), kt = t <= tLand ? 0 : Math.min(1, (t - tLand) / (tEnd - tLand));
    const THROW = { GO: [PT.B1], BUNT: [PT.B1], DP: [PT.B2, PT.B1], FC: [PT.B2], BUNTF: [PT.B2], SF: [PT.HOME], '1B': [PT.B2], '2B': [PT.B2], '3B': [PT.B3] };
    let ball = null;
    // 공 하나 장면 (인생모드 경기장 시점: 결과 전 공 하나하나) — pk: B 볼 · S 스트라이크 · W 헛스윙 · F 파울
    const pk = !pa && st.pk ? st.pk : null, pkv = st.pv || null, tArr = 0.42, tRel = pkv ? Math.max(0.08, tArr - 0.22 * pvSlow(pkv.v)) : 0.2;
    const pkK = pk || (pa && pkv) ? (t - (pa ? 0.02 : tRel)) / ((pa ? tPitch : tArr) - (pa ? 0.02 : tRel)) : -1;   // 추적 창용 날아가는 정도
    if (pk) {
      const ty = pkv ? pvStyle(pkv.t, pkv.lt) : PTY.포심, side = pkv ? pkv.x * 1.6 : 0, brk = pkv ? pkv.mx * 1.3 * (st.lefty ? -1 : 1) : 0;
      if (t >= tRel && t < tArr) { const k = (t - tRel) / (tArr - tRel); ball = [lerp(PT.MOUND[0], PT.HOME[0] + side - brk, k) + brk * Math.pow(k, ty.e[0]), lerp(PT.MOUND[1], PT.HOME[1], k), lerp(5, 2, k) + Math.sin(k * Math.PI) * ty.arc * 0.25]; }
      else if (t >= tArr && pk === 'F') { const k = Math.min(1, (t - tArr) / 0.2), sd = pkv && pkv.x < 0 ? -1 : 1; if (k < 1) ball = [lerp(PT.HOME[0] + side, PT.HOME[0] + sd * 34, k), lerp(PT.HOME[1], PT.HOME[1] + 14, k), Math.sin(k * Math.PI) * 18]; }
      else if (t >= tArr) { const k = Math.min(1, (t - tArr) / 0.06); ball = [lerp(PT.HOME[0] + side, FPOS.C[0], k), lerp(PT.HOME[1], FPOS.C[1] - 2, k), 2]; }
    }
    if (pa) {
      if (t < tPitch) { const k = t / tPitch; ball = [lerp(PT.MOUND[0], PT.HOME[0], k), lerp(PT.MOUND[1] - 3, PT.HOME[1] - 3, k), 0]; }
      else if (t < tSwing) ball = [PT.HOME[0], PT.HOME[1] - 2, 0];
      else if (t < tLand) {
        const k = ease(kf); let to = tg.to;
        if (tg.thru) to = [to[0] + (to[0] - 80) * 0.4, to[1] - 10];   // 실책: 글러브 밑으로 빠진다
        ball = [lerp(PT.HOME[0], to[0], k), lerp(PT.HOME[1] - 2, to[1], k), Math.sin(Math.PI * Math.min(1, k)) * tg.arc];
        if (tg.gone && k > 0.96) ball = null;
      } else if (t < tEnd + 0.04 && tg.f && !tg.gone) {
        const from = tg.thru ? [tg.to[0] + (tg.to[0] - 80) * 0.4, tg.to[1] - 10] : tg.to, path = THROW[pa.a];
        if (path) {   // 송구: 잡은 자리 → 베이스 (병살은 2루 거쳐 1루)
          const pts = [from].concat(path), seg = Math.min(pts.length - 2, Math.floor(kt * (pts.length - 1))), f2 = kt * (pts.length - 1) - seg;
          const a = pts[seg], b = pts[seg + 1]; ball = [lerp(a[0], b[0], f2), lerp(a[1], b[1], f2), Math.sin(Math.PI * f2) * 4];
        } else ball = [from[0], from[1], tg.arc && !tg.thru ? 6 : 0];   // 뜬공은 글러브 안, 실책은 굴러간 자리
      }
    }
    // 수비 (뒤쪽부터 그려야 겹침이 자연스럽다)
    // 73차: 공을 쫓는 수비 말고도 — 송구 받을 베이스로 들어가는 수비(베이스 커버), 장타 때 중계 플레이, 나머지는 공 쪽으로 반응
    const cover = {};
    if (pa && tg && tg.f && !tg.gone) {
      for (const b of THROW[pa.a] || []) {
        if (b === PT.B1) cover[tg.f === '1B' ? 'P' : '1B'] = b;
        else if (b === PT.B2) cover[tg.f === 'SS' || tg.f === '3B' || tg.f === 'LF' ? '2B' : 'SS'] = b;
        else if (b === PT.B3) cover[tg.f === '3B' ? 'SS' : '3B'] = b;
      }
      if (tg.late) { const relay = tg.f === 'RF' ? '2B' : 'SS'; if (!cover[relay]) cover[relay] = [lerp(FPOS[relay][0], tg.to[0], 0.45), lerp(FPOS[relay][1], tg.to[1], 0.45)]; }   // 장타·안타: 내야수가 중계하러 나간다
    }
    const runF = Math.floor(t * 20) % 2 ? SPRP.run1 : SPRP.run2;
    const fieldOrder = ['CF', 'LF', 'RF', '2B', 'SS', '1B', '3B', 'P'];
    for (const k of fieldOrder) {
      let [x, y] = FPOS[k], moving = false;
      const chase = tg && tg.f === k && t > tSwing;
      if (chase) { const r = tg.late ? lerp(0.62, 1, kt) : 0.95, k2 = ease(Math.min(1, kf * 1.1)) * r; x = lerp(x, tg.to[0], k2); y = lerp(y, tg.to[1], k2); moving = t < tLand || (tg.late && t < tEnd); }
      else if (cover[k] && t > tSwing) { const k2 = ease(Math.min(1, kf * 1.25)), to = cover[k]; x = lerp(x, to[0] + (to === PT.B1 ? -2 : 0), k2); y = lerp(y, to[1] - 1, k2); moving = k2 < 0.98; }
      else if (tg && tg.f && pa && t > tSwing && !tg.noSwing) { const k2 = ease(Math.min(1, kf)) * (tg.late ? 0.14 : 0.08); x = lerp(x, tg.to[0], k2); y = lerp(y, tg.to[1], k2); moving = kf > 0 && kf < 1; }   // 공 쪽으로 몇 걸음
      if (k === 'P') { drawSpr(c, moving && cover.P ? runF : (pa && t < tPitch && t > 0.04) || (pk && t > tRel - 0.12 && t < tArr) ? SPRP.pitThrow : SPRP.pitSet, x, y, dpo('P')); continue; }
      drawSpr(c, moving ? runF : SPRP.stand, x, y, dpo(k), x > 80);
    }
    // 주자
    const runFrame = Math.floor(t * 18) % 2 ? SPRP.run1 : SPRP.run2;
    if (pa) {
      pa.before.forEach((id, i) => {
        if (!id) return;
        const j = pa.after.indexOf(id), scored = pa.sc.indexOf(id) >= 0, from = i + 1, to = j >= 0 ? j + 1 : scored ? 4 : pa.fz && pa.fz.oh === id ? 3.92 : from + 0.9;   // 73차: 아웃되는 주자도 다음 베이스 앞까지 뛴다 (포스 아웃)
        const s = lerp(from, to, ease(fl)), [x, y] = basePos(s), out = j < 0 && !scored;
        drawSpr(c, fl > 0 && fl < 1 && to !== from ? runFrame : SPRP.stand, x + 3, y, opo(id), false, out && fl > 0.85 ? Math.max(0, 1 - (fl - 0.85) / 0.15) : scored && fl >= 1 ? 0 : 1);
      });
    } else (st.basePl || []).forEach((bp, i) => { if (bp) { const [x, y] = basePos(i + 1); drawSpr(c, SPRP.stand, x + 3, y, playerPal(bp, st.offColor, !st.defHome)); } });
    // 타자 · 포수 · 주심 (앞쪽)
    const bIn = pa ? pa.after.indexOf(pa.b) : -1, bScored = pa ? pa.sc.indexOf(pa.b) >= 0 : false;
    if (!pa || t < tSwing + 0.02) drawSpr(c, (pa && t > tPitch + 0.02 && !tg.noSwing) || ((pk === 'W' || pk === 'F' || pk === 'X') && t > tArr - 0.03) ? SPRP.batSwing : SPRP.batUp, BX, PT.HOME[1] + 3, opo(pa ? pa.b : st.batterId), lefty);
    else {
      const to = bIn >= 0 ? bIn + 1 : bScored ? 4 : pa.a === 'K' ? 0 : ['GO', 'DP', 'BUNT'].indexOf(pa.a) >= 0 ? 0.88 : 0.45;   // 땅볼은 1루 바로 앞까지 뛰다 아웃
      const s = lerp(0, to, ease(fl)), [x, y] = to === 0 ? [BX, PT.HOME[1] + 3] : basePos(s);
      const gone = bIn < 0 && !bScored;
      drawSpr(c, to > 0 && fl < 1 ? runFrame : pa.a === 'K' ? SPRP.batSwing : SPRP.stand, x, y, opo(pa.b), lefty && to === 0, gone && fl > 0.6 ? Math.max(0, 1 - (fl - 0.6) / 0.4) : bScored && fl >= 1 ? 0 : 1);
    }
    drawSpr(c, SPRP.catcher, FPOS.C[0], FPOS.C[1], dpo('C'));
    drawSpr(c, SPRP.umpB, FPOS.C[0] + 6, FPOS.C[1] + 1.5, UMP);
    if (st.batterName && (!pa || t < tSwing)) txt(c, st.batterName, sx(BX), sy(PT.HOME[1]) - 27, 8);
    // 공 (그림자 + 공)
    if (ball) { const [x, y, h] = ball; c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(sx(x) - 1, sy(y), 3, 2); c.fillStyle = '#ffffff'; c.fillRect(sx(x) - 1, sy(y - h) - 3, 3, 3); c.fillStyle = '#c4352b'; c.fillRect(sx(x), sy(y - h) - 3, 1, 1); }
    // 자막
    if (pa && t > tEnd - 0.05) {
      const cap = capOf(pa);
      if (cap) txt(c, cap, PF.W / 2, 108, pa.a === 'HR' ? 20 : 15, pa.a === 'HR' ? '#fde68a' : pa.sc.length ? '#fecaca' : '#ffffff');   // 73차: 위쪽은 하이라이트 정보판(오른쪽 위)에 가려서 내야 가운데로
    }
    // 인생모드 경기장 시점: 공 하나 결과 글자 · 볼카운트 · 투구 추적 창
    if (pk && t > 0.55) txt(c, st.capFinal || { B: '볼', S: '스트라이크', W: '헛스윙', F: '파울' }[pk], PF.W / 2, 108, st.capFinal ? 18 : 13, pk === 'B' && !st.capFinal ? '#bfdbfe' : '#ffffff');
    if (st.cnt) txt(c, `${st.cnt.b}B ${st.cnt.s}S`, 8, 196, 11, '#fde68a', 'left');
    if (pkv && (pk || (pa && t < tSwing + 0.08))) drawTracker(c, pkv, pkK, pk || (pa && t > tPitch ? "X" : ""), st.dots, st.zh);
  }
  // ── 실제 플레이 (인생모드 내 타석·등판, 경기장 시점) ────────────────────────────────
  //   엔진이 이미 정한 결과(pa.a · 주자 before/after/sc)에 맞춰 타구 → 수비가 쫓아가 잡고 → 송구 → 세이프/아웃 장면을 초 단위 대본으로 만든다.
  //   거리는 경기장 그림 좌표(홈~1루 43칸). 속도는 실제보다 조금 빠른 게임 속도 [기본값 M9]
  const PLV = { jog: 0.45, run: 14, ifr: 10, ofr: 11, thr: 46, gb: 36, lead: 0.25, xfer: 0.35 };
  const BASE_D = Math.hypot(PT.B1[0] - PT.HOME[0], PT.B1[1] - PT.HOME[1]);
  const ray = (th, d) => [PT.HOME[0] + d * Math.sin(th * Math.PI / 180), PT.HOME[1] - d * Math.cos(th * Math.PI / 180)];
  const dst = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function plRng(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = (h + 0x6D2B79F5) | 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function trAt(tr, t) {   // [[t, x, y], ...] 사이를 곧게 잇는다
    if (t <= tr[0][0]) return [tr[0][1], tr[0][2]];
    for (let i = 1; i < tr.length; i++) if (t <= tr[i][0]) { const a = tr[i - 1], b = tr[i], k = b[0] > a[0] ? (t - a[0]) / (b[0] - a[0]) : 1; return [lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; }
    const z = tr[tr.length - 1]; return [z[1], z[2]];
  }
  const rsAt = (r, t) => trAt(r.tr, t)[0];   // 주자 자리 (s: 0 홈 · 1 1루 · 2 2루 · 3 3루 · 4 홈인)
  function buildPlay(pa, o) {
    o = o || {};
    const R = plRng(o.seed || [pa.b, pa.p, pa.np, pa.a, pa.before.join(',')].join('|')), V = PLV, a = pa.a, rv = (lo, hi) => lo + (hi - lo) * R();
    const F = {}, ball = [], calls = []; let tCap = 0, tFin = 0;
    const FZ = pa.fz && !pa.fz.x ? pa.fz : null, SP = FZ && FZ.sp ? 1 : 0, acts = []; let sup = null, capS = '';   // acts: 몸을 날리는 동작, sup: 슈퍼플레이 글자
    const fth = (lo, hi) => FZ ? Math.max(lo, Math.min(hi, FZ.th)) : rv(lo, hi);   // 엔진이 정한 타구 방향 (개인 수비 판정과 같은 곳으로)
    for (const k in FPOS) F[k] = [[0, FPOS[k][0], FPOS[k][1]]];
    const fAt = (k, t) => trAt(F[k], t);
    const moveBy = (k, t0, to, t1) => { const tr = F[k], last = tr[tr.length - 1]; t0 = Math.max(t0, last[0]); const p = trAt(tr, t0); if (t0 > last[0]) tr.push([t0, p[0], p[1]]); t1 = Math.max(t1, t0 + 0.05); tr.push([t1, to[0], to[1]]); return t1; };
    const move = (k, t0, to, spd) => { t0 = Math.max(t0, F[k][F[k].length - 1][0]); return moveBy(k, t0, to, t0 + dst(fAt(k, t0), to) / spd); };
    const seg = (t0, t1, p0, p1, h, kind, x) => { ball.push(Object.assign({ t0, t1, a: p0, b: p1, h, kind }, x || {})); return t1; };
    const hold = (t0, k) => ball.push({ t0, t1: t0, kind: 'hold', k });   // 이 때부터 그 수비 글러브 안
    const thr = (k, t0, to, tNeed) => { const p = fAt(k, t0), d = dst(p, to); let t1 = t0 + d / V.thr; if (tNeed && t1 < tNeed) t1 = tNeed; seg(t0, t1, p, to, Math.min(9, 2 + d * 0.07), 'thr'); return t1; };   // 송구 (tNeed: 그보다 먼저 닿지 않게)
    const call = (t, at, txt, col) => { calls.push({ t, at, txt, col }); return calls[calls.length - 1]; };
    const OUT = '#f87171', SAFE = '#4ade80';
    const sp = id => V.run * (o.spd ? o.spd(id) : 1);
    const runs = [], mkR = (id, s, bat) => { const r = { id, b: s, bat: !!bat, tr: [[0, bat ? s : s + 0.09, 0]], out: null, sc: null }; runs.push(r); return r; };   // b: 처음 있던 베이스 (주자는 조금 리드하고 있다)
    const rmove = (r, t0, s1, t1) => { const tr = r.tr, last = tr[tr.length - 1]; t0 = Math.max(t0, last[0]); const s0 = rsAt(r, t0); if (t0 > last[0]) tr.push([t0, s0, 0]); if (t1 == null) t1 = t0 + Math.abs(s1 - s0) * BASE_D / sp(r.id); t1 = Math.max(t1, t0 + 0.05); tr.push([t1, s1, 0]); return t1; };
    const Bt = mkR(pa.b, 0, true), rr = pa.before.map((id, i) => id ? mkR(id, i + 1) : null);
    const dest = id => { const j = pa.after.indexOf(id); return j >= 0 ? j + 1 : pa.sc.indexOf(id) >= 0 ? 4 : null; };
    const outR = rr.filter(r => r && dest(r.id) == null);   // 이 플레이에서 아웃되는 주자
    const tAt = s1 => V.lead + s1 * BASE_D / sp(Bt.id);   // 타자가 전력으로 s1 까지 가는 때
    const bag = b => b === 1 ? [PT.B1[0] - 1, PT.B1[1]] : b === 2 ? [PT.B2[0], PT.B2[1] + 1] : b === 3 ? [PT.B3[0] + 1, PT.B3[1]] : [PT.HOME[0], PT.HOME[1] + 2];
    const cov = (b, fk) => b === 1 ? (fk === '1B' ? 'P' : '1B') : b === 2 ? (['2B', '1B', 'RF'].indexOf(fk) >= 0 ? 'SS' : '2B') : b === 3 ? (fk === '3B' ? 'SS' : '3B') : 'C';
    // 나머지 주자: 정해진 자리까지 (홈인이면 '득점'), 그대로면 리드했다 돌아온다. tag: 뜬공이면 잡힌 뒤에 출발(태그업)
    //   빌드 117 (사용자 요청): 주자는 늘 움직인다 — 세 번째 아웃이 되는 타구면 천천히 다음 베이스로 뛰고(jog), 못 가는 타구면 몇 걸음 나갔다가 돌아온다
    const end3 = pa.outs >= 3 && ['GO', 'FO', 'DP', 'FC'].indexOf(a) >= 0, HIT = a === '1B' || a === '2B' || a === '3B';
    const others = (t0, tag) => {
      for (const r of rr) {
        if (!r || outR.indexOf(r) >= 0 || FZ && FZ.oh === r.id && HIT) continue;
        const s0 = r.b, d = dest(r.id); let t = t0;
        if (end3) { rmove(r, Math.min(t0, V.lead) + R() * 0.12, s0 + 0.94, V.lead + 0.85 * BASE_D / (sp(r.id) * V.jog)); r.jog = 1; }
        else if (d != null && d > s0) {
          if (tag != null) { rmove(r, 0.2, s0 + 0.14); rmove(r, Math.max(0.8, tag - 0.7), s0, tag - 0.05); t = tag; }
          if (d === 4 || tag != null) { r.at = rmove(r, t, d); if (d === 4) { r.sc = r.at; call(r.at, PT.HOME, '득점', '#fde68a'); } }
          else { r.at = V.lead + (d - s0 - 0.09) * BASE_D / sp(r.id); r.at = rmove(r, t, d, Math.max(r.at, t + 0.3)); if (HIT) { rmove(r, r.at, d + 0.13); rmove(r, r.at + 0.75, d, r.at + 1.5); } }   // 안타면 베이스를 돌았다가 돌아온다
        } else {
          const far = tag == null ? 0.2 : s0 === 3 ? 0.05 : tag > 2.4 ? 0.3 : 0.18, tb = tag == null ? 1.5 : tag;
          rmove(r, 0.2, s0 + far, Math.max(0.9, tb * 0.7)); rmove(r, tb + 0.1, s0, tb + 0.35 + far * 3);
        }
      }
    };
    // 공을 잡은 뒤 끝까지 (사용자 요청): 가장 앞서 뛰는 주자가 가는 베이스로 던진다. 멀면 중계를 거친다. 주자가 이미 다 들어갔으면 2루로 넘긴다
    const lastRun = tp => rr.filter(r => r && r.out == null && !r.jog && r.at != null && r.at > tp + 0.1).sort((x, y) => dest(y.id) - dest(x.id) || y.at - x.at)[0] || null;
    const tailOf = (p, to, cut) => cut ? V.xfer + dst(p, to) * 1.01 / V.thr + 0.3 : V.xfer + dst(p, to) / V.thr;
    const throwIn = (fk, tp, cut) => {
      const r = lastRun(tp), b = r ? dest(r.id) : 2, to = bag(b), p = fAt(fk, tp), far = cut && dst(p, to) > (b === 2 ? 44 : 60), had = k => k === fk || ball.some(x => x.kind === 'hold' && x.k === k), ck = b === 4 ? 'C' : b === 3 ? (had('3B') ? 'SS' : '3B') : cut ? (cut === 'SS' ? '2B' : 'SS') : had(cov(2, fk)) ? (cov(2, fk) === 'SS' ? '2B' : 'SS') : cov(2, fk), need = r ? r.at + 0.14 : 0;
      if (ck !== fk) move(ck, 0.35, to, b === 4 ? 6 : V.ifr);
      let k = fk, t = tp + V.xfer;
      if (far) {
        const cp = [lerp(p[0], to[0], 0.52), lerp(p[1], to[1], 0.52)]; if (b !== 2) cut = dst(FPOS.SS, cp) < dst(FPOS['2B'], cp) ? 'SS' : '2B';
        const ar = move(cut, 0.3, cp, V.ifr), t1 = thr(fk, t, cp, ar); hold(t1, cut); k = cut; t = t1 + 0.3;
      }
      else if (cut) move(cut, 0.3, [lerp(PT.B2[0], p[0], 0.2), lerp(PT.B2[1], p[1], 0.2)], V.ifr);
      const slack = need - (t + dst(fAt(k, t), to) / V.thr); if (slack > 0.3) t += Math.min(1.6, slack - 0.2);   // 주자를 한 번 보고 던진다
      const ta = thr(k, t, to, need); hold(ta, ck);
      if (r && ta - r.at < 0.75) { const cc = calls.find(x => x.txt === '득점' && x.t === r.sc); if (cc) { cc.txt = 'SAFE'; cc.col = SAFE; } else call(r.at, BASES[b], 'SAFE', SAFE); }
      return ta;
    };
    // 땅볼 처리: 수비가 공 길목으로 가서 잡는다
    const gField = (fk, th, spd) => {
      const f = FPOS[fk], u = [Math.sin(th * Math.PI / 180), -Math.cos(th * Math.PI / 180)];
      const Di = Math.max(14, ((f[0] - PT.HOME[0]) * u[0] + (f[1] - PT.HOME[1]) * u[1] - rv(0, 4)) * (spd ? 0.8 : 1)), P = ray(th, Di);
      const arr = move(fk, 0.15, P, SP ? V.ifr * 1.25 : V.ifr), tc = Math.max(Di / (spd || V.gb), arr + 0.05);
      if (SP) { acts.push({ k: fk, t0: tc - 0.32, t1: tc + 0.42, kind: 'dive', flip: P[0] < f[0] }); sup = tc; capS = '다이빙 캐치!'; }
      seg(0, tc, [PT.HOME[0], PT.HOME[1] - 2], P, 0, 'gnd'); hold(tc, fk); return { tc, P };
    };
    const ofOf = th => th < -14 ? 'LF' : th > 14 ? 'RF' : 'CF';
    // 외야수 홈 송구: 홈으로 뛰는 주자를 잡는다 (ta: 공이 홈에 닿는 때)
    const gunHome = (fk, tp, r) => {
      move('C', 0.6, bag(4), 6); const ta = thr(fk, tp + V.xfer, bag(4)), s0 = r.b + 0.09, nat = V.lead + (3.94 - s0) * BASE_D / sp(r.id); hold(ta, 'C');
      const tO = Math.max(ta + 0.15, nat); rmove(r, V.lead, 3.94, tO); r.out = tO; call(tO, PT.HOME, 'OUT', OUT); sup = ta - 0.5; return tO;
    };
    let focus = PT.MOUND, endCap = 14;
    if (a === 'E' && FZ && FZ.ty !== 'G') {   // 뜬공을 떨어뜨린다
      const fk = FZ.k, inf = !FZ.D, f = FPOS[fk], L = inf ? [f[0] + rv(-5, 5), f[1] + rv(-6, 4)] : ray(FZ.th, Math.min(FZ.D, 103)), arr = move(fk, 0.3, L, inf ? V.ifr : V.ofr), hang = Math.max(FZ.ty === 'L' ? 1.6 : 3, arr + 0.1), P2 = [L[0] + rv(3, 7) * (R() < 0.5 ? -1 : 1), L[1] + rv(1, 4)];
      seg(0, hang, [PT.HOME[0], PT.HOME[1] - 2], L, FZ.ty === 'L' ? 14 : 38, 'air'); acts.push({ k: fk, t0: hang - 0.35, t1: hang + 0.25, kind: 'miss' });
      seg(hang, hang + 0.5, L, P2, 0, 'gnd'); const tp = Math.max(hang + 0.55, move(fk, hang + 0.25, P2, V.ifr)); hold(tp, fk); focus = L;
      const tb = rmove(Bt, V.lead, 1); others(V.lead + 0.4);
      call(Math.max(tb, hang + 0.15), PT.B1, 'SAFE', SAFE); tCap = hang + 0.1; throwIn(fk, tp, FZ.D ? (FZ.th < 0 ? 'SS' : '2B') : null);
    } else if (a === 'E' && FZ && FZ.et === 'T' && FZ.k !== '1B') {   // 잡았는데 1루 송구가 빠진다
      const g = gField(FZ.k, fth(-40, 40)), c1 = cov(1, FZ.k), wild = [PT.B1[0] + rv(11, 16), PT.B1[1] + rv(1, 7)]; focus = g.P;
      move(c1, 0.25, bag(1), V.ifr); const p = fAt(FZ.k, g.tc + V.xfer), t0 = g.tc + V.xfer, tw = t0 + dst(p, wild) / V.thr; seg(t0, tw, p, wild, 10, 'thr');
      acts.push({ k: FZ.k, t0: t0 - 0.12, t1: t0 + 0.2, kind: 'throw' }, { k: c1, t0: tw - 0.35, t1: tw + 0.15, kind: 'jump' });
      const P2 = [wild[0] + 6, wild[1] + 5]; seg(tw, tw + 0.5, wild, P2, 0, 'gnd'); const tp = Math.max(tw + 0.55, move(c1, tw + 0.15, P2, V.ifr)); hold(tp, c1);
      const tb = rmove(Bt, V.lead, 1); call(Math.max(tb, tw + 0.1), PT.B1, 'SAFE', SAFE); tCap = Math.max(tb, tw); others(V.lead);
      throwIn(c1, tp, null);
    } else if (a === 'GO' || a === 'E') {
      const th = fth(-40, 40), fk = FZ ? (['P', '3B', 'SS', '2B', '1B'].indexOf(FZ.k) >= 0 ? FZ.k : th < -24 ? '3B' : th < 0 ? 'SS' : th < 24 ? '2B' : '1B') : Math.abs(th) < 5 && R() < 0.35 ? 'P' : th < -24 ? '3B' : th < 0 ? 'SS' : th < 24 ? '2B' : '1B';
      const slow = a === 'GO' && pa.before[0] && pa.outs < 3 && !SP && (fk === 'SS' || fk === '2B' || fk === '3B');   // 1루에 주자가 있는데 타자만 잡은 땅볼은 느린 타구 (빠르고 정면이면 병살이나 선행 주자 아웃)
      const g = gField(fk, th, slow ? V.gb * 0.6 : 0), c1 = cov(1, fk); focus = g.P;
      if (c1 !== fk) move(c1, 0.25, bag(1), V.ifr);
      if (a === 'E') {   // 실책: 글러브 밑으로 빠진다 → 쫓아가 줍고 던지지만 늦다
        const P2 = ray(th, dst(g.P, PT.HOME) + rv(9, 14)); ball.pop(); seg(g.tc, g.tc + 0.6, g.P, P2, 0, 'gnd');
        const tp = Math.max(g.tc + 0.6, move(fk, g.tc + 0.2, P2, V.ifr)); hold(tp, fk);
        const tb = rmove(Bt, V.lead, 1), ta = thr(fk, tp + V.xfer, bag(1), tb + 0.3); hold(ta, c1);
        call(tb, PT.B1, 'SAFE', SAFE); tCap = tb;
      } else {
        let tOut;
        if (fk === '1B') tOut = move('1B', g.tc, bag(1), V.ifr);   // 1루수가 직접 밟는다
        else { tOut = thr(fk, g.tc + V.xfer, bag(1)); hold(tOut, c1); }
        rmove(Bt, V.lead, 1.06, Math.max(tAt(1.06), tOut + 0.25)); Bt.out = tOut; call(tOut, PT.B1, 'OUT', OUT); tCap = tOut + 0.3;
      }
      others(V.lead);
    } else if (a === 'DP' || a === 'FC') {
      // 157차: 포스 아웃되는 선행 주자 (엔진 결과에서 사라진 주자) — 보통 1루 주자를 2루에서, 만루 홈 포스면 3루 주자를 홈에서
      const lead = outR.length ? outR[outR.length - 1] : rr[0], bb = lead ? lead.b + 1 : 2;
      const zk = FZ && FZ.ty === 'G' ? FZ.k : null, th = zk ? fth(-44, 44) : fth(-34, 30), fk = zk || (bb === 4 ? (th < -12 ? '3B' : th < 12 ? 'SS' : '2B') : th < -24 ? '3B' : th < 0 ? 'SS' : '2B'), g = gField(fk, th), c2 = cov(bb, fk), c1 = cov(1, fk); focus = g.P;
      move(c2, 0.2, bag(bb), bb === 4 ? 6 : V.ifr); move(c1, 0.25, bag(1), V.ifr);
      const t1 = thr(fk, g.tc + 0.3, bag(bb)); hold(t1, c2);
      if (lead) { rmove(lead, V.lead, bb - 0.08, t1 + 0.12); lead.out = t1; }   // 선행 주자: 다음 베이스 앞에서 포스 아웃
      call(t1, BASES[bb], 'OUT', OUT);
      if (a === 'DP') { const t2 = thr(c2, t1 + 0.3, bag(1)); hold(t2, c1); rmove(Bt, V.lead, 1.06, Math.max(tAt(1.06), t2 + 0.2)); Bt.out = t2; call(t2, PT.B1, 'OUT', OUT); tCap = t2 + 0.3; }
      else {   // 병살을 노려 1루로 던지지만 타자가 먼저 들어간다
        const tb = rmove(Bt, V.lead, 1.1), t2 = thr(c2, t1 + 0.35, bag(1), tAt(1) + 0.12); hold(t2, c1); rmove(Bt, tb + 0.3, 1, tb + 1); call(tAt(1), PT.B1, 'SAFE', SAFE); tCap = Math.max(t1 + 0.3, tAt(1));
      }
      others(V.lead);
    } else if (a === 'BUNT' || a === 'BUNTF') {
      const th = (R() < 0.5 ? -1 : 1) * rv(6, 26), fk = Math.abs(th) < 14 ? 'P' : th < 0 ? '3B' : '1B', D = rv(14, 22), P = ray(th, D);
      const arr = move(fk, 0.1, P, V.ifr), tc = Math.max(D / (V.gb * 0.3), arr + 0.05); seg(0, tc, [PT.HOME[0], PT.HOME[1] - 2], P, 0, 'gnd'); hold(tc, fk); focus = P;
      move('C', 0.2, ray(th * 0.5, 5), 5);
      if (a === 'BUNT') {
        const c1 = fk === '1B' ? '2B' : '1B'; move(c1, 0.2, bag(1), V.ifr); const t1 = thr(fk, tc + 0.3, bag(1)); hold(t1, c1);
        rmove(Bt, V.lead, 1.06, Math.max(tAt(1.06), t1 + 0.2)); Bt.out = t1; call(t1, PT.B1, 'OUT', OUT); tCap = t1 + 0.3;
      } else {   // 번트 실패: 선행 주자를 잡는다
        const lead = outR[0], bb = lead ? lead.b + 1 : 2, cb = cov(bb, fk); move(cb, 0.2, bag(bb), V.ifr);
        const t1 = thr(fk, tc + 0.3, bag(bb)); hold(t1, cb); if (lead) { rmove(lead, V.lead, bb - 0.08, t1 + 0.12); lead.out = t1; }
        call(t1, BASES[bb], 'OUT', OUT); rmove(Bt, V.lead, 1); tCap = Math.max(t1 + 0.3, tAt(1));
      }
      others(V.lead);
    } else if (a === 'FO' || a === 'SF') {
      const pop = FZ ? !FZ.D : a === 'FO' && R() < 0.22; let fk, L, hang, pk;
      if (FZ && FZ.D) {   // 엔진이 정한 자리로: 라이너는 낮고 빠르게, 뜬공은 높게. 호수비면 몸을 날리거나 펜스 앞에서 뛰어오른다
        fk = FZ.k; const wall = SP && FZ.ty === 'F' && FZ.D >= 94, D = wall ? 104.5 : Math.min(FZ.D, 104); L = ray(FZ.th, D); const need = 0.35 + dst(FPOS[fk], L) / (V.ofr * (SP ? 1.35 : 1));
        hang = FZ.ty === 'L' ? Math.max(rv(1.5, 1.8), need) : Math.max(rv(3.1, 3.9), need); pk = FZ.ty === 'L' ? 15 : 44;
        if (SP) { acts.push({ k: fk, t0: hang - (wall ? 0.3 : 0.35), t1: hang + (wall ? 0.35 : 0.6), kind: wall ? 'jump' : 'dive', flip: L[0] < FPOS[fk][0] }); sup = hang; capS = wall ? '펜스 앞 점프 캐치!' : '다이빙 캐치!'; }
      } else if (pop) { fk = FZ && FPOS[FZ.k] ? FZ.k : ['3B', 'SS', '2B', '1B'][Math.floor(R() * 4)]; const f = FPOS[fk]; L = [f[0] + rv(-7, 7), f[1] + rv(-8, 5)]; hang = rv(2.6, 3.2); pk = 34; }
      else {
        const th = fth(-40, 40); fk = ofOf(th); const f = FPOS[fk], deep = a === 'SF' ? rv(-2, 12) : rv(-12, 14); L = [f[0] + rv(-10, 10), f[1] - deep];
        if (dst(L, PT.HOME) > 104) L = ray(Math.atan2(L[0] - PT.HOME[0], PT.HOME[1] - L[1]) * 180 / Math.PI, 104);
        hang = rv(3.2, 4.1); pk = 44;
      }
      seg(0, hang, [PT.HOME[0], PT.HOME[1] - 2], L, pk, 'air'); if (FZ && FZ.D) moveBy(fk, 0.35, L, hang - 0.02); else move(fk, 0.35, L, pop ? V.ifr : V.ofr); hold(hang, fk); focus = L;
      call(hang + (SP ? 0.55 : 0), L, 'OUT', OUT); rmove(Bt, V.lead, 0.75, hang); Bt.out = hang; tCap = hang + 0.3;
      others(V.lead, hang);
      const r3 = rr[2];
      if (a === 'SF' && r3 && r3.sc != null) {   // 희생플라이: 3루 주자가 잡힌 뒤 출발 → 홈 송구는 한 박자 늦는다
        move('C', hang, bag(4), 6); const tt = thr(fk, hang + 0.4, bag(4), r3.sc + 0.3); hold(tt, 'C');
        const cc = calls.find(x => x.txt === '득점' && x.t === r3.sc); if (cc) { cc.txt = 'SAFE'; cc.col = SAFE; }
        tCap = r3.sc;
      } else if (!end3 && !pop && rr.some(Boolean)) throwIn(fk, hang + 0.1, L[0] < 80 ? 'SS' : '2B');   // 잡은 뒤 내야로 돌려보낸다
    } else if (a === '1B') {
      const gaps = [-31, 0, 31, -38, 38], th = FZ ? Math.max(-42, Math.min(42, FZ.th)) : gaps[Math.floor(R() * gaps.length)] + rv(-5, 5), fk = ofOf(th), liner = FZ ? FZ.ty === 'L' || FZ.ty === 'F' : R() < 0.5;
      const D1 = FZ && FZ.D ? Math.max(56, Math.min(84, FZ.D - 8)) : rv(58, 70), P1 = ray(th, D1), t1 = liner ? rv(0.9, 1.2) : D1 / V.gb; seg(0, t1, [PT.HOME[0], PT.HOME[1] - 2], P1, liner ? rv(6, 10) : 0, liner ? 'air' : 'gnd'); focus = P1;
      // 157차 (사용자 요청): 공은 맞은 방향 그대로 굴러가고, 외야수가 그 길목으로 뛰어가 잡는다 (예전엔 공이 외야수 쪽으로 꺾여 갔다)
      others(V.lead);   // 주자들이 언제 어디까지 가는지 먼저 정하고, 공이 거기에 맞춰 들어온다
      const f = FPOS[fk]; let Dk = D1; while (Dk < 108 && 0.25 + dst(f, ray(th, Dk)) / V.ofr > t1 + (Dk - D1) / 20) Dk += 1;
      const Pk = ray(th, Dk), tp0 = Math.max(0.25 + dst(f, Pk) / V.ofr + 0.05, t1 + dst(P1, Pk) / 20), r0 = FZ && FZ.oh ? null : lastRun(tp0), b0 = r0 ? bag(dest(r0.id)) : null;
      const tp = b0 ? Math.min(tp0 + 1.4, Math.max(tp0, r0.at + 0.14 - tailOf(Pk, b0, dst(Pk, b0) > 60))) : tp0; moveBy(fk, 0.25, Pk, tp - 0.05);   // 주자와 공이 엇비슷하게: 느리게 굴러와 늦게 잡는다
      seg(t1, tp, P1, Pk, 0, 'gnd'); hold(tp, fk);
      const cut = th < 0 ? 'SS' : '2B';   // 내야수가 중계하러 나온다
      const gr = FZ && FZ.oh ? rr.find(r => r && r.id === FZ.oh) : null, tg0 = gr ? gunHome(fk, tp, gr) : 0; if (!gr) throwIn(fk, tp, cut);
      const tb = rmove(Bt, V.lead, 1.15); rmove(Bt, tb + 0.15, 1, tb + 0.75); tCap = Math.max(tb, tg0);   // 1루를 돌았다 돌아온다
    } else if (a === '2B' || a === '3B') {
      const n = a === '2B' ? 2 : 3, side = R() < 0.5 ? -1 : 1, line = R() < 0.4, th = FZ ? Math.max(-43, Math.min(43, FZ.th)) : side * (line ? rv(37, 42) : rv(20, 32)), fk = ofOf(th);
      const PL = ray(th, rv(92, 100)), tl = rv(1.3, 1.6); seg(0, tl, [PT.HOME[0], PT.HOME[1] - 2], PL, rv(12, 18), 'air'); focus = PL;
      const Pw = ray(th, 107), tw = tl + dst(PL, Pw) / 24; seg(tl, tw, PL, Pw, 0, 'gnd');   // 떨어져서 펜스까지 굴러간다
      const tbA = V.lead + n * BASE_D / sp(Bt.id), relay = th < 0 ? 'SS' : '2B', bpt = bag(n), cb = n === 2 ? (relay === 'SS' ? '2B' : 'SS') : '3B';
      others(V.lead);
      const rp = [lerp(bpt[0], Pw[0], 0.42), lerp(bpt[1], Pw[1], 0.42)], rl = rr.filter(r => r && r.sc != null).sort((x, y) => y.sc - x.sc)[0], hm = rl && rl.sc > tbA + 0.6;   // hm: 타자보다 늦게 홈으로 뛰는 주자 → 홈으로 던진다
      if (!hm) move(relay, 0.4, rp, V.ifr); move(cb, 0.5, bpt, V.ifr);
      // 공이 펜스를 따라 구석으로 굴러가 늦게 줍는다 — 타자와 공이 거의 같이 들어오게 (더 늦추는 건 3초까지)
      const arrN = move(fk, 0.25, Pw, V.ofr), tpN = Math.max(arrN, tw) + 0.1, tail = V.xfer + dst(Pw, rp) / V.thr + 0.3 + dst(rp, bpt) / V.thr;
      const tp = Math.min(tpN + 3, Math.max(tpN, hm ? rl.sc + 0.14 - tailOf(Pw, bag(4), 1) : tbA + 0.25 - tail));
      let Pc = Pw; if (tp > tpN + 0.05) { Pc = ray(Math.max(-44, Math.min(44, th + side * Math.min(10, (tp - tpN) * 4))), 108); seg(tw, tp, Pw, Pc, 0, 'gnd'); moveBy(fk, arrN, Pc, tp); }
      const gr = FZ && FZ.oh ? rr.find(r => r && r.id === FZ.oh) : null; hold(tp, fk);
      if (gr) { rmove(Bt, V.lead, n); tCap = gunHome(fk, tp, gr); }
      else if (hm) { rmove(Bt, V.lead, n); throwIn(fk, tp, relay); tCap = tbA; }
      else { const t1 = thr(fk, tp + V.xfer, rp); hold(t1, relay); const t2 = thr(relay, Math.max(t1 + 0.3, Math.min(t1 + 2, tbA - dst(rp, bpt) / V.thr)), bpt, tbA + 0.2); hold(t2, cb);
      rmove(Bt, V.lead, n); if (t2 - tbA < 1.2) call(tbA, BASES[n], 'SAFE', SAFE); tCap = tbA; }
    } else if (a === 'HR') {
      const th = rv(-38, 38), fk = ofOf(th), PL = ray(th, rv(122, 132)), hang = rv(3.0, 3.6);
      seg(0, hang, [PT.HOME[0], PT.HOME[1] - 2], PL, 50, 'air', { gone: 1 }); move(fk, 0.3, ray(th, 106), V.ofr); focus = PL;
      const trot = 0.62;   // 홈런 뒤에는 천천히 돈다 (전력의 62%)
      for (const r of [Bt].concat(rr.filter(Boolean))) { const s0 = r.tr[0][1], t0 = r.bat ? 0.5 : 0.3, t1 = rmove(r, t0, 4, t0 + (4 - s0) * BASE_D / (sp(r.id) * trot)); r.sc = t1; call(t1, PT.HOME, '득점', '#fde68a'); }
      tCap = hang - 0.2; endCap = hang + 5;
    } else { tCap = 0.5; }
    // 공과 상관없는 수비도 공 쪽으로 몇 걸음
    for (const k of ['P', '1B', '2B', 'SS', '3B', 'LF', 'CF', 'RF']) if (F[k].length === 1) { const f = FPOS[k]; moveBy(k, 0.25, [lerp(f[0], focus[0], 0.12), lerp(f[1], focus[1], 0.12)], 1.1); }
    ball.sort((x, y) => x.t0 - y.t0);
    if (HIT || a === 'E') for (const r of rr) if (r && r.sc != null) tCap = Math.max(tCap, r.sc);   // 글자가 홈인보다 먼저 뜨지 않게
    tFin = Math.max(tCap + 1.6, ball.length ? ball[ball.length - 1].t1 + 0.7 : 0); for (const r of runs) if (!r.jog) tFin = Math.max(tFin, r.tr[r.tr.length - 1][0] + 0.5); for (const c of calls) tFin = Math.max(tFin, c.t + 1.2);
    const cap = capS && !(FZ && FZ.cr) ? `${capS}${pa.sc.length ? ` ${pa.sc.length}점` : ''}` : capOf(pa);
    return { a, wide: a !== 'HR' && rr.some(Boolean), dur: Math.min(endCap, tFin), F, ball, calls, runs, tCap, cap, acts, sup };
  }
  function playBall(P, t) {   // 지금 공 자리 [x, y, 높이] (없으면 null)
    let s = null; for (const b of P.ball) if (b.t0 <= t) s = b; else break;
    if (!s) return null;
    if (s.kind === 'hold') { const p = trAt(P.F[s.k], t); return [p[0], p[1] - 1, 3]; }
    const k = Math.max(0, Math.min(1, (t - s.t0) / Math.max(0.01, s.t1 - s.t0)));
    if (s.gone && k >= 1) return null;
    const kk = s.kind === 'gnd' ? 1 - Math.pow(1 - k, 1.5) : k, x = lerp(s.a[0], s.b[0], kk), y = lerp(s.a[1], s.b[1], kk);
    const h = s.kind === 'air' ? Math.sin(Math.PI * k) * s.h + (1 - k) * 2 : s.kind === 'thr' ? Math.sin(Math.PI * k) * s.h + 3 : Math.abs(Math.sin(k * Math.PI * 3)) * 1.5 * (1 - k);
    return [x, y, h];
  }
  const atkTri = (c, x, y, r) => { c.fillStyle = '#fb923c'; c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r * 1.5, y); c.lineTo(x, y + r); c.closePath(); c.fill(); };   // 지금 공격하는 팀 표시 (사용자 요청)
  function scoreBd(c, st) {   // 전광판 (화면 고정)
    c.setTransform(PF.R, 0, 0, PF.R, 0, 0);
    c.fillStyle = '#111827'; c.fillRect(76, 2, 80, 22); c.strokeStyle = '#d4a52f'; c.lineWidth = 1; c.strokeRect(76.5, 2.5, 79, 21); atkTri(c, 80, /말/.test(st.innTxt) ? 18.2 : 8.2, 2.6);
    const plain = (s, x, y, size, col, al) => { const R = PF.R; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.font = `bold ${size * R}px sans-serif`; c.textAlign = al; c.fillStyle = col; c.fillText(s, x * R, y * R); c.restore(); };
    plain(`${st.names[0].slice(0, 5)} ${st.score[0]}`, 88, 11, 8, '#fde68a', 'left'); plain(`${st.names[1].slice(0, 5)} ${st.score[1]}`, 88, 21, 8, '#fde68a', 'left');
    plain(st.innTxt, 152, 11, 8, '#93c5fd', 'right'); plain('●'.repeat(st.outs) + '○'.repeat(3 - st.outs), 152, 21, 8, '#fca5a5', 'right');
  }
  // 중계용 고해상도 경기장 (확대해도 뭉개지지 않게 4배로 한 번만 그린다): 잔디 깎은 줄무늬 · 흙 결 · 선
  let pfHi = null;
  function fieldHi() {
    if (pfHi) return pfHi;
    const S = 4, W = PF.W * S, H = PF.H * S, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    const hx = sx(PT.HOME[0]), hy = sy(PT.HOME[1]), RF = 112 * PF.K, mx = sx(PT.MOUND[0]), my = sy(PT.MOUND[1]), img = c.createImageData(W, H), D = img.data;
    const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const C = { g1: hex('#3d8a4a'), g2: hex('#4f9f5c'), f1: hex('#34773f'), f2: hex('#3d8448'), wall: hex('#245c3a'), top: hex('#d4a52f'), st1: hex('#55627f'), st2: hex('#67748f'), st3: hex('#9aa3b8'), dirt: hex('#c48a52'), warn: hex('#b27b48') };
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const x = X / S, y = Y / S, dx = x - hx, dy = hy - y, d = Math.hypot(dx, dy), fair = dy > 0 && Math.abs(dx) <= dy + 1;
      const nz = ((X * 73856093 ^ Y * 19349663) >>> 0) % 9 - 4;   // 결 (작은 얼룩)
      let col;
      if (d > RF + 10) { const r = Math.floor((d - RF) / 4); col = (Math.floor(x) + r) % 4 === 0 ? C.st3 : r % 2 ? C.st1 : C.st2; }
      else if (d > RF + 2) col = C.wall; else if (d > RF) col = C.top;
      else if (d > RF - 7 && dy > 0) col = C.warn;
      else { const band = Math.floor((dy - Math.abs(dx) * 0.7 + 400) / 13) % 2; col = fair ? (band ? C.g1 : C.g2) : (band ? C.f1 : C.f2); }   // 깎은 잔디 줄무늬 (홈 쪽으로 꺾인 V)
      if (d <= RF - 7 && Math.hypot(x - mx, y - my) < 50 && dy > -4 && Math.abs(dx) <= dy + 6) col = C.dirt;
      const i = (Y * W + X) * 4, k = col === C.dirt || col === C.warn ? 1.6 : 1; D[i] = col[0] + nz * k; D[i + 1] = col[1] + nz * k; D[i + 2] = col[2] + nz * k; D[i + 3] = 255;
    }
    c.putImageData(img, 0, 0); c.scale(S, S);
    drawCrowd(c, hx, hy, RF + 10, PF.W, PF.H, 2.6);
    const P = p => [sx(p[0]), sy(p[1])];
    c.fillStyle = '#4f9f5c'; c.beginPath(); const g = [[80, 112], [104, 90], [80, 67], [56, 90]].map(P); c.moveTo(...g[0]); g.slice(1).forEach(q => c.lineTo(...q)); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,.05)'; for (let i = 0; i < 6; i++) { c.beginPath(); const f = (i + 0.5) / 6; c.moveTo(lerp(g[0][0], g[3][0], f), lerp(g[0][1], g[3][1], f)); c.lineTo(lerp(g[1][0], g[2][0], f), lerp(g[1][1], g[2][1], f)); c.lineWidth = 2.5; c.strokeStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.05)'; c.stroke(); }
    c.fillStyle = '#c48a52'; c.beginPath(); c.arc(mx, my, 7, 0, 7); c.fill(); c.beginPath(); c.arc(hx, hy, 10, 0, 7); c.fill();
    c.fillStyle = '#e8e2d4'; c.fillRect(mx - 2, my - 0.6, 4, 1.2);
    c.strokeStyle = '#ffffff'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + 175, hy - 175); c.moveTo(hx, hy); c.lineTo(hx - 175, hy - 175); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 0.5; c.strokeRect(hx - 13.5, hy - 6.5, 8, 12); c.strokeRect(hx + 5.5, hy - 6.5, 8, 12);
    [PT.B1, PT.B2, PT.B3].forEach(p => { const [x, y] = P(p); c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(-1.6, -1.2, 3.4, 3.4); c.fillStyle = '#ffffff'; c.fillRect(-1.7, -1.7, 3.4, 3.4); c.restore(); });
    c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(hx - 2.4, hy - 1.6); c.lineTo(hx + 2.4, hy - 1.6); c.lineTo(hx + 2.4, hy + 0.8); c.lineTo(hx, hy + 2.4); c.lineTo(hx - 2.4, hy + 0.8); c.closePath(); c.fill();
    pfHi = cv; return cv;
  }
  // 중계 카메라: 공이 갈 곳을 조금 앞서 보며 가까이 따라간다 (내야 3.6배 · 외야 3배). 선수는 화면에서 작게 — 진짜 중계처럼 [기본값 M9]
  const PCAM = { zIn: 3.6, zOut: 3.0, z0: 2.4, spr: 1.25 };
  // 홈인 장면: 주자가 홈을 밟기 1.9초 전부터 카메라가 홈 쪽으로 넘어가 주자를 비추고, 밟은 뒤 0.6초 지나면 다시 공으로 (같은 때 다른 베이스에서 OUT/SAFE가 나면 그쪽을 본다)
  function scoreFoc(P, t) {
    let best = null;
    for (const r of P.runs) {
      if (r.sc == null || r.sc > P.dur) continue;
      if (P.calls.some(c => c.txt !== '득점' && c.at !== PT.HOME && Math.abs(c.t - r.sc) < 0.8)) continue;
      const w = Math.max(0, Math.min(1, (t - (r.sc - 1.9)) / 0.6)) * Math.max(0, Math.min(1, (r.sc + 1.2 - t) / 0.6));
      if (w > 0 && (!best || w > best[2])) { const rp = basePos(rsAt(r, t)); best = [lerp(rp[0], PT.HOME[0], 0.35), lerp(rp[1], PT.HOME[1], 0.35), w]; }
    }
    return best;
  }
  // 주자가 있는 타구 (사용자 요청): 공만 가까이 따라가면 뛰는 주자가 안 보인다 → 공과 아직 뛰는 주자가 함께 들어오게 잡는다
  function wideCam(P, t) {
    let x = 0, y = 0, z = 0; const n = 12, WW = PF.W / PF.K, HH = PF.H / PF.K, q = Math.max(0, t), h0 = P.a === 'FO' || P.a === 'SF' ? P.ball.find(s => s.kind === 'hold') : null, tc = h0 ? h0.t0 : null;   // tc: 뜬공을 잡는 때 — 그 앞뒤로는 공 쪽을 비춘다
    for (let i = 0; i < n; i++) {
      const tt = Math.max(0, q - 0.35 + i * 0.05), b = playBall(P, tt), pts = b ? [[b[0], b[1] - b[2] * 0.3]] : [];
      if (tc == null || tt < tc - 1 || tt > tc + 0.7) for (const r of P.runs) { if (r.out != null && tt > r.out + 0.4 || r.sc != null && tt > r.sc + 0.5 || r.bat && tt < 0.8 && b) continue; pts.push(basePos(rsAt(r, tt))); }
      if (!pts.length) pts.push(PT.MOUND);
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      x += (x0 + x1) / 2; y += (y0 + y1) / 2 - 3; z += Math.max(1.12, Math.min(2.7, WW / (x1 - x0 + 34), HH / (y1 - y0 + 44)));
    }
    x /= n; y /= n; z /= n; const hw = WW / (2 * z), hh = HH / (2 * z);
    return [Math.max(hw, Math.min(WW - hw, x)), Math.max(hh, Math.min(HH - hh, y + 2)), z];
  }
  function playCam(P, t) {
    if (P.wide) return wideCam(P, t);
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < 6; i++) {
      const tt = Math.max(0, t + (i - 1) * 0.06), b = playBall(P, tt), bt = P.runs[0];
      const hg = P.ball.find(s => s.gone), hf = hg ? Math.min(0.95, 106 / dst(hg.b, PT.HOME)) : 0, hk = hg ? (tt - hg.t0) / (hg.t1 - hg.t0) : 0;   // 홈런: 공이 펜스를 넘는 곳을 1.4초 더 비춘 뒤 타자에게
      let p = hg && hk >= hf && tt < hg.t1 + 1.4 ? [lerp(PT.HOME[0], hg.b[0], hf), lerp(PT.HOME[1], hg.b[1], hf)] : b ? [b[0], b[1] - b[2] * 0.3] : basePos(rsAt(bt, tt));
      const d = dst(p, PT.HOME); let zz = d < 55 ? PCAM.zIn : d > 100 ? PCAM.zOut : PCAM.zIn - (d - 55) / 45 * (PCAM.zIn - PCAM.zOut);
      const f = scoreFoc(P, tt); if (f) { const w = f[2] * f[2] * (3 - 2 * f[2]); p = [lerp(p[0], f[0], w), lerp(p[1], f[1], w)]; zz = lerp(zz, 3.3, w); }
      x += p[0]; y += p[1]; z += zz;
    }
    x /= 6; y /= 6; z /= 6; z = lerp(PCAM.z0, z, Math.min(1, t / 0.6));
    const hw = PF.W / (2 * z * PF.K), hh = PF.H / (2 * z * PF.K), WW = PF.W / PF.K, HH = PF.H / PF.K;
    return [Math.max(hw, Math.min(WW - hw, x)), Math.max(hh, Math.min(HH - hh, y + 2)), z];
  }
  // 플레이 대본에서 동작·효과 순간을 뽑는다 (한 번만): 잡기 · 던지기 · 슬라이딩 · 심판 · 먼지 · 펜스 흔들림 · 홈런 불꽃
  const BASEIX = b => b === PT.B1 ? 1 : b === PT.B2 ? 2 : b === PT.B3 ? 3 : b === PT.HOME ? 4 : 0;
  // 도루 장면 (사용자 요청): 투수가 던지는 순간 주자가 뛰고 → 포수가 받아 베이스로 송구 → 베이스 심판이 세이프/아웃. 결과는 엔진이 정한 대로, 실제 플레이 속도 (PLV)
  function buildStealPlay(o) {
    const R = plRng(o.seed || 'sb'), V = PLV, from = o.from || 1, to = from + 1, ok = !!o.ok, rv = (lo, hi) => lo + (hi - lo) * R();
    const F = {}, ball = [], calls = [], runs = [];
    for (const k in FPOS) F[k] = [[0, FPOS[k][0], FPOS[k][1]]];
    const fAt = (k, t) => trAt(F[k], t);
    const moveBy = (k, t0, p, t1) => { const tr = F[k], last = tr[tr.length - 1]; t0 = Math.max(t0, last[0]); const q = trAt(tr, t0); if (t0 > last[0]) tr.push([t0, q[0], q[1]]); tr.push([Math.max(t1, t0 + 0.05), p[0], p[1]]); };
    const bag = b => b === 2 ? [PT.B2[0], PT.B2[1] + 1] : b === 3 ? [PT.B3[0] + 1, PT.B3[1]] : [PT.HOME[0], PT.HOME[1] + 2];
    if (o.po) {   // 견제사: 투수가 1루로 던지고, 리드한 주자는 돌아오다 태그
      const b1 = [PT.B1[0] - 1, PT.B1[1]], lead = 1.14, tT = 0.45, tA = tT + dst(PT.MOUND, b1) / V.thr, tCall = tA + 0.15;
      ball.push({ t0: 0, t1: 0, kind: 'hold', k: 'P' });
      ball.push({ t0: tT, t1: tA, a: [PT.MOUND[0], PT.MOUND[1] - 1], b: b1, h: 3, kind: 'thr' });
      ball.push({ t0: tA, t1: tA, kind: 'hold', k: '1B' });
      moveBy('1B', 0.1, b1, 0.4);
      runs.push({ id: o.id, bat: false, tr: [[0, lead, 0], [tT, lead + 0.02, 0], [tCall, 1.04, 0]], out: tCall, sc: null });
      (o.others || []).forEach((id, i) => { if (id && i !== 0) runs.push({ id, bat: false, tr: [[0, i + 1, 0]], out: null, sc: null }); });
      calls.push({ t: tCall, at: PT.B1, txt: 'OUT', col: '#f87171' });
      return { cam: [92, 92, 1.6], a: 'PO', dur: tCall + 1.9, F, ball, calls, runs, tCap: tCall, cap: '견제사!' };
    }
    const cov = to === 2 ? (R() < 0.5 ? 'SS' : '2B') : '3B';
    const tRel = 0.25, tMitt = tRel + rv(0.42, 0.5);   // 투구: 손을 떠나 미트까지
    ball.push({ t0: 0, t1: 0, kind: 'hold', k: 'P' });
    ball.push({ t0: tRel, t1: tMitt, a: [PT.MOUND[0], PT.MOUND[1] - 1], b: [FPOS.C[0], FPOS.C[1] - 1], h: 2, kind: 'thr' });
    ball.push({ t0: tMitt, t1: tMitt, kind: 'hold', k: 'C' });
    const sp = V.run * (o.spd || 1), lead = from + 0.12, tGo = tRel - 0.12;
    const tRun = tGo + (to - lead) * BASE_D / sp;   // 주자가 베이스에 닿는 때
    const tThr = tMitt + V.xfer * 0.8, bp = bag(to), dThr = dst(FPOS.C, bp);
    let tArr = tThr + dThr / V.thr;   // 송구가 베이스에 닿는 때
    moveBy(cov, tRel, bp, Math.min(tArr - 0.05, tRel + dst(FPOS[cov], bp) / V.ifr));
    let tCall;
    if (ok) { if (tArr < tRun + 0.12) tArr = tRun + rv(0.12, 0.3); tCall = tRun; }   // 세이프: 주자가 먼저
    else { tCall = tArr + 0.12; }   // 아웃: 공이 먼저, 주자는 태그에 걸린다
    ball.push({ t0: tThr, t1: tArr, a: [FPOS.C[0], FPOS.C[1] - 2], b: bp, h: Math.min(7, 2 + dThr * 0.05), kind: 'thr' });
    ball.push({ t0: tArr, t1: tArr, kind: 'hold', k: cov });
    const r = { id: o.id, bat: false, tr: [[0, lead, 0], [tGo, lead, 0], [ok ? tRun : tCall, ok ? to : to - 0.08, 0]], out: ok ? null : tCall, sc: null }; runs.push(r);
    (o.others || []).forEach((id, i) => { if (id && i + 1 !== from) runs.push({ id, bat: false, tr: [[0, i + 1, 0]], out: null, sc: null }); });
    calls.push({ t: tCall, at: BASES[to], txt: ok ? 'SAFE' : 'OUT', col: ok ? '#4ade80' : '#f87171' });
    const cap = ok ? `${to}루 도루 성공!` : '도루 실패';
    return { cam: [80, 86, 1.45], a: ok ? 'SB' : 'CS', dur: tCall + 1.9, F, ball, calls, runs, tCap: tCall, cap };
  }
  function playFx(P) {
    const fx = { pose: [], burst: [], shake: [], slide: [], ump: [], cheer: null }, B = P.ball; let holder = null;
    for (let i = 0; i < B.length; i++) {
      const s = B[i], prev = B[i - 1], nx = B[i + 1];
      if (s.kind === 'hold') {
        const low = prev && prev.kind === 'gnd', air = prev && prev.kind === 'air';
        fx.pose.push({ k: s.k, t0: s.t0 - (air ? 0.45 : low ? 0.3 : 0.2), t1: s.t0 + 0.25, rows: low ? SPRP.catchLo : SPRP.catchHi });
        fx.burst.push({ t: s.t0, k: s.k, kind: 'pop' }); holder = s.k;
      } else if (s.kind === 'thr' && holder) fx.pose.push({ k: holder, t0: s.t0 - 0.12, t1: s.t0 + 0.18, rows: SPRP.pitThrow });
      if (s.kind === 'air' && nx && nx.kind === 'gnd' && Math.abs(nx.t0 - s.t1) < 0.01) fx.burst.push({ t: s.t1, at: s.b, kind: 'land' });
      if (s.kind === 'gnd' && dst(s.b, PT.HOME) >= 105 && !(prev && prev.kind === 'gnd' && dst(prev.b, PT.HOME) >= 105)) { fx.shake.push(s.t1); fx.burst.push({ t: s.t1, at: s.b, kind: 'wall' }); }
      if (s.gone) { const f = Math.min(0.95, 112 / dst(s.b, PT.HOME)); fx.burst.push({ t: s.t0 + (s.t1 - s.t0) * f, at: [lerp(PT.HOME[0], s.b[0], f), lerp(PT.HOME[1], s.b[1], f)], kind: 'hr' }); fx.cheer = [s.t1 + 1.2, s.t1 + 4]; }
    }
    for (const q of P.acts || []) {   // 몸을 날리는 동작이 다른 동작보다 먼저
      fx.pose.unshift({ k: q.k, t0: q.t0, t1: q.t1, rows: q.kind === 'dive' ? SPRP.dive : q.kind === 'jump' ? SPRP.jump : q.kind === 'throw' ? SPRP.pitThrow : SPRP.catchHi, flip: q.flip, lift: q.kind === 'jump' ? 1 : 0 });
      if (q.kind === 'dive') fx.burst.push({ t: q.t0 + 0.32, k: q.k, kind: 'dust' });
    }
    for (const cl of P.calls) {
      if (cl.txt !== 'OUT' && cl.txt !== 'SAFE') continue;
      const bi = BASEIX(cl.at); fx.ump.push({ t: cl.t, at: cl.at, safe: cl.txt === 'SAFE', bi });
      if (bi < 2) continue;   // 1루는 뛰어 지나간다
      for (const r of P.runs) { const s1 = rsAt(r, cl.t), s0 = rsAt(r, cl.t - 0.4); if (s1 > bi - 0.35 && s1 <= bi + 0.02 && s1 - s0 > 0.05) { fx.slide.push({ r, t0: cl.t - 0.35, t1: cl.t + 0.6 }); fx.burst.push({ t: cl.t - 0.1, at: BASES[bi], kind: 'dust' }); } }
    }
    return fx;
  }
  function drawBurst(c, bu, X, Y, age) {   // 효과 하나 (캔버스 픽셀 좌표)
    const R = PF.R;
    if (bu.kind === 'pop') { const k = age / 0.2; c.strokeStyle = `rgba(255,255,255,${1 - k})`; c.lineWidth = 1.2 * R; c.beginPath(); c.ellipse(X, Y - 8 * R, (2 + k * 6) * R, (1.4 + k * 4) * R, 0, 0, 7); c.stroke(); return; }
    if (bu.kind === 'hr') {
      const k = age / 1.6;   // 불꽃 세 번 (조금씩 늦게, 자리를 옮겨 가며)
      for (let j = 0; j < 3; j++) {
        const kk = k * 1.6 - j * 0.3; if (kk <= 0 || kk >= 1) continue; const ox = (j - 1) * 16 * R, oy = -(20 + (j % 2) * 8) * R;
        for (let i = 0; i < 26; i++) { const a = i * (Math.PI * 2 / 26) + j, d = Math.sqrt(kk) * (16 + (i % 3) * 4) * R, s = (3 - kk * 1.8) * R; c.globalAlpha = 1 - kk; c.fillStyle = ['#fde047', '#fb923c', '#ffffff', '#f472b6'][(i + j) % 4]; c.fillRect(X + ox + Math.cos(a) * d - s / 2, Y + oy + Math.sin(a) * d + kk * kk * 8 * R - s / 2, s, s); }
      }
      c.globalAlpha = 1; return;
    }
    const k = age / 0.6, col = bu.kind === 'land' ? '#d9f99d' : '#d6b48a';
    for (let i = 0; i < 10; i++) { const a = i * 0.63 + (bu.kind === 'wall' ? Math.PI : 0) * 0.5, d = Math.sqrt(k) * (bu.kind === 'wall' ? 7 : 5) * R * (0.7 + (i % 3) * 0.2), s = (1.6 - k * 1.2) * R; c.globalAlpha = 0.85 * (1 - k); c.fillStyle = col; c.beginPath(); c.arc(X + Math.cos(a) * d, Y + Math.sin(a) * d * 0.5 - k * 2 * R, s, 0, 7); c.fill(); }
    c.globalAlpha = 1;
  }
  function drawPlay(c, st) {
    const P = st.play, t = Math.max(0, st.sec), R = PF.R, K = PF.K, fx = P._fx || (P._fx = playFx(P));
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#55627f'; c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    const [cx, cy, z] = P.cam || playCam(P, t), W0 = [R * z, 0, 0, R * z, R * (PF.W / 2 - z * K * cx), R * (PF.H / 2 - z * K * cy)];
    for (const ts of fx.shake) if (t >= ts && t < ts + 0.3) { const a = (1 - (t - ts) / 0.3) * 2.2 * R; W0[4] += Math.sin(t * 95) * a; W0[5] += Math.cos(t * 77) * a * 0.6; }   // 펜스에 맞으면 화면이 흔들린다
    c.setTransform(...W0); c.imageSmoothingEnabled = true; c.drawImage(fieldHi(), 0, 0, PF.W, PF.H); c.imageSmoothingEnabled = false;
    const scr = (wx, wy) => [W0[0] * sx(wx) + W0[4], W0[3] * sy(wy) + W0[5]];   // 세계 → 캔버스 픽셀
    const sprK = R * PCAM.spr;
    const spr = (rows, wx, wy, pal, flip, al, name) => {   // 선수는 화면 크기를 고정해서 그린다 (확대해도 커지지 않게)
      const [X, Y] = scr(wx, wy); if (X < -60 || X > c.canvas.width + 60 || Y < -60 || Y > c.canvas.height + 80) return;
      c.setTransform(sprK, 0, 0, sprK, X - sprK * sx(wx), Y - sprK * sy(wy)); drawSpr(c, rows, wx, wy, pal, flip, al);
      if (name && (al == null || al > 0.5)) txt(c, name, X / R, Y / R - 21 * PCAM.spr, 5.5, '#fef3c7');
      c.setTransform(...W0);
    };
    const nm = p => p && p.name ? String(p.name).slice(0, 4) : '';
    const dpo = k => playerPal(st.field && st.field[k], st.defColor, st.defHome), opo = id => playerPal(id && st.pl ? st.pl(id) : null, st.offColor, !st.defHome);
    const runF = Math.floor(t * 9) % 2 ? SPRP.run1 : SPRP.run2, BX = PT.HOME[0] + (st.lefty ? 7 : -7);
    // 뜬공 떨어질 자리 표시 (잡으러 가는 곳)
    const live = P.ball.filter(s => s.kind === 'air' && s.h > 10 && t >= s.t0 && t < s.t1 && !s.gone)[0];
    if (live) { const [X, Y] = scr(live.b[0], live.b[1]), rr = 9 * R * PCAM.spr, sp = t * 5; c.setTransform(1, 0, 0, 1, 0, 0); c.lineWidth = 2.2 * R; c.strokeStyle = 'rgba(163,230,53,.9)'; for (let i = 0; i < 2; i++) { c.beginPath(); c.ellipse(X, Y, rr, rr * 0.6, 0, sp + i * Math.PI, sp + i * Math.PI + 2.2); c.stroke(); } c.setTransform(...W0); }
    for (const k of ['CF', 'LF', 'RF', '2B', 'SS', '1B', '3B', 'P']) {
      const p = trAt(P.F[k], t), q = trAt(P.F[k], Math.max(0, t - 0.06)), mv = dst(p, q) > 0.05;
      const po = fx.pose.find(x => x.k === k && t >= x.t0 && t < x.t1);
      const fr = po ? po.rows : k === 'P' && t < 0.12 ? SPRP.pitThrow : mv ? runF : k === 'P' ? SPRP.pitSet : SPRP.stand;
      const lf = po && po.lift ? Math.sin(Math.PI * (t - po.t0) / (po.t1 - po.t0)) * 5 : 0;
      spr(fr, p[0], p[1] - lf, dpo(k), po && po.flip != null ? po.flip : mv ? p[0] < q[0] : p[0] > 80, 1, nm(st.field && st.field[k]));
    }
    const ord = P.runs.slice().sort((x, y) => rsAt(y, t) - rsAt(x, t));
    for (const r of ord) {
      const s = rsAt(r, t), s0 = rsAt(r, Math.max(0, t - 0.06)), mv = Math.abs(s - s0) > 0.0005;
      let [x, y] = basePos(s); if (r.bat && s < 0.03) { x = BX; y = PT.HOME[1] + 3; } else x += r.bat ? 0 : 2;
      let al = 1; if (r.out != null && t > r.out + 0.5) al = Math.max(0, 1 - (t - r.out - 0.5) / 0.6); if (r.sc != null && t > r.sc + 0.4) al = Math.max(0, 1 - (t - r.sc - 0.4) / 0.4);
      if (al <= 0) continue;
      const sl = fx.slide.some(x => x.r === r && t >= x.t0 && t < x.t1), ch = r.bat && fx.cheer && t >= fx.cheer[0] && t < fx.cheer[1] && Math.floor(t * 3) % 2 === 0;
      const fr = sl ? SPRP.slide : ch ? SPRP.cheer : r.bat && t < PLV.lead ? SPRP.batSwing : mv ? runF : SPRP.stand, px = basePos(s0)[0];
      spr(fr, x, y, opo(r.id), r.bat && s < 0.03 ? st.lefty : mv && basePos(s)[0] < px, al, r.bat && st.batterName ? String(st.batterName).slice(0, 5) : nm(st.pl && st.pl(r.id)));
    }
    const cp = trAt(P.F.C, t), cMv = dst(cp, FPOS.C) > 0.5, cpo = fx.pose.find(x => x.k === 'C' && t >= x.t0 && t < x.t1);
    spr(cpo ? cpo.rows : cMv ? SPRP.stand : SPRP.catcher, cp[0], cp[1], dpo('C'));
    // 심판: 홈은 주심이, 1·2·3루는 그 베이스 옆에 나와서 아웃(주먹 위로) · 세이프(팔 벌림)
    const upal = UMP, uSig = u => t >= u.t ? (u.safe ? SPRP.umpSafe : SPRP.umpOut) : SPRP.ump;
    const uH = fx.ump.find(u => u.bi === 4 && t >= u.t - 0.9 && t < u.t + 1.3);
    spr(uH ? uSig(uH) : SPRP.umpB, FPOS.C[0] + 6, FPOS.C[1] + 3, upal);
    for (const u of fx.ump) if (u.bi && u.bi < 4 && t >= u.t - 0.9 && t < u.t + 1.3) spr(uSig(u), u.at[0] + (u.bi === 3 ? -7 : 7), u.at[1] - 6, upal, u.bi !== 3, Math.min(1, (t - u.t + 0.9) / 0.3));
    // 먼지 · 잡는 소리 · 홈런 불꽃
    c.setTransform(1, 0, 0, 1, 0, 0);
    for (const bu of fx.burst) { const age = t - bu.t, du = bu.kind === 'pop' ? 0.2 : bu.kind === 'hr' ? 1.6 : 0.6; if (age < 0 || age >= du) continue; const p = bu.at || trAt(P.F[bu.k], bu.t), [X, Y] = scr(p[0], p[1]); drawBurst(c, bu, X, Y, age); }
    c.setTransform(...W0);
    // 공: 그림자는 땅에, 공은 높이만큼 위에 (크기는 화면 기준)
    const b = playBall(P, t);
    if (b) {
      const [x, y, h] = b, [gx, gy] = scr(x, y), [bx, by] = scr(x, y - h), s = Math.round(3.6 * R * PCAM.spr), hs = Math.min(1, h / 30);
      c.setTransform(1, 0, 0, 1, 0, 0);
      for (let i = 6; i >= 1; i--) { const q = playBall(P, t - i * 0.03); if (!q) continue; const [qx, qy] = scr(q[0], q[1] - q[2]); if (Math.hypot(qx - bx, qy - by) < 2) continue; c.fillStyle = `rgba(255,255,255,${0.3 * (1 - i / 7)})`; c.beginPath(); c.arc(qx, qy - s * 0.5, s * 0.6 * (1 - i / 9), 0, 7); c.fill(); }   // 공 꼬리 c.fillStyle = `rgba(0,0,0,${0.35 - hs * 0.2})`; c.beginPath(); c.ellipse(gx, gy, s * (0.9 - hs * 0.4), s * 0.45, 0, 0, 7); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(bx, by - s * 0.5, s * 0.62, 0, 7); c.fill(); c.strokeStyle = '#c4352b'; c.lineWidth = Math.max(1, s * 0.16); c.beginPath(); c.arc(bx - s * 0.2, by - s * 0.5, s * 0.4, -0.9, 0.9); c.stroke();
      c.setTransform(...W0);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    for (const cl of P.calls) if (t >= cl.t && t < cl.t + 1.3) {
      const k = Math.min(1, (t - cl.t) / 0.15), big = cl.txt !== '득점';
      if (big && P.calls.some(q => q !== cl && q.txt !== '득점' && q.t > cl.t && t >= q.t)) continue;   // 다음 판정이 나오면 앞 글자는 지운다
      if (big) txt(c, cl.txt, PF.W / 2 + (1 - k) * 40, 62, 26 + (1 - k) * 10, cl.col);   // OUT · SAFE 크게 가운데
      else { const [X, Y] = scr(cl.at[0], cl.at[1]); txt(c, cl.txt + '!', Math.max(24, Math.min(PF.W - 24, X / R)), Math.max(44, Math.min(PF.H - 6, Y / R)) - 16 - k * 2, 14 + (1 - k) * 4, cl.col); }
    }
    if (P.sup != null && t >= P.sup && t < P.sup + 1.7) { const k = Math.min(1, (t - P.sup) / 0.18); txt(c, '슈퍼플레이!', PF.W / 2, 154 - k * 4, 14 + (1 - k) * 8, Math.floor(t * 8) % 2 ? '#fde047' : '#ffffff'); }
    // 화면 고정: 전광판 · 미니 다이아몬드(주자 · 아웃) · 자막 · 볼카운트
    scoreBd(c, st);
    const mx = 22, my = 38, mr = 10; c.fillStyle = 'rgba(17,24,39,.55)'; c.beginPath(); c.moveTo(mx, my - mr - 3); c.lineTo(mx + mr + 3, my); c.lineTo(mx, my + mr + 3); c.lineTo(mx - mr - 3, my); c.closePath(); c.fill();
    const occ = [false, false, false]; for (const r of P.runs) { const s = rsAt(r, t), gone = (r.out != null && t > r.out) || (r.sc != null && t >= r.sc); if (!gone && s >= 0.98 && s < 3.99 && Math.abs(s - Math.round(s)) < 0.15) occ[Math.round(s) - 1] = true; }
    [[mx + mr, my], [mx, my - mr], [mx - mr, my]].forEach((p, i) => { c.fillStyle = occ[i] ? '#fde047' : 'rgba(255,255,255,.4)'; c.fillRect(p[0] - 2.5, p[1] - 2.5, 5, 5); });
    txt(c, `${st.outs} Out`, mx, my + 2.5, 6, '#fca5a5');
    if (P.cap && t >= P.tCap) txt(c, P.cap, PF.W / 2, 172, P.a === 'HR' ? 20 : 15, P.a === 'HR' ? '#fde68a' : '#ffffff');
    if (st.cnt) txt(c, `${st.cnt.b}B ${st.cnt.s}S`, 8, 196, 11, '#fde68a', 'left');
  }
  // 애니메이션 루프 (관전 화면 캔버스가 있을 때만)
  // 이기면 우승·메달인 경기를 직접 이겼으면 마지막 장면 뒤에 헹가래 (경기 스킵이면 없음)
  function cupGo(w) { const g = w.g, v = g.v, my = v.mine; if (g.cup || !v.done || w.anim || w.replay || w.live || (w.ctl && w.ctl.off) || !(v.score[my] > v.score[1 - my])) return; g.cup = 1; if (g.champ) G().cupScene(Object.assign({ color: w.colors[my] }, g.champ)); else G().fieldScene(G().fsWin(v, v.sides.map(s => lgTeamName(w.lg, s.tid)), w.colors)); }
  function pitchLoop() {
    const w = X.watch, cv = document.getElementById('x-pcv');
    if (!w || !cv) { if (w) w.raf = null; return; }
    cupGo(w);
    const c = cv.getContext('2d'), v = w.g.v, A = w.anim;
    // 73차: 폰에서 앱을 내렸다 오거나 메모리가 모자라면 브라우저가 캔버스 그림을 지운다 → 미리 그려 둔 배경·얼굴을 다시 만들고, 화면 캔버스도 새로
    if (gfxLost()) gfxReset();
    if (c.isContextLost && c.isContextLost()) { gfxReset(); w.raf = null; G().render(); return; }
    // 하이라이트 타석은 결과 전에 공 하나하나 (A.pre: 마지막 공 전까지 볼·스트라이크·헛스윙·파울, 한 공에 A.PP ms)
    if (w.play && !A) { ppDraw(w, c, v); w.raf = requestAnimationFrame(pitchLoop); return; }   // 2026-12-22: 직접 플레이 중에는 인생모드처럼 투수 뒤 중계 시점
    if (A && A.steal) { stealDraw(w, c, v, A); if (performance.now() - A.start >= A.dur) animEnd(w); w.raf = requestAnimationFrame(pitchLoop); return; }
    if (A && A.r) { paDraw(w, c, v, A); if (performance.now() - A.start >= A.dur) animEnd(w); w.raf = requestAnimationFrame(pitchLoop); return; }   // 하이라이트·직접 승부 타석: 인생모드와 같은 장면
    const preT = (A && A.preT) || 0, elAll = A ? performance.now() - A.start : 0, inPre = !!(A && preT && elAll < preT);
    const t = A ? Math.min(1, Math.max(0, elAll - preT) / (A.dur - preT)) : null;
    const ev = A ? A.ev : null, offT = ev ? ev.t : v.half, defT = 1 - offT;
    const bp = v.batter() && v.batter().p, names = [0, 1].map(i => lgTeamName(w.lg, v.sides[i].tid));
    const sc = ev ? ev.sc : v.score;
    // 하이라이트 두 장면: 중계 시점으로 투구·타격 → 공이 맞으면 경기장으로 넘어가 수비·송구·주루 (삼진·볼넷은 중계 시점만)
    const el = A ? Math.max(0, elAll - preT) : 0, hit = ev && ev.pa && ['K', 'BB', 'IBB'].indexOf(ev.pa.a) < 0;
    const inBC = inPre || (A && A.close && (!hit || el < A.bc)) || (!A && w.card);
    const tBC = A && A.close ? (hit ? Math.min(0.6, el / A.bc * 0.6) : t) : t, tField = A && A.close && hit ? 0.3 + 0.7 * Math.min(1, (el - A.bc) / (A.dur - preT - A.bc)) : t;
    if (inBC) {   // 하이라이트: 투수 뒤 중계 시점 (작전 카드를 고르는 동안은 대기 장면)
      const fieldNow = Object.assign(Object.fromEntries(v.order[defT].map(x => [x.slot, x.p])), { P: v.cur[defT].p });
      const batP = ev ? M.lgPlayer(w.lg, ev.pa.b) : bp;
      const pal = { lefty: ev ? ev.lefty : bp && M.handOf(bp) === 'L', pitPal: playerPal(fieldNow.P, w.colors[defT], defT === 1), catPal: playerPal(fieldNow.C, w.colors[defT], defT === 1), batPal: playerPal(batP, w.colors[offT], offT === 1), umpPal: sprPal('#26272b', true) };
      if (inPre) {   // 공 하나: 그 공 던지기 전 카운트 → 던진 뒤 카운트
        const i = Math.min(A.pre.length - 1, Math.floor(elAll / A.PP)), tp = Math.min(1, (elAll - i * A.PP) / (A.PM || A.PP));   // 던지는 동작 뒤에는 결과·카운트를 잠깐 멈춰 보여 준다
        drawBroadcast(c, Object.assign({ pk: A.pre[i], side: (i * 5 + A.pre.length) % 3 - 1, t: tp, cnt: pitchCnt(A.pre, tp > 0.55 ? i + 1 : i) }, pal));
        w.raf = requestAnimationFrame(pitchLoop); return;
      }
      const lastQ = ev && ev.pa && ev.pa.mine && ev.pa.pit && ev.pa.pit.length ? ev.pa.pit : null;   // 직접 한 타석: 마지막 공도 실제 구종·코스로
      drawBroadcast(c, Object.assign({ ev, t: tBC, cnt: lastQ ? ppCnt(lastQ, lastQ.length - 1) : A && A.pre ? pitchCnt(A.pre, A.pre.length) : null }, lastQ ? { pv: lastQ[lastQ.length - 1], dots: lastQ.slice(0, -1).map(x => [x.x, x.z, x.k]) } : {}, pal));
      if (A && t >= 1) w.anim = null; w.raf = requestAnimationFrame(pitchLoop); return;
    }
    drawPitch(c, { defColor: w.colors[defT], offColor: w.colors[offT], defHome: defT === 1, ev, t: tField, bases: v.base.map(Boolean), lefty: ev ? ev.lefty : bp && M.handOf(bp) === 'L',
      names, score: sc, outs: Math.min(3, ev && ev.pa ? ev.pa.outs : v.outs), field: Object.assign(Object.fromEntries(v.order[defT].map(x => [x.slot, x.p])), { P: v.cur[defT].p }), pl: id => M.lgPlayer(w.lg, id), basePl: v.base, batterId: bp ? bp.id : null, innTxt: `${(ev || v).inn}회${(ev ? ev.half : v.half) ? '말' : '초'}`, batterName: ev ? '' : bp ? bp.name : '' });
    if (A && t >= 1) w.anim = null;
    w.raf = requestAnimationFrame(pitchLoop);
  }
  // ================================================================
  // 경기 관전 (내 구단 경기를 한 타석씩 본다. 플레이는 자동, 감독은 타임을 불러 교체·작전)
  // ================================================================
  const W_SPEED = { slow: 2200, normal: 1100, fast: 350 };
  const W_ANIM = { slow: 2600, normal: 1700 };   // 타석 애니메이션 길이
  const W_QUICK = 160;   // 하이라이트 모드에서 평범한 타석 (글자만)
  function watchStart() {
    const lg = league(); if (!lg) return;
    const g = X.mode === 'on' ? M.onGameObj(lg) : lg.cur.phase === 'post' ? M.watchPost(lg) : M.watchDay(lg);   // 온라인은 시리즈 다음 경기, 포스트시즌이면 내 시리즈 다음 경기
    if (!g) { saveLeague(); X.msg = X.mode === 'on' ? '진행 중인 시리즈가 없다' : '오늘은 내 구단 경기가 없다'; G().render(); return; }
    g.v.ctl.auto = false;   // 관전 중 내 구단 교체는 감독만 (하이라이트 작전 카드에서)
    { const U = lg.club.uni || UNI_DEF, myHome = g.v.sides[1].tid === lg.my, us = uniSide(U, myHome ? "home" : "away"), col = kitCols(U, myHome ? 'home' : 'away') || uniCols(us.id, lg.club.color, us.pat, us.acc); X.uniMap = { [lg.club.color + 'H']: col, [lg.club.color + 'A']: col }; palCache.clear(); }   // 내 구단 유니폼 (홈·원정)
    const tc = tid => tid === lg.my ? lg.club.color : tid === M.OPP ? ((lg.on.ser && lg.on.ser.snap.club.color) || '#3d4a5c') : ((lg.teams.find(x => x.id === tid) || {}).color || "#3d4a5c");
    X.watch = { g, lg, speed: "normal", paused: false, alerts: true, hl: true, card: null, cardKey: -1, inHL: false, quick: false, timer: null, alertTxt: "", colors: [tc(g.v.sides[0].tid), tc(g.v.sides[1].tid)], seen: 0, anim: null, raf: null, ctl: X.mode === 'on' && window.Life && Life.pjExt ? { mode: 'hl' } : null };   // 빌드 103 (사용자 요청): 랭킹전은 자동으로 가다가 하이라이트 타석만 직접 (공마다)
    if (!g.v.log.some(e => e.pa)) { const w = X.watch; w.paused = true; G().fieldScene(G().fsHi(g.v, g.v.sides.map(s => lgTeamName(lg, s.tid)), w.colors), () => { if (X.watch !== w) return; w.paused = false; G().render(); }); }   // 경기 전 인사
    if (X.watch.ctl) g.v.ctl.auto = true;   // 직접 승부 모드: 평소 교체는 감독 AI (직접 승부 카드에서 내가 바꿀 수도 있다)
    G().App.view = 'x-watch'; G().render(); window.scrollTo(0, 0);
  }
  // 빌드 103: 커리어 모드 직접 경기 — 엔진 경기 하나를 같은 관전 화면에서. 내 선수(ids)가 나오는 타석마다 공 하나씩 고른다
  //   o: { g, lg (이름·색만 담은 가짜 리그), ids, colors, done(box) 끝까지 했을 때, quit() 그만둘 때 }
  function extWatch(o) {
    const g = o.g; g.v.ctl.auto = true; X.uniMap = {}; palCache.clear();
    X.watch = { g, lg: o.lg, speed: "normal", paused: false, alerts: true, hl: true, card: null, cardKey: -1, inHL: false, quick: false, timer: null, alertTxt: "", colors: o.colors, seen: 0, anim: null, raf: null, ctl: { mode: 'all', ids: new Set(o.ids) }, ext: { done: o.done, quit: o.quit } };
    G().App.view = 'x-watch'; G().render(); window.scrollTo(0, 0);
  }
  function extQuit() { const w = X.watch; if (!w || !w.ext) return; clearTimeout(w.timer); w.timer = null; playOff(w); const E = w.ext; X.watch = null; E.quit(); }
  function watchEnd(toBox) {
    const w = X.watch; if (!w) return;
    if (w.mg) { mgBack(w, toBox, !w.g.v.done); return; }
    clearTimeout(w.timer); w.timer = null;
    playOff(w);
    if (!w.g.closed) w.g.finish();
    if (w.ext) { const E = w.ext; X.watch = null; E.done(w.g.v.box, toBox, !!w.pk); return; }   // 빌드 103: 커리어 직접 경기 — 결과를 커리어로 돌려준다
    if (w.replay) { const id = w.g.id; X.watch = null; G().App.view = MODE[X.mode].view; G().render(); if (toBox) { if (SL.lg && SL.lg.cur.box[id]) slBoxOpen(id); else boxSheet(w.g.v.box, t => slTn(w.lg, t), pid => { const p = w.lg.players[pid]; return p ? p.name : pid; }, w.g.title || ''); } return; }   // 리그전 관전: 리그는 그대로 (결과는 경기가 끝난 뒤 리그 계산으로 올라간다)
    if (w.lg.cur.phase === 'post') M.postSkipOthers(w.lg);   // 내 시리즈가 끝났으면 다른 시리즈는 결과만
    saveLeague();
    const id = w.g.id; X.watch = null; X.calM = null;
    G().App.view = MODE[X.mode].view; G().render();
    if (toBox) { const lg = league(), b = lg.cur.myBox[id]; if (b) b.on ? onBoxSheet(lg, id) : boxSheet(b, t => lgTeamName(lg, t), pid => lgName(lg, pid), M.dateTxt(lg.year, b.day)); }
  }
  // ---------- 하이라이트: 작전을 낼 순간(타석 전)과 볼 만한 결과(타석 후) ----------
  //   타석 전: 내 공격 득점권·후반 접전 주자 / 내 수비 상대 득점권 접전·투구 수 95+ → 작전 카드
  //   타석 후: 홈런·득점·병살·작전 카드를 낸 타석 → 픽셀 애니메이션. 그 밖 평범한 타석은 글자만 빠르게
  function decisionNow(w) {
    const v = w.g.v, my = v.mine; if (my < 0 || v.done) return null;
    // 하이라이트 조건 (한 경기 평균 약 7번): 4회부터 3점 차 이내 득점권 / 7회부터 2점 차 이내 주자 있음 / 8회부터 3점 차 이내 주자 있음
    const inn = v.inn, gap = Math.abs(v.score[my] - v.score[1 - my]), diff = v.score[my] - v.score[1 - my];
    const b = v.base, risp = !!(b[1] || b[2]), on = risp || !!b[0], bx = v.batter();
    if (!bx || v.over || v.outs >= 3) return null;
    const sit = `${inn}회${v.half ? '말' : '초'} ${v.outs}사 ${on ? [b[0] && '1', b[1] && '2', b[2] && '3'].filter(Boolean).join('·') + '루' : '주자 없음'} · ${diff > 0 ? `${diff}점 앞섬` : diff < 0 ? `${-diff}점 뒤짐` : '동점'}`;
    const hot = (risp && inn >= 4 && gap <= 3) || (on && inn >= 7 && gap <= 2) || (on && inn >= 8 && gap <= 3);
    if (v.half === my) { if (hot) return { off: true, sit }; }
    else {
      // 내 투수가 지쳤거나 많이 맞으면 하이라이트 (교체는 감독만 할 수 있으니 물어본다). 같은 단계는 한 번만, 더 나빠지면 다시
      const st = v.cur[my], L = st.line, np = L.NP || 0, pid = st.p.id, sp = st.role === 'SP', asked = w.npAsked || (w.npAsked = {});
      const ask = (k, why, lvl) => { if (asked[pid + k]) return null; asked[pid + k] = 1; return { off: false, sit: `${sit} · ${st.p.name} ${why}`, trouble: true, lvl: lvl || 0 }; };
      let tr = null;
      const sta = liveSta(st);   // 지금 체력 (경기 전 컨디션 × 남은 투구 여력)
      if (sta <= 0) tr = ask('Z' + Math.floor(np / 10), `체력 0% · ${np}구 — 🚨 한계를 넘겼다! 지금 바꿔야 한다`, 3);   // 바닥나면 10구마다 다시
      if (!tr && sta <= 15) tr = ask('L15', `체력 ${sta}% · ${np}구 — ⚠ 교체가 필요하다`, 2);
      if (!tr && sta <= 30) tr = ask('L30', `체력 ${sta}% · ${np}구 — 지쳐 간다, 교체를 생각할 때`, 1);
      if (!tr && L.R >= (sp ? 3 : 2)) tr = ask('R' + L.R, `${L.R}실점`);
      if (!tr && sp && L.H >= 7) tr = ask('H' + Math.floor(L.H / 3), `${L.H}피안타`);
      if (!tr && !sp && L.outs >= st.target) tr = ask('O' + Math.floor(L.outs / 3), `${L.outs}아웃 처리 — 맡은 이닝 끝`);
      if (tr) return tr;
      if (hot) return { off: false, sit };
    }
    return null;
  }
  // ---------- 하이라이트 중계 시점: 투수 뒤에서 본 장면 (앞에 투수 뒷모습, 가운데 타자 정면, 뒤에 포수·주심) ----------
  const SPRB = {   // 8칸 너비. 투수 뒷모습은 얼굴 대신 모자·뒷머리, 등에 팀 색 번호 줄
    pitBackHead: ['..HHHH..', '.HHHHHH.', '..RRRR..'],
    pitBack: ['.WWWWWW.', 'GWWCCWWS', '.WWCCWW.', '.WWWWWW.', '..NNNN..', '..NN.NN.', '..N...N.', '.NN...NN'],
    pitBackThrow: ['SWWWWWW.', '.WWCCWW.', '.WWCCWWG', '.WWWWWW.', '..NNNN..', '.NN..NN.', 'NN....N.', 'N.....NN'],
    batFront: ['.WCWW.B.', 'SWCWWSB.', '.WCWW.B.', '..NNN...', '..N.N...', '.NN.NN..'],
    batFrontSwing: ['BBBBBB..', 'SWCWWS..', '.WCWW...', '..NNN...', '.N...N..', 'NN...NN.'],
    catFront: ['KKKKKK..', 'KSSSSK..', 'KKKKKK..', 'GWCWWW..', '.WWWWW..', 'NN..NN..'],
    umpFront: ['.KKKK...', 'KKKKKK..', '.SSSS...', '.KKKK...', 'KKKKKK..', 'KKKKKK..', '.KK.KK..', 'KK..KK..'],
  };
  let bcBG = null;
  // 73차: 미리 그려 둔 캔버스(경기장·중계 배경·선수 얼굴)가 지워졌나 / 다시 만들기
  const ctxLost = cv => { if (!cv) return false; const c = cv.getContext('2d'); return !!(c && c.isContextLost && c.isContextLost()); };
  function gfxLost() { if (ctxLost(pfBG) || ctxLost(bcBG)) return true; for (const p of palCache.values()) { if (ctxLost(p.head)) return true; break; } return false; }
  function gfxReset() { pfBG = null; bcBG = null; palCache.clear(); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && X.watch && G().App.view === 'x-watch') { gfxReset(); const w = X.watch; if (w.raf) { cancelAnimationFrame(w.raf); w.raf = null; } G().render(); } });   // 폰에서 다시 돌아오면 그림을 새로
  function bcBack() {   // 관중석 · 광고 담장 · 흙 · 타석 선
    if (bcBG) return bcBG;
    const cv = document.createElement('canvas'); cv.width = PF.W; cv.height = PF.H; const c = cv.getContext('2d');
    for (let y = 0; y < 70; y++) for (let x = 0; x < PF.W; x++) { const r = Math.floor(y / 7), seat = (x + r * 5) % 7; c.fillStyle = seat === 0 ? '#d7dbe5' : seat === 1 ? '#f1c9a5' : seat === 2 ? '#1f3a68' : r % 2 ? '#3b4766' : '#46537a'; c.fillRect(x, y, 1, 1); }
    drawCrowd(c, PF.W / 2, 1e6, -1e9, PF.W, 67, 7);   // 관중 (가까이 보이니 크게)
    c.fillStyle = '#1e6b55'; c.fillRect(0, 70, PF.W, 26); c.fillStyle = '#d4a52f'; c.fillRect(0, 70, PF.W, 1);
    c.fillStyle = '#e8dfc8'; c.font = 'bold 15px sans-serif'; c.textAlign = 'center'; c.fillText('GOLDEN GLOVE', PF.W / 2, 90);
    c.fillStyle = '#4c9e5c'; c.fillRect(0, 96, PF.W, 8);
    for (let y = 104; y < PF.H; y++) { c.fillStyle = (y % 6 < 3) ? '#8a5b3a' : '#94623f'; c.fillRect(0, y, PF.W, 1); }
    // 타석 선 · 홈플레이트 (원근으로 조금 납작하게)
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1;
    c.strokeRect(118.5, 140.5, 26, 14); c.strokeRect(176.5, 140.5, 26, 14);
    c.beginPath(); c.moveTo(60, 160); c.lineTo(122, 140); c.moveTo(260, 160); c.lineTo(198, 140); c.stroke();
    c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(152, 146); c.lineTo(168, 146); c.lineTo(168, 149); c.lineTo(160, 152); c.lineTo(152, 149); c.closePath(); c.fill();
    c.fillStyle = '#c9a27a'; c.fillRect(64, 196, 60, 4);   // 투수판 (앞)
    bcBG = cv; return cv;
  }
  function drawSz(c, rows, cx, fy, pal, P, head, flip) {   // 크기 P로 그리기 (머리는 초상화 얼굴, 없으면 rows만)
    const R = PF.R, h = rows.length, x0 = Math.round(cx - 4 * P), y0 = Math.round(fy - h * P);
    c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x0 + P, fy - 2, 6 * P, 3);
    rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[flip ? row.length - 1 - i : i]; if (ch !== '.') { c.fillStyle = pal[ch] || '#000'; c.fillRect(x0 + i * P, y0 + j * P, P, P); } } });
    if (head && pal.head) { const s = P * R * 0.52, hw = Math.round(16 * s), hh = Math.round(13 * s); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false; c.drawImage(pal.head, 0, 0, 16, 13, Math.round((x0 + 3.5 * P) * R - hw / 2), Math.round(y0 * R - hh + P), hw, hh); c.restore(); }   // 168: head 0.62 -> 0.52
    return y0;
  }
  // st: { pitPal, batPal, catPal, umpPal, lefty, ev(pa) | null(대기), t }
  // 큰 핫/콜드존 창 (31-7): 존 9칸 + 바깥 4칸 색, 앞선 공 자리, 이번 공이 들어간 자리. x·z는 ±1.48이 존 끝
  function zonePanel(c, X0, Y0, zh, dots, cur, curCol, aim, lab) {
    const cw = 19, ch = 24, zw = cw * 3, zht = ch * 3, m = 9, W = zw + m * 2, H = zht + m * 2 + 10, zx = X0 + m, zy = Y0 + 10 + m, cx = zx + zw / 2, cz = zy + zht / 2;
    const at = (x, z) => [Math.max(X0 + 2, Math.min(X0 + W - 2, cx + x / 1.48 * zw / 2)), Math.max(Y0 + 12, Math.min(Y0 + H - 2, cz - z / 1.48 * zht / 2))];
    c.fillStyle = 'rgba(17,24,39,.8)'; c.fillRect(X0, Y0, W, H);
    const Q = { 11: [X0, Y0 + 10], 12: [cx, Y0 + 10], 13: [X0, cz], 14: [cx, cz] };
    for (const k in Q) { const col = zh && zh[k]; if (!col) continue; c.globalAlpha = 0.55; c.fillStyle = col; c.fillRect(Q[k][0], Q[k][1], W / 2, H / 2 - 5); c.globalAlpha = 1; }
    c.fillStyle = 'rgba(17,24,39,.85)'; c.fillRect(zx - 1, zy - 1, zw + 2, zht + 2);
    for (let i = 0; i < 9; i++) { const col = zh && zh[i + 1]; c.fillStyle = col || 'rgba(255,255,255,.06)'; c.fillRect(zx + (i % 3) * cw, zy + Math.floor(i / 3) * ch, cw, ch); }
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 0.7; c.strokeRect(zx, zy, zw, zht);
    c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 0.4; c.beginPath(); for (let i = 1; i < 3; i++) { c.moveTo(zx + cw * i, zy); c.lineTo(zx + cw * i, zy + zht); c.moveTo(zx, zy + ch * i); c.lineTo(zx + zw, zy + ch * i); } c.stroke();
    (dots || []).forEach((d, j) => { const [x, y] = at(d[0], d[1]); c.fillStyle = d[2] === 'B' ? '#93c5fd' : '#fde68a'; c.beginPath(); c.arc(x, y, 2.6, 0, 7); c.fill(); txt(c, String(j + 1), x, y + 1.6, 4, "#111827"); });
    if (cur && aim) { const [x, y] = at((aim - 1) % 3 - 1, 1 - Math.floor((aim - 1) / 3)); c.strokeStyle = '#ffffff'; c.lineWidth = 0.8; c.setLineDash([1.5, 1.2]); c.strokeRect(x - 4, y - 4, 8, 8); c.setLineDash([]); c.beginPath(); c.moveTo(x - 2, y); c.lineTo(x + 2, y); c.moveTo(x, y - 2); c.lineTo(x, y + 2); c.stroke(); txt(c, '실투 (노린 곳 ▢)', X0 + W / 2, Y0 + H + 7, 6, '#fca5a5'); }   // 제구로 빗나간 공: 노렸던 칸
    if (cur) { const [x, y] = at(cur[0], cur[1]); c.strokeStyle = curCol || '#ffffff'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, 3.6, 0, 7); c.stroke(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x, y, 2, 0, 7); c.fill(); }
    txt(c, lab || "핫/콜드존", X0 + W / 2, Y0 + 8, 6.5, "#e5e7eb"); return W;
  }
  // 157차 (사용자 요청): 내 차례 중계 화면에도 리그·랭킹전 관전처럼 점수·이닝·아웃·주자를 작게 (오른쪽 위, 구속 글자 아래)
  function miniSb(c, s, cnt) {   // 158차 (사용자 요청): 오른쪽 맨 위. KBO 중계처럼 볼 초록 · 스트라이크 노랑 · 아웃 빨강 점
    if (!s) return 0; const W = 99, H = 42, X = PF.W - W - 3, Y = 3;
    c.fillStyle = "rgba(17,24,39,.82)"; c.fillRect(X, Y, W, H); c.strokeStyle = "#d4a52f"; c.lineWidth = 0.6; c.strokeRect(X + 0.3, Y + 0.3, W - 0.6, H - 0.6);
    txt(c, `${String(s.names[0]).slice(0, 4)} ${s.score[0]}`, X + 10, Y + 11, 7.5, "#fde68a", "left"); txt(c, `${String(s.names[1]).slice(0, 4)} ${s.score[1]}`, X + 10, Y + 22, 7.5, "#fde68a", "left"); atkTri(c, X + 4, Y + (/말/.test(s.inn) ? 19.4 : 8.4), 2.5);
    const mx = X + W - 17, my = Y + 16, r = 5.5; [[mx + r, my], [mx, my - r], [mx - r, my]].forEach((p, i) => { c.fillStyle = s.bases[i] ? "#fde047" : "rgba(255,255,255,.3)"; c.save(); c.translate(p[0], p[1]); c.rotate(Math.PI / 4); c.fillRect(-2.1, -2.1, 4.2, 4.2); c.restore(); });
    txt(c, s.inn, mx - r - 5, Y + 11, 6.5, "#93c5fd", "right");
    const b = cnt ? Math.min(3, cnt.b) : 0, k = cnt ? Math.min(2, cnt.s) : 0, o = Math.min(2, s.outs), row = (lab, n, max, col, x) => { txt(c, lab, x, Y + 37, 6.5, "#e5e7eb", "left"); for (let i = 0; i < max; i++) { c.fillStyle = i < n ? col : "rgba(255,255,255,.22)"; c.beginPath(); c.arc(x + 8.5 + i * 6, Y + 34.8, 2.3, 0, 7); c.fill(); } };
    row("B", b, 3, "#22c55e", X + 4); row("S", k, 2, "#facc15", X + 34); row("O", o, 2, "#ef4444", X + 58);
    return H + Y;
  }
  // 159차: 중계 화면 타자 옆 스트라이크 존 (160차: 사람과 비율 — 타자·포수·주심을 1.25배로 키우고 존도 같은 비율 20×28). 존 끝 = ±1.48 · 공 도착 자리도 같은 눈금
  const ZB = { cx: 160, cy: 121, w: 28, h: 38 }, zbXY = (x, z) => [ZB.cx + x / 1.48 * ZB.w / 2, ZB.cy - z / 1.48 * ZB.h / 2];
  function drawBroadcast(c, st) {
    c.setTransform(PF.R, 0, 0, PF.R, 0, 0); c.imageSmoothingEnabled = false;
    c.drawImage(bcBack(), 0, 0);
    const pk = st.pk || null, pa = pk ? null : st.ev && st.ev.pa, t = pa || pk ? st.t : 0, tg = pa ? hitTarget(pa.a, 0) : null;   // pk: 결과 전 공 하나 (B 볼 · S 스트라이크 · W 헛스윙 · F 파울)
    const tWind = 0.16, tPitch = 0.4, tHit = 0.46, tEnd = 0.86;
    const swing = (pa && !tg.noSwing && t >= tPitch - 0.03) || ((pk === 'W' || pk === 'F') && t >= tPitch - 0.03), contact = pa && !tg.noSwing && pa.a !== 'K';
    const BXc = st.lefty ? 195 : 125, plate = [160, 128], mitt = [160, 138];
    // 뒤: 주심 → 포수 → 타자
    drawSz(c, SPRB.umpFront, 162, 142, st.umpPal, 4, false);
    drawSz(c, SPRB.catFront, 160, 153, st.catPal, 4, false);
    const by0 = drawSz(c, swing ? SPRB.batFrontSwing : SPRB.batFront, BXc, 156, st.batPal, 5, true, st.lefty);
    // 스트라이크 존 (대기 중에만)
    if (!pa) { c.strokeStyle = "rgba(255,255,255,.9)"; c.lineWidth = 0.7; c.strokeRect(ZB.cx - ZB.w / 2, ZB.cy - ZB.h / 2, ZB.w, ZB.h); }
    // 공 (투수 손 → 홈, 점점 작게) / 맞은 뒤 결과대로
    let b = null, bs = 2;
    const pv = st.pv || null, pvT = pv ? zbXY(pv.x, pv.z) : null, pvB = pv ? [pv.mx * 12, -pv.mz * 10] : null;   // 인생모드: 구종 변화(늦게 꺾인다)와 실제 코스 (31-6 연출)
    // 구종마다 꼬리 색 · 꺾이는 시점(지수가 클수록 늦게) · 솟는 높이 · 날아오는 시간(느린 공은 더 오래)
    const ty = pv ? pvStyle(pv.t, pv.lt) : null, tS = pv ? Math.max(0.04, tPitch - 0.26 * pvSlow(pv.v)) : tWind;
    const fly = (k, to) => pv ? [lerp(78, to[0] - pvB[0], k) + pvB[0] * Math.pow(k, ty.e[0]), lerp(140, to[1] - pvB[1], k) + pvB[1] * Math.pow(k, ty.e[1]) - Math.sin(k * Math.PI) * ty.arc] : [lerp(78, to[0], k), lerp(140, to[1], k) - Math.sin(k * Math.PI) * 10];
    let trK = -1, trTo = pa ? pvT || plate : null;   // 궤적 그리기용
    if (st.zh && (!pa || pk)) {   // 핫/콜드존 (31-7) — 159차 (사용자 요청): 미니맵 창 대신 타자 옆 존을 크게. 칸 색 + 칸 선 + 이번 타석 앞선 공(번호)
      const zl = ZB.cx - ZB.w / 2, zt = ZB.cy - ZB.h / 2, cw = ZB.w / 3, chh = ZB.h / 3;
      c.fillStyle = "#1f2937"; c.fillRect(zl, zt, ZB.w, ZB.h);   // 161차: 바탕을 불투명하게 — 뒤의 포수·주심이 비쳐 칸이 9개보다 많아 보였다
      for (let i = 0; i < 9; i++) { const col = st.zh[i + 1]; if (!col) continue; c.globalAlpha = 1; c.fillStyle = col; c.fillRect(zl + (i % 3) * cw, zt + Math.floor(i / 3) * chh, cw, chh); c.globalAlpha = 1; }
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 0.4; c.beginPath(); for (let i = 1; i < 3; i++) { c.moveTo(zl + cw * i, zt); c.lineTo(zl + cw * i, zt + ZB.h); c.moveTo(zl, zt + chh * i); c.lineTo(zl + ZB.w, zt + chh * i); } c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 0.8; c.strokeRect(zl, zt, ZB.w, ZB.h);
      if (st.zlab) txt(c, st.zlab, ZB.cx, zt - 3, 5, "#e5e7eb");
      (st.dots || []).forEach((d, j) => { const [x, y] = zbXY(d[0], d[1]); c.fillStyle = d[2] === 'B' ? '#22c55e' : d[2] === 'S' || d[2] === 'W' ? '#facc15' : '#f8fafc'; c.beginPath(); c.arc(x, y, 2.4, 0, 7); c.fill(); c.strokeStyle = "#111827"; c.lineWidth = 0.4; c.stroke(); { const R = PF.R; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.font = `bold ${3.4 * R}px sans-serif`; c.textAlign = "center"; c.fillStyle = "#111827"; c.fillText(String(j + 1), x * R, (y + 1.2) * R); c.restore(); } });   // 번호는 테두리 없이 (점이 가려지지 않게)
    }
    if (pk) {   // 결과 전 공: 볼은 존 밖, 스트라이크·헛스윙은 존 안 → 미트, 파울은 뒤로 튄다
      const sd = st.side || 0, tgt = pvT || (pk === 'B' ? [plate[0] + (sd || 1) * 15, plate[1] + 5] : [plate[0] + sd * 4, plate[1] - 2]); trTo = tgt;
      if (t >= tS && t < tPitch) { const k = (t - tS) / (tPitch - tS); b = fly(k, tgt); bs = lerp(6, 2, k); trK = k; trTo = tgt; }
      else if (t >= tPitch && pk === 'F') { const k = Math.min(1, (t - tPitch) / 0.22); b = k < 1 ? [lerp(tgt[0], tgt[0] + (sd >= 0 ? 110 : -110), k), lerp(tgt[1], -20, k)] : null; bs = lerp(2, 1.5, k); }
      else if (t >= tPitch) { const k = Math.min(1, (t - tPitch) / 0.08); b = [lerp(tgt[0], tgt[0] + (mitt[0] - plate[0]), k), lerp(tgt[1], tgt[1] + (mitt[1] - plate[1]), k)]; }
    }
    else if (pa && t >= tS && t < tPitch) { const k = (t - tS) / (tPitch - tS); b = fly(k, pvT || plate); bs = lerp(6, 2, k); trK = k; trTo = pvT || plate; }
    else if (pa && t >= tPitch && (!contact || t < tHit)) { const k = Math.min(1, (t - tPitch) / 0.08); b = contact ? plate : [lerp(plate[0], mitt[0], k), lerp(plate[1], mitt[1], k)]; }
    else if (pa && contact && t >= tHit) {
      const k = Math.min(1, (t - tHit) / (tEnd - tHit - 0.04)), a = pa.a, dir = (pa.dir || 0) % 3;
      const sideX = [-40, 160, 360][dir];
      let to, arc, size = [2, 5];
      if (a === 'GO' || a === 'DP' || a === 'E') { to = [sideX < 160 ? 40 : sideX > 160 ? 280 : 120, 210]; arc = 0; size = [2, 7]; }
      else if (a === 'BUNT' || a === 'BUNTF') { to = [140, 170]; arc = 0; size = [2, 3]; }
      else if (a === 'FO' || a === 'SF') { to = [sideX, -30]; arc = 40; size = [2, 1]; }
      else if (a === 'HR') { to = [sideX * 0.7 + 50, -40]; arc = 60; size = [2, 1]; }
      else { to = [sideX < 160 ? -20 : 260, 60]; arc = 10; size = [2, 4]; }
      b = [lerp(plate[0], to[0], k), lerp(plate[1], to[1], k) - Math.sin(k * Math.PI) * arc]; bs = lerp(size[0], size[1], k);
      if (k >= 1) b = null;
    }
    const trEnd = trK > 0 ? trK : pv && trTo && t >= tPitch && t < 0.85 && !(contact && t >= tHit) && pk !== 'F' ? 1 : 0;
    if (pv && trEnd > 0) {   // 구종 색 궤적: 손을 떠난 자리부터 지금까지 선으로 (공이 들어온 뒤에도 잠깐 남겨 휜 모양을 보여 준다)
      const fade = trK > 0 ? 0.9 : Math.max(0, 0.9 * (1 - (t - tPitch) / (0.85 - tPitch))), n = 28;
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (const [w, a] of [[3, 0.25], [1.3, 1]]) { c.globalAlpha = fade * a; c.strokeStyle = ty.col; c.lineWidth = w; c.beginPath(); for (let j = 0; j <= n; j++) { const p = fly(trEnd * j / n, trTo); j ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); } c.stroke(); }
      c.globalAlpha = 1;
    }
    if (b) { const s = Math.max(1.5, bs); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(b[0], b[1], s / 2, 0, 7); c.fill(); c.fillStyle = pv ? ty.col : '#c4352b'; c.fillRect(b[0] - 0.3, b[1] - s / 2, 0.6, s); }
    if (contact && t >= tHit - 0.02 && t < tHit + 0.05) { c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.arc(plate[0], plate[1] - 6, 12, 0, 7); c.fill(); }
    if (pa && pa.a === 'HR' && t > tHit + 0.2) { c.fillStyle = `rgba(253,230,138,${0.15 + 0.12 * Math.sin(t * 40)})`; c.fillRect(0, 0, PF.W, 70); }
    // 앞: 투수 뒷모습 (크게)
    const throwing = (pa || pk) && t > tWind * 0.5 && t < tPitch + 0.06;
    const py0 = drawSz(c, throwing ? SPRB.pitBackThrow : SPRB.pitBack, 64, 214, st.pitPal, 6, false);
    drawSz(c, SPRB.pitBackHead, 64, py0, st.pitPal, 6, false);
    if (pv && pv.a && (pk || pa) && t >= tPitch - 0.04) { const k = Math.min(1, (t - tPitch + 0.04) / 0.08), hy = py0 - 14 - (1 - k) * 6; txt(c, "!", 64, hy, 22 + (1 - k) * 8, "#facc15"); txt(c, "실투", 64, hy - 20, 11, "#fca5a5"); }   // 159차 (사용자 요청): 제구가 빗나간 공(노린 칸에서 벗어남) = 실투. 투수 머리 위 느낌표
    // 자막
    if (pa && t > tEnd - 0.04) {
      const cap = capOf(pa);
      if (cap) txt(c, cap, PF.W / 2, 112, pa.a === 'HR' ? 28 : 20, pa.a === 'HR' ? '#fde68a' : pa.sc.length ? '#fecaca' : '#ffffff');
    }
    const zW = 0;   // 159차: 왼쪽 위 미니맵 존 창은 뺐다 (타자 옆 큰 존으로)
    if (st.zh && pv && (pk || pa) && t >= tPitch) {   // 이번 공이 꽂힌 자리 (테두리 원) · 제구로 빗나갔으면 노렸던 칸 점선
      if (pv.a && pv.a <= 9) { const [ax, ay] = zbXY((pv.a - 1) % 3 - 1, 1 - Math.floor((pv.a - 1) / 3)); c.strokeStyle = "#ffffff"; c.lineWidth = 0.6; c.setLineDash([1.5, 1.2]); c.strokeRect(ax - ZB.w / 6, ay - ZB.h / 6, ZB.w / 3, ZB.h / 3); c.setLineDash([]); }
      const [x, y] = zbXY(pv.x, pv.z); c.strokeStyle = (ty && ty.col) || "#ffffff"; c.lineWidth = 1; c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.stroke(); c.fillStyle = "#ffffff"; c.beginPath(); c.arc(x, y, 1.6, 0, 7); c.fill();
    }
    if (pk && t > 0.55 && st.res) {   // 타석 끝 (삼진·볼넷 등): 결과를 크게
      const k = Math.min(1, (t - 0.55) / 0.08); c.fillStyle = 'rgba(17,24,39,.55)'; c.fillRect(0, 84, PF.W, 36);
      txt(c, st.res, PF.W / 2, 110, 24 + (1 - k) * 8, st.res === '삼진!' ? '#fca5a5' : '#bfdbfe');
      if (st.resSub) txt(c, st.resSub, PF.W / 2, 128, 9, '#fde68a');
    } else if (pk && t > 0.55) txt(c, { B: '볼', S: '스트라이크', W: '헛스윙', F: '파울' }[pk], PF.W / 2, 104, 16, pk === 'B' ? '#bfdbfe' : '#ffffff');
    if (st.cnt && !st.sb) txt(c, `${st.cnt.b}B ${st.cnt.s}S`, zW ? zW + 10 : 12, zW ? 20 : 92, 13, "#fde68a", "left");   // 158차: 전광판이 있으면 볼카운트는 전광판 점으로   // 볼카운트 (존 창이 있으면 그 옆)
    if (st.tag) { const tw = Math.max(40, st.tag.length * 14 + 14); c.fillStyle = "rgba(17,24,39,.82)"; c.fillRect(BXc - tw / 2, 40, tw, 22); txt(c, st.tag, BXc, 56, 15, st.tagCol || "#ffffff"); if (st.tagSub) txt(c, st.tagSub, BXc, 72, 9, "#fde68a"); }   // 163차: 넘기기 — 타자 머리 위에 그 타석 결과
    const sbB = miniSb(c, st.sb, st.cnt);   // 157·158차: 작은 전광판 (오른쪽 맨 위)
    if (pv && t > tWind) txt(c, `${pv.t} ${pv.v}km/h`, PF.W - 8, sbB ? sbB + 14 : 20, 13, ty.col, "right");   // 구종·구속 (8-8 하이라이트 관전) — 글자도 구종 색
  }
  // ---------- 구종 모양 (31-6 연출): 꼬리 색 · 꺾이는 시점 · 솟는 높이 ----------
  //   e: [가로, 세로] 꺾임 지수 — 클수록 홈 가까이서 늦게 꺾인다 · arc: 손을 떠나 솟는 높이 (커브는 크게 솟았다 뚝 떨어진다, 포심은 거의 일직선)
  const PTY = {
    포심: { col: '#f8fafc', e: [3, 3], arc: 2 }, 투심: { col: '#7dd3fc', e: [2.2, 2.4], arc: 4 }, 싱커: { col: '#38bdf8', e: [2.2, 2], arc: 4 }, 커터: { col: '#fde047', e: [3.4, 3], arc: 3 },
    슬라이더: { col: '#fb923c', e: [2.8, 2.4], arc: 6 }, 스위퍼: { col: '#f472b6', e: [1.8, 2.6], arc: 6 }, 커브: { col: '#c084fc', e: [2, 1.7], arc: 16 }, 체인지업: { col: '#4ade80', e: [2.2, 2.4], arc: 8 }, 스플리터: { col: '#2dd4bf', e: [3, 4.2], arc: 6 }, 너클커브: { col: '#8b7cf6', e: [2.4, 2.4], arc: 13 }, 써클체인지업: { col: '#14b8a6', e: [2.4, 2.4], arc: 8 }, 포크볼: { col: '#b91c5c', e: [3, 4.4], arc: 7 }, 너클볼: { col: '#d9b27c', e: [2, 2], arc: 12 },
  };
  const pvStyle = (t, late) => { const a = PTY[t] || PTY.포심; return late ? Object.assign({}, a, { e: a.e.map(x => x + 1.2) }) : a; };   // late: 구종 훈련에서 '늦게'를 고른 공
  const pvSlow = v => Math.max(0.75, Math.min(1.45, Math.pow(145 / (v || 145), 1.5)));   // 날아오는 시간 배율: 160km/h 0.86 · 118km/h 1.36
  // 투구 추적 창 (경기장 시점 구석): 포수 시점 존 + 이번 공 궤적(구종 색 꼬리) + 앞선 공 자리
  //   k: 날아가는 정도 (0~1, 1 넘으면 도착) · pk: 결과 글자 · dots: [[x, z, k], ...]
  function drawTracker(c, pv, k, pk, dots, heat) {
    const X0 = 172, Y0 = 104, W = 66, H = 98, cx = X0 + W / 2, cz = Y0 + 60, zw = 24, zh = 32, ty = pvStyle(pv.t, pv.lt);
    c.fillStyle = 'rgba(17,24,39,.78)'; c.fillRect(X0, Y0, W, H); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 0.5; c.strokeRect(X0 + 0.25, Y0 + 0.25, W - 0.5, H - 0.5);
    if (heat) for (let i = 0; i < 9; i++) { const col = heat[i + 1]; if (col) { c.fillStyle = col; c.fillRect(cx - zw / 2 + (i % 3) * zw / 3, cz - zh / 2 + Math.floor(i / 3) * zh / 3, zw / 3, zh / 3); } }   // 핫/콜드존 색
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 0.6; c.strokeRect(cx - zw / 2, cz - zh / 2, zw, zh);
    c.strokeStyle = 'rgba(255,255,255,.25)'; c.beginPath(); for (let i = 1; i < 3; i++) { c.moveTo(cx - zw / 2 + zw * i / 3, cz - zh / 2); c.lineTo(cx - zw / 2 + zw * i / 3, cz + zh / 2); c.moveTo(cx - zw / 2, cz - zh / 2 + zh * i / 3); c.lineTo(cx + zw / 2, cz - zh / 2 + zh * i / 3); } c.stroke();
    for (const d of dots || []) { c.fillStyle = d[2] === 'B' ? 'rgba(147,197,253,.85)' : 'rgba(253,230,138,.9)'; c.fillRect(cx + d[0] * 8 - 0.8, cz - d[1] * 10.7 - 0.8, 1.6, 1.6); }
    const rel = [cx, Y0 + 22], to = [cx + pv.x * 8, cz - pv.z * 10.7], B = [pv.mx * 9, -pv.mz * 8];
    const P = kk => [lerp(rel[0], to[0] - B[0], kk) + B[0] * Math.pow(kk, ty.e[0]), lerp(rel[1], to[1] - B[1], kk) + B[1] * Math.pow(kk, ty.e[1]) - Math.sin(kk * Math.PI) * ty.arc * 0.45];
    const kc = Math.min(1, Math.max(0, k));
    if (k > 0) {
      const n = 22; c.strokeStyle = ty.col; c.lineWidth = 1; c.globalAlpha = 0.85; c.beginPath();
      for (let j = 0; j <= n; j++) { const kk = kc * j / n, p = P(kk); j ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); } c.stroke(); c.globalAlpha = 1;
      const p = P(kc), s = lerp(1, 3, kc); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(p[0], p[1], s / 2, 0, 7); c.fill();
      if (k >= 1) { c.strokeStyle = ty.col; c.lineWidth = 0.7; c.beginPath(); c.arc(to[0], to[1], 2.6, 0, 7); c.stroke(); }
    }
    txt(c, pv.t, cx, Y0 + 9, 8, ty.col); txt(c, `${pv.v}km/h`, cx, Y0 + 17, 6.5, '#e5e7eb');
    if (pk && k >= 1) txt(c, { B: '볼', S: '스트라이크', W: '헛스윙', F: '파울', X: '타격' }[pk] || '', cx, Y0 + H - 4, 7.5, pk === 'B' ? '#bfdbfe' : '#ffffff');
  }
  // 능력 등급 (S~G)
  const grade = v => v >= 90 ? 'S' : v >= 80 ? 'A' : v >= 70 ? 'B' : v >= 60 ? 'C' : v >= 50 ? 'D' : v >= 40 ? 'E' : 'F';
  // 중계 정보판 (HTML): 왼쪽 위 점수·주자·아웃, 오른쪽 타자·투수
  function bcHUD(w) {
    const v = w.g.v, off = v.half, def = 1 - off, sides = v.sides, tn = t => lgTeamName(w.lg, sides[t].tid);
    const bx = v.batter(), bp = bx && bx.p, pst = v.cur[def], pp = pst && pst.p, b = v.base;
    if (!bp || !pp) return '';
    const g = k => { const d = Sim.disp(bp.r[k]); return `<b class="g${grade(d)} num">${d}</b>`; };   // 등급 글자 대신 능력치 숫자 (색은 등급대로)
    const cond = liveSta(pst), np = pst.line.NP || 0, BL = v.bat[off].get(bp.id);
    return `<div class="x-hud-sb"><div class="x-hud-inn">${v.inn}<i>${off ? '말' : '초'}</i></div><div class="x-hud-tm"><div class="${off ? '' : 'atk'}">${esc(tn(0).slice(0, 4))} <b>${v.score[0]}</b></div><div class="${off ? 'atk' : ''}">${esc(tn(1).slice(0, 4))} <b>${v.score[1]}</b></div></div>
        <div class="x-hud-bs"><i class="${b[1] ? 'on' : ''} b2"></i><i class="${b[2] ? 'on' : ''} b3"></i><i class="${b[0] ? 'on' : ''} b1"></i></div><div class="x-hud-o">O ${[0, 1, 2].map(i => `<i class="${i < v.outs ? 'on' : ''}"></i>`).join('')}</div></div>
      <div class="x-hud-r">
        <div class="x-hud-bat"><div class="x-hud-l1">VS ${handTxt(pp, true).slice(0, 1)} · 컨택 ${g('con')} 파워 ${g('pow')} 주력 ${g('spd')}</div><div class="x-hud-l2"><span>${bx.slot}</span> ${esc(bp.name)} <small>${handTxt(bp)} · ${BL ? `${BL.AB}타수 ${BL.H}안타` : ''}</small></div></div>
        <div class="x-hud-pit"><div class="x-hud-l1">투구 수 <b>${np}</b> · 체력 <b class="${cond <= 15 ? 'x-sta-red' : ''}">${cond}%</b></div><div class="x-hud-bar"><i style="width:${cond == null ? 100 : cond}%;background:${cond == null || cond >= 70 ? '#22c55e' : cond >= 50 ? '#f59e0b' : '#ef4444'}"></i></div><div class="x-hud-l2"><span>${pst.role === 'SP' ? '선발' : '구원'}</span> ${esc(pp.name)} <small>${handTxt(pp, true)}</small></div></div>
      </div>`;
  }
  // 아래 작전 카드 줄 (시간 제한 없음)
  // [키, 아이콘, 이름, 효과 한 줄, 종류(색): ai 회색 · hit 빨강(치기) · eye 파랑(고르기·제구) · run 노랑(작전·주루) · sub 보라(교체)]
  const OFF_CARDS = [['ai', '🤖', '자동', '감독 AI에 맡김', 'ai'], ['power', '💥', '강공', '장타↑ 삼진↑', 'hit'], ['contact', '🎯', '컨택', '삼진↓ 장타↓', 'eye'], ['oppo', '↗️', '밀어치기', '안타↑ 장타↓', 'eye'], ['pull', '↖️', '당겨치기', '장타↑ 안타↓', 'hit'], ['wait', '👀', '기다리기', '볼넷↑ 투구 수↑', 'eye'], ['first', '⚡', '초구 공략', '빠른 승부', 'hit'],
    ['bunt', '🏏', '희생번트', '주자 한 베이스', 'run'], ['steal', '👟', '도루', '한 베이스 더', 'run'], ['hitrun', '🏃', '히트앤런', '주자 먼저 출발', 'run'], ['time', '🔁', '대타·대주자', '선수 바꾸기', 'sub']];
  const DEF_CARDS = [['ai', '🤖', '자동', '포수 AI에 맡김', 'ai'], ['out', '◀', '바깥쪽', '장타↓ 볼넷↑', 'eye'], ['ins', '▶', '몸쪽', '빗맞은 타구↑', 'eye'], ['low', '⬇️', '낮게', '병살↑ 홈런↓', 'eye'], ['high', '⬆️', '높게', '삼진↑ 홈런↑', 'hit'], ['slow', '🐢', '완급 조절', '타이밍 뺏기', 'eye'], ['weak', '⚾', '범타 유도', '땅볼·병살↑', 'eye'], ['edge', '📐', '코너워크', '삼진↑ 볼넷↑', 'hit'], ['nohr', '🛡️', '장타 경계', '홈런↓ 볼넷↑', 'eye'],
    ['guard', '👁️', '주자 견제', '도루 막기', 'run'], ['ibb', '🚶', '고의사구', '1루 채우기', 'run'], ['in', '⏩', '전진수비', '홈에서 승부', 'run'], ['time', '🔁', '투수 교체', '투수·수비 바꾸기', 'sub']];
  function showCard(w, d) {
    const v = w.g.v, b = v.base;
    const okC = k => k === 'bunt' ? v.outs < 2 && !!(b[0] || b[1]) : k === 'steal' ? !!(b[0] && !b[1] || b[1] && !b[2]) : k === 'hitrun' ? !!b[0] : k === 'guard' ? !!(b[0] || b[1]) : k === 'in' ? !!b[2] && v.outs < 2 : k === 'ibb' ? !!(b[1] || b[2]) && !b[0] : true;
    // 선택지는 6개: 자동 · 기본 둘 · 지금 상황에 맞는 작전 둘 · 교체 (투수 위기면 교체를 맨 앞에)
    const pick = ks => ks.map(k => (d.off ? OFF_CARDS : DEF_CARDS).find(c => c[0] === k));
    const sit = (d.off ? ['bunt', 'steal', 'hitrun', 'wait', 'oppo'] : ['in', 'ibb', 'guard', 'low', 'edge']).filter(okC).slice(0, 2);
    w.card = { sit: d.sit, off: d.off, opts: pick(d.off ? ['ai', 'power', 'contact', ...sit, 'time'] : d.trouble ? ['time', 'ai', 'weak', 'nohr', ...sit] : ['ai', 'weak', 'nohr', ...sit, 'time']), trouble: d.trouble, lvl: d.lvl || 0 };
    w.paused = true;
  }
  function cardPick(k) {
    const w = X.watch; if (!w || !w.card) return;
    const card = w.card; w.card = null; w.inHL = true;   // 이 타석은 중계 장면으로
    w.cardBack = k === 'time' ? card : null;   // 73차: 교체하고 나면 작전 카드로 돌아온다
    if (k === 'time') { watchTime(); return; }
    if (k !== 'ai') w.g.v.ctl.cmds.push({ type: 'tac', v: k });
    w.paused = false; G().render();
  }
  function cardHTML(w) {
    const showHud = w.card || (w.anim && w.anim.close);
    if (!showHud) return '';
    const c = w.card;
    return !c && w.hudSnap ? w.hudSnap : bcHUD(w);
  }
  function tacRowHTML(w) {
    const c = w.card; if (!c) return "";
    return `${c ? `<div class="x-sit-tag ${c.lvl >= 2 ? 'alarm' : ''}">${c.off ? '⚾ 공격 찬스' : c.lvl >= 2 ? '🚨 교체 필요' : c.trouble ? '⚠ 투수 위기' : '🛡 수비 위기'} · ${esc(c.sit)}</div>
      <div class="x-tac-row six">${c.opts.map(([k, ic, t, fx, cat], i) => `<button class="x-tac c-${cat} ${c.trouble && i === 0 ? 'hot' : ''}" data-act="x-w-card" data-v="${k}"><span class="x-tac-ic">${ic}</span><span class="x-tac-t">${t}</span><span class="x-tac-fx">${fx}</span></button>`).join('')}</div>
      <div class="x-tac-key"><i class="c-hit"></i>치기·승부 <i class="c-eye"></i>고르기·제구 <i class="c-run"></i>작전 <i class="c-sub"></i>교체</div>` : ''}`;
  }
  // 하이라이트 타석의 공 하나하나 (보여 주기용 — 경기 결과에는 영향 없음): 그 타석 투구 수(pa.np)와 결과에 맞는 볼·스트라이크 순서.
  //   같은 경기·같은 타석이면 누구에게나 같은 순서 (생중계를 보는 유저끼리 같은 장면). 마지막 공(결과)은 빼고 돌려준다
  function pitchSeq(pa, key) {
    if (pa.a === 'IBB') return ['B', 'B', 'B'];
    const R = M._t.makeRng(M._t.hash('pitch|' + key)), K = pa.a === 'K', BB = pa.a === 'BB';
    const n = Math.min(12, Math.max(pa.np || 1, K ? 3 : BB ? 4 : 1)), seq = [];
    let b = 0, s = 0;
    for (let i = 0; i < n - 1; i++) {
      const left = n - 1 - i, needB = BB ? 3 - b : 0, needS = K ? 2 - s : 0;
      let k;
      if (needB + needS >= left) k = needB > 0 ? 'B' : (R() < 0.55 ? 'S' : 'W');
      else if (b < 3 && R() < 0.4) k = 'B';
      else if (s < 2) { const r = R(); k = r < 0.4 ? 'S' : r < 0.65 ? 'W' : 'F'; }
      else k = 'F';   // 2스트라이크 뒤에는 파울로 버틴다
      seq.push(k); if (k === 'B') b++; else if (s < 2) s++;
    }
    return seq;
  }
  // 직접 플레이 중계 화면: 대기 중이면 지금까지 던진 공(번호 점)과 카운트, 방금 던진 공은 투구 동작부터 (공 하나 1.15초 + 잠깐 멈춤)
  const PP_T = { PM: 1150, PP: 1875, CUT: 750 };   // 인생모드(LV_A)와 같은 빠르기
  const wKey = w => w.lg && w.lg.seed != null ? 'lg|' + w.lg.seed : w.g.id;   // 구종·핫/콜드존은 경기마다 바뀌지 않게 리그 씨앗으로
  const wExt = w => !!(w.ext || w.mg || (w.ctl && !w.live && !w.replay));   // 인생모드와 같은 배치를 쓰는 화면
  // 공 하나하나 장면 (인생모드 lvAnim과 같은 셈법): 던진 공 → 맞으면 공을 따라가는 실제 플레이. skip: 이미 본 공 수
  function paAnim(w, pe, skip) {
    const pa = pe.pa, P = pa.pit && pa.pit.length ? pa.pit : window.Life && Life.pvPits ? Life.pvPits(wKey(w), `${w.g.id}|${w.g.v.log.indexOf(pe)}`, pa, id => M.lgPlayer(w.lg, id)) : null; if (!P || !P.length) return null;
    const v = w.g.v, n = P.length, hit = P[n - 1].k === 'X', preT = (n - 1) * PP_T.PP, bp = M.lgPlayer(w.lg, pa.b), spd = id => { const p = M.lgPlayer(w.lg, id); return Math.max(0.85, Math.min(1.15, 1 + (((p && p.r && p.r.spd) || 50) - 50) / 250)); };
    const play = hit ? buildPlay(pa, { seed: `${w.g.id}|${v.log.indexOf(pe)}`, spd }) : null, made = Math.max(0, pa.before.filter(Boolean).length + 1 - (pa.after || []).filter(Boolean).length - (pa.sc || []).length);
    const sc0 = pe.sc.slice(); sc0[pe.t] = Math.max(0, sc0[pe.t] - pa.sc.length); const o0 = pa.a === 'BUNT' || pa.a === 'BUNTF' || !hit ? Math.max(0, Math.min(3, pa.outs) - (pa.a === 'K' || pa.a === 'BUNT' || pa.a === 'BUNTF' ? 1 : 0)) : Math.max(0, Math.min(3, pa.outs) - made);
    const f = w.live ? (w.live.tl.d[Math.max(0, w.live.k - 1)] || 1) / (preT + (hit ? PP_T.CUT + play.dur * 1000 : PP_T.PP + 900) + LV.gap) : w.mg && w.mg.all && w.mg.all() && !pa.mine ? 0.7 : 1;   // 모두 진행: 그냥 보는 타석은 조금 빠르게
    return { ev: pe, r: P, close: true, hide: !w.live, hit, play, preT, sc0, o0, f, zh: bp && window.Life && Life.pjZhB ? Life.pjZhB(bp, wKey(w)) : {}, start: performance.now() - Math.min(pa.a === 'IBB' ? n - 1 : skip || 0, n - 1) * PP_T.PP * f, dur: (preT + (hit ? PP_T.CUT + play.dur * 1000 : PP_T.PP + 900)) * f, i0: Math.min(pa.a === 'IBB' ? n - 1 : skip || 0, n - 1) };
  }
  function paDraw(w, c, v, A) {
    const ev = A.ev, pa = ev.pa, P = A.r, n = P.length, el = (performance.now() - A.start) / A.f, defT = 1 - ev.t, i = Math.min(n - 1, Math.floor(el / PP_T.PP)), q = P[i], tp = Math.min(1, (el - i * PP_T.PP) / PP_T.PM), last = i === n - 1, pl = id => M.lgPlayer(w.lg, id);
    const names = [0, 1].map(t => lgTeamName(w.lg, v.sides[t].tid)), field = Object.assign(Object.fromEntries((v.order[defT] || []).map(x => [x.slot, x.p])), { P: pl(pa.p) || (v.cur[defT] && v.cur[defT].p) }), inn = `${ev.inn}회${ev.half ? '말' : '초'}`;
    ppInfo(w, A.hit && el >= A.preT + PP_T.PM * 0.55 ? n : tp > 0.55 ? i + 1 : i);
    if (A.hit && A.play && el >= A.preT + PP_T.CUT) {
      const sec = (el - A.preT - PP_T.CUT) / 1000, R = A.play.runs, sc = A.sc0.slice(); sc[ev.t] += R.filter(r => r.sc != null && r.sc <= sec).length;
      drawPlay(c, { play: A.play, sec, defColor: w.colors[defT], offColor: w.colors[ev.t], defHome: defT === 1, lefty: ev.lefty, names, field, pl, innTxt: inn, score: sec >= A.play.dur - 0.05 ? ev.sc : sc, outs: Math.min(3, A.o0 + R.filter(r => r.out != null && r.out <= sec).length), cnt: ppCnt(P, n - 1), batterName: (pl(pa.b) || {}).name || '' }); return;
    }
    const pal = { lefty: ev.lefty, pitPal: playerPal(field.P, w.colors[defT], defT === 1), catPal: playerPal(field.C, w.colors[defT], defT === 1), batPal: playerPal(pl(pa.b), w.colors[ev.t], ev.t === 1), umpPal: sprPal('#26272b', true), zh: A.zh, zlab: '타자 핫/콜드존', dots: P.slice(0, i).map(x => [x.x, x.z, x.k]) };
    if (wExt(w)) pal.sb = { names, score: A.sc0, inn, outs: A.o0, bases: pa.before.map(Boolean) };
    if (last && A.hit) drawBroadcast(c, Object.assign({ ev, t: Math.min(0.6, (el - A.preT) / 900 * 0.6), pv: q, cnt: ppCnt(P, n - 1) }, pal));
    else drawBroadcast(c, Object.assign({ pk: q.k === 'X' ? 'F' : q.k, pv: q, t: tp, cnt: ppCnt(P, tp > 0.55 ? i + 1 : i), res: last && !A.hit ? pa.fz && pa.fz.cr ? "위기 탈출!" : CAPTION[pa.a] || pa.a : null, resSub: last && !A.hit && pa.sc.length ? `밀어내기 ${pa.sc.length}점` : '' }, pal));
  }
  // 그림이 공을 보여 준 만큼만 공 목록·존·카운트를 채운다 (결과를 글로 먼저 알려 주지 않는다)
  function ppInfo(w, k) {
    if (w.ppK === k) return; w.ppK = k; const s = w.exS; if (!s || !s.info) return; const a = document.getElementById('x-ppinfo'), b = document.getElementById('x-ppcnt'), n = document.getElementById('x-ppnp'), P = w.ppA ? w.ppA.P : w.anim && w.anim.r; if (!P) return;
    if (a) a.innerHTML = s.info(P, k); if (b) { const q = ppCnt(P, k); b.textContent = `${q.b}-${q.s}`; } if (n) n.textContent = s.np + k;
  }
  const pvClone = (v, H, off) => Object.create(v, { pendPA: { value: H }, half: { value: off } });
  function animEnd(w) { const h = w.anim && w.anim.hide; w.anim = null; if (h) setTimeout(() => { if (X.watch === w && !w.anim) G().render(); }, 0); }
  // 장면 건너뛰기: 공 하나하나 보는 중이면 바로 다음으로
  function animSkip(w) { if (!w) return; if (w.ppA) w.ppA = null; else if (w.anim) { w.anim = null; clearTimeout(w.timer); w.timer = null; if (!w.g.v.done && !w.paused) w.timer = setTimeout(watchTick, 80); } G().render(); }
  const ppCnt = (P, n) => { let b = 0, s = 0; for (let j = 0; j < n; j++) { const k = P[j].k; if (k === 'B') b++; else if (k !== 'X' && s < 2) s++; } return { b: Math.min(3, b), s }; };
  function ppDraw(w, c, v) {
    const off = v.half, def = 1 - off, H = v.pendPA, bid = H && H.bid ? H.bid : null;
    const bx = bid ? (v.order[off] || []).find(x => x.p && x.p.id === bid) : v.batter(), bp = bx && bx.p, pst = v.cur[def];
    const fieldNow = Object.assign(Object.fromEntries((v.order[def] || []).map(x => [x.slot, x.p])), { P: pst && pst.p });
    const pal = { lefty: !!(bp && M.handOf(bp) === 'L'), pitPal: playerPal(fieldNow.P, w.colors[def], def === 1), catPal: playerPal(fieldNow.C, w.colors[def], def === 1), batPal: playerPal(bp, w.colors[off], off === 1), umpPal: sprPal('#26272b', true) };
    const A = w.ppA, el = A ? performance.now() - A.start : 1e9;
    if (w.ppZh == null || w.ppZhB !== (bp && bp.id)) { w.ppZhB = bp && bp.id; w.ppZh = bp && window.Life && Life.pjZhB ? Life.pjZhB(bp, wKey(w)) : {}; }
    pal.zh = w.ppZh; pal.zlab = '타자 핫/콜드존';
    pal.sb = { names: [0, 1].map(i => lgTeamName(w.lg, v.sides[i].tid)), score: v.score.slice(), inn: `${v.inn}회${off ? '말' : '초'}`, outs: Math.min(3, v.outs), bases: v.base.map(Boolean) };   // 빌드 104 (사용자 요청): 인생모드처럼 작은 전광판 — 점수·이닝·주자·볼카운트·아웃
    if (A && el < (A.P.length - A.i0) * PP_T.PP) { const i = A.i0 + Math.floor(el / PP_T.PP), q = A.P[i], tp = Math.min(1, (el - (i - A.i0) * PP_T.PP) / PP_T.PM);   // 아직 안 본 공을 처음부터 하나씩
      ppInfo(w, tp > 0.55 ? i + 1 : i); drawBroadcast(c, Object.assign({ pk: q.k === 'X' ? 'F' : q.k, pv: q, t: tp, cnt: ppCnt(A.P, tp > 0.55 ? i + 1 : i), dots: A.P.slice(0, i).map(x => [x.x, x.z, x.k]) }, pal)); return; }
    if (A) { w.ppA = null; setTimeout(() => { if (X.watch === w) G().render(); }, 0); }   // 다 봤다: 이제 다음 공을 고른다
    const Pp = H && H.pit ? H.pit : [];
    drawBroadcast(c, Object.assign({ t: 0, cnt: ppCnt(Pp, Pp.length), dots: Pp.map(x => [x.x, x.z, x.k]) }, pal));
  }
  function pitchCnt(seq, n) { let b = 0, s = 0; for (let i = 0; i < n; i++) { if (seq[i] === 'B') b++; else if (s < 2) s++; } return { b, s }; }
  // 생중계 하이라이트 (감독 개입 없이 장면만): 후반 접전 주자·득점권 상황, 또는 결과가 홈런·득점
  function liveHot(v) {
    if (v.done) return false;
    const b = v.base, risp = !!(b[1] || b[2]), on = risp || !!b[0], inn = v.inn, gap = Math.abs(v.score[0] - v.score[1]);
    return (risp && inn >= 4 && gap <= 3) || (on && inn >= 7 && gap <= 2) || (on && inn >= 8 && gap <= 3);
  }
  // 생중계 시간표: 평범한 타석 1초, 하이라이트는 공 하나하나(공당 2.2초) + 결과 장면. 경기마다 길이가 다르다.
  //   모든 유저가 같은 계산을 하므로 같은 시각에 같은 장면. 경기가 끝나는 시각 = 시작 + 장면 길이 합 (다음 경기 2분 전을 넘으면 그 안으로 줄인다)
  const LV = { pa: 1000, etc: 400, PP: 2200, PM: 1400, gap: 600 };
  const slTLc = new Map();
  function slTimeline(info, lus, id, at) {
    const key = `${info.season}|${info.lid}|${id}|${at}|${JSON.stringify(Object.keys(lus).sort().map(u => [u, lus[u].map(x => x.g)]))}`;   // 시작한 경기 칸의 라인업은 서버에서 고정
    if (slTLc.has(key)) return slTLc.get(key);
    const c = M.slWatchGame(info, lus, id); if (!c) return null;
    const v = c.g.v, d = [], big = [], st = []; let n = 0, T = 0;
    while (!v.done && n < 5000) {
      const hot = liveHot(v), before = v.log.length;
      c.g.it.next(); n++;
      const nev = v.log.slice(before), pe = nev.filter(e => e.pa).pop(), b = !!(pe && (hot || pe.pa.a === 'HR' || pe.pa.sc.length > 0));
      const ms = !nev.length ? 0 : !pe ? LV.etc : b ? pitchSeq(pe.pa, `${id}|${v.log.length}`).length * LV.PP + W_ANIM.normal * (['K', 'BB', 'IBB'].indexOf(pe.pa.a) >= 0 ? 1.2 : 3.4) + LV.gap : LV.pa;
      big.push(b); d.push(ms); T += ms;
    }
    const cap = M.SLG.gap - 120e3, f = T > cap ? cap / T : 1;
    let acc = 0; for (let i = 0; i < d.length; i++) { d[i] *= f; st.push(acc); acc += d[i]; }
    const r = { d, st, big, n, total: acc, end: at + acc, box: v.box, score: v.score.slice(), lg: c.lg, title: c.g.title };
    if (slTLc.size > 40) slTLc.clear();
    slTLc.set(key, r); return r;
  }
  function watchTick() {
    const w = X.watch; if (!w) return; w.timer = null;
    if (w.paused || w.g.v.done) return;
    w.cardBack = null;
    if (w.play) return;   // 직접 승부: 공을 고를 때까지 기다린다
    if (w.mg) { if (mgStep(w)) return; w.g.it.next(); afterStep(w); return; }
    // 타석 전: 작전 낼 순간이면 카드 (같은 타석에 두 번 띄우지 않는다)
    const key = w.g.v.log.length;
    if (w.ctl && !w.live && !w.replay) { if (w.cardKey !== key) { w.cardKey = key; const d = ctlNow(w); if (d) { playStart(w, d); G().render(); return; } } }
    else if (w.hl && w.cardKey !== key) { w.cardKey = key; const d = decisionNow(w); if (d) { showCard(w, d); G().render(); return; } }
    w.hudSnap = w.hl ? bcHUD(w) : "";   // 하이라이트 재생 중에는 친 타자 기준 정보판
    if (w.live) {   // 생중계: 밀렸으면(다른 탭에 있었으면) 지금 시각 장면까지 따라잡는다
      const el = slNow() - w.live.at, T = w.live.tl;
      while (w.live.k < T.n - 1 && T.st[w.live.k + 1] <= el && !w.g.v.done) { w.g.it.next(); w.live.k++; }   // 다음 장면 시각이 이미 지났으면 이번 장면은 건너뛴다
    }
    if (w.live) w.hudSnap = bcHUD(w);   // 생중계: 감독 개입 없이 하이라이트 장면만
    if (w.live) w.seen = w.g.v.log.length;   // 따라잡은 사건은 장면 없이 넘긴다
    w.g.it.next();
    afterStep(w);
  }
  function afterStep(w) {
    // 새 사건 중 타석 결과: 하이라이트면 픽셀 경기장에서 재생, 평범한 타석은 글자만
    const L = w.g.v.log, nev = L.slice(w.seen); w.seen = L.length;
    const pe = nev.filter(e => e.pa).pop();
    // 평범한 타석은 전체 경기장에서 플레이. 하이라이트(득점·실점 직전, 작전 카드를 띄운 타석)만 중계 시점 → 수비 플레이
    const lk = w.live ? w.live.k : -1; if (w.live) w.live.k++;
    const big = !!(pe && (w.live ? !!w.live.tl.big[lk] : (w.hl && (w.inHL || (w.mg && w.mg.all && w.mg.all()) || pe.pa.a === "HR" || pe.pa.sc.length > 0))));   // 리그모드 하이라이트도 생중계와 같게: 작전 카드 타석 + 홈런·득점 타석은 공 하나하나
    w.quick = false; const se = w.mg && !pe && w.g.v.ctl.sy ? nev.filter(isStl).pop() : null;
    if (se) { stealAnim(w, se, 0); G().render(); return; }   // 보기만 하던 중의 도루
    if (pe && (w.speed !== "fast" || big)) {
      const bp = M.lgPlayer(w.lg, pe.pa.b), wa = W_ANIM[w.speed] || W_ANIM.normal; pe.pa.dir = (L.length * 7 + pe.inn * 3) % 12; pe.lefty = bp && M.handOf(bp) === "L";
      const pre = pe.pa.mine ? [] : big ? pitchSeq(pe.pa, `${w.g.id}|${L.length}`) : null, PP = LV.PP, PM = LV.PM;   // 하이라이트: 결과 전에 공 하나하나 (직접 승부 타석은 공을 이미 봤으니 결과 장면만)
      const f = w.live ? (w.live.tl.d[lk] || 1) / Math.max(1, big ? pre.length * PP + wa * (['K', 'BB', 'IBB'].indexOf(pe.pa.a) >= 0 ? 1.2 : 3.4) + LV.gap : LV.pa) : 1;   // 생중계: 시간표 길이에 맞춘다 (줄였으면 같이 줄임)
      const dur = (big ? wa * (['K', 'BB', 'IBB'].indexOf(pe.pa.a) >= 0 ? 1.2 : 3.4) + pre.length * PP : (w.live || w.hl) ? LV.pa - 100 : wa) * f;   // 평범한 타석: 생중계·하이라이트 모드는 1초
      const sk = w.shN || 0; w.shN = 0; w.ppK = -1; w.anim = (big && paAnim(w, pe, sk)) || { ev: pe, start: performance.now(), dur, bc: wa * 0.9 * f, close: big, pre, PP: PP * f, PM: PM * f, preT: pre ? pre.length * PP * f : 0 };
    }   // 73차: 빠르게여도 하이라이트(작전 카드 타석)는 장면을 보여 준다
    w.stepMs = !nev.length ? 0 : !pe ? LV.etc : big ? 0 : LV.pa;   // 하이라이트 모드 걸음 간격 (생중계 시간표와 같은 값)
    if (pe) w.inHL = false;
    if (w.g.v.alert) { if (w.alerts && !w.hl) { w.paused = true; w.alertTxt = w.g.v.alert; } w.g.v.alert = null; }
    if (w.g.v.done && !w.g.closed) { w.g.finish(); if (!w.ext) saveLeague(); }
    G().render();
  }
  function watchSchedule() {
    const w = X.watch; if (!w || w.timer || w.paused || w.g.v.done || G().App.view !== 'x-watch') return;
    const left = w.anim ? w.anim.dur - (performance.now() - w.anim.start) + 300 : 0;
    if (w.live) { const T = w.live.tl, k = Math.min(w.live.k, T.n - 1); w.timer = setTimeout(watchTick, Math.max(0, w.live.at + T.st[k] - slNow())); }   // 생중계: 시간표의 다음 장면 시각에
    else if (w.hl && w.speed !== "fast") w.timer = setTimeout(watchTick, Math.max(w.stepMs == null ? LV.pa : w.stepMs, w.anim && w.anim.close ? left : 0));   // 하이라이트 모드: 평범한 타석 1초, 하이라이트는 장면이 끝난 뒤
    else w.timer = setTimeout(watchTick, Math.max(w.quick ? W_QUICK : W_SPEED[w.speed], left));
    if (!w.raf) w.raf = requestAnimationFrame(pitchLoop);
  }
  const handTxt = (p, pit) => { const h = M.handOf(p, pit); return pit ? (h === 'L' ? '좌투' : '우투') : (h === 'L' ? '좌타' : h === 'S' ? '양타' : '우타'); };
  function viewWatch() {
    const w = X.watch; if (!w) { G().App.view = MODE[X.mode].view; return viewLeague(); }
    const lg = w.lg, v = w.g.v, sides = v.sides, my = v.mine, tn = t => lgTeamName(lg, sides[t].tid);
    const hid = !!(w.anim && w.anim.hide), off = v.half, def = 1 - off, done = v.done && !hid;   // hid: 장면을 보는 동안에는 결과를 글로 먼저 보여 주지 않는다
    // 점수판
    const n = Math.max(9, v.line[0].length, v.line[1].length + (off === 1 ? 1 : 0), v.inn);
    const cell = (t, i) => { const r = v.line[t][i]; if (r != null) return r; if (!done && i === v.inn - 1 && t === off) return v.score[t] - v.line[t].reduce((a, b) => a + b, 0); return ''; };
    const sb = hid && w.exS && w.exS.sb ? w.exS.sb : `<div class="tbl-scroll"><table class="lg x-line x-wline"><tr><th></th>${Array.from({ length: n }, (_, i) => `<th class="${!done && i === v.inn - 1 ? 'now' : ''}">${i + 1}</th>`).join('')}<th>R</th><th>H</th><th>E</th><th>B</th></tr>
      ${[0, 1].map(t => `<tr class="${t === my ? 'me' : ''}${!done && t === off ? ' atk' : ''}"><td>${esc(tn(t))}</td>${Array.from({ length: n }, (_, i) => `<td>${cell(t, i)}</td>`).join('')}<td><b>${v.score[t]}</b></td><td>${v.H(t)}</td><td>${v.E[t]}</td><td>${v.BB(t)}</td></tr>`).join('')}</table></div>`;
    // 다이아몬드 (주자·아웃)
    const bs = v.base, runner = (i, x, y) => `<g><rect x="${x - 9}" y="${y - 9}" width="18" height="18" transform="rotate(45 ${x} ${y})" class="${bs[i] ? 'on' : ''}"/>${bs[i] ? `<text x="${x}" y="${y + 24}" text-anchor="middle">${esc(bs[i].name)}</text>` : ''}</g>`;
    const dia = `<svg class="x-dia" viewBox="0 0 160 120"><path d="M80 105 L140 55 L80 15 L20 55 Z" class="ln"/>${runner(0, 140, 55)}${runner(1, 80, 15)}${runner(2, 20, 55)}<rect x="74" y="99" width="12" height="12" transform="rotate(45 80 105)" class="home"/></svg>`;
    const outsDots = [0, 1, 2].map(i => `<i class="${i < v.outs ? 'on' : ''}"></i>`).join('');
    // 지금 타자 vs 투수
    const bx = v.batter(), bp = bx && bx.p, pst = v.cur[def], pp = pst && pst.p, BL = bp && v.bat[off].get(bp.id), PL = pst && pst.line;
    const face = (p, t) => { const a = avOf(p); return `<canvas class="x-av" width="16" height="16" data-av="${a.av}" data-color="${esc(t === my ? lg.club.color : '#3d4a5c')}" style="width:44px;height:44px"></canvas>`; };
    const mu = done ? '' : `<div class="x-mu">
        <div class="x-mu-p">${bp ? face(bp, off) : ''}<div><div class="tiny muted">타자 · ${esc(tn(off))}</div><b>${esc(bp ? bp.name : '')}</b><div class="tiny">${bp ? `${handTxt(bp)} · ${BL ? `${BL.AB}타수 ${BL.H}안타${BL.HR ? ` ${BL.HR}홈런` : ''}${BL.RBI ? ` ${BL.RBI}타점` : ''}` : ''}` : ''}</div></div></div>
        <div class="x-mu-vs">VS</div>
        <div class="x-mu-p r"><div><div class="tiny muted">투수 · ${esc(tn(def))}</div><b>${esc(pp ? pp.name : '')}</b><div class="tiny">${pp ? `${handTxt(pp, true)} · ${ipT({ outs: PL.outs })}이닝 ${PL.K}K · <b>${PL.NP || 0}구</b>` : ''}</div></div>${pp ? face(pp, def) : ''}</div></div>`;
    // 중계
    const logs = hid && w.exS && w.exS.logs != null ? w.exS.logs : v.log.slice(-14).reverse().map(e => `<div class="x-pbp ${e.kind}"><span class="x-pbp-i">${e.inn}${e.half ? '말' : '초'}</span>${esc(e.kind === 'inn' ? e.txt.replace(/— .+? 공격/, `— ${tn(e.half ? 1 : 0)} 공격`) : e.txt)}</div>`).join('');
    const sp = k => `<button class="btn small ${w.speed === k ? 'on' : ''}" data-act="x-w-speed" data-v="${k}">${{ slow: '느리게', normal: '보통', fast: '빠르게' }[k]}</button>`;
    const tacTxt = { steal: '도루', bunt: '번트', hitrun: '히트앤런', ibb: '고의사구', in: '전진수비' }[v.tac()];
    const ctrl = done && w.ext ? `<button class="btn go block" data-act="x-w-exit">결과 반영하고 돌아가기 ▶</button>` : done ? `<div class="row" style="gap:8px"><button class="btn go" data-act="x-w-exit" data-v="box" style="flex:1">박스스코어</button><button class="btn" data-act="x-w-exit" style="flex:1">진행으로 돌아가기</button></div>`
      : w.live ? `<div class="small">🔴 <b>생중계</b> · ${hhmm(w.live.at)} 시작 · 약 ${Math.max(1, Math.round(w.live.tl.total / 60000))}분 경기 <span class="tiny muted">(${Math.min(100, Math.round((slNow() - w.live.at) / w.live.tl.total * 100))}%)</span></div><div class="tiny muted" style="margin-top:4px">평범한 타석은 1초, 하이라이트는 공 하나하나. 모든 유저가 같은 시각에 같은 장면을 본다. 끝나면 결과가 리그에 올라간다.</div><button class="btn small" data-act="x-w-exit" style="margin-top:8px">리그로 돌아가기</button>`
      : `<div class="row wrap" style="gap:6px;align-items:center">${sp('slow')}${sp('normal')}${sp('fast')}<button class="btn small" data-act="x-w-pause">${w.paused ? '▶ 계속' : '⏸ 멈춤'}</button><span class="spacer"></span><button class="btn small" data-act="x-w-skip" title="${w.hl ? '다음 하이라이트까지 넘긴다' : '경기 끝까지'}">${w.hl ? '스킵 ⏭' : '끝까지 ⏭'}</button></div>
        ${w.replay ? `<div class="tiny muted" style="margin-top:6px">📺 다시보기 — 이미 끝난 경기라 작전·교체는 없고, 결과는 박스스코어와 같다</div>` : `
        <div class="row wrap" style="gap:6px;margin-top:6px;align-items:center">
          <label class="tiny"><input type="checkbox" data-act="x-w-hl" ${w.hl ? "checked" : ""}> ${w.ctl ? (w.ctl.mode === 'all' ? '내 타석·내 투구 직접' : '하이라이트 직접 승부') : '하이라이트 + 작전 카드'}</label>
          <span class="tiny muted">${w.ctl ? (w.hl ? (w.ctl.mode === 'all' ? '내 차례마다 공 하나씩 고른다' : '자동으로 가다가 승부처에서 공 하나씩 고른다') : '끝까지 자동') : w.hl ? '교체·작전은 하이라이트에서 감독이' : '교체는 AI가 알아서'}</span></div>`}
        ${tacTxt ? `<div class="tiny x-warn" style="margin-top:4px">다음 타석 작전: ${tacTxt}</div>` : ''}${v.ctl.cmds.length ? `<div class="tiny muted">명령 ${v.ctl.cmds.length}개 — 다음 타석 전에 적용</div>` : ''}`;
    if (!hid) w.exS = Object.assign(w.exS || {}, { sb, logs });
    if (wExt(w)) return extView(w, { sb, logs, done, off, def, my, tn, pp, pst, PL });   // 빌드 104 (사용자 요청): 커리어 직접 경기 화면은 인생모드 경기 화면과 같은 모양
    const alertBox = w.paused && w.alertTxt ? `<div class="panel x-walert"><b>⚠ ${esc(w.alertTxt)}</b><div class="row" style="gap:6px;margin-top:6px"><button class="btn small" data-act="x-w-pause">계속</button></div></div>` : '';
    return `${w.ext ? `<div class="topbar"><button class="btn small" data-act="x-w-quit">✕ 그만하기</button><span class="title">${esc(w.g.title || '경기')}</span><span class="spacer"></span></div>${done ? '' : '<div class="tiny muted" style="margin:-4px 2px 6px">그만하면 이 경기는 원래 계산된 결과로 간다</div>'}` : topbar('경기 관전', MODE[X.mode].view)}${msgBox()}
      <div class="panel"><div class="tiny muted">${w.g.title ? esc(w.g.title) : M.dateTxt(lg.year, w.g.day)} · ${esc(tn(0))} @ ${esc(tn(1))}</div>${sb}</div>
      ${alertBox}
      <div class="panel x-wfield"><div class="x-wsit"><b>${done ? '경기 종료' : `${v.inn}회${off ? '말' : '초'}`}</b><span class="x-outs">${done ? '' : outsDots}</span><span class="tiny muted">${done ? '' : `${esc(tn(off))} 공격`}</span></div><div class="x-pcwrap"><canvas id="x-pcv" class="x-pcv" width="720" height="612"></canvas>${cardHTML(w)}</div>${w.play ? playHTML(w) : tacRowHTML(w)}${mu}</div>
      <div class="panel">${ctrl}</div>
      <div class="panel"><h3>중계</h3><div class="x-pbps">${logs}</div></div>`;
  }
  // 빌드 104 (사용자 요청): 커리어 직접 경기 — 인생모드 경기 화면과 같은 배치·모양 (위 줄 · 점수판 · 남색 상황 띠 · 중계 그림 · 내 차례 카드 · 공 기록 · 넘기기 버튼 · 중계)
  function extView(w, o) {
    const v = w.g.v, { sb, logs, done, off, def, my, tn, pp, pst, PL } = o, bs = v.base, ids = (w.ctl && w.ctl.ids) || new Set();
    const hid = !!(w.anim && w.anim.hide), pAn = !!w.ppA, eS = w.exS || (w.exS = {});   // hid: 타석 장면 · pAn: 고르기 전까지 던진 공들을 보는 중
    const diff = v.score[my] - v.score[1 - my];
    const sit = hid && eS.sit ? eS.sit : done ? '경기 종료' : `${v.inn}회${off ? '말' : '초'} ${v.outs}사 ${bs.some(Boolean) ? [bs[0] && '1', bs[1] && '2', bs[2] && '3'].filter(Boolean).join('·') + '루' : '주자 없음'} · ${diff > 0 ? `${diff}점 앞섬` : diff < 0 ? `${-diff}점 뒤짐` : '동점'}`;
    const myId = [...ids][0], MB0 = v.bat[my].get(myId), MP0 = (v.pit[my] || []).find(x => x.p && ids.has(x.p.id));
    const myLine = [MB0 && MB0.PA ? `${MB0.AB}타수 ${MB0.H}안타${MB0.HR ? ` ${MB0.HR}홈런` : ''}${MB0.RBI ? ` ${MB0.RBI}타점` : ''}` : '', MP0 && MP0.line && (MP0.line.outs || MP0.line.BF) ? `${ipT({ outs: MP0.line.outs })}이닝 ${MP0.line.R || 0}실점 ${MP0.line.K || 0}삼진` : ''].filter(Boolean).join(' · ');
    // 투구 수·체력 (인생모드처럼 그림 바로 아래)
    const seenN = pAn ? w.ppA.i0 : hid ? w.anim.i0 : v.pendPA && v.pendPA.pit ? v.pendPA.pit.length : 0;
    const H9 = v.pendPA, np0 = PL ? PL.NP || 0 : 0, np = PL ? np0 + (H9 && H9.pit ? seenN : 0) : null, meP = !!(pp && ids.has(pp.id));
    const lim = (pst && pst.npTarget) || 100, stm = np == null ? 0 : Math.max(0, Math.min(100, Math.round(100 * (1 - np / (lim * 1.25)))));
    const stmT = np == null ? '' : ` <span class="l-stm ${stm < 25 ? 'lo' : stm < 50 ? 'mid' : ''}"><i style="width:${stm}%"></i></span> <span class="num">${stm}%</span>`;
    const c9 = H9 ? ppCnt(H9.pit || [], seenN) : null, cnt = H9 || w.play ? ` · 카운트 <b class="num" id="x-ppcnt">${c9 ? `${c9.b}-${c9.s}` : '0-0'}</b>` : '';
    const npT = done || np == null ? '' : `${meP ? '내 투구 수' : `투수 ${esc(pp ? pp.name : '')}`} <b class="num" id="x-ppnp">${np}</b>구 · 체력${stmT}<div class="l-myp">${esc(sit)}${cnt}</div>`;
    const line9 = hid && eS.line9 != null ? eS.line9 : myLine || npT ? `<div class="small muted l-myline">${myLine && !w.play ? `오늘 나: <b>${myLine}</b>${npT ? ' · ' : ''}` : ''}${npT}</div>` : '';
    // 내 차례 카드 / 공 기록
    const P = w.play, LX = window.Life && Life.pxCard ? { P, v, key: wKey(w), S: pxS(), tDef: tn(def), tOff: tn(off) } : null;   // 빌드 105: 인생모드 카드 그대로
    const ask = pAn || hid ? `<button class="btn l-navy block" data-act="x-px-fast" style="margin-top:8px">⏩ 이 장면 건너뛰기</button>` : P && w.mg ? mgCardHTML(w) : P ? (LX ? `<div class="l-ctl l-tacw">${P.d && (P.d.lvl >= 2 || P.d.trouble) ? `<div class="x-sit-tag alarm">⚡ 승부처 · ${esc(P.d.sit)}</div>` : ''}${Life.pxCard(LX)}</div>` : playHTML(w)) : '';
    if (P && LX) { const o2 = P.off, half = off, vb = v.batter(), pc = v.cur[def]; eS.np = np0; eS.bid = H9 && H9.bid ? H9.bid : vb && vb.p && vb.p.id; eS.info = (pit, k) => Life.pxInfo({ P: { off: o2 }, mg: !!w.mg, key: wKey(w), v: pvClone(v, { bid: eS.bid, n: k, pit: pit.slice(0, k) }, half), pp: pc && pc.p }); }   // 공을 보는 동안 존·공 목록을 이어서 채운다
    else if (!hid) eS.info = null;
    const Pit = pAn ? w.ppA.P : hid ? w.anim.r : (H9 && H9.pit) || [], info = (P || hid) && eS.info ? `<div id="x-ppinfo">${eS.info(Pit, seenN)}</div>` : ''; if (pAn || hid) w.ppK = seenN;
    const note = w.note && (P || hid) ? `<div class="x-sit-tag">${esc(w.note)}</div>` : '';
    if (!hid) { eS.sit = sit; eS.line9 = line9; }
    // 아래 버튼 (인생모드: 끝났으면 결과, 진행 중이면 다음 내 차례까지 · 경기 스킵)
    const res = done && v.box ? (v.box.win == null ? '무승부' : v.box.win === v.sides[my].tid ? '승리' : '패배') : '';
    const ext = !!w.ext;   // 랭킹전: 자동으로 가다가 승부처에서 직접 (끝나면 박스스코어 · 진행으로)
    const mgA = !!(w.mg && w.mg.all && w.mg.all());   // 리그모드 모두 진행: 보는 동안에도 버튼을 쓸 수 있게
    const ctrl = hid && !(mgA && !v.done) ? '<div class="tiny muted" style="text-align:center">장면이 끝나면 이어진다</div>' : done ? `<div class="l-end"><div class="l-end-r ${res === '승리' ? 'W' : res === '패배' ? 'L' : ''}">${res || '경기 종료'}</div><div class="num l-end-s">${v.score[0]} : ${v.score[1]}</div>${ext ? `<div class="small">내 기록: ${esc(myLine || '출전 기록 없음')}</div><button class="btn go block" data-act="x-w-exit" style="margin-top:10px">결과 반영하고 돌아가기 ▶</button>` : `<div class="row" style="gap:8px;margin-top:10px"><button class="btn" data-act="x-w-exit" data-v="box" style="flex:1">박스스코어</button><button class="btn go" data-act="x-w-exit" style="flex:1">진행으로 돌아가기</button></div>`}</div>`
      : `${mgA && !P ? `<button class="btn block${w.mg.asked() ? ' go' : ''}" data-act="x-mg-ask" style="margin-bottom:6px">${w.mg.asked() ? '✋ 다음 타석에서 멈춘다 (취소)' : '✋ 다음 타석 직접 지시'}</button>` : ''}${P || (w.mg && w.lg.on) ? '' : `<button class="btn block" data-act="x-w-skip" style="margin-bottom:6px">${ext ? '⏩ 다음 내 차례까지 바로 가기' : '⏩ 다음 승부처까지 바로 가기'}</button>`}${w.mg && w.lg.on ? '' : '<button class="btn block l-gskip" data-act="x-w-end">⏭ 경기 스킵 (바로 결과)</button>'}<div class="tiny muted" style="margin-top:6px;text-align:center">${ext ? '스킵하거나 그만하면 남은 경기는 자동으로 진행된다' : mgA ? '모든 타석을 보여 준다 · [설정]에서 하이라이트만 보도록 바꿀 수 있다' : w.mg && w.lg.on ? '장면이 끝나면 다음 하이라이트까지 점수가 지나간다' : '평소에는 자동으로 가다가 승부처에서 내 타자·내 투수로 직접 고른다'}</div>`;
    return `<div class="l-wrap l-game"><div class="l-top"><button class="l-back" data-act="${ext ? 'x-w-quit' : 'x-w-exit'}">‹ ${ext ? '그만하기' : '나가기'}</button><b class="l-brand">${esc(tn(0))} @ ${esc(tn(1))}</b><span class="spacer"></span><span class="tiny muted">${esc(w.g.title || '')}</span></div>
      <div class="panel l-sbp">${sb}</div>
      <div class="l-sit">${esc(sit)}</div>
      <div class="panel l-pfw"><canvas id="x-pcv" width="720" height="612"></canvas>${line9}${note}${ask}${info}</div>
      <div class="panel">${ctrl}</div>
      <div class="panel"><h3>중계</h3><div class="x-pbps">${logs}</div></div></div>`;
  }
  // 타임: 지금 상황에 맞는 교체·작전
  function watchTime() {
    const w = X.watch; if (!w || w.g.v.done) return;
    w.paused = true; w.alertTxt = '';
    const v = w.g.v, my = v.mine, side = v.sides[my], batting = v.half === my, lg = w.lg;
    // 선수 옆에 능력치 (교체할 때 비교하기 쉽게). ref: 지금 뛰는 선수 (누를 수 없음, 비교 기준)
    const row = (act, p, extra, data, slot, ref) => { const a = avOf(p), pit = M.isPitcher(p) && p.role !== 'TW'; return `<${ref ? 'div' : 'button'} class="x-pk-item${ref ? ' x-pk-ref' : ''}" ${ref ? '' : `data-act="${act}"`} ${data}><div class="x-cand"><canvas class="x-av" width="16" height="16" data-av="${a.av}" data-color="${esc(lg.club.color)}" style="width:34px;height:34px"></canvas><div class="x-cand-mid"><div>${ref ? '<span class="chip">지금</span> ' : ''}<b>${esc(p.name)}</b> <span class="tiny muted">${esc(M.isCloser(p) ? '마무리' : M.POS_KO[p.pos] || p.pos)} · ${handTxt(p, pit)}</span>${extra || ''}</div>${abilLine(p, pit, slot || (pit ? null : p.pos))}</div><span class="x-pk-ovr"><b class="num">${p.ovr || M.dispOvr(p.r, p.pos)}</b></span></div></${ref ? 'div' : 'button'}>`; };
    // 대타·대주자가 그 수비 위치에 안 맞으면: 공격이 끝나고 수비 들어갈 때 남은 후보 중 맞는 선수로 자동 교체 (엔진 fixDefense와 같은 규칙)
    const swapNote = (p, slot, bench) => {
      if (!slot || slot === 'DH' || M.natural(p, slot)) return `<div class="tiny x-okline">✔ 수비도 그대로 (${esc(M.POS_KO[slot] || slot)})</div>`;
      const d = bench.filter(c => c !== p && M.natural(c, slot)).sort((a, b) => b.r.def - a.r.def)[0];
      return d ? `<div class="tiny x-warn">⚠ ${esc(M.POS_KO[slot])} 수비가 안 맞아 공격이 끝나면 ${esc(Sim.josa(d.name, '으로', '로'))} 자동 교체</div>` : `<div class="tiny x-warn">⚠ ${esc(M.POS_KO[slot])} 맞는 후보가 없어 그대로 수비 (능력치 감점)</div>`;
    };
    let html = '';
    if (batting) {
      const bx = v.batter(), bench = v.bench[my];
      html += `<div class="tiny muted x-subnote">후보 명단에 있는 선수만 쓸 수 있다. 대타·대주자가 수비 위치에 안 맞으면 공격이 끝날 때 남은 후보 중 그 포지션 선수로 자동 교체된다.</div><h4 class="x-h4">대타 — 다음 타자 ${esc(bx.p.name)} (${handTxt(bx.p)}) 대신</h4>${row('', bx.p, '', '', bx.slot, true)}${bench.length ? bench.map(p => row('x-w-cmd', p, swapNote(p, bx.slot, bench), `data-c="ph" data-v="${esc(p.id)}"`)).join('') : '<div class="tiny muted">남은 후보 없음</div>'}`;
      const bs = v.base; [0, 1, 2].forEach(b => { if (bs[b] && bench.length) html += `<h4 class="x-h4">대주자 — ${b + 1}루 ${esc(bs[b].name)} 대신</h4>${bench.map(p => row('x-w-cmd', p, ` <span class="tiny">주루 ${Sim.disp(p.r.spd)}</span>${swapNote(p, (v.order[my].find(x => x.p.id === bs[b].id) || {}).slot, bench)}`, `data-c="pr" data-b="${b}" data-v="${esc(p.id)}"`)).join('')}`; });
      if (!w.mg) html += `<h4 class="x-h4">작전 (다음 타석)</h4><div class="row wrap" style="gap:6px">${[['steal', '도루'], ['bunt', '번트'], ['hitrun', '히트앤런']].map(([k, t]) => `<button class="btn small" data-act="x-w-cmd" data-c="tac" data-v="${k}">${t}</button>`).join('')}</div>`;
    } else {
      if (side.bp) {   // 2026-12-23: 불펜 10명 모두에서 고른다. 투구 수 휴식·이틀 연투면 못 나간다
        const cp = v.cur[my], d = w.day != null ? w.day : M.nowDay(lg), L = side.bp.filter(x => !v.used[my].has(x.p.id)), off = side.bp.filter(x => v.used[my].has(x.p.id) && x.p.id !== cp.p.id), bench = v.bench[my];
        html += `<h4 class="x-h4">투수 교체 — 지금 ${esc(cp.p.name)} ${cp.line.NP || 0}구</h4>${row('', cp.p, ` <span class="tiny">${cp.line.NP || 0}구</span>`, '', null, true)}${L.map(x => { const c = condNow(x.p), y = M.pitWhy(lg, x.p.id, d), ex = ` <span class="chip">${esc(M.BP_ROLE[x.role].s)}</span>${gauge(c, true)}<span class="tiny">체력 ${c}</span>${y ? `<div class="tiny x-warn">💤 등판 제한 — ${esc(y)}</div>` : ''}`, h = row('x-w-cmd', x.p, ex, `data-c="pitch" data-v="${esc(x.p.id)}"${y ? ' disabled' : ''}`); return y ? h.replace('class="x-pk-item', 'class="x-pk-item dis') : h; }).join('') || '<div class="tiny muted">남은 불펜 없음</div>'}${off.length ? `<div class="tiny muted" style="margin-top:4px">오늘 이미 던진 투수: ${off.map(x => esc(x.p.name)).join(', ')}</div>` : ''}`;
        if (bench.length) html += `<h4 class="x-h4">대수비</h4>${bench.map(p => { const i = v.order[my].findIndex(x => x.slot !== 'DH' && M.natural(p, x.slot)); return i >= 0 ? row('x-w-cmd', p, ` <span class="tiny">→ ${esc(M.POS_KO[v.order[my][i].slot])} ${esc(v.order[my][i].p.name)} 대신</span>`, `data-c="def" data-i="${i}" data-v="${esc(p.id)}"`, v.order[my][i].slot) : ''; }).join('') || '<div class="tiny muted">수비 바꿀 후보 없음</div>'}`;
        if (!w.mg) html += `<h4 class="x-h4">작전 (다음 타석)</h4><div class="row wrap" style="gap:6px">${[['ibb', '고의사구'], ['in', '전진수비']].map(([k, t]) => `<button class="btn small" data-act="x-w-cmd" data-c="tac" data-v="${k}">${t}</button>`).join('')}</div>`;
      } else {
      const lu = lg.lineup, onLu = new Set([].concat(lu.SU || [], lu.MR || [], [lu.CL, lu.CL2]).filter(Boolean));   // 라인업에 올린 불펜 5명 + 마무리만
      const pen = [].concat(side.pen.SU || [], side.pen.MR || [], side.pen.LR || [], side.pen.CL ? [side.pen.CL] : []).filter((p, i, a) => p && a.indexOf(p) === i && onLu.has(p.id) && !v.used[my].has(p.id));
      const cp = v.cur[my];
      html += `<h4 class="x-h4">투수 교체 — 지금 ${esc(cp.p.name)} ${cp.line.NP || 0}구</h4>${row('', cp.p, ` <span class="tiny">${cp.line.NP || 0}구</span>`, '', null, true)}${pen.length ? pen.map(p => { const c = condNow(p); return row('x-w-cmd', p, ` ${gauge(c, true)}<span class="tiny">체력 ${c}</span>`, `data-c="pitch" data-v="${esc(p.id)}"`); }).join('') : '<div class="tiny muted">남은 불펜 없음</div>'}`;
      const bench = v.bench[my];
      if (bench.length) html += `<h4 class="x-h4">대수비</h4>${bench.map(p => { const i = v.order[my].findIndex(x => x.slot !== 'DH' && M.natural(p, x.slot)); return i >= 0 ? row('x-w-cmd', p, ` <span class="tiny">→ ${esc(M.POS_KO[v.order[my][i].slot])} ${esc(v.order[my][i].p.name)} 대신</span>`, `data-c="def" data-i="${i}" data-v="${esc(p.id)}"`, v.order[my][i].slot) : ''; }).join('') || '<div class="tiny muted">수비 바꿀 후보 없음</div>'}`;
      if (!w.mg) html += `<h4 class="x-h4">작전 (다음 타석)</h4><div class="row wrap" style="gap:6px">${[['ibb', '고의사구'], ['in', '전진수비']].map(([k, t]) => `<button class="btn small" data-act="x-w-cmd" data-c="tac" data-v="${k}">${t}</button>`).join('')}</div>`;
      }
    }
    sheet(`<h3>⏱ 타임 — ${batting ? '공격' : '수비'}</h3><div class="small muted" style="margin-bottom:6px">고르면 다음 타석 전에 적용된다</div>${html}
      <button class="btn small block" data-act="x-w-resume" style="margin-top:12px">닫고 계속</button>`);
  }
  function watchCmd(el) {
    const w = X.watch; if (!w) return;
    const v = w.g.v, my = v.mine, c = el.dataset.c, id = el.dataset.v, P = pid => M.lgPlayer(w.lg, pid);
    if (c === 'pitch' && v.sides[my].bp) { const x = v.sides[my].bp.find(q => q.p.id === id); if (x) v.ctl.cmds.push({ type: 'pitch', p: x.p, role: { cl: 'CL', su: 'SU', wn: 'WN', op: 'OP', lg: 'LR' }[x.role] || 'MR' }); }
    else if (c === 'pitch') { const side = v.sides[my], all = [].concat(side.pen.SU || [], side.pen.MR || [], side.pen.LR || [], side.pen.CL ? [side.pen.CL] : []), p = all.find(x => x && x.id === id); if (p) v.ctl.cmds.push({ type: 'pitch', p, role: p === side.pen.CL ? 'CL' : 'MR' }); }
    else if (c === 'ph') v.ctl.cmds.push({ type: 'ph', id });
    else if (c === 'pr') v.ctl.cmds.push({ type: 'pr', b: +el.dataset.b, id });
    else if (c === 'def') v.ctl.cmds.push({ type: 'def', i: +el.dataset.i, id });
    else if (c === 'tac') v.ctl.cmds.push({ type: 'tac', v: id });
    if (c !== 'tac' && cardBack(w, true)) return;   // 작전 카드에서 교체했으면: 바로 반영하고 작전을 다시 고른다
    w.cardBack = null; closeSheet(); w.paused = false; G().render();
  }
  // ================================================================
  // 빌드 103 (사용자 요청): 직접 승부 — 인생모드 '공마다 고르기'를 랭킹전·커리어 경기에서.
  //   랭킹전(ctl.mode 'hl'): 자동으로 가다가 하이라이트 타석만 내 타자·내 투수로 직접. 커리어(ctl.mode 'all'): 내 선수가 나오는 타석마다
  //   공 하나를 고를 때마다 엔진이 그 공까지 계산하고 멈춘다 (인생모드와 같은 계산). 결과는 그 타석 하나에만 들어간다
  // ================================================================
  const PP_KO = { B: '볼', S: '스트라이크', W: '헛스윙', F: '파울', X: '타격' };
  function ctlNow(w) {
    const v = w.g.v, my = v.mine, C = w.ctl; if (!C || C.off || my < 0 || v.done || !w.hl) return null;
    const bx = v.batter(); if (!bx || v.over || v.outs >= 3) return null;
    const off = v.half === my, pc = v.cur[my], b = v.base, diff = v.score[my] - v.score[1 - my], gap = Math.abs(diff), inn = v.inn, risp = !!(b[1] || b[2]), on = risp || !!b[0];
    if (C.skip === `${v.inn}|${v.half}`) return null;   // 이번 이닝 맡기기
    if (C.mode === 'hl') {   // 승부처만 (한 경기 몇 번): 6회부터 2점 차 이내 득점권 · 8회부터 1점 차 이내 주자 · 9회부터 1점 차 이내
      const n = C.n || 0, hot = n >= 8 ? risp && inn >= 9 && gap <= 1 : (risp && inn >= 6 && gap <= 2) || (on && inn >= 8 && gap <= 1) || (inn >= 9 && gap <= 1 && (on || inn === 9));   // 8번 넘으면 9회 이후 1점 차 득점권만
      if (!hot) return null; C.n = n + 1;
    } else { const id = off ? bx.p.id : pc && pc.p.id; if (!id || !C.ids.has(id)) return null; }
    return { off, sit: `${v.inn}회${v.half ? '말' : '초'} ${v.outs}사 ${on ? [b[0] && '1', b[1] && '2', b[2] && '3'].filter(Boolean).join('·') + '루' : '주자 없음'} · ${diff > 0 ? `${diff}점 앞섬` : diff < 0 ? `${-diff}점 뒤짐` : '동점'}` };
  }
  function playStart(w, d) {
    const v = w.g.v, my = v.mine;
    w.play = { d, off: d.off, stage: window.Life && Life.pxCard ? 'plan' : 'pitch', look: '', foc: '', pcrs: '', opp: false, pp: { me: d.off ? 'b' : 'p', seed: null, seq: [], wait: true, until: null, shown: 0 }, lt: '', lz: '', pit: '', crs: '', H: null, last: null };   // 빌드 105: 인생모드처럼 먼저 '어떻게 승부할까? / 어떻게 던질까?' (stage plan) → 공마다
    w.card = null; w.paused = true; w.note = ''; w.shN = 0; w.ppK = -1;
  }
  function playOff(w) { if (!w) return; w.ppA = null; if (w.play) { w.play = null; } if (window.Life && Life.pjExt) Life.pjExt(null); if (w.g && w.g.v) w.g.v.ctlPA = null; }
  // 고른 공 하나: 엔진을 그 공까지 돌린다. 타석이 끝나면 결과 장면으로
  function playStep(w) {
    const P = w.play, v = w.g.v; if (!P) return;
    if (!P.armed) { P.armed = 1; v.ctlPA = () => { const ok = !!(w.play && w.play.armed === 1); if (ok) w.play.armed = 2; return ok; }; }
    Life.pjExt({ pp: P.pp, key: wKey(w) });
    const n0 = v.log.length, h0 = v.inn * 2 + v.half; let r = null;
    for (let i = 0; i < 60; i++) { r = w.g.it.next(); if (v.pendPA || v.log.slice(n0).some(e => e.pa || (v.ctl.sy && isStl(e))) || r.done || v.done || v.inn * 2 + v.half !== h0) break; }   // 도루 실패로 이닝이 끝나면 다음 이닝 타석까지 가지 않는다
    Life.pjExt(null); { const s = v.log.slice(n0).filter(isStl).pop(); if (s && v.ctl.sy && !v.pendPA && !v.log.slice(n0).some(e => e.pa)) { playOff(w); w.paused = false; w.seen = v.log.length; stealAnim(w, s, 1); G().render(); return; } if (s) w.note = '👟 ' + s.txt; }   // 도루 장면 → 다시 지시
    if (v.pendPA && w.play) { const H = v.pendPA; P.H = H; P.last = H.pit && H.pit.length ? H.pit[H.pit.length - 1] : null;
      const n = H.pit ? H.pit.length : 0; if (n > (P.shownN || 0)) { w.ppA = { start: performance.now(), P: H.pit.slice(), i0: P.shownN || 0 }; P.shownN = n; }   // 방금 던진 공을 중계 시점으로
      G().render(); return; }
    const nl = v.log.slice(n0), pe = nl.filter(e => e.pa).pop(); if (pe) { pe.pa.mine = 1; w.inHL = true; if (P.picked) playBadge(w, P, pe.pa, nl); }
    w.shN = P.shownN || 0; playOff(w); w.paused = false;
    w.seen = Math.min(w.seen, n0); afterStep(w);
  }
  // 빌드 106: 직접 고른 타석·타자에서만 (통째로 넘긴 타석은 빼고). 알림은 결과 장면이 끝날 때쯤
  function playBadge(w, P, pa, nl) {
    const A = G().award; if (!A) return;
    const q = M.lgPlayer(w.lg, P.off ? pa.b : pa.p), who = q ? q.name : '', ms = 6000;
    if (P.off) {
      if (['1B', '2B', '3B', 'HR'].indexOf(pa.a) < 0) return;
      A('ppHit', who, ms); if (pa.a === 'HR') A('ppHR', who, ms);
      if (nl.some(e => e.kind === 'end' && /끝내기/.test(e.txt || e.t || ''))) A('ppWalk', who, ms);
    } else if (pa.a === 'K') { w.dk = (w.dk || 0) + 1; if (w.dk >= 10) A('ppK10', who, ms); }
  }
  // 랭킹전 시리즈 결과 뱃지 — 이번 시즌 시리즈 기록(lg.on.log)만 보고 준다 (이미 받은 건 다시 안 준다)
  function rankBadges() {
    const A = G().award, lg = league('on'), L = lg && lg.on && lg.on.log; if (!A || !L || !L.length || lg.on.ser) return;
    const key = lg.on.season + '|' + L.length + '|' + lg.on.pts; if (X.rkB === key) return; X.rkB = key;
    const who = lg.club.name; let row = 0;
    for (const e of L) { if (e.w > e.l) { row++; A('rkWin', who); if (e.w >= M.MB.online.games) A('rkSweep', who); if (row >= 5) A('rkRow5', who); if (e.own) A('rkOwn', who); } else row = 0; }
  }
  const isStl = e => e.kind === 'sb' || e.kind === 'cs';
  // 리그모드 · 랭킹전 도루 장면 (2026-12-24 사용자 요청): 인생모드 내 도루와 같은 장면. again = 끝나면 다시 지시를 묻는다
  function stealAnim(w, e, again) {
    const p = M.lgPlayer(w.lg, e.run), spd = Math.max(0.85, Math.min(1.15, 1 + (((p && p.r && p.r.spd) || 50) - 50) / 250)), play = buildStealPlay({ id: e.run, from: e.from, ok: e.kind === 'sb', seed: `${w.g.id}|sb${w.g.v.log.indexOf(e)}`, spd, others: e.b0 });
    if (e.t == null) e.t = e.half; w.note = ''; w.stN = '👟 ' + e.txt; w.stl = again ? 1 : 0; w.stepMs = 0; w.anim = { ev: e, steal: 1, r: [], i0: 0, play, hide: true, close: true, start: performance.now(), dur: play.dur * 1000, o1: w.g.v.outs };
  }
  function stealDraw(w, c, v, A) {
    const ev = A.ev, offT = ev.t, defT = 1 - offT, sec = (performance.now() - A.start) / 1000;
    drawPlay(c, { play: A.play, sec, defColor: w.colors[defT], offColor: w.colors[offT], defHome: defT === 1, bases: v.base.map(Boolean), lefty: false, names: [0, 1].map(i => lgTeamName(w.lg, v.sides[i].tid)), field: Object.assign(Object.fromEntries((v.order[defT] || []).map(x => [x.slot, x.p])), { P: v.cur[defT] && v.cur[defT].p }), pl: id => M.lgPlayer(w.lg, id), innTxt: `${ev.inn}회${ev.half ? '말' : '초'}`, score: ev.sc, outs: Math.min(3, A.o1 - (ev.kind === 'cs' && sec < A.play.tCap ? 1 : 0)), cnt: null, batterName: '' });
  }
  function playGo(w, k, val) {
    const P = w.play; if (!P || w.ppA) return;
    if (k === 'plan' || k === 'go') { P.picked = 1; w.pk = 1; }
    if (k === 'lk') { const [a, b] = String(val).split(':'); if (a === 'T') P.lt = b; else P.lz = b; G().render(); return; }
    if (k === 'pit') { P.pit = val; G().render(); return; }
    if (k === 'crs') { P.crs = val; G().render(); return; }
    if (k === 'time') { if (P.pp.seq.length) return; const d = P.d; playOff(w); w.cardBack = { play: d }; watchTime(); return; }
    if (k === 'inn') { w.ctl.skip = `${w.g.v.inn}|${w.g.v.half}`; k = 'auto'; }
    if (k === 'game') { w.ctl.off = true; k = 'auto'; }
    if (k === 'auto') { P.stage = 'pitch'; P.pp.wait = false; P.pp.until = null; if (P.pp.me === 'p') P.pp.seq.push(P.pp.seq.length ? { auto: 1 } : { pit: P.foc || '', crs: P.pcrs || '', zs: '', foc: 1 }); else if (!P.pp.seq.length) P.pp.seq.push({ t: '', lk: P.look || '' }); playStep(w); return; }
    // 빌드 105: 첫 카드 (인생모드 livePick과 같은 규칙) — 카운트 자동: 공마다 고르기 켜면 첫 공부터 공마다 · 끄면 끝까지 / 2S·3B 전까지: 그때 처음 멈춘다
    if (k === 'plan') {
      const S = pxS(), M = P.off ? S.ppMode : S.ppModeP, offS = P.off ? S.ppOff : S.ppOffP;
      if (P.off) { P.pp.seq = [{ t: val || '', lk: P.look || '' }]; const q = String(P.look || '').split('|'); P.lt = q.find(x => x === 'F' || x === 'B') || ''; P.lz = q.find(x => x && x !== 'F' && x !== 'B') || ''; }
      else { const zs = val === 'first' ? 'S' : val === 'edge' ? 'B' : ''; P.pp.seq = [M || offS ? { pit: P.foc || '', crs: P.pcrs || '', zs, foc: 1 } : { pit: P.foc || '', crs: P.pcrs || '', zs }]; }
      P.pp.wait = !M && !offS; P.pp.until = M || null; P.stage = 'pitch'; P.opp = false;
      playStep(w); return;
    }
    // 2S·3B에서 멈춘 공: 그 앞 공 자리를 채우고, 공마다 고르기가 켜져 있으면 그 뒤로 공마다 (인생모드 ppPick)
    { const S0 = P.pp.seq, H = w.g.v.pendPA; if (P.pp.until && H) while (S0.length < H.n) S0.push(P.pp.me === 'p' ? { auto: 1 } : Object.assign({}, S0[S0.length - 1])); if (P.pp.until && !(P.off ? pxS().ppOff : pxS().ppOffP)) P.pp.wait = true; }
    if (P.pp.me === 'p') P.pp.seq.push({ pit: P.pit, crs: P.crs, zs: val || '' });
    else P.pp.seq.push({ t: val || '', lk: [P.lt, P.lz].filter(Boolean).join('|') });
    playStep(w);
  }
  // 빌드 105: 공마다 고르기·카운트 설정 (인생모드처럼 경기 사이에도 유지)
  function pxS() { if (X.watch && X.watch.mg) return X.pxm || (X.pxm = { each: false, ppOff: false, ppOffP: false, ppMode: '', ppModeP: '' }); return X.pxs || (X.pxs = { ppOff: false, ppOffP: false, ppMode: '', ppModeP: '' }); }   // 감독 리그모드는 each(지시를 공마다 다르게)만 쓴다
  function pxAct(act, v) {
    const w = X.watch, P = w && w.play; if (!P) return;
    const S = pxS();
    if (act === 'x-px-opp') P.opp = !P.opp;
    else if (act === 'x-px-look') { const [a, b] = String(v).split(':'), q = String(P.look || '').split('|').filter(Boolean), t = a === 'T' ? b : q.find(x => x === 'F' || x === 'B') || '', z = a === 'Z' ? b : q.find(x => x !== 'F' && x !== 'B') || ''; P.look = [t, z].filter(Boolean).join('|'); }
    else if (act === 'x-px-ppm') S.ppMode = v || '';
    else if (act === 'x-px-ppmp') S.ppModeP = v || '';
    else if (act === 'x-px-foc') P.foc = v || '';
    else if (act === 'x-px-pcrs') P.pcrs = v || '';
    else if (act === 'x-px-pick' || act === 'x-px-pit') return playGo(w, 'plan', v || '');
    else if (act === 'x-px-psug') { const sp = P.sp; if (sp) { P.foc = sp.pit || ''; P.pcrs = sp.crs || ''; } return playGo(w, 'plan', (sp && sp.tac) || ''); }
    else if (act === 'x-px-sw' || act === 'x-px-swp') {   // 공 카드에서 끄면 이 타석(타자)은 남은 공을 지금 흐름대로 끝까지
      const k = act === 'x-px-sw' ? 'ppOff' : 'ppOffP'; S[k] = !S[k];

      if (S[k] && P.stage === 'pitch' && (P.pp.me === 'p') === (k === 'ppOffP')) return playGo(w, 'auto');
    }
    G().render();
  }
  // 공 자리 그림 (포수 시점): 3×3 존과 지금까지 던진 공
  function ppZone(pit) {
    const col = { B: '#22c55e', S: '#ef4444', W: '#ef4444', F: '#f59e0b', X: '#3b82f6' };
    const cell = Array.from({ length: 9 }, (_, i) => `<rect x="${(i % 3) - 1.5}" y="${Math.floor(i / 3) - 1.5}" width="1" height="1" class="c"/>`).join('');
    const dots = (pit || []).map((p, i) => `<g><circle cx="${p.x}" cy="${-p.z}" r="0.3" fill="${col[p.k] || '#999'}"/><text x="${p.x}" y="${-p.z + 0.12}" text-anchor="middle">${i + 1}</text></g>`).join('');
    return `<svg class="x-ppz" viewBox="-2.6 -2.6 5.2 5.2">${cell}${dots}</svg>`;
  }
  function playHTML(w) {
    const P = w.play; if (!P) return '';
    const v = w.g.v, my = v.mine, off = v.half, def = 1 - off, H = P.H || { n: 0, bc: 0, sc: 0, pit: [] }, bp = (v.batter() || {}).p, pc = v.cur[def], pp = pc && pc.p, BL = bp && v.bat[off].get(bp.id);
    const btn = (act, val, on, t) => `<button class="btn small ${on ? 'go' : 'ghost'}" data-act="${act}" data-v="${val}">${t}</button>`, C = w.ctl;
    const last = P.last ? `<div class="x-pplast">${H.n}구 ${esc(P.last.t || '')} ${P.last.v || ''}km — <b>${PP_KO[P.last.k] || ''}</b></div>` : '';
    const hist = (H.pit || []).map((p, i) => `<span class="x-ppk k${p.k}">${i + 1} ${esc(p.t || '')} ${PP_KO[p.k] || ''}</span>`).join('');
    const head = `<div class="x-sit-tag ${P.d.lvl >= 2 ? 'alarm' : ''}">${P.off ? '⚾ 직접 승부 — 내 타석' : P.d.trouble ? '⚠ 투수 위기 — 직접 던진다' : '🛡 직접 승부 — 내 투구'} · ${esc(P.d.sit)}</div>
      <div class="x-pp"><div>${ppZone(H.pit)}</div><div class="x-ppi small"><div>${P.off ? `타자 <b>${esc(bp ? bp.name : '')}</b>${BL && BL.PA ? ` <span class="tiny muted">(오늘 ${BL.AB}타수 ${BL.H}안타)</span>` : ''}<br>투수 ${esc(pp ? pp.name : '')} <span class="tiny muted">${pc ? pc.line.NP || 0 : 0}구</span>` : `투수 <b>${esc(pp ? pp.name : '')}</b> <span class="tiny muted">${pc ? (pc.line.NP || 0) + H.n : 0}구</span><br>타자 ${esc(bp ? bp.name : '')}${BL && BL.PA ? ` <span class="tiny muted">(오늘 ${BL.AB}타수 ${BL.H}안타)</span>` : ''}`}</div>
        <div><b>${H.n + 1}구째</b> · 카운트 <b class="num">${H.bc}-${H.sc}</b></div>${last}${!P.off && bp ? `<div class="tiny">타자 성향: <b>${esc(Life.pjTxt(bp, w.g.id))}</b></div>` : ''}</div></div>${hist ? `<div class="x-pph">${hist}</div>` : ''}`;
    const tail = `<div class="row wrap x-ppskip">${btn('x-pp', 'auto', false, P.off ? '⏭ 이 타석 맡기기' : '⏭ 이 타자 맡기기')}${C.mode === 'all' ? btn('x-pp', 'inn', false, '⏭ 이번 이닝 맡기기') : ''}${!P.pp.seq.length ? btn('x-pp', 'time', false, P.off ? '🔁 대타·작전' : '🔁 투수 교체') : ''}${btn('x-pp', 'game', false, '⏩ 경기 끝까지 자동')}</div>`;
    if (w.ext) {   // 빌드 104: 인생모드 '다음 공은?' 카드와 같은 모양
      const myB = BL && BL.PA ? `${BL.AB}타수 ${BL.H}안타` : '0타수 0안타';
      const hdr = P.off ? `내 타석 <b>${esc(bp ? bp.name : '')}</b> <span class="muted">(${myB})</span> · <b>${H.n + 1}구째</b> · 카운트 <b class="num">${H.bc}-${H.sc}</b>` : `내 등판 · 타자 <b>${esc(bp ? bp.name : '')}</b> · <b>${H.n + 1}구째</b> · 카운트 <b class="num">${H.bc}-${H.sc}</b>`;
      const top = P.d.lvl >= 2 || P.d.trouble ? `<div class="x-sit-tag alarm">⚡ 승부처 · ${esc(P.d.sit)}</div>` : '';
      const skip = `<div class="row l-skiprow"><button class="btn l-navy" data-act="x-pp" data-v="auto">${P.off ? '⏭ 이번 타석 넘기기' : '⏭ 이번 타자 넘기기'}</button>${P.off ? '' : '<button class="btn l-navy" data-act="x-pp" data-v="inn">⏭ 이번 이닝 넘기기</button>'}</div>`;
      const ars = P.off ? null : pp ? Life.pjArs(pp, w.g.id) : ['포심'];
      const body = P.off ? `<div class="l-look small"><span class="muted">노림 구종</span> ${[['', '자동'], ['F', '직구'], ['B', '변화구']].map(([k, t]) => btn('x-pp-lk', 'T:' + k, P.lt === k, t)).join('')}</div>
        <div class="l-look small"><span class="muted">노림 코스</span> ${[['', '자동'], ['in', '몸쪽'], ['out', '바깥쪽'], ['high', '높게'], ['low', '낮게']].map(([k, t]) => btn('x-pp-lk', 'Z:' + k, P.lz === k, t)).join('')}</div>
        <div class="l-acts">${[['power', '장타 노리기', 'go'], ['contact', '컨택 위주', ''], ['wait', '선구 위주', 'l-navy'], ['', '평소대로', '']].map(([k, t, c]) => `<button class="btn ${c}" data-act="x-pp-go" data-v="${k}">${t}</button>`).join('')}</div>
        <div class="tiny muted">노림수를 고르고 작전 버튼을 누르면 다음 공이 온다</div>`
        : `<div class="l-look small"><span class="muted">구종</span> ${[['', '자동']].concat(ars.map(n => [n, n])).map(([k, t]) => btn('x-pp-pit', k, P.pit === k, t)).join('')}</div>
        <div class="l-look small"><span class="muted">코스</span> ${[['', '자유'], ['in', '몸쪽'], ['out', '바깥쪽'], ['high', '높게'], ['low', '낮게']].map(([k, t]) => btn('x-pp-crs', k, P.crs === k, t)).join('')}</div>
        <div class="l-acts"><button class="btn go" data-act="x-pp-go" data-v="S">존 안 승부</button><button class="btn l-navy" data-act="x-pp-go" data-v="B">유인구</button><button class="btn" data-act="x-pp-go" data-v="">평소대로</button></div>
        <div class="tiny muted">구종·코스를 고르고 던질 방식을 누르면 공이 간다</div>`;
      return `<div class="l-ctl l-tacw">${top}<div class="l-ask"><div class="small">${hdr}</div><div class="l-q-big">다음 공은?</div>${body}${skip}</div></div>`;
    }
    if (P.off) return `<div class="x-ppw">${head}<div class="l-q-big">다음 공은?</div>
      <div class="l-look small"><span class="muted">노림 구종</span> ${[['', '자동'], ['F', '직구'], ['B', '변화구']].map(([k, t]) => btn('x-pp-lk', 'T:' + k, P.lt === k, t)).join('')}</div>
      <div class="l-look small"><span class="muted">노림 코스</span> ${[['', '자동'], ['in', '몸쪽'], ['out', '바깥쪽'], ['high', '높게'], ['low', '낮게']].map(([k, t]) => btn('x-pp-lk', 'Z:' + k, P.lz === k, t)).join('')}</div>
      <div class="l-acts">${[['power', '장타 노리기', 'go'], ['contact', '컨택 위주', ''], ['wait', '선구 위주', 'l-navy'], ['', '평소대로', '']].map(([k, t, c]) => `<button class="btn ${c}" data-act="x-pp-go" data-v="${k}">${t}</button>`).join('')}</div>
      <div class="tiny muted">노린 공이 오면 잘 맞고, 노림이 빗나가면 약해진다. 선구 위주는 볼을 더 골라낸다</div>${tail}</div>`;
    const ars = pp ? Life.pjArs(pp, w.g.id) : ['포심'];
    return `<div class="x-ppw">${head}<div class="l-q-big">다음 공은?</div>
      <div class="l-look small"><span class="muted">구종</span> ${[['', '자동']].concat(ars.map(n => [n, n])).map(([k, t]) => btn('x-pp-pit', k, P.pit === k, t)).join('')}</div>
      <div class="l-look small"><span class="muted">코스</span> ${[['', '자유'], ['in', '몸쪽'], ['out', '바깥쪽'], ['high', '높게'], ['low', '낮게']].map(([k, t]) => btn('x-pp-crs', k, P.crs === k, t)).join('')}</div>
      <div class="l-acts"><button class="btn go" data-act="x-pp-go" data-v="S">존 안으로 던지기</button><button class="btn l-navy" data-act="x-pp-go" data-v="B">유인구 던지기</button><button class="btn" data-act="x-pp-go" data-v="">맡기고 던지기</button></div>
      <div class="tiny muted">같은 계열(직구·변화구)을 연달아 던지면 타자가 노린다. 제구가 낮으면 노린 칸에서 빗나간다</div>${tail}</div>`;
  }
  // 73차: 작전 카드 → 교체 뒤 카드로 돌아가기 (교체는 그 자리에서 반영, 같은 타석에 작전을 다시 고른다)
  function cardBack(w, changed) {
    const c = w && w.cardBack; if (!c || w.g.v.done) return false;
    if (c.play) { if (w.g.v.apply) w.g.v.apply(); w.seen = w.cardKey = w.g.v.log.length; closeSheet(); w.cardBack = null; playStart(w, Object.assign({}, c.play, { sit: c.play.sit + (changed ? ' · 교체 완료' : '') })); G().render(); return true; }   // 직접 승부 중 교체: 바뀐 선수로 같은 타석을 다시
    if (w.g.v.apply) w.g.v.apply();
    w.seen = w.cardKey = w.g.v.log.length;   // 교체 기록은 중계에만 · 같은 타석에 카드를 또 띄우지 않는다
    closeSheet(); w.paused = true;
    const d = decisionNow(w) || {};   // 새 투수 기준으로 다시 (같은 경고는 다시 안 뜬다)
    w.card = Object.assign({}, c, { sit: d.sit ? d.sit : c.sit.split(' · ').slice(0, 2).join(' · ') + (changed ? ' · 교체 완료' : ''), trouble: !!d.trouble, lvl: d.lvl || 0 });
    w.cardBack = null; G().render(); return true;
  }
  // ================================================================
  // 온라인모드 — 실제 유저 구단 (서버: supabase-online.sql, 규칙은 modes.js 온라인 부분)
  //   내 컴퓨터(localhost)에서 하면 'pbe' 기록, 실제 사이트는 'live' — 서버에서 서로 섞이지 않는다
  // ================================================================
  const ON = { busy: false, err: false, sent: '', rank: null, finding: false };
  const onEnv = () => G().LOCALHOST ? 'pbe' : 'live';
  const onSrv = () => !!G().LB_ON;
  const saveOn = lg => { if (!G().store.set(MODE.on.key, lg)) X.msg = '저장 공간이 부족해 저장하지 못했다'; };
  function onId() {   // 이 기기의 구단 번호(uid, 순위표에서 내 줄 찾기)와 비밀키(k, 내 구단 줄을 나만 고치게)
    let o = G().store.get('gg_on_id', null);
    if (!o || !o.uid || !o.k) {
      const r = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => '0123456789abcdefghijklmnopqrstuvwxyz'[b % 36]).join('');
      o = { uid: r(16), k: r(32) }; G().store.set('gg_on_id', o);
    }
    return o;
  }
  // 서버 함수 부르기: 로그인했으면 내 계정 토큰을 같이 보낸다 (계정에 묶인 구단은 그 계정 로그인으로만 기록을 받는다)
  const onPost = (fn, body) => authToken().then(t => G().lbFetch('rpc/' + fn, { method: 'POST', body: JSON.stringify(body), headers: t ? { Authorization: 'Bearer ' + t } : {} }));
  // ---------- 로그인 (이메일 인증코드, 2026-12-05 결정) — 온라인 구단(랭킹전·리그전)만 계정에 묶는다. 선수 보관함·저장은 기기에 ----------
  // 2026-12-05: 지금은 기기 등록으로 간다 (구단 번호+비밀키는 기기에). 로그인은 나중에 이 스위치를 켜면 된다 —
  // 처음 로그인할 때 그 기기의 구단을 계정에 묶으니 기존 유저 구단은 그대로 이어진다 (Supabase 메일 템플릿에 {{ .Token }} 넣고 SMTP 연결 필요)
  const AUTH_ON = false;
  const OL_ON = false;   // 2026-12-06: 본서버엔 랭킹전만 올린다 — 온라인 리그전은 회색으로 막아 둠 (true 로 켜면 다시 열림)
  const AUTH = { step: null, email: '', busy: false, err: '', bound: false };
  const authGet = () => G().store.get('gg_auth', null);
  const authOn = () => AUTH_ON && !!authGet();
  const needLogin = () => AUTH_ON && onSrv() && !authOn();
  let authRefreshing = null;
  function authToken() {
    const s = authOn() && authGet(); if (!s || !s.rt) return Promise.resolve(null);
    if (s.exp > Date.now() + 60000) return Promise.resolve(s.at);
    if (!authRefreshing) authRefreshing = G().sbAuth('token?grant_type=refresh_token', { refresh_token: s.rt })
      .then(j => { authSave(j); return j.access_token; })
      .catch(e => { if (e.status === 400 || e.status === 401) { G().store.del('gg_auth'); X.msg = '로그인이 만료됐다. 다시 로그인해 주세요'; } return null; })
      .then(t => { authRefreshing = null; return t; });
    return authRefreshing;
  }
  function authSave(j) {
    const old = authGet() || {};
    G().store.set('gg_auth', { at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, email: (j.user && j.user.email) || old.email, id: (j.user && j.user.id) || old.id });
  }
  const authMsg = e => /rate|after|seconds|too many/i.test(e.message) ? '잠시 뒤에 다시 시도해 주세요 (메일을 너무 자주 보냈다)' : /expired|invalid|token/i.test(e.message) ? '코드가 맞지 않거나 시간이 지났다' : /email/i.test(e.message) ? '이메일 주소를 확인해 주세요' : '로그인 서버에 연결하지 못했다 (' + e.message + ')';
  function authSend() {
    const el = document.getElementById('x-auth-email'), email = ((el && el.value) || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { AUTH.err = '이메일 주소를 확인해 주세요'; G().render(); return; }
    AUTH.busy = true; AUTH.err = ''; AUTH.email = email; G().render();
    G().sbAuth('otp', { email, create_user: true })
      .then(() => { AUTH.step = 'code'; }).catch(e => { AUTH.err = authMsg(e); })
      .then(() => { AUTH.busy = false; G().render(); });
  }
  function authVerify() {
    const el = document.getElementById('x-auth-code'), code = ((el && el.value) || '').replace(/\s/g, '');
    if (!/^\d{6,10}$/.test(code)) { AUTH.err = '메일로 받은 숫자 코드를 넣어 주세요'; G().render(); return; }
    AUTH.busy = true; AUTH.err = ''; G().render();
    G().sbAuth('verify', { type: 'email', email: AUTH.email, token: code })
      .then(j => { authSave(j); AUTH.step = null; return onBind(true); })
      .catch(e => { AUTH.err = authMsg(e); })
      .then(() => { AUTH.busy = false; G().render(); });
  }
  function authOut() {
    G().store.del('gg_auth'); AUTH.bound = false; AUTH.step = null; ON.rank = null; ON.sent = ''; OL.hof = null;
    X.msg = '로그아웃했다. 온라인 구단은 이 기기에 남아 있고, 다시 로그인하면 이어진다';
  }
  // 계정 ↔ 구단 번호 연결: 처음 로그인하면 이 기기의 구단 번호를 계정에 묶고, 이미 묶인 계정이면 그 번호를 받아 온다 (다른 기기에서도 같은 구단)
  function onBind(fresh) {
    if (!onSrv() || !authOn()) return Promise.resolve(false);
    const id = onId();
    return onPost('online_bind', { pu: id.uid, pk: id.k }).then(r => {
      const a = r && r[0]; if (!a || !a.o_uid) return false;
      const moved = a.o_uid !== id.uid;
      G().store.set('gg_on_id', { uid: a.o_uid, k: a.o_k, oln: Math.max(id.oln || 0, +a.lmax || 0) });
      AUTH.bound = true; ON.sent = ''; ON.rank = null;
      const lg = league('on'); if (lg && lg.on) { lg.on.dirty = true; saveOn(lg); }
      const ol = league('ol'); if (ol) { ol.olSig = null; saveOl(ol); }
      if (fresh) X.msg = `✅ 로그인했다 (${authGet().email})${moved ? ' — 계정에 묶인 온라인 구단 번호로 이어서 한다' : ' — 이 기기의 온라인 구단을 계정에 묶었다'}`;
      return onMine().then(() => true);
    }).catch(() => false);
  }
  // 다른 기기에서 쌓은 이번 시즌 랭킹전 점수가 서버에 더 많으면 그걸로 (기기를 바꿔도 점수가 이어지게)
  function onMine() {
    const lg = league('on'); if (!lg || !lg.on || lg.on.ser) return Promise.resolve();
    return onPost('online_mine', { e: onEnv(), s: lg.on.season }).then(r => {
      const m = r && r[0], O = lg.on; if (!m) return;
      if (+m.sw + +m.sl + +m.sd > O.sw + O.sl + O.sd) { Object.assign(O, { pts: +m.pts, sw: +m.sw, sl: +m.sl, sd: +m.sd, gw: +m.gw, gl: +m.gl }); saveOn(lg); X.msg = (X.msg ? X.msg + ' · ' : '') + `이번 시즌 점수 ${O.pts}점을 서버에서 이어받았다`; }
    }).catch(() => { });
  }
  // 온라인 화면 첫머리: 로그인 안 했으면 로그인 화면
  function loginView(title) {
    const A = AUTH, dis = A.busy ? 'disabled' : '';
    const body = A.step === 'code'
      ? `<div class="small"><b>${esc(A.email)}</b>로 보낸 인증코드를 넣어 주세요. <span class="tiny muted">(메일이 안 보이면 스팸함도 확인)</span></div>
        <input id="x-auth-code" class="x-auth-in" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="인증코드 숫자">
        <button class="btn go block" data-act="x-auth-verify" ${dis}>${A.busy ? '확인 중…' : '로그인'}</button>
        <div class="row" style="gap:6px;margin-top:6px"><button class="btn small ghost" data-act="x-auth-back" ${dis}>← 다른 이메일</button><button class="btn small ghost" data-act="x-auth-send" ${dis}>코드 다시 받기</button></div>`
      : `<div class="small">온라인 구단(리그전·랭킹전)은 계정에 묶인다. 이메일로 받은 인증코드로 로그인한다 — 비밀번호는 없다.</div>
        <input id="x-auth-email" class="x-auth-in" type="email" autocomplete="email" placeholder="이메일 주소" value="${esc(A.email)}">
        <button class="btn go block" data-act="x-auth-send" ${dis}>${A.busy ? '보내는 중…' : '📧 인증코드 받기'}</button>`;
    return `${topbar(title, '')}${msgBox()}<div class="panel x-auth"><h3>🔐 로그인</h3>${body}${A.err ? `<div class="x-err small" style="margin-top:8px">${esc(A.err)}</div>` : ''}
      <div class="tiny muted" style="margin-top:10px">기기를 바꿔도 로그인하면 같은 온라인 구단 번호로 랭킹·명예의 전당 기록이 이어진다. 선수 보관함과 구단 저장은 지금처럼 이 기기에 남는다. 이메일은 로그인에만 쓴다.</div></div>`;
  }
  // 내 구단 줄 올리기 (점수·성적·라인업 사진). row를 주면 그 줄 (날짜가 바뀌기 전 마지막 기록)
  // 구단 수정 (랭킹전): 이름 · 엠블럼(로고) · 색 · 유니폼. 초기화는 맨 아래에 작게
  const EMB_MORE = ['🐺', '🦊', '🐲', '🐂', '🐎', '🦉', '🐬', '🌟', '👑', '💎', '🌙', '☀️', '🍀', '🏔️', '🚀', '🎯'];
  function clubSheet() {
    const lg = league(); if (!lg) return;
    if (X.mode === 'on' && window.Make) return sheet(`<h3>✏️ 구단 수정</h3><button class="btn block" data-act="x-mkclub" data-v="0">이름 · 이모지 · 연고지</button><button class="btn block" data-act="x-mkclub" data-v="1" style="margin-top:8px">팀 색 · 유니폼</button><button class="btn small block" data-act="x-close-btn" style="margin-top:14px">닫기</button>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn small ghost" data-act="x-lg-reset">🔄 구단 초기화 (처음부터)</button></div>`);
    const c = lg.club, U = c.uni || {}, team = GAME_DATA.teams.find(t => t.id === lg.my) || {};
    sheet(`<h3>✏️ 구단 수정</h3><div class="tiny muted" style="margin-bottom:10px">바꾼 이름·로고는 다른 유저가 만나는 내 구단에도 바로 보인다 (라인업 확정 횟수는 쓰지 않는다)</div>
      <div class="panel"><h3>구단 이름</h3><div class="row" style="gap:6px"><input id="x-club-rename" class="x-input" style="flex:1" maxlength="12" value="${esc(c.name)}" placeholder="구단 이름 (12자까지)"><button class="btn small red" data-act="x-club-name">저장</button></div></div>
      <div class="panel"><h3>로고</h3><div class="x-emb">${EMBLEMS.concat(EMB_MORE).map(e => `<button class="${c.emblem === e ? 'on' : ''}" data-act="x-club-set" data-k="emblem" data-v="${e}">${e}</button>`).join('')}</div>
        <div class="row" style="gap:6px;margin-top:8px"><input id="x-club-emb" class="x-input" style="flex:1" maxlength="4" placeholder="원하는 이모지 직접 입력"><button class="btn small" data-act="x-club-emb">적용</button></div></div>
      <div class="panel"><h3>👕 유니폼</h3><div class="small muted">관전 경기장에서 우리 선수들이 입는다 — 홈 경기와 원정 경기 유니폼을 따로 고른다</div>${uniPicker(U, c.color, "x-club-uni")}</div>
      <button class="btn small block" data-act="x-close-btn" style="margin-top:4px">닫기</button>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn small ghost" data-act="x-lg-reset">🔄 구단 초기화 (처음부터)</button></div>`);
  }
  // 만들기 화면에서 바꾼 구단 정보와 유니폼 (make.js)
  function clubSet(o) { X.mode = 'on'; const lg = league(); if (!lg) return; Object.assign(lg.club, { name: o.name, emblem: o.emblem, region: o.region, color: o.color, park: o.park }); if (o.kit) lg.club.uni = Object.assign({}, UNI_DEF, lg.club.uni, { kit: o.kit }); clubChanged(lg); closeSheet(); G().render(); }
  const clubMake = o => { X.mode = 'on'; X.create = { slot: 'NC', fresh: 1, name: o.name, emblem: o.emblem, color: o.color, region: o.region, park: o.park, uni: o.kit ? { kit: o.kit } : {} }; };   // slot: 저장 틀에만 쓰는 자리. 선수는 모두 새로 만든다
  function clubChanged(lg) {
    { const t = lg.teams.find(x => x.id === lg.my); if (t) { t.name = lg.club.name; t.color = lg.club.color; } }   // 관전·순위표 등 팀 줄도 같은 이름·색
    palCache.clear(); saveLeague();
    if (X.mode === 'on' && lg.on) { lg.on.dirty = true; onSync(lg).then(ok => { if (ok) { onRankLoad(lg, true); onRerender(); } }); }   // 서버 구단 사진(이름·로고·색)도 새로 · 2026-12-07: 저장되면 순위표도 바로 새로
    G().render(); clubSheet();
  }
  const ON_WAIT = 30000;   // 올리기에 실패하면 30초 뒤에 다시 (예전에는 실패 → 다시 그리기 → 바로 재시도가 끝없이 돌았다)
  function onSync(lg, row) {
    if (!onSrv() || !lg || !lg.on) return Promise.resolve(false);
    row = row || M.onRow(lg);
    const sig = JSON.stringify(row);
    if (!row.force && sig === ON.sent) { if (row.season === lg.on.season && lg.on.dirty) { lg.on.dirty = false; saveOn(lg); } return Promise.resolve(false); }   // 이미 올린 내용 그대로면 다시 올릴 것이 없다
    const id = onId(); ON.busy = true;
    return onPost('online_save', { d: Object.assign({ env: onEnv(), uid: id.uid, k: id.k }, row) })
      .then(() => { ON.sent = sig; ON.err = false; ON.failAt = 0; if (row.season === lg.on.season) { lg.on.dirty = false; saveOn(lg); } return true; })
      .catch(() => { ON.err = true; ON.failAt = Date.now(); clearTimeout(ON.retry); ON.retry = setTimeout(onRerender, ON_WAIT + 500); return false; })
      .then(ok => { ON.busy = false; return ok; });
  }
  function onRerender() { if (G().App.view === 'x-online' && !X.watch && !G().$modal.innerHTML) G().render(); }
  function onRankLoad(lg, force) {
    if (!onSrv() || !lg || !lg.on) return;
    const s = X.onRankS || lg.on.season, R = ON.rank;
    if (!force && R && R.s === s && (R.loading || Date.now() - R.at < 60000)) return;
    ON.rank = { s, list: R && R.s === s ? R.list : null, loading: true, at: Date.now() };
    onPost('online_top', { e: onEnv(), s, n: 20, u: onId().uid })   // 2026-12-07: 팀 랭킹 TOP 20 (+ 내 순위)
      .then(list => {
        ON.rank = { s, list: list || [], at: Date.now() };
        const me = (list || []).find(x => x.me);
        if (me && s === lg.on.season && (lg.on.rank !== +me.rk || lg.on.total !== +me.total)) { lg.on.rank = +me.rk; lg.on.total = +me.total; saveOn(lg); }
        onRerender();
      })
      .catch(() => { ON.rank = { s, err: true, at: Date.now() }; onRerender(); });
  }
  // 화면을 그린 뒤: 아직 안 올린 기록이 있으면 올리고 순위를 다시 받는다
  // 로그인했는데 이 기기에서 아직 계정 연결 확인을 안 했으면 먼저 (실패하면 1분 뒤 다시)
  function bindCheck() {
    if (!onSrv() || !authOn() || AUTH.bound || AUTH.binding || Date.now() - (AUTH.bindAt || 0) < 60000) return !AUTH.binding && (AUTH.bound || !authOn());
    AUTH.binding = true; AUTH.bindAt = Date.now();
    onBind().then(ok => { AUTH.binding = false; if (ok) onRerenderAny(); });
    return false;
  }
  function onAfter() {
    const lg = league('on'); if (!lg || !lg.on || !onSrv() || ON.busy || !bindCheck()) return;
    if (lg.on.dirty && !lg.on.ser && Date.now() - (ON.failAt || 0) >= ON_WAIT) onSync(lg).then(ok => { if (ok) onRankLoad(lg, true); else onRerender(); });
    else if (!ON.rank || ON.rank.s !== (X.onRankS || lg.on.season) || (X.tab === 'rank' && Date.now() - ON.rank.at > 60000)) onRankLoad(lg);
    else if (X.tab === 'rank' && (X.onRankK || 'team') !== 'team') onPRankLoad(lg);
  }
  // 날이 바뀌면 무료 갱신이 다시 생기고, 시즌(5일)이 바뀌면 새 시즌 (지난 시즌 마지막 기록이 안 올라갔으면 먼저 올린다)
  const seasonTxt = s => { const n = M.onSeasonName(s); return `${n}${n === "프리시즌" ? "" : " 시즌"} · ${dkTxt(s)}~${dkTxt(M.onSeasonLast(s))}`; };   // "12-1 시즌 · 12월 7일~12월 11일"
  const daysLeft = s => Math.round((Date.parse(M.onSeasonLast(s) + 'T00:00:00Z') - Date.parse(M.onDayKey() + 'T00:00:00Z')) / 864e5);
  function onRollUI(lg) {
    if (lg.on && !lg.on.ser && (lg.on.retPend || []).length) {   // 시리즈 뒤 나이로 은퇴한 카드 (하루 쉰다)
      const vv = vault(), g = M.onRetire(lg, vv);
      if (g.length) { saveVault(vv); saveOn(lg); X.msg = `👋 은퇴: ${g.map(e => `${e.name}(${e.age}세)`).join(', ')} — 하루 쉬고 다시 넣을 수 있다. 빈자리는 자동으로 채웠다`; }
    }
    const key = M.onDayKey(); if (!lg.on || lg.on.ser || (lg.on.day || lg.on.season) === key) return;
    const newSeason = lg.on.season !== M.onSeasonKey(key);
    const pend = newSeason && lg.on.dirty && onSrv() ? Object.assign(M.onRow(lg), { force: true }) : null;
    const vv = vault(), r = M.onRoll(lg, vv, key);
    if (!r) return;
    if (r.daily) { X.msg = `🌅 새 날 — 무료 갱신 ${M.MB.online.free}번이 다시 생겼다 (시즌은 ${dkTxt(M.onSeasonLast(lg.on.season))}까지)`; saveOn(lg); return; }
    if (pend) onSync(lg, pend);
    X.msg = `🌅 새 랭킹전 시즌 — ${seasonTxt(lg.on.season)} — 점수는 ${M.MB.online.pts0}점부터 다시.${r.played ? ` 선수 능력치는 그대로 전성기${r.gone.length ? ` · 👋 은퇴: ${r.gone.map(g => `${g.name}(${g.age}세)`).join(', ')}` : ''}` : ''}`;
    if (r.played) saveVault(vv);
    ON.rank = null; X.onRankS = null; saveOn(lg);
  }
  function onFind() {
    const lg = league('on'); if (!lg || !lg.on || ON.finding || !M.onCanStart(lg) || lineupErrs(lg).length) return;
    const O = lg.on, id = onId();
    const bot = () => M.onBot(lg, `${O.sw + O.sl + O.sd}|${O.paid}|${Date.now() % 997}`);
    ON.finding = true; G().render();
    const p = !onSrv() ? Promise.resolve(bot()) : onSync(lg)
      .then(() => onPost('online_match', { e: onEnv(), u: id.uid, s: O.season, p: O.pts, ex: (O.recent || []).filter(u => !/^bot:/.test(u)) }))
      .then(r => { ON.err = false; const c = r && r[0], snap = c && M.onClean(c.snap); return snap ? { uid: c.uid, pts: +c.pts || 0, snap } : bot(); })
      .catch(() => { ON.err = true; return bot(); });
    p.then(opp => { ON.finding = false; if (!lg.on.ser) M.onStart(lg, opp); saveOn(lg); onRerender(); });
  }
  const dkTxt = s => `${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일`;   // '2026-12-05' → '12월 5일'
  const sgn = d => d > 0 ? '+' + d : d < 0 ? '−' + -d : '±0';
  function oppCard(c, ovr, pts, bot, btn) {
    return `<div class="x-on-opp" style="--team:${esc(c.color)}"><span class="x-emb-big">${esc(c.emblem || '⚾')}</span><div style="flex:1;min-width:0"><b>${esc(c.name)}</b><div class="tiny">${bot ? '연습 상대 (AI)' : '유저 구단'} · 팀 OVR ${ovr}</div></div>${btn || ''}<div class="x-club-rec"><b class="num">${pts}</b><span class="tiny">점</span></div></div>`;
  }
  function onBoxSheet(lg, id) {
    const b = lg.cur.myBox[id]; if (!b) return;
    boxSheet(b, t => t === M.OPP ? (b.opp ? b.opp.name : lgTeamName(lg, t)) : lgTeamName(lg, t), pid => (b.nm && b.nm[pid]) || lgName(lg, pid), '온라인 시리즈');
  }
  function onOppSheet() {
    const lg = league('on'), Z = lg && lg.on.ser; if (!Z) return; const s = lg.on.season;
    snapSheet(Z.snap, Z.bot ? '연습 상대 (AI)' : '이 유저가 마지막으로 올린 라인업', { s, bot: Z.bot, wait: !Z.bot && onSrv() });
    if (Z.bot || !onSrv()) return; const C = X.cv;   // 2026-12-24: 시즌 기록은 서버에서 따로 받는다
    onPost('online_csnap', { e: onEnv(), s, r: null, u: Z.uid }).then(rows => { C.ps = rows && rows[0] ? rows[0].ps : []; }).catch(() => { C.err = true; }).then(() => { C.wait = false; if (X.cv === C && G().$modal.querySelector('.x-cv')) cvDraw(true); });
  }
  // 2026-12-16: 상대 라인업 보기 (지금 시리즈 · 랭킹 · 내 전적). snap = 서버 라인업 사진 { club, lu, P, ovr }
  // 2026-12-24 (사용자 요청): 구단 창 = 라인업 · 선수단 두 탭, 이름을 누르면 능력치와 그 시즌 기록 (인생모드·리그모드와 같은 칸)
  //   o: { s 시즌, ps 서버 선수 기록, bot 연습 상대, wait 기록 받는 중, err }
  function snapSheet(snap, sub, o) { X.cv = Object.assign({ snap, sub, tab: 'lu' }, o); cvDraw(); }

  const cvPit = p => p.role === 'P' || /^(SP|RP|CL)$/.test(p.pos);
  // 선수 목록: 등록한 라인업의 선수 + 그 시즌에 뛴 선수 { id: { n, pos, r(능력치, 없을 수 있다), st(기록, 없을 수 있다) } }. 남이 올린 값이라 숫자로 바꿔 쓴다
  function cvPlayers(C) {
    const out = {}, num = v => Math.max(0, Math.floor(+v) || 0), P = C.snap.P || {};
    for (const id in P) { const q = P[id], r = {}; if (!q || !q.r) continue; for (const k in q.r) r[k] = +q.r[k] || 20; out[id] = { n: String(q.n || '선수'), pos: String(q.pos || 'DH'), role: q.role, b: q.b, t: q.t, r }; }
    for (const x of Array.isArray(C.ps) ? C.ps.slice(0, 40) : []) {
      if (!x || typeof x !== 'object' || !x.id) continue; const st = M._t.emptyStat(), id = String(x.id), take = (K, a, z) => { if (Array.isArray(a)) K.forEach((k, i) => { z[k] = i >= a.length && /^(CG|SHO)$/.test(k) ? '-' : num(a[i]); }); };   // 완투·완봉은 빌드 124부터 올린다
      take(M.PS_B, x.b, st.b); take(M.PS_P, x.p, st.p); if (Array.isArray(x.f)) st.f = [0, 1, 2, 3, 4, 5].map(i => num(x.f[i]));
      if (!out[id]) out[id] = { n: String(x.n || '선수').slice(0, 12), pos: String(x.pos || ''), gone: true }; out[id].st = st;
    }
    return out;
  }
  const cvOvr = p => p.r ? M.dispOvr(p.r, p.pos) : null, cvNm = (id, p) => `<span class="l-pn" data-act="x-cv-p" data-v="${esc(id)}">${esc(p.n)}</span>`;
  const cvNote = C => C.bot ? '연습 상대는 시즌 기록이 없다.' : C.wait ? '기록 불러오는 중…' : C.err || !Array.isArray(C.ps) ? '시즌 기록을 불러오지 못했다. 잠시 뒤 다시 열어 보자.' : '';
  function cvDraw(keep) {
    const C = X.cv; if (!C) return; if (C.pl) return cvPlayer(C.pl); const old = keep && G().$modal.querySelector('.sheet'), y = old ? old.scrollTop : C.y || 0; C.y = 0;
    const c = C.snap.club || {}, A = cvPlayers(C);
    sheet(`<div class="x-cv"><h3>${esc(c.emblem || '⚾')} ${esc(c.name || '상대 구단')}</h3><div class="tiny muted" style="margin-bottom:8px">${esc(C.sub)}${C.snap.ovr ? ` · 팀 OVR ${C.snap.ovr}` : ''}</div>
      <div class="x-seg" style="margin-bottom:8px">${[['lu', '라인업'], ['ro', '선수단']].map(([k, t]) => `<button class="${C.tab === k ? 'on' : ''}" data-act="x-cv-t" data-v="${k}">${t}</button>`).join('')}</div>
      ${C.tab === 'ro' ? cvRoster(C, A) : cvLineup(C, A)}
      <button class="btn small block" data-act="x-close-btn" style="margin-top:12px">닫기</button></div>`);
    const s = G().$modal.querySelector('.sheet'); if (s) s.scrollTop = y;
  }
  function cvLineup(C, A) {
    const L = C.snap.lu || {}, f = a => (a || []).filter(Boolean), col = (C.snap.club || {}).color, map = {};
    const it = id => A[id] ? { id, name: A[id].n, ovr: cvOvr(A[id]), av: M._t.hash(id) % 99991 + 1, color: col } : null;
    for (const b of L.bat || []) map[b.slot] = [M.POS_KO[b.slot] || b.slot, b.id]; map.SP = ['1선발', f(L.sp)[0]]; map.CL = ['마무리', L.CL];
    const was = X.faGet, field = fieldHTML(k => ({ attrs: '', info: '', label: (map[k] || [k])[0], item: map[k] ? it(map[k][1]) : null, empty: '-' }), []); X.faGet = was;   // 뒤에 깔린 내 라인업 화면의 칸 정보는 그대로 둔다
    const fld = field.replace(/data-act="x-fa" data-v="([^"]*)"/g, (a, k) => map[k] && A[map[k][1]] ? `data-act="x-cv-p" data-v="${esc(map[k][1])}"` : 'data-noop="1"');
    const row = (lab, id) => { const p = A[id]; return `<div class="l-lurow"><span class="l-lul">${esc(lab)}</span>${p ? `<b>${cvNm(id, p)}</b> <span class="tiny muted">OVR ${cvOvr(p)}</span>${p.st ? `<div class="tiny muted">${window.Life.LG.luLine(p.st, cvPit(p)) || '이번 시즌 기록 없음'}</div>` : ''}` : '<span class="muted">-</span>'}</div>`; };
    const pen = [].concat(L.CL ? [['마무리', L.CL]] : [], L.CL2 ? [['마무리', L.CL2]] : [], f(L.SU).map(id => ['셋업', id]), f(L.MR).map(id => ['중계', id]), f(L.LR).map(id => ['롱릴리프', id]));
    return `${fld}<div class="l-lutxt"><h4>타순</h4>${(L.bat || []).map((b, i) => row(`${i + 1}번 ${M.POS_KO[b.slot] || b.slot}`, b.id)).join('')}<h4>선발 로테이션</h4>${f(L.sp).map((id, i) => row(`${i + 1}선발`, id)).join('')}${pen.length ? `<h4>불펜</h4>${pen.map(x => row(x[0], x[1])).join('')}` : ''}${f(L.BN).length ? `<h4>벤치</h4>${f(L.BN).map(id => row(A[id] ? M.POS_KO[A[id].pos] || A[id].pos : '벤치', id)).join('')}` : ''}</div>`;
  }
  function cvRoster(C, A) {
    const L = Object.keys(A).map(id => { const p = A[id], pit = cvPit(p), s = p.st, ov = cvOvr(p); return { g: pit ? 0 : p.pos === 'C' ? 1 : /^(LF|CF|RF|OF)$/.test(p.pos) ? 3 : 2, w: s ? pit ? s.p.outs : s.b.PA : 0, ov: ov || 0,
      h: `<div class="l-lurow"><span class="l-lul">${esc(M.POS_KO[p.pos] || p.pos)}</span><b>${cvNm(id, p)}</b> <span class="tiny muted">${ov == null ? '지금 라인업에는 없음' : `OVR ${ov}`}</span><div class="tiny muted">${s && window.Life.LG.luLine(s, pit) || (Array.isArray(C.ps) ? '이번 시즌 기록 없음' : '')}</div></div>` }; });
    const note = cvNote(C);
    return `<div class="tiny muted">${note || `${esc(cvSn(C))} 성적 · 이 구단이 직접 치른 시리즈의 기록만 쌓인다`}</div><div class="l-lutxt">${['투수', '포수', '내야수·지명타자', '외야수'].map((n, g) => { const Q = L.filter(x => x.g === g).sort((a, b) => b.w - a.w || b.ov - a.ov); return Q.length ? `<h4>${n} (${Q.length})</h4>${Q.map(x => x.h).join('')}` : ''; }).join('')}</div>`;
  }
  const cvSn = C => { const n = C.s ? M.onSeasonName(C.s) : ''; return !n || n === '프리시즌' ? n || '이번 시즌' : `${n}시즌`; };
  function cvPlayer(id) {
    const C = X.cv, p = C && cvPlayers(C)[id]; if (!p) return; const G9 = window.Life.LG, c = C.snap.club || {}, pit = cvPit(p), tw = p.role === 'TW' || p.pos === 'TW', ov = cvOvr(p), s = p.st, sn = cvSn(C), dv = v => G9.dispV(v);
    if (!C.pl) { const o = G().$modal.querySelector('.sheet'); C.y = o ? o.scrollTop : 0; } C.pl = id;
    const bars = K => K.map(k => `<div class="row l-stat"><span style="width:58px">${G9.KO[k]}</span><div class="l-bar"><i style="width:${Math.min(100, dv(p.r[k]))}%"></i></div><b class="num" style="width:30px;text-align:right">${dv(p.r[k])}</b></div>`).join('');
    const hasP = s && s.p.outs > 0, hasB = s && s.b.PA > 0;
    const tbl = q => G9.phTable({}, [{ y: sn, t: c.name || '', s: G9.phFlat(s, q) }], q, null, true).replace(/<th>연도<\/th>/g, '<th>시즌</th>');   // 리그 전체 기록이 필요한 수치(wRC+ · OPS+ · WAR 등)는 뺀다
    const rec = hasP || hasB ? `${G9.lgDetail({ year: sn, noLg: true, cur: { stats: { [id]: s } } }, id, pit)}<h4>시즌 성적</h4>${(pit ? [[hasP, true], [hasB, false]] : [[hasB, false], [hasP, true]]).filter(x => x[0]).map(x => tbl(x[1])).join('')}` : `<h4>${esc(sn)} 기록</h4><div class="small muted">${cvNote(C) || '이번 시즌 기록이 아직 없다.'}</div>`;
    sheet(`<div class="x-cv l-sheet l-psheet" style="max-height:none;overflow:visible"><div class="row" style="gap:10px;align-items:center"><canvas class="x-av" width="16" height="16" data-av="${M._t.hash(id) % 99991 + 1}" data-color="${esc(c.color || '#3d4a5c')}" style="width:52px;height:52px"></canvas><div style="flex:1"><b style="font-size:18px">${esc(p.n)}</b><div class="small muted">${esc(c.name || '')} · ${esc(M.POS_KO[p.pos] || p.pos)}${p.t ? ` · ${p.t === 'L' ? '좌투' : '우투'}${{ L: '좌타', S: '양타' }[p.b] || '우타'}` : ''}</div></div>${ov != null ? `<div style="text-align:center"><div class="tiny muted">OVR</div><b class="num" style="font-size:26px">${ov}</b></div>` : ''}</div>
      ${p.r ? `<div class="st-row"><span>현재 능력 ${G9.starH(G9.starN(ov))}</span></div><h4>능력치</h4>${tw ? bars(G9.BAT) + bars(G9.PIT) : bars(pit ? G9.PIT : G9.BAT)}` : '<div class="small muted" style="margin-top:8px">지금 등록한 라인업에 없는 선수라 능력치는 볼 수 없다.</div>'}
      ${rec}<button class="btn block" data-act="x-cv-b" style="margin-top:12px">‹ 돌아가기</button></div>`);
  }
  // 랭킹(순위 r) 또는 내가 상대한 유저 구단(u)의 라인업을 서버에서 받아 보여 준다
  function onLuFetch(s, r, u, me) {
    if (!onSrv()) return;
    sheet('<div class="small muted">라인업 불러오는 중…</div>');
    onPost('online_csnap', { e: onEnv(), s, r: r ? +r : null, u: u || null }).then(rows => {
      const x = rows && rows[0];
      if (!x || !x.snap || !x.snap.P) { sheet('<div class="small muted">이 구단의 라인업을 찾지 못했다.</div><button class="btn small block" data-act="x-close-btn" style="margin-top:12px">닫기</button>'); return; }
      const lg = me && league('on'), mine = lg && lg.on && lg.on.season === s ? M.onPStats(lg) : null;   // 내 구단은 이 기기의 최신 기록으로
      const snap = Object.assign({}, x.snap, { club: { name: x.name, emblem: x.emblem, color: x.color }, ovr: x.ovr });
      snapSheet(snap, `${r ? `${r}위 · ` : ''}${x.pts}점${x.cur ? '' : ' · 지금 올라가 있는 라인업'}`, { s, ps: mine || x.ps });
    }).catch(() => sheet('<div class="small muted">라인업을 불러오지 못했다. 잠시 뒤 다시 눌러 보자.</div><button class="btn small block" data-act="x-close-btn" style="margin-top:12px">닫기</button>'));
  }
  function viewOnline() {
    X.mode = 'on'; const lg = league();
    if (!lg) return viewLeagueCreate();
    if (!lg.on) { M.onInit(lg, M.onDayKey()); saveOn(lg); }
    if (!lg.regLu) { lg.reg = { day: M.onDayKey(), n: 0, first: true }; M.regSet(lg, lg.reg.day, true); saveOn(lg); }   // 예전 구단: 지금 라인업을 등록한 걸로 (첫 등록은 무료)
    if (lg.on && !lg.on.noAge2) { const n = M.onNoAge(lg, vault()); saveOn(lg); if (n) X.msg = '랭킹전 선수가 모두 전성기 능력치로 돌아왔다'; }   // 2026-12-15 고침: 나이 없애기를 놓친 구단
    onRollUI(lg);
    M.signCards(lg, vault());
    const O = lg.on;
    if (!['bat', 'lineup', 'cards', 'rank', 'hist'].includes(X.tab)) X.tab = 'bat';
    const chip = !onSrv() ? '<span class="chip">서버 없음</span>' : ON.err ? '<span class="chip red">서버 연결 실패</span>' : `<span class="chip">${onEnv() === 'pbe' ? '🧪 PBE 서버' : '🌐 온라인'}</span>`;
    return `${topbar('온라인 랭킹전')}${msgBox()}
      <div class="row" style="justify-content:space-between;align-items:center;margin:0 0 6px">${chip}<button class="btn small" data-act="x-club-open">✏️ 구단 수정</button></div>
      <div class="panel x-club" style="--team:${esc(lg.club.color)}"><span class="x-emb-big">${esc(lg.club.emblem)}</span><div style="flex:1"><b>${esc(lg.club.name)}</b>${lg.club.region ? ` <span class="tiny">${esc(lg.club.region)}</span>` : ''}<div class="tiny">${seasonTxt(O.season)} (${daysLeft(O.season) ? `${daysLeft(O.season)}일 남음` : '오늘 마감'}) · 시리즈 ${O.sw}승 ${O.sl}패${O.sd ? ` ${O.sd}무` : ''}</div></div>
        <button class="btn small ghost x-club-uni" data-act="x-uni-open" title="유니폼">${uniSw(lg.club.uni, "home", lg.club.color)}${uniSw(lg.club.uni, "away", lg.club.color)}</button><div class="x-club-rec"><b class="num">${O.pts}점</b><span class="tiny">${O.rank ? `${O.rank}위${O.total ? ` / ${O.total}구단` : ''}` : '순위 없음'}</span></div></div>
      ${tabs('tab', [['bat', '대전'], ['lineup', '라인업'], ['cards', '내 선수'], ['rank', '랭킹'], ['hist', '내 전적']])}
      ${X.tab === 'bat' ? onBattle(lg) : X.tab === 'lineup' ? lgLineupTab(lg) : X.tab === 'cards' ? lgCards(lg) : X.tab === 'rank' ? onRankTab(lg) : onMyGames(lg)}`;
  }
  // 랭킹전 시리즈 기록: 시리즈마다 한 줄 + 경기별 결과 (박스스코어가 남아 있으면 누르면 열림)
  function onGs(lg, e) {
    if (e.gs && e.gs.length) return e.gs;
    return (e.ids || []).map(id => { const b = lg.cur.myBox[id]; if (!b) return null; const h = b.h === lg.my; return { r: b.win == null ? 0 : b.win === lg.my ? 1 : -1, my: h ? b.sc[1] : b.sc[0], op: h ? b.sc[0] : b.sc[1], h: h ? 1 : 0, id }; }).filter(Boolean);   // 예전 기록: 남은 박스스코어로
  }
  function onLogHTML(lg, log, live) {
    return log.slice().reverse().map(e => {
      const gs = live ? onGs(lg, e) : (e.gs || []);
      const chips = gs.map((g, i) => {
        const cls = `x-on-gc ${g.r > 0 ? 'w' : g.r < 0 ? 'l' : ''}`, txt = `<span class="tiny">${i + 1}차전 ${g.h ? '홈' : '원정'}</span> <b>${g.r > 0 ? '승' : g.r < 0 ? '패' : '무'}</b> <span class="num">${g.my}:${g.op}</span>`;
        return live && g.id && lg.cur.myBox[g.id] ? `<button class="${cls}" data-act="x-on-box" data-v="${esc(g.id)}">${txt}</button>` : `<span class="${cls}">${txt}</span>`;
      }).join('');
      return `<div class="x-on-ser"><div class="x-on-log ${e.w > e.l ? 'w' : e.w < e.l ? 'l' : ''}"><span>${esc(e.emblem || '⚾')} ${esc(e.name)} <span class="tiny muted">OVR ${e.ovr}</span></span><b class="num">${e.w}:${e.l}${e.t ? ':' + e.t : ''}</b><span class="num x-on-d">${sgn(e.d)}</span></div>${chips ? `<div class="x-on-gcs">${chips}</div>` : ''}</div>`;
    }).join('');
  }
  // 시리즈 결과 이름: 3-0 스윕 · 2승 위닝시리즈 · 1승2패 루징시리즈 · 0-3 역스윕 (2026-12-10: 패승승을 역스윕이라 부르던 것 바로잡음) · 같으면 무승부
  function serTag(e, gs) {
    const w = e.w, l = e.l;
    if (w === l) return { t: '무승부 시리즈', c: '' };
    if (w > l) return w === 3 ? { t: '🧹 스윕', c: 'w' } : { t: '위닝시리즈', c: 'w' };
    return l === 3 ? { t: '역스윕', c: 'l' } : { t: '루징시리즈', c: 'l' };
  }
  const serWhere = (e, gs) => { const h = e.home != null ? (e.home ? 1 : 0) : gs.length && gs.every(g => g.h === gs[0].h) ? gs[0].h : null; return h == null ? '홈·원정' : h ? '홈 3연전' : '원정 3연전'; };
  const gcHTML = (lg, gs) => gs.map((g, i) => {
    const cls = `x-on-gc ${g.r > 0 ? 'w' : g.r < 0 ? 'l' : ''}`, txt = `<span class="tiny">${i + 1}차전 ${g.h ? '홈' : '원정'}</span> <b>${g.r > 0 ? '승' : g.r < 0 ? '패' : '무'}</b> <span class="num">${g.my}:${g.op}</span>${g.id && lg.cur.myBox[g.id] ? ' <span class="tiny muted">박스 ›</span>' : ''}`;
    return g.id && lg.cur.myBox[g.id] ? `<button class="${cls}" data-act="x-on-box" data-v="${esc(g.id)}">${txt}</button>` : `<span class="${cls}">${txt}</span>`;
  }).join('');
  function onBattle(lg) {
    const O = lg.on, U = M.MB.online, Z = O.ser, errs = lineupErrs(lg), dis = errs.length ? 'disabled' : '', free = M.onFreeLeft(lg);
    const stat = `<div class="panel x-on-meta"><div><span class="tiny muted">오늘 갱신</span><b class="num">${free}/${U.free}</b></div><div><span class="tiny muted">시리즈</span><b class="num">${O.sw}-${O.sl}${O.sd ? '-' + O.sd : ''}</b></div><div><span class="tiny muted">경기</span><b class="num">${O.gw}-${O.gl}${O.gt ? '-' + O.gt : ''}</b></div></div>`;
    if (Z) {
      const zh = Z.home == null ? null : !!Z.home, whereOf = i => zh == null ? (i === 1 ? '원정' : '홈') : zh ? '홈' : '원정';
      const c = Z.snap.club, cells = [0, 1, 2].map(i => {
        const r = Z.res[i], id = Z.ids[i], b = id && lg.cur.myBox[id];
        if (!b) return `<div class="x-on-g ${i === Z.gi ? 'next' : ''}"><span class="tiny">${i + 1}차전</span><b>${i === Z.gi ? '다음' : '-'}</b><span class="tiny muted">${whereOf(i)}</span></div>`;
        const home = b.h === lg.my, sc = home ? `${b.sc[1]}:${b.sc[0]}` : `${b.sc[0]}:${b.sc[1]}`;
        return `<button class="x-on-g ${r > 0 ? 'w' : r < 0 ? 'l' : ''}" data-act="x-on-box" data-v="${esc(id)}"><span class="tiny">${i + 1}차전 ${home ? '홈' : '원정'}</span><b>${r > 0 ? '승' : r < 0 ? '패' : '무'}</b><span class="tiny num">${sc}</span></button>`;
      }).join('');
      return `${stat}${regBar(lg)}<div class="panel"><div class="tiny muted" style="margin-bottom:6px">${zh == null ? '3연전' : zh ? '🏠 홈 3연전' : '🚌 원정 3연전'} 진행 중 — 끝나면 점수가 바뀐다</div>${oppCard(c, Z.snap.ovr, Z.pts, Z.bot, '<button class="btn small ghost" data-act="x-on-opp" style="margin-right:8px">라인업</button>')}
        <div class="x-on-games">${cells}</div>
        ${rkBar(lg, dis, Z.gi + 1, whereOf(Z.gi))}
        <div class="tiny muted" style="margin-top:6px">점수가 지나가다가 승부처에서 멈추면 작전을 지시한다. 하이라이트 횟수와 속도는 ▾에서 바꾼다</div>${errs.length ? fixBox(errs) : ''}</div>`;
    }
    const e = O.last, egs = e ? onGs(lg, e) : [], tag = e ? serTag(e, egs) : null;
    const res = e ? `<div class="panel reveal x-on-res ${tag.c}"><div class="row" style="justify-content:space-between;align-items:center"><span class="tiny muted">시리즈 결과 · ${serWhere(e, egs)}</span><b class="x-ser-tag ${tag.c}">${tag.t}</b></div>
        <div class="x-ps-score"><span>${esc(lg.club.name)}</span><b class="num">${e.w} : ${e.l}${e.t ? ' : ' + e.t : ''}</b><span>${esc(e.name)}</span></div>
        <div class="small">점수 <b>${sgn(e.d)}</b> → <b>${e.pts}점</b></div>
        ${egs.length ? `<div class="x-on-gcs" style="margin-top:8px">${gcHTML(lg, egs)}</div>` : ''}</div>` : '';
    const can = M.onCanStart(lg);
    const btn = ON.finding ? '<button class="btn go block x-on-find" disabled>🔎 상대 찾는 중…</button>'
      : `<button class="btn go block x-on-find" data-act="x-on-find" ${can && !errs.length ? '' : 'disabled'}>🔄 갱신 — 새 상대와 시리즈 진행</button>`;
    const note = !can ? `<div class="tiny muted" style="margin-top:6px">오늘 갱신 ${U.free}번을 다 썼다. 한국 시간 자정이 지나면 다시 ${U.free}번.</div>`
      : `<div class="tiny muted" style="margin-top:6px">점수가 비슷한 유저 구단과 3연전 — 홈 3연전과 원정 3연전을 번갈아 한다. 시리즈 승 +${U.win} (스윕 +${U.win + U.sweep}) · 패 ${U.lose} (역스윕 ${U.lose + U.swept}) · 나보다 점수 높은 상대일수록 더 받고 덜 잃는다.</div>`;
    const off = !onSrv() || ON.err ? '<div class="tiny muted" style="margin-top:6px">서버에 연결되지 않으면 연습 상대(AI)와 붙는다. 점수는 연결되면 올라간다.</div>' : '';
    return `${stat}<div class="panel">${btn}${errs.length ? fixBox(errs) : note}${off}</div>${regBar(lg)}${res}`;
  }
  // ---------- 랭킹전 개인 랭킹 (시즌별, 서버 online_ptop) ----------
  const PCAT = { bat: [['avg', '타율'], ['hr', '홈런'], ['rbi', '타점'], ['h', '안타'], ['sb', '도루'], ['ops', 'OPS'], ['r', '득점']], pit: [['era', '평균자책점'], ['w', '승'], ['k', '탈삼진'], ['sv', '세이브'], ['hld', '홀드'], ['ip', '이닝']] };
  const pcatOf = () => { const k = X.onRankK === 'pit' ? 'pit' : 'bat', L = PCAT[k]; return L.find(c => c[0] === X.onRankC) ? X.onRankC : L[0][0]; };
  const pFmt = (c, v) => c === 'avg' || c === 'ops' ? (+v).toFixed(3).replace(/^0/, '') : c === 'era' ? (+v).toFixed(2) : c === 'ip' ? `${Math.floor(v / 3)}${v % 3 ? '.' + (v % 3) : ''}` : String(Math.round(v));
  function onPRankLoad(lg, force) {
    if (!onSrv() || !lg || !lg.on) return;
    const s = X.onRankS || lg.on.season, c = pcatOf(), key = s + '|' + c, P = ON.prank;
    if (!force && P && P.key === key && (P.loading || Date.now() - P.at < 60000)) return;
    ON.prank = { key, list: P && P.key === key ? P.list : null, loading: true, at: Date.now() };
    onPost('online_ptop', { e: onEnv(), s, c, n: 50, u: onId().uid })   // 2026-12-07: 선수 랭킹 TOP 50
      .then(list => { ON.prank = { key, list: list || [], at: Date.now() }; onRerender(); })
      .catch(() => { ON.prank = { key, err: true, at: Date.now() }; onRerender(); });
  }
  function onPRankHTML(lg, s) {
    const k = X.onRankK === 'pit' ? 'pit' : 'bat', c = pcatOf(), P = ON.prank && ON.prank.key === s + '|' + c ? ON.prank : null, lab = PCAT[k].find(x => x[0] === c)[1];
    const chips = `<div class="x-chips" style="margin-bottom:8px">${PCAT[k].map(([v, t]) => `<button class="x-chip ${v === c ? "on" : ""}" data-act="x-on-rc" data-v="${v}">${t}</button>`).join('')}</div>`;
    let body;
    if (!P || (P.loading && !P.list)) body = '<div class="small muted">불러오는 중…</div>';
    else if (P.err) body = '<div class="small muted">개인 순위를 불러오지 못했다. Supabase에서 supabase-online2.sql을 실행했는지 확인.</div>';
    else if (!P.list.length) body = `<div class="small muted">아직 이 시즌 ${esc(lab)} 순위에 오른 선수가 없다.${c === 'avg' || c === 'ops' || c === 'era' ? ` (${c === 'era' ? '규정이닝' : '규정타석'}을 채운 선수만)` : ''}</div>`;
    else body = `<table class="lg x-box x-on-rank"><tr><th>순위</th><th>선수</th><th>구단</th><th>${esc(lab)}</th><th>경기</th></tr>${P.list.map(r => `<tr class="${r.me ? 'me' : ''}"><td>${r.rk}</td><td>${esc(r.name)} <span class="tiny muted">${esc(M.POS_KO[r.pos] || r.pos || '')}</span></td><td>${esc(r.emblem || '⚾')} ${esc(r.club)}</td><td class="num"><b>${pFmt(c, r.val)}</b></td><td class="num">${r.g}</td></tr>`).join('')}</table>`;
    const note = c === 'avg' || c === 'ops' ? '타율·OPS는 규정타석(팀 경기 수 × 3.1)을 채운 선수만' : c === 'era' ? '평균자책점은 규정이닝(팀 경기 수 × 1)을 채운 선수만' : '이번 시즌 랭킹전 경기 기록';
    return `${chips}${body}<div class="tiny muted" style="margin-top:6px">${note} · 내 선수 기록은 시리즈가 끝날 때 서버에 올라간다</div>`;
  }
  function onRankTab(lg) {
    if (!onSrv()) return '<div class="panel small muted">랭킹 서버가 설정되지 않았다.</div>';
    const O = lg.on, s = X.onRankS || O.season, R = ON.rank && ON.rank.s === s ? ON.rank : null;
    const ss = [O.season]; while (ss.length < 3 && ss[ss.length - 1] >= M.MB.online.epoch) ss.push(M.onSeasonPrev(ss[ss.length - 1]));   // 프리시즌은 하나만   // 볼 수 있는 시즌 3개: 이번 · 지난 · 그 전
    const sname = q => `${M.onSeasonName(q)}${M.onSeasonName(q) === '프리시즌' ? '' : ' 시즌'}`;
    const sw = `<div class="x-seg" style="margin-bottom:8px">${ss.map(q => `<button class="${s === q ? 'on' : ''}" data-act="x-on-rank" data-v="${q === O.season ? '' : q}" title="${dkTxt(q)}~${dkTxt(M.onSeasonLast(q))}">${sname(q)}${q === O.season ? ' <span class="tiny">진행 중</span>' : ''}</button>`).join('')}</div>`;
    const ref = `<button class="btn small ghost" data-act="x-on-rank" data-v="${s === O.season ? '' : s}" title="새로고침">🔄 새로고침</button>`;
    const hd = (ic, t) => `<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px"><h3 style="margin:0">${ic} ${sname(s)} ${t}</h3>${ref}</div>`;
    let body;
    if (!R || (R.loading && !R.list)) body = '<div class="small muted">불러오는 중…</div>';
    else if (R.err) body = '<div class="small muted">순위를 불러오지 못했다. Supabase에서 supabase-online.sql을 실행했는지 확인.</div>';
    else if (!R.list.length) body = '<div class="small muted">아직 이 시즌에 기록한 구단이 없다.</div>';
    else body = `<table class="lg x-box x-on-rank"><tr><th>순위</th><th>구단</th><th>점수</th><th>승패</th><th>OVR</th></tr>${R.list.map(r => `<tr class="${r.me ? 'me' : ''}"><td>${r.rk}</td><td><button class="x-lu-btn" data-act="x-on-lu" data-s="${s}" data-r="${r.rk}"${r.me ? ' data-me="1"' : ''} title="구단 보기">${esc(r.emblem || '⚾')} ${esc(r.name)}</button></td><td class="num"><b>${r.pts}</b></td><td class="num">${r.gw == null ? "-" : `${r.gw}승 ${r.gl}패`}</td><td class="num">${r.ovr}</td></tr>`).join('')}</table>
      <div class="tiny muted" style="margin-top:6px">${R.list[0].total}구단 · 시즌 마지막 날(${dkTxt(M.onSeasonLast(s))}) 한국 시간 자정에 마감 · 같은 점수면 먼저 도달한 구단이 위</div>`;
    const kinds = `<div class="x-seg" style="margin-bottom:8px">${[["team", "🏆 구단"], ["bat", "🏏 타자"], ["pit", "⚾ 투수"]].map(([k, t]) => `<button class="${(X.onRankK || "team") === k ? "on" : ""}" data-act="x-on-rk" data-v="${k}">${t}</button>`).join("")}</div>`;
    if ((X.onRankK || "team") !== "team") return `<div class="panel">${hd("🏅", "개인 랭킹")}${kinds}${sw}${onPRankHTML(lg, s)}</div>`;
    return `<div class="panel">${hd("🏆", "단장 랭킹")}${kinds}${sw}${body}</div>`;
  }
  // 내 전적 (지난 시즌 탭 자리): 이번 시즌 내 경기를 박스스코어로만. 시즌이 바뀌면 비워진다 (새 시즌 = 새 경기 기록)
  function onMyGames(lg) {
    const O = lg.on, Z = O.ser;
    const sers = O.log.slice().reverse().map(e => {
      const gs = onGs(lg, e), tag = serTag(e, gs), o = { name: e.name, emblem: e.emblem }, h = gs.length ? gs[0].h : 1;
      return `<div class="x-on-ser"><div class="x-on-log ${tag.c}"><span>${h ? 'vs' : '@'} ${e.uid && !e.bot ? `<button class="x-lu-btn" data-act="x-on-lu" data-s="${O.season}" data-u="${esc(e.uid)}" title="라인업 보기">${esc(o.emblem || '⚾')} ${esc(o.name)}</button>` : `${esc(o.emblem || '⚾')} ${esc(o.name)}`} <span class="tiny muted">${serWhere(e, gs)}</span></span><b class="num">${e.w}:${e.l}${e.t ? ':' + e.t : ''}</b><span class="x-ser-tag ${tag.c}">${tag.t}</span><span class="num x-on-d">${sgn(e.d)}</span></div>${gs.length ? `<div class="x-on-gcs col">${gcHTML(lg, gs)}</div>` : ''}</div>`;
    }).join('');
    const live = Z && Z.ids.length ? `<div class="x-on-ser"><div class="x-on-log"><span>${Z.home === false ? '@' : 'vs'} <button class="x-lu-btn" data-act="x-on-opp" title="라인업 보기">${esc(Z.snap.club.emblem || '⚾')} ${esc(Z.snap.club.name)}</button> <span class="tiny muted">${Z.home == null ? '' : Z.home ? '홈 3연전' : '원정 3연전'}</span></span><b class="num">${Z.res.filter(x => x > 0).length}:${Z.res.filter(x => x < 0).length}</b><span class="x-ser-tag">진행 중</span><span></span></div><div class="x-on-gcs col">${gcHTML(lg, Z.gs || [])}</div></div>` : '';
    return `<div class="panel"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">📋 내 전적 · ${esc(M.onSeasonName(O.season))}${M.onSeasonName(O.season) === '프리시즌' ? '' : ' 시즌'}</h3><span class="tiny muted num">시리즈 ${O.sw}-${O.sl}${O.sd ? '-' + O.sd : ''} · 경기 ${O.gw}승 ${O.gl}패${O.gt ? ` ${O.gt}무` : ''}</span></div>
      ${live || sers ? `<div style="margin-top:8px">${live}${sers}</div>` : '<div class="small muted" style="margin-top:6px">이번 시즌에 치른 시리즈가 아직 없다.</div>'}
      <div class="tiny muted" style="margin-top:8px">시리즈마다 3경기 (홈/원정). 경기를 누르면 박스스코어. 이번 시즌 기록만 남고, 시즌이 바뀌면 처음부터 다시 쌓인다.</div></div>`;
  }
  function onHist(lg) {
    const H = (lg.on.hist || []).slice().reverse();
    const hTxt = h => h.days ? seasonTxt(h.season) : dkTxt(h.season);   // 예전(하루 시즌) 기록은 날짜 하나
    const rows = H.map(h => `<tr><td>${hTxt(h)}</td><td class="num"><b>${h.pts}</b></td><td>${h.rank ? h.rank + '위' : '-'}</td><td class="num">${h.sw}-${h.sl}${h.sd ? '-' + h.sd : ''}</td><td class="num">${h.gw}-${h.gl}${h.gt ? '-' + h.gt : ''}</td></tr>`).join('');
    const days = H.filter(h => h.log && h.log.length).map(h => `<details class="x-on-day"><summary><b>${hTxt(h)}</b> <span class="tiny muted">${h.pts}점${h.rank ? ` · ${h.rank}위` : ''} · 시리즈 ${h.sw}-${h.sl}${h.sd ? '-' + h.sd : ''} · 경기 ${h.gw}-${h.gl}${h.gt ? '-' + h.gt : ''}</span></summary>${onLogHTML(lg, h.log, false)}</details>`).join('');
    return `<div class="panel"><h3>지난 온라인 시즌</h3>${H.length ? `<table class="lg x-box"><tr><th>시즌</th><th>점수</th><th>순위</th><th>시리즈</th><th>경기</th></tr>${rows}</table>` : '<div class="small muted">아직 지난 시즌이 없다. 경기를 치른 시즌이 끝나면 여기에 남는다.</div>'}</div>
      ${days ? `<div class="panel"><h3>시즌별 시리즈 · 경기 기록</h3>${days}</div>` : ''}${legendsHTML(lg)}`;
  }
  // ================================================================
  // 온라인 리그전 — 다른 9팀이 서버의 유저 리그전 구단 (서버: supabase-online2.sql)
  //   시즌 시작: 팀 OVR이 비슷한 구단 9개 (모자라면 컴퓨터 구단 AI) · 시즌 중 2분마다 상대 최신 등록 라인업 반영
  //   내 구단은 등록할 때마다 올라가고, 시즌이 끝나면 성적(순위·가을야구·우승)이 서버 명예의 전당에 남는다
  // ================================================================
  const OL = { busy: false, err: false, seating: false, at: 0, hof: null };
  const saveOl = lg => { if (!G().store.set(MODE.ol.key, lg)) X.msg = '저장 공간이 부족해 저장하지 못했다'; };
  function onRerenderAny() { const v = G().App.view; if ((v === 'x-online' || v === 'x-onleague') && !X.watch && !G().$modal.innerHTML) G().render(); }
  const olRows = r => (Array.isArray(r) ? r : []).map(c => ({ uid: String(c.uid), snap: M.onClean(c.snap) })).filter(c => c.snap);
  // 내 리그전 구단 올리기 (등록 라인업 사진). 바뀐 게 없으면 안 보낸다
  function olUpload(lg) {
    if (!onSrv() || !lg.regLu) return Promise.resolve(null);
    const snap = M.onSnap(lg), sig = JSON.stringify(snap);
    if (lg.olSig === sig) return Promise.resolve(null);
    const id = onId();
    return onPost('online_lsave', { d: { env: onEnv(), uid: id.uid, k: id.k, name: lg.club.name, emblem: lg.club.emblem, color: lg.club.color, snap } })
      .then(n => {
        OL.err = false; n = +n;
        if (n === -2) X.msg = '서버: 오늘 라인업 등록 3번을 이미 다 썼다 — 다른 유저에게는 전에 등록한 라인업으로 보인다';
        if (n >= 0 || n === -2) { lg.olSig = sig; saveOl(lg); } else OL.err = true;   // -1 잘못된 요청 · -3 로그인 필요
        return n;
      })
      .catch(() => { OL.err = true; return null; });
  }
  // 새 시즌 상대 정하기 (서버가 없거나 실패하면 전부 컴퓨터 구단)
  function olSeatUI(lg) {
    OL.seating = true;
    const id = onId(), season = lg.season;
    const p = !onSrv() ? Promise.resolve([]) : olUpload(lg)
      .then(() => onPost('online_lpick', { e: onEnv(), u: id.uid, o: M.onSnap(lg).ovr, n: 9, ex: [] }))
      .then(r => { OL.err = false; return olRows(r); })
      .catch(() => { OL.err = true; return []; });
    p.then(rows => {
      OL.seating = false;
      const cur = league('ol'); if (cur !== lg || lg.season !== season || lg.olSeason === season) return;
      const n = M.olSeat(lg, rows); saveOl(lg); OL.at = Date.now();
      X.msg = `🌐 ${lg.year} 시즌 상대: 유저 구단 ${n}팀${n < 9 ? ` · 컴퓨터 구단 ${9 - n}팀 (AI)` : ''}${OL.err ? ' — 서버 연결 실패' : ''}`;
      onRerenderAny();
    });
  }
  // ---------- 온라인 리그전 = 함께 쓰는 리그 (6팀, 이틀 시즌): 서버에서 리그·라인업 기록을 받아 경기를 계산해 보여 준다 ----------
  //   경기는 20분마다 '알아서' 진행된다 (화면을 안 열어도). 열면 그때까지 시작한 경기를 모두 계산해서 결과·박스스코어를 보여 준다
  const SL = { lg: null, data: null, key: '', psig: '', busy: false, err: false, at: 0, off: 0, sent: {} };
  const slNow = () => Date.now() + SL.off;   // 서버 시각
  const hhmm = ms => new Date(ms + 9 * 3600e3).toISOString().slice(11, 16);
  const mdTxt = s => `${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일`;
  function slLoad(force) {
    if (!onSrv() || SL.busy || (!force && Date.now() - SL.at < 15000)) return;
    const s = M.slSeasonOf(slNow());
    SL.busy = true; SL.at = Date.now();
    onPost('online_slget', { e: onEnv(), s, u: onId().uid })
      .then(d => {
        SL.err = false; OL.err = false; if (!d) return;
        SL.off = (+d.now || Date.now()) - Date.now();
        SL.data = Object.assign({ season: s }, d);
        if (d.lid == null) { SL.lg = null; SL.live = null; SL.key = s + '|-'; return; }
        const lus = {}, cache = SL.clean || (SL.clean = new Map());
        for (const x of d.lus || []) {
          const k = JSON.stringify(x.snap); let c = cache.get(k); if (c === undefined) { c = M.onClean(x.snap); cache.set(k, c); }
          if (c) (lus[x.u] || (lus[x.u] = [])).push({ g: +x.g, snap: c });
        }
        if (cache.size > 300) cache.clear();
        const key = `${s}|${d.lid}|${(d.uids || []).join(',')}`, psig = lg => JSON.stringify((d.lus || []).filter(x => x.g < lg.sl.g).map(x => [x.u, x.g]));
        if (!SL.lg || SL.key !== key || psig(SL.lg) !== SL.psig) SL.lg = M.slNew({ env: onEnv(), season: s, lid: d.lid, uids: d.uids || [] });   // 이미 계산한 경기의 라인업이 달라졌으면(드묾) 처음부터
        // 결과는 경기가 끝난 뒤에만. 경기 길이는 장면마다 달라서(평범한 타석 1초·하이라이트는 공 하나하나) 마지막으로 시작한 칸만 끝났는지 따져 본다
        const started = Math.min(+d.next || 0, M.slStarted(s, slNow()));
        M.slAdvance(SL.lg, lus, Math.max(0, started - 1));
        SL.live = null;
        { const L = SL.lg, nx = M.slNext(L), px = nx && nx.post ? M.slPostNext(L) : null;
          if (nx && nx.g < started) {
            const info = { env: L.sl.env, season: L.sl.season, lid: L.sl.lid, uids: L.sl.uids };
            const games = nx.games.map(([a, h]) => { const id = px ? px.id : `SL-${nx.g + 1}-${a}-${h}`; let tl = null; try { tl = slTimeline(info, lus, id, nx.at); } catch (e) { console.error(e); } return { a, h, id, tl, end: tl ? tl.end : nx.at }; });
            const end = Math.max(...games.map(x => x.end));
            if (slNow() >= end) M.slAdvance(L, lus, started);   // 그 칸의 경기가 다 끝났다
            else SL.live = { g: nx.g, at: nx.at, end, post: nx.post, games };
          }
        }
        SL.lus = lus;
        SL.key = key; SL.psig = psig(SL.lg);
      })
      .catch(() => { SL.err = true; })
      .then(() => { SL.busy = false; onRerenderAny(); });
  }
  // 다음 경기 시각이 지나면 다시 받아서 계산
  function slDue() { const L = SL.lg, D = SL.data; if (!D) return true; if (D.season !== M.slSeasonOf(slNow())) return true; if (!L) return Date.now() - SL.at > 60000; if (SL.live) return slNow() >= SL.live.end + 1000; const nx = M.slNext(L); return nx ? slNow() >= nx.at + 2000 : false; }
  let slTimer = null;
  function slArm() {   // 화면을 열어 둔 동안 다음 경기 시각에 맞춰 새로 계산
    clearTimeout(slTimer); if (G().App.view !== 'x-onleague') return;
    const L = SL.lg, nx = L && M.slNext(L), V = SL.live;
    const ge = V ? V.games.map(x => x.end).filter(e => e > slNow()) : [];   // 진행 중인 경기가 하나 끝날 때마다 화면을 다시 그린다 (관전 → 결과)
    if (V && ge.length && Math.min(...ge) < V.end) { slTimer = setTimeout(() => { if (G().App.view === 'x-onleague' && !X.watch) { G().render(); } }, Math.max(1000, Math.min(...ge) + 1000 - slNow())); return; }
    const due = V ? V.end : nx ? nx.at : 0, wait = due ? Math.max(3000, due + 2500 - slNow()) : 60000;
    slTimer = setTimeout(() => { if (G().App.view === 'x-onleague' && !X.watch) { SL.at = 0; olAfter(); } }, Math.min(wait, 60000));
  }
  const slTn = (L, id) => { const t = L.teams.find(x => x.id === id); return t ? t.name : id; };
  function slBoxOpen(id) {
    const L = SL.lg, b = L && L.cur.box[id]; if (!b) return;
    const lab = b.post ? b.title : `정규시즌 ${b.day + 1}번째 경기 (${hhmm(M.slTime(L.sl.season, b.g))})`;
    boxSheet(b, t => slTn(L, t), pid => { const p = L.players[pid]; return p ? p.name : pid; }, `${mdTxt(L.sl.season)} 시즌 · ${lab}`);
  }
  const slGameBtn = (L, id, my) => {
    const b = L.cur.box[id]; if (!b) return '';
    const mine = my && (b.a === my || b.h === my), win = b.win == null ? '' : b.win === b.a ? 'a' : 'h';
    const res = mine ? (b.win == null ? '무' : b.win === my ? '승' : '패') : '';
    return `<div class="x-sl-g">${slGameInner(L, b, id, win, res)}</div>`;   // 끝난 경기는 박스스코어만 (관전은 진행 중일 때만)
  };
  const slGameInner = (L, b, id, win, res) => {
    return `<button class="x-game ${res === '승' ? 'w' : res === '패' ? 'l' : ''}" data-act="x-sl-box" data-v="${esc(id)}"><span class="tiny muted">${b.post ? esc(b.title) : `${b.day + 1}경기 · ${hhmm(M.slTime(L.sl.season, b.g))}`}</span><span class="${win === 'a' ? 'b' : ''}">${esc(slTn(L, b.a))} ${b.sc[0]}</span><span class="muted">:</span><span class="${win === 'h' ? 'b' : ''}">${b.sc[1]} ${esc(slTn(L, b.h))}</span>${res ? `<span class="x-res">${res}</span>` : ''}</button>`;
  };
  function slProg(lg) {
    const D = SL.data, L = SL.lg, uid = onId().uid;
    const chip = !onSrv() ? '서버 없음' : SL.err ? '서버 연결 실패' : onEnv() === 'pbe' ? '🧪 PBE 서버' : '🌐 온라인';
    const s = D ? D.season : M.slSeasonOf(slNow()), ns = M.slNextSeason(s);
    const rule = `<div class="tiny muted" style="margin-top:6px">6팀 · 팀당 45경기 (상대마다 3연전 × 3바퀴) · 첫날 9시부터 20분마다 한 경기, 둘째 날 9시부터 포스트시즌 (준PO 3전2선승 → PO 5전3선승 → 한국시리즈 7전4선승). 시즌 시작 때 등록된 라인업으로 자동 참가.</div>`;
    const head = (title, sub) => `<div class="panel"><div class="row" style="justify-content:space-between;align-items:center"><b>${title}</b><span class="chip">${chip}</span></div>${sub ? `<div class="small" style="margin-top:4px">${sub}</div>` : ''}${rule}</div>`;
    if (!onSrv()) return head('🌐 함께 쓰는 리그', '서버가 없어 리그를 열 수 없다');
    if (!D) return head('🌐 함께 쓰는 리그', SL.err ? '서버에 연결하지 못했다. 잠시 뒤 다시 시도한다' : '리그를 불러오는 중…');
    const nextTxt = `다음 시즌은 <b>${mdTxt(ns)} 9시</b> 시작 — 그때 등록돼 있는 라인업으로 자동 참가하고 6팀씩 묶인다`;
    if (!L) return regBar(lg) + head(`${mdTxt(s)} 시즌`, `이번 시즌 리그에 들어가 있지 않다${D.leagues ? ` (리그 ${D.leagues}개 진행 중)` : ''}.<br>${nextTxt}`);
    const cur = L.cur, my = M.slTeamOf(L, uid), nx = M.slNext(L), sum = M.slSummary(L), st = fakeSt(L.teams, my);
    const stTxt = cur.phase === 'reg' ? `정규시즌 ${cur.day}/${M.SLG.reg}경기` : cur.phase === 'post' ? '포스트시즌' : `시즌 끝 · 🏆 ${esc(slTn(L, cur.champion))}`;
    const nextG = SL.live ? `<b>🔴 ${hhmm(SL.live.at)} 경기 진행 중</b>` : nx ? (() => { const g = nx.games.find(([a, h]) => a === my || h === my), vs = g ? `${g[1] === my ? 'vs' : '@'} ${esc(slTn(L, g[1] === my ? g[0] : g[1]))}` : '우리 경기 없음'; return `다음 경기 <b>${hhmm(nx.at)}</b>${nx.at - slNow() > 864e5 / 2 ? ` (${mdTxt(onDayKeyOf(nx.at))})` : ''} · ${nx.post ? esc(nx.post) + ' · ' : ''}${vs}`; })() : '';
    const mine = cur.games.filter(id => { const b = cur.box[id]; return b && (b.a === my || b.h === my); }).slice(-8).reverse();
    const lastSlot = cur.games.length ? cur.box[cur.games[cur.games.length - 1]].g : -1, slotG = cur.games.filter(id => cur.box[id].g === lastSlot && !mine.slice(0, 1).includes(id));
    const champ = cur.phase === 'done' ? champBanner(`${mdTxt(s)} 시즌 한국시리즈 우승`, slTn(L, cur.champion), cur.champion === my, myPostLine(cur.post, my)) : '';
    return `${champ}${regBar(lg)}
      <div class="panel"><div class="row" style="justify-content:space-between;align-items:center"><b>${mdTxt(s)} 시즌 · 리그 ${D.lid}</b><span class="chip">${chip}</span></div>
        <div class="small" style="margin-top:4px">${stTxt}${nextG ? ` · ${nextG}` : ''}</div>
        <div class="tiny muted" style="margin-top:4px">라인업은 다음 경기 시작 전에 바꾸면 그 경기부터 적용된다. ${cur.phase === 'done' ? nextTxt : ''}</div>${rule}</div>
      ${slLiveHTML(L, my)}
      <div class="panel"><h3>순위</h3>${G().standingsHTML(st, { standings: sum.standings, post: { seeds: sum.standings.slice(0, 4).map(x => x.id) } }, {})}<div class="tiny muted" style="margin-top:4px">4위까지 포스트시즌 · (AI) = 컴퓨터 구단</div></div>
      ${cur.post ? `<div class="panel"><h3>포스트시즌</h3>${psHTML(cur.post, id => slTn(L, id), my, null, 'x-sl-box')}</div>` : ''}
      ${mine.length ? `<div class="panel"><h3>우리 경기</h3><div class="x-games">${mine.map(id => slGameBtn(L, id, my)).join('')}</div><div class="tiny muted" style="margin-top:4px">누르면 박스스코어</div></div>` : ''}
      ${slotG.length ? `<div class="panel"><h3>방금 끝난 다른 경기</h3><div class="x-games">${slotG.map(id => slGameBtn(L, id, my)).join('')}</div></div>` : ''}`;
  }
  const onDayKeyOf = ms => M.onDayKey(ms);
  // 지금 진행 중인 경기 (시작부터 15분 동안): 관전을 누르면 지금 장면부터 경기 시각에 맞춰 이어 본다
  function slLiveHTML(L, my) {
    const V = SL.live; if (!V) return '';
    const now = slNow(), left = Math.max(0, Math.ceil((V.end - now) / 60000)), pct = Math.min(100, Math.round((now - V.at) / Math.max(1, V.end - V.at) * 100));
    const row = x => {
      const done = now >= x.end, vs = `${esc(slTn(L, x.a))} <span class="muted">@</span> ${esc(slTn(L, x.h))}`;
      if (!done) return `<div class="x-sl-g live ${x.a === my || x.h === my ? 'mine' : ''}"><div class="x-sl-vs">${vs}</div><button class="btn go small" data-act="x-sl-watch" data-v="${esc(x.id)}">📺 관전</button></div>`;
      const sc = x.tl ? x.tl.score : [0, 0], w = sc[0] > sc[1] ? 'a' : sc[1] > sc[0] ? 'h' : '';
      return `<div class="x-sl-g"><button class="x-game" data-act="x-sl-lbox" data-v="${esc(x.id)}"><span class="tiny muted">경기 끝</span><span class="${w === 'a' ? 'b' : ''}">${esc(slTn(L, x.a))} ${sc[0]}</span><span class="muted">:</span><span class="${w === 'h' ? 'b' : ''}">${sc[1]} ${esc(slTn(L, x.h))}</span></button></div>`;
    };
    return `<div class="panel x-sl-live"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">🔴 지금 진행 중</h3><span class="tiny muted">${hhmm(V.at)} 경기${V.post ? ' · ' + esc(V.post) : ''} · ${left}분 안에 모두 끝</span></div>
      <div class="x-sl-bar"><span style="width:${pct}%"></span></div>
      ${V.games.map(row).join('')}
      <div class="tiny muted" style="margin-top:6px">평범한 타석은 1초, 하이라이트는 공 하나하나 보여 줘서 경기마다 길이가 다르다. 끝난 경기는 관전이 닫히고 박스스코어만 남는다. 순위는 이 시각 경기가 모두 끝나면 바뀐다.</div></div>`;
  }
  // 진행 중인 경기 관전: 그 경기 직전 리그를 다시 계산해 같은 경기를 만들고, 경기 시각에 맞춘 장면까지 감은 뒤 이어서 본다
  function slWatchStart(id) {
    const L = SL.lg, V = SL.live, x = V && V.games.find(q => q.id === id), tl = x && x.tl;
    if (!L || !SL.lus || !x || slNow() >= x.end) { X.msg = '이 경기는 끝났다 — 박스스코어로 본다'; G().render(); return; }
    const info = { env: L.sl.env, season: L.sl.season, lid: L.sl.lid, uids: L.sl.uids };
    let r = null;
    try { r = M.slWatchGame(info, SL.lus, id); } catch (e) { console.error(e); }
    if (!r || !tl || !tl.n) { X.msg = '경기를 불러오지 못했다'; G().render(); return; }
    const el = slNow() - V.at; let k = 0;
    while (k < tl.n - 1 && tl.st[k + 1] <= el) k++;   // 지금 장면 직전까지 감기 (지금 장면은 바로 이어서 보여 준다)
    for (let i = 0; i < k; i++) r.g.it.next();
    r.g.v.alert = null;
    const tc = tid => (r.lg.teams.find(x => x.id === tid) || {}).color || '#3d4a5c';
    X.uniMap = {}; palCache.clear();
    X.watch = { g: r.g, lg: r.lg, replay: true, live: { at: V.at, end: x.end, k, tl }, speed: 'normal', paused: false, alerts: false, hl: false, card: null, cardKey: -1, inHL: false, quick: false, timer: null, alertTxt: '', colors: [tc(r.g.v.sides[0].tid), tc(r.g.v.sides[1].tid)], seen: r.g.v.log.length, anim: null, raf: null };
    if (r.g.v.done) r.g.finish();
    G().App.view = 'x-watch'; G().render(); window.scrollTo(0, 0);
  }
  function slRecTab() {
    const L = SL.lg; if (!L) return `<div class="panel small muted">이번 시즌 리그에 들어가면 기록실이 열린다.</div>`;
    return leagueTabHTML(fakeSt(L.teams, M.slTeamOf(L, onId().uid)), M.slSummary(L), `${mdTxt(L.sl.season)} 시즌 리그 ${L.sl.lid}`, 4, '');
  }
  // 시즌이 끝나면 내 성적을 서버 명예의 전당에 (한 시즌 한 번)
  function slSendRec(lg) {
    const L = SL.lg, uid = onId().uid; if (!L || L.cur.phase !== 'done') return false;
    const my = M.slTeamOf(L, uid), key = L.sl.season; if (!my || SL.sent[key] || (lg.olRec || []).indexOf(key) >= 0) return false;
    const sum = M.slSummary(L), me = sum.standings.find(x => x.id === my), id = onId();
    SL.sent[key] = 1;
    onPost('online_lrec_add', { d: { env: onEnv(), uid: id.uid, k: id.k, season: Math.round((M.slT0(key) - M.slT0(M.SLG.epoch)) / 864e5 / M.SLG.days) + 1, name: lg.club.name, emblem: lg.club.emblem, color: lg.club.color, w: me.wins, l: me.losses, t: me.ties, rank: me.rank, ps: me.rank <= 4, champ: L.cur.champion === my, ovr: M.onSnap(lg).ovr } })
      .then(() => { (lg.olRec || (lg.olRec = [])).push(key); saveOl(lg); OL.hof = null; })
      .catch(() => { SL.sent[key] = 0; });
    return true;
  }
  function olAfter() {
    const lg = league('ol'); if (!lg || !lg.cur) return;
    // 같은 선수들 안에서 바꾼 라인업(타순·주전/후보·선발 순서)은 등록 횟수 없이 바로 적용 → 서버에 올리면 다음 경기부터
    if (lg.regLu && !M.regSame(lg) && M.regSameSet(lg) && !lineupErrs(lg, true).length) { M.regSet(lg, M.onDayKey(), true); saveOl(lg); X.msg = '✅ 라인업을 적용했다 — 다음 경기부터 (같은 선수들 안에서 바꾼 건 등록 횟수를 안 쓴다)'; }
    slArm();
    if (!onSrv() || OL.busy || !bindCheck()) return;
    if (lg.olSig !== JSON.stringify(M.onSnap(lg)) && !OL.err) { OL.busy = true; olUpload(lg).then(() => { OL.busy = false; SL.at = 0; olAfter(); }); return; }
    if (slSendRec(lg)) return;
    if (slDue()) slLoad();
    if (X.tab === 'hist' && !OL.hof) olHofLoad();
  }
  function olHofLoad() {
    if (!onSrv() || (OL.hof && OL.hof.loading)) return;
    OL.hof = { loading: true };
    onPost('online_lhof', { e: onEnv(), n: 30, u: onId().uid })
      .then(list => { OL.hof = { list: list || [] }; onRerenderAny(); })
      .catch(() => { OL.hof = { err: true }; onRerenderAny(); });
  }
  // 진행 탭: 이번 시즌 상대 9팀 (유저 / AI)
  function olOppsHTML(lg) {
    const T = lg.teams.filter(t => t.id !== lg.my), nU = T.filter(t => t.user).length;
    const chip = !onSrv() ? '서버 없음' : OL.err ? '서버 연결 실패' : onEnv() === 'pbe' ? '🧪 PBE 서버' : '🌐 온라인';
    return `<div class="panel"><div class="row" style="justify-content:space-between;align-items:center"><b class="small">이번 시즌 상대 · 유저 ${nU}팀${nU < 9 ? ` · AI ${9 - nU}팀` : ''}</b><span class="chip">${chip}</span></div>
      <div class="x-ol-opps">${T.map(t => `<span class="x-ol-t ${t.user ? 'u' : 'ai'}" style="--team:${esc(t.color)}">${esc(t.emblem || (t.user ? '⚾' : '🤖'))} ${esc(t.name)}</span>`).join('')}</div>
      <div class="tiny muted" style="margin-top:6px">유저 구단은 그 유저가 마지막으로 등록한 라인업으로 뛴다. 시즌 중에 새로 등록하면 다음 경기부터 바뀐다.</div></div>`;
  }
  // 지난 시즌 탭: 리그전 명예의 전당 (서버)
  function olHofHTML(lg) {
    if (!onSrv()) return '';
    const R = OL.hof;
    let body;
    if (!R || R.loading) body = '<div class="small muted">불러오는 중…</div>';
    else if (R.err) body = '<div class="small muted">불러오지 못했다. Supabase에서 supabase-online2.sql을 실행했는지 확인.</div>';
    else if (!R.list.length) body = '<div class="small muted">아직 시즌을 마친 리그전 구단이 없다.</div>';
    else body = `<table class="lg x-box x-on-rank"><tr><th>#</th><th>구단</th><th>🏆</th><th>🍂</th><th>시즌</th><th>통산</th></tr>${R.list.map((r, i) => `<tr class="${r.me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.emblem || '⚾')} ${esc(r.name)}</td><td class="num"><b>${r.champ}</b></td><td class="num">${r.ps}</td><td class="num">${r.seasons}</td><td class="num">${r.w}-${r.l}</td></tr>`).join('')}</table>
      <div class="tiny muted" style="margin-top:6px">🏆 한국시리즈 우승 · 🍂 가을야구 진출 · 우승 많은 순 (같으면 통산 승률)</div>`;
    return `<div class="panel"><div class="row" style="justify-content:space-between;align-items:center"><h3>🌐 리그전 명예의 전당</h3><button class="btn small ghost" data-act="x-ol-hof">새로고침</button></div>${body}</div>`;
  }

  function view(v) {
    if (v === 'x-vault') return viewVault();
    if (v === 'x-league' && window.Mgr) { X.mode = 'lg'; return Mgr.view(); }   // 2026-12-22: 감독 리그모드 (mgr.js)
    if (v === 'x-onleague' && !OL_ON || v === 'x-league' || v === 'x-hub') v = G().App.view = 'x-online';   // 2026-12-19: 리그모드·감독모드 첫 화면 없앰 (저장은 지우지 않는다) · 온라인 리그전도 닫혀 있음
    if (v === 'x-online') { X.mode = 'on'; if (RK && RK.on && RK.lg === league() && !needLogin()) return rkView(); return needLogin() ? loginView('온라인 랭킹전') : viewOnline(); }
    if (v === 'x-onleague') { X.mode = 'ol'; return needLogin() ? loginView('온라인 리그전') : viewLeague(); }
    if (v === 'x-loading') return viewLoadingX();
    if (v === 'x-watch') return viewWatch();
    return viewOnline();
  }
  // ---------- 우승 애니메이션: 정규시즌 1위 · 한국시리즈 우승 (한 번만) ----------
  function champCheck() {
    const lg = X.mode && G().App.view === MODE[X.mode].view ? league() : null; if (!lg || !lg.cur || X.watch || lg.G) return;
    const cur = lg.cur, ks = cur.phase === 'done' && cur.champion === lg.my && !cur.champSeen;
    const reg = !ks && ['regDone', 'post', 'done'].includes(cur.phase) && !cur.regSeen && (M.leagueStandings(lg)[0] || {}).id === lg.my;
    if (!ks && !reg) return;
    if (ks) cur.champSeen = cur.regSeen = true; else cur.regSeen = true; saveLeague();
    const n = ks ? lg.hist.filter(h => h.champion === lg.my).length : lg.hist.filter(h => (h.stand[0] || {}).id === lg.my).length + 1;
    const colors = ['#d4a52f', '#f5d76e', '#ffffff', lg.club.color, '#8fb3ff'];
    let conf = ''; for (let i = 0; i < 60; i++) conf += `<i style="left:${(i * 37) % 100}%;background:${colors[i % colors.length]};animation-delay:${((i * 0.13) % 2.2).toFixed(2)}s;animation-duration:${(2.2 + (i % 6) * 0.3).toFixed(2)}s"></i>`;
    G().App.troView = G().App.view;   // 원작 렌더가 팝업을 지우지 않게 (우승 트로피 팝업과 같은 표시)
    G().$modal.innerHTML = `<div class="hof-overlay x-champ-ov" data-act="x-champ-ok"><i class="tro-overlay" style="display:none"></i><div class="hof-confetti">${conf}</div>
      <div class="hof-box"><div class="x-champ-cup">${ks ? '🏆' : '🥇'}</div><div class="hof-kicker">${lg.year} ${ks ? '한국시리즈' : '정규시즌'}</div><div class="hof-big">${ks ? '우승!' : '1위 확정!'}</div>
        <div class="hof-name">${esc(lg.club.emblem)} ${esc(lg.club.name)}</div>
        <div class="hof-msg">${ks ? `구단 역사상 <b>${n}번째</b> 우승. 우리가 해냈다! 우승 반지를 낀다.` : `정규시즌 1위 ${n}번째. 한국시리즈 직행!`}</div>
        <button class="btn go" data-act="x-champ-ok">${ks ? '🏆 우승 반지 끼기' : '가을야구로'}</button></div></div>`;
  }
  function after() { drawAvatars(document.getElementById('app')); watchSchedule(); champCheck(); if (!needLogin()) { if (G().App.view === 'x-online' && !X.watch) { onAfter(); rankBadges(); } if (G().App.view === 'x-onleague' && !X.watch) olAfter(); } if (X.watch && !X.watch.raf && document.getElementById('x-pcv')) X.watch.raf = requestAnimationFrame(pitchLoop); }
  function go(v) { G().App.view = v; G().render(); window.scrollTo(0, 0); }
  function busy(fn) { try { fn(); } catch (e) { console.error(e); X.msg = '오류: ' + e.message; } }

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act; if (!/^x-/.test(act)) return;
    const v = el.dataset.v, App = G().App;
    switch (act) {
      case 'x-go': if (X.watch) watchEnd(); go(v || 'x-online'); break;
      case 'x-watch-start': if (X.mode === 'on') rkStart(); else watchStart(); break;
      case 'x-lgv': X.lgv = v; G().render(); break;
      case 'x-rl': X.rl = v; G().render(); break;
      case 'x-rk': X.rk = v; G().render(); break;
      case 'x-rk-go': rkStart(); break;
      case 'x-rk-modes': rkModes(); break;
      case 'x-rk-set': rkSet(league('on'))[el.dataset.k] = v; saveLeague(); rkModes(); G().render(); break;
      case 'x-rk-stop': if (RK) { clearTimeout(RK.t); RK.t = null; RK.on = 0; if (!RK.g) { rkStop(); break; } rkFlush(); G().render(); window.scrollTo(0, 0); } break;
      case 'x-rk-spd': { const st = rkSet(league('on')), K = Object.keys(Mgr.eng.SPD); st.spd = K[(K.indexOf(st.spd) + 1) % K.length]; el.textContent = Mgr.eng.SPD[st.spd][0]; break; }
      case 'x-w-speed': X.watch.speed = v; X.watch.paused = false; G().render(); break;
      case 'x-w-pause': X.watch.paused = !X.watch.paused; X.watch.alertTxt = ''; G().render(); break;
      case 'x-w-resume': if (cardBack(X.watch)) break; closeSheet(); X.watch.paused = false; G().render(); break;
      // 스킵: 하이라이트 모드면 다음 하이라이트(작전 카드)까지 바로 넘긴다. 하이라이트를 끈 상태면 경기 끝까지
      case 'x-mg-pp': pxS().each = v === '1'; G().render(); break;
      case 'x-mg-o': if (v === 'ai' || v === 'time' || v === 'go') mgPick(v); else mgTap(v); break;
      case 'x-mg-r': mgRun(v); break;
      case 'x-mg-ask': if (X.watch && X.watch.mg && X.watch.mg.ask) X.watch.mg.ask(); G().render(); break;
      case 'x-px-fast': animSkip(X.watch); break;
      case 'x-w-end': if (X.watch && X.watch.mg && X.watch.lg.on) break; if (X.watch && X.watch.mg) { X.watch.mg.off(); mgBack(X.watch); break; } if (X.watch && X.watch.ctl) X.watch.ctl.off = true;   // 빌드 104: 커리어 직접 경기 — 경기 스킵 (남은 경기 자동)
      // falls through
      case 'x-w-skip': {
        const w = X.watch; if (w && w.mg) { if (w.mg.skip) w.mg.skip(); mgBack(w); break; }
        clearTimeout(w.timer); w.timer = null; w.anim = null; w.alertTxt = ''; w.card = null;   // 카드가 떠 있을 때 스킵 = 자동
        if (w.play) finishPlay(w);   // 직접 승부 중 스킵: 이 타석은 맡기고 다음 하이라이트까지
        let guard = 0;
        while (!w.g.v.done && guard++ < 3000) {
          const key = w.g.v.log.length;
          if (w.ctl) { if (w.cardKey !== key) { w.cardKey = key; const d = ctlNow(w); if (d) { playStart(w, d); break; } } }
          else if (w.hl && w.cardKey !== key) { w.cardKey = key; const d = decisionNow(w); if (d) { showCard(w, d); break; } }
          w.g.it.next(); w.g.v.alert = null;
        }
        w.seen = w.g.v.log.length; w.inHL = false;
        if (w.g.v.done && !w.g.closed) { w.g.finish(); if (!w.ext) saveLeague(); }
        if (!w.card && !w.play) w.paused = false;
        G().render(); break;
      }
      case 'x-w-time': watchTime(); break;
      case 'x-w-cmd': watchCmd(el); break;
      case 'x-w-exit': watchEnd(v === 'box'); break;
      case 'x-w-alerts': X.watch.alerts = el.checked; break;
      case 'x-w-card': cardPick(v); break;
      case 'x-pp': playGo(X.watch, v); break;
      case 'x-w-quit': extQuit(); break;
      case 'x-pp-lk': playGo(X.watch, 'lk', v); break;
      case 'x-pp-pit': playGo(X.watch, 'pit', v); break;
      case 'x-pp-crs': playGo(X.watch, 'crs', v); break;
      case 'x-pp-go': playGo(X.watch, 'go', v); break;
      case 'x-px-opp': case 'x-px-look': case 'x-px-ppm': case 'x-px-ppmp': case 'x-px-foc': case 'x-px-pcrs': case 'x-px-pick': case 'x-px-pit': case 'x-px-psug': case 'x-px-sw': case 'x-px-swp': pxAct(act, v); break;
      case 'x-w-hl': X.watch.hl = el.checked; X.watch.g.v.ctl.auto = X.watch.ctl ? true : !el.checked; G().render(); break;   // 하이라이트를 끄면 교체는 AI가
      case 'x-w-auto': X.watch.g.v.ctl.cmds.push({ type: 'auto', v: el.checked }); X.watch.g.v.ctl.auto = el.checked; break;
      case 'x-tab': X[el.dataset.k] = v; X.lsub = null; X.lsel = []; G().render(); break;
      case 'x-noop': break;
      case 'x-close': if (e.target.closest('.sheet')) break; closeSheet(); break;
      case 'x-close-btn': closeSheet(); break;
      case 'x-champ-ok': G().App.troView = null; closeSheet(); break;
      case 'x-card': cardDetail(v); break;
      case 'x-del': if (G().armed('x-del-' + v, el, '한 번 더 누르면 삭제')) { const vv = vault(); M.vaultRemove(vv, v); saveVault(vv); closeSheet(); G().render(); } break;
      case 'x-lu-slot': luPickSheet(v); break;
      case 'x-pk': openPick(el); break;
      case 'x-fa': faSheet(v); break;
      case 'x-bpr': bpRoleSheet(v); break;
      case 'x-bpr-help': bpRoleSheet('', true); break;
      case 'x-bpr-set': { const lg = league(), lu = lg.lineup, i = +el.dataset.k.slice(2); if (v === 'cl') { const j = lu.BR.indexOf('cl'); if (j >= 0 && j !== i) lu.BR[j] = lu.BR[i] === 'cl' ? 'su' : lu.BR[i]; } lu.BR[i] = v; M.bpSync(lu); X.lsel = []; closeSheet(); saveLeague(); G().render(); break; }   // 마무리는 한 명: 원래 마무리와 역할을 맞바꾼다
      case 'x-rot': X.rotSel = null; rotSheet(); break;
      case 'x-rot-sel': {   // 72차: 선발 로테이션 순서 바꾸기 (1선발 차례에만)
        const lg = league(), lu = lg.lineup, i = +v;
        if (!M.canReorderRot(lg) || lg.cur.phase === 'post') { X.rotSel = null; rotSheet(); break; }
        if (X.rotSel == null || X.rotSel === i) { X.rotSel = X.rotSel === i ? null : i; rotSheet(); break; }
        const j = X.rotSel, a = lu.sp[j]; lu.sp[j] = lu.sp[i]; lu.sp[i] = a; X.rotSel = null;
        saveLeague(); G().render(); rotSheet(`${j + 1}선발 ↔ ${i + 1}선발 자리를 바꿨다`); break;
      }
      case 'x-myp': if (!mgSheet(v)) myCareerSheet(v); break;
      case 'x-pk-do': closeSheet(); doPick(v); break;
      // 71차: 라인업 아래 선수 목록
      case 'x-ros-sec': X.rosSec = v; G().render(); break;
      case 'x-ros': rosSlotSheet(v); break;
      case 'x-ros-put': {
        if (el.dataset.x === 'lg-pp' && /^sp/.test(el.dataset.k)) {   // 선발 자리끼리 맞바꾸기는 1선발 차례에만 (새 선발을 넣는 건 언제든)
          const lg = league(), other = pkeys(lg).find(kk => kk[0] === 's' && kk !== el.dataset.k && pkGet(lg.lineup, kk) === v);
          if (other && !M.canReorderRot(lg)) { closeSheet(); X.msg = '선발 순서는 1선발이 나올 차례에만 바꿀 수 있다'; G().render(); break; }
        }
        closeSheet(); X.pk = { x: el.dataset.x, i: el.dataset.i, k: el.dataset.k }; doPick(v); break;
      }
      case 'x-fresh': X.pk = null; agePickSheet(v); break;   // 71차: 보관함 선수 → 나이 골라 1군 합류 (라인업에는 직접 넣는다)
      case 'x-age-pick': {   // 70차: 보관함 카드 첫 투입 (나이 확정)
        if (!G().armed('x-age-' + v, el, X.mode === 'on' ? '한 번 더 누르면 투입' : `${v}세로 투입`)) break;
        const lg = league(), id = el.dataset.id, p = M.activateCard(lg, vault(), id.replace(/^v:/, ''), +v);
        closeSheet();
        const how = p && p.age ? `${p.age}세로` : '전성기 능력치로';   // 랭킹전은 나이 없음
        if (!p && lg.on && M.actLeft(lg) <= 0) X.msg = `오늘 새 카드 투입 ${M.MB.online.actMax}장을 다 썼다 — 내일 다시 넣을 수 있다`; else if (p) { saveLeague(); X.msg = X.pk ? `${p.name} ${how} 투입 (OVR ${p.ovr})` : `${p.name} ${how} 1군 합류 (OVR ${p.ovr}) — 라인업에는 따로 넣으면 된다`; doPick(id); } else X.msg = '투입할 수 없는 카드다';
        G().render(); break;
      }
      case 'x-pinfo': {
        const slot = el.dataset.s; if (el.dataset.m === 'lg' && mgSheet(v)) break;
        { const lg = league(), p = M.lgPlayer(lg, v); if (p) playerSheet(p, slot, lg.cur.stats[v]); }
        break;
      }
      case 'x-lu-pick': { const vv = vault(), pos = el.dataset.p || X.luPos; luPut(vv, pos, v || null); saveVault(vv); closeSheet(); G().render(); break; }
      case 'x-lu-set': {
        const vv = vault(), c = vv.cards.find(x => x.id === v);
        if (c) { const L = myLineup(vv), k = c.pos === 'RP' ? (LU_BP.find(b => !L[b]) || 'RP0') : c.pos; luPut(vv, k, c.id); saveVault(vv); }
        closeSheet(); G().render(); break;
      }
      case 'x-lu-auto': {
        // 제 포지션부터 채우고(불펜 3자리는 불펜 카드 OVR 순), 지명타자는 마지막에 (지명타자 카드 → 없으면 라인업에 못 든 타자 중 타격이 가장 좋은 선수)
        const vv = vault(); vv.lineup = vv.lineup || {};
        for (const exact of [true, false]) for (const k of LU_SLOTS.filter(p => p !== 'DH')) {   // 1차: 제 포지션 카드만, 2차: 남는 칸을 가능한 카드로
          if (myLineup(vv)[k]) continue;
          const used = new Set(Object.values(myLineup(vv)).map(c => c.id));
          const best = vv.cards.filter(c => canPlay(c, k) && !used.has(c.id) && (!exact || c.pos === slotPos(k))).sort((a, b) => (b.pos === slotPos(k)) - (a.pos === slotPos(k)) || b.ovr - a.ovr)[0]; if (best) vv.lineup[k] = best.id;
        }
        if (!myLineup(vv).DH) {
          const used = new Set(Object.values(myLineup(vv)).map(c => c.id));
          const best = vv.cards.filter(c => canPlay(c, 'DH') && !used.has(c.id)).sort((a, b) => (b.pos === 'DH') - (a.pos === 'DH') || M.dispOvr(b.r, 'DH') - M.dispOvr(a.r, 'DH'))[0];
          if (best) vv.lineup.DH = best.id;
        }
        saveVault(vv); G().render(); break;
      }
      case 'x-lu-clear': if (G().armed('x-lu-clear', el, '한 번 더')) { const vv = vault(); vv.lineup = {}; saveVault(vv); G().render(); } break;
      case 'x-devcard': el.textContent = '만드는 중…'; setTimeout(() => { busy(() => devCard(v)); G().render(); }, 30); break;
      case 'x-save': saveFromRetire(); break;
      case 'x-ondrop': if (G().armed('x-ondrop-' + v, el, '한 번 더 누르면 뺀다')) { const lg = league(), r = M.onDropCard(lg, v); if (r.ok) { saveLeague(); X.msg = `${r.e.name} 선수를 구단에서 뺐다 (보관함에는 남아 있다)`; } else X.msg = r.why; G().render(); } break;   // 2026-12-16
      case 'x-ppos': X.pPick = { id: el.dataset.id, pos: v }; G().render(); break;   // 2026-12-16: 투수 보관 보직 고르기
      case 'x-restore': restoreDo(v, el.dataset.s); break;
      case 'x-restore-code': restoreCode(); break;
      case 'x-card-reuse': { const vv = vault(), c = vv.cards.find(x => x.id === v); if (c) { if (c.rest) { delete c.rest.lg; delete c.rest.ol; }   /* 랭킹전 쉬는 시간은 그대로 */ saveVault(vv); X.msg = `${c.name} 다시 쓰기 — ${M.startAgeOf(c)}세로 새 생활`; closeSheet(); G().render(); } break; }
      case 'x-hof-add': if (G().armed('x-hof-' + v, el, '한 번 더 누르면 명예의 전당에 올린다 (보관함에서 빠진다)')) { const vv = vault(), r = M.hofInduct(vv, v, [league('lg'), league('on')]); if (r.ok) { saveVault(vv); saveBoth(); G().render(); hofSheet(); } else X.msg = r.why === 'full' ? '명예의 전당이 가득 찼다 (10명)' : '올릴 수 없다'; } break;
      case 'x-hof': hofSheet(); break;
      case 'x-hof-card': hofCard(v); break;
      case 'x-pickdel': X.sel = v; fullSheet(); break;
      case 'x-replace': if (X.sel && X.newCard && G().armed('x-rep', el, '한 번 더 누르면 삭제하고 저장')) { const vv = vault(); const r = M.vaultAdd(vv, X.newCard, X.sel); if (r.ok) saveVault(vv); X.newCard = null; X.sel = null; closeSheet(); G().render(); } break;
      // 리그모드
      case 'x-cr-uni': { const nm = document.getElementById('x-club-name'); if (nm) X.create.name = nm.value; X.create.uni = Object.assign({}, X.create.uni, { [el.dataset.k]: v }); G().render(); break; }
      case 'x-mkclub': closeSheet(); Make.club(league().club, +v); break;
      case 'x-uni-open': case 'x-uni-set': {
        if (X.mode === 'on' && window.Make && act === 'x-uni-open' && league()) { Make.club(league().club, 1); break; }
        const lg = league(); if (!lg) break;
        if (act === 'x-uni-set') { lg.club.uni = Object.assign({}, UNI_DEF, lg.club.uni, { [el.dataset.k]: v }); saveLeague(); G().render(); }
        sheet(`<h3>👕 유니폼</h3><div class="small muted" style="margin-bottom:8px">관전 경기장에서 우리 선수들이 입는다</div>${uniPicker(lg.club.uni || {}, lg.club.color, 'x-uni-set')}<button class="btn small block" data-act="x-close-btn" style="margin-top:12px">닫기</button>`);
        break;
      }
      case "x-club-open": clubSheet(); break;
      case "x-cr-emb": { const nm = document.getElementById('x-club-name'); if (nm) X.create.name = nm.value; const inp = document.getElementById("x-cr-emb"), e = inp ? [...inp.value.replace(/[<>&"'`\\\s]/g, "")].slice(0, 2).join("").slice(0, 4) : ""; if (e) X.create.emblem = e; G().render(); break; }
      case "x-club-set": { const lg = league(); if (!lg) break; lg.club[el.dataset.k] = v; clubChanged(lg); break; }
      case "x-club-uni": { const lg = league(); if (!lg) break; lg.club.uni = Object.assign({}, UNI_DEF, lg.club.uni, { [el.dataset.k]: v }); clubChanged(lg); break; }
      case "x-club-name": { const lg = league(), inp = document.getElementById("x-club-rename"), nm = inp ? inp.value.replace(/[<>&"'`\\]/g, "").trim().slice(0, 12) : ""; if (!lg) break; if (!nm) { X.msg = "구단 이름을 적어 줘"; G().render(); clubSheet(); break; } lg.club.name = nm; X.msg = `✏️ 구단 이름을 ${Sim.josa(nm, '으로', '로')} 바꿨다`; clubChanged(lg); break; }
      case "x-club-emb": { const lg = league(), inp = document.getElementById("x-club-emb"), e = inp ? [...inp.value.replace(/[<>&"'`\\\s]/g, "")].slice(0, 2).join("").slice(0, 4) : ""; if (!lg || !e) break; lg.club.emblem = e; clubChanged(lg); break; }
      case 'x-cr': { const nm = document.getElementById('x-club-name'); if (nm) X.create.name = nm.value; X.create[el.dataset.k] = v; G().render(); break; }
      case 'x-lg-create': {
        const nm = document.getElementById('x-club-name'); const c = X.create; if (nm && !c.fresh) c.name = nm.value.trim();
        const team = GAME_DATA.teams.find(t => t.id === c.slot);
        ST[X.mode] = M.newLeague({ seed: (Math.random() * 1e9) >>> 0, slot: c.slot, name: c.name || team.name, emblem: c.emblem, color: c.color || team.color, online: X.mode !== 'lg', real: X.mode === 'on', ol: X.mode === 'ol', fresh: c.fresh }); if (c.region) Object.assign(league().club, { region: c.region, park: c.park }); league().club.uni = Object.assign({}, UNI_DEF, c.uni || {});
        if (X.mode === 'on') { const K = G().store.get('gg_on_keep', null), O = league().on; if (K) { O.coins = K.coins; O.hist = K.hist || []; if (K.season === O.season) Object.assign(O, { pts: K.pts, sw: K.sw, sl: K.sl, sd: K.sd, gw: K.gw, gl: K.gl, gt: K.gt, log: K.log || [], ser: K.ser || null }); if ((K.day || K.season) === O.day) Object.assign(O, { used: K.used, paid: K.paid }); } }   // 같은 시즌이면 점수·기록·진행 중 시리즈 (2026-12-10: 초기화하면 하던 시리즈가 사라지고 경기 패만 남던 문제), 같은 날이면 무료 횟수까지
        M.signCards(league(), vault()); saveLeague(); X.tab = vault().cards.length ? 'lineup' : X.mode === 'on' ? 'bat' : 'prog'; G().render(); break;
      }
      case 'x-lg-reset': if (G().armed('x-lg-reset', el, '한 번 더 누르면 이 리그 기록이 모두 지워지고 구단 만들기로')) { { const vv = vault(), n = M.resetLives(league(), vv), k = keepMgr(league(), vv); if (n || k) saveVault(vv); }   // 뛴 카드 기록을 명전 통산용으로 옮긴다 (사용 횟수는 온라인만)
        if (X.mode === 'on' && league() && league().on) { const O = league().on; G().store.set('gg_on_keep', { season: O.season, day: O.day, pts: O.pts, used: O.used, paid: O.paid, coins: O.coins, sw: O.sw, sl: O.sl, sd: O.sd, gw: O.gw, gl: O.gl, gt: O.gt, log: O.log, hist: O.hist, ser: O.ser || null }); }   // 온라인: 초기화해도 오늘 점수·무료 횟수·코인은 그대로 (초기화로 점수를 되돌리지 못하게)
        ST[X.mode] = null; saveLeague(); X.create = null; X.tab = 'prog'; X.lsub = null; closeSheet(); G().render(); } break;
      // 진행: 계산은 바로 하고 원작과 같은 로딩 화면을 보여 준다
      case 'x-lg-month': { X.calM = null;
        const lg = league(), mn = M.MONTHS[M.monthOf(lg.cur.day, lg.year)];
        runLoading({ year: lg.year, sub: `${mn} 정규시즌 진행 중`, msgs: [`${mn} 첫 3연전`, '주중 3연전', '주말 3연전', '순위 싸움', `${mn} 마무리`], dur: 1500 }, () => { M.playLeagueMonth(lg, true); saveLeague(); });
        break;
      }
      case 'x-cal': { const lg = league(), cm = X.calM && X.calM.y === lg.year ? X.calM.m : M.gameDate(lg.year, Math.min(lg.cur.day, lg.cur.sched.length - 1)).m; X.calM = { y: lg.year, m: cm + +v }; G().render(); break; }
      case 'x-lg-pre': { const lg = league(); if (M.preNext(lg)) { saveLeague(); X.msg = lg.cur.pre === 1 ? '2월 — 스프링캠프. 개막 라인업을 확정하자.' : `${lg.year} 시즌 개막! 이제 새 선수 영입은 첫 경기 전까지만 된다.`; } G().render(); window.scrollTo(0, 0); break; }
      case 'x-lg-game': { X.calM = null; const lg = league(); M.playLeagueDays(lg, 1, true); saveLeague(); G().render(); break; }
      // 온라인모드
      case 'x-on-find': onFind(); break;
      case 'x-auth-send': authSend(); break;
      case 'x-auth-verify': authVerify(); break;
      case 'x-auth-back': AUTH.step = null; AUTH.err = ''; G().render(); break;
      case 'x-auth-out': if (G().armed('x-auth-out', el, '한 번 더 누르면 로그아웃')) { authOut(); G().render(); } break;
      case 'x-reg': { const lg = league(); if (lg) busy(() => regDo(lg)); G().render(); break; }
      case 'x-reg-undo': { const lg = league(); if (lg && lg.regLu) { lg.lineup = JSON.parse(JSON.stringify(lg.regLu)); saveLeague(); } G().render(); break; }
      case 'x-sl-box': slBoxOpen(v); break;
      case 'x-sl-lbox': { const q = SL.live && SL.live.games.find(z => z.id === v), t = q && q.tl; if (t) boxSheet(t.box, id => slTn(t.lg, id), pid => { const p = t.lg.players[pid]; return p ? p.name : pid; }, `${mdTxt(t.lg.sl.season)} 시즌 · ${t.title || ''}`); break; }
      case 'x-sl-watch': closeSheet(); slWatchStart(v); break;
      case 'x-ol-hof': OL.hof = null; G().render(); break;
      case 'x-on-box': onBoxSheet(league(), v); break;
      case 'x-on-opp': onOppSheet(); break;
      case 'x-cv-t': if (X.cv) { X.cv.tab = el.dataset.v; X.cv.y = 0; cvDraw(); } break;
      case 'x-cv-p': cvPlayer(el.dataset.v); break;
      case 'x-cv-b': if (X.cv) { X.cv.pl = null; cvDraw(); } break;
      case 'x-on-lu': onLuFetch(el.dataset.s, el.dataset.r, el.dataset.u, el.dataset.me); break;   // 2026-12-16: 랭킹·내 전적에서 상대 라인업
      case 'x-on-rank': { X.onRankS = v || null; if ((X.onRankK || 'team') === 'team') onRankLoad(league(), true); else onPRankLoad(league(), true); G().render(); break; }
      case 'x-on-rk': X.onRankK = v; X.onRankC = null; if (v !== 'team') onPRankLoad(league()); G().render(); break;
      case 'x-on-rc': X.onRankC = v; onPRankLoad(league()); G().render(); break;
      case 'x-lg-series': { X.calM = null; const lg = league(), n = M.seriesLeft(lg) || 1, o = M.nextOpp(lg); runLoading({ year: lg.year, sub: `${o ? lgTeamName(lg, o.opp) + '와 ' : ''}${n}연전 진행 중`, msgs: Array.from({ length: n }, (_, i) => `${i + 1}차전`), dur: 400 + n * 250 }, () => { M.playLeagueDays(lg, n, true); saveLeague(); }); break; }
      case 'x-lg-all': { const lg = league(); runLoading({ year: lg.year, sub: '정규시즌 진행 중', msgs: LD_SEASON, dur: 2200 }, () => { M.playLeagueAll(lg); saveLeague(); }); break; }
      case 'x-lg-post': busy(() => { const lg = league(); M.leaguePostInit(lg); M.postSkipOthers(lg); saveLeague(); }); G().render(); window.scrollTo(0, 0); break;
      // 포스트시즌 내 시리즈: 한 경기 시뮬 · 시리즈 끝까지 시뮬 (끝나면 다른 팀 시리즈는 결과만)
      case 'x-ps-game': busy(() => { const lg = league(); M.playPostGame(lg); M.postSkipOthers(lg); saveLeague(); }); G().render(); break;
      case 'x-ps-series': busy(() => { const lg = league(); M.playLeagueSeries(lg); M.postSkipOthers(lg); saveLeague(); }); G().render(); window.scrollTo(0, 0); break;
      case 'x-lg-postall': { if (X.rv) break; X.rv = null; busy(() => { M.playLeaguePostAll(league()); saveLeague(); }); G().render(); window.scrollTo(0, 0); break; }
      case 'x-lg-next': { const lg = league(); runLoading({ year: lg.year + 1, sub: '새 시즌 준비', msgs: ['시즌 마무리', '연말 시상식', '새해 준비'], dur: 1500 }, () => { const vv = vault(), O = M.leagueOffseason(lg, vv); saveVault(vv); saveLeague(); if (O && O.gone.length) X.msg = `👋 은퇴: ${O.gone.map(g => `${g.name}(${g.age}세)`).join(', ')} — 은퇴식에서 영구결번을 정할 수 있다. 보관함에서 다시 쓰거나 명예의 전당에 올릴 수도 있다`; }, () => offSheet()); break; }
      case 'x-off': offSheet(); break;
      case 'x-farm': { const lg = league(), r = M.farmMove(lg, v, el.dataset.on === '1', vault()); if (r.ok) saveLeague(); else X.msg = r.why; G().render(); break; }
      case 'x-retire': if (G().armed('x-retire-' + v, el, el.dataset.own ? (X.mode === 'on' ? '한 번 더 누르면 내보낸다' : '한 번 더 누르면 은퇴 (구단에서 빠진다)') : '한 번 더 누르면 은퇴 (이 리그에서 빠지고, 보관함에서 다시 쓸 수 있다)')) { const lg = league(), vv = vault(), r = el.dataset.own ? M.retireOwn(lg, v) : M.retireCard(lg, vv, v); if (r.ok && r.out) { saveLeague(); X.msg = `${r.e.name} 선수를 구단에서 내보냈다`; closeSheet(); G().render(); } else if (r.ok) { saveVault(vv); saveLeague(); G().render(); retireSheet([r.e.id], `${r.e.name} 은퇴식`); } else { X.msg = r.why; closeSheet(); G().render(); } } break;
      case 'x-retnum': { const lg = league(), r = M.retireNum(lg, v, el.dataset.on === '1'); if (r.ok) { if (el.dataset.on === '1') { const e = (lg.retired || []).find(x => x.id === v); (lg.cur.news || (lg.cur.news = [])).push({ d: Math.max(-1, lg.cur.phase === 'reg' ? lg.cur.day - 1 : -1), k: 'legend', txt: `[${lg.club.name}] ${e.name}의 ${e.num}번 영구결번`, t: lg.my }); } saveLeague(); G().render(); retireSheet(el.dataset.ids.split(',')); } else X.msg = r.why; break; }
      case 'x-retlist': { const lg = league(); retireSheet(el.dataset.ids ? el.dataset.ids.split(',') : (lg.retired || []).slice().reverse().map(x => x.id), el.dataset.ids ? '은퇴식' : '은퇴 선수'); break; }
      case 'x-psbox': break;
      case 'x-lg-box': { const lg = league(), b = lg.cur.myBox[v]; if (b) boxSheet(b, t => lgTeamName(lg, t), id => lgName(lg, id), `${lg.year}년 ${gameLabel(lg, b)}`); break; }
      case 'x-lsub': X.lsub = v || null; X.lsel = []; G().render(); window.scrollTo(0, 0); break;
      case 'x-ls': { X.lsel = X.lsel || []; const i = X.lsel.indexOf(v); if (i >= 0) X.lsel.splice(i, 1); else if (X.lsel.length >= 2) X.lsel = [v]; else X.lsel.push(v); G().render(); break; }
      case 'x-ls-clear': X.lsel = []; G().render(); break;
      case 'x-ls-swap': lsSwap(); X.lsel = []; G().render(); break;
      case 'x-lg-mv': { const lg = league(), a = lg.lineup.bat, i = +v, j = i + +el.dataset.d; if (j >= 0 && j < 9) { [a[i], a[j]] = [a[j], a[i]]; saveLeague(); G().render(); } break; }
      case 'x-lg-clear': { const lg = league(); M.clearMyLineup(lg); saveLeague(); G().render(); break; }
      case 'x-lg-auto': { const lg = league(); lg.lineup = M.myAutoLineup(M.myPool(lg).filter(p => !M.isHurt(lg, p.id, M.nowDay(lg))), M.bpN(lg), M.bnN(lg)); saveLeague(); G().render(); break; }
    }
  });
  document.addEventListener('change', e => {
    const cc = e.target.closest("input[data-xc=\"club-col\"]"); if (cc) { const lg = league(); if (lg && /^#[0-9a-f]{6}$/i.test(cc.value)) { lg.club.color = cc.value; clubChanged(lg); } return; }
    const el = e.target.closest('select[data-x]'); if (!el) return;
    const x = el.dataset.x;
    if (/^lg-/.test(x)) lgSelectChange(el);
  });

  // 인생모드 경기 화면이 같은 픽셀 그림을 쓴다 (내 타석·내 등판은 공 하나하나, 나머지 타석은 경기장)
  const gfx = { pvStyle, PF, drawBroadcast, drawPitch, drawPlay, buildPlay, buildStealPlay, playerPal, gfxLost, gfxReset, CAPTION, capOf, lerp };
  // ---------- 감독 리그모드 (mgr.js): 하이라이트 한 장면만 여는 경기 화면 ----------
  //   평소에는 mgr.js가 점수만 빠르게 돌리고, 승부처(d)에서만 이 화면이 열린다. 타석이 끝나면 back()으로 돌아간다
  // ---------- 랭킹전 진행 (2026-12-23 사용자 요청): 리그모드와 같은 방식 — 점수가 지나가다가 승부처에서 멈추고, 같은 작전 카드와 버튼을 쓴다 ----------
  //   RK = 지금 하는 경기 (Mgr.eng의 decide·half가 읽는 값: g n m key imp off hot). 지시는 lg.on.J에 적어 두어 나갔다 와도, 새로고침해도 그 자리부터 이어진다
  let RK = null; const RK_MODE = { one: ['한 경기씩', '경기가 끝날 때마다 멈춘다'], ser: ['시리즈 진행', '3연전이 끝날 때까지 이어서 치른다'] };
  const rkSet = lg => lg.on.set || (lg.on.set = { hl: 'norm', spd: 'norm', mode: 'one' });
  // 랭킹전은 스킵 없이 하이라이트(승부처)만 직접 한다 (2026-12-31 사용자 요청). 예전에 고른 '매 타석'은 자주로, '멈추지 않기'는 보통으로 본다
  const RK_HL = { many: ['자주'], norm: ['보통'], few: ['적게'] }, rkHl = lg => { const h = rkSet(lg).hl; return RK_HL[h] ? h : h === 'every' ? 'many' : 'norm'; };
  const rkId = lg => `O${lg.season}-${lg.cur.day + 1}`, rkOk = lg => !!(RK && RK.g && RK.lg === lg && lg.on.ser && RK.g.id === rkId(lg)), rkHeld = lg => rkOk(lg) || !!(lg.on.J && lg.on.J.id === rkId(lg) && lg.on.J.n > 0);
  const rkSync = () => { const J = RK && RK.g && RK.g.J; if (J) Object.assign(J, { hn: RK.n, hm: RK.m, rk: RK.key, off: RK.off ? 1 : 0 }); };
  let rkT = null; const rkSave = () => { if (!rkT) rkT = setTimeout(() => { rkT = null; rkFlush(); }, 300); };
  function rkFlush() { const lg = league('on'); if (!RK || !lg || RK.lg !== lg) return; rkSync(); G().store.set(MODE.on.key, lg); }
  function rkBegin(lg) {
    const O = lg.on, cp = o => JSON.parse(JSON.stringify(o)), open = J => {   // 이어 할 때는 처음 그 라인업으로 만들어야 같은 경기가 된다
      if (J.rot != null) (lg.cur.rot || (lg.cur.rot = {}))[lg.my] = J.rot;   // 경기를 만들면 선발 순서가 한 칸 넘어간다 → 처음 그 순서로
      const a = lg.regLu, b = lg.lineup; if (J.lu) { if (a) lg.regLu = cp(J.lu); else lg.lineup = cp(J.lu); }
      try { return M.onGameObj(lg); } finally { lg.regLu = a; lg.lineup = b; if (!a) delete lg.regLu; } };
    const J0 = O.J && O.J.id === rkId(lg) ? O.J : null; let J = J0 && J0.n > 0 ? J0 : null, g = null, pp = null;
    if (J) { try { g = open(J); g.v.ctl.auto = true; g.v.ctl.sy = J.sy ? 1 : 0; const set = Mgr.eng.jWrap(g, J, rkSave); pp = Mgr.eng.jBack(lg, g, J); set(pp); } catch (e) { console.warn('랭킹전 이어 하기', e); J = g = pp = null; } }
    if (!g) { M.fillEmpty(lg); J = O.J = { id: rkId(lg), n: 0, ev: [], rot: J0 && J0.rot != null ? J0.rot : (lg.cur.rot && lg.cur.rot[lg.my]) || 0, lu: cp(lg.regLu || lg.lineup), sy: 1 }; g = open(J); if (!g) { O.J = null; return false; } g.v.ctl.auto = true; g.v.ctl.sy = 1; Mgr.eng.jWrap(g, J, rkSave); }
    Object.assign(RK, { g, key: J.rk == null ? -1 : J.rk, n: J.hn || 0, m: J.hm || 0, imp: 1, off: false, pp, hot: J.hot ? 1 : 0, dn: J.hot && J.hot.d, w: null }); return true;
  }
  function rkStart() {
    const lg = league('on'); if (!lg || !lg.on || !lg.on.ser) { X.msg = '진행 중인 시리즈가 없다'; G().render(); return; } if (RK && (RK.lg !== lg || (RK.g && !rkOk(lg)))) { clearTimeout(RK.t); RK = null; }   // 시즌이 바뀌었거나 다른 시리즈면 새로 if (RK && RK.on) return;
    const er = lineupErrs(lg); if (er.length && !rkHeld(lg)) { X.msg = er[0]; G().render(); return; }
    if (!RK || !RK.g) { RK = { lg, L: [] }; if (!rkBegin(lg)) { RK = null; X.msg = '진행 중인 시리즈가 없다'; G().render(); return; } }
    RK.ser = rkSet(lg).mode === 'ser';
    RK.on = 1; if (RK.w) { const w = RK.w; RK.w = null; mgResume(w); return; }
    X.tab = 'bat'; G().App.view = 'x-online'; G().render(); window.scrollTo(0, 0); rkGo(80);
  }
  const rkGo = ms => { if (RK && !RK.t) RK.t = setTimeout(rkTick, ms || 10); };
  function rkTick() {
    if (!RK) return; RK.t = null; if (!RK.on) return; const lg = RK.lg; if (lg !== league('on') || G().App.view !== 'x-online') { RK.on = 0; rkFlush(); return; }
    try {
      if (!RK.g && !rkBegin(lg)) { rkStop(); return; }
      if (RK.hot) { rkHot(); return; }
      const st = rkSet(lg), ms = Mgr.eng.SPD[st.spd][1], r = Mgr.eng.half(lg, RK, rkHl(lg));
      if (r === 'hot') { RK.hot = 1; RK.g.J.hot = { d: RK.dn, at: RK.g.v.log.length }; rkPaint(); RK.t = setTimeout(rkTick, 350); return; }
      if (r === 'done') { rkPaint(); RK.t = setTimeout(() => { if (!RK) return; RK.t = null; rkEnd(); if (RK.ser && lg.on.ser && RK.on) { rkPaint(); rkGo(ms); } else rkStop(); }, ms * 4); return; }
      rkPaint(); RK.t = setTimeout(rkTick, ms);
    } catch (e) { console.error('랭킹전 진행', e); X.msg = '진행하다 문제가 생겨 멈췄다: ' + e.message; lg.on.J = null; RK = null; saveOnly(lg); G().render(); }
  }
  const saveOnly = lg => { X.mode = 'on'; saveLeague(); };
  function rkHot() {
    const lg = RK.lg, g = RK.g, J = g.J, pp = RK.pp, hl = () => rkHl(lg); RK.hot = 0; RK.pp = null; X.mode = 'on';
    mgOpen({ g, lg, d: RK.dn,
      next(w, f) { const k = g.v.log.length; RK.key = k; const d = Mgr.eng.decide(lg, g.v, RK, hl()) || (f && !g.v.done && !g.v.over && g.v.outs < 3 && g.v.batter() ? Mgr.eng.cardOf(g.v, 0) : null); J.hot = d ? { d, at: k } : null; rkSave(); return d; },
      off() { },   // 랭킹전에는 경기 스킵이 없다
      hold(w) { RK.w = w; RK.on = 0; G().App.view = 'x-online'; X.mode = 'on'; X.tab = 'bat'; rkFlush(); G().render(); window.scrollTo(0, 0); },
      back() { J.hot = null; G().App.view = 'x-online'; X.mode = 'on'; X.tab = 'bat'; if (g.v.done) { rkEnd(); if (!(RK.ser && lg.on.ser)) { rkStop(); return; } } G().render(); window.scrollTo(0, 0); rkGo(); } });
    if (pp) mgPitchAt(pp); rkSave();
  }
  function rkEnd() {   // 경기 하나 끝: 기록은 onGameObj의 finish가 남긴다
    const lg = RK.lg, g = RK.g, v = g.v, my = v.mine; g.finish(); lg.on.J = null; RK.g = null; RK.w = null; RK.hot = 0;
    RK.L.unshift({ id: g.id, t: g.title, s: [v.score[my], v.score[1 - my]], o: lgTeamName(lg, v.sides[1 - my].tid) }); const b = lg.cur.myBox[g.id]; if (b && b.opp) RK.L[0].o = b.opp.name; saveOnly(lg);
  }
  function rkStop() {
    const L = RK ? RK.L : [], lg = RK && RK.lg; if (RK) clearTimeout(RK.t); RK = null; G().App.view = 'x-online'; X.mode = 'on'; X.tab = 'bat'; G().render(); window.scrollTo(0, 0); const x = L[0]; if (!x) return;
    const r = x.s[0] > x.s[1] ? 'W' : x.s[0] < x.s[1] ? 'L' : 'T';
    G().$modal.innerHTML = `<div class="overlay" data-act="x-close"><div class="sheet l-sheet l-respop"><div class="tiny muted">${esc(x.t)}</div><h3>경기 결과 — ${{ W: '승리', L: '패배', T: '무승부' }[r]}</h3><div class="l-rpsc"><span>${esc(lg.club.name)}</span><b class="num ${r === 'W' ? 'w' : ''}">${x.s[0]}</b><i>:</i><b class="num ${r === 'L' ? 'w' : ''}">${x.s[1]}</b><span>${esc(x.o)}</span></div><div class="row" style="gap:6px;margin-top:12px"><button class="btn" style="flex:1" data-act="x-on-box" data-v="${esc(x.id)}">박스스코어</button><button class="btn go" style="flex:1" data-act="x-close-btn">확인</button></div></div></div>`;
  }
  const rkBody = () => { const g = RK.g, lg = RK.lg; return `${g ? `<div class="panel m-run">${Mgr.eng.scoreBox(g.v, t => esc(g.v.sides[t].tid === lg.my ? lg.club.name : lg.on.ser ? lg.on.ser.snap.club.name : ''), esc(g.title))}</div>` : ''}${RK.L.length ? `<div class="panel">${RK.L.map(x => `<div class="row small" style="padding:4px 0"><span class="l-badge ${x.s[0] > x.s[1] ? 'W' : x.s[0] < x.s[1] ? 'L' : 'T'}">${x.s[0] > x.s[1] ? '승' : x.s[0] < x.s[1] ? '패' : '무'}</span>&nbsp;<b class="num">${x.s[0]} : ${x.s[1]}</b>&nbsp;<span>vs ${esc(x.o)}</span></div>`).join('')}</div>` : ''}`; };
  function rkPaint() { const el = document.getElementById('x-rk'); if (el && RK) el.innerHTML = rkBody(); }
  const rkView = () => `<div class="l-wrap"><div class="l-prog"><button class="btn l-play" data-act="x-rk-stop">⏸ 멈추기</button><button class="btn" data-act="x-rk-spd">${Mgr.eng.SPD[rkSet(RK.lg).spd][0]}</button></div><div class="panel m-load"><div class="l-ball">⚾</div><b>경기 진행 중…</b><div class="l-load-bar"><i></i></div></div><div id="x-rk">${rkBody()}</div></div>`;
  function rkBar(lg, dis, gi, where) {
    const st = rkSet(lg), h = rkHeld(lg); if (h) dis = '';
    return `<div class="l-prog" style="position:static;padding-bottom:0;background:none"><button class="btn go l-play" data-act="x-rk-go" ${dis}>${h ? '▶ 하던 경기 이어서' : `▶ ${gi}차전 시작 <span class="l-play-m">${where}${st.mode === 'ser' ? ' · 시리즈 진행' : ''}</span>`}</button><button class="btn l-mode" data-act="x-rk-modes">▾</button></div>`;
  }
  function rkModes() {
    const st = rkSet(league('on')), seg = (k, O) => `<div class="seg" style="margin-top:6px">${Object.entries(O).map(([v, x]) => `<button class="${(k === 'hl' ? rkHl(league('on')) : st[k]) === v ? 'on' : ''}" data-act="x-rk-set" data-k="${k}" data-v="${v}">${x[0]}</button>`).join('')}</div>`;
    G().$modal.innerHTML = `<div class="overlay" data-act="x-close"><div class="sheet l-sheet"><h3>진행 방식</h3>${Object.entries(RK_MODE).map(([k, [n, d]]) => `<button class="l-mrow${st.mode === k ? ' on' : ''}" data-act="x-rk-set" data-k="mode" data-v="${k}"><b>${n}</b><span class="tiny muted">${d}</span></button>`).join('')}<h4>하이라이트 횟수</h4>${seg('hl', RK_HL)}<h4>점수 넘어가는 속도</h4>${seg('spd', Mgr.eng.SPD)}<button class="btn block" data-act="x-close-btn" style="margin-top:12px">닫기</button></div></div>`;
  }
  window.addEventListener('pagehide', rkFlush); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') rkFlush(); });
  function mgOpen(o) {   // o: { g, lg, d, next(w) → 이어지는 승부처 | null, back(toBox), off() }
    const lg = o.lg, g = o.g, tc = tid => tid === lg.my ? lg.club.color : tid === M.OPP ? ((lg.on && lg.on.ser && lg.on.ser.snap.club.color) || '#3d4a5c') : ((lg.teams.find(x => x.id === tid) || {}).color || '#3d4a5c');
    { const U = lg.club.uni || UNI_DEF, myHome = g.v.sides[1].tid === lg.my, us = uniSide(U, myHome ? 'home' : 'away'), col = kitCols(U, myHome ? 'home' : 'away') || uniCols(us.id, lg.club.color, us.pat, us.acc); X.uniMap = { [lg.club.color + 'H']: col, [lg.club.color + 'A']: col }; palCache.clear(); }
    X.watch = { g, lg, speed: 'normal', paused: true, alerts: false, hl: true, card: null, cardKey: g.v.log.length, inHL: false, quick: false, timer: null, alertTxt: '', colors: [tc(g.v.sides[0].tid), tc(g.v.sides[1].tid)], seen: g.v.log.length, anim: null, raf: null, ctl: null, mg: o };
    mgShow(X.watch, o.d); G().App.view = 'x-watch'; G().render(); window.scrollTo(0, 0);
  }
  function mgShow(w, d) {   // 감독 지시 카드 · 공마다 고르기를 켰으면 공 하나하나
    w.mgAt = w.g.v.log.length; w.mgD = d; w.ctl = { mode: 'hl' }; if (d) playStart(w, d); else w.paused = false;   // d 없음: 모두 진행 — 보기만 한다
  }
  // 감독 지시 [키, 아이콘, 이름, 효과, 공 주문, 조건]: 주문은 공 계산(Life.pjPA)이 그대로 읽는다. eng = 타석 전체에 걸리는 작전(첫 공 전에만)
  //   공격 t 타격 방식 · lk 노리는 공 · s2 2스트라이크 뒤 방식 / 수비 tt 볼 배합 방식 · pit 구종(F 직구 · B 변화구) · crs 코스 · zs 존 안(S)/밖(B) · z2 2스트라이크 뒤
  //   2026-12-24 (사용자 요청): 인생모드처럼 여러 개를 겹쳐 고른다. 일곱째 값 = 묶음 (같은 묶음에서는 하나만) · solo = 그것 하나만 (고르면 바로 진행)
  const MG_OFF = [
    ['타격 방식', [['power', '💥', '강공', '장타↑ 삼진↑', { t: 'power' }, '', 't'], ['contact', '🎯', '컨택', '삼진↓ 장타↓', { t: 'contact' }, '', 't'], ['wait', '👀', '공 고르기', '볼넷↑ 투구 수↑', { t: 'wait' }, '', 't'], ['short', '✂️', '2스트라이크 뒤 짧게', '몰리면 맞히는 데 집중', { s2: 'contact' }, '', 's2']]],
    ['노리는 구종', [['first', '⚡', '초구 직구', '첫 공부터 적극적으로', { lk: 'F', one: 1 }, 'first', 'p'], ['ahead', '🚀', '직구', '빠른 공에 강하게', { lk: 'F' }, '', 'p'], ['brk', '🌀', '변화구', '떨어지는 공에 맞춘다', { lk: 'B' }, '', 'p']]],
    ['노리는 코스', [['pull', '↖️', '몸쪽', '당겨친다', { z: 'in' }, '', 'h'], ['oppo', '↗️', '바깥쪽', '밀어친다', { z: 'out' }, '', 'h'], ['high', '⬆️', '높은 공', '뜬공·장타', { z: 'high' }, '', 'v'], ['lowb', '⬇️', '낮은 공', '걷어친다', { z: 'low' }, '', 'v']]],
    ['주자 작전 (고르면 바로 진행)', [['bunt', '🏏', '희생번트', '주자 한 베이스', { eng: 'bunt' }, 'bunt', 'solo'], ['steal', '👟', '도루', '한 베이스 더', { eng: 'steal' }, 'steal', 'solo'], ['hitrun', '🏃', '히트앤런', '주자 먼저 출발', { eng: 'hitrun', t: 'contact' }, 'hitrun', 'solo']]],
  ];
  const MG_DEF = [
    ['승부 방식', [['zone', '🎯', '존 안 승부', '볼넷↓ 맞으면 세다', { zs: 'S' }, '', 'zs'], ['edge', '📐', '유인구', '헛스윙↑ 볼넷↑', { zs: 'B' }, '', 'zs'], ['weak', '⚾', '맞혀 잡기', '땅볼·병살↑ 삼진↓', { tt: 'weak' }, '', 't'], ['nohr', '🛡️', '장타 경계', '홈런↓ 볼넷↑', { tt: 'nohr' }, '', 't'], ['slow', '🐢', '완급 조절', '타이밍 뺏기', { tt: 'slow' }, '', 't'], ['fin', '🎣', '2스트라이크 뒤 유인구', '카운트 잡고 결정구', { z2: 'B' }, '', 'z2']]],
    ['구종', [['fast', '🔥', '직구 위주', '힘으로 누른다', { pit: 'F' }, '', 'p'], ['brk', '🌀', '변화구 위주', '타이밍을 흔든다', { pit: 'B' }, '', 'p']]],
    ['코스', [['ins', '▶', '몸쪽', '몸쪽에 붙인다', { z: 'in' }, '', 'h'], ['out', '◀', '바깥쪽', '멀리 던진다', { z: 'out' }, '', 'h'], ['high', '⬆️', '높게', '헛스윙을 노린다', { z: 'high' }, '', 'v'], ['low', '⬇️', '낮게', '땅볼을 노린다', { z: 'low' }, '', 'v']]],
    ['수비 작전', [['in', '⏩', '전진수비', '홈에서 승부', { eng: 'in' }, 'in', 'e'], ['guard', '👁️', '주자 견제', '도루 막기', { eng: 'guard' }, 'guard', 'e'], ['ibb', '🚶', '고의사구', '1루 채우기 · 바로 진행', { eng: 'ibb' }, 'ibb', 'solo']]],
  ];
  const mgAll = P => (P.off ? MG_OFF : MG_DEF).flatMap(x => x[1]), mgSel = (P, v) => mgAll(P).filter(c => (P.sel || []).indexOf(c[0]) >= 0 && mgOk(v, c[5]));
  function mgTap(k) {   // 카드 하나 켜고 끄기
    const w = X.watch, P = w && w.play; if (!P || !w.mg || w.ppA) return; const L = mgAll(P), c = L.find(x => x[0] === k); if (!c || !mgOk(w.g.v, c[5])) return;
    if (c[6] === 'solo') { mgPick(k); return; } const S0 = (P.sel || []).filter(q => { const y = L.find(x => x[0] === q); return y && y[6] !== c[6]; }); P.sel = (P.sel || []).indexOf(k) >= 0 ? S0 : S0.concat([k]);
    const y0 = window.scrollY; G().render(); window.scrollTo(0, y0);
  }
  const mgOk = (v, k) => { const b = v.base, o = v.outs, f = !v.pendPA; return !k || (f && (k === 'first' ? true : k === 'bunt' ? o < 2 && !!(b[0] || b[1]) : k === 'steal' ? o < 2 && !!((b[0] && !b[1]) || (b[1] && !b[2])) : k === 'hitrun' ? !!b[0] && o < 2 : k === 'guard' ? !!(b[0] || b[1]) : k === 'in' ? !!b[2] && o < 2 : k === 'ibb' ? !!(b[1] || b[2]) && !b[0] : true)); };
  // 주자에게 내리는 지시 (2026-12-23 사용자 요청 · 리그모드): '' 지침대로 · steal 도루 · hold 뛰지 않기. 도루를 물어보는 카드(d.run)에서는 고르면 바로 진행
  function mgRun(k) {
    const w = X.watch, P = w && w.play; if (!P || !w.mg || w.ppA || P.pp.seq.length) return;
    if (k === 'full') { P.d.run = 0; G().render(); return; }
    if (k === 'hitrun') { P.d.run = 0; mgPick('hitrun', 1); return; }
    P.run = k; if (P.d.run) { P.d.run = 0; mgPick('ai', 1); } else G().render();
  }
  function mgPick(k, all) {
    const w = X.watch, P = w && w.play; if (!P || !w.mg || w.ppA) return; const v = w.g.v, each = !all && !!pxS().each;
    if (k === 'time') { playGo(w, 'time'); return; }
    const pk = k === 'ai' ? [] : k === 'go' ? mgSel(P, v) : mgAll(P).filter(c => c[0] === k && mgOk(v, c[5])); if (k === 'go' && !pk.length) k = 'ai';
    const o = Object.assign({}, ...pk.map(c => c[4])), zo = pk.map(c => c[4].z).filter(Boolean).join('+'); if (P.off) o.lk = [o.lk, zo].filter(Boolean).join('|'); else o.crs = zo || (o.tt === 'nohr' ? 'low' : '');
    if (!P.pp.seq.length && !w.lg.on) {   // 리그모드: 주자 지시 · 내가 고른 작전은 개인 지침보다 먼저
      let n = 0; const push = c => { v.ctl.cmds.push(c); n++; };
      if (P.off && P.run === 'hold') push({ type: 'hold' }); if (P.off && P.run === 'steal' && !o.eng && !v.mid && mgOk(v, 'steal')) push({ type: 'tac', v: 'steal' });
      if (k !== 'ai') push({ type: 'noind' }); if (n && v.apply) v.apply();
    }
    if (o.eng && !P.pp.seq.length) { v.ctl.cmds.push({ type: 'tac', v: o.eng }); if (v.apply && (o.eng !== 'steal')) v.apply(); }
    const pc = v.cur[1 - v.half], ars = pc && pc.p ? Life.pjArs(pc.p, wKey(w)) : [], bk = ars.slice(1);
    const q = P.off ? k === 'ai' && !w.lg.on ? { t: null, lk: '' } : { t: o.t || '', lk: o.lk || '', s2: o.s2 } : k === 'ai' ? { auto: 1, tt: w.lg.on ? '' : null } : { pit: o.pit === 'F' ? ars[0] || '' : o.pit === 'B' ? bk[P.pp.seq.length % Math.max(1, bk.length)] || '' : '', crs: o.crs || '', zs: o.zs || '', z2: o.z2, tt: o.tt || '', foc: each ? undefined : 1 };
    if (w.lg.on && k !== 'ai') { P.picked = 1; w.pk = 1; }   // 랭킹전 직접 플레이 뱃지
    P.stage = 'pitch'; P.ord = k; P.pp.wait = each; P.pp.until = null; P.pp.seq.push(q); if (o.one && !each) P.pp.seq.push({ t: o.t || '', lk: zo, s2: o.s2 });
    playStep(w);
  }
  function mgCardHTML(w) {
    const c = w.play; if (!c) return '';
    const v = w.g.v, off = v.half, def = 1 - off, H = v.pendPA, bx = H && H.bid ? (v.order[off] || []).find(x => x.p && x.p.id === H.bid) : v.batter(), bp = bx && bx.p, each = !!pxS().each, n = H ? H.n : 0, lastQ = H && H.pit && H.pit.length ? H.pit[H.pit.length - 1] : null, SL = mgSel(c, v), card = ([k, ic, t, fx]) => `<button class="btn m-card${SL.some(x => x[0] === k) ? ' on' : ''}" data-act="x-mg-o" data-v="${k}"><span>${ic}</span><b>${t}</b><i>${fx}</i></button>`, pc = v.cur[def], pp = pc && pc.p, BL = bp && v.bat[off].get(bp.id), o = p => p ? M.dispOvr(p.r, p.pos) : '';
    const ars = pp && window.Life ? Life.pjArs(pp, wKey(w)) : [];
    const lg9 = !w.lg.on && window.Mgr, inT = p => lg9 && p && w.g.J ? Mgr._t.indTxt(w.g.J.ind, p.id) : '', rn = lg9 && c.off && !n && v.runner ? v.runner() : null, rI = rn && inT(rn.p), rOk = rn && (rn.ok >= 0.82 ? '성공 가능성 높음' : rn.ok >= 0.72 ? '해 볼 만함' : rn.ok >= 0.62 ? '반반보다 조금 높음' : '위험함'), rH = rn ? `<b>${rn.from + 1}루 주자 ${esc(rn.p.name)}</b> <span class="tiny muted">주루 ${Sim.disp(rn.p.r.spd)}</span> · ${rOk}${rI ? `<div class="tiny muted">지침: ${esc(rI)}</div>` : ''}` : '';
    if (c.d.run && rn) { const rb = (k, ic, t, fx) => `<button class="btn m-card" data-act="x-mg-r" data-v="${k}"><span>${ic}</span><b>${t}</b><i>${fx}</i></button>`; return `<div class="l-ctl l-tacw"><div class="x-sit-tag">👟 도루 기회</div><div class="m-ask"><b>뛸까?</b><div class="small">${rH}${rI ? "" : "<br>"}타자 <b>${esc(bp ? bp.name : '')}</b> · 투수 <b>${esc(pp ? pp.name : '')}</b></div></div><div class="m-cards">${rb('steal', '👟', '도루 시도', '다음 루를 노린다')}${mgOk(v, 'hitrun') ? rb('hitrun', '🏃', '히트앤런', '주자 먼저 출발') : ''}${rb('hold', '✋', '뛰지 않기', '타자에게 맡긴다')}${rb('', '🤖', '맡기기', '알아서 판단한다')}</div><button class="btn l-navy block" data-act="x-mg-r" data-v="full" style="margin-top:8px">타자 작전까지 고르기 ›</button></div>`; }
    const rRow = rn ? `<div class="m-runq"><div class="small">${rH}</div><div class="seg">${[['', '알아서'], ['steal', '👟 도루'], ['hold', '✋ 대기']].map(([k, t]) => `<button class="${(c.run || '') === k ? 'on' : ''}" data-act="x-mg-r" data-v="${k}">${t}</button>`).join('')}</div></div>` : '', iB = inT(bp), iP = inT(pp);
    return `<div class="l-ctl l-tacw"><div class="x-sit-tag ${c.d.lvl >= 2 || c.d.trouble ? 'alarm' : ''}">${c.d.ev ? '⚾ 작전 지시' : '⚡ 승부처'}</div>
      <div class="m-ask"><b>${n ? `${n + 1}구째 (${H.bc}-${H.sc}), 다음 지시는?` : c.off ? '어떤 작전을 낼까?' : '어떻게 막을까?'}</b><div class="small">타자 <b>${esc(bp ? bp.name : '')}</b> <span class="tiny muted">OVR ${o(bp)}${BL && BL.PA ? ` · 오늘 ${BL.AB}타수 ${BL.H}안타` : ''}</span>${c.off && iB ? `<div class="tiny muted">지침: ${esc(iB)}</div>` : '<br>'}투수 <b>${esc(pp ? pp.name : '')}</b> <span class="tiny muted">OVR ${o(pp)}${pc ? ` · ${(pc.line.NP || 0) + n}구 ${pc.line.R || 0}실점` : ''}</span>${ars.length ? `<div class="tiny muted">구종: ${esc(ars.join(' · '))}</div>` : ''}${!c.off && bp ? `<div class="tiny">타자 성향: <b>${esc(Life.pjTxt(bp, wKey(w)))}</b></div>` : ''}${!c.off && iP ? `<div class="tiny muted">지침: ${esc(iP)}</div>` : ''}${lastQ ? `<div class="tiny">앞 공: <b>${esc(lastQ.t)} ${lastQ.v}km</b> · ${PP_KO[lastQ.k] || ''}</div>` : ''}</div></div>
      <div class="seg m-each"><button class="${each ? '' : 'on'}" data-act="x-mg-pp" data-v="0">타석 내내 같게</button><button class="${each ? 'on' : ''}" data-act="x-mg-pp" data-v="1">공마다 다르게</button></div>${rRow}
      <div class="m-cards">${card(['ai', '🤖', '선수에게 맡김', each ? '이 공은 알아서' : '이 타석은 알아서'])}${n ? '' : card(['time', '🔁', c.off ? '대타 · 대주자' : '투수 · 수비 교체', '바꾼 뒤 다시 지시'])}</div>
      ${(c.off ? MG_OFF : MG_DEF).map(([t, L]) => { const S0 = L.filter(x => mgOk(v, x[5]) && !(rn && x[0] === 'steal')); return S0.length ? `<div class="m-ct">${t}</div><div class="m-cards">${S0.map(card).join('')}</div>` : ''; }).join('')}
      <div class="m-goq"><div class="tiny">${SL.length ? `고른 지시: <b>${esc(SL.map(x => x[2]).join(' + '))}</b>` : '여러 개를 겹쳐 고를 수 있다 (예: 몸쪽 + 낮은 공)'}</div><button class="btn go block" data-act="x-mg-o" data-v="go" ${SL.length ? '' : 'disabled'}>▶ 이대로 지시</button></div>
      ${n ? `<button class="btn l-navy block" data-act="x-pp" data-v="auto" style="margin-top:8px">⏭ 이 타석 남은 공은 맡기기</button>` : ''}</div>`;
  }
  // 장면이 끝났다: 이어지는 승부처가 있으면 바로, 없으면 점수판으로
  function mgStep(w) {
    if (!w.mg || w.play || w.card || w.g.v.done) return false; const again = w.stl; w.stl = 0;
    if (again && !w.g.v.over && w.g.v.outs < 3) { const d = w.mg.next(w, 1); if (d) { mgShow(w, d); w.note = w.stN; G().render(); return true; } }   // 도루 장면 뒤: 바뀐 주자로 다시 지시
    if (!w.g.v.log.slice(w.mgAt).some(e => e.pa || e.kind === 'inn')) return false;
    const d = w.mg.next(w); if (d) { mgShow(w, d); G().render(); return true; }
    if (w.mg.all && w.mg.all()) { w.mgAt = w.g.v.log.length; return false; }   // 모두 진행: 이 화면 그대로 다음 타석
    mgBack(w); return true;
  }
  function finishPlay(w) { const P = w.play; P.pp.wait = false; if (P.pp.me === 'p') P.pp.seq.push({ auto: 1 }); else if (!P.pp.seq.length) P.pp.seq.push({ t: '', lk: '' }); const n0 = w.g.v.log.length; Life.pjExt({ pp: P.pp, key: wKey(w) }); if (!P.armed) { P.armed = 1; w.g.v.ctlPA = () => { const ok = !!(w.play && w.play.armed === 1); if (ok) w.play.armed = 2; return ok; }; } for (let i = 0; i < 60; i++) { const r = w.g.it.next(); if (w.g.v.log.slice(n0).some(e => e.pa) || r.done || w.g.v.done) break; } playOff(w); w.cardKey = w.g.v.log.length; }
  // 경기 도중 나가기 (2026-12-23): 화면을 그대로 들고 있다가 [하던 경기 이어서]를 누르면 멈춘 공부터 다시 연다
  function mgHold(w) { clearTimeout(w.timer); w.timer = null; if (w.raf) { cancelAnimationFrame(w.raf); w.raf = null; } w.uni = X.uniMap; w.heldAt = performance.now(); X.watch = null; closeSheet(); w.mg.hold(w); }
  function mgResume(w) {
    const dt = performance.now() - (w.heldAt || performance.now()); if (w.anim) w.anim.start += dt; if (w.ppA) w.ppA.start += dt;
    X.uniMap = w.uni || {}; palCache.clear(); X.watch = w; G().App.view = 'x-watch'; G().render(); window.scrollTo(0, 0);
  }
  function mgFin(w) { if (w.play) finishPlay(w); playOff(w); }   // 나간 채로 경기 스킵: 하던 타석까지 마무리
  function mgPitchAt(pp) {   // 새로고침 뒤 이어서: 공을 고르던 타석 중간으로
    const w = X.watch, P = w && w.play, H = w && w.g.v.pendPA; if (!P || !H) return; const n = H.pit ? H.pit.length : 0;
    Object.assign(P, { pp, armed: 2, stage: 'pitch', H, last: n ? H.pit[n - 1] : null, shownN: n }); G().render();
  }
  function mgBack(w, toBox, exit) {   // exit: 경기 도중 나가기
    if (exit && w.mg.hold && !w.g.v.done) { mgHold(w); return; }
    const ask = !!(w.card || (w.play && w.play.stage === 'plan')); if (w.play && !(exit && ask)) finishPlay(w); clearTimeout(w.timer); w.timer = null; playOff(w); if (w.raf) { cancelAnimationFrame(w.raf); w.raf = null; } X.watch = null; w.mg.back(toBox, exit, ask); }

  return { teamTable, mgOpen, mgResume, mgFin, mgPitchAt, _i: { cardSheet: myCareerSheet, league, setLeague, saveLeague, vault, saveVault, lgLineupTab, lgCards, lgLeagueTab, lgHist, calHTML, newsHTML, psHTML, boxSheet, sheet, closeSheet, msgBox, lineupErrs, lgTeamName, lgName, gameLabel, keepMgr, avOf, luRoleMap, legendStat, clubBookHTML, histPanel, lgFake, drawAvatars, MODE, uniSw, UNI_DEF, batLine, pitLine, clubSet, clubMake }, extWatch, view, after, retirePanel, restorePanel, boxSheet, gfx, fieldHTML, _x: X, _st: ST, _reload() { ST.lg = undefined; ST.on = undefined; } };
})();
window.ModesUI = ModesUI;
