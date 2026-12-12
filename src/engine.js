/* 창업 시뮬레이터 — 계산 엔진
   - 대기열: Erlang C(M/M/c) + 과부하 시 유체 근사, 대기 길면 이탈(로지스틱)
   - 좌석: Little의 법칙으로 필요 좌석 계산, 부족분은 테이크아웃 전환/이탈
   - 동선: 홀 여유 면적 → 서비스 시간 지연 계수, 픽업 대기 인원 > 픽업 바 수용 → 혼잡
   - 재무: 36개월 월별 손익, 누적 현금 < 0 → 파산
   - 시나리오: 설계안 500 × 위기 20 = 10,000, 위기별 공통 난수(CRN)
   - 적대적 루프: 규칙 기반 (파산 설계자 = 탐욕적 위기 조합, 가게 설계자 = 국소 탐색) */
var ENGINE = (function () {
  'use strict';
  var HOURS = [0.05, 0.10, 0.07, 0.05, 0.17, 0.15, 0.08, 0.06, 0.07, 0.07, 0.08, 0.05]; // 08~20시
  var PEAK_IDX = [1, 4, 5];
  var SEASON = [0.86, 0.86, 0.96, 1.04, 1.10, 1.05, 1.00, 1.00, 1.05, 1.10, 0.96, 1.00];
  var DSTEP = 25, D_LEVELS = []; for (var dl = 25; dl <= 600; dl += DSTEP) D_LEVELS.push(dl);
  var STAFF_IDX = [1, 4, 5, 10]; // 피크 인력 투입 시간대(9·12·13·18시)
  var P_LEVELS = [1, 1.2, 1.4, 1.6];

  function profile(peak) {
    var w = HOURS.map(function (v, i) { return PEAK_IDX.indexOf(i) >= 0 ? v * peak : v; });
    var s = w.reduce(function (a, b) { return a + b; }, 0);
    return w.map(function (v) { return v / s; });
  }
  var PROFILES = P_LEVELS.map(profile);

  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function gauss(r) { var u = r() || 1e-9, v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  function erlangC(c, a) {
    if (a >= c) return 1;
    var sum = 0, term = 1;
    for (var k = 0; k < c; k++) { if (k > 0) term *= a / k; sum += term; }
    var top = term * a / c * c / (c - a);
    return top / (sum + top);
  }
  function queue(lam, c, s) {
    var mu = 1 / s, a = lam * s;
    if (a < c * 0.95) return { W: erlangC(c, a) / (c * mu - lam), rate: lam, util: a / c };
    var cap = c * mu * 0.95, ex = Math.max(0, lam - cap);
    var Wb = erlangC(c, c * 0.95) / (c * mu - cap);
    return { W: Math.min(Wb + ex * 30 / cap, 45), rate: Math.min(lam, cap), util: 1 };
  }

  /* ---------- 환경(상권·업종·가정값) ---------- */
  var DISTRICTS = [
    { id: 'seongsu', name: '성수 연무장길', D: 160, rent: 420, closure: 14 },
    { id: 'yeonnam', name: '연남동', D: 150, rent: 360, closure: 13 },
    { id: 'euljiro', name: '을지로3가', D: 165, rent: 330, closure: 15 },
    { id: 'gangnam', name: '강남역 이면', D: 205, rent: 620, closure: 16 }
  ];
  var TYPES = {
    cafe:   { name: '카페', price: 6500, cogs: 0.38, dine: 0.45, dwell: 45, s1: 0.75, s2: 2.4, patience: 6 },
    bakery: { name: '베이커리', price: 9000, cogs: 0.40, dine: 0.30, dwell: 30, s1: 1.0, s2: 1.3, patience: 6 },
    popup:  { name: '팝업', price: 13000, cogs: 0.48, dine: 0.10, dwell: 15, s1: 1.6, s2: 1.2, patience: 9 },
    wine:   { name: '와인바', price: 30000, cogs: 0.38, dine: 0.90, dwell: 80, s1: 1.5, s2: 4.5, patience: 12 }
  };
  function makeEnv(o) {
    o = o || {};
    var dist = DISTRICTS.filter(function (x) { return x.id === (o.district || 'seongsu'); })[0] || DISTRICTS[0];
    var t = TYPES[o.type || 'cafe'];
    var e = {
      district: dist.id, type: o.type || 'cafe',
      pyeong: o.pyeong || 15,
      D: o.D != null ? o.D : dist.D,
      rent: o.rent != null ? o.rent : dist.rent,
      price: (o.price != null ? o.price : t.price) / 10000,
      cogs: o.cogs != null ? o.cogs : t.cogs,
      cash0: o.cash0 != null ? o.cash0 : 3000,
      wage: o.wage != null ? o.wage : 10320,
      owner: o.owner != null ? o.owner : 300,
      loan: o.loan != null ? o.loan : 220,
      fixed: o.fixed != null ? o.fixed : 300,
      dine: o.dine != null ? o.dine : t.dine, dwell: o.dwell != null ? o.dwell : t.dwell, s1: t.s1, s2: t.s2, patience: t.patience,
      startMonth: 0
    };
    e.hall = e.pyeong * 3.3058 * 0.7;
    e.rentPer = e.rent / 15; // 상권 임대료는 15평 기준 → 평당 임대료
    e.ranges = normRanges(o.ranges);
    e.wageHour = e.wage * 1.35 / 10000;
    if (o.s2Mul) e.s2 *= o.s2Mul; // 민감도 분석용: 제조 시간 배율
    return e;
  }

  /* ---------- 설계 범위 ---------- */
  var DEFAULT_RANGES = { py: [15, 30], two: [0, 10], four: [0, 4], comm: [0, 10], bench: [0, 6], pickW: [1.2, 4.2], bar: [1, 4], pos: true, machine: true, md: true };
  function normRanges(r) {
    r = r || {}; var o = {};
    Object.keys(DEFAULT_RANGES).forEach(function (k) {
      var dv = DEFAULT_RANGES[k], v = r[k] != null ? r[k] : dv;
      if (Array.isArray(dv)) { var a = +v[0], b = +v[1]; if (!isFinite(a)) a = dv[0]; if (!isFinite(b)) b = dv[1]; if (a > b) { var t = a; a = b; b = t; } o[k] = [a, b]; }
      else o[k] = !!v;
    });
    return o;
  }
  function inR(env, k, v) { var r = env.ranges[k]; return v >= r[0] - 1e-9 && v <= r[1] + 1e-9; }
  function clampR(env, k, v) { var r = env.ranges[k]; return Math.max(r[0], Math.min(r[1], v)); }

  /* ---------- 설계안 ---------- */
  function finish(d, env) {
    if (!d.py) d.py = env.pyeong;
    d.hall = d.py * 3.3058 * 0.7;
    d.six = d.six || 0;
    d.seats = 2 * d.two + 4 * d.four + 6 * d.six + d.comm + d.bench;
    var furn = d.two * 1.5 + d.four * 2.8 + d.six * 4.0 + d.comm * 0.7 + d.bench * 0.6;
    d.free = d.hall - 5.5 - d.pickW * 0.6 - (d.md ? 1.6 : 0) - furn;
    var need = 13 + d.pickW * 0.9;
    var r = d.free / need;
    d.spatial = d.spatialOverride || (r >= 1 ? 1 : 1 + (1 - r) * 0.9);
    d.walk = d.walkOverride || (10.5 + d.seats * 0.12 + (d.md ? 1.4 : 0) + Math.max(0, 1 - r) * 4);
    d.key = [d.py, d.two, d.four, d.six, d.comm, d.bench, d.pickW, d.pos, d.bar, d.machine, d.md].join('|');
    return d;
  }
  function feasible(d) { return d.free >= 5 && d.two >= 0 && d.four >= 0 && d.comm >= 0; }
  function clone(d) { return { py: d.py, two: d.two, four: d.four, six: d.six || 0, comm: d.comm, bench: d.bench, pickW: d.pickW, pos: d.pos, bar: d.bar, machine: d.machine, md: d.md, name: d.name }; }
  var CURRENT = { two: 6, four: 1, comm: 4, bench: 3, pickW: 1.2, pos: 1, bar: 2, machine: 1, md: 1, name: '현재 안 (좌석 우선)' };

  function genDesigns(env, n) {
    var R = env.ranges, r = rng(20261016), out = [], seen = {};
    var c0 = clone(CURRENT); c0.py = Math.round(clampR(env, 'py', env.pyeong));
    ['two', 'four', 'comm', 'bench', 'pickW', 'bar'].forEach(function (k) { c0[k] = clampR(env, k, c0[k]); });
    if (!R.pos) c0.pos = 1; if (!R.machine) c0.machine = 1; if (!R.md) c0.md = 0;
    c0 = finish(c0, env); out.push(c0); seen[c0.key] = 1;
    var ri = function (k, step) { var a = R[k][0], b = R[k][1]; step = step || 1; var m = Math.floor((b - a) / step + 1e-9); return +(a + Math.floor(r() * (m + 1)) * step).toFixed(2); };
    var guard = 0;
    while (out.length < n && guard++ < 200000) {
      var d = finish({
        py: ri('py'), two: ri('two'), four: ri('four'), comm: ri('comm', 2), bench: ri('bench'),
        pickW: ri('pickW', 0.6), pos: R.pos && r() < 0.35 ? 2 : 1, bar: ri('bar'),
        machine: R.machine && r() < 0.35 ? 0.85 : 1, md: R.md && r() < 0.5 ? 1 : 0
      }, env);
      if (!feasible(d) || seen[d.key]) continue;
      seen[d.key] = 1; out.push(d);
    }
    var uniq = out.length;
    for (var i = 1; out.length < n; i++) { var cp = finish(clone(out[i % uniq]), env); cp.dup = true; out.push(cp); } // 범위가 좁으면 반복 채움
    out.forEach(function (d, i) { d.id = i; d.family = Math.floor(i / 20) + 1; d.variant = i % 20 + 1; if (!d.name) d.name = '설계안 #' + String(i).padStart(3, '0'); });
    out.uniq = uniq;
    return out;
  }
  function describe(d) {
    var p = [d.py + '평'];
    if (d.two) p.push('2인 테이블 ' + d.two); if (d.four) p.push('4인 ' + d.four); if (d.six) p.push('6인 ' + d.six);
    if (d.comm) p.push('공용 바 ' + d.comm + '석'); if (d.bench) p.push('창가 벤치 ' + d.bench + '석');
    p.push('픽업 바 ' + d.pickW.toFixed(1) + 'm'); p.push('바리스타 ' + d.bar + '명');
    if (d.pos === 2) p.push('키오스크'); if (d.machine < 1) p.push('3그룹 머신'); if (d.md) p.push('굿즈 진열대');
    return p.join(' · ');
  }

  /* ---------- 시간대 평가 + 캐시 ---------- */
  function staffAt(d, h) { return STAFF_IDX.indexOf(h) >= 0 ? d.bar : (d.bar >= 3 ? 2 : 1); }
  function laborHours(d) { return Math.max(0, 4 * d.bar + 8 * (d.bar >= 3 ? 2 : 1) - 8); }
  function hourEval(d, lamH, env, svcMul, bars) {
    bars = bars || d.bar;
    var needSeats = lamH * env.dine * env.dwell;
    var seatLoss = needSeats <= d.seats ? 0 : 1 - d.seats / needSeats;
    var lam = lamH * (1 - env.dine * seatLoss * 0.5);
    var sp = d.spatial, pLeave = 0, r1, r2, W = 0, crowd = 0, lamEff = lam;
    for (var it = 0; it < 4; it++) {
      lamEff = lam * (1 - pLeave);
      r1 = queue(lamEff, d.pos, env.s1 * sp);
      r2 = queue(r1.rate, bars, env.s2 * d.machine * sp * svcMul * (1 + 0.12 * crowd));
      var waitingPick = r1.rate * (r2.W + env.s2);
      crowd = 0.5 * crowd + 0.5 * Math.max(0, waitingPick - d.pickW / 0.55);
      W = Math.min(60, r1.W + r2.W + crowd * 0.35 + d.walk / 50);
      pLeave = 0.5 * pLeave + 0.5 / (1 + Math.exp(-(W - env.patience) / 1.3));
    }
    return { served: r2.rate, W: W, lostWait: lam - r2.rate, lostSeat: lamH - lam, crowd: crowd, u1: r1.util, u2: r2.util };
  }
  function buildCache(d, env) {
    var tab = [];
    for (var pi = 0; pi < P_LEVELS.length; pi++) {
      var row = [];
      for (var di = 0; di < D_LEVELS.length; di++) {
        var D = D_LEVELS[di], prof = PROFILES[pi];
        var a = { served: 0, Wsum: 0, lostWait: 0, lostSeat: 0, crowd: 0, u1: 0, u2: 0, peakW: 0 };
        for (var h = 0; h < 12; h++) {
          var lamH = D * prof[h] / 60;
          var r = hourEval(d, lamH, env, 1, staffAt(d, h));
          a.served += r.served * 60; a.Wsum += r.W * r.served * 60;
          a.lostWait += r.lostWait * 60; a.lostSeat += r.lostSeat * 60;
          a.crowd = Math.max(a.crowd, r.crowd); a.u1 = Math.max(a.u1, r.u1); a.u2 = Math.max(a.u2, r.u2);
          if (PEAK_IDX.indexOf(h) >= 0) a.peakW = Math.max(a.peakW, r.W);
        }
        a.W = a.served > 0 ? a.Wsum / a.served : 0;
        row.push(a);
      }
      tab.push(row);
    }
    d.cache = tab; d.cacheEnv = env;
    return tab;
  }
  function lookup(d, D, peak) {
    var tab = d.cache;
    var pi = 0; while (pi < P_LEVELS.length - 1 && P_LEVELS[pi + 1] <= peak) pi++;
    var pf = pi < P_LEVELS.length - 1 ? Math.min(1, Math.max(0, (peak - P_LEVELS[pi]) / (P_LEVELS[pi + 1] - P_LEVELS[pi]))) : 0;
    var x = (D - D_LEVELS[0]) / DSTEP, i0 = Math.max(0, Math.min(D_LEVELS.length - 2, Math.floor(x))), f = Math.max(0, Math.min(1, x - i0));
    if (D < D_LEVELS[0]) f = 0;
    function at(p) {
      var A = tab[p][i0], B = tab[p][i0 + 1], o = {};
      for (var k in A) o[k] = A[k] + (B[k] - A[k]) * f;
      if (D < D_LEVELS[0]) { var s = D / D_LEVELS[0]; o.served *= s; o.lostWait *= s; o.lostSeat *= s; }
      return o;
    }
    var a = at(pi);
    if (pf > 0) { var b = at(pi + 1); for (var k in a) a[k] += (b[k] - a[k]) * pf; }
    return a;
  }

  /* ---------- 위기 20개 ---------- */
  function on(m, a, b) { return m >= a && (b == null || m <= b); }
  var CRISES = [
    { name: '표준 운영', short: '표준', fx: function () { return {}; } },
    { name: '장마 집중호우 (7~8월)', short: '폭우', fx: function (m, c) { return c === 6 || c === 7 ? { dem: 0.74, peak: 1.25 } : {}; } },
    { name: '원두값 급등 (10개월차~)', short: '원두', fx: function (m) { return on(m, 10) ? { cogs: 0.07 } : {}; } },
    { name: '도보 1분 경쟁 카페 입점 (8개월차~)', short: '경쟁', fx: function (m) { return on(m, 8) ? { dem: 0.82 } : {}; } },
    { name: '저가 프랜차이즈 입점 (14개월차~)', short: '저가', fx: function (m) { return on(m, 14) ? { dem: 0.87, price: 0.95 } : {}; } },
    { name: '재계약 임대료 인상 (13·25개월차)', short: '임대료', fx: function (m) { return on(m, 25) ? { rent: 1.3 } : on(m, 13) ? { rent: 1.15 } : {}; } },
    { name: '최저임금 인상 (매년)', short: '임금', fx: function (m) { return on(m, 25) ? { labor: 1.12 } : on(m, 13) ? { labor: 1.06 } : {}; } },
    { name: '앞 도로 공사 (5~10개월차)', short: '공사', fx: function (m) { return on(m, 5, 10) ? { dem: 0.68 } : {}; } },
    { name: '상권 쇠퇴 (12개월차부터 월 1.2%↓)', short: '쇠퇴', fx: function (m) { return on(m, 12) ? { dem: Math.pow(0.988, m - 11) } : {}; } },
    { name: '핵심 직원 이탈 (6~8개월차)', short: '이탈', fx: function (m) { return on(m, 6, 8) ? { svc: 1.35 } : {}; } },
    { name: 'SNS 바이럴 폭주 (3~5개월차)', short: '바이럴', fx: function (m) { return on(m, 3, 5) ? { dem: 1.55, peak: 1.4 } : {}; } },
    { name: '폭염 (6~8월)', short: '폭염', fx: function (m, c) { return c >= 5 && c <= 7 ? { dem: 0.92, cogs: 0.01 } : {}; } },
    { name: '한파·비수기 (12~2월)', short: '한파', fx: function (m, c) { return c === 11 || c <= 1 ? { dem: 0.84 } : {}; } },
    { name: '배달 수수료 인상 (6개월차~)', short: '수수료', fx: function (m) { return on(m, 6) ? { cogs: 0.025 } : {}; } },
    { name: '전기·가스요금 인상 (9개월차~)', short: '에너지', fx: function (m) { return on(m, 9) ? { fixed: 45 } : {}; } },
    { name: '인근 팝업 종료, 주말 유입↓ (18개월차~)', short: '유입', fx: function (m) { return on(m, 18) ? { dem: 0.9 } : {}; } },
    { name: '오피스 입주로 피크 집중 (10개월차~)', short: '피크', fx: function (m) { return on(m, 10) ? { dem: 1.12, peak: 1.6 } : {}; } },
    { name: '위생 점검 영업정지 7일 (11개월차)', short: '정지', fx: function (m) { return m === 11 ? { dem: 0.77 } : {}; } },
    { name: '대출 금리 인상 (12개월차~)', short: '금리', fx: function (m) { return on(m, 12) ? { fixed: 60 } : {}; } },
    { name: '경기 침체 복합 위기 (6개월차~)', short: '침체', fx: function (m) { return on(m, 6) ? { dem: 0.88, cogs: 0.03 } : {}; } }
  ];
  function compose(list) {
    return function (m, c) {
      var o = { dem: 1, peak: 1, cogs: 0, rent: 1, labor: 1, fixed: 0, price: 1, svc: 1 };
      list.forEach(function (ci) {
        var f = CRISES[ci].fx(m, c);
        if (f.dem) o.dem *= f.dem; if (f.peak) o.peak = Math.max(o.peak, f.peak);
        if (f.cogs) o.cogs += f.cogs; if (f.rent) o.rent *= f.rent; if (f.labor) o.labor *= f.labor;
        if (f.fixed) o.fixed += f.fixed; if (f.price) o.price *= f.price; if (f.svc) o.svc *= f.svc;
      });
      return o;
    };
  }
  var FX = CRISES.map(function (c, i) { return compose([i]); });

  /* ---------- 36개월 시뮬레이션 ---------- */
  function simulate(d, fx, env, seed, detail) {
    if (!d.cache || d.cacheEnv !== env) buildCache(d, env);
    var r = rng(seed), cash = env.cash0, rep = 1, status = 'survived', month = 36;
    var profits = [], cashes = [], agg = { dem: 0, served: 0, lostWait: 0, lostSeat: 0, crowd: 0, u1: 0, u2: 0, labor: 0, rev: 0, W: 0, peakW: 0 };
    for (var m = 1; m <= 36; m++) {
      var cal = (env.startMonth + m - 1) % 12;
      var f = fx(m, cal);
      var ramp = Math.min(1, 0.55 + 0.45 * (m - 1) / 6);
      var noise = 1 + gauss(r) * 0.06;
      var D = env.D * ramp * SEASON[cal] * f.dem * noise * rep;
      // 직원 이탈(svc)은 제조 용량 감소 → 피크 강도로 근사
      var q = lookup(d, D, f.peak * (f.svc > 1 ? f.svc * 0.95 : 1));
      var price = env.price * f.price;
      var rev = q.served * 30 * price * (1 + env.dine * 0.08 * Math.min(1, d.seats / 12));
      var labor = laborHours(d) * 30 * env.wageHour * f.labor;
      var extra = (d.pos === 2 ? 18 : 0) + (d.machine < 1 ? 35 : 0) + (d.md ? -25 : 0); // MD는 굿즈·원두 판매로 +25
      var fixed = env.rentPer * d.py * f.rent + env.fixed + f.fixed + env.owner + env.loan + extra;
      var profit = rev * (1 - env.cogs - f.cogs) - labor - fixed;
      cash += profit;
      if (q.peakW > 9) rep *= 0.975; else rep = Math.min(1, rep * 1.01);
      profits.push(profit); cashes.push(cash);
      agg.dem += D; agg.served += q.served; agg.lostWait += q.lostWait; agg.lostSeat += q.lostSeat;
      agg.crowd += q.crowd; agg.u1 = Math.max(agg.u1, q.u1); agg.u2 = Math.max(agg.u2, q.u2);
      agg.labor += labor; agg.rev += rev; agg.W += q.W; agg.peakW = Math.max(agg.peakW, q.peakW);
      if (cash < 0) { status = 'collapsed'; month = m; break; }
    }
    var n = profits.length;
    if (status !== 'collapsed') {
      var last = profits.slice(-6).reduce(function (a, b) { return a + b; }, 0) / 6;
      if (last <= 0 || cash < env.cash0 * 0.5) status = 'marginal';
    }
    var res = { status: status, month: month, cash: cash, avgW: agg.W / n, servedDay: agg.served / n, peakW: agg.peakW };
    if (status !== 'survived') res.cause = cause(agg, n);
    if (detail) { res.profits = profits; res.cashes = cashes; res.agg = agg; }
    return res;
  }
  function cause(a, n) {
    var lw = a.lostWait / Math.max(1, a.dem), ls = a.lostSeat / Math.max(1, a.dem);
    if (lw > 0.1) return a.crowd / n > 0.6 ? '픽업 동선 엉킴' : (a.u2 >= a.u1 ? '제조 대기열 병목' : '주문 대기열 병목');
    if (ls > 0.07) return '좌석 부족';
    if (a.labor > a.rev * 0.28) return '인건비 과다';
    return '수요 부족·고정비';
  }

  /* ---------- 10,000 스윕 ---------- */
  function sweep(designs, env) {
    var out = new Array(designs.length * CRISES.length);
    for (var i = 0; i < designs.length; i++) {
      var d = designs[i];
      if (!d.cache || d.cacheEnv !== env) buildCache(d, env);
      for (var c = 0; c < CRISES.length; c++) out[c * designs.length + i] = simulate(d, FX[c], env, 1000 + c);
    }
    return out;
  }
  // 서비스 기준: 표준 운영 피크 대기가 3분을 넘으면 감점 (원작의 'Passed Wait' 기준에 해당)
  function score(d, env) {
    var s = 0, worst = 1e9, pen = 0;
    for (var c = 0; c < CRISES.length; c++) {
      var r = simulate(d, FX[c], env, 1000 + c);
      if (c === 0) pen = Math.max(0, r.peakW - 3) * 1.5;
      s += r.status === 'survived' ? 2 : r.status === 'marginal' ? 1 : 0;
      worst = Math.min(worst, r.cash);
    }
    return s - pen + Math.max(-1, Math.min(1, worst / 20000)) * 0.9;
  }

  /* ---------- 가게 설계자: 이동 후보 ---------- */
  var MOVES = [
    { label: '2인 테이블 2개 제거', ok: function (d, e) { return d.two - 2 >= e.ranges.two[0]; }, ap: function (d) { d.two -= 2; } },
    { label: '2인 테이블 2개 추가', ok: function (d, e) { return d.two + 2 <= e.ranges.two[1]; }, ap: function (d) { d.two += 2; } },
    { label: '픽업 바 +0.6m 확장', ok: function (d, e) { return d.pickW + 0.6 <= e.ranges.pickW[1] + 1e-9; }, ap: function (d) { d.pickW = +(d.pickW + 0.6).toFixed(1); } },
    { label: '픽업 바 -0.6m 축소', ok: function (d, e) { return d.pickW - 0.6 >= e.ranges.pickW[0] - 1e-9; }, ap: function (d) { d.pickW = +(d.pickW - 0.6).toFixed(1); } },
    { label: '바리스타 1명 추가', ok: function (d, e) { return d.bar + 1 <= e.ranges.bar[1]; }, ap: function (d) { d.bar++; } },
    { label: '바리스타 1명 감축', ok: function (d, e) { return d.bar - 1 >= e.ranges.bar[0]; }, ap: function (d) { d.bar--; } },
    { label: '키오스크 도입', ok: function (d, e) { return e.ranges.pos && d.pos === 1; }, ap: function (d) { d.pos = 2; } },
    { label: '키오스크 철수', ok: function (d) { return d.pos === 2; }, ap: function (d) { d.pos = 1; } },
    { label: '3그룹 머신 교체', ok: function (d, e) { return e.ranges.machine && d.machine === 1; }, ap: function (d) { d.machine = 0.85; } },
    { label: '4인 테이블 → 공용 바 4석', ok: function (d, e) { return d.four - 1 >= e.ranges.four[0] && d.comm + 4 <= e.ranges.comm[1]; }, ap: function (d) { d.four--; d.comm += 4; } },
    { label: '창가 벤치 철거', ok: function (d, e) { return d.bench > 0 && e.ranges.bench[0] === 0; }, ap: function (d) { d.bench = 0; } },
    { label: '굿즈 진열대 철거', ok: function (d) { return d.md === 1; }, ap: function (d) { d.md = 0; } },
    { label: '굿즈 진열대 설치', ok: function (d, e) { return e.ranges.md && d.md === 0; }, ap: function (d) { d.md = 1; } },
    { label: '매장 2평 넓히기', ok: function (d, e) { return d.py + 2 <= e.ranges.py[1]; }, ap: function (d) { d.py += 2; } },
    { label: '매장 2평 줄이기', ok: function (d, e) { return d.py - 2 >= e.ranges.py[0]; }, ap: function (d) { d.py -= 2; } }
  ];
  function neighbors(d, env) {
    var out = [];
    MOVES.forEach(function (mv) {
      if (!mv.ok(d, env)) return;
      var n = clone(d); mv.ap(n); finish(n, env);
      if (feasible(n)) { n.move = mv.label; out.push(n); }
    });
    return out;
  }
  function improve(d, env, rounds, memo) {
    var cur = finish(clone(d), env), curS = memoScore(cur, env, memo), log = [];
    for (var k = 0; k < rounds; k++) {
      var best = null, bestS = curS + 0.05;
      neighbors(cur, env).forEach(function (n) { var s = memoScore(n, env, memo); if (s > bestS) { bestS = s; best = n; } });
      if (!best) break;
      log.push(best.move); best.name = d.name; cur = best; curS = bestS;
    }
    cur.moves = log; cur.score = curS; cur.id = d.id; cur.family = d.family; cur.variant = d.variant;
    return cur;
  }
  function memoScore(d, env, memo) {
    if (memo && memo[d.key] != null) return memo[d.key];
    var s = score(d, env); if (memo) memo[d.key] = s; return s;
  }

  /* ---------- 파산 설계자 vs 가게 설계자 (현재 안 대상) ---------- */
  function finalCash(d, list, env) { return simulate(d, compose(list), env, 7777); }
  // 파산 설계자: "설계로 버틸 수 있는(참조 설계 중 하나라도 생존) 위기 조합" 중 현재 설계에 가장 치명적인 것
  function attack(d, env, ref, beat) {
    var combos = [];
    for (var a = 1; a < CRISES.length; a++) { combos.push([a]); for (var b = a + 1; b < CRISES.length; b++) combos.push([a, b]); }
    var best = null, bestR = null;
    combos.forEach(function (cb) {
      var k = cb.join(',');
      if (beat[k] == null) beat[k] = ref.some(function (rd) { return finalCash(rd, cb, env).status !== 'collapsed'; });
      if (!beat[k]) return;
      var r = finalCash(d, cb, env);
      var worse = !bestR || (r.status === 'collapsed' && bestR.status !== 'collapsed') ||
        (r.status === 'collapsed' && bestR.status === 'collapsed' ? r.month < bestR.month : (r.status !== 'collapsed' && bestR.status !== 'collapsed' && r.cash < bestR.cash));
      if (worse) { best = cb; bestR = r; }
    });
    return { list: best || [0], res: bestR || finalCash(d, [0], env) };
  }
  function duel(d0, env, rounds, ref) {
    var memo = {}, beat = {}, hist = [], cur = finish(clone(d0), env), log = [];
    for (var r = 1; r <= rounds; r++) {
      var atk = attack(cur, env, ref, beat);
      log.push({ who: 'attack', round: r, list: atk.list, res: atk.res });
      // 방어: 공격 조합 + 위기 20개 점수로 국소 탐색
      hist.push(atk.list);
      var evalD = function (n) {
        var tot = memoScore(n, env, memo);
        hist.forEach(function (cb) {
          var a = finalCash(n, cb, env);
          tot += (a.status === 'survived' ? 8 : a.status === 'marginal' ? 5 : a.month / 9) + Math.max(-1, Math.min(1, a.cash / 20000));
        });
        return tot;
      };
      var curE = evalD(cur), moves = [];
      for (var k = 0; k < 4; k++) {
        var best = null, bestE = curE + 0.05;
        var curW = simulate(cur, FX[0], env, 1000).peakW;
        var okW = function (n) { var w = simulate(n, FX[0], env, 1000).peakW; return w <= 3 || w <= curW + 1e-9; };
        var nb = neighbors(cur, env).filter(okW);
        nb.forEach(function (n) { var e = evalD(n); if (e > bestE) { bestE = e; best = n; best.mv = [n.move]; } });
        if (!best) { // 한 수로 안 되면 두 수 앞까지 탐색
          nb.forEach(function (n) { neighbors(n, env).filter(okW).forEach(function (n2) { var e = evalD(n2); if (e > bestE) { bestE = e; best = n2; best.mv = [n.move, n2.move]; } }); });
        }
        if (!best) break;
        moves = moves.concat(best.mv); best.name = d0.name; cur = best; curE = bestE;
      }
      var after = finalCash(cur, atk.list, env);
      log.push({ who: 'defend', round: r, moves: moves, res: after, design: finish(clone(cur), env) });
      if (!moves.length) break;
    }
    cur.name = '제안 안 (방어 설계)';
    return { design: cur, log: log };
  }

  /* ---------- 임계점 ---------- */
  function cliff(designs, env, from, to, step) {
    var rows = [];
    for (var D = from; D <= to; D += step) {
      var e2 = Object.assign({}, env, { D: D });
      var best = null, bestS = -1;
      designs.forEach(function (d) {
        var dd = d; if (dd.cacheEnv !== env) buildCache(dd, env);
        var s = 0;
        var worst = 1e9;
        for (var c = 0; c < CRISES.length; c += 1) { var r = simulateWithCache(dd, FX[c], e2, env, 1000 + c); s += r.status === 'survived' ? 2 : r.status === 'marginal' ? 1 : 0; worst = Math.min(worst, r.cash); }
        s += Math.max(-1, Math.min(1, worst / 20000)) * 0.9;
        if (s > bestS) { bestS = s; best = dd; }
      });
      var base = simulateWithCache(best, FX[0], e2, env, 1000);
      rows.push({ D: D, best: best, score: Math.floor(bestS), cups: base.servedDay, status: base.status });
    }
    return rows;
  }
  // 캐시는 절대 수요(D) 기준이라 env.D만 바뀐 환경에서도 재사용
  function simulateWithCache(d, fx, e2, envCache, seed) {
    var keep = d.cacheEnv; d.cacheEnv = e2; var r = simulate(d, fx, e2, seed); d.cacheEnv = keep; return r;
  }

  return {
    HOURS: HOURS, CRISES: CRISES, FX: FX, DISTRICTS: DISTRICTS, TYPES: TYPES, CURRENT: CURRENT,
    makeEnv: makeEnv, genDesigns: genDesigns, finish: finish, clone: clone, describe: describe, buildCache: buildCache,
    simulate: simulate, sweep: sweep, score: score, improve: improve, memoScore: memoScore,
    duel: duel, attack: attack, compose: compose, cliff: cliff, hourEval: hourEval, lookup: lookup, profile: profile, MOVES: MOVES, feasible: feasible, DEFAULT_RANGES: DEFAULT_RANGES, normRanges: normRanges
  };
})();
if (typeof module !== 'undefined') module.exports = ENGINE;
