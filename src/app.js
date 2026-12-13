{
const E = ENGINE;
const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('ko-KR');
const pct = (a, b) => (a / b * 100).toFixed(1) + '%';
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const C3 = '#2b4c8f'; // 3D 매장 안의 강조색(남색)
const C = { org: '#1f3b73', pale: '#a9bbdd', dead: '#d9534f', gray: '#e3e7ee', ink: '#141a2b', mute: '#667085', line: '#e1e6ef', green: '#15803d' };
const tick = () => new Promise(r => setTimeout(r, 0));
const secs = min => Math.round(min * 60);
const won = v => (v >= 0 ? '+' : '−') + fmt(Math.abs(v)) + '만';
const ST = { survived: '생존', marginal: '한계', collapsed: '파산' };
const TYPEKO = { cafe: '스페셜티 카페', bakery: '베이커리', popup: '팝업 스토어', wine: '와인바' };
const DMUL = { cafe: 1, bakery: 0.75, popup: 0.5, wine: 0.22 };
const S = { run: 0, type: 'cafe' };

/* ---------- 입력 ---------- */
function fillDistricts(sel) { $('iDist').innerHTML = E.DISTRICTS.map(d => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join(''); if (sel) $('iDist').value = sel; }
function applyPreset() {
  const d = E.DISTRICTS.find(x => x.id === $('iDist').value), t = E.TYPES[S.type];
  $('iD').value = Math.round(d.D * DMUL[S.type]); $('iRent').value = d.rent; $('iPrice').value = t.price; $('iCogs').value = Math.round(t.cogs * 100);
  ctxText();
}
function ctxText() {
  const d = E.DISTRICTS.find(x => x.id === $('iDist').value);
  $('ctxTxt').textContent = `${d.name} · ${TYPEKO[S.type]} (${$('iPy').value}평)`;
}
const ADDR_KEYS = { seongsu: ['성수', '연무장', '성동'], yeonnam: ['연남', '마포', '홍대'], euljiro: ['을지로', '중구', '충무로'], gangnam: ['강남', '역삼', '서초'] };
function resolveAddr() {
  const t = $('iAddr').value.replace(/\s+/g, '');
  let hit = E.DISTRICTS.find(d => (ADDR_KEYS[d.id] || []).some(k => t.includes(k)) || (!ADDR_KEYS[d.id] && t.includes(d.name.replace(/\s+/g, ''))));
  if (!hit) hit = E.DISTRICTS[0];
  $('iDist').value = hit.id;
  const bud = Math.max(1000, +$('iBudget').value || 13000), cash = Math.round(bud * 0.23 / 100) * 100;
  $('iCash').value = cash; $('iInv').value = bud - cash;
}
function readEnv() {
  const n = id => +$(id).value;
  const e = E.makeEnv({ district: $('iDist').value, type: S.type, pyeong: n('iPy'), D: n('iD'), price: n('iPrice'), rent: n('iRent'),
    cash0: n('iCash'), cogs: n('iCogs') / 100, wage: n('iWage'), owner: n('iOwner'), loan: n('iLoan'), fixed: n('iFixed'), ranges: readRanges(), dine: CFG.dine, dwell: CFG.dwell });
  e.inv = n('iInv'); return e;
}
function readRanges() {
  const g = id => +$(id).value, rr = {};
  [['py', 'rPy'], ['two', 'rTwo'], ['four', 'rFour'], ['comm', 'rComm'], ['bench', 'rBench'], ['pickW', 'rPick'], ['bar', 'rBar']].forEach(([k, id]) => { rr[k] = [g(id + '0'), g(id + '1')]; });
  rr.pos = $('rPos').checked; rr.machine = $('rMac').checked; rr.md = $('rMd').checked; return rr;
}
function envLike(env, over) { // env를 바꿔 새 환경 만들기
  const e = E.makeEnv(Object.assign({ district: env.district, type: env.type, pyeong: env.pyeong, D: env.D, price: env.price * 10000, rent: env.rent,
    cash0: env.cash0, cogs: env.cogs, wage: env.wage, owner: env.owner, loan: env.loan, fixed: env.fixed, dine: env.dine, dwell: env.dwell }, over));
  e.inv = env.inv; return e;
}
function prog(p, msg) { $('prog').style.width = (p * 100).toFixed(1) + '%'; if (msg) $('stage').textContent = msg; }

/* ---------- 파이프라인 ---------- */
async function run() {
  const my = ++S.run;
  await SAMPLE_READY; if (my !== S.run) return;
  if (SAMPLE) { prog(0.01, 'AI 에이전트가 이 상권의 손님 행동을 추정하는 중…'); await aiCustomer(); if (my !== S.run) return; } else showCust();
  const env = readEnv(); S.env = env; ctxText();
  prog(0.02, '설계안 500개 생성 중…'); await tick();
  const designs = E.genDesigns(env, 500); S.designs = designs;
  const before = new Array(10000);
  for (let i = 0; i < 500; i += 25) {
    for (let j = i; j < i + 25; j++) for (let c = 0; c < 20; c++) before[c * 500 + j] = E.simulate(designs[j], E.FX[c], env, 1000 + c);
    const n = fmt((i + 25) * 20); $('k1').textContent = n + ' / 10,000'; $('wfTag').textContent = `● ${n} / 10,000 병렬 실행`;
    prog(0.02 + 0.13 * (i + 25) / 500, `기존 설계 36개월 엔진 실행… ${n} / 10,000`); await tick(); if (my !== S.run) return;
  }
  S.before = before; S.after = S.afterRes = S.duel = S.cliff = S.tests = S.sen = null; renderSen();
  renderKpi(); drawMatrix();
  const memo = {}, after = new Array(500);
  for (let i = 0; i < 500; i += 10) {
    for (let j = i; j < i + 10; j++) {
      let all = true; for (let c = 0; c < 20; c++) if (before[c * 500 + j].status !== 'survived') { all = false; break; }
      if (all) { const k = E.finish(E.clone(designs[j]), env); k.moves = []; k.id = j; k.family = designs[j].family; k.variant = designs[j].variant; after[j] = k; }
      else after[j] = E.improve(designs[j], env, 3, memo);
    }
    prog(0.15 + 0.5 * (i + 10) / 500, `가게 설계자가 설계안을 고치는 중… ${i + 10} / 500`); await tick(); if (my !== S.run) return;
  }
  S.after = after;
  const afterRes = new Array(10000);
  for (let i = 0; i < 500; i += 50) {
    for (let j = i; j < i + 50; j++) for (let c = 0; c < 20; c++) afterRes[c * 500 + j] = E.simulate(after[j], E.FX[c], env, 1000 + c);
    prog(0.65 + 0.07 * (i + 50) / 500, '제안 설계로 1만 개 다시 계산 중…'); await tick(); if (my !== S.run) return;
  }
  S.afterRes = afterRes; renderKpi(); drawMatrix();
  $('wfRun').textContent = `36개월 엔진 계산 완료 · 제안 설계 ${fmt(count(afterRes, 'survived'))} / 10,000 생존`;
  prog(0.73, '파산 설계자와 가게 설계자가 대결 중…'); await tick();
  S.ref = after.map((d, i) => ({ d, s: d.score != null ? d.score : 40 + i * 1e-6 })).filter(x => E.simulate(x.d, E.FX[0], env, 1000).peakW <= 3).sort((a, b) => b.s - a.s).slice(0, 25).map(x => x.d);
  if (S.ref.length < 5) S.ref = after.slice().sort((a, b) => (b.score || 40) - (a.score || 40)).slice(0, 25);
  await SAMPLE_READY;
  if (SAMPLE) {
    prog(0.73, 'Claude 에이전트 두 명이 대결 중… (1~3분 걸려요)');
    while (aiBusy) { await new Promise(r => setTimeout(r, 300)); } if (my !== S.run) return; // 이전 실행의 대결이 정리될 때까지
    S.duel = null; $('duel').innerHTML = '';
    await claudeDuel(my); if (my !== S.run) return;
    if (!S.duel || !S.duel.log.length) ruleDuel();
    renderReport();
  } else { ruleDuel(); renderReport(); $('aiMsg').textContent = 'Claude 에이전트는 claude.ai에서 열었을 때만 쓸 수 있어서, 지금은 규칙 기반 결과를 보여줘요.'; }
  const rows = [], lo = Math.max(40, Math.round(env.D * 0.55 / 10) * 10), hi = Math.round(env.D * 1.6 / 10) * 10;
  for (let D = lo; D <= hi; D += 10) {
    rows.push(E.cliff(after, env, D, D, 10)[0]);
    prog(0.75 + 0.12 * (D - lo) / (hi - lo), `임계점 찾는 중… 일 잠재 고객 ${D}명`); await tick(); if (my !== S.run) return;
  }
  S.cliff = rows; renderReport();
  runTests(); renderReport();
  await runSensitivity(my); if (my !== S.run) return;
  await runTypes(my); if (my !== S.run) return;
  prog(1, `완료 · ${E.DISTRICTS.find(x => x.id === env.district).name} ${E.TYPES[env.type].name} ${env.pyeong}평 · 시나리오 1만 개 × 36개월`);
}

/* ---------- KPI ---------- */
function count(arr, s) { let n = 0; for (const r of arr) if (r && r.status === s) n++; return n; }
function rescuedN() { let n = 0; for (let i = 0; i < 10000; i++) if (S.before[i].status !== 'survived' && S.afterRes[i].status === 'survived') n++; return n; }
function renderKpi() {
  const b = S.before; if (!b) return;
  const bs = count(b, 'survived');
  $('k3').textContent = `${fmt(bs)} (${pct(bs, 10000)})`; $('k3s').textContent = `기존 설계 · 파산 ${fmt(count(b, 'collapsed'))}`;
  if (!S.afterRes) { $('k2').textContent = '계산 중…'; $('k4').textContent = '–'; return; }
  const as = count(S.afterRes, 'survived'), rs = rescuedN();
  $('k2').textContent = `${fmt(as)} (${pct(as, 10000)})`; $('k4').textContent = `+${fmt(rs)}개`;
  $('mxRes').textContent = `설계로 살린 가게: +${fmt(rs)}개`;
}

/* ---------- 탭 ---------- */
function showTab(t) {
  for (const x of $('tabs').querySelectorAll('button')) x.setAttribute('aria-selected', x.dataset.t === t);
  for (const p of document.querySelectorAll('section.pane')) p.hidden = p.id !== t;
  if (t === 't3d') resize3d(); if (t === 'tmx') drawMatrix(); if (t === 'trep') renderReport(); if (t === 'ttype') renderTypes();
}
$('tabs').addEventListener('click', e => { const b = e.target.closest('button[data-t]'); if (b) showTab(b.dataset.t); });

/* ---------- 웨이퍼 매트릭스 ---------- */
S.mode = 'after'; S.sel = null; S.filter = 'all';
function idxToRC(k) { const c = Math.floor(k / 500), i = k % 500; return { r: c * 5 + Math.floor(i / 100), col: i % 100, c, i }; }
function rcToIdx(r, col) { return Math.floor(r / 5) * 500 + (r % 5) * 100 + col; }
function cellColor(k) {
  const b = S.before[k], a = S.afterRes ? S.afterRes[k] : null;
  const st = s => s === 'survived' ? C.org : s === 'marginal' ? C.pale : C.dead;
  if (S.mode === 'before' || !a) return st(b.status);
  if (S.mode === 'after') return st(a.status);
  if (b.status !== 'survived' && a.status === 'survived') return C.org;
  if (a.status === 'collapsed') return C.dead;
  if (a.status === 'marginal') return C.pale;
  return '#d9d9d3';
}
function passes(k) {
  const f = S.filter, b = S.before[k], a = S.afterRes && S.afterRes[k];
  if (f === 'rescued') return a && b.status !== 'survived' && a.status === 'survived';
  if (f === 'choked') return b.status !== 'survived' && /병목|동선|좌석/.test(b.cause || '');
  if (f === 'top') return a && a.cash >= S.topCut;
  return true;
}
const RGB = {}; function rgb(h) { if (!RGB[h]) RGB[h] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return RGB[h]; }
function drawMatrix() {
  if (!S.before) return;
  const cv = $('cmx'), g = cv.getContext('2d'), img = g.createImageData(100, 100);
  if (S.afterRes && S.filter === 'top') { const cs = S.afterRes.map(r => r.cash).sort((x, y) => y - x); S.topCut = cs[99]; }
  for (let k = 0; k < 10000; k++) {
    const { r, col } = idxToRC(k), p = (r * 100 + col) * 4, c = rgb(cellColor(k)), on = passes(k);
    img.data[p] = c[0]; img.data[p + 1] = c[1]; img.data[p + 2] = c[2]; img.data[p + 3] = on ? 255 : 45;
  }
  g.putImageData(img, 0, 0);
  if (S.sel != null) { const { r, col } = idxToRC(S.sel); g.strokeStyle = '#fff'; g.lineWidth = 0.7; g.strokeRect(col - 0.8, r - 0.8, 2.6, 2.6); }
  $('ylab').innerHTML = [0, 1, 2, 3, 4, 5, 9, 14, 19].map(c => `<span style="top:${c * 5 + 1.2}%">위기 ${String(c + 1).padStart(2, '0')}</span>`).join('');
  const src = S.mode === 'before' || !S.afterRes ? S.before : S.afterRes;
  const lg = S.mode === 'delta' ? [[C.org, '설계로 살린 가게'], ['#d9d9d3', '원래 생존'], [C.pale, '한계'], [C.dead, '파산']] : [[C.org, `생존 (${fmt(count(src, 'survived'))})`], [C.pale, `한계 (${fmt(count(src, 'marginal'))})`], [C.dead, `파산 (${fmt(count(src, 'collapsed'))})`]];
  $('legend').innerHTML = lg.map(([v, t]) => `<span><i style="background:${v}"></i>${t}</span>`).join('');
  if (S.afterRes) $('leadMx').textContent = `1만 개 중 ${fmt(count(src, 'survived'))}개가 36개월을 버텼어요 — ${S.mode === 'before' ? '기존 설계' : '제안 설계'}`;
}
for (const b of document.querySelectorAll('[data-m]')) b.addEventListener('click', () => { S.mode = b.dataset.m; for (const x of document.querySelectorAll('[data-m]')) x.setAttribute('aria-pressed', x === b); drawMatrix(); });
for (const b of document.querySelectorAll('[data-f]')) b.addEventListener('click', () => { S.filter = b.dataset.f; for (const x of document.querySelectorAll('[data-f]')) x.setAttribute('aria-pressed', x === b); drawMatrix(); });
$('cmx').addEventListener('click', e => { const r = $('cmx').getBoundingClientRect(); selectRun(rcToIdx(Math.min(99, Math.floor((e.clientY - r.top) / r.height * 100)), Math.min(99, Math.floor((e.clientX - r.left) / r.width * 100)))); });
$('cmx').addEventListener('keydown', e => {
  let { r, col } = idxToRC(S.sel == null ? 0 : S.sel);
  if (e.key === 'ArrowRight') col = Math.min(99, col + 1); else if (e.key === 'ArrowLeft') col = Math.max(0, col - 1);
  else if (e.key === 'ArrowDown') r = Math.min(99, r + 1); else if (e.key === 'ArrowUp') r = Math.max(0, r - 1); else return;
  e.preventDefault(); selectRun(rcToIdx(r, col));
});
$('runGo').onclick = () => { const v = +$('runNo').value; if (v >= 1 && v <= 10000) selectRun(v - 1); };
$('bResweep').onclick = () => run();
let tourT = null;
$('tour').onclick = () => {
  if (tourT) { clearInterval(tourT); tourT = null; $('tour').textContent = '▶ 자동 둘러보기'; return; }
  $('tour').textContent = '■ 멈춤';
  tourT = setInterval(() => { if (!S.afterRes || $('tmx').hidden) return; let k, n = 0; do { k = Math.floor(Math.random() * 10000); } while (!passes(k) && n++ < 400); selectRun(k); }, 1800);
};
function selectRun(k) {
  if (!S.before) return;
  S.sel = k; drawMatrix();
  const { c, i, r: row, col } = idxToRC(k), env = S.env, d0 = S.designs[i], d1 = S.after ? S.after[i] : null;
  const rb = E.simulate(d0, E.FX[c], env, 1000 + c, true), ra = d1 ? E.simulate(d1, E.FX[c], env, 1000 + c, true) : null;
  const rescued = ra && rb.status !== 'survived' && ra.status === 'survived';
  const show = ra || rb, sd = d1 || d0;
  const peakLam = env.D * E.profile(1)[4] / 60, cap = sd.bar / (env.s2 * sd.machine * sd.spatial);
  let acc = -env.inv; const cum = show.profits.map(p => (acc += p + env.loan));
  const bep = cum.findIndex(v => v >= 0);
  const tag = show.status === 'survived' ? (rescued ? '생존 · 설계로 구조' : '생존') : show.status === 'marginal' ? '한계' : '파산';
  $('runBox').innerHTML = `
   <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px"><h3>가게 #${String(k + 1).padStart(5, '0')} / 10,000</h3><span class="rtag ${show.status === 'collapsed' ? 'dead' : ''}">${tag}</span></div>
   <div class="mono" style="font-size:11px;color:var(--mute)">설계 패밀리 ${d0.family} · 변형 ${d0.variant} · ${row + 1}행 ${col + 1}열</div>
   <div class="kv">
    <div><small>위기 상황</small><b>위기 ${String(c + 1).padStart(2, '0')} · ${esc(E.CRISES[c].short)}</b></div>
    <div><small>피크 유입 / 처리 용량</small><b>분당 ${peakLam.toFixed(2)} / ${cap.toFixed(2)}명</b></div>
    <div><small>피크 대기 (기존 → 제안)</small><b>${secs(rb.peakW)}초${ra ? ' → ' + secs(ra.peakW) + '초' : ''}</b></div>
    <div><small>홀 여유 / 월 순이익</small><b>${sd.free.toFixed(1)}㎡ · ${won(show.profits.slice(-6).reduce((a, b) => a + b, 0) / Math.min(6, show.profits.length))}</b></div>
   </div>
   <div class="mono" style="display:flex;justify-content:space-between;font-size:10px;color:var(--mute);margin-bottom:4px"><span>36개월 누적 수익</span><span style="color:var(--org)">${bep >= 0 ? '회수 ' + (bep + 1) + '개월' : '회수 ' + cum.length + '개월 초과'} · ${won(cum[cum.length - 1])}</span></div>
   <canvas id="cash" aria-label="누적 투자수익 곡선"></canvas>
   <div class="diag">진단: ${rb.cause ? esc(rb.cause) : '병목 없음'}${rescued ? ' → 제안 설계로 구조 (' + esc(d1.moves.join(', ')) + ')' : ra && ra.status !== 'survived' ? ' → 설계로 못 막는 위기, 계약 재검토 신호' : ''}${show.status === 'collapsed' ? ' · ' + show.month + '개월 차 파산' : ''}</div>
   <p style="font-size:13px;margin:8px 0 0;color:var(--mute)">${esc(E.describe(sd))}</p>`;
  drawCash($('cash'), cum, bep);
}
function drawCash(cv, a, bep) {
  const w = cv.clientWidth, h = cv.clientHeight, dpr = devicePixelRatio || 1; cv.width = w * dpr; cv.height = h * dpr;
  const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const mn = Math.min(...a, 0), mx = Math.max(...a, 0), X = m => 8 + (w - 16) * m / 35, Y = v => 10 + (h - 26) * (1 - (v - mn) / (mx - mn || 1));
  g.strokeStyle = C.line; g.beginPath(); g.moveTo(8, Y(0)); g.lineTo(w - 8, Y(0)); g.stroke();
  g.fillStyle = C.mute; g.font = '10px "JetBrains Mono", monospace'; g.fillText('1개월 (' + won(a[0]) + ')', 8, h - 4); g.fillText(a.length + '개월', w - 40, h - 4);
  g.strokeStyle = C.org; g.lineWidth = 2; g.beginPath(); a.forEach((v, m) => m ? g.lineTo(X(m), Y(v)) : g.moveTo(X(m), Y(v))); g.stroke();
  if (bep >= 0) { g.fillStyle = C.org; g.beginPath(); g.arc(X(bep), Y(a[bep]), 3.5, 0, 7); g.fill(); }
}

/* ---------- 3D ---------- */
const T = { which: 'after', play: true, peak: 0, items: [], agents: [], sel: null, swarm: false, revolve: false };
let W3 = 7.6, D3 = 4.6, ENT = { x: W3 / 2 - 1.3, z: D3 / 2 }, SC = 1;
const VIEW_AREA = 3; // 3D 화면 공간 배율(면적). 계산(평수·임대료)에는 영향 없음
/* 매장 설정(카페 운영 게임처럼): 건물 모양·입구 위치는 3D에만, 매장 이용 비율·체류 시간은 계산에도 쓰임 */
const CFG = { shape: 'rect', entP: 0.97, dine: null, dwell: null };
function voidRect() { // 건물 밖(비어 있는) 영역
  if (CFG.shape === 'g') return { x0: -W3 / 2 - 0.01, x1: -W3 / 2 + W3 * 0.36, z0: D3 / 2 - D3 * 0.45, z1: D3 / 2 + 0.01 };
  if (CFG.shape === 'n') return { x0: W3 / 2 - W3 * 0.36, x1: W3 / 2 + 0.01, z0: -D3 / 2 - 0.01, z1: -D3 / 2 + D3 * 0.42 };
  return null;
}
const inVoid = (x, z, hw, hd) => { const V = voidRect(); return !!V && x + (hw || 0) > V.x0 && x - (hw || 0) < V.x1 && z + (hd || 0) > V.z0 && z - (hd || 0) < V.z1; };
function entRange() { const V = voidRect(); return { lo: (CFG.shape === 'g' ? V.x1 : -W3 / 2) + 1.0, hi: W3 / 2 - 1.0 }; }
function setEnt() { const { lo, hi } = entRange(); ENT = { x: +(lo + (hi - lo) * CFG.entP).toFixed(2), z: D3 / 2 }; }
function setSize(py) { SC = Math.sqrt((py || 15) / 15 * VIEW_AREA); W3 = +(7.6 * SC).toFixed(2); D3 = +(4.6 * SC).toFixed(2); setEnt(); }
const TBL = k => k === 'two' || k === 'four' || k === 'six';
const chairX = o => !!o.cx || (o.k !== 'two' && o.w < o.d); // 의자가 x쪽(좌우)에 붙는지
const SCN = [
  { name: '평시 점심 피크', ko: '평시 점심 피크', dem: 1, peak: 1, svc: 1 },
  { name: '오피스 입주 피크', ko: '오피스 입주 피크', dem: 1.12, peak: 1.6, svc: 1 },
  { name: 'SNS 바이럴', ko: 'SNS 바이럴', dem: 1.55, peak: 1.4, svc: 1 },
  { name: '폭우 몰림', ko: '폭우 몰림', dem: 0.85, peak: 1.6, svc: 1 },
  { name: '핵심 직원 이탈', ko: '핵심 직원 이탈', dem: 1, peak: 1, svc: 1.35 },
  { name: '주말 한산', ko: '주말 한산', dem: 0.75, peak: 1, svc: 1 }
];
$('scnSel').innerHTML = SCN.map((s, i) => `<option value="${i}">${i + 1} · ${s.ko}</option>`).join('');
let FIXN = 0;
const GRID = 0.5, snapX = v => -W3 / 2 + GRID / 2 + Math.round((v + W3 / 2 - GRID / 2) / GRID) * GRID, snapZ = v => -D3 / 2 + GRID / 2 + Math.round((v + D3 / 2 - GRID / 2) / GRID) * GRID;
function layout(d) {
  const it = [], add = o => { o.id = 'f' + (FIXN++); it.push(o); return o; };
  add({ k: 'pos', label: '주문·계산대', x: -0.4, z: -D3 / 2 + 0.4, w: 1.8, d: 0.7, h: 1.0, fixed: true });
  const V = voidRect();
  add({ k: 'pick', label: '에스프레소 픽업 바', x: (CFG.shape === 'n' ? V.x0 : W3 / 2) - 0.35, z: -D3 / 2 + 0.1 + d.pickW / 2, w: 0.6, d: d.pickW, h: 1.0, fixed: true });
  add({ k: 'back', label: '로스터리·창고', x: -W3 / 2 + 1.2, z: -D3 / 2 + 0.3, w: 1.6, d: 0.5, h: 1.4, fixed: true });
  if (d.md) add({ k: 'md', label: '원두·굿즈 진열대', x: 0.9, z: 1.85, w: 1.3, d: 0.45, h: 1.0 });
  if (d.bench) add({ k: 'bench', label: '창가 대기 벤치', x: -W3 / 2 + 0.3, z: CFG.shape === 'g' ? (-D3 / 2 + 1.0 + V.z0) / 2 : 0, w: 0.45, d: d.bench * 0.55, h: 0.45, seats: d.bench });
  if (d.comm) { // 앞벽을 따라, 입구를 피해 넓은 쪽에
    const L = d.comm * 0.6, a0 = (CFG.shape === 'g' ? V.x1 : -W3 / 2) + 0.3, leftSpan = ENT.x - 1.0 - a0, rightSpan = W3 / 2 - 0.3 - (ENT.x + 1.0);
    const x = leftSpan >= L || leftSpan >= rightSpan ? a0 + L / 2 : ENT.x + 1.0 + L / 2;
    add({ k: 'comm', label: '공용 바', x, z: D3 / 2 - 0.3, w: L, d: 0.45, h: 1.0, seats: d.comm });
  }
  // 카페 소품(고정, 손님이 지나갈 수 없음): 테이블은 이것들을 피해서 놓임
  const pos0 = it[0], pk0 = it[1], deco = (k, label, x, z, w, dd, h) => add({ k, label, x, z, w, d: dd, h, fixed: true, deco: true });
  if (V) deco('void', '건물 밖', (V.x0 + V.x1) / 2, (V.z0 + V.z1) / 2, V.x1 - V.x0, V.z1 - V.z0, 0);
  deco('case', '디저트 쇼케이스', pos0.x - pos0.w / 2 - 0.75, -D3 / 2 + 0.35, 1.2, 0.6, 1.15);
  deco('self', '셀프바·퇴식대', pk0.x + 0.05, pk0.z + pk0.d / 2 + 0.95, 0.5, 1.0, 0.95);
  const place = (w, dd, cx) => findSpot(it, w, dd, cx);
  it.filter(o => !o.fixed).forEach(o => { o.x = Math.max(-W3 / 2 + o.w / 2, Math.min(W3 / 2 - o.w / 2, snapX(o.x))); o.z = Math.max(-D3 / 2 + o.d / 2, Math.min(D3 / 2 - o.d / 2, snapZ(o.z))); });
  let n4 = 0, n2 = 0;
  for (let n = 0; n < d.four; n++) { const p = place(1.2, 0.8); add({ k: 'four', label: '4인 테이블 ' + String.fromCharCode(65 + n4++), x: p.x, z: p.z, w: 1.2, d: 0.8, h: 0.72, seats: 4 }); }
  for (let n = 0; n < d.two; n++) { const p = place(0.7, 0.7, true); add({ k: 'two', cx: true, label: '2인 테이블 ' + String.fromCharCode(65 + n2++), x: p.x, z: p.z, w: 0.7, d: 0.7, h: 0.72, seats: 2 }); }
  return it;
}
function findSpot(items, w, dd, cx) { // 동선(입구→주문→픽업→입구)과 다른 가구를 피한 빈자리, 없으면 동선 위라도(=좌석 과다)
  const segs = pathPts(items).segs;
  const pathD = r => { let m = 9; for (const [a, b] of segs) for (let t = 0; t <= 1; t += 0.04) m = Math.min(m, rectDist({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, r)); return m; };
  const ext = o => TBL(o.k) ? (chairX(o) ? { w: o.w + 0.7, d: o.d + 0.1 } : { w: o.w + 0.1, d: o.d + 0.7 }) : { w: o.w, d: o.d };
  const free = r => items.every(o => { const e = ext(o), g = o.k === 'void' ? 0 : 0.9; return Math.abs(o.x - r.x) * 2 >= e.w + r.w + g || Math.abs(o.z - r.z) * 2 >= e.d + r.d + g; });
  let fb = null;
  for (let z = snapZ(-1.0 + dd / 2); z <= D3 / 2 - 0.7; z += GRID) for (let x = snapX(-W3 / 2 + 0.9 + w / 2); x <= W3 / 2 - 1.2; x += GRID) {
    const r = cx ? { x, z, w: w + 0.7, d: dd + 0.1 } : { x, z, w: w + 0.1, d: dd + 0.7 }; if (!free(r)) continue;
    if (pathD(r) >= 0.35) return { x, z }; if (!fb) fb = { x, z };
  }
  return fb || { x: snapX(0), z: snapZ(0.4) };
}
function designFromItems(base, items) {
  const d = E.clone(base);
  d.two = items.filter(i => i.k === 'two').length; d.four = items.filter(i => i.k === 'four').length; d.six = items.filter(i => i.k === 'six').length;
  d.comm = items.filter(i => i.k === 'comm').reduce((a, i) => a + i.seats, 0); d.bench = items.filter(i => i.k === 'bench').reduce((a, i) => a + i.seats, 0);
  d.md = items.some(i => i.k === 'md') ? 1 : 0; return d;
}
function pathPts(items) {
  const pos = items.find(i => i.k === 'pos'), pk = items.find(i => i.k === 'pick');
  // 격자형(ㄱ자) 동선: 입구 → 오른쪽 통로 → 주문대 앞 → 픽업 바 → 오른쪽 통로 → 입구
  const E = { x: ENT.x, z: ENT.z - 0.2 }, Q = { x: pos.x, z: pos.z + pos.d / 2 + 0.35 }, K = { x: pk.x - pk.w / 2 - 0.35, z: pk.z };
  const A = { x: E.x, z: Q.z }, B = { x: K.x, z: E.z - 1.0 }, E2 = { x: E.x, z: E.z - 1.0 };
  const legs = [[E, A, Q], [Q, K], [K, B, E2, E]], segs = [];
  legs.forEach(l => { for (let i = 1; i < l.length; i++) segs.push([l[i - 1], l[i]]); });
  return { E, Q, K, A, B, legs, segs };
}
function rectDist(p, r) { const dx = Math.max(Math.abs(p.x - r.x) - r.w / 2, 0), dz = Math.max(Math.abs(p.z - r.z) - r.d / 2, 0); return Math.hypot(dx, dz); }
function geo(items) {
  const P = pathPts(items), obs = items.filter(i => i.k !== 'pos' && i.k !== 'pick');
  let len = 0, clear = 9, blocked = 0, n = 0; const seg = [];
  for (const leg of P.legs) {
    let legL = 0, bl = 0;
    for (let i = 1; i < leg.length; i++) {
      const a = leg[i - 1], b = leg[i], L = Math.hypot(b.x - a.x, b.z - a.z); legL += L; len += L;
      for (let t = 0.06; t < L - 0.06; t += 0.1) {
        const p = { x: a.x + (b.x - a.x) * t / L, z: a.z + (b.z - a.z) * t / L }; n++;
        let m = 9; for (const o of obs) m = Math.min(m, rectDist(p, o));
        if (Math.hypot(p.x - P.Q.x, p.z - P.Q.z) > 0.3 && Math.hypot(p.x - P.K.x, p.z - P.K.z) > 0.3) { clear = Math.min(clear, m); if (m < 0.3) { blocked++; bl++; } }
      }
    }
    seg.push(legL + bl * 0.16);
  }
  return { walk: len + blocked * 0.16, seg, clear: Math.max(0, clear), blocked, spatial: Math.min(1.9, 1 + Math.max(0, 0.7 - clear) * 0.6 + blocked / Math.max(1, n) * 1.2) };
}
function peakMetrics(base, items) {
  const env = S.env, g = geo(items), dd = designFromItems(base, items);
  dd.spatialOverride = g.spatial; dd.walkOverride = g.walk; E.finish(dd, env);
  const P = SCN[T.peak], lam = env.D * P.dem * E.profile(P.peak)[4] / 60;
  const r = E.hourEval(dd, lam, env, P.svc, dd.bar);
  return { g, d: dd, W: r.W, servedH: r.served * 60, lam, lost: Math.max(0, (r.lostWait + r.lostSeat) * 60), crowd: r.crowd, u1: r.u1, u2: r.u2, seats: dd.seats };
}
let R = null;
function mat(c, o) { const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: 0.88, metalness: 0 }); if (o != null) { m.transparent = true; m.opacity = o; m.depthWrite = false; } return m; }
function chip(text, style) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), f = '500 30px "JetBrains Mono", Inter, monospace';
  g.font = f; const tw = g.measureText(text).width, w = Math.ceil(tw + 40), h = 56; cv.width = w; cv.height = h;
  g.font = f; const st = Array.isArray(style) ? style : { dark: ['#1d1d1b', '#ffffff', C3], light: ['#ffffff', '#1d1d1b', '#d4d4cd'], org: ['#eaf0fb', C3, C3], plain: [null, '#1d1d1b', null] }[style || 'light'];
  if (st[0]) { g.fillStyle = st[0]; g.beginPath(); if (g.roundRect) g.roundRect(2, 2, w - 4, h - 4, 10); else g.rect(2, 2, w - 4, h - 4); g.fill(); g.lineWidth = 3; g.strokeStyle = st[2]; g.stroke(); }
  g.fillStyle = st[1]; g.textBaseline = 'middle'; g.fillText(text, 20, h / 2 + 1);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true }));
  const k = 0.24 * Math.max(1, SC * 0.75); sp.scale.set(w / h * k, k, 1); sp.renderOrder = 10; return sp;
}
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2600); }
function build3d() {
  if (!S.duel) return;
  if (!window.THREE) { toast('3D 라이브러리를 불러오지 못했어요'); return; }
  const cv = $('c3d');
  if (!R) {
    const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1.6, 0.1, 200);
    cam.position.set(6.4, 7.2, 8);
    const ctr = new THREE.OrbitControls(cam, cv); ctr.enableDamping = true; ctr.dampingFactor = 0.06; ctr.target.set(0, 0, 0.2); ctr.maxPolarAngle = Math.PI * 0.47; ctr.minDistance = 6; ctr.maxDistance = 40;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d5cc, 0.72));
    const dl = new THREE.DirectionalLight(0xfff8f0, 0.62); dl.position.set(-5, 12, 7); dl.castShadow = true;
    dl.shadow.mapSize.set(2048, 2048); dl.shadow.radius = 6; dl.shadow.bias = -0.0006; Object.assign(dl.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 }); scene.add(dl);
    const fill = new THREE.DirectionalLight(0xffffff, 0.18); fill.position.set(6, 5, -4); scene.add(fill);
    R = { renderer, scene, cam, ctr, group: new THREE.Group(), agentsG: new THREE.Group(), swarmG: new THREE.Group(), ray: new THREE.Raycaster(), plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0) };
    scene.add(R.group, R.agentsG, R.swarmG);
    bindPointer(cv); new ResizeObserver(resize3d).observe(cv);
    let last = performance.now();
    const loop = now => {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if ($('t3d').hidden || document.hidden) return;
      if (T.play) stepSim(dt);
      T.routeAcc = (T.routeAcc || 0) + dt; if (T.routeAcc > 0.5) { T.routeAcc = 0; updateRoutes(); }
      if (T.flow && T.routes) { const arr = T.flow.geometry.attributes.position.array, v = new THREE.Vector3(); T.flowPhase.forEach((p, i) => { p.t += p.v * dt; if (p.t > 1) p.t -= 1; T.routes[p.r].curve.getPoint(p.t, v); arr[i * 3] = v.x; arr[i * 3 + 1] = v.y + 0.02; arr[i * 3 + 2] = v.z; }); T.flow.geometry.attributes.position.needsUpdate = true; }
      if (T.revolve) { const p = R.cam.position, t = R.ctr.target, a = dt * 0.25, x = p.x - t.x, z = p.z - t.z; p.x = t.x + x * Math.cos(a) - z * Math.sin(a); p.z = t.z + x * Math.sin(a) + z * Math.cos(a); }
      R.ctr.update(); R.renderer.render(R.scene, R.cam);
    };
    requestAnimationFrame(loop);
  }
  T.base = T.which === 'before' ? S.designs[0] : S.duel.design;
  setSize(S.designs[0].py); const bl = layout(S.designs[0]); T.beforeM0 = { items: bl };
  setSize(T.base.py);
  T.items = layout(T.base); T.sel = T.items.find(i => !i.fixed) || null;
  { const keep = [W3, D3, ENT, SC]; setSize(S.designs[0].py); T.beforeM = peakMetrics(S.designs[0], layout(S.designs[0])); [W3, D3, ENT, SC] = keep; }
  const after = T.which === 'after';
  $('fpTag').textContent = (after ? '제안 안' : '기존 안') + ' · 가구를 끌거나 360° 돌려보세요';
  $('fpTitle').textContent = after ? '제안 평면도 (설계 A · 픽업 중심)' : '기존 평면도 (현재 안 · 좌석 우선)';
  $('bP').setAttribute('aria-pressed', after); $('bB').setAttribute('aria-pressed', !after);
  drawScene(); resetSim(); fixChips(); updateHud(); resize3d();
}
function resize3d() {
  if (!R) return; const cv = $('c3d'), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  R.renderer.setSize(w, h, false); R.cam.aspect = w / h; R.cam.updateProjectionMatrix();
  if (R.fitSC !== SC || R.fitA !== (w / h < 1.2)) { R.fitSC = SC; R.fitA = w / h < 1.2; const k = SC * (w / h < 1.2 ? 1.75 : 1); R.cam.position.set(6.4 * k, 7.2 * k, 8 * k); R.ctr.target.set(0, 0, 0.2); }
}
function edgeOf(m, c) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 28), new THREE.LineBasicMaterial({ color: new THREE.Color(c || '#bdbdb6'), transparent: true, opacity: 0.75 })); m.add(e); return e; }
function rbox(w, h, d) { const r = Math.min(0.045, w / 4, h / 4, d / 4); return THREE.RoundedBoxGeometry && r > 0.008 ? new THREE.RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d); }
function shade(m) { m.traverse(o => { if (o.isMesh && !o.userData.ghost) { o.castShadow = true; o.receiveShadow = true; } }); return m; }
function floorText(text, color, size) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), f = `600 ${size || 34}px "JetBrains Mono", "Noto Sans KR", monospace`;
  g.font = f; const w = Math.ceil(g.measureText(text).width + 24); cv.width = w; cv.height = 52; g.font = f; g.fillStyle = color || '#8a8a83'; g.textBaseline = 'middle'; g.fillText(text, 12, 27);
  const fk = 0.26 * Math.max(1, SC * 0.7), m = new THREE.Mesh(new THREE.PlaneGeometry(w / 52 * fk, fk), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; return m;
}
function glow(color, size) {
  if (!T.glowTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); T.glowTex = new THREE.CanvasTexture(c); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glowTex, color: new THREE.Color(color), transparent: true, depthWrite: false, opacity: 0.55 })); s.scale.set(size, size, 1); return s;
}
function drawScene() {
  const G = R.group; while (G.children.length) G.remove(G.children[0]);
  const EDGE = '#a9a9a2', W0 = '#ffffff';
  const box = (w, h, d, x, y, z, c, ec, o) => { const m = new THREE.Mesh(rbox(w, h, d), mat(c, o)); m.position.set(x, y, z); G.add(m); if (ec) edgeOf(m, ec); shade(m); return m; };
  // 바닥판 + 둘레 궤도선
  { const V = voidRect(), xl = -W3 / 2 - 0.6, xr = W3 / 2 + 0.6, zb = -D3 / 2 - 0.6, zf = D3 / 2 + 0.6; // 바닥판도 건물 모양대로
    const pl = !V ? [[xl, xr, zb, zf]] : CFG.shape === 'g' ? [[xl, xr, zb, V.z0], [V.x1, xr, V.z0, zf]] : [[xl, V.x0, zb, V.z1], [xl, xr, V.z1, zf]];
    for (const [a, b, c, d] of pl) box(b - a, 0.16, d - c, (a + b) / 2, -0.08, (c + d) / 2, '#fbfbfa', '#c3c3bc'); }
  const ring = new THREE.EllipseCurve(0, 0, W3 * 0.78, D3 * 0.95, 0, Math.PI * 2).getPoints(120).map(p => new THREE.Vector3(p.x, 0.02, p.y));
  G.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ring), new THREE.LineBasicMaterial({ color: 0xcfcfc8 })));
  // 바닥 격자: 0.5m 타일을 살짝 띄워 칸이 보이게
  const tileG = new THREE.BoxGeometry(0.46, 0.02, 0.46), tileM = mat('#ffffff'), tileE = new THREE.EdgesGeometry(tileG), tileL = new THREE.LineBasicMaterial({ color: new THREE.Color('#d6d6cf'), transparent: true, opacity: 0.85 });
  for (let i = 0; i < Math.round(W3 / 0.5); i++) for (let j = 0; j < Math.round(D3 / 0.5); j++) {
    if (inVoid(-W3 / 2 + 0.25 + i * 0.5, -D3 / 2 + 0.25 + j * 0.5)) continue;
    const t = new THREE.Mesh(tileG, tileM); t.receiveShadow = true; t.position.set(-W3 / 2 + 0.25 + i * 0.5, 0.01, -D3 / 2 + 0.25 + j * 0.5); G.add(t);
    const e = new THREE.LineSegments(tileE, tileL); e.position.copy(t.position); G.add(e);
  }
  // 벽 (낮고 흰 벽)
  { const V = voidRect(), xL = -W3 / 2, xR = W3 / 2, zB = -D3 / 2, zF = D3 / 2, H = 1.1, Lo = 0.25;
    const segs = !V ? [[xL, zB, xR, zB, H], [xR, zB, xR, zF, H], [xL, zB, xL, zF, Lo], [xL, zF, xR, zF, Lo]]
      : CFG.shape === 'g' ? [[xL, zB, xR, zB, H], [xR, zB, xR, zF, H], [xL, zB, xL, V.z0, Lo], [xL, V.z0, V.x1, V.z0, Lo], [V.x1, V.z0, V.x1, zF, Lo], [V.x1, zF, xR, zF, Lo]]
      : [[xL, zB, V.x0, zB, H], [V.x0, zB, V.x0, V.z1, H], [V.x0, V.z1, xR, V.z1, H], [xR, V.z1, xR, zF, H], [xL, zB, xL, zF, Lo], [xL, zF, xR, zF, Lo]];
    const wall = (x1, z1, x2, z2, h) => { const L = Math.hypot(x2 - x1, z2 - z1); if (L < 0.05) return; box(z1 === z2 ? L + 0.1 : 0.1, h, z1 === z2 ? 0.1 : L + 0.1, (x1 + x2) / 2, h / 2, (z1 + z2) / 2, W0, '#b9b9b2'); };
    for (const [x1, z1, x2, z2, h] of segs) { if (z1 === zF && z2 === zF) { wall(x1, z1, Math.max(x1, ENT.x - 0.6), z2, h); wall(Math.min(x2, ENT.x + 0.6), z1, x2, z2, h); } else wall(x1, z1, x2, z2, h); } }
  // 바닥 글자
  const ft1 = floorText(`바닥판 · ${W3.toFixed(1)}m × ${D3.toFixed(1)}m · ${T.base.py}평`); ft1.position.set(-W3 / 2 - 0.35, 0.002, 0.2); ft1.rotation.z = Math.PI / 2; G.add(ft1);
  const P0 = pathPts(T.items), cells = Math.round(W3 / 0.5) * Math.round(D3 / 0.5);
  const ft2 = floorText(`공유 통로 격자 · ${cells}칸`); ft2.position.set(-0.4, 0.03, P0.Q.z + 0.55); G.add(ft2);
  { // 입구: 바닥 표시를 끌어서 앞벽을 따라 옮길 수 있음
    const eg = new THREE.Group(); G.add(eg); T.entG = eg;
    const ft3 = floorText('▲ 입구 · 끌어서 이동', C3, 34); ft3.position.set(ENT.x, 0.03, ENT.z + 0.45); G.remove(ft3); eg.add(ft3);
    const em = box(1.3, 0.05, 0.8, ENT.x, 0.035, ENT.z - 0.15, '#e3e9f6', C3); G.remove(em); eg.add(em); T.entMesh = em;
    [-0.75, 0.75].forEach(dx => { const pm = box(0.12, 1.15, 0.12, ENT.x + dx, 0.575, ENT.z + 0.05, W0, EDGE); G.remove(pm); eg.add(pm); }); }
  T.meshes = []; T.allMeshes = [];
  const PL = '#8fa98a', PL2 = '#a9bfa3', WOOD = '#d8c3a5';
  for (const it of T.items) {
    if (it.deco) { // 소품: 장식용 모델 (선택·드래그 대상 아님)
      const g = new THREE.Group(); g.position.set(it.x, 0, it.z); G.add(g); it.mesh = g;
      const part = (geom, c, x, y, z, ec, o) => { const m = new THREE.Mesh(geom, mat(c, o)); m.position.set(x, y, z); g.add(m); if (ec) edgeOf(m, ec); return m; };
      if (it.k === 'case') {
        part(rbox(it.w, 0.8, it.d), W0, 0, 0.4, 0, EDGE);
        part(new THREE.BoxGeometry(it.w - 0.06, 0.34, it.d - 0.06), '#dfeef2', 0, 0.97, 0, '#b8c9ce', 0.35);
        part(new THREE.BoxGeometry(it.w - 0.1, 0.02, it.d - 0.1), '#f4f1ec', 0, 0.81, 0);
        for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 20), mat(i % 3 === 0 ? '#e8b48c' : i % 3 === 1 ? '#f3d7b6' : '#c98b5e')); c.position.set(-0.42 + (i % 3) * 0.42, 0.85, i < 3 ? -0.12 : 0.12); g.add(c); }
        part(new THREE.BoxGeometry(it.w - 0.1, 0.03, 0.02), C3, 0, 0.7, it.d / 2 + 0.01);
      } else if (it.k === 'self') {
        part(rbox(it.w, it.h - 0.05, it.d), W0, 0, (it.h - 0.05) / 2, 0, EDGE);
        part(new THREE.BoxGeometry(it.w + 0.04, 0.05, it.d + 0.04), WOOD, 0, it.h - 0.025, 0, '#bfa888');
        part(new THREE.BoxGeometry(0.03, 0.22, 0.34), '#3a3a38', -it.w / 2 - 0.005, 0.6, -0.25);
        [[-0.1, 0.15, '#ffffff'], [0.1, 0.15, '#f3c9a8'], [0, 0.32, '#ffffff']].forEach(([x, z, c]) => part(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 16), c, x, it.h + 0.08, z, EDGE));
        part(new THREE.BoxGeometry(0.26, 0.04, 0.3), '#efefec', 0, it.h + 0.02, -0.25, EDGE);
      } else if (it.k === 'plant') {
        part(new THREE.CylinderGeometry(0.2, 0.15, 0.42, 24), '#ece6dd', 0, 0.21, 0, '#c9bfb2');
        part(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), '#7d6a55', 0, 0.62, 0);
        [[0, 0.95, 0, 0.27, PL], [0.13, 0.82, 0.08, 0.2, PL2], [-0.12, 0.86, -0.06, 0.21, PL2], [0.02, 1.13, -0.04, 0.17, PL]].forEach(([x, y, z, r, c]) => { const f = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat(c)); f.position.set(x, y, z); f.scale.y = 0.85; g.add(f); });
      }
      shade(g); continue;
    }
    const m = new THREE.Mesh(rbox(it.w, it.h, it.d), mat(W0)); m.position.set(it.x, it.h / 2, it.z); m.userData.it = it; G.add(m); it.mesh = m;
    it.edge = edgeOf(m, it === T.sel || it.k === 'md' ? C3 : EDGE);
    T.allMeshes.push(m); if (!it.fixed) T.meshes.push(m);
    if (it.k === 'pos') { // 앞면 주황 LED 대기 버퍼 16칸(2줄 × 8)
      T.leds = [];
      for (let i = 0; i < 16; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.13, 0.02), mat('#dde5f4')); l.position.set(-0.7 + (i % 8) * 0.2, 0.22 - Math.floor(i / 8) * 0.17, it.d / 2 + 0.012); m.add(l); T.leds.push(l); }
    }
    if (it.k === 'back') { // 남색 LED 메뉴 디스플레이
      const sc = new THREE.Mesh(new THREE.BoxGeometry(it.w - 0.1, 0.02, it.d - 0.08), mat('#e4e8f0')); sc.position.y = it.h / 2 + 0.01; m.add(sc);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.025, 0.1), mat('#1e3766')); p.position.set(-0.66 + c * 0.19, it.h / 2 + 0.025, -0.13 + r * 0.13); m.add(p); }
    }
    if (it.k === 'pick') { const top = new THREE.Mesh(new THREE.BoxGeometry(it.w + 0.02, 0.04, it.d), mat('#ececE8')); top.position.y = it.h / 2 + 0.02; m.add(top); edgeOf(top, EDGE);
      const zm = -it.d / 2 + 0.55, mc = new THREE.Mesh(rbox(0.5, 0.42, 0.75), mat('#d7d9db')); mc.position.set(0.02, it.h / 2 + 0.25, zm); m.add(mc); edgeOf(mc, '#9fa3a6'); // 에스프레소 머신
      for (let gI = -1; gI <= 1; gI++) { const gh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 14), mat('#5b5f63')); gh.position.set(-0.27, it.h / 2 + 0.16, zm + gI * 0.22); m.add(gh); }
      const cup = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.7), mat('#bfc3c6')); cup.position.set(0.02, it.h / 2 + 0.49, zm); m.add(cup);
      const gr = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.34, 18), mat('#4a4d50')); gr.position.set(0.05, it.h / 2 + 0.21, zm + 0.62); m.add(gr); // 그라인더
      const hop = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.05, 0.16, 18), mat('#e9dcc9', 0.8)); hop.position.set(0.05, it.h / 2 + 0.46, zm + 0.62); m.add(hop); }
    if (it.k === 'md') { const top = new THREE.Mesh(new THREE.BoxGeometry(it.w, 0.05, it.d), mat(C3)); top.position.y = it.h / 2 + 0.025; m.add(top); for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.17, 0.13), mat(i % 2 ? '#ffffff' : '#f3c9a8')); p.position.set(-0.5 + i * 0.25, it.h / 2 + 0.14, 0); m.add(p); edgeOf(p, EDGE); } }
    if (TBL(it.k)) { // 상판 + 다리 기둥(본체 상자는 선택용으로 투명)
      m.material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }); m.userData.ghost = true; m.remove(it.edge); it.edge = null;
      const top = new THREE.Mesh(rbox(it.w, 0.05, it.d), mat('#ffffff')); top.position.y = it.h / 2 - 0.025; m.add(top); it.edge = edgeOf(top, it === T.sel ? C3 : EDGE);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, it.h - 0.05, 16), mat('#f1f1ee')); leg.position.y = -0.025; m.add(leg);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.55, 6), mat('#8a8a84')); cord.position.y = 1.72; m.add(cord); // 펜던트 조명
      const shadeM = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.16, 28, 1, true), new THREE.MeshStandardMaterial({ color: new THREE.Color('#f4efe6'), roughness: 0.6, side: THREE.DoubleSide })); shadeM.position.y = 1.38; m.add(shadeM);
      const bulb = glow('#ffd9a8', 0.5); bulb.position.y = 1.3; m.add(bulb);
      const cupT = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.08, 14), mat('#ffffff')); cupT.position.set(0.12, it.h / 2 + 0.04, 0.05); m.add(cupT); edgeOf(cupT, '#c9c9c2');
      const alongX = !chairX(it), per = it.seats / 2;
      for (let s = 0; s < it.seats; s++) {
        const side = s % 2 ? 1 : -1, off = (Math.floor(s / 2) - (per - 1) / 2) * 0.6;
        const ch = new THREE.Mesh(rbox(0.32, 0.44, 0.32), mat(W0)); ch.userData.chair = true;
        ch.position.set(alongX ? off : side * (it.w / 2 + 0.2), 0.21 - it.h / 2, alongX ? side * (it.d / 2 + 0.2) : off); m.add(ch); edgeOf(ch, '#bdbdb6');
      }
    }
    if (it.k === 'bench') { const c = new THREE.Mesh(new THREE.BoxGeometry(it.w, 0.06, it.d), mat('#f3f3f0')); c.position.y = it.h / 2 + 0.03; m.add(c); edgeOf(c, EDGE); }
    const lab = chip(it.label, it.k === 'md' ? 'dark' : 'light'); lab.position.set(0, it.h / 2 + 0.34, 0); m.add(lab); it.lab = lab;
    shade(m);
  }
  // 입구–진열대 간격 표시 (검은 띠)
  const md = T.items.find(i => i.k === 'md');
  if (md) { const gap = Math.max(0, Math.hypot(md.x - ENT.x, md.z - ENT.z) - md.w / 2); const st = chip(`입구–진열대 간격 ${gap.toFixed(1)}m`, 'dark'); st.position.set((md.x + ENT.x) / 2, 0.45, (md.z + ENT.z) / 2 + 0.2); G.add(st); }
  // 바리스타 (빛나는 주황 원뿔)
  const pos = T.items.find(i => i.k === 'pos'); T.cones = [];
  for (let b = 0; b < T.base.bar; b++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.6, 32), new THREE.MeshStandardMaterial({ color: new THREE.Color(C3), emissive: new THREE.Color('#14264d'), emissiveIntensity: 0.55, roughness: 0.5 })); c.castShadow = true;
    c.position.set(pos.x - 0.55 + b * 0.55, 0.3, -D3 / 2 + 0.05); G.add(c); T.cones.push(c);
    const gw = glow(C3, 0.9); gw.position.copy(c.position); gw.position.y = 0.35; G.add(gw);
  }
  T.pickLab = chip('픽업 대기 0명', 'org'); G.add(T.pickLab);
  T.links = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: new THREE.Color(C3), transparent: true, opacity: 0.6 })); G.add(T.links);
  T.routeG = new THREE.Group(); G.add(T.routeG); T.routeSig = '';
  T.path = new THREE.Group(); G.add(T.path); updatePath();
}
function updatePath() {
  const G = T.path; while (G.children.length) G.remove(G.children[0]);
  const P = pathPts(T.items), pk = T.items.find(i => i.k === 'pick');
  P.legs.forEach((leg, li) => {
    for (let i = 1; i < leg.length; i++) {
      const a = leg[i - 1], b = leg[i], L = Math.hypot(b.x - a.x, b.z - a.z), ang = -Math.atan2(b.z - a.z, b.x - a.x); if (L < 0.01) continue;
      const m = new THREE.Mesh(new THREE.BoxGeometry(L + 0.34, 0.006, 0.34), mat(C3, li === 2 ? 0.08 : 0.14)); m.position.set((a.x + b.x) / 2, 0.009 + li * 0.001, (a.z + b.z) / 2); m.rotation.y = ang; G.add(m);
      for (let t = 0.15; t < L; t += 0.32) { const dsh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.01, 0.04), mat(C3)); dsh.position.set(a.x + (b.x - a.x) * t / L, 0.015, a.z + (b.z - a.z) * t / L); dsh.rotation.y = ang; G.add(dsh); }
    }
  });
  T.pickLab.position.set(P.K.x - 1.0, 1.25, pk.z + 0.5);
}
/* 실제 손님 흐름: 최근 10분(시뮬레이션 시간) 동안 각 경로를 지난 손님 수만큼 굵게 */
const ROUTE_NAMES = ['입구→주문', '주문→픽업', '픽업→좌석', '픽업→포장 퇴장', '좌석→퇴장', '대기 보고 이탈'];
const ROUTE_COLORS = ['#2563eb', '#f97316', '#16a34a', '#9333ea', '#0891b2', '#9ca3af'];
function updateRoutes() {
  if (!T.routeG || !T.flowLog || !T.items.length) return;
  const P = pathPts(T.items), seats = T.seats || [], S0 = seats.length ? { x: seats.reduce((s, p) => s + p.x, 0) / seats.length, z: seats.reduce((s, p) => s + p.z, 0) / seats.length } : P.A;
  const out = { x: ENT.x + 0.2, z: ENT.z + 0.9 }, balk = { x: ENT.x - 1.0, z: ENT.z + 0.9 };
  const ends = [[P.E, P.Q], [P.Q, P.K], [P.K, S0], [P.K, out], [S0, out], [P.E, balk]];
  T.flowLog = T.flowLog.map(l => l.filter(t => T.t - t < 600));
  const cnt = T.flowLog.map(l => l.length), sig = cnt.join(',') + '|' + ends.map(e => e[0].x.toFixed(1) + e[1].z.toFixed(1)).join('');
  if (sig === T.routeSig) return; T.routeSig = sig;
  const G = T.routeG; while (G.children.length) { const c = G.children.pop(); if (c.geometry) c.geometry.dispose(); }
  T.routes = ends.map(([p, q], i) => {
    const s = new THREE.Vector3(p.x, 0.06, p.z), e = new THREE.Vector3(q.x, 0.06, q.z), m = s.clone().lerp(e, 0.5); m.y += 0.35 + s.distanceTo(e) * 0.12 + i * 0.04;
    const curve = new THREE.QuadraticBezierCurve3(s, m, e), n = cnt[i], gray = i === 5;
    if (n > 0) {
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, Math.min(0.09, 0.012 + 0.014 * Math.sqrt(n)), 10, false), new THREE.MeshStandardMaterial({ color: new THREE.Color(ROUTE_COLORS[i]), emissive: new THREE.Color(ROUTE_COLORS[i]).multiplyScalar(gray ? 0 : 0.35), emissiveIntensity: 0.35, transparent: true, opacity: 0.7, roughness: 0.6 }));
      G.add(tube);
    } else G.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(30)), new THREE.LineDashedMaterial({ color: new THREE.Color('#c9c9c2'), dashSize: 0.08, gapSize: 0.06 }))).children;
    const lb = chip(`${ROUTE_NAMES[i]} ${n}명`, n ? ['#ffffff', ROUTE_COLORS[i], ROUTE_COLORS[i]] : 'light'); lb.scale.multiplyScalar(0.8); const mp = curve.getPoint(0.5); lb.position.set(mp.x, mp.y + 0.16, mp.z); G.add(lb);
    return { curve, n };
  });
  G.children.forEach(c => { if (c.isLine && c.computeLineDistances) c.computeLineDistances(); });
  // 흐르는 점: 경로마다 손님 수에 비례
  const phases = []; T.routes.forEach((r, i) => { if (i === 5) return; for (let k = 0; k < Math.min(10, r.n); k++) phases.push({ r: i, t: k / Math.max(1, Math.min(10, r.n)), v: 0.12 }); });
  T.flowPhase = phases;
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(Math.max(1, phases.length) * 3), 3));
  const col = new Float32Array(Math.max(1, phases.length) * 3), cc = new THREE.Color(); phases.forEach((ph, k) => { cc.set(ROUTE_COLORS[ph.r]); col[k * 3] = cc.r; col[k * 3 + 1] = cc.g; col[k * 3 + 2] = cc.b; }); fg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  T.flow = new THREE.Points(fg, new THREE.PointsMaterial({ vertexColors: true, size: 0.16, transparent: true, opacity: 0.95, map: T.glowTex || null, depthWrite: false })); G.add(T.flow);
  $('flowNote').innerHTML = '<b>최근 10분 손님 흐름</b>' + ROUTE_NAMES.map((nm, i) => `<span class="rt"><i style="background:${ROUTE_COLORS[i]}"></i>${nm} <b>${cnt[i]}</b></span>`).join('') + '<small>선이 굵을수록 많이 지나간 길</small>';
}
function seatSpots() {
  const out = [], p = new THREE.Vector3();
  for (const it of T.items) {
    if (TBL(it.k)) { it.mesh.updateMatrixWorld(); it.mesh.children.filter(c => c.userData.chair).forEach(c => { c.getWorldPosition(p); out.push({ x: p.x, z: p.z, it }); }); }
    if (it.k === 'bench') for (let s = 0; s < it.seats; s++) out.push(it.w < it.d ? { x: it.x + 0.4, z: it.z - it.d / 2 + 0.28 + s * 0.55, it } : { x: it.x - it.w / 2 + 0.28 + s * 0.55, z: it.z - 0.4, it });
    if (it.k === 'comm') for (let s = 0; s < it.seats; s++) out.push(it.w > it.d ? { x: it.x - it.w / 2 + 0.3 + s * 0.6, z: it.z - 0.4, it } : { x: it.x + 0.4, z: it.z - it.d / 2 + 0.3 + s * 0.6, it });
  }
  return out;
}
function short(it) { return it.k === 'md' ? '진열대' : it.label.replace('창가 대기 ', '').replace('인 테이블 ', '인 '); }
function fixChips() {
  const mov = T.items.filter(i => !i.fixed), sel = T.sel && mov.indexOf(T.sel) >= 6 ? [T.sel] : [];
  const shown = mov.slice(0, 6).concat(sel);
  $('fixChips').innerHTML = shown.map(i => `<button data-id="${i.id}" aria-pressed="${i === T.sel}">${esc(short(i))}</button>`).join('') || '<button disabled>가구 없음</button>';
}
$('fixChips').addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (b) selectFix(T.items.find(i => i.id === b.dataset.id)); });
function selectFix(it) {
  T.sel = it; for (const i of T.items) if (i.edge) i.edge.material.color.set(i === it || i.k === 'md' ? C3 : '#9f9f98');
  fixChips();
}
function layoutChanged() { drawScene(); T.seats = seatSpots(); fixChips(); updateHud(); }
$('tRot').onclick = () => { const it = T.sel; if (!it) return; if (it.k === 'two') it.cx = !it.cx; else [it.w, it.d] = [it.d, it.w]; layoutChanged(); };
function addTable(n) {
  if (!T.items.length) return;
  const k = { 2: 'two', 4: 'four', 6: 'six' }[n], w = { 2: 0.7, 4: 1.2, 6: 1.8 }[n], dd = n === 2 ? 0.7 : 0.8, cnt = T.items.filter(i => i.k === k).length, p = findSpot(T.items, w, dd, n === 2);
  const it = { id: 'f' + (FIXN++), k, cx: n === 2, label: `${n}인 테이블 ` + String.fromCharCode(65 + cnt), x: p.x, z: p.z, w, d: dd, h: 0.72, seats: n };
  T.items.push(it); T.sel = it; layoutChanged(); resetSim();
}
$('tAdd2').onclick = () => addTable(2); $('tAdd4').onclick = () => addTable(4); $('tAdd6').onclick = () => addTable(6);
$('tClr').onclick = () => { if (!T.sel) return; T.items = T.items.filter(i => i !== T.sel); T.sel = T.items.find(i => !i.fixed) || null; layoutChanged(); resetSim(); };
$('tRst').onclick = () => build3d();
/* 매장 설정 패널 */
function rebuildKeep() { // 건물 모양·입구를 바꿔도, 직접 추가·삭제한 테이블 수는 유지
  const want = {}; ['two', 'four', 'six'].forEach(k => want[k] = T.items.filter(i => i.k === k).length);
  build3d(); if (!T.items.length) return;
  for (const [k, n] of [['two', 2], ['four', 4], ['six', 6]]) {
    let have = T.items.filter(i => i.k === k).length;
    while (have < want[k]) { addTable(n); have++; }
    while (have > want[k]) { const it = T.items.filter(i => i.k === k).pop(); T.items = T.items.filter(i => i !== it); have--; }
  }
  T.sel = T.items.find(i => !i.fixed) || null; layoutChanged(); resetSim();
}
$('shapeSeg').addEventListener('click', e => { const b = e.target.closest('button[data-s]'); if (!b || b.dataset.s === CFG.shape) return; CFG.shape = b.dataset.s; for (const x of $('shapeSeg').children) x.setAttribute('aria-pressed', x === b); rebuildKeep(); });
function bindPointer(cv) {
  let drag = null, entDrag = false; const v = new THREE.Vector2(), hit = new THREE.Vector3();
  const ndc = e => { const r = cv.getBoundingClientRect(); v.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); R.ray.setFromCamera(v, R.cam); };
  cv.parentElement.addEventListener('pointerdown', e => {
    if (e.target !== cv) return; ndc(e);
    if (T.entMesh && R.ray.intersectObject(T.entMesh, false)[0]) { entDrag = true; R.ctr.enabled = false; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; $('tip').style.display = 'none'; return; }
    const h = R.ray.intersectObjects(T.meshes, false)[0]; if (!h) return;
    drag = h.object.userData.it; selectFix(drag); R.ctr.enabled = false; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; $('tip').style.display = 'none';
  }, true);
  cv.addEventListener('pointermove', e => {
    ndc(e);
    if (entDrag) { if (!R.ray.ray.intersectPlane(R.plane, hit)) return; const { lo, hi } = entRange(); const x = Math.max(lo, Math.min(hi, Math.round(hit.x * 2) / 2)); T.entG.position.x = x - ENT.x; return; }
    if (!drag) {
      if (T.entMesh && e.pointerType !== 'touch' && R.ray.intersectObject(T.entMesh, false)[0]) { const r = cv.getBoundingClientRect(), tip = $('tip'); tip.style.display = 'block'; tip.style.left = Math.max(4, Math.min(r.width - 290, e.clientX - r.left + 14)) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px'; tip.innerHTML = '<b>입구</b><br>좌우로 끌어서 옮겨요'; cv.style.cursor = 'ew-resize'; return; }
      const h = R.ray.intersectObjects(T.allMeshes || [], false)[0], tip = $('tip');
      if (h && e.pointerType !== 'touch') { const r = cv.getBoundingClientRect(); tip.style.display = 'block'; tip.style.left = Math.max(4, Math.min(r.width - 290, e.clientX - r.left + 14)) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px'; tip.innerHTML = telemetry(h.object.userData.it); cv.style.cursor = h.object.userData.it.fixed ? 'help' : 'grab'; }
      else { tip.style.display = 'none'; cv.style.cursor = 'grab'; }
      return;
    }
    if (!R.ray.ray.intersectPlane(R.plane, hit)) return;
    drag.x = Math.max(-W3 / 2 + drag.w / 2, Math.min(W3 / 2 - drag.w / 2 - 0.7, snapX(hit.x)));
    drag.z = Math.max(-D3 / 2 + drag.d / 2 + 0.9, Math.min(D3 / 2 - drag.d / 2, snapZ(hit.z)));
    if (inVoid(drag.x, drag.z, drag.w / 2 + 0.2, drag.d / 2 + 0.2)) { drag.x = drag.mesh.position.x; drag.z = drag.mesh.position.z; return; }
    drag.mesh.position.x = drag.x; drag.mesh.position.z = drag.z; updatePath(); updateHud(true);
  });
  const up = () => {
    if (entDrag) { entDrag = false; R.ctr.enabled = true; cv.style.cursor = 'grab'; const { lo, hi } = entRange(), x = ENT.x + T.entG.position.x; CFG.entP = Math.max(0, Math.min(1, (x - lo) / (hi - lo))); if (Math.abs(T.entG.position.x) > 0.01) rebuildKeep(); return; }
    if (!drag) return; drag = null; R.ctr.enabled = true; cv.style.cursor = 'grab'; T.seats = seatSpots(); updateHud(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { $('tip').style.display = 'none'; });
}
function telemetry(it) {
  const m = T.metric, env = S.env; if (!m) return esc(it.label);
  const L = T.live || {};
  if (it.k === 'pos') return `<b>${esc(it.label)}</b><br>LED 대기 버퍼 ${Math.min(16, L.posq || 0)}/16칸<br>계산대 ${m.d.pos}대 · 가동률 ${Math.round(m.u1 * 100)}%<br>주문 처리 ${Math.round(env.s1 * m.g.spatial * 60)}s/명`;
  if (it.k === 'pick') return `<b>${esc(it.label)}</b><br>폭 ${it.d.toFixed(1)}m · 수용 ${Math.floor(Math.max(it.d, it.w) / 0.55)}명 · 대기 ${L.pick || 0}명<br>바리스타 ${m.d.bar}명 · 가동률 ${Math.round(m.u2 * 100)}%<br>병목: ${m.u2 > 0.9 ? '제조 포화' : m.crowd > 0.3 ? '픽업 혼잡' : '여유'}`;
  if (it.k === 'back') return `<b>${esc(it.label)}</b><br>로스터리·창고 (고정)`;
  if (it.k === 'md') return `<b>${esc(it.label)}</b><br>굿즈·원두 매출 월 +25만<br>입구 동선과 거리 ${rectDist(pathPts(T.items).E, it).toFixed(2)}m`;
  if (it.seats) {
    const used = (T.seats || []).filter(s => s.it === it && s.used).length, P = pathPts(T.items);
    let md = 9; P.segs.forEach(([a, b]) => { for (let t = 0; t <= 1; t += 0.05) md = Math.min(md, rectDist({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, it)); });
    return `<b>${esc(it.label)}</b><br>착석 ${used}/${it.seats}<br>동선과 최소 거리 ${md.toFixed(2)}m${md < 0.3 ? ' — 동선 막음' : ''}`;
  }
  return `<b>${esc(it.label)}</b>`;
}
function updateHud(quick) {
  if (!S.env || !T.base || !T.items.length) return;
  const m = peakMetrics(T.base, T.items), b = T.beforeM, aft = T.which === 'after'; T.metric = m;
  const jam = m.g.clear < 0.3 || m.crowd > 0.6 || m.W > 6;
  $('flow').textContent = jam ? '동선 막힘' : '동선 원활'; $('flow').className = 'badge' + (jam ? ' jam' : '');
  $('m1').innerHTML = secs(m.W) + '<i>초</i>'; $('m1d').textContent = aft && b ? (m.W <= b.W ? '▼' : '▲') + Math.abs(secs(b.W) - secs(m.W)) + '초' : '';
  $('m2').innerHTML = fmt(m.servedH / 6) + '<i>명</i>'; $('m2d').textContent = aft && b ? (m.servedH >= b.servedH ? '+' : '−') + fmt(Math.abs(m.servedH - b.servedH) / 6) + '명' : '';
  $('m2s').textContent = `10분 유입 ${fmt(m.lam * 10)}명 · 이탈 ${fmt(m.lost / 6)}명`;
  $('m3').innerHTML = m.g.walk.toFixed(1) + '<i>m</i>'; $('m3d').textContent = aft && b ? (m.g.walk <= b.g.walk ? '−' : '+') + Math.abs(m.g.walk - b.g.walk).toFixed(1) + 'm' : '';
  $('m3s').textContent = `최소 통로 ${m.g.clear.toFixed(2)}m · 동선 막힘 ${m.g.blocked}칸`;
  const tot = m.g.seg.reduce((a, c) => a + c, 0);
  $('g3').innerHTML = m.g.seg.map((s, i) => `<i style="width:${s / tot * 100}%;opacity:${[1, 0.78, 0.5][i]}"></i>`).join('');
  $('m3a').textContent = `주문 ${m.g.seg[0].toFixed(1)}m · 픽업 ${m.g.seg[1].toFixed(1)}m · 퇴장 ${m.g.seg[2].toFixed(1)}m`;
  $('keysR').textContent = `[${aft ? '제안 안' : '기존 안'}] 대기 ${secs(m.W)}초 · 10분 처리 ${fmt(m.servedH / 6)}명 · 동선 ${m.g.walk.toFixed(1)}m`;
  if (!quick) {
    const dW = b ? secs(b.W) - secs(m.W) : 0;
  }
}
/* 실시간 이산사건 시뮬레이션 */
function resetSim() {
  if (!R) return; while (R.agentsG.children.length) R.agentsG.remove(R.agentsG.children[0]);
  Object.assign(T, { flowLog: [[], [], [], [], [], []], routeSig: '', agents: [], t: 0, nextArr: 0, posBusy: [], barBusy: [], orders: [], doneLog: [], qLog: [], cumLog: [], inflow: 0, done: 0, waits: [], live: null, lastSample: 0 });
  T.seats = seatSpots(); T.nav = null;
  T.mats = T.mats || { walk: new THREE.MeshLambertMaterial({ color: new THREE.Color(C3), emissive: new THREE.Color('#0e1c3d') }), wait: new THREE.MeshLambertMaterial({ color: new THREE.Color('#6b8fd6'), emissive: new THREE.Color('#14264d') }), jam: mat('#c43a1f'), out: mat('#4a4a46'), off: mat('#dde5f4') };
  ['g1', 'g2'].forEach(id => $(id).innerHTML = '');
}
const expo = m => -Math.log(1 - Math.random()) * m;
/* 길찾기: 0.2m 격자 위 A* (가구·벽을 피해 돌아감) */
function buildNav() { // 0.25m 칸: 구조물(가구·의자·벽)이 조금이라도 걸치면 막힌 칸
  const cs = 0.25, rad = 0.18, cols = Math.ceil(W3 / cs), rows = Math.ceil(D3 / cs) + 6, x0 = -W3 / 2, z0 = -D3 / 2, blk = new Uint8Array(cols * rows);
  const obs = T.items.map(o => TBL(o.k) ? (chairX(o) ? { x: o.x, z: o.z, w: o.w + 0.75, d: o.d + 0.05 } : { x: o.x, z: o.z, w: o.w + 0.05, d: o.d + 0.75 }) : o);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = x0 + (c + 0.5) * cs, z = z0 + (r + 0.5) * cs;
    let b = x < -W3 / 2 + rad || x > W3 / 2 - rad || z < -D3 / 2 + rad || (z > D3 / 2 - rad && Math.abs(x - ENT.x) > 0.7);
    if (!b) for (const o of obs) if (Math.abs(x - o.x) < o.w / 2 + cs / 2 + rad && Math.abs(z - o.z) < o.d / 2 + cs / 2 + rad) { b = true; break; }
    blk[r * cols + c] = b ? 1 : 0;
  }
  T.nav = { cs, cols, rows, x0, z0, blk, ver: (T.nav ? T.nav.ver : 0) + 1 };
}
function navCell(x, z) { const N = T.nav; return [Math.max(0, Math.min(N.cols - 1, Math.floor((x - N.x0) / N.cs))), Math.max(0, Math.min(N.rows - 1, Math.floor((z - N.z0) / N.cs)))]; }
function nearestFree(x, z) { // 막힌 칸이면 가장 가까운 빈 칸 중심으로
  const N = T.nav, [c0, r0] = navCell(x, z); if (!N.blk[r0 * N.cols + c0]) return { x, z };
  for (let rad = 1; rad < 30; rad++) { let best = null, bd = 1e9;
    for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) { if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue; const c = c0 + dc, r = r0 + dr; if (c < 0 || r < 0 || c >= N.cols || r >= N.rows || N.blk[r * N.cols + c]) continue; const p = { x: N.x0 + (c + 0.5) * N.cs, z: N.z0 + (r + 0.5) * N.cs }, dd = Math.hypot(p.x - x, p.z - z); if (dd < bd) { bd = dd; best = p; } }
    if (best) return best; }
  return { x, z };
}
function navPath(sx, sz, gx, gz) {
  const N = T.nav; if (!N) return null;
  const g0 = nearestFree(gx, gz); gx = g0.x; gz = g0.z;
  const [sc, sr] = navCell(sx, sz), [gc, gr] = navCell(gx, gz), S0 = sr * N.cols + sc, G0 = gr * N.cols + gc;
  const free = k => !N.blk[k] || k === S0;
  const ctr = k => ({ x: N.x0 + (k % N.cols + 0.5) * N.cs, z: N.z0 + (Math.floor(k / N.cols) + 0.5) * N.cs });
  const los = (p, q) => { const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / (N.cs * 0.25)); for (let i = 1; i <= n; i++) { const [c, r] = navCell(p.x + (q.x - p.x) * i / n, p.z + (q.z - p.z) * i / n), k = r * N.cols + c; if (!free(k)) return false; } return true; };
  if (S0 === G0) return [{ x: gx, z: gz }];
  const n = N.cols * N.rows, g = new Float32Array(n).fill(1e9), f = new Float32Array(n).fill(1e9), from = new Int32Array(n).fill(-1), closed = new Uint8Array(n), open = [S0];
  const h = k => { const dc = Math.abs(k % N.cols - gc), dr = Math.abs(Math.floor(k / N.cols) - gr); return Math.max(dc, dr) + 0.414 * Math.min(dc, dr); };
  g[S0] = 0; f[S0] = h(S0); let it = 0;
  while (open.length && it++ < 20000) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (f[open[i]] < f[open[bi]]) bi = i;
    const k = open[bi]; open[bi] = open[open.length - 1]; open.pop(); if (k === G0) break; if (closed[k]) continue; closed[k] = 1;
    const c = k % N.cols, r = Math.floor(k / N.cols);
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue; const nc = c + dc, nr = r + dr; if (nc < 0 || nr < 0 || nc >= N.cols || nr >= N.rows) continue;
      const nk = nr * N.cols + nc; if (!free(nk) || closed[nk] || (dr && dc && (!free(r * N.cols + nc) || !free(nr * N.cols + c)))) continue;
      const ng = g[k] + (dr && dc ? 1.414 : 1); if (ng < g[nk]) { g[nk] = ng; f[nk] = ng + h(nk); from[nk] = k; open.push(nk); }
    }
  }
  if (from[G0] < 0) return null; // 빈 칸으로 갈 길이 없으면 제자리에서 기다림
  const raw = []; for (let k = G0; k !== S0 && k >= 0; k = from[k]) raw.push(ctr(k)); raw.reverse(); raw[raw.length - 1] = { x: gx, z: gz };
  const out = []; let anchor = { x: sx, z: sz };
  for (let i = 0; i < raw.length; i++) { if (i + 1 < raw.length && los(anchor, raw[i + 1])) continue; out.push(raw[i]); anchor = raw[i]; }
  return out;
}
function steer(a, g) {
  if (!a.goal || Math.hypot(a.goal.x - g.x, a.goal.z - g.z) > 0.12 || a.navVer !== T.nav.ver || (!a.wp && T.t > a.retry)) {
    a.goal = g; a.navVer = T.nav.ver; a.wp = navPath(a.x, a.z, g.x, g.z); if (!a.wp) a.retry = T.t + 20;
  }
}
/* 사람 모양 손님 */
function person(mt) { // 체스 폰(쫄병) 모형
  if (!T.pawnG) {
    const pr = [[0, 0], [0.21, 0], [0.21, 0.045], [0.17, 0.07], [0.18, 0.11], [0.12, 0.16], [0.085, 0.24], [0.07, 0.44], [0.13, 0.48], [0.13, 0.52], [0.07, 0.55], [0, 0.55]].map(p => new THREE.Vector2(p[0], p[1]));
    T.pawnG = { body: new THREE.LatheGeometry(pr, 32), head: new THREE.SphereGeometry(0.125, 24, 18) };
  }
  const g = new THREE.Group(), b = new THREE.Mesh(T.pawnG.body, mt), h = new THREE.Mesh(T.pawnG.head, mt);
  h.position.y = 0.66; b.castShadow = h.castShadow = true; g.add(b, h); g.scale.setScalar(1.45); g.userData.paint = [b, h];
  return g;
}
function paint(a, mt) { if (a.mt === mt) return; a.mt = mt; a.mesh.userData.paint.forEach(c => { c.material = mt; }); }
function stepSim(dt) {
  if (!T.metric) return;
  const env = S.env, m = T.metric, d = m.d, sp = m.g.spatial, P = SCN[T.peak];
  if (!T.nav || T.navSig !== T.items.map(i => i.x.toFixed(2) + i.z.toFixed(2) + i.w + i.d).join()) { T.navSig = T.items.map(i => i.x.toFixed(2) + i.z.toFixed(2) + i.w + i.d).join(); buildNav(); }
  T.t += dt * 30;
  const pk = T.items.find(i => i.k === 'pick'), PP = pathPts(T.items), OUT = { x: ENT.x, z: ENT.z + 0.8 }, BALK = { x: ENT.x - 0.6, z: ENT.z + 0.9 };
  if (T.t >= T.nextArr) {
    T.nextArr = T.t + expo(60 / m.lam); T.inflow++;
    const qn = T.agents.filter(a => a.st === 'queue' || a.st === 'toQueue').length;
    const expW = qn / d.pos * env.s1 * sp + T.orders.length / d.bar * env.s2 * d.machine * sp * P.svc;
    const a = { mesh: person(T.mats.walk), mt: T.mats.walk, x: ENT.x, z: ENT.z + 0.6, st: 'toQueue', t0: T.t, wp: [] };
    a.mesh.position.set(a.x, 0, a.z); R.agentsG.add(a.mesh); T.agents.push(a);
    T.flowLog[expW > env.patience ? 5 : 0].push(T.t);
    if (expW > env.patience) { a.st = 'balk'; paint(a, T.mats.out); a.balkT = T.t + 20; }
  }
  const queue = T.agents.filter(a => a.st === 'toQueue' || a.st === 'queue');
  const qdir = PP.A.x >= PP.Q.x ? 1 : -1, qmax = Math.max(1, Math.floor(Math.abs(PP.A.x - PP.Q.x) / 0.45));
  queue.forEach((a, i) => { a.slot = i <= qmax ? { x: PP.Q.x + qdir * i * 0.45, z: PP.Q.z } : { x: PP.A.x, z: Math.min(PP.Q.z + (i - qmax) * 0.45, D3 / 2 - 0.3) }; });
  T.posBusy = T.posBusy.filter(b => { if (T.t >= b.end) { b.a.st = 'toPick'; T.orders.push(b.a); T.flowLog[1].push(T.t); return false; } return true; });
  while (T.posBusy.length < d.pos) { const h = queue.find(a => a.st === 'queue' && !a.serving); if (!h) break; h.serving = true; T.posBusy.push({ a: h, end: T.t + expo(env.s1 * sp * 60) }); }
  const pickers = T.agents.filter(a => a.st === 'toPick' || a.st === 'pickWait'), plen = Math.max(pk.d, pk.w), cap = Math.max(1, Math.floor(plen / 0.55));
  T.barBusy = T.barBusy.filter(b => {
    if (T.t < b.end) return true;
    const a = b.a; T.doneLog.push(T.t); T.done++; T.waits.push(T.t - a.t0); if (T.waits.length > 60) T.waits.shift();
    const free = Math.random() < env.dine ? T.seats.find(s => !s.used) : null;
    T.flowLog[free ? 2 : 3].push(T.t);
    if (free) { free.used = a; a.seat = free; a.st = 'toSeat'; a.leaveAt = T.t + expo(env.dwell * 60); } else a.st = 'exit';
    paint(a, T.mats.walk); return false;
  });
  pickers.forEach((a, i) => {
    const jam = i >= cap;
    a.slot = { x: jam ? PP.K.x - 0.5 - Math.floor((i - cap) / 3) * 0.45 : PP.K.x, z: jam ? pk.z - plen / 2 + 0.3 + ((i - cap) % 3) * 0.45 : pk.z - plen / 2 + 0.28 + i * 0.55 };
    paint(a, jam ? T.mats.jam : T.mats.wait);
  });
  while (T.barBusy.length < d.bar && T.orders.length) { const a = T.orders.shift(); T.barBusy.push({ a, end: T.t + expo(env.s2 * d.machine * sp * P.svc * 60 * (1 + 0.12 * Math.max(0, pickers.length - cap))) }); }
  const spd = 1.4 * dt;
  for (const a of T.agents) {
    if (a.st === 'seated' && T.t >= a.leaveAt) { T.flowLog[4].push(T.t); a.seat.used = null; a.st = 'exit'; a.x = a.sx; a.z = a.sz; a.goal = null; }
    if (a.st === 'balk' && T.t > a.balkT) a.st = 'leave';
    const goal = a.st === 'toQueue' || a.st === 'queue' || a.st === 'toPick' || a.st === 'pickWait' ? a.slot : a.st === 'toSeat' || a.st === 'seated' ? a.seat : a.st === 'balk' ? BALK : OUT;
    if (!goal) continue;
    if (a.st === 'seated') { a.mesh.position.set(a.seat.x, -0.3, a.seat.z); continue; }
    steer(a, goal);
    if (!a.wp) { a.mesh.position.set(a.x, 0, a.z); continue; } // 막혀서 대기
    const tg = a.wp[0];
    if (!tg) {
      if (a.st === 'toQueue') a.st = 'queue'; else if (a.st === 'toPick') a.st = 'pickWait'; else if (a.st === 'toSeat') { a.st = 'seated'; a.sx = a.x; a.sz = a.z; }
      else if (a.st === 'exit' || a.st === 'leave') a.gone = true;
    } else {
      const dx = tg.x - a.x, dz = tg.z - a.z, L = Math.hypot(dx, dz);
      if (L <= spd) { a.x = tg.x; a.z = tg.z; a.wp.shift(); }
      else { a.x += dx / L * spd; a.z += dz / L * spd; const yaw = Math.atan2(dx, dz); a.mesh.rotation.y += (((yaw - a.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 10); }
    }
    a.mesh.position.set(a.x, 0, a.z);
  }
  T.agents = T.agents.filter(a => { if (a.gone) { R.agentsG.remove(a.mesh); return false; } return true; });
  if (T.links && T.cones) {
    const pts = [], pc = T.items.find(i => i.k === 'pos');
    const arc = (x0, y0, z0, x1, z1) => { const s = new THREE.Vector3(x0, y0, z0), e = new THREE.Vector3(x1, 1.1, z1), m = s.clone().lerp(e, 0.5); m.y += 0.5 + s.distanceTo(e) * 0.15; const q = new THREE.QuadraticBezierCurve3(s, m, e).getPoints(14); for (let i = 1; i < q.length; i++) pts.push(q[i - 1].x, q[i - 1].y, q[i - 1].z, q[i].x, q[i].y, q[i].z); };
    T.barBusy.forEach((b, k) => { const c = T.cones[k % T.cones.length].position; arc(c.x, 0.55, c.z, b.a.x, b.a.z); });
    T.posBusy.forEach(b => arc(pc.x, 1.0, pc.z, b.a.x, b.a.z));
    T.links.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); T.links.geometry.computeBoundingSphere();
  }
  T.doneLog = T.doneLog.filter(t => T.t - t < 600);
  const posq = queue.length, pick = pickers.length, q = posq + pick;
  if (T.t - T.lastSample >= 10) { T.lastSample = T.t; T.qLog.push(q); T.cumLog.push(T.done); if (T.qLog.length > 60) { T.qLog.shift(); T.cumLog.shift(); } drawSpark(); }
  if (!T.live || T.live.q !== q || T.live.done !== T.doneLog.length || T.live.pick !== pick) {
    const pickChanged = !T.live || T.live.pick !== pick;
    T.live = { q, posq, pick, done: T.doneLog.length };
    $('sbR').textContent = `직원 ${d.bar}명 · 완료 ${T.done}명 · 대기 ${q}명`;
    if (T.leds) T.leds.forEach((l, i) => { l.material = i < posq ? T.mats.wait : T.mats.off; });
    if (pickChanged) { const nl = chip(`픽업 대기 ${pick}명`, pick > cap ? 'dark' : 'org'); T.pickLab.material.map.dispose(); T.pickLab.material.map = nl.material.map; T.pickLab.scale.copy(nl.scale); T.pickLab.material.needsUpdate = true; }
    const sorted = T.waits.slice().sort((x, y) => x - y), p90 = sorted.length ? sorted[Math.floor(sorted.length * 0.9)] : 0;
    $('m1s').textContent = `상위 10% 대기 ${Math.round(p90)}초 · 실시간 시뮬레이션`;
    $('m1b').textContent = `현재 대기 ${q}명`; $('m2b').textContent = `최근 10분 처리 ${T.doneLog.length}명`;
    $('m2a').textContent = `처리율 ${T.inflow ? Math.round(T.done / T.inflow * 100) : 0}% (${T.done}/${T.inflow}명)`;
  }
}
function drawSpark() {
  const sv = (id, arr, area) => {
    const el = $(id), w = el.clientWidth || 300, h = 58, mx = Math.max(1, ...arr), n = Math.max(2, arr.length);
    const X = i => (i / (n - 1) * (w - 4) + 2).toFixed(1), pts = arr.map((v, i) => `${X(i)},${(h - 4 - v / mx * (h - 12)).toFixed(1)}`).join(' ');
    el.setAttribute('viewBox', `0 0 ${w} ${h}`);
    el.innerHTML = `<line x1="0" y1="${h - 3}" x2="${w}" y2="${h - 3}" stroke="${C.line}"/>` + (area ? `<polygon fill="${C.org}" fill-opacity=".14" points="2,${h - 3} ${pts} ${X(arr.length - 1)},${h - 3}"/>` : '') + `<polyline fill="none" stroke="${C.org}" stroke-width="1.8" points="${pts}"/>`;
  };
  sv('g1', T.qLog, false); sv('g2', T.cumLog.map(v => v - (T.cumLog[0] || 0)), true);
  $('m1a').textContent = `최대 대기열 ${Math.max(0, ...T.qLog)}명`;
}
$('bB').onclick = () => { T.which = 'before'; build3d(); };
$('bP').onclick = () => { T.which = 'after'; build3d(); };
$('scnSel').onchange = () => { T.peak = +$('scnSel').value; T.beforeM && (T.beforeM = peakMetrics(S.designs[0], layout(S.designs[0]))); resetSim(); updateHud(); };
$('bRevolve').onclick = () => { T.revolve = !T.revolve; $('bRevolve').classList.toggle('on', T.revolve); showTab('t3d'); };
$('bIso').onclick = () => { showTab('t3d'); if (!R) return; R.fitSC = null; R.cam.zoom = 1; R.cam.updateProjectionMatrix(); resize3d(); };
document.addEventListener('keydown', e => {
  if ($('t3d').hidden || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.metaKey || e.ctrlKey) return;
  if (e.key >= '1' && e.key <= '6') { $('scnSel').value = +e.key - 1; $('scnSel').onchange(); }
  else if (e.key === 'p' || e.key === 'P') $('bP').click(); else if (e.key === 'b' || e.key === 'B') $('bB').click();
  else if (e.key === 'r' || e.key === 'R') $('tRot').click();
});

/* 화면 채우기: 3D 매장만 화면 가득 */
function setFull(on) {
  const fp = $('c3d').closest('.fp'); fp.classList.toggle('full', on); document.body.classList.toggle('noscroll', on);
  $('bFull').textContent = on ? '✕ 원래 크기' : '⛶ 화면 채우기'; $('bFull').setAttribute('aria-pressed', on);
  requestAnimationFrame(() => { if (R) R.fitSC = null; resize3d(); });
}
$('bFull').onclick = () => {
  const fp = $('c3d').closest('.fp'), on = !fp.classList.contains('full');
  if (on && fp.requestFullscreen && document.fullscreenEnabled) fp.requestFullscreen().catch(() => {});
  if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  setFull(on);
};
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && $('c3d').closest('.fp').classList.contains('full')) setFull(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('c3d').closest('.fp').classList.contains('full')) setFull(false); });
$('bExport').onclick = () => {
  if (!R || !THREE.GLTFExporter) { toast('3D 내보내기 모듈을 불러오지 못했어요'); return; }
  new THREE.GLTFExporter().parse(R.group, async buf => {
    const name = `만개의가게_${T.which === 'after' ? '제안안' : '기존안'}_${T.base.py}평.glb`, blob = new Blob([buf], { type: 'model/gltf-binary' });
    try {
      if (DL) { await DL.save({ filename: name, data: blob }); toast('3D 파일을 저장했어요 · ' + name); return; }
      const u = URL.createObjectURL(blob), lk = document.createElement('a'); lk.href = u; lk.download = name; document.body.appendChild(lk); lk.click(); lk.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
      toast('3D 파일(.glb)을 내려받았어요 · ' + name);
    } catch (e) { toast('3D 파일 저장이 취소됐어요'); }
  }, { binary: true });
};

/* ---------- Pre/Post ---------- */
function specList(d) {
  return `<ul><li>매장 ${d.py}평 · 좌석 ${d.seats}석 — ${[d.two ? '2인 ' + d.two : '', d.four ? '4인 ' + d.four : '', d.comm ? '공용 바 ' + d.comm + '석' : '', d.bench ? '창가 벤치 ' + d.bench + '석' : ''].filter(Boolean).join(', ') || '없음'}</li><li>픽업 바 ${d.pickW.toFixed(1)}m · 홀 여유 ${d.free.toFixed(1)}㎡</li><li>바리스타 피크 ${d.bar}명${d.pos === 2 ? ' · 키오스크' : ''}${d.machine < 1 ? ' · 3그룹 머신' : ''}</li><li>${d.md ? '굿즈 진열대 있음' : '굿즈 진열대 없음'}</li></ul>`;
}
/* 바뀐 점: 설계 항목 표 + 결과 비교 막대 + 위기 20개 칸 */
function renderChange() {
  if (!S.duel || !S.env) { $('chgTbl').innerHTML = '<p class="sub">대결이 끝나면 보여드려요.</p>'; $('chgRes').innerHTML = $('chgCrisis').innerHTML = ''; return; }
  const env = S.env, d0 = E.finish(E.clone(S.designs[0]), env), d1 = E.finish(E.clone(S.duel.design), env);
  const yn = v => v ? '있음' : '없음';
  const rows = [['매장 크기', d => d.py + '평', d => d.py], ['2인 테이블', d => d.two + '개', d => d.two], ['4인 테이블', d => d.four + '개', d => d.four], ['6인 테이블', d => (d.six || 0) + '개', d => d.six || 0],
    ['공용 바', d => d.comm + '석', d => d.comm], ['창가 벤치', d => d.bench + '석', d => d.bench], ['전체 좌석', d => d.seats + '석', d => d.seats], ['픽업 바 폭', d => d.pickW.toFixed(1) + 'm', d => d.pickW],
    ['피크 바리스타', d => d.bar + '명', d => d.bar], ['키오스크', d => yn(d.pos === 2), d => d.pos], ['3그룹 머신', d => yn(d.machine < 1), d => d.machine], ['굿즈 진열대', d => yn(d.md), d => d.md]];
  const delta = (a, b, num) => { if (Math.abs(a - b) < 1e-9) return ''; if (typeof num === 'boolean') return ''; const v = b - a; return `<span class="dl ${v < 0 ? 'm' : ''}">${v > 0 ? '+' : '−'}${Math.abs(v) % 1 ? Math.abs(v).toFixed(1) : Math.abs(v)}</span>`; };
  $('chgTbl').innerHTML = `<table class="ct"><tr><th>항목</th><th style="text-align:right">기존 안</th><th style="text-align:right">제안 안</th><th></th></tr>` + rows.map(([lb, f, v]) => {
    const a = v(d0), b = v(d1), ch = Math.abs(a - b) > 1e-9, isYN = ['키오스크', '3그룹 머신', '굿즈 진열대'].includes(lb);
    return `<tr class="${ch ? 'ch' : 'same'}"><td>${lb}</td><td class="n">${f(d0)}</td><td class="n">${f(d1)}</td><td>${ch ? (isYN ? '<span class="dl">바뀜</span>' : delta(a, b)) : ''}</td></tr>`; }).join('') + '</table>';
  const runs = d => E.FX.map((fx, c) => E.simulate(d, fx, env, 1000 + c)), r0 = runs(d0), r1 = runs(d1);
  const alive = r => r.filter(x => x.status !== 'collapsed').length, base0 = r0[0], base1 = r1[0];
  const pair = (title, a, b, fmtV, higherBetter, max) => {
    const better = higherBetter ? b > a : b < a, same = Math.abs(a - b) < 1e-6, m = max || Math.max(Math.abs(a), Math.abs(b), 1e-9);
    const bar = (v, c) => `<i style="width:${Math.max(2, Math.abs(v) / m * 100)}%;background:${c}"></i>`;
    return `<div class="rc"><small>${title}</small><span class="verdict ${same ? '' : better ? 'good' : 'bad'}">${same ? '변화 없음' : better ? '좋아짐' : '나빠짐'}</span>
      <div class="pr"><span>기존</span><div>${bar(a, '#c3cbd9')}</div><b>${fmtV(a)}</b></div><div class="pr"><span>제안</span><div>${bar(b, C.org)}</div><b>${fmtV(b)}</b></div></div>`; };
  $('chgRes').innerHTML = pair('위기 20개 중 버틴 수', alive(r0), alive(r1), v => v + '개', true, 20)
    + pair('평시 점심 피크 대기', secs(base0.peakW), secs(base1.peakW), v => v + '초', false)
    + pair('평시 하루 판매', base0.servedDay, base1.servedDay, v => fmt(v) + '잔', true)
    + pair('평시 36개월 누적 현금', base0.cash, base1.cash, v => won(v), true);
  const col = st => st === 'survived' ? C.org : st === 'marginal' ? C.pale : C.dead;
  const cells = (r, other) => `<div class="cells">${r.map((x, c) => `<i title="${esc(E.CRISES[c] ? E.CRISES[c].name : '위기 ' + (c + 1))} · ${ST[x.status]}" class="${other && other[c].status === 'collapsed' && x.status !== 'collapsed' ? 'flip' : ''}" style="background:${col(x.status)}"></i>`).join('')}</div>`;
  const flips = r0.filter((x, c) => x.status === 'collapsed' && r1[c].status !== 'collapsed').length;
  $('chgCrisis').innerHTML = `<div class="cg"><h4>위기 20개 결과${flips ? ` — 망하던 위기 ${flips}개를 버티게 됐어요` : ''}</h4><div class="cgr"><span>기존 안</span>${cells(r0)}</div><div class="cgr"><span>제안 안</span>${cells(r1, r0)}</div>
    <div class="legend"><span><i style="background:${C.org}"></i>생존</span><span><i style="background:${C.pale}"></i>한계</span><span><i style="background:${C.dead}"></i>파산</span><span><i style="background:#fff;outline:2px solid var(--good)"></i>파산 → 버팀으로 바뀐 칸</span></div></div>`;
}
function renderDuel() {
  const du = S.duel; if (!du) return;
  const d0 = S.designs[0], d1 = du.design, env = S.env;
  const res = r => r.status === 'collapsed' ? `<b style="color:#c43a1f">${r.month}개월 차 파산</b>` : `<b style="color:var(--org)">36개월 ${ST[r.status]}</b> · 누적 현금 ${won(r.cash)}`;
  $('duel').innerHTML = du.log.map(l => l.who === 'attack'
    ? `<div class="card a"><span class="who">${l.round}라운드 파산 설계자${du.ai ? ' · Claude' : ''}</span><div><p>${l.list.map(c => esc(E.CRISES[c].name)).join(' + ')}</p><p class="res">→ 현재 설계 ${res(l.res)}</p>${l.why ? `<div class="why">${esc(l.why)}</div>` : ''}</div></div>`
    : `<div class="card d"><span class="who">${l.round}라운드 가게 설계자${du.ai ? ' · Claude' : ''}</span><div><p>${l.moves.length ? esc(l.moves.join(' → ')) : '더 나은 수가 없음 — 이 설계로 확정'}</p><p class="res">→ 같은 위기에서 ${res(l.res)}</p>${l.why ? `<div class="why">${esc(l.why)}</div>` : ''}</div></div>`).join('');
  $('duelWho').textContent = du.ai ? 'Claude 에이전트' : '규칙 기반 탐색';
  renderChange();
  const first = du.log[0], d1st = du.log.filter(l => l.who === 'defend')[0];
  $('duelT').textContent = first.res.status === 'collapsed' && first.res.month < 34 && d1st && d1st.res.status !== 'collapsed' ? `${first.res.month}개월 만에 망하던 가게가, 설계를 바꾸자 36개월을 버텼어요` : '파산 설계자 vs 가게 설계자';
}
function renderReport() {
  if (!S.before) return;
  const b = S.before, a = S.afterRes, bs = count(b, 'survived');
  if (a) {
    const as = count(a, 'survived'), rs = rescuedN();
    $('bigNums').innerHTML = `<div><small>기존 설계 생존</small><b>${pct(bs, 10000)}</b></div><div><small>제안 설계 생존</small><b style="color:var(--org)">${pct(as, 10000)}</b></div><div><small>설계로 살린 가게</small><b style="color:var(--org)">+${fmt(rs)}</b></div>`;
    $('leadRep').textContent = `설계만 바꿔도 1만 개 중 ${fmt(rs)}개가 더 살아남아요`;
  }
  const bar3 = (arr, name) => { const s = count(arr, 'survived'), m = count(arr, 'marginal'), c = count(arr, 'collapsed');
    return `<div class="row"><span>${name}</span><div class="stack3"><i style="width:${s / 100}%;background:${C.org}"></i><i style="width:${m / 100}%;background:${C.pale}"></i><i style="width:${c / 100}%;background:${C.dead}"></i></div><span class="v">${pct(s, 10000)} 생존</span></div>`; };
  $('stack').innerHTML = bar3(b, '기존 설계') + (a ? bar3(a, '제안 설계') : '') + `<div class="legend"><span><i style="background:${C.org}"></i>생존</span><span><i style="background:${C.pale}"></i>한계</span><span><i style="background:${C.dead}"></i>파산</span></div>`;
  renderCliff(); renderTests(); renderSen(); renderChange();
}
function renderCliff() {
  const rows = S.cliff, svg = $('cliffSvg');
  if (!rows) { $('cliffLead').textContent = '임계점 계산 중…'; svg.innerHTML = ''; $('checklist').innerHTML = ''; return; }
  const env = S.env, w = svg.clientWidth || 600, h = 260, L = 44, Rr = 12, Tt = 14, B = 40;
  const xs = rows.map(r => r.D), ymax = Math.max(...rows.map(r => r.cups)) * 1.12;
  const X = v => L + (w - L - Rr) * (v - xs[0]) / (xs[xs.length - 1] - xs[0]), Y = v => Tt + (h - Tt - B) * (1 - v / ymax);
  const changes = []; for (let i = 1; i < rows.length; i++) if (rows[i].best.key !== rows[i - 1].best.key) changes.push(i);
  const p = [`<line x1="${L}" y1="${Y(0)}" x2="${w - Rr}" y2="${Y(0)}" stroke="${C.line}"/>`];
  for (let t = 0; t <= ymax; t += ymax > 300 ? 100 : 50) p.push(`<text x="${L - 6}" y="${Y(t) + 4}" text-anchor="end" font-size="11" fill="${C.mute}">${t}</text>`);
  rows.forEach((r, i) => { if (i % 2 === 0) p.push(`<text x="${X(r.D)}" y="${h - B + 16}" text-anchor="middle" font-size="11" fill="${C.mute}">${r.D}</text>`); });
  p.push(`<text x="${(L + w) / 2}" y="${h - 6}" text-anchor="middle" font-size="12" fill="${C.mute}">일 잠재 고객(명) · 세로: 1위 설계의 하루 판매(잔)</text>`);
  changes.forEach(i => { const x = X((rows[i].D + rows[i - 1].D) / 2); p.push(`<line x1="${x}" x2="${x}" y1="${Tt}" y2="${h - B}" stroke="${C.org}" stroke-dasharray="4 3"/>`); });
  p.push(`<polyline fill="none" stroke="${C.org}" stroke-width="2.5" points="${rows.map(r => X(r.D) + ',' + Y(r.cups)).join(' ')}"/>`);
  rows.forEach(r => p.push(`<circle cx="${X(r.D)}" cy="${Y(r.cups)}" r="3.5" fill="${r.status === 'survived' ? C.org : r.status === 'marginal' ? C.pale : C.dead}"/>`));
  p.push(`<line x1="${X(env.D)}" x2="${X(env.D)}" y1="${Tt}" y2="${h - B}" stroke="${C.ink}" stroke-width="1.5"/><text x="${X(env.D) + 4}" y="${Tt + 12}" font-size="12" fill="${C.ink}">현재 가정 ${env.D}명</text>`);
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.innerHTML = p.join('');
  const cur = rows.reduce((q, r) => Math.abs(r.D - env.D) < Math.abs(q.D - env.D) ? r : q, rows[0]), ci = rows.indexOf(cur);
  let below = null; for (let i = ci; i > 0; i--) if (rows[i].best.key !== rows[i - 1].best.key) { below = i; break; }
  const be = rows.find(r => r.status === 'survived'), lead = [];
  if (below != null) { const r1 = rows[below], r0 = rows[below - 1], cups = Math.round((r1.cups + r0.cups) / 2); S.cliffCups = cups;
    lead.push(`하루 약 ${cups}잔 아래로 떨어지면 1위 설계가 바뀌어요. 그 위에서는 「${E.describe(r1.best)}」, 아래에서는 「${E.describe(r0.best)}」가 가장 잘 버텨요.`); }
  else { S.cliffCups = null; lead.push('계산한 범위 안에서는 현재 가정 아래로 1위 설계가 바뀌지 않아요.'); }
  if (be) lead.push(`가장 튼튼한 설계도 표준 운영에서 하루 ${Math.round(be.cups)}잔(일 잠재 고객 ${be.D}명) 아래로는 36개월을 못 버텨요.`);
  $('cliffLead').textContent = lead.join(' ');
  $('cliffTitle').textContent = S.cliffCups ? `임계점 리포트 — 하루 ${S.cliffCups}잔` : '임계점 리포트';
  const dd = S.duel && S.duel.design;
  $('checklist').innerHTML = [
    `계약 전 7일 동안 근처 동종 가게 2곳의 12~13시 대기 줄과 하루 판매량을 직접 세어보세요. 하루 ${S.cliffCups || (be ? Math.round(be.cups) : '–')}잔이 갈림길이에요.`,
    be ? `하루 ${Math.round(be.cups)}잔 미만이 예상되면 설계로는 못 버티는 구간이에요 — 임대료를 다시 협상하거나 입지를 바꾸는 게 맞아요.` : '',
    dd ? `점심 피크에는 바리스타 ${dd.bar}명, 픽업 바 ${dd.pickW.toFixed(1)}m 이상을 확보하세요.` : '',
    '공사·상권 쇠퇴·경쟁점 입점은 설계로 막기 어려운 위기예요. 구청 공사 계획과 인근 임대 공실을 계약 전에 확인하세요.'
  ].filter(Boolean).map(t => `<li>${esc(t)}</li>`).join('');
}

/* ---------- 민감도 분석 ---------- */
const SEN_VARS = [['D', '일 잠재 고객'], ['price', '객단가'], ['rent', '임대료'], ['cogs', '원가율'], ['s2', '제조 시간'], ['wage', '시급']];
async function runSensitivity(my) {
  const env = S.env, out = [];
  const evalEnv = (e2, rebuild, baseBest) => {
    let surv = 0; const per = new Array(500).fill(0), cash = new Array(500).fill(0);
    for (let i = 0; i < 500; i++) {
      let d = S.after[i], keep = d.cacheEnv;
      if (rebuild) d = E.finish(E.clone(d), e2); else d.cacheEnv = e2;
      for (let c = 0; c < 20; c++) { const x = E.simulate(d, E.FX[c], e2, 1000 + c); if (x.status === 'survived') { surv++; per[i]++; } cash[i] += x.cash; }
      if (!rebuild) S.after[i].cacheEnv = keep;
    }
    let best = 0; for (let i = 1; i < 500; i++) if (per[i] > per[best] || (per[i] === per[best] && cash[i] > cash[best])) best = i;
    return { surv: surv / 100, best, flip: baseBest != null && per[best] - per[baseBest] >= 2 };
  };
  prog(0.993, '민감도 분석 중…'); await tick();
  const base = evalEnv(env, false);
  for (const [k, nm] of SEN_VARS) {
    const res = [];
    for (const f of [0.8, 1.2]) {
      const o = k === 'D' ? { D: env.D * f } : k === 'price' ? { price: env.price * 10000 * f } : k === 'rent' ? { rent: env.rent * f } : k === 'cogs' ? { cogs: env.cogs * f } : k === 'wage' ? { wage: env.wage * f } : { s2Mul: f };
      res.push(evalEnv(envLike(env, o), k === 's2', base.best));
    }
    out.push({ k, nm, lo: res[0], hi: res[1] });
    prog(0.993 + 0.007 * out.length / SEN_VARS.length, `민감도 분석 — ${nm}`); await tick(); if (my !== S.run) return;
  }
  out.sort((x, y) => Math.max(Math.abs(y.lo.surv - base.surv), Math.abs(y.hi.surv - base.surv)) - Math.max(Math.abs(x.lo.surv - base.surv), Math.abs(x.hi.surv - base.surv)));
  S.sen = { base, rows: out }; renderSen();
}
function renderSen() {
  const s = S.sen; if (!s) { $('tornado').innerHTML = '<p class="sub" style="margin:0">계산 중…</p>'; $('senNote').textContent = ''; return; }
  const b = s.base.surv, mx = Math.max(1, ...s.rows.flatMap(r => [Math.abs(r.lo.surv - b), Math.abs(r.hi.surv - b)]));
  const bar = (dv, side) => { const w = Math.abs(dv) / mx * 100, col = dv < 0 ? C.dead : C.org; return `<div class="${side}"><i style="width:${w}%;background:${col}"></i></div>`; };
  const cell = x => `${x.surv.toFixed(1)}%${x.flip ? ' · 1위 바뀜' : ''}`;
  $('tornado').innerHTML = `<div class="tor-h"><span>가정 (−20% / +20%)</span><span style="text-align:right">생존율 감소 ◀</span><span>▶ 생존율 증가</span><span>−20% → +20%</span></div>` +
    s.rows.map(r => { const dl = r.lo.surv - b, dh = r.hi.surv - b, neg = Math.min(dl, dh), pos = Math.max(dl, dh);
      return `<div class="tor"><span>${esc(r.nm)}</span>${bar(Math.min(0, neg), 'l')}${bar(Math.max(0, pos), 'r')}<span class="v">${cell(r.lo)}<br>${cell(r.hi)}</span></div>`; }).join('');
  const top = s.rows[0], flips = s.rows.filter(r => r.lo.flip || r.hi.flip).map(r => r.nm);
  $('senNote').textContent = `기준 생존율 ${b.toFixed(1)}%. 가장 민감한 가정은 '${top.nm}'로, ±20% 바뀌면 생존율이 ${top.lo.surv.toFixed(1)}% ~ ${top.hi.surv.toFixed(1)}% 사이로 움직여요. ` +
    (flips.length ? `${flips.join(', ')}이(가) 20% 바뀌면 지금의 1위 설계가 위기 2개 이상 더 무너져서 다른 설계가 앞서요. 이 가정들은 계약 전에 꼭 실제 값으로 확인하세요.` : '어느 가정을 20% 바꿔도 지금의 1위 설계가 크게 밀리지 않아요. 설계 결론은 가정 오차에 강한 편이에요.') + ' 생존율 숫자 자체는 가정에 따라 크게 흔들리니, 절대값보다 설계 간 비교로 읽으세요.';
  $('senT').textContent = `민감도 분석 — 가장 민감한 가정: ${top.nm}`;
}

/* ---------- 검증 16개 ---------- */
function runTests() {
  const env = S.env, b = S.before, a = S.afterRes, ds = S.designs, d0 = ds[0], t = [];
  const ok = (name, pass, note) => t.push({ name, pass: !!pass, note: note || '' });
  ok('결과 10,000개가 모두 계산됨', b.every(Boolean) && a.every(Boolean), '10,000 / 10,000');
  ok('설계안 500개 생성', ds.length === 500, `서로 다른 설계 ${ds.uniq || new Set(ds.map(d => d.key)).size}개`);
  ok('모든 설계의 홀 여유 면적 ≥ 5㎡', ds.every(d => d.free >= 5));
  const r1 = E.simulate(d0, E.FX[3], env, 1003), r2 = E.simulate(d0, E.FX[3], env, 1003);
  ok('같은 입력이면 같은 결과 (공통 난수 재현성)', r1.cash === r2.cash);
  ok('파산 시점이 1~36개월 안', b.every(r => r.month >= 1 && r.month <= 36));
  ok('피크 대기시간이 유한 (≤ 60분)', b.every(r => isFinite(r.peakW) && r.peakW <= 60));
  const q = E.lookup(d0, env.D, 1); ok('처리 손님 ≤ 잠재 수요', q.served <= env.D * 1.0001, `${fmt(q.served)} ≤ ${env.D}`);
  const up = envLike(env, { D: env.D * 1.2 });
  ok('수요 +20% → 판매량 증가', E.simulate(E.finish(E.clone(d0), up), E.FX[0], up, 1000).servedDay > E.simulate(d0, E.FX[0], env, 1000).servedDay);
  const hiR = envLike(env, { rent: env.rent * 1.2 }); let sA = 0, sB = 0;
  for (let i = 0; i < 100; i++) { if (E.simulate(ds[i], E.FX[0], env, 1000).status === 'survived') sA++; if (E.simulate(E.finish(E.clone(ds[i]), hiR), E.FX[0], hiR, 1000).status === 'survived') sB++; }
  ok('임대료 +20% → 생존 수 감소 또는 동일', sB <= sA, `${sA} → ${sB} (표본 100)`);
  const hiC = envLike(env, { cogs: env.cogs + 0.05 });
  ok('원가율 +5%p → 누적 현금 감소', E.simulate(E.finish(E.clone(d0), hiC), E.FX[0], hiC, 1000).cash < E.simulate(d0, E.FX[0], env, 1000).cash);
  const lam = env.D * E.profile(1.6)[4] / 60, x1 = E.finish(E.clone(d0), env), x2 = E.finish(Object.assign(E.clone(d0), { bar: Math.min(3, d0.bar + 1) }), env);
  ok('바리스타 추가 → 피크 대기 감소', d0.bar >= 3 || E.hourEval(x2, lam, env, 1, x2.bar).W < E.hourEval(x1, lam, env, 1, x1.bar).W);
  const x3 = E.finish(Object.assign(E.clone(d0), { pickW: Math.min(3.6, d0.pickW + 0.6), two: Math.max(0, d0.two - 1) }), env);
  ok('픽업 바 확장 → 픽업 혼잡 감소 또는 동일', E.hourEval(x3, lam, env, 1, x3.bar).crowd <= E.hourEval(x1, lam, env, 1, x1.bar).crowd + 1e-9);
  ok('제안 설계 생존 ≥ 기존 설계 생존', count(a, 'survived') >= count(b, 'survived'), `${fmt(count(b, 'survived'))} → ${fmt(count(a, 'survived'))}`);
  let worse = 0; for (let i = 0; i < 500; i += 10) if (E.score(S.after[i], env) + 1e-6 < E.score(ds[i], env)) worse++;
  ok('개선 루프가 점수를 낮추지 않음 (표본 50)', worse === 0);
  const atk = S.duel.log.filter(l => l.who === 'attack');
  ok('파산 설계자는 설계로 버틸 수 있는 위기만 씀', atk.every(l => l.list[0] === 0 || S.ref.some(rd => E.simulate(rd, E.compose(l.list), env, 7777).status !== 'collapsed')));
  const dist = E.DISTRICTS.find(x => x.id === env.district) || { closure: 14 }, yearly = (1 - Math.pow(1 - count(b, 'collapsed') / 10000, 1 / 3)) * 100;
  ok('연 폐업률이 상권 폐업률 ±7%p 안', Math.abs(yearly - dist.closure) <= 7, `${yearly.toFixed(1)}% vs ${dist.closure}%`);
  S.tests = t;
}
function renderTests() {
  if (!S.tests) { $('tests').innerHTML = '<p class="sub" style="margin:0">결과가 다 나오면 자동으로 확인해요.</p>'; $('testT').textContent = '검증 테스트 16개'; return; }
  const n = S.tests.filter(x => x.pass).length;
  $('testT').textContent = `검증 테스트 ${n} / 16 통과`;
  $('tests').innerHTML = S.tests.map((x, i) => `<div class="test"><b class="${x.pass ? '' : 'f'}">${x.pass ? '통과' : '실패'}</b><span>${String(i + 1).padStart(2, '0')}. ${esc(x.name)}${x.note ? ` <span class="mono" style="color:var(--mute);font-size:11px">${esc(x.note)}</span>` : ''}</span></div>`).join('');
}

/* ---------- Claude 에이전트 대결 ---------- */
let SAMPLE = null, aiBusy = false;
const askClaude = (prompt, tools) => SAMPLE(prompt, { tools, modelTier: 'default', cache: false });
const SAMPLE_READY = (async () => {
  try { SAMPLE = window.claude && window.claude.use ? await window.claude.use('sample') : null; } catch (e) { SAMPLE = null; }
  if (SAMPLE) { $('bClaude').hidden = false; $('aiMsg').textContent = '계산이 끝나면 Claude가 두 에이전트 역할을 맡아 자동으로 3라운드를 진행해요. 처음 한 번은 사용 동의 창이 떠요.'; }
})();
function ruleDuel() { S.duel = E.duel(S.designs[0], S.env, 3, S.ref); S.duel.design = E.finish(S.duel.design, S.env); renderDuel(); build3d(); }
/* 손님 행동 추정 에이전트: 주소·상권을 보고 앉아서 먹는 비율과 머무는 시간을 Claude가 정함 */
const CUST = { key: null, src: 'default', reason: '' };
async function aiCustomer() {
  const addr = $('iAddr').value.trim(), key = addr + '|' + S.type;
  if (CUST.key === key) { showCust(); return; }
  const d = E.DISTRICTS.find(x => x.id === $('iDist').value) || E.DISTRICTS[0], t = E.TYPES[S.type];
  const prompt = `너는 창업 시뮬레이터의 "손님 행동 분석" 에이전트야. 아래 자리에 ${TYPEKO[S.type]}를 열 때 손님 행동을 추정해.\n주소: ${addr}\n상권: ${d.name} (일 잠재 고객 ${d.D}명, 15평 기준 월 임대료 ${d.rent}만 원)\n업종: ${TYPEKO[S.type]}, 객단가 ${t.price}원\n추정할 것: 매장에 앉아서 먹고 가는 손님 비율(%), 나머지는 포장·픽업만 하는 손님, 앉은 손님의 평균 머무는 시간(분).\n상권 성격(오피스·관광·주거·대학가 등)을 근거로 판단해.\n답은 JSON 하나만: {"dine":정수,"dwell":정수,"reason":"한국어 1~2문장"}`;
  try {
    const r = await Promise.race([SAMPLE(prompt, { modelTier: 'default', cache: false }), new Promise((_, rej) => setTimeout(() => rej(new Error('시간 초과')), 45000))]);
    const j = parseJSON(r && r.text) || {}, dine = Math.round(+j.dine), dwell = Math.round(+j.dwell);
    if (!isFinite(dine) || !isFinite(dwell)) throw new Error('형식 오류');
    CFG.dine = Math.max(5, Math.min(95, dine)) / 100; CFG.dwell = Math.max(10, Math.min(150, dwell)); CUST.src = 'ai'; CUST.reason = String(j.reason || '').slice(0, 220);
  } catch (e) { CFG.dine = CFG.dwell = null; CUST.src = 'default'; CUST.reason = 'Claude 추정에 실패해서 기본값을 썼어요. 다시 돌리면 다시 물어봐요.'; CUST.key = null; showCust(); return; }
  CUST.key = key; showCust();
}
function showCust() {
  const t = E.TYPES[S.type], dine = Math.round((CFG.dine != null ? CFG.dine : t.dine) * 100), dwell = CFG.dwell != null ? CFG.dwell : t.dwell;
  $('custV').innerHTML = `앉아서 먹는 손님 <b>${dine}%</b> · 포장·픽업만 <b>${100 - dine}%</b> · 평균 머무는 시간 <b>${dwell}분</b>`;
  $('custWho').textContent = CUST.src === 'ai' ? 'Claude 추정' : '기본값';
  $('custWhy').textContent = CUST.src === 'ai' ? CUST.reason : SAMPLE ? CUST.reason : 'claude.ai에서 열면 Claude가 주소를 보고 추정해요.';
}
/* ---------- 업종 추천 ---------- */
function setType(ty) { S.type = ty; applyPreset(); }
async function runTypes(my) {
  const base = S.env, out = [], dist = E.DISTRICTS.find(x => x.id === $('iDist').value) || E.DISTRICTS[0];
  S.types = null; S.typeAI = null; renderTypes();
  for (const ty of Object.keys(E.TYPES)) {
    const t = E.TYPES[ty];
    const env = E.makeEnv({ ranges: base.ranges, district: dist.id, type: ty, pyeong: base.pyeong, D: Math.round(dist.D * DMUL[ty]), rent: dist.rent, price: t.price, cogs: t.cogs, cash0: base.cash0, wage: base.wage, owner: base.owner, loan: base.loan, fixed: base.fixed, dine: ty === S.type ? base.dine : null, dwell: ty === S.type ? base.dwell : null });
    env.inv = base.inv;
    const ds = E.genDesigns(env, 100); let surv = 0, best = null, bestS = -1; const rois = [];
    for (const d of ds) {
      let sN = 0, roi = 0, bep = -1, cum = null;
      for (let c = 0; c < 20; c++) {
        const r = E.simulate(d, E.FX[c], env, 1000 + c, c === 0);
        if (r.status === 'survived') { sN++; surv++; }
        if (c === 0) { let acc = -env.inv; cum = r.profits.map(p => (acc += p + env.loan)); bep = cum.findIndex(v => v >= 0); roi = cum[cum.length - 1] / (env.inv + env.cash0); }
      }
      rois.push(roi); const sc = sN + Math.max(-1, Math.min(1, roi)) * 0.5;
      if (sc > bestS) { bestS = sc; best = { d, s: sN, roi, bep, cum }; }
    }
    rois.sort((a, b) => a - b);
    out.push({ ty, surv: surv / 2000, roi: rois[50], best, score: surv / 2000 + best.roi * 0.3 });
    prog(0.97, `업종 추천 계산 중 — ${t.name}`); await tick(); if (my !== S.run) return;
  }
  out.sort((a, b) => b.score - a.score); S.types = { dist, list: out }; renderTypes();
  if (SAMPLE) { // Claude가 숫자를 보고 추천 이유를 설명
    const lines = out.map((r, i) => `${i + 1}위 ${E.TYPES[r.ty].name}: 위기 20개 평균 생존 ${(r.surv * 100).toFixed(0)}%, 최적 설계 생존 ${(r.best.s / 20 * 100).toFixed(0)}%, 36개월 수익률 중앙값 ${(r.roi * 100).toFixed(0)}%, 최적 설계 ${E.describe(r.best.d)}`).join('\n');
    const prompt = `너는 창업 시뮬레이터의 "업종 추천" 에이전트야. 주소 "${$('iAddr').value.trim()}" (상권 ${dist.name}, 일 잠재 고객 ${dist.D}명, 월 임대료 ${dist.rent}만 원), 예산 ${fmt(base.inv + base.cash0)}만 원으로 업종 4개를 시뮬레이션한 결과야.\n${lines}\n숫자만 근거로, 예비 창업자에게 1위 업종을 추천하는 이유와 주의할 점을 한국어 2~3문장으로 써. 숫자에 없는 사실은 지어내지 마. 답은 JSON 하나만: {"text":"..."}`;
    try { const r = await Promise.race([SAMPLE(prompt, { modelTier: 'default', cache: false }), new Promise((_, rej) => setTimeout(() => rej(new Error('시간 초과')), 45000))]); if (my !== S.run) return; const j = parseJSON(r && r.text); S.typeAI = j && j.text ? String(j.text).slice(0, 400) : null; } catch (e) { S.typeAI = null; }
    renderTypes();
  }
}
function renderTypes() {
  const T2 = S.types;
  if (!T2) { $('bestCard').innerHTML = '<small>업종 추천 · 계산 중</small><h3>업종 4개를 시험하는 중이에요</h3>'; $('typeCards').innerHTML = ''; $('roiSvg').innerHTML = ''; return; }
  const top = T2.list[0], b = top.best, nm = ty => E.TYPES[ty].name;
  $('leadType').textContent = `${T2.dist.name}에서는 ${nm(top.ty)}가 가장 잘 버텨요`;
  $('bestCard').innerHTML = `<small>🏆 업종 추천 · ${esc(T2.dist.name)} · 예산 ${fmt(S.env.inv + S.env.cash0)}만 원</small><h3>${esc(nm(top.ty))}</h3>
   <p style="margin:0;color:var(--mute);font-size:14px">추천 인테리어: ${esc(E.describe(b.d))}</p>
   <div class="n"><div><b>${(b.s / 20 * 100).toFixed(0)}%</b><span>위기 20개 생존</span></div><div><b style="color:var(--org)">${(b.roi * 100).toFixed(0)}%</b><span>36개월 수익률</span></div><div><b>${b.bep >= 0 ? b.bep + 1 + '개월' : '36개월 내 X'}</b><span>투자 회수</span></div></div>
   ${S.typeAI ? `<p class="aiNote"><b>Claude 설명</b> · ${esc(S.typeAI)}</p>` : SAMPLE ? '<p class="aiNote">Claude가 추천 이유를 쓰는 중이에요…</p>' : ''}
   ${top.ty === S.type ? '<p class="sub" style="margin:10px 0 0">지금 3D 매장과 1만 개 결과가 이 업종이에요.</p>' : `<button class="obtn mbtn" id="applyBest" style="margin-top:10px">${esc(nm(top.ty))}로 1만 개 돌리기</button>`}`;
  const ab = $('applyBest'); if (ab) ab.onclick = () => { setType(top.ty); showTab('t3d'); run(); };
  $('typeCards').innerHTML = T2.list.map((r, i) => `<div class="tc ${i ? '' : 'top'}"><h4>${esc(nm(r.ty))}<span class="${i ? 'r' : ''}">${i + 1}위</span></h4>
    <div class="kv"><span>평균 생존</span><b>${(r.surv * 100).toFixed(0)}%</b></div><div class="tbar"><i style="width:${(r.surv * 100).toFixed(0)}%"></i></div>
    <div class="kv"><span>최적 설계 생존</span><b>${(r.best.s / 20 * 100).toFixed(0)}%</b></div>
    <div class="kv"><span>36개월 수익률(중앙)</span><b style="color:${r.roi >= 0 ? 'var(--good)' : 'var(--bad)'}">${(r.roi * 100).toFixed(0)}%</b></div>
    <p>${esc(E.describe(r.best.d))}</p>
    ${r.ty === S.type ? '<p><b>지금 보고 있는 업종</b></p>' : `<button class="mbtn" data-ty="${r.ty}">이 업종으로 돌리기</button>`}</div>`).join('');
  $('typeCards').querySelectorAll('button[data-ty]').forEach(x => x.onclick = () => { setType(x.dataset.ty); showTab('t3d'); run(); });
  const sv = $('roiSvg'), w = sv.clientWidth || 600, h = 220, cum = b.cum, mn = Math.min(...cum, 0), mx = Math.max(...cum, 0);
  const X = i => 44 + (w - 56) * i / 35, Y = v => 12 + (h - 36) * (1 - (v - mn) / (mx - mn || 1)), eok = v => (v / 10000).toFixed(1) + '억';
  sv.setAttribute('viewBox', `0 0 ${w} ${h}`);
  sv.innerHTML = `<line x1="44" x2="${w - 12}" y1="${Y(0)}" y2="${Y(0)}" stroke="${C.line}"/><text x="38" y="${Y(0) + 4}" text-anchor="end" font-size="11" fill="${C.mute}">0</text>
   <text x="38" y="${Y(mn) + 4}" text-anchor="end" font-size="11" fill="${C.mute}">${eok(mn)}</text>${mx > 0 ? `<text x="38" y="${Y(mx) + 4}" text-anchor="end" font-size="11" fill="${C.mute}">${eok(mx)}</text>` : ''}
   <polygon fill="${C.org}" fill-opacity=".1" points="${X(0)},${Y(0)} ${cum.map((v, i) => X(i) + ',' + Y(v)).join(' ')} ${X(cum.length - 1)},${Y(0)}"/>
   <polyline fill="none" stroke="${C.org}" stroke-width="2.5" points="${cum.map((v, i) => X(i) + ',' + Y(v)).join(' ')}"/>
   ${b.bep >= 0 ? `<circle cx="${X(b.bep)}" cy="${Y(cum[b.bep])}" r="5" fill="${C.org}"/><text x="${X(b.bep) + 8}" y="${Y(cum[b.bep]) - 8}" font-size="12" fill="${C.org}">회수 ${b.bep + 1}개월</text>` : ''}
   <text x="44" y="${h - 4}" font-size="11" fill="${C.mute}">1개월</text><text x="${w - 12}" y="${h - 4}" text-anchor="end" font-size="11" fill="${C.mute}">36개월 · ${won(cum[cum.length - 1])}</text>`;
}
function specText(d) {
  return `매장 ${d.py}평, 2인 테이블 ${d.two}개, 4인 테이블 ${d.four}개, 공용 바 ${d.comm}석, 창가 벤치 ${d.bench}석(총 ${d.seats}석), 픽업 바 ${d.pickW.toFixed(1)}m, 피크 바리스타 ${d.bar}명, 키오스크 ${d.pos === 2 ? '있음' : '없음'}, 3그룹 머신 ${d.machine < 1 ? '있음' : '없음'}, 굿즈 진열대 ${d.md ? '있음' : '없음'}, 홀 여유 ${d.free.toFixed(1)}㎡`;
}
const resText = r => r.status === 'collapsed' ? `${r.month}개월 차 파산` : `36개월 ${ST[r.status]}, 누적 현금 ${Math.round(r.cash)}만 원`;
function parseJSON(t) { const m = String(t || '').match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch (e) { return null; } }
function applyMoves(d, labels) {
  let cur = E.finish(E.clone(d), S.env); const applied = [], skipped = [];
  for (const lb of labels || []) {
    const mv = E.MOVES.find(m => m.label === lb);
    if (!mv || !mv.ok(cur, S.env)) { skipped.push(lb); continue; }
    const n = E.clone(cur); mv.ap(n); E.finish(n, S.env);
    if (!E.feasible(n)) { skipped.push(lb); continue; }
    cur = n; applied.push(lb);
  }
  return { d: cur, applied, skipped };
}
async function claudeDuel(my) {
  if (!SAMPLE || aiBusy || !S.ref) return;
  if (my == null) my = S.run;
  const stale = () => my !== S.run;
  aiBusy = true; $('bClaude').disabled = true;
  const env = S.env, ref = S.ref, crisisList = E.CRISES.map((c, i) => i ? `${i}: ${c.name}` : null).filter(Boolean).join('\n');
  const moveList = E.MOVES.map(m => '- ' + m.label).join('\n');
  let cur = E.finish(E.clone(S.designs[0]), env); const log = [], hist = [];
  const say = t => { if (!stale()) $('aiMsg').textContent = t; };
  try {
    for (let r = 1; r <= 3; r++) {
      say(`${r}라운드 · Claude(파산 설계자)가 위기 조합을 고르는 중…`);
      const atkTool = { name: 'test_crisis', description: '위기 번호 1~2개 조합을 현재 가게 설계에 적용해 36개월 결과를 계산한다. beatable=false면 어떤 설계로도 못 버티는 조합이라 공격에 쓸 수 없다.',
        inputSchema: { type: 'object', properties: { crises: { type: 'array', items: { type: 'integer', minimum: 1, maximum: 19 }, minItems: 1, maxItems: 2 } }, required: ['crises'] },
        execute: inp => { const cb = [...new Set((inp.crises || []).filter(x => x >= 1 && x <= 19))].slice(0, 2); if (!cb.length) throw new Error('위기 번호를 1~19로 주세요');
          const rr = E.simulate(cur, E.compose(cb), env, 7777), beat = ref.some(d => E.simulate(d, E.compose(cb), env, 7777).status !== 'collapsed');
          return { crises: cb, result: rr.status, month: rr.month, cash_10k_won: Math.round(rr.cash), beatable: beat }; } };
      const atkPrompt = `너는 카페 창업 시뮬레이터의 "파산 설계자" 에이전트야. 목표: 아래 가게를 가장 빨리 망하게 하는 위기 조합(1~2개)을 고르는 것.\n규칙: test_crisis 도구로 후보를 직접 시험하고, beatable=true인 조합만 고를 수 있어. 5~10번 정도 시험한 뒤 결정해.\n\n상권: ${E.DISTRICTS.find(x => x.id === env.district).name}, 일 잠재 고객 ${env.D}명, 월 임대료 ${env.rent}만 원\n현재 가게 설계: ${specText(cur)}\n\n위기 목록:\n${crisisList}\n\n마지막 답은 JSON 하나만: {"crises":[번호,...],"reason":"왜 이 조합이 이 가게에 치명적인지 한국어 2문장 이내"}`;
      const ra = await askClaude(atkPrompt, [atkTool]); if (stale()) return;
      const ja = parseJSON(ra.text) || {};
      let cb = [...new Set((ja.crises || []).filter(x => x >= 1 && x <= 19))].slice(0, 2);
      if (!cb.length || !ref.some(d => E.simulate(d, E.compose(cb), env, 7777).status !== 'collapsed')) { const fb = E.attack(cur, env, ref, {}); cb = fb.list; ja.reason = (ja.reason ? ja.reason + ' ' : '') + '(고른 조합이 규칙에 안 맞아 규칙 기반 공격으로 대신했어요)'; }
      const atkRes = E.simulate(cur, E.compose(cb), env, 7777);
      log.push({ who: 'attack', round: r, list: cb, res: atkRes, why: ja.reason || '' }); hist.push(cb);
      S.duel = { design: cur, log: log.slice(), ai: true }; renderDuel();

      say(`${r}라운드 · Claude(가게 설계자)가 설계를 고치는 중…`);
      const defTool = { name: 'try_moves', description: '설계 변경 수를 순서대로 현재 설계에 적용해, 지금까지 나온 공격 조합들에서의 결과와 위기 20개 점수(40점 만점), 평시 피크 대기(초)를 계산한다. 적용 불가한 수는 skipped에 돌려준다.',
        inputSchema: { type: 'object', properties: { moves: { type: 'array', items: { type: 'string' }, maxItems: 5 } }, required: ['moves'] },
        execute: inp => { const t = applyMoves(cur, inp.moves);
          return { applied: t.applied, skipped: t.skipped, design: specText(t.d), vs_attacks: hist.map(h => ({ crises: h, result: resText(E.simulate(t.d, E.compose(h), env, 7777)) })), score_of_40: Math.floor(E.score(t.d, env)), peak_wait_sec: Math.round(E.simulate(t.d, E.FX[0], env, 1000).peakW * 60) }; } };
      const defPrompt = `너는 카페 창업 시뮬레이터의 "가게 설계자" 에이전트야. 목표: 파산 설계자의 공격을 버티도록 가게 설계를 최대 4수까지 바꾸는 것.\n조건: 평시 피크 대기는 180초 이하로 지켜야 하고(지금보다 나빠지면 안 됨), 위기 20개 점수도 떨어뜨리지 마. try_moves 도구로 여러 조합을 시험해본 뒤 결정해. 바꿀 필요가 없으면 빈 목록을 내.\n\n현재 설계: ${specText(cur)}\n현재 평시 피크 대기: ${Math.round(E.simulate(cur, E.FX[0], env, 1000).peakW * 60)}초, 위기 20개 점수: ${Math.floor(E.score(cur, env))}/40\n지금까지의 공격: ${hist.map(h => h.map(c => E.CRISES[c].name).join(' + ') + ' → ' + resText(E.simulate(cur, E.compose(h), env, 7777))).join(' / ')}\n\n쓸 수 있는 수(라벨 그대로 써):\n${moveList}\n\n마지막 답은 JSON 하나만: {"moves":["라벨",...],"reason":"왜 이렇게 고쳤는지 한국어 2문장 이내"}`;
      const rd = await askClaude(defPrompt, [defTool]); if (stale()) return;
      const jd = parseJSON(rd.text) || {};
      const t = applyMoves(cur, (jd.moves || []).slice(0, 4));
      const w0 = E.simulate(cur, E.FX[0], env, 1000).peakW, w1 = E.simulate(t.d, E.FX[0], env, 1000).peakW;
      let moves = t.applied, why = jd.reason || '';
      if (moves.length && w1 > Math.max(3, w0) + 1e-9) { moves = []; why += ' (피크 대기 기준을 넘겨서 이번 수는 적용하지 않았어요)'; }
      else cur = t.d;
      cur.name = '제안 안 (Claude 설계)';
      log.push({ who: 'defend', round: r, moves, res: E.simulate(cur, E.compose(cb), env, 7777), why, design: E.finish(E.clone(cur), env) });
      S.duel = { design: cur, log: log.slice(), ai: true }; renderDuel();
      if (!moves.length && r > 1) break;
    }
    S.duel = { design: E.finish(cur, env), log, ai: true }; renderDuel(); build3d();
    say('Claude 대결이 끝났어요. 3D 매장의 제안 안도 Claude가 고친 설계예요. 버튼을 누르면 다시 대결해요.');
    if (S.tests) { runTests(); renderReport(); }
  } catch (e) {
    if (stale()) return;
    if (!log.length) ruleDuel(); // 한 수도 못 두었으면 화면이 비지 않게 규칙 기반 결과로 채움
    const tail = log.length ? '' : ' 우선 규칙 기반 결과를 보여줘요.';
    say((e && e.code === 'rate_limited' ? '요청이 많아 잠시 막혔어요. 조금 뒤에 버튼을 다시 눌러주세요.' : e && e.code === 'not_granted' ? 'Claude 사용이 허용되지 않았어요. 버튼을 눌러 다시 허용할 수 있어요.' : 'Claude 대결 중 오류가 났어요: ' + (e && e.message || e)) + tail);
  } finally { aiBusy = false; $('bClaude').disabled = false; }
}
$('bClaude').onclick = () => claudeDuel();

/* ---------- 설계 범위 ---------- */
const RANGE_UI = [['py', 'rPy', '평수(평)', 8, 40, 1], ['two', 'rTwo', '2인 테이블(개)', 0, 16, 1], ['four', 'rFour', '4인 테이블(개)', 0, 8, 1], ['comm', 'rComm', '공용 바(석)', 0, 16, 2], ['bench', 'rBench', '창가 벤치(석)', 0, 10, 1], ['pickW', 'rPick', '픽업 바(m)', 0.6, 6, 0.6], ['bar', 'rBar', '피크 바리스타(명)', 1, 6, 1]];
function drawRanges(rr) {
  rr = E.normRanges(rr);
  $('rangeGrid').innerHTML = RANGE_UI.map(([k, id, lb, mn, mx, st]) => `<div class="rg"><span>${lb}</span><input id="${id}0" type="number" min="${mn}" max="${mx}" step="${st}" value="${rr[k][0]}" aria-label="${lb} 최소"><i>~</i><input id="${id}1" type="number" min="${mn}" max="${mx}" step="${st}" value="${rr[k][1]}" aria-label="${lb} 최대"></div>`).join('') +
   `<label class="rk"><input id="rPos" type="checkbox" ${rr.pos ? 'checked' : ''}> 키오스크 포함</label><label class="rk"><input id="rMac" type="checkbox" ${rr.machine ? 'checked' : ''}> 3그룹 머신 포함</label><label class="rk"><input id="rMd" type="checkbox" ${rr.md ? 'checked' : ''}> 굿즈 진열대 포함</label>`;
  rangeInfo();
}
function rangeInfo() {
  const rr = E.normRanges(readRanges()); let n = 1;
  RANGE_UI.forEach(([k, , , , , st]) => { n *= Math.floor((rr[k][1] - rr[k][0]) / st + 1e-9) + 1; });
  n *= (rr.pos ? 2 : 1) * (rr.machine ? 2 : 1) * (rr.md ? 2 : 1);
  $('rangeInfo').textContent = `가능한 조합 약 ${fmt(n)}가지 중에서, 매장에 들어가는 설계안 500개를 골라 위기 20개와 곱해요.` + (n < 500 ? ' 범위가 좁아서 같은 설계안이 반복돼요.' : '');
}
$('rangeGrid').addEventListener('input', rangeInfo);
$('rangeReset').onclick = () => drawRanges();

/* ---------- 시작 ---------- */
drawRanges(); fillDistricts('seongsu'); resolveAddr(); applyPreset();
$('iDist').onchange = () => { applyPreset(); };
$('ctl').addEventListener('submit', e => { e.preventDefault(); resolveAddr(); applyPreset(); run(); });
let rzT = null; new ResizeObserver(() => { clearTimeout(rzT); rzT = setTimeout(() => { if (!$('trep').hidden) renderCliff(); }, 150); }).observe(document.body);
run();
}
