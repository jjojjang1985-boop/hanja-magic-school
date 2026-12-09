// 마법 연출·효과음·이야기·마법사 등급
import { sparks, spriteBurst, spriteAt, gather, quake, punch, hitStop, impactFrame, shock } from './fx.js?v=12100055';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- 효과음 (CC0: Kenney, rubberduck, JaggedStone) ---------- */
const SFX = ['charge', 'chant', 'circle', 'shoot', 'shootbig', 'hit', 'boom', 'shatter', 'ok', 'gem', 'gem2', 'no', 'roar', 'bosshurt', 'bossdie', 'bossatk', 'bell', 'win', 'rankup', 'page', 'sparkle', 'fever', 'crunch', 'coin', 'magic', 'powerup'];
let actx = null, master = null, soundOk = () => true;
const bufs = {};
export function setSoundGetter(fn) { soundOk = fn; }
export function audioCtx() { return actx; }
export function audioInit() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    master = actx.createGain(); master.gain.value = .9; master.connect(actx.destination);
    for (const n of SFX) fetch(`assets/sfx/${n}.mp3`).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => actx.decodeAudioData(b, ok, no))).then(buf => { bufs[n] = buf; }).catch(() => {});
  } catch (e) {}
}
export function play(name, o = {}) {
  if (!soundOk()) return;
  audioInit();
  const b = bufs[name]; if (!b || !actx) return;
  try {
    const src = actx.createBufferSource(), g = actx.createGain();
    src.buffer = b; src.playbackRate.value = o.rate || 1; g.gain.value = o.vol ?? 1;
    src.connect(g); g.connect(master); src.start(actx.currentTime + (o.when || 0));
  } catch (e) {}
}
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, audioInit, { once: true, capture: true }));

/* ---------- 배경음악 (HoliznaCC0, CC0) ---------- */
let bgm = null, bgmWant = null;
export function playBgm(name, vol = .45) {
  stopBgm(0); bgmWant = name;
  if (!soundOk()) return;
  const a = new Audio(`assets/bgm/${name}.mp3`); a.loop = true; a.volume = 0; bgm = a;
  const fadeIn = () => { let v = 0; const iv = setInterval(() => { if (bgm !== a) return clearInterval(iv); v = Math.min(vol, v + .03); a.volume = v; if (v >= vol) clearInterval(iv); }, 80); };
  a.play().then(fadeIn).catch(() => {   // 자동 재생이 막히면 첫 터치 때 시작
    const go = () => { if (bgm === a) a.play().then(fadeIn).catch(() => {}); };
    addEventListener('pointerdown', go, { once: true, capture: true });
  });
}
export function stopBgm(ms = 900) {
  const a = bgm; bgm = null; bgmWant = null; if (!a) return;
  if (!ms) { a.pause(); return; }
  const step = a.volume / (ms / 60); const iv = setInterval(() => { a.volume = Math.max(0, a.volume - step); if (a.volume <= 0.01) { clearInterval(iv); a.pause(); } }, 60);
}

/* ---------- 마법사 등급과 지팡이 ---------- */
export const TIERS = [
  { xp: 0, name: '견습 마법사', wand: '나무 지팡이', img: 'wand1', colors: ['#ffe39a', '#f2c14e', '#ffffff'], glow: '#f2c14e', perk: '기본 마법진' },
  { xp: 1200, name: '초급 마법사', wand: '하늘 리본 지팡이', img: 'wand2', colors: ['#bfe6ff', '#7fb0f0', '#ffffff'], glow: '#7fb0f0', perk: '마법진 두 겹 + 하늘빛 별 마법탄' },
  { xp: 2800, name: '중급 마법사', wand: '초승달 지팡이', img: 'wand3', colors: ['#e6c8ff', '#c58cff', '#ffffff'], glow: '#c58cff', perk: '한자 룬 고리가 도는 마법진' },
  { xp: 5000, name: '상급 마법사', wand: '황금 붓 지팡이', img: 'wand4', colors: ['#fff2b8', '#ffd977', '#f2c14e', '#ffffff'], glow: '#ffd977', perk: '황금 마법진 + 번쩍이는 십자 별빛' },
  { xp: 7500, name: '수석 마법사', wand: '무지개 별 지팡이', img: 'wand5', colors: ['#ff6b6b', '#ffb36b', '#ffe39a', '#5fd39b', '#7fb0f0', '#c58cff', '#ffffff'], glow: '#ffffff', perk: '무지개 마법진 + 무지개 혜성' },
  { xp: 9800, name: '대마법사', wand: '황금 용 지팡이', img: 'wand6', colors: ['#fff6d0', '#ffd24a', '#ffb020', '#9ff3ff', '#ffffff'], glow: '#ffd24a', perk: '한자 50자 룬이 도는 황금 마법진 + 황금 용 혜성' },
];
export const tierOf = xp => { let k = 0; TIERS.forEach((t, i) => { if (xp >= t.xp) k = i; }); return k; };

/* ---------- 마법진 (그림을 겹쳐 돌리는 DOM 마법진) ---------- */
let layer = null;
function L() { if (!layer || !layer.isConnected) { layer = document.createElement('div'); layer.id = 'mlayer'; document.body.appendChild(layer); } return layer; }
const FXURL = n => new URL(`assets/fx/${n}.webp`, document.baseURI).href;
const ring = (tex, color, cls, extra = '') => `<i class="mcl ${cls}" style="--m:url(${FXURL(tex)});background:${color};${extra}"></i>`;
function runeRing(chars, color) {
  const txt = (chars.join(' ') + ' ').repeat(Math.ceil(60 / Math.max(1, chars.length * 2)));
  return `<svg class="mcl rune" viewBox="0 0 200 200" aria-hidden="true"><defs><path id="rp" d="M100 100 m-78 0 a78 78 0 1 1 156 0 a78 78 0 1 1 -156 0"/></defs>
    <text fill="${color}" font-size="15" font-weight="900" letter-spacing="3"><textPath href="#rp">${esc(txt)}</textPath></text></svg>`;
}
// 대마법사: 8급 한자 50자가 모두 도는 바깥 룬 고리
const ALL50 = '一二三四五六七八九十萬日月火水木金土山東西南北中父母兄弟寸女人學校敎室先生門韓國民王軍外大小長白靑年';
function bigRuneRing(color) {
  return `<svg class="mcl rune big" viewBox="0 0 200 200" aria-hidden="true"><defs><path id="rp50" d="M100 100 m-92 0 a92 92 0 1 1 184 0 a92 92 0 1 1 -184 0"/></defs>
    <text fill="${color}" font-size="11.2" font-weight="900" letter-spacing=".1"><textPath href="#rp50">${ALL50}</textPath></text></svg>`;
}
// x, y: 화면 좌표. 돌려준 요소를 out()으로 사라지게 해요.
export function magicCircle(x, y, o = {}) {
  const tier = o.tier ?? 0, T = TIERS[tier], c = o.dark ? ['#ff5a5a', '#b02a4a', '#ff9f9f'] : T.colors, size = o.size || (170 + tier * 26);
  const d = document.createElement('div'); d.className = 'mc' + (o.dark ? ' dark' : '') + (o.flat ? ' flat' : '');
  d.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;--g:${o.dark ? '#ff3b3b' : T.glow}`;
  let h = ring('light_01', c[0], 'glow');
  h += ring('circle_02', c[1], 'r1');
  h += ring(o.dark ? 'magic_02' : 'magic_01', c[0], 'r2');
  if (tier >= 1 || o.dark) h += ring('magic_02', c[1], 'r3');
  if (tier >= 2 && !o.dark) h += runeRing(o.runes || ['一'], c[0]);
  if (tier >= 3 || o.dark) h += ring('magic_03', '#ffffff', 'r4');
  if (tier >= 3 && !o.dark) h += ring('circle_03', c[2] || c[0], 'r5');
  if (tier >= 4 && !o.dark) h += ring('circle_03', 'conic-gradient(#ff6b6b,#ffe39a,#5fd39b,#7fb0f0,#c58cff,#ff6b6b)', 'r6') + ring('twirl_02', '#ffffff', 'r7');
  if (tier >= 5 && !o.dark) h += ring('magic_04', '#ffd24a', 'r8') + bigRuneRing('#fff2b0') + ring('light_03', '#ffd24a', 'r9');
  if (o.char) h += `<b class="mcc" style="font-size:${Math.round(size * .3)}px">${esc(o.char)}</b>`;
  d.innerHTML = h;
  if (o.parent) o.parent.insertBefore(d, o.parent.children[1] || null); else L().appendChild(d);
  requestAnimationFrame(() => d.classList.add('in'));
  d.out = (ms = 450) => { d.classList.add('out'); setTimeout(() => d.remove(), ms); };
  return d;
}
// 주문 글자: 한 글자씩 빛나며 나타나요
export function chantText(x, y, text, color = '#ffe39a') {
  const d = document.createElement('div'); d.className = 'chant'; d.style.cssText = `left:${x}px;top:${y}px;--c:${color}`;
  d.innerHTML = [...text].map((ch, i) => `<span style="animation-delay:${i * 70}ms">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('');
  L().appendChild(d); setTimeout(() => d.classList.add('out'), 700 + text.length * 70); setTimeout(() => d.remove(), 1300 + text.length * 70);
  return d;
}

/* ---------- 마법 시전: 기 모으기 → 주문 → 마법진 → 발사 → 적중 ---------- */
// from/to: 화면 좌표 [x,y]. power: 1 보통, 2 크리티컬, 4 피버 크리티컬
export async function castSpell({ from, to, tier = 0, power = 1, spell = '', char = '', runes, fast = false, shakeEl, onHit, size }) {
  const T = TIERS[tier], c = power >= 4 ? TIERS[4].colors : T.colors;
  const [x0, y0] = from, [x1, y1] = to, q = fast ? .65 : 1;
  // ① 기 모으기
  play('charge', { vol: .55, rate: fast ? 1.3 : 1 });
  gather(x0, y0, 24 + tier * 8, ['#fff', ...c], 170 + tier * 20);
  spriteAt(x0, y0, { tex: 'light_01', color: c[1], size: 30, grow: 7 + tier, life: Math.round(26 * q), alpha: .9 });
  spriteBurst(x0, y0, { n: 6 + tier * 2, colors: c, tex: ['star_04', 'star_06'], speed: .4, g: -.05, size: .7 });
  await sleep(320 * q);
  // ② 주문 외우기
  const csz = size || (170 + tier * 26);
  if (spell) { chantText(x0, Math.max(40, y0 - csz / 2 - 24), spell, c[0]); play('chant', { vol: .6 }); }
  // ③ 마법진
  const mc = magicCircle(x0, y0 - 10, { tier: power >= 4 ? 4 : tier, char, runes, size: csz });
  play('circle', { vol: .55, rate: 1 + tier * .06 });
  await sleep(430 * q);
  // ④ 발사
  play(power >= 2 || tier >= 3 ? 'shootbig' : 'shoot', { vol: .8 });
  spriteAt(x0, y0 - 10, { tex: 'star_08', color: '#fff', size: 80, grow: 20, life: 12 });
  const head = tier >= 4 || power >= 4 ? 'star_09' : tier >= 1 ? 'star_06' : 'light_01';
  const dur = (fast ? 230 : 330) * (power >= 2 ? .85 : 1);
  await new Promise(res => {
    const t0 = performance.now(), cxm = (x0 + x1) / 2 + (Math.random() - .5) * 160, cym = Math.min(y0, y1) - 60;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = k * k;
      const x = (1 - e) ** 2 * x0 + 2 * (1 - e) * e * cxm + e * e * x1, y = (1 - e) ** 2 * y0 + 2 * (1 - e) * e * cym + e * e * y1;
      spriteAt(x, y, { tex: head, color: c[(Math.random() * c.length) | 0], size: 70 + tier * 10 + power * 8, grow: -3, life: 10, rot: now / 120 });
      spriteAt(x, y, { tex: 'light_01', color: c[1], size: 90 + power * 10, grow: -5, life: 8, alpha: .6 });
      if (tier >= 5) { spriteAt(x, y, { tex: 'flare_01', color: '#ffd24a', size: 150, grow: -4, life: 16, rot: now / 90 }); sparks(x, y, 4, ['#fff6d0', '#ffd24a', '#9ff3ff'], { speed: .9 }); }
      if (tier >= 4 || power >= 4) spriteAt(x, y, { tex: 'twirl_01', color: c[(k * 6 | 0) % c.length], size: 110, grow: 2, life: 14, rot: now / 60 });
      sparks(x, y, 3, ['#fff', ...c], { speed: .4 });
      if (k < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
  mc.out();
  // ⑤ 적중
  play('hit', { vol: .9 }); if (power >= 2) play('boom', { vol: .7 });
  if (power >= 2) impactFrame(power >= 4 ? 'ko' : 'dark');
  spriteAt(x1, y1, { tex: 'star_08', color: '#ffffff', size: 120 + power * 30, grow: 14, life: 14 });
  spriteAt(x1, y1, { tex: 'circle_02', color: c[1], size: 40, grow: 26 + power * 4, life: 22 });
  if (power >= 2) spriteAt(x1, y1, { tex: 'circle_03', color: c[0], size: 30, grow: 34, life: 26 });
  spriteAt(x1, y1, { tex: 'scorch_02', color: c[0], size: 140 + power * 20, grow: 3, life: 18, rot: Math.random() * 6 });
  spriteBurst(x1, y1, { n: 14 + power * 6, colors: c, tex: ['star_06', 'star_04', 'star_08'], speed: 1.4 + power * .2 });
  sparks(x1, y1, 24 + power * 10, ['#fff', ...c], { speed: 1.2 });
  if (shakeEl) { quake(shakeEl, .35 + power * .12); punch(shakeEl, 1.02 + power * .01); }
  if (onHit) onHit();
  await hitStop(power >= 2 ? 120 : 60);
}
// 대장의 어둠 마법 (오답·시간 초과)
export function darkCircle(x, y) { play('bossatk', { vol: .8 }); return magicCircle(x, y, { dark: true, size: 200 }); }
export function darkHit(x, y, shakeEl) {
  play('crunch', { vol: .8 }); play('hit', { vol: .6, rate: .8 });
  impactFrame('red');
  spriteAt(x, y, { tex: 'scorch_02', color: '#ff3b3b', size: 160, grow: 6, life: 22 });
  spriteAt(x, y, { tex: 'circle_02', color: '#ff5a5a', size: 40, grow: 30, life: 20 });
  spriteBurst(x, y, { n: 14, colors: ['#ff5a5a', '#b02a4a', '#ffb3b3'], tex: ['spark_01', 'spark_02', 'star_04'], speed: 1.5 });
  sparks(x, y, 30, ['#fff', '#ff6b6b', '#ff3b3b'], { speed: 1.3 });
  if (shakeEl) quake(shakeEl, .8);
}

/* ---------- 이야기 ---------- */
export const PROLOGUE = [
  { img: 'story1', text: '천자관 마법학교를 둘러싼 일곱 개의 결계탑. 탑마다 한자 카드로 그린 마법진이 빛나고, 일곱 마법진이 이어져 학교를 지키는 커다란 결계가 되었어요.' },
  { img: 'story2', text: '그런데 어느 밤, 보랏빛 회오리바람이 몰아쳐 카드 50장이 모두 흩어져 버렸어요! 마법진이 꺼지고 결계가 깨지자, 그 틈으로 나쁜 마법사의 부하들이 쳐들어와 일곱 탑을 차지해 버렸지요.' },
  { img: 'attack', text: '그날 밤, 부엉이 교장 붓꼬리 선생님은 결계를 지키려다 회오리 속에서 날아온 어둠의 마법에 그만 맞고 말았어요. 마력이 크게 약해져서, 이제 혼자 힘으로는 탑을 되찾을 수 없게 되었지요.' },
  { img: 'hurt', who: '붓꼬리 교장 선생님', text: '부엉… 콜록콜록. {name} 견습 마법사, 와 주었구나. 보다시피 내 마력이 많이 약해졌단다. 그래서 너에게 부탁이 있어.' },
  { img: 'story3', who: '붓꼬리 교장 선생님', text: '이 지팡이를 받거라. 한자의 뜻과 소리, 곧 ‘주문’을 알아야 카드의 힘을 깨울 수 있단다.' },
  { img: 'story3', who: '붓꼬리 교장 선생님', text: '흩어진 카드를 모아 주문을 익히고, 탑을 차지한 부하 대장들을 물리쳐 마법진을 다시 켜 다오. 일곱 마법진이 모두 켜지면 결계도 되살아날 거란다. 마력이 쌓일수록 지팡이도 더 강력해진단다!' },
  { img: 'story4', text: '지팡이를 꼭 쥔 {name}의 모험이 시작돼요. 첫 번째 목적지는 숫자의 탑! 자, 출발!' },
];
export const TOWER_STORY = {
  1: { text: '나쁜 마법사의 부하 셈셈 도깨비가 숫자의 탑을 차지하고, 숫자 카드를 몽땅 주판에 끼워 버렸어요.', boss: '히히! 주인님이 이 탑을 나한테 주셨지. 숫자 카드는 이제 내 거야!' },
  2: { text: '해달 정령이 해와 달의 탑을 차지하자, 낮과 밤이 뒤죽박죽 섞이기 시작했어요.', boss: '주인님 명령이야! 낮과 밤을 뒤죽박죽 섞어 놓으랬어!' },
  3: { text: '바람 여우가 바람의 탑을 차지하고 동서남북 방향 카드를 몽땅 뒤섞어 버렸어요.', boss: '주인님의 회오리바람을 타고 내가 이 탑을 차지했지! 따라올 수 있겠어?' },
  4: { text: '등불 고양이가 가족의 탑을 차지했어요. 그런데 어쩐지 고양이도 조금 겁먹은 얼굴이에요.', boss: '야옹… 주인님이 시켜서 지키는 거야. 비켜 줄 순 없다냥!' },
  5: { text: '먹물 문어 박사가 배움의 탑을 차지하고, 교실 문을 먹물로 꽁꽁 막아 버렸어요.', boss: '에헴! 주인님의 명으로 학교 카드는 내가 맡았다. 내 문제를 풀어 봐라!' },
  6: { text: '거북 장군이 왕국의 탑 성문을 굳게 닫고 아무도 들여보내지 않아요.', boss: '멈춰라! 주인님의 탑을 지키는 것이 나의 임무다!' },
  7: { text: '마지막 결계탑! 무지개 카멜레온이 빛깔의 탑을 차지하고 온 세상의 색을 뒤죽박죽 바꾸고 있어요.', boss: '알록달록~ 나는 주인님의 마지막 부하 대장! 진짜 실력을 보여 줘!' },
};
export const FINAL = { id: 8, name: '먹구름 탑', g: '50자 전체', boss: '까막눈 마법사', color: '#8a5cff' };
TOWER_STORY[8] = { text: '까막눈 마법사가 세운 먹구름 탑. 결계를 완전히 되살리려면 까막눈 마법사를 물리쳐야 해요.', boss: '크크크… 결계 따위 다시 부숴 주마! 50자를 모두 기억하는 꼬마가 있을 리 없지!' };
// 대장을 이긴 뒤 흘리는 단서 (복선)
export const BOSS_HINT = {
  1: '아차! 주인님 얘기는 하면 안 되는데… 까만 깃털 망토를 두른 무서운 분이야.',
  2: '주인님은 까마귀를 부리셔. 까악까악 소리가 들리면 조심해!',
  3: '그 회오리바람은 주인님의 보라색 지팡이에서 나왔어.',
  4: '사실 난 주인님이 무서워… 까마귀 깃털 망토만 보면 털이 곤두선다냥.',
  5: '주인님은 늘 중얼거리시지. 「모두 까막눈으로 만들어 주마…」',
  6: '주인님은 먹구름 너머에 계신다! 너 따위는 이길 수 없을 거다!',
  7: '큰일이야… 우리 일곱이 모두 졌으니, 이제 주인님이 직접 오실 거야!',
};
export const REVEAL = [
  { img: 'reveal', text: '일곱 번째 카드를 되찾는 순간, 하늘이 새까맣게 변했어요. 까악! 까악! 까마귀 떼가 보랏빛 회오리를 타고 몰려왔어요.' },
  { img: 'reveal', who: '까막눈 마법사', face: 'boss8', text: '크크크… 내 부하 대장들을 모두 물리치다니 제법이구나, 꼬마 마법사 {name}. 회오리바람을 일으킨 건 바로 나, 까막눈 마법사다!' },
  { img: 'reveal', who: '까막눈 마법사', face: 'boss8', text: '그 부엉이 교장도 내 마법 한 방에 힘을 잃었지! 결계는 아직 완전하지 않아! 학교를 차지하고, 세상 사람들을 모두 글 못 읽는 까막눈으로 만들어 주마! 먹구름 탑에서 기다리마!' },
  { img: 'tower8', text: '까막눈 마법사는 학교 위에 먹구름 탑을 세우고 사라졌어요. 먹구름이 결계를 짓눌러, 되살아나던 빛이 다시 흐려지고 있어요.' },
  { img: 'tower8', who: '붓꼬리 교장 선생님', text: '부엉! 지금까지 익힌 모든 주문을 떠올리렴. 50자를 모두 아는 마법사만 까막눈 마법사를 이길 수 있단다!' },
];
export const ENDING = [
  { img: 'ending', text: '까막눈 마법사의 지팡이가 똑 부러지자, 보랏빛 회오리가 거꾸로 돌기 시작했어요. 흩어졌던 카드 50장과 정령들이 반짝반짝 학교로 돌아왔어요!' },
  { img: 'ending', text: '일곱 결계탑의 마법진이 빛의 줄로 이어지며 결계가 되살아났어요! 먹구름 탑은 빛에 밀려 흔적도 없이 사라졌어요.' },
  { img: 'ending', who: '까막눈 마법사', face: 'boss8', text: '으아아… 내 까막눈 마법이! …사실 나도 한자를 읽고 싶었어. 아무도 가르쳐 주지 않아서 심술이 났던 거야.' },
  { img: 'ending', who: '붓꼬리 교장 선생님', text: '부엉! 결계가 돌아오니 내 마력도 다시 차오르는구나. 고맙다, {name}! 그리고 까막눈 마법사, 이제부터 천자관에서 함께 배우면 되지. 부하 대장들도 모두 우리 학교 친구가 되었단다. {name}, 오늘부터 너는 천자관을 지키는 결계의 수호자란다!' },
  { img: 'ending', text: '이렇게 천자관 마법학교에 다시 한자의 빛이 가득해졌어요. 축하해요, 결계의 수호자 {name}! 🛡️' },
];
export const BOSS_WIN = {
  1: '으악, 졌다! 숫자 카드는 돌려줄게…', 2: '내가 졌어! 자연의 카드를 돌려줄게.', 3: '바람보다 빠르구나, 내가 졌어! 방향 카드를 가져가!',
  4: '야옹, 내가 졌다냥! 가족 카드를 돌려줄게~', 5: '에헴… 내가 졌군! 교실 문을 활짝 열어 주지.', 6: '내가 지다니! 성문을 열어라!',
  7: '내가 졌어! 세상의 색이 제자리로 돌아가는구나…', 8: '으윽… 내가 지다니! 내 지팡이가…!',
};

// 그림 넘기는 이야기 (타자 효과). slides: [{img, text, who}] → 끝나면 resolve
export function storyPlayer(slides, { name = '', finalBtn = '모험 시작!', music = 'intro' } = {}) {
  return new Promise(resolve => {
    if (music) playBgm(music);
    const d = document.createElement('div'); d.className = 'story';
    d.innerHTML = `<div class="simg"></div><div class="sglow"></div>
      <button class="sskip" type="button">건너뛰기 ⏭</button>
      <div class="sbox"><div class="swho"></div><p class="stext" aria-live="polite"></p>
        <div class="snav"><span class="sdots"></span><button class="btn snext" type="button">다음 ▶</button></div></div>`;
    document.body.appendChild(d); document.body.classList.add('cinema');
    let i = -1, typing = null, full = '';
    const img = d.querySelector('.simg'), who = d.querySelector('.swho'), tx = d.querySelector('.stext'), next = d.querySelector('.snext'), dots = d.querySelector('.sdots');
    const end = () => { clearInterval(typing); if (music) stopBgm(); d.classList.add('out'); document.body.classList.remove('cinema'); setTimeout(() => d.remove(), 500); resolve(); };
    const show = () => {
      i++; if (i >= slides.length) return end();
      const s = slides[i]; play('page', { vol: .7 });
      const prev = img.querySelector('i'); const n = document.createElement('i');
      n.style.backgroundImage = `url(assets/story/${s.img}.webp)`; img.appendChild(n);
      if (prev && prev.dataset.img === s.img) { n.remove(); } else { n.dataset.img = s.img; requestAnimationFrame(() => n.classList.add('on')); if (prev) setTimeout(() => prev.remove(), 900); }
      who.textContent = s.who || ''; who.hidden = !s.who; d.classList.toggle('owl', !!s.who); d.classList.toggle('villain', !!s.face);
      d.style.setProperty('--face', `url(${new URL(`assets/ui/${s.face || 'mascot'}.webp`, document.baseURI).href})`);
      full = s.text.replaceAll('{name}', name); tx.textContent = ''; let k = 0;
      clearInterval(typing); typing = setInterval(() => { k += 1; tx.textContent = full.slice(0, k); if (k % 3 === 0) play('gem', { vol: .08, rate: 1.6 }); if (k >= full.length) clearInterval(typing); }, RM() ? 1 : 38);
      next.textContent = i === slides.length - 1 ? finalBtn : '다음 ▶';
      dots.innerHTML = slides.map((_, j) => `<b class="${j === i ? 'on' : ''}"></b>`).join('');
    };
    const adv = () => { if (tx.textContent.length < full.length) { clearInterval(typing); tx.textContent = full; } else show(); };
    next.onclick = e => { e.stopPropagation(); adv(); };
    d.querySelector('.sbox').onclick = adv;
    d.querySelector('.sskip').onclick = e => { e.stopPropagation(); end(); };
    show();
  });
}

/* ---------- 등급 상승 연출 ---------- */
export function rankUpCeremony(tier) {
  return new Promise(resolve => {
    const T = TIERS[tier];
    const d = document.createElement('div'); d.className = 'rankup';
    d.innerHTML = `<div class="rbg"></div><div class="rcirc"></div><div class="rwand" style="background-image:url(assets/ui/${T.img}.webp)"></div>
      <div class="rtext"><small>✨ 마법사 등급 상승! ✨</small><b>${esc(T.name)}</b><p>새 지팡이 <em>${esc(T.wand)}</em>을(를) 얻었어요!<br><span>${esc(T.perk)}</span></p>
      <button class="btn" type="button">멋지다! ▶</button></div>`;
    document.body.appendChild(d);
    const r = d.querySelector('.rcirc').getBoundingClientRect();
    const mc = magicCircle(innerWidth / 2, innerHeight * .36, { parent: d, tier, size: Math.min(innerWidth, innerHeight) * .62, char: '★', runes: ['一', '二', '三', '大', '小', '月', '日'] });
    play('rankup'); play('powerup', { vol: .6, when: .2 }); play('sparkle', { vol: .6, when: .5 });
    setTimeout(() => { spriteBurst(innerWidth / 2, innerHeight * .36, { n: 40, colors: T.colors, tex: ['star_06', 'star_08', 'star_09'], speed: 2 }); shock(innerWidth / 2, innerHeight * .36, T.glow, { width: 16, speed: 30 }); }, 700);
    d.querySelector('button').onclick = () => { mc.out(); d.classList.add('out'); setTimeout(() => d.remove(), 450); resolve(); };
  });
}
// 지팡이 마법진 미리보기
export function previewCircle(tier) {
  const T = TIERS[tier];
  const d = document.createElement('div'); d.className = 'rankup preview';
  d.innerHTML = `<div class="rbg"></div><div class="rwand sm" style="background-image:url(assets/ui/${T.img}.webp)"></div><div class="rtext"><small>${esc(T.name)}의 마법진</small><b>${esc(T.wand)}</b><p><span>${esc(T.perk)}</span><br>${T.xp ? `마력 ${T.xp.toLocaleString()} 이상` : '처음부터 사용'}</p><button class="btn ghost" type="button">닫기</button></div>`;
  document.body.appendChild(d);
  const mc = magicCircle(innerWidth / 2, innerHeight * .36, { parent: d, tier, size: Math.min(innerWidth, innerHeight) * .56, char: '★', runes: ['一', '二', '三', '日', '月', '火', '水'] });
  play('circle', { vol: .6 });
  const close = () => { mc.out(); d.classList.add('out'); setTimeout(() => d.remove(), 450); };
  d.querySelector('button').onclick = close; d.querySelector('.rbg').onclick = close;
}
