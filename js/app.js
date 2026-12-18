// 천자관 한자 마법학교 — 학생용 게임
import { HANJA, TOWERS } from './data.js?v=12181015';
import { burst, sparkle, sparks, shards, gather, shock, slash, speedLines, bolt, quake, punch, hitStop, impactFrame, spriteBurst, spriteAt } from './fx.js?v=12181015';
import { TIERS, tierOf, play, setSoundGetter, castSpell, darkCircle, darkHit, magicCircle, chantText, storyPlayer, PROLOGUE, TOWER_STORY, BOSS_WIN, stopBgm, playBgm, BOSS_HINT, REVEAL, ENDING, FINAL, rankUpCeremony, previewCircle } from './magic.js?v=12181015';
import { classExists, saveStudent, flushNow, watchRanking, watchHall, watchClassCfg, myUid, signInStudent } from './fb.js?v=12181015';

/* ---------- 기본 도구 ---------- */
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, n) => shuffle(a).slice(0, n);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const byC = Object.fromEntries(HANJA.map(h => [h.c, h]));
const ALL = HANJA.map(h => h.c);
const AU = p => new URL(p, document.baseURI).href;  // CSS 변수 속 그림 주소는 절대 주소로
const hunEum = h => `${h.hun} ${h.eum}`;
const groupOf = t => t === 8 ? HANJA.slice() : HANJA.filter(h => h.g === TOWERS[t - 1].g);
const TW = t => t === 8 ? FINAL : TOWERS[t - 1];
const isHanja = ch => /[㐀-鿿豈-﫿]/.test(ch);
const store = {
  get(k, d) { try { const v = localStorage.getItem('hms-' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('hms-' + k, JSON.stringify(v)); } catch (e) {} },
};
const STAGES = [
  { n: 0, name: '카드 익히기', icon: '📖', how: '카드를 눌러 뒤집어 훈음을 확인하고, 알면 "알아요", 모르면 "아직 몰라요"를 눌러요. 모르는 카드는 다시 나와요.' },
  { n: 1, name: '봉인된 카드', icon: '🃏', how: '뒤집힌 카드를 두 장씩 열어 한자 카드와 훈음 카드를 짝지어요.' },
  { n: 2, name: '정령 잡기', icon: '🫧', how: '위에 뜬 주문(훈음)을 보고, 돌아다니는 한자 정령 중 맞는 정령을 눌러 잡아요. 다른 정령을 누르면 하트가 줄어요!' },
  { n: 3, name: '마법진 그리기', icon: '✍️', how: '획순에 맞게 한 획씩 써서 마법진을 완성해요. 틀리면 깜빡이는 획을 따라 써요.' },
  { n: 4, name: '합체 마법', icon: '✨', how: '낱말의 빈칸에 들어갈 한자 카드를 순서대로 눌러 합체 마법을 완성해요.' },
  { n: 5, name: '부하 대장 대결', icon: '🐉', how: '탑을 차지한 부하 대장과 주문 대결! 맞히면 마법 공격, 틀리면 하트가 줄어요.' },
];
const rankName = xp => TIERS[tierOf(xp)].name;
// 졸업 시험(실제 한자능력검정시험 기출문제)
const EXAMS = [{ id: '115', name: '제115회 8급 기출문제', url: 'exam/115.html' }];
const examPassed = ex => !!ex && Object.values(ex).some(e => e && e.pass);
const examPerfect = ex => !!ex && Object.values(ex).some(e => e && e.best >= 50);
const examBadge = ex => examPerfect(ex) ? '💯 ' : examPassed(ex) ? '🎓 ' : '';

/* ---------- 상태 ---------- */
let profile = store.get('profile', null);
let progress = null;
const progKey = () => profile ? `progress-${profile.classCode || 'solo'}-${profile.number}` : 'progress-none';
function loadProgress() {
  progress = Object.assign({ xp: 0, cards: [], shiny: [], stars: {}, wrong: {}, towerCleared: 0 }, store.get(progKey(), {}));
  // 명예의 전당이 생기기 전에 이미 최종 결전을 깬 학생도 기록해요
  if (progress.towerCleared >= 8 && !progress.hall) progress.hall = { xp: progress.xp, tier: TIERS[tierOf(progress.xp)].name, clears: 1, at: Date.now() };
}
function save() {
  store.set(progKey(), progress);
  if (profile && profile.classCode) saveStudent(profile, progress);
  updateTop();
}
let soundOn = store.get('sound', true);

/* ---------- 소리 (파일 없이 만드는 효과음) ---------- */
let actx = null, master = null, noiseBuf = null;
function ac() {
  if (!actx) {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    master = actx.createDynamicsCompressor(); master.threshold.value = -14; master.ratio.value = 6; master.connect(actx.destination);
    noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
function tone(freq, dur = .12, type = 'sine', vol = .15, when = 0, to = null) {
  if (!soundOn) return;
  try {
    ac(); const t = actx.currentTime + when, o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .02);
  } catch (e) {}
}
// 잡음 기반 효과음 (타격, 바람 가르는 소리, 깨지는 소리)
function noise(dur = .3, vol = .3, f0 = 2000, f1 = 200, type = 'lowpass', when = 0, q = 1) {
  if (!soundOn) return;
  try {
    ac(); const t = actx.currentTime + when, src = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
    src.buffer = noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random() * .5); src.stop(t + dur + .02);
  } catch (e) {}
}
const sfx = {
  ok() { play('ok', { vol: .7 }); play('gem', { vol: .35 }); },
  no() { play('no', { vol: .8 }); },
  flip() { play('page', { vol: .5, rate: 1.3 }); },
  combo(n) { play('gem2', { vol: .5, rate: Math.min(1.8, .9 + n * .07) }); },
  win() { play('win'); play('sparkle', { vol: .5, when: .1 }); },
  hit() { play('hit'); },
};
setSoundGetter(() => soundOn);
// 기기에 깔린 한국어 목소리 중 가장 자연스러운 것을 골라요 (신경망 목소리 우선)
let koVoice = null;
function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices().filter(v => /^ko/i.test(v.lang));
  const score = v => /natural|online|neural/i.test(v.name) ? 5 : /sunhi|injoon|hyunsu|yuna|google/i.test(v.name) ? 4 : /siri|enhanced|premium/i.test(v.name) ? 3 : v.localService ? 1 : 2;
  koVoice = vs.sort((x, y) => score(y) - score(x))[0] || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function speak(text) {
  if (!soundOn || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'ko-KR'; u.rate = .92; u.pitch = 1;
    if (koVoice) u.voice = koVoice;
    speechSynthesis.speak(u);
  } catch (e) {}
}

/* ---------- 연출 (엔진은 fx.js) ---------- */
function centerOf(el) { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
function floatXp(el, n) {
  const [x, y] = el ? centerOf(el) : [innerWidth / 2, innerHeight / 2];
  const d = document.createElement('div'); d.className = 'floatxp'; d.textContent = `+${n} 마력`;
  d.style.left = (x - 50) + 'px'; d.style.top = (y - 20) + 'px';
  document.body.appendChild(d); setTimeout(() => d.remove(), 1000);
}
let toastT;
function toast(html, ms = 2600) {
  const t = $('#toast'); t.innerHTML = html; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms);
}
let replayBest = null;   // 다시 하기일 때 그 단계의 이전 최고 기록
// 마력 = 단계마다 최고 기록의 합. 게임 중에는 떠오르는 숫자만 보여 주고, 단계를 마칠 때 최고 기록을 넘은 만큼만 더해요.
function addXp(n, el) { floatXp(el, n); }
function applyGain(t, s, gained) {
  progress.best = progress.best || {};
  const k = `${t}-${s}`, had = progress.best[k], prevStars = progress.stars[k] || 0;
  // 최고 기록제 이전에 이미 깬 단계: 예전 점수는 이미 마력에 들어 있으니 이번 점수를 기준 기록으로만 남겨요
  const base = had != null ? had : (prevStars > 0 ? gained : 0);
  const delta = Math.max(0, gained - base);
  progress.best[k] = Math.max(base, gained);
  const before = tierOf(progress.xp); progress.xp += delta;
  if (tierOf(progress.xp) > before) progress.pendingRank = tierOf(progress.xp);
  if (progress.hall && progress.xp > (progress.hall.xp || 0)) { progress.hall.xp = progress.xp; progress.hall.tier = TIERS[tierOf(progress.xp)].name; }
  return { delta, prev: had != null ? had : (prevStars > 0 ? null : 0), best: progress.best[k], first: had == null && prevStars === 0 };
}
async function showPendingRank() { if (progress.pendingRank == null) return; const k = progress.pendingRank; delete progress.pendingRank; save(); await rankUpCeremony(k); updateTop(); }
function addWrong(c) { progress.wrong[c] = (progress.wrong[c] || 0) + 1; }
function collect(c) { if (!progress.cards.includes(c)) { progress.cards.push(c); return true; } return false; }

/* ---------- 상단 바 ---------- */
function updateTop() {
  const bar = $('#topbar');
  bar.hidden = !profile;
  if (!profile) return;
  $('#meName').innerHTML = `<i class="mywand" style="background-image:url(assets/ui/${TIERS[tierOf(progress.xp)].img}.webp)"></i>${progress.towerCleared >= 8 ? '👑 ' : ''}${examBadge(progress.exam)}${esc(profile.nickname)}`;
  $('#meRank').textContent = `${rankName(progress.xp)} · 카드 ${progress.cards.length}/50`;
  $('#xpVal').textContent = progress.xp.toLocaleString();
  $('#soundBtn').textContent = soundOn ? '🔊' : '🔇';
}
$('#homeBtn').onclick = () => { stopStage(); renderMap(); };
$('#soundBtn').onclick = () => { soundOn = !soundOn; store.set('sound', soundOn); updateTop(); if (soundOn) sfx.ok(); else { stopBgm(0); try { speechSynthesis.cancel(); } catch (e) {} } };

/* ---------- 시작: 입학 ---------- */
function renderTitle() {
  stopStage();
  $('#topbar').hidden = true;
  const last = store.get('lastJoin', {});
  app.innerHTML = `
  <div class="tbg" aria-hidden="true"><i></i></div><div class="tfloat" id="tfloat" aria-hidden="true"></div>
  <section class="title">
    <div class="center">
      <div class="mwrap">
        <i class="mcl tr1" style="--m:url(${AU('assets/fx/circle_03.webp')});background:#ffe39a"></i>
        <i class="mcl tr2" style="--m:url(${AU('assets/fx/magic_02.webp')});background:#c58cff"></i>
        <i class="mcl tr3" style="--m:url(${AU('assets/fx/magic_01.webp')});background:#7fb0f0"></i>
        <i class="mcl tr4" style="--m:url(${AU('assets/fx/light_01.webp')});background:#ffe39a"></i>
        <div class="mascot" style="background-image:url(assets/ui/mascot.webp)" role="img" aria-label="붓 꼬리 부엉이 교장 선생님"></div>
      </div>
    </div>
    <div class="panel join">
      <div class="logo"><small>8급 한자 50자</small>천자관<br>한자 마법학교</div>
      <p class="muted">흩어진 한자 마법 카드 50장을 되찾아 결계의 수호자가 되어 보세요!</p>
      <form id="joinForm" autocomplete="off">
        <label for="code">반 코드 (선생님께 받아요)</label>
        <input id="code" maxlength="12" value="${esc(last.classCode || '')}" placeholder="예: 4BAN3" autocapitalize="characters">
        <div class="two">
          <div><label for="num">번호</label><input id="num" type="number" inputmode="numeric" min="1" max="40" value="${esc(last.number || '')}"></div>
          <div><label for="nick">마법사 별명 (실명 말고 별명!)</label><input id="nick" maxlength="10" value="${esc(last.nickname || '')}" placeholder="예: 불꽃부엉"></div>
        </div>
        <div class="err" id="err"></div>
        <div class="row"><button class="btn" id="joinBtn" type="submit">🪄 입학하기</button>
        <button class="btn ghost" id="soloBtn" type="button">혼자 연습하기</button></div>
      </form>
      <p style="margin:16px 0 0;text-align:right"><a href="teacher.html" style="color:var(--soft);font-size:14px">👩‍🏫 선생님 화면</a></p>
    </div>
  </section>`;
  { // 떠오르는 한자들
    const box = $('#tfloat'), cols = ['#ffe39a', '#c58cff', '#7fb0f0', '#5fd39b', '#ff9f6b'];
    const iv = setInterval(() => {
      if (!box || !box.isConnected) return clearInterval(iv);
      if (document.hidden || box.childElementCount > 26) return;
      const sp = document.createElement('span'); sp.textContent = ALL[(Math.random() * ALL.length) | 0];
      const c = cols[(Math.random() * cols.length) | 0], sz = 18 + Math.random() * 34, dur = 7 + Math.random() * 6;
      sp.style.cssText = `left:${Math.random() * 100}%;font-size:${sz}px;color:${c};text-shadow:0 0 12px ${c};animation-duration:${dur}s;opacity:${.35 + Math.random() * .5}`;
      box.appendChild(sp); setTimeout(() => sp.remove(), dur * 1000);
    }, 420);
  }
  $('#joinForm').onsubmit = async e => {
    e.preventDefault();
    const code = $('#code').value.trim().toUpperCase(), number = parseInt($('#num').value, 10), nickname = $('#nick').value.trim();
    const err = $('#err');
    if (!code) return err.textContent = '반 코드를 입력해 주세요.';
    if (!(number >= 1 && number <= 40)) return err.textContent = '번호는 1~40 사이로 입력해 주세요.';
    if (!nickname) return err.textContent = '별명을 입력해 주세요.';
    err.textContent = '반을 찾는 중…'; $('#joinBtn').disabled = true;
    const ok = await classExists(code);
    $('#joinBtn').disabled = false;
    if (ok === false) return err.textContent = '그런 반 코드가 없어요. 선생님께 다시 확인해 주세요.';
    if (ok === null) return err.textContent = '인터넷 연결이 불안정해요. 잠시 후 다시 하거나 "혼자 연습하기"를 눌러요.';
    profile = { classCode: code, number, nickname };
    store.set('profile', profile); store.set('lastJoin', profile);
    loadProgress(); save(); sfx.win(); enterGame();
  };
  $('#soloBtn').onclick = () => {
    const nickname = $('#nick').value.trim() || '견습생';
    profile = { classCode: '', number: 0, nickname };
    store.set('profile', profile); loadProgress(); save(); enterGame();
  };
}
let unwatchCfg = null;
async function startClassCfg() {   // 선생님 설정은 문서 하나라 늘 연결해 둬요 (바뀔 때만 읽음)
  if (unwatchCfg || !profile || !profile.classCode) return;
  unwatchCfg = await watchClassCfg(profile.classCode, d => {
    const before = classCfg.openTo, exBefore = !!classCfg.examOpen; classCfg = d || {};
    if ((before !== classCfg.openTo || exBefore !== !!classCfg.examOpen) && $('#wmap')) {
      renderMap();
      if (before && classCfg.openTo > before) toast('🔓 선생님이 새 탑을 열어 주셨어요!', 3000);
      else if (!exBefore && classCfg.examOpen) toast('🎓 선생님이 천자관 졸업 시험을 열어 주셨어요!', 3200);
    }
  });
}
async function enterGame() {
  startClassCfg();
  if (progress.hall) save();
  if (progress.seenIntro !== 4) { app.innerHTML = ''; await storyPlayer(PROLOGUE, { name: profile.nickname }); progress.seenIntro = 4; save(); }   // 4: 교장 선생님 공격 장면 그림
  renderMap();
}

/* ---------- 탑 지도 ---------- */
let unwatch = null, rankRows = [];
let classCfg = {};   // 선생님이 정한 반 설정 (openTo: 몇 번째 탑까지 열지, 8 = 최종 결전까지 모두)
const teacherLocked = t => !!(profile && profile.classCode && classCfg.openTo && t > classCfg.openTo);
function towerOpen(t) { if (teacherLocked(t)) return false; if (t === 8) return (progress.stars['7-5'] || 0) > 0; return t === 1 || (progress.stars[`${t - 1}-5`] || 0) > 0; }
function stageOpen(t, s) { return towerOpen(t) && (s === 0 || (progress.stars[`${t}-${s - 1}`] || 0) > 0 || (progress.stars[`${t}-${s}`] || 0) > 0); }
const starStr = n => n ? '★'.repeat(n) + '☆'.repeat(3 - n) : '☆☆☆';
function renderMap() {
  stopStage(); updateTop();
  app.innerHTML = `
  <section class="mapwrap">
    <div class="towers">${worldMap()}</div>
    <aside class="side">
      ${wizardPanel()}
      ${examPanel()}
      <div class="panel rank hall"><h3>👑 역대 최고의 마법사</h3><ol id="hallList"><li class="muted" style="display:block">아직 최종 결전을 깬 마법사가 없어요. 첫 번째 결계의 수호자가 되어 보세요!</li></ol></div>
      <div class="panel rank"><h3>🏆 우리 반 마력 순위</h3><ol id="rankList"><li class="muted" style="display:block">${profile.classCode ? '불러오는 중…' : '혼자 연습 중이에요. 반 코드로 입학하면 순위가 보여요.'}</li></ol></div>
      <div class="panel"><h3 style="font-size:20px;margin-bottom:8px">🃏 마법 카드 도감</h3>
        <p class="muted" style="margin:0 0 10px">모은 카드 ${progress.cards.length}장 · 빛나는 카드 ${progress.shiny.length}장</p>
        <div class="row"><button class="btn ghost" id="deckBtn">도감 보기</button><button class="btn ghost" id="leaveBtn">학생 바꾸기</button></div>
      </div>
    </aside>
  </section>`;
  app.querySelectorAll('.wnode[data-node]').forEach(b => b.onclick = () => { if (b.classList.contains('locked')) { toast(teacherLocked(+b.dataset.node) ? '🔒 선생님이 아직 열지 않은 탑이에요! 조금만 기다려 주세요.' : '앞의 탑을 먼저 되찾아야 열려요! 🔒'); return; } towerSheet(+b.dataset.node); });
  $('#wschool').onclick = () => storyPlayer(PROLOGUE, { name: profile.nickname, finalBtn: '지도로 ▶' });
  $('#deckBtn').onclick = renderDeck;
  app.querySelectorAll('[data-exam]').forEach(b => b.onclick = () => openExam(b.dataset.exam));
  app.querySelectorAll('[data-tale]').forEach(b => b.onclick = e => { e.stopPropagation(); towerIntro(+b.dataset.tale); });
  app.querySelectorAll('[data-wand]').forEach(b => b.onclick = () => previewCircle(+b.dataset.wand));
  if ($('#endingBtn')) $('#endingBtn').onclick = () => storyPlayer(ENDING, { name: profile.nickname, finalBtn: '지도로 ▶', music: 'ending' });
  $('#introBtn').onclick = async () => { await storyPlayer(PROLOGUE, { name: profile.nickname, finalBtn: '지도로 ▶' }); };
  setTimeout(showPendingRank, 300);
  $('#leaveBtn').onclick = async () => { await flushNow(); profile = null; store.set('profile', null); if (unwatch) { unwatch(); unwatch = null; } if (unwatchHall) { unwatchHall(); unwatchHall = null; hallRows = []; } if (unwatchCfg) { unwatchCfg(); unwatchCfg = null; classCfg = {}; } renderTitle(); };
  startRanking();
  if (progress.justUnlocked) unlockSequence(progress.justUnlocked);
}
function barrierCount(extra = 0) { let n = 0; for (let k = 1; k <= 7; k++) if ((progress.stars[`${k}-5`] || 0) > 0 || k === extra) n++; return n; }
function barrierBar() {
  const n = barrierCount(), full = progress.towerCleared >= 8;
  return `<div class="barrier${full ? ' full' : ''}"><b>🛡️ ${full ? '결계 완전 복구!' : `학교 결계 ${n} / 7`}</b>
    <div class="bseg">${TOWERS.map(t => `<i class="${(progress.stars[`${t.id}-5`] || 0) > 0 ? 'on' : ''}" style="--c:${t.color}" title="${esc(t.name)}"></i>`).join('')}</div>
    <small>${full ? '일곱 마법진이 이어져 천자관을 지키고 있어요.' : '부하 대장을 물리치면 그 탑의 마법진이 다시 켜져요.'}</small></div>`;
}
/* ---------- 결계 지도: 학교를 둘러싼 일곱 결계탑 ---------- */
// 지도 그림(나노바나나) 속 탑 위치: 몸통(누르는 곳)과 꼭대기 마법진(빛줄기가 이어지는 곳), % 단위
const BODY = { 1: [76.2, 29.7], 2: [90.3, 45.9], 3: [81.6, 77.3], 4: [51.4, 85.9], 5: [22.7, 75.1], 6: [10.3, 49.2], 7: [25.4, 29.7], 8: [51.4, 14] };
const TOPS = { 1: [76.2, 15.1], 2: [90.8, 29.7], 3: [81.6, 60.5], 4: [51.4, 75.1], 5: [22.7, 63.2], 6: [10.3, 37.3], 7: [25.9, 16.2], 8: [51.4, 14] };
const SCHOOL = [51.4, 48];
const NODE = t => TOPS[t];
const cleared = t => (progress.stars[`${t}-5`] || 0) > 0;
function barrierSvg(fresh = 0) {
  const C = SCHOOL; let h = '';
  const full = progress.towerCleared >= 8;
  if (full) h += `<circle class="dome${fresh === 9 ? ' new' : ''}" cx="${SCHOOL[0]}" cy="${SCHOOL[1]}" r="47"/>`;
  TOWERS.forEach(t => {
    if (!cleared(t.id)) return;
    const [x, y] = NODE(t.id), nxt = t.id % 7 + 1, [x2, y2] = NODE(nxt);
    h += `<line class="beam${fresh === t.id ? ' new' : ''}" style="--c:${t.color}" x1="${x}" y1="${y}" x2="${C[0]}" y2="${C[1]}"/>`;
    if (cleared(nxt)) h += `<line class="edge${fresh === t.id || fresh === nxt ? ' new' : ''}" style="--c:${t.color}" x1="${x}" y1="${y}" x2="${x2}" y2="${y2}"/>`;
  });
  return h;
}
function worldMap(fresh = 0) {
  const n = barrierCount(), full = progress.towerCleared >= 8;
  const nextT = TOWERS.find(t => towerOpen(t.id) && !cleared(t.id));
  const fin = towerOpen(8), finDone = progress.towerCleared >= 8;
  return `<div class="wmap${full ? ' full' : ''}${fin && !finDone ? ' storm' : ''}" id="wmap" style="background-image:url(assets/ui/worldmap.webp)">
    <svg class="wlines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs><filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".8" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
      <g id="wbar" filter="url(#glow)">${barrierSvg(fresh)}</g>
      ${fin && !finDone ? `<line class="darkbeam" x1="${SCHOOL[0]}" y1="${SCHOOL[1]}" x2="${BODY[8][0]}" y2="${BODY[8][1]}"/>` : ''}
    </svg>
    <button class="wschool" id="wschool" style="left:${SCHOOL[0]}%;top:${SCHOOL[1]}%" title="천자관 마법학교 (이야기 다시 보기)"><b>천자관</b></button>
    ${TOWERS.map(t => {
      const [x, y] = BODY[t.id], [tx, ty] = TOPS[t.id], open = towerOpen(t.id), done = [0, 1, 2, 3, 4, 5].filter(k => (progress.stars[`${t.id}-${k}`] || 0) > 0).length;
      const cls = `${open ? '' : ' locked'}${cleared(t.id) ? ' lit' : ''}${nextT && nextT.id === t.id ? ' next' : ''}${progress.justUnlocked === t.id ? ' sealed' : ''}`;
      return `<span class="wtop${cleared(t.id) ? ' lit' : ''}${fresh === t.id ? ' new' : ''}" style="left:${tx}%;top:${ty}%;--c:${t.color}">${t.id}</span>
      <button class="wnode${cls}" id="tw${t.id}" data-node="${t.id}" style="left:${x}%;top:${y}%;--c:${t.color}" aria-label="${esc(t.name)}">
        <span class="wlabel"><b>${esc(t.name)}</b><small>${open ? (cleared(t.id) ? '🛡️ 마법진 복구!' : `${done}/6 단계`) : teacherLocked(t.id) ? '🔒 선생님이 곧 열어요' : '🔒 잠김'}</small></span>
      </button>`;
    }).join('')}
    ${fin ? `<button class="wnode final${finDone ? ' lit' : ' next'}" id="tw8" data-node="8" style="left:${BODY[8][0]}%;top:${BODY[8][1]}%;--c:#8a5cff">
        <i style="background-image:url(assets/ui/tower8.webp)"></i><span class="wlabel"><b>먹구름 탑</b><small>${finDone ? '👑 승리!' : '⚡ 최종 결전'}</small></span></button>` : ''}
    <div class="wlegend"><b>🛡️ ${full ? '결계 완전 복구!' : `학교 결계 ${n} / 7`}</b><small>${full ? '일곱 마법진이 이어져 천자관을 지켜요' : n === 7 ? '⚡ 먹구름이 결계를 짓누르고 있어요!' : nextT ? `다음 목표: ${esc(nextT.name)}` : ''}</small></div>
  </div>`;
}
// 결계의 수호자 임명식: 내 마력에 맞는 지팡이를 든 주인공
function crownCeremony() {
  return new Promise(res => {
    const k = tierOf(progress.xp), T = TIERS[k], h = progress.hall || { xp: progress.xp, clears: 1 };
    const d = document.createElement('div'); d.className = 'crown';
    d.innerHTML = `<div class="cwbg"></div><div class="cwrays"></div>
      <div class="cwhero" style="--g:${T.glow}"><div class="cwbody"></div><div class="cwwand" style="background-image:url(assets/ui/${T.img}.webp)"></div></div>
      <div class="cwtext"><small>✨ 결계의 수호자 임명식 ✨</small><b>결계의 수호자</b><em>${esc(profile.nickname)}</em>
        <p>${esc(T.name)} · ${esc(T.wand)}<br>마력 ${progress.xp.toLocaleString()}${h.clears > 1 ? ` · ${h.clears}번째 정복` : ''}</p>
        <button class="btn" type="button">명예의 전당에 이름을 새겨요 ▶</button></div>`;
    document.body.appendChild(d);
    const body = d.querySelector('.cwbody'); const im = new Image();
    im.onload = () => { body.style.backgroundImage = `url(${im.src})`; body.classList.add('img'); };
    im.src = 'assets/ui/hero.webp';
    playBgm('ending', .35); play('rankup'); play('sparkle', { when: .5 });
    const cx = innerWidth / 2, cy = innerHeight * .38;
    const heroH = Math.min(innerWidth * .44, innerHeight * .34) * 1.52;
    const mc = magicCircle(cx, cy + heroH * .46, { parent: d, tier: k, flat: true, size: heroH * .75, char: '★', runes: ALL.slice(0, 20) });
    setTimeout(() => { spriteBurst(cx, cy, { n: 50, colors: T.colors, tex: ['star_06', 'star_08', 'star_09'], speed: 2.2 }); shock(cx, cy, T.glow, { width: 16, speed: 30 }); }, 900);
    d.querySelector('button').onclick = async () => {
      d.querySelector('button').disabled = true; mc.out();
      await flyScene(d, k);   // 한자 마법진을 타고 하늘을 날아요
      stopBgm(); d.classList.add('out'); setTimeout(() => d.remove(), 450); res();
    };
  });
}
// 한자 마법진을 타고 천자관 하늘을 나는 장면
async function flyScene(host, k) {
  const T = TIERS[k];
  host.querySelector('.cwhero').classList.add('gone'); host.querySelector('.cwtext').classList.add('gone');
  const f = document.createElement('div'); f.className = 'flyer';
  f.innerHTML = `<div class="flyhero" style="--g:${T.glow}"><div class="cwbody img" style="background-image:url(assets/ui/hero.webp)"></div><div class="cwwand" style="background-image:url(assets/ui/${T.img}.webp)"></div></div>`;
  host.appendChild(f);
  const sz = Math.min(innerWidth, innerHeight) * .34;
  const mc = magicCircle(sz * .5, sz * 1.42, { parent: f, tier: k, flat: true, size: sz * 1.25, char: '★', runes: ALL.slice(0, 20) });
  const cap = document.createElement('div'); cap.className = 'flycap'; cap.innerHTML = `<b>결계의 수호자 ${esc(profile.nickname)}</b><small>한자 마법진을 타고 천자관의 하늘을 날아요!</small>`; host.appendChild(cap);
  play('circle'); play('powerup', { vol: .6, when: .3 }); play('sparkle', { vol: .6, when: .8 });
  const t0 = performance.now(), dur = 4200;
  await new Promise(done => {
    const step = now => {
      const k2 = Math.min(1, (now - t0) / dur), e = k2 < .5 ? 2 * k2 * k2 : 1 - (-2 * k2 + 2) ** 2 / 2;
      const x = -sz + (innerWidth + sz * 2) * e, y = innerHeight * (.62 - .42 * e) + Math.sin(k2 * 12) * 14;
      f.style.transform = `translate(${x - sz / 2}px,${y - sz}px) rotate(${-6 + Math.sin(k2 * 9) * 4}deg)`;
      const cx0 = x, cy0 = y + sz * .42;
      spriteAt(cx0 - 20, cy0, { tex: 'star_06', color: T.colors[(Math.random() * T.colors.length) | 0], size: 26 + Math.random() * 20, grow: -1, life: 34, vx: -2 - Math.random() * 2, vy: Math.random() * 2 - 1 });
      if (Math.random() < .4) sparkle(cx0, cy0, T.colors, 4, 3);
      if (k2 < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });
  mc.out(); cap.classList.add('gone'); await sleep(300);
}
// 역대 최고의 마법사 등극 / 개인 최고 기록 경신
function legendCeremony(isTop, prev, xp) {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'legend' + (isTop ? ' top' : '');
    const prevTxt = prev && prev.hall ? `이전 기록: ${esc(prev.nickname)} ${(prev.hall.xp || 0).toLocaleString()} 마력` : '천자관 최초의 기록이에요!';
    d.innerHTML = `<div class="lgbg"></div><div class="lgrays"></div>
      <div class="lgcrown">${isTop ? '👑' : '🏅'}</div>
      <div class="lgtext"><small>${isTop ? '새로운 전설의 탄생!' : '최고 기록 경신!'}</small>
        <b>${isTop ? '역대 최고의 마법사로<br>등극했습니다!' : '나의 최고 기록을<br>경신했습니다!'}</b>
        <em>${esc(profile.nickname)}</em>
        <p class="lgxp"><span>0</span> 마력</p><p class="lgprev">${prevTxt}</p>
        <button class="btn" type="button">${isTop ? '👑 명예의 전당 1위!' : '확인 ▶'}</button></div>`;
    document.body.appendChild(d);
    play('bell'); play('rankup', { when: .3 }); play('win', { when: .9 }); play('sparkle', { when: 1.2 });
    const num = d.querySelector('.lgxp span'), t0 = performance.now();
    const count = now => { const k = Math.min(1, (now - t0 - 900) / 1400); if (k > 0) num.textContent = Math.round(xp * (1 - (1 - k) ** 3)).toLocaleString(); if (k < 1 && d.isConnected) requestAnimationFrame(count); };
    requestAnimationFrame(count);
    const pal = isTop ? ['#ffe39a', '#f2c14e', '#ffffff', '#ff9f6b'] : TIERS[2].colors;
    for (let i = 0; i < (isTop ? 10 : 5); i++) setTimeout(() => {
      if (!d.isConnected) return;
      const x = innerWidth * (.15 + Math.random() * .7), y = innerHeight * (.15 + Math.random() * .4);
      burst(x, y, 70, pal); shock(x, y, pal[i % pal.length], { width: 10, speed: 20 });
    }, 700 + i * 260);
    setTimeout(() => { if (d.isConnected) { shock(innerWidth / 2, innerHeight * .28, '#ffe39a', { width: 20, speed: 34 }); quake(document.body, .4); } }, 650);
    d.querySelector('button').onclick = () => { d.classList.add('out'); setTimeout(() => d.remove(), 400); res(); };
  });
}
function confirmRestart() {
  const d = document.createElement('div'); d.className = 'tale';
  d.innerHTML = `<div class="talecard" style="--tc:#8a5cff;padding-top:20px"><h2 style="margin:0 0 8px">🔁 처음부터 다시 모험할까요?</h2>
    <p class="taletext" style="min-height:0">마력, 별, 모은 카드가 모두 0부터 다시 시작해요. 명예의 전당에 새긴 기록(${progress.hall ? progress.hall.xp.toLocaleString() + ' 마력' : ''})은 그대로 남아요.</p>
    <div class="row"><button class="btn" id="rsYes">네, 다시 모험할래요</button><button class="btn ghost" id="rsNo">아니요</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector('#rsNo').onclick = () => d.remove();
  d.querySelector('#rsYes').onclick = async () => {
    d.remove();
    progress = { xp: 0, cards: [], shiny: [], stars: {}, best: {}, wrong: {}, towerCleared: 0, seenIntro: progress.seenIntro, seenTower: {}, hall: progress.hall, run: (progress.run || 1) + 1 };
    save(); await flushNow(); sfx.win(); renderMap();
    cineBanner('🔁 새로운 모험 시작!', `${progress.run}번째 모험`, 2400);
  };
}
function towerSheet(t) {
  const T = TW(t), d = document.createElement('div'); d.className = 'tsheet';
  const body = t === 8
    ? `<div class="stages"><button class="stage open bs fin" data-t="8" data-s="5"><b>⚔️ 최종 결전</b><i>${starStr(progress.stars['8-5'] || 0)}</i></button>${progress.towerCleared >= 8 ? '<button class="stage open" id="endingBtn2"><b>🎬 엔딩</b><i>다시 보기</i></button><button class="stage open" id="crownBtn"><b>👑 임명식</b><i>다시 보기</i></button>' : ''}</div>
       ${progress.towerCleared >= 8 ? '<div class="aftergame"><p>🎉 모험을 모두 마쳤어요! 이제 어떻게 할까요?</p><button class="btn" id="restartBtn">🔁 처음부터 다시 모험하기</button><p class="muted" style="font-size:14px;margin:6px 0 0">이미 깬 단계는 언제든 다시 할 수 있어요(복습 모드, 마력 없음). 처음부터 다시 모험하면 마력과 별이 0부터 시작하고, 명예의 전당 기록은 그대로 남아요.</p></div>' : ''}`
    : `<div class="chars">${groupOf(t).map(h => h.c).join('')}</div>
       <div class="stages">${STAGES.map(x => { const st = progress.stars[`${t}-${x.n}`] || 0, op = stageOpen(t, x.n);
         return `<button class="stage${op ? ' open' : ''}${x.n === 5 ? ' bs' : ''}" data-t="${t}" data-s="${x.n}" ${op ? '' : 'disabled'}><b>${x.icon} ${x.n}</b><i>${starStr(st)}</i><em>${esc(x.name)}</em></button>`; }).join('')}</div>`;
  d.innerHTML = `<div class="tscard" style="--c:${T.color};--bg:url(${AU(`assets/ui/tower${t}.webp`)})">
    <div class="tstop"><button class="tsclose" aria-label="닫기">✕</button><small>${t === 8 ? '최종 결전' : `${t}번째 결계탑`}</small><h2>${esc(T.name)}</h2><span>${t === 8 ? '까막눈 마법사' : `부하 대장: ${esc(T.boss)}`}</span></div>
    ${body}
    ${t < 8 ? `<button class="btn ghost" data-tale2="${t}" style="width:100%;margin-top:10px">📜 이 탑의 이야기</button>` : ''}</div>`;
  document.body.appendChild(d); play('page', { vol: .5 });
  const close = () => { d.classList.add('out'); setTimeout(() => d.remove(), 250); };
  d.onclick = e => { if (e.target === d) close(); };
  d.querySelector('.tsclose').onclick = close;
  d.querySelectorAll('.stage[data-t]').forEach(b => b.onclick = () => { d.remove(); startStage(+b.dataset.t, +b.dataset.s); });
  if (d.querySelector('[data-tale2]')) d.querySelector('[data-tale2]').onclick = () => towerIntro(t);
  if (d.querySelector('#crownBtn')) d.querySelector('#crownBtn').onclick = () => { d.remove(); crownCeremony(); };
  if (d.querySelector('#restartBtn')) d.querySelector('#restartBtn').onclick = () => { d.remove(); confirmRestart(); };
  if (d.querySelector('#endingBtn2')) d.querySelector('#endingBtn2').onclick = () => { d.remove(); storyPlayer(ENDING, { name: profile.nickname, finalBtn: '지도로 ▶', music: 'ending' }); };
}
function finalCard() {
  const open = towerOpen(8), st = progress.stars['8-5'] || 0, done = progress.towerCleared >= 8;
  return `<div class="path final${open ? ' on' : ''}" id="path8"><i></i></div>
    <article class="tower finalt${open ? '' : ' locked'}" id="tw8">
      <div class="bg" style="background-image:url(assets/ui/tower8.webp)"></div>
      <div>
        <h3>${open ? '🌩️ 먹구름 탑 · 최종 결전' : '❓ ??? 의 탑'}</h3>
        <p class="muted" style="margin:4px 0 8px;font-size:14px">${done ? '👑 까막눈 마법사를 물리치고 천자관을 구했어요!' : open ? '회오리바람을 일으킨 범인, 까막눈 마법사가 기다려요. 50자 전체 대결!' : '일곱 탑을 모두 되찾으면 정체가 밝혀져요…'}</p>
        ${open ? `<div class="stages"><button class="stage open bs fin" data-t="8" data-s="5" aria-label="최종 결전"><b>⚔️ 최종 결전</b><i>${starStr(st)}</i></button>${done ? '<button class="stage open fin2" id="endingBtn"><b>🎬 엔딩</b><i>다시 보기</i></button>' : ''}</div>` : ''}
      </div></article>`;
}
function wizardPanel() {
  const k = tierOf(progress.xp), T = TIERS[k], N = TIERS[k + 1];
  const pct = N ? Math.round((progress.xp - T.xp) / (N.xp - T.xp) * 100) : 100;
  return `<div class="panel wiz" style="--g:${T.glow}">
    <div class="wizhead"><div class="wizwand" style="background-image:url(assets/ui/${T.img}.webp)"></div>
      <div><small>나의 마법사 등급</small><b>${esc(T.name)}</b><span>${esc(T.wand)}</span></div></div>
    <div class="xpbar"><i style="width:${pct}%"></i></div>
    <p class="muted" style="margin:6px 0 10px;font-size:14px">${N ? `마력 ${(N.xp - progress.xp).toLocaleString()} 더 모으면 <b style="color:var(--gold2)">${esc(N.name)}</b> → <b>${esc(N.wand)}</b>!` : '최고 등급 달성! 황금 용 마법을 마음껏 쓰세요 🐉'}</p>
    <div class="wandrow">${TIERS.map((w, i) => `<button class="wandslot${i <= k ? ' got' : ''}${i === k ? ' now' : ''}" data-wand="${i}" title="${esc(w.name)} · ${esc(w.wand)}"><i style="background-image:url(assets/ui/${w.img}.webp)"></i><small>${i <= k ? esc(w.name.replace(' 마법사', '')) : '🔒 ' + w.xp.toLocaleString()}</small></button>`).join('')}</div>
    <p class="muted" style="margin:8px 0 0;font-size:13px">지팡이를 누르면 그 등급의 마법진을 볼 수 있어요.</p>
    <p style="margin:8px 0 0;font-size:14px;color:var(--gold2)">${progress.towerCleared >= 8 ? '🛡️ 「결계의 수호자」 칭호를 받았어요!' : (towerOpen(8) ? '🛡️ 먹구름 탑에서 까막눈 마법사를 물리치면 「결계의 수호자」 칭호를 받아요.' : '👑 일곱 탑을 모두 되찾으면 마지막 비밀이 밝혀져요…')}</p>
    ${examPerfect(progress.exam) ? '<p class="toptitle">🏅 천자관 수석 졸업생</p>' : ''}
    <button class="btn ghost" id="introBtn" style="margin-top:10px;width:100%">📜 마법학교 이야기 다시 보기</button>
  </div>`;
}
// 탑 이야기 카드 (처음 들어갈 때 + 📜 버튼)
function towerIntro(t) {
  return new Promise(res => {
    const T = TOWERS[t - 1], S = TOWER_STORY[t], g = groupOf(t);
    const d = document.createElement('div'); d.className = 'tale';
    d.innerHTML = `<div class="talecard" style="--bg:url(${AU(`assets/ui/tower${t}.webp`)});--tc:${T.color}">
      <div class="taletop"><small>${t}번째 결계탑</small><h2>${esc(T.name)}</h2><div class="talechars">${g.map(h => `<span>${h.c}</span>`).join('')}</div></div>
      <p class="taletext"></p>
      <div class="taleboss"><div class="tbimg" style="background-image:url(assets/ui/boss${t}.webp)"></div><div class="tbsay"><b>${esc(T.boss)}</b><span>“${esc(S.boss)}”</span></div></div>
      <ol class="talesteps">${STAGES.map(x => `<li><b>${x.icon}</b>${esc(x.name)}</li>`).join('')}</ol>
      <button class="btn" type="button">🏰 탑에 들어가기</button></div>`;
    document.body.appendChild(d); play('bell', { vol: .5 }); play('page', { vol: .6 });
    const tx = d.querySelector('.taletext'); let k = 0; const iv = setInterval(() => { k++; tx.textContent = S.text.slice(0, k); if (k >= S.text.length) clearInterval(iv); }, 35);
    d.querySelector('button').onclick = () => { clearInterval(iv); d.classList.add('out'); setTimeout(() => d.remove(), 350); progress.seenTower = progress.seenTower || {}; progress.seenTower[t] = true; save(); res(); };
  });
}
async function lightBarrier(t) {   // 되찾은 탑에서 학교와 옆 탑으로 빛줄기
  const g = $('#wbar'), node = $('#tw' + t), map = $('#wmap'); if (!g || !node) return;
  map.scrollIntoView({ behavior: 'smooth', block: 'center' }); await sleep(600);
  g.innerHTML = barrierSvg(t);
  const [x, y] = centerOf(node); node.classList.add('flare');
  play('circle'); play('bell', { vol: .6, when: .3 }); play('sparkle', { vol: .5, when: .5 });
  spriteBurst(x, y, { n: 26, colors: [TW(t).color, '#ffe39a', '#fff'], tex: ['star_06', 'star_08'], speed: 1.6 });
  shock(x, y, TW(t).color, { width: 12, speed: 18 });
  await sleep(1500);
}
async function unlockSequence(n) {
  delete progress.justUnlocked; store.set(progKey(), progress);
  document.body.classList.add('cinema');
  if (n <= 8) await lightBarrier(n - 1);
  if (n === 8) {   // 일곱 탑 정복 → 범인 등장
    cineBanner('🛡️ 일곱 마법진이 모두 켜졌다!', '그런데… 하늘이 어두워진다', 2400); await sleep(2400);
    play('roar'); quake(document.body, .6);
    document.body.classList.remove('cinema');
    await storyPlayer(REVEAL, { name: profile.nickname, finalBtn: '먹구름 탑으로! ▶', music: 'reveal' });
    renderMap();
    setTimeout(() => { const f = $('#tw8'); if (f) { f.classList.add('awaken'); play('boom', { vol: .6 }); quake($('#wmap'), .5); } }, 400);
    return;
  }
  if (n === 9) {   // 최종 결전 승리 → 결계 완전 복구
    const g = $('#wbar'); $('#wmap').scrollIntoView({ behavior: 'smooth', block: 'center' }); await sleep(600);
    if (g) g.innerHTML = barrierSvg(9);
    play('rankup'); play('sparkle', { when: .4 });
    cineBanner('👑 결계 완전 복구!', '결계의 수호자로 임명되었어요', 3200);
    for (let k = 0; k < 8; k++) setTimeout(() => burst(Math.random() * innerWidth, Math.random() * innerHeight * .7, 80, PAL[3]), k * 220);
    await sleep(3200); document.body.classList.remove('cinema'); return;
  }
  if (teacherLocked(n)) { cineBanner('🛡️ 탑을 되찾았어요!', '다음 탑은 선생님이 열어 줄 거예요', 2600); await sleep(2600); document.body.classList.remove('cinema'); return; }
  const tw = $('#tw' + n); if (!tw) { document.body.classList.remove('cinema'); return; }
  tw.classList.add('breaking'); for (let k = 0; k < 5; k++) tone(700 + k * 80, .05, 'square', .05, k * .1);
  await sleep(650);
  const [x, y] = centerOf(tw);
  burst(x, y, 70, ['#ffe39a', '#f2c14e', '#fff', TW(n).color]);
  tw.classList.remove('sealed', 'breaking'); tw.classList.add('awaken');
  sfx.win(); flashScreen('#fff7d6', .5);
  cineBanner('🏰 새로운 결계탑이 열렸다!', TW(n).name, 2600);
  await sleep(2600);
  document.body.classList.remove('cinema');
}
function cineBanner(big, small, ms) {
  const d = document.createElement('div'); d.className = 'cinebanner';
  d.innerHTML = `<b>${esc(big)}</b><small>${esc(small)}</small>`;
  document.body.appendChild(d); setTimeout(() => d.remove(), ms);
}
function flashScreen(color, a) {
  const d = document.createElement('div'); d.className = 'screenflash'; d.style.background = color;
  document.body.appendChild(d); d.animate([{ opacity: a }, { opacity: 0 }], { duration: 600, easing: 'ease-out' }).onfinish = () => d.remove();
}
// 화면 전체 마법 폭발
function screenBlast(pal, power = 1) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const d = document.createElement('div'); d.className = 'blast';
  d.style.background = `radial-gradient(circle, #ffffff 0 8%, ${pal[1]}cc 22%, ${pal[0]}66 40%, transparent 62%)`;
  document.body.appendChild(d); setTimeout(() => d.remove(), 800);
  for (let k = 0; k < 2 + power; k++) {
    const r = document.createElement('div'); r.className = 'bigring'; r.style.borderColor = pal[k % pal.length];
    r.style.animationDelay = (k * 110) + 'ms'; document.body.appendChild(r); setTimeout(() => r.remove(), 1100 + k * 110);
  }
  burst(innerWidth / 2, innerHeight / 2, 90 + power * 40, pal);
  for (let k = 0; k <= power; k++) setTimeout(() => shock(innerWidth / 2, innerHeight / 2, pal[k % pal.length], { width: 18, speed: 34, life: 26 }), k * 90);
  sparks(innerWidth / 2, innerHeight / 2, 30 + power * 15, ['#fff', ...pal], { speed: 1.4 });
  for (let k = 0; k < 3 + power * 2; k++) setTimeout(() => burst(innerWidth * (.1 + Math.random() * .8), innerHeight * (.1 + Math.random() * .7), 40, pal), 80 + k * 90);
  flashScreen(pal[0], .35 + power * .1);
}
function screenCrack() {
  const d = document.createElement('div'); d.className = 'crack';
  d.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M50 52 L38 30 L41 12 M50 52 L66 34 L80 30 L92 12 M50 52 L72 60 L90 74 M50 52 L45 72 L32 88 L30 100 M50 52 L28 56 L8 50 M38 30 L26 26 M66 34 L64 18 M45 72 L58 84" fill="none" stroke="#fff" stroke-width=".45" stroke-linecap="round"/></svg>`;
  document.body.appendChild(d); setTimeout(() => d.remove(), 1100);
}
let unwatchHall = null, hallRows = [];
function drawHall() {
  const ol = $('#hallList'); if (!ol) return;
  let rows = profile.classCode ? hallRows.filter(r => r.hall) : [];
  const uid0 = myUid();
  if (progress.hall && !rows.some(r => r.id === uid0)) rows = [...rows, { id: 'me', nickname: profile.nickname, hall: progress.hall }].sort((a, b) => b.hall.xp - a.hall.xp);
  if (!rows.length) return;
  const top0 = rows[0], lastTop = store.get('hallTop-' + (profile.classCode || 'solo'), null), topKey = top0 ? `${top0.id}:${top0.hall.xp}` : null;
  if (topKey && lastTop && lastTop !== topKey && top0.id !== myUid() && top0.id !== 'me') toast(`👑 새로운 역대 최고의 마법사 탄생! <b>${esc(top0.nickname)}</b> · ${(top0.hall.xp || 0).toLocaleString()} 마력`, 4200);
  if (topKey) store.set('hallTop-' + (profile.classCode || 'solo'), topKey);
  const uid = myUid(); ol.innerHTML = '';
  rows.forEach((r, i) => {
    const li = document.createElement('li'); if (r.id === uid || r.id === 'me') li.className = 'me';
    const n = document.createElement('span'); n.className = 'n'; n.textContent = i < 3 ? ['👑', '🥈', '🥉'][i] : i + 1;
    const nm = document.createElement('span'); nm.className = 'hn';
    const b = document.createElement('b'); b.textContent = r.nickname;
    const sm = document.createElement('small'); sm.textContent = `🛡️ 결계의 수호자 · ${r.hall.tier}${r.hall.clears > 1 ? ` · ${r.hall.clears}회 정복` : ''}`;
    nm.append(b, sm);
    const x = document.createElement('span'); x.className = 'x'; x.textContent = (r.hall.xp || 0).toLocaleString();
    li.append(n, nm, x); ol.appendChild(li);
  });
}
let lastSub = 0, subTimer = null;
async function startRanking() {
  drawHall();
  if (!profile.classCode) return;
  // 지도에 자주 들락날락해도 순위는 90초에 한 번만 새로 불러와요 (무료 사용량 아끼기). 그 사이엔 마지막 순위를 보여 줘요.
  const wait = 90000 - (Date.now() - lastSub);
  if (!unwatch && wait > 0 && rankRows.length) { drawRanking(); clearTimeout(subTimer); subTimer = setTimeout(() => { if ($('#wmap')) startRanking(); }, wait); return; }
  lastSub = Date.now();
  if (!unwatchHall) unwatchHall = await watchHall(profile.classCode, rows => { hallRows = rows; drawHall(); });
  if (!unwatch) unwatch = await watchRanking(profile.classCode, rows => { rankRows = rows; drawRanking(); });
  drawRanking();
}
/* ---------- 천자관 졸업 시험 ---------- */
const examOpen = () => !profile.classCode || !!classCfg.examOpen;
function examPanel() {
  if (!examOpen()) return '';
  const ex = progress.exam || {};
  return `<div class="panel exampanel"><h3>🎓 천자관 졸업 시험</h3>
    <p class="muted" style="margin:0 0 10px;font-size:14px">진짜 한자능력검정시험 8급 문제예요. 50문제 중 35문제를 맞히면 합격!</p>
    ${EXAMS.map(e => { const r = ex[e.id]; return `<div class="exrow"><div><b>${esc(e.name)}</b>
      <small>${r ? `${r.best >= 50 ? '💯 만점' : r.pass ? '🎓 합격' : '불합격'} · 최고 ${r.best}점 · 최근 ${r.last}점 · ${r.tries}번 봤어요` : '아직 안 봤어요'}</small></div>
      <button class="btn" data-exam="${e.id}">${r ? '다시 보기' : '시험 보기'}</button></div>`; }).join('')}
  </div>`;
}
async function openExam(id) {
  const E = EXAMS.find(e => e.id === id); if (!E || !examOpen()) return;
  stopBgm(300);
  await storyPlayer([
    { img: 'story3', who: '붓꼬리 교장 선생님', text: '{name}, 잘 왔구나. 진짜 한자 마법사라면 바깥 세상의 한자 시험도 거뜬히 통과해야지! 이건 실제 한자능력검정시험 8급 문제란다.' },
    { img: 'story3', who: '붓꼬리 교장 선생님', text: '모두 50문제, 35문제 이상 맞히면 합격이야. 시간은 50분! 다 풀면 꼭 「답안 제출」을 누르렴. 틀린 문제와 정답은 제출한 뒤에 볼 수 있단다. 침착하게, 화이팅!' },
  ], { name: profile.nickname, finalBtn: '시험 시작 ✏️' });
  const ov = document.createElement('div'); ov.className = 'examov';
  const qs = new URLSearchParams({ embed: '1', name: profile.nickname, num: profile.number || '' });
  ov.innerHTML = `<button class="exclose" type="button" aria-label="시험 닫기">✕ 나가기</button><iframe src="${E.url}?${qs}" title="${esc(E.name)}"></iframe>`;
  document.body.appendChild(ov);
  let graded = false;
  const close = () => { removeEventListener('message', onMsg); ov.remove(); renderMap(); };
  const onMsg = ev => {
    if (ev.origin !== location.origin || !ev.data || ev.data.app !== 'hms-exam') return;
    if (ev.data.type === 'result' && !graded) {
      graded = true;
      const sc = Math.max(0, Math.min(50, ev.data.score | 0)), wrong = (ev.data.wrong || []).filter(n => n >= 1 && n <= 50).slice(0, 50);
      progress.exam = progress.exam || {};
      const old = progress.exam[id], firstPass = sc >= 35 && !(old && old.pass), firstPerfect = sc >= 50 && !(old && old.best >= 50);
      progress.exam[id] = { best: Math.max(sc, old ? old.best : 0), last: sc, tries: (old ? old.tries : 0) + 1, pass: sc >= 35 || !!(old && old.pass), at: Date.now(), wrong };
      save(); flushNow();
      if (firstPerfect) { play('rankup'); toast('🏅 만점! 「천자관 수석 졸업생」 칭호와 💯 배지를 받았어요!', 4500); }
      else if (firstPass) { play('rankup'); toast('🎓 졸업 시험 합격! 이름 옆에 졸업 배지가 붙었어요.', 3500); }
    }
    if (ev.data.type === 'close') close();
  };
  addEventListener('message', onMsg);
  ov.querySelector('.exclose').onclick = () => {
    if (graded || confirm('시험을 그만둘까요? 지금까지 푼 답은 저장되지 않아요.')) close();
  };
}
function drawRanking() {
  const ol = $('#rankList'); if (!ol || !rankRows.length) return;
  const uid = myUid();
  ol.innerHTML = '';
  rankRows.forEach((r, i) => {
    const li = document.createElement('li'); if (r.id === uid) li.className = 'me';
    const n = document.createElement('span'); n.className = 'n'; n.textContent = i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1;
    const nm = document.createElement('span'); nm.textContent = `${examBadge(r.exam)}${r.nickname} (${r.number}번)`;
    const x = document.createElement('span'); x.className = 'x'; x.textContent = (r.xp || 0).toLocaleString();
    li.append(n, nm, x); ol.appendChild(li);
  });
}

/* ---------- 도감 ---------- */
function renderDeck() {
  stopStage();
  app.innerHTML = `<section class="game">
    <div class="ghead"><h2>🃏 마법 카드 도감 (${progress.cards.length}/50)</h2><button class="btn ghost" id="back">탑 지도로</button></div>
    <p class="muted">카드를 누르면 한자의 이야기가 나와요. 마법진 그리기에서 직접 써 본 카드는 반짝여요.</p>
    ${TOWERS.map(t => `<h3 style="margin:14px 0 8px;color:var(--gold2)">${esc(t.name)}</h3><div class="deck">${groupOf(t.id).map(h => {
      const has = progress.cards.includes(h.c), sh = progress.shiny.includes(h.c);
      return `<button class="card${has ? '' : ' none'}${sh ? ' shiny' : ''}" data-c="${h.c}"><span class="hz">${has ? h.c : '?'}</span><small>${has ? esc(hunEum(h)) : '봉인됨'}</small></button>`;
    }).join('')}</div>`).join('')}
  </section>`;
  $('#back').onclick = renderMap;
  app.querySelectorAll('.card').forEach(b => b.onclick = () => {
    const h = byC[b.dataset.c];
    if (!progress.cards.includes(h.c)) return toast('아직 봉인된 카드예요. 탑의 1단계에서 찾아보세요!');
    toast(`<b class="hz">${h.c}</b> ${esc(hunEum(h))}<br>${esc(h.origin)}`, 5000);
    speak(hunEum(h));
  });
}

/* ---------- 스테이지 공통 ---------- */
let cleanup = [];
function stopStage() { cleanup.forEach(f => { try { f(); } catch (e) {} }); cleanup = []; }
function head(t, s, extra = '') {
  const T = TW(t), S = STAGES.find(x => x.n === s);
  return `${replayBest !== undefined ? `<div class="replaytag">🔁 다시 하기 · ${replayBest != null ? `이 단계 최고 기록 ${replayBest}점! ` : ''}최고 기록을 넘으면 넘은 만큼 마력이 올라요</div>` : ''}<div class="ghead"><h2>${t === 8 ? '🌩️ 먹구름 탑 · 최종 결전' : `${S.icon} ${esc(T.name)} · ${s}단계 ${esc(S.name)}`}</h2>${extra}</div><div class="howto">${esc(S.how)}</div>`;
}
// 게임하는 동안에는 실시간 순위 연결을 잠시 끊어요 (Firebase 무료 사용량 아끼기). 지도로 돌아오면 다시 연결해요.
function pauseRanking() { if (unwatch) { unwatch(); unwatch = null; } if (unwatchHall) { unwatchHall(); unwatchHall = null; } }
async function startStage(t, s) {
  stopStage(); updateTop(); pauseRanking();
  replayBest = (progress.stars[`${t}-${s}`] || 0) > 0 ? ((progress.best || {})[`${t}-${s}`] ?? null) : undefined;
  if (!towerOpen(t)) { toast('🔒 선생님이 아직 열지 않은 탑이에요!', 2400); return renderMap(); }
  if (t < 8 && !(progress.seenTower && progress.seenTower[t])) await towerIntro(t);
  [stageFlash, stageMemory, stageSpell, stageDraw, stageFuse, stageBoss][s](t, s);
  scrollTo({ top: 0, behavior: 'smooth' });
}
function finish(t, s, stars, gained, newCards = [], extraMsg = '', gi = null) {
  stopStage();
  gi = gi || applyGain(t, s, gained);
  const k = `${t}-${s}`, prev = progress.stars[k] || 0;
  if (stars > prev) progress.stars[k] = stars;
  if (s === 5 && stars > 0) { if (!prev) progress.justUnlocked = t + 1; progress.towerCleared = Math.max(progress.towerCleared, t); }
  save(); flushNow();
  if (stars > 0) { sfx.win(); burst(innerWidth / 2, innerHeight / 3, 90); }
  const next = s < 5 ? [t, s + 1] : t < 7 ? [t + 1, 0] : null;
  const msg = stars === 0 ? '아쉬워요! 다시 도전하면 할 수 있어요.' : s === 5 ? (t < 7 ? `대장을 물리치고 탑을 되찾았어요! ${esc(TOWERS[t].name)}이 열렸어요!` : t === 7 ? '일곱 탑을 모두 되찾았어요! 그런데… 하늘이 점점 어두워져요!' : '까막눈 마법사를 물리치고 천자관을 구했어요! 👑') : '잘했어요! 다음 단계가 열렸어요.';
  app.innerHTML = `<section class="result panel">
    <h2 style="font-size:30px;color:var(--gold2)">${stars ? '마법 성공!' : '마력 부족…'}</h2>
    <div class="stars">${[1, 2, 3].map(i => `<span>${i <= stars ? '★' : '☆'}</span>`).join('')}</div>
    <p style="font-size:20px">${msg}</p>
    <p class="muted">${gi.first ? `이번 판 마력 +${gained}` : gi.delta > 0 ? `<b style="color:var(--gold2)">🎉 이 단계 최고 기록 경신! ${gi.prev != null ? gi.prev + ' → ' : ''}${gained}점 · 마력 +${gi.delta}</b>` : `이번 ${gained}점 · 이 단계 최고 기록 ${gi.best}점 (넘으면 넘은 만큼 마력이 올라요)`} · 지금 마력 ${progress.xp.toLocaleString()} · ${esc(rankName(progress.xp))}</p>
    ${extraMsg}
    ${newCards.length ? `<p>새로 모은 카드</p><div class="newcards">${newCards.map(c => `<div class="card shiny"><span class="hz">${c}</span><small>${esc(hunEum(byC[c]))}</small></div>`).join('')}</div>` : ''}
    <div class="row" style="justify-content:center;margin-top:10px">
      <button class="btn ghost" id="again">다시 하기</button>
      ${stars && s === 5 && progress.justUnlocked ? `<button class="btn" id="toMap2">${t < 7 ? '🏰 새 탑으로 ▶' : t === 7 ? '🌩️ 하늘이 이상해… ▶' : '👑 지도 보기'}</button>` : stars && next && stageOpen(...next) ? '<button class="btn" id="next">다음으로 ▶</button>' : ''}
      <button class="btn ghost" id="map">탑 지도</button>
    </div></section>`;
  $('#again').onclick = () => startStage(t, s);
  $('#map').onclick = renderMap;
  if ($('#next')) $('#next').onclick = () => startStage(...next);
  if ($('#toMap2')) $('#toMap2').onclick = renderMap;
  setTimeout(showPendingRank, 1200);
}

/* ---------- ⓪ 마법 카드 익히기 (플래시카드) ---------- */
function stageFlash(t, s) {
  const g = groupOf(t);
  let deck = shuffle(g), known = 0, firstKnown = 0, flipped = false, gained = 0, alive = true;
  const seen = new Set();
  cleanup.push(() => { alive = false; document.removeEventListener('keydown', onKey); });
  app.innerHTML = `<section class="game">${head(t, s, `<span class="combo" id="fk">외운 카드 0 / ${g.length}</span>`)}
    <div class="meter"><i id="fm" style="width:0"></i></div>
    <div class="flashwrap">
      <button class="fcard" id="fc" aria-label="카드 뒤집기"><div class="in"><div class="f1"></div><div class="f2"></div></div></button>
      <div class="muted center" id="left"></div>
      <div class="row" style="justify-content:center">
        <button class="btn ghost" id="no" disabled>🤔 아직 몰라요</button>
        <button class="btn" id="yes" disabled>😊 알아요</button>
      </div>
    </div></section>`;
  const fc = $('#fc');
  function show() {
    if (!alive) return;
    if (!deck.length) {
      const ratio = firstKnown / g.length;
      return finish(t, s, ratio >= .8 ? 3 : ratio >= .5 ? 2 : 1, gained, [], `<p class="muted">처음부터 알았던 카드 ${firstKnown}/${g.length}장 · 이제 모두 외웠어요!</p>`);
    }
    const h = deck[0]; flipped = false;
    fc.classList.remove('up');
    const Lr = learnedSet(t); const w = h.words.find(x => [...x[1]].every(c => !byC[c] || Lr.has(c))) || h.words[0];
    fc.querySelector('.f1').innerHTML = `<span class="hz">${h.c}</span><small>눌러서 뒤집기</small>`;
    fc.querySelector('.f2').innerHTML = `
      ${h.img ? `<img src="assets/cards/${String(h.img).padStart(2, '0')}.webp" alt="${esc(h.pw)}">` : `<span class="hz sm">${h.c}</span>`}
      <b>${esc(hunEum(h))}</b>
      <p>${esc(w[0])}(${esc(w[1])}) — ${esc(w[2])}</p>`;
    $('#yes').disabled = $('#no').disabled = true;
    $('#left').textContent = `남은 카드 ${deck.length}장${seen.has(h.c) ? ' · 다시 나온 카드예요!' : ''}`;
  }
  function flip() {
    if (flipped) { fc.classList.toggle('up'); return; }
    flipped = true; fc.classList.add('up'); sfx.flip(); speak(hunEum(deck[0]));
    $('#yes').disabled = $('#no').disabled = false;
  }
  function judge(ok) {
    if (!flipped) return;
    const h = deck.shift();
    if (ok) {
      known++; if (!seen.has(h.c)) firstKnown++;
      const gx = seen.has(h.c) ? 5 : 10; gained += gx; addXp(gx, fc);
      sfx.ok(); burst(...centerOf(fc), 24);
      $('#fk').textContent = `외운 카드 ${known} / ${g.length}`;
      $('#fm').style.width = (known / g.length * 100) + '%';
    } else {
      seen.add(h.c); sfx.flip();
      deck.splice(Math.min(2, deck.length), 0, h);   // 두 장 뒤에 다시 나와요
    }
    seen.add(h.c);
    fc.classList.add('out'); setTimeout(() => { fc.classList.remove('out'); show(); }, 260);
  }
  function onKey(e) { if (e.key === ' ') { e.preventDefault(); flip(); } else if (e.key === 'ArrowRight') judge(true); else if (e.key === 'ArrowLeft') judge(false); }
  fc.onclick = flip; $('#yes').onclick = () => judge(true); $('#no').onclick = () => judge(false);
  document.addEventListener('keydown', onKey);
  show();
}

/* ---------- ① 봉인된 카드 찾기 ---------- */
function stageMemory(t, s) {
  const chars = pick(groupOf(t), 6);
  const deck = shuffle(chars.flatMap(h => [{ id: h.c, kind: 'c', h }, { id: h.c, kind: 'p', h }]));
  let open = [], misses = 0, done = 0, gained = 0, lock = false; const fresh = [];
  app.innerHTML = `<section class="game">${head(t, s, '<span class="combo" id="mv">틀린 짝 0</span>')}
    <div class="mgrid">${deck.map((d, i) => `<button class="mcard" data-i="${i}" aria-label="카드 ${i + 1}"><div class="in"><div class="b">✦</div><div class="f">${
      d.kind === 'c' ? `<span class="hz">${d.h.c}</span>` : `<span class="t">${esc(hunEum(d.h))}</span>`
    }</div></div></button>`).join('')}</div></section>`;
  app.querySelectorAll('.mcard').forEach(b => b.onclick = async () => {
    const i = +b.dataset.i;
    if (lock || b.classList.contains('up') || b.classList.contains('done')) return;
    b.classList.add('up'); sfx.flip(); open.push(b);
    if (open.length < 2) return;
    lock = true;
    const [a, c] = open.map(x => deck[+x.dataset.i]);
    if (a.id === c.id && a.kind !== c.kind) {
      await sleep(350);
      open.forEach(x => { x.classList.remove('up'); x.classList.add('done'); });
      sfx.ok(); burst(...centerOf(b), 30); speak(hunEum(a.h));
      const g = 20; gained += g; addXp(g, b);
      if (collect(a.id)) fresh.push(a.id);
      toast(`<b class="hz">${a.h.c}</b> ${esc(hunEum(a.h))} — ${esc(a.h.origin)}`, 3800);
      done++;
      if (done === chars.length) { await sleep(900); return finish(t, s, misses <= 2 ? 3 : misses <= 5 ? 2 : 1, gained, fresh); }
    } else {
      misses++; $('#mv').textContent = `틀린 짝 ${misses}`;
      await sleep(250); open.forEach(x => x.classList.add('shake')); sfx.no();
      await sleep(650); open.forEach(x => x.classList.remove('up', 'shake'));
    }
    open = []; lock = false;
  });
}

/* ---------- ② 주문 외우기 ---------- */
const PAL = [
  ['#bfe6ff', '#7fb0f0', '#ffffff', '#9fd4ff'],            // 1~2콤보: 하늘빛
  ['#e6c8ff', '#c58cff', '#ffffff', '#a974ff'],            // 3~4콤보: 보랏빛
  ['#fff2b8', '#ffd977', '#f2c14e', '#ff9f6b', '#ffffff'], // 5~9콤보: 금빛
  ['#ff6b6b', '#ffb36b', '#ffe39a', '#5fd39b', '#7fb0f0', '#c58cff', '#ffffff'], // 10+: 무지개
];
const palOf = c => PAL[c >= 10 ? 3 : c >= 5 ? 2 : c >= 3 ? 1 : 0];
function stageSpell(t, s) {
  const g = groupOf(t), N = 12;
  const pool = g.length >= 4 ? g : groupOf(t).concat(learnedArr(t).map(c => byC[c]).filter(h => h.g !== g[0].g));
  const queue = []; while (queue.length < N) queue.push(...shuffle(g)); queue.length = N;
  let i = 0, hearts = 3, combo = 0, best = 0, right = 0, gained = 0, fever = 0, alive = true, raf = 0, timer = null, caught = 0;
  cleanup.push(() => { alive = false; cancelAnimationFrame(raf); clearTimeout(timer); });
  app.innerHTML = `<section class="game">${head(t, s, '<span class="hearts big" id="hearts">❤️❤️❤️</span>')}
    <div class="row" style="justify-content:space-between"><span class="combo" id="combo">콤보 0</span><span class="fever" id="fever"></span><span class="muted" id="cnt">1 / ${N}</span></div>
    <div class="hunt" id="hunt" style="--bg:url(${AU(`assets/ui/tower${t}.webp`)})">
      <div class="order" id="order"></div>
      <div class="tbar"><i id="tbar"></i></div>
      <div class="bubbles" id="bubbles"></div>
      <div class="jar" id="jar"><span>🫙</span><b id="jarN">0</b></div>
      <div class="flash" id="flash"></div>
    </div></section>`;
  const hunt = $('#hunt'), box = $('#bubbles'), jar = $('#jar');
  const setHearts = () => { $('#hearts').innerHTML = [0, 1, 2].map(k => `<span class="${k < hearts ? '' : 'broken'}">${k < hearts ? '❤️' : '💔'}</span>`).join(''); };
  setHearts();
  let bubbles = [];
  function round() {
    if (!alive) return;
    if (i >= N || hearts <= 0) {
      const stars = hearts <= 0 ? 0 : right >= 11 ? 3 : right >= 9 ? 2 : 1;
      return finish(t, s, stars, gained, [], `<p class="muted">잡은 정령 ${right}/${N} · 최고 콤보 ${best}</p>`);
    }
    const h = queue[i], n = Math.min(pool.length, 3 + Math.floor(i / 3));
    $('#cnt').textContent = `${i + 1} / ${N}`;
    const set = shuffle([h, ...pick(pool.filter(x => x.c !== h.c), n - 1)]);
    const o = $('#order'); o.innerHTML = `<small>이 주문의 정령을 잡아라!</small><b>${esc(hunEum(h))}</b>`;
    o.classList.remove('pop'); void o.offsetWidth; o.classList.add('pop');
    speak(hunEum(h)); if (location.search.includes('test')) window.__ans = h.c;
    const W = box.clientWidth, H = box.clientHeight, R = Math.max(38, Math.min(52, W / 12));
    const speed = (1.2 + i * .12 + Math.min(combo, 8) * .1) * (fever > 0 ? 1.15 : 1);
    box.innerHTML = '';
    bubbles = set.map((x, k) => {
      const el = document.createElement('button'); el.className = 'bubble' + (fever > 0 ? ' rainbow' : '');
      el.innerHTML = `<span class="hz">${x.c}</span>`; el.style.width = el.style.height = R * 2 + 'px';
      el.setAttribute('aria-label', x.c);
      const a = Math.random() * Math.PI * 2;
      const b = { el, h: x, x: R + Math.random() * (W - 2 * R), y: R + Math.random() * (H - 2 * R), vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: R, live: true };
      el.onclick = () => tap(b, h);
      box.appendChild(el); return b;
    });
    const limit = Math.max(5000, 8500 - i * 200), t0 = performance.now();
    let last = t0;
    const loop = now => {
      if (!alive) return;
      const dt = Math.min(2, (now - last) / 16.7); last = now;
      for (const b of bubbles) {
        if (!b.live) continue;
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); } if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx); }
        if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); } if (b.y > H - b.r) { b.y = H - b.r; b.vy = -Math.abs(b.vy); }
        b.el.style.transform = `translate(${b.x - b.r}px,${b.y - b.r}px)`;
      }
      const k = Math.min(1, (now - t0) / limit); $('#tbar').style.width = (100 - k * 100) + '%';
      hunt.classList.toggle('danger', k > .75);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    clearTimeout(timer);
    timer = setTimeout(() => miss(null, h, '시간이 다 됐어요!'), limit);
  }
  let busy = false;
  async function tap(b, h) {
    if (busy || !b.live || !alive) return;
    if (b.h.c !== h.c) return miss(b, h);
    busy = true; clearTimeout(timer);
    right++; combo++; best = Math.max(best, combo); caught++;
    if (combo % 5 === 0) { fever = 5; banner(hunt, '🌈 피버 타임!', 'fever', 1200); sfx.win(); flash('#ffffff', .6); }
    const pal = fever > 0 ? PAL[3] : palOf(combo);
    b.live = false; cancelAnimationFrame(raf);
    sfx.ok(); if (combo >= 3) sfx.combo(combo);
    const [bx, by] = centerOf(b.el); burst(bx, by, 36, pal);
    { const mc = magicCircle(bx, by, { tier: tierOf(progress.xp), size: b.r * 3.2, runes: learnedArr(t) }); play('magic', { vol: .45, rate: 1.2 }); setTimeout(() => mc.out(), 520); }
    // 병으로 빨려 들어가기
    const hr = box.getBoundingClientRect(), jr = jar.getBoundingClientRect();
    const tx = jr.left + jr.width / 2 - hr.left - b.r, ty = jr.top + jr.height / 2 - hr.top - b.r;
    b.el.classList.add('caught');
    b.el.animate([{ transform: b.el.style.transform }, { transform: `translate(${tx}px,${ty}px) scale(.2) rotate(360deg)`, opacity: .4 }], { duration: 480, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' });
    bubbles.forEach(x => { if (x !== b) x.el.classList.add('fade'); });
    const steps = 8; for (let k = 0; k < steps; k++) setTimeout(() => sparkle(bx + (jr.left + jr.width / 2 - bx) * k / steps, by + (jr.top - by) * k / steps, pal, 5, 1.5), k * 55);
    await sleep(480);
    jar.classList.remove('gulp'); void jar.offsetWidth; jar.classList.add('gulp'); $('#jarN').textContent = caught;
    burst(...centerOf(jar), 24, pal);
    let gx = 10 + Math.min(combo, 10) * 2; if (fever > 0) { gx *= 2; fever--; }
    gained += gx; addXp(gx, jar);
    updateCombo(); save();
    await sleep(450); busy = false; i++; round();
  }
  async function miss(b, h, why) {
    if (busy || !alive) return;
    busy = true; clearTimeout(timer); cancelAnimationFrame(raf);
    hearts--; combo = 0; fever = 0; addWrong(h.c); setHearts(); updateCombo();
    sfx.no(); shake(hunt, 10); flash('#ff3b3b', .35);
    if (b) { b.live = false; b.el.classList.add('wrongpop'); }
    const ans = bubbles.find(x => x.h.c === h.c); if (ans) ans.el.classList.add('reveal');
    toast(`${why ? esc(why) + ' ' : ''}"${esc(hunEum(h))}"의 한자는 <b class="hz">${h.c}</b>예요!`, 2400);
    save();
    await sleep(1600); busy = false; i++; round();
  }
  function updateCombo() {
    const cb = $('#combo'); cb.textContent = combo ? `콤보 ${combo}${fever > 0 ? ' 🌈' : combo >= 3 ? ' 🔥' : ''}` : '콤보 0';
    cb.classList.remove('pump'); void cb.offsetWidth; if (combo) cb.classList.add('pump');
    $('#fever').textContent = fever > 0 ? `🌈 피버! 마력 2배 (${fever})` : combo >= 2 ? `피버까지 ${5 - combo % 5}연속` : '';
  }
  setTimeout(round, 300);
}
function ring(field, sp, color, delay) {
  setTimeout(() => {
    const r = document.createElement('div'); r.className = 'shock';
    r.style.left = sp.style.left; r.style.top = (parseFloat(sp.style.top) + 55) + 'px'; r.style.borderColor = color; r.style.boxShadow = `0 0 24px ${color}`;
    field.appendChild(r); setTimeout(() => r.remove(), 700);
  }, delay);
}
function spellText(field, sp, text, color) {
  const d = document.createElement('div'); d.className = 'spelltext'; d.textContent = text;
  d.style.left = sp.style.left; d.style.top = Math.max(10, parseFloat(sp.style.top) - 30) + 'px'; d.style.setProperty('--tc', color);
  field.appendChild(d); setTimeout(() => d.remove(), 1100);
}
function flash(color, a) { const f = $('#flash'); if (!f) return; f.style.background = color; f.animate([{ opacity: a }, { opacity: 0 }], { duration: 380, easing: 'ease-out' }); }
function shake(el, px) { quake(el, Math.min(1, px / 26)); }

/* ---------- ③ 마법진 그리기 ---------- */
let strokeData = null;
async function getStrokes() {
  if (!strokeData) strokeData = await fetch('data/strokes.json').then(r => r.json());
  return strokeData;
}
async function stageDraw(t, s) {
  const S = await getStrokes();
  const g = groupOf(t);
  const notShiny = g.filter(h => !progress.shiny.includes(h.c));
  const list = (notShiny.length >= 4 ? pick(notShiny, 4) : [...shuffle(notShiny), ...pick(g.filter(h => progress.shiny.includes(h.c)), 4 - notShiny.length)]);
  let idx = 0, totalMiss = 0, gained = 0, writer = null, alive = true; const fresh = [];
  cleanup.push(() => { alive = false; if (writer) try { writer.cancelQuiz(); } catch (e) {} });
  const size = Math.min(320, innerWidth - 90);
  app.innerHTML = `<section class="game">${head(t, s)}
    <div class="circlewrap">
      <div class="circle" id="circle"><div class="pad" style="width:${size}px;height:${size}px">
        <svg class="g" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M50 0V100M0 50H100M0 0L100 100M100 0L0 100" stroke="#e8b4ac" stroke-width=".6" stroke-dasharray="2 2" fill="none"/></svg>
        <div id="pad"></div></div></div>
      <div>
        <div class="dots" id="dots">${list.map(h => `<span>${h.c}</span>`).join('')}</div>
        <h3 id="hun" style="font-size:30px;margin:14px 0 4px;color:var(--gold2)"></h3>
        <div class="muted" id="info"></div>
        <div class="meter" style="margin:12px 0 6px"><i id="sm" style="width:0"></i></div>
        <div class="msg" id="msg"></div>
        <div class="row" style="margin-top:10px"><button class="btn ghost" id="anim">획순 보기</button><button class="btn ghost" id="redo">다시 쓰기</button></div>
      </div>
    </div></section>`;
  function setMsg(t2, cls) { const m = $('#msg'); m.textContent = t2; m.className = 'msg' + (cls ? ' ' + cls : ''); }
  function begin() {
    if (!alive) return;
    if (idx >= list.length) {
      const avg = totalMiss / list.length;
      return finish(t, s, avg <= .5 ? 3 : avg <= 1.5 ? 2 : 1, gained, fresh, `<p class="muted">틀린 획 합계 ${totalMiss}번</p>`);
    }
    const h = list[idx]; let miss = 0;
    document.querySelectorAll('#dots span').forEach((d, j) => { d.className = j < idx ? 'ok' : j === idx ? 'now' : ''; });
    $('#hun').textContent = `${hunEum(h)}`; $('#info').textContent = `총 ${h.n}획 · ${idx + 1}번째 마법진 / ${list.length}`;
    $('#sm').style.width = '0';
    setMsg('흐린 글자 위에 1번 획부터 써요. 획의 방향도 지켜요!');
    const pad = $('#pad'); pad.innerHTML = '';
    writer = HanziWriter.create(pad, h.c, {
      width: size, height: size, padding: Math.round(size * .07), charDataLoader: (c, ok) => ok(S[c]),
      showCharacter: false, showOutline: true, strokeColor: '#2a2533', outlineColor: '#e4ddcf', drawingColor: '#5b4fd1',
      drawingWidth: Math.max(14, size / 16), highlightColor: '#ff6b6b', showHintAfterMisses: 2, highlightOnComplete: true,
      strokeAnimationSpeed: 1.2, delayBetweenStrokes: 250,
    });
    writer.quiz({
      onCorrectStroke: d => { $('#sm').style.width = ((d.strokeNum + 1) / h.n * 100) + '%'; sfx.combo(d.strokeNum); if (d.strokesRemaining) setMsg(`좋아요! ${d.strokeNum + 2}번째 획!`, 'good'); },
      onMistake: d => { miss++; sfx.no(); setMsg(d.mistakesOnStroke >= 2 ? '깜빡이는 획을 따라 써요.' : `${d.strokeNum + 1}번째 획이 아니에요. 획순과 방향을 확인해요.`, 'bad'); },
      onComplete: async () => {
        totalMiss += miss;
        const gx = Math.max(10, 30 - miss * 4); gained += gx; addXp(gx, $('#circle'));
        if (!progress.shiny.includes(h.c)) { progress.shiny.push(h.c); fresh.push(h.c); }
        collect(h.c); save();
        $('#circle').classList.add('glow'); sfx.ok(); speak(hunEum(h));
        { const el = $('#circle'), r = el.getBoundingClientRect(), [cx, cy] = centerOf(el), tr = tierOf(progress.xp);
          const mc = magicCircle(cx, cy, { tier: tr, size: r.width * 1.25, runes: learnedArr(t) });
          play('circle', { vol: .6 }); chantText(cx, r.top + 10, `${hunEum(h)}!`, TIERS[tr].colors[0]);
          spriteBurst(cx, cy, { n: 24, colors: TIERS[tr].colors, tex: ['star_06', 'star_08'], speed: 1.6 }); burst(cx, cy, 40, TIERS[tr].colors);
          setTimeout(() => mc.out(), 1200); }
        setMsg(miss === 0 ? '완벽한 마법진! ✨' : `마법진 완성! (틀린 획 ${miss}번)`, 'good');
        await sleep(1400); $('#circle').classList.remove('glow'); idx++; begin();
      },
    });
  }
  $('#anim').onclick = () => { if (!writer) return; writer.cancelQuiz(); setMsg('획순을 잘 보세요.'); writer.showCharacter(); writer.animateCharacter({ onComplete: () => setTimeout(begin, 600) }); };
  $('#redo').onclick = () => begin();
  begin();
}

/* ---------- ④ 합체 마법 ---------- */
const TRAPS = { '六月': '六月은 "육월"이 아니라 "유월"로 읽어요!', '十月': '十月은 "십월"이 아니라 "시월"로 읽어요!' };
// t번째 탑까지 배운 한자
const learnedSet = t => new Set(TOWERS.slice(0, t).flatMap(x => groupOf(x.id).map(h => h.c)));
const learnedArr = t => [...learnedSet(t)];
// t번째 탑의 낱말: 이 탑의 한자가 들어 있고, 50자 중 나머지 한자도 모두 이미 배운 낱말만
const ALLWORDS = (() => { const seen = new Set(), out = []; for (const h of HANJA) for (const [k, hj, m] of h.words) {
  if (seen.has(hj) || ![...hj].every(isHanja) || [...hj].length !== [...k].length) continue; seen.add(hj); out.push({ k, hj, m }); } return out; })();
function wordsOf(t) {
  const L = learnedSet(t), G = new Set(groupOf(t).map(h => h.c));
  return ALLWORDS.filter(w => { const cs = [...w.hj]; return cs.some(c => G.has(c)) && cs.every(c => !byC[c] || L.has(c)); })
    .map(w => ({ ...w, src: [...w.hj].find(c => G.has(c)) }));
}
const wordsUpTo = t => TOWERS.slice(0, t).flatMap(x => wordsOf(x.id));
function stageFuse(t, s) {
  const words = pick(wordsOf(t), 6);
  const gChars = groupOf(t).map(h => h.c);
  let wi = 0, miss = 0, gained = 0, alive = true;
  cleanup.push(() => { alive = false; });
  app.innerHTML = `<section class="game">${head(t, s, '<span class="muted" id="wc"></span>')}<div class="panel fuse" id="fuse"></div></section>`;
  function next() {
    if (!alive) return;
    if (wi >= words.length) return finish(t, s, miss <= 1 ? 3 : miss <= 4 ? 2 : 1, gained, [], `<p class="muted">잘못 고른 카드 ${miss}번</p>`);
    const w = words[wi], hj = [...w.hj], kk = [...w.k];
    const blanks = hj.map((c, i) => byC[c] ? i : -1).filter(i => i >= 0);
    let bi = 0;
    const need = [...new Set(blanks.map(i => hj[i]))];
    const extra = pick([...gChars, ...pick(learnedArr(t), 6)].filter(c => !need.includes(c)), Math.max(3, 6 - need.length));
    const tiles = shuffle([...need, ...new Set(extra)]).slice(0, Math.max(need.length + 3, 6));
    $('#wc').textContent = `${wi + 1} / ${words.length}`;
    $('#fuse').innerHTML = `
      ${TRAPS[w.hj] ? '<div class="trap">🦋 변신 카드! 읽는 소리가 바뀌는 낱말이에요</div>' : ''}
      <div class="reading">${kk.map((s2, i) => blanks.includes(i) ? `<u>${esc(s2)}</u>` : esc(s2)).join('')}</div>
      <div class="muted">뜻: ${esc(w.m)}</div>
      <div class="word">${hj.map((c, i) => blanks.includes(i) ? `<div class="slot" data-i="${i}"></div>` : `<div class="slot fixed">${c}</div>`).join('')}</div>
      <div class="tiles">${tiles.map(c => `<button class="tile" data-c="${c}">${c}</button>`).join('')}</div>`;
    const markCur = () => document.querySelectorAll('.slot[data-i]').forEach(el => el.classList.toggle('cur', +el.dataset.i === blanks[bi]));
    markCur();
    document.querySelectorAll('.tile').forEach(b => b.onclick = async () => {
      if (bi >= blanks.length) return;
      const target = hj[blanks[bi]];
      if (b.dataset.c === target) {
        const slot = document.querySelector(`.slot[data-i="${blanks[bi]}"]`);
        slot.textContent = target; slot.classList.add('fill'); sfx.combo(bi + 1); bi++; markCur();
        if (bi === blanks.length) {
          const trap = !!TRAPS[w.hj], gx = trap ? 40 : 20; gained += gx;
          sfx.ok(); speak(w.k); burst(...centerOf($('#fuse')), 60); addXp(gx, $('#fuse'));
          toast(trap ? `🦋 ${esc(TRAPS[w.hj])}` : `✨ 합체 마법! <b class="hz">${esc(w.hj)}</b> = ${esc(w.k)} (${esc(w.m)})`, 3200);
          document.querySelectorAll('.tile').forEach(x => x.disabled = true);
          await sleep(1500); wi++; next();
        }
      } else {
        miss++; addWrong(target); sfx.no(); b.classList.remove('no'); void b.offsetWidth; b.classList.add('no');
        toast(`'${esc(kk[blanks[bi]])}' 소리가 나는 한자는 <b class="hz">${target}</b>(${esc(hunEum(byC[target]))})예요.`);
        save();
      }
    });
  }
  next();
}

/* ---------- ⑤ 부하 대장 대결 ---------- */
// 두 점 사이를 날아가는 마법탄 (field 기준 좌표)
function projectile(field, x0, y0, x1, y1, pal, ms = 320, size = 44) {
  return new Promise(res => {
    const orb = document.createElement('div'); orb.className = 'orb';
    orb.style.width = orb.style.height = size + 'px';
    orb.style.background = `radial-gradient(circle,#fff 0 30%,${pal[1]} 55%,transparent 72%)`;
    orb.style.boxShadow = `0 0 30px 10px ${pal[1]}`;
    field.appendChild(orb);
    const fr = field.getBoundingClientRect(), t0 = performance.now(), cx = (x0 + x1) / 2 + (Math.random() - .5) * 200;
    const step = now => {
      const k = Math.min(1, (now - t0) / ms), e = k * k * (3 - 2 * k);
      const x = (1 - e) ** 2 * x0 + 2 * (1 - e) * e * cx + e * e * x1;
      const y = (1 - e) ** 2 * y0 + 2 * (1 - e) * e * ((y0 + y1) / 2) + e * e * y1;
      orb.style.transform = `translate(${x - size / 2}px,${y - size / 2}px) scale(${1 + e * .5})`;
      sparkle(fr.left + x, fr.top + y, pal, 5, 2.2);
      if (k < 1) requestAnimationFrame(step); else { orb.remove(); res(); }
    };
    requestAnimationFrame(step);
  });
}
function popText(field, x, y, text, cls) {
  const d = document.createElement('div'); d.className = 'dmg ' + (cls || ''); d.textContent = text;
  d.style.left = x + 'px'; d.style.top = y + 'px'; field.appendChild(d); setTimeout(() => d.remove(), 1200);
}
function banner(field, text, cls, ms = 1300) {
  const d = document.createElement('div'); d.className = 'banner ' + (cls || ''); d.textContent = text;
  field.appendChild(d); setTimeout(() => d.remove(), ms);
}
function stageBoss(t, s) {
  const T = TW(t), g = groupOf(t), words = wordsOf(t), FIN = t === 8;
  if (FIN) ['boss8b', 'boss8c'].forEach(n => { const im = new Image(); im.src = `assets/ui/${n}.webp`; });   // 변신 그림 미리 불러오기
  const HPMAX = FIN ? 50 : 20, HMAX = FIN ? 5 : 3; let hp = HPMAX, hearts = HMAX, phase = 1, combo = 0, best = 0, gained = 0, alive = true, fever = 0, enraged = false, timer = null, raf = 0;
  cleanup.push(() => { alive = false; clearTimeout(timer); cancelAnimationFrame(raf); document.querySelectorAll('.cine').forEach(x => x.remove()); });
  const weighted = () => { const pool = []; g.forEach(h => { const w = 1 + Math.min(4, progress.wrong[h.c] || 0); for (let k = 0; k < w; k++) pool.push(h); }); return pool[Math.floor(Math.random() * pool.length)]; };
  app.innerHTML = `<section class="game bossgame">${head(t, s, '<span class="hearts big" id="hearts">❤️❤️❤️</span>')}
    <div class="battle" id="battle" style="--bg:url(${AU(`assets/ui/tower${t}.webp`)})">
      <div class="bfield" id="bf"></div>
      <div class="bossarea">
        <div class="bossname">${esc(T.boss)} <span id="phase"></span></div>
        <div class="hp big"><i id="hp" style="width:100%"></i><b id="hpt">${HPMAX} / ${HPMAX}</b></div>
        <div class="boss2" id="boss" style="background-image:url(assets/ui/boss${t}.webp)" role="img" aria-label="${esc(T.boss)}"></div>
        <div class="charge"><i id="charge"></i><span>공격 준비</span></div>
      </div>
      <div class="hero"><div class="herowand" id="wand2" style="background-image:url(assets/ui/${TIERS[tierOf(progress.xp)].img}.webp);--g:${TIERS[tierOf(progress.xp)].glow}"></div></div>
      <div class="flash" id="flash"></div>
    </div>
    <div class="row" style="justify-content:space-between"><span class="combo" id="combo">콤보 0</span><span class="fever" id="fever"></span></div>
    <div class="qpanel"><div class="q" id="q"></div><div class="choices" id="choices"></div></div>
  </section>`;
  const battle = $('#battle'), bf = $('#bf'), boss = $('#boss'), wand = $('#wand2');
  const posOf = el => { const a = bf.getBoundingClientRect(), r = el.getBoundingClientRect(); return [r.left + r.width / 2 - a.left, r.top + r.height / 2 - a.top]; };
  const setHearts = () => { $('#hearts').innerHTML = Array.from({ length: HMAX }, (_, k) => k).map(k => `<span class="${k < hearts ? '' : 'broken'}">${k < hearts ? '❤️' : '💔'}</span>`).join(''); };
  setHearts();
  function makeQ() {
    const h = weighted(), r4 = Math.floor(Math.random() * 4), rr = Math.random();
    const type = !FIN ? r4 : phase === 1 ? (rr < .5 ? 0 : 1) : phase === 2 ? (rr < .7 ? 2 : rr < .85 ? 0 : 1) : (rr < .7 ? 3 : 2);
    const others = n => pick((g.length >= 4 ? g : HANJA).filter(x => x.c !== h.c), n);
    if (type === 0) return { h, q: `<span class="big">${h.c}</span>이 한자의 주문(훈음)은?`, ans: hunEum(h), opts: shuffle([hunEum(h), ...others(3).map(hunEum)]), hz: false };
    if (type === 1) return { h, q: `"${esc(hunEum(h))}"의 한자는?`, ans: h.c, opts: shuffle([h.c, ...others(3).map(x => x.c)]), hz: true };
    const ws = words.filter(w => [...w.hj].includes(h.c)); const w = ws.length ? ws[Math.floor(Math.random() * ws.length)] : pick(words, 1)[0];
    if (type === 2) {
      const L = [...w.k].length; const wrongs = pick(wordsUpTo(t).filter(x => [...x.k].length === L && x.k !== w.k).map(x => x.k), 8);
      const traps = w.hj === '六月' ? ['육월'] : w.hj === '十月' ? ['십월'] : [];
      return { h: byC[w.src], q: `<span class="big">${w.hj}</span>바르게 읽은 것은?`, ans: w.k, opts: shuffle([w.k, ...[...new Set([...traps, ...wrongs])].slice(0, 3)]), hz: false };
    }
    const hj = [...w.hj]; const bi = hj.findIndex(c => byC[c]); const c = hj[bi];
    const shown = hj.map((x, i) => i === bi ? '□' : x).join('');
    return { h: byC[c], q: `${esc(w.k)} (${esc(w.m)})<span class="big">${shown}</span>□에 들어갈 한자는?`, ans: c, opts: shuffle([c, ...pick((g.length >= 4 ? g.map(x => x.c) : learnedArr(t)).filter(x => !hj.includes(x)), 3)]), hz: true };
  }
  function setPhase() {
    battle.classList.toggle('enraged', enraged); battle.classList.toggle('fevering', fever > 0);
    if (!FIN) $('#phase').textContent = enraged ? '🔥 분노 모드' : ''; else if (phase === 1) $('#phase').textContent = '🌩️ 1단계 · 훈음 대결';
    $('#fever').textContent = fever > 0 ? `🌈 피버 타임! 남은 공격 ${fever}` : combo >= 3 ? `피버까지 ${5 - combo}연속!` : '';
  }
  async function intro() {
    boss.style.visibility = 'hidden';
    const c = document.createElement('div'); c.className = 'cine';
    c.innerHTML = `<div class="cbg"></div><div class="csil" style="background-image:url(assets/ui/boss${t}.webp)"></div>
      <div class="ctext"><small>${FIN ? '회오리바람을 일으킨 범인' : `나쁜 마법사의 부하 · ${esc(T.name)} 대장`}</small><b>${esc(T.boss)}</b></div>
      <div class="cbubble"></div><div class="cskip">화면을 누르면 건너뛰어요</div>`;
    document.body.appendChild(c);
    let skipped = false; c.onclick = () => { skipped = true; };
    const wait = async ms => { const e = performance.now() + ms; while (performance.now() < e && !skipped && alive) await sleep(40); };
    const cx = innerWidth / 2, cy = innerHeight * .42;
    play('bell', { vol: .8 }); play('magic', { vol: .5, rate: .7 });
    const mc = magicCircle(cx, cy + Math.min(innerWidth, innerHeight) * .2, { parent: c, dark: true, flat: true, size: Math.min(innerWidth * .9, innerHeight * .8) });
    quake(document.body, .25);
    await wait(900);
    c.classList.add('rise'); play('roar', { vol: .9 }); quake(document.body, .6);
    sparks(cx, cy, 30, ['#ff6b6b', '#ffb3b3', '#fff'], { speed: 1.2 });
    await wait(1000);
    impactFrame('dark'); play('boom', { vol: .8 });
    c.classList.add('reveal'); shock(cx, cy, '#ffe39a', { width: 18, speed: 34 });
    spriteBurst(cx, cy, { n: 30, colors: ['#ffe39a', '#ff9f6b', '#fff'], tex: ['star_06', 'star_08'], speed: 2 });
    await wait(550);
    c.classList.add('named'); play('hit', { vol: .8 }); quake(document.body, .4);
    await wait(650);
    const bub = c.querySelector('.cbubble'); const line = TOWER_STORY[t].boss; c.classList.add('talk');
    for (let k = 1; k <= line.length && !skipped && alive; k++) { bub.textContent = line.slice(0, k); if (k % 3 === 0) play('gem', { vol: .08, rate: .7 }); await sleep(42); }
    bub.textContent = line;
    await wait(1400);
    mc.out(); c.classList.add('out'); await sleep(450); c.remove();
    if (!alive) return;
    boss.style.visibility = ''; boss.classList.add('enter'); play('hit'); shake(battle, 12);
    banner(bf, '주문 대결 시작!', 'vs', 1200); await sleep(1100); ask();
  }
  async function villainPhase(n) {
    const lines = { 2: ['크윽! 제법이구나… 까마귀들아, 나와라!', '2단계 · 낱말 읽기'], 3: ['이것이 나의 진짜 힘이다! 까막눈 마법!', '3단계 · 빈칸 한자'] }[n];
    const [bx, by] = centerOf(boss);
    const dc = darkCircle(bx, by); play('roar'); quake(battle, .8); impactFrame('red');
    boss.classList.remove('ph2', 'ph3'); boss.classList.add('ph' + n);
    boss.style.backgroundImage = `url(assets/ui/boss8${n === 2 ? 'b' : 'c'}.webp)`;   // 변신 그림
    spriteBurst(bx, by, { n: 30, colors: ['#8a5cff', '#2a1838', '#c58cff', '#000000'], tex: ['twirl_02', 'spark_02', 'scorch_02'], speed: 1.8 });
    const say = document.createElement('div'); say.className = 'bosssay villain'; say.textContent = lines[0]; bf.appendChild(say);
    await sleep(1600); say.remove(); dc.out();
    banner(bf, lines[1], 'rage', 1300); $('#phase').textContent = '🌩️ ' + lines[1]; await sleep(1200);
    if (n === 3 && hearts < HMAX) {   // 마지막 단계: 교장 선생님이 하트 하나를 채워 줘요
      hearts++; setHearts(); play('powerup', { vol: .7 });
      banner(bf, '🦉 교장 선생님의 응원! 하트 +1', '', 1300); await sleep(1100);
    }
  }
  let card = null;
  async function throwCard(Q) {
    const face = Q.q.match(/<span class="big">(.*?)<\/span>/);
    card = document.createElement('div'); card.className = 'atkcard';
    card.innerHTML = `<span>${face ? face[1] : esc(Q.ans === Q.h.c ? hunEum(Q.h) : Q.h.c)}</span>`;
    if (!face) card.classList.add('txt');
    bf.appendChild(card);
    boss.classList.remove('attack'); void boss.offsetWidth; boss.classList.add('attack');
    const [x0, y0] = posOf(boss), W = bf.clientWidth, H = bf.clientHeight;
    const x1 = W / 2, y1 = H * .68;
    tone(300, .25, 'sawtooth', .05); tone(600, .2, 'triangle', .05, .1);
    await card.animate([{ transform: `translate(${x0}px,${y0}px) translate(-50%,-50%) scale(.2) rotateY(0deg) rotate(-30deg)`, opacity: 0 },
      { transform: `translate(${x1}px,${y1}px) translate(-50%,-50%) scale(1.15) rotateY(720deg) rotate(6deg)`, opacity: 1, offset: .8 },
      { transform: `translate(${x1}px,${y1}px) translate(-50%,-50%) scale(1) rotateY(720deg) rotate(0deg)`, opacity: 1 }],
      { duration: 700, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }).finished.catch(() => {});
    if (card) { card.classList.add('hover'); sparkle(...centerOf(card), ['#ff9f6b', '#ffe39a', '#fff'], 12, 3); }
  }
  async function ask() {
    if (!alive) return;
    if (hp <= 0) return victory();
    if (hearts <= 0) return finish(t, s, 0, gained, [], `<p class="muted">${esc(T.boss)}의 남은 체력 ${hp}/${HPMAX}</p>`);
    const Q = makeQ();
    if (location.search.includes('test')) window.__ans = Q.ans;
    $('#q').innerHTML = `<span class="muted">${FIN ? '까막눈 마법사가' : '대장이'} 한자 카드를 던진다!</span>`;
    $('#choices').innerHTML = '';
    await throwCard(Q);
    if (!alive) return;
    $('#q').innerHTML = Q.q;
    $('#choices').innerHTML = Q.opts.map(o => `<button class="choice spellcard${Q.hz ? ' hz' : ''}" data-a="${esc(o)}">${esc(o)}</button>`).join('');
    const limit = (FIN ? [9500, 9000, 7500][phase - 1] : enraged ? 7000 : 9500) - Math.min(combo, 6) * 150, t0 = performance.now();
    let done = false;
    const bar = $('#charge');
    const tick = now => {
      if (done || !alive) return;
      const k = Math.min(1, (now - t0) / limit); bar.style.width = (k * 100) + '%';
      battle.classList.toggle('danger', k > .75);
      if (k > .75 && Math.random() < .08) tone(220, .05, 'square', .04);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const resolve = async (btn) => {
      if (done || !alive) return; done = true; clearTimeout(timer); cancelAnimationFrame(raf); battle.classList.remove('danger');
      const elapsed = performance.now() - t0, ok = btn && btn.dataset.a === Q.ans;
      document.querySelectorAll('.choice').forEach(x => { x.disabled = true; if (x.dataset.a === Q.ans) x.classList.add('ok'); });
      if (ok) await heroAttack(elapsed / limit < .4, Q); else await bossAttack(btn, Q);
      bar.style.width = '0';
      save(); await sleep(ok ? 500 : 1300); ask();
    };
    document.querySelectorAll('.choice').forEach(b => b.onclick = () => { b.classList.add('chosen'); resolve(b); });
    timer = setTimeout(() => resolve(null), limit + 50);
  }
  async function heroAttack(fast, Q) {
    combo++; best = Math.max(best, combo);
    let dmg = 1, label = '';
    if (fast) { dmg *= 2; label = '크리티컬!'; }
    if (fever > 0) { dmg *= 2; fever--; label = label ? '피버 크리티컬!!' : '피버!'; }
    if (combo === 5 || (combo > 5 && combo % 5 === 0)) { fever = 5; banner(bf, '🌈 피버 타임!', 'fever', 1300); play('fever'); play('sparkle', { when: .2 }); flash('#ffffff', .7); }
    const power = dmg >= 4 ? 4 : dmg >= 2 ? 2 : 1, tier = tierOf(progress.xp);
    if (FIN) dmg = Math.min(dmg, 2);   // 최종 결전은 최소 25문제는 풀도록
    if (card) { const [cx, cy] = centerOf(card); card.getAnimations().forEach(a2 => a2.commitStyles && a2.commitStyles()); card.classList.add('shatter'); play('shatter', { vol: .7 }); shards(cx, cy, 22); const cc = card; card = null; setTimeout(() => cc.remove(), 500); }
    wand.classList.remove('cast'); void wand.offsetWidth; wand.classList.add('cast');
    const [wx, wy] = centerOf(wand), [bx, by] = centerOf(boss);
    const [x1, y1] = posOf(boss);
    await castSpell({
      from: [wx, wy - 40], to: [bx, by], tier, power, fast, shakeEl: battle, size: Math.min(240, battle.clientHeight * .5),
      spell: `${hunEum(Q.h)}!`, char: Q.h.c, runes: learnedArr(t),
      onHit: () => {
        hp = Math.max(0, hp - dmg);
        boss.classList.remove('hurt2'); void boss.offsetWidth; boss.classList.add('hurt2');
        play('bosshurt', { vol: .45, rate: 1 + Math.random() * .2 }); if (combo >= 3) sfx.combo(combo);
        popText(bf, x1 + (Math.random() - .5) * 80, y1 - 40, `-${dmg}`, dmg >= 4 ? 'mega' : dmg >= 2 ? 'crit' : '');
        if (label) popText(bf, x1, y1 - 100, label, 'label');
        $('#hp').style.width = (hp / HPMAX * 100) + '%'; $('#hpt').textContent = `${hp} / ${HPMAX}`;
      },
    });
    if (!alive) return;
    const gx = 15 + Math.min(combo, 8) * 2 + (fast ? 5 : 0); gained += gx; addXp(gx, boss);
    if (FIN) { const np = hp > 33 ? 1 : hp > 16 ? 2 : 3; if (np !== phase && hp > 0) { phase = np; await villainPhase(np); } }
    else if (!enraged && hp <= HPMAX / 2 && hp > 0) { enraged = true; banner(bf, '😡 대장이 분노했다!', 'rage', 1400); play('roar', { vol: .7, rate: 1.1 }); shake(battle, 14); }
    const cb = $('#combo'); cb.textContent = `콤보 ${combo}${fever > 0 ? ' 🌈' : combo >= 3 ? ' 🔥' : ''}`; cb.classList.remove('pump'); void cb.offsetWidth; cb.classList.add('pump');
    setPhase();
  }
  async function bossAttack(btn, Q) {
    if (btn) btn.classList.add('no');
    combo = 0; fever = 0; addWrong(Q.h.c); setPhase();
    $('#combo').textContent = '콤보 0';
    const [bx, by] = centerOf(boss); const dc = darkCircle(bx, by);
    boss.classList.remove('attack'); void boss.offsetWidth; boss.classList.add('attack');
    banner(bf, btn ? '반격이다!' : '늦었다! 공격이 날아온다!', 'hit', 1000);
    await sleep(350);
    const [x1, y1] = posOf(wand);
    if (card) {
      const cc = card; card = null; cc.classList.remove('hover'); play('shoot', { rate: .7, vol: .7 });
      await cc.animate([{ transform: getComputedStyle(cc).transform }, { transform: `translate(${x1}px,${y1 - 10}px) translate(-50%,-50%) scale(2.2) rotate(-20deg)`, opacity: .9 }], { duration: 320, easing: 'cubic-bezier(.6,0,.9,.4)', fill: 'forwards' }).finished.catch(() => {});
      cc.remove();
    } else { const [x0, y0] = posOf(boss); await projectile(bf, x0, y0, x1, y1 - 20, ['#ffb3b3', '#ff4d4d', '#ffffff'], 380, 54); }
    dc.out();
    if (!alive) return;
    const [wx, wy] = centerOf(wand); darkHit(wx, wy - 30, battle); screenCrack();
    hearts--; setHearts(); play('no', { vol: .6 });
    battle.classList.remove('ouch'); void battle.offsetWidth; battle.classList.add('ouch'); flash('#ff3b3b', .45);
    toast(`정답은 <b class="hz">${esc(Q.ans)}</b>예요. (${esc(Q.h.c)} ${esc(hunEum(Q.h))})`, 2600);
  }
  async function victory() {
    alive = false; clearTimeout(timer); cancelAnimationFrame(raf);
    const keep = cleanup; cleanup = [];
    const [bx, by] = centerOf(boss);
    await hitStop(380); impactFrame('ko');
    boss.classList.add('purify'); play('bossdie', { vol: .7 }); play('boom'); shake(battle, 16); flash('#ffffff', .9);
    const pal = TIERS[4].colors;
    for (let k = 0; k < 5; k++) setTimeout(() => { spriteBurst(bx + (Math.random() - .5) * 140, by + (Math.random() - .5) * 140, { n: 18, colors: pal, tex: ['star_06', 'star_08', 'star_09'], speed: 1.6 }); shock(bx, by, pal[k], { width: 14, speed: 26 }); }, k * 160);
    banner(bf, FIN ? '까막눈 마법사 격파!' : '대장 격파! 탑을 되찾았다!', 'win', 2200); play('win', { when: .3 });
    await sleep(1300);
    const say = document.createElement('div'); say.className = 'bosssay' + (FIN ? ' villain' : ''); say.textContent = BOSS_WIN[t]; bf.appendChild(say);
    play('sparkle', { vol: .6 });
    await sleep(1800);
    if (!FIN) {   // 탑 꼭대기 마법진이 다시 켜져요
      const n = barrierCount(t), cx0 = innerWidth / 2, cy0 = innerHeight * .4;
      const mc = magicCircle(cx0, cy0, { tier: 3, size: Math.min(innerWidth, innerHeight) * .6, char: groupOf(t)[0].c, runes: groupOf(t).map(h => h.c) });
      play('circle'); play('bell', { vol: .7, when: .2 }); play('sparkle', { vol: .6, when: .4 });
      spriteBurst(cx0, cy0, { n: 40, colors: [T.color, '#ffe39a', '#ffffff'], tex: ['star_06', 'star_08'], speed: 2 });
      shock(cx0, cy0, T.color, { width: 18, speed: 30 });
      cineBanner(`${T.name} 마법진이 다시 빛난다!`, `🛡️ 결계 ${n} / 7`, 2600);
      await sleep(2600); mc.out();
    }
    if (BOSS_HINT[t]) { say.classList.add('hint'); say.innerHTML = `<small class="hintlab">🔎 단서 발견! 대장이 깜빡 말해 버렸어요</small>「${esc(BOSS_HINT[t])}」`; play('page', { vol: .6 }); await sleep(t === 7 ? 3400 : 2800); }
    const chest = document.createElement('div'); chest.className = 'chest'; chest.textContent = '🎁'; bf.appendChild(chest);
    await sleep(700); chest.classList.add('open'); chest.textContent = '✨'; play('coin'); play('powerup', { vol: .6 });
    const bonus = 50 + hearts * 30 + best * 5; gained += bonus; addXp(bonus, chest);
    burst(...centerOf(chest), 120, ['#ffe39a', '#f2c14e', '#fff', '#ff9f6b']);
    popText(bf, ...posOf(chest), `보물 +${bonus} 마력!`, 'label');
    await sleep(1600);
    const gi = applyGain(t, s, gained); save();
    if (FIN && progress.towerCleared < 8) {
      await showPendingRank();   // 등급 상승은 임명식 전에
      await storyPlayer(ENDING, { name: profile.nickname, finalBtn: '임명식으로 ▶', music: 'ending' });
      const k = tierOf(progress.xp), old = progress.hall;
      // 기록 경신 판정: 반 명예의 전당 1위(다른 학생 기준)와 내 이전 기록
      const uid = myUid(), others = hallRows.filter(r => r.hall && r.id !== uid), top = others[0];
      const newXp = progress.xp, isTop = !top || newXp > (top.hall.xp || 0), isPB = old && newXp > old.xp;
      progress.hall = { xp: Math.max(newXp, old ? old.xp : 0), tier: TIERS[k].name, clears: (old ? old.clears : 0) + 1, at: Date.now() };
      save(); await crownCeremony();
      if (isTop && (profile.classCode || !old || isPB)) await legendCeremony(true, top, newXp);
      else if (isPB) await legendCeremony(false, { nickname: '나의 이전 기록', hall: old }, newXp);
    }
    const stars = FIN ? (hearts >= 4 ? 3 : hearts >= 2 ? 2 : 1) : hearts;
    cleanup = keep; finish(t, s, stars, gained, [], `<p class="muted">${esc(T.boss)}을(를) 물리치고 카드를 되찾았어요! 최고 콤보 ${best} · 보물상자 +${bonus}</p>`, gi);
  }
  intro();
}

/* ---------- 시작 ---------- */
addEventListener('pagehide', () => { flushNow(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushNow(); });
if (profile) { loadProgress(); updateTop(); enterGame(); if (profile.classCode) signInStudent(); }
else renderTitle();
