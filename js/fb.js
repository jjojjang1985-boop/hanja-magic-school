// Firebase 연결: 학생 익명 로그인, 반 참가, 기록 저장, 실시간 랭킹
import { firebaseConfig } from './firebase-config.js';

const V = '11.0.2';
let fb = null;      // { auth, db, fs }
let ready = null;

export function initFirebase() {
  if (ready) return ready;
  ready = (async () => {
    try {
      const appMod = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
      const authMod = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`);
      const fs = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
      const app = appMod.initializeApp(firebaseConfig);
      const auth = authMod.getAuth(app);
      const db = fs.getFirestore(app);
      fb = { app, auth, authMod, db, fs };
      return fb;
    } catch (e) {
      console.warn('[hanja] Firebase를 불러오지 못했어요', e);
      fb = null;
      return null;
    }
  })();
  return ready;
}

export async function signInStudent() {
  const f = await initFirebase();
  if (!f) return null;
  if (f.auth.currentUser) return f.auth.currentUser;
  try {
    const cred = await f.authMod.signInAnonymously(f.auth);
    return cred.user;
  } catch (e) {
    console.warn('[hanja] 익명 로그인 실패', e);
    return null;
  }
}

export async function classExists(code) {
  const f = await initFirebase();
  if (!f) return null;
  await signInStudent();
  try {
    const snap = await f.fs.getDoc(f.fs.doc(f.db, 'classes', code));
    return snap.exists() ? snap.data() : false;
  } catch (e) {
    console.warn('[hanja] 반 확인 실패', e);
    return null;
  }
}

// 학생 기록 저장 (같은 내용이면 건너뜀, 너무 잦으면 묶어서)
let pending = null, timer = null, lastJson = '';
export function saveStudent(profile, progress) {
  pending = { profile, progress };
  clearTimeout(timer);
  timer = setTimeout(flush, 30000);   // 30초마다 모아서 저장 (단계를 마칠 때·창을 닫을 때는 바로 저장)
}
async function flush() {
  if (!pending) return;
  const { profile, progress } = pending; pending = null;
  const f = await initFirebase();
  if (!f || !profile.classCode) return;
  const user = await signInStudent();
  if (!user) return;
  const data = {
    nickname: String(profile.nickname).slice(0, 10),
    number: Math.max(1, Math.min(40, parseInt(profile.number, 10) || 1)),
    xp: Math.max(0, Math.min(1000000, Math.round(progress.xp || 0))),
    cards: progress.cards || [],
    shiny: progress.shiny || [],
    stars: progress.stars || {},
    wrong: progress.wrong || {},
    towerCleared: progress.towerCleared || 0,
  };
  if (progress.hall) data.hall = {   // 명예의 전당 기록 (다시 모험해도 남아요)
    xp: Math.max(0, Math.min(1000000, Math.round(progress.hall.xp || 0))),
    tier: String(progress.hall.tier || '').slice(0, 10),
    clears: Math.max(1, Math.min(99, progress.hall.clears || 1)),
    at: Math.round(progress.hall.at || 0),
  };
  if (progress.exam) {   // 졸업 시험 결과 (회차별)
    data.exam = {};
    for (const [k, e] of Object.entries(progress.exam).slice(0, 10)) {
      if (!e || !/^\d{1,4}$/.test(k)) continue;
      data.exam[k] = { best: Math.max(0, Math.min(50, e.best | 0)), last: Math.max(0, Math.min(50, e.last | 0)), tries: Math.max(1, Math.min(999, e.tries | 0)),
        pass: !!e.pass, at: Math.round(e.at || 0), wrong: (e.wrong || []).map(n => n | 0).filter(n => n >= 1 && n <= 50).slice(0, 50) };
    }
  }
  const json = JSON.stringify(data);
  if (json === lastJson) return;
  lastJson = json;
  try {
    await f.fs.setDoc(f.fs.doc(f.db, 'classes', profile.classCode, 'students', user.uid),
      { ...data, updatedAt: f.fs.serverTimestamp() });
  } catch (e) {
    console.warn('[hanja] 저장 실패', e);
    lastJson = '';
  }
}
export function flushNow() { clearTimeout(timer); return flush(); }

// 실시간 반 랭킹
export async function watchRanking(code, cb) {
  const f = await initFirebase();
  if (!f || !code) return () => {};
  await signInStudent();
  const q = f.fs.query(f.fs.collection(f.db, 'classes', code, 'students'), f.fs.orderBy('xp', 'desc'), f.fs.limit(15));
  return f.fs.onSnapshot(q, snap => {
    cb(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  }, e => console.warn('[hanja] 랭킹 연결 실패', e));
}

// 명예의 전당: 최종 결전을 깬 학생들 (기록된 마력 순)
export async function watchHall(code, cb) {
  const f = await initFirebase();
  if (!f || !code) return () => {};
  await signInStudent();
  const q = f.fs.query(f.fs.collection(f.db, 'classes', code, 'students'), f.fs.orderBy('hall.xp', 'desc'), f.fs.limit(10));
  return f.fs.onSnapshot(q, snap => cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))), e => console.warn('[hanja] 명예의 전당 연결 실패', e));
}

// 반 설정(선생님이 연 탑 범위) 실시간으로 받기
export async function watchClassCfg(code, cb) {
  const f = await initFirebase();
  if (!f || !code) return () => {};
  await signInStudent();
  return f.fs.onSnapshot(f.fs.doc(f.db, 'classes', code), snap => cb(snap.exists() ? snap.data() : {}), e => console.warn('[hanja] 반 설정 연결 실패', e));
}

export function myUid() { return fb && fb.auth.currentUser ? fb.auth.currentUser.uid : null; }
