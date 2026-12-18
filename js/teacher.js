// 선생님 화면: Google 로그인, 반 만들기, 실시간 학생 현황, 랭킹 크게 보기
import { initFirebase } from './fb.js';
import { HANJA, TOWERS } from './data.js';

const $ = s => document.querySelector(s);
const root = $('#t');
const RANKS = [[0, '견습'], [1200, '초급'], [2800, '중급'], [5000, '상급'], [7500, '수석'], [9800, '대마법사']];
const rankName = xp => RANKS.filter(r => xp >= r[0]).pop()[1];
const byC = Object.fromEntries(HANJA.map(h => [h.c, h]));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

let f = null, user = null, classes = [], cur = null, rows = [], unsub = null, sortBy = 'xp';

async function main() {
  root.innerHTML = '<p class="muted">불러오는 중…</p>';
  f = await initFirebase();
  if (!f) { root.innerHTML = '<div class="panel">Firebase에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.</div>'; return; }
  f.authMod.onAuthStateChanged(f.auth, u => {
    user = u && !u.isAnonymous ? u : null;
    user ? loadClasses() : renderLogin();
  });
}

function renderLogin() {
  root.innerHTML = `<section class="panel" style="max-width:560px;margin:10vh auto;text-align:center">
    <div class="mascot" style="width:160px;background-image:url(assets/ui/mascot.webp)"></div>
    <h1 style="font-size:34px;margin:18px 0 6px;color:var(--gold2)">천자관 선생님 화면</h1>
    <p class="muted">구글 계정으로 들어와 반을 만들고, 학생들의 진도와 순위를 실시간으로 봐요.</p>
    <button class="btn" id="g">Google로 로그인</button><p class="muted" id="e" style="color:var(--red)"></p>
    <p style="margin-top:14px"><a href="index.html" style="color:var(--soft)">← 학생 게임 화면으로 돌아가기</a></p></section>`;
  $('#g').onclick = async () => {
    try { await f.authMod.signInWithPopup(f.auth, new f.authMod.GoogleAuthProvider()); }
    catch (e) { $('#e').textContent = '로그인하지 못했어요: ' + (e.code || e.message); }
  };
}

async function loadClasses() {
  const q = f.fs.query(f.fs.collection(f.db, 'classes'), f.fs.where('teacherUid', '==', user.uid));
  const snap = await f.fs.getDocs(q);
  classes = snap.docs.map(d => ({ code: d.id, ...d.data() })).sort((a, b) => a.code.localeCompare(b.code));
  if (!cur && classes.length) cur = classes[0].code;
  renderShell();
}

function renderShell() {
  root.innerHTML = `
  <div class="ghead" style="margin:8px 0 16px"><h2 style="font-size:28px;color:var(--gold2)">🏫 천자관 선생님 화면</h2>
    <div class="row"><a class="btn ghost" href="index.html">🏰 학생 게임 화면으로</a><span class="muted" id="who"></span><button class="btn ghost" id="out">로그아웃</button></div></div>
  <div class="panel" style="margin-bottom:16px">
    <h3 style="margin-bottom:10px">우리 반</h3>
    <div class="cls" id="cls"></div>
    <form class="row" id="newc" style="margin-top:14px">
      <input class="t" id="nc" maxlength="12" placeholder="반 코드 (영문·숫자 4~12자)" style="width:240px" autocapitalize="characters">
      <input class="t" id="nn" maxlength="20" placeholder="반 이름 (예: 4학년 3반)" style="width:220px">
      <button class="btn" type="submit">반 만들기</button><span class="muted" id="ce"></span>
    </form>
  </div>
  <div id="classView"></div>`;
  $('#who').textContent = user.displayName || user.email || '';
  $('#out').onclick = () => f.authMod.signOut(f.auth);
  const cls = $('#cls');
  if (!classes.length) cls.append(el('span', 'muted', '아직 만든 반이 없어요. 아래에서 반 코드를 정해 만들어 주세요.'));
  classes.forEach(c => {
    const b = el('button', c.code === cur ? 'on' : '', `${c.name || c.code} · ${c.code}`);
    b.onclick = () => { cur = c.code; renderShell(); };
    cls.append(b);
  });
  $('#newc').onsubmit = async e => {
    e.preventDefault();
    const code = $('#nc').value.trim().toUpperCase(), name = $('#nn').value.trim();
    const ce = $('#ce');
    if (!/^[A-Z0-9]{4,12}$/.test(code)) return ce.textContent = '반 코드는 영문 대문자·숫자 4~12자로 정해 주세요.';
    try {
      const ref = f.fs.doc(f.db, 'classes', code);
      const ex = await f.fs.getDoc(ref);
      if (ex.exists()) return ce.textContent = '이미 쓰이는 반 코드예요. 다른 코드를 정해 주세요.';
      await f.fs.setDoc(ref, { teacherUid: user.uid, name: name || code, createdAt: f.fs.serverTimestamp() });
      cur = code; await loadClasses();
    } catch (err) { ce.textContent = '만들지 못했어요: ' + (err.code || err.message); }
  };
  watchClass();
}

function watchClass() {
  if (unsub) { unsub(); unsub = null; }
  const v = $('#classView');
  if (!cur) { v.innerHTML = ''; return; }
  v.innerHTML = `
    <div class="panel" style="margin-bottom:16px">
      <div class="ghead"><h3>📊 ${cur} 반 현황 <span class="muted">(실시간)</span></h3>
        <div class="row"><button class="btn ghost" id="sortBtn"></button><button class="btn" id="bigBtn">🏆 랭킹 크게 보기</button></div></div>
      <p class="muted">학생은 첫 화면에서 반 코드 <b style="color:var(--gold2);font-size:20px">${cur}</b>, 번호, 별명을 넣고 입학해요.</p>
      <div class="openbox"><label for="openTo">🔒 학생이 갈 수 있는 곳</label>
        <select id="openTo">${TOWERS.map(t => `<option value="${t.id}">${t.id}번째 탑 · ${t.name}까지</option>`).join('')}<option value="8">모두 열기 (최종 결전 포함)</option></select>
        <span class="muted" id="openMsg">정한 탑까지만 열려요. 바꾸면 학생 화면에 바로 반영돼요.</span></div>
      <div class="openbox"><label><input type="checkbox" id="examOpen"> 🎓 천자관 졸업 시험 열기</label>
        <span class="muted" id="examMsg">켜면 학생 지도 화면에 '졸업 시험'(제115회 8급 기출문제)이 나타나요.</span></div>
      <div class="stat" id="stat"></div>
      <h3 style="margin:16px 0 8px;font-size:18px">반 전체가 많이 틀린 한자</h3><div id="hard" class="wr"></div>
    </div>
    <div class="panel"><div class="scroll"><table><thead><tr>
      <th>순위</th><th>번호</th><th>별명</th><th>등급</th><th>마력</th><th>카드</th><th>탑 진도 (1~7탑)</th><th>졸업 시험</th><th>많이 틀린 한자</th><th>최근</th><th></th>
    </tr></thead><tbody id="tb"></tbody></table></div></div>`;
  $('#bigBtn').onclick = openBig;
  const cfg = classes.find(c => c.code === cur) || {}, sel = $('#openTo');
  sel.value = String(cfg.openTo || 8);
  sel.onchange = async () => {
    const n = +sel.value;
    try { await f.fs.updateDoc(f.fs.doc(f.db, 'classes', cur), { openTo: n }); cfg.openTo = n; $('#openMsg').textContent = n >= 8 ? '✅ 모든 탑과 최종 결전을 열었어요.' : `✅ ${n}번째 탑(${TOWERS[n - 1].name})까지 열었어요.`; }
    catch (e) { $('#openMsg').textContent = '저장하지 못했어요: ' + (e.code || e.message); }
  };
  const ex = $('#examOpen'); ex.checked = !!cfg.examOpen;
  ex.onchange = async () => {
    try { await f.fs.updateDoc(f.fs.doc(f.db, 'classes', cur), { examOpen: ex.checked }); cfg.examOpen = ex.checked; $('#examMsg').textContent = ex.checked ? '✅ 졸업 시험을 열었어요. 학생 화면에 바로 나타나요.' : '✅ 졸업 시험을 닫았어요.'; }
    catch (e) { ex.checked = !ex.checked; $('#examMsg').textContent = '저장하지 못했어요: ' + (e.code || e.message); }
  };
  const setSort = () => $('#sortBtn').textContent = sortBy === 'xp' ? '번호순으로 보기' : '마력순으로 보기';
  setSort(); $('#sortBtn').onclick = () => { sortBy = sortBy === 'xp' ? 'number' : 'xp'; setSort(); draw(); };
  const q = f.fs.collection(f.db, 'classes', cur, 'students');
  unsub = f.fs.onSnapshot(q, snap => { rows = snap.docs.map(d => ({ id: d.id, ...d.data() })); draw(); drawBig(); },
    e => { v.prepend(el('p', 'muted', '학생 기록을 불러오지 못했어요: ' + (e.code || e.message))); });
}

function ago(ts) {
  if (!ts || !ts.toDate) return '-';
  const s = (Date.now() - ts.toDate().getTime()) / 1000;
  if (s < 60) return '방금'; if (s < 3600) return Math.floor(s / 60) + '분 전';
  if (s < 86400) return Math.floor(s / 3600) + '시간 전'; return Math.floor(s / 86400) + '일 전';
}

function draw() {
  const tb = $('#tb'); if (!tb) return;
  const byXp = rows.slice().sort((a, b) => (b.xp || 0) - (a.xp || 0));
  const rankOf = new Map(byXp.map((r, i) => [r.id, i + 1]));
  const list = sortBy === 'xp' ? byXp : rows.slice().sort((a, b) => (a.number || 0) - (b.number || 0));
  // 요약
  const st = $('#stat'); st.innerHTML = '';
  const avg = rows.length ? Math.round(rows.reduce((s, r) => s + (r.xp || 0), 0) / rows.length) : 0;
  const avgCards = rows.length ? (rows.reduce((s, r) => s + (r.cards || []).length, 0) / rows.length).toFixed(1) : 0;
  const active = rows.filter(r => r.updatedAt && r.updatedAt.toDate && Date.now() - r.updatedAt.toDate().getTime() < 10 * 60 * 1000).length;
  [['학생 수', rows.length + '명'], ['지금 활동 중(10분)', active + '명'], ['평균 마력', avg.toLocaleString()], ['평균 카드', avgCards + '장']].forEach(([k, v]) => {
    const d = el('div'); d.append(el('span', 'muted', k), el('b', '', v)); st.append(d);
  });
  const tot = {}; rows.forEach(r => Object.entries(r.wrong || {}).forEach(([c, n]) => tot[c] = (tot[c] || 0) + n));
  const hard = $('#hard'); hard.innerHTML = '';
  const top = Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 10);
  if (!top.length) hard.append(el('span', 'muted', '아직 기록이 없어요.'));
  top.forEach(([c, n]) => { const s = el('span', '', ''); s.append(el('span', 'hz', c), document.createTextNode(`${byC[c] ? byC[c].hun + ' ' + byC[c].eum : ''} ${n}번  `)); hard.append(s); });
  // 표
  tb.innerHTML = '';
  list.forEach(r => {
    const tr = el('tr');
    tr.append(el('td', 'num', rankOf.get(r.id)), el('td', 'num', r.number), el('td', '', ((r.towerCleared || 0) >= 8 || r.hall ? '👑 ' : '') + r.nickname + (r.hall && r.hall.clears > 1 ? ` (${r.hall.clears}회 정복)` : '')), el('td', '', rankName(r.xp || 0)),
      el('td', 'num', (r.xp || 0).toLocaleString()), el('td', 'num', `${(r.cards || []).length} / ✨${(r.shiny || []).length}`));
    const tw = el('td'); const box = el('div', 'tw');
    TOWERS.forEach(t => {
      const stars = [0, 1, 2, 3, 4, 5].map(s => (r.stars || {})[`${t.id}-${s}`] || 0);
      const done = stars.filter(x => x > 0).length, perfect = stars.every(x => x === 3);
      const i = el('i', done === 6 ? (perfect ? 's3' : 's2') : done ? 's1' : '');
      i.title = `${t.name}: ${done}/6단계`; box.append(i);
    });
    tw.append(box); tr.append(tw);
    const et = el('td'), e1 = (r.exam || {})['115'];
    if (e1) {
      et.append(el('b', e1.pass ? 'pass' : 'fail', `${e1.best >= 50 ? '💯 ' : e1.pass ? '🎓 ' : ''}${e1.best}점${e1.best >= 50 ? ' 수석 졸업' : ''}`), el('small', 'muted', ` 최근 ${e1.last} · ${e1.tries}회`));
      if ((e1.wrong || []).length) { const w = el('div', 'exw', '틀림: ' + e1.wrong.join(', ')); w.title = '가장 최근 시험에서 틀린 문항 번호'; et.append(w); }
    } else et.append(el('span', 'muted', '-'));
    tr.append(et);
    const wr = el('td', 'wr');
    Object.entries(r.wrong || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).forEach(([c]) => wr.append(el('span', 'hz', c)));
    tr.append(wr, el('td', 'muted', ago(r.updatedAt)));
    const dt = el('td'); const del = el('button', 'del', '지우기');
    del.onclick = async () => {
      if (!del.classList.contains('arm')) { del.classList.add('arm'); del.textContent = '한 번 더 누르면 삭제'; setTimeout(() => { del.classList.remove('arm'); del.textContent = '지우기'; }, 3000); return; }
      try { await f.fs.deleteDoc(f.fs.doc(f.db, 'classes', cur, 'students', r.id)); } catch (e) { del.textContent = '삭제 실패'; }
    };
    dt.append(del); tr.append(dt); tb.append(tr);
  });
  if (!list.length) { const tr = el('tr'); const td = el('td', 'muted', '아직 입학한 학생이 없어요.'); td.colSpan = 10; tr.append(td); tb.append(tr); }
}

function openBig() { $('#big').classList.add('on'); drawBig(); }
$('#bigClose').onclick = () => $('#big').classList.remove('on');
function drawBig() {
  if (!$('#big').classList.contains('on')) return;
  const c = classes.find(x => x.code === cur);
  $('#bigTitle').textContent = `🏆 ${c ? c.name : cur} 마력 순위`;
  const ol = $('#bigList'); ol.innerHTML = '';
  rows.slice().sort((a, b) => (b.xp || 0) - (a.xp || 0)).slice(0, 10).forEach((r, i) => {
    const li = el('li');
    li.append(el('span', '', i < 3 ? ['🥇', '🥈', '🥉'][i] : String(i + 1)), el('span', '', `${r.nickname} (${r.number}번) · ${rankName(r.xp || 0)}`), el('span', 'x', (r.xp || 0).toLocaleString()));
    ol.append(li);
  });
}

main();
