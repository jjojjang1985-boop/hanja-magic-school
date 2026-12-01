// 격투 게임식 연출 엔진: 불꽃 줄기, 파편, 충격파, 베기 궤적, 집중선, 번개,
// 히트스톱(타격 순간 멈춤), 임팩트 프레임, 카메라 흔들림·줌 펀치
const cv = document.getElementById('fx'), cx = cv.getContext('2d');
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let W = 0, H = 0, DPR = 1, running = false, freezeUntil = 0;
const P = [];          // 입자
const R = [];          // 충격파 고리
const S = [];          // 베기 궤적
const L = [];          // 집중선
const B = [];          // 번개
const cams = new Map(); // 흔들 요소 → 강도

/* ---------- 효과 그림 (Kenney Particle Pack, CC0) ---------- */
const TEX = {}, TINT = new Map();
export const TEXNAMES = ['circle_02', 'circle_03', 'circle_05', 'light_01', 'light_03', 'magic_01', 'magic_02', 'magic_03', 'magic_04', 'magic_05', 'flare_01', 'star_01', 'star_04', 'star_06', 'star_07', 'star_08', 'star_09', 'spark_01', 'spark_02', 'spark_05', 'twirl_01', 'twirl_02', 'twirl_03', 'scorch_02', 'trace_06', 'symbol_02', 'slash_03'];
export function preloadTex() {
  for (const n of TEXNAMES) if (!TEX[n]) { const im = new Image(); im.decoding = 'async'; im.src = `assets/fx/${n}.webp`; TEX[n] = im; }
}
function tinted(n, color) {
  const key = n + color; let c = TINT.get(key);
  if (c) return c;
  const im = TEX[n]; if (!im || !im.complete || !im.naturalWidth) return null;
  c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0, 128, 128);
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = color; g.fillRect(0, 0, 128, 128);
  TINT.set(key, c); return c;
}

function fit() {
  DPR = Math.min(2, devicePixelRatio || 1);
  if (W !== innerWidth || H !== innerHeight || cv.width !== Math.round(innerWidth * DPR)) {
    W = innerWidth; H = innerHeight; cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  }
}
function go() { fit(); if (!running) { running = true; requestAnimationFrame(loop); } }
const rnd = (a, b) => a + Math.random() * (b - a);
const pickc = (c, i) => c[i % c.length];

/* ---------- 입자 ---------- */
// 꼬리 달린 불꽃 줄기 (격투 게임 타격 스파크)
export function sparks(x, y, n = 30, colors = ['#fff', '#ffe39a', '#ffb36b'], o = {}) {
  if (RM()) return;
  const sp = o.speed || 1, ang = o.angle, spread = o.spread ?? Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = ang == null ? Math.random() * Math.PI * 2 : ang + (Math.random() - .5) * spread, v = rnd(6, 18) * sp;
    P.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(14, 28), max: 28, c: pickc(colors, i), w: rnd(1.5, 3.5) * (o.size || 1), g: .25, f: .86 });
  }
  go();
}
// 빛나는 구슬 입자 (기존 burst와 호환)
export function burst(x, y, n = 40, colors = ['#ffe39a', '#f2c14e', '#c58cff', '#7fb0f0', '#fff']) {
  if (RM()) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = rnd(3, 10);
    P.push({ k: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, life: rnd(40, 75), max: 75, c: pickc(colors, i), s: rnd(2.5, 6), g: .22, f: .97 });
  }
  sparks(x, y, Math.round(n / 2), ['#fff', ...colors]);
  spriteBurst(x, y, { n: Math.round(n / 4), colors, tex: ['star_06', 'star_08', 'star_04'], speed: 1.2 });
  spriteAt(x, y, { tex: 'light_01', color: colors[0], size: 40, grow: 9, life: 18 });
}
// 반짝이 꼬리 (마법탄 궤적)
export function sparkle(x, y, colors, n = 6, spread = 2.5) {
  if (RM()) return;
  for (let i = 0; i < n; i++) P.push({ k: 'dot', x, y, vx: (Math.random() - .5) * spread, vy: (Math.random() - .5) * spread + 1, life: rnd(18, 36), max: 36, c: pickc(colors, i), s: rnd(1.5, 4), g: .05, f: .95 });
  go();
}
// 깨진 조각 (카드·결계가 부서질 때)
export function shards(x, y, n = 18, colors = ['#fff7e0', '#f6e1b0', '#ff6b6b'], power = 1) {
  if (RM()) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = rnd(4, 14) * power;
    P.push({ k: 'shard', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4, life: rnd(40, 70), max: 70, c: pickc(colors, i), s: rnd(6, 16), r: Math.random() * 6, vr: rnd(-.4, .4), g: .45, f: .98 });
  }
  go();
}
// 모여드는 기 (기 모으기)
export function gather(x, y, n = 26, colors = ['#fff', '#ffe39a'], radius = 160) {
  if (RM()) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, d = rnd(radius * .6, radius), life = rnd(10, 16);
    P.push({ k: 'spark', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: -Math.cos(a) * d / life, vy: -Math.sin(a) * d / life, life, max: life, c: pickc(colors, i), w: rnd(1.5, 3), g: 0, f: 1 });
  }
  go();
}
// 충격파 고리
export function shock(x, y, color = '#fff', o = {}) {
  if (RM()) return;
  R.push({ x, y, r: o.r0 || 10, vr: o.speed || 22, w: o.width || 14, life: o.life || 22, max: o.life || 22, c: color, flat: o.flat || 1 });
  go();
}
// 베기 궤적 (초승달 모양 칼빛)
export function slash(x, y, angle, len = 360, color = '#7fb0f0', o = {}) {
  if (RM()) return;
  S.push({ x, y, a: angle, len, c: color, life: o.life || 16, max: o.life || 16, w: o.width || 26, bend: o.bend ?? .22 });
  go();
}
// 집중선 (애니메이션식 속도선)
export function speedLines(x, y, ms = 500, color = '#ffffff', o = {}) {
  if (RM()) return;
  L.push({ x, y, until: performance.now() + ms, c: color, n: o.n || 70, inner: o.inner || .28, alpha: o.alpha ?? .85 });
  go();
}
// 번개
export function bolt(x0, y0, x1, y1, color = '#bfe6ff', frames = 10) {
  if (RM()) return;
  B.push({ x0, y0, x1, y1, c: color, life: frames });
  go();
}

// 그림 입자 여러 개 흩뿌리기 (별, 빛, 불꽃)
export function spriteBurst(x, y, o = {}) {
  if (RM()) return;
  const n = o.n || 16, cols = o.colors || ['#ffe39a'], texs = [].concat(o.tex || 'star_06');
  for (let i = 0; i < n; i++) {
    const a = o.angle == null ? Math.random() * Math.PI * 2 : o.angle + (Math.random() - .5) * (o.spread ?? 1), v = rnd(2, 9) * (o.speed || 1);
    const life = rnd(28, 50) * (o.life || 1);
    P.push({ k: 'spr', tex: pickc(texs, i), c: pickc(cols, i), x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 1.5), life, max: life, s: rnd(18, 44) * (o.size || 1), vs: o.grow || -.2, r: Math.random() * 6, vr: rnd(-.12, .12), g: o.g ?? .12, f: .95 });
  }
  go();
}
// 그림 한 장을 커지게/돌게 하며 보여 주기 (충격파, 섬광, 빛무리)
export function spriteAt(x, y, o = {}) {
  if (RM()) return;
  const life = o.life || 24;
  P.push({ k: 'spr', tex: o.tex || 'circle_02', c: o.color || '#fff', x, y, vx: o.vx || 0, vy: o.vy || 0, life, max: life, s: o.size || 60, vs: o.grow ?? 12, r: o.rot || 0, vr: o.spin || 0, g: 0, f: 1, a: o.alpha ?? 1, hold: o.hold });
  go();
}

/* ---------- 카메라 ---------- */
// 흔들림: 강도(trauma)가 쌓였다가 천천히 줄어들어요. CSS translate/rotate 속성을 써서 다른 애니메이션과 겹쳐도 괜찮아요.
export function quake(el, amount = .5) {
  if (RM() || !el) return;
  cams.set(el, Math.min(1, (cams.get(el) || 0) + amount)); go();
}
// 줌 펀치: 순간 확대했다 돌아오기
export function punch(el, k = 1.06, ms = 260) {
  if (RM() || !el) return;
  el.animate([{ scale: '1' }, { scale: String(k), offset: .15 }, { scale: '1' }], { duration: ms, easing: 'cubic-bezier(.2,.9,.3,1)' });
}
// 히트스톱: 타격 순간 화면 전체를 아주 잠깐 멈춰요
export function hitStop(ms = 80, root = document.body) {
  if (RM()) return Promise.resolve();
  freezeUntil = performance.now() + ms;
  const anims = root.getAnimations ? root.getAnimations({ subtree: true }).filter(a => a.playState === 'running') : [];
  anims.forEach(a => { try { a.pause(); } catch (e) {} });
  return new Promise(r => setTimeout(() => { anims.forEach(a => { try { a.play(); } catch (e) {} }); r(); }, ms));
}
// 임팩트 프레임: 흑백 반전 → 고대비 섬광 (애니메이션 필살기 타격 순간)
export async function impactFrame(kind = 'dark') {
  if (RM()) return;
  const b = document.body, f = (c, ms) => new Promise(r => { b.classList.add(c); setTimeout(() => { b.classList.remove(c); r(); }, ms); });
  if (kind === 'red') { await f('imp-red', 70); await f('imp-w', 50); return; }
  await f('imp-b', 60); await f('imp-w', 50);
  if (kind === 'ko') { await f('imp-b', 70); await f('imp-w', 60); await f('imp-b', 80); }
}

/* ---------- 그리기 ---------- */
function loop(now) {
  const frozen = now < freezeUntil;
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  cx.clearRect(0, 0, W, H);
  // 집중선 (뒤쪽)
  for (let i = L.length - 1; i >= 0; i--) {
    const l = L[i]; if (now > l.until) { L.splice(i, 1); continue; }
    const far = Math.hypot(W, H), r0 = Math.min(W, H) * l.inner;
    cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = l.alpha; cx.fillStyle = l.c;
    for (let k = 0; k < l.n; k++) {
      const a = Math.random() * Math.PI * 2, wid = rnd(.004, .018), r1 = r0 * rnd(1, 1.6);
      cx.beginPath();
      cx.moveTo(l.x + Math.cos(a) * r1, l.y + Math.sin(a) * r1);
      cx.lineTo(l.x + Math.cos(a - wid) * far, l.y + Math.sin(a - wid) * far);
      cx.lineTo(l.x + Math.cos(a + wid) * far, l.y + Math.sin(a + wid) * far);
      cx.fill();
    }
  }
  cx.globalCompositeOperation = 'lighter';
  // 충격파
  for (let i = R.length - 1; i >= 0; i--) {
    const r = R[i]; if (!frozen) { r.r += r.vr; r.vr *= .9; r.life--; }
    if (r.life <= 0) { R.splice(i, 1); continue; }
    const k = r.life / r.max;
    cx.globalAlpha = k; cx.strokeStyle = r.c; cx.lineWidth = r.w * k + 1;
    cx.beginPath(); cx.ellipse(r.x, r.y, r.r, r.r * r.flat, 0, 0, 7); cx.stroke();
    cx.globalAlpha = k * .5; cx.strokeStyle = '#fff'; cx.lineWidth = Math.max(1, r.w * k * .35);
    cx.beginPath(); cx.ellipse(r.x, r.y, r.r, r.r * r.flat, 0, 0, 7); cx.stroke();
  }
  // 베기 궤적
  for (let i = S.length - 1; i >= 0; i--) {
    const s = S[i]; if (!frozen) s.life--;
    if (s.life <= 0) { S.splice(i, 1); continue; }
    const t = 1 - s.life / s.max, grow = Math.min(1, t / .3), fade = t < .5 ? 1 : 1 - (t - .5) / .5;
    const ca = Math.cos(s.a), sa = Math.sin(s.a), half = s.len / 2;
    const ax = s.x - ca * half, ay = s.y - sa * half, ex = ax + ca * s.len * grow, ey = ay + sa * s.len * grow;
    const nx = -sa * s.len * s.bend, ny = ca * s.len * s.bend, mx = (ax + ex) / 2 + nx * grow, my = (ay + ey) / 2 + ny * grow;
    for (const [w, c, al] of [[s.w * 2.2, s.c, .35], [s.w, s.c, .9], [s.w * .35, '#ffffff', 1]]) {
      cx.globalAlpha = al * fade; cx.fillStyle = c;
      cx.beginPath(); cx.moveTo(ax, ay);
      cx.quadraticCurveTo(mx + (-sa) * w * .5, my + ca * w * .5, ex, ey);
      cx.quadraticCurveTo(mx - (-sa) * w * .5, my - ca * w * .5, ax, ay);
      cx.fill();
    }
  }
  // 번개
  for (let i = B.length - 1; i >= 0; i--) {
    const b = B[i]; if (!frozen) b.life--;
    if (b.life <= 0) { B.splice(i, 1); continue; }
    const pts = [[b.x0, b.y0]], n = 12, dx = b.x1 - b.x0, dy = b.y1 - b.y0, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len;
    for (let k = 1; k < n; k++) { const off = (Math.random() - .5) * len * .12; pts.push([b.x0 + dx * k / n + nx * off, b.y0 + dy * k / n + ny * off]); }
    pts.push([b.x1, b.y1]);
    for (const [w, c, al] of [[10, b.c, .35], [4, b.c, .9], [1.6, '#fff', 1]]) {
      cx.globalAlpha = al; cx.strokeStyle = c; cx.lineWidth = w; cx.lineJoin = 'round';
      cx.beginPath(); pts.forEach(([x, y], k) => k ? cx.lineTo(x, y) : cx.moveTo(x, y)); cx.stroke();
    }
  }
  // 입자
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i];
    if (!frozen) { p.vx *= p.f; p.vy = p.vy * p.f + p.g; p.x += p.vx; p.y += p.vy; p.life--; if (p.r != null) p.r += p.vr; }
    if (p.life <= 0) { P.splice(i, 1); continue; }
    const k = Math.min(1, p.life / (p.max * .5));
    cx.globalAlpha = k;
    if (p.k === 'spark') {
      cx.strokeStyle = p.c; cx.lineWidth = p.w; cx.lineCap = 'round';
      cx.beginPath(); cx.moveTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2); cx.lineTo(p.x, p.y); cx.stroke();
    } else if (p.k === 'shard') {
      cx.globalCompositeOperation = 'source-over'; cx.fillStyle = p.c;
      cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r);
      cx.beginPath(); cx.moveTo(0, -p.s); cx.lineTo(p.s * .6, p.s * .5); cx.lineTo(-p.s * .5, p.s * .3); cx.closePath(); cx.fill();
      cx.restore(); cx.globalCompositeOperation = 'lighter';
    } else if (p.k === 'spr') {
      if (!frozen) p.s = Math.max(1, p.s + p.vs);
      const im = tinted(p.tex, p.c);
      if (im) {
        cx.globalAlpha = (p.hold ? Math.min(1, p.life / (p.max * .35)) : k) * (p.a ?? 1);
        cx.save(); cx.translate(p.x, p.y); if (p.r) cx.rotate(p.r);
        cx.drawImage(im, -p.s / 2, -p.s / 2, p.s, p.s);
        if (p.s > 80) { cx.globalAlpha *= .6; const w = tinted(p.tex, '#ffffff'); if (w) cx.drawImage(w, -p.s * .3, -p.s * .3, p.s * .6, p.s * .6); }
        cx.restore();
      }
    } else {
      cx.fillStyle = p.c; cx.beginPath(); cx.arc(p.x, p.y, p.s * 1.8, 0, 7); cx.globalAlpha = k * .25; cx.fill();
      cx.globalAlpha = k; cx.beginPath(); cx.arc(p.x, p.y, p.s * .8, 0, 7); cx.fill();
    }
  }
  cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
  // 카메라 흔들림
  for (const [el, tr] of cams) {
    if (!el.isConnected || tr <= .01) { el.style.translate = ''; el.style.rotate = ''; cams.delete(el); continue; }
    const s = tr * tr, mx = 26 * s, t = now / 1000;
    const x = mx * (Math.sin(t * 61) + Math.sin(t * 97) * .5), y = mx * (Math.sin(t * 53 + 1) + Math.sin(t * 89) * .5) * .8;
    el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`; el.style.rotate = `${(s * 2.2 * Math.sin(t * 43)).toFixed(2)}deg`;
    if (!frozen) cams.set(el, tr - .035);
  }
  if (P.length || R.length || S.length || L.length || B.length || cams.size) requestAnimationFrame(loop);
  else { running = false; cx.clearRect(0, 0, W, H); }
}

preloadTex();
