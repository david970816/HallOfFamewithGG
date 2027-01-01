// 골글 들고 명전으로 — 확장판 엔진 (선수 보관함 · 리그모드 · 온라인모드 베타)
// 화면(modes-ui.js)과 분리. 모든 경기는 (시즌 시드, 경기 ID)로 난수를 만들어서
// 월별로 진행하든 한 번에 진행하든, 같은 경기를 다시 돌려도 결과가 똑같다.
const Modes = (function () {
  'use strict';
  const DATA = (typeof GAME_DATA !== 'undefined') ? GAME_DATA : require('./data.js');
  const S = (typeof Sim !== 'undefined') ? Sim : require('./sim.js');
  const I = S._internal;

  // ================================================================
  // 확장판 밸런스 상수 (여기만 고치면 된다)
  // ================================================================
  const MB = {
    vaultPerPos: 3,             // 포지션별 보관 슬롯 (불펜·마무리는 vaultCap)
    vaultCap: { SP: 6, RP: 7, CL: 2 }, // 선발 6(그중 5명 로테이션) · 불펜 7(그중 5명 라인업) · 마무리 2
    regInn: 11,                 // 정규시즌 연장 한도 (넘으면 무승부)
    postInn: 15,                // 포스트시즌 연장 한도
    spPullRuns: 6,              // 선발이 이만큼 실점하면 (2이닝 이상 던졌을 때) 강판
    relOuts: { CL: 3, SU: 3, MR: 6, LR: 9, WN: 4, OP: 2 },   // 구원 투수 한 번 등판 최대 아웃 (WN 승리조 · OP 원포인트: 리그·인생모드 불펜 역할)
    relRunsPull: 3,             // 구원이 한 번 등판에서 이만큼 실점하면 교체
    defK: 0.0016,               // 팀 수비 점수 1당 인플레이 안타 확률 변화
    dpZ: { SS: 0.88, '2B': 0.88, '3B': 0.68, '1B': 0.34, P: 0.55, d: 0.95, fc: [0.8, 0.4] },   // 빌드 117 (사용자 요청): 병살은 타구 자리로 — 유격수·2루수 정면이면 대부분 병살, 옆으로 멀거나(d) 1루 쪽이면 줄고, 못 엮으면 선행 주자를 잡는다(fc)
    dpGO: 0.45, fcGO: 0.3, fcGO2: 0.6, fcH: 0.5,      // 73차: 1루 주자 있고 2아웃 전 땅볼 → 병살 확률(타자 주루로 조금 달라짐) · 병살 아니면 야수 선택(선행 주자 아웃) 확률
    sbK: 4.6,                  // 72차: 5.5 → 4.6 (도루 시도 곡선을 올려서) · 도루 시도: 1루 주자가 타석마다 (원작 600타석당 시도 수 / 600) × sbK 확률로 뛴다
    // 타자·투수 맞대결 보정: 원작은 타자·투수를 따로 계산해서, 맞대결로 곱하면 공격이 조금 세진다 → 리그 평균을 KBO 수준으로
    tune: { bb: 0.93, k: 1.04, hr: 0.8, babip: 0.955 },
    tuneLife: { bb: 0.95, k: 0.98, hr: 0.84, babip: 1.022, hp: 0.2, kp: 0.07 },   /* kp = 구위·변화구가 아주 좋은 선발의 삼진을 더 (탈삼진왕 200개가 몇 년에 한 번 · 사용자 요청) */   // 2026-12-24 (사용자 요청): 타격을 조금 더 올리고, hp = 화면 파워 80대 후반~95 타자의 홈런을 더 (95부터 갑자기 뛰던 것을 완만하게)
    // 이전 값 { bb: 0.93, k: 1.0, hr: 0.86, babip: 0.995 } — 빌드 102 (사용자 요청): 인생모드 프로 리그는 타저투고라 타격을 올렸다 (.255·3.80 → .27·4.4 안팎, 실제 KBO 최근 3년 수준). 랭킹전은 그대로
    // 자기 포지션이 아닌 곳을 맡을 때 감점 (내부 눈금). 같은 내야끼리는 절반
    offPos: { def: 20, arm: 12, bat: 3, catcher: 30, rpAsSp: 12 },
    league: { games: 144, teams: 10 },
    // 온라인모드: 리그모드와 같은 10팀 144경기. 다른 9팀은 유저 구단 (베타: 가상 유저가 키운 선수 몇 명을 보유)
    online: { userCards: [4, 8], userBase: [60, 78] },   // 가상 유저 구단당 보관함 선수 수 · 능력 (내부 눈금)
    plat: { same: { bb: 0.94, k: 1.08, hr: 0.88, babip: 0.98 }, opp: { bb: 1.03, k: 0.97, hr: 1.05, babip: 1.01 } },   // 좌우 상성: 같은 손 타자 불리 · 반대 손 유리
    homeAdv: 0.02,   // 홈 어드밴티지: 홈 타자 볼넷·홈런 +2% 삼진 −2%, 원정은 반대
    // 작전 카드 효과 (다음 한 타석, 곱하기): k 삼진 · bb 볼넷 · hr 홈런 · babip 인플레이 안타 · dp 병살 · np 투구 수
    // 개인 수비 (사용자 요청): 인플레이 타구마다 방향(당겨치기·밀어치기)·종류(땅볼·라이너·뜬공·내야 뜬공)를 정하고, 그 구역 담당 수비수의 수비·발(범위)·어깨와 타구가 기본 자리에서 얼마나 먼지로 안타↔아웃을 바꾼다. 리그 평균은 그대로 두고 개인 차만 나오게 (평균 능력 = 기준점) [기본값 M9]
    fld: { on: true, pull: 9, sd: 21, ty: [0.44, 0.21, 0.35], pop: 0.15, A: 1.3, dN: 1.1, B: 0.55, C: { def: 55, spd: 55, arm: 55 }, ld: 0.6, xbA: 0.9, xbB: 0.5, xbK: 1.33, gDbl: 0.3, mMin: 0.45, mMax: 2, pP: 0.4, pC: 40 },   // pP 가운데 땅볼을 투수가 잡을 확률 · pC 투수 수비 기준 (리그 투수 수비 20은 '값 없음'으로 보고 기준값으로)
    // 포수 리드 (사용자 요청): 수비 팀 포수 수비 → 투수 능력이 더 살아난다 (투수 비율을 거듭제곱으로 키운다) + 프레이밍(삼진 +, 볼넷 −). c0 = 리그 주전 포수 평균 수비, 100당 [기본값 M9]
    // 주자 묶기 (사용자 요청 · 인생모드 내 등판): v.hold = 'pk' 견제 자주 · 'qm' 퀵모션. 도루 시도·성공 배율, 견제사 확률(1루 주자, 타석마다), 대가(볼넷·삼진·인플레이 안타 배율) [기본값 M9]
    hold: { pk: { att: 0.6, ok: 0.92, po: 0.035, bb: 1.04 }, qm: { att: 0.8, ok: 0.85, k: 0.96, babip: 1.02 } },
    cat: { c0: 61, amp: 1.5, fr: 0.25, lim: 0.3 },
    arm: { sbS: 0.35, sbA: 0.5, of: [0.3, 0.25, 0.2] },   // 어깨: 포수 어깨 80이면 도루 성공 ×0.9 · 시도 ×0.85, 외야 어깨 80이면 홈인·3루행 −6-9%p [기본값 M9]
    tacs: {
      out: { k: 1.05, bb: 1.08, hr: 0.88 }, ins: { k: 1.03, babip: 0.97, hr: 1.05 }, low: { hr: 0.75, babip: 1.02, dp: 1.5 }, high: { k: 1.1, hr: 1.15 },
      slow: { k: 1.06, bb: 1.04, np: 1.1 }, weak: { babip: 0.95, k: 0.92, dp: 1.4, np: 0.9 }, edge: { k: 1.08, bb: 1.15, np: 1.15 }, nohr: { hr: 0.7, bb: 1.1 }, guard: {},
      power: { hr: 1.15, k: 1.08 }, oppo: { k: 0.92, hr: 0.85, babip: 1.03 }, pull: { hr: 1.1, babip: 0.98 }, wait: { bb: 1.2, k: 1.08, np: 1.2 }, first: { bb: 0.7, k: 0.9, np: 0.6 }, contact: { k: 0.85, hr: 0.8, np: 1.15 },
    },
    ind: { p: 0.5, bunt: 0.4, go: [1.8, 6], stay: 0.2 },   // 개인 지침 (리그모드): p 타석마다 지침대로 할 확률 · bunt 번트 기회에 댈 확률 · go 도루 시도 ×1.8 + 6(600타석당) · stay ×0.2
    // 주전 휴식: 정규시즌에 주전 타자가 가끔 쉬고, 그 자리에 맞는 후보가 나간다 (맞는 후보가 없으면 쉬지 않는다). 포수는 더 자주. 포스트시즌엔 안 쉰다
    rest: { bat: 0.04, C: 0.08 },   // 경기당 휴식 확률 (주전 약 6경기 · 포수 약 11경기)
    inj: { bat: 0.0005, pit: 0.001, mg: 2.7, tj: 0.00008 },   // 부상: 출전 타자 경기당 0.05%, 등판 투수 0.1%(투구 수 많을수록 조금 더) — mg: 감독 모드 배수 (내 구단 한 시즌 3~4번쯤)
    np: { spBase: 90, spSta: 0.6, rp: 30 },   // 투구 수: 선발 교체 목표 = 90 + (체력−50)×0.6 (±), 구원은 30구 안팎
    sub: { phInn: 7, phGap: 3, phK: 1.0, defInn: 8, defGap: 3 },   // 대타: 7회부터 · 3점 차 이내 지거나 동점 · 타격이 더 나은 후보 / 대수비: 8회부터 1~3점 앞설 때 수비가 +3(내부) 이상 좋은 후보
    // 빌드 115 (사용자 요청): 타구마다 떨어지는 자리를 정하고, 구역(발 · 수비)이 넓어 가장 잘 닿는 선수가 처리한다. 빠른 중견수는 느린 좌익수 구역까지 메운다
    //   nI · nO: 내야 옆으로 · 외야 거리 기준, rI · rO: 발 1당 구역 넓이, defC: 평균 팀 수비 배수, sp: 호수비 표시, asst: 외야수 홈 송구로 주자를 잡을 확률, menK: 득점권에서 멘탈 효과를 키우는 배수
    zone: { nI: 10.9, nO: 24, rI: 0.003, rO: 0.006, rD: 0.003, defC: 0.93, sp: { d: 0.74, a: 0.25, k: 40 }, asst: [0.055, 0.22], menK: 1.6 },
    er2: { c: 57, d: 30, a: 1.03, thr: 0.52, pop: 0.6 },   // 실책: 포구(수비) · 송구(어깨 70% + 수비 30%, 땅볼만). 57에서 멀어질수록 크게 갈린다
    err: { base: 0.032, k: 60 },   // 실책: 인플레이 아웃 타구 중 기본 3.2%가 실책, 야수 평균 수비(내부)가 60보다 낮을수록 늘고 높을수록 준다
    cond: { use: 8, perOut: 5, perPitch: 0.9, recBase: 18, recSta: 0.12, minRel: 35, tired: [[70, 0], [50, 2.5], [30, 5], [0, 8]] },   // tired: [체력 이상, 감소량(내부 눈금)] — 70 이상 없음, 50~69 약 −3, 30~49 약 −6, 30 미만 약 −10 (화면 눈금)   // 투수 체력: 등판 기본 소모 + 아웃당 소모(체력 능력치가 높을수록 덜), 하루 회복(기초 + 체력 능력치 비례), 불펜 등판 최소 체력
  };

  // ================================================================
  // 난수 (경기 ID별)
  // ================================================================
  function hash(str) { let h = 2166136261 >>> 0; str = String(str); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function makeRng(seed) {
    let s = seed >>> 0;
    const f = function () {
      let t = (s = (s + 0x6D2B79F5) >>> 0);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.int = (a, b) => a + Math.floor(f() * (b - a + 1));
    f.range = (a, b) => a + f() * (b - a);
    f.chance = p => f() < p;
    f.pick = a => a[Math.floor(f() * a.length)];
    f.gauss = () => { let u = 0; while (u === 0) u = f(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * f()); };
    f.shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    return f;
  }
  const rngFor = (seed, key) => makeRng(hash(seed + '|' + key));
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // ================================================================
  // 포지션
  // ================================================================
  const BAT_POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
  const VAULT_POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH', 'SP', 'RP', 'CL'];   // 마무리(CL)는 따로 보관 — 경기에서는 불펜(RP)으로 계산
  const POS_KO = { C: '포수', '1B': '1루수', '2B': '2루수', '3B': '3루수', SS: '유격수', LF: '좌익수', CF: '중견수', RF: '우익수', OF: '외야수', DH: '지명타자', SP: '선발투수', RP: '불펜투수', CL: '마무리', SU: '셋업', MR: '중간계투', TW: '이도류' };
  const simPos = p => (p === 'LF' || p === 'CF' || p === 'RF') ? 'OF' : p === 'CL' ? 'RP' : p;
  // 이 선수가 그 자리를 '자기 포지션'으로 맡을 수 있나 (외야도 좌·중·우 정확히 같아야 함, DH는 누구나, 마무리는 불펜)
  //   포지션 훈련 (2026-12-23 사용자 요청 · 리그모드): p.mp = { 자리: 익숙함 0~100 }. 20부터 출전할 수 있고, 80부터 제 포지션처럼 본다
  const MPOS = { use: 20, own: 80 }, famOf = (p, slot) => (p && p.mp && p.mp[slot]) || 0;
  const ownPos = (p, slot) => slot === 'DH' || (p.pos === 'CL' ? 'RP' : p.pos) === (slot === 'CL' ? 'RP' : slot);
  function natural(p, slot) { return ownPos(p, slot) || famOf(p, slot) >= MPOS.use; }   // 2026-12-24: 훈련으로 출전할 수 있게 된 자리면 경기 중 교체에서도 쓴다
  // 포지션 불일치: 자기 포지션이 아닌 자리를 맡으면 그 경기 능력치가 떨어진다
  //   수비·어깨가 크게, 타격(컨택·파워·선구안)도 조금. 같은 내야끼리·같은 외야끼리는 절반, 포수는 더 크게.
  //   투수는 선발·불펜·마무리 어느 자리든 감점 없음 (73차)
  const GRP = { C: 'C', '1B': 'IF', '2B': 'IF', '3B': 'IF', SS: 'IF', LF: 'OF', CF: 'OF', RF: 'OF', OF: 'OF', DH: 'DH' };
  function offPenalty(p, slot) {
    if (!p || !slot || p.common) return null;
    const O = MB.offPos;
    if (slot === 'SP') return null;   // 73차: 투수는 어느 자리든 감점 없음 (선발·불펜 차이는 원래 체력 능력치로)
    if (slot === 'RP' || slot === 'CL' || slot === 'SU' || slot === 'MR' || ownPos(p, slot)) return null;
    const fam = famOf(p, slot);
    if (fam) { const f = (slot === 'C' ? 1 : GRP[p.pos] && GRP[p.pos] === GRP[slot] ? 0.5 : 1) * (1 - Math.min(100, fam) / 100), n = v => -Math.round(v * f); return f <= 0.02 ? null : slot === 'C' ? { def: n(O.catcher), arm: n(O.catcher * 0.6), con: n(O.bat), pow: n(O.bat), eye: n(O.bat) } : { def: n(O.def), arm: n(O.arm), con: n(O.bat), pow: n(O.bat), eye: n(O.bat) }; }   // 익숙해질수록 감점이 준다
    if (slot === 'C') return { def: -O.catcher, arm: -O.catcher * 0.6, con: -O.bat, pow: -O.bat, eye: -O.bat };
    const f = GRP[p.pos] && GRP[p.pos] === GRP[slot] ? 0.5 : 1;
    return { def: -O.def * f, arm: -O.arm * f, con: -O.bat * f, pow: -O.bat * f, eye: -O.bat * f };
  }
  function effR(p, slot) {
    const pen = offPenalty(p, slot); if (!pen) return p.r;
    const r = Object.assign({}, p.r); for (const k in pen) r[k] = Math.max(20, r[k] + pen[k]); return r;
  }
  // 경기용: 그 자리에서 뛰는 선수 (불일치면 능력치를 깎은 사본, 기록용 id는 그대로)
  function slotPlayer(p, slot) { const r = effR(p, slot); return r === p.r ? p : Object.assign({}, p, { r, off: true }); }
  const DEFW = { C: 1.1, SS: 1.2, '2B': 1.0, '3B': 0.9, CF: 1.0, LF: 0.7, RF: 0.8, '1B': 0.4, DH: 0 };

  // ================================================================
  // 능력치 → 한 타석 확률 (원작 변환표 그대로, 타자·투수 맞대결은 비율 곱)
  // ================================================================
  const R50 = {}; for (const k of S.ALL) R50[k] = 50;
  const B0 = I.batRates(R50), P0 = I.pitRates(R50);
  const rateCache = new WeakMap();
  function bRates(p) { let c = rateCache.get(p); if (!c) { c = { b: I.batRates(p.r), p: I.pitRates(p.r) }; rateCache.set(p, c); } return c.b; }
  function pRates(p) { let c = rateCache.get(p); if (!c) { c = { b: I.batRates(p.r), p: I.pitRates(p.r) }; rateCache.set(p, c); } return c.p; }
  const ovrOf = (r, pos) => S.ovrAt(r, simPos(pos === 'TW' ? 'DH' : pos));
  const dispOvr = (r, pos) => S.disp(ovrOf(r, pos));

  // ================================================================
  // 선수 보관함
  // ================================================================
  // 원작 프로 시즌 중 최고 '개막 OVR' (시즌 시작 때 능력치). 같은 값이면 먼저 기록한 시즌.
  // 역대 시즌 기록(hist)의 r은 그 해 겨울(성장 반영 뒤) 능력치 = 다음 시즌 개막 능력치다.
  function primeOf(st) {
    const me = st.me, H = st.hist || [];
    const mainPos = me.role === 'P' ? (me.pos === 'SP' ? 'SP' : 'RP') : me.pos;
    let best = null;
    for (let i = 1; i < H.length; i++) {
      const h = H[i], prev = H[i - 1];
      if (h.stage !== 'pro' || !prev.r) continue;
      if (!(h.lg === 'KBO' || h.lg === 'NPB' || h.lg === 'MLB')) continue;
      const o = S.ovrAt(prev.r, mainPos);
      if (!best || o > best.ovr + 1e-9) best = { ovr: o, r: Object.assign({}, prev.r), age: h.age, year: h.year, src: 'open' };
    }
    if (best) {
      // 70차: 전성기 나이 = 최고 OVR(화면)보다 1 낮은 수준에 처음 닿은 해 (원작 OVR이 30대 초반까지 1씩 조금 더 올라 늘 30대가 잡히던 것). 능력치는 최고 시즌 그대로
      const top = S.disp(best.ovr);
      for (let i = 1; i < H.length; i++) {
        const h = H[i], prev = H[i - 1];
        if (h.stage !== 'pro' || !prev.r || !(h.lg === 'KBO' || h.lg === 'NPB' || h.lg === 'MLB')) continue;
        if (S.disp(S.ovrAt(prev.r, mainPos)) >= top - 1) { best.age = h.age; break; }
      }
      return best;
    }
    // 나이별 기록이 없으면 대표 카드 능력치 (커리어 최고 능력치 → 없으면 은퇴 시점)
    const r = Object.assign({}, (st.car && st.car.peakR) || me.r);
    return { ovr: S.ovrAt(r, mainPos), r, age: null, year: null, src: 'card' };
  }
  function vaultPosOf(st) {
    const me = st.me, f = st.final || {};
    let p = f.mainPos && f.mainPos !== 'TW' ? f.mainPos : (me.twoWay || me.twoWayChosen) ? ((me.flags && me.flags.pos0) || me.pos) : me.pos;
    if (p === 'CL' || (p === 'RP' && me.flags && (me.flags.closer || me.flags.pos0 === 'CL'))) p = 'CL';   // 마무리로 뛴 불펜은 마무리 칸
    if (p === 'OF') p = me.ofPos || 'CF';
    return VAULT_POS.indexOf(p) >= 0 ? p : (me.role === 'P' ? 'SP' : 'DH');
  }
  // 원작 은퇴 상태(st)와 화면용 카드 데이터(cd: ui.js cardData)로 보관함 카드를 만든다
  function cardFromCareer(st, cd) {
    const me = st.me, f = st.final || {};
    const prime = primeOf(st);
    const pos = vaultPosOf(st);
    const tw = !!(me.twoWay || me.twoWayChosen);
    const r = {}; for (const k of S.ALL) r[k] = Math.round((prime.r[k] == null ? 20 : prime.r[k]) * 10) / 10;
    if (!st._careerId) st._careerId = 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
    const aw = (f.awList || []).filter(a => /MVP|골든글러브|왕$|신인왕|우승|투수상/.test(a)).slice(0, 8);
    return {
      id: st._careerId, v: 1, name: me.name, num: me.num, avatar: me.avatar || 1, color: (cd && cd.color) || '#3d4a5c',
      team: (cd && cd.team) || f.mainTeamName || '', pos, role: me.role, tw, bats: me.bats, throws: me.throws,
      closer: !!(me.flags && (me.flags.closer || (me.flags.pos0 === 'CL'))),
      r, ovr: S.disp(prime.ovr), oppOvr: tw ? S.disp(me.role === 'P' ? S.ovrAt(r, 'DH') : S.ovrAt(r, 'RP')) : null,
      primeAge: prime.age, primeYear: prime.year, primeSrc: prime.src, growth: me.growth || 'std', aging: me.meteor ? 'meteor' : me.awaken && me.awaken.kind === 'flash' ? 'flash' : me.aging || 'std',   // 노화 유형 (모드 노화에 쓴다)
      career: { war: Math.round((f.war || 0) * 10) / 10, score: f.score || 0, hof: !!(f.hof && f.hof.in), seasons: f.seasons || 0, retireAge: f.retireAge || me.age, aw,
        k: f.bat && f.pit ? { G: Math.max(f.bat.G || 0, f.pit.G || 0), H: Math.round(f.bat.H || 0), HR: Math.round(f.bat.HR || 0), RBI: Math.round(f.bat.RBI || 0), W: f.pit.W || 0, SV: f.pit.SV || 0, K: Math.round(f.pit.K || 0) } : undefined, tm: f.teams || [], rn: (f.retNum && f.retNum.team) || undefined },   // 빌드 128: 보관함 선수가 감독이 될 때 쓴다
      savedAt: Date.now(),
    };
  }
  // 보관함 = { cards: [...] }. 같은 커리어는 한 장만.
  const capOf = pos => MB.vaultCap[pos] || MB.vaultPerPos;   // 그 포지션 보관 슬롯 수
  // 생성 선수 카드 (모든 능력치 65). 보관함 슬롯을 똑같이 차지하고, 지우려면 다른 카드처럼 지운다
  //   야수·지명타자·마무리: 그 포지션에 아무도 없을 때 1명 · 불펜: 3명 미만이면 3명까지 · 선발: 5명 미만이면 5명까지
  const FILL_MIN = pos => pos === 'SP' ? 5 : pos === 'RP' ? 3 : 1;
  function fillerCard(pos, i) {
    const id = 'f-' + pos + '-' + i, R = makeRng(hash('fillcard|' + id));
    const r = {}; for (const k of S.ALL) r[k] = 50;   // 내부 50 = 화면 65
    return { id, v: 1, filler: true, name: R.pick(DATA.surnames) + R.pick(DATA.given1) + R.pick(DATA.given2), num: R.int(1, 99), avatar: (hash(id) % 99991) + 1, color: '#8a8f98', team: '',
      pos, role: pos === 'SP' || pos === 'RP' || pos === 'CL' ? 'P' : 'B', tw: false, closer: pos === 'CL', bats: 'R', throws: 'R', r, ovr: S.disp(ovrOf(r, pos)), oppOvr: null,
      primeAge: null, primeYear: null, primeSrc: 'filler', career: { war: 0, score: 0, hof: false, seasons: 0, aw: [] }, savedAt: 0 };
  }
  // 보관함에 생성 선수 채우기 (바뀌면 true)
  function ensureFillers(vault) {
    vault.cards = vault.cards || [];
    return false;   // 70차: 생성 선수 카드는 더 만들지 않는다 (내 구단은 원래 구단 선수로 시작)
    let ch = false;
    for (const pos of VAULT_POS) {
      let n = vault.cards.filter(c => c.pos === pos).length;
      for (let i = 0; n < FILL_MIN(pos) && n < capOf(pos); i++) { const id = 'f-' + pos + '-' + i; if (vault.cards.some(c => c.id === id)) continue; vault.cards.push(fillerCard(pos, i)); n++; ch = true; }
    }
    return ch;
  }
  function vaultCheck(vault, card) {
    const cards = vault.cards || [];
    if (cards.some(c => c.id === card.id)) return { ok: false, why: 'dup', same: cards.filter(c => c.pos === card.pos) };
    const same = cards.filter(c => c.pos === card.pos);
    if (same.length >= capOf(card.pos)) return { ok: false, why: 'full', same };
    return { ok: true, same };
  }
  function vaultAdd(vault, card, removeId) {
    vault.cards = vault.cards || [];
    if (removeId) vault.cards = vault.cards.filter(c => c.id !== removeId);
    const chk = vaultCheck(vault, card);
    if (!chk.ok && !(removeId && chk.why === 'full')) return chk;
    vault.cards.push(card);
    return { ok: true };
  }
  function vaultRemove(vault, id) { const n = (vault.cards || []).length; vault.cards = (vault.cards || []).filter(c => c.id !== id); return vault.cards.length < n; }

  // 경기용 선수 객체 (보관함 카드 → 고정 능력치 선수)
  function cardPlayer(c) {
    // 이도류 카드는 지금은 처음 고른 포지션 쪽으로만 뛴다 (투수 포지션이면 투수, 아니면 타자). 나중에 둘 다 쓰게 할 예정
    const role = c.tw ? (['SP', 'RP', 'CL'].includes(c.pos) ? 'P' : 'B') : c.role;
    return { id: 'v:' + c.id, name: c.name, pos: c.pos, role, r: Object.assign({}, c.r), card: c.id, num: c.num, closer: c.closer, ovr: c.ovr, age: c.primeAge || undefined, filler: c.filler || undefined, bats: c.bats || 'R', throws: c.throws || 'R' };
  }
  const isPitcher = p => p.role === 'P' || p.role === 'TW';
  const isBatter = p => p.role === 'B' || p.role === 'TW';

  // ================================================================
  // 한 경기 (타석 단위)
  // ================================================================
  // side = { tid, order: [{p, slot}]×9, sp: p, pen: { CL: p|null, SU: [p], MR: [p], LR: [p] }, can(p): 등판 가능?, sub(role): 대체 선수 or null, def: 팀 수비 점수 }
  function teamDef(order) {
    let s = 0;
    for (const x of order) {
      if (x.slot === 'DH') continue;
      const d = x.p.r.def;   // 포지션 불일치 감점은 slotPlayer에서 이미 능력치에 반영
      s += (d - 50) * (DEFW[x.slot] || 0.8) + (x.slot === 'C' || x.slot === 'SS' || x.slot === '3B' || x.slot === 'RF' ? (x.p.r.arm - 50) * 0.3 : 0);
    }
    return s / 8;
  }
  function emptyB() { return { PA: 0, AB: 0, H: 0, D: 0, T: 0, HR: 0, BB: 0, K: 0, R: 0, RBI: 0, SB: 0, CS: 0 }; }
  function emptyP() { return { outs: 0, BF: 0, H: 0, R: 0, BB: 0, K: 0, HR: 0, NP: 0 }; }

  // ---------- 좌우 상성: 같은 손이면 타자 불리, 반대 손이면 유리 (스위치히터는 늘 반대 손으로) ----------
  const handOf = (p, pit) => { const h = pit ? (p.throws || 'R') : (p.bats || 'R'); return /^L|좌/.test(h) ? 'L' : /^S|양/.test(h) ? 'S' : 'R'; };
  function platoon(bp, pp) {
    const ph = handOf(pp, true), bh = handOf(bp, false), same = bh !== 'S' && bh === ph;
    return same ? MB.plat.same : MB.plat.opp;
  }
  // 한 타석에 던진 공 수 (결과별 평균 근처로)
  function pitchesFor(kind, R) {
    const base = { BB: 5.6, K: 4.9, HR: 3.4, H: 3.3, OUT: 3.4, E: 3.3, IBB: 4 }[kind] || 3.4;
    return Math.max(1, Math.round(base + (R() - 0.5) * 3.2));
  }

  // ================================================================
  // 한 경기 (타석 단위, 한 타석씩 멈췄다 갈 수 있다 — 관전·감독 개입용)
  // ================================================================
  //   createGame(...) → { it: 제너레이터(타석마다 사건을 내놓는다), v: 지금 상태 보기, ctl: 감독 명령 }
  //   playGame(...)  → 끝까지 한 번에 돌린 박스스코어 (관전하지 않는 경기)
  //   opt.mine: 관전하는 내 구단 쪽 (0 원정 · 1 홈 · 없으면 -1)
  // 인생모드가 내 선수('ME') 타석을 공 하나하나로 판정할 때 쓰는 갈고리 (31-6). 다른 모드에는 'ME'가 없어서 쓰이지 않는다
  let PAH = null;
  function setPAHook(f) { PAH = f || null; }
  function createGame(id, seed, away, home, opt) {
    opt = opt || {};
    const R = rngFor(seed, id);
    // opt.rules (인생모드 고교·국제): { inn 정규 이닝, maxInn, mercy [[이닝, 점수 차]…], tb 승부치기 시작 이닝, npMax 하루 최대 투구 수 }
    const RU = opt.rules || {}, regInn = RU.inn || 9;
    const maxInn = opt.post ? MB.postInn : (RU.maxInn || MB.regInn);
    const sides = [away, home], mine = opt.mine == null ? -1 : opt.mine;
    const score = [0, 0], line = [[], []];
    const bat = [new Map(), new Map()], pit = [[], []];
    const notes = (opt.notes || []).slice(), log = [];
    const idx = [0, 0];
    const FLD = MB.fld, indF = sides.map(s => !!(FLD && FLD.on && s.def == null));   // 개인 수비를 쓰는 쪽 (팀 수비 점수를 직접 받은 쪽은 예전 방식)
    const defMul = sides.map((s, t) => indF[t] ? MB.zone.defC : 1 - MB.defK * (s.def == null ? teamDef(s.order) : s.def));   // 팀 전체 수비 수준은 예전 그대로 (리그 균형). 개인 수비는 그 안에서 누가 막느냐를 정한다
    const errOf = ord => { const f = ord.filter(x => x.slot !== 'DH'); const d = f.reduce((a, x) => a + x.p.r.def, 0) / Math.max(1, f.length); return clamp(MB.err.base * (1 + (60 - d) / MB.err.k), 0.005, 0.08); };
    const errP = sides.map(s => errOf(s.order)), E = [0, 0], FD = {}, fdOf = id => FD[id] || (FD[id] = [0, 0, 0, 0, 0, 0]);   // FD: 선수별 수비 기록
    sides.forEach((s, t) => s.order.forEach(x => bat[t].set(x.p.id, Object.assign(emptyB(), { pos: x.slot }))));
    const pmap = sides.map(s => Object.fromEntries(s.order.map(x => [x.p.id, x.p])));
    const SB = MB.sub, order = sides.map(s => s.order.slice()), bench = sides.map(s => (s.bench || []).filter(Boolean).slice()), spots = sides.map(s => s.order.map(x => [x.p.id]));
    const offV = p => { const b = bRates(p); return b.bb * 1.4 + (1 - b.k) * b.babip * 1.1 + b.hr * 2.5; };
    const ctl = { cmds: [], auto: true };   // 감독 명령 (관전 중 내 구단). auto: AI가 교체도 알아서
    const nm = p => p ? p.name : '';
    const say = (txt, o) => { const e = Object.assign({ inn, half, txt, sc: score.slice() }, o || {}); log.push(e); return e; };
    function subIn(t, i, p, kind) {
      const slot = order[t][i].slot, sp = slotPlayer(p, slot), out = order[t][i].p;
      order[t][i] = { p: sp, slot, ph: kind === 'PH' || kind === 'PR' };
      bench[t] = bench[t].filter(x => x.id !== p.id);
      bat[t].set(p.id, Object.assign(emptyB(), { pos: slot, sub: kind }));
      pmap[t][p.id] = sp; spots[t][i].push(p.id);
      say(`${{ PH: '대타', PR: '대주자', DEF: '대수비' }[kind]} ${nm(p)} (${nm(out)} 대신)`, { kind: 'sub', t });
      return sp;
    }
    // 빌드 101 (인생모드): 직접 플레이할 때 선발로 나온 내 선수를 빼려 하면 먼저 묻는다 — v.pull을 내놓고 멈췄다가, 거부(ans 'no')면 그대로 둔다. ctl.ask가 꺼져 있으면(다른 모드·스킵) 예전과 같다
    let keepMe = false, phF = null;
    const stMe = i => spots[mine] && spots[mine][i] && spots[mine][i][0] === 'ME' && order[mine][i].p.id === 'ME';
    function* askPull(o) { if (!ctl.ask) return true; v.pull = Object.assign({ ans: null }, o); yield v; const ok = v.pull.ans !== 'no'; v.pull = null; return ok; }
    function* maybePH(t, i, inn, base) {
      const me = t === mine && stMe(i); if (me && keepMe) return;
      const best = me && phF ? phF : phPick(t, i, inn, base); phF = null; if (!best) return;
      if (me && !(yield* askPull({ kind: 'ph', nx: best.name }))) { keepMe = true; return; }
      subIn(t, i, best, 'PH');
    }
    function phPick(t, i, inn, base) {
      if (t === mine && !ctl.auto) return null;
      if (!bench[t].length || inn < SB.phInn) return null;
      const diff = score[t] - score[1 - t];
      if (diff > 0 || diff < -SB.phGap) return null;
      if (!(base[0] || base[1] || base[2]) && inn < 9) return null;
      let best = null, bv = offV(order[t][i].p) * SB.phK;
      const slot = order[t][i].slot;
      const canField = c => slot === 'DH' || natural(c, slot) || bench[t].some(d => d !== c && natural(d, slot));
      for (const c of bench[t]) { if (!canField(c)) continue; const v = offV(c); if (v > bv) { best = c; bv = v; } }
      return best;
    }
    function* fixDefense(t, inn) {
      let ch = false;
      for (let i = 0; i < 9; i++) {
        const x = order[t][i]; if (!x.ph) continue;
        x.ph = false; const L = bat[t].get(x.p.id);
        if (x.slot === 'DH' || natural(x.p, x.slot)) { L.field = 1; continue; }
        const d = bench[t].filter(c => natural(c, x.slot)).sort((a, b) => b.r.def - a.r.def)[0];
        if (d) { subIn(t, i, d, 'DEF'); ch = true; } else L.field = 1;
      }
      const lead = score[t] - score[1 - t];
      if ((t !== mine || ctl.auto) && inn >= SB.defInn && lead >= 1 && lead <= 3) for (let i = 0; i < 9; i++) {
        const x = order[t][i]; if (x.slot === 'DH') continue;
        const d = bench[t].filter(c => natural(c, x.slot) && c.r.def >= x.p.r.def + SB.defGap).sort((a, b) => b.r.def - a.r.def)[0];
        if (d && t === mine && stMe(i)) { if (keepMe) continue; if (!(yield* askPull({ kind: 'def', nx: d.name }))) { keepMe = true; continue; } }
        if (d) { subIn(t, i, d, 'DEF'); ch = true; }
      }
      if (ch) refreshDef(t);
    }
    const refreshDef = t => { if (!indF[t]) defMul[t] = 1 - MB.defK * teamDef(order[t]); errP[t] = errOf(order[t]); };

    // 타구 하나: 방향 th(도, −45 3루 쪽부터 +45 1루 쪽까지) · 종류 ty(G 땅볼 · L 라이너 · F 뜬공 · P 내야 뜬공) · 담당 k · 그 선수 p · 기본 자리에서 떨어진 정도 d · 안타 배수 m
    const FANG = { '3B': -34, SS: -13, '2B': 13, '1B': 34, LF: -28, CF: 0, RF: 28, P: 0 }, FDIS = { '3B': 47, SS: 56, '2B': 56, '1B': 47, LF: 87, CF: 90, RF: 87 };
    const fieldBall = (t, bp, T) => {
      const F = MB.fld, h = handOf(bp, false), side = h === 'L' ? 1 : h === 'R' ? -1 : (R() < 0.5 ? 1 : -1);   // 우타는 3루 쪽으로 당긴다
      const g = (R() + R() + R() - 1.5) * 2;
      let mu = side * F.pull; if (T === 'pull') mu += side * 10; if (T === 'oppo') mu -= side * 12;
      const th = clamp(mu + g * F.sd, -45, 45), u = R();
      let ty = u < F.ty[0] ? 'G' : u < F.ty[0] + F.ty[1] ? 'L' : 'F'; if (ty === 'F' && R() < F.pop) ty = 'P';
      const inf = ty === 'G' || ty === 'P', Z = MB.zone, C = F.C, rad = Math.PI / 180;
      const D = inf ? 0 : clamp((ty === 'L' ? 80 : 88) + (R() + R() - 1) * 24, 58, 106), bx0 = D * Math.sin(th * rad), by0 = D * Math.cos(th * rad);   // 떨어지는 자리 (홈에서 거리)
      // 각 야수가 그 자리까지 얼마나 버거운가 = 거리 ÷ 구역 넓이. 가장 덜 버거운 선수가 잡으러 간다
      let k = null, x = null, d = 9;
      for (const q of inf ? ['3B', 'SS', '2B', '1B'] : ['LF', 'CF', 'RF']) {
        const o = order[t].find(y => y.slot === q); if (!o || !o.p || !o.p.r) continue; const r = o.p.r, sp = (r.spd || 50) - C.spd, df = (r.def || 50) - C.def;
        const z = inf ? FDIS[q] * Math.abs(Math.sin((th - FANG[q]) * rad)) / Z.nI / clamp(1 + Z.rI * sp + Z.rD * df, 0.7, 1.4) : Math.hypot(bx0 - FDIS[q] * Math.sin(FANG[q] * rad), by0 - FDIS[q] * Math.cos(FANG[q] * rad)) / Z.nO / clamp(1 + Z.rO * sp + Z.rD * df, 0.6, 1.5);
        if (z < d) { d = z; k = q; x = o; }
      }
      if (ty === 'G' && Math.abs(th) < 6 && R() < F.pP) { k = 'P'; x = cur[t]; d = Math.abs(th) / 6; }   // 투수 수비 (사용자 요청): 가운데로 오는 땅볼 일부는 투수가 잡는다
      const p = x && x.p; d = Math.min(1.4, d); if (!k) k = inf ? 'SS' : 'CF';
      if (!p || !p.r) return { th, ty, k, D, p: null, d: Math.min(1, d), m: 1, sk: 0 };
      const home = inf ? (th < -24 ? '3B' : th < 0 ? 'SS' : th < 24 ? '2B' : '1B') : (th < -14 ? 'LF' : th < 14 ? 'CF' : 'RF');   // 원래 그 구역 담당
      const df = (p.r.def || 50) - C.def, ar = (p.r.arm || 50) - C.arm;
      let sk = k === 'P' ? (p.r.def > 20 ? p.r.def : F.pC) - F.pC : inf ? 0.65 * df + 0.3 * ar : 0.5 * df;   // 닿은 뒤 처리: 내야는 수비 + 어깨(1루 송구), 외야는 수비. 발은 구역 넓이로
      if (ty === 'L') sk *= F.ld;   // 라이너는 반응할 틈이 적다
      if (ty === 'P') sk *= 0.3;
      const m = clamp(Math.exp(F.A * (d - 0.5)) / F.dN * Math.exp(-F.B * sk / 50), F.mMin, F.mMax);
      return { th, ty, k, D, p, d, m, sk, home };
    };
    // 실책: 포구는 수비, 송구는 어깨가 주로 정한다 → [포구 확률, 송구 확률]
    const errOf2 = FZ => {
      const X = MB.er2, r = FZ.p.r, P = FZ.k === 'P', df = P ? (r.def > 20 ? Math.max(r.def, MB.fld.pC) : MB.fld.pC) + 8 : r.def || 50, ar = P ? 55 : r.arm || 50, G = FZ.ty === 'G', b = MB.err.base * X.a * (G ? 1.5 : X.pop), f = v => Math.exp((X.c - v) / X.d), T = G && FZ.k !== '1B' ? X.thr : 0;
      return [clamp(b * (1 - T) * f(df), 0.001, 0.12), T ? clamp(b * T * f(0.7 * ar + 0.3 * df), 0.0005, 0.1) : 0];
    };
    const FKO = { P: '투수', '3B': '3루수', SS: '유격수', '2B': '2루수', '1B': '1루수', LF: '좌익수', CF: '중견수', RF: '우익수' };
    // 투수 상태
    const used = [new Set(), new Set()];
    const cur = [null, null];
    let inn = 1, half = 0;
    function enter(t, p, role, inn0, why) {
      const lead = score[t] - score[1 - t];
      const st = { p, role, line: emptyP(), entryLead: lead, entryInn: inn0, exitLead: null, start: role === 'SP' };
      // 선발은 투구 수 목표(체력 능력치에 따라), 구원은 아웃 목표
      st.npTarget = role === 'SP' && p.short ? MB.ft.short : role === 'SP' ? Math.round(clamp((sides[t].bp && p.id !== 'ME' ? MB.ft.np : MB.np.spBase) + ((p.r.sta || 50) - 50) * MB.np.spSta + R.gauss() * 8, 70, 125)) : role === 'LR' && sides[t].bp ? 55 : MB.np.rp;
      st.target = role === 'SP' ? 27 : MB.relOuts[role] || 3;
      const prev = cur[t];
      pit[t].push(st); used[t].add(p.id); cur[t] = st;
      if (prev) say(`투수 교체: ${nm(prev.p)} → ${nm(p)}${why ? ` (${why})` : ''}`, { kind: 'pitch', t });
    }
    enter(0, away.sp, 'SP', 1); enter(1, home.sp, 'SP', 1);
    // 불펜 역할대로 고르기 (리그모드·인생모드): 이닝·점수 차·선발이 얼마나 버텼나를 보고 어느 역할부터 쓸지 정한다
    const leftUp = t => { const o = order[1 - t]; let n = 0; if (o) for (let k = 0; k < 3; k++) if (handOf(o[(idx[1 - t] + k) % 9].p, false) === 'L') n++; return n; };
    function pickRole(t, inn, s, lead) {
      const spOut = cur[t].role === 'SP' && cur[t].line.outs < 15, g = Math.abs(lead); let w;
      if (inn >= 9 && lead >= 1 && lead <= 3) w = ['cl', 'su', 'wn', 'op', 'ch', 'lg'];
      else if (spOut && inn <= 5) w = ['lg', 'ch', 'wn', 'op', 'su', 'cl'];
      else if (lead >= 5 || lead <= -4) w = ['ch', 'lg', 'wn', 'op', 'su', 'cl'];
      else if (inn >= 9 && lead === 0) w = t === 1 || inn > 9 ? ['cl', 'su', 'wn', 'op', 'ch', 'lg'] : ['su', 'wn', 'cl', 'op', 'ch', 'lg'];
      else if (inn >= 7 && lead >= 0) w = ['su', 'wn', 'op', 'ch', 'lg', 'cl'];
      else w = lead === -3 ? ['ch', 'wn', 'op', 'lg', 'su', 'cl'] : ['wn', 'op', 'ch', 'lg', 'su', 'cl'];
      if (inn >= 6 && inn <= 8 && g <= 3 && leftUp(t) >= 2) w = ['op'].concat(w.filter(x => x !== 'op'));   // 왼손 타자가 이어지면 좌타 전문
      const free = s.bp.filter(x => !used[t].has(x.p.id));
      for (const h of [0, 1]) for (const r of w) { const x = free.filter(x => x.role === r && !!x.hold === !!h && s.can(x.p)).sort((a, b) => a.ord - b.ord)[0]; if (x) return { p: x.p, role: BP_ENG[r] }; }
      const x = free.filter(x => x.p.id !== 'ME' && !(x.rest > 1)).sort((a, b) => b.c - a.c)[0]; if (!x) return null;   // 쉴 투수까지 다 쓴 날
      notes.push({ t: s.tid, txt: `${x.p.name} 투입 (가용 구원 없음)` }); return { p: x.p, role: 'MR' };
    }
    function pickReliever(t, inn) {
      const s = sides[t], lead = score[t] - score[1 - t]; if (s.bp) return pickRole(t, inn, s, lead);
      const ok = p => p && !used[t].has(p.id) && (!s.can || s.can(p));
      const tryRole = (role, list) => { for (const p of list) if (ok(p)) return { p, role }; return null; };
      let c = null;
      if (inn >= 9 && lead >= 1 && lead <= 3) c = tryRole('CL', [s.pen.CL]);
      if (!c && ((inn >= 7 && lead >= 0 && lead <= 4) || (inn >= 6 && lead >= 1 && lead <= 3))) c = tryRole('SU', s.pen.SU || []);   // 72차: 필승조를 앞선 6회 · 4점 차까지도 (홀드왕 30개 안팎)
      if (!c) c = tryRole('MR', s.pen.MR || []);
      if (!c && inn >= 9 && lead >= 0) c = tryRole('CL', [s.pen.CL]);
      if (!c) c = tryRole('SU', s.pen.SU || []);
      if (!c) c = tryRole('LR', s.pen.LR || []);
      if (!c) c = tryRole('CL', [s.pen.CL]);
      if (!c && s.sub) { const p = s.sub('MR', used[t]); if (p) { c = { p, role: 'MR' }; notes.push({ t: s.tid, txt: `${p.name} 투입 (가용 구원 없음)` }); } }
      return c;
    }
    function pullWhy(t, inn, atInningStart) {
      if (t === mine && !ctl.auto) return null;
      const st = cur[t], L = st.line, cap = !!(RU.npMax && L.NP >= RU.npMax - 4);
      if (st.keepInn === inn && !cap) return null;   // 이번 이닝은 교체를 거부했다
      let pull = false, why = '';
      if (RU.npMax && L.NP >= RU.npMax - 4) { pull = true; why = `${L.NP}구 (제한 ${RU.npMax})`; }
      else if (st.role === 'SP') { pull = L.NP >= st.npTarget || (L.R >= MB.spPullRuns && L.outs >= 6); why = L.NP >= st.npTarget ? `${L.NP}구` : `${L.R}실점`; }
      else { pull = atInningStart ? L.outs >= st.target || L.NP >= st.npTarget || (L.outs > 0 && L.outs % 3 === 0 && st.role !== 'LR' && st.role !== 'MR') : L.R >= MB.relRunsPull + (st.role === 'LR' ? 2 : 0); }
      if (st.role === 'OP' && !pull && L.outs + (L.H || 0) + (L.BB || 0) > 0 && !leftUp(t)) { pull = true; why = '왼손 타자 끝'; }   // 좌타 전문: 맡은 왼손 타자들을 상대했으면 내려온다
      // 2026-12-17 (인생모드 M9 경로 검증): 9회 이후 1~3점 앞선 채 이닝을 시작하면, 던지던 구원투수가 아웃을 덜 채웠어도
      //   쉴 수 있는 마무리로 바꾼다. 예전에는 8회 중간에 올라온 필승조·중간계투가 9회까지 남아 세이브를 가져가
      //   마무리가 세이브 상황의 3/4 정도만 맡았다 (리그 최다 36세이브). 선발 완투 흐름은 그대로 둔다 [기본값]
      if (!pull && atInningStart && inn >= 9 && st.role !== 'SP' && st.role !== 'CL') {
        const lead = score[t] - score[1 - t], s = sides[t], c = s.pen && s.pen.CL;
        if (lead >= 1 && lead <= 3 && c && !used[t].has(c.id) && (!s.can || s.can(c))) { pull = true; why = '9회 세이브 상황 — 마무리'; }
      }
      return pull ? { why, cap } : null;
    }
    function* maybeChange(t, inn, atInningStart) {
      const pw = pullWhy(t, inn, atInningStart); if (!pw) return;
      const st = cur[t], why = pw.why, nx = pickReliever(t, inn);
      if (!nx) return;
      if (t === mine && st.p.id === 'ME' && st.role === 'SP' && !(yield* askPull({ kind: 'pit', why, cap: pw.cap, nx: nx.p.name, again: st.keep || 0 })) && !pw.cap) { st.keep = (st.keep || 0) + 1; st.keepInn = inn; return; }
      st.exitLead = score[t] - score[1 - t];
      enter(t, nx.p, nx.role, inn, why);
    }
    let winP = [null, null], loseP = [null, null];
    function leadCheck(prevLeader) {
      const leader = score[0] > score[1] ? 0 : score[1] > score[0] ? 1 : -1;
      if (leader !== prevLeader && leader >= 0) { winP[leader] = cur[leader]; loseP[1 - leader] = cur[1 - leader]; }
    }
    // 감독 명령 처리 (내 구단): 투수 교체 · 대타 · 대주자 · 대수비 · 다음 타석 작전
    let tac = null, base = [null, null, null], outs = 0;
    // 개인 지침 (2026-12-23 사용자 요청 · 리그모드): sides[t].ind = { 선수 id: { b 타격, r 주루, n 번트, p 투구 } }. 늘 그렇게 하는 게 아니라 그럴 가능성만 커진다. 감독이 그 타석에 직접 고르면(noInd) 지침은 쉬고, holdR = 이번엔 뛰지 말라는 지시
    let noInd = false, holdR = false; const indOf = (t, id) => (sides[t].ind && sides[t].ind[id]) || null, indP = MB.ind;
    function applyCmds(off, def) {
      while (ctl.cmds.length) {
        const c = ctl.cmds.shift(), t = mine; if (t < 0) break;
        if (c.type === 'pitch' && def === t && c.p && !used[t].has(c.p.id)) { cur[t].exitLead = score[t] - score[1 - t]; enter(t, c.p, c.role || 'MR', inn, '감독'); }
        else if (c.type === 'ph' && off === t) { const i = idx[t] % 9, p = bench[t].find(x => x.id === c.id); if (p) subIn(t, i, p, 'PH'); }
        else if (c.type === 'pr' && off === t && base[c.b]) { const i = order[t].findIndex(x => x.p.id === base[c.b]), p = bench[t].find(x => x.id === c.id); if (i >= 0 && p) { const sp = subIn(t, i, p, 'PR'); base[c.b] = sp.id; } }
        else if (c.type === 'def' && def === t) { const p = bench[t].find(x => x.id === c.id); if (p && order[t][c.i]) { subIn(t, c.i, p, 'DEF'); order[t][c.i].ph = false; bat[t].get(p.id).field = 1; refreshDef(t); } }
        else if (c.type === 'tac') tac = c.v;
        else if (c.type === 'noind') noInd = true;
        else if (c.type === 'hold') holdR = true;
        else if (c.type === 'auto') ctl.auto = !!c.v;
      }
    }
    // 지금 상태 (관전 화면용)
    const v = {
      get inn() { return inn; }, get half() { return half > 1 ? 1 : half; }, get outs() { return outs; }, get base() { const h = half > 1 ? 1 : half; return base.map(id => id ? (pmap[h] && pmap[h][id]) || null : null); },
      score, line, E, log, sides, mine, ctl, order, bench, cur, bat, pit, idx, used,
      H: t => [...bat[t].values()].reduce((a, L) => a + L.H, 0), BB: t => [...bat[t].values()].reduce((a, L) => a + L.BB, 0),
      batter: () => order[half] ? order[half][idx[half] % 9] : null, tac: () => tac, done: false, alert: null,
      pull: null, mid: 0,
      runner: () => {   // 지금 뛸 수 있는 주자 (직접 플레이에서 물어보기용): { p, from 0 1루 · 1 2루, ok 성공 확률, a 원래 뛰는 정도 }
        if (v.done || v.mid || v.pendPA || half > 1 || outs >= 2) return null; const f = base[0] && !base[1] ? 0 : base[1] && !base[2] ? 1 : -1; if (f < 0) return null;
        const p = pmap[half][base[f]], r = p && bRates(p), c = order[1 - half].find(x => x.slot === 'C'), arm = c && c.p && c.p.r ? ((c.p.r.arm || 50) - 50) / 100 : 0; if (!r) return null;
        return { p, from: f, ok: Math.min(0.95, r.sbS * Math.max(0.75, Math.min(1.2, 1 - arm * MB.arm.sbS)) * (f === 1 ? 0.85 : 1)), a: r.sbA };
      },
      willPull: () => {   // 다음 걸음에 내 선수를 빼려 하는가 (작전을 묻기 전에 먼저 본다)
        if (!ctl.ask || v.done || v.over || half > 1 || outs >= 3) return false;
        if (half !== mine) { const c = cur[mine]; return !!(c && c.p.id === 'ME' && c.role === 'SP' && pullWhy(mine, inn, false) && pickReliever(mine, inn)); }
        const i = idx[mine] % 9; if (!stMe(i) || keepMe) return false; phF = phPick(mine, i, inn, base); return !!phF;
      },
      apply: () => { if (!v.done && half < 2 && outs < 3) applyCmds(half, 1 - half); },   // 73차: 감독 교체를 바로 반영 (교체 뒤 작전을 다시 고를 수 있게)
    };
    function* run() {
      let walkoff = false, called = false;
      const alertOnce = {};
      const alert = (key, txt) => { if (mine < 0 || alertOnce[key]) return; alertOnce[key] = 1; v.alert = txt; };
      for (inn = 1; ; inn++) {
        for (half = 0; half < 2; half++) {
          if (half === 1 && inn >= regInn && score[1] > score[0]) break;
          if (RU.tb && inn >= RU.tb) { const o = order[half], n = o.length, k = idx[half]; base = [o[(k + n - 1) % n].p, o[(k + n - 2) % n].p, null]; }
          const off = half, def = 1 - half;
          phF = null; yield* fixDefense(def, inn); yield* maybeChange(def, inn, true);
          outs = 0; noInd = holdR = false; let runs = 0;
          if (!(RU.tb && inn >= RU.tb)) base = [null, null, null]; let errInn = false;
          if (RU.tb && inn >= RU.tb) say(`승부치기 — 무사 1·2루에서 시작`, { kind: 'inn' });
          say(`${inn}회${half ? '말' : '초'} — ${sides[off].name || sides[off].tid} 공격 · 투수 ${nm(cur[def].p)}`, { kind: 'inn' });
          if (def === mine && inn >= 7 && Math.abs(score[0] - score[1]) <= 2) alert('close' + inn + half, `${inn}회${half ? '말' : '초'} 접전 수비 — 투수 교체할까?`);
          yield v; let stlC = null;   // 도루 장면에서 멈춘 뒤 이어지는 첫 공
          while (outs < 3) {
            applyCmds(off, def);
            yield* maybeChange(def, inn, false);
            const pst = cur[def], pl = pst.line;
            // 어깨 (사용자 요청): 수비 팀 포수 어깨 → 도루 시도·성공, 외야수(좌·중·우 평균) 어깨 → 안타 때 한 베이스 더 가기. 50 기준 ±, 100당 [기본값 M9]
            const armOf = sl => { const L0 = order[def].filter(x => sl.indexOf(x.slot) >= 0 && x.p && x.p.r); return L0.length ? L0.reduce((a, x) => a + ((x.p.r.arm || 50) - 50), 0) / L0.length / 100 : 0; };
            const cP = order[def].find(x => x.slot === 'C'), cL = cP && cP.p && cP.p.r ? Math.max(-MB.cat.lim, Math.min(MB.cat.lim, ((cP.p.r.def || 50) - MB.cat.c0) / 100)) : 0;   // 포수 리드 (−0.3부터 +0.3)
            const cArm = armOf(['C']), ofArm0 = armOf(['LF', 'CF', 'RF']), cArmK = Math.max(0.75, Math.min(1.2, 1 - cArm * MB.arm.sbS));
            if (def === mine && pl.NP >= 100) alert('np' + pst.p.id, `${nm(pst.p)} 투구 수 ${pl.NP}개`);
            if (off === mine && pst.p !== (v._lastOppP || null)) { if (v._lastOppP && handOf(pst.p, true) === 'L') alert('lhp' + pst.p.id, `상대 좌완 ${nm(pst.p)} 등판 — 대타?`); v._lastOppP = pst.p; }
            const HD = v.hold && pst.p.id === 'ME' && (base[0] || base[1]) && MB.hold[v.hold] ? MB.hold[v.hold] : null, pme = pst.p.id === 'ME' ? 1 : undefined;   // 내가 던질 때 주자 묶기
            if (HD && HD.po && base[0] && outs < 2 && R() < HD.po) {   // 견제사
              const rp = pmap[off][base[0]], b0 = base.slice(); base[0] = null; outs++; pl.outs++;
              say(`${nm(rp)} 견제사! (1루)`, { kind: 'po', run: rp.id, from: 1, b0, pm: pme }); yield v; if (outs >= 3) break;
            }
            let stlP = stlC; stlC = null;   // 159차 (사용자 요청): 도루는 투구 하나에 뛴다 — 그 공은 다음 타석의 첫 공 (타자는 보통 지켜본다 → 볼·스트라이크로 센다). 견제구는 투구가 아니라 세지 않는다
            // 도루 (AI 판단 또는 감독 작전)
            if ((base[0] && !base[1] && outs < 2) || (tac === 'steal' && base[1] && !base[2] && outs < 2)) {
              const from = base[0] && !base[1] ? 0 : 1, rp = pmap[off][base[from]], rr = rp && bRates(rp);
              const ri = rp && indOf(off, rp.id), sA = !rr || holdR ? 0 : ri && ri.r === 'go' ? rr.sbA * indP.go[0] + indP.go[1] : ri && ri.r === 'stay' ? rr.sbA * indP.stay : rr.sbA;
              const tries = tac === "steal" ? true : tac !== "hitrun" && tac !== "bunt" && from === 0 && rr && sA > 0 && R() < sA / 600 * MB.sbK * Math.max(0.6, 1 - cArm * MB.arm.sbA) * (HD ? HD.att : 1);
              if (rr && tries) {
                const rl = bat[off].get(base[from]); if (tac === 'steal') tac = null;
                const okP = Math.min(0.95, rr.sbS * cArmK * (from === 1 ? 0.85 : 1) * (tac === "guard" && def === mine ? 0.7 : 1) * (HD ? HD.ok : 1));   // 주루 경계 · 주자 묶기
                const b0 = base.slice();
                stlP = 1; if (R() < okP) { rl.SB++; if (cP && cP.p) fdOf(cP.p.id)[4]++; base[from + 1] = base[from]; base[from] = null; say(`${nm(rp)} ${from + 2}루 도루 성공`, { kind: 'sb', run: rp.id, from: from + 1, b0, pm: pme }); if (ctl.sy) { stlC = 1; yield v; continue; } /* sy: 감독이 보는 경기 — 도루 장면을 보고 다시 지시한다 (2026-12-24 사용자 요청) */ if (rp.id === 'ME' || pme) yield v; }
                else { rl.CS++; if (cP && cP.p) fdOf(cP.p.id)[3]++; base[from] = null; outs++; pl.outs++; say(`${nm(rp)} 도루 실패 (아웃)`, { kind: 'cs', run: rp.id, from: from + 1, b0, pm: pme }); if (ctl.sy) { stlC = 1; yield v; continue; } v.mid = 1; yield v; v.mid = 0; if (outs >= 3) break; }
              }
            }
            const spot = idx[off] % 9; yield* maybePH(off, spot, inn, base);
            const bx = order[off][spot]; idx[off]++;
            const b = bRates(bx.p), pr = pRates(pst.p), pf = platoon(bx.p, pst.p);
            const bl = bat[off].get(bx.p.id);
            const men = (base[1] || base[2]) ? 1 + (pr.men - 1) * MB.zone.menK : 1;   // 멘탈: 주자가 2 · 3루에 있을 때만
            const TU = away.tu && home.tu ? away.tu : MB.tune, hf = sides[off] === home ? MB.homeAdv : -MB.homeAdv;   // 홈 어드밴티지 (홈 타자 +, 원정 −)
            const CX = 1 + MB.cat.amp * cL, pw = (x, y) => Math.pow(x / y, CX);   // 좋은 포수: 좋은 투수는 더 좋게, 나쁜 투수는 덜 무너지는 게 아니라 '투수 색깔이 더 진하게' (배합으로 장점을 살린다)
            let bb = b.bb * pw(pr.bb, P0.bb) * TU.bb * pf.bb * (1 + hf) * (1 - MB.cat.fr * cL), k = b.k * pw(pr.k, P0.k) * TU.k * (TU.kp && pst.role === 'SP' ? 1 + TU.kp * powUp((pst.p.r.stf + pst.p.r.brk) / 2) : 1) * pf.k * (1 - hf) * (1 + MB.cat.fr * cL), hr = b.hr * pw(pr.hr, P0.hr) * TU.hr * (TU.hp ? 1 + TU.hp * powUp(bx.p.r.pow) : 1) * pf.hr * (1 + hf) * (men > 1 ? 1 + (men - 1) * 0.5 : 1);
            let babip = clamp(b.babip * pw(pr.babip, P0.babip) * defMul[def] * men * TU.babip * pf.babip, 0.18, 0.5);
            if (HD) { bb *= HD.bb || 1; k *= HD.k || 1; babip = clamp(babip * (HD.babip || 1), 0.18, 0.5); }   // 주자에 신경 쓴 대가
            let T = tac; tac = null;
            if (!T && !noInd) {   // 개인 지침: 그 타석에 그럴 가능성만 높인다
              const bi = indOf(off, bx.p.id), pi = indOf(def, pst.p.id);
              if (bi && bi.n === 'go' && outs === 0 && (base[0] || base[1]) && !base[2] && Math.abs(score[0] - score[1]) <= 3 && R() < indP.bunt) T = 'bunt';
              if (!T && bi && bi.b && R() < indP.p) T = bi.b;
              if (!T && pi && pi.p && R() < indP.p) T = pi.p;
            }
            noInd = holdR = false;
            if (T === 'hitrun') k *= 0.85;
            if (T === 'in') babip = Math.min(0.5, babip * 1.08);
            const useHk = !!(PAH && (bx.p.id === 'ME' || pst.p.id === 'ME' || (v.ctlPA && v.ctlPA(bx.p, pst.p))));   // 인생모드 내 타석·내 등판: 공 단위 판정 (31-6) · 빌드 103: 랭킹전·커리어 직접 승부 타석
            const TM = useHk && PAH.noTM && PAH.noTM[T] ? null : MB.tacs[T]; if (TM) { bb *= TM.bb || 1; k *= TM.k || 1; hr *= TM.hr || 1; babip = clamp(babip * (TM.babip || 1), 0.18, 0.5); }   // 작전 카드 효과
            const over = pl.NP - pst.npTarget;   // 한계 투구 수를 넘겨 던지면 점점 맞는다 (+25구 약 15%, +50구 30%, 최대 60%)
            if (over > 0) { const f = Math.min(0.6, over / 50 * 0.3); bb *= 1 + f; hr *= 1 + f * 1.4; k *= 1 - f * 0.5; babip = clamp(babip * (1 + f * 0.25), 0.18, 0.5); }
            bl.PA++; pl.BF++;
            const prevLeader = score[0] > score[1] ? 0 : score[1] > score[0] ? 1 : -1;
            let scored = 0, errPlay = false, kind = 'OUT', txt = '', FZ = null, mnF = 0, gun = null;
            const scIds = [], before = base.slice(); let an = "", pitSeq = null;   // 애니메이션용: 홈인한 주자, 타석 전 주자, 타구 종류
            const score1 = (runner) => { if (!runner) return; scored++; scIds.push(runner); const rl = bat[off].get(runner); if (rl) rl.R++; };
            const who = nm(bx.p);
            if (T === 'ibb') {   // 고의사구
              bl.BB++; pl.BB++; kind = 'IBB';
              if (base[0]) { if (base[1]) { if (base[2]) score1(base[2]); base[2] = base[1]; } base[1] = base[0]; }
              base[0] = bx.p.id; bl.RBI += scored; txt = `${who} 고의사구`; an = "IBB";
            } else if (T === 'bunt' && outs < 2 && (base[0] || base[1])) {   // 희생번트
              bl.AB++; const ok = R() < 0.72 + (bx.p.r.con - 50) / 200 - (((pst.p.r && pst.p.r.def) > 20 ? pst.p.r.def : MB.fld.pC) - MB.fld.pC) / 400;   // 투수 수비가 좋으면 번트 처리도 좋다
              if (ok) { outs++; pl.outs++; if (base[2] && outs < 3 && R() < 0.5) { score1(base[2]); base[2] = null; } if (base[1] && !base[2]) { base[2] = base[1]; base[1] = null; } if (base[0] && !base[1]) { base[1] = base[0]; base[0] = null; } bl.AB--; txt = `${who} 희생번트 성공`; an = "BUNT"; }
              else { outs++; pl.outs++; const lead = base[1] ? 1 : 0; if (base[lead]) base[lead] = null; if (lead === 1 && base[0]) { base[1] = base[0]; base[0] = null; } base[0] = bx.p.id; txt = `${who} 번트 실패 — 선행 주자 아웃`; an = "BUNTF"; }
            } else {
              let u = R(); const hc = { R, b: bx.p, p: pst.p, bb, k, hr, babip, T, inn, outs, cL, cId: cP && cP.p ? cP.p.id : null, np: pl.NP || 0, npT: pst.npTarget || 100, stl: stlP || undefined }; let hk = useHk ? PAH(hc) : null;
              while (hk && hk.wait) { v.pendPA = hk; yield v; hk = PAH(hc); }   // 인생모드 공마다 고르기: 타석 중간에 멈췄다가 이어 던진다
              v.pendPA = null;
              let mr = null, C = hk ? hk.cat : u < bb ? 'BB' : (u -= bb) < k ? 'K' : (u -= k) < hr ? 'HR' : (mr = R()) < babip ? 'H' : 'O';
              if (mr != null && men !== 1) { const b0 = babip / men; if (C === 'O' && mr < b0) mnF = 1; else if (C === 'H' && mr >= b0) mnF = -1; }   // 멘탈 덕분에 막았거나, 멘탈 때문에 맞은 타구
              if ((C === 'H' || C === 'O') && indF[def]) {   // 개인 수비: 담당 수비수가 안타를 지우거나(호수비) 아웃을 놓친다 — 평균이 유지되게 뒤집는다
                FZ = fieldBall(def, bx.p, T);
                if (C === 'H' && FZ.m < 1 && R() < 1 - FZ.m) { C = 'O'; FZ.sv = 1; }
                else if (C === 'O' && FZ.m > 1 && R() < Math.min(1, (FZ.m - 1) * babip / Math.max(0.05, 1 - babip))) { C = 'H'; FZ.ms = 1; }
                if (mnF && (mnF > 0) !== (C === 'O')) mnF = 0;
              }
              if (hk) pitSeq = hk.pit;
              if (C === 'BB') {
                bl.BB++; pl.BB++; kind = 'BB';
                if (base[0]) { if (base[1]) { if (base[2]) score1(base[2]); base[2] = base[1]; } base[1] = base[0]; }
                an = "BB"; base[0] = bx.p.id; bl.RBI += scored; txt = `${who} 볼넷${scored ? ' — 밀어내기 1점' : ''}`;
              } else if (C === 'K') {
                bl.AB++; bl.K++; pl.K++; pl.outs++; outs++; kind = "K"; an = "K"; txt = `${who} 삼진`;
                if (T === 'hitrun' && base[0] && outs < 3) { const rp = pmap[off][base[0]], rr = bRates(rp), rl = bat[off].get(base[0]); if (R() < rr.sbS * 0.8 * cArmK) { rl.SB++; base[1] = base[0]; base[0] = null; txt += ` · ${nm(rp)} 2루 도루`; } else { rl.CS++; base[0] = null; outs++; pl.outs++; txt += ` · 주자도 아웃 (삼진 도루사)`; } }
              } else if (C === 'HR') {
                bl.AB++; bl.H++; bl.HR++; pl.H++; pl.HR++; kind = 'HR';
                for (let i = 2; i >= 0; i--) { score1(base[i]); base[i] = null; }
                score1(bx.p.id); an = "HR"; bl.RBI += scored; txt = `${who} ${scored === 4 ? '만루 홈런!' : '홈런!'} ${scored}점`;
              } else if (C === 'H') {
                bl.AB++; bl.H++; pl.H++; kind = 'H';
                const spd = (bx.p.r.spd - 50) / 100 + (T === 'hitrun' ? 0.15 : 0), AK = MB.arm.of, OFk = FZ && (FZ.k === 'LF' || FZ.k === 'CF' || FZ.k === 'RF');
                const ofX = OFk && FZ.p ? { slot: FZ.k, p: FZ.p } : FZ ? order[def].find(y => y.slot === (FZ.th < -14 ? 'LF' : FZ.th < 14 ? 'CF' : 'RF')) : null;   // 공을 줍는 외야수
                const ofArm = ofX && ofX.p && ofX.p.r ? ((ofX.p.r.arm || 50) - 50) / 100 : ofArm0;
                const thrOut = id => { if (!ofX || !ofX.p || outs >= 3 || R() >= clamp(MB.zone.asst[0] + ofArm * MB.zone.asst[1], 0.02, 0.3)) return false; outs++; pl.outs++; gun = { id, k: ofX.slot, f: ofX.p.id, n: ofX.p }; return true; };   // 홈으로 뛰다 외야수 송구에 아웃
                let xbh = b.xbh; if (FZ) { const F = MB.fld; if (!OFk) xbh = Math.abs(FZ.th) > 38 ? b.xbh * F.gDbl * 3 : 0; else xbh = Math.min(0.8, b.xbh * F.xbK * Math.exp(F.xbA * (FZ.d - 0.5)) * Math.exp(-F.xbB * ((FZ.p ? (FZ.p.r.spd || 50) : 55) - F.C.spd) / 50)); }   // 땅볼 안타는 단타 (선상만 2루타) · 외야 사이·느린 외야수면 장타
                const rs = id => { const p = pmap[off][id]; return (((p && p.r && p.r.spd) || 50) - 50) / 100 + (T === 'hitrun' ? 0.15 : 0); };   // 뛰는 주자 자신의 발 (예전엔 타자 발을 썼다)
                if (R() < xbh) {
                  if (R() < b.t3) { bl.T++; for (let i = 2; i >= 0; i--) { score1(base[i]); base[i] = null; } base[2] = bx.p.id; txt = `${who} 3루타!`; an = "3B"; }
                  else { bl.D++; score1(base[2]); score1(base[1]); base[2] = base[1] = null; if (base[0]) { if (R() < 0.42 + rs(base[0]) * 0.3 - ofArm * AK[0]) score1(base[0]); else if (!thrOut(base[0])) base[2] = base[0]; base[0] = null; } base[1] = bx.p.id; txt = `${who} 2루타!`; an = "2B"; }
                } else {
                  score1(base[2]); base[2] = null;
                  const dH = (FZ && FZ.D ? clamp((FZ.D - 84) / 60, -0.3, 0.2) : 0) + (outs === 2 ? 0.12 : -0.07);   /* 외야수 바로 앞 짧은 안타는 2루 주자가 홈까지 가기 어렵다 · 2아웃이면 맞자마자 뛴다 */
                  if (base[1]) { if (R() < 0.6 + dH + rs(base[1]) * 0.2 - ofArm * AK[1]) score1(base[1]); else if (!thrOut(base[1])) base[2] = base[1]; base[1] = null; }
                  if (base[0]) { if (!base[2] && R() < 0.28 + rs(base[0]) * 0.2 - ofArm * AK[2]) base[2] = base[0]; else base[1] = base[0]; base[0] = null; }
                  base[0] = bx.p.id; txt = `${who} 안타`; an = "1B";
                }
                bl.RBI += scored; if (scored) txt += ` ${scored}점`;
                if (gun) txt += ` — ${FKO[gun.k]} ${nm(gun.n)} 홈 송구! ${nm(pmap[off][gun.id])} 홈에서 아웃`;
                else if (mnF < 0) txt += ` — 위기에서 흔들린 ${nm(pst.p)}`;
              } else {
                bl.AB++;
                const e2 = FZ && FZ.p ? errOf2(FZ) : null, eP = e2 ? e2[0] + e2[1] : errP[def], eR = R();
                if (eR < eP) {
                  if (e2) FZ.et = eR < e2[0] ? 'F' : 'T';
                  kind = 'E'; E[def]++;
                  score1(base[2]); base[2] = base[1]; base[1] = base[0]; base[0] = bx.p.id;
                  pl.UE = (pl.UE || 0) + scored; errInn = true; errPlay = true; an = "E"; txt = `${who} 실책으로 출루${scored ? ` ${scored}점` : ''}${e2 ? ` — ${FKO[FZ.k]} ${nm(FZ.p)} ${FZ.et === 'T' ? '송구' : '포구'} 실책` : ''}`;
                } else {
                  // 73차: 뜬공·땅볼을 먼저 가르고, 땅볼이면 1루 주자가 있을 때 병살 · 야수 선택 · 타자만 아웃(밀린 주자는 다 한 베이스씩)
                  const fly = FZ ? FZ.ty !== 'G' : R() < 0.45, spdB = ((bx.p.r.spd || 50) - 50) / 150;
                  const DZ = MB.dpZ, dz = FZ && DZ[FZ.k] ? clamp(DZ[FZ.k] - DZ.d * Math.max(0, FZ.d - 0.15), 0.08, 0.85) : MB.dpGO;
                  if (!fly && T !== "hitrun" && outs < 2 && base[0] && R() < dz * (TM && TM.dp || 1) * (1 - spdB)) {
                    base[0] = null; outs += 2; pl.outs += 2; txt = `${who} 병살타`; an = "DP";
                    if (outs < 3) { if (base[2]) { score1(base[2]); base[2] = null; } if (base[1]) { base[2] = base[1]; base[1] = null; } }
                  } else {
                    outs++; pl.outs++;
                    if (fly) {
                      an = "FO"; txt = `${who} 뜬공 아웃`;
                      if (outs < 3) {
                        if (base[2] && T !== 'in' && !(FZ && FZ.ty === 'P') && R() < 0.38) { score1(base[2]); base[2] = null; bl.RBI += 1; txt = `${who} 희생플라이 1점`; an = "SF"; }
                        if (base[1] && !base[2] && !(FZ && FZ.ty === 'P') && R() < 0.3) { base[2] = base[1]; base[1] = null; }
                      }
                    } else if (outs < 3 && base[0] && T !== "hitrun" && R() < (FZ ? clamp(DZ.fc[0] - DZ.fc[1] * FZ.d + (base[1] ? 0.1 : 0), 0.1, 0.9) : base[1] ? MB.fcGO2 : MB.fcGO)) {   // 야수 선택: 선행 주자 포스 아웃, 타자는 1루. 157차: 1·2루·만루처럼 포스가 여럿이면 타자만 잡고 주자를 다 보내 주는 일은 드물다 [기본값 M9]
                      const r2 = base[1], r3 = base[2];
                      if (r2 && r3 && R() < MB.fcH) { base[2] = r2; base[1] = base[0]; base[0] = bx.p.id; txt = `${who} 땅볼 — 3루 주자 홈에서 포스 아웃 (타자 1루)`; an = "FC"; } else {
                      if (r2) { if (r3) { score1(r3); bl.RBI += 1; } base[2] = r2; base[1] = null; }   // 밀린 주자는 한 베이스씩
                      base[0] = bx.p.id; txt = `${who} 땅볼 — 1루 주자 2루에서 아웃 (타자 1루)${scored ? ' 1점' : ''}`; an = "FC"; }
                    } else {
                      an = "GO"; txt = `${who} 땅볼 아웃`;
                      if (outs < 3) {
                        const f2 = !!(base[0] && base[1]), f3 = f2 && !!base[2];   // 앞 베이스가 차 있으면 밀려서 진루
                        if (base[2] && (f3 || (T !== 'in' && R() < 0.38))) { score1(base[2]); base[2] = null; bl.RBI += 1; txt = `${who} 땅볼 1점`; }
                        if (base[1] && !base[2] && (f2 || R() < (T === 'hitrun' ? 0.7 : 0.3))) { base[2] = base[1]; base[1] = null; }
                        if (base[0]) { base[1] = base[0]; base[0] = null; }
                      }
                    }
                  }
                }
              }
            }
            const npa = pitSeq ? pitSeq.length : Math.max(1, Math.round(pitchesFor(kind, R) * (TM && TM.np || 1))) + (stlP && kind !== "IBB" ? 1 : 0);   // 이 타석 투구 수 (관전 하이라이트에서 공 하나하나 보여 줄 때도 쓴다)
            pl.NP = (pl.NP || 0) + npa;
            if (scored) { score[off] += scored; runs += scored; pl.R += scored; if (errInn && !errPlay) pl.UE = (pl.UE || 0) + scored; leadCheck(prevLeader); }
            if (FZ && FZ.k === 'P' && an === 'GO') txt = `${who} 투수 앞 땅볼 아웃`;
            // 호수비: 구역 끝자락 타구를 아웃으로 만들었을 때. 수비(외야는 발도) 좋은 선수일수록 자주
            if (FZ && FZ.p && FZ.k !== 'P' && FZ.ty !== 'P' && ['GO', 'FO', 'SF', 'DP', 'FC'].indexOf(an) >= 0) {
              const Q = MB.zone.sp, r = FZ.p.r, g = (FZ.k === 'LF' || FZ.k === 'CF' || FZ.k === 'RF') ? ((r.def || 50) + (r.spd || 50)) / 2 : r.def || 50;
              if (FZ.d >= Q.d && R() < clamp(Q.a + (g - 57) / Q.k, 0.04, 0.95)) { FZ.sp = 1; txt += ` — ${FKO[FZ.k]} ${nm(FZ.p)}${FZ.home && FZ.home !== FZ.k ? `, ${FKO[FZ.home]} 구역까지 달려가` : ''} 호수비!`; }
            }
            const esc1 = outs >= 3 && !scored && (kind === 'OUT' || kind === 'K') && (before[1] || before[2]) && (before.every(Boolean) || (inn >= 7 && before.filter(Boolean).length >= 2 && Math.abs(score[0] - score[1]) <= 2));   // 위기 탈출
            if (esc1) txt += ` — ${mnF > 0 ? '침착한 ' : ''}${nm(pst.p)} 위기 탈출!`; else if (mnF > 0 && kind === 'OUT') txt += ` — 위기에서 침착한 ${nm(pst.p)}`;
            if (FZ && FZ.p && ['GO', 'FO', 'SF', 'DP', 'FC', 'E'].indexOf(an) >= 0) { const q = fdOf(FZ.p.id); q[0]++; if (an === 'E') q[1]++; else if (FZ.sp) q[2]++; } if (gun) fdOf(gun.f)[5]++;   // 수비 기록
            const fz = FZ ? { th: Math.round(FZ.th), ty: FZ.ty, k: FZ.k, D: Math.round(FZ.D || 0), f: FZ.p ? FZ.p.id : null, sp: FZ.sp || undefined, et: FZ.et, oh: gun ? gun.id : undefined, ok: gun ? gun.k : undefined, of: gun ? gun.f : undefined, cr: esc1 ? 1 : undefined } : esc1 ? { cr: 1, x: 1 } : undefined;
            say(txt, { kind: kind === 'HR' ? 'hr' : scored ? 'run' : kind === 'K' ? 'k' : 'pa', t: off, pa: { a: an, before, after: base.slice(), b: bx.p.id, p: pst.p.id, sc: scIds, outs, np: npa, pit: pitSeq || undefined, fz } });   // pa: 관전 애니메이션용
            if (scored && half === 1 && inn >= regInn && score[1] > score[0]) { walkoff = true; v.over = true; say('끝내기!', { kind: 'end' }); yield v; break; }
            yield v;
          }
          line[off].push(runs);
          if (walkoff) break;
          if (RU.mercy && (half === 1 || score[1] > score[0]) && RU.mercy.some(([a, d]) => inn >= a && inn < regInn && Math.abs(score[0] - score[1]) >= d)) { called = true; say(`콜드게임 — ${inn}회 ${Math.abs(score[0] - score[1])}점 차`, { kind: 'end' }); break; }
        }
        if (walkoff || called) break;
        if (inn >= regInn && score[0] !== score[1]) break;
        if (inn >= maxInn) break;
      }
      cur[0].exitLead = score[0] - score[1]; cur[1].exitLead = score[1] - score[0];
      const winner = score[0] > score[1] ? 0 : score[1] > score[0] ? 1 : -1;
      const dec = [new Map(), new Map()];
      if (winner >= 0) {
        const w = winner, l = 1 - winner;
        let W = winP[w];
        if (W && W.start && W.line.outs < 15) W = pit[w].find(x => !x.start) || W;
        if (W) dec[w].set(W, 'W');
        if (loseP[l]) dec[l].set(loseP[l], 'L');
        const last = pit[w][pit[w].length - 1];
        if (last && last !== W && !last.start && (last.entryLead >= 1 && last.entryLead <= 3 || last.line.outs >= 9)) dec[w].set(last, 'S');
      }
      for (let t = 0; t < 2; t++) for (const x of pit[t]) {
        if (x.start || dec[t].has(x) || x === pit[t][pit[t].length - 1]) continue;
        if (x.entryLead >= 1 && x.entryLead <= 4 && x.exitLead != null && x.exitLead >= 1 && x.line.outs > 0) dec[t].set(x, 'H');
      }
      const box = {
        id, a: away.tid, h: home.tid, sc: score.slice(), ln: line, inn: Math.max(line[0].length, line[1].length), win: winner < 0 ? null : sides[winner].tid,
        b: {}, p: {}, e: E.slice(), notes: notes.length ? notes : undefined, post: opt.post || undefined, called: called || undefined,
      };
      // 인생모드 내 선수('ME')가 나온 타석만 남긴다 [타자, 투수, 결과, 투구 수, 이닝, 타석 전 아웃] — 공 하나하나 연출·핫/콜드존 기록용 (31-6·31-7). 다른 모드는 없다
      if (Object.keys(FD).length) box.f = FD;
      const mp = log.filter(e => e.pa && (e.pa.b === 'ME' || e.pa.p === 'ME')).map(e => e.pa.pit ? [e.pa.b, e.pa.p, e.pa.a, e.pa.np || 1, e.inn, e.pa.pit] : [e.pa.b, e.pa.p, e.pa.a, e.pa.np || 1, e.inn]); if (mp.length) box.mp = mp;
      sides.forEach((s, t) => {
        box.b[s.tid] = spots[t].flatMap((ids, i) => ids.map(id => { const L = bat[t].get(id); return [id, L.pos, L.PA, L.AB, L.H, L.D, L.T, L.HR, L.BB, L.K, L.R, L.RBI, L.SB, L.CS, L.sub === 'PH' ? (L.field ? 'PHF' : 'PH') : L.sub === 'PR' ? 'PR' : L.sub || '', i]; }));
        box.p[s.tid] = pit[t].map(x => [x.p.id, x.line.outs, x.line.BF, x.line.H, x.line.R, x.line.BB, x.line.K, x.line.HR, dec[t].get(x) || '', x.start ? 1 : 0, x.line.R - (x.line.UE || 0), x.line.NP || 0]);   // [10] 자책 · [11] 투구 수
      });
      v.done = true; v.box = box;
      say(`경기 종료 ${score[0]} : ${score[1]}`, { kind: 'end' });
      return box;
    }
    return { it: run(), v, ctl };
  }
  function playGame(id, seed, away, home, opt) {
    const g = createGame(id, seed, away, home, opt);
    let r; while (!(r = g.it.next()).done);
    return r.value;
  }
  // 박스스코어 → 시즌 기록에 더하기
  const BI = { PA: 2, AB: 3, H: 4, D: 5, T: 6, HR: 7, BB: 8, K: 9, R: 10, RBI: 11, SB: 12, CS: 13 };
  const PI = { outs: 1, BF: 2, H: 3, ER: 4, BB: 5, K: 6, HR: 7 };
  function emptyStat() { return { b: { G: 0, PA: 0, AB: 0, H: 0, D: 0, T: 0, HR: 0, BB: 0, K: 0, R: 0, RBI: 0, SB: 0, CS: 0 }, p: { G: 0, GS: 0, outs: 0, BF: 0, H: 0, ER: 0, BB: 0, K: 0, HR: 0, W: 0, L: 0, SV: 0, HLD: 0, CG: 0, SHO: 0 } }; }
  function addBox(stats, box) {
    for (const tid in box.b) for (const row of box.b[tid]) {
      const s = stats[row[0]] || (stats[row[0]] = emptyStat()); s.t = tid;
      s.b.G++; for (const k in BI) s.b[k] += row[BI[k]] || 0;
      s.pg = s.pg || {}; if (row[14] !== 'PH') s.pg[row[1]] = (s.pg[row[1]] || 0) + 1;   // 수비 위치별 출전 (주 포지션·수비 기록용, 대타만 나온 경기는 빼고)
    }
    for (const tid in box.p) for (const row of box.p[tid]) {
      const s = stats[row[0]] || (stats[row[0]] = emptyStat()); s.t = tid;
      s.p.G++; if (row[9]) s.p.GS++;
      if (row[9] && box.p[tid].length === 1) { s.p.CG = (s.p.CG || 0) + 1; if (!row[4]) s.p.SHO = (s.p.SHO || 0) + 1; }   // 완투·완봉
      for (const k in PI) s.p[k] += k === 'ER' && row[10] != null ? row[10] : row[PI[k]];   // 자책점: 실책으로 난 점수 뺀 값 (예전 박스는 실점)
      const d = row[8]; if (d === 'W') s.p.W++; else if (d === 'L') s.p.L++; else if (d === 'S') s.p.SV++; else if (d === 'H') s.p.HLD++;
    }
  }
  // 수비 기록 (2026-12-24 사용자 요청): s.f = [수비 기회, 실책, 호수비, 도루 저지, 도루 허용, 외야 송구 아웃]
  function addFld(stats, box) { for (const id in box.f || {}) { const s = stats[id]; if (!s) continue; const a = s.f || (s.f = [0, 0, 0, 0, 0, 0]), b = box.f[id]; for (let i = 0; i < 6; i++) a[i] += b[i] || 0; } }
  function addStand(stand, box) {
    const a = stand[box.a], h = stand[box.h];
    a.rs += box.sc[0]; a.ra += box.sc[1]; h.rs += box.sc[1]; h.ra += box.sc[0];
    if (box.win === box.a) { a.w++; h.l++; } else if (box.win === box.h) { h.w++; a.l++; } else { a.t++; h.t++; }
  }
  // 팀 기록 (2026-12-23 사용자 요청): 경기마다 구단별로 더해 둔다 — 선수 기록을 더하면 시즌 중 이적한 선수의 옛 기록이 새 구단으로 따라간다
  const TMK = ['PA', 'AB', 'H', 'D', 'T', 'HR', 'RBI', 'SB', 'BB', 'K'];
  function addTeam(cur, box) {
    const A = cur.tst || (cur.tst = {});
    for (const tid of [box.a, box.h]) { const x = A[tid] || (A[tid] = { n: 0, outs: 0, ER: 0 }); x.n++; for (const r of box.b[tid] || []) for (const k of TMK) x[k] = (x[k] || 0) + (r[BI[k]] || 0); for (const r of box.p[tid] || []) { x.outs += r[1] || 0; x.ER += (r[10] != null ? r[10] : r[4]) || 0; } }
  }
  function teamStats(lg) {   // 순위 순. 시즌 중간에 생긴 저장(앞 경기가 빠짐)은 선수 기록을 더해서 보여 준다
    const cur = lg.cur, S0 = leagueStandings(lg), A = cur.tst || {}, full = S0.every(s => ((A[s.id] || {}).n || 0) === s.w + s.l + s.t), B = {};
    if (!full) for (const id in cur.stats) { const s = cur.stats[id], x = B[s.t] || (B[s.t] = { outs: 0, ER: 0 }); for (const k of TMK) x[k] = (x[k] || 0) + (s.b[k] || 0); x.outs += s.p.outs || 0; x.ER += s.p.ER || 0; }
    return S0.map(s => { const x = (full ? A : B)[s.id] || {}, v = k => x[k] || 0, AB = v('AB'), PA = v('PA');
      return { id: s.id, name: s.name, rank: s.rank, g: s.w + s.l + s.t, pct: s.pct, gb: s.gb, R: s.rs, RA: s.ra, avg: AB ? v('H') / AB : 0, ops: AB ? (v('H') + v('BB')) / PA + (v('H') + v('D') + v('T') * 2 + v('HR') * 3) / AB : 0, era: x.outs ? x.ER * 27 / x.outs : 0, H: v('H'), HR: v('HR'), RBI: v('RBI'), SB: v('SB'), BB: v('BB'), K: v('K') }; });
  }
  const pct = s => (s.w + s.l) ? s.w / (s.w + s.l) : 0;
  function standList(stand, teams) {
    const list = teams.map(t => Object.assign({ id: t.id, name: t.name }, stand[t.id]));
    list.sort((x, y) => pct(y) - pct(x) || (y.w - y.l) - (x.w - x.l) || (y.rs - y.ra) - (x.rs - x.ra));
    const top = list[0];
    list.forEach((s, i) => { s.rank = i + 1; s.pct = pct(s); s.gb = i ? ((top.w - s.w) + (s.l - top.l)) / 2 : 0; });
    return list;
  }

  // ================================================================
  // 기본 로스터 생성 (원작 리그와 같은 28명 구성·능력 분포)
  // ================================================================
  const TPL = {
    C: { def: 8, arm: 8, spd: -8, con: -3 }, '1B': { pow: 8, def: -6, spd: -8 }, '2B': { def: 5, spd: 4, pow: -8 },
    SS: { def: 8, arm: 6, spd: 4, pow: -8 }, '3B': { pow: 3, arm: 5 }, OF: { spd: 3 }, LF: { spd: 3 }, CF: { spd: 3 }, RF: { spd: 3 }, DH: { pow: 8, def: -15, spd: -8 },
    SP: { sta: 8 }, RP: { vel: 5, sta: -15 },
  };
  const ROSTER = [['C', 's'], ['1B', 's'], ['2B', 's'], ['3B', 's'], ['SS', 's'], ['LF', 's'], ['CF', 's'], ['RF', 's'], ['DH', 's'],
    ['C', 'b'], ['2B', 'b'], ['SS', 'b'], ['CF', 'b'], ['SP', 'p'], ['SP', 'p'], ['SP', 'p'], ['SP', 'p'], ['SP', 'p'], ['RP', 'p'], ['RP', 'p'], ['RP', 'p'],
    ['1B', 'b'], ['3B', 'b'], ['RF', 'b'], ['SP', 'x'], ['SP', 'x'], ['RP', 'r'], ['RP', 'r']];
  function genPlayer(R, id, pos, base, o) {
    const role = (pos === 'SP' || pos === 'RP') ? 'P' : 'B';
    const keys = role === 'B' ? S.BAT : S.PIT, tpl = TPL[pos] || {};
    const star = o.star != null ? (o.star ? 12 : 0) : (R.chance(0.08) ? 12 : 0);
    const r = {}; for (const k of S.ALL) r[k] = 20;
    for (const k of keys) r[k] = Math.round(clamp(base + star + (tpl[k] || 0) + R.gauss() * 9, 22, 96));
    let name = o.name;
    if (!name) name = o.foreign ? R.pick(DATA.foreign) : R.pick(DATA.surnames) + R.pick(DATA.given1) + R.pick(DATA.given2);
    if (o.foreign && o.used) { for (let t = 0; t < 30 && o.used.has(name); t++) name = R.pick(DATA.foreign); o.used.add(name); }   // 72차: 외국인 이름이 리그 안에서 겹치지 않게
    const hb = R(), bats = hb < 0.03 ? "S" : hb < 0.38 ? "L" : "R", throws = role === "P" ? (R() < 0.28 ? "L" : "R") : (pos === "1B" && R() < 0.2 ? "L" : "R");   // 투타 (좌우 상성용)
    return { id, name, pos, role, r, foreign: !!o.foreign, num: R.int(1, 99), bats, throws };
  }
  // 178·179차: 모든 모드 — 첫 로스터의 이름만 KBO 실제 선수로 (능력치·자리는 그대로). 첫 로스터 id = '구단:번호', 나중에 들어온 신인은 건드리지 않는다
  // old25: 하던 저장을 바꿀 때만 — 2025 시즌 명단 (data.js kbo25)
  const kboSet = old25 => old25 ? DATA.kbo25 : { rosters: DATA.kboRosters, more: {}, foreign: DATA.kboForeign, born: DATA.kboBorn };
  function kboNames(players, old25) {
    const K = kboSet(old25);
    for (const td of DATA.teams) {
      const pool = (K.rosters[td.id] || []).concat(K.more[td.id] || []).map(s => s.split(' ')), F = K.foreign[td.id]; let fp = 1, hN = 0;
      ROSTER.forEach(([pos], i) => {
        const p = players[td.id + ':' + i]; if (!p) return;
        const born = K.born[td.id] || {};   // 2026-12-19: 실제 출생연도 (p.by) → 나이 = 리그 연도 − 출생연도
        if (p.aq) { const a = DATA.kboAsia[td.id]; p.name = a[0]; p.by = a[2]; p.na = a[3]; return; }   // 아시아쿼터
        if (p.foreign) { const f = isPitcher(p) ? F[fp++] : F[0] === undefined || !hN++ ? F[0] : F[4]; if (f) { p.name = f; if (born[f]) p.by = born[f]; } else if (!old25) p.by = 1997; return; }
        for (const w of pos === 'DH' ? ['DH', '1B', 'OF'] : [simPos(pos)]) { const j = pool.findIndex(x => x[1] === w); if (j >= 0) { const x = pool.splice(j, 1)[0], y = +x[2] || born[x[0]]; p.name = x[0]; if (y) p.by = y; return; } }
      });
    }
    return players;
  }
  // 실력 등급 (data.js kboGrade): 등급마다 가운데 OVR이 있고 새 게임마다 ±4 안에서 달라진다. 세부 능력치는 생성값의 개성을 60%만 남기고 특징을 더한다
  const GRD = { 'S+': 88, S: 85, 'A+': 81, A: 77, 'B+': 73, B: 70, 'B-': 67, 'C+': 63, C: 60, sd: 2, max: 4, tag: 8, keep: 0.6, pot: [0, 80, 87], potSd: 3 };
  const GTAG = { 장: 'pow', 교: 'con', 선: 'eye', 발: 'spd', 수: 'def', 어: 'arm', 속: 'vel', 위: 'stf', 제: 'ctl', 변: 'brk', 체: 'sta', 멘: 'men' };
  let gradeMap = null;
  function gradeOf(tid, name, pos) {   // 같은 구단에 같은 이름이 있으면 표에 "이름/자리"로 적는다
    if (!gradeMap) { gradeMap = {}; for (const t in DATA.kboGrade || {}) { const m = gradeMap[t] = {}; for (const s of DATA.kboGrade[t].split(',')) { const x = s.match(/^(\S+) ([^:*]+)(?::([^*]+))?(\**)(-\d+)?$/); if (x) m[x[2]] = { g: x[1], tag: (x[3] || '').split('').map(c => GTAG[c]).filter(Boolean), pot: x[4].length, adj: +x[5] || 0 }; } } }
    const m = gradeMap[tid] || {}; return m[name + "/" + pos] || m[name] || null;
  }
  const gBell = R => clamp(R.gauss() * GRD.sd, -GRD.max, GRD.max);
  function setOvr(p, t) {   // 모든 주요 능력치를 같은 폭으로 올리고 내려 OVR을 맞춘다
    const keys = isPitcher(p) ? S.PIT : S.BAT, r0 = Object.assign({}, p.r), at = d => { for (const k of keys) p.r[k] = Math.round(clamp(r0[k] + d, 22, 99)); return dispOvr(p.r, p.pos); };
    let lo = -60, hi = 60; for (let n = 0; n < 9; n++) { const m = (lo + hi) / 2; if (at(m) < t) lo = m; else hi = m; } at(hi); rateCache.delete(p); return p;
  }
  function gradeOne(R, tid, p, def) {   // def: 표에 없는 선수의 가운데 OVR
    const e = gradeOf(tid, p.name, p.pos), t = Math.round((e ? GRD[e.g] : def) + gBell(R)), keys = isPitcher(p) ? S.PIT : S.BAT, tpl = TPL[p.pos] || {}, avg = keys.reduce((a, k) => a + p.r[k] - (tpl[k] || 0), 0) / keys.length;
    for (const k of keys) p.r[k] = clamp(avg + (tpl[k] || 0) + (p.r[k] - (tpl[k] || 0) - avg) * GRD.keep + (e && e.tag.indexOf(k) >= 0 ? GRD.tag : 0), 22, 96);
    setOvr(p, t); if (e && e.pot) p.pot = Math.max(t, Math.round(GRD.pot[e.pot] + e.adj + R.gauss() * GRD.potSd)); return p;
  }
  function gradeAll(seed, teams, players) {
    for (const t of teams) t.roster.forEach((id, i) => { const p = players[id], kind = ROSTER[i][1], pos = ROSTER[i][0]; gradeOne(makeRng(hash(`grade|${seed}|${id}`)), t.id, p, p.foreign ? p.aq ? 74 : 78 : kind === 's' ? 70 : kind === 'b' ? 62 : kind === 'p' ? 68 : 63); });
  }
  function makeRosters(seed, old, cap, plain) {   // old: true = 179차 전 가상 이름, '25' = 2025 시즌 명단 (둘 다 하던 인생모드 저장을 바꿀 때만 쓴다) · cap: 최고 OVR 80 안팎 (온라인 랭킹전만)
    const top = cap ? capTop : p => p;
    const R = makeRng(hash('rosters|' + seed));
    const BAL = S.BAL, players = {}, teams = [];
    const usedF = new Set();   // 외국인 이름 (리그 안에서 한 번씩)
    for (const td of DATA.teams) {
      const sB = (td.bat - 100) * 0.8, sP = (td.pit - 100) * 0.5;
      const real = ((old ? DATA.realRosters : DATA.kboRosters)[td.id] || []).map(s => { const [name, pos, , star] = s.split(' '); return { name, pos, star: star === 'S' }; });
      const take = pos => { const want = simPos(pos), acc = pos === 'DH' ? ['DH', '1B', 'OF'] : [want]; for (const w of acc) { const i = real.findIndex(x => x.pos === w); if (i >= 0) return real.splice(i, 1)[0]; } return null; };
      let fHit = R.pick([1, 3, 5, 6, 8]); if (!old) fHit = { '1B': 1, '3B': 3, LF: 5, CF: 6, RF: 7, DH: 8 }[DATA.kboForeign[td.id][3]] || fHit;   // 외국인 타자는 실제 포지션 자리로
      let spN = 0;
      // 아시아쿼터 자리 (구단당 1명): 선발이면 세 번째 선발, 불펜이면 마지막 불펜 자리 · 외국인 타자가 둘인 구단은 외국인 투수가 한 명
      const KF = old ? [] : DATA.kboForeign[td.id], AQ = old ? null : DATA.kboAsia[td.id], aqI = AQ ? AQ[1] === 'SP' ? 15 : 20 : -1, fH2 = KF[4] ? { LF: 5, CF: 6, RF: 7, DH: 8 }[KF[5]] : -1, spF = KF[4] ? 1 : 2;
      const t = { id: td.id, name: td.name, color: td.color, roster: [] };
      ROSTER.forEach(([pos, kind], i) => {
        let base, foreign = false; const aq = i === aqI;
        if (kind === 's') { base = BAL.starterBase + sB; if (i === fHit || i === fH2) { foreign = true; base += 6; } }
        else if (kind === 'b') base = BAL.benchBase + sB;
        else if (kind === 'x') base = BAL.spCandBase + sP;
        else if (kind === 'r') base = BAL.rpExtraBase + sP;
        else if (pos === 'SP') { spN++; base = 47.5 + sP; if (spN <= spF) { foreign = true; base += 8; } }
        else base = 50 + sP;
        if (aq) { foreign = true; base += 4; }
        const rp = foreign ? null : take(pos);
        const id = td.id + ':' + i;
        players[id] = top(aiKeyBoost(genPlayer(R, id, pos, base + MB.ai.boost, { foreign, name: rp && rp.name, star: rp ? rp.star : i === fHit && !old && KF[0] === (DATA.kboStarF || {})[td.id] ? true : undefined, used: usedF })));   // 컴퓨터 구단 능력치 올림
        if (aq) players[id].aq = 1;
        t.roster.push(id);
      });
      teams.push(t);
    }
    if (old !== true) kboNames(players, old === '25');
    if (!old && !cap && !plain) gradeAll(seed, teams, players);
    return { teams, players };
  }

  // ================================================================
  // 자동 편성 (컴퓨터 구단 · '자동 편성' 버튼)
  // ================================================================
  // pool: 선수 객체 배열 → { bat: [{id, slot}]×9 (타순), sp: [id×n], CL, SU: [id,id], MR: [ids], LR: [ids] }
  function autoLineup(pool, nSP) {
    nSP = nSP || 5;
    const bats = pool.filter(isBatter), pits = pool.filter(isPitcher);
    const taken = new Set(), field = {};
    // 자리마다 제 포지션 선수를 먼저 세우고, 남은 선수가 자리를 옮겨서라도 확실히 나으면 그때 바꾼다 (2026-12-23: 잘하는 좌익수가 중견수로 가고 중견수가 좌익수로 밀리던 문제)
    const SL = ['C', 'SS', '2B', 'CF', '3B', 'RF', 'LF', '1B'], SC = {};
    for (const slot of SL) {
      // 제 포지션 선수를 우선 (다른 포지션은 한참 더 잘 칠 때만 · 내야 ↔ 외야는 뛸 선수가 없을 때만)
      const ofS = /^[LCR]F$/.test(slot), far = p => p.role !== 'TW' && simPos(p.pos) !== 'DH' && (simPos(p.pos) === 'OF') !== ofS && slot !== '1B';
      const score = p => S.ovrAt(effR(p, slot), simPos(slot)) + (natural(p, slot) ? 0 : far(p) ? -40 : -10) + (simPos(p.pos) === 'DH' && slot !== '1B' ? -10 : 0);
      const m = SC[slot] = new Map(bats.map(p => [p.id, score(p)])), c = bats.filter(p => !taken.has(p.id) && natural(p, slot)).sort((a, b) => m.get(b.id) - m.get(a.id))[0];
      if (c) { field[slot] = c.id; taken.add(c.id); }
    }
    for (let n = 0; n < 40; n++) {   // 빈자리 채우기 · 더 나은 선수로 바꾸기 (가장 이득이 큰 것부터)
      let best = null;
      for (const slot of SL) for (const p of bats) if (!taken.has(p.id)) { const g = SC[slot].get(p.id) - (field[slot] ? SC[slot].get(field[slot]) : -1000); if (g > 0 && (!best || g > best.g)) best = { g, slot, id: p.id }; }
      if (!best) break; if (field[best.slot]) taken.delete(field[best.slot]); field[best.slot] = best.id; taken.add(best.id);
    }
    const restB = bats.filter(p => !taken.has(p.id)).sort((a, b) => S.ovrAt(b.r, 'DH') - S.ovrAt(a.r, 'DH'));
    if (restB.length) { field.DH = restB[0].id; taken.add(restB[0].id); }
    const nine = BAT_POS.filter(s => field[s]).map(s => ({ id: field[s], slot: s }));
    const byId = Object.fromEntries(pool.map(p => [p.id, p]));
    const off = x => { const b = bRates(byId[x.id]); return b.bb * 1.4 + (1 - b.k) * b.babip * 1.1 + b.hr * 2.5; };
    const ranked = nine.slice().sort((a, b) => off(b) - off(a));
    const order = [ranked[1], ranked[3], ranked[0], ranked[2], ranked[4], ranked[5], ranked[6], ranked[7], ranked[8]].filter(Boolean);
    // 투수: 이도류는 타선에 있어도 선발로 쓸 수 있다
    const pTaken = new Set();
    // 선발 자원(SP·이도류)을 먼저, 모자라면 불펜에서 채운다
    const spScore = p => S.ovrAt(p.r, 'SP') + (p.pos === 'SP' || p.role === 'TW' ? 1000 : 0);
    const sp = pits.slice().sort((a, b) => spScore(b) - spScore(a)).slice(0, nSP).map(p => p.id);
    sp.forEach(id => pTaken.add(id));
    const rp = pits.filter(p => !pTaken.has(p.id) && (p.role !== 'TW' || !taken.has(p.id))).sort((a, b) => (S.ovrAt(b.r, 'RP') + (b.closer ? 5 : 0)) - (S.ovrAt(a.r, 'RP') + (a.closer ? 5 : 0)));
    const relief = rp.filter(p => simPos(p.pos) === 'RP'), longs = rp.filter(p => simPos(p.pos) !== 'RP');
    const CL = relief[0] ? relief[0].id : (longs[0] ? longs.shift().id : null);
    const SU = relief.slice(1, 3).map(p => p.id);
    const MR = relief.slice(3).map(p => p.id);
    const LR = longs.filter(p => p.id !== CL).map(p => p.id);
    return { bat: order, sp, CL, SU, MR, LR };
  }
  // 라인업 검사 → 문제 목록 (빈 배열이면 OK)
  function checkLineup(lu, byId, o) {
    o = o || {};
    const errs = [];
    const bat = (lu.bat || []).filter(x => x && x.id);
    if (bat.length !== 9) errs.push('타순 9명을 모두 채워야 한다');
    const slots = bat.map(x => x.slot);
    for (const s of BAT_POS) if (slots.filter(x => x === s).length !== 1) errs.push(`${POS_KO[s]} 자리를 한 명이 맡아야 한다`);
    const ids = bat.map(x => x.id);
    if (new Set(ids).size !== ids.length) errs.push('같은 선수가 타순에 두 번 들어갔다');
    for (const id of ids) { const p = byId[id]; if (!p) errs.push('없는 선수가 타순에 있다'); else if (!isBatter(p)) errs.push(`${Sim.josa(p.name, "은", "는")} 투수라 타순에 넣을 수 없다`); }
    const pIds = [].concat(lu.sp || [], lu.CL ? [lu.CL] : [], lu.CL2 ? [lu.CL2] : [], lu.SU || [], lu.MR || [], lu.LR || []).filter(Boolean);
    if ((lu.sp || []).filter(Boolean).length < (o.nSP || 5)) errs.push(`선발 ${o.nSP || 5}명을 모두 정해야 한다`);
    if (new Set(pIds).size !== pIds.length) errs.push('같은 투수가 두 보직에 들어갔다');
    for (const id of pIds) { const p = byId[id]; if (!p) errs.push('없는 투수가 있다'); else if (!isPitcher(p)) errs.push(`${Sim.josa(p.name, "은", "는")} 타자라 투수로 쓸 수 없다`); }
    for (const id of pIds) if (ids.indexOf(id) >= 0 && byId[id] && byId[id].role !== 'TW') errs.push(`${Sim.josa(byId[id].name, "은", "는")} 이도류가 아니라 타자·투수를 겸할 수 없다`);
    return Array.from(new Set(errs));
  }

  // ================================================================
  // 리그모드
  // ================================================================
  const MONTHS = ['3·4월', '5월', '6월', '7월', '8월', '9월'];
  function leagueSchedule(seed, teamIds, nw) {   // nw: 2026-12-24 (사용자 요청) 3연전 다섯 번 + 마지막에 남은 한 경기
    // KBO처럼 시리즈로: 원형 순환 9라운드를 한 라운드씩 같은 상대와 연전(3연전·2연전). 팀당 상대별 16경기 = 3연전 4번 + 2연전 2번, 홈·원정 8경기씩.
    const R = makeRng(hash('sched|' + seed));
    const n = teamIds.length, days = [];
    const arr = teamIds.slice();
    const base = [];
    for (let r = 0; r < n - 1; r++) {
      const d = [];
      for (let i = 0; i < n / 2; i++) d.push([arr[i], arr[n - 1 - i]]);
      base.push(d);
      arr.splice(1, 0, arr.pop());
    }
    const per = MB.league.games / (n - 1);   // 상대별 경기 수 (16)
    const plan = schedPlan(nw);   // 16 → 3·3·3·3·2·2 (날짜도 같은 계획으로 요일에 맞춘다) · 새 일정은 3·3·3·3·3·1
    if (nw) base.forEach((d, r) => d.forEach((g, i) => { if (i ? i % 2 : r % 2) g.reverse(); }));   // 홈·원정이 한 팀에 몰리지 않게
    let last = -1;
    plan.forEach((len, c) => {
      const order = R.shuffle(base.map((_, i) => i));
      if (order[0] === last) [order[0], order[1]] = [order[1], order[0]];   // 같은 상대와 연전이 이어 붙지 않게
      last = order[order.length - 1];
      for (const i of order) { const games = base[i].map(([x, y]) => c % 2 ? [y, x] : [x, y]); for (let g = 0; g < len; g++) days.push(games); }
    });
    return days;
  }
  function schedFix(lg) {   // 2026-12-26 (사용자 요청): 예전 일정으로 시작한 시즌도 막판 2연전 두 바퀴를 3연전 한 바퀴 + 한 경기로 바꾼다. 앞의 네 바퀴는 두 일정이 똑같다
    const c = lg.cur, n = 12 * (lg.teams.length - 1); if (!c || c.phase !== 'reg' || (lg.s3 && lg.s3 <= lg.year) || c.day >= n || !c.sched || c.sched.length !== MB.league.games) return false;
    const N = leagueSchedule(lg.seed + ':' + lg.season, lg.teams.map(t => t.id), 1); if (N.length !== c.sched.length) return false;
    const k9 = d => d.map(g => g.slice().sort().join()).sort().join('|'); for (let d = 0; d < n; d += 3) if (k9(N[d]) !== k9(c.sched[d])) return false;   // 대진 순서가 다르면 손대지 않는다
    c.sched = c.sched.slice(0, n).concat(N.slice(n)); lg.s3 = lg.year; return true;
  }
  // 경기 날짜: KBO처럼 요일에 맞춘 시리즈. 3월 28일 이후 첫 화요일 개막.
  //   3연전은 화~목 · 금~일, 2연전은 화~수 · 목~금 · 토~일. 월요일은 쉰다. day = 정규시즌 경기일 번호(0부터)
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const dateCache = {};
  function schedPlan(nw) { const per = MB.league.games / (MB.league.teams - 1), plan = []; if (nw) { for (let left = per; left > 0; left -= 3) plan.push(Math.min(3, left)); return plan; } for (let left = per; left > 0;) { const k = left === 4 ? 2 : left >= 3 ? 3 : left; plan.push(k); left -= k; } return plan; }   // 16 → 3·3·3·3·2·2
  function gameDate(year, day, brk) {   // brk: 183차 인생모드 — 후반기 첫 시리즈(화~목) 뒤 금~월 나흘을 올스타 휴식기로 비운다
    const yr = year | 0, nw = brk > 1; brk = brk === true || !!(brk & 1); const key = `${yr}${brk ? 'b' : ''}${nw ? 'n' : ''}`;   // brk: 1 휴식기 · 2 새 일정(3연전 위주)
    if (!dateCache[key]) {
      const list = [], rounds = MB.league.teams - 1, half = schedPlan(nw).reduce((a, n) => a + n, 0) * rounds / 2, at = dt => ({ y: yr, m: dt.getUTCMonth() + 1, d: dt.getUTCDate(), w: WD[dt.getUTCDay()] });
      const week = new Date(Date.UTC(yr, 2, 28)); while (week.getUTCDay() !== 2) week.setUTCDate(week.getUTCDate() + 1);   // 첫 화요일
      const OFF = { 3: [0, 3], 2: [0, 2, 4], 1: [0, 1, 2, 3, 4, 5] };   // 화요일부터 며칠 뒤에 시리즈가 시작하나
      let lenNow = null, slot = 0;
      for (const len of schedPlan(nw)) for (let r = 0; r < rounds; r++) {
        if (nw && len === 1 && lenNow === 3) { lenNow = 1; slot = slot ? 3 : 0; }   // 남은 한 경기씩: 마지막 3연전 바로 뒤부터
        if (len !== lenNow) { if (lenNow !== null && slot) { week.setUTCDate(week.getUTCDate() + 7); } lenNow = len; slot = 0; }   // 시리즈 길이가 바뀌면 다음 주 화요일부터
        if (brk && slot && list.length === Math.floor(half) + 3) { week.setUTCDate(week.getUTCDate() + 7); slot = 0; }
        const s = new Date(week); s.setUTCDate(s.getUTCDate() + OFF[len][slot]);
        for (let g = 0; g < len; g++) { const dt = new Date(s); dt.setUTCDate(dt.getUTCDate() + g); list.push(at(dt)); }
        if (++slot >= OFF[len].length) { slot = 0; week.setUTCDate(week.getUTCDate() + 7); }
      }
      // 정규시즌 뒤 (포스트시즌 날짜용): 월요일 빼고 이어서
      const d = new Date(Date.UTC(list[list.length - 1].y, list[list.length - 1].m - 1, list[list.length - 1].d));
      for (let k = 0; k < 60; k++) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() !== 1) list.push(at(d)); else k--; }
      dateCache[key] = list;
    }
    return dateCache[key][Math.max(0, Math.min(day, dateCache[key].length - 1))];
  }
  const dateTxt = (year, day) => { const g = gameDate(year, day); return `${g.m}월 ${g.d}일 (${g.w})`; };
  // 포스트시즌 날짜: 정규시즌 끝나고 사흘 뒤부터, 시리즈 사이 하루 휴식
  function postDate(year, seasonDays, roundIdx, gameNo) { return dateTxt(year, seasonDays + 2 + roundIdx * 8 + gameNo); }
  // 월 구분은 실제 날짜 기준 (3·4월을 한 구간으로)
  const monthOf = (day, year) => { const m = gameDate(year || 2027, day).m; return Math.max(0, Math.min(MONTHS.length - 1, m - 4)); };
  // 온라인모드: 내 구단을 뺀 9팀을 유저 구단으로. 지금은 서버가 없어 가상 유저 —
  // 구단 이름을 바꾸고, 그 유저가 원작에서 키운 선수(보관함 카드)처럼 강한 선수 몇 명을 로스터에 더한다
  const USER_CLUBS = [['서울 번개', '#2b4c9b'], ['부산 파도', '#0b6e4f'], ['대구 사자굴', '#9b2b2b'], ['광주 호랑이굴', '#6b3fa0'], ['인천 등대', '#b5651d'], ['수원 성곽', '#1f6f8b'], ['대전 은하', '#7a7a1d'], ['창원 공룡알', '#333333'], ['울산 고래', '#14627a'], ['청주 직지', '#7a3d14']];
  function userClubs(seed, teams, players, mySlot) {
    const R = makeRng(hash('users|' + seed)), names = R.shuffle(USER_CLUBS.slice()), U = MB.online;
    const POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH', 'SP', 'SP', 'SP', 'RP', 'CL'];
    let k = 0;
    for (const t of teams) {
      if (t.id === mySlot) continue;
      const [name, color] = names[k++];
      t.name = name; t.color = color; t.user = true;
      const n = R.int(U.userCards[0], U.userCards[1]);
      for (let i = 0; i < n; i++) {
        const pos = R.pick(POS), id = t.id + ':u' + i;
        const p = genPlayer(R, id, pos === 'CL' ? 'RP' : pos, R.range(U.userBase[0], U.userBase[1]), { star: false });
        p.pos = pos; p.user = true; p.closer = pos === 'CL';
        players[id] = p; t.roster.push(id);
      }
    }
  }
  // 랭킹전 새 구단 (사용자 요청 2026-12-30): 이어받는 구단 없이 모두 새로 만든 가상의 선수로 시작한다. 전력은 중간 구단과 비슷하게
  function foundClub(seed, t, players) {
    const R = makeRng(hash('found|' + seed)), B = S.BAL, base = { s: B.starterBase + 1, b: B.benchBase, x: B.spCandBase, r: B.rpExtraBase, p: 51 };
    ROSTER.forEach(([pos, kind], i) => { const id = t.id + ':' + i; if (players[id]) players[id] = capTop(aiKeyBoost(genPlayer(R, id, pos, base[kind] + MB.ai.boost, { star: false }))); });
  }
  function newLeague(o) {
    const seed = o.seed >>> 0;
    const { teams, players } = makeRosters(seed, false, o.online && !o.ol);
    const mine = teams.find(t => t.id === o.slot); if (o.fresh) foundClub(seed, mine, players);
    const club = { name: o.name || mine.name, emblem: o.emblem || '⚾', color: o.color || mine.color, from: o.fresh ? "" : mine.name };
    mine.name = club.name; mine.color = club.color; mine.mine = true;
    if (o.online && !o.real && !o.ol) userClubs(seed, teams, players, o.slot);   // real: 실제 유저 온라인 랭킹전 (다른 9팀은 연습 상대로만) · ol: 온라인 리그전 (다른 9팀은 서버에서 받은 유저 구단)
    const lg = { v: 1, mode: o.ol ? 'onleague' : o.online ? 'online' : 'league', seed, my: o.slot, club, year: o.year || 2027, season: 1, teams, players, cards: {}, lineup: null, lineups: {}, hist: [], cardRec: {}, ageV: 1, capV: 1 };
    for (const t of teams) lg.lineups[t.id] = autoLineup(t.roster.map(id => players[id]));
    signCards(lg, o.vault || { cards: [] });   // 70차: 내 구단 = 원래 구단 선수(이름 바꿈). 보관함 카드는 라인업에 넣을 때 나이를 골라 들어온다
    lg.lineup = myAutoLineup(myPool(lg), bpN(lg), bnN(lg));
    lg.aiV = 2;   // 컴퓨터 구단은 처음부터 능력치를 올려 만든다 (makeRosters)
    startLeagueSeason(lg); mgrGoal(lg);
    if (o.real && !o.ol) onInit(lg, o.day || onDayKey());
    if (o.real || o.ol) { lg.reg = { day: o.day || onDayKey(), n: 0, first: true }; regSet(lg, lg.reg.day, true); }   // 처음 라인업은 자동 등록 (등록 횟수 안 씀)
    return lg;
  }
  function startLeagueSeason(lg) {
    const ids = lg.teams.map(t => t.id); if (!lg.s3) lg.s3 = lg.year;   // s3: 새 일정을 쓰기 시작한 해
    lg.cur = {
      season: lg.season, year: lg.year, sseed: hash(lg.seed + '|S' + lg.season), day: 0, sched: leagueSchedule(lg.seed + ':' + lg.season, ids, 1),
      stand: Object.fromEntries(ids.map(id => [id, { w: 0, l: 0, t: 0, rs: 0, ra: 0 }])), stats: {}, done: {}, myBox: {}, myGames: [],
      rot: Object.fromEntries(ids.map(id => [id, 0])), pUse: {}, post: null, champion: null, phase: 'reg', pre: 0,   // 75차: pre = 개막 전 비시즌 달 (0 = 1월, 1 = 2월, 2 = 개막 준비 끝)
    };
  }
  function lgPlayer(lg, id) { return lg.players[id] || lg.cards[id] || (lg.gone && lg.gone[id]) || (id && id[0] === 'o' && id[1] === ':' && lg.on && lg.on.ser ? oppPlayers(lg.on.ser.snap)[id.slice(2)] : undefined); }   // o: = 온라인 상대 유저 구단 선수 (시리즈 중에만)
  // 내 구단 선수 풀: 보관함 카드 + 보관함으로 못 채운 라인업 자리의 생성 선수(모든 능력치 65)
  function myPool(lg) { return (lg.teams.find(t => t.id === lg.my) || { roster: [] }).roster.map(id => lg.players[id]).filter(p => p && !inFarm(lg, p.id)).concat(Object.values(lg.cards).filter(p => !inFarm(lg, p.id) && p.id !== lg.sit)); }   // 2군 선수는 1군 경기에 못 나온다
  // 라인업 자리 수: 야수 9(지명타자 포함) · 선발 5 · 불펜 5 · 마무리 1 (보관함에는 불펜 6·마무리 2까지 두고 그중에서 고른다)
  const bpN = () => 5;   // 라인업 불펜 자리 수 (리그·온라인·보관함 같음)
  const MY_NEED = { C: 1, '1B': 1, '2B': 1, '3B': 1, SS: 1, LF: 1, CF: 1, RF: 1, DH: 1, SP: 5, RP: 6, CL: 1 };   // RP는 bpN(lg)로 바뀐다
  const FILL_V = 50;   // 내부값 50 = 화면 65
  function fillerPlayer(lg, pos, i) {
    const id = lg.my + ':f:' + pos + i, R = makeRng(hash('fill|' + lg.seed + '|' + id));
    const r = {}; for (const k of S.ALL) r[k] = FILL_V;
    return { id, name: R.pick(DATA.surnames) + R.pick(DATA.given1) + R.pick(DATA.given2), pos, role: pos === 'SP' || pos === 'RP' || pos === 'CL' ? 'P' : 'B', r, num: R.int(1, 99), filler: true, closer: pos === 'CL' || undefined };
  }
  const isCloser = p => p.pos === 'CL' || (p.pos === 'RP' && !!p.closer);   // 선발 카드의 closer 표시는 무시
  // 내 구단은 제 포지션 선수만 그 자리에 설 수 있다 (지명타자는 타자 누구나, 선발은 선발·이도류)
  function fitsSlot(p, slot) {
    if (!p) return false;
    if (slot === 'DH') return isBatter(p);
    if (slot === 'SP') return isPitcher(p) || p.role === 'TW';   // 73차: 투수는 선발·불펜·마무리 어디든 (감점 없음)
    if (slot === 'CL' || slot === 'RP') return isPitcher(p) && p.role !== 'TW';
    return isBatter(p) && (p.pos === slot || famOf(p, slot) >= MPOS.use);
  }
  // 내 구단 자동 편성: 자리마다 제 포지션 선수 중 가장 좋은 선수. 마무리 1(CL) · 불펜1·2(SU) · 불펜3~(MR). 라인업 밖 투수는 남는 불펜으로.
  function myAutoLineup(pool, nRP, nBN) {
    const taken = new Set(), field = {}, best = (slot, key) => pool.filter(p => !taken.has(p.id) && fitsSlot(p, slot)).sort((a, b) => S.ovrAt(effR(b, slot), key) - S.ovrAt(effR(a, slot), key))[0];
    for (const slot of ['C', 'SS', '2B', 'CF', '3B', 'RF', 'LF', '1B', 'DH']) { const c = best(slot, simPos(slot)); if (c) { field[slot] = c.id; taken.add(c.id); } }
    const nine = BAT_POS.filter(s => field[s]).map(s => ({ id: field[s], slot: s }));
    const byId = Object.fromEntries(pool.map(p => [p.id, p]));
    const off = x => { const b = bRates(byId[x.id]); return b.bb * 1.4 + (1 - b.k) * b.babip * 1.1 + b.hr * 2.5; };
    const ranked = nine.slice().sort((a, b) => off(b) - off(a));
    const bat = [ranked[1], ranked[3], ranked[0], ranked[2], ranked[4], ranked[5], ranked[6], ranked[7], ranked[8]].filter(Boolean);
    for (const s of BAT_POS) if (!field[s]) bat.push({ id: null, slot: s });   // 72차: 그 포지션 선수가 없어도 타순은 늘 9칸 (빈 칸은 경기 때 대신 나갈 선수로 메운다)
    const pick = (slot, n) => pool.filter(p => fitsSlot(p, slot) && !pTaken.has(p.id)).sort((a, b) => (slot === 'SP' ? (b.pos === 'SP' || b.role === 'TW') - (a.pos === 'SP' || a.role === 'TW') : (a.pos === 'SP') - (b.pos === 'SP') || (slot === 'CL' ? isCloser(b) - isCloser(a) : isCloser(a) - isCloser(b))) || S.ovrAt(b.r, slot === 'SP' ? 'SP' : 'RP') - S.ovrAt(a.r, slot === 'SP' ? 'SP' : 'RP')).slice(0, n).map(p => (pTaken.add(p.id), p.id));
    const pTaken = new Set();
    const sp = pick('SP', 5), cl = pick('CL', 1), rp = pick('RP', nRP || 6);
    const lu = { bat, sp, CL: cl[0] || null, CL2: null, SU: rp.slice(0, 2), MR: rp.slice(2), LR: [], v2: 1 };
    lu.BN = autoBench(pool, lu, nBN); if (nBN > BN_N) { bpInit(pool, lu); return lu; }
    lu.LR = benchPitchers(pool, lu); return lu;
  }
  // ---------- 불펜 10명과 역할 (2026-12-23 사용자 요청 — 리그모드·인생모드. 온라인 랭킹전은 예전 그대로) ----------
  //   lu.BP: 불펜 10칸(선수 id) · lu.BR: 칸마다 맡긴 역할. SU·MR·LR·CL은 BP에서 만들어 둔다 (다른 화면이 읽는다). 선발 로테이션에 든 투수도 불펜 칸에 함께 넣을 수 있다
  const BP_N = 10, BP_ENG = { cl: 'CL', su: 'SU', wn: 'WN', op: 'OP', ch: 'MR', lg: 'LR' };
  const BP_ROLE = {
    cl: { n: '마무리', s: '마무리', d: '9회 1~3점 앞선 세이브 상황에 1이닝. 홈에서 9회 동점일 때도 나온다. 한 명만 둘 수 있다.' },
    su: { n: '필승조 (셋업)', s: '필승조', d: '7~8회 동점이거나 4점 차 안으로 앞설 때 1이닝씩. 마무리에게 넘겨주는 다리다.' },
    wn: { n: '승리조 (중간)', s: '승리조', d: '필승조보다 앞인 6회쯤 앞서거나, 3점 차 안 접전에서 1이닝.' },
    op: { n: '원포인트 (좌타 전문)', s: '원포인트', d: '6~8회 접전에서 왼손 타자가 이어질 때 짧게 한두 타자. 왼손 투수에게 맡기면 좋다.' },
    ch: { n: '추격조', s: '추격조', d: '크게 지거나 크게 이길 때(4점 차 넘게) 길게는 2이닝. 필승조를 아껴 주고, 지는 경기를 끝까지 막는 패전처리도 맡는다.' },
    lg: { n: '롱릴리프', s: '롱릴리프', d: '선발이 5회도 못 채우고 내려왔을 때 2~3이닝. 체력 좋은 투수나 선발 출신이 맞다.' },
  };
  const BR0 = ['cl', 'su', 'su', 'wn', 'wn', 'wn', 'op', 'ch', 'lg', 'lg'];
  const bpOn = lg => !!lg && !lg.on && modeKey(lg) === 'lg';
  // 투구 수에 따른 휴식 (경기 단위): 많이 던질수록 오래 쉰다. 선발 약 100구면 4경기 = 5인 로테이션 간격. 포스트시즌은 최대 3경기
  const REST_NP = [[75, 4], [55, 3], [40, 2], [25, 1]];
  const restNeed = np => { const x = REST_NP.find(r => np >= r[0]); return x ? x[1] : 0; };
  function pitRest(lg, id, day) { const x = bpOn(lg) && lg.cur && lg.cur.np && lg.cur.np[id]; if (!x) return 0; let n = restNeed(x[1]); if (day >= 200) n = Math.min(3, n); return Math.max(0, n - (day - x[0] - 1)); }   // 앞으로 더 쉬어야 하는 경기 수
  const threeRow = (lg, id, d) => { const u = (lg.cur.pUse || {})[id] || []; return u.indexOf(d - 1) >= 0 && u.indexOf(d - 2) >= 0; };
  function pitWhy(lg, id, day) {   // 등판 못 하는 이유 (빈 글자 = 나갈 수 있다)
    if (!bpOn(lg) || !lg.cur) return ''; if (isHurt(lg, id, day)) return isNat(lg, id) ? '대표팀' : '부상'; const n = pitRest(lg, id, day), x = lg.cur.np && lg.cur.np[id];
    return n ? `${x[1]}구 던짐 · ${n}경기 휴식` : threeRow(lg, id, day) ? '이틀 연투 · 오늘 휴식' : '';
  }
  // 마무리·필승조·나머지 구원·선발 출신 순서 목록에서 10칸을 만든다
  function bpMake(CL, SU, MR, LR, P) {
    const u = new Set(), c = l => l.filter(id => id && P(id) && !u.has(id) && u.add(id)); const cl = c([CL]), su = c(SU.slice(0, 2)), mr = c(SU.slice(2).concat(MR)), lr = c(LR), o = [];
    const put = (id, r) => { if (id && o.length < BP_N) o.push([id, r]); }, lf = mr.findIndex((id, i) => i >= 2 && handOf(P(id), true) === 'L'), op = lf >= 0 ? mr.splice(lf, 1)[0] : null, lg = lr.splice(0, 2), nW = 3;
    if (!lg.length && mr.length > nW + 1) lg.push(mr.splice(mr.slice(nW).reduce((b, id, i, A) => (P(id).r.sta || 0) > (P(A[b]).r.sta || 0) ? i : b, 0) + nW, 1)[0]);
    cl.forEach(id => put(id, 'cl')); su.forEach(id => put(id, 'su')); const wn = mr.splice(0, nW), room = BP_N - o.length - wn.length - (op ? 1 : 0) - lg.length, me = mr.indexOf('ME'); if (me >= room && room > 0) mr.splice(room - 1, 0, mr.splice(me, 1)[0]);
    wn.forEach(id => put(id, 'wn')); put(op, 'op'); mr.slice(0, Math.max(0, room)).forEach(id => put(id, 'ch')); lg.forEach(id => put(id, 'lg')); for (const id of lr) put(id, 'ch');
    const free = BR0.slice(); for (const x of o) { const i = free.indexOf(x[1]); if (i >= 0) free.splice(i, 1); }
    while (o.length < BP_N) o.push([null, free.shift() || 'ch']);
    return { BP: o.map(x => x[0]), BR: o.map(x => x[1]) };
  }
  function bpSync(lu) {   // 불펜 칸 정리 + 예전 칸(SU·MR·LR·CL) 만들기
    if (!lu || !lu.BP) return; const s = new Set(); lu.BP = Array.from({ length: BP_N }, (_, i) => { const id = lu.BP[i] || null; if (!id || s.has(id)) return null; s.add(id); return id; });
    let c = 0; lu.BR = Array.from({ length: BP_N }, (_, i) => { const r = BP_ROLE[(lu.BR || [])[i]] ? lu.BR[i] : BR0[i]; return r === 'cl' && c++ ? 'su' : r; });
    const rot = new Set((lu.sp || []).slice(0, 5).filter(Boolean)), of = (...r) => lu.BP.filter((id, i) => id && !rot.has(id) && r.indexOf(lu.BR[i]) >= 0);
    lu.CL = of('cl')[0] || null; lu.CL2 = null; lu.SU = of('su'); lu.MR = of('wn', 'op', 'ch'); lu.LR = of('lg');
  }
  function bpInit(pool, lu) {   // 예전 저장·새 라인업: 지금 보직 그대로 10칸으로 옮기고 남는 칸은 좋은 투수부터
    const by = new Map(pool.map(p => [p.id, p])), P = id => by.get(id), used = new Set([].concat(lu.sp || [], [lu.CL], lu.SU || [], lu.MR || [], lu.LR || []).filter(Boolean));
    const more = pool.filter(p => isPitcher(p) && p.role !== 'TW' && !used.has(p.id)).sort((a, b) => S.ovrAt(b.r, 'RP') - S.ovrAt(a.r, 'RP')).map(p => p.id), all = (lu.MR || []).concat(lu.LR || [], more).filter(id => id && P(id)), st = id => P(id).pos === 'SP';
    Object.assign(lu, bpMake(lu.CL, lu.SU || [], all.filter(id => !st(id)), all.filter(st), P)); lu.PB = 1; bpSync(lu);
  }
  // 불펜 명단과 역할 [{ id, role }]: 내 구단은 내가 정한 대로, 다른 구단(인생모드는 내 구단도)은 그 팀 감독이 정한다
  function bpList(lg, tid, lu, okP) {

    if (lu.BP) return lu.BP.map((id, i) => ({ id, role: lu.BR[i] })).filter(x => x.id && (!okP || okP(x.id)));
    const f = l => (l || []).filter(id => id && lgPlayer(lg, id) && (!okP || okP(id))), rot = new Set((lu.sp || []).slice(0, 5)), g = l => f(l).filter(id => !rot.has(id)); const t9 = lg.teams.find(t => t.id === tid), h9 = new Set([].concat(lu.sp || [], lu.CL, lu.SU || [], lu.MR || [], lu.LR || []));
    // 1군 불펜이 10명이 안 되면 퓨처스에서 좋은 투수부터 올려 채운다 (추격조로)
    const n9 = 10 - new Set([].concat(g([lu.CL]), g(lu.SU), g(lu.MR), g(lu.LR))).size, ex = n9 > 0 && t9 && t9.fr ? f(t9.fr).filter(id => { const p = lgPlayer(lg, id); return isPitcher(p) && !p.il && !h9.has(id); }).sort((a, b) => dispOvr(lgPlayer(lg, b).r, 'RP') - dispOvr(lgPlayer(lg, a).r, 'RP')).slice(0, n9) : [];
    const b = bpMake(g([lu.CL])[0], g(lu.SU), g(lu.MR).concat(ex), g(lu.LR), id => lgPlayer(lg, id));
    return b.BP.map((id, i) => ({ id, role: b.BR[i] })).filter(x => x.id);
  }
  const bpRole = (lg, tid, id) => { const lu = tid === lg.my ? lg.lineup : lg.lineups[tid], x = lu && bpList(lg, tid, lu).find(x => x.id === id); return x ? BP_ROLE[x.role].s : ''; };
  // 라인업에 안 넣은 투수(보관함에 둔 나머지 불펜·마무리·선발)는 남는 불펜으로 자동 등판
  // 후보 타자 5명 (경기에 나갈 수 있는 벤치): 타순에 없는 타자 중 타격이 좋은 순
  const BN_N = 5, PB_N = 8, bnN = lg => lg && !lg.on && modeKey(lg) === 'lg' ? 10 : BN_N;   // 2026-12-23 (사용자 요청): 리그모드·인생모드는 후보 타자 10명 + 후보 투수 8명 (온라인은 5명 그대로)
  function autoBench(pool, lu, nBN) {
    const BN_N = nBN || 5;
    const used = new Set(lu.bat.map(b => b.id));
    const b = pool.filter(p => isBatter(p) && !used.has(p.id)).sort((x, y) => S.ovrAt(y.r, 'DH') - S.ovrAt(x.r, 'DH')).slice(0, BN_N).map(p => p.id);
    while (b.length < BN_N) b.push(null);
    return b;
  }
  function benchPitchers(pool, lu) {
    const used = new Set([].concat(lu.sp, [lu.CL, lu.CL2], lu.SU || [], lu.MR || [], lu.bat.map(b => b.id)).filter(Boolean));
    const A = pool.filter(p => isPitcher(p) && p.role !== 'TW' && !used.has(p.id)).sort((a, b) => S.ovrAt(b.r, 'RP') - S.ovrAt(a.r, 'RP')).map(p => p.id); if (!lu.PB) return A;
    const keep = (lu.LR || []).filter(id => A.indexOf(id) >= 0); return keep.concat(A.filter(id => keep.indexOf(id) < 0)).slice(0, PB_N);   // 후보 투수 8명: 고른 선수 먼저, 남는 칸은 좋은 투수부터
  }
  // 라인업이 제 포지션 규칙에 맞나 (안 맞는 칸 목록)
  function myLineupFit(lg) {
    const lu = lg.lineup, P = id => lgPlayer(lg, id), bad = [];
    for (const b of lu.bat) if (b.id && !fitsSlot(P(b.id), b.slot)) bad.push(`${P(b.id) ? P(b.id).name : '?'}: ${POS_KO[b.slot]} 자리에 설 수 없다`);
    const chk = (ids, slot, ko) => { for (const id of ids) if (id && !fitsSlot(P(id), slot)) bad.push(`${P(id) ? P(id).name : '?'}: ${ko} 자리에 설 수 없다`); };
    chk(lu.sp || [], 'SP', '선발'); chk([lu.CL, lu.CL2], 'CL', '마무리'); chk([].concat(lu.SU || [], lu.MR || []), 'RP', '불펜');
    return bad;
  }
  // 내 구단 선수 = 보관함 카드뿐 (생성 선수도 보관함 카드로 들어 있다). 바뀌어서 라인업에 없는 선수가 생기면 자동 편성.
  function syncMyRoster(lg) {
    const t = lg.teams.find(x => x.id === lg.my); t.roster = (lg.own || []).slice();   // 70차: 원래 구단 선수(이름 바꿈)는 그대로 내 선수
    if (lg.lineup) {
      const ids = new Set(myPool(lg).map(p => p.id)), lu = lg.lineup;
      const used = [].concat(lu.bat.map(b => b.id), lu.sp, [lu.CL, lu.CL2], lu.SU || [], lu.MR || [], lu.LR || []).filter(Boolean);
      if (!(lg.fillV >= 7)) lg.lineup = myAutoLineup(myPool(lg), bpN(lg), bnN(lg));
      else if (used.some(id => !ids.has(id))) {   // 빠진 선수(은퇴·삭제) 자리만 비운다 — 나머지 라인업은 그대로, 빈 칸은 경기 때 채운다
        const ok = id => id && ids.has(id) ? id : null;
        lu.bat.forEach(b => { b.id = ok(b.id); }); lu.sp = (lu.sp || []).map(ok); lu.CL = ok(lu.CL); lu.CL2 = ok(lu.CL2);
        lu.SU = (lu.SU || []).map(ok); lu.MR = (lu.MR || []).map(ok); lu.LR = (lu.LR || []).filter(id => ok(id)); if (lu.BN) lu.BN = lu.BN.map(ok);
      }
      if (lg.lineup.BP) { lg.lineup.BP = lg.lineup.BP.map(id => id && ids.has(id) ? id : null); bpSync(lg.lineup); }
    }
    lg.fillV = 7;
    if (lg.G && lg.lineup) {   // 2026-12-23: 후보 타자 8 · 후보 투수 8 (예전 저장은 칸을 늘려 채운다)
      const lu = lg.lineup, n = bnN(lg), pool = myPool(lg); lu.BN = lu.BN || [];
      if (lu.BN.length < n) { const inB = new Set(lu.bat.map(b => b.id).concat(lu.BN)), more = autoBench(pool.filter(p => !inB.has(p.id)), lu, n).filter(Boolean); while (lu.BN.length < n) lu.BN.push(more.shift() || null); }
      if (!lu.BP) bpInit(pool, lu); else bpSync(lu);   // 예전 저장(불펜 5 + 마무리 + 후보 투수 8) → 불펜 10명
    }
  }
  // 빈 칸 채우기 (경기 시작 때): 비어 있는 자리는 그 포지션의 남는 선수 중 가장 좋은 선수로 (불펜은 선수가 모자라면 빈 채로)
  function fillEmpty(lg) {
    const lu = lg.lineup; if (!lu) return false; if (lu.BP) bpSync(lu);
    for (const s of BAT_POS) if (!lu.bat.some(b => b.slot === s)) lu.bat.push({ id: null, slot: s });   // 72차: 타순이 9칸보다 적게 저장된 리그 바로잡기
    const used = new Set([].concat(lu.bat.map(b => b.id), lu.sp, [lu.CL], lu.SU || [], lu.MR || [], lu.BP || []).filter(Boolean));
    let changed = false;
    const pool = myPool(lg);
    const key = slot => slot === 'SP' ? 'SP' : slot === 'CL' || slot === 'RP' ? 'RP' : simPos(slot);
    const take = slot => {
      const p = pool.filter(q => !used.has(q.id) && fitsSlot(q, slot) && !(lg.G && lg.cur && isHurt(lg, q.id, nowDay(lg)))).sort((a, b) => ((b.pos === slot) - (a.pos === slot)) || S.ovrAt(b.r, key(slot)) - S.ovrAt(a.r, key(slot)))[0];
      if (!p) return null;
      used.add(p.id); changed = true; return p.id;
    };
    for (const b of lu.bat) if (!b.id) b.id = take(b.slot);
    if (lg.G && lu.BN) {   // 타순에 든 선수가 후보에도 남아 있으면 빼고 남는 타자로 채운다
      const inB = new Set(lu.bat.map(b => b.id).filter(Boolean)), seen = new Set(), bad = []; lu.BN.forEach((id, i) => { if (!id) return; if (inB.has(id) || seen.has(id)) { lu.BN[i] = null; bad.push(i); } else seen.add(id); });
      if (bad.length) { const Q = pool.filter(p => isBatter(p) && !p.filler && !inB.has(p.id) && !seen.has(p.id) && !(lg.cur && isHurt(lg, p.id, nowDay(lg)))).sort((a, b) => dispOvr(b.r, b.pos) - dispOvr(a.r, a.pos)); for (const i of bad) { const p = Q.shift(); lu.BN[i] = p ? p.id : null; } changed = true; }
    }
    if (lu.BP) {   // 불펜 10칸: 빈 선발 자리는 불펜에 있던 선발 출신도 올라간다. 불펜 빈 칸은 그 칸 역할을 그대로 이어받는다
      if (lu.sp.slice(0, 5).some(x => !x) || lu.sp.length < 5) lu.BP.forEach(id => { const p = id && lu.sp.indexOf(id) < 0 && lgPlayer(lg, id); if (p && p.pos === 'SP') used.delete(id); });
      for (let i = 0; i < 5; i++) if (!lu.sp[i]) { lu.sp[i] = take('SP'); const j = lu.BP.indexOf(lu.sp[i]); if (j >= 0) lu.BP[j] = null; }
      lu.BP.forEach(id => { if (id) used.add(id); }); lu.BP.forEach((id, i) => { if (!id) lu.BP[i] = take(lu.BR[i] === 'cl' ? 'CL' : 'RP'); }); bpSync(lu); return changed;
    }
    for (let i = 0; i < 5; i++) if (!lu.sp[i]) lu.sp[i] = take('SP');
    if (!lu.CL) lu.CL = take('CL');
    lu.SU = lu.SU || []; lu.MR = lu.MR || [];
    for (let i = 0; i < 2; i++) if (!lu.SU[i]) lu.SU[i] = take('RP');
    for (let i = 0; i < bpN(lg) - 2; i++) if (!lu.MR[i]) lu.MR[i] = take('RP');
    lu.MR.length = bpN(lg) - 2;
    if (changed) lu.LR = benchPitchers(myPool(lg), lu);
    return changed;
  }
  // 꼭 채워야 하는 칸(야수 9 · 선발 5 · 마무리)이 비었나. 불펜은 비어도 된다
  const hasEmpty = lu => !!lu && (lu.bat.some(b => !b.id) || lu.sp.slice(0, 5).some(x => !x) || lu.sp.length < 5 || (!lu.BP && !lu.CL));
  // 비우기: 라인업 칸을 전부 비운다 (빈 칸은 경기 시작 때 남는 선수로 채워진다)
  function clearMyLineup(lg) {
    const old = lg.lineup;
    lg.lineup = { bat: old.bat.map(b => ({ id: null, slot: b.slot })), sp: [null, null, null, null, null], CL: null, CL2: null, SU: [null, null], MR: Array(bpN(lg) - 2).fill(null), LR: [], BN: Array(bnN(lg)).fill(null), v2: 1 };
    if (old.BP) { const lu = lg.lineup; lu.PB = 1; lu.BP = Array(BP_N).fill(null); lu.BR = (old.BR || BR0).slice(); bpSync(lu); }
  }
  // 보관함 ↔ 리그: 보관함에 있는 카드만 내 선수. 보관함에서 지운 카드는 기록 조회용(lg.gone)으로만 남긴다
  // 70차: 원래 구단 선수 이름을 조금 바꾼다 — 한글 두 글자의 모음을 비슷한 모음으로 (윤동희 → 윤덩흐, 전민재 → 잔만재)
  const VOWEL_SWAP = { 0: 4, 4: 0, 8: 4, 13: 18, 18: 13, 20: 0, 19: 18, 1: 5, 5: 1, 2: 6, 6: 2, 3: 7, 7: 3, 12: 17, 17: 12, 9: 0, 14: 4, 11: 8, 16: 20, 10: 1, 15: 5 };
  function renameKo(name, key) {
    const ch = [...(name || '')], idx = ch.map((c, i) => { const v = c.charCodeAt(0); return v >= 0xAC00 && v <= 0xD7A3 ? i : -1; }).filter(i => i >= 0);
    if (!idx.length) return name;
    const R = makeRng(hash('rename|' + key + '|' + name)), pick = idx.length <= 2 ? idx : R.shuffle(idx.slice()).slice(0, 2);
    for (const i of pick) {
      const v = ch[i].charCodeAt(0) - 0xAC00, cho = Math.floor(v / 588), jung = Math.floor((v % 588) / 28), jong = v % 28;
      const nj = VOWEL_SWAP[jung] != null ? VOWEL_SWAP[jung] : jung;
      ch[i] = String.fromCharCode(0xAC00 + cho * 588 + nj * 28 + jong);
    }
    const out = ch.join('');
    return out === name ? name + '' : out;
  }
  // 70차: 내 구단 기본 선수 — 원래 그 구단 선수 중 포지션마다 한 명 (야수 9 · 선발 5 · 불펜 5 · 마무리 1) (179차: 이름은 그대로)
  function ownPlayers(lg) {
    const t = lg.teams.find(x => x.id === lg.my), all = Object.keys(lg.players).filter(id => id.indexOf(lg.my + ':') === 0).map(id => lg.players[id]);
    const used = new Set(), own = [];
    const take = (ok, sortKey) => { const p = all.filter(q => !used.has(q.id) && ok(q)).sort((a, b) => S.ovrAt(b.r, sortKey) - S.ovrAt(a.r, sortKey))[0]; if (p) { used.add(p.id); own.push(p); } return p; };
    for (const pos of BAT_POS) {   // 그 포지션 선수 → 없으면 같은 계열(외야) → 없으면 아무 타자. 고른 선수는 그 자리 포지션으로
      const p = take(q => isBatter(q) && q.pos === pos, simPos(pos)) || take(q => isBatter(q) && simPos(q.pos) === simPos(pos), simPos(pos)) || take(q => isBatter(q), simPos(pos));
      if (p) p.pos = pos;
    }
    for (let i = 0; i < 5; i++) take(q => q.pos === 'SP', 'SP');
    const cl = take(q => q.pos === 'RP', 'RP'); if (cl) { cl.pos = 'CL'; cl.closer = true; }
    for (let i = 0; i < 5; i++) if (!take(q => q.pos === 'RP', 'RP')) { const x = take(q => q.pos === 'SP', 'RP'); if (x) x.pos = 'RP'; }
    for (const p of own) { p.own = true; if (p.age == null) p.age = aiAge0(p.id, p, lg.year); }
    lg.own = own.map(p => p.id);
    if (t) t.roster = lg.own.slice();
    return lg.own;
  }
  // 70차: 보관함 카드를 리그에 처음 넣는다 (라인업에 넣을 때 나이를 고른다, 20~30세). 한 번 넣으면 은퇴하기 전에는 나이를 못 바꾼다
  // 75차: 리그모드는 새 선수(보관함 카드 첫 합류)를 실제처럼 겨울에만 받는다 — 시즌이 끝난 뒤부터 다음 시즌 첫 경기 전까지
  // 2026-12-23 사용자 결정: 감독 리그모드의 보관함 선수는 한 번에 5명까지, 한 해 겨울에 2명까지 (이미 넘게 넣은 리그는 그대로 두고 새로 못 넣는다)
  const VMAX = 5, VYEAR = 2;
  function vaultRoom(lg) { const n = Object.keys(lg.cards || {}).filter(id => id.indexOf('v:') === 0 && !lg.cards[id].filler).length, y = lg.vin && lg.vin.y === lg.year ? lg.vin.n : 0; return { n, max: VMAX, y, ymax: VYEAR, left: Math.max(0, Math.min(VMAX - n, VYEAR - y)) }; }
  const signOpen = lg => { const c = lg && lg.cur; return !!c && c.phase === 'reg' && c.day === 0; };
  function canSign(lg) { if (!lg || lg.mode === 'online') return true; const c = lg.cur; if (lg.G) return !!lg.vjoin && vaultRoom(lg).left > 0;   /* 감독 리그모드: 구단에 부탁해 둔 선수가 1월에 합류한다 (scout.js) */ return !c || c.phase === 'done' || (c.phase === 'reg' && c.day === 0); }
  function activateCard(lg, vault, cardId, age) {
    const c = (vault.cards || []).find(x => x.id === cardId);
    if (!c || c.filler || !cardUsable(c, lg) || !canSign(lg)) return null;
    const p = cardPlayer(c); if (lg.cards[p.id]) return lg.cards[p.id];
    if (lg.on && actLeft(lg) <= 0) return null;   // 랭킹전: 하루 새 카드 투입 5장
    lg.cards[p.id] = lg.on ? primeLife(p, c) : newLife(p, c, age);   // 2026-12-15: 랭킹전은 나이 없이 전성기 능력치 그대로
    if (lg.G) lg.vin = { y: lg.year, n: (lg.vin && lg.vin.y === lg.year ? lg.vin.n : 0) + 1 };
    if (lg.on) { const d = onDayKey(); if (!lg.on.act || lg.on.act.day !== d) lg.on.act = { day: d, n: 0 }; lg.on.act.n++; }
    fixNums(lg); syncMyRoster(lg);
    return lg.cards[p.id];
  }
  // 랭킹전 하루 새 카드 투입 제한 (2026-12-06 결정: 5장). 은퇴 뒤 다시 넣는 것도 센다. 시즌 초기화로 나이가 돌아가는 건 안 센다
  const actLeft = lg => { const A = lg.on && lg.on.act; return Math.max(0, MB.online.actMax - (A && A.day === onDayKey() ? A.n : 0)); };
  // 시작 나이별 미리 보기 (그 나이로 넣으면 시작 OVR)
  function startPreview(c, age) { const p = newLife(cardPlayer(c), c, age); return { ovr: p.ovr, age: p.age, pa: p.pa }; }
  const startCard = (c, age) => newLife(cardPlayer(c), c, age);
  // 아직 리그에 안 넣은 보관함 카드 (라인업 선택 창에 '새로 투입'으로 보인다)
  function freshCards(lg, vault, any) { if (!any && !canSign(lg)) return []; return (vault.cards || []).filter(c => !c.filler && cardUsable(c, lg) && !lg.cards['v:' + c.id] && !(lg.G && lg.G.pl && lg.G.pl.vc === c.id)).map(c => Object.assign(cardPlayer(c), { fresh: true, pa: primeAgeOf(c) })); }
  function signCards(lg, vault) {
    const ids = new Set(); let n = 0;
    if (!lg.own) { ownPlayers(lg); n++; }   // 예전 리그도 원래 구단 선수를 받는다
    for (const id of lg.own) { const q = lg.players[id]; if (q && q.age == null) q.age = aiAge0(id, q, lg.year); }   // 원래 구단 선수 나이 (화면 표시용)
    if (!lg.fnV) {   // 72차: 예전 리그 — 같은 이름 외국인 선수가 있으면 뒤 선수 이름을 바꾼다 (한 번만)
      const seen = new Set(), R = makeRng(hash('fn|' + lg.seed));
      for (const id of Object.keys(lg.players)) {
        const q = lg.players[id]; if (!q || !q.foreign) continue;
        if (seen.has(q.name)) { let nm = q.name; for (let t = 0; t < 40 && seen.has(nm); t++) { const b = R.pick(DATA.foreign); nm = q.ren ? renameKo(b, lg.seed + '|' + id) : b; } q.name = nm; }
        seen.add(q.name);
      }
      lg.fnV = 1;
    }
    // 70차: 보관함 카드는 라인업에 넣을 때 나이를 골라 들어온다 (activateCard). 여기서는 이미 들어온 카드만 이어 간다. 은퇴해 쉬는 카드·지운 카드는 빠진다
    for (const c of vault.cards || []) { if (!cardUsable(c, lg)) continue; const p = cardPlayer(c); if (!lg.cards[p.id]) continue; ids.add(p.id); if (!c.filler) lifeInit(lg.cards[p.id], c); if (lg.cards[p.id].bats == null) { lg.cards[p.id].bats = p.bats; lg.cards[p.id].throws = p.throws; } }
    // 원래 구단 선수가 없는 예전 리그만: 뛸 선수가 모자라면 이 리그에만 생성 선수
    if (!lg.own) for (const pos of VAULT_POS) {
      let have = (vault.cards || []).filter(c => c.pos === pos && cardUsable(c, lg) && !inFarm(lg, 'v:' + c.id)).length;   // 2군 카드는 1군 자리를 못 채운다
      for (let i = 0; have < FILL_MIN(pos); i++, have++) { const c = fillerCard(pos, 20 + i); c.id = `lf-${pos}-${i}`; const p = cardPlayer(c); ids.add(p.id); if (!lg.cards[p.id]) { lg.cards[p.id] = p; n++; } }
    }
    for (const id of Object.keys(lg.cards)) if (!ids.has(id)) { (lg.gone || (lg.gone = {}))[id] = lg.cards[id]; delete lg.cards[id]; n++; }
    if (lg.farm) lg.farm = lg.farm.filter(id => lg.cards[id] || (lg.own || []).indexOf(id) >= 0);
    fixNums(lg);   // 영구결번 번호를 단 다른 선수는 번호를 바꾼다
    if (n || lg.fillV !== 7) syncMyRoster(lg);
    const lu = lg.lineup;
    if (lu) { const ids = new Set(myPool(lg).map(p => p.id)), bat = new Set(lu.bat.map(b => b.id)); if (!lu.BN) lu.BN = autoBench(myPool(lg), lu, bnN(lg)); else lu.BN = lu.BN.map(id => id && ids.has(id) && !bat.has(id) ? id : null); }   // 후보: 없으면 자동, 타순에 든 선수·지운 선수는 뺀다
    if (lu && !lu.BP && (lu.MR || []).length > bpN(lg) - 2) { lu.MR.length = bpN(lg) - 2; lu.LR = benchPitchers(myPool(lg), lu); }   // 불펜 칸 수가 줄었으면 넘치는 칸은 남는 불펜으로
    // 한 번만: 노화를 넣기 전부터 있던 리그는 카드가 성장기 없이 전성기 나이로 시작했다 → 능력치는 그대로 두고 나이만 4살 되돌린다 (10시즌쯤 쓰게)
    if (!lg.ageV) {
      for (const id in lg.cards) { const p = lg.cards[id]; if (!p.filler && p.pa != null && p.age >= p.pa) p.age -= MB.age.back; }
      lg.ageV = 1;
    }
    if (modeKey(lg) === "lg" && !lg.G && lg.cur && lg.cur.inj) delete lg.cur.inj;   // 2026-12-15: 리그모드 부상 없앰 — 이미 다친 선수도 바로 복귀
    if (lg.capV !== 1 && capped(lg)) {   // 2026-12-15 한 번만: 예전 리그의 기존 구단 선수도 최고 OVR 80 안팎으로
      capAll(lg);
    }
  }
  // ================================================================
  // 나이 · 성장 · 노화 · 은퇴 (보관함 카드, 리그·온라인 공통 — 온라인은 나중에 규칙이 갈라질 수 있어 lg.online으로 분기할 자리를 둔다)
  //   보관함에 넣을 때 시작 나이를 고른다 (전성기 나이 ~ 4살 어리게). 어리면 1살에 능력치 1.5씩 낮게 시작해 해마다 자라
  //   전성기 나이에 카드 능력치에 닿는다. 그 뒤 4년은 유지, 그다음부터 원작 노화(유형별 시작 나이·해마다 가속)를 50% 속도로
  //   (2026-11-27 측정: 이 설정이면 강팀으로 9시즌쯤, 그 뒤 천천히 내려간다. 예전 2년·70%는 5시즌 뒤 한꺼번에 무너졌다)
  //   은퇴(43세 또는 35세 이후 전성기보다 OVR 20 이상 떨어짐)하거나 리그를 초기화하면 사용 1회. 3회 다 쓰면 더는 못 쓴다 (명예의 전당 또는 방출)
  // ================================================================
  MB.age = { grow: 1.5, back: 4, young: 5, defPrime: 28, retire: 43, dropAge: 35, drop: 20, lives: 3, hof: 10, hold: 4, speed: 0.5 };   // hold: 전성기 뒤 능력치 유지 해 수 · speed: 노화 속도 (원작 대비)
  const modeKey = lg => lg.mode === 'online' ? 'on' : lg.mode === 'onleague' ? 'ol' : 'lg';   // on: 온라인 랭킹전 · ol: 온라인 리그전
  // 70차: 전성기 나이는 26~30세 안으로 (예전에 저장한 카드도 같이)
  MB.age.primeMin = 26; MB.age.primeMax = 30; MB.age.startMin = 20; MB.age.startMax = 30;
  const primeAgeOf = c => clamp(c.primeAge || MB.age.defPrime, MB.age.primeMin, MB.age.primeMax);
  // 70차: 시작 나이는 리그 라인업에 처음 넣을 때 고른다 (20~30세). 보관함의 시작 나이(age0)는 없앴다
  function startAgeOf(c, age) { return clamp(Math.round(age || MB.age.startMin), MB.age.startMin, MB.age.startMax); }
  const usesOf = c => c.uses || 0, livesLeft = c => Math.max(0, MB.age.lives - usesOf(c));
  // 사용 횟수 제한(3번)은 온라인만. 리그모드는 몇 번이든 다시 쓸 수 있다 (uses는 온라인에서만 센다)
  const limited = lg => modeKey(lg) === 'ol';   // 카드 사용 횟수는 온라인 리그전만 (2026-12-06: 랭킹전은 시즌마다 나이가 처음으로 돌아가니 횟수 제한 없음)
  // 은퇴해 쉬는 중: 리그·리그전은 true(다시 쓰기 누를 때까지), 랭킹전은 다시 넣을 수 있는 시각(ms) — 은퇴 뒤 하루 (2026-12-06 결정)
  const restOf = (c, m) => { const v = c.rest && c.rest[m]; return typeof v === 'number' ? (Date.now() < v ? v : 0) : !!v; };
  const cardUsable = (c, lg) => c.filler || ((!limited(lg) || livesLeft(c) > 0) && !restOf(c, modeKey(lg)));
  function ageKeys(p) { return p.role === 'TW' ? S.ALL : S.mainKeys({ role: isPitcher(p) ? 'P' : 'B' }); }
  // 72차: 리그에 넣을 때 고른 나이부터 새로 시뮬레이션 — 카드와 같은 건 최고 OVR(능력치 상한).
  //   성장: 원작 전성기 나이(계산에만 쓴다, 26~30세)에 맞춰 남은 차이를 나눠 채운다 → 주전으로 꾸준히 뛰면 그 나이 전후로 최고 OVR에 닿는다.
  //         출전량(0.5~1.25배)·성장 유형(조숙형은 어릴 때, 대기만성형은 늦게)·운이 섞이고, 상한에 가까워지면 완만하게. 거의 못 뛰면 못 닿을 수도 있다.
  //   노화: 원래 노화 시작 나이(노화 유형으로 굴림)와 '최고 OVR 도달 + 4년' 중 이른 쪽. 단 원작 전성기 나이보다 먼저 늙지는 않는다.
  MB.age.fullAge = 28; MB.age.maxDef = 8; MB.age.reachHold = 4;
  function agingStartRoll(p, R) {
    if (p.aging === 'meteor' || p.aging === 'flash') return 27 + Math.floor(R() * 4);
    const ag = S.BAL.aging[p.aging] || S.BAL.aging.std;
    return ag[0] - 2 + Math.floor(R() * 4);   // 표준형 32세 → 30~33세
  }
  function newLife(p, c, startAge) {
    const age = startAgeOf(c, startAge), life = usesOf(c) + 1 + (c.bank || []).length, pa = primeAgeOf(c);
    const R = makeRng(hash(`life|${c.id}|${life}|${age}`));
    p.age = age; p.age0 = age; p.pa = pa; p.baseR = Object.assign({}, c.r); p.life = usesOf(c) + 1; p.aging = c.aging || 'std'; p.growth = c.growth || 'std';
    const n = Math.min(MB.age.maxDef, Math.max(0, pa - age)), tk = p.growth === 'early' ? 0.85 : p.growth === 'late' ? 1.15 : 1;
    if (n > 0) for (const k of ageKeys(p)) p.r[k] = Math.max(20, Math.round((c.r[k] - MB.age.grow * n * tk * (0.9 + R() * 0.2)) * 10) / 10);
    p.agNat = Math.max(pa + 1, age + 1, agingStartRoll(p, R)); p.reachAge = null;
    p.ovr = dispOvr(p.r, p.pos);
    p.agStart = agStartOf(p);
    return p;
  }
  // 2026-12-15 결정: 온라인 랭킹전 카드는 나이가 없다 — 넣으면 계속 전성기(카드) 능력치. 나이 먹기·성장·노화·나이 은퇴 없음
  function primeLife(p, c) {
    p.pa = primeAgeOf(c); p.baseR = Object.assign({}, c.r); p.r = Object.assign({}, c.r); p.age = null; p.age0 = null; p.noAge = 1;
    p.life = usesOf(c) + 1; p.aging = c.aging || 'std'; p.growth = c.growth || 'std';
    rateCache.delete(p); p.ovr = dispOvr(p.r, p.pos);
    return p;
  }
  // 예전에 나이를 골라 넣은 랭킹전 카드도 전성기 능력치로 (한 번)
  function onNoAge(lg, vault) {
    // 2026-12-15 고침: 오늘 이미 랭킹전을 열었던 구단은 onRoll이 같은 날이라 여기까지 안 와서 나이가 안 없어졌다 → 화면에 들어올 때마다 부르고, 보관함 카드 능력치(전성기)로 되돌린다 (noAge2 = 한 번 더)
    if (!lg.on || lg.on.noAge2) return 0;
    const V = {}; for (const c of (vault && vault.cards) || []) V['v:' + c.id] = c;
    let n = 0;
    for (const id in lg.cards) {
      const p = lg.cards[id], c = V[id]; if (id.indexOf('v:') !== 0 || p.filler) continue;
      const src = c && c.r ? c.r : p.baseR; if (!src) continue;
      p.baseR = Object.assign({}, src); p.r = Object.assign({}, src); p.age = null; p.age0 = null; p.noAge = 1; rateCache.delete(p); p.ovr = dispOvr(p.r, p.pos); n++;
    }
    lg.on.noAge = 1; lg.on.noAge2 = 1; lg.on.retPend = []; lg.on.ageN = 0; lg.on.dirty = true;
    return n;
  }
  // 예전 리그에 이미 들어 있던 카드: 지금 능력치 그대로
  function lifeInit(p, c) { if (p.pa != null) return; p.pa = primeAgeOf(c); p.age = p.age || p.pa; p.baseR = Object.assign({}, c.r); p.life = usesOf(c) + 1; p.aging = c.aging || 'std'; }
  // 지난 시즌 출전 비율 → 성장 배수 (0.5 못 뜀 ~ 1.0 보통 주전 ~ 1.25 풀타임). 타자 500타석, 선발 150이닝, 불펜 60이닝이 풀타임
  function playF(lg, p) {
    const R = lg.cardRec && lg.cardRec[p.id], s = R && R.seasons.filter(x => x.year === lg.year - 1).pop();
    if (!s) return 0.5;
    const sh = (b, q) => Math.max(b ? (b.PA || 0) / 500 : 0, q ? (q.outs || 0) / (p.pos === 'SP' ? 450 : 180) : 0);
    const share = Math.max(sh(s.b, s.p), MB.fut.w * Math.min(1, sh(s.fb, s.fp)));   // 퓨처스(2군) 출전은 90%로 친다
    return Math.round((0.5 + 0.75 * Math.min(1, share)) * 100) / 100;
  }
  const reached = p => ageKeys(p).every(k => p.r[k] >= p.baseR[k] - 0.05);
  // 노화 시작 나이 (그때그때 계산: 최고 OVR에 닿으면 당겨질 수 있다)
  function agStartOf(p) {
    if (p.agNat == null) {   // 예전 방식으로 들어온 카드
      if (p.agStart != null) p.agNat = p.agStart;
      else { const crash = p.aging === 'meteor' || p.aging === 'flash', ag = S.BAL.aging[p.aging] || S.BAL.aging.std; p.agNat = crash ? p.pa + 1 : Math.max(ag[0], p.pa + 1 + MB.age.hold); }
    }
    return p.reachAge != null ? Math.max(p.pa + 1, Math.min(p.agNat, p.reachAge + MB.age.reachHold)) : p.agNat;
  }
  // 한 해 나이 먹기 (새 시즌 시작 때). 반환: 은퇴하면 true
  function ageOne(lg, p, o) {   // o: 랭킹전 시리즈마다 나이 먹기 { salt, f } (f = 출전 배수)
    const R = makeRng(hash(`${lg.seed}|age|${lg.season}|${p.id}${o ? "|" + o.salt : ""}`));
    p.age++;
    const keys = ageKeys(p), start = agStartOf(p);
    if (p.age < start) {
      if (!reached(p)) {   // 성장
        const f = o ? o.f : playF(lg, p), g = p.growth || 'std', a = p.age, left = Math.max(1, p.pa - a + 1);
        const tk = g === 'early' ? (a <= 23 ? 1.3 : 0.8) : g === 'late' ? (a <= 24 ? 0.75 : 1.3) : 1;
        for (const k of keys) {
          const gap = p.baseR[k] - p.r[k]; if (gap <= 0) continue;
          let step = (a > p.pa ? gap * 0.5 : gap / left) * f * tk * (0.85 + R() * 0.3);
          if (gap < 2.4) step *= 0.6;   // 상한 가까이에서는 완만하게 (화면 OVR 3쯤)
          step = Math.max(step, Math.min(gap, 0.3 * f));
          p.r[k] = Math.round(Math.min(p.baseR[k], p.r[k] + step) * 10) / 10;
        }
        p.lastF = f;
      }
      if (p.reachAge == null && reached(p)) p.reachAge = p.age;
    } else {   // 노화: 원작 규칙 (유형별 폭, 능력치별 늦게 시작, 해마다 가속). 혜성형·반짝 각성형은 크게
      const BAL = S.BAL, crash = p.aging === 'meteor' && BAL.meteor ? BAL.meteor.decline : p.aging === 'flash' && BAL.awaken ? BAL.awaken.flashDecline : null;
      const ag = crash ? [start].concat(crash) : BAL.aging[p.aging] || BAL.aging.std;
      const y = p.age - start, off = isPitcher(p) ? { vel: 0, sta: 0, stf: 1, brk: 1, men: 2, ctl: 2, spd: 0, def: 0, pow: 1, arm: 1, con: 1, eye: 2 } : { spd: 0, def: 0, pow: 1, arm: 1, con: 1, eye: 2 };
      for (const k of keys) { if (y < (off[k] || 0)) continue; const d = (ag[1] + Math.floor(R() * (ag[2] - ag[1] + 1))) * (1 + BAL.agingAccel * y) * MB.age.speed; p.r[k] = Math.max(20, Math.round((p.r[k] - d) * 10) / 10); }
    }
    p.agStart = agStartOf(p);
    p.ovr = dispOvr(p.r, p.pos);
    rateCache.delete(p);   // 능력치가 바뀌었으니 경기용 비율 다시 계산
    const prime = dispOvr(p.baseR, p.pos);
    return p.age >= MB.age.retire || (p.age >= MB.age.dropAge && p.ovr <= prime - MB.age.drop);
  }
  // 이 리그에서 쌓은 카드 기록을 보관함 카드로 옮긴다 (명예의 전당 통산 기록용). part: 진행 중 시즌 기록도 넣을지
  function bankRec(lg, c, part) {
    const id = 'v:' + c.id, R = lg.cardRec && lg.cardRec[id], s = part && lg.cur && lg.cur.stats && lg.cur.stats[id];
    const seasons = (R ? R.seasons : []).slice();
    if (s && lg.cur.phase !== 'done') seasons.push({ season: lg.cur.season, year: lg.cur.year, b: s.b, p: s.p, titles: [], champ: false, part: true });
    if (!seasons.length) return false;
    (c.bank || (c.bank = [])).push({ mode: modeKey(lg), club: lg.club.name, life: (lg.cards[id] && lg.cards[id].life) || usesOf(c) + 1, seasons });
    if (lg.cardRec) delete lg.cardRec[id];
    return true;
  }
  // 새 시즌: 내 카드 나이 먹기 → 은퇴하면 사용 1회 + 기록 옮기고 이 모드에서 쉬게(보관함에서 '다시 쓰기'로 새 생활)
  function ageCards(lg, vault) {
    const out = [];
    for (const c of vault.cards || []) {
      const id = 'v:' + c.id, p = lg.cards[id]; if (!p || c.filler) continue;
      lifeInit(p, c);
      if (!ageOne(lg, p)) continue;
      out.push(retireOne(lg, c, p, false));
    }
    if (out.length) signCards(lg, vault);
    return out;
  }
  // 은퇴 처리 (나이로 자동 · 감독이 직접). 기록을 옮기고 이 모드에서 쉬게, 은퇴 선수 명단(영구결번 후보)에 올린다
  function retireOne(lg, c, p, manual) {
    const id = 'v:' + c.id;
    bankRec(lg, c, manual || !!lg.on);   // 시즌 도중 직접 은퇴시키면 진행 중 기록도 옮긴다
    if (limited(lg)) c.uses = usesOf(c) + 1;
    (c.rest || (c.rest = {}))[modeKey(lg)] = lg.on ? Date.now() + MB.online.restMs : true;   // 랭킹전: 하루 뒤 다시 넣을 수 있다
    if (lg.farm) lg.farm = lg.farm.filter(x => x !== id);
    const C = lg.clubRec && lg.clubRec.car[id], s = lg.cur.stats && lg.cur.stats[id];
    const e = { id, card: c.id, name: p.name, num: p.num, pos: p.pos, age: p.age, year: manual || lg.on ? lg.cur.year : lg.year - 1, from: C ? C.from : (s ? lg.cur.year : null), av: c.avatar, color: c.color, manual: manual || undefined };
    const R = lg.retired || (lg.retired = []); R.push(e); if (R.length > 40) R.splice(0, R.length - 40);
    (lg.cur.news || (lg.cur.news = [])).push({ d: manual || lg.on ? Math.max(0, lg.cur.day - 1) : -1, k: 'retire', txt: `[${lg.club.name}] ${p.name} ${p.age}세로 ${manual ? '현역 은퇴 선언' : '은퇴'}${limited(lg) ? ` — 사용 ${c.uses}/${MB.age.lives}` : lg.on ? ' — 하루 쉬고 다시 넣을 수 있다' : ' — 보관함에서 다시 쓸 수 있다'}`, t: lg.my, pid: id });
    return e;
  }
  // 71차: 원래 구단 선수 은퇴 — 같은 포지션 신인이 그 자리(원래 구단 선수 칸)를 이어받는다
  function ownRookie(lg, p, nid, R, rookieYear) {
    const td = DATA.teams.find(x => x.id === lg.my) || { bat: 100, pit: 100 }, sB = (td.bat - 100) * 0.8, sP = (td.pit - 100) * 0.5, BAL = S.BAL;
    const pos = p.pos, gpos = pos === 'CL' ? 'RP' : pos;
    const base = (isPitcher(p) ? (pos === 'SP' ? 47.5 + sP : 50 + sP) : BAL.starterBase + sB) + MB.ai.boost + MB.ai.rookie;
    const np = aiKeyBoost(genPlayer(R, nid, gpos, base, {}));
    np.pos = pos; if (pos === 'CL') np.closer = true;
    np.age = 20 + Math.floor(R() * 4); np.rookie = rookieYear; np.own = true; np.ren = 1;
    lg.players[nid] = np;
    return np;
  }
  // 은퇴 선수 명단에 올린다 (보관함 선수와 같은 은퇴식 · 영구결번)
  function ownRetired(lg, p, manual) {
    if (lg.farm) lg.farm = lg.farm.filter(x => x !== p.id);
    const C = lg.clubRec && lg.clubRec.car[p.id], s = lg.cur.stats && lg.cur.stats[p.id];
    const e = { id: p.id, own: true, name: p.name, num: p.num, pos: p.pos, age: p.age, year: manual ? lg.cur.year : lg.year - 1, from: C ? C.from : (s ? lg.cur.year : null), manual: manual || undefined };
    const R = lg.retired || (lg.retired = []); R.push(e); if (R.length > 40) R.splice(0, R.length - 40);
    if (manual) (lg.cur.news || (lg.cur.news = [])).push({ d: Math.max(0, lg.cur.day - 1), k: 'retire', txt: `[${lg.club.name}] ${p.name} ${p.age + 1}세로 현역 은퇴 선언`, t: lg.my, pid: p.id });
    return e;
  }
  function retireOwn(lg, id) {
    const i = (lg.own || []).indexOf(id), p = i >= 0 && lg.players[id];
    if (!p) return { ok: false, why: '은퇴시킬 수 없는 선수' };
    if (lg.cur.phase === 'post') return { ok: false, why: '포스트시즌 중에는 은퇴시킬 수 없다' };
    if (lg.on) {   // 2026-12-15: 랭킹전은 은퇴식 없이 구단에서 내보낸다. 등록 라인업에 있으면 그 자리를 다른 선수로 채운다 (등록 횟수는 안 쓴다) · 대신 들어갈 선수가 없으면 못 내보낸다
      const keep = JSON.stringify({ own: lg.own, lineup: lg.lineup, regLu: lg.regLu || null, farm: lg.farm || null, roster: (lg.teams.find(t => t.id === lg.my) || {}).roster || null });
      const holes = lu => lu ? lu.bat.filter(b => !b.id).length + (lu.sp || []).slice(0, 5).filter(x => !x).length + (lu.CL ? 0 : 1) : 0;
      const h0 = holes(lg.regLu), h1 = holes(lg.lineup);
      const drop = lu => { if (!lu) return; for (const b of lu.bat) if (b.id === id) b.id = null; for (const k of ['sp', 'SU', 'MR', 'LR', 'BN']) if (lu[k]) lu[k] = lu[k].map(x => x === id ? null : x); for (const k of ['CL', 'CL2']) if (lu[k] === id) lu[k] = null; };
      if (lg.farm) lg.farm = lg.farm.filter(x => x !== id);
      lg.own.splice(i, 1);
      drop(lg.lineup); drop(lg.regLu);
      syncMyRoster(lg); fillEmpty(lg);
      if (lg.regLu) { const cur = lg.lineup; lg.lineup = lg.regLu; fillEmpty(lg); lg.lineup = cur; }
      if (holes(lg.regLu) > h0 || holes(lg.lineup) > h1) {   // 빈자리가 생기면 되돌린다
        const k = JSON.parse(keep); lg.own = k.own; lg.lineup = k.lineup; if (k.regLu) lg.regLu = k.regLu; if (k.farm) lg.farm = k.farm;
        const t = lg.teams.find(x => x.id === lg.my); if (t && k.roster) t.roster = k.roster;
        return { ok: false, why: `${p.name} 자리에 대신 들어갈 선수가 없어 내보낼 수 없다. 보관함 선수를 먼저 넣자` };
      }
      lg.on.dirty = true;
      return { ok: true, e: { id, name: p.name }, out: true };
    }
    const e = ownRetired(lg, p, true);
    lg.own.splice(i, 1);   // 71차: 빈자리는 신인으로 채우지 않는다 (내 보관함 선수가 들어갈 자리)
    syncMyRoster(lg); fillEmpty(lg);
    return { ok: true, e };
  }
  // 감독이 직접 은퇴시키기 (리그모드 · 포스트시즌 중에는 안 된다)
  function retireCard(lg, vault, cid) {
    const c = (vault.cards || []).find(x => x.id === cid), p = c && lg.cards['v:' + cid];
    if (!p || c.filler) return { ok: false, why: '은퇴시킬 수 없는 선수' };
    if (lg.cur.phase === 'post') return { ok: false, why: '포스트시즌 중에는 은퇴시킬 수 없다' };
    lifeInit(p, c);
    const e = retireOne(lg, c, p, true);
    signCards(lg, vault);
    return { ok: true, e };
  }
  // 영구결번 (구단 레전드): 우리 구단에서 은퇴한 선수의 등번호를 다시 못 달게. 같은 번호는 한 명만
  function retireNum(lg, id, on) {
    const L = lg.legends || (lg.legends = []), r = (lg.retired || []).find(x => x.id === id);
    if (!on) { lg.legends = L.filter(x => x.id !== id); return { ok: true }; }
    if (!r) return { ok: false, why: '은퇴한 선수만 영구결번할 수 있다' };
    if (L.some(x => x.id === id)) return { ok: true };
    if (r.num == null) return { ok: false, why: '등번호가 없다' };
    const same = L.find(x => x.num === r.num); if (same) return { ok: false, why: `${r.num}번은 이미 ${same.name}의 영구결번` };
    L.push(Object.assign({}, r, { at: lg.cur.year })); fixNums(lg);
    return { ok: true };
  }
  // 영구결번 번호를 단 현역 선수는 비어 있는 번호로 바꾼다 (레전드 본인이 다시 뛰면 그대로)
  function fixNums(lg) {
    const L = lg.legends; if (!L || !L.length) return;
    const ret = new Map(L.map(x => [x.num, x.id])), used = new Set(Object.values(lg.cards).map(p => p.num));
    for (const p of Object.values(lg.cards)) {
      if (!ret.has(p.num) || ret.get(p.num) === p.id) continue;
      let n = hash(p.id) % 99 + 1; for (let k = 0; k < 99 && (ret.has(n) || used.has(n)); k++) n = n % 99 + 1;
      used.add(n); p.num = n;
    }
  }
  // 구단 레전드의 우리 구단 통산 (기록실 통산 + 진행 중 시즌)
  function legendLine(lg, id) {
    const C = lg.clubRec && lg.clubRec.car[id], s = lg.cur.phase !== 'done' && lg.cur.stats[id] && lg.cur.stats[id].t === lg.my ? lg.cur.stats[id] : null;
    const b = {}, p = {}; for (const x of [C, s]) if (x) { for (const k in x.b) b[k] = (b[k] || 0) + (x.b[k] || 0); for (const k in x.p) p[k] = (p[k] || 0) + (x.p[k] || 0); }
    const champ = (lg.hist || []).filter(h => h.champion === lg.my && C && h.year >= C.from && h.year <= C.to).length;
    return { b, p, from: C ? C.from : null, to: C ? C.to : null, champ };
  }
  // 리그 초기화: 이 리그에서 뛴 카드는 사용 1회 (경기에 한 번도 안 나왔으면 그대로). 쉬던 표시는 새 리그에서 풀린다
  function resetLives(lg, vault) {
    let n = 0;
    for (const c of vault.cards || []) {
      if (c.filler) continue;
      const id = 'v:' + c.id, played = (lg.cardRec && lg.cardRec[id]) || (lg.cur && lg.cur.stats && lg.cur.stats[id]);
      if (c.rest) delete c.rest[modeKey(lg)];
      if (!played || !lg.cards[id]) continue;
      bankRec(lg, c, true); if (limited(lg)) c.uses = usesOf(c) + 1; n++;   // 기록은 명전 통산용으로 옮기고(보관함 저장 필요), 횟수는 온라인만
    }
    return n;
  }
  // 명예의 전당 (최대 10명): 보관함 카드를 넣는다. 지금 뛰는 리그 기록도 옮겨 담고, 보관함에서는 빠진다 (슬롯이 빈다)
  function hofInduct(vault, id, leagues) {
    const H = vault.hof || (vault.hof = []), c = (vault.cards || []).find(x => x.id === id);
    if (!c || c.filler) return { ok: false, why: 'none' };
    if (H.length >= MB.age.hof) return { ok: false, why: 'full' };
    for (const lg of leagues) if (lg) bankRec(lg, c, true);
    H.push({ card: c, at: Date.now() });
    vaultRemove(vault, id);
    return { ok: true };
  }
  // 명전 통산: 모드 기록 전부 합치기
  function hofTotals(c) {
    const b = {}, p = {}, add = (a, x) => { if (x) for (const k in x) if (typeof x[k] === 'number') a[k] = (a[k] || 0) + x[k]; };
    let seasons = 0, champ = 0; const titles = [], clubs = new Set();
    for (const L of c.bank || []) { clubs.add(`${L.mode === 'on' ? '온라인 랭킹전' : L.mode === 'ol' ? '온라인 리그전' : '리그'} ${L.club}`); for (const s of L.seasons) { seasons++; add(b, s.b); add(p, s.p); add(b, s.pb); add(p, s.pp); if (s.champ) champ++; (s.titles || []).forEach(t => titles.push(`${s.year} ${t}`)); } }
    return { b, p, seasons, champ, titles, clubs: [...clubs], lives: (c.bank || []).length };
  }
  // 투수 체력(0~100): 던지면 아웃 수만큼 떨어지고(체력 능력치가 높으면 덜), 하루 지날 때마다 기초 회복 + 체력 능력치 비례 회복
  function condOf(lg, p, day) {
    const c = lg.cur.cond && p && lg.cur.cond[p.id]; if (!c) return 100;
    const C = MB.cond, sta = (p.base || p).r.sta || 50;
    return Math.round(Math.max(0, Math.min(100, c[0] + Math.max(0, day - c[1]) * (C.recBase + sta * C.recSta))));
  }
  // 내 구단 다음 선발 (로테이션 몇 번째 칸인가: 0 = 1선발). 정규시즌 5인, 포스트시즌 4인
  const rotAt = lg => { const cur = lg.cur, n = cur.phase === 'post' ? 4 : 5; return ((cur.rot && cur.rot[lg.my]) || 0) % n; };
  function nextSp(lg) { const i = rotAt(lg), lu = lg.lineup; if (!bpOn(lg) || !lu || !lu.sp) return i; const n = lg.cur.phase === 'post' ? 4 : 5; return spTurnAt(lg, lu.sp.slice(0, n), i, nowDay(lg)); }
  // 차례인 선발이 투구 수 때문에 더 쉬어야 하면 다음 선발로 넘어간다. 모두 쉬어야 하면 가장 덜 쉬어도 되는 선발
  function spTurnAt(lg, ids, i, d) { const n = ids.length; let b = i, br = 99; for (let k = 0; k < n; k++) { const j = (i + k) % n, id = ids[j]; if (!id || isHurt(lg, id, d)) continue; const r = pitRest(lg, id, d); if (!r) return j; if (r < br) { b = j; br = r; } } return b; }
  // 선발 순서 바꾸기는 로테이션 한 바퀴가 끝나 1선발이 나올 차례일 때만
  const canReorderRot = lg => rotAt(lg) === 0;
  // 다음 경기 날 (정규시즌 경기일 번호, 포스트시즌은 200부터)
  function nowDay(lg) { const cur = lg.cur, P = cur.post; if (cur.phase === 'post' && P) { const r = P.rounds[P.idx]; return 200 + P.idx * 10 + r.games.length + 1; } return cur.phase === 'reg' ? cur.day : 199; }
  // 체력이 70 아래로 떨어진 투수는 구간별로 그 경기 투구 능력치가 떨어진다 (사본, 기록용 id는 그대로)
  const TIRED_KEYS = ['vel', 'ctl', 'stf', 'brk', 'sta'];
  function tiredDrop(lg, p, day) { const v = condOf(lg, p, day); return MB.cond.tired.find(([min]) => v >= min)[1] + ftDrop(lg, p.id, day); }   // 체력 구간별 단계 감소 + 누적 피로
  // ---------- 선발 누적 피로와 컨디션 (2026-12-24 사용자 요청 · 리그·인생모드) ----------
  //   cur.ft = { id: [피로 0~100, 그 경기일] }: 선발로 던질 때마다 투구 수만큼 쌓이고(체력 능력치가 높으면 덜) 닷새 쉬어도 일부만 풀린다. 한 번 거르면 크게 풀린다
  //   lim 이상이면 그 차례를 다른 투수에게 맡긴다. 인생모드 내 선수('ME')도 선발이면 같은 규칙을 받는다 (2026-12-27 사용자 요청, 컨디션만 뺀다)
  //   컨디션 = 몇 주에 걸쳐 천천히 오르내리는 투수의 몸 상태. 저장하지 않고 날짜로 계산한다
  MB.ft = { k: 0.315, sta: 0.016, rec: 3, free: 6, more: 6, lim: 70, drop: [[85, 4.5], [70, 3], [50, 1.2], [0, 0]], np: 86, bio: 1.6, short: 55 };   // 빌드 123: 규정이닝 투수 한 시즌 20명 안팎 → 빌드 132: 조금 완화 (k 0.33 → 0.315, 능력치 감소도 작게)
  const ftOn = lg => bpOn(lg) && !!lg.cur;
  function ftOf(lg, id, day) { const x = ftOn(lg, id) && lg.cur.ft && lg.cur.ft[id]; if (!x) return 0; const n = Math.max(0, day - x[1]), F = MB.ft; return Math.max(0, Math.round(x[0] - n * F.rec - Math.max(0, n - F.free) * F.more)); }
  const ftDrop = (lg, id, day) => { const v = ftOf(lg, id, day); return v ? MB.ft.drop.find(x => v >= x[0])[1] : 0; };
  function ftAdd(lg, p, np, day) { if (!p || !ftOn(lg, p.id)) return; const F = MB.ft, A = lg.cur.ft || (lg.cur.ft = {}); A[p.id] = [Math.min(100, Math.round(ftOf(lg, p.id, day) + np * F.k * clamp(1 - ((p.base || p).r.sta - 50) * F.sta, 0.45, 1.4))), day]; }
  function bioOf(lg, id, day) {   // -1 ~ 1
    if (!ftOn(lg, id) || id === 'ME' || day >= 200) return 0; const h = hash(`${lg.cur.sseed}|bio|${id}`), a = h % 360, b = (h >>> 9) % 360, n1 = 38 + (h >>> 4) % 18, n2 = 17 + (h >>> 7) % 8;
    return 0.65 * Math.sin((day / n1 * 360 + a) * Math.PI / 180) + 0.35 * Math.sin((day / n2 * 360 + b) * Math.PI / 180);
  }
  const bioWord = v => v >= 0.6 ? '아주 좋다' : v >= 0.25 ? '좋다' : v > -0.25 ? '보통' : v > -0.6 ? '떨어졌다' : '많이 떨어졌다';
  const ftWord = v => v >= 85 ? '아주 많이 쌓였다' : v >= MB.ft.lim ? '많이 쌓였다' : v >= 50 ? '조금 쌓였다' : '괜찮다';
  const srGo = (lg, id, day) => { const x = lg.srGo; return !!x && x.id === id && x.d === day && x.y === lg.year; };   // 빌드 132: 인생모드에서 내가 던지겠다고 자청한 날
  // 이번 차례를 쉬게 하나: 다른 구단·인생모드는 피로를 보고, 감독 리그모드의 내 구단은 코치 의견(G.sr 없음)이나 감독이 고른 대로 (G.srx = { d, id, v })
  function spRest(lg, tid, id, day) {
    if (!ftOn(lg, id) || day >= 200 || srGo(lg, id, day)) return false; const G = tid === lg.my ? lg.G : null, x = G && G.srx;
    if (x && x.d === day && x.id === id) return x.v === 'rest'; return ftOf(lg, id, day) >= MB.ft.lim;
  }
  function spSub(lg, tid, lu, day) { const A = spSubs(lg, tid, lu, day), x = tid === lg.my && lg.G ? lg.G.srx : null; return (x && x.d === day && x.s && A.find(p => p.id === x.s)) || A[0] || null; }   // srx.s: 감독이 고른 대체 선발 (2026-12-26)
  function spSubs(lg, tid, lu, day) {   // 대체 선발 후보: 로테이션 밖에서 오늘 던질 수 있는 투수 (마무리·필승조 제외, 선발투수 먼저)
    const no = new Set((lu.sp || []).concat(bpList(lg, tid, lu).filter(x => x.role === 'cl' || x.role === 'su').map(x => x.id), ['ME'])), t = lg.teams.find(x => x.id === tid), P = tid === lg.my ? myPool(lg) : t ? t.roster.map(id => lgPlayer(lg, id)) : [];
    const v = p => S.ovrAt(p.r, 'SP') + (p.pos === 'SP' ? 12 : 0) - ftDrop(lg, p.id, day) * 2;
    return P.filter(p => p && isPitcher(p) && p.role !== 'TW' && !p.filler && !no.has(p.id) && !isHurt(lg, p.id, day) && !pitRest(lg, p.id, day) && ((lg.cur.pUse || {})[p.id] || []).indexOf(day - 1) < 0).sort((a, b) => v(b) - v(a));
  }
  function spPlan(lg, tid) {   // 다음 경기 선발: { id 나갈 투수, base 원래 차례, ft 피로, rest 쉬나, sub 쉬면 나갈 투수 }
    const lu = tid === lg.my ? lg.lineup : lg.lineups[tid]; if (!lu || !lu.sp || !lg.cur || !bpOn(lg)) return null; const d = nowDay(lg), L = lu.sp.slice(0, lg.cur.phase === 'post' ? 4 : 5), n = L.length; if (!n) return null;
    const base = L[spTurnAt(lg, L, ((lg.cur.rot || {})[tid] || 0) % n, d)]; if (!base) return null; const q = d < 200 ? spSub(lg, tid, lu, d) : null, rest = !!q && spRest(lg, tid, base, d);
    return { id: rest ? q.id : base, base, ft: ftOf(lg, base, d), rest, sub: q ? q.id : null, bio: bioOf(lg, base, d) };
  }
  function tired(lg, p, day) {
    if (!p) return p;
    const d = tiredDrop(lg, p, day) - bioOf(lg, p.id, day) * MB.ft.bio, f = ftDrop(lg, p.id, day); if (Math.abs(d) < 0.3) return p;
    const r = Object.assign({}, p.r); for (const k of TIRED_KEYS) r[k] = clamp((r[k] || 20) - d - (k === 'sta' ? f * 2 : 0), 20, 99);   // 피로가 쌓이면 더 일찍 지친다
    return Object.assign({}, p, { r, base: p.base || p });
  }
  // ---------- 자신감과 흐름 (2026-12-23 사용자 요청 · 리그·인생모드): 자기 실력보다 잘하면 오르고 못하면 내려간다 ----------
  //   cur.mo = { id: 0~100 } (50 보통) · cur.sl = { id: 슬럼프가 시작된 경기일 } · cur.rg = { id: 최근 6경기 } (우리 구단만)
  //   경기 능력에 조금 반영된다. 시간이 지나면 50 쪽으로 돌아오고, 슬럼프면 더디게 돌아온다
  MB.flow = { amp: 3.6, sl: 1.2, lo: 28, hi: 74, sin: 18, sout: 46, bat: 5.5, sp: 3, rp: 5, keep: 0.95, keepS: 0.9, keepR: 0.93, keepL: 0.97, era: 4.6 };
  const moOf = (lg, id) => { const m = lg && lg.cur && lg.cur.mo; return m && m[id] != null ? m[id] : 50; }, slOn = (lg, id) => !!(lg && lg.cur && lg.cur.sl && lg.cur.sl[id] != null);
  function moSet(lg, id, v) {
    const c = lg.cur, F = MB.flow; (c.mo || (c.mo = {}))[id] = v = Math.round(clamp(v, 0, 100) * 10) / 10;
    if (v <= F.sin && !slOn(lg, id)) (c.sl || (c.sl = {}))[id] = c.day; else if (v >= F.sout && slOn(lg, id)) delete c.sl[id]; return v;
  }
  const moAdd = (lg, id, d) => moSet(lg, id, moOf(lg, id) + d), slSet = (lg, id) => { moSet(lg, id, Math.min(24, moOf(lg, id))); (lg.cur.sl || (lg.cur.sl = {}))[id] = lg.cur.day; };
  const moEff = (lg, id) => (moOf(lg, id) - 50) / 50 * MB.flow.amp - (slOn(lg, id) ? MB.flow.sl : 0);
  function moP(lg, p) {   // 오늘 경기에 쓰는 능력치 (사본). cur.me = 리그 타자 · 투수의 평균 효과: 빼 줘서 리그 전체의 타율 · 평균자책점은 그대로 둔다
    if (!p || !bpOn(lg) || !lg.cur.mo || lg.cur.mo[p.id] == null) return p; const d = moEff(lg, p.id) - (lg.cur.me || [0, 0])[isPitcher(p) && p.role !== 'TW' ? 1 : 0]; if (Math.abs(d) < 0.4) return p;
    const r = Object.assign({}, p.r), K = p.role === 'TW' ? ['con', 'pow', 'eye', 'ctl', 'stf', 'brk'] : isPitcher(p) ? ['ctl', 'stf', 'brk'] : ['con', 'pow', 'eye']; for (const k of K) if (r[k] != null) r[k] = clamp(r[k] + d, 20, 99); return Object.assign({}, p, { r });
  }
  function moBox(lg, box, fut) {   // cur.mn = 리그 평균과의 차이 [타자 합, 타석, 자책, 예상 자책]: 리그 전체의 자신감이 한쪽으로 쏠리지 않게 맞춘다
    if (!bpOn(lg)) return; const F = MB.flow, N = lg.cur.mn || (lg.cur.mn = [-180, 3000, 300, 300]), nb = N[0] / N[1], np = N[2] / N[3], G = lg.cur.rg || (lg.cur.rg = {}), E9 = lg.cur.me || (lg.cur.me = [0, 0]), avg = (i, id, w) => { if (!fut) E9[i] = Math.round((E9[i] + (moEff(lg, id) - E9[i]) * w) * 1e4) / 1e4; }, rec = (t, id, x) => { if (t !== lg.my) return; const a = G[id] || (G[id] = []); a.push(x); if (a.length > 6) a.shift(); };
    const step = (id, d, keep) => { const v = moOf(lg, id); moSet(lg, id, 50 + (v - 50) * (slOn(lg, id) && v < 50 ? F.keepL : keep) + d); };
    // 우리 선수(나)는 평소 자기 성적과도 견준다: 늘 능력보다 조금 덜(더) 치는 선수가 한 시즌 내내 슬럼프(흐름)에 갇히지 않게
    const ownB = (t, id, d, n, k) => { if (t !== lg.my) return 0; const H = id === 'ME' ? lg.meB || (lg.meB = {}) : lg.cur.mw || (lg.cur.mw = {}), a = H[id] || (H[id] = [0, 0]), b = a[0] / (a[1] + k); a[0] = Math.round((a[0] + d) * 100) / 100; a[1] += n; if (a[1] > k * 5) { a[0] *= 0.8; a[1] *= 0.8; } return b; };
    for (const t in box.b) for (const r of box.b[t]) {
      const p = lgPlayer(lg, r[0]); if (!p || p.filler || !(r[2] > 0)) continue; const b = bRates(p); avg(0, r[0], 0.0006 * r[2]); const one = r[4] - r[5] - r[6] - r[7], got = 0.7 * r[8] + 0.9 * one + 1.25 * r[5] + 1.6 * r[6] + 2 * r[7], exp = 0.7 * b.bb + 2 * b.hr + Math.max(0, 1 - b.k - b.bb - b.hr) * b.babip * 1.02;
      step(r[0], clamp((got - r[2] * (exp + nb) - r[2] * (fut ? 0 : ownB(t, r[0], got - r[2] * (exp + nb), r[2], 120))) * F.bat, -11, 11), F.keep); if (!fut) { N[0] += got - r[2] * exp; N[1] += r[2]; } rec(t, r[0], [r[3], r[4], r[7], r[11]]);
    }
    for (const t in box.p) for (const r of box.p[t]) {
      const p = lgPlayer(lg, r[0]); if (!p || p.filler) continue; const er = r[10] != null ? r[10] : r[4], e = F.era / 27 * Math.exp((70 - dispOvr(p.r, p.pos)) * 0.03);
      avg(1, r[0], 0.0006 * r[2]); if (!fut) { N[2] += er; N[3] += r[1] * e; } step(r[0], clamp((r[1] * e * np - er - r[1] * (fut ? 0 : ownB(t, r[0], r[1] * e * np - er, r[1], 90))) * (r[9] ? F.sp : F.rp), -11, r[9] ? 11 : 8), r[9] ? F.keepS : F.keepR); rec(t, r[0], [r[1], er]);
    }
  }
  function moTxt(lg, id) {   // 최근 6경기 (우리 구단)
    const a = (lg.cur.rg || {})[id]; if (!a || !a.length) return ''; const s = i => a.reduce((x, r) => x + (r[i] || 0), 0);
    if (a[0].length === 2) return `최근 ${a.length}경기 ${Math.floor(s(0) / 3)}${s(0) % 3 ? '.' + s(0) % 3 : ''}이닝 ${s(1)}자책`;
    return `최근 ${a.length}경기 ${s(0)}타수 ${s(1)}안타${s(2) ? ` ${s(2)}홈런` : ''}${s(0) ? ` (타율 ${(s(1) / s(0)).toFixed(3).replace(/^0/, '')})` : ''}`;
  }
  const moGood = (lg, id) => { const a = (lg.cur.rg || {})[id]; if (!a || !a.length) return false; const s = i => a.reduce((x, r) => x + (r[i] || 0), 0); return a[0].length === 2 ? s(1) * 27 <= 3.6 * s(0) : s(1) >= 0.28 * s(0); };   // 최근 6경기만 보면 괜찮다
  const moWord = (lg, id) => { const v = moOf(lg, id), F = MB.flow; return slOn(lg, id) ? ['📉', '슬럼프'] : v >= F.hi ? ['🔥', '흐름을 탔다'] : v >= 60 ? ['🙂', '좋다'] : v > 40 ? ['', '보통'] : v > F.lo ? ['', '조금 떨어졌다'] : ['🥶', '많이 떨어졌다']; };
  const moIc = (lg, id) => bpOn(lg) && lg.cur && lg.cur.mo ? moWord(lg, id)[0].replace('🙂', '') : '';
  // 부상 중인가 (inj[id] = 복귀하는 경기일)
  const isNat = (lg, id) => !!(lg.cur && lg.cur.nat && lg.cur.nat.ids[id]);   // 국가대표로 빠져 있나 (리그모드 · 2026-12-24 사용자 요청): 그동안 소속팀 경기에 못 나온다
  const isHurt = (lg, id, day) => !!(lg.cur.inj && lg.cur.inj[id] > day) || isNat(lg, id);
  function lineupSide(lg, tid, lu, dayKey, opt) {
    const P = id => moP(lg, lgPlayer(lg, id)), ok = p => p && !isHurt(lg, p.id, dayKey) && !(tid === lg.my && lg.regLu && (inFarm(lg, p.id) || !(lg.players[p.id] || lg.cards[p.id])));   // 등록 라인업: 그 뒤 2군에 내려가거나 빠진 선수는 경기 때 바꾼다
    const team = lg.teams.find(x => x.id === tid);
    const pool = tid === lg.my ? myPool(lg).map(p => moP(lg, p)) : team.roster.map(P).filter(Boolean);
    // 타순: 부상 선수는 그 자리 대신 — 후보 중 제 포지션 → 없으면 아무 타자 (포지션 감점)
    const taken = new Set(lu.bat.map(x => x.id).filter(id => ok(P(id))));
    const restDay = !(opt && opt.post) && dayKey < 200;   // 정규시즌만 (포스트시즌 날짜는 200부터)
    const order = lu.bat.map(x => {
      let p = P(x.id);
      // 주전 휴식: 같은 날·같은 선수면 항상 같은 결과 (관전·시뮬이 같게)
      if (ok(p) && restDay && rngFor(lg.cur.sseed, `rest|${tid}|${dayKey}|${p.id}`)() < (x.slot === 'C' ? MB.rest.C : MB.rest.bat)) {
        const grp = s => s === 'C' ? 'C' : ['LF', 'CF', 'RF'].includes(s) ? 'OF' : s === 'DH' ? 'DH' : 'IF';   // 같은 포지션 후보가 없으면 같은 내야·외야 후보
        const free = pool.filter(q => ok(q) && isBatter(q) && q.role !== 'TW' && !taken.has(q.id)), best = l => l.sort((a, b) => S.ovrAt(b.r, simPos(x.slot)) - S.ovrAt(a.r, simPos(x.slot)))[0];
        const rep = best(free.filter(q => fitsSlot(q, x.slot))) || (x.slot !== 'C' && x.slot !== 'DH' ? best(free.filter(q => q.pos !== 'C' && q.pos !== 'DH' && grp(q.pos) === grp(x.slot))) : null);
        if (rep) { taken.add(rep.id); p = rep; }
      }
      if (!ok(p)) {
        const cand = pool.filter(q => ok(q) && isBatter(q) && !taken.has(q.id));
        const rep = cand.filter(q => natural(q, x.slot)).sort((a, b) => S.ovrAt(b.r, simPos(x.slot)) - S.ovrAt(a.r, simPos(x.slot)))[0] || cand.sort((a, b) => S.ovrAt(b.r, 'DH') - S.ovrAt(a.r, 'DH'))[0];
        if (rep) { taken.add(rep.id); p = rep; }
        if (!p) p = cardPlayer(fillerCard(x.slot === 'DH' ? 'DH' : x.slot, 9));   // 쓸 타자가 아무도 없으면 그 경기만 생성 선수 (은퇴·부상으로 비었을 때)
      }
      return { p: slotPlayer(p, x.slot), slot: x.slot };
    });
    const cur = lg.cur, rot = cur.rot[tid] || 0;
    const sps = lu.sp.filter(Boolean).map(P).filter(Boolean);
    const nSP = opt && opt.post ? Math.min(4, sps.length) : sps.length;
    // 선발: 로테이션 차례 투수가 부상이면 다음 차례 투수
    const roleOn = bpOn(lg);
    let spP = roleOn && nSP ? sps[spTurnAt(lg, sps.slice(0, nSP).map(p => p.id), rot % nSP, dayKey)] : sps[rot % nSP];
    for (let k = 0; k < nSP && !ok(spP); k++) spP = sps[(rot + 1 + k) % nSP];
    if (!ok(spP)) spP = pool.filter(q => ok(q) && isPitcher(q) && q.role !== 'TW').sort((a, b) => S.ovrAt(b.r, 'SP') - S.ovrAt(a.r, 'SP'))[0] || spP;
    if (roleOn && restDay && ok(spP) && spRest(lg, tid, spP.id, dayKey)) { const q = spSub(lg, tid, lu, dayKey); if (q) spP = P(q.id); }   // 피로가 쌓인 선발은 한 번 거른다
    if (!spP) spP = cardPlayer(fillerCard('SP', 9));   // 투수가 아무도 없으면 (은퇴로 다 빠졌을 때) 그 경기만 생성 선수
    let sp = tired(lg, slotPlayer(spP, 'SP'), dayKey); if (restDay && roleOn && srGo(lg, sp.id, dayKey)) sp = Object.assign({}, sp, { short: 1 });   // 자청한 등판은 짧게
    cur.rot[tid] = rot + 1;
    const can = p => { const u = cur.pUse[p.id] || []; const d = dayKey; return ok(p) && !(u.indexOf(d - 1) >= 0 && u.indexOf(d - 2) >= 0) && u.indexOf(d) < 0 && condOf(lg, p, d) >= MB.cond.minRel && !(roleOn && pitRest(lg, p.id, d)); };
    // 마무리 두 명: 첫 번째가 지쳤으면 두 번째가 마무리, 남는 한 명은 중간계투로. 중간계투는 최근 덜 던진 투수부터
    let c1 = lu.CL ? P(lu.CL) : null, c2 = lu.CL2 ? P(lu.CL2) : null;
    if (c1 && c2 && !can(c1) && can(c2)) [c1, c2] = [c2, c1];
    if (!c1) { c1 = c2; c2 = null; }
    const pen = { CL: c1, SU: (lu.SU || []).map(P).filter(Boolean), MR: (lu.v2 ? (lu.MR || []).concat(lu.LR || []) : (lu.MR || [])).map(P).filter(Boolean).concat(c2 ? [c2] : []).map((p, i) => [p, (cur.pUse[p.id] || []).filter(x => x >= dayKey - 3).length * 10 + i]).sort((a, b) => a[1] - b[1]).map(x => x[0]), LR: (lu.v2 ? [] : (lu.LR || [])).map(P).filter(Boolean).concat(sps.slice(nSP)) };
    for (const k of ['SU', 'MR', 'LR']) pen[k] = pen[k].filter(ok).map(p => tired(lg, p, dayKey)); pen.CL = ok(pen.CL) ? tired(lg, pen.CL, dayKey) : null;
    // 불펜 역할 (리그·인생모드): 덜 던진 투수부터 (마무리·필승조는 정한 순서). 곧 선발로 나갈 투수(hold)는 다른 투수가 없을 때만 자동으로 나온다
    let bp = null;
    if (roleOn) {
      const L = bpList(lg, tid, lu, id => ok(P(id))).filter(x => x.id !== spP.id), rots = sps.slice(0, nSP).map(p => p.id); if (dayKey >= 200) for (const p of sps.slice(nSP)) if (ok(p) && p.id !== spP.id && !L.some(x => x.id === p.id)) L.push({ id: p.id, role: 'lg' });
      bp = L.map((x, i) => { const p = P(x.id), k = rots.indexOf(x.id), nx = k < 0 ? 99 : ((k - rot % nSP + nSP) % nSP || nSP); return { p: tired(lg, p, dayKey), role: x.role, ord: (x.role === 'cl' || x.role === 'su' ? 0 : (cur.pUse[x.id] || []).filter(q => q >= dayKey - 3).length * 10) + i / 100, hold: nx <= 2 ? 1 : 0, rest: pitRest(lg, x.id, dayKey), c: condOf(lg, p, dayKey) }; });
      const of = (...r) => bp.filter(x => r.indexOf(x.role) >= 0).map(x => x.p); pen.CL = of('cl')[0] || null; pen.SU = of('su'); pen.MR = of('wn', 'op', 'ch'); pen.LR = of('lg');
    }
    // 후보 타자 (대타·대수비): 내 구단은 고른 후보 5명, 다른 구단은 로스터에서 타순에 없는 타자 중 5명 (부상 제외)
    const inOrder = new Set(order.map(x => x.p.id));
    const bench = (lu.BN ? lu.BN.map(P) : team.roster.map(P).filter(p => p && isBatter(p) && p.role !== 'TW').sort((a, b) => S.ovrAt(b.r, simPos(b.pos)) - S.ovrAt(a.r, simPos(a.pos))).slice(0, 10)).filter(p => ok(p) && !inOrder.has(p.id)).slice(0, bnN(lg));
    return { tid, order, sp, pen, bp, can, bench, tu: lg.life ? MB.tuneLife : null };
  }
  // 부상: 경기에 나온 선수가 낮은 확률로 다친다 (지친 투수·많이 던진 투수일수록 조금 더). 결장 경기 수는 짧게·중간·길게
  function rollInjuries(lg, box, d) {
    if (modeKey(lg) === "lg" && (!lg.G || d >= 200)) return;   // 인생모드는 자기 규칙으로 · 감독 리그모드는 정규시즌의 내 구단만 (다른 구단은 매주 엔트리에서)
    const mg = !!lg.G, I = mg ? { bat: MB.inj.bat * MB.inj.mg, pit: MB.inj.pit * MB.inj.mg } : MB.inj, R = rngFor(lg.cur.sseed, box.id + '|inj'), inj = lg.cur.inj || (lg.cur.inj = {}), bm = id => mg ? bodyOf(lg, id).m : 1;
    const hurt = (pid, tid) => {
      if (inj[pid] > d || (mg && tid !== lg.my)) return;
      const u = R(), games = u < 0.7 ? 2 + Math.floor(R() * 5) : u < 0.95 ? 8 + Math.floor(R() * 8) : 20 + Math.floor(R() * 21);   // 짧게 2~6경기 70% · 중간 8~15경기 25% · 길게 20~40경기 5%
      inj[pid] = d + 1 + games; if (mg) (lg.G.hq || (lg.G.hq = [])).push([pid, games]);
      const p = lgPlayer(lg, pid); (box.notes || (box.notes = [])).push({ t: tid, txt: `${p ? p.name : pid} 부상 — ${games}경기 결장`, inj: pid, g: games });
    };
    if (mg && box.p[lg.my]) {   // 혹사: 투구 부담이 쌓이면 팔꿈치 큰 부상(토미존) 확률이 오른다. 평소에는 아주 드물다
      const R2 = rngFor(lg.cur.sseed, box.id + '|tj'); for (const row of box.p[lg.my]) {
        if (!(row[1] > 0)) continue; const id = row[0], v = strainAdd(lg, row, d), u = R2(); if (inj[id] > d || u >= MB.inj.tj * bm(id) * (row[9] ? 3 : 1) * (1 + (v / STR[0]) ** 2)) continue;
        inj[id] = d + 401; (lg.G.hq || (lg.G.hq = [])).push([id, 100, 'tj']); const p = lgPlayer(lg, id); (box.notes || (box.notes = [])).push({ t: lg.my, txt: `${p ? p.name : id} 팔꿈치 인대 손상 — 시즌 아웃`, inj: id, g: 100 });
      }
    }
    for (const tid in box.b) for (const row of box.b[tid]) if (row[2] > 0 && R() < I.bat * bm(row[0])) hurt(row[0], tid);
    for (const tid in box.p) for (const row of box.p[tid]) if (row[1] > 0 && R() < I.pit * bm(row[0]) * (1 + (row[11] || 0) / 100)) hurt(row[0], tid);
  }
  // 부상 체질 (리그모드): 선수마다 정해져 있다 — 튼튼 15% · 보통 70% · 잘 다침 15% (사용자 결정)
  const BODY = [[15, { k: 'iron', n: '튼튼하다', d: '잘 다치지 않는다', m: 0.4 }], [85, { k: 'norm', n: '보통', d: '', m: 0.95 }], [100, { k: 'glass', n: '잘 다친다', d: '부상이 잦아 성장이 끊길 수 있다', m: 1.9 }]];
  const bodyOf = (lg, id) => { const u = hash(`${lg.seed}|body|${id}`) % 100; return BODY.find(x => u < x[0])[1]; };
  // 투구 부담: 하루 4%씩 풀린다. 선발은 95구 넘게 · 4일 이하 휴식, 구원은 연투 · 3연투 · 30구 넘게 던지면 쌓인다
  const STR = [7, 11];   // 주의 · 위험
  const strainOf = (lg, id, d) => { const w = (lg.G && lg.G.wl || {})[id]; return w ? w[0] * Math.pow(0.96, Math.max(0, d - w[1])) : 0; };
  function strainAdd(lg, row, d) {
    const id = row[0], W = lg.G.wl || (lg.G.wl = {}), u = lg.cur.pUse[id] || [], np = row[11] || 0, on = k => u.indexOf(d - k) >= 0; let v = strainOf(lg, id, d);
    v += row[9] ? Math.max(0, np - 95) / 8 + (on(1) || on(2) || on(3) || on(4) ? 3 : 0) : (on(1) ? 1.5 : on(2) ? 0.5 : 0) + (on(1) && on(2) ? 3 : 0) + Math.max(0, np - 30) / 10;
    W[id] = [Math.round(v * 10) / 10, d]; return v;
  }
  // 한 경기 결과를 리그에 반영 (기록·순위·체력·부상)
  function recordGame(lg, box, d, a, h, id) {
    const cur = lg.cur;
    box.day = d; cur.done[id] = [box.sc[0], box.sc[1]];
    rollInjuries(lg, box, d);
    addBox(cur.stats, box); addFld(cur.stats, box); delete box.f; addStand(cur.stand, box); addTeam(cur, box); markUse(lg, box, d);
    if (a === lg.my || h === lg.my) { cur.myBox[id] = box; cur.myGames.push(id); }
    if (lg.G && rlHook) rlHook(lg, box, d, false); addNews(lg, box, d, id); if (boxHook) boxHook(lg, box, d, null);
  }
  let rlHook = null;   // 감독 리그모드 최근 경기: 모든 구단 (mgr.js가 넣는다)
  let boxHook = null;   // 인생모드 팬 커뮤니티: 경기가 끝날 때마다 글감을 적는다 (life.js가 넣는다)
  // 소식: 경기 결과에서 뉴스거리 뽑기. 내 구단은 결과·연승연패·홈런·맹타·호투·부상 모두, 다른 구단은 큰 기록만 (멀티 홈런·4안타·완봉·두 자릿수 홈런 고비·긴 부상)
  const NEWS_MAX = 300;
  function addNews(lg, box, d, id) {
    const cur = lg.cur, N = cur.news || (cur.news = []), my = lg.my, post = !!box.post;
    const tn = t => { const x = lg.teams.find(y => y.id === t); return x ? x.name : t; }, pn = pid => { const p = lgPlayer(lg, pid); return p ? p.name : pid; };
    const add = (k, txt, t, o) => N.push(Object.assign({ d, k, txt, t, post: post || undefined }, o || {}));
    const pre = t => `[${tn(t)}] `;   // 내 구단 소식도 [구단 이름]
    if (box.a === my || box.h === my) {
      const me = box.a === my ? 0 : 1, opp = me ? box.a : box.h, ms = box.sc[me], os = box.sc[1 - me];
      const res = box.win == null ? '무승부' : box.win === my ? '승리' : '패배', dec = k => { for (const t in box.p) { const r = box.p[t].find(x => x[8] === k); if (r) return pn(r[0]); } return ''; };
      const wp = dec('W'), sv = dec('S');
      add('game', `${post ? (cur.post.rounds[cur.post.idx] || {}).name + " · " : ""}[${tn(my)}] ${tn(opp)}에 ${ms}-${os} ${res}${wp ? ` · 승 ${wp}` : ''}${sv ? ` · 세 ${sv}` : ''}${box.inn > 9 ? ` (연장 ${box.inn}회)` : ''}`, my, { id, w: box.win === my ? 1 : box.win == null ? 0 : -1 });
      if (!post && box.win != null) {   // 연승·연패 (3연속부터)
        const want = box.win === my; let n = 0;
        for (let i = cur.myGames.length - 1; i >= 0; i--) { const b = cur.myBox[cur.myGames[i]]; if (!b || b.post) continue; if ((b.win === my) !== want || b.win == null) break; n++; }
        if (n >= 3) add('streak', `[${tn(my)}] ${n}${want ? '연승 질주' : '연패 수렁'}`, my);
      }
    }
    for (const t in box.b) for (const r of box.b[t]) {
      const s = cur.stats[r[0]], hr = s ? s.b.HR : r[7], mine = t === my;
      if (r[7] && (mine || r[7] >= 2 || [10, 20, 30, 40, 50].some(m => hr >= m && hr - r[7] < m))) add('hr', `${pre(t)}${pn(r[0])} ${(post ? `포스트시즌 ${r[7] >= 2 ? r[7] + "홈런 폭발" : "홈런"}` : r[7] >= 2 ? `${r[7]}홈런 폭발 (시즌 ${hr}호)` : `시즌 ${hr}호 홈런`)}${r[11] ? ` · ${r[11]}타점` : ''}`, t, { pid: r[0] });
      if (r[4] >= (mine ? 3 : 4)) add('hit', `${pre(t)}${pn(r[0])} ${r[3]}타수 ${r[4]}안타${r[11] ? ` ${r[11]}타점` : ''} 맹타`, t, { pid: r[0] });
      if (mine && r[12] >= 2) add('sb', `${pre(t)}${pn(r[0])} 도루 ${r[12]}개로 그라운드 흔들어`, t, { pid: r[0] });
    }
    for (const t in box.p) { const rows = box.p[t]; for (const r of rows) {
      const mine = t === my, cg = r[9] && rows.length === 1, ip = `${Math.floor(r[1] / 3)}${r[1] % 3 ? `.${r[1] % 3}` : ''}`;
      if (cg && !r[4]) add('pit', `${pre(t)}${pn(r[0])} 완봉승! ${r[6]}탈삼진`, t, { pid: r[0] });
      else if (mine && cg) add('pit', `${pre(t)}${pn(r[0])} 완투 ${r[4]}실점`, t, { pid: r[0] });
      else if (mine && r[9] && r[1] >= 18 && r[10] <= 3) add('pit', `${pre(t)}${pn(r[0])} ${ip}이닝 ${r[10]}자책 호투${r[6] >= 8 ? ` · ${r[6]}K` : ''}`, t, { pid: r[0] });
      else if (r[6] >= (mine ? 10 : 12)) add('pit', `${pre(t)}${pn(r[0])} ${r[6]}탈삼진 쇼`, t, { pid: r[0] });
      if (mine && r[8] === 'S') { const s = cur.stats[r[0]]; if (s && s.p.SV % 10 === 0) add('pit', `${pre(t)}${pn(r[0])} 시즌 ${s.p.SV}세이브`, t, { pid: r[0] }); }
    } }
    if (!post && (box.a === my || box.h === my)) clubMilestones(lg, box, add);   // 구단 통산 고비 (100홈런 등)
    for (const n of box.notes || []) if (n.inj && (n.t === my || n.g >= 10)) add('inj', `${pre(n.t)}${n.txt}`, n.t, { pid: n.inj });
    if (N.length > NEWS_MAX) N.splice(0, N.length - NEWS_MAX);
  }
  // 관전: 오늘 다른 경기는 바로 처리하고, 내 경기는 한 타석씩 돌릴 수 있게 넘겨준다. 다 보면 finish()
  function watchDay(lg) {
    fillEmpty(lg);
    const cur = lg.cur, d = cur.day; if (cur.phase !== 'reg' || d >= cur.sched.length) return null;
    let mine = null;
    for (const [a, h] of cur.sched[d]) {
      const id = `L${cur.season}-D${d + 1}-${a}-${h}`;
      if (cur.done[id]) continue;
      if (a === lg.my || h === lg.my) { mine = { a, h, id }; continue; }
      const away = lineupSide(lg, a, lgLineupOf(lg, a), d), home = lineupSide(lg, h, lgLineupOf(lg, h), d);
      recordGame(lg, playGame(id, cur.sseed, away, home), d, a, h, id);
    }
    if (!mine) { futDay(lg, d); cur.day++; if (cur.day >= cur.sched.length) cur.phase = 'regDone'; return null; }
    const away = lineupSide(lg, mine.a, lgLineupOf(lg, mine.a), d), home = lineupSide(lg, mine.h, lgLineupOf(lg, mine.h), d);
    const g = createGame(mine.id, cur.sseed, away, home, { mine: mine.a === lg.my ? 0 : 1 });
    g.id = mine.id; g.day = d;
    g.finish = () => {
      if (g.closed) return; let r; g.v.ctl.auto = true;   // 남은 경기를 한 번에 돌릴 때는 AI가 교체
      if (!g.v.done) while (!(r = g.it.next()).done);
      g.closed = true; recordGame(lg, g.v.box, d, mine.a, mine.h, mine.id);
      futDay(lg, d); cur.day++; if (cur.day >= cur.sched.length) cur.phase = 'regDone';
    };
    return g;
  }
  function markUse(lg, box, dayKey) {
    moBox(lg, box);
    for (const tid in box.p) for (const row of box.p[tid]) { const u = lg.cur.pUse[row[0]] || (lg.cur.pUse[row[0]] = []); u.push(dayKey); if (u.length > 4) u.shift(); }
    if (bpOn(lg)) { const N = lg.cur.np || (lg.cur.np = {}); for (const tid in box.p) for (const row of box.p[tid]) if (row[11] >= REST_NP[REST_NP.length - 1][0]) N[row[0]] = [dayKey, row[11]]; else if (N[row[0]] && dayKey - N[row[0]][0] > 5) delete N[row[0]]; }
    if (bpOn(lg) && dayKey < 200) for (const tid in box.p) for (const row of box.p[tid]) if (row[9]) ftAdd(lg, lgPlayer(lg, row[0]), row[11] != null ? row[11] : row[1] * 5.5, dayKey);
    const C = MB.cond, cond = lg.cur.cond || (lg.cur.cond = {});
    for (const tid in box.p) for (const row of box.p[tid]) { const p = lgPlayer(lg, row[0]); if (!p) continue; const sta = p.r.sta || 50; cond[p.id] = [Math.max(0, Math.round(condOf(lg, p, dayKey) - (C.use + (row[11] != null ? row[11] * C.perPitch : row[1] * C.perOut) * (1.25 - sta / 200)))), dayKey]; }   // 체력 소모는 투구 수 기준 (예전 박스는 아웃 수)
  }
  function lgLineupOf(lg, tid) { return tid === lg.my ? (lg.regLu || lg.lineup) : lg.lineups[tid]; }   // 온라인: 내 경기는 등록한 라인업으로
  // 75차: 개막 전 1월·2월 (비시즌 — 영입·라인업 등록 기간). 예전 저장(pre 없음)은 바로 개막 준비 끝으로 본다
  function inPre(lg) { const c = lg && lg.cur; return !!c && c.phase === 'reg' && c.day === 0 && c.pre != null && c.pre < 2; }
  function preNext(lg) { if (!inPre(lg)) return false; lg.cur.pre++; return true; }
  function playLeagueDay(lg) {
    if (lg.cur && lg.cur.pre != null && lg.cur.pre < 2) lg.cur.pre = 2;   // 경기를 치르면 비시즌은 끝
    fillEmpty(lg);   // 내 라인업 빈 칸은 경기 전에 생성 선수로
    const cur = lg.cur, d = cur.day;
    if (d >= cur.sched.length) return false;
    for (const [a, h] of cur.sched[d]) {
      const id = `L${cur.season}-D${d + 1}-${a}-${h}`;
      if (cur.done[id]) continue;   // 이미 집계한 경기는 다시 세지 않는다
      const away = lineupSide(lg, a, lgLineupOf(lg, a), d), home = lineupSide(lg, h, lgLineupOf(lg, h), d);
      recordGame(lg, playGame(id, cur.sseed, away, home), d, a, h, id);
    }
    futDay(lg, d);   // 퓨처스 (2군)
    cur.day++;
    if (cur.day >= cur.sched.length) cur.phase = 'regDone';
    return true;
  }
  // 내 라인업(선발 9·로테이션·불펜·마무리·후보)에 든 부상 선수 — 있으면 교체하기 전에는 경기를 돌리지 않는다
  function myHurt(lg) {
    const lu = lg.lineup; if (!lu || !lg.cur || lg.regLu) return [];   // 온라인(등록 라인업)은 다친 선수를 경기 때 자동으로 바꾼다
    if (lg.G) {   // 리그모드 (2026-12-23 사용자 요청): 타순·선발·불펜·후보 어디에 있든 빼야 경기를 한다. 타순·선발은 대신 넣을 선수가 있을 때만 막는다
      const c = lg.cur, P0 = c.post, d = nowDay(lg), H = id => id && isHurt(lg, id, d); if (c.phase !== 'reg' && c.phase !== 'post') return []; if (c.phase === 'post' && P0 && (P0.seeds.indexOf(lg.my) < 0 || P0.rounds.some(r => r.winner && r.winner !== lg.my && (r.hi === lg.my || r.lo === lg.my)))) return [];
      const out = [], add = (id, at) => { if (!H(id) || out.some(x => x.id === id)) return; const p = lgPlayer(lg, id); out.push({ id, name: p ? p.name : id, left: ((c.inj || {})[id] || 0) - d, nat: isNat(lg, id) ? 1 : 0, at }); };
      lu.bat.forEach((b, i) => { if (H(b.id) && hurtSub(lg, b.slot)) add(b.id, `${i + 1}번 ${POS_KO[b.slot]}`); }); (lu.sp || []).slice(0, 5).forEach((id, i) => { if (H(id) && hurtSub(lg, 'SP')) add(id, `${i + 1}선발`); });
      (lu.BP || []).forEach(id => add(id, '불펜')); (lu.BN || []).forEach(id => add(id, '후보')); return out;
    }
    const d = nowDay(lg), ids = [].concat(lu.bat.map(x => x.id), lu.sp || [], [lu.CL, lu.CL2], lu.SU || [], lu.MR || [], lu.BN || []).filter(Boolean);
    return ids.filter((id, i) => ids.indexOf(id) === i && isHurt(lg, id, d)).map(id => { const p = lgPlayer(lg, id); return { id, name: p ? p.name : id, left: lg.cur.inj[id] - d }; });
  }
  // 다친 선수 대신 넣을 선수: 그 자리를 맡을 수 있고 지금 그 무리에 없는 건강한 선수 (정규시즌이면 퓨처스도)
  function hurtSub(lg, slot) {
    const lu = lg.lineup, d = nowDay(lg), pit = slot === 'SP' || slot === 'RP' || slot === 'CL', main = new Set(lu.bat.map(b => b.id).concat((lu.sp || []).slice(0, 5)).filter(Boolean)), low = new Set((slot === 'BN' ? lu.BN || [] : slot === 'SP' ? [] : pit ? lu.BP || [] : []).filter(Boolean)), F = lg.cur.phase === 'post' ? [] : (lg.farm || []).map(id => lgPlayer(lg, id)).filter(Boolean), at = slot === 'BN' ? 'DH' : slot;
    const val = p => S.ovrAt(slot === 'BN' ? p.r : effR(p, at), slot === 'BN' ? simPos(p.pos) : simPos(at)) + (inFarm(lg, p.id) ? -4 : 0) + (slot === 'SP' && p.pos !== 'SP' ? -12 : pit && slot !== 'SP' && p.pos === 'SP' ? -6 : 0);
    return myPool(lg).concat(F).filter(p => !p.filler && !main.has(p.id) && !low.has(p.id) && !isHurt(lg, p.id, d) && fitsSlot(p, at)).sort((a, b) => val(b) - val(a))[0] || null;
  }
  function hurtFix(lg) {   // [알아서 채우기] → 바꾼 목록
    const lu = lg.lineup, d = nowDay(lg), H = id => id && isHurt(lg, id, d), out = [], nm = id => (lgPlayer(lg, id) || {}).name || '', up = p => { if (p && inFarm(lg, p.id)) farmMove(lg, p.id, false); return p ? p.id : null; };
    const drop = id => { if (lu.BN) { const j = lu.BN.indexOf(id); if (j >= 0) lu.BN[j] = null; } };
    for (const b of lu.bat) if (H(b.id)) { const p = hurtSub(lg, b.slot); if (!p) continue; out.push([nm(b.id), p.name, POS_KO[b.slot]]); const v9 = up(p); drop(p.id); b.id = v9; }
    for (let i = 0; i < 5; i++) if (H(lu.sp[i])) { const p = hurtSub(lg, 'SP'); if (!p) continue; out.push([nm(lu.sp[i]), p.name, `${i + 1}선발`]); if (lu.BP) { const j = lu.BP.indexOf(p.id); if (j >= 0) lu.BP[j] = null; } const v9 = up(p); lu.sp[i] = v9; }
    (lu.BP || []).forEach((id, i) => { if (id && !H(id)) return; /* 퓨처스에서 올리면 불펜 배열이 새로 만들어져서 먼저 올린다 */ const p = hurtSub(lg, lu.BR && lu.BR[i] === 'cl' ? 'CL' : 'RP'); if (id) out.push([nm(id), p ? p.name : '빈 칸', '불펜']); const v9 = up(p); lu.BP[i] = v9; });
    (lu.BN || []).forEach((id, i) => { if (id && !H(id)) return; const p = hurtSub(lg, 'BN'); if (id) out.push([nm(id), p ? p.name : '빈 칸', '후보']); const v9 = up(p); lu.BN[i] = v9; });
    if (lu.BP) bpSync(lu); return out;
  }
  function playLeagueMonth(lg, stopHurt) {
    const cur = lg.cur; if (cur.phase !== 'reg') return 0;
    const m = monthOf(cur.day, lg.year); let n = 0;
    while (cur.phase === 'reg' && monthOf(cur.day, lg.year) === m && !(stopHurt && myHurt(lg).length)) { playLeagueDay(lg); n++; }   // stopHurt: 내 선수가 다치면 멈춘다 (화면에서 진행할 때)
    return n;
  }
  // 내 구단 이번 시리즈에 남은 경기 수 (같은 상대와 연속으로 붙는 날 수)
  function seriesLeft(lg) {
    const cur = lg.cur, opp = d => { const g = (cur.sched[d] || []).find(([a, h]) => a === lg.my || h === lg.my); return g ? (g[0] === lg.my ? g[1] : g[0]) : null; };
    const o = opp(cur.day); if (o == null) return 0;
    let k = 0; while (cur.day + k < cur.sched.length && opp(cur.day + k) === o) k++;
    return k;
  }
  // 2027-01-01 (사용자 요청): 경기 진행 범위. 주요 경기인지 (맞으면 이유, 아니면 '')
  function keyGame(lg) {
    const c = lg.cur; if (c.phase === 'post') return '포스트시즌'; if (c.phase !== 'reg') return ''; if (c.day === 0) return '개막전'; if (c.day === c.sched.length - 1) return '시즌 최종전';
    const n = nextOpp(lg); if (!n || c.day < 30) return ''; const A = leagueStandings(lg), me = A.find(s => s.id === lg.my), o = A.find(s => s.id === n.opp); if (!me || !o) return '';
    const gap = Math.abs((o.w - o.l - me.w + me.l) / 2), top = Math.min(me.rank, o.rank), p = (c.sched[c.day - 1] || []).find(g => g.indexOf(lg.my) >= 0), first = !p || p.indexOf(n.opp) < 0;
    if (first && top === 1 && Math.max(me.rank, o.rank) <= 4 && gap <= 6) return '선두 다툼'; if (first && top <= 7 && Math.abs(me.rank - o.rank) === 1 && gap <= 2) return '순위 다툼';
    return c.day >= 100 && top <= 5 && Math.abs(me.rank - o.rank) <= 2 && gap <= 3 && (first || c.day >= 130) ? '순위 다툼' : '';
  }
  // 일주일(여섯 경기)에 한 경기: 남은 경기 가운데 순위가 가장 가까운 상대와 처음 만나는 날. 그 주에 이미 했으면 cur.gsW 로 안다
  function weekGame(lg) {
    const c = lg.cur, w = Math.floor(c.day / 6); if (c.gsW === w) return false; const A = leagueStandings(lg), rk = id => (A.find(s => s.id === id) || { rank: 9 }).rank, me = rk(lg.my); let best = -1, bs = -1e9;
    for (let d = c.day; d < Math.min(c.sched.length, w * 6 + 6); d++) { const g = (c.sched[d] || []).find(x => x.indexOf(lg.my) >= 0); if (!g) continue; const r = rk(g[0] === lg.my ? g[1] : g[0]), s = -Math.abs(r - me) * 2 - r; if (s > bs) { bs = s; best = d; } }
    return best === c.day;
  }
  // 오늘 경기를 직접 할지. k: all 모두 · big 주요 경기 · wk 일주일에 한 경기. my 는 선발 투수처럼 내 차례가 정해져 있을 때 (그날이 내 차례인지)
  function pickGame(lg, k, my) {
    const c = lg.cur; if (!k || k === 'all' || c.phase === 'post' || c.gsD === c.day) return true; const q = my !== false && !!keyGame(lg) || (k === 'wk' && (my == null ? weekGame(lg) : my && c.gsW !== Math.floor(c.day / 6)));
    if (q) { c.gsD = c.day; c.gsW = Math.floor(c.day / 6); } return q;
  }
  const nextOpp = lg => { const cur = lg.cur, g = (cur.sched[cur.day] || []).find(([a, h]) => a === lg.my || h === lg.my); return g ? { opp: g[0] === lg.my ? g[1] : g[0], home: g[1] === lg.my } : null; };
  // 정규시즌 n경기(n일) 진행 — 한 경기 · 시리즈(3연전)
  function playLeagueDays(lg, n, stopHurt) { let k = 0; while (lg.cur.phase === 'reg' && k < n && !(stopHurt && myHurt(lg).length)) { playLeagueDay(lg); k++; } return k; }
  function playLeagueAll(lg) { let n = 0; while (lg.cur.phase === 'reg') { playLeagueDay(lg); n++; } return n; }
  function leagueStandings(lg) { return standList(lg.cur.stand, lg.teams); }

  // 포스트시즌: 와일드카드(4위 1승 안고 2전) → 준플레이오프(5전) → 플레이오프(5전) → 한국시리즈(7전)
  function leaguePostInit(lg) {
    const cur = lg.cur; if (cur.phase !== 'regDone') return;
    const st = leagueStandings(lg).map(s => s.id);
    cur.post = { seeds: st.slice(0, 5), rounds: [
      { key: 'WC', name: '와일드카드 결정전', hi: st[3], lo: st[4], need: [2, 2], adv: 1, games: [] },   // 4위는 1승을 안고 시작
      { key: 'SPO', name: '준플레이오프', hi: st[2], lo: null, need: [3, 3], games: [] },
      { key: 'PO', name: '플레이오프', hi: st[1], lo: null, need: [3, 3], games: [] },
      { key: 'KS', name: '한국시리즈', hi: st[0], lo: null, need: [4, 4], games: [] },
    ], idx: 0 };
    cur.phase = 'post';
  }
  function seriesWins(r) { let a = r.adv || 0, b = 0; for (const g of r.games) { if (g.win === r.hi) a++; else if (g.win === r.lo) b++; } return [a, b]; }
  function seriesOver(r) { const [a, b] = seriesWins(r); return a >= r.need[0] || b >= r.need[1] || (r.key === 'WC' && r.games.length >= 2); }
  function seriesWinner(r) { const [a, b] = seriesWins(r); if (b >= r.need[1]) return r.lo; if (a >= r.need[0]) return r.hi; return r.key === 'WC' ? r.hi : null; }
  // 포스트시즌 다음 경기 (지금 라운드의 다음 차전): 홈·원정, 경기 ID, 날짜 키
  function postNext(lg) {
    const cur = lg.cur, P = cur.post; if (!P || cur.phase !== 'post') return null;
    const r = P.rounds[P.idx]; if (seriesOver(r)) return null;
    const gi = r.games.length + 1;
    const homeHi = r.key === 'KS' || r.key === 'WC' ? [1, 2, 6, 7].indexOf(gi) >= 0 || r.key === 'WC' : [1, 2, 5].indexOf(gi) >= 0;
    const [h, a] = homeHi ? [r.hi, r.lo] : [r.lo, r.hi];
    return { r, gi, a, h, id: `L${cur.season}-${r.key}${gi}`, dk: 200 + P.idx * 10 + gi, mine: a === lg.my || h === lg.my };
  }
  // 포스트시즌 한 경기 결과 반영. 시리즈가 끝나면 다음 라운드로 (마지막이면 시즌 종료)
  function recordPost(lg, n, box) {
    const cur = lg.cur, P = cur.post, r = n.r; if (lg.G && rlHook) rlHook(lg, box, n.dk, true);
    rollInjuries(lg, box, n.dk); markUse(lg, box, n.dk);
    r.games.push({ id: n.id, win: box.win, sc: box.sc, a: n.a, h: n.h });
    if (!P.stats) P.stats = {};
    addBox(P.stats, box); addFld(P.stats, box); delete box.f;
    if (n.mine) { cur.myBox[n.id] = box; cur.myGames.push(n.id); addNews(lg, box, n.dk, n.id); }
    if (!seriesOver(r)) { if (boxHook) boxHook(lg, box, n.dk, n); return; }
    const w = seriesWinner(r);
    r.winner = w;
    if (P.idx < P.rounds.length - 1) { P.idx++; P.rounds[P.idx].lo = w; }
    else { cur.champion = w; cur.phase = 'done'; finishLeagueSeason(lg); }
    if (boxHook) boxHook(lg, box, n.dk, n);
  }
  function playPostGame(lg) {
    const n = postNext(lg); if (!n) return null;
    fillEmpty(lg);
    const cur = lg.cur, away = lineupSide(lg, n.a, lgLineupOf(lg, n.a), n.dk, { post: true }), home = lineupSide(lg, n.h, lgLineupOf(lg, n.h), n.dk, { post: true });
    recordPost(lg, n, playGame(n.id, cur.sseed, away, home, { post: true }));
    return n;
  }
  // 이기면 한국시리즈 우승인 내 경기인지
  function ksPoint(lg) { const n = postNext(lg), r = n && n.mine && n.r; if (!r || r.key !== 'KS') return null; const i = r.hi === lg.my ? 0 : 1, t = lg.teams.find(x => x.id === lg.my); return seriesWins(r)[i] === r.need[i] - 1 ? { t: '한국시리즈 우승!', s: `${lg.year} ${lg.club && lg.club.name || t && t.name || ''}`, medal: 0 } : null; }
  // 포스트시즌 내 경기 관전 (watchDay와 같은 꼴)
  function watchPost(lg) {
    const n = postNext(lg); if (!n || !n.mine) return null;
    fillEmpty(lg);
    const cur = lg.cur, away = lineupSide(lg, n.a, lgLineupOf(lg, n.a), n.dk, { post: true }), home = lineupSide(lg, n.h, lgLineupOf(lg, n.h), n.dk, { post: true });
    const g = createGame(n.id, cur.sseed, away, home, { mine: n.a === lg.my ? 0 : 1, post: true });
    g.id = n.id; g.day = n.dk; g.title = `${n.r.name} ${n.gi}차전`; g.champ = ksPoint(lg);
    g.finish = () => { if (g.closed) return; let r; g.v.ctl.auto = true; if (!g.v.done) while (!(r = g.it.next()).done); g.closed = true; recordPost(lg, n, g.v.box); };
    return g;
  }
  function playLeagueSeries(lg) {
    const P = lg.cur.post; if (!P || lg.cur.phase !== 'post') return null;
    const i = P.idx, r = P.rounds[i];
    let guard = 0; while (lg.cur.phase === 'post' && P.idx === i && guard++ < 9) playPostGame(lg);
    return r;
  }
  // 내 구단이 없는 라운드는 결과만: 내 라운드가 올 때까지 (탈락했으면 끝까지) 바로 진행
  function postSkipOthers(lg) {
    let n = 0;
    while (lg.cur.phase === 'post') { const x = postNext(lg); if (!x || x.mine) break; playLeagueSeries(lg); n++; }
    return n;
  }
  function playLeaguePostAll(lg) { if (lg.cur.phase === 'regDone') leaguePostInit(lg); while (lg.cur.phase === 'post') playLeagueSeries(lg); }
  // 개인 타이틀
  const QUAL_PA = 3.1, QUAL_IP = 1.0;
  function leaders(stats, games, byId, n) {
    n = n || 1;
    const rows = Object.entries(stats).map(([id, s]) => ({ id, s, p: byId(id) })).filter(x => x.p);
    const qb = rows.filter(x => x.s.b.PA >= QUAL_PA * games), qp = rows.filter(x => x.s.p.outs / 3 >= QUAL_IP * games);
    const top = (list, f, asc) => list.slice().sort((a, b) => asc ? f(a) - f(b) : f(b) - f(a)).slice(0, n).map(x => ({ id: x.id, name: x.p.name, t: x.s.t, v: f(x) }));
    return {
      AVG: top(qb, x => S.AVG(x.s.b)), HR: top(rows, x => x.s.b.HR), RBI: top(rows, x => x.s.b.RBI), H: top(rows, x => x.s.b.H), OPS: top(qb, x => S.OPS(x.s.b)),
      W: top(rows, x => x.s.p.W), ERA: top(qp, x => S.ERA(x.s.p), true), K: top(rows, x => x.s.p.K), SV: top(rows, x => x.s.p.SV), HLD: top(rows, x => x.s.p.HLD),
    };
  }
  // 수상 목록에서 이 선수가 받은 상 이름들
  function awardsOf(aw, id) {
    if (!aw) return [];
    const out = [];
    if (aw.mvp && aw.mvp.id === id) out.push('MVP');
    if (aw.roy && aw.roy.id === id) out.push('신인왕');
    if (aw.poy && aw.poy.id === id) out.push('올해의 투수상');
    for (const k in aw.titles) if (aw.titles[k] && aw.titles[k].id === id) out.push(k);
    for (const k in aw.gg) if ((aw.gg[k] || []).some(e => e && e.id === id)) out.push('골든글러브');
    return out;
  }
  function postRounds(P, tn) { return P ? P.rounds.map(r => { const w = seriesWins(r); return { name: r.name, win: r.winner, lose: r.winner === r.hi ? r.lo : r.hi, score: `${Math.max(w[0], w[1])}-${Math.min(w[0], w[1])}` }; }) : []; }
  function finishLeagueSeason(lg) {
    const cur = lg.cur;
    const stand = leagueStandings(lg);
    const sum = leagueSummary(lg, true);
    cur.awards = sum.awards;
    // 보관함 카드 모드별 기록 (원작 기록과 별개)
    const lw = S.lgWOBA(Object.keys(cur.stats).map(k => cur.stats[k].b));   // 2026-12-15: 이 시즌 리그 wRC+ 기준값
    for (const id of Object.keys(lg.cards).concat((lg.own || []).filter(x => !lg.cards[x]))) {   // 73차: 원래 구단 선수도 시즌 기록을 남긴다
      const s = cur.stats[id], ps = cur.post && cur.post.stats && cur.post.stats[id], fs = cur.fut && cur.fut.stats[id];
      if (!s && !ps && !fs) continue;
      const c = lg.cards[id] || lg.players[id]; if (!c) continue;
      const rec = lg.cardRec[id] || (lg.cardRec[id] = { name: c.name, pos: c.pos, seasons: [] });
      const e = s && sum.stats.bat.concat(sum.stats.pit).find(x => x.n === c.name && x.t === s.t);
      rec.seasons.push({ season: cur.season, year: cur.year, lw: lw || undefined, b: s ? s.b : null, p: s ? s.p : null, pb: ps ? ps.b : null, pp: ps ? ps.p : null, fb: fs ? fs.b : undefined, fp: fs ? fs.p : undefined, titles: awardsOf(sum.awards, id), war: e ? e.war : null, champ: cur.champion === lg.my });
    }
    const myRank = stand.find(s => s.id === lg.my);
    lg.hist.push({
      season: cur.season, year: cur.year, champion: cur.champion, championName: (lg.teams.find(t => t.id === cur.champion) || {}).name,
      stand: stand.map(s => ({ id: s.id, name: s.name, w: s.w, l: s.l, t: s.t })), myRank: myRank ? myRank.rank : null, myRec: myRank ? `${myRank.w}승 ${myRank.l}패 ${myRank.t}무` : '',
      awards: sum.awards, post: postRounds(cur.post),
      goal: cur.goal, fut: (() => { const f = futStandings(lg), m = f && f.find(s => s.id === lg.my); return m ? m.rank : undefined; })(),
    });
    clubAdd(lg); mgrEval(lg);   // 구단 기록실 · 감독 평가
  }
  // ================================================================
  // 컴퓨터 구단 세대교체: 해마다 나이 먹고 (어리면 성장 · 32세부터 노화) 은퇴하면 그 자리에 신인 (리그·온라인 공통)
  // ================================================================
  MB.ai = { boost: 4, rookie: -3, retireAge: 37, hardAge: 41, key: { ctl: 0, men: 0, brk: 0, sta: 0, eye: 0, con: 0 }, rp: 0 };   // boost: 컴퓨터 구단 능력치 올림(내부) · rookie: 신인은 기본보다 낮게 시작
  // key·rp: 능력치별 추가 올림 (지금은 0 — 2026-11-27 측정: boost 4만으로 내 구단 81~82승 2~4위. key×0.5·rp 2면 74승 5위, boost 7+key면 꼴찌)
  function aiKeyBoost(p) { const keys = isPitcher(p) ? S.PIT : S.BAT; for (const k of keys) { const d = (MB.ai.key[k] || 0) + (p.pos === 'RP' ? MB.ai.rp : 0); if (d) p.r[k] = clamp(p.r[k] + d, 22, 99); } rateCache.delete(p); return p; }   // 컴퓨터 불펜은 더 (불펜이 약해 내 구단이 너무 이겼다)
  // 2026-12-15: 기존 구단 선수 최고 OVR을 80 안팎으로. 74를 넘는 만큼을 35%로 줄인다 (93→81, 88→79, 83→77 · 순서는 그대로) · 해마다 크는 선수는 82에서 멈춘다
  // 2026-12-19 (사용자 요청): 온라인 랭킹전에만 쓴다. 인생모드 등 나머지는 상한 없이 원래대로
  MB.cap = { knee: 74, keep: 0.35, max: 82 };
  const capped = lg => lg.mode === 'online';
  function lowerTo(p, t) { const keys = isPitcher(p) ? S.PIT : S.BAT; for (let n = 0; n < 120 && dispOvr(p.r, p.pos) > t; n++) for (const k of keys) p.r[k] = Math.max(20, Math.round((p.r[k] - 0.5) * 10) / 10); rateCache.delete(p); return p; }
  function capTop(p) { const o = dispOvr(p.r, p.pos); return o > MB.cap.knee ? lowerTo(p, Math.round(MB.cap.knee + (o - MB.cap.knee) * MB.cap.keep)) : p; }
  function capAll(lg) { if (lg.capV === 1) return 0; const gen = new Set(DATA.teams.map(t => t.id)); for (const id in lg.players) { const p = lg.players[id]; if (p && p.r && gen.has(id.split(":")[0])) capTop(p); }   /* 원래 구단에서 만든 선수만 (온라인 리그전의 유저 구단 선수는 그대로) */ for (const t of lg.teams) if (!t.user && t.id !== lg.my) lg.lineups[t.id] = autoLineup(t.roster.map(id => lg.players[id]).filter(Boolean)); lg.capV = 1; return 1; }
  const aiAge0 = (id, p, y) => p && p.by && y ? y - p.by : 21 + hash(id) % 15;   // 실제 선수는 실제 나이
  const ptSlow = (lg, p) => p.ptY === lg.year ? 0.55 : 1;   // 그해 새 포지션을 익힌 선수는 덜 자란다 (리그모드 포지션 훈련 · 1군 · 퓨처스 · 유망주 추가 성장에 모두 쓴다)
  // ================================================================
  // 선수마다 다른 성장 · 노화 (2026-12-24 사용자 요청): 인생모드 · 리그모드의 구단 선수 모두 (보관함 선수는 카드 유형을 그대로 쓴다)
  //   p.dt = [성장 유형, 노화 유형, 노화 시작 나이, 혜성형이 터지는 나이] · p.pot 지금 닿을 수 있는 잠재력(고정) · p.px 아직 안 열린 랜덤 잠재력
  //   p.cb = [남은 해, 되찾은 양] 제2의 전성기 · p.mtd 혜성형이 이미 터졌다 · p.pk 최고 OVR · lg.dvN 올겨울 소식
  // ================================================================
  const powUp = v => v <= 60 ? 0 : v < 70 ? (v - 60) / 10 : v <= 78 ? 1 : v < 97 ? (97 - v) / 19 : 0;   // 내부 파워 70 = 화면 90 · 85 = 화면 95
  const DVG = ['early', 'std', 'late'], DVA = ['iron', 'long', 'std', 'early', 'meteor', 'flash'];
  MB.dev = {
    g: [0.25, 0.5, 0.25], a: [0.08, 0.2, 0.495, 0.2, 0.025, 0], end: [27, 27, 29],
    px: [[0.45, 0, 2], [0.4, 3, 5], [0.15, 6, 10]], pxP: 0.2, pxGood: 0.25, pxPlay: 0.1,   // 랜덤 잠재력: [확률, 최소, 최대] · 겨울마다 열릴 확률 (좋은 성적 · 출전)
    prime: 0.15, k: 0.78,   // 전성기: 해마다 조금 오르거나 내릴 확률 · k: 노화 속도
    ev: { iron: [0.28, 0.1, 0.06], long: [0.12, 0.09, 0.09], std: [0.08, 0.08, 0.12], early: [0.06, 0.08, 0.16], meteor: [0.05, 0.03, 0.2], flash: [0.05, 0.03, 0.2] },   // 노화 해마다 [멈춤, 반등, 급락]
    crash: 1.9, cb: [2.5, 5], hard: 41, hardIron: 43,
  };
  const dvSet = (g, a, st, from) => ({ g: DVG[g], a: DVA[a], st, from: from || 0, raw: from ? [g, a, st, from] : [g, a, st] });
  function devOf(lg, p) {   // 유형은 태어날 때 정해진다. 첫 겨울에 p.dt로 적어 두고, 그 전에는 같은 씨앗으로 계산
    if (p.dt) return dvSet(p.dt[0], p.dt[1], p.dt[2], p.dt[3]);
    const R = makeRng(hash(`dev|${lg.seed}|${p.id}`)), D = MB.dev, pick = W => { let u = R(); for (let i = 0; i < W.length; i++) if ((u -= W[i]) < 0) return i; return 1; }, age = p.age || 22;
    const g = pick(D.g); let a = pick(D.a); const j = R(), fr = 25 + Math.floor(R() * 4), len = 1 + Math.floor(R() * 2);
    if (age >= 36 && dispOvr(p.r, p.pos) >= 68) a = 0; else if (age >= 34 && dispOvr(p.r, p.pos) >= 72 && a > 1) a = 1;   // 이미 서른 중반에도 잘하는 선수
    if (a === 4) { if (age < fr && !p.foreign) return dvSet(g, 4, fr + len, fr); a = 2; }
    return dvSet(g, a, S.BAL.aging[DVA[a]][0] + (j < 0.25 ? -1 : j > 0.75 ? 1 : 0));
  }
  function devPx(lg, p) { if (p.px != null) return p.px; const R = makeRng(hash(`devpx|${lg.seed}|${p.id}`)); let u = R(); for (const [q, lo, hi] of MB.dev.px) if ((u -= q) < 0) return lo + Math.floor(R() * (hi - lo + 1)); return 0; }   // 아직 안 열린 랜덤 잠재력
  const devEnd = p => p.dt ? MB.dev.end[p.dt[0]] : 27;   // 몇 살까지 크나
  const devNat = a => 2 * Math.max(0, 24 - a) + 0.75 * Math.min(3, Math.max(0, 27 - a));
  function devFlash(p, st) { if (p.dt) p.dt = [p.dt[0], 5, st]; }   // 깜짝 성장 뒤 오래 못 가는 선수
  function devYear(lg, p, R) {   // 한 해 (나이는 이미 한 살 먹은 뒤). p.r을 바로 고친다
    if (p.id === 'ME') return; const D = MB.dev, X = devOf(lg, p), keys = isPitcher(p) ? S.PIT : S.BAT, a = p.age, o0 = dispOvr(p.r, p.pos), slow = ptSlow(lg, p), end = D.end[DVG.indexOf(X.g)], note = k => (lg.dvN || (lg.dvN = [])).push({ id: p.id, k, o: o0 });
    const each = f => { for (const k of keys) p.r[k] = clamp(Math.round((p.r[k] + f(k)) * 10) / 10, 20, 99); rateCache.delete(p); }, cur = () => dispOvr(p.r, p.pos), up = t => { for (let n = 0; n < 120 && cur() < t; n++) each(() => 0.5); };
    p.dt = X.raw; if (p.mtd == null && a >= X.st - 3) p.pk = Math.max(p.pk || (a > X.st + 1 ? Math.min(92, o0 + 3 * (a - 1 - X.st)) : 0), o0);
    if (!p.foreign) {
      if (p.pot == null && a <= end) p.pot = Math.max(o0, Math.min(94, Math.round(o0 + devNat(a - 1))));
      if (p.px == null) p.px = a <= end ? devPx(lg, p) : 0;
      if (p.px > 0 && a <= end) {   // 랜덤 잠재력: 뛰면서 잘할수록 열린다
        const s = lg.cur && lg.cur.stats && lg.cur.stats[p.id], b = s && s.b, q = s && s.p; let u = D.pxP;
        if (b && b.PA >= 200 && !isPitcher(p)) { const ops = (b.H + b.BB) / b.PA + (b.H + b.D + 2 * b.T + 3 * b.HR) / Math.max(1, b.AB); u += D.pxPlay + (ops >= 0.8 ? D.pxGood : ops < 0.64 ? -0.12 : 0); } else if (q && q.outs >= 150) { const era = q.ER * 27 / q.outs; u += D.pxPlay + (era <= 3.4 ? D.pxGood : era > 5.2 ? -0.12 : 0); }
        if (R() < u) { const n = Math.min(p.px, 1 + Math.floor(R() * 4)); p.px -= n; p.pot = Math.min(97, p.pot + n); if (n >= 3) note('px'); }
      } else if (a > end) p.px = 0;
    }
    if (X.a === 'meteor' && a === X.from && !p.mtd && !p.bm && o0 >= 52) { up(Math.min(92, o0 + 13 + Math.floor(R() * 8))); p.mtd = 1; p.pot = Math.max(p.pot || 0, cur()); p.px = 0; p.pk = cur(); note('mt'); return; }   // 혜성형: 한두 해 반짝
    if (a <= end && !p.mtd && a < X.st) {
      const m = (X.g === 'early' ? (a <= 21 ? 1.4 : a <= 24 ? 1 : 0.6) : X.g === 'late' ? (a <= 23 ? 0.7 : a <= 24 ? 0.9 : 1.4) : 1) * (X.a === 'meteor' && !p.mtd ? 0.7 : 1) * slow;
      const mid9 = keys.reduce((s, k) => s + p.r[k], 0) / keys.length, W9 = {}; let sw = 0; for (const k of keys) sw += W9[k] = lg.G ? clamp(1 + (mid9 - p.r[k]) * 0.035, 0.45, 1.8) : 1;   // 2026-12-26 (사용자 요청 · 감독 리그모드): 그 선수의 부족한 능력치가 더 빨리 오른다. 오르는 양의 합은 그대로
      each(k => (a <= 24 ? 1 + R() * 2 : R() * 1.5) * m * W9[k] * keys.length / sw); const cap = p.foreign || p.pot == null ? 99 : Math.max(o0, p.pot); if (cur() > cap) lowerTo(p, cap); return;
    }
    if (a < X.st) {   // 전성기: 대부분 그대로, 가끔 조금 오르거나 내린다
      if (p.mtd) return; const u = R(), d = 0.6 + R() * 1.6; if (u < D.prime) each(() => d * (0.6 + R() * 0.8)); else if (u > 1 - D.prime) each(() => -d * (0.6 + R() * 0.8)); if (p.pot && cur() > p.pot) p.pot = cur(); return;
    }
    const y = a - X.st, B = S.BAL.aging[X.a] || [0, 3, 6], off = isPitcher(p) ? { stf: 1, brk: 1, men: 2, ctl: 2 } : { pow: 1, arm: 1, con: 1, eye: 2 }, drop = f => each(k => -(B[1] + R() * (B[2] - B[1])) * (1 + S.BAL.agingAccel * Math.min(y, 6)) * D.k * (y < (off[k] || 0) ? 0.45 : 1.1) * f);
    if (p.mtd === 1) { p.mtd = 2; note('mtE'); }
    if (p.cb) { if (--p.cb[0] > 0) return; const d = p.cb[1]; delete p.cb; each(() => -d * 0.8); drop(0.6); note('cbE'); return; }   // 제2의 전성기가 끝났다
    const [h, c, z] = D.ev[X.a], u = R();
    if (u < h) { each(() => -R() * 0.5); return; }
    if (u < h + c) { if (y >= 1 && a >= 32 && p.pk - o0 >= 3) { const d = D.cb[0] + R() * (D.cb[1] - D.cb[0]); each(() => d); if (cur() > p.pk) lowerTo(p, p.pk); p.cb = [1 + Math.floor(R() * 3), Math.round(d * 10) / 10]; note('cb'); } return; }
    if (u < h + c + z) { drop(D.crash); note('crash'); return; }
    drop(1);
  }
  const devRetire = (lg, p, R) => { const D = MB.dev, a = p.age, o = dispOvr(p.r, p.pos), iron = p.dt && p.dt[1] === 0; return a >= (iron ? D.hardIron : D.hard) || (a >= MB.ai.retireAge && R() < (a - MB.ai.retireAge + 1) * 0.3 * (o >= 75 ? 0.3 : o >= 70 ? 0.6 : 1)) || (a >= 33 && o < 52); };   // 아직 잘하면 더 뛴다
  const devT = X => [{ early: '조숙형', std: '표준형', late: '대기만성형' }[X.g], { iron: '철인형', long: '장수형', std: '표준형', early: '조기 하락형', meteor: '혜성형', flash: '반짝형' }[X.a]];
  function aiSeason(lg, fill) {   // fill(구단, 은퇴 선수) → 대신 들어올 선수 id (182차 인생모드 퓨처스 승격) · 없으면 신인 생성
    const R = makeRng(hash(`${lg.seed}|ai|${lg.season}`)), BAL = S.BAL, out = [];
    const boost = !lg.aiV, keyUp = (lg.aiV || 0) < 2;   // 예전 리그: 한 번 능력치 올림 (2단계: 제구·멘탈·선구)
    for (const t of lg.teams) {
      if (t.id === lg.my || t.user) continue;
      const td = DATA.teams.find(x => x.id === t.id) || { bat: 100, pit: 100 };
      const sB = (td.bat - 100) * 0.8, sP = (td.pit - 100) * 0.5;
      t.roster.forEach((id, i) => {
        const p = lg.players[id]; if (!p) return;
        const keys = isPitcher(p) ? S.PIT : S.BAT;
        if (boost) for (const k of keys) p.r[k] = clamp(p.r[k] + MB.ai.boost, 22, 99);
        if (keyUp) aiKeyBoost(p);
        if (p.age == null) p.age = aiAge0(id, p, lg.year);
        p.age++; const slow = ptSlow(lg, p);
        if (lg.life) devYear(lg, p, R);
        else if (p.age <= 27) for (const k of keys) p.r[k] = clamp(p.r[k] + (p.age <= 24 ? 1 + R() * 2 : R() * 1.5) * slow, 22, 99);   // 어린 선수는 큰다
        else if (p.age >= 32) { const y = p.age - 32; for (const k of keys) p.r[k] = clamp(p.r[k] - (2 + R() * 2) * (1 + BAL.agingAccel * y) * 0.7, 20, 99); }
        for (const k of keys) p.r[k] = Math.round(p.r[k] * 10) / 10;
        if (capped(lg) && dispOvr(p.r, p.pos) > MB.cap.max) lowerTo(p, MB.cap.max);   // 2026-12-15: 기존 구단 선수는 82에서 더 안 큰다
        rateCache.delete(p);   // 능력치가 바뀌었으니 경기용 비율 다시 계산
        const retire = lg.life ? devRetire(lg, p, R) : p.age >= MB.ai.hardAge || (p.age >= MB.ai.retireAge && R() < (p.age - MB.ai.retireAge + 1) * 0.3) || (p.age >= 33 && dispOvr(p.r, p.pos) < 52);
        if (!retire) return;
        const fid = fill ? fill(t, p) : null; if (fid && lg.players[fid]) { t.roster[i] = fid; out.push({ id, rid: fid, t: t.id, name: p.name, age: p.age, ovr: dispOvr(p.r, p.pos), rookie: lg.players[fid].name, up: 1 }); return; }
        const [pos, kind] = ROSTER[i] || [p.pos, 's'];
        const base = (kind === 's' ? BAL.starterBase + sB : kind === 'b' ? BAL.benchBase + sB : kind === 'x' ? BAL.spCandBase + sP : kind === 'r' ? BAL.rpExtraBase + sP : pos === 'SP' ? 47.5 + sP : 50 + sP) + MB.ai.boost + MB.ai.rookie;
        let nid = `${t.id}:${i}:s${lg.season}`; while (lg.players[nid]) nid += 'x';   // 180차: 인생모드는 입단 때 시즌 번호가 1로 돌아가 번호가 겹칠 수 있었다 (먼저 있던 선수가 사라지던 오류)
        const np0 = aiKeyBoost(genPlayer(R, nid, pos, base, {})), np = capped(lg) ? capTop(np0) : np0;
        np.age = 20 + Math.floor(R() * 4); np.rookie = lg.year + 1;
        lg.players[nid] = np; t.roster[i] = nid;   // 은퇴 선수 객체는 기록 조회용으로 남긴다
        out.push({ id, rid: nid, t: t.id, name: p.name, age: p.age, ovr: dispOvr(p.r, p.pos), rookie: np.name });
      });
      lg.lineups[t.id] = autoLineup(t.roster.map(id => lg.players[id]));
    }
    // 70차: 내 구단의 원래 구단 선수도 컴퓨터 구단 선수처럼 나이를 먹고, 은퇴하면 같은 포지션 신인이 들어온다
    if (lg.own && lg.own.length) {
      const t = lg.teams.find(x => x.id === lg.my), td = DATA.teams.find(x => x.id === lg.my) || { bat: 100, pit: 100 };
      const sB = (td.bat - 100) * 0.8, sP = (td.pit - 100) * 0.5;
      let ch = false;
      lg.own = lg.own.map((id, i) => {
        const p = lg.players[id]; if (!p) return id;
        const keys = isPitcher(p) ? S.PIT : S.BAT;
        if (p.age == null) p.age = aiAge0(id, p, lg.year);
        p.age++; const slow = ptSlow(lg, p);
        if (p.age <= 27) for (const k of keys) p.r[k] = clamp(p.r[k] + (p.age <= 24 ? 1 + R() * 2 : R() * 1.5) * slow, 22, 99);
        else if (p.age >= 32) { const y = p.age - 32; for (const k of keys) p.r[k] = clamp(p.r[k] - (2 + R() * 2) * (1 + BAL.agingAccel * y) * 0.7, 20, 99); }
        for (const k of keys) p.r[k] = Math.round(p.r[k] * 10) / 10;
        if (capped(lg) && dispOvr(p.r, p.pos) > MB.cap.max) lowerTo(p, MB.cap.max);   // 2026-12-15: 기존 구단 선수는 82에서 더 안 큰다
        rateCache.delete(p);
        const retire = p.age >= MB.ai.hardAge || (p.age >= MB.ai.retireAge && R() < (p.age - MB.ai.retireAge + 1) * 0.3) || (p.age >= 33 && dispOvr(p.r, p.pos) < 52);
        if (!retire) return id;
        ch = true; ownRetired(lg, p, false);   // 71차: 신인으로 채우지 않는다 (원래 구단 선수는 처음 시작용) · 은퇴 선수 명단(영구결번 후보)에는 올린다
        out.push({ id, t: lg.my, name: p.name, age: p.age, ovr: dispOvr(p.r, p.pos), own: true });
        return null;
      }).filter(Boolean);
      if (t) t.roster = lg.own.slice();
      if (ch) syncMyRoster(lg);
    }
    lg.aiV = 2;
    return out;
  }
  // ================================================================
  // 구단 기록실: 우리 구단에서 쌓은 통산 · 한 시즌 최고 (이 리그 동안). 통산 고비(100홈런 등)는 소식으로
  // ================================================================
  // ================================================================
  // 2군 · 퓨처스 리그 (리그모드만): 보관함 카드를 2군에 내리면 1군 경기에는 못 나오고 퓨처스 경기에 뛴다.
  //   퓨처스에서 뛴 만큼 다음 해 성장 보너스를 받는다 (1군 출전의 90%로 친다) — 어리게 넣은 유망주를 키우는 곳
  //   퓨처스 리그 = 10구단 2군 (1군과 같은 날 같은 상대). 다른 구단 2군은 생성 선수, 우리 2군은 내린 카드 + 빈자리는 생성 선수.
  //   우리 2군 경기만 실제로 돌리고 (기록은 우리 카드만 남긴다) 다른 2군끼리는 결과만
  // ================================================================
  MB.fut = { cap: 10, base: 42, w: 0.9 };   // cap: 2군 인원 · base: 퓨처스 생성 선수 능력(내부, 1군 주전 ≈54) · w: 퓨처스 출전을 성장에 얼마나 쳐주나
  const farmOn = lg => modeKey(lg) !== 'on';   // 2군·퓨처스: 리그모드·온라인 리그전
  const farmOf = lg => lg.farm || (lg.farm = []);
  function inFarm(lg, id) { return !!(lg.farm && lg.farm.indexOf(id) >= 0); }
  // 1군 ↔ 2군. 1군에 그 포지션 선수가 모자라게 되면 (선발 5 · 불펜 3 · 나머지 1) 이 리그 전용 생성 선수가 1군을 채운다 (vault를 주면 바로)
  // 1군 최소 라인업이 되나: 수비 8자리마다 그 포지션 선수 1명, 타자 9명(지명타자), 선발 5명, 마무리 1명. 모자란 것을 글로 돌려준다 (되면 '')
  function minLineupLack(lg, pool) {
    const bat = pool.filter(p => isBatter(p) && !(isPitcher(p) && p.role !== 'TW'));
    for (const s of ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']) if (!bat.some(p => fitsSlot(p, s))) return `${POS_KO[s]}가 없어진다`;
    if (bat.length < 9) return '타자가 9명보다 적어진다';
    if (pool.filter(p => fitsSlot(p, 'SP')).length < 5) return '선발이 5명보다 적어진다';
    if (!pool.some(p => fitsSlot(p, 'CL'))) return '마무리가 없어진다';
    return '';   // 부상은 경기 때 대신 나갈 선수로 메우므로 여기서는 세지 않는다
  }
  // 2026-12-16: 랭킹전 2군 보관함에서 보관함 카드 빼기 — 구단에서만 빠지고 보관함에는 남는다 (다시 넣으면 하루 투입 수를 쓴다) · 기록은 남긴다
  function onDropCard(lg, id) {
    const p = lg.cards[id];
    if (!lg.on || !p || p.filler || id.indexOf('v:') !== 0) return { ok: false, why: '뺄 수 없는 선수' };
    if (!inFarm(lg, id)) return { ok: false, why: '2군 보관함에 있는 선수만 뺄 수 있다' };
    lg.farm = lg.farm.filter(x => x !== id); delete lg.cards[id];
    syncMyRoster(lg); fillEmpty(lg); lg.on.dirty = true;
    return { ok: true, e: { id, name: p.name }, out: true };
  }
  function farmMove(lg, id, down, vault) {
    const p = lg.cards[id] || ((lg.own || []).indexOf(id) >= 0 ? lg.players[id] : null);   // 71차: 원래 구단 선수도 2군에
    if (!p || p.filler || !(farmOn(lg) || modeKey(lg) === 'on')) return { ok: false, why: '2군에 보낼 수 없는 선수' };   // 2026-12-16: 랭킹전은 퓨처스 경기 없이 2군 보관함으로만
    if (lg.cur.phase === 'post') return { ok: false, why: '포스트시즌 중에는 1·2군을 바꿀 수 없다' };
    const F = farmOf(lg);
    if (down) {
      if (F.indexOf(id) >= 0) return { ok: true };
      // 71차: 2군 인원 제한 대신 — 1군에 경기할 수 있는 최소 라인업(야수 8자리 + 지명타자 · 선발 5 · 마무리 1)이 남아야 보낼 수 있다
      const why = minLineupLack(lg, myPool(lg).filter(q => q.id !== id));
      if (why) return { ok: false, why: `2군에 보내면 1군 ${why} — 경기할 수 있는 최소 라인업이 안 된다` };
      F.push(id);
    } else { const i = F.indexOf(id); if (i >= 0) F.splice(i, 1); }
    if (vault) signCards(lg, vault);
    syncMyRoster(lg); fillEmpty(lg);   // 라인업에서 빠진 자리는 남는 선수로
    if (lg.on && lg.regLu && down) {   // 2026-12-16: 랭킹전 등록 라인업에서도 빼고 빈자리는 남는 선수로 (등록 횟수는 안 쓴다)
      const lu = lg.regLu; for (const b of lu.bat) if (b.id === id) b.id = null; for (const k of ["sp", "SU", "MR", "LR", "BN"]) if (lu[k]) lu[k] = lu[k].map(x => x === id ? null : x); for (const k of ["CL", "CL2"]) if (lu[k] === id) lu[k] = null;
      const cur = lg.lineup; lg.lineup = lu; fillEmpty(lg); lg.lineup = cur;
    }
    if (lg.on) lg.on.dirty = true;
    return { ok: true };
  }
  const FUT_POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH', 'C', '2B', 'SS', 'CF', '1B', 'SP', 'SP', 'SP', 'SP', 'SP', 'RP', 'RP', 'RP', 'RP', 'RP', 'RP'];
  const FUT_C = new Map();   // 퓨처스 생성 선수 (저장 안 함 — 리그·시즌·구단으로 늘 같게 만든다)
  function futRoster(lg, tid) {
    const ft = lg.life && lg.teams.find(t => t.id === tid);
    if (ft && ft.fr) {   // 182차: 인생모드는 저장된 진짜 퓨처스 선수. 주전 9명 → 벤치 → 선발 → 구원 순서
      const Z = ft.fr.map(id => lg.players[id]).filter(Boolean), ck = lg.seed + '|fr|' + tid, c0 = FUT_C.get(ck);
      if (c0 && c0.s === lg.season && c0.Z.length === Z.length && Z.every((p, i) => c0.Z[i] === p && c0.il[i] === !!p.il)) return c0.L;
      const H = Z.filter(p => !p.il), A = H.filter(isBatter).length >= 9 && H.some(p => p.pos === 'SP') && H.filter(p => p.pos === 'RP').length >= 2 ? H : Z, o = new Map(A.map(p => [p, dispOvr(p.r, p.pos)])), srt = (a, b) => o.get(b) - o.get(a) || (a.id < b.id ? -1 : 1), B = A.filter(isBatter).sort(srt), st = [];
      for (const s of BAT_POS) { const c = B.find(p => st.indexOf(p) < 0 && p.pos === s); if (c) st.push(c); }
      const L = st.concat(B.filter(p => st.indexOf(p) < 0), A.filter(p => p.pos === 'SP').sort(srt), A.filter(p => p.pos === 'RP').sort(srt));
      L.pow = L.length ? L.reduce((a, p) => a + S.ovrAt(p.r, simPos(p.pos)), 0) / L.length : 45; const cl = L.find(p => p.pos === 'RP'); L.cl = cl && cl.id; FUT_C.set(ck, { s: lg.season, Z, il: Z.map(p => !!p.il), L }); return L;
    }
    const k = `${lg.seed}|${lg.season}|${tid}`; let T = FUT_C.get(k); if (T) return T;
    const R = makeRng(hash('fut|' + k)), base = MB.fut.base + R() * 4 - 2;
    T = FUT_POS.map((pos, i) => { const p = genPlayer(R, `F:${tid}:${i}`, pos, base, { star: R.chance(0.05) }); p.age = 19 + hash(p.id + k) % 7; p.fut = true; if (pos === 'RP' && i === FUT_POS.length - 1) p.closer = true; return p; });
    T.pow = T.reduce((a, p) => a + S.ovrAt(p.r, simPos(p.pos)), 0) / T.length;
    if (FUT_C.size > 30) FUT_C.delete(FUT_C.keys().next().value);
    FUT_C.set(k, T); return T;
  }
  // 퓨처스 한 팀 (경기용): 우리 2군 카드를 먼저 쓰고 빈자리는 생성 선수
  function futSide(lg, tid, d) {
    const F = lg.cur.fut, gen = futRoster(lg, tid), mine = tid === lg.my ? farmOf(lg).map(id => moP(lg, lg.cards[id] || lg.players[id])).filter(Boolean) : [];
    const field = {}, used = new Set();
    const mb = mine.filter(isBatter), mp = mine.filter(p => isPitcher(p) && p.role !== 'TW');
    for (const slot of BAT_POS) { const c = mb.find(p => !used.has(p.id) && p.pos === slot); if (c) { field[slot] = c; used.add(c.id); } }
    for (const p of mb) if (!used.has(p.id)) { const slot = ['DH'].concat(BAT_POS).find(s => !field[s]); if (slot) { field[slot] = p; used.add(p.id); } }   // 같은 포지션이 둘이면 지명타자 → 빈 수비 자리
    const gb = gen.filter(isBatter);
    for (const slot of BAT_POS) if (!field[slot]) { const c = gb.find(p => !used.has(p.id) && (p.pos === slot || slot === 'DH')) || gb.find(p => !used.has(p.id)) || gb[0] || mb[0]; field[slot] = c; used.add(c.id); }   // 남는 타자가 없으면 한 명이 두 자리를 맡는다 (멈춤 방지)
    const off = p => { const b = bRates(p); return b.bb * 1.4 + (1 - b.k) * b.babip * 1.1 + b.hr * 2.5; };
    const ranked = BAT_POS.map(s => ({ p: field[s], slot: s })).sort((a, b) => off(b.p) - off(a.p));
    const order = [1, 3, 0, 2, 4, 5, 6, 7, 8].map(i => ({ p: slotPlayer(ranked[i].p, ranked[i].slot), slot: ranked[i].slot }));
    const sps = mine.filter(p => p.pos === 'SP' || p.role === 'TW').concat(gen.filter(p => p.pos === 'SP')).slice(0, 5);
    const rot = F.rot[tid] || 0; F.rot[tid] = rot + 1;
    const sp = slotPlayer(sps[rot % sps.length], 'SP');
    const rps = mp.filter(p => p.pos !== 'SP').concat(gen.filter(p => p.pos === 'RP')), cl = rps.find(isCloser) || rps[0];
    const rest = rps.filter(p => p !== cl);
    const can = p => !(F.use[p.id] >= d - 1);   // 이틀 연속 등판은 안 한다
    return { tid, order, sp, pen: { CL: cl, SU: rest.slice(0, 2), MR: rest.slice(2).concat(mp.filter(p => p.pos === 'SP' && sps.indexOf(p) < 0)), LR: [] }, can, bench: gb.filter(p => !used.has(p.id)).slice(0, 4) };
  }
  // 정규시즌 하루마다: 우리 2군 경기는 돌리고, 다른 2군끼리는 능력 차로 결과만
  function futDay(lg, d) {
    if (!farmOn(lg)) return;
    const cur = lg.cur, F = cur.fut || (cur.fut = { stand: {}, stats: {}, rot: {}, use: {}, last: -1, my: [] });
    if (d <= F.last) return; F.last = d;
    for (const t of lg.teams) if (!F.stand[t.id]) F.stand[t.id] = { w: 0, l: 0, t: 0, rs: 0, ra: 0 };
    const R = rngFor(cur.sseed, 'futq|' + d), keep = new Set(farmOf(lg));
    for (const [a, h] of cur.sched[d] || []) {
      if (a === lg.my || h === lg.my) {
        const box = playGame(`F${cur.season}-D${d + 1}-${a}-${h}`, cur.sseed, futSide(lg, a, d), futSide(lg, h, d));
        addStand(F.stand, box); if (box.mp) F.mp = [d, box.id, box.mp]; else if (F.mp) delete F.mp;   // 인생모드: 퓨처스 경기의 내 타석 (핫/콜드존 기록용)
        for (const t in box.p) for (const row of box.p[t]) F.use[row[0]] = d;
        const mb = { b: { [lg.my]: (box.b[lg.my] || []).filter(r => keep.has(r[0])) }, p: { [lg.my]: (box.p[lg.my] || []).filter(r => keep.has(r[0])) } };
        addBox(F.stats, mb); futNews(lg, mb, d); moBox(lg, box, true);
        const me = box.a === lg.my ? 0 : 1; const mr = mb.p[lg.my].find(r => r[0] === 'ME'); F.my.push([d, me ? box.a : box.h, box.sc[me], box.sc[1 - me]].concat(mr ? [mr[4]] : []));   // [4] 내 실점 (인생모드 진행 요약) if (F.my.length > 10) F.my.shift();
      } else {
        const pa = clamp(0.5 + (futRoster(lg, a).pow - futRoster(lg, h).pow) * 0.03 - 0.02, 0.2, 0.8), lo = Math.floor(R() * 6), hi = lo + 1 + Math.floor(R() * 5), aw = R() < pa;
        addStand(F.stand, { a, h, sc: aw ? [hi, lo] : [lo, hi], win: aw ? a : h });
      }
    }
  }
  function futNews(lg, mb, d) {
    const N = lg.cur.news || (lg.cur.news = []), pre = `[${lg.club.name} 2군] `, nm = id => (lg.cards[id] || lg.players[id] || {}).name || id;
    for (const r of mb.b[lg.my]) if (r[7] >= 2 || r[4] >= 3) N.push({ d, k: 'fut', txt: `${pre}퓨처스 ${nm(r[0])} ${r[7] >= 2 ? `${r[7]}홈런` : `${r[3]}타수 ${r[4]}안타`}${r[11] ? ` ${r[11]}타점` : ''}`, t: lg.my, pid: r[0] });
    for (const r of mb.p[lg.my]) if (r[9] && r[1] >= 18 && r[10] <= 1) N.push({ d, k: 'fut', txt: `${pre}퓨처스 ${nm(r[0])} ${Math.floor(r[1] / 3)}이닝 ${r[10]}자책 ${r[6]}K 호투`, t: lg.my, pid: r[0] });
  }
  const futStandings = lg => lg.cur.fut ? standList(lg.cur.fut.stand, lg.teams) : null;
  // ================================================================
  // 시즌 리포트 (포스트시즌까지 끝났을 때): 성적 · 팀 MVP · 퓨처스 · 다음 시즌 전망 (성장·전성기·노쇠·은퇴 예상)
  // ================================================================
  function seasonReport(lg) {
    const cur = lg.cur, h = lg.hist[lg.hist.length - 1];
    if (cur.phase !== 'done' || !h || h.year !== cur.year) return null;
    const st = leagueStandings(lg).find(s => s.id === lg.my), sum = leagueSummary(lg, false), my = id => { const s = cur.stats[id]; return s && s.t === lg.my; };
    const war = {}; for (const e of sum.stats.bat.concat(sum.stats.pit)) if (e.me) war[e.n] = (war[e.n] || 0) + e.war;
    const ids = Object.keys(cur.stats).filter(my), P = id => lgPlayer(lg, id);
    const row = id => { const p = P(id); return p ? { id, name: p.name, pos: p.pos, war: Math.round((war[p.name] || 0) * 10) / 10, b: cur.stats[id].b, p: cur.stats[id].p } : null; };
    const all = ids.map(row).filter(Boolean).sort((a, b) => b.war - a.war);
    const bat = all.filter(x => x.b.PA >= 300).sort((a, b) => S.OPS(b.b) - S.OPS(a.b))[0] || null, pit = all.filter(x => x.p.outs >= 150).sort((a, b) => b.war - a.war)[0] || null;
    const P0 = cur.post, myRound = P0 ? P0.rounds.filter(r => r.hi === lg.my || r.lo === lg.my).pop() : null;
    const post = cur.champion === lg.my ? '한국시리즈 우승' : myRound ? `${myRound.name} 탈락` : '가을야구 실패';
    const fs = futStandings(lg), fr = fs && fs.find(s => s.id === lg.my);
    const farm = cur.fut ? Object.keys(cur.fut.stats).map(id => ({ id, name: (P(id) || {}).name || id, b: cur.fut.stats[id].b, p: cur.fut.stats[id].p })) : [];
    // 다음 시즌 전망: 내 카드 나이 +1 기준
    const look = [];
    for (const id in lg.cards) {
      const p = lg.cards[id]; if (p.filler || p.pa == null) continue;
      const a = p.age + 1, prime = dispOvr(p.baseR, p.pos), st0 = agStartOf(p), growing = a < st0 && Object.keys(p.baseR).some(k => p.r[k] < p.baseR[k] - 0.05);
      const hold = !growing && a < st0;   // 70차: 다 컸고 아직 노화 전
      const risk = a >= MB.age.retire || (a >= MB.age.dropAge && p.ovr <= prime - MB.age.drop + 4);
      look.push({ id, name: p.name, pos: p.pos, age: a, ovr: p.ovr, prime, pa: p.pa, farm: inFarm(lg, id), k: risk ? 'risk' : growing ? 'grow' : hold ? 'hold' : 'down' });
    }
    return { year: cur.year, w: st.w, l: st.l, t: st.t, rank: st.rank, rs: st.rs, ra: st.ra, post, goal: cur.goal, mgr: lg.mgr && lg.mgr.log[lg.mgr.log.length - 1], mvp: all[0] || null, bat, pit, fut: fr ? { rank: fr.rank, w: fr.w, l: fr.l, t: fr.t } : null, farm, look };
  }
  // 다음 시즌으로: 나이 먹기 전·후 OVR을 비교해 오프시즌 변화(성장·노쇠·은퇴)를 남긴다
  function leagueOffseason(lg, vault) {
    const before = {}; for (const id in lg.cards) { const p = lg.cards[id]; if (!p.filler) before[id] = p.ovr || dispOvr(p.r, p.pos); }
    if (!nextLeagueSeason(lg)) return null;
    const gone = ageCards(lg, vault), out = new Set(gone.map(g => g.id)), ch = [];
    for (const id in before) { const p = lg.cards[id]; if (!p || out.has(id)) continue; ch.push({ id, name: p.name, pos: p.pos, age: p.age, from: before[id], to: p.ovr, d: p.ovr - before[id], farm: inFarm(lg, id) }); }
    ch.sort((a, b) => b.d - a.d);
    return (lg.cur.off = { year: lg.year - 1, gone, ch });
  }
  const CLUB_B = ['G', 'PA', 'AB', 'H', 'D', 'T', 'HR', 'BB', 'K', 'R', 'RBI', 'SB'], CLUB_P = ['G', 'GS', 'outs', 'H', 'ER', 'BB', 'K', 'HR', 'W', 'L', 'SV', 'HLD'];
  // 예전 리그: 카드 시즌 기록(cardRec)으로 구단 기록실을 채운다 (생성 선수 기록은 남아 있지 않다)
  function clubInit(lg) {
    if (lg.clubRec) return lg.clubRec;
    const C = lg.clubRec = { car: {}, best: [] };
    for (const id in lg.cardRec || {}) {
      const R = lg.cardRec[id];
      for (const s of R.seasons) {
        if (lg.cur && s.year >= lg.cur.year) continue;
        const e = C.car[id] || (C.car[id] = { name: R.name, pos: R.pos, from: s.year, b: {}, p: {} }); e.to = s.year;
        for (const k of CLUB_B) e.b[k] = (e.b[k] || 0) + ((s.b || {})[k] || 0);
        for (const k of CLUB_P) e.p[k] = (e.p[k] || 0) + ((s.p || {})[k] || 0);
        C.best.push({ id, name: R.name, year: s.year, b: s.b || {}, p: s.p || {} });
      }
    }
    return C;
  }
  function clubAdd(lg) {   // 정규시즌 끝날 때 한 번
    const C = clubInit(lg), cur = lg.cur;
    for (const id in cur.stats) {
      const s = cur.stats[id]; if (s.t !== lg.my) continue;
      const p = lgPlayer(lg, id), e = C.car[id] || (C.car[id] = { name: p ? p.name : id, pos: p ? p.pos : '', from: cur.year, b: {}, p: {} });
      e.to = cur.year; e.name = p ? p.name : e.name;
      for (const k of CLUB_B) e.b[k] = (e.b[k] || 0) + (s.b[k] || 0);
      for (const k of CLUB_P) e.p[k] = (e.p[k] || 0) + (s.p[k] || 0);
      C.best.push({ id, name: e.name, year: cur.year, b: s.b, p: s.p });
    }
    // 한 시즌 기록은 부문별 상위만 남겨 크기를 줄인다
    const keep = new Set(), top = (f, n) => C.best.slice().sort((a, b) => f(b) - f(a)).slice(0, n).forEach(x => keep.add(x));
    top(x => x.b.HR || 0, 5); top(x => x.b.H || 0, 5); top(x => x.b.RBI || 0, 5); top(x => x.b.SB || 0, 5); top(x => x.p.W || 0, 5); top(x => x.p.K || 0, 5); top(x => x.p.SV || 0, 5);
    top(x => x.b.PA >= 446 ? S.AVG(x.b) : 0, 5); top(x => x.p.outs >= 432 ? -S.ERA(x.p) + 100 : 0, 5);
    C.best = C.best.filter(x => keep.has(x));
  }
  const MILE = { HR: [100, 200, 300, 400, 500], H: [500, 1000, 1500, 2000, 2500, 3000], RBI: [500, 1000, 1500], SB: [100, 200, 300], W: [50, 100, 150, 200], SV: [100, 200, 300, 400], K: [500, 1000, 1500, 2000] };
  const MILE_KO = { HR: '홈런', H: '안타', RBI: '타점', SB: '도루', W: '승', SV: '세이브', K: '탈삼진' };
  // 경기 한 번 뒤 (addNews 안): 이 경기로 구단 통산 고비를 넘었으면
  function clubMilestones(lg, box, add) {
    const C = clubInit(lg), cur = lg.cur, my = lg.my;
    const rows = [].concat((box.b[my] || []).map(r => ({ id: r[0], g: { HR: r[7], H: r[4], RBI: r[11], SB: r[12] }, b: true })), (box.p[my] || []).map(r => ({ id: r[0], g: { W: r[8] === 'W' ? 1 : 0, SV: r[8] === 'S' ? 1 : 0, K: r[6] }, b: false })));
    for (const x of rows) {
      const s = cur.stats[x.id], e = C && C.car[x.id]; if (!s) continue;
      for (const k in x.g) {
        if (!x.g[k]) continue;
        const now = (x.b ? s.b[k] : s.p[k]) + (e ? (x.b ? e.b[k] : e.p[k]) || 0 : 0), before = now - x.g[k];
        const m = MILE[k].find(v => before < v && now >= v);
        if (m) { const p = lgPlayer(lg, x.id); add('mile', `[${(lg.teams.find(t => t.id === my) || {}).name}] ${p ? p.name : x.id} 구단 통산 ${m}${MILE_KO[k]} 달성!`, my, { pid: x.id }); }
      }
    }
  }
  // ================================================================
  // 감독 커리어: 시즌마다 구단주 목표 → 결과로 신뢰도. 20시즌이면 감독 은퇴 (결산 뒤 리그 마무리)
  // ================================================================
  MB.mgr = { seasons: 20, trust0: 60 };
  const GOALS = { champ: { name: '한국시리즈 우승', rank: 0 }, ks: { name: '한국시리즈 진출', rank: 0 }, ps: { name: '가을야구 진출', rank: 5 }, half: { name: '5할 승률', rank: 0 } };
  // 예전 리그: 지난 시즌들로 감독 기록을 채운다 (목표는 가을야구 진출로 친다)
  function mgrInit(lg) {
    if (lg.mgr) return lg.mgr;
    const Mg = lg.mgr = { trust: MB.mgr.trust0, log: [] };
    for (const h of lg.hist) {
      const st = h.stand.find(s => s.id === lg.my), champ = h.champion === lg.my, ok = h.myRank <= 5, d = ok ? (champ ? 18 : 10) : -12 - (h.myRank >= 8 ? 6 : 0);
      Mg.trust = clamp(Mg.trust + d, 0, 100); Mg.log.push({ year: h.year, goal: 'ps', ok, rank: h.myRank, champ, w: st ? st.w : 0, l: st ? st.l : 0, d });
    }
    return Mg;
  }
  function mgrGoal(lg) {   // 새 시즌 목표: 지난 시즌 성적에 따라
    const M = mgrInit(lg), h = lg.hist[lg.hist.length - 1];
    const k = !h ? 'ps' : h.champion === lg.my ? 'champ' : h.myRank <= 2 ? 'ks' : h.myRank <= 6 ? 'ps' : 'half';
    lg.cur.goal = k; return k;
  }
  function mgrEval(lg) {   // 시즌 끝 (포스트시즌까지): 목표 달성 여부 → 신뢰도
    const M = mgrInit(lg), cur = lg.cur, k = cur.goal || 'ps', h = lg.hist[lg.hist.length - 1];
    if (M.log.length && M.log[M.log.length - 1].year === cur.year) return M.log[M.log.length - 1];   // 이미 평가한 시즌
    const st = h && h.stand.find(s => s.id === lg.my), rank = h ? h.myRank : 10, P = cur.post;
    const inKS = !!(P && P.rounds[3] && (P.rounds[3].hi === lg.my || P.rounds[3].lo === lg.my)), champ = cur.champion === lg.my;
    const ok = k === 'champ' ? champ : k === 'ks' ? inKS : k === 'ps' ? rank <= 5 : k === 'low' ? rank <= 8 : st ? st.w >= st.l : false;
    const d = ok ? (champ ? 18 : 10) : -12 - (rank >= 8 ? 6 : 0);
    M.trust = clamp(M.trust + d, 0, 100);
    M.log.push({ year: cur.year, goal: k, ok, rank, champ, w: st ? st.w : 0, l: st ? st.l : 0, d });
    return { ok, d };
  }
  const mgrDone = lg => lg.mgr && lg.mgr.log.length >= MB.mgr.seasons;
  function nextLeagueSeason(lg) {
    if (lg.cur.phase !== 'done') return false;
    const aiGone = aiSeason(lg);   // 컴퓨터 구단 나이·은퇴·신인
    lg.season++; lg.year++;
    startLeagueSeason(lg); mgrGoal(lg);
    const N = lg.cur.news = [], tn = t => (lg.teams.find(x => x.id === t) || {}).name;
    for (const g of aiGone) if (g.ovr >= 72 || g.own) N.push({ d: -1, k: 'retire', txt: `[${tn(g.t)}] ${g.name} ${g.age + 1}세로 은퇴 (OVR ${g.ovr})${g.rookie ? ` — 신인 ${g.rookie} 합류` : ""}`, t: g.t });   // 이름난 선수 은퇴만 소식으로
    return true;
  }

  // ================================================================
  // 시즌 정리: 원작 커리어 모드의 리그 화면(순위표·기록실·구단 기록·시상)과 같은 모양
  // ================================================================
  // o: { stats, stand(standList 결과), games(팀당 정규시즌 경기 수), played(지금까지 치른 경기), year, seed, playerOf(id), mine(Set), final }
  const ageOf = (p, id) => p.age || 21 + hash(id) % 15;   // 보관함 카드는 전성기 나이, 나머지는 고정된 가상 나이
  function seasonSummary(o) {
    const IN = S._internal, BAL = S.BAL;
    let H = 0, BB = 0, AB = 0, PA = 0, TB = 0, ER = 0, outs = 0, pHR = 0, pBB = 0, pK = 0;
    for (const id in o.stats) { const b = o.stats[id].b, p = o.stats[id].p; H += b.H; BB += b.BB; AB += b.AB; PA += b.PA; TB += b.H + b.D + 2 * b.T + 3 * b.HR; ER += p.ER; outs += p.outs; pHR += p.HR; pBB += p.BB; pK += p.K; }
    const lgOPS = PA ? (H + BB) / PA + TB / Math.max(1, AB) : 0.775, lgERA = outs ? ER * 27 / outs : 4.18;
    const lgIP = outs / 3 || 1, cFIP = lgERA - (13 * pHR + 3 * pBB - 2 * pK) / lgIP;
    const R = makeRng(hash('sum|' + o.seed));
    const entries = [];
    for (const id of Object.keys(o.stats).sort()) {
      const s = o.stats[id], pl = o.playerOf(id); if (!pl) continue;
      const hasB = s.b.PA > 0, hasP = s.p.outs > 0;
      let pos = pl.pos;
      if (hasB && s.pg) { let mg = -1; for (const k in s.pg) if (s.pg[k] > mg) { mg = s.pg[k]; pos = k; } }
      else if (hasP) pos = s.p.GS * 2 >= s.p.G ? 'SP' : 'RP';
      const sp = simPos(pos);
      let war = 0, def = null;
      if (hasB) { war += IN.batWAR(s.b, pl.r, sp, lgOPS); if (sp !== 'DH') def = IN.defLine(pl.r, sp, (s.pg && s.pg[pos]) || s.b.G, R); }
      if (hasP) war += IN.pitWAR(s.p, lgERA);
      entries.push({ id, name: pl.name, team: s.t, pos, age: ageOf(pl, id), foreign: !!pl.foreign, me: !!(o.mine && o.mine.has(id)), bat: hasB ? s.b : null, pit: hasP ? s.p : null, war, def, ovr: S.ovrAt(pl.r, simPos(pos === 'TW' ? 'DH' : pos)) });
    }
    // 기록실 행 (원작 statRows와 같은 칸)
    const bat = [], pit = [];
    for (const e of entries) {
      const base = { n: e.name, t: e.team, pos: e.pos, age: e.age, war: Math.round(e.war * 10) / 10, ovr: e.ovr };
      if (e.me) base.me = 1; if (e.foreign) base.f = 1;
      if (e.bat) { const b = e.bat; bat.push(Object.assign({}, base, { G: b.G, PA: b.PA, AB: b.AB, H: b.H, D: b.D, T: b.T, HR: b.HR, BB: b.BB, K: b.K, SB: b.SB || 0, R: b.R, RBI: b.RBI }, e.def ? { CH: e.def.CH, E: e.def.E, DEF: e.def.DEF } : {})); }
      if (e.pit) { const p = e.pit; pit.push(Object.assign({}, base, { G: p.G, GS: p.GS, outs: p.outs, BF: p.BF, H: p.H, HR: p.HR, BB: p.BB, K: p.K, ER: p.ER, W: p.W, L: p.L, SV: p.SV, HLD: p.HLD, CG: p.CG || 0, SHO: p.SHO || 0 })); }
    }
    const played = Math.max(1, o.played || o.games);
    const standings = o.stand.map(s => ({ id: s.id, name: s.name, rank: s.rank, wins: s.w, losses: s.l, ties: s.t, pct: s.pct }));
    const out = { year: o.year, standings, stats: { year: o.year, games: played, cFIP: Math.round(cFIP * 100) / 100, bat, pit }, awards: null };
    if (!o.final) return out;
    // 시상 (원작 awards와 같은 기준: 규정 타석 3.1×경기, 규정 이닝 1×경기)
    const rankOf = id => (o.stand.find(s => s.id === id) || { rank: 9 }).rank;
    const best = (arr, f) => { let b = null, bv = -1e9; for (const x of arr) { const v = f(x); if (v > bv) { bv = v; b = x; } } return b; };
    const bats = entries.filter(e => e.bat), pits = entries.filter(e => e.pit);
    const qB = bats.filter(e => e.bat.PA >= 3.1 * played), qP = pits.filter(e => e.pit.outs >= 3 * played);
    const titles = {
      '타격왕': best(qB, e => S.AVG(e.bat)), '안타왕': best(bats, e => e.bat.H), '홈런왕': best(bats, e => e.bat.HR), '타점왕': best(bats, e => e.bat.RBI),
      '다승왕': best(pits, e => e.pit.W), '평균자책점왕': best(qP, e => -S.ERA(e.pit)), '세이브왕': best(pits, e => e.pit.SV || 0),
      '탈삼진왕': best(pits, e => e.pit.K || 0), '도루왕': best(bats, e => e.bat.SB || 0),
    };
    const titleCount = {};
    for (const k in titles) if (titles[k]) titleCount[titles[k].id] = (titleCount[titles[k].id] || 0) + 1;
    const ggS = e => e.war + (e.def ? e.def.DEF * 0.25 : 0);
    const gg = {};
    for (const pos of ['C', '1B', '2B', '3B', 'SS', 'DH']) gg[pos] = [best(bats.filter(e => simPos(e.pos) === pos), ggS)];
    gg.OF = bats.filter(e => simPos(e.pos) === 'OF').sort((a, b) => ggS(b) - ggS(a)).slice(0, 3);
    gg.P = [best(pits, e => e.war)];
    const V = BAL.mvpVote;
    const mvp = best(entries, e => { const rk = rankOf(e.team); return e.war / BAL.warScale + (titleCount[e.id] || 0) * V.title + (rk === 1 ? V.top1 : rk <= 3 ? V.top3 : 0) + R.gauss() * V.noise; });
    const poy = best(qP.length ? qP.concat(pits.filter(e => (e.pit.SV || 0) >= 30 * played / 144)) : pits, e => e.war + ['다승왕', '평균자책점왕', '탈삼진왕', '세이브왕'].filter(k => titles[k] === e).length * 0.6);
    // 저장용으로 가볍게 (수상자 기록만)
    const slim = e => e ? { id: e.id, name: e.name, team: e.team, pos: e.pos, me: e.me || undefined, war: Math.round(e.war * 10) / 10, bat: e.bat, pit: e.pit, def: e.def } : null;
    // 180차 (사용자 요청): 신인왕 — 인생모드 리그에서만 (o.rook: 신인왕 자격). 100타석 또는 30이닝 이상 중 WAR이 가장 높은 선수
    const roy = o.rook ? best(entries.filter(e => o.rook(e.id) && ((e.bat && e.bat.PA >= 100) || (e.pit && e.pit.outs >= 90))), e => e.war) : null;
    out.awards = { mvp: slim(mvp), roy: slim(roy), poy: slim(poy), titles: Object.fromEntries(Object.entries(titles).map(([k, e]) => [k, slim(e)])), gg: Object.fromEntries(Object.entries(gg).map(([k, l]) => [k, l.map(slim)])) };
    return out;
  }
  function leagueSummary(lg, final) {
    const cur = lg.cur, stand = leagueStandings(lg), me = stand.find(s => s.id === lg.my);
    const mine = new Set(myPool(lg).map(p => p.id).concat(Object.keys(lg.cards), Object.keys(lg.gone || {}), Object.keys(lg.players).filter(id => id.indexOf(lg.my + ':') === 0)));
    return seasonSummary({ stats: cur.stats, stand, games: MB.league.games, played: me.w + me.l + me.t, year: cur.year, seed: lg.seed + ':' + cur.season, playerOf: id => lgPlayer(lg, id), mine, final, rook: lg.life ? id => { if ((lg.rkUsed && lg.rkUsed[id]) || (lg.hist || []).some(h => h.year !== cur.year && h.awards && h.awards.roy && h.awards.roy.id === id)) return false;   /* 신인왕은 평생 한 번 */ const p = lg.players[id], y = id === 'ME' ? lg.rkMe : p && !p.foreign && p.rookie; return !!y && (lg.rkUsed ? cur.year - y >= 0 && cur.year - y < 5 : y === cur.year); } : null });
  }

  // ================================================================
  // 온라인모드 — 실제 유저 구단 (2026-12-05 사용자 결정)
  //   온라인 시즌 = 하루 (한국 시간 자정에 바뀐다: 점수·순위 초기화, 그날 뛰었으면 내 선수는 한 살 먹는다)
  //   '갱신' 한 번 = 점수 비슷한 유저 구단 하나와 3경기 시리즈 → 결과로 점수가 오르내린다
  //   하루 무료 5번 (2026-12-07 결정: 3 → 5). 코인으로 더 하기는 없음 (2026-12-06)
  //   상대는 그 유저가 마지막으로 올린 라인업 사진(snap)으로 뛴다 — 접속하지 않아도 되고, 바뀌는 건 내 점수뿐
  //   서버에 상대가 없으면 '연습 상대(AI)' — 컴퓨터 구단 로스터
  // ================================================================
  Object.assign(MB.online, { free: 5, cost: 3, coin0: 6, coinW: 2, coinL: 1, pts0: 1000, win: 20, sweep: 10, lose: -10, swept: -10, diffK: 25, diffMax: 10, games: 3, recent: 5 });
  // 랭킹전 시즌: 5일 (2026-12-05 결정). 2026-12-05부터 5일씩 끊는다 — 시즌 이름 = 시작 날짜. 무료 갱신은 날마다 다시 5번
  // 2026-12-06 결정: 정식 시즌은 2026-12-07(출시일)부터 5일씩, 이름은 "시작한 달-그 달의 몇 번째 시즌" (12-1, 12-2 … 1-1). 그 전은 프리시즌 (예전 기준 12-05~12-06)
  Object.assign(MB.online, { seasonDays: 5, epoch: '2027-01-01', epoch0: '2026-12-05', actMax: 5, restMs: 864e5 });   // actMax: 하루 새 카드 투입 · restMs: 은퇴 뒤 쉬는 시간 (2026-12-06 결정)
    // 2026-12-07 결정(다시): 출시(12/7) 뒤 12/15까지는 프리시즌 하나로 묶고, 정식 시즌은 12/16부터 (12월: 12/16~20, 21~25, 26~31). 서버는 supabase-online4.sql로 긴 프리시즌 점수도 받는다
    // 2026-12-15 결정(다시): 12월 한 달(12/5~12/31)을 프리시즌 하나로, 정식 시즌은 2027-01-01부터 (1-1 시즌). 서버는 supabase-online10.sql로 한 달 치 프리시즌 점수를 받는다
  function onDayKey(t) { return new Date((t == null ? Date.now() : t) + 9 * 3600e3).toISOString().slice(0, 10); }   // 한국 시간 날짜 'YYYY-MM-DD'
  const dayAdd = (key, n) => new Date(Date.parse(key + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  // 2026-12-06 결정: 시즌은 매달 1일에 시작해서 5일씩. 달 끝에 하루 남으면 마지막 시즌을 6일로, 하루 모자라면 4일 시즌 (31일 달: 5·5·5·5·5·6, 29일 달: 5·5·5·5·5·4).
  //   정식 시작 달(2026-12)만 12/16부터 (5·5·6). 28일 달(2월)은 마지막 3일 시즌 (사용자 확정)
  const monthEnd = d => dayAdd(dayAdd(d.slice(0, 7) + '-01', 32).slice(0, 7) + '-01', -1);
  function onMonthSeasons(day) {   // 그 날이 속한 달의 시즌 시작일 목록
    const N = MB.online.seasonDays, E = MB.online.epoch, m1 = day.slice(0, 7) + '-01', st = E.slice(0, 7) === day.slice(0, 7) ? E : m1, end = monthEnd(day);
    const n = Math.round((Date.parse(end + 'T00:00:00Z') - Date.parse(st + 'T00:00:00Z')) / 864e5) + 1, full = Math.floor(n / N), r = n % N;
    const out = []; for (let k = 0; k < full; k++) out.push(dayAdd(st, k * N));
    if (r >= 2 || !full) out.push(dayAdd(st, full * N));   // 하루만 남으면 마지막 시즌에 붙인다
    return out;
  }
  function onSeasonKey(day) {
    const E = MB.online.epoch;
    if (day < E) return MB.online.epoch0;   // 정식 시즌 전은 프리시즌 하나 (12/5~12/31)
    let s = null; for (const q of onMonthSeasons(day)) if (q <= day) s = q; return s;
  }
  const onSeasonLast = s => {   // 시즌 마지막 날
    const E = MB.online.epoch;
    if (s < E) return dayAdd(E, -1);
    const ss = onMonthSeasons(s), i = ss.indexOf(s); return i >= 0 && i < ss.length - 1 ? dayAdd(ss[i + 1], -1) : monthEnd(s);
  };
  const onSeasonLen = s => Math.round((Date.parse(onSeasonLast(s) + 'T00:00:00Z') - Date.parse(s + 'T00:00:00Z')) / 864e5) + 1;
  const onSeasonPrev = s => onSeasonKey(dayAdd(s, -1));
  // 시즌 이름: "12-1" = 그 달의 첫 시즌. 정식 시작 전은 '프리시즌'
  function onSeasonName(s) {
    if (!s || s < MB.online.epoch) return '프리시즌';
    return `${+s.slice(5, 7)}-${onMonthSeasons(s).indexOf(s) + 1}`;
  }
  function onInit(lg, day) {
    const O = lg.on || (lg.on = { coins: MB.online.coin0, hist: [], recent: [] });
    Object.assign(O, { season: onSeasonKey(day), day, pts: MB.online.pts0, used: 0, paid: 0, sw: 0, sl: 0, sd: 0, gw: 0, gl: 0, gt: 0, log: [], ser: null, last: null, dirty: true });
    return O;
  }
  // 날이 바뀌면 무료 갱신 5번이 다시 생기고, 시즌(5일)이 바뀌면 새 시즌: 경기를 했으면 정리(카드 기록·나이 먹기·은퇴). 시리즈 도중이면 끝난 뒤에
  function onRoll(lg, vault, key) {
    const O = lg.on; if (!O) { onInit(lg, key); lg.on.noAge = 1; lg.on.noAge2 = 1; return null; }
    onNoAge(lg, vault);   // 2026-12-15: 예전 카드 나이 없애기 (한 번)
    if (O.ser) return null;
    if (O.season === onSeasonKey(key)) {
      if ((O.day || O.season) === key) return null;
      O.day = key; O.used = 0; O.paid = 0;   // 같은 시즌의 새 날
      return { daily: true };
    }
    const cur = lg.cur, played = O.sw + O.sl + O.sd > 0, old = O.season;
    let gone = [];
    if (played) {
      O.hist.push({ season: old, days: onSeasonLen(old), pts: O.pts, sw: O.sw, sl: O.sl, sd: O.sd, gw: O.gw, gl: O.gl, gt: O.gt, rank: O.rank || null,
        log: O.log.map(e => ({ name: e.name, emblem: e.emblem, bot: e.bot, ovr: e.ovr, w: e.w, l: e.l, t: e.t, d: e.d, pts: e.pts, gs: (e.gs || []).map(g => ({ r: g.r, my: g.my, op: g.op, h: g.h })) })) });   // 그날 시리즈·경기 기록도 남긴다
      if (O.hist.length > 60) O.hist.splice(0, O.hist.length - 60);
      for (const id in lg.cards) {
        const s = cur.stats[id]; if (!s) continue;
        const c = lg.cards[id], rec = lg.cardRec[id] || (lg.cardRec[id] = { name: c.name, pos: c.pos, seasons: [] });
        rec.seasons.push({ season: cur.season, year: cur.year, b: s.b, p: s.p, titles: [], champ: false, on: old });
      }
      lg.season++; lg.year++;   // 2026-12-06: 나이는 시리즈마다 먹으니 여기선 안 먹는다 (원래 구단 선수·연습 상대도 그대로)
      startLeagueSeason(lg);
    }
    gone = onRetire(lg, vault);
    onAgeReset(lg, vault);   // 시즌이 바뀌면 나이는 모두 처음으로
    onInit(lg, key); O.rank = null;
    return { played, old, gone };
  }
  const r1 = r => { const o = {}; for (const k in r) o[k] = Math.round(r[k] * 10) / 10; return o; };
  const snapP = p => ({ n: p.name, pos: p.pos, role: p.role, r: r1(p.r), b: p.bats || 'R', t: p.throws || 'R', num: p.num, cl: p.closer ? 1 : undefined, age: p.age });
  function snapOvr(L, P) {
    const v = [];
    for (const b of L.bat) if (P[b.id]) v.push(dispOvr(P[b.id].r, b.slot));
    for (const id of L.sp) if (P[id]) v.push(dispOvr(P[id].r, 'SP'));
    if (P[L.CL]) v.push(dispOvr(P[L.CL].r, 'RP'));
    return v.length ? Math.round(v.reduce((a, x) => a + x, 0) / v.length) : 0;
  }
  function snapOf(club, L, get) {
    const P = {};
    for (const id of [].concat(L.bat.map(b => b.id), L.sp, [L.CL, L.CL2], L.SU, L.MR, L.LR, L.BN)) { const p = id && get(id); if (p && !P[id]) P[id] = snapP(p); }
    return { v: 1, club, lu: L, P, ovr: snapOvr(L, P) };
  }
  // 내 구단 라인업 사진 (서버에 올려 다른 유저의 상대가 된다)
  function onSnap(lg) {
    if (!lg.regLu) fillEmpty(lg);
    const lu = lg.regLu || lg.lineup, f = a => (a || []).filter(Boolean);   // 온라인: 등록한 라인업
    const L = { bat: lu.bat.map(b => ({ id: b.id, slot: b.slot })), sp: f(lu.sp).slice(0, 5), CL: lu.CL || null, CL2: lu.CL2 || null, SU: f(lu.SU), MR: f(lu.MR), LR: f(lu.LR).slice(0, 4), BN: f(lu.BN).slice(0, 5) };
    return snapOf({ name: lg.club.name, emblem: lg.club.emblem, color: lg.club.color, uni: lg.club.uni || null, region: lg.club.region, park: lg.club.park }, L, id => lgPlayer(lg, id));
  }
  // 연습 상대 (AI): 서버에 맞는 유저 구단이 없을 때. 이 리그의 컴퓨터 구단 로스터로
  function onBot(lg, salt) {   // 내 팀 OVR에 가까운 컴퓨터 구단 셋 중 하나
    const R = makeRng(hash(`bot|${lg.seed}|${lg.on.season}|${salt}`)), my = onSnap(lg).ovr, nm = R.pick(USER_CLUBS);
    const cand = lg.teams.filter(x => x.id !== lg.my).map(t => {
      const pool = t.roster.map(id => lg.players[id]).filter(Boolean), lu = autoLineup(pool), inB = new Set(lu.bat.map(b => b.id));
      const L = { bat: lu.bat, sp: lu.sp.slice(0, 5), CL: lu.CL, CL2: null, SU: lu.SU, MR: lu.MR.slice(0, 3), LR: lu.LR.slice(0, 4), BN: pool.filter(p => isBatter(p) && !inB.has(p.id)).slice(0, 5).map(p => p.id) };
      return { t, snap: snapOf({ name: nm[0] + ' (AI)', emblem: '🤖', color: nm[1] }, L, id => lg.players[id]) };
    }).sort((a, b) => Math.abs(a.snap.ovr - my) - Math.abs(b.snap.ovr - my));
    const c = R.pick(cand.slice(0, 3));
    return { uid: 'bot:' + c.t.id + ':' + salt, bot: true, pts: Math.max(0, lg.on.pts + R.int(-40, 40)), snap: c.snap };
  }
  // 서버에서 받은 사진 검사·정리 (남이 올린 데이터: 모양이 이상하면 null, 이름은 글자만, 능력치는 20~99)
  function onClean(s) {
    if (!s || typeof s !== 'object' || !s.lu || !Array.isArray(s.lu.bat) || s.lu.bat.length !== 9 || !s.P || typeof s.P !== 'object') return null;
    const txt = (v, n) => String(v == null ? '' : v).replace(/[<>&"'`\\]/g, '').slice(0, n), col = v => /^#[0-9A-Fa-f]{6}$/.test(v || '') ? v : '#3d4a5c';
    const P = {}, keys = S.ALL;
    for (const id of Object.keys(s.P).slice(0, 40)) {
      const q = s.P[id]; if (!q || typeof q !== 'object' || !q.r || typeof q.r !== 'object' || !/^[\w:.-]{1,40}$/.test(id)) continue;
      const r = {}; for (const k of keys) r[k] = clamp(+q.r[k] || 20, 20, 99);
      const pos = VAULT_POS.indexOf(q.pos) >= 0 ? q.pos : 'DH', role = ['B', 'P', 'TW'].indexOf(q.role) >= 0 ? q.role : (pos === 'SP' || pos === 'RP' || pos === 'CL' ? 'P' : 'B');
      P[id] = { n: txt(q.n, 12) || '선수', pos, role, r, b: /^[LRS]$/.test(q.b) ? q.b : 'R', t: /^[LR]$/.test(q.t) ? q.t : 'R', num: clamp(+q.num || 0, 0, 99), cl: q.cl ? 1 : undefined, age: q.age ? clamp(+q.age, 15, 50) : undefined };
    }
    const ids = a => (Array.isArray(a) ? a : []).filter(id => typeof id === 'string' && P[id]).slice(0, 7), one = id => typeof id === 'string' && P[id] ? id : null;
    const L = { bat: s.lu.bat.map((b, i) => ({ id: b && one(b.id), slot: b && BAT_POS.indexOf(b.slot) >= 0 ? b.slot : BAT_POS[i] })), sp: ids(s.lu.sp).slice(0, 5), CL: one(s.lu.CL), CL2: one(s.lu.CL2), SU: ids(s.lu.SU), MR: ids(s.lu.MR), LR: ids(s.lu.LR), BN: ids(s.lu.BN) };
    const c = s.club || {};
    return { v: 1, club: { name: txt(c.name, 12) || '유저 구단', emblem: txt(c.emblem, 4) || '⚾', color: col(c.color) }, lu: L, P, ovr: snapOvr(L, P) };
  }
  // 상대 선수 (사진 → 경기용 선수 객체). id 앞에 o: (내 선수 v: 와 안 겹치게)
  const oppCache = new WeakMap();
  function oppPlayers(snap) {
    let m = oppCache.get(snap); if (m) return m;
    m = {};
    for (const id in snap.P) { const q = snap.P[id]; m[id] = { id: 'o:' + id, name: q.n, pos: q.pos, role: q.role, r: Object.assign({}, q.r), bats: q.b, throws: q.t, num: q.num, closer: !!q.cl, age: q.age, opp: true }; }
    oppCache.set(snap, m); return m;
  }
  const OPP = 'OPP';
  function oppSide(snap, gi) {   // 상대는 늘 쌩쌩하다 (체력·부상 없음). 선발은 1차전부터 1·2·3선발
    const M = oppPlayers(snap), L = snap.lu, P = id => id ? M[id] : null;
    const order = L.bat.map(x => ({ p: slotPlayer(P(x.id) || cardPlayer(fillerCard(x.slot, 9)), x.slot), slot: x.slot }));
    const sps = L.sp.map(P).filter(Boolean), spP = sps.length ? sps[gi % sps.length] : cardPlayer(fillerCard('SP', 9));
    const c1 = P(L.CL) || P(L.CL2), c2 = L.CL && L.CL2 ? P(L.CL2) : null, inO = new Set(order.map(x => x.p.id));
    const pen = { CL: c1, SU: L.SU.map(P).filter(Boolean), MR: L.MR.map(P).filter(Boolean).concat(c2 ? [c2] : []), LR: (L.LR || []).map(P).filter(Boolean) };
    return { tid: OPP, name: snap.club.name, order, sp: slotPlayer(spP, 'SP'), pen, can: () => true, bench: (L.BN || []).map(P).filter(p => p && !inO.has(p.id)).slice(0, 5) };
  }
  // 시리즈: 하루 무료 갱신 횟수 안에서만 (2026-12-06 결정: 코인으로 더 하기는 뺀다). opp: { uid, pts, snap, bot }
  const onFreeLeft = lg => Math.max(0, MB.online.free - lg.on.used);
  const onCanStart = lg => !lg.on.ser && onFreeLeft(lg) > 0;
  function onStart(lg, opp) {
    const O = lg.on, U = MB.online; if (O.ser || !opp || !opp.snap) return false;
    if (O.used < U.free) O.used++; else return false;
    const home = O.log.length % 2 === 0;   // 시리즈는 통째로 홈 3연전 또는 원정 3연전 (이번 시즌 첫 시리즈 홈, 그다음 원정 … 번갈아)
    O.ser = { uid: opp.uid, bot: !!opp.bot, pts: opp.pts | 0, snap: opp.snap, gi: 0, res: [], ids: [], gs: [], home };
    O.recent = (O.recent || []).filter(u => u !== opp.uid).concat([opp.uid]).slice(-U.recent);
    O.last = null;
    return true;
  }
  // 시리즈 다음 경기 (관전용: finish()로 마무리). 홈 시리즈면 세 경기 다 홈, 원정 시리즈면 다 원정 (예전 시리즈는 1·3차전 홈)
  function onGameObj(lg) {
    const O = lg.on, Z = O && O.ser; if (!Z || Z.gi >= MB.online.games) return null;
    fillEmpty(lg);
    const cur = lg.cur, d = cur.day, gi = Z.gi, home = Z.home == null ? gi !== 1 : !!Z.home, id = `O${lg.season}-${d + 1}`;
    const me = lineupSide(lg, lg.my, lgLineupOf(lg, lg.my), d), op = oppSide(Z.snap, gi);
    if (!me.name) me.name = lg.club.name; if (!op.name) op.name = Z.snap.club.name; const g = createGame(id, cur.sseed, home ? op : me, home ? me : op, { mine: home ? 1 : 0 });
    g.id = id; g.day = d; g.title = `온라인 시리즈 ${gi + 1}차전 · ${home ? '홈' : '원정'}`;
    g.finish = () => {
      if (g.closed) return; let r; g.v.ctl.auto = true;
      if (!g.v.done) while (!(r = g.it.next()).done);
      g.closed = true; onRecord(lg, g.v.box, d, id);
    };
    return g;
  }
  function onRecord(lg, box, d, id) {
    const O = lg.on, Z = O.ser, cur = lg.cur, my = lg.my, M = oppPlayers(Z.snap);
    box.day = d; box.on = 1; box.nm = {};   // 상대 선수 이름 (시리즈가 끝나면 사진이 없어져서 박스에 남긴다)
    for (const k of ['b', 'p']) for (const row of (box[k][OPP] || [])) { const q = M[String(row[0]).slice(2)]; if (q) box.nm[row[0]] = q.name; }
    box.opp = { name: Z.snap.club.name, color: Z.snap.club.color, emblem: Z.snap.club.emblem };
    const bx = Object.assign({}, box, { b: { [my]: box.b[my] || [] }, p: { [my]: box.p[my] || [] } });   // 기록·체력·부상은 내 선수만
    rollInjuries(lg, bx, d); if (bx.notes) box.notes = bx.notes;
    addBox(cur.stats, bx); markUse(lg, bx, d);
    cur.myBox[id] = box; cur.myGames.push(id);
    const ks = Object.keys(cur.myBox); for (const k of ks.slice(0, Math.max(0, ks.length - 60))) delete cur.myBox[k];
    cur.myGames = cur.myGames.slice(-30);
    const w = box.win == null ? 0 : box.win === my ? 1 : -1;
    const home = box.h === my, sc = box.sc || [0, 0];   // 경기별 결과 (박스스코어는 최근 30경기만 남아도 이건 남는다)
    (Z.gs || (Z.gs = [])).push({ r: w, my: home ? sc[1] : sc[0], op: home ? sc[0] : sc[1], h: home ? 1 : 0, id });
    Z.res.push(w); Z.ids.push(id); Z.gi++;
    if (w > 0) O.gw++; else if (w < 0) O.gl++; else O.gt++;
    cur.day++;
    if (Z.gi >= MB.online.games) onEnd(lg);
  }
  // 점수: 시리즈 승 +20 (3전 전승 +10 더) · 패 −10 (3전 전패 −10 더) · 무승부 0, 승패가 갈리면 상대 점수가 높을수록 ±10까지 보정
  function onDelta(myPts, opPts, w, l) {
    const U = MB.online; if (w === l) return 0;
    const d = w > l ? U.win + (l === 0 && w === U.games ? U.sweep : 0) : U.lose + (w === 0 && l === U.games ? U.swept : 0);
    return d + clamp(Math.round((opPts - myPts) / U.diffK), -U.diffMax, U.diffMax);
  }
  function onEnd(lg) {
    const O = lg.on, Z = O.ser, U = MB.online;
    const w = Z.res.filter(x => x > 0).length, l = Z.res.filter(x => x < 0).length, before = O.pts;
    O.pts = Math.max(0, O.pts + onDelta(O.pts, Z.pts, w, l));
    if (w > l) O.sw++; else if (w < l) O.sl++; else O.sd++;
    const coin = w > l ? U.coinW : U.coinL; O.coins += coin;
    const c = Z.snap.club, e = { uid: Z.uid, bot: Z.bot || undefined, name: c.name, emblem: c.emblem, color: c.color, ovr: Z.snap.ovr, opPts: Z.pts, w, l, t: Z.res.length - w - l, d: O.pts - before, pts: O.pts, coin, home: Z.home, ids: Z.ids.slice(), gs: (Z.gs || []).slice() };
    { const lu = lgLineupOf(lg, lg.my), own = id => !!id && String(id).indexOf('v:') === 0 && lg.cards[id] && !lg.cards[id].filler; if (lu && lu.bat.length && lu.bat.every(b => own(b.id)) && lu.sp.length && lu.sp.every(own)) e.own = 1; }   // 빌드 106: 타자 9명·선발 모두 보관함 선수 (뱃지)
    O.log.push(e); if (O.log.length > 100) O.log.shift();   // 이번 시즌(5일) 시리즈
    O.last = e; O.ser = null; O.dirty = true;   // dirty: 서버에 아직 안 올렸다
    e.aged = 0;   // 2026-12-15: 랭킹전은 나이를 먹지 않는다 (onAgeSeries 안 씀)
    return e;
  }
  // ---------- 랭킹전 나이 (2026-12-06 결정) ----------
  //   갱신(시리즈) 한 번마다 보관함 카드가 한 살 (하루 5번 × 5일 = 최대 25년). 시즌이 바뀌면 처음 넣은 나이·능력치로 돌아간다.
  //   은퇴(43세 등)하면 하루 쉬고 다시 넣을 수 있다 (사용 횟수 제한 없음). 원래 구단 선수는 랭킹전에서 나이를 안 먹는다 — 내 판단
  //   성장 배수: 등록 라인업 주전 1.0 · 후보 0.75 · 그 밖 0.5 — 내가 정한 임시값
  function onAgeSeries(lg) {
    const O = lg.on, lu = lg.regLu || lg.lineup, n = O.ageN = (O.ageN || 0) + 1;
    const main = new Set(lu ? [].concat(lu.bat.map(b => b.id), lu.sp, [lu.CL, lu.CL2], lu.SU || [], lu.MR || [], lu.LR || []).filter(Boolean) : []), bn = new Set(lu ? (lu.BN || []).filter(Boolean) : []);
    let k = 0;
    for (const id in lg.cards) {
      const p = lg.cards[id]; if (id.indexOf('v:') !== 0 || p.filler || p.pa == null) continue;
      const f = main.has(id) ? 1 : bn.has(id) ? 0.75 : 0.5;
      if (ageOne(lg, p, { salt: O.season + '|' + n, f }) && (O.retPend || (O.retPend = [])).indexOf(id.slice(2)) < 0) O.retPend.push(id.slice(2));
      k++;
    }
    return k;
  }
  // 은퇴 대기 처리 (보관함이 필요해 화면 쪽에서 부른다): 은퇴 → 라인업·등록 라인업에서 빼고 빈자리는 자동으로 채운다
  function onRetire(lg, vault) {
    const O = lg.on, P = O && O.retPend; if (!P || !P.length) return [];
    const out = [];
    for (const cid of P) { const c = (vault.cards || []).find(x => x.id === cid), p = lg.cards['v:' + cid]; if (c && p && !restOf(c, 'on')) out.push(retireOne(lg, c, p, false)); }
    O.retPend = [];
    if (!out.length) return out;
    const gone = new Set(out.map(e => e.id)), drop = lu => { if (!lu) return; for (const b of lu.bat) if (gone.has(b.id)) b.id = null; for (const k of ['sp', 'SU', 'MR', 'LR', 'BN']) if (lu[k]) lu[k] = lu[k].map(x => gone.has(x) ? null : x); for (const k of ['CL', 'CL2']) if (gone.has(lu[k])) lu[k] = null; };
    drop(lg.lineup); drop(lg.regLu);
    signCards(lg, vault); fillEmpty(lg);
    if (lg.regLu) { const keep = lg.lineup; lg.lineup = lg.regLu; fillEmpty(lg); lg.lineup = keep; }   // 등록 라인업 빈자리도 (확정 횟수는 안 쓴다)
    O.dirty = true;
    return out;
  }
  // 새 시즌: 내 카드 나이·능력치를 처음 넣은 때로 되돌린다
  function onAgeReset(lg, vault) {
    let n = 0;
    for (const c of vault.cards || []) {
      const id = 'v:' + c.id, p = lg.cards[id]; if (!p || c.filler) continue;
      const q = cardPlayer(c); q.num = p.num; if (p.bats != null) { q.bats = p.bats; q.throws = p.throws; }
      rateCache.delete(p);
      lg.cards[id] = primeLife(q, c);   // 2026-12-15: 나이 없이 전성기 능력치
      n++;
    }
    lg.on.ageN = 0; lg.on.retPend = []; lg.on.noAge = 1;
    return n;
  }
  function onPlayGame(lg) { const g = onGameObj(lg); if (!g) return null; g.finish(); return g.v.box; }
  function onPlaySeries(lg) { let n = 0; while (lg.on.ser && onPlayGame(lg)) n++; return n; }
  // 서버에 올릴 내 구단 줄
  // ---------- 라인업 등록 (온라인 랭킹전·리그전 공통, 2026-12-05 결정) ----------
  //   경기는 등록한 라인업(lg.regLu)으로만 뛴다. 라인업 탭에서 고친 건 '등록'해야 반영 — 하루 3번 (구단을 만든 뒤 첫 등록은 세지 않는다)
  //   상대를 보고 매번 바꾸는 걸 막고, 다른 유저가 만나는 내 팀(서버 사진)도 같은 라인업이다
  const REG_MAX = 3;   // 리그전 1군 명단 등록
  const regMax = lg => lg && lg.on ? 2 : REG_MAX;   // 랭킹전 라인업 확정은 하루 2번 (2026-12-06 결정)
  function regLeft(lg, day) { const R = lg.reg; return !R || R.day !== day || R.first ? regMax(lg) : Math.max(0, regMax(lg) - R.n); }
  function regSet(lg, day, free) {
    fillEmpty(lg);
    let R = lg.reg; if (!R || R.day !== day) R = lg.reg = { day, n: 0, first: !!(R && R.first) };
    if (!free) { if (R.first) R.first = false; else if (R.n >= regMax(lg)) return false; else R.n++; }
    lg.regLu = JSON.parse(JSON.stringify(lg.lineup));
    return true;
  }
  const regSame = lg => !!lg.regLu && JSON.stringify(lg.regLu) === JSON.stringify(lg.lineup);
  // ---------- 온라인 리그전: 다른 9팀 = 서버의 유저 리그전 구단 ----------
  //   시즌 시작 때 팀 OVR이 비슷한 구단 9개를 받아 자리에 넣는다 (모자라면 컴퓨터 구단 (AI)). 상대가 라인업을 새로 등록하면 시즌 중에도 다음 경기부터 반영
  //   상대 선수 id = 자리:u:카드id (같은 카드면 기록이 이어진다)
  function olApply(lg, tid, row) {
    const t = lg.teams.find(x => x.id === tid), S0 = row && row.snap; if (!t || !S0 || tid === lg.my) return false;
    const sig = hash(JSON.stringify(S0.lu) + JSON.stringify(S0.P));
    if (t.user === row.uid && t.sig === sig) return false;
    const pre = tid + ':u:', m = id => id ? pre + id : null, roster = [];
    for (const id in S0.P) {
      const q = S0.P[id], pid = pre + id, old = lg.players[pid];
      if (old) rateCache.delete(old);
      lg.players[pid] = { id: pid, name: q.n, pos: q.pos, role: q.role, r: Object.assign({}, q.r), bats: q.b, throws: q.t, num: q.num, closer: !!q.cl, age: q.age, user: true };
      roster.push(pid);
    }
    const L = S0.lu;
    lg.lineups[tid] = { bat: L.bat.map(b => ({ id: m(b.id), slot: b.slot })), sp: L.sp.map(m), CL: m(L.CL), CL2: m(L.CL2), SU: L.SU.map(m), MR: L.MR.map(m), LR: (L.LR || []).map(m), BN: (L.BN || []).map(m), v2: 1 };
    if (!t.base) t.base = { name: t.name.replace(/ \(AI\)$/, ''), color: t.color, emblem: t.emblem, roster: t.roster.slice() };   // 원래 컴퓨터 구단 (상대가 없어지면 되돌린다)
    else if (t.user !== row.uid) for (const id of t.roster) if (id.indexOf(pre) === 0 && !S0.P[id.slice(pre.length)]) delete lg.players[id];   // 다른 유저로 바뀌면 전 유저 선수 정리
    Object.assign(t, { roster, user: row.uid, sig, name: S0.club.name, color: S0.club.color, emblem: S0.club.emblem, ai: false });
    return true;
  }
  // 시즌 시작: 받은 구단(rows)을 빈 자리부터 넣는다. 남는 자리는 컴퓨터 구단 (AI)
  function olSeat(lg, rows) {
    const slots = lg.teams.filter(t => t.id !== lg.my), seen = new Set(); let n = 0;
    rows = (rows || []).filter(r => r && r.snap && !seen.has(r.uid) && seen.add(r.uid)).slice(0, slots.length);
    const at = {}, rest = [];   // 지난 시즌에도 있던 유저는 같은 자리, 새 유저는 빈 자리부터
    for (const r of rows) { const t = slots.find(x => x.user === r.uid); if (t) at[t.id] = r; else rest.push(r); }
    for (const t of slots) if (!at[t.id] && rest.length && !rows.some(r => r.uid === t.user)) at[t.id] = rest.shift();
    slots.forEach(t => {
      if (at[t.id]) { olApply(lg, t.id, at[t.id]); n++; return; }
      if (t.user) {   // 지난 시즌 유저 구단이 빠진 자리: 원래 컴퓨터 구단으로 되돌리고 그 유저 선수는 지운다
        for (const id of t.roster) if (id.indexOf(t.id + ':u:') === 0) delete lg.players[id];
        t.user = null; t.sig = null; Object.assign(t, t.base || {}); t.roster = (t.roster || []).filter(id => lg.players[id]); lg.lineups[t.id] = autoLineup(t.roster.map(id => lg.players[id]));
      }
      t.ai = true; if (!/ \(AI\)$/.test(t.name)) t.name += ' (AI)';
    });
    lg.olSeason = lg.season;   // 이 시즌 상대를 정했다
    return n;
  }
  const olUids = lg => lg.teams.filter(t => t.user && t.id !== lg.my).map(t => t.user);
  // 시즌 중 최신화: 서버에서 받은 최신 사진으로 바뀐 구단만 다시 넣는다 (포스트시즌 도중에도 다음 경기부터)
  function olRefresh(lg, rows) { let n = 0; for (const r of rows || []) { const t = lg.teams.find(x => x.user === r.uid); if (t && olApply(lg, t.id, r)) n++; } return n; }
  // ---------- 온라인 리그전 = 함께 쓰는 리그 (2026-12-05 사용자 결정) ----------
  //   6팀 · 상대 5팀과 3연전씩 15경기 × 3바퀴 = 팀당 45경기. 시즌은 이틀:
  //     첫날 한국 시간 9시부터 20분마다 한 경기씩 자동 (23시 40분이 마지막) → 둘째 날 9시부터 포스트시즌 20분마다
  //     포스트시즌(4위까지, 계단식): 준플레이오프 3위-4위 3전2선승 → 플레이오프 vs 2위 5전3선승 → 한국시리즈 vs 1위 7전4선승
  //   참가: 시즌 시작(첫날 9시)에 리그전 라인업을 등록해 둔 구단이 자동으로 6팀씩 묶인다 (팀 OVR 비슷한 구단끼리, 모자라면 (AI))
  //   서버는 라인업 기록만 갖고 있다. 경기는 (리그 시드, 그 경기 시각에 등록돼 있던 라인업)으로 모든 기기가 똑같이 계산한다
  //   — 그래서 모두에게 같은 순위·기록·우승팀이 나온다
  const SLG = { teams: 6, cyc: 3, ser: 3, gap: 20 * 60e3, live: 15 * 60e3, reg: 45, post: 18, days: 2, epoch: '2026-12-05' };   // post: 포스트시즌 경기 칸 (최대 3+5+7=15, 무승부 대비 여유)
  const slT0 = s => Date.parse(s + 'T00:00:00Z');   // 시즌 첫날 한국 시간 9시 = UTC 0시
  function slSeasonOf(now) {   // 지금 보여 줄 시즌: 시작(첫날 9시)이 지난 가장 최근 시즌
    const i = Math.round((Date.parse(onDayKey(now) + 'T00:00:00Z') - slT0(SLG.epoch)) / 864e5);
    let s = dayAdd(SLG.epoch, Math.floor(i / SLG.days) * SLG.days);
    if (now < slT0(s)) s = dayAdd(s, -SLG.days);
    return s;
  }
  const slNextSeason = s => dayAdd(s, SLG.days);
  // 경기는 시작 시각부터 15분 동안 생중계처럼 진행되고(관전 가능), 끝난 뒤에야 결과·순위에 반영된다 (남는 5분: 결과 보고 다음 경기 라인업 손보기)
  const slDoneCount = (s, now) => slStarted(s, now - SLG.live);
  // g번째 경기 칸의 시작 시각 (0~44 정규시즌, 45~ 포스트시즌)
  function slTime(s, g) { return g < SLG.reg ? slT0(s) + g * SLG.gap : slT0(s) + 864e5 + (g - SLG.reg) * SLG.gap; }
  // 지금까지 시작한 경기 칸 수 (서버 online_slnext와 같은 계산)
  function slStarted(s, now) {
    const t0 = slT0(s); if (now < t0) return 0;
    const r = Math.min(SLG.reg, Math.floor((now - t0) / SLG.gap) + 1); if (r < SLG.reg) return r;
    const t1 = t0 + 864e5; return SLG.reg + (now < t1 ? 0 : Math.min(SLG.post, Math.floor((now - t1) / SLG.gap) + 1));
  }
  // 일정: 원형 순환 5라운드, 라운드마다 같은 상대와 3연전. 이걸 3바퀴 (바퀴마다 라운드 순서를 섞고 홈·원정을 바꾼다)
  function slSched(seed, ids) {
    const R = makeRng(hash('slsched|' + seed)), n = ids.length, arr = ids.slice(), base = [], out = [];
    for (let r = 0; r < n - 1; r++) { const d = []; for (let i = 0; i < n / 2; i++) d.push([arr[i], arr[n - 1 - i]]); base.push(d); arr.splice(1, 0, arr.pop()); }
    let last = -1;
    for (let c = 0; c < SLG.cyc; c++) {
      const order = R.shuffle(base.map((_, i) => i));
      if (order[0] === last) [order[0], order[1]] = [order[1], order[0]];   // 같은 상대와 연전이 이어 붙지 않게
      last = order[order.length - 1];
      for (const i of order) { const games = base[i].map(([x, y]) => (c + i) % 2 ? [y, x] : [x, y]); for (let g = 0; g < SLG.ser; g++) out.push(games); }
    }
    return out;
  }
  // 리그 만들기. info = { env, season, lid, uids: [6자리, null = (AI)] }
  function slNew(info) {
    const seed = hash(`sl|${info.env}|${info.season}|${info.lid}`), { teams, players } = makeRosters(seed, false, false, true);
    const six = teams.slice(0, SLG.teams);
    for (const t of teams.slice(SLG.teams)) for (const id of t.roster) delete players[id];
    const lg = { v: 1, mode: 'shared', seed, my: null, club: {}, year: +info.season.slice(0, 4), season: 1, teams: six, players, cards: {}, lineups: {}, sl: { env: info.env, season: info.season, lid: info.lid, uids: info.uids.slice(0, SLG.teams), g: 0, sig: '' } };
    six.forEach((t, i) => { lg.lineups[t.id] = autoLineup(t.roster.map(id => players[id])); t.ai = !lg.sl.uids[i]; if (t.ai) t.name += ' (AI)'; });
    const ids = six.map(t => t.id);
    lg.cur = { season: 1, year: lg.year, sseed: hash(seed + '|S1'), day: 0, sched: slSched(seed, ids), stand: Object.fromEntries(ids.map(id => [id, { w: 0, l: 0, t: 0, rs: 0, ra: 0 }])), stats: {}, done: {}, box: {}, games: [], myBox: {}, myGames: [], rot: Object.fromEntries(ids.map(id => [id, 0])), pUse: {}, post: null, champion: null, phase: 'reg' };
    return lg;
  }
  // 유저 구단 라인업: g번째 경기에 쓰는 사진 = g 이하에서 가장 늦게 등록한 것. lus = { uid: [{ g, snap }] }
  function slSnapAt(list, g) { let s = null; for (const x of list || []) if (x.g <= g && (!s || x.g >= s.g)) s = x; return s; }
  function slApplyAt(lg, lus, g) {
    lg.teams.forEach((t, i) => { const u = lg.sl.uids[i], x = u && slSnapAt(lus[u], g); if (x) olApply(lg, t.id, { uid: u, snap: x.snap }); });
  }
  function slRecord(lg, box, d, id) {
    const cur = lg.cur; box.day = d; box.g = lg.sl.g; cur.done[id] = [box.sc[0], box.sc[1]];
    rollInjuries(lg, box, d); addBox(cur.stats, box); addStand(cur.stand, box); markUse(lg, box, d);
    cur.box[id] = box; cur.games.push(id);
  }
  function slPostInit(lg) {
    const cur = lg.cur, st = standList(cur.stand, lg.teams).map(s => s.id);
    cur.post = { seeds: st.slice(0, 4), rounds: [
      { key: 'SPO', name: '준플레이오프', hi: st[2], lo: st[3], need: [2, 2], games: [] },
      { key: 'PO', name: '플레이오프', hi: st[1], lo: null, need: [3, 3], games: [] },
      { key: 'KS', name: '한국시리즈', hi: st[0], lo: null, need: [4, 4], games: [] },
    ], idx: 0 };
    cur.phase = 'post';
  }
  function slPostNext(lg) {
    const cur = lg.cur, P = cur.post; if (!P || cur.phase !== 'post') return null;
    const r = P.rounds[P.idx], gi = r.games.length + 1;
    const homeHi = r.key === 'KS' ? [1, 2, 6, 7].indexOf(gi) >= 0 : r.key === 'PO' ? [1, 2, 5].indexOf(gi) >= 0 : gi !== 2;   // 상위 팀 홈: 한국시리즈 1·2·6·7차전, 플레이오프 1·2·5차전, 준PO 1·3차전
    const [h, a] = homeHi ? [r.hi, r.lo] : [r.lo, r.hi];
    return { r, gi, a, h, id: `SL-${r.key}${gi}`, dk: 200 + P.idx * 10 + gi };
  }
  function slPostRecord(lg, n, box) {
    const cur = lg.cur, P = cur.post, r = n.r;
    box.g = lg.sl.g; box.post = 1; box.title = `${r.name} ${n.gi}차전`;
    rollInjuries(lg, box, n.dk); markUse(lg, box, n.dk);
    r.games.push({ id: n.id, win: box.win, sc: box.sc, a: n.a, h: n.h });
    addBox(P.stats || (P.stats = {}), box); cur.box[n.id] = box; cur.games.push(n.id);
    if (!seriesOver(r)) return;
    r.winner = seriesWinner(r);
    if (P.idx < P.rounds.length - 1) { P.idx++; P.rounds[P.idx].lo = r.winner; } else { cur.champion = r.winner; cur.phase = 'done'; }
  }
  // upto번째 경기 칸 전까지 진행 (이미 한 경기는 다시 안 한다)
  function slAdvance(lg, lus, upto) {
    const cur = lg.cur, L = lg.sl; let n = 0;
    upto = Math.min(upto, SLG.reg + SLG.post);
    while (L.g < upto && cur.phase !== 'done') {
      slApplyAt(lg, lus, L.g);
      if (L.g < SLG.reg) {
        const d = L.g;
        for (const [a, h] of cur.sched[d]) {
          const id = `SL-${d + 1}-${a}-${h}`;
          slRecord(lg, playGame(id, cur.sseed, lineupSide(lg, a, lg.lineups[a], d), lineupSide(lg, h, lg.lineups[h], d)), d, id);
        }
        cur.day = d + 1;
        if (cur.day >= SLG.reg) slPostInit(lg);
      } else {
        const x = slPostNext(lg);
        if (x) slPostRecord(lg, x, playGame(x.id, cur.sseed, lineupSide(lg, x.a, lg.lineups[x.a], x.dk, { post: true }), lineupSide(lg, x.h, lg.lineups[x.h], x.dk, { post: true }), { post: true }));
      }
      L.g++; n++;
    }
    return n;
  }
  // 다음 경기 칸: { g, at(시각), games: [[원정, 홈]], post: 시리즈 이름 }
  function slNext(lg) {
    const L = lg.sl, cur = lg.cur; if (cur.phase === 'done' || L.g >= SLG.reg + SLG.post) return null;
    if (L.g < SLG.reg) return { g: L.g, at: slTime(L.season, L.g), games: cur.sched[L.g] };
    const x = cur.phase === 'post' ? slPostNext(lg) : null;
    return x ? { g: L.g, at: slTime(L.season, L.g), games: [[x.a, x.h]], post: `${x.r.name} ${x.gi}차전` } : null;
  }
  const slTeamOf = (lg, uid) => { const i = lg.sl.uids.indexOf(uid); return i >= 0 ? lg.teams[i].id : null; };
  function slSummary(lg) {
    const cur = lg.cur, stand = standList(cur.stand, lg.teams);
    return seasonSummary({ stats: cur.stats, stand, games: SLG.reg, played: Math.max(1, stand[0].w + stand[0].l + stand[0].t), year: lg.year, seed: lg.seed + ':sl', playerOf: id => lg.players[id], mine: new Set(), final: cur.phase === 'done' || cur.phase === 'post' });
  }
  // 다시보기(관전): 그 경기 직전까지 리그를 다시 계산해 같은 선수·같은 시드로 경기를 만든다 → 결과가 박스스코어와 똑같다
  //   결과가 정해진 경기라 감독 개입(작전·교체)은 없다 (mine -1 = 양쪽 모두 AI)
  function slWatchGame(info, lus, id) {
    const lg = slNew(info), m = /^SL-(\d+)-([^-]+)-([^-]+)$/.exec(id), pm = /^SL-(SPO|PO|KS)(\d+)$/.exec(id);
    let a, h, dk, post = false, title;
    if (m) { const d = +m[1] - 1; slAdvance(lg, lus, d); slApplyAt(lg, lus, d); a = m[2]; h = m[3]; dk = d; title = `정규시즌 ${d + 1}번째 경기`; }
    else if (pm) {
      let x = null, guard = 0; slAdvance(lg, lus, SLG.reg);
      while (lg.cur.phase === 'post' && guard++ < SLG.post) { x = slPostNext(lg); if (!x || x.id === id) break; slAdvance(lg, lus, lg.sl.g + 1); }
      if (!x || x.id !== id) return null;
      slApplyAt(lg, lus, lg.sl.g); a = x.a; h = x.h; dk = x.dk; post = true; title = `${x.r.name} ${x.gi}차전`;
    } else return null;
    const o = post ? { post: true } : undefined, nm = t => (lg.teams.find(x => x.id === t) || {}).name;
    const g = createGame(id, lg.cur.sseed, Object.assign(lineupSide(lg, a, lg.lineups[a], dk, o), { name: nm(a) }), Object.assign(lineupSide(lg, h, lg.lineups[h], dk, o), { name: nm(h) }), Object.assign({ mine: -1 }, o || {}));   // 중계 글에 구단 이름
    g.id = id; g.day = dk; g.title = title; g.replay = true;
    g.finish = () => { if (g.closed) return; let r; if (!g.v.done) while (!(r = g.it.next()).done); g.closed = true; };
    return { g, lg };
  }
  // 등록 횟수(하루 3번)는 1군 명단(라인업 칸에 든 선수들)이 바뀔 때만 센다. 같은 선수들 안에서 타순·주전/후보·선발 순서 바꾸기는 자유
  function luIds(lu) { if (!lu) return ''; const f = a => (a || []).filter(Boolean); return [].concat(lu.bat.map(b => b.id), f(lu.sp).slice(0, 5), [lu.CL, lu.CL2], f(lu.SU), f(lu.MR), f(lu.LR).slice(0, 4), f(lu.BN).slice(0, 5)).filter(Boolean).sort().join(','); }
  const regSameSet = lg => !!lg.regLu && luIds(lg.regLu) === luIds(lg.lineup);
  // 이번 시즌 내 선수 기록 (서버 개인 랭킹용). 타자 b = [G,PA,AB,H,2B,3B,HR,BB,K,R,RBI,SB,CS], 투수 p = [G,GS,아웃,BF,H,ER,BB,K,HR,W,L,SV,HLD]
  const PS_B = ['G', 'PA', 'AB', 'H', 'D', 'T', 'HR', 'BB', 'K', 'R', 'RBI', 'SB', 'CS'], PS_P = ['G', 'GS', 'outs', 'BF', 'H', 'ER', 'BB', 'K', 'HR', 'W', 'L', 'SV', 'HLD', 'CG', 'SHO'];   // 뒤에만 덧붙인다 (서버 개인 랭킹이 순서로 읽는다)
  function onPStats(lg) {
    const st = (lg.cur && lg.cur.stats) || {}, out = [];
    for (const id in st) {
      const p = lgPlayer(lg, id), s = st[id]; if (!p || /^o:/.test(id) || !s) continue;
      const b = s.b && s.b.PA ? PS_B.map(k => s.b[k] || 0) : null, q = s.p && s.p.G ? PS_P.map(k => s.p[k] || 0) : null;
      if (b || q) out.push({ id: id.slice(0, 40), n: p.name, pos: p.pos, b, p: q, f: s.f && s.f.some(v => v) ? s.f.slice(0, 6) : undefined, w: (b ? b[1] : 0) + (q ? q[2] : 0) });
    }
    return out.sort((x, y) => y.w - x.w).slice(0, 40).map(x => { delete x.w; return x; });
  }
  function onRow(lg) { const O = lg.on, s = onSnap(lg); return { season: O.season, name: lg.club.name, emblem: lg.club.emblem, color: lg.club.color, pts: O.pts, sw: O.sw, sl: O.sl, sd: O.sd, gw: O.gw, gl: O.gl, ovr: s.ovr, snap: s, ps: onPStats(lg) }; }

  return {
    REG_MAX, regMax, regLeft, regSet, regSame, regSameSet, luIds, olApply, olSeat, olUids, olRefresh,
    SLG, slT0, slSeasonOf, slNextSeason, slDoneCount, slTime, slStarted, slSched, slNew, slAdvance, slNext, slTeamOf, slSummary, slPostNext, slWatchGame,
    onDayKey, onAgeSeries, onRetire, onAgeReset, actLeft, restOf, onSeasonKey, onSeasonLast, onSeasonLen, onSeasonPrev, onSeasonName, onMonthSeasons, onInit, onRoll, onSnap, onBot, onClean, onFreeLeft, onCanStart, onStart, onGameObj, onPlayGame, onPlaySeries, onDelta, onRow, onPStats, PS_B, PS_P, OPP,
    devOf, devPx, devEnd, devYear, devFlash, devT, MB, lowerTo, capOf, BAT_POS, VAULT_POS, POS_KO, MONTHS, simPos, natural, bodyOf, strainOf, STR, dispOvr, ovrOf, effR, offPenalty,
    primeOf, cardFromCareer, ensureFillers, vaultCheck, vaultAdd, vaultRemove, cardPlayer, isBatter, isPitcher,
    ageCards, resetLives, retireCard, retireOwn, retireNum, legendLine, farmMove, inFarm, farmOn, futStandings, futRoster, seasonReport, leagueOffseason, hofInduct, cardLimited: limited, hofTotals, aiSeason, mgrGoal, mgrDone, clubInit, playF, MILE, startAgeOf, primeAgeOf, livesLeft, usesOf, cardUsable,
    moOf, moAdd, moSet, slOn, slSet, moTxt, moGood, moWord, moIc, playGame, createGame, benchPitchers, setPAHook, handOf, watchDay, watchPost, playPostGame, keyGame, pickGame, postNext, postSkipOthers, myHurt, ptSlow, hurtFix, hurtSub, famOf, MPOS, isHurt, isNat, isCloser, ftOf, ftWord, bioOf, bioWord, spRest, spSubs, spPlan, schedFix, nextSp, canReorderRot, autoLineup, myAutoLineup, autoBench, BN_N, PB_N, bnN, clearMyLineup, fillEmpty, hasEmpty, bpN, spTurnAt, BP_N, BP_ROLE, bpOn, bpSync, bpInit, bpList, bpRole, pitRest, pitWhy, restNeed, REST_NP, condOf, tiredDrop, nowDay, benchPitchers, fitsSlot, myLineupFit, checkLineup, makeRosters,
    gameDate, dateTxt, postDate,
    teamStats, newLeague, signCards, activateCard, startCard, onNoAge, onDropCard, freshCards, canSign, vaultRoom, signOpen, inPre, preNext, startPreview, renameKo, ownPlayers, myPool, lgPlayer, playLeagueDay, playLeagueDays, seriesLeft, nextOpp, playLeagueMonth, playLeagueAll, leagueStandings, leaguePostInit, playLeagueSeries, playLeaguePostAll, nextLeagueSeason, monthOf, seriesWins, leaders,
    seasonSummary, leagueSummary, awardsOf, USER_CLUBS,
    _t: { simPos, gradeOf, gradeOne, syncMyRoster, setBoxHook: f => { boxHook = f; }, setRlHook: f => { rlHook = f; }, aiAge0, capTop, hash, makeRng, standList, addBox, emptyStat, startLeagueSeason, slotPlayer, genPlayer, makeRosters, kboNames },   // 인생모드(life.js)도 쓴다
  };
})();
if (typeof module !== 'undefined') module.exports = Modes;
