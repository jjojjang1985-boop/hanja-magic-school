// 천자관 한자 마법학교 — 학생용 게임
import { HANJA, TOWERS } from './data.js';
import { classExists, saveStudent, flushNow, watchRanking, myUid, signInStudent } from './fb.js';

/* ---------- 기본 도구 ---------- */
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, n) => shuffle(a).slice(0, n);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const byC = Object.fromEntries(HANJA.map(h => [h.c, h]));
const ALL = HANJA.map(h => h.c);
const hunEum = h => `${h.hun} ${h.eum}`;
const groupOf = t => HANJA.filter(h => h.g === TOWERS[t - 1].g);
const isHanja = ch => /[㐀-鿿豈-﫿]/.test(ch);
const store = {
  get(k, d) { try { const v = localStorage.getItem('hms-' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('hms-' + k, JSON.stringify(v)); } catch (e) {} },
};
const STAGES = [
  { n: 0, name: '카드 익히기', icon: '📖', how: '카드를 눌러 뒤집어 훈음을 확인하고, 알면 "알아요", 모르면 "아직 몰라요"를 눌러요. 모르는 카드는 다시 나와요.' },
  { n: 1, name: '봉인된 카드', icon: '🃏', how: '뒤집힌 카드를 두 장씩 열어 한자 카드와 훈음 카드를 짝지어요.' },
  { n: 2, name: '주문 외우기', icon: '🔮', how: '내려오는 정령의 한자를 보고 알맞은 주문(훈음)을 눌러 마법을 쏴요. 하트 3개!' },
  { n: 3, name: '마법진 그리기', icon: '✍️', how: '획순에 맞게 한 획씩 써서 마법진을 완성해요. 틀리면 깜빡이는 획을 따라 써요.' },
  { n: 4, name: '합체 마법', icon: '✨', how: '낱말의 빈칸에 들어갈 한자 카드를 순서대로 눌러 합체 마법을 완성해요.' },
  { n: 5, name: '탑의 수호자', icon: '🐉', how: '수호자와 주문 대결! 맞히면 공격, 틀리면 하트가 줄어요.' },
];
const RANKS = [[0, '견습 마법사'], [300, '초급 마법사'], [1000, '중급 마법사'], [2500, '상급 마법사'], [5000, '대마법사']];
const rankName = xp => RANKS.filter(r => xp >= r[0]).pop()[1];

/* ---------- 상태 ---------- */
let profile = store.get('profile', null);
let progress = null;
const progKey = () => profile ? `progress-${profile.classCode || 'solo'}-${profile.number}` : 'progress-none';
function loadProgress() {
  progress = Object.assign({ xp: 0, cards: [], shiny: [], stars: {}, wrong: {}, towerCleared: 0 }, store.get(progKey(), {}));
}
function save() {
  store.set(progKey(), progress);
  if (profile && profile.classCode) saveStudent(profile, progress);
  updateTop();
}
let soundOn = store.get('sound', true);

/* ---------- 소리 (파일 없이 만드는 효과음) ---------- */
let actx = null;
function tone(freq, dur = .12, type = 'sine', vol = .15, when = 0) {
  if (!soundOn) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime + when, o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + .02);
  } catch (e) {}
}
const sfx = {
  ok() { [660, 880, 1320].forEach((f, i) => tone(f, .14, 'triangle', .13, i * .07)); },
  no() { tone(200, .22, 'sawtooth', .08); tone(150, .25, 'sawtooth', .06, .08); },
  flip() { tone(520, .06, 'square', .05); },
  combo(n) { tone(500 + n * 60, .12, 'triangle', .12); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .25, 'triangle', .14, i * .12)); },
  hit() { tone(120, .2, 'square', .12); tone(90, .3, 'sine', .15, .05); },
};
function speak(text) {
  if (!soundOn || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'ko-KR'; u.rate = 1.05; u.pitch = 1.2;
    speechSynthesis.speak(u);
  } catch (e) {}
}

/* ---------- 연출 ---------- */
const fx = $('#fx'), fctx = fx.getContext('2d');
let parts = [], fxRun = false;
function burst(x, y, n = 40, colors = ['#ffe39a', '#f2c14e', '#c58cff', '#7fb0f0', '#fff']) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  fx.width = innerWidth * devicePixelRatio; fx.height = innerHeight * devicePixelRatio;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 3 + Math.random() * 7;
    parts.push({ x: x * devicePixelRatio, y: y * devicePixelRatio, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, life: 60 + Math.random() * 30, c: colors[i % colors.length], s: (3 + Math.random() * 5) * devicePixelRatio });
  }
  if (!fxRun) { fxRun = true; requestAnimationFrame(stepFx); }
}
function stepFx() {
  fctx.clearRect(0, 0, fx.width, fx.height);
  parts = parts.filter(p => p.life-- > 0);
  for (const p of parts) {
    p.x += p.vx * devicePixelRatio; p.y += p.vy * devicePixelRatio; p.vy += .25;
    fctx.globalAlpha = Math.min(1, p.life / 30); fctx.fillStyle = p.c;
    fctx.beginPath(); fctx.arc(p.x, p.y, p.s, 0, 7); fctx.fill();
  }
  if (parts.length) requestAnimationFrame(stepFx); else { fxRun = false; fctx.clearRect(0, 0, fx.width, fx.height); }
}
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
function addXp(n, el) { progress.xp += n; floatXp(el, n); save(); }
function addWrong(c) { progress.wrong[c] = (progress.wrong[c] || 0) + 1; }
function collect(c) { if (!progress.cards.includes(c)) { progress.cards.push(c); return true; } return false; }

/* ---------- 상단 바 ---------- */
function updateTop() {
  const bar = $('#topbar');
  bar.hidden = !profile;
  if (!profile) return;
  $('#meName').textContent = `${profile.nickname}`;
  $('#meRank').textContent = `${rankName(progress.xp)} · 카드 ${progress.cards.length}/50`;
  $('#xpVal').textContent = progress.xp.toLocaleString();
  $('#soundBtn').textContent = soundOn ? '🔊' : '🔇';
}
$('#homeBtn').onclick = () => { stopStage(); renderMap(); };
$('#soundBtn').onclick = () => { soundOn = !soundOn; store.set('sound', soundOn); updateTop(); if (soundOn) sfx.ok(); };

/* ---------- 시작: 입학 ---------- */
function renderTitle() {
  stopStage();
  $('#topbar').hidden = true;
  const last = store.get('lastJoin', {});
  app.innerHTML = `
  <section class="title">
    <div class="center">
      <div class="mascot" style="background-image:url(assets/ui/mascot.png)" role="img" aria-label="붓 꼬리 부엉이 마스코트"></div>
    </div>
    <div class="panel join">
      <div class="logo"><small>8급 한자 50자</small>천자관<br>한자 마법학교</div>
      <p class="muted">흩어진 한자 마법 카드 50장을 모아 대마법사가 되어 보세요!</p>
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
    loadProgress(); save(); sfx.win(); renderMap();
  };
  $('#soloBtn').onclick = () => {
    const nickname = $('#nick').value.trim() || '견습생';
    profile = { classCode: '', number: 0, nickname };
    store.set('profile', profile); loadProgress(); save(); renderMap();
  };
}

/* ---------- 탑 지도 ---------- */
let unwatch = null, rankRows = [];
function towerOpen(t) { return t === 1 || (progress.stars[`${t - 1}-5`] || 0) > 0; }
function stageOpen(t, s) { return towerOpen(t) && (s === 0 || (progress.stars[`${t}-${s - 1}`] || 0) > 0 || (progress.stars[`${t}-${s}`] || 0) > 0); }
const starStr = n => n ? '★'.repeat(n) + '☆'.repeat(3 - n) : '☆☆☆';
function renderMap() {
  stopStage(); updateTop();
  app.innerHTML = `
  <section class="mapwrap">
    <div class="towers">
      ${TOWERS.map(t => {
        const g = groupOf(t.id), open = towerOpen(t.id);
        return `<article class="tower${open ? '' : ' locked'}" style="border-color:${open ? t.color + '88' : ''}">
          <div class="bg" style="background-image:url(assets/ui/tower${t.id}.png)"></div>
          <div>
            <h3>${t.id}. ${esc(t.name)}</h3>
            <div class="chars">${g.map(h => h.c).join('')}</div>
            <div class="stages">${STAGES.map(s => {
              const k = `${t.id}-${s.n}`, st = progress.stars[k] || 0, op = stageOpen(t.id, s.n);
              return `<button class="stage${op ? ' open' : ''}${s.n === 5 ? ' bs' : ''}" data-t="${t.id}" data-s="${s.n}" ${op ? '' : 'disabled'} aria-label="${t.name} ${s.n}단계 ${s.name}">
                <b>${s.icon} ${s.n}</b><i>${starStr(st)}</i></button>`;
            }).join('')}</div>
          </div></article>`;
      }).join('')}
    </div>
    <aside class="side">
      <div class="panel rank"><h3>🏆 우리 반 마력 순위</h3><ol id="rankList"><li class="muted" style="display:block">${profile.classCode ? '불러오는 중…' : '혼자 연습 중이에요. 반 코드로 입학하면 순위가 보여요.'}</li></ol></div>
      <div class="panel"><h3 style="font-size:20px;margin-bottom:8px">🃏 마법 카드 도감</h3>
        <p class="muted" style="margin:0 0 10px">모은 카드 ${progress.cards.length}장 · 빛나는 카드 ${progress.shiny.length}장</p>
        <div class="row"><button class="btn ghost" id="deckBtn">도감 보기</button><button class="btn ghost" id="leaveBtn">학생 바꾸기</button></div>
      </div>
    </aside>
  </section>`;
  app.querySelectorAll('.stage[data-t]').forEach(b => b.onclick = () => startStage(+b.dataset.t, +b.dataset.s));
  $('#deckBtn').onclick = renderDeck;
  $('#leaveBtn').onclick = async () => { await flushNow(); profile = null; store.set('profile', null); if (unwatch) { unwatch(); unwatch = null; } renderTitle(); };
  startRanking();
}
async function startRanking() {
  if (!profile.classCode) return;
  if (!unwatch) unwatch = await watchRanking(profile.classCode, rows => { rankRows = rows; drawRanking(); });
  drawRanking();
}
function drawRanking() {
  const ol = $('#rankList'); if (!ol || !rankRows.length) return;
  const uid = myUid();
  ol.innerHTML = '';
  rankRows.forEach((r, i) => {
    const li = document.createElement('li'); if (r.id === uid) li.className = 'me';
    const n = document.createElement('span'); n.className = 'n'; n.textContent = i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1;
    const nm = document.createElement('span'); nm.textContent = `${r.nickname} (${r.number}번)`;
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
    toast(`<b class="hz">${h.c}</b> ${esc(hunEum(h))}${h.alt ? ' / ' + esc(h.alt) : ''}<br>${esc(h.origin)}`, 5000);
    speak(hunEum(h));
  });
}

/* ---------- 스테이지 공통 ---------- */
let cleanup = [];
function stopStage() { cleanup.forEach(f => { try { f(); } catch (e) {} }); cleanup = []; }
function head(t, s, extra = '') {
  const T = TOWERS[t - 1], S = STAGES.find(x => x.n === s);
  return `<div class="ghead"><h2>${S.icon} ${esc(T.name)} · ${s}단계 ${esc(S.name)}</h2>${extra}</div><div class="howto">${esc(S.how)}</div>`;
}
function startStage(t, s) {
  stopStage(); updateTop();
  [stageFlash, stageMemory, stageSpell, stageDraw, stageFuse, stageBoss][s](t, s);
  scrollTo({ top: 0, behavior: 'smooth' });
}
function finish(t, s, stars, gained, newCards = [], extraMsg = '') {
  stopStage();
  const k = `${t}-${s}`, prev = progress.stars[k] || 0;
  if (stars > prev) progress.stars[k] = stars;
  if (s === 5 && stars > 0) progress.towerCleared = Math.max(progress.towerCleared, t);
  save(); flushNow();
  if (stars > 0) { sfx.win(); burst(innerWidth / 2, innerHeight / 3, 90); }
  const next = s < 5 ? [t, s + 1] : t < 7 ? [t + 1, 0] : null;
  const msg = stars === 0 ? '아쉬워요! 다시 도전하면 할 수 있어요.' : s === 5 ? (t < 7 ? `수호자를 물리쳤어요! ${esc(TOWERS[t].name)}이 열렸어요!` : '일곱 탑을 모두 지켜냈어요! 진정한 대마법사!') : '잘했어요! 다음 단계가 열렸어요.';
  app.innerHTML = `<section class="result panel">
    <h2 style="font-size:30px;color:var(--gold2)">${stars ? '마법 성공!' : '마력 부족…'}</h2>
    <div class="stars">${[1, 2, 3].map(i => `<span>${i <= stars ? '★' : '☆'}</span>`).join('')}</div>
    <p style="font-size:20px">${msg}</p>
    <p class="muted">이번 판 마력 +${gained} · 지금 등급: ${esc(rankName(progress.xp))}</p>
    ${extraMsg}
    ${newCards.length ? `<p>새로 모은 카드</p><div class="newcards">${newCards.map(c => `<div class="card shiny"><span class="hz">${c}</span><small>${esc(hunEum(byC[c]))}</small></div>`).join('')}</div>` : ''}
    <div class="row" style="justify-content:center;margin-top:10px">
      <button class="btn ghost" id="again">다시 하기</button>
      ${stars && next && stageOpen(...next) ? '<button class="btn" id="next">다음으로 ▶</button>' : ''}
      <button class="btn ghost" id="map">탑 지도</button>
    </div></section>`;
  $('#again').onclick = () => startStage(t, s);
  $('#map').onclick = renderMap;
  if ($('#next')) $('#next').onclick = () => startStage(...next);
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
      <b>${esc(hunEum(h))}</b>${h.alt ? `<i>${esc(h.alt)}</i>` : ''}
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
// 꼬리 달린 불꽃 입자
function sparkle(x, y, colors, n = 6, spread = 2.5) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (fx.width !== innerWidth * devicePixelRatio) { fx.width = innerWidth * devicePixelRatio; fx.height = innerHeight * devicePixelRatio; }
  for (let i = 0; i < n; i++) parts.push({ x: x * devicePixelRatio, y: y * devicePixelRatio, vx: (Math.random() - .5) * spread, vy: (Math.random() - .5) * spread + 1, life: 25 + Math.random() * 20, c: colors[i % colors.length], s: (1.5 + Math.random() * 3) * devicePixelRatio });
  if (!fxRun) { fxRun = true; requestAnimationFrame(stepFx); }
}
function stageSpell(t, s) {
  const g = groupOf(t), N = 12;
  const queue = []; while (queue.length < N) queue.push(...shuffle(g)); queue.length = N;
  let i = 0, hearts = 3, combo = 0, best = 0, right = 0, gained = 0, timer = null, alive = true;
  cleanup.push(() => { alive = false; clearTimeout(timer); });
  app.innerHTML = `<section class="game">${head(t, s, '<span class="hearts" id="hearts">❤️❤️❤️</span>')}
    <div class="row" style="justify-content:space-between"><span class="combo" id="combo">콤보 0</span><span class="muted" id="cnt">1 / ${N}</span></div>
    <div class="meter mana"><i id="mana" style="width:0"></i><span>대마법까지</span></div>
    <div class="arena" id="arena" style="background-image:url(assets/ui/tower${t}.png)">
      <div class="field" id="field"></div>
      <div class="wand" id="wand"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="6 5"/><circle cx="50" cy="50" r="32" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M50 14 L81 68 L19 68 Z M50 86 L19 32 L81 32 Z" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></div>
      <div class="flash" id="flash"></div>
    </div>
    <div class="spells" id="spells"></div></section>`;
  const arena = $('#arena'), field = $('#field'), wand = $('#wand');
  const setTier = () => { const c = palOf(combo)[1]; wand.style.color = c; arena.style.setProperty('--glow', c); };
  setTier();
  function round() {
    if (!alive) return;
    if (i >= N || hearts <= 0) {
      const stars = hearts <= 0 ? 0 : right >= 11 ? 3 : right >= 9 ? 2 : 1;
      return finish(t, s, stars, gained, [], `<p class="muted">맞힌 주문 ${right}/${N} · 최고 콤보 ${best}</p>`);
    }
    const h = queue[i];
    $('#cnt').textContent = `${i + 1} / ${N}`;
    const others = pick((g.length >= 4 ? g : HANJA).filter(x => x.c !== h.c), 3);
    const opts = shuffle([h, ...others]);
    const lane = 20 + Math.random() * 60;
    field.innerHTML = `<div class="spirit" id="sp" style="left:${lane}%"><span class="hz">${h.c}</span></div>`;
    const sp = $('#sp'), H = arena.clientHeight - 190, dur = Math.max(4500, 8000 - combo * 250);
    requestAnimationFrame(() => { sp.style.transition = `top ${dur}ms linear`; sp.style.top = H + 'px'; });
    // 내려오는 정령 꼬리 반짝이
    const trail = setInterval(() => { if (!sp.isConnected || sp.classList.contains('hit')) return clearInterval(trail); const [x, y] = centerOf(sp); sparkle(x, y - 40, ['#ffe39a', '#fff'], 2, 1.2); }, 120);
    cleanup.push(() => clearInterval(trail));
    $('#spells').innerHTML = opts.map(o => `<button class="spell" data-c="${o.c}">${esc(hunEum(o))}</button>`).join('');
    let answered = false;
    const answer = async (btn) => {
      if (answered || !alive) return; answered = true; clearTimeout(timer); clearInterval(trail);
      const ok = btn && btn.dataset.c === h.c;
      document.querySelectorAll('.spell').forEach(b => { b.disabled = true; if (b.dataset.c === h.c) b.classList.add('ok'); });
      // 정령을 그 자리에 멈춤
      const top = getComputedStyle(sp).top; sp.style.transition = 'none'; sp.style.top = top;
      if (ok) {
        right++; combo++; best = Math.max(best, combo);
        const pal = palOf(combo); setTier();
        await castSpell(sp, pal);
        if (!alive) return;
        sp.classList.add('hit'); sfx.hit(); sfx.ok(); if (combo >= 3) sfx.combo(combo);
        speak(hunEum(h));
        const [x, y] = centerOf(sp);
        burst(x, y, 50 + combo * 4, pal);
        ring(field, sp, pal[1], 0); ring(field, sp, pal[0], 120);
        flash(pal[0], .35); shake(arena, combo >= 5 ? 10 : 6);
        spellText(field, sp, `${hunEum(h)}!`, pal[1]);
        const gx = 10 + Math.min(combo, 10) * 2; gained += gx; addXp(gx, sp);
        if (combo % 5 === 0) bigMagic(pal);
      } else {
        if (btn) btn.classList.add('no');
        hearts--; combo = 0; setTier(); addWrong(h.c);
        sp.classList.add('miss'); arena.classList.remove('hurt'); void arena.offsetWidth; arena.classList.add('hurt'); sfx.no();
        toast(`<b class="hz">${h.c}</b>의 주문은 "${esc(hunEum(h))}"예요!`);
      }
      $('#hearts').textContent = '❤️'.repeat(Math.max(0, hearts)) + '🤍'.repeat(3 - Math.max(0, hearts));
      const cb = $('#combo'); cb.textContent = combo ? `콤보 ${combo} ${combo >= 10 ? '🌈' : combo >= 5 ? '🔥' : combo >= 3 ? '✨' : ''}` : '콤보 0';
      cb.classList.remove('pump'); void cb.offsetWidth; if (combo) cb.classList.add('pump');
      $('#mana').style.width = (combo % 5) * 20 + '%';
      save();
      await sleep(ok ? 900 : 1500); i++; round();
    };
    document.querySelectorAll('.spell').forEach(b => b.onclick = () => answer(b));
    timer = setTimeout(() => answer(null), dur + 100);
  }
  // 바닥 마법진에서 정령까지 날아가는 마법 구슬
  function castSpell(sp, pal) {
    return new Promise(res => {
      const ar = arena.getBoundingClientRect(), w = wand.getBoundingClientRect(), s2 = sp.getBoundingClientRect();
      const x0 = w.left + w.width / 2 - ar.left, y0 = w.top + w.height / 2 - ar.top;
      const x1 = s2.left + s2.width / 2 - ar.left, y1 = s2.top + s2.height / 2 - ar.top;
      wand.classList.remove('cast'); void wand.offsetWidth; wand.classList.add('cast');
      const orb = document.createElement('div'); orb.className = 'orb';
      orb.style.background = `radial-gradient(circle,#fff 0 30%,${pal[1]} 55%,transparent 72%)`;
      orb.style.boxShadow = `0 0 30px 10px ${pal[1]}`;
      field.appendChild(orb);
      const T = 320, t0 = performance.now(), cx = (x0 + x1) / 2 + (Math.random() - .5) * 160;
      const step = now => {
        const k = Math.min(1, (now - t0) / T), e = k * k * (3 - 2 * k);
        const x = (1 - e) * (1 - e) * x0 + 2 * (1 - e) * e * cx + e * e * x1;
        const y = (1 - e) * (1 - e) * y0 + 2 * (1 - e) * e * (y0 + y1) / 2.2 + e * e * y1;
        orb.style.transform = `translate(${x - 22}px,${y - 22}px) scale(${1 + e * .4})`;
        sparkle(ar.left + x, ar.top + y, pal, 5, 2);
        if (k < 1 && alive) requestAnimationFrame(step); else { orb.remove(); res(); }
      };
      requestAnimationFrame(step);
    });
  }
  function bigMagic(pal) {
    toast(`🌟 ${combo}콤보! 대마법 발동! 보너스 +30`, 2200);
    gained += 30; addXp(30, arena); sfx.win();
    flash('#ffffff', .8);
    const ar = arena.getBoundingClientRect();
    for (let k = 0; k < 14; k++) setTimeout(() => {
      const m = document.createElement('div'); m.className = 'meteor';
      m.style.left = (Math.random() * 100) + '%'; m.style.background = `linear-gradient(${pal[k % pal.length]},transparent)`;
      field.appendChild(m); setTimeout(() => m.remove(), 900);
      burst(ar.left + Math.random() * ar.width, ar.top + ar.height * (.4 + Math.random() * .5), 18, PAL[3]);
    }, k * 70);
    const big = document.createElement('div'); big.className = 'bigspell'; big.textContent = '대마법 발동!';
    field.appendChild(big); setTimeout(() => big.remove(), 1400);
  }
  setTimeout(round, 400);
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
function shake(el, px) { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; el.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${-px}px,${px / 2}px)` }, { transform: `translate(${px}px,${-px / 2}px)` }, { transform: `translate(${-px / 2}px,0)` }, { transform: 'translate(0,0)' }], { duration: 320 }); }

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
        $('#circle').classList.add('glow'); sfx.ok(); speak(hunEum(h)); burst(...centerOf($('#circle')), 50);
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

/* ---------- ⑤ 탑의 수호자 ---------- */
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
  const T = TOWERS[t - 1], g = groupOf(t), words = wordsOf(t);
  const HPMAX = 20; let hp = HPMAX, hearts = 3, combo = 0, best = 0, gained = 0, alive = true, fever = 0, enraged = false, timer = null, raf = 0;
  cleanup.push(() => { alive = false; clearTimeout(timer); cancelAnimationFrame(raf); });
  const weighted = () => { const pool = []; g.forEach(h => { const w = 1 + Math.min(4, progress.wrong[h.c] || 0); for (let k = 0; k < w; k++) pool.push(h); }); return pool[Math.floor(Math.random() * pool.length)]; };
  app.innerHTML = `<section class="game bossgame">${head(t, s, '<span class="hearts big" id="hearts">❤️❤️❤️</span>')}
    <div class="battle" id="battle" style="--bg:url(assets/ui/tower${t}.png)">
      <div class="bfield" id="bf"></div>
      <div class="bossarea">
        <div class="bossname">${esc(T.boss)} <span id="phase"></span></div>
        <div class="hp big"><i id="hp" style="width:100%"></i><b id="hpt">${HPMAX} / ${HPMAX}</b></div>
        <div class="boss2" id="boss" style="background-image:url(assets/ui/boss${t}.png)" role="img" aria-label="${esc(T.boss)}"></div>
        <div class="charge"><i id="charge"></i><span>공격 준비</span></div>
      </div>
      <div class="hero"><div class="wand" id="wand2"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="6 5"/><circle cx="50" cy="50" r="32" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M50 14 L81 68 L19 68 Z M50 86 L19 32 L81 32 Z" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></div></div>
      <div class="flash" id="flash"></div>
    </div>
    <div class="row" style="justify-content:space-between"><span class="combo" id="combo">콤보 0</span><span class="fever" id="fever"></span></div>
    <div class="qpanel"><div class="q" id="q"></div><div class="choices" id="choices"></div></div>
  </section>`;
  const battle = $('#battle'), bf = $('#bf'), boss = $('#boss'), wand = $('#wand2');
  const posOf = el => { const a = bf.getBoundingClientRect(), r = el.getBoundingClientRect(); return [r.left + r.width / 2 - a.left, r.top + r.height / 2 - a.top]; };
  const setHearts = () => { $('#hearts').innerHTML = [0, 1, 2].map(k => `<span class="${k < hearts ? '' : 'broken'}">${k < hearts ? '❤️' : '💔'}</span>`).join(''); };
  setHearts();
  function makeQ() {
    const h = weighted(), type = Math.floor(Math.random() * 4);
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
    $('#phase').textContent = enraged ? '🔥 분노 모드' : '';
    $('#fever').textContent = fever > 0 ? `🌈 피버 타임! 남은 공격 ${fever}` : combo >= 3 ? `피버까지 ${5 - combo}연속!` : '';
    wand.style.color = fever > 0 ? '#ffe39a' : palOf(combo)[1];
  }
  async function intro() {
    banner(bf, 'VS', 'vs', 1500); sfx.hit(); shake(battle, 12);
    boss.classList.add('enter');
    await sleep(1600); if (!alive) return;
    banner(bf, `${T.boss} 등장!`, 'title', 1200); await sleep(1100); ask();
  }
  function ask() {
    if (!alive) return;
    if (hp <= 0) return victory();
    if (hearts <= 0) return finish(t, s, 0, gained, [], `<p class="muted">${esc(T.boss)}의 남은 체력 ${hp}/${HPMAX}</p>`);
    const Q = makeQ();
    if (location.search.includes('test')) window.__ans = Q.ans;
    $('#q').innerHTML = Q.q;
    $('#choices').innerHTML = Q.opts.map(o => `<button class="choice spellcard${Q.hz ? ' hz' : ''}" data-a="${esc(o)}">${esc(o)}</button>`).join('');
    const limit = (enraged ? 7000 : 9500) - Math.min(combo, 6) * 150, t0 = performance.now();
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
      if (ok) await heroAttack(elapsed / limit < .4); else await bossAttack(btn, Q);
      bar.style.width = '0';
      save(); await sleep(ok ? 500 : 1300); ask();
    };
    document.querySelectorAll('.choice').forEach(b => b.onclick = () => { b.classList.add('chosen'); resolve(b); });
    timer = setTimeout(() => resolve(null), limit + 50);
  }
  async function heroAttack(fast) {
    combo++; best = Math.max(best, combo);
    let dmg = 1, label = '';
    if (fast) { dmg *= 2; label = '크리티컬!'; }
    if (fever > 0) { dmg *= 2; fever--; label = label ? '피버 크리티컬!!' : '피버!'; }
    if (combo === 5 || (combo > 5 && combo % 5 === 0)) { fever = 5; banner(bf, '🌈 피버 타임!', 'fever', 1300); sfx.win(); flash('#ffffff', .7); }
    const pal = fever > 0 ? PAL[3] : palOf(combo);
    wand.classList.remove('cast'); void wand.offsetWidth; wand.classList.add('cast');
    const [x0, y0] = posOf(wand), [x1, y1] = posOf(boss);
    await projectile(bf, x0, y0, x1, y1, pal, fast ? 220 : 320, fast ? 56 : 44);
    if (!alive) return;
    hp = Math.max(0, hp - dmg);
    boss.classList.remove('hurt2'); void boss.offsetWidth; boss.classList.add('hurt2');
    sfx.hit(); sfx.ok(); if (combo >= 3) sfx.combo(combo);
    const [bx, by] = centerOf(boss); burst(bx, by, 40 + dmg * 20, pal);
    ring(bf, { style: { left: x1 + 'px', top: (y1 - 55) + 'px' } }, pal[1], 0);
    if (dmg >= 2) { ring(bf, { style: { left: x1 + 'px', top: (y1 - 55) + 'px' } }, pal[0], 120); flash(pal[0], .45); }
    shake(battle, 4 + dmg * 3);
    popText(bf, x1 + (Math.random() - .5) * 80, y1 - 40, `-${dmg}`, dmg >= 4 ? 'mega' : dmg >= 2 ? 'crit' : '');
    if (label) popText(bf, x1, y1 - 100, label, 'label');
    const gx = 15 + Math.min(combo, 8) * 2 + (fast ? 5 : 0); gained += gx; addXp(gx, boss);
    $('#hp').style.width = (hp / HPMAX * 100) + '%'; $('#hpt').textContent = `${hp} / ${HPMAX}`;
    if (!enraged && hp <= HPMAX / 2 && hp > 0) { enraged = true; banner(bf, '😡 수호자가 분노했다!', 'rage', 1400); sfx.no(); shake(battle, 14); }
    const cb = $('#combo'); cb.textContent = `콤보 ${combo}${fever > 0 ? ' 🌈' : combo >= 3 ? ' 🔥' : ''}`; cb.classList.remove('pump'); void cb.offsetWidth; cb.classList.add('pump');
    setPhase();
  }
  async function bossAttack(btn, Q) {
    if (btn) btn.classList.add('no');
    combo = 0; fever = 0; addWrong(Q.h.c); setPhase();
    $('#combo').textContent = '콤보 0';
    boss.classList.remove('attack'); void boss.offsetWidth; boss.classList.add('attack');
    banner(bf, btn ? '수호자의 반격!' : '늦었다! 수호자의 공격!', 'hit', 1000);
    const [x0, y0] = posOf(boss), [x1, y1] = posOf(wand);
    await projectile(bf, x0, y0, x1, y1 - 20, ['#ffb3b3', '#ff4d4d', '#ffffff'], 380, 54);
    if (!alive) return;
    hearts--; setHearts(); sfx.no(); tone(90, .4, 'sawtooth', .1);
    battle.classList.remove('ouch'); void battle.offsetWidth; battle.classList.add('ouch'); shake(battle, 14); flash('#ff3b3b', .45);
    toast(`정답은 <b class="hz">${esc(Q.ans)}</b>예요. (${esc(Q.h.c)} ${esc(hunEum(Q.h))})`, 2600);
  }
  async function victory() {
    alive = false; clearTimeout(timer); cancelAnimationFrame(raf);
    const keep = cleanup; cleanup = [];
    boss.classList.add('defeat'); sfx.hit(); shake(battle, 16); flash('#ffffff', .9);
    const [bx, by] = centerOf(boss);
    for (let k = 0; k < 6; k++) setTimeout(() => burst(bx + (Math.random() - .5) * 120, by + (Math.random() - .5) * 120, 60, PAL[3]), k * 150);
    banner(bf, '수호자 격파!', 'win', 2200); sfx.win();
    await sleep(1300);
    const chest = document.createElement('div'); chest.className = 'chest'; chest.textContent = '🎁'; bf.appendChild(chest);
    await sleep(700); chest.classList.add('open'); chest.textContent = '✨';
    const bonus = 50 + hearts * 30 + best * 5; gained += bonus; addXp(bonus, chest);
    burst(...centerOf(chest), 120, ['#ffe39a', '#f2c14e', '#fff', '#ff9f6b']);
    popText(bf, ...posOf(chest), `보물 +${bonus} 마력!`, 'label');
    await sleep(1500);
    cleanup = keep; finish(t, s, hearts, gained, [], `<p class="muted">${esc(T.boss)}을(를) 물리쳤어요! 최고 콤보 ${best} · 보물상자 +${bonus}</p>`);
  }
  intro();
}

/* ---------- 시작 ---------- */
addEventListener('pagehide', () => { flushNow(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushNow(); });
if (profile) { loadProgress(); updateTop(); renderMap(); if (profile.classCode) signInStudent(); }
else renderTitle();
