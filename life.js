// ================================================================
// 골든글러브 인생모드 (기획서: 골든글러브 인생모드 기획서 v1)
//   선수 한 명이 되어 고1부터 은퇴까지. 세계(10개 구단)는 AI가 돌리고, 나는 메일함으로 구경한다.
//   한 판 약 45분 · 메일은 일주일에 5통(주간 브리핑 1 + 개별 4) · 진행 버튼: 다음 메일까지 / 일주일 자동 진행
//   프로 리그는 리그모드 엔진(modes.js)을 그대로 쓰고, 내 선수는 lg.cards.ME 로 들어간다 (내 구단도 AI가 운영)
// ================================================================
const Life = (() => {
  const M = Modes, S = Sim, T = M._t;
  const KEY = 'gg_life', KEY_DONE = 'gg_life_done';
  const G = () => window.GG;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
  const BAT = S.BAT || ['con', 'pow', 'eye', 'spd', 'def', 'arm'], PIT = S.PIT || ['vel', 'ctl', 'stf', 'brk', 'sta', 'men'];
  const KO = { con: '컨택', pow: '파워', eye: '선구안', spd: '주력', def: '수비', arm: '어깨', vel: '구속', ctl: '제구', stf: '구위', brk: '변화구', sta: '체력', men: '멘탈' };
  const POS = [['C', '포수'], ['1B', '1루수'], ['2B', '2루수'], ['3B', '3루수'], ['SS', '유격수'], ['LF', '좌익수'], ['CF', '중견수'], ['RF', '우익수'], ['SP', '선발투수'], ['RP', '구원투수']];
  const POS_KO = Object.assign(Object.fromEntries(POS), { DH: '지명타자', P: '투수' });   // 지명타자는 생성 화면에 없고 33-5 전문 타자 전환으로만 된다
  const isP = pos => pos === 'SP' || pos === 'RP' || pos === 'P';   // 'P' = 만들 때 고른 '투수' (보직 미정)
  // 투수 보직 (사용자 요청): 처음에는 '투수'로만 시작 (me.pu = 보직 미정, 안에서는 SP로 둔다) → 고교 졸업 때 선발/구원을 고른다 → 이후 보직 훈련(숙련 rprof) + 감독 면담으로 바꾼다 [기본값 M9]
  const RPROF = { pick: 100, other: 40, need: 60, tr: 3 };   // 보직 훈련 1번 +3 → 7번이면 요청 가능
  const posKo = me => me && me.pu ? '투수' : POS_KO[me.pos];
  const rprofOf = (me, pos) => ((me.rprof || {})[pos] != null ? me.rprof[pos] : pos === me.pos ? 100 : RPROF.need);   // 예전 저장: 다른 보직도 바로 요청할 수 있게 60
  function roleSet(st, pos) {
    const me = st.me, other = pos === 'SP' ? 'RP' : 'SP', was = me.pu; me.pos = pos; me.pu = 0;
    me.rprof = Object.assign({}, me.rprof || {}); me.rprof[pos] = Math.max(RPROF.pick, me.rprof[pos] || 0); if (me.rprof[other] == null) me.rprof[other] = RPROF.other;
    if (st.lg && st.lg.players && st.lg.players.ME && st.lg.players.ME !== me) st.lg.players.ME.pos = pos;
    if (was) log(st, `투수 보직 결정: ${POS_KO[pos]}`);
  }
  function roleMail(st, from) {   // 보직 고르기 메일 (고교 졸업 때)
    const r = st.me.r, rec = st.me.pu0 ? st.me.pu0 : (r.sta || 40) >= ((r.vel || 40) + (r.stf || 40)) / 2 - 3 ? 'SP' : 'RP', o = [['SP', '선발투수 — 로테이션 · 긴 이닝 · 체력이 중요'], ['RP', '구원투수 — 짧고 강하게 · 필승조 · 마무리']];
    const opts = rec === 'SP' ? o : [o[1], o[0]];
    mail(st, { cat: '중요', from, title: '⚾ 투수 보직 선택 — 선발이냐 구원이냐', body: `고교 때는 투수로 선발·구원을 가리지 않고 던졌다. 이제 보직을 정할 때다.\n체력 ${r.sta || 40} · 구속 ${r.vel || 40} · 구위 ${r.stf || 40} → 코치 추천: ${POS_KO[rec]}.\n고른 보직은 숙련 ${RPROF.pick}, 다른 보직은 ${RPROF.other}에서 시작한다. 나중에 보직 훈련으로 숙련 ${RPROF.need}을 채우고 감독 면담에서 바꿀 수 있다.`, need: { kind: 'prole', opts }, due: addDays(st.date, 20) }, true);
  }

  // ---------------- 밸런스 (기획서 값, [기본값]은 여기서만 고친다) ----------------
  const B = {
    tier: [['역대급', 0.15, 86, 99], ['특급', 0.55, 74, 97], ['유망', 0.30, 60, 86]],   // 38-11 인생모드 v1
    potSd: 5, oppGap: [0, 6], overPot: { mul: 2, max: 5 },                                // 편차 ×5 · 잠재 넘는 구매 ×2, +5까지
    aging: { 철인: [10, 36, 1, 2], 장수: [20, 34, 1, 3], 보통: [50, 33, 2, 4], 조기: [20, 31, 3, 5] },   // v2: 하락 시작을 한 살씩 늦춤 (보통 만 33세)   // [확률, 시작 나이, 연 하락 최소, 최대]
    delay: { spd: 0, def: 0, vel: 0, sta: 0, pow: 1, arm: 1, con: 1, stf: 1, brk: 1, eye: 2, men: 2, ctl: 2 },
    pitAging: 1.12, crash: 0.06, hold: 0.06,
    // 7-3 기준량: [타자 타석, 타자 성과점, 선발 상대타자, 선발 성과점, 구원 상대타자, 구원 성과점]
    base: { hs: [80, 40, 160, 60, 60, 23], fut: [360, 180, 490, 184, 180, 68], kbo: [550, 275, 650, 244, 240, 90, 112, 42], col: [65, 32, 130, 49, 50, 19] },
    cost: [[49, 1], [59, 1.25], [69, 2.2], [79, 3.2], [89, 4.0], [999, 5.0]],       // 7-5 단가 배율 (단가 5) · [M8] 60 이상 상향 (v2 1.6·2.2·3·4) — 훈련 성장 추가 뒤 1-3 북극성(사용자: MVP 후보 1년 빨라도 됨)에 맞춤
    school: { strong: ['전국구 강호', 51, 47, 55], mid: ['중위권 고교', 45, 41, 49], weak: ['약체 고교', 38, 34, 42] },   // [이름, 팀 평균, 선배 기준 최소, 최대]
    hsShift: 15, hsGames: 20,
    credMul: 0.7,                                                                         // [기본값] 크레딧 배율 (7-1 성장 목표에 맞춤)
    hsCred: 0.65, winter: 30,                                                             // [기본값 M8] 고교 성장 목표 7-1(+3~5, 졸업 52~55·뛰어나면 57~58)과 1-3 북극성에 맞춰 100시드로 조정 (v2 1.2·45)
    colCred: 0.5, colWinter: 20,                                                          // [기본값 M8] 대학: 7-1에 대학 목표가 없어 퓨처스 기준(시즌 +1.5~2.5)에 맞춤 (전에는 대졸 약 63 → T-BAL-3 MVP급 45%)
    pMul: 1.7,                                                                            // [M8] 프로 투수 투구 능력치 단가 배율 (아래 pMulOf)
    recMul: 1.5,                                                                          // 7-8 복구 할증 (시험안, T-BAL-6)
    money: { price: 100, step: 0.1, cap: 40, minSal: 3000, bonus: [0, 20000, 10000, 10000, 5000, 5000, 5000, 5000, 3000, 3000, 3000, 3000] },   // [기본값] 만원. 크레딧 1 = 100만원 × (1 + 0.1 × 올해 산 수), 시즌당 40까지. 계약금은 지명 라운드별
    mailWeek: 5, mailCut: 60, briefCut: 30,
  };

  // ---------------- 저장 ----------------
  let S0 = null;   // 진행 중인 인생
  function load() { return loadNow(); }
  // 예전 저장 → v3(M1) 형식: 숙련도·새 훈련·시험 기용
  function migrate(st) {
    const me = st.me; if (!me) return;
    if (!me.prof) initProf(me);
    if (!me.dir) me.dir = '밸런스'; if (!me.bats) me.bats = 'R'; if (!me.throws) me.throws = 'R';
    if (st.tr && st.tr.week && st.tr.week.join() === WEEK_OLD.join()) st.tr.week = WEEK_DEF.slice();   // M8: 기본 계획을 그대로 쓰던 저장만 새 기본값으로
    if (st.tr && !st.tr.week) { const f = Math.min(30, st.tr.fat || 0); st.tr = null; trInit(st).fat = f; st.tr.day = st.date; }
    if (st.trial && !st.trial.done) st.trial = null;
    if (!st.created0) st.created0 = st.date;
    if (isP(me.pos) && !me.pitches) { trInit(st); initPitches(st); }
    for (const p of me.pitches || []) if (!p.off) { p.attrs = pitchBase(me, p.name, p.stage === 'READY' ? 0 : B_PITCH.newGap); p.off = true; }   // 예전 절대값 형식 → 기본 차이로
  }
  function save() { return saveNow(); }
  function drop() { S0 = false; G().store.del(KEY); }
  const doneList = () => G().store.get(KEY_DONE) || [];

  // ---------------- 난수 ----------------
  const rng = (st, tag) => T.makeRng(T.hash(st.seed + '|' + tag));
  function gauss(R) { let u = 0, v = 0; while (!u) u = R(); while (!v) v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  const pickW = (R, list) => { let t = list.reduce((a, x) => a + x[1], 0), x = R() * t; for (const it of list) { if ((x -= it[1]) <= 0) return it; } return list[list.length - 1]; };

  // ---------------- 날짜 ----------------
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const ymd = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const toD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const fromD = dt => ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  const addDays = (s, n) => { const d = toD(s); d.setUTCDate(d.getUTCDate() + n); return fromD(d); };
  const weekKey = s => { const d = toD(s), w = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - w); return fromD(d); };   // 그 주 월요일
  const dTxt = s => { const d = toD(s); return `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WD[d.getUTCDay()]})`; };
  const mdTxt = s => { const d = toD(s); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`; };

  // ---------------- 능력치 ----------------
  const mainK = me => isP(me.pos) ? PIT : BAT, oppK = me => isP(me.pos) ? BAT : PIT;
  const simPos = pos => M.simPos(pos);
  const ovrI = me => S.ovrAt(me.r, simPos(me.pos));            // 내부 OVR
  const ovrD = me => M.dispOvr(me.r, me.pos);                   // 화면 OVR
  const dispV = v => S.disp(v);
  const schName = st => st.hw && st.hw.col && st.colName ? st.colName : st.schoolName || B.school[st.school][0];
  const stepCost = v => 5 * B.cost.find(c => v <= c[0])[1];
  const lostMul = (me, k, n) => me.ag && me.ag.lost && (me.ag.lost[k] || 0) - (n || 0) >= 1 ? B.recMul : 1;   // 7-8 복구 할증 (시험안)
  //   [M8] 프로 투수의 투구 능력치는 단가 × B.pMul — 이 엔진은 선발 WAR 폭이 커서 같은 OVR이면 투수가 MVP 후보에 먼저 닿는다 (리그 WAR 10위의 절반 이상이 선발)
  const P_KEYS = ['vel', 'ctl', 'stf', 'brk', 'sta'];
  const pMulOf = (me, k) => isP(me.pos) && P_KEYS.indexOf(k) >= 0 && S0 && S0.me === me && S0.phase === 'pro' ? B.pMul : 1;
  // 빌드 98 (사용자 요청): 학생 때는 능력치가 70초중반까지만. 고교 74 · 대학 78 · 프로 첫해 78 (화면 눈금). 남은 크레딧은 그대로 쌓인다
  const growCap = me => { const s = S0 && S0.me === me ? S0 : PA_ST && PA_ST.me === me ? PA_ST : null; if (!s) return 99; return s.phase === 'hs' ? (s.hs && s.hs.col ? 61 : 57) : s.phase === 'pro' && s.proYear <= 1 && me.age <= 24 ? 61 : 99; };
  function buyCost(me, k) { const v = me.r[k], pot = me.pot[k]; if (v >= 99 || v >= growCap(me) || v >= pot + B.overPot.max) return null; return hkMul(me, k) * pMulOf(me, k) * lostMul(me, k) * stepCost(v) * (v >= pot ? B.overPot.mul : 1); }

  // ================================================================
  // 새 인생 (38-11 + 인생모드 v1 포텐 · 38-13 + 플레이마다 다른 노화)
  // ================================================================
  function newLife(o) {
    const seed = (o.seed || (Date.now() ^ Math.floor(Math.random() * 1e9))) >>> 0;
    const st = { v: 1, seed, created: Date.now(), phase: 'hs', mail: [], cand: [], wk: null, wkMail: 0, mailSeq: 0, awPend: [], hist: [], log: [], credit: 0, spent: 0, autoInv: false, cum: {} };
    const R = rng(st, 'me');
    const me = { id: 'ME', name: o.name, num: o.num, avatar: o.avatar || (1 + Math.floor(R() * 999)), pos: isP(o.pos) ? 'SP' : o.pos, pu: isP(o.pos) ? 1 : undefined, pu0: o.pos === 'SP' || o.pos === 'RP' ? o.pos : undefined, role: isP(o.pos) ? 'P' : 'B', bats: o.bats || 'R', throws: o.throws || 'R', age: 16, r: {} };
    for (const k of BAT.concat(PIT)) me.r[k] = 20;
    for (const k of mainK(me)) me.r[k] = o.r[k];
    for (const k of oppK(me)) me.r[k] = Math.round(clamp(28 + R() * 20 + gauss(R) * 5, 20, 55));
    // 숨은 잠재력: 등급 → 평균 → 능력치마다 ±정규분포×5
    const tier = pickW(R, B.tier), mean = tier[2] + R() * (tier[3] - tier[2]);
    me.tier = tier[0]; me.pot = {};
    for (const k of mainK(me)) me.pot[k] = Math.round(clamp(mean + gauss(R) * B.potSd, me.r[k] + 5, 99));
    const oppMean = mean - (B.oppGap[0] + R() * (B.oppGap[1] - B.oppGap[0]));
    for (const k of oppK(me)) me.pot[k] = Math.round(clamp(oppMean + gauss(R) * B.potSd, me.r[k] + 3, 99));
    // 노화 성향: 노화형 · 배율 0.85~1.15 · 능력치별 하락 지연 ±1년 · 기초체력
    const at = pickW(R, Object.entries(B.aging).map(([k, v]) => [k, v[0]]));
    me.ag = { type: at[0], mul: r2(0.85 + R() * 0.3), delay: {}, body: Math.round(40 + R() * 45), last: null };
    for (const k in B.delay) me.ag.delay[k] = clamp(B.delay[k] + Math.round(R() * 2 - 1), 0, 3);
    me.peakOvr = ovrD(me);
    st.me = me;
    me.bats = o.bats || 'R'; me.throws = o.throws || 'R';
    me.prof0 = { h: o.h || 178, w: o.w || 78, region: o.region || '서울' };   // 프로필·기사에만 (능력치 없음)
    me.dir = o.dir || (isP(me.pos) ? '밸런스' : '밸런스');
    me.bg = o.bg && MB.T[o.bg] ? o.bg : null;   // 33-1 중학교 배경 (능력치 없음)
    initProf(me);
    st.school = o.school || 'mid'; st.schoolName = o.schoolName || null;
    st.date = ymd(2027, 3, 1); st.created0 = st.date; st.lid = seed + "-" + Date.now().toString(36); st.wk = weekKey(st.date);   // 6-2: 고1 3월 1일 입학
    st.hs = newHsYear(st, 1);
    trInit(st); st.tr.day = st.date; initPitches(st);
    // 입학 면담 (A01): 감독이 역할과 경쟁 상황을 설명한다
    const c = compare(st, slotOf(me.pos));
    mail(st, { cat: '감독', from: mgrTitle(st), title: `입학 면담: ${me.name}, 야구부에 온 걸 환영한다`, body: `결론: 지금 너는 ${POS_KO[me.pos]} ${c.diff >= 0 ? '주전 후보' : '백업'}다.\n이유: ${ivVs(c)}${c.diff < 0 ? ` · 가장 차이 나는 것: ${whyLow(c) || '종합'}` : ''}.\n다음 확인: ${mdTxt(hsNext(st).date)} 주말리그 전반기 개막 (${HW.reg[st.hw.sch[0].reg]} 8개교). 더 뛰고 싶으면 감독실에서 요청해라. 시험 기용은 실제로 그 자리에 나가야 센다.\n\n학교: ${hkLine(st)}\n\n희망 유형: ${me.dir} — 훈련실에서 바꿀 수 있다.${me.bg ? `\n\n${mbExp(st)}` : ''}` }, true);
    if (me.bg) mbStart(st);
    log(st, `${schName(st)} 입학 (${POS_KO[me.pos]})`);
    return st;
  }
  function log(st, txt) { st.log.push({ date: st.date || null, age: st.me.age, txt }); tlAdd(st, txt); }   // 35-6 연표 사건

  // ================================================================
  // 메일 (5장 인생모드 v1: 중요도 점수 · 주 5통 · 주간 브리핑)
  // ================================================================
  // now=true: 바로 보낸다 (답이 필요한 메일·내 수상 — 주간 상한에서 뺀다)
  function mail(st, m, now) {
    const x = Object.assign({ id: ++st.mailSeq, date: st.date, read: false, score: 0 }, m);
    if (x.stopK && stopOn(st, x.stopK)) st.halt = true;   // 23장 사건별 정지
    if (x.need && !x.due) x.due = addDays(st.date, 7);   // 5-3 남은 시간 표시 [기본값 7일]
    if ((now || m.need || (x.score || 0) >= 30) && x.cat !== '리그' && !/브리핑|이달의/.test(x.title || '')) tlLinkMail(st, x);   // 35-6 연표 원본
    if (now || m.need || m.score == null) { st.mail.unshift(x); st.newMail = (st.newMail || 0) + 1; st.newIndiv = (st.newIndiv || 0) + 1; }   // 빌드 98: 점수 없이 직접 보낸 메일(답장·확인)은 바로 온다 (예전에는 주간 정리에서 사라졌다)
    else st.cand.push(x);
    return x;
  }
  // 소식 후보: 점수 = 주인공 + 사건
  //   빌드 98 (사용자 요청): 내 소식(콜업·데뷔·첫 기록 등)은 주말까지 묵히지 않고 그날 바로 보낸다. 아주 작은 소식만 주 3통까지
  function cand(st, who, ev, m) {
    const sc = (who === 'me' ? 100 : who === 'team' ? 30 : who === 'rival' ? 25 : 0) + ev; let now = false;
    if (who === 'me' && !m.grp) { const q = st.meWk && st.meWk[0] === st.wk ? st.meWk : (st.meWk = [st.wk, 0]); now = ev >= 15 || q[1] < 3; if (now && ev < 15) q[1]++; }
    mail(st, Object.assign({ score: sc }, m), now);
  }
  // 빌드 98 (사용자 요청): 큰 소식은 시상처럼 화면 가득 띄운다 { ic 아이콘, k 작은 제목, t 큰 글, m 아래 글 }
  function nwPop(st, o) { if (o.t) o.t = joFix(o.t); if (o.m) o.m = joFix(o.m); (st.awPend || (st.awPend = [])).push({ nw: o, list: [o.t] }); }
  // 주가 바뀌면: 상위 4개 개별 메일 + 나머지(30점 이상)는 브리핑 한 줄 + 브리핑 1통
  function flushWeek(st, brief) {
    const seen = {}; for (const x of st.cand) if (x.grp) seen[x.grp] = x;   // 같은 묶음(연승 등)은 마지막 것만
    const list = st.cand.filter(x => !x.grp || seen[x.grp] === x).sort((a, b) => b.score - a.score); st.cand = [];
    const indiv = list.filter(x => x.score >= B.mailCut).slice(0, B.mailWeek - 1);
    const rest = list.filter(x => indiv.indexOf(x) < 0 && x.score >= B.briefCut);
    for (const x of indiv.reverse()) { x.date = st.date; st.mail.unshift(x); st.newMail = (st.newMail || 0) + 1; st.newIndiv = (st.newIndiv || 0) + 1; }
    if (brief) { const b = brief(rest); if (b) { b.date = st.date; b.id = ++st.mailSeq; b.read = false; b.brief = true; st.mail.unshift(b); st.newMail = (st.newMail || 0) + 1; } }
    if (st.mail.length > 250) st.mail.length = 250;
  }

  // ================================================================
  // 고교 (38-14 간소화): 한 해 14~37경기 — 봄 주말리그 14경기 + 전국대회 4개(토너먼트, 지면 탈락)
  // ================================================================
  // ================================================================
  // 고교 월드 (10장): 16개교 · 두 권역 주말리그 · 전국대회 · 출전권 · 고교 규정(10-4)
  //   2027년 이후는 실제 연도 프로필이 없는 가상 시즌 → 10-8 기본 대진. 대회 이름·순서는 10-2 템플릿
  //   학교·선수 능력은 시드로 다시 만들 수 있어 저장하지 않는다 (저장은 경기 결과·기록·휴식일만)
  // ================================================================
  const HS_NAMES = ['덕수고', '경남고', '광주일고', '휘문고', '부산고', '대구고', '충암고', '장충고', '배재고', '서울고', '천안북일고', '유신고', '인천고', '강릉고', '세광고', '마산용마고', '경북고', '선린인터넷고', '야탑고', '대전고', '청주고', '군산상고', '포항제철고', '상원고'];
  const HW = {
    reg: ['A권역', 'B권역'],
    cohort: ['SP', 'SP', 'RP', 'RP', 'C', 'IF', 'IF', 'IF', 'OF', 'OF'],   // 학년당 10명: 투수 40% · 포수 10% · 내야 30% · 외야 20% [기본값 10-1]
    gradeAdj: [-4, -1, 2],                                                   // 학년별 능력 보정 [기본값]
    rest: [[45, 0], [60, 1], [75, 2], [90, 3], [105, 4]],                    // 10-4 의무 휴식 (투구 수 → 쉬는 날)
    rain: m => (m === 4 || m === 5) ? 0.05 : (m === 6 || m === 7) ? 0.12 : 0.03,   // 10-4 [기본값]
    rules: {
      league: { mercy: [[7, 7]], tb: 10, npMax: 105 },                   // 주말리그: 7·8회 7점 차 콜드, 10회 승부치기
      early: { mercy: [[5, 10], [7, 7]], tb: 10, npMax: 105 },           // 전국대회 8강까지: 5·6회 10점 차, 7·8회 7점 차
      late: { tb: 10, npMax: 105 },                                       // 준결승·결승 [기본값: 승부치기는 대회에도 적용]
      prac: { npMax: 105 }, star: { npMax: 60 },
    },
    // [이름, 월, 일(이 날 이후 첫 평일), 참가 방식]
    tours: [['이마트배', 3, 23, 'all'], ['황금사자기', 5, 4, 'gold'], ['청룡기', 6, 22, 'blue'], ['대통령배', 7, 13, 'pres'], ['봉황대기', 8, 10, 'all'], ['전국체전 예선', 9, 7, 'reg'], ['전국체전', 10, 12, 'fin'], ['가을 챔피언십', 10, 26, 'inv']],
    natTours: ['이마트배', '황금사자기', '청룡기', '대통령배', '봉황대기', '전국체전'],
    pts: { '우승': 4, '준우승': 3, '4강': 2, '8강': 1 },                         // 가을 챔피언십 초청 점수 [기본값 10-2]
    leagueAw: { pa: 14 }, yearAw: { g: 15, pa: 60 },                       // 12-1 · 12-2
  };
  const wdOf = d => toD(d).getUTCDay();
  const satOnOrAfter = d => { while (wdOf(d) !== 6) d = addDays(d, 1); return d; };
  const wkdayOnOrAfter = d => { while (wdOf(d) === 0 || wdOf(d) === 6) d = addDays(d, 1); return d; };
  function hwNew(st) {
    const R = rng(st, 'hw'), mine = schName(st);
    const others = HS_NAMES.map((n, i) => ({ n, lv: SCH_TIER(i) })).filter(x => x.n !== mine);
    for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); const t = others[i]; others[i] = others[j]; others[j] = t; }
    const list = [{ id: 'HS', name: mine, lv: st.school }].concat(others.slice(0, 15).map((x, i) => ({ id: 'S' + i, name: x.n, lv: x.lv })));
    const myReg = R() < 0.5 ? 0 : 1, c = [0, 0]; list[0].reg = myReg; c[myReg] = 1;
    for (const s of list.slice(1)) { const r = c[0] >= 8 ? 1 : c[1] >= 8 ? 0 : (R() < 0.5 ? 0 : 1); s.reg = r; c[r]++; }
    for (const s of list) s.base = Math.round((B.school[s.lv][1] + gauss(R)) * 10) / 10;
    st.hw = { sch: list, champ: {}, rest: {} };
    return st.hw;
  }
  const hwSch = (st, id) => st.hw.sch.find(s => s.id === id);
  const hwName = (st, id) => id === 'HS' ? schName(st) : id === 'ALL' ? '대학 올스타' : (hwSch(st, id) || { name: id }).name;
  // 학교 로스터 (학년 1~3 × 10명). 같은 선수는 해마다 같은 ID·이름이고 학년만큼 능력이 오른다
  const HWC = {};
  function hwRoster(st, sid, year, W) {
    W = W || st.hw;
    const s = W.sch.find(x => x.id === sid), col = !!W.col, k = st.seed + '|' + year + '|' + sid + '|' + s.name + '|' + s.base + (col ? '|c' : ''); if (HWC[k]) return HWC[k];
    const out = [], coh = col ? COL.cohort : HW.cohort, G = col ? 4 : 3, adj = col ? COL.adj : HW.gradeAdj, i0 = coh.indexOf('IF'), o0 = coh.indexOf('OF');
    for (let g = 1; g <= G; g++) {
      const entry = year - g + 1;
      coh.forEach((kind, i) => {
        const id = `${col && sid === 'HS' ? 'CU' : sid}:${entry}:${i}`, R0 = rng(st, 'hwp|' + id), tal = gauss(R0) * 3, star = R0() < 0.05;
        const pos = kind === 'IF' ? ['SS', '2B', '3B', '1B'][(i - i0 + entry) % 4] : kind === 'OF' ? ['CF', 'LF', 'RF'][(i - o0 + entry) % 3] : kind;
        const p = T.genPlayer(rng(st, 'hwg|' + id), 'H' + id, pos, s.base + adj[g - 1] + tal + (col ? 0 : hkPos(s.name, s.lv, pos)), { star });   // 33-1 투수·타자 명문
        { const c0 = col ? 52 : 49, w = col ? 9 : 8, sq = v => v > c0 ? r1(c0 + w * (1 - Math.exp(-(v - c0) / (w * 1.5)))) : v; for (const q of p.rT && p.rT !== p.r ? [p.r, p.rT] : [p.r]) for (const k in q) if (typeof q[k] === 'number') q[k] = sq(q[k]); if (p.ovr != null) p.ovr = M.dispOvr(p.r, p.pos); }   // 빌드 98: 고교 최고 70초중반 · 대학 70후반
        p.age = (col ? 18 : 15) + g; p.grade = g; p.sch = sid; p.tal = Math.round(tal * 10) / 10;
        out.push(p);
      });
    }
    return (HWC[k] = out);
  }
  const hsTeamOf = st => hwRoster(st, 'HS', st.hs.year);
  function hwPlayer(st, id, year) { const m = /^H(\w+):(\d+):(\d+)$/.exec(id); if (!m) return null; const sid = m[1] === 'CU' ? 'HS' : m[1]; if (!hwSch(st, sid)) return null; return hwRoster(st, sid, year || st.hs.year).find(p => p.id === id) || null; }
  function hsCopy(p) { const q = Object.assign({}, p, { r: Object.assign({}, p.r), rT: Object.assign({}, p.rT || p.r) }); for (const k of BAT.concat(PIT)) q.r[k] = clamp(q.r[k] + B.hsShift, 20, 99); return q; }

  // ---------- 투구 수 · 의무 휴식 (10-4) ----------
  function hwRestDays(np) { for (const [n, d] of HW.rest) if (np <= n) return d; return 4; }
  function hwCan(st, id, date) {
    const r = st.hw.rest[id]; if (!r) return true;
    if (r.next > date) return false;
    return !(r.days.indexOf(addDays(date, -1)) >= 0 && r.days.indexOf(addDays(date, -2)) >= 0);   // 3일 연속 투구 금지
  }
  function hwPitched(st, box, date) {
    for (const t in box.p) for (const row of box.p[t]) {
      const id = row[0], np = row[11] || 0; if (!np && !row[1]) continue;
      const r = st.hw.rest[id] || (st.hw.rest[id] = { next: date, days: [], np: 0 });
      if (r.d === date) r.np += np; else { r.d = date; r.np = np; }   // 같은 날 여러 등판은 합산
      r.next = addDays(date, hwRestDays(r.np) + 1);
      if (r.days.indexOf(date) < 0) r.days.push(date);
      r.days = r.days.filter(x => x >= addDays(date, -3));
    }
  }
  function hwRestPrune(st, date) { for (const id in st.hw.rest) { const r = st.hw.rest[id]; if (r.next <= date && r.days.every(x => x < addDays(date, -2))) delete st.hw.rest[id]; } }
  const nextPitch = st => { const r = st.hw && st.hw.rest.ME; return r && r.next > st.date ? r.next : null; };

  // ---------- 한 팀 출전 명단: 쉬어야 하는 투수는 뺀다 ----------
  function hsSide(st, tid, pool, rot, date) {
    const can = p => !isP(p.pos) || hwCan(st, p.id, date);
    const P = id => pool.find(p => p.id === id);
    const lu = M.autoLineup(pool);
    const order = lu.bat.map(x => ({ p: T.slotPlayer(P(x.id), x.slot), slot: x.slot }));
    const sps = lu.sp.filter(Boolean).map(P).filter(Boolean);
    let sp = null;
    for (let k = 0; k < sps.length && !sp; k++) { const c = sps[(rot + k) % sps.length]; if (can(c)) sp = c; }
    if (!sp) sp = pool.filter(p => isP(p.pos) && can(p)).sort((a, b) => (b.r.sta || 0) - (a.r.sta || 0))[0] || sps[0];   // 다 쉬는 날: 쉴 수 있는 아무 투수 (불펜 데이)
    const used = new Set(lu.bat.map(x => x.id));
    const pen = list => (list || []).map(P).filter(p => p && p !== sp && can(p));
    const cl = P(lu.CL);
    return { tid, order, sp: T.slotPlayer(sp, 'SP'), pen: { CL: cl && cl !== sp && can(cl) ? cl : null, SU: pen(lu.SU), MR: pen(lu.MR), LR: pen(lu.LR) }, can, bench: pool.filter(p => !isP(p.pos) && !used.has(p.id)).slice(0, 5) };
  }

  // ---------- 한 해 일정 ----------
  //   cal 항목: { k, date, tour, rn(라운드 이름), ko, a, h, rule, sc, win, pp(순연 횟수) }
  function newHsYear(st, grade) {
    if (!st.hw) hwNew(st);
    const y = 2026 + grade, R = rng(st, 'hsy|' + grade);
    const H = { grade, year: y, cal: [], ev: [], tours: {}, lg: {}, ps: {}, ts: {}, aw: [], stat: T.emptyStat(), prac: T.emptyStat(), wl: [0, 0], best: {}, out: {}, i: 0, spSlot: Math.floor(R() * 4), pts: {} };
    const add = (date, tour, rn, a, h, rule, ko) => { const g = { k: `${y}|${tour}|${H.cal.length}`, date, tour, rn, a, h, rule, ko: !!ko }; H.cal.push(g); return g; };
    // 1~2월 동계훈련 연습경기 (고2·고3): 학교 기록과 따로 둔다
    if (grade > 1) [ymd(y, 2, 14), ymd(y, 2, 21), ymd(y, 2, 25)].forEach((d, i) => { const o = st.hw.sch[1 + Math.floor(R() * 15)].id; add(d, '연습경기', `${i + 1}차`, i % 2 ? o : 'HS', i % 2 ? 'HS' : o, 'prac'); });
    // 주말리그 전·후반기: 권역별 8개교 단일 리그, 토요일 (원형 대진)
    for (const [half, d0] of [['전반기', satOnOrAfter(ymd(y, 3, 7))], ['후반기', satOnOrAfter(ymd(y, 5, 23))]]) {
      H.lg[half] = {};
      for (let r = 0; r < 2; r++) {
        const ids = st.hw.sch.filter(s => s.reg === r).map(s => s.id);
        ids.forEach(id => { H.lg[half][id] = [0, 0, 0, 0, 0]; });
        const rot = ids.slice(1);
        for (let w = 0; w < 7; w++) {
          const ring = [ids[0]].concat(rot);
          for (let i = 0; i < 4; i++) { const a = ring[i], b = ring[7 - i], sw = (w + i) % 2; add(addDays(d0, w * 7), LGN(st) + ' ' + half, `${w + 1}주차`, sw ? b : a, sw ? a : b, 'league'); }
          rot.unshift(rot.pop());
        }
      }
      H.ev.push({ d: addDays(d0, 7 * 6 + 1), k: 'lgEnd', half });
    }
    for (const [name, m, dd, how] of HW.tours) H.ev.push({ d: wkdayOnOrAfter(ymd(y, m, dd)), k: 'tour', t: name, how });
    H.ev.push({ d: ymd(y, 6, 15), k: 'allstar' }, { d: ymd(y, 12, 20), k: 'yearAw' }, { d: ymd(y, 12, 27), k: 'end' });
    natPlan(st, y); drPlan(st, H);
    return H;
  }
  const hwMine = g => g.a === 'HS' || g.h === 'HS';
  const tourBase = t => t.replace(/ (전반기|후반기|예선)$/, '').replace(/ [AB]권역$/, '');
  function hsNext(st) { const H = st.hs; let best = null; for (const g of H.cal) if (!g.sc && hwMine(g) && (!best || g.date < best.date)) best = g; return best; }
  function hwNextDate(st) {
    const H = st.hs; let d = null;
    for (const g of H.cal) if (!g.sc && (!d || g.date < d)) d = g.date;
    for (const e of H.ev) if (!e.done && (!d || e.d < d)) d = e.d;
    const nd = natNextDate(st); if (nd && (!d || nd < d)) d = nd;
    return d;
  }
  // 우천 순연 (10-4): 경기마다 한 번 굴린다. 두 팀 모두 비는 다음 날로 [기본값]
  function hwRain(st, d) {
    const H = st.hs, m = +d.slice(5, 7);
    for (const g of H.cal) {
      if (g.date !== d || g.sc || g.rainOk) continue;
      g.rainOk = 1;
      if (g.rule === 'star' || rng(st, 'rain|' + g.k)() >= HW.rain(m)) continue;
      let nd = addDays(d, 1);
      while (H.cal.some(x => x !== g && x.date === nd && [x.a, x.h].some(t => t === g.a || t === g.h))) nd = addDays(nd, 1);
      g.date = nd; g.pp = (g.pp || 0) + 1;
      if (hwMine(g)) cand(st, 'team', 40, { cat: '고교', from: '야구부 매니저', title: `☔ ${g.tour} ${hwName(st, g.a === 'HS' ? g.h : g.a)}전 우천 순연`, body: `비로 경기가 ${mdTxt(nd)}로 밀렸다. 선발 투수가 바뀔 수 있다.` });
    }
  }

  // ---------- 경기 결과를 월드에 남긴다 (기록·휴식·순위·대진) ----------
  const CK = { b: ['G', 'PA', 'AB', 'H', 'D', 'T', 'HR', 'BB', 'K', 'R', 'RBI', 'SB'], p: ['G', 'GS', 'outs', 'BF', 'H', 'ER', 'BB', 'K', 'HR', 'W', 'L', 'SV'] };
  function cAdd(map, id, s) {   // 저장용 압축 기록 { id: [타자 12칸, 투수 12칸] }
    const x = map[id] || (map[id] = [CK.b.map(() => 0), CK.p.map(() => 0)]);
    CK.b.forEach((k, i) => { x[0][i] += s.b[k] || 0; }); CK.p.forEach((k, i) => { x[1][i] += s.p[k] || 0; });
  }
  const cGet = x => { const s = T.emptyStat(); if (!x) return s; CK.b.forEach((k, i) => { s.b[k] = x[0][i]; }); CK.p.forEach((k, i) => { s.p[k] = x[1][i]; }); return s; };
  // 기여 점수 (WAR 대용 [기본값]): 타자 선형 가중치 − 아웃, 투수 이닝 가치 − 자책
  function hwVal(s) {
    const b = s.b, p = s.p, s1 = b.H - b.D - b.T - b.HR;
    const bv = b.PA ? 0.9 * s1 + 1.25 * b.D + 1.6 * b.T + 2.0 * b.HR + 0.7 * b.BB + 0.2 * b.SB - 0.27 * (b.AB - b.H) - 0.03 * b.PA : 0;
    const pv = p.outs ? p.outs * 0.2 - p.ER * 0.9 + p.K * 0.05 - p.BB * 0.1 : 0;
    return Math.round((bv + pv) * 10) / 10;
  }
  // 드래프트 스카우트 평가 (M8): 투구는 이닝이 적으면 90아웃(30이닝)어치로 환산해 본다 (최대 2배) — 고교 구원투수가 던진 이닝이 적다는 이유만으로 지명에서 빠지지 않게 [기본값]
  function drVal(s) {
    const p = s.p, pv = p.outs ? p.outs * 0.2 - p.ER * 0.9 + p.K * 0.05 - p.BB * 0.1 : 0, f = p.outs && p.outs < 90 ? 90 / Math.max(45, p.outs) : 1;
    return Math.round((hwVal(s) + pv * (f - 1)) * 10) / 10;
  }
  function hwRecord(st, g, box) {
    const H = st.hs; g.sc = box.sc.slice(); g.win = box.win || null; if (box.called) g.called = 1;
    if (g.rule === 'prac' || g.rule === 'star') return;
    const one = {}; T.addBox(one, box);
    const tk = g.tour;
    for (const id in one) { cAdd(H.ps, id, one[id]); cAdd(H.ts[tk] || (H.ts[tk] = {}), id, one[id]); }
    hwPitched(st, box, g.date);
    if (/^(주말리그|대학리그) /.test(tk)) {
      const L = H.lg[tk.split(' ')[1]], A = L[g.a], Hh = L[g.h];
      A[3] += g.sc[0]; A[4] += g.sc[1]; Hh[3] += g.sc[1]; Hh[4] += g.sc[0];
      if (!g.win) { A[2]++; Hh[2]++; } else if (g.win === g.a) { A[0]++; Hh[1]++; } else { Hh[0]++; A[1]++; }
    }
    if (g.ko) hwAdvance(st, g);
  }
  // 다른 학교 경기 (끝까지 한 번에)
  function hwSim(st, g) {
    const H = st.hs, y = H.year, i = H.cal.indexOf(g);
    const pool = id => id === 'ALL' ? allStarCol(st) : hwRoster(st, id, y).map(hsCopy);
    const away = hsSide(st, g.a, pool(g.a), i, g.date), home = hsSide(st, g.h, pool(g.h), i + 3, g.date);
    away.name = hwName(st, g.a); home.name = hwName(st, g.h);
    hwRecord(st, g, M.playGame(g.k, T.hash(st.seed + '|' + g.k), away, home, { rules: HW.rules[g.rule] }));
  }
  // 순위표 (동률: 승률 → 득실차 → 팀 ID, 10-8)
  function hwStand(st, half, reg) {
    const L = st.hs.lg[half];
    return st.hw.sch.filter(s => s.reg === reg).map(s => { const x = L[s.id]; return { id: s.id, w: x[0], l: x[1], t: x[2], rs: x[3], ra: x[4], pct: x[0] + x[1] ? x[0] / (x[0] + x[1]) : 0 }; })
      .sort((a, b) => b.pct - a.pct || (b.rs - b.ra) - (a.rs - a.ra) || (a.id < b.id ? -1 : 1));
  }

  // ---------- 전국대회 (토너먼트): 부전승은 상위 시드부터, 라운드는 2일 간격 ----------
  const rnName = n => n <= 2 ? '결승' : n <= 4 ? '준결승' : n <= 8 ? '8강' : n <= 16 ? '16강' : `${n}강`;
  function hwTourStart(st, name, ids, d0) {
    const H = st.hs, n = ids.length; let P = 1; while (P < n) P *= 2;
    const T0 = H.tours[name] = { n: name, ids: ids.slice(), alive: ids.slice(), byes: ids.slice(0, P - n), r: 0, size: P, d: d0, res: {}, done: false };
    hwRound(st, T0, ids.slice(P - n), d0);
    return T0;
  }
  function hwRound(st, T0, ids, d) {
    const H = st.hs, rn = rnName(T0.size / Math.pow(2, T0.r)), rule = T0.size / Math.pow(2, T0.r) > 4 ? 'early' : 'late';
    if (wdOf(d) === 6) d = addDays(d, 1);   // 토요일은 주말리그 날
    T0.cur = []; T0.d = d;
    for (let i = 0; i < ids.length / 2; i++) {
      const a = ids[i], h = ids[ids.length - 1 - i];
      const g = { k: `${H.year}|${T0.n}|${T0.r}|${i}`, date: d, tour: T0.n, rn, a, h, rule, ko: true };
      H.cal.push(g); T0.cur.push(g.k);
    }
  }
  function hwAdvance(st, g) {
    const H = st.hs, T0 = H.tours[g.tour]; if (!T0) return;
    const lose = g.win === g.a ? g.h : g.win === g.h ? g.a : null;
    if (!g.win) { g.win = (rng(st, 'tb|' + g.k)() < 0.5 ? g.a : g.h); }   // 무승부 한도까지 가면 추첨 [기본값]
    const loser = g.win === g.a ? g.h : g.a;
    T0.alive = T0.alive.filter(x => x !== loser);
    T0.res[loser] = g.rn === '결승' ? '준우승' : g.rn === '준결승' ? '4강' : g.rn;
    if (loser === 'HS') { H.out[g.tour] = true; cand(st, 'team', 30, { cat: '고교', title: `${g.tour} ${g.rn} 탈락`, body: `${hwName(st, g.win)}에 ${g.a === 'HS' ? g.sc[0] : g.sc[1]}-${g.a === 'HS' ? g.sc[1] : g.sc[0]}로 졌다. ${g.tour}은 여기까지.` }); }
    const cur = T0.cur.map(k => H.cal.find(x => x.k === k));
    if (cur.some(x => !x.sc)) return;
    const winners = (T0.r === 0 ? T0.byes : []).concat(cur.map(x => x.win));
    // 시드 순서를 유지한 채 다음 라운드
    const nx = T0.ids.filter(id => winners.indexOf(id) >= 0);
    if (nx.length === 1) return hwTourEnd(st, T0, nx[0], cur[0]);
    T0.r++; hwRound(st, T0, nx, addDays(cur.reduce((a, x) => x.date > a ? x.date : a, cur[0].date), 2));
  }
  function hwTourEnd(st, T0, champ, fin) {
    const H = st.hs; T0.done = true; T0.champ = champ; T0.res[champ] = '우승';
    if (/^전국체전 예선/.test(T0.n)) { delete H.ts[T0.n]; return; }
    const base = tourBase(T0.n);
    if (HW.natTours.indexOf(base) >= 0) for (const id in T0.res) H.pts[id] = (H.pts[id] || 0) + (HW.pts[T0.res[id]] || 0);
    if (base === '황금사자기' || base === '청룡기') st.hw.champ[base] = champ;
    if (champ === 'HS') { mail(st, { cat: '고교', from: '야구부 감독', title: `🏆 ${T0.n} 우승!`, body: `결승에서 ${hwName(st, fin.a === 'HS' ? fin.h : fin.a)}를 ${fin.a === 'HS' ? fin.sc[0] : fin.sc[1]}-${fin.a === 'HS' ? fin.sc[1] : fin.sc[0]}로 꺾었다.` }, true); st.awPend.push({ list: [`${H.year} ${T0.n} 우승`], cup: true }); log(st, `${H.year} ${T0.n} 우승`); }
    else cand(st, 'none', 35, { cat: '고교', title: `${T0.n} 우승: ${hwName(st, champ)}`, body: `결승 ${hwName(st, fin.a)} ${fin.sc[0]}-${fin.sc[1]} ${hwName(st, fin.h)}.${T0.res.HS ? `\n${schName(st)}: ${T0.res.HS}` : ''}` });
    hwTourAwards(st, T0); delete H.ts[T0.n];   // 시상이 끝난 대회 기록은 저장하지 않는다 (통산은 ps)
  }
  // 대회 출전권 (10-3 · 10-8): 권역 1위는 양쪽, A권역은 짝수 순위 → 황금사자기, B권역은 홀수 순위 → 황금사자기 [기본값: 2026 사례의 두 묶음]
  function hwQualify(st, how) {
    const H = st.hs, st1 = r => hwStand(st, '전반기', r).map(x => x.id), st2 = r => hwStand(st, '후반기', r).map(x => x.id);
    const all = st.hw.sch.map(s => s.id);
    const seedBy = ids => ids.slice().sort((a, b) => (H.pts[b] || 0) - (H.pts[a] || 0) || hwSch(st, b).base - hwSch(st, a).base);
    if (how === 'all') return seedBy(all);
    if (how === 'gold' || how === 'blue') {
      const out = [];
      for (let r = 0; r < 2; r++) st1(r).forEach((id, i) => { const rank = i + 1; if (rank === 1) out.push(id); else { const even = rank % 2 === 0, gold = r === 0 ? even : !even; if ((how === 'gold') === gold) out.push(id); } });
      const pc = st.hw.champ[how === 'gold' ? '황금사자기' : '청룡기']; if (pc && out.indexOf(pc) < 0) out.push(pc);   // 전년도 우승팀
      return out;
    }
    if (how === 'pres') { const T0 = H.tours['이마트배'], qf = T0 ? Object.keys(T0.res).filter(id => ['우승', '준우승', '4강', '8강'].indexOf(T0.res[id]) >= 0) : []; const set = new Set(qf); for (let r = 0; r < 2; r++) st2(r).slice(0, 2).forEach(id => set.add(id)); return seedBy([...set]); }
    if (how === 'top4') { const tot = id => ['전반기', '후반기'].reduce((a, h) => a + H.lg[h][id][0] - H.lg[h][id][1] * 0.999, 0); return st.hw.sch.map(s => s.id).sort((a, b) => tot(b) - tot(a)).slice(0, 4); }
    if (how === 'inv') return Object.keys(H.pts).sort((a, b) => H.pts[b] - H.pts[a] || (a < b ? -1 : 1)).slice(0, 4);
    return all;
  }
  // 소식함: "황금사자기 출전 확정 · 청룡기 미출전" (10-3)
  function hwQualMail(st) {
    const H = st.hs, g = hwQualify(st, 'gold'), b = hwQualify(st, 'blue'), me = st.hw.sch[0];
    const rk = hwStand(st, '전반기', me.reg).findIndex(x => x.id === 'HS') + 1;
    const t = `${g.indexOf('HS') >= 0 ? '황금사자기 출전 확정' : '황금사자기 미출전'} · ${b.indexOf('HS') >= 0 ? '청룡기 출전 확정' : '청룡기 미출전'}`;
    mail(st, { cat: '고교', from: '야구부 감독', title: `📋 ${t}`, body: `주말리그 전반기 ${HW.reg[me.reg]} ${rk}위.\n${t}.\n\n${HW.reg[me.reg]} 순위\n${hwStand(st, '전반기', me.reg).map((x, i) => `${i + 1}. ${hwName(st, x.id)} ${x.w}승 ${x.l}패${x.t ? ` ${x.t}무` : ''}`).join('\n')}` }, true);
  }
  // 날짜가 되면 일어나는 일
  function hwEvent(st, e) {
    const H = st.hs;
    if (e.k === 'tour') {
      if (e.how === 'reg') { for (let r = 0; r < 2; r++) hwTourStart(st, `전국체전 예선 ${HW.reg[r]}`, hwStand(st, '후반기', r).map(x => x.id), e.d); }
      else if (e.how === 'fin') { const ids = [0, 1].map(r => (H.tours[`전국체전 예선 ${HW.reg[r]}`] || {}).champ).filter(Boolean); if (ids.length === 2) hwTourStart(st, '전국체전', ids, e.d); }
      else hwTourStart(st, e.t, hwQualify(st, e.how), e.d);
      const mine = Object.values(H.tours).find(T0 => T0.d === e.d && T0.ids.indexOf('HS') >= 0 && T0.r === 0 && !T0.told);
      if (mine) { mine.told = 1; const g = hsNext(st); mail(st, { cat: '고교', from: '야구부 감독', title: `🏟️ ${mine.n} 개막`, body: `${dTxt(e.d)}, ${mine.n}이 시작된다. 참가 ${mine.ids.length}개교.${mine.byes.indexOf('HS') >= 0 ? '\n상위 시드라 첫 라운드는 부전승.' : ''}${g ? `\n첫 상대는 ${hwName(st, g.a === 'HS' ? g.h : g.a)} (${mdTxt(g.date)}).` : ''}` }, true); return H.i > 0 ? 'break' : false; }
      if (['이마트배', '황금사자기', '청룡기', '대통령배', '봉황대기', '가을 챔피언십'].indexOf(e.t) >= 0) cand(st, 'none', 32, { cat: '고교', title: `${e.t} 미출전`, body: `${schName(st)}은(는) ${e.t} 출전권을 얻지 못했다. 대회는 그대로 진행된다.` });
      return false;
    }
    if (e.k === 'lgEnd') { hwLeagueAwards(st, e.half); if (e.half === '전반기' && !H.col) hwQualMail(st); return st.awPend.length ? 'stop' : false; }
    if (e.k === 'allstar') return hwAllStar(st);
    if (e.k === 'yearAw') return hwYearAwards(st);
    if (e.k === 'end') return hsYearEnd(st);
    if (EV_HOOK[e.k]) return EV_HOOK[e.k](st, e);
    return false;
  }
  const EV_HOOK = {};   // 대표팀·드래프트 모듈이 여기에 사건을 단다

  // ---------- 고교 vs 대학 올스타전 (10-2, 6월): 개인 발탁 ----------
  function allStarCol(st) {
    const out = [], y = st.hs.year;
    HW.cohort.concat(HW.cohort).forEach((kind, i) => {
      const id = `C:${y}:${i}`, pos = kind === 'IF' ? ['SS', '2B', '3B', '1B'][i % 4] : kind === 'OF' ? ['CF', 'LF', 'RF'][i % 3] : kind;
      const p = T.genPlayer(rng(st, 'col|' + id), 'H' + id, pos, 50 + gauss(rng(st, 'colt|' + id)) * 2, { star: false }); p.age = 21; out.push(hsCopy(p));
    });
    return out;
  }
  function hwAllStar(st) {
    const H = st.hs, pool = [];
    for (const s of st.hw.sch) for (const p of hwRoster(st, s.id, H.year)) pool.push({ p, v: hwVal(cGet(H.ps[p.id])) + M.dispOvr(p.r, p.pos) * 0.1 });
    const meV = hwVal(cGet(H.ps.ME)) + M.dispOvr(st.me.r, st.me.pos) * 0.1; pool.push({ p: lifeP(st), v: meV, me: 1 });
    const pick = [];
    for (const [pos, n] of [['SP', 3], ['RP', 3], ['C', 2], ['1B', 1], ['2B', 1], ['3B', 1], ['SS', 2], ['LF', 1], ['CF', 2], ['RF', 1]]) pool.filter(x => x.p.pos === pos).sort((a, b) => b.v - a.v).slice(0, n).forEach(x => pick.push(x));
    const meIn = pick.some(x => x.me);
    H.star = { ids: pick.map(x => x.p.id) };
    const g = { k: `${H.year}|올스타`, date: addDays(H.ev.find(x => x.k === 'allstar').d, 0), tour: '고교 vs 대학 올스타전', rn: '', a: 'ALL', h: 'STAR', rule: 'star' };
    const away = hsSide(st, 'ALL', allStarCol(st), 0, g.date), home = hsSide(st, 'STAR', pick.map(x => hsCopy(x.p)), 0, g.date);
    away.name = '대학 올스타'; home.name = '고교 올스타'; away.can = home.can = () => true;
    const box = M.playGame(g.k, T.hash(st.seed + '|' + g.k), away, home, { rules: HW.rules.star });
    g.sc = box.sc; g.win = box.win; H.star.sc = box.sc;
    const one = {}; T.addBox(one, box); const my = one.ME;
    if (my) { H.star.me = statLine(my); addStat(H.prac, my); }
    if (meIn) { mail(st, { cat: '고교', from: '대한야구소프트볼협회', title: `⭐ 고교 vs 대학 올스타 발탁`, body: `${st.me.name}이(가) 고교 올스타로 뽑혔다. 프로 구장에서 열린 경기는 고교 ${box.sc[1]} - ${box.sc[0]} 대학.${my ? `\n내 기록: ${statLine(my)}` : ''}` }, true); log(st, `${H.year} 고교 vs 대학 올스타 발탁`); }
    else cand(st, 'none', 30, { cat: '고교', title: `고교 vs 대학 올스타전: 고교 ${box.sc[1]} - ${box.sc[0]} 대학`, body: `발탁 명단: ${pick.slice(0, 8).map(x => x.p.name + '(' + hwName(st, x.p.sch) + ')').join(', ')} 외.` });
    return false;
  }

  // ================================================================
  // 고교 시상 (12-2): 주말리그 권역 부문상 · 전국대회 MVP/감투상/기록상 · 연말 시상
  // ================================================================
  const avgOf = s => s.b.AB ? s.b.H / s.b.AB : 0;
  const tbOf = s => s.b.H + s.b.D + 2 * s.b.T + 3 * s.b.HR;
  function hwWho(st, id) { if (id === 'ME') return { name: st.me.name, sch: 'HS', pos: st.me.pos }; const p = hwPlayer(st, id); return p ? { name: p.name, sch: p.sch, pos: p.pos } : { name: id, sch: '', pos: '' }; }
  const whoTxt = (st, id) => { const w = hwWho(st, id); return `${w.name}(${hwName(st, w.sch)})`; };
  // 받은 상 처리: 내 상은 메일 + 시상 연출(멈춤), 남의 상은 소식
  function hwGive(st, list, title, from) {
    const H = st.hs, mine = list.filter(a => a.id === 'ME');
    for (const a of mine) { H.aw.push(a.aw); log(st, `${H.year} ${a.aw}`); }
    if (mine.length) {
      st.awPend.push({ list: mine.map(a => a.aw) });
      mail(st, { cat: '시상', from: from || '대한야구소프트볼협회', title: `🏅 ${mine.map(a => a.aw).join(' · ')}`, body: `${st.me.name}이(가) ${mine.map(a => a.aw).join(', ')}을(를) 받았다.\n\n${mine.map(a => `· ${a.aw}: ${a.why}`).join('\n')}` }, true);
    }
    const rest = list.filter(a => a.id !== 'ME');
    if (rest.length) cand(st, mine.length ? 'me' : 'none', mine.length ? 0 : 34, { cat: '시상', title: title, body: list.map(a => `· ${a.aw}: ${a.id === 'ME' ? st.me.name + ' (나)' : whoTxt(st, a.id)} — ${a.why}`).join('\n') });
  }
  // 기록 1위 (동률은 모두 수상 — 대회 기록상은 중복 수상 허용)
  function topBy(map, f, min) { let best = null, ids = []; for (const id in map) { const s = cGet(map[id]); if (min && !min(s)) continue; const v = f(s); if (v <= 0) continue; if (best === null || v > best) { best = v; ids = [id]; } else if (v === best) ids.push(id); } return { v: best, ids }; }
  function hwLeagueAwards(st, half) {
    const H = st.hs, map = H.ts[LGN(st) + ' ' + half] || {}, list = [];
    for (let r = 0; r < 2; r++) {
      const inR = {}; for (const id in map) { const w = hwWho(st, id); if (w.sch && hwSch(st, w.sch).reg === r) inR[id] = map[id]; }
      // 타격상: 14타석 이상 최고 타율. 동률은 타석·타수·타점·루타·홈런 순 (12-1)
      const q = Object.keys(inR).map(id => ({ id, s: cGet(inR[id]) })).filter(x => x.s.b.PA >= HW.leagueAw.pa)
        .sort((a, b) => avgOf(b.s) - avgOf(a.s) || b.s.b.PA - a.s.b.PA || b.s.b.AB - a.s.b.AB || b.s.b.RBI - a.s.b.RBI || tbOf(b.s) - tbOf(a.s) || b.s.b.HR - a.s.b.HR);
      if (q[0]) list.push({ id: q[0].id, aw: `${LGN(st)} ${half} ${REGN(st, r)} 타격상`, why: `타율 ${avg3(q[0].s.b.H, q[0].s.b.AB)} (${q[0].s.b.PA}타석)` });
      const hr = topBy(inR, s => s.b.HR); for (const id of hr.ids) list.push({ id, aw: `${LGN(st)} ${half} ${REGN(st, r)} 홈런상`, why: `${hr.v}홈런` });
      const rbi = topBy(inR, s => s.b.RBI); for (const id of rbi.ids) list.push({ id, aw: `${LGN(st)} ${half} ${REGN(st, r)} 타점상`, why: `${rbi.v}타점` });
    }
    hwGive(st, list, `${LGN(st)} ${half} 부문상`);
    delete H.ts[LGN(st) + ' ' + half];
  }
  function hwTourAwards(st, T0) {
    const H = st.hs, map = H.ts[T0.n] || {}, list = [];
    const teamOf = id => id === 'ME' ? 'HS' : (hwWho(st, id).sch);
    const best = sch => Object.keys(map).filter(id => teamOf(id) === sch).map(id => ({ id, v: hwVal(cGet(map[id])) })).sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1))[0];
    const ru = Object.keys(T0.res).find(id => T0.res[id] === '준우승');
    const mvp = best(T0.champ); if (mvp) list.push({ id: mvp.id, aw: `${T0.n} MVP`, why: `우승팀 ${hwName(st, T0.champ)} 최고 기여 ${statLine(cGet(map[mvp.id]))}` });
    const gt = ru && best(ru); if (gt) list.push({ id: gt.id, aw: `${T0.n} 감투상`, why: `준우승팀 ${hwName(st, ru)} 최고 기여 ${statLine(cGet(map[gt.id]))}` });
    const pit = Object.keys(map).map(id => ({ id, s: cGet(map[id]) })).filter(x => x.s.p.outs >= 9).sort((a, b) => hwVal(b.s) - hwVal(a.s))[0];
    if (pit) list.push({ id: pit.id, aw: `${T0.n} 우수투수상`, why: statLine({ b: {}, p: pit.s.p }) });
    for (const [k, nm, u] of [['RBI', '타점상', '타점'], ['H', '안타상', '안타'], ['R', '득점상', '득점'], ['HR', '홈런상', '홈런'], ['SB', '도루상', '도루']]) { const t = topBy(map, s => s.b[k]); if (t.ids.length <= 3) for (const id of t.ids) list.push({ id, aw: `${T0.n} ${nm}`, why: `${t.v}${u}` }); }
    hwGive(st, list, `${T0.n} 시상`);
  }
  // 투표 (12-1 VOTE): 후보 점수 상위 N명 → 점수 + 난수 ±5%
  function hwVote(st, tag, cands, n) { const R = rng(st, 'vote|' + tag); return cands.slice(0, n || 5).map(x => Object.assign({}, x, { vote: x.v * (1 + (R() - 0.5) * 0.1) })).sort((a, b) => b.vote - a.vote); }
  function hwYearAwards(st) {
    const H = st.hs, map = H.ps, all = Object.keys(map).map(id => ({ id, s: cGet(map[id]), w: hwWho(st, id) })).map(x => Object.assign(x, { v: hwVal(x.s) })), list = [];
    const ym = all.filter(x => x.s.b.G >= (H.col ? 10 : HW.yearAw.g) && x.s.b.PA >= (H.col ? 40 : HW.yearAw.pa)).sort((a, b) => avgOf(b.s) - avgOf(a.s) || b.s.b.PA - a.s.b.PA);
    if (ym[0]) list.push({ id: ym[0].id, aw: '이영민 타격상', why: `타율 ${avg3(ym[0].s.b.H, ym[0].s.b.AB)} · ${ym[0].s.b.G}경기 ${ym[0].s.b.PA}타석` });
    const pc = hwVote(st, 'cdw' + H.year, all.filter(x => isP(x.w.pos) && x.s.p.outs > 0).sort((a, b) => b.v - a.v));
    if (pc[0]) list.push({ id: pc[0].id, aw: '고교 최동원상', why: `스카우트 투표 1위 · ${statLine({ b: {}, p: pc[0].s.p })}` });
    const cc = all.filter(x => x.w.pos === 'C').sort((a, b) => b.v - a.v);
    if (cc[0]) list.push({ id: cc[0].id, aw: '이만수 포수상', why: statLine({ b: cc[0].s.b, p: {} }) });
    const hr = topBy(map, s => s.b.HR); for (const id of hr.ids.slice(0, 2)) list.push({ id, aw: '고교 홈런상', why: `${hr.v}홈런` });
    const mv = hwVote(st, 'mvp' + H.year, all.slice().sort((a, b) => b.v - a.v));
    if (mv[0]) list.push({ id: mv[0].id, aw: '일구회 고교야구 MVP', why: `기자 투표 1위 · ${statLine(mv[0].s)}` });
    if (H.col) { list.length = 0; if (ym[0]) list.push({ id: ym[0].id, aw: '대학야구 타격상', why: `타율 ${avg3(ym[0].s.b.H, ym[0].s.b.AB)}` }); if (mv[0]) list.push({ id: mv[0].id, aw: '대학야구 올해의 선수', why: statLine(mv[0].s) }); }
    H.yearAw = list.map(a => ({ id: a.id, aw: a.aw, why: a.why, name: a.id === 'ME' ? st.me.name : whoTxt(st, a.id) }));
    hwGive(st, list, `${H.year} 연말 고교 시상식`, '연말 고교 시상식');
    return st.awPend.length ? 'stop' : false;
  }
  // ---------- 내 학교 경기 (9-2 기용 → 출전 명단) ----------
  function hsPrep(st) {
    const H = st.hs, g = hsNext(st), me = st.me, y = H.year;
    const mi = g.h === 'HS' ? 1 : 0, oid = mi ? g.a : g.h;
    const rest = st.restUntil && st.restUntil >= g.date;
    let u = st.natl && st.natl.away ? { start: false, slot: slotOf(me.pos), why: '대표팀 소집 중 (학교 명단 제외)', out: true }
      : rest ? { start: false, slot: slotOf(me.pos), why: '휴식 (요청)' } : todayUse(st, { idx: H.i });
    if (u.start && u.slot === 'SP' && !(st.trial && trialReady(st)) && H.i % 4 !== H.spSlot) u = { start: false, slot: 'SP', why: '선발 로테이션 (오늘은 쉬는 날)' };
    if (isP(u.slot) && !u.out && !hwCan(st, 'ME', g.date)) u = { start: false, slot: u.slot, why: `의무 휴식 (다음 등판 가능 ${mdTxt(st.hw.rest.ME.next)})` };
    const start = u.start, slot = u.slot;
    let mine = hwRoster(st, 'HS', y).slice();
    if (start) { const j = mine.findIndex(p => p.pos === (isP(slot) ? me.pos : slot)); if (j >= 0) mine.splice(j, 1); mine.push(lifeP(st)); }
    mine = mine.map(hsCopy);
    const opp = hwRoster(st, oid, y).map(hsCopy);
    const my = hsSide(st, 'HS', mine, H.i, g.date), op = hsSide(st, oid, opp, H.cal.indexOf(g) + 3, g.date);
    if (start && !isP(slot)) {   // 타자: 오늘 맡은 자리(없으면 지명타자 칸)에 넣는다
      const m = mine.find(p => p.id === 'ME'), i = my.order.findIndex(o => o.p.id === 'ME');
      let j = my.order.findIndex(o => o.slot === slot); if (j < 0) j = my.order.findIndex(o => o.slot === 'DH'); if (j < 0) j = 8;
      if (i >= 0 && i !== j) my.order[i] = my.order[j];
      my.order[j] = { p: T.slotPlayer(m, my.order[j].slot), slot: my.order[j].slot };
    }
    if (start && slot === 'SP') my.sp = mine.find(p => p.id === 'ME');
    if (start && slot === 'RP') { const m = mine.find(p => p.id === 'ME'); my.pen.SU = [m].concat(my.pen.SU.filter(p => p.id !== 'ME')); }
    const benchMe = !start && !u.out && !isP(me.pos) && !rest;   // 벤치 대기: 대타·대수비로 나갈 수 있다
    if (benchMe) my.bench.unshift(hsCopy(lifeP(st)));
    my.name = schName(st); op.name = hwName(st, oid);
    const names = { ME: me.name }; for (const p of mine.concat(opp)) names[p.id] = p.name;
    const bi = my.order.findIndex(o => o.p.id === 'ME');
    const role = u.out ? '대회 명단 제외' : !start ? (benchMe ? '벤치 대기 (대타·대수비)' : '벤치 대기') : bi >= 0 ? `${bi + 1}번 ${POS_KO[my.order[bi].slot] || my.order[bi].slot} 선발` : my.sp && my.sp.id === 'ME' ? '선발 등판' : slot === 'RP' ? '불펜 대기 (승부처 등판)' : '불펜 대기';
    return { g, H, start, slot: bi >= 0 ? my.order[bi].slot : slot, why: u.why, role, away: mi ? op : my, home: mi ? my : op, mi, oppName: op.name, names, id: g.k, seed: T.hash(st.seed + '|' + g.k), rules: HW.rules[g.rule] };
  }
  // 고교 경기 끝: 월드 기록 → 내 기록·크레딧·소식 (10-6 경기 유형: 공식전 / 연습경기)
  function hsAfter(st, P, box) {
    pvGame(st, box);
    const H = P.H, g = P.g, me = st.me, mi = P.mi, prac = g.rule === 'prac';
    hwRecord(st, g, box);
    const one = {}; T.addBox(one, box);
    const my = one.ME; if (my) { addStat(prac ? H.prac : H.stat, my); creditGame(st, H.col ? 'col' : 'hs', my, P.slot); }
    if (!prac) drObserve(st, g, my, /대통령배|봉황대기|왕중왕전/.test(g.tour) || (g.ko && g.rn === '결승'));
    const won = box.win === 'HS', tie = box.win == null; if (!prac && !tie) H.wl[won ? 0 : 1]++;
    const sc = [box.sc[mi], box.sc[1 - mi]];
    if (my) gameNews(st, my, `${g.tour} vs ${P.oppName}`, 'hs');
    if (!prac && !H.started && my && (my.b.PA >= 3 || my.p.GS)) { H.started = true; cand(st, 'me', H.grade === 1 ? 20 : 8, { cat: '구단', from: '야구부 감독', title: `${me.name}, 선발 출전`, body: `${g.tour} ${P.oppName}전에 선발로 나섰다. ${statLine(my)}` }); }
    if (prac && my && my.b.HR && !(H.mem || []).length) { H.mem = [`${H.year} 겨울 연습경기 첫 홈런 (${P.oppName}전)`]; cand(st, 'me', 10, { cat: '고교', title: '겨울 연습경기 홈런', body: `${P.oppName}과의 연습경기에서 홈런을 쳤다. 공식 기록은 아니지만 추억으로 남는다.` }); }
    const how = P.role === '대회 명단 제외' ? '명단 제외' : P.start ? '선발' : my ? '교체 출전' : '벤치 (미출전)';
    (H.glog || (H.glog = [])).push([g.date, g.tour + (g.rn ? ' ' + g.rn : ''), P.oppName, sc.join('-'), tie ? 'T' : won ? 'W' : 'L', how, my ? statLine(my) : '', prac ? 1 : 0, g.called ? 1 : 0]);
    recentAdd(st, { date: g.date, lv: g.tour, opp: P.oppName, home: mi === 1, sc, res: tie ? 'T' : won ? 'W' : 'L', line: my ? statLine(my) : P.role === '대회 명단 제외' ? '명단 제외' : '출전 없음', box, names: P.names }, prac ? '연습경기' : H.col ? '대학' : '고교', my);
    trialTick(st, my, P.slot, P.id); afterPlay(st, my, isP(P.slot) ? null : P.slot, box); if (my && (my.b.PA || my.p.outs)) st.lastPlay = g.date;
    if (!prac) H.i++;
  }
  function hsDay(st, o) {
    const H = st.hs; if (H.ended) return hsGraduate(st);
    const d = hwNextDate(st);
    if (!d) return hsYearEnd(st);
    if (weekKey(d) !== st.wk) { st.date = d; plgSync(st); weekTurn(st); return "week"; }   // 새 주: 경기 전에 지난주 정리
    st.date = d; plgSync(st);   // 173차 프로 리그도 오늘까지
    for (const e of H.ev) if (e.d === d && !e.done) { e.done = 1; const r = hwEvent(st, e); if (r) return r; }
    if (st.hs !== H) return 'stop';
    { const r = natCatchUp(st, d, o); if (r) return r; }
    hwRain(st, d);
    for (const g of H.cal.slice()) if (g.date === d && !g.sc && !hwMine(g)) hwSim(st, g);   // 다른 학교 경기 먼저
    hwRestPrune(st, d);
    const mg = H.cal.find(g => g.date === d && !g.sc && hwMine(g));
    if (!mg) return true;
    trainDay(st); reqDaily(st); mgrInitiative(st);
    const imp = hsImportant(st, mg);
    if (o && o.stop && !(st.pend && st.pend.skip) && (o.stop === 'all' || imp)) { const P = hsPrep(st); st.pend = { date: d, kind: 'hs', title: `${mg.tour}${mg.rn ? ' ' + mg.rn : ''}`, a: P.away.name, h: P.home.name, role: P.role, why: P.why, start: P.start, imp }; return 'game'; }
    const P = hsPrep(st), g0 = M.createGame(P.id, P.seed, P.away, P.home, { mine: P.mi, rules: P.rules }), rec = [];
    autoDrive(st, g0, rec); hsAfter(st, P, g0.v.box); reviewFrom(st, g0, rec, P.oppName, mg.tour);
    st.pend = null; delete st.lvJ;
    return true;
  }
  function hsImportant(st, g) { const H = st.hs; if (g.rule === 'prac') return ''; return H.i === 0 ? '시즌 첫 경기' : g.ko && g.rn === '결승' ? '결승' : g.ko && g.rn === '준결승' ? '준결승' : ''; }
  function hsYearEnd(st) {
    const H = st.hs, me = st.me;
    st.hist.push({ year: H.year, age: me.age, lv: H.col ? `대${H.grade}` : `고${H.grade}`, team: schName(st), s: H.stat, wl: H.wl.slice(), ovr: ovrD(me), oi: Math.round(ovrI(me)), aw: H.aw.slice() });
    flushWeek(st, null);
    const fin = Object.values(H.tours).filter(T0 => T0.res.HS && !/예선/.test(T0.n)).map(T0 => `${T0.n} ${T0.res.HS}`);
    mail(st, { cat: '고교', from: '야구부 감독', title: `${gradeTxt(st)} 시즌 정리`, body: `팀 ${H.wl[0]}승 ${H.wl[1]}패.${fin.length ? `\n대회: ${fin.join(' · ')}` : ''}\n내 성적: ${statLine(H.stat) || '출전 없음'}${H.aw.length ? `\n수상: ${H.aw.join(', ')}` : ''}\n현재 OVR ${ovrD(me)}.${H.grade < (H.col ? 4 : 3) ? `\n겨울 동계 훈련으로 크레딧 ${B.winter}을 받았다.` : ''}` }, true);
    st.credit = r2(st.credit + (H.col ? B.colWinter : B.winter)); autoInvest(st, true);   // 동계 훈련 [기본값]
    if (H.grade < (H.col ? 4 : 3)) {
      ageUp(st);
      st.hs = H.col ? newColYear(st, H.grade + 1) : newHsYear(st, H.grade + 1); st.date = hwNextDate(st); st.wk = weekKey(st.date);
      st.grant = null; st.trial = null; st.mgr = null; st.mon = null;   // 새 학년: 명단이 바뀌므로 역할을 다시 정한다
      return 'stop';
    }
    H.ended = true;
    return hsGraduate(st);
  }

  // ---------- 화면 조각 (S13 고교 리그 · 홈) ----------
  function hsSchedList(st) {
    const H = st.hs;
    return H.cal.filter(hwMine).slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0).map(g => ({ date: g.date, opp: hwName(st, g.a === 'HS' ? g.h : g.a), home: g.h === 'HS', label: g.tour + (g.rn ? ' ' + g.rn : '') + (g.pp ? ' (순연)' : ''), sc: g.sc ? (g.a === 'HS' ? g.sc : [g.sc[1], g.sc[0]]) : null }));
  }

  // 시상 레이스 (12-4): 권역 타격상 — 규정 타석까지 남은 수와 1위 타율
  function raceCard(st) {
    const H = st.hs; if (isP(st.me.pos)) return '';
    const half = ['전반기', '후반기'].find(h => { const gs = H.cal.filter(g => g.tour === '주말리그 ' + h); return gs.some(g => g.sc) && gs.some(g => !g.sc); }); if (!half) return '';
    const map = H.ts[LGN(st) + ' ' + half] || {}, reg = st.hw.sch[0].reg, me = cGet(map.ME); if (!me.b.PA) return '';
    const q = Object.keys(map).filter(id => id !== 'ME' && (hwWho(st, id).sch === 'HS' || hwSch(st, hwWho(st, id).sch).reg === reg)).map(id => cGet(map[id])).filter(s => s.b.PA >= HW.leagueAw.pa).sort((a, b) => avgOf(b) - avgOf(a));
    const left = H.cal.filter(g => g.tour === LGN(st) + ' ' + half && !g.sc && hwMine(g)).length, need = Math.max(0, HW.leagueAw.pa - me.b.PA), lead = q[0] ? avgOf(q[0]) : 0;
    if (avgOf(me) < lead - 0.05) return '';
    return `<div class="panel l-race"><h3>🏅 ${half} ${REGN(st, reg)} 타격상 레이스</h3><div class="small">내 타율 <b>${avg3(me.b.H, me.b.AB)}</b> · 규정 타석 ${me.b.PA}/${HW.leagueAw.pa} · 남은 경기 ${left}</div><div class="small">규정 충족 선수 1위 ${q[0] ? avg3(q[0].b.H, q[0].b.AB) : '없음'}${need ? ` · ${need}타석 더 서야 후보` : ' · 후보 자격 충족'}</div>
      <div class="row" style="gap:6px;margin-top:6px">${need ? '<button class="btn small" data-act="l-req" data-v="start">감독에게 출전 기회 요청</button>' : ''}<button class="btn small" data-act="l-tab" data-v="league">타격 순위 보기</button></div></div>`;
  }
  function hsLeagueTab(st) {
    const H = st.hs, me = st.hw.sch[0], sub = UI.hsSub || 'lg';
    const tabs = [['lg', LGN(st)], ['tour', H.col ? '대학 대회' : '전국대회'], ['rec', '기록'], ['aw', '시상'], ['my', '내 경기'], ['dr', '드래프트']];
    if (sub === 'dr') { UI.hsSub = 'lg'; UI.page = 'draft'; return viewDraft(st); }
    const head = `<div class="l-subt">${tabs.map(([k, t]) => `<button class="${sub === k ? 'on' : ''}" data-act="l-hsub" data-v="${k}">${t}</button>`).join('')}</div>`;
    let body = '';
    if (sub === 'lg') body = ['전반기', '후반기'].map(half => (H.col ? [0] : [0, 1]).map(r => `<div class="panel"><h3>${LGN(st)} ${half} ${REGN(st, r)}</h3><table class="lg"><tr><th></th><th>학교</th><th>경기</th><th>승</th><th>무</th><th>패</th><th>득실</th></tr>${hwStand(st, half, r).map((x, i) => `<tr class="${x.id === 'HS' ? 'me' : ''}"><td>${i + 1}</td><td><button class="l-link" data-act="l-team" data-k="hs" data-v="${x.id}">${esc(hwName(st, x.id))}</button></td><td>${x.w + x.t + x.l}</td><td>${x.w}</td><td>${x.t}</td><td>${x.l}</td><td>${x.rs - x.ra >= 0 ? '+' : ''}${x.rs - x.ra}</td></tr>`).join('')}</table></div>`).join('')).join('') + `<div class="small muted">순위 동률: 승률 → 득실차 → 학교 순. 전반기 1위는 황금사자기·청룡기 모두, ${HW.reg[0]}은 짝수 순위 · ${HW.reg[1]}은 홀수 순위가 황금사자기로 간다.</div>`;
    if (sub === 'tour') body = (H.col ? [['대학 왕중왕전']] : HW.tours).map(([n]) => n).flatMap(n => n === '전국체전 예선' ? HW.reg.map(r => `${n} ${r}`) : [n]).map(n => {
      const T0 = H.tours[n]; if (!T0) return `<div class="l-hrow small"><b>${esc(n)}</b> · 예정</div>`;
      const gs = H.cal.filter(g => g.tour === n), rows = gs.map(g => `<div class="tiny">${mdTxt(g.date)} ${esc(g.rn)} ${g.a === 'HS' || g.h === 'HS' ? '<b>' : ''}${esc(hwName(st, g.a))} ${g.sc ? `${g.sc[0]}-${g.sc[1]}` : 'vs'} ${esc(hwName(st, g.h))}${g.a === 'HS' || g.h === 'HS' ? '</b>' : ''}${g.called ? ' (콜드)' : ''}</div>`).join('');
      return `<div class="panel"><h3>${esc(n)} <span class="small muted">${T0.ids.length}개교${T0.done ? ` · 우승 ${esc(hwName(st, T0.champ))}` : ' · 진행 중'}${T0.ids.indexOf('HS') < 0 ? ' · 미출전' : T0.res.HS ? ` · 우리 ${T0.res.HS}` : ''}</span></h3>${rows}</div>`;
    }).join('');
    if (sub === 'rec') {
      const all = Object.keys(H.ps).map(id => ({ id, s: cGet(H.ps[id]) }));
      const tbl = (t, list, f) => `<div class="panel"><h3>${t}</h3>${list.slice(0, 10).map((x, i) => `<div class="l-hrow small${x.id === 'ME' ? ' me' : ''}">${i + 1}. ${esc(x.id === 'ME' ? st.me.name : hwWho(st, x.id).name)} <span class="muted">${esc(hwName(st, hwWho(st, x.id).sch))}</span> · <b>${f(x.s)}</b></div>`).join('') || '<div class="small muted">기록 없음</div>'}</div>`;
      const ql = all.filter(x => x.s.b.PA >= Math.max(10, H.i * 2.5));
      body = tbl(`타율 (규정 ${Math.max(10, Math.round(H.i * 2.5))}타석)`, ql.sort((a, b) => avgOf(b.s) - avgOf(a.s)), s => avg3(s.b.H, s.b.AB))
        + tbl('홈런', all.slice().sort((a, b) => b.s.b.HR - a.s.b.HR), s => s.b.HR) + tbl('타점', all.slice().sort((a, b) => b.s.b.RBI - a.s.b.RBI), s => s.b.RBI)
        + tbl('탈삼진', all.slice().sort((a, b) => b.s.p.K - a.s.p.K), s => s.p.K) + tbl('평균자책 (15이닝)', all.filter(x => x.s.p.outs >= 45).sort((a, b) => a.s.p.ER / a.s.p.outs - b.s.p.ER / b.s.p.outs), s => (s.p.ER * 27 / s.p.outs).toFixed(2));
    }
    if (sub === 'aw') {
      const got = [];
      for (const m of st.mail) if (m.cat === '시상' && m.date && m.date.slice(0, 4) === String(H.year)) got.push(m);
      for (const m of st.cand) if (m.cat === '시상' && m.date && m.date.slice(0, 4) === String(H.year)) got.push(m);
      body = `<div class="panel"><h3>${H.year} 내 수상</h3><div class="small">${H.aw.length ? H.aw.map(esc).join('<br>') : '아직 없음'}</div></div>${H.yearAw ? `<div class="panel"><h3>연말 고교 시상식</h3>${H.yearAw.map(a => `<div class="l-hrow small${a.id === 'ME' ? ' me' : ''}"><b>${esc(a.aw)}</b> · ${esc(a.name)} <span class="muted">${esc(a.why)}</span></div>`).join('')}</div>` : ''}${got.map(m => `<div class="panel"><h3>${esc(m.title)}</h3><div class="small" style="white-space:pre-line">${esc(m.body)}</div></div>`).join('')}${H.star ? `<div class="panel"><h3>고교 vs 대학 올스타전</h3><div class="small">고교 ${H.star.sc[1]} - ${H.star.sc[0]} 대학${H.star.ids.indexOf('ME') >= 0 ? ` · 나 발탁 (${esc(H.star.me || '출전 없음')})` : ''}</div></div>` : ''}`;
    }
    if (sub === 'my') body = `<div class="panel"><h3>${schName(st)} 경기 기록 (${H.year})</h3>${(H.glog || []).slice().reverse().map(r => `<div class="l-hrow small">${mdTxt(r[0])} ${r[7] ? '<span class="muted">[연습]</span> ' : ''}${esc(r[1])} vs ${esc(r[2])} <b>${r[3]} ${r[4] === 'W' ? '승' : r[4] === 'L' ? '패' : '무'}</b>${r[8] ? ' (콜드)' : ''} · ${esc(r[5])}${r[6] ? ` · ${esc(r[6])}` : ''}</div>`).join('') || '<div class="small muted">아직 경기가 없다</div>'}</div><div class="panel"><h3>연습경기·올스타 (공식 기록 외)</h3><div class="small">${statLine(H.prac) || '없음'}</div>${(H.mem || []).map(x => `<div class="small">📌 ${esc(x)}</div>`).join('')}</div>`;
    return `<div class="panel"><h3>${H.year} ${H.col ? '대학야구' : '고교야구'} · ${esc(schName(st))}${H.col ? '' : ` (${HW.reg[me.reg]})`}</h3><div class="small">팀 ${H.wl[0]}승 ${H.wl[1]}패</div></div>${head}${body}`;
  }
  // ================================================================
  // 국제대회 (11장): 한국(대회) 상태와 내 대표팀 상태를 따로 둔다
  //   한국: 참가 결정 → (아시아선수권이면 월드컵 출전권) → 본선 → 최종 순위
  //   나:   선발 자격 → 예비 명단 → 최종 명단 → 합숙 → 엔트리·보직 → 경기 → 소속팀 복귀
  // ================================================================
  const WC12 = ['한국', '일본', '미국', '대만', '쿠바', '도미니카공화국', '멕시코', '베네수엘라', '호주', '이탈리아', '네덜란드', '파나마'];
  const NAT = {
    // 국가 전력군 (11-6): 한국 평균 대비 내부 OVR 차 · 표준편차 — 11-6 표의 간격(S 61 · A 57 · B 54 · C 50 · D 46)을 한국=A 기준으로 옮김 [기본값]
    tier: { S: [4, 6], A: [0, 6], B: [-3, 7], C: [-7, 7], D: [-11, 7], E: [-15, 7] },
    ctry: { 일본: 'S', 미국: 'S', 한국: 'A', 대만: 'A', 도미니카공화국: 'A', 멕시코: 'B', 쿠바: 'B', 베네수엘라: 'B', 호주: 'C', 이탈리아: 'C', 네덜란드: 'C', 파나마: 'C', 독일: 'D', 체코: 'D', 중국: 'D', 니카라과: 'D', 영국: 'D', 이스라엘: 'D', 콜롬비아: 'C', 푸에르토리코: 'B', 캐나다: 'C', 필리핀: 'E', 홍콩: 'E', 파키스탄: 'E', 스리랑카: 'E', 인도네시아: 'E' },
    // 대회 설정 (11-1 · 11-8). 날짜는 개막일, 소집 달력은 개막 45일 전 예비 → 21일 전 최종 → 10일 전 소집 → 7·4일 전 평가전
    T: {
      u18wc: { n: 'WBSC U-18 야구 월드컵', m: 9, d: 1, teams: WC12, groups: 2, adv: 3, fmt: 'super', inn: 7, roster: 20, youth: true },
      u18as: { n: 'BFA U-18 아시아청소년야구선수권', m: 9, d: 7, teams: ['한국', '일본', '대만', '중국', '필리핀', '홍콩', '파키스탄', '스리랑카'], groups: 2, adv: 2, fmt: 'super', inn: 9, roster: 18, youth: true, ticket: 'u18wc' },
      u23: { n: 'WBSC U-23 야구 월드컵', m: 10, d: 12, teams: WC12, groups: 2, adv: 3, fmt: 'super', inn: 9, roster: 24, age: 23 },
      ag: { n: '아시안게임', m: 9, d: 24, teams: ['한국', '일본', '대만', '중국', '홍콩', '필리핀', '인도네시아', '파키스탄'], groups: 2, adv: 2, fmt: 'ko', inn: 9, roster: 24, mil: true },
      p12: { n: '프리미어12', m: 11, d: 8, teams: WC12, groups: 2, adv: 2, fmt: 'super', inn: 9, roster: 28 },
      apbc: { n: 'APBC 아시아 프로야구 챔피언십', m: 11, d: 15, teams: ['한국', '일본', '대만', '호주'], groups: 1, adv: 2, fmt: 'final', inn: 9, roster: 26, age: 24, rookie: 3, wild: 3 },
      wbc: { n: 'WBC 월드 베이스볼 클래식', m: 3, d: 5, teams: WC12.concat(['푸에르토리코', '캐나다', '콜롬비아', '체코', '영국', '이스라엘', '니카라과', '중국']), groups: 4, adv: 2, fmt: 'ko', inn: 9, roster: 30, np: [65, 80, 95] },
    },
    // 연도 배치: 4년 주기 대회는 서로 다른 해에 하나씩 [기본값 11-8]. 2027 U-18 월드컵 출전권은 2026 아시아선수권에서 얻은 것으로 둔다
    plan: y => [y % 2 ? 'u18wc' : 'u18as', y % 2 ? null : 'u23', y % 4 === 2 ? 'ag' : null, y % 4 === 3 ? 'p12' : null, y % 4 === 0 && y >= 2032 ? 'apbc' : null, y % 4 === 1 && y >= 2033 ? 'wbc' : null].filter(Boolean),
    cohort: ['SP', 'SP', 'SP', 'RP', 'RP', 'RP', 'C', 'SS', '2B', '3B', 'CF', 'RF', '1B', 'LF'],   // 국가 풀 출생연도별 14명 (투수 43% · 포수 7% · 내야 29% · 외야 21%)
  };
  const natOf = st => st.natl || (st.natl = { ev: [], rec: [], stat: T.emptyStat(), aw: [], ticket: { u18wc: true }, seen: {} });
  const natAge = (k, age) => { const c = NAT.T[k]; return c.youth ? age <= 18 : c.age ? age <= c.age : true; };
  // 이 해의 대회 일정을 달력에 단다 (내 나이 자격이 있는 대회만 소집 단계까지, 나머지는 결과만)
  function natPlan(st, y) {
    const N = natOf(st); if (N.planned === y) return; N.planned = y;
    for (const k of NAT.plan(y)) {
      const c = NAT.T[k], D = ymd(y, c.m, c.d), elig = natAge(k, st.me.age);
      if (!!c.youth !== (st.phase === 'hs')) continue;   // 고교 때는 U-18 대회만, 프로부터는 성인·U-23 대회만 (대표 풀이 있는 대회)
      const id = `${k}@${y}`;
      if (elig) N.ev.push({ d: addDays(D, -45), k: 'pre', id }, { d: addDays(D, -21), k: 'final', id }, { d: addDays(D, -10), k: 'camp', id }, { d: addDays(D, -7), k: 'eval', id, n: 1 }, { d: addDays(D, -4), k: 'eval', id, n: 2 });
      N.ev.push({ d: D, k: 'open', id });
    }
    N.ev.sort((a, b) => a.d < b.d ? -1 : 1);
  }
  function natNextDate(st) { const N = st.natl; if (!N) return null; let d = null; for (const e of N.ev) if (!e.done && (!d || e.d < d)) d = e.d; const c = N.cur; if (c && !c.done) for (const g of c.games) if (!g.sc && (!d || g.date < d)) d = g.date; return d; }

  // ---------- 국가 선수 풀 (11-6 · 11-7): 시드·국가·출생연도·순번으로 만든다 → 다음 대회에서도 같은 선수 ----------
  const ageCurve = a => a <= 18 ? -10 + (a - 16) * 1.5 : a <= 24 ? -6 + (a - 19) : a <= 30 ? 0 : -(a - 30) * 1.2;
  // 상위 n명만 뽑히는 효과(선발 편향)를 빼서 한국(이미 뽑힌 명단) 평균과 같은 눈금에 맞춘다 [기본값]
  const zTop = f => f >= 0.5 ? 0.8 : f >= 0.25 ? 0.8 + (0.5 - f) * 1.88 : 1.27 + (0.25 - f) * 2.75;
  function natCountry(st, ctry, y, ages, n, calib, youth) {
    const [off, sd] = NAT.tier[NAT.ctry[ctry] || 'D'], cand = [], zb = zTop(n / (NAT.cohort.length * (ages[1] - ages[0] + 1))), mid = ageCurve(youth ? 17 : 28);
    for (let age = ages[0]; age <= ages[1]; age++) {
      const by = y - age, gen = Math.round(gauss(rng(st, `gen|${ctry}|${by}`)) * 1.5);   // 세대 보정 −3~+3
      NAT.cohort.forEach((pos, i) => {
        const id = `N:${ctry}:${by}:${i}`, R0 = rng(st, 'np|' + id), z = gauss(R0), exc = R0() < 0.02 ? 8 : 0;
        const target = calib.k + off + Math.max(-3, Math.min(3, gen)) + sd * (z - zb) + exc + ageCurve(age) - mid;
        const p = T.genPlayer(rng(st, 'npg|' + id), id, pos, calib.base(target), { star: false, foreign: ctry !== '한국' });
        p.age = age; p.ctry = ctry; p.v = target; cand.push(p);
      });
    }
    return natPick(cand, n, p => p.v);
  }
  // 포지션 비율 (11-3: 30인 기준 투수 14 · 포수 3 · 내야 7 · 외야 6) 대로 점수 순 선발
  function natQuota(n) { const P = Math.round(n * 14 / 30), C = Math.max(2, Math.round(n * 3 / 30)), I = Math.round(n * 7 / 30); return { P, C, I, O: n - P - C - I }; }
  const grpOf = pos => isP(pos) ? 'P' : pos === 'C' ? 'C' : ['1B', '2B', '3B', 'SS'].indexOf(pos) >= 0 ? 'I' : pos === 'DH' ? 'I' : 'O';
  function natPick(cand, n, score) {
    const q = natQuota(n), out = [], sorted = cand.slice().sort((a, b) => score(b) - score(a));
    for (const g of ['P', 'C', 'I', 'O']) out.push(...sorted.filter(p => grpOf(p.pos) === g).slice(0, q[g]));
    return out;
  }
  // 내부 OVR 목표 → 생성기 기준값 (표본 두 점으로 맞춘다)
  function natCalib(st, ko) {
    const avg = b => { let s = 0; for (let i = 0; i < 24; i++) { const p = T.genPlayer(rng(st, `cal|${b}|${i}`), 'c' + i, NAT.cohort[i % 14], b, { star: false }); s += M.dispOvr(p.r, p.pos); } return s / 24; };
    const a40 = avg(40), a60 = avg(60), slope = (a60 - a40) / 20;
    return { k: ko, base: t => 40 + (t - a40) / slope };
  }

  // ---------- 한국 대표 선발 (11-3): 포지션 내 능력 백분위 50% + 최근폼 30% + 숙련 20% ----------
  function natKoreaPool(st, k) {
    const c = NAT.T[k], y = +st.date.slice(0, 4), out = [];
    if (c.youth && st.hw) {
      for (const s of st.hw.sch) for (const p of hwRoster(st, s.id, st.hs ? st.hs.year : y)) out.push({ p, raw: p, form: st.hs ? hwVal(cGet(st.hs.ps[p.id])) : 0, team: hwName(st, s.id) });
    } else if (st.lg) {
      const lg = st.lg, stats = (lg.cur && lg.cur.stats) || {};
      for (const t of lg.teams) for (const id of t.roster || []) { const p = M.lgPlayer(lg, id); if (!p || p.foreign || id === 'ME') continue; if (c.age && (p.age || 28) > c.age && !(c.wild)) continue; out.push({ p, raw: p, form: hwVal(stats[id] || T.emptyStat()), team: t.name, age: p.age || 28 }); }
    }
    const me = lifeP(st);
    if (!(st.inj || (st.svc && st.date >= st.svc.from))) out.push({ p: me, raw: me, form: st.phase === 'hs' && st.hs ? hwVal(cGet(st.hs.ps.ME)) : st.lg && st.lg.cur && st.lg.cur.stats.ME ? hwVal(st.lg.cur.stats.ME) : 0, team: st.phase === 'hs' ? schName(st) : st.lg ? tName(st, st.lg.my) : '', me: true, age: st.me.age });
    // 백분위 (포지션 그룹 안에서)
    for (const g of ['P', 'C', 'I', 'O']) {
      const L = out.filter(x => grpOf(x.p.pos) === g);
      const ab = L.map(x => M.dispOvr(x.raw.r, x.raw.pos)).sort((a, b) => a - b), fm = L.map(x => x.form).sort((a, b) => a - b);
      const pct = (arr, v) => arr.length > 1 ? 100 * arr.filter(x => x < v).length / (arr.length - 1) : 50;
      for (const x of L) { x.ab = M.dispOvr(x.raw.r, x.raw.pos); x.sc = 0.5 * pct(ab, x.ab) + 0.3 * (fm.length > 4 ? pct(fm, x.form) : 50) + 0.2 * (x.me ? profOf(st.me, slotOf(st.me.pos)) : 100); }
    }
    if (c.age && st.lg) {   // APBC: 24세 이하 또는 입단 3년 차 이하 + 와일드카드 3명
      const ok = x => (x.age || 28) <= c.age || (x.me && st.proYear && st.proYear <= (c.rookie || 0));
      const wild = out.filter(x => !ok(x)).sort((a, b) => b.sc - a.sc).slice(0, c.wild || 0);
      return out.filter(x => ok(x) || wild.indexOf(x) >= 0);
    }
    return out;
  }
  function natSelect(st, k, n) {
    const pool = natKoreaPool(st, k), q = natQuota(n), out = [];
    const N = natOf(st), banned = new Set(N.decl || []);
    for (const g of ['P', 'C', 'I', 'O']) out.push(...pool.filter(x => grpOf(x.p.pos) === g && !(x.me && banned.has(k))).sort((a, b) => b.sc - a.sc).slice(0, q[g]));
    return { list: out, pool };
  }
  const natRank = (sel, me) => { const L = sel.pool.filter(x => grpOf(x.p.pos) === grpOf(me.pos)).sort((a, b) => b.sc - a.sc); return L.findIndex(x => x.me) + 1; };

  // ---------- 달력 사건 ----------
  // 날짜까지 밀린 대표팀 사건·경기를 모두 처리 (단계가 바뀌면 다음 날 경기가 생기므로 반복)
  const natAsk = st => st.mail.some(m => m.need && !m.done && !m.need.soft && m.need.kind === 'natl');
  function natCatchUp(st, d, o) { for (let i = 0; i < 40; i++) { const r = natTick(st, d, o); if (r) return r; if (natAsk(st)) return 'stop'; const n = natNextDate(st); if (!n || n > d) return false; } return false; }   // 36-1 대표 발탁 회신이 열려 있으면 거기서 멈춘다 (며칠을 한 번에 넘겨도 마감을 지나치지 않게)
  function natTick(st, d, o) {
    const N = st.natl; if (!N) return false;
    for (const e of N.ev) {
      if (e.done || e.d > d) continue;
      e.done = 1;
      const r = natEvent(st, e); if (r) return r;
    }
    const c = N.cur;
    if (c && !c.done) {
      for (const g of c.games.slice()) if (!g.sc && g.date <= d && !g.mine) natSim(st, g);
      const mg = c.games.find(g => !g.sc && g.date <= d && g.mine);
      if (mg) {
        st.date = mg.date > st.date ? mg.date : st.date;
        const imp = mg.rn === '결승' || mg.rn === '동메달전' || mg.rn === '준결승' ? mg.rn : '';
        if (o && o.stop && !(st.pend && st.pend.skip) && (o.stop === 'all' || imp)) { const P = natPrep(st, mg); st.pend = { date: mg.date, kind: 'natl', title: `${c.n} ${mg.rn}`, a: P.away.name, h: P.home.name, role: P.role, why: P.why, start: P.start, imp }; return 'game'; }
        const P = natPrep(st, mg), g0 = M.createGame(P.id, P.seed, P.away, P.home, { mine: P.mi, rules: P.rules }), rec = [];
        autoDrive(st, g0, rec); natAfter(st, P, g0.v.box); reviewFrom(st, g0, rec, P.oppName, c.n); st.pend = null;
      }
      natStage(st);
    }
    return false;
  }
  function natEvent(st, e) {
    const N = st.natl, k = e.id.split('@')[0], y = +e.id.split('@')[1], c = NAT.T[k], me = st.me;
    if ((e.k === 'pre' || e.k === 'final' || e.k === 'camp' || e.k === 'eval') && k === 'u18wc' && !N.ticket.u18wc) { if (e.k === 'pre') cand(st, 'none', 30, { cat: '대표팀', title: `${c.n}: 한국 출전권 없음`, body: '아시아선수권에서 메달을 따지 못해 올해 U-18 월드컵에는 한국이 나가지 않는다. 대회 결과는 소식으로 전한다.' }); return false; }
    if (e.k === 'pre') {
      const sel = natSelect(st, k, Math.max(c.roster * 2, c.youth ? 40 : 45)), inn = sel.list.some(x => x.me);
      N.st = N.st || {}; N.st[e.id] = inn ? '예비 명단' : '선발 자격';
      if (inn) mail(st, { stopK: 'natl', cat: '대표팀', from: '대표팀 기술위원회', title: `🇰🇷 ${c.n} 예비 명단 포함`, body: `${y} ${c.n} 예비 명단(${sel.list.length}명)에 ${me.name}이(가) 들어갔다.\n최종 명단은 ${mdTxt(addDays(e.d, 24))} 발표. 포지션 내 순위 ${natRank(sel, me)}위.\n선발 기준: 포지션 내 능력 50% · 최근 폼 30% · 숙련 20%.` }, true);
      return false;
    }
    if (e.k === 'final') {
      const sel = natSelect(st, k, c.roster), inn = sel.list.some(x => x.me);
      N.sel = N.sel || {}; N.sel[e.id] = sel.list.filter(x => !x.me).map(x => x.p.id);
      const mates = sel.list.filter(x => !x.me && st.phase === 'hs' && x.p.sch === 'HS').map(x => x.p.name);
      if (!inn) { N.st[e.id] = '미발탁'; cand(st, 'me', 5, { cat: '대표팀', title: `${c.n} 최종 명단 발표 — 미발탁`, body: `${c.roster}명 명단에 들지 못했다. 포지션 내 순위 ${natRank(sel, me)}위.${mates.length ? `\n우리 학교에서는 ${mates.join(', ')}이(가) 뽑혔다.` : ''}` }); return false; }
      N.st[e.id] = '최종 명단';
      const conf = natConflicts(st, addDays(e.d, 11), addDays(e.d, 21 + 12));
      const opts = [['accept', conf.length ? '대표팀 우선 합류' : '소집에 응한다'], ['ask', '대표팀 감독에게 역할을 묻는다']];
      if (conf.length) opts.splice(1, 0, ['late', '학교 일정을 마치고 늦게 합류']);
      opts.push(['decline', '사유를 적어 불참을 요청한다']);
      mail(st, { cat: '대표팀', from: '대표팀 기술위원회', title: `🇰🇷 ${c.n} 최종 명단 발탁!`, body: `${me.name}이(가) ${y} ${c.n} 최종 ${c.roster}인 명단에 뽑혔다.\n소집 ${mdTxt(addDays(e.d, 11))} · 평가전 ${mdTxt(addDays(e.d, 14))}, ${mdTxt(addDays(e.d, 17))} · 개막 ${mdTxt(addDays(e.d, 21))}.${conf.length ? `\n\n⚠️ 일정 충돌: ${conf.join(', ')}` : ''}${mates.length ? `\n같은 학교 동료: ${mates.join(', ')}` : ''}`, need: { kind: 'natl', id: e.id, opts } }, true);
      log(st, `${y} ${c.n} 국가대표 발탁`);
      nwPop(st, { ic: '🇰🇷', k: 'TEAM KOREA', t: '국가대표 발탁!', m: `${y} ${c.n} 최종 ${c.roster}인 명단` });
      return false;
    }
    if (e.k === 'camp') {
      if (N.st && N.st[e.id] === '참가 확정') { N.away = e.id; N.st[e.id] = '합숙'; mail(st, { cat: '대표팀', from: '대표팀 매니저', title: `🇰🇷 ${c.n} 소집`, body: `오늘부터 대표팀 합숙이다. 소속팀 경기는 대체 선수가 나선다.` }, true); }
      if (N.st && N.st[e.id] === '늦은 합류') N.lateFrom = e.id;
      return false;
    }
    if (e.k === 'eval') { if (N.away === e.id || (N.st && N.st[e.id] === '늦은 합류' && e.n === 2 && (N.away = e.id))) natEval(st, e, c); return false; }
    if (e.k === 'open') { natStart(st, k, y); return false; }
    if (e.k === 'back') { natBack(st, e); return 'stop'; }
    return false;
  }
  // 소집 기간과 겹치는 소속팀 일정
  function natConflicts(st, a, b) {
    if (st.phase === 'hs' && st.hs) { const s = new Set(); for (const g of st.hs.cal) if (hwMine(g) && !g.sc && g.date >= a && g.date <= b) s.add(`${g.tour} (${mdTxt(g.date)})`); for (const e of st.hs.ev) if (e.k === 'tour' && e.d >= a && e.d <= b && !e.done) s.add(`${e.t} (${mdTxt(e.d)} 개막)`); return [...s].slice(0, 4); }
    if (st.lg) return [`소속팀 정규시즌 ${mdTxt(a)}~${mdTxt(b)}`];
    return [];
  }
  function natAnswer(st, m, opt) {
    const N = natOf(st), id = m.need.id, k = id.split('@')[0], c = NAT.T[k];
    if (opt === 'accept') { N.st[id] = '참가 확정'; mail(st, { cat: '대표팀', from: '대표팀 감독', title: `${c.n}: 합류를 환영한다`, body: `평가전에서 주전·백업·대체 포지션을 정한다. 보여 줘라.` }); }
    else if (opt === 'late') { N.st[id] = '늦은 합류'; mail(st, { cat: '대표팀', from: '대표팀 감독', title: `${c.n}: 늦은 합류 승인`, body: `학교 일정을 마치고 2차 평가전부터 합류해라. 첫 평가전을 빠지는 만큼 경쟁은 불리하다.` }); }
    else if (opt === 'ask') {
      const sel = natSelect(st, k, c.roster), rk = natRank(sel, st.me), n = sel.list.filter(x => grpOf(x.p.pos) === grpOf(st.me.pos)).length;
      const role = rk <= Math.ceil(n / 2) ? (isP(st.me.pos) ? (rk <= 4 ? '선발 후보' : '불펜 핵심') : '주전 후보') : '백업 (대타·대수비·롱릴리프)';
      mail(st, { cat: '대표팀', from: '대표팀 감독', title: `${c.n}: 네 역할`, body: `결론: 지금은 ${role}다.\n이유: 같은 포지션 ${n}명 중 ${rk}번째 평가.\n다음 확인: 평가전 결과로 다시 정한다.`, need: { kind: 'natl', id, opts: [['accept', '소집에 응한다'], ['decline', '불참을 요청한다']] } }, true);
    } else if (opt === 'decline') {
      N.st[id] = '불참'; (N.decl = N.decl || []).push(k);
      mail(st, { cat: '대표팀', from: '대표팀 기술위원회', title: `${c.n}: 불참 처리`, body: `불참 요청이 받아들여졌다. 같은 포지션 차순위 선수가 대신 합류한다.` }); log(st, `${c.n} 불참`);
    }
  }
  // 평가전 (11-9): 주전·백업 경쟁. 평가 점수 = 능력 60% + 평가전 성과 40%
  function natEval(st, e, c) {
    const N = st.natl, me = st.me, R = rng(st, 'eval|' + e.id + e.n);
    const perf = clamp(50 + gauss(R) * 18 + (ovrI(me) - 50) * 1.5, 0, 100);
    N.evalP = (N.evalP || []).concat([Math.round(perf)]);
    if (e.n === 2) {
      const sel = natSelect(st, e.id.split('@')[0], c.roster), ep = N.evalP.reduce((a, x) => a + x, 0) / N.evalP.length, bonus = ep >= 65 ? 6 : ep < 40 ? -6 : 0;
      const mine = sel.list.find(x => x.me), myS = (mine ? mine.sc : 0) + bonus;
      const rankAt = pos => sel.list.filter(x => !x.me && (isP(pos) ? x.p.pos === pos : x.p.pos === pos)).filter(x => x.sc > myS).length + 1;   // 같은 포지션에서 나보다 높은 선수 수 + 1
      const pRank = isP(me.pos) ? sel.list.filter(x => !x.me && isP(x.p.pos) && x.sc > myS).length + 1 : 0;
      const sub = (me.sub || []).find(p => rankAt(p) === 1);
      N.role = isP(me.pos) ? (me.pos === 'SP' && pRank <= 4 ? '선발' : pRank <= 7 ? '필승조' : '롱릴리프') : rankAt(me.pos) === 1 ? '주전' : sub ? '대체 포지션' : '백업';
      if (N.role === '대체 포지션') N.subPos = sub;
      N.st[e.id] = '엔트리 확정'; fanAdd(st, 4, '대표 발탁');
      mail(st, { cat: '대표팀', from: '대표팀 감독', title: `${c.n} 엔트리: ${N.role}`, body: `평가전 점수 ${N.evalP.join(', ')}.\n결론: 본선에서 너는 ${N.role}${N.role === '대체 포지션' ? ` (${POS_KO[N.subPos] || N.subPos})` : ''}다.\n${c.inn === 7 ? '7이닝 대회라 타석이 적다. 대타 한 타석이 유일한 기회일 수 있다.' : ''}` }, true);
      N.evalP = [];
    }
  }

  // ---------- 대회 진행: 조별리그 → 슈퍼라운드(같은 조 성적 이월) / 토너먼트 → 메달전 ----------
  function natStart(st, k, y) {
    const N = st.natl, c = NAT.T[k], id = k + '@' + y, D = ymd(y, c.m, c.d);
    const korea = !(k === 'u18wc' && !N.ticket.u18wc);
    let teams = c.teams.slice(); if (!korea) teams = teams.filter(t => t !== '한국').concat(['콜롬비아']);
    // 한국 명단: 최종 명단(+나) — 내가 불참·미발탁이면 차순위로 채운다
    const sel = natSelect(st, k, c.roster), meIn = N.away === id || (N.st && N.st[id] === '엔트리 확정');
    const ko = sel.list.filter(x => !x.me || meIn).map(x => x.me ? lifeP(st) : x.p);
    if (meIn && !ko.some(p => p.id === 'ME')) { let j = -1; for (let i = ko.length - 1; i >= 0; i--) if (ko[i].pos === st.me.pos) { j = i; break; } ko[j >= 0 ? j : ko.length - 1] = lifeP(st); }   // 엔트리 확정 뒤 재선발에서 빠지지 않게
    const koC = ko.map(p => c.youth ? hsCopy(p) : p);
    const kAvg = koC.reduce((a, p) => a + M.dispOvr(p.r, p.pos), 0) / Math.max(1, koC.length), cal = natCalib(st, kAvg);   // 고교 대표는 엔진 눈금(+hsShift)으로 맞춘다
    const ages = c.youth ? [16, 18] : c.age ? [19, c.age] : [21, 37];
    const R = rng(st, 'natdraw|' + id);
    const sq = {}; for (const t of teams) sq[t] = t === '한국' ? koC : natCountry(st, t, y, ages, c.roster, cal, c.youth);
    // 조 편성: 시드(전력군) 순으로 뱀 모양 배치
    const order = teams.slice().sort((a, b) => NAT.tier[NAT.ctry[b] || 'D'][0] - NAT.tier[NAT.ctry[a] || 'D'][0] || R() - 0.5);
    const groups = Array.from({ length: c.groups }, () => []);
    order.forEach((t, i) => { const r = Math.floor(i / c.groups), j = r % 2 ? c.groups - 1 - (i % c.groups) : i % c.groups; groups[j].push(t); });
    N.cur = { id, k, n: c.n, y, teams, groups, sq: null, games: [], stage: 'group', d: D, korea, me: meIn, rec: {}, ts: {}, done: false, day: D };
    if (korea) wtNat(st, ko, meIn);   // 35-4
    const sqc = JSON.parse(JSON.stringify(sq)); natCache[st.seed + '|' + id] = sqc; N.cur.sq = sqc;   // 대회 명단은 저장에 남긴다 — 다시 불러와도 같은 명단 (R6)
    natGroupGames(st, N.cur);
    if (!meIn) cand(st, 'none', korea ? 40 : 25, { cat: '대표팀', title: `${c.n} 개막${korea ? '' : ' (한국 미출전)'}`, body: `${y} ${c.n}이 시작됐다. ${teams.length}개국, ${c.groups}개 조.${korea ? `\n한국 대표팀 ${c.roster}명.` : '\n한국은 출전권을 얻지 못했다.'}` });
  }
  const natCache = {};
  function natSquad(st, c0, t) {
    if (!natCache[st.seed + '|' + c0.id] && c0.sq) natCache[st.seed + '|' + c0.id] = c0.sq;
    if (!natCache[st.seed + '|' + c0.id]) { const k = c0.k, y = c0.y, c = NAT.T[k]; const save = st.natl.cur; natCache[st.seed + '|' + c0.id] = null; natStart(st, k, y); st.natl.cur = save; }   // 새로고침 뒤에는 같은 시드로 다시 만든다
    return natCache[st.seed + '|' + c0.id][t];
  }
  function natGroupGames(st, c0) {
    c0.groups.forEach((G0, gi) => {
      const ids = G0.slice(); if (ids.length % 2) ids.push(null);
      const n = ids.length, rot = ids.slice(1);
      for (let r = 0; r < n - 1; r++) {
        const ring = [ids[0]].concat(rot);
        for (let i = 0; i < n / 2; i++) { const a = ring[i], h = ring[n - 1 - i]; if (a && h) natAddGame(st, c0, addDays(c0.d, r), `${String.fromCharCode(65 + gi)}조 ${r + 1}차전`, a, h, false); }
        rot.unshift(rot.pop());
      }
    });
    c0.stageEnd = addDays(c0.d, Math.max(...c0.groups.map(g => g.length + (g.length % 2) - 1)) - 1);
  }
  function natAddGame(st, c0, date, rn, a, h, ko) { const g = { k: `${c0.id}|${c0.games.length}`, date, rn, a, h, ko, mine: c0.me && (a === '한국' || h === '한국') }; c0.games.push(g); return g; }
  function natRule(c0, g) { const c = NAT.T[c0.k], r = { inn: c.inn, tb: c.inn === 7 ? 8 : 10, maxInn: 15 }; if (c.youth) r.npMax = 105; if (c.np) r.npMax = c.np[g.ko ? (g.rn === '8강' ? 1 : 2) : 0]; return r; }
  function natSide(st, c0, t, rot) {
    const pool = natSquad(st, c0, t), P = id => pool.find(p => p.id === id), lu = M.autoLineup(pool);
    const order = lu.bat.map(x => ({ p: T.slotPlayer(P(x.id), x.slot), slot: x.slot })), sps = lu.sp.filter(Boolean).map(P).filter(Boolean);
    const used = new Set(lu.bat.map(x => x.id)), sp = sps[rot % Math.max(1, sps.length)];
    return { tid: t, name: t, order, sp: T.slotPlayer(sp, 'SP'), pen: { CL: P(lu.CL), SU: (lu.SU || []).map(P).filter(p => p && p !== sp), MR: (lu.MR || []).map(P).filter(p => p && p !== sp), LR: (lu.LR || []).map(P).filter(p => p && p !== sp) }, can: () => true, bench: pool.filter(p => !isP(p.pos) && !used.has(p.id)).slice(0, 5) };
  }
  function natSim(st, g) {
    const c0 = st.natl.cur, i = c0.games.indexOf(g);
    const box = M.playGame(g.k, T.hash(st.seed + '|' + g.k), natSide(st, c0, g.a, i), natSide(st, c0, g.h, i + 2), { rules: natRule(c0, g) });
    natRecord(st, g, box);
  }
  function natRecord(st, g, box) {
    const c0 = st.natl.cur; g.sc = box.sc.slice(); g.win = box.win || (rng(st, 'ntb|' + g.k)() < 0.5 ? g.a : g.h);
    for (const [t, rs, ra] of [[g.a, g.sc[0], g.sc[1]], [g.h, g.sc[1], g.sc[0]]]) { const r = c0.rec[t] || (c0.rec[t] = { w: 0, l: 0, rs: 0, ra: 0, vs: {} }); if (g.ko) continue; r.rs += rs; r.ra += ra; if (g.win === t) r.w++; else r.l++; r.vs[t === g.a ? g.h : g.a] = g.win === t ? 1 : 0; }
    const one = {}; T.addBox(one, box); for (const id in one) { one[id].t = one[id].t; cAdd(c0.ts, id, one[id]); }
    c0.tsT = c0.tsT || {}; for (const t in box.b) for (const row of box.b[t]) c0.tsT[row[0]] = t; for (const t in box.p) for (const row of box.p[t]) c0.tsT[row[0]] = t;
  }
  // 동률: 상대 전적 → 득실차 → 최소 실점 → 시드 (11-8)
  function natStand(c0, ids, carry) {
    const rec = t => { const r = c0.rec[t] || { w: 0, l: 0, rs: 0, ra: 0, vs: {} }; if (!carry) return r; const w = ids.filter(o => o !== t && r.vs[o] === 1).length, l = ids.filter(o => o !== t && r.vs[o] === 0).length; return Object.assign({}, r, { w, l }); };
    // 상대 전적은 같은 승수 팀끼리의 승수로 (세 팀 물고 물리면 동률 → 득실차로). 팀마다 값이 정해지는 열쇠라 정렬 순서와 무관하게 같은 결과
    const R = {}; for (const t of ids) R[t] = rec(t);
    const h2h = t => ids.filter(o => o !== t && R[o].w === R[t].w && R[t].vs[o] === 1).length;
    return ids.slice().sort((a, b) => R[b].w - R[a].w || h2h(b) - h2h(a) || (R[b].rs - R[b].ra) - (R[a].rs - R[a].ra) || R[a].ra - R[b].ra || c0.teams.indexOf(a) - c0.teams.indexOf(b));
  }
  function natStage(st) {
    const c0 = st.natl.cur, c = NAT.T[c0.k];
    if (c0.games.some(g => !g.sc)) return;
    const last = c0.games.reduce((a, g) => g.date > a ? g.date : a, c0.d), nd = addDays(last, 1);
    if (c0.stage === 'group') {
      const adv = c0.groups.map(G0 => natStand(c0, G0).slice(0, c.adv));
      c0.adv = adv;
      if (c.fmt === 'final') { c0.stage = 'final'; const s = adv[0]; natAddGame(st, c0, nd, '결승', s[1], s[0], true); return; }
      if (c.fmt === 'super') {
        c0.stage = 'super'; c0.sr = [].concat(...adv);
        // 다른 조 팀과 한 번씩 (같은 조 맞대결은 이월)
        const A = adv[0], Bg = adv[1] || [];
        for (let r = 0; r < Bg.length; r++) A.forEach((t, i) => natAddGame(st, c0, addDays(nd, r), '슈퍼라운드', t, Bg[(i + r) % Bg.length], false));
        return;
      }
      if (c.fmt === 'ko') {
        c0.stage = 'ko';
        if (adv.length === 4) { const p = [[adv[0][0], adv[1][1]], [adv[1][0], adv[0][1]], [adv[2][0], adv[3][1]], [adv[3][0], adv[2][1]]]; p.forEach(([a, h]) => natAddGame(st, c0, nd, '8강', a, h, true)); }
        else { natAddGame(st, c0, nd, '준결승', adv[0][0], adv[1][1], true); natAddGame(st, c0, nd, '준결승', adv[1][0], adv[0][1], true); }
        return;
      }
    }
    if (c0.stage === 'super') {
      const S = natStand(c0, c0.sr, true); c0.srRank = S; c0.stage = 'medal';
      natAddGame(st, c0, nd, '결승', S[1], S[0], true); natAddGame(st, c0, nd, '동메달전', S[3], S[2], true);
      return;
    }
    if (c0.stage === 'ko') {
      const cur = c0.games.filter(g => g.ko && !g.used); cur.forEach(g => { g.used = 1; });
      const rn = cur[0].rn, W = cur.map(g => g.win), L = cur.map(g => g.win === g.a ? g.h : g.a);
      if (rn === '8강') { natAddGame(st, c0, nd, '준결승', W[0], W[1], true); natAddGame(st, c0, nd, '준결승', W[2], W[3], true); c0.qfOut = L; return; }
      if (rn === '준결승') { c0.stage = 'medal'; natAddGame(st, c0, nd, '결승', W[0], W[1], true); if (c0.k !== 'wbc') natAddGame(st, c0, nd, '동메달전', L[0], L[1], true); else c0.sfOut = L; return; }
    }
    if (c0.stage === 'medal' || c0.stage === 'final') return natEnd(st);
  }
  function natEnd(st) {
    const N = st.natl, c0 = N.cur, c = NAT.T[c0.k];
    const fin = c0.games.find(g => g.rn === '결승'), br = c0.games.find(g => g.rn === '동메달전');
    const place = {}; place[fin.win] = 1; place[fin.win === fin.a ? fin.h : fin.a] = 2;
    if (br) { place[br.win] = 3; place[br.win === br.a ? br.h : br.a] = 4; } else if (c0.sfOut) c0.sfOut.forEach(t => { place[t] = 3; });
    let rk = 5; for (const t of (c0.srRank || []).concat(...(c0.adv || []))) if (!place[t]) place[t] = rk++;
    for (const t of c0.teams) if (!place[t]) place[t] = rk++;
    c0.place = place; c0.done = true; c0.sq = null;
    const kr = place['한국'], medal = kr === 1 ? '금메달' : kr === 2 ? '은메달' : kr === 3 ? '동메달' : null;
    if (c.ticket) { N.ticket[c.ticket] = !!(kr && kr <= 3); }   // 아시아선수권 메달 → 다음 해 월드컵 출전권
    const kTxt = c0.korea ? `한국 ${kr}위${medal ? ` (${medal})` : ''}` : '한국 미출전';
    // 개인상 (12-2): MVP · 최우수 투수 · 타격상 · 홈런상 · 포지션별 올스타
    const map = c0.ts, team = id => (c0.tsT || {})[id], list = [];
    const all = Object.keys(map).map(id => ({ id, s: cGet(map[id]) })).map(x => Object.assign(x, { v: hwVal(x.s) }));
    const mvp = all.filter(x => team(x.id) === fin.win).sort((a, b) => b.v - a.v)[0]; if (mvp) list.push({ id: mvp.id, aw: `${c0.n} MVP`, why: `우승 ${fin.win} 최고 기여 · ${statLine(mvp.s)}` });
    const bp = all.filter(x => x.s.p.outs >= 9).sort((a, b) => b.v - a.v)[0]; if (bp) list.push({ id: bp.id, aw: `${c0.n} 최우수 투수`, why: statLine({ b: {}, p: bp.s.p }) });
    const ba = all.filter(x => x.s.b.PA >= (c.inn === 7 ? 15 : 18)).sort((a, b) => avgOf(b.s) - avgOf(a.s))[0]; if (ba) list.push({ id: ba.id, aw: `${c0.n} 타격상`, why: `타율 ${avg3(ba.s.b.H, ba.s.b.AB)}` });
    const allPos = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'SP', 'RP'];
    const posOf = id => { if (id === 'ME') return st.me.pos; for (const t in natCache[st.seed + '|' + c0.id] || {}) { const p = natCache[st.seed + '|' + c0.id][t].find(x => x.id === id); if (p) return p.pos; } return ''; };
    for (const pos of allPos) { const b = all.filter(x => posOf(x.id) === pos && (isP(pos) ? x.s.p.outs >= 6 : x.s.b.PA >= 8)).sort((a, b) => b.v - a.v)[0]; if (b) list.push({ id: b.id, aw: `${c0.n} 올스타 (${POS_KO[pos] || pos})`, why: statLine(b.s) }); }
    const nmOf = id => { if (id === 'ME') return st.me.name; for (const t in natCache[st.seed + '|' + c0.id] || {}) { const p = natCache[st.seed + '|' + c0.id][t].find(x => x.id === id); if (p) return `${p.name}(${t})`; } return id; };
    const mine = list.filter(a => a.id === 'ME');
    if (c0.me) {
      const s = cGet(map.ME); addStat(N.stat, s);
      N.rec.push({ y: c0.y, n: c0.n, place: kr, medal, role: N.role || '', line: statLine(s), aw: mine.map(a => a.aw) });
      if (medal) { st.awPend.push({ list: [`${c0.y} ${c0.n} ${medal}`], cup: kr === 1 }); log(st, `${c0.y} ${c0.n} ${medal}`); }
      if (c.mil && kr === 1) { st.mil = Object.assign(st.mil || {}, { exempt: true, why: `${c0.y} ${c0.n} 금메달` }); mail(st, { cat: '중요', from: '병무청', title: '🎖️ 병역 특례 대상', body: `${c0.n} 금메달로 병역 특례(예술·체육요원) 대상이 됐다. 기초군사훈련만 받으면 된다.` }, true); }
    }
    giveAw(st, mine, '', '대표팀 기술위원회');
    mail(st, { cat: '대표팀', from: '국제대회 결과', title: `🌏 ${c0.n} 종료 — ${kTxt}`, body: `우승 ${fin.win} · 준우승 ${fin.win === fin.a ? fin.h : fin.a}${br ? ` · 동메달 ${br.win}` : ''}\n\n${c0.me ? `■ 내 대회: ${N.role || ''} · ${statLine(cGet(map.ME)) || '출전 없음'}\n\n` : ''}■ 개인상\n${list.map(a => `· ${a.aw}: ${nmOf(a.id)} — ${a.why}`).join('\n')}` }, !!c0.me);
    if (c0.me) N.ev.push({ d: addDays(fin.date, 1), k: 'back', id: c0.id });
    N.done = (N.done || []).concat([{ id: c0.id, n: c0.n, place, korea: c0.korea, me: c0.me }]);
    N.cur = Object.assign({}, c0, { games: c0.games.map(g => ({ date: g.date, rn: g.rn, a: g.a, h: g.h, sc: g.sc, win: g.win, mine: g.mine })), ts: {}, done: true });
  }
  function natBack(st, e) {
    const N = st.natl, c0 = N.cur, me = st.me;
    N.away = null; N.role = null; if (N.st) N.st[e.id] = '소속팀 복귀';
    if (st.tr) st.tr.fat = Math.min(100, (st.tr.fat || 0) + 10);   // 귀국 피로 [기본값]
    st.grant = null;   // 돌아오면 내 자리를 9-7 라인업 점수로 다시 판단
    mail(st, { cat: '대표팀', from: st.phase === 'hs' ? '야구부 감독' : mgrTitle(st), title: `소속팀 복귀: ${c0 ? c0.n : '대표팀'} 일정 끝`, body: `수고했다. 돌아온 만큼 자리는 다시 경쟁이다. 피로가 쌓였으니 몸부터 챙겨라.` }, true);
  }
  // 대표팀 내 경기 준비
  function natPrep(st, g) {
    const N = st.natl, c0 = N.cur, me = st.me, mi = g.h === '한국' ? 1 : 0, opp = mi ? g.a : g.h, i = c0.games.indexOf(g);
    const my = natSide(st, c0, '한국', i), op = natSide(st, c0, opp, i + 2);
    const role = N.role || '백업', pit = isP(me.pos);
    const mePl = () => { const p = natSquad(st, c0, '한국').find(x => x.id === 'ME'); return p; };
    // AI 라인업 위에 대표팀 감독의 보직을 덮어쓴다
    const bi = my.order.findIndex(o => o.p.id === 'ME');
    const startBat = !pit && (role === '주전' || role === '대체 포지션');
    if (!pit) {
      if (startBat && bi < 0) { const slot = role === '대체 포지션' && N.subPos ? N.subPos : me.pos; let j = my.order.findIndex(o => o.slot === slot); if (j < 0) j = my.order.findIndex(o => o.slot === 'DH'); if (j < 0) j = 8; my.order[j] = { p: T.slotPlayer(mePl(), my.order[j].slot), slot: my.order[j].slot }; }
      if (!startBat && bi >= 0) { const sub = my.bench.find(p => p.pos === my.order[bi].slot) || my.bench[0]; if (sub) { my.bench = my.bench.filter(p => p !== sub).concat([mePl()]); my.order[bi] = { p: T.slotPlayer(sub, my.order[bi].slot), slot: my.order[bi].slot }; } }
      if (!startBat && my.bench.indexOf(mePl()) < 0) my.bench.unshift(mePl());
    } else {
      const spTurn = role === '선발' && (c0.myGames || 0) % 3 === 0;
      if (spTurn) my.sp = mePl(); else if (my.sp && my.sp.id === 'ME') my.sp = natSquad(st, c0, '한국').find(p => p.pos === 'SP' && p.id !== 'ME') || my.sp;
      const pen = ['SU', 'MR', 'LR']; for (const k of pen) my.pen[k] = (my.pen[k] || []).filter(p => p.id !== 'ME');
      if (!spTurn) (role === '필승조' ? my.pen.SU : role === '롱릴리프' ? my.pen.LR : my.pen.MR).unshift(mePl());
    }
    const names = { ME: me.name }; for (const t of [g.a, g.h]) for (const p of natSquad(st, c0, t)) names[p.id] = p.name;
    const j = my.order.findIndex(o => o.p.id === 'ME');
    const rtxt = j >= 0 ? `${j + 1}번 ${POS_KO[my.order[j].slot] || my.order[j].slot} 선발` : my.sp && my.sp.id === 'ME' ? '선발 등판' : pit ? `불펜 대기 (${role})` : '벤치 대기 (대타·대수비)';
    return { g, c0, start: j >= 0 || (my.sp && my.sp.id === 'ME'), slot: j >= 0 ? my.order[j].slot : me.pos, why: `대표팀 보직: ${role}`, role: rtxt, away: mi ? op : my, home: mi ? my : op, mi, oppName: opp, names, id: g.k, seed: T.hash(st.seed + '|' + g.k), rules: natRule(c0, g) };
  }
  function natAfter(st, P, box) {
    pvGame(st, box);
    const N = st.natl, c0 = N.cur, g = P.g;
    natRecord(st, g, box); c0.myGames = (c0.myGames || 0) + 1;
    const one = {}; T.addBox(one, box); const my = one.ME, mi = P.mi;
    if (my) creditGame(st, st.phase === 'hs' ? 'hs' : 'kbo', my, P.slot);
    if (st.phase === 'hs' && st.hs) drObserve(st, { k: g.k, date: g.date, tour: c0.n, rn: g.rn }, my, true);   // 대표팀 실전도 크레딧 [기본값: 소속 리그 기준량]
    const won = box.win === '한국', sc = [box.sc[mi], box.sc[1 - mi]];
    if (my) gameNews(st, my, `${c0.n} ${g.rn} vs ${P.oppName}`, st.phase === 'hs' ? 'hs' : 'kbo');
    recentAdd(st, { date: g.date, lv: '🇰🇷 ' + c0.n, opp: P.oppName, home: mi === 1, sc, res: box.win == null ? 'T' : won ? 'W' : 'L', line: my ? statLine(my) : '출전 없음', box, names: P.names }, '대표팀', my);
    if (my && (my.b.PA || my.p.outs)) st.lastPlay = g.date;
  }
  // 내 수상 공통 처리 (고교·대표팀·프로)
  function giveAw(st, mine, title, from) {
    if (!mine.length) return;
    const y = +st.date.slice(0, 4);
    for (const a of mine) { if (st.phase === 'hs' && st.hs) st.hs.aw.push(a.aw); else (st.awY = st.awY || []).push(a.aw); log(st, `${y} ${a.aw}`); }
    st.awPend.push({ list: mine.map(a => a.aw) });
    mail(st, { cat: '시상', from: from || '시상 위원회', title: `🏅 ${mine.map(a => a.aw).join(' · ')}`, body: `${st.me.name}이(가) ${mine.map(a => a.aw).join(', ')}을(를) 받았다.\n\n${mine.map(a => `· ${a.aw}: ${a.why}`).join('\n')}` }, true);
  }
  // 대표팀 화면 (내 선수 탭 아래)
  function natPanel(st, part) {   // part: now = 올해 · past = 역대
    const N = st.natl; if (!N) return '';
    const c0 = N.cur, up = N.ev.filter(e => !e.done && (e.k === 'final' || e.k === 'open')).slice(0, 3), y = st.phase === 'pro' ? st.lg.year : +st.date.slice(0, 4);
    if (part === 'past') return `<div class="panel"><h3>🇰🇷 역대 국가대표</h3>${N.rec.length ? `<div class="small">${N.rec.map(r => `<div class="l-hrow"><b>${r.y} ${esc(r.n)}</b> · 한국 ${r.place}위${r.medal ? ` ${esc(r.medal)}` : ''}<div class="tiny muted">${esc([r.role, r.line || '출전 없음'].concat(r.aw || []).filter(Boolean).join(' · '))}</div></div>`).join('')}<div style="margin-top:6px"><b>통산</b> ${esc(statLine(N.stat) || '-')}</div></div>` : '<div class="small muted">아직 대표팀에 뽑힌 적이 없다</div>'}</div>`;   // 181차: 내가 뽑힌 대회만
    const keys = N.st ? Object.keys(N.st) : [], yOf = id => +id.split('@')[1], sel = keys.filter(id => part === 'now' ? yOf(id) >= y : part === 'past' ? yOf(id) < y : true), recs = N.rec.filter(r => part === 'now' ? r.y >= y : true);
    if (part === 'past' && !keys.length && !N.rec.length) return '<div class="panel"><h3>🇰🇷 역대 국가대표</h3><div class="small muted">아직 대표팀 이력이 없다</div></div>';
    return `<div class="panel"><h3>🇰🇷 ${part === 'now' ? `${y} 국가대표` : '역대 국가대표'}</h3>
      ${N.away && part !== 'past' ? `<div class="small"><b>대표팀 소집 중</b> · 보직 ${esc(N.role || '평가 중')}</div>` : ''}
      ${sel.length ? `<div class="small">${sel.map(id => esc(`${NAT.T[id.split('@')[0]].n} ${id.split('@')[1]}: ${N.st[id]}`)).join('<br>')}</div>` : part === 'now' ? '<div class="small muted">올해는 아직 대표팀 소식이 없다</div>' : ''}
      ${recs.length ? `<div class="small" style="margin-top:6px"><b>대표팀 기록 (소속팀 기록과 별도)</b><br>${recs.map(r => `${r.y} ${esc(r.n)} · 한국 ${r.place}위${r.medal ? ` ${r.medal}` : ''} · ${esc(r.role)} · ${esc(r.line || '출전 없음')}`).join('<br>')}${part === 'now' ? '' : `<br>통산 ${esc(statLine(N.stat) || '-')}`}</div>` : ''}
      ${c0 && c0.done && part !== 'now' ? `<div class="tiny muted" style="margin-top:6px">최근 대회: ${esc(c0.n)} — 우승 ${esc(Object.keys(c0.place).find(t => c0.place[t] === 1))}${c0.korea ? ` · 한국 ${c0.place['한국']}위` : ' · 한국 미출전'}</div>` : ''}
      ${up.length && part !== 'past' ? `<div class="tiny muted">다가오는 일정: ${up.map(e => `${mdTxt(e.d)} ${e.k === 'final' ? '최종 명단 발표' : '개막'} (${NAT.T[e.id.split('@')[0]].n})`).join(' · ')}</div>` : ''}
      ${N.ticket && st.phase === 'hs' && part !== 'past' ? `<div class="tiny muted">U-18 월드컵 출전권: ${N.ticket.u18wc ? '있음' : '없음 (아시아선수권 메달 필요)'}</div>` : ''}</div>`;
  }
  // ================================================================
  // 드래프트와 진로 (13장): 신청 → 구단 관찰 → 지명식(S25) → 첫 계약 → 미지명 경로(대학·육성)
  //   2029년 이후는 연도 프로필이 없는 가상 시즌 (13-2): 8월 1~31일 신청, 9월 21일 지명, 전년도 역순 10구단 × 5라운드, 스카우트 점수 55 이상
  //   지명식은 내 참가와 무관하게 매년 열린다
  // ================================================================
  const DR = {
    app: [8, 1], appEnd: [8, 31], news: [9, 14], day: [9, 21], rounds: 5, cut: 55,
    bonus: [[15000, 50000], [10000, 15000], [7000, 10000], [7000, 10000], [4000, 7000]],   // 13-4 계약금 기준표 (만원) — 1R · 2R · 3~4R · 5R [기본값, 실제 분포로 보정 필요]
    devCut: 50, colCut: 25, raise: 0.05,                                                     // 육성 테스트 기본점 · 대학 제안 하한 [기본값] · 금액 수정 5% (13-4)
    fav: 5,                                                                                  // 173차: 선호 구단이 나를 볼 때 지명 점수 +5 [기본값 M9]
    noise: 8,                                                                                // AI 선수 잠재 추정 오차 ±8, 관찰 5회당 1 감소, 최소 ±1 (13-6)
  };
  const COL = { names: ['연세대', '고려대', '성균관대', '한양대', '동국대', '경희대', '홍익대', '중앙대'], cohort: ['SP', 'SP', 'RP', 'C', 'IF', 'IF', 'OF'], adj: [-3, -1, 1, 3], base: 46 };   // 대학 8팀 · 학년당 7명 [기본값 6-3]
  function colWorld(st, myName) {
    const R = rng(st, 'cw'), list = [];
    COL.names.forEach((n, i) => { if (n === myName) return; list.push({ id: 'U' + i, name: n, lv: 'mid', reg: 0, base: Math.round((COL.base + gauss(R) * 1.5) * 10) / 10 }); });
    if (myName) list.unshift({ id: 'HS', name: myName, lv: 'mid', reg: 0, base: COL.base });
    return { sch: list, champ: {}, rest: {}, col: true };
  }
  const hsWorld = st => st.hw && !st.hw.col ? st.hw : st.hw0 || null;
  const colWorldOf = st => st.hw && st.hw.col ? st.hw : (st.cwV || (st.cwV = colWorld(st, null)));
  const wName = (W, id) => (W.sch.find(s => s.id === id) || { name: id }).name;
  const abilOf = p => clamp((S.ovrAt(p.r, simPos(p.pos)) - 30) * 2.5, 0, 100);   // 기용 기본값 눈금: 내부 OVR 52 → 55 [기본값]
  const LGN = st => st.hw && st.hw.col ? '대학리그' : '주말리그';
  const REGN = (st, r) => st.hw && st.hw.col ? '' : HW.reg[r];
  const gradeTxt = st => st.hw && st.hw.col ? `대학 ${st.hs.grade}학년` : `고${st.hs.grade}`;
  const drEligible = st => st.phase === 'hs' && st.hs && (st.hw.col ? st.hs.grade === 4 : st.hs.grade === 3);

  // ---------- 구단 관찰 (10-7 · 13-6): 고2 가을부터. 구단마다 보는 눈이 달라 같은 기록도 다르게 읽는다 ----------
  function drTaste(st, tid) { const R = rng(st, 'taste|' + tid); return { pow: 0.6 + R() * 0.8, con: 0.6 + R() * 0.8, eye: 0.6 + R() * 0.8, pit: 0.6 + R() * 0.8, scout: 0.7 + R() * 0.6 }; }   // scout: 스카우트 인력 (15-2)
  function drObserve(st, g, my, imp) {
    const H = st.hs, m = +g.date.slice(5, 7), grade = H.grade, col = st.hw.col;
    if (!(col ? grade >= 3 : (grade === 3 || (grade === 2 && m >= 9)))) return;
    const R = rng(st, 'obs|' + g.k), seen = [];
    st.scout = st.scout || {};
    for (const t of GAME_DATA.teams) {
      const tz = drTaste(st, t.id), p = (imp ? 0.55 : 0.22) * tz.scout * (col ? 1 : hkScout(st)) * mbScout(st);   // 33-1 중학교 배경   // 33-1 학교 유형
      if (R() >= p) continue;
      const rep = st.scout[t.id] || (st.scout[t.id] = { n: 0, v: Math.round(50 + (abilOf(st.me) - 50) * 0.5) });
      let perf = 50;
      if (my && my.b.PA) { const b = my.b; perf = 50 + tz.con * 10 * (b.H - b.HR - b.D - b.T) + tz.pow * 14 * (b.D + b.T) + tz.pow * 22 * b.HR + tz.eye * 7 * b.BB - tz.eye * 4 * b.K - 3 * (b.AB - b.H); }   // 1안타 경기 ≈ 50, 멀티히트·장타면 60~75
      else if (my && my.p.outs) { const p0 = my.p; perf = 50 + tz.pit * (p0.outs + 3 * p0.K) - 8 * p0.ER - 4 * p0.BB; }
      else continue;
      rep.n++; rep.v = Math.round((rep.v * 0.85 + clamp(perf, 0, 100) * 0.15) * 10) / 10; seen.push(t.name);
    }
    if (seen.length && (imp || seen.length >= 3)) cand(st, 'me', 12, { grp: 'scout', cat: '스카우트', from: '에이전트', title: `👀 스카우트가 지켜본 경기 (${seen.length}개 구단)`, body: `${g.tour} ${g.rn || ''} 경기에 ${seen.join(', ')} 스카우트가 왔다.\n같은 경기라도 구단마다 보는 눈이 다르다.` });
  }
  const repTxt = r => !r || r.n < 3 ? '관찰 부족' : r.v >= 80 ? '1군 즉시 전력감' : r.v >= 68 ? '장래 주전 후보' : r.v >= 55 ? '지명 고려 대상' : '육성 필요';

  // ---------- 지명 풀과 점수 (13-6): 기용 기본값 0.4 + 시즌폼 0.35 + 포지션 숙련 0.15 + 수요 0.1 ----------
  function drPool(st, y) {
    const out = [], W = hsWorld(st), CW = colWorldOf(st);
    const form = {};
    if (st.phase === 'hs' && st.hs && st.hs.year === y) { const ids = Object.keys(st.hs.ps), v = ids.map(id => drVal(cGet(st.hs.ps[id]))).sort((a, b) => a - b); for (const id of ids) { const x = drVal(cGet(st.hs.ps[id])); form[id] = v.length > 1 ? 100 * v.filter(z => z < x).length / (v.length - 1) : 50; } }
    const add = (Wd, grade, kind) => { if (!Wd) return; for (const s of Wd.sch) for (const p of hwRoster(st, s.id, y, Wd)) if (p.grade === grade) {
      const ab = abilOf(p), R = rng(st, 'app|' + p.id + y);
      if (R() > clamp(0.25 + ab / 100 * 0.7, 0, 0.95)) continue;   // 신청 여부 [기본값]
      out.push({ id: p.id, p, name: p.name, sch: wName(Wd, s.id), lv: s.lv, pos: p.pos, ab, form: form[p.id] != null ? form[p.id] : 50, kind });
    } };
    add(W, 3, '고교'); add(CW, 4, '대학');
    if (st.drApp === y) { const me = st.me; out.push({ id: 'ME', me: true, name: me.name, sch: schName(st), lv: st.hw.col ? 'mid' : st.school, pos: me.pos, ab: abilOf(me), form: form.ME != null ? form.ME : 50, kind: st.hw.col ? '대학' : '고교' }); }
    return out;
  }
  function drOrder(st, y) {
    const ids = GAME_DATA.teams.map(t => t.id);
    if (st.lg && st.lg.cur) { const S1 = M.leagueStandings(st.lg); return S1.map(s => s.id).reverse(); }   // 전년도 역순
    const R = rng(st, 'dord|' + y); for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); const t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
    return ids;
  }
  function drNeed(st, tid, y) { const R = rng(st, 'need|' + tid + y), n = {}; for (const g of ['P', 'C', 'I', 'O']) n[g] = [100, 50, 50, 0][Math.floor(R() * 4)]; n.P = Math.max(n.P, 50); return n; }   // 공석 100 · 백업 50 · 포화 0 [기본값]
  function drScore(st, tid, x, need, y) {
    let ab = x.ab, form = x.form;
    if (x.me) { const r = st.scout && st.scout[tid]; if (r && r.n) form = 0.6 * form + 0.4 * r.v; }   // 내 선수: 잠재 없음, 관찰 보고서로 폼을 읽는다
    else { const err = Math.max(1, DR.noise - Math.floor((x.form !== 50 ? 10 : 2) / 5)) * drTaste(st, tid).scout; ab += (rng(st, `est|${tid}|${x.id}|${y}`)() - 0.5) * 2 * err; }
    const prof = x.me ? profOf(st.me, slotOf(st.me.pos)) : 100;
    if (x.me && st.fav === tid) form += DR.fav / 0.35;   // 173차 선호 구단 (점수 +DR.fav)
    return 0.4 * ab + 0.35 * form + 0.15 * prof + 0.1 * (need[grpOf(x.pos)] || 0) + (x.lv === 'strong' ? 3 : 0);   // 명문고 보너스 [기존 골글]
  }
  function drRun(st, y) {
    const pool = drPool(st, y), order = drOrder(st, y), needs = {}, picks = [], taken = new Set();
    for (const t of order) needs[t] = drNeed(st, t, y);
    for (let r = 1; r <= DR.rounds; r++) order.forEach((tid, i) => {
      let best = null, bs = -1;
      for (const x of pool) { if (taken.has(x.id)) continue; const s = drScore(st, tid, x, needs[tid], y); if (s > bs) { bs = s; best = x; } }
      if (!best || bs < DR.cut) return;   // 55점 미만이면 지명권 행사 안 함
      taken.add(best.id); const g = grpOf(best.pos); needs[tid][g] = Math.max(0, needs[tid][g] - 50);
      picks.push([r, picks.length + 1, tid, best.id, best.name, best.sch, best.pos, Math.round(bs), best.kind]);
    });
    frDraft(st, y, pool, picks);
    const un = pool.filter(x => !taken.has(x.id)).sort((a, b) => b.ab - a.ab).slice(0, 8).map(x => [x.id, x.name, x.sch, x.pos, x.kind]);
    return { y, picks, un, n: pool.length, applied: st.drApp === y };
  }

  // ---------- 달력 사건 (매년) ----------
  function drPlan(st, H) {
    const y = H.year;
    H.ev.push({ d: ymd(y, 5, 15), k: "favIv" });   // 173차 (사용자 요청): 지명 전 인터뷰에서 선호 구단 [날짜 기본값 M9]
    H.ev.push({ d: ymd(y, DR.app[0], DR.app[1]), k: 'drApp' }, { d: ymd(y, DR.news[0], DR.news[1]), k: 'drNews' }, { d: ymd(y, DR.day[0], DR.day[1]), k: 'draft' });
  }
  EV_HOOK.favIv = st => {
    if (!drEligible(st)) return false;
    const top = Object.keys(st.scout || {}).sort((a, b) => st.scout[b].v - st.scout[a].v).slice(0, 3).map(t => tName(st, t));
    mail(st, { cat: "사람", from: "스포츠 기자", title: "🎤 인터뷰 — 가고 싶은 구단이 있습니까?", body: `드래프트를 앞둔 인터뷰. "어느 구단 유니폼을 입고 싶습니까?"\n\n여기서 말한 구단은 나를 지명할 때 조금 더 적극적이 된다 (지명 점수 +${DR.fav}).${top.length ? `\n지금 관심이 큰 구단: ${top.join(" · ")}` : ""}\n나중에 마음이 바뀌면 내 선수 화면에서 다시 고를 수 있다.`, need: { kind: "fav", soft: true, exp: "답이 없으면 선호 구단 없이 지명을 기다린다", opts: GAME_DATA.teams.map(t => [t.id, t.name]).concat([["any", "어디든 감사하다"]]) }, due: addDays(st.date, 14) }, true);
    return false;
  };
  EV_HOOK.drApp = st => {
    if (!drEligible(st)) return false;
    const me = st.me, col = st.hw.col, top = Object.keys(st.scout || {}).map(t => [t, st.scout[t]]).sort((a, b) => b[1].v - a[1].v).slice(0, 3);
    mail(st, { cat: '중요', from: '에이전트', title: `📝 ${st.hs.year} 신인 드래프트 참가 신청 (~${mdTxt(ymd(st.hs.year, DR.appEnd[0], DR.appEnd[1]))})`, body: `신청 기간이 열렸다. 신청한 선수만 지명 대상이 된다.\n지명식 ${mdTxt(ymd(st.hs.year, DR.day[0], DR.day[1]))} · ${DR.rounds}라운드 · 10개 구단.\n\n구단 보고서 (숫자 대신 말로):\n${top.length ? top.map(([t, r]) => `· ${tName(st, t)}: ${repTxt(r)} (관찰 ${r.n}회)`).join('\n') : '· 아직 관찰 기록이 적다'}\n\n${col ? '대학 4학년이라 이번이 마지막 재도전이다.' : '신청하지 않으면 대학 진학을 준비한다.'}`, need: { kind: 'drapp', opts: col ? [['apply', '드래프트 신청'], ['skip', '신청하지 않는다']] : [['apply', '드래프트 신청'], ['col', '대학 진학 준비 (신청 안 함)']] }, due: ymd(st.hs.year, DR.appEnd[0], DR.appEnd[1]) }, true);
    return false;
  };
  EV_HOOK.drNews = st => {
    for (const m of st.mail) if (m.need && m.need.kind === 'drapp' && !m.done) m.done = 'late';   // 신청 기한 지남 = 미신청
    const y = st.hs.year, pool = drPool(st, y).sort((a, b) => b.ab - a.ab), needs = GAME_DATA.teams.map(t => { const n = drNeed(st, t.id, y); return `${t.name}: ${['P', 'C', 'I', 'O'].filter(g => n[g] >= 100).map(g => ({ P: '투수', C: '포수', I: '내야', O: '외야' })[g]).join('·') || '즉시 전력'}`; });
    cand(st, drEligible(st) ? 'me' : 'none', drEligible(st) ? 10 : 33, { cat: '드래프트', title: `📋 ${y} 신인 드래프트 참가자 ${pool.length}명 확정`, body: `주목 선수: ${pool.slice(0, 6).map(x => `${x.me ? st.me.name + ' (나)' : x.name}(${x.sch} ${POS_KO[x.pos] || x.pos})`).join(', ')}\n\n구단별 보강 예상\n${needs.join('\n')}` });
    return false;
  };
  EV_HOOK.draft = st => {
    const y = st.hs.year, R0 = drRun(st, y), me = st.me, seq0 = st.mailSeq;
    st.drafts = st.drafts || {}; st.drafts[y] = R0;
    for (const k of Object.keys(st.drafts)) if (+k < y - 2) delete st.drafts[k];   // 3년치만 저장
    const mine = R0.picks.find(p => p[3] === 'ME'), mates = R0.picks.filter(p => p[5] === schName(st) && p[3] !== 'ME');
    UI.drN = 0; UI.drBig = false;
    if (mine) {
      const [r, no, tid] = mine, rg = DR.bonus[r - 1], same = R0.picks.filter(p => p[0] === r), pct = same.length > 1 ? 1 - same.indexOf(mine) / (same.length - 1) : 0.5;
      const bonus = Math.round((rg[0] + (rg[1] - rg[0]) * pct) / 100) * 100, n = drNeed(st, tid, y), g = grpOf(me.pos);
      const alt = n[g] === 0 && (me.sub || []).find(p => n[grpOf(p)] >= 100);
      st.offer = { y, team: tid, round: r, pick: no, bonus, pos: me.pos, alt: alt || null, first: r <= 2 ? '캠프 성적에 따라 1군 개막 엔트리 검토' : '스프링캠프 평가 후 퓨처스 출전 검토', re: '캠프 종료 후 첫 보직 면담', due: addDays(st.date, 7), st: 'open', mod: false };
      st.hs.ev.push({ d: st.offer.due, k: 'offerDue' });
      mail(st, { cat: '중요', from: 'KBO', title: `📣 ${tName(st, tid)} ${r}라운드 (전체 ${no}순위) 지명!`, body: `${me.name}이(가) ${y} 신인 드래프트 ${r}라운드 전체 ${no}순위로 ${tName(st, tid)}의 지명을 받았다.\n지명은 예약이다. 계약을 마쳐야 선수가 된다.${mates.length ? `\n같은 학교: ${mates.map(p => `${p[4]} (${tName(st, p[2])} ${p[0]}R)`).join(', ')}` : ''}`, act: 'l-draft' }, true);
      drOfferMail(st);
      log(st, `${y} 신인 드래프트 ${tName(st, tid)} ${r}라운드 (전체 ${no}순위)`);
    } else if (R0.applied) {
      mail(st, { cat: '중요', from: '에이전트', title: `${y} 신인 드래프트 — 이름이 불리지 않았다`, body: `${DR.rounds}라운드까지 끝났지만 지명되지 않았다.${mates.length ? `\n같은 학교에서는 ${mates.map(p => p[4]).join(', ')}이(가) 뽑혔다.` : ''}\n\n남은 길을 정하자.`, act: 'l-draft' }, true);
      drPathMail(st);
    } else mail(st, { cat: '드래프트', title: `📣 ${y} 신인 드래프트 결과 — 1순위 ${R0.picks[0] ? `${R0.picks[0][4]}(${R0.picks[0][5]})` : '-'}`, body: `${R0.picks.length}명 지명.${mates.length ? `\n${schName(st)}: ${mates.map(p => `${p[4]} → ${tName(st, p[2])} ${p[0]}R`).join(', ')}` : ''}\nKBO 메뉴에서 지명식 전체를 볼 수 있다.`, act: 'l-draft' }, true);
    relDraft(st, R0);   // 축하·동기 소식은 내 지명 소식 다음에
    drStartMail(st, y, R0, seq0, R0.applied);
    if (R0.applied) {   // 빌드 98 (사용자 요청): 내가 참가한 지명식은 끝까지 봐야 지명 소식 → 계약 제안 → 축하 순서로 온다. 그 전에는 소식함에 넣지 않는다
      const hold = st.mail.concat(st.cand).filter(m => m.spoil === y).sort((a, b) => a.id - b.id);
      st.mail = st.mail.filter(m => m.spoil !== y); st.cand = st.cand.filter(m => m.spoil !== y); st.drHold = { y, L: hold };
    }
    return R0.applied ? 'stop' : false;
  };
  // 지명식 시작 메일 (사용자 요청): '지명식이 열렸다 — 처음부터 볼까, 결과만 볼까'. 그날 나온 결과 메일은 지명식을 보기 전까지 숨긴다 (미리 결과를 알지 않게)
  function drStartMail(st, y, R0, seq0, mineIn) {
    for (const x of st.mail.concat(st.cand)) if (x.id > seq0) x.spoil = y;
    const top = R0.picks[0];
    mail(st, { cat: '중요', from: 'KBO', title: `📣 ${y} 신인 드래프트 지명식 시작`, body: `${y} KBO 신인 드래프트 지명식이 열렸다. 참가 ${R0.n}명 · ${DR.rounds}라운드.${mineIn ? '\n내 이름이 불릴지 지켜보자.' : ''}\n\n처음부터 한 명씩 지켜볼 수도 있고, 결과만 바로 볼 수도 있다.${top ? '' : ''}`, act: 'l-draft', dy: y }, true);
  }
  const drSpoil = (st, m) => m.spoil && !(st.drSeen || {})[m.spoil] && m.date === st.date;   // 아직 안 본 그날 지명식 결과
  function drRelease(st) { const Hd = st.drHold; if (!Hd) return; delete st.drHold; for (const m of Hd.L) { m.id = ++st.mailSeq; delete m.spoil; st.mail.unshift(m); st.newMail = (st.newMail || 0) + 1; } st.drSeen = st.drSeen || {}; st.drSeen[Hd.y] = 1; }
  function drSeen(st, y) { if (!y) return; if (st.drHold && String(st.drHold.y) === String(y)) { drRelease(st); save(); } st.drSeen = st.drSeen || {}; if (!st.drSeen[y]) { st.drSeen[y] = 1; save(); } }
  EV_HOOK.offerDue = st => { const o = st.offer; if (o && (o.st === 'open' || o.st === 'hold')) { o.st = 'expired'; drCloseOffer(st, 'expired'); mail(st, { cat: '중요', from: '에이전트', title: '계약 기한이 지났다', body: `${tName(st, o.team)}의 제안 기한이 끝났다. 진학 상담으로 넘어간다.` }, true); drPathMail(st); return 'stop'; } return false; };
  function drCloseOffer(st, why) { for (const m of st.mail) if (m.need && m.need.kind === 'offer' && !m.done) m.done = why; }
  function drOfferMail(st) {
    drCloseOffer(st, 'old');
    const o = st.offer, me = st.me;
    const opts = [['accept', '바로 수락']]; if (!o.mod) opts.push(['money', '에이전트에게 수정 요청: 계약금'], ['pos', `에이전트에게 수정 요청: ${POS_KO[me.pos]}로 먼저 평가`]); opts.push(['hold', '기한까지 보류']);
    mail(st, { cat: '중요', from: '에이전트', title: `💼 ${tName(st, o.team)} 첫 계약 제안 (${mdTxt(o.due)}까지)`, body: `■ 계약 조건\n· 계약금 ${wonTxt(o.bonus)}\n\n■ 구단 육성 계획\n· 포지션: ${POS_KO[o.pos]}로 평가 시작${o.alt ? `, ${POS_KO[o.alt]} 수비 병행 권고` : ''}\n· 첫 실전: ${o.first}\n· 재평가: ${o.re}\n\n지명팀 제안은 하나, 7일 유효. 한 항목 수정 요청은 한 번만 된다. 보류해도 기한은 그대로다.`, need: { kind: 'offer', opts }, due: o.due }, true);
  }
  function drPathMail(st) {
    const ab = abilOf(st.me), col = st.hw.col, opts = [];
    if (!col && ab >= DR.colCut) opts.push(['col', `대학 진학 (${COL.names[Math.floor(rng(st, 'cofr')() * COL.names.length)]} 제안 · 4년 뒤 재도전)`]);
    if (st.devFail !== (col ? 'col' : 'hs')) opts.push(['dev', '육성선수 테스트를 본다']);   // 같은 졸업 때 떨어진 테스트는 다시 못 본다 (점수가 같아 같은 날 무한 반복되던 것, M9 경로 검증)
    opts.push(['quit', '야구를 그만둔다']);
    mail(st, { cat: '중요', from: '에이전트', title: '진로 상담', body: `졸업까지 ${col ? '대학' : '고교'} 일정은 그대로 이어진다.\n· 대학: 8팀 리그 14경기 + 상위 4팀 대회, 4학년 때 드래프트 재신청\n· 육성선수 테스트: 기본점 ${DR.devCut} 이상이면 육성 계약 (퓨처스부터, 정식 등록 전 1군 불가)`, need: { kind: 'path', opts } }, true);
  }
  function drAnswer(st, m, opt) {
    const k = m.need.kind, o = st.offer;
    if (k === 'drapp') {
      if (st.phase !== 'hs') return;
      if (opt === 'apply') { st.drApp = st.hs.year; mail(st, { cat: '드래프트', from: '에이전트', title: '드래프트 신청 완료', body: `신청서를 냈다. 남은 경기에도 스카우트가 온다.` }); }
      else { st.drApp = null; st.path = opt === 'col' ? 'col' : null; mail(st, { cat: '드래프트', from: '에이전트', title: opt === 'col' ? '대학 진학 준비' : '드래프트 미신청', body: opt === 'col' ? '올해는 신청하지 않고 대학 진학을 준비한다. 졸업 때 대학으로 간다.' : '신청하지 않았다. 졸업 때 진로를 다시 정한다.' }); }
      return;
    }
    if (k === 'offer') {
      if (!o || !(o.st === 'open' || o.st === 'hold') || st.phase !== 'hs') return;
      if (opt === 'accept') { o.st = 'signed'; nwPop(st, { ic: '✍️', k: 'CONTRACT', t: `${tName(st, o.team)} 입단 계약!`, m: `${o.round}라운드 · 계약금 ${wonTxt(o.bonus)}` }); epOf(st).draft = epDraft(st, o.team); drCloseOffer(st, 'accept'); st.draft = { team: o.team, round: o.round, pick: o.pick, bonus: o.bonus, plan: { pos: o.pos, alt: o.alt, first: o.first }, signed: st.date }; if (o.campTest) st.campTest = o.campTest; mail(st, { cat: '중요', from: tName(st, o.team), title: `✍️ ${tName(st, o.team)}와 계약`, body: `계약금 ${wonTxt(o.bonus)}. 입금과 캠프 등록은 졸업 뒤 합류일에 처리된다.\n고교 일정은 졸업까지 그대로 이어진다.${o.campTest ? `\n캠프 초반 ${POS_KO[o.campTest]} 테스트와 종료 면담이 예약됐다.` : ''}` }, true); log(st, `${tName(st, o.team)} 입단 계약 (계약금 ${wonTxt(o.bonus)})`); }
      else if (opt === 'money' || opt === 'pos') {
        o.mod = true;
        if (opt === 'money') { const ok = rng(st, 'raise|' + o.team)() < 0.7; if (ok) o.bonus = Math.round(o.bonus * (1 + DR.raise) / 100) * 100; mail(st, { cat: '중요', from: '에이전트', title: ok ? '계약금 5% 인상 수락' : '계약금은 그대로', body: ok ? `구단 잔여 예산 안에서 ${wonTxt(o.bonus)}로 올렸다.` : '구단 예산이 빠듯하다. 금액은 그대로다.' }, true); }
        else { o.campTest = st.me.pos; o.alt = null; mail(st, { cat: '중요', from: '에이전트', title: '포지션 요청 수락', body: `금액은 그대로 두고, 캠프에서 ${POS_KO[st.me.pos]}로 먼저 평가받기로 했다. 캠프 초반 테스트와 종료 면담이 예약된다.` }, true); }
        drOfferMail(st);
      } else if (opt === 'hold') { o.st = 'hold'; mail(st, { cat: '중요', from: '에이전트', title: '계약 보류', body: `${mdTxt(o.due)}까지 답하지 않으면 제안이 끝난다. 에이전트 방에서 언제든 수락할 수 있다.` }); }
      return;
    }
    if (k === 'path') { if (st.phase !== 'hs') return; st.path = opt; mail(st, { cat: '드래프트', from: '에이전트', title: opt === 'col' ? '대학 진학 확정' : opt === 'dev' ? '육성선수 테스트 신청' : '은퇴 결심', body: opt === 'col' ? '졸업하면 대학으로 간다. 4학년 때 다시 도전하자.' : opt === 'dev' ? '졸업 무렵 테스트를 본다.' : '졸업과 함께 유니폼을 벗는다.' }); }
  }
  // 졸업 (고3 · 대학 4학년 연말)
  function hsGraduate(st) {
    const me = st.me, col = st.hw.col; hscSave(st);
    if (st.draft && st.draft.signed) { ageUp(st); if (col) { st.hw = st.hw0 || st.hw; } st.hs = null; newPro(st); return 'stop'; }
    if (st.path === 'dev') {
      const s = 0.6 * abilOf(me) + 0.4 * (st.scout ? Object.values(st.scout).reduce((a, r) => a + r.v, 0) / Math.max(1, Object.keys(st.scout).length) : 50);
      if (s >= DR.devCut && !(st.devOffer && st.devOffer.ok)) {   // 빌드 98 (사용자 요청): 합격 → 구단 제안 → 내가 받아야 입단
        if (st.devOffer) { if (!st.mail.some(m => m.need && m.need.kind === 'devOffer' && !m.done)) { st.devOffer.ok = 1; return hsGraduate(st); } return 'stop'; }
        const tid = GAME_DATA.teams.map(t => t.id).sort((a, b) => (drNeed(st, b, st.hs.year)[grpOf(me.pos)] || 0) - (drNeed(st, a, st.hs.year)[grpOf(me.pos)] || 0))[0];
        st.devOffer = { team: tid, s: Math.round(s) };
        mail(st, { cat: '중요', from: `${tName(st, tid)} 스카우트`, title: `💼 ${tName(st, tid)} 육성선수 제안 (테스트 ${Math.round(s)}점 합격)`, body: `테스트를 통과했다. ${jo(tName(st, tid), '이', '가')} 육성선수 계약을 제안했다.\n\n■ 조건\n· 계약금 없음 · 연봉 ${wonTxt(B.money.minSal)}\n· 퓨처스에서 시작, 정식 선수로 등록되기 전에는 1군에 나갈 수 없다\n· 5월부터 매주 월요일 정식 등록을 검토한다\n\n받아들이면 입단하고, 거절하면 다른 길을 찾는다.`, need: { kind: 'devOffer', opts: [['yes', '제안을 받는다 — 입단'], ['no', '거절한다']] } }, true);
        return 'stop';
      }
      if (st.devOffer && st.devOffer.ok) {
        const tid = st.devOffer.team; st.devOffer = null; GAME_DATA.teams.map(t => t.id).sort((a, b) => (drNeed(st, b, st.hs.year)[grpOf(me.pos)] || 0) - (drNeed(st, a, st.hs.year)[grpOf(me.pos)] || 0))[0];
        st.draft = { team: tid, round: 0, bonus: 0, dev: true, signed: st.date };
        nwPop(st, { ic: '✍️', k: 'CONTRACT', t: `${tName(st, tid)} 육성선수 입단!`, m: '퓨처스에서 시작한다' });
        mail(st, { cat: '중요', from: tName(st, tid), title: `✍️ ${jo(tName(st, tid), '과', '와')} 육성선수 계약`, body: `계약서에 서명했다. 퓨처스부터 시작하고, 정식 선수로 등록되기 전에는 1군에 나갈 수 없다.` }, true);
        log(st, `육성선수 입단 → ${tName(st, tid)}`); ageUp(st); if (col) st.hw = st.hw0 || st.hw; st.hs = null; newPro(st); return 'stop';
      }
      st.path = null; st.devFail = col ? 'col' : 'hs'; mail(st, { cat: '중요', from: '에이전트', title: `육성선수 테스트 불합격 (${Math.round(s)}점)`, body: `기본점 ${DR.devCut}에 못 미쳤다.${col ? '' : ' 대학 진학은 아직 가능하다.'}` }, true); drPathMail(st); return 'stop';
    }
    if (st.path === 'col' && !col) {
      ageUp(st); st.hw0 = st.hw; if (st.me.pu) roleMail(st, '고교 야구부 감독');
      const cn = COL.names[Math.floor(rng(st, 'cofr')() * COL.names.length)];
      st.hw = colWorld(st, cn); st.colName = cn; st.cum = {};
      st.hs = newColYear(st, 1); st.date = hwNextDate(st); st.wk = weekKey(st.date);
      st.grant = null; st.trial = null; st.mgr = null; st.mon = null; st.path = null; st.offer = null; st.scout = {};
      nwPop(st, { ic: '🎓', k: 'UNIVERSITY', t: `${cn} 합격!`, m: '대학야구에서 4년 — 다시 프로에 도전한다' });
      mail(st, { cat: '중요', from: `${cn} 야구부`, title: `🎓 ${cn} 입학`, body: `대학야구에서 4년을 보낸다. 8팀 리그 14경기와 상위 4팀 대회. 4학년 8월에 드래프트를 다시 신청할 수 있다.` }, true);
      log(st, `${cn} 진학`); return 'stop';
    }
    if (st.path === 'quit') { retire(st, col ? '대학 졸업 후 야구를 그만뒀다' : '고교 졸업 후 야구를 그만뒀다'); return 'stop'; }
    if (!(st.mail.some(m => m.need && m.need.kind === 'path' && !m.done))) drPathMail(st);
    return 'stop';
  }
  // 대학 한 해 (13-5): 8팀 홈·원정 14경기(봄 7 · 가을 7) + 상위 4팀 대회 [기본값 일정]
  function newColYear(st, grade) {
    const y = 2026 + (st.me.age - 15), R = rng(st, 'coly|' + grade);
    const H = { grade, year: y, col: true, cal: [], ev: [], tours: {}, lg: {}, ps: {}, ts: {}, aw: [], stat: T.emptyStat(), prac: T.emptyStat(), wl: [0, 0], best: {}, out: {}, i: 0, spSlot: Math.floor(R() * 4), pts: {} };
    const ids = st.hw.sch.map(s => s.id);
    for (const [half, d0, flip] of [['전반기', satOnOrAfter(ymd(y, 4, 4)), 0], ['후반기', satOnOrAfter(ymd(y, 9, 5)), 1]]) {
      H.lg[half] = {}; ids.forEach(id => { H.lg[half][id] = [0, 0, 0, 0, 0]; });
      const rot = ids.slice(1);
      for (let w = 0; w < 7; w++) {
        const ring = [ids[0]].concat(rot);
        for (let i = 0; i < 4; i++) { const a = ring[i], b = ring[7 - i], sw = (w + i + flip) % 2; H.cal.push({ k: `${y}|대학리그 ${half}|${H.cal.length}`, date: addDays(d0, w * 7), tour: '대학리그 ' + half, rn: `${w + 1}주차`, a: sw ? b : a, h: sw ? a : b, rule: 'league', ko: false }); }
        rot.unshift(rot.pop());
      }
      H.ev.push({ d: addDays(d0, 7 * 6 + 1), k: 'lgEnd', half });
    }
    H.ev.push({ d: wkdayOnOrAfter(ymd(y, 10, 26)), k: 'tour', t: '대학 왕중왕전', how: 'top4' }, { d: ymd(y, 12, 20), k: 'yearAw' }, { d: ymd(y, 12, 27), k: 'end' });
    drPlan(st, H);
    return H;
  }

  // ---------- S25 지명식 화면 ----------
  function drWatch(st, y) {
    const R0 = drRun(st, y); st.drafts = st.drafts || {}; st.drafts[y] = R0; for (const k of Object.keys(st.drafts)) if (+k < y - 2) delete st.drafts[k];
    const hsW = hsWorld(st), mates = R0.picks.filter(p => hsW && p[5] === (hsW.sch[0] || {}).name);
    const mine = R0.picks.filter(p => p[2] === st.lg.my), seq0 = st.mailSeq;
    mail(st, { cat: '드래프트', title: `📣 ${y} 신인 드래프트 — 1순위 ${R0.picks[0] ? `${R0.picks[0][4]}(${R0.picks[0][5]})` : '-'}`, body: `${R0.picks.length}명 지명.\n우리 구단: ${mine.map(p => `${p[0]}R ${p[4]}(${p[5]} ${POS_KO[p[6]] || p[6]})`).join(', ') || '없음'}${mates.length ? `\n모교 후배: ${mates.map(p => `${p[4]} → ${tName(st, p[2])} ${p[0]}R`).join(', ')}` : ''}`, act: 'l-draft' }, true);
    drStartMail(st, y, R0, seq0, false);
  }
  // ---------- KBO 시상식 (사용자 요청): '시상식이 열렸다 — 처음부터 볼까, 결과만 볼까'. 보기 전에는 결과 메일·내 수상 팝업을 숨긴다 ----------
  // 180차: 타이틀 옆에 그 기록을 붙인다
  function awStat(k, e) {
    if (!e) return ''; const b = e.bat, p = e.pit, pitW = /다승|평균자책|세이브|탈삼진|투수/.test(k) || (!b && p), w = `WAR ${(+e.war || 0).toFixed(1)}`;
    const X = { '타격왕': b && `타율 ${avg3(b.H, b.AB)}`, '안타왕': b && `${b.H}안타`, '홈런왕': b && `${b.HR}홈런`, '타점왕': b && `${b.RBI}타점`, '도루왕': b && `${b.SB || 0}도루`, '다승왕': p && `${p.W}승`, '평균자책점왕': p && `평균자책 ${f2(p.ER * 27 / p.outs)}`, '세이브왕': p && `${p.SV || 0}세이브`, '탈삼진왕': p && `${p.K || 0}탈삼진` }[k];
    if (X) return X;
    return pitW || (p && isP(e.pos)) ? `${p.W}승 ${p.L}패${p.SV ? ` ${p.SV}세이브` : ''} · 평균자책 ${p.outs ? f2(p.ER * 27 / p.outs) : '-'} · ${w}` : b ? `타율 ${avg3(b.H, b.AB)} · ${b.HR}홈런 · ${b.RBI}타점 · ${w}` : w;
  }
  function awLines(aw, tn) {   // 시상 메일 공통 글
    const w = (k, e) => e ? `${k}: ${e.name}(${tn(e.team)}) — ${awStat(k, e)}` : '';
    return [w('MVP', aw.mvp), w('신인왕', aw.roy), w('올해의 투수', aw.poy)].concat('', Object.entries(aw.titles || {}).map(([k, e]) => w(k, e))).filter((x, i) => x || i === 3).join('\n');
  }

  function awcMake(st, y, aw, seq0, mineIn) {
    if (!aw) return;
    let wk = ''; const who = e => e ? [e.name, tName(st, e.team), e.id === 'ME', awStat(wk, e), e.id] : null, rows = [];
    for (const [k, e] of Object.entries(aw.titles || {})) if (e) { wk = k; rows.push(['타이틀', k].concat(who(e))); } wk = '';
    for (const [k, L0] of Object.entries(aw.gg || {})) for (const e of L0 || []) if (e) rows.push(['골든글러브', POS_KO[k] || M.POS_KO[k] || k].concat(who(e)));
    if (aw.roy) rows.push(['', '신인왕'].concat(who(aw.roy)));
    if (aw.poy) rows.push(['', '올해의 투수상'].concat(who(aw.poy)));
    if (aw.mvp) rows.push(['', 'MVP'].concat(who(aw.mvp)));
    st.awc = { y: String(y), date: st.date, rows };
    const key = 'aw' + y;
    for (const x of st.mail.concat(st.cand)) if (x.id > seq0) x.spoil = key;
    mail(st, { cat: '중요', from: 'KBO', title: `🏆 ${y} KBO 시상식`, body: `${y} 시즌 시상식이 열렸다. 타이틀 · 골든글러브 · 신인왕 · 올해의 투수상 · MVP 순서로 발표한다.${mineIn ? '\n내 이름도 후보에 올라 있다.' : ''}\n\n처음부터 하나씩 볼 수도 있고, 결과만 바로 볼 수도 있다.`, act: 'l-awc', dy: String(y) }, true);
  }
  const awcHeld = st => !!(st.awc && st.awc.date === st.date && !(st.drSeen || {})['aw' + st.awc.y]);
  function awcClick(st, act, v) {
    drStop(); const A = st.awc; if (!A) { UI.page = null; return; }
    if (act === 'l-awc') { const [md] = String(v || 'all').split('|'); UI.page = 'awc'; if (md === 'all') { UI.awN = A.rows.length; drSeen(st, 'aw' + A.y); } else { UI.awN = 0; awcAuto(st); } }
    else if (act === 'l-awc-all') { UI.awN = A.rows.length; drSeen(st, 'aw' + A.y); }
    else if (act === 'l-awc-x') { UI.page = null; if (UI.awN >= A.rows.length) drSeen(st, 'aw' + A.y); }
  }
  function awcAuto(st) {   // 한 부문씩 발표: 보통 1.2초, 내 수상·MVP·올해의 투수상은 2.4초 [기본값 M9]
    const A = st.awc;
    const step = () => {
      UI.drT = null; if (UI.page !== 'awc') return;
      UI.awN = Math.min(A.rows.length, (UI.awN || 0) + 1);
      if (UI.awN >= A.rows.length) { drSeen(st, 'aw' + A.y); rerender(); return; }
      const r = A.rows[UI.awN]; UI.drT = setTimeout(step, r && (r[4] || !r[0]) ? 2400 : 1200);
      rerender(); const L = document.querySelectorAll('.l-awc-row'), last = L[L.length - 1]; if (last) last.scrollIntoView({ block: 'nearest' });
    };
    UI.drT = setTimeout(step, 900);
  }
  function viewAwc(st) {
    const A = st.awc; if (!A) return `<div class="l-wrap"><div class="panel">열린 시상식이 없다.<button class="btn" data-act="l-awc-x">닫기</button></div></div>`;
    const n = Math.min(A.rows.length, UI.awN == null ? A.rows.length : UI.awN), done = n >= A.rows.length;
    const row = (r, i) => `<div class="l-awc-row${r[4] ? ' me' : ''}${!r[0] ? ' big' : ''}${i === n - 1 && !done ? ' l-dr-new' : ''}"><span class="cat">${esc(r[0] ? `${r[0]} · ${r[1]}` : r[1])}</span><b>${r[4] ? '🎉 ' : ''}${r[4] ? esc(`${st.me.name} (나)`) : pn(r[6], r[2])}</b><span class="tiny muted">${esc(r[3])}</span>${r[5] ? `<span class="small">${esc(r[5])}</span>` : ''}</div>`;
    const nxt = !done ? A.rows[n] : null;
    return `<div class="l-wrap"><div class="panel l-awc"><div class="row"><h3 style="margin:0">🏆 ${A.y} KBO 시상식</h3><span class="spacer"></span><button class="l-link" data-act="l-awc-x">닫기 ✕</button></div>
      ${A.rows.slice(0, n).map(row).join('')}
      ${nxt ? `<div class="l-awc-row next"><span class="cat">${esc(nxt[0] ? `${nxt[0]} · ${nxt[1]}` : nxt[1])}</span><b>두구두구…</b></div>` : ''}
      ${done ? '' : `<div class="row" style="gap:6px;margin-top:8px">${UI.drT ? '<span class="small">🔴 발표 중… </span>' : ''}<span class="spacer"></span><button class="btn small go" data-act="l-awc-all">결과만 보기</button></div>`}</div></div>`;
  }
  function viewDraft(st) {
    const ys = Object.keys(st.drafts || {}).sort(), y = UI.drY && st.drafts[UI.drY] ? UI.drY : ys[ys.length - 1], R0 = y && st.drafts[y];
    if (!R0) return `<div class="l-wrap"><div class="panel"><h3>신인 드래프트</h3><div class="small muted">아직 열린 지명식이 없다. 매년 ${DR.day[0]}월 ${DR.day[1]}일.</div><button class="btn" data-act="l-dr-x">닫기</button></div></div>`;
    const all = R0.picks, n = Math.min(all.length, UI.drN == null ? all.length : UI.drN), shown = all.slice(0, n), my = schName(st), hsN = st.schoolName || (B.school[st.school] || [])[0], done = n >= all.length && !UI.drBig;
    const nm = p => p[3] === 'ME' ? `${esc(st.me.name)} (나)` : pn(drPid(st, y, p), p[4]), nth = p => all.filter(q => q[0] === p[0]).indexOf(p) + 1, tc = t => G().TEAMCOLOR(t) || '#3d4a5c';
    const row = p => `<div class="l-draft-row${p[3] === 'ME' ? ' me' : p[5] === my || p[5] === hsN ? ' fr' : ''}"><span class="pk">${p[0]}R ${p[1]}</span><span class="tm">${esc(tName(st, p[2]))}</span><span>${nm(p)} <span class="tiny muted">${esc(p[5])} · ${POS_KO[p[6]] || p[6]} · ${p[8] || ''}</span></span></div>`;
    const head = `<div class="row"><h3 style="margin:0">${y} KBO 신인 드래프트</h3><span class="spacer"></span><button class="l-link" data-act="l-dr-x">닫기 ✕</button></div>`;
    if (!done) {   // 180차 (사용자 요청 2): 지명식 현장
      const p = shown[n - 1], nx = all[n], iMe = all.findIndex(q => q[3] === 'ME'), part = R0.applied || iMe >= 0 || R0.un.some(u => u[0] === 'ME'), got = iMe >= 0 && n > iMe ? all[iMe] : null;
      const card = p ? `<div class="l-drcard l-whoosh" style="--tc:${tc(p[2])}"><div class="no">${p[0]}라운드 ${nth(p)}번 <span>전체 ${p[1]}순위</span></div><div class="tm">${esc(tName(st, p[2]))}</div><div class="nm">${p[3] === 'ME' ? esc(st.me.name) : esc(p[4])}</div><div class="sc">${esc(p[5])} · ${POS_KO[p[6]] || p[6]}</div></div>` : `<div class="l-drcard" style="--tc:#1f3a68"><div class="nm">잠시 뒤 시작합니다</div><div class="sc">참가 ${R0.n}명 · ${DR.rounds}라운드</div></div>`;
      const big = UI.drBig && got ? `<div class="l-mypick" style="--tc:${tc(got[2])}"><div class="hof-confetti">${Array.from({ length: 36 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-duration:${2.2 + (i % 5) * 0.4}s;animation-delay:${((i % 12) * 0.13).toFixed(2)}s;background:${['#facc15', '#ef4444', '#3b82f6', '#22c55e', '#ffffff'][i % 5]}"></i>`).join('')}</div><div class="l-mp-in"><div class="t1">${esc(tName(st, got[2]))}</div><div class="t2">${got[0]}라운드 ${nth(got)}번 · 전체 ${got[1]}순위</div><div class="t3">${esc(st.me.name)}</div><div class="t4">${esc(jo(tName(st, got[2]), '이', '가'))} ${esc(jo(st.me.name, '을', '를'))} 지명했다!</div><div class="t5">${esc(got[5])} · ${POS_KO[got[6]] || got[6]}</div><button class="btn go" data-act="l-dr-go">무대로 나간다 ›</button></div></div>` : '';
      return `<div class="l-wrap"><div class="panel">${head}
        <div class="l-drhall">${pxImg('draft', 'l-drbg')}<div class="l-drscr"><div class="hd">${p ? p[0] : 1}라운드 · ${n}/${all.length}명</div>${card}</div></div>
        ${part ? `<div class="l-drseat">${pxImg('drtable', 'l-drbg', teamColor(st))}<div class="cap">${got ? `✅ ${esc(tName(st, got[2]))} 지명! (${got[0]}라운드 ${nth(got)}번)` : `내 자리 · ${esc(st.me.name)} — ${n ? '이름이 불리기를 기다리고 있다' : '지명식이 곧 시작된다'}`}</div></div>` : ''}
        <div class="l-drnext small">${nx ? `다음 순서: <b>${esc(tName(st, nx[2]))}</b> (${nx[0]}라운드 ${nth(nx)}번)` : ''}</div>
        <div class="l-drtick">${shown.slice(-5, -1).reverse().map(row).join('')}</div>
        <div class="row" style="gap:6px;margin:10px 0 0;flex-wrap:wrap">${UI.drT ? '' : '<button class="btn small go" data-act="l-dr-go">▶ 이어 보기</button>'}<button class="btn small" data-act="l-dr-next">${UI.drT ? '멈추고 라운드별로' : '다음 라운드까지'}</button><button class="btn small" data-act="l-dr-mine">관심 선수 지명까지</button><button class="btn small" data-act="l-dr-all">전체 결과</button></div>
        ${n && !UI.drT ? `<details style="margin-top:8px" open><summary class="small">지금까지 지명된 ${n}명</summary>${shown.slice().reverse().map(row).join('')}</details>` : ''}</div>${big}</div>`;
    }
    const byTeam = GAME_DATA.teams.map(t => `<div class="small"><b>${esc(t.name)}</b> ${all.filter(p => p[2] === t.id).map(p => `${p[0]}R ${p[3] === 'ME' ? esc(st.me.name) : pn(drPid(st, y, p), p[4])}`).join(' · ') || '-'}</div>`).join('');
    const mates = s => { const L = all.filter(p => p[5] === s); return `<div class="small"><b>${esc(s)}</b> 지명 ${L.length}명${L.length ? `<br>${L.map(p => `· ${nm(p)} — ${esc(tName(st, p[2]))} ${p[0]}라운드 ${nth(p)}번 (전체 ${p[1]}순위)`).join('<br>')}` : ''}</div>`; };
    return `<div class="l-wrap"><div class="panel">${head}
      <div class="small muted">참가 ${R0.n}명 · ${DR.rounds}라운드 · 지명 ${all.length}명 (스카우트 점수 ${DR.cut}점 미만은 지명 포기)</div>
      ${ys.length > 1 ? `<div class="l-subt">${ys.map(k => `<button class="${k === y ? 'on' : ''}" data-act="l-dr-y" data-v="${k}">${k}</button>`).join('')}</div>` : ''}
      ${all.map(row).join('')}</div>
      <div class="panel"><h3>구단별 지명표</h3>${byTeam}</div><div class="panel"><h3>미지명 주요 선수</h3><div class="small">${R0.un.map(u => `${esc(u[0] === 'ME' ? st.me.name + ' (나)' : u[1])} (${esc(u[2])} ${POS_KO[u[3]] || u[3]})`).join(', ') || '-'}</div></div>
      <div class="panel"><h3>🎓 내 출신 학교 지명</h3>${mates(hsN)}${st.colName && st.colName !== hsN ? `<div style="height:6px"></div>${mates(st.colName)}` : ''}</div></div>`;
  }
  const drPid = (st, y, p) => { const lg = proLg(st), w = 'W:' + p[3]; return lg && lg.players[w] ? w : `D:${y}:${p[1]}`; };
  function draftClick(st, act, v) {
    const ys = Object.keys(st.drafts || {}).sort(), y = UI.drY && st.drafts[UI.drY] ? UI.drY : ys[ys.length - 1], R0 = y && st.drafts[y], all = R0 ? R0.picks : [], n0 = UI.drN || 0;
    drStop(); UI.drBig = false;
    if (act === 'l-draft' && v) {   // 메일에서: 처음부터 한 명씩(자동) · 결과만
      const [md, yy] = String(v).split('|'), R1 = st.drafts && st.drafts[yy]; UI.page = 'draft'; UI.drY = R1 ? yy : null;
      if (!R1) return;
      if (md === 'all') { UI.drN = R1.picks.length; drSeen(st, yy); } else { UI.drN = 0; drAuto(st, yy); }
    }
    else if (act === 'l-draft') { UI.page = 'draft'; UI.drY = null; if (UI.drN == null) UI.drN = 0; }
    else if (act === 'l-dr-x') { UI.page = null; const i = all.findIndex(p => p[3] === 'ME'); if (y && (UI.drN >= all.length || (i >= 0 && UI.drN > i))) drSeen(st, y); if (!st.drHold) { UI.art = null; UI.tab = 'home'; } }   // 내 이름이 불린 뒤에 닫으면 바로 제안을 받는다
    else if (act === 'l-dr-y') { UI.drY = v; UI.drN = all.length; }
    else if (act === 'l-dr-next') { const n = UI.drN || 0, r = all[n] ? all[n][0] : 99; let k = n; while (k < all.length && all[k][0] === r) k++; UI.drN = k; }
    else if (act === 'l-dr-mine') { const my = schName(st); const i = all.findIndex((p, j) => j >= (UI.drN || 0) && (p[3] === 'ME' || p[5] === my)); UI.drN = i >= 0 ? i + 1 : all.length; }
    else if (act === 'l-dr-all') UI.drN = all.length;
    if (act === 'l-dr-next' || act === 'l-dr-mine') { UI.drY = y; const i = all.findIndex(p => p[3] === 'ME'); if (i >= n0 && UI.drN > i) { UI.drN = i + 1; UI.drBig = true; return; } }   // 내 지명은 건너뛰지 않는다
    if (y && UI.drN >= all.length) drSeen(st, y);
  }
  // 지명식 자동 진행: 한 명씩 이름이 불린다. 나·모교·우리 구단 지명은 잠깐 멈춘다 [기본값 M9: 0.35초 · 1.6초]
  function drStop() { if (UI.drT) { clearTimeout(UI.drT); UI.drT = null; } }
  function drAuto(st, y) {
    const R0 = st.drafts[y], my = schName(st), lgMy = st.lg && st.lg.my;
    const step = () => {
      UI.drT = null; if (UI.page !== 'draft' || UI.drY !== y) return;
      const n = (UI.drN || 0) + 1; UI.drN = Math.min(R0.picks.length, n);
      if (R0.picks[UI.drN - 1] && R0.picks[UI.drN - 1][3] === 'ME') { UI.drBig = true; rerender(); return; }   // 내 지명: 애니메이션을 띄우고 기다린다
      if (UI.drN >= R0.picks.length) { drSeen(st, y); rerender(); return; }
      const p = R0.picks[UI.drN - 1], big = p && (p[3] === 'ME' || p[5] === my || p[2] === lgMy);
      UI.drT = setTimeout(step, big ? 1600 : 350);
      rerender();
    };
    UI.drT = setTimeout(step, 700);
  }
  // 에이전트 방 (고3 · 대학 4학년): 구단 보고서와 계약 제안
  function agentDraftPanel(st) {
    const o = st.drHold ? null : st.offer, rep = Object.keys(st.scout || {}).map(t => [t, st.scout[t]]).sort((a, b) => b[1].v - a[1].v);
    return `${o && (o.st === 'open' || o.st === 'hold') ? `<div class="panel"><h3>💼 ${esc(tName(st, o.team))} 제안 (${mdTxt(o.due)}까지)</h3><div class="small">${o.round}라운드 · 계약금 ${wonTxt(o.bonus)} · ${POS_KO[o.pos]}로 평가 시작${o.alt ? `, ${POS_KO[o.alt]} 병행` : ''}</div>${o.st === 'hold' ? '<button class="btn small go" data-act="l-offer-ok">지금 수락</button>' : ''}</div>` : ''}
      ${st.draft && st.draft.signed ? `<div class="panel small">✍️ ${esc(tName(st, st.draft.team))} 계약 완료 (${st.draft.round ? `${st.draft.round}라운드` : '육성선수'}) · 졸업 뒤 합류</div>` : ''}
      <div class="panel"><h3>구단 보고서</h3><div class="small muted">숫자 대신 구단이 쓰는 말로 보여 준다. 관찰은 ${st.hw.col ? '대학 3학년' : '고2 가을'}부터.</div>${rep.length ? rep.map(([t, r]) => `<div class="l-hrow small"><b>${esc(tName(st, t))}</b> · ${repTxt(r)} <span class="muted">관찰 ${r.n}회</span></div>`).join('') : '<div class="small muted">아직 보러 온 구단이 없다</div>'}
      <div class="row" style="margin-top:6px"><button class="btn small" data-act="l-draft">지명식 보기</button></div></div>`;
  }
  const addMonths = (s, n) => { const d = toD(s); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
  // ================================================================
  // M3 프로 생활 (14~16장): 육성 면담 · 캠프 · 부상 · 병역 · 에이전트 · 재계약 · 트레이드 요청
  // ================================================================
  const POS_GRP_KO = { P: '투수', C: '포수', I: '내야', O: '외야' };
  // ---------- 14-1 육성 면담 (입단 직후) ----------
  function devTalk(st) {
    const me = st.me, p = me.pos, adj = (ADJ[p] || [])[0];
    if (me.pu) { roleMail(st, `${tName(st, st.lg.my)} 육성팀`); return; }   // 보직 미정 투수: 육성 면담 대신 보직 선택
    const opts = p === 'SP' ? [['sp', '선발 도전'], ['rp', '불펜부터']] : p === 'RP' ? [['rp', '불펜 유지'], ['sp', '선발 도전']] : [['keep', `${POS_KO[p]} 유지`]].concat(adj ? [['multi', `${POS_KO[adj]} 병행`]] : []);
    const o = st.draft && st.draft.plan;
    mail(st, { cat: '감독', from: `${tName(st, st.lg.my)} 육성팀`, title: '육성 면담 — 희망 역할을 듣고 싶다', body: `구단은 ${POS_KO[o ? o.pos : p]}로 평가를 시작한다.${o && o.alt ? ` ${POS_KO[o.alt]} 수비 병행을 권한다.` : ''}\n보완 항목: ${isP(p) ? '구종 수와 제구' : '수비 숙련과 타격 폼'}.\n희망하는 역할을 말해 주면 캠프 배치에 반영한다.`, need: { kind: 'dev', opts }, due: addDays(st.date, 20) }, true);
  }
  // ---------- 14-2 캠프 ----------
  const CAMP = { start: [2, 1], end: [3, 8], ex: 10, games: 4, adjDays: 14, adjMax: 4 };   // [기본값] 캠프 2/1~3/8 · 연습경기 4회 · 캠프 평가는 개막 2주 기용점수에 ±4까지
  // 180차 (사용자 요청 3·20): 캠프·시범경기 일정. 달력에 미리 보이고 하루씩 진행된다. 시범경기는 3월 9일부터 10경기(월요일 휴식) [기본값 M9]
  function campSch(st, y) {
    const lg = st.lg, R = rng(st, 'csch|' + y), op = lg.teams.map(t => t.id).filter(t => t !== lg.my).map(t => [R(), t]).sort((a, b) => a[0] - b[0]).map(x => x[1]), L = [{ d: ymd(y, 2, 19), k: 'mid', n: '2차 캠프 시작' }];
    [[2, 22], [2, 25], [2, 28], [3, 3]].forEach((d, i) => L.push({ d: ymd(y, d[0], d[1]), k: 'pg', i, t: op[5 + i % 4], h: i % 2 }));
    L.push({ d: ymd(y, CAMP.end[0], CAMP.end[1]), k: 'end', n: '캠프 종료 · 귀국' });
    let d = ymd(y, 3, 9); for (let i = 0; i < CAMP.ex; i++) { if (toD(d).getUTCDay() === 1) d = addDays(d, 1); L.push({ d, k: 'ex', i, t: op[Math.floor(i / 2) % op.length], h: Math.floor(i / 2) % 2 === 0 ? 1 : 0 }); d = addDays(d, 1); }
    L.push({ d: addDays(d, 3), k: 'open', n: '개막 엔트리 발표' });
    return L;
  }
  function exPlay(st, x, c) {   // 시범경기 한 경기: 실제 엔진으로 돌리고 박스스코어를 남긴다. 정규시즌 기록·크레딧에는 넣지 않는다
    const lg = st.lg, me = st.me, my = lg.my, pit = isP(me.pos), away = (st.natl && st.natl.away) || st.inj || (st.svc && st.date >= st.svc.from); putMe(st);
    const side = tid => {
      const mine = tid === my, pool = lg.teams.find(t => t.id === tid).roster.filter(id => id !== 'ME').map(id => lg.players[id]).filter(Boolean); if (mine && !away) pool.push(lg.cards.ME);
      const P = id => pool.find(p => p.id === id), lu = M.autoLineup(pool), sps = lu.sp.filter(Boolean); let sp = P(sps[x.i % Math.max(1, sps.length)]) || pool.find(p => isP(p.pos));
      if (mine && !away && me.pos === 'SP' && x.i % 5 === 1) sp = P('ME'); else if (sp && sp.id === 'ME' && x.i % 5 !== 1) sp = P(sps.find(id => id !== 'ME')) || sp;
      if (mine && !away && !pit && !lu.bat.some(q => q.id === 'ME') && (x.i % 2 === 0 || compare(st, slotOf(me.pos)).diff >= 0)) { let j = lu.bat.findIndex(q => q.slot === slotOf(me.pos)); if (j < 0) j = lu.bat.findIndex(q => q.slot === 'DH'); if (j < 0) j = 8; lu.bat[j] = { id: 'ME', slot: lu.bat[j].slot }; }
      const used = new Set(lu.bat.map(q => q.id)), pen = l => (l || []).map(P).filter(p => p && p !== sp && !(p.id === 'ME' && me.pos === 'SP')), mr = pen(lu.MR); if (mine && !away && me.pos === 'RP' && ![].concat(lu.SU || [], lu.MR || [], lu.LR || [], lu.CL).some(id => id === 'ME')) mr.unshift(P('ME'));
      return { tid, order: lu.bat.map(q => ({ p: T.slotPlayer(P(q.id), q.slot), slot: q.slot })), sp: T.slotPlayer(sp, 'SP'), pen: { CL: P(lu.CL) !== sp ? P(lu.CL) : null, SU: pen(lu.SU), MR: mr, LR: pen(lu.LR) }, can: () => true, bench: pool.filter(p => !isP(p.pos) && !used.has(p.id)).slice(0, 5) };
    };
    const a = x.h ? x.t : my, h = x.h ? my : x.t, k = `EX${lg.year}|${x.i}`, box = M.playGame(k, T.hash(st.seed + '|' + k), side(a), side(h)), one = {}; T.addBox(one, box);
    const g = one.ME && (one.ME.b.PA || one.ME.p.outs || one.ME.p.BF) ? one.ME : null, i = box.a === my ? 0 : 1, sc = [box.sc[i], box.sc[1 - i]], r = sc[0] > sc[1] ? 'W' : sc[0] < sc[1] ? 'L' : 'T';
    if (g) { if (!c.exS) c.exS = T.emptyStat(); addStat(c.exS, g); }
    const w = c.exW || (c.exW = [0, 0, 0]); w[r === 'W' ? 0 : r === 'L' ? 1 : 2]++; x.r = r; x.s = `${sc[0]}-${sc[1]}`;
    recentAdd(st, { date: st.date, lv: '시범경기', opp: tName(st, x.t), home: !!x.h, sc, res: r, line: g ? statLine(g) : '출전 없음', box }, '시범경기', g);
  }
  // 달력에 올릴 비시즌 일정 (경기 = 연습경기·시범경기 / 행사)
  function offGames(st) {
    if (st.phase !== 'pro' || !st.lg) return []; const y = st.lg.year, c = st.camp && st.camp.y === y ? st.camp : null; if (c && !c.sch) return [];
    return (c ? c.sch : campSch(st, y)).filter(x => x.t).map(x => ({ date: x.d, opp: tName(st, x.t), home: !!x.h, label: x.k === 'ex' ? '시범경기' : '캠프 연습경기', off: 1, s: x.k === 'pg' ? x.s : null }));
  }
  function offEvents(st) {
    const L = [], add = (d, n, ic) => L.push({ date: d, n, ic });
    const yy = st.phase === 'pro' && st.lg ? st.lg.year : +st.date.slice(0, 4); add(ymd(yy, DR.day[0], DR.day[1]), '신인 드래프트', '📣');
    if (st.phase === 'hs' && st.hs) { for (const e of (st.hs.ev || [])) { const n = { drApp: '드래프트 참가 신청', drNews: '드래프트 참가자 발표', offerDue: '계약 기한' }[e.k]; if (n) add(e.d, n, '📝'); } return L; }
    if (st.phase !== 'pro' || !st.lg) return L;
    const lg = st.lg, y = lg.year, cur = lg.cur, c = st.camp && st.camp.y === y ? st.camp : null, gd = d => gdYmd(lg, y, d);
    add(ymd(y, 1, 8), '구단 시무식', '🎍'); add(ymd(y, 1, 15), '합동·자율 훈련', '🏃'); add(ymd(y, 2, 1), '스프링캠프 시작', '⛺');
    for (const x of (c && c.sch) || (c ? [] : campSch(st, y))) if (x.n) add(x.d, x.n, x.k === 'open' ? '📋' : '⛺');
    add(gd(0), '정규시즌 개막', '⚾'); if (brkOn(lg)) { const b = asDate(st); add(addDays(b, -1), '올스타 휴식기 시작 (나흘)', '😴'); add(b, '올스타전', '⭐'); add(addDays(b, 1), '올스타 휴식기', '😴'); add(addDays(b, 2), '올스타 휴식기', '😴'); add(addDays(b, 3), '후반기 시작', '⚾'); } else add(asDate(st), '올스타전', '⭐');
    add(gd(cur.sched.length - 1), '정규시즌 종료', '🏁');
    add(ymd(y, 11, 1), '마무리캠프 시작', '⛺'); add(ymd(y, 11, 24), '마무리캠프 종료', '⛺'); add(st.lfa && st.lfa.y === String(y) ? st.lfa.open : ymd(y, 11, 8), 'FA 시장 개장', '💼');
    add(ymd(y, 12, 1), '겨울 개인 훈련 시작', '❄'); add(ymd(y, 12, 13), '팬 페스티벌', '🎉');
    return L.sort((a, b) => a.date < b.date ? -1 : 1);
  }
  // 183차 (사용자 요청): 올스타 휴식기를 일정에 넣는다 — 금~월 나흘 경기 없음, 토요일 올스타전, 화요일 후반기 시작 [기본값 M9]
  //   lg.brk = 휴식기를 넣기 시작한 해 (예전 저장은 이미 지난 날짜가 바뀌지 않게, 반환점을 지났으면 다음 해부터)
  const brkOn = lg => !!lg.brk && lg.year >= lg.brk, bkDay = lg => Math.floor(lg.cur.sched.length / 2) + (brkOn(lg) ? 3 : 0);
  const gdOf = (lg, y, d) => M.gameDate(y, d, !!(lg && lg.brk && y >= lg.brk)), gdYmd = (lg, y, d) => { const g = gdOf(lg, y, d); return ymd(g.y, g.m, g.d); };
  const brkHold = st => { const lg = st.lg; return lg.cur.phase === 'reg' && brkOn(lg) && lg.cur.day === bkDay(lg) && st.asb !== lg.year; };   // 휴식기 첫날(금)에 서 있다
  const brkSet = lg => { if (lg && lg.brk == null) lg.brk = lg.cur && lg.cur.phase === 'reg' && lg.cur.day < Math.floor(lg.cur.sched.length / 2) ? lg.year : lg.year + 1; };
  const asDate = st => { const lg = st.lg; return addDays(gdYmd(lg, lg.year, bkDay(lg)), brkOn(lg) ? -3 : -2); };   // 올스타전 = 휴식기 토요일
  const campAdj = st => st.camp && st.camp.adj && st.camp.until >= st.date ? st.camp.adj : 0;
  function campStep(st, o) {
    const lg = st.lg, y = lg.year, me = st.me, slot = slotOf(me.pos), c = st.camp && st.camp.y === y ? st.camp : null;
    if (st.svc && st.date >= st.svc.from) return false;
    if (!c) {
      const d0 = ymd(y, CAMP.start[0], CAMP.start[1]);
      { const r = natCatchUp(st, d0, o); if (r) return r; }
      const cmp = compare(st, slot), riv = cmp.riv, pref = st.devPref;
      const grp = isP(me.pos) ? ((pref === 'sp' || (me.pos === 'SP' && pref !== 'rp')) ? '선발조' : '불펜조') : cmp.diff >= 0 ? '주전조' : (me.sub || []).length || pref === 'multi' ? '복수 포지션조' : '백업조';
      st.camp = { y, stage: 1, grp, focus: null, test: st.campTest || null, sch: campSch(st, y) };
      if (me.pos === 'SP') spCoach(st);
      st.date = d0; st.wk = weekKey(st.date);
      const opts = [['main', `${POS_KO[slot]} 집중`]];
      const sub = (me.sub || [])[0] || (pref === 'multi' ? (ADJ[me.pos] || [])[0] : null);
      if (sub) opts.push(['sub', `${POS_KO[sub]} 병행`]);
      opts.push(['bat', isP(me.pos) ? '구위·구종 집중' : '타격 집중']);
      mail(st, { cat: '감독', from: mgrTitle(st), title: `⛺ ${y} 스프링캠프 시작 — ${grp}`, body: `캠프 첫날 배정: ${grp}.\n직접 경쟁자: ${riv ? `${riv.name} — 지금은 ${ivGap(cmp.diff)}` : '없음'}\n일정: 1차 캠프(기술 훈련) → ${mdTxt(ymd(y, 2, 19))} 2차 캠프 · 연습경기 ${CAMP.games}번 → ${mdTxt(ymd(y, 3, 9))} 시범경기 ${CAMP.ex}번 → 개막 명단 결정. KBO › 일정의 달력에서 볼 수 있다.${st.camp.test ? `\n계약 때 합의한 대로 ${POS_KO[st.camp.test]}로 먼저 평가한다.` : ''}\n\n캠프에서 무엇에 집중할까?`, need: { kind: 'camp', opts }, due: addDays(d0, 10) }, true);
      log(st, `${y} 스프링캠프 (${grp})`);
      return 'stop';
    }
    if (c.stage === 1) {
      if (!c.sch) c.sch = campSch(st, y);
      if (!c.focus) campFocus(st, 'main');
      // 180차: 캠프 일정을 하루씩 — 2차 캠프 면담 · 연습경기 · 시범경기 · 개막 명단
      const x = c.sch.find(q => !q.done);
      if (x) { const r = natCatchUp(st, x.d, o); if (r) return r; if (x.d > st.date) st.date = x.d; st.wk = weekKey(st.date); x.done = 1; }
      if (x && x.k === 'mid') {
        mail(st, { cat: '감독', from: mgrTitle(st), title: '⛺ 2차 캠프 — 훈련량 면담', body: `1차 캠프가 끝났다. 이제 연습경기와 시범경기가 이어진다.\n남은 기간을 어떻게 보낼까?\n\n· 훈련량을 늘린다: 평가에 유리 / 피로가 쌓인다\n· 지금 계획대로 간다\n· 몸 상태를 먼저 챙긴다: 피로를 씻는다 / 평가에 조금 불리`, need: { kind: 'campMid', opts: [['more', '훈련량을 늘린다'], ['keep', '지금 계획대로 간다'], ['rest', '몸 상태를 먼저 챙긴다']] } }, true);
        return 'stop';
      }
      if (x && x.k === 'pg') { const R = rng(st, `camp|${y}|${x.i}`), v = gauss(R) * 4 + (c.focus === 'bat' ? 1.5 : 0); (c.pg || (c.pg = [])).push(r1(v)); x.s = v >= 3 ? '좋음' : v <= -3 ? '부진' : '보통'; return true; }
      if (x && x.k === 'end') { natGrow(st, 'camp'); return true; }
      if (x && x.k === 'ex') { exPlay(st, x, c); return true; }
      const res = c.pg || [], exs = c.exS, exF = exs && (exs.b.PA >= 10 || exs.p.outs >= 9) ? clamp((seasonForm(exs, isP(me.pos)) - 50) / 12, -2.5, 2.5) : 0;
      const avg = (res.length ? res.reduce((a, q) => a + q, 0) / res.length : 0) + owCamp(st) + (c.midV || 0) + exF;   // 33-4 겨울 훈련 · 180차 시범경기 성적
      c.adj = r1(clamp(avg, -CAMP.adjMax, CAMP.adjMax)); c.stage = 2;
      c.until = addDays(proDate(st), CAMP.adjDays);
      st.campTest = null;
      rosterCheck(st, true); st.opened = true;
      const cmp = compare(st, slot), up = st.lvl === 'kbo', why = up ? (cmp.diff >= 0 ? `${cmp.riv ? cmp.riv.name : '경쟁자'}보다 앞섰다` : '백업·대수비 자리로 등록') : `${cmp.riv ? cmp.riv.name : '경쟁자'}에게 ${ivGap(cmp.diff)} · ${whyLow(cmp) || '종합'}`;
      const nm = d => d >= 3 ? '좋음' : d <= -3 ? '부진' : '보통', w = c.exW || [0, 0, 0];
      const opts = [['ok', '확인']]; if ((st.me.sub || []).length) opts.push(['sub', `보조 위치(${POS_KO[st.me.sub[0]]}) 시험 재신청`]); opts.push(['why', '배치 이유 묻기']);
      mail(st, { cat: '감독', from: mgrTitle(st), title: `📋 개막 배치: ${up ? '1군 엔트리' : '퓨처스 경기조'}`, body: `연습경기: ${res.map(nm).join(' · ') || '-'}\n시범경기: 팀 ${w[0]}승 ${w[1]}패${w[2] ? ` ${w[2]}무` : ''} · 나 ${exs && (exs.b.PA || exs.p.outs) ? statLine(exs) : '출전 없음'}\n캠프 평가 ${c.adj >= 1 ? '좋음' : c.adj <= -1 ? '아쉬움' : '보통'} (개막 ${CAMP.adjDays}일간 반영)\n\n배치 사유: ${why}\n다음 평가: 매주 월요일 1·2군 검토 (같은 포지션 1군 최하위보다 기용점수가 앞서면 교체 검토)`, need: { kind: 'campEnd', opts } }, true);
      return 'stop';
    }
    return false;
  }
  function campFocus(st, f) {
    const c = st.camp, me = st.me; if (!c || c.focus) return; c.focus = f;
    if (f === 'main') profAdd(st, slotOf(me.pos), 5, false);
    else if (f === 'sub') { const s = (me.sub || [])[0] || (ADJ[me.pos] || [])[0]; if (s) { profAdd(st, s, 8, false); c.sub = s; } }
    else { const t = trInit(st); t.ready = Math.min(100, (t.ready || 0) + 20); }
  }

  // ---------- 14-5 부상과 복귀 ----------
  const INJ = {
    sev: [['경미', 0.70, 3], ['중간', 0.25, 14], ['장기', 0.05, 45]], fatHi: 80, pHi: 0.02, base: { bat: 0.0005, pit: 0.001 },   // [GDD v2] · 기본 확률은 기존 골글 리그 엔진 값(경기당 타자 0.05%·투수 0.1%)
    parts: { P: [['어깨', 3], ['팔꿈치', 3], ['손가락', 2], ['허리', 1], ['햄스트링', 1]], B: [['손목', 2], ['허리', 2], ['햄스트링', 2], ['무릎', 2], ['어깨', 1], ['손가락', 1]] },   // 부위 가중치 [기본값]
    lim: { '어깨': '지명타자 또는 송구 부담이 적은 위치', '팔꿈치': '제한 투구 수(30구 이내)로 불펜 점검', '손목': '대주자 또는 수비 위주 출전', '허리': '출전 시간 조정, 추가 휴식', '햄스트링': '도루 제한과 교체주자 요청', '무릎': '지명타자 또는 수비 이닝 제한', '손가락': '사용 구종 조정, 연습경기 점검' },
    surg: 30, rehabMul: 2, rehabDays: 30, limMul: 1.5, limDays: 7, glass: 3,   // 수술 +30일 · 재활만 하면 복귀 후 30일 재발 ×2 [기본값] · 제한 복귀 7일 ×1.5 [GDD v2] · 같은 부위 3번이면 유리몸 [기본값]
  };
  function injCheck(st, my) {
    if (!my || st.inj || st.phase !== 'pro') return;
    const pit = !!(my.p && my.p.outs), played = (my.b && my.b.PA) || pit; if (!played) return;
    const t = st.tr || {};
    let p = (t.fat || 0) >= INJ.fatHi ? INJ.pHi : pit ? INJ.base.pit : INJ.base.bat;
    if (st.injRisk && st.injRisk.until >= st.date) p *= st.injRisk.mul;
    const R = rng(st, 'inj|' + st.date + '|' + (st.nG || 0) + '|' + JSON.stringify(my.b && my.b.PA || 0));
    if (R() >= p) return;
    const x = R(), sv = x < INJ.sev[0][1] ? 0 : x < INJ.sev[0][1] + INJ.sev[1][1] ? 1 : 2;
    injStart(st, pickW(R, INJ.parts[isP(st.me.pos) ? 'P' : 'B'])[0], sv);
  }
  function injStart(st, part, sv) {
    const [sn, , days] = INJ.sev[sv], back = addDays(st.date, days), past = (st.injH || []).filter(h => h.part === part).length;
    st.inj = { part, sev: sv, from: st.date, back, ask: addDays(back, -2), asked: false };
    st.injH = (st.injH || []).concat([{ y: st.lg.year, d: st.date, part, sev: sv }]).slice(-30);
    const lg = st.lg, left = lg.cur.phase === 'reg' ? lg.cur.sched.length - lg.cur.day : 0, riv = rivalOf(st, slotOf(st.me.pos));
    mail(st, { cat: '의료진', from: '팀 닥터', title: `🩹 ${part} 부상 (${sn}) — ${days}일 결장`, body: `부상 날짜: ${dTxt(st.date)}\n다음 평가일: ${mdTxt(st.inj.ask)}\n복귀 예정: ${mdTxt(back)}\n복귀 직후 허용 역할: ${INJ.lim[part]}\n과거 같은 부위 부상: ${past ? past + '회' : '없음'}\n\n부상 중에는 공식전에 나설 수 없다.`, act: 'l-me' }, true);
    log(st, `${part} 부상 (${sn}, ${days}일)`);
    if (past + 1 >= INJ.glass && !(st.tags || []).includes('유리몸')) { st.tags = (st.tags || []).concat(['유리몸']); mail(st, { cat: '의료진', from: '팀 닥터', title: '진단 태그: 유리몸', body: `${part}을(를) ${past + 1}번째 다쳤다. 구단 보고서에 '유리몸'이 붙었다. 계약·기용 평가에서 이 이력을 본다.` }, true); }
    if (sv === 2) mail(st, { cat: '의료진', from: '팀 닥터', title: `수술 검토 — ${part}`, body: `■ 비교\n· 수술: 결장 ${days + INJ.surg}일, 복귀 뒤 재발 위험 기본\n· 재활만: 결장 ${days}일, 복귀 뒤 ${INJ.rehabDays}일간 재발 위험 ×${INJ.rehabMul}\n\n시즌 남은 경기 ${left} · 대체 선수 ${riv ? riv.name : '-'} · 계약 만료 ${contractEnd(st)}시즌`, need: { kind: 'surg', opts: [['surg', '수술'], ['rehab', '재활만']] }, due: addDays(st.date, 3) }, true);
  }
  function injDaily(st) {   // true = 오늘 결장
    const I = st.inj; if (!I) return false;
    if (!I.asked && st.date >= I.ask) { I.asked = true; mail(st, { cat: '의료진', from: '팀 닥터', title: `복귀 상담 — ${I.part} (${mdTxt(I.back)} 복귀 예정)`, body: `복귀 이틀 전 상담이다.\n· 재활 연장: 3일 뒤 재평가, 복귀 뒤 재발 위험 기본\n· 제한 복귀: 두 경기 동안 ${INJ.lim[I.part]}만, 7일간 재발 위험 ×${INJ.limMul}${I.sev === 2 ? '\n· 장기 치료: 2주 더 쉬고 완전히 회복' : ''}`, need: { kind: 'inj', opts: [['ext', '재활 연장 (3일)'], ['lim', '제한 복귀']].concat(I.sev === 2 ? [['long', '장기 치료']] : []) }, due: I.back }, true); }
    if (st.date < I.back) return true;
    for (const m of st.mail) if (m.need && (m.need.kind === 'inj' || m.need.kind === 'surg') && !m.done) m.done = 'auto';
    st.inj = null; putMe(st);
    if (!I.ext) { st.injLim = { n: 2, part: I.part }; st.injRisk = { until: addDays(st.date, INJ.limDays), mul: INJ.limMul }; }
    if (I.rehab) st.injRisk = { until: addDays(st.date, INJ.rehabDays), mul: INJ.rehabMul * (I.ext ? 1 : INJ.limMul) };
    if (st.injRisk && fxOn(st, 'rehab') && !st.injRisk.fx) { st.injRisk.mul = r2(1 + (st.injRisk.mul - 1) / 2); st.injRisk.fx = 1; }   // 재활 시설·재활 전문가 (같은 효과 한 번)
    if (st.tr) st.tr.fat = Math.min(st.tr.fat || 0, 20);
    if (st.phase === 'pro' && st.lg.cur.phase === 'reg') rosterCheck(st, true);
    mail(st, { cat: '의료진', from: '팀 닥터', title: `✅ ${I.part} 부상 복귀`, body: `${dTxt(I.from)}부터 ${dayDiff(I.from, st.date)}일 만에 돌아왔다.${st.injLim ? `\n두 경기 동안 제한 역할: ${INJ.lim[I.part]}.` : ''}\n지금 배치: ${st.lvl === 'kbo' ? '1군' : '퓨처스'} — 기존 주전·대체자·백업 순위를 다시 본다.` }, true);
    return false;
  }
  function injAnswer(st, k, opt) {
    const I = st.inj; if (!I) return;
    if (k === 'surg') { if (opt === 'surg') { I.back = addDays(I.back, INJ.surg); I.ask = addDays(I.back, -2); I.surg = true; log(st, `${I.part} 수술`); } else I.rehab = true; return; }
    if (opt === 'ext') { I.back = addDays(I.back, 3); I.ext = true; }
    else if (opt === 'long') { I.back = addDays(I.back, 14); I.ext = true; }
  }
  // 결장일: 내 카드를 빼고 하루를 돌린다
  function outDay(st, post) {
    promDay(st);   // 32-1 부상·복무 날도 약속 기간을 늘린다
    const lg = st.lg;
    lg.farm = (lg.farm || []).filter(x => x !== 'ME'); delete lg.cards.ME;
    lg.lineup = M.autoLineup(M.myPool(lg)); lg.lineups[lg.my] = lg.lineup;
    if (post) { const n = M.playPostGame(lg); if (n) postNews(st, n); }
    else { M.playLeagueDay(lg); mgDay(st); }
    leagueNews(st);
    st.pend = null; delete st.lvJ;
    return true;
  }

  // ---------- 14-6 병역 ----------
  const MIL = { maxAge: 27, lastAge: 28, months: 18, ovr: 52 };   // [기존 골글 코드값] 28세 겨울 마감 · 상무 내부 OVR 52 · 날짜 단위 18개월 (38장 대조표)
  const milOf = st => st.mil || (st.mil = {});
  function milOffer(st) {
    const Ml = milOf(st), me = st.me, y = st.lg.year;
    if (Ml.exempt || Ml.done || st.svc || Ml.y === y) return;
    Ml.y = y;
    const last = me.age >= MIL.lastAge, opts = [['sangmu', '상무 지원']].concat(last ? [] : [['later', '다음 해로 미루기']]).concat([['active', '현역 입대']]);
    const stage = st.proYear <= 1 ? '입단 직후 — 일찍 해결하지만 프로 적응이 늦어진다' : st.lvl === 'fut' ? '2군 성장기 — 상무에서 실전을 이어 갈 수 있지만 성장 흐름이 끊긴다' : '주전 확립 뒤 — 복귀 뒤 평가는 높지만 그 사이 주전을 잃을 수 있다';
    const ag = st.natl && st.natl.plan ? Object.keys(st.natl.plan).filter(k => /^ag@/.test(k)).map(k => k.split('@')[1]).filter(yy => +yy >= y) : [];
    mail(st, { cat: '중요', from: '에이전트', title: `🎖 병역 계획 (${kAge(me.age)}세${last ? ' · 올해가 마지막' : ''})`, body: `■ 경로\n· 상무: ${kAge(MIL.maxAge + 1)}세 겨울까지 지원, 포지션별 정원 안에서 기용점수 순 선발. ${MIL.months}개월 퓨처스 경기 (크레딧 ×0.9)\n· 현역: ${MIL.months}개월 경기 없음. 복무 뒤 ${isP(me.pos) ? '구속·구위·체력 +3, 나머지 −2' : '파워·어깨·멘탈 +3, 나머지 −2'}\n· 특례: 아시안게임 금메달${ag.length ? ` (다음 대회 ${ag[0]})` : ''}\n\n지금 시점: ${stage}`, need: { kind: 'mil', opts }, due: addDays(st.date, 14) }, true);
  }
  function milAnswer(st, k, opt) {
    const Ml = milOf(st), me = st.me, y = st.lg.year;
    if (opt === 'later') { mail(st, { cat: '병역', from: '에이전트', title: '병역은 다음 해로', body: `내년 시즌 뒤 다시 상담한다. ${kAge(MIL.lastAge)}세 겨울이 마지막이다.` }); return; }
    if (opt === 'sangmu') {
      const sc = ovrI(me) + (rng(st, 'sangmu|' + y)() - 0.5) * 4;   // 정원 경쟁 오차 ±2 [기본값]
      if (sc >= MIL.ovr) { milEnlist(st, 'sangmu'); return; }
      const last = me.age >= MIL.lastAge;
      mail(st, { cat: '중요', from: '국군체육부대', title: '상무 최종 불합격', body: `이번 선발에서 떨어졌다.${last ? ' 더 미룰 수 없어 현역 입대가 남았다.' : ' 다음 해 다시 지원하거나 현역으로 갈 수 있다.'}`, need: { kind: 'mil2', opts: (last ? [] : [['later', '다음 해 재지원']]).concat([['active', '현역 입대']]) }, due: addDays(st.date, 7) }, true);
      return;
    }
    if (opt === 'active') milEnlist(st, 'active');
  }
  function milEnlist(st, kind) {
    const y = st.lg.year, from = ymd(y, 12, 15), until = addMonths(from, MIL.months);
    st.svc = { kind, from, until, back30: addDays(until, -30), asked: false };
    mail(st, { cat: '중요', from: kind === 'sangmu' ? '국군체육부대' : '병무청', title: kind === 'sangmu' ? '🎖 상무 합격 — 입대' : '🎖 현역 입대', body: `${mdTxt(from)} 입대, ${dTxt(until)} 전역 예정.\n${kind === 'sangmu' ? '상무 소속으로 퓨처스 경기를 뛴다. 기록은 따로 남는다.' : '복무 중에는 공식 경기가 없다. 크레딧도 쌓이지 않는다.'}\n전역 뒤에는 원소속팀 선수단이 바뀌어 있어 다시 자리를 따야 한다.` }, true);
    log(st, kind === 'sangmu' ? '상무 입대' : '현역 입대');
    if (kind === 'sangmu') nwPop(st, { ic: '🎖', k: 'SANGMU', t: '상무 합격!', m: `${mdTxt(from)} 입대 · ${dTxt(until)} 전역 예정` });
    st.trq = null; if (st.pf) { st.pf.q = null; st.pf.ch = null; }
    for (const m of st.mail) if (m.need && !m.done && /^(ow|fcamp|camp|campMid|campEnd|goal|prom|prom2|shift|bp|fm|fm2|fmRec)$/.test(m.need.kind)) m.done = 'svc';   // 입대가 정해지면 구단 훈련·보직 상담은 닫는다
    st.trial = null; st.reqs = (st.reqs || []).filter(q => q.ans);
    svcStart(st, st.svc, true);   // 33-7 입대가 정해진 날 선수층을 적고 대체자를 데려온다
  }
  // 빌드 98 (사용자 요청): 복무 중에는 구단 훈련·면담·캠프와 따로 — 프로필과 화면은 복무 안내로 바꾼다
  const inSvc = st => !!(st.svc && st.date >= st.svc.from);
  const svcRank = st => { const n = dayDiff(st.svc.from, st.date) / 30.4; return n < 2 ? '이병' : n < 8 ? '일병' : n < 14 ? '상병' : '병장'; };
  function svcPanel(st) {
    const S0 = st.svc; if (!S0) return ''; const sm = S0.kind === 'sangmu', all = Math.max(1, dayDiff(S0.from, S0.until)), left = Math.max(0, dayDiff(st.date, S0.until));
    if (!inSvc(st)) return `<div class="panel l-svc"><h3>🎖 ${sm ? '상무' : '현역'} 입대 예정</h3><div class="small">입대 <b>${dTxt(S0.from)}</b> · 전역 <b>${dTxt(S0.until)}</b></div></div>`;
    const f = sm && st.lg && st.lg.cur.fut && st.lg.cur.fut.stats.ME;
    return `<div class="panel l-svc"><h3>🎖 ${sm ? '상무' : '현역'} 복무 중 <span class="l-chip">${svcRank(st)}</span></h3>
      <div class="small">입대 ${dTxt(S0.from)} · 전역 <b>${dTxt(S0.until)}</b></div>
      <div class="row small" style="margin-top:6px"><div class="l-bar"><i style="width:${Math.round(100 * (all - left) / all)}%"></i></div><b class="num">D-${left}</b></div>
      ${sm ? `<div class="small" style="margin-top:6px">상무 소속으로 퓨처스 경기에 나간다.<br>올해 상무 기록: <b>${esc(statLine(f) || '아직 없음')}</b></div>` : '<div class="small" style="margin-top:6px">복무 중에는 경기가 없다.</div>'}
      <div class="tiny muted" style="margin-top:4px">구단 훈련·캠프·감독 면담은 전역한 뒤에 다시 열린다.</div></div>`;
  }
  // 'out' = 결장 · 'fut' = 상무 퓨처스 · false = 평소
  function svcDaily(st) {
    const S0 = st.svc; if (!S0) return false;
    if (st.date < S0.from) return false;
    if (!S0.st0) svcStart(st, S0);   // 33-7
    { const r = svcRank(st); if (S0.rk !== r) { const up = S0.rk != null; S0.rk = r; if (up) mail(st, { cat: '병역', from: S0.kind === 'sangmu' ? '국군체육부대' : '소속 부대', title: `🎖 ${r} 진급`, body: `${r}이 됐다. 전역까지 ${Math.max(0, dayDiff(st.date, S0.until))}일 남았다 (${dTxt(S0.until)}).` }, true); } }
    if (!S0.asked && st.date >= S0.back30) { S0.asked = true; const lg = st.lg; mail(st, { cat: '중요', from: '에이전트', title: '전역 30일 전 — 복귀 계획', body: `${svcDiff(st, S0)}\n\n복귀 때 감독에게 무엇을 먼저 요청할까? 실제 복귀일에 선수층을 다시 읽고 보직을 다시 정한다.`, need: { kind: 'milBack', opts: [['orig', '원래 보직 요청'], ['multi', '겸업 시험'], ['talk', '전역 후 면담']] } }, true); }
    if (st.date < S0.until) return S0.kind === 'sangmu' ? 'fut' : 'out';
    // 전역
    const me = st.me, up = isP(me.pos) ? ['vel', 'stf', 'sta'] : ['pow', 'arm', 'men'];
    if (S0.kind === 'active') for (const k of mainK(me)) me.r[k] = r1(clamp(me.r[k] + (up.indexOf(k) >= 0 ? 3 : -2), 20, 99));
    milOf(st).done = true; milOf(st).back = st.date; milOf(st).prev = S0.st0 ? { grant: S0.st0.grant, reg: S0.st0.reg, ovr: S0.st0.me } : null; st.svc = null; payBack(st); putMe(st); markPeak(me);
    st.grant = null; if (st.psy) st.psy.lastG = st.date;   // 이전 주전 이력은 milOf(st).prev에 남기고 지금 보직은 다시 평가한다 (33-7)
    if (st.lg.cur.phase === 'reg') rosterCheck(st, true);
    const pref = S0.pref;
    if (pref === 'orig') request(st, 'start'); else if (pref === 'multi' && (ADJ[me.pos] || [])[0]) request(st, 'pos', ADJ[me.pos][0]);
    mail(st, { cat: '중요', from: `${tName(st, st.lg.my)} 단장`, title: '🎖 전역 — 원소속팀 복귀', body: `${dTxt(S0.from)}부터 ${dTxt(st.date)}까지 ${S0.kind === 'sangmu' ? '상무' : '현역'} 복무를 마쳤다.${S0.kind === 'active' ? `\n복무 중 몸이 바뀌었다: ${up.map(k => KO[k]).join('·')} +3, 나머지 −2.` : ''}\n지금 배치: ${st.lvl === 'kbo' ? '1군' : '퓨처스'}. 이전 주전 이력은 남지만 보직은 다시 평가한다.${pref === 'talk' ? '\n감독과 전역 후 면담을 잡았다.' : ''}\n\n${svcDiff(st, S0)}` }, true);
    log(st, `${S0.kind === 'sangmu' ? '상무' : '현역'} 전역`);
    nwPop(st, { ic: '🎖', k: 'WELCOME BACK', t: '전역을 축하합니다!', m: `${st.me.name}, ${S0.kind === 'sangmu' ? '상무' : '현역'} 복무를 마쳤다. ${tName(st, st.lg.my)} ${st.lvl === 'kbo' ? '1군' : '퓨처스'}에서 다시 시작한다` });
    return false;
  }

  // ---------- 33-7 병역 공백·대체자·복귀 [추가방안3] ----------
  // 입대하는 날 팀 내 같은 포지션 선수층을 적어 둔다. 1군 주전이었으면 구단이 대체자를 데려온다.
  // 공백 동안 대체자·유망주는 출전이 늘어 해마다 더 큰다(엔진 성장식의 출전 배수 그대로). 전역 30일 전과 전역하는 날 선수층을 다시 읽어 비교한다
  const SVC2 = { band: [0, 2], pick: 3, top: 4, grow: 3, age: 32 };   // [기본값 M9] 대체 영입 = 다른 구단 같은 포지션 중 팀 안 최고 대체 후보보다 낫고 내 OVR+2 이하인 상위 3명 가운데 1명(32세 이하 우선). 같은 묶음 최하위 1명과 맞바꿈 · 표는 4명 · 3 이상 오르면 '올라왔다'
  const fitsSlot = (p, slot) => slot === 'SP' ? p.pos === 'SP' : slot === 'RP' ? p.pos === 'RP' : slot === 'DH' ? !isP(p.pos) : p.pos === slot;
  function depthOf(st, slot) {
    const lg = st.lg;
    return myTeam(st).roster.map(id => lg.players[id]).filter(p => p && p.id !== 'ME' && fitsSlot(p, slot)).map(p => ({ id: p.id, name: p.name, age: p.age, ovr: M.dispOvr(p.r, p.pos) })).sort((a, b) => b.ovr - a.ovr || (a.id < b.id ? -1 : 1)).slice(0, SVC2.top);
  }
  const jo = (w, a, b) => { const c = (w || '').charCodeAt((w || '').length - 1); return w + (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? a : b); };   // 받침 있으면 a
  function svcStart(st, S0, fresh) {
    const lg = st.lg, slot = slotOf(st.me.pos), mine = ovrD(st.me);
    const reg = fresh && st.lvl === 'kbo' && (!!st.grant || (st.st10 || []).filter(Boolean).length >= 6);
    S0.st0 = { date: st.date, team: lg.my, slot, reg, me: mine, grant: st.grant ? Object.assign({}, st.grant) : null, dep: depthOf(st, slot) };
    if (!reg) return;
    const R = rng(st, 'svcRep|' + st.date), mt = myTeam(st), c = [], top = S0.st0.dep.length ? S0.st0.dep[0].ovr : 0;   // 팀 안 대체 후보보다 나은 선수만
    for (const t of lg.teams) if (t.id !== lg.my) for (const id of t.roster) { const p = lg.players[id]; if (!p || p.foreign || !fitsSlot(p, slot)) continue; const o = M.dispOvr(p.r, p.pos); if (o > top && o <= mine + SVC2.band[1]) c.push({ t, p, o }); }
    if (!c.length) return;
    if (c.some(x => x.p.age <= SVC2.age)) c.splice(0, c.length, ...c.filter(x => x.p.age <= SVC2.age));   // 공백을 메울 선수라 노화 직전은 피한다
    c.sort((a, b) => b.o - a.o || (a.p.id < b.p.id ? -1 : 1));
    const pk = c[Math.floor(R() * Math.min(SVC2.pick, c.length))], g = grpOf(pk.p.pos);
    const back = mt.roster.map(id => lg.players[id]).filter(p => p && p.id !== 'ME' && !p.foreign && grpOf(p.pos) === g).sort((a, b) => M.dispOvr(a.r, a.pos) - M.dispOvr(b.r, b.pos) || (a.id < b.id ? -1 : 1))[0];
    pk.t.roster = pk.t.roster.filter(id => id !== pk.p.id); mt.roster.push(pk.p.id);
    if (back) { mt.roster = mt.roster.filter(id => id !== back.id); pk.t.roster.push(back.id); }
    lg.lineups[pk.t.id] = M.autoLineup(pk.t.roster.map(id => lg.players[id]).filter(Boolean));
    lg.lineup = M.autoLineup(M.myPool(lg)); lg.lineups[lg.my] = lg.lineup;
    S0.rep = { id: pk.p.id, name: pk.p.name, pos: pk.p.pos, from: tName(st, pk.t.id), o: pk.o, back: back ? back.name : null };
    mail(st, { cat: '중요', from: '에이전트', title: `🎖 네 자리에 ${pk.p.name} 영입`, body: `네 입대가 정해지자 구단이 ${S0.rep.from}에서 ${POS_KO[pk.p.pos]} ${jo(pk.p.name, '을', '를')} 데려왔다(OVR ${pk.o})${back ? `. 대신 ${jo(back.name, '이', '가')} 그쪽으로 갔다` : ''}.\n전역할 때 이 선수와 다시 경쟁하게 된다.` }, true);
    log(st, `입대 공백 — 구단이 ${pk.p.name} 영입`);
  }
  // 입대 때 선수층과 지금 선수층 비교
  function svcDiff(st, S0) {
    const A = (S0.st0 && S0.st0.dep) || [], B = depthOf(st, (S0.st0 && S0.st0.slot) || slotOf(st.me.pos)), was = {}; for (const x of A) was[x.id] = x;
    const stats = (st.lg.cur && st.lg.cur.stats) || {}, rep = S0.rep; if (rep && !was[rep.id]) was[rep.id] = { id: rep.id, ovr: rep.o, rep: true };
    const rows = B.map(x => { const w = was[x.id], s = statLine(stats[x.id]); return `· ${x.name} (${kAge(x.age)}세) OVR ${w ? `${w.ovr} → ${x.ovr}${w.rep ? ' · 대체 영입' : ''}` : `${x.ovr} · 새로 옴`}${s ? ` — 올해 ${s}` : ''}`; });
    const gone = A.filter(x => !B.some(y => y.id === x.id)).map(x => x.name).concat(rep && !B.some(y => y.id === rep.id) ? [rep.name + '(대체 영입)'] : []);
    const up = B.filter(x => !was[x.id] || was[x.id].rep || x.ovr - was[x.id].ovr >= SVC2.grow);
    const head = up.length ? `네가 자리를 비운 사이 ${up.map(x => !was[x.id] || was[x.id].rep ? (rep && rep.id === x.id ? `구단이 ${jo(x.name, '을', '를')} 영입했고` : `${jo(x.name, '이', '가')} 새로 들어왔고`) : `${jo(x.name, '이', '가')} OVR ${was[x.id].ovr}에서 ${x.ovr}로 올라왔고`).join(', ')}, 네 OVR은 지금 ${ovrD(st.me)}이다.` : `네가 자리를 비운 사이 ${POS_KO[st.me.pos]} 선수층은 크게 바뀌지 않았다. 네 OVR은 지금 ${ovrD(st.me)}이다.`;
    return `${head}\n\n■ ${POS_KO[st.me.pos]} 선수층 (입대 ${S0.st0 ? mdTxt(S0.st0.date) : '-'} → 지금)\n${rows.join('\n') || '· 없음'}${gone.length ? `\n· 그사이 빠진 선수: ${gone.join(', ')}` : ''}`;
  }
  function milStage(st) {
    const Ml = milOf(st), S0 = st.svc;
    if (Ml.exempt) return '병역 특례 (아시안게임 금메달)';
    if (Ml.done) return `복귀 완료${Ml.back ? ` (${dTxt(Ml.back)} 전역)` : ''}`;
    if (S0) return st.date < S0.from ? `${S0.kind === 'sangmu' ? '상무 선발' : '현역 입대 확정'} · ${dTxt(S0.from)} 입대` : st.date >= S0.back30 ? `전역 예정 (${dTxt(S0.until)})` : `${S0.kind === 'sangmu' ? '상무' : '현역'} 복무 중 (${dTxt(S0.until)} 전역)`;
    if (st.mail.some(m => m.need && /^(mil|mil2)$/.test(m.need.kind) && !m.done)) return '지원 상담 중';
    return `병역 미필 · ${kAge(MIL.lastAge)}세 겨울까지`;
  }

  // ---------- 16장 에이전트 ----------
  const AGT = { basic: { n: '기본형', c: 2, fee: 1, k: 0.25, d: '공석과 예상 보직을 알려 준다' }, neg: { n: '협상형', c: 3, fee: 3, k: 0.6, d: '양보 가능한 항목과 다음 회신일까지 알아 온다' }, mkt: { n: '시장형', c: 5, fee: 5, k: 0.85, d: '구단 내 영입 순위·경쟁 후보·승인된 기간까지 알아 온다' } };   // 16-1 · 수수료 28-3 결정
  const PRI = { pay: '연평균 보장액', yrs: '기간', play: '출전 기회', win: '우승 가능성' };
  const agentOf = st => st.agent || (st.agent = { t: 'basic', pri: ['pay', 'play'], chgY: 0 });
  const chance3 = x => x >= 0.6 ? '높음' : x >= 0.3 ? '보통' : '낮음';   // 내부 확률은 숨기고 3단계만 (16-1)
  function agentCanChange(st) {
    const a = agentOf(st);
    if (st.phase !== 'pro') return '프로 입단 뒤 바꿀 수 있다';
    if (st.lg.cur.phase !== 'off') return '시즌 결산 뒤(시장 개장 전)에 한 번 바꿀 수 있다';
    if (a.chgY === st.lg.year) return '올해는 이미 바꿨다';
    if (st.neg) return `진행 중인 협상이 있다 · ${mdTxt(st.neg.due || st.date)} 이후 가능`;
    return '';
  }
  // ---------- 계약 (16-4) ----------
  function contractOf(st) {
    if (!st.contract && st.lg) st.contract = { team: st.lg.my, yrs: [[st.lg.year, st.salary || B.money.minSal]], fee: AGT[agentOf(st).t].fee, kind: '신인' };
    return st.contract;
  }
  const contractEnd = st => { const C = contractOf(st); return C ? C.yrs[C.yrs.length - 1][0] : '-'; };
  const salOf = (st, y) => { const C = contractOf(st), e = C && C.yrs.find(x => x[0] === y); return e ? e[1] : null; };
  // FA 자격: 1군 등록 145일 = 1시즌 (시즌마다 145일까지만 인정 [기본값 해석]), 최초 8시즌 · 이후 4시즌
  const FA = { day: 145, first: 8, next: 4 };
  function regTick(st) {
    const R0 = st.reg || (st.reg = { days: 0, y: 0, yd: 0, last: null, used: 0, n: 0 });
    if (R0.y !== st.lg.year) { R0.y = st.lg.year; R0.yd = 0; R0.last = null; }
    if (st.lvl === 'kbo' && !st.inj && !st.svc) { const d = R0.last ? Math.min(3, dayDiff(R0.last, st.date)) : 1; const add = Math.max(0, Math.min(d, FA.day - R0.yd)); R0.yd += add; R0.days += add; }
    R0.last = st.date;
  }
  const faSeasons = st => { const R0 = st.reg || { days: 0, used: 0 }; return Math.floor((R0.days - R0.used) / FA.day * 10) / 10; };
  const faNeed = st => (st.reg && st.reg.n ? FA.next : FA.first);
  function yearForm(st) { const g = st.goalForm && st.lg && st.goalForm.y === st.lg.year ? st.goalForm.v : 0; return clamp(yearForm0(st) + g, 0, 100); }   // 33-3 구단 목표 → 재계약 폼
  function yearForm0(st) {
    const c = st.lg.cur, s = c.stats.ME, fs = c.fut && c.fut.stats.ME, pit = isP(st.me.pos);
    if (s && (s.b.G || s.p.G) >= 10) return Math.round(seasonForm(s, pit));
    return Math.round(Math.min(60, seasonForm(fs, pit)));   // 1군 10경기 미만: 퓨처스 폼, 60 상한 [기본값]
  }
  function contractStep(st) {
    if (st.phase !== 'pro' || st.svc) return;
    if (st.fa && !st.fa.done) { mail(st, { cat: '중요', from: '에이전트', title: '미계약으로 시즌이 끝났다', body: '유효 계약도 제안도 없다. 몸 상태는 괜찮다. 다음 시장을 준비할까?', need: { kind: 'faEnd', opts: [['next', '현역 연장 — 다음 시장 준비'], ['retire', '은퇴 검토']] } }, true); return; }
    const lg = st.lg, y = lg.year, C = contractOf(st), form = yearForm(st), cur = salOf(st, y) || B.money.minSal;
    if (ctEnd(st)) return;
    if (C.yrs.some(x => x[0] > y)) {
      if (form >= 80) { const nx = salOf(st, y + 1), nw = Math.round(nx * (1 + (form - 50) / 100)); if (nw > nx) { st.neg = { y, kind: 'reneg', offer: nw, form, due: addDays(st.date, 7) }; mail(st, { cat: '중요', from: '에이전트', title: '💼 구단이 연봉 재협상을 제안했어', body: `계약 기간 중이지만 시즌폼 ${form}로 재협상 검토 대상이 됐다.\n${y + 1}시즌 보장액 ${wonTxt(nx)} → ${wonTxt(nw)}\n남은 기간은 그대로다.`, need: { kind: 'reneg', opts: [['ok', '수락'], ['no', '지금 계약 유지']] }, due: st.neg.due }, true); }
      }
      return;
    }
    const fn = faSeasons(st), need = faNeed(st);
    if (fn >= need && typeof faStart === 'function') { st.neg = { y, kind: 'fa', form, due: addDays(st.date, 7) }; mail(st, { cat: '중요', from: '에이전트', title: `🔓 FA 자격 취득 (${fn}시즌)`, body: `1군 등록 ${need}시즌을 채웠다. FA를 신청하면 모든 구단과 협상할 수 있다. 유보하면 원소속팀과 단년 협상을 한다.`, need: { kind: 'fa', opts: [['fa', 'FA 신청'], ['keep', '유보']] }, due: st.neg.due }, true); return; }
    negStart(st, form, cur, fn, need);
  }
  function negStart(st, form, cur, fn, need) {
    const y = st.lg.year, s1 = st.lg.cur.stats.ME, play = s1 ? clamp(Math.max((s1.b.PA || 0) / 450, (s1.p.outs || 0) / (st.me.pos === 'RP' ? 165 : 360)), 0, 1) : 0;
    const mkt = faBase(form) * 0.32, b0 = cur * (1 + (form - 50) / 100), lift = form > 50 && play >= 0.15 ? Math.max(0, mkt - b0) * 0.3 * play : 0;   // 빌드 98: 주전으로 잘하면 시세 쪽으로 크게 뛴다 (예전에는 직전 연봉의 몇 %만 올랐다)
    const offer = Math.max(B.money.minSal, Math.round((b0 + lift) * gmMul(st, st.lg.my) / 100) * 100);   // 단장 성향 배율
    const multi = form >= 70 && (need - fn) >= 2;   // FA 자격 시점을 넘기는 장기 계약은 FA 전에 제안하지 않는다 [기존 골글 규칙]
    st.neg = { y, kind: 'one', offer, multi, form, cur, due: addDays(st.date, 7), stage: 'offer' };
    negMail(st);
  }
  function negMail(st) {
    const n = st.neg, a = AGT[agentOf(st).t], up = n.offer - n.cur, rate = Math.round((n.offer / n.cur - 1) * 100);
    const s = st.lg.cur.stats.ME, g1 = s ? Math.max(s.b.G, s.p.G) : 0;
    const basis = g1 >= 10 ? `1군 ${g1}경기 ${statLine(s)}` : `1군 출전은 적었지만 퓨처스에서 ${statLine(st.lg.cur.fut && st.lg.cur.fut.stats.ME) || '기록 부족'}`;
    const p = chance3(0.2 + a.k * 0.5 + (n.form - 50) / 100);
    const opts = [['ok', `수락 (단년 ${wonTxt(n.offer)})`]]; if (n.multi) opts.push(['ok2', `2년안 수락 (연 ${wonTxt(n.offer)})`]); opts.push(['re', '재협상 요청'], ['why', '평가 근거 확인']);
    mail(st, { cat: '중요', from: `에이전트 (${a.n})`, title: '💼 구단에서 재계약 제안이 왔어. 같이 볼까?', body: `■ 제안 원문\n· ${n.y + 1}시즌 단년 ${wonTxt(n.offer)} (직전 ${wonTxt(n.cur)}, ${rate >= 0 ? '+' : ''}${rate}%)${n.multi ? `\n· 2년안: ${n.y + 1}~${n.y + 2} 연 ${wonTxt(n.offer)} · 보장 총액 ${wonTxt(n.offer * 2)}` : ''}${gmWhy(st, st.lg.my) ? `\n· ${gmWhy(st, st.lg.my)}` : ''}\n\n■ 에이전트 의견\n· 재협상 가능성: ${p}\n· 근거: ${basis}, 시즌폼 ${n.form}\n· 다음 확인: 재협상을 요청하면 2~3일 안에 답이 온다\n\n수수료 ${a.fee}% (보장액에만, 매년 지급할 때 뗀다)`, need: { kind: 'neg', opts }, due: n.due }, true);
  }
  function negSign(st, sal, yrs, how) {
    const y = st.lg.year, C = contractOf(st), a = agentOf(st);
    C.yrs = C.yrs.filter(x => x[0] <= y); for (let i = 1; i <= yrs; i++) C.yrs.push([y + i, sal]);
    C.fee = AGT[a.t].fee; C.kind = yrs > 1 ? '다년' : '단년'; C.team = st.lg.my; C.signed = st.date;
    st.neg = null;
    for (const m of st.mail) if (m.need && /^(neg|neg2|reneg|fa)$/.test(m.need.kind) && !m.done) m.done = 'closed';
    mail(st, { cat: '중요', from: `${tName(st, st.lg.my)} 운영팀`, title: `✍️ ${y + 1}${yrs > 1 ? `~${y + yrs}` : ''} 계약 ${wonTxt(sal)}${yrs > 1 ? ' (연)' : ''}`, body: `${how}.\n세전 보장액 ${wonTxt(sal)} · 에이전트 수수료 ${C.fee}% (${wonTxt(Math.round(sal * C.fee / 100))}) · 실수령 ${wonTxt(Math.round(sal * (1 - C.fee / 100)))}` }, true);
    log(st, `${y + 1} 계약 ${wonTxt(sal)}${yrs > 1 ? ` × ${yrs}년` : ''} (${how})`);
  }
  function negAnswer(st, m, opt) {
    const n = st.neg; if (!n) return;
    const k = m.need.kind;
    if (k === 'reneg') { if (opt === 'ok') { const C = contractOf(st), e = C.yrs.find(x => x[0] === n.y + 1); if (e) e[1] = n.offer; st.neg = null; mail(st, { cat: '중요', from: '에이전트', title: '재협상 완료', body: `${n.y + 1}시즌 보장액이 ${wonTxt(n.offer)}로 올랐다.` }, true); } else st.neg = null; return; }
    if (k === 'fa') { if (opt === 'fa') { faStart(st); } else { const fn = faSeasons(st); negStart(st, n.form, salOf(st, n.y) || B.money.minSal, fn, faNeed(st) + 99); } return; }
    if (k === 'neg') {
      if (opt === 'ok') return negSign(st, n.offer, 1, '구단 제안 수락');
      if (opt === 'ok2') return negSign(st, n.offer, 2, '2년안 수락');
      if (opt === 'why') { const s = st.lg.cur.stats.ME; mail(st, { cat: '중요', from: '에이전트', title: '평가 근거', body: `연봉 = 직전 연봉 × (1 + (시즌폼 − 50) ÷ 100)\n${wonTxt(n.cur)} × (1 + (${n.form} − 50) ÷ 100) = ${wonTxt(n.offer)}\n\n시즌폼은 ${s && Math.max(s.b.G, s.p.G) >= 10 ? '1군 출루율·자책' : '퓨처스 기록(상한 60)'}으로 본다.${n.multi ? '\n시즌폼 70 이상이라 2년안도 함께 왔다.' : '\n시즌폼 70 이상이어야 2년안이 온다.'}` }, true); negMail(st); return; }
      if (opt === 're') { n.ask = Math.round(n.offer * 1.15); n.stage = 'wait'; n.reply = addDays(st.date, 2 + (T.hash(st.seed + '|rep|' + n.y) % 2)); mail(st, { cat: '중요', from: '에이전트', title: '재협상 요청을 전했다', body: `요구액 ${wonTxt(n.ask)} (+15%). 답은 ${mdTxt(n.reply)}쯤 온다.` }); return; }
    }
    if (k === 'neg2') {
      if (opt === 'ok') return negSign(st, n.final, 1, '구단 최종안 수락');
      if (opt === 'arb') return negSign(st, Math.round((n.final + n.ask) / 2), 1, '연봉 조정 (최종안과 요구액의 중간)');
    }
  }
  // 비시즌: 협상 날짜 진행. 'stop'이면 그날 멈춘다
  function negDaily(st) {
    const n = st.neg; if (!n) return false;
    if (n.kind === 'fa' && st.fa) return false;   // FA 시장(M4)이 맡는다
    if (n.stage === 'wait') {
      if (st.date < n.reply) st.date = n.reply;
      const a = AGT[agentOf(st).t]; n.final = Math.round(n.offer + a.k * (n.ask - n.offer)); n.stage = 'final'; n.due = addDays(st.date, 5);
      mail(st, { cat: '중요', from: `에이전트 (${a.n})`, title: `💼 구단 최종안 ${wonTxt(n.final)}`, body: `요구액 ${wonTxt(n.ask)}에 구단이 ${wonTxt(n.final)}까지 올렸다.\n조정을 신청하면 최종안과 요구액의 중간인 ${wonTxt(Math.round((n.final + n.ask) / 2))}로 확정된다 (조정 결과는 되돌릴 수 없다).`, need: { kind: 'neg2', opts: [['ok', '최종안 수락'], ['arb', '조정 신청']] }, due: n.due }, true);
      return 'stop';
    }
    const open = st.mail.find(m => m.need && /^(neg|neg2|reneg|fa)$/.test(m.need.kind) && !m.done);
    if (open) {
      if (st.date < n.due) { st.date = n.due; return 'stop'; }   // 기한까지 기다린다
      open.done = 'expired';
      if (n.kind === 'reneg') { st.neg = null; return false; }
      if (n.kind === 'fa') { negStart(st, n.form, salOf(st, n.y) || B.money.minSal, faSeasons(st), faNeed(st) + 99); return 'stop'; }
      const fin = n.final || n.offer, ask = n.ask || Math.round(n.offer * 1.15);
      negSign(st, Math.round((fin + ask) / 2), 1, '협상 결렬 → 구단 보유 조정안');
      return 'stop';
    }
    return false;
  }

  // ---------- 16-5 트레이드 요청 ----------
  const TRQ = { every: 14, p: { 낮음: 0.08, 보통: 0.2, 높음: 0.35 }, dl: [7, 31] };   // 2주마다 성사 판정 [기본값] · 트레이드 마감 7/31 [기본값, kbo_rules 없음]
  function tradeAsk(st) {
    const lg = st.lg, y = lg.year, me = st.me, c = compare(st, slotOf(me.pos));
    if (st.trq) return '이미 요청해 두었다';
    if (lg.cur.phase !== 'reg' || st.date > ymd(y, TRQ.dl[0], TRQ.dl[1])) return '트레이드 마감 뒤라 시즌이 끝나고 다시 말하자';
    const { p, why } = tvAskP(st);   // 32-6 구단 내부 등급과 실제 관심 구단
    st.trq = { from: st.date, p, next: addDays(st.date, TRQ.every) };
    mail(st, { cat: '중요', from: `에이전트 (${AGT[agentOf(st).t].n})`, title: '트레이드 요청을 전했다', body: `구단이 너를 교환 후보로 올렸다.\n· 성사 가능성: ${p}\n· 근거: ${why}\n· 다음 확인: ${mdTxt(st.trq.next)}\n실제 이동은 구단끼리 합의해야 이뤄진다.` }, true);
    log(st, '트레이드 요청');
    return '';
  }
  function tradeTick(st) {
    const q = st.trq, lg = st.lg; if (!q || st.date < q.next) return;
    if (st.date > ymd(lg.year, TRQ.dl[0], TRQ.dl[1]) || lg.cur.phase !== 'reg') { st.trq = null; mail(st, { cat: '중요', from: '에이전트', title: '트레이드 마감', body: '이번 시즌엔 성사되지 않았다. 시즌이 끝나면 다시 이야기하자.' }, true); return; }
    if (rng(st, 'trq|' + st.date)() < TRQ.p[q.p]) return tradeMe(st, tvInt(st));
    q.next = addDays(st.date, TRQ.every);
    cand(st, 'me', 8, { cat: '구단', from: '에이전트', title: '트레이드 — 아직 합의 없음', body: `몇 구단과 이야기했지만 맞바꿀 선수가 안 맞는다. 다음 확인 ${mdTxt(q.next)}.` });
  }
  function tradeMe(st, pref) {
    const lg = st.lg, y = lg.year, me = st.me, g = grpOf(me.pos), old = lg.my;
    const R = rng(st, 'trd|' + st.date), cands = lg.teams.filter(t => t.id !== old).map(t => ({ t, n: drNeed(st, t.id, y)[g] + R() * 30 + (pref && pref.indexOf(t.id) >= 0 ? 200 : 0) })).sort((a, b) => b.n - a.n);
    const to = cands[0].t, mine = ovrD(me);
    const back = to.roster.map(id => lg.players[id]).filter(p => p && !p.foreign && grpOf(p.pos) === g).sort((a, b) => Math.abs(M.dispOvr(a.r, a.pos) - mine) - Math.abs(M.dispOvr(b.r, b.pos) - mine))[0];
    if (back) { to.roster = to.roster.filter(id => id !== back.id); lg.teams.find(t => t.id === old).roster.push(back.id); }
    lg.lineups[old] = M.autoLineup(lg.teams.find(t => t.id === old).roster.map(id => lg.players[id]).filter(Boolean));
    lg.my = to.id; lg.club = { name: to.name, emblem: '⚾', color: to.color, from: to.name };
    st.team = to.id; contractOf(st).team = to.id; st.trq = null; st.grant = null; st.trial = null; st.mgr = null; st.lastCheck = null;
    rosterCheck(st, true);
    mail(st, { cat: '중요', from: `${to.name} 단장`, title: `🔁 트레이드: ${tName(st, old)} → ${to.name}`, body: `${jo(tName(st, old), '과', '와')} ${jo(to.name, '이', '가')} 합의했다.${back ? ` 맞바꾼 선수: ${back.name}(${POS_KO[back.pos] || back.pos}).` : ''}\n계약은 그대로 이어진다. 새 감독이 처음부터 다시 평가한다.\n지금 배치: ${st.lvl === 'kbo' ? '1군' : '퓨처스'}.` }, true);
    nwPop(st, { ic: '🔁', k: 'TRADE', t: `${to.name} 이적`, m: `${tName(st, old)} → ${to.name}` });
    log(st, `트레이드 → ${to.name}`); pcMove(st, old, to.id, '트레이드'); opMove(st, old, to.id);
  }

  // ---------- 에이전트 방 UI ----------
  function agentTalk(st) {
    const a = agentOf(st), A = AGT[a.t], me = st.me, c = compare(st, slotOf(me.pos)), lg = st.lg;
    const fn = faSeasons(st), need = faNeed(st), n = st.neg;
    const lines = [`지금 계약은 ${contractEnd(st)}시즌까지다. FA 자격까지 ${Math.max(0, r1(need - fn))}시즌 (1군 등록 ${st.reg ? st.reg.days : 0}일).`];
    if (st.inj) lines.push(`${st.inj.part} 부상 중이다. ${mdTxt(st.inj.back)} 복귀 예정.`);
    if (st.svc) lines.push(`${st.svc.kind === 'sangmu' ? '상무' : '현역'} 복무 중, ${dTxt(st.svc.until)} 전역.`);
    if (n) lines.push(`협상 진행 중 — ${n.stage === 'wait' ? `구단 답 ${mdTxt(n.reply)}` : `기한 ${mdTxt(n.due)}`}.`);
    lines.push(c.diff >= 0 ? `감독은 너를 ${POS_KO[slotOf(me.pos)]} 첫 번째로 본다.` : `${c.riv ? c.riv.name : '경쟁자'}에게 ${ivGap(c.diff)}. 이유는 ${whyLow(c) || '종합'}.`);
    { const tl = st.phase === 'pro' && tvLine(st); if (tl) lines.push(tl); }   // 32-6
    const canT = lg.cur.phase === 'reg' && !st.trq && st.date <= ymd(lg.year, TRQ.dl[0], TRQ.dl[1]);
    return `<div class="panel"><div class="l-bub">${lines.map(esc).join('<br>')}</div><div class="small muted" style="margin-top:6px">${A.n} 에이전트 · 수수료 ${A.fee}% · ${A.d}</div>
      ${st.trq ? `<div class="small" style="margin-top:8px">🔁 트레이드 요청 중 · 가능성 ${st.trq.p} · 다음 확인 ${mdTxt(st.trq.next)}</div>` : ''}
      <div class="row" style="margin-top:8px;gap:6px"><button class="btn small" data-act="l-trq" ${canT ? '' : 'disabled'}>트레이드 요청</button></div>
      <div class="tiny muted" style="margin-top:4px">출전 기회나 역할이 불만일 때. 감독에게 출전을 요청하는 것(감독실)과는 다른 일이다. 마감 ${TRQ.dl[0]}/${TRQ.dl[1]}.</div></div>`;
  }
  function contractPanel(st) {
    const C = contractOf(st), y = st.lg.year, fn = faSeasons(st), need = faNeed(st);
    return `<div class="panel"><h3>내 계약</h3><div class="small">${esc(tName(st, C.team))} · ${C.kind} · ${st.draft && st.draft.round ? `${st.draft.round}라운드 신인` : st.draft && st.draft.dev ? '육성선수' : ''} 출신 · 프로 ${st.proYear}년 차</div>
      <div class="l-ctr small" style="font-weight:600"><span>시즌</span><span>세전 보장액</span><span>수수료 ${C.fee}%</span></div>${C.yrs.map(([yy, s]) => `<div class="l-ctr small${yy === y ? " me" : ""}"><span>${yy}</span><span>${wonTxt(s)}</span><span>−${wonTxt(Math.round(s * C.fee / 100))}</span></div>`).join('')}
      <div class="small" style="margin-top:6px">FA 자격 ${fn} / ${need}시즌 · 올해 1군 등록 ${st.reg && st.reg.y === y ? st.reg.yd : 0}일 (145일 = 1시즌)</div>
      <div class="small">🎖 ${esc(milStage(st))}</div>
      ${(st.tags || []).length ? `<div class="small">🏷 ${st.tags.join(' · ')}</div>` : ''}</div>`;
  }
  function agentPick(st) {
    const a = agentOf(st), why = agentCanChange(st);
    return `<div class="panel"><h3>에이전트 선택</h3><div class="small muted">동시 접촉 팀 수·수수료·정보의 구체성이 다르다. 가능성은 낮음/보통/높음으로만 듣는다.</div>
      ${Object.entries(AGT).map(([k, A]) => `<div class="l-agt small${a.t === k ? " me" : ""}"><div><b>${A.n}</b> · ${A.c}팀 동시 · 수수료 ${A.fee}%<br><span class="muted">${A.d}</span></div>${a.t === k ? "<b>지금</b>" : `<button class="btn small" data-act="l-agt" data-v="${k}" ${why ? 'disabled' : ''}>바꾸기</button>`}</div>`).join('')}
      ${why ? `<div class="tiny muted">${esc(why)}</div>` : ''}
      <h3 style="margin-top:10px">협상 우선순위 (두 가지)</h3><div class="l-subt">${Object.entries(PRI).map(([k, n]) => `<button class="${a.pri.indexOf(k) >= 0 ? 'on' : ''}" data-act="l-pri" data-v="${k}">${a.pri[0] === k ? '1순위 ' : a.pri[1] === k ? '2순위 ' : ''}${n}</button>`).join('')}</div>
      <div class="tiny muted">1순위 ×2, 2순위 ×1로 후보 구단 순위를 합산해 합이 작은 팀부터 접촉한다 (FA 시장).</div></div>`;
  }
  function agentClick(st, act, v) {
    const a = agentOf(st);
    if (act === 'l-trq') { const e = tradeAsk(st); UI.msg = e || '에이전트가 구단에 뜻을 전했다'; }
    else if (act === 'l-agt') { const why = agentCanChange(st); if (why) UI.msg = why; else { a.t = v; a.chgY = st.lg.year; UI.msg = `${AGT[v].n} 에이전트와 계약했다. 다음 계약부터 수수료 ${AGT[v].fee}%.`; log(st, `에이전트 변경: ${AGT[v].n}`); } }
    else if (act === 'l-pri') { const i = a.pri.indexOf(v); if (i >= 0) a.pri.splice(i, 1); else { a.pri.push(v); if (a.pri.length > 2) a.pri.shift(); } }
  }
  // ================================================================
  // M4 (17~18장): FA 시장 · S15 협상 · 서명(18-1) · 미계약(18-2) · 커리어 후반(18-3) · 은퇴 결산 S17 · 명예의 전당 · 영구결번 · 인생 기록실
  // ================================================================
  const FAM = {
    pub: 2, open: 4, formal: 30, re21: 21, budget: 1500000, budLo: 0.3, budHi: 0.8,   // 일정 [GDD v2] · 팀당 연 150억 원 중 이번 겨울 FA에 쓸 수 있는 몫 30~80% [기본값]
    first: 0.9, capYrs: 4, oldAge: 33, injDays: 60, prospect: 0.2,   // 첫 제안 = 한도 90% · 기간 상한 4년, 33세 이상 −1, 결장 60일 −1, 유망주 합류 예정 구단 20% −1 [기본값]
    optRate: 0.1, opt: { B: ['PA', 450, '타석'], SP: ['IP', 150, '이닝'], RP: ['G', 60, '등판'] },   // 성과 옵션: 연평균의 10% [기본값], 첫 정규시즌 기준
    due: 3, ext: 0.7, aiN: 8, aiP: 0.12, stay: 0.55, short: 0.6, test: 7,   // stay: 원소속팀 재계약 비율 (180차) · 정식 제안 기한 3일 · 연장 승인 70% · AI FA 8명 · 하루 계약 확률 12% · 단기 시장 1년 계약 60% · 미계약 테스트 7일마다 [기본값]
  };
  const FA_ST = { scan: '탐색 중', int: '구체적 관심', offer: '정식 제안', wait: '회신 대기', rev: '수정안 도착', end: '종료' };
  const NEED_KO = { 1.15: '공석', 1: '주전 경쟁', 0.8: '백업' };
  // 최근 3시즌 평가 (17-2)
  function faVal(st) {
    const pit = isP(st.me.pos), sp = st.me.pos === 'SP', rows = st.hist.filter(h => h.lv === '1군' || h.lv === '퓨처스' || h.lv === '상무' || h.lv === '군 복무' || h.lv === 'FA 미계약').slice(-3).reverse();
    const W = [0.5, 0.3, 0.2]; let v = 0, w = 0;
    rows.forEach((h, i) => {
      const k = h.k; let sc = 0;
      if (k && (k.b.G || k.p.G)) { const play = Math.min(1, pit ? (sp ? k.p.outs / 3 / 150 : k.p.G / 60) : k.b.PA / 500); sc = seasonForm(k, pit) * 0.7 + play * 30; }
      else if (h.f && (h.f.b.G || h.f.p.G)) sc = Math.min(60, seasonForm(h.f, pit)) * 0.7;
      v += sc * W[i]; w += W[i];
    });
    return w ? Math.round(v / w * 10) / 10 : 30;
  }
  const faBase = V => Math.round(3000 + 400000 * Math.pow(V / 100, 2.3));   // 빌드 98 (사용자 요청): 실제 KBO FA 시세에 맞춰 올림 (V80 약 24억 · V60 약 12억)
  function faNeedOf(st, tid) {
    const lg = st.lg, t = lg.teams.find(x => x.id === tid), slot = slotOf(st.me.pos), mine = ovrD(st.me), F = st.fa || {};
    const fits = p => slot === 'SP' ? p.pos === 'SP' : slot === 'RP' ? p.pos === 'RP' : p.pos === slot;
    const L = t.roster.map(id => lg.players[id]).filter(p => p && fits(p)).map(p => M.dispOvr(p.r, p.pos)).sort((a, b) => b - a);
    const ref = L[slot === 'SP' ? 4 : slot === 'RP' ? 2 : 0] || 0;
    const d = mine - ref + ((F.adj || {})[tid] || 0);
    return d >= 3 ? 1.15 : d >= -3 ? 1 : d >= -10 ? 0.8 : 0;   // [기본값] 내 표시 OVR과 그 구단 그 자리 기준 선수 비교
  }
  const prevRank = (st, tid) => { const h = st.lg.hist && st.lg.hist[st.lg.hist.length - 1]; const S1 = M.leagueStandings(st.lg); const i = S1.findIndex(s => s.id === tid); return i >= 0 ? i + 1 : '-'; };
  function faStart(st) {
    const lg = st.lg, D = st.date, R = rng(st, 'fa|' + lg.year), V = faVal(st), base = faBase(V), me = st.me;
    const injD = (st.injH || []).filter(h => h.y === lg.year).reduce((a, h) => a + INJ.sev[h.sev][2], 0);
    const cap0 = Math.max(1, FAM.capYrs - (me.age >= FAM.oldAge ? 1 : 0) - (injD >= FAM.injDays ? 1 : 0));
    const teams = {};
    for (const t of lg.teams) {
      const r = rng(st, 'fat|' + lg.year + '|' + t.id), bud = Math.round(FAM.budget * (FAM.budLo + r() * (FAM.budHi - FAM.budLo)) * cpBud(st, t.id) * gmMul(st, t.id));   // 32-5 운영 단계별 예산 · 단장 성향 배율
      const pros = r() < FAM.prospect, cap = Math.max(1, cap0 - (pros ? 1 : 0));
      teams[t.id] = { st: 'scan', bud, cap, pros, speed: 1 + Math.floor(r() * 6), ver: 0, hist: [], ext: false, pend: null, why: '' };
    }
    st.fa = { y: lg.year, d0: D, pub: addDays(D, FAM.pub), open: addDays(D, FAM.open), end: addDays(D, FAM.open + FAM.formal), V, base, cap0, teams, adj: {}, ai: faAi(st), news: [], phase: 'pre', old: lg.my, free: false };
    for (const m of st.mail) if (m.need && m.need.kind === 'fa' && !m.done) m.done = 'fa';
    st.neg = null;
    faContact(st);
    mail(st, { cat: '중요', from: `에이전트 (${AGT[agentOf(st).t].n})`, title: '📝 FA 신청 완료', body: `공시 ${mdTxt(st.fa.pub)} · 개장 ${mdTxt(st.fa.open)} · 정식 협상 ${mdTxt(st.fa.end)}까지 30일.\n시장 평가 V ${V} → 기준연봉 ${wonTxt(base)} (구단 필요도에 따라 달라진다).\n기간은 최대 ${cap0}년까지 볼 수 있다.\n\n우선순위: ${agentOf(st).pri.map(k => PRI[k]).join(' > ')} (에이전트 방에서 바꿀 수 있다)`, act: 'l-fa' }, true);
    log(st, `${lg.year} FA 신청`);
  }
  // AI FA: 서른 즈음 주전급 선수 몇 명이 함께 시장에 나온다 (17-5 '타 선수 계약')
  function faAi(st) {
    const lg = st.lg, all = [];
    for (const t of lg.teams) for (const id of t.roster) { const p = lg.players[id]; if (p && (p.age || 0) >= 29 && (p.age || 0) <= 34 && !p.foreign) all.push({ id, t: t.id, name: p.name, pos: p.pos, ovr: M.dispOvr(p.r, p.pos) }); }
    all.sort((a, b) => b.ovr - a.ovr);
    const R = rng(st, 'faai|' + lg.year), out = [];
    for (const x of all) { if (out.length >= FAM.aiN) break; if (R() < 0.35) out.push({ id: x.id, from: x.t, name: x.name, pos: x.pos, ovr: x.ovr, to: null }); }
    return out;
  }
  // 에이전트 접촉 (16-3): 우선순위 두 가지로 후보 순위를 합산, 합이 작은 팀부터 c팀 (원소속팀은 늘 정상 제안)
  function faRankTeams(st) {
    const F = st.fa, pri = agentOf(st).pri, ids = Object.keys(F.teams).filter(t => faNeedOf(st, t) > 0);
    const est = t => { const n = faNeedOf(st, t), T0 = F.teams[t]; return { pay: Math.min(F.base * n, T0.bud), yrs: T0.cap, play: n, win: -prevRank(st, t) }; };
    const E = {}; ids.forEach(t => { E[t] = est(t); });
    const rankBy = k => { const s = ids.slice().sort((a, b) => E[b][k] - E[a][k]); const r = {}; s.forEach((t, i) => { r[t] = i + 1; }); return r; };
    const R1 = rankBy(pri[0]), R2 = pri[1] ? rankBy(pri[1]) : {};
    return ids.sort((a, b) => (R1[a] * 2 + (R2[a] || 0)) - (R1[b] * 2 + (R2[b] || 0)));
  }
  function faContact(st) {
    const F = st.fa, c = AGT[agentOf(st).t].c, order = faRankTeams(st);
    F.order = order;
    let n = 0;
    for (const t of order) { const T0 = F.teams[t]; if (T0.st !== 'scan') { if (T0.contact && T0.st !== 'end') n++; continue; } }
    for (const t of order) { const T0 = F.teams[t]; if (T0.contact || T0.st === 'end') continue; if (t === F.old || n < c) { T0.contact = true; if (t !== F.old) n++; } }
  }
  function faLimit(st, tid) { const F = st.fa, T0 = F.teams[tid], n = faNeedOf(st, tid); return Math.min(Math.round(F.base * n), T0.bud); }
  function faOffer(st, tid, short) {
    const F = st.fa, T0 = F.teams[tid], n = faNeedOf(st, tid); if (!n && !short) return false;
    const L = short ? Math.round(Math.max(B.money.minSal, F.base * FAM.short)) : faLimit(st, tid), yrs = short ? 1 : T0.cap;
    const aav = Math.round(L * (short ? 1 : FAM.first)), pk = isP(st.me.pos) ? st.me.pos : 'B', o = FAM.opt[pk];
    T0.L = T0.L || L; T0.H1 = T0.L;   // 첫 제안 한도로 누적 인상 상한 고정 (17-4)
    T0.offer = { need: n, ver: ++T0.ver, yrs, aav, total: aav * yrs, opt: short ? null : { k: o[0], n: o[1], u: o[2], amt: Math.round(aav * FAM.optRate) }, role: n >= 1.15 ? `주전 ${POS_KO[slotOf(st.me.pos)]} 조로 준비` : n >= 1 ? `${POS_KO[slotOf(st.me.pos)]} 주전 경쟁` : short ? '백업·대체 요원' : `${POS_KO[slotOf(st.me.pos)]} 백업`, eval: '개막 한 달 뒤 출전 상황 점검', due: addDays(st.date, FAM.due), at: st.date, short: !!short };
    ctApply(st, T0.offer);   // 34-1
    T0.st = 'offer'; T0.hist.push(Object.assign({ why: short ? '단기 시장 제안' : '첫 제안' }, T0.offer));
    return true;
  }
  const faOfferTxt = o => ctTxt(o) || `${o.yrs}년 ${wonTxt(o.total)} (연 ${wonTxt(o.aav)})${o.opt ? ` + 옵션 ${wonTxt(o.opt.amt)}` : ''}`;
  function faOpinion(st, tid) {
    const F = st.fa, T0 = F.teams[tid], a = agentOf(st).t, n = faNeedOf(st, tid), nm = tName(st, tid), pos = POS_KO[slotOf(st.me.pos)];
    let s = n >= 1.15 ? `${nm}은(는) ${pos} 자리가 비어서 관심 있어.` : n >= 1 ? `${nm}은(는) ${pos} 주전 경쟁 후보로 보고 있어.` : n > 0 ? `${nm}은(는) ${pos} 백업이 필요해.` : `${nm}은(는) 지금 ${pos}가 꽉 찼어.`;
    if (a !== 'basic') s += ` 기간은 ${T0.cap}년까지 볼 수 있고 연평균은 조금 양보할 수 있대.${T0.pend ? ` 답은 ${mdTxt(T0.pend.at)}에 와.` : ''}`;
    if (a === 'mkt') { const rk = F.ai.filter(x => !x.to && grpOf(x.pos) === grpOf(st.me.pos)).length; s += ` 이 구단 ${pos} 영입 순위에서 넌 ${rk ? '2' : '1'}순위야.${T0.pros ? ' 유망주 합류 계획 때문에 기간이 1년 줄었어.' : ''}`; }
    return s;
  }
  // 하루 처리 (17-5): 전날 만료 → 예약 회신 → 타 선수 계약 → 예산·수요 재계산 → 신규 제안 → 에이전트 알림 → 당일 마감
  function faDay(st) {
    const F = st.fa; if (!F || F.done) return false;
    if (F.phase === 'pre') {
      if (st.date < F.pub) { st.date = F.pub; const L = F.ai.map(x => `${x.name}(${POS_KO[x.pos] || x.pos}, ${tName(st, x.from)})`); mail(st, { cat: '리그', from: 'KBO', title: `📋 ${F.y} FA 공시 — ${F.ai.length + 1}명`, body: `${st.me.name}(나), ${L.join(', ')}\n개장 ${mdTxt(F.open)}.` }, true); return 'stop'; }
      st.date = F.open; F.phase = 'formal'; F.day = 0;
      mail(st, { cat: '중요', from: `에이전트 (${AGT[agentOf(st).t].n})`, title: '🔓 FA 시장 개장', body: `오늘부터 ${mdTxt(F.end)}까지 정식 협상이다. 구단마다 움직이는 속도가 달라서 제안은 하나씩 온다.\n접촉 중: ${Object.keys(F.teams).filter(t => F.teams[t].contact).map(t => tName(st, t)).join(', ') || '-'}\n제안 비교는 FA 시장 화면에서 한다.`, act: 'l-fa' }, true);
      return 'stop';
    }
    if (F.phase === 'short' && st.date >= ymd(F.y, 12, 28)) return false;   // 해를 넘기면 미계약 상태로 시즌을 맞는다 (18-2)
    st.date = addDays(st.date, 1); F.day = dayDiff(F.open, st.date);
    let stop = false; const note = [];
    // 1. 만료
    for (const [t, T0] of Object.entries(F.teams)) if ((T0.st === 'offer' || T0.st === 'wait' || T0.st === 'rev') && T0.offer && T0.offer.due < st.date) { T0.st = 'end'; T0.why = '기한 만료'; T0.pend = null; note.push(`${tName(st, t)} 제안 만료`); }
    // 2. 회신
    for (const [t, T0] of Object.entries(F.teams)) if (T0.pend && T0.pend.at <= st.date) { faReply(st, t); note.push(`${tName(st, t)} 회신 도착`); stop = true; }
    // 3. AI FA 계약
    const R = rng(st, 'faday|' + st.date);
    for (const x of F.ai) {
      if (x.to || F.day < 2 || R() >= FAM.aiP) continue;
      const cand0 = Object.keys(F.teams).filter(t => t !== x.from).sort(() => R() - 0.5);
      const Z = st.lfa && st.lfa.y === String(F.y) ? st.lfa : (st.lfa = { y: String(F.y), open: F.open, n: F.ai.length, rows: [], stay: [] }), D0 = pctFor(st, st.lg, x), pk0 = POS_KO[x.pos] || x.pos;
      if (R() < FAM.stay) {   // 180차: 원소속팀 재계약
        x.to = x.from; x.d = st.date; Z.stay.push({ d: st.date, name: x.name, id: x.id, pos: x.pos, ovr: x.ovr, from: x.from, ct: pctTxt(D0) }); F.news.unshift(`${mdTxt(st.date)} ${x.name}(${pk0}) ${tName(st, x.from)} 잔류 (${pctTxt(D0)})`);
        mail(st, { cat: '리그', from: 'KBO', title: `🚨 [속보] ${x.name}, ${tName(st, x.from)} 잔류 — ${pctTxt(D0)}`, body: `${pk0} ${x.name}(OVR ${x.ovr})이(가) 원소속팀과 다시 계약했다.`, act: 'l-lfa', dy: String(F.y) }, true); continue;
      }
      const to = cand0[0]; x.to = to; x.d = st.date; wtFa(st, x, to); Z.rows.push({ d: st.date, name: x.name, id: x.id, pos: x.pos, ovr: x.ovr, from: x.from, to, comp: null, ct: pctTxt(D0) });
      mail(st, { cat: '리그', from: 'KBO', title: `🚨 [속보] ${x.name}, ${tName(st, x.from)} 떠나 ${tName(st, to)}행 — ${pctTxt(D0)}`, body: `${pk0} ${x.name}(OVR ${x.ovr})이(가) ${jo(tName(st, to), '과', '와')} FA 계약을 맺었다.`, act: 'l-lfa', dy: String(F.y) }, true);
      const lg = st.lg, fromT = lg.teams.find(t => t.id === x.from), toT = lg.teams.find(t => t.id === to);
      const iX = fromT ? fromT.roster.indexOf(x.id) : -1;
      if (toT && iX >= 0) {   // 보상선수와 자리를 맞바꾼다 (내가 FA가 아닌 해와 같은 규칙 — 예전에는 보상 없이 옮겨서 구단마다 인원이 어긋났다)
        const ov = id => M.dispOvr(lg.players[id].r, lg.players[id].pos), pool = toT.roster.filter(id => id !== 'ME' && lg.players[id] && !lg.players[id].foreign), sm = pool.filter(id => grpOf(lg.players[id].pos) === grpOf(x.pos)), comp = (sm.length ? sm : pool).sort((a, b) => ov(a) - ov(b))[0];
        if (comp) {
          const cp = lg.players[comp]; fromT.roster[iX] = comp; toT.roster[toT.roster.indexOf(comp)] = x.id; Z.rows[Z.rows.length - 1].comp = { name: cp.name, pos: cp.pos, id: comp };
          for (const t of [fromT, toT]) if (t.id !== lg.my) lg.lineups[t.id] = M.autoLineup(t.roster.map(id => lg.players[id]).filter(Boolean));
        }
      }
      const same = slotOf(x.pos) === slotOf(st.me.pos) || (isP(x.pos) && isP(st.me.pos) && x.pos === st.me.pos);
      F.news.unshift(`${mdTxt(st.date)} ${x.name}(${POS_KO[x.pos] || x.pos}) ${tName(st, x.from)} → ${tName(st, to)}`);
      if (same) {
        F.adj[to] = (F.adj[to] || 0) - 8; F.adj[x.from] = (F.adj[x.from] || 0) + 8;   // 자리 충원·공백 [기본값]
        const Tt = F.teams[to]; if (Tt && (Tt.st === 'scan' || Tt.st === 'int') && faNeedOf(st, to) === 0) { Tt.st = 'end'; Tt.why = `${x.name} 영입으로 자리 충원`; }
        const Tf = F.teams[x.from]; if (Tf && Tf.st === 'end' && Tf.why && !Tf.offer) { Tf.st = 'scan'; Tf.why = ''; }
        if (Tf && !Tf.contact && faNeedOf(st, x.from) >= 1) Tf.contact = true;
        note.push(`${x.name}이(가) ${tName(st, to)}와 계약 — 같은 포지션`); stop = true;
      }
    }
    // 4. 예산·수요 → 신규 관심·제안
    for (const [t, T0] of Object.entries(F.teams)) {
      if (!T0.contact || F.phase !== 'formal') continue;
      if (T0.st === 'scan' && F.day >= T0.speed - 1 && faNeedOf(st, t) > 0) { T0.st = 'int'; note.push(`${tName(st, t)} 구체적 관심`); }
      if (T0.st === 'int' && F.day >= T0.speed && faOffer(st, t)) { note.push(`${tName(st, t)} 정식 제안 ${faOfferTxt(T0.offer)}`); stop = true; }
    }
    // 5. 21일 차 재확인 · 30일 마감 · 단기 시장
    if (F.phase === 'formal' && F.day === FAM.re21 && !Object.values(F.teams).some(T0 => T0.st === 'offer' || T0.st === 'rev' || T0.st === 'wait')) {
      mail(st, { cat: '중요', from: '에이전트', title: '개장 21일 — 원소속팀 다시 확인', body: `아직 정식 제안이 없다. ${tName(st, F.old)}의 예산과 공석을 다시 확인했다.`, need: { kind: 'fa21', opts: [['re', '원소속팀 재접촉'], ['short', '희망 기간 줄이기'], ['wait', '기다리기']] }, due: addDays(st.date, 3) }, true); stop = true;
    }
    if (F.phase === 'formal' && st.date >= F.end) {
      F.phase = 'short';
      for (const [t, T0] of Object.entries(F.teams)) if (T0.st !== 'end' && T0.st !== 'offer' && T0.st !== 'rev' && T0.st !== 'wait') { T0.st = 'scan'; }
      const ids = Object.keys(F.teams).filter(t => faNeedOf(st, t) >= 0.8 || F.teams[t].wide).slice(0, 3);
      ids.forEach(t => faOffer(st, t, true));
      mail(st, { cat: '중요', from: '에이전트', title: '정식 협상 기간 끝 — 단기 시장', body: ids.length ? `백업·구원 수요가 있는 구단이 1년 계약을 냈다: ${ids.map(t => tName(st, t)).join(', ')}.` : '아직 제안이 없다. 포지션 범위를 넓히면 백업 수요를 더 찾을 수 있다.', need: ids.length ? null : { kind: 'faWide', opts: [['wide', '포지션 범위 확대'], ['wait', '기다리기']] }, act: 'l-fa' }, true); stop = true;
    }
    // 6. 당일 마감
    const today = Object.entries(F.teams).filter(([, T0]) => (T0.st === 'offer' || T0.st === 'rev') && T0.offer && T0.offer.due === st.date);
    if (today.length) { note.push(`오늘 마감: ${today.map(([t]) => tName(st, t)).join(', ')}`); stop = true; }
    if (note.length) F.news.unshift(...note.map(x => `${mdTxt(st.date)} ${x}`));
    F.news = F.news.slice(0, 40);
    if (stop) cand(st, 'me', 50, { grp: 'fa', cat: 'FA', from: `에이전트 (${AGT[agentOf(st).t].n})`, title: `💼 FA 시장 ${F.day}일 차`, body: note.join('\n'), act: 'l-fa' });
    return stop ? 'stop' : true;
  }
  // ---------- 리그 FA 시장 (사용자 요청, 내가 FA가 아닌 해) ----------
  //   대상: 내 FA 시장과 같은 AI FA 규칙(29~34세 · 외국인 제외 · 상위권 최대 8명). 개장 뒤 30일 동안 하루 12% 확률로 다른 구단과 계약.
  //   영입 구단은 같은 포지션 무리에서 가장 약한 선수를 보상선수로 원소속팀에 보낸다 (KBO 보상선수 · 명단 수 유지). 계약 못 하면 원소속팀 잔류.
  //   내 구단도 똑같이 들어간다 (사용자 결정). 나(ME)는 보관함 카드라 대상·보상선수가 되지 않는다. 내 구단 라인업은 경기 날마다 다시 짠다
  function lfaRun(st) {   // 180차 (사용자 요청 12): 개장만 하고, 계약은 날짜가 지나면서 하나씩 속보로 온다
    const lg = st.lg, y = lg.year, open = addDays(st.date, FAM.pub + FAM.open); if (st.date < open) st.date = open;
    const A = lfaOpen(st, lg, open, 'lfa|'); if (!A.n) return false;
    mail(st, { cat: '리그', from: 'KBO', title: `💼 ${y} FA 시장 개장 — ${A.n}명`, body: `시장에 나온 선수: ${A.who.map(x => `${x.name}(${POS_KO[x.pos] || x.pos}, ${tName(st, x.from)})`).join(', ')}.\n정식 협상은 ${mdTxt(addDays(open, FAM.formal))}까지 ${FAM.formal}일. 원소속팀과 다시 계약할 수도 있고 다른 구단으로 옮길 수도 있다. 옮기면 새 구단이 보상선수 한 명을 원소속팀에 보낸다.\n\n계약이 나올 때마다 속보로 알려 준다.`, act: 'l-lfa', dy: String(y) }, true);
    return 'stop';
  }
  function lfaOpen(st, lg, open, key) {   // 시장에 나온 선수와 계약 날짜를 정해 둔다 (결과는 그날이 되어야 반영·공개)
    const y = lg.year, sv = st.lg; st.lg = lg; let L; try { L = faAi(st); } finally { st.lg = sv; }
    const R = rng(st, key + y), q = [], teams = lg.teams.filter(t => !t.user), left = L.slice();
    for (let d = 1; d <= FAM.formal && left.length; d++) for (const x of left.slice()) {
      if (d < FAM.formal && (d < 2 || R() >= FAM.aiP)) continue;
      const c = teams.filter(t => t.id !== x.from), to = d === FAM.formal || R() < FAM.stay ? x.from : c[Math.floor(R() * c.length)].id;
      q.push({ d: addDays(open, d), id: x.id, to }); left.splice(left.indexOf(x), 1);
    }
    return (st.lfa = { y: String(y), open, n: L.length, who: L.map(x => ({ id: x.id, name: x.name, pos: x.pos, ovr: x.ovr, from: x.from })), q, rows: [], stay: [] });
  }
  // 다음 계약 하나를 반영하고 소식 글을 돌려준다
  function lfaNext(st, lg) {
    const A = st.lfa, e = A.q.shift(), x = A.who.find(w => w.id === e.id), nm = id => plgName(lg, id); if (!x) return null;
    const fromT = lg.teams.find(t => t.id === x.from), toT = lg.teams.find(t => t.id === e.to), ovr = id => { const p = lg.players[id]; return p ? M.dispOvr(p.r, p.pos) : 0; }, iX = fromT ? fromT.roster.indexOf(x.id) : -1;
    let comp = null;
    if (e.to !== x.from && iX >= 0 && toT) { const pool = toT.roster.filter(id => id !== 'ME' && lg.players[id] && !lg.players[id].foreign), same = pool.filter(id => grpOf(lg.players[id].pos) === grpOf(x.pos)); comp = (same.length ? same : pool).sort((a, b) => ovr(a) - ovr(b))[0] || null; }
    const D = iX >= 0 ? pctFor(st, lg, x) : null, pk = POS_KO[x.pos] || x.pos, done = A.q.length ? '' : `\n\nFA 시장이 모두 정리됐다.`;
    if (comp) {
      fromT.roster[iX] = comp; toT.roster[toT.roster.indexOf(comp)] = x.id;   // 자리 맞바꾸기 (명단 수·자리 그대로)
      for (const t of [fromT, toT]) if (lg.shadow || t.id !== lg.my) { lg.lineups[t.id] = M.autoLineup(t.roster.map(id => lg.players[id]).filter(Boolean)); if (t.id === lg.my) lg.lineup = lg.lineups[t.id]; }
      const cp = lg.players[comp]; A.rows.push({ d: e.d, name: x.name, id: x.id, pos: x.pos, ovr: x.ovr, from: x.from, to: e.to, comp: { name: cp.name, pos: cp.pos, id: comp }, ct: D ? pctTxt(D) : '' });
      if (!lg.shadow) wtFa(st, x, e.to);
      return { title: `🚨 [속보] ${x.name}, ${nm(x.from)} 떠나 ${nm(e.to)}행${D ? ` — ${pctTxt(D)}` : ''}`, body: `${nm(x.from)}의 ${pk} ${x.name}(OVR ${x.ovr})이(가) ${jo(nm(e.to), '과', '와')} FA 계약을 맺었다.${D ? `\n계약: ${pctTxt(D)} (${pctSub(D)})` : ''}\n보상선수: ${cp.name}(${POS_KO[cp.pos] || cp.pos}) → ${nm(x.from)}${done}`, mine: !lg.shadow && (x.from === lg.my || e.to === lg.my) };
    }
    A.stay.push({ d: e.d, name: x.name, id: x.id, pos: x.pos, ovr: x.ovr, from: x.from, ct: D ? pctTxt(D) : '' });
    return { title: `🚨 [속보] ${x.name}, ${nm(x.from)} 잔류${D ? ` — ${pctTxt(D)}` : ''}`, body: `${nm(x.from)}의 ${pk} ${x.name}(OVR ${x.ovr})이(가) 원소속팀과 다시 계약했다.${D ? `\n계약: ${pctTxt(D)} (${pctSub(D)})` : ''}${done}`, mine: !lg.shadow && x.from === lg.my };
  }
  const pctFor = (st, lg, x) => { const sv = st.lg; st.lg = lg; try { return ctNew(st, x.id, lg.year, 'FA 계약', x.ovr); } finally { st.lg = sv; } };
  function lfaFlush(st, lg) { const A = st.lfa; while (A && A.y === String(lg.year) && A.q && A.q.length) lfaNext(st, lg); }
  function lfaClick(st, act) { drStop(); UI.page = act === 'l-lfa' && st.lfa ? 'lfa' : null; }

  function viewLfa(st) {
    const A = st.lfa; if (!A) return `<div class="l-wrap"><div class="panel">열린 FA 시장이 없다.<button class="btn" data-act="l-lfa-x">닫기</button></div></div>`;
    const pk = p => POS_KO[p] || p, my = st.lg ? st.lg.my : '', who = (A.q || []).map(e => (A.who || []).find(x => x.id === e.id)).filter(Boolean), L = A.rows.map(r => Object.assign({ mv: 1 }, r)).concat(A.stay).sort((a, b) => (a.d || '') < (b.d || '') ? 1 : -1);
    const row = r => { const me = r.from === my || r.to === my; return `<div class="l-awc-row${me ? ' me' : ''}"><span class="cat">🚨 ${r.d ? mdTxt(r.d) + ' · ' : ''}${r.mv ? 'FA 이적' : '원소속팀 재계약'}${me ? ' · 우리 구단' : ''} · ${esc(pk(r.pos))} · OVR ${r.ovr}</span><b>${pn(r.id, r.name)}</b><span class="small">${r.mv ? `${esc(tName(st, r.from))} → <b>${esc(tName(st, r.to))}</b>` : `<b>${esc(tName(st, r.from))}</b> 잔류`}${r.ct ? ` · ${esc(r.ct)}` : ''}</span>${r.comp ? `<span class="cat">보상선수: ${esc(r.comp.name)}(${esc(pk(r.comp.pos))}) → ${esc(tName(st, r.from))}</span>` : ''}</div>`; };
    return `<div class="l-wrap"><div class="panel l-awc"><div class="row"><h3 style="margin:0">💼 ${A.y} FA 시장</h3><span class="spacer"></span><button class="l-link" data-act="l-lfa-x">닫기 ✕</button></div>
      <div class="tiny muted">${mdTxt(A.open)} 개장 · 전체 ${A.n}명 · 이적 ${A.rows.length}명 · 재계약 ${A.stay.length}명${who.length ? ` · 협상 중 ${who.length}명` : ' · 마감'}</div>
      ${who.length ? `<div class="l-awc-row next"><span class="cat">🔴 협상 중 — 날짜가 지나면 속보로 온다</span><span class="small">${who.map(x => `${pn(x.id, x.name)}(${esc(pk(x.pos))}, ${esc(tName(st, x.from))})`).join(', ')}</span></div>` : ''}
      ${L.map(row).join('') || '<div class="small muted" style="margin-top:8px">아직 계약한 선수가 없다.</div>'}</div></div>`;
  }
  // 역제안 회신 (17-4)
  function faReply(st, tid) {
    const F = st.fa, T0 = F.teams[tid], q = T0.pend, o = T0.offer, a = AGT[agentOf(st).t]; T0.pend = null; if (!o) return; if (q.k === 'own') return fmkReply(st, tid, q);
    const rivals = Object.values(F.teams).some(x => x !== T0 && (x.st === 'offer' || x.st === 'rev' || x.st === 'wait'));
    const k = Math.min(1, a.k + (rivals ? 0.1 : 0)), H = T0.H1 * o.yrs, G0 = o.total;
    const nv = Object.assign({}, o, { ver: ++T0.ver, at: st.date, due: o.due > addDays(st.date, 2) ? o.due : addDays(st.date, 2) });
    let why;
    if (q.k === 'pay') { const up = faUp(G0, H, k, q.ask); nv.total = G0 + up; nv.aav = Math.round(nv.total / nv.yrs); why = up ? `총액 +${wonTxt(up)}` : '금액은 더 못 올린다 (한도)'; }
    else if (q.k === 'yrs') {
      if (o.yrs + 1 <= T0.cap && T0.bud >= o.aav) { nv.yrs = o.yrs + 1; nv.total = Math.round(G0 * nv.yrs / o.yrs * 0.94); nv.aav = Math.round(nv.total / nv.yrs); why = `${nv.yrs}년으로 연장 (연평균 조금 낮춤)`; }
      else { const up = Math.round((H - G0) * k); nv.total = G0 + up; nv.aav = Math.round(nv.total / nv.yrs); why = `기간은 ${o.yrs}년 상한 — 대신 총액 +${wonTxt(up)}`; }
    } else if (q.k === 'perf') { why = (o.ct && o.ct.type === 'perf') ? '이미 성과형이다' : `성과형 전환: 보장 −${Math.round(CT.perfCut * 100)}%, 옵션 ×${CT.perfX}`;
    } else if (q.k === 'role') { if (faNeedOf(st, tid) >= 1.15) { nv.role = `주전 ${POS_KO[slotOf(st.me.pos)]} 보장 (캠프 주전조 · 첫 재평가까지)`; why = '주전 조 약속 승인'; } else why = '공석이 아니라 역할은 못 바꾼다'; }
    nv.opt = o.opt ? Object.assign({}, o.opt, { amt: Math.round(nv.aav * FAM.optRate) }) : null;
    ctApply(st, nv, q.k === 'perf' ? 'perf' : o.ct && o.ct.type);   // 34-1
    T0.offer = nv; T0.st = 'rev'; T0.hist.push(Object.assign({ why: `수정안: ${why}` }, nv));
  }
  function faAct(st, tid, act, v) {
    const F = st.fa, T0 = F && F.teams[tid]; if (!T0) return '';
    if (act === 'push') { const c = AGT[agentOf(st).t].c, n = Object.keys(F.teams).filter(t => t !== F.old && F.teams[t].contact && F.teams[t].st !== 'end').length; if (n >= c) return `${AGT[agentOf(st).t].n} 에이전트는 동시에 ${c}팀까지 접촉한다. [다른 팀 우선]으로 바꾸자.`; T0.contact = true; return `${tName(st, tid)} 접촉을 시작했다`; }
    if (act === 'first') { const drop = (F.order || []).slice().reverse().find(t => t !== F.old && t !== tid && F.teams[t].contact && (F.teams[t].st === 'scan' || F.teams[t].st === 'int')); if (drop) F.teams[drop].contact = false; T0.contact = true; return `${tName(st, tid)}부터 접촉한다${drop ? ` (${tName(st, drop)}는 뒤로)` : ''}`; }
    if (act === 'ask') { const L = faLimit(st, tid); mail(st, { cat: 'FA', from: '에이전트', title: `${tName(st, tid)} 역할 문의`, body: `예상 범위: 연 ${wonTxt(Math.round(L * 0.85))} ~ ${wonTxt(L)}, ${T0.cap}년까지.\n예상 역할: ${NEED_KO[faNeedOf(st, tid)] || '수요 없음'}.${T0.pros ? '\n막힌 이유: 유망주 합류 계획으로 기간 제한.' : ''}\n정식 제안 전이라 예산은 아직 잡혀 있지 않다.` }, true); return '문의 결과가 소식함에 왔다'; }
    if (act === 'hold') return '보류했다. 기한은 그대로다.';
    if (act === 'no') { T0.st = 'end'; T0.why = '거절'; return `${tName(st, tid)} 제안을 거절했다`; }
    if (act === 'counter') { if (T0.pend) return '이미 요청을 보냈다. 같은 요청은 다시 못 보낸다.'; const o = T0.offer; T0.pend = { k: v, at: addDays(st.date, 1), ask: v === 'pay' ? Math.round(o.total * 1.1) : 0 }; T0.st = 'wait'; return `${{ pay: '금액 +10%', yrs: '기간 +1년', role: '역할', perf: '성과형 전환' }[v]} 요청을 보냈다. 기존 조건과 기한(${mdTxt(o.due)})은 그대로다.`; }
    if (act === 'ext') { if (T0.ext) return '기한 연장은 제안마다 한 번만 된다'; T0.ext = true; if (rng(st, 'ext|' + tid + st.date)() < FAM.ext) { T0.offer.due = addDays(T0.offer.due, 1); return `하루 연장 승인 — ${mdTxt(T0.offer.due)}까지`; } return '연장 거절 — 대기 후보가 있다. 원래 마감 그대로.'; }
    if (act === 'sign') { UI.faSign = tid; return ''; }
    if (act === 'make') { if (!T0.offer || T0.pend) return ''; UI.faMk = fmkInit(st, tid); window.scrollTo(0, 0); return ''; }
    return '';
  }
  // 서명 (18-1)
  function faSignNow(st, tid) {
    const F = st.fa, T0 = F.teams[tid], o = T0 && T0.offer; if (!o || !(T0.st === 'offer' || T0.st === 'rev' || T0.st === 'wait')) return '제안이 더는 유효하지 않다';
    if (o.due < st.date) return '기한이 지났다';
    const y = F.y, start = st.lg.cur.phase === 'off' ? y + 1 : st.lg.year, C = contractOf(st);
    C.yrs = C.yrs.filter(x => x[0] < start); for (let i = 0; i < o.yrs; i++) C.yrs.push([start + i, o.aav]);
    C.fee = AGT[agentOf(st).t].fee; C.kind = o.short ? '단년' : 'FA'; C.team = tid; C.signed = st.date; C.total = o.total;
    C.ext = null; C.out = 0; C.opts = null; C.bon = 0; C.opt = o.opt ? Object.assign({ y: start }, o.opt) : null; ctSign(st, o, C, start); C.role = o.role; C.promise = null; C.promiseOn = true;
    for (const [t, X] of Object.entries(F.teams)) if (t !== tid && X.st !== 'end') { X.st = 'end'; X.why = '다른 팀과 계약'; }
    T0.st = 'end'; T0.why = '서명';
    F.done = true; F.signed = tid; UI.faSign = null;
    if (!o.short) { st.reg = st.reg || { days: 0, used: 0, n: 0 }; st.reg.used = Math.max(st.reg.used, Math.min(st.reg.days, st.reg.used + faNeed(st) * FA.day)); st.reg.n = (st.reg.n || 0) + 1; }
    const move = tid !== F.old;
    if (st.lg.cur.phase === 'off') { if (move) st.moveTo = tid; }
    else { if (move) joinTeam(st, tid, 'FA 계약'); else { putMe(st); rosterCheck(st, true); } const sv = o.ct ? o.ct.sal : o.aav, fee = C.fee; st.salary = sv; payRun(st, true); payPlan(st, sv, fee, st.date); }
    mail(st, { cat: '중요', from: `${tName(st, tid)} 단장`, title: `✍️ ${tName(st, tid)} ${faOfferTxt(o)} 서명`, body: `${start}~${start + o.yrs - 1} 연${o.ct ? '봉' : ''} ${wonTxt(o.ct ? o.ct.sal : o.aav)} · 보장 총액 ${wonTxt(o.ct ? o.ct.G : o.total)} · 수수료 ${C.fee}% 별도${o.ct ? `\n계약금 ${wonTxt(o.ct.bon)} (지금 지급)\n옵션 (매 정규시즌, 최대 ${wonTxt(o.ct.yMax)}): ${o.ct.opts.map(x => `${ctOptTxt(x)} ${wonTxt(x.amt)}`).join(' · ')}` : o.opt ? `\n옵션: 첫 정규시즌 ${o.opt.n}${o.opt.u} 달성 시 ${wonTxt(o.opt.amt)}` : ''}\n시작 역할: ${o.role}\n면담 약속: ${o.eval}${move ? `\n새 시즌 첫날 ${tName(st, tid)} 소속이 된다. 이전 기록은 ${tName(st, F.old)}에 남는다.` : ''}` }, true);
    log(st, `FA 계약: ${tName(st, tid)} ${faOfferTxt(o)}`);
    nwPop(st, { ic: '✍️', k: 'FREE AGENT', t: `${tName(st, tid)} FA 계약!`, m: faOfferTxt(o) });
    if (!st.firstFA) st.firstFA = { y, team: tid, txt: faOfferTxt(o) };
    return '';
  }
  function joinTeam(st, tid, why) {
    const lg = st.lg, to = lg.teams.find(t => t.id === tid), old = lg.my;
    lg.my = tid; lg.club = { name: to.name, emblem: '⚾', color: to.color, from: to.name };
    st.team = tid; contractOf(st).team = tid; st.grant = null; st.trial = null; st.mgr = null; st.lastCheck = null; st.moveTo = null;
    putMe(st);
    if (lg.cur.phase === 'reg') rosterCheck(st, true);
    { const s = lg.cur.stats.ME; st.moved = { d: st.date, b: s ? [s.b.PA, s.b.AB, s.b.H, s.b.BB, s.b.H + s.b.D + 2 * s.b.T + 3 * s.b.HR] : [0, 0, 0, 0, 0] }; }   // 20-5 느린 적응 표본
    log(st, `${why}: ${tName(st, old)} → ${to.name}`); pcMove(st, old, tid, why); opMove(st, old, tid);
  }
  // FA 마감 뒤에도 미계약이면 (18-2): 시즌 중 7일마다 테스트 결과
  function faFreeTick(st) {
    const F = st.fa; if (!F || F.done || st.lg.cur.phase !== 'reg') return false;
    for (const T0 of Object.values(F.teams)) if ((T0.st === 'offer' || T0.st === 'rev' || T0.st === 'wait') && T0.offer && T0.offer.due < st.date) { T0.st = 'end'; T0.why = '기한 만료'; }
    if (!F.free) { F.free = true; F.next = st.date; mail(st, { cat: '중요', from: '에이전트', title: '미계약으로 시즌을 맞았다', body: `소속 없이 시즌이 시작됐다. 공식전이 없어 크레딧도 없다.\n7일마다 대체 수요와 테스트 결과를 알려 준다.` }, true); }
    if (st.date < F.next) return true;
    F.next = addDays(st.date, FAM.test);
    const R = rng(st, 'free|' + st.date), ids = Object.keys(F.teams).filter(t => faNeedOf(st, t) >= 0.8);
    if (ids.length && R() < 0.25 + (F.train === 'open' ? 0.15 : 0)) { const t = ids[Math.floor(R() * ids.length)]; F.teams[t].contact = true; faOffer(st, t, true); mail(st, { cat: '중요', from: '에이전트', title: `💼 ${tName(st, t)} 1년 계약 제안`, body: `대체 수요가 생겼다. ${faOfferTxt(F.teams[t].offer)}, ${mdTxt(F.teams[t].offer.due)}까지.`, act: 'l-fa' }, true); return 'stop'; }
    mail(st, { cat: '중요', from: '에이전트', title: `미계약 ${dayDiff(F.end, st.date)}일 — 이번 주도 제안 없음`, body: `수요가 있는 구단 ${ids.length}곳. 다음 검토 ${mdTxt(F.next)}.`, need: { kind: 'faFree', opts: [['train', '개인 훈련'], ['open', '공개 테스트'], ['next', '다음 검토일까지 진행']] } }, true);
    return 'stop';
  }

  // ---------- S15 FA 시장 화면 ----------
  function faCard(st) {
    const F = st.fa; if (!F || F.done || st.phase !== 'pro') return '';
    const live = Object.values(F.teams).filter(T0 => T0.st === 'offer' || T0.st === 'rev' || T0.st === 'wait').length;
    return `<div class="panel l-needc"><h3>💼 FA 시장 ${F.phase === 'pre' ? `(개장 ${mdTxt(F.open)})` : F.phase === 'formal' ? `${F.day}일 차 · 정식 협상 ${mdTxt(F.end)}까지` : '단기 시장'}</h3><div class="small">유효 제안 ${live}건</div><button class="btn go block" data-act="l-fa">제안 비교</button></div>`;
  }
  function viewFA(st) {
    const F = st.fa; if (!F) return `<div class="l-wrap"><div class="panel">FA 시장이 열려 있지 않다.<button class="btn" data-act="l-fa-x">닫기</button></div></div>`;
    if (UI.faSign) return viewFASign(st);
    if (UI.faMk) return viewFAMake(st);
    const pri = agentOf(st).pri, ord = Object.keys(F.teams).filter(t => F.teams[t].contact || F.teams[t].st !== 'scan' || faNeedOf(st, t) > 0);
    ord.sort((a, b) => { const A = F.teams[a], B0 = F.teams[b], da = A.offer && A.st !== 'end' ? A.offer.due : '9', db = B0.offer && B0.st !== 'end' ? B0.offer.due : '9'; return da < db ? -1 : da > db ? 1 : (A.st === 'end') - (B0.st === 'end'); });
    const riv = t => { const lg = st.lg, slot = slotOf(st.me.pos), T1 = lg.teams.find(x => x.id === t); const L = T1.roster.map(id => lg.players[id]).filter(p => p && (slot === 'SP' || slot === 'RP' ? p.pos === slot : p.pos === slot)).sort((a, b) => M.dispOvr(b.r, b.pos) - M.dispOvr(a.r, a.pos)); return L[0] ? `${L[0].name} ${M.dispOvr(L[0].r, L[0].pos)}` : '-'; };
    const btn = (t, act, txt, v, go) => `<button class="btn small${go ? ' go' : ''}" data-act="l-fa-do" data-id="${t}" data-v="${act}${v ? '|' + v : ''}">${txt}</button>`;
    const row = t => {
      const T0 = F.teams[t], o = T0.offer, s = T0.st;
      const mk = o && !o.short && (T0.fmN || 0) < FMK.round ? btn(t, 'make', '직접 짜기') : '';
      const btns = s === 'scan' ? (T0.contact ? '<span class="tiny muted">접촉 중 — 구단 검토 대기</span>' : btn(t, 'push', '접촉 추진') + btn(t, 'first', '다른 팀 우선'))
        : s === 'int' ? btn(t, 'ask', '역할 문의') + '<span class="tiny muted"> 기다리기</span>'
        : s === 'offer' ? btn(t, 'sign', '수락', '', true) + mk + btn(t, 'counter', '금액 +10%', 'pay') + btn(t, 'counter', '기간 +1년', 'yrs') + btn(t, 'counter', '역할', 'role') + btn(t, 'counter', '성과형', 'perf') + btn(t, 'hold', '보류') + btn(t, 'no', '거절')
        : s === 'wait' ? btn(t, 'sign', '원안 수락', '', true) + btn(t, 'ext', '기한 연장 요청')
        : s === 'rev' ? btn(t, 'sign', '수락', '', true) + mk + btn(t, 'no', '거절')
        : `<span class="tiny muted">${esc(T0.why || '종료')}</span>`;
      const prv = T0.hist.length > 1 ? `<div class="tiny muted">이전: ${T0.hist.slice(0, -1).map(h => `${h.why} ${faOfferTxt(h)}`).join(' → ')}</div>` : '';
      return `<div class="l-fa-row${t === F.old ? ' me' : ''}"><div class="row"><b>${esc(tName(st, t))}</b><span class="tiny muted"> 전년 ${prevRank(st, t)}위${t === F.old ? ' · 원소속' : ''}</span><span class="spacer"></span><span class="l-fa-st s-${s}">${FA_ST[s]}</span></div>
        ${o && s !== 'scan' && s !== 'int' ? `<div class="small"><b>${faOfferTxt(o)}</b> · 연도별 ${Array.from({ length: o.yrs }, () => wonTxt(o.ct ? o.ct.sal : o.aav)).join(' / ')}${o.ct && o.ct.bon ? ` + 계약금 ${wonTxt(o.ct.bon)}` : ''}</div><div class="tiny">역할: ${esc(o.role)} · 평가: ${esc(o.eval)} · 기한 ${mdTxt(o.due)}${T0.pend ? ` · 다음 회신 ${mdTxt(T0.pend.at)}` : ''}</div>` : ''}
        <div class="tiny">${pri.map(k => `<span class="${'pri'}">${PRI[k]}</span>`).join(' ')} · 경쟁자 ${esc(riv(t))}</div>
        <div class="tiny muted">💬 ${esc(faOpinion(st, t))}</div>${prv}<div class="row" style="gap:4px;flex-wrap:wrap;margin-top:4px">${btns}</div></div>`;
    };
    return `<div class="l-wrap"><div class="l-top"><button class="l-back" data-act="l-fa-x">‹ 홈</button><b class="l-brand">FA 시장</b><span class="spacer"></span></div>
      <div class="panel small">${F.y} FA · ${F.phase === 'pre' ? `개장 ${mdTxt(F.open)}` : F.phase === 'formal' ? `${F.day}일 차 · 정식 협상 ${mdTxt(F.end)}까지` : '단기 시장 (1년 계약 위주)'} · 기준연봉 ${wonTxt(F.base)} · 우선순위 ${pri.map(k => PRI[k]).join(' > ')}<div class="tiny muted">정식 제안은 기한까지 보장된다. 역제안을 보내도 기존 제안과 기한은 남는다. 당일 마감 제안은 그날 답하지 않으면 만료된다.</div></div>
      ${UI.msg ? `<div class="panel x-msg small">${esc(UI.msg)}</div>` : ''}${(UI.msg = '', '')}
      <div class="panel">${ord.map(row).join('') || '<div class="small muted">아직 관심 구단이 없다</div>'}</div>
      <div class="panel"><h3>시장 소식</h3>${F.news.slice(0, 12).map(x => `<div class="tiny">${esc(x)}</div>`).join('') || '<div class="tiny muted">-</div>'}</div></div>`;
  }
  function viewFASign(st) {
    const F = st.fa, t = UI.faSign, T0 = F.teams[t], o = T0 && T0.offer; if (!o) { UI.faSign = null; return viewFA(st); }
    const y = st.lg.cur.phase === 'off' ? F.y + 1 : st.lg.year, fee = AGT[agentOf(st).t].fee, ending = Object.keys(F.teams).filter(x => x !== t && ['offer', 'rev', 'wait'].indexOf(F.teams[x].st) >= 0);
    return `<div class="l-wrap"><div class="l-top"><button class="l-back" data-act="l-fa-sx">‹ 비교로</button><b class="l-brand">최종 서명</b></div>
      <div class="panel"><h3>${esc(tName(st, t))} · ${faOfferTxt(o)}</h3>${Array.from({ length: o.yrs }, (_, i) => { const sv = o.ct ? o.ct.sal : o.aav; return `<div class="l-ctr small"><span>${y + i}</span><span>${wonTxt(sv)}</span><span>−${wonTxt(Math.round(sv * fee / 100))}</span></div>`; }).join('')}
      ${ctTable(st, o, y)}${o.opt && !o.ct ? `<div class="small">옵션: 첫 정규시즌 ${o.opt.n}${o.opt.u} 달성 시 ${wonTxt(o.opt.amt)} (포스트시즌 제외)</div>` : ''}<div class="small">캠프 역할: ${esc(o.role)}</div><div class="small">면담 약속: ${esc(o.eval)}</div>
      <div class="small" style="margin-top:6px">${ending.length ? `종료되는 다른 제안: ${ending.map(x => tName(st, x)).join(', ')}` : '종료되는 다른 제안 없음'}</div>
      <div class="tiny muted">제안 버전 v${o.ver} · 유효 ${mdTxt(o.due)}까지 — 확정 때 다시 검사한다</div>
      <button class="btn go block" data-act="l-fa-ok" data-id="${t}" style="margin-top:8px">서명 확정</button></div></div>`;
  }

  // ---------- 18-1 계약 이행: 옵션 · 면담 약속 · 약속 보직 점검 ----------
  function contractTick(st) {
    const C = contractOf(st), lg = st.lg; if (!C || lg.cur.phase !== 'reg') return;
    if (C.promiseOn && !C.promise && lg.cur.day === 0) C.promise = addDays(st.date, 30);
    if (C.promise && st.date >= C.promise) {
      C.promise = null; C.promiseOn = false;
      const L = (st.st10 || []), n = L.filter(Boolean).length; promContract(st, C, n, L.length);
      if (/주전/.test(C.role || '') && L.length >= 5 && n < 5) { mgConf(st, st.lg.my, 12, '기용 약속 누락'); psyAdd(st, 'sat', -8, 'promise', '약속한 보직 기용이 지켜지지 않았다'); }   // 19-4
      if (/주전/.test(C.role || '') && L.length >= 5 && n < 5) mail(st, { cat: '중요', from: '에이전트', title: '약속한 보직 점검', body: `캠프에서는 ${C.role}로 시작했는데 최근 ${L.length}경기 선발이 ${n}번뿐이야. 이번 주에 감독님과 얘기해 볼까?`, need: { kind: 'prom', opts: [['vs', '상대별 선발 요청'], ['test', '두 경기 테스트'], ['keep', '현재 보직 유지']] } }, true);
      else mail(st, { cat: '구단', from: mgrTitle(st), title: '개막 한 달 면담', body: `약속대로 한 달 출전을 점검했다. 최근 ${L.length}경기 선발 ${n}번.` }, true);
    }
  }
  function optSettle(st) {
    const C = contractOf(st), y = st.lg.year; if (!C || !C.opt || C.opt.y !== y) return;
    const s = st.lg.cur.stats.ME, o = C.opt, v = !s ? 0 : o.k === 'PA' ? s.b.PA : o.k === 'IP' ? Math.floor(s.p.outs / 3) : s.p.G;
    const want = v >= o.n ? o.amt : 0, diff = want - (o.paid || 0); if (o.paid != null && !diff) return;   // 기록 정정 뒤 다시 열면 차액만 한 번 (T08)
    o.paid = want; o.got = v;
    if (diff > 0) { const net = Math.round(diff * (1 - C.fee / 100)); st.money = (st.money || 0) + net; st.earned = (st.earned || 0) + net; }
    mail(st, { cat: '구단', from: '운영팀', title: o.paid ? `💰 옵션 달성 ${wonTxt(o.paid)}` : '옵션 미달', body: `${o.n}${o.u} 기준 · 실제 ${v}${o.u}${o.paid ? '' : ` (남은 ${o.n - v})`}` }, true);
  }

  // ---------- 18-3 커리어 후반 ----------
  const MILE = [['H', 2000, '안타', 'b'], ['HR', 500, '홈런', 'b'], ['W', 200, '승', 'p'], ['SV', 300, '세이브', 'p'], ['K', 2000, '탈삼진', 'p']];
  function lateCareer(st) {   // 시즌 결산 때
    const me = st.me, T0 = careerTot(st), pit = isP(me.pos);
    for (const [k, n, u, s] of MILE) { const v = T0[s][k] || 0; if (v >= n * 0.95 && v < n && !(st.mile || {})[k]) { st.mile = Object.assign(st.mile || {}, { [k]: 1 }); const last = st.hist[st.hist.length - 1], pace = last && last.k ? last.k[s][k] || 0 : 0; mail(st, { cat: '기록', from: '기록위원회', title: `📈 통산 ${n}${u}까지 ${n - v}`, body: `지금 ${v}${u}. 올해 ${pace}${u} 속도면 ${pace ? Math.ceil((n - v) / pace) + '시즌' : '-'} 남았다.\n출전 기회가 기록 추격의 열쇠다.` }, true); } }
    const L2 = st.hist.filter(h => h.lv === '1군' || h.lv === '퓨처스').slice(-2), low = h => !h.k || (pit ? h.k.p.G < 10 : h.k.b.G < 20);
    if (L2.length === 2 && L2.every(low) && st.proYear >= 4) {
      const left = contractOf(st).yrs.some(x => x[0] > st.lg.year);
      mail(st, { cat: '중요', from: `${tName(st, st.lg.my)} 단장`, title: '은퇴 권유', body: `두 시즌 연속 1군 ${pit ? '10등판' : '20경기'} 미만이다.${left ? ' 계약이 남아 있어 거절하고 계약 기간을 채울 수 있다.' : ' 다음 보장 계약은 아직 없다.'}`, need: { kind: 'retire2', opts: (left ? [['stay', '거절하고 계약 기간 채우기']] : [['again', '재도전']]).concat([['talk', '에이전트와 상담'], ['retire', '은퇴 선언']]) } }, true);
    }
    if (st.proYear >= 8 && !st.mentor && rng(st, 'mentor|' + st.lg.year)() < 0.35) { const lg = st.lg, kid = myTeam(st).roster.map(id => lg.players[id]).filter(p => p && (p.age || 30) <= 21 && grpOf(p.pos) === grpOf(me.pos))[0]; if (kid) mail(st, { cat: '구단', from: kid.name, title: `🤝 ${kid.name}이(가) 도움을 청했다`, body: `${POS_KO[kid.pos] || kid.pos} 신인 ${kid.name}: "선배님, 겨울에 같이 훈련해 주실 수 있나요?"`, need: { kind: 'mentor', opts: [['yes', '받아 준다 (훈련 3회)'], ['no', '사양한다']] }, kid: kid.id } , true); }
  }
  function roleShift(st) {   // 매주: 35세 전후 역할 전환 (최근 10경기 선발 3회 이하, 경쟁 후배 기용점수 +5)
    const me = st.me; if (me.age < 32 || st.lvl !== 'kbo' || st.shiftY === st.lg.year) return;
    const L = st.st10 || []; if (L.length < 10 || L.filter(Boolean).length > 3) return;
    const c = compare(st, slotOf(me.pos)); if (!c.riv || -c.diff < 5) return;
    st.shiftY = st.lg.year;
    mail(st, { cat: '감독', from: mgrTitle(st), title: '역할 전환을 생각해 볼 때', body: `최근 10경기 선발 ${L.filter(Boolean).length}번. ${jo(c.riv.name, '이', '가')} ${c.diff <= -10 ? '크게 ' : ''}앞서 있다.\n${isP(me.pos) ? '불펜 전환' : '대타·지명타자나 1루'} 시험을 받아 볼까?`, need: { kind: 'shift', opts: isP(me.pos) ? [['role', '보직 전환 시험'], ['keep', '지금 보직 유지']] : [['1B', '1루 전환 시험'], ['DH', '대타·지명타자 준비'], ['keep', '지금 보직 유지']] } }, true);
  }

  // ---------- 18-4 · 18-5 은퇴 결산 · 커리어 점수 · 명예의 전당 · 영구결번 ----------
  const HOF = { need: 4, war: 62, mvp: 2, titles: 4, titlesWar: 40, peakOVR: 91, peakWar: 45, seasonWar: 9, gg: 6, title: 6, smvp: 2, intlGold: 2, twoWay: 3, hits: 2500, hr: 420, sb: 400, ops: [5000, 0.9], wins: 190, saves: 350, ks: 2600, era: [4500, 3.0], poy: 2, rpTitle: 3, rpSeason: [20, 10] };   // rpTitle·rpSeason: 인생모드 구원투수 기준 [기본값 M9]   // 기존 골글 BAL.hof (메이저리그 항목 제외 20개 중 4개)
  const RETNUM = { seasons: 10, war: 30, aw: 3 };   // 18-5 영구결번: 한 구단 10시즌 · 팀 통산 WAR 상위 3명(구단 역대 기록이 없어 WAR 30으로 대신 [기본값]) · 그 팀에서 주요 개인상 3회
  function careerTot(st) {
    const b = T.emptyStat().b, p = T.emptyStat().p, pro = st.hist.filter(h => h.k);
    for (const h of pro) { for (const k in h.k.b) b[k] = (b[k] || 0) + (h.k.b[k] || 0); for (const k in h.k.p) p[k] = (p[k] || 0) + (h.k.p[k] || 0); }
    return { b, p };
  }
  function careerSum(st) {
    const tot = careerTot(st), aw = { MVP: 0, GG: 0, POY: 0, ROY: 0, TITLE: 0, KS: 0, KSMVP: 0 }, byTeam = {};
    let war = 0, bestWar = 0;
    for (const h of st.hist) {
      if (!h.k && !h.f) continue;
      const w = ((h.rb && h.rb.war) || 0) + ((h.rp && h.rp.war) || 0); war += w; if (w > bestWar) bestWar = w;
      const T1 = byTeam[h.team] || (byTeam[h.team] = { n: 0, war: 0, aw: 0 }); if (h.lv === '1군' || h.lv === '퓨처스') { T1.n++; T1.war += w; }
      for (const a of h.aw || []) { const s = String(a); if (s === 'MVP') aw.MVP++; else if (s === '골든글러브') aw.GG++; else if (s === '올해의 투수상') aw.POY++; else if (/신인/.test(s)) aw.ROY++; else if (/시리즈 MVP/.test(s)) aw.KSMVP++; else if (!/대표|월드컵|아시안|프리미어|WBC|APBC|올스타|U-/.test(s)) aw.TITLE++; if (/MVP|골든글러브|투수상|왕$|1위/.test(s)) T1.aw++; }
    }
    aw.KS = st.log.filter(x => /한국시리즈 우승/.test(x.txt)).length;
    const svT = st.hist.reduce((a, h) => a + (h.aw || []).filter(x => String(x) === '세이브왕').length, 0), sv20 = st.hist.filter(h => h.k && (h.k.p.SV || 0) >= HOF.rpSeason[0]).length;   // 구원투수 기준
    const nat = (st.natl && st.natl.rec) || [], gold = nat.filter(r => r.place === 1 || r.place === '1').length;
    const agGold = nat.filter(r => (r.place === 1 || r.place === '1') && /아시안게임/.test(r.n)).length, bigWin = nat.filter(r => (r.place === 1 || r.place === '1') && /WBC|프리미어/.test(r.n)).length;
    const pit = isP(st.me.pos), warPts = war * (pit ? 1.25 : 1) / 0.73 * 10;
    const ach = aw.MVP * 100 + aw.KS * 40 + aw.KSMVP * 30 + aw.GG * 30 + aw.POY * 35 + aw.TITLE * 20 + aw.ROY * 20 + agGold * 45 + bigWin * 120;
    const score = Math.max(0, Math.round(warPts + ach * 0.48));
    const b = tot.b, p = tot.p, ops = b.PA ? ((b.H + b.BB) / b.PA) + ((b.H - b.D - b.T - b.HR) + 2 * b.D + 3 * b.T + 4 * b.HR) / Math.max(1, b.AB) : 0, era = p.outs ? p.ER * 27 / p.outs : 0;
    const peak = st.me.peakOvr || ovrD(st.me);
    const G = [
      [`통산 WAR ${HOF.war}`, war.toFixed(1), war >= HOF.war], [`MVP ${HOF.mvp}회`, aw.MVP + '회', aw.MVP >= HOF.mvp], [`우승 ${HOF.titles}회 + WAR ${HOF.titlesWar}`, `${aw.KS}회 · ${war.toFixed(1)}`, aw.KS >= HOF.titles && war >= HOF.titlesWar],
      [`최고 OVR ${HOF.peakOVR} + WAR ${HOF.peakWar}`, `OVR ${peak}`, peak >= HOF.peakOVR && war >= HOF.peakWar], [`시즌 WAR ${HOF.seasonWar}`, bestWar.toFixed(1), bestWar >= HOF.seasonWar], [`골든글러브 ${HOF.gg}회`, aw.GG + '회', aw.GG >= HOF.gg],
      [`개인 타이틀 ${HOF.title}회`, aw.TITLE + '회', aw.TITLE >= HOF.title], [`시리즈 MVP ${HOF.smvp}회`, aw.KSMVP + '회', aw.KSMVP >= HOF.smvp], [`국제대회 금메달·우승 ${HOF.intlGold}회`, gold + '회', gold >= HOF.intlGold],
      [`이도류 시즌 ${HOF.twoWay}회`, '0회', false],
      [`통산 ${HOF.hits}안타`, (b.H || 0) + '안타', (b.H || 0) >= HOF.hits], [`통산 ${HOF.hr}홈런`, (b.HR || 0) + '홈런', (b.HR || 0) >= HOF.hr], [`통산 ${HOF.sb}도루`, (b.SB || 0) + '도루', (b.SB || 0) >= HOF.sb],
      [`통산 OPS .900 (5,000타석)`, b.PA ? `${ops.toFixed(3).replace(/^0/, '')} · ${b.PA}타석` : '---', b.PA >= HOF.ops[0] && ops >= HOF.ops[1]],
      [`통산 ${HOF.wins}승`, (p.W || 0) + '승', (p.W || 0) >= HOF.wins], [`통산 ${HOF.saves}세이브`, (p.SV || 0) + '세이브', (p.SV || 0) >= HOF.saves], [`통산 ${HOF.ks}탈삼진`, (p.K || 0) + '탈삼진', (p.K || 0) >= HOF.ks],
      [`통산 ERA 3.00 (1,500이닝)`, p.outs ? `${era.toFixed(2)} · ${Math.floor(p.outs / 3)}이닝` : '---', p.outs >= HOF.era[0] && era <= HOF.era[1]], [`올해의 투수상 ${HOF.poy}회`, aw.POY + '회', aw.POY >= HOF.poy],
      // 인생모드 구원투수 기준 2개 (M9 경로 검증 뒤 추가, 인생모드 전용) [기본값 M9]: 551세이브·세이브왕 8회 마무리가 20개 중 2개뿐이었다
      [`세이브왕 ${HOF.rpTitle}회`, svT + '회', svT >= HOF.rpTitle], [`${HOF.rpSeason[0]}세이브 시즌 ${HOF.rpSeason[1]}회`, sv20 + '회', sv20 >= HOF.rpSeason[1]],
    ];
    const hof = G.filter(g => g[2]).length >= HOF.need;
    const rn = Object.entries(byTeam).find(([, x]) => x.n >= RETNUM.seasons && x.war >= RETNUM.war && x.aw >= RETNUM.aw);
    const main = Object.entries(byTeam).sort((a, c) => c[1].n - a[1].n)[0];
    return { tot, aw, war: Math.round(war * 10) / 10, bestWar, score, G, hof, rn: rn ? rn[0] : null, main: main ? main[0] : '', teams: Object.keys(byTeam).filter(t => byTeam[t].n), gold, ops, era };
  }
  function careerLineL(st, C) {
    const P = POS_KO[st.me.pos] || '선수', undrafted = !st.draft || st.draft.dev || !st.draft.round;
    if (C.hof && C.aw.MVP >= 3) return `MVP ${C.aw.MVP}회, 한 시대를 지배한 명예의 전당 ${P}`;
    if (C.hof && undrafted) return '지명받지 못한 소년에서 명예의 전당까지 — 야구 역사에 남을 역전극';
    if (C.hof && C.teams.length <= 1) return `한 팀의 유니폼만 입고 명예의 전당에 오른 영원한 프랜차이즈 ${P}`;
    if (C.hof) return `기록과 기억 모두에 이름을 새긴 명예의 전당 ${P}`;
    if (C.aw.KS >= 4) return `우승 반지 ${C.aw.KS}개, 큰 경기에 강했던 우승 청부사`;
    if (undrafted && C.war >= 15) return `미지명의 설움을 실력으로 갚은 노력파 ${P}`;
    if (C.aw.MVP) return `MVP의 영광을 안은 시대의 ${P}`;
    if (C.aw.POY) return '리그 최고의 투수로 우뚝 섰던 에이스';
    if (C.war >= 40) return `꾸준함으로 리그를 지탱한 정상급 ${P}`;
    if (C.war >= 20) return `팀의 중심을 오래 지킨 믿음직한 ${P}`;
    if (st.debut) return '1군 무대를 밟아 본 것만으로도 빛났던 야구 인생';
    return '프로의 꿈을 끝까지 쫓았던 야구 소년';
  }
  // 칭호 (18-4 v1 변경): 겉모습 보상만
  function lifeTitles(st, C) {
    const T1 = [];
    if (C.hof) T1.push('명예의 전당'); if (C.teams.length === 1 && st.lg) T1.push('원클럽맨'); if (C.rn) T1.push('영구결번'); if (C.aw.MVP >= 3) T1.push('MVP 3회');
    if (C.aw.ROY && !st.colName) T1.push('고졸 신인왕'); if ((st.hist.filter(h => h.lv === '1군' || h.lv === '퓨처스').length) >= 20) T1.push('20년 현역');
    const firstStart = st.hist.find(h => h.k && h.k.b.PA >= 300 || (h.k && h.k.p.outs >= 300)); if (firstStart && firstStart.age >= 25) T1.push('늦깎이');
    return T1;
  }
  // ================================================================
  // M5 (25장 · 27장): 세이브 계약 · 이관 · 자동 백업 · 내보내기/불러오기 · 명령 중복 방지 · 수치 검산 · 경로 검증
  // ================================================================
  const SAVE = { v: 5, cfg: 'v3-2026.12', auto: 'gg_life_auto', rev: 'gg_life_rev' };   // 저장 버전 · 생성 당시 규칙 버전 (25-5)
  function migSteps(st) {   // 25-4: 이전 세이브에 없던 레코드를 채운다. 알 수 없는 과거 지급은 재지급하지 않는다
    if (!st.lid) st.lid = (st.seed || 0) + '-' + (st.created0 || st.date);
    if (st.phase === 'pro' && st.lg) { contractOf(st); st.reg = st.reg || { days: 0, used: 0, n: 0 }; }
    st.injH = st.injH || []; st.cmds = st.cmds || [];
    if (st.phase === 'pro' && st.lg && !st.mg) mgInit(st); if (st.fan == null) st.fan = REL.fan0;
    if (st.earned == null) st.earned = st.money || 0;
    kboFix(st); realFix(st);
    if (!st.m180) { st.m180 = st.date || 1; for (const m of st.mail || []) if (m.rep && !m.repd) m.old = 1; }
    if (st.phase !== 'retired') { brkSet(st.lg); brkSet(st.plg); if (st.lg) frInit(st, st.lg); else if (st.plg) frInit(st, st.plg); }   // 182차 퓨처스 선수단
    if (!st.m180b) {   // 180차: 이미 들어와 있는 드래프트 선수의 과한 능력치 정리 · 신인왕 자격
      st.m180b = 1; const L9 = st.lg || st.plg;
      for (const w of st.watch || []) { const p = L9 && w.pid && L9.players[w.pid]; if (p && p.r) { if (w.draft && !p.rookie) p.rookie = w.draft.y + 1; if (p.age <= 24) rkCap(p); } }
      if (L9) for (const t of L9.teams) t.roster.forEach((id, i) => { if (id === 'ME' || L9.players[id]) return; const o = L9.teams.map(x => L9.players[x.roster[i]]).find(Boolean); L9.players[id] = Object.assign(T.genPlayer(rng(st, 'fix|' + id), id, o ? o.pos : 'RF', 50, {}), { age: 25 }); });   // 번호가 겹쳐 사라진 선수 자리 메우기
      if (st.lg && st.phase === 'pro') { const lg = st.lg; lg.rkMe = lg.year - (st.proYear || 1) + 1; lg.rkUsed = {}; for (const id in lg.players) if (lg.players[id].rookie && lg.players[id].rookie < lg.year) lg.rkUsed[id] = 1; const c = rkUse(st); if (c[0] > 60 || c[1] > 90) lg.rkUsed.ME = 1; }
    }   // 180차: 답장이 필수가 되기 전에 받은 옛 답장은 진행을 막지 않는다
  }
  function migrateAll(st) {
    if ((st.sv || 0) >= SAVE.v) { migrate(st); migSteps(st); return st; }
    const c = JSON.parse(JSON.stringify(st));   // 복제본에서 버전을 올린다
    try { migrate(c); migSteps(c); c.mig = { from: st.sv || 0, to: SAVE.v, date: c.date }; c.sv = SAVE.v; c.cfg = c.cfg || SAVE.cfg; return c; }
    catch (e) { UI.msg = `이전 저장을 새 버전으로 바꾸지 못했다 — 원본 그대로 연다 (${e.message})`; try { migrate(st); } catch (e2) { } return st; }
  }
  function revOf() { const r = (localStorage.getItem(SAVE.rev) || '').split('|'); return { lid: r[0], rev: +(r[1] || 0) }; }
  function setRev(st) { try { localStorage.setItem(SAVE.rev, st.lid + '|' + (st.rev || 0)); } catch (e) { } }
  function trimSave(st) {   // 25-6: 오래된 소식·기사·지난 시즌 경기 이벤트부터 줄인다
    st.mail = st.mail.filter((m, i) => i < 150 || isNeed(m));
    if (st.ph) { const lg = proLg(st), on = new Set(); if (lg) for (const t of lg.teams) for (const id of t.roster.concat(t.fr || [])) on.add(id); for (const id in st.ph) if (!on.has(id)) delete st.ph[id]; else if (st.ph[id].length > 8) st.ph[id] = st.ph[id].slice(-8); }
    if (st.recent) for (const r of st.recent.slice(5)) r.box = null;
    if (st.fa && st.fa.news) st.fa.news = st.fa.news.slice(0, 15);
  }
  function saveNow() {
    if (!S0 || UI.noSave) return true;   // 검산·경로 검증 중에는 실제 저장을 건드리지 않는다
    if (!S0.lid) S0.lid = (S0.seed || 0) + '-' + (S0.created0 || S0.date);
    const R = revOf();
    if (R.lid === S0.lid && R.rev > (S0.rev || 0)) {   // 25-3 버전 충돌: 다른 창이 먼저 저장했다 → 최신 상태를 다시 불러온다
      S0 = null; load(); UI.msg = '다른 창에서 진행한 내용이 있어 최신 저장을 다시 불러왔다'; UI.page = null; return false;
    }
    S0.sv = SAVE.v; S0.cfg = S0.cfg || SAVE.cfg; S0.rev = (S0.rev || 0) + 1; S0.savedAt = Date.now();
    let ok = G().store.set(KEY, S0);
    if (!ok) { trimSave(S0); ok = G().store.set(KEY, S0); }
    if (!ok) { G().store.del(SAVE.auto); ok = G().store.set(KEY, S0); }
    if (!ok) { S0.rev--; UI.saveFail = true; UI.msg = '저장 공간이 부족해 저장하지 못했다. 진행을 멈췄다 — 다른 모드의 데이터를 정리한 뒤 다시 진행하면 같은 지점부터 이어진다.'; return false; }
    UI.saveFail = false; setRev(S0);
    const mk = (S0.date || '').slice(0, 7);
    if (S0.autoM !== mk) { S0.autoM = mk; if (!G().store.set(SAVE.auto, S0)) G().store.del(SAVE.auto); }   // 매달 첫 저장 때 자동 백업 한 벌
    return true;
  }
  function loadNow() {
    if (S0 !== null) return S0 || null;
    let s = G().store.get(KEY, null), from = '';
    if (s && !s.me) s = null;
    if (!s && localStorage.getItem(KEY) != null) { s = G().store.get(SAVE.auto, null); from = 'auto'; }   // 깨진 저장 → 자동 백업
    S0 = s ? migrateAll(s) : false;
    if (S0) { if (!S0.lid) S0.lid = (S0.seed || 0) + '-' + (S0.created0 || S0.date); setRev(S0); if (from) UI.msg = `저장이 손상돼 자동 백업(${S0.date})에서 복구했다`; }
    return S0 || null;
  }
  function exportSave(st) {
    const blob = new Blob([JSON.stringify(st)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `골글인생_${st.me.name}_${st.date}.json`; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function importSave(input) {
    const f = input.files && input.files[0]; if (!f) return;
    const rd = new FileReader(); input.value = '';   // 185차: 같은 파일을 다시 골라도 열리게
    rd.onload = () => {
      let s = null; try { s = JSON.parse(rd.result); } catch (e) { }
      if (!s || !s.me || !s.date || !s.phase) { UI.msg = '인생모드 저장 파일이 아니다'; rerender(); return; }
      if (!confirm(`${s.me.name} (${s.date})로 지금 인생을 바꿀까? 지금 인생은 자동 백업에 한 벌 남긴다.`)) return;
      if (S0) G().store.set(SAVE.auto, S0);
      S0 = migrateAll(s); S0.rev = 0; S0.lid = (S0.lid || '') + '~' + Date.now(); saveNow(); UI.msg = `${S0.me.name}의 저장을 불러왔다`; UI.page = null; UI.tab = 'home'; rerender();
    };
    rd.readAsText(f);
  }
  function autoRestore() {
    const s = G().store.get(SAVE.auto, null); if (!s || !s.me) { UI.msg = '자동 백업이 없다'; return; }
    S0 = migrateAll(s); S0.rev = Math.max(S0.rev || 0, revOf().rev); saveNow(); UI.msg = `자동 백업(${S0.date})으로 되돌렸다`;
  }
  function savePanel(st) {
    const a = G().store.get(SAVE.auto, null), kb = Math.round(JSON.stringify(st).length / 1024);
    return `<div class="panel"><h3>💾 저장 · 불러오기</h3>
      <button class="btn go block" data-act="l-exp">⬇ 기기에 파일 저장하기</button>
      <label class="btn block" style="margin-top:8px;text-align:center">⬆ 기기에서 파일 불러오기<input type="file" accept=".json,application/json" style="display:none" onchange="Life._imp(this)"></label>
      <div class="small muted" style="margin-top:8px">지금 인생이 파일로 다운로드된다. 파일은 몇 개든 받아 둘 수 있고, 하나를 골라 불러오면 그 시점부터 이어서 한다. 불러오면 지금 인생이 그 파일로 바뀌니 먼저 저장해 두자.</div></div>
    <div class="panel small"><h3>저장 정보</h3><div class="tiny muted">저장 버전 v${st.sv || SAVE.v} · ${kb}KB · 저장 ${st.rev || 0}회${st.mig ? ` · v${st.mig.from}→v${st.mig.to} 이관 ${st.mig.date}` : ''}</div>
      <div class="tiny muted">자동 백업: ${a && a.me ? `${esc(a.me.name)} ${a.date}` : '없음'} (매달 첫 저장 때 한 벌)</div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">${a && a.me ? '<button class="btn small ghost" data-act="l-autorest">자동 백업으로 되돌리기</button>' : ''}${G().App.dev ? '<button class="btn small ghost" data-act="l-test">🧪 검산 실행</button>' : ''}</div>
      ${UI.testRes ? `<div style="margin-top:8px">${UI.testRes.map(r => `<div class="l-tres"><b>${r[1] ? '✅' : '❌'} ${esc(r[0])}</b><div class="tiny muted">${esc(String(r[2]))}</div></div>`).join('')}</div>` : ''}</div>${G().App.dev ? balPanel() : ''}`;
  }
  // 25-3 명령 중복 방지: 처리한 명령 ID는 저장된 결과만 돌려준다
  function cmdOnce(st, id, fn) {
    st.cmds = st.cmds || []; const hit = st.cmds.find(c => c[0] === id); if (hit) return hit[1];
    const r = fn(); st.cmds.push([id, r]); if (st.cmds.length > 40) st.cmds.shift(); return r;
  }
  // 7-5 여러 칸 투자: 전체 비용이 잔액을 넘으면 전부 거절하고 가능한 칸 수를 알려 준다
  function invCommit(st, inv, id) {
    return cmdOnce(st, id || 'inv' + Date.now(), () => {
      const me = st.me; let cost = 0, n = 0; const plan = [];
      for (const k in inv) for (let i = 0; i < inv[k]; i++) { const c = buyCostAt(me, k, me.r[k] + plan.filter(x => x === k).length, plan.filter(x => x === k).length); if (c == null) return { ok: false, msg: `${KO[k] || k}는 더 올릴 수 없다` }; cost += c; plan.push(k); }
      cost = r2(cost);
      if (cost > st.credit + 1e-9) {
        let can = 0, c2 = 0; const tmp = {}; for (const k of plan) { const c = buyCostAt(me, k, me.r[k] + (tmp[k] || 0), tmp[k] || 0); if (c2 + c > st.credit + 1e-9) break; c2 += c; tmp[k] = (tmp[k] || 0) + 1; can++; }
        return { ok: false, cost, msg: `필요 ${cost} · 보유 ${r2(st.credit)} — 전체 요청을 거절했다. 지금은 +${can}칸까지 가능하다.` };
      }
      for (const k of plan) { if (buy(st, k)) n++; }
      return { ok: true, n, cost, msg: `${n}칸 올렸다 (−${cost}). 다음 라인업부터 적용된다.` };
    });
  }

  // ---------- 27-2 수치 검산 (T·D) ----------
  const faV = sc => { const W = [0.5, 0.3, 0.2]; let v = 0, w = 0; sc.forEach((s, i) => { v += s * W[i]; w += W[i]; }); return Math.round(v / w * 10) / 10; };
  const faUp = (G0, H, k, ask) => Math.max(0, Math.min(ask - G0, Math.round((H - G0) * k)));
  function testSuite() {
    const out = [], ok = (id, pass, got, want) => out.push([id, !!pass, `${got}${want != null ? ` (기대 ${want})` : ''}`]);
    const keep = { m: B.credMul, h: B.hsCred }; B.credMul = 1; B.hsCred = 1;
    const fresh = () => { const r = {}; for (const k of ['con', 'pow', 'eye', 'spd', 'def', 'arm', 'vel', 'ctl', 'brk', 'sta', 'stf', 'men']) r[k] = 48; const s = newLife({ seed: 777, name: '검산', num: 1, pos: 'SS', bats: 'R', throws: 'R', dir: '밸런스', school: 'mid', schoolName: '충암고', r, avatar: 1 }); s.cum = {}; for (const k in s.me.pot) s.me.pot[k] = 80; s.me.ag.lost = {}; return s; };
    try {
      // T02: 5점 + 고교 야수 예시(4타석·수비 2기회·단타·볼넷·도루) 5.90 − 48→49 비용 5 = 5.90, 같은 명령 재요청에도 49
      let s = fresh(); s.credit = 5; s.me.r.con = 48;
      creditGame(s, 'hs', { b: { PA: 4, AB: 2, H: 1, BB: 1, HBP: 0, D: 0, T: 0, HR: 0, SB: 1, DC: 2 } }, 'SS');
      const c1 = s.credit; invCommit(s, { con: 1 }, 'T02'); invCommit(s, { con: 1 }, 'T02');
      ok('T02 정산 5+5.90−5', Math.abs(c1 - 10.9) < 0.01 && Math.abs(s.credit - 5.9) < 0.01 && s.me.r.con === 49, `획득 후 ${c1} · 잔액 ${s.credit} · 컨택 ${s.me.r.con}`, '10.9 · 5.9 · 49');
      // T03: 고교 구원 3타자 3아웃 1K → 6.04, 토요일 60구 → 월요일, 61구 → 화요일
      s = fresh(); s.credit = 0; creditGame(s, 'hs', { p: { BF: 3, outs: 3, H: 0, BB: 0, HBP: 0, K: 1, ER: 0, GS: 0 } }, 'RP');
      s.hw = { rest: {} }; const row = n => { const r = ['ME', 1]; r[11] = n; return r; };
      hwPitched(s, { p: { A: [row(60)] } }, '2027-05-01'); const n60 = s.hw.rest.ME.next; s.hw.rest = {};
      hwPitched(s, { p: { A: [row(61)] } }, '2027-05-01'); const n61 = s.hw.rest.ME.next;
      ok('T03 구원 크레딧', Math.abs(s.credit - 6.04) < 0.01, s.credit, 6.04);
      ok('T03 투구 휴식', n60 === '2027-05-03' && n61 === '2027-05-04', `60구 ${n60} · 61구 ${n61}`, '05-03(월) · 05-04(화)');
      // T04: 14타석 12타수 5안타 .417 자격, 13타석 미달
      const q = pa => pa >= HW.leagueAw.pa; ok('T04 타격상 자격', q(14) && !q(13) && avg3(5, 12) === '.417', `14타석 ${q(14)} · 13타석 ${q(13)} · ${avg3(5, 12)}`, 'true · false · .417');
      // T05: 70·50·30 → V 56, 기준 40,632만
      ok('T05 시장가', faV([70, 50, 30]) === 56 && faBase(56) === 108413, `V ${faV([70, 50, 30])} · ${faBase(56)}`, '56 · 108413');
      // T06: G 27억, H 32억, k .60, 32억 요청 → 30억 (반복해도 30억)
      const g1 = 270000 + faUp(270000, 320000, 0.6, 320000), g2 = 270000 + faUp(270000, 320000, 0.6, 320000);
      ok('T06 역제안', g1 === 300000 && g2 === 300000, `${wonTxt(g1)} / ${wonTxt(g2)}`, '30억');
      // D05: 고교 수비 1기회 성공, 타석 0 → 0.50
      s = fresh(); s.credit = 0; creditGame(s, 'hs', { b: { PA: 0, AB: 0, H: 0, BB: 0, HBP: 0, D: 0, T: 0, HR: 0, SB: 0, DC: 1 } }, 'SS');
      ok('D05 수비만', Math.abs(s.credit - 0.5) < 0.01 && !s.firstPA, s.credit, 0.5);
      // D06: 49→51 비용 11.25, 잔액 0, 재요청 추가 차감 없음 · 잔액 11이면 전체 거절
      s = fresh(); s.me.r.con = 49; s.credit = 11.25; const d1 = invCommit(s, { con: 2 }, 'D06'); invCommit(s, { con: 2 }, 'D06');
      const s2 = fresh(); s2.me.r.con = 49; s2.credit = 11; const d2 = invCommit(s2, { con: 2 }, 'D06b');
      ok('D06 일괄 투자', d1.cost === 11.25 && s.credit === 0 && s.me.r.con === 51 && !d2.ok && s2.me.r.con === 49 && /\+1칸/.test(d2.msg), `비용 ${d1.cost} · 잔액 ${s.credit} · ${s.me.r.con} / 11점: ${d2.msg}`, '11.25 · 0 · 51 / 거절 +1칸');
    } catch (e) { out.push(['검산 오류', false, e.message]); }
    B.credMul = keep.m; B.hsCred = keep.h;
    return out;
  }
  // FA·계약 검산 (프로 상태가 필요한 T07·T08·D10·TC16·TC17)
  function testFA(st0) {
    const out = [], ok = (id, pass, got, want) => out.push([id, !!pass, `${got}${want != null ? ` (기대 ${want})` : ''}`]);
    const cl = () => JSON.parse(JSON.stringify(st0));
    const live = F => Object.entries(F.teams).filter(([, T0]) => ['offer', 'rev', 'wait'].indexOf(T0.st) >= 0);
    const step = (s, n) => { for (let i = 0; i < n; i++) { stepDay(s, {}); const m = s.mail.find(x => x.need && !x.done); if (m) { s.mail.forEach(x => { if (x.need && !x.done && /^fa/.test(x.need.kind)) x.done = 'wait'; }); } } };
    const prev = S0, ns = UI.noSave; UI.noSave = true;
    try {
      // 정식 제안이 나올 때까지
      let s = cl(); S0 = s; for (let i = 0; i < 40 && !live(s.fa).length; i++) step(s, 1);
      const L = live(s.fa); ok('FA 제안 도착', L.length > 0, `${L.length}건 · ${s.fa.day}일 차`);
      ok('T05 수요 0 구단 제안 없음', L.every(([, T0]) => T0.offer.need > 0), L.map(([t, T0]) => `${t}:${T0.offer.need}`).join(' '));
      const base = JSON.stringify(s);
      // TC16 · T07: 마감까지 답하지 않으면 만료
      let a = JSON.parse(base); S0 = a; const [t1, T1] = live(a.fa)[0]; const due = T1.offer.due;
      while (a.date <= due) step(a, 1);
      ok('TC16 미응답 만료', a.fa.teams[t1].st === 'end' && a.fa.teams[t1].why === '기한 만료', `${t1} ${a.fa.teams[t1].st} ${a.fa.teams[t1].why}`, 'end 기한 만료');
      // T07 연장: 승인 70% — 승인이면 하루, 불승인이면 원기한, 두 번째 요청은 거절
      a = JSON.parse(base); S0 = a; const [t2] = live(a.fa)[0], d0 = a.fa.teams[t2].offer.due; const r1 = faAct(a, t2, 'ext'), d1 = a.fa.teams[t2].offer.due, r2_ = faAct(a, t2, 'ext');
      ok('T07 기한 연장', (/승인/.test(r1) ? d1 === addDays(d0, 1) : d1 === d0) && /한 번/.test(r2_), `${r1} → ${d1} · 재요청: ${r2_}`);
      // T06 실전: 금액 +10% 요청 → 다음 날 회신, 기존 제안은 남는다
      a = JSON.parse(base); S0 = a; const [t3] = live(a.fa)[0], g0 = a.fa.teams[t3].offer.total; faAct(a, t3, 'counter', 'pay'); const keepOk = a.fa.teams[t3].offer.total === g0 && a.fa.teams[t3].st === 'wait'; const dup = faAct(a, t3, 'counter', 'pay');
      step(a, 1); const T3 = a.fa.teams[t3];
      ok('17-4 역제안 회신', keepOk && /다시/.test(dup) && (T3.st === 'rev' || T3.st === 'end') && T3.offer.total >= g0 && T3.offer.total <= Math.round(g0 * 1.1), `${wonTxt(g0)} → ${wonTxt(T3.offer.total)} (${T3.st})`);
      // D10: 같은 날 두 구단 서명 → 먼저 유효한 한 건만
      a = JSON.parse(base); S0 = a; const ids = live(a.fa).map(x => x[0]);
      if (ids.length < 2) { const t = Object.keys(a.fa.teams).find(x => x !== ids[0] && faNeedOf(a, x) > 0); if (t) { a.fa.teams[t].contact = true; faOffer(a, t); ids.push(t); } }
      const e1 = faSignNow(a, ids[0]), e2 = ids[1] ? faSignNow(a, ids[1]) : '(두 번째 구단 없음)';
      ok('D10 동시 서명', !e1 && !!e2 && contractOf(a).team === ids[0] && Object.entries(a.fa.teams).every(([t, T0]) => t === ids[0] || T0.st === 'end'), `1건 ${ids[0]} · 2번째: ${e2}`);
      // T08: 449 → 450 정정, 두 번 열어도 한 번만 지급
      const C = contractOf(a); C.opt = { y: a.lg.year, k: 'PA', n: 450, u: '타석', amt: 10000 }; C.fee = 0; const cur = a.lg.cur.stats.ME || (a.lg.cur.stats.ME = T.emptyStat()); const m0 = a.money;
      cur.b.PA = 449; optSettle(a); cur.b.PA = 450; optSettle(a); optSettle(a);
      ok('T08 옵션 정정', a.money - m0 === 10000 && C.opt.paid === 10000, `지급 ${wonTxt(a.money - m0)}`, '1억 한 번');
      // TC17 · R5: 모든 제안을 거절하고 시즌까지 → 미계약 유지, 7일 단위 검토, 시즌 끝 선택
      a = JSON.parse(base); S0 = a; let guard = 0, freeMails = 0, endMail = null, skip = 0;
      while (guard++ < 4000) {
        for (const [t] of live(a.fa)) faAct(a, t, 'no');
        stepDay(a, {});
        for (const m of a.mail) if (m.need && !m.done) {
          if (m.need.kind === 'faFree') { freeMails++; m.done = 'next'; }
          else if (m.need.kind === 'faEnd') { endMail = m; break; }
          else if (/^fa/.test(m.need.kind)) m.done = 'wait';
          else { m.done = m.need.opts[0][0]; }
        }
        a.awPend && (a.awPend.length = 0);
        if (endMail) break;
        if (a.lg.cur.phase === 'reg' && a.fa && a.fa.done) { skip = 1; break; }
      }
      const games = a.lg.cur.stats && a.lg.cur.stats.ME ? a.lg.cur.stats.ME.b.G + a.lg.cur.stats.ME.p.G : 0;
      ok('TC17 미계약 시즌', !!endMail && freeMails >= 3 && !games, `검토 메일 ${freeMails}통 · 출전 ${games} · 시즌 끝 선택 ${endMail ? endMail.need.opts.map(o => o[1]).join('/') : (skip ? '중간에 계약됨' : '없음')}`);
      if (endMail) { const b2 = JSON.stringify(a); S0 = a; answer(endMail.id, 'retire'); ok('R5 은퇴 선택', a.phase === 'retired', a.phase); const c = JSON.parse(b2); S0 = c; answer(c.mail.find(m => m.id === endMail.id).id, 'next'); ok('R5 현역 연장', c.fa && !c.fa.done && c.fa.phase === 'pre', c.fa ? c.fa.phase : '-'); }
    } catch (e) { out.push(['FA 검산 오류', false, e.message + ' ' + (e.stack || '').split('\n')[1]]); }
    S0 = prev; UI.noSave = ns;
    return out;
  }
  // 27-5 무결성: 중복 등록 · 없는 인물 ID · 계약 중복
  function integrity(st) {
    const lg = st.lg, bad = []; if (!lg) return bad;
    const seen = {};
    for (const t of lg.teams) for (const id of (t.id === lg.my ? Object.keys(lg.cards || {}) : t.roster)) { if (seen[id]) bad.push(`중복 등록 ${id} (${seen[id]}·${t.id})`); seen[id] = t.id; if (t.id !== lg.my && !lg.players[id]) bad.push(`없는 ID ${id} (${t.id})`); }
    const out = (st.svc && st.date >= st.svc.from) || (st.fa && !st.fa.done) || st.inj || lg.cur.phase !== 'reg';
    if (st.phase === 'pro' && !out && !seen.ME) bad.push('내 선수가 우리 팀 명단에 없음');
    if (seen.ME && seen.ME !== lg.my) bad.push(`내 소속 불일치 ${seen.ME}≠${lg.my}`);
    const ys = (st.contract && st.contract.yrs || []).map(x => x[0]); if (new Set(ys).size !== ys.length) bad.push('계약 연도 중복 ' + ys.join(','));
    return bad;
  }
  // ================================================================
  // M6 (19장 감독 AI · 21장 사람·관계·팬·메일 · 26장 국내 리그 사건)
  // ================================================================
  const MG = {
    target: { 도전: 0.58, 경쟁: 0.5, 재건: 0.42 }, grace: 28, review: 80, warn: [50, 65, 80], conf0: 10, trust0: 70,
    hireDay: 5, aiConfP: 0.12, badP: 0.35, badAdd: 4, aiConf: [5, 12], drift: [-3, 2], medPerWeek: 2,   // 대행 5일 뒤 선임(7일 이내) · AI 구단 사건 확률·크기 · 신뢰 변화 [기본값]
    abLo: 40, abHi: 90, tenure: [1, 3],
  };
  const MG_SUR = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황', '안', '송', '류', '홍'];
  const MG_GIV = ['정훈', '상우', '성민', '동원', '민호', '승준', '재석', '태경', '현수', '도윤', '경문', '기태', '광현', '영철', '진욱', '태룡', '수빈', '형준', '대성', '인식'];
  const AXES = [['youth', '육성', '경험'], ['off', '공격', '수비'], ['recent', '최근 폼', '누적 성적'], ['comp', '고정 주전', '공개 경쟁'], ['long', '짧은 등판', '긴 등판']];
  const AB_KO = { eval: '선수 평가', tac: '전술 분석', pit: '투수 운용', dev: '육성 지도', com: '소통' };
  function mgNew(st, key, age) {
    const R = rng(st, 'mgn|' + key), ab = {}, tend = {};
    for (const k in AB_KO) ab[k] = Math.round(MG.abLo + (MG.abHi - MG.abLo) * (R() + R()) / 2);
    for (const [k] of AXES) tend[k] = Math.round((R() * 2 - 1) * 10) / 10;
    const M0 = st.mg, id = 'MG' + (++M0.seq);
    return (M0.list[id] = { id, name: MG_SUR[Math.floor(R() * MG_SUR.length)] + MG_GIV[Math.floor(R() * MG_GIV.length)], age: age || 45 + Math.floor(R() * 16), ab, tend, hist: [], team: null, until: null });
  }
  function teamDir(rank) { return rank <= 3 ? '도전' : rank <= 7 ? '경쟁' : '재건'; }
  function mgInit(st) {
    const lg = st.lg; if (!lg || st.mg) return;
    st.mg = { seq: 0, list: {}, team: {}, free: [] };
    lg.teams.forEach((t, i) => {
      const m = mgNew(st, 'init|' + t.id), R = rng(st, 'mgi|' + t.id);
      m.team = t.id; m.until = lg.year + MG.tenure[0] + Math.floor(R() * (MG.tenure[1] - MG.tenure[0] + 1));
      m.hist.push({ team: t.id, from: ymd(lg.year - Math.floor(R() * 3), 1, 1), to: null });
      st.mg.team[t.id] = { m: m.id, since: ymd(lg.year - 1, 11, 1), dir: teamDir(1 + Math.floor(R() * 10)), conf: MG.conf0, trust: MG.trust0, risk: 0, status: '정상', rev: null, wl: [], streak: 0, last: { w: 0, l: 0 }, lastConf: null, meds: [], acting: false, spec: null, log: [] };
    });
  }
  const mgT = (st, tid) => st.mg && st.mg.team[tid];
  const mgM = (st, tid) => { const d = mgT(st, tid); return d && st.mg.list[d.m]; };
  function tendTxt(m) {
    const big = AXES.filter(([k]) => Math.abs(m.tend[k]) >= 0.5).map(([k, l, r]) => m.tend[k] < 0 ? l : r);
    if (!big.length) return '치우침 없이 실력만 본다';
    const map = { 육성: '신인 실전 평가', 경험: '경험 많은 선수 신뢰', 공격: '공격력 우선', 수비: '수비 안정 우선', '최근 폼': '최근 컨디션 중시', '누적 성적': '누적 성적 중시', '고정 주전': '주전 고정', '공개 경쟁': '공개 경쟁', '짧은 등판': '빠른 투수 교체', '긴 등판': '선발을 길게' };
    { const t = big.map(x => map[x]).join('·'); return jo(t, '을', '를') + ' 우선함'; }
  }
  // 19-2: 선수 특성 (+1 = 오른쪽: 경험·수비·누적·도전자)
  function traitsOf(st, p, isMe, incumbent) {
    const r = p.r, age = p.age || 27, pit = isP(p.pos);
    const vet = isMe ? (st.proYear >= 8 || age >= 31 ? 1 : st.proYear <= 2 ? -1 : 0) : (age >= 31 ? 1 : age <= 23 ? -1 : 0);
    const dv = pit ? 0 : (r.def || 50) - ((r.con || 50) + (r.pow || 50)) / 2, df = dv >= 8 ? 1 : dv <= -8 ? -1 : 0;
    let rc = 0; if (isMe && st.phase === 'pro') { const cur = seasonForm(st.lg.cur.stats.ME, pit), last = (st.hist.filter(h => h.k).slice(-1)[0] || {}).k; if (last) { const lf = seasonForm(last, pit); rc = cur >= lf + 10 ? -1 : lf >= cur + 10 ? 1 : 0; } }
    return [vet, df, rc, incumbent ? -1 : 1];
  }
  function mgAdj(st, tr) {
    if (st.phase !== 'pro') return null;
    const m = mgM(st, st.lg.my); if (!m) return null;
    return Math.max(-4, Math.min(4, AXES.slice(0, 4).reduce((a, [k], i) => a + m.tend[k] * tr[i], 0)));
  }
  function mgNoise(st, slot, who) {
    const m = st.phase === 'pro' && mgM(st, st.lg.my), w = m ? (100 - m.ab.eval) / 20 : 2;   // 관찰 오차 폭 = (100 − 선수 평가) ÷ 20
    return Math.round((((T.hash(st.seed + '|obs|' + st.wk + '|' + slot + '|' + who) % 1000) / 1000) * 2 - 1) * w * 10) / 10;
  }
  // ---------- 매일: 승패 기록 · 특별 심사 · 대행 → 새 감독 ----------
  function mgDay(st) {
    const lg = st.lg; if (!st.mg) mgInit(st);
    for (const s of M.leagueStandings(lg)) {
      const d = mgT(st, s.id); if (!d) continue;
      const dw = s.w - d.last.w, dl = s.l - d.last.l;
      for (let i = 0; i < dw; i++) { d.wl.push('W'); d.streak = d.streak > 0 ? d.streak + 1 : 1; }
      for (let i = 0; i < dl; i++) { d.wl.push('L'); d.streak = d.streak < 0 ? d.streak - 1 : -1; }
      d.wl = d.wl.slice(-20); d.last = { w: s.w, l: s.l };
      if (d.spec && st.date >= d.spec) { d.spec = null; if (d.conf >= 85) mgFire(st, s.id, '불화로 인한 상호 계약 해지'); else d.log.unshift(`${st.date} 특별 심사 종료 — 유지`); }
      if (d.acting && dayDiff(d.since, st.date) >= MG.hireDay) mgHire(st, s.id);
    }
  }
  function mgConf(st, tid, n, why) {
    const d = mgT(st, tid); if (!d) return; d.conf = clamp(d.conf + n, 0, 100); if (n > 0) d.lastConf = st.date; d.log.unshift(`${st.date} 갈등 ${n > 0 ? '+' : ''}${n} ${why}`); d.log = d.log.slice(0, 20);
  }
  // ---------- 매주 월요일: 위험도 (19-3) ----------
  function mgRisk(st, tid) {
    const d = mgT(st, tid), games = d.wl.length, w = d.wl.filter(x => x === 'W').length, l = games - w;
    const pct = games ? w / Math.max(1, w + l) : 0.5, inGrace = dayDiff(d.since, st.date) < MG.grace;
    const perf = games >= 20 && !inGrace ? clamp((MG.target[d.dir] - pct) * 200, 0, 40) : 0;
    const strk = d.streak < 0 ? Math.min(10, -d.streak * 2) : 0, conf = d.conf * 0.35, trust = (100 - d.trust) * 0.15;
    return { total: clamp(perf + strk + conf + trust, 0, 100), perf, strk, conf, trust, pct, games };
  }
  function mgWeek(st) {
    const lg = st.lg; if (!st.mg) mgInit(st); if (lg.cur.phase !== 'reg') return;
    for (const t of lg.teams) {
      const d = mgT(st, t.id), m = mgM(st, t.id), R = rng(st, 'mgw|' + t.id + '|' + st.date), mine = t.id === lg.my;
      if (!d || d.acting) continue;
      const k0 = mgRisk(st, t.id), bad = k0.games >= 20 && k0.pct < MG.target[d.dir] - 0.1;
      if (!bad && (!d.lastConf || dayDiff(d.lastConf, st.date) >= 7) && d.conf > 0) mgConf(st, t.id, -5, '자연 완화');   // 지는 동안은 잘 풀리지 않는다 [기본값]
      if (!mine && R() < MG.aiConfP + (bad ? MG.badP : 0)) mgConf(st, t.id, MG.aiConf[0] + (bad ? MG.badAdd : 0) + Math.floor(R() * (MG.aiConf[1] - MG.aiConf[0] + 1)), ['불펜 과부하', '기용 불만', '공개 비판', '훈련 방식 이견'][Math.floor(R() * 4)]);
      const k = mgRisk(st, t.id);
      if (k.games >= 20) d.trust = clamp(d.trust + (k.pct < MG.target[d.dir] - 0.15 ? MG.drift[0] * 2 : k.pct < MG.target[d.dir] - 0.08 ? MG.drift[0] : k.pct > MG.target[d.dir] ? MG.drift[1] : 0), 0, 100);
      // 중재 회의 (갈등 70 이상, 주 최대 2회): 성공 30% + 소통 × 0.5%p
      if (d.conf >= 70) { d.meds = d.meds.filter(x => dayDiff(x.d, st.date) < 7); for (let i = 0; i < MG.medPerWeek && d.conf >= 70; i++) { const okM = R() < (30 + m.ab.com * 0.5) / 100; d.meds.push({ d: st.date, ok: okM }); mgConf(st, t.id, okM ? -25 : 8, okM ? '중재 회의 성공' : '중재 회의 실패'); if (mine) cand(st, 'team', okM ? 30 : 45, { cat: '구단', from: '주장', title: `선수단 회의 ${okM ? '— 분위기가 풀렸다' : '— 결론 없이 끝났다'}`, body: `감독 ${m.name}이(가) 선수단 회의를 열었다. 갈등 ${Math.round(d.conf)}.` }); }
        if (d.conf >= 90 && d.meds.filter(x => !x.ok).length >= 2 && !d.spec) { d.spec = addDays(st.date, 2); d.rev = null; d.log.unshift(`${st.date} 불화 특별 심사 (48시간 뒤 재검)`); if (mine) mail(st, { cat: '중요', from: '단장실', title: '⚠ 감독 불화 특별 심사', body: `선수 3명 이상이 중재를 요청했고 중재가 두 번 실패했다. 이틀 뒤에도 갈등이 85 이상이면 상호 계약 해지다.` }, true); } }
      const r2 = mgRisk(st, t.id); d.risk = Math.round(r2.total * 10) / 10;
      const prevStatus = d.status;
      d.status = d.risk >= MG.warn[2] ? '이사회 심사' : d.risk >= MG.warn[1] ? '개선 요구' : d.risk >= MG.warn[0] ? '주의' : '정상';
      if (d.spec) continue;   // 특별 심사와 겹치면 특별 심사 하나만
      if (d.risk >= MG.review) {
        if (d.rev && dayDiff(d.rev, st.date) >= 7) { mgFire(st, t.id, '성적 부진'); continue; }
        if (!d.rev) { d.rev = st.date; d.log.unshift(`${st.date} 이사회 심사 시작 (위험도 ${d.risk})`); cand(st, mine ? 'team' : '', mine ? 60 : 30, { cat: mine ? '구단' : '리그', title: `[${tName(st, t.id)}] ${m.name} 감독 경질설`, body: `최근 20경기 ${r2.games ? `${Math.round(r2.pct * 1000) / 1000}` : '-'} · ${d.streak < 0 ? `${-d.streak}연패 · ` : ''}갈등 ${Math.round(d.conf)} · 프런트 신뢰 ${Math.round(d.trust)}. 일주일 뒤 재심.` }); }
      } else if (d.risk < MG.warn[1] && d.rev) { d.rev = null; d.log.unshift(`${st.date} 심사 종료 — 유지`); }
      if (mine && prevStatus !== d.status && d.status === '개선 요구') cand(st, 'team', 35, { cat: '구단', title: `구단이 ${m.name} 감독에게 개선을 요구했다`, body: `구단 목표 승률 ${MG.target[d.dir].toFixed(3).replace(/^0/, '')} (${d.dir}).` });
    }
  }
  function mgFire(st, tid, why) {
    const d = mgT(st, tid), m = mgM(st, tid); if (!d || d.acting) return;
    const h = m.hist[m.hist.length - 1]; if (h) h.to = st.date; m.hist.push({ team: tid, why, d: st.date }); m.team = null; m.until = null; st.mg.free.push(m.id);
    const act = mgNew(st, 'act|' + tid + '|' + st.date); act.acting = true; act.name = act.name; act.ab = { eval: 50, tac: 50, pit: 50, dev: 50, com: 50 }; for (const [k] of AXES) act.tend[k] = 0; act.team = tid;
    Object.assign(d, { m: act.id, acting: true, since: st.date, rev: null, spec: null, risk: 0, status: '대행' });
    d.log.unshift(`${st.date} ${m.name} 감독 경질 — ${why}`);
    const mine = tid === st.lg.my; if (mine) st.lkFire = st.date;   // 32-2 경질 뒤 라커룸
    if (mine) mail(st, { cat: '중요', from: `${tName(st, tid)} 단장`, title: `📢 ${m.name} 감독 ${/해지/.test(why) ? '계약 해지' : '경질'}`, body: `${why}.\n수석코치 ${act.name}이(가) 대행을 맡는다. 진행 중인 시험 기용${st.trial ? ` (${POS_KO[st.trial.pos] || ''} ${st.trial.n || 0}/${st.trial.need || 2})` : ''}과 계약상 평가일은 그대로 이어진다.\n일주일 안에 새 감독을 선임한다.` }, true);
    else cand(st, '', 45, { cat: '리그', title: `[${tName(st, tid)}] ${m.name} 감독 ${/해지/.test(why) ? '계약 해지' : '경질'}`, body: why });
    if (st.relM && st.relM[m.id]) relAdd(st, 'M:' + m.id, m.name, '은사', null);
    log(st, `${tName(st, tid)} ${m.name} 감독 경질`);
  }
  // 19-5 선임: 평가·전술·투수 운용 평균 60% + 구단 방향 적합도 40%
  function mgHire(st, tid, renew) {
    const d = mgT(st, tid), M0 = st.mg, R = rng(st, 'mgh|' + tid + '|' + st.date);
    const pool = M0.free.map(id => M0.list[id]).filter(m => m && !m.team && dayDiff((m.hist[m.hist.length - 1] || {}).d || '2000-01-01', st.date) > 60);
    while (pool.length < 3) pool.push(mgNew(st, 'cand|' + tid + '|' + st.date + '|' + pool.length));
    hscCand(st, tid, pool);
    const fit = m => d.dir === '재건' ? (1 - m.tend.youth) / 2 * 100 : d.dir === '도전' ? (1 + m.tend.youth) / 2 * 100 : 50;
    const sc = m => (m.ab.eval + m.ab.tac + m.ab.pit) / 3 * 0.6 + fit(m) * 0.4 + hscBonus(st, m, tid);
    const best = pool.slice(0, Math.max(3, pool.length)).sort((a, b) => sc(b) - sc(a))[0];
    if (!best) return;
    const old = mgM(st, tid); if (old && old.acting) old.team = null;
    M0.free = M0.free.filter(id => id !== best.id);
    best.team = tid; best.until = st.lg.year + 1 + Math.floor(R() * 2); best.hist.push({ team: tid, from: st.date, to: null });
    Object.assign(d, { m: best.id, acting: false, since: st.date, conf: MG.conf0, trust: MG.trust0, rev: null, spec: null, risk: 0, status: '정상', meds: [], lastConf: null });
    d.log.unshift(`${st.date} ${best.name} 감독 선임${renew ? ' (계약 만료 교체)' : ''}`); hscHired(st, best, tid);
    const mine = tid === st.lg.my, prevTeams = best.hist.slice(0, -1).map(h => tName(st, h.team)).filter((x, i, a) => a.indexOf(x) === i);
    if (mine) {
      const tr = st.trial ? `\n지난번에 약속한 ${POS_KO[st.trial.pos] || ''} 시험 ${st.trial.need || 2}경기 중 ${Math.max(0, (st.trial.need || 2) - (st.trial.n || 0))}경기가 남았어. 그대로 이어진다.` : '';
      mail(st, { cat: '중요', from: '에이전트', title: `🧢 새 감독 ${best.name}`, body: `${best.name} 감독(${kAge(best.age)}세)이 왔어.${prevTeams.length ? ` 예전 팀: ${prevTeams.join(', ')}.` : ''}\n성향: ${tendTxt(best)}.${tr}`, rep: { kind: 'newMgr', opts: [['comp', '경쟁 참가'], ['keep', '현재 역할 유지']] } }, true);
      if (st.relM && st.relM[best.id]) mail(st, { cat: '구단', from: `감독 ${best.name}`, title: '다시 만났구나', body: '예전 팀에서 같이 했던 걸 기억한다. 여기서도 잘 해 보자.' }, true);   // E135 은사 재회
    } else cand(st, '', 35, { cat: '리그', title: `[${tName(st, tid)}] ${best.name} 감독 선임`, body: `성향: ${tendTxt(best)}` });
  }
  // 시즌 끝: 방향 재설정 · 계약 만료 · 다음 시즌 준비
  function mgSeasonEnd(st) {
    const lg = st.lg; if (!st.mg) return;
    const S1 = M.leagueStandings(lg);
    for (const s of S1) {
      const d = mgT(st, s.id), m = mgM(st, s.id); if (!d) continue;
      d.dir = teamDir(s.rank);
      if (d.acting) { mgHire(st, s.id); continue; }
      if (m.until != null && m.until <= lg.year) { if (s.rank <= 5) { m.until = lg.year + 2; d.log.unshift(`${st.date} ${m.name} 재계약 (~${m.until})`); } else { const h = m.hist[m.hist.length - 1]; if (h) h.to = st.date; m.hist.push({ team: s.id, why: '계약 만료', d: st.date }); m.team = null; st.mg.free.push(m.id); mgHire(st, s.id, true); } }
    }
  }
  function mgNewSeason(st) { if (!st.mg) return; for (const t of st.lg.teams) { const d = mgT(st, t.id); if (d) { d.wl = []; d.streak = 0; d.last = { w: 0, l: 0 }; d.rev = null; d.risk = 0; d.status = d.acting ? '대행' : '정상'; } } for (const m of Object.values(st.mg.list)) if (m.team || st.mg.free.indexOf(m.id) >= 0) m.age++; }
  function mgPanel(st) {
    if (st.phase !== 'pro' || !st.mg) return '';
    const lg = st.lg, d = mgT(st, lg.my), m = mgM(st, lg.my), k = mgRisk(st, lg.my);
    const rows = lg.teams.map(t => { const x = mgT(st, t.id), y = mgM(st, t.id); return `<div class="l-tres"><b>${esc(tName(st, t.id))}</b> ${esc(y.name)}${x.acting ? ' (대행)' : ''} <span class="tiny muted">· ${x.dir}${cpPh(st, t.id) ? ' · ' + cpPh(st, t.id) : ''}${ivPressShort(x)}</span></div>`; }).join('');
    return `<div class="panel small"><h3>🧢 감독 ${esc(m.name)}${d.acting ? ' (대행)' : ''}</h3><div class="tiny muted">${kAge(m.age)}세 · 취임 ${d.since}${m.until ? ` · 계약 ~${m.until}` : ''} · 구단 방향 ${d.dir} (목표 승률 ${MG.target[d.dir].toFixed(3).replace(/^0/, '')})</div>
      <div class="small" style="margin-top:4px">${Object.entries(AB_KO).map(([k0, t]) => `${t} ${ivAb(m.ab[k0])}`).join(' · ')}</div>
      <div class="small">성향: ${esc(tendTxt(m))}</div>
      <div class="small" style="margin-top:6px">언론: <b>${ivPress(d)}</b> · 내부: ${ivMood(d)}</div><div class="small">최근 ${k.games}경기 ${k.games ? Math.round(k.pct * 1000) / 1000 : '-'}${d.streak ? ` · ${d.streak > 0 ? d.streak + '연승' : -d.streak + '연패'}` : ''}</div>
      <div class="tiny muted">경질 위험도는 공개되지 않는다 — 보도와 분위기로 짐작한다</div>
      ${d.log.filter(x => !/갈등|신뢰|평가 [+-]|완화/.test(x)).slice(0, 4).map(x => `<div class="tiny">· ${esc(x.replace(/ \(위험도 [\d.]+\)/, ''))}</div>`).join('')}
      <details style="margin-top:6px"><summary class="tiny">리그 감독 현황</summary>${rows}</details></div>`;
  }

  // ================================================================
  // 21장 관계 · 지켜볼 선수 · 수상 당일 메일 · 팬 관심도 · 인터뷰
  // ================================================================
  const REL = { watchMax: 5, grow: 2, fan0: 20, ivP: 0.4, compDays: 14 };   // 프로 합류 전 연차당 성장 +2 · 인터뷰 주 확률 40% [기본값]
  function relAdd(st, id, name, type, ev) {
    const R0 = st.rel || (st.rel = {}), x = R0[id] || (R0[id] = { name, types: [], ev: [], since: st.date, pt: 0 });
    if (x.types.indexOf(type) < 0) x.types.push(type); if (ev) x.ev.push(ev); x.ev = x.ev.slice(-6);
    return x;
  }
  function relHS(st) {   // 고1 입학: 고교 동기 1 · 고교 라이벌 1
    if (st.watch || !st.hw || !st.hs) return;
    const y = st.hs.year, g = grpOf(st.me.pos), me = st.me;
    // M9: 고교 동기는 배터리 짝을 먼저 고른다 (투수 ↔ 포수). 그 밖의 포지션은 같은 포지션군
    const bat = isP(me.pos) ? (p => p.pos === 'C') : me.pos === 'C' ? (p => isP(p.pos)) : null, want = p => bat ? bat(p) : grpOf(p.pos) === g;
    const mine = hwRoster(st, 'HS', y).filter(p => p.grade === 1 && p.id !== 'ME').sort((a, b) => want(b) - want(a) || abilOf(b) - abilOf(a))[0];
    let riv = null; for (const s of st.hw.sch) if (s.id !== 'HS') for (const p of hwRoster(st, s.id, y)) if (p.grade === 1 && grpOf(p.pos) === g && (!riv || abilOf(p) > abilOf(riv))) riv = p;
    st.watch = [];
    if (riv) st.watch.push({ hid: riv.id, name: riv.name, tag: '고교 라이벌', sch: hwSch(st, riv.sch) ? hwSch(st, riv.sch).name : '', pos: riv.pos, st: 'hs', car: {}, lead: {} });
    if (mine) st.watch.push({ hid: mine.id, name: mine.name, tag: '고교 동기', sch: schName(st), pos: mine.pos, st: 'hs', car: {}, lead: {}, bat: !!(bat && bat(mine)) });
    for (const w of st.watch) relAdd(st, w.hid, w.name, w.tag, null);
    if (st.watch.length) mail(st, { cat: '사람', from: '야구부 매니저', title: '👀 지켜볼 선수', body: st.watch.map(w => `· ${w.name} (${w.sch} ${POS_KO[w.pos] || w.pos}) — ${w.tag}${w.bat ? ' · 배터리 짝' : ''}`).join('\n') + '\n\n이들의 주요 순간은 계속 메일로 알려 준다. 내 선수 탭 > 사람들에서 바꾸거나 더할 수 있다 (최대 5명).' }, true);
  }
  function relDraft(st, R0) {   // 지명식: 지켜볼 선수의 결과 · 드래프트 동기
    for (const w of st.watch || []) {
      if (w.st !== 'hs' || !w.hid) continue;
      const p = R0.picks.find(x => x[3] === w.hid);
      if (p) { w.draft = { y: R0.y, r: p[0], no: p[1], tid: p[2] }; { const hp = hwPlayer(st, w.hid); if (hp) w.snap = JSON.parse(JSON.stringify(hsCopy(hp))); } cand(st, 'rival', 35, { cat: '사람', title: `${w.name}, ${p[0]}라운드 ${p[1]}순위 ${tName(st, p[2])} 지명`, body: `${w.tag} ${w.name}(${w.sch})이(가) 프로에 간다.` }); }
      else if (hwPlayer(st, w.hid) && (hwPlayer(st, w.hid).grade || 0) >= 3) { w.st = 'out'; cand(st, 'rival', 20, { cat: '사람', title: `${w.name} 미지명`, body: `${w.name}은(는) 이번 드래프트에서 이름이 불리지 않았다.` }); }
    }
    const mine = R0.picks.find(x => x[3] === 'ME');
    if ((mine || R0.applied) && !(st.watch || []).some(w => w.tag === '드래프트 동기')) {
      const top = R0.picks.find(x => x[3] !== 'ME' && !(st.watch || []).some(w => w.hid === x[3]));
      if (top) { st.watch = st.watch || []; const p = hwPlayer(st, top[3]); st.watch.push({ hid: top[3], name: top[4], tag: '드래프트 동기', sch: top[5], pos: top[6], st: 'hs', draft: { y: R0.y, r: top[0], no: top[1], tid: top[2] }, snap: p ? JSON.parse(JSON.stringify(hsCopy(p))) : null, car: {}, lead: {} }); relAdd(st, top[3], top[4], '드래프트 동기', 'draft@' + R0.y); while (st.watch.length > REL.watchMax) st.watch.shift(); }
    }
  }
  // 180차: 드래프트로 들어온 선수가 첫해부터 리그 최고가 되던 문제 — 나이에 맞는 상한 (19세 68, 해마다 +3, 최고 82) [기본값 M9]
  const rkCapOf = age => Math.min(94, 68 + 3 * Math.max(0, (age || 19) - 19));
  function rkCap(p) { const c = rkCapOf(p.age); if (M.dispOvr(p.r, p.pos) > c) M.lowerTo(p, c); return p; }
  // ---------- 182차 (사용자 요청): 진짜 퓨처스 선수단 — 해마다 이어지고 나이를 먹으며, 1군과 오간다 ----------
  //   t.fr = 구단 퓨처스 명단(id). 선수는 lg.players에 함께 둔다. 자리는 같은 포지션끼리만 맞바꿔 두 명단의 구성이 늘 유지된다. 외국인 선수는 오가지 않는다
  //   드래프트 지명 선수는 다음 해 퓨처스로 들어오고, 은퇴한 1군 자리는 퓨처스에서 채운다. 넘치는 선수는 겨울에 방출. 수치는 모두 [기본값 M9]
  const FR = {
    pos: ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH', 'C', '2B', 'SS', 'CF', '1B', 'SP', 'SP', 'SP', 'SP', 'SP', 'RP', 'RP', 'RP', 'RP', 'RP', 'RP'],
    in: [66, 54], inCol: 3, potW: 8,   // 입단 때 OVR 상한: 1순위 ~ 마지막 순위 · 대졸 +3 · 지켜보는 선수(라이벌·동료)는 상한 없이, 성장 한계 +8
    pot: [64, 9, 6], potLim: [48, 94], star0: 78, ret: [37, 33, 60],   // 성장 한계 OVR: 평균 · 퍼짐 · 지명 순위 보정(1순위 +6 ~ 마지막 −6). 대부분은 1군 주전까지 크지 못한다
    il: 0.009, ilW: [2, 8], up: 2, pUp: 0.35, cool: 10, ops: 0.56, pa: 70, era: 7.5, outs: 60, pDn: 0.3, star: 74, base: 43,
  };
  const frT = (lg, tid) => ((lg.teams.find(t => t.id === tid) || {}).fr) || [];
  function frPot(st, p, bias) { const R = rng(st, 'pot|' + p.id); p.pot = Math.max(Math.round(clamp(FR.pot[0] + (bias || 0) + gauss(R) * FR.pot[1], FR.potLim[0], FR.potLim[1])), M.dispOvr(p.r, p.pos)); return p; }
  function frTop(p) { if (p.pot && p.age <= 27 && M.dispOvr(p.r, p.pos) > p.pot) M.lowerTo(p, p.pot); }
  const inFr = (lg, id) => { for (const t of lg.teams) if (t.fr && t.fr.indexOf(id) >= 0) return t.id; return null; };
  function frNew(st, lg, t, pos, y, age) {   // 육성선수
    const n = lg.frN = (lg.frN || 0) + 1, id = `Q:${t.id}:${n}`, R = rng(st, 'frnew|' + id + '|' + y), p = T.genPlayer(R, id, pos, FR.base + R() * 4 - 2, {}); p.age = age || 19 + Math.floor(R() * 4); p.rookie = y; rkCap(p); lg.players[id] = frPot(st, p); return id;
  }
  function frInit(st, lg) {   // 처음 한 번: 지금 보이던 퓨처스 선수를 그대로 진짜 선수로
    if (!lg || lg.teams.every(t => t.fr)) return;
    const seen = new Set();
    for (const t of lg.teams) {
      if (t.fr) continue;
      const L = JSON.parse(JSON.stringify(M.futRoster(lg, t.id).slice())); for (const p of L) delete p.closer;
      t.fr = L.map(p => { const n = lg.frN = (lg.frN || 0) + 1, id = `Q:${t.id}:${n}`; delete p.fut; p.id = id; p.rookie = lg.year - Math.max(0, (p.age || 20) - 19); rkCap(p); lg.players[id] = frPot(st, p); return id; });
      t.roster.forEach((id, i) => {   // 예전 저장에 한 선수가 두 구단에 있던 오류: 뒤 구단 자리는 퓨처스에서 채운다
        if (id === 'ME' || !seen.has(id)) { seen.add(id); return; }
        const p = lg.players[id], up = p && frBest(lg, t, p.pos); if (!up) return; t.roster[i] = up; t.fr[t.fr.indexOf(up)] = frNew(st, lg, t, p.pos, lg.year); if (lg.cur) frLineup(st, lg, t);
      });
    }
  }
  let frMemo = null;   // 한 주 계산 안에서만 쓰는 임시 값
  const frO = (lg, id) => { if (frMemo && frMemo.has(id)) return frMemo.get(id); const p = lg.players[id], v = p ? M.dispOvr(p.r, p.pos) : 0; if (frMemo) frMemo.set(id, v); return v; };
  const frBest = (lg, t, pos, d) => t.fr.filter(id => { const p = lg.players[id]; return p && p.pos === pos && !p.il && !(d && p.mv && dayDiff(p.mv, d) < FR.cool); }).sort((a, b) => frO(lg, b) - frO(lg, a) || (a < b ? -1 : 1))[0] || null;
  const frGn = (lg, tid) => { const s = lg.cur && lg.cur.fut && lg.cur.fut.stand[tid]; return s ? s.w + s.l + s.t : 0; };
  // 퓨처스에 있던 기간의 경기 수만 센다 (1군에 있거나 다친 기간은 뺀다): fg = 지난 구간 합 · f0 = 이번 구간 시작
  const frG = (p, g) => Math.max(0, (p.fg || 0) + (p.il ? 0 : g - (p.f0 || 0)));
  function frSwap(lg, t, i, up, d) {
    const dn = t.roster[i], g = frGn(lg, t.id), a = lg.players[up], b = lg.players[dn]; t.roster[i] = up; t.fr[t.fr.indexOf(up)] = dn;
    if (d) { a.fg = frG(a, g); delete a.f0; b.f0 = g; a.mv = d; b.mv = d; } return dn;
  }
  function frLineup(st, lg, t) { lg.lineups[t.id] = M.autoLineup(t.roster.map(id => lg.players[id]).filter(Boolean)); if (t.id === lg.my) { if (!lg.shadow) lg.lineups[t.id] = M.autoLineup(M.myPool(lg)); lg.lineup = lg.lineups[t.id]; } }
  // 매주: 부상 복귀 → 부상 → 부진 → 기량 역전
  function frWeek(st, lg, d) { frMemo = new Map(); try { frWeek0(st, lg, d); } finally { frMemo = null; } }
  function frWeek0(st, lg, d) {
    if (!lg || lg.cur.phase !== 'reg' || lg.cur.day < 3) return;
    const P = lg.players, S0 = lg.cur.stats;
    for (const t of lg.teams) {
      if (!t.fr) continue;
      const R = rng(st, `fr|${t.id}|${d}`), log = [], idx = pos => t.roster.map((id, i) => i).filter(i => { const p = P[t.roster[i]]; return p && p.pos === pos && !p.foreign; }), low = pos => idx(pos).sort((a, b) => frO(lg, t.roster[a]) - frO(lg, t.roster[b]))[0];
      const go = (i, up, k, x) => { const dn = frSwap(lg, t, i, up, d); log.push({ k, up, dn, x }); };
      for (const id of t.fr.slice()) { const p = P[id]; if (!p || !p.il || p.il > d) continue; delete p.il; p.f0 = frGn(lg, t.id); if (!p.ilR) continue; delete p.ilR; const i = low(p.pos); if (i != null && frO(lg, id) > frO(lg, t.roster[i])) go(i, id, 'back'); }
      for (let i = 0; i < t.roster.length; i++) { const id = t.roster[i], p = P[id]; const u = R(), w = R(); if (!p || p.foreign || u >= FR.il) continue; const up = frBest(lg, t, p.pos); if (!up) continue; const wk = FR.ilW[0] + Math.floor(w * w * (FR.ilW[1] - FR.ilW[0] + 1)); p.il = addDays(d, wk * 7); p.ilR = 1; go(i, up, 'inj', wk); }
      for (let i = 0; i < t.roster.length; i++) {
        const id = t.roster[i], p = P[id], s = S0[id], u = R(); if (!p || p.foreign || (p.mv && dayDiff(p.mv, d) < FR.cool)) continue;
        const o = frO(lg, id), up = frBest(lg, t, p.pos, d); if (!up) continue; const o2 = frO(lg, up), pit = isP(p.pos);
        const b = s && s.b, ops = b && b.AB ? (b.H + b.BB) / b.PA + (b.H + b.D + 2 * b.T + 3 * b.HR) / b.AB : 1, bad = !s ? false : pit ? s.p.outs >= FR.outs && s.p.ER * 27 / s.p.outs >= FR.era : b.PA >= FR.pa && ops <= FR.ops;
        if (bad && o < FR.star && o2 >= o - 5 && u < FR.pDn) go(i, up, 'bad', pit ? `평균자책점 ${f2(s.p.ER * 27 / s.p.outs)}` : `OPS ${f3(ops)}`);
        else if (o2 >= o + FR.up && u < FR.pUp) go(i, up, 'good');
      }
      if (!log.length) continue; frLineup(st, lg, t); if (!lg.shadow) frNews(st, lg, t, log, d);
    }
  }
  function frNews(st, lg, t, log, d) {
    const P = lg.players, nm = id => `${P[id].name}(${POS_KO[P[id].pos] || P[id].pos} · OVR ${frO(lg, id)})`, why = e => e.k === 'inj' ? `부상, 약 ${e.x}주` : e.k === 'bad' ? `부진, ${e.x}` : e.k === 'back' ? '부상 복귀 선수에게 자리를 내줌' : '경쟁에서 밀림', wu = e => ({ inj: '부상 공백', bad: '부진 선수 대신', back: '부상에서 복귀', good: '퓨처스에서 기량 인정' })[e.k];
    if (t.id === lg.my) cand(st, 'team', 45, { cat: '구단', from: `${t.name} 운영팀`, title: `📋 1군 엔트리 변동 — ${log.map(e => P[e.up].name).join(', ')} 등록`, body: log.map(e => `⬆ 등록 ${nm(e.up)} — ${wu(e)}\n⬇ 말소 ${nm(e.dn)} — ${why(e)}`).join('\n\n') });
    for (const e of log) {
      for (const [id, up] of [[e.up, 1], [e.dn, 0]]) { const w = (st.watch || []).find(x => x.pid === id); if (w) cand(st, 'rival', 32, { cat: '사람', title: `${w.name} ${up ? '1군 콜업' : e.k === 'inj' ? '부상으로 1군 말소' : '퓨처스행'}`, body: `${w.tag} ${w.name}(${t.name}) — ${up ? wu(e) : why(e)}.` }); }
      if (e.k === 'inj' && t.id !== lg.my && frO(lg, e.dn) >= 77) cand(st, '', 22, { cat: '리그', title: `[${t.name}] ${P[e.dn].name} 부상 — 약 ${e.x}주`, body: `${nm(e.dn)} 1군 말소. ${nm(e.up)}이(가) 올라온다.`, line: true });
    }
  }
  // 겨울 ① 나이·성장 (엔진의 컴퓨터 구단 선수와 같은 규칙)
  function frAge(st, lg) {
    const R = rng(st, 'frage|' + lg.year), acc = G().S ? G().S.BAL.agingAccel : 0.1; lg.frOld = [];
    for (const t of lg.teams) for (const id of t.fr || []) {
      const p = lg.players[id]; if (!p) continue; delete p.il; delete p.ilR; delete p.mv; delete p.fg; delete p.f0; p.age = (p.age || 22) + 1;
      for (const k of isP(p.pos) ? PIT : BAT) { let v = p.r[k]; if (p.age <= 27) v += p.age <= 24 ? 1 + R() * 2 : R() * 1.5; else if (p.age >= 32) v -= (2 + R() * 2) * (1 + acc * (p.age - 32)) * 0.7; p.r[k] = Math.round(clamp(v, 20, 99) * 10) / 10; }
      lg.players[id] = Object.assign({}, p, { r: Object.assign({}, p.r) }); rkCap(lg.players[id]); frTop(lg.players[id]);
    }
    for (const t of lg.teams) for (const id of t.roster) { const p = lg.players[id]; if (p) { delete p.mv; delete p.fg; delete p.f0; } }
    // 퓨처스 노장 은퇴: 37세부터, 또는 33세부터 OVR 60 미만 (예전에는 나이가 들어도 안 떠나 50대 선수가 1군에 올라왔다)
    for (const t of lg.teams) t.fr = (t.fr || []).filter(id => { const p = lg.players[id]; if (!p || !(p.age >= FR.ret[0] || (p.age >= FR.ret[1] && M.dispOvr(p.r, p.pos) < FR.ret[2]))) return true; p.ret = lg.year; if (t.id === lg.my) lg.frOld.push(`${p.name}(${POS_KO[p.pos] || p.pos}, ${kAge(p.age)}세)`); return false; });
  }
  // 성장 한계가 높은 재목은 27세까지 그 한계에 가까워진다 (1군·퓨처스 모두) — 스타 세대가 은퇴해도 다음 스타가 나온다
  function frGrow(st, lg) {
    const R = rng(st, 'frgrow|' + lg.year);
    for (const t of lg.teams) for (const id of t.roster.concat(t.fr || [])) {
      const p = lg.players[id]; if (!p || id === 'ME' || p.foreign || !(p.pot >= FR.star0) || !(p.age <= 27)) continue;
      const o = M.dispOvr(p.r, p.pos), nat = 2 * Math.max(0, 24 - p.age) + 0.75 * Math.min(3, 27 - p.age), d = Math.min(4, rkCapOf(p.age) - o, (p.pot - o - nat) / (28 - p.age) * (0.6 + R() * 0.8)); if (!(d > 0)) continue;
      const r = Object.assign({}, p.r); for (const k of isP(p.pos) ? PIT : BAT) r[k] = Math.round(clamp(r[k] + d, 20, 99) * 10) / 10; lg.players[id] = Object.assign({}, p, { r });
    }
  }
  // ② 1군 은퇴 자리 → 퓨처스에서 승격 (외국인 자리는 엔진이 신인으로 채운 뒤 외국인 시장이 다시 채운다)
  const frFill = lg => (t, p) => { if (!t.fr || p.foreign) return null; const id = frBest(lg, t, p.pos); if (!id) return null; t.fr.splice(t.fr.indexOf(id), 1); return id; };
  // ③ 드래프트 신인 입단 → 넘치는 선수 방출 → 빈자리 육성선수 → 1군 경쟁
  // 구단마다 1군 인원을 같게 (예전 저장에서 FA로 어긋난 인원 정리): 넘치면 많은 포지션의 약한 선수를 퓨처스로, 모자라면 부족한 포지션을 승격
  function frEven(st, lg) {
    const P = lg.players, nt = lg.teams.length, size = Math.round(lg.teams.reduce((a, t) => a + t.roster.length, 0) / nt); if (lg.teams.every(t => t.roster.length === size)) return;
    const cnt = t => { const c = {}; for (const id of t.roster) if (P[id] && id !== 'ME') c[P[id].pos] = (c[P[id].pos] || 0) + 1; return c; }, avg = {}; for (const t of lg.teams) { const c = cnt(t); for (const k in c) avg[k] = (avg[k] || 0) + c[k] / nt; }
    for (const t of lg.teams) for (let g = 0; g < 20 && t.roster.length !== size; g++) {
      const c = cnt(t), gap = k => (c[k] || 0) - avg[k], L = Object.keys(avg).sort((a, b) => gap(b) - gap(a));
      if (t.roster.length > size) {
        let dn = null; for (const k of L) { dn = t.roster.filter(id => id !== 'ME' && P[id] && !P[id].foreign && P[id].pos === k).sort((a, b) => frO(lg, a) - frO(lg, b))[0]; if (dn) break; } if (!dn) break;
        t.roster.splice(t.roster.indexOf(dn), 1); t.fr.push(dn);
      } else { const k = L[L.length - 1]; let up = frBest(lg, t, k); if (up) t.fr.splice(t.fr.indexOf(up), 1); else up = frNew(st, lg, t, k, lg.year + 1); t.roster.push(up); }
    }
  }
  function frIntake(st, lg) {
    const y = lg.year, Q = lg.dq && lg.dq.y === y ? lg.dq.L : [], keep = new Set((st.watch || []).map(w => w.pid).filter(Boolean)), P = lg.players; lg.dq = null;
    for (const t of lg.teams) if (!t.fr) t.fr = []; frEven(st, lg); frGrow(st, lg); lg.frCut = lg.frOld || []; delete lg.frOld; const held = id => keep.has(id) || (st.rel && st.rel[id]) || ((st.ph || {})[id] || []).length;
    for (const t of lg.teams) for (const id of t.roster) if (P[id]) frTop(P[id]);
    for (const t of lg.teams) {
      if (!t.fr) t.fr = [];
      for (const q of Q) if (q.t === t.id && !P[q.p.id]) { P[q.p.id] = q.p; t.fr.push(q.p.id); }
      const need = {}; for (const pos of FR.pos) need[pos] = (need[pos] || 0) + 1;
      const val = id => { const p = P[id], a = p.age || 22; return frO(lg, id) + Math.max(0, 25 - a) * 1.5 - Math.max(0, a - 27) * 2 + (keep.has(id) && a <= 24 ? 10 : 0) + (p.rookie === y + 1 ? 30 : p.rookie === y ? 6 : 0); }, next = [];   // 갓 뽑은 신인은 첫해에 내보내지 않는다
      for (const pos in need) {
        const L = t.fr.filter(id => P[id] && P[id].pos === pos).sort((a, b) => val(b) - val(a) || (a < b ? -1 : 1)); next.push(...L.slice(0, need[pos]));
        for (const id of L.slice(need[pos])) { const p = P[id]; if (t.id === lg.my) lg.frCut.push(`${p.name}(${POS_KO[p.pos] || p.pos}, ${kAge(p.age)}세)`); if (held(id)) { p.ret = y; p.cut = 1; } else delete P[id]; }
        for (let n = L.length; n < need[pos]; n++) next.push(frNew(st, lg, t, pos, y + 1));
      }
      for (const id of t.fr) if (P[id] && next.indexOf(id) < 0 && !P[id].cut) { if (held(id)) { P[id].ret = y; P[id].cut = 1; } else delete P[id]; }
      t.fr = next;
      for (let i = 0; i < t.roster.length; i++) { const p = P[t.roster[i]]; if (!p || p.foreign) continue; const up = frBest(lg, t, p.pos); if (up && frO(lg, up) > frO(lg, t.roster[i])) frSwap(lg, t, i, up); }
      lg.lineups[t.id] = M.autoLineup(t.roster.map(id => P[id]).filter(Boolean));
    }
    if (lg.shadow) lg.lineup = lg.lineups[lg.my];
  }
  function frDraft(st, y, pool, picks) {   // 지명 선수는 실제 능력치 그대로 다음 해 퓨처스로
    const lg = proLg(st); if (!lg) return; const by = new Map(pool.map(x => [x.id, x])), L = [];
    for (const k of picks) { const x = by.get(k[3]); if (!x || x.me || !x.p || !x.p.r) continue; const p = JSON.parse(JSON.stringify(x.p)); p.id = 'W:' + x.id; p.age = k[8] === '대학' ? 23 : 19; p.rookie = y + 1; delete p.grade; delete p.sch; rkCap(p);
      const z = (k[1] - 1) / Math.max(1, picks.length - 1), w = (st.watch || []).some(q => q.hid === x.id), cap = Math.round(FR.in[0] + (FR.in[1] - FR.in[0]) * z) + (k[8] === '대학' ? FR.inCol : 0);
      if (!w && M.dispOvr(p.r, p.pos) > cap) M.lowerTo(p, cap); frPot(st, p, FR.pot[2] * (1 - 2 * z) + (w ? FR.potW : 0)); L.push({ t: k[2], p }); }
    lg.dq = { y, L };
  }
  function frStat(lg, tid, id) {   // 퓨처스 올해 기록 (리그 탭 부문 순위와 같은 추정값)
    const g = frGn(lg, tid), L = g ? M.futRoster(lg, tid) : [], i = L.findIndex(p => p.id === id), n = i < 0 ? 0 : frG(L[i], g); return n ? futLine(lg, L[i], i, n, 'y' + lg.year + '|' + tid, L.cl === id) : null;
  }
  function relPro(st) {   // 프로 입단: 지명된 지켜볼 선수를 리그에 넣는다 (내가 늦게 오면 그동안 성장)
    const lg = st.lg; if (!st.watch) st.watch = [];
    for (const w of st.watch) {
      if (!w.draft || w.pid) continue;
      const q = w.snap ? JSON.parse(JSON.stringify(w.snap)) : null; if (!q) { w.st = 'out'; continue; }
      const hp = q, yrs = Math.max(0, lg.year - w.draft.y - 1), id = 'W:' + w.hid;
      if (lg.players[id] && !lg.players[id].ret) { w.snap = null; w.pid = id; w.st = 'pro'; w.team = teamOfP(st, id) || w.draft.tid; if (yrs) w.debut = w.debut || 'before'; continue; }   // 182차: 이미 퓨처스에 들어와 있다
      for (const k in q.r) q.r[k] = clamp(q.r[k] + REL.grow * yrs, 20, 85);
      const p = Object.assign({}, q, { id, age: (hp.age || 18) + yrs + 1, rookie: w.draft.y + 1 }); delete p.grade; delete p.sch; rkCap(p);
      lg.players[id] = p; w.snap = null; const t = lg.teams.find(x => x.id === w.draft.tid); if (t && t.roster.indexOf(id) < 0) (t.fr || t.roster).push(id);
      w.pid = id; w.st = 'pro'; w.team = w.draft.tid; if (yrs) w.debut = w.debut || 'before';
    }
    for (const t of lg.teams) lg.lineups[t.id] = M.autoLineup(t.roster.map(id => lg.players[id]).filter(Boolean));
    putMe(st);
  }
  const teamOfP = (st, id) => { for (const t of st.lg.teams) if (t.roster.indexOf(id) >= 0) return t.id; return inFr(st.lg, id); };
  function relWeek(st) {   // 매주: 지켜볼 선수의 순간 · 포지션 경쟁자 · 맞대결 예고 · 인터뷰
    const lg = st.lg, cur = lg.cur;
    for (const w of st.watch || []) {
      if (!w.pid || w.st !== 'pro') continue;
      const p = lg.players[w.pid], tm = teamOfP(st, w.pid), s = cur.stats[w.pid];
      if (!p || !tm) { wtGone(st, w, p); continue; }
      if (w.team && tm !== w.team) { if (w.faTo === tm) delete w.faTo; else cand(st, 'rival', 40, { cat: '사람', title: `${w.name} ${tName(st, w.team)} → ${tName(st, tm)}`, body: `${w.tag} ${jo(w.name, '이', '가')} 팀을 옮겼다.` }); if (tm === lg.my) { relAdd(st, w.pid, w.name, '동료', null); mail(st, { cat: '사람', from: w.name, title: '같은 유니폼이네', body: wtReBody(st, w) }, true); } }
      w.team = tm; if (!w.y0) w.y0 = lg.year; wtInj(st, w);   // 35-4
      if (s && (s.b.G + s.p.G) > 0 && !w.debut) { w.debut = st.date; cand(st, 'rival', w.tag === '드래프트 동기' && !st.debut ? 45 : 35, { cat: '사람', title: `${w.name} 1군 데뷔${w.tag === '드래프트 동기' && !st.debut ? ' — 동기 중 먼저' : ''}`, body: `${tName(st, tm)} ${jo(w.name, '이', '가')} 1군 무대를 밟았다.` }); }   // E011
      if (s && s.b.HR && !w.hr1 && !w.car.HR) { w.hr1 = 1; cand(st, 'rival', 25, { cat: '사람', title: `${w.name} 프로 첫 홈런`, body: `${dTxt(st.date)} 무렵.` }); }
      if (s && s.p.W && !w.w1 && !w.car.W) { w.w1 = 1; cand(st, 'rival', 25, { cat: '사람', title: `${w.name} 프로 첫 승`, body: `${dTxt(st.date)} 무렵.` }); }
    }
    // 은사: 처음 1군에 불러 준 감독
    if (st.debut && !st.relM && st.mg) { const mm = mgM(st, lg.my); if (mm && !mm.acting) { st.relM = { [mm.id]: st.debut }; relAdd(st, 'M:' + mm.id, mm.name, '은사', 'debut@' + st.debut); } }
    // 포지션 경쟁자 (14일 이상 같은 자리 후보)
    if (cur.phase === 'reg' && st.lvl === 'kbo') { const rv = rivalOf(st, slotOf(st.me.pos)); if (rv) { const c = st.compet && st.compet.id === rv.id ? st.compet : (st.compet = { id: rv.id, name: rv.name, from: st.date }); if (dayDiff(c.from, st.date) >= REL.compDays && !(st.rel && st.rel[rv.id] && st.rel[rv.id].types.indexOf('포지션 경쟁자') >= 0)) relAdd(st, rv.id, rv.name, '포지션 경쟁자', null); } }
    for (const m of st.mail) if (m.rep && !m.repd && m.rep.kind === 'iv' && dayDiff(m.date, st.date) >= 7) { m.repd = 'skip'; m.rep.opts = m.rep.opts.concat([['skip', '넘김 (무난한 답변)']]); }   // 넘기면 중립 저장
    // 인터뷰 (21-3): 시즌 중 주 1회까지, 1군에서 뛴 주에만
    if (cur.phase === 'reg' && st.lvl === 'kbo' && st.lastPlay && dayDiff(st.lastPlay, st.date) <= 7 && rng(st, 'iv|' + st.wk)() < REL.ivP && !st.mail.some(m => m.rep && m.rep.kind === 'iv' && !m.repd)) {
      pcAsk(st);   // 34-3 상황별 질문 (없으면 기존 질문)
    }
    // 이번 주 맞대결 예고 (브리핑 한 줄)
    st.relLine = relMatch(st);
  }
  function relMatch(st) {
    const lg = st.lg, cur = lg.cur, days = (cur.sched || []).slice(cur.day, cur.day + 7), opp = new Set();
    for (const d of days) for (const [a, h] of d || []) { if (a === lg.my) opp.add(h); if (h === lg.my) opp.add(a); }
    const L = (st.watch || []).filter(w => w.pid && w.st === 'pro' && opp.has(w.team)).map(w => { const s = cur.stats[w.pid]; return `${w.name}(${tName(st, w.team)}, ${w.tag}) — 올해 ${s && (s.b.G + s.p.G) ? statLine(s) : '1군 기록 없음'}`; });
    return L.length ? `■ 이번 주 맞대결\n${L.join('\n')}\n(타석별 상대 기록은 엔진에 없어 시즌 기록만 표시)` : '';
  }
  // 시즌 끝: 통산 누적 · 추월 순간 · 비교표 · 라이벌 · 수상 당일 메일
  function relSeasonEnd(st, sum, aw, mineAw) {
    const lg = st.lg, cur = lg.cur, rows = [], myT = careerTot(st), myWar = st.hist.reduce((a, h) => a + ((h.rb && h.rb.war) || 0) + ((h.rp && h.rp.war) || 0), 0);
    const warOf = (name, t) => { let w = 0; for (const r of (sum.stats.bat || []).concat(sum.stats.pit || [])) if (r.n === name && r.t === t && r.war != null) w = Math.max(w, r.war); return w; };
    const mySW = st.hist.length && st.hist[st.hist.length - 1].year === lg.year ? (((st.hist[st.hist.length - 1].rb || {}).war || 0) + ((st.hist[st.hist.length - 1].rp || {}).war || 0)) : 0;
    rows.push({ name: st.me.name + ' (나)', sw: mySW, cw: myWar, H: myT.b.H || 0, HR: myT.b.HR || 0, W: myT.p.W || 0, aw: mineAw.length });
    for (const w of st.watch || []) {
      if (!w.pid || w.st !== 'pro') continue;
      const s = cur.stats[w.pid], p = lg.players[w.pid]; if (!p) continue;
      const sw = warOf(p.name, w.team); w.car.war = (w.car.war || 0) + sw;
      if (s) for (const k of ['H', 'HR']) w.car[k] = (w.car[k] || 0) + (s.b[k] || 0); if (s) for (const k of ['W', 'SV', 'K']) w.car[k] = (w.car[k] || 0) + (s.p[k] || 0);
      const awl = M.awardsOf(aw, w.pid); w.aw = (w.aw || 0) + awl.length; if (awl.length) cand(st, 'rival', 40, { cat: '사람', title: `${w.name} ${awl.join(', ')}`, body: `${w.tag} ${jo(w.name, '이', '가')} ${lg.year} ${awl.join(', ')}을(를) 받았다.` });
      wtLong(st, w);
      rows.push({ name: w.name, tag: w.tag, sw, cw: w.car.war, H: w.car.H || 0, HR: w.car.HR || 0, W: w.car.W || 0, aw: awl.length });
      // 추월 순간
      for (const [k, mv, wv, u] of [['war', myWar, w.car.war, '통산 WAR'], ['H', myT.b.H || 0, w.car.H || 0, '통산 안타'], ['HR', myT.b.HR || 0, w.car.HR || 0, '통산 홈런'], ['W', myT.p.W || 0, w.car.W || 0, '통산 승리']]) {
        if (!mv && !wv) continue; const lead = mv > wv ? 'me' : mv < wv ? 'them' : (w.lead[k] || 'them');
        if (w.lead[k] && w.lead[k] !== lead) cand(st, 'rival', 40, { cat: '사람', title: lead === 'me' ? `${u}에서 ${jo(w.name, '을', '를')} 앞질렀다` : `${jo(w.name, '이', '가')} ${u}에서 나를 앞질렀다`, body: `${u}: 나 ${Math.round(mv * 10) / 10} · ${w.name} ${Math.round(wv * 10) / 10}` });
        w.lead[k] = lead;
      }
    }
    if (rows.length > 1) { const best = rows.slice().sort((a, b) => b.sw - a.sw)[0]; mail(st, { cat: '사람', from: '기록 담당', title: `👥 ${lg.year} 나와 지켜본 선수들`, body: rows.map(r => `${r.name}${r.tag ? ` (${r.tag})` : ''}: 시즌 WAR ${Math.round(r.sw * 10) / 10} · 통산 WAR ${Math.round(r.cw * 10) / 10} · ${r.H}안타 ${r.HR}홈런 ${r.W}승 · 수상 ${r.aw}`).join('\n') + `\n\n올해는 ${best.name.replace(' (나)', '')}${best.name.indexOf('(나)') >= 0 ? '(내)가' : '이(가)'} 앞섰다.` }, true); }
    // 라이벌: 2시즌 이상 같은 타이틀 상위 3명
    const tops = {}, TL = topLists(sum); for (const k of Object.keys(TL)) { const L = TL[k]; if (L.some(x => x.n === st.me.name && x.t === lg.my)) for (const x of L) if (!(x.n === st.me.name && x.t === lg.my)) tops[x.n + '|' + x.t] = k; }
    st.rivC = st.rivC || {}; for (const key in tops) { st.rivC[key] = (st.rivC[key] || 0) + 1; if (st.rivC[key] === 2) { const [n, t] = key.split('|'); relAdd(st, 'N:' + n, n, '라이벌', lg.year); cand(st, 'rival', 45, { cat: '사람', title: `${n} — 이제 라이벌이다`, body: `두 시즌째 ${n}(${tName(st, t)})과(와) 같은 부문 상위권을 다퉜다.` }); } }
    awardMails(st, mineAw, sum);
    // 팬 관심도: 연간상 +8
    if (mineAw.length) fanAdd(st, 8, '연간 수상');
  }
  // 21-2 수상 당일 메일: 공식 → 현 감독 → 은사(첫 콜업 감독) → 드래프트 동기 → 에이전트, 개인 축하 하루 3통까지
  function awardMails(st, mineAw, sum) {
    if (!mineAw.length) return;
    const lg = st.lg, list = mineAw.map(String), first = list.filter(a => !(st.awSeen || []).includes(a.replace(/^\d+ /, ''))), m = mgM(st, lg.my);
    st.awSeen = (st.awSeen || []).concat(list.map(a => a.replace(/^\d+ /, '')));
    const rep = { kind: 'thx', opts: [['thx', '감사'], ['team', '동료 공로'], ['next', '다음 목표']] }, from = new Set(); let n = 0;
    const send = (who, id, title, body, d) => { if (n >= 3 || from.has(who)) return; from.add(who); n++; mail(st, { cat: '시상', from: who, title, body, date: d || st.date, rep: Object.assign({ to: id }, rep) }, true); };
    if (m && !m.acting) send(`감독 ${m.name}`, 'M:' + m.id, `🎉 ${list.join(' · ')} 축하한다`, st.trial || st.posHist ? `"시즌 초에 이것저것 시켜 봤던 날 기억나나? 오늘은 네가 주인공이구나."` : `"올해 고생 많았다. ${list[0]}, 네 몫이다."`);
    const sen = st.relM && Object.keys(st.relM).map(id => st.mg.list[id]).find(x => x && (!m || x.id !== m.id));
    if (sen) send(`${sen.name} (첫 1군 감독)`, 'M:' + sen.id, '처음 1군에 부르던 날이 생각나네', `"여기까지 온 걸 축하한다. ${list[0]}라니."`);
    const mate = (st.watch || []).find(w => w.tag === '드래프트 동기' && w.st === 'pro');
    if (mate) send(mate.name, mate.pid, '이번엔 네가 먼저 받았네', `"우리 입단식 사진 또 봤다. 축하한다!"`, addDays(st.date, 1));
    send('에이전트', 'AG', '수상 경력을 협상 자료에 추가했어', '"새 제안이 오면 같이 보자."', addDays(st.date, 1));
    if (first.length) log(st, `첫 수상: ${first.join(', ')}`);
  }
  function fanAdd(st, n, why) { const was = st.fan == null ? REL.fan0 : st.fan; st.fan = clamp(was + n, 0, 100); for (const t of [50, 80]) if (was < t && st.fan >= t) cand(st, 'me', 30, { cat: '사람', title: `📣 팬 관심도 ${t} 돌파`, body: `${why}. 팬 관심도 ${Math.round(st.fan)}.` }); }   // E137
  function repAnswer(st, m, v) {
    if (!m || !m.rep || m.repd) return; m.repd = v; m.read = true; const k = m.rep.kind, lg = st.lg;
    if (k === 'thx') { if (m.rep.to && !(st.repSeen || []).includes(m.rep.to)) { st.repSeen = (st.repSeen || []).concat([m.rep.to]); const x = st.rel && st.rel[m.rep.to]; if (x) x.pt++; else relAdd(st, m.rep.to, m.from, '축하', null).pt++; } }
    else if (k === 'mb') mbAnswer(st, m, v);
    else if (k === 'iv') { pcAnswer(st, m, v); if (v === 'thx' && lg) { const mm = mgM(st, lg.my); if (mm) relAdd(st, 'M:' + mm.id, mm.name, '감독', null).pt++; } else if (v === 'goal') fanAdd(st, 1, '도전 선언 인터뷰'); else if (v === 'gripe' && lg) { mgConf(st, lg.my, 15, '공개 비판 (인터뷰)'); const d = mgT(st, lg.my); if (d) d.lastConf = st.date; mail(st, { cat: '감독', from: mgrTitle(st), title: '인터뷰 봤다. 얘기 좀 하자', body: '공개적으로 말하기 전에 나한테 먼저 왔으면 좋았겠다. 중재 요청으로 등록했다.' }, true); } log(st, `인터뷰: ${(m.rep.opts.find(o => o[0] === v) || [])[1] || v}`); }
    else if (k === 'newMgr') { if (v === 'comp') request(st, 'start'); log(st, `새 감독 면담: ${(m.rep.opts.find(o => o[0] === v) || [])[1]}`); }
  }
  function relPanel(st) {
    const R0 = st.rel || {}, ids = Object.keys(R0);
    const W = (st.watch || []).map((w, i) => `<div class="l-tres"><b>👀 ${esc(w.name)}</b> <span class="tiny muted">${esc(w.tag)} · ${POS_KO[w.pos] || w.pos} · ${w.st === 'pro' ? tName(st, w.team) : w.st === 'hs' ? esc(w.sch) : w.st === 'gone' ? '은퇴' : '프로 밖'}${w.car && w.car.war ? ` · 통산 WAR ${Math.round(w.car.war * 10) / 10}` : ''}</span> <button class="btn small ghost" data-act="l-unwatch" data-v="${i}">빼기</button></div>`).join('') || '<div class="tiny muted">아직 없다</div>';
    const cands = wtCands(st);   // 35-4
    const rv = st.phase === 'pro' && st.compet ? `<div class="tiny">포지션 경쟁자: ${esc(st.compet.name)} (${st.compet.from}부터)</div>` : '';
    return `<div class="panel small"><h3>👥 사람들</h3><div class="tiny muted">팬 관심도 ${Math.round(st.fan == null ? REL.fan0 : st.fan)} / 100</div><h4 style="margin:6px 0 2px">지켜볼 선수 (${(st.watch || []).length}/${REL.watchMax})</h4>${W}
      ${(st.watch || []).length < REL.watchMax && cands.length ? `<div class="tiny" style="margin-top:4px">더하기: ${cands.map(p => `<button class="btn small ghost" data-act="l-watch" data-v="${p.id}|${esc(p.tag)}">${esc(p.name)} <span class="tiny muted">${esc(p.tag)}</span></button>`).join(' ')}</div>` : ''}
      ${rv}<h4 style="margin:8px 0 2px">관계</h4>${ids.map(id => `<div class="tiny">· ${esc(R0[id].name)} — ${R0[id].types.map(esc).join(', ')}${R0[id].pt ? ` · 친밀 +${R0[id].pt}` : ''}</div>`).join('') || '<div class="tiny muted">없다</div>'}</div>`;
  }

  // ================================================================
  // 26장 국내 리그 사건 (자동 감지분)
  // ================================================================
  // 부문별 상위 3명 (규정 타석 3.1×경기 · 규정 이닝 1×경기)
  function topLists(sum) {
    const S0_ = sum.stats || {}, g = S0_.games || 144, B0 = S0_.bat || [], P0 = S0_.pit || [], q = B0.filter(x => x.PA >= 3.1 * g), qp = P0.filter(x => x.outs >= 3 * g);
    const top = (L, f, asc) => L.slice().sort((a, b) => asc ? f(a) - f(b) : f(b) - f(a)).slice(0, 3).map(x => Object.assign({ v: Math.round(f(x) * 1000) / 1000 }, x));
    return { 홈런: top(B0, x => x.HR), 안타: top(B0, x => x.H), 타점: top(B0, x => x.RBI), 도루: top(B0, x => x.SB), 타율: top(q, x => x.AB ? x.H / x.AB : 0), 승리: top(P0, x => x.W), 탈삼진: top(P0, x => x.K), 세이브: top(P0, x => x.SV), 평균자책: top(qp, x => x.ER * 27 / Math.max(1, x.outs), true) };
  }
  function evDaily(st, kb) {   // 내 경기 뒤 (1군)
    if (!kb) return;
    const r = st.r40 || (st.r40 = []); r.push([kb.b.PA, kb.b.AB, kb.b.H, kb.b.BB + (kb.b.HBP || 0), kb.b.H + kb.b.D + 2 * kb.b.T + 3 * kb.b.HR, kb.p.outs, kb.p.ER]);
    while (r.reduce((a, x) => a + x[0], 0) - (r[0] || [0])[0] >= 40) r.shift();
    const pa = r.reduce((a, x) => a + x[0], 0), ab = r.reduce((a, x) => a + x[1], 0), h = r.reduce((a, x) => a + x[2], 0), bb = r.reduce((a, x) => a + x[3], 0), tb = r.reduce((a, x) => a + x[4], 0);
    const ops = pa ? (h + bb) / pa + (ab ? tb / ab : 0) : 1;
    if (!isP(st.me.pos) && pa >= 40 && ops < 0.45 && (!st.slump || dayDiff(st.slump, st.date) >= 21)) { st.slump = st.date; st.slumps = (st.slumps || []).concat([st.date]).slice(-4); if (fxOn(st, 'psy')) { const t9 = trInit(st); t9.ready = Math.min(30, (t9.ready || 0) + 10); } cand(st, 'me', 50, { cat: '코치', from: '타격 코치', title: '📉 슬럼프 경보 — 최근 40타석 OPS ' + ops.toFixed(3).replace(/^0/, ''), body: '타이밍이 늦다. 특타로 감을 찾거나 하루 쉬어 가자. 감독실에서 휴식을 요청할 수 있다.' }); }   // E070
    const fat = (st.tr || {}).fat || 0;
    if (fat >= 70 && (!st.restTip || dayDiff(st.restTip, st.date) >= 28)) { st.restTip = st.date; cand(st, 'me', 45, { cat: '의료진', from: '트레이너', title: '휴식 권고 — 피로 ' + Math.round(fat), body: '피로가 쌓였다. 부상 위험이 커진다. 감독실에서 휴식을 요청해 보자.' }); }   // E031
  }
  function evWeek(st) {   // 매주 (1군 시즌 중): 기록 경쟁 · 첫 가을야구 · 주장 · 프랜차이즈 · 세대교체
    const lg = st.lg, cur = lg.cur, y = lg.year, s = cur.stats.ME, mo = +st.date.slice(5, 7); st.evY = st.evY && st.evY.y === y ? st.evY : { y };
    const E = st.evY;
    if (cur.phase === 'reg' && s && mo >= 8) {
      const sum = M.leagueSummary(lg, false), hrL = topLists(sum)['홈런'];
      if (!E.hr && hrL.some(x => x.n === st.me.name && x.t === lg.my)) { E.hr = 1; cand(st, 'me', 55, { cat: '기록', title: '👑 홈런왕 경쟁', body: hrL.map((x, i) => `${i + 1}. ${x.n}(${tName(st, x.t)}) ${x.v != null ? x.v : ''}`).join('\n') }); }   // E097
      if (!E.tt && s.b.HR >= 25 && s.b.SB >= 25) { E.tt = 1; cand(st, 'me', 60, { cat: '기록', title: '30-30 도전', body: `${s.b.HR}홈런 ${s.b.SB}도루. 남은 경기에서 둘 다 30을 채우면 30-30이다.` }); }   // E099
      const need = Math.round(3.1 * (cur.day + 1)), left = need - s.b.PA; if (!E.q && !isP(st.me.pos) && left > 0 && left <= 15 && s.b.PA >= 300) { E.q = 1; cand(st, 'me', 45, { cat: '기록', title: '규정 타석 직전', body: `규정 타석까지 ${left}타석. 타격 타이틀은 규정 타석을 채워야 한다.` }); }   // E098
    }
    if (st.proYear <= 1 && cur.phase === 'reg' && mo >= 8 && !E.roy && s && (s.b.PA >= 200 || s.p.outs >= 150)) { E.roy = 1; cand(st, 'me', 50, { cat: '기록', title: '🌱 신인왕 경쟁', body: `올해 신인 중 상위권이다. ${statLine(s)}` }); }   // E091
    if (cur.phase === 'post' && !st.post1 && (lg.cur.post && JSON.stringify(lg.cur.post).indexOf('"' + lg.my + '"') >= 0)) { st.post1 = y; mail(st, { cat: '중요', from: `${tName(st, lg.my)} 단장`, title: '🍂 첫 가을야구', body: '팀이 포스트시즌에 나간다. 포스트시즌 기록은 정규시즌과 따로 쌓인다.' }, true); }   // E101
  }
  function evSeason(st) {   // 새 시즌 시작
    const lg = st.lg, sameTeam = st.hist.filter(h => h.k && h.team === tName(st, lg.my)).length, war = st.hist.filter(h => h.team === tName(st, lg.my)).reduce((a, h) => a + ((h.rb && h.rb.war) || 0) + ((h.rp && h.rp.war) || 0), 0);
    if (!st.franchise && sameTeam >= 7 && war >= 25) { st.franchise = lg.year; mail(st, { cat: '구단', from: `${tName(st, lg.my)} 단장`, title: '🏟 프랜차이즈 스타 선정', body: `${sameTeam}시즌 동안 WAR ${Math.round(war * 10) / 10}. 구단이 너를 프랜차이즈 스타로 정했다.` }, true); fanAdd(st, 5, '프랜차이즈 선정'); log(st, '프랜차이즈 스타 선정'); }   // E140
    if (!st.captain && st.me.age >= 29 && st.proYear >= 6 && sameTeam >= 4 && lkOf(st).v >= LK.capt) { st.captain = lg.year; st.captainT = lg.my; mail(st, { cat: '구단', from: mgrTitle(st), title: '🧢 주장을 맡아 줘', body: '선수단 투표와 코칭스태프 의견이 모였다. 올해 주장은 너다.' }, true); log(st, `${lg.year} 주장 선임`); }   // E040
    const rv = rivalOf(st, slotOf(st.me.pos)); if (rv && st.me.age >= 32 && lg.players[rv.id] && (lg.players[rv.id].age || 30) <= st.me.age - 8 && !st.genY) { st.genY = lg.year; cand(st, 'me', 45, { cat: '감독', from: mgrTitle(st), title: '세대교체 이야기', body: `${rv.name}(${kAge(lg.players[rv.id].age)}세)이(가) 같은 자리에서 올라오고 있다.` }); }   // E144
  }
  // 은퇴 투어 (E148·E149): 시즌 중 은퇴를 예고하면 시즌 끝까지 뛰고 은퇴
  function farewellTick(st) {
    const lg = st.lg, cur = lg.cur; if (st.farewell !== lg.year || cur.phase !== 'reg') return;
    if (!st.lastHome) { let last = -1; cur.sched.forEach((d, i) => { if ((d || []).some(([a, h]) => h === lg.my)) last = i; }); st.lastHome = last; }
    if (cur.day === st.lastHome && !st.lastHomeMail) { st.lastHomeMail = 1; mail(st, { cat: '중요', from: `${tName(st, lg.my)} 구단`, title: '🏟 마지막 홈경기', body: `오늘이 홈 팬들 앞에서 뛰는 마지막 정규시즌 경기다. 경기 뒤 은퇴 행사가 열린다.` }, true); log(st, '마지막 홈경기'); farewellSend(st); }
  }
  function mgLine(st, m) { if (st.phase !== 'pro' || !m.tend) return null; const me = st.me, a = mgAdj(st, traitsOf(st, { pos: me.pos, age: me.age, r: me.r }, true, (st.st10 || []).filter(Boolean).length >= 6)) || 0; return `${tendTxt(m)} (나에게 ${a >= 1 ? '유리' : a <= -1 ? '불리' : '중립'})`; }   // 29-4 수치 대신 단계
  const repBtns = m => !m.rep ? '' : m.repd ? `<div class="l-chip" style="margin-top:10px">답장: ${esc((m.rep.opts.find(o => o[0] === m.repd) || [])[1] || '')}</div>` : `<div class="tiny" style="margin-top:8px">⏰ 답할 때까지 진행이 멈춘다</div><div class="l-opts">${m.rep.opts.map(([k, t]) => `<button class="btn block" data-act="l-rep" data-id="${m.id}" data-v="${k}">${esc(t)}</button>`).join('')}</div>`;
  // M6 검산 QA01~QA04 · QA06 · QA08 · QA09
  function testMgr(st0) {
    const out = [], ok = (id, pass, got) => out.push([id, !!pass, got]);
    const prev = S0, ns = UI.noSave; UI.noSave = true;
    const cl = () => { const s = JSON.parse(JSON.stringify(st0)); S0 = s; s.lg.cur.phase = 'reg'; return s; };
    const setRisk = (s, tid, target) => { const d = mgT(s, tid); d.dir = '경쟁'; d.wl = Array(20).fill('L'); d.streak = -5; d.since = addDays(s.date, -60); d.trust = 0; d.meds = []; d.spec = null; s.mg.list[d.m].ab.com = 100;
      // 성적 40 + 연패 10 + 신뢰 15 + 갈등 × 0.35 = target (중재가 끼지 않게 갈등 70 미만)
      d.conf = Math.max(0, (target - 65) / 0.35); d.lastConf = s.date; return d; };
    try {
      const tid = st0.lg.teams.find(t => t.id !== st0.lg.my).id;
      // QA01: 위험 81 → 다음 주 82 → 대행 1명, 중복 경질 없음
      let s = cl(); let d = setRisk(s, tid, 81); const m0 = d.m; mgWeek(s); const rev1 = !!d.rev, st1 = d.status;
      s.date = addDays(s.date, 7); d = setRisk(s, tid, 82); d.rev = addDays(s.date, -7); mgWeek(s); const fired = d.acting && d.m !== m0; const n1 = s.mg.free.length; s.date = addDays(s.date, 7); mgWeek(s);
      ok('QA01 성적 경질', rev1 && st1 === '이사회 심사' && fired && s.mg.free.length === n1, `심사 ${rev1} (${st1}) → 경질 ${fired} · 대행 ${s.mg.list[d.m].name} · 재경질 없음 ${s.mg.free.length === n1}`);
      // 대행 → 7일 이내 새 감독
      for (let i = 0; i < 7 && d.acting; i++) { s.date = addDays(s.date, 1); mgDay(s); }
      ok('19-5 승계', !d.acting && s.mg.list[d.m] && !s.mg.list[d.m].acting, `새 감독 ${s.mg.list[d.m].name} (${d.since})`);
      // QA02: 81 → 53 → 심사 종료, 유지
      s = cl(); d = setRisk(s, tid, 81); const m2 = d.m; mgWeek(s); s.date = addDays(s.date, 7); d = setRisk(s, tid, 53); d.wl = Array(10).fill('L').concat(Array(10).fill('W')); d.conf = 0; mgWeek(s);
      ok('QA02 성적 반등', !d.rev && d.m === m2 && !d.acting, `위험 ${d.risk} · 심사 ${d.rev || '없음'} · 감독 유지 ${d.m === m2}`);
      // QA03: 갈등 94 · 중재 2회 실패 → 48시간 뒤 85 이상이면 해지
      s = cl(); d = setRisk(s, tid, 40); d.wl = []; d.conf = 94; d.lastConf = s.date; s.mg.list[d.m].ab.com = -60;   // 중재 성공률 0%로 고정
      const m3 = d.m; mgWeek(s); const spec = !!d.spec; s.date = addDays(s.date, 2); d.conf = Math.max(d.conf, 90); mgDay(s);
      ok('QA03 불화 해지', spec && d.m !== m3 && d.acting, `특별 심사 ${spec} · 해지 ${d.m !== m3} · 갈등 ${Math.round(d.conf)}`);
      s = cl(); d = setRisk(s, tid, 40); d.wl = []; d.conf = 94; d.lastConf = s.date; s.mg.list[d.m].ab.com = -60; const m3b = d.m; mgWeek(s); s.date = addDays(s.date, 2); d.conf = 60; mgDay(s);
      ok('QA03 갈등 완화 시 유지', d.m === m3b && !d.spec, `갈등 60 → 유지 ${d.m === m3b}`);
      // QA04: 시험 2회 중 1회 뒤 감독 교체 → 남은 1회 보존
      s = cl(); s.trial = { pos: '2B', n: 1, need: 2, due: addDays(s.date, 14) }; const tr0 = JSON.stringify(s.trial); mgFire(s, s.lg.my, '테스트'); for (let i = 0; i < 7; i++) { s.date = addDays(s.date, 1); mgDay(s); }
      ok('QA04 시험 승계', JSON.stringify(s.trial) === tr0 && !mgT(s, s.lg.my).acting, `시험 ${s.trial.n}/${s.trial.need} 유지 · 새 감독 ${mgM(s, s.lg.my).name}`);
      // QA06 · 21-2: 관계가 없으면 확인할 수 없는 개인 메일을 만들지 않는다
      s = cl(); s.rel = {}; s.watch = []; s.relM = null; const k0 = s.mail.length; awardMails(s, ['골든글러브'], {}); const nm = s.mail.slice(0, s.mail.length - k0).map(m => m.from);
      ok('QA06 관계 없는 축하', nm.length <= 2 && !nm.some(f => /첫 1군|동기/.test(f)), nm.join(', '));
      // 21-2: 하루 3통 · 같은 발신자 1통
      s = cl(); const kk = s.mail.length; awardMails(s, ['MVP', '골든글러브', '타격왕'], {}); const nm2 = s.mail.slice(0, s.mail.length - kk).map(m => m.from);
      ok('21-2 다관왕 묶음', nm2.length <= 3 && new Set(nm2).size === nm2.length, `${nm2.length}통: ${nm2.join(', ')}`);
      // QA08: 같은 시드로 다시 만들면 같은 명단
      s = cl(); const cal = natCalib(s, 60), a1 = natCountry(s, '일본', 2040, [21, 37], 28, cal, false).map(p => p.id + p.name + p.age).join(), a2 = natCountry(s, '일본', 2040, [21, 37], 28, cal, false).map(p => p.id + p.name + p.age).join();
      const b1 = natCountry(s, '일본', 2041, [21, 37], 28, cal, false), same = b1.filter(p => a1.indexOf(p.id) >= 0).length;
      ok('QA08 국가 명단 재생성', a1 === a2 && same >= 10, `같은 시드 동일 ${a1 === a2} · 다음 해에도 남은 선수 ${same}/28 (생년별 고정 ID)`);
      // QA09: 국가군별 평균 S > A > B > C > D
      const avg = {}; for (const [tier, c] of [['S', '일본'], ['A', '대만'], ['B', '쿠바'], ['C', '호주'], ['D', '중국']]) { let sm = 0, k = 0; for (let y = 2030; y < 2040; y++) for (const p of natCountry(s, c, y, [21, 37], 28, cal, false)) { sm += M.dispOvr(p.r, p.pos); k++; } avg[tier] = Math.round(sm / k * 10) / 10; }
      ok('QA09 전력 분포', avg.S > avg.A && avg.A > avg.B && avg.B > avg.C && avg.C > avg.D, Object.entries(avg).map(([k, v]) => k + ' ' + v).join(' > '));
    } catch (e) { out.push(['M6 검산 오류', false, e.message + ' ' + (e.stack || '').split('\n')[1]]); }
    S0 = prev; UI.noSave = ns;
    return out;
  }
  // ================================================================
  // M7 (27-1 장기 확장 7단계): ① 특성(20장) ② 노화 원장(7-8) ③ 시설·예약(24-3) ④ 리그 생태계 점검(15장)
  //   ⑤ 자금 원장·관리 인력·개인 관리(24장) ⑥ 진행 설정·자동 투자·정지(23장) ⑦ 역대 기록실·기록 추격·신기록 기사(22장)
  // ================================================================
  // ---------- ① 특성 (20-2~20-4) ----------
  //   [이름, 타/투, 획득 조건, 효과, 우선순위(3 작전 · 2 상대 · 1 일반 · 0 피로), 올릴 능력치, 판정 묶음]
  const TRT = {
    clutch: ['클러치 히터', 'b', '7회 이후 2점 차 이내 60타석, 타율 .320 이상', '같은 상황 컨택 보정', 2],
    first: ['초구 사냥꾼', 'b', '초구 인플레이 40회, 타율 .350 이상', '초구 공략 선택 시 정타 보정', 3],
    badball: ['배드볼 히터', 'b', '존 밖 스윙 100회, 접촉률 75% 이상', '존 밖 투구 스윙 시 컨택 보정', 2],
    lefty: ['좌완 킬러', 'b', '좌투 상대 100타석, OPS .900 이상', '좌완 상대 타격 보정', 2],
    oppo: ['밀어치기 장인', 'b', '밀어치기 50타석, 안타 15개 이상', '밀어치기 선택 시 컨택 보정', 3],
    hr: ['홈런 공장장', 'b', '시즌 30홈런', '장타 노리기 선택 시 파워 +2', 3, 'pow', 'bat'],
    pinch: ['대타의 신', 'b', '최근 두 시즌 대타 80타석 이상, 타율 .350 이상', '대타로 들어선 경기 컨택 +2 (선발이면 비활성)', 1, 'con', 'bat'],
    steal: ['도루 장인', 'b', '시즌 25회 시도, 성공률 84% 이상', '도루 판정(주력) +2', 1, 'spd', 'run'],
    iron: ['철강왕', 'b', '팀 경기 90% 이상 출전, 두 시즌 연속', '경기 피로 증가량 5% 감소', 0],
    oct: ['가을 사나이', 'b', '포스트시즌 통산 60타석, OPS .900 이상', '가을야구 타격 컨택 +2', 1, 'con', 'bat'],
    eater: ['이닝이터', 'p', '시즌 170이닝', '선발 투구 피로 증가량 5% 감소', 0],
    drk: ['닥터K', 'p', '시즌 100타자 이상, 탈삼진율 30% 이상', '2스트라이크 이후 결정구 구위 보정', 2],
    crisis: ['위기관리', 'p', '득점권 80타자 이상, 피OPS .650 이하', '득점권 제구 보정', 2],
    rising: ['돌직구', 'p', '포심 500구, 헛스윙률 리그 상위 10%', '포심 선택 시 구위 보정', 3],
    gb: ['땅볼 유도자', 'p', '인플레이 100회, 땅볼 비율 55% 이상', '낮은 코스 작전 때 땅볼 유도 보정', 3],
    fire: ['소방수', 'p', '세이브 기회 20회, 성공률 85% 이상', '세이브 상황 구위 보정', 2],
    slow: ['슬로 스타터', 'p', '10선발 이상, 1회 ERA가 2~5회보다 2 이상 높음', '1회 제구 −1 · 2~5회 제구 +1', 1],
    mix: ['완급조절', 'p', '구속 차 15km/h 이상 연속 배합 100회', '배합 두 번째 공 유인 판정 보정', 3],
  };
  const TR_NA = { clutch: '이닝·점수 차별 타석 기록', first: '초구 결과', badball: '존 밖 스윙', lefty: '좌우 투수별 기록', oppo: '타구 방향', crisis: '득점권 상대 기록', rising: '구종별 헛스윙', gb: '타구 종류', fire: '블론세이브', slow: '이닝별 실점', mix: '구속 배합' };
  const TR_SCENE = { drk: '볼카운트 장면' };   // 획득은 되지만 엔진에 그 장면 입력이 없어 효과는 아직 걸지 않는다
  const TR_FX = 2, TR_FAT = 0.95;
  function tlOf(st, y) { const T0 = st.tl || (st.tl = {}); return T0[y] || (T0[y] = { ph: [0, 0, 0] }); }
  function trCheck(st, id) {
    if (TR_NA[id]) return { na: TR_NA[id] };
    const y = st.lg ? st.lg.year : 0, s = (st.lg && st.lg.cur.stats.ME) || T.emptyStat(), b = s.b, p = s.p;
    if (id === 'hr') return { ok: b.HR >= 30, rate: b.HR / 30, cur: `올해 ${b.HR}/30홈런` };
    if (id === 'pinch') { const a = tlOf(st, y).ph, c = (st.tl[y - 1] || { ph: [0, 0, 0] }).ph, pa = a[0] + c[0], ab = a[1] + c[1], h = a[2] + c[2]; return { ok: pa >= 80 && ab > 0 && h / ab >= 0.35, rate: Math.min(1, pa / 80), cur: `최근 두 시즌 대타 ${pa}/80타석 · ${ab}타수 ${h}안타 (${avg3(h, ab)})${pa >= 80 && !(ab && h / ab >= 0.35) ? ' — 타율 대기' : pa === 79 ? ' — 1타석 남음' : ''}` }; }
    if (id === 'steal') { const at = b.SB + b.CS; return { ok: at >= 25 && b.SB / at >= 0.84, rate: Math.min(1, at / 25), cur: `올해 시도 ${at}/25 · 성공 ${b.SB} (${at ? Math.round(b.SB / at * 100) : 0}%)` }; }
    if (id === 'iron') { const n = [y - 1, y - 2].filter(k => st.tl[k] && st.tl[k].iron).length; return { ok: !!(st.tl[y - 1] && st.tl[y - 1].iron && st.tl[y - 2] && st.tl[y - 2].iron), rate: n / 2, cur: `90% 출전 시즌 ${n}/2 연속 (올해 ${b.G + p.G}경기)` }; }
    if (id === 'oct') { const o = st.tpo || [0, 0, 0, 0, 0], ops = o[0] ? (o[2] + o[3]) / o[0] + (o[1] ? o[4] / o[1] : 0) : 0; return { ok: o[0] >= 60 && ops >= 0.9, rate: Math.min(1, o[0] / 60), cur: `포스트시즌 통산 ${o[0]}/60타석 · OPS ${ops.toFixed(3)}` }; }
    if (id === 'eater') return { ok: p.outs >= 510, rate: p.outs / 510, cur: `올해 ${Math.floor(p.outs / 3)}/170이닝` };
    if (id === 'drk') return { ok: p.BF >= 100 && p.K / p.BF >= 0.3, rate: Math.min(1, p.BF / 100), cur: `올해 ${p.BF}/100타자 · 탈삼진율 ${p.BF ? Math.round(p.K / p.BF * 100) : 0}%` };
    return { na: '기록' };
  }
  const trMine = st => Object.keys(TRT).filter(id => TRT[id][1] === (isP(st.me.pos) ? 'p' : 'b'));
  function trTick(st) {   // 공식 기록 확정 뒤 (1군 경기·포스트시즌·시즌 결산)
    if (st.phase !== 'pro') return;
    const H = st.trait || (st.trait = {});
    for (const id of trMine(st)) {
      if (H[id]) continue;
      const r = trCheck(st, id); if (!r.ok) continue;
      H[id] = { d: st.date, why: r.cur, n: 0, last: null, g: null };
      mail(st, { stopK: 'trait', cat: '기록', from: '전력분석팀', title: `🏷 특성 획득: ${TRT[id][0]}`, body: `근거 기록: ${r.cur}\n효과: ${TRT[id][3]}${TR_SCENE[id] ? ` (엔진에 ${TR_SCENE[id]} 입력이 생기면 적용)` : ''}\n다음 경기부터 적용한다. 원래 능력치와 OVR은 그대로다.` }, true);
      log(st, `특성 획득: ${TRT[id][0]}`);
    }
  }
  // 오늘 쓸 특성: 판정 묶음(타격·주루)마다 가장 구체적인 조건 하나만 (작전 > 상대 > 일반, 같으면 먼저 얻은 것)
  function trToday(st) {
    const H = st.trait || {}, lg = st.lg, out = {}, state = {};
    if (st.phase !== 'pro' || !lg || !lg.cur) return { out, state };
    const post = lg.cur.phase === 'post', use = st.use, pl = planOf(st);
    for (const id in H) {
      const t = TRT[id]; if (!t || !t[5]) continue;
      if (!(H[id].d < st.date)) { state[id] = '다음 경기부터'; continue; }
      let on = false, why = '';
      if (id === 'hr') { on = pl.bat === 'power'; why = on ? '장타 노리기 계획' : '장타 노리기를 고르지 않음'; }
      else if (id === 'pinch') { on = st.lvl === 'kbo' && !!use && !use.start; why = use && use.start ? '비활성 — 오늘 선발' : on ? '대타 대기' : '1군 벤치가 아님'; }
      else if (id === 'oct') { on = post; why = post ? '포스트시즌' : '정규시즌'; }
      else if (id === 'steal') { on = true; why = '도루 판정'; }
      state[id] = (on ? '활성 · ' : '') + why;
      if (!on) continue;
      const g = t[6], cur = out[g];
      if (!cur || t[4] > TRT[cur][4] || (t[4] === TRT[cur][4] && H[id].d < H[cur].d)) out[g] = id;
    }
    return { out, state };
  }
  function trApply(st, r) {   // putMe: 그날 경기 판정 입력에만 임시로 더한다
    const { out } = trToday(st); st.trFx = null;
    for (const g in out) { const k = TRT[out[g]][5]; r[k] = clamp(r[k] + TR_FX, 20, 99); (st.trFx || (st.trFx = { date: st.date })).ids = ((st.trFx || {}).ids || []).concat([out[g]]); }
    return r;
  }
  const trFat = st => { const H = st.trait || {}; return (!isP(st.me.pos) && H.iron) || (st.me.pos === 'SP' && H.eater) ? TR_FAT : 1; };
  // 경기 기록 누적 (proAfter): 1군 정규시즌 kb · 포스트시즌 pd
  const myRow = box => { for (const t in (box && box.b) || {}) for (const r of box.b[t]) if (r[0] === 'ME') return r; return null; };
  function trGame(st, kb, pd, box) {
    const y = st.lg.year, gid = box && box.id, row = myRow(box), ph = !!(row && /^PH/.test(row[14] || ''));   // 박스 [14]: PH·PHF = 대타로 들어옴
    if (kb && ph && row[2]) { const a = tlOf(st, y).ph; a[0] += row[2]; a[1] += row[3]; a[2] += row[4]; }
    if (pd && pd.b.PA) { const o = st.tpo || (st.tpo = [0, 0, 0, 0, 0]), row = [pd.b.PA, pd.b.AB, pd.b.H, pd.b.BB, pd.b.H + pd.b.D + 2 * pd.b.T + 3 * pd.b.HR]; row.forEach((v, i) => o[i] += v); (st.tpoR || (st.tpoR = [])).push(row); while (st.tpoR.reduce((a, x) => a + x[0], 0) - st.tpoR[0][0] >= 40) st.tpoR.shift(); }
    const g = kb || pd;
    if (g && g.p.BF) { (st.tbf || (st.tbf = [])).push([g.p.BF, g.p.BB]); while (st.tbf.reduce((a, x) => a + x[0], 0) - st.tbf[0][0] >= 50) st.tbf.shift(); }
    if (g && (g.b.PA || g.p.outs)) { (st.tfat || (st.tfat = [])).push(Math.round((st.tr || {}).fat || 0)); st.tfat = st.tfat.slice(-10); }
    if (g && st.trFx && st.trFx.date === st.date) for (const id of st.trFx.ids || []) { const h = st.trait[id]; if (h && (id !== 'steal' || g.b.SB + g.b.CS) && (id !== 'pinch' || ph)) { h.n++; h.last = st.date; h.g = gid; } }
    trTick(st);
  }
  function trSeasonEnd(st) {   // 정규시즌 끝: 철강왕 표본 (팀 경기 90%)
    const lg = st.lg, s = lg.cur.stats.ME, me = M.leagueStandings(lg).find(x => x.id === lg.my), tg = me ? me.w + me.l + (me.t || 0) : 0;
    const T0 = tlOf(st, lg.year); T0.G = s ? Math.max(s.b.G, s.p.G) : 0; T0.tg = tg; T0.iron = tg > 0 && T0.G >= tg * 0.9;
    trTick(st);
    for (const y of Object.keys(st.tl)) if (+y < lg.year - 3) delete st.tl[y];
  }
  // ---------- 약점 진단 태그 (20-5): 능력치 패널티 없이 진단만, 다음 평가에서 원인이 풀리면 해제 ----------
  const TAGX = { '유리몸': '재발 관리', '큰 경기 긴장': '경기 복기', '좌투수 약점': '좌투 대응 훈련', '제구 난조': '제구 훈련', '후반기 체력 저하': '회복 일정', '느린 적응': '면담', '슬럼프 장기화': '심리 상담·계획 재평가' };
  function tagEval(st) {   // 매달 첫 주
    if (st.phase !== 'pro') return;
    const has = t => (st.tags || []).includes(t), set = (t, on, why) => {
      if (on && !has(t)) { st.tags = (st.tags || []).concat([t]); (st.tagD || (st.tagD = {}))[t] = st.date; mail(st, { cat: '코치', from: '전력분석팀', title: `진단 태그: ${t}`, body: `${why}\n능력치는 그대로다. 추천: ${TAGX[t]}.` }); }
      else if (!on && has(t) && t !== '유리몸') { st.tags = st.tags.filter(x => x !== t); mail(st, { cat: '코치', from: '전력분석팀', title: `진단 태그 해제: ${t}`, body: '원인이 풀렸다.' }); }
    };
    const R = st.tpoR || [], sm = i => R.reduce((a, x) => a + x[i], 0), pa = sm(0);
    if (pa >= 40 || has('큰 경기 긴장')) { const ops = pa ? (sm(2) + sm(3)) / pa + (sm(1) ? sm(4) / sm(1) : 0) : 1; set('큰 경기 긴장', pa >= 40 && ops < 0.5, `최근 가을야구 ${pa}타석 OPS ${ops.toFixed(3)}.`); }
    if (isP(st.me.pos)) { const B0 = st.tbf || [], bf = B0.reduce((a, x) => a + x[0], 0), bb = B0.reduce((a, x) => a + x[1], 0); if (bf >= 50 || has('제구 난조')) set('제구 난조', bf >= 50 && bb / bf >= 0.15, `최근 ${bf}타자 사사구율 ${Math.round(bb / Math.max(1, bf) * 100)}%.`); }
    const F = st.tfat || []; if (F.length >= 10 || has('후반기 체력 저하')) set('후반기 체력 저하', F.length >= 10 && F.reduce((a, x) => a + x, 0) / F.length >= 75, `최근 10경기 평균 피로 ${Math.round(F.reduce((a, x) => a + x, 0) / Math.max(1, F.length))}.`);
    const r40 = st.r40 || [], q = i => r40.reduce((a, x) => a + x[i], 0), p40 = q(0), ops40 = p40 ? (q(2) + q(3)) / p40 + (q(1) ? q(4) / q(1) : 0) : 1;
    if (st.moved && dayDiff(st.moved.d, st.date) >= 150) st.moved = null;   // 이적 뒤 표본이 끝내 모이지 않으면 버린다
    if (st.moved && dayDiff(st.moved.d, st.date) >= 30) { const s = st.lg.cur.stats.ME, b0 = st.moved.b; const d = s ? { PA: s.b.PA - b0[0], AB: s.b.AB - b0[1], H: s.b.H - b0[2], BB: s.b.BB - b0[3], TB: s.b.H + s.b.D + 2 * s.b.T + 3 * s.b.HR - b0[4] } : null; if (d && d.PA >= 30 && !isP(st.me.pos)) { st.moved = null; set('느린 적응', (d.H + d.BB) / d.PA + (d.AB ? d.TB / d.AB : 0) < 0.55, `이적 뒤 첫 30일 ${d.PA}타석 OPS ${((d.H + d.BB) / d.PA + (d.AB ? d.TB / d.AB : 0)).toFixed(3)}.`); } }
    if (!st.moved && has('느린 적응') && p40 >= 40 && ops40 >= 0.65) set('느린 적응', false);
    const sl = st.slumps || []; if (sl.length >= 2 && dayDiff(sl[sl.length - 2], sl[sl.length - 1]) <= 35 && dayDiff(sl[sl.length - 1], st.date) <= 31) set('슬럼프 장기화', true, '슬럼프 경보가 두 번 이어졌다.');
    else if (has('슬럼프 장기화') && p40 >= 40 && ops40 >= 0.65) set('슬럼프 장기화', false);
  }
  function trPanel(st) {
    if (st.phase !== 'pro') return '';
    const H = st.trait || {}, { state } = trToday(st), mine = trMine(st);
    const have = mine.filter(id => H[id]), chase = mine.filter(id => !H[id] && !TR_NA[id]), na = mine.filter(id => TR_NA[id]);
    const bar = r => `<span class="l-bar" style="display:inline-block;width:60px;height:6px;background:#e5e1d8;border-radius:3px;vertical-align:middle"><span style="display:block;height:6px;width:${Math.round(Math.min(1, r || 0) * 100)}%;background:#4a7a4a;border-radius:3px"></span></span>`;
    return `<div class="panel small"><h3>🏷 특성 노트</h3>
      <div class="tiny muted">조건을 채우면 획득 메일이 오고 다음 경기부터 그 장면의 판정 입력에만 +${TR_FX} (원래 능력치·OVR 그대로). 한 판정에는 가장 구체적인 특성 하나만.</div>
      <b>보유</b>${have.length ? have.map(id => `<div>· <b>${TRT[id][0]}</b> — ${esc(TRT[id][3])}<br><span class="tiny muted">${dTxt(H[id].d)} 획득 (${esc(H[id].why)}) · ${TRT[id][5] ? esc(state[id] || '') : TRT[id][4] === 0 ? '항상 적용' : '엔진 장면 연결 전'} · 발동 ${H[id].n}경기${H[id].last ? ` (최근 ${mdTxt(H[id].last)})` : ''}</span></div>`).join('') : '<div class="muted">아직 없음</div>'}
      <b>도전 중</b>${chase.map(id => { const r = trCheck(st, id); return `<div>${bar(r.rate)} ${TRT[id][0]} <span class="tiny muted">${esc(r.cur)} · ${esc(TRT[id][2])}</span></div>`; }).join('')}
      <div class="tiny muted" style="margin-top:4px">기록 수집 전: ${na.map(id => `${TRT[id][0]}(${TR_NA[id]})`).join(' · ')} — 엔진이 그 기록을 주지 않아 진행률을 추정하지 않는다</div>
      <b>약점 진단</b>${(st.tags || []).length ? st.tags.map(t => `<div>· ${esc(t)} → 추천: ${TAGX[t] || '-'}</div>`).join('') : '<div class="muted">없음</div>'}</div>`;
  }

  // ---------- ② 노화 원장 (7-8): 같은 연말 결산을 다시 돌려도 하락은 한 번, 되찾은 양도 기록 ----------
  function agLedger(st) { return st.agL || (st.agL = {}); }
  function yearAgingL(st) {
    const y = st.lg ? st.lg.year : st.me.age, L = agLedger(st);
    if (L[y]) return false;
    const r0 = Object.assign({}, st.me.r);
    yearAging(st);
    const drop = {}; for (const k of mainK(st.me)) { const d = r1(r0[k] - st.me.r[k]); if (d > 0) drop[k] = d; }
    L[y] = { age: st.me.age, type: st.me.ag.type, ev: st.me.ag.last || null, drop, rec: {} };
    return true;
  }
  function agRec(st, k) { const L = agLedger(st), ys = Object.keys(L).sort(); for (let i = ys.length - 1; i >= 0; i--) { const e = L[ys[i]]; if ((e.drop[k] || 0) > (e.rec[k] || 0)) { e.rec[k] = r1((e.rec[k] || 0) + 1); return; } } }
  function agPanel(st) {
    const L = agLedger(st), ys = Object.keys(L).sort().reverse(); if (!ys.length) return '';
    return `<div class="panel small"><h3>노화 원장</h3>${ys.slice(0, 8).map(y => { const e = L[y], ks = Object.keys(e.drop); return `<div>${y} · ${kAge(e.age)}세 ${e.ev === 'crash' ? '급락' : e.ev === 'hold' ? '유지' : ''} — ${ks.length ? ks.map(k => `${KO[k]} −${e.drop[k]}${e.rec[k] ? ` (복구 ${Math.min(e.rec[k], e.drop[k])})` : ''}`).join(' · ') : '하락 없음'}</div>`; }).join('')}</div>`;
  }

  // ---------- ③ 시설 (24-3) · ⑤ 관리 인력 (24-2): 같은 효과(fx)는 하나만 적용 ----------
  const FAC = {
    indoor: ['실내 훈련장', 20000, '겨울 훈련 일정 (비시즌 예약 1회 = 훈련 1회, 겨울마다 4회)', 'winter'],
    pen: ['개인 불펜장', 10000, '구종 점검 (주 1회 예약 = 불펜 점검 1회)', 'pen'],
    lab: ['분석실', 5000, '과거 상대 비교 (상대 구단별 내 기록)', 'lab'],
    rehab: ['재활 시설', 10000, '복귀 프로그램 (복귀 뒤 재발 위험 증가분 절반)', 'rehab'],
    center: ['트레이닝 센터', 50000, '관리 인력 슬롯 2 → 4', 'slots'],
  };
  const STAFF = {
    trainer: ['트레이너', 300, '주 1회 추가 회복 (휴식 1회와 같게 피로 −20)', 'rec'],
    batc: ['타격 코치', 400, '주간 약점 복기와 추천 훈련', 'batrev'],
    pitc: ['투수 코치', 400, '새 구종 불펜 점검 일정 추가 (주 1회 예약)', 'pen'],
    anal: ['전력분석관', 250, '다음 상대 비교 화면', 'scout'],
    nutr: ['영양관리사', 150, '원정 경기 회복 계획 (원정 출전 피로 −3)', 'away'],
    rehab: ['재활 전문가', 350, '재활 단계와 재발 관리 (복귀 뒤 재발 위험 증가분 절반)', 'rehab'],
    psy: ['심리 상담사', 200, '슬럼프 면담과 계획 재평가 (준비도 +10)', 'psy'],
  };
  const CARE = { cost: 20, fat: 5 }, WINTER_N = 4, LIVE_PCT = 0.1;   // 24-2 개인 관리 20만 원 [GDD v2] · 생활비 연봉 10% [기본값]
  const fxOn = (st, fx) => Object.keys(st.fac || {}).some(k => FAC[k] && FAC[k][3] === fx) || Object.entries(st.staff || {}).some(([k, s]) => s.on && STAFF[k] && STAFF[k][3] === fx);
  const slotsOf = st => fxOn(st, 'slots') ? 4 : 2;
  function mLed(st, t, a) { (st.mled || (st.mled = [])).unshift({ d: st.date, t, a: Math.round(a) }); st.mled = st.mled.slice(0, 80); }
  function spend(st, a, t, key) {   // 결제 키로 이중 차감 방지 (24-4)
    const P = st.paid || (st.paid = {}); if (key && P[key]) return 'dup';
    if ((st.money || 0) < a) return false;
    st.money -= a; if (key) P[key] = st.date; mLed(st, t, -a); return true;
  }
  function facBuy(st, k) { const f = FAC[k]; if (!f || (st.fac || {})[k]) return '이미 있다'; const r = spend(st, f[1], `시설 구입: ${f[0]}`, 'fac|' + k); if (!r) return '자금이 모자란다'; (st.fac || (st.fac = {}))[k] = st.date; log(st, `${f[0]} 마련`); return `${f[0]}을(를) 마련했다`; }
  function staffHire(st, k) {
    const s0 = STAFF[k]; if (!s0) return '';
    const S0 = st.staff || (st.staff = {}); if (S0[k] && S0[k].on) return '이미 고용 중';
    if (Object.values(S0).filter(s => s.on).length >= slotsOf(st)) return `관리 인력 슬롯 ${slotsOf(st)}개가 다 찼다`;
    const m = st.date.slice(0, 7), r = spend(st, s0[1], `${s0[0]} ${m} 선납`, `staff|${k}|${m}`);
    if (r === false) return '자금이 모자란다';
    S0[k] = { on: true, from: st.date }; return `${s0[0]} 고용 (${wonTxt(s0[1])}/월, 이번 달 선납)`;
  }
  function staffFire(st, k) { const s = (st.staff || {})[k]; if (s && s.on) { s.on = false; s.end = st.date; } return `${STAFF[k][0]} 해지 — 다음 결제일부터 청구하지 않는다`; }
  function staffBill(st) {   // 매달 1일 이후 첫 처리일
    const m = st.date.slice(0, 7); if (st.billM === m) return; st.billM = m;
    for (const [k, s] of Object.entries(st.staff || {})) {
      if (!s.on) continue;
      const r = spend(st, STAFF[k][1], `${STAFF[k][0]} ${m} 월급`, `staff|${k}|${m}`);
      if (r === false) { s.on = false; s.stop = st.date; mail(st, { cat: '중요', from: '자산 관리', title: `💳 ${STAFF[k][0]} 자동 연장 중지 — 잔액 부족`, body: `${m} 결제일에 잔액 ${wonTxt(st.money)}으로 ${wonTxt(STAFF[k][1])}을(를) 낼 수 없어 자동 연장을 멈췄다.`, need: { kind: 'staff', who: k, opts: [['pay', '지금 결제하고 계속 (잔액이 있어야 함)'], ['stop', '해지']] } }); }
    }
    const P = st.paid || {}; for (const key of Object.keys(P)) if (P[key] < addDays(st.date, -800)) delete P[key];
  }
  function staffAnswer(st, m, opt) { const k = m.need.who; if (opt === 'pay') { const r = spend(st, STAFF[k][1], `${STAFF[k][0]} ${st.date.slice(0, 7)} 월급`, `staff|${k}|${st.date.slice(0, 7)}`); if (r) st.staff[k].on = true; else mail(st, { cat: '중요', from: '자산 관리', title: '결제 실패', body: `잔액 ${wonTxt(st.money)} — ${STAFF[k][0]}은(는) 멈춘 채로 둔다.` }, true); } }
  function bookFac(st, k) {
    const B0 = st.book || (st.book = []), next = addDays(st.date, 1), off = st.lg.cur.phase === 'off' || st.lg.cur.phase === 'done';
    if (k === 'winter') { if (!fxOn(st, 'winter')) return '실내 훈련장이 없다'; if (!off) return '겨울(비시즌)에만 예약한다'; const n = B0.filter(b => b.fx === 'winter' && b.y === st.lg.year).length; if (n >= WINTER_N) return `올겨울 ${WINTER_N}회를 다 예약했다`; B0.push({ id: (st.bookSeq = (st.bookSeq || 0) + 1), fx: 'winter', date: next, y: st.lg.year }); return `겨울 훈련 예약 (${n + 1}/${WINTER_N})`; }
    if (k === 'pen') { if (!fxOn(st, 'pen')) return '불펜장·투수 코치가 없다'; if (!isP(st.me.pos) && !(st.me.pitches || []).length) return '투수만 쓴다'; if (B0.some(b => b.fx === 'pen' && weekKey(b.date) === weekKey(next))) return '이번 주 예약이 이미 있다'; B0.push({ id: (st.bookSeq = (st.bookSeq || 0) + 1), fx: 'pen', date: next }); return `불펜 점검 예약 (${mdTxt(next)})`; }
    return '';
  }
  function fxDaily(st) {   // proDay 맨 앞: 예약 소비(한 번만) · 결제 · 개인 관리
    if (st.phase !== 'pro') return;
    payRun(st); staffBill(st);
    for (const b of st.book || []) {
      if (b.done || b.date > st.date) continue;
      b.done = st.date;
      if (b.fx === 'winter') trainOne(st, isP(st.me.pos) ? 'pitch' : 'pos', st.date);
      else if (b.fx === 'pen') pitchTrain(st, 'pitch', st.date);
      mLed(st, `${b.fx === 'winter' ? '겨울 훈련' : '불펜 점검'} 예약 사용`, 0);
    }
    st.book = (st.book || []).filter(b => !b.done || b.done >= addDays(st.date, -30));
    if (st.care && st.care <= st.date && !st.careDone) { const t = trInit(st); t.fat = Math.max(0, t.fat - CARE.fat); st.careDone = st.care; st.care = null; }
  }
  function careBook(st) {
    const wk = weekKey(st.date); if (st.careWk === wk) return '개인 관리는 주 1회';
    const r = spend(st, CARE.cost, '개인 관리', 'care|' + wk); if (!r) return `잔액이 모자란다 (필요 ${wonTxt(CARE.cost)})`;
    st.careWk = wk; st.care = addDays(st.date, 1); st.careDone = null; return `내일 피로 −${CARE.fat} (잔액 ${wonTxt(st.money)})`;
  }
  function fxWeek(st) {   // 매주 월요일 (프로)
    if (st.phase !== 'pro') return;
    if (fxOn(st, 'rec')) { const t = trInit(st); t.fat = Math.max(0, t.fat + TRAIN.rest.fat); }
    if (fxOn(st, 'batrev') && !isP(st.me.pos)) { const r = st.r40 || [], pa = r.reduce((a, x) => a + x[0], 0), ab = r.reduce((a, x) => a + x[1], 0), h = r.reduce((a, x) => a + x[2], 0); if (pa >= 10) cand(st, 'me', 20, { cat: '코치', from: '개인 타격 코치', title: `타격 복기 — 최근 ${pa}타석 ${avg3(h, ab)}`, body: `최근 ${pa}타석 ${ab}타수 ${h}안타.\n추천 훈련: ${h / Math.max(1, ab) < 0.25 ? '타격 훈련 (준비도 +10)' : '포지션 훈련 (숙련)'}\n좌우·코스별 복기는 엔진에 그 기록이 생기면 붙인다.` }); }
  }
  function vsAdd(st, box, kb) {   // 분석실: 상대 구단별 내 기록
    if (!box || !kb) return; const lg = st.lg, opp = box.a === lg.my ? box.h : box.a, V = st.vsT || (st.vsT = {}), o = V[opp] || (V[opp] = [0, 0, 0, 0, 0, 0, 0]);
    [1, kb.b.PA, kb.b.H, kb.b.HR, kb.b.BB, kb.p.outs, kb.p.ER].forEach((v, i) => o[i] += v || 0);
  }
  function nextOpp(st) { const c = st.lg.cur; for (let i = c.day; i < Math.min(c.sched.length, c.day + 7); i++) { const m = (c.sched[i] || []).find(([a, h]) => a === st.lg.my || h === st.lg.my); if (m) return m[0] === st.lg.my ? m[1] : m[0]; } return null; }
  function assetPanel(st) {
    if (st.phase !== 'pro') return '';
    const S0 = st.staff || {}, on = Object.entries(S0).filter(([, s]) => s.on), fixed = on.reduce((a, [k]) => a + STAFF[k][1], 0), m = st.date.slice(0, 7);
    const L = st.mled || [], inM = L.filter(x => x.d.slice(0, 7) === m), inc = inM.filter(x => x.a > 0).reduce((a, x) => a + x.a, 0), out = -inM.filter(x => x.a < 0).reduce((a, x) => a + x.a, 0);
    const nm = ymd(+m.slice(0, 4) + (m.slice(5) === '12' ? 1 : 0), m.slice(5) === '12' ? 1 : +m.slice(5) + 1, 1);
    let extra = '';
    if (fxOn(st, 'lab') && st.vsT) extra += `<div class="tiny"><b>분석실 · 상대 구단별 내 기록</b><br>${Object.entries(st.vsT).map(([t, o]) => isP(st.me.pos) ? `${tName(st, t)} ${o[0]}경기 ${Math.floor(o[5] / 3)}이닝 평균자책 ${o[5] ? r2(o[6] * 27 / o[5]) : '-'}` : `${tName(st, t)} ${o[0]}경기 ${o[1]}타석 ${o[2]}안타 ${o[3]}홈런`).join('<br>')}</div>`;
    if (fxOn(st, 'scout') && st.lg.cur.phase === 'reg') { const t = nextOpp(st); if (t) { const s = M.leagueStandings(st.lg).find(x => x.id === t), top = Object.entries(st.lg.cur.stats).filter(([, x]) => x.t === t && x.b.PA >= 30).sort((a, b) => b[1].b.HR - a[1].b.HR).slice(0, 3).map(([id, x]) => `${(st.lg.players[id] || {}).name || id} ${x.b.HR}홈런 ${avg3(x.b.H, x.b.AB)}`); extra += `<div class="tiny"><b>전력분석관 · 다음 상대 ${tName(st, t)}</b> ${s ? `${s.rank}위 ${s.w}승 ${s.l}패` : ''}<br>${top.join(' · ') || '표본 부족'}</div>`; } }
    return `<div class="panel small"><h3>💼 개인 관리·관리 인력·시설</h3>
      <div>보유 자금 <b>${wonTxt(st.money)}</b> · 이번 달 수입 ${wonTxt(inc)} · 지출 ${wonTxt(out)} · 고정 지출 ${wonTxt(fixed)}/월 · ${mdTxt(nm)} 예상 잔액 ${wonTxt(Math.max(0, (st.money || 0) + payNext(st, nm) - fixed))}</div>
      <div class="tiny muted">통산 수입(실수령) ${wonTxt(st.earned)} · 생활비 월급의 ${LIVE_PCT * 100}% 자동 공제 · 인력은 언제든 해지할 수 있고 다음 결제일(${mdTxt(nm)})부터 청구가 멈춘다</div>
      <div style="margin-top:6px"><b>개인 관리</b> ${wonTxt(CARE.cost)} · 다음 날 피로 −${CARE.fat} · 주 1회 <button class="btn small" data-act="l-care" ${st.careWk === weekKey(st.date) || (st.money || 0) < CARE.cost ? 'disabled' : ''}>예약</button></div>
      <div style="margin-top:6px"><b>관리 인력</b> (슬롯 ${on.length}/${slotsOf(st)})</div>
      ${Object.entries(STAFF).map(([k, s]) => `<div class="row" style="gap:6px"><span>${s[0]} <span class="tiny muted">${wonTxt(s[1])}/월 · ${esc(s[2])}${S0[k] && S0[k].stop && !S0[k].on ? ' · 잔액 부족으로 멈춤' : ''}</span></span><span class="spacer"></span>${S0[k] && S0[k].on ? `<button class="btn small" data-act="l-staff" data-v="-${k}">해지</button>` : `<button class="btn small" data-act="l-staff" data-v="${k}" ${on.length >= slotsOf(st) || (st.money || 0) < s[1] ? 'disabled' : ''}>고용</button>`}</div>`).join('')}
      <div style="margin-top:6px"><b>시설</b> <span class="tiny muted">같은 효과는 한 번만 적용 (재활 시설 + 재활 전문가 = 한 번)</span></div>
      ${Object.entries(FAC).map(([k, f]) => `<div class="row" style="gap:6px"><span>${f[0]} <span class="tiny muted">${wonTxt(f[1])} · ${esc(f[2])}</span></span><span class="spacer"></span>${(st.fac || {})[k] ? (k === 'indoor' ? `<button class="btn small" data-act="l-book" data-v="winter">겨울 훈련 예약</button>` : k === 'pen' ? `<button class="btn small" data-act="l-book" data-v="pen">불펜 점검 예약</button>` : '<span class="tiny">보유</span>') : `<button class="btn small" data-act="l-fac" data-v="${k}" ${(st.money || 0) < f[1] ? 'disabled' : ''}>구입</button>`}</div>`).join('')}
      ${!(st.fac || {}).pen && fxOn(st, 'pen') ? '<div class="row"><span class="tiny">투수 코치 불펜 점검</span><span class="spacer"></span><button class="btn small" data-act="l-book" data-v="pen">예약</button></div>' : ''}
      ${(st.book || []).filter(b => !b.done).length ? `<div class="tiny">예약: ${(st.book || []).filter(b => !b.done).map(b => `${mdTxt(b.date)} ${b.fx === 'winter' ? '겨울 훈련' : '불펜 점검'}`).join(' · ')}</div>` : ''}
      ${extra}
      <details class="tiny"><summary>자금 원장 (최근 ${Math.min(10, L.length)}건)</summary>${L.slice(0, 10).map(x => `<div>${mdTxt(x.d)} ${esc(x.t)} ${x.a ? (x.a > 0 ? '+' : '') + wonTxt(x.a).replace(/^/, '') : ''}</div>`).join('')}</details></div>`;
  }

  // ---------- ⑥ 진행 설정: 지정 항목 자동 투자 · 사건별 정지 ----------
  const AINV = { cfg: 'v3-2026.12', step: 10 };
  function ainvOf(st) { return st.ainv || (st.ainv = { on: false, keys: [], min: 0, max: 20, cfg: AINV.cfg }); }
  function ainvRun(st) {   // 경기 뒤: 지정 항목만 우선순위대로 한 칸씩. 최저 잔액 · 항목별 목표(잠재치) · 경기당 최대 지출 먼저 검사
    const A = st.ainv; if (!A || !A.on || !A.keys.length) return 0;
    if (A.cfg !== AINV.cfg) { A.on = false; mail(st, { cat: '중요', from: '진행 설정', title: '자동 투자 재동의 필요', body: '상한이나 비용 규칙이 바뀌어 자동 투자를 껐다. 설정에서 다시 켜 주세요.' }, true); return 0; }
    const me = st.me; let spent = 0, n = 0;
    for (let guard = 0; guard < 60; guard++) {
      let did = false;
      for (const k of A.keys) {
        const c = buyCost(me, k); if (c == null || me.r[k] >= me.pot[k]) continue;
        if (st.credit - c < A.min || spent + c > A.max) continue;
        buy(st, k); spent = r2(spent + c); n++; did = true; break;
      }
      if (!did) break;
    }
    return n;
  }
  const STOPK = { natl: '대표 발탁', rec: '첫 대기록·신기록', trait: '특성 획득' };
  const stopOn = (st, k) => ((st.stopOn || {})[k]) !== false;
  function autoPanel(st) {
    const A = ainvOf(st), me = st.me;
    return `<div class="panel small"><h3>⚙ 진행 설정</h3>
      <label class="row" style="gap:6px"><input type="checkbox" data-act="l-ainv" ${A.on ? 'checked' : ''}> 경기 뒤 지정 항목 자동 투자</label>
      <div class="tiny muted">누른 순서가 우선순위. 항목별 목표 = 잠재치까지 · 최저 잔액과 경기당 최대 지출을 먼저 검사하고 살 수 있는 게 없으면 멈춘다.</div>
      <div class="row wrap" style="gap:4px">${mainK(me).map(k => { const i = A.keys.indexOf(k); return `<button class="btn small ${i >= 0 ? '' : 'ghost'}" data-act="l-ainvk" data-v="${k}">${i >= 0 ? i + 1 + '. ' : ''}${KO[k]}</button>`; }).join('')}</div>
      <div class="row" style="gap:6px;margin-top:4px">최저 잔액 <button class="btn small ghost" data-act="l-ainvm" data-v="min-">−</button><b>${A.min}</b><button class="btn small ghost" data-act="l-ainvm" data-v="min+">＋</button> · 경기당 최대 <button class="btn small ghost" data-act="l-ainvm" data-v="max-">−</button><b>${A.max}</b><button class="btn small ghost" data-act="l-ainvm" data-v="max+">＋</button></div>
      <div style="margin-top:6px"><b>사건별 정지</b> ${Object.entries(STOPK).map(([k, t]) => `<label class="row" style="gap:6px;display:inline-flex"><input type="checkbox" data-act="l-stop" data-v="${k}" ${stopOn(st, k) ? 'checked' : ''}> ${t}</label>`).join(' ')}</div>
      <div class="tiny muted">기한 있는 응답(계약·제안 마감)은 끌 수 없다 — 답할 때까지 진행이 멈춘다.</div></div>`;
  }
  // 타순 한 바퀴 넘기기 (D01·D02): 같은 타순 자리에 다시 오면 멈춘다(선수 ID가 바뀌어도). 내가 강판되면 즉시 끝
  function roundCheck(R, v) {
    if (!R) return null;
    const my = v.mine, pc = v.cur && v.cur[my];
    if (!pc || !pc.p || pc.p.id !== 'ME') return 'pulled';
    if (R.inn != null) return v.inn !== R.inn ? "round" : null;   // 159차: 이번 이닝 넘기기 — 다음 이닝 내 수비에서 멈춘다
    if (v.half === my) return null;
    const slot = (v.idx[v.half] || 0) % 9;
    if (R.slot == null) { R.slot = slot; R.seen = 0; return null; }
    if (slot !== R.last) { R.last = slot; R.seen++; }
    return R.seen > 0 && slot === R.slot ? 'round' : null;
  }

  // ---------- ⑦ 역대 기록실 (22-1): 이 인생의 프로 첫 해부터 리그 전체 통산 ----------
  const ATC = [['HR', '홈런', 'b'], ['H', '안타', 'b'], ['SB', '도루', 'b'], ['K', '탈삼진', 'p'], ['W', '승리', 'p'], ['SV', '세이브', 'p']];
  function atOf(st) { return st.at || (st.at = { y0: st.lg ? st.lg.year : null, p: {}, book: {}, news: {}, art: [] }); }
  function atAddSeason(st) {   // 정규시즌 종료 때 한 번 (연도 키로 중복 방지)
    const A = atOf(st), lg = st.lg; if (A.done === lg.year) return; A.done = lg.year;
    for (const [id, s] of Object.entries(lg.cur.stats)) {
      const e = A.p[id] || (A.p[id] = { n: id === 'ME' ? st.me.name : (lg.players[id] || {}).name || id, v: [0, 0, 0, 0, 0, 0] });
      e.t = s.t; ATC.forEach(([k, , side], i) => e.v[i] += s[side][k] || 0); e.y = lg.year;
    }
    // 크기: 은퇴한 선수 중 어느 부문 상위 50에도 없는 사람은 지운다
    const keep = new Set(['ME']); ATC.forEach((c, i) => Object.entries(A.p).sort((a, b) => b[1].v[i] - a[1].v[i]).slice(0, 50).forEach(([id]) => keep.add(id)));
    for (const id of Object.keys(A.p)) if (!keep.has(id) && !lg.players[id]) delete A.p[id];
    atBook(st, true);
  }
  function atRows(st, ci) {   // 시즌 중이면 올해 기록을 더한 값
    const A = atOf(st), lg = st.lg, live = lg && A.done !== lg.year && lg.cur.stats, out = {};
    for (const [id, e] of Object.entries(A.p)) out[id] = { id, n: e.n, t: e.t, v: e.v[ci] };
    if (live) for (const [id, s] of Object.entries(lg.cur.stats)) { const o = out[id] || (out[id] = { id, n: id === 'ME' ? st.me.name : (lg.players[id] || {}).name || id, t: s.t, v: 0 }); o.v += s[ATC[ci][2]][ATC[ci][0]] || 0; o.t = s.t; }
    const L = Object.values(out).filter(x => x.v > 0).sort((a, b) => b.v - a.v || (a.id === 'ME' ? -1 : 0));
    let rank = 0; L.forEach((x, i) => { if (i === 0 || x.v !== L[i - 1].v) rank = i + 1; x.rank = rank; x.tie = (L[i - 1] && L[i - 1].v === x.v) || (L[i + 1] && L[i + 1].v === x.v); });
    return L;
  }
  function chaseTxt(L, id, cat) {   // 기록 추격 카드: 공동 순위까지 · 단독 추월까지
    const me = L.find(x => x.id === id); if (!me) return null;
    const up = L.filter(x => x.v > me.v), tgt = up.length ? up[up.length - 1] : null;
    const head = `통산 ${me.v}${cat}, 역대 ${me.tie ? '공동 ' : ''}${me.rank}위.`;
    if (!tgt) { const nx = L.find(x => x.v < me.v); return `${head}${nx ? ` ${nx.rank}위와 ${me.v - nx.v}개 차.` : ''}`; }
    const same = L.filter(x => x.v === tgt.v), d = tgt.v - me.v;
    return `${head} ${tgt.rank}위 ${tgt.n}${same.length > 1 ? ` 외 ${same.length - 1}명` : ''}과(와) 공동 순위까지 ${d}개, 단독 추월까지 ${d + 1}개.`;
  }
  function atBook(st, quiet) {   // 통산 1위(단독) 보유자가 바뀌면 신기록 기사 (이전·신규 보유자 ID·구단·경기·수치 저장)
    const A = atOf(st);
    ATC.forEach(([k, cat], ci) => {
      const L = atRows(st, ci), top = L[0]; if (!top || (L[1] && L[1].v === top.v)) return;
      const b = A.book[ci];
      if (b && b.id === top.id) { b.v = top.v; return; }
      if (b && top.v <= b.v) return;
      const nb = { id: top.id, n: top.n, t: top.t, v: top.v, d: st.date, g: top.id === 'ME' ? (st.recent && st.recent[0] ? st.recent[0].date : st.date) : null, prev: b ? { id: b.id, n: b.n, t: b.t, v: b.v, d: b.d } : null };
      A.book[ci] = nb;
      if (!b) return;   // 처음 채울 때는 기사 없음
      const key = `rec|${ci}|${top.id}|${st.lg.year}|new`; if (A.news[key]) return; A.news[key] = 1;
      const art = { key, ci, id: top.id, v: top.v, d: st.date };
      A.art.unshift(art); A.art = A.art.slice(0, 40);
      const m = mail(st, { cat: '기록', from: '기록위원회', title: `📜 통산 ${cat} 1위 — ${top.n} ${top.v}`, body: `${top.n}(${tName(st, top.t)})이(가) 통산 ${cat} ${top.v}개로 단독 1위에 올랐다.\n이전 보유: ${b.n}(${tName(st, b.t)}) ${b.v}개 (${dTxt(b.d)}부터).\n집계: ${A.y0}년부터 이 리그.`, stopK: top.id === 'ME' ? 'rec' : null }, top.id === 'ME');
      art.mail = m.id;
    });
  }
  function atFix(st, id, ci, delta) {   // 기록 정정: 영향받은 부문만 다시 계산하고, 결과가 바뀐 기사에 정정 표시
    const A = atOf(st), e = A.p[id]; if (!e) return;
    e.v[ci] += delta;
    const L = atRows(st, ci), top = L[0], b = A.book[ci];
    if (!b) return;
    const still = top && top.id === b.id && !(L[1] && L[1].v === top.v);
    if (still) { b.v = top.v; return; }
    for (const a of A.art) if (a.ci === ci && a.id === b.id && !a.fixed) { a.fixed = st.date; const m = st.mail.find(x => x.id === a.mail) || st.cand.find(x => x.id === a.mail); if (m && !/^\[정정\]/.test(m.title)) { m.title = '[정정] ' + m.title; m.body += `\n\n— ${dTxt(st.date)} 기록 정정으로 순위가 바뀌었다.`; } }
    A.book[ci] = b.prev && (!top || top.id !== b.id) ? Object.assign({}, b.prev, { prev: null }) : null;
    if (top && !(L[1] && L[1].v === top.v)) { const cur = A.book[ci]; if (!cur || cur.id !== top.id) { A.book[ci] = { id: top.id, n: top.n, t: top.t, v: top.v, d: st.date, prev: cur }; } else cur.v = top.v; }
  }
  function recRoom(st) {
    const ci = +(UI.recC || 0), L = atRows(st, ci), A = atOf(st), my = chaseTxt(L, 'ME', ['홈런', '안타', '도루', '탈삼진', '승', '세이브'][ci]);
    const b = A.book[ci];
    return `<div class="panel"><h3>📚 역대 기록실 — 통산 ${ATC[ci][1]}</h3>
      <div class="seg wrap">${ATC.map(([, n], i) => `<button class="${i === ci ? 'on' : ''}" data-act="l-recc" data-v="${i}">${n}</button>`).join('')}</div>
      ${my ? `<div class="small" style="margin:6px 0;padding:6px;background:#f6f1e4;border-radius:6px">🎯 ${esc(my)}</div>` : ''}
      ${b ? `<div class="tiny muted">기록 보유: ${esc(b.n)}(${esc(tName(st, b.t))}) ${b.v}${b.prev ? ` · 이전 ${esc(b.prev.n)} ${b.prev.v}` : ''}</div>` : ''}
      <table class="tbl small" style="width:100%"><tr><th>순위</th><th>선수</th><th>구단</th><th>통산</th></tr>${L.slice(0, 20).map(x => `<tr ${x.id === 'ME' ? 'style="font-weight:700;background:#fff6d8"' : ''}><td>${x.tie ? '공동 ' : ''}${x.rank}</td><td>${esc(x.n)}</td><td>${esc(tName(st, x.t))}</td><td>${x.v}</td></tr>`).join('')}${(() => { const me = L.find(x => x.id === 'ME'); return me && me.rank > 20 ? `<tr style="font-weight:700"><td>${me.rank}</td><td>${esc(me.n)}</td><td>${esc(tName(st, me.t))}</td><td>${me.v}</td></tr>` : ''; })()}</table>
      <div class="tiny muted">${A.y0 || '-'}년(이 인생의 프로 첫 해)부터 이 리그 1군 정규시즌 집계. 동률은 공동 순위, 다음 순위는 동률 인원만큼 건너뛴다.</div></div>`;
  }

  // ---------- ④ 리그 생태계 점검 (27-1 4단계): 중복 선수 · 소속 누락 · 중복 계약 ----------
  function lgInteg(st) {
    const lg = st.lg, bad = integrity(st); if (!lg) return bad;
    const on = new Set(Object.keys(lg.cards || {})); for (const t of lg.teams) for (const id of t.roster.concat(t.fr || [])) on.add(id);
    for (const t of lg.teams) if (t.id !== lg.my) { const s = new Set(t.roster); if (s.size !== t.roster.length) bad.push(`명단 안 중복 ${t.id}`); }
    let orphan = 0; for (const id of Object.keys(lg.players)) { const p = lg.players[id]; if (!on.has(id) && !p.ret && !(p.ret == null && p.age >= 36) && !/^W:/.test(id)) orphan++; }   // 은퇴 선수 객체는 기록 조회용으로 남는다 (ret = 은퇴 연도)
    if (orphan) bad.push(`소속 없는 선수 ${orphan}명`);
    for (const id of on) if (lg.players[id] && lg.players[id].ret) bad.push(`은퇴 표시된 선수가 명단에 ${id}`);
    return bad;
  }

  // ---------- M7 검산 (27-1 각 단계 통과 기준) ----------
  function testM7(st0) {
    const out = [], ok = (id, pass, got) => out.push([id, !!pass, got]);
    const prev = S0, ns = UI.noSave; UI.noSave = true;
    const cl = () => { const s = JSON.parse(JSON.stringify(st0)); S0 = s; return s; };
    try {
      // 1 특성: 대타의 신 79타석 대기 → 80타석 획득 · 선발이면 비활성 · 대타로 다시 발동
      let s = cl(); const bat = !isP(s.me.pos);
      if (bat) {
        s.trait = {}; s.tl = {}; const y = s.lg.year; tlOf(s, y).ph = [40, 36, 13]; tlOf(s, y - 1).ph = [39, 36, 13]; trTick(s); const t79 = !s.trait.pinch;
        tlOf(s, y).ph = [41, 36, 13]; trTick(s); const t80 = !!s.trait.pinch; const r = trCheck(s, 'pinch');
        s.date = addDays(s.date, 1); s.lvl = 'kbo'; s.use = { start: true, slot: slotOf(s.me.pos) }; putMe(s); const c1 = s.lg.cards.ME.r.con, base = gameR(s).con;
        s.use = { start: false, slot: slotOf(s.me.pos) }; putMe(s); const c2 = s.lg.cards.ME.r.con;
        ok('M7-1 특성 대타의 신', t79 && t80 && c1 === base && r1(c2 - base) === Math.min(TR_FX, r1(99 - base)), `79타석 대기 ${t79} · 80타석(72타수 26안타 .361) 획득 ${t80} · 선발 비활성 ${c1 === base} · 대타 컨택 ${base}→${c2}`);
        s.use = { start: false, slot: slotOf(s.me.pos) }; s.lg.cur.phase = 'post'; s.trait.oct = { d: '2000-01-01', n: 0 }; putMe(s); const both = s.lg.cards.ME.r.con - base;
        ok('20-2 한 판정에 하나만', r1(both) <= TR_FX, `대타의 신 + 가을 사나이 겹침 → 컨택 +${r1(both)} (먼저 얻은 ${s.trFx.ids.join(',')})`);
      } else ok('M7-1 특성', true, '투수 상태 — 대타 검사는 타자 저장에서');
      // 2 노화 원장: 같은 연말 결산 두 번 → 하락 한 번 · 복구 기록
      s = cl(); s.me.age = 36; s.agL = {}; const a0 = Object.assign({}, s.me.r); yearAgingL(s); const a1 = Object.assign({}, s.me.r); const again = yearAgingL(s); const a2 = Object.assign({}, s.me.r);
      const dk = Object.keys(s.agL[s.lg.year].drop)[0]; let recd = '하락 없음';
      if (dk) { s.credit = 999; buy(s, dk); recd = `${KO[dk]} 복구 ${s.agL[s.lg.year].rec[dk] || 0}`; }
      ok('M7-2 노화 원장', !again && JSON.stringify(a1) === JSON.stringify(a2) && Object.keys(s.agL).length === 1, `1회차 하락 ${mainK(s.me).filter(k => a0[k] !== a1[k]).length}개 능력치 · 재실행 ${again ? '또 하락' : '건너뜀'} · ${recd}`);
      // 3 시설: 예약 한 번만 소모 · 같은 효과 중복 없음
      s = cl(); s.money = 100000; s.fac = {}; s.staff = {}; s.paid = {}; s.book = []; s.lg.cur.phase = 'off';
      facBuy(s, 'indoor'); const r3 = bookFac(s, 'winter'); s.date = addDays(s.date, 1); const t = trInit(s), p0 = JSON.stringify(s.me.prof || {}) + (t.prep ? JSON.stringify(t.prep) : '');
      fxDaily(s); const p1 = JSON.stringify(s.me.prof || {}) + JSON.stringify(t.prep); fxDaily(s); const p2 = JSON.stringify(s.me.prof || {}) + JSON.stringify(t.prep);
      facBuy(s, 'rehab'); staffHire(s, 'rehab'); s.inj = { part: '허리', sev: 0, from: s.date, back: s.date, ask: s.date, asked: true, rehab: true }; injDaily(s);
      ok('M7-3 시설 예약·중복 효과', /예약/.test(r3) && p0 !== p1 && p1 === p2 && s.injRisk.mul === r2(1 + (INJ.rehabMul * INJ.limMul - 1) / 2), `${r3} → 1회 소모 ${p0 !== p1} · 두 번째 처리 변화 없음 ${p1 === p2} · 재활 시설+재활 전문가 재발 배율 ${s.injRisk.mul} (한 번만 절반)`);
      // 5 자금: 1,000만 원에서 트레이너+투수 코치 선납 → 300만 원 · 다음 결제일 부족 → 자동 연장 중지 · 같은 달 재결제 없음
      s = cl(); s.money = 1000; s.staff = {}; s.paid = {}; s.mled = []; s.fac = {}; s.billM = s.date.slice(0, 7);
      staffHire(s, 'trainer'); staffHire(s, 'pitc'); const left = s.money; staffBill(s); const same = s.money;
      s.date = ymd(+s.date.slice(0, 4) + 1, 1, 2); const nm0 = s.mail.length; staffBill(s); staffBill(s); const stopped = Object.values(s.staff).filter(x => !x.on).length, mails = s.mail.slice(0, s.mail.length - nm0).filter(m => /자동 연장 중지/.test(m.title)).length;
      ok('M7-5 결제 안전장치', left === 300 && same === 300 && s.money >= 0 && stopped >= 1, `선납 뒤 ${wonTxt(left)} · 같은 달 재결제 없음 ${same === 300} · 다음 달 잔액 ${wonTxt(s.money)} · 연장 중지 ${stopped}명 (메일 ${mails}통)`);
      // 5 재활: 제한 복귀 2경기 = 실제 선발 없음
      s = cl(); s.injLim = { n: 2, part: '허리' }; const u1 = todayUse(s, { idx: 0 });
      ok('M7-5 복귀 제한과 실제 출전', u1 && u1.start === false && /제한 복귀/.test(u1.why), `${u1 && u1.why}`);
      // 6 자동화: 타순 넘기기 — 같은 타순 자리(대타로 ID가 바뀌어도) 앞에서 정지 · 강판되면 즉시 종료
      const mk = (idx, pid) => ({ mine: 0, half: 1, idx: { 0: 0, 1: idx }, cur: { 0: { p: { id: pid } } } });
      const R0 = {}; const seq = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(i => roundCheck(R0, mk(i, 'ME')));
      const R1 = {}; roundCheck(R1, mk(4, 'ME')); roundCheck(R1, mk(5, 'ME')); roundCheck(R1, mk(6, 'ME')); roundCheck(R1, mk(7, 'ME')); const pulled = roundCheck(R1, mk(8, 'P77'));
      ok('M7-6 D01·D02 타순 넘기기', seq.indexOf('round') === 9 && pulled === 'pulled', `5번 자리 → 한 바퀴 뒤 다음 5번 앞 정지 (${seq.indexOf('round') + 1}번째 타자) · 8번 뒤 강판 → ${pulled === 'pulled' ? '즉시 종료' : '계속'}`);
      // 6 계약 마감 자동 정지: 기한 있는 응답이 있으면 진행이 멈춘다 (설정으로 끌 수 없음)
      s = cl(); s.stopOn = { natl: false, rec: false, trait: false }; mail(s, { cat: '중요', title: '검산 제안', need: { kind: 'test', opts: [['a', 'a']] } });
      ok('M7-6 계약 마감 정지', needOpen(s), `답할 때까지 진행 정지 ${needOpen(s)} (사건별 정지를 모두 꺼도)`);
      // 7 기록실: 공동 5위와 단독 추월 구분 · 정정 뒤 기사와 순위 동기화
      s = cl(); s.at = { y0: 2030, p: {}, book: {}, news: {}, art: [], done: s.lg.year }; const add = (id, n, v) => s.at.p[id] = { n, t: s.lg.my, v: [v, 0, 0, 0, 0, 0] };
      add('a', '가', 500); add('b', '나', 450); add('c', '다', 440); add('d', '라', 435); add('e', '김민재', 430); add('ME', s.me.name, 427);
      const c6 = chaseTxt(atRows(s, 0), 'ME', '홈런'); add('f', '마', 430); const c7 = chaseTxt(atRows(s, 0), 'ME', '홈런'); const L7 = atRows(s, 0);
      ok('M7-7 공동 순위·단독 추월', /역대 6위/.test(c6) && /공동 순위까지 3개, 단독 추월까지 4개/.test(c6) && /외 1명/.test(c7) && /역대 7위/.test(c7) && L7.find(x => x.id === 'e').rank === 5 && L7.find(x => x.id === 'f').tie, `${c6} / 동률 추가 → ${c7}`);
      s.at.p = {}; add('x', '전 보유자', 400); atBook(s, true); add('ME', s.me.name, 401); atBook(s); const art = s.at.art[0], holder1 = s.at.book[0].id;
      atFix(s, 'ME', 0, -2); const m0 = s.mail.find(x => x.id === art.mail) || s.cand.find(x => x.id === art.mail);
      ok('M7-7 정정 동기화', holder1 === 'ME' && s.at.book[0].id === 'x' && art.fixed && m0 && /^\[정정\]/.test(m0.title) && atRows(s, 0)[0].id === 'x', `신기록 기사 → 정정(401→399) 뒤 보유자 ${s.at.book[0].n} · 기사 '${m0 && m0.title.slice(0, 22)}…'`);
      // 4 리그 생태계 (지금 상태)
      const li = lgInteg(st0); ok('M7-4 리그 생태계', !li.length, li.length ? li.join(' · ') : '중복 선수·소속 누락·중복 계약 0건 (30시즌 점검은 별도 실행)');
    } catch (e) { out.push(['M7 검산 오류', false, e.message + ' ' + (e.stack || '').split('\n')[1]]); }
    S0 = prev; UI.noSave = ns;
    return out;
  }
  // ================================================================
  // M8 밸런스 (27-5 · 1-3 북극성)
  // ================================================================
  // 14-4 피로 [GDD v2]: 야수 선발 +12 · 교체 +5 · 밤 회복 10(B_FAT.daily) · 투수 올림(투구 수 ÷ 3) · 70 이상 제한 기용 · 90 이상 휴식
  const FAT = { start: 12, sub: 5, lim: 70, rest: 90, npBF: 3.9 };   // npBF: 투구 수 기록이 없을 때 상대 타자당 투구 수 [기본값]
  const myPRow = box => { for (const t in (box && box.p) || {}) for (const r of box.p[t]) if (r[0] === 'ME') return r; return null; };
  function gameFat(st, my, box) {
    let f = 0;
    const pit = my.p && (my.p.outs || my.p.BF);
    if (pit) { const r = myPRow(box), np = r && r[11] ? r[11] : Math.round((my.p.BF || 0) * FAT.npBF); f += Math.ceil(np / 3); }
    if (my.b && my.b.PA && !(pit && isP(st.me.pos))) { const r = myRow(box); const start = r ? !r[14] : my.b.PA >= 3; f += start ? FAT.start : FAT.sub; }
    return f;
  }
  // 야수만: 70 이상이면 교체 대기, 90 이상이면 휴식 (투수는 등판 간격·의무 휴식이 따로 있다)
  function fatUse(st) {
    const me = st.me, f = (st.tr || {}).fat || 0;
    if (isP(me.pos) || f < FAT.lim) return null;
    return { start: false, slot: slotOf(me.pos), rest: f >= FAT.rest, why: f >= FAT.rest ? `피로 ${Math.round(f)} — 휴식 (90 이상)` : `피로 ${Math.round(f)} — 제한 기용, 교체만 (70 이상)` };
  }

  // ---------- 시즌 측정 (st.balOn일 때만 — 검산 전용, 실제 저장에는 없다) ----------
  const p99 = a => { a = a.slice().sort((x, y) => x - y); return a.length ? r2(a[Math.min(a.length - 1, Math.floor(a.length * 0.99))]) : null; };
  function balProbe(st, sum, aw) {
    if (!st.balOn) return;
    const lg = st.lg, me = st.me, cur = lg.cur, g = Math.max(1, sum.stats.games || 144);
    const war = {}; for (const x of sum.stats.bat.concat(sum.stats.pit)) war[x.n + '|' + x.t] = x.war;
    const order = Object.entries(war).sort((a, b) => b[1] - a[1]), key = me.name + '|' + ((cur.stats.ME && cur.stats.ME.t) || lg.my), wi = order.findIndex(x => x[0] === key);
    const s = cur.stats.ME, fs = cur.fut && cur.fut.stats.ME, b = s ? s.b : {}, p = s ? s.p : {};
    let cr = 0; for (const lv of ["kbo", "fut"]) if (st.cum[lv]) cr += (st.cum[lv].play || 0) + (st.cum[lv].perf || 0);
    const F = st.balF || [], lgB = { PA: 0, HR: 0, BB: 0, K: 0 }, lgP = { BF: 0, HR: 0, ER: 0, outs: 0 };
    for (const x of sum.stats.bat) { lgB.PA += x.PA; lgB.HR += x.HR; lgB.BB += x.BB; lgB.K += x.K; }
    for (const x of sum.stats.pit) { lgP.BF += x.BF; lgP.HR += x.HR; lgP.ER += x.ER; lgP.outs += x.outs; }
    const svc = st.svc && st.date >= st.svc.from;
    (st.balY || (st.balY = [])).push({
      py: st.proYear, y: lg.year, age: me.age, team: lg.my, svc: svc ? st.svc.kind : null,
      G: (b.G || 0) + (p.G || 0), PA: b.PA || 0, H: b.H || 0, AB: b.AB || 0, HR: b.HR || 0, BB: b.BB || 0, K: b.K || 0, outs: p.outs || 0, GS: p.GS || 0, ER: p.ER || 0, SV: p.SV || 0, pBF: p.BF || 0, pHR: p.HR || 0,
      fPA: fs ? fs.b.PA : 0, fouts: fs ? fs.p.outs : 0,
      war: wi >= 0 ? order[wi][1] : null, wr: wi >= 0 ? wi + 1 : null, mvp: !!(aw && aw.mvp && aw.mvp.id === 'ME'), titles: M.awardsOf(aw, 'ME').length,
      reg: (b.PA || 0) >= 3.1 * g || (p.outs || 0) >= 3 * g || (p.GS || 0) >= 20 || (p.G || 0) >= 50,
      oi: r1(ovrI(me)), od: ovrD(me), cr: r1(cr), crL: Object.fromEntries(Object.entries(st.cum).map(([k, c]) => [k, r1((c.play || 0) + (c.perf || 0))])), bought: st.mBuy || 0,
      why: st.balWhy || null,
      base: (() => { const m = a => { a = a.filter(v => v != null).sort((x, y) => x - y); return a.length ? r1(a[Math.floor(a.length / 2)]) : null; }, pp = y => y.outs * 0.5 + y.K * 0.25 - y.ER * 0.6 - y.BB * 0.2, sp = sum.stats.pit.filter(y => y.GS >= 20), rp = sum.stats.pit.filter(y => !y.GS && y.G >= 30), cl = rp.filter(y => (y.SV || 0) >= 15), su = rp.filter(y => (y.SV || 0) < 15 && y.G >= 50); return { spBF: m(sp.map(y => y.BF)), spPP: m(sp.map(pp)), rpBF: m(rp.map(y => y.BF)), rpPP: m(rp.map(pp)), rpN: rp.length, clBF: m(cl.map(y => y.BF)), clPP: m(cl.map(pp)), clG: m(cl.map(y => y.G)), suBF: m(su.map(y => y.BF)), suPP: m(su.map(pp)), suG: m(su.map(y => y.G)) }; })(),
      t10: order.slice(0, 10).map(x => { const pp = sum.stats.pit.find(y => y.n + '|' + y.t === x[0]); return pp ? (pp.GS > 5 ? 'S' : 'R') : 'B'; }).join('') + ' ' + (order[9] ? r1(order[9][1]) : '') + ' sp' + sum.stats.pit.filter(y => y.GS >= 20).map(y => y.war).sort((a, b) => b - a).slice(0, 10).map(r1).join(',') + ' sv' + sum.stats.pit.filter(y => (y.SV || 0) > 0).sort((a, b) => (b.SV || 0) - (a.SV || 0)).slice(0, 5).map(y => y.SV + '/' + y.G + 'g/' + r1(y.war)).join(','),
      nP: pSet(me).length, nAll: (me.pitches || []).length, sta: me.r.sta,
      fat: F.length ? r1(F.reduce((a, x) => a + x, 0) / F.length) : null, fMax: F.length ? Math.max.apply(null, F) : null, f70: F.filter(x => x >= FAT.lim).length, fG: F.length, fatRest: st.balRest || 0,
      inj: (st.injH || []).filter(h => h.y === lg.year).length, w: st.balWorld ? balWorldRow(st, sum) : undefined,
      lgO: (() => { const q = a => { a = a.sort((x, y) => x - y); return a.length ? [a[Math.floor(a.length * 0.1)], a[Math.floor(a.length / 2)], a[Math.floor(a.length * 0.9)]].map(r1) : null; }; const rb = sum.stats.bat.filter(x => x.PA >= 3.1 * g && x.n !== me.name), top = order.slice(0, 5).map(x => (sum.stats.bat.concat(sum.stats.pit).find(y => y.n + '|' + y.t === x[0]) || {}).ovr); const sp5 = st.lg.teams.map(t => t.roster.map(id => st.lg.players[id]).filter(p => p && p.pos === 'SP' && p.id !== 'ME').map(p => S.ovrAt(p.r, 'SP')).sort((a, b) => b - a)[4]).filter(v => v != null); const rot5 = st.lg.teams.flatMap(t => t.roster.map(id => st.lg.players[id]).filter(p => p && p.pos === 'SP' && p.id !== 'ME').sort((a, b) => S.ovrAt(b.r, 'SP') - S.ovrAt(a.r, 'SP')).slice(0, 5)); return { spSta: q(rot5.map(p => p.r.sta)), spAge: q(rot5.map(p => p.age)), sp: q(sum.stats.pit.filter(x => x.GS >= 20 && x.n !== me.name).map(x => x.ovr)), rp: q(sum.stats.pit.filter(x => x.G >= 50 && !x.GS && x.n !== me.name).map(x => x.ovr)), sp5: q(sp5), reg: q(rb.map(x => x.ovr)), ss: q(rb.filter(x => x.pos === me.pos).map(x => x.ovr)), age: q(rb.map(x => x.age)), top5: top.map(v => v == null ? null : r1(v)) }; })(),
      lg: { hr: r2(lgB.HR / lgB.PA * 100), bb: r2(lgB.BB / lgB.PA * 100), k: r2(lgB.K / lgB.PA * 100), phr: r2(lgP.HR / lgP.BF * 100), era: r2(lgP.ER * 27 / lgP.outs),
        hr99: p99(sum.stats.bat.filter(x => x.PA >= 300 && x.n !== me.name).map(x => x.HR / x.PA * 100)), avg99: p99(sum.stats.bat.filter(x => x.PA >= 300 && x.n !== me.name).map(x => x.H / Math.max(1, x.AB) * 1000)), k99: p99(sum.stats.pit.filter(x => x.outs >= 150 && x.n !== me.name).map(x => x.K / Math.max(1, x.BF) * 100)), era1: p99(sum.stats.pit.filter(x => x.outs >= 3 * g && x.n !== me.name).map(x => -x.ER * 27 / x.outs)) },
      phys: r1(isP(me.pos) ? (me.r.vel + me.r.sta) / 2 : (me.r.spd + me.r.arm + me.r.pow) / 3), r: Object.assign({}, me.r),
    });
    st.balF = []; st.balRest = 0; st.balWhy = null;
  }

  // ---------- 자동 인생 (27-5 T-BAL-1~6): 같은 시드·같은 정책으로 고1부터 프로 n년 차까지 ----------
  // o: { seed, pos, years, inv: 'dir'|'one'|'core'|'even', r: 시작 능력치, school, dir, buy: 연봉으로 크레딧 구매, mil: 'later'|'sangmu' }
  const BAL_INV = {
    one: me => [coreK(me)[0]],
    core: me => coreK(me).slice(0, 3),
    even: me => mainK(me).slice(),
    none: () => [],   // 투자 안 함 (T-BAL-3: 출전·훈련만으로 크는 경로)
  };
  // 포지션 핵심: +1당 내부 OVR 상승이 큰 순서 (지금 능력치 기준)
  function coreK(me) { const o0 = ovrI(me); return mainK(me).map(k => { const r = Object.assign({}, me.r); r[k] += 1; return [k, S.ovrAt(r, simPos(me.pos)) - o0]; }).sort((a, b) => b[1] - a[1]).map(x => x[0]); }
  function balInvest(st, how) {
    const me = st.me, keys = BAL_INV[how](me); let n = 0;
    for (let g = 0; g < 400; g++) {
      const k = keys.filter(x => buyCost(me, x) != null && buyCost(me, x) <= st.credit).sort((a, b) => me.r[a] - me.r[b])[0];
      if (!k) break; buy(st, k); n++;
    }
    if (n) { markPeak(me); putMe(st); }
  }
  function balAns(m, o) {
    const k = m.need.kind, ops = (m.need.opts || []).map(x => x[0]);
    if (k === 'mil') return ops.indexOf(o.mil || 'later') >= 0 ? (o.mil || 'later') : 'sangmu';
    if (k === 'retire') return 'stay';
    if (k === 'fa') return 'keep';
    if (k === 'faEnd' || k === 'faFree') return 'next';
    if (k === 'staff') return 'stop';
    if (k === 'draft') return 'sign';
    if (k === 'fav') return 'any';
    if (k === 'drapp') return 'apply';
    return ops[0] || null;
  }
  function balLife(o) {
    const prev = S0, ns = UI.noSave; UI.noSave = true;
    const t0 = Date.now(), out = { seed: o.seed, pos: o.pos, inv: o.inv || 'dir', hs: [], pro: [], path: [], err: null }, kB = {}, kF = {};
    for (const k in o.B || {}) { kB[k] = B[k]; B[k] = o.B[k]; }
    for (const k in o.F || {}) { kF[k] = FAT[k]; FAT[k] = o.F[k]; }
    try {
      const r = {}; for (const k of BAT.concat(PIT)) r[k] = o.r ? o.r[k] || o.r.all || 43 : 43;
      const st = newLife({ seed: o.seed, name: '밸런스' + o.seed, num: 7, pos: o.pos, bats: 'R', throws: 'R', dir: o.dir || '밸런스', school: o.school || 'mid', r, avatar: 1 });
      st.balOn = true; st.autoInv = (o.inv || 'dir') === 'dir'; S0 = st; if (o.week) st.tr.week = o.week.slice(); if (o.inv && o.inv !== 'dir') st.balInv = o.inv;
      out.oi0 = r1(ovrI(st.me)); out.tier = st.me.tier;
      const years = o.years || 7;
      for (let g = 0; g < 9000; g++) {
        if (st.phase !== 'hs' && st.phase !== 'pro') break;
        if (st.phase === 'pro' && st.proYear > years) break;
        stepDay(st, {});
        for (let i = 0; i < 6; i++) { const m = st.mail.find(x => x.need && !x.done); if (!m) break; const a = balAns(m, o); if (a == null) m.done = 'auto'; else { out.path.push(m.need.kind + ':' + a); answer(m.id, a); } }
        st.awPend.length = 0; st.halt = false;
        if (o.inv && o.inv !== 'dir' && st.credit >= 5) balInvest(st, o.inv);
        if (o.buy && st.phase === 'pro' && (st.mBuy || 0) < B.money.cap && (st.money || 0) > 2000) { buyCredit(st, B.money.cap); if (st.autoInv) autoInvest(st, true); else if (o.inv) balInvest(st, o.inv); }
      }
      out.hs = st.hist.map(h => ({ lv: h.lv, oi: h.oi, od: h.ovr, PA: h.s && h.s.b ? h.s.b.PA : 0, outs: h.s && h.s.p ? h.s.p.outs : 0, aw: (h.aw || []).length }));
      out.pro = st.balY || []; out.phase = st.phase; out.draft = st.draft ? (st.draft.pick || st.draft.rd || null) : null; out.drRd = st.drRes ? st.drRes : null;
      out.ms = Date.now() - t0; out.end = st.date; out.inj = (st.injH || []).length; out.tags = Object.keys(st.tags || {});
    } catch (e) { out.err = e.message + ' ' + (e.stack || '').split('\n')[1]; }
    for (const k in kB) B[k] = kB[k]; for (const k in kF) FAT[k] = kF[k];
    S0 = prev; UI.noSave = ns;
    return out;
  }
  // 요약: 최초 주전 연차 · 첫 MVP 후보(리그 WAR 5위 안 또는 MVP) 연차 · 7년 내 MVP급(WAR 1위 또는 MVP)
  function balSum(o) {
    const P = o.pro || [], live = P.filter(x => !x.svc);
    const reg = live.find(x => x.reg), cand = live.find(x => x.mvp || (x.wr && x.wr <= 5)), top = live.find(x => x.mvp || x.wr === 1);
    // M8 측정 정의 [기본값 해석] 확실한 주전 = 규정 타석(이닝)·선발 20경기·구원 50경기 + 그 시즌 WAR 2(구원 1) 이상 · MVP 후보 = 리그 WAR 10위 안·개인 타이틀·MVP
    const reg2 = live.find(x => (x.PA >= 446 || x.outs >= 432 || x.GS >= 20) && x.war >= 2 || x.G >= 50 && x.outs > 0 && x.war >= 1), cand2 = live.find(x => x.mvp || x.titles > 0 || (x.wr && x.wr <= 10));
    return { seed: o.seed, pos: o.pos, tier: o.tier, oi0: o.oi0, hsEnd: (o.hs.filter(h => /^고/.test(h.lv)).slice(-1)[0] || {}).oi, reg: reg ? reg.py : null, cand: cand ? cand.py : null, top: top ? top.py : null, reg2: reg2 ? reg2.py : null, cand2: cand2 ? cand2.py : null, oi: P.map(x => x.oi), cr: P.map(x => x.cr), fat: P.map(x => x.fat), f70: P.map(x => x.f70), inj: o.inj, err: o.err, ms: o.ms };
  }
  // ---------- 27-5 30시즌 자동 검증: 같은 시드로 기준안·변경안을 돌려 연도별 리그 합계·분포를 CSV로 ----------
  function balWorldRow(st, sum) {
    const lg = st.lg, cur = lg.cur, q = a => { a = a.filter(v => v != null).sort((x, y) => x - y); return a.length ? [a[Math.floor(a.length * 0.1)], a[Math.floor(a.length / 2)], a[Math.floor(a.length * 0.9)]].map(r1) : [null, null, null]; };
    const bat = sum.stats.bat, pit = sum.stats.pit, B0 = { PA: 0, AB: 0, H: 0, young: 0 }, P0 = { outs: 0, young: 0 };
    for (const x of bat) { B0.PA += x.PA; B0.AB += x.AB; B0.H += x.H; if (x.age <= 22) B0.young += x.PA; }
    for (const x of pit) { P0.outs += x.outs; if (x.age <= 22) P0.young += x.outs; }
    const rb = bat.filter(x => x.PA >= 200), rp = pit.filter(x => x.outs >= 150), ageG = a => a <= 24 ? 'u24' : a <= 29 ? 'a25' : a <= 34 ? 'a30' : 'a35';
    const byAge = {}; for (const x of rb.concat(rp)) (byAge[ageG(x.age)] = byAge[ageG(x.age)] || []).push(x.ovr);
    const ret = Object.values(lg.players).filter(p => p.ret === lg.year - 1 && p.age && !p.cut).map(p => p.age);
    const recs = Object.keys((st.at || {}).news || {}).filter(k => k.indexOf(`|${lg.year}|new`) > 0).length;
    const ph = rb.map(x => x.HR / x.PA * 100).sort((a, b) => a - b);
    return {
      avg: B0.AB ? Math.round(B0.H / B0.AB * 1000) / 1000 : null, hrKing: Math.max.apply(null, bat.map(x => x.HR).concat([0])), kKing: Math.max.apply(null, pit.map(x => x.K).concat([0])),
      hrP99: ph.length ? r2(ph[Math.min(ph.length - 1, Math.floor(ph.length * 0.99))]) : null,
      ovrB: q(rb.map(x => x.ovr)), ovrP: q(rp.map(x => x.ovr)), ovrAge: Object.fromEntries(Object.entries(byAge).map(([k, a]) => [k, q(a)[1]])),
      young: r1(B0.young / Math.max(1, B0.PA) * 100), youngP: r1(P0.young / Math.max(1, P0.outs) * 100),
      retAge: ret.length ? r1(ret.reduce((a, x) => a + x, 0) / ret.length) : null, retN: ret.length,
      champ: cur.champion || null, recs, integ: lgInteg(st).length,
    };
  }
  function balWorld(o) {
    const prev = S0, ns = UI.noSave; UI.noSave = true;
    const t0 = Date.now(), out = { seed: o.seed, rule: o.rule || '기준안', rows: [], err: null }, kB = {};
    for (const k in o.B || {}) { kB[k] = B[k]; B[k] = o.B[k]; }
    try {
      const r = {}; for (const k of BAT.concat(PIT)) r[k] = 48;
      const st = newLife({ seed: o.seed, name: '세계' + o.seed, num: 9, pos: o.pos || 'CF', bats: 'R', throws: 'R', dir: '밸런스', school: 'strong', r, avatar: 1 });
      st.balOn = true; st.balWorld = true; st.autoInv = true; S0 = st;
      for (let g = 0; g < 60000; g++) {
        if (st.phase !== 'hs' && st.phase !== 'pro') break;
        if (st.phase === 'pro' && (st.balY || []).length >= (o.seasons || 30)) break;
        stepDay(st, {});
        for (let i = 0; i < 6; i++) { const m = st.mail.find(x => x.need && !x.done); if (!m) break; const a = balAns(m, { mil: 'sangmu' }); if (a == null) m.done = 'auto'; else answer(m.id, a); }
        st.awPend.length = 0; st.halt = false;
        if (st.phase === 'pro' && st.me.age > 30) st.me.age = 30;   // 세계를 오래 보려고 내 선수는 은퇴하지 않게 (검증 전용)
      }
      out.rows = (st.balY || []).map(x => Object.assign({ y: x.y }, x.lg, x.w || {}));
      out.end = st.date; out.ms = Date.now() - t0;
    } catch (e) { out.err = e.message + ' ' + (e.stack || '').split('\n')[1]; }
    for (const k in kB) B[k] = kB[k];
    S0 = prev; UI.noSave = ns;
    return out;
  }
  // 지표 경고 (27-5 표): 3년 평균 10% 이상 변화 · OVR 중앙값 3 이상 이동 · 한 팀 12회 이상 우승 · 무결성 1건 이상
  function balWarn(base, chg) {
    const W = [], avg3 = (rows, k, i) => { const a = rows.slice(-3).map(r => i == null ? r[k] : (r[k] || [])[i]).filter(v => v != null); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; };
    for (const [k, n] of [['avg', '리그 타율'], ['era', '리그 ERA'], ['hr', '홈런율'], ['k', '삼진율']]) { const a = avg3(base.rows, k), b = avg3(chg.rows, k); if (a && b && Math.abs(b - a) / a >= 0.1) W.push(`투타 균형: ${n} ${r2(a)} → ${r2(b)} (3년 평균 ${Math.round((b - a) / a * 100)}%)`); }
    for (const [k, n] of [['ovrB', '타자'], ['ovrP', '투수']]) { const a = avg3(base.rows, k, 1), b = avg3(chg.rows, k, 1); if (a != null && b != null && Math.abs(b - a) >= 3) W.push(`OVR 분포: ${n} 중앙값 ${r1(a)} → ${r1(b)}`); }
    for (const R of base === chg ? [base] : [base, chg]) {
      const c = {}; R.rows.forEach(r => { if (r.champ) c[r.champ] = (c[r.champ] || 0) + 1; });
      for (const t in c) if (c[t] >= 12) W.push(`구단 격차(${R.rule}): ${t} ${c[t]}회 우승`);
      const bad = R.rows.filter(r => r.integ > 0); if (bad.length) W.push(`무결성(${R.rule}): 시드 ${R.seed} ${bad.map(r => r.y).join(',')}년 ${bad.reduce((a, r) => a + r.integ, 0)}건`);
      const hk = R.rows.map(r => r.hrKing), ext = hk.filter((v, i) => i && v >= 55 && hk[i - 1] >= 55).length; if (ext) W.push(`기록 상한(${R.rule}): 홈런왕 55개 이상 연속 ${ext}회`);
    }
    return W;
  }
  const BAL_COLS = ['y', 'avg', 'era', 'hr', 'bb', 'k', 'phr', 'hrKing', 'kKing', 'hrP99', 'ovrB', 'ovrP', 'young', 'youngP', 'retAge', 'retN', 'champ', 'recs', 'integ'];
  function balCSV(list) {
    const cell = v => v == null ? '' : Array.isArray(v) ? v.join('/') : typeof v === 'object' ? JSON.stringify(v).replace(/"/g, '') : String(v);
    const lines = [['rule', 'seed'].concat(BAL_COLS).join(',')];
    for (const R of list) for (const r of R.rows) lines.push([R.rule, R.seed].concat(BAL_COLS.map(k => cell(r[k]))).map(x => /[,"]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x).join(','));
    return lines.join('\n');
  }
  function balGrowCSV(list) {
    const lines = ['seed,pos,tier,path,hs1,hs2,hs3,py,age,PA,fPA,outs,GS,SV,war,warRank,reg,oi,cr,fat,f70,inj'];
    for (const o of list) { const hs = o.hs.filter(h => /^고/.test(h.lv)).map(h => h.oi); for (const x of o.pro) lines.push([o.seed, o.pos, o.tier, o.path.indexOf('path:col') >= 0 ? 'col' : 'hs', hs[0], hs[1], hs[2], x.py, x.age, x.PA, x.fPA, x.outs, x.GS, x.SV, x.war, x.wr, x.reg ? 1 : 0, x.oi, x.cr, x.fat, x.f70, x.inj].join(',')); }
    return lines.join('\n');
  }
  function dlText(name, text) {
    const blob = new Blob(['﻿' + text], { type: 'text/csv' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  // 개발 메뉴: 시작 시드 · 시드 수 · 시즌 수 · 변경안(JSON) → 한 개씩 나눠 돌려 화면이 멈추지 않게
  function balStart(kind) {
    const v = id => (document.getElementById(id) || {}).value;
    let chg = null; try { chg = v('bal-chg') ? JSON.parse(v('bal-chg')) : null; } catch (e) { UI.bal = { msg: '변경안 JSON을 읽을 수 없다: ' + e.message }; return rerender(); }
    const s0 = +v('bal-seed') || 1, n = Math.max(1, Math.min(100, +v('bal-n') || 3)), yrs = Math.max(1, Math.min(40, +v('bal-y') || (kind === 'world' ? 30 : 7))), pos = v('bal-pos') || 'SS';
    const jobs = [];
    for (let i = 0; i < n; i++) {
      if (kind === 'world') { jobs.push({ w: 1, seed: s0 + i, seasons: yrs, rule: '기준안' }); if (chg) jobs.push({ w: 1, seed: s0 + i, seasons: yrs, rule: '변경안', B: chg }); }
      else jobs.push({ seed: s0 + i, pos, years: yrs, B: chg || undefined });
    }
    UI.bal = { kind, jobs, done: [], i: 0, msg: '' }; rerender();
    const tick = () => {
      const J = UI.bal; if (!J || J.jobs !== jobs) return;
      if (J.i >= jobs.length) {
        if (kind === 'world') { const W = []; for (let i = 0; i < J.done.length; i += chg ? 2 : 1) if (chg) W.push(...balWarn(J.done[i], J.done[i + 1])); else W.push(...balWarn(J.done[i], J.done[i])); J.warn = W; J.csv = balCSV(J.done); }
        else { J.csv = balGrowCSV(J.done); J.sum = J.done.map(balSum); }
        J.msg = '끝'; rerender(); return;
      }
      const job = jobs[J.i++]; J.done.push(job.w ? balWorld(job) : balLife(job)); J.msg = `${J.i}/${jobs.length}`; rerender(); setTimeout(tick, 30);
    };
    setTimeout(tick, 30);
  }
  function balPanel() {
    const J = UI.bal || {}, med = a => { a = a.filter(x => x != null).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : '-'; };
    const S = J.sum || [], hsOnly = S.filter((s, i) => J.done[i] && J.done[i].path.indexOf('path:col') < 0);
    return `<div class="panel"><h3>⚖️ 밸런스 검증 (개발 메뉴)</h3>
      <div class="row small" style="gap:6px;flex-wrap:wrap">시작 시드 <input id="bal-seed" type="number" value="1" style="width:60px"> 시드 수 <input id="bal-n" type="number" value="3" style="width:50px"> 연차·시즌 <input id="bal-y" type="number" value="7" style="width:50px"> 포지션 <select id="bal-pos">${POS.map(p => `<option value="${p[0]}">${p[1]}</option>`).join('')}</select></div>
      <div class="small" style="margin-top:4px">변경안 (규칙 덮어쓰기 JSON, 비우면 기준안만) <input id="bal-chg" style="width:100%" placeholder='{"hsCred":0.7,"winter":30}'></div>
      <div class="row" style="gap:6px;margin-top:6px"><button class="btn small" data-act="l-bal" data-v="grow">성장 검증 (T-BAL-2)</button><button class="btn small" data-act="l-bal" data-v="world">30시즌 리그 검증</button>${J.csv ? `<button class="btn small ghost" data-act="l-balcsv">CSV 저장</button>` : ''}</div>
      ${J.msg ? `<div class="tiny muted" style="margin-top:4px">${esc(J.msg)}</div>` : ''}
      ${S.length ? `<div class="small" style="margin-top:6px">고졸 지명 ${hsOnly.length}/${S.length}명 · 고3 내부 OVR 중앙 ${med(hsOnly.map(s => s.hsEnd))} · 첫 확실한 주전 중앙 ${med(hsOnly.map(s => s.reg2 || 9))}년 차 · 첫 MVP 후보 중앙 ${med(hsOnly.map(s => s.cand2 || 9))}년 차 (9 = 기간 안에 없음)</div>` : ''}
      ${J.warn ? `<div class="small" style="margin-top:6px">${J.warn.length ? J.warn.map(w => `⚠ ${esc(w)}`).join('<br>') : '경고 없음 (투타 균형·OVR 분포·구단 격차·무결성·기록 상한)'}</div>` : ''}</div>`;
  }
  // ---------- 훈련 성장 (사용자 결정 2026-12-16, 기획서 7-6 '훈련은 영구 능력치를 올리지 않는다'를 바꿈) ----------
  //   크레딧과 별개로 시즌 뒤 겨울 훈련 · 스프링캠프(전지훈련)에서 잠재력이 남은 능력치가 조금씩 오른다.
  //   나이가 어릴수록 · 잠재력이 많이 남을수록 많이, 어느 능력치가 오를지는 해마다 다르다 [기본값]
  const TGROW = {
    winter: [[22, 3], [26, 2], [29, 1.2], [33, 0.5], [99, 0]],   // [나이 이하, 평균 상승 칸 수]
    camp: [[22, 1.5], [26, 1], [29, 0.6], [99, 0.3]],
    gapRef: 15,                                                   // 잠재까지 평균 15 남으면 1배 (0.3~1.3배)
    bias: { winter: { pow: 1.6, spd: 1.4, arm: 1.4, vel: 1.6, sta: 1.6, stf: 1.3 }, camp: { con: 1.5, eye: 1.4, def: 1.4, ctl: 1.5, brk: 1.5, men: 1.3 } },
    focus: { bat: ['con', 'pow', 'eye', 'vel', 'stf', 'brk'], main: ['def', 'arm', 'ctl', 'men'], sub: ['def', 'arm'] },
  };
  function natGrow(st, kind) {
    const sm = kind === 'sangmu'; if (sm) kind = 'winter';   // 상무에서 보낸 해
    const me = st.me, R = rng(st, `nat|${kind}|${st.lg ? st.lg.year : st.date}`), keys = mainK(me);
    const gaps = keys.map(k => Math.max(0, (me.pot[k] || 0) - me.r[k])), avgGap = gaps.reduce((a, x) => a + x, 0) / keys.length;
    const T0 = TGROW[kind].find(x => me.age <= x[0])[1] * clamp(avgGap / TGROW.gapRef, 0.3, 1.3);
    let n = Math.floor(T0) + (R() < T0 % 1 ? 1 : 0); const got = {};
    const foc = kind === 'camp' && st.camp ? TGROW.focus[st.camp.focus] || [] : [];
    for (; n > 0; n--) {
      const w = keys.map(k => { const g = Math.max(0, (me.pot[k] || 0) - me.r[k]); return [k, g <= 0 ? 0 : g * (TGROW.bias[kind][k] || 1) * (foc.indexOf(k) >= 0 ? 2 : 1) * (0.4 + R())]; }).filter(x => x[1] > 0);
      if (!w.length) break;
      const k = pickW(R, w)[0]; me.r[k] = r1(Math.min(me.pot[k], me.r[k] + 1)); got[k] = (got[k] || 0) + 1;
    }
    const txt = Object.entries(got).map(([k, v]) => `${KO[k]} +${v}`).join(' · ');
    st.natLog = (st.natLog || []).concat([{ y: st.lg ? st.lg.year : null, kind, age: me.age, got }]).slice(-40);
    if (txt) { markPeak(me); putMe(st); }
    if (sm) mail(st, { cat: '병역', from: '국군체육부대', title: `🎖 상무에서 보낸 한 해${txt ? ': ' + txt : ''}`, body: txt ? `부대에서 꾸준히 몸을 만들었다. ${txt}.` : '올해는 눈에 띄게 오른 능력치가 없다.' }, true);
    else mail(st, { cat: '훈련', from: kind === 'winter' ? '트레이닝 코치' : '캠프 코치', title: kind === 'winter' ? `❄️ 겨울 훈련 결과${txt ? ': ' + txt : ''}` : `🌴 전지훈련 결과${txt ? ': ' + txt : ''}`, body: txt ? `${kind === 'winter' ? '겨울 동안 몸을 만들었다' : '캠프에서 기술을 다듬었다'}. ${txt}.\n잠재력이 남은 능력치일수록, 어릴수록 많이 오른다. 크레딧은 쓰지 않았다.` : '이번에는 눈에 띄게 오른 능력치가 없다. 잠재력에 가까워질수록 훈련만으로는 잘 오르지 않는다.' }, true);
    return got;
  }
  // ---------- 14-3 선발 사다리: 선발 대기 → 5선발 → 로테이션 (M8) ----------
  //   로테이션 조건 = 실전 구종 3개 이상 · 체력 55 이상 [기본값: 리그 로테이션 투수 체력 하위 10% 약 50 · 중앙 약 62].
  //   못 채우면 기용점수가 앞서도 선발 대기(롱릴리프). 시험 등판(보직 시험)은 그대로 가능. 이유는 홈 '오늘 기용'에 그대로 보인다 (P15)
  const SPG = { pitches: 3, sta: 55 };
  const spReady = me => pSet(me).length >= SPG.pitches && me.r.sta >= SPG.sta;
  const spWhy = me => { const n = pSet(me).length, miss = []; if (n < SPG.pitches) miss.push(`실전 구종 ${n}/${SPG.pitches}개`); if (me.r.sta < SPG.sta) miss.push(`체력 ${dispV(me.r.sta)}/${dispV(SPG.sta)}`); return `선발 대기 (롱릴리프) — 로테이션 조건: ${miss.join(' · ')}`; };
  //   투수코치: 세 번째 구종이 없으면 연습을 시작해 두고(훈련실에서 바꿀 수 있다), 다 익힌 구종은 실전 구성에 넣는다 — 추천값을 미리 골라 두는 1-5 방식
  function spCoach(st) {
    const me = st.me; if (me.pos !== 'SP' || !me.pitches || !st.tr) return;
    const out = me.pitches.find(p => p.stage === 'READY' && !p.inSet);
    if (out && pSet(me).length < SPG.pitches) { out.inSet = true; pitchMail(st, out, `${out.name}: 실전 구성에 넣었다`, `결론: 선발로 가려면 실전 구종이 ${SPG.pitches}개 필요해서 ${out.name}을(를) 실전 구성에 넣었다.\n바꾸려면: 훈련실 → 내 구종.`); return; }
    if (pSet(me).length + me.pitches.filter(p => p.stage !== 'READY').length >= SPG.pitches || me.pitches.length >= B_PITCH.own) return;
    const has = n => me.pitches.some(p => p.name === n), pick = ['체인지업', '슬라이더', '커브', '커터', '스플리터'].find(n => !has(n));
    if (pick && pitchLearn(st, pick)) pitchMail(st, me.pitches[me.pitches.length - 1], `세 번째 구종 연습 시작: ${pick}`, `결론: 선발 로테이션 조건은 실전 구종 ${SPG.pitches}개 · 체력 ${dispV(SPG.sta)}이다. 지금 실전 구종 ${pSet(me).length}개라 ${pick} 연습을 시작해 둔다.\n바꾸려면: 훈련실 → 내 구종. 주간 계획의 '구종 연습' 날에 익힌다.`);
  }
  function ageUp(st) { st.me.age++; }

  // ================================================================
  // 프로 (리그모드 엔진): 내 구단도 AI가 운영 · 나는 lg.cards.ME
  // ================================================================
  // ---------- 178차 (사용자 요청): 프로 선수 이름은 KBO 실제 선수 그대로 (data.js kboRosters · 2025 시즌 기준) ----------
  const kboRost = seed => M.makeRosters(seed);
  function kboFix(st) {   // 하던 저장: 첫 로스터 때 이름을 그대로 쓰는 선수만 바꾼다 (내 선수·신인·교체 외국인은 그대로). 한 번만
    if (st.kbo) return; st.kbo = 1;
    for (const lg of [st.lg, st.plg]) {
      if (!lg || !lg.players) continue;
      const old = M.makeRosters(lg.seed, true).players, now = kboRost(lg.seed).players;
      for (const id in now) { const p = lg.players[id]; if (p && p.name === old[id].name) p.name = now[id].name; }
    }
  }
  // 2026-12-19 (사용자 요청): 하던 저장도 한 번만 — 첫 로스터 선수의 나이를 실제 나이로, 80 상한 때문에 깎였던 능력치를 되돌린다 (그동안의 성장·노화는 그대로)
  function realFix(st) {
    for (const lg of [st.lg, st.plg]) {
      if (!lg || !lg.players || lg.realV) continue; lg.realV = 1;
      const now = kboRost(lg.seed).players;
      for (const id in now) {
        const p = lg.players[id], n = now[id]; if (!p || !p.r || p.ret || p.name !== n.name) continue;
        if (n.by) { p.by = n.by; p.age = lg.year - n.by; }
        const full = Object.assign({}, n.r), low = T.capTop({ r: Object.assign({}, n.r), pos: n.pos, role: n.role }).r;
        for (const k of isP(n.pos) ? PIT : BAT) { const d = full[k] - low[k]; if (d > 0) p.r[k] = r1(clamp(p.r[k] + d, 20, 99)); }
        lg.players[id] = Object.assign({}, p, { r: Object.assign({}, p.r) });   // 새 객체 = 경기용 비율을 다시 계산
      }
    }
  }
  // ---------- 173차 (사용자 요청): 고교·대학 때도 프로 리그가 실제로 돈다 ----------
  //   st.plg = 리그모드 엔진 리그 (입단 때 newPro가 이 리그를 그대로 이어받는다). 내 구단 자리는 비워 두고 첫 구단을 엔진용 자리로만 쓴다 (plg.shadow)
  //   큰 소식만 소식함으로: 개막 · 전반기 · 정규시즌 최종 순위 · 포스트시즌 시리즈 · 한국시리즈 우승 · FA 이적 · 시상식 · 스타 은퇴
  const PLG = { open: 62, half: 61, reg: 62, ser: 35, ks: 66, fa: 61, aw: 64, ret: 34, awD: [11, 25], faD: [11, 8] };   // 메일 점수 (60 이상 = 개별 메일) · 시상식·FA 날짜 [기본값 M9]
  function plgMake(st, y) {
    const seed = T.hash(st.seed + '|pro') >>> 0, { teams, players } = kboRost(seed), my = teams[0].id;
    const lg = { v: 1, mode: 'league', seed, my, shadow: 1, club: { name: teams[0].name, emblem: '⚾', color: teams[0].color, from: teams[0].name }, year: y, season: 1, teams, players, cards: {}, lineup: null, lineups: {}, hist: [], cardRec: {}, ageV: 1, capV: 1, realV: 1, aiV: 2, fnV: 1, fillV: 7, life: true, brk: 1 };
    for (const t of teams) { lg.lineups[t.id] = M.autoLineup(t.roster.map(id => players[id])); for (const id of t.roster) if (players[id].age == null) players[id].age = T.aiAge0(id, players[id], y); }   // 실제 선수는 실제 나이 (개막 해 − 출생연도)
    lg.lineup = lg.lineups[my]; frInit(st, lg); T.startLeagueSeason(lg);
    return lg;
  }
  const plgName = (lg, id) => ((lg.teams.find(t => t.id === id)) || {}).name || id;
  const plgDate = (y, day, lg) => gdYmd(lg, y, day);
  function plgStand(lg, n) { return M.leagueStandings(lg).slice(0, n || 10).map(s => `${s.rank}위 ${s.name} ${s.w}승 ${s.l}패${s.t ? ` ${s.t}무` : ''}`).join('\n'); }
  function plgNews(st, lg, k, x) {
    if (st.plgQuiet) return;
    const y = lg.year, cur = lg.cur, fav = st.fav ? ` (선호 구단 ${tName(st, st.fav)})` : '', m = (ev, title, body, more) => cand(st, 'none', ev, Object.assign({ cat: '리그', from: 'KBO', title, body }, more || {}));
    if (k === 'open') { const h = lg.hist[lg.hist.length - 1]; m(PLG.open, `⚾ ${y} KBO 리그 개막`, `프로야구 ${y} 시즌이 시작됐다. 10개 구단 ${cur.sched.length}일 일정.${h ? `\n지난해 우승: ${h.championName || plgName(lg, h.champion)}` : ''}\n\nKBO › 리그 → 프로(KBO)에서 순위·기록·구단 라인업을 볼 수 있다.${fav}`); }
    else if (k === 'half') { st.as = asMake(st, lg); st.as.s = 3; m(PLG.half, `⭐ ${y} KBO 올스타 명단 · 전반기 1위 ${M.leagueStandings(lg)[0].name}`, `${asTxt(st.as, 'D')}\n\n${asTxt(st.as, 'N')}\n\n■ 전반기 순위\n${plgStand(lg, 5)}`, { act: 'l-asg' }); }
    else if (k === 'faOpen') m(PLG.fa, `💼 ${y} FA 시장 개장 — ${x.n}명`, `${x.who.map(r => `${r.name}(${POS_KO[r.pos] || r.pos}, ${plgName(lg, r.from)})`).join(', ')}\n\n계약이 나올 때마다 속보로 알려 준다.`, { act: 'l-lfa', dy: String(y) });
    else if (k === 'reg') {
      const L = M.leaders(cur.stats, cur.sched.length, id => lg.players[id] || null), t1 = (key, f) => { const e = L[key] && L[key][0]; return e ? `${e.name}(${plgName(lg, e.t)}) ${f(e.v)}` : '-'; };
      m(PLG.reg, `📊 ${y} KBO 정규시즌 최종 순위`, `${plgStand(lg)}\n\n가을야구: 상위 5팀\n타율 ${t1('AVG', v => v.toFixed(3).replace(/^0/, ''))} · 홈런 ${t1('HR', v => v)} · 평균자책 ${t1('ERA', v => v.toFixed(2))} · 다승 ${t1('W', v => v)}`);
    }
    else if (k === 'ser') { const [a, b] = M.seriesWins(x), w = x.winner || (a > b ? x.hi : x.lo), l = w === x.hi ? x.lo : x.hi; m(PLG.ser, `${x.name}: ${plgName(lg, w)} 승리`, `${plgName(lg, w)}이(가) ${plgName(lg, l)}을(를) ${Math.max(a, b)}승 ${Math.min(a, b)}패로 이겼다.`); }
    else if (k === 'ks') { const r = cur.post.rounds[cur.post.rounds.length - 1], [a, b] = M.seriesWins(r); m(PLG.ks, `🏆 ${y} 한국시리즈 우승 — ${plgName(lg, cur.champion)}`, `${plgName(lg, cur.champion)}이(가) ${plgName(lg, cur.champion === r.hi ? r.lo : r.hi)}을(를) ${Math.max(a, b)}승 ${Math.min(a, b)}패로 꺾고 ${y} 시즌 정상에 올랐다.`); }
    else if (k === 'aw') {
      const aw = cur.awards; if (!aw) return;
      const gg = Object.entries(aw.gg || {}).map(([p, l]) => `${POS_KO[p] || p} ${l.map(e => e.name).join('·')}`).join(' / ');
      m(PLG.aw, `🏅 ${y} KBO 시상식 — MVP ${aw.mvp ? aw.mvp.name : '-'}`, `${awLines(aw, id => plgName(lg, id))}${gg ? `\n\n골든글러브: ${gg}` : ''}`);
    }
    else if (k === 'fa') m(PLG.fa, x.title, x.body, { act: 'l-lfa', dy: String(y) });
    else if (k === 'ret') m(PLG.ret, `[${plgName(lg, x.t)}] ${x.name} ${kAge(x.age)}세 은퇴`, `OVR ${x.ovr}${x.rookie ? ` · 신인 ${x.rookie} 합류` : ''}`);
  }
  function plgFa(st, lg) {   // 고교·대학: 프로 리그 FA 시장도 날짜마다 속보로 (lfaRun과 같은 규칙)
    const A = lfaOpen(st, lg, ymd(lg.year, PLG.faD[0], PLG.faD[1]), 'plfa|');
    if (A.n) plgNews(st, lg, 'faOpen', A);
  }
  function plgRoll(st, lg) {   // 다음 해: 나이·은퇴·신인 (프로 seasonEnd와 같은 방식)
    phSave(st, lg); lfaFlush(st, lg); foPre(st); frInit(st, lg); frAge(st, lg);
    const sv = lg.my; lg.my = '__'; const gone = M.aiSeason(lg, frFill(lg)); lg.my = sv; for (const g of gone) { if (lg.players[g.id]) lg.players[g.id].ret = lg.year; if (g.rid && lg.players[g.rid]) rkCap(lg.players[g.rid]); }
    foPost(st, gone);   // 고교·대학 때도 겨울마다 외국인 시장이 열린다
    frIntake(st, lg);
    for (const t of lg.teams) for (const id of t.roster) if (lg.players[id] && lg.players[id].age == null) lg.players[id].age = 22;
    lg.season++; lg.year++; T.startLeagueSeason(lg); lg.lineup = lg.lineups[lg.my];
    for (const g of gone) if (g.ovr >= 72) plgNews(st, lg, 'ret', g);
  }
  function plgSync(st) {   // 오늘 날짜까지 프로 리그를 돌린다 (고교·대학 하루마다)
    if (st.phase !== 'hs' || !st.date) return;
    const y = +st.date.slice(0, 4);
    if (!st.plg) { st.plg = plgMake(st, y); st.plgQuiet = st.date > plgDate(y, 0); }   // 중간에 생기면(예전 저장) 지난 날짜는 소식 없이 따라잡는다
    const lg = st.plg;
    for (let guard = 0; guard < 600; guard++) {
      const cur = lg.cur;
      if (cur.phase === 'reg') {
        if (plgDate(lg.year, cur.day, lg) > st.date) break;
        if (cur.day === 0) plgNews(st, lg, 'open');
        if (cur.day && cur.day % 6 === 0) frWeek(st, lg, plgDate(lg.year, cur.day, lg));
        M.playLeagueDay(lg); cur.myBox = {}; cur.myGames = [];
        if (cur.day === bkDay(lg)) plgNews(st, lg, 'half');
      } else if (cur.phase === 'regDone') { plgNews(st, lg, 'reg'); M.leaguePostInit(lg); }
      else if (cur.phase === 'post') {
        const n = cur.post.rounds.reduce((a, r) => a + r.games.length, 0); if (plgDate(lg.year, cur.sched.length + 2 + n, lg) > st.date) break;
        const i0 = cur.post.idx; M.playPostGame(lg); cur.myBox = {}; cur.myGames = [];
        if (cur.phase === 'done') plgNews(st, lg, 'ks'); else if (cur.post.idx !== i0) plgNews(st, lg, 'ser', cur.post.rounds[i0]);
      } else if (cur.phase === 'done') {
        if (!cur.faTold && st.date >= ymd(lg.year, PLG.faD[0], PLG.faD[1])) { cur.faTold = 1; plgFa(st, lg); continue; }
        if (st.lfa && st.lfa.y === String(lg.year) && st.lfa.q && st.lfa.q.length && st.lfa.q[0].d <= st.date) { const n = lfaNext(st, lg); if (n) plgNews(st, lg, 'fa', n); continue; }
        if (!cur.awTold && st.date >= ymd(lg.year, PLG.awD[0], PLG.awD[1])) { cur.awTold = 1; plgNews(st, lg, 'aw'); continue; }
        if (y > lg.year) { cur.faTold = cur.awTold = 1; plgRoll(st, lg); continue; }
        break;
      } else break;
    }
    st.plgQuiet = false;
  }
  function plgHand(st, Y) {   // 입단: 고교 때 돌던 리그를 Y년 개막 직전까지 맞춰 넘긴다
    const lg = st.plg; if (!lg) return null;
    st.plgQuiet = true;
    for (let g = 0; g < 20 && lg.year < Y; g++) {
      if (lg.cur.phase === 'reg') while (lg.cur.phase === 'reg') { M.playLeagueDay(lg); lg.cur.myBox = {}; }
      if (lg.cur.phase === 'regDone' || lg.cur.phase === 'post') M.playLeaguePostAll(lg);
      plgRoll(st, lg);
    }
    st.plgQuiet = false; delete st.plg;
    return { teams: lg.teams, players: lg.players, hist: lg.hist, gone: lg.gone, frN: lg.frN };
  }
  function newPro(st) {
    const me = st.me, tid = st.draft.team, seed = T.hash(st.seed + '|pro') >>> 0, Y = +(st.date || '2029').slice(0, 4) + 1;   // 졸업 다음 해 (대학을 거치면 4년 늦게)
    const hand = plgHand(st, Y), { teams, players } = hand || kboRost(seed);   // 173차: 고교 때부터 보던 그 리그로 입단
    const mine = teams.find(t => t.id === tid);
    const lg = { v: 1, mode: 'league', seed, my: tid, club: { name: mine.name, emblem: '⚾', color: mine.color, from: mine.name }, year: Y, season: 1, teams, players, cards: {}, lineup: null, lineups: {}, hist: [], cardRec: {}, ageV: 1, capV: 1, realV: 1, aiV: 2, fnV: 1, fillV: 7, life: true, brk: 1 };
    for (const t of teams) { lg.lineups[t.id] = M.autoLineup(t.roster.map(id => players[id])); for (const id of t.roster) if (players[id].age == null) players[id].age = T.aiAge0(id, players[id], Y); }
    if (hand) { lg.hist = hand.hist || []; if (hand.gone) lg.gone = hand.gone; lg.frN = hand.frN; } frInit(st, lg);
    lg.rkMe = Y; lg.rkUsed = {}; for (const id in players) if (players[id].rookie && players[id].rookie < Y && ((st.ph || {})[id] || []).length) lg.rkUsed[id] = 1;
    st.lg = lg; st.phase = 'pro'; st.team = tid; st.proYear = 1;
    putMe(st);
    lg.farm = ['ME'];
    T.startLeagueSeason(lg); st.grant = null; st.trial = null; st.mgr = null; st.reqs = [];
    st.date = ymd(Y, 1, 5); st.wk = weekKey(st.date);
    st.lvl = 'fut'; natPlan(st, Y);
    mail(st, { cat: '구단', from: `${mine.name} 단장`, title: `${mine.name}에 온 것을 환영한다`, body: `등번호 ${me.num}번. 처음에는 퓨처스(2군)에서 시작한다.\n1군 코칭스태프가 매주 월요일 명단을 검토한다. 실력을 보여주면 부른다.` }, true);
    log(st, `${mine.name} 입단`);
    st.contract = { team: tid, yrs: [[Y, B.money.minSal]], fee: AGT[agentOf(st).t].fee, kind: '신인' }; st.reg = null; st.camp = null;
    { const bn = st.draft.bonus != null ? st.draft.bonus : B.money.bonus[st.draft.round || 0] || 0; st.money = bn; st.earned = bn; if (bn) mail(st, { cat: '구단', from: `${mine.name} 운영팀`, title: `💰 계약금 ${wonTxt(bn)}`, body: `${st.draft.round}라운드 신인 계약금이 들어왔다 (서명일에 정한 금액).` }, true); paySalary(st, true); }
    if (st.draft.dev) mail(st, { cat: '구단', from: `${mine.name} 운영팀`, title: '육성선수 등록 안내', body: '정식 선수로 등록되기 전에는 1군 경기에 나갈 수 없다. 5월부터 매주 월요일 등록 여부를 검토한다.' }, true);
    if (st.campTest) mail(st, { cat: '감독', from: mgrTitle(st), title: `캠프 ${POS_KO[st.campTest]} 테스트 예약`, body: `계약 때 합의한 대로 캠프 초반 ${POS_KO[st.campTest]}로 먼저 평가한다. 캠프가 끝나면 첫 보직 면담을 한다.` }, true);
    mgInit(st); relPro(st); glStart(st);   // 33-3 신인 첫해 목표
    devTalk(st);
  }
  // 내 선수를 리그에 넣는다 (능력치가 바뀔 때마다 새 객체 → 경기용 계산 캐시를 새로)
  // 경기·기용용 능력치: 훈련 준비도(+)와 피로(−)를 그날만 반영한다 (7-6: 훈련은 영구 능력치를 올리지 않는다)
  function putMe(st) {
    const me = st.me, lg = st.lg; if (!lg) return;
    lg.cards.ME = { id: 'ME', name: me.name, num: me.num, pos: me.pos === 'RP' ? 'RP' : me.pos, role: isP(me.pos) ? 'P' : 'B', r: trApply(st, gameR(st)), bats: me.bats, throws: me.throws, age: me.age, closer: false, ovr: ovrD(me) };
  }
  const lifeP = st => { const me = st.me; return { id: 'ME', name: me.name, num: me.num, pos: me.pos, role: isP(me.pos) ? 'P' : 'B', r: gameR(st), bats: me.bats, throws: me.throws, age: me.age }; };
  // ================================================================
  // M1 · 포지션 숙련도(6-4) · 훈련(7-6) · 기용점수(9-2) · 감독 요청(9-3) · 시험 기용(9-4)
  // ================================================================
  const FIELD = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
  const ADJ = { SS: ['2B', '3B'], '2B': ['SS', '3B'], '3B': ['SS', '2B', '1B'], '1B': ['3B'], LF: ['CF', 'RF'], CF: ['LF', 'RF'], RF: ['CF', 'LF'], C: [] };
  function initProf(me) {
    me.prof = {}; me.sub = []; me.profMax = {}; me.profUsed = {};
    if (isP(me.pos)) return;
    for (const p of FIELD) me.prof[p] = p === me.pos ? 100 : (ADJ[me.pos] || []).indexOf(p) >= 0 ? 20 : 0;   // 주 100 · 인접 20 · 나머지 0 [기본값]
    for (const p of FIELD) me.profMax[p] = me.prof[p];
  }
  const profOf = (me, pos) => !pos || pos === 'DH' || isP(pos) ? 100 : ((me.prof || {})[pos] || 0);
  function profAdd(st, pos, n, played) {
    const me = st.me; if (!me.prof || !pos || pos === 'DH' || isP(pos) || !(pos in me.prof)) return;
    me.prof[pos] = clamp(r1(me.prof[pos] + n), 0, 100); me.profMax[pos] = Math.max(me.profMax[pos] || 0, me.prof[pos]);
    if (played) me.profUsed[pos] = st.date;
  }
  // 60일 안 뛴 포지션은 30일마다 −2, 최고값의 70% 아래로는 안 내려감 [기본값]
  function profDecay(st) {
    const me = st.me; if (!me.prof) return;
    me.profDec = me.profDec || {};
    for (const p of FIELD) {
      if (p === me.pos || !me.prof[p]) continue;
      const used = me.profUsed[p] || st.created0 || st.date, last = me.profDec[p] || used;
      if (dayDiff(used, st.date) < 60 || dayDiff(last, st.date) < 30) continue;
      me.prof[p] = Math.max(r1((me.profMax[p] || 0) * 0.7), r1(me.prof[p] - 2)); me.profDec[p] = st.date;
    }
  }
  const dayDiff = (a, b) => Math.round((toD(b) - toD(a)) / 864e5);

  // ---------- 훈련 (7-6): 하루 1회. 요일별 주간 계획 + 오늘 직접 고른 훈련. 영구 능력치는 안 오른다 ----------
  const TRAIN = {
    pos: { n: '포지션 훈련', nP: '보직 훈련', ic: '🧤', icP: '🔁', d: '숙련 +5 · 피로 +8 · 준비 횟수 +1', dP: '다른 보직(선발↔구원) 숙련 +5 · 피로 +8', fat: 8 },
    bat: { n: '타격 훈련', nP: '불펜 투구', ic: '🏏', icP: '🎯', d: '준비도 +10 · 피로 +10 (다음 경기 기용 평가 뒤 0)', fat: 10 },
    light: { n: '가벼운 훈련', ic: '🚶', d: '숙련 +2 · 피로 +3 · 제한 기용 중에도 가능', fat: 3 },
    rest: { n: '휴식', ic: '🛌', d: '피로 −20', fat: -20 },
    pitch: { n: '구종 연습', ic: '🌀', d: '익히는 구종 연습 +1회 · 피로 +6 (투수)', fat: 6 },
    toku: { n: '특타 (추가 타격)', nP: '추가 불펜 투구', ic: '🔥', d: '준비도 +18 · 피로 +18 — 한 번에 많이 친다', dP: '준비도 +18 · 피로 +18 — 한 번에 많이 던진다', fat: 18 },
    swing: { n: '스윙 훈련', nP: '섀도 피칭', ic: '🌬️', d: '준비도 +5 · 자세 완성도 +2 · 피로 +5 (티배팅·토스 배팅)', dP: '준비도 +5 · 자세 완성도 +2 · 피로 +5', fat: 5 },
    pose: { n: '스윙 자세 훈련', nP: '투구 자세 훈련', ic: '🪞', d: '자세 완성도 +5 · 피로 +6 · 자세를 바꾸는 중이면 적응이 하루 빨라진다', dP: '자세 완성도 +5 · 피로 +6 · 자세를 바꾸는 중이면 적응이 하루 빨라진다', fat: 6 },
  };
  const WEEK_DEF = ['', 'light', 'bat', 'light', 'light', 'light', 'light'];   // 월~일 [기본값 M8] · 빈 날은 회복 · 월요일(경기 없는 날) 회복 — 주전이 피로 70에 묶이지 않게
  const WEEK_OLD = ['light', 'pos', 'bat', 'light', 'bat', 'light', ''];   // M7까지의 기본 계획 (이어하기 이관용)
  const B_FAT = { daily: 10 };                                             // 14-4 밤 회복 10 [GDD v2] · 출전 피로는 gameFat (M8)
  const WEEK_P = ['light', 'bat', 'pitch', 'bat', 'light', 'rest', ''];   // 투수: 불펜 투구 위주 [기본값]
  function trInit(st) { return st.tr || (st.tr = { week: (isP(st.me.pos) ? WEEK_P : WEEK_DEF).slice(), today: null, fat: 10, ready: 0, prep: {}, posT: st.me.pos, day: null }); }
  function trainOne(st, plan, d) {
    if (isP(st.me.pos)) { pitchTrain(st, plan, d || st.date); const me = st.me; if (!me.pu && plan === 'pos') { const o = me.pos === 'SP' ? 'RP' : 'SP'; me.rprof = Object.assign({}, me.rprof || {}); me.rprof[o] = Math.min(100, rprofOf(me, o) + RPROF.tr); } }
    const t = trInit(st), me = st.me, posT = isP(me.pos) ? null : (t.posT || me.pos);
    if (plan && !isP(me.pos) && (t.fat || 0) >= FAT.rest) plan = '';   // 14-4 피로 90 이상: 훈련 대신 휴식
    if (plan === 'pos') { profAdd(st, posT, 5); t.prep[posT] = (t.prep[posT] || 0) + 1; }
    else if (plan === 'bat') t.ready = Math.min(30, (t.ready || 0) + 10);
    else if (plan === 'light') profAdd(st, posT, 2);
    else if (plan === 'toku') t.ready = Math.min(30, (t.ready || 0) + 18);   // 180차 특타
    else if (plan === 'swing') { t.ready = Math.min(30, (t.ready || 0) + 5); t.pose = Math.min(100, (t.pose || 0) + 2); }
    else if (plan === 'pose') { t.pose = Math.min(100, (t.pose || 0) + 5); const C = st.pf && st.pf.ch; if (C && (C.stage === 'base' || C.stage === 'trial') && C.next > addDays(d || st.date, 1)) C.next = addDays(C.next, -1); }
    if (t.pose && plan !== 'swing' && plan !== 'pose') t.pose = Math.max(0, r1(t.pose - 0.4));   // 자세 훈련을 안 하면 조금씩 흐트러진다 [기본값 M9]
    t.fat = clamp((t.fat || 0) + (plan ? TRAIN[plan].fat : -20) - B_FAT.daily, 0, 100);   // 계획 없는 날은 회복(휴식과 같게)
  }
  // 지난 처리일 다음 날부터 오늘까지 하루씩 (고교는 경기 사이 날짜를 건너뛰므로 여기서 메운다)
  function trainDay(st) {
    const t = trInit(st);
    if (inSvc(st)) { if (t.day && t.day < st.date) t.fat = Math.max(0, (t.fat || 0) - 4 * dayDiff(t.day, st.date)); t.day = st.date; t.today = null; putMe(st); return; }   // 복무 중: 구단 훈련 없음
    if (!t.day) { t.day = st.date; trainOne(st, todayPlan(st, st.date)); putMe(st); return; }
    if (t.day >= st.date) return;
    let d = addDays(t.day, 1), n = 0;
    if (dayDiff(t.day, st.date) > 60) { t.fat = Math.max(0, t.fat - 40); d = addDays(st.date, -6); }   // 긴 공백(겨울)은 몸만 회복
    for (; d <= st.date && n < 70; d = addDays(d, 1), n++) trainOne(st, todayPlan(st, d), d);
    t.day = st.date; profDecay(st); putMe(st);
  }
  const todayPlan = (st, d) => { const t = st.tr; if (t.today && t.today.date === d) return t.today.plan; return t.week[(toD(d).getUTCDay() + 6) % 7] || ''; };
  // 경기 뒤: 출전 피로 + 준비도 사용 + 실전 숙련
  function afterPlay(st, my, slot, box) {
    const t = trInit(st); if (!my) return;
    const played = (my.b && my.b.PA) || (my.p && my.p.outs);
    if (!played) return;
    psyGame(st, my);   // 30-1
    pitchAfterGame(st, my);
    t.ready = 0;
    t.fat = r1(clamp(t.fat + gameFat(st, my, box) * trFat(st) - (st.awayG ? 3 : 0), 0, 100)); if (st.balOn) (st.balF || (st.balF = [])).push(t.fat);   // 20-3 철강왕·이닝이터 · 24-2 영양관리사 [기본값 −3]
    if (slot) profAdd(st, slot, 1, true);
    st.form = (st.form || []).concat([{ PA: my.b.PA || 0, OB: (my.b.H || 0) + (my.b.BB || 0), outs: my.p.outs || 0, ER: my.p.ER || 0 }]).slice(-10);
  }
  // 경기용 능력치: 준비도(+)와 피로(−)를 그날만 반영
  function gameR(st) {
    const me = st.me, t = st.tr || {}, r = Object.assign({}, me.r);
    const adj = (t.ready || 0) * 0.1 + (t.pose || 0) * 0.01 - Math.max(0, (t.fat || 0) - 60) / 8;   // 자세 완성도 100이면 +1 [기본값 M9]
    if (adj) for (const k of mainK(me)) r[k] = clamp(r[k] + adj, 20, 99);
    if (isP(me.pos) && me.pitches) { const pl = planOf(st), pm = pitchMods(me, pl.use); for (const k in pm) r[k] = clamp(r[k] + pm[k], 20, 99); }
    return r;
  }

  // ---------- 기용점수 (9-2): 모든 감독이 같은 식 ----------
  //   기본값×0.50 + 숙련×0.25 + 최근폼×0.20 + 준비도×0.05 − 피로×0.15 + 감독 보정
  const slotOf = pos => pos === 'RP' ? 'RP' : pos;
  function formOf(rows, pit) {
    if (!rows || !rows.length) return 50;
    if (pit) { const o = rows.reduce((a, x) => a + x.outs, 0), er = rows.reduce((a, x) => a + x.ER, 0); return o < 9 ? 50 : clamp(80 - er * 27 / o * 6, 0, 100); }
    const pa = rows.reduce((a, x) => a + x.PA, 0), ob = rows.reduce((a, x) => a + x.OB, 0); return pa < 10 ? 50 : clamp(ob / pa * 150, 0, 100);
  }
  function seasonForm(s, pit) {
    if (!s) return 50;
    if (pit) return s.p.outs < 9 ? 50 : clamp(80 - s.p.ER * 27 / s.p.outs * 6, 0, 100);
    return s.b.PA < 10 ? 50 : clamp((s.b.H + s.b.BB) / s.b.PA * 150, 0, 100);
  }
  function scoreParts(r, slot, prof, form, ready, fat, adj) {
    const base = M.dispOvr(r, slot === 'DH' ? '1B' : slot);
    const p = { base, prof, form, ready, fat, adj: adj || 0 };
    p.total = r1(base * 0.5 + prof * 0.25 + form * 0.2 + ready * 0.05 - fat * 0.15 + p.adj);
    return p;
  }
  function mgrOf(st) {   // 고교: 학교 감독 (젊은 선수 선호 −4~+4) · 프로: 19장 감독 레지스트리
    if (st.phase === 'pro' && st.lg) { if (!st.mg) mgInit(st); const m0 = mgM(st, st.lg.my); if (m0) return Object.assign({ youth: Math.round(-m0.tend.youth * 4), key: 'mg' }, m0); }
    const key = st.phase === 'hs' ? 'hs|' + schName(st) : 'pro|' + (st.lg ? st.lg.my + '|' + st.lg.year : '');
    if (!st.mgr || st.mgr.key !== key) { const R = rng(st, 'mgr|' + key); st.mgr = { key, youth: clamp(Math.round(R() * 8 - 4) + hkYouth(st), -4, 6), name: MGR_N[Math.floor(R() * MGR_N.length)] }; }
    return st.mgr;
  }
  const MGR_N = ['김정훈', '이상우', '박성민', '최동원', '정민호', '한승준', '오재석', '윤태경', '장현수', '임도윤'];
  function myScore(st, slot) {
    const me = st.me, t = st.tr || {}, m = mgrOf(st);
    const noise = (T.hash(st.seed + '|obs|' + st.wk + '|' + slot) % 5) - 2;   // 관찰 오차 ±2 (주마다) [기본값]
    return scoreParts(gameR(st), slot, profOf(me, slot), formOf(st.form, isP(me.pos)), t.ready || 0, t.fat || 0, (st.phase === 'pro' && m.tend ? (mgAdj(st, traitsOf(st, { pos: me.pos, age: me.age, r: me.r }, true, (st.st10 || []).filter(Boolean).length >= 6)) || 0) + mgNoise(st, slot, 'ME') : m.youth * (me.age <= 23 ? 1 : -0.5) + noise) + campAdj(st));
  }
  // 그 자리 경쟁자: 나를 빼고 그 자리에 설 수 있는 선수 중 점수가 가장 높은 사람
  function rivalOf(st, slot) {
    const me = st.me; let pool, statOf = () => null;
    if (st.phase === 'hs') pool = hsTeamOf(st);
    else { const lg = st.lg; pool = myTeam(st).roster.map(id => lg.players[id]).filter(Boolean); statOf = id => (lg.cur.stats || {})[id]; }
    const fits = p => slot === 'SP' ? p.pos === 'SP' : slot === 'RP' ? p.pos === 'RP' : slot === 'DH' ? (st.phase === 'pro' ? p.pos === 'DH' : !isP(p.pos)) : p.pos === slot;   // 프로 지명타자 경쟁 상대는 팀의 지명타자 (모든 타자가 아니라)
    let cand = pool.filter(p => p.id !== 'ME' && fits(p));
    if (slot === 'SP') cand = cand.sort((a, b) => M.dispOvr(b.r, 'SP') - M.dispOvr(a.r, 'SP')).slice(3, 5);   // 4·5선발 자리 경쟁
    if (slot === 'RP') cand = cand.sort((a, b) => M.dispOvr(b.r, 'RP') - M.dispOvr(a.r, 'RP')).slice(0, 3);   // 필승조 자리
    const rAdj = p => st.phase === 'pro' ? (mgAdj(st, traitsOf(st, p, false, (st.st10 || []).filter(Boolean).length < 6)) || 0) + mgNoise(st, slot, p.id) : 0;   // 19-2 상대에게도 같은 감독 성향·관찰 오차
    let best = null;
    for (const p of cand) { const sc = scoreParts(p.r, slot, 100, seasonForm(statOf(p.id), isP(slot)), 0, 0, rAdj(p)); if (!best || sc.total > best.sc.total) best = { p, sc }; }
    if (slot === 'SP' || slot === 'RP') { best = null; for (const p of cand) { const sc = scoreParts(p.r, slot, 100, seasonForm(statOf(p.id), true), 0, 0, rAdj(p)); if (!best || sc.total < best.sc.total) best = { p, sc }; } }   // 마지막 자리 주인
    return best ? { id: best.p.id, name: best.p.name, sc: best.sc } : null;
  }
  function compare(st, slot) {
    const mine = myScore(st, slot), riv = rivalOf(st, slot);
    return { slot, mine, riv, diff: r1(mine.total - (riv ? riv.sc.total : 0)) };
  }
  // 감점이 가장 큰 항목으로 이유를 설명한다
  function whyLow(c) {
    if (!c.riv) return '';
    const m = c.mine, r = c.riv.sc;
    const gaps = [['기본 능력', (r.base - m.base) * 0.5], ['포지션 숙련', (r.prof - m.prof) * 0.25], ['최근 폼', (r.form - m.form) * 0.2], ['피로', (m.fat - r.fat) * 0.15]].sort((a, b) => b[1] - a[1]);
    return gaps[0][1] > 0 ? gaps[0][0] : '';
  }
  const FIX = { '기본 능력': '크레딧으로 주 능력치를 올리자 (훈련실 → 능력치 투자)', '포지션 숙련': '훈련실에서 그 포지션 훈련을 하자', '최근 폼': '타격·불펜 훈련으로 준비도를 올리고 결과를 내자', '피로': '휴식으로 피로를 낮추자' };

  // 180차 (사용자 요청 7): 한 경기 폼·하루 피로 때문에 선발과 벤치가 번갈아 바뀌던 것을 막는다
  //   같은 주 안에서는 지금 자리를 지키고 차이가 크게 뒤집힐 때만 바꾼다. 월요일마다 다시 정한다 [기본값 M9]
  const USEK = { week: 6, mon: 2 };
  function useHold(st, main, c) {
    const wk = weekKey(st.date), k = st.useK && st.useK.pos === main && dayDiff(st.useK.d, st.date) <= 21 ? st.useK : null;
    const gap = !k ? 0 : k.wk === wk ? USEK.week : USEK.mon, on = !k ? c.diff >= 0 : k.on ? c.diff >= -gap : c.diff >= gap;
    st.useK = { wk, pos: main, on, d: st.date }; return on;
  }
  // ---------- 오늘 기용: 시험·부여 역할·점수 순 ----------
  //   반환: { start, slot, why } — 타자는 수비 위치, 투수는 SP(오늘 등판)/RP
  function todayUse(st, opts) {
    const me = st.me, tr = st.trial, gr = st.grant, o = opts || {};
    if (st.injLim && st.injLim.n > 0) return { start: false, slot: slotOf(me.pos), why: `제한 복귀 (${st.injLim.part}) — 대타·짧은 등판만` };
    { const fu = fatUse(st); if (fu) { if (st.balOn) st.balRest = (st.balRest || 0) + 1; return fu; } }   // 14-4 피로 70·90
    if (tr && trialReady(st)) return { start: true, slot: tr.pos, why: `시험 기용 ${tr.done.length + 1}/${tr.n}` };
    if (st.phase === 'pro' && !isP(me.pos) && promStartToday(st)) return { start: true, slot: slotOf(me.pos), why: '약속: 선발 출전 확대' };   // 32-1
    if (st.phase === 'pro' && slotOf(me.pos) === 'SP' && !(gr && gr.pos !== 'SP') && !spReady(me)) { spCoach(st); return { start: false, slot: 'SP', why: spWhy(me), gate: true }; }   // 14-3 선발 대기 → 5선발
    if (gr) {
      if (!gr.part || (o.idx || 0) % 2 === 0) return { start: true, slot: gr.pos, why: gr.part ? '부분 기용 (격일)' : '주전 (감독 부여)' };
    }
    const main = slotOf(me.pos), c = compare(st, main);
    if (useHold(st, main, c)) return { start: true, slot: main, why: c.diff >= 0 ? `경쟁에서 ${ivGap(c.diff)}` : '지금 주전 — 이번 주는 자리를 지킨다' };
    for (const s of (me.sub || [])) { const c2 = compare(st, s); if (c2.diff >= 0) return { start: true, slot: s, why: `보조 포지션 ${POS_KO[s]} 기용` }; }
    return { start: false, slot: main, why: c.riv ? `${c.riv.name}에게 ${ivGap(c.diff)} · ${whyLow(c) || '종합'}` : '' };
  }
  const trialReady = st => { const t = st.trial; return t && (!t.prep || ((st.tr && st.tr.prep[t.pos]) || 0) - (t.prep0 || 0) >= t.prep); };

  // ---------- 감독 요청 (9-1·9-3): 답은 1~2일 뒤 · 점수 차로 4단계 ----------
  const REQ = {
    start: { n: '선발 출전을 늘려 주세요', pit: '선발 로테이션에 넣어 주세요' },
    pos: { n: '다른 포지션 시험을 받고 싶어요' },
    main: { n: '주 포지션을 바꾸고 싶어요' },
    role: { n: '투수 보직을 바꾸고 싶어요 (선발↔구원)' },
    call: { n: '1군 콜업을 검토해 주세요' },
    rest: { n: '며칠 쉬고 싶어요 (제한 기용)' },
  };
  function request(st, kind, pos) {
    const me = st.me, key = kind + '|' + (pos || '');
    st.reqs = st.reqs || [];
    const prev = st.reqs.find(q => q.key === key && (q.st === 'wait' || (q.st === 'hold' && q.until > st.date) || (q.st === 'no' && q.until > st.date)));
    if (prev) return { again: true, q: prev };   // 같은 조건이면 이전 결과를 돌려준다
    const q = { id: (st.reqSeq = (st.reqSeq || 0) + 1), key, kind, pos: pos || null, date: st.date, due: addDays(st.date, 1 + (T.hash(st.seed + '|rq|' + st.reqSeq) % 2)), st: 'wait' };
    st.reqs.unshift(q); if (st.reqs.length > 30) st.reqs.length = 30;
    log(st, `감독 면담 요청: ${REQ[kind].n}${pos ? ` (${POS_KO[pos]})` : ''}`);
    return { q };
  }
  // 날마다: 답할 날이 된 요청 처리 · 보류 재검토
  function reqDaily(st) {
    for (const q of st.reqs || []) {
      if (q.st === 'wait' && q.due <= st.date) reqAnswer(st, q);
      else if (q.st === 'hold' && q.until <= st.date && !q.re) { q.re = true; q.st = 'wait'; reqAnswer(st, q, true); }
    }
  }
  function reqAnswer(st, q, re) {
    const me = st.me, from = mgrTitle(st), nextGame = nextGameDate(st);
    const say = (title, body) => { mail(st, { cat: '감독', from, title, body, req: q.id }, true); q.ans = body; };
    if (q.kind === 'rest') { st.restUntil = addDays(st.date, 3); q.st = 'ok'; say('휴식 요청: 수락', `결론: 사흘 쉬어라.\n이유: 피로 ${st.tr ? st.tr.fat : 0}. 무리하면 경기력이 떨어진다.\n다음 확인: ${mdTxt(st.restUntil)} 몸 상태를 보고 다시 넣는다.`); return; }
    if (q.kind === 'main') {
      const p = profOf(me, q.pos), kept = (me.sub || []).indexOf(q.pos) >= 0;
      if (p >= 70 && kept) { const old = me.pos; me.pos = q.pos; me.sub = me.sub.filter(x => x !== q.pos).concat([old]); q.st = 'ok'; say(`주 포지션 변경: ${POS_KO[q.pos]}`, `결론: 오늘부터 주 포지션은 ${POS_KO[q.pos]}, ${POS_KO[old]}는 보조다.\n이유: 숙련 ${p}, 시험에서도 자리를 지켰다.\n다음 확인: 월요일 명단 검토.`); log(st, `주 포지션 변경 ${POS_KO[old]} → ${POS_KO[q.pos]}`); return; }
      q.st = 'no'; q.until = addDays(st.date, 14);
      say(`주 포지션 변경: 아직`, `결론: 아직 바꾸지 않는다.\n이유: ${POS_KO[q.pos]} 숙련 ${p}${p < 70 ? ' (70 필요)' : ''}${kept ? '' : ', 그 자리 시험 기용을 아직 통과하지 않았다'}.\n보여 줄 것: 포지션 훈련으로 숙련 70, 그리고 '다른 포지션 시험'으로 그 자리를 지켜라.\n다음 확인: ${mdTxt(q.until)} 이후 다시 요청.`);
      return;
    }
    if (q.kind === 'role') {
      const to = me.pos === 'SP' ? 'RP' : 'SP', c = compare(st, to), rp = rprofOf(me, to);
      if (rp < RPROF.need) { q.st = 'no'; q.until = addDays(st.date, 14); say('보직 변경: 아직', `결론: 지금 보직을 유지한다.\n이유: ${POS_KO[to]} 보직 숙련 ${rp} (${RPROF.need} 필요).\n보여 줄 것: 훈련실에서 '보직 훈련'으로 ${POS_KO[to]} 숙련을 ${RPROF.need}까지 올려라.\n다음 확인: ${mdTxt(q.until)} 이후 다시 요청.`); return; }
      if (c.diff >= -5) { st.trial = { kind: 'role', pos: to, n: 2, done: [], due: addDays(st.date, 21), s: T.emptyStat() }; q.st = 'trial'; say(`보직 변경: ${POS_KO[to]} 시험 2경기`, `결론: ${POS_KO[to]}로 두 번 써 보겠다.\n이유: 그 자리 ${ivVs(c)}. 실전 구종 ${pSet(me).length}개${bpRate(me)}.\n평가: ${to === 'SP' ? '3이닝 이상, 평균자책 4.50 이하' : '실점 최소화'}.\n다음 확인: 두 번째 등판 뒤.`); return; }
      q.st = 'no'; q.until = addDays(st.date, 14); say('보직 변경: 거절', `결론: 지금 보직을 유지한다.\n이유: ${POS_KO[to]}에서 ${ivVs(c)}. 가장 부족한 것: ${whyLow(c) || '종합'}.\n보여 줄 것: ${FIX[whyLow(c)] || '성적으로 보여 줘라'}.\n다음 확인: ${mdTxt(q.until)} 이후.`);
      return;
    }
    const slot = q.kind === 'pos' ? q.pos : slotOf(me.pos), c = compare(st, slot), d = c.diff, riv = c.riv ? `${c.riv.name} ${c.riv.sc.total}` : '없음';
    const why = `경쟁: ${ivVs(c)}.`;
    if (q.kind === 'call' && st.phase === 'pro' && st.lvl === 'kbo') { q.st = 'ok'; say('콜업 요청', '결론: 이미 1군이다.'); return; }
    if (d >= 0) {
      q.st = 'ok'; st.grant = { pos: slot, part: false, date: st.date };
      if (q.kind === 'call' || st.lvl === 'fut') { st.lvl = st.phase === 'pro' ? 'kbo' : st.lvl; if (st.lg) { st.lg.farm = []; } }
      say(`${REQ[q.kind].n.replace(/(주세요|싶어요.*)$/, '')} → 수락`, `결론: ${POS_KO[slot]} ${isP(slot) ? (slot === 'SP' ? '선발 로테이션' : '필승조') : '선발'}로 쓴다.\n이유: ${why}\n예정: ${nextGame ? mdTxt(nextGame) + ' 경기부터' : '다음 경기부터'}. 시험·부상·이적이 있으면 다시 본다.`);
      log(st, `감독 면담: ${POS_KO[slot]} 기용 확정`);
    } else if (d >= -5) {
      q.st = 'trial';
      const prep = q.kind === 'pos' ? 2 : 0;
      st.trial = { kind: q.kind, pos: slot, n: 2, done: [], prep, prep0: prep ? ((st.tr && st.tr.prep[slot]) || 0) : 0, due: addDays(st.date, 21), s: T.emptyStat() };
      if (q.kind === 'call' && st.lg) { st.lvl = 'kbo'; st.lg.farm = []; }
      say(`조건부 수락: ${POS_KO[slot]} 시험 2경기`, `결론: ${POS_KO[slot]}로 두 경기 시험한다.${prep ? `\n먼저: 이번 주 ${POS_KO[slot]} 포지션 훈련 2회 (훈련실).` : ''}\n이유: ${why}\n평가: ${isP(slot) ? '이닝·실점·사사구' : '출루와 수비'}. 두 경기 뒤 경쟁자와 다시 비교해 유지 / 부분 기용 / 복귀를 정한다.\n다음 확인: 두 번째 시험 경기 뒤.`);
      log(st, `감독 면담: ${POS_KO[slot]} 시험 기용 2경기`);
    } else if (d >= -10) {
      q.st = 'hold'; q.until = addDays(st.date, 7);
      say('보류: 7일 뒤 다시 본다', `결론: 지금은 자리가 없다. 보류한다.\n이유: ${why}\n다음 확인: ${mdTxt(q.until)}에 다시 비교한다${c.riv ? ` (그 전에 ${c.riv.name} 부상·부진이면 먼저 부른다)` : ''}.`);
    } else {
      const w = whyLow(c); q.st = 'no'; q.until = addDays(st.date, 14);
      say('거절: 보완 과제', `결론: 지금은 어렵다.\n이유: ${why} 가장 부족한 것: ${w || '종합'}.\n보여 줄 것: ${FIX[w] || '성적으로 보여 줘라'}.${q.kind === 'pos' ? `\n대체 역할: ${POS_KO[me.pos]}에서 경쟁하거나 ${POS_KO[slot]} 포지션 훈련부터.` : ''}\n다음 확인: ${mdTxt(q.until)} 이후 다시 요청할 수 있다.`);
    }
  }
  // 시험 경기 차감: 실제로 그 역할로 나가야 센다 (같은 경기 두 번 X)
  function trialTick(st, my, slotPlayed, gid) {
    const t = st.trial; if (!t || !my) return;
    const ok = isP(t.pos) ? (t.pos === 'SP' ? my.p.GS > 0 : my.p.G > 0 && !my.p.GS) : slotPlayed === t.pos && my.b.PA > 0;
    if (!ok || t.done.indexOf(gid) >= 0) return;
    t.done.push(gid); addStat(t.s, my);
    if (t.done.length < t.n) return;
    { const p = promOf(st).find(x => x.kind === 'trial' && x.st === 'open' && x.key === t.kind + '|' + t.pos + '|' + t.due); if (p) { p.got = t.done.length; promClose(st, p, 'kept'); } }   // 32-1 장부
    const c = compare(st, t.pos), d = c.diff;
    const adj = DIFF[setOf(st).diff].adj, dd = d + adj;   // 36-1 난이도: 허용폭 ±2
    const verdict = dd >= 0 ? 'keep' : dd >= -5 ? 'part' : 'back';
    st.trial = null;
    psyAdd(st, 'sat', 5, 'trial', `약속한 시험 기회 ${t.n}경기를 다 받았다`);   // 30-1 시험 기회 이행 +5
    if (verdict === 'keep') st.grant = { pos: t.pos, part: false, date: st.date };
    else if (verdict === 'part') st.grant = { pos: t.pos, part: true, date: st.date };
    else if (st.grant && st.grant.pos === t.pos) st.grant = null;
    if (verdict !== 'back' && !isP(t.pos) && t.pos !== st.me.pos && profOf(st.me, t.pos) >= 50 && st.me.sub.indexOf(t.pos) < 0) { st.me.sub.push(t.pos); log(st, `보조 포지션 인정: ${POS_KO[t.pos]}`); }
    if (t.kind === 'role' && verdict === 'keep') { const old = st.me.pos; st.me.pos = t.pos; log(st, `보직 변경 ${POS_KO[old]} → ${POS_KO[t.pos]}`); }
    const vt = { keep: '유지 — 그 역할을 맡긴다', part: '부분 기용 — 격일로 내보낸다', back: '복귀 — 원래 역할로 돌아간다' }[verdict];
    mail(st, { cat: '감독', from: mgrTitle(st), title: `시험 기용 결과: ${vt.split(' — ')[0]}`, body: `결론: ${vt}.\n시험 ${t.n}경기: ${statLine(t.s) || '기록 없음'}\n이유: ${c.riv ? `${c.riv.name}에게 ` : ''}${ivGap(dd)}${adj ? ` (난이도 ${DIFF[setOf(st).diff].n} 기준)` : ''}.${diffGuide(st, c, verdict)}` }, true);
    log(st, `시험 기용 ${POS_KO[t.pos]}: ${vt.split(' — ')[0]}`);
  }
  // 감독이 먼저 꺼내는 이야기: 오래 못 뛰었고 차이가 크지 않으면 시험 기용을 제안한다 (추천값 자동 수락, 진행을 멈추지 않음) [기본값]
  function mgrInitiative(st) {
    if (st.trial || st.grant || inSvc(st)) return;
    const last = st.lastPlay || st.created0 || st.date; if (dayDiff(last, st.date) < 21) return;
    if (st.mgrAsk && dayDiff(st.mgrAsk, st.date) < 28) return;
    const c = compare(st, slotOf(st.me.pos)); if (c.diff < -10) return;
    st.mgrAsk = st.date;
    st.trial = { kind: 'mgr', pos: slotOf(st.me.pos), n: 2, done: [], due: addDays(st.date, 21), s: T.emptyStat() };
    mail(st, { cat: '감독', from: mgrTitle(st), title: `감독 제안: ${POS_KO[st.trial.pos]} 시험 2경기`, body: `결론: 다음 두 경기 ${POS_KO[st.trial.pos]}로 내보낸다.\n이유: 한동안 못 뛰었다. 경쟁: ${ivVs(c)}.\n다음 확인: 두 번째 경기 뒤 유지 / 부분 / 복귀를 정한다.` }, true);
  }
  const mgrTitle = st => st.phase === 'hs' ? `${schName(st)} 야구부 감독 ${mgrOf(st).name}` : `${tName(st, st.lg.my)} 감독 ${mgrOf(st).name}`;
  function nextGameDate(st) { const L = schedList(st); const n = L.find(x => x.date > st.date); return n ? n.date : null; }
  // ---------- 성장 방향 (7-6) · 시즌 끝 자동 투자 ----------
  const DIRS = { 교타: ['con'], 장타: ['pow'], 출루: ['eye'], 기동: ['spd'], 수비: ['def', 'arm'], 구위: ['vel', 'stf'], 제구: ['ctl', 'men'], 변화구: ['brk'], 이닝이터: ['sta', 'ctl'], 밸런스: [] };
  const dirList = me => isP(me.pos) ? ['구위', '제구', '변화구', '이닝이터', '밸런스'] : ['교타', '장타', '출루', '기동', '수비', '밸런스'];
  // ---------- 최근 경기 · 달력 결과 ----------
  // 183차 (사용자 요청): 진행 한 번 동안 치른 경기와 내 성적 (진행 요약 창). 저장하지 않는다
  let RUN = null;
  function runAdd(k, e, s) {
    if (!RUN) return; const g = RUN[k] || (RUN[k] = { n: 0, W: 0, L: 0, T: 0, me: 0, s: T.emptyStat() }); g.n++; if (g[e.res] != null) g[e.res]++;
    if (s && ((s.b && s.b.PA) || (s.p && (s.p.outs || s.p.BF || s.p.G)) || (s.b && s.b.G))) { g.me++; const b0 = g.s.b.G, p0 = g.s.p.G; addStat(g.s, s); if (s.b.PA) g.s.b.G = Math.max(g.s.b.G, b0 + 1); if (s.p.outs || s.p.BF) g.s.p.G = Math.max(g.s.p.G, p0 + 1); }
  }
  function recentAdd(st, e, k, s) {
    runAdd(k, e, s); if (k !== '퓨처스') st.nG = (st.nG || 0) + 1; (st.recent || (st.recent = [])).unshift(e); if (st.recent.length > 8) st.recent.length = 8; tlLinkGame(st, e);
    if (e.sc) (st.calRes || (st.calRes = {}))[e.date] = { r: e.res, s: `${e.sc[0]}-${e.sc[1]}` };
  }
  const myTeam = st => st.lg.teams.find(t => t.id === st.lg.my);
  const tName = (st, id) => ((st.lg ? st.lg.teams : GAME_DATA.teams).find(t => t.id === id) || {}).name || id;
  function proDate(st) { const lg = st.lg, cur = lg.cur; if (brkHold(st)) return addDays(gdYmd(lg, lg.year, cur.day), -4); const g = cur.phase === 'reg' ? gdOf(lg, lg.year, cur.day) : gdOf(lg, lg.year, cur.sched.length + 2 + (cur.post ? cur.post.rounds.reduce((a, r) => a + r.games.length, 0) : 0)); return ymd(g.y, g.m, g.d); }
  // 1·2군: 월요일마다 AI가 최선 라인업을 짜고 내가 들면 1군
  function rosterCheck(st, force) {
    if (st.svc && st.date >= st.svc.from) { st.lvl = 'fut'; st.lg.farm = st.svc.kind === 'sangmu' ? ['ME'] : []; return; }
    if (st.inj) return;
    const lg = st.lg, pool = myTeam(st).roster.map(id => lg.players[id]).filter(Boolean).concat([lg.cards.ME]);
    const lu = M.autoLineup(pool);
    const ids = new Set([].concat(lu.bat.map(x => x.id), lu.sp.slice(0, 5), [lu.CL], lu.SU || [], (lu.MR || []).slice(0, 3)).filter(Boolean));
    const c1 = compare(st, slotOf(st.me.pos)), was = st.lvl;
    let up = ids.has('ME') || !!st.trial || !!st.grant || c1.diff >= 0 || !!promOpen(st, 'start') || !!promOpen(st, 'top');   // 32-1 기용 약속 중에는 내리지 않는다
    if (st.draft && st.draft.dev && !st.draft.reg) {   // 육성선수: 정식 등록 전 1군 불가 (13-5). 5월부터 주간 검토 [기본값]
      if (up && st.date.slice(5) >= '05-01') { st.draft.reg = st.date; mail(st, { cat: '구단', from: '운영팀', title: '📝 정식 선수 등록', body: `${st.me.name}을(를) 정식 선수로 등록했다. 이제 1군에 나갈 수 있다.` }, true); log(st, '육성선수 → 정식 선수 등록'); }
      else up = false;
    }
    st.lvl = up ? 'kbo' : 'fut'; if (up && !st.firstReg) { st.firstReg = st.date; log(st, '첫 1군 등록'); nwPop(st, { ic: '⬆️', k: 'CALL UP', t: '첫 1군 등록!', m: `${tName(st, lg.my)} 1군 엔트리에 이름을 올렸다` }); }
    lg.farm = up ? [] : ['ME'];
    lg.lineup = M.autoLineup(M.myPool(lg));
    lg.lineups[lg.my] = lg.lineup;
    if (!force && was !== st.lvl) {
      if (up) { cand(st, 'me', 30, { cat: '구단', from: '1군 감독', title: `⬆️ 1군 콜업`, body: `${st.me.name}, 오늘부터 1군이다. ${lu.bat.find(x => x.id === 'ME') ? `${lu.bat.findIndex(x => x.id === 'ME') + 1}번 타순 ${M.POS_KO[lu.bat.find(x => x.id === 'ME').slot] || ''}` : lu.sp.indexOf('ME') >= 0 ? '선발 로테이션' : '불펜'}에서 기회를 준다.` }); if (!st.debut) log(st, `${lg.year} 1군 첫 콜업`); }
      else cand(st, 'me', 15, { cat: '구단', from: '1군 감독', title: `⬇️ 퓨처스로 내려간다`, body: `지금은 다른 선수가 먼저다. 오늘부터 퓨처스에서 다시 준비하자.` });
    }
  }
  // 경기 전 라인업 발표 (메일함): 내가 선발인지 · 벤치(후보)인지 · 빠졌는지. 주 5통 소식과 따로, 늘 가장 최근 한 통만 남긴다 (연표에도 안 올린다)
  function luMail(st, m) {
    const lg = st.lg, lu = lg.lineup; if (!lu) return;
    const nm = id => id === 'ME' ? `${st.me.name} (나)` : ((lg.players[id] || {}).name || id), pk = id => POS_KO[id] || M.POS_KO[id] || id;
    const role = proRole(st), bi = lu.bat.findIndex(x => x.id === 'ME'), sp = lg.cur.phase !== 'post' ? lu.sp[M.nextSp(lg)] : null;
    const out = st.use && !st.use.start && /휴식|차출/.test(st.use.why || '');
    const head = bi >= 0 || role === '선발 등판' ? `✅ 선발 — ${role}` : out ? `⛔ 오늘 명단 제외 — ${st.use.why}` : role === '마무리 대기' || role === '불펜 대기' ? `🟡 후보 — ${role} (상황에 따라 나간다)` : `🟡 후보 — ${role} (대타·대수비·대주자로 나갈 수 있다)`;
    const why = st.use && st.use.why && !out ? `\n감독: ${st.use.why}` : '';
    const order = lu.bat.map((x, i) => `${i + 1}. ${nm(x.id)} · ${pk(x.slot)}`).join('\n');
    const bench = (lu.BN || []).filter(id => !lu.bat.some(x => x.id === id)).map(nm).join(', ');
    const pen = [lu.CL ? `마무리 ${nm(lu.CL)}` : '', (lu.SU || []).length ? `필승조 ${(lu.SU || []).map(nm).join(', ')}` : ''].filter(Boolean).join(' · ');
    st.mail = st.mail.filter(x => !x.lu);
    st.mail.unshift({ id: ++st.mailSeq, date: st.date, read: false, score: 0, lu: 1, cat: '구단', from: '1군 감독', title: `📋 오늘 라인업 — ${tName(st, m[0])} @ ${tName(st, m[1])}`,
      body: `■ 나: ${head}${why}\n\n■ 선발 타순\n${order}${sp ? `\n\n■ 선발 투수: ${nm(sp)}` : ''}${bench ? `\n\n■ 벤치: ${bench}` : ''}${pen ? `\n■ 불펜: ${pen}` : ''}` });
    st.newMail = (st.newMail || 0) + 1;
  }
  // 오늘 내 구단 경기에서 나의 기용 (홈 화면·경기 준비 카드)
  function proRole(st) {
    const lg = st.lg, lu = lg.lineup, me = st.me; if (!lu) return '';
    if (st.lvl !== 'kbo') return '퓨처스';
    const bi = lu.bat.findIndex(x => x.id === 'ME');
    if (bi >= 0) return `${bi + 1}번 ${POS_KO[lu.bat[bi].slot] || M.POS_KO[lu.bat[bi].slot] || lu.bat[bi].slot} 선발`;
    if (lg.cur.phase !== 'post' && lu.sp[M.nextSp(lg)] === 'ME') return '선발 등판';
    if (lu.CL === 'ME') return '마무리 대기';
    if ((lu.SU || []).indexOf('ME') >= 0 || (lu.MR || []).indexOf('ME') >= 0 || (lu.LR || []).indexOf('ME') >= 0) return '불펜 대기';
    return lu.sp.indexOf('ME') >= 0 ? '선발 로테이션 (오늘 휴식)' : '벤치 대기';
  }
  // 오늘 라인업: 엔진 자동 라인업 위에 감독 판단(9-2 기용점수·시험·부여 역할)을 덮어쓴다
  function setLineup(st) {
    const lg = st.lg, lu = M.autoLineup(M.myPool(lg)); st.use = null;
    if (st.lvl === 'kbo') { const away = st.natl && st.natl.away, rest = away || (st.restUntil && st.restUntil >= st.date); const u = rest ? { start: false, slot: slotOf(st.me.pos), why: away ? '대표팀 차출 (소속팀은 대체 선수)' : '휴식 (요청)' } : todayUse(st, { idx: lg.cur.day }); st.use = u; applyUse(st, lu, u); if (u.start) promTop(st, lu); putMe(st); }
    spTurn(st, lu);
    if (st.balOn) { const k = (st.lvl || '') + ':' + (st.use ? String(st.use.why).slice(0, 14) : '-') + ':' + (lu.sp.indexOf('ME') >= 0 ? 'rot' : (lu.LR || []).indexOf('ME') >= 0 ? 'LR' : 'x'); st.balWhy = st.balWhy || {}; st.balWhy[k] = (st.balWhy[k] || 0) + 1; }
    lg.lineup = lu; lg.lineups[lg.my] = lu;
  }
  // 14-4 선발 로테이션: 내 선발 차례는 마지막 등판 뒤 팀 5경기째 (최소 4일 휴식 · 마지막 등판이 오래된 순서).
  //   매일 다시 짜는 자동 라인업에서 내 자리 번호가 바뀌어 3~4경기마다 차례가 오던 것을 막는다 (M8)
  function spTurn(st, lu) {
    const lg = st.lg, cur = lg.cur; if (!lu || cur.phase === 'post') return;
    const i = lu.sp.slice(0, 5).indexOf('ME'); if (i < 0) return;
    const rot = (cur.rot && cur.rot[lg.my]) || 0, idx = rot % 5, last = st.spRot;
    const due = last == null || rot <= last || rot - last >= 5;   // 같은 날 다시 짜도 그대로
    const sw = j => { const t = lu.sp[j]; lu.sp[j] = 'ME'; lu.sp[i] = t; };
    if (due) { if (i !== idx) sw(idx); st.spRot = rot; }
    else if (i === idx) sw((idx + 1) % 5);
  }
  function applyUse(st, lu, u) {
    const me = st.me, riv = () => { const c = rivalOf(st, u.slot); return c && c.id; };
    if (!isP(me.pos) && !isP(u.slot)) {
      const i = lu.bat.findIndex(x => x.id === 'ME');
      if (u.start) {
        let j = lu.bat.findIndex(x => x.slot === u.slot); if (j < 0) j = lu.bat.findIndex(x => x.slot === 'DH'); if (j < 0) j = 8;
        if (i < 0) lu.bat[j] = { id: 'ME', slot: lu.bat[j].slot };
        else if (i !== j) { const other = lu.bat[j].id; lu.bat[j] = { id: 'ME', slot: lu.bat[j].slot }; lu.bat[i] = { id: other, slot: lu.bat[i].slot }; }
        lu.BN = (lu.BN || []).filter(id => id !== 'ME');
      } else if (i >= 0) { let r = riv(); if (!r || lu.bat.some(x => x.id === r)) r = (lu.BN || []).find(id => id !== 'ME' && !lu.bat.some(x => x.id === id)) || myTeam(st).roster.map(id => st.lg.players[id]).filter(p => p && p.id !== 'ME' && !isP(p.pos) && !M.isHurt(st.lg, p.id, st.lg.cur.day) && !M.inFarm(st.lg, p.id) && !lu.bat.some(x => x.id === p.id)).sort((a, b) => M.dispOvr(b.r, b.pos) - M.dispOvr(a.r, a.pos) || (a.id < b.id ? -1 : 1)).map(p => p.id)[0] || r;   // 경쟁자가 이미 다른 자리에 있으면 후보 타자가 대신 (지명타자·피로 휴식 날에도 실제로 빠진다, M9)
        if (r && !lu.bat.some(x => x.id === r)) { lu.bat[i] = { id: r, slot: lu.bat[i].slot }; lu.BN = [ 'ME' ].concat((lu.BN || []).filter(id => id !== r && id !== 'ME')); } }
    } else if (u.slot === 'SP') {
      const i = lu.sp.indexOf('ME');
      if (u.start && i < 0) lu.sp[4] = 'ME';
      else if (!u.start && i >= 0 && (u.gate || !(st.grant || st.trial))) { const r = riv(), pl = id => st.lg.players[id], alt = r && lu.sp.indexOf(r) < 0 ? r : (lu.LR || []).find(id => id !== 'ME' && pl(id) && pl(id).pos === 'SP'); if (alt) { lu.sp[i] = alt; lu.LR = ['ME'].concat((lu.LR || []).filter(id => id !== 'ME' && id !== alt)); } }   // 밀린 선발은 롱릴리프 (14-3 선발 대기) · 경쟁자가 이미 로테이션이면 로테이션 밖 선발로 채운다 (M8 수정)
    } else if (u.slot === 'RP' && u.start) {
      lu.MR = (lu.MR || []).filter(id => id !== 'ME'); lu.LR = (lu.LR || []).filter(id => id !== 'ME');
      if (clOn(st, lu)) { const old = lu.CL !== 'ME' ? lu.CL : null; lu.CL = 'ME'; lu.SU = (old ? [old] : []).concat((lu.SU || []).filter(id => id !== 'ME' && id !== old)).slice(0, Math.max(1, (lu.SU || []).length)); }
      else { lu.SU = ['ME'].concat((lu.SU || []).filter(id => id !== 'ME')).slice(0, Math.max(1, (lu.SU || []).length)); if (lu.CL === 'ME') lu.CL = null; }
    }
  }
  // 14-3 필승조 → 마무리 (M8): 기용점수가 팀 마무리보다 3점 넘게 높으면 마무리를 맡는다. 한 번 맡으면 3점 넘게 밀릴 때까지 유지 [기본값]
  //   (예전에는 내 구원투수를 늘 필승조에만 넣어 마무리·세이브왕 경로가 없었다)
  function clOn(st, lu) {
    const lg = st.lg, id = lu.CL && lu.CL !== 'ME' ? lu.CL : (st.clRiv || null), p = id && lg.players[id]; if (!p) return !!st.clOn;
    const mine = myScore(st, 'RP').total, sc = scoreParts(p.r, 'RP', 100, seasonForm((lg.cur.stats || {})[p.id], true), 0, 0).total;
    st.clRiv = p.id; st.clOn = st.clOn ? mine >= sc - 3 : mine > sc + 3; return st.clOn;
  }
  const myPosIn = box => { for (const t in (box && box.b) || {}) for (const r of box.b[t]) if (r[0] === 'ME') return r[1]; return null; };
  function trimBox(lg) { const ks = Object.keys(lg.cur.myBox); for (const k of ks.slice(0, Math.max(0, ks.length - 10))) delete lg.cur.myBox[k]; }   // 저장 용량: 내 구단 박스스코어는 최근 10경기만
  // 내 구단 경기 하나가 끝난 뒤 (스킵·직접 공통)
  function proAfter(st, before, box, post) {
    const lg = st.lg, c = lg.cur;
    pvGame(st, box); if (c.fut && c.fut.mp) pvGame(st, { mp: c.fut.mp[2] }, c.fut.mp[1]);   // 31-7 핫/콜드존 기록 (1군·포스트시즌·퓨처스)
    const kb = post ? null : diffStat(before.k, c.stats.ME), fb = diffStat(before.f, c.fut && c.fut.stats.ME);
    let pd = null;
    if (post) { const P = c.post, now = P && P.stats && P.stats.ME; if (now) { pd = diffStat(st.postSnap ? JSON.stringify(st.postSnap) : null, now); st.postSnap = JSON.parse(JSON.stringify(now)); } }
    if (kb) { creditGame(st, 'kbo', kb, myPosIn(box)); gameNews(st, kb, '1군', 'kbo'); if (!st.debut) { st.debut = st.date; nwPop(st, { ic: "🎉", k: "DEBUT", t: "1군 데뷔!", m: statLine(kb) }); cand(st, 'me', 40, { stopK: 'rec', cat: '기록', title: `🎉 1군 데뷔전`, body: `${dTxt(st.date)}, 드디어 1군 경기에 나섰다. ${statLine(kb)}` }); log(st, `1군 데뷔 (${tName(st, lg.my)})`); } }
    if (pd) { creditGame(st, 'kbo', pd); gameNews(st, pd, '포스트시즌', 'post'); }
    if (box && !post) { st.iron = kb && ((kb.b && kb.b.PA) || (kb.p && kb.p.outs)) ? (st.iron || 0) + 1 : 0; if (st.iron >= 200) nickAdd(st, 'iron', '200경기 연속 출장'); lcGame(st, kb, box); }   // 35-5 철인
    if (kb) evDaily(st, kb);
    if (fb) { creditGame(st, 'fut', fb); gameNews(st, fb, '퓨처스', 'fut'); futObsGame(st, fb); }
    fmGame(st, kb, fb);   // 33-6 폼 변경 뒤 실전 기록
    st.awayG = !!(box && fxOn(st, 'away') && box.a === lg.my);
    const fq = !post && st.lvl === 'fut' && c.fut && (c.fut.my || [])[(c.fut.my || []).length - 1], fu = fq && fq[0] === c.day - 1;   // 183차: 퓨처스에 있으면 그날 퓨처스 경기를 최근 경기에 남긴다
    if (fu) recentAdd(st, { date: st.date, lv: '퓨처스', opp: tName(st, fq[1]), home: false, sc: [fq[2], fq[3]], res: fq[2] > fq[3] ? 'W' : fq[2] < fq[3] ? 'L' : 'T', line: fb ? statLine(fb) : '출전 없음', box: null }, '퓨처스', fb);
    if (box) {
      const me0 = box.a === lg.my ? 0 : 1, opp = me0 ? box.a : box.h, sc = [box.sc[me0], box.sc[1 - me0]];
      if (!fu) recentAdd(st, { date: st.date, lv: post ? '포스트시즌' : '1군', opp: tName(st, opp), home: me0 === 1, sc, res: box.win == null ? 'T' : box.win === lg.my ? 'W' : 'L', line: (kb || pd) ? statLine(kb || pd) : '출전 없음', box }, post ? '포스트시즌' : '1군', kb || pd);
      const mp = myPosIn(box), gid = box.id || (st.date + '|' + lg.my); trialTick(st, kb || pd, mp, gid); promGame(st, kb || pd, box); if (kb && !post) recGame(st, kb, box); rvGame(st, kb || pd, box, post ? 'post' : 'kbo'); afterPlay(st, kb || pd, mp && !isP(mp) && mp !== 'DH' ? mp : null, box); if (kb || pd) st.lastPlay = st.date;
      if (st.injLim && --st.injLim.n <= 0) st.injLim = null;
      if (st.lvl === 'kbo' && !post) st.st10 = (st.st10 || []).concat([!!(st.use && st.use.start)]).slice(-10);
      injCheck(st, kb || pd || fb);
    } else if (fb) { afterPlay(st, fb, null); st.lastPlay = st.date; injCheck(st, fb); }
    if (kb || pd) { trGame(st, kb, pd, box); ainvRun(st); }
    vsAdd(st, box, kb); st.awayG = false;
    trimBox(lg);
    leagueNews(st);
  }
  // 중요 경기 (8-1): 개막전 · 1군 데뷔전 · 포스트시즌
  function proImportant(st) { const c = st.lg.cur; return c.phase === 'post' ? '포스트시즌' : c.day === 0 ? '개막전' : !st.debut && st.lvl === 'kbo' && st.use && st.use.start ? '1군 데뷔전' : ''; }
  function proDay(st, o) {
    const lg = st.lg, cur = lg.cur, stop = o && o.stop && !(st.pend && st.pend.skip) ? o.stop : false;
    fxDaily(st); bpDaily(st);   // 33-5 부상 뒤 분기
    const drDue = () => { if (st.date >= ymd(lg.year, DR.day[0], DR.day[1]) && !(st.drafts && st.drafts[lg.year])) drWatch(st, lg.year); };   // 매년 지명식 (9월 21일). 정규시즌이 먼저 끝나는 해에도 열리게 포스트시즌·시즌 뒤에도 본다
    if (cur.phase === 'done' || cur.phase === 'off') { drDue(); return seasonEnd(st); }
    if (cur.phase === 'regDone') { M.leaguePostInit(lg); cand(st, 'team', 25, { cat: '리그', title: '정규시즌 종료', body: standTxt(st, 5) }); return 'break'; }
    if (cur.phase === 'post') {
      const dt = proDate(st); if (weekKey(dt) !== st.wk) { st.date = dt; relWeek(st); evWeek(st); lkWeek(st); weekTurn(st); return "week"; }
      st.date = dt; drDue();
      { const r = natCatchUp(st, dt, o); if (r) return r; }
      if (injDaily(st) || svcDaily(st) === 'out') return outDay(st, true);
      trainDay(st); reqDaily(st); promDay(st);
      const n0 = M.postNext(lg);
      if (n0 && n0.mine && stop) { setLineup(st); st.pend = { date: dt, kind: 'post', title: `${n0.r.name} ${n0.gi || ''}차전`, a: tName(st, n0.a), h: tName(st, n0.h), role: proRole(st), start: true }; return 'game'; }
      if (n0 && n0.mine) setLineup(st);
      const before = snap(st), n = M.playPostGame(lg);
      if (n) { postNews(st, n); if (n.mine) proAfter(st, before, lg.cur.myBox[n.id] || null, true); else leagueNews(st); }
      st.pend = null;
      return true;
    }
    // 정규시즌 하루
    if (cur.day === 0 && !st.opened && !(st.fa && !st.fa.done)) { const r = campStep(st, o); if (r) return r; st.opened = true; rosterCheck(st, true); }
    { const dt = proDate(st); if (weekKey(dt) !== st.wk) { st.date = dt; mgWeek(st); aitWeek(st); mtWeek(st); frInit(st, lg); frWeek(st, lg, dt); relWeek(st); evWeek(st); lkWeek(st); weekTurn(st); return "week"; } }
    st.date = proDate(st); farewellTick(st);
    { const r = natCatchUp(st, st.date, o); if (r) return r; }
    if (st.date >= ymd(lg.year, DR.day[0], DR.day[1]) && !(st.drafts && st.drafts[lg.year])) drWatch(st, lg.year);   // 매년 지명식 구경
    const hold = brkHold(st);   // 183차 올스타 휴식기 첫날
    if (st.trq && inSvc(st)) st.trq = null;
    if (st.fa && !st.fa.done) { const r = faFreeTick(st); if (hold) st.asb = lg.year; else outDay(st); return r === 'stop' ? 'stop' : true; }
    regTick(st); tradeTick(st); tvDaily(st); fcDaily(st); xgDaily(st); fmDaily(st); contractTick(st);   // 정규시즌 하루에 한 번 (경기마다 멈춰도 같은 순서)
    if (weekKey(st.date) !== st.shiftWk) { st.shiftWk = weekKey(st.date); roleShift(st); }
    { const w0 = !!st.svc, sv = svcDaily(st); if (o && w0 && !st.svc) return 'stop'; if (injDaily(st) || sv === 'out') { if (hold) { st.asb = lg.year; return 'break'; } return outDay(st); } if (sv === 'fut') { st.lvl = 'fut'; lg.farm = ['ME']; if (!lg.cards.ME) putMe(st); } }
    asDaily(st);
    if (cur.day >= bkDay(lg) && st.asb !== lg.year) {   // 올스타 브레이크 (휴식기)
      st.asb = lg.year; const s = cur.stats.ME;
      mail(st, { cat: '리그', from: 'KBO', title: `⭐ ${lg.year} 올스타 브레이크`, body: `${brkOn(lg) ? `정규시즌 절반이 지났다. 오늘부터 나흘 쉰다.\n${mdTxt(asDate(st))} (토) 올스타전 · ${mdTxt(addDays(asDate(st), 3))} (화) 후반기 시작` : '정규시즌 절반이 지났다. 이제 후반기가 시작된다.'}\n\n■ 내 전반기: ${s && (s.b.G || s.p.G) ? '1군 ' + statLine(s) : st.lvl === 'kbo' ? '출전 없음' : '퓨처스'}\n\n■ 순위\n${standTxt(st, 10)}`, act: 'l-asg' }, true);
      if (st.lvl === 'kbo') recHalfReport(st);   // 35-1 에이전트 전반기 리포트
      epHalf(st);   // 30-3 평가 보고서
      return 'break';
    }
    if (weekKey(st.date) !== st.lastCheck) { const l0 = st.lvl; st.lastCheck = weekKey(st.date); rosterCheck(st); if (l0 !== st.lvl && o) return 'stop'; }   // 월요일 1·2군 검토 · 빌드 98: 바뀌면 그날 경기 전에 멈춰서 먼저 알린다
    trainDay(st); reqDaily(st); mgrInitiative(st); promDay(st); futDaily(st); foDaily(st);
    setLineup(st);
    const plays = (cur.sched[cur.day] || []).some(([a, h]) => a === lg.my || h === lg.my);
    const imp = plays && proImportant(st);
    if (plays && st.lvl === 'kbo' && stop && (stop === 'all' || imp)) {
      const m = cur.sched[cur.day].find(([a, h]) => a === lg.my || h === lg.my);
      st.pend = { date: st.date, kind: 'kbo', title: `정규시즌 ${cur.day + 1}번째 날`, a: tName(st, m[0]), h: tName(st, m[1]), role: proRole(st), why: st.use && st.use.why, start: !!(st.use && st.use.start), imp };
      luMail(st, m);
      return 'game';
    }
    const before = snap(st), n0 = cur.myGames.length;
    if (plays && st.lvl === 'kbo') {
      const m = cur.sched[cur.day].find(([a, h]) => a === lg.my || h === lg.my), g = M.watchDay(lg);
      if (g) { const rec = []; autoDrive(st, g, rec); g.finish(); const id = cur.myGames.length > n0 ? cur.myGames[cur.myGames.length - 1] : null; proAfter(st, before, id ? cur.myBox[id] : null); reviewFrom(st, g, rec, tName(st, m[0] === lg.my ? m[1] : m[0]), '정규시즌'); st.pend = null; return true; }
    }
    M.playLeagueDay(lg); mgDay(st);
    const id = cur.myGames.length > n0 ? cur.myGames[cur.myGames.length - 1] : null;
    proAfter(st, before, id ? cur.myBox[id] : null);
    st.pend = null; delete st.lvJ;
    return true;
  }
  const snap = st => { const c = st.lg.cur; return { k: JSON.stringify((c.stats.ME) || null), f: JSON.stringify((c.fut && c.fut.stats.ME) || null) }; };
  function diffStat(a, b) { const z = T.emptyStat(); if (!b) return null; const A = (a && JSON.parse(a)) || T.emptyStat(); for (const s of ['b', 'p']) for (const k in z[s]) z[s][k] = (b[s][k] || 0) - (A[s][k] || 0); return z.b.G || z.p.G ? z : null; }
  function afterGame(st, before) {
    const c = st.lg.cur, kb = diffStat(before.k, c.stats.ME), fb = diffStat(before.f, c.fut && c.fut.stats.ME);
    if (kb) { creditGame(st, 'kbo', kb); gameNews(st, kb, '1군', 'kbo'); if (!st.debut) { st.debut = st.date; nwPop(st, { ic: "🎉", k: "DEBUT", t: "1군 데뷔!", m: statLine(kb) }); cand(st, 'me', 40, { stopK: 'rec', cat: '기록', title: `🎉 1군 데뷔전`, body: `${dTxt(st.date)}, 드디어 1군 경기에 나섰다. ${statLine(kb)}` }); log(st, `1군 데뷔 (${tName(st, st.lg.my)})`); } }
    if (fb) { creditGame(st, 'fut', fb); gameNews(st, fb, '퓨처스', 'fut'); futObsGame(st, fb); }
    fmGame(st, kb, fb);   // 33-6 폼 변경 뒤 실전 기록
  }
  // 내 경기 소식 (큰 경기만 개별 메일 후보)
  function gameNews(st, g, where, lv) {
    const b = g.b, p = g.p, me = st.me, tot = st.tot || (st.tot = { HR: 0, H: 0, W: 0, SV: 0, K: 0 });
    const lvW = lv === 'kbo' ? 1 : 0;
    if (lv === 'kbo') { const was = Object.assign({}, tot); tot.HR += b.HR; tot.H += b.H; tot.W += p.W; tot.SV += p.SV; tot.K += p.K;
      if (!was.HR && tot.HR) cand(st, 'me', 40, { cat: '기록', title: '💥 1군 첫 홈런!', body: `${dTxt(st.date)} 1군 무대 첫 홈런을 쏘아 올렸다.` });
      if (!was.W && tot.W) cand(st, 'me', 40, { cat: '기록', title: '⚾ 1군 첫 승!', body: `${dTxt(st.date)} 1군 첫 승리를 따냈다. ${statLine(g)}` });
      if (!was.SV && tot.SV) cand(st, 'me', 35, { cat: '기록', title: '🔒 1군 첫 세이브', body: `${dTxt(st.date)} 경기를 끝까지 지켰다.` });
      for (const n of [100, 200, 300, 400, 500]) if (was.HR < n && tot.HR >= n) cand(st, 'me', 40, { cat: '기록', title: `통산 ${n}홈런`, body: `1군 통산 ${n}번째 홈런.` });
      for (const n of [500, 1000, 1500, 2000, 2500]) if (was.H < n && tot.H >= n) cand(st, 'me', 40, { cat: '기록', title: `통산 ${n}안타`, body: `1군 통산 ${n}안타를 채웠다.` });
      for (const n of [50, 100, 150, 200]) if (was.W < n && tot.W >= n) cand(st, 'me', 40, { cat: '기록', title: `통산 ${n}승`, body: `1군 통산 ${n}승.` });
    }
    if (b.HR >= 2 || b.H >= 4) cand(st, 'me', 5 + lvW * 10, { cat: '기록', title: `${where} ${b.HR >= 2 ? `멀티 홈런` : `${b.H}안타`} 맹타`, body: `${dTxt(st.date)} ${statLine(g)}` });
    if (p.outs >= 21 && p.ER === 0) cand(st, 'me', 5 + lvW * 10, { cat: '기록', title: `${where} ${Math.floor(p.outs / 3)}이닝 무실점`, body: `${dTxt(st.date)} ${statLine(g)}` });
  }
  // 포스트시즌 내 경기: 성장 크레딧은 1군 기준으로 (cur.post.stats)
  function afterPost(st, before) {
    const P = st.lg.cur.post, now = P && P.stats && P.stats.ME; if (!now) return;
    const d = diffStat(st.postSnap ? JSON.stringify(st.postSnap) : null, now); st.postSnap = JSON.parse(JSON.stringify(now));
    if (d) { creditGame(st, 'kbo', d); gameNews(st, d, '포스트시즌', 'post'); }
  }
  function postNews(st, n) {
    const lg = st.lg, r = n.r, P = lg.cur.post;
    if (n.mine && r.games.length === 1) cand(st, 'team', 40, { cat: '리그', title: `🍂 ${r.name} 시작`, body: `${tName(st, n.a)} vs ${tName(st, n.h)}` });
  }
  function leagueNews(st) {
    // 엔진 소식 → 메일 후보 점수 (60 이상 = 개별 메일 후보, 30 이상 = 주간 브리핑 한 줄) [기본값]
    //   우리 팀 경기 결과는 브리핑 순위로 대신한다 (포스트시즌만 개별). 내 기록은 gameNews가 따로 만든다
    const N = st.lg.cur.news || [], my = st.lg.my;
    for (const x of N) {
      if (x._l) continue; x._l = 1;
      if (x.pid === 'ME') continue;
      const mine = x.t === my, k = x.k;
      const sc = k === 'game' ? (x.post ? 55 : 0) : k === 'streak' ? (/([5-9]|\d\d)연/.test(x.txt) ? 62 : 40) : k === 'inj' ? (mine ? 62 : 30) : k === 'retire' ? (mine ? 45 : 35)
        : k === 'pit' && /완봉/.test(x.txt) ? 50 : k === 'hr' && /\d+호|폭발/.test(x.txt) && /(30|40|50)호/.test(x.txt) ? 55 : k === 'fut' ? 10 : mine ? 35 : 30;
      if (sc) mail(st, { score: sc + (x.post ? 10 : 0), cat: x.post ? '가을야구' : mine ? '구단' : '리그', title: x.txt, body: x.txt, line: true, grp: k === "streak" ? "streak" : undefined });
    }
  }
  function standTxt(st, n) { return M.leagueStandings(st.lg).slice(0, n || 10).map(s => `${s.rank}위 ${s.name} ${s.w}승 ${s.l}패${s.t ? ` ${s.t}무` : ''}${s.id === st.lg.my ? ' ◀' : ''}`).join('\n'); }

  // ---------------- 시즌 끝 (시상 → 성장·노화 정리 → 다음 시즌) ----------------
  function seasonEnd(st) {
    const lg = st.lg, cur = lg.cur, me = st.me;
    if (cur.phase === 'done') {
      phSave(st, lg);   // 180차: 선수별 시즌 기록
      const sum = M.leagueSummary(lg, false), aw = cur.awards;
      const mine = M.awardsOf(aw, 'ME');
      st.date = proDate(st);
      flushWeek(st, null);
      const seqAw = st.mailSeq;
      if (cur.champion === lg.my) { if (st.svc && st.date >= st.svc.from) log(st, `${lg.year} 소속팀 우승 (군 복무 중이라 내 우승 기록에는 넣지 않는다)`); else { st.awPend.push({ list: [`${lg.year} 한국시리즈 우승`], cup: true }); log(st, `${lg.year} 한국시리즈 우승`); } }   // 복무 중 우승은 명예의 전당·도전과제 우승 횟수에서 뺀다
      if (mine.length) { st.awPend.push({ list: mine.map(a => String(a)) }); mail(st, { cat: '시상', from: 'KBO', title: `🏅 ${lg.year} 시상: ${mine.join(', ')}`, body: `${nickTag(st)}${me.name}이(가) ${mine.join(', ')}을(를) 받았다.` }, true); mine.forEach(a => log(st, `${lg.year} ${a}`)); pcAward(st, mine.map(String)); }
      const row = k => (sum.stats[k] || []).find(x => x.n === me.name && x.t === lg.my);
      const s = cur.stats.ME, fs = cur.fut && cur.fut.stats.ME;
      st.hist.push({ year: lg.year, age: me.age, lv: st.fa && !st.fa.done ? 'FA 미계약' : st.svc && st.date >= st.svc.from ? (st.svc.kind === 'sangmu' ? '상무' : '군 복무') : s && (s.b.G + s.p.G) ? '1군' : '퓨처스', team: st.svc && st.date >= st.svc.from && st.svc.kind === 'sangmu' ? '국군체육부대(상무)' : tName(st, lg.my), k: s || null, f: fs || null, rb: s && s.b.PA ? row('bat') || null : null, rp: s && s.p.outs ? row('pit') || null : null, adj: recAdj(lg), aw: mine.map(String).concat(st.awY || []), ovr: ovrD(me), oi: Math.round(ovrI(me)), champ: cur.champion === lg.my });
      st.awY = [];
      const awTxt = aw ? awLines(aw, id => tName(st, id)) : '';
      mail(st, { cat: '리그', from: 'KBO', title: `${lg.year} 시즌 결산`, body: `우승: ${tName(st, cur.champion)}\n\n${standTxt(st)}\n\n${awTxt}` }, true);
      awcMake(st, lg.year, aw, seqAw, mine.length > 0);
      mgSeasonEnd(st); hscYear(st); cpYear(st); relSeasonEnd(st, sum, aw, mine); nickSeason(st, aw); futSeasonEnd(st); glEnd(st); rvSeasonEnd(st, aw, mine); recSeasonEnd(st); trSeasonEnd(st); atAddSeason(st); balProbe(st, sum, aw);
      if (st.farewell === lg.year) { cur.phase = 'off'; retire(st, `${kAge(me.age)}세, 은퇴 투어를 마치고 은퇴`); return 'stop'; }
      cur.phase = 'off'; st.offR0 = { y: lg.year, t: lg.my, ids: myTeam(st).roster.slice() };   // 180차: 비시즌 브리핑에서 '왜 떠났나'를 따질 기준 명단
      // 겨울: 나이·노화 (38-13 + v1), 남은 크레딧 자동 투자
      yearAgingL(st); if (!inSvc(st)) natGrow(st, 'winter'); else if (st.svc.kind === 'sangmu') natGrow(st, 'sangmu');
      autoInvest(st, true);
      retireCheck(st);
      if (st.phase === 'pro') { optSettle(st); ctSettle(st); lateCareer(st); bpSeason(st); fcYear(st); owCal(st); tvYear(st); epYear(st); fmYear(st); pcYear(st); lcYear(st); contractStep(st); milOffer(st); }
      return 'stop';
    }
    if (st.fa && !st.fa.done && st.fa.y === lg.year) { const r = faDay(st); if (r) return r; }
    if (st.phase === 'pro' && !(st.fa && st.fa.y === lg.year)) {
      if (!(st.lfa && st.lfa.y === String(lg.year))) { const r = lfaRun(st); if (r) return r; }
      else if (st.lfa.q && st.lfa.q.length) { const d = st.lfa.q[0].d, r = natCatchUp(st, d, null); if (r) return r; if (d > st.date) { st.date = d; st.wk = weekKey(d); } const n = lfaNext(st, lg); if (n) mail(st, { cat: n.mine ? '중요' : '리그', from: 'KBO', title: n.title, body: n.body, act: 'l-lfa', dy: String(lg.year) }, true); return true; }
    }   // 리그 FA 시장 (내가 FA가 아닌 해)
    { const r = negDaily(st); if (r) return r; }
    { const mm = st.mail.find(m => m.need && /^(mil|mil2)$/.test(m.need.kind) && !m.done); if (mm) { const due = mm.due || addDays(mm.date || st.date, 14); if (st.date < due) { st.date = due; return 'stop'; } mm.done = 'auto'; milAnswer(st, mm.need.kind, mm.need.opts.some(x => x[0] === 'later') ? 'later' : mm.need.kind === 'mil' ? 'sangmu' : 'active'); return 'stop'; } }
    // off → 다음 시즌 (그해 남은 국제대회 — 11월 프리미어12·APBC 등 — 를 먼저 치른다)
    { const end = ymd(lg.year, 12, 31), d0 = st.date; for (let i = 0; i < 80; i++) { const n = natNextDate(st); if (!n || n > end) break; st.date = n > st.date ? n : st.date; natCatchUp(st, n, null); if (natAsk(st)) return 'stop'; /* 36-1 대표 발탁 회신은 마감 전에 멈춘다 (다음 진행 때 이어서) */ } if (st.date < d0) st.date = d0; if ((st.awY || []).length && st.hist.length) { const h = st.hist[st.hist.length - 1]; h.aw = (h.aw || []).concat(st.awY); st.awY = []; } }
    if (owWait(st)) return 'stop';   // 33-4 12월: 겨울 훈련 계획
    lfaFlush(st, lg); const roster0 = myTeam(st).roster.slice(); const sv = lg.my; lg.my = '__';
    const on0 = new Set(); for (const t of lg.teams) for (const id of t.roster) on0.add(id);
    foPre(st);   // 32-7
    frInit(st, lg); frAge(st, lg); const gone = M.aiSeason(lg, frFill(lg));
    lg.my = sv;
    { const on1 = new Set(Object.keys(lg.cards)); for (const t of lg.teams) for (const id of t.roster.concat(t.fr || [])) on1.add(id); for (const id of on0) if (!on1.has(id) && lg.players[id]) lg.players[id].ret = lg.year; }   // 27-1 ④ 은퇴 표시
    for (const g of gone) { const p = g.rid && lg.players[g.rid]; if (p) rkCap(p); }   // 180차: 신인 능력치 상한
    foPost(st, gone);   // 32-7 외국인 시장
    frIntake(st, lg);   // 182차 퓨처스
    bdYear(st);   // 34-2 인기도·광고
    for (const t of lg.teams) for (const id of t.roster) if (lg.players[id] && lg.players[id].age == null) lg.players[id].age = 22;
    lg.season++; lg.year++;
    T.startLeagueSeason(lg); st.grant = null; st.trial = null; st.mon = null; natPlan(st, lg.year); mgNewSeason(st);
    mail(st, offBrief(st, roster0, gone), true);
    lg.cur.news = [];
    for (const g of gone) if (g.ovr >= 72 || g.t === lg.my) cand(st, g.t === lg.my ? 'team' : '', 25, { cat: '리그', title: `[${tName(st, g.t)}] ${g.name} ${kAge(g.age)}세 은퇴`, body: `OVR ${g.ovr}${g.rookie ? ` · 신인 ${g.rookie} 합류` : ''}`, line: true });
    st.postSnap = null; st.opened = false; st.proYear++; st.cum = {};
    ageUp(st); putMe(st);
    if (st.moveTo) joinTeam(st, st.moveTo, 'FA 이적');
    if (st.fa && st.fa.done) st.fa = null;
    st.date = ymd(lg.year, 1, 5); st.wk = weekKey(st.date);
    mail(st, { cat: '구단', from: `${tName(st, lg.my)} 단장`, title: `${lg.year} 시즌 준비`, body: `프로 ${st.proYear}년 차, ${kAge(me.age)}세 시즌이다. OVR ${ovrD(me)}.` }, true);
    paySalary(st); bdPay(st); evSeason(st); glStart(st); fcSeason(st); owApply(st);
    return 'stop';
  }
  // 노화 (38-13 + 인생모드 v1): 노화형 · 배율 · 능력치별 하락 지연 · 급락/유지 시즌 · 30·34세 다시 뽑기
  function yearAging(st) {
    const me = st.me, ag = me.ag, R = rng(st, 'age|' + me.age);
    ag.lost = {};   // 7-8 복구 할증: 지난 하락분 표시는 결산마다 지운다
    const heavy = ag.heavy, s9 = st.lg && st.lg.cur.stats && st.lg.cur.stats.ME; ag.heavy = !!(s9 && me.age >= 30 && s9.b.PA + s9.p.outs / 3 * 3.3 > (650 + (ag.body - 50) * 4) * 1.2);
    if (me.age === 30) { const two = mainK(me).slice().sort((a, b) => (ag.delay[a] || 0) - (ag.delay[b] || 0)).slice(0, 2); mail(st, { cat: '의료진', from: '트레이너', title: `${kAge(30)}세 메디컬 리포트`, body: `서른이 됐다. 몸을 보니 먼저 약해질 수 있는 곳은 ${two.map(k => KO[k]).join('·')}이다.\n지금은 괜찮다. 다만 이 부분은 미리 관리하자.` }, true); }
    if (me.age === 30) { const t = pickW(R, Object.entries(B.aging).map(([k, v]) => [k, v[0]])); ag.type = t[0]; }
    if (me.age === 34) { const order = ['철인', '장수', '보통', '조기'], i = order.indexOf(ag.type), j = clamp(i + (R() < 0.5 ? -1 : 1), 0, 3); if (R() < 0.5) ag.type = order[j]; }
    const [, start0, lo, hi] = B.aging[ag.type];
    const start = start0 + (ag.body >= 70 ? 1 : ag.body < 40 ? -1 : 0);
    if (me.age < start) return;
    let ev = null;
    if (me.age >= 33) { const x = R(); if (ag.last !== 'crash' && x < (B.crash + (heavy ? 0.04 : 0)) * (ag.last ? 0.5 : 1)) ev = 'crash'; else if (ag.last !== 'hold' && x > 1 - B.hold * (ag.last ? 0.5 : 1)) ev = 'hold'; }
    ag.last = ev;
    if (ev === 'hold') { mail(st, { cat: '의료진', from: '트레이너', title: '세월을 거스른다', body: `${kAge(me.age)}세, 올겨울 몸 상태는 작년 그대로다.` }, true); return; }
    const yrs = me.age - start, mul = ag.mul * (ev === 'crash' ? 1.8 : 1), drop = [];
    for (const k of mainK(me)) {
      if (yrs < (ag.delay[k] || 0)) continue;
      const d = (lo + Math.floor(R() * (hi - lo + 1))) * (1 + 0.4 * (yrs - (ag.delay[k] || 0))) * mul * (isP(me.pos) ? B.pitAging : 1);
      me.r[k] = r1(clamp(me.r[k] - d, 20, 99)); if (d >= 1) drop.push(KO[k]); ag.lost[k] = r1((ag.lost[k] || 0) + d);
    }
    if (me.age === 30 || ev === 'crash' || drop.length) mail(st, { cat: '의료진', from: '트레이너', title: ev === 'crash' ? '에이징 커브가 왔다' : `${kAge(me.age)}세 겨울 몸 상태`, body: drop.length ? `${drop.slice(0, 3).join('·')} 쪽이 예전 같지 않다.` : '아직은 큰 변화가 없다.' }, true);
  }
  function retireCheck(st) {
    const me = st.me, o = ovrD(me); markPeak(me);
    // 은퇴는 직접 고른다 (선택은 최소한으로): 34세부터 내리막이 보이면, 40세부터는 매년 묻는다. 45세는 끝 [기본값]
    if (me.age >= 45) { retire(st, `${kAge(me.age)}세, 더는 몸이 따라 주지 않아 은퇴`); return; }
    const down = o <= me.peakOvr - 5 || (st.lvl === 'fut' && st.proYear > 3);
    if (me.age >= 40 || (me.age >= 34 && down)) {
      mail(st, { cat: '중요', from: `${tName(st, st.lg.my)} 단장`, title: '거취에 대해 이야기하고 싶다', body: `${kAge(me.age)}세. ${down ? `최고였을 때보다 내려왔다 (OVR ${me.peakOvr} → ${o}).` : `아직 OVR ${o}, 여전히 팀의 중심이다.`}\n은퇴를 생각해 볼 때가 됐다. 결정은 네 몫이다.`, need: { kind: 'retire', opts: [['retire', '은퇴한다'], ['stay', '한 시즌 더 뛴다']] } });
    }
  }

  // ================================================================
  // 크레딧 (7-2·7-3) · 자동 투자 (7-5 + v1 잠재 넘는 구매)
  // ================================================================
  // 7-2: C = 60U + 40Q. 리그 × 실제 역할(야수·선발·구원)별 시즌 누적 → 누적액에서 이미 준 만큼 뺀 차액을 준다
  //   타자 U = 0.8 × 타석/기준 + 0.2 × 수비 기회/기준 (DH는 타석만). 수비 기회는 엔진이 세지 않아 수비 이닝으로 추정 [기본값]
  //   투수: 그 경기 선발이면 선발 분모, 아니면 구원 분모
  const DEF_RATE = { C: 7, '1B': 9, '2B': 4.6, SS: 4.4, '3B': 2.6, LF: 2, CF: 2.5, RF: 2 };   // 9이닝당 수비 기회 [기본값]
  function creditGame(st, lv, g, slot) {
    const me = st.me, bs = B.base[lv], cum = st.cum[lv] || (st.cum[lv] = {}), mulC = B.credMul * (lv === 'hs' ? B.hsCred : lv === 'col' ? B.colCred : 1) * (st.svc && st.svc.kind === 'sangmu' && st.date >= st.svc.from ? 0.9 : 1);
    const b = g.b, p = g.p, play0 = r2(cum.play || 0), perf0 = r2(cum.perf || 0);
    const role = (k, init) => cum[k] || (cum[k] = init);
    if (b && (b.PA || b.DC)) {
      const pos = slot || me.pos, dh = pos === 'DH' || isP(pos), dc = dh ? 0 : b.DC != null ? b.DC : r2((DEF_RATE[pos] || 3) * Math.min(1, b.PA / 4.2));   // 실제 수비 기회가 있으면 그것, 없으면 9이닝당 추정
      const c = role('bat', { pa: 0, dc: 0, pb: 0, dh: true });
      c.pa += b.PA; c.dc += dc; if (!dh) c.dh = false;
      c.pb += (b.H + b.BB + (b.HBP || 0)) + 0.5 * (b.D + 2 * b.T + 3 * b.HR) + 0.5 * (b.SB || 0) + 0.2 * dc;
    }
    if (p && (p.BF || p.outs)) {
      const c = role(p.GS ? 'sp' : lv === 'kbo' && st.clOn && bs[6] ? 'cl' : 'rp', { bf: 0, pp: 0 });   // [M8] 1군 마무리는 따로 (7-3 역할 중앙값 교정 — 이 엔진의 마무리는 세이브 상황에만 나와 등판이 필승조의 절반)
      c.bf += p.BF || (p.outs + p.H + p.BB); c.pp += Math.max(0, p.outs * 0.5 + p.K * 0.25 - p.ER * 0.6 - (p.BB + (p.HBP || 0)) * 0.2);
    }
    // 역할별 누적 산출액의 합
    let U60 = 0, Q40 = 0;
    if (cum.bat) { const c = cum.bat; U60 += 60 * (c.dh ? c.pa / bs[0] : 0.8 * c.pa / bs[0] + 0.2 * c.dc / bs[1]); Q40 += 40 * c.pb / bs[1]; }
    if (cum.sp) { U60 += 60 * cum.sp.bf / bs[2]; Q40 += 40 * cum.sp.pp / bs[3]; }
    if (cum.rp) { U60 += 60 * cum.rp.bf / bs[4]; Q40 += 40 * cum.rp.pp / bs[5]; }
    if (cum.cl) { U60 += 60 * cum.cl.bf / bs[6]; Q40 += 40 * cum.cl.pp / bs[7]; }
    cum.play = r2(U60 * mulC); cum.perf = r2(Q40 * mulC);
    const C = r2(cum.play + cum.perf), add = r2(C - (cum.paid || 0));
    st.lastCred = { play: r2(Math.max(0, cum.play - play0)), perf: r2(Math.max(0, cum.perf - perf0)) };
    if (add > 0) { cum.paid = C; st.credit = r2(st.credit + add); if (st.phase === 'pro' && st.lg) rvOf(st).cr += add; }   // 마이너스는 다음 지급에서 상계 (7-4)
  }
  // 자동 투자: +1당 OVR이 가장 많이 오르는 능력치부터 (잠재 아래 먼저)
  function autoInvest(st, all) {
    const me = st.me; if (!st.autoInv && !all) return 0;
    if (st.balInv) { balInvest(st, st.balInv); return 0; }   // 27-5 T-BAL-1·4 검증 전용 투자 방식
    let n = 0;
    for (let guard = 0; guard < 400; guard++) {
      let best = null;
      for (const k of mainK(me)) {
        const c = buyCost(me, k); if (c == null || c > st.credit) continue;
        const r = Object.assign({}, me.r); r[k] += 1;
        const gain = (S.ovrAt(r, simPos(me.pos)) - ovrI(me)) / c * (me.r[k] < me.pot[k] ? 1 : 0.5) * ((DIRS[me.dir] || []).indexOf(k) >= 0 ? 2.5 : 1);   // 성장 방향 추천 능력치 우선
        if (!best || gain > best.g) best = { k, c, g: gain };
      }
      if (!best) break;
      me.r[best.k] = r1(me.r[best.k] + 1); st.credit = r2(st.credit - best.c); st.spent = r2(st.spent + best.c); n++;
    }
    if (n) { markPeak(me); putMe(st); }
    return n;
  }
  // 전성기 기록: 내부 OVR이 가장 높았을 때의 능력치 (은퇴 카드에 쓴다)
  function markPeak(me) { const o = ovrI(me); if (!me.peakR || o > (me.peakI || 0)) { me.peakI = o; me.peakR = Object.assign({}, me.r); } me.peakOvr = Math.max(me.peakOvr || 0, ovrD(me)); }
  function buy(st, k) { const me = st.me, c = buyCost(me, k); if (c == null || c > st.credit) return false; me.r[k] = r1(me.r[k] + 1); if (me.ag && me.ag.lost && me.ag.lost[k] >= 1) { me.ag.lost[k] = r1(me.ag.lost[k] - 1); agRec(st, k); } st.credit = r2(st.credit - c); st.spent = r2(st.spent + c); markPeak(me); putMe(st); return true; }
  // ---------- 자금 (24장 v2 변경): 계약금·연봉으로 크레딧을 살 수 있다 [기본값] ----------
  const wonTxt = m => { m = Math.round(m || 0); const e = Math.floor(m / 10000), r = m % 10000; return e ? `${e}억${r ? ` ${r.toLocaleString()}만` : ''}원` : `${r.toLocaleString()}만원`; };
  // 184차 (사용자 요청): 연봉을 월급으로 — KBO처럼 2~11월 열 번, 매달 25일 [기본값 M9]. 계약금은 서명 때 한 번, 옵션은 시즌 끝 그대로
  const PAY = { m0: 2, m1: 11, d: 25 }, PAY_N = PAY.m1 - PAY.m0 + 1;
  const payNet = (g, fee) => { const f = Math.round(g * fee / 100); return { g, f, live: Math.round(g * LIVE_PCT) }; };
  // part: 시즌 중 전역처럼 남은 달 몫만 받는 경우 (아니면 남은 달에 전액을 나눈다)
  function payPlan(st, sal, fee, from, part) {
    const y = st.lg.year, L = []; for (let m = PAY.m0; m <= PAY.m1; m++) { const d = ymd(y, m, PAY.d); if (d > from) L.push(d); }
    const g = part ? Math.round(sal * L.length / PAY_N) : sal; if (!L.length && !part) L.push(addDays(from, 1));
    st.pay = L.length ? { y, sal: g, fee, d: L, n: 0 } : null;
  }
  const payOf = (P, i) => payNet(Math.round(P.sal * (i + 1) / P.d.length) - Math.round(P.sal * i / P.d.length), P.fee);
  function payRun(st, all) {
    const P = st.pay; if (!P) return;
    while (P.n < P.d.length) {
      const d = P.d[P.n]; if (!all && d > st.date) break;
      if (st.svc && d >= st.svc.from) { P.d.length = P.n; break; }   // 복무 중에는 멈춘다
      const x = payOf(P, P.n), net = x.g - x.f, mo = +d.slice(5, 7); P.n++;
      st.money = (st.money || 0) + net; st.earned = (st.earned || 0) + net; mLed(st, `${mo}월 월급 (수수료 제외)`, net); st.mled[0].d = d;
      const live = Math.min(st.money, x.live); st.money -= live; mLed(st, `${mo}월 생활비`, -live); st.mled[0].d = d;
      let due = 0; if (st.payDue) { due = Math.min(st.money, st.payDue); st.money -= due; st.payDue -= due; mLed(st, '겨울 훈련비 나눠 내기', -due); st.mled[0].d = d; }
      mail(st, { cat: '구단', from: `${tName(st, st.lg.my)} 운영팀`, title: `💰 ${mo}월 월급 ${wonTxt(net)}`, body: `세전 ${wonTxt(x.g)} − 에이전트 수수료 ${wonTxt(x.f)} = ${wonTxt(net)}\n생활비 −${wonTxt(live)}${due ? `\n겨울 훈련비 −${wonTxt(due)}${st.payDue ? ` (남은 ${wonTxt(st.payDue)})` : ''}` : ''}\n보유 자금 ${wonTxt(st.money)} · 올해 ${P.n}/${P.d.length}번째 지급` }, true);
    }
    if (P.n >= P.d.length) st.pay = null;
  }
  function payBack(st) {   // 시즌 중 전역: 남은 달 월급부터 다시
    const C = contractOf(st), y = st.lg.year; if (!C || (st.fa && !st.fa.done) || st.lg.cur.phase === 'off') return;
    const sal = salOf(st, y) || (C.yrs.length ? C.yrs[C.yrs.length - 1][1] : B.money.minSal); st.salary = sal; payPlan(st, sal, C.fee, st.date, true);
    if (st.pay) mail(st, { cat: '구단', from: `${tName(st, st.lg.my)} 운영팀`, title: '💰 월급 다시 시작', body: `전역해서 ${+st.pay.d[0].slice(5, 7)}월부터 월급이 다시 나온다 (연봉 ${wonTxt(sal)} 기준, 남은 ${st.pay.d.length}달 몫).` }, true);
  }
  const payNext = (st, to) => { const P = st.pay; if (!P || P.n >= P.d.length || P.d[P.n] >= to || (st.svc && P.d[P.n] >= st.svc.from)) return 0; const x = payOf(P, P.n); return x.g - x.f - x.live; };
  const payTxt = st => { const P = st.pay; if (!P || P.n >= P.d.length) return ''; const x = payOf(P, P.n); return `다음 월급 ${mdTxt(P.d[P.n])} · ${wonTxt(x.g - x.f)}`; };
  function paySalary(st, first) {
    payRun(st, true);
    const y = st.lg.year, C = contractOf(st), was = st.salary;
    if (st.fa && !st.fa.done) { st.salary = 0; st.mBuy = 0; return; }
    if (st.svc && st.date >= st.svc.from) { st.salary = 0; st.mBuy = 0; mail(st, { cat: '구단', from: `${tName(st, st.lg.my)} 운영팀`, title: `💰 ${y} 연봉 없음 (복무 중)`, body: '복무 기간에는 계약이 멈춘다. 전역 뒤 남은 계약이 이어진다.' }, true); return; }
    let sal = salOf(st, y); if (sal == null) { sal = was || B.money.minSal; C.yrs.push([y, sal]); }
    st.salary = sal; st.mBuy = 0; payPlan(st, sal, C.fee, st.date); const x1 = payOf(st.pay, 0);
    mail(st, { cat: '구단', from: `${tName(st, st.lg.my)} 운영팀`, title: `💰 ${y} 연봉 ${wonTxt(sal)}`, body: `${first ? '신인 연봉' : was ? `작년 ${wonTxt(was)} → 올해 ${wonTxt(sal)}` : `연봉 ${wonTxt(sal)}`} 계약이다.\n월급으로 ${PAY.m0}월부터 ${PAY.m1}월까지 매달 ${PAY.d}일에 ${wonTxt(x1.g - x1.f)}씩 들어온다 (에이전트 수수료 ${C.fee}% 제외, 생활비는 그때 ${LIVE_PCT * 100}%씩 나간다).\n보유 자금 ${wonTxt(st.money)}. 계약은 ${contractEnd(st)}시즌까지.` }, true);
  }
  const creditPrice = st => Math.round(B.money.price * (1 + B.money.step * (st.mBuy || 0)));
  function buyCredit(st, n) {
    let got = 0;
    for (let i = 0; i < n; i++) { const p = creditPrice(st); if ((st.mBuy || 0) >= B.money.cap || (st.money || 0) < p) break; st.money -= p; mLed(st, '크레딧 구매', -p); st.mBuy = (st.mBuy || 0) + 1; st.credit = r2(st.credit + 1); got++; }
    return got;
  }

  // ---------------- 성적 줄 ----------------
  function addStat(a, b) { for (const s of ['b', 'p']) for (const k in b[s]) a[s][k] = (a[s][k] || 0) + (b[s][k] || 0); }
  const avg3 = (h, ab) => ab ? (h / ab).toFixed(3).replace(/^0/, '') : '.000';
  const ipTxt = o => `${Math.floor(o / 3)}${o % 3 ? '.' + (o % 3) : ''}`;
  function statLine(s) {
    if (!s) return '';
    const b = s.b, p = s.p, out = [];
    if (b && b.PA) out.push(`${b.AB}타수 ${b.H}안타${b.HR ? ` ${b.HR}홈런` : ''}${b.RBI ? ` ${b.RBI}타점` : ''}${b.BB ? ` ${b.BB}볼넷` : ''}${b.G > 1 ? ` (타율 ${avg3(b.H, b.AB)})` : ''}`);
    if (p && p.outs) out.push(`${ipTxt(p.outs)}이닝 ${p.ER}자책 ${p.K}탈삼진${p.W ? ` ${p.W}승` : ''}${p.L ? ` ${p.L}패` : ''}${p.SV ? ` ${p.SV}세이브` : ''}${p.G > 1 ? ` (ERA ${(p.ER * 27 / p.outs).toFixed(2)})` : ''}`);
    return out.join(' · ');
  }
  function weekLine(st) {
    const lv = st.phase === 'hs' ? null : st.lvl, c = st.lg && st.lg.cur, now = lv === 'kbo' ? c && c.stats.ME : c && c.fut && c.fut.stats.ME;
    const prev = st.wkSnap && st.wkSnap[lv]; const d = now ? diffStat(prev ? JSON.stringify(prev) : null, now) : null;
    st.wkSnap = { kbo: c && c.stats.ME ? JSON.parse(JSON.stringify(c.stats.ME)) : null, fut: c && c.fut && c.fut.stats.ME ? JSON.parse(JSON.stringify(c.fut.stats.ME)) : null };
    return d ? `${lv === 'kbo' ? '1군' : '퓨처스'} ${statLine(d)}` : '이번 주 출전 없음';
  }

  // ================================================================
  // 진행 (3-2 인생모드 v1): 다음 메일까지 / 일주일 자동 진행
  // ================================================================
  // 180차 (사용자 결정): 답이 필요한 연락은 무엇이든(기한 있는 연락·인터뷰·답장 포함) 답하기 전까지 진행을 막는다. 저절로 정해지는 것은 없다
  const isNeed = m => !!(m && ((m.need && !m.done && (m.need.opts || []).length) || (m.rep && !m.repd && !m.old)));
  const needOpen = st => st.mail.some(isNeed);
  function stepDay(st, o) {
    PA_ST = st; if (st.drHold) drRelease(st);
    softTick(st); psyDay(st);
    const r = st.phase === "hs" ? hsDay(st, o) : st.phase === "pro" ? proDay(st, o) : 'stop';
    softTick(st);   // 날이 바뀌었으면 그날 아침 연락을 바로 연다
    return r;
  }
  // 주가 바뀌었으면 메일 정리 + 브리핑
  function weekTurn(st) {
    const wk = weekKey(st.date); if (wk === st.wk) return false;
    st.wk = wk;
    if (st.phase === 'hs' && !st.watch) relHS(st);
    if (st.phase === 'pro') { fxWeek(st); const mm = st.date.slice(0, 7); if (st.tagM !== mm) { st.tagM = mm; tagEval(st); } }
    autoInvest(st);
    const inSeason = st.phase === 'pro' ? st.lg.cur.phase === 'reg' || st.lg.cur.phase === 'post' : st.phase === 'hs';
    const monthEnd = inSeason && st.mon && st.date.slice(0, 7) !== st.mon.m && dayDiff(st.mon.m + '-28', st.date) < 40;   // 겨울을 건너뛴 묵은 달은 보내지 않는다
    flushWeek(st, inSeason ? rest => (monthEnd && monthly(st, rest)) || briefing(st, rest) : null);
    if (inSeason && (!st.mon || st.date.slice(0, 7) !== st.mon.m)) monStart(st);
    return true;
  }
  function briefing(st, rest) {
    const me = st.me, lines = [];
    lines.push(`■ 내 한 주: ${st.phase === 'hs' ? hsWeek(st) : weekLine(st)}`);
    lines.push(`■ OVR ${ovrD(me)} · 크레딧 ${Math.floor(st.credit)}`);
    if (st.phase === 'pro' && st.relLine) lines.push(st.relLine);
    if (st.phase === 'pro' && st.lg.cur.phase === 'reg' && st.lg.cur.day > 0) lines.push(`■ 순위\n${standTxt(st, 5)}${M.leagueStandings(st.lg).findIndex(s => s.id === st.lg.my) >= 5 ? '\n…\n' + standTxt(st).split('\n').find(l => l.indexOf('◀') >= 0) : ''}`);
    if (rest.length) lines.push(`■ 이번 주 소식\n${rest.slice(0, 8).map(x => '· ' + x.title).join('\n')}`);
    return { cat: '브리핑', from: '주간 리그 브리핑', title: `📰 주간 브리핑 · ${mdTxt(st.date)}`, body: lines.join('\n\n') };
  }
  function hsWeek(st) { mbWeek(st); const H = st.hs; const s = H.stat, prev = H.wkPrev || T.emptyStat(); const d = T.emptyStat(); for (const x of ['b', 'p']) for (const k in d[x]) d[x][k] = (s[x][k] || 0) - (prev[x][k] || 0); H.wkPrev = JSON.parse(JSON.stringify(s)); return d.b.G || d.p.G ? statLine(d) : '경기 없음'; }
  // mode: 'mail' = 새 메일이 올 때까지 · 'week' = 다음 주 월요일까지
  function advance(mode) {
    const st = load(); if (!st || needOpen(st) || st.phase === 'retired') return;
    st.newMail = 0;
    const startWk = st.wk;
    for (let guard = 0; guard < 400; guard++) {
      const r = stepDay(st);
      if (r === 'stop' || needOpen(st)) break;
      if (mode === 'mail' && st.newMail) break;
      if (mode === "week" && r === "week" && st.wk !== startWk) break;
    }
    save();
  }
  function answer(id, opt) {
    const st = load(), m = st && st.mail.find(x => x.id === +id); if (!m || !m.need || m.done) return;
    m.done = opt; m.read = true;
    const k = m.need.kind;
    if (k === 'draft') {
      if (opt === 'sign') { ageUp(st); newPro(st); }
      else retire(st, '고교 졸업 후 야구를 그만뒀다');
    } else if (k === 'sign') { signAnswer(st, m, opt);
    } else if (k === 'psy') { psyAnswer(st, m, opt);
    } else if (k === 'natl') { natAnswer(st, m, opt);
    } else if (k === 'drapp' || k === 'offer' || k === 'path') { drAnswer(st, m, opt);
    } else if (k === 'devOffer') { const O = st.devOffer; if (O && st.phase === 'hs') { if (opt === 'yes') { O.ok = 1; if (st.hs && st.hs.ended) hsGraduate(st); } else { st.devOffer = null; st.path = null; st.devFail = st.hw && st.hw.col ? 'col' : 'hs'; log(st, `${tName(st, O.team)} 육성선수 제안 거절`); drPathMail(st); } }
    } else if (k === 'prole') { roleSet(st, opt); st.devPref = opt === 'SP' ? 'sp' : 'rp'; mail(st, { cat: '감독', from: st.lg ? `${tName(st, st.lg.my)} 육성팀` : '야구부 감독', title: `보직 결정: ${POS_KO[opt]}`, body: `${POS_KO[opt]}로 준비한다. 다른 보직은 보직 훈련으로 숙련을 쌓으면 감독 면담에서 바꿀 수 있다.` });
    } else if (k === 'dev') { st.devPref = opt; mail(st, { cat: '감독', from: `${tName(st, st.lg.my)} 육성팀`, title: '희망 역할 접수', body: `캠프 배치에 반영한다: ${m.need.opts.find(x => x[0] === opt)[1]}.` });
    } else if (k === 'camp') { campFocus(st, opt);
    } else if (k === 'campMid') { const c = st.camp, t = trInit(st); if (c) c.midV = { more: 0.8, keep: 0.2, rest: -0.3 }[opt] || 0; if (opt === 'more') t.fat = clamp((t.fat || 0) + 12, 0, 100); if (opt === 'rest') t.fat = 0;
    } else if (k === 'fcamp') { const O = owOf(st), t = trInit(st); O.fcb = opt === 'rest' ? 0 : 0.5; if (opt === 'def' && !isP(st.me.pos)) profAdd(st, slotOf(st.me.pos), 5); if (opt === 'rest') t.fat = 0; log(st, `마무리캠프: ${(m.need.opts.find(x => x[0] === opt) || [])[1] || opt}`);
    } else if (k === 'asme') { if (opt === 'play') { fanAdd(st, 3, '올스타전 출전'); trInit(st).fat = clamp((trInit(st).fat || 0) + 8, 0, 100); log(st, `${st.lg.year} 올스타전 출전`); } else { fanAdd(st, -2, '올스타전 불참'); trInit(st).fat = Math.max(0, (trInit(st).fat || 0) - 25); log(st, `${st.lg.year} 올스타 선정, 몸 관리로 불참`); }
    } else if (k === 'fmRec') { if (opt !== 'no') { const e = fmPropose(st, opt); if (e) mail(st, { cat: '훈련', from: fmCoach(st), title: `${fmKind(st)} 상담`, body: e }, true); }
    } else if (k === 'campEnd') { const c = compare(st, slotOf(st.me.pos)); if (opt === 'sub' && (st.me.sub || [])[0]) request(st, 'pos', st.me.sub[0]); if (opt === 'why') mail(st, { cat: '감독', from: mgrTitle(st), title: '배치 이유', body: `${ivVs(c)}\n가장 큰 차이: ${whyLow(c) || '없음'}\n${FIX[whyLow(c)] || '지금처럼 하면 된다'}` }, true);
    } else if (k === 'inj' || k === 'surg') { injAnswer(st, k, opt);
    } else if (k === 'mil' || k === 'mil2') { milAnswer(st, k, opt);
    } else if (k === 'milBack') { if (st.svc) st.svc.pref = opt;
    } else if (/^(neg|neg2|reneg|fa)$/.test(k)) { negAnswer(st, m, opt);
    } else if (k === 'fa21' && st.fa) { const F = st.fa; if (opt === 're') { const T0 = F.teams[F.old]; T0.contact = true; if (T0.st === 'end' && !T0.offer) T0.st = 'scan'; T0.speed = F.day + 1; F.adj[F.old] = (F.adj[F.old] || 0) + 5; } else if (opt === 'short') { for (const t in F.adj) F.adj[t] += 3; for (const t of Object.keys(F.teams)) { F.teams[t].cap = 1; F.adj[t] = (F.adj[t] || 0) + 3; } }
    } else if (k === 'faWide' && st.fa) { if (opt === 'wide') for (const t of Object.keys(st.fa.teams)) { st.fa.adj[t] = (st.fa.adj[t] || 0) + 6; st.fa.teams[t].wide = true; }
    } else if (k === 'faFree' && st.fa) { st.fa.train = opt;
    } else if (k === 'copt') { ctEndAns(st, opt);
    } else if (k === 'faEnd') { if (opt === 'retire') retire(st, `${kAge(st.me.age)}세, 미계약 끝에 은퇴`); else { st.fa = null; faStart(st); }
    } else if (k === 'ow') { owAnswer(st, m, opt);
    } else if (k === 'fc') { fcAnswer(st, m, opt);
    } else if (k === 'bp') { bpAnswer(st, m, opt);
    } else if (k === 'fm') { fmAnswer(st, m, opt);
    } else if (k === 'fm2') { fmAnswer2(st, m, opt);
    } else if (k === 'ad') { bdAnswer(st, m, opt);
    } else if (k === "fav") { st.fav = opt === "any" ? null : opt; mail(st, { cat: "드래프트", from: "에이전트", title: st.fav ? `선호 구단: ${tName(st, st.fav)}` : "선호 구단 없음", body: st.fav ? `인터뷰가 나갔다. ${tName(st, st.fav)} 스카우트가 더 자주 보러 올 것이다 (지명 점수 +${DR.fav}).` : "어느 구단이든 감사하다고 답했다." });
    } else if (k === 'goal') { glAnswer(st, m, opt);
    } else if (k === 'lk') { lkAnswer(st, m, opt);
    } else if (k === 'prom2') { promAnswer(st, m, opt);
    } else if (k === 'prom') { if (opt !== 'keep') request(st, 'start'); log(st, `약속 보직 면담: ${m.need.opts.find(x => x[0] === opt)[1]}`);
    } else if (k === 'retire2') { if (opt === 'retire') retire(st, `${kAge(st.me.age)}세에 은퇴 선언`); else if (opt === 'talk') mail(st, { cat: '중요', from: '에이전트', title: '은퇴 상담', body: `통산 ${statLine(careerTot(st))}.\n아직 뛸 수 있는 자리는 ${isP(st.me.pos) ? '불펜' : '대타·지명타자'} 쪽이다. 결정은 네 몫이다.` }, true); else log(st, opt === 'stay' ? '은퇴 권유 거절 — 계약 기간 채우기' : '재도전 선언');
    } else if (k === 'mentor') { if (opt === 'yes') { const kid = M.lgPlayer(st.lg, m.kid); st.mentor = { id: m.kid, name: kid ? kid.name : '후배', y: st.lg.year }; log(st, `${st.mentor.name}의 멘토가 됐다`); }
    } else if (k === 'shift') { if (opt === '1B') request(st, 'pos', '1B'); else if (opt === 'role') request(st, 'role'); else if (opt === 'DH') { request(st, 'start'); log(st, '대타·지명타자 준비'); }

    } else if (k === 'staff') { staffAnswer(st, m, opt);
    } else if (k === 'retire') {
      if (opt === 'retire') retire(st, `${kAge(st.me.age)}세에 은퇴`);
      else { log(st, `${kAge(st.me.age)}세, 현역 연장`); }
    }
    save();
  }
  function retire(st, why) {
    if (st.phase === 'pro' && st.lg) { payRun(st, /^(off|done)$/.test(st.lg.cur.phase)); st.pay = null; }   // 시즌을 다 마쳤으면 남은 월급까지
    st.phase = 'retired'; log(st, why);
    const me = st.me, k = { H: 0, HR: 0, RBI: 0, W: 0, SV: 0, K: 0, G: 0 };
    for (const h of st.hist) if (h.k) { k.H += h.k.b.H; k.HR += h.k.b.HR; k.RBI += h.k.b.RBI; k.W += h.k.p.W; k.SV += h.k.p.SV; k.K += h.k.p.K; k.G += Math.max(h.k.b.G, h.k.p.G); }
    const aw = st.hist.flatMap(h => (h.aw || []).map(a => `${h.year} ${a}`));
    st.final = { why, age: me.age, k, aw, peak: me.peakOvr, team: st.lg ? tName(st, st.lg.my) : schName(st), tier: me.tier, agType: me.ag.type };
    const C = careerSum(st); st.final.C = { war: C.war, score: C.score, hof: C.hof, rn: C.rn, G: C.G, aw: C.aw, gold: C.gold, ops: C.ops, era: C.era, main: C.main, teams: C.teams, tot: C.tot }; st.final.line = careerLineL(st, C); st.final.titles = lifeTitles(st, C); st.final.earned = st.earned || 0; if (C.main) st.final.team = C.main;
    lcRetire(st);   // 35-8 도전과제 → 칭호
    opRetire(st, C);   // 구단주 약속
    mtRetire(st);   // 후계자
    if (C.hof) log(st, '명예의 전당 헌액'); if (C.rn) log(st, `${C.rn} 영구결번`);
    const L = doneList(); L.unshift({ name: me.name, pos: me.pos, age: me.age, peak: me.peakOvr, k, aw: aw.length, at: Date.now(), team: st.final.team, war: C.war, score: C.score, hof: C.hof, rn: C.rn, titles: st.final.titles, line: st.final.line, seed: st.seed, aws: aw.slice(0, 8) });
    if (!UI.noSave) G().store.set(KEY_DONE, L.slice(0, 50));
  }
  // 은퇴 카드 → 골글 보관함 (기존 커리어 카드와 같은 모양, '인생모드' 표시)
  function toVault(st) {
    const me = st.me, r = {}; for (const k of BAT.concat(PIT)) r[k] = r1(me.peakR ? me.peakR[k] : me.r[k]);
    const card = { id: 'life' + st.seed.toString(36), v: 1, life: true, lc: (st.final && st.final.lc) || [], name: me.name, num: me.num, avatar: me.avatar, color: G().TEAMCOLOR(st.lg ? st.lg.my : '') || '#3d4a5c', team: st.final.team, pos: me.pos === 'RP' ? 'RP' : me.pos, role: me.role, tw: false, bats: me.bats, throws: me.throws, closer: me.pos === 'RP', r, ovr: M.dispOvr(r, me.pos), aw: st.final.aw.filter(a => /MVP|골든글러브|왕$|신인왕|우승|투수상/.test(a)).slice(0, 8), career: st.final.C ? { war: st.final.C.war, score: st.final.C.score, hof: st.final.C.hof, seasons: st.hist.filter(h => h.k).length, retireAge: me.age, aw: st.final.aw.slice(0, 8) } : undefined, frame: st.final.C && st.final.C.hof ? 'gold' : undefined, retNum: st.final.C && st.final.C.rn ? me.num : undefined };
    const v = G().store.get('gg_vault') || { cards: [] };
    const res = M.vaultAdd(v, card);
    if (res.ok) { G().store.set('gg_vault', v); st.final.vault = true; save(); }
    return res;
  }


  // ================================================================
  // M1 나머지 — 구종(6-5·7-7·38-15) · 경기 계획(S21·8-4) · 복기(S22·8-5) · 자동 처리 · 월간/비시즌 메일 · 요약 팝업(4-3)
  // ================================================================
  const PITCH = { 포심: 'F', 투심: 'F', 싱커: 'F', 커터: 'F', 슬라이더: 'B', 스위퍼: 'B', 커브: 'B', 체인지업: 'B', 스플리터: 'B' };
  const PSTAGE = { LEARNING: '연습 중', BULLPEN: '불펜 점검', GAME_TEST: '실전 시험', READY: '실전 가능' };
  const B_PITCH = { own: 6, set: 5, sessions: 3, bpN: 20, bpPass: 10, test: 5, newGap: 4, buyMul: 0.5, over: 8 };   // [기본값] 단계 조건은 7-7
  //   구종 속성은 연결 능력치와의 차이로 저장한다 (능력치가 오르면 구종도 같이 오른다). 크레딧으로 사면 차이가 +1 [기본값]
  function pitchBase(me, name, gap) { const f = PITCH[name] === 'F'; return { velo: -gap - (f ? 0 : 8), control: -gap, movement: -gap }; }
  const pLink = (me, p, a) => a === 'velo' ? me.r.vel : a === 'control' ? me.r.ctl : PITCH[p.name] === 'F' ? me.r.stf : me.r.brk;
  const pVal = (me, p, a) => r1(clamp(pLink(me, p, a) + p.attrs[a], 20, 99));
  function initPitches(st) {
    const me = st.me; if (!isP(me.pos) || me.pitches) return;
    const R = rng(st, 'pitch0'), second = ['슬라이더', '커브', '체인지업'][Math.floor(R() * 3)];
    me.pitches = ['포심', second].map(n => ({ name: n, stage: 'READY', inSet: true, sessions: B_PITCH.sessions, bp: [], test: B_PITCH.test, attrs: pitchBase(me, n, 0), off: true, year: st.date.slice(0, 4) }));
    st.tr && (st.tr.pitchT = null);
  }
  const pSet = (me, use) => (me.pitches || []).filter(p => p.stage === 'READY' && p.inSet && (!use || use.indexOf(p.name) >= 0));
  // 경기 시작 때 구종으로 그 경기 투수 능력치를 소폭 보정한다 (저장 능력치는 그대로)
  function pitchMods(me, use, boost) {
    const m = { vel: 0, stf: 0, brk: 0, ctl: 0 }; if (!isP(me.pos) || !me.pitches) return m;
    let set = pSet(me, use); if (!set.length) set = pSet(me);
    if (!set.length) return m;
    const F = set.filter(p => PITCH[p.name] === 'F'), Bk = set.filter(p => PITCH[p.name] === 'B');
    const avg = (L, f) => L.reduce((a, p) => a + f(p), 0) / L.length, c3 = x => clamp(x, -3, 3);
    if (F.length) { m.vel = c3(avg(F, p => pVal(me, p, 'velo') - me.r.vel) * 0.2); m.stf = c3(avg(F, p => pVal(me, p, 'movement') - me.r.stf) * 0.2); }
    if (Bk.length) m.brk = c3(avg(Bk, p => pVal(me, p, 'movement') - me.r.brk) * 0.2);
    m.ctl = c3(avg(set, p => pVal(me, p, 'control') - me.r.ctl) * 0.1);
    m.brk += [0, -3, 0, 1, 2, 2.5][Math.min(5, set.length)]; if (!Bk.length) m.brk -= 2;
    if (boost && PITCH[boost]) for (const k of PITCH[boost] === 'F' ? ['vel', 'stf'] : ['brk']) m[k] *= 1.5;   // 8-2 '특정 구종 우선'
    for (const k in m) m[k] = r1(clamp(m[k], -4, 4));
    return m;
  }
  function pitchMail(st, p, title, body) { mail(st, { cat: '감독', from: `${st.phase === 'hs' ? schName(st) + ' 투수코치' : tName(st, st.lg.my) + ' 투수코치'}`, title, body }, true); }
  // 훈련 하루: 'pitch' = 구종 연습, 'bat'(불펜 투구) = 불펜 점검
  function pitchTrain(st, plan, d) {
    const me = st.me; if (!isP(me.pos) || !me.pitches) return;
    const L = me.pitches.filter(x => x.stage === 'LEARNING' || x.stage === 'BULLPEN');
    const p = L.find(x => x.name === st.tr.pitchT) || L[0]; if (!p) return;
    if (plan === 'pitch' && p.stage === 'LEARNING') {
      p.sessions++;
      if (p.sessions >= B_PITCH.sessions) { p.stage = 'BULLPEN'; pitchMail(st, p, `${p.name}: 불펜 점검 단계`, `결론: ${p.name} 연습 ${p.sessions}회를 채웠다. 이제 불펜에서 던져 본다.\n조건: 불펜 투구 날 20구 중 스트라이크 10개 이상.\n다음 확인: 다음 불펜 투구 날.`); }
    } else if ((plan === 'bat' || plan === 'pitch') && p.stage === 'BULLPEN') {
      const R = rng(st, 'bp|' + p.name + '|' + d), pr = clamp(0.32 + pVal(me, p, 'control') / 220, 0.3, 0.85);
      let s = 0; for (let i = 0; i < B_PITCH.bpN; i++) if (R() < pr) s++;
      p.bp = (p.bp || []).concat([s]).slice(-5);
      if (s >= B_PITCH.bpPass) { p.stage = 'GAME_TEST'; p.test = 0; pitchMail(st, p, `${p.name}: 불펜 통과 (${s}/20)`, `결론: 불펜 점검 통과. 스트라이크 ${s}개.\n다음 단계: 실전에서 이 공을 5구 이상 던져 본다. 등판하면 자동으로 섞는다.\n다음 확인: 다음 등판 뒤.`); }
      else st.tr.fat = clamp(st.tr.fat + 3, 0, 100);   // 미달: 재시도, 피로 반영
    }
  }
  // 등판 뒤: 실전 시험 구종에 투구 수를 쌓는다 (타자 1명당 약 0.5구 [기본값])
  function pitchAfterGame(st, my) {
    const me = st.me; if (!isP(me.pos) || !me.pitches || !my || !my.p || !(my.p.BF || my.p.outs)) return;
    const p = me.pitches.find(x => x.stage === 'GAME_TEST'); if (!p) return;
    p.test = (p.test || 0) + Math.max(1, Math.round((my.p.BF || my.p.outs) * 0.5));
    if (p.test >= B_PITCH.test) { p.stage = 'READY'; p.inSet = false; pitchMail(st, p, `${p.name}: 실전 가능`, `결론: ${p.name}을(를) 실전에서 쓸 수 있다.\n할 일: 훈련실 → 내 구종에서 실전 구성에 넣자 (최대 ${B_PITCH.set}개). 넣지 않으면 경기에서 쓰지 않는다.\n성능은 크레딧으로 키운다.`); log(st, `구종 습득: ${p.name}`); }
  }
  function pitchLearn(st, name) {
    const me = st.me; if (!PITCH[name] || me.pitches.some(p => p.name === name) || me.pitches.length >= B_PITCH.own) return false;
    me.pitches.push({ name, stage: 'LEARNING', inSet: false, sessions: 0, bp: [], test: 0, attrs: pitchBase(me, name, B_PITCH.newGap), off: true, year: st.date.slice(0, 4) });
    st.tr.pitchT = name; log(st, `새 구종 연습 시작: ${name}`); return true;
  }
  const pAttrCost = (me, p, a) => p.attrs[a] >= B_PITCH.over || pVal(me, p, a) >= 99 ? null : r2(stepCost(pVal(me, p, a)) * B_PITCH.buyMul);
  function pitchBuy(st, name, a) {
    const me = st.me, p = me.pitches.find(x => x.name === name); if (!p) return false;
    const c = pAttrCost(me, p, a); if (c == null || c > st.credit) return false;
    p.attrs[a] = r1(p.attrs[a] + 1); st.credit = r2(st.credit - c); st.spent = r2(st.spent + c); putMe(st); return true;
  }

  // ---------- 경기 계획 (S21 · 8-4): 시즌 기본값 → 이 경기 계획. 이번 타석 선택이 가장 우선 ----------
  function planOf(st, date) {
    const P = st.plan || (st.plan = { bat: '', pit: '', run: 'coach', game: null });
    const g = P.game && P.game.date === (date || (st.pend && st.pend.date) || st.date) ? P.game : null;
    return { look: g && g.look != null ? g.look : P.look || '', bat: g && g.bat != null ? g.bat : P.bat, pit: g && g.pit != null ? g.pit : P.pit, run: g && g.run ? g.run : P.run, use: g && g.use ? g.use : null, cnt: g && g.cnt != null ? g.cnt : P.cnt || '', game: !!g };
  }
  const planUsed = pl => !!(pl.bat || pl.pit || pl.use);
  // ---------- 31-1 감독 사인과 선수 자율 판단 [추가방안3] ----------
  // 사인이 나오는 조건과 빈도는 기획서에 없다 [기본값 M9]: 1군 경기 · 7회 이후 1점 차 이내 · 무사 · 1루나 2루 주자(3루는 빔) → 희생번트 사인.
  //   확률 = 0.35 + 0.3 × 감독 '공격↔수비' 성향(수비 쪽 +), 0.1~0.65. 중심타자 ×0.5 · 프랜차이즈 ×0.6. 같은 시드·같은 타석이면 늘 같은 사인
  // 자율권(31-1 확정 산식): 입지(신인 10 · 주전 25 · 중심타자 35 · 프랜차이즈 45 중 최고) + 감독 신뢰 × 0.5 + 상대 분석 근거 10 − 보수적 감독 10, 60 이상 승인
  //   [기본값 M9] 신인 = 1군 시즌 2개 미만 · 주전 = 그 이상 · 중심타자 = 오늘 3~5번 · 프랜차이즈 = 같은 구단 1군 8시즌. 분석 근거 = 오늘 경기 계획 저장. 보수적 감독 = 수비 성향 0.5 이상
  const SIGN = { inn: 7, diff: 1, p0: 0.35, pOff: 0.3, pMin: 0.1, pMax: 0.65, core: 0.5, fr: 0.6, cons: 0.5, appr: 60, trust0: 50, frYrs: 8, rookie: 2, keep: 300 };
  const mgrCur = st => st.phase === 'pro' && st.lg && st.mg ? mgM(st, st.lg.my) : null;
  // 30-1 감독 신뢰: 감독 ID + 내 선수로 저장 (감독이 바뀌었다 돌아오면 그대로). 0~100, 50에서 시작. 같은 원인은 하루 한 번
  function trustOf(st) { const m = mgrCur(st); if (!m) return null; const T0 = st.mtr || (st.mtr = {}); return T0[m.id] || (T0[m.id] = { v: SIGN.trust0, name: m.name, day: {} }); }
  function trustAdd(st, cause, d) { const t = trustOf(st); if (!t || t.day[cause] === st.date) return 0; t.day[cause] = st.date; const v0 = t.v; t.v = clamp(t.v + d, 0, 100); return t.v - v0; }
  const trustTxt = v => v < 20 ? '매우 낮음' : v < 40 ? '낮음' : v < 60 ? '보통' : v < 80 ? '높음' : '매우 높음';   // 29-4 단계 [기본값 — 경계는 미정]
  function standOf(st, v) {
    const tn = tName(st, st.lg.my), yrs = (st.hist || []).filter(h => h.lv === '1군').length, here = (st.hist || []).filter(h => h.lv === '1군' && h.team === tn).length;
    const spot = v ? v.idx[v.mine] % 9 : -1;
    const c = [[10, '신인', yrs < SIGN.rookie], [25, '주전', yrs >= SIGN.rookie], [35, '중심타자', spot >= 2 && spot <= 4], [45, '프랜차이즈', here >= SIGN.frYrs]].filter(x => x[2]);
    const b = c.reduce((a, x) => x[0] > a[0] ? x : a, [10, '신인']);
    return { pts: b[0], label: b[1] };
  }
  // 작전 사인 종류 (사용자 요청 2026-12-18): 엔진에 있는 작전만. 나오는 조건·확률은 기획서에 없다 [기본값 M9]
  //   히트앤런: 5회 이후 2점 차 이내, 1루 주자만, 2아웃 전 · 확률 0.25 − 0.15 × 수비 성향
  //   기다려: 4회 이후 3점 차 이내, 상대 투수가 오늘 볼넷 3개 이상 또는 투구 수 95개 이상 · 확률 0.2 (빌드 141에서 0.4 → 0.2, 사용자 요청)
  //   도루(내가 주자): 6회 이후 2점 차 이내, 2아웃 전, 다음 루 빔, 내 주력 55 이상 · 확률 0.15 + (주력−55)×0.01 − 0.1 × 수비 성향 (0.05에서 0.45 사이)
  //   고의사구(내가 투수): 7회 이후 2점 차 이내, 1루 비고 득점권 주자, 2아웃 전 아니어도 됨, 타자 OVR 70 이상 · 확률 0.45
  //   신인·주전·중심타자·프랜차이즈 보정은 번트와 같다 (타석 사인만)
  const SGK = {
    bunt: { tac: 'bunt', n: '희생번트', go: '번트 수행', alt: '강공' },
    hitrun: { tac: 'hitrun', n: '히트앤런', go: '히트앤런 수행', alt: '강공' },
    wait: { tac: 'wait', n: '기다려 (웨이팅)', go: '기다린다 (선구 위주)', alt: '강공' },
    steal: { tac: 'steal', n: '도루', go: '도루 시도', alt: '안 뛰기' },
    ibb: { tac: 'ibb', n: '고의사구', go: '고의사구', alt: '정면 승부' },
  };
  const SG2 = { hr0: 0.25, hrOff: 0.15, hrInn: 5, hrDiff: 2, wInn: 4, wDiff: 3, wBB: 3, wNP: 95, wP: 0.2, sInn: 6, sDiff: 2, sSpd: 55, s0: 0.15, sK: 0.01, sOff: 0.1, sMin: 0.05, sMax: 0.45, iInn: 7, iDiff: 2, iOvr: 70, iP: 0.45 };
  function signOf(st, v, n) {
    if (!n || st.phase !== 'pro' || st.lvl !== 'kbo' || !st.lg) return null;
    const my = v.mine, b = v.base, diff = Math.abs(v.score[my] - v.score[1 - my]), m = mgrCur(st); if (!m) return null;
    const off = (m.tend && m.tend.off) || 0, sc = `${v.inn}회 ${diff ? diff + '점 차' : '동점'}`, R = k => rng(st, k + '|' + st.date + '|' + n.key)();
    if (n.kind === 'bat') {
      const sd = standOf(st, v), sdM = sd.pts >= 45 ? SIGN.fr : sd.pts >= 35 ? SIGN.core : 1;
      if (v.inn >= SIGN.inn && diff <= SIGN.diff && v.outs === 0 && (b[0] || b[1]) && !b[2]) {
        const p = clamp(SIGN.p0 + SIGN.pOff * off, SIGN.pMin, SIGN.pMax) * sdM;
        if (R('sign') < p) return { k: 'bunt', mgr: m.name, why: `${sc} 무사 ${b[1] ? (b[0] ? '1·2루' : '2루') : '1루'} — 주자를 한 베이스 보내자` };
      }
      if (v.inn >= SG2.hrInn && diff <= SG2.hrDiff && v.outs < 2 && b[0] && !b[1] && !b[2] && R('sgHR') < clamp(SG2.hr0 - SG2.hrOff * off, 0.05, 0.5) * sdM)
        return { k: 'hitrun', mgr: m.name, why: `${sc} ${v.outs}사 1루 — 주자가 먼저 뛴다. 무조건 맞혀서 굴려라` };
      const pc = v.cur && v.cur[1 - my], pl = pc && pc.line;
      if (pl && v.inn >= SG2.wInn && diff <= SG2.wDiff && ((pl.BB || 0) >= SG2.wBB || (pl.NP || 0) >= SG2.wNP) && R('sgW') < SG2.wP)
        return { k: 'wait', mgr: m.name, why: `상대 ${pc.p.name} ${(pl.BB || 0) >= SG2.wBB ? `볼넷 ${pl.BB}개 — 제구가 흔들린다` : `투구 수 ${pl.NP}개 — 지쳤다`}. 공 몇 개 보고 가자` };
      return null;
    }
    if (n.kind === 'run') {
      const spd = S.disp(st.me.r.spd || 45);
      if (v.inn < SG2.sInn || diff > SG2.sDiff || v.outs >= 2 || spd < SG2.sSpd) return null;
      if (R('sgS') >= clamp(SG2.s0 + (spd - SG2.sSpd) * SG2.sK - SG2.sOff * off, SG2.sMin, SG2.sMax)) return null;
      return { k: 'steal', mgr: m.name, why: `${sc} ${v.outs}사 — 다음 투구에 ${n.base + 2}루로 뛰어라` };
    }
    if (n.kind === 'pit') {
      const bp = v.batter() && v.batter().p, ov = bp && bp.r ? M.dispOvr(bp.r, bp.pos) : 0;
      if (v.inn < SG2.iInn || diff > SG2.iDiff || b[0] || !(b[1] || b[2]) || ov < SG2.iOvr) return null;
      if (R('sgI') >= SG2.iP) return null;
      return { k: 'ibb', mgr: m.name, why: `${sc} 1루가 비었다. ${bp.name}(OVR ${ov})은 거르고 다음 타자와 승부하자` };
    }
    return null;
  }
  function signReq(st, v, date) {
    const m = mgrCur(st), sd = standOf(st, v), t = trustOf(st), pl = planOf(st, date);
    const parts = [[`입지: ${sd.label}`, sd.pts], [`감독 신뢰 ${trustTxt(t.v)} × 0.5`, Math.round(t.v * 0.5)]];
    if (pl.game) parts.push(['상대 분석 근거 (오늘 경기 계획)', 10]);
    if (m && m.tend && (m.tend.off || 0) >= SIGN.cons) parts.push(['보수적 감독', -10]);
    const score = parts.reduce((a, x) => a + x[1], 0);
    return { ok: score >= SIGN.appr, score, parts };
  }
  // 경기 뒤: 공식 기록과 이행 여부를 따로 저장하고(36-2 작전), 결과마다 다른 후속 연락을 다음 날 아침으로 예약한다
  const sgRes = txt => /병살/.test(txt) ? 'dp' : /홈런/.test(txt) ? 'hr' : /안타|루타/.test(txt) ? 'hit' : /희생번트 성공/.test(txt) ? 'bOk' : /번트 실패/.test(txt) ? 'bFail' : /볼넷|고의사구|사구|실책/.test(txt) ? 'on' : 'out';
  const SG_RES = { dp: '병살', hr: '홈런', hit: '안타', bOk: '희생번트 성공', bFail: '번트 실패', on: '출루', out: '범타', sbOk: '도루 성공', sbFail: '도루 실패', stay: '뛰지 않음' };
  function signAfter(st, v, picks) {
    for (const pk of (picks || []).concat((picks && picks.sg) || [])) {
      if (!pk.sign || pk.sign.done) continue; pk.sign.done = 1;
      const S = pk.sign, k = S.k || 'bunt', e = k === 'steal' ? v.log.slice(pk.n0).find(x => x.kind === 'sb' || x.kind === 'cs' || x.pa) : k === 'ibb' ? v.log.slice(pk.n0).find(x => x.pa && x.pa.p === 'ME') : v.log.slice(pk.n0).find(x => x.pa && x.pa.b === 'ME'); if (!e) continue;
      const res = k === 'steal' ? (e.kind === 'sb' ? 'sbOk' : e.kind === 'cs' ? 'sbFail' : 'stay') : sgRes(e.txt), mgr = mgrCur(st), mn = mgr ? mgr.name : '감독';
      const o = { id: (st.ordSeq = (st.ordSeq || 0) + 1), date: st.date, inn: S.inn, mgr: mgr ? mgr.id : null, k: S.k, req: S.req || null, act: S.act, tac: S.tac || '', res, txt: e.txt, dt: 0 };
      if (S.act === 'follow') o.dt = trustAdd(st, 'sign+', 1);
      else if (S.act === 'ignore') o.dt = trustAdd(st, 'sign-', -4);
      const L0 = st.ords || (st.ords = []); L0.push(o); if (L0.length > SIGN.keep) L0.shift();
      const day = mdTxt(st.date), when = `어제 ${S.inn}회`, base = { cat: '감독', from: `${tName(st, st.lg.my)} 감독 ${mn}`, oid: o.id };
      let m = null;
      const sgN = SGK[k].n, what = k === 'steal' ? '그 장면' : k === 'ibb' ? '그 타자' : '그 타석';
      if (k !== 'bunt') {
        if (S.act === 'follow' && k === 'steal' && res === 'sbFail') m = { title: '어제 도루, 내 사인이었다', body: `${when} 도루 사인이었다. 아웃은 내 판단 탓이니 신경 쓰지 마라. 스타트는 좋았다.\n\n· ${what}: ${e.txt}` };
        else if (S.act === 'appr') m = { title: '어제 요청, 들어 줬다', body: `${when} ${sgN} 사인 대신 ${SGK[k].alt}을 하겠다고 했지. 승인한 건 나니까 지시 위반은 아니다.${res === 'dp' || res === 'out' ? ' 결과는 아쉬웠다. 뭘 봤는지 다음에 들려 다오.' : ' 근거가 있으면 다음에도 먼저 말해라.'}\n\n· ${what}: ${e.txt}` };
        else if (S.act === 'ignore') m = { title: `어제 ${sgN} 사인, 왜 그랬는지 묻고 싶다`, body: `${when} ${sgN} 사인이었는데 너는 다르게 했다.${res === 'hr' || res === 'hit' ? ` ${SG_RES[res]}는 기록에 그대로 남는다. 그래도 사인은 사인이다.` : res === 'dp' ? ' 결과는 병살이었다.' : ''}\n이유를 듣고 싶다.\n\n· ${what}: ${e.txt}`, need: { kind: 'sign', oid: o.id, soft: true, exp: '기한이 지나면 답 없이 기록만 남는다', opts: [['read', '상대 수비·투수를 보고 판단했다고 답한다'], ['miss', '사인을 잘못 봤다고 답한다'], ['sorry', '다음엔 사인대로 하겠다고 답한다']] } };
      }
      else if (S.act === 'follow' && res === 'bFail') m = { title: '번트 복기하자', body: `${when} 번트 사인, 따라 줘서 고맙다. 결과는 실패였지만 지시를 어긴 건 아니야.\n오늘 훈련 전에 번트 각도만 같이 보자.\n\n· 그 타석: ${e.txt}`, need: { kind: 'sign', oid: o.id, soft: true, exp: '기한이 지나면 복기 없이 넘어간다', opts: [['drill', '번트 훈련 복기에 참여한다'], ['pass', '이번엔 넘어간다']] } };
      else if (S.act === 'appr' && (res === 'dp' || res === 'out')) m = { title: '어제 강공, 뭘 봤는지 듣고 싶다', body: `${when}에 네가 강공으로 바꾸고 싶다고 했지. 승인한 건 나니까 지시 위반은 아니다.\n그때 뭘 봤는지 듣고 싶다. 오늘도 같은 투수가 나올 수 있으니까 타격 코치랑 같이 얘기하자.\n\n· 그 타석: ${e.txt}`, need: { kind: 'sign', oid: o.id, soft: true, exp: '기한이 지나면 답 없이 기록만 남는다', opts: [['plan', '상대 투수의 초구 직구를 노렸다고 답한다'], ['feel', '타격감이 좋았다고 답한다'], ['sorry', '다음엔 사인대로 하겠다고 답한다']] } };
      else if (S.act === 'appr') m = { title: '어제 요청, 좋은 판단이었다', body: `${when} 강공 요청을 받아 준 보람이 있었다. 근거가 있으면 다음에도 먼저 말해라.\n\n· 그 타석: ${e.txt}` };
      else if (S.act === 'ignore' && res === 'dp' && S.tac === 'power') m = { title: `어제 ${S.inn}회 이야기 — 감독실로 와라`, body: `${when} 번트 사인이었다. 너는 장타를 노렸고 병살이 됐다.\n경기 복기와 사인 이야기, 한 번에 하자.\n\n· 그 타석: ${e.txt}`, need: { kind: 'sign', oid: o.id, soft: true, exp: '기한이 지나면 면담 없이 기록만 남는다', opts: [['meet', '감독실에서 복기하고 면담한다'], ['sorry', '사과하고 넘어간다']] } };
      else if (S.act === 'ignore') m = { title: '어제 사인, 왜 그랬는지 묻고 싶다', body: `${when} 번트 사인이었는데 너는 강공을 했다.${res === 'hr' || res === 'hit' ? ` ${SG_RES[res]}는 기록에 그대로 남는다. 그래도 사인은 사인이다.` : res === 'dp' ? ' 결과는 병살이었다.' : ''}\n이유를 듣고 싶다.\n\n· 그 타석: ${e.txt}`, need: { kind: 'sign', oid: o.id, soft: true, exp: '기한이 지나면 답 없이 기록만 남는다', opts: [['read', '상대 수비 위치를 보고 판단했다고 답한다'], ['miss', '사인을 놓쳤다고 답한다'], ['sorry', '제 잘못이라고, 다음엔 따르겠다고 답한다']] } };
      if (m) { const at = addDays(st.date, 1); if (m.need) m.due = at; else m.score = 110;   // 답이 필요 없는 칭찬은 주간 소식 후보로 (내 사건 점수 100 + 10)
        (st.mq || (st.mq = [])).push({ at, m: Object.assign(base, m) }); }
    }
  }
  // 답장은 같은 메일에 이어 붙인다 (29-3 같은 사건은 대화 하나)
  const SG_REP = {
    drill: '좋다. 30개만 같이 보고 끝내자.', pass: '알았다. 다음 사인 때 보자.',
    plan: '근거는 알겠다. 다음엔 분석관 자료를 들고 와서 요청해라.', feel: '감으로는 승인 못 한다. 다음엔 근거를 말해라.', sorry: '알았다. 이 얘기는 여기까지.',
    read: '수비 위치는 나도 봤다. 그래도 바꾸고 싶으면 먼저 요청해라.', miss: '사인 확인은 타석 들어가기 전에 한 번 더 해라.', meet: '그래, 들어와라. 영상부터 같이 보자.'
  };
  function signAnswer(st, m, opt) {
    const o = (st.ords || []).find(x => x.id === m.need.oid); if (o) o.ans = opt;
    m.body += `\n\n— ${mdTxt(st.date)} 답장 —\n${SG_REP[opt] || ''}`;
  }
  // 하루 시작: 예약된 연락을 열고, 기한 지난 '답할 수 있는' 연락을 닫는다 (진행을 막지 않는 답변 · 29-2)
  function softTick(st) {
    // 180차: 화면에서는 답할 때까지 날이 넘어가지 않으므로 아래 '기한 지남'은 검산용 자동 진행에서만 일어난다
    if (st.mq && st.mq.length) { const now = st.mq.filter(x => x.at <= st.date); st.mq = st.mq.filter(x => x.at > st.date); for (const x of now) mail(st, x.m); }
    for (const m of st.mail) if (m.need && m.need.soft && !m.done && m.due && m.due < st.date) { m.done = 'expired'; m.body += `\n\n— 기한 지남 —\n${m.need.exp || ''}`; if (m.need.kind === 'sign') { const o = (st.ords || []).find(x => x.id === m.need.oid); if (o) o.ans = 'expired'; } }
  }
  // 감독실에 보이는 평가 (29-4: 수치 대신 단계와 근거)
  function signPanel(st) {
    const t = st.phase === 'pro' && st.lvl === 'kbo' ? trustOf(st) : null; if (!t) return '';
    const m = mgrCur(st), y = st.date.slice(0, 4), L0 = (st.ords || []).filter(o => o.mgr === m.id && o.date.slice(0, 4) === y), n = a => L0.filter(o => o.act === a).length;
    const why = L0.length ? `올해 사인 ${L0.length}번: 이행 ${n('follow')} · 요청 승인 ${n('appr')} · 무단 변경 ${n('ignore')}` : '올해는 아직 작전 사인을 받은 적이 없다';
    return `<div class="small" style="margin-top:6px">감독 평가 — <b>${trustTxt(t.v)}</b>. ${esc(why)}.</div>`;
  }
  // 경기 화면: 사인이 걸린 내 타석 (31-1 버튼 4개)
  function signCtrl(st, L, pp, bp) {
    const a = L.ask, s = a.sign, rq = a.req, K = SGK[s.k] || SGK.bunt;
    const who = a.kind === 'run' ? `${a.base + 1}루 주자 <b>${esc(st.me.name)}</b>` : a.kind === 'pit' ? `등판 중 <b>${esc(st.me.name)}</b> / 타자 <b>${esc(bp ? bp.name : '')}</b>` : `내 타석 <b>${esc(st.me.name)}</b> / 상대 <b>${esc(pp ? pp.name : '')}</b>`;
    const head = `<div class="small">${who}</div><div class="l-sign">🤚 감독 사인: <b>${esc(K.n)}</b><div class="tiny muted">${esc(s.why)}</div></div>`;
    if (s.k !== 'bunt') {
      const parts2 = rq ? `<div class="tiny muted">${rq.parts.map(([t, n]) => `${esc(t)} ${n > 0 ? '↑' : n < 0 ? '↓' : ''}`).join(' · ')} → <b>${rq.ok ? '승인' : '거절'}</b></div>` : '';
      const free = a.kind === 'bat' ? `${BAT_ACT.filter(([k]) => k !== K.tac).map(([k, t, c]) => `<button class="btn ${c === 'red' ? 'go' : c === 'navy' ? 'l-navy' : ''}" data-act="l-pick" data-v="${k}">${t}</button>`).join('')}<button class="btn" data-act="l-pick" data-v="">평소대로</button>` : a.kind === 'run' ? `<button class="btn" data-act="l-pick" data-v="">안 뛴다</button>` : `<button class="btn" data-act="l-pick" data-v="">정면 승부</button>`;
      const body2 = rq && rq.ok
        ? `<div class="l-q-big">${esc(K.alt)} 요청 승인</div>${parts2}<div class="l-acts">${free}<button class="btn" data-act="l-pick" data-v="${K.tac}">그래도 ${esc(K.go)}</button></div><div class="tiny muted">승인받은 변경은 결과와 상관없이 지시 위반이 아니다.</div>`
        : `<div class="l-q-big">${rq ? '요청 거절 — 원래 지시 유지' : '사인대로 할까?'}</div>${parts2}<div class="l-acts"><button class="btn go" data-act="l-pick" data-v="${K.tac}">${esc(K.go)}</button>${rq ? '' : `<button class="btn" data-act="l-sreq">${esc(K.alt)} 요청</button>`}${a.kind === 'bat' ? `<button class="btn" data-act="l-pick" data-v="">무시 후 강공</button><button class="btn" data-act="l-pick" data-v="power">무시 후 장타</button>` : a.kind === 'run' ? '<button class="btn" data-act="l-pick" data-v="">무시 (안 뛴다)</button>' : '<button class="btn" data-act="l-pick" data-v="">무시 후 승부</button>'}</div><div class="tiny muted">사인을 무시하면 감독 신뢰가 떨어진다 (−4). 따르면 +1.</div>`;
      return `<div class="l-ask">${head}${body2}<button class="l-link" data-act="l-pick" data-v="__plan">넘기기 (사인대로) ›</button></div>`;
    }
    const parts = rq ? `<div class="tiny muted">${rq.parts.map(([t, n]) => `${esc(t)} ${n > 0 ? '↑' : n < 0 ? '↓' : ''}`).join(' · ')} → <b>${rq.ok ? '승인될 것 같다' : '어려워 보인다'}</b></div>` : '';
    const body = rq && rq.ok
      ? `<div class="l-q-big">강공 요청 승인</div>${parts}<div class="l-acts">${BAT_ACT.map(([k, t, c]) => `<button class="btn ${c === 'red' ? 'go' : c === 'navy' ? 'l-navy' : ''}" data-act="l-pick" data-v="${k}">${t}</button>`).join('')}<button class="btn" data-act="l-pick" data-v="">평소대로</button><button class="btn" data-act="l-pick" data-v="bunt">그래도 번트</button></div><div class="tiny muted">승인받은 강공은 결과와 상관없이 지시 위반이 아니다.</div>`
      : `<div class="l-q-big">${rq ? '요청 거절 — 원래 지시 유지' : '사인대로 할까?'}</div>${parts}<div class="l-acts"><button class="btn go" data-act="l-pick" data-v="bunt">번트 수행</button>${rq ? '' : '<button class="btn" data-act="l-sreq">강공 요청</button>'}<button class="btn" data-act="l-pick" data-v="">무시 후 강공</button><button class="btn" data-act="l-pick" data-v="power">무시 후 장타</button></div><div class="tiny muted">사인을 무시하면 안타·홈런은 기록에 남지만 지시 불이행으로도 남는다 (감독 신뢰가 떨어진다). 요청은 타석당 한 번.</div>`;
    return `<div class="l-ask">${head}${body}<button class="l-link" data-act="l-pick" data-v="__plan">이번 타석 넘기기 (사인대로) ›</button></div>`;
  }
  // ---------- 31-4 오늘의 계획 · '이번 상대' 범위 · 맞대결 기록 [추가방안3] ----------
  // 계획 버튼 7개를 기존 엔진 작전으로 [기본값 M9]: 초구 직구 = first · 변화구 기다리기 = oppo(밀어치기) · 투구 수 늘리기 = wait · 특정 코스 = pull(몸쪽 당겨치기) · 출루 = contact · 장타 = power · 자동 판단 = 작전 없음
  const BAT_PLAN = [['', '자동 판단'], ['first', '초구 직구'], ['oppo', '변화구 기다리기'], ['wait', '투구 수 늘리기'], ['pull', '특정 코스 (몸쪽)'], ['contact', '출루 중심'], ['power', '장타 중심']];
  const BAT_KO = Object.assign({}, Object.fromEntries(BAT_PLAN), { bunt: '번트', steal: '도루 시도', hitrun: '히트앤런' });
  // '이번 상대': 오늘 처음 만나는 상대 투수에게만 적용. 투수가 바뀌면 해제하고 이 경기·시즌 계획으로 돌아간다
  function oppPlan(st, date, n, inn) {
    const P = st.plan, g = P && P.game && P.game.date === date ? P.game : null, o = g && g.opp;
    if (!o || o.off || !n || n.kind !== 'bat' || o.bat == null || !n.oppId) return null;
    if (o.pid == null) { o.pid = n.oppId; o.pname = n.opp; }
    if (o.pid === n.oppId) return o;
    o.off = { inn, from: o.pname, to: n.opp }; return null;
  }
  const muTag = t => /병살/.test(t) ? '병살' : /홈런/.test(t) ? '홈런' : /3루타/.test(t) ? '3루타' : /2루타/.test(t) ? '2루타' : /안타/.test(t) ? '안타' : /고의사구|볼넷/.test(t) ? '볼넷' : /삼진/.test(t) ? '삼진' : /희생/.test(t) ? '희생' : /번트 실패/.test(t) ? '번트 실패' : /땅볼/.test(t) ? '땅볼' : /뜬공/.test(t) ? '뜬공' : /실책/.test(t) ? '실책' : '범타';
  function muAdd(st, x) {
    if (!x.oppId || !x.res || (x.kind !== 'bat' && x.kind !== 'pit')) return;
    const M0 = st.mu || (st.mu = {}), k = x.kind[0] + ':' + x.oppId, r = M0[k] || (M0[k] = { n: x.opp, PA: 0, AB: 0, H: 0, HR: 0, BB: 0, K: 0, last: [] }), t = muTag(x.res);
    r.PA++; if (!/볼넷|희생/.test(t)) r.AB++; if (/안타|루타|홈런/.test(t)) r.H++; if (t === '홈런') r.HR++; if (t === '볼넷') r.BB++; if (t === '삼진') r.K++;
    r.last.unshift(t); if (r.last.length > 4) r.last.length = 4;
  }
  const muTxt = r => `${r.n} ${r.AB}타수 ${r.H}안타${r.HR ? ` ${r.HR}홈런` : ''}${r.BB ? ` ${r.BB}볼넷` : ''} · 최근 ${r.last.join('·')}`;
  // ---------- 31-2 포수와 배터리 [추가방안3] ----------
  // 포수 진행 강도: 타격만 / 득점권 수비 / 중요 상황(7회 이후 2점 차 이내 또는 만루) / 모든 상대. 기본은 '중요 상황' [기본값 M9 — 36-1 '전 과정 참여'의 중요 수비]
  const CAT_LV = [['bat', '타격만'], ['risp', '득점권 수비'], ['key', '중요 상황'], ['all', '모든 상대']];
  const BTY = { shake: 0.1, need: 50, tip: 100 };   // AI 투수가 내 사인에 고개를 저을 확률 [기본값 M9] · 50타자 전 '표본 수집 중' · 100타자부터 조언 저장(31-2)
  function catStop(st, v) {
    const lv = (st.plan && st.plan.cat) || 'key', b = v.base, my = v.mine, d = Math.abs(v.score[my] - v.score[1 - my]);
    return lv === 'all' || (lv === 'risp' && !!(b[1] || b[2])) || (lv === 'key' && ((v.inn >= 7 && d <= 2) || !!(b[0] && b[1] && b[2])));
  }
  // 내가 투수일 때 포수의 제안: 상대 타자 능력치로 고른다 [기본값 M9 — 배합 규칙은 기획서에 없음]
  function catSug(p) {
    const r = (p && p.r) || {};
    if ((r.pow || 0) >= (r.con || 0) + 5 && (r.pow || 0) >= 55) return ['low', '장타력이 높다 — 낮게 붙이자'];
    if ((r.eye || 0) >= 60) return ['first', '선구안이 좋다 — 스트라이크부터 넣자'];
    if ((r.con || 0) >= 60) return ['edge', '맞히는 능력이 좋다 — 유인구로 가자'];
    return ['out', '바깥쪽으로 승부하자'];
  }
  function btyOf(st, pid, cid, pn, cn) { const B0 = st.bty || (st.bty = {}), k = pid + '|' + cid; return B0[k] || (B0[k] = { p: pn, c: cn, bf: 0, bb: 0, r: 0, call: 0, agree: 0 }); }
  function btyTxt(b) {
    if (!b || b.bf < BTY.need) return `배터리 기억: 표본 수집 중 (${b ? b.bf : 0}/${BTY.need}타자)`;
    return `배터리 기억: ${b.bf}타자 · 사인 일치 ${b.call ? Math.round(b.agree / b.call * 100) + '%' : '—'} · 볼넷 ${b.bb} · 실점 ${b.r} · 폭투 기록 수집 전`;
  }
  // 경기 뒤: 배터리 기억 (투수·포수 ID 쌍). 호흡이 좋다고 실점을 줄이지는 않는다 (기록만)
  function btyAfter(st, v, picks) {
    for (const x of picks || []) {
      if (x.bty || (x.kind !== 'pit' && x.kind !== 'catch')) continue; x.bty = 1;
      const e = v.log.slice(x.n0).find(y => y.pa); if (!e) continue;
      const b = x.kind === 'pit' ? (x.cid ? btyOf(st, 'ME', x.cid, st.me.name, x.cname) : null) : btyOf(st, x.pid, 'ME', x.pname, st.me.name); if (!b) continue;
      b.bf++; if (/볼넷|고의사구/.test(e.txt)) b.bb++; b.r += (e.pa.sc || []).length;
      if (x.call) { b.call++; if (x.agree) b.agree++; }
    }
  }
  // ---------- 30-1 심리 상태 [추가방안3] ----------
  // 0~100, 50에서 시작. 같은 원인은 하루 한 번. 자신감·부담감은 새 자극이 없으면 하루 2씩 50으로 돌아온다.
  // 35 이하·70 이상으로 경계를 넘을 때만 연락, 같은 원인은 7일 뒤부터 다시. 경기 결과 계산과 능력치에는 넣지 않는다(대화·추천·기회에만 · 30-1 악순환 방지)
  const PSY_K = [['conf', '자신감'], ['pres', '부담감'], ['sat', '만족도'], ['fit', '팀 적응도'], ['feel', '경기 감각']];
  // [기본값 M9] 투수 부진 = 실점 많은 등판(선발 자책 3 · 구원 2 이상) 3번 연속, 회복 = 그 뒤 첫 무실점 등판(1이닝 이상) · 고액 이적 = 그해 연봉 10억 이상 · 단계 경계 20/35/65/80
  const PSY = { slumpPA: 20, badP: 3, back: 2, lo: 35, hi: 70, re: 7, restD: 7, bigPay: 100000, hold: 30 };
  const psyWord = v => v <= 20 ? '매우 낮음' : v <= 35 ? '낮음' : v < 65 ? '보통' : v < 80 ? '높음' : '매우 높음';
  function psyOf(st) { return st.psy || (st.psy = { v: { conf: 50, pres: 50, sat: 50, fit: 50, feel: 50 }, day: {}, dd: null, last: {}, al: {}, hl: 0, bad: 0, rec: null, log: [], team: null, trialK: null, mile: 0, lastG: null, run: null, sy: null, hold: null }); }
  function psyAdd(st, k, d, cause, why, at) {
    const P = psyOf(st), dt = at || st.date; if (P.dd !== dt) { P.dd = dt; P.day = {}; }
    const key = k + ':' + cause; if (P.day[key]) return 0; P.day[key] = 1;   // 원인·항목마다 하루 한 번 (36-2)
    const v0 = P.v[k], v1 = clamp(v0 + d, 0, 100); if (v1 === v0) return 0;
    P.v[k] = v1; P.last[k] = { date: dt, d: v1 - v0, why };
    if (cause !== 'play') { P.log.push({ date: dt, k, v0, d: v1 - v0, why, cause }); if (P.log.length > 200) P.log.shift(); }   // 매 경기 출전 +4는 기록에서 뺀다
    psyCross(st, k, v0, v1, cause);
    return v1 - v0;
  }
  const coachOf = st => st.phase === 'hs' ? `${schName(st)} 야구부 코치` : `${tName(st, st.lg.my)} ${isP(st.me.pos) ? '투수' : '타격'}코치`;
  function psyCross(st, k, v0, v1, cause) {
    const dn = v1 <= PSY.lo && v0 > PSY.lo, up = v1 >= PSY.hi && v0 < PSY.hi; if (!dn && !up) return;
    const P = psyOf(st), ak = k + (dn ? '-' : '+') + ':' + cause; if (P.al[ak] && dayDiff(P.al[ak], st.date) < PSY.re) return; P.al[ak] = st.date;
    const why = (P.last[k] || {}).why || '', soft = (opts, exp) => ({ kind: 'psy', k, soft: true, exp, opts }), due = addDays(st.date, 2);
    let m = null;
    if (k === 'conf' && dn) m = { cat: '감독', from: coachOf(st), title: '최근 타석, 같이 돌려 보자', body: `요즘 결과가 안 나와서 마음이 쓰일 거다. (${why})\n기록을 같이 보면서 무엇이 달라졌는지만 짚어 보자. 결과보다 과정을 보자는 거다.`, need: soft([['rev', '복기 영상을 같이 본다'], ['self', '혼자 정리해 보겠다']], '기한이 지나면 복기 없이 넘어간다') };
    else if (k === 'conf' && up) m = { cat: '감독', from: coachOf(st), title: '지금 감, 루틴 그대로 가자', body: `요즘 좋다. (${why})\n바꾸지 말고 하던 대로 하자.`, score: 105 };
    else if (k === 'pres' && up && st.phase === 'pro') m = { cat: '중요', from: '에이전트', title: '요즘 부담이 클 텐데', body: `${why}. 주변 기대가 커지는 시기야.\n인터뷰를 줄여 달라고 구단에 말해 둘 수도 있고, 심리 상담을 잡을 수도 있어. 평소 루틴만 지켜도 괜찮고.`, need: soft([['talk', '심리 상담을 받는다'], ['media', '인터뷰를 줄여 달라고 한다'], ['routine', '평소 루틴을 지킨다']], '기한이 지나면 평소대로 간다') };
    else if (k === 'sat' && dn && st.phase === 'pro') m = { cat: '중요', from: '에이전트', title: '요즘 마음에 안 드는 게 많지?', body: `${why}. 이런 상태가 길어지면 보직이나 이적 이야기를 꺼낼 수도 있어. 지금은 어떻게 할까?`, need: soft([['role', '보직 상담을 해 보고 싶다'], ['wait', '조금 더 지켜보겠다']], '기한이 지나면 지켜보는 것으로 한다') };
    else if (k === 'fit' && dn && st.phase === 'pro') { const mate = ((st.lg.teams.find(t => t.id === st.lg.my) || {}).roster || []).map(id => st.lg.players[id]).filter(p => p && p.age >= 30).sort((a, b) => b.age - a.age)[0]; m = { cat: '구단', from: mate ? `선배 ${mate.name}` : '선배', title: '이번 주에 같이 훈련하자', body: `새 팀이라 아직 어색하지? 이번 주 개인 훈련 시간에 같이 하자. 애들 소개도 시켜 줄게.`, need: soft([['join', '합동 훈련에 간다'], ['no', '이번엔 사양한다']], '기한이 지나면 이번 초대는 지나간다') }; }
    else if (k === 'feel' && dn) m = { cat: '감독', from: coachOf(st), title: '실전 감각이 떨어지고 있다', body: `${why}. 연습만으로는 감각이 안 돌아온다.\n감독실에 대타·연습경기${st.phase === 'pro' ? '·퓨처스 실전' : ''} 기회를 요청해 보는 것도 방법이다.`, need: soft([['req', '실전 기회를 요청해 보겠다'], ['ok', '기다리겠다']], '기한이 지나면 지금처럼 간다') };
    if (!m) return;
    if (m.need) { m.due = due; mail(st, m); } else mail(st, m);
  }
  // 답에 따른 변화 [기본값 M9 — 원문은 선택지만 있고 수치는 없음]: 복기 자신감 +3 · 상담 부담 −6 · 인터뷰 조율 −4 · 루틴 −3 · 합동 훈련 적응 +4(30-1 확정)
  const PSY_ANS = { rev: ['conf', 3, '코치와 복기'], talk: ['pres', -6, '심리 상담'], media: ['pres', -4, '인터뷰 조율'], routine: ['pres', -3, '평소 루틴'], join: ['fit', 4, '합동 훈련'] };
  const PSY_REP = { rev: '좋다. 결과가 아니라 준비 과정만 보자.', self: '알았다. 필요하면 언제든 와라.', talk: '상담은 내가 잡아 둘게.', media: '구단 홍보팀에 말해 뒀어.', routine: '그래, 하던 대로 하자.', role: '감독실 면담을 잡아 볼게. 보직 요청은 감독실에서 직접 넣을 수 있어.', wait: '알았어. 계속 지켜볼게.', join: '좋아, 내일 아침 7시에 보자.', no: '그래, 다음에 하자.', req: '감독실 요청 목록에서 실전 기회를 넣을 수 있다.', ok: '알았다. 준비는 계속하자.' };
  function psyAnswer(st, m, opt) {
    const a = PSY_ANS[opt]; if (a) psyAdd(st, a[0], a[1], 'ans-' + opt, a[2]);
    m.body += `\n\n— ${mdTxt(st.date)} 답장 —\n${PSY_REP[opt] || ''}`;
  }
  // 하루에 한 번: 되돌아오기 · 경기 감각 · 이적 · 시험 기회 · 대기록 직전
  function psyDay(st) {
    if (st.phase !== 'pro' && st.phase !== 'hs') return;
    const P = psyOf(st); psyCatch(st, P); if (P.run2 === st.date) return; P.run2 = st.date;
    if (st.phase !== 'pro') return;
    const lg = st.lg;
    const tm = lg.my;
    if (P.team && P.team !== tm) {
      psyAdd(st, 'fit', 30 - P.v.fit, 'move', `${tName(st, tm)} 이적 직후`);
      const C = contractOf(st), pay = C && C.yrs ? ((C.yrs.find(y => y[0] === lg.year) || C.yrs[0] || [])[1] || 0) : 0;
      if (pay >= PSY.bigPay) { psyAdd(st, 'pres', 10, 'bigmove', `고액 이적 첫 달 (연봉 ${wonTxt(pay)})`); P.hold = addDays(st.date, PSY.hold); }
    }
    P.team = tm;
    const mk = Object.keys(st.mile || {}).length; if (mk > (P.mile || 0)) psyAdd(st, 'pres', 5, 'mile', '대기록 직전'); P.mile = mk;
    if (P.recPend && P.recPend < st.date) psyRecMail(st, null);
  }
  // 지난번 뒤로 지나간 날을 하루씩 처리한다 (경기보다 먼저 · 한 번에 며칠을 넘겨도 진행 방식과 상관없이 같은 결과)
  function psyCatch(st, P) {
    if (P.run === st.date) return;
    let d = P.run ? addDays(P.run, 1) : st.date; if (dayDiff(d, st.date) > 400) d = st.date;
    for (let i = 0; i < 401 && d <= st.date; i++, d = addDays(d, 1)) psyDay1(st, P, d);
    P.run = st.date;
  }
  function psyDay1(st, P, d) {
    for (const k of ['conf', 'pres']) { const v = P.v[k]; if (v === 50 || (P.last[k] && P.last[k].date === d) || (k === 'pres' && P.hold && d < P.hold)) continue; P.v[k] = v > 50 ? Math.max(50, v - PSY.back) : Math.min(50, v + PSY.back); }
    if (st.phase !== 'pro') return;
    const lg = st.lg, cur = lg.cur, n = (cur.sched || []).length;
    // 정규시즌만 센다 [기본값 M9]. 그 날짜가 정규시즌 기간인지로 본다 (예전에는 '지금' 단계로 봐서, 며칠을 한꺼번에 넘기면 경기마다 넘길 때와 결과가 달랐다)
    const gd = i => gdYmd(lg, lg.year, i), live = n > 0 && d >= gd(0) && d <= gd(n - 1) && !(st.svc && d >= st.svc.from);
    if (live && P.sy !== lg.year) { P.sy = lg.year; P.lastG = d; }   // 시즌 첫날부터 센다 (비시즌은 세지 않는다)
    if (live && P.lastG && dayDiff(P.lastG, d) >= PSY.restD) psyAdd(st, 'feel', -2, 'rest', `${dayDiff(P.lastG, d)}일째 실전 출전 없음`, d);
  }
  // 경기마다 (모든 수준): 경기 감각 · 무안타·실점 연속과 그 끝. 부진 하나에는 한 번만 내려간다
  function psyGame(st, my) {
    const P = psyOf(st), b = my.b || {}, p = my.p || {}; if (st.phase === 'hs' || st.phase === 'pro') psyCatch(st, P); P.lastG = st.date;
    psyAdd(st, 'feel', 4, 'play', '실전 출전');
    if (b.PA) {
      if (b.H > 0) {
        if (P.hl >= PSY.slumpPA) { psyAdd(st, 'conf', 6, 'break', `${P.hl}타석 무안타를 끊었다`); P.rec = { date: st.date, n: P.hl, kind: 'b', line: `${b.AB}타수 ${b.H}안타${b.HR ? ` ${b.HR}홈런` : ''}`, txt: null }; P.recPend = st.date; }
        P.hl = 0;
        if (!P.first1 && st.lvl === 'kbo') { P.first1 = st.date; psyAdd(st, 'conf', 6, 'first', '1군 첫 안타'); }
      } else { const h0 = P.hl; P.hl += b.PA; if (h0 < PSY.slumpPA && P.hl >= PSY.slumpPA) psyAdd(st, 'conf', -6, 'slump', `최근 ${P.hl}타석 무안타`); }
    }
    if (p.outs || p.BF) {
      const sp = slotOf(st.me.pos) === 'SP' || p.GS, er = p.ER || 0;
      if (er >= (sp ? 3 : 2)) { const b0 = P.bad; P.bad++; if (b0 < PSY.badP && P.bad >= PSY.badP) psyAdd(st, 'conf', -6, 'pslump', `최근 ${P.bad}번 연속 실점이 많은 등판`); }
      else { if (!er && p.outs >= 3 && P.bad >= PSY.badP) { psyAdd(st, 'conf', 6, 'pbreak', `${P.bad}번 연속 부진 뒤 첫 무실점 등판`); P.rec = { date: st.date, n: P.bad, kind: 'p', line: `${Math.floor(p.outs / 3)}${p.outs % 3 ? '.' + p.outs % 3 : ''}이닝 무실점`, txt: null }; P.recPend = st.date; } P.bad = 0; }
    }
  }
  // 회복 근거: 부진을 끊은 그 타석을 다시 보여 준다 (중계 기록이 있으면 그 장면, 없으면 그날 기록)
  function psyRev(st, v) {
    const P = st.psy; if (!P || P.recPend !== st.date || !P.rec || P.rec.txt) return;
    if (P.rec.kind === 'b') { const e = v.log.find(x => x.pa && x.pa.b === 'ME' && /안타|루타|홈런/.test(x.txt) && !/병살/.test(x.txt)); if (e) P.rec.txt = `${e.inn}회${e.half ? '말' : '초'} ${e.txt}`; }
    psyRecMail(st, v);
  }
  function psyRecMail(st) {
    const P = st.psy, R = P && P.rec; if (!R || !P.recPend) return; P.recPend = null;
    mail(st, { cat: '감독', from: coachOf(st), title: R.kind === 'b' ? '🔁 무안타를 끊은 타석' : '🔁 부진을 끊은 등판', body: `${mdTxt(R.date)} — ${R.kind === 'b' ? `${R.n}타석 무안타 끝` : `${R.n}번 연속 부진 끝`}.\n${R.txt ? `그 장면: ${R.txt}\n` : ''}그날 기록: ${R.line}\n\n이 느낌 기억해 둬라.`, score: 108 }, true);
  }
  // 내 선수 화면: 단계·방향과 근거 (숫자 대신 단계 · 29-4와 같은 원칙)
  function psyPanel(st) {
    if (st.phase !== 'pro' && st.phase !== 'hs') return '';
    const P = psyOf(st), rows = PSY_K.filter(([k]) => st.phase === 'pro' || k === 'conf' || k === 'pres' || k === 'feel').map(([k, n]) => {
      const L = P.last[k], v = P.v[k], tr = L && dayDiff(L.date, st.date) <= 14 ? (L.d > 0 ? ' ↗' : ' ↘') : '';
      return `<div class="row small" style="margin-top:4px"><span style="width:72px">${n}</span><div class="l-bar"><i style="width:${v}%"></i></div><b style="width:70px;text-align:right">${psyWord(v)}${tr}</b></div>${L && dayDiff(L.date, st.date) <= 60 ? `<div class="tiny muted" style="margin-left:72px">${mdTxt(L.date)} ${esc(L.why)}</div>` : ''}`;
    }).join('');
    const t = st.phase === 'pro' && st.lvl === 'kbo' ? trustOf(st) : null;
    const R = P.rec, recov = R && dayDiff(R.date, st.date) <= 14 && P.v.conf <= 60 ? `<div class="small" style="margin-top:8px">🔁 <b>최근 ${R.kind === 'b' ? '타석' : '등판'}에서 자신감 회복 중</b><div class="tiny muted">근거: ${mdTxt(R.date)} ${R.txt ? esc(R.txt) + ' — ' : ''}${R.kind === 'b' ? `${R.n}타석 무안타를 끊었다` : `${R.n}번 연속 부진 뒤 ${esc(R.line)}`}</div></div>` : '';
    return `<div class="panel"><h3>마음 상태</h3>${rows}${t ? `<div class="row small" style="margin-top:4px"><span style="width:72px">감독 신뢰</span><b>${trustTxt(t.v)}</b></div>` : ''}${recov}<div class="tiny muted" style="margin-top:6px">경기 결과 계산에는 들어가지 않는다. 연락·추천·기회에만 쓰인다.</div></div>`;
  }
  // ---------- 36-1 난이도·경기 진행 설정 [추가방안3] ----------
  // 난이도 = 주전 경쟁(시험 기용 허용폭·안내 방식) · 진행 = 경기 중 얼마나 자주 멈출지. 둘은 따로 고른다.
  // 진행을 바꿔도 경쟁 규칙은 그대로. 바꾼 날은 설정 기록에 남는다(36-2). 필수 회신·계약·진로 마감은 어떤 진행에서도 멈춘다
  const DIFF = { easy: { n: '입문', adj: 2, d: '시험 기용 점수 차 허용폭 2점 확대 · 코치가 부족한 항목과 대안을 제안' }, norm: { n: '기본', adj: 0, d: '기존 기용 기준 · 재검토 날짜와 주된 사유' }, hard: { n: '도전', adj: -2, d: '허용폭 2점 축소 · 면담과 분석으로 대안을 직접 찾는다' } };
  const PACE = { full: { n: '전 과정 참여', d: '내 타석마다 · 상대 타자 한 명마다 멈춘다', bat: 'all', pit: 'all' }, clutch: { n: '승부처 중심', d: '7회 이후 2점 차 이내 · 득점권 · 만루 · 1군 데뷔전 · 기록 도전 · 끝내기 상황에서만 멈춘다', bat: 'clutch', pit: 'clutch' }, fast: { n: '빠른 시즌', d: '저장한 계획으로 경기를 자동 처리한다. 필수 회신과 계약·진로에서만 멈춘다', bat: 'none', pit: 'none' }, custom: { n: '직접 설정', d: '타격·투구(포수 포함)를 따로, 가을야구는 따로 정한다' } };
  const LV3 = { all: '매번', clutch: '승부처만', none: '자동' };
  const setOf = st => st.set || (st.set = { v: 1, diff: 'norm', pace: 'full', cust: { bat: 'all', pit: 'all', post: 'same' }, log: [] });
  function setChange(st, k, v) {
    const S = setOf(st), cur = k.indexOf('.') > 0 ? S.cust[k.split('.')[1]] : S[k]; if (cur === v) return;
    S.log.push({ date: st.date, k, from: cur, to: v, rule: k === 'diff' }); if (S.log.length > 50) S.log.shift();
    if (k.indexOf('.') > 0) S.cust[k.split('.')[1]] = v; else S[k] = v;
  }
  function paceLv(st, kind, post) {
    const S = setOf(st); let p = S.pace, k = kind === 'bat' || kind === 'run' ? 'bat' : 'pit';
    if (p === 'custom') { if (post && S.cust.post !== 'same' && PACE[S.cust.post] && S.cust.post !== 'custom') p = S.cust.post; else return S.cust[k] || 'all'; }
    return PACE[p][k];
  }
  const paceFast = st => paceLv(st, 'bat', false) === 'none' && paceLv(st, 'pit', false) === 'none';
  function chaseOf(st) {
    if (st.phase !== 'pro') return false; const T0 = careerTot(st);
    return Object.keys(st.mile || {}).some(k => { const m = MILE.find(x => x[0] === k); return m && (T0[m[3]][k] || 0) < m[1]; });
  }
  // 승부처 이유 (없으면 '')
  function clutchOf(st, L) {
    const v = L.g.v, sc = v.score, b = v.base || [], d = Math.abs(sc[0] - sc[1]), on = b.filter(Boolean).length;
    if (v.inn >= 7 && d <= 2) return `${v.inn}회 ${d ? d + '점 차' : '동점'}`;
    if (b[0] && b[1] && b[2]) return '만루';
    if (b[1] || b[2]) return '득점권';
    if (v.half === 1 && v.inn >= 9 && sc[1] <= sc[0] && sc[0] - sc[1] <= on + 1) return '끝내기 상황';
    if (L.kind === 'pro' && st.lvl === 'kbo' && !st.debut) return '1군 데뷔전';
    if (L.chase == null) L.chase = chaseOf(st);
    if (L.chase) return '기록 도전';
    return '';
  }
  // null = 멈추지 않고 저장 계획대로 · '' = 매번 멈춤 · 글 = 승부처 이유
  function paceWhy(st, L, n) {
    const lv = paceLv(st, n.kind, !!L.post);
    if (lv === 'all') return '';
    if (lv === 'none') return null;
    return clutchOf(st, L) || null;
  }
  function diffGuide(st, c, verdict) {
    const D = setOf(st).diff, w = whyLow(c), nx = addDays(st.date, 14);
    if (D === 'easy') { const alt = (ADJ[st.me.pos] || [])[0]; return `${verdict === 'back' ? `\n코치 제안: 부족한 건 '${w || '성적'}'이다 — ${FIX[w] || '실전 성적으로 보여 주자'}.` : ''}\n대안: ${alt ? `${POS_KO[alt]} 겸업 시험을 감독실에 요청하거나, ` : ''}퓨처스 실전으로 감각을 이어 가자.\n다음 확인: ${mdTxt(nx)}에 다시 요청할 수 있다.`; }
    if (D === 'hard') return `\n다음 확인: 이유를 더 알고 싶으면 감독실 면담과 상대 분석으로 직접 찾아야 한다.`;
    return `${verdict === 'back' ? `\n주된 사유: ${w || '성적'} — ${FIX[w] || '성적'}` : ''}\n재검토: ${verdict === 'back' ? `${mdTxt(nx)}부터 다시 요청할 수 있다` : '부상·이적이나 다음 시험 때'}.`;
  }
  function setPanel(st) {
    const S = setOf(st), seg = (k, cur, opts) => `<div class="seg wrap">${Object.entries(opts).map(([v, t]) => `<button class="${cur === v ? 'on' : ''}" data-act="l-set" data-k="${k}" data-v="${v}">${esc(typeof t === 'string' ? t : t.n)}</button>`).join('')}</div>`;
    const cust = S.pace === 'custom' ? `<div class="small" style="margin-top:6px">타격 ${seg('cust.bat', S.cust.bat, LV3)} 투구·포수 ${seg('cust.pit', S.cust.pit, LV3)} 가을야구 ${seg('cust.post', S.cust.post, { same: '정규시즌과 같게', full: PACE.full.n, clutch: PACE.clutch.n, fast: PACE.fast.n })}</div>` : '';
    const lg = S.log.slice(-3).reverse().map(x => `<div class="tiny muted">${mdTxt(x.date || st.date)} ${x.k === 'diff' ? '난이도' : x.k === 'pace' ? '경기 진행' : '직접 설정'}: ${esc(String((DIFF[x.from] || PACE[x.from] || {}).n || LV3[x.from] || x.from))} → ${esc(String((DIFF[x.to] || PACE[x.to] || {}).n || LV3[x.to] || x.to))}</div>`).join('');
    return `<div class="panel small"><h3>🎚 난이도·경기 진행</h3>
      <div><b>주전 경쟁을 얼마나 어렵게 할까?</b></div>${seg('diff', S.diff, DIFF)}<div class="tiny muted">${esc(DIFF[S.diff].d)}</div>
      <div style="margin-top:8px"><b>경기에서 얼마나 자주 선택할까?</b></div>${seg('pace', S.pace, PACE)}<div class="tiny muted">${esc(PACE[S.pace].d)}</div>${cust}
      <div class="tiny muted" style="margin-top:6px">진행은 언제든 바꿀 수 있고 경쟁 규칙은 그대로다. 기한 있는 회신·계약·진로 마감은 어떤 진행에서도 멈춘다.</div>${lg ? `<div style="margin-top:6px">${lg}</div>` : ''}</div>`;
  }
  // ---------- 35-6 커리어 연표 · 35-7 리그 역사 · 35-5 별명 [추가방안3] ----------
  // 연표 사건은 그 순간의 원본(메일 발신자·제목·본문, 경기 결과·박스스코어·당시 이름)을 같이 적어 둔다.
  // 메일함은 250통에서 잘리지만 연표는 원본을 따로 가지고 있어 15년 뒤에도 그대로 연다. 다시 열 때 다시 계산하지 않는다(25장·36-2)
  const TL = { body: 700, box: 80, keep: 600 };   // [기본값 M9] 본문 700자 · 박스스코어 붙는 큰 사건 80개 · 사건 600개
  const TL_KEY = /입학|첫|전국|대표|지명|입단|진학|데뷔|FA|트레이드|우승|MVP|골든|은퇴|명예|영구|전역|입대|장기|신인왕|통산|계약|이적|별명|발탁|메달|헌액|왕\b|올해의/;
  const tlMail = x => ({ id: x.id, date: x.date, from: x.from || x.cat || '', title: x.title || '', body: String(x.body || '').slice(0, TL.body) });
  function tlGame(st, r, big) {
    const g = { date: r.date, lv: r.lv, opp: r.opp, sc: r.sc, res: r.res, line: r.line, home: r.home };
    if (big && r.box && (st.tlog || []).filter(e => e.g && e.g.box).length < TL.box) {
      const lg = st.lg, nm = {}, put = id => { if (id && !nm[id]) nm[id] = (r.names && r.names[id]) || (id === 'ME' ? st.me.name : lg && M.lgPlayer(lg, id) ? M.lgPlayer(lg, id).name : id); };
      for (const s of ['b', 'p']) for (const t in (r.box[s] || {})) for (const row of r.box[s][t] || []) put(row[0]);
      const tn = {}; for (const t of [r.box.a, r.box.h]) tn[t] = t === 'HS' ? schName(st) : t === 'OPP' ? r.opp : st.hw && hwSch(st, t) ? hwName(st, t) : lg && lg.teams.some(x => x.id === t) ? tName(st, t) : r.opp || t;
      g.box = JSON.parse(JSON.stringify(r.box)); g.nm = nm; g.tn = tn;
    }
    return g;
  }
  function tlAdd(st, txt) {
    const T = st.tlog || (st.tlog = []), id = (st.tlSeq = (st.tlSeq || 0) + 1), big = TL_KEY.test(txt);
    const e = { id, date: st.date || null, age: st.me.age, txt, big };
    if (st.lm && st.lm.date === st.date) e.m = st.lm;
    const r = (st.recent || [])[0]; if (r && r.date === st.date) e.g = tlGame(st, r, big);
    T.push(e); if (T.length > TL.keep) { const i = T.findIndex(x => !x.big); T.splice(i >= 0 ? i : 0, 1); }
  }
  // 사건 뒤에 같은 날 도착한 메일·경기도 붙인다
  function tlLinkMail(st, x) { st.lm = tlMail(x); const T = st.tlog; if (!T) return; for (let i = T.length - 1; i >= 0 && T[i].date === st.date; i--) if (!T[i].m) T[i].m = st.lm; }
  function tlLinkGame(st, r) { const T = st.tlog; if (!T) return; for (let i = T.length - 1; i >= 0 && T[i].date === r.date; i--) if (!T[i].g) T[i].g = tlGame(st, r, T[i].big); }
  function tlPanel(st) {
    const T0 = st.tlog || [], first = T0[0] && T0[0].date, old = (st.log || []).filter(x => !first || (x.date && x.date < first)).map(x => ({ id: 0, date: x.date, age: x.age, txt: x.txt, big: TL_KEY.test(x.txt) }));   // 연표가 생기기 전 기록은 글로만
    const T = old.concat(T0); if (!T.length) return '';
    const open = UI.tl ? T.find(e => e.id === +UI.tl) : null;
    let det = '';
    if (open) {
      const after = T.filter(e => e.id && e.id > open.id && (!open.date || !e.date || dayDiff(open.date, e.date) <= 400)).slice(0, 3);
      det = `<div class="panel small"><h3>${esc(open.date ? dTxt(open.date) : '')} · ${kAge(open.age)}세</h3><div><b>${esc(open.txt)}</b></div>
        ${open.m ? `<div style="margin-top:8px"><div class="tiny muted">원본 메일 · ${esc(open.m.date ? mdTxt(open.m.date) : '')}</div><div><b>${esc(open.m.from)}</b> — ${esc(open.m.title)}</div><div class="tiny" style="white-space:pre-wrap">${esc(open.m.body)}</div></div>` : '<div class="tiny muted" style="margin-top:6px">연결된 메일 없음</div>'}
        ${open.g ? `<div style="margin-top:8px"><div class="tiny muted">그날 경기 · ${esc(open.g.lv || '')}</div><div>${esc(open.g.opp || '')} ${open.g.sc ? open.g.sc.join(':') : ''} ${open.g.res === 'W' ? '승' : open.g.res === 'L' ? '패' : '무'} · ${esc(open.g.line || '')}</div>${open.g.box ? `<button class="btn small" data-act="l-tlbox" data-v="${open.id}">박스스코어</button>` : ''}</div>` : ''}
        ${after.length ? `<div style="margin-top:8px"><div class="tiny muted">그 뒤</div>${after.map(e => `<button class="l-link" data-act="l-tl" data-v="${e.id}">${esc(e.date ? mdTxt(e.date) : '')} ${esc(e.txt)}</button>`).join('<br>')}</div>` : ''}
        <button class="btn small ghost" data-act="l-tl" data-v="">닫기</button></div>`;
    }
    const by = {}; for (const e of T) { const y = e.date ? e.date.slice(0, 4) : '-'; (by[y] = by[y] || []).push(e); }
    const yrs = Object.keys(by).sort().reverse();
    return det + `<div class="panel small"><h3>📜 커리어 연표</h3><div class="tiny muted">사건을 누르면 그때 받은 메일과 경기가 열린다.</div>${yrs.map(y => `<div style="margin-top:6px"><b>${y}</b> ${by[y].filter(e => e.big).concat(by[y].filter(e => !e.big)).slice(0, 12).map(e => (e.id ? `<button class="l-link" data-act="l-tl" data-v="${e.id}">${e.big ? '★ ' : ''}${esc(e.txt)}${e.m ? ' ✉' : ''}${e.g && e.g.box ? ' ⚾' : ''}</button>` : `<span class="muted">${e.big ? '★ ' : ''}${esc(e.txt)}</span>`)).join(' · ')}</div>`).join('')}</div>`;
  }
  // 사람으로 기억하는 커리어 (35-6): 맞대결 30타석 이상만 우열 비교
  function peoplePanel(st) {
    if (st.phase !== 'pro' && st.phase !== 'retired') return '';
    const pit = isP(st.me.pos), L = Object.entries(st.mu || {}).filter(([k]) => k.startsWith(pit ? 'p:' : 'b:')).map(([k, x]) => ({ id: k.slice(2), ...x })), nm = id => { const p = st.lg && M.lgPlayer(st.lg, id); return p ? p.name : (st.muN && st.muN[id]) || id; };
    const most = L.slice().sort((a, b) => b.PA - a.PA)[0], big = L.filter(x => x.PA >= 30), av = x => x.AB ? x.H / x.AB : 0;
    const best = big.slice().sort((a, b) => pit ? av(a) - av(b) : av(b) - av(a))[0], worst = big.slice().sort((a, b) => pit ? av(b) - av(a) : av(a) - av(b))[0];
    const dr = st.draft ? `${tName(st, st.draft.team || contractOf(st).team)}${st.draft.round ? ` ${st.draft.round}라운드` : ''}` : '';
    const deb = (st.tlog || []).find(e => /데뷔/.test(e.txt) && e.g);
    const rows = [dr && ['지명 구단', dr], deb && ['데뷔전 상대', `${deb.g.opp} (${mdTxt(deb.g.date)})`], most && ['최다 맞대결', `${nm(most.id)} ${most.PA}타석 ${most.AB}타수 ${most.H}안타`], best && best !== worst && ['가장 강했던 상대', `${nm(best.id)} .${String(Math.round(av(best) * 1000)).padStart(3, '0')} (${best.PA}타석)`], worst && ['가장 약했던 상대', `${nm(worst.id)} .${String(Math.round(av(worst) * 1000)).padStart(3, '0')} (${worst.PA}타석)`]].filter(Boolean);
    return rows.length ? `<div class="panel small"><h3>🤝 사람으로 기억하는 커리어</h3>${rows.map(([a, b]) => `<div class="row"><span style="width:110px" class="muted">${a}</span><span>${esc(b)}</span></div>`).join('')}<div class="tiny muted">${pit ? '피안타율' : '타율'} 비교는 30타석 이상 상대만.</div></div>` : '';
  }
  // 리그 역사 (S13 · 35-7). 수상자 수는 부문별로 같은 사람을 한 번만 센다
  function awardCount(hist) {
    const C = {}, add = (k, w, y) => { if (!w || !w.id) return; const c = C[k] || (C[k] = { n: 0, who: {} }); c.n++; const x = c.who[w.id] || (c.who[w.id] = { name: w.name, n: 0, ys: [] }); x.n++; x.ys.push(y); };
    for (const h of hist || []) { const a = h.awards || {}; add('MVP', a.mvp, h.year); add('신인왕', a.roy, h.year); add('올해의 투수상', a.poy, h.year); for (const k in a.titles || {}) add(k, a.titles[k], h.year); for (const p in a.gg || {}) for (const w of a.gg[p] || []) add('골든글러브', w, h.year); }
    return C;
  }
  function lgHistPanel(st) {
    const H = ((proLg(st) || {}).hist) || []; if (!H.length) return '';
    const ch = H.map(h => ({ y: h.year, t: h.champion, n: h.championName || tName(st, h.champion) }));
    let run = { n: 0 }, cur = { t: null, n: 0, from: 0 };
    for (const c of ch) { if (c.t === cur.t) cur.n++; else cur = { t: c.t, n: 1, from: c.y, name: c.n }; if (cur.n > run.n) run = Object.assign({}, cur, { to: c.y }); }
    let win5 = { n: 0 }; for (let i = 0; i < ch.length; i++) { const w = ch.slice(i, i + 5), cnt = {}; for (const c of w) cnt[c.t] = (cnt[c.t] || 0) + 1; for (const t in cnt) if (cnt[t] > win5.n) win5 = { n: cnt[t], t, name: w.find(c => c.t === t).n, from: w[0].y, to: w[w.length - 1].y, full: w.length === 5 }; }
    const rebound = []; for (let i = 1; i < H.length; i++) { const last = H[i - 1].stand[H[i - 1].stand.length - 1]; if (last && last.id === H[i].champion) rebound.push(`${H[i].year} ${H[i].championName} (전년 최하위)`); }
    const lastY = H[H.length - 1].year, drought = (proLg(st).teams || []).map(t => { const w = ch.filter(c => c.t === t.id).pop(); return { n: t.name, y: w ? lastY - w.y : null }; }).sort((a, b) => (b.y == null ? 999 : b.y) - (a.y == null ? 999 : a.y)).slice(0, 3);
    const C = awardCount(H), keys = ['MVP', '골든글러브', '올해의 투수상', '신인왕', '홈런왕', '타격왕', '다승왕', '세이브왕'].filter(k => C[k]);
    return `<div class="panel small"><h3>🏛 리그 역사</h3><div class="tiny muted">${H[0].year}~${lastY} · ${H.length}시즌 · 내가 뛰지 않은 경기도 모두 쌓인다</div>
      <div style="margin-top:6px"><b>우승</b> ${ch.slice(-10).reverse().map(c => `${c.y} ${esc(c.n)}`).join(' · ')}</div>
      <div>왕조: ${run.n >= 2 ? `${esc(run.name)} ${run.n}연패 (${run.from}~${run.to})` : '연속 우승 없음'} · 5시즌 구간 최다: ${esc(win5.name || '-')} ${win5.n}회 (${win5.from}~${win5.to}${win5.full ? '' : ' · 진행 중'})</div>
      ${rebound.length ? `<div>반등: ${rebound.slice(-3).map(esc).join(' · ')}</div>` : ''}
      <div>오래 우승 못 한 구단: ${drought.map(d => `${esc(d.n)} ${d.y == null ? `${H.length}시즌째 없음` : `${d.y}시즌`}`).join(' · ')}</div>
      <div style="margin-top:6px"><b>수상</b> <span class="tiny muted">(수상 횟수 · 수상자 수 — 같은 사람의 반복 수상은 한 명)</span></div>
      ${keys.map(k => { const c = C[k], who = Object.values(c.who).sort((a, b) => b.n - a.n); return `<div>${k} ${c.n}회 · 수상자 ${who.length}명${who[0] && who[0].n > 1 ? ` (최다 ${esc(who[0].name)} ${who[0].n}회)` : ''}</div>`; }).join('')}</div>`;
  }
  // 별명 (35-5): 시즌 결산·기록 확정 때만 검사. 능력치에는 영향 없음. 숨긴 별명은 자동 기사에도 쓰지 않는다
  const NICK = { closer: '9회의 지배자', obp: '인간 출루머신', fran: '미스터 프랜차이즈', late: '대기만성', unlucky: '불운의 에이스', jour: '저니맨', iron: '철인' };
  const nickTag = st => { const n = (st.nick || []).filter(x => !x.hide).pop(); return n ? `‘${n.name}’ ` : ''; };
  function nickAdd(st, id, why) {
    const N = st.nick || (st.nick = []); if (N.some(x => x.id === id)) return;
    N.push({ id, name: NICK[id], date: st.date, why, hide: false });
    mail(st, { cat: '기록', from: '리그 뉴스', title: `[리그 뉴스] ‘${NICK[id]}’ ${st.me.name}`, body: `${why}.\n팬들이 ${st.me.name}을(를) ‘${NICK[id]}’(이)라고 부르기 시작했다.\n\n원치 않으면 내 선수 → 연도별에서 숨길 수 있다. 숨긴 별명은 기사에 쓰지 않는다.` }, true);
    log(st, `별명 ‘${NICK[id]}’ — ${why}`);
  }
  function nickSeason(st, aw) {
    const H = (st.hist || []).filter(h => h.lv === '1군' && h.k), y3 = H.slice(-3), b = h => h.k.b, p = h => h.k.p;
    if (y3.length === 3 && y3.every((h, i) => p(h).SV >= 30 && (i === 0 || h.year === y3[i - 1].year + 1))) nickAdd(st, 'closer', `${y3[0].year}~${y3[2].year} 3시즌 연속 30세이브`);
    const obp = h => { const s = b(h); return s.AB + s.BB ? (s.H + s.BB) / (s.AB + s.BB) : 0; };
    if (y3.length === 3 && y3.every((h, i) => b(h).PA >= 446 && obp(h) >= 0.4 && (i === 0 || h.year === y3[i - 1].year + 1))) nickAdd(st, 'obp', `${y3[0].year}~${y3[2].year} 3시즌 연속 규정타석 출루율 .400 이상`);
    const byT = {}; for (const h of H) byT[h.team] = (byT[h.team] || 0) + 1; const top = Object.entries(byT).sort((a, b2) => b2[1] - a[1])[0];
    if (top && top[1] >= 12) nickAdd(st, 'fran', `${top[0]}에서만 1군 ${top[1]}시즌`);
    if (Object.keys(byT).length >= 5) nickAdd(st, 'jour', `1군 ${Object.keys(byT).length}개 구단에서 뛰었다`);
    const mine = M.awardsOf(aw, 'ME').filter(a => a === 'MVP' || a === '골든글러브' || a === '올해의 투수상');
    if (mine.length && st.me.age >= 32 && !(st.awEver || 0)) nickAdd(st, 'late', `${kAge(st.me.age)}세에 첫 ${mine[0]}`);
    if (mine.length) st.awEver = (st.awEver || 0) + mine.length;
    const S = st.lg.cur.stats || {}, q = Object.entries(S).filter(([, s]) => s && s.p && s.p.outs >= 432).map(([id, s]) => ({ id, era: s.p.ER * 27 / s.p.outs, W: s.p.W })).sort((a, b2) => a.era - b2.era).slice(0, 3);
    const me = q.find(x => x.id === 'ME'); if (me && me.W < 10) nickAdd(st, 'unlucky', `평균자책 리그 ${q.indexOf(me) + 1}위(${me.era.toFixed(2)})인데 ${me.W}승`);
  }
  function nickPanel(st) {
    const N = st.nick || []; if (!N.length) return '';
    return `<div class="panel small"><h3>🏷 별명</h3>${N.map((x, i) => `<div class="row"><b style="${x.hide ? 'opacity:.5' : ''}">‘${esc(x.name)}’</b><span class="tiny muted" style="margin-left:6px">${esc(x.why)} · ${mdTxt(x.date)}</span><span class="spacer"></span><button class="btn small ghost" data-act="l-nick" data-v="${i}">${x.hide ? '보이기' : '숨기기'}</button></div>`).join('')}<div class="tiny muted">능력치에는 영향이 없다. 숨긴 별명은 자동 기사에도 쓰지 않는다.</div></div>`;
  }
  // ---------- 32-1 약속 장부 [추가방안4] ----------
  // 면담에서 나온 약속을 객체 하나로 관리한다. 시험 기용(9-4)·계약 면담 약속(18-1)·트레이드 추진(16-5)도 같은 장부에 적는다.
  // 정당한 사유(부상·대표팀 차출·복무)가 있으면 그날만큼 기간을 늘리고, 사유 없는 누락만 19-4 갈등 +12 · 30-1 만족 −8
  const PROM = {
    start: { n: '선발 출전 확대', days: 30, need: 10, u: '선발' },
    top: { n: '상위 타순 테스트', days: 14, need: 5, u: '1~3번 타순 선발' },
    trial: { n: '시험 기용', u: '시험 경기' },
    contract: { n: '계약 면담 약속', u: '최근 선발' },
    trade: { n: '트레이드 추진', days: 60, need: 1, u: '타 구단 협상' },
  };
  const PRM = { mid: 0.7, behind: 0.5, obp: 0.36, top: 0.38, eraMax: 3.5, base: 0.2, tr: 125, pMin: 0.15, pMax: 0.9, talk: 0.25, agent: 0.15 };   // [기본값 M9] 70% 지점 점검 · 목표 절반 못 미치면 연락 · 제안 조건(최근 10경기 출루율 .360 / 상위 타순 .380 / ERA 3.5) · 이행 확률 0.2+신뢰/125
  const promOf = st => st.prom || (st.prom = []);
  const promOpen = (st, k) => promOf(st).find(p => p.st === 'open' && (!k || p.kind === k));
  function promNew(st, kind, o) {
    const K = PROM[kind], P = promOf(st);
    const p = Object.assign({ id: (st.promSeq = (st.promSeq || 0) + 1), kind, who: '감독', from: st.date, due: addDays(st.date, K.days || 21), need: K.need || 1, got: 0, gids: [], st: 'open', ex: 0, boost: 0, team: st.lg ? st.lg.my : null }, o || {});
    P.push(p); if (P.length > 60) P.splice(P.findIndex(x => x.st !== 'open'), 1);
    log(st, `약속: ${K.n}${p.pos ? ` (${POS_KO[p.pos] || p.pos})` : ''} — ${mdTxt(p.due)}까지 ${p.need}${K.u.includes('경기') || K.u.includes('선발') ? '경기' : '건'}`);
    return p;
  }
  function promClose(st, p, res, why) {
    if (p.st !== 'open') return; p.st = res; p.end = st.date; p.why = why;
    const K = PROM[p.kind];
    if (res === 'kept' && p.kind !== 'contract' && p.kind !== 'trial') { psyAdd(st, 'sat', 5, 'prom' + p.id, `약속(${K.n})이 지켜졌다`); if (st.lvl === 'kbo' && p.who === '감독') trustAdd(st, 'prom' + p.id, 2); }
    if (res === 'broken' && p.kind !== 'contract') { mgConf(st, p.team || st.lg.my, 12, '기용 약속 누락'); psyAdd(st, 'sat', -8, 'prom' + p.id, `약속(${K.n})이 이유 없이 지켜지지 않았다`); }
    log(st, `약속 ${res === 'kept' ? '이행' : res === 'broken' ? '누락' : '무효'}: ${K.n} ${p.got}/${p.need}${why ? ` — ${why}` : ''}`);
  }
  // 이행 확률: 감독 신뢰 + 면담·문의로 올린 몫 [기본값 M9]
  const promP = (st, p) => clamp(PRM.base + trustOf(st).v / PRM.tr + (p.boost || 0), PRM.pMin, PRM.pMax);
  function promStartToday(st) {
    const p = promOpen(st, 'start'); if (!p || st.lvl !== 'kbo') return false;
    return rng(st, 'prom|' + p.id + '|' + st.date)() < promP(st, p);
  }
  function promTop(st, lu) {
    const p = promOpen(st, 'top'); st.useTop = false; if (!p || st.lvl !== 'kbo' || !lu || !lu.bat) return;
    const i = lu.bat.findIndex(x => x.id === 'ME'); if (i < 0) return;
    if (i <= 2) { st.useTop = true; return; }
    if (rng(st, 'promT|' + p.id + '|' + st.date)() >= promP(st, p)) return;
    const j = 1, t = lu.bat[j]; lu.bat[j] = lu.bat[i]; lu.bat[i] = t; st.useTop = true;   // 2번 타순으로 (수비 자리는 그대로)
  }
  // 경기 뒤 이행 횟수
  function promGame(st, kb, box) {
    const played = kb && ((kb.b && kb.b.PA) || (kb.p && kb.p.GS)), gid = (box && box.id) || st.date;
    for (const p of promOf(st)) {
      if (p.st !== 'open' || p.gids.indexOf(gid) >= 0) continue;
      const ok = p.kind === 'start' ? played && st.use && st.use.start : p.kind === 'top' ? played && st.useTop && st.use && st.use.start : false;
      if (ok) { p.gids.push(gid); p.got++; if (p.gids.length > 40) p.gids.shift(); }
    }
  }
  // 날마다: 다른 장부와 맞추기 · 정당 사유 연장 · 중간 점검 · 마감 평가 · 감독의 먼저 하는 약속
  function promDay(st) {
    if (st.phase !== 'pro') return;
    const lg = st.lg, P = promOf(st), reg = lg.cur.phase === 'reg';
    // 시험 기용(9-4) · 트레이드(16-5) 비추기
    const t = st.trial, tk = t ? t.kind + '|' + t.pos + '|' + t.due : null;
    for (const p of P) if (p.st === 'open' && p.kind === 'trial' && p.key !== tk) promClose(st, p, p.got >= p.need ? 'kept' : 'void', p.got >= p.need ? '' : '이적·새 시즌으로 시험이 없어졌다');
    if (t) { let p = P.find(x => x.kind === 'trial' && x.key === tk); if (!p) p = promNew(st, 'trial', { key: tk, pos: t.pos, need: t.n, due: t.due, who: t.kind === 'mgr' ? '감독(먼저 제안)' : '감독' }); p.got = t.done.length; }
    const tq = promOpen(st, 'trade');
    if (st.trq && !tq) promNew(st, 'trade', { who: '구단', from: st.trq.from, due: addDays(st.trq.from, PROM.trade.days) });
    if (!st.trq && tq) promClose(st, tq, lg.my !== tq.team ? 'kept' : 'void', lg.my !== tq.team ? '트레이드 성사' : '트레이드 마감 (정당 사유)');
    // 이적하면 전 구단 감독 약속은 무효
    for (const p of P) if (p.st === 'open' && p.team && p.team !== lg.my && p.kind !== 'trade') promClose(st, p, 'void', '이적');
    const away = !!(st.inj || (st.natl && st.natl.away) || (st.svc && st.date >= st.svc.from));
    for (const p of P) {
      if (p.st !== 'open' || p.kind === 'trial' || p.kind === 'contract') continue;
      if (p.kind === 'trade') { if (st.trq && st.trq.next !== p.seen) { if (p.seen) p.got = Math.max(p.got, 1); p.seen = st.trq.next; } continue; }
      if (away && p.exD !== st.date) { p.exD = st.date; p.ex++; p.due = addDays(p.due, 1); p.exWhy = st.inj ? '부상' : st.natl && st.natl.away ? '대표팀 차출' : '복무'; }
      const K = PROM[p.kind], span = dayDiff(p.from, p.due);
      if (!p.mid && dayDiff(p.from, st.date) >= span * PRM.mid && p.got < p.need * PRM.behind) {
        p.mid = st.date;
        mail(st, { cat: '중요', from: '에이전트', title: `약속 점검: ${K.n}`, body: `${mdTxt(p.from)}에 감독님이 ${jo(K.n, '을', '를')} 약속했는데, 지금까지 ${K.u} ${p.got}경기뿐이야(목표 ${p.need}경기, 마감 ${mdTxt(p.due)}).${p.ex ? `\n${p.exWhy} ${p.ex}일은 정당한 사유라 기간을 늘려 놨어.` : ''}\n감독님과 이야기했던 내용이 제대로 지켜지지 않고 있어. 어떻게 할까?`, need: { kind: 'prom2', pid: p.id, soft: true, exp: '기한이 지나면 기다리는 것으로 한다', opts: [['talk', '감독에게 직접 면담 요청'], ['agent', '에이전트를 통해 구단에 문의'], ['wait', '이번 달까지 기다리기'], ['other', '다른 구단에서의 기회 알아보기']] }, due: addDays(st.date, 3) });
      }
      if (st.date >= p.due) {
        if (p.got >= p.need) { promClose(st, p, 'kept'); mail(st, { cat: '감독', from: mgrTitle(st), title: `약속대로: ${K.n}`, body: `말한 대로 ${K.u} ${p.got}경기 내보냈다. 이제부터는 기용점수로 다시 정한다.` }, true); }
        else if (!reg) promClose(st, p, 'void', '정규시즌이 끝났다 (정당 사유)');
        else { promClose(st, p, 'broken'); mail(st, { cat: '중요', from: '에이전트', title: `약속이 지켜지지 않았다: ${K.n}`, body: `${mdTxt(p.from)}부터 ${mdTxt(p.due)}까지 ${K.u} ${p.got}경기(약속 ${p.need}경기).${p.ex ? ` 부상·차출 ${p.ex}일은 빼고 계산했어.` : ''}\n구단에 정식으로 이야기해 뒀어. 감독님과의 관계에도 남을 거야.` }, true); }
      }
    }
    // 감독이 먼저 하는 약속 (한 달에 한 번 확인, 정규시즌 4~8월)
    const mo = st.date.slice(0, 7), m = +st.date.slice(5, 7);
    if (!reg || st.lvl !== 'kbo' || st.promM === mo || m < 4 || m > 8 || promOpen(st, 'start') || promOpen(st, 'top') || st.trial || st.grant && !st.grant.part) return;
    st.promM = mo;
    const F = st.form || [], pit = isP(st.me.pos), L = (st.st10 || []), starts = L.filter(Boolean).length;
    const pa = F.reduce((a, x) => a + x.PA, 0), ob = F.reduce((a, x) => a + x.OB, 0), outs = F.reduce((a, x) => a + x.outs, 0), er = F.reduce((a, x) => a + x.ER, 0);
    const hot = pit ? outs >= 9 && er * 27 / outs <= PRM.eraMax : pa >= 10 && ob / pa >= PRM.obp;
    if (!pit && hot && starts < 5 && compare(st, slotOf(st.me.pos)).diff >= -10 && slotOf(st.me.pos) !== 'SP') {
      const p = promNew(st, 'start', { pos: slotOf(st.me.pos) });
      mail(st, { cat: '감독', from: mgrTitle(st), title: '이번 달 선발 기회를 늘린다', body: `최근 네 ${pit ? '공' : '타격감'}이 좋더구나${pit ? '' : ` (최근 ${pa}타석 출루율 .${String(Math.round(ob / pa * 1000)).padStart(3, '0')})`}. 이번 달에는 선발 기회를 늘려 보겠다. 최소 ${p.need}경기 정도는 선발로 출전시켜 보려고 한다.\n약속 기간: ${mdTxt(p.from)}~${mdTxt(p.due)}. 부상·대표 차출은 기간을 늘려서 센다.` }, true);
    } else if (!pit && starts >= 7 && pa >= 30 && ob / pa >= PRM.top && st.lg.lineup && st.lg.lineup.bat.findIndex(x => x.id === 'ME') >= 5 && st.promTopY !== lg.year) {
      st.promTopY = lg.year; const p = promNew(st, 'top', { pos: slotOf(st.me.pos) });
      mail(st, { cat: '감독', from: mgrTitle(st), title: '상위 타순을 시험해 보자', body: `출루가 좋다 (최근 ${pa}타석 출루율 .${String(Math.round(ob / pa * 1000)).padStart(3, '0')}). 2주 동안 1~3번에 다섯 경기 이상 넣어 보겠다.\n약속 기간: ${mdTxt(p.from)}~${mdTxt(p.due)}.` }, true);
    }
  }
  // 계약 면담 약속(18-1)도 장부에 적는다
  function promContract(st, C, n, L) {
    const p = promNew(st, 'contract', { who: '구단', from: addDays(st.date, -30), due: st.date, need: 5, pos: slotOf(st.me.pos) }); p.got = n;
    promClose(st, p, !/주전/.test(C.role || '') || L < 5 || n >= 5 ? 'kept' : 'broken', /주전/.test(C.role || '') ? '' : '보장 보직 없음 — 출전 점검만');
  }
  const PROM_REP = { talk: ['감독님 면담을 잡았어. 직접 이야기하면 남은 기간에 더 챙겨 줄 거야.', 'talk'], agent: ['구단 운영팀에 문의해 뒀어. 다만 감독님 입장에선 반갑지 않을 수 있어.', 'agent'], wait: ['알았어. 이번 달까지 지켜보자.', null], other: ['다른 구단 상황을 알아볼게. 정식 트레이드 요청은 에이전트 방에서 넣을 수 있어.', null] };
  function promAnswer(st, m, opt) {
    const p = promOf(st).find(x => x.id === m.need.pid), R = PROM_REP[opt] || ['', null];
    if (p && p.st === 'open') { if (R[1] === 'talk') p.boost = (p.boost || 0) + PRM.talk; if (R[1] === 'agent') { p.boost = (p.boost || 0) + PRM.agent; mgConf(st, p.team || st.lg.my, 4, '약속 문의 (에이전트 경유)'); } p.ans = opt; }
    m.body += `\n\n— ${mdTxt(st.date)} 답장 —\n${R[0]}`;
  }
  function promPanel(st) {
    const P = promOf(st); if (!P.length) return '';
    const L = P.filter(p => p.st === 'open').concat(P.filter(p => p.st !== 'open').slice(-5).reverse());
    const chip = s => s === 'open' ? '진행 중' : s === 'kept' ? '이행' : s === 'broken' ? '누락' : '무효';
    return `<div class="panel small"><h3>📒 약속 장부</h3>${L.map(p => { const K = PROM[p.kind]; return `<div style="margin-top:6px"><div class="row"><b>${esc(K.n)}${p.pos ? ` · ${POS_KO[p.pos] || p.pos}` : ''}</b><span class="tiny muted" style="margin-left:6px">${esc(p.who)} · ${mdTxt(p.from)}~${mdTxt(p.due)}${p.ex ? ` (+${p.ex}일 ${esc(p.exWhy || '')})` : ''}</span><span class="spacer"></span><span class="l-chip">${chip(p.st)}</span></div><div class="row"><div class="l-bar"><i style="width:${Math.min(100, Math.round(p.got / Math.max(1, p.need) * 100))}%"></i></div><span class="tiny" style="margin-left:6px">${K.u} ${p.got}/${p.need}</span></div>${p.why ? `<div class="tiny muted">${esc(p.why)}</div>` : ''}</div>`; }).join('')}<div class="tiny muted" style="margin-top:6px">부상·대표팀 차출·복무 날짜만큼 기간을 늘린다. 이유 없이 지켜지지 않으면 감독과의 갈등과 만족도에 남는다.</div></div>`;
  }
  // ---------- 33-2 퓨처스리그 독립 콘텐츠 [추가방안4] ----------
  // 다른 퓨처스 경기는 엔진(리그 모드와 공용)이 결과만 남긴다. 그래서 생성 선수의 기록은 능력치·출전 경기 수로 추정한다 [기본값 M9].
  // 내 기록은 실제 퓨처스 기록. 리그 모드 엔진(modes.js)은 바꾸지 않는다.
  const FUT = { regPA: 2.7, regIP: 0.8, paReg: 3.9, paBk: 1.0, mPA: 40, mOuts: 30, allstar: [7, 2], north: ['LG', '두산', 'SSG', '한화', '키움'] };   // 규정타석 경기×2.7 · 규정이닝 경기×0.8 (KBO 퓨처스와 같은 비율) · 월간 후보 최소 40타석/10이닝 · 올스타는 7월 둘째 금요일 · 북부/남부는 실제 퓨처스 구분
  const futOn = st => st.phase === 'pro' && st.lg && st.lg.cur && st.lg.cur.fut;
  const futG = (lg, tid) => { const s = lg.cur.fut && lg.cur.fut.stand[tid]; return s ? s.w + s.l + s.t : 0; };
  function bino(R, n, p) { n = Math.max(0, Math.round(n)); if (!n || p <= 0) return 0; const m = n * p, v = Math.sqrt(m * (1 - Math.min(0.99, p))); return clamp(Math.round(m + gauss(R) * v), 0, n); }
  // 생성 선수 한 명의 G경기 기록 추정
  function futLine(lg, p, idx, G, key, cl) {
    const R = rng({ seed: lg.seed }, 'futL|' + key + '|' + p.id), s = T.emptyStat(), I = S._internal;
    if (!isP(p.pos)) {
      const reg = idx < 9, g = reg ? G : Math.round(G * 0.45), PA = Math.round(G * (reg ? FUT.paReg : FUT.paBk) * (0.9 + R() * 0.2)), r = I.batRates(p.r);
      const BB = bino(R, PA, r.bb), rest = PA - BB, K = bino(R, rest, r.k), HR = bino(R, rest - K, r.hr), bip = rest - K - HR, h1 = bino(R, bip, r.babip), X = bino(R, h1, r.xbh * 0.75), T3 = bino(R, X, r.t3);
      Object.assign(s.b, { G: g, PA, AB: PA - BB, H: h1 + HR, D: X - T3, T: T3, HR, BB, K, R: Math.round((h1 + HR + BB) * 0.38 + HR * 0.6), RBI: Math.round((h1 + HR) * 0.4 + HR * 0.8), SB: bino(R, PA * r.sbA / 600, r.sbS) });
    } else {
      const sp = p.pos === 'SP', r = I.pitRates(p.r), GS = sp ? Math.round(G / 5) : 0, g = sp ? GS : Math.round(G * 0.42);
      const outs = Math.round(sp ? GS * Math.min(6.3, r.ipS) * 3 * (0.85 + R() * 0.15) : g * 3 * (1.1 + R() * 0.3));
      const ob = r.bb + (1 - r.bb - r.k - r.hr) * r.babip + r.hr, BF = Math.round(outs / Math.max(0.5, 1 - ob)), BB = bino(R, BF, r.bb), K = bino(R, BF - BB, r.k), HR = bino(R, BF - BB - K, r.hr), h1 = bino(R, BF - BB - K - HR, r.babip), H = h1 + HR;
      const A = H + BB - HR, B = (1.4 * (h1 * 1.25 + HR * 4) - 0.6 * H - 3 * HR + 0.1 * BB) * 1.02, run = A * B / Math.max(1, B + outs) + HR, ER = Math.round(run * 0.92);
      const era = outs ? ER * 27 / outs : 9, W = sp ? Math.round(GS * 0.33 * clamp(1.2 - (era - 4.5) * 0.12, 0.5, 1.5) * (0.85 + R() * 0.3)) : bino(R, g, 0.035);
      Object.assign(s.p, { G: g, GS, outs, BF, H, ER, BB, K, HR, W, L: Math.max(0, Math.round(GS * 0.4) - W + bino(R, g, 0.03)), SV: cl || p.closer ? bino(R, g, 0.45) : 0 });
    }
    return s;
  }
  // 퓨처스 전체 선수 목록 (생성 선수는 추정, 나는 실제)
  function futAll(st, key, gOf) {
    const lg = st.lg, out = [];
    for (const t of lg.teams) { const G = gOf(t.id); if (!G) continue; const FR0 = M.futRoster(lg, t.id); FR0.forEach((p, i) => { if (p.pos === 'DH' && i > 13) return; const n = Math.min(G, frG(p, frGn(lg, t.id))); if (n) out.push({ id: p.id, name: p.name, pos: p.pos, t: t.id, p, s: futLine(lg, p, i, n, key + '|' + t.id, FR0.cl === p.id) }); }); }
    const me = lg.cur.fut.stats.ME; if (me) out.push({ id: 'ME', name: st.me.name, pos: st.me.pos, t: lg.my, me: 1, p: lifeP(st), s: me });
    return out;
  }
  const era2 = (er, o) => o ? (er * 27 / o).toFixed(2) : '-';
  // 부문 1위: 12-3과 같은 계산(규정 기준 + 1위)
  function futLeaders(st, L, G) {
    const qB = x => x.s.b.PA >= G * FUT.regPA, qP = x => x.s.p.outs >= G * FUT.regIP * 3;
    const top = (f, v, desc) => L.filter(f).sort((a, b) => desc ? v(b) - v(a) : v(a) - v(b));
    return {
      '타격왕': { list: top(qB, x => x.s.b.H / Math.max(1, x.s.b.AB), 1), txt: x => avg3(x.s.b.H, x.s.b.AB) },
      '홈런왕': { list: top(x => x.s.b.PA > 0, x => x.s.b.HR * 1000 + x.s.b.PA / 1000, 1), txt: x => x.s.b.HR + '홈런' },
      '다승왕': { list: top(x => x.s.p.G > 0, x => x.s.p.W * 1000 + x.s.p.outs / 1000, 1), txt: x => x.s.p.W + '승' },
      '평균자책점': { list: top(qP, x => x.s.p.ER / Math.max(1, x.s.p.outs)), txt: x => era2(x.s.p.ER, x.s.p.outs) },
    };
  }
  const futSeasonG = st => { const lg = st.lg; return Math.max(1, ...lg.teams.map(t => futG(lg, t.id))); };
  function futPanel(st) {
    if (!futOn(st)) return '';
    const lg = st.lg, S0 = M.futStandings(lg); if (!S0 || !S0.length) return '';
    const G = futSeasonG(st), L = futAll(st, 'y' + lg.year, tid => futG(lg, tid)), B = futLeaders(st, L, G), me = lg.cur.fut.stats.ME;
    const row = (k, x, i) => `${i + 1}. ${x.me ? '<b>' : ''}${esc(x.name)}${x.me ? '</b>' : ''} (${esc(tName(st, x.t))}) ${B[k].txt(x)}`;
    const myRank = k => { const i = B[k].list.findIndex(x => x.me); return i < 0 || i >= 20 ? '' : ` · 나 ${i + 1}위`; };
    const A = st.futAw || [], obs = st.futObs || [];
    return `<div class="panel small"><h3>🌱 퓨처스리그</h3><div class="tiny muted">${lg.year} · 팀당 ${G}경기 진행 · 다른 구단 선수 기록은 능력치로 추정한 값</div>
      <table class="lg" style="margin-top:4px"><tr><th></th><th>구단</th><th>경기</th><th>승</th><th>무</th><th>패</th><th>승률</th></tr>${S0.map((s, i) => `<tr class="${s.id === lg.my ? 'me' : ''}"><td>${i + 1}</td><td>${esc(tName(st, s.id))}</td><td>${s.w + s.l + (s.t || 0)}</td><td>${s.w}</td><td>${s.t || 0}</td><td>${s.l}</td><td>${f3(s.w + s.l ? s.w / (s.w + s.l) : 0)}</td></tr>`).join('')}</table>
      ${Object.keys(B).map(k => `<div style="margin-top:4px"><b>${k}</b>${myRank(k)}<div class="tiny">${B[k].list.slice(0, 3).map((x, i) => row(k, x, i)).join(' · ') || '규정 충족 선수 없음'}</div></div>`).join('')}
      ${me ? `<div style="margin-top:4px">내 퓨처스 기록: ${esc(statLine(me) || '-')}</div>` : ''}
      ${A.length ? `<div class="tiny" style="margin-top:4px">퓨처스 수상·선정: ${A.slice(-8).map(esc).join(' · ')}</div>` : ''}
      ${obs.length ? `<div class="tiny" style="margin-top:4px">1군 관찰 경기: ${obs.slice(-3).map(o => `${mdTxt(o.from)}~${mdTxt(o.to)} ${esc(o.line || '출전 없음')}`).join(' · ')}</div>` : ''}</div>`;
  }
  const futScore = (s, pit) => pit ? (s.p.outs < FUT.mOuts ? -1 : clamp(80 - s.p.ER * 27 / s.p.outs * 6, 0, 100)) : (s.b.PA < FUT.mPA ? -1 : clamp((s.b.H + s.b.BB) / s.b.PA * 150 + (s.b.D + 2 * s.b.T + 3 * s.b.HR) / Math.max(1, s.b.AB) * 40, 0, 120));
  const subStat = (a, b) => { const z = T.emptyStat(); for (const k of ['b', 'p']) for (const f in z[k]) z[k][f] = ((a && a[k][f]) || 0) - ((b && b[k][f]) || 0); return z; };
  // 날마다 (정규시즌): 월간 선정 · 관찰 경기 · 올스타
  function futDaily(st) {
    if (!futOn(st)) return;
    const lg = st.lg, F = lg.cur.fut, mo = st.date.slice(0, 7), me = F.stats.ME;
    const fm = st.fm && st.fm.y === lg.year ? st.fm : (st.fm = { y: lg.year, mo, g: {}, me: me ? JSON.parse(JSON.stringify(me)) : null });
    if (fm.mo !== mo) {   // 달이 바뀌었다: 지난달 선정
      const pm = fm.mo, sm = subStat(me, fm.me), pit = isP(st.me.pos), mine = futScore(sm, pit);
      if (mine >= 0) {
        const gM = tid => futG(lg, tid) - (fm.g[tid] || 0);
        const L = futAll(st, 'm' + pm, gM).filter(x => !x.me).map(x => ({ x, v: futScore(x.s, isP(x.pos)) })).filter(o => o.v >= 0);
        const club = L.filter(o => o.x.t === lg.my), mm = +pm.slice(5, 7);
        const clubTop = !club.some(o => o.v > mine), lgTop = !L.some(o => o.v > mine);
        const line = statLine(sm);
        if (lgTop) { (st.futAw || (st.futAw = [])).push(`${lg.year} ${mm}월 퓨처스 월간 MVP`); st.awPend.push({ list: [`${mm}월 퓨처스 월간 MVP`] }); mail(st, { cat: '시상', from: 'KBO', title: `🌱 ${mm}월 퓨처스 월간 MVP`, body: `${mm}월 퓨처스리그 월간 1위. ${line}\n코치와 면담: "이 정도면 다음 1군 엔트리 검토 명단에 이름을 올린다."` }, true); log(st, `${lg.year} ${mm}월 퓨처스 월간 MVP`); }
        else if (clubTop) { (st.futAw || (st.futAw = [])).push(`${lg.year} ${mm}월 구단 이달의 유망주`); mail(st, { cat: '구단', from: `${tName(st, lg.my)} 육성팀`, title: `🌱 ${mm}월 이달의 유망주`, body: `구단이 ${mm}월 퓨처스 이달의 유망주로 뽑았다. ${line}` }, true); log(st, `${lg.year} ${mm}월 구단 이달의 유망주`); }
        if ((lgTop || clubTop) && st.lvl === 'fut' && !st.futObsOn) {   // 퓨처스 감독 추천 → 1군 감독 관찰 경기 (다음 주 화~목)
          const d0 = toD(st.date), add = ((2 - d0.getUTCDay() + 7) % 7) + 7, from = addDays(st.date, add), to = addDays(from, 2);
          st.futObsOn = { from, to, n: 0, s: null };
          mail(st, { cat: '구단', from: `${tName(st, lg.my)} 퓨처스 감독`, title: '1군 감독님이 보러 오신다', body: `다음 주 화요일(${mdTxt(from)})부터 사흘 동안 1군 감독님과 단장님이 직접 경기를 보러 오실 예정이다. 너를 ${pit ? '그 사이 등판시킬' : '중심 타선에 넣을'} 생각이다.\n관찰 경기는 승격 후보 평가에 기록된다.` }, true);
        }
      }
      fm.mo = mo; fm.me = me ? JSON.parse(JSON.stringify(me)) : null; for (const t of lg.teams) fm.g[t.id] = futG(lg, t.id);
    }
    const O = st.futObsOn;
    if (O && st.date > O.to) {
      st.futObsOn = null; const line = O.s ? statLine(O.s) : '';
      (st.futObs || (st.futObs = [])).push({ from: O.from, to: O.to, line, lv: st.lvl }); if (st.futObs.length > 20) st.futObs.shift();
      const c = compare(st, slotOf(st.me.pos));
      mail(st, { cat: '감독', from: mgrTitle(st), title: '관찰 경기 결과', body: `${mdTxt(O.from)}~${mdTxt(O.to)} 퓨처스 경기를 직접 봤다. ${line ? `기록: ${line}.` : '그 사이 출전 기회가 없었다.'}\n승격 후보 평가에 적어 둔다. 지금 그 자리: ${ivVs(c)}.` }, true);
      log(st, `1군 감독 관찰 경기 (${line || '출전 없음'})`);
    }
    const [am, aw] = FUT.allstar, y = lg.year, first = toD(ymd(y, am, 1)), fri = 1 + ((5 - first.getUTCDay() + 7) % 7) + (aw - 1) * 7, ad = ymd(y, am, fri);
    if (st.date >= ad && st.futStarY !== y && futG(lg, lg.my) > 20) { st.futStarY = y; futAllStar(st, ad); }
  }
  // 관찰 기간 퓨처스 경기 기록 (proAfter에서)
  function futObsGame(st, fb) { const O = st.futObsOn; if (!O || !fb || st.date < O.from || st.date > O.to) return; O.s = O.s || T.emptyStat(); addStat(O.s, fb); O.n++; }
  // 퓨처스 올스타전 (12-1, 7월): 북부 vs 남부
  function futAllStar(st, date) {
    const lg = st.lg, G = futSeasonG(st), mine = lg.cur.fut.stats.ME, pit = isP(st.me.pos);
    const L = futAll(st, 'as' + lg.year, tid => futG(lg, tid)).filter(x => !x.me || (pit ? mine.p.outs >= 60 : mine.b.PA >= 60));
    const north = t => FUT.north.some(n => tName(st, t).indexOf(n) >= 0);
    const pickSide = nb => { const pool = L.filter(x => north(x.t) === nb).map(x => ({ x, v: futScore(x.s, isP(x.pos)) })), out = []; for (const [pos, n] of [['SP', 3], ['RP', 3], ['C', 2], ['1B', 1], ['2B', 1], ['3B', 1], ['SS', 2], ['LF', 1], ['CF', 2], ['RF', 1]]) pool.filter(o => o.x.pos === pos).sort((a, b) => b.v - a.v).slice(0, n).forEach(o => out.push(o.x)); return out; };
    const N = pickSide(true), Sx = pickSide(false), meIn = N.concat(Sx).some(x => x.me);
    const side = (tid, xs) => { const pool = xs.map(x => x.p), P = id => pool.find(p => p.id === id), lu = M.autoLineup(pool), sp = P(lu.sp.filter(Boolean)[0]) || pool.find(p => isP(p.pos)), used = new Set(lu.bat.map(x => x.id)), pen = l => (l || []).map(P).filter(p => p && p !== sp);
      return { tid, order: lu.bat.map(x => ({ p: T.slotPlayer(P(x.id), x.slot), slot: x.slot })), sp: T.slotPlayer(sp, 'SP'), pen: { CL: P(lu.CL) !== sp ? P(lu.CL) : null, SU: pen(lu.SU), MR: pen(lu.MR), LR: pen(lu.LR) }, can: () => true, bench: pool.filter(p => !isP(p.pos) && !used.has(p.id)).slice(0, 5) }; };
    const k = `F${lg.year}|올스타`, box = M.playGame(k, T.hash(st.seed + '|' + k), side('NOR', N), side('SOU', Sx));
    const one = {}; T.addBox(one, box); const my = one.ME, sc = `북부 ${box.sc[0]} - ${box.sc[1]} 남부`;
    if (meIn) { (st.futAw || (st.futAw = [])).push(`${lg.year} 퓨처스 올스타`); mail(st, { cat: '시상', from: 'KBO', title: `⭐ ${lg.year} 퓨처스 올스타 발탁`, body: `${FUT.north.some(n => tName(st, lg.my).indexOf(n) >= 0) ? '북부' : '남부'}리그 올스타로 뽑혔다. ${sc}.${my ? `\n내 기록: ${statLine(my)}` : '\n출전 기회는 없었다.'}` }, true); log(st, `${lg.year} 퓨처스 올스타 발탁`); }
    else mail(st, { cat: '리그', from: 'KBO', title: `${lg.year} 퓨처스 올스타전: ${sc}`, body: `북부: ${N.slice(0, 6).map(x => `${x.name}(${tName(st, x.t)})`).join(', ')} 외\n남부: ${Sx.slice(0, 6).map(x => `${x.name}(${tName(st, x.t)})`).join(', ')} 외` }, !!mine);   // 올해 퓨처스에서 뛰었으면 미발탁이어도 결과를 바로 받는다
  }
  // ---------- 180차 (사용자 요청 9): KBO 올스타 — 구단 추천 후보 → 팬·선수단 투표 → 감독 추천 → 최종 명단 (경기는 열지 않는다) ----------
  //   드림 = 삼성·두산·롯데·KT·SSG / 나눔 = KIA·LG·한화·NC·키움. 베스트 12 = 투표 총점(팬 70% + 선수단 30%) · 감독 추천 13명 [기본값 M9]
  const AS = { dream: ['SS', 'DS', 'LT', 'KT', 'SSG'], g: [['SP', '선발투수', 1], ['MR', '중간투수', 1], ['CL', '마무리투수', 1], ['C', '포수', 1], ['1B', '1루수', 1], ['2B', '2루수', 1], ['3B', '3루수', 1], ['SS', '유격수', 1], ['OF', '외야수', 3], ['DH', '지명타자', 1]], mg: [['P', 6], ['C', 1], ['I', 3], ['O', 2], ['', 1]], cand: 30, vote: 12, fin: 7 };
  const AS_KO = { D: '드림 올스타', N: '나눔 올스타' }, asSide = t => AS.dream.indexOf(t) >= 0 ? 'D' : 'N';
  function asMake(st, lg) {
    const cur = lg.cur, R = rng(st, 'asg|' + lg.year), W = {}, pro = lg === st.lg, out = { y: lg.year, s: 1, D: { c: {}, m: [] }, N: { c: {}, m: [] } };
    const S1 = M.leagueSummary(lg, false).stats; for (const r of S1.bat) W['b' + r.n + r.t] = r.war; for (const r of S1.pit) W['p' + r.n + r.t] = r.war;
    const all = { D: [], N: [] };
    for (const t of lg.teams) {
      const pop = 0.85 + R() * 0.35, L = t.roster.filter(id => id !== 'ME' && lg.players[id]).map(id => ({ id, p: lg.players[id], s: cur.stats[id] }));
      if (pro && t.id === lg.my && st.lvl === 'kbo' && cur.stats.ME) L.push({ id: 'ME', p: { name: st.me.name, pos: st.me.pos, r: st.me.r }, s: cur.stats.ME });
      const rows = L.filter(x => x.s && (isP(x.p.pos) ? x.s.p.outs >= 45 : x.s.b.PA >= 100)).map(x => { const pit = isP(x.p.pos), war = W[(pit ? 'p' : 'b') + x.p.name + t.id] || 0; return { id: x.id, n: x.p.name, t: t.id, pos: x.p.pos, pop, sv: x.s.p.SV || 0, v: war * 12 * (x.p.pos === 'RP' ? 2 : 1) + M.dispOvr(x.p.r, x.p.pos) * 0.5 }; }).sort((a, b) => b.v - a.v);
      const used = new Set(), take = (g, f, k) => rows.filter(x => !used.has(x.id) && f(x)).slice(0, k).forEach(x => { used.add(x.id); (out[asSide(t.id)].c[g] || (out[asSide(t.id)].c[g] = [])).push(x); });
      const cl = rows.filter(x => x.pos === 'RP').sort((a, b) => b.sv - a.sv)[0]; take('SP', x => x.pos === 'SP', 1); if (cl) take('CL', x => x === cl, 1); take('MR', x => x.pos === 'RP', 1);
      for (const g of ['C', '1B', '2B', '3B', 'SS']) take(g, x => x.pos === g, 1); take('OF', x => /^(LF|CF|RF|OF)$/.test(x.pos), 3); take('DH', x => x.pos === 'DH', 1); if (!(out[asSide(t.id)].c.DH || []).some(x => x.t === t.id)) take('DH', x => !isP(x.pos), 1);
      all[asSide(t.id)].push(...rows);
    }
    for (const sd of ['D', 'N']) {
      const win = new Set(), slim = x => [x.id, x.n, x.t, x.pos, x.fan || 0, x.ply || 0, x.tot || 0, x.win ? 1 : 0];
      for (const [g, , k] of AS.g) {
        const L = out[sd].c[g] || []; for (const x of L) { const b = clamp((x.v - 25) / 45, 0.05, 1); x.fan = Math.round((0.15 + b * 0.85 + R() * 0.3 + (x.id === 'ME' ? (st.fan || 0) / 400 : 0)) * x.pop * 1200000); x.ply = Math.round((b * 0.8 + R() * 0.3) * 170); }
        const sf = L.reduce((a, x) => a + x.fan, 0) || 1, sp = L.reduce((a, x) => a + x.ply, 0) || 1; for (const x of L) x.tot = r1((x.fan / sf * 70 + x.ply / sp * 30)); L.sort((a, b) => b.tot - a.tot || (a.id < b.id ? -1 : 1)); L.slice(0, k).forEach(x => { x.win = 1; win.add(x.id); }); out[sd].c[g] = L.map(slim);
      }
      const rest = all[sd].filter(x => !win.has(x.id)).sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1)), got = new Set(), m = [];
      for (const [g, k] of AS.mg) { let c = 0; for (const x of rest) { if (c >= k) break; if (got.has(x.id) || (g && grpOf(x.pos) !== g)) continue; got.add(x.id); m.push(x); c++; } }
      out[sd].m = m.map(x => [x.id, x.n, x.t, x.pos]);
    }
    return out;
  }
  function asTxt(A, sd) {   // 최종 명단 글
    const nm = x => `${x[1]}(${plgName({ teams: GAME_DATA.teams }, x[2])})`;
    return `■ ${AS_KO[sd]}\n· 투표 선발: ${AS.g.map(([g, n]) => { const w = (A[sd].c[g] || []).filter(x => x[7]); return w.length ? `${n} ${w.map(nm).join(', ')}` : ''; }).filter(Boolean).join(' · ')}\n· 감독 추천: ${A[sd].m.map(nm).join(', ')}`;
  }
  const asMe = A => { for (const sd of ['D', 'N']) { for (const g in A[sd].c) { const x = A[sd].c[g].find(q => q[0] === 'ME'); if (x) return { sd, g, x, how: x[7] ? 'vote' : A[sd].m.some(q => q[0] === 'ME') ? 'mgr' : '' }; } if (A[sd].m.some(q => q[0] === 'ME')) return { sd, how: 'mgr' }; } return null; };
  function asDaily(st) {
    const lg = st.lg, y = lg.year; if (st.asb === y) return; const d = asDate(st); if (st.date < addDays(d, -AS.cand) || lg.cur.day < 20) return;
    let A = st.as && st.as.y === y ? st.as : null;
    const gk = g => (AS.g.find(x => x[0] === g) || [])[1] || g;
    if (!A) { A = st.as = asMake(st, lg); const me = asMe(A); mail(st, { cat: '리그', from: 'KBO', title: `🗳 ${y} 올스타 후보 발표 — 팬투표 시작`, body: `구단마다 포지션별로 추천한 후보가 나왔다. 팬투표와 선수단 투표로 양 팀 12명씩을 뽑는다.\n${mdTxt(addDays(d, -AS.vote))} 투표 결과 · ${mdTxt(addDays(d, -AS.fin))} 감독 추천과 최종 명단 · ${mdTxt(d)} 올스타전.${me && me.x ? `\n\n⭐ 나도 ${AS_KO[me.sd]} ${gk(me.g)} 후보에 올랐다!` : ''}`, act: 'l-asg' }, true); return; }
    if (A.s === 1 && st.date >= addDays(d, -AS.vote)) {
      A.s = 2; const top = ['D', 'N'].map(sd => Object.values(A[sd].c).flat().sort((a, b) => b[4] - a[4])[0]).filter(Boolean).sort((a, b) => b[4] - a[4])[0], me = asMe(A);
      mail(st, { cat: '리그', from: 'KBO', title: `🗳 ${y} 올스타 투표 결과${top ? ` — 최다 득표 ${top[1]} ${top[4].toLocaleString()}표` : ''}`, body: ['D', 'N'].map(sd => `■ ${AS_KO[sd]} 투표 선발\n${AS.g.map(([g, n]) => { const w = (A[sd].c[g] || []).filter(x => x[7]); return w.length ? `${n}: ${w.map(x => `${x[1]}(${tName(st, x[2])}) ${x[4].toLocaleString()}표`).join(', ')}` : ''; }).filter(Boolean).join('\n')}`).join('\n\n') + (me && me.x ? `\n\n나: ${gk(me.g)} ${me.x[4].toLocaleString()}표 · 총점 ${me.x[6]} — ${me.x[7] ? '투표로 뽑혔다!' : '투표 선발은 놓쳤다. 감독 추천이 남아 있다.'}` : ''), act: 'l-asg' }, true); return;
    }
    if (A.s === 2 && st.date >= addDays(d, -AS.fin)) {
      A.s = 3; const me = asMe(A), on = me && me.how; mail(st, { cat: '리그', from: 'KBO', title: `⭐ ${y} 올스타 최종 명단 — 드림 · 나눔`, body: `${asTxt(A, 'D')}\n\n${asTxt(A, 'N')}`, act: 'l-asg' }, true);
      if (on && !st.inj) nwPop(st, { ic: '⭐', k: 'ALL-STAR', t: '올스타 선정!', m: `${AS_KO[me.sd]} · ${me.how === 'vote' ? '팬투표' : '감독 추천'}` });
      if (on && !st.inj) { (st.awY || (st.awY = [])).push('올스타'); log(st, `${y} 올스타 선정 (${me.how === 'vote' ? '팬투표' : '감독 추천'})`); mail(st, { cat: '중요', from: 'KBO', title: `⭐ ${AS_KO[me.sd]}에 뽑혔다!`, body: `${me.how === 'vote' ? '팬과 선수단 투표로' : '감독 추천으로'} ${y} 올스타에 선정됐다. ${mdTxt(d)} 올스타전에 나갈까?\n\n· 나간다: 팬이 좋아한다 / 쉬는 날이 줄어 피로가 조금 쌓인다\n· 몸 관리로 사양한다: 피로를 던다 / 팬이 아쉬워한다`, need: { kind: 'asme', opts: [['play', '올스타전에 나간다'], ['rest', '몸 관리를 위해 사양한다']] } }, true); }
    }
  }
  function viewAsg(st) {
    const A = st.as; if (!A) return '<div class="l-wrap"><div class="panel">올스타 명단이 아직 없다.<button class="btn" data-act="l-asg-x">닫기</button></div></div>';
    const sd = UI.asS || 'D', X = A[sd], fin = A.s >= 3, vt = A.s >= 2, nm = x => x[0] === 'ME' ? `${esc(st.me.name)} (나)` : pn(x[0], x[1]), max = Math.max(1, ...Object.values(X.c).flat().map(x => x[4]));
    const roster = vt ? `<div class="panel"><h3>${fin ? '최종 명단' : '투표 선발 12명'}</h3>${AS.g.map(([g, n]) => (X.c[g] || []).filter(x => x[7]).map(x => `<div class="l-lurow${x[0] === 'ME' ? ' me' : ''}"><span class="l-lul">${n}</span><b>${nm(x)}</b> <span class="tiny muted">${esc(tName(st, x[2]))} · 투표 선발</span></div>`).join('')).join('')}${fin ? `<h4 style="margin:12px 0 4px">감독 추천 ${X.m.length}명</h4>${X.m.map(x => `<div class="l-lurow${x[0] === 'ME' ? ' me' : ''}"><span class="l-lul">${esc(POS_KO[x[3]] || x[3])}</span><b>${nm(x)}</b> <span class="tiny muted">${esc(tName(st, x[2]))}</span></div>`).join('')}` : ''}</div>` : '';
    const votes = `<div class="panel"><h3>${vt ? '투표 결과' : '구단 추천 후보'}</h3>${vt ? '<div class="tiny muted">총점 = 팬투표 70% + 선수단 투표 30%</div>' : '<div class="tiny muted">투표가 진행 중이다.</div>'}${AS.g.map(([g, n]) => `<h4 style="margin:12px 0 4px">${n}</h4>${(vt ? X.c[g] || [] : (X.c[g] || []).slice().sort((a, b) => a[1] < b[1] ? -1 : 1)).map(x => `<div class="l-asrow${vt && x[7] ? ' win' : ''}${x[0] === 'ME' ? ' me' : ''}"><div class="row"><b>${vt && x[7] ? '⭐ ' : ''}${nm(x)}</b><span class="tiny muted" style="margin-left:6px">${esc(tName(st, x[2]))}</span><span class="spacer"></span>${vt ? `<span class="tiny num">${x[4].toLocaleString()}표 · 선수단 ${x[5]} · <b>${x[6].toFixed(1)}</b></span>` : ''}</div>${vt ? `<div class="l-bar"><i style="width:${Math.round(x[4] / max * 100)}%"></i></div>` : ''}</div>`).join('')}`).join('')}</div>`;
    return `<div class="l-wrap"><div class="panel"><div class="row"><h3 style="margin:0">⭐ ${A.y} 올스타</h3><span class="spacer"></span><button class="l-link" data-act="l-asg-x">닫기 ✕</button></div><div class="seg l-lseg" style="margin-top:8px">${['D', 'N'].map(k => `<button class="${sd === k ? 'on' : ''}" data-act="l-ass" data-v="${k}">${AS_KO[k]}</button>`).join('')}</div><div class="tiny muted" style="margin-top:6px">${sd === 'D' ? '삼성 · 두산 · 롯데 · KT · SSG' : 'KIA · LG · 한화 · NC · 키움'}</div></div>${roster}${votes}</div>`;
  }
  // 시즌 결산: 퓨처스 부문별 1위 (12-3 계산을 퓨처스 기록에)
  function futSeasonEnd(st) {
    if (!futOn(st) || !st.lg.cur.fut.stats.ME) return;
    const lg = st.lg, G = futSeasonG(st), B = futLeaders(st, futAll(st, 'y' + lg.year, tid => futG(lg, tid)), G), won = Object.keys(B).filter(k => B[k].list[0] && B[k].list[0].me);
    const txt = Object.keys(B).map(k => `${k} ${B[k].list[0] ? `${B[k].list[0].name}(${tName(st, B[k].list[0].t)}) ${B[k].txt(B[k].list[0])}` : '-'}`).join(' · ');
    if (won.length) { for (const k of won) (st.futAw || (st.futAw = [])).push(`${lg.year} 퓨처스 ${k}`); mail(st, { cat: '시상', from: 'KBO', title: `🌱 ${lg.year} 퓨처스 ${won.join('·')}`, body: `퓨처스리그 부문 1위.\n${txt}` }, true); log(st, `${lg.year} 퓨처스 ${won.join('·')}`); }
    else mail(st, { cat: '리그', from: 'KBO', title: `${lg.year} 퓨처스 부문별 1위`, body: txt }, true);
  }
  // ---------- 35-1 예상 기록 · 35-2 세이버메트릭스 [추가방안4] ----------
  // 실제 경기 기록(박스스코어)에서 낼 수 있는 값만 계산한다. 엔진이 남기지 않는 값은 '기록 수집 전'으로 두고 추정하지 않는다.
  const REC = { regPA: 3.1, regIP: 1, games: 144, hit2k: 2000, keepY: 40, fa: [1, 3] };   // 규정타석 경기×3.1 · 규정이닝 경기×1 (KBO) · 144경기 환산 · 같은 포지션 FA 예정 1명 이하 유리 / 4명 이상 경쟁 [기본값 M9]
  const RB = ['PA', 'AB', 'H', 'D', 'T', 'HR', 'BB', 'K', 'SB', 'CS', 'RBI', 'G'], RP = ['outs', 'BF', 'H', 'ER', 'BB', 'K', 'HR', 'G', 'GS', 'W', 'L', 'SV'];
  const recPack = s => [RB.map(k => s.b[k] || 0), RP.map(k => s.p[k] || 0)];
  const recUnpack = a => { const s = T.emptyStat(); if (a) { RB.forEach((k, i) => s.b[k] = a[0][i]); RP.forEach((k, i) => s.p[k] = a[1][i]); } return s; };
  const recAdd = (o, k, g) => { const s = recUnpack(o[k]); addStat(s, g); o[k] = recPack(s); };
  // 1군 경기 하나 뒤 (정규시즌): 홈·원정 · 월별 · 타순별 · 선발/구원
  function recGame(st, kb, box) {
    if (!kb || !box) return;
    const lg = st.lg, y = lg.year, S1 = st.spl && st.spl.y === y ? st.spl : (st.spl = { y, ha: {}, mo: {}, ord: {}, role: {} });
    const home = box.h === lg.my ? '홈' : '원정'; recAdd(S1.ha, home, kb); recAdd(S1.mo, +st.date.slice(5, 7) + '월', kb);
    if (kb.b.PA) { const i = (lg.lineup && lg.lineup.bat || []).findIndex(x => x.id === 'ME'); recAdd(S1.ord, st.use && st.use.start && i >= 0 ? String(i + 1) : '교체', kb); }
    if (kb.p.G) recAdd(S1.role, kb.p.GS ? '선발' : '구원', kb);
  }
  function recSeasonEnd(st) { const S1 = st.spl; if (!S1 || S1.y !== st.lg.year) return; const H = st.splH || (st.splH = []); H.push(S1); if (H.length > REC.keepY) H.shift(); st.spl = null; }
  // 리그 상수 (그 시즌 1군 전체 기록에서)
  function recLeague(lg) {
    const all = Object.values(lg.cur.stats || {}), b = T.emptyStat().b, p = T.emptyStat().p;
    for (const s of all) { for (const k in b) b[k] += s.b[k] || 0; for (const k in p) p[k] += s.p[k] || 0; }
    const obp = (b.H + b.BB) / Math.max(1, b.PA), slg = (b.H + b.D + 2 * b.T + 3 * b.HR) / Math.max(1, b.AB), era = p.ER * 27 / Math.max(1, p.outs), ip = p.outs / 3 || 1;
    return { obp, slg, era, cFIP: era - (13 * p.HR + 3 * p.BB - 2 * p.K) / ip, lw: S.lgWOBA(all.map(s => s.b)) };
  }
  let recWarC = null;   // 화면용 캐시 (저장 안 함)
  function recWar(st) {
    const lg = st.lg, k = (st.lid || st.seed) + '|' + lg.year + '|' + lg.cur.day + '|' + st.date; if (recWarC && recWarC.k === k) return recWarC.v;
    let v = { b: null, p: null }; try { const sum = M.leagueSummary(lg, false), f = r => r.n === st.me.name && r.t === lg.my; const rb = (sum.stats.bat || []).find(f), rp = (sum.stats.pit || []).find(f); v = { b: rb && rb.war != null ? rb.war : null, p: rp && rp.war != null ? rp.war : null }; } catch (e) { }
    recWarC = { k, v }; return v;
  }
  const f3 = v => isFinite(v) ? v.toFixed(3).replace(/^0/, '').replace(/^-0/, '-') : '-';
  const f2 = v => isFinite(v) ? v.toFixed(2) : '-';
  const pct = v => isFinite(v) ? (v * 100).toFixed(1) + '%' : '-';
  function recBat(b, L) {
    if (!b.PA) return null;
    const obp = (b.H + b.BB) / b.PA, slg = (b.H + b.D + 2 * b.T + 3 * b.HR) / Math.max(1, b.AB), avg = b.H / Math.max(1, b.AB);
    const bip = b.AB - b.K - b.HR;
    return { 타율: f3(avg), 출루율: f3(obp), 장타율: f3(slg), OPS: f3(obp + slg), 'OPS+': L ? Math.round(100 * (obp / L.obp + slg / L.slg - 1)) : '-', 'wRC+': L && L.lw ? S.wRCp(b, L.lw) : '-', 가중출루율: f3(S.wOBA(b)), 순장타율: f3(slg - avg), '인플레이 타율': bip > 0 ? f3((b.H - b.HR) / bip) : '-', '볼넷 비율': pct(b.BB / b.PA), '삼진 비율': pct(b.K / b.PA), '볼넷/삼진': b.K ? f2(b.BB / b.K) : '-' };
  }
  function recPit(p, L) {
    if (!p.outs) return null;
    const ip = p.outs / 3, era = p.ER * 9 / ip;
    return { 평균자책: f2(era), '이닝당 출루': f2((p.H + p.BB) / ip), '수비무관 자책': L ? f2((13 * p.HR + 3 * p.BB - 2 * p.K) / ip + L.cFIP) : '-', '조정 평균자책': L && era > 0 ? Math.round(100 * L.era / era) : '-', '9이닝당 삼진': f2(p.K * 9 / ip), '9이닝당 볼넷': f2(p.BB * 9 / ip), '9이닝당 홈런': f2(p.HR * 9 / ip), '삼진−볼넷 비율': p.BF ? pct((p.K - p.BB) / p.BF) : '-', '피안타율': p.BF - p.BB > 0 ? f3(p.H / (p.BF - p.BB)) : '-' };
  }
  const recGrid = o => o ? `<div class="l-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,1fr));gap:4px;margin-top:4px">${Object.entries(o).map(([k, v]) => `<div><div class="tiny muted">${esc(k)}</div><b>${esc(String(v))}</b></div>`).join('')}</div>` : '';
  const recRows = (o, pit, sortK) => { const ks = Object.keys(o || {}).sort(sortK); return ks.length ? ks.map(k => { const s = recUnpack(o[k]); return `<div class="tiny">${esc(k)} · ${esc(pit ? (s.p.outs ? `${s.p.G}경기 ${Math.floor(s.p.outs / 3)}.${s.p.outs % 3}이닝 ERA ${f2(s.p.ER * 27 / s.p.outs)} WHIP ${f2((s.p.H + s.p.BB) / (s.p.outs / 3))}` : '-') : (s.b.PA ? `${s.b.PA}타석 ${avg3(s.b.H, s.b.AB)} / ${f3((s.b.H + s.b.BB) / s.b.PA)} / ${f3((s.b.H + s.b.D + 2 * s.b.T + 3 * s.b.HR) / Math.max(1, s.b.AB))} ${s.b.HR}홈런` : '-'))}</div>`; }).join('') : '<div class="tiny muted">아직 없음</div>'; };
  const REC_NA = { b: '득점권 · 좌투/우투 상대 · 구종별 타율 · 타구 방향', p: '구종별 구사율·헛스윙률 · 평균/최고 구속 · 이닝별 구속 · 투구 수 구간별 · 타순 바퀴별 · 피OPS(허용 장타 종류)', f: '수비 이닝 · 수비율 · 실책 유형 · 도루 저지율 · 외야 보살 · 병살 처리 · 추가 진루' };
  // 누적 기록 칸 (상세 기록 위쪽): 모두 한국어
  const recCntB = b => b.PA ? { 경기: b.G || 0, 타석: b.PA, 타수: b.AB, 안타: b.H, '2루타': b.D, '3루타': b.T, 홈런: b.HR, 타점: b.RBI, 득점: b.R || 0, 볼넷: b.BB, 삼진: b.K, 도루: b.SB || 0, '도루 실패': b.CS || 0 } : null;
  const recCntP = p => p.outs || p.G ? { 경기: p.G, 선발: p.GS || 0, 이닝: ipTxt(p.outs), 승: p.W || 0, 패: p.L || 0, 세이브: p.SV || 0, 홀드: p.HLD || 0, 탈삼진: p.K, 볼넷: p.BB, 피안타: p.H, 피홈런: p.HR, 자책점: p.ER } : null;
  function recPanel(st, scope) {   // scope: y = 이번 시즌 · all = 1군 통산
    if (st.phase !== 'pro' || !st.lg) return '';
    const lg = st.lg, s = lg.cur.stats.ME, pit = isP(st.me.pos), W = recWar(st);
    if (scope === 'all') {
      const tot = careerTot(st), cb = recBat(tot.b, null), cp = recPit(tot.p, null); let war = 0, wn = 0, ws = 0, on = 0, os = 0, en = 0, es = 0;
      for (const h of st.hist) { if (h.rb) war += h.rb.war || 0; if (h.rp) war += h.rp.war || 0; const x = h.adj; if (x && x.pa) { if (x.wrc != null) { wn += x.pa; ws += x.wrc * x.pa; } if (x.ops != null) { on += x.pa; os += x.ops * x.pa; } } if (x && x.outs && x.era != null) { en += x.outs; es += x.era * x.outs; } }
      if (s && !st.hist.some(h => h.year === lg.year)) { war += (W.b || 0) + (W.p || 0); const L = recLeague(lg), b1 = recBat(s.b, L), p1 = recPit(s.p, L); if (b1 && s.b.PA) { if (b1['wRC+'] !== '-') { wn += s.b.PA; ws += b1['wRC+'] * s.b.PA; } on += s.b.PA; os += b1['OPS+'] * s.b.PA; } if (p1 && p1['조정 평균자책'] !== '-') { en += s.p.outs; es += p1['조정 평균자책'] * s.p.outs; } }
      if (cb) { cb['wRC+'] = wn ? Math.round(ws / wn) : '-'; cb['OPS+'] = on ? Math.round(os / on) : '-'; } if (cp) { cp['조정 평균자책'] = en ? Math.round(es / en) : '-'; delete cp['수비무관 자책']; }
      const gb = cb ? recGrid(recCntB(tot.b)) + recGrid(cb) : '', gp = cp ? recGrid(recCntP(tot.p)) + recGrid(cp) : '';
      return `<div class="panel small"><h3>📊 통산 상세 기록 · 1군</h3>${cb || cp ? `<div class="l-warbox">통산 WAR <b>${war.toFixed(1)}</b></div>${pit ? gp + gb : gb + gp}${on || wn || en ? '<div class="tiny muted" style="margin-top:4px">OPS+ · wRC+ · 조정 평균자책은 이 기록을 모으기 시작한 시즌부터 평균 낸 값이다.</div>' : ''}` : '<div class="tiny muted">아직 1군 기록이 없다.</div>'}</div>`;
    }
    const L = recLeague(lg), S1 = st.spl && st.spl.y === lg.year ? st.spl : null, war = [W.b, W.p].filter(x => x != null).reduce((a, x) => a + x, 0);
    const sb = s ? recBat(s.b, L) : null, sp = s ? recPit(s.p, L) : null, pg = s && s.pg ? Object.entries(s.pg).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${POS_KO[k] || k} ${n}`).join(' · ') : '';
    const run = s && s.b.SB + s.b.CS ? `도루 ${s.b.SB}/${s.b.SB + s.b.CS} (${pct(s.b.SB / (s.b.SB + s.b.CS))})` : '', fs = lg.cur.fut && lg.cur.fut.stats.ME;
    const gb = sb ? recGrid(recCntB(s.b)) + recGrid(sb) : '', gp = sp ? recGrid(recCntP(s.p)) + recGrid(sp) : '';
    return `<div class="panel small"><h3>📊 ${lg.year} 시즌 상세 기록 · 1군</h3>
      ${!s || !(s.b.PA || s.p.outs) ? '<div class="tiny muted">올해 1군 기록이 아직 없다.</div>' : `<div class="l-warbox">WAR <b>${W.b == null && W.p == null ? '-' : war.toFixed(1)}</b></div>${pit ? gp + gb : gb + gp}<div class="tiny muted" style="margin-top:4px">리그 평균: 출루율 ${f3(L.obp)} · 장타율 ${f3(L.slg)} · 평균자책 ${f2(L.era)} (OPS+ · wRC+ 100 = 리그 평균)</div>`}
      ${fs && (fs.b.PA || fs.p.outs) ? `<div class="tiny" style="margin-top:4px">퓨처스: ${statLine(fs)}</div>` : ''}${pg || run ? `<div class="tiny" style="margin-top:4px">수비·주루: ${[pg ? '포지션별 출전 ' + pg : '', run].filter(Boolean).join(' · ')}</div>` : ''}
      <div style="margin-top:6px"><b>나눠 본 기록</b></div>${S1 ? `<div class="tiny muted">홈·원정</div>${recRows(S1.ha, pit)}<div class="tiny muted" style="margin-top:2px">월별</div>${recRows(S1.mo, pit, (a, b) => parseInt(a) - parseInt(b))}${pit ? `<div class="tiny muted" style="margin-top:2px">선발·구원</div>${recRows(S1.role, true)}` : `<div class="tiny muted" style="margin-top:2px">타순별</div>${recRows(S1.ord, false, (a, b) => (+a || 99) - (+b || 99))}`}` : '<div class="tiny muted">올해 1군 경기부터 모인다.</div>'}</div>`;
  }
  // 시즌 끝: 그해 리그 보정 기록을 적어 둔다 (통산 OPS+ · wRC+ 계산용)
  function recAdj(lg) { const s = lg.cur.stats.ME; if (!s || !(s.b.PA || s.p.outs)) return null; const L = recLeague(lg), b = recBat(s.b, L), p = recPit(s.p, L), n = v => typeof v === 'number' ? v : null; return { pa: s.b.PA, wrc: b ? n(b['wRC+']) : null, ops: b ? n(b['OPS+']) : null, outs: s.p.outs, era: p ? n(p['조정 평균자책']) : null }; }
  // 35-1 예상 기록
  function recProj(st) {
    const lg = st.lg, s = lg.cur.stats.ME, me = M.leagueStandings(lg).find(x => x.id === lg.my), G = me ? me.w + me.l + me.t : 0;
    if (!s || G < 10 || lg.cur.phase !== 'reg') return null;
    const k = REC.games / G, pit = isP(st.me.pos), W = recWar(st), war = (W.b || 0) + (W.p || 0);
    const rows = pit ? [['승', s.p.W], ['세이브', s.p.SV], ['탈삼진', s.p.K], ['이닝', Math.floor(s.p.outs / 3)], ['WAR', war]] : [['안타', s.b.H], ['홈런', s.b.HR], ['타점', s.b.RBI], ['도루', s.b.SB], ['WAR', war]];
    const best = key => { let m = 0; for (const h of st.hist) if (h.k && h.lv === '1군') { const v = key === 'WAR' ? ((h.rb && h.rb.war) || 0) + ((h.rp && h.rp.war) || 0) : key === '이닝' ? Math.floor((h.k.p.outs || 0) / 3) : { 안타: h.k.b.H, 홈런: h.k.b.HR, 타점: h.k.b.RBI, 도루: h.k.b.SB, 승: h.k.p.W, 세이브: h.k.p.SV, 탈삼진: h.k.p.K }[key] || 0; if (v > m) m = v; } return m; };
    const P = rows.map(([n, v]) => { const pr = n === 'WAR' ? Math.round(v * k * 10) / 10 : Math.round(v * k), b = best(n); return { n, v: n === 'WAR' ? v.toFixed(1) : v, pr, best: b, hi: b > 0 && pr > b }; });
    // 규정 도달 예상일
    const need = pit ? REC.regIP * REC.games * 3 : REC.regPA * REC.games, have = pit ? s.p.outs : s.b.PA, per = have / G;
    let regDay = have >= need ? '이미 도달' : null;
    if (!regDay && per > 0) { const L0 = schedList(st).filter(x => x.date > st.date && !x.post); let c = have; for (const x of L0) { c += per; if (c >= need) { regDay = mdTxt(x.date); break; } } if (!regDay) regDay = '이 페이스로는 못 미친다'; }
    // 연봉 · FA · 2,000안타 · 명전
    const form = yearForm(st), cur = salOf(st, lg.year) || B.money.minSal, sal = Math.max(B.money.minSal, Math.round(cur * (1 + (form - 50) / 100)));
    const fn = faSeasons(st), fneed = faNeed(st), faLeft = Math.max(0, Math.round((fneed - fn) * 10) / 10);
    let faV = null; try { faV = faBase(faVal(st)); } catch (e) { }
    const tot = careerTot(st), h0 = tot.b.H + s.b.H, hPr = Math.round(s.b.H * k), toGo = REC.hit2k - (tot.b.H + hPr), hSeasons = !pit && hPr > 0 ? (h0 >= REC.hit2k ? 0 : Math.ceil(Math.max(0, toGo) / hPr)) : null;
    let hof = null; try { const C = careerSum(st); hof = `${C.G.filter(g => g[2]).length}/${HOF.need}`; } catch (e) { }
    return { G, P, reg: regDay, sal, cur, form, faLeft, faV, hSeasons, h0, hof };
  }
  function projPanel(st) {
    if (st.phase !== 'pro' || !st.lg) return '';
    const R = recProj(st); if (!R) return '';
    return `<div class="panel small"><h3>📈 예상 기록 · 팀 ${R.G}경기 기준</h3><div class="tiny muted">환산 = 현재 ÷ 팀 경기 수 × ${REC.games}</div>
      <table class="lg" style="margin-top:4px"><tr><th>기록</th><th>현재</th><th>${REC.games}경기 환산</th><th>커리어 하이</th></tr>${R.P.map(x => `<tr><td>${x.n}</td><td>${x.v}</td><td><b>${x.pr}</b></td><td>${x.best || '-'}${x.hi ? ' <span class="l-chip">경신 페이스</span>' : ''}</td></tr>`).join('')}</table>
      <div class="tiny" style="margin-top:4px">규정${isP(st.me.pos) ? '이닝' : '타석'} 도달 예상: ${esc(R.reg)}</div>
      <div class="tiny">이 폼(${R.form})이면 내년 연봉 제안 약 ${wonTxt(R.sal)} (올해 ${wonTxt(R.cur)}, ${R.sal >= R.cur ? '+' : ''}${Math.round((R.sal / R.cur - 1) * 100)}%)</div>
      <div class="tiny">FA 자격까지 ${R.faLeft}시즌${R.faV ? ` · 지금 FA 시장 기준연봉 ${wonTxt(R.faV)}` : ''}</div>
      ${R.hSeasons != null ? `<div class="tiny">통산 ${REC.hit2k.toLocaleString()}안타: 지금 ${R.h0}개${R.hSeasons ? ` · 이 페이스로 약 ${R.hSeasons}시즌 더` : ' · 달성'}</div>` : ''}
      ${R.hof ? `<div class="tiny">명예의 전당 조건 ${R.hof}</div>` : ''}</div>`;
  }
  // 에이전트 전반기 리포트 (올스타 브레이크)
  function recHalfReport(st) {
    const R = recProj(st); if (!R) return;
    const g = grpOf(st.me.pos); let n = 0; try { n = faAi(st).filter(x => grpOf(x.pos) === g).length; } catch (e) { }
    const pc = Math.round((R.sal / R.cur - 1) * 100), lo = pc - 10, hi = pc + 10;
    const mk = n <= REC.fa[0] ? `특히 올해는 같은 포지션에서 FA로 풀리는 선수가 ${n ? '한 명뿐이라' : '없어서'} 시장 상황도 유리해.` : n >= REC.fa[1] + 1 ? `다만 같은 포지션 FA 예정자가 ${n}명이라 시장 경쟁은 있을 거야.` : `같은 포지션 FA 예정자는 ${n}명, 시장은 보통이야.`;
    const hiP = R.P.filter(x => x.hi).map(x => x.n);
    mail(st, { cat: '중요', from: `에이전트 (${AGT[agentOf(st).t].n})`, title: '📈 전반기 리포트', body: `현재 성적을 유지한다면 시즌 종료 후 연봉이 약 ${lo >= 0 ? `${lo}~${hi}% 인상` : hi <= 0 ? `${-hi}~${-lo}% 삭감` : `${-lo}% 삭감~${hi}% 인상 사이에서 조정`}될 것으로 예상돼 (폼 ${R.form}). ${mk}\n144경기 환산: ${R.P.map(x => `${x.n} ${x.pr}`).join(' · ')}${hiP.length ? `\n커리어 하이 페이스: ${hiP.join(', ')}` : ''}\n규정${isP(st.me.pos) ? '이닝' : '타석'}: ${R.reg}` }, true);
  }
  // ---------- 32-2 선수단 계층과 라커룸 [추가방안4] ----------
  // 경기력 계층과 선수단 신뢰(리더십)는 따로 본다. 새 구단에서는 신뢰가 낮게 시작한다(고액 FA도 바로 신뢰를 얻지 않는다).
  // 계층 판정 기준·선택별 수치는 원문 [미정] → [기본값 M9]
  const LK = { start: 30, home: 45, week: 0.5, cap: 80, gap: 14, p: 0.35, capt: 50, vice: 60, lose: 7 };   // 새 구단 30 · 입단 구단(신인) 45 · 시즌 중 주 +0.5(최대 80) · 사건 사이 최소 14일 · 주 확률 0.35 · 주장 조건 신뢰 50 · 부주장 60 · 7연패 선수단 회의
  const lkOf = st => { const lg = st.lg; let L = st.lk; if (!L || L.team !== lg.my) { const keep = L && L.team === lg.my; L = st.lk = { team: lg.my, v: st.proYear <= 1 ? LK.home : LK.start, from: L ? st.date : lkJoin(st), log: [], ev: {}, last: null }; if (!st.lkV) { st.lkV = 1; const n = st.hist.filter(h => h.k && h.team === tName(st, lg.my) && h.year < lg.year).length; L.v = Math.min(LK.cap, L.v + n * LK.week * 26); }   // 예전 세이브: 함께 지낸 시즌만큼 (주 +0.5 × 26주)
      else if (!keep && st.proYear > 1) L.log.unshift(`${st.date} ${tName(st, lg.my)} 합류 — 선수단 신뢰는 새로 쌓는다`); } return L; };
  // 예전 세이브: 지금 구단에서 이어 뛴 시즌의 첫해로 합류일을 잡는다
  function lkJoin(st) { const nm = tName(st, st.lg.my), H = st.hist.filter(h => h.k); let y = null; for (let i = H.length - 1; i >= 0 && H[i].team === nm; i--) y = H[i].year; const ent = (st.log || []).filter(x => x.txt.indexOf(nm + " 입단") >= 0).pop(); return y == null ? ((ent && ent.date) || st.firstReg || st.date) : y === (H[0] && H[0].year) && st.firstReg ? st.firstReg : ymd(y, 3, 1); }
  function lkAdd(st, d, why) { const L = lkOf(st), v0 = L.v; L.v = clamp(Math.round((L.v + d) * 10) / 10, 0, 100); if (why) { L.log.unshift(`${st.date} ${why} (${d > 0 ? '+' : ''}${d})`); if (L.log.length > 30) L.log.length = 30; } return L.v - v0; }
  const LK_TIER = ['육성 선수', '신인', '백업 선수', '로테이션 선수', '주전 선수', '핵심 선수', '스타 선수'];
  // 경기력 계층 (선수단 리더 · 프랜차이즈 스타는 따로 붙는 표시)
  function lkTier(st) {
    const me = st.me, lg = st.lg, L = st.st10 || [], n = L.filter(Boolean).length, pit = isP(me.pos);
    if (st.draft && st.draft.dev && !st.draft.reg) return '육성 선수';
    const last = st.hist.filter(h => h.lv === '1군' && h.k).slice(-3), war = last.length ? ((last[last.length - 1].rb || {}).war || 0) + ((last[last.length - 1].rp || {}).war || 0) : 0;
    const big = (lg.hist || []).slice(-3).some(h => { const a = M.awardsOf(h.awards, 'ME'); return a.some(x => /MVP|골든글러브|올해의 투수/.test(String(x))); });
    const reg = st.lvl === 'kbo' && (pit ? compare(st, slotOf(me.pos)).diff >= 0 || !!st.grant : n >= 7 || (!!st.grant && !st.grant.part));
    const base = st.lvl !== 'kbo' ? '백업 선수' : reg ? '주전 선수' : (pit ? false : n >= 4) || (st.grant && st.grant.part) ? '로테이션 선수' : '백업 선수';
    if (base === '주전 선수' && war >= 3) return big ? '스타 선수' : '핵심 선수';
    if (st.proYear <= 1 && base !== '주전 선수') return '신인';
    return base;
  }
  function lkBadges(st) { const L = lkOf(st), out = []; if (st.captain && (st.captainT || st.lg.my) === st.lg.my) out.push('주장'); else if (L.vice) out.push('부주장'); if (L.v >= 70 && st.proYear >= 6) out.push('선수단 리더'); if (st.franchise) out.push('프랜차이즈 스타'); if (st.mentor) out.push('멘토'); return out; }
  // 우리 팀 주장 (내가 아니면 가장 오래 뛴 베테랑 — 나이·능력 순)
  function lkCaptain(st) { const lg = st.lg, R = myTeam(st).roster.map(id => lg.players[id]).filter(p => p && !p.foreign).sort((a, b) => (b.age || 0) - (a.age || 0) || M.dispOvr(b.r, b.pos) - M.dispOvr(a.r, a.pos)); return R[0] || null; }
  const lkMate = (st, f, tag) => { const lg = st.lg, R = myTeam(st).roster.map(id => lg.players[id]).filter(p => p && f(p)); return R.length ? R[Math.floor(rng(st, 'lkm|' + tag + '|' + st.date)() * R.length)] : null; };
  // 매주 (1군 시즌 중)
  function lkWeek(st) {
    if (st.phase !== 'pro' || !st.lg || st.lg.cur.phase !== 'reg' || inSvc(st)) return;
    const lg = st.lg, L = lkOf(st), y = lg.year, R = rng(st, 'lk|' + st.date), d = mgT(st, lg.my), me = st.me;
    if (L.v < LK.cap) L.v = Math.min(LK.cap, Math.round((L.v + LK.week) * 10) / 10);   // 함께 지낸 시간
    if (st.lkFire) { const f = st.lkFire; st.lkFire = null; mail(st, { cat: '구단', from: '라커룸', title: '감독 경질 뒤 분위기', body: `감독이 바뀌고 선수단이 술렁인다. 대행 체제에서는 누구에게 기회가 갈지 아무도 모른다.\n${L.v >= 60 ? '고참들이 너를 찾아와 분위기를 잡아 달라고 했다.' : '아직 네가 나설 만큼 선수단 안에서 입지가 크지 않다.'}` }, true); if (L.v >= 60) lkAdd(st, 3, '경질 뒤 분위기 수습'); }
    if (d && d.streak <= -LK.lose && L.ev.meet !== y + '|' + Math.floor(lg.cur.day / 20)) { L.ev.meet = y + '|' + Math.floor(lg.cur.day / 20); const c = lkCaptain(st); mail(st, { cat: '구단', from: '라커룸', title: `선수단 자체 회의 (${-d.streak}연패)`, body: `경기 뒤 ${st.captain ? '네가 주장으로' : `주장 ${c ? c.name : ''}이(가)`} 선수단 회의를 열었다. 코칭스태프 없이 선수들끼리 "한 경기씩만 보자"고 이야기했다.` }, true); log(st, `${-d.streak}연패 뒤 선수단 자체 회의`); }
    // 부주장 · 주장
    if (!st.captain && !L.vice && L.v >= LK.vice && st.proYear >= 4 && L.ev.vice !== y) { L.ev.vice = y; L.vice = y; const c = lkCaptain(st); mail(st, { cat: '구단', from: mgrTitle(st), title: '🧢 부주장을 맡아 줘', body: `주장 ${c ? c.name : ''}을(를) 도와 선수단을 챙겨 달라. 후배들이 너를 잘 따른다.` }, true); log(st, `${y} 부주장 선임`); }
    if (L.last && dayDiff(L.last, st.date) < LK.gap) return;
    if (R() >= LK.p) return;
    const pick = (ks) => ks.find(k => k[1]());
    const opts = [
      ['welcome', () => st.proYear <= 1 && !L.ev.welcome],
      ['senior', () => st.proYear <= 3 && (L.ev.senior || 0) < y && R() < 0.5],
      ['meeting', () => !st.captain && d && (d.conf >= 40 || d.streak <= -4) && L.ev.meeting !== y],
      ['rival', () => { const c = compare(st, slotOf(me.pos)); return c.riv && Math.abs(c.diff) <= 3 && L.ev.rival !== y; }],
      ['foreign', () => L.ev.foreign !== y && !!lkMate(st, p => p.foreign, 'f') && R() < 0.4],
    ];
    const k = pick(opts); if (!k) return;
    L.last = st.date; const kind = k[0];
    if (kind === 'welcome') { L.ev.welcome = y; lkAdd(st, 5, '신인 환영식'); const c = lkCaptain(st); mail(st, { cat: '구단', from: '라커룸', title: '🎉 신인 환영식', body: `주장 ${c ? c.name : ''}이(가) 신인들을 한 명씩 소개했다. 노래 한 곡을 부르고 박수를 받았다. 이제 이 팀 사람이다.` }, true); log(st, '신인 환영식'); return; }
    if (kind === 'senior') { L.ev.senior = y; const s = lkMate(st, p => (p.age || 0) >= me.age + 6 && grpOf(p.pos) === grpOf(me.pos), 's') || lkCaptain(st); if (!s) return; mail(st, { cat: '구단', from: `선배 ${s.name}`, title: '쉬는 날 같이 훈련할래?', body: `"쉬는 날 아침에 개인 훈련 하는데 같이 나올래? ${isP(me.pos) ? '변화구 그립' : '타격 루틴'} 좀 보여 줄게."`, need: { kind: 'lk', ev: 'senior', who: s.name, sid: s.id, soft: true, exp: '답이 없으면 못 간 것으로 한다', opts: [['yes', '같이 하겠습니다'], ['no', '이번엔 쉬겠습니다']] }, due: addDays(st.date, 3) }); return; }
    if (kind === 'meeting') { L.ev.meeting = y; const c = lkCaptain(st); mail(st, { cat: '중요', from: `주장 ${c ? c.name : ''}`, title: '내일 선수단 미팅', body: `"요즘 감독님이 ${d && d.streak <= -4 ? '선수들 이야기를 잘 안 들으시는' : '젊은 선수들한테 기회를 너무 안 주시는'} 것 같다는 의견이 많아. 내일 선수단 미팅에서 이야기해 보려고 하는데 너도 그렇게 생각하냐?"`, need: { kind: 'lk', ev: 'meeting', who: c ? c.name : '', soft: true, exp: '답이 없으면 의견을 밝히지 않은 것으로 한다', opts: [['agree', '동의한다'], ['respect', '감독의 판단을 존중한다'], ['talk', '직접 감독과 이야기해 보자'], ['silent', '의견을 밝히지 않는다']] }, due: addDays(st.date, 2) }); return; }
    if (kind === 'rival') { L.ev.rival = y; const c = compare(st, slotOf(me.pos)); mail(st, { cat: '구단', from: '라커룸', title: `주전 경쟁: ${c.riv.name}`, body: `${jo(c.riv.name, '과', '와')} 주전 경쟁이 붙어 있다. 훈련장에서 둘 사이 공기가 차갑다는 말이 돈다.`, need: { kind: 'lk', ev: 'rival', who: c.riv.name, soft: true, exp: '답이 없으면 신경 쓰지 않은 것으로 한다', opts: [['talk', '먼저 말을 걸어 푼다'], ['fight', '실력으로만 보여 준다'], ['none', '신경 쓰지 않는다']] }, due: addDays(st.date, 3) }); return; }
    if (kind === 'foreign') { L.ev.foreign = y; const f = lkMate(st, p => p.foreign, 'f'); mail(st, { cat: '구단', from: '라커룸', title: `외국인 선수 ${f.name} 적응 문제`, body: `${f.name}이(가) 식사도 혼자 하고 말이 없다. 통역 말로는 한국 생활이 아직 힘들다고 한다.`, need: { kind: 'lk', ev: 'foreign', who: f.name, soft: true, exp: '답이 없으면 지나친 것으로 한다', opts: [['help', '식사에 데려간다'], ['none', '각자 알아서 한다']] }, due: addDays(st.date, 3) }); }
  }
  // 답 [기본값 M9]: 선수단 신뢰 / 감독 갈등(19-4) / 감독 신뢰(29-4)
  const LK_ANS = {
    senior: { yes: [3, 0, 0, '선배와 개인 훈련', '선배가 생각보다 더 꼼꼼히 봐 줬다.'], no: [0, 0, 0, '', '선배가 "다음에 하자"며 웃었다.'] },
    meeting: { agree: [4, 6, -2, '선수단 미팅 동조', '미팅에서 같은 의견을 냈다. 동료들은 고마워했지만 감독실 분위기는 싸늘해졌다.'], respect: [-3, 0, 2, '감독 판단 존중', '감독의 판단을 따르자고 했다. 몇몇 동료는 서운해했다.'], talk: [2, -5, 1, '감독과 직접 대화 제안', '주장과 함께 감독실을 찾았다. 감독이 고개를 끄덕였다.'], silent: [0, 0, 0, '', '아무 말도 하지 않았다.'] },
    rival: { talk: [2, 0, 0, '경쟁자와 먼저 화해', '커피 한 잔 하면서 풀었다. 경쟁은 그대로지만 어색하진 않다.'], fight: [-1, 0, 0, '경쟁자와 냉랭', '말 대신 훈련량을 늘렸다.'], none: [0, 0, 0, '', '신경 쓰지 않았다.'] },
    foreign: { help: [3, 0, 0, '외국인 동료 챙김', '고기를 사 줬다. 다음 날부터 먼저 인사를 한다.'], none: [0, 0, 0, '', ''] },
  };
  function lkAnswer(st, m, opt) {
    const A = (LK_ANS[m.need.ev] || {})[opt]; if (!A) return;
    if (m.need.ev === 'senior' && opt === 'yes') lcMenSet(st, m);   // 35-8 스승을 넘어서
    const [lv, conf, tr, why, txt] = A;
    if (lv) lkAdd(st, lv, why);
    if (conf) mgConf(st, st.lg.my, conf, why);
    if (tr) trustAdd(st, 'lk' + m.need.ev, tr);
    if (txt) m.body += `\n\n— ${mdTxt(st.date)} —\n${txt}`;
    if (why) log(st, `라커룸: ${why}`);
  }
  function lkPanel(st) {
    if (st.phase !== 'pro' || !st.lg) return '';
    const L = lkOf(st), B = lkBadges(st), tier = lkTier(st), c = lkCaptain(st);
    return `<div class="panel small"><h3>🧑‍🤝‍🧑 선수단 · 라커룸</h3>
      <div class="row"><b>${esc(tier)}</b>${B.map(b => `<span class="l-chip" style="margin-left:4px">${esc(b)}</span>`).join('')}</div>
      <div class="row" style="margin-top:4px"><span class="tiny">선수단 신뢰</span><div class="l-bar" style="margin:0 6px"><i style="width:${L.v}%"></i></div><span class="tiny">${Math.round(L.v)}</span></div>
      <div class="tiny muted">경기력 계층과 선수단 신뢰는 따로 본다. ${tName(st, st.lg.my)} 합류 ${mdTxt(L.from)} · 주장 ${st.captain && (st.captainT || st.lg.my) === st.lg.my ? '나' : c ? esc(c.name) : '-'}</div>
      ${L.log.length ? `<div class="tiny" style="margin-top:4px">${L.log.slice(0, 5).map(esc).join('<br>')}</div>` : ''}</div>`;
  }
  // ---------- 33-3 시즌 목표 · 35-3 시즌 결산과 연말 특집 [추가방안4] ----------
  // 개인 목표(내가 정함) · 감독 목표(감독 신뢰) · 구단 목표(재계약 폼). 목표 달성에 크레딧은 주지 않는다(원문). 반영 정도는 원문 [미정] → [기본값 M9]
  const GOAL = { lv: { hi: 1.2, mid: 1.05, lo: 0.9 }, trust: [3, -2], form: [5, -3], sat: 4, keepY: 40 };
  const GL_LV = [['mid', '현실적으로 (지난 시즌 +5%)'], ['hi', '도전적으로 (+20%)'], ['lo', '보수적으로 (−10%)'], ['own', '내가 직접 정한다 (개수·기록)']];
  // 180차 (사용자 요청 17): 목표로 고를 수 있는 기록 [키, 이름, 단위, 방향, 입력 간격]
  const GLK = {
    B: [['G', '1군 출장', '경기', '', 1], ['AVG', '타율', '이상', 'ge', 0.001], ['H', '안타', '개', '', 1], ['HR', '홈런', '개', '', 1], ['RBI', '타점', '점', '', 1], ['R', '득점', '점', '', 1], ['SB', '도루', '개', '', 1], ['BB', '볼넷', '개', '', 1], ['OBP', '출루율', '이상', 'ge', 0.001], ['OPS', 'OPS', '이상', 'ge', 0.001], ['WAR', 'WAR', '이상', 'ge', 0.1]],
    P: [['PG', '1군 등판', '경기', '', 1], ['IP', '이닝', '이닝', '', 1], ['ERA', '평균자책점', '이하', 'le', 0.01], ['W', '승', '승', '', 1], ['K', '탈삼진', '개', '', 1], ['SV', '세이브', '개', '', 1], ['HLD', '홀드', '개', '', 1], ['WHIP', '이닝당 출루 허용', '이하', 'le', 0.01], ['WAR', 'WAR', '이상', 'ge', 0.1]],
  };
  function glDef(st, k) {   // 처음 값: 지난 1군 시즌 (없으면 신인 기준)
    const h = glBase(st), b = h && h.b, p = h && h.p, sp = slotOf(st.me.pos) === 'SP', ip = p ? p.outs / 3 : 0, D = { G: 40, AVG: .25, H: 40, HR: 3, RBI: 20, R: 20, SB: 3, BB: 15, OBP: .32, OPS: .7, WAR: 1, PG: sp ? 10 : 20, IP: sp ? 50 : 25, ERA: 4.5, W: 3, K: 20, SV: 1, HLD: 3, WHIP: 1.4 };
    if (!h) return D[k]; const ob = b.AB >= 100 ? (b.H + b.BB) / Math.max(1, b.PA) : null, sl = b.AB >= 100 ? (b.H + b.D + 2 * b.T + 3 * b.HR) / b.AB : null;
    const x = st.hist.filter(q => q.k && q.lv === '1군').slice(-1)[0], w = x ? ((x.rb && x.rb.war) || 0) + ((x.rp && x.rp.war) || 0) : 0;
    const V = { G: b.G, H: b.H, HR: b.HR, RBI: b.RBI, R: b.R, SB: b.SB, BB: b.BB, AVG: b.AB >= 100 ? b.H / b.AB : null, OBP: ob, OPS: ob != null ? ob + sl : null, PG: p.G, IP: Math.floor(ip), W: p.W, K: p.K, SV: p.SV, HLD: p.HLD, ERA: ip >= 20 ? p.ER * 9 / ip : null, WHIP: ip >= 20 ? (p.H + p.BB) / ip : null, WAR: w > 0 ? Math.round(w * 10) / 10 : null };
    return V[k] || D[k];
  }
  function glSheet(st, mid) {
    const pit = isP(st.me.pos), G0 = st.goal, A = G(); if (!G0 || st.phase !== 'pro') return; UI.glMid = mid;
    A.$modal.innerHTML = `<div class="overlay" data-act="l-close"><div class="sheet l-sheet"><h3>🎯 ${G0.y} 개인 목표 정하기</h3><div class="small muted">목표로 삼을 기록을 켜고 숫자를 적는다 (1~5개). 처음 숫자는 지난 1군 시즌 기록이다.</div>
      ${GLK[pit ? 'P' : 'B'].map(([k, n, u, , step]) => { const on = G0.P.find(g => g.k === k), v = on ? on.t : glDef(st, k), d = step >= 1 ? 0 : step === 0.1 ? 1 : step === 0.01 ? 2 : 3; return `<label class="row l-glrow"><input type="checkbox" data-gk="${k}" ${on ? 'checked' : ''}><span style="flex:1">${n}</span><input type="number" data-gv="${k}" step="${step}" min="0" value="${(+v).toFixed(d)}"><span class="tiny muted" style="width:34px">${u}</span></label>`; }).join('')}
      <div class="small" id="l-gl-err" style="color:var(--red)"></div><div class="row" style="gap:8px;margin-top:10px"><button class="btn block" data-act="l-close">취소</button><button class="btn go block" data-act="l-goal-ok">이 목표로 정한다</button></div></div></div>`;
  }
  function glCustom(st) {
    const R0 = G().$modal, P = [], err = t => { const e = R0.querySelector('#l-gl-err'); if (e) e.textContent = t; };
    for (const [k, n, u, dir, step] of GLK[isP(st.me.pos) ? 'P' : 'B']) {
      const c = R0.querySelector(`[data-gk="${k}"]`), i = R0.querySelector(`[data-gv="${k}"]`); if (!c || !c.checked) continue;
      const t = parseFloat(i.value); if (!(t > 0)) return err(`${n}: 0보다 큰 숫자를 적자`);
      P.push(Object.assign({ k, n, t: step >= 1 ? Math.round(t) : Math.round(t * 1000) / 1000, u }, dir ? { [dir]: 1, rate: 1 } : {}));
    }
    if (!P.length || P.length > 5) return err(P.length ? '목표는 5개까지 고를 수 있다' : '목표를 하나 이상 켜자');
    const m = UI.glMid && st.mail.find(x => x.id === UI.glMid), a0 = ansSnap(st); st.goal.P = P; st.goal.lvl = 'own'; R0.innerHTML = '';
    if (m && isNeed(m)) { answer(m.id, 'own'); UI.tab = 'home'; ansDone(st, m, a0, '내가 직접 정한다'); } else log(st, `${st.goal.y} 개인 목표를 고쳤다`);
    save(); rerender();
  }
  const rvOf = st => { const y = st.lg.year; if (!st.rv || st.rv.y !== y) st.rv = { y, ovr0: ovrD(st.me), cr: 0, best: null, mu0: Object.fromEntries(Object.entries(st.mu || {}).map(([k, x]) => [k, [x.PA, x.AB, x.H, x.HR, x.BB]])) }; return st.rv; };
  // 지난 1군 시즌 (없으면 신인 기준)
  function glBase(st) { const h = st.hist.filter(x => x.k && x.lv === '1군').slice(-1)[0]; return h ? h.k : null; }
  function glMake(st, lvl) {
    const pit = isP(st.me.pos), sp = slotOf(st.me.pos) === 'SP', b = glBase(st), f = GOAL.lv[lvl] || 1, R = v => Math.max(1, Math.round(v * f));
    const P = !pit ? [
      { k: 'G', n: '1군 출장', t: R(b ? b.b.G : 40), u: '경기' }, { k: 'HR', n: '홈런', t: R(b ? b.b.HR : 3), u: '개' },
      { k: 'AVG', n: '타율', t: Math.round(Math.min(.330, Math.max(.230, (b && b.b.AB >= 100 ? b.b.H / b.b.AB : .250) * (f > 1 ? 1.03 : f < 1 ? 0.97 : 1))) * 1000) / 1000, u: '이상', ge: 1, rate: 1 },
      { k: 'SB', n: '도루', t: R(b ? b.b.SB : 3), u: '개' }]
      : [{ k: 'PG', n: '1군 등판', t: R(b ? b.p.G : sp ? 10 : 20), u: '경기' }, { k: 'IP', n: '이닝', t: R(b ? b.p.outs / 3 : sp ? 50 : 25), u: '이닝' },
      { k: 'ERA', n: '평균자책점', t: Math.round(Math.max(2.2, Math.min(6, (b && b.p.outs >= 60 ? b.p.ER * 27 / b.p.outs : 5) * (f > 1 ? 0.92 : f < 1 ? 1.08 : 1))) * 100) / 100, u: '이하', le: 1, rate: 1 },
      { k: sp ? 'W' : 'K', n: sp ? '승' : '탈삼진', t: R(b ? (sp ? b.p.W : b.p.K) : sp ? 3 : 20), u: sp ? '승' : '개' }];
    const tier = lkTier(st), reg = /주전|핵심|스타/.test(tier);
    const Mg = !pit ? [{ k: 'G', n: '1군 출장', t: reg ? 110 : 60, u: '경기' }, { k: 'OBP', n: '출루율', t: reg ? .340 : .310, u: '이상', ge: 1, rate: 1 }]
      : sp ? [{ k: 'IP', n: '이닝', t: reg ? 140 : 70, u: '이닝' }, { k: 'ERA', n: '평균자책점', t: reg ? 4.5 : 5.0, u: '이하', le: 1, rate: 1 }] : [{ k: 'PG', n: '1군 등판', t: reg ? 55 : 35, u: '경기' }, { k: 'ERA', n: '평균자책점', t: reg ? 4.0 : 4.8, u: '이하', le: 1, rate: 1 }];
    const young = st.me.age <= 25, C = young ? [{ k: 'G1', n: '1군 경험', t: pit ? 20 : 50, u: '경기' }] : [{ k: 'WAR', n: 'WAR', t: reg ? 2.5 : 1, u: '이상', ge: 1, rate: 1 }];
    return { y: st.lg.year, lvl, tier, P, Mg, C, done: null };
  }
  // 현재값
  function glCur(st, k) {
    const s = st.lg.cur.stats.ME || T.emptyStat(), b = s.b, p = s.p;
    switch (k) {
      case 'H': return b.H; case 'RBI': return b.RBI; case 'R': return b.R; case 'BB': return b.BB; case 'SV': return p.SV; case 'HLD': return p.HLD; case 'WHIP': return p.outs ? (p.H + p.BB) * 3 / p.outs : null;
      case 'OPS': return b.AB ? (b.H + b.BB) / Math.max(1, b.PA) + (b.H + b.D + 2 * b.T + 3 * b.HR) / b.AB : null;
      case 'G': return b.G; case 'HR': return b.HR; case 'SB': return b.SB; case 'AVG': return b.AB ? b.H / b.AB : null; case 'OBP': return b.PA ? (b.H + b.BB) / b.PA : null;
      case 'PG': return p.G; case 'IP': return Math.floor(p.outs / 3); case 'ERA': return p.outs ? p.ER * 27 / p.outs : null; case 'W': return p.W; case 'K': return p.K;
      case 'G1': return Math.max(b.G, p.G); case 'WAR': { const W = recWar(st); return (W.b || 0) + (W.p || 0); }
    }
    return 0;
  }
  const glFmt = (g, v) => v == null ? '-' : g.k === 'AVG' || g.k === 'OBP' || g.k === 'OPS' ? f3(v) : g.k === 'ERA' || g.k === 'WHIP' ? f2(v) : g.k === 'WAR' ? v.toFixed(1) : String(v);
  function glState(st, g) { const v = glCur(st, g.k); if (v == null) return { v, ok: false, pct: 0 }; if (g.ge) return { v, ok: v >= g.t, pct: v >= g.t ? 100 : Math.round(v / g.t * 100) }; if (g.le) return { v, ok: v <= g.t, pct: v <= g.t ? 100 : Math.round(g.t / v * 100) }; return { v, ok: v >= g.t, pct: Math.min(100, Math.round(v / g.t * 100)) }; }
  // 새 시즌: 캠프 첫 면담에서 목표 협의
  function glStart(st) {
    if (st.phase !== 'pro' || (st.svc && st.date >= st.svc.from)) return;
    const y = st.lg.year; if (st.goal && st.goal.y === y) return;
    st.goal = glMake(st, 'mid'); rvOf(st);
    const G = st.goal, txt = a => a.map(g => `· ${g.n} ${g.k === 'AVG' || g.k === 'OBP' ? f3(g.t) : g.k === 'ERA' ? f2(g.t) : g.t}${g.u}`).join('\n');
    mail(st, { cat: '감독', from: `${tName(st, st.lg.my)} 코치`, title: `🎯 ${y} 시즌 목표 면담`, body: `캠프 첫 면담. 올해 목표를 정하자.\n\n[개인 목표 — 네가 정한다]\n${txt(G.P)}\n\n[감독 목표 — 기용과 보직 평가에 본다]\n${txt(G.Mg)}\n\n[구단 목표 — 재계약과 육성 평가에 본다]\n${txt(G.C)}\n\n개인 목표는 아래에서 높이를 고르거나, 홈런 몇 개·타율 얼마처럼 직접 정할 수 있다. 내 선수 탭에서 진행률을 본다.`, need: { kind: 'goal', soft: true, exp: '답이 없으면 현실적인 목표로 한다', opts: GL_LV.slice() }, due: addDays(st.date, 7) }, true);
  }
  function glAnswer(st, m, opt) { const G = st.goal; if (!G) return; if (opt !== 'own') { if (!GOAL.lv[opt]) return; const n = glMake(st, opt); G.P = n.P; G.lvl = opt; } m.body += `\n\n— 개인 목표: ${GL_LV.find(x => x[0] === opt)[1]} —\n${G.P.map(g => `· ${g.n} ${glFmt(g, g.t)}${g.u}`).join('\n')}`; log(st, `${G.y} 개인 목표: ${GL_LV.find(x => x[0] === opt)[1].split(' ')[0]}`); }
  function glPanel(st) {
    const G = st.goal; if (st.phase !== 'pro' || !G || G.y !== st.lg.year) return '';
    const sec = (t, a) => `<div style="margin-top:4px"><b>${t}</b>${a.map(g => { const s = glState(st, g); return `<div class="row"><span class="tiny" style="min-width:84px">${esc(g.n)}</span><div class="l-bar" style="margin:0 6px"><i style="width:${s.pct}%"></i></div><span class="tiny">${glFmt(g, s.v)} / ${glFmt(g, g.t)}${g.u} ${s.ok ? (g.rate ? '달성 중' : '✅') : s.pct + '%'}</span></div>`; }).join('')}</div>`;
    return `<div class="panel small"><h3>🎯 ${G.y} 시즌 목표</h3>${sec('개인 목표', G.P)}${st.lg.cur.phase === 'reg' && st.lg.cur.day === 0 ? '<button class="btn small" data-act="l-goal-ed">개인 목표 고치기 (개막 전까지)</button>' : ''}${sec('감독 목표', G.Mg)}${sec('구단 목표', G.C)}<div class="tiny muted" style="margin-top:4px">1군 기록 기준. 목표 달성에 크레딧은 없다 — 감독 신뢰·재계약·면담으로 이어진다.</div></div>`;
  }
  // 시즌 끝: 목표 평가
  function glEnd(st) {
    const G = st.goal; if (!G || G.y !== st.lg.year || G.done) return null;
    const ev = a => a.map(g => ({ n: g.n, t: glFmt(g, g.t) + g.u, v: glFmt(g, glState(st, g).v), ok: glState(st, g).ok }));
    const P = ev(G.P), Mg = ev(G.Mg), C = ev(G.C), mOk = Mg.every(x => x.ok), cOk = C.every(x => x.ok), pN = P.filter(x => x.ok).length;
    G.done = { P, Mg, C, mOk, cOk, pN };
    trustAdd(st, 'goal' + G.y, mOk ? GOAL.trust[0] : GOAL.trust[1]);
    st.goalForm = { y: G.y, v: cOk ? GOAL.form[0] : GOAL.form[1] };
    if (pN * 2 >= P.length) psyAdd(st, 'sat', GOAL.sat, 'goal' + G.y, `개인 목표 ${pN}/${P.length} 달성`);
    const H = st.goalH || (st.goalH = []); H.push({ y: G.y, lvl: G.lvl, P, Mg, C }); if (H.length > GOAL.keepY) H.shift();
    const tier = lkTier(st), nextRole = mOk ? (/주전|핵심|스타/.test(tier) ? '지금 역할을 굳힌다. 내년에도 같은 자리에서 시작한다.' : '내년 캠프에서 더 큰 역할로 시험해 보겠다.') : '내년에는 지금 자리부터 다시 증명해야 한다.';
    mail(st, { cat: '감독', from: mgrTitle(st), title: `🎯 ${G.y} 목표 점검 면담`, body: `감독 목표 ${mOk ? '달성' : '미달'}: ${Mg.map(x => `${x.n} ${x.v}/${x.t}`).join(' · ')}\n구단 목표 ${cOk ? '달성 — 재계약 평가에 반영' : '미달 — 재계약 평가에 반영'}: ${C.map(x => `${x.n} ${x.v}/${x.t}`).join(' · ')}\n개인 목표 ${pN}/${P.length}: ${P.map(x => `${x.n} ${x.v}/${x.t}${x.ok ? ' ✅' : ''}`).join(' · ')}\n\n${nextRole}` }, true);
    log(st, `${G.y} 시즌 목표: 감독 ${mOk ? '달성' : '미달'} · 구단 ${cOk ? '달성' : '미달'} · 개인 ${pN}/${P.length}`);
    return G.done;
  }
  // 경기마다: 올해의 명경기 후보
  function rvGame(st, g, box, lv) {
    if (!g || st.phase !== 'pro') return; const R0 = rvOf(st), v = hwVal(g) + (box && box.win === st.lg.my ? 0.5 : 0) + (lv === 'post' ? 1 : 0);
    if (!R0.best || v > R0.best.v) { const me0 = box ? (box.a === st.lg.my ? 0 : 1) : 0; R0.best = { v: Math.round(v * 10) / 10, date: st.date, lv, opp: box ? tName(st, me0 ? box.a : box.h) : '', sc: box ? `${box.sc[me0]}:${box.sc[1 - me0]}` : '', line: statLine(g) }; }
  }
  // 35-3 개인 결산 (시즌 끝, 다음 시즌 전에 본다)
  function rvSeasonEnd(st, aw, mine) {
    const lg = st.lg, cur = lg.cur, R0 = rvOf(st), h = st.hist[st.hist.length - 1], pit = isP(st.me.pos), s = cur.stats.ME;
    const stand = M.leagueStandings(lg), rk = stand.findIndex(x => x.id === lg.my) + 1, inPost = !!(cur.post && JSON.stringify(cur.post).indexOf('"' + lg.my + '"') >= 0);
    const war = h ? ((h.rb && h.rb.war) || 0) + ((h.rp && h.rp.war) || 0) : 0;
    // 상대하기 어려웠던 상대 (올해 8타석 이상)
    let hard = null; for (const [k, x] of Object.entries(st.mu || {})) { if (!k.startsWith(pit ? 'p:' : 'b:')) continue; const o = R0.mu0[k] || [0, 0, 0, 0, 0], pa = x.PA - o[0]; if (pa < 8) continue; const ob = (x.H - o[2] + x.BB - o[4]) / pa; if (pit ? !hard || ob > hard.ob : !hard || ob < hard.ob) hard = { n: x.n, pa, ob }; }
    let month = null; const S1 = st.spl && st.spl.y === lg.year ? st.spl : null;
    if (S1) for (const [mo, a] of Object.entries(S1.mo)) { const z = recUnpack(a), v = pit ? (z.p.outs >= 30 ? -z.p.ER * 27 / z.p.outs : null) : (z.b.PA >= 40 ? (z.b.H + z.b.BB) / z.b.PA + (z.b.H + z.b.D + 2 * z.b.T + 3 * z.b.HR) / Math.max(1, z.b.AB) : null); if (v != null && (!month || v > month.v)) month = { mo, v }; }
    const nk = (st.nick || []).filter(x => x.date && x.date.slice(0, 4) === String(lg.year) && !x.hide).map(x => x.name);
    const G = st.goal && st.goal.y === lg.year && st.goal.done;
    const rows = [
      ['이번 시즌 성적', statLine(s && (s.b.G || s.p.G) ? s : (cur.fut && cur.fut.stats.ME) || T.emptyStat()) || '-'], ['WAR', war.toFixed(1)],
      ['팀 성적', `정규시즌 ${rk}위`], ['포스트시즌', cur.champion === lg.my ? '한국시리즈 우승' : inPost ? '진출' : '탈락'],
      ['수상', mine.length ? mine.join(', ') : '-'], ['능력치 변화', `OVR ${R0.ovr0} → ${ovrD(st.me)} (${ovrD(st.me) - R0.ovr0 >= 0 ? '+' : ''}${ovrD(st.me) - R0.ovr0})`],
      ['획득 크레딧', String(Math.round(R0.cr * 10) / 10)], ['올해의 명경기', R0.best ? `${mdTxt(R0.best.date)} ${R0.best.opp}전 ${R0.best.sc} — ${R0.best.line}` : '-'],
      [pit ? '상대하기 어려웠던 타자' : '상대하기 어려웠던 투수', hard ? `${hard.n} (${hard.pa}타석 출루율 ${f3(hard.ob)})` : '-'], ['최고의 한 달', month ? month.mo : '-'],
      ['이번 시즌 새 별명', nk.length ? nk.map(x => `‘${x}’`).join(', ') : '-'], ['시즌 목표', G ? `감독 ${G.mOk ? '달성' : '미달'} · 구단 ${G.cOk ? '달성' : '미달'} · 개인 ${G.pN}/${G.P.length}` : '-'],
    ];
    const RH = st.rvH || (st.rvH = []); RH.push({ y: lg.year, rows }); if (RH.length > GOAL.keepY) RH.shift();
    mail(st, { cat: '기록', from: '기록 담당', title: `📋 ${lg.year} 개인 결산`, body: rows.map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\n내 선수 → 연도별 맨 위에서 다시 볼 수 있다.' }, true);
    rvSpecial(st, aw);
    st.rv = null;
  }
  // 연말 리그 특집 (기준은 원문 [미정] → 기존 기록으로 낼 수 있는 것만)
  function rvSpecial(st, aw) {
    const lg = st.lg, P = Object.values(lg.players || {}).filter(p => p && p.r && p.name), now = {}; for (const p of P) now[p.id] = M.dispOvr(p.r, p.pos);
    const old = st.rvO && st.rvO.y === lg.year - 1 ? st.rvO.o : null, tn = p => { const t = teamOfAny(lg, p.id); return t ? tName(st, t) : 'FA'; };
    const lines = [];
    if (aw && aw.roy) lines.push(`올해 최고의 신인: ${aw.roy.name}(${tName(st, aw.roy.team)})`);
    if (old) {
      const d = P.filter(p => old[p.id] != null).map(p => ({ p, d: now[p.id] - old[p.id] }));
      const grow = d.filter(x => (x.p.age || 30) <= 27).sort((a, b) => b.d - a.d)[0], turn = d.filter(x => (x.p.age || 0) >= 28).sort((a, b) => b.d - a.d)[0];
      if (grow && grow.d > 0) lines.push(`올해 가장 성장한 선수: ${grow.p.name}(${tn(grow.p)}) OVR +${grow.d}`);
      if (turn && turn.d > 0) lines.push(`올해의 반전 선수: ${turn.p.name}(${tn(turn.p)}, ${kAge(turn.p.age)}세) OVR +${turn.d}`);
    }
    const top = P.filter(p => (p.age || 99) <= 22).sort((a, b) => now[b.id] - now[a.id]).slice(0, 10);
    if (top.length) lines.push(`내년 주목할 유망주 TOP 10 (지금 능력 기준):\n${top.map((p, i) => `${i + 1}. ${p.name}(${tn(p)}, ${kAge(p.age)}세, ${POS_KO[p.pos] || p.pos}) OVR ${now[p.id]}`).join('\n')}`);
    st.rvO = { y: lg.year, o: now };
    if (lines.length) mail(st, { cat: '리그', from: 'KBO', title: `📰 ${lg.year} 연말 리그 특집`, body: lines.join('\n\n') }, true);
  }
  function rvPanel(st) {
    const R = (st.rvH || []).slice(-1)[0]; if (!R || (st.phase === 'pro' && R.y < st.lg.year - 1)) return '';   // 181차: 바로 앞 시즌 것만
    return `<div class="panel small"><h3>📋 ${R.y} 개인 결산</h3>${R.rows.map(([k, v]) => `<div class="row"><span class="tiny muted" style="min-width:120px">${esc(k)}</span><span class="tiny">${esc(v)}</span></div>`).join('')}</div>`;
  }
  // ---------- 32-7 외국인 선수 시장 [추가방안4]: 후보 · 재계약 · 적응 · 시즌 중 교체 · 해외 진출 · 장기 근속 ----------
  // 엔진(modes.js)은 은퇴한 외국인 자리를 국내 신인으로 채운다 → 인생모드가 겨울마다 외국인 정원을 다시 채운다.
  // 후보 분포·적응 판정·교체 기준은 원문 [미정] → [기본값 M9]. 아시아쿼터는 로스터 칸이 엔진에 없어 아직(🔶)
  const FOR = {
    rule: y => ({ n: 3, b: 1 }),   // kbo_rules: 구단당 외국인 3명(타자 1 · 투수 2, 엔진 로스터 구성) [기본값 M9]
    pool: { B: 12, SP: 20 }, sd: 4, c: -2, age: [25, 33], mid: -2,
    keepB: { pa: 300, ops: 0.800, cut: 0.720, pa0: 200 }, keepP: { ip: 120, era: 4.0, cut: 4.8, ip0: 80 }, keepP2: 0.5, old: 36,
    abroad: { ops: 0.950, pa: 400, era: 2.8, ip: 150, age: 32, p: 0.4 },
    adapt: { bad: 0.25, good: 0.2, d: [-3, 1] },
    cut: { dates: ['06-15', '07-31'], ops: 0.640, pa: 120, era: 6.0, ip: 40, p: 0.6, injG: 20, injP: 0.6, last: '08-15' },
    legend: 5, keepH: 150,
    hp: ['1B', '1B', '1B', 'LF', 'LF', 'RF', 'RF', 'RF', '3B', '3B', 'CF', 'DH', 'DH', '2B', 'SS'],
  };
  // 생성기 기준값 ↔ 외국인 OVR (그룹별 표본 두 점)
  function foCal(st, g) {
    const F = foOf(st), C = F.cal || (F.cal = {}); if (C[g]) return { base: t => C[g][0] + (t - C[g][1]) / C[g][2] };
    const avg = b => { let s = 0; for (let i = 0; i < 30; i++) { const pos = g === 'SP' ? 'SP' : FOR.hp[i % FOR.hp.length], p = T.genPlayer(rng(st, `fxcal|${g}|${b}|${i}`), 'fc' + i, pos, b, { foreign: true, star: false }); s += M.dispOvr(p.r, p.pos); } return s / 30; };
    const a40 = avg(40), a60 = avg(60); C[g] = [40, Math.round(a40 * 100) / 100, Math.round((a60 - a40) / 20 * 1000) / 1000];
    return foCal(st, g);
  }
  const foOf = st => st.forn || (st.forn = { ref: null, pool: null, ten: {}, ad: {}, his: [], seen: {} });
  const foIs = p => p && p.foreign && p.id !== 'ME';
  const foGrp = p => isP(p.pos) ? 'SP' : 'B';
  function foLine(lg, id) {
    const s = lg.cur.stats[id]; if (!s) return { pa: 0, ops: 0, ip: 0, era: 9 };
    const b = s.b, p = s.p, ops = b.PA ? (b.H + b.BB) / b.PA + (b.H + b.D + 2 * b.T + 3 * b.HR) / Math.max(1, b.AB) : 0;
    return { pa: b.PA, ops, ip: p.outs / 3, era: p.outs ? p.ER * 27 / p.outs : 9 };
  }
  const foTxt = (p, l) => isP(p.pos) ? `${Math.floor(l.ip)}이닝 ERA ${f2(l.era)}` : `${l.pa}타석 OPS ${f3(l.ops)}`;
  function foRef(st) {
    const F = foOf(st); if (F.ref) return F.ref; const lg = proLg(st), o = { B: [], SP: [] };
    for (const t of lg.teams) for (const id of t.roster) { const p = lg.players[id]; if (foIs(p)) o[foGrp(p)].push(M.dispOvr(p.r, p.pos)); }
    const avg = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : 68;
    return (F.ref = { B: avg(o.B), SP: avg(o.SP) });
  }
  // 그해 후보 (시드·연도로 정해진다)
  function foPool(st, y) {
    const F = foOf(st); if (F.pool && F.pool.y === y) return F.pool;
    const ref = foRef(st), R = rng(st, 'fxpool|' + y), L = [], HP = FOR.hp;
    for (const g of ['B', 'SP']) for (let i = 0; i < FOR.pool[g]; i++) {
      const pos = g === 'SP' ? 'SP' : HP[Math.floor(R() * HP.length)], tgt = ref[g] + FOR.c + gauss(R) * FOR.sd, cal = foCal(st, g), age = Math.max(FOR.age[0], Math.min(FOR.age[1], Math.round(29 + gauss(R) * 2.2)));
      L.push({ k: `${g}${i}`, g, pos, age, tgt: Math.round(tgt * 10) / 10, base: Math.round(cal.base(tgt) * 10) / 10, to: null });
    }
    return (F.pool = { y, L });
  }
  function foMake(st, c, id, used, mid) {
    const R = rng(st, 'fxp|' + id), p = T.genPlayer(R, id, c.pos, c.base + (mid ? FOR.mid : 0), { foreign: true, star: false, used });
    p.age = c.age; p.fxY = proLg(st).year + (mid ? 0 : 1);
    const u = R(), d = u < FOR.adapt.bad ? FOR.adapt.d[0] : u > 1 - FOR.adapt.good ? FOR.adapt.d[1] : 0;
    if (d) { for (const k of isP(p.pos) ? ['vel', 'ctl', 'stf', 'brk', 'sta'] : ['con', 'pow', 'eye']) p.r[k] = Math.max(20, Math.min(99, p.r[k] + d)); foOf(st).ad[id] = d; }
    return p;
  }
  const foUsed = lg => { const s = new Set(); for (const t of lg.teams) for (const id of t.roster) { const p = lg.players[id]; if (p && p.foreign) s.add(p.name); } return s; };   // 같은 시기에 뛰는 외국인끼리만 이름이 안 겹치게
  function foHis(st, e) { const H = foOf(st).his; H.push(Object.assign({ y: proLg(st).year, d: st.date }, e)); if (H.length > FOR.keepH) H.splice(0, H.length - FOR.keepH); }
  // 한 자리 채우기: 팀 안 index 자리에 새 외국인
  function foSign(st, t, i, want, mid, why) {
    const lg = proLg(st), y = mid ? lg.year : lg.year + 1, P = foPool(st, mid ? lg.year : y), g = want.g;
    let L = P.L.filter(c => !c.to && c.g === g); if (!L.length) return null;
    if (t.id === lg.my && st.phase === 'pro' && /주전|핵심|스타/.test(lkTier(st))) { const sl = slotOf(st.me.pos), L2 = L.filter(c => !fitsSlot(c, sl)); if (L2.length) L = L2; }   // 내가 주전인 자리는 피한다
    const same = L.filter(c => c.pos === want.pos); if (same.length && g === 'B') L = same;
    L.sort((a, b) => b.tgt - a.tgt || (a.k < b.k ? -1 : 1));
    const c = L[0], id = `${t.id}:F${y}${c.k}${mid ? 'm' : ''}`;
    if (lg.players[id]) return null;
    const p = foMake(st, c, id, foUsed(lg), mid); c.to = t.id;
    lg.players[id] = p; t.roster[i] = id; foOf(st).ten[id] = 0;
    foHis(st, { t: t.id, name: p.name, pos: p.pos, k: '영입', why, o: M.dispOvr(p.r, p.pos) });
    return p;
  }
  // E024: 내 자리 외국인 영입 / 외국인 선발 공백
  function foTellMe(st, t, p, out) {
    const lg = proLg(st); if (st.phase !== 'pro' || t.id !== lg.my) return;
    const me = st.me, slot = slotOf(me.pos), tier = lkTier(st), reg = /주전|핵심|스타/.test(tier);
    if (p && fitsSlot(p, slot) && !reg) {
      const conv = isP(me.pos) ? '' : ' 시즌 결산 뒤에는 포지션을 한 번 바꿀 수 있으니, 전향도 준비해 보는 건 어때?';
      mail(st, { cat: '중요', from: '에이전트', title: `🌏 구단이 외국인 ${POS_KO[p.pos]} ${p.name} 영입`, body: `구단에서 외국인 ${POS_KO[p.pos]} ${jo(p.name, '을', '를')} 데려왔어(OVR ${M.dispOvr(p.r, p.pos)}). 이번 시즌에는 네 자리가 더 좁아질 수도 있겠는데.${conv}` }, true);
    } else if (out && isP(out.pos) && slot === 'SP' && !reg) {
      mail(st, { cat: '중요', from: '에이전트', title: `🌏 외국인 선발 ${out.name} 이탈`, body: `${jo(out.name, "이", "가")} 빠졌어. 대체 선수가 오기 전까지 선발 한 자리가 빈다. 지금 컨디션이면 기회가 올 수도 있어.` }, true);
    }
  }
  // 겨울 1: 엔진 노화 전에 — 첫 시즌 적응 보정 되돌리기 · 외국인 자리 기억
  function foPre(st) {
    const lg = proLg(st), F = foOf(st); foRef(st);
    for (const id in F.ad) { const p = lg.players[id], d = F.ad[id]; if (p) for (const k of isP(p.pos) ? ['vel', 'ctl', 'stf', 'brk', 'sta'] : ['con', 'pow', 'eye']) p.r[k] = Math.max(20, Math.min(99, p.r[k] - d)); }
    F.ad = {}; F.seen = {};
    { const on = new Set(); for (const t of lg.teams) for (const id of t.roster) on.add(id); for (const id in F.ten) if (!on.has(id)) delete F.ten[id]; }
    F.snap = lg.teams.map(t => t.roster.map(id => foIs(lg.players[id]) ? id : null));
  }
  // 정원(타자 1 · 투수 2)이 빈 구단: 비켜 줄 국내 선수 자리. 타자는 후보가 있는 포지션 가운데 우리 팀이 가장 약한 곳
  function foSlot(st, t, g, P) {
    const lg = proLg(st), me = st.phase === 'pro' && t.id === lg.my ? slotOf(st.me.pos) : null, can = new Set(P.L.filter(c => !c.to && c.g === g).map(c => c.pos)), by = {};
    t.roster.forEach((id, i) => { const p = lg.players[id]; if (!p || id === 'ME' || p.foreign || !can.has(p.pos) || (me && g === 'B' && fitsSlot(p, me))) return; (by[p.pos] = by[p.pos] || []).push([i, M.dispOvr(p.r, p.pos)]); });
    const L = Object.values(by).map(a => a.sort((x, y) => y[1] - x[1])).sort((a, b) => a[0][1] - b[0][1])[0]; return L ? L[L.length - 1][0] : -1;
  }
  // 겨울 2: 엔진 노화 뒤 — 은퇴한 외국인 자리 · 재계약 · 해외 진출 · 새 후보와 계약
  function foPost(st, gone) {
    const lg = proLg(st), F = foOf(st), y = lg.year, P = foPool(st, y + 1), R = rng(st, 'fxw|' + y), open = [], my = st.phase === 'pro' ? lg.my : null, say = (...a) => { if (!st.plgQuiet) cand(st, ...a); };
    const order = M.leagueStandings(lg).map(x => x.id).reverse();   // 하위 팀부터 고른다 [기본값 M9]
    lg.teams.forEach((t, ti) => {
      const snap = (F.snap || [])[ti] || [];
      t.roster.forEach((id, i) => {
        const was = snap[i], p = lg.players[id];
        if (was && was !== id && !(foIs(p))) {   // 엔진이 은퇴 처리하고 국내 신인을 넣은 자리
          const q = lg.players[was]; foHis(st, { t: t.id, name: q ? q.name : '', pos: q ? q.pos : '', k: '은퇴', why: `${kAge(q ? q.age : '')}세` });
          open.push({ t, i, rk: id, want: { g: q && isP(q.pos) ? 'SP' : 'B', pos: q ? q.pos : 'DH' }, why: '은퇴 대체' });
          return;
        }
        if (!foIs(p)) return;
        const l = foLine(lg, id), ten = (F.ten[id] || 0) + 1; F.ten[id] = ten;
        const pit = isP(p.pos), A = FOR.abroad;
        const star = pit ? l.ip >= A.ip && l.era <= A.era : l.pa >= A.pa && l.ops >= A.ops;
        let out = null;
        if (star && p.age <= A.age && R() < A.p) out = '해외 진출';
        else if (p.age >= FOR.old) out = '계약 만료(나이)';
        else if (pit) { const K = FOR.keepP; out = l.ip < K.ip0 || l.era > K.cut ? '재계약 포기' : l.ip >= K.ip && l.era <= K.era ? null : R() < FOR.keepP2 ? null : '재계약 포기'; }
        else { const K = FOR.keepB; out = l.pa < K.pa0 || l.ops < K.cut ? '재계약 포기' : l.pa >= K.pa && l.ops >= K.ops ? null : R() < FOR.keepP2 ? null : '재계약 포기'; }
        if (!out) {
          if (t.id === my) foHis(st, { t: t.id, name: p.name, pos: p.pos, k: '재계약', why: foTxt(p, l) });   // 다른 구단 재계약은 패널 표에서 본다
          if (ten === FOR.legend) { p.fxLeg = y; foHis(st, { t: t.id, name: p.name, pos: p.pos, k: '장기 근속', why: `${ten}시즌` }); say(t.id === my ? 'team' : '', 30, { cat: '리그', title: `[${tName(st, t.id)}] ${p.name}, ${ten}시즌째 — 구단 외국인 레전드로`, body: `${foTxt(p, l)}. 구단은 장기 근속 기념 행사를 연다.`, line: true }); }
          return;
        }
        p.fxOut = { y, why: out }; foHis(st, { t: t.id, name: p.name, pos: p.pos, k: out === '해외 진출' ? '해외 진출' : '방출', why: `${out} · ${foTxt(p, l)}` });
        if (out === '해외 진출') say(t.id === my ? 'team' : '', 35, { cat: '리그', title: `[${tName(st, t.id)}] ${p.name}, 해외 구단 관심 속 떠난다`, body: `${foTxt(p, l)}. 더 큰 계약을 받고 해외로 간다.`, line: true });
        open.push({ t, i, want: { g: foGrp(p), pos: p.pos }, why: out === '해외 진출' ? '해외 진출 대체' : '교체' });
      });
    });
    F.snap = null;
    open.sort((a, b) => order.indexOf(a.t.id) - order.indexOf(b.t.id) || a.i - b.i);
    const ch = new Set();
    for (const o of open) { const rk = o.rk && lg.players[o.rk], np = foSign(st, o.t, o.i, o.want, false, o.why); if (!np) continue; ch.add(o.t.id);
      if (rk) { const g0 = gone.find(g => g.t === o.t.id && g.rookie === rk.name); if (g0) g0.rookie = np.name + '(외국인)'; delete lg.players[o.rk]; } if (o.t.id === my) foTellMe(st, o.t, np, null); }
    for (const tid of order) {   // 정원이 빈 구단은 채운다 (예전 저장에서 사라진 외국인 자리 포함). 비켜 준 국내 선수는 퓨처스로
      const t = lg.teams.find(x => x.id === tid), rule = FOR.rule(y + 1);
      for (let n = 0; n < rule.n; n++) {
        const fs = t.roster.map(id => lg.players[id]).filter(foIs); if (fs.length >= rule.n) break;
        const g = fs.filter(p => foGrp(p) === 'B').length < rule.b ? 'B' : 'SP', i = foSlot(st, t, g, P); if (i < 0) break;
        const dn = t.roster[i], np = foSign(st, t, i, { g, pos: lg.players[dn].pos }, false, '정원 보충'); if (!np) break;
        (t.fr = t.fr || []).push(dn); ch.add(t.id); if (t.id === my) foTellMe(st, t, np, null);
      }
    }
    for (const t of lg.teams) if (ch.has(t.id)) lg.lineups[t.id] = M.autoLineup(t.roster.map(id => lg.players[id]).filter(Boolean));
    const sg = P.L.filter(c => c.to).length;
    if (sg) say('', 20, { cat: '리그', title: `[스토브리그] 외국인 선수 ${sg}명 새로 계약`, body: foHis0(st, y), line: true });
  }
  const foHis0 = (st, y) => foOf(st).his.filter(e => e.y === y && e.k === '영입').map(e => `${tName(st, e.t)} ${e.name}(${POS_KO[e.pos] || e.pos}, OVR ${e.o})`).join('\n');
  // 시즌 중: 부진·장기 부상 외국인 교체 (등록 마감 전까지)
  function foDaily(st) {
    const lg = st.lg, cur = lg.cur; if (st.phase !== 'pro' || !cur || cur.phase === 'post' || cur.phase === 'off') return;
    const F = foOf(st), md = st.date.slice(5), y = lg.year; if (md > FOR.cut.last) return;
    const C = FOR.cut, chk = C.dates.indexOf(md) >= 0 && F.seen['d' + y + md] !== 1, inj = cur.inj || {};
    if (chk) F.seen['d' + y + md] = 1;
    lg.teams.forEach(t => t.roster.forEach((id, i) => {
      const p = lg.players[id]; if (!foIs(p)) return;
      let why = null; const R = rng(st, `fxc|${id}|${st.date}`);
      if (inj[id] && inj[id] - cur.day >= C.injG && !F.seen['i' + id]) { F.seen['i' + id] = 1; if (R() < C.injP) why = `장기 부상(${inj[id] - cur.day}경기)`; }
      if (!why && chk) { const l = foLine(lg, id), bad = isP(p.pos) ? l.ip >= C.ip && l.era > C.era : l.pa >= C.pa && l.ops < C.ops; if (bad && R() < C.p) why = `부진 · ${foTxt(p, l)}`; }
      if (!why) return;
      p.fxOut = { y, why }; foHis(st, { t: t.id, name: p.name, pos: p.pos, k: '시즌 중 교체', why });
      if (t.id === lg.my) foTellMe(st, t, null, p);
      const np = foSign(st, t, i, { g: foGrp(p), pos: p.pos }, true, `${p.name} 대체`);
      if (!np) { t.roster[i] = id; delete p.fxOut; return; }
      cand(st, t.id === lg.my ? 'team' : '', t.id === lg.my ? 40 : 15, { cat: '리그', title: `[${tName(st, t.id)}] 외국인 ${p.name} 교체 → ${np.name}`, body: `${why}. 대체 선수 ${np.name}(${POS_KO[np.pos]}, OVR ${M.dispOvr(np.r, np.pos)})와 계약.`, line: true });
      if (t.id !== lg.my) lg.lineups[t.id] = M.autoLineup(t.roster.map(x => lg.players[x]).filter(Boolean));
      else foTellMe(st, t, np, null);
    }));
  }
  function foPanel(st) {
    if (st.phase !== 'pro' || !st.lg) return '';
    const lg = st.lg, F = foOf(st), y = lg.year, early = st.date < `${y}-05-01`;
    const tag = id => { const p = lg.players[id], d = F.ad[id]; if (!p || p.fxY !== y) return ''; return early ? ' · 적응 중' : d < 0 ? ' · 적응 고전' : d > 0 ? ' · 빠른 적응' : ''; };
    const rows = lg.teams.map(t => `<div class="row"><b class="tiny" style="min-width:42px">${esc(tName(st, t.id))}</b><span class="tiny">${t.roster.filter(id => foIs(lg.players[id])).map(id => { const p = lg.players[id], n = (F.ten[id] || 0) + 1; return `${esc(p.name)}(${POS_KO[p.pos] || p.pos} ${M.dispOvr(p.r, p.pos)}, ${n}년 차${p.fxLeg ? ' ★' : ''}${tag(id)})`; }).join(' · ')}</span></div>`).join('');
    const his = F.his.slice(-12).reverse().map(e => `<div class="tiny">${e.d.slice(0, 7)} ${esc(tName(st, e.t))} ${esc(e.name)} — ${esc(e.k)}${e.why ? ` (${esc(e.why)})` : ''}</div>`).join('');
    return `<div class="panel small"><h3>🌏 외국인 선수</h3>${rows}<div class="tiny muted" style="margin:4px 0">구단당 3명 · ★ ${FOR.legend}시즌 이상 장기 근속 · 첫 시즌 적응은 5월부터 보인다</div>${his ? `<b>최근 이동</b>${his}` : ''}</div>`;
  }
  // ---------- 35-4 관심 선수 추적 보강 [추가방안4]: 큰 부상 · FA 계약 · 대표팀 · 재회 · KBO 이탈 · 오랜 경쟁자 · 등록 후보 ----------
  // 자동 등록 기준은 원문 [미정] → [기본값 M9]: 둘 다 프로 5시즌 이상 지켜본 선수를 '오랜 경쟁자' 관계로
  const WT = { injG: 20, longY: 5 };
  const wtOf = (st, id) => (st.watch || []).find(w => w.st === 'pro' && w.pid === id);
  const wtKey = w => w.hid || w.pid;
  function wtGone(st, w, p) {
    w.st = 'gone'; const lg = st.lg;
    if (p && p.fxOut) { cand(st, 'rival', 35, { cat: '사람', title: `${w.name}, KBO를 떠난다`, body: `${w.tag} ${w.name} — ${p.fxOut.why}.` }); return; }
    if (p && p.cut) { cand(st, 'rival', 35, { cat: '사람', title: `${w.name} 방출`, body: `${w.tag} ${w.name}, 구단이 재계약하지 않기로 했다.` }); return; }
    const both = Math.min(w.y0 ? lg.year - w.y0 : 0, Math.max(0, (st.proYear || 1) - 1));
    cand(st, 'rival', both >= 10 ? 55 : 45, { cat: '사람', title: `${w.name} 은퇴`, body: both >= 2 ? `프로에서 ${both}년을 함께 경쟁했던 ${w.tag} ${jo(w.name, '이', '가')} 유니폼을 벗었다.` : `${w.tag} ${jo(w.name, '이', '가')} 유니폼을 벗었다.` });
  }
  function wtInj(st, w) {
    const cur = st.lg.cur, d = cur.inj && cur.inj[w.pid]; if (!d || d === w.inj) return;
    const rem = d - cur.day; if (rem < WT.injG) return; w.inj = d;
    const out = d >= (cur.sched || []).length;
    cand(st, 'rival', out ? 40 : 30, { cat: '사람', title: `${w.name} ${out ? '시즌 아웃' : `큰 부상 — ${ivWeeks(rem)} 결장 예상`}`, body: `${w.tag} ${w.name}(${tName(st, w.team)})${jo(w.name, '이', '가').slice(w.name.length)} 다쳤다.${out ? ' 올 시즌은 더 못 뛴다.' : ''}` });
  }
  function wtFa(st, x, to) {
    const w = wtOf(st, x.id); if (!w) return; w.faTo = to;
    mail(st, { cat: '사람', from: '리그 뉴스', title: `${w.name}, FA 계약으로 ${tName(st, to)}행`, body: `${w.tag} ${jo(w.name, '이', '가')} ${jo(tName(st, x.from), '을', '를')} 떠나 ${jo(tName(st, to), '과', '와')} FA 계약을 맺었다.${to === st.lg.my ? ' 이제 같은 팀이다.' : ''}` }, true);
  }
  function wtReBody(st, w) {
    if (!/고교/.test(w.tag)) return `"${st.me.name}, 이제 한 팀이다. 잘 부탁해."`;
    const n = st.proYear || 1;   // 고교 졸업 다음 해에 프로 1년 차
    return `"${st.me.name}, 고교 졸업하고 ${n}년 만에 같은 팀이네. 잘 부탁해."`;
  }
  function wtNat(st, ko, meIn) {
    const N = st.natl, c = N.cur, ids = new Set(ko.map(p => p.id));
    N.ko = ko.filter(p => p.id !== 'ME').map(p => p.id).slice(0, 40);
    const L = (st.watch || []).filter(w => { const pid = w.st === 'pro' ? w.pid : w.hid; return pid && ids.has(pid); });
    if (!L.length) return;   // 한 대회에 한 통, 바로 보낸다 (비시즌 대회도 늦지 않게)
    const nm = L.map(w => w.name).join(', ');
    mail(st, { cat: '사람', from: '리그 뉴스', title: meIn ? `🇰🇷 ${jo(nm, '과', '와')} 나란히 국가대표` : `🇰🇷 ${nm} 국가대표 발탁`, body: `${c.n} 한국 대표 명단:\n${L.map(w => `· ${w.name} (${w.tag})`).join('\n')}${meIn ? '\n\n같은 유니폼을 입는다.' : ''}` }, true);
  }
  function wtLong(st, w) {
    if (w.long || !w.y0 || !w.pid) return;
    if (st.lg.year - w.y0 + 1 >= WT.longY && (st.proYear || 0) >= WT.longY) { w.long = st.lg.year; relAdd(st, wtKey(w), w.name, '오랜 경쟁자', st.lg.year); }
  }
  // 등록 후보: 팀 동료 · 포지션 경쟁자 · 국가대표 동료 · 베테랑 선배 · 리그 유망주
  function wtCands(st) {
    if (st.phase !== 'pro' || !st.lg) return [];
    const lg = st.lg, has = id => (st.watch || []).some(w => w.pid === id), out = [], ov = p => M.dispOvr(p.r, p.pos), by = (a, b) => ov(b) - ov(a) || (a.id < b.id ? -1 : 1);
    const add = (id, tag) => { const p = lg.players[id]; if (p && id !== 'ME' && !has(id) && teamOfP(st, id) && !out.some(x => x.id === id)) out.push({ id, name: p.name, tag }); };
    const mine = myTeam(st).roster.map(id => lg.players[id]).filter(p => p && p.id !== 'ME');
    mine.slice().sort(by).slice(0, 3).forEach(p => add(p.id, '팀 동료'));
    if (st.compet) add(st.compet.id, '포지션 경쟁자');
    const N = st.natl; if (N && N.ko) N.ko.map(id => lg.players[id]).filter(Boolean).sort(by).slice(0, 2).forEach(p => add(p.id, '국가대표 동료'));
    const vet = mine.filter(p => (p.age || 0) >= 33).sort((a, b) => (b.age || 0) - (a.age || 0) || by(a, b))[0]; if (vet) add(vet.id, '베테랑 선배');
    const pros = []; for (const t of lg.teams) for (const id of t.roster) { const p = lg.players[id]; if (p && id !== 'ME' && !p.foreign && (p.age || 99) <= 22) pros.push(p); }
    pros.sort(by).slice(0, 3).forEach(p => add(p.id, '유망주'));
    return out;
  }
  // ---------- 34-1 계약 세부 조건 [추가방안4]: 계약금·연봉 · 보장/최대 총액 · 세부 옵션(매 시즌) · 성과형 계약 ----------
  // 구단·선수·상호 옵션과 옵트아웃은 원문대로 kbo_rules 확인 전이라 넣지 않는다(🔶). 비FA 다년계약은 기존 골글 규칙(FA 시점을 넘기지 않음)을 따른다
  const CT = { bonR: 0.4, perfCut: 0.15, perfX: 2.5, regPA: 446, regIP: 144, rpG: 40, r: 100 };   // 계약금 = 보장액 40% · 성과형: 보장 −15%, 옵션 ×2.5 · 옵션 금액 100만원 단위 [기본값 M9]
  const ctR = v => Math.max(CT.r, Math.round(v / CT.r) * CT.r);
  function ctOpts(st) {
    const pos = st.me.pos, h = st.hist.filter(x => x.k && x.lv === '1군').slice(-1)[0], k = h && h.k;
    if (!isP(pos)) { const hr = Math.max(10, Math.round(((k && k.b.HR) || 8) * 1.1 / 5) * 5); return [['PA', 500, '타석', 2], ['HR', hr, '홈런', 1], ['AVG', 0.3, '타율', 1], ['GG', 1, '골든글러브', 1]]; }
    if (pos === 'SP') return [['IP', 150, '이닝', 2], ['W', 10, '승', 1], ['ERA', 3.5, '평균자책점', 1], ['GG', 1, '골든글러브', 1]];
    return [['G', 60, '등판', 2], ['K', 60, '탈삼진', 1], ['ERA', 3.0, '평균자책점', 1], ['GG', 1, '골든글러브', 1]];
  }
  // 제안에 세부 조건을 붙인다 (총액·연평균은 그대로 두고 나눠 보여 준다)
  function ctApply(st, o, type) {
    if (!o || o.short || !o.opt) return o;
    type = type || 'std'; const perf = type === 'perf', G = perf ? Math.round(o.total * (1 - CT.perfCut)) : o.total;
    const bon = o.yrs >= 2 ? ctR(G * CT.bonR) : 0, sal = Math.round((G - bon) / o.yrs);
    const yMax = ctR(o.aav * FAM.optRate * (perf ? CT.perfX : 1)), L = ctOpts(st), wsum = L.reduce((a, x) => a + x[3], 0);
    const opts = L.map(([k, n, u, w]) => ({ k, n, u, amt: ctR(yMax * w / wsum) }));
    o.ct = { type, G, bon, sal, yMax: opts.reduce((a, x) => a + x.amt, 0), opts };
    o.ct.maxTot = o.ct.yMax * o.yrs;
    return o;
  }
  const ctTxt = o => o.ct ? `${o.yrs}년 보장 ${wonTxt(o.ct.G)} (계약금 ${wonTxt(o.ct.bon)} · 연봉 ${wonTxt(o.ct.sal)}) + 옵션 최대 ${wonTxt(o.ct.maxTot)}${o.ct.type === 'perf' ? ' · 성과형' : ''}${ctExtTxt(o.ct) ? ` · ${ctExtTxt(o.ct)}` : ''}` : null;
  const ctOptTxt = x => ({ PA: `${x.n}타석`, HR: `${x.n}홈런`, AVG: `타율 ${f3(x.n)}`, IP: `${x.n}이닝`, W: `${x.n}승`, ERA: `평균자책점 ${f2(x.n)} 이하`, G: `${x.n}경기 등판`, K: `${x.n}탈삼진`, H: `${x.n}안타`, RBI: `${x.n}타점`, SB: `${x.n}도루`, SV: `${x.n}세이브`, HLD: `${x.n}홀드`, CH: '한국시리즈 우승', GG: '골든글러브 수상' })[x.k] || x.k;
  // ---------- 181차 (사용자 요청 10): 계약안 직접 짜기 — 계약금·연봉·옵션·연장 옵션·옵트아웃 ----------
  //   구단은 [보장액 + 옵션 달성 확률 × 금액]을 원래 협상 한도와 견준다. 한도 안이면 그대로, 넘으면 깎은 수정안. 한 구단과 3번까지 [기본값 M9]
  const FMK = {
    round: 3, opt: 5, optMax: 0.5, exp: 0.5, who: { none: '없음', me: '선수 옵션 (내가 정한다)', club: '구단 옵션 (구단이 정한다)', both: '상호 옵션 (둘 다 원해야)' }, cost: { none: 0, me: 0.04, both: 0.01, club: -0.03 }, out: 0.04,
    B: [['PA', 500, '타석', 1], ['H', 150, '안타', 1], ['HR', 20, '홈런', 1], ['AVG', 0.3, '타율', 0.001], ['RBI', 80, '타점', 1], ['SB', 20, '도루', 1], ['GG', 1, '골든글러브', 0], ['CH', 1, '한국시리즈 우승', 0]],
    SP: [['IP', 150, '이닝', 1], ['W', 10, '승리', 1], ['ERA', 3.5, '평균자책점 (이하)', 0.01], ['K', 120, '탈삼진', 1], ['GG', 1, '골든글러브', 0], ['CH', 1, '한국시리즈 우승', 0]],
    RP: [['G', 60, '등판', 1], ['SV', 20, '세이브', 1], ['HLD', 15, '홀드', 1], ['ERA', 3, '평균자책점 (이하)', 0.01], ['K', 60, '탈삼진', 1], ['GG', 1, '골든글러브', 0], ['CH', 1, '한국시리즈 우승', 0]],
  };
  const fmkL = st => FMK[isP(st.me.pos) ? st.me.pos : 'B'] || FMK.SP;
  function fmkInit(st, tid) {
    const o = st.fa.teams[tid].offer, c = o.ct || { bon: 0, sal: o.aav, opts: [] }, opts = {};
    for (const [k, n] of fmkL(st)) { const x = c.opts.find(q => q.k === k); opts[k] = { on: !!x, n: x ? x.n : n, amt: x ? x.amt : 5000 }; }
    return { t: tid, yrs: o.yrs, bon: c.bon, sal: c.sal, opts, ext: c.ext ? c.ext.who : 'none', extN: c.ext ? c.ext.n : 1, extS: c.ext ? c.ext.sal : c.sal, out: c.out || 0 };
  }
  function fmkRead(m) {   // 화면에 적은 값 → 만원
    const q = s => document.querySelector(`[data-fm="${s}"]`), num = (s, d) => { const e = q(s), v = e ? parseFloat(e.value) : NaN; return isFinite(v) && v >= 0 ? v : d; }, won = (s, d) => Math.round(num(s, d / 10000) * 100) * 100;
    if (!q('yrs')) return m;
    m.yrs = Math.round(num('yrs', m.yrs)); m.bon = won('bon', m.bon); m.sal = won('sal', m.sal); m.ext = q('ext').value; m.extN = Math.round(num('extN', 1)); m.extS = won('extS', m.extS); m.out = Math.round(num('out', 0));
    for (const k in m.opts) { const x = m.opts[k], e = q('on' + k); x.on = !!(e && e.checked); x.n = num('n' + k, x.n); x.amt = won('a' + k, x.amt); }
    return m;
  }
  const fmkOn = (st, m) => fmkL(st).filter(([k]) => m.opts[k].on).map(([k, , u]) => ({ k, n: m.opts[k].n, u, amt: m.opts[k].amt }));
  function fmkErr(st, m) {
    const L = fmkOn(st, m);
    if (!(m.yrs >= 1 && m.yrs <= 6)) return '계약 기간은 1~6년이다';
    if (m.sal < B.money.minSal) return `연봉은 최저 연봉 ${wonTxt(B.money.minSal)} 이상이어야 한다`;
    if (L.length > FMK.opt) return `옵션은 ${FMK.opt}개까지 넣을 수 있다`;
    if (L.some(x => !(x.n > 0) || !(x.amt > 0))) return '켜 둔 옵션은 기준과 금액을 모두 적어야 한다';
    if (m.out && m.out >= m.yrs) return '옵트아웃은 계약 마지막 해보다 앞이어야 한다';
    if (m.ext !== 'none' && (!(m.extN >= 1 && m.extN <= 2) || m.extS < B.money.minSal)) return '연장 옵션은 1~2년, 연봉은 최저 연봉 이상이어야 한다';
    return '';
  }
  function fmkP(st, x) {   // 옵션을 채울 확률: 지난 1군 시즌 기록과 견준다
    if (x.k === 'GG') return 0.15; if (x.k === 'CH') return 0.1;
    const h = st.hist.filter(q => q.k && q.lv === '1군').slice(-1)[0], k = h && h.k; if (!k) return 0.3;
    if (x.k === 'ERA') return k.p.outs ? clamp(0.5 + (x.n / Math.max(0.5, k.p.ER * 27 / k.p.outs) - 1) * 2, 0.05, 0.95) : 0.3;
    if (x.k === 'AVG') return clamp(0.5 + ((k.b.AB ? k.b.H / k.b.AB : 0) / x.n - 1) * 5, 0.05, 0.95);
    const v = x.k === 'IP' ? k.p.outs / 3 : x.k === 'K' || x.k === 'W' || x.k === 'SV' || x.k === 'HLD' || x.k === 'G' ? k.p[x.k] : k.b[x.k];
    return clamp(0.5 + ((v || 0) / x.n - 1) * 1.5, 0.05, 0.95);
  }
  const fmkMul = m => 1 + FMK.cost[m.ext] + (m.out ? FMK.out : 0);
  const fmkExp = (st, m, L) => L.reduce((a, x) => a + x.amt * fmkP(st, x), 0) * m.yrs;
  function fmkLim(st, tid) {   // 1년에 쓸 수 있는 금액 (금액 +10% 요청과 같은 규칙)
    const F = st.fa, T0 = F.teams[tid], o = T0.offer, a = AGT[agentOf(st).t]; if (!T0.fm0) T0.fm0 = { per: o.total / o.yrs, opt: o.ct ? o.ct.yMax : 0 };
    const rivals = Object.values(F.teams).some(x => x !== T0 && (x.st === 'offer' || x.st === 'rev' || x.st === 'wait')), k = Math.min(1, a.k + (rivals ? 0.1 : 0));
    return T0.fm0.per + Math.max(0, T0.H1 - T0.fm0.per) * k + T0.fm0.opt * FMK.exp;
  }
  function fmkReply(st, tid, q) {
    const F = st.fa, T0 = F.teams[tid], o = T0.offer, m = JSON.parse(JSON.stringify(q.m)), per = fmkLim(st, tid), why = []; let L = fmkOn(st, m);
    if (m.yrs > T0.cap) { m.bon = Math.round(m.bon * T0.cap / m.yrs); m.yrs = T0.cap; if (m.out >= m.yrs) m.out = 0; why.push(`기간은 ${T0.cap}년까지`); }
    const top = T0.H1 * FMK.optMax, yS = L.reduce((a, x) => a + x.amt, 0); if (yS > top) { L.forEach(x => { x.amt = ctR(x.amt * top / yS); }); why.push(`옵션은 1년에 ${wonTxt(ctR(top))}까지`); }
    const lim = per * m.yrs / fmkMul(m), G0 = m.bon + m.sal * m.yrs;
    if (G0 + fmkExp(st, m, L) > lim + 1) {
      const f = Math.min(1, lim / (G0 + fmkExp(st, m, L))); L.forEach(x => { x.amt = Math.max(CT.r, Math.floor(x.amt * f / CT.r) * CT.r); }); m.bon = Math.floor(m.bon * f / 100) * 100; m.sal = Math.max(B.money.minSal, Math.floor(m.sal * f / 100) * 100); why.push('구단이 쓸 수 있는 금액에 맞춰 낮춤');
    }
    if (m.ext !== 'none' && m.extS > T0.H1) { m.extS = Math.floor(T0.H1 / 100) * 100; why.push('연장 연봉을 낮춤'); }
    const G = m.bon + m.sal * m.yrs, yMax = L.reduce((a, x) => a + x.amt, 0), due = addDays(st.date, 2);
    const nv = Object.assign({}, o, { ver: ++T0.ver, at: st.date, due: o.due > due ? o.due : due, yrs: m.yrs, total: G, aav: Math.round(G / m.yrs) });
    nv.ct = { type: 'own', G, bon: m.bon, sal: m.sal, yMax, opts: L, maxTot: yMax * m.yrs, ext: m.ext === 'none' ? null : { who: m.ext, n: m.extN, sal: m.extS }, out: m.out || 0 };
    T0.offer = nv; T0.st = 'rev'; T0.fmOk = !why.length; T0.hist.push(Object.assign({ why: why.length ? `수정안: ${why.join(' · ')}` : '내 제안 그대로 수락' }, nv));
  }
  const ctExtTxt = c => [c.ext ? `${c.ext.n}년 연장 ${{ me: '선수', club: '구단', both: '상호' }[c.ext.who]} 옵션 (연 ${wonTxt(c.ext.sal)})` : '', c.out ? `${c.out}년 뒤 옵트아웃` : ''].filter(Boolean).join(' · ');
  function viewFAMake(st) {
    const m = UI.faMk, T0 = st.fa.teams[m.t], o = T0 && T0.offer; if (!o) { UI.faMk = null; return viewFA(st); }
    const e = (v, k, step, w) => `<input class="inp l-fmi" type="number" inputmode="decimal" min="0" step="${step}" data-fm="${k}" value="${v}" style="width:${w || 84}px">`, ok = v => Math.round(v / 100) / 100, row = (a, b, u) => `<div class="row l-fmr"><span>${a}</span><span class="spacer"></span>${b}<span class="tiny muted l-fmu">${u || ''}</span></div>`;
    const L = fmkOn(st, m), G = m.bon + m.sal * m.yrs, yM = L.reduce((a, x) => a + x.amt, 0), er = fmkErr(st, m), cost = (G + fmkExp(st, m, L)) * fmkMul(m), r = er ? 9 : cost / (fmkLim(st, m.t) * m.yrs) * (m.yrs > T0.cap ? 1.2 : 1), left = FMK.round - (T0.fmN || 0);
    return `<div class="l-wrap"><div class="l-top"><button class="l-back" data-act="l-fm-x">‹ 비교로</button><b class="l-brand">계약안 직접 짜기</b></div>
      <div class="panel"><h3>${esc(tName(st, m.t))}에 보낼 조건</h3><div class="tiny muted">구단의 지금 제안: ${esc(faOfferTxt(o))}</div>
        ${row('계약 기간', e(m.yrs, 'yrs', 1), '년')}${row('계약금 (서명 때)', e(ok(m.bon), 'bon', 0.1), '억원')}${row('연봉 (해마다)', e(ok(m.sal), 'sal', 0.1), '억원')}</div>
      <div class="panel"><h3>옵션 <span class="tiny muted">정규시즌마다 채우면 받는다 · ${FMK.opt}개까지</span></h3>${fmkL(st).map(([k, , u, sp]) => `<div class="row l-fmr"><label class="row" style="gap:6px;flex:1"><input type="checkbox" data-fm="on${k}" ${m.opts[k].on ? 'checked' : ''}><span class="small">${u}</span></label>${sp ? e(m.opts[k].n, 'n' + k, sp, 66) : ''}${e(ok(m.opts[k].amt), 'a' + k, 0.1, 66)}<span class="tiny muted l-fmu">억원</span></div>`).join('')}</div>
      <div class="panel"><h3>계약이 끝날 때</h3>${row('연장 옵션', `<select class="inp l-fmi" data-fm="ext">${Object.entries(FMK.who).map(([k, n]) => `<option value="${k}" ${m.ext === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}${row('연장 기간 (1~2)', e(m.extN, 'extN', 1), '년')}${row('연장 연봉', e(ok(m.extS), 'extS', 0.1), '억원')}${row('옵트아웃 (0 = 없음)', e(m.out, 'out', 1), '년 뒤')}<div class="tiny muted">옵트아웃: 그해 시즌이 끝나면 남은 계약을 포기하고 FA 시장에 나갈 수 있다. 선수 옵션과 옵트아웃을 넣으면 구단이 보장액을 조금 낮게 본다.</div></div>
      <div class="panel"><h3>합계</h3>${er ? `<div class="small" style="color:var(--red)">${esc(er)}</div>` : `${row('보장 총액', `<b>${wonTxt(G)}</b>`)}${row('옵션 최대', `<b>${wonTxt(yM * m.yrs)}</b>`)}${row('최대 총액', `<b>${wonTxt(G + yM * m.yrs)}</b>`)}${row('보장 연평균', `<b>${wonTxt(Math.round(G / m.yrs))}</b>`)}<div class="small" style="margin-top:6px">💬 에이전트: 그대로 받아들일 가능성 <b>${r <= 1 ? '높음' : r <= 1.1 ? '보통' : '낮음'}</b>${r > 1 ? ' — 넘치면 구단이 깎은 수정안을 보낸다.' : ''}</div>`}
        <div class="row" style="gap:8px;margin-top:10px"><button class="btn" style="flex:1" data-act="l-fm-calc">다시 계산</button><button class="btn red" style="flex:1" data-act="l-fm-ok" ${left > 0 ? '' : 'disabled'}>이 조건으로 제안</button></div><div class="tiny muted" style="margin-top:4px">이 구단에 남은 제안 ${left}번 · 답은 다음 날 온다</div></div></div>`;
  }
  function fmkSend(st) {
    const m = fmkRead(UI.faMk), T0 = st.fa.teams[m.t]; if (fmkErr(st, m)) return false;
    if (!T0.offer || T0.pend || (T0.st !== 'offer' && T0.st !== 'rev') || (T0.fmN || 0) >= FMK.round || T0.offer.due < st.date) { UI.msg = '지금은 이 구단에 제안할 수 없다'; UI.faMk = null; return true; }
    T0.fmN = (T0.fmN || 0) + 1; T0.pend = { k: 'own', at: addDays(st.date, 1), m: JSON.parse(JSON.stringify(m)) }; T0.st = 'wait'; UI.faMk = null; UI.msg = `${tName(st, m.t)}에 내 계약안을 보냈다. 답은 ${mdTxt(T0.pend.at)}에 온다. 기존 제안은 그대로 남아 있다.`; return true;
  }
  // 시즌이 끝난 뒤: 옵트아웃과 연장 옵션
  function ctEnd(st) {
    const C = contractOf(st), y = st.lg.year, more = C.yrs.some(x => x[0] > y), need = (title, body, opts) => { mail(st, { cat: '중요', from: '에이전트', title, body, need: { kind: 'copt', opts } }, true); return true; };
    if (C.out && C.out <= y && more) { C.out = 0; const L = C.yrs.filter(x => x[0] > y); return need('📝 옵트아웃을 쓸까?', `계약에 넣은 옵트아웃을 쓸 수 있다. 남은 계약은 ${L[0][0]}~${L[L.length - 1][0]}년, 연 ${wonTxt(L[0][1])}이다.\n쓰면 남은 계약을 포기하고 바로 FA 시장에 나간다.`, [['stay', '남은 계약을 지킨다'], ['fa', '옵트아웃 — FA 시장으로']]); }
    const E = C.ext; if (!E || more || E.from !== y + 1) return false;
    const want = faBase(faVal(st)) * Math.max(0.8, faNeedOf(st, st.lg.my)) >= E.sal * 0.9, t = `${E.from}${E.n > 1 ? `~${E.from + E.n - 1}` : ''}년, 연 ${wonTxt(E.sal)}`;
    if (E.who !== 'me' && !want) { C.ext = null; return need('📝 구단이 연장 옵션을 쓰지 않았다', `${t} 연장 옵션을 구단이 포기했다. 이제 자유롭게 협상할 수 있다.`, [['fa', 'FA 시장으로'], ['keep', '원소속팀과 1년 계약 협상']]); }
    if (E.who === 'club') { ctExtend(st); return true; }
    return need(`📝 ${E.n}년 연장 옵션`, `${t}. ${E.who === 'both' ? '구단은 연장을 원한다. ' : ''}연장할지 내가 정한다.`, [['ext', '연장한다'], ['fa', '연장하지 않고 FA 시장으로']]);
  }
  function ctExtend(st) {
    const C = contractOf(st), E = C.ext; if (!E) return; for (let i = 0; i < E.n; i++) C.yrs.push([E.from + i, E.sal]); if (C.opts) C.opts.y1 += E.n; C.total = (C.total || 0) + E.sal * E.n; C.ext = null;
    mail(st, { cat: '중요', from: `${tName(st, st.lg.my)} 운영팀`, title: `✍️ 계약 ${E.n}년 연장`, body: `${E.from}${E.n > 1 ? `~${E.from + E.n - 1}` : ''}년 연 ${wonTxt(E.sal)}. 옵션 조건은 그대로 이어진다.` }, true); log(st, `계약 ${E.n}년 연장 (연 ${wonTxt(E.sal)})`);
  }
  function ctEndAns(st, opt) {
    const C = contractOf(st), y = st.lg.year; if (opt === 'stay') return; if (opt === 'ext') return ctExtend(st);
    C.ext = null; C.out = 0; C.yrs = C.yrs.filter(x => x[0] <= y); if (C.opts) C.opts.y1 = Math.min(C.opts.y1, y);
    if (opt === 'keep') negStart(st, yearForm(st), salOf(st, y) || B.money.minSal, faSeasons(st), faNeed(st) + 99); else faStart(st);
  }
  function ctTable(st, o, start) {
    const c = o.ct; if (!c) return '';
    const endAge = st.me.age + (start - st.lg.year) + o.yrs - 1;
    const row = (a, b) => `<div class="l-ctr small"><span>${a}</span><span>${b}</span></div>`;
    return `<div class="panel small"><h3>계약 세부 조건</h3>${row('계약 유형', c.type === 'own' ? '직접 짠 계약' : c.type === 'perf' ? '성과형 (낮은 보장 · 큰 옵션)' : 'FA 다년계약')}${row('계약 기간', `${o.yrs}년 (${start}~${start + o.yrs - 1})`)}${row('계약금', wonTxt(c.bon) + (c.bon ? ' (서명 때 지급)' : ''))}${row('연봉', wonTxt(c.sal))}${row('보장 총액', wonTxt(c.G))}${row('최대 옵션', wonTxt(c.maxTot))}${row('최대 총액', wonTxt(c.G + c.maxTot))}${row('예상 보직', esc(o.role || '-'))}${c.ext || c.out ? row('계약이 끝날 때', ctExtTxt(c)) : ''}${row('계약 종료 시 나이', endAge + '세')}
      <div class="small" style="margin-top:4px"><b>세부 옵션 (매 정규시즌)</b></div>${c.opts.map(x => row(ctOptTxt(x), wonTxt(x.amt))).join('')}<div class="tiny muted">매년 최대 ${wonTxt(c.yMax)}, ${o.yrs}년간 최대 ${wonTxt(c.maxTot)}. 타율은 규정타석, 평균자책점은 ${isP(st.me.pos) && st.me.pos !== 'SP' ? `${CT.rpG}경기 등판` : '규정이닝'}을 채워야 센다. 정산은 시즌 끝, 기록 정정 땐 차액만.</div></div>`;
  }
  // 서명: 계약금 지급 · 연봉 · 옵션 목록
  function ctSign(st, o, C, start) {
    const c = o.ct; if (!c) return;
    C.yrs = C.yrs.filter(x => x[0] < start); for (let i = 0; i < o.yrs; i++) C.yrs.push([start + i, c.sal]);
    C.kind = c.type === 'perf' ? 'FA 성과형' : 'FA'; C.total = c.G; C.bon = c.bon; C.opt = null;
    C.ext = c.ext ? Object.assign({ from: start + o.yrs }, c.ext) : null; C.out = c.out ? start + c.out - 1 : 0;
    C.opts = { y0: start, y1: start + o.yrs - 1, list: c.opts.map(x => Object.assign({}, x)), yMax: c.yMax, paid: {} };
    if (c.bon) { const net = Math.round(c.bon * (1 - C.fee / 100)); st.money = (st.money || 0) + net; st.earned = (st.earned || 0) + net; if (typeof mLed === 'function') mLed(st, 'FA 계약금', net); }
  }
  function ctVal(st, x, y) {
    const s = st.lg.cur.stats.ME || T.emptyStat(), b = s.b, p = s.p, ip = p.outs / 3;
    switch (x.k) {
      case 'H': return { v: b.H }; case 'RBI': return { v: b.RBI }; case 'SB': return { v: b.SB }; case 'SV': return { v: p.SV }; case 'HLD': return { v: p.HLD }; case 'CH': return { v: st.lg.cur.champion === st.lg.my ? 1 : 0 };
      case 'PA': return { v: b.PA }; case 'HR': return { v: b.HR }; case 'IP': return { v: Math.floor(ip) }; case 'W': return { v: p.W }; case 'G': return { v: p.G }; case 'K': return { v: p.K };
      case 'AVG': return { v: b.AB ? b.H / b.AB : 0, q: b.PA >= CT.regPA, need: `규정타석 ${CT.regPA}` };
      case 'ERA': { const rp = st.me.pos !== 'SP'; return { v: p.outs ? p.ER * 27 / p.outs : 99, q: rp ? p.G >= CT.rpG : ip >= CT.regIP, need: rp ? `${CT.rpG}경기` : `규정이닝 ${CT.regIP}` }; }
      case 'GG': { const h = st.hist[st.hist.length - 1]; return { v: h && h.year === y && (h.aw || []).some(a => /골든글러브/.test(a)) ? 1 : 0 }; }
    }
    return { v: 0 };
  }
  const ctOk = (x, r) => x.k === 'ERA' ? r.q && r.v <= x.n : x.k === 'AVG' ? r.q && r.v >= x.n : r.v >= x.n;
  // 시즌 끝 정산 (18-1 방식을 옵션마다: 다시 열면 차액만)
  function ctSettle(st) {
    const C = contractOf(st), y = st.lg.year, O = C && C.opts; if (!O || y < O.y0 || y > O.y1) return;
    const P = O.paid[y] || (O.paid[y] = {}); let diff = 0; const lines = [];
    for (const x of O.list) { const r = ctVal(st, x, y), want = ctOk(x, r) ? x.amt : 0, d = want - (P[x.k] || 0); diff += d; P[x.k] = want; lines.push(`${want ? '✅' : '·'} ${ctOptTxt(x)} — 실제 ${x.k === 'AVG' ? f3(r.v) : x.k === 'ERA' ? f2(r.v) : x.k === 'GG' ? (r.v ? '수상' : '미수상') : x.k === 'CH' ? (r.v ? '우승' : '실패') : r.v}${r.q === false ? ` (${r.need} 미달)` : ''}${want ? ` · ${wonTxt(want)}` : ''}`); }
    if (!diff && O.done === y) return; O.done = y;
    if (diff > 0) { const net = Math.round(diff * (1 - C.fee / 100)); st.money = (st.money || 0) + net; st.earned = (st.earned || 0) + net; }
    const tot = Object.values(P).reduce((a, v) => a + v, 0);
    mail(st, { cat: '구단', from: '운영팀', title: tot ? `💰 ${y} 옵션 정산 ${wonTxt(tot)}` : `${y} 옵션 미달`, body: `${lines.join('\n')}\n\n올해 최대 ${wonTxt(O.yMax)} 중 ${wonTxt(tot)}${diff && diff !== tot ? ` (이번 정정 차액 ${wonTxt(diff)})` : ''}. 수수료 ${C.fee}% 별도.` }, true);
  }
  // 시즌 탭: 올해 옵션 진행 (시즌 막판 고민거리)
  function ctPanel(st) {
    if (st.phase !== 'pro' || !st.lg) return ''; const C = contractOf(st), y = st.lg.year, O = C && C.opts; if (!O || y < O.y0 || y > O.y1) return '';
    const cur = st.lg.cur, left = cur.phase === 'reg' ? (cur.sched || []).slice(cur.day).filter(d => (d || []).some(([a, h]) => a === st.lg.my || h === st.lg.my)).length : 0;
    const rows = O.list.map(x => { const r = ctVal(st, x, y), ok = ctOk(x, r), pct = x.k === 'GG' || x.k === 'CH' ? (ok ? 100 : 0) : x.k === 'ERA' ? (r.v <= x.n ? 100 : Math.round(x.n / r.v * 100)) : Math.min(100, Math.round(r.v / x.n * 100));
      const rem = !ok && ['PA', 'HR', 'IP', 'W', 'G', 'K', 'H', 'RBI', 'SB', 'SV', 'HLD'].includes(x.k) ? ` · ${x.n - r.v}${{ H: '개', RBI: '점', SB: '개', SV: '개', HLD: '개', PA: '타석', HR: '개', IP: '이닝', W: '승', G: '경기', K: '개' }[x.k]} 남음` : r.q === false ? ` · ${r.need} 필요` : '';
      return `<div class="row"><span class="tiny" style="min-width:110px">${esc(ctOptTxt(x))}</span><div class="l-bar" style="margin:0 6px"><i style="width:${pct}%"></i></div><span class="tiny">${x.k === 'AVG' ? f3(r.v) : x.k === 'ERA' ? f2(r.v) : x.k === 'GG' || x.k === 'CH' ? '시즌 뒤' : r.v}${ok ? ' ✅' : ''}${rem} · ${wonTxt(x.amt)}</span></div>`; }).join('');
    return `<div class="panel small"><h3>📑 ${y} 계약 옵션 (${C.kind})</h3>${rows}<div class="tiny muted">${left ? `남은 경기 ${left} · ` : ''}올해 최대 ${wonTxt(O.yMax)} · 계약 ${O.y0}~${O.y1} · 보장 총액 ${wonTxt(C.total || 0)}${C.bon ? ` (계약금 ${wonTxt(C.bon)})` : ''}${C.ext ? ` · ${C.ext.from}년부터 ${C.ext.n}년 연장 ${{ me: '선수', club: '구단', both: '상호' }[C.ext.who]} 옵션` : ''}${C.out ? ` · ${C.out}시즌 뒤 옵트아웃 가능` : ''}</div></div>`;
  }
  // ---------- 34-2 브랜드 가치와 광고 [추가방안4]: 인기도(팬 관심도는 입력 하나) · 스폰서 제안 · 장비 후원 · 유니폼 판매 순위 · 팬 사인회 ----------
  // 산식·광고료 범위는 원문 [미정] → [기본값 M9]. 야구 외 생활은 최소화: 메일과 패널로만, 능력치 영향 없음
  const BD = {
    w: { perf: 0.30, fan: 0.20, club: 0.10, nat: 0.10, post: 0.10, rec: 0.10, one: 0.10 }, keep: 0.4,
    offer: 45, fee: B0 => Math.round(B0 * B0 * 2.5 / 100) * 100, raiseP: 0.5, raise: 1.15, sched: 0.95,
    gear: [['bat', 40, '배트 후원'], ['glove', 50, '글러브 후원'], ['spike', 55, '스파이크 후원'], ['wear', 70, '스포츠 의류 모델'], ['sig', 85, '개인 시그니처 장비 출시']], sign: 60,
    brand: ['스포츠 의류 브랜드', '음료 회사', '아웃도어 브랜드', '스포츠 용품 회사', '건강식품 회사'],
  };
  const BD_KO = { perf: '경기 성적', fan: '팬 관심도', club: '소속 구단 인기', nat: '국가대표 활약', post: '포스트시즌 활약', rec: '대기록·수상', one: '원클럽 경력' };
  const BD_WHY = { perf: '올 시즌 성적을 보고', fan: '팬들 사이 인기를 보고', club: '구단 인기와 함께', nat: '지난 국가대표 대회에서의 활약을 보고', post: '가을야구 활약을 보고', rec: '수상 소식을 보고', one: '한 팀에서 오래 뛴 모습을 보고' };
  const bdOf = st => st.brand || (st.brand = { v: null, part: null, y: null, ads: [], gear: {}, his: [] });
  function bdParts(st) {
    const lg = st.lg, y = lg.year, h = st.hist[st.hist.length - 1], cur = h && h.year === y ? h : null;
    const war = cur ? ((cur.rb && cur.rb.war) || 0) + ((cur.rp && cur.rp.war) || 0) : 0;
    const L = (lg.hist || []).slice(-3).map(x => (x.stand || []).find(s => s.id === lg.my)).filter(Boolean), wp = L.length ? L.reduce((a, s) => a + s.w / Math.max(1, s.w + s.l), 0) / L.length : 0.5;
    const nr = ((st.natl && st.natl.rec) || []).filter(r => r.y === y), nat = Math.min(100, nr.reduce((a, r) => a + 40 + ({ 금메달: 40, 은메달: 25, 동메달: 15 }[r.medal] || 0), 0));
    const lh = (lg.hist || []).slice(-1)[0], post = lh && lh.year === y ? (lh.champion === lg.my ? 100 : JSON.stringify(lh.post || '').indexOf('"' + lg.my + '"') >= 0 ? 50 : 0) : 0;
    const aw = cur ? (cur.aw || []).length : 0, nk = (st.nick || []).filter(x => x.date && x.date.slice(0, 4) === String(y) && !x.hide).length;
    const pro = st.hist.filter(x => x.team && (x.lv === '1군' || x.lv === '퓨처스')), tn = tName(st, lg.my), same = pro.filter(x => x.team === tn).length, onlyOne = pro.every(x => x.team === tn);   // hist.team = 구단 이름
    return { perf: Math.max(0, Math.min(100, Math.round(war * 12))), fan: Math.round(st.fan == null ? REL.fan0 : st.fan), club: Math.max(0, Math.min(100, Math.round((wp - 0.35) * 300))), nat, post, rec: Math.min(100, aw * 30 + nk * 25), one: same >= 5 ? Math.min(100, (same - 4) * 15 * (onlyOne ? 1 : 0.5)) : 0 };
  }
  // 해마다 겨울(다음 시즌 직전): 인기도 갱신 → 장비 후원 · 유니폼 순위 · 사인회 · 스폰서 제안
  function bdYear(st) {
    if (st.phase !== 'pro' || !st.lg) return;
    const lg = st.lg, y = lg.year, D = bdOf(st); if (D.y === y) return;
    const P = bdParts(st), raw = Object.keys(BD.w).reduce((a, k) => a + BD.w[k] * P[k], 0);
    const v = Math.round(D.v == null ? raw : (1 - BD.keep) * raw + BD.keep * D.v);
    D.v = v; D.part = P; D.y = y; D.his.push([y, v]); if (D.his.length > 40) D.his.shift();
    const top = Object.keys(BD.w).sort((a, b) => BD.w[b] * P[b] - BD.w[a] * P[a])[0];
    // 유니폼 판매 순위 (구단 안): 동료는 능력·나이로 어림 [기본값 M9]
    const mates = myTeam(st).roster.map(id => lg.players[id]).filter(p => p && p.id !== 'ME').map(p => Math.max(0, (M.dispOvr(p.r, p.pos) - 60) * 2.5 - Math.max(0, (p.age || 28) - 33) * 3));
    D.rank = 1 + mates.filter(x => x > v).length;
    const lines = [`인기도 ${v} / 100${D.his.length > 1 ? ` (작년 ${D.his[D.his.length - 2][1]})` : ''}`, Object.keys(BD.w).map(k => `${BD_KO[k]} ${P[k]}`).join(' · '), `${tName(st, lg.my)} 유니폼 판매 순위: 팀 내 ${D.rank}위`];
    if (v >= BD.sign) { lines.push('팬 사인회 초청이 왔다 (비시즌 하루).'); fanAdd(st, 1, '팬 사인회'); }
    for (const [k, t, nm] of BD.gear) { if (k === 'bat' && isP(st.me.pos)) continue; if (v >= t && !D.gear[k]) { D.gear[k] = y; lines.push(`새 후원: ${nm}${k === 'sig' ? ' — 내 이름이 들어간 장비가 나온다' : ''}`); if (k === 'sig') log(st, '개인 시그니처 장비 출시'); } }
    mail(st, { cat: '사람', from: '에이전트', title: `📣 ${y} 인기도 ${v}`, body: lines.join('\n') + '\n\n야구 외 일정은 최소로 잡는다. 능력치에는 영향이 없다.' }, true);
    D.ads = D.ads.filter(a => a.y1 > y);
    if (v >= BD.offer && !D.ads.length) {
      const R = rng(st, 'bd|' + y), yrs = R() < 0.5 ? 1 : 2, shoots = 2 + Math.floor(R() * 2), b = BD.brand[Math.floor(R() * BD.brand.length)];
      D.off = { y, b, fee: BD.fee(v), yrs, shoots, why: BD_WHY[top], step: 0 };
      bdMail(st);
    }
  }
  function bdMail(st) {
    const o = bdOf(st).off; if (!o) return;
    const opts = o.step ? [['ok', '계약 수락'], ['no', '거절']] : [['ok', '계약 수락'], ['raise', '광고료 인상 요청'], ['sched', '촬영 일정 조정 요청'], ['no', '거절']];
    mail(st, { cat: '중요', from: '에이전트', title: `📣 ${o.b} 광고 제안${o.step ? ' (수정안)' : ''}`, body: `${o.why} ${o.b}에서 연락이 왔어. 계약 기간은 ${o.yrs}년이고 광고료는 연간 ${wonTxt(o.fee)}이야. 대신 비시즌에 촬영 일정 ${o.shoots}번을 소화해야 해.`, need: { kind: 'ad', soft: true, exp: '답이 없으면 거절로 처리한다', opts }, due: st.lg.year === o.y ? ymd(o.y + 1, 1, 19) : addDays(st.date, 7) }, true);   // 겨울 제안은 새 시즌 2주 차까지
  }
  function bdAnswer(st, m, opt) {
    const D = bdOf(st), o = D.off; if (!o) return; const C = contractOf(st), fee = (C && C.fee) || 0;
    if (opt === 'ok') {
      const a = { b: o.b, fee: o.fee, y0: o.y + 1, y1: o.y + o.yrs, shoots: o.shoots, paid: {} }; D.ads.push(a); D.off = null; bdPay(st);   // 이미 새 시즌이면 바로 입금
      m.body += `\n\n— 계약 —\n${a.y0}${o.yrs > 1 ? `~${a.y1}` : ''} 연 ${wonTxt(a.fee)} · 촬영 ${a.shoots}번 · 에이전트 수수료 ${fee}%`; log(st, `${o.b} 광고 계약 (연 ${wonTxt(o.fee)})`);
    } else if (opt === 'raise') {
      if (rng(st, 'bdr|' + o.y)() < BD.raiseP) { o.fee = Math.round(o.fee * BD.raise / 100) * 100; o.step = 1; m.body += '\n\n— 인상 요청을 전했다 —'; bdMail(st); }
      else { D.off = null; m.body += '\n\n— 브랜드가 제안을 거둬들였다 —'; }
    } else if (opt === 'sched') { o.shoots = Math.max(1, o.shoots - 1); o.fee = Math.round(o.fee * BD.sched / 100) * 100; o.step = 1; m.body += '\n\n— 촬영 일정 조정을 요청했다 —'; bdMail(st); }
    else { D.off = null; m.body += '\n\n— 거절했다 —'; }
  }
  // 새 시즌 첫날: 그해 광고료 입금 (자금 원장)
  function bdPay(st, y) {
    const D = st.brand; if (!D) return; y = y || st.lg.year; const C = contractOf(st), fee = (C && C.fee) || 0;
    for (const a of D.ads) if (y >= a.y0 && y <= a.y1 && !a.paid[y]) { const net = Math.round(a.fee * (1 - fee / 100)); a.paid[y] = net; st.money = (st.money || 0) + net; st.earned = (st.earned || 0) + net; mLed(st, `광고 수입 (${a.b})`, net); }
  }
  function bdPanel(st) {
    const D = st.brand; if (st.phase !== 'pro' || !D || D.v == null) return '';
    const gear = BD.gear.filter(([k]) => D.gear[k]).map(([, , nm]) => nm), ads = D.ads.filter(a => a.y1 >= st.lg.year);
    return `<div class="panel small"><h3>📣 인기도·광고</h3><div class="row"><b>${D.v}</b><div class="l-bar" style="margin:0 6px"><i style="width:${D.v}%"></i></div><span class="tiny">팀 내 유니폼 판매 ${D.rank}위</span></div>
      <div class="tiny muted">${Object.keys(BD.w).map(k => `${BD_KO[k]} ${D.part[k]}`).join(' · ')}</div>
      ${ads.length ? ads.map(a => `<div class="tiny">광고: ${esc(a.b)} ${a.y0}~${a.y1} 연 ${wonTxt(a.fee)} · 촬영 ${a.shoots}번</div>`).join('') : '<div class="tiny muted">광고 계약 없음</div>'}${gear.length ? `<div class="tiny">후원: ${gear.join(' · ')}</div>` : ''}<div class="tiny muted">겨울마다 갱신 · 능력치 영향 없음</div></div>`;
  }
  // ---------- 33-5 커리어 분기점 [추가방안4]: 투타 전향 · 마무리 전환 · 전문 대타(지명타자) · 장기 부상 뒤 포지션 전환 · 해외 연수 ----------
  // 일반 사건보다 드물게: 시즌 끝에 한 해 하나까지, 종류마다 커리어 한 번. 발생 빈도·테스트 판정은 원문 [미정] → [기본값 M9]
  // 사이드암 전향·스위치히터·제2의 전성기는 33-6 타격폼·투구폼(2차-9)과 함께 넣는다. 방출 위기는 기존 18-3 은퇴 권유(재도전·상담·은퇴)가 맡는다
  const BP = {
    // conv: 경로 검증(M9) 뒤 — 테스트는 지금 투구 능력치가 아니라 어깨·투수 잠재력·정신력으로 본다 (야수의 투구 능력치는 30~40에서 안 자라 늘 떨어졌다).
    //   pot 80 → 65 (야수의 투수 잠재력은 대개 65~80). 점수 = 어깨×0.4 + 투수 잠재력 평균×0.4 + 정신력×0.2 ± 8 [기본값 M9]
    conv: { y: [3, 9], age: 30, form: 45, arm: 60, pot: 65, p: 0.5, pass: 60, wA: 0.4, wP: 0.4, wM: 0.2, noise: 8 },
    cl: { y: 2, stuff: 65, sta: 45, p: 0.5 },
    dh: { age: 30, def: 45, bat: 65, p: 0.5 },
    inj: { days: 60, age: 27, prof: 60, to: { C: '1B', SS: '3B', '2B': '1B', CF: 'LF' } },
    camp: { y: 3, age: 23, pot: 85, p: 0.4, credit: 15 },
  };
  const bpOf = st => st.bp || (st.bp = { done: {}, y: null, log: [] });
  const avgK = (r, ks) => ks.reduce((a, k) => a + (r[k] || 0), 0) / ks.length;
  function bpMail(st, k, from, title, body, opts) { const B0 = bpOf(st); B0.y = st.lg.year; B0.done[k] = st.lg.year; B0.log.push([st.lg.year, k]); mail(st, { cat: '중요', from, title: `🔀 ${title}`, body, need: { kind: 'bp', k, opts } }, true); }
  // 시즌 끝 (18-3 커리어 후반과 같은 때)
  function bpSeason(st) {
    if (st.phase !== 'pro' || !st.lg || st.svc) return; const B0 = bpOf(st), y = st.lg.year, me = st.me, r = me.r; if (B0.y === y) return;
    const R = rng(st, 'bp|' + y), form = yearForm(st), pit = isP(me.pos), name = me.name.slice(1) || me.name;
    const C = BP.conv;
    if (!pit && !B0.done.conv && st.proYear >= C.y[0] && st.proYear <= C.y[1] && me.age <= C.age && form < C.form && r.arm >= C.arm && avgK(me.pot, PIT) >= C.pot && R() < C.p)
      return bpMail(st, 'conv', '퓨처스 투수코치', '투수 테스트 제안', `"${name}아, 네가 ${POS_KO[me.pos]}로 뛰는 모습을 오래 지켜봤다. 그런데 솔직히 네 송구를 볼 때마다 투수를 한번 시켜 보고 싶다는 생각이 들더라. 이번 마무리캠프에서 투수 테스트를 받아볼 생각은 없니?"\n\n전향은 성공이 보장되지 않는다. 투구 능력은 지금 가진 값에서 시작하고, 새 보직 숙련은 처음부터 쌓는다.`, [['test', '투수 테스트에 참가한다'], ['two', '투타 겸업을 요청한다'], ['stay', `${POS_KO[me.pos]}로 계속 도전한다`], ['agent', '에이전트와 상담한 뒤 결정한다']]);
    const L = BP.cl;
    if (me.pos === 'SP' && !B0.done.cl && st.proYear >= L.y && Math.max(r.stf, r.vel) >= L.stuff && r.sta <= L.sta && R() < L.p)
      return bpMail(st, 'cl', mgrTitle(st), '마무리 전환 제안', `결론: 네 공은 짧게 던질 때 더 무섭다.\n이유: 구위 ${Math.round(Math.max(r.stf, r.vel))} · 체력 ${Math.round(r.sta)}. 선발로는 5회 이후가 버겁다.\n선발을 내려놓고 뒷문을 맡아 볼 생각이 있나?`, [['ok', '선발 포기 — 불펜(마무리 후보)으로'], ['stay', '선발 경쟁을 계속한다']]);
    const D = BP.dh;
    if (!pit && me.pos !== '1B' && !B0.done.dh && me.age >= D.age && r.def <= D.def && avgK(r, ['con', 'pow', 'eye']) >= D.bat && R() < D.p)
      return bpMail(st, 'dh', mgrTitle(st), '전문 타자 전환 제안', `결론: 방망이는 여전한데 수비 범위가 줄었다.\n이유: 수비 ${Math.round(r.def)} · 타격 ${Math.round(avgK(r, ['con', 'pow', 'eye']))}.\n지명타자로 수비 부담을 줄이면(1루 수비는 가끔) 타석에 더 집중할 수 있다.`, [['ok', '새 보직을 받아들인다 (지명타자)'], ['stay', `${POS_KO[me.pos]} 수비를 계속한다`]]);
    const K = BP.camp;
    if (!B0.done.camp && st.proYear <= K.y && me.age <= K.age && st.lvl !== 'kbo' && avgK(me.pot, mainK(me)) >= K.pot && R() < K.p)
      return bpMail(st, 'camp', `${tName(st, st.lg.my)} 육성팀`, '해외 연수 대상 선정', `구단 특별 육성 대상으로 뽑혔다. 비시즌에 해외 교육리그 연수를 다녀올 수 있다.\n국내에 남아 개인 훈련을 해도 된다.`, [['go', '연수에 참가한다'], ['home', '국내 개인 훈련']]);
  }
  // 매일: 장기 부상이 끝나면 포지션 전환 분기
  function bpDaily(st) {
    if (st.phase !== 'pro') return; const B0 = bpOf(st), I = st.inj, me = st.me;
    if (I && !B0.inj && dayDiff(I.from, I.back) >= BP.inj.days) B0.inj = { pos: me.pos, days: dayDiff(I.from, I.back), part: I.part };
    if (!I && B0.inj) {
      const x = B0.inj; B0.inj = null; const to = BP.inj.to[me.pos];
      if (!to || B0.done.inj || me.age < BP.inj.age || me.pos !== x.pos) return;
      bpMail(st, 'inj', '팀 닥터 · ' + mgrTitle(st), '부상 뒤 포지션 상담', `${x.part} 부상으로 ${x.days}일을 쉬었다. ${POS_KO[me.pos]} 수비 부담을 그대로 지기는 어렵다는 소견이다.\n${POS_KO[to]}로 옮기면 몸 부담이 준다. 재활을 이어 가며 원래 자리를 지켜도 된다.`, [['ok', `${POS_KO[to]}로 전환한다`], ['stay', '재활을 이어 가며 자리를 지킨다']]);
    }
  }
  function bpConvPos(st, to, why) { const me = st.me, old = me.pos; me.pos = to; if (!isP(old) && !isP(to) && me.sub.indexOf(old) < 0) me.sub.push(old); me.sub = me.sub.filter(p => p !== to); if (isP(to)) me.sub = []; log(st, `${why}: ${POS_KO[old]} → ${POS_KO[to]}`); if (st.lg) { st.grant = null; st.trial = null; } }
  function bpAnswer(st, m, opt) {
    const k = m.need.k, me = st.me, r = me.r, add = t => { m.body += `\n\n— ${t} —`; };
    if (k === 'conv') {
      if (opt === 'test') {
        const C = BP.conv, base = C.wA * r.arm + C.wP * avgK(me.pot, ['vel', 'ctl', 'stf', 'brk']) + C.wM * (r.men || 0), sc = Math.round(base + (rng(st, 'bpT|' + st.lg.year)() * 2 - 1) * C.noise), ok = sc >= C.pass;
        mail(st, { cat: '중요', from: '퓨처스 투수코치', title: `투수 테스트 결과: ${ok ? '합격' : '아직'}`, body: `테스트 점수 ${sc} (기준 ${BP.conv.pass} · 어깨·투수로 클 여지·마운드 배짱을 본다) · 어깨 ${Math.round(r.arm)} · 정신력 ${Math.round(r.men || 0)} · 지금 구속 ${Math.round(r.vel)} · 제구 ${Math.round(r.ctl)} · 구위 ${Math.round(r.stf)} · 변화구 ${Math.round(r.brk)}\n${ok ? '내년부터 투수(구원)로 간다. 투구 능력은 지금 값에서 시작하고, 성장은 투수 능력치로 쌓인다.' : '아직 마운드에 세우기는 이르다. 지금 자리에서 다시 시작하자.'}` }, true);
        if (ok) bpConvPos(st, 'RP', '투수 전향'); add(ok ? '테스트 합격 — 투수 전향' : '테스트 불합격');
      } else if (opt === 'two' || opt === 'agent') {
        add(opt === 'two' ? '겸업 요청' : '에이전트 상담');
        const body = opt === 'two' ? '구단은 1군 투타 겸업 엔트리를 아직 운영하지 않는다. 테스트를 먼저 받아 보고, 합격하면 투수로 가는 길만 열려 있다.' : `에이전트: "장점은 새 커리어, 단점은 지금까지 쌓은 타격 숙련을 내려놓는 거야. 지금 타격 폼 ${yearForm(st)}, 어깨 ${Math.round(r.arm)}. 테스트만 받아 보는 건 손해가 없어."`;
        mail(st, { cat: '중요', from: opt === 'two' ? '퓨처스 투수코치' : '에이전트', title: '🔀 투수 테스트 — 다시 결정', body, need: { kind: 'bp', k: 'conv', opts: [['test', '투수 테스트에 참가한다'], ['stay', `${POS_KO[me.pos]}로 계속 도전한다`]] } }, true);
      } else add(`${POS_KO[me.pos]}로 계속 도전`);
    } else if (k === 'cl') { if (opt === 'ok') { bpConvPos(st, 'RP', '마무리 전환'); add('불펜으로 간다'); } else add('선발 경쟁 지속'); }
    else if (k === 'dh') { if (opt === 'ok') { me.prof = me.prof || {}; me.prof['1B'] = Math.max(me.prof['1B'] || 0, BP.inj.prof); bpConvPos(st, 'DH', '전문 타자 전환'); if (me.sub.indexOf('1B') < 0) me.sub.push('1B'); add(`지명타자로 간다. 1루 수비도 가끔 본다 (1루 숙련 ${me.prof['1B']}에서 시작)`); } else add('수비 포지션 유지'); }   // M9: 진짜 지명타자 포지션 (예전에는 1루수로 옮겼다)
    else if (k === 'inj') { const to = BP.inj.to[me.pos]; if (opt === 'ok' && to) { me.prof = me.prof || {}; me.prof[to] = Math.max(me.prof[to] || 0, BP.inj.prof); bpConvPos(st, to, '부상 뒤 포지션 전환'); add(`${POS_KO[to]}로 전환 (숙련 ${me.prof[to]}에서 시작)`); } else add('재활 지속'); }
    else if (k === 'camp') { if (opt === 'go') { st.credit = r2((st.credit || 0) + BP.camp.credit); log(st, '해외 연수 참가'); add(`연수 참가 — 성장 크레딧 +${BP.camp.credit}`); } else add('국내 개인 훈련'); }
  }
  function bpPanel(st) {
    const B0 = st.bp; if (!B0 || !B0.log.length) return '';
    const KO = { conv: '투타 전향', cl: '마무리 전환', dh: '전문 타자 전환', inj: '부상 뒤 포지션 전환', camp: '해외 연수' };
    return `<div class="panel small"><h3>🔀 커리어 분기점</h3>${B0.log.map(([y, k]) => `<div class="tiny">${y} · ${KO[k] || k}</div>`).join('')}</div>`;
  }
  // ---------- 32-4 감독·단장·구단주의 권한과 갈등 [추가방안4] ----------
  // 내 구단 프런트(단장·구단주·수석코치·코치·퓨처스 감독)에 이름과 성향을 붙이고, 감독과 단장의 엇갈린 판단을 '구단 내부 소식'으로 알린다.
  // 갈등은 19-3 프런트 신뢰(mgT.trust)와 32-1 약속 장부로 이어진다. 9-1 요청 상대에 단장·구단주를 넣는 것은 원문 [미정] → 넣지 않음. 수치는 [기본값 M9]
  const FC = {
    gm: { youth: '유망주 육성 우선', win: '즉시 전력 우선', cost: '비용 관리 우선' },
    own: { spend: ['투자 확대', 3], keep: ['현상 유지', 6], save: ['긴축 운영', 8] },   // [이름, 목표 순위(이내)]
    p: 0.35, days: [1, 15], trust: 2, gap: 3, ownChg: 0.03, meet: { yrs: 4, one: 8 },
  };
  const fcName = (st, key) => { const h = T.hash(st.seed + '|fcn|' + key); return MG_SUR[h % MG_SUR.length] + MG_GIV[Math.floor(h / MG_SUR.length) % MG_GIV.length]; };
  const fcPick = (st, key, arr) => arr[T.hash(st.seed + '|fcp|' + key) % arr.length];
  function fcOf(st, tid) {
    tid = tid || st.lg.my; const F = st.front || (st.front = {}); if (F[tid]) return F[tid];
    return (F[tid] = { gm: { name: fcName(st, 'gm|' + tid), s: fcPick(st, 'gm|' + tid, Object.keys(FC.gm)) }, own: { name: fcName(st, 'own|' + tid), s: fcPick(st, 'own|' + tid, Object.keys(FC.own)), n: 0 }, hc: fcName(st, 'hc|' + tid), bc: fcName(st, 'bc|' + tid), pc: fcName(st, 'pc|' + tid), fm: fcName(st, 'fm|' + tid), news: [], meet: null, ev: {} });
  }
  function fcNews(st, F, title, body, opt) { F.news.unshift(`${st.date} ${title}`); F.news = F.news.slice(0, 12); mail(st, Object.assign({ cat: '구단', from: '구단 내부 소식', title: `🏢 ${title}`, body }, opt || {}), true); }
  const fcRank = st => { const S = M.leagueStandings(st.lg); return 1 + S.findIndex(s => s.id === st.lg.my); };
  // 시즌 첫날: 구단주 신년 목표 (3% 확률로 구단주 교체 → 성향 다시 뽑기)
  function fcSeason(st) {
    if (st.phase !== 'pro' || !st.lg) return; const F = fcOf(st), y = st.lg.year, R = rng(st, 'fcs|' + y), ok = Object.keys(FC.own);
    if (F.own.y0 && R() < FC.ownChg) { const old = F.own.name; F.own = { name: fcName(st, 'own|' + st.lg.my + '|' + y), s: fcPick(st, 'own|' + st.lg.my + '|' + y, ok), n: 0 }; fcNews(st, F, '구단주 교체', `${old} 구단주가 물러나고 ${F.own.name} 구단주가 왔다. 운영 방침: ${FC.own[F.own.s][0]}.`); }
    F.own.y0 = F.own.y0 || y; F.ev = {};
    const [nm, goal] = FC.own[F.own.s], d = mgT(st, st.lg.my), m = mgM(st, st.lg.my);
    fcNews(st, F, `${y} 구단주 신년 메시지`, `${F.own.name} 구단주: "${nm}. 올해 목표는 ${goal}위 이내다."\n단장 ${F.gm.name} (${FC.gm[F.gm.s]}) · 감독 ${m ? m.name : '-'}${d ? ` · 감독을 보는 프런트: ${ivFront(d.trust)}` : ''}`);
  }
  // 매달 1·15일 (정규시즌): 감독과 단장의 판단이 엇갈리는 사건 한 건까지
  function fcDaily(st) {
    if (st.phase !== 'pro' || st.lg.cur.phase !== 'reg' || inSvc(st)) return; const day = +st.date.slice(8); if (FC.days.indexOf(day) < 0) return;
    const F = fcOf(st), d = mgT(st, st.lg.my), m = mgM(st, st.lg.my); if (!d || !m || d.acting) return;
    const R = rng(st, 'fcd|' + st.date); if (R() >= FC.p) return;
    const me = st.me, rank = fcRank(st), n = st.lg.teams.length, vet = (m.tend.youth || 0) > 0.2, young = (m.tend.youth || 0) < -0.2, cands = [];
    if (F.gm.s === 'youth' && vet && rank <= 5 && !F.ev.yv) cands.push('yv');
    if (F.gm.s === 'win' && young && !F.ev.wy) cands.push('wy');
    if (rank > n - 3 && st.date.slice(5, 7) === '07' && !F.ev.sell) cands.push('sell');
    const y = st.lg.year, F0 = F.last || (F.last = {}), ok3 = k => !F0[k] || y - F0[k] >= FC.gap;   // 같은 이야기는 3시즌에 한 번
    if (F.gm.s === 'cost' && !F.ev.cost && ok3('cost')) cands.push('cost');
    const C = contractOf(st), last = C && contractEnd(st) === st.lg.year, tv = (trustOf(st) || { v: 50 }).v;
    if (last && st.lvl === 'kbo' && tv >= 55 && (F.gm.s === 'cost' || me.age >= 31) && !F.ev.long && ok3('long') && +st.date.slice(5, 7) >= 6) cands.push('long');
    if (!cands.length) return; const k = cands[Math.floor(R() * cands.length)]; F.ev[k] = st.date; F0[k] = y;
    const hit = k === 'yv' || k === 'wy' || k === 'sell';   // 감독이 단장 뜻과 다르게 가는 경우만 프런트 신뢰에 반영
    if (hit) { d.trust = clamp(d.trust - FC.trust, 0, 100); d.log.unshift(`${st.date} 프런트 신뢰 −${FC.trust} 감독·단장 이견`); d.log = d.log.slice(0, 20); }
    const gm = `단장 ${F.gm.name}`, mg = `감독 ${m.name}`, myYoung = me.age <= 24, myVet = me.age >= 30;
    if (k === 'yv') {
      fcNews(st, F, '유망주냐 베테랑이냐', `${gm}은(는) 올해 지명한 유망주에게 기회를 주길 원하지만, ${mg}은(는) 포스트시즌 진출을 위해 베테랑 기용을 유지할 계획이다.${myYoung ? '\n단장 쪽에서 너를 더 써 보라고 감독에게 요청했다.' : myVet ? '\n감독은 당분간 너 같은 고참을 믿고 간다.' : ''}\n프런트 안에서 감독을 보는 눈이 조금 차가워졌다.`);
      if (myYoung && st.lvl === 'kbo' && !isP(me.pos) && !promOpen(st, 'start')) promNew(st, 'start', { who: '단장' });
    } else if (k === 'wy') {
      fcNews(st, F, '즉시 전력이냐 육성이냐', `${gm}은(는) 당장 성적을 낼 선수를 쓰라고 하지만, ${mg}은(는) 젊은 선수에게 시간을 더 주겠다고 버틴다.${myVet && st.lvl === 'kbo' ? '\n단장 쪽은 너 같은 경험 많은 선수를 더 쓰길 바란다.' : ''}\n프런트 안에서 감독을 보는 눈이 조금 차가워졌다.`);
      if (myVet && st.lvl === 'kbo' && !isP(me.pos) && !promOpen(st, 'start')) promNew(st, 'start', { who: '단장' });
    } else if (k === 'sell') fcNews(st, F, '트레이드 마감을 앞두고', `순위 ${rank}위. ${gm}은(는) 베테랑을 정리하고 내년을 준비하려 하지만, ${mg}은(는) 아직 포기할 때가 아니라며 반대한다.\n트레이드·방출은 단장 권한이다.\n프런트 안에서 감독을 보는 눈이 조금 차가워졌다.`);
    else if (k === 'cost') fcNews(st, F, '연봉 부담', `${gm}은(는) 선수단 연봉을 줄이자고 하고, ${mg}은(는) 전력 보강을 요구한다. 구단주 방침은 '${FC.own[F.own.s][0]}'.`);
    else if (k === 'long') mail(st, { cat: '사람', from: '에이전트', title: '🏢 감독과 단장 사이', body: `"감독님은 다음 시즌에도 너를 주전으로 기용하고 싶어 하시는데, 단장 쪽에서는 장기계약에 부담을 느끼는 것 같아."\n계약은 단장 권한이다. 감독 평가 ${trustTxt(tv)} · 단장 ${F.gm.name} (${FC.gm[F.gm.s]}).` }, true);
  }
  // 시즌 끝: 구단주 평가(목표 순위 → 프런트 신뢰) · 구단주 면담(장기계약·프랜차이즈)
  function fcYear(st) {
    if (st.phase !== 'pro' || !st.lg) return; const F = fcOf(st), d = mgT(st, st.lg.my), y = st.lg.year;
    const lh = (st.lg.hist || []).slice(-1)[0], rank = lh && lh.year === y && lh.myRank ? lh.myRank : fcRank(st), goal = FC.own[F.own.s][1];
    if (d && F.evalY !== y) { F.evalY = y; const ok = rank <= goal, dv = ok ? 5 : -Math.min(9, (rank - goal) * 3); d.trust = clamp(d.trust + dv, 0, 100); d.log.unshift(`${st.date} 구단주 평가 ${dv > 0 ? '+' : ''}${dv}`); fcNews(st, F, `${y} 구단주 평가`, `목표 ${goal}위 이내 · 결과 ${rank}위 → ${ok ? '목표 달성' : '목표 미달'}.\n${ok ? '구단주가 감독에게 힘을 실어 줬다.' : '구단주가 감독에게 책임을 묻는다는 말이 돈다.'}`); }
    if (F.meet) return; const C = contractOf(st), left = C ? C.yrs.filter(x => x[0] > y).length : 0;
    const one = st.hist.filter(x => x.team === tName(st, st.lg.my) && (x.lv === '1군' || x.lv === '퓨처스')).length, why = left >= FC.meet.yrs ? `${left}년 장기계약` : one >= FC.meet.one ? `${one}시즌을 함께한 프랜차이즈 선수` : '';
    if (!why) return; F.meet = { y, why };
    mail(st, { cat: '중요', from: `${tName(st, st.lg.my)} 구단주 ${F.own.name}`, title: '🏢 구단주 면담', body: `${why}로서 앞으로 맡아 줄 역할과 은퇴 계획을 이야기하고 싶다.`, need: { kind: 'fc', soft: true, exp: '답이 없으면 결정 보류로 남는다', opts: [['lead', '선수단 리더 역할을 맡겠다 · 이 팀에서 은퇴하고 싶다'], ['play', '실력으로만 보여 주겠다 · 은퇴는 그때 가서'], ['open', '결정을 미루겠다']] } }, true);
  }
  function fcAnswer(st, m, opt) {
    const F = fcOf(st); if (!F.meet) return; F.meet.ans = opt;
    if (opt === 'lead') { opMake(st, F); psyAdd(st, 'sat', 3, 'fcmeet', '구단주와 은퇴 계획을 나눴다'); log(st, `구단주 면담: 리더 역할 · ${tName(st, st.lg.my)}에서 은퇴 희망`); m.body += '\n\n— 구단주: "그렇게 해 주면 고맙다. 은퇴식은 우리가 챙기겠다." —'; }
    else if (opt === 'play') { log(st, '구단주 면담: 실력으로 보여 주겠다'); m.body += '\n\n— 구단주: "좋다. 기대하겠다." —'; }
    else m.body += '\n\n— 결정을 미뤘다 —';
  }
  function fcPanel(st, tid) {
    const lg = proLg(st); if (!lg) return ''; tid = tid || lg.my; const my = st.phase === 'pro' && tid === lg.my;
    const F = fcOf(st, tid), d = mgT(st, tid), m = d ? mgM(st, tid) : null;
    const rows = [['감독', m ? m.name : '-', '라인업·타순·보직·경기 교체'], ['수석코치', F.hc, '선수단 관리·감독과의 관계 중재'], ['타격·투수코치', `${F.bc} · ${F.pc}`, '훈련·폼 변경·기술 평가'], ['퓨처스 감독', F.fm, '2군 기용·승격 추천'], ['단장', `${F.gm.name} (${FC.gm[F.gm.s]})`, '계약·트레이드·방출·전력 구성'], ['구단주', `${F.own.name} (${FC.own[F.own.s][0]} · 목표 ${FC.own[F.own.s][1]}위)`, '재정 투자·장기 운영 목표']].concat(my ? [['에이전트', AGT[agentOf(st).t].n, '선수 입장 대변·협상']] : []).filter(r => r[1] !== '-');
    return `<div class="panel small"><h3>🏢 구단 권한</h3><table class="lg l-mini">${rows.map(r => `<tr><td>${r[0]}</td><td><b>${esc(r[1])}</b></td><td class="muted">${r[2]}</td></tr>`).join('')}</table>
      ${d ? `<div class="tiny">감독을 보는 프런트: ${ivFront(d.trust)} · 언론: ${ivPress(d)}</div>` : ''}${my ? `${cpLine(st)}${F.meet ? `<div class="tiny">구단주 면담 ${F.meet.y}: ${{ lead: '리더 역할 · 이 팀에서 은퇴', play: '실력으로', open: '보류' }[F.meet.ans] || '답 기다림'}</div>` : ''}
      ${F.news.length ? `<div class="tiny muted">${F.news.slice(0, 4).map(esc).join('<br>')}</div>` : ''}` : ''}</div>`;
  }
  // ---------- 33-4 비시즌을 독립된 플레이 구간으로 [추가방안4] ----------
  // 시즌 결산 때 '비시즌 달력'(원문 표 그대로 + 내 일정) 과 겨울 개인 훈련 선택. 12월 1일에 한 번 멈춰 답할 시간을 준다.
  // 효과는 준비도·새 기술·관계·캠프 평가에만 [원문]; 영구 능력치는 크레딧 투자 규칙 그대로. 해외 훈련 비용·과훈련 판정은 원문 [미정] → [기본값 M9]
  const OW = {
    opt: {
      abroad: ['개인 해외 훈련', '새로운 기술 및 스타일 테스트', '높은 비용'],
      joint: ['동료 합동 훈련', '관계, 배터리 호흡, 기술 교류', '일정 소모'],
      club: ['구단 훈련', '코치 평가와 보직 준비', '훈련 자유도 감소'],
      weight: ['웨이트 집중', '신체 관리와 피로 내성 준비', '과훈련 위험'],
      pitch: ['구종 개발', '신규 구종의 실전 등록 준비', '기존 구종 훈련 시간 감소'],
      rest: ['휴식 및 재활', '부상 관리와 컨디션 회복', '실전 준비 기회 감소'],
    },
    camp: { abroad: 1, joint: 0.5, club: 1.5, weight: 0.5, pitch: 0, rest: -1.5 },   // 스프링캠프 연습경기 평균에 더하는 값 (캠프 평가 ±4 안)
    cost: [0.05, 1000], credit: 6, overP: 0.2, pitchS: 2, trust: 2, injCut: 10,
  };
  const owOf = st => st.ow || (st.ow = { y: null, pick: null, his: [] });
  function owCal(st) {
    if (st.phase !== 'pro' || !st.lg || inSvc(st)) return; const lg = st.lg, y = lg.year, me = st.me, O = owOf(st); if (O.y === y) return;
    O.y = y; O.pick = null; O.camp = 0;
    const post = lg.cur.champion === lg.my ? '우승' : JSON.stringify(lg.cur.post || '').indexOf('"' + lg.my + '"') >= 0 ? '진출' : '진출 실패';
    const aw = ((st.hist[st.hist.length - 1] || {}).aw || []), C = contractOf(st), cEnd = contractEnd(st);
    const B0 = st.brand, ads = B0 ? (B0.ads || []).filter(a => a.y1 > y || a.y0 > y).reduce((a, x) => a + x.shoots, 0) : 0;
    const camp = st.proYear <= 3 || st.lvl !== 'kbo', nat = natNextDate(st), natTxt = nat && nat <= ymd(y, 12, 31) ? ` · 국제대회 ${mdTxt(nat)}` : '';
    const L = [
      `10~11월  포스트시즌(${tName(st, lg.my)} ${post}) · 시즌 결산 · 방출 명단 · 마무리캠프${camp ? ' (참가 대상)' : ''}${natTxt}`,
      `11월  FA 시장${st.fa && !st.fa.done ? ' — 나도 FA' : ''} · 시상식${aw.length ? ` — ${aw.join(', ')}` : ''} · 감독 및 코치 교체`,
      `12월  연봉 협상${cEnd === y ? ' — 계약 만료' : C ? ` (계약 ~${cEnd})` : ''} · 개인 훈련 계획 · 구단 행사${B0 && B0.v >= BD.sign ? ' · 팬 사인회' : ''}${ads ? ` · 광고 촬영 ${ads}번` : ''}`,
      `1월  자율 훈련 · 합동 훈련 · 개인 코치 고용`,
      `2월  스프링캠프 (${mdTxt(ymd(y + 1, CAMP.start[0], CAMP.start[1]))}~) · 보직 경쟁 · 연습경기`,
      `3월  시범경기 ${CAMP.ex}경기 (${mdTxt(ymd(y + 1, 3, 9))}~) · 개막 엔트리 확정`,
    ];
    O.fcb = 0;
    if (camp && !st.inj && !(st.svc && st.date >= st.svc.from)) mail(st, { cat: '감독', from: mgrTitle(st), title: `⛺ ${y} 마무리캠프 (11/1~11/24)`, body: `젊은 선수와 2군 선수 위주로 마무리캠프를 연다. 너도 명단에 있다.\n\n· ${isP(me.pos) ? '제구·변화구' : '수비·포지션'} 집중: ${isP(me.pos) ? '' : '포지션 숙련 +5 · '}다음 스프링캠프 평가에 유리\n· ${isP(me.pos) ? '구위' : '타격'} 집중: 다음 스프링캠프 평가에 유리\n· 쉰다: 시즌 동안 쌓인 피로를 씻는다`, need: { kind: 'fcamp', opts: [['def', `${isP(me.pos) ? '제구·변화구' : '수비·포지션'} 집중`], ['hit', `${isP(me.pos) ? '구위' : '타격'} 집중`], ['rest', '참가하지 않고 쉰다']] } }, true);
    const ks = Object.keys(OW.opt).filter(k => k !== 'pitch' || isP(me.pos));
    mail(st, { cat: '중요', from: '비시즌 달력', title: `❄ ${y}~${y + 1} 비시즌 — 겨울 훈련 계획`, body: L.join('\n') + `\n\n겨울 개인 훈련을 하나 고른다.\n${ks.map(k => `· ${OW.opt[k][0]}: ${OW.opt[k][1]} / 부담: ${OW.opt[k][2]}`).join('\n')}`, need: { kind: 'ow', soft: true, exp: '답이 없으면 구단 훈련', opts: ks.map(k => [k, OW.opt[k][0]]) }, due: ymd(y, 12, 31) }, true);
    // 합동 훈련 초대 (원문 예): 국가대표 경력이 있으면 대표팀 선배, 아니면 팀 선배
    const nr = (st.natl && st.natl.rec) || [], sen = owSenior(st, nr.length > 0);
    if (sen) { O.inv = { id: sen.id, name: sen.name, nat: sen.nat }; mail(st, { cat: '사람', from: `${sen.nat ? '국가대표 선배' : '팀 선배'} ${sen.name}`, title: '합동 훈련 초대', body: `"이번 겨울에 몇 명 모여서 훈련하려고 하는데 같이 하지 않을래? 내년에는 네가 리그에서 제대로 한번 터질 것 같더라."\n(겨울 훈련 계획에서 '동료 합동 훈련'을 고르면 함께한다)` }, true); }
  }
  function owSenior(st, nat) {
    const lg = st.lg, me = st.me, ok = p => p && p.id !== "ME" && !p.ret && (p.age || 0) >= me.age + 3, best = c => c.sort((a, b) => M.dispOvr(b.r, b.pos) - M.dispOvr(a.r, a.pos) || (a.id < b.id ? -1 : 1))[0];
    if (nat) { const c = ((st.natl && st.natl.ko) || []).map(id => lg.players[id]).filter(p => ok(p) && lg.teams.some(t => t.roster.indexOf(p.id) >= 0)); if (c.length) { const p = best(c); return { id: p.id, name: p.name, nat: true }; } }
    const c = myTeam(st).roster.map(id => lg.players[id]).filter(p => ok(p) && grpOf(p.pos) === grpOf(me.pos)); if (!c.length) return null; const p = best(c); return { id: p.id, name: p.name, nat: false };
  }
  function owAnswer(st, m, opt) { const O = owOf(st); O.pick = opt; m.body += `\n\n— 겨울 계획: ${OW.opt[opt] ? OW.opt[opt][0] : opt} —`; log(st, `겨울 훈련 계획: ${OW.opt[opt] ? OW.opt[opt][0] : opt}`); }
  // 12월 1일에 한 번 멈춘다 (답할 시간)
  function owWait(st) {
    const O = st.ow; if (!O || O.pick || O.waited === O.y || st.svc) return false; const m = st.mail.find(x => x.need && x.need.kind === 'ow' && !x.done); if (!m) return false;
    const d = ymd(O.y, 12, 1); if (st.date >= d) return false; O.waited = O.y; st.date = d; st.wk = weekKey(d); return true;
  }
  // 새 시즌 첫날(1월 5일): 고른 훈련을 반영
  function owApply(st) {
    const O = st.ow; if (!O || O.y !== st.lg.year - 1 || O.done === O.y) return; O.done = O.y;
    if (inSvc(st)) { O.camp = 0; return; }
    for (const m of st.mail) if (m.need && m.need.kind === 'ow' && !m.done) { m.done = 'expired'; m.body += '\n\n— 기한 지남 — 구단 훈련으로 갔다 —'; }
    const k = O.pick || 'club', me = st.me, t = trInit(st), y = st.lg.year, R = rng(st, 'ow|' + y), out = [];
    O.camp = OW.camp[k] || 0;
    if (k === 'abroad') { const C = contractOf(st), sal = salOf(st, y - 1) || st.salary || B.money.minSal, cost = Math.max(OW.cost[1], Math.round(sal * OW.cost[0] / 100) * 100); const now = Math.min(Math.max(0, st.money || 0), cost); st.money = (st.money || 0) - now; mLed(st, '개인 해외 훈련', -now); if (cost > now) { st.payDue = (st.payDue || 0) + cost - now; out.push(`모자란 ${wonTxt(cost - now)}은 월급에서 뗀다`); } st.credit = r2((st.credit || 0) + OW.credit); out.push(`비용 ${wonTxt(cost)}`, `새 기술 테스트: 성장 크레딧 +${OW.credit}`); const p = isP(me.pos) && (me.pitches || []).find(x => x.stage === 'LEARNING'); if (p) { p.sessions += 1; out.push(`${p.name} 연습 +1회`); } }
    else if (k === 'joint') { const v = O.inv; if (v) { relAdd(st, v.id, v.name, '동료', `${y - 1} 겨울 합동 훈련`); out.push(`${jo(v.name, '과', '와')} 합동 훈련 — 관계 기록`); } psyAdd(st, 'fit', 4, 'ow' + y, '겨울 합동 훈련'); out.push('적응 +4'); }
    else if (k === 'club') { trustAdd(st, 'ow' + y, OW.trust); out.push(`코치 평가: 감독 신뢰 +${OW.trust}`); }
    else if (k === 'weight') { if (R() < OW.overP) { t.fat = clamp((t.fat || 0) + 15, 0, 100); O.camp = -1; out.push('과훈련: 피로 +15, 캠프 평가 불리'); } else { t.fat = Math.max(0, (t.fat || 0) - 10); out.push('피로 −10'); } }
    else if (k === 'pitch') { const p = (me.pitches || []).find(x => x.stage === 'LEARNING'); if (p) { p.sessions += OW.pitchS; out.push(`${p.name} 연습 +${OW.pitchS}회`); } else out.push('익히는 중인 새 구종이 없다 — 훈련실에서 새 구종을 고르면 다음 겨울에 이어진다'); }
    else if (k === 'rest') { t.fat = 0; if (st.inj) { st.inj.back = addDays(st.inj.back, -OW.injCut); if (st.inj.back <= st.date) st.inj.back = addDays(st.date, 1); out.push(`재활: 복귀 ${OW.injCut}일 앞당김`); } out.push('피로 0'); }
    out.push(`스프링캠프 평가 ${O.camp >= 0 ? '+' : ''}${O.camp}`);
    O.his.push([O.y, k]); if (O.his.length > 30) O.his.shift();
    mail(st, { cat: '훈련', from: '비시즌 달력', title: `❄ 겨울 개인 훈련: ${OW.opt[k][0]}`, body: out.join('\n') + '\n영구 능력치는 크레딧 투자 규칙을 따른다.' }, true);
  }
  const owCamp = st => st.ow && st.ow.done === (st.lg ? st.lg.year - 1 : -1) ? (st.ow.camp || 0) + (st.ow.fcb || 0) : 0;
  function owPanel(st) {
    const O = st.ow; if (!O || !O.his.length && !O.y) return '';
    const cur = O.y && O.done !== O.y ? `<div class="tiny">${O.y} 겨울: ${O.pick ? OW.opt[O.pick][0] : '고르는 중'}</div>` : '';
    return `<div class="panel small"><h3>❄ 비시즌 훈련</h3>${cur}${O.his.slice(-5).reverse().map(([y, k]) => `<div class="tiny muted">${y} 겨울 · ${OW.opt[k] ? OW.opt[k][0] : k}</div>`).join('')}</div>`;
  }
  // ---------- 31-5 다른 구장 상황판과 최종전 경우의 수 [추가방안4] ----------
  // 리그 엔진은 내 경기를 열기 전에 그날 다른 경기를 같은 시드로 미리 끝내 둔다(최종 점수·큰 소식만 남김).
  // 그 실제 결과를 내 경기 이닝에 맞춰 조금씩 공개한다 [원문 기본값: 같은 시드 사전 계산 결과를 이닝 단위 공개].
  // 엔진이 다른 경기의 이닝별 점수를 남기지 않아, 최종 점수를 이닝에 나눠 보여 준다(최종 점수는 실제 결과 그대로). 화면 배치는 원문 [미정] → 스코어보드 아래
  const XG = { maxG: 10, cnt: { HR: ['홈런', 2, '개'], RBI: ['타점', 4, '개'], H: ['안타', 3, '개'], SB: ['도루', 2, '개'], W: ['승', 0, '승'], K: ['탈삼진', 8, '개'], SV: ['세이브', 0, '개'], HLD: ['홀드', 0, '개'] } };
  const xgId = (cur, d, a, h) => `L${cur.season}-D${d + 1}-${a}-${h}`;
  function xgLine(st, id, sc) {   // 최종 점수를 9이닝에 나눈다 (홈 팀이 이기면 9회 말은 X)
    const L = [[0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0]], homeWin = sc[1] > sc[0];
    for (let s = 0; s < 2; s++) { const R = rng(st, 'xg|' + id + '|' + s), k = s === 1 && homeWin ? 8 : 9; let left = sc[s]; while (left > 0) { const n = Math.min(left, 1 + (R() < 0.35 ? Math.floor(R() * 3) : 0)); L[s][Math.floor(R() * k)] += n; left -= n; } }   // 득점은 몰려서 난다 [기본값]
    if (homeWin) L[1][8] = null;
    return L;
  }
  function xgInit(st, g) {
    const lg = st.lg, cur = lg.cur, d = g.day; if (d == null || cur.phase !== 'reg') return null;
    const games = [];
    for (const [a, h] of cur.sched[d] || []) { if (a === lg.my || h === lg.my) continue; const id = xgId(cur, d, a, h), sc = cur.done[id]; if (sc) games.push({ a, h, sc, ln: xgLine(st, id, sc) }); }
    const news = (cur.news || []).filter(n => n.d === d && n.t !== lg.my && !n.post && n.k !== 'fut' && n.k !== 'game').map((n, i) => ({ txt: n.txt, at: 3 + T.hash(st.seed + '|xgn|' + d + '|' + i) % 7 }));
    return { d, games, news };
  }
  function xgPanel(st, L) {
    const X0 = L.xg; if (!X0 || (!X0.games.length && !X0.news.length)) return '';
    const v = L.g.v, done = v.done || !!L.end, upto = done ? 9 : v.inn - 1;   // 끝난 이닝까지 공개
    const part = ln => ln.slice(0, upto).reduce((a, x) => a + (x || 0), 0);
    const rows = X0.games.map(x => { const fin = done || upto >= 9, a = fin ? x.sc[0] : part(x.ln[0]), h = fin ? x.sc[1] : part(x.ln[1]); return `<tr><td>${esc(tName(st, x.a))}</td><td class="num"><b>${a}</b> : <b>${h}</b></td><td>${esc(tName(st, x.h))}</td><td class="tiny muted">${fin ? (x.sc[0] === x.sc[1] ? '무승부' : '종료') : upto < 1 ? '경기 전' : `${upto + 1}회`}</td></tr>`; }).join('');
    const nw = X0.news.filter(n => done || n.at <= upto).slice(-3).reverse().map(n => `<div class="tiny">⚡ ${esc(n.txt)}</div>`).join('');
    const sc = st.xgScen && st.xgScen.date === L.date ? `<div class="tiny" style="margin-top:4px">📋 ${esc(st.xgScen.short)}</div>` : '';
    return `<div class="panel small"><h3>🏟 다른 구장</h3><table class="lg l-mini">${rows}</table>${nw}${sc}</div>`;
  }
  // ---------- 최종전 경우의 수: 내 구단의 정규시즌 마지막 경기 날 아침 ----------
  const xgPct = s => (s.w + s.l) ? s.w / (s.w + s.l) : 0;
  function xgOrder(stand, ids) {   // 엔진 순위 규칙(승률 → 승패 차) 그대로. 그다음 득실차는 오늘 결과로 바뀌므로 '동률'로 본다
    const key = id => [xgPct(stand[id]), stand[id].w - stand[id].l];
    return id => { const k = key(id); let better = 0, tie = 0; for (const o of ids) { if (o === id) continue; const q = key(o); if (q[0] > k[0] + 1e-9 || (Math.abs(q[0] - k[0]) < 1e-9 && q[1] > k[1])) better++; else if (Math.abs(q[0] - k[0]) < 1e-9 && q[1] === k[1]) tie++; } return [better + 1, better + 1 + tie]; };
  }
  function xgScenario(st) {
    const lg = st.lg, cur = lg.cur, my = lg.my, ids = lg.teams.map(t => t.id), G = [];
    for (let d = cur.day; d < cur.sched.length; d++) for (const [a, h] of cur.sched[d]) if (!cur.done[xgId(cur, d, a, h)]) G.push([a, h, d]);
    const mine = G.filter(x => x[0] === my || x[1] === my); if (mine.length !== 1 || mine[0][2] !== cur.day) return null;   // 오늘이 마지막 경기
    const others = G.filter(x => x !== mine[0]).slice(0, XG.maxG), cut = G.length - 1 > XG.maxG;
    const res = { W: [99, 0], L: [99, 0] }, swing = {};
    const run = (myWin, mask) => {
      const S = {}; for (const id of ids) S[id] = { w: cur.stand[id].w, l: cur.stand[id].l };
      const add = (a, h, aw) => { if (aw) { S[a].w++; S[h].l++; } else { S[h].w++; S[a].l++; } };
      add(mine[0][0], mine[0][1], (mine[0][0] === my) === myWin);
      others.forEach((x, i) => add(x[0], x[1], !!(mask >> i & 1)));
      return xgOrder(S, ids)(my);
    };
    for (const w of [true, false]) { const k = w ? 'W' : 'L'; for (let mask = 0; mask < 1 << others.length; mask++) { const r = run(w, mask); res[k][0] = Math.min(res[k][0], r[0]); res[k][1] = Math.max(res[k][1], r[1]); if (r[1] > r[0]) res[k].tie = true; }
      others.forEach((x, i) => { for (let mask = 0; mask < 1 << others.length; mask++) { const a = run(w, mask), b = run(w, mask ^ (1 << i)); if (a[0] !== b[0] || a[1] !== b[1]) { (swing[k] || (swing[k] = new Set())).add(i); break; } } }); }
    const rk = r => r[0] === r[1] ? `${r[0]}위` : `${r[0]}~${r[1]}위`, nm = i => `${tName(st, others[i][0])}–${tName(st, others[i][1])}`;
    const cutTxt = (r, k) => { const z = []; if (r[1] === 1) z.push('정규시즌 1위'); else if (r[1] <= 5) z.push('가을야구 진출'); if (r[0] > 5) z.push('가을야구 탈락'); return z.length ? ` (${z.join(', ')} 확정)` : ''; };
    const line = k => { const r = res[k], sw = [...(swing[k] || [])]; const base = `오늘 ${k === 'W' ? '승리' : '패배'} 시 ${rk(r)}`; if (r[0] === r[1] && !sw.length) return `${base}가 확정됩니다${cutTxt(r)}.`; return `${base}. ${sw.length ? `${sw.slice(0, 3).map(nm).join(', ')} 경기 결과에 따라 ` : ''}${r.tie ? '동률 상황이 발생할 수 있습니다(동률이면 득실차로 정한다).' : '순위가 갈립니다.'}`; };
    const S0 = M.leagueStandings(lg), top = S0.filter(s => s.rank <= 7 || s.id === my).map(s => `${s.rank}위 ${s.name} ${s.w}승 ${s.l}패${s.t ? ` ${s.t}무` : ''} ${s.pct.toFixed(3).replace(/^0/, '')}`).join('\n');
    const same = res.W[0] === res.L[0] && res.W[1] === res.L[1] && res.W[0] === res.W[1] && !(swing.W || swing.L), both = same ? `오늘 결과와 관계없이 ${res.W[0]}위가 확정됐습니다${cutTxt(res.W)}.` : `${line('W')}\n${line('L')}`;
    return { full: `${top}\n\n${both}${cut ? '\n(남은 경기가 많아 일부 경기는 계산에서 뺐다)' : ''}`, short: same ? both : `${line('W')} / ${line('L')}` };
  }
  function xgTitles(st) {
    const lg = st.lg, me = st.me, cur = lg.cur, s = M.leagueSummary(lg, false), pit = isP(me.pos), G = (cur.stand[lg.my].w + cur.stand[lg.my].l + (cur.stand[lg.my].t || 0)) || 1;
    const list = (s.stats[pit ? 'pit' : 'bat'] || []), mine = list.find(x => x.n === me.name && x.t === lg.my); if (!mine) return [];
    const out = [];
    for (const [k, [nm, gap, u]] of Object.entries(XG.cnt)) {
      if (!(k in mine)) continue; const sorted = list.slice().sort((a, b) => (b[k] || 0) - (a[k] || 0)), i = sorted.indexOf(mine), lead = sorted[0];
      if (i <= 0 || i > 2 || !lead[k]) continue; const d = lead[k] - mine[k]; if (d > gap) continue;
      out.push(`현재 ${nm} ${mine[k]}${u}로 리그 ${i + 1}위입니다(1위 ${lead.n} ${lead[k]}${u}). 오늘 ${jo(`${d + 1}${u}`, '을', '를')} 더하고 경쟁자가 기록하지 못하면 역전이 가능합니다.`);
    }
    if (!pit) {   // 타율: 규정타석 = 팀 경기 × 3.1 (12장 시상 자격)
      const q = list.filter(x => x.PA >= G * 3.1 && x.AB).sort((a, b) => b.H / b.AB - a.H / a.AB), i = q.indexOf(mine);
      if (i >= 1 && i <= 2) { const L0 = q[0], need = [0, 1, 2, 3, 4].find(h => (mine.H + h) / (mine.AB + 4) > L0.H / (L0.AB + 4)); const f3 = x => x.toFixed(3).replace(/^0/, ''); if (need != null) out.push(`현재 타율 ${f3(mine.H / mine.AB)}로 리그 ${i + 1}위입니다(1위 ${L0.n} ${f3(L0.H / L0.AB)}). 오늘 4타수 ${need}안타를 기록하고 경쟁자가 4타수 무안타에 그칠 경우 역전이 가능합니다.`); }
    }
    return out;
  }
  function xgDaily(st) {
    if (st.phase !== 'pro' || st.lg.cur.phase !== 'reg') return; const lg = st.lg, y = lg.year; if (st.xgY === y) return;
    const sc = xgScenario(st); if (!sc) return; st.xgY = y;
    const tt = st.lvl === 'kbo' ? xgTitles(st) : [];
    st.xgScen = { date: st.date, short: sc.short };
    mail(st, { cat: '중요', from: '전력분석팀', title: '📋 정규시즌 최종전 — 경우의 수', body: `${sc.full}${tt.length ? `\n\n■ 개인 타이틀\n${tt.join('\n')}` : ''}\n\n경기 중에는 다른 구장 상황판에서 결과를 볼 수 있다.` }, true);
  }
  // ---------- 29-4 플레이어가 모르는 정보 [추가방안4] ----------
  // 내 능력치·크레딧·기록·피로만 정확한 수치. 기용점수(9장)·경질 위험도(19-3)·프런트 신뢰는 단계와 문장으로만 보여 준다.
  // 기용점수 단계는 9-3 요청 답의 경계(0 · −5 · −10)를 그대로 쓴다. 나머지 단계 경계는 원문 [미정] → [기본값 M9]
  const ivGap = d => d >= 5 ? '확실히 앞선다' : d >= 0 ? '근소하게 앞선다' : d >= -5 ? '근소하게 밀린다' : d >= -10 ? '밀린다' : '크게 밀린다';
  const ivVs = c => c.riv ? `${c.riv.name}에게 ${ivGap(c.diff)}` : '경쟁자 없음';
  const ivPart = (a, b) => b == null ? '-' : a - b >= 3 ? '앞섬' : a - b <= -3 ? '밀림' : '비슷';
  const ivPress = d => d.acting ? '대행 체제' : ({ '이사회 심사': '경질설 보도가 나왔다', '개선 요구': '구단이 개선을 요구했다는 보도', '주의': '부진을 지적하는 기사가 나온다', '정상': '특별한 보도 없음' })[d.status] || '특별한 보도 없음';
  const ivPressShort = d => d.acting ? ' · 대행' : ({ '이사회 심사': ' · 경질설', '개선 요구': ' · 개선 요구 보도', '주의': ' · 부진 지적' })[d.status] || '';
  const ivFront = v => v < 30 ? '신뢰를 잃었다는 말이 돈다' : v < 50 ? '의구심이 있다' : v < 75 ? '무난하다' : '든든하게 믿는다';
  const ivMood = d => `${d.conf >= 70 ? '선수단과 갈등이 크다' : d.conf >= 40 ? '불만이 쌓이고 있다' : '선수단 분위기는 무난하다'} · 프런트는 ${ivFront(d.trust)}`;
  const ivAb = v => v >= 70 ? '뛰어남' : v >= 55 ? '좋음' : v >= 40 ? '보통' : '아쉬움';   // 감독 능력도 단계로 [기본값 M9]\n  const ivWeeks = g => { const w = Math.max(1, Math.round(g / 6)); return `약 ${w}~${w + 1}주`; };   // 한 주 6경기 [기본값]
  // ---------- 32-6 트레이드 가치와 구단 내부 등급 [추가방안4] ----------
  // 15-3 가치 = 현재·미래·비용, 구단 방향별 가중치(도전 65·20·15 / 경쟁 50·35·15 / 재건 30·55·15).
  // 현재 = 같은 포지션 기용점수 백분위, 미래 = 예상 전성기 백분위, 비용 = 100 − 연봉 백분위.
  // '미래'·'비용'에 나이·통제 기간·부상 이력을 넣는 방식과 등급 경계는 원문 [미정] → 아래 값은 [기본값 M9]. 점수는 보여 주지 않는다(29-4).
  const TV = { w: { 도전: [0.65, 0.2, 0.15], 경쟁: [0.5, 0.35, 0.15], 재건: [0.3, 0.55, 0.15] }, peak: 28, grow: 1.5, decl: 2, ctl: 5, injY: 3, injCut: 8, ask: [6, 15], push: [7, 15], pushP: 0.25, want: 62,
    G: ['트레이드 불가 핵심 자원', '장기 육성 핵심 자원', '높은 대가를 받을 경우 협상 가능', '적절한 제안 시 이적 가능', '트레이드 적극 추진', '방출 검토 대상'],
    say: ['구단에서는 너를 트레이드 대상에서 제외했다고 하더라.', '구단은 너를 오래 키울 핵심으로 묶어 두려는 분위기야. 웬만한 제안은 안 받는대.', '대가가 아주 크면 몰라도 쉽게 내줄 생각은 없다는 쪽이야.', '적당한 제안이 오면 이야기는 들어 보겠다는 분위기래.', '솔직히 말할게. 구단이 너를 맞바꿀 카드로 맞춰 보는 중이래.', '구단 안에서 정리 대상으로 이름이 나온다는 말이 있어.'] };
  const tvPct = (v, a) => a.length ? Math.round((a.filter(x => x < v).length + a.filter(x => x === v).length / 2) / a.length * 100) : 50;
  const tvPeak = (ovr, age) => ovr + Math.max(0, TV.peak - age) * TV.grow - Math.max(0, age - 31) * TV.decl;
  const tvSal = (ovr, age) => Math.round(3000 + 120000 * Math.pow(clamp((ovr - 40) * 2, 0, 100) / 100, 2) * clamp((age - 20) / 8, 0.1, 1));   // AI 선수 연봉 추정: 17-2 기준연봉 식, 연차가 적으면 최저 연봉 쪽 [기본값]
  const tvCtl = st => { const ce = contractEnd(st); return Math.max(1, Math.ceil(faNeed(st) - faSeasons(st)), ce === '-' ? 0 : ce - st.lg.year + 1); };   // 남은 구단 통제 기간(시즌)
  const tvDir = (st, tid) => { const p = cpDir(st, tid); if (p) return p; const d = mgT(st, tid); return d && d.dir || '경쟁'; };   // 32-5 운영 단계가 있으면 그 방향
  function tvVal(st, dir) {
    const lg = st.lg, me = st.me, y = lg.year, slot = slotOf(me.pos), pit = isP(me.pos), S = lg.cur.stats || {}, ov = p => M.dispOvr(p.r, p.pos);
    const pool = []; for (const t of lg.teams) for (const id of t.roster) { const p = lg.players[id]; if (p && p.pos === me.pos) pool.push(p); }
    const cur = tvPct(scoreParts(gameR(st), slot, profOf(me, slot), seasonForm(S.ME, pit), 0, 0).total, pool.map(p => scoreParts(p.r, slot, 100, seasonForm(S[p.id], pit), 0, 0).total));
    const ctl = tvCtl(st), inj = (st.injH || []).filter(h => h.sev === 2 && h.y > y - TV.injY).length;
    const fut = Math.round(clamp(tvPct(tvPeak(ovrD(me), me.age), pool.map(p => tvPeak(ov(p), p.age || 27))) * (0.7 + 0.3 * Math.min(ctl, TV.ctl) / TV.ctl) - inj * TV.injCut, 0, 100));
    const cost = Math.round(clamp(100 - tvPct(salOf(st, y) || 3000, pool.map(p => tvSal(ov(p), p.age || 27))) - inj * TV.injCut / 2, 0, 100));
    const w = TV.w[dir] || TV.w['경쟁'];
    return { cur, fut, cost, ctl, inj, v: Math.round(cur * w[0] + fut * w[1] + cost * w[2]) };
  }
  const tvGrade = (st, x) => x.v >= 75 ? 0 : st.me.age <= 25 && x.fut >= 65 ? 1 : x.v >= 60 ? 2 : x.v >= 45 ? 3 : x.v >= 30 ? 4 : 5;
  function tvInt(st) {   // 영입 문의: 그 구단 방향으로 본 내 가치 + 그 구단 포지션 수요 (15-3 소문은 실제 관심 팀이 있을 때만)
    const lg = st.lg, g = grpOf(st.me.pos), out = [];
    for (const t of lg.teams) { if (t.id === lg.my) continue; const need = drNeed(st, t.id, lg.year)[g]; if (need < 50) continue; if (tvVal(st, tvDir(st, t.id)).v + (need >= 100 ? 10 : 0) >= TV.want) out.push(t.id); }
    return out;
  }
  function tvNow(st) { const lg = st.lg, x = tvVal(st, tvDir(st, lg.my)); return { x, g: tvGrade(st, x), ints: tvInt(st) }; }
  function tvReport(st, when) {
    const lg = st.lg, me = st.me, { x, g, ints } = tvNow(st), T0 = st.tv || (st.tv = {});
    const prev = T0.team === lg.my ? T0.g : null; Object.assign(T0, { g, n: ints.length, at: st.date, team: lg.my }); T0.h = (T0.h || []).concat([[st.date, g]]).slice(-12);
    const L = [ints.length ? `최근 ${ints.length}구단에서 너에 대한 영입 문의가 들어왔대.` : '아직 다른 구단에서 들어온 문의는 없어.', TV.say[g]];
    if (prev != null && g > prev) L.push(me.age >= 31 || tvDir(st, lg.my) === '재건' ? '구단이 세대교체 쪽으로 방향을 잡으면서 네 가치가 내려갔다는 말을 들었어.' : x.inj ? '부상 이력 때문에 평가가 조금 내려갔대.' : '최근 성적 때문에 평가가 조금 내려갔대.');
    else if (prev != null && g < prev) L.push('요즘 너를 보는 눈이 올라갔다는 이야기가 들려.');
    if (ints.length && g >= 2) L.push(`\n소문: ${tvTeams(st, ints)} 쪽에서 ${POS_KO[me.pos]} 보강을 알아보고 있다.`);
    L.push(`\n남은 구단 통제 기간: ${x.ctl}시즌. 정확한 내부 점수는 구단만 안다.`);
    mail(st, { cat: '구단', from: `에이전트 (${AGT[agentOf(st).t].n})`, title: when === 'off' ? `📇 ${lg.year} 시즌 뒤 — 구단이 보는 너` : '📇 트레이드 시장 — 에이전트가 들은 것', body: L.join('\n') }, true);
  }
  function tvDaily(st) {   // 정규시즌: 6/15 에이전트 보고, 7/15 구단이 먼저 내놓는 트레이드 (마감 전)
    const lg = st.lg, y = lg.year; if (st.phase !== 'pro' || lg.cur.phase !== 'reg' || st.svc) return;
    const T0 = st.tv || (st.tv = {});
    if (T0.a !== y && st.date >= ymd(y, TV.ask[0], TV.ask[1])) { T0.a = y; tvReport(st, 'mid'); }
    if (T0.p !== y && st.date >= ymd(y, TV.push[0], TV.push[1]) && st.date <= ymd(y, TRQ.dl[0], TRQ.dl[1])) {
      T0.p = y; if (st.trq) return;
      const { g, ints } = tvNow(st); if (g < 4 || !ints.length || rng(st, 'tvp|' + y)() >= TV.pushP) return;
      mail(st, { cat: '중요', from: `에이전트 (${AGT[agentOf(st).t].n})`, title: '구단이 너를 트레이드 카드로 내놨다', body: `네가 요청한 건 아니지만 구단끼리 이야기가 끝났대. 선수는 구단이 정한 트레이드를 막을 수 없다.\n관심을 보인 구단: ${tvTeams(st, ints)}.` }, true);
      tradeMe(st, ints);
    }
  }
  function tvYear(st) { if (st.phase === 'pro' && !st.svc && st.lg && salOf(st, st.lg.year) != null && !(st.fa && !st.fa.done)) tvReport(st, 'off'); }   // 계약 없이 보낸 해는 건너뛴다
  function tvAskP(st) {   // 16-5 트레이드 요청 성사 가능성: 구단 내부 등급 + 실제 관심 구단 수
    const { g, ints } = tvNow(st), n = ints.length;
    const p = g <= 1 ? '낮음' : !n ? (g >= 3 ? '보통' : '낮음') : g >= 3 ? '높음' : '보통';
    return { p, ints, why: g <= 1 ? '구단이 너를 핵심 자원으로 묶어 두려 한다' : !n ? '아직 너를 찾는 구단이 없다. 구단끼리 다시 맞춰 봐야 한다' : `${n}구단이 관심을 보였다${g <= 2 ? '. 다만 구단이 대가를 높게 부른다' : ''}` };
  }
  const tvTeams = (st, ids) => ids.slice(0, 3).map(t => tName(st, t)).join('·') + (ids.length > 3 ? ` 등 ${ids.length}구단` : '');
  const tvLine = st => { const T0 = st.tv; return T0 && T0.g != null && T0.team === st.lg.my ? `구단 분위기 (${mdTxt(T0.at)}에 들은 것): ${TV.say[T0.g]} 영입 문의 ${T0.n}구단.` : null; };
  // ---------- 33-1 고교 유형·학교 선택 [추가방안4] ----------
  // 명문고가 무조건 유리하지 않게: 유형마다 선수단·훈련·감독 성향·스카우트가 다르다. 전국 전력·경쟁자·감독 성향은 실제 월드 값.
  // 훈련 시설 등급과 스카우트 방문 예상의 산식은 원문 [미정] → 아래 값은 [기본값 M9]
  const HK = {
    T: {
      elite: { n: '전국 최강 명문고', fac: 'A', scout: 1.3, youth: -2, pit: 0, bat: 0, f: '강한 선수단, 전국대회 우승 가능성', w: '치열한 주전 경쟁' },
      region: { n: '지역 강호', fac: 'B', scout: 1, youth: 1, pit: 0, bat: 0, f: '안정적인 전력과 육성 환경', w: '포지션별 경쟁 차이' },
      pitch: { n: '투수 명문', fac: 'B', scout: 1, youth: 0, pit: 2, bat: -1, tr: 'P', f: '뛰어난 투수코치와 훈련 환경', w: '투수 유망주 집중' },
      bat: { n: '타자 명문', fac: 'B', scout: 1, youth: 0, pit: -1, bat: 2, tr: 'B', f: '타격 훈련 및 공격적인 감독', w: '공격 중심 경쟁' },
      new: { n: '신생 야구부', fac: 'C', scout: 0.8, youth: 3, pit: 0, bat: 0, f: '유연한 보직과 빠른 출장 기회', w: '부족한 선수층' },
      weak: { n: '약체 고등학교', fac: 'C', scout: 0.7, youth: 2, pit: 0, bat: 0, f: '신입생도 중심선수 가능', w: '전국대회 조기 탈락 가능성' },
    },
    by: ['elite', 'elite', 'bat', 'region', 'pitch', 'region', 'region', 'pitch', 'region', 'bat', 'region', 'pitch', 'region', 'bat', 'region', 'region', 'weak', 'new', 'weak', 'weak', 'new', 'weak', 'weak', 'new'],   // HS_NAMES 순서
    tier: { strong: 'elite', mid: 'region', weak: 'weak' },
    fac: { A: 0.95, B: 1, C: 1.05 }, trMul: 0.9, trK: { P: ['vel', 'ctl', 'stf', 'brk', 'sta'], B: ['con', 'pow', 'eye'] }, scPos: 1.15,
  };
  const hkTypeOf = (name, tier) => { const i = HS_NAMES.indexOf(name); return i >= 0 ? HK.by[i] : HK.tier[tier] || 'region'; };
  const hkType = st => hkTypeOf(st.schoolName, st.school);
  const hkOn = st => st && st.phase === 'hs' && !(st.hw && st.hw.col);
  const hkPos = (name, tier, pos) => { const T0 = HK.T[hkTypeOf(name, tier)]; return isP(pos) ? T0.pit : T0.bat; };   // 학교 로스터 포지션별 보정
  function hkMul(me, k) {   // 고교 시절 능력치 구입 단가: 훈련 시설 × 투수·타자 명문 전문 훈련
    if (!S0 || S0.me !== me || !hkOn(S0)) return 1;
    const T0 = HK.T[hkType(S0)]; return HK.fac[T0.fac] * (T0.tr && HK.trK[T0.tr].indexOf(k) >= 0 ? HK.trMul : 1);
  }
  const hkYouth = st => hkOn(st) ? HK.T[hkType(st)].youth : 0;
  function hkScout(st) { const T0 = HK.T[hkType(st)], p = isP(st.me.pos); return T0.scout * ((T0.tr === 'P' && p) || (T0.tr === 'B' && !p) ? HK.scPos : 1); }
  const hkYouthTxt = v => v >= 4 ? '매우 높음' : v >= 1 ? '높음' : v >= -1 ? '보통' : '낮음';
  const hkScoutTxt = v => v >= 1.3 ? '매우 많음' : v >= 1.05 ? '많음' : v >= 0.85 ? '보통' : '적음';
  const hkLine = st => { const t = hkType(st), T0 = HK.T[t]; return `${T0.n} — ${T0.f}. 고려할 점: ${T0.w}. 훈련 시설 ${T0.fac}${T0.tr ? ` (${T0.tr === 'P' ? '투수' : '타격'} 훈련 단가 −10%)` : ''}.`; };
  // ---------- 30-3 남들이 보는 나: 평가 보고서 [추가방안4] ----------
  // 문장은 실제 기록·스카우트 점수(13-6)·기용점수·자산 가치(32-6)에서 만든다. 저장된 보고서는 다시 계산하지 않는다.
  // 평가 시점과 주체별 문장 규칙은 원문 [미정] → 드래프트 계약 때 · 올스타 브레이크(전반기) · 시즌 뒤, 아래 경계값 [기본값 M9]
  const EP = { max: 60, keep: 3 };
  const epOf = st => st.ep || (st.ep = { list: [], draft: null, rev: false });
  const epGrp = pos => pos === 'SP' ? '선발 투수' : pos === 'RP' ? '불펜 투수' : pos === 'C' ? '포수' : ['1B', '2B', '3B', 'SS'].indexOf(pos) >= 0 ? '내야수' : '외야수';
  function epHiLo(me, bat) {   // 내 주 능력치 중 가장 좋은 것과 가장 아쉬운 것 (bat: 타격코치는 타격 능력만)
    const ks = isP(me.pos) ? ['vel', 'ctl', 'stf', 'brk', 'sta'] : bat ? ['con', 'pow', 'eye'] : ['con', 'pow', 'eye', 'spd', 'def'], v = k => me.r[k] || 0;
    const s = ks.slice().sort((a, b) => v(b) - v(a) || ks.indexOf(a) - ks.indexOf(b)); return { hi: s[0], lo: s[s.length - 1], gap: v(s[0]) - v(s[s.length - 1]) };
  }
  function epDraft(st, tid) {   // 드래프트 당시 평가: 지명 구단 스카우트 보고서(13-6)
    const me = st.me, rep = (st.scout || {})[tid], v = rep && rep.n ? rep.v : 50, h = epHiLo(me), pos = POS_KO[me.pos], g = epGrp(me.pos);
    const kind = isP(me.pos) ? '' : (h.hi === 'def' || h.hi === 'spd' ? '수비형 ' : h.hi === 'pow' || h.hi === 'con' ? '공격형 ' : '');
    const role = v >= 80 ? `즉시 1군 ${pos}` : v >= 68 ? `장래 주전 ${pos}` : v >= 55 ? `${kind}백업 ${g}` : `육성형 ${g} 유망주`;
    const txt = v >= 68 ? `${jo(KO[h.hi], "이", "가")} 돋보이고 ${KO[h.lo]}도 프로에서 통할 수준.` : `${jo(KO[h.hi], '은', '는')} 준수하지만 프로 수준의 ${jo(KO[h.lo], "을", "를")} 갖추기까지 ${v >= 55 ? "" : "상당한 "}시간이 필요.`;
    return { d: st.date, y: st.date.slice(0, 4), team: tName(st, tid), grade: repTxt(rep), txt: `${txt} 예상 역할 — ${role}`, tier: v >= 80 ? 3 : v >= 68 ? 2 : v >= 55 ? 1 : 0 };
  }
  function epWarRank(st) {   // 리그 WAR 순위 (타자·투수 합)
    try { const lg = st.lg, sum = M.leagueSummary(lg, false), all = (sum.stats.bat || []).concat(sum.stats.pit || []).filter(r => r.war != null), w = recWar(st), mine = (w.b || 0) + (w.p || 0); if (!all.length) return 99; return all.filter(r => !(r.n === st.me.name && r.t === lg.my) && r.war > mine).length + 1; } catch (e) { return 99; }
  }
  function epNow(st) {   // 지금 8명의 평가 (기록·기용점수·가치에서)
    const lg = st.lg, me = st.me, pos = POS_KO[me.pos], pit = isP(me.pos), c = compare(st, slotOf(me.pos)), { x, g, ints } = tvNow(st), h = epHiLo(me, true), kbo = st.lvl === 'kbo';
    const gs = (((lg.cur.stats || {}).ME || {}).p || {}).GS || 0, s10 = me.pos === 'SP' ? Math.round(10 * Math.min(1, gs / Math.max(1, (lg.cur.day || 0) / 5))) : (st.st10 || []).filter(Boolean).length, on = kbo && (c.diff >= 0 || s10 >= 5);   // 최근 10경기 선발 출장도 함께 본다
    const mgr = !kbo ? '아직 퓨처스에서 다듬어야 할 선수' : s10 >= 8 || c.diff >= 5 ? `${me.pos === 'RP' ? '팀의 필승조' : me.pos === 'SP' ? '선발 로테이션의 한 축' : '팀의 주전 ' + pos}. 쉽게 바꿀 생각 없다` : on ? '1군 주전 경쟁이 가능한 선수' : c.diff >= -5 ? '1군 백업으로 쓸 수 있는 선수' : '1군에서는 아직 자리가 없다';
    const coach = h.gap >= 8 ? `${jo(KO[h.hi], '은', '는')} 뛰어나나 ${KO[h.lo]} 보완 필요` : (me.r[h.lo] || 0) >= 60 ? `${pit ? '투구' : '타격'} 전 부문이 고르게 좋다` : `특별히 튀는 무기가 아직 없다`;
    let def;
    if (pit) { const sp = M.dispOvr(me.r, 'SP'), rp = M.dispOvr(me.r, 'RP'); def = me.pos === 'SP' && rp >= sp + 3 ? '선발보다 불펜에서 더 위력적' : me.pos === 'RP' && (me.r.sta || 0) >= 60 ? '선발 전환도 가능한 체력' : `${me.pos === 'SP' ? '선발' : '불펜'} 역할에 잘 맞는다`; }
    else { const mine = M.dispOvr(me.r, me.pos), alt = ['SS', '2B', '3B', '1B', 'CF', 'LF', 'RF'].filter(p => p !== me.pos).map(p => [p, M.dispOvr(me.r, p)]).sort((a, b) => b[1] - a[1])[0]; def = alt && alt[1] >= mine + 2 ? `${pos}보다 ${POS_KO[alt[0]]} 적합성이 높음` : (me.r.def || 0) >= 65 ? `${pos} 수비가 안정적` : (me.r.def || 0) < 45 ? '수비 보완 필요' : '수비는 무난하다'; }
    const gm = ['향후 5년간 구단 중심 전력 후보', '오래 키울 핵심 유망주', '팀의 주축 전력', '쓸모 있는 전력', '맞바꿀 카드로도 볼 수 있는 선수', '정리를 검토할 선수'][g];
    const faLeft = Math.ceil(faNeed(st) - faSeasons(st));
    const agent = !kbo ? '지금은 1군 출장이 먼저' : faLeft <= 1 && faLeft >= 0 && g <= 2 ? 'FA 시장에서 대형 계약 후보' : c.diff >= 0 ? '꾸준한 출장 확보 시 연봉 상승 기대' : '출전 기회가 늘면 몸값이 오른다';
    const scout = ints.length >= 3 ? '트레이드 영입 관심 대상' : ints.length ? '몇몇 구단이 지켜보는 선수' : '아직 다른 구단의 관심 밖';
    const wr = kbo ? epWarRank(st) : 99;
    const press = wr <= 2 ? '올해 정규시즌 MVP의 가장 강력한 후보' : on && x.cur >= 95 ? `리그를 대표하는 ${pos}` : me.age <= 26 && x.fut >= 80 ? `차세대 국가대표 ${pos} 후보` : on && x.cur >= 75 ? `주목받는 ${pos}` : kbo ? '평범한 1군 선수라는 평' : '아직 기사에 이름이 잘 나오지 않는다';
    const bv = (bdOf(st).v || 0), one = (st.hist || []).filter(z => z.team === tName(st, lg.my) && (z.lv === '1군' || z.lv === '퓨처스')).length;
    const fan = bv >= 70 ? (one >= 5 ? '팀의 얼굴, 프랜차이즈 스타' : '팀의 얼굴') : me.age <= 24 && x.fut >= 60 ? '구단의 미래를 책임질 유망주' : bv >= 45 ? '응원가가 따라 불리는 선수' : '아직 이름이 낯선 선수';
    const top = wr <= 2 ? 4 : on && x.cur >= 95 ? 3 : on ? 2 : kbo ? 1 : 0;   // 드래프트 평가와 견줄 단계
    return { who: [['소속팀 감독', mgr], [pit ? '투수코치' : '타격코치', coach], [pit ? '불펜코치' : '수비코치', def], ['단장', gm], ['에이전트', agent], ['타 구단 스카우트', scout], ['언론', press], ['팬', fan]], top };
  }
  function epSave(st, k) {
    if (st.phase !== 'pro' || !st.lg || st.svc) return null;
    const E = epOf(st), n = epNow(st), r = { d: st.date, y: st.lg.year, k, team: tName(st, st.lg.my), age: st.me.age, who: n.who, top: n.top };
    E.list.unshift(r); E.list = E.list.slice(0, EP.max); return r;
  }
  function epHalf(st) { epSave(st, '전반기'); }
  function epYear(st) {
    const r = epSave(st, '시즌 뒤'), E = epOf(st), D = E.draft; if (!r || !D || E.rev) return;
    if (r.top >= 3 && D.tier <= 1) {   // 드래프트 때 백업·육성 평가를 뒤집었다
      E.rev = true; const press = r.who.find(w => w[0] === '언론')[1];
      mail(st, { cat: '중요', from: '언론', title: '📜 과거 평가 다시 보기', body: `${D.y}년 드래프트 당시 ${D.team} 스카우트 보고서:\n‘${D.txt}’\n\n${r.y}년 지금:\n‘${press}’\n\n${jo(st.me.name, "은", "는")} 그 평가를 뒤집었다.` }, true);
    }
  }
  function epPanel(st) {
    if (st.phase !== 'pro') return '';
    const E = epOf(st), L = E.list, last = L[0], D = E.draft;
    const tbl = r => `<table class="lg"><tr><th>평가 주체</th><th>${esc(r.y + ' ' + r.k)}</th></tr>${r.who.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</table>`;
    const past = L.slice(1).map(r => `<details><summary class="small">${dTxt(r.d)} ${esc(r.k)} · ${esc(r.team)} · ${kAge(r.age)}세 — 감독: ${esc(r.who[0][1])}</summary>${tbl(r)}</details>`).join('');
    return `<div class="panel"><h3>남들이 보는 나</h3>${last ? tbl(last) : '<div class="small muted">첫 보고서는 올스타 브레이크에 나온다.</div>'}
      ${D ? `<div class="small" style="margin-top:8px"><b>드래프트 당시 (${esc(D.y)}, ${esc(D.team)} 스카우트 · ${esc(D.grade)})</b><br>${esc(D.txt)}</div>` : ''}
      ${past ? `<div style="margin-top:8px"><div class="tiny muted">과거 평가 다시 보기 — 저장된 보고서는 다시 계산하지 않는다</div>${past}</div>` : ''}</div>`;
  }
  // ---------- 33-6 타격폼·투구폼과 플레이 스타일 [추가방안4] ----------
  // 원문 특징은 '게임용 밸런스 제안'이라 확정 전에는 스타일 저장·표시와 변경 단계·전후 성적 비교만 한다. 경기 엔진 보정은 넣지 않는다 [기본값]
  // 단계 기간: 코치 상담 1일 · 기초 적응 2주 · 실전 시험 3주(원문 2~4주) · 적응 평가 1개월 · 최종 결정 면담. 시작은 정규시즌 7/15까지 [기본값 M9]
  // 33-5 분기점 중 사이드암 전향·제2의 전성기를 여기서 넣는다. 스위치히터 도전은 좌우 투수별 기록이 엔진에 없어 보류
  const FM = {
    B: { '오픈 스탠스': '몸쪽 공 대응에 유리', '클로즈드 스탠스': '바깥쪽 공 대응에 유리', '레그킥': '장타 지향, 타이밍 대응 부담', '노스텝': '컨택과 변화구 대응 지향', '어퍼스윙': '뜬공 및 장타 지향', '레벨스윙': '컨택과 라인드라이브 지향', '짧은 그립': '삼진 억제와 컨택 지향' },
    P: { '오버핸드': '높은 타점과 수직 변화', '스리쿼터': '다양한 구종 조합', '사이드암': '횡적인 움직임', '언더핸드': '희소성과 낯선 궤적', '독특한 디셉션': '타자의 타이밍 대응 부담' },
    days: { consult: 1, base: 14, trial: 21, eval: 30, tweak: 21 }, last: [7, 15],
    side: { age: [26, 33], era: 5.5, outs: 90 }, prime: { age: 29, ops: 0.08, era: 1.0, pa: 200, outs: 240 },
  };
  const fmOf = st => { const F = st.pf || (st.pf = { cur: null, ch: null, his: [], q: null }); if (!F.cur) F.cur = fmInit(st.me); return F; };
  function fmInit(me) {   // 처음 스타일: 내 능력치에서 고른다
    if (isP(me.pos)) return (me.r.vel || 0) >= (me.r.brk || 0) + 5 ? '오버핸드' : '스리쿼터';
    const k = ['pow', 'con', 'eye', 'spd'].sort((a, b) => (me.r[b] || 0) - (me.r[a] || 0))[0];
    return { pow: '어퍼스윙', con: '레벨스윙', eye: '짧은 그립', spd: '노스텝' }[k];
  }
  const fmKind = st => isP(st.me.pos) ? '투구폼' : '타격폼';
  const fmCoach = st => isP(st.me.pos) ? '투수코치' : '타격코치';
  const fmList = st => isP(st.me.pos) ? FM.P : FM.B;
  const fmAdd = (a, s) => { if (!s) return; for (const g of ['b', 'p']) for (const k in s[g]) a[g][k] = (a[g][k] || 0) + (s[g][k] || 0); };
  const fmEmpty = () => ({ b: {}, p: {} });
  const fmOps = b => { const pa = (b.AB || 0) + (b.BB || 0) + (b.HBP || 0) + (b.SF || 0), obp = pa ? ((b.H || 0) + (b.BB || 0) + (b.HBP || 0)) / pa : 0, slg = b.AB ? ((b.H || 0) + (b.D || 0) + 2 * (b.T || 0) + 3 * (b.HR || 0)) / b.AB : 0; return obp + slg; };
  const fmEra = p => p.outs ? (p.ER || 0) * 27 / p.outs : 0;
  function fmTxt(st, s) {
    if (!s) return '기록 없음';
    if (isP(st.me.pos)) return s.p.outs ? `${Math.floor(s.p.outs / 3)}${s.p.outs % 3 ? '.' + s.p.outs % 3 : ''}이닝 평균자책점 ${f2(fmEra(s.p))} · 탈삼진 ${s.p.K || 0} · 볼넷 ${s.p.BB || 0}` : '등판 없음';
    return s.b.PA ? `${s.b.PA}타석 OPS ${f3(fmOps(s.b))} · 홈런 ${s.b.HR || 0} · 삼진 ${s.b.K || 0}` : '타석 없음';
  }
  const fmEnough = (st, s) => s && (isP(st.me.pos) ? (s.p.outs || 0) >= 30 : (s.b.PA || 0) >= 30);
  function fmBefore(st) {   // 바꾸기 전 기록: 올해 1군+퓨처스, 적으면 지난 시즌
    const c = st.lg.cur, a = fmEmpty(); fmAdd(a, c.stats.ME); fmAdd(a, c.fut && c.fut.stats.ME);
    if (fmEnough(st, a)) return { s: a, why: `${st.lg.year} 시즌 바꾸기 전까지` };
    const h = (st.hist || []).filter(x => x.k || x.f).slice(-1)[0]; if (!h) return { s: a, why: '바꾸기 전 기록 적음' };
    const b = fmEmpty(); fmAdd(b, h.k); fmAdd(b, h.f); return { s: b, why: `${h.year} 시즌` };
  }
  // 180차 (사용자 요청 11): 자세는 코치 추천을 받거나 내가 제안한다. 시즌 밖이면 개막과 함께 시작하도록 예약한다
  const FMS = {
    '오픈 스탠스': r => (r.con + r.pow) / 2 - 2, '클로즈드 스탠스': r => (r.pow + r.eye) / 2 - 3, '레그킥': r => r.pow - 1, '노스텝': r => (r.con + r.eye) / 2, '어퍼스윙': r => r.pow, '레벨스윙': r => r.con, '짧은 그립': r => (r.con + r.eye) / 2 + (50 - r.pow) / 4,
    '오버핸드': r => r.vel, '스리쿼터': r => r.brk, '사이드암': r => r.ctl - 3, '언더핸드': r => r.ctl - 8, '독특한 디셉션': r => r.men - 5,
  };
  const fmRank = st => Object.keys(fmList(st)).filter(n => n !== fmOf(st).cur).map(n => [n, (FMS[n] || (() => 0))(st.me.r)]).sort((a, b) => b[1] - a[1]);
  function fmPropose(st, to) {   // '' = 바로 상담 시작
    const F = fmOf(st), lg = st.lg; if (F.ch) return '이미 바꾸는 중이다'; if (!fmList(st)[to] || to === F.cur) return '바꿀 자세를 고르자';
    const e = fmAsk(st, to); if (!e) return ''; if (st.svc || st.phase !== 'pro') return e;
    F.q = to; log(st, `${fmKind(st)} 변경 예약: ${to}`); return `${to} — 좋다. ${lg.cur.phase === 'reg' && lg.cur.day === 0 ? '이번 시즌' : '다음 시즌'} 개막과 함께 기초 적응부터 시작한다.`;
  }
  function fmRecMail(st) {
    const L = fmRank(st).slice(0, 2), l = fmList(st), K = fmKind(st);
    mail(st, { cat: '훈련', from: fmCoach(st), title: `🪞 ${K} 추천`, body: `네 능력치를 보고 골랐다. 지금은 ${fmOf(st).cur}.\n\n${L.map(([n], i) => `${i + 1}. ${n} — ${l[n]}`).join('\n')}\n\n바꾸면 기초 적응 2주 → 실전 시험 3주 → 적응 평가 1개월을 거친다. 자세 훈련을 하면 적응이 빨라진다.`, need: { kind: 'fmRec', opts: L.map(([n]) => [n, `${jo(n, '으로', '로')} 바꿔 보겠다`]).concat([['no', '지금 자세를 지키겠다']]) } }, true);
  }
  function fmAsk(st, to) {   // 코치 상담 요청
    const F = fmOf(st), lg = st.lg;
    if (st.phase !== 'pro' || !lg || lg.cur.phase !== 'reg') return '정규시즌 중에만 바꿀 수 있다';
    if (st.date > ymd(lg.year, FM.last[0], FM.last[1])) return `시즌 안에 평가까지 마치려면 ${FM.last[0]}/${FM.last[1]}까지 시작해야 한다`;
    if (F.ch) return '이미 바꾸는 중이다';
    if (!fmList(st)[to] || to === F.cur) return '바꿀 스타일을 고르자';
    if (st.svc) return '복무 중에는 바꿀 수 없다';
    F.ch = { to, from: F.cur, d0: st.date, stage: 'consult', next: addDays(st.date, FM.days.consult), pre: fmBefore(st), acc: fmEmpty(), tw: false };
    log(st, `${fmKind(st)} 변경 상담 (${F.cur} → ${to})`);
    return '';
  }
  function fmGame(st, kb, fb) { const C = st.pf && st.pf.ch; if (!C || (C.stage !== 'trial' && C.stage !== 'eval')) return; fmAdd(C.acc, kb); fmAdd(C.acc, fb); }
  function fmDaily(st) {
    const F = st.pf; if (!F || st.phase !== 'pro') return; const lg = st.lg;
    if (F.q && !F.ch && lg.cur.phase === 'reg') { fmAsk(st, F.q); if (F.ch) { F.ch.side = true; F.ch.stage = 'base'; F.ch.next = addDays(st.date, FM.days.base); mail(st, { cat: '훈련', from: fmCoach(st), title: `${fmKind(st)} 변경 시작: ${F.q}`, body: `겨울에 정한 대로 ${F.q} 기초 적응부터 시작한다. 2주 동안 훈련실에서 반복한다.` }, true); } F.q = null; }
    const C = F.ch; if (!C || C.stage === 'decide' || st.date < C.next) return;
    const who = fmCoach(st), K = fmKind(st);
    if (C.stage === 'consult') { C.stage = 'base'; C.next = addDays(st.date, FM.days.base); mail(st, { cat: '훈련', from: who, title: `${K} 상담: ${C.to}`, body: `${C.to} — ${fmList(st)[C.to]}.\n지금 ${C.from}에서 바꿔 보자. 일정:\n· 기초 적응 2주 (훈련실 반복 훈련)\n· 실전 시험 3주 (경기에서 써 본다)\n· 적응 평가 1개월 (바꾸기 전후 성적 비교)\n· 최종 결정 면담 (유지 · 추가 수정 · 원상복귀)\n\n비교 기준: ${C.pre.why} ${fmTxt(st, C.pre.s)}` }, true); return; }
    if (C.stage === 'base') { C.stage = 'trial'; C.next = addDays(st.date, FM.days.trial); C.acc = fmEmpty(); cand(st, 'me', 20, { cat: '훈련', from: who, title: `${K} 실전 시험 시작`, body: `기초 적응이 끝났다. 앞으로 3주 동안 경기에서 ${jo(C.to, '으로', '로')} 나선다. 이때부터 성적을 따로 센다.` }); return; }
    if (C.stage === 'trial') { C.stage = 'eval'; C.next = addDays(st.date, FM.days.eval); return; }
    if (C.stage === 'eval') return fmDecide(st);
  }
  function fmDecide(st) {
    const F = st.pf, C = F.ch; C.stage = 'decide';
    const pit = isP(st.me.pos), a = C.pre.s, b = C.acc, ok = fmEnough(st, b);
    const d = !ok ? 0 : pit ? fmEra(a.p) - fmEra(b.p) : fmOps(b.b) - fmOps(a.b);   // + 면 좋아짐
    const verdict = !ok ? '실전 기록이 아직 적어 판단하기 어렵다' : d >= (pit ? 0.5 : 0.04) ? '확실히 좋아졌다' : d > (pit ? -0.5 : -0.04) ? '큰 차이는 없다' : '오히려 나빠졌다';
    mail(st, { cat: '훈련', from: fmCoach(st), title: `${fmKind(st)} 최종 결정 면담: ${C.to}`, body: `바꾸기 전 (${C.pre.why}): ${fmTxt(st, a)}\n바꾼 뒤 (실전 시험부터): ${fmTxt(st, ok || (b.b.PA || b.p.outs) ? b : null)}\n\n코치 판단: ${verdict}.\n어떻게 할까?`, need: { kind: 'fm', opts: [['keep', `${C.to} 유지`], ...(C.tw ? [] : [['tweak', '추가 수정 (3주 더)']]), ['back', `${jo(C.from, '으로', '로')} 원상복귀`]] } }, true);
  }
  function fmAnswer(st, m, opt) {
    const F = fmOf(st), C = F.ch; if (!C || C.stage !== 'decide') return;
    if (opt === 'tweak' && !C.tw) { C.tw = true; C.stage = 'eval'; C.next = addDays(st.date, FM.days.tweak); log(st, `${fmKind(st)} 추가 수정 (${C.to})`); return; }
    const keep = opt !== 'back';
    if (keep) { F.cur = C.to; F.prime = { y: st.lg.year, pre: C.pre.s, done: false }; }
    F.his.unshift({ d: st.date, from: C.from, to: C.to, res: keep ? '유지' : '원상복귀', pre: fmTxt(st, C.pre.s), post: fmTxt(st, C.acc), side: !!C.side }); F.his = F.his.slice(0, 20);
    log(st, keep ? `${fmKind(st)} 변경: ${C.from} → ${C.to}` : `${fmKind(st)} 원상복귀 (${C.from})`);
    F.ch = null;
  }
  function fmYear(st) {   // 시즌 뒤: 끝나지 않은 변경 정리 · 제2의 전성기 · 사이드암 전향 제안
    if (st.phase !== 'pro' || !st.lg) return;
    const F = fmOf(st), lg = st.lg, me = st.me, pit = isP(me.pos), c = lg.cur, s = fmEmpty(); fmAdd(s, c.stats.ME); fmAdd(s, c.fut && c.fut.stats.ME);
    if (F.ch && F.ch.stage !== 'decide' && F.ch.stage !== 'consult' && F.ch.stage !== 'base') fmDecide(st);
    else if (F.ch && F.ch.stage !== 'decide') { log(st, `${fmKind(st)} 변경 중단 (시즌 종료)`); F.ch = null; }
    const P = F.prime;
    if (P && !P.done && lg.year >= P.y && me.age >= FM.prime.age) {   // 바꾼 그해·다음 해 시즌 성적이 바꾸기 전보다 크게 좋아지면
      const big = pit ? (s.p.outs || 0) >= FM.prime.outs && fmEra(P.pre.p) - fmEra(s.p) >= FM.prime.era : (s.b.PA || 0) >= FM.prime.pa && fmOps(s.b) - fmOps(P.pre.b) >= FM.prime.ops;
      if (big) { P.done = true; mail(st, { cat: '중요', from: '언론', title: `🔥 제2의 전성기 — ${F.cur}`, body: `${kAge(me.age)}세 ${me.name}. ${jo(F.cur, '으로', '로')} 바꾼 뒤 다시 살아났다.\n바꾸기 전: ${fmTxt(st, P.pre)}\n${lg.year} 시즌: ${fmTxt(st, s)}` }, true); log(st, `제2의 전성기 (${F.cur})`); }
      else if (lg.year >= P.y + 1) P.done = true;
    }
    if (pit && !F.sideAsk && F.cur !== '사이드암' && F.cur !== '언더핸드' && me.age >= FM.side.age[0] && me.age <= FM.side.age[1] && (s.p.outs || 0) >= FM.side.outs && fmEra(s.p) >= FM.side.era) {
      F.sideAsk = lg.year;
      mail(st, { cat: '훈련', from: '투수코치', title: '분기점: 사이드암 전향', body: `올해 ${fmTxt(st, s)}. 지금 ${jo(F.cur, '으로', '로')}는 한계가 보인다.\n팔 각도를 내려 사이드암으로 바꿔 보는 건 어떨까? 횡적인 움직임으로 타자 눈을 속인다.\n바꾸면 개막 뒤 기초 적응 2주부터 시작한다. 결정은 평가가 끝난 뒤에 다시 한다.`, need: { kind: 'fm2', soft: true, opts: [['side', '사이드암 전향'], ['keep', '기존 방식 유지']] }, due: ymd(lg.year + 1, 1, 19) }, true);
    }
  }
  function fmAnswer2(st, m, opt) { const F = fmOf(st); if (opt === 'side') { F.q = '사이드암'; log(st, '사이드암 전향 결정'); } }
  function fmPanel(st) {
    if (st.phase !== 'pro') return '';
    const F = fmOf(st), L = fmList(st), C = F.ch, K = fmKind(st), lg = st.lg;
    const can = !C && !st.svc, recT = st.mail.some(m => m.need && m.need.kind === 'fmRec' && !m.done);
    const stg = C ? { consult: '코치 상담', base: '기초 적응', trial: '실전 시험', eval: '적응 평가', decide: '최종 결정 면담 (소식함)' }[C.stage] : '';
    return `<div class="panel small"><h3>🎯 ${K}과 플레이 스타일</h3>
      <div>지금: <b>${esc(F.cur)}</b> — ${esc(L[F.cur] || '')}</div>
      ${C ? `<div style="margin-top:4px">변경 중: ${esc(C.from)} → <b>${esc(C.to)}</b> · ${stg}${C.stage !== 'decide' ? ` (다음 단계 ${mdTxt(C.next)})` : ''}<br><span class="tiny muted">실전 시험부터: ${esc(fmTxt(st, C.acc))}</span></div>` : ''}
      <div class="tiny muted" style="margin:6px 0 4px">${can ? `내가 제안: 바꿔 볼 자세를 고르면 코치에게 제안한다 (정규시즌 ${FM.last[0]}/${FM.last[1]}까지는 바로, 그 밖에는 다음 개막부터)` : C ? '변경이 끝나면 다시 고를 수 있다' : '지금은 바꿀 수 없다'}. 특징은 표시용이고 경기 판정은 그대로다.${F.q ? ` <b>예약됨: ${esc(F.q)}</b>` : ''}</div>
      ${can && !recT ? '<button class="btn small go" data-act="l-fmrec" style="margin-bottom:6px">코치 추천 받기</button>' : ''}
      ${F.q || (C && C.stage === 'consult') ? '<button class="btn small" data-act="l-fm-no" style="margin-bottom:6px">변경 취소</button>' : ''}
      <div class="seg wrap">${Object.keys(L).map(n => `<button class="${n === F.cur ? 'on' : UI.fmSel === n ? 'pick' : ''}" data-act="l-fm" data-v="${esc(n)}">${esc(n)}${n === F.cur ? ' (지금)' : ''}</button>`).join('')}</div>
      ${UI.fmSel && L[UI.fmSel] ? `<div class="l-plan" style="margin-top:8px"><b>${esc(UI.fmSel)}</b><div class="small">${esc(L[UI.fmSel])}</div>${UI.fmSel === F.cur ? '<div class="tiny muted">지금 쓰는 자세다</div>' : can ? `<div class="row" style="margin-top:6px;gap:6px"><button class="btn small go" data-act="l-fm" data-v="${esc(UI.fmSel)}">한 번 더 눌러 선택</button><button class="btn small" data-act="l-fm-un">취소</button></div>` : ''}</div>` : '<div class="tiny muted" style="margin-top:6px">한 번 누르면 설명, 한 번 더 누르면 선택된다</div>'}
      ${F.his.length ? `<div style="margin-top:6px">${F.his.slice(0, 5).map(h => `<div class="tiny">${dTxt(h.d)} ${esc(h.from)} → ${esc(h.to)} · <b>${h.res}</b><br><span class="muted">전 ${esc(h.pre)} / 후 ${esc(h.post)}</span></div>`).join('')}</div>` : ''}</div>`;
  }
  // ---------- 32-5 구단 장기 계획과 세대교체 [추가방안4] ----------
  // 15-2 시즌 방향(도전·경쟁·재건) 위에 3~5년 운영 단계를 둔다. 10개 구단 모두 시즌 끝에 단계를 다시 정한다.
  // 단계 전환 조건, 단계와 15-2 방향·15-4 성향의 관계는 원문 [미정] → 아래 값은 [기본값 M9]
  const CP = {
    T: {
      '전면 리빌딩': { d: '베테랑 정리, 신인 육성', dir: '재건', bud: 0.8 },
      '육성 단계': { d: '유망주 실전 경험 확보', dir: '재건', bud: 0.9 },
      '경쟁 진입': { d: '부족한 포지션 보강', dir: '경쟁', bud: 1.1 },
      '우승 도전': { d: '대형 FA 영입 및 적극적인 트레이드', dir: '도전', bud: 1.2 },
      '왕조 유지': { d: '핵심 선수 장기계약', dir: '도전', bud: 1.1 },
      '세대교체': { d: '고령 주전과 신인 병행', dir: '경쟁', bud: 1 },
      '전력 붕괴': { d: '감독·단장 교체 및 운영 방향 재설정', dir: '재건', bud: 0.8 },
    },
    old: 1.2, core: 15,   // old: 주축 평균 나이가 리그 평균보다 이만큼 많으면 '노쇠' [기본값 M9]
  };
  const cpOf = st => st.cp || (st.cp = {});
  function cpCoreAge(st, tid) {   // 주축(OVR 상위 15명) 평균 나이
    const lg = st.lg, t = lg.teams.find(x => x.id === tid); if (!t) return 28;
    const ps = t.roster.map(id => id === 'ME' ? { age: st.me.age, o: ovrD(st.me) } : lg.players[id] && { age: lg.players[id].age || 27, o: M.dispOvr(lg.players[id].r, lg.players[id].pos) }).filter(Boolean).sort((a, b) => b.o - a.o).slice(0, CP.core);
    return ps.length ? Math.round(ps.reduce((a, p) => a + p.age, 0) / ps.length * 10) / 10 : 28;
  }
  const cpFirst = r => r <= 2 ? '우승 도전' : r <= 5 ? '경쟁 진입' : r <= 7 ? '육성 단계' : '전면 리빌딩';
  function cpNext(ph, n, r, r0, champ, gap) {   // gap = 주축 나이 − 리그 평균   // 전환 규칙 [기본값 M9]
    if ((ph === '경쟁 진입' || ph === '우승 도전' || ph === '왕조 유지') && r0 && r0 <= 4 && r >= 8) return '전력 붕괴';
    switch (ph) {
      case '전력 붕괴': return '전면 리빌딩';
      case '전면 리빌딩': return r <= 4 ? '경쟁 진입' : n >= 2 ? '육성 단계' : ph;
      case '육성 단계': return r <= 5 ? '경쟁 진입' : n >= 4 && r >= 9 ? '전면 리빌딩' : ph;
      case '경쟁 진입': return champ || r <= 2 ? '우승 도전' : n >= 2 && r >= 9 ? '육성 단계' : ph;
      case '우승 도전': return champ ? '왕조 유지' : r >= 7 ? (gap >= CP.old ? '세대교체' : '경쟁 진입') : ph;
      case '왕조 유지': return gap >= CP.old || r >= 6 ? '세대교체' : ph;
      case '세대교체': return r >= 9 ? '전면 리빌딩' : n >= 2 ? (r <= 3 ? '우승 도전' : r <= 6 ? '경쟁 진입' : '육성 단계') : ph;
    }
    return ph;
  }
  function cpInit(st) {   // 처음 맞는 시즌 끝: 그 시즌 순위로 다음 해 시작 단계 (전환은 그다음 해부터)
    const C = cpOf(st), lg = st.lg; if (!lg || C.init) return false; C.init = lg.year;
    const S = M.leagueStandings(lg);
    S.forEach((s, i) => { const ph = cpFirst(i + 1); C[s.id] = { ph, y0: lg.year + 1, his: [[lg.year + 1, ph]], r0: i + 1, age: cpCoreAge(st, s.id) }; });
    const c = C[lg.my], F = fcOf(st);
    if (c) mail(st, { cat: '구단', from: `${tName(st, lg.my)} 단장 ${F.gm.name}`, title: `🗓 구단 운영 단계: ${c.ph}`, body: `${lg.year} 시즌 ${c.r0}위. 주축 평균 ${kAge(c.age)}세.\n구단은 앞으로 3~5년을 '${c.ph}'(${CP.T[c.ph].d}) 단계로 본다.\n\n너에게는: ${cpMine(st, c.ph)}` }, true);
    return true;
  }
  const cpPh = (st, tid) => { const c = st.cp && st.cp[tid]; return c ? c.ph : null; };
  const cpDir = (st, tid) => { const p = cpPh(st, tid); return p ? CP.T[p].dir : null; };   // 32-6 가치 가중치에 쓰는 방향
  const cpBud = (st, tid) => { const p = cpPh(st, tid); return p ? CP.T[p].bud : 1; };       // 17장 FA 예산 배율
  function cpMine(st, ph) {   // 내 팀 단계가 나에게 뜻하는 것
    const me = st.me, a = me.age, c = compare(st, slotOf(me.pos)), lead = c.diff >= 0 && st.lvl === 'kbo';
    switch (ph) {
      case '전면 리빌딩': return a <= 25 ? '젊은 너에게는 기회다. 실전에서 보여 주면 자리가 생긴다.' : a >= 31 ? '고참인 너도 정리 대상에서 자유롭지 않다. 트레이드 문의가 올 수 있다.' : '나이와 상관없이 실전 성적으로 다시 자리를 정한다.';
      case '육성 단계': return a <= 25 ? '유망주에게 실전을 준다. 퓨처스와 1군 시험 기회가 늘어난다.' : '젊은 선수 출전이 늘어 네 출전 시간이 줄 수 있다.';
      case '경쟁 진입': return `구단은 약한 포지션을 보강한다. ${lead ? `${POS_KO[me.pos]} 주전인 네 자리보다 다른 곳이 먼저다.` : `${POS_KO[me.pos]}에 영입이 붙으면 경쟁이 세진다.`}`;
      case '우승 도전': return lead ? '네가 중심 전력이다. 우승을 노리는 해다.' : '대형 영입이 이어지면 백업인 너의 경쟁자가 늘 수 있다.';
      case '왕조 유지': return lead ? '구단은 핵심 선수와 오래 가려 한다. 장기 계약 이야기가 나올 수 있다.' : '주축은 그대로 간다. 자리를 얻으려면 확실히 보여 줘야 한다.';
      case '세대교체': return a >= 31 ? '네 자리에 젊은 선수가 함께 기용될 수 있다. 역할이 바뀔 준비를 하자.' : a <= 26 ? '고참 자리를 이어받을 기회다.' : '고참과 신인 사이에서 역할이 정해진다.';
      case '전력 붕괴': return '감독과 단장이 바뀌고 방향을 다시 잡는다. 모두 처음부터 다시 평가받는다.';
    }
    return '';
  }
  function cpYear(st) {   // 시즌 끝: 10개 구단 단계 다시 정하기 (순위·우승·주축 나이·단계 기간)
    if (st.phase !== 'pro' || !st.lg || !st.mg) return; if (cpInit(st)) return;
    const lg = st.lg, C = cpOf(st), S = M.leagueStandings(lg), champ = lg.cur.champion, big = [];
    const AG = {}; S.forEach(s => { AG[s.id] = cpCoreAge(st, s.id); }); const avg = Object.values(AG).reduce((a, b) => a + b, 0) / S.length;
    S.forEach((s, i) => {
      const r = i + 1, c = C[s.id] || (C[s.id] = { ph: cpFirst(r), y0: lg.year, his: [[lg.year, cpFirst(r)]], r0: null });
      const n = lg.year - c.y0 + 1, age = AG[s.id], nx = cpNext(c.ph, n, r, c.r0, champ === s.id, age - avg);
      c.r0 = r; c.age = age;
      if (nx === c.ph) return;
      const old = c.ph; c.ph = nx; c.y0 = lg.year + 1; c.his.push([lg.year + 1, nx]); c.his = c.his.slice(-12);
      if (nx === '전력 붕괴') {   // 감독·단장 교체
        mgFire(st, s.id, '전력 붕괴로 운영 방향 재설정'); mgHire(st, s.id);
        const F = fcOf(st, s.id); F.gm = { name: fcName(st, 'gm|' + s.id + '|' + lg.year), s: fcPick(st, 'gm|' + s.id + '|' + lg.year, Object.keys(FC.gm)) };
      }
      if (s.id === lg.my) {
        const F = fcOf(st);
        mail(st, { cat: '구단', from: `${tName(st, lg.my)} 단장 ${F.gm.name}`, title: `🗓 구단 운영 단계: ${nx}`, body: `${lg.year} 시즌 ${r}위${champ === s.id ? ' · 우승' : ''}. 주축 평균 ${kAge(age)}세.\n${old} → ${nx}: ${CP.T[nx].d}.\n앞으로 3~5년은 이 방향으로 간다.\n\n너에게는: ${cpMine(st, nx)}` }, true);
        log(st, `구단 운영 단계: ${nx}`);
      } else big.push(`${tName(st, s.id)} ${old} → ${nx}`);
    });
    if (big.length) cand(st, '', 20, { cat: '리그', title: `🗓 ${lg.year} 겨울 구단 운영 방향`, body: big.join('\n') });
  }
  const cpLine = st => { const c = st.cp && st.lg && st.cp[st.lg.my]; if (!c) return ''; return `<div class="tiny" style="margin-top:4px">운영 단계: <b>${esc(c.ph)}</b> (${c.y0}~) — ${esc(CP.T[c.ph].d)}<br><span class="muted">${c.his.map(h => `${h[0]} ${esc(h[1])}`).join(' → ')}</span></div>`; };
  // ---------- 34-3 기자회견과 과거 발언 [추가방안4] ----------
  // 21-3 인터뷰를 넓힌다: 같은 주간 인터뷰(빈도 제한·넘김·기용 불만 → 감독 중재 그대로)에서 선수 상황에 맞는 질문을 고른다.
  // 발언은 원장(st.pq)에 남기고, 시즌 초 약속은 시즌 막판에 다시 묻고 달성하면 그 발언을 인용한 기사가 나온다(실제 기록이 있을 때만, 22-2).
  // 답변별 수치 변화는 원문 [미정] → 기존 21-3 효과만 쓰고 새 답은 반응 문구만 [기본값 M9]
  const PC = {
    late: '09-01', promBy: '07-01', minPA: 60, minOut: 60,
    bad: { ops: 0.6, era: 5.5 }, faBad: { ops: 0.65, era: 5 }, hot: { ops: 0.95, era: 2.3 },
    K: { HR: ['홈런', '개', 5], H: ['안타', '개', 10], SB: ['도루', '개', 5], W: ['승', '', 1], K: ['탈삼진', '개', 10], SV: ['세이브', '개', 5], HLD: ['홀드', '개', 5] },
    re: { prove: '기대와 관심이 커졌다.', long: '무난한 답이라는 평이다.', adapt: '적응 이야기는 다음에 다시 묻겠다고 한다.', team: '팀을 먼저 생각한다는 기사가 나왔다.', refuse: '이 이야기는 더 묻지 않기로 했다.', ok: '적응을 마쳤다는 기사가 나왔다.', time: '조금 더 지켜보자는 분위기다.', keep: '끝까지 해 보겠다는 말이 기사 제목이 됐다.', fail: '솔직한 답이라는 평이다.' },
  };
  const pcOf = st => st.pq || (st.pq = { list: [], prom: null, closed: {}, adapt: null });
  const pcOps = b => { const pa = (b.AB || 0) + (b.BB || 0); return pa ? ((b.H || 0) + (b.BB || 0)) / pa + ((b.H || 0) + (b.D || 0) + 2 * (b.T || 0) + 3 * (b.HR || 0)) / Math.max(1, b.AB || 0) : 0; };
  const pcEra = p => p.outs ? (p.ER || 0) * 27 / p.outs : 0;
  const pcNum = (k, n) => PC.K[k][0] === '승' ? `${n}승` : `${PC.K[k][0]} ${n}${PC.K[k][1]}`;
  const pc3 = x => x.toFixed(3).replace(/^0/, '');
  function pcForm(st) {   // 올 시즌 1군 기록이 충분할 때만
    const s = st.lg.cur.stats.ME; if (!s) return null;
    if (isP(st.me.pos)) { const p = s.p || {}; return p.outs >= PC.minOut ? { p: true, v: pcEra(p), txt: `평균자책점 ${pcEra(p).toFixed(2)}` } : null; }
    const b = s.b || {}, pa = (b.AB || 0) + (b.BB || 0); return pa >= PC.minPA ? { p: false, v: pcOps(b), txt: `OPS ${pc3(pcOps(b))}` } : null;
  }
  const pcBad = (f, T) => f && (f.p ? f.v >= T.era : f.v < T.ops);
  function pcBig(st) {   // 이번 시즌 시작 전에 맺은 FA·다년 계약
    const C = st.contract, y = st.lg.year; if (!C || !C.signed || !(C.kind === 'FA' || C.kind === '다년')) return null;
    const first = (C.yrs || []).map(x => x[0]).filter(v => v >= y).sort()[0]; if (first !== y || dayDiff(C.signed, st.date) > 330) return null;
    const tot = C.total || (C.yrs || []).filter(x => x[0] >= y).reduce((a, x) => a + x[1], 0); return { tot, kind: C.kind };
  }
  function pcStatKey(st) {   // 약속할 기록: 타자 홈런(파워형)·안타·도루(주력형) / 선발 승·탈삼진, 구원 세이브·홀드
    const me = st.me, r = me.r || {}, s = st.lg.cur.stats.ME || { b: {}, p: {} };
    if (me.pos === 'SP') return (r.vel || 0) >= (r.ctl || 0) ? 'K' : 'W';
    if (me.pos === 'RP') return (s.p.SV || 0) >= (s.p.HLD || 0) && (s.p.SV || 0) > 0 ? 'SV' : 'HLD';
    return (r.pow || 0) >= (r.con || 0) && (r.pow || 0) >= (r.spd || 0) ? 'HR' : (r.spd || 0) > (r.con || 0) + 5 ? 'SB' : 'H';
  }
  function pcCur(st, k) { const s = st.lg.cur.stats.ME || { b: {}, p: {} }; return (['W', 'K', 'SV', 'HLD'].indexOf(k) >= 0 ? s.p[k] : s.b[k]) || 0; }
  function pcTarget(st, k) {   // 지금 페이스 × 1.1, 단위로 올림 (경기 적으면 지난 시즌 기록 기준)
    const lg = st.lg, sd = lg.cur.stand[lg.my] || {}, g = (sd.w || 0) + (sd.l || 0) + (sd.t || 0), cur = pcCur(st, k), u = PC.K[k][2];
    let base = g >= 15 ? cur / g * 144 : 0;
    if (base <= 0) { const h = (st.hist || []).filter(x => x.lv === '1군').slice(-1)[0]; const sv = h && (['W', 'K', 'SV', 'HLD'].indexOf(k) >= 0 ? h.p : h.b); base = sv && sv[k] || 0; }
    return Math.max(u, Math.ceil(base * 1.1 / u) * u);
  }
  function pcPick(st) {   // 이번 주 인터뷰 질문 (null이면 기존 21-3 질문)
    const P = pcOf(st), lg = st.lg, y = lg.year, f = pcForm(st), md = st.date.slice(5), shut = t => P.closed[t] === y;
    const pr = P.prom && P.prom.y === y ? P.prom : null;
    if (pr && !pr.asked && md >= PC.late) {
      pr.asked = st.date; const cur = pcCur(st, pr.k);
      return { t: 'prom', q: `${dTxt(pr.d)} 인터뷰에서 올해 목표로 ${jo(pr.txt, '을', '를')} 말했습니다. 지금 ${pcNum(pr.k, cur)}인데 아직 가능하다고 봅니까?`, opts: [['keep', '끝까지 해 보겠습니다.'], ['fail', '솔직히 쉽지 않습니다.'], ['team', '개인 기록보다 팀 승리가 중요합니다.']] };
    }
    if (P.adapt && P.adapt.y === y && !P.adapt.done && !shut('fa')) { P.adapt.done = st.date; return { t: 'adapt', q: `지난번에 새 환경에 적응 중이라고 했는데, 지금은 어떻습니까? (${f ? f.txt : '기록 집계 전'})`, opts: [['ok', '이제 거의 적응했습니다.'], ['time', '아직 시간이 조금 더 필요합니다.'], ['refuse', '인터뷰를 거절한다.']] }; }
    const big = pcBig(st);
    if (big && pcBad(f, PC.faBad) && !shut('fa')) return { t: 'fa', q: `올 시즌을 앞두고 ${wonTxt(big.tot)} 계약을 체결했습니다. 하지만 지금까지 기록(${f.txt})이 기대에 미치지 못하고 있는데 부담을 느끼고 있습니까?`, opts: [['prove', '결과로 증명하겠습니다.'], ['long', '아직 시즌은 많이 남았습니다.'], ['adapt', '새로운 환경에 적응 중입니다.'], ['team', '개인 성적보다 팀 승리가 중요합니다.'], ['refuse', '인터뷰를 거절한다.']] };
    if (pcBad(f, PC.bad) && !shut('slump')) return { t: 'slump', q: `올 시즌 기록이 ${f.txt}입니다. 부진의 원인을 어떻게 보고 있습니까?`, opts: [['prove', '결과로 증명하겠습니다.'], ['long', '아직 시즌은 많이 남았습니다.'], ['team', '개인 성적보다 팀 승리가 중요합니다.'], ['refuse', '인터뷰를 거절한다.']] };
    if (f && (f.p ? f.v <= PC.hot.era : f.v >= PC.hot.ops) && !shut('hot')) {
      const opts = [['thx', '동료와 코치님 덕분입니다.'], ['team', '개인 성적보다 팀 승리가 중요합니다.']]; if (!pr && md < PC.promBy) opts.splice(1, 0, ['goal', '목표 기록을 말한다.']);
      return { t: 'hot', q: `올 시즌 ${f.txt}, 좋은 흐름입니다. 비결이 뭡니까?`, opts };
    }
    return null;
  }
  function pcAsk(st) {   // 21-3 인터뷰 메일 (질문을 고르면 그 질문, 아니면 기존 감사·도전 선언·기용 불만)
    const P = pcOf(st), x = pcPick(st);
    if (!x) { const opts = [['thx', '감사'], ['goal', '도전 선언']]; if (!(st.use && st.use.start)) opts.push(['gripe', '기용 불만']); mail(st, { cat: '사람', from: '구단 홍보팀', title: '🎤 경기 뒤 인터뷰', body: `기자들이 이번 주 이야기를 듣고 싶어 한다.`, rep: { kind: 'iv', opts } }, true); return; }
    mail(st, { cat: '사람', from: '구단 홍보팀', title: x.t === 'prom' ? '🎤 기자회견 — 시즌 초 목표' : x.t === 'fa' ? '🎤 기자회견 — 계약과 부진' : '🎤 기자회견', body: `기자: "${x.q}"`, rep: { kind: 'iv', opts: x.opts, t: x.t, q: x.q } }, true);
  }
  function pcAnswer(st, m, v) {   // 답 저장(원장) + 반응
    const P = pcOf(st), lg = st.lg, y = lg.year, t = m.rep.t || 'iv', a = (m.rep.opts.find(o => o[0] === v) || [])[1] || v;
    const e = { y, d: st.date, t, q: m.rep.q || null, a }; P.list.unshift(e); P.list = P.list.slice(0, 40);
    if (v === 'goal' && !(P.prom && P.prom.y === y) && st.date.slice(5) < PC.promBy) { const k = pcStatKey(st), n = pcTarget(st, k); P.prom = { y, d: st.date, k, n, txt: pcNum(k, n) }; e.a = `"올해 ${jo(P.prom.txt, '을', '를')} 기록해 보겠습니다."`; e.prom = 1; }
    if (v === 'refuse') { if (t === 'fa' || t === 'adapt' || t === 'slump') { P.closed.fa = y; P.closed.slump = y; } else P.closed[t] = y; }   // 관련 취재 종료 (그 시즌)
    if (v === 'adapt') P.adapt = { y, d: st.date };
    if (v === 'prove') fanAdd(st, 1, '결과로 증명하겠다는 인터뷰');   // 기존 21-3 '도전 선언' +1과 같은 크기
    if (PC.re[v]) e.re = PC.re[v];
  }
  function pcYear(st) {   // 시즌 끝: 시즌 초 약속 결과 (달성하면 당시 발언 인용 기사)
    const P = st.pq, lg = st.lg; if (!P || !P.prom || P.prom.y !== lg.year || P.prom.res) return;
    const pr = P.prom, cur = pcCur(st, pr.k); pr.got = cur; pr.res = cur >= pr.n ? '달성' : '미달';
    if (pr.res === '달성') { mail(st, { cat: '기록', from: '스포츠 기자', title: `📰 "${pr.txt}" 약속 지켰다`, body: `${dTxt(pr.d)} 인터뷰에서 "올해 ${jo(pr.txt, '을', '를')} 기록해 보겠습니다"라고 말했던 ${st.me.name}. ${lg.year} 시즌 ${jo(pcNum(pr.k, cur), '으로', '로')} 약속을 지켰다.` }, true); log(st, `시즌 초 약속 달성: ${pr.txt}`); }
    P.list.unshift({ y: lg.year, d: st.date, t: 'res', a: `시즌 초 목표 ${pr.txt} — ${pr.res} (${pcNum(pr.k, cur)})` });
  }
  function pcPanel(st) {
    const P = st.pq; if (st.phase !== 'pro' || !P || !P.list.length) return '';
    const T = { iv: '인터뷰', fa: '계약과 부진', adapt: '적응', slump: '부진', hot: '좋은 흐름', prom: '시즌 초 목표', res: '결과', award: '시상식', move: '이적' };
    return `<div class="panel small"><h3>🎤 기자회견과 과거 발언</h3>${P.prom && P.prom.y === st.lg.year ? `<div class="tiny">올해 공개 목표: <b>${esc(P.prom.txt)}</b> (${dTxt(P.prom.d)})${P.prom.res ? ` — ${P.prom.res}` : ''}</div>` : ''}
      <div class="tiny muted">${P.list.slice(0, 8).map(e => `${e.d} [${T[e.t] || e.t}] ${e.q ? esc(e.q.length > 40 ? e.q.slice(0, 40) + '…' : e.q) + ' → ' : ''}<b>${esc(e.a)}</b>${e.re ? ` · ${esc(e.re)}` : ''}`).join('<br>')}</div></div>`;
  }
  // ---------- 35-8 커리어 장기 도전과제 [추가방안4] ----------
  // 원문 표 14개. 보상은 칭호·특별 기사·은퇴 결산 표시·은퇴 카드 표시만 (크레딧·능력치 없음).
  // 원문 [미정] 기준은 [기본값 M9]: 하위 라운드 = 6라운드 이후 또는 육성선수 · 5툴 = 한 시즌 타율 .300·20홈런·20도루 + 골든글러브
  //   · 전천후 = 3개 포지션에서 각 20경기 · 이도류 = 한 시즌 300타석 + 50이닝 · 장기 부상 = '장기' 등급 부상
  // 역전의 명수(끝내기 안타)는 엔진이 끝내기 타자를 남기지 않아 '기록 수집 전'으로 둔다(추정하지 않는다).
  const LC = {
    low: 6, five: { avg: 0.3, hr: 20, sb: 20 }, util: { n: 3, g: 20 }, two: { pa: 300, outs: 150 }, dyn: 5, hire: 3, late: 30, dusk: 38, menMin: 300,   // menMin: 스승 통산이 이만큼(안타·탈삼진) 이상일 때만 '경신'으로 친다 [기본값 M9]
    L: [
      ['hs', '고졸 신화', '고졸 입단 첫 시즌 신인왕'],
      ['late', '대기만성', '30세 이후 첫 MVP'],
      ['nobody', '무명에서 전설로', '하위 라운드(6라운드 이후·육성선수) 지명 뒤 명예의 전당'],
      ['one', '원클럽맨', '한 구단에서 데뷔부터 은퇴까지'],
      ['dyn', '왕조의 중심', '같은 구단에서 5회 우승'],
      ['five', '5툴 플레이어', '한 시즌 타율 .300 · 20홈런 · 20도루 + 골든글러브'],
      ['back', '인간 승리', '장기 부상 복귀 뒤 개인상'],
      ['util', '전천후 선수', '3개 포지션에서 각 20경기 이상'],
      ['hire', '우승 청부사', '서로 다른 3개 구단에서 우승'],
      ['dusk', '황혼의 전성기', '38세 이후 골든글러브'],
      ['two', '이도류의 전설', '한 시즌 300타석 + 50이닝'],
      ['riv', '라이벌에서 동료로', '고교 라이벌과 프로에서 같은 팀으로 우승'],
      ['walk', '역전의 명수', '다수의 끝내기 안타', 'nodata'],
      ['men', '스승을 넘어서', '함께 훈련한 선배의 통산 기록(안타·탈삼진 300 이상) 경신'],
    ],
  };
  const lcOf = st => st.lc || (st.lc = { got: {}, pos: {}, men: null });
  const lcAw = h => (h.aw || []).map(String);
  const lcKS = st => st.hist.filter(h => st.log.some(x => x.txt === `${h.year} 한국시리즈 우승`));   // 우승한 해의 시즌 기록 (그 해 소속)
  function lcGame(st, kb, box) {   // 1군 경기마다 내 수비 위치 집계 (전천후)
    if (!kb || !box) return; const pos = myPosIn(box); if (!pos || pos === 'PH' || pos === 'PR') return;
    const L = lcOf(st); L.pos[pos] = (L.pos[pos] || 0) + 1;
  }
  function lcMenSet(st, m) {   // 33-2 라커룸 '선배와 개인 훈련'에 응하면 그 선배를 스승으로 기억
    const L = lcOf(st), p = st.lg && st.lg.players[m.need.sid]; if (L.men || !m.need.sid || !p || p.foreign) return; L.men = { id: m.need.sid, name: m.need.who, y: st.lg.year, d: st.date };
  }
  function lcMenCar(st) {   // 스승의 리그 통산 (구단 기록실 + 올 시즌)
    const L = st.lc, lg = st.lg; if (!L || !L.men || !lg) return null;
    const C = lg.clubRec && lg.clubRec.car && lg.clubRec.car[L.men.id], s = lg.cur && lg.cur.stats[L.men.id];
    const k = isP(st.me.pos) ? 'K' : 'H', side = isP(st.me.pos) ? 'p' : 'b';
    return { k, n: ((C && C[side][k]) || 0) + ((s && s[side][k]) || 0) };
  }
  function lcCheck(st, at) {   // 조건 확인 (at: 'year' 시즌 끝 · 'retire' 은퇴)
    const L = lcOf(st), H = st.hist, got = [];
    const pro = H.filter(h => h.lv === '1군' || h.lv === '퓨처스'), y0 = pro.length ? pro[0].year : null;
    const ok = {};
    ok.hs = !st.colName && y0 != null && H.some(h => h.year === y0 && lcAw(h).some(a => /신인/.test(a)));
    const mvp = H.filter(h => lcAw(h).indexOf('MVP') >= 0); ok.late = mvp.length > 0 && mvp[0].age >= LC.late;
    const ks = lcKS(st), byT = {}; ks.forEach(h => { byT[h.team] = (byT[h.team] || 0) + 1; });
    ok.dyn = Object.values(byT).some(n => n >= LC.dyn); ok.hire = Object.keys(byT).length >= LC.hire;
    ok.five = !isP(st.me.pos) && H.some(h => { const b = h.k && h.k.b; return b && b.AB >= 300 && b.H / b.AB >= LC.five.avg && b.HR >= LC.five.hr && b.SB >= LC.five.sb && lcAw(h).indexOf('골든글러브') >= 0; });
    const longs = (st.injH || []).filter(x => x.sev === 2);
    ok.back = longs.some(x => H.some(h => h.year > x.y && lcAw(h).some(a => !/대표|월드컵|아시안|프리미어|WBC/.test(a))) || H.some(h => h.year === x.y && x.d < h.year + '-08-01' && lcAw(h).some(a => !/대표|월드컵|아시안|프리미어|WBC/.test(a))));
    ok.util = Object.values(L.pos).filter(n => n >= LC.util.g).length >= LC.util.n;
    ok.dusk = H.some(h => h.age >= LC.dusk && lcAw(h).indexOf('골든글러브') >= 0);
    ok.two = H.some(h => h.k && h.k.b.PA >= LC.two.pa && h.k.p.outs >= LC.two.outs);
    ok.riv = !!L.rivKS;
    const mc = lcMenCar(st); if (mc && mc.n >= LC.menMin) { const t = careerTot(st), mine = isP(st.me.pos) ? t.p.K : t.b.H; ok.men = mine > mc.n; }
    if (at === 'retire') {
      const C = st.final && st.final.C; const dr = st.draft || {};
      ok.one = !!(C && C.teams && C.teams.length === 1 && st.lg);
      ok.nobody = !!(C && C.hof && (dr.dev || dr.round >= LC.low));
    }
    for (const [id, nm, how] of LC.L) if (ok[id] && !L.got[id]) { L.got[id] = { d: st.date, y: st.lg ? st.lg.year : null, age: st.me.age }; got.push([id, nm, how]); }
    for (const [id, nm, how] of got) {
      const why = id === 'men' && mc ? `${dTxt(L.men.d)} 함께 훈련했던 선배 ${L.men.name}의 통산 ${mc.k === 'K' ? '탈삼진' : '안타'} ${mc.n}개를 넘어섰다` : how;
      if (at !== 'retire') mail(st, { cat: '기록', from: '스포츠 기자', title: `🏆 도전과제 달성: ${nm}`, body: `${st.me.name} — ${why}.\n'${nm}' 칭호가 프로필에 붙는다.` }, true);
      log(st, `도전과제 달성: ${nm}`);
    }
    return got;
  }
  function lcYear(st) {   // 시즌 끝: 고교 라이벌과 같은 팀 우승 확인 후 전체 확인
    if (st.phase !== 'pro' || !st.lg) return; const lg = st.lg, L = lcOf(st);
    if (lg.cur.champion === lg.my && !L.rivKS) { const w = (st.watch || []).find(x => x.tag === '고교 라이벌' && x.pid && lg.players[x.pid]); if (w && teamOfP(st, w.pid) === lg.my) L.rivKS = { y: lg.year, name: w.name }; }
    lcCheck(st, 'year');
  }
  function lcRetire(st) {   // 은퇴: 남은 조건 확인 + 칭호에 붙이기
    if (!st.final) return; lcCheck(st, 'retire'); const L = lcOf(st);
    const names = LC.L.filter(x => L.got[x[0]]).map(x => x[1]); st.final.lc = names;
    st.final.titles = (st.final.titles || []).concat(names.filter(n => (st.final.titles || []).indexOf(n) < 0));
  }
  function lcRows(st) {
    const L = st.lc || { got: {}, pos: {} };
    return LC.L.map(([id, nm, how, nd]) => { const g = L.got[id]; return `<div class="l-hof${g ? ' ok' : ''}"><span>${g ? '🏆' : nd ? '⏸' : '·'} <b>${esc(nm)}</b> <span class="muted">${esc(how)}</span></span><span class="tiny">${g ? `${g.y || ''} · ${kAge(g.age)}세` : nd ? '기록 수집 전' : ''}</span></div>`; }).join('');
  }
  function lcPanel(st) {
    if (st.phase !== 'pro' || !st.lg) return ''; const L = lcOf(st), n = Object.keys(L.got).length;
    const pos = Object.entries(L.pos).sort((a, b) => b[1] - a[1]).map(([p, g]) => `${POS_KO[p] || p} ${g}`).join(' · ');
    const mc = lcMenCar(st);
    return `<div class="panel small"><h3>🏆 커리어 도전과제 — ${n}/${LC.L.length}</h3>${lcRows(st)}
      <div class="tiny muted" style="margin-top:4px">보상은 칭호·기사·은퇴 결산 표시뿐이다(능력치·크레딧 없음).${pos ? ` 출전 포지션: ${esc(pos)}.` : ''}${L.men ? ` 스승: ${esc(L.men.name)}${mc ? ` (통산 ${mc.k === 'K' ? '탈삼진' : '안타'} ${mc.n})` : ''}.` : ''}</div></div>`;
  }
  // ---------- 33-1 뒷부분: 중학교 배경 [추가방안4] ----------
  // 원문 8가지. 시작 능력치는 주지 않고 초기 소식함 · 감독의 기대 · 스카우트 관심도 · 고교 첫 사건에만 쓴다(20-1 '추가 스탯 없음').
  // 배경별 구체 효과는 원문 [미정] → 스카우트 관찰 배율과 문구는 [기본값 M9]
  const MB = {
    first: '03-15',
    T: {
      mvp: { n: '중학교 전국대회 MVP 출신', sc: 1.25, from: '중학교 감독', w: '전국대회 MVP 트로피는 집에 두고 와라. 고등학교는 다시 0부터다. 그래도 네가 어떤 선수인지는 내가 안다.', exp: '중학교 전국대회 MVP라는 건 들었다. 기대가 큰 만큼 더 엄하게 보겠다.', ev: ['🎤 지역 신문 인터뷰 요청', '중학교 전국대회 MVP가 어느 고교로 갔는지 궁금해하는 기자가 있다. 짧은 인터뷰를 요청했다.', [['ok', '인터뷰에 응한다'], ['no', '아직은 조용히 훈련만 하겠다']]] },
      star: { n: '지역에서 유명한 유망주', sc: 1.15, from: '동네 야구 선배', w: '우리 동네에서 너 모르는 사람 없잖아. 고등학교 가서도 이름값 해라.', exp: '지역에서 이름난 유망주라고 들었다. 소문이 맞는지는 훈련에서 보자.', ev: ['👀 첫 연습경기에 온 관중', '첫 연습경기에 동네 어른들과 중학교 후배들이 보러 왔다. 다들 네 타석·네 투구를 기다린다.', [['show', '보여 주겠다며 의욕을 낸다'], ['calm', '평소대로 하자고 마음을 다잡는다']]] },
      late: { n: '뒤늦게 야구를 시작한 선수', sc: 0.9, from: '중학교 감독', w: '시작은 늦었지만 배우는 속도는 누구보다 빨랐다. 기본기만은 놓치지 마라.', exp: '야구를 늦게 시작했다지. 그만큼 아직 보여 줄 게 많다는 뜻이다.', ev: ['📋 기본기 점검', '코치가 신입생 기본기를 하나씩 점검했다. 늦게 시작한 만큼 남들이 당연히 아는 것을 다시 짚었다.', [['ask', '모르는 건 바로 묻는다'], ['watch', '선배들 하는 걸 보고 따라 한다']]] },
      dad: { n: '야구선수 출신 아버지가 있는 선수', sc: 1.1, from: '아버지', w: '아빠도 처음엔 벤치였다. 조급해하지 말고, 힘들면 언제든 연락해라.', exp: '아버지가 선수 출신이라고? 그 이름에 기대는 선수인지 아닌지 지켜보겠다.', ev: ['📞 아버지의 전화', '첫 주를 보낸 저녁, 아버지가 전화했다. "감독님 말씀 잘 듣고 있냐? 아빠 때랑은 많이 다르지?"', [['talk', '고민을 털어놓는다'], ['fine', '잘하고 있다고만 말한다']]] },
      inj: { n: '중학교 시절 부상을 겪은 선수', sc: 0.95, from: '재활 트레이너', w: '중학교 때 다친 곳은 다 나았다. 그래도 무리하면 안 된다는 걸 몸이 먼저 기억할 거다.', exp: '중학교 때 크게 다쳤었다고 들었다. 몸 상태는 숨기지 말고 먼저 말해라.', ev: ['🩺 입학 메디컬 체크', '야구부 트레이너가 중학교 때 다쳤던 부위를 다시 확인했다. 지금은 문제가 없다는 소견이다.', [['care', '보강 운동을 꾸준히 하겠다고 한다'], ['go', '이제 괜찮다며 바로 훈련에 합류한다']]] },
      study: { n: '공부와 야구를 병행하던 선수', sc: 1, from: '중학교 담임선생님', w: '야구부에 가서도 책은 놓지 마라. 네가 둘 다 해내는 걸 봐 왔다.', exp: '공부도 같이 해 왔다지. 머리 쓰는 야구를 기대한다.', ev: ['📚 담임 면담', '고등학교 담임이 야구부 일정과 수업 이야기를 꺼냈다. "운동부라고 수업을 포기할 필요는 없어."', [['both', '둘 다 해 보겠다고 한다'], ['ball', '지금은 야구에 집중하겠다고 한다']]] },
      conv: { n: '다른 종목에서 전향한 선수', sc: 0.9, from: '예전 종목 코치', w: '그 종목에서 다진 몸과 감각은 어디 가지 않는다. 야구에서도 잘할 거다.', exp: '다른 종목에서 넘어왔다고? 야구는 야구다. 처음부터 배운다는 마음으로 와라.', ev: ['🏃 체력 측정', '신입생 체력 측정에서 예전 종목에서 다진 몸이 눈에 띄었다. 코치가 어떤 종목을 했는지 물었다.', [['proud', '예전 종목 이야기를 한다'], ['new', '이제 야구 선수라고만 답한다']]] },
      none: { n: '무명 선수', sc: 0.85, from: '야구부 매니저', w: '명단에 이름 하나 더 올렸다. 여기서는 아무도 너를 모른다. 그게 시작이다.', exp: '솔직히 너에 대해 아는 게 없다. 그래서 선입견도 없다. 보여 주는 만큼 쓴다.', ev: ['📝 신입생 명단', '야구부 게시판에 신입생 명단이 붙었다. 네 이름 옆에는 출신 중학교만 적혀 있다.', [['work', '남들보다 일찍 나와 훈련한다'], ['wait', '기회가 올 때까지 기다린다']]] },
    },
  };
  const mbKey = st => (st.me && st.me.bg) || 'none';
  const mbScout = st => st.me && st.me.bg && MB.T[st.me.bg] ? MB.T[st.me.bg].sc : 1;   // 배경을 고르지 않은 이전 세이브는 1   // 10-7 스카우트 관찰 확률 배율
  const mbExp = st => (MB.T[mbKey(st)] || MB.T.none).exp;     // 입학 면담에 붙는 감독의 기대
  function mbStart(st) {   // 생성 직후: 초기 소식함
    const T0 = MB.T[mbKey(st)] || MB.T.none;
    mail(st, { cat: '사람', from: T0.from, title: '고등학교 입학 축하한다', body: `${T0.w}\n\n— 중학교 배경: ${T0.n}` }, true);
  }
  function mbWeek(st) {   // 고1 3월 중순: 고교 첫 사건 (한 번)
    if (!st.me || !st.me.bg || st.mbEv || st.phase !== 'hs' || !st.hs || st.hs.grade !== 1 || st.date.slice(5) < MB.first) return;
    const T0 = MB.T[mbKey(st)] || MB.T.none, [title, body, opts] = T0.ev; st.mbEv = st.date;
    mail(st, { cat: '고교', from: '야구부', title, body: `${body}\n(답에 따라 능력치가 바뀌지는 않는다. 기록에만 남는다.)`, rep: { kind: 'mb', opts } }, true);
  }
  function mbAnswer(st, m, v) { const o = (m.rep.opts.find(x => x[0] === v) || [])[1]; if (o) log(st, `고교 첫 사건: ${m.title.replace(/^\S+\s/, '')} — ${o}`); }
  // ---------- M9 경로 검증 후속: 고교 은사의 프로행 (대표 시나리오 '고교 시절 감독이 프로 코치·감독으로') · 마지막 경기 축하 메일 ----------
  //   원문에 장치가 없어 넣은 것. 확률·연수 모두 [기본값 M9]
  const HSC = { y0: 3, p: 0.15, coachYrs: 2, candP: 0.5, inBonus: 10, trust: 15, mineP: 0.4 };
  function hscSave(st) {   // 고3 졸업 때 (대학 졸업은 제외): 고교 감독을 기억한다
    if (st.hsc || !st.hw || st.hw.col || st.phase !== 'hs') return;
    st.hsc = { name: mgrOf(st).name, sch: schName(st), stage: 'hs', y: st.hs ? st.hs.year : null };
    relAdd(st, 'HSC', st.hsc.name, '고교 은사', null);
  }
  function hscYear(st) {   // 시즌 끝: 고교 감독이 프로 구단 코치로 (프로 3년 차부터 해마다 15%)
    const H = st.hsc, lg = st.lg; if (!H || H.stage !== 'hs' || st.phase !== 'pro' || (st.proYear || 0) < HSC.y0) return;
    const R = rng(st, 'hsc|' + lg.year); if (R() >= HSC.p) return;
    const others = lg.teams.map(t => t.id).filter(t => t !== lg.my), tid = R() < HSC.mineP ? lg.my : others[Math.floor(R() * others.length)];
    Object.assign(H, { stage: 'coach', team: tid, from: lg.year });
    const mine = tid === lg.my;
    mail(st, { cat: '사람', from: `${H.name} (${H.sch} 시절 감독)`, title: `📞 ${H.sch} 감독님이 프로 코치로`, body: `"잘 지내지? 나 ${H.sch}를 떠나 ${tName(st, tid)} 코치로 가게 됐다.${mine ? ' 같은 유니폼이다. 고등학교 때처럼 봐주진 않는다.' : ' 이제 상대 더그아웃에서 너를 보겠구나.'}"` }, true);
    log(st, `고교 은사 ${H.name}, ${tName(st, tid)} 코치 부임`);
  }
  // 감독 선임 후보: 프로 코치 2년 이상이면 후보 50%. 자기 팀 내부 승격이면 점수 +10
  function hscCand(st, tid, pool) {
    const H = st.hsc, M0 = st.mg; if (!H || H.stage !== 'coach' || st.lg.year - H.from < HSC.coachYrs) return;
    let m = H.mid && M0.list[H.mid];
    if (m && m.team) return;
    if (rng(st, 'hscC|' + tid + '|' + st.date)() >= HSC.candP) return;
    if (!m) { m = mgNew(st, 'hsc'); m.name = H.name; m.age = Math.max(m.age, 50); m.ab.dev = Math.max(m.ab.dev, 75); m.hsc = true; H.mid = m.id; }
    if (pool.indexOf(m) < 0) pool.push(m);
  }
  const hscBonus = (st, m, tid) => m.hsc && st.hsc && st.hsc.team === tid ? HSC.inBonus : 0;
  function hscHired(st, m, tid) {
    if (!m.hsc || !st.hsc) return; const H = st.hsc, mine = tid === st.lg.my;
    Object.assign(H, { stage: 'mgr', team: tid, mgY: st.lg.year });
    if (mine) { const d = mgT(st, tid); if (d) d.trust = Math.min(100, d.trust + HSC.trust); }
    mail(st, { cat: '중요', from: `감독 ${H.name}`, title: mine ? `🧢 ${H.sch} 시절 감독님이 우리 팀 감독으로` : `🧢 ${H.sch} 시절 감독님, ${tName(st, tid)} 감독 선임`, body: mine ? `"고등학교 벤치에서 너를 처음 주전으로 내보낸 게 엊그제 같은데. 이번엔 프로 감독과 선수로 만나는구나. 특별 대우는 없다. 대신 너를 누구보다 잘 안다."\n(감독 신뢰 +${HSC.trust})` : `"${jo(tName(st, tid), '을', '를')} 맡게 됐다. 이제 너를 상대로 작전을 짜야 하는구나. 살살 해라."` }, true);
    log(st, `고교 은사 ${H.name}, ${tName(st, tid)} 감독 부임`); relAdd(st, 'HSC', H.name, '고교 은사', `${st.lg.year} ${tName(st, tid)} 감독`);
  }
  // 은퇴 시즌 마지막 홈경기: 고교 감독 · 고교·드래프트 동기 · 가르친 후배의 축하
  function farewellMates(st) {
    const out = [], lg = st.lg, me = st.me;
    { const o = opFarewell(st); if (o) out.push(o); }
    if (st.hsc) out.push({ from: `${st.hsc.name} (${st.hsc.sch} 시절 감독${st.hsc.stage === 'mgr' ? ` · ${tName(st, st.hsc.team)} 감독` : st.hsc.stage === 'coach' ? ` · ${tName(st, st.hsc.team)} 코치` : ''})`, body: `"${jo(me.name.slice(1) || me.name, '아', '야')}, ${st.hsc.sch} 운동장에서 공 줍던 1학년이 벌써 은퇴라니. 마지막 경기, 처음 선발로 나가던 날처럼 뛰어라."` });
    for (const w of st.watch || []) {
      if (w.tag !== '고교 동기' && w.tag !== '드래프트 동기') continue;
      const where = w.pid && lg.players[w.pid] ? tName(st, teamOfP(st, w.pid) || '') : '';
      out.push({ from: `${w.name} (${w.tag}${where ? ' · ' + where : ''})`, body: w.tag === '고교 동기' ? `"${w.bat ? '네 공 받던 게 엊그제 같은데' : '같이 고등학교 운동장 뛰던 게 엊그제 같은데'}. 마지막 경기 끝나면 연락해라. 밥은 내가 산다."` : `"${w.draft ? w.draft.y + '년 ' : ''}같은 날 이름 불린 사이잖아. 네가 먼저 간다니 아쉽다. 고생 많았다."` });
    }
    if (st.mentor) out.push({ from: `${st.mentor.name} (내가 가르친 후배)`, body: `"선배님 덕분에 여기까지 왔습니다. 마지막 경기, 더그아웃에서 제일 크게 박수 치겠습니다. 자리는 제가 지키겠습니다."` });
    return out;
  }
  function farewellSend(st) {
    const L = farewellMates(st); if (!L.length) return;
    mail(st, { cat: '사람', from: '축하 메시지', title: `💌 마지막 경기를 앞두고 — ${L.length}통`, body: L.map(x => `■ ${x.from}\n${x.body}`).join('\n\n') }, true);
  }
  // ---------- 34-3 후속: 시상식 · 이적 당일 기자회견 (ROADMAP 2차-11 '아직인 것') — 기존 21-3 'iv' 답 처리(pcAnswer)를 그대로 쓴다 ----------
  //   질문·답 문구는 [기본값 M9]. 답은 발언 원장(st.pq.list)에 남는다. 'prove'는 기존처럼 팬 관심 +1
  function pcAward(st, list) {
    if (!list || !list.length) return; const y = st.lg.year, P = pcOf(st); if (P.awY === y) return; P.awY = y;
    const big = list.find(a => /MVP|골든글러브|신인왕|올해의 투수/.test(a)) || list[0];
    const q = `${y}년 ${big} 수상을 축하합니다.${list.length > 1 ? ` 올해 상을 ${list.length}개나 받았습니다.` : ''} 지금 가장 먼저 떠오르는 사람은 누구입니까?`;
    mail(st, { cat: '사람', from: '구단 홍보팀', title: '🎤 시상식 기자회견', body: `기자: "${q}"`, rep: { kind: 'iv', t: 'award', q, opts: [['thx', '함께 뛴 동료와 팬들께 감사드립니다.'], ['prove', '내년에도 결과로 증명하겠습니다.'], ['team', '개인 상보다 팀 우승이 더 갖고 싶습니다.']] } }, true);
  }
  function pcMove(st, from, to, why) {
    if (!from || from === to || st.phase !== 'pro') return;
    const q = `${jo(tName(st, from), '을', '를')} 떠나 ${tName(st, to)} 유니폼을 입게 됐습니다(${why}). 지금 심정은 어떻습니까?`;
    mail(st, { cat: '사람', from: `${tName(st, to)} 홍보팀`, title: '🎤 이적 기자회견', body: `기자: "${q}"`, rep: { kind: 'iv', t: 'move', q, opts: [['thx', `${tName(st, from)} 팬들께 감사 인사부터 드리고 싶습니다.`], ['prove', '새 팀에서 결과로 증명하겠습니다.'], ['adapt', '새로운 환경에 적응하는 게 먼저입니다.'], ['team', `${tName(st, to)}의 우승을 위해 왔습니다.`]] } }, true);
  }
  // ---------- 15-3 AI 구단끼리의 트레이드 (ROADMAP 2차-5 '아직인 것') ----------
  //   원문: 남는 포지션(가용 3명 이상) → 영입 후보, 가치 = 현재·미래·비용 (도전 65·20·15 / 경쟁 50·35·15 / 재건 30·55·15), 1대1~3대3,
  //   같은 포지션 과잉 충원 묶음 제외, 두 팀 모두 받는 가치 ≥ 내주는 가치 95%. 소문은 실제 관심 팀이 있을 때만, 친정팀과 첫 경기 날짜 연결.
  //   AI 선수는 연봉·잠재력 값이 없어서: 미래 = 능력 + (27 − 나이)×2.5, 비용 = 100 − (능력 + 24세 이후 해마다 1.5) 백분위.
  //   주 1회 판정 확률·시즌 상한·창 기간·여유 인원 기준은 [기본값 M9]. 외국인·부상·나(ME)는 제외. 같은 인원끼리만 바꿔 로스터 수는 그대로
  const AIT = { open: '04-15', dead: '07-31', p: 0.35, max: 5, surplus: 2, W: { 도전: [0.65, 0.2, 0.15], 경쟁: [0.5, 0.35, 0.15], 재건: [0.3, 0.55, 0.15] }, need: { C: 1, I: 4, O: 3, SP: 5, RP: 7 }, accept: 0.95 };
  const aitKey = p => isP(p.pos) ? (p.pos === 'SP' ? 'SP' : 'RP') : grpOf(p.pos);
  function aitVals(st) {   // 포지션별 백분위 표
    const lg = st.lg, by = {}, ov = p => M.dispOvr(p.r, p.pos);
    for (const t of lg.teams) for (const id of t.roster) { const p = lg.players[id]; if (!p || id === 'ME') continue; (by[aitKey(p)] = by[aitKey(p)] || []).push(p); }
    const pct = (arr, v) => arr.length ? 100 * arr.filter(x => x < v).length / arr.length : 50, V = {};
    for (const k in by) {
      const L = by[k], cur = L.map(ov), fut = L.map(p => ov(p) + (27 - (p.age || 27)) * 2.5), cost = L.map(p => ov(p) + Math.max(0, (p.age || 27) - 24) * 1.5);
      L.forEach((p, i) => { V[p.id] = { c: pct(cur, cur[i]), f: pct(fut, fut[i]), $: 100 - pct(cost, cost[i]), o: cur[i] }; });
    }
    return V;
  }
  function aitWeek(st, att) {   // att: 같은 주 다른 판매 구단으로 다시 시도 (최대 3번) [기본값 M9]
    att = att || 0;
    const lg = st.lg, cur = lg.cur, md = st.date.slice(5); if (cur.phase !== 'reg' || md < AIT.open || md > AIT.dead) return;
    const A = st.ait && st.ait.y === lg.year ? st.ait : (st.ait = { y: lg.year, n: 0, log: (st.ait && st.ait.log) || [] });
    if (A.n >= AIT.max) return; const R = rng(st, 'ait|' + st.wk + (att ? '|' + att : '')); if (!att && R() >= AIT.p) return;
    const V = aitVals(st), dirOf = tid => (mgT(st, tid) || {}).dir || '경쟁', val = (ids, tid) => { const w = gmW(st, tid, AIT.W[dirOf(tid)] || AIT.W.경쟁); return ids.reduce((a, id) => { const v = V[id]; return a + (v ? w[0] * v.c + w[1] * v.f + w[2] * v.$ : 0); }, 0); };
    const oo = id => id === "ME" ? M.dispOvr(st.me.r, st.me.pos) : ((V[id] || {}).o || 0);
    const day = cur.day, ok = p => p && p.id !== 'ME' && !p.foreign && !M.isHurt(lg, p.id, day) && p.role !== 'TW';
    const depth = tid => { const t = lg.teams.find(x => x.id === tid), g = {}; for (const id of t.roster) { const q = id === "ME" ? st.me : lg.players[id]; if (!q) continue; (g[aitKey(q)] = g[aitKey(q)] || []).push(id); } for (const k in g) g[k].sort((a, b) => oo(b) - oo(a)); return g; };
    const D = {}; for (const t of lg.teams) D[t.id] = depth(t.id);
    const extra = (tid, k) => (D[tid][k] || []).length - (AIT.need[k] || 1);
    const sellers = []; for (const t of lg.teams) for (const k in AIT.need) if (extra(t.id, k) >= AIT.surplus) sellers.push([t.id, k]);
    if (!sellers.length) return;
    const [sId, k] = sellers[Math.floor(R() * sellers.length)];
    const weak = tid => { const L = D[tid][k] || []; const n = AIT.need[k] || 1; return L.length < n ? -1 : oo(L[n - 1]); };
    // 판매 구단의 여유 선수(주전 다음 순번), 사는 구단 = 그 여유 선수가 와서 주전이 되는 구단 (가장 약한 주전보다 낫다), 사는 구단이 내줄 수 있는 다른 포지션 여유 선수
    const sGive = (D[sId][k] || []).slice(AIT.need[k] || 1).map(id => lg.players[id]).filter(ok).slice(0, 3).map(p => p.id);
    if (!sGive.length) return att < 2 ? aitWeek(st, att + 1) : undefined;
    const buyers = lg.teams.map(t => t.id).filter(t => t !== sId && oo(sGive[0]) > weak(t)).sort((a, b) => weak(a) - weak(b));
    let best = null, near = 0, tried = 0;
    for (const bId of buyers.slice(0, 5)) {
      const bPool = []; for (const k2 in D[bId]) if (k2 !== k && extra(bId, k2) >= 1) for (const id of D[bId][k2].slice(AIT.need[k2] || 1)) { const p = lg.players[id]; if (ok(p)) bPool.push(id); }
      for (let n = 1; n <= Math.min(3, sGive.length); n++) {
        const give = sGive.slice(0, n);
        const combos = []; const pick = (i, acc) => { if (acc.length === n) { combos.push(acc.slice()); return; } for (let j = i; j < bPool.length && combos.length < 400; j++) { acc.push(bPool[j]); pick(j + 1, acc); acc.pop(); } }; pick(0, []);
        for (const recv of combos) {
          const add = {}; for (const id of recv) { const kk = aitKey(lg.players[id]); add[kk] = (add[kk] || 0) + 1; }
          if (Object.keys(add).some(kk => extra(sId, kk) + add[kk] >= AIT.surplus + 1)) continue;   // 판매 구단 과잉 충원 묶음 제외
          const sOk = val(recv, sId) / Math.max(1, val(give, sId)), bOk = val(give, bId) / Math.max(1, val(recv, bId)); tried++; near = Math.max(near, Math.min(sOk, bOk));
          if (sOk >= AIT.accept && bOk >= AIT.accept) { const sc = Math.min(sOk, bOk); if (!best || sc > best.sc) best = { sc, bId, give, recv }; }
        }
      }
    }
    if (!best) { A.log.unshift(`${st.date} ${tName(st, sId)} ${k} 트레이드 시도 → 결렬 (${tried ? `가치 95% 미달 · 최고 ${Math.round(near * 100)}%` : buyers.length ? '맞바꿀 여유 선수 없음' : '필요한 구단 없음'})`); A.log = A.log.slice(0, 20); if (att < 2) aitWeek(st, att + 1); return; }
    aitDo(st, sId, best.bId, best.give, best.recv);
  }
  function aitDo(st, aId, bId, aGive, bGive) {
    const lg = st.lg, cur = lg.cur, ta = lg.teams.find(t => t.id === aId), tb = lg.teams.find(t => t.id === bId);
    ta.roster = ta.roster.filter(id => aGive.indexOf(id) < 0).concat(bGive); tb.roster = tb.roster.filter(id => bGive.indexOf(id) < 0).concat(aGive);
    for (const t of [ta, tb]) if (t.id !== lg.my) lg.lineups[t.id] = M.autoLineup(t.roster.map(id => lg.players[id]).filter(Boolean));
    const A = st.ait; A.n++;
    const nm = ids => ids.map(id => { const p = lg.players[id]; return `${p.name}(${POS_KO[p.pos] || p.pos})`; }).join(', ');
    let first = null; for (let d = cur.day + 1; d < cur.sched.length && !first; d++) if ((cur.sched[d] || []).some(([x, y]) => (x === aId && y === bId) || (x === bId && y === aId))) { const g = gdOf(lg, lg.year, d); first = ymd(g.y, g.m, g.d); }
    const line = `${tName(st, aId)} → ${tName(st, bId)}: ${nm(aGive)}\n${tName(st, bId)} → ${tName(st, aId)}: ${nm(bGive)}${first ? `\n이적생들의 친정팀 첫 맞대결: ${dTxt(first)}` : ''}`;
    A.log.unshift(`${st.date} ${tName(st, aId)} ↔ ${tName(st, bId)} ${aGive.length}대${bGive.length}`); A.log = A.log.slice(0, 20);
    const mine = aId === lg.my || bId === lg.my, w = (st.watch || []).find(x => x.pid && aGive.concat(bGive).indexOf(x.pid) >= 0);
    if (mine) { const inn = aId === lg.my ? bGive : aGive, out = aId === lg.my ? aGive : bGive; mail(st, { cat: '구단', from: '에이전트', title: `🔁 우리 팀 트레이드: ${nm(inn)} 합류`, body: `${line}\n\n새로 온 선수: ${nm(inn)}\n떠난 선수: ${nm(out)}\n포지션 경쟁 구도가 바뀔 수 있다.` }, true); }
    else if (w) cand(st, 'rival', 35, { cat: '사람', title: `${w.name}(${w.tag}) 트레이드`, body: line });
    else cand(st, '', 30, { cat: '리그', title: `[트레이드] ${tName(st, aId)} ↔ ${tName(st, bId)} ${aGive.length}대${bGive.length}`, body: line });
  }
  // ---------- 구단주 약속 '이 팀에서 은퇴' → 은퇴식·영구결번 (ROADMAP 2차-1 '아직인 것') ----------
  //   약속은 이적하면 새 구단 프런트로 바뀌는 st.fc와 따로 st.ownP에 남긴다. 영구결번 기준(18-5)은 그대로이고, 약속은 은퇴식 장면·기록만 바꾼다
  function opMake(st, F) { st.ownP = { tid: st.lg.my, team: tName(st, st.lg.my), owner: F.own.name, y: st.lg.year, broke: null }; }
  function opMove(st, from, to) {
    const P = st.ownP; if (!P || P.broke || P.tid !== from || from === to) return;
    P.broke = st.lg.year; log(st, `구단주와의 약속(${P.team}에서 은퇴)을 지키지 못했다`);
    mail(st, { cat: '사람', from: `${P.team} 구단주 ${P.owner}`, title: '📨 떠나는 너에게', body: `"이 팀에서 은퇴하겠다던 말, 서운하지 않다면 거짓말이겠지. 그래도 네 선택을 존중한다. 언젠가 돌아오면 문은 열려 있다."` }, true);
  }
  const opKept = st => { const P = st.ownP; return !!(P && st.lg && P.tid === st.lg.my); };   // 떠났다가 돌아와도 약속은 지킨 것으로 본다
  function opFarewell(st) { const P = st.ownP; if (!opKept(st)) return null; return { from: `${P.team} 구단주 ${P.owner}`, body: `"${P.y}년 면담에서 한 약속, 기억한다. 은퇴식은 우리가 준비했다. 마지막 경기 끝나고 그라운드에 남아 있어라."` }; }
  function opRetire(st, C) {
    const P = st.ownP; if (!P) return; const kept = opKept(st);
    st.final.C.promise = { team: P.team, kept, broke: P.broke, rn: kept && C.rn === P.team };
    if (kept) log(st, `구단주 약속대로 ${P.team}에서 은퇴식${C.rn === P.team ? ' · 영구결번식' : ''}`);
  }
  const opLine = f => { const P = f && f.C && f.C.promise; if (!P) return ''; return `<div class="tiny">구단주와의 약속 '${esc(P.team)}에서 은퇴': ${P.kept ? `✅ 지켰다 — 은퇴식${P.rn ? ' · 영구결번식' : ''}` : `지키지 못했다 (${P.broke}년 이적)`}</div>`; };
  // ---------- 가르친 후배에게 자리를 넘긴다 (대표 시나리오 2 '17년 차 그 신인에게 주전 자리를 넘겨줌') ----------
  //   같은 팀·같은 자리의 멘티가 기용점수에서 나를 3점 이상 3주 연속 앞서면 한 번 장면이 나온다. 은퇴할 때 같은 팀에 남아 있으면 후계자로 기록 [기본값 M9]
  function mtScore(st, p, slot) { const s = (st.lg.cur.stats || {})[p.id]; return scoreParts(p.r, slot, 100, seasonForm(s, isP(slot)), 0, 0, 0).total; }
  function mtWeek(st) {
    const T = st.mentor, lg = st.lg, me = st.me; if (!T || T.pass || st.phase !== 'pro' || lg.cur.phase !== 'reg' || st.svc) return;
    const p = lg.players[T.id], slot = slotOf(me.pos); if (!p || teamOfP(st, T.id) !== lg.my || p.pos !== me.pos) return;
    const c = compare(st, slot); T.lose = c.riv && c.riv.id === T.id && c.diff <= -3 ? (T.lose || 0) + 1 : 0; if (T.lose < 3) return;   // 매일 기용과 같은 비교(감독 성향 포함)에서 3점 이상 앞서기를 3주 연속 (한 주 앞선 건 흔들림) [기본값 M9]
    const mine = c.mine.total, his = c.riv.sc.total;
    T.pass = st.date; if (st.grant && st.grant.pos === slot) st.grant = null;   // 감독이 준 주전 자리도 내려놓는다
    mail(st, { cat: '감독', from: mgrTitle(st), title: `🔄 ${POS_KO[slot] || slot} 주전이 바뀐다 — ${p.name}`, body: `결론: 이번 주부터 ${POS_KO[slot] || slot} 주전은 ${jo(p.name, '이다', '다')}.\n이유: 기용점수 ${Math.round(his)} 대 ${Math.round(mine)}.\n네가 겨울마다 붙잡고 가르친 선수다. 벤치에서도 계속 봐 줘라.\n\n${p.name}: "선배님께 배운 대로 하겠습니다."` }, true);
    log(st, `${POS_KO[slot] || slot} 주전 자리를 가르친 후배 ${p.name}에게 넘겼다`); relAdd(st, T.id, p.name, '내가 가르친 후배', `${lg.year} 주전 승계`);
  }
  function mtRetire(st) {
    const T = st.mentor, lg = st.lg; if (!T || !lg || !st.final) return; const p = lg.players[T.id];
    if (!p || teamOfP(st, T.id) !== lg.my || grpOf(p.pos) !== grpOf(st.me.pos)) return;
    st.final.heir = { name: p.name, pos: p.pos, pass: T.pass || null }; log(st, `후계자: ${p.name} (${POS_KO[p.pos] || p.pos})`);
  }
  const mtLine = f => f && f.heir ? `<div class="tiny">후계자: ${esc(f.heir.name)} (${esc(POS_KO[f.heir.pos] || f.heir.pos)})${f.heir.pass ? ` · ${f.heir.pass.slice(0, 4)}년에 주전을 넘겨줌` : ''}</div>` : '';
  // ---------- 단장 성향이 실제 판단을 바꾼다 (ROADMAP 2차-1 '아직인 것': 지금까지는 소식만) [기본값 M9] ----------
  //   계약: 내 재계약 제안·FA 시장 구단 예산에 배율. 트레이드: AI 구단끼리 트레이드 가치 가중(15-3)을 성향 쪽으로 10%p 기울인다
  const GMX = { youth: { young: 1.08, old: 0.92, w: [-0.1, 0.1, 0] }, win: { young: 0.96, old: 1.06, w: [0.1, -0.1, 0] }, cost: { young: 0.92, old: 0.92, w: [-0.05, -0.05, 0.1] }, youngAge: 27 };
  function gmMul(st, tid) { const F = fcOf(st, tid), g = GMX[F.gm.s]; if (!g) return 1; return st.me.age <= GMX.youngAge ? g.young : g.old; }
  const gmWhy = (st, tid) => { const F = fcOf(st, tid), m = gmMul(st, tid); return m === 1 ? '' : `단장 ${F.gm.name}(${FC.gm[F.gm.s]}) — ${m > 1 ? '조건을 조금 올렸다' : '조건을 조금 깎았다'} (${m > 1 ? '+' : ''}${Math.round((m - 1) * 100)}%)`; };
  function gmW(st, tid, w) { const g = GMX[fcOf(st, tid).gm.s]; if (!g) return w; const v = w.map((x, i) => Math.max(0.05, x + g.w[i])), s = v.reduce((a, b) => a + b, 0); return v.map(x => x / s); }
  // ================================================================
  // 공 하나하나 (31-6 연출 · 31-7 핫/콜드존 · 38-15): 결과는 엔진이 이미 정했다. 그 결과에 맞는 공(구종·구속·변화·코스)을
  //   같은 시드로 만들어 화면과 기록에만 쓴다 — 판정에는 넣지 않는다 (31-6 [확정]). 그래서 관전·스킵·다시 보기가 같은 공을 본다
  //   엔진은 내 선수가 나온 타석만 box.mp에 [타자, 투수, 결과, 투구 수, 이닝]으로 남긴다
  // ================================================================
  const PV = {   // 구종: 직구 대비 구속 비율 · 가로(+ = 투수 팔 쪽으로 휜다) · 세로(+ = 덜 떨어진다) [기본값 M9 — 비율은 31-6 제안 범위의 가운데]
    포심: [1, 0.2, 1], 투심: [0.97, 0.8, 0.2], 싱커: [0.955, 0.7, -0.5], 커터: [0.935, -0.45, 0.3],
    슬라이더: [0.875, -1, -0.4], 스위퍼: [0.85, -1.5, -0.2], 커브: [0.785, -0.5, -1.5], 체인지업: [0.855, 0.6, -0.9], 스플리터: [0.88, 0.15, -1.2],
  };
  const PV_AI = ['슬라이더', '커브', '체인지업', '스플리터', '커터', '투심', '스위퍼', '싱커'];   // AI 투수 두 번째 구종부터 (구종 데이터가 없어서 이름만 고른다, 38-15)
  const PV_CELLS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14];   // 31-7: 3×3(5 = 한가운데) + 바깥 넷(11 좌상 · 12 우상 · 13 좌하 · 14 우하), 포수 시점
  const PV_KO = { B: '볼', S: '스트라이크', W: '헛스윙', F: '파울', X: '타격' };
  const PV_HIT = { '1B': 1, '2B': 2, '3B': 3, HR: 4 }, PV_NOAB = { BB: 1, IBB: 1, SF: 1 };
  const pvPl = (st, id) => id === 'ME' ? st.me : (st.lg && M.lgPlayer(st.lg, id)) || null;
  const pvR = p => p.rT || p.r;   // 152차: 고교·대학 경기는 엔진 눈금(+hsShift)으로 돌지만 구속·변화량은 원래 능력치로 보여 준다 (사용자 지적: 고1 포심 164km)
  const pvVel = p => Math.round(S.velo(p && p.r ? pvR(p).vel : 45) || 140);   // 154차: 고교 전용 보정(153차)은 빼고 구속 곡선 자체를 낮췄다
  const pvHand = (p, pit) => { try { return (p && M.handOf(p, pit)) || 'R'; } catch (e) { return 'R'; } };
  // 투수의 구종: 나는 실전 구성(6-5), AI는 변화구 능력치만큼 1~3개를 id로 고른다
  function pvArs(st, p, id) {
    if (id === 'ME' && isP(st.me.pos)) { const L = pSet(st.me).map(x => x.name).filter(n => PV[n]); return L.length ? L : ['포심']; }
    const brk = p && p.r ? S.disp(p.r.brk || 50) : 50, R = rng(st, 'pvA|' + id), n = 1 + (brk >= 55 ? 1 : 0) + (brk >= 68 ? 1 : 0), L = ['포심'], pool = PV_AI.slice();
    for (let i = 0; i < n; i++) L.push(pool.splice(Math.floor(R() * Math.min(pool.length, 5)), 1)[0]);
    return L;
  }
  // 타자의 코스 성향 (9칸, 0.7~1.4): 판정이 아니라 '어느 칸 공을 쳐서 안타가 됐나'를 정할 때만 쓴다. 2년마다 조금 바뀐다 (슬럼프·폼 변경 뒤 존이 바뀌는 모습)
  function pvPref(st, id, b) {
    const y = st.lg ? st.lg.year : +String(st.date).slice(0, 4), R0 = rng(st, 'pvP|' + id), R1 = rng(st, 'pvP|' + id + '|' + Math.floor(y / 2)), out = [];
    const lefty = pvHand(b, false) === 'L', F = id === 'ME' && st.pf && st.pf.cur;
    for (let c = 0; c < 9; c++) {
      let w = 0.7 + 0.7 * (0.65 * R0() + 0.35 * R1()); const col = c % 3, row = Math.floor(c / 3), inside = lefty ? col === 2 : col === 0;   // 158차: 칸은 포수 시점(왼쪽 = 3루 쪽 = 우타자 자리). 우타자 몸쪽은 왼쪽 열, 좌타자는 오른쪽 열 (예전엔 거꾸로라 몸쪽을 고르면 그림에선 바깥으로 갔다)
      if (F === '오픈 스탠스' && inside) w *= 1.15; if (F === '클로즈드 스탠스' && !inside && col !== 1) w *= 1.15;   // 33-6 스타일이 코스 성향을 만든다 (31-6)
      if (F === '어퍼스윙' && row === 0) w *= 1.12; if (F === '레벨스윙' && row === 1) w *= 1.1;
      out.push(w);
    }
    return out;
  }
  const pvPick = (R, cells, w) => { let s = 0; for (const x of w) s += x; let r = R() * s; for (let i = 0; i < cells.length; i++) { r -= w[i]; if (r <= 0) return cells[i]; } return cells[cells.length - 1]; };
  function pvXY(R, c) {   // 칸 → 좌표 (포수 시점, 존 안쪽 −1.5~1.5)
    const j = () => (R() - 0.5) * 0.7;
    if (c <= 9) { const col = (c - 1) % 3, row = Math.floor((c - 1) / 3); return [col - 1 + j(), 1 - row + j()]; }
    const sx = c === 11 || c === 13 ? -1 : 1, sz = c <= 12 ? 1 : -1, top = R() < 0.5;
    return top ? [sx * (0.3 + R() * 1.4), sz * (1.75 + R() * 0.35)] : [sx * (1.75 + R() * 0.35), sz * (0.3 + R() * 1.4)];
  }
  // 타석 하나의 공들. row = box.mp 한 줄 [타자, 투수, 결과, 투구 수, 이닝]
  function pvPA(st, gid, i, row) {
    if (row[5]) return { b: row[0], p: row[1], a: row[2], inn: row[4], pit: row[5] };   // 공 단위 판정으로 실제 던진 공 (31-6)
    const [bid, pid, a, np0] = row, b = pvPl(st, bid), p = pvPl(st, pid), R = rng(st, 'pv|' + gid + '|' + i);
    const ars = pvArs(st, p, pid), fb = Math.min(170, pvVel(p) - 1 - Math.floor(R() * 4)), lh = pvHand(p, true) === 'L' ? -1 : 1;
    const mag = k => { const v = p && p.r ? S.disp(PV[k][1] === 0.2 || k === '포심' ? pvR(p).stf || 50 : pvR(p).brk || 50) : 50; return 0.7 + v / 100 * 0.6; };
    const side = (id => id === 'ME' && st.pf && st.pf.cur)(pid), sideK = side === '사이드암' || side === '언더핸드' ? [1.25, 0.8] : side === '오버핸드' ? [0.9, 1.15] : [1, 1];
    // 마지막 공 전까지의 볼카운트 흐름 (관전 하이라이트와 같은 방식)
    const K = a === 'K', BB = a === 'BB', n = a === 'IBB' ? 4 : Math.min(12, Math.max(np0 || 1, K ? 3 : BB ? 4 : 1)), seq = [];
    let bc = 0, sc = 0;
    for (let k = 0; k < n - 1; k++) {
      const left = n - 1 - k, needB = BB || a === 'IBB' ? 3 - bc : 0, needS = K ? 2 - sc : 0; let x;
      if (a === 'IBB') x = 'B'; else if (needB + needS >= left) x = needB > 0 ? 'B' : (R() < 0.55 ? 'S' : 'W');
      else if (bc < 3 && R() < 0.4) x = 'B'; else if (sc < 2) { const r = R(); x = r < 0.4 ? 'S' : r < 0.65 ? 'W' : 'F'; } else x = 'F';
      seq.push(x); if (x === 'B') bc++; else if (sc < 2) sc++;
    }
    seq.push(K ? (R() < 0.7 ? 'W' : 'S') : BB || a === 'IBB' ? 'B' : 'X');
    const pref = pvPref(st, bid, b), hot = bid === 'ME' ? pvHotSet(st) : null, last = seq.length - 1, out = [];
    let cb = 0, cs = 0;
    for (let k = 0; k < seq.length; k++) {
      const x = seq[k], ahead = cs > cb, behind = cb > cs + 1;
      let fbP = (behind ? 0.72 : ahead ? 0.42 : 0.56) * (x === 'W' ? 0.6 : 1); if (ars.length === 1) fbP = 1;
      const t = R() < fbP ? ars[0] : ars[1 + Math.floor(Math.pow(R(), 1.4) * (ars.length - 1))] || ars[0];
      let c;
      if (a === 'IBB') c = R() < 0.5 ? 12 : 14;
      else if (x === 'B') c = PV_CELLS[9 + Math.floor(R() * 4)];
      else if (x === 'X' && k === last) {   // 타격: 결과에 맞는 칸 — 안타는 타자가 강한 칸, 아웃은 약한 칸 쪽 (땅볼은 낮게, 뜬공은 높게)
        const hit = !!PV_HIT[a], w = PV_CELLS.slice(0, 9).map((cc, ix) => { const row = Math.floor(ix / 3); let v = hit ? pref[ix] : 2.1 - pref[ix];
          if (a === 'GO' || a === 'DP' || a === 'FC') v *= row === 2 ? 1.8 : row === 0 ? 0.6 : 1; if (a === 'FO' || a === 'SF') v *= row === 0 ? 1.8 : row === 2 ? 0.6 : 1; if (a === 'HR') v *= ix === 4 ? 1.6 : row === 2 ? 0.7 : 1; return v; });
        c = R() < (hit ? 0.06 : 0.12) ? PV_CELLS[9 + Math.floor(R() * 4)] : pvPick(R, PV_CELLS.slice(0, 9), w);   // 존 밖 공을 쳐서 나온 결과도 조금
      } else {
        const inner = x === 'W' && R() < 0.5 ? null : PV_CELLS.slice(0, 9);
        if (!inner) c = R() < 0.65 ? (R() < 0.5 ? 13 : 14) : (R() < 0.5 ? 11 : 12);   // 헛스윙 절반은 유인구
        else c = pvPick(R, inner, inner.map(cc => (cc === 5 ? 0.6 : cc % 2 ? 1.3 : 1) * (hot && hot.has(cc) ? 0.75 : 1)));   // AI 배합: 기록상 내 핫존은 피한다 (31-7)
      }
      const [px, pz] = pvXY(R, c), P = PV[t], m = mag(t), v = Math.round(fb * P[0] * (1 + (R() - 0.5) * 0.02));
      out.push({ k: x, t, v, c, x: +px.toFixed(2), z: +pz.toFixed(2), mx: +(P[1] * m * lh * sideK[0]).toFixed(2), mz: +((P[2] - 1) * m * sideK[1]).toFixed(2) });
      if (x === 'B') cb++; else if (x !== 'X' && cs < 2) cs++;
    }
    return { b: bid, p: pid, a, inn: row[4], pit: out };
  }
  // 기록 (31-7): 타석이 끝난 공이 들어온 칸으로 센다. 칸마다 [타석, 타수, 안타, 루타, 스윙, 헛스윙]. 월별로 나눠서 '최근 1년'을 낸다
  const ZN = { minPA: 10, keepId: 12 };   // 표본 부족 기준 10타석 [확정] · 같은 경기를 두 번 세지 않게 최근 경기 id를 남긴다
  function pvGame(st, box, gid) {
    if (!box || !box.mp || !box.mp.length) return;
    const Z = st.zn || (st.zn = { m: {}, ids: [] }); gid = gid || box.id;
    if (Z.ids.indexOf(gid) >= 0) return; Z.ids.push(gid); if (Z.ids.length > ZN.keepId) Z.ids.shift();
    const ym = String(st.date).slice(0, 7), M0 = Z.m[ym] || (Z.m[ym] = { b: {}, p: {} });
    box.mp.forEach((row, i) => {
      const r = pvPA(st, gid, i, row), role = row[0] === 'ME' ? 'b' : row[1] === 'ME' ? 'p' : null; if (!role) return;
      const T0 = M0[role], end = r.pit[r.pit.length - 1], z = T0[end.c] || (T0[end.c] = [0, 0, 0, 0, 0, 0]);
      z[0]++; if (!PV_NOAB[r.a]) z[1]++; if (PV_HIT[r.a]) { z[2]++; z[3] += PV_HIT[r.a]; }
      for (const q of r.pit) if (q.k === 'W' || q.k === 'F' || q.k === 'X') { const s = T0[q.c] || (T0[q.c] = [0, 0, 0, 0, 0, 0]); s[4]++; if (q.k === 'W') s[5]++; }
    });
  }
  // 기간별 합계: 'y1' 최근 12개월 · 'season' 올해 · 'all' 통산
  function pvSum(st, role, per) {
    const Z = st.zn, out = {}; if (!Z) return out;
    const y = String(st.date).slice(0, 4), cut = (() => { const d = new Date(st.date); d.setMonth(d.getMonth() - 11); return d.toISOString().slice(0, 7); })();
    for (const ym in Z.m) {
      if (per === 'season' && ym.slice(0, 4) !== y) continue; if (per === 'y1' && ym < cut) continue;
      const T0 = Z.m[ym][role]; for (const c in T0) { const o = out[c] || (out[c] = [0, 0, 0, 0, 0, 0]); T0[c].forEach((v, i) => { o[i] += v; }); }
    }
    return out;
  }
  // AI가 피하는 내 핫존: 그해 처음 쓸 때 지난 12개월 기록으로 정해 두고 한 해 동안 쓴다 (다시 보기에서도 같은 공이 나오게)
  function pvHotSet(st) {
    const y = st.lg ? st.lg.year : +String(st.date).slice(0, 4), Z = st.zn || (st.zn = { m: {}, ids: [] });
    if (!Z.hot || Z.hot.y !== y) { const S0 = pvSum(st, 'b', 'y1'), avg = pvLgAvg(st), L = []; for (const c in S0) { const z = S0[c]; if (+c <= 9 && z[0] >= ZN.minPA && z[1] && z[2] / z[1] > avg + 0.03) L.push(+c); } Z.hot = { y, c: L }; }
    return new Set(Z.hot.c);
  }
  // 색 기준: 같은 기간 리그 평균 타율 (31-7). 리그 기록이 없으면(고교) .260 [기본값 M9]
  function pvLgAvg(st) {
    const S0 = st.lg && st.lg.cur && st.lg.cur.stats; let ab = 0, h = 0;
    if (S0) for (const id in S0) { const b = S0[id].b; if (b) { ab += b.AB || 0; h += b.H || 0; } }
    return ab > 2000 ? h / ab : 0.26;
  }
  // ---------- 경기 그림 (31-6 연출 · 8-8 하이라이트): 감독모드 픽셀 경기장을 같이 쓴다 ----------
  //   내 타석·내 등판은 투수 뒤 중계 시점에서 공 하나하나(구종·구속·변화·코스·핫/콜드존), 공을 치면 경기장으로 넘어가 수비·주루.
  //   다른 타석은 경기장에서 짧게. 결과는 이미 정해져 있고 그림은 결과를 보여 줄 뿐이다 (스킵해도 같은 기록)
  const LV_A = { PP: 1875, PM: 1150, BC: 900, FLD: 1900, OTH: 750, FR: 4600, BCUT: 750, QK: 1100 };   // BCUT: 중계 시점에서 맞는 순간까지 (그 뒤는 공을 따라가는 실제 플레이)   // 공 하나 1.25초(던지는 동작 0.95초) · 타격 뒤 중계 0.9초 · 경기장 1.9초 · 다른 타석 0.75초 · 경기장 시점 타격 장면 4.6초(실제 속도) [기본값 M9]
  // 내 타석·등판 공 시점: 'bc' 타자 뒤 중계(기본) · 'field' 경기장 전체. 어느 쪽이든 친 뒤에는 공을 따라가는 실제 플레이(수비·송구·세이프/아웃). 기기 설정이라 저장 파일에 넣지 않는다
  const lvCam = () => { try { return localStorage.getItem('gg_life_cam') || 'bc'; } catch (e) { return 'bc'; } };
  // 160차 (사용자 요청): 하이라이트만 — 내 차례(타석·등판·도루 기회)만 그림으로 하고, 그 사이는 그림 없이 바로 넘긴다 (점수·이닝만 바뀐다). 기본 켜짐
  const lvGid = L => L.g.id || (L.P && L.P.id) || '';
  function lvCols(st, L) { const v = L.g.v; return v.sides.map((s, i) => { const t = st.lg && st.lg.teams && st.lg.teams.find(x => x.id === s.tid); return (t && t.color) || (i === v.mine ? '#1d4ed8' : '#b91c1c'); }); }
  function lvPl(st, L, id) {
    if (st.lg && L.kind === 'pro') { const p = M.lgPlayer(st.lg, id); if (p) return p; }
    const v = L.g.v; for (const t of [0, 1]) { for (const x of v.order[t] || []) if (x.p && x.p.id === id) return x.p; const c = v.cur && v.cur[t]; if (c && c.p && c.p.id === id) return c.p; }
    return id === 'ME' ? st.me : null;
  }
  function lvAnim(st, L, pe) {
    const v = L.g.v; pe.pa.dir = (v.log.length * 7 + pe.inn * 3) % 12; const bp = lvPl(st, L, pe.pa.b); pe.lefty = !!(bp && pvHand(bp, false) === 'L');
    if (pe.pa.b !== 'ME' && pe.pa.p !== 'ME') { L.anim = L.fast ? null : { ev: pe, start: performance.now(), dur: LV_A.OTH }; return; }
    const i = v.log.filter(e => e.pa && (e.pa.b === 'ME' || e.pa.p === 'ME')).indexOf(pe), r = pvPA(st, lvGid(L), i, [pe.pa.b, pe.pa.p, pe.pa.a, pe.pa.np, pe.inn, pe.pa.pit]);
    const n = r.pit.length, hit = r.pit[n - 1].k === 'X', preT = (n - 1) * LV_A.PP, role = pe.pa.b === 'ME' ? 'b' : 'p';
    const cam = lvCam(), G = window.ModesUI && window.ModesUI.gfx;
    const spd = id => { const p = lvPl(st, L, id), v = (p && p.r && p.r.spd) || 50; return Math.max(0.85, Math.min(1.15, 1 + (v - 50) / 250)); };   // 발 빠르기 (엔진과 같은 r.spd)
    const play = hit && G && G.buildPlay ? G.buildPlay(pe.pa, { seed: lvGid(L) + '|' + i, spd }) : null, cut = cam === 'field' ? LV_A.PM * 0.42 : LV_A.BCUT;
    L.anim = { ev: pe, r, start: performance.now(), preT, dur: preT + (hit ? (play ? cut + play.dur * 1000 : cam === 'field' ? LV_A.FR : LV_A.BC + LV_A.FLD) : LV_A.PP + 900), hit, role, cam, play, cut, zh: role === "p" ? znHeatB(st, L, pe.pa.b) : znHeat(st, role), zlab: role === "p" ? "타자 핫/콜드존" : "", shown: "" };
  }
  // 공마다 고르기: 타석 중간에 방금 던진 공 하나만 보여 준다 (결과는 아직 없다)
  function lvAnimPP(st, L) {
    const v = L.g.v, H = v.pendPA, P = H.pit || [], n = P.length; if (!n || (L.pp.shown || 0) >= n) return;
    const pst = v.cur[1 - v.half], pid = pst && pst.p ? pst.p.id : '', bid = H.bid || 'ME', role = bid === 'ME' ? 'b' : 'p', bp = lvPl(st, L, bid), now = performance.now(), pre = (n - 1) * LV_A.PP;
    const ev = { pp: 1, t: v.half, inn: v.inn, half: v.half, sc: v.score.slice(), lefty: !!(bp && pvHand(bp, false) === 'L'), pa: { b: bid, p: pid, a: '', pit: P, before: v.base.slice(), after: v.base.slice().concat([bid]), sc: [], outs: v.outs, dir: 0 } };
    L.anim = { ev, r: { b: bid, p: pid, a: '', inn: v.inn, pit: P }, start: now - pre, preT: pre, dur: pre + LV_A.PP + 250, hit: false, role, cam: lvCam(), play: null, cut: 0, zh: role === "p" ? znHeatB(st, L, bid) : znHeat(st, role), zlab: role === "p" ? "타자 핫/콜드존" : "", shown: "" };
    L.lastA = L.anim; L.pp.shown = n;
  }
  // 내 도루 장면 (사용자 요청): 내가 뛰고 → 포수 송구 → 베이스 심판 세이프/아웃. 결과는 엔진 그대로
  function lvAnimSteal(st, L, e) {
    const G = window.ModesUI && window.ModesUI.gfx; if (!G || !G.buildStealPlay) return;
    const p = lvPl(st, L, e.run || 'ME'), spd = Math.max(0.85, Math.min(1.15, 1 + (((p && p.r && p.r.spd) || 50) - 50) / 250));
    const play = G.buildStealPlay({ id: e.run || 'ME', po: e.kind === 'po', from: e.from, ok: e.kind === 'sb', seed: lvGid(L) + '|sb' + L.g.v.log.indexOf(e), spd, others: e.b0 });
    if (e.t == null) e.t = e.half; L.anim = { ev: e, steal: 1, play, start: performance.now(), dur: play.dur * 1000 };
  }
  const ppLook = (st, L) => { if (L.ppL != null) return L.ppL; const S0 = L.pp.seq, x = S0[S0.length - 1]; return x.lk != null ? x.lk : L.lookNow != null ? L.lookNow : planOf(st, L.date).look || ''; };
  const ppPad = L => { const S0 = L.pp.seq, H = L.g.v.pendPA; if (L.pp.until && H) while (S0.length < H.n) S0.push(L.pp.me === "p" ? { auto: 1 } : Object.assign({}, S0[S0.length - 1])); };   // 168차: 투수는 멈추기 전 공들이 맡기고 던진 공   // 167차: 2S·3B에서 멈춘 공 자리까지 앞 공 선택을 채운다 (공 번호 = seq 자리)
  function ppPick(L, t, auto) {
    const st = load(), S0 = L.pp.seq, last = S0[S0.length - 1]; ppPad(L); if (L.pp.until && !auto && !(L.pp.me === "p" ? L.ppOffP : L.ppOff)) L.pp.wait = true;   // 2S·3B에서 고른 뒤: 공마다 고르기가 켜져 있으면 그 뒤로 공마다
    if (L.pp.me === 'p') S0.push(auto ? { auto: 1 } : t); else S0.push({ t: t == null ? last.t : t, lk: ppLook(st, L) }); if (!L.rp) lvRec(L, { k: "p", e: S0[S0.length - 1], auto: auto || undefined, ppOff: L.pp.me !== "p" ? !!L.ppOff : undefined, ppOffP: L.pp.me === "p" ? !!L.ppOffP : undefined, hold: L.g.v.hold || "", rnd: L.rndNew || undefined }); L.rndNew = null; L.ppL = null; L.ppP = null; if (auto) L.pp.wait = false;
    L.bcHold = L.pp.me === "p" ? "p" : "b"; L.hlWait = true;
    L.ppGo = L.g.v.pendPA; liveGo();   // 157차: 이 공은 답했다 — 엔진이 다음 공을 계산할 때까지 다른 질문을 찾지 않는다 (예전에는 pendPA를 지워서, 이미 다음 타자로 넘어간 타순으로 다음 타자 질문이 끼어들었다)
  }
  // 투수 공마다 고르기: 포수 사인 (카운트·앞 공·타자 약점·포수 수비로 맞을 확률) [기본값 M9]
  function ppSig(st, L, H, bp) {
    const ars = pSet(st.me).map(p => p.name).filter(n => PV[n]); if (!ars.length) return null;
    const P = H.pit || [], last = P.slice(-2).map(x => PITCH[x.t]), bc = H.bc, sc = H.sc, B = bp ? pjBat(st, bp) : { tb: 0 }, sm = bp ? pjSmart(st, bp, ars) : {};
    const cp = L.ask && L.ask.cid ? null : null, cid = (L.g.v.order[1 - L.g.v.half] || []).find(x => x.slot === 'C'), cpl = cid && cid.p, acc = cpl && cpl.r ? Math.max(0.35, Math.min(0.95, 0.5 + (S.disp(cpl.r.def || 50) - 60) / 60)) : 0.6;
    const R = rng(st, 'pps|' + lvGid(L) + '|' + (L.g.v.log.length) + '|' + P.length);
    let cls = bc >= 3 || bc > sc + 1 ? 'F' : sc === 2 && bc < 3 ? (B.tb < 0 ? 'F' : 'B') : last.length === 2 && last[0] === last[1] ? (last[0] === 'F' ? 'B' : 'F') : B.tb > 0 ? 'B' : 'F';
    let crs = sm.crs || (cls === 'B' ? 'low' : 'out'), zs = bc >= 3 || bc > sc + 1 ? 'S' : sc === 2 && bc < 2 ? 'B' : '', why = bc >= 3 || bc > sc + 1 ? '볼이 많다, 존 안으로' : sc === 2 && bc < 2 ? '유리할 때 유인구' : last.length === 2 && last[0] === last[1] ? '같은 공 두 번 — 바꾸자' : sm.crs ? CRS_KO[sm.crs] + '에 약하다' : '평범하게';
    if (R() >= acc) { cls = R() < 0.5 ? 'F' : 'B'; crs = ['in', 'out', 'high', 'low'][Math.floor(R() * 4)]; zs = ''; why = '감으로'; }
    const Fs = ars.filter(n => PITCH[n] === 'F'), Bs = ars.filter(n => PITCH[n] !== 'F'), L0 = cls === 'F' ? Fs : Bs, pit = (L0.length ? L0 : ars)[Math.floor(R() * (L0.length || ars.length))];
    return { pit, crs, zs, why, cname: cpl ? cpl.name : '' };
  }
  // 주자 묶기 줄: 1·2루에 주자가 있을 때만 (견제 자주 = 도루 시도·성공 ↓, 견제사 가끔, 볼넷 조금 ↑ · 퀵모션 = 도루 성공 ↓, 삼진 조금 ↓)
  const holdRow = (L, v) => !(v.base[0] || v.base[1]) ? '' : `<div class="l-look small"><span class="muted">주자</span> ${[['', '신경 안 씀'], ['pk', '견제 자주'], ['qm', '퀵모션']].map(([k, t]) => `<button class="btn small ${(v.hold || '') === k ? 'go' : 'ghost'}" data-act="l-hold" data-v="${k}">${t}</button>`).join('')}</div>`;
  // 157차 (사용자 요청): 공 카드에도 첫 카드와 같은 공마다 고르기 스위치. 끄면 이 타자(타석)는 남은 공을 지금 흐름대로 끝까지 던지고(치고), 다음 타자부터도 꺼진 채
  // 159차 (사용자 요청): 공마다 고르기 아래 잘 보이는 넘기기 버튼 두 개
  const skipRow = act => `<div class="row l-skiprow"><button class="btn l-navy" data-act="${act}">⏭ 이번 타자 넘기기</button><button class="btn l-navy" data-act="l-inn">⏭ 이번 이닝 넘기기</button></div>`;
  const skipRowB = act => `<div class="row l-skiprow"><button class="btn l-navy" data-act="${act}">⏭ 이번 타석 넘기기</button></div>`;   // 163차 (사용자 요청): 타자도 투수처럼 큰 넘기기 버튼
  const ppSw = (L, P) => { const off = P ? L.ppOffP : L.ppOff; return `<button class="l-ppsw ${off ? "off" : "on"}" data-act="${P ? "l-ppoffp" : "l-ppoff"}" aria-pressed="${off ? "false" : "true"}"><span class="l-ppsw-t"><b>⚾ 공마다 고르기</b><span class="tiny">${off ? "꺼짐 — 이 타자는 지금 배합대로 끝까지" : P ? "켜짐 — 공 하나 던질 때마다 구종·코스를 고른다" : "켜짐 — 공 하나 던질 때마다 다시 고른다"}</span></span><span class="l-ppsw-k"><i>${off ? "OFF" : "ON"}</i></span></button>`; };
  function ppCardP(st, L, v, bp) {
    const H = v.pendPA || { n: 0, bc: 0, sc: 0, pit: [] }, S0 = L.pp.seq, ars = pSet(st.me).map(p => p.name).filter(n => PV[n]), sg = ppSig(st, L, H, bp);
    const cur = L.ppP || (sg ? { pit: sg.pit, crs: sg.crs, zs: sg.zs } : { pit: '', crs: '', zs: '' }); L.ppP = cur;
    const btn = (act, val, on, t) => `<button class="btn small ${on ? 'go' : 'ghost'}" data-act="${act}" data-v="${val}">${t}</button>`;
    const P = H.pit || [], lastT = P.length ? P[P.length - 1] : null, KO = { in: '몸쪽', out: '바깥쪽', high: '높게', low: '낮게' };
    return `<div class="l-ask"><div class="small">내 등판 · 타자 <b>${esc(bp ? bp.name : '')}</b> · <b>${H.n + 1}구째</b> · 카운트 <b class="num">${H.bc}-${H.sc}</b>${lastT ? ` <span class="tiny muted">(앞 공: ${esc(lastT.t)} ${lastT.v || ''}km)</span>` : ''}</div><div class="l-q-big">다음 공은?</div>
      ${sg ? `<div class="tiny">포수${sg.cname ? ' ' + esc(sg.cname) : ''} 사인: <b>${esc(sg.pit)} · ${KO[sg.crs] || '코스 자유'}${sg.zs === 'S' ? ' · 존 안으로' : sg.zs === 'B' ? ' · 유인구' : ''}</b> <span class="muted">— ${esc(sg.why)}</span></div>` : ''}
      <div class="l-look small"><span class="muted">구종</span> ${[['', '자동']].concat(ars.map(n => [n, n])).map(([k, t]) => btn('l-ppp', k, cur.pit === k, t)).join('')}</div>
      <div class="l-look small"><span class="muted">코스</span> ${[['', '자유'], ['in', '몸쪽'], ['out', '바깥쪽'], ['high', '높게'], ['low', '낮게']].map(([k, t]) => btn('l-ppc', k, cur.crs === k, t)).join('')}</div>
      ${holdRow(L, v)}
      <div class="l-acts"><button class="btn go" data-act="l-ppthrow" data-v="S">존 안으로 던지기</button><button class="btn l-navy" data-act="l-ppthrow" data-v="B">유인구 던지기</button><button class="btn" data-act="l-ppthrow" data-v="">맡기고 던지기</button></div>
      ${L.pp.until && (L.pp.until === "S2" ? H.sc >= 2 : H.bc >= 3) ? `<div class="small"><b>${L.pp.until === "S2" ? "2스트라이크" : "3볼"}</b> — 여기서부터 직접 고른다${L.ppOffP ? " (이 공만 고르고 다시 맡긴다)" : ""}</div>` : ""}<div class="tiny muted">같은 계열(직구·변화구)을 연달아 던지면 타자가 노린다. 제구가 낮으면 노린 칸에서 빗나간다</div>
      ${ppSw(L, true)}${skipRow("l-ppauto")}</div>`;
  }
  const lvCnt = (P, n) => { let b = 0, s = 0; for (let j = 0; j < n; j++) { const k = P[j].k; if (k === 'B') b++; else if (k !== 'X' && s < 2) s++; } return { b: Math.min(3, b), s }; };
  // 실제 플레이 한 장면: 점수·아웃은 플레이 안에서 일어난 만큼만 (홈인·아웃 순간에 바뀐다)
  // 157차: 중계 화면 작은 전광판. ev가 있으면 그 타석 전 상황 (점수·아웃은 타석 결과 전으로)
  function lvSb(v, names, ev) {
    if (!ev || !ev.pa) return { names, score: v.score.slice(), inn: `${v.inn}회${v.half ? "말" : "초"}`, outs: Math.min(3, v.outs), bases: v.base.map(Boolean) };
    const pa = ev.pa, sc = (ev.sc || v.score).slice(); sc[ev.t] = Math.max(0, sc[ev.t] - (pa.sc || []).length);
    const made = Math.max(0, pa.before.filter(Boolean).length + 1 - (pa.after || []).filter(Boolean).length - (pa.sc || []).length);
    return { names, score: sc, inn: `${ev.inn}회${ev.half ? "말" : "초"}`, outs: Math.max(0, Math.min(3, pa.outs) - (ev.pp ? 0 : made)), bases: pa.before.map(Boolean) };
  }
  function lvPlay(c, G, A, base, ev, sc0, o0, sec, cnt, bname) {
    const P = A.play, sc = sc0.slice(); sc[ev.t] += P.runs.filter(r => r.sc != null && r.sc <= sec).length;
    const outs = Math.min(3, o0 + P.runs.filter(r => r.out != null && r.out <= sec).length);
    G.drawPlay(c, Object.assign({}, base, { play: P, sec, score: sec >= P.dur - 0.05 ? ev.sc : sc, outs, cnt, batterName: bname }));
  }
  function lvLoop() {
    const L = UI.live, cv = document.getElementById('l-pcv'), G = window.ModesUI && window.ModesUI.gfx;
    if (!L || !cv || !G || UI.page !== 'game') { if (L) L.raf = null; return; }
    if (G.gfxLost()) G.gfxReset();
    const st = load(), c = cv.getContext('2d'), v = L.g.v, A = L.anim, el = A ? performance.now() - A.start : 0;
    if (A && el >= A.dur) L.anim = null;
    const cols = L.cols || (L.cols = lvCols(st, L)), ev = L.anim ? A.ev : null, offT = ev ? ev.t : v.half, defT = 1 - offT;
    const field = Object.assign(Object.fromEntries((v.order[defT] || []).map(x => [x.slot, x.p])), { P: v.cur[defT] && v.cur[defT].p });
    const names = [0, 1].map(t => L.tn(v.sides[t].tid)), pl = id => lvPl(st, L, id);
    let key = '';
    if (ev && A.qk) {   // 163차: 넘기기 — 타석마다 타자 머리 위에 결과
      const bp = pl(ev.pa.b), a = ev.pa.a, pal = { lefty: !!(bp && pvHand(bp, false) === 'L'), pitPal: G.playerPal(field.P, cols[defT], defT === 1), catPal: G.playerPal(field.C, cols[defT], defT === 1), batPal: G.playerPal(bp, cols[offT], offT === 1), umpPal: G.playerPal(null, '#26272b', true), sb: lvSb(v, names, ev) };
      G.drawBroadcast(c, Object.assign({ t: 0, cnt: null, tag: String(G.CAPTION[a] || a).replace('!', ''), tagCol: a === 'HR' ? '#fde68a' : ['1B', '2B', '3B'].indexOf(a) >= 0 ? '#bbf7d0' : a === 'K' ? '#fca5a5' : '#ffffff', tagSub: `${bp ? bp.name : ''}${ev.pa.sc.length ? ` · ${ev.pa.sc.length}점` : ''}` }, pal));
      key = 'q';
    } else if (ev && A.steal) {   // 내 도루 장면
      const sec = el / 1000, cs = A.play.a === 'CS';
      G.drawPlay(c, { play: A.play, sec, defColor: cols[defT], offColor: cols[offT], defHome: defT === 1, bases: v.base.map(Boolean), lefty: false, names, field, pl, innTxt: `${ev.inn}회${ev.half ? '말' : '초'}`, score: ev.sc, outs: cs && sec < A.play.tCap ? Math.max(0, v.outs - 1) : Math.min(3, v.outs), cnt: null, batterName: '' });
      key = 'f';
    } else if (ev && A.r && A.cam === 'field') {   // 내 타석·내 등판 (경기장 시점): 공 하나하나도 경기장 안에서 + 구석 투구 추적 창, 친 뒤에는 실제 속도로 수비·송구·주루
      const P = A.r.pit, n = P.length, pa = ev.pa, inPre = el < A.preT || !A.hit, i = Math.min(n - 1, Math.floor(el / LV_A.PP)), tp = Math.min(1, (el - i * LV_A.PP) / LV_A.PM), last = i === n - 1;
      const made = pa.before.concat([pa.b]).filter(id => id && pa.after.indexOf(id) < 0 && pa.sc.indexOf(id) < 0).length, sc0 = ev.sc.slice(); sc0[ev.t] -= pa.sc.length;   // 타석 전 점수·아웃 (결과를 미리 보이지 않게)
      const o0 = Math.max(0, Math.min(3, pa.outs) - made), base = { defColor: cols[defT], offColor: cols[offT], defHome: defT === 1, bases: v.base.map(Boolean), lefty: ev.lefty, names, field, pl, innTxt: `${ev.inn}회${ev.half ? '말' : '초'}` };
      if (inPre) {
        const q = P[i];
        G.drawPitch(c, Object.assign(base, { ev: null, zh: A.zh, zlab: A.zlab, pk: q.k === 'X' ? 'F' : q.k, pv: q, t: tp, cnt: lvCnt(P, tp > 0.55 ? i + 1 : i), dots: P.slice(0, i).map(x => [x.x, x.z, x.k]), score: sc0, outs: o0, basePl: pa.before.map(id => id ? pl(id) : null), batterId: pa.b, batterName: (pl(pa.b) || {}).name || '', capFinal: last && !A.hit ? G.CAPTION[pa.a] || '' : '' }));
        key = 'p' + i + '|' + (tp > 0.55 ? 1 : 0);
      } else if (A.play) {   // 친 공: 맞기 직전까지 공 → 그 뒤 실제 플레이
        const e = el - A.preT;
        if (e < A.cut) G.drawPitch(c, Object.assign(base, { ev: null, pk: 'X', pv: P[n - 1], t: Math.min(0.42, e / LV_A.PM), cnt: lvCnt(P, n - 1), dots: P.slice(0, n - 1).map(x => [x.x, x.z, x.k]), score: sc0, outs: o0, basePl: pa.before.map(id => id ? pl(id) : null), batterId: pa.b, batterName: (pl(pa.b) || {}).name || '' }));
        else lvPlay(c, G, A, base, ev, sc0, o0, (e - A.cut) / 1000, lvCnt(P, n - 1), (pl(pa.b) || {}).name || '');
        key = 'f';
      } else {
        const tf = Math.min(1, (el - A.preT) / (A.dur - A.preT));
        G.drawPitch(c, Object.assign(base, { ev, t: tf, pv: P[n - 1], cnt: lvCnt(P, n - 1), dots: P.slice(0, n - 1).map(x => [x.x, x.z, x.k]), score: tf > 0.8 ? ev.sc : sc0, outs: tf > 0.8 ? Math.min(3, pa.outs) : o0, basePl: v.base, batterId: null, batterName: '' }));
        key = 'f';
      }
    } else if (ev && A.r && A.play && el >= A.preT + A.cut) {   // 내 타석·내 등판: 친 뒤에는 공을 따라가는 실제 플레이
      const pa = ev.pa, made = pa.before.concat([pa.b]).filter(id => id && pa.after.indexOf(id) < 0 && pa.sc.indexOf(id) < 0).length, sc0 = ev.sc.slice(); sc0[ev.t] -= pa.sc.length;
      const base = { defColor: cols[defT], offColor: cols[offT], defHome: defT === 1, lefty: ev.lefty, names, field, pl, innTxt: `${ev.inn}회${ev.half ? '말' : '초'}` };
      lvPlay(c, G, A, base, ev, sc0, Math.max(0, Math.min(3, pa.outs) - made), (el - A.preT - A.cut) / 1000, lvCnt(A.r.pit, A.r.pit.length - 1), (pl(pa.b) || {}).name || '');
      key = 'f';
    } else if (ev && A.r && (el < A.preT || !A.hit || el < A.preT + (A.play ? A.cut : LV_A.BC))) {   // 내 타석·내 등판: 중계 시점 공 하나하나
      const P = A.r.pit, n = P.length, i = Math.min(n - 1, Math.floor(el / LV_A.PP)), q = P[i], tp = Math.min(1, (el - i * LV_A.PP) / LV_A.PM), last = i === n - 1;
      const pal = { lefty: ev.lefty, pitPal: G.playerPal(field.P, cols[defT], defT === 1), catPal: G.playerPal(field.C, cols[defT], defT === 1), batPal: G.playerPal(pl(ev.pa.b), cols[offT], offT === 1), umpPal: G.playerPal(null, '#26272b', true), sb: lvSb(v, names, ev)  };
      const dots = P.slice(0, tp > 0.55 ? i + 1 : i).map(x => [x.x, x.z, x.k]);
      if (last && A.hit) G.drawBroadcast(c, Object.assign({ ev, t: Math.min(0.6, (el - A.preT) / LV_A.BC * 0.6), pv: q, cnt: lvCnt(P, n - 1), zh: A.zh, zlab: A.zlab, dots: P.slice(0, n - 1).map(x => [x.x, x.z, x.k]) }, pal));   // 친 공도 존·실투 표시
      else G.drawBroadcast(c, Object.assign({ pk: q.k === 'X' ? 'F' : q.k, pv: q, t: tp, cnt: lvCnt(P, tp > 0.55 ? i + 1 : i), zh: A.zh, zlab: A.zlab, dots: P.slice(0, i).map(x => [x.x, x.z, x.k]),
        res: last && !A.hit ? G.CAPTION[ev.pa.a] || ev.pa.a : null, resSub: last && !A.hit && ev.pa.sc.length ? `밀어내기 ${ev.pa.sc.length}점` : '' }, pal));   // 삼진·볼넷은 마지막 공 뒤에 결과를 크게
      key = i + '|' + (tp > 0.55 ? 1 : 0);
    } else if (!A && !L.end && ((L.ask && ["bat", "pitch", "pit"].indexOf(L.ask.kind) >= 0) || (!L.ask && L.bcHold))) {   // 158차: 고른 뒤 첫 공까지도 이 화면 그대로 (전체 그라운드로 갔다 오지 않게)   // 내 차례 고르는 동안: 경기장 전체 대신 내 플레이 화면(투수·타자·포수·주심)을 준비해 둔다 (사용자 요청)
      const AK = L.ask ? L.ask.kind : L.bcHold === "p" ? (v.pendPA ? "pitch" : "pit") : "bat", H = v.pendPA, Pp = H && H.pit ? H.pit : [], pR = AK === "pit" || (AK === "pitch" && (L.ask ? L.pp && L.pp.me === "p" : true)), bx = AK === "pit" ? v.batter() : null, bid = bx ? bx.p.id : H && H.bid ? H.bid : 'ME', bp = lvPl(st, L, bid);
      const pal = { lefty: !!(bp && pvHand(bp, false) === 'L'), pitPal: G.playerPal(field.P, cols[defT], defT === 1), catPal: G.playerPal(field.C, cols[defT], defT === 1), batPal: G.playerPal(bp, cols[offT], offT === 1), umpPal: G.playerPal(null, '#26272b', true), sb: lvSb(v, names, null)  };
      G.drawBroadcast(c, Object.assign({ t: 0, cnt: lvCnt(Pp, Pp.length), zh: pR ? znHeatB(st, L, bid) : znHeat(st, "b"), zlab: pR ? "타자 핫/콜드존" : "", dots: Pp.map(x => [x.x, x.z, x.k]) }, pal));
      key = 'w' + Pp.length;
    } else {   // 경기장 (다른 타석, 내 타석 타격 뒤, 대기 중)
      const t = ev ? (A.r ? 0.3 + 0.7 * Math.min(1, (el - A.preT - LV_A.BC) / LV_A.FLD) : Math.min(1, el / A.dur)) : null, bx = v.batter(), bp = bx && bx.p;
      G.drawPitch(c, { defColor: cols[defT], offColor: cols[offT], defHome: defT === 1, ev, t, bases: v.base.map(Boolean), lefty: ev ? ev.lefty : !!(bp && pvHand(bp, false) === 'L'), names, score: ev ? ev.sc : v.score,
        outs: Math.min(3, ev ? ev.pa.outs : v.outs), field, pl, basePl: v.base, batterId: bp ? bp.id : null, innTxt: `${(ev || v).inn}회${(ev ? ev.half : v.half) ? '말' : '초'}`, batterName: ev ? '' : bp ? bp.name : '' });
      key = A && A.r ? 'f' : '';
    }
    if (A && A.r && A.shown !== key) { A.shown = key; const box = document.getElementById('l-pinfo'); if (box) box.innerHTML = lvInfo(st, L); }
    if (!L.anim && L.infoA) { L.infoA = false; rerender(); }   // 장면이 끝나면 숨겨 둔 결과를 보여 준다
    if (L.anim && L.anim.r) L.infoA = true;
    L.raf = requestAnimationFrame(lvLoop);
  }
  // 고르는 카드 안 존 미니맵 (37-8 · 31-7): 타석이면 내 존, 등판이면 내 피안타 존 · 고른 코스는 테두리로
  const ZN_CRS = { high: [1, 2, 3], low: [7, 8, 9], in: [1, 4, 7], out: [3, 6, 9] };   // 몸쪽·바깥쪽은 포수 시점 우타자 기준 (좌타자면 좌우를 바꾼다)
  function askZn(st, L) {
    const A = L.ask; if (!st.zn || !A || (A.kind !== 'bat' && A.kind !== 'pit')) return '';
    const role = A.kind === 'pit' ? 'p' : 'b'; let svg = znSvg(st, role, 'y1', 'avg', []), cap = '';
    if (role === 'p' && L.pcrs && ZN_CRS[L.pcrs]) {
      const bp = A.oppId && st.lg.players[A.oppId], lefty = bp && bp.bats === 'L';
      let cells = ZN_CRS[L.pcrs]; if (lefty && (L.pcrs === 'in' || L.pcrs === 'out')) cells = ZN_CRS[L.pcrs === 'in' ? 'out' : 'in'];
      svg = svg.replace('</svg>', cells.map(c => `<rect x="${36 + ((c - 1) % 3) * 20}" y="${36 + Math.floor((c - 1) / 3) * 20}" width="20" height="20" class="aim"/>`).join('') + '</svg>');
      cap = '<br>▢ 고른 코스';
    }
    return `<div class="l-askzn"><div class="l-pz">${svg}</div><div class="tiny muted"><b>${role === "b" ? "내 존" : "내 피안타 존"}</b> (1년)<br><span style="color:#dc2626">■</span>높다 <span style="color:#2563eb">■</span>낮다${cap}</div></div>`;
  }
  // 공 목록 + 존 (내 타석이면 지금까지 던진 공, 아니면 내 존 기록)
  // 오늘 내 타석·내 등판 공 전부 (사용자 요청): 숫자 = 몇 번째 타석(등판이면 몇 번째 상대 타자) · 색 4가지 = 볼 / 스트라이크(헛스윙·파울 포함) / 아웃(타석을 끝낸 공) / 안타 · 지금 타석은 굵은 테두리. 보고 있는 공 뒤는 숨긴다
  function lvDayPits(L, A, n, done, role) {   // role 'b' 내 타석 · 'p' 내 등판 (숫자 = 몇 번째 상대 타자)
    const out = []; let pa = 0;
    for (const e of L.g.v.log) {
      if (!e.pa || (role === 'p' ? e.pa.p : e.pa.b) !== 'ME' || !e.pa.pit) continue; pa++;
      const cur = !!(A && A.ev === e), P = e.pa.pit, m = cur && L.anim === A ? n : P.length;
      P.slice(0, m).forEach((q, j) => { let k = q.k === 'B' ? 'B' : 'S'; if (j === P.length - 1 && (!cur || done)) k = PV_HIT[e.pa.a] ? 'H' : DZ_ON[e.pa.a] ? 'B' : 'O'; out.push({ x: q.x, z: q.z, k, lab: pa, cur }); });
      if (cur && L.anim === A) break;
    }
    if (A && A.ev && A.ev.pp && (role === 'p' ? A.ev.pa.p : A.ev.pa.b) === 'ME') { pa++; const P = A.ev.pa.pit, m = L.anim === A ? n : P.length; P.slice(0, m).forEach(q => out.push({ x: q.x, z: q.z, k: q.k === 'B' ? 'B' : 'S', lab: pa, cur: true })); }
    return { pits: out, n: pa };
  }
  const DZ_ON = { BB: 1, IBB: 1, HBP: 1 };   // 볼넷·사구로 끝난 공은 볼 색
  const DZ_LEG = r => `<div class="l-dzleg tiny"><i class="B"></i>볼 <i class="S"></i>스트라이크 <i class="O"></i>아웃 <i class="H"></i>안타 · 숫자 = 몇 번째 ${r === 'p' ? '상대 타자' : '타석'}</div>`;
  const ZP_CAP = `<div class="tiny muted l-zcap">투수 피안타율 (나 · 최근 1년)<br>위 그림 존 = 타자 핫/콜드존</div>`;   // 157차 (사용자 요청)
  function lvInfo(st, L) {
    const A = L.anim && L.anim.r ? L.anim : L.lastA, role = A ? A.role : isP(st.me.pos) ? 'p' : 'b';
    if (!A) return `<div class="l-pz">${znSvg(st, role, 'y1', 'avg', [])}${role === "p" ? ZP_CAP : ""}</div><div class="l-pl tiny muted">${role === 'b' ? '내 존' : '내 피안타 존'} · 최근 1년 타율<br>빨강 = 리그 평균보다 높다 · 파랑 = 낮다<br>내 타석·등판은 공 하나하나 보여 준다</div>`;
    const el = L.anim === A ? performance.now() - A.start : 1e9, P = A.r.pit, n = Math.min(P.length, L.anim === A ? Math.floor(el / LV_A.PP) + ((el % LV_A.PP) / LV_A.PM > 0.55 ? 1 : 0) : P.length);
    const done = L.anim !== A || el >= A.preT + (A.hit ? 0 : LV_A.PM * 0.55), G0 = window.ModesUI && window.ModesUI.gfx, cap = done ? ((G0 && G0.CAPTION[A.r.a]) || A.r.a) : '';
    const who = A.role === 'b' ? `내 타석 · 투수 ${esc(L.pn(A.r.p))}` : `내 등판 · 타자 ${esc(L.pn(A.r.b))}`;
    const rows = P.slice(0, Math.max(0, n)).map((q, j) => `<div><b class="num">${j + 1}</b> ${esc(q.t)} <span class="num">${q.v}</span>${q.g === 1 ? (A.role === 'b' ? ' 🎯' : ' 👀') : ''} · ${j === P.length - 1 && done && q.k === 'X' ? esc(cap) : PV_KO[q.k]}${q.st ? " (주자 도루)" : ""}${q.a ? " · <b class=\"l-miss\">실투</b>" : ""}</div>`).join('');
    { const D = lvDayPits(L, A, Math.max(0, n), done, A.role); return `<div class="l-pz${A.role === 'p' ? ' big' : ''}">${znSvg(st, A.role, 'y1', 'avg', D.pits)}${A.role === "p" ? ZP_CAP : ""}</div><div class="l-pl small"><div class="tiny muted">${who}</div>${rows}${done && cap ? `<div class="l-pcap">${esc(cap)}</div>` : ''}<div class="tiny muted" style="margin-top:4px">존: 오늘 ${A.role === 'p' ? `상대한 타자 ${D.n}명에게 던진` : `내 ${D.n}타석`} 공 ${D.pits.length}개</div>${DZ_LEG(A.role)}</div>`; }
  }
  // ---------- 핫/콜드존 (31-7) ----------
  function znVal(z, met) { return met === 'slg' ? (z[1] ? z[3] / z[1] : null) : met === 'whiff' ? (z[4] ? z[5] / z[4] : null) : (z[1] ? z[2] / z[1] : null); }
  function znBase(st, role, per, met) {   // 색 기준: 타율·장타율은 리그 평균 (31-7), 헛스윙률은 리그 기록이 없어서 내 같은 기간 전체 [기본값 M9]
    if (met === 'whiff') { const S0 = pvSum(st, role, per); let sw = 0, wh = 0; for (const c in S0) { sw += S0[c][4]; wh += S0[c][5]; } return sw ? wh / sw : 0.25; }
    if (met === 'slg') { const S0 = st.lg && st.lg.cur && st.lg.cur.stats; let ab = 0, tb = 0; if (S0) for (const id in S0) { const b = S0[id].b; if (b) { ab += b.AB || 0; tb += (b.H || 0) + (b.D || 0) + 2 * (b.T || 0) + 3 * (b.HR || 0); } } return ab > 2000 ? tb / ab : 0.39; }
    return pvLgAvg(st);
  }
  function znCol(z, base, met) {   // 평균에서 멀수록 진하게 (연속). 진하기 폭: 타율·헛스윙률 ±.100, 장타율 ±.200에서 가장 진하다 [기본값 M9]
    if (!z || z[0] < ZN.minPA) return null; const v = znVal(z, met); if (v == null) return null;
    const d = (v - base) / (met === 'slg' ? 0.2 : 0.1), a = Math.min(1, Math.abs(d));
    return d > 0 ? `rgba(220,38,38,${(0.12 + 0.68 * a).toFixed(2)})` : `rgba(37,99,235,${(0.12 + 0.68 * a).toFixed(2)})`;
  }
  function znHeat(st, role) { const S0 = pvSum(st, role, 'y1'), b = znBase(st, role, 'y1', 'avg'), out = {}; for (const c in S0) { const col = znCol(S0[c], b, 'avg'); if (col) out[c] = col; } return out; }
  // 157차 (사용자 요청): 내가 던질 때 그림 속 존은 상대 타자 핫/콜드존 — 판정이 실제로 쓰는 타자 코스별 강약(pvPref)을 색으로. ±15%에서 가장 진하다 [기본값 M9]
  function znHeatB(st, L, bid) { const b = lvPl(st, L, bid); if (!b) return {}; const P0 = pvPref(st, bid, b); let w = 0, s0 = 0; PJ.W.forEach((x, i) => { w += x; s0 += x * P0[i]; }); const out = {}; P0.forEach((x, i) => { const d = (x * w / s0 - 1) / 0.15, a = Math.min(1, Math.abs(d)); if (a >= 0.15) out[i + 1] = d > 0 ? `rgba(220,38,38,${(0.12 + 0.68 * a).toFixed(2)})` : `rgba(37,99,235,${(0.12 + 0.68 * a).toFixed(2)})`; }); return out; }
  function znSvg(st, role, per, met, pits, S1, b1) {
    const S0 = S1 || pvSum(st, role, per), base = S1 ? b1 : znBase(st, role, per, met), Q = { 11: [6, 6], 12: [66, 6], 13: [6, 66], 14: [66, 66] };
    const f = v => v == null ? '' : met === 'whiff' ? Math.round(v * 100) + '%' : v.toFixed(3).replace(/^0/, '');
    const cell = (c, x, y, w, h, tx, ty) => { const z = S0[c], col = znCol(z, base, met), v = z ? znVal(z, met) : null, few = !z || z[0] < ZN.minPA;
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${col || 'transparent'}" class="${c > 9 ? 'o' : 'i'}"/><text x="${tx}" y="${ty}" class="${few ? 'few' : ''}">${z ? f(v) : ''}</text>${few && z ? `<text x="${tx}" y="${ty + 9}" class="few s">${z[0]}타석</text>` : ''}`; };
    let s = Object.keys(Q).map(c => cell(+c, Q[c][0], Q[c][1], 60, 60, Q[c][0] + (+c % 2 ? 12 : 48), Q[c][1] + (+c <= 12 ? 12 : 54))).join('');
    for (let i = 0; i < 9; i++) s += cell(i + 1, 36 + (i % 3) * 20, 36 + Math.floor(i / 3) * 20, 20, 20, 46 + (i % 3) * 20, 49 + Math.floor(i / 3) * 20);
    const many = (pits || []).length > 30, pr = many ? 3.6 : 5.5;   // 공이 많으면 (등판 한 경기) 점을 작게
    s += (pits || []).map((q, j) => `<circle cx="${(66 + q.x * 20).toFixed(1)}" cy="${(66 - q.z * 20).toFixed(1)}" r="${pr}" class="p ${q.k}${q.cur ? ' cur' : ''}"/><text x="${(66 + q.x * 20).toFixed(1)}" y="${(66 - q.z * 20 + (many ? 1.6 : 3)).toFixed(1)}" class="pn${many ? ' s' : ''}">${q.lab != null ? q.lab : j + 1}</text>`).join('');
    return `<svg class="l-zone" viewBox="0 0 132 132">${s}<rect x="36" y="36" width="60" height="60" class="zb"/></svg>`;
  }
  const ZN_PER = [['y1', '최근 1년'], ['season', '시즌'], ['all', '통산']], ZN_MET = [['avg', '타율'], ['slg', '장타율'], ['whiff', '헛스윙률']];
  function znPanel(st, per0) {   // per0: 화면이 기간을 정한다 (시즌 · 통산)
    if (!st.zn) return '';
    const role = UI.zrole || (isP(st.me.pos) ? 'p' : 'b'), per = per0 || UI.zper || 'y1', met = UI.zmet || 'avg', S0 = pvSum(st, role, per);
    let pa = 0, ab = 0, h = 0; for (const c in S0) { pa += S0[c][0]; ab += S0[c][1]; h += S0[c][2]; }
    const seg = (L, cur, act) => `<div class="seg">${L.map(([k, t]) => `<button class="${k === cur ? 'on' : ''}" data-act="${act}" data-v="${k}">${t}</button>`).join('')}</div>`;
    return `<div class="panel small"><h3>🎯 핫/콜드존${per0 ? (per0 === 'all' ? ' · 통산' : ' · 이번 시즌') : ''}</h3>
      <div style="display:flex;flex-direction:column;gap:4px">${seg([['b', '타석'], ['p', '투구(피안타)']], role, 'l-zrole')}${per0 ? '' : seg(ZN_PER, per, 'l-zper')}${seg(ZN_MET, met, 'l-zmet')}</div>
      <div class="row" style="gap:10px;align-items:center;margin-top:6px"><div class="l-pz big">${znSvg(st, role, per, met, [])}</div>
      <div class="tiny muted">포수 시점 13칸 · ${pa}타석 ${ab ? (h / ab).toFixed(3).replace(/^0/, '') : '-'}<br>빨강 = 리그 평균보다 높다 · 파랑 = 낮다 (멀수록 진하게)<br>10타석 미만 칸은 색 없이 숫자만<br>타석이 끝난 공이 들어온 칸으로 센다. 판정에는 쓰지 않는다</div></div></div>`;
  }
  // ================================================================
  // 공 단위 판정 (31-6) — 내 타석·내 등판만 공 하나하나로 결과를 낸다 (다른 선수 타석은 예전처럼 한 번에)
  //   1) 엔진이 골글 능력치로 이 타석의 볼넷·삼진·홈런·인플레이 안타 확률을 낸다 (작전·홈·좌우·피로까지 반영된 값)
  //   2) 볼카운트 12칸을 오가는 공 하나하나의 모형(존 안/밖 → 스윙 → 컨택 → 파울/인플레이)을 그 확률에 정확히 맞춘다.
  //      존 비율과 컨택률 두 값을 조정해서 '보정 없이 던지면 볼넷·삼진·홈런·안타 확률이 예전과 같다' (중립 조건 평균 = 골글)
  //   3) 그 위에 코스 난이도(가운데 쉽고 구석 어렵다, 평균 1로 맞춤) · 타격 스타일 · 구종 매치업 · 노림수를 곱한다
  //   핫/콜드존 기록은 판정에 넣지 않는다 (31-7). 수치는 모두 [기본값 M9] (31-6 표 값·보정 폭 [미정])
  // ================================================================
  const PJ = {
    on: true, neutral: false,
    zone: (b, s) => 0.5 + 0.05 * b - 0.06 * s,                                  // 존 안으로 던질 확률: 몰릴수록 존 안, 앞설수록 유인구
    swZ: (b, s) => b === 3 && s === 0 ? 0.25 : 0.6 + 0.12 * s,                   // 존 안 스윙
    swO: (b, s) => b === 3 && s === 0 ? 0.06 : 0.24 + 0.09 * s,                  // 유인구 스윙 (선구 능력치로 줄어든다)
    ctZ: 0.84, ctO: 0.58, ffZ: 0.5, ffO: 0.6, qOut: 0.55,                       // 컨택률 · 컨택 중 파울 · 존 밖 공을 쳤을 때 타구 질
    W: [1.3, 1, 1.3, 1, 0.6, 1, 1.3, 1, 1.3],                                    // 존 안 칸 고르는 비율 (구석 많이, 가운데 적게)
    C: [0.95, 1, 0.95, 1, 1.06, 1, 0.93, 0.98, 0.93],                            // 코스 난이도: 칸별 컨택 (평균 1로 다시 맞춘다)
    Q: [0.9, 1.05, 0.9, 1.05, 1.3, 1.05, 0.8, 0.95, 0.8],                       // 코스 난이도: 칸별 타구 질 (안타·홈런 배율)
    st: [0.5, 0.15], mt: 0.06, pq: [0.006, 0.004], hit: [1.05, 1.15], first: 1.4,   // 스타일(질·컨택) · 구종 매치업 · 내 구종 성능 · 노림수 적중(컨택·질) · 초구 노리기 스윙
    // 노림수 빗나감: 보통 투수 상대로 아무거나 노리면 득실이 0이 되도록 정한다. 평균 적중률(실측, 투수 10명 평균): 컨택은 스윙한 공, 타구 질은 인플레이 공 기준
    //   직구 64%·67% · 변화구 36%·39% · 몸쪽 42%·44% · 바깥쪽 40%·42% · 높게 40%·42% · 낮게 42%·44%
    //   그래서 이득은 '이 투수가 무엇을 많이 던지는지' 읽었을 때만 난다 (상대 분석 보고서 · 타석 화면의 투수 성향)
    p0: { F: [0.64, 0.67], B: [0.36, 0.39], in: [0.42, 0.44], out: [0.4, 0.42], high: [0.4, 0.42], low: [0.42, 0.44] },
    tend: { f: 0.15, z: 1.3 },
    // 포수 리드 (사용자 요청): 엔진의 포수 리드 cL(−0.3부터 +0.3)로 공 하나하나의 배합도 바뀐다 [기본값 M9]
    //   좋은 포수 → 미트 위치로 제구 빗나감 ↓(miss) · 타자 핫존을 더 피한다(hot) · 투수 버릇이 덜 읽힌다(tend) · 내 배합을 타자가 덜 읽는다(rd)
    cat: { miss: 0.8, hot: 0.6, tend: 1.5, rd: 1.2 },                                                     // 투수 성향: 직구 비율 ±15%p · 즐겨 던지는 코스 ×1.3 [기본값 M9]
    noTM: { first: 1, oppo: 1, pull: 1, ins: 1, out: 1, high: 1, low: 1, edge: 1 },
    // 내 등판 배합 (31-6 투수 쪽 · 8-2 '특정 구종·코스 우선 / 스트라이크 우선 / 유인구 활용') [기본값 M9]
    //   주력 구종을 고르면 공의 foc만큼 그 구종 · 코스를 고르면 존 안 그 칸 ×crsW, 존 밖도 그쪽으로
    //   스트라이크 우선 / 유인구: 존 비율 로짓 ±pz
    //   타자가 내 배합을 읽는다: 이번 경기 같은 배합을 쓴 횟수만큼 읽을 확률이 오른다 (rd: 처음 · 한 번 더 쓸 때마다 · 최대)
    foc: 0.5, crsW: 3, pz: [0.5, 0.5],
    // 투수 공마다 고르기 (사용자 요청): 고른 구종은 그대로 · 고른 코스 칸 ×ppW · 존 안으로(S)/유인구(B) 로짓 ±ppZ · 같은 계열을 두 번 연속 던지면 타자가 rdP 확률로 그 계열을 노린다 [기본값 M9]
    ppW: 6, ppZ: 1.4, rdP: 0.5,
    // 체력·구위 (사용자 요청): 한계 투구 수의 fat[0]배를 넘기면 지친다. 지침 = (투구 수 − 시작점) / 한계. 구속 −fat[1]km · 제구 빗나감 +fat[2] (지침 1 기준) [기본값 M9]
    fat: [0.6, 6, 0.6],
    //   보통 타자 상대로 어느 운영·코스도 공짜 이득이 없게 맞춘 값 (실측). 스트라이크 우선: 존 안 타구 질 ×first · 유인구: 존 밖 스윙 ×edge[0], 타구 질 ×edge[1] · 코스별 타구 질 crs
    miss: [0.22, 0.08, 0.33, 0.0035],   // 제구 실투 [기준, 최소, 최대, 제구 1당] [기본값 M9]
    pa: { first: 1.053, edge: [1.23, 1], crs: { low: 1.03, high: 0.98, in: 1, out: 1 } },
    //   노린 곳이 타자 약점이면 더 잘 통한다: 고른 코스 칸에서 타구 질 ×(1+tq·(성향−1))·컨택 ×(1+tc·(성향−1)), 고른 구종에서 컨택 ×(1∓tp[0]·tb)·타구 질 ×(1∓tp[1]·tb)
    //   선구안: 유인구 스윙 ×(1+ey[0]·(e0−선구)), 스트라이크 우선 타구 질 ×(1−ey[1]·(선구−e0)). e0 = 1군 주전 타자 평균 선구(화면 눈금, 실측 73) 근처
    //   화면 글: 선구 eg[0] 이상 '선구안 좋다', eg[1] 이하 '유인구에 잘 속는다' (1군 주전 상·하위 약 15%)
    tq: 1.2, tc: 0.3, tp: [0.12, 0.25], ey: [0.012, 0.004], e0: 72, eg: [82, 62], rd: [0.3, 0.12, 0.85], crsOf: { ins: 'in', out: 'out', high: 'high', low: 'low' },                                        // 이 계획들은 예전엔 작전 배율로 흉내 냈다 → 이제 노림수로 직접 처리
  };
  (function () { let w = 0, c = 0; PJ.W.forEach((x, i) => { w += x; c += x * PJ.C[i]; }); PJ.C = PJ.C.map(x => x * w / c); let q = 0, wc = 0; PJ.W.forEach((x, i) => { q += x * PJ.C[i] * PJ.Q[i]; wc += x * PJ.C[i]; }); PJ.QZ = q / wc; })();
  const CNT_SHORT = { '': '모두', early: '2S 전까지', ahead: '유리할 때' };   // 타석 카드용 짧은 이름 (한 줄)
  const PPM = [["", "자동"], ["S2", "2S 전까지"], ["B3", "3B 전까지"]], PPM0 = "";   // 167차 (사용자 요청): 카운트 — 자동(공마다 고르기 켜면 공마다, 끄면 끝까지) · 2S 전까지·3B 전까지 자동, 그 뒤 고른다(공마다 고르기 켜면 그 뒤 공마다, 끄면 한 번)
  const CNT_PLAN = [['', '모든 카운트'], ['early', '2스트라이크 전까지만'], ['ahead', '유리한 카운트에서만 (볼 > 스트라이크)']];
  // 노림수 두 갈래 (사용자 요청): 구종(직구·변화구)과 코스(몸쪽·바깥쪽·높게·낮게)를 따로 고른다. 값 'F' · 'in' · 'F|in'. 둘 다 고르면 둘 다 맞아야 노림수 적중 [기본값 M9]
  // 나이 표시는 한국 나이 (사용자 요청: 고1 = 17세). 안쪽 나이(병역·은퇴·노화 규칙)는 그대로 만 나이로 센다
  const kAge = a => a === '' || a == null ? a : +a + 1;
  const LOOK_T = [['', '자동'], ['F', '직구'], ['B', '변화구']], LOOK_Z = [['', '자동'], ['in', '몸쪽'], ['out', '바깥쪽'], ['high', '높게'], ['low', '낮게']];
  const lkP = s => { let t = '', z = ''; String(s || '').split('|').forEach(x => { if (x === 'F' || x === 'B') t = x; else if (x) z = x; }); return { t, z }; };
  const lkJ = (t, z) => [t, z].filter(Boolean).join('|');
  const lkSet = (cur, v) => { const q = lkP(cur); v = String(v || ''); if (!v) return ''; const i = v.indexOf(':'); if (i < 0) { if (v === 'F' || v === 'B') q.t = v; else q.z = v; } else if (v[0] === 'T') q.t = v.slice(i + 1); else q.z = v.slice(i + 1); return lkJ(q.t, q.z); };
  const lkTxt = s => { const q = lkP(s), a = LOOK_T.find(x => x[0] === q.t), b = LOOK_Z.find(x => x[0] === q.z); return [q.t && a[1], q.z && b[1]].filter(Boolean).join(' · ') || '자동'; };
  const pjRng = s => { let a = Math.floor(s * 4294967296) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const LOOK = [['', '자동'], ['F', '직구'], ['B', '변화구'], ['in', '몸쪽'], ['out', '바깥쪽'], ['high', '높게'], ['low', '낮게']];
  let PA_ST = null;
  const sig = x => 1 / (1 + Math.exp(-x)), lgt = p => Math.log(p / (1 - p));
  // 볼카운트 12칸 계산: 볼넷·삼진·인플레이 확률과 인플레이 타구 질 평균
  function pjDP(az, ac, eye) {
    const m = [[1, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]; let BB = 0, K = 0, BIP = 0, EQ = 0;
    const cz1 = sig(lgt(PJ.ctZ) + ac), co = Math.min(0.99, sig(lgt(PJ.ctO) + ac));
    // 칸별 컨택은 0.99에서 멈춘다 → 평균 컨택과 인플레이 타구 질 평균도 그 상한을 넣어 계산한다 (공 하나 뽑을 때와 똑같이)
    let sw = 0, sc = 0, sq = 0; PJ.W.forEach((w, i) => { const c = Math.min(0.99, Math.max(0.02, cz1 * PJ.C[i])); sw += w; sc += w * c; sq += w * c * PJ.Q[i]; }); const cz = sc / sw, QZ = sq / sc;
    for (let t = 0; t <= 5; t++) for (let b = 0; b <= 3; b++) {
      const s = t - b; if (s < 0 || s > 2) continue; const w = m[b][s]; if (!w) continue;
      const z = sig(lgt(PJ.zone(b, s)) + az), sz = PJ.swZ(b, s), so = PJ.swO(b, s) * eye;
      let pB = (1 - z) * (1 - so), pC = z * (1 - sz), pW = z * sz * (1 - cz) + (1 - z) * so * (1 - co), pF = z * sz * cz * PJ.ffZ + (1 - z) * so * co * PJ.ffO, iz = z * sz * cz * (1 - PJ.ffZ), io = (1 - z) * so * co * (1 - PJ.ffO);
      if (s === 2) { const d = 1 - pF; pB /= d; pC /= d; pW /= d; iz /= d; io /= d; pF = 0; }
      BIP += w * (iz + io); EQ += w * (iz * QZ + io * PJ.qOut);
      if (b === 3) BB += w * pB; else m[b + 1][s] += w * pB;
      if (s === 2) K += w * (pC + pW); else m[b][s + 1] += w * (pC + pW + pF);
    }
    return { BB, K, BIP, EQ };
  }
  // 두 값(존 비율·컨택률)을 맞춘다. 못 맞추면 null → 엔진이 예전처럼 한 번에 뽑는다
  const PJ_FIT = new Map();   // 같은 확률이면 같은 답 (한 경기에 같은 투수를 여러 번 만난다)
  function pjFit(bb, k, eye) {
    const key = bb + '|' + k + '|' + eye; if (PJ_FIT.has(key)) return PJ_FIT.get(key);
    const f = pjFit0(bb, k, eye); if (PJ_FIT.size > 400) PJ_FIT.clear(); PJ_FIT.set(key, f); return f;
  }
  function pjFit0(bb, k, eye) {
    const inner = ac => { let lo = -5, hi = 5; for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (pjDP(mid, ac, eye).BB > bb) lo = mid; else hi = mid; } return (lo + hi) / 2; };
    let lo = -5, hi = 6, az = 0; for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; az = inner(mid); if (pjDP(az, mid, eye).K > k) lo = mid; else hi = mid; }
    const ac = (lo + hi) / 2, r = pjDP(az, ac, eye);
    if (Math.abs(r.BB - bb) > 0.002 || Math.abs(r.K - k) > 0.002) return null;
    return { az, ac, r };
  }
  // 엔진 갈고리: 내 선수가 나온 타석 하나
  // 제구로 빗나가는 옆 칸 (모서리는 가운데로 몰리기도 한다)
  const PJ_NB = { 1: [2, 4, 5], 2: [1, 3, 5], 3: [2, 6, 5], 4: [1, 5, 7], 5: [2, 4, 6, 8], 6: [3, 5, 9], 7: [4, 8, 5], 8: [7, 9, 5], 9: [6, 8, 5] };
  function pjPA(c) {
    if (!PJ.on) return null;
    const st = PA_ST || load(); if (!st || !st.me) return null;
    const { b, p, T } = c, bb = c.bb, k = c.k, hr = c.hr, babip = c.babip, neu = PJ.neutral;
    // 공마다 고르기 (사용자 요청): 라이브 내 타석이면 엔진 난수 하나로 씨앗을 만들고, 그 씨앗과 공마다 고른 작전·노림수로 타석을 처음부터 다시 계산한다 (앞 공들은 그대로 나온다). 아직 안 고른 공에서 멈춘다
    const LVp = UI.live, PP = !neu && LVp && LVp.pp && !LVp.end && (LVp.pp.me === 'p' ? p.id === 'ME' : b.id === 'ME') ? LVp.pp : null, PPp = !!(PP && PP.me === 'p'); if (PP && PP.seed == null) PP.seed = c.R();
    const R = PP ? pjRng(PP.seed) : c.R;
    const eye = Math.max(0.6, Math.min(1.3, 1 - (S.disp(b.r.eye || 50) - 50) / 250)), F = pjFit(bb, k, eye); if (!F) return null;
    const bip = 1 - bb - k, Eq = F.r.EQ / F.r.BIP, qhr = hr / bip, qh = Math.max(0, bip - hr) * babip / bip;
    const meB = b.id === 'ME', meP = p.id === 'ME', pid = p.id, bid = b.id;
    const ars = meP ? (pl => { const L = pSet(st.me, pl.use).map(x => x.name).filter(n => PV[n]); return L.length ? L : pvArs(st, p, pid); })(planOf(st)) : pvArs(st, p, pid);
    const fb = Math.min(170, pvVel(p) - 1 - Math.floor(R() * 4)), lh = pvHand(p, true) === 'L' ? -1 : 1;
    const mag = t => { const v = p && p.r ? S.disp(PITCH[t] === "F" ? pvR(p).stf || 50 : pvR(p).brk || 50) : 50; return 0.7 + v / 100 * 0.6; };
    const side = meP && st.pf && st.pf.cur, sideK = side === '사이드암' || side === '언더핸드' ? [1.25, 0.8] : side === '오버핸드' ? [0.9, 1.15] : [1, 1];
    // 보정 재료
    const lefty = pvHand(b, false) === 'L', inside = cc => { if (cc > 9) return lefty ? cc === 12 || cc === 14 : cc === 11 || cc === 13; const col = (cc - 1) % 3; return lefty ? col === 2 : col === 0; };   // 158차: 타자 쪽이 몸쪽
    const pref = neu ? null : (P0 => { let w = 0, s = 0; PJ.W.forEach((x, i) => { w += x; s += x * P0[i]; }); return P0.map(x => x * w / s); })(pvPref(st, bid, b));
    const tb = neu ? 0 : rng(st, 'pvT|' + bid)() * 2 - 1;   // 타자의 구종 대응: + 직구에 강하고 변화구에 약하다
    const pq = !neu && meP ? (() => { const L = (st.me.pitches || []).filter(x => ars.indexOf(x.name) >= 0); if (!L.length) return null; const o = {}; let s = 0; for (const x of L) { o[x.name] = pVal(st.me, x, 'movement'); s += o[x.name]; } o._avg = s / L.length; return o; })() : null;
    const pl = meB ? planOf(st) : null, liveL = c.look != null ? c.look : UI.live && UI.live.lookNow, cpl = '';   // 167차: 예전 카운트 계획(2S 전까지만·유리할 때만)은 화면에서 빠졌다 — 남아 있는 값이 몰래 영향 주지 않게 쓰지 않는다
    const live = liveL; let look = neu || !meB ? '' : live != null ? live : T === 'oppo' ? 'B' : T === 'pull' ? 'in' : (pl && pl.look) || '';
    const firstF = !neu && meB && T === 'first' && live == null;
    const hot = !neu && meB ? pvHotSet(st) : null;
    const tnd = neu || meP ? null : pjTend(st, pid), zoneIs = (z, cc) => z === 'in' ? inside(cc) : z === 'out' ? !inside(cc) && cc !== 2 && cc !== 5 && cc !== 8 : z === 'high' ? [1, 2, 3, 11, 12].indexOf(cc) >= 0 : [7, 8, 9, 13, 14].indexOf(cc) >= 0;
    const matchL = (lk, t, cc) => { const q = lkP(lk); return (!q.t || PITCH[t] === q.t) && (!q.z || zoneIs(q.z, cc)); };
    const p0L = lk => { const q = lkP(lk), a = q.t ? PJ.p0[q.t] || [0.5, 0.5] : [1, 1], z = q.z ? PJ.p0[q.z] || [0.45, 0.45] : [1, 1]; return [a[0] * z[0], a[1] * z[1]]; };
    const TMo = x => (!x || PJ.noTM[x] ? null : M.MB.tacs[x]) || {};
    const rtOf = x => { const a = TMo(T), z = TMo(x), f = q => (z[q] || 1) / (a[q] || 1), bb2 = bb * f('bb'), k2 = k * f('k'), hr2 = hr * f('hr'), bab2 = Math.min(0.5, Math.max(0.18, babip * f('babip'))), F2 = pjFit(bb2, k2, eye); if (!F2) return null; const bip2 = 1 - bb2 - k2; return { F: F2, Eq: F2.r.EQ / F2.r.BIP, qhr: hr2 / bip2, qh: Math.max(0, bip2 - hr2) * bab2 / bip2, cz: sig(lgt(PJ.ctZ) + F2.ac), co: sig(lgt(PJ.ctO) + F2.ac) }; };   // 공마다 바꾼 작전의 효과
    const cz0 = sig(lgt(PJ.ctZ) + F.ac), co0 = sig(lgt(PJ.ctO) + F.ac);
    const cL = neu ? 0 : c.cL || 0, CT = PJ.cat;
    const fatOf = k => neu || c.np == null ? 0 : Math.max(0, (c.np + k - PJ.fat[0] * (c.npT || 100)) / (c.npT || 100));   // k번째 공을 던질 때 지친 정도
    const ctlMiss0 = neu ? 0 : Math.max(PJ.miss[1] * 0.7, Math.min(PJ.miss[2], (PJ.miss[0] - (S.disp((p.r && p.r.ctl) || 50) - 50) * PJ.miss[3]) * (1 - CT.miss * cL)));   // 빗나갈 확률: 제구 50 → 22%, 90 → 8%, 20 → 33% [기본값 M9]
    // 내 등판 배합: 이번 타자에게 고른 구종·코스·운영. 타자가 읽으면 그 공을 노린다 (노림수와 같은 셈법)
    const pf = meP && !neu ? (() => {
      const lv = c.pf !== undefined ? c.pf : UI.live && UI.live.pfNow, crs = (lv && lv.crs) || PJ.crsOf[T] || '', pit = lv && lv.pit && ars.indexOf(lv.pit) >= 0 ? lv.pit : '';
      const o = { crs, pit, zs: T === 'first' ? PJ.pz[0] : T === 'edge' ? -PJ.pz[1] : 0, read: false };
      const fk = pit ? 'p:' + pit : crs ? 'c:' + crs : ''; if (!fk) return o;
      const MK = PP ? c.R : R, mem = c.mem || PJ_MEM.get(MK) || (PJ_MEM.set(MK, {}), PJ_MEM.get(MK)); let used;
      if (PP) { if (PP.used == null) { PP.used = mem[fk] || 0; mem[fk] = PP.used + 1; } used = PP.used; } else { used = mem[fk] || 0; mem[fk] = used + 1; }   // 공마다 고르기는 타석을 여러 번 다시 계산하니 한 번만 센다
      if (R() < Math.min(PJ.rd[2], PJ.rd[0] + PJ.rd[1] * used) * Math.max(0.5, 1 - CT.rd * cL)) { o.read = true; look = pit ? PITCH[pit] : crs; }
      return o;
    })() : null;
    const out = []; let bc = 0, sc = 0, cat = null; let thrS = false;
    for (let n = 0; n < 30 && !cat; n++) {
      if (PP && PP.wait && n >= PP.seq.length) return { wait: true, n, bc, sc, pit: out, bid: b.id };
      if (PP && PP.until && !thrS && (PP.until === "S2" ? sc >= 2 : bc >= 3)) { thrS = true; if (n >= PP.seq.length) return { wait: true, n, bc, sc, pit: out, bid: b.id }; }   // 167차: 2스트라이크·3볼이 되면 한 번 멈춰 노림을 다시 고른다
      const sq = PP ? (PPp && PP.until && !PP.wait && n >= PP.seq.length ? { auto: 1 } : PP.seq[Math.min(n, PP.seq.length - 1)]) : null, RX = sq && !PPp && (sq.t || '') !== (T || '') ? rtOf(sq.t) : null, Fx = RX ? RX.F : F, Eqx = RX ? RX.Eq : Eq, qhrx = RX ? RX.qhr : qhr, qhx = RX ? RX.qh : qh, czx = RX ? RX.cz : cz0, cox = RX ? RX.co : co0, own = !!(sq && !PPp && sq.lk != null), sp0 = PPp && sq && !sq.auto ? sq : null;
      let lookX = own ? sq.lk : look;
      if (PPp && n >= 2 && out[n - 1].t && out[n - 2].t && PITCH[out[n - 1].t] === PITCH[out[n - 2].t] && R() < PJ.rdP * Math.max(0.5, 1 - CT.rd * cL)) lookX = PITCH[out[n - 1].t];   // 같은 계열 두 번 → 타자가 노린다
      const ahead = sc > bc, behind = bc > sc + 1; let fbP = (behind ? 0.72 : ahead ? 0.42 : 0.56) + (tnd ? tnd.f * Math.max(0.4, 1 - CT.tend * cL) : 0); if (ars.length === 1) fbP = 1;
      const t = sp0 && sp0.pit && ars.indexOf(sp0.pit) >= 0 ? sp0.pit : !sp0 && pf && pf.pit && R() < PJ.foc ? pf.pit : R() < fbP ? ars[0] : ars[1 + Math.floor(Math.pow(R(), 1.4) * (ars.length - 1))] || ars[0];
      const inZ = R() < sig(lgt(PJ.zone(bc, sc)) + Fx.az + (sp0 ? (sp0.zs === 'S' ? PJ.ppZ : sp0.zs === 'B' ? -PJ.ppZ : 0) : pf ? pf.zs : 0)), pc = sp0 ? sp0.crs || '' : pf && pf.crs, cW = sp0 ? PJ.ppW : PJ.crsW;
      let cc = inZ ? pvPick(R, PV_CELLS.slice(0, 9), PJ.W.map((x, i) => x * (hot && hot.has(i + 1) ? Math.max(0.5, Math.min(0.95, 0.75 - CT.hot * cL)) : 1) * (tnd && tnd.z && !meP && zoneIs(tnd.z, i + 1) ? 1 + (PJ.tend.z - 1) * Math.max(0.4, 1 - CT.tend * cL) : 1) * (pc && zoneIs(pc, i + 1) ? cW : 1)))
        : pc ? pvPick(R, PV_CELLS.slice(9), PV_CELLS.slice(9).map(x => zoneIs(pc, x) ? cW : 1)) : PV_CELLS[9 + Math.floor(R() * 4)];
      const ctlMiss = ctlMiss0 * (1 + PJ.fat[2] * fatOf(n));
      const aim = cc; if (cc <= 9 && R() < ctlMiss) { const nb = PJ_NB[cc]; cc = nb[Math.floor(R() * nb.length)]; }   // 제구: 노린 칸(핫존 피하기·내가 고른 코스)에서 옆 칸으로 빗나간다. 존 안 공만 (볼·스트라이크는 그대로)
      let mc = 1, mq = 1, swM = 1, lkv = null;
      if (!neu) {
        if (pref && cc <= 9) { mq *= 1 + PJ.st[0] * (pref[cc - 1] - 1); mc *= 1 + PJ.st[1] * (pref[cc - 1] - 1); }
        mc *= PITCH[t] === 'F' ? 1 + PJ.mt * tb : 1 - PJ.mt * tb;
        if (pq && pq[t] != null) { const d = Math.max(-15, Math.min(15, pq[t] - pq._avg)); mc *= 1 - PJ.pq[0] * d; mq *= 1 - PJ.pq[1] * d; }
        const cOff = cpl === 'early' ? sc >= 2 : cpl === 'ahead' ? !(bc > sc) : false;   // 카운트 계획 (31-4): 그 카운트에서는 노림수를 풀고 평소대로 [기본값 M9]
        const lk = firstF && n === 0 ? (PITCH[t] === 'F' ? true : false) : lookX && (own || !cOff) ? matchL(lookX, t, cc) : null;
        lkv = lk; if (lk != null && PJ._m) { PJ._m[0] += lk ? 1 : 0; PJ._m[1]++; } PJ._lk = lk;
        if (lk === true) { mc *= PJ.hit[0]; mq *= PJ.hit[1]; } else if (lk === false) { const p0 = firstF && n === 0 ? [0.56, 0.56] : p0L(lookX); mc *= (1 - p0[0] * PJ.hit[0]) / (1 - p0[0]); mq *= (1 - p0[1] * PJ.hit[1]) / (1 - p0[1]); }
        if (firstF && n === 0) swM = PJ.first;
      }
      if (pf) {
        const ed = S.disp((b.r && b.r.eye) || 50) - PJ.e0;
        if (T === 'first' && inZ) mq *= PJ.pa.first * (1 - PJ.ey[1] * ed); if (T === 'edge') { mq *= PJ.pa.edge[1]; if (!inZ) swM *= PJ.pa.edge[0] * Math.max(0.5, 1 - PJ.ey[0] * ed); }
        if (pf.crs) { mq *= PJ.pa.crs[pf.crs] || 1; if (pref && cc <= 9 && zoneIs(pf.crs, cc)) { mq *= 1 + PJ.tq * (pref[cc - 1] - 1); mc *= 1 + PJ.tc * (pref[cc - 1] - 1); } }
        if (pf.pit && t === pf.pit) { const sg = PITCH[t] === 'F' ? 1 : -1; mc *= 1 + PJ.tp[0] * tb * sg; mq *= 1 + PJ.tp[1] * tb * sg; }
      }
      const sw0 = R() < Math.min(0.98, (inZ ? PJ.swZ(bc, sc) : PJ.swO(bc, sc) * eye) * swM), sw = sw0 && !(c.stl && n === 0);   // 159차: 도루 때 던진 첫 공은 타자가 지켜본다 (볼·스트라이크)
      let kx;
      if (sw && PJ._s && PJ._lk != null) { PJ._s[0] += PJ._lk ? 1 : 0; PJ._s[1]++; }
      if (!sw) kx = inZ ? 'S' : 'B';
      else if (R() >= Math.min(0.99, Math.max(0.02, (inZ ? Math.min(0.99, Math.max(0.02, czx * PJ.C[cc - 1])) : Math.min(0.99, cox)) * mc))) kx = 'W';
      else if (R() < (inZ ? PJ.ffZ : PJ.ffO)) kx = 'F';
      else {
        kx = 'X'; if (PJ._x && PJ._lk != null) { PJ._x[0] += PJ._lk ? 1 : 0; PJ._x[1]++; } const q = (inZ ? PJ.Q[cc - 1] : PJ.qOut) * mq / Eqx, a = Math.min(0.6, qhrx * q), h = Math.min(0.95 - a, qhx * q), u = R();
        cat = u < a ? 'HR' : u < a + h ? 'H' : 'O';
      }
      const [px, pz] = pvXY(R, cc), P = PV[t] || PV.포심, m = mag(t), v = Math.round((fb - PJ.fat[1] * fatOf(n)) * P[0] * (1 + (R() - 0.5) * 0.02));
      out.push({ k: kx, t, v, c: cc, x: +px.toFixed(2), z: +pz.toFixed(2), mx: +(P[1] * m * lh * sideK[0]).toFixed(2), mz: +((P[2] - 1) * m * sideK[1]).toFixed(2), g: lkv === true ? 1 : lkv === false ? 0 : undefined, a: aim !== cc ? aim : undefined, st: c.stl && n === 0 ? 1 : undefined });   // st: 도루 때 던진 공   // a: 노렸던 칸 (제구로 빗나갔을 때만)   // 노림수: 1 = 노린 공 · 0 = 빗나감
      if (kx === 'B') { if (++bc >= 4) cat = 'BB'; }
      else if (kx === 'S' || kx === 'W') { if (++sc >= 3) cat = 'K'; }
      else if (kx === 'F' && sc < 2) sc++;
    }
    if (!cat) cat = 'O';
    return { cat, pit: out };
  }
  // 타자 성향 (31-6 투수 쪽 · 8-2 '주요 타자 초구 스윙 성향, 낮은 유인구 반응'): 공 단위 판정이 실제로 쓰는 값을 그대로 보여 준다
  //   tb: + 직구에 강하고 변화구에 약하다 · reg: 코스별 강약 (1 = 보통) · eye: 선구안 (화면 눈금)
  function pjBat(st, b) {
    const tb = rng(st, 'pvT|' + b.id)() * 2 - 1, P0 = pvPref(st, b.id, b); let w = 0, s0 = 0; PJ.W.forEach((x, i) => { w += x; s0 += x * P0[i]; }); const P = P0.map(x => x * w / s0);
    const lefty = pvHand(b, false) === 'L', reg = {}, cells = { in: [], out: [], high: [0, 1, 2], low: [6, 7, 8] };
    for (let i = 0; i < 9; i++) { const col = i % 3; if (col !== 1) ((lefty ? col === 2 : col === 0) ? cells.in : cells.out).push(i); }
    for (const k in cells) reg[k] = cells[k].reduce((a, i) => a + P[i], 0) / cells[k].length;
    return { tb, reg, eye: S.disp((b.r && b.r.eye) || 50) };
  }
  const CRS_KO = { in: '몸쪽', out: '바깥쪽', high: '높은 공', low: '낮은 공' };
  function pjBatTxt(st, b) {
    const B = pjBat(st, b), o = [], ks = Object.keys(B.reg).sort((x, y) => B.reg[y] - B.reg[x]);
    if (B.tb > 0.35) o.push('직구에 강하다'); else if (B.tb < -0.35) o.push('변화구에 강하다');
    if (B.reg[ks[0]] > 1.06) o.push(`${CRS_KO[ks[0]]} 강하다`); if (B.reg[ks[3]] < 0.94) o.push(`${CRS_KO[ks[3]]} 약하다`);
    if (B.eye >= PJ.eg[0]) o.push('선구안 좋다'); else if (B.eye <= PJ.eg[1]) o.push('유인구에 잘 속는다');
    return o.length ? o.join(' · ') : '뚜렷한 약점 없음';
  }
  // 약점을 찌르는 배합: 구종 약점이 뚜렷하면 그 구종 계열, 아니면 가장 약한 코스. 선구안으로 운영
  function pjSmart(st, b, ars) {
    const B = pjBat(st, b), ks = Object.keys(B.reg).sort((x, y) => B.reg[x] - B.reg[y]), o = { pit: '', crs: '', tac: '' };
    if (Math.abs(B.tb) > 0.35) o.pit = ars.find(n => PITCH[n] === (B.tb > 0 ? 'B' : 'F')) || ''; if (!o.pit && B.reg[ks[0]] < 0.97) o.crs = ks[0];
    o.tac = B.eye <= PJ.eg[1] ? 'edge' : B.eye >= PJ.eg[0] ? 'first' : '';
    return o;
  }
  // 포수 제안 (31-2): 수비가 좋은 포수일수록 타자 약점을 맞게 읽는다. 못 읽으면 아무 코스나 제안한다 [기본값 M9: 정확도 0.5+(수비−60)/60, 0.35~0.95]
  function pjSug(st, b, cid) {
    const ars = pSet(st.me).map(p => p.name).filter(n => PV[n]), cp = cid && st.lg && st.lg.players && st.lg.players[cid];
    const acc = cp ? Math.max(0.35, Math.min(0.95, 0.5 + (S.disp((cp.r && cp.r.def) || 50) - 60) / 60)) : 0.6, R = rng(st, 'csug|' + cid + '|' + b.id + '|' + st.date), B = pjBat(st, b);
    let o = pjSmart(st, b, ars), why;
    if (R() >= acc) { o = { pit: '', crs: ['in', 'out', 'high', 'low'][Math.floor(R() * 4)], tac: '' }; why = '감으로 가 보자'; }
    else why = [o.pit ? (B.tb > 0 ? '직구에 강하다' : '변화구에 강하다') : '', o.crs ? `${CRS_KO[o.crs]}에 약하다` : '', o.tac === 'edge' ? '유인구에 잘 속는다' : o.tac === 'first' ? '볼을 잘 골라낸다' : ''].filter(Boolean).join(', ') || '뚜렷한 약점이 없다';
    const txt = [o.pit ? `${o.pit} 위주` : '', o.crs ? { in: '몸쪽', out: '바깥쪽', high: '높게', low: '낮게' }[o.crs] : '', o.tac ? TAC_KO[o.tac] : ''].filter(Boolean).join(' · ') || '평소대로';
    return Object.assign(o, { txt, why });
  }
  const PJ_MEM = new WeakMap();   // 경기(엔진 난수)마다 내 배합을 쓴 횟수
  pjPA.noTM = PJ.noTM;
  // 투수 성향 (31-4 상대 분석 · 31-6 노림수의 근거): id마다 고정. 직구 비율 ±15%p, 넷 중 하나는 즐겨 던지는 코스가 없다
  function pjTend(st, pid) { const R = rng(st, 'pvM|' + pid), f = Math.round((R() - 0.5) * 2 * PJ.tend.f * 100) / 100, z = ['low', 'high', 'in', 'out', 'low', null, null, null][Math.floor(R() * 8)]; return { f, z }; }
  const TEND_KO = { low: '낮은 공 위주', high: '높은 공 위주', in: '몸쪽 승부 많음', out: '바깥쪽 위주' };
  const pjTendTxt = (st, pid) => { const t = pjTend(st, pid); return `직구 ${Math.round(Math.min(1, Math.max(0, 0.56 + t.f)) * 100)}%${t.z ? ' · ' + TEND_KO[t.z] : ''}`; };
  M.setPAHook(pjPA);
  // 검증 (31-6): 보정 0 · '자동 판단'으로 같은 확률의 타석을 많이 돌려서 예전 한 번 뽑기와 비교한다
  function pjCheck(n, seed, opt) {
    opt = opt || {}; const R = T.makeRng(T.hash('pjCheck|' + (seed || 1))), neu0 = PJ.neutral; PJ.neutral = opt.neutral !== false;
    const st0 = PA_ST; PA_ST = { seed: 'pjCheck', me: { pos: 'CF', r: {} }, date: '2030-05-01' }; const b0 = { id: opt.me ? 'ME' : 'X', r: { eye: opt.eye || 50 } }, eyeOf = i => opt.eyes ? 42 + (i * 7919 % 27) : opt.eye || 50, p = { id: opt.meP ? 'ME' : opt.pid || 'Y', r: { vel: 50, stf: 50, brk: 50 } };
    if (opt.meP) PA_ST.me = { pos: 'SP', r: { vel: 50, stf: 50, brk: 50, ctl: 50 }, pitches: (opt.ars || []).map(n => ({ name: n, stage: 'READY', inSet: true, attrs: { movement: 50, velo: 50, control: 50 } })) };
    const sets = [[0.08, 0.2, 0.025, 0.3], [0.05, 0.28, 0.015, 0.28], [0.12, 0.15, 0.045, 0.32], [0.09, 0.24, 0.035, 0.29], [0.06, 0.12, 0.01, 0.33]];
    const rows = [];
    for (const [bb, k, hr, babip] of sets) {
      const A = { BB: 0, K: 0, HR: 0, H: 0, O: 0, np: 0, fail: 0 }, B = { BB: 0, K: 0, HR: 0, H: 0, O: 0 };
      for (let i = 0; i < n; i++) {
        const b = opt.bids ? { id: opt.bids + (i % 200), r: { eye: eyeOf(i % 200) } } : b0, sm = opt.smart ? pjSmart(PA_ST, b, opt.ars || ['포심']) : null, r = pjPA({ R, b, p, bb, k, hr, babip, T: sm ? (opt.smart === 2 ? sm.tac : opt.T) || null : opt.T || null, look: opt.look, pf: sm ? { pit: sm.pit, crs: sm.crs } : opt.pf, mem: opt.meP ? (opt.mem ? Object.assign({}, opt.mem) : {}) : undefined }); if (!r) { A.fail++; continue; } A[r.cat]++; A.np += r.pit.length;
        let u = R(); B[u < bb ? 'BB' : (u -= bb) < k ? 'K' : (u -= k) < hr ? 'HR' : R() < babip ? 'H' : 'O']++;
      }
      const f = (o, x) => +(o[x] / n).toFixed(4), se = x => Math.sqrt(x * (1 - x) / n);
      const exp = { BB: bb, K: k, HR: hr, H: (1 - bb - k - hr) * babip };
      rows.push({ set: [bb, k, hr, babip], pitch: { BB: f(A, 'BB'), K: f(A, 'K'), HR: f(A, 'HR'), H: f(A, 'H') }, old: { BB: f(B, 'BB'), K: f(B, 'K'), HR: f(B, 'HR'), H: f(B, 'H') },
        z: Object.fromEntries(Object.keys(exp).map(x => [x, +((A[x] / n - exp[x]) / se(exp[x])).toFixed(2)])), npPA: +(A.np / n).toFixed(2), fail: A.fail });
    }
    PJ.neutral = neu0; PA_ST = st0; return rows;
  }
  // 자동 처리(넘기기·스킵·자동 진행): 내 타석·내 상대 타자마다 계획 작전을 넣고 끝까지 돌린다. 직접 할 때와 같은 기준
  function autoDrive(st, g, rec) {
    const v = g.v, pl = planOf(st), dt = (st.pend && st.pend.date) || st.date; v.ctl.auto = true;
    const seen = {};
    for (let guard = 0; guard < 5000 && !v.done; guard++) {
      const need = needOf(v, true);
      if (need && !seen[need.key]) {
        seen[need.key] = 1;
        const sg = need.kind === 'bat' || need.kind === 'pit' || need.kind === 'run' ? signOf(st, v, need) : null;   // 31-1 자동 진행은 사인을 따른다
        const op = need.kind === 'bat' ? oppPlan(st, dt, need, v.inn) : null;   // 31-4 이번 상대 계획 (투수가 바뀌면 해제)
        const tac = sg ? SGK[sg.k].tac : need.kind === 'bat' ? (op ? op.bat : pl.bat) : need.kind === 'pit' ? pl.pit : '';
        if (sg && need.kind === 'run' && rec) (rec.sg || (rec.sg = [])).push({ kind: 'run', n0: v.log.length, sign: { k: sg.k, inn: v.inn, act: 'follow', tac: sg.k, req: null } });
        if (tac) { v.ctl.cmds.push({ type: 'tac', v: tac }); v.apply(); }
        if (rec && need.kind !== 'run') rec.push({ kind: need.kind, tac, n0: v.log.length, opp: need.opp, oppId: need.oppId, cid: need.cid, cname: need.cname, pid: need.pid, pname: need.pname, sign: sg ? { k: sg.k, inn: v.inn, act: 'follow', tac: SGK[sg.k].tac, req: null } : undefined });
      }
      if (g.it.next().done) break;
    }
  }
  // 지금 내 선택이 걸린 순간인가 (라이브·자동 공용)
  function needOf(v, runAsk) {
    if (v.done) return null;
    const my = v.mine, bx = v.batter(); if (!bx || v.outs >= 3) return null;
    if (v.half === my && bx.p.id === 'ME') { const BL = v.bat[my].get('ME'); const pc = v.cur[1 - my]; return { kind: 'bat', key: 'b' + (BL ? BL.PA : 0), opp: pc && pc.p ? pc.p.name : '', oppId: pc && pc.p ? pc.p.id : null }; }
    if (runAsk && v.half === my && v.outs < 2) {   // 8-7: 내가 1·2루 주자이고 다음 루가 비었을 때
      const b = v.base, i = b[0] && b[0].id === 'ME' && !b[1] ? 0 : b[1] && b[1].id === 'ME' && !b[2] ? 1 : -1;
      if (i >= 0) return { kind: 'run', key: 'r' + v.inn + v.half + '-' + v.idx[my] + '-' + i, base: i };
    }
    const pc = v.cur && v.cur[my], cx = (v.order[my] || []).find(x => x.slot === 'C');
    if (v.half !== my && pc && pc.p && pc.p.id === 'ME') { const BL = v.bat[v.half].get(bx.p.id), sg = catSug(bx.p); return { kind: 'pit', key: 'p' + bx.p.id + '-' + (BL ? BL.PA : 0), opp: bx.p.name, oppId: bx.p.id, cid: cx && cx.p ? cx.p.id : null, cname: cx && cx.p ? cx.p.name : '', sug: sg[0], sugWhy: sg[1] }; }
    if (v.half !== my && pc && pc.p && cx && cx.p && cx.p.id === 'ME') { const BL = v.bat[v.half].get(bx.p.id); return { kind: 'catch', key: 'c' + bx.p.id + '-' + (BL ? BL.PA : 0), opp: bx.p.name, oppId: bx.p.id, pid: pc.p.id, pname: pc.p.name }; }   // 31-2 내가 포수
    return null;
  }
  // 상대 분석: 엔진이 주는 것만 보여 준다. 없는 표본은 '기록 수집 전'
  function scout(st) {
    const p = st.pend; if (!p) return null;
    const oppName = p.a === (st.phase === 'hs' ? schName(st) : tName(st, st.lg.my)) ? p.h : p.a;
    const vs = (st.vsLog || {})[oppName] || { g: 0, line: null };
    const out = { opp: oppName, vs, rows: [] };
    if (st.phase === 'pro') {
      const lg = st.lg, tid = (lg.teams.find(t => t.name === oppName) || {}).id, S1 = M.leagueStandings(lg).find(s => s.id === tid);
      if (S1) out.rows.push(['순위', `${S1.rank}위 (${S1.w}승 ${S1.l}패)`]);
      const lu = lg.lineups[tid], pl = id => lg.players[id], st0 = lg.cur.stats || {};
      if (lu) {
        out.rows.push(['선발 로테이션', lu.sp.filter(Boolean).map(id => pl(id) ? `${pl(id).name}(${M.dispOvr(pl(id).r, 'SP')}${pl(id).throws === 'L' ? '·좌' : ''})` : '').join(' · ')]);
        const bats = lu.bat.map(x => pl(x.id)).filter(Boolean).map(q => ({ q, s: st0[q.id] })).filter(x => x.s && x.s.b.PA >= 20).sort((a, b) => (b.s.b.H + b.s.b.BB + b.s.b.HR * 2) / b.s.b.PA - (a.s.b.H + a.s.b.BB + a.s.b.HR * 2) / a.s.b.PA).slice(0, 3);
        if (bats.length) out.rows.push(['경계 타자', bats.map(x => `${x.q.name} ${x.s.b.H}안타 ${x.s.b.HR}홈런 (${x.s.b.PA}타석)`).join(' · ')]);
        const M0 = st.mu || {}, pm = isP(st.me.pos), my1 = pm ? lu.bat.map(x => M0['p:' + x.id]).filter(Boolean) : lu.sp.filter(Boolean).map(id => M0['b:' + id]).filter(Boolean);
        out.rows.push([pm ? '내가 상대한 타자' : '나와의 맞대결 (선발진)', my1.length ? my1.map(muTxt).join(' / ') : '아직 만난 적 없다']);
        const lhb = lu.bat.filter(x => pl(x.id) && pl(x.id).bats === 'L').length; out.rows.push(['라인업 좌우', `좌타 ${lhb} · 우타 ${9 - lhb}`]);
      }
    } else out.rows.push(['상대 전력', esc(p.title)]);
    if (st.phase === 'pro' && !isP(st.me.pos)) { const lg = st.lg, tid = (lg.teams.find(t => t.name === oppName) || {}).id, lu = tid && lg.lineups[tid]; if (lu) out.rows.push(['선발진 투구 성향 (노림수 참고)', lu.sp.filter(Boolean).map(id => lg.players[id] ? `${lg.players[id].name} ${pjTendTxt(st, id)}` : '').filter(Boolean).join(' / ')]); }
    else if (!isP(st.me.pos)) out.rows.push(['상대 투구 성향', '고교·국제대회 상대는 미리 알 수 없다 — 타석에서 공을 보며 읽는다']);
    return out;
  }
  // ---------- 경기 뒤 기록 (S22 복기용) ----------
  function reviewSave(st, o) {
    const me = st.me, picks = (o.picks || []).filter(x => x.kind !== 'catch').map(x => { const e = o.log.slice(x.n0).find(y => y.pa && (x.kind === 'bat' ? y.pa.b === 'ME' : true)); return { kind: x.kind, tac: x.tac, opp: x.opp, oppId: x.oppId, res: e ? e.txt : '' }; });
    for (const x of picks) muAdd(st, x);   // 31-4 맞대결 기록
    st.review = { date: o.date, title: o.title, opp: o.opp, sc: o.sc, res: o.res, line: o.line, cred: st.lastCred || null, plan: planOf(st, o.date), oppPlan: st.plan && st.plan.game && st.plan.game.date === o.date && st.plan.game.opp ? Object.assign({}, st.plan.game.opp) : null, picks, next: nextGameDate(st), pit: isP(me.pos) };
    if (o.opp) { const V = (st.vsLog || (st.vsLog = {})); const x = V[o.opp] || (V[o.opp] = { g: 0, w: 0 }); x.g++; if (o.res === 'W') x.w++; x.last = o.line; }
  }
  const TAC_KO = { '': '평소대로', ibb: '고의사구', hitrun: '히트앤런', contact: '컨택 위주', power: '장타 노리기', wait: '선구 위주', bunt: '번트', ins: '몸쪽 승부', out: '바깥쪽 승부', high: '높게 승부', low: '낮게 낮게', first: "존 안 승부", edge: "유인구 활용", steal: '도루 시도' };

  // ---------- 월간·비시즌 메일 (5-4 v1) ----------
  function monStart(st) {
    const c = st.phase === 'pro' ? st.lg.cur : null, snapAll = {};
    if (c && c.stats) for (const id in c.stats) { const s = c.stats[id]; snapAll[id] = [s.b.PA, s.b.H, s.b.BB, s.b.D, s.b.T, s.b.HR, s.p.outs, s.p.ER, s.p.K]; }
    const rank = st.phase === 'pro' ? (M.leagueStandings(st.lg).find(s => s.id === st.lg.my) || {}).rank : null;
    st.mon = { m: st.date.slice(0, 7), credit: st.credit + 0, spent: st.spent + 0, me: JSON.stringify(st.phase === 'pro' ? (c && c.stats.ME) || null : st.hs.stat), all: snapAll, rank, wl: st.phase === 'hs' ? st.hs.wl.slice() : null, res: [] };
  }
  function monthly(st, rest) {
    const m0 = st.mon; if (!m0) return null;
    const me = st.me, [y, mo] = m0.m.split('-'), L = [];
    const now = st.phase === 'pro' ? st.lg.cur.stats.ME : st.hs.stat, d = diffStat(m0.me, now);
    L.push(`■ 내 ${+mo}월: ${d ? statLine(d) : '출전 없음'}`);
    L.push(`■ 쌓인 크레딧 +${r2(st.credit - m0.credit + st.spent - m0.spent)} (보유 ${Math.floor(st.credit)}) · OVR ${ovrD(me)}`);
    if (st.phase === 'pro') {
      const c = st.lg.cur, P = st.lg.players, bat = [], pit = [];
      for (const id in c.stats) {
        const s = c.stats[id], o = m0.all[id] || [0, 0, 0, 0, 0, 0, 0, 0, 0];
        const pa = s.b.PA - o[0], v = (s.b.H - o[1]) + (s.b.BB - o[2]) + (s.b.D - o[3]) + 2 * (s.b.T - o[4]) + 3 * (s.b.HR - o[5]);
        if (pa >= 50) bat.push({ id, v: v / pa, t: `${s.b.H - o[1]}안타 ${s.b.HR - o[5]}홈런 (${pa}타석)` });
        const ou = s.p.outs - o[6]; if (ou >= 45) pit.push({ id, v: (s.p.ER - o[7]) * 27 / ou, t: `${Math.floor(ou / 3)}이닝 평균자책 ${r2((s.p.ER - o[7]) * 27 / ou)} ${s.p.K - o[8]}탈삼진` });
      }
      const nm = id => id === 'ME' ? me.name : (P[id] || {}).name || id;
      bat.sort((a, b) => b.v - a.v); pit.sort((a, b) => a.v - b.v);
      L.push(`■ 월간 MVP\n타자 ${bat[0] ? `${nm(bat[0].id)} — ${bat[0].t}` : '-'}\n투수 ${pit[0] ? `${nm(pit[0].id)} — ${pit[0].t}` : '-'}`);
      if ((bat[0] && bat[0].id === 'ME') || (pit[0] && pit[0].id === 'ME')) { fanAdd(st, 3, '월간 MVP'); log(st, `${+mo}월 월간 MVP`); st.awPend.push({ list: [`${+mo}월 월간 MVP`] }); mail(st, { cat: '시상', from: 'KBO', title: `👑 ${+mo}월 월간 MVP 수상`, body: `${+mo}월 ${isP(me.pos) ? '투수' : '타자'} 월간 MVP로 뽑혔다.\n${(isP(me.pos) ? pit : bat)[0].t}` }, true); }   // E012·E092
      const r = (M.leagueStandings(st.lg).find(s => s.id === st.lg.my) || {}).rank;
      L.push(`■ 순위 ${m0.rank ? `${m0.rank}위 → ` : ''}${r}위\n${standTxt(st, 5)}`);
      L.push('■ 이달의 트레이드·계약: 없음 (시즌 중 이적은 아직 엔진에 없다)');
    } else L.push(`■ 팀 ${+mo}월: ${st.hs.wl[0] - m0.wl[0]}승 ${st.hs.wl[1] - m0.wl[1]}패`);
    const best = (st.recent || []).filter(e => e.date.slice(0, 7) === m0.m && e.res === 'W' && e.sc).sort((a, b) => (b.sc[0] - b.sc[1]) - (a.sc[0] - a.sc[1]))[0];
    if (best) L.push(`■ 이달의 경기: ${mdTxt(best.date)} ${best.lv} vs ${best.opp} ${best.sc[0]}-${best.sc[1]} 승 · 나 ${best.line}`);
    if (rest.length) L.push(`■ 못 다룬 소식\n${rest.slice(0, 8).map(x => '· ' + x.title).join('\n')}`);
    return { cat: '브리핑', from: '이달의 리그', title: `🗓 ${y}년 ${+mo}월 이달의 리그`, body: L.join('\n\n') };
  }
  // 비시즌 브리핑: 은퇴·내 팀 선수단 변화 (엔진이 만든 실제 이동만)
  function offBrief(st, before, gone) {   // 180차: 떠난 이유 · 은퇴 선수 전원 · 이름을 누르면 선수 상세
    const lg = st.lg, t = myTeam(st), b0 = st.offR0 && st.offR0.y === lg.year - 1 && st.offR0.t === t.id ? st.offR0.ids : before, now = new Set(t.roster), was = new Set(b0), fa = ((st.lfa || {}).y === String(lg.year - 1) && st.lfa.rows) || [], P = lg.players, oid = id => P[id] ? M.dispOvr(P[id].r, P[id].pos) : 0;
    const his = (foOf(st).his || []).filter(e => e.t === t.id && e.d >= `${lg.year - 1}-10-01`), g0 = {}; for (const g of gone) g0[g.id] = g;
    const why = id => { const p = P[id], n = p.name, g = g0[id], f = fa.find(x => x.name === n && x.from === t.id), c = fa.find(x => (x.comp || {}).name === n && x.to === t.id), h = his.find(x => x.name === n), to = teamOfAny(lg, id);
      if (f) return `FA 계약으로 ${tName(st, f.to)} 이적`; if (c) return `${c.name} 영입의 보상선수로 ${tName(st, c.from)} 이적`; if (g) return `${kAge(g.age)}세 은퇴`; if (h) return `${h.k}${h.why ? ` — ${h.why}` : ''}`; return to === t.id ? '퓨처스로 내려감' : to ? `${tName(st, to)} 이적` : p.foreign ? '재계약하지 않음' : '팀을 떠남'; };
    const how = id => { const p = P[id], n = p.name, f = fa.find(x => x.name === n && x.to === t.id), c = fa.find(x => (x.comp || {}).name === n && x.from === t.id); return f ? `FA 영입 (${tName(st, f.from)}에서)` : c ? `${c.name} 이적의 보상선수` : p.foreign ? '새 외국인 선수' : p.rookie === lg.year ? '신인' : ((st.ph || {})[id] || []).length ? '퓨처스에서 1군 복귀' : '퓨처스에서 승격'; };
    const lab = id => `${P[id].name}(${POS_KO[P[id].pos] || P[id].pos} · OVR ${oid(id)})`, srt = (a, b) => oid(b) - oid(a);
    const out = b0.filter(id => id !== 'ME' && !now.has(id) && P[id]).sort(srt), inn = t.roster.filter(id => id !== 'ME' && !was.has(id) && P[id]).sort(srt);
    const byT = lg.teams.map(x => [x, gone.filter(g => g.t === x.id)]).filter(x => x[1].length);
    return { cat: '브리핑', from: '비시즌 브리핑', title: `❄ ${lg.year} 비시즌 브리핑`, body: `■ ${t.name} 떠난 선수 ${out.length}명${out.length ? '\n' + out.map(id => `· ${lab(id)} — ${why(id)}`).join('\n') : ''}\n\n■ ${t.name} 새 얼굴 ${inn.length}명${inn.length ? '\n' + inn.map(id => `· ${lab(id)} — ${how(id)}`).join('\n') : ''}${(lg.frCut || []).length ? `\n\n■ ${t.name} 방출 ${lg.frCut.length}명\n${lg.frCut.join(', ')}` : ''}\n\n■ 리그 은퇴 선수 ${gone.length}명${byT.map(([x, L]) => `\n[${x.name}] ${L.map(g => `${g.name}(${kAge(g.age)}세)`).join(', ')}`).join('')}${fa.length ? `\n\n■ FA 이적 ${fa.length}명\n${fa.map(f => `· ${f.name} ${tName(st, f.from)} → ${tName(st, f.to)}`).join('\n')}` : ''}\n\n이름을 누르면 그 선수의 능력치·시즌별 성적·계약을 볼 수 있다.` };
  }
  // 여러 날을 넘긴 뒤 요약 (4-3): 경기 수 · 획득 크레딧 · 지출 · 보직 변화 · 리그 소식 건수, 각 줄은 원본으로
  function sumStart(st) { RUN = {}; return { date: st.date, nG: st.nG || 0, credit: st.credit, spent: st.spent, money: st.money || 0, earned: st.earned || 0, role: roleTxt(st), seq: st.mailSeq, lvl: st.lvl, pos: st.me.pos }; }
  function sumShow(st, s0) {
    const days = dayDiff(s0.date, st.date); if (days < 2) return;
    const news = st.mail.filter(m => m.id > s0.seq), mine = news.filter(m => m.cat !== '리그' && m.cat !== '브리핑' && m.cat !== '가을야구').length;
    const GK = Object.keys(RUN || {}), my = GK.map(k => { const g = RUN[k], hs = g.s.b.PA || g.s.p.outs || g.s.p.BF || g.s.p.G; return `<div class="l-sumg"><div class="row"><b>⚾ ${k} ${g.n}경기</b><span class="spacer"></span><span class="small">팀 ${g.W}승 ${g.L}패${g.T ? ` ${g.T}무` : ''} · 내 출전 ${g.me}경기</span></div>${hs ? recBoxes(g.s, '') : '<div class="small muted">이 기간에 나오지 않았다</div>'}</div>`; }).join('') || '<div class="l-sumg small muted">이 기간에 치른 경기가 없다</div>';
    const role = roleTxt(st), rows = [
      ['l-room', 'train', '⭐', `획득 크레딧 +${r2(st.credit - s0.credit + st.spent - s0.spent)} (보유 ${Math.floor(st.credit)})`],
      ['l-room', 'train', '💳', `지출: 크레딧 ${r2(st.spent - s0.spent)}${st.phase === 'pro' ? ` · 자금 ${wonTxt(Math.max(0, s0.money + (st.earned || 0) - s0.earned - (st.money || 0)))}` : ''}`],
      ...(st.phase === 'pro' && (st.earned || 0) > s0.earned ? [['l-tab', 'shop', '💰', `들어온 돈 +${wonTxt(st.earned - s0.earned)} (보유 ${wonTxt(st.money)})`]] : []),
      ['l-room', 'mgr', '🧔', role !== s0.role || st.lvl !== s0.lvl || st.me.pos !== s0.pos ? `보직 변화: ${s0.role} → ${role}` : `보직 그대로: ${role}`],
      ['l-tab', 'mail', '✉', `소식 ${news.length}건 (내 소식 ${mine} · 리그 ${news.length - mine})`],
    ];
    G().$modal.innerHTML = `<div class="overlay" data-act="l-close"><div class="sheet l-sheet l-sum"><h3>${dTxt(s0.date)} → ${dTxt(st.date)} · ${days}일</h3>${my}${rows.map(([a, v, i, t]) => `<button class="l-mrow" data-act="${a}" data-v="${v}" data-close="1"><b>${i} ${joFix(esc(t))}</b><span>›</span></button>`).join('')}<button class="btn block" data-act="l-close" style="margin-top:8px">닫기</button></div></div>`;
  }
  // 홈 두 번째 카드 (4-1): 미회신 연락 · 남은 시간 · 에이전트 최신 의견
  function needCard(st) {
    const L = st.mail.filter(isNeed), fa = faCard(st);
    return `${L.length ? `<div class="panel l-needc"><h3>답할 연락 <span class="tiny muted">${L.length}건 · 모두 답해야 진행된다</span></h3>${L.map(m => `<button class="l-hrow l-needrow" data-act="l-art" data-v="${m.id}"><b>${esc(m.title)}</b><span class="l-chip red">${m.need && m.due ? dueTxt(st, m) : '답변 필요'}</span></button>`).join('')}</div>` : fa ? '' : '<div class="panel l-needc"><h3 style="margin:0">답할 연락 <span class="tiny muted">없음</span></h3></div>'}${fa}`;
  }
  const dueTxt = (st, m) => { if (!m.due) return '기한 없음'; const n = dayDiff(st.date, m.due); return n < 0 ? '기한 지남' : n === 0 ? '오늘까지' : `D-${n} (${mdTxt(m.due)})`; };
  // 경기 하나가 끝나면 복기 자료를 남긴다 (내가 나간 경기만)
  const bpRate = me => { const a = (me.pitches || []).flatMap(p => p.bp || []); return a.length ? `, 최근 불펜 스트라이크율 ${Math.round(a.reduce((x, y) => x + y, 0) / a.length / 20 * 100)}%` : ''; };
  function reviewFrom(st, g, picks, opp, title) {
    const v = g.v, box = v.box; if (!box) return;
    signAfter(st, v, picks); btyAfter(st, v, picks); psyRev(st, v);
    const my = v.mine, one = {}; T.addBox(one, box); const m1 = one.ME;
    if (!m1 || !((m1.b && m1.b.PA) || (m1.p && (m1.p.outs || m1.p.BF)))) return;
    const res = box.win == null ? 'T' : (my === 0 ? box.a : box.h) === box.win ? 'W' : 'L';
    reviewSave(st, { date: st.date, title, opp, sc: [box.sc[my], box.sc[1 - my]], res, line: statLine(m1), picks, log: v.log });
  }
  // 구종 우선 (8-2): 그 타자 하나에만 그룹 보정 ×1.5. 다음 사건이 처리되면 되돌린다
  function boostApply(L, name) {
    const st = load(), v = L.g.v, pc = v.cur && v.cur[v.mine]; if (!pc || !pc.p || pc.p.id !== 'ME') return;
    const pl = planOf(st, L.date), a = pitchMods(st.me, pl.use), b = pitchMods(st.me, pl.use, name), d = {};
    for (const k in b) { d[k] = r1(b[k] - a[k]); pc.p.r[k] = r1(pc.p.r[k] + d[k]); }
    L.boost = { p: pc.p, d };
  }
  function boostUndo(L) { const B0 = L && L.boost; if (!B0) return; for (const k in B0.d) B0.p.r[k] = r1(B0.p.r[k] - B0.d[k]); L.boost = null; }
  // ================================================================
  // 내 경기 직접 하기 (8장 · 37-8 · S06): 타자는 내 타석마다, 투수는 등판 중 상대 타자마다 멈춘다.
  //   고른 행동은 기존 엔진의 작전(tac)으로 들어가고 결과는 엔진이 한 번만 계산한다 (스킵해도 같은 기록)
  // ================================================================
  const BAT_ACT = [['power', '장타 노리기', 'red'], ['contact', '컨택 위주', ''], ['wait', '선구 위주', 'navy']];
  const PIT_ACT = [['ins', '몸쪽 승부'], ['out', '바깥쪽 승부'], ['high', '높게 승부'], ['low', '낮게 낮게'], ["first", "존 안 승부"], ["edge", "유인구 활용"]];
  const LIVE_MS = 420;   // 관전 속도: 사건 하나에 0.42초
  const LIVE_FAST = 70;   // 빌드 98 (사용자 요청): 벤치·불펜에서 기다릴 때와 '점수만 보기'
  const scOnly = () => { if (UI.sc1 == null) UI.sc1 = !!G().store.get('gg_life_score'); return UI.sc1; };
  const lvIn = v => (v.order[v.mine] || []).some(x => x && x.p && x.p.id === 'ME') || !!(v.cur[v.mine] && v.cur[v.mine].p && v.cur[v.mine].p.id === 'ME');   // 지금 경기에 나가 있나
  function lvMyTurn(L) {   // 내 타석 · 내가 마운드에 있을 때 · 내 장면
    const v = L.g.v, my = v.mine, A = L.anim; if (L.ask) return true;
    if (A && (A.steal || (A.ev && A.ev.pa && (A.ev.pa.b === 'ME' || A.ev.pa.p === 'ME')))) return true;
    if (v.half !== my) return !!(v.cur[my] && v.cur[my].p && v.cur[my].p.id === 'ME');
    const b = v.batter(); return !!(b && b.p && b.p.id === 'ME');
  }
  function lvHide(L) {   // 점수만 보기: 내 차례가 아니면 점수표만. 교체로 들어간 뒤에는 원래 화면
    if (!scOnly() || L.end || lvMyTurn(L)) return false;
    const v = L.g.v, inn = lvIn(v); if (L.st0 == null) L.st0 = inn && !v.log.some(e => e.pa);
    return !(inn && !L.st0);
  }
  const lvQuick = L => !L.end && !lvMyTurn(L) && (!lvIn(L.g.v) || lvHide(L));
  // 다음 내 출전 (3-2): 경기를 내가 나오는 순간까지 돌려 본다. 나오면 그 자리에서 멈추고, 끝까지 안 나오면 그대로 처리
  function probeMine() {
    if (!liveStart(true)) return false;
    const L = UI.live, v = L.g.v;
    for (let guard = 0; guard < 5000; guard++) { if (liveAsk(L)) return true; const r = L.g.it.next(); if (r.done || v.done) break; }
    liveEnd(L); UI.live = null; UI.page = null; return false;
  }
  // 156차 (사용자 요청): 경기 중에 나갔다 들어와도 이어서. 경기 상태는 메모리에만 있어서, 내가 고른 것만 적어 두고(st.lvJ) 다시 열면
  //   같은 씨앗으로 경기를 새로 만들어 적어 둔 선택을 차례로 다시 넣는다 (엔진은 같은 입력이면 같은 결과). 마지막 위치(사건 수 n)까지 그림 없이 돌린다
  const lvKey = st => st && st.pend ? [st.pend.date, st.pend.kind || '', st.pend.title || ''].join('|') : '';
  const lvHas = st => !!(st && st.pend && st.lvJ && st.lvJ.key === lvKey(st) && st.lvJ.n > 0);
  function lvJ(L) { const st = load(); if (!st || !st.pend || L.rp || L.end) return null; if (!st.lvJ || st.lvJ.key !== L.jkey) st.lvJ = { key: L.jkey, jr: [], n: 0, rot: L.rot0 }; return st.lvJ; }
  function lvRec(L, e) { const J = lvJ(L); if (!J) return; e.n = L.g.v.log.length; J.jr.push(e); J.n = Math.max(J.n, e.n); save(); }
  function lvMark(L) { const J = lvJ(L); if (!J) return; const n = L.g.v.log.length; if (n !== J.n) { J.n = n; save(); } }
  function lvStep(L) {   // liveTick과 같은 한 걸음 (그림 없이)
    if (L.round && roundCheck(L.round, L.g.v) === 'pulled') { L.round = null; L.autoP = 0; }
    PA_ST = load(); const n0 = L.g.v.log.length, r = L.g.it.next(); boostUndo(L);
    const pe = L.g.v.log.slice(n0).filter(e => e.pa).pop(); if (pe && pe.pa.b === 'ME') { L.lookNow = null; L.pp = null; } if (pe && pe.pa.p === 'ME') { L.pfNow = null; L.pp = null; }
    return !(r.done || L.g.v.done);
  }
  // 157차: 고른 공이 아직 계산 전이면 (pp.wait인데 새 공 질문 전) n에서 멈추지 않고 다음 공 질문까지 간다
  function lvAdv(L, n) { for (let g = 0; g < 8000; g++) { if (L.ask) return true; if (liveAsk(L)) return true; if (n != null && L.g.v.log.length >= n && !(L.pp && (L.pp.wait || L.pp.until) && (!L.g.v.pendPA || L.ppGo === L.g.v.pendPA))) return true; if (!lvStep(L)) return false; } return false; }
  function lvReplay(L, J) {
    L.rp = true; let ok = true;
    try {
      for (const j of J.jr) {
        if (!lvAdv(L, null) || !L.ask || L.g.v.log.length !== j.n) { ok = false; UI.lvErr = { i: J.jr.indexOf(j), n: L.g.v.log.length, jn: j.n, ask: L.ask && L.ask.kind, k: j.k }; break; }
        const v = L.g.v; v.hold = j.hold || '';
        if (j.k === 'c') { Object.assign(L, { pfoc: j.pfoc, pcrs: j.pcrs, look: j.look, ppOff: j.ppOff, ppOffP: j.ppOffP, ppMode: j.ppMode, ppModeP: j.ppModeP }); if (j.rnew) { L.round = j.rnew === true ? {} : Object.assign({}, j.rnew); L.autoP = 99; } if (j.sp !== undefined) L.ask.sp = j.sp; if (j.req !== undefined) L.ask.req = j.req; livePick(L, j.tac); }
        else if (j.k === 'p') { if (!L.pp || L.ask.kind !== 'pitch') { ok = false; break; } if (j.rnd) { L.round = Object.assign({}, j.rnd); L.autoP = 99; } if (j.ppOff !== undefined) L.ppOff = j.ppOff; if (j.ppOffP !== undefined) L.ppOffP = j.ppOffP; ppPad(L); L.pp.seq.push(j.e); L.ppL = null; L.ppP = null; if (j.auto) L.pp.wait = false; else if (L.pp.until && !(L.pp.me === "p" ? L.ppOffP : L.ppOff)) L.pp.wait = true; L.ppGo = v.pendPA; L.ask = null; }
      }
      if (ok) lvAdv(L, J.n);
    } catch (e) { ok = false; UI.lvErr = String(e && e.stack || e); }
    L.rp = false; liveStop(L); UI.msg = ok ? '하던 경기를 이어서 연다' : '하던 경기를 다 되살리지 못했다 — 되살린 곳부터 이어 간다';
    return ok;
  }
  if (typeof window !== 'undefined') { const keep = () => { const L = UI.live; if (L && !L.end && !L.rp) lvMark(L); }; window.addEventListener('pagehide', keep); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') keep(); }); }
  function liveStart(quiet) {
    const st = load(); if (!st || !st.pend) return false; PA_ST = st;
    let L;
    if (st.pend.kind === 'natl') {
      const c0 = st.natl.cur, mg = c0.games.find(x => !x.sc && x.mine), P = natPrep(st, mg), g = M.createGame(P.id, P.seed, P.away, P.home, { mine: P.mi, rules: P.rules });
      L = { kind: 'natl', P, g, tn: t => t, pn: id => P.names[id] || id };
    } else if (st.phase === 'hs') {
      const P = hsPrep(st), g = M.createGame(P.id, P.seed, P.away, P.home, { mine: P.mi, rules: P.rules });
      L = { kind: 'hs', P, g, tn: t => t === P.away.tid ? P.away.name : t === P.home.tid ? P.home.name : t, pn: id => P.names[id] || id };
    } else {
      const lg = st.lg; 
      const J0 = lvHas(st) ? st.lvJ : null, rot0 = Object.assign({}, lg.cur.rot || {}); if (J0 && J0.rot && lg.cur.rot) Object.assign(lg.cur.rot, J0.rot);   // 156차: 경기를 만들면 선발 로테이션이 한 칸 넘어간다 — 이어서 열 때는 처음 만들 때의 로테이션으로 되돌려 같은 경기를 만든다
      setLineup(st);
      const post = lg.cur.phase === "post", before = snap(st), g = post ? M.watchPost(lg) : M.watchDay(lg);
      if (!g) { st.pend.skip = true; save(); if (!quiet) runProgress('day'); return false; }
      L = { kind: "pro", post, before, g, tn: t => tName(st, t), pn: id => { const p = M.lgPlayer(lg, id); return p ? p.name : id; } };
      L.xg = post ? null : xgInit(st, g);   // 31-5 다른 구장
      L.rot0 = J0 && J0.rot ? J0.rot : rot0;
    }
    Object.assign(L, { picks: [], done: {}, autoP: 0, ask: null, run: false, end: null, credit0: st.credit, title: st.pend.title, date: st.pend.date });
    L.g.v.ctl.auto = true;   // 나는 선수다: 교체는 감독(AI)이 한다
    L.jkey = lvKey(st); if (st.lvJ && st.lvJ.key !== L.jkey) delete st.lvJ;
    UI.live = L; UI.page = 'game';
    if (lvHas(st)) lvReplay(L, st.lvJ);
    if (quiet) return true;
    if (L.st0 == null) L.st0 = !L.g.v.log.some(e => e.pa) && lvIn(L.g.v);
    if (!liveAsk(L) && lvQuick(L)) liveGo();   // 벤치·불펜 대기, 점수만 보기: 바로 흘러간다
    rerender(); window.scrollTo(0, 0); return true;
  }
  // 지금 내가 골라야 하는 순간인가
  function liveNeed(L) {
    const st0 = load(), pl = planOf(st0, L.date), n = needOf(L.g.v, true);
    if (!n || L.done[n.key]) return null;
    if (n.kind === 'run') { n.sign = signOf(st0, L.g.v, n); if (!n.sign && pl.run !== 'ask') return null; return n; }   // 주루는 '묻기' 설정이거나 도루 사인이 났을 때만 멈춘다
    if (n.kind === 'pit' && L.autoP > 0 && L.round && roundCheck(L.round, L.g.v) === 'round') { UI.msg = L.round.inn != null ? "이번 이닝을 넘겼다" : "타순 한 바퀴를 넘겼다"; L.round = null; L.autoP = 0; }   // D01
    if (n.kind === 'pit' && L.autoP > 0) { L.done[n.key] = 1; L.autoP--; L.pfNow = null; if (pl.pit) { L.g.v.ctl.cmds.push({ type: 'tac', v: pl.pit }); L.g.v.apply(); } L.picks.push({ kind: 'pit', tac: pl.pit, n0: L.g.v.log.length, opp: n.opp, oppId: n.oppId, cid: n.cid, cname: n.cname }); return null; }
    if (n.kind === 'catch' && !catStop(st0, L.g.v)) { L.done[n.key] = 1; L.picks.push({ kind: 'catch', tac: '', n0: L.g.v.log.length, opp: n.opp, oppId: n.oppId, pid: n.pid, pname: n.pname }); return null; }
    if (n.kind === 'bat') { const ob = () => (((st0.plan || {}).game || {}).opp || {}).off, was = ob(); n.op = oppPlan(st0, L.date, n, L.g.v.inn); const now = ob(); if (now && !was) UI.msg = `투수 교체 (${now.from} → ${now.to}) — '이번 상대' 계획을 해제했다`; }
    if (n.kind === 'bat' || n.kind === 'pit') n.sign = signOf(st0, L.g.v, n);
    return n;
  }
  function liveNeedOld(L) {
    const v = L.g.v; if (v.done) return null;
    const my = v.mine, bx = v.batter(); if (!bx || v.outs >= 3) return null;
    if (v.half === my && bx.p.id === 'ME') { const BL = v.bat[my].get('ME'); const key = 'b' + (BL ? BL.PA : 0); return L.done[key] ? null : { kind: 'bat', key }; }
    const pc = v.cur && v.cur[my]; if (v.half !== my && pc && pc.p && pc.p.id === 'ME') {
      const BL = v.bat[v.half].get(bx.p.id), key = 'p' + bx.p.id + '-' + (BL ? BL.PA : 0);
      if (L.done[key]) return null;
      if (L.autoP > 0) { L.done[key] = 1; L.autoP--; return null; }
      return { kind: 'pit', key };
    }
    return null;
  }
  function liveAsk(L) {
    const pd = L.g.v.pendPA; if (pd) { if (L.pp && (L.pp.wait || L.pp.until) && L.ppGo !== pd) { L.ask = { kind: "pitch", key: "pp" }; liveStop(L); return L.ask; } return null; }   // 타석이 끝나기 전에는 다음 타자 질문을 하지 않는다
    for (let i = 0; i < 60; i++) {
      L.ask = liveNeed(L); if (!L.ask) return null;
      const why = paceWhy(load(), L, L.ask);
      if (why !== null) { L.ask.why = why; liveStop(L); return L.ask; }
      livePick(L, '__plan'); L.autoN = (L.autoN || 0) + 1;   // 36-1 진행 설정: 저장 계획대로 넘긴다
    }
    return null;
  }
  function liveStop(L) { L.run = false; clearTimeout(L.timer); L.timer = null; if (!L.rp && !L.end) lvMark(L); }
  function liveTick() {
    const L = UI.live; if (!L || !L.run || L.end) return;
    if (L.round && roundCheck(L.round, L.g.v) === 'pulled') { L.round = null; L.autoP = 0; liveStop(L); UI.msg = '교체됐다 — 넘기기를 끝냈다'; rerender(); return; }   // D02
    if (liveAsk(L)) { L.qk = false; rerender(); return; }
    const quick = lvQuick(L);
    PA_ST = load(); const n0 = L.g.v.log.length, r = L.g.it.next(); boostUndo(L);
    const pe = L.g.v.log.slice(n0).filter(e => e.pa).pop(), seen = L.pp ? L.pp.shown || 0 : 0; if (pe) L.bcHold = null; if (pe || L.g.v.log.slice(n0).some(e => e.kind === "sb" || e.kind === "cs" || e.kind === "po")) L.hlWait = false; if (pe && pe.pa.b === 'ME') { L.lookNow = null; L.pp = null; } if (pe && pe.pa.p === 'ME') { L.pfNow = null; L.pp = null; } if (L.qk && pe && pe.pa.b !== "ME" && pe.pa.p !== "ME") { L.qk = false; L.qkEnd = false; }   // 165차: 결과만 띄우며 넘기는 건 내 타석·내 등판 타석만. 나 없는 타석은 평소처럼 경기장 장면
    if (pe && L.qk) L.anim = { ev: pe, start: performance.now(), dur: LV_A.QK, qk: true }; else if (pe) { lvAnim(load(), L, pe); if (L.anim && L.anim.r) { L.lastA = L.anim; if (seen && (pe.pa.b === 'ME' || pe.pa.p === 'ME')) { const k = Math.min(seen, L.anim.r.pit.length - 1); L.anim.start -= k * LV_A.PP; } } }
    else if (!L.qk && L.g.v.pendPA && L.pp) lvAnimPP(load(), L);
    else { const se = L.g.v.log.slice(n0).find(e => (e.kind === 'sb' || e.kind === 'cs' || e.kind === 'po') && (e.run === 'ME' || e.pm)); if (se) lvAnimSteal(load(), L, se); }   // 내 도루: 장면으로   // 31-6 연출
    if (quick && !(pe && (pe.pa.b === 'ME' || pe.pa.p === 'ME')) && !(L.anim && L.anim.steal)) {   // 내 차례 전: 장면 없이 빠르게
      L.anim = null; if (r.done || L.g.v.done) { liveEnd(L); rerender(); return; }
      rerender(); L.timer = setTimeout(liveTick, LIVE_FAST); return;
    }
    const wait = L.anim ? Math.max(0, L.anim.dur - (performance.now() - L.anim.start)) + 150 : 0;
    if (r.done || L.g.v.done) { if (wait) { L.endWait = true; L.timer = setTimeout(() => { L.endWait = false; liveEnd(L); rerender(); }, wait); rerender(); return; } liveEnd(L); rerender(); return; }
    rerender();
    L.timer = setTimeout(liveTick, L.qk ? (pe ? wait : 0) : Math.max(LIVE_MS, wait));
  }
  // 지금 장면(공 하나하나 · 실제 플레이)을 건너뛴다: 장면을 끝난 것으로 돌리고, 기다리던 다음 진행을 바로 부른다
  function lvSkip(L) {
    const A = L.anim; A.start = performance.now() - A.dur; L.anim = null;
    if (L.timer) { clearTimeout(L.timer); L.timer = setTimeout(L.endWait ? () => { L.endWait = false; liveEnd(L); rerender(); } : liveTick, 120); }
    if (L.infoA) { L.infoA = false; rerender(); }
  }
  // 다음 내 차례까지 바로: 그림 없이 경기를 돌리다가 내가 골라야 하는 순간(타석·등판·도루 기회)에 멈춘다. 끝까지 안 오면 경기 끝 (결과는 그림을 볼 때와 같다)
  function lvJump(L) {
    if (!L || L.end) return; liveStop(L); L.anim = null;
    for (let guard = 0; guard < 5000; guard++) {
      if (L.round && roundCheck(L.round, L.g.v) === 'pulled') { L.round = null; L.autoP = 0; UI.msg = '교체됐다 — 넘기기를 끝냈다'; return; }
      if (liveAsk(L)) return;
      PA_ST = load(); const n0 = L.g.v.log.length, r = L.g.it.next(); boostUndo(L);
      const pe = L.g.v.log.slice(n0).filter(e => e.pa).pop(); if (pe && pe.pa.b === 'ME') L.lookNow = null; if (pe && pe.pa.p === 'ME') { L.pfNow = null; L.pp = null; }
      if (r.done || L.g.v.done) { liveEnd(L); return; }
    }
  }
  // 163차 (사용자 요청): 넘기기 — 그림 없이 끝내지 않고, 타석마다 그 타자 머리 위에 결과(삼진·아웃·볼넷·병살…)를 잠깐 띄우며 다음 내 차례까지 간다
  function lvQk(L) { if (!L || L.end) return; L.qk = true; L.qkEnd = false; L.qkH = L.g.v.inn * 2 + L.g.v.half; L.anim = null; L.hlWait = false; liveGo(); }

  function liveGo() { const L = UI.live; if (!L || L.end) return; L.ask = null; L.run = true; clearTimeout(L.timer); L.timer = setTimeout(liveTick, 60); }
  function liveChoose(tac) {
    const L = UI.live; if (!L || !L.ask) return;
    if (!L.rp) lvRec(L, { k: "c", tac, pfoc: L.pfoc, pcrs: L.pcrs, look: L.look, ppOff: L.ppOff, ppOffP: L.ppOffP, ppMode: L.ppMode, ppModeP: L.ppModeP, hold: L.g.v.hold || "", rnew: L.rnew || undefined, sp: L.ask.sp, req: L.ask.req }); L.rnew = false;
    L.hlWait = true;
    livePick(L, tac); liveGo();
  }
  function livePick(L, tac) {
    L.done[L.ask.key] = 1;
    if (L.ask.kind === 'bat') { L.lookNow = L.look != null ? L.look : null; L.look = null; }
    if (L.ask.kind === 'pit') { L.pfNow = { pit: L.pfoc || '', crs: L.pcrs || '' }; L.pfoc = L.pcrs = null; }   // 이번 타자 배합 (31-6 투수 쪽)   // 이번 타석 노림수 (31-6). 안 고르면 계획대로
    const fromPlan = tac === '__plan', A = L.ask;
    if (tac === '__plan') { const pl = planOf(load(), L.date); tac = (L.ask.kind === 'bat' ? (L.ask.op ? L.ask.op.bat : pl.bat) : L.ask.kind === 'pit' ? pl.pit : '') || null; if (L.ask.sign) tac = (SGK[L.ask.sign.k] || SGK.bunt).tac; }   // 넘기기는 사인을 따른다 (무단 변경 없음)
    const sg = L.ask.sign, rq = L.ask.req, sgn = sg ? { k: sg.k, inn: L.g.v.inn, req: rq ? { ok: rq.ok, score: rq.score } : null, act: tac === (SGK[sg.k] || SGK.bunt).tac ? 'follow' : rq && rq.ok ? 'appr' : 'ignore', tac: tac || '' } : undefined;
    if (sgn && L.ask.kind === 'run') (L.picks.sg || (L.picks.sg = [])).push({ kind: 'run', n0: L.g.v.log.length, sign: sgn });
    let call = false, agree = false;
    if (A.kind === 'catch' && tac) { call = true; if (rng(load(), 'shk|' + L.date + '|' + A.key)() < BTY.shake) { UI.msg = `${A.pname} 투수가 고개를 저었다 — 투수 판단으로 던진다`; tac = null; } else agree = true; }
    if (A.kind === 'pit' && A.sp && !fromPlan) { call = true; agree = (tac || '') === (A.sp.tac || '') && L.pfNow.pit === (A.sp.pit || '') && L.pfNow.crs === (A.sp.crs || ''); }
    if (L.ask.kind !== 'run') L.picks.push({ kind: L.ask.kind, tac: tac || '', pf: L.ask.kind === 'pit' && (L.pfNow.pit || L.pfNow.crs) ? L.pfNow : undefined, n0: L.g.v.log.length, opp: L.ask.opp, oppId: A.oppId, cid: A.cid, cname: A.cname, pid: A.pid, pname: A.pname, call, agree, sign: sgn });
    if (tac) { L.g.v.ctl.cmds.push({ type: 'tac', v: tac }); L.g.v.apply(); }
    L.bcHold = A.kind === "pit" ? "p" : A.kind === "bat" ? "b" : null;   // 158차: 내 차례를 고른 뒤 장면이 시작될 때까지 중계 화면 유지
    if (A.kind === 'pit') { const M = L.ppModeP || PPM0; L.pp = fromPlan || (!M && L.ppOffP) ? null : { me: 'p', seed: null, seq: M ? [{ auto: 1 }] : [{ pit: L.pfNow.pit || '', crs: L.pfNow.crs || '', zs: tac === 'first' ? 'S' : tac === 'edge' ? 'B' : '' }], wait: !M, until: M || null, shown: 0 }; }   // 168차: 투수도 카운트 — 자동 · 2S 전까지 · 3B 전까지   // 투수 공마다 고르기: 첫 공은 방금 고른 배합
    if (A.kind === 'bat') { const M = L.ppMode || PPM0; L.pp = fromPlan || (!M && L.ppOff) ? null : { seed: null, seq: [{ t: tac || '', lk: null }], wait: !M, until: M || null, shown: 0 }; }   // 167차: 자동 = 처음부터 공마다 · 2S·3B 전까지 = 그때 처음 멈춘다
    L.ask = null;
  }
  // 경기 끝 (또는 스킵): 남은 경기를 한 번에 계산하고 기록·크레딧·소식을 처리한다
  function liveEnd(L) {
    if (L.end) return; liveStop(L); if (L.pp) { L.pp.wait = false; L.pp.until = null; } L.g.v.pendPA = null;
    const st = load(), g = L.g;
    boostUndo(L);
    if (L.kind === 'natl') { if (!g.v.done) autoDrive(st, g, L.picks); natAfter(st, L.P, g.v.box); natStage(st); }
    else if (L.kind === 'hs') { if (!g.v.done) autoDrive(st, g, L.picks); hsAfter(st, L.P, g.v.box); }
    else { autoDrive(st, g, L.picks); g.finish(); proAfter(st, L.before, g.v.box, L.post); }
    reviewFrom(st, g, L.picks, L.kind === 'hs' || L.kind === 'natl' ? L.P.oppName : L.tn(g.v.sides[1 - g.v.mine].tid), L.title);
    st.pend = null; delete st.lvJ;
    const v = g.v, my = v.mine, box = g.v.box, sc = [box.sc[my], box.sc[1 - my]];
    const one = {}; T.addBox(one, box);
    L.end = { sc, res: box.win == null ? '무승부' : (my === 0 ? box.a : box.h) === box.win ? '승리' : '패배', line: one.ME ? statLine(one.ME) : '출전 없음', credit: r2(st.credit - L.credit0) };
    save();
  }
  function liveBox(L, box, extra) { const MU = window.ModesUI; if (MU && MU.boxSheet) MU.boxSheet(box, L.tn, L.pn, `${L.date ? dTxt(L.date) : ''} · ${L.title || ''}`, extra); }
  // 박스스코어 덧붙임 (37-9): 득점 상황 표 · 내 타석(등판)을 공 하나하나
  function lvBoxX(st, L) {
    const v = L.g.v, tn = t => L.tn(v.sides[t].tid), ev = v.log.filter(e => e.pa), runs = [0, 0], rows = [], mine = [];
    for (const e of ev) {
      const n = (e.pa.sc || []).length; if (n) { runs[e.half] += n; rows.push(`<tr><td>${e.inn}${e.half ? '말' : '초'}</td><td>${esc(tn(e.half))}</td><td class="nm">${esc(e.txt)}</td><td><b>${runs[0]}:${runs[1]}</b></td></tr>`); }
      if (e.pa.b === 'ME' || e.pa.p === 'ME') mine.push(e);
    }
    const sc = rows.length ? `<table class="lg x-box l-scr"><tr><th>이닝</th><th>팀</th><th class="nm">득점 상황</th><th>점수</th></tr>${rows.join('')}</table>` : '<div class="small muted">득점 없음</div>';
    const me = mine.map(e => `<div class="l-mypa${e.pa.b === 'ME' ? '' : ' p'}"><span class="tiny muted">${e.inn}${e.half ? '말' : '초'} · ${e.pa.b === 'ME' ? '내 타석' : '내 등판'}</span><div class="small"><b>${esc(e.txt)}</b></div>${(e.pa.pit || []).length ? `<div class="tiny">${(e.pa.pit || []).map((q, i) => `${i + 1} ${esc(q.t || '')}${q.v ? ' ' + q.v : ''} ${PV_KO[q.k] || ''}${q.a ? ' (실투)' : ''}`).join(' · ')}</div>` : ''}</div>`).join('');
    return `<h4 class="x-h4">득점 상황</h4><div class="tbl-scroll">${sc}</div><h4 class="x-h4">${isP(st.me.pos) ? '내 등판' : '내 타석'} (${mine.length})</h4>${me || '<div class="small muted">오늘은 나오지 않았다</div>'}`;
  }

  // ================================================================
  // 진행 (3-2 · 4-1 [진행 ▾]): 로딩을 보여 주며 날짜를 넘긴다
  // ================================================================
  // 180차 (사용자 요청): 진행 방식은 세 가지 — 자동 / 일주일 / 지정 날짜. 답이 필요하면 어느 방식이든 멈춘다
  const MODES = {
    auto: { n: '자동', d: '군 복무 중에는 한 번에 약 반년씩. 평소에는 계약·입단·콜업·에이전트 연락, 답이 필요한 메일이 오거나 내 경기 날이 되면 멈춘다' },
    week: { n: '일주일', d: '7일을 한 번에. 내 경기는 계획대로 바로 처리하고, 계약·콜업·에이전트 연락이 오면 멈춘다' },
    date: { n: '지정 날짜', d: '고른 날짜까지. 내 경기는 계획대로 바로 처리하고, 계약·콜업·에이전트 연락이 오면 멈춘다' },
  };
  function loading(on, date) {
    let el = document.getElementById('l-load');
    if (!on) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'l-load'; el.className = 'l-load'; el.innerHTML = '<div class="l-load-box"><div class="l-ball">⚾</div><b>진행 중…</b><div class="l-load-d"></div><div class="l-load-bar"><i></i></div></div>'; document.body.appendChild(el); }
    el.querySelector('.l-load-d').textContent = date ? dTxt(date) : '';
  }
  // 빌드 98 (사용자 요청): 계약 · 입단 · 콜업 · 합격 · 에이전트 연락은 답이 필요 없어도 멈춰서 바로 보게 한다
  const STOP_T = /콜업|퓨처스로 내려|개막 배치|정식 선수 등록|합격|발탁|입단|입대|전역|재계약|계약 제안/;
  const stopMail = m => isNeed(m) || m.cat === '중요' || /에이전트/.test(m.from || '') || (!/^(리그|브리핑|사람|가을야구|기록)$/.test(m.cat || '') && STOP_T.test(m.title));
  function runProgress(mode) {
    const st = load(); if (!st || UI.busy || st.phase === 'retired') return;
    if (UI.saveFail && !save()) { rerender(); return; }   // 25-3 저장 실패 → 진행을 멈추고 같은 지점에서 다시 시도
    if (needOpen(st)) { UI.tab = 'home'; UI.mf = 'all'; UI.page = null; UI.art = null; rerender(); window.scrollTo(0, 0); return; }
    if (st.drHold) { draftClick(st, 'l-draft', 'live|' + st.drHold.y); save(); rerender(); window.scrollTo(0, 0); return; }   // 내가 참가한 지명식부터 본다
    if (paceFast(st) && mode === "game") mode = "mine";
    const svcRun = mode === 'auto' && inSvc(st);   // 빌드 98 (사용자 요청): 복무 중 자동은 한 번에 약 반년, 전역하는 날 멈춘다
    const auto = mode === "auto" && !svcRun, fastA = auto && paceFast(st), seen0 = new Set(st.mail.map(m => m.id)), aw0 = (st.awPend || []).length;   // 173차 자동: 새 중요 메일·답이 필요한 메일·내 경기 날에서 멈춘다
    const mEnd = mode === "week" ? addDays(st.date, 7) : svcRun ? addDays(st.date, 182) : null;
    const newImp = () => { if ((st.awPend || []).length > aw0) return true; for (const m of st.mail) if (!m.lu && !seen0.has(m.id)) { if (stopMail(m)) return true; seen0.add(m.id); } return false; };   // 36-1 빠른 시즌: 경기를 열지 않고 저장 계획으로 처리
    const stopGame = paceFast(st) ? false : mode === "day" || mode === "game" || mode === "mine" || auto ? "all" : mode === 'news' ? 'imp' : false;
    const s0 = sumStart(st), lp0 = st.lastPlay;   // 다음 소식까지는 중요 경기(8-1)에서만
    UI.busy = true; UI.res = null; st.halt = false; loading(true, st.date);
    const startWk = st.wk, t0 = Date.now(), rec0 = (st.recent || [])[0]; st.newIndiv = 0; let steps = 0;
    const finish = () => {
      save();
      setTimeout(() => {
        loading(false); UI.busy = false; UI.page = null;
        const r = (st.recent || [])[0]; if (r && r !== rec0 && !st.pend) UI.res = r;   // 방금 끝난 내 경기 결과 카드
        UI.art = null; UI.mf = 'all'; UI.tab = 'home';   // 183차 (사용자 요청): 진행이 끝나면 늘 홈
        rerender(); window.scrollTo(0, 0);
        if (!(st.awPend || []).length && mode !== "day" && mode !== "game" && !auto && (!needOpen(st) || Object.keys(RUN || {}).length)) sumShow(st, s0); RUN = null;
      }, Math.max(0, 650 - (Date.now() - t0)));
    };
    const tick = () => {
      const t1 = performance.now();
      while (performance.now() - t1 < 40) {
        const r = stepDay(st, { stop: stopGame }); steps++;
        if (st.halt) { st.halt = false; UI.msg = '설정한 사건에서 멈췄다 (진행 설정)'; return finish(); }
        if (svcRun) { if (!inSvc(st) || st.date >= mEnd || needOpen(st) || st.phase === 'retired' || steps > 2000) return finish(); continue; }
        if (newImp()) return finish();
        if (mode === "week" && st.date >= mEnd) return finish();
        if (auto && !fastA && r === true && st.phase === "pro" && st.lvl === "fut") return finish();
        if (fastA && st.lastPlay !== lp0) return finish();
        if (mode === "mine" && r === "game") { if (probeMine()) { save(); loading(false); UI.busy = false; UI.page = 'game'; rerender(); window.scrollTo(0, 0); return; } continue; }
        if (mode === 'mine' && st.lastPlay !== lp0) return finish();
        if (mode === 'mine' && dayDiff(s0.date, st.date) >= 30) { UI.msg = '30일 동안 출전하지 못했다. 감독실에서 요청해 보자.'; return finish(); }
        if (mode === 'date' && UI.target && st.date >= UI.target) return finish();
        if (r === 'stop' || r === 'game' || needOpen(st) || st.phase === 'retired') return finish();
        if (mode === 'day' && r === true) return finish();
        if (mode === 'game' && r === true && st.phase === 'pro' && st.lvl === 'fut') return finish();   // 퓨처스 경기는 하루씩 결과만
        if (mode === 'news' && st.newIndiv) return finish();
        if (mode === 'break' && r === 'break') return finish();
        if (mode === 'season' && st.phase === 'pro' && st.lg.cur.phase !== 'reg') return finish();
        if (steps > 2000) return finish();
      }
      loading(true, st.date); setTimeout(tick, 0);
    };
    setTimeout(tick, 80);
  }
  function skipToday() { const st = load(); if (!st || !st.pend) return; if (lvHas(st) && liveStart(true)) { liveEnd(UI.live); UI.live = null; UI.page = null; UI.art = null; UI.tab = 'home'; UI.res = (st.recent || [])[0] || null; UI.msg = "하던 경기를 이어서 끝까지 넘겼다"; rerender(); window.scrollTo(0, 0); return; } st.pend.skip = true; runProgress('day'); }

  // ================================================================
  // 화면 (37장 베타 모드 UI): 상단 날짜 · [▶ 진행 ▾] · 하단 탭 5개 (홈 / 소식함 / 일정 / 리그 / 내 선수)
  // ================================================================
  const UI = { tab: 'home', mode: "auto", page: null, art: null, room: null, rt: 0, mf: 'all', unread: false, calM: null, sel: null, live: null, busy: false, msg: '', res: null, c: null, ptab: 'season', gsub: 'inv' };
  const rerender = () => G().render();
  const teamColor = st => st.lg ? G().TEAMCOLOR(st.lg.my) || '#3d4a5c' : '#2f5d3a';
  // 180차 (사용자 요청): 화면 글 다듬기 — 영어 기록 이름은 한국어로 (OPS·OPS+·wRC+·WAR만 그대로), 기획서 절 번호·개발 표시는 화면에서 뺀다
  const KO_ST = [['K-BB%', '삼진−볼넷 비율'], ['K/BB', '삼진/볼넷'], ['BB/K', '볼넷/삼진'], ['HR/9', '9이닝당 홈런'], ['BB/9', '9이닝당 볼넷'], ['K/9', '9이닝당 삼진'], ['ERA+', '조정 평균자책'], ['ERA', '평균자책'], ['WHIP', '이닝당 출루'], ['FIP', '수비무관 자책'], ['BABIP', '인플레이 타율'], ['ISO', '순장타율'], ['wOBA', '가중출루율'], ['AVG', '타율'], ['OBP', '출루율'], ['SLG', '장타율']];
  const KO_RX = new RegExp('(^|[>\\s(·])(' + KO_ST.map(x => x[0].replace(/[+/%]/g, '\\$&')).join('|') + ')(?=[\\s<)·:,]|$)', 'g'), KO_MAP = Object.fromEntries(KO_ST);
  // 조사: '삼성이(가)' → '삼성이', '구자욱(OVR 83)이(가)' → '구자욱(OVR 83)이' (괄호·태그는 건너뛰고 앞 글자의 받침을 본다)
  const JO_RX = /([^\s<>()])((?: ?\([^()<>]*\)|<\/?[a-z][^>]*>|['"’”」])*)(이\(가\)|을\(를\)|은\(는\)|과\(와\)|와\(과\)|\(으\)로)/g, JO = { '이(가)': ['이', '가'], '을(를)': ['을', '를'], '은(는)': ['은', '는'], '과(와)': ['과', '와'], '와(과)': ['과', '와'], '(으)로': ['으로', '로'] };
  const joFix = s => String(s).replace(JO_RX, (a, c, x, j) => { const n = c.charCodeAt(0), f = n >= 0xAC00 && n <= 0xD7A3 ? (n - 0xAC00) % 28 : /[036MNmn]/.test(c) ? 1 : /[178LRlr]/.test(c) ? 8 : 0; return c + x + JO[j][f && !(j === '(으)로' && f === 8) ? 0 : 1]; });
  const koTxt = s => joFix(s).replace(KO_RX, (a, b, k) => b + KO_MAP[k]).replace(/ ?\[기본값[^\]<]*\]/g, '').replace(/(<h3[^>]*>[^<]*?) \((?:S\d+|\d+-\d+|\d+장)\)/g, '$1');
  const view = v => koTxt(view0(v));
  function view0(v) {
    const st = load();
    if (v === 'l-create' || !st) return viewCreate();
    if (st.phase === 'retired') return viewRetired(st);
    if (UI.page === 'game' && UI.live) return viewGame(st, UI.live);
    if (UI.page === 'plan') return viewPlan(st);
    if (UI.page === 'draft') return viewDraft(st);
    if (UI.page === 'awc') return viewAwc(st);
    if (UI.page === 'lfa') return viewLfa(st);
    if (UI.page === 'asg') return viewAsg(st);
    if (UI.page === "team") return viewTeam(st);
    if (UI.page === 'fa') return viewFA(st);
    if (UI.page === 'review') return viewReview(st);
    if (UI.art) return viewArticle(st);
    const T9 = { game: tabGame, cal: s => kboSeg() + tabCal(s), league: s => kboSeg() + tabLeague(s), me: tabMe, train: tabTrain, set: tabSet, mgr: tabMgr, agent: tabAgent, shop: tabShop };
    const body = (T9[UI.tab] || tabHome)(st);
    return `<div class="l-wrap">${topBar(st)}${progBar(st)}${UI.msg ? `<div class="panel x-msg small">${esc(UI.msg)}</div>` : ''}${(UI.msg = '', '')}${body}</div>${bottomTabs(st)}`;
  }
  function topBar(st) {
    return `<div class="l-top"><button class="l-back" data-act="home">‹ 골글</button><b class="l-brand">골글 인생모드</b><span class="spacer"></span><button class="l-date" data-act="l-tab" data-v="cal">${st.date ? `${mdTxt(st.date)} (${WD[toD(st.date).getUTCDay()]})` : ''} ▾</button></div>`;
  }
  function progBar(st) {
    const need = needOpen(st), L = UI.live && !UI.live.end ? UI.live : null;
    let main;
    if (need) main = `<button class="btn go l-play" data-act="l-need">✉ 답할 연락 ${st.mail.filter(isNeed).length}건 — 답해야 진행된다</button>`;
    else if (st.drHold) main = `<button class="btn go l-play" data-act="l-run">📣 신인 드래프트 지명식 보기</button>`;
    else if (L) main = `<button class="btn go l-play" data-act="l-live-open">▶ 경기 이어서</button>`;
    else if (st.pend) main = `<button class="btn go l-play" data-act="l-live">${lvHas(st) ? "▶ 하던 경기 이어서" : "▶ 경기 시작"}</button><button class="btn l-skip" data-act="l-skip">경기 스킵</button>`;
    else main = `<button class="btn go l-play" data-act="l-run">▶ 진행 <span class="l-play-m">${inSvc(st) && UI.mode === 'auto' ? (dayDiff(st.date, st.svc.until) <= 182 ? '전역까지' : '약 반년') : MODES[UI.mode].n}</span></button>`;
    return `<div class="l-prog">${main}<button class="btn l-mode" data-act="l-modes" ${need ? 'disabled' : ''}>▾</button></div>`;
  }
  // 180차 (사용자 요청): 하단 메뉴 — 홈 / 경기준비 / 일정 / 리그 / 내 선수 / 설정 / 감독실 / 에이전트 / 상점
  // 184차 (사용자 요청): 일정은 KBO 메뉴 안으로(리그 / 일정), 성장·특성은 훈련실 메뉴로
  const kboSeg = () => `<div class="seg l-kseg">${[['league', '🏆 리그'], ['cal', '📅 일정']].map(([k, t]) => `<button class="${UI.tab === k ? 'on' : ''}" data-act="l-tab" data-v="${k}">${t}</button>`).join('')}</div>`;
  const TABS9 = [['home', '🏠', '홈'], ['game', '⚾', '경기준비'], ['league', '🏆', 'KBO'], ['me', '🧢', '내 선수'], ['train', '🏋️', '훈련실'], ['mgr', '🧔', '감독실'], ['agent', '💼', '에이전트'], ['shop', '🛒', '상점'], ['set', '⚙️', '설정']];
  function bottomTabs(st) {
    const nd = st.mail.filter(isNeed).length, un = st.mail.filter(m => !m.read).length;
    return `<nav class="l-tabs l-tabs9">${TABS9.map(([k, i, n]) => `<button class="${(UI.tab === 'cal' ? 'league' : UI.tab) === k && !UI.art ? 'on' : ''}" data-act="l-tab" data-v="${k}"><span>${i}</span>${n}${k === 'home' && (nd || un) ? `<em class="${nd ? '' : 'soft'}">${(nd || un) > 99 ? '99+' : nd || un}</em>` : k === 'game' && st.pend ? '<em>!</em>' : ''}</button>`).join('')}</nav>`;
  }
  function modeSheet() {
    G().$modal.innerHTML = `<div class="overlay" data-act="l-close"><div class="sheet l-sheet"><h3>진행 방식</h3>${Object.entries(MODES).map(([k, m]) => `<button class="l-mrow${UI.mode === k ? ' on' : ''}" data-act="l-mode" data-v="${k}"><b>${m.n}</b><span class="tiny muted">${m.d}</span></button>`).join('')}<div class="row" style="margin-top:6px;gap:6px"><input id="l-tdate" class="inp" type="date" value="${UI.target || addDays(load().date, 14)}" min="${addDays(load().date, 1)}"><span class="tiny muted">지정 날짜</span></div><div class="tiny muted" style="margin-top:8px">답이 필요한 연락이 오면 어느 방식이든 멈춘다.</div><button class="btn block" data-act="l-close" style="margin-top:10px">닫기</button></div></div>`;
  }

  // ---------- 공통 계산 ----------
  function seasonStat(st) {
    if (st.phase === 'hs') return { s: st.hs.stat, lv: `${gradeTxt(st)} ${st.hs.year}` };
    const c = st.lg.cur, k = c.stats.ME, f = c.fut && c.fut.stats.ME;
    if (k && (k.b.G || k.p.G)) return { s: k, lv: `${st.lg.year} 1군` };
    return { s: f || T.emptyStat(), lv: `${st.lg.year} 퓨처스` };
  }
  const opsOf = b => { const obp = (b.H + b.BB) / Math.max(1, b.AB + b.BB), slg = (b.H + b.D + 2 * b.T + 3 * b.HR) / Math.max(1, b.AB); return b.AB ? (obp + slg).toFixed(3).replace(/^0/, '') : '-'; };
  // 173차 (사용자 요청): 홈·내 선수 카드 기록을 커리어 모드 시즌 결산처럼 칸으로 한꺼번에
  function recBoxes(s, lv) {
    const b = s.b, p = s.p, bx = (v, k) => `<div><b>${v}</b><span>${k}</span></div>`, f2 = x => x.toFixed(2), ip = o => ipTxt(o);
    const obp = (b.H + b.BB) / Math.max(1, b.AB + b.BB), slg = (b.H + b.D + 2 * b.T + 3 * b.HR) / Math.max(1, b.AB);
    const r3 = x => x.toFixed(3).replace(/^0/, "");   // 177차 (사용자 요청): 위 타율·경기·안타·홈런·타점·타석 / 아래 출루율·장타율·득점·볼넷·삼진·도루
    const bat = b.PA ? `<div class="statline six">${bx(avg3(b.H, b.AB), "타율")}${bx(b.G || 0, "경기")}${bx(b.H, "안타")}${bx(b.HR, "홈런")}${bx(b.RBI, "타점")}${bx(b.PA, "타석")}</div><div class="statline six" style="margin-top:4px">${bx(r3(obp), "출루율")}${bx(r3(slg), "장타율")}${bx(b.R || 0, "득점")}${bx(b.BB, "볼넷")}${bx(b.K, "삼진")}${bx(b.SB || 0, "도루")}</div>` : "";
    const pit = p.outs || p.G ? `<div class="statline six">${bx(ip(p.outs), "이닝")}${bx(p.outs ? f2(p.ER * 27 / p.outs) : "-", "ERA")}${bx(`${p.W || 0}-${p.L || 0}`, "승-패")}${bx(p.HLD || 0, "홀드")}${bx(p.SV || 0, "세이브")}${bx(p.K || 0, "탈삼진")}</div><div class="statline six" style="margin-top:4px">${bx(p.G || 0, "경기")}${bx(p.GS || 0, "선발")}${bx(p.H || 0, "피안타")}${bx(p.BB || 0, "볼넷")}${bx(p.HR || 0, "피홈런")}${bx(p.outs ? f2((p.H + p.BB) * 3 / p.outs) : "-", "WHIP")}</div>` : "";
    const two = bat && pit, lab = t => two ? `<div class="tiny muted" style="margin:6px 0 4px">${t}</div>` : "";
    return `<div class="l-recbox">${lv ? `<div class="tiny muted" style="margin-bottom:4px">${esc(lv)}</div>` : ""}${bat || pit ? lab("타격") + bat + lab("투구") + pit : `<div class="small muted">아직 기록 없음</div>`}</div>`;
  }
  function statCells(st) {
    if (st) {
      const { s, lv } = seasonStat(st), has = x => x && ((x.b && x.b.PA) || (x.p && (x.p.outs || x.p.G)));
      if (!has(s)) { const h = st.hist[st.hist.length - 1], hs = h && (has(h.k) ? h.k : has(h.f) ? h.f : has(h.s) ? h.s : null); if (hs) return recBoxes(hs, `지난 시즌 · ${h.year} ${h.lv}${h.k === hs || h.s === hs ? "" : " (퓨처스)"}`); }   // 시즌 전에는 지난 시즌 기록
      return recBoxes(s, lv);
    }
    const { s } = seasonStat(st), b = s.b, p = s.p;
    const cells = isP(st.me.pos)
      ? [['ERA', p.outs ? (p.ER * 27 / p.outs).toFixed(2) : '-'], ['승', p.W], ['탈삼진', p.K], ['이닝', ipTxt(p.outs)]]
      : [['타율', avg3(b.H, b.AB)], ['홈런', b.HR], ['타점', b.RBI], ['OPS', opsOf(b)]];
    return `<div class="l-cells">${cells.map(([k, v]) => `<div><span>${k}</span><b class="num">${v}</b></div>`).join('')}</div>`;
  }
  // 이번 시즌 내 팀 일정 [{date, opp, home, label, d}]
  function schedList(st) {
    if (st.phase === 'hs') return hsSchedList(st);
    const lg = st.lg, my = lg.my, out = [];
    lg.cur.sched.forEach((games, d) => { const m = games.find(x => x[0] === my || x[1] === my); if (!m) return; out.push({ date: gdYmd(lg, lg.year, d), opp: tName(st, m[0] === my ? m[1] : m[0]), home: m[1] === my, label: '정규시즌', d }); });
    return out;
  }
  const timeOf = (st, date) => { if (st.phase === 'hs') return '10:00'; const w = toD(date).getUTCDay(); return w === 0 ? '14:00' : w === 6 ? '17:00' : '18:30'; };
  // 감독이 보는 내 역할 (장기 보직) — 9-2: 홈 '감독이 보는 역할'
  function roleTxt(st) {
    const me = st.me;
    if (st.phase === 'pro' && st.lvl !== 'kbo') return '퓨처스 · 1군 콜업 대기';
    if (st.grant) return `${POS_KO[st.grant.pos]} ${st.grant.part ? '부분 기용' : isP(st.grant.pos) ? (st.grant.pos === 'SP' ? '선발 로테이션' : '필승조') : '주전'}`;
    const c = compare(st, slotOf(me.pos));
    return (st.useK && st.useK.pos === slotOf(me.pos) ? st.useK.on : c.diff >= 0) ? `${POS_KO[me.pos]} ${isP(me.pos) ? (me.pos === 'SP' ? '선발 로테이션' : '필승조') : '주전'}` : `${POS_KO[me.pos]} 백업 (경쟁자 ${c.riv ? c.riv.name : '-'}에게 ${ivGap(c.diff)})`;
  }
  const trialChip = st => st.trial ? `${POS_KO[st.trial.pos]} 시험 ${st.trial.done.length}/${st.trial.n}${st.trial.prep && !trialReady(st) ? ' (훈련 먼저)' : ''}` : '';
  const fOf = m => m.need ? 'p' : (m.cat === '시상' || /우승|🏆|🏅/.test(m.title)) ? 'a' : m.cat === '기록' ? 'e' : (m.cat === '리그' || m.cat === '가을야구' || m.cat === '브리핑') ? 'l' : 'p';
  const MF = [['all', '전체'], ['need', '답변 필요'], ['p', '개인 연락'], ['l', '리그 소식'], ['e', '이벤트'], ['a', '우승·수상']];
  const FIC = { p: ['✉', '#e9eef8'], l: ['⚾', '#eef3e6'], e: ['★', '#fff3d6'], a: ['🏆', '#fde7df'] };

  // ---------- 홈 (S05 · 37-4) ----------
  function profileCard(st, lite) {
    const me = st.me, sub = st.phase === 'hs' ? `${schName(st)} · ${gradeTxt(st)}` : `${tName(st, st.lg.my)} · ${inSvc(st) ? (st.svc.kind === 'sangmu' ? '상무' : '군 복무') : st.lvl === 'kbo' ? '1군' : '퓨처스'} · 프로 ${st.proYear}년 차`;
    const sv = inSvc(st) ? st.svc : null, today = sv ? `🎖 ${sv.kind === 'sangmu' ? '상무' : '현역'} 복무 중 · ${svcRank(st)}` : st.pend ? st.pend.role : '오늘 경기 없음';
    return `<div class="l-prof" style="--team:${esc(teamColor(st))}">
      <div class="l-prof-top"><canvas class="l-av" width="16" height="16" data-av="${me.avatar}" data-color="${esc(teamColor(st))}"></canvas>
        <div class="l-prof-n"><b>${esc(me.name)}</b> <span>#${me.num}</span><div>${esc(sub)}</div><div>${posKo(me)} · ${kAge(me.age)}세 · ${me.bats === 'L' ? '좌타' : '우타'}${isP(me.pos) ? `·${me.throws === 'L' ? '좌투' : '우투'}` : ''}</div></div>
        <div class="l-prof-o"><span>OVR</span><b class="num">${ovrD(me)}</b><i class="l-fat">피로도 ${Math.round(st.tr ? st.tr.fat || 0 : 0)}</i></div></div>${lite ? '</div>' : `
      <div class="l-chips"><span class="l-chip">${esc(today)}</span>${st.svc ? `<span class="l-chip">${sv ? `${dTxt(sv.until)} 전역 · D-${Math.max(0, dayDiff(st.date, sv.until))}` : `${mdTxt(st.svc.from)} 입대 예정`}</span>` : ''}${st.trial ? `<span class="l-chip">${trialChip(st)}</span>` : ''}<span class="l-chip ghost" data-act="l-tab" data-v="me">시즌 기록 ›</span></div>
      ${statCells(st)}</div>`}`;
  }
  function statusLines(st) {
    const reg = st.phase === 'hs' ? '고교 엔트리' : st.inj ? `부상 (${st.inj.part} · ${mdTxt(st.inj.back)} 복귀)` : st.svc && st.date >= st.svc.from ? (st.svc.kind === 'sangmu' ? '상무 (퓨처스)' : '군 복무') : st.lvl === 'kbo' ? '1군 등록' : '퓨처스(2군)';
    const fat = st.tr ? st.tr.fat : 0;
    return `<div class="panel l-status"><div><span>등록</span><b>${reg}</b></div><div><span>감독이 보는 역할</span><b>${esc(roleTxt(st))}</b></div><div><span>오늘 기용</span><b>${esc(st.pend ? st.pend.role : '경기 없음')}</b>${st.pend && st.pend.why ? `<i class="tiny muted">${esc(st.pend.why)}</i>` : ''}</div><div><span>몸 상태</span><b>피로 ${fat}${fat > 60 ? ' ⚠' : ''}</b></div>${st.phase === 'pro' ? `<div><span>연봉 · 자금</span><b>${wonTxt(st.salary)} · ${wonTxt(st.money)}</b></div>` : ''}</div>`;
  }
  function gameCard(st) {
    const p = st.pend; if (!p) return '';
    return `<div class="panel l-today"><div class="l-today-h"><span class="l-chip red">오늘 경기</span><span class="tiny muted">${dTxt(p.date)} · ${timeOf(st, p.date)}</span></div>
      <div class="l-vs"><b>${tmBtn(st, p.a)}</b><span>vs</span><b>${tmBtn(st, p.h)}</b></div><div class="small" style="text-align:center">${esc(p.title)} · 나: <b>${esc(p.role)}</b></div>
      <div class="row" style="margin-top:10px"><button class="btn go" style="flex:2" data-act="l-live">${lvHas(st) ? "▶ 하던 경기 이어서" : "내 타석으로 ▶ 경기 하기"}</button><button class="btn" style="flex:1" data-act="l-skip">경기 스킵</button></div>
      <button class="l-link" data-act="l-pg" data-v="plan">📋 경기 계획 · 상대 분석 ›</button></div>`;
  }
  function resultCard(st) {
    const r = UI.res; if (!r) return '';
    const i = (st.recent || []).indexOf(r);
    return `<div class="panel l-res"><div class="row"><span class="l-badge ${r.res || ''}">${{ W: '승', L: '패', T: '무' }[r.res] || '·'}</span><b>${esc(r.lv)} vs ${esc(r.opp)}</b>${r.sc ? `<b class="num">${r.sc[0]} : ${r.sc[1]}</b>` : ''}<span class="spacer"></span>${r.box ? `<button class="btn small" data-act="l-box" data-v="${i}">박스스코어</button>` : ''}${st.review && st.review.date === r.date ? `<button class="btn small" data-act="l-pg" data-v="review">복기 ›</button>` : ''}</div><div class="small" style="margin-top:4px">내 기록: ${esc(r.line || '')}</div></div>`;
  }
  // ---------- 방 픽셀 일러스트 (37-2 · 37-7): 방 그림 160×64, 아이콘 32×32. 한 번 그려 두고 재사용한다 ----------
  const PXA = {};
  function pxArt(kind, col) {
    const key = kind + '|' + (col || ''); if (PXA[key]) return PXA[key];
    const icon = kind === 'coin', W = icon ? 32 : 160, H = icon ? 32 : 64, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), R = (x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
    const man = (x, y, cap, coat, tie) => {   // 사람 (가슴 위만, 책상 뒤): 모자/머리 · 얼굴 · 옷
      if (cap) { R(x + 1, y, 8, 3, cap); R(x, y + 2, 11, 1, cap); } else R(x + 1, y, 8, 3, '#2a1d14');
      R(x + 2, y + 3, 6, 5, '#f2c9a0'); R(x + 3, y + 5, 1, 1, '#1f2937'); R(x + 6, y + 5, 1, 1, '#1f2937');
      R(x - 1, y + 8, 12, 9, coat); if (tie) { R(x + 4, y + 8, 2, 2, '#ffffff'); R(x + 4, y + 9, 2, 6, tie); }
    };
    if (kind === 'mgr') {   // 감독실: 창밖 야간 조명 · 라인업 화이트보드 · 트로피 · 책상 뒤 감독
      R(0, 0, W, 46, '#22324d'); for (let x = 0; x < W; x += 8) R(x, 0, 1, 46, '#26385a');
      R(0, 46, W, 18, '#6b4a2f'); for (let x = 0; x < W; x += 12) R(x, 46, 1, 18, '#5a3d26');
      R(8, 6, 40, 26, '#0b1530'); R(8, 6, 40, 1, '#c8b28a'); R(8, 31, 40, 1, '#c8b28a'); R(27, 6, 1, 26, '#c8b28a');   // 창문
      R(11, 22, 14, 9, '#1e7a3a'); R(29, 22, 18, 9, '#1e7a3a'); [[13, 10], [40, 9]].forEach(([x, y]) => { R(x, y, 6, 3, '#fff7c2'); R(x + 2, y + 3, 2, 8, '#9ca3af'); });
      R(112, 6, 40, 26, '#f8fafc'); R(112, 6, 40, 1, '#9ca3af'); R(111, 6, 1, 27, '#9ca3af'); R(152, 6, 1, 27, '#9ca3af');   // 화이트보드
      c.strokeStyle = '#2563eb'; c.lineWidth = 1; c.beginPath(); c.moveTo(124, 26); c.lineTo(132, 18); c.lineTo(140, 26); c.lineTo(132, 33 - 1); c.closePath(); c.stroke();
      for (let i = 0; i < 4; i++) R(115, 9 + i * 4, 6 + (i % 2) * 3, 1, '#b91c1c'); R(142, 10, 7, 1, '#1f2937'); R(142, 14, 5, 1, '#1f2937');
      R(58, 10, 18, 2, '#5a3d26'); R(62, 4, 4, 6, '#facc15'); R(61, 3, 6, 2, '#fde047'); R(70, 6, 3, 4, '#d1d5db');   // 선반 · 트로피
      R(86, 8, 10, 10, '#f8fafc'); R(86, 8, 10, 1, '#1f2937'); R(90, 10, 1, 4, '#1f2937'); R(90, 13, 3, 1, '#1f2937');   // 시계
      man(74, 26, col || '#1d4ed8', col || '#1d4ed8');
      R(44, 42, 76, 4, '#8b5e34'); R(48, 46, 68, 12, '#7a5230'); R(46, 46, 2, 14, '#5a3d26'); R(116, 46, 2, 14, '#5a3d26');   // 책상
      R(56, 39, 12, 3, '#f8fafc'); R(58, 38, 10, 1, '#e5e7eb'); R(98, 37, 6, 5, '#e5e7eb'); R(99, 36, 4, 1, '#9ca3af');   // 서류 · 커피
    } else if (kind === 'train') {   // 훈련실: 배팅 티 · 피칭 머신 · 웨이트 랙 (기구 셋)
      R(0, 0, W, 44, '#2e5d3a'); for (let y = 4; y < 44; y += 6) R(0, y, W, 1, '#2a5534');
      R(0, 44, W, 20, '#374151'); for (let x = 0; x < W; x += 16) R(x, 44, 1, 20, '#2f3845');
      R(0, 2, W, 1, '#1f2937'); for (let x = 4; x < 56; x += 5) R(x, 2, 1, 40, 'rgba(229,231,235,.25)');   // 배팅 케이지 그물
      R(24, 34, 2, 16, '#111827'); R(20, 50, 10, 2, '#111827'); R(23, 31, 4, 3, '#f8fafc'); R(24, 32, 1, 1, '#c4352b');   // 배팅 티 + 공
      R(32, 20, 2, 26, '#a16207'); R(31, 18, 4, 4, '#ca8a04');   // 세워 둔 배트
      R(66, 30, 22, 12, '#1d4ed8'); R(70, 26, 14, 4, '#1e40af'); R(84, 33, 6, 3, '#111827'); R(70, 42, 2, 9, '#111827'); R(82, 42, 2, 9, '#111827');   // 피칭 머신
      R(70, 28, 4, 4, '#e5e7eb'); R(80, 28, 4, 4, '#e5e7eb'); R(60, 46, 10, 5, '#a16207'); for (let i = 0; i < 3; i++) R(61 + i * 3, 44, 2, 2, '#f8fafc');   // 공 바구니
      R(108, 14, 2, 38, '#9ca3af'); R(146, 14, 2, 38, '#9ca3af'); R(106, 50, 44, 2, '#6b7280');   // 랙
      for (let i = 0; i < 3; i++) { const y = 22 + i * 10; R(110, y, 36, 1, '#d1d5db'); R(112, y - 3, 4, 7, '#111827'); R(140, y - 3, 4, 7, '#111827'); }
      R(100, 8, 56, 4, '#b91c1c'); R(118, 9, 3, 2, '#ffffff'); R(121, 9.5, 14, 1, '#ffffff'); R(135, 9, 3, 2, '#ffffff');   // 덤벨 표시
    } else if (kind === 'agent') {   // 에이전트: 도시 창 · 계약서와 펜 · 서류 가방 · 화분 · 정장 에이전트
      R(0, 0, W, 46, '#e7dcc8'); R(0, 46, W, 18, '#3b3f4a');
      R(96, 5, 56, 30, '#9cc3e6'); R(96, 5, 56, 1, '#6b7280'); R(123, 5, 1, 30, '#6b7280');   // 창
      [[98, 18, 8], [107, 12, 7], [115, 22, 7], [125, 15, 9], [135, 20, 6], [142, 10, 9]].forEach(([x, y, w]) => { R(x, y, w, 35 - y, '#4b5b74'); for (let yy = y + 2; yy < 33; yy += 4) for (let xx = x + 1; xx < x + w - 1; xx += 3) R(xx, yy, 1, 2, '#fde68a'); });
      R(8, 8, 22, 16, '#7c5a3a'); R(10, 10, 18, 12, '#f8fafc'); R(12, 13, 10, 1, '#111827'); R(12, 16, 13, 1, '#9ca3af'); R(12, 19, 8, 1, '#9ca3af');   // 액자 (계약 축하 기사)
      R(8, 30, 8, 12, '#a16207'); R(6, 22, 12, 9, '#15803d'); R(9, 19, 6, 4, '#16a34a');   // 화분
      man(68, 24, null, '#1f2937', '#b91c1c');
      R(36, 40, 92, 4, '#5b4636'); R(40, 44, 84, 14, '#4a3a2c');   // 책상
      R(52, 35, 22, 6, '#f8fafc'); R(54, 37, 16, 1, '#9ca3af'); R(54, 39, 10, 1, '#9ca3af'); R(66, 38, 6, 1, '#1d4ed8'); R(76, 37, 9, 1, '#111827');   // 계약서 · 펜
      R(100, 33, 18, 8, '#7c2d12'); R(106, 31, 6, 2, '#451a03'); R(108, 36, 2, 2, '#facc15');   // 서류 가방
    } else if (kind === 'draft') {   // 180차 지명식장: 커튼 · 큰 화면(위에 글자를 얹는다) · 구단 테이블
      R(0, 0, W, 64, '#141c33'); for (let x = 0; x < 14; x += 3) { R(x, 0, 2, 50, '#7f1d1d'); R(W - 2 - x, 0, 2, 50, '#7f1d1d'); }
      R(16, 2, 128, 40, '#0b1226'); R(16, 2, 128, 1, '#facc15'); R(16, 41, 128, 1, '#facc15'); R(16, 2, 1, 40, '#facc15'); R(143, 2, 1, 40, '#facc15');
      R(0, 48, W, 16, '#3b2a1c'); R(0, 47, W, 1, '#a16207');
      for (let i = 0; i < 10; i++) { const x = 1 + i * 16; R(x + 4, 45, 5, 3, i % 3 ? '#2a1d14' : '#4b3621'); R(x + 4, 48, 5, 3, '#f2c9a0'); R(x + 2, 51, 9, 4, ['#111827', '#1e3a8a', '#7f1d1d', '#374151'][i % 4]); R(x, 55, 14, 1, '#e5e7eb'); R(x, 56, 14, 8, ['#c4122f', '#1d4ed8', '#111827', '#ea580c', '#0f766e', '#7c2d12', '#be123c', '#1e40af', '#b45309', '#334155'][i]); R(x + 4, 59, 6, 2, '#ffffff'); }
    } else if (kind === 'drtable') {   // 내 자리: 테이블 · 정장 입은 나와 가족 · 이름표 · 물컵
      R(0, 0, W, 64, '#1b2440'); for (let x = 0; x < W; x += 20) { R(x + 4, 4, 12, 22, '#232f55'); R(x + 8, 2, 4, 2, '#fde68a'); }
      R(0, 44, W, 20, '#4a2b2b'); R(60, 8, 38, 36, 'rgba(250,204,21,.12)'); man(38, 25, null, '#6b7280', null); man(112, 25, null, '#7c3aed', null); man(74, 22, null, '#111827', col || '#b91c1c'); R(73, 39, 12, 4, '#111827');
      R(22, 42, 116, 3, '#f8fafc'); R(26, 45, 108, 12, '#e5e7eb'); for (let x = 30; x < 132; x += 8) R(x, 45, 1, 12, '#cbd5e1');
      R(90, 37, 18, 5, '#fef3c7'); R(90, 37, 18, 1, '#a16207'); R(93, 39, 12, 1, '#1f2937'); R(58, 37, 4, 5, '#bae6fd'); R(126, 37, 4, 5, '#bae6fd');
    } else if (kind === 'money') {   // 자금: 금고 · 지폐 묶음 · 동전 더미
      R(0, 0, W, 46, '#1f2a3d'); for (let x = 0; x < W; x += 10) R(x, 0, 1, 46, '#243149'); R(0, 46, W, 18, '#3a2f25');
      R(14, 10, 40, 40, '#6b7280'); R(16, 12, 36, 36, '#4b5563'); R(30, 24, 10, 10, '#9ca3af'); R(34, 28, 2, 2, '#1f2937'); R(44, 20, 3, 18, '#d1d5db');   // 금고
      const bill = (x, y) => { R(x, y, 22, 8, '#15803d'); R(x + 1, y + 1, 20, 6, '#22c55e'); R(x + 9, y + 2, 4, 4, '#bbf7d0'); R(x + 10, y, 2, 8, '#f8fafc'); };
      [[66, 40], [66, 34], [70, 28], [92, 40], [92, 34]].forEach(([x, y]) => bill(x, y));
      const coin = (x, y) => { R(x, y, 8, 3, '#ca8a04'); R(x + 1, y, 6, 2, '#facc15'); };
      for (let i = 0; i < 6; i++) coin(124, 44 - i * 3); for (let i = 0; i < 4; i++) coin(134, 44 - i * 3); for (let i = 0; i < 8; i++) coin(144, 44 - i * 3);
      R(124, 10, 28, 12, '#fef3c7'); c.fillStyle = '#92400e'; c.font = 'bold 7px sans-serif'; c.fillText('₩', 134, 19);
    } else {   // coin 32×32: 동전 더미 + 지폐 (자금 아이콘)
      R(4, 18, 16, 8, '#15803d'); R(5, 19, 14, 6, '#22c55e'); R(11, 18, 2, 8, '#f8fafc');
      for (let i = 0; i < 5; i++) { R(18, 26 - i * 4, 10, 3, '#ca8a04'); R(19, 26 - i * 4, 8, 2, '#facc15'); }
      R(20, 4, 6, 6, '#facc15'); R(22, 5, 2, 4, '#92400e');
    }
    return (PXA[key] = cv.toDataURL());
  }
  const pxImg = (kind, cls, col) => { try { return `<img class="l-px ${cls || ''}" src="${pxArt(kind, col)}" alt="">`; } catch (e) { return ''; } };
  function recentCard(st) {
    const L = (st.recent || []).slice(0, 5);
    const wl = L.slice().reverse().map(r => `<i class="${r.res || ''}">${{ W: '승', L: '패', T: '무' }[r.res] || '·'}</i>`).join('');   // 왼쪽이 오래된 경기
    return `<div class="panel"><div class="row l-rh"><h3>최근 5경기 · 박스스코어</h3><span class="spacer"></span>${wl ? `<span class="l-wl" title="왼쪽이 오래된 경기, 오른쪽이 가장 최근">${wl}</span>` : ''}</div>${L.length ? L.map((r, i) => `<button class="l-rrow" data-act="l-box" data-v="${i}" ${r.box ? '' : 'disabled'}><span class="tiny muted">${mdTxt(r.date)}</span><span class="l-badge ${r.res || ''}">${{ W: '승', L: '패', T: '무' }[r.res] || '2군'}</span><b>${esc(r.opp)}</b>${r.lv === '퓨처스' ? '<span class="tiny muted">퓨처스</span>' : ''}${r.sc ? `<span class="num">${r.sc[0]}-${r.sc[1]}</span>` : ''}<span class="spacer"></span><span class="tiny">${esc((r.line || '').split(' (')[0])} ${r.box ? '›' : ''}</span></button>`).join('') : '<div class="small muted">아직 경기가 없다</div>'}</div>`;
  }

  function futNote(st) {
    if (st.phase !== 'pro' || st.lvl === 'kbo') return '';
    const c = compare(st, slotOf(st.me.pos));
    return `<div class="panel l-note small">🏟️ 퓨처스 안내: 1군 ${POS_KO[st.me.pos]} ${c.riv ? `<b>${esc(c.riv.name)}</b> — 나는 ${ivGap(c.diff)}` : '공석'} · 매주 월요일 재검토</div>`;
  }
  // 180차 (사용자 요청): 홈 = 프로필 → 답할 연락 → 소식함. 그것만
  function tabHome(st) { return `${profileCard(st)}${gmGo(st)}${resultCard(st)}${needCard(st)}${mailFeed(st)}`; }
  function gmGo(st) {   // 181차 (사용자 요청): 경기 있는 날 프로필 바로 아래
    const p = st.pend; if (!p) return '';
    return `<div class="panel l-gmgo"><div class="row"><span class="l-chip red">오늘 경기</span><b>${esc(tName(st, p.a))} vs ${esc(tName(st, p.h))}</b><span class="spacer"></span><span class="tiny muted">${timeOf(st, p.date)}</span></div><div class="small" style="margin:4px 0 8px">나: <b>${esc(p.role)}</b></div><button class="btn go block" data-act="l-tab" data-v="game">⚾ 경기 준비하러 가기</button></div>`;
  }
  // 경기준비 = 오늘 경기 → 오늘의 라인업 → 핫/콜드존 → 올해 1군 성적 (그 아래 몸 상태·기용)
  function tabGame(st) {
    if (inSvc(st) && !st.pend) return svcPanel(st);
    const nx = !st.pend && schedList(st).find(x => x.date >= st.date);
    const none = st.pend ? '' : `<div class="panel small"><h3>오늘 경기</h3><div class="muted">지금은 열린 경기가 없다. [진행]을 누르면 다음 경기 날에 라인업이 소식함으로 온다.</div>${nx ? `<div style="margin-top:6px">다음 경기: <b>${mdTxt(nx.date)} (${WD[toD(nx.date).getUTCDay()]})</b> ${esc(nx.label)} · ${nx.home ? '홈' : '원정'} vs <b>${esc(nx.opp)}</b></div>` : ''}</div>`;
    const s = st.phase === 'pro' ? st.lg.cur.stats.ME : st.hs && st.hs.stat, has = s && (s.b.PA || s.p.outs || s.p.G);
    const sea = `<div class="panel"><h3>${st.phase === 'pro' ? `${st.lg.year} 1군 시즌 성적` : `${gradeTxt(st)} 시즌 성적`}</h3>${has ? recBoxes(s, '') : `<div class="small muted">올해 ${st.phase === 'pro' ? '1군 ' : ''}기록이 아직 없다.</div>`}</div>`;
    const fq = st.phase === 'pro' && st.lvl === 'fut' ? seasonStat(st) : null, fs = fq && fq.s && fq.s !== s && (fq.s.b.PA || fq.s.p.outs || fq.s.p.G) ? `<div class="panel"><h3>${st.lg.year} ${esc(fq.lv)} 시즌 성적</h3>${recBoxes(fq.s, '')}</div>` : '';
    return `${resultCard(st)}${gameCard(st) || none}${todayLu(st)}${znPanel(st, 'season')}${fs}${sea}${statusLines(st)}${futNote(st)}`;
  }

  // ---------- 소식함 (S07 · 37-5) ----------
  function feedRow(m) {
    const f = fOf(m), [ic, bg] = FIC[f];
    const nd = isNeed(m), lab = nd ? `답변 필요${m.need && m.due ? ` · ${dueTxt(load(), m)}` : ''}` : m.need || m.repd ? '답변 완료' : (m.cat || '');
    return `<button class="l-feed${m.read ? ' read' : ''}" data-act="l-art" data-v="${m.id}"><span class="l-fic" style="background:${bg}">${ic}</span><span class="l-fmid"><span class="l-flab"><span class="${nd ? 'l-chip red' : ''}">${esc(lab)}</span>${m.from ? ` · ${esc(m.from)}` : ''}</span><span class="l-ft">${esc(m.title)}</span></span><span class="l-fr"><span class="tiny muted">${m.date ? mdTxt(m.date) : ''}</span>${m.read ? '' : '<i class="l-dot"></i>'}</span></button>`;
  }
  function mailFeed(st) {
    const un = st.mail.filter(m => !m.read).length;
    let L = st.mail.filter(m => !drSpoil(st, m) && !isNeed(m)).filter(m => UI.mf === 'all' || UI.mf === 'need' ? true : fOf(m) === UI.mf);
    if (UI.unread) L = L.filter(m => !m.read);
    return `<div class="row l-mh" style="margin-top:14px"><h2>소식함</h2><span class="l-chip">${un}</span><span class="spacer"></span><button class="l-link" data-act="l-readall">모두 읽음</button></div>
      <div class="l-mf">${MF.filter(x => x[0] !== 'need').map(([k, n]) => `<button class="${UI.mf === k ? 'on' : ''}" data-act="l-mf" data-v="${k}">${n}</button>`).join('')}</div>
      <label class="small l-unread"><input type="checkbox" data-act="l-unread" ${UI.unread ? 'checked' : ''}> 안 읽은 글만</label>
      <div class="l-feeds">${L.slice(0, 80).map(feedRow).join('') || '<div class="panel small muted">소식이 없다</div>'}</div>`;
  }
  // 180차 (사용자 요청): 고른 뒤 무엇이 바뀌었는지 바로 보여 준다. 감독 신뢰·심리는 숫자 대신 오르내림만 (29-4)
  const PSY_KO = { conf: '자신감', pres: '부담', sat: '만족도', fit: '팀 적응', feel: '실전 감각' };
  function ansSnap(st) { const t = st.phase === 'pro' && st.lvl === 'kbo' ? trustOf(st) : null, d = st.phase === 'pro' ? mgT(st, st.lg.my) : null; return { seq: st.mailSeq, tr: t ? t.v : null, conf: d ? d.conf : null, psy: Object.assign({}, (st.psy || {}).v), fan: st.fan, money: st.money || 0, credit: st.credit || 0, o: ovrD(st.me), rel: st.rel ? Object.keys(st.rel).reduce((a, k) => a + (st.rel[k].pt || 0), 0) : 0, reqs: (st.reqs || []).length, pos: st.me.pos, fat: st.tr ? st.tr.fat : 0 }; }
  function ansDone(st, m, a, lab) {
    const b = ansSnap(st), L = [], ud = (n, x, y) => { if (x == null || y == null) return; const d = y - x; if (Math.abs(d) < 0.05) return; L.push(`${n} ${d > 0 ? '▲' : '▼'}${Math.abs(d) >= 5 ? ' 크게' : ' 조금'}`); };
    ud('감독 신뢰', a.tr, b.tr); ud('감독과의 갈등', a.conf, b.conf); for (const k in PSY_KO) ud(PSY_KO[k], a.psy[k], b.psy[k]); ud('팬 관심도', a.fan, b.fan); ud('동료와의 친밀도', a.rel, b.rel); ud('피로', a.fat, b.fat);
    if (b.money !== a.money) L.push(`보유 자금 ${b.money > a.money ? '+' : '−'}${wonTxt(Math.abs(b.money - a.money))}`);
    if (Math.abs(b.credit - a.credit) >= 0.1) L.push(`크레딧 ${b.credit > a.credit ? '+' : '−'}${r2(Math.abs(b.credit - a.credit))}`);
    if (b.o !== a.o) L.push(`OVR ${a.o} → ${b.o}`); if (b.pos !== a.pos) L.push(`포지션 ${POS_KO[a.pos]} → ${POS_KO[b.pos]}`); if (b.reqs > a.reqs) L.push('감독에게 요청이 들어갔다 — 1~2일 뒤 답이 온다');
    if (m.need && m.need.kind === 'goal' && st.goal && st.goal.P) L.push(...st.goal.P.map(g => `목표: ${g.n} ${glFmt(g, g.t)}${g.u}`));
    const nw = st.mail.filter(x => x.id > a.seq && x !== m);
    m.res = { lab, L, ids: nw.map(x => x.id) }; m.read = true;
    UI.art = m.id;
  }
  function resBox(st, m) {
    const r = m.res; if (!r) return ''; const left = st.mail.filter(x => isNeed(x) && x !== m), nw = (r.ids || []).map(i => st.mail.find(x => x.id === i)).filter(Boolean);
    return `<div class="l-resbox"><b>선택 결과</b><div class="small">${r.L.length ? r.L.map(x => `<span class="l-chip">${esc(x)}</span>`).join(' ') : '당장 바뀐 수치는 없다. 이 선택은 기록에 남는다.'}</div>${nw.length ? `<div class="tiny muted" style="margin-top:6px">이어서 온 연락</div>${nw.map(feedRow).join('')}` : ''}
      <button class="btn go block" data-act="${left.length ? 'l-need' : 'l-art-back'}" style="margin-top:8px">${left.length ? `다음 답할 연락 (${left.length}건)` : '홈으로'}</button></div>`;
  }
  function viewArticle(st) {
    const m = st.mail.find(x => x.id === UI.art); if (!m) { UI.art = null; return view('l-main'); }
    if (!m.read) { m.read = true; save(); }
    const award = fOf(m) === 'a';
    const opts = m.need && !m.done ? `<div class="tiny" style="margin-top:8px">⏰ 답변 기한: ${dueTxt(st, m)} · 답할 때까지 진행이 멈춘다</div><div class="l-opts">${m.need.opts.map(([k, t], i) => `<button class="btn ${i === 0 ? 'go' : ''} block" data-act="l-ans" data-id="${m.id}" data-v="${k}">${esc(t)}</button>`).join('')}</div>` : m.done ? `<div class="l-chip" style="margin-top:10px">답변: ${esc((m.need.opts.find(o => o[0] === m.done) || [])[1] || (m.done === 'expired' ? '기한 지남 — 답하지 않음' : ''))}</div>` : '';
    const act = m.act === 'l-lfa' ? (st.lfa && st.lfa.y === m.dy ? '<button class="btn block" data-act="l-lfa">FA 시장 한눈에 보기</button>' : '')
      : m.act === 'l-asg' ? (st.as ? '<button class="btn go block" data-act="l-asg">⭐ 올스타 명단 보기</button>' : '')
      : m.act === 'l-awc' && m.dy ? `<button class="btn go block" data-act="l-awc" data-v="live|${m.dy}">▶ 시상식 처음부터 보기</button><button class="btn block" data-act="l-awc" data-v="all|${m.dy}" style="margin-top:6px">결과만 보기</button>`
      : m.act === 'l-draft' && m.dy ? `<button class="btn go block" data-act="l-draft" data-v="live|${m.dy}">▶ 지명식 처음부터 보기</button><button class="btn block" data-act="l-draft" data-v="all|${m.dy}" style="margin-top:6px">결과만 보기</button>`
      : m.act === 'l-draft' ? `<button class="btn block" data-act="l-draft">지명식 보기</button>` : m.act === 'l-fa' ? '<button class="btn go block" data-act="l-fa">FA 시장</button>' : /브리핑|순위|시즌 결산/.test(m.title) ? `<button class="btn block" data-act="l-tab" data-v="league">순위 보기</button>` : m.lu ? (st.pend ? `<button class="btn go block" data-act="l-tab" data-v="game">⚾ 경기 준비하러 가기</button>` : '') : m.cat === '구단' ? `<button class="btn block" data-act="l-room" data-v="mgr">감독실에서 대화</button>` : '';
    // 빌드 98 (사용자 요청): 목록으로 나가지 않고 여기서 소식함 전체를 넘겨 본다 (분류와 상관없이)
    const all = st.mail.filter(x => !drSpoil(st, x)), i0 = all.indexOf(m), nb = (x, t) => `<button class="btn small" data-act="l-art" data-v="${x ? x.id : ''}" ${x ? '' : 'disabled'}>${t}</button>`;
    const nav = `<div class="row l-artnav">${nb(all[i0 - 1], '‹ 이전 메일')}<span class="tiny muted num">${i0 + 1} / ${all.length}</span>${nb(all[i0 + 1], '다음 메일 ›')}</div>`;
    const k0 = Math.max(0, Math.min(i0 - 3, all.length - 30)), more = all.slice(k0, k0 + 30);
    return `<div class="l-wrap"><div class="l-top"><button class="l-back" data-act="l-art-back">‹ 목록으로</button><span class="spacer"></span></div>${nav}
      <div class="panel l-art">${award ? '<div class="l-trophy">🏆</div>' : ''}<div class="tiny muted">${m.date ? dTxt(m.date) : ''}${m.from ? ` · ${esc(m.from)}` : ''}</div><h2>${esc(m.title)}</h2><div class="l-body">${esc(m.body || '').replace(/\n/g, '<br>')}</div>${opts}${repBtns(m)}${resBox(st, m)}${act ? `<hr>${act}` : ''}</div>
      ${nav}${more.length > 1 ? `<h3 style="margin:14px 0 6px">전체 메일</h3><div class="l-feeds">${more.map(x => x === m ? feedRow(x).replace('class="l-feed', 'class="l-feed cur') : feedRow(x)).join('')}</div>` : ''}</div>${bottomTabs(st)}`;
  }

  // ---------- 일정 (S11 · 37-6): 달력 본체는 기존 골글 달력 모양 ----------
  function tabCal(st) {
    const L = schedList(st).concat(offGames(st)), E = offEvents(st), base = st.pend ? st.pend.date : st.date;
    const ym = UI.calM || base.slice(0, 7), [y, m] = ym.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1)), nd = new Date(Date.UTC(y, m, 0)).getUTCDate(), pad = first.getUTCDay();
    const cells = []; for (let i = 0; i < pad; i++) cells.push('<div class="x-cal-c empty"></div>');
    for (let d = 1; d <= nd; d++) {
      const ds = ymd(y, m, d), g = L.find(x => x.date === ds), r = st.calRes && st.calRes[ds], ev = E.find(x => x.date === ds);
      cells.push(`<div class="x-cal-c${g ? ' game' : ''}${g && g.home ? ' home' : ''}${ev ? ' l-calev' : ''}${ds === base ? ' l-now' : ''}"><span class="x-cal-n">${d}</span>${g ? `<span class="x-cal-o">${esc(g.opp.slice(0, 3))}</span><span class="x-cal-h">${g.off ? (g.label === '시범경기' ? '시범' : '연습') : g.home ? '홈' : '원정'}</span>` : ev ? `<span class="x-cal-o">${ev.ic}</span>` : ''}${r ? `<span class="x-cal-r ${r.r === 'W' ? 'w' : r.r === 'L' ? 'l' : 't'}">${r.s}</span>` : g && g.s ? `<span class="x-cal-r t">${g.s}</span>` : ''}</div>`);
    }
    const mv = n => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
    const next = L.filter(x => x.date >= base).sort((a, b) => a.date < b.date ? -1 : 1).slice(0, 5), evM = E.filter(x => x.date.slice(0, 7) === ym).sort((a, b) => a.date < b.date ? -1 : 1);
    return `<div class="panel"><div class="row"><button class="btn small" data-act="l-calm" data-v="${mv(-1)}">‹</button><b style="flex:1;text-align:center">${y}년 ${m}월</b><button class="btn small" data-act="l-calm" data-v="${mv(1)}">›</button></div>
      <div class="x-cal" style="margin-top:8px">${WD.map(w => `<div class="x-cal-w">${w}</div>`).join('')}${cells.join('')}</div>${evM.length ? `<div class="l-evl"><b class="small">이달의 일정</b>${evM.map(x => `<div class="small${x.date < base ? ' muted' : ''}">${x.ic} <b>${mdTxt(x.date)}</b> ${esc(x.n)}</div>`).join('')}</div>` : ''}</div>
      ${recentCard(st)}<div class="panel"><h3>다가오는 경기</h3>${next.length ? next.map(x => `<div class="l-hrow small"><b>${mdTxt(x.date)} (${WD[toD(x.date).getUTCDay()]}) ${timeOf(st, x.date)}</b> · ${esc(x.label)} · ${x.home ? '홈' : '원정'} vs <b>${tmBtn(st, x.opp)}</b></div>`).join('') : '<div class="small muted">남은 경기가 없다</div>'}</div>`;
  }

  // ---------- 리그 (S13 · 37-6): 순위·기록표는 기존 커리어 모드 그대로 ----------
  // ---------- 174차 (사용자 요청): 구단·학교 라인업 보기 (골든글러브 라인업 그림 + 글) · 오늘의 라인업 · 구경 바로가기 ----------
  const proLg = st => st.lg || st.plg || null;
  const SCH_COL = ['#2f5d3a', '#1d4e89', '#7a2e2e', '#5b3f8c', '#2c6e6e', '#8a5a1f', '#444f5e', '#9c2f55'];
  function luLine(s, pit) {
    if (!s) return '';
    if (pit) { const p = s.p; if (!p || !(p.G || p.outs)) return ''; return `${p.W || 0}승 ${p.L || 0}패${p.SV ? ` ${p.SV}세이브` : ''}${p.HLD ? ` ${p.HLD}홀드` : ''} · ERA ${p.outs ? (p.ER * 27 / p.outs).toFixed(2) : '-'} · ${ipTxt(p.outs)}이닝`; }
    const b = s.b; if (!b || !b.PA) return ''; return `타율 ${avg3(b.H, b.AB)} · ${b.HR}홈런 · ${b.RBI}타점${b.SB ? ` · ${b.SB}도루` : ''}`;
  }
  // 라인업 → 그림·글 공용 모양 { name, color, sub, bat[{slot,...}], sp[], next, cl, pen[], bn[] }
  function luShape(st, lu, P, statOf, ovrOf, color, pool) {   // pool: 명단 전체 — 후보 칸이 비어 있으면 라인업에 없는 타자를 능력치 순으로
    const one = (id, at) => { const p = P(id); if (!p) return null; const pit = isP(at || p.pos); return { id, me: id === 'ME', name: id === 'ME' ? st.me.name : p.name, pos: p.pos, ovr: ovrOf(p, at || p.pos), av: id === 'ME' ? st.me.avatar : (T.hash(String(id)) % 99991) + 1, color, line: luLine(statOf(id), pit) }; };
    const pen = [].concat(lu.SU || [], lu.MR || [], lu.RP || []).filter((id, i, a) => id && a.indexOf(id) === i && id !== lu.CL);
    return { bat: lu.bat.map(x => Object.assign({ slot: x.slot }, one(x.id, x.slot) || { name: '-' })), sp: (lu.sp || []).map(id => one(id, 'SP')).filter(Boolean), cl: one(lu.CL, 'RP'), pen: pen.map(id => one(id, 'RP')).filter(Boolean), bn: (() => { const L = (lu.BN || []).filter(Boolean); if (L.length || !pool) return L.map(id => one(id)).filter(Boolean); const used = new Set(lu.bat.map(x => x.id).concat(lu.sp || [], lu.CL, pen)); return pool.filter(id => !used.has(id) && P(id) && !isP(P(id).pos)).map(id => one(id)).filter(Boolean).sort((a, b) => b.ovr - a.ovr).slice(0, 6); })() };
  }
  function luPro(st, lg, tid) {
    const lu = tid === lg.my && !lg.shadow ? (lg.lineup || lg.lineups[tid]) : lg.lineups[tid]; if (!lu) return null;
    const t = lg.teams.find(x => x.id === tid), S0 = (lg.cur && lg.cur.stats) || {}, sd = lg.cur ? M.leagueStandings(lg).find(s => s.id === tid) : null;
    const T0 = luShape(st, lu, id => id ? (lg.players[id] || lg.cards[id]) : null, id => S0[id], (p, at) => p.id === 'ME' ? ovrD(st.me) : M.dispOvr(p.r, at), G().TEAMCOLOR(tid) || t.color || "#3d4a5c", t.roster);
    T0.name = t.name; T0.color = G().TEAMCOLOR(tid) || t.color; T0.next = lg.cur && lg.cur.rot ? (lg.cur.rot[tid] || 0) % Math.max(1, lg.cur.phase === "post" ? Math.min(4, T0.sp.length) : T0.sp.length) : 0;
    T0.sub = `${lg.year} KBO${sd ? ` · ${sd.rank}위 ${sd.w}승 ${sd.l}패${sd.t ? ` ${sd.t}무` : ''}` : ''}${tid === lg.my && !lg.shadow ? ' · 우리 구단' : ''}`;
    return T0;
  }
  function luHs(st, sid) {
    const H = st.hs; if (!H) return null;
    const pool = hwRoster(st, sid, H.year).slice(); if (sid === 'HS') pool.push(lifeP(st));
    const lu = M.autoLineup(pool), P = id => pool.find(p => p.id === id), i = st.hw.sch.findIndex(x => x.id === sid);
    const col = sid === 'HS' ? teamColor(st) : SCH_COL[(i < 0 ? 0 : i) % SCH_COL.length];
    const T0 = luShape(st, lu, P, id => id === 'ME' ? H.stat : H.ps[id] ? cGet(H.ps[id]) : null, (p, at) => p.id === "ME" ? ovrD(st.me) : M.dispOvr(p.r, at), col, pool.map(p => p.id));
    const w = sid === 'HS' ? H.wl : null;
    T0.name = hwName(st, sid); T0.color = col; T0.next = -1; T0.sub = `${H.year} ${LGN(st)}${w ? ` · 우리 학교 ${w[0]}승 ${w[1]}패` : ''} · 능력치로 짠 예상 라인업`;
    return T0;
  }
  function luField(T0) {
    const MU = window.ModesUI; if (!MU || !MU.fieldHTML) return '';
    const it = x => x ? { id: x.id, name: x.name, ovr: x.ovr, av: x.av, color: x.color, star: x.me } : null;
    const map = {}; for (const b of T0.bat) map[b.slot] = { label: POS_KO[b.slot] || b.slot, item: it(b.name !== '-' ? b : null) };
    const nx = T0.next >= 0 ? T0.next : 0;
    map.SP = { label: T0.next >= 0 ? '다음 선발' : '1선발', item: it(T0.sp[nx]) }; map.CL = { label: '마무리', item: it(T0.cl) };
    T0.sp.forEach((x, i) => { map['r' + i] = { label: `${i + 1}선발`, item: it(x) }; }); T0.pen.slice(0, 6).forEach((x, i) => { map['p' + i] = { label: `불펜${i + 1}`, item: it(x) }; }); T0.bn.slice(0, 6).forEach((x, i) => { map['b' + i] = { label: `후보 · ${POS_KO[x.pos] || x.pos}`, item: it(x) }; });
    const get = k => Object.assign({ attrs: '', info: '', label: k, item: null }, map[k] || {});
    const bench = [{ title: '선발 로테이션' }].concat(T0.sp.map((_, i) => 'r' + i), [{ title: '불펜' }], T0.pen.slice(0, 6).map((_, i) => 'p' + i), T0.bn.length ? [{ title: '후보' }] : [], T0.bn.slice(0, 6).map((_, i) => 'b' + i));
    return MU.fieldHTML(get, bench).replace(/data-act="x-fa" data-v="([^"]*)"/g, (a, k) => { const x = map[k] && map[k].item; return x && x.id && x.id !== 'ME' ? `data-act="l-pl" data-v="${esc(String(x.id))}"` : 'data-noop="1"'; });   // 180차: 누르면 선수 상세
  }
  function luText(T0) {
    const row = (lab, x, extra) => x ? `<div class="l-lurow${x.me ? ' me' : ''}"><span class="l-lul">${lab}</span><b>${pn(x.id, x.name)}</b> <span class="tiny muted">OVR ${x.ovr}${extra || ''}</span><div class="tiny muted">${x.line || '기록 없음'}</div></div>` : '';
    return `<div class="l-lutxt"><h4>타순</h4>${T0.bat.map((b, i) => row(`${i + 1}번 ${POS_KO[b.slot] || b.slot}`, b.name !== '-' ? b : null)).join('')}
      <h4>선발 로테이션</h4>${T0.sp.map((x, i) => row(`${i + 1}선발`, x, i === T0.next ? ' · ▶ 다음 선발' : '')).join('')}
      <h4>불펜</h4>${row('마무리', T0.cl)}${T0.pen.map((x, i) => row(`불펜${i + 1}`, x)).join('')}
      ${T0.bn.length ? `<h4>후보</h4>${T0.bn.map(x => row(POS_KO[x.pos] || x.pos, x)).join('')}` : ''}</div>`;
  }
  function viewTeam(st) {
    const k = UI.tm && UI.tm.k, id = UI.tm && UI.tm.id, lg = proLg(st), hs = k === 'hs';
    const T0 = hs ? luHs(st, id) : lg ? luPro(st, lg, id) : null, tabs = (hs ? [] : [['i', '구단 정보']]).concat([['g', '라인업'], ['r', '선수단']]);
    const v = tabs.some(x => x[0] === UI.tmv) ? UI.tmv : tabs[0][0];
    return `<div class="l-wrap"><div class="l-top"><button class="l-back" data-act="l-team-x">‹ 뒤로</button><b class="l-brand">${esc(T0 ? T0.name : '')}</b><span class="spacer"></span></div>${UI.msg ? `<div class="panel x-msg small">${esc(UI.msg)}</div>` : ''}${(UI.msg = '', '')}
      ${T0 ? `<div class="panel"><div class="small muted">${esc(T0.sub)}</div><div class="seg l-lseg" style="margin-top:8px">${tabs.map(([kk, t]) => `<button class="${v === kk ? 'on' : ''}" data-act="l-tmv" data-v="${kk}">${t}</button>`).join('')}</div></div>
      ${v === 'i' ? clubInfo(st, lg, id) : v === 'r' ? `<div class="panel"><h3>선수단 <span class="tiny muted">이번 시즌 성적</span></h3>${hs ? '' : `<div class="seg l-lseg">${[['1', `1군 (${clubN(st, lg, id)[0]})`], ['2', `퓨처스 (${clubN(st, lg, id)[1]})`]].map(([q, n]) => `<button class="${(UI.clR || '1') === q ? 'on' : ''}" data-act="l-clr" data-v="${q}">${n}</button>`).join('')}</div>`}<div class="l-lutxt">${!hs && UI.clR === '2' ? clubFut(st, lg, id) : clubRoster(st, k, id, T0)}</div></div>` : `<div class="panel lu-panel">${luField(T0)}<details style="margin-top:8px"><summary class="small">타순·투수 순서를 글로 보기</summary>${luText(T0)}</details></div>`}` : '<div class="panel muted">이 구단의 정보를 볼 수 없다</div>'}</div>`;
  }
  // 오늘의 라인업 (경기 대기 중 홈 카드 아래): 양 팀 타순 · 선발
  function todayLu(st) {
    const p = st.pend; if (!p) return '';
    let A = null, Hm = null;
    if (p.kind === 'hs' && st.hs) {
      let P; try { P = hsPrep(st); } catch (e) { return ''; }
      const S0 = id => id === 'ME' ? st.hs.stat : st.hs.ps[id] ? cGet(st.hs.ps[id]) : null;
      const side = s => ({ name: s.name, bat: s.order.map(o => ({ slot: o.slot, id: o.p.id, me: o.p.id === 'ME', name: o.p.id === 'ME' ? st.me.name : o.p.name, line: luLine(S0(o.p.id), false) })), sp: s.sp ? { id: s.sp.id, me: s.sp.id === 'ME', name: s.sp.id === 'ME' ? st.me.name : s.sp.name, line: luLine(S0(s.sp.id), true) } : null });
      A = side(P.away); Hm = side(P.home);
    } else if (st.lg && st.lg.cur && (st.lg.cur.phase === "reg" || st.lg.cur.phase === "post")) {
      const lg = st.lg, pn = lg.cur.phase === "post" ? M.postNext(lg) : null, m = lg.cur.phase === "post" ? (pn && pn.mine ? [pn.a, pn.h] : null) : (lg.cur.sched[lg.cur.day] || []).find(([a, h]) => a === lg.my || h === lg.my); if (!m) return "";
      const side = tid => { const T0 = luPro(st, lg, tid); if (!T0) return null; return { name: T0.name, bat: T0.bat, sp: T0.sp[T0.next] || null }; };
      A = side(m[0]); Hm = side(m[1]);
    }
    if (!A || !Hm) return '';
    const col = s => `<div class="l-tlu"><b>${tmBtn(st, s.name)}</b>${s.bat.map((b, i) => `<div class="tiny${b.me ? ' l-tlu-me' : ''}">${i + 1}. ${esc(POS_KO[b.slot] || b.slot)} <b>${pn(b.id, b.name)}</b>${b.line ? `<span class="muted"> ${b.line.split(' · ')[0].replace('타율 ', '')}</span>` : ''}</div>`).join('')}<div class="tiny${s.sp && s.sp.me ? ' l-tlu-me' : ''}" style="margin-top:4px">선발 <b>${s.sp ? pn(s.sp.id, s.sp.name) : '-'}</b>${s.sp && s.sp.line ? `<span class="muted"> ${s.sp.line.split(' · ')[1] || ''}</span>` : ''}</div></div>`;
    return `<div class="panel"><h3>📋 오늘의 라인업</h3><div class="l-tlu2">${col(A)}${col(Hm)}</div>${p.kind === "hs" ? "" : `<div class="tiny muted" style="margin-top:6px">부상·휴식이 있으면 경기에서 바뀔 수 있다</div>`}</div>`;
  }

  function teamChips(st, lg) {
    return `<div class="panel"><h3>구단 보기 <span class="tiny muted">정보 · 라인업 · 선수단</span></h3><div class="row" style="gap:6px;flex-wrap:wrap">${M.leagueStandings(lg).map(s => `<button class="btn small" data-act="l-team" data-k="pro" data-v="${s.id}">${s.rank}. ${esc(s.name)}</button>`).join('')}</div></div>`;
  }
  function fakeSt(st) { const lg = proLg(st); return { lg: { teams: lg.teams.map(t => ({ id: t.id, name: t.name })) }, me: { team: lg.shadow ? null : lg.my }, L: {} }; }
  function tabLeague(st) {   // 174차: 고교·대학 때는 학교 리그 / 프로(KBO) 둘 다 본다
    const sw = st.phase === "hs" && st.plg ? `<div class="seg l-lseg">${[["hs", st.hs && st.hs.col ? "🏫 대학 리그" : "🏫 고교 리그"], ["pro", "⚾ 프로 (KBO)"]].map(([k, t]) => `<button class="${(UI.lw || "hs") === k ? "on" : ""}" data-act="l-lw" data-v="${k}">${t}</button>`).join("")}</div>` : "";
    if (st.phase === "hs" && !(st.plg && UI.lw === "pro")) return sw + hsLeagueTab(st);
    if (st.phase === "hs") return sw + `${st.lfa ? `<div class="panel row"><span class="small">💼 ${st.lfa.y} FA 시장 (${st.lfa.rows.length}명 이적)</span><span class="spacer"></span><button class="btn small" data-act="l-lfa" data-v="all|${st.lfa.y}">보기</button></div>` : ""}` + tabLeague0(st) + lgHistPanel(st);
    const asRow = st.as ? `<div class="panel row"><span class="small">⭐ ${st.as.y} 올스타 ${st.as.s >= 3 ? '최종 명단' : st.as.s === 2 ? '투표 결과' : '후보 · 투표 중'}</span><span class="spacer"></span><button class="btn small" data-act="l-asg">보기</button></div>` : '';
    return tabLeague0(st) + asRow + futPanel(st) + foPanel(st) + lgHistPanel(st)
      + (st.lfa ? `<div class="panel row"><span class="small">💼 ${st.lfa.y} FA 시장</span><span class="spacer"></span><button class="btn small" data-act="l-lfa" data-v="all|${st.lfa.y}">보기</button></div>` : '')
      + (st.drafts && Object.keys(st.drafts).length ? `<div class="panel row"><span class="small">📣 신인 드래프트 지명식 (${Object.keys(st.drafts).sort().join(' · ')})</span><span class="spacer"></span><button class="btn small" data-act="l-draft">보기</button></div>` : ''); }
  function tabLeague0(st) {
    const g = G(), App = g.App, lg = proLg(st), sum = M.leagueSummary(lg, false); sum.awards = lg.cur.awards || null;
    const fst = fakeSt(st), L = { standings: sum.standings, post: { seeds: sum.standings.slice(0, 5).map(s => s.id) } };
    const kind = UI.lk === 'pit' ? 'pit' : 'bat', Sx = sum.stats, sortKey = kind === 'bat' ? (App.recBat || 'OPS') : (App.recPit || 'ERA');
    for (const r of (Sx.bat || []).concat(Sx.pit || [])) r.me = r.n === st.me.name && r.t === lg.my ? 1 : undefined;
    const seg = `<div class="seg l-lseg">${[["stand", "팀 순위"], ["team", "구단 보기"], ["bat", "타자 기록"], ["pit", "투수 기록"]].concat(st.lg ? [["rec", "역대 기록"]] : []).map(([k, t]) => `<button class="${(UI.lk || 'stand') === k ? 'on' : ''}" data-act="l-lk" data-v="${k}">${t}</button>`).join('')}</div>`;
    if (UI.lk === 'rec') return seg + recRoom(st);
    if (UI.lk === "team") return seg + teamChips(st, lg);
    if ((UI.lk || 'stand') === 'stand') return `${seg}<div class="panel"><h3>${lg.year} KBO 순위</h3>${g.standingsHTML(fst, L, {}).replace(/data-act="lgteam"/g, 'data-act="l-team" data-k="pro"')}</div>${sum.awards ? `<div class="panel"><h3>시상</h3>${g.awardsHTML(fst, sum.awards)}</div>` : ''}`;
    return `${seg}<div class="panel"><h3>${kind === 'bat' ? '타자' : '투수'} 기록 TOP 20</h3>${g.recTable(fst, Sx, kind, Sx[kind], sortKey, { qualify: true, limit: 20, rank: true, team: true, act: 'recsort' })}</div>`;
  }

  // ---------- 내 선수 (37-6): 시즌 / 경기별 / 연도별 / 훈련실 ----------
  function tabMe(st) {
    const tabs = [['season', '시즌'], ['years', '역대 시즌']], P = st.phase === 'pro';
    let body = '';
    if (UI.ptab === 'years') body = `${recPanel(st, 'all')}${znPanel(st, 'all')}${histTab(st)}${tlPanel(st)}<div class="panel small"><h3>인생 연표</h3>${st.log.slice().reverse().slice(0, 30).map(x => `<div>${x.date ? x.date.slice(0, 4) : ''} · ${kAge(x.age)}세 · ${esc(x.txt)}</div>`).join('')}</div>${natPanel(st, 'past')}${rvPanel(st)}${nickPanel(st)}${peoplePanel(st)}${bpPanel(st)}`;
    else { const { s, lv } = seasonStat(st); body = `${psyPanel(st)}${recentCard(st)}${P ? recPanel(st, 'y') : `<div class="panel"><h3>${esc(lv)} 시즌 성적</h3><div class="small">${statLine(s) || '아직 기록 없음'}</div></div>`}${znPanel(st, 'season')}${epPanel(st)}${bdPanel(st)}${pplSeason(st)}${natPanel(st, 'now')}${favPanel(st)}${glPanel(st)}${ctPanel(st)}${projPanel(st)}${pcPanel(st)}
      ${G().App.dev ? `<div class="panel admin-panel tiny">관리자: 잠재 등급 ${st.me.tier} · 노화형 ${st.me.ag.type} (배율 ${st.me.ag.mul}, 기초체력 ${st.me.ag.body}) · 잠재 ${mainK(st.me).map(k => KO[k] + ' ' + dispV(st.me.pot[k])).join(', ')}</div>` : ''}`; }
    return `${profileCard(st)}<div class="seg l-lseg">${tabs.map(([k, t]) => `<button class="${(tabs.some(x => x[0] === UI.ptab) ? UI.ptab : 'season') === k ? 'on' : ''}" data-act="l-ptab" data-v="${k}">${t}</button>`).join('')}</div>${body}`;
  }
  function tabTrain(st) {   // 184차: 훈련실 — 성장 / 특성
    if (inSvc(st)) return `${profileCard(st, true)}${svcPanel(st)}${st.svc.kind === 'sangmu' ? investPanel(st) : ''}`;   // 복무 중: 구단 훈련실은 닫힌다
    const t = UI.ttab === 'trait' ? 'trait' : 'grow'; let body = '';
    if (t === 'trait') body = trPanel(st) + lcPanel(st) + relPanel(st);
    else {
      const subs = [['inv', '능력치 분배'], ['plan', '훈련'], ['form', '폼·스타일']].concat(isP(st.me.pos) ? [['pit', '내 구종']] : []), g = subs.some(x => x[0] === UI.gsub) ? UI.gsub : 'inv';
      body = `<div class="l-rtabs">${subs.map(([k, t]) => `<button class="${g === k ? 'on' : ''}" data-act="l-gsub" data-v="${k}">${t}</button>`).join('')}</div>` + (g === 'plan' ? pxImg('train', 'l-room-art') + trainPlan(st) + owPanel(st) : g === 'form' ? fmPanel(st) || '<div class="panel small muted">타격폼과 플레이 스타일은 프로에 가면 코치와 함께 정한다.</div>' : g === 'pit' ? pitchPanel(st) : investPanel(st) + dirPanel(st) + agPanel(st));
    }
    return `${profileCard(st, true)}<div class="seg l-lseg">${[['grow', '성장'], ['trait', '특성']].map(([k, n]) => `<button class="${t === k ? 'on' : ''}" data-act="l-ttab" data-v="${k}">${n}</button>`).join('')}</div>${body}`;
  }
  // 시즌 탭 '사람들': 올해 함께 지켜보는 선수·포지션 경쟁자의 올해 성적
  function pplSeason(st) {
    const lg = st.lg, cur = lg && lg.cur, rows = [], one = (tag, id, name, t) => { const s = cur && cur.stats[id]; rows.push(`<div class="l-lurow"><span class="l-lul">${esc(tag)}</span><b>${esc(name)}</b> <span class="tiny muted">${t ? esc(tName(st, t)) : ''}</span><div class="tiny muted">${s && (s.b.PA || s.p.outs) ? esc(statLine(s)) : '올해 1군 기록 없음'}</div></div>`); };
    if (st.phase === 'pro') { const c = compare(st, slotOf(st.me.pos)); if (c.riv) one('경쟁자', c.riv.id, c.riv.name, lg.my); }
    for (const w of st.watch || []) if (w.st === 'pro' && w.pid) one(w.tag || '관심', w.pid, w.name, w.team); else if (w.st === 'hs') rows.push(`<div class="l-lurow"><span class="l-lul">${esc(w.tag || '관심')}</span><b>${esc(w.name)}</b> <span class="tiny muted">${esc(w.sch || '')}</span></div>`);
    return `<div class="panel small"><h3>👥 사람들</h3><div class="tiny muted">팬 관심도 ${Math.round(st.fan == null ? REL.fan0 : st.fan)} / 100</div>${rows.join('') || '<div class="tiny muted">지켜보는 선수가 없다. 훈련실 › 특성의 사람들에서 더할 수 있다.</div>'}</div>`;
  }
  // 설정
  function tabSet(st) {
    return `<div class="row l-mh"><h2>설정</h2></div>${setPanel(st)}${autoPanel(st)}${savePanel(st)}<div class="panel small"><h3>인생 관리</h3>${st.phase === 'pro' && st.me.age >= 30 ? '<button class="btn block" data-act="l-retire" style="margin-bottom:8px">은퇴 선언</button>' : ''}<button class="btn block" data-act="l-reset">인생 초기화 (처음부터)</button></div>`;
  }
  const roomHead = (k, name, tabs, st) => `${pxImg(k, 'l-room-art', k === 'mgr' ? teamColor(st) : '')}<div class="l-rtabs">${tabs.map((t, i) => `<button class="${UI.rt === i ? 'on' : ''}" data-act="l-rt" data-v="${i}">${t}</button>`).join('')}</div>`;
  function tabMgr(st) {
    if (inSvc(st)) return svcPanel(st) + '<div class="panel small muted">구단 감독 면담은 전역한 뒤에 할 수 있다.</div>';
    if (UI.rt > 3 || (UI.rt === 3 && st.phase !== 'pro')) UI.rt = 0;
    return roomHead('mgr', '감독실', ['요청하기', '진행 중', '지난 면담'].concat(st.phase === 'pro' ? ['구단 권한'] : []), st) + (UI.rt === 1 ? mgrNow(st) : UI.rt === 2 ? mgrPast(st) : UI.rt === 3 ? fcPanel(st) : mgrReq(st));
  }
  function tabAgent(st) { if (UI.rt > 2) UI.rt = 0; return roomHead('agent', '에이전트', ['상담', '내 계약', '에이전트'], st) + faCard(st) + agentRoom(st); }
  // 상점: 연봉·보유 자금 → 크레딧 → 개인 관리 → 관리 인력 (그 아래 시설·자금 원장)
  function tabShop(st) {
    if (st.phase !== 'pro') return `${pxImg('money', 'l-money-art')}<div class="panel small"><h3>상점</h3><div class="muted">상점은 프로에 입단해 연봉을 받으면 열린다. 지금 보유 크레딧은 ${r2(st.credit)}.</div></div>`;
    return `${pxImg('money', 'l-money-art')}<div class="panel l-status"><div><span>올해 연봉</span><b>${wonTxt(st.salary)}</b>${payTxt(st) ? `<i class="tiny muted">${payTxt(st)}</i>` : ''}</div><div><span>보유 자금</span><b>${wonTxt(st.money)}</b></div><div><span>보유 크레딧</span><b>${r2(st.credit)}</b></div><div><span>통산 수입(실수령)</span><b>${wonTxt(st.earned)}</b></div></div>${moneyPanel(st)}${assetPanel(st)}`;
  }
  function favPanel(st) {   // 173차: 선호 구단 (고교·대학 동안 — 지명 점수 +DR.fav)
    if (st.phase !== "hs") return "";
    return `<div class="panel"><h3>선호 구단</h3><div class="tiny muted" style="margin-bottom:6px">드래프트 때 이 구단이 나를 지명할 가능성이 조금 높아진다 (지명 점수 +${DR.fav})</div><div class="row" style="gap:4px;flex-wrap:wrap">${GAME_DATA.teams.map(t => [t.id, t.name]).concat([["", "없음"]]).map(([k, n]) => `<button class="btn small ${(st.fav || "") === k ? "go" : "ghost"}" data-act="l-fav" data-v="${k}">${esc(n)}</button>`).join("")}</div></div>`;
  }
  function histTab(st) {
    if (!st.hist.length) return '<div class="panel small muted">아직 끝난 시즌이 없다</div>';
    const g = G(), pro = st.hist.filter(h => h.rb || h.rp), kind = isP(st.me.pos) ? 'pit' : 'bat';
    const rows = pro.filter(h => kind === 'bat' ? h.rb : h.rp).map(h => Object.assign({}, kind === 'bat' ? h.rb : h.rp, { n: `${h.year} (${kAge(h.age)}세)`, t: st.lg ? st.lg.my : '', me: false }));
    return `${rows.length && st.lg ? `<div class="panel"><h3>1군 연도별 기록</h3>${g.recTable(fakeSt(st), { games: 144 }, kind, rows, null, { qualify: false, rank: false, team: false, act: 'recsort' })}</div>` : ''}
      <div class="panel small"><h3>연도별</h3>${st.hist.map(h => `<div class="l-hrow"><b>${h.year}</b> ${kAge(h.age)}세 · ${esc(h.lv)} · ${esc(h.team)} · OVR ${h.ovr}<div class="tiny muted">${h.s ? statLine(h.s) : [h.k && (h.k.b.G || h.k.p.G) ? '1군 ' + statLine(h.k) : '', h.f && (h.f.b.G || h.f.p.G) ? '퓨처스 ' + statLine(h.f) : ''].filter(Boolean).join(' · ')}${h.aw && h.aw.length ? ' · 🏅 ' + h.aw.join(', ') : ''}${h.champ ? ' · 🏆 우승' : ''}</div></div>`).join('')}</div>`;
  }

  // ---------- 방: 감독실(S08) · 훈련실(S09) · 에이전트(S14) ----------
  // 기용점수 비교표 (나 vs 그 자리 경쟁자)
  function cmpTable(c) {
    const m = c.mine, r = c.riv ? c.riv.sc : null, row = (n, a, b) => `<tr><td>${n}</td><td>${ivPart(a, b)}</td></tr>`;   // 29-4: 수치 대신 단계
    return `<table class="lg l-cmp"><tr><th>${POS_KO[c.slot]}</th><th>나 vs ${esc(c.riv ? c.riv.name : '경쟁자')}</th></tr>${row('기본 능력', m.base, r && r.base)}${row('포지션 숙련', m.prof, r && r.prof)}${row('최근 폼', m.form, r && r.form)}${row('준비도', m.ready, r && r.ready)}${row('피로(적을수록 좋음)', -m.fat, r && -r.fat)}<tr class="me"><td><b>감독의 판단</b></td><td><b>${c.riv ? ivGap(c.diff) : '경쟁자 없음'}</b></td></tr></table>`;
  }
  function mgrReq(st) {
    const me = st.me, m = mgrOf(st), main = slotOf(me.pos), c = compare(st, main);
    const kinds = [['start', isP(me.pos) ? REQ.start.pit : REQ.start.n]];
    if (!isP(me.pos)) kinds.push(['pos', REQ.pos.n], ['main', REQ.main.n]);
    else kinds.push(['role', REQ.role.n]);
    if (st.phase === 'pro' && st.lvl !== 'kbo') kinds.push(['call', REQ.call.n]);
    kinds.push(['rest', REQ.rest.n]);
    const posPick = UI.reqK === 'pos' || UI.reqK === 'main' ? `<div class="l-pospick">${(UI.reqK === 'main' ? (me.sub || []) : FIELD.filter(p => p !== me.pos)).map(p => `<button class="btn small" data-act="l-req" data-v="${UI.reqK}" data-p="${p}">${POS_KO[p]} <span class="tiny">숙련 ${profOf(me, p)}</span></button>`).join('') || '<span class="small muted">보조 포지션이 아직 없다. 먼저 다른 포지션 시험을 통과해야 한다.</span>'}</div>` : '';
    return `${mgPanel(st)}<div class="panel"><div class="tiny muted">${esc(mgrTitle(st))} · 성향: ${mgLine(st, m) ? esc(mgLine(st, m)) : m.youth > 1 ? '젊은 선수에게 기회를 준다' : m.youth < -1 ? '경험 많은 선수를 믿는다' : '실력만 본다'} </div>${signPanel(st)}${promPanel(st)}${lkPanel(st)}
      <h3 style="margin:8px 0">지금 내 자리</h3>${cmpTable(c)}<div class="tiny muted" style="margin-top:4px">감독은 기본 능력·숙련·최근 폼·준비도·피로를 함께 본다. 점수는 공개되지 않는다. ${c.diff < 0 ? `가장 부족한 것: <b>${whyLow(c) || '종합'}</b> — ${FIX[whyLow(c)] || ''}` : ''}</div></div>
      <div class="panel"><h3>감독에게 요청</h3><div class="tiny muted" style="margin-bottom:6px">답은 1~2일 뒤 소식함으로 온다. 앞서면 수락 · 근소하게 밀리면 시험 2경기 · 밀리면 7일 보류 · 크게 밀리면 보완 과제</div>
      <div class="l-qs">${kinds.map(([k, t]) => `<button class="l-q${UI.reqK === k ? ' on' : ''}" data-act="l-req" data-v="${k}">${t}${(st.reqs || []).some(q => q.kind === k && q.st === 'wait') ? ' <span class="l-chip">답 기다리는 중</span>' : ''}</button>`).join('')}</div>${posPick}</div>`;
  }
  function mgrNow(st) {
    const t = st.trial, g = st.grant, waits = (st.reqs || []).filter(q => q.st === 'wait' || q.st === 'hold');
    return `<div class="panel">${t ? `<div class="l-plan"><b>시험 기용: ${POS_KO[t.pos]} ${t.done.length}/${t.n}경기</b>${t.prep ? `<div class="small">먼저 할 것: ${POS_KO[t.pos]} 포지션 훈련 ${Math.min(t.prep, ((st.tr && st.tr.prep[t.pos]) || 0) - (t.prep0 || 0))}/${t.prep}회</div>` : ''}<div class="tiny muted">실제로 그 자리로 나가야 센다. 끝나면 경쟁자와 다시 비교해 유지 / 부분 기용 / 복귀. 기한 ${mdTxt(t.due)}</div>${t.done.length ? `<div class="small">지금까지: ${statLine(t.s)}</div>` : ''}</div>` : '<div class="small muted">진행 중인 시험이 없다.</div>'}
      ${g ? `<div class="l-plan" style="margin-top:8px"><b>감독이 준 역할: ${POS_KO[g.pos]} ${g.part ? '부분 기용(격일)' : '주전'}</b><div class="tiny muted">${mdTxt(g.date)}부터. 다음 시험·부상·이적 때 다시 본다.</div></div>` : ''}
      ${waits.length ? `<h3 style="margin-top:12px">답 기다리는 요청</h3>${waits.map(q => `<div class="small l-hrow">${REQ[q.kind].n}${q.pos ? ` (${POS_KO[q.pos]})` : ''} · ${q.st === 'hold' ? `보류 — ${mdTxt(q.until)} 재검토` : `${mdTxt(q.due)}쯤 답`}</div>`).join('')}` : ''}</div>`;
  }
  function mgrPast(st) {
    const L = (st.reqs || []).filter(q => q.ans);
    return `<div class="panel">${L.length ? L.map(q => `<div class="l-hrow small"><b>${mdTxt(q.date)} · ${REQ[q.kind].n}${q.pos ? ` (${POS_KO[q.pos]})` : ''}</b><div>${esc(q.ans).replace(/\n/g, '<br>')}</div></div>`).join('') : '<div class="small muted">지난 면담이 없다.</div>'}</div>
      <div class="panel">${st.mail.filter(m => m.cat === '감독').slice(0, 10).map(feedRow).join('') || ''}</div>`;
  }
  // 훈련실: 오늘 훈련 · 요일별 주간 계획 · 포지션 숙련도
  const WD7 = ['월', '화', '수', '목', '금', '토', '일'];
  function trainPlan(st) {
    const t = trInit(st), me = st.me, P = isP(me.pos), today = todayPlan(st, st.date), tn = k => k ? (P && TRAIN[k].nP ? TRAIN[k].nP : TRAIN[k].n) : '회복';
    const ic = k => k ? (P && TRAIN[k].icP ? TRAIN[k].icP : TRAIN[k].ic) : '💤';
    return `<div class="panel l-plan"><b>오늘(${WD[toD(st.date).getUTCDay()]}) 훈련: ${ic(today)} ${tn(today)}</b>${t.today && t.today.date === st.date ? ' <span class="l-chip">직접 고름</span>' : ''}
      <div class="row small" style="margin-top:6px"><span style="width:44px">피로</span><div class="l-bar red"><i style="width:${t.fat}%"></i></div><b class="num">${t.fat}</b></div>
      <div class="row small"><span style="width:44px">준비도</span><div class="l-bar"><i style="width:${Math.min(100, (t.ready || 0) * 3.3)}%"></i></div><b class="num">${t.ready || 0}</b></div>
      <div class="row small"><span style="width:72px">자세 완성도</span><div class="l-bar"><i style="width:${t.pose || 0}%"></i></div><b class="num">${Math.round(t.pose || 0)}</b></div>
      <div class="tiny muted">훈련은 기용과 숙련도에만 영향을 주고 능력치를 영구히 올리지 않는다. 피로 60이 넘으면 경기력이 떨어진다.</div></div>
      <div class="panel"><h3>오늘 훈련 고르기</h3>${Object.entries(TRAIN).filter(([k]) => !(P && k === 'pos' && me.pu) && !(!P && k === 'pitch')).map(([k, x]) => `<button class="l-equip${today === k ? ' on' : ''}" data-act="l-tday" data-v="${k}"><span class="l-eq-i">${ic(k)}</span><span><b>${tn(k)}</b><span class="tiny muted">${P && x.dP ? x.dP : x.d}</span></span><span>›</span></button>`).join('')}</div>
      ${P && !me.pu ? `<div class="panel"><h3>보직 숙련도 <span class="tiny muted">${RPROF.need} 이상이면 감독 면담에서 보직 변경을 요청할 수 있다</span></h3>${['SP', 'RP'].map(p => `<div class="row l-stat"><span style="width:70px">${POS_KO[p]}${p === me.pos ? ' (지금)' : ''}</span><div class="l-bar"><i style="width:${rprofOf(me, p)}%"></i></div><b class="num">${rprofOf(me, p)}</b></div>`).join('')}</div>` : P ? `<div class="panel small muted">보직(선발·구원)은 고교 졸업 때 정한다. 그 전까지는 투수로 선발·구원을 가리지 않고 던진다.</div>` : ''}
      <div class="panel"><h3>주간 계획 <span class="tiny muted">요일을 누르면 바뀐다 · 빈 날은 회복</span></h3><div class="l-week7">${WD7.map((w, i) => `<button data-act="l-twk" data-v="${i}"><span>${w}</span><b>${ic(t.week[i])}</b><i>${tn(t.week[i])}</i></button>`).join('')}</div></div>
      ${P ? '' : `<div class="panel"><h3>포지션 숙련도 <span class="tiny muted">포지션 훈련 대상: <b>${POS_KO[t.posT || me.pos]}</b></span></h3>${FIELD.map(p => `<div class="row l-stat"><button class="btn small${(t.posT || me.pos) === p ? ' go' : ''}" style="width:64px" data-act="l-tpos" data-v="${p}">${POS_KO[p]}</button><div class="l-bar"><i style="width:${profOf(me, p)}%"></i></div><b class="num" style="width:34px;text-align:right">${profOf(me, p)}</b><span class="tiny muted" style="width:34px">${p === me.pos ? '주' : (me.sub || []).indexOf(p) >= 0 ? '보조' : ''}</span></div>`).join('')}<div class="tiny muted">주 포지션 인정: 숙련 70 + 시험 기용 유지. 보조: 50 + 시험 종료. 실전 1경기 +1, 60일 안 뛰면 30일마다 −2.</div></div>`}`;
  }
  function dirPanel(st) {
    const me = st.me, L = dirList(me);
    return `<div class="panel"><h3>장기 성장 방향</h3><div class="l-dirs">${L.map(d => `<button class="${me.dir === d ? 'on' : UI.dirSel === d ? 'pick' : ''}" data-act="l-dir" data-v="${d}"><b>${d}</b><span class="tiny">${(DIRS[d] || []).map(k => KO[k]).join('·') || 'OVR 가중치 상위'}</span></button>`).join('')}</div>
      ${UI.dirSel && L.indexOf(UI.dirSel) >= 0 ? `<div class="l-plan" style="margin-top:8px"><b>${esc(UI.dirSel)}</b><div class="small">${(DIRS[UI.dirSel] || []).map(k => KO[k]).join('·') || 'OVR 가중치 상위'} 위주로 추천하고 자동 투자한다</div><div class="row" style="margin-top:6px;gap:6px"><button class="btn small go" data-act="l-dir" data-v="${esc(UI.dirSel)}">한 번 더 눌러 선택</button><button class="btn small" data-act="l-dir-un">취소</button></div></div>` : ''}
      <div class="tiny muted" style="margin-top:8px">방향을 바꿔도 이전 투자와 잔액은 그대로, 추천 목록만 바뀐다. 직접 쓰지 않은 크레딧은 시즌 끝에 이 방향으로 자동 투자된다.</div></div>`;
  }
  // 능력치 투자 (S19 · 7-5): 임시 배분 → 확정
  function investPanel(st) {
    const me = st.me, keys = mainK(me), inv = UI.inv || (UI.inv = {});
    const tmp = Object.assign({}, me.r); let spend = 0, steps = {};
    for (const k of keys) { steps[k] = []; for (let i = 0; i < (inv[k] || 0); i++) { const c = buyCostAt(me, k, tmp[k], i); steps[k].push(c); spend += c; tmp[k] = r1(tmp[k] + 1); } }
    const left = r2(st.credit - spend), rec = DIRS[me.dir] || [];
    const oNow = ovrD(me), oNew = M.dispOvr(tmp, me.pos);
    const rows = keys.map(k => { const nc = buyCostAt(me, k, tmp[k], inv[k] || 0); return `<div class="row l-stat"><span style="width:58px">${KO[k]}${rec.indexOf(k) >= 0 ? ' <span class="l-rec">추천</span>' : ''}${me.ag && me.ag.lost && me.ag.lost[k] >= 1 ? ' <span class="l-rec" style="background:var(--red)">복구×1.5</span>' : ''}</span><b class="num" style="width:26px">${dispV(me.r[k])}</b><span class="tiny">→</span><b class="num" style="width:26px;color:${inv[k] ? 'var(--red)' : 'inherit'}">${dispV(tmp[k])}</b><span class="tiny muted" style="flex:1">${steps[k].length ? steps[k].map(r2).join('+') : ''}${nc == null ? ' 최대' : ` 다음 ${r2(nc)}`}</span><button class="btn small" data-act="l-inv" data-k="${k}" data-v="-1" ${inv[k] ? '' : 'disabled'}>−</button><button class="btn small" data-act="l-inv" data-k="${k}" data-v="1" ${nc == null || nc > left ? 'disabled' : ''}>＋</button></div>`; }).join('');
    return `<div class="panel"><h3>능력치 투자 <span class="tiny muted">보유 ${r2(st.credit)} · 쓸 것 ${r2(spend)} · 남을 것 ${left}</span></h3>${rows}
      <div class="row" style="margin-top:8px"><span class="small">예상 OVR <b>${oNow}</b> → <b style="color:var(--red)">${oNew}</b></span><span class="spacer"></span><button class="btn small" data-act="l-inv-reset" ${spend ? '' : 'disabled'}>초기화</button><button class="btn small go" data-act="l-inv-ok" ${spend ? '' : 'disabled'}>확정</button></div>
      <div class="tiny muted" style="margin-top:6px">능력치가 높을수록 올리는 비용이 커진다. 숨은 잠재력을 넘는 구매는 2배, +5까지. ${growCap(me) < 99 ? `<b>지금은 능력치 ${dispV(growCap(me))}까지만 올릴 수 있다 (${st.phase === 'hs' ? '학생 선수' : '프로 첫해'}).</b> 남은 크레딧은 쌓인다.` : ''} 경기 중에는 투자할 수 없고 다음 라인업부터 적용.</div>
      <label class="small row" style="margin-top:8px;gap:6px"><input type="checkbox" data-act="l-auto" ${st.autoInv ? 'checked' : ''}> 매주 월요일 남은 크레딧을 성장 방향(${esc(me.dir)})으로 자동 투자</label></div>`;
  }
  function buyCostAt(me, k, v, n) { const pot = me.pot[k]; if (v >= 99 || v >= growCap(me) || v >= pot + B.overPot.max) return null; return hkMul(me, k) * pMulOf(me, k) * lostMul(me, k, n) * stepCost(v) * (v >= pot ? B.overPot.mul : 1); }
  function moneyPanel(st) {
    const p = creditPrice(st), left = B.money.cap - (st.mBuy || 0), can = n => left >= n && (st.money || 0) >= p * n;
    return `<div class="panel"><h3>⭐ 크레딧</h3><div class="small">보유 자금 <b>${wonTxt(st.money)}</b> · 크레딧 1 = <b>${wonTxt(p)}</b> · 올해 남은 구매 ${left}</div>
      <div class="row" style="margin-top:8px;gap:6px">${[1, 5, 10].map(n => `<button class="btn small" data-act="l-mbuy" data-v="${n}" ${can(1) ? '' : 'disabled'}>＋${n}</button>`).join('')}</div>
      <div class="tiny muted" style="margin-top:6px">살수록 값이 오르고(1개마다 +10%) 시즌마다 ${B.money.cap}까지. 산 크레딧은 훈련실 › 성장의 능력치 분배에 쓴다.</div></div>`;
  }
  function agentRoom(st) {
    const open = st.phase === 'pro' || (st.phase === 'hs' && (st.hw.col ? st.hs.grade >= 3 : st.hs.grade === 3));
    if (!open) return `<div class="panel small">🔒 에이전트는 ${st.hw && st.hw.col ? '대학 3학년' : '고3'}부터 만날 수 있다. (지금 ${gradeTxt(st)})</div>`;
    if (UI.rt === 2) return st.phase === 'pro' ? agentPick(st) : '<div class="panel small muted">에이전트는 기본형으로 시작한다. 프로 시즌 결산 뒤 시장이 열리기 전에 한 번 바꿀 수 있다.</div>';
    if (st.phase === 'hs' && UI.rt !== 1) return agentDraftPanel(st);
    if (UI.rt === 1) return st.phase === 'pro' ? contractPanel(st) : '<div class="panel small muted">아직 계약이 없다. 드래프트에서 지명되면 계약금과 연봉이 생긴다.</div>';
    if (st.phase === 'hs') { const o = ovrI(st.me), rd = o >= 54 ? '1라운드' : o >= 51 ? '2~3라운드' : o >= 47 ? '4~7라운드' : o >= 43 ? '8~11라운드' : '지명 어려움 (육성선수)'; return `<div class="panel"><div class="l-bub">스카우트들 이야기로는 지금 ${rd} 정도다. 가을 드래프트까지 성적을 더 올리면 순번이 당겨진다.</div><div class="small" style="margin-top:8px">현재 OVR ${ovrD(st.me)} · 드래프트 ${st.hs.year}년 9월</div></div>`; }
    return agentTalk(st);
  }

  // ---------- 상대 분석 팝업 (37-9 · 31-4 요약판): 내 타석이면 상대 투수, 내 등판이면 상대 타자 ----------
  //   구종 비율은 엔진이 실제로 쓰는 값(평카운트 직구 56% + 투수 성향, 나머지 변화구는 앞 순서가 많다)을 그대로 보여 준다
  // 168차 (사용자 요청): 타석 카드에 상대 투수 한눈에 — 구종 비율(평카운트)·결정구(앞선 카운트에서 가장 많이 던지는 변화구)·평균 구속
  function oppMini(st, p) {
    if (!p) return '';
    const ars = pvArs(st, p, p.id), td = pjTend(st, p.id), k = ars.length - 1, fb = k ? clamp(0.56 + td.f, 0, 1) : 1;
    const mix = [[ars[0], fb]].concat(ars.slice(1).map((n, j) => [n, (1 - fb) * (Math.pow((j + 1) / k, 1 / 1.4) - Math.pow(j / k, 1 / 1.4))]));
    const velo = p.r && S.velo ? Math.round((pvVel(p) || 140) - 2.5) : null, win = k ? ars[1] : null;
    return `<div class="l-oppmini tiny"><b>상대 투수</b> ${velo ? `평균 ${velo}km · ` : ''}${mix.map(([n, v]) => `${esc(n)} <b>${Math.round(v * 100)}%</b>`).join(' · ')}${win ? ` · 결정구 <b class="l-win">${esc(win)}</b>` : ''}</div>`;
  }
  // 168차 (사용자 요청): 중계 목록 내 타석 줄에 공 개수·마지막 카운트 (장면과 같은 공으로 센다)
  function lvPaCnt(st, L, e) {
    if (e._ct != null) return e._ct;
    try {
      const mine = L.g.v.log.filter(x => x.pa && (x.pa.b === 'ME' || x.pa.p === 'ME')), i = mine.indexOf(e); if (i < 0) return (e._ct = '');
      const r = pvPA(st, lvGid(L), i, [e.pa.b, e.pa.p, e.pa.a, e.pa.np, e.inn, e.pa.pit]), P = r.pit, n = P.length, c = lvCnt(P, n - 1);
      e._ct = n ? ` <span class="l-pct">${n}구 · ${c.b}-${c.s}</span>` : '';
    } catch (er) { e._ct = ''; }
    return e._ct;
  }

  // 168차 (사용자 요청): 타석 추천 (투수의 포수 리드처럼 늘 보인다) — 상대 분석과 같은 근거: 직구 62%↑ 직구 · 50%↓ 변화구 · 즐겨 던지는 코스. 3루 주자·2아웃 전이면 컨택 위주 [기본값 M9]
  function batSug(st, L, p) {
    if (!p) return null;
    const ars = pvArs(st, p, p.id), td = pjTend(st, p.id), k = ars.length - 1, fb = k ? clamp(0.56 + td.f, 0, 1) : 1, v = L.g.v, b = v.base || [];
    const t = fb >= 0.62 ? 'F' : fb <= 0.5 ? 'B' : '', z = td.z || '', tac = b[2] && v.outs < 2 ? 'contact' : '';
    const why = [t === 'F' ? '직구가 많다' : t === 'B' ? '변화구가 많다' : '', z ? TEND_KO[z] : '', tac ? '3루 주자 — 맞히기만 해도 1점' : ''].filter(Boolean).join(', ') || '뚜렷한 버릇이 없다';
    const nm = [t ? (t === 'F' ? '직구' : '변화구') : '', z ? { in: '몸쪽', out: '바깥쪽', high: '높은 공', low: '낮은 공' }[z] : ''].filter(Boolean).join('·');
    return { look: [t, z].filter(Boolean).join('|'), tac, txt: `${nm ? nm + ' 노리기' : '노림 자동'} · ${tac ? '컨택 위주' : '평소대로'}`, why };
  }

  // 169차 (사용자 요청): 상대 분석 — 상대 투수 피안타율 핫/콜드존. 실제 타석 판정(pjPA)으로 이 투수를 리그 평균 타자(좌 1/3·우 2/3)와 800타석 돌려, 마지막 공 자리별 피안타율을 센다. 투수·연도마다 한 번 [기본값 M9]
  const PZ_C = new Map();
  function pitZone(st, p, bat) {   // 170차: bat이면 거꾸로 — 이 타자를 리그 평균 투수와 800타석 (타자 핫/콜드존)
    const key = (st.seed || '') + (bat ? '|b|' : '|') + p.id + '|' + (st.lg ? st.lg.year : String(st.date).slice(0, 4)); if (PZ_C.has(key)) return PZ_C.get(key);
    const st0 = PA_ST, neu0 = PJ.neutral, out = {};
    try {
      PA_ST = { seed: st.seed, me: { pos: 'CF', r: {} }, date: st.date, lg: st.lg }; PJ.neutral = false;
      const R = T.makeRng(T.hash('pz|' + key));
      for (let i = 0; i < 800; i++) {
        const b = bat ? p : { id: 'PZ' + (i % 60), bats: i % 3 ? 'R' : 'L', r: { eye: 50 } }, q = bat ? { id: 'PZP' + (i % 40), throws: i % 3 ? 'R' : 'L', r: { vel: 50, stf: 50, brk: 50, ctl: 50 } } : p, r = pjPA({ R, b, p: q, bb: 0.085, k: 0.2, hr: 0.025, babip: 0.3, T: null });
        if (!r || r.wait || !r.pit || !r.pit.length) continue;
        const c = r.pit[r.pit.length - 1].c, z = out[c] || (out[c] = [0, 0, 0, 0, 0, 0]); z[0]++;
        if (r.cat !== 'BB') { z[1]++; if (r.cat === 'H' || r.cat === 'HR') { z[2]++; z[3] += r.cat === 'HR' ? 4 : 1; } }
      }
    } catch (e) { } finally { PA_ST = st0; PJ.neutral = neu0; }
    let ab = 0, h = 0; for (const c in out) { ab += out[c][1]; h += out[c][2]; }
    const res = { S0: out, base: ab ? h / ab : 0.26 }; PZ_C.set(key, res); return res;
  }

  function oppPanel(st, L, pp, bp, tDef, tOff) {
    const A = L.ask, pit = A.kind === 'pit', S0 = (st.lg && st.lg.cur && st.lg.cur.stats) || {}, hand = (p, t) => pvHand(p, t) === 'L' ? '좌' : '우';
    const muL = r => r && r.PA ? `${r.PA}타석 ${r.AB}타수 ${r.H}안타${r.HR ? ` ${r.HR}홈런` : ''}${r.BB ? ` ${r.BB}볼넷` : ''}${r.K ? ` ${r.K}삼진` : ''} (${avg3(r.H, r.AB)})${r.last && r.last.length ? ` · 최근 ${r.last.join('·')}` : ''}` : '처음 만난다';
    const head = (p, team, sub) => `<div class="row"><b>📋 상대 분석</b><span class="spacer"></span><button class="l-link" data-act="l-opp">닫기 ✕</button></div><div class="l-opp-h"><b>${esc(p.name)}</b> <span class="tiny muted">${esc(team)} · ${sub}</span></div>`;
    if (!pit) {
      const p = pp; if (!p) return '';
      const ps = S0[p.id] && S0[p.id].p, ars = pvArs(st, p, p.id), td = pjTend(st, p.id), k = ars.length - 1, fb = k ? clamp(0.56 + td.f, 0, 1) : 1;
      const mix = [[ars[0], fb]].concat(ars.slice(1).map((n, j) => [n, (1 - fb) * (Math.pow((j + 1) / k, 1 / 1.4) - Math.pow(j / k, 1 / 1.4))]));
      const velo = p.r && S.velo ? Math.round(((pvVel(p) || 140) - 2.5) * 10) / 10 : null;
      const tips = []; if (fb >= 0.62) tips.push(['F', '직구가 많다 — 직구를 노리자']); else if (fb <= 0.5) tips.push(['B', '변화구가 많다 — 변화구를 노리자']);
      if (td.z) tips.push([td.z, `${TEND_KO[td.z]} — ${CRS_KO[td.z]}을 노리자`]);
      return `<div class="l-opp">${head(p, tDef, `${hand(p, true)}투${hand(p, false)}타${velo ? ` · 평균 ${velo}km/h` : ''}`)}
        <div class="small">올해: ${ps && ps.outs ? `${ps.W || 0}승 ${ps.L || 0}패 · ERA ${(ps.ER * 27 / ps.outs).toFixed(2)} · ${ipTxt(ps.outs)}이닝 ${ps.K}삼진` : '1군 기록 없음'}</div>
        ${(Z => `<div class="l-oppzn"><div class="l-pz">${znSvg(st, "p", "y1", "avg", [], Z.S0, Z.base)}</div><div class="tiny muted"><b>상대 투수 피안타율</b> (포수 시점)<br><span style="color:#dc2626">■</span>잘 맞는 곳 <span style="color:#2563eb">■</span>안 맞는 곳<br>리그 평균 타자 800타석 예상</div></div>`)(pitZone(st, p))}
        <div class="small">나와 통산: ${muL((st.mu || {})['b:' + p.id])}</div></div>`;
    }
    const b = bp; if (!b) return '';
    const bs = S0[b.id] && S0[b.id].b, sp = A.sp;
    return `<div class="l-opp">${head(b, tOff, `${hand(b, true)}투${hand(b, false)}타`)}
      <div class="small">올해: ${bs && bs.PA ? `타율 ${avg3(bs.H, bs.AB)} · ${bs.HR}홈런 ${bs.RBI || 0}타점 · ${bs.BB || 0}볼넷 ${bs.K || 0}삼진 (${bs.PA}타석)` : '1군 기록 없음'}</div>
      <div class="small">성향: <b>${esc(pjBatTxt(st, b))}</b></div>
      ${(Z => `<div class="l-oppzn"><div class="l-pz">${znSvg(st, "b", "y1", "avg", [], Z.S0, Z.base)}</div><div class="tiny muted"><b>상대 타자 핫/콜드존</b> (포수 시점)<br><span style="color:#dc2626">■</span>잘 치는 곳 <span style="color:#2563eb">■</span>못 치는 곳<br>리그 평균 투수 800타석 예상</div></div>`)(pitZone(st, b, true))}
      <div class="small">나와 통산: ${muL((st.mu || {})['p:' + b.id])}</div>
      <div class="l-opp-tip">💡 ${sp ? `포수 생각: ${esc(sp.txt)} — ${esc(sp.why || '')}` : '성향을 보고 피해 갈 코스를 고르자'}</div></div>`;
  }
  // ---------- 경기 화면 (S06 · 37-8) ----------
  function viewGame(st, L) {
    const v = L.g.v, sides = v.sides, my = v.mine, tn = t => L.tn(sides[t].tid), off = v.half, def = 1 - off, done = v.done || !!L.end;
    const n = Math.max(9, v.line[0].length, v.line[1].length);
    const cell = (t, i) => { const r = v.line[t][i]; if (r != null) return r; if (!done && i === v.inn - 1 && t === off) return v.score[t] - v.line[t].reduce((a, b) => a + b, 0); return ''; };
    const sb = `<div class="tbl-scroll"><table class="lg x-line x-wline"><tr><th></th>${Array.from({ length: n }, (_, i) => `<th class="${!done && i === v.inn - 1 ? 'now' : ''}">${i + 1}</th>`).join('')}<th>R</th><th>H</th><th>E</th><th>B</th></tr>${[0, 1].map(t => `<tr class="${t === my ? 'me' : ''}"><td>${esc(tn(t))}</td>${Array.from({ length: n }, (_, i) => `<td>${cell(t, i)}</td>`).join('')}<td><b>${v.score[t]}</b></td><td>${v.H(t)}</td><td>${v.E[t]}</td><td>${v.BB(t)}</td></tr>`).join('')}</table></div>`;
    const bs = v.base, diff = v.score[my] - v.score[1 - my];
    const sit = done ? '경기 종료' : `${v.inn}회${off ? '말' : '초'} ${v.outs}사 ${bs.some(Boolean) ? [bs[0] && '1', bs[1] && '2', bs[2] && '3'].filter(Boolean).join('·') + '루' : '주자 없음'} · ${diff > 0 ? `${diff}점 앞섬` : diff < 0 ? `${-diff}점 뒤짐` : '동점'}`;
    const dia = `<svg class="x-dia l-dia" viewBox="0 0 160 120"><path d="M80 105 L140 55 L80 15 L20 55 Z" class="ln"/>${[[0, 140, 55], [1, 80, 15], [2, 20, 55]].map(([i, x, y]) => `<rect x="${x - 9}" y="${y - 9}" width="18" height="18" transform="rotate(45 ${x} ${y})" class="${bs[i] ? 'on' : ''}"/>`).join('')}<rect x="74" y="99" width="12" height="12" class="home"/></svg>`;
    const bx = (v.pendPA && (x => x ? { p: x } : null)((v.order[off] || []).map(x => x.p).find(p => p && p.id === (v.pendPA.bid || 'ME')))) || v.batter(), bp = bx && bx.p, pst = v.cur && v.cur[def], pp = pst && pst.p, BL = bp && v.bat[off].get(bp.id), PL = pst && pst.line;
    const mu = done ? '' : `<div class="x-mu"><div class="x-mu-p"><div><div class="tiny muted">타자 · ${esc(tn(off))}</div><b>${esc(bp ? bp.name : '')}${bp && bp.id === 'ME' ? ' (나)' : ''}</b><div class="tiny">${BL ? `오늘 ${BL.AB}타수 ${BL.H}안타` : ''}</div></div></div><div class="x-mu-vs">VS</div><div class="x-mu-p r"><div><div class="tiny muted">투수 · ${esc(tn(def))}</div><b>${esc(pp ? pp.name : '')}${pp && pp.id === 'ME' ? ' (나)' : ''}</b><div class="tiny">${PL ? `${ipTxt(PL.outs)}이닝 · ${PL.NP || 0}구 · ${PL.K}K` : ''}</div></div></div></div>`;
    const hideN = L.anim && (L.anim.r || L.anim.steal) && !L.end && !L.anim.ev.pp ? v.log.length - v.log.indexOf(L.anim.ev) : 0;   // 공 하나하나를 보는 동안에는 그 타석 결과를 글로 먼저 보여 주지 않는다
    const logs = v.log.slice(0, v.log.length - hideN).slice(-12).reverse().map(e => `<div class="x-pbp ${e.kind || ''}${e.pa && e.pa.b === 'ME' ? ' l-mine' : ''}"><span class="x-pbp-i">${e.inn}${e.half ? '말' : '초'}</span>${esc(e.txt)}${e.pa && e.pa.b === 'ME' ? lvPaCnt(st, L, e) : ''}</div>`).join('');
    const MB0 = v.bat[my].get('ME'), myLine = hideN ? '' : MB0 && MB0.PA ? `${MB0.AB}타수 ${MB0.H}안타${MB0.HR ? ` ${MB0.HR}홈런` : ''}${MB0.RBI ? ` ${MB0.RBI}타점` : ''}` : '';
    if (!hideN) L.myB = MB0 ? `${MB0.AB}타수 ${MB0.H}안타 ${MB0.HR || 0}홈런 ${MB0.SB || 0}도루` : "0타수 0안타 0홈런 0도루";   // 170차 (사용자 요청): 타석 카드 머리 — 장면을 보는 동안에는 앞 값
    const myBH = `내 타석 <b>${esc(st.me.name)}</b> <span class="muted">(${L.myB})</span>`;
    let ctrl; const oppX = L.ask && (L.ask.kind === 'bat' || L.ask.kind === 'pit') && !L.ask.sign ? (L.oppOpen ? oppPanel(st, L, pp, bp, tn(def), tn(off)) : '<button class="l-link l-opp-l" data-act="l-opp">📋 상대 분석 ›</button>') : '';
    if (L.end) ctrl = `<div class="l-end"><div class="l-end-r ${L.end.res === '승리' ? 'W' : L.end.res === '패배' ? 'L' : ''}">${L.end.res}</div><div class="num l-end-s">${L.end.sc[0]} : ${L.end.sc[1]}</div><div class="small">내 기록: ${esc(L.end.line)}</div><div class="small">받은 크레딧: <b>+${L.end.credit}</b></div>
        <div class="row" style="margin-top:10px"><button class="btn" style="flex:1" data-act="l-gbox">박스스코어</button><button class="btn" style="flex:1" data-act="l-pg" data-v="review">복기</button><button class="btn go" style="flex:1" data-act="l-gexit">홈으로</button></div></div>`;
    else if (L.ask && L.ask.sign) ctrl = signCtrl(st, L, pp, bp);
    else if (L.ask && L.ask.kind === 'pitch' && L.pp && L.pp.me === 'p') ctrl = ppCardP(st, L, v, bp);   // 투수 공마다 고르기
    else if (L.ask && L.ask.kind === 'pitch') {   // 공마다 고르기 (사용자 요청)
      const H = v.pendPA || { n: 0, bc: 0, sc: 0 }, S0 = L.pp.seq, lt = S0[S0.length - 1].t || '', q = lkP(ppLook(st, L));
      const btn = (act, val, on, t) => `<button class="btn small ${on ? 'go' : 'ghost'}" data-act="${act}" data-v="${val}">${t}</button>`;
      ctrl = `<div class="l-ask"><div class="small">${myBH} · <b>${H.n + 1}구째</b> · 카운트 <b class="num">${H.bc}-${H.sc}</b></div><div class="l-q-big">다음 공은?</div>
        <div class="l-look small"><span class="muted">노림 구종</span> ${LOOK_T.map(([k, t]) => btn('l-ppl', 'T:' + k, q.t === k, t)).join('')}</div>
        <div class="l-look small"><span class="muted">노림 코스</span> ${LOOK_Z.map(([k, t]) => btn('l-ppl', 'Z:' + k, q.z === k, t)).join('')}</div>
        <div class="l-acts">${BAT_ACT.map(([k, t, c]) => `<button class="btn ${c === 'red' ? 'go' : c === 'navy' ? 'l-navy' : ''}" data-act="l-ppick" data-v="${k}">${t}${lt === k ? ' ✓' : ''}</button>`).join('')}<button class="btn" data-act="l-ppick" data-v="">평소대로${lt === '' ? ' ✓' : ''}</button></div>
        ${L.pp.until ? `<div class="small"><b>${L.pp.until === "S2" ? "2스트라이크" : "3볼"}</b> — 노림·작전을 다시 고르면 이 타석 끝까지 그대로 간다</div>` : `<div class="tiny muted">노림수를 고르고 작전 버튼을 누르면 다음 공이 온다. ✓ = 바로 앞 공 작전</div>`}
        ${ppSw(L, false)}${skipRowB("l-ppauto")}</div>`;
    }
    else if (L.ask && L.ask.kind === 'bat') ctrl = `<div class="l-ask"><div class="small">${myBH}</div><div class="l-q-big">어떻게 승부할까?</div>${oppMini(st, pp)}${oppX}${(s => s ? `<div class="l-bsug small">🧢 추천: <b>${esc(s.txt)}</b> <span class="tiny muted">— ${esc(s.why)}</span></div>` : "")(L.ask.sign ? null : (L.ask.bs = batSug(st, L, pp)))}${L.ask.op ? `<div class="tiny muted">이번 상대 계획: <b>${BAT_KO[L.ask.op.bat || '']}</b> — ${esc(L.ask.op.pname || '')}에게만 (넘기면 이 계획)</div>` : ''}
        <div class="l-acts">${BAT_ACT.map(([k, t, c]) => `<button class="btn ${c === 'red' ? 'go' : c === 'navy' ? 'l-navy' : ''}" data-act="l-pick" data-v="${k}">${t}</button>`).join('')}<button class="btn" data-act="l-pick" data-v="">평소대로</button>${(bs[0] || bs[1]) && v.outs < 2 ? '<button class="btn" data-act="l-pick" data-v="bunt">번트</button>' : ''}</div>
        <div class="l-look small l-1line"><span class="muted">카운트</span> ${PPM.map(([k, t]) => `<button class="btn small ${(L.ppMode || PPM0) === k ? "go" : "ghost"}" data-act="l-ppm" data-v="${k}">${t}</button>`).join("")}</div>
        ${(q => `<div class="l-look small"><span class="muted">노림 구종</span> ${LOOK_T.map(([k, t]) => `<button class="btn small ${q.t === k ? 'go' : 'ghost'}" data-act="l-look" data-v="T:${k}">${t}</button>`).join('')}</div><div class="l-look small"><span class="muted">노림 코스</span> ${LOOK_Z.map(([k, t]) => `<button class="btn small ${q.z === k ? 'go' : 'ghost'}" data-act="l-look" data-v="Z:${k}">${t}</button>`).join('')}</div>`)(lkP(L.look != null ? L.look : planOf(st, L.date).look || ''))}
        <button class="l-ppsw ${L.ppOff ? 'off' : 'on'}" data-act="l-ppoff" aria-pressed="${L.ppOff ? 'false' : 'true'}"><span class="l-ppsw-t"><b>⚾ 공마다 고르기</b><span class="tiny">${(m => L.ppOff ? (m ? `꺼짐 — ${m}까지 자동, 그때 한 번 고르고 끝까지` : "꺼짐 — 이 타석은 지금 선택대로 끝까지") : (m ? `켜짐 — ${m}까지 자동, 그 뒤 공마다 고른다` : "켜짐 — 공 하나 던질 때마다 다시 고른다"))({ S2: "2스트라이크", B3: "3볼" }[L.ppMode || PPM0] || "")}</span></span><span class="l-ppsw-k"><i>${L.ppOff ? 'OFF' : 'ON'}</i></span></button>
        ${skipRowB("l-pick\" data-v=\"__plan")}</div>`;
    else if (L.ask && L.ask.kind === 'pit') {   // 내 등판 배합 (31-6 투수 쪽 · 31-2 포수 제안 · 8-2)
      const A = L.ask; if (!A.sp && bp) A.sp = pjSug(st, bp, A.cid); const sp = A.sp, ars = pSet(st.me).map(p => p.name).filter(n => PV[n]), fo = L.pfoc || '', cr = L.pcrs || '';
      const tg = (act, cur, list) => list.map(([k, t]) => `<button class="btn small ${cur === k ? 'go' : 'ghost'}" data-act="${act}" data-v="${k}">${t}</button>`).join('');
      ctrl = `<div class="l-ask"><div class="small">등판 중 <b>${esc(st.me.name)}</b> / 상대 타자 <b>${esc(bp ? bp.name : '')}</b>${BL ? ` (오늘 ${BL.AB}타수 ${BL.H}안타)` : ''}</div>${bp ? `<div class="tiny">타자 성향: <b>${esc(pjBatTxt(st, bp))}</b></div>` : ''}<div class="l-q-big">어떻게 던질까?</div>${oppX}${sp ? `<div class="tiny">포수 ${esc(A.cname)} 리드: <b>${esc(sp.txt)}</b> — ${esc(sp.why)}</div><div class="tiny muted">${esc(btyTxt((st.bty || {})['ME|' + A.cid]))}</div>` : ''}
        <div class="l-look small l-1line"><span class="muted">카운트</span> ${PPM.map(([k, t]) => `<button class="btn small ${(L.ppModeP || PPM0) === k ? "go" : "ghost"}" data-act="l-ppmp" data-v="${k}">${t}</button>`).join("")}</div>
        <div class="l-look small"><span class="muted">주력 구종</span> ${tg('l-pfoc', fo, [['', '자동']].concat(ars.map(n => [n, n])))}</div>
        <div class="l-look small"><span class="muted">코스</span> ${tg('l-pcrs', cr, [['', '자동'], ['in', '몸쪽'], ['out', '바깥쪽'], ['high', '높게'], ['low', '낮게']])}</div>
        ${holdRow(L, v)}
        <div class="l-acts">${sp ? `<button class="btn go" data-act="l-psug">포수 리드</button>` : ''}<button class="btn ${sp ? '' : 'go'}" data-act="l-pick" data-v="">평소대로</button><button class="btn" data-act="l-pick" data-v="first">존 안 승부</button><button class="btn" data-act="l-pick" data-v="edge">유인구 활용</button></div>
        <div class="tiny l-pexp">${sp ? '<b>포수 리드</b> 포수 제안(구종·코스·운영)대로 · ' : ''}<b>평소대로</b> 존 안팎을 섞는다 · <b>존 안 승부</b> 볼넷↓ 대신 맞으면 타구가 세다 · <b>유인구 활용</b> 헛스윙↑ 대신 볼넷 위험</div>
        <div class="tiny muted">${L.ppOffP ? '공마다 고르기가 꺼져 있어서, 고른 방식으로 이 타자를 끝까지 상대한다.' : '고른 뒤 공 하나마다 구종·코스를 고른다.'} 주력 구종은 공의 절반, 코스는 그쪽으로 몰린다. 같은 배합을 자주 쓰면 타자가 읽는다 (👀)</div>
        <button class="l-ppsw ${L.ppOffP ? 'off' : 'on'}" data-act="l-ppoffp" aria-pressed="${L.ppOffP ? 'false' : 'true'}"><span class="l-ppsw-t"><b>⚾ 공마다 고르기</b><span class="tiny">${(m => L.ppOffP ? (m ? `꺼짐 — ${m}까지 맡기고, 그때 한 번 고른 뒤 다시 맡긴다` : "꺼짐 — 이 타자는 지금 배합대로 끝까지") : (m ? `켜짐 — ${m}까지 맡기고, 그 뒤 공마다 구종·코스를 고른다` : "켜짐 — 공 하나 던질 때마다 구종·코스를 고른다"))({ S2: "2스트라이크", B3: "3볼" }[L.ppModeP || PPM0] || "")}</span></span><span class="l-ppsw-k"><i>${L.ppOffP ? 'OFF' : 'ON'}</i></span></button>
        ${skipRow("l-pick\" data-v=\"__plan")}<div class="row" style="margin-top:4px;justify-content:center"><button class="l-link" data-act="l-round">타순 한 바퀴 넘기기 ›</button></div></div>`;
    }
    else if (L.ask && L.ask.kind === 'catch') ctrl = `<div class="l-ask"><div class="small">포수 <b>${esc(st.me.name)}</b> · 투수 <b>${esc(L.ask.pname)}</b> / 타자 <b>${esc(L.ask.opp)}</b>${BL ? ` (오늘 ${BL.AB}타수 ${BL.H}안타)` : ''}</div><div class="l-q-big">어떤 배합을 낼까?</div><div class="tiny muted">${esc(btyTxt((st.bty || {})[L.ask.pid + '|ME']))}</div>
        <div class="l-acts">${PIT_ACT.map(([k, t]) => `<button class="btn" data-act="l-pick" data-v="${k}">${t}</button>`).join('')}<button class="btn go" data-act="l-pick" data-v="">투수에게 맡기기</button></div><div class="tiny muted">투수가 고개를 저을 수도 있다. 진행 강도는 경기 계획에서 바꾼다.</div></div>`;
    else if (L.ask && L.ask.kind === 'run') ctrl = `<div class="l-ask"><div class="small">${L.ask.base + 1}루 주자 <b>${esc(st.me.name)}</b> · 다음 루가 비었다</div><div class="l-q-big">뛸까?</div><div class="l-acts"><button class="btn go" data-act="l-pick" data-v="steal">도루 시도</button><button class="btn" data-act="l-pick" data-v="">주루 코치 판단 따르기</button></div><div class="tiny muted">한 베이스 더 가기는 엔진 미지원이라 자동</div></div>`;
    else ctrl = `<div class="row"><button class="btn go" style="flex:2" data-act="${L.run ? 'l-pause' : 'l-gplay'}">${L.run ? '⏸ 일시정지' : isP(st.me.pos) ? '내 등판까지 ▶' : '내 타석까지 ▶'}</button></div>`;
    // 선택지는 리그·랭킹전 관전처럼 경기 그림 바로 아래에 (내려가서 누르고 다시 올라오지 않게)
    const hid = lvHide(L), benchW = !L.end && !L.ask && !lvIn(v), scBox = `<label class="small l-sconly"><input type="checkbox" data-act="l-sconly" ${scOnly() ? 'checked' : ''}> 점수만 보기</label>`;
    if (hid) return `<div class="l-wrap l-game"><div class="l-top"><button class="l-back" data-act="l-gexit">‹ 홈</button><b class="l-brand">${esc(tn(0))} @ ${esc(tn(1))}</b><span class="spacer"></span>${scBox}</div>
      <div class="panel">${sb}</div>
      <div class="panel l-going"><div class="l-ball">⚾</div><b>${L.run ? '진행 중…' : '멈춤'}</b><div class="small">${v.inn}회${off ? '말' : '초'} · ${v.score[0]} : ${v.score[1]}</div><div class="tiny muted">${benchW ? (isP(st.me.pos) ? '불펜에서 대기 중' : '벤치에서 대기 중') : isP(st.me.pos) ? '내 등판까지' : '내 타석까지'}</div></div>
      <div class="panel">${ctrl}<button class="btn block l-gskip" data-act="l-gskip" style="margin-top:6px">⏭ 경기 스킵 (바로 결과)</button></div></div>`;
    const gfxOn = !!(window.ModesUI && window.ModesUI.gfx), askTop = L.ask && L.ask.why ? `<div class="x-sit-tag alarm">⚡ 승부처 · ${esc(L.ask.why)}</div>` : '';
    return `<div class="l-wrap l-game"><div class="l-top"><button class="l-back" data-act="l-gexit">‹ 홈</button><b class="l-brand">${esc(tn(0))} @ ${esc(tn(1))}</b><span class="spacer"></span>${L.end ? `<span class="tiny muted">${esc(L.title || '')}</span>` : scBox}</div>
      <div class="panel l-sbp">${sb}</div>
      <div class="l-sit">${esc(sit)}${benchW ? ` · ${isP(st.me.pos) ? '불펜' : '벤치'} 대기 (빠르게 진행)` : ''}</div>
      ${window.ModesUI && window.ModesUI.gfx ? `<div class="panel l-pfw"><canvas id="l-pcv" width="720" height="612" data-act="l-askip" style="cursor:pointer" title="누르면 이 장면을 건너뛴다"></canvas>${(() => {   // 오늘 내 기록 + 지금 투수 투구 수 (157차 사용자 요청: 경기 그림 바로 아래, 선택 카드 위로 · 내가 던지면 이닝·자책·삼진·볼넷도)
        const np = PL ? PL.NP + (v.pendPA && v.pendPA.pit ? v.pendPA.pit.length : 0) : null, meP = pp && pp.id === 'ME';
        const lim = (pst && pst.npTarget) || 100, stm = np == null ? 0 : Math.max(0, Math.min(100, Math.round(100 * (1 - np / (lim * 1.25))))), fat = np == null ? 0 : Math.max(0, (np - PJ.fat[0] * lim) / lim), dv = Math.round(PJ.fat[1] * fat * 10) / 10;
        const stmT = np == null ? '' : ` <span class="l-stm ${stm < 25 ? 'lo' : stm < 50 ? 'mid' : ''}" title="한계 투구 수 약 ${lim}구"><i style="width:${stm}%"></i></span> <span class="num">${stm}%</span>${dv >= 0.5 ? ` <span class="l-stm-w">${meP ? '힘이 빠진다' : '지쳤다'} · 구속 −${dv}km</span>` : ''}`;
        if (meP && PL && !hideN) L.myP = `${ipTxt(PL.outs)}이닝 · ${Math.max(0, (PL.R || 0) - (PL.UE || 0))}자책 · ${PL.K || 0}삼진 · ${PL.BB || 0}볼넷`;   // 장면을 보는 동안에는 결과가 먼저 보이지 않게 앞 값
        const npT = done || np == null ? '' : meP ? `내 투구 수 <b class="num">${np}</b>구 · 체력${stmT}${L.myP ? `<div class="l-myp">${L.myP}</div>` : ""}` : `투수 ${esc(pp ? pp.name : '')} <b class="num">${np}</b>구 · 체력${stmT}<div class="l-myp">${esc(sit)}${v.pendPA ? ` · 카운트 <b class="num">${v.pendPA.bc}-${v.pendPA.sc}</b>` : ""}</div>`;   // 170차: 타자도 투수 화면처럼 두 줄 (투수 · 투구 수 · 체력 / 이닝 · 아웃 · 주자 · 카운트)
        const myL2 = myLine && !(L.ask && (L.ask.kind === "bat" || (L.ask.kind === "pitch" && !(L.pp && L.pp.me === "p")))) ? myLine : "";   // 내 타석 카드가 떠 있으면 내 기록은 카드 머리에
        return myL2 || npT ? `<div class="small muted l-myline">${myL2 ? `오늘 나: <b>${myLine}</b>` : ''}${myL2 && npT ? " · " : ""}${npT}</div>` : '';
      })()}${L.ask ? `<div class="l-ctl l-tacw">${askTop}${ctrl}</div>` : ""}<div class="l-pinfo" id="l-pinfo">${lvInfo(st, L)}</div></div>` : ""}
      <div class="panel">${!gfxOn ? askTop : ''}${L.autoN && !L.end ? `<div class="tiny muted">진행 설정(${esc(PACE[setOf(st).pace].n)})으로 ${L.autoN}번 저장 계획대로 넘겼다</div>` : ''}${gfxOn && L.ask ? '' : ctrl}${!L.end ? `${L.ask ? '' : `<button class="btn block" data-act="l-gnext" style="margin-bottom:6px">${!isP(st.me.pos) ? "⏩ 다음 내 타석까지 바로 가기" : L.qk ? "⏩ 결과 건너뛰고 바로 다음 내 차례로" : "⏩ 다음 내 차례까지 결과 보며 가기"}</button>`}<button class="btn block l-gskip" data-act="l-gskip">⏭ 경기 스킵 (바로 결과)</button>` : ''}</div>
      ${gfxOn ? "" : `<div class="panel l-field">${dia}<div class="x-outs l-outs">${[0, 1, 2].map(i => `<i class="${i < v.outs ? "on" : ""}"></i>`).join("")}</div>${mu}</div>`}  
      <div class="panel"><h3>중계</h3><div class="x-pbps">${logs}</div></div></div>`;
  }

  // ---------- S21 경기 계획·상대 분석 ----------
  function viewPlan(st) {
    const P = st.plan || (st.plan = { bat: '', pit: '', run: 'coach', game: null }), me = st.me, pit = isP(me.pos), sc = scout(st), pend = st.pend;
    const G0 = pend && P.game && P.game.date === pend.date ? P.game : null, scope = UI.pscope || (pend ? 'game' : 'season');
    const cur = scope === 'opp' && pend ? ((G0 && G0.opp) || {}) : scope === 'game' && pend ? (G0 || {}) : P, val = k => cur[k] != null ? cur[k] : P[k];
    const seg = (k, L) => `<div class="seg wrap">${L.map(([v, t]) => `<button class="${(val(k) || '') === v ? 'on' : ''}" data-act="l-plan" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div>`;
    const set = pSet(me), use = val('use') || set.map(p => p.name);
    return `<div class="l-wrap"><div class="l-top"><button class="l-back" data-act="l-pg-x">‹ 홈</button><b class="l-brand">경기 계획</b></div>
      ${pend ? `<div class="seg" style="margin-bottom:8px">${!pit ? `<button class="${scope === 'opp' ? 'on' : ''}" data-act="l-pscope" data-v="opp">이번 상대</button>` : ''}<button class="${scope === 'game' ? 'on' : ''}" data-act="l-pscope" data-v="game">이 경기 (${mdTxt(pend.date)})</button><button class="${scope === 'season' ? 'on' : ''}" data-act="l-pscope" data-v="season">시즌 기본값</button></div>` : ''}
      ${sc ? `<div class="panel"><h3>상대 분석 · ${esc(sc.opp)}</h3>${sc.rows.map(([a, b]) => `<div class="l-hrow small"><b>${esc(a)}</b> ${esc(b)}</div>`).join('')}<div class="l-hrow small"><b>나와의 전적</b> ${sc.vs.g ? `${sc.vs.g}경기 ${sc.vs.w}승 · 지난번 ${esc(sc.vs.last || '')}` : '처음 만난다'}</div></div>` : ''}
      <div class="panel"><h3>${pit ? '투구' : '타격'} 기본 작전</h3>${pit ? seg('pit', [['', '저장 배합']].concat(PIT_ACT.map(([k, t]) => [k, t]))) : seg('bat', BAT_PLAN)}${scope === 'opp' ? `<div class="small" style="margin-top:6px">${G0 && G0.opp ? G0.opp.off ? `해제됨: ${G0.opp.off.inn}회 투수 교체 (${esc(G0.opp.off.from)} → ${esc(G0.opp.off.to)}). 남은 타석은 이 경기·시즌 계획.` : G0.opp.pid ? `적용 중: ${esc(G0.opp.pname)}에게만` : '경기 시작 뒤 처음 만나는 상대 투수에게 적용한다' : '아직 정하지 않았다'}</div><div class="tiny muted">투수가 바뀌면 그 투수에게만 적용한 계획을 해제한다.</div>` : ''}
        ${me.pos === 'C' ? `<div style="margin-top:10px"><b class="small">포수 진행 강도</b><div class="seg wrap">${CAT_LV.map(([v, t]) => `<button class="${((P.cat || 'key') === v) ? 'on' : ''}" data-act="l-plan" data-k="cat" data-v="${v}">${t}</button>`).join('')}</div><div class="tiny muted">중요 상황 = 7회 이후 2점 차 이내 또는 만루. 나머지 상대는 투수에게 맡긴다.</div></div>` : ''}
        <div class="tiny muted" style="margin-top:6px">넘긴 타석·경기 스킵·자동 진행도 이 작전으로 처리한다. 적용 순서: 감독 사인 → 이번 타석 선택 → 이번 상대 → 이 경기 계획 → 시즌 기본값.</div></div>
      ${pit ? `<div class="panel"><h3>오늘 쓸 구종</h3>${set.length ? `<div class="seg wrap">${set.map(p => `<button class="${use.indexOf(p.name) >= 0 ? 'on' : ''}" data-act="l-puse" data-v="${p.name}">${p.name}</button>`).join('')}</div>` : '<div class="small muted">실전 구성 구종이 없다</div>'}<div class="tiny muted">빼면 그 경기 보정에서 제외된다. 구성 변경은 훈련실 → 내 구종.</div></div>` : `<div class="panel"><h3>주루</h3>${seg('run', [['coach', '주루 코치 판단 따르기'], ['ask', '도루 기회마다 묻기']])}<div class="tiny muted">한 베이스 더·수비 송구 선택은 엔진에 대응 작전이 없어 자동으로 둔다.</div></div>`}
      ${pit ? '' : `<div class="panel"><h3>노림수</h3>${(q => `<b class="small">구종</b><div class="seg wrap">${LOOK_T.map(([x, t]) => `<button class="${q.t === x ? 'on' : ''}" data-act="l-plan" data-k="look" data-v="${lkSet(val('look') || '', 'T:' + x)}">${t}</button>`).join('')}</div><b class="small">코스</b><div class="seg wrap">${LOOK_Z.map(([x, t]) => `<button class="${q.z === x ? 'on' : ''}" data-act="l-plan" data-k="look" data-v="${lkSet(val('look') || '', 'Z:' + x)}">${t}</button>`).join('')}</div>`)(lkP(val('look')))}<div style="margin-top:8px"><b class="small">카운트 계획</b>${seg('cnt', CNT_PLAN)}<div class="tiny muted">노림수를 어느 카운트에서 쓸지 정한다. 쓰지 않는 카운트에서는 노림수를 풀고 평소대로 친다 — 맞히면 이득도, 빗나가면 손해도 없다.</div></div><div class="tiny muted">노린 구종·코스가 오면 컨택 ×${PJ.hit[0]} · 타구 질 ×${PJ.hit[1]}, 빗나가면 반응이 늦어 손해. 보통 투수에게 아무거나 노리면 득실이 0이다 — 상대 분석의 '투구 성향'을 읽고 노려야 이득. 자동은 보정 없음. 계획의 '초구 직구'는 첫 공에 직구를 노리고 적극적으로 친다. '변화구 기다리기'는 변화구, '특정 코스'는 몸쪽을 노린다. 내 타석에서 그때그때 바꿀 수 있다.</div></div>`}</div>${bottomTabs(st)}`;
  }
  // ---------- S22 경기 후 복기 ----------
  function viewReview(st) {
    const R0 = st.review; if (!R0) return `<div class="l-wrap"><div class="l-top"><button class="l-back" data-act="l-pg-x">‹ 홈</button><b class="l-brand">복기</b></div><div class="panel small muted">아직 복기할 경기가 없다.</div></div>`;
    const c = R0.cred, pl = R0.plan || {};
    return `<div class="l-wrap"><div class="l-top"><button class="l-back" data-act="l-pg-x">‹ 홈</button><b class="l-brand">경기 후 복기</b></div>
      <div class="panel"><div class="row"><span class="l-badge ${R0.res || ''}">${{ W: '승', L: '패', T: '무' }[R0.res] || '·'}</span><b>${esc(R0.title || '')} vs ${esc(R0.opp || '')}</b><span class="spacer"></span>${R0.sc ? `<b class="num">${R0.sc[0]} : ${R0.sc[1]}</b>` : ''}</div><div class="small" style="margin-top:6px">내 기록: <b>${esc(R0.line)}</b></div></div>
      <div class="panel"><h3>계획 대비 결과</h3><div class="small muted">계획: ${R0.pit ? `투구 ${TAC_KO[pl.pit || '']}${pl.use ? ` · 구종 ${pl.use.join('·')}` : ''}` : `타격 ${BAT_KO[pl.bat || '']} · 주루 ${pl.run === 'ask' ? '기회마다 묻기' : '코치 판단'}`}</div>
        ${R0.oppPlan ? `<div class="small muted">이번 상대 계획: ${BAT_KO[R0.oppPlan.bat || '']} — ${R0.oppPlan.off ? `${R0.oppPlan.off.inn}회 투수 교체(${esc(R0.oppPlan.off.from)} → ${esc(R0.oppPlan.off.to)})로 해제` : R0.oppPlan.pname ? `${esc(R0.oppPlan.pname)} 상대 끝까지 적용` : '적용 안 됨'}</div>` : ''}
        ${R0.picks.length ? R0.picks.map((x, i) => `<div class="l-hrow small"><b>${R0.pit ? `${esc(x.opp)} 상대` : `${i + 1}번째 타석${x.opp ? ` (투수 ${esc(x.opp)})` : ''}`}</b> ${esc((R0.pit ? TAC_KO : BAT_KO)[x.tac || ''] || x.tac)} → ${esc(x.res || '-')}</div>`).join('') : '<div class="small muted">타석·상대 타자별 기록 없음 (출전하지 않았거나 계획 없이 처리)</div>'}
        <div class="tiny muted" style="margin-top:6px">${R0.pit ? '구종별 사용률·스트라이크율, 좌우 결정구' : '노린 공이 온 횟수, 볼 스윙·놓친 스트라이크'}: 기록 수집 전 (엔진이 공 단위 결과를 주지 않아 추정하지 않는다).</div></div>
      <div class="panel"><h3>오늘 받은 크레딧</h3>${c ? `<div class="l-cells"><div><span>출전 몫</span><b class="num">+${c.play}</b></div><div><span>성적 몫</span><b class="num">+${c.perf}</b></div><div><span>합계</span><b class="num">+${r2(c.play + c.perf)}</b></div></div>` : '<div class="small muted">-</div>'}<div class="tiny muted">기준 시즌의 양(출전 60)과 질(성과 40) 비율.</div></div>
      <div class="panel small">다음 일정: <b>${R0.next ? dTxt(R0.next) : '미정'}</b></div>
      <div class="row" style="gap:6px"><button class="btn" style="flex:1" data-act="l-room" data-v="train">해당 항목 훈련 추가</button><button class="btn" style="flex:1" data-act="l-pg" data-v="plan">다음 경기 계획 수정</button><button class="btn go" style="flex:1" data-act="l-rv-inv">크레딧 투자</button></div></div>${bottomTabs(st)}`;
  }
  // ---------- S20 내 구종 ----------
  function pitchPanel(st) {
    const me = st.me; if (!me.pitches) initPitches(st);
    const L = me.pitches, nSet = pSet(me).length, md = pitchMods(me);
    const row = p => {
      const f = PITCH[p.name] === 'F', at = [['velo', '구속'], ['control', '제구'], ['movement', f ? '구위' : '움직임']];
      const stage = p.stage === 'LEARNING' ? `연습 ${p.sessions}/${B_PITCH.sessions}` : p.stage === 'BULLPEN' ? `불펜 점검 (최근 ${(p.bp || []).slice(-3).join('·') || '-'}/20)` : p.stage === 'GAME_TEST' ? `실전 시험 ${p.test || 0}/${B_PITCH.test}구` : PSTAGE.READY;
      return `<div class="l-pitch"><div class="row"><b>${p.name}</b><span class="l-chip">${f ? '직구 계열' : '변화구'}</span><span class="l-chip ${p.stage === 'READY' ? '' : 'red'}">${stage}</span><span class="spacer"></span>${p.stage === 'READY' ? `<button class="btn small ${p.inSet ? 'go' : ''}" data-act="l-pset" data-v="${p.name}">${p.inSet ? '실전 구성 ✓' : '실전에 넣기'}</button>` : `<button class="btn small ${st.tr.pitchT === p.name ? 'go' : ''}" data-act="l-ptarget" data-v="${p.name}">${st.tr.pitchT === p.name ? '연습 중 ✓' : '이걸 연습'}</button>`}</div>
        <div class="row small" style="gap:10px;margin-top:4px">${at.map(([a, t]) => { const c = pAttrCost(me, p, a); return `<span>${t} <b class="num">${dispV(pVal(me, p, a))}</b><span class="tiny muted">(${p.attrs[a] >= 0 ? '+' : ''}${p.attrs[a]})</span> <button class="btn small" data-act="l-pbuy" data-v="${p.name}" data-k="${a}" ${c == null || c > st.credit ? 'disabled' : ''}>＋${c == null ? '' : ` ${c}`}</button></span>`; }).join('')}</div><div class="tiny muted">${p.year}년부터 · 구종별 성적: 기록 수집 전</div></div>`;
    };
    const can = Object.keys(PITCH).filter(n => !L.some(p => p.name === n));
    return `<div class="panel"><h3>내 구종 <span class="tiny muted">보유 ${L.length}/${B_PITCH.own} · 실전 ${nSet}/${B_PITCH.set} · 크레딧 ${r2(st.credit)}</span></h3>${L.map(row).join('')}
      <div class="tiny muted" style="margin-top:6px">경기 보정: 구속 ${md.vel >= 0 ? '+' : ''}${md.vel} · 구위 ${md.stf >= 0 ? '+' : ''}${md.stf} · 변화구 ${md.brk >= 0 ? '+' : ''}${md.brk} · 제구 ${md.ctl >= 0 ? '+' : ''}${md.ctl} — 구종 성능과 능력치 차이 ×0.2(제구 ×0.1) + 구종 수 보정, 각 ±4 안</div></div>
      <div class="panel"><h3>새 구종 익히기</h3><div class="tiny muted">연습 3회 → 불펜 20구 중 스트라이크 10개 → 실전 5구 → 실전 가능. 훈련실의 '구종 연습'·'불펜 투구'로 진행한다.</div>${L.length < B_PITCH.own ? `<div class="l-pospick">${can.map(n => `<button class="btn small" data-act="l-plearn" data-v="${n}">${n}</button>`).join('')}</div>` : '<div class="small muted">보유 최대 6개</div>'}</div>`;
  }
  // ---------- 만들기 (S02 선수 · S03 배분 · S04 학교) ----------
  const REGIONS = ['서울', '경기', '인천', '강원', '충청', '대전', '전라', '광주', '경상', '대구', '부산', '울산', '제주'];
  const SCH_TIER = i => i < 6 ? 'strong' : i < 16 ? 'mid' : 'weak';
  function cInit() { const R = Math.random; UI.c = { step: 1, name: '', num: 1 + Math.floor(R() * 99), pos: 'SS', bats: 'R', throws: 'R', h: 172 + Math.floor(R() * 16), w: 68 + Math.floor(R() * 20), region: REGIONS[Math.floor(R() * REGIONS.length)], dir: '밸런스', bg: 'none', school: null, r: {}, avatar: 1 + Math.floor(R() * 999), seed: (Date.now() ^ Math.floor(R() * 1e9)) >>> 0 }; for (const k of BAT.concat(PIT)) UI.c.r[k] = 40; }
  // 학교별 미리보기: 같은 시드로 실제 입학 때와 같은 팀을 만들어 내 포지션 경쟁자를 센다
  function schPreview(c, name, tier) {
    const fake = { seed: c.seed, school: tier, schoolName: name, me: { pos: c.pos } };
    hwNew(fake); const team = hwRoster(fake, 'HS', 2027), slot = c.pos;
    const same = team.filter(p => p.pos === slot);
    const me = { r: Object.assign({}, c.r), pos: c.pos }; for (const k of BAT.concat(PIT)) if (me.r[k] == null) me.r[k] = 40;
    const mine = M.dispOvr(me.r, slot);
    const rank = same.filter(p => M.dispOvr(p.r, slot) > mine).length + 1;
    let first = null; try { fake.hs = newHsYear(fake, 1); first = hsNext(fake); } catch (e) { first = null; }   // 첫 경기 미리보기 (빠져 있던 값)
    const t = hkTypeOf(name, tier), T0 = HK.T[t], sch = fake.hw.sch.slice().sort((a, b) => b.base - a.base), nat = sch.findIndex(x => x.id === 'HS') + 1;   // 33-1 선택 화면 항목
    const youth = clamp(Math.round(rng(fake, 'mgr|hs|' + name)() * 8 - 4) + T0.youth, -4, 6), sc = T0.scout * ((T0.tr === 'P' && isP(c.pos)) || (T0.tr === 'B' && !isP(c.pos)) ? HK.scPos : 1) * ({ strong: 1.15, mid: 1, weak: 0.85 }[tier] || 1) * (c.bg && MB.T[c.bg] ? MB.T[c.bg].sc : 1);
    return { n: same.length, rank, best: same.length ? Math.max(...same.map(p => M.dispOvr(p.r, slot))) : 0, first, t, nat, of: sch.length, role: rank === 1 ? '주전 후보' : rank === 2 ? '주전 경쟁' : '백업', youth: hkYouthTxt(youth), fac: T0.fac, sc: hkScoutTxt(sc) };
  }
  function viewCreate() {
    if (!UI.c) cInit(); const c = UI.c, keys = isP(c.pos) ? PIT : BAT, sum = keys.reduce((a, k) => a + c.r[k], 0), left = 240 - sum;
    const steps = ['선수 정보', '능력치 배분', '학교 선택'];
    const head = `<div class="l-top"><button class="l-back" data-act="${c.step > 1 ? 'l-c-step' : 'home'}" data-v="${c.step - 1}">‹ ${c.step > 1 ? '이전' : '골글'}</button><b class="l-brand">새 인생 · ${c.step}/3 ${steps[c.step - 1]}</b></div>
      <div class="l-steps">${steps.map((s, i) => `<span class="${i + 1 === c.step ? 'on' : i + 1 < c.step ? 'done' : ''}">${i + 1}. ${s}</span>`).join('')}</div>`;
    const msg = UI.msg ? `<div class="panel x-msg small">${esc(UI.msg)}</div>` : ''; UI.msg = '';
    let body;
    if (c.step === 1) {
      const dirs = isP(c.pos) ? ['구위', '제구', '변화구', '이닝이터', '밸런스'] : ['교타', '장타', '출루', '기동', '수비', '밸런스'];
      body = `<div class="panel"><h3>골든글러브 인생모드</h3><div class="small">고1 입학부터 은퇴까지, 야구선수 한 명의 인생. 리그와 10개 구단은 알아서 돌아가고, 나는 소식함으로 소식을 받으며 내 경기를 뛴다. 한 판 약 45분, 이 기기에 자동 저장된다.</div></div>
      <div class="panel"><h3>선수</h3>
        <label class="small">이름 <input id="lc-name" class="inp" maxlength="12" value="${esc(c.name)}" placeholder="1~12자"></label>
        <label class="small" style="margin-left:8px">등번호 <input id="lc-num" class="inp" type="number" min="0" max="99" value="${c.num}" style="width:60px"></label>
        <div class="tiny muted" style="margin:10px 0 4px">타자 / 투수 (이도류는 나중 패치) · 주 포지션</div>
        <div class="seg wrap">${POS.filter(([k]) => k !== 'RP').map(([k, t]) => k === 'SP' ? ['P', '투수'] : [k, t]).map(([k, t]) => `<button class="${c.pos === k || (k === 'P' && isP(c.pos)) ? 'on' : ''}" data-act="l-c-pos" data-v="${k}">${t}</button>`).join('')}</div>
        <div class="row" style="margin-top:10px;gap:14px"><span class="small">타격 <span class="seg">${[['R', '우타'], ['L', '좌타']].map(([k, t]) => `<button class="${c.bats === k ? 'on' : ''}" data-act="l-c-bats" data-v="${k}">${t}</button>`).join('')}</span></span><span class="small">투구 <span class="seg">${[['R', '우투'], ['L', '좌투']].map(([k, t]) => `<button class="${c.throws === k ? 'on' : ''}" data-act="l-c-thr" data-v="${k}">${t}</button>`).join('')}</span></span></div>
        <div class="row" style="margin-top:10px;gap:8px"><label class="small">키 <input id="lc-h" class="inp" type="number" value="${c.h}" style="width:64px">cm</label><label class="small">체중 <input id="lc-w" class="inp" type="number" value="${c.w}" style="width:60px">kg</label><label class="small">출신 <select id="lc-reg" class="inp">${REGIONS.map(r => `<option ${c.region === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label></div>
        <div class="tiny muted">신체·출신은 프로필과 기사에만 쓰고 능력치를 주지 않는다.</div>
        <div class="tiny muted" style="margin:10px 0 4px">희망 유형 (훈련 추천·자동 투자 방향, 나중에 바꿀 수 있다)</div>
        <div class="seg wrap">${dirs.map(d => `<button class="${c.dir === d ? 'on' : ''}" data-act="l-c-dir" data-v="${d}">${d}</button>`).join('')}</div>
        <div class="tiny muted" style="margin:10px 0 4px">중학교 배경 — 능력치는 주지 않고 첫 소식·감독의 기대·스카우트 관심·고교 첫 사건만 달라진다</div>
        <div class="seg wrap">${Object.entries(MB.T).map(([k, t]) => `<button class="${(c.bg || 'none') === k ? 'on' : ''}" data-act="l-c-bg" data-v="${k}">${t.n}</button>`).join('')}</div>
        <div class="tiny muted">스카우트 관심: ${hkScoutTxt((MB.T[c.bg || 'none'] || MB.T.none).sc)}</div></div>
      <button class="btn go block" data-act="l-c-step" data-v="2">다음: 능력치 배분 ›</button>`;
    } else if (c.step === 2) {
      body = `<div class="panel"><h3>능력치 배분 <span class="chip ${left ? 'red' : ''}">남은 점수 ${left}</span></h3>
        <div class="tiny muted" style="margin-bottom:6px">한 능력치를 내리면 남은 점수가 생기고, 그 점수로 다른 능력치를 올린다. 숨은 잠재력은 플레이할 때마다 새로 정해진다.</div>
        ${keys.map(k => `<div class="row l-alloc"><span style="width:60px">${KO[k]}${(DIRS[c.dir] || []).indexOf(k) >= 0 ? ' <span class="l-rec">추천</span>' : ''}</span><button class="btn small" data-act="l-c-r" data-k="${k}" data-v="-1">−</button><b class="num" style="width:34px;text-align:center">${dispV(c.r[k])}</b><button class="btn small" data-act="l-c-r" data-k="${k}" data-v="1">＋</button></div>`).join('')}
        <div class="row" style="margin-top:6px"><button class="btn small ghost" data-act="l-c-reset">초기화</button><span class="spacer"></span><span class="small">OVR <b>${M.dispOvr(c.r, c.pos)}</b></span></div></div>
      <button class="btn go block" data-act="l-c-step" data-v="3" ${left ? 'disabled' : ''}>다음: 학교 선택 ›</button>`;
    } else {
      const list = HS_NAMES.map((n, i) => ({ n, tier: SCH_TIER(i) }));
      const sel = c.school;
      body = `<div class="panel"><h3>학교 선택</h3><div class="tiny muted">명문고가 무조건 유리하지는 않다. 경기에 많이 나가면 크레딧이 쌓이므로 약체 학교에서 많이 뛰는 것도 좋은 전략이다. 내 포지션(${POS_KO[c.pos]}) 기준.</div></div>
      <div class="l-schools">${list.map(x => { const p = schPreview(c, x.n, x.tier); return `<button class="l-sch${sel === x.n ? ' on' : ''}" data-act="l-c-sch" data-v="${esc(x.n)}" data-t="${x.tier}"><b>${esc(x.n)}</b><span class="l-chip">${HK.T[p.t].n}</span><span class="tiny">전국 전력 ${p.nat}위/${p.of} · 같은 포지션 ${p.n}명 · 예상 보직 ${p.role}</span><span class="tiny">감독 육성 성향 ${p.youth} · 훈련 시설 ${p.fac} · 스카우트 방문 ${p.sc}</span><span class="tiny muted">${HK.T[p.t].f} / ${HK.T[p.t].w}</span>${p.first ? `<span class="tiny muted">첫 경기 ${mdTxt(p.first.date)} ${esc(p.first.tour)}</span>` : ''}</button>`; }).join('')}</div>
      ${createSet(c)}<button class="btn go block" data-act="l-c-start" ${sel ? '' : 'disabled'}>${sel ? `${esc(sel)} 입학 · 인생 시작` : '학교를 고르세요'}</button>`;
    }
    const prev = doneList();
    return `<div class="l-wrap">${head}${msg}${body}${prev.length && c.step === 1 ? `<div class="panel"><h3>은퇴 기록</h3>${prev.slice(0, 8).map(x => `<div class="small">${esc(x.name)} · ${POS_KO[x.pos] || x.pos} · ${kAge(x.age)}세 은퇴 · 최고 OVR ${x.peak} · ${esc(x.team)}${x.aw ? ` · 수상 ${x.aw}` : ''}</div>`).join('')}</div>` : ''}</div>`;
  }
  function createSet(c) {
    const seg = (k, cur, opts) => `<div class="seg wrap">${Object.entries(opts).filter(([v]) => v !== 'custom').map(([v, t]) => `<button class="${cur === v ? 'on' : ''}" data-act="l-c-set" data-k="${k}" data-v="${v}">${esc(t.n)}</button>`).join('')}</div>`;
    const d = c.diff || 'norm', p = c.pace || 'full';
    return `<div class="panel small"><b>주전 경쟁을 얼마나 어렵게 할까?</b>${seg('diff', d, DIFF)}<div class="tiny muted">${esc(DIFF[d].d)}</div><div style="margin-top:6px"><b>경기에서 얼마나 자주 선택할까?</b></div>${seg('pace', p, PACE)}<div class="tiny muted">${esc(PACE[p].d)} · 나중에 설정에서 바꿀 수 있다</div></div>`;
  }
  function readCreate() {
    const c = UI.c; if (!c) return; const g = id => document.getElementById(id);
    if (g('lc-name')) c.name = g('lc-name').value.trim();
    if (g('lc-num')) c.num = clamp(parseInt(g('lc-num').value, 10) || 0, 0, 99);
    if (g('lc-h')) c.h = clamp(parseInt(g('lc-h').value, 10) || 175, 150, 210);
    if (g('lc-w')) c.w = clamp(parseInt(g('lc-w').value, 10) || 75, 45, 140);
    if (g('lc-reg')) c.region = g('lc-reg').value;
  }
  function viewRetired(st) {
    const f = st.final, me = st.me, C = f.C || careerSum(st), pit = isP(me.pos), b = C.tot.b, p = C.tot.p;
    const avg = b.AB ? (b.H / b.AB).toFixed(3).replace(/^0/, '') : '---', opsT = b.PA ? C.ops.toFixed(3).replace(/^0/, '') : '---', eraT = p.outs ? C.era.toFixed(2) : '---';
    const hsRows = st.hist.filter(h => /^고|^대/.test(h.lv || ''));
    const key = /입학|첫|전국|대표|지명|입단|진학|데뷔|FA|트레이드|우승|MVP|골든|은퇴|명예|영구|전역|입대|부상 \(장기/;
    const tl = st.log.filter(x => key.test(x.txt));
    const L = doneList(), pick = UI.recPick || [], srt = L.map((x, i) => Object.assign({ i }, x)).sort((a, c) => (c.score || 0) - (a.score || 0));
    const cmp = pick.length === 2 ? pick.map(i => L[i]).filter(Boolean) : [];
    return `<div class="l-wrap"><div class="l-top"><button class="l-back" data-act="home">‹ 골글</button><b class="l-brand">은퇴 결산</b></div>
      <div class="panel" style="text-align:center"><canvas class="l-av big" width="16" height="16" data-av="${me.avatar}" data-color="${esc(teamColor(st))}"></canvas><h3>${esc(me.name)}${C.hof ? ' 🏛' : ''}${C.rn ? ` · #${me.num} 영구결번` : ''}</h3><div class="small"><i>“${esc(f.line || '')}”</i></div><div class="small">${esc(f.why)} · ${esc(f.team)}</div>${opLine(f)}${mtLine(f)}<div class="tiny muted">최고 OVR ${f.peak} · 통산 WAR ${C.war} · 커리어 점수 ${C.score} · 통산 수입 ${wonTxt(f.earned || 0)}</div>${(f.titles || []).length ? `<div class="small" style="margin-top:4px">${f.titles.map(t => `<span class="l-chip">🎖 ${esc(t)}</span>`).join(' ')}</div>` : ''}</div>
      <div class="panel small"><h3>1군 통산</h3>${pit ? `${p.G || 0}경기 ${Math.floor((p.outs || 0) / 3)}이닝 · 평균자책점 ${eraT} · ${p.W || 0}승 ${p.L || 0}패 ${p.HD || 0}홀드 ${p.SV || 0}세이브 · ${p.K || 0}탈삼진` : `${b.G || 0}경기 · 타율 ${avg} · ${b.HR || 0}홈런 ${b.RBI || 0}타점 ${b.SB || 0}도루 · OPS ${opsT}`}</div>
      <div class="panel small"><h3>명예의 전당 ${C.hof ? '✅ 헌액' : `— ${C.G.filter(g => g[2]).length}/${HOF.need}`}</h3>${C.G.filter(g => g[2] || !(/이도류/.test(g[0]) || (pit ? /안타|홈런|도루|OPS/ : /승$|세이브|탈삼진|ERA|투수상/).test(g[0]))).map(g => `<div class="l-hof${g[2] ? ' ok' : ''}"><span>${g[2] ? '✅' : '·'} ${esc(g[0])}</span><span>${esc(String(g[1]))}</span></div>`).join('')}
        <div class="tiny muted" style="margin-top:4px">기존 골글 기준 20개 + 인생모드 구원투수 기준 2개(세이브왕 3회 · 20세이브 시즌 10회) 중 ${HOF.need}개 이상. 영구결번: 한 구단 ${RETNUM.seasons}시즌 · 그 팀 WAR ${RETNUM.war} · 그 팀 주요 개인상 ${RETNUM.aw}회 ${C.rn ? `→ ${esc(C.rn)} ✅` : '→ 해당 없음'}</div></div>
      ${st.lc ? `<div class="panel small"><h3>🏆 도전과제 ${(f.lc || []).length}/${LC.L.length}</h3>${(f.lc || []).length ? `<div class="small" style="margin-bottom:4px">${f.lc.map(n => `<span class="l-chip">${esc(n)}</span>`).join(' ')}</div>` : ''}${lcRows(st)}</div>` : ''}
      ${f.aw.length ? `<div class="panel small"><h3>수상</h3>${f.aw.map(a => `<div>🏅 ${esc(a)}</div>`).join('')}</div>` : ''}
      ${hsRows.length ? `<div class="panel small"><h3>고교·대학 기록</h3>${hsRows.map(h => `<div>${esc(h.lv)} ${esc(h.team || '')} · ${h.s ? esc(statLine(h.s)) : ''}</div>`).join('')}</div>` : ''}
      ${histTab(st)}
      <div class="panel small"><h3>커리어 타임라인</h3>${(tl.length ? tl : st.log).map(x => `<div>${kAge(x.age)}세 · ${esc(x.txt)}</div>`).join('')}${st.mentor ? `<div class="tiny muted" style="margin-top:4px">💌 제자 ${esc(st.mentor.name)}: "선배님 덕분에 여기까지 왔습니다."</div>` : ''}</div>
      ${UI.msg ? `<div class="panel x-msg small">${esc(UI.msg)}</div>` : ''}${(UI.msg = '', '')}
      ${f.vault ? '<div class="panel small">🗂️ 골글 보관함에 넣었다</div>' : (st.hist.some(h => h.k) ? `<button class="btn block" data-act="l-vault">🗂️ 은퇴 카드를 골글 보관함에 넣기${C.hof ? ' (금테)' : ''}</button>` : '')}
      <div class="panel small"><h3>내 인생 기록실 (${L.length})</h3><div class="tiny muted">두 인생을 눌러 비교한다. 1위가 내 최고 인생.</div>${srt.slice(0, 20).map((x, r) => `<button class="l-hrow l-rec${pick.indexOf(x.i) >= 0 ? ' me' : ''}" data-act="l-rec" data-v="${x.i}">${r === 0 ? '👑 ' : ''}${esc(x.name)} · ${POS_KO[x.pos] || x.pos} · ${kAge(x.age)}세 은퇴 · WAR ${x.war != null ? x.war : '-'} · 점수 ${x.score != null ? x.score : '-'}${x.hof ? ' · 🏛' : ''}${x.rn ? ' · 결번' : ''}</button>`).join('')}
        ${cmp.length === 2 ? `<div class="l-cmp">${['name', 'pos', 'age', 'war', 'score', 'peak', 'aw'].map(k => `<div class="l-ctr"><span>${{ name: '이름', pos: '포지션', age: '은퇴 나이', war: '통산 WAR', score: '커리어 점수', peak: '최고 OVR', aw: '수상 수' }[k]}</span><span>${esc(String(k === 'pos' ? POS_KO[cmp[0][k]] || cmp[0][k] : cmp[0][k] != null ? cmp[0][k] : '-'))}</span><span>${esc(String(k === 'pos' ? POS_KO[cmp[1][k]] || cmp[1][k] : cmp[1][k] != null ? cmp[1][k] : '-'))}</span></div>`).join('')}</div>` : ''}</div>
      <button class="btn go block" data-act="l-new" style="margin-top:10px">새 인생 시작</button><button class="btn block" data-act="l-new-same" style="margin-top:6px">같은 세계로 새 인생</button></div>`;
  }

  // ---------- 시상 애니메이션 (기존 커리어 모드 시상식과 같은 연출) ----------
  const awIcon = a => /MVP/.test(a) ? '👑' : /골든글러브/.test(a) ? '🧤' : /신인/.test(a) ? '🌱' : /투수/.test(a) ? '⚾' : /우승/.test(a) ? '🏆' : /왕$|1위/.test(a) ? '🥇' : '🏅';
  function showAward(st) {
    const a = st.awPend[0]; if (!a) return false;   // 계속을 눌러야 큐에서 뺀다
    const colors = ['#d4a52f', '#f5d76e', '#ffffff', '#c4352b', '#8fb3ff']; let conf = '';
    for (let i = 0; i < 36; i++) conf += `<i style="left:${(i * 43) % 100}%;background:${colors[i % colors.length]};animation-delay:${(1 + (i * 0.12) % 1.8).toFixed(2)}s;animation-duration:${(2.4 + (i % 5) * 0.3).toFixed(2)}s"></i>`;
    const list = a.list, top = list.find(x => /MVP/.test(x)) || list[0], me = st.me, nw = a.nw;
    G().$modal.innerHTML = `<div class="tro-overlay aw-overlay" data-act="l-aw-ok"><div class="hof-confetti">${conf}</div><div class="tro-box">
      <div class="aw-stage"><div class="aw-spot"></div><canvas class="aw-av" width="16" height="16"></canvas><div class="aw-medal${!nw && awIcon(top) === '👑' ? ' crown' : ''}">${nw ? esc(nw.ic) : awIcon(top)}</div><div class="aw-podium">${esc(String(st.date || '').slice(0, 4))}</div></div>
      <div class="hof-kicker">${nw ? esc(nw.k) : a.cup ? 'CHAMPIONS' : 'AWARDS'}</div>
      <div class="tro-big">${list.length > 1 ? `${list.length}관왕!` : esc(list[0])}</div>
      ${list.length > 1 ? `<div class="awc-list">${list.map((x, i) => `<span style="animation-delay:${(1.05 + i * 0.16).toFixed(2)}s">${awIcon(x)} ${esc(x)}</span>`).join('')}</div>` : ''}
      <div class="tro-msg">${nw ? esc(nw.m || '') : `${esc(me.name)}, ${a.cup ? '우승컵을 번쩍 들어 올렸다!' : '시상대에 올랐다!'}`}</div>
      <button class="btn go" data-act="l-aw-ok">계속</button></div></div>`;
    const cv = G().$modal.querySelector('.aw-av'); if (cv) G().drawAvatar(cv, me.avatar || 1, teamColor(st));
    return true;
  }
  function after() {
    document.querySelectorAll('canvas.l-av').forEach(cv => G().drawAvatar(cv, +cv.dataset.av || 1, cv.dataset.color));
    document.querySelectorAll("canvas.x-av").forEach(cv => G().drawAvatar(cv, +cv.dataset.av || 1, cv.dataset.color));   // 174차 라인업 그림
    if (UI.live && UI.page === 'game' && !UI.live.raf && document.getElementById('l-pcv')) UI.live.raf = requestAnimationFrame(lvLoop);   // 경기 그림
    if (G().App.view === 'l-main' && UI.page !== 'game') linkNames(document.querySelector('.l-wrap'));
    const st = load();
    if (st && !UI.busy && UI.page !== 'game' && st.awPend && st.awPend.length && !awcHeld(st) && !G().$modal.querySelector('.aw-overlay')) showAward(st);
  }

  // ================================================================
  // 180차 (사용자 요청): 선수 상세 — 어디서든 선수 이름을 누르면 능력치 · 시즌별 성적 · 계약 · 수상을 본다
  // ================================================================
  const PHB = ['G', 'PA', 'AB', 'H', 'D', 'T', 'HR', 'RBI', 'R', 'BB', 'K', 'SB'], PHP = ['G', 'GS', 'W', 'L', 'SV', 'HLD', 'outs', 'H', 'HR', 'BB', 'K', 'ER'];
  const PH = { keep: 15, gone: 6 };   // 선수마다 최근 15시즌 · 리그를 떠난 지 6년이 지나면 지운다 (저장 용량)
  // 시즌 끝: 리그 전체 선수의 그해 1군 기록을 적어 둔다. 신인왕 자격도 여기서 갱신한다
  function phSave(st, lg) {
    const cur = lg.cur, y = lg.year, P = st.ph || (st.ph = {}); if (!cur || !cur.stats) return;
    const W = {}; try { const S1 = M.leagueSummary(lg, false).stats; for (const r of S1.bat) W['b' + r.n + r.t] = r.war; for (const r of S1.pit) W['p' + r.n + r.t] = r.war; } catch (e) { }
    for (const id in cur.stats) {
      if (id === 'ME') continue; const s = cur.stats[id], p = lg.players[id]; if (!p || !(s.b.PA || s.p.outs)) continue;
      const pit = isP(p.pos), L = P[id] || (P[id] = []); if (L.length && L[L.length - 1][0] === y) continue;
      L.push([y, s.t, pit ? 1 : 0, W[(pit ? 'p' : 'b') + p.name + s.t] || 0].concat((pit ? PHP : PHB).map(k => (pit ? s.p : s.b)[k] || 0))); if (L.length > PH.keep) L.shift();
    }
    for (const id in P) if (P[id][P[id].length - 1][0] < y - PH.gone) delete P[id];
    const U = lg.rkUsed, N = lg.rkUsed = {};   // 신인왕: 입단 5년 안 · 앞선 시즌까지 60타석·30이닝 이하 (KBO 기준)
    for (const id in lg.players) { const p = lg.players[id]; if (!p.rookie || y - p.rookie > 5) continue; const c = (P[id] || []).reduce((a, r) => a + (r[2] ? r[10] / 1.5 : r[5]), 0); if (c > 60 || (!U && p.rookie < y)) N[id] = 1; }
    if (lg.rkMe) { const c = rkUse(st), s = cur.stats.ME; if (c[0] + (s ? s.b.PA : 0) > 60 || c[1] + (s ? s.p.outs : 0) > 90 || y - lg.rkMe >= 4) N.ME = 1; }
  }
  function rkUse(st) { return (st.hist || []).reduce((a, h) => h.k ? [a[0] + h.k.b.PA, a[1] + h.k.p.outs] : a, [0, 0]); }   // 앞선 시즌까지 내 1군 [타석, 아웃]
  const phObj = r => { const o = {}; (r[2] ? PHP : PHB).forEach((k, i) => { o[k] = r[4 + i]; }); return o; };
  function teamOfAny(lg, id) { for (const t of lg.teams) if (t.roster.indexOf(id) >= 0) return t.id; return inFr(lg, id); }
  // 다른 선수의 계약: FA 계약은 실제로 맺은 조건, 나머지는 능력과 연차로 낸 추정 연봉 [기본값 M9]
  const aiV = o => clamp((o - 46.7) * 2.4, 5, 100);
  function ctAny(st, lg, id) {
    const p = lg.players[id], y = lg.year, D = (st.pct || {})[id]; if (!p) return null;
    const o = M.dispOvr(p.r, p.pos), yrs = p.rookie ? Math.max(1, y - p.rookie + 1) : Math.max(1, (p.age || 25) - 19);
    if (D && y <= D.y1) return { kind: D.kind, y0: D.y0, y1: D.y1, aav: D.aav, total: D.total, yrs, sub: pctSub(D) };
    if (p.foreign) return { kind: '외국인 선수 계약', y0: y, y1: y, aav: Math.round(faBase(aiV(o)) * 1.3 / 1000) * 1000, yrs: null, est: 1 };
    const k = Math.min(1, 0.06 + 0.11 * (yrs - 1)), aav = Math.max(B.money.minSal, Math.round(faBase(aiV(o)) * k / 100) * 100);
    return { kind: yrs <= 3 ? '신인급 연봉 계약' : '1년 연봉 계약', y0: y, y1: y, aav, yrs, left: Math.max(0, 8 - yrs), est: 1 };
  }
  function ctNew(st, id, y, kind, o) {   // FA 계약 조건: 기간 2~4년 (34세부터 1~2년)
    const p = proLg(st).players[id], R = rng(st, 'pct|' + y + '|' + id), old = p && p.age >= 33, yrs = old ? 1 + Math.floor(R() * 2) : 2 + Math.floor(R() * 3), aav = Math.round(faBase(aiV(o)) * (0.9 + R() * 0.3) / 1000) * 1000;
    const total = aav * yrs, bon = yrs >= 2 ? Math.round(total * (0.3 + R() * 0.2) / 1000) * 1000 : 0, opt = Math.round(total * R() * 0.25 / 1000) * 1000;   // 181차: 계약금 30~50% · 옵션 0~25% [기본값 M9]
    const D = { kind, y0: y + 1, y1: y + yrs, aav, total, yrs, bon, sal: Math.round((total - bon) / yrs / 100) * 100, opt }; (st.pct || (st.pct = {}))[id] = D;
    for (const k in st.pct) if (st.pct[k].y1 < y) delete st.pct[k];
    return D;
  }
  const pctTxt = D => `${D.yrs}년 총액 ${wonTxt(D.total + (D.opt || 0))}`;
  const pctSub = D => D.sal ? `${D.bon ? `계약금 ${wonTxt(D.bon)} · ` : ''}연봉 ${wonTxt(D.sal)}${D.opt ? ` · 옵션 최대 ${wonTxt(D.opt)}` : ''}` : `연 ${wonTxt(D.aav)}`;
  const pn = (id, name) => id && id !== 'ME' ? `<span class="l-pn" data-act="l-pl" data-v="${esc(String(id))}">${esc(name)}</span>` : esc(name);
  // 이름 → 선수 찾기 (지금 명단 > 떠난 선수 > 고교 선수 > 드래프트 기록)
  function nmIdx(st) {
    const I = new Map(), me = st.me.name, put = (n, id, w, t) => { if (!n || n === me || n.length < 2) return; const L = I.get(n) || []; if (!L.some(x => x.id === id)) L.push({ id, w, t }); I.set(n, L); }, lg = proLg(st);
    if (lg) { const on = {}; for (const t of lg.teams) for (const id of t.roster.concat(t.fr || [])) on[id] = t.name; for (const id in lg.players) { const p = lg.players[id]; if (p && p.r) put(p.name, id, on[id] ? 200 + M.dispOvr(p.r, p.pos) : 100, on[id] || ''); } }
    if (st.phase === 'hs' && st.hw && st.hs) for (const s of st.hw.sch) for (const p of hwRoster(st, s.id, st.hs.year)) put(p.name, p.id, 180, s.name);
    for (const y in st.drafts || {}) for (const p of st.drafts[y].picks) if (p[3] !== 'ME') put(p[4], lg && lg.players['W:' + p[3]] ? 'W:' + p[3] : `D:${y}:${p[1]}`, 20, p[5]);
    for (const L of I.values()) L.sort((a, b) => b.w - a.w);
    return I;
  }
  function linkNames(root) {
    const st = load(); if (!st || !root) return; let I; try { I = nmIdx(st); } catch (e) { return; } if (!I.size) return;
    const names = [...I.keys()].sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), rx = new RegExp('(' + names.join('|') + ')', 'g'), todo = [];
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => { const e = n.parentElement; return !e || e.closest('button,.l-pn,script,style,svg,select,textarea,.l-prof,.l-top,.l-prog,nav') || n.nodeValue.length < 2 ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
    while (tw.nextNode()) todo.push(tw.currentNode);
    for (const n of todo) {
      const s = n.nodeValue; rx.lastIndex = 0; let m, i = 0, fr = null;
      while ((m = rx.exec(s))) {
        const a = m.index, b = a + m[0].length, pre = s.slice(0, a), post = s.slice(b);
        if (/[가-힣]$/.test(pre) || /(감독|코치|단장|구단주|닥터|트레이너)[ :]*$/.test(pre) || /^ ?(감독|코치|단장|구단주)/.test(post)) continue;
        if (m[0].length < 3 ? /^[가-힣]/.test(post) && !/^(이|가|은|는|을|를|의|과|와|도|선수)(?![가-힣])/.test(post) : /^[가-힣]{4,}/.test(post) && !/^(이|가|은|는|을|를|의|과|와|도|에게|으로|로|처럼|까지|선수|등)/.test(post)) continue;
        const L = I.get(m[0]), par = /^\s*\(([^)]*)\)/.exec(post), hit = (par && L.find(x => x.t && par[1].indexOf(x.t) >= 0)) || L[0];
        fr = fr || document.createDocumentFragment(); if (a > i) fr.appendChild(document.createTextNode(s.slice(i, a)));
        const e = document.createElement('span'); e.className = 'l-pn'; e.dataset.act = 'l-pl'; e.dataset.v = hit.id; e.textContent = m[0]; fr.appendChild(e); i = b;
      }
      if (fr) { if (i < s.length) fr.appendChild(document.createTextNode(s.slice(i))); n.parentNode.replaceChild(fr, n); }
    }
  }
  function phRows(st, lg, id, pit) {   // 시즌별 기록: 올해 + 적어 둔 해 + 수상 기록에 남은 해
    const out = {}, c = lg.cur && lg.cur.stats[id];
    for (const r of (st.ph || {})[id] || []) if (!!r[2] === pit) out[r[0]] = { y: r[0], t: r[1], w: r[3], s: phObj(r) };
    for (const h of lg.hist || []) { const a = h.awards; if (!a || out[h.year]) continue; const L = [a.mvp, a.poy, a.roy].concat(Object.values(a.titles || {}), ...Object.values(a.gg || {})); const e = L.find(x => x && x.id === id); if (e && (pit ? e.pit : e.bat)) out[h.year] = { y: h.year, t: e.team, w: e.war, s: pit ? e.pit : e.bat }; }
    if (c && (pit ? c.p.outs || c.p.G : c.b.PA) && !out[lg.year]) { let w = null; try { const S1 = M.leagueSummary(lg, false).stats, p = lg.players[id], r = (pit ? S1.pit : S1.bat).find(x => x.n === p.name && x.t === c.t); w = r ? r.war : null; } catch (e) { } out[lg.year] = { y: lg.year, t: c.t, w, s: pit ? c.p : c.b, now: 1 }; }
    return Object.values(out).sort((a, b) => b.y - a.y);
  }
  function phTable(st, rows, pit) {
    if (!rows.length) return '<div class="small muted">1군 기록이 아직 없다.</div>';
    const sum = {}; for (const r of rows) for (const k of pit ? PHP : PHB) sum[k] = (sum[k] || 0) + (r.s[k] || 0);
    const line = (lab, t, s, w, c) => pit ? `<tr class="${c || ''}"><td>${lab}</td><td>${esc(t)}</td><td>${s.G}</td><td>${s.W}-${s.L}</td><td>${s.SV || 0}</td><td>${s.HLD || 0}</td><td>${ipTxt(s.outs)}</td><td>${s.outs ? f2(s.ER * 27 / s.outs) : '-'}</td><td>${s.K}</td><td>${w == null ? '-' : w.toFixed(1)}</td></tr>`
      : `<tr class="${c || ''}"><td>${lab}</td><td>${esc(t)}</td><td>${s.G}</td><td>${avg3(s.H, s.AB)}</td><td>${s.H}</td><td>${s.HR}</td><td>${s.RBI}</td><td>${s.SB || 0}</td><td>${opsOf(s)}</td><td>${w == null ? '-' : w.toFixed(1)}</td></tr>`;
    return `<div class="tbl-scroll"><table class="lg l-mini l-ph"><tr>${(pit ? ['연도', '구단', '경기', '승-패', '세이브', '홀드', '이닝', '평균자책', '탈삼진', 'WAR'] : ['연도', '구단', '경기', '타율', '안타', '홈런', '타점', '도루', 'OPS', 'WAR']).map(x => `<th>${x}</th>`).join('')}</tr>${rows.map(r => line(r.y + (r.now ? ' 중' : ''), plgName({ teams: GAME_DATA.teams }, r.t), r.s, r.w)).join('')}${rows.length > 1 ? line('합계', '', sum, rows.reduce((a, r) => a + (r.w || 0), 0), 'me') : ''}</table></div>`;
  }
  function plSheet(st, id) {
    const lg = proLg(st), A = G(); let p = lg && lg.players[id], h = '', head = '', hs = null, dr = null;
    if (!p && /^D:/.test(id)) { const [, y, no] = id.split(':'); dr = ((st.drafts || {})[y] || { picks: [] }).picks.find(x => String(x[1]) === no); if (dr) dr = { y, r: dr[0], no: dr[1], t: dr[2], name: dr[4], sch: dr[5], pos: dr[6], hid: dr[3] }; if (dr) { hs = st.hw && st.hs ? hwPlayer(st, dr.hid) : null; } }
    if (!p && st.hw && st.hs && /^H/.test(id)) hs = hwPlayer(st, id);
    if (!dr && p) { const hid = /^W:/.test(id) ? id.slice(2) : null; for (const y in st.drafts || {}) { const x = st.drafts[y].picks.find(q => hid && q[3] === hid); if (x) dr = { y, r: x[0], no: x[1], t: x[2], name: x[4], sch: x[5], pos: x[6] }; } }
    if (!p && !hs && !dr) return false;
    const q = p || hs, pos = q ? q.pos : dr.pos, pit = isP(pos), name = q ? q.name : dr.name, t = p ? teamOfAny(lg, id) : null, ov = q ? M.dispOvr(q.r, pos) : null, col = t ? A.TEAMCOLOR(t) || '#3d4a5c' : '#3d4a5c';
    const where = p ? (t ? `${plgName(lg, t)}${inFr(lg, id) ? ' 퓨처스' : ''}${p.il ? ` · 🤕 부상 (${mdTxt(p.il)} 복귀 예정)` : ''}` : p.ret ? `${p.cut ? '방출' : '은퇴'} (${p.ret}년)` : '지금은 리그를 떠남') : hs ? `${(hwSch(st, hs.sch) || {}).name || ''} ${hs.grade}학년` : `${dr.y} 신인 드래프트`;
    head = `<div class="row" style="gap:10px;align-items:center"><canvas class="x-av" width="16" height="16" data-av="${(T.hash(String(id)) % 99991) + 1}" data-color="${esc(col)}" style="width:52px;height:52px"></canvas><div style="flex:1"><b style="font-size:18px">${esc(name)}</b><div class="small muted">${esc(where)} · ${esc(POS_KO[pos] || pos)}${q && q.age ? ` · ${p ? kAge(q.age) : q.age}세` : ''}${q && q.throws ? ` · ${q.throws === 'L' ? '좌투' : '우투'}${{ L: '좌타', S: '양타' }[q.bats] || '우타'}` : ''}${q && q.foreign ? ' · 외국인' : ''}</div></div>${ov != null ? `<div style="text-align:center"><div class="tiny muted">OVR</div><b class="num" style="font-size:26px">${ov}</b></div>` : ''}</div>`;
    if (q) h += `<h4>능력치</h4>${(pit ? PIT : BAT).map(k => `<div class="row l-stat"><span style="width:58px">${KO[k]}</span><div class="l-bar"><i style="width:${Math.min(100, dispV(q.r[k]))}%"></i></div><b class="num" style="width:30px;text-align:right">${dispV(q.r[k])}</b></div>`).join('')}`;
    if (p) {
      const rows = phRows(st, lg, id, pit); h += `<h4>시즌별 성적 · 1군</h4>${phTable(st, rows, pit)}`;
      const fs9 = t && inFr(lg, id) ? frStat(lg, t, id) : null; if (fs9) h += `<h4>${lg.year} 퓨처스 성적 <span class="tiny muted">(추정)</span></h4><div class="small">${esc(statLine(fs9) || '기록 없음')}</div>`;
      const c = t ? ctAny(st, lg, id) : null;
      if (c) h += `<h4>계약</h4><div class="small">${esc(c.kind)} · ${c.y0 === c.y1 ? `${c.y0}시즌` : `${c.y0}~${c.y1}시즌`}<br>${c.sub ? esc(c.sub) : `연봉 <b>${wonTxt(c.aav)}</b>`}${c.est ? ' <span class="tiny muted">(추정)</span>' : ''}${c.total ? ` · 보장 총액 ${wonTxt(c.total)}` : ''}${c.yrs ? `<br>프로 ${c.yrs}년 차${c.left != null ? (c.left ? ` · FA 자격까지 약 ${c.left}시즌` : ' · FA 자격 있음') : ''}` : ''}</div>`;
      const aw = []; for (const x of lg.hist || []) { const l = M.awardsOf(x.awards, id); if (l.length) aw.push(`${x.year} ${l.join(', ')}`); }
      if (aw.length) h += `<h4>수상</h4><div class="small">${aw.reverse().map(esc).join('<br>')}</div>`;
    } else if (hs && st.hs) { const s = st.hs.ps && st.hs.ps[hs.id] ? cGet(st.hs.ps[hs.id]) : null; h += `<h4>${st.hs.year} 성적</h4><div class="small">${s && (s.b.PA || s.p.outs) ? esc(statLine(s)) : '올해 기록 없음'}</div>`; }
    if (dr) h += `<h4>지명</h4><div class="small">${dr.y} 신인 드래프트 ${dr.r}라운드 전체 ${dr.no}순위 · ${esc(plgName({ teams: GAME_DATA.teams }, dr.t))}<br>출신: ${esc(dr.sch)}</div>`;
    else if (p && p.rookie) h += `<h4>입단</h4><div class="small">${p.rookie}년 신인</div>`;
    const rl = st.rel && st.rel[id]; if (rl) h += `<h4>나와의 관계</h4><div class="small">${rl.types.map(esc).join(', ')}</div>`;
    const old = A.$modal.querySelector('.sheet') && !A.$modal.querySelector('.l-psheet'); if (old) UI.psPrev = A.$modal.innerHTML; else if (!A.$modal.querySelector('.l-psheet')) UI.psPrev = null;
    A.$modal.innerHTML = `<div class="overlay" data-act="l-pl-x"><div class="sheet l-sheet l-psheet">${koTxt(head + h)}<button class="btn block" data-act="l-pl-x" style="margin-top:12px">${UI.psPrev ? '‹ 돌아가기' : '닫기'}</button></div></div>`;
    A.$modal.querySelectorAll('canvas.x-av').forEach(cv => A.drawAvatar(cv, +cv.dataset.av || 1, cv.dataset.color));
    return true;
  }
  // ---------- 180차: 구단 페이지 (구단 정보 · 라인업 · 선수단) ----------
  const tmIdOf = (st, name) => { const lg = proLg(st), t = lg && lg.teams.find(x => x.name === name); if (t) return ['pro', t.id]; const s = st.hw && st.phase === 'hs' && st.hw.sch.find(x => x.name === name || hwName(st, x.id) === name); return s ? ['hs', s.id] : null; };
  const tmBtn = (st, name) => { const x = tmIdOf(st, name); return x ? `<span class="l-tn" data-act="l-team" data-k="${x[0]}" data-v="${esc(x[1])}">${esc(name)}</span>` : esc(name); };
  // 181차 (사용자 요청): 가을야구를 어디까지 갔는지 (예: 플레이오프 탈락 1-3)
  function postEnd(h, tid, i) {
    if (h.champion === tid) { const k = (h.post || []).slice(-1)[0]; return `🏆 한국시리즈 우승${k && k.win === tid ? ` (${k.score})` : ''}`; }
    const r = (h.post || []).find(x => x.lose === tid && x.win); if (!r) return i < 5 ? '가을야구' : '-';
    const S2 = r.score.split('-').map(Number); if (/와일드카드/.test(r.name)) { if (i === 3) S2[1]--; else S2[0]--; return `와일드카드 탈락 (${Math.max(0, S2[1])}-${S2[0]})`; }   // 4위가 안고 시작한 1승은 뺀다
    const sc = `${S2[1]}-${S2[0]}`; return r.name === '한국시리즈' ? `한국시리즈 준우승 (${sc})` : `${r.name} 탈락 (${sc})`;
  }
  function clubInfo(st, lg, tid) {
    const mine = st.phase === 'pro' && tid === lg.my, F = fcOf(st, tid), d = mgT(st, tid), m = d ? mgM(st, tid) : null, ph = cpPh(st, tid), t = lg.teams.find(x => x.id === tid);
    const pay = t.roster.map(id => [id, id === 'ME' ? null : ctAny(st, lg, id)]).filter(x => x[1]); let sum = pay.reduce((a, x) => a + x[1].aav, 0); if (mine) sum += st.salary || 0;
    const all = lg.teams.map(x => x.roster.reduce((a, id) => { const c = id === 'ME' ? null : ctAny(st, lg, id); return a + (c ? c.aav : 0); }, 0) + (st.phase === 'pro' && x.id === lg.my ? st.salary || 0 : 0)).sort((a, b) => b - a), rk = all.findIndex(v => v <= sum) + 1;
    const room = { spend: 1.2, keep: 1, save: 0.8 }[F.own.s] * (ph ? CP.T[ph].bud : 1), top = pay.sort((a, b) => b[1].aav - a[1].aav).slice(0, 5);
    const H = (lg.hist || []).map(h => { const i = (h.stand || []).findIndex(x => x.id === tid), s = h.stand[i]; return s ? `<tr class="${h.champion === tid ? 'me' : ''}"><td>${h.year}</td><td>${i + 1}위</td><td>${s.w}승 ${s.l}패${s.t ? ` ${s.t}무` : ''}</td><td>${postEnd(h, tid, i)}</td></tr>` : ''; }).reverse(), S1 = M.leagueStandings(lg).find(x => x.id === tid);
    return `${fcPanel(st, tid)}
      <div class="panel small"><h3>🧭 구단 기조</h3>${ph ? `<div>운영 단계: <b>${esc(ph)}</b> — ${esc(CP.T[ph].d)}</div>` : ''}${d ? `<div>현장 방향: <b>${esc(d.dir)}</b>${m ? ` · 감독 성향: ${esc(tendTxt(m))}` : ''}</div>` : ''}<div>단장 방침: <b>${esc(FC.gm[F.gm.s])}</b> · 구단주 방침: <b>${esc(FC.own[F.own.s][0])}</b> (목표 ${FC.own[F.own.s][1]}위 이내)</div>${ph && st.cp[tid].his ? `<div class="tiny muted">${st.cp[tid].his.map(h => `${h[0]} ${esc(h[1])}`).join(' → ')}</div>` : ''}</div>
      <div class="panel small"><h3>💰 구단 재정</h3><div>선수단 연봉 합계 약 <b>${wonTxt(sum)}</b> · 리그 ${rk}위 <span class="tiny muted">(추정)</span></div><div>외부 영입 여력: <b>${room >= 1.15 ? '넉넉하다' : room >= 0.95 ? '보통' : '빠듯하다'}</b></div><div class="tiny muted" style="margin-top:4px">고액 연봉: ${top.map(([id, c]) => `${pn(id, lg.players[id].name)} ${wonTxt(c.aav)}`).join(' · ')}</div></div>
      <div class="panel small"><h3>📚 시즌별 성적</h3><table class="lg l-mini"><tr><th>시즌</th><th>순위</th><th>성적</th><th>결과</th></tr>${S1 ? `<tr><td>${lg.year}</td><td>${S1.rank}위</td><td>${S1.w}승 ${S1.l}패${S1.t ? ` ${S1.t}무` : ''}</td><td>진행 중</td></tr>` : ''}${H.join('')}</table></div>`;
  }
  function clubN(st, lg, id) { const t = lg.teams.find(x => x.id === id), me = st.phase === 'pro' && id === lg.my, up = st.lvl === 'kbo' ? 1 : 0; return [t.roster.filter(x => x !== 'ME' && lg.players[x]).length + (me ? up : 0), (t.fr || []).length + (me ? 1 - up : 0)]; }
  function clubFut(st, lg, id) {   // 182차: 퓨처스 선수단
    const t = lg.teams.find(x => x.id === id), row = (pid, p, s, me) => { const ov = me ? ovrD(st.me) : M.dispOvr(p.r, p.pos), pit = isP(p.pos); return { ov, g: pit ? 0 : p.pos === 'C' ? 1 : /LF|CF|RF|OF/.test(p.pos) ? 3 : 2, h: `<div class="l-lurow${me ? ' me' : ''}"><span class="l-lul">${esc(POS_KO[p.pos] || p.pos)}</span><b>${me ? esc(st.me.name) : pn(pid, p.name)}</b> <span class="tiny muted">${kAge(p.age)}세 · OVR ${ov}${p.rookie === lg.year ? ' · 신인' : ''}${p.il ? ` · 🤕 ${mdTxt(p.il)} 복귀 예정` : ''}${me && st.svc && st.date >= st.svc.from ? ' · 군 복무 중' : ''}</span><div class="tiny muted">${p.il ? '재활 중' : luLine(s, pit) || '올해 기록 없음'}</div></div>` }; };
    const L = (t.fr || []).filter(x => lg.players[x]).map(x => row(x, lg.players[x], frStat(lg, id, x))); if (st.phase === 'pro' && id === lg.my && st.lvl !== 'kbo') L.push(row('ME', st.me, lg.cur.fut && lg.cur.fut.stats.ME, true));
    return `<div class="tiny muted" style="margin:6px 0">퓨처스 기록은 능력치로 추정한 값 · 매주 월요일 1군과 오간다</div>` + ['투수', '포수', '내야수·지명타자', '외야수'].map((n, g) => { const X = L.filter(x => x.g === g).sort((a, b) => b.ov - a.ov); return X.length ? `<h4>${n} (${X.length})</h4>${X.map(x => x.h).join('')}` : ''; }).join('');
  }
  function clubRoster(st, k, id, T0) {
    const lg = proLg(st), row = (pid, p, s, me) => { const ov = me ? ovrD(st.me) : M.dispOvr(p.r, p.pos), pit = isP(p.pos); return { w: s ? (pit ? s.p.outs : s.b.PA) : 0, ov, g: pit ? 0 : p.pos === 'C' ? 1 : /LF|CF|RF|OF/.test(p.pos) ? 3 : 2, h: `<div class="l-lurow${me ? ' me' : ''}"><span class="l-lul">${esc(POS_KO[p.pos] || p.pos)}</span><b>${me ? esc(st.me.name) : pn(pid, p.name)}</b> <span class="tiny muted">${p.age ? `${k === 'hs' ? p.grade ? p.grade + '학년' : '' : kAge(p.age) + '세'} · ` : ''}OVR ${ov}</span><div class="tiny muted">${luLine(s, pit) || '올해 기록 없음'}</div></div>` }; };
    let L = [];
    if (k === 'hs') { const H = st.hs; L = hwRoster(st, id, H.year).map(p => row(p.id, p, H.ps[p.id] ? cGet(H.ps[p.id]) : null)); if (id === 'HS') L.push(row('ME', Object.assign({}, st.me, { grade: st.hs.grade }), H.stat, true)); }
    else { const S0 = lg.cur.stats || {}, t = lg.teams.find(x => x.id === id); L = t.roster.filter(x => x !== 'ME' && lg.players[x]).map(x => row(x, lg.players[x], S0[x])); if (st.phase === 'pro' && id === lg.my) L.push(row('ME', st.me, st.lvl === 'kbo' ? S0.ME : lg.cur.fut && lg.cur.fut.stats.ME, true)); }
    return ['투수', '포수', '내야수·지명타자', '외야수'].map((n, g) => { const X = L.filter(x => x.g === g).sort((a, b) => b.w - a.w || b.ov - a.ov); return X.length ? `<h4>${n} (${X.length})</h4>${X.map(x => x.h).join('')}` : ''; }).join('');
  }

  // ---------- 클릭 ----------
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const act = el.dataset.act; if (!/^l-/.test(act)) return;
    const v = el.dataset.v, App = G().App;
    if (App.view === 'l-create') readCreate();
    const st = load();
    const top = () => { rerender(); window.scrollTo(0, 0); };
    if (el.dataset.close) G().$modal.innerHTML = '';
    switch (act) {
      case 'l-go': App.view = st ? 'l-main' : 'l-create'; UI.room = null; UI.art = null; UI.page = UI.live && !UI.live.end ? 'game' : null; top(); break;
      case 'l-c-pos': { const c = UI.c, was = isP(c.pos); c.pos = v; if (was !== isP(v)) for (const k of BAT.concat(PIT)) c.r[k] = 40; rerender(); break; }
      case 'l-c-sch': UI.c.school = v; UI.c.tier = el.dataset.t; rerender(); break;
      case 'l-c-bats': UI.c.bats = v; rerender(); break;
      case 'l-c-thr': UI.c.throws = v; rerender(); break;
      case 'l-c-dir': UI.c.dir = v; rerender(); break;
      case 'l-c-bg': UI.c.bg = v; rerender(); break;
      case 'l-c-step': { const c = UI.c, n = +v; if (n === 2 && (!c.name || c.name.length > 12)) { UI.msg = '이름을 1~12자로 적어 주세요'; rerender(); break; } c.step = clamp(n, 1, 3); top(); break; }
      case 'l-c-r': { const c = UI.c, k = el.dataset.k, d = +v, keys = isP(c.pos) ? PIT : BAT, left = 240 - keys.reduce((a, x) => a + c.r[x], 0);
        if (d > 0 && left <= 0) UI.msg = '남은 점수가 없다. 다른 능력치를 먼저 내리자'; else c.r[k] = clamp(c.r[k] + d, 26, 58); rerender(); break; }
      case 'l-c-reset': for (const k of BAT.concat(PIT)) UI.c.r[k] = 40; rerender(); break;
      case 'l-c-start': { const c = UI.c; if (!c.name) { c.step = 1; UI.msg = '이름을 적어 주세요'; rerender(); break; } if (!c.school) break;
        S0 = newLife({ seed: c.seed, name: c.name, num: c.num, pos: c.pos, bats: c.bats, throws: c.throws, h: c.h, w: c.w, region: c.region, dir: c.dir, bg: c.bg || 'none', school: c.tier, schoolName: c.school, r: c.r, avatar: c.avatar }); { const S = setOf(S0); S.diff = c.diff || 'norm'; S.pace = c.pace || 'full'; } save(); UI.c = null; UI.tab = 'home'; UI.live = null; UI.inv = {}; UI.room = null; UI.art = null; UI.page = null; App.view = 'l-main'; top(); break; }
      case 'l-look': if (UI.live) { const L = UI.live; L.look = lkSet(L.look != null ? L.look : planOf(st, L.date).look || '', v); } rerender(); break;
      case 'l-ppl': if (UI.live && UI.live.pp) { UI.live.ppL = lkSet(ppLook(st, UI.live), v); } rerender(); break;
      case 'l-ppick': if (UI.live && UI.live.pp && UI.live.ask && UI.live.ask.kind === 'pitch') ppPick(UI.live, v || ''); rerender(); break;
      case "l-ppauto": if (UI.live && UI.live.pp && UI.live.ask && UI.live.ask.kind === "pitch") { ppPick(UI.live, null, true); lvQk(UI.live); } rerender(); break;   // 160차: 넘기기는 그림 없이 바로 다음 내 차례까지
      case "l-ppm": if (UI.live) UI.live.ppMode = v; rerender(); break;
      case "l-ppmp": if (UI.live) UI.live.ppModeP = v; rerender(); break;
      case "l-ppoff": if (UI.live) { const L = UI.live; L.ppOff = !L.ppOff; if (L.ppOff && L.pp && L.pp.me !== "p" && L.ask && L.ask.kind === "pitch") ppPick(L, null, true); } rerender(); break;
      case 'l-hold': if (UI.live && UI.live.g) UI.live.g.v.hold = v || ''; rerender(); break;
      case "l-ppoffp": if (UI.live) { const L = UI.live; L.ppOffP = !L.ppOffP; if (L.ppOffP && L.pp && L.pp.me === "p" && L.ask && L.ask.kind === "pitch") ppPick(L, null, true); } rerender(); break;
      case 'l-ppp': case 'l-ppc': { const L = UI.live; if (L && L.ppP) L.ppP[act === 'l-ppp' ? 'pit' : 'crs'] = v || ''; rerender(); break; }
      case 'l-ppthrow': { const L = UI.live; if (L && L.pp && L.pp.me === 'p' && L.ask && L.ask.kind === 'pitch') ppPick(L, { pit: (L.ppP && L.ppP.pit) || '', crs: (L.ppP && L.ppP.crs) || '', zs: v || '' }); rerender(); break; }
      case 'l-pfoc': if (UI.live) UI.live.pfoc = v; rerender(); break;
      case 'l-pcrs': if (UI.live) UI.live.pcrs = v; rerender(); break;
      case 'l-bsug': { const L = UI.live; if (L && L.ask && L.ask.kind === 'bat' && L.ask.bs) { L.look = L.ask.bs.look; liveChoose(L.ask.bs.tac || null); } rerender(); break; }
      case 'l-psug': { const L = UI.live; if (L && L.ask && L.ask.kind === 'pit' && L.ask.sp) { L.pfoc = L.ask.sp.pit; L.pcrs = L.ask.sp.crs; liveChoose(L.ask.sp.tac || null); } rerender(); break; }
      case 'l-zrole': UI.zrole = v; rerender(); break;
      case 'l-zper': UI.zper = v; rerender(); break;
      case 'l-zmet': UI.zmet = v; rerender(); break;
      case 'l-askip': { const L = UI.live; if (L && L.anim) lvSkip(L); break; }
      case 'l-cam': { try { localStorage.setItem('gg_life_cam', lvCam() === 'field' ? 'bc' : 'field'); } catch (e) { } rerender(); break; }
      case 'l-gfast': if (UI.live) { UI.live.fast = !UI.live.fast; if (UI.live.fast && UI.live.anim && !UI.live.anim.r) UI.live.anim = null; } rerender(); break;
      case 'l-pg': UI.page = v; UI.room = null; UI.art = null; if (v === 'plan') UI.pscope = st.pend ? 'game' : 'season'; top(); break;
      case 'l-pg-x': UI.page = null; top(); break;
      case 'l-pscope': UI.pscope = v; rerender(); break;
      case 'l-plan': { const P = st.plan || (st.plan = { bat: '', pit: '', run: 'coach', game: null }), k = el.dataset.k;
        if (k === 'cat') P.cat = v;
        else if (k === 'look' || k === 'cnt') { if (st.pend && UI.pscope !== 'season') { if (!P.game || P.game.date !== st.pend.date) P.game = { date: st.pend.date }; P.game[k] = v; } else P[k] = v; }   // 노림수 (31-6): '이번 상대' 범위에서는 이 경기로 저장
        else if (UI.pscope === 'opp' && st.pend) { if (!P.game || P.game.date !== st.pend.date) P.game = { date: st.pend.date }; P.game.opp = { bat: v }; }
        else if (UI.pscope === 'game' && st.pend) { if (!P.game || P.game.date !== st.pend.date) P.game = { date: st.pend.date }; P.game[k] = v; } else P[k] = v;
        putMe(st); save(); rerender(); break; }
      case 'l-puse': { const P = st.plan || (st.plan = { bat: '', pit: '', run: 'coach', game: null }), date = st.pend ? st.pend.date : st.date;
        if (!P.game || P.game.date !== date) P.game = { date }; const all = pSet(st.me).map(p => p.name), u = P.game.use || all.slice();
        const i = u.indexOf(v); if (i >= 0) { if (u.length > 1) u.splice(i, 1); } else u.push(v); P.game.use = u; putMe(st); save(); rerender(); break; }
      case 'l-pset': { const p = st.me.pitches.find(x => x.name === v); if (p) { if (p.inSet) { if (pSet(st.me).length > 1) p.inSet = false; else UI.msg = '실전 구종은 하나 이상 필요하다'; } else if (pSet(st.me).length < B_PITCH.set) p.inSet = true; else UI.msg = `실전 구성은 최대 ${B_PITCH.set}개`; } putMe(st); save(); rerender(); break; }
      case 'l-ptarget': st.tr.pitchT = v; save(); rerender(); break;
      case 'l-plearn': if (!pitchLearn(st, v)) UI.msg = '더 익힐 수 없다 (보유 최대 6개)'; else UI.msg = `${v} 연습을 시작했다. 주간 계획에 '구종 연습'을 넣자.`; save(); rerender(); break;
      case 'l-pbuy': if (!pitchBuy(st, v, el.dataset.k)) UI.msg = '크레딧이 모자라거나 한계'; save(); rerender(); break;
      case 'l-pboost': { const L = UI.live; if (L && L.ask && L.ask.kind === 'pit') { boostApply(L, v); liveChoose('__plan'); const k = L.picks[L.picks.length - 1]; if (k) k.tac = v + ' 우선'; } rerender(); break; }
      case 'l-rv-inv': UI.page = null; UI.tab = 'train'; UI.ttab = 'grow'; UI.gsub = 'inv'; top(); break;
      case 'l-tab': { const t9 = v === 'mail' ? 'home' : v; if (t9 !== UI.tab) UI.rt = 0; UI.tab = t9; UI.art = null; UI.page = null; top(); break; }
      case 'l-need': { const m = st.mail.slice().reverse().find(isNeed); UI.page = null; UI.tab = 'home'; UI.art = m ? m.id : null; top(); break; }
      case 'l-gsub': UI.gsub = v; rerender(); break;
      case 'l-run': runProgress(UI.mode); break;
      case 'l-modes': modeSheet(); break;
      case 'l-mode': if (v === 'date') { const i = document.getElementById('l-tdate'); UI.target = i && i.value; if (!UI.target || UI.target <= st.date) { UI.msg = '오늘 뒤 날짜를 고르세요'; G().$modal.innerHTML = ''; rerender(); break; } } UI.mode = v; G().$modal.innerHTML = ''; rerender(); runProgress(v); break;
      case 'l-close': if (e.target === el || el.tagName === 'BUTTON') { G().$modal.innerHTML = ''; rerender(); } break;
      case 'l-skip': skipToday(); break;
      case 'l-live': liveStart(); break;
      case 'l-live-open': UI.page = 'game'; top(); break;
      case "l-pick": liveChoose(v || null); if (v === "__plan" && UI.live) lvQk(UI.live); rerender(); break;
      case 'l-sreq': { const L = UI.live; if (L && L.ask && L.ask.sign && !L.ask.req) L.ask.req = signReq(st, L.g.v, L.date); rerender(); } break;
      case "l-round": if (UI.live) { UI.live.round = {}; UI.live.autoP = 99; UI.live.rnew = true; liveChoose("__plan"); lvQk(UI.live); rerender(); } break;
      case "l-inn": { const L = UI.live; if (L && L.ask) { const R0 = { inn: L.g.v.inn }; if (L.ask.kind === "pit") { L.round = R0; L.autoP = 99; L.rnew = Object.assign({}, R0); liveChoose("__plan"); } else if (L.ask.kind === "pitch" && L.pp) { L.round = R0; L.autoP = 99; L.rndNew = Object.assign({}, R0); ppPick(L, null, true); } lvQk(L); } rerender(); break; }   // 159차 (사용자 요청): 이번 이닝 넘기기
      case 'l-sconly': { UI.sc1 = !scOnly(); G().store.set('gg_life_score', UI.sc1 ? 1 : 0); const L = UI.live; if (L && !L.end && !L.ask && lvHide(L)) { L.anim = null; L.endWait = false; liveGo(); } rerender(); break; }
      case 'l-gplay': liveGo(); rerender(); break;
      case 'l-pause': if (UI.live) { liveStop(UI.live); rerender(); } break;
      case 'l-gskip': if (UI.live) { liveEnd(UI.live); top(); } break;
      case 'l-gnext': if (UI.live) { if (UI.live.qk || !isP(load().me.pos)) {   // 164차: 타자는 바로 다음 내 타석으로
        UI.live.qk = false; lvJump(UI.live); } else lvQk(UI.live); top(); } break;
      case 'l-qkend': if (UI.live) { UI.live.qk = false; lvJump(UI.live); } rerender(); break;
      case 'l-opp': if (UI.live) UI.live.oppOpen = !UI.live.oppOpen; rerender(); break;
      case 'l-gbox': if (UI.live) liveBox(UI.live, UI.live.g.v.box, lvBoxX(st, UI.live)); break;
      case 'l-gexit': { const L = UI.live; if (L && L.end) { UI.live = null; UI.res = (st.recent || [])[0] || null; } else if (L) liveStop(L); UI.page = null; UI.art = null; UI.tab = 'home'; top(); break; }
      case 'l-sel': UI.sel = v; rerender(); break;
      case 'l-calm': UI.calM = v; rerender(); break;
      case 'l-box': { const r = (st.recent || [])[+v]; if (r && r.box) { const lg = st.lg; ModesUI.boxSheet(r.box, t => t === 'HS' ? schName(st) : t === 'OPP' ? r.opp : tName(st, t), id => (r.names && r.names[id]) || (lg && M.lgPlayer(lg, id) ? M.lgPlayer(lg, id).name : id), `${dTxt(r.date)} · ${r.lv}`); linkNames(G().$modal); } break; }
      case 'l-art': UI.art = +v; top(); break;
      case 'l-art-back': UI.art = null; UI.tab = 'home'; top(); break;
      case 'l-mf': UI.mf = v; rerender(); break;
      case 'l-unread': UI.unread = !UI.unread; rerender(); break;
      case 'l-readall': for (const m of st.mail) if (!isNeed(m)) m.read = true; save(); rerender(); break;
      case 'l-ans': { const m = st.mail.find(x => x.id === +el.dataset.id); if (!m || !isNeed(m)) break; if (m.need.kind === 'goal' && v === 'own') { glSheet(st, m.id); break; } const a0 = ansSnap(st), lab = (m.need.opts.find(o => o[0] === v) || [])[1] || ''; answer(el.dataset.id, v); UI.tab = 'home'; UI.mf = 'all'; if (load() === st && st.phase !== 'retired' && st.mail.indexOf(m) >= 0) { ansDone(st, m, a0, lab); save(); } else UI.art = null; top(); break; }
      case 'l-lk': UI.lk = v; if (v !== 'stand') G().App.recKind = v; rerender(); break;
      case 'l-ttab': UI.ttab = v; rerender(); break;
      case 'l-ptab': UI.ptab = v; rerender(); break;
      case 'l-room': UI.rt = 0; UI.art = null; UI.page = null; if (v === 'train') { UI.tab = 'train'; UI.ttab = 'grow'; UI.gsub = 'plan'; } else UI.tab = v; top(); break;
      case 'l-rt': UI.rt = +v; rerender(); break;
      case 'l-hsub': UI.hsSub = v; rerender(); break;
      case 'l-fa': UI.page = 'fa'; UI.faMk = null; UI.faSign = null; top(); break;
      case 'l-fa-x': UI.page = null; UI.faSign = null; top(); break;
      case 'l-fa-sx': UI.faSign = null; rerender(); break;
      case 'l-fm-x': UI.faMk = null; rerender(); top(); break;
      case 'l-fm-calc': if (UI.faMk) fmkRead(UI.faMk); rerender(); break;
      case 'l-fm-ok': if (UI.faMk && fmkSend(st)) { save(); rerender(); top(); } else rerender(); break;
      case 'l-fa-do': { const [a, b] = String(v).split('|'); UI.msg = faAct(st, el.dataset.id, a, b) || UI.msg; save(); rerender(); break; }
      case 'l-fa-ok': { const e = faSignNow(st, el.dataset.id); UI.msg = e || '서명했다'; if (!e) UI.page = null; save(); rerender(); top(); break; }
      case 'l-new-same': if (G().armed('l-new-same', el, '한 번 더 누르면 같은 세계로 새 인생')) { const sd = st.seed; drop(); cInit(); UI.c.seed = sd; UI.live = null; App.view = 'l-create'; top(); } break;
      case 'l-rec': UI.recPick = (UI.recPick || []).filter(x => x !== +v).concat([+v]).slice(-2); rerender(); break;
      case 'l-trq': case 'l-agt': case 'l-pri': agentClick(st, act, v); save(); rerender(); break;
      case 'l-awc': case 'l-awc-all': case 'l-awc-x': awcClick(st, act, v); rerender(); top(); break;
      case 'l-clr': UI.clR = v; rerender(); break;
      case 'l-asg': UI.page = 'asg'; rerender(); top(); break;
      case 'l-asg-x': UI.page = null; rerender(); top(); break;
      case 'l-ass': UI.asS = v; rerender(); break;
      case 'l-lfa': case 'l-lfa-all': case 'l-lfa-x': lfaClick(st, act, v); rerender(); top(); break;
      case 'l-draft': case 'l-dr-x': case 'l-dr-y': case 'l-dr-next': case 'l-dr-mine': case 'l-dr-all': draftClick(st, act, v); rerender(); top(); break;
      case 'l-offer-ok': { const m = st.mail.find(x => x.need && x.need.kind === 'offer' && !x.done) || { need: { kind: 'offer' } }; m.done = 'accept'; drAnswer(st, m, 'accept'); save(); rerender(); break; }
      case 'l-req': {
        if ((v === 'pos' || v === 'main') && !el.dataset.p) { UI.reqK = UI.reqK === v ? null : v; rerender(); break; }
        const r = request(st, v, el.dataset.p || null); UI.reqK = null;
        UI.msg = r.again ? `같은 요청이 이미 있다: ${r.q.st === 'wait' ? `${mdTxt(r.q.due)}쯤 답이 온다` : r.q.st === 'hold' ? `보류 중 — ${mdTxt(r.q.until)} 재검토` : `${mdTxt(r.q.until)} 이후 다시 요청할 수 있다`}` : `요청했다. ${mdTxt(r.q.due)}쯤 소식함으로 답이 온다.`;
        save(); rerender(); break; }
      case 'l-tday': { const t = trInit(st); t.today = { date: st.date, plan: v }; save(); rerender(); break; }
      case 'l-twk': { const t = trInit(st), order = (isP(st.me.pos) ? ['pitch'] : ['pos']).concat(['bat', 'toku', 'swing', 'pose', 'light', 'rest', '']), i = +v; t.week[i] = order[(order.indexOf(t.week[i] || '') + 1) % order.length]; save(); rerender(); break; }
      case 'l-tpos': { const t = trInit(st); t.posT = v; save(); rerender(); break; }
      case 'l-dir': if (v === st.me.dir) { UI.dirSel = null; rerender(); break; } if (UI.dirSel !== v) { UI.dirSel = v; rerender(); break; } UI.dirSel = null; st.me.dir = v; save(); rerender(); break;
      case 'l-dir-un': UI.dirSel = null; rerender(); break;
      case 'l-inv': { const k = el.dataset.k, inv = UI.inv || (UI.inv = {}); inv[k] = Math.max(0, (inv[k] || 0) + +v); rerender(); break; }
      case 'l-inv-reset': UI.inv = {}; rerender(); break;
      case 'l-inv-ok': { if (UI.live && !UI.live.end) { UI.msg = '경기 중에는 투자할 수 없다'; rerender(); break; } const r = invCommit(st, UI.inv || {}, 'inv' + Date.now()); if (r.ok) UI.inv = {}; UI.msg = r.msg; save(); rerender(); break; }
      case 'l-exp': exportSave(st); UI.msg = `${st.me.name} (${dTxt(st.date)}) 저장 파일을 내려받았다`; rerender(); break;
      case 'l-bal': balStart(v); break;
      case 'l-balcsv': if (UI.bal && UI.bal.csv) dlText(`골글인생_밸런스_${UI.bal.kind}.csv`, UI.bal.csv); break;
      case 'l-care': UI.msg = careBook(st); save(); rerender(); break;
      case 'l-fm': {   // 빌드 98 (사용자 요청): 한 번 누르면 설명, 두 번째에 선택
        const F = fmOf(st); if (UI.fmSel !== v || v === F.cur || F.ch || st.svc) { UI.fmSel = v; rerender(); break; }
        UI.fmSel = null; UI.msg = fmPropose(st, v) || `${fmCoach(st)}에게 ${jo(v, '을', '를')} 제안했다 — 내일 상담을 시작한다`; save(); rerender(); break; }
      case 'l-fm-un': UI.fmSel = null; rerender(); break;
      case 'l-fm-no': { const F = fmOf(st); if (F.q) F.q = null; else if (F.ch && F.ch.stage === 'consult') { log(st, `${fmKind(st)} 변경 취소 (${F.ch.to})`); F.ch = null; } UI.msg = '변경을 취소했다'; save(); rerender(); break; }
      case 'l-fmrec': fmRecMail(st); UI.art = st.mail[0].id; save(); rerender(); top(); break;
      case 'l-goal-ed': glSheet(st, null); break;
      case 'l-goal-ok': glCustom(st); break;
      case 'l-dr-go': UI.drBig = false; if (UI.drY && UI.page === 'draft') { const R1 = st.drafts[UI.drY]; if (R1 && UI.drN >= R1.picks.length) drSeen(st, UI.drY); else drAuto(st, UI.drY); } rerender(); break;
      case 'l-staff': UI.msg = v[0] === '-' ? staffFire(st, v.slice(1)) : staffHire(st, v); save(); rerender(); break;
      case 'l-fac': UI.msg = facBuy(st, v); save(); rerender(); break;
      case 'l-book': UI.msg = bookFac(st, v); save(); rerender(); break;
      case 'l-ainv': { const A = ainvOf(st); A.on = !A.on; A.cfg = AINV.cfg; save(); rerender(); break; }
      case 'l-ainvk': { const A = ainvOf(st), i = A.keys.indexOf(v); if (i >= 0) A.keys.splice(i, 1); else A.keys.push(v); save(); rerender(); break; }
      case 'l-ainvm': { const A = ainvOf(st), f = v.slice(0, 3), d = v[3] === '+' ? AINV.step : -AINV.step; A[f] = Math.max(0, (A[f] || 0) + d); save(); rerender(); break; }
      case 'l-tl': UI.tl = v ? +v : null; rerender(); break;
      case 'l-tlbox': { const e = (st.tlog || []).find(x => x.id === +v); if (e && e.g && e.g.box) ModesUI.boxSheet(e.g.box, t => (e.g.tn || {})[t] || t, id => (e.g.nm || {})[id] || id, `${dTxt(e.g.date)} · ${e.g.lv || ''}`); break; }
      case 'l-nick': { const x = (st.nick || [])[+v]; if (x) { x.hide = !x.hide; save(); rerender(); } break; }
      case 'l-set': { setChange(st, el.dataset.k, v); save(); rerender(); break; }
      case 'l-c-set': { UI.c[el.dataset.k] = v; rerender(); break; }
      case "l-team": UI.page = "team"; UI.tm = { k: el.dataset.k, id: v }; UI.tmv = null; rerender(); top(); break;
      case 'l-pl': plSheet(st, v); break;
      case 'l-pl-x': if (e.target === el || el.tagName === 'BUTTON') { G().$modal.innerHTML = UI.psPrev || ''; UI.psPrev = null; } break;
      case "l-team-x": UI.page = null; rerender(); break;
      case "l-tmv": UI.tmv = v; rerender(); break;
      case "l-lw": UI.lw = v; rerender(); break;
      case "l-see": UI.tab = "league"; UI.page = null; UI.room = null; UI.art = null; if (v === "hs" || v === "dr") { UI.lw = "hs"; UI.hsSub = v === "dr" ? "dr" : "lg"; } else { UI.lw = "pro"; UI.lk = v === "team" ? "team" : "stand"; } rerender(); top(); break;
      case "l-fav": st.fav = v || null; save(); rerender(); break;
      case 'l-stop': { st.stopOn = st.stopOn || {}; st.stopOn[v] = !stopOn(st, v); save(); rerender(); break; }
      case 'l-recc': UI.recC = +v; rerender(); break;
      case 'l-rep': { const m = st.mail.find(x => x.id === +el.dataset.id); if (!m || !m.rep || m.repd) break; const a0 = ansSnap(st), lab = (m.rep.opts.find(o => o[0] === v) || [])[1] || ''; repAnswer(st, m, v); ansDone(st, m, a0, lab); save(); rerender(); break; }
      case 'l-watch': { const [v1, tg] = String(v).split('|'), p = st.lg && st.lg.players[v1]; if (p && (st.watch || (st.watch = [])).length < REL.watchMax) { st.watch.push({ pid: v1, name: p.name, tag: tg || '관심 선수', pos: p.pos, st: 'pro', team: teamOfP(st, v1), car: {}, lead: {}, debut: 'before', y0: st.lg.year }); relAdd(st, v1, p.name, tg || '관심 선수', null); } save(); rerender(); break; }
      case 'l-unwatch': if (st.watch) st.watch.splice(+v, 1); save(); rerender(); break;
      case 'l-autorest': if (G().armed('l-autorest', el, '한 번 더 누르면 자동 백업 시점으로 되돌린다')) { autoRestore(); UI.tab = 'home'; rerender(); top(); } break;
      case 'l-test': { UI.testRes = testSuite().concat(st.phase === 'pro' && st.mg ? testMgr(st).concat(testM7(st)) : [], integrity(st).map(x => ['무결성', false, x])); if (!integrity(st).length) UI.testRes.push(['무결성 (중복 등록·없는 ID·계약 중복)', true, '0건']); rerender(); break; }
      case 'l-mbuy': { const n = buyCredit(st, +v); UI.msg = n ? `크레딧 ${n}을 샀다` : '자금이 모자라거나 올해 구매 한도를 다 썼다'; save(); rerender(); break; }
      case 'l-buy': if (buy(st, el.dataset.k)) save(); rerender(); break;
      case 'l-auto': st.autoInv = !st.autoInv; save(); break;
      case 'l-aw-ok': if (el.tagName === 'BUTTON' || !e.target.closest('.tro-box')) { G().$modal.innerHTML = ''; if (st) { st.awPend.shift(); save(); if (st.awPend.length) showAward(st); } } break;
      case 'l-retire': if (G().armed('l-ret', el, st.phase === 'pro' && st.lg.cur.phase === 'reg' && st.farewell !== st.lg.year ? '한 번 더 누르면 은퇴 예고 (시즌 끝까지 뛰고 은퇴)' : '한 번 더 누르면 지금 은퇴')) {
        if (st.phase === 'pro' && st.lg.cur.phase === 'reg' && st.farewell !== st.lg.year) { st.farewell = st.lg.year; mail(st, { cat: '중요', from: `${tName(st, st.lg.my)} 구단`, title: '🎗 은퇴 투어', body: `${st.me.name}이(가) 올 시즌을 끝으로 은퇴한다고 발표했다. 원정 구장마다 마지막 방문 인사가 이어진다. 마지막 홈경기 날 은퇴 행사가 열린다.` }, true); log(st, '은퇴 예고 — 은퇴 투어'); fanAdd(st, 5, '은퇴 투어'); UI.msg = '은퇴를 예고했다. 시즌이 끝나면 은퇴한다. (지금 바로 은퇴하려면 한 번 더)'; save(); rerender(); }
        else { retire(st, `${kAge(st.me.age)}세에 은퇴 선언`); save(); top(); } } break;
      case 'l-vault': { const r = toVault(st); UI.msg = r.ok ? '보관함에 넣었다' : r.why === 'full' ? '보관함 그 포지션 칸이 가득 찼다 (보관함에서 한 장 비운 뒤 다시)' : '이미 넣은 카드다'; rerender(); break; }
      case 'l-new': if (G().armed('l-new', el, '한 번 더 누르면 새 인생')) { drop(); cInit(); UI.live = null; App.view = 'l-create'; top(); } break;
      case 'l-reset': if (G().armed('l-reset', el, '한 번 더 누르면 이 인생을 지운다')) { drop(); cInit(); UI.live = null; App.view = 'l-create'; top(); } break;
    }
  });
  return { view, after, load, _st: () => S0, _new: newLife, _adv: advance, _step: stepDay, _ans: answer, _set(st) { S0 = st; }, _run: runProgress, _live: () => UI.live, _ui: UI, B, _imp: importSave, _t: { mig: migrateAll, s36: () => ({ PJ, pjDP, pjFit, pjPA, pjCheck, pjTend, pjBat, pjSmart, pjBatTxt }), s35: () => ({ PV, pvPA, pvGame, pvSum, pvArs, pvPref, pvLgAvg, pvHotSet }), s34: () => ({ GMX, gmMul, gmW, gmWhy }), s33: () => ({ mtWeek, mtRetire, mtScore }), s32: () => ({ opMake, opMove, opRetire, opFarewell, fcOf }), s31: () => ({ AIT, aitWeek, aitDo, aitVals }), s30: () => ({ pcAward, pcMove }), s29: () => ({ HSC, hscSave, hscYear, hscCand, hscHired, farewellMates, farewellSend, mgHire }), s28: () => ({ BP, bpMail, bpSeason, bpAnswer }), s27: () => ({ MB, faSignNow, mbScout, mbWeek, mbStart }),
 s26: () => ({ LC, retire, lcOf, lcCheck, lcYear, lcRetire, lcPanel, lcMenCar }),
 s25: () => ({ PC, repAnswer, pcOf, pcPick, pcAsk, pcAnswer, pcYear, pcPanel, pcTarget, pcStatKey }),
 s24: () => ({ CP, cpOf, cpInit, cpNext, cpYear, cpCoreAge, cpMine }),
 s23: () => ({ FM, fmOf, fmAsk, fmDaily, fmDecide, fmAnswer, fmYear, fmPanel }),
 s22: () => ({ EP, epOf, epNow, epDraft, epSave, epYear, epPanel }),
 s21: () => ({ HK, hkType, hkMul, schPreview }),
 s20: () => ({ TV, tvVal, tvNow, tvGrade, tvInt, tvDaily, tvCtl, tvAskP, tradeAsk }),
 s19: () => ({ XG, xgLine, xgInit, xgPanel, xgScenario, xgTitles, xgDaily }), s18: () => ({ OW, owOf, owCal, owWait, owApply, owAnswer, owCamp, owPanel, owSenior }), s17: () => ({ FC, fcOf, fcSeason, fcDaily, fcYear, fcAnswer, fcPanel }), s16: () => ({ BP, bpOf, bpSeason, bpDaily, bpAnswer, bpPanel, bpConvPos, yearForm, avgK }), s15: () => ({ BD, bdOf, bdParts, bdYear, bdAnswer, bdPay, bdPanel }), s14: () => ({ CT, ctApply, ctSign, ctSettle, ctPanel, ctTable, ctVal, ctTxt }), s13: () => ({ WT, wtGone, wtInj, wtFa, wtNat, wtLong, wtCands, wtReBody }), s12: () => ({ FOR, foOf, foPool, foTellMe, foSign, foPre, foPost, foDaily, foPanel, foLine }), s11: () => ({ GOAL, glMake, glStart, glEnd, glPanel, glState, rvOf, rvSeasonEnd, rvSpecial, rvPanel, rvGame }), s10: () => ({ LK, lkOf, lkAdd, lkTier, lkBadges, lkWeek, lkAnswer, lkPanel, lkCaptain }), s9: () => ({ REC, recGame, recLeague, recBat, recPit, recPanel, recProj, projPanel, recHalfReport, recWar }), s8: () => ({ FUT, futLine, futAll, futLeaders, futPanel, futDaily, futAllStar, futSeasonEnd, futScore }), s7: () => ({ PROM, PRM, promOf, promNew, promDay, promGame, promPanel, promP, promClose }), s6: () => ({ TL, tlAdd, tlPanel, lgHistPanel, awardCount, nickSeason, nickPanel, nickTag, peoplePanel }), s5: () => ({ DIFF, PACE, setOf, setChange, paceLv, paceWhy, clutchOf, paceFast, setPanel, diffGuide }), s4: () => ({ SVC2, svcStart, svcDiff, depthOf, milStage, milEnlist, svcDaily }), s3: () => ({ PSY, psyOf, psyAdd, psyGame, psyDay, psyPanel }), s2: () => ({ oppPlan, muAdd, catSug, btyTxt, catStop, BTY, CAT_LV, BAT_PLAN }), sgn: () => ({ SIGN, signOf, signReq, standOf, trustOf, trustTxt, signAfter, softTick, signCtrl }), clear: () => { for (const k in natCache) delete natCache[k]; for (const k in HWC) delete HWC[k]; }, suite: testSuite, fa: testFA, mg: testMgr, m7: testM7, lgInteg, bal: balLife, balSum, world: balWorld, balWarn, balCSV, integ: integrity, save: () => saveNow(), reload: () => { S0 = null; return loadNow(); }, rev: revOf }, _fa: { act: (id, a, v) => faAct(S0, id, a, v), sign: id => faSignNow(S0, id), sum: () => careerSum(S0) } };
})();
window.Life = Life;
