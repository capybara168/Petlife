/* =====================================================================
 * PetLife+ 雲端資料層（Firebase Authentication + Cloud Firestore）
 * ---------------------------------------------------------------------
 * 由 app.js 以一般 <script> 動態載入（僅在 firebase-config.js 已設定時）。
 * 刻意不用 ES Module：直接點兩下開啟 index.html（file://）時瀏覽器會封鎖本機模組檔，
 * 但一般 script 內的 import() 仍可從 gstatic CDN 載入 Firebase SDK。
 *
 * Firestore 結構（家庭為安全邊界，所有寵物資料都放在家庭底下）：
 *   users/{uid}                         個人資料、目前所屬家庭 familyId
 *   invites/{code}                      家庭邀請碼（僅能用代碼 get，無法列舉）
 *   families/{familyId}                 家庭群組（名稱、建立者、目前邀請碼）
 *     members/{uid}                     家庭成員與角色（admin / member）
 *     pets/{petId}                      寵物基本資料
 *     healthRecords/{id}                醫療／健康紀錄（app.js 的 db.medical）
 *     careRecords/{id}                  美容及照護紀錄（db.grooming）
 *     appointments/{id}                 預約紀錄
 *     reminders/{id}                    提醒事項
 *     medications/{planId}              用藥計畫
 *     medicationLogs/{logId}            實際用藥紀錄（只能新增，不可覆寫）
 *     favorites/{placeId}               家庭收藏地點
 *     activity/{id}                     共同管理動態（只能新增）
 *     imports/{key}                     本機資料匯入紀錄（防止重複匯入）
 *
 * 寫入策略：
 *   app.js 原本的程式會直接修改記憶體中的 db 物件再呼叫 save()。
 *   雲端模式下 save() 會呼叫 sync()：與「最後一次從伺服器收到的資料」比對，
 *   只把有變更的文件以 batch 寫入 Firestore（新增 / 修改的欄位 / 刪除），
 *   並自動加上 createdBy / createdAt / updatedBy / updatedAt（伺服器時間）。
 *   寫入失敗時回復成伺服器資料，並回傳 false（不會顯示儲存成功）。
 * ===================================================================== */
window.PetLifeCloudReady = (async () => {
const V = '12.6.0';
const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
const {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  updateProfile, signOut, sendPasswordResetEmail,
} = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`);
const {
  initializeFirestore, doc, collection, getDoc, setDoc, updateDoc, writeBatch, onSnapshot,
  query, orderBy, limit, serverTimestamp, runTransaction, deleteField, Timestamp,
} = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);

/* app.js 的 db 鍵 → Firestore 子集合 */
const COLLS = {
  pets: 'pets',
  medical: 'healthRecords',
  grooming: 'careRecords',
  appointments: 'appointments',
  reminders: 'reminders',
  medications: 'medications',
  favorites: 'favorites',
  medLogs: 'medicationLogs',
};
/* medicationLogs 只在刪除寵物（連帶刪除）時由 sync() 處理；新增一律走 Transaction */
const DELETE_ONLY = new Set(['medLogs']);
const META = ['createdBy', 'createdAt', 'updatedBy', 'updatedAt'];
const MEMBER_COLORS = ['#ffe0b2', '#c8e6c9', '#e1bee7', '#bbdefb', '#ffcdd2', '#fff9c4'];
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVITE_DAYS = 7;
const MAX_BATCH = 450;

/* ---------- 工具 ---------- */
const encId = (id) => encodeURIComponent(String(id));
const decId = (id) => { try { return decodeURIComponent(id); } catch (e) { return id; } };
const isPlainObj = (v) => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Timestamp);
function toPlain(v) {
  if (v instanceof Timestamp) return v.toMillis();
  if (Array.isArray(v)) return v.map(toPlain);
  if (isPlainObj(v)) { const o = {}; for (const k of Object.keys(v)) o[k] = toPlain(v[k]); return o; }
  return v;
}
/* 穩定排序後的 JSON，用於比對資料是否變更 */
function stable(v) {
  if (v === undefined) return 'null';
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}
/* Firestore 不接受 undefined、NaN 與巢狀陣列 */
function clean(v) {
  if (v === undefined) return null;
  if (typeof v === 'number' && !Number.isFinite(v)) return null;
  if (Array.isArray(v)) return v.map((x) => (Array.isArray(x) ? { items: clean(x) } : clean(x)));
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) if (v[k] !== undefined) o[k] = clean(v[k]); return o; }
  return v;
}
function userFields(item) {
  const o = {};
  for (const k of Object.keys(item)) {
    if (k === 'id' || META.includes(k) || k.startsWith('_') || item[k] === undefined) continue;
    o[k] = item[k];
  }
  return o;
}
/* 在原陣列上更新，保留物件參考（避免開著的編輯表單改到舊物件） */
function mergeInto(arr, items) {
  const old = new Map(arr.map((x) => [String(x.id), x]));
  const next = items.map((it) => {
    const o = old.get(String(it.id));
    if (!o) return it;
    for (const k of Object.keys(o)) if (!(k in it)) delete o[k];
    return Object.assign(o, it);
  });
  arr.length = 0; arr.push(...next);
}
function randomCode(n = 8) {
  const a = new Uint32Array(n); crypto.getRandomValues(a);
  return Array.from(a, (x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
}

/* ---------- 錯誤訊息（中文） ---------- */
function friendly(err) {
  const c = err?.code || '';
  const map = {
    'auth/invalid-credential': '電子郵件或密碼錯誤',
    'auth/invalid-login-credentials': '電子郵件或密碼錯誤',
    'auth/wrong-password': '電子郵件或密碼錯誤',
    'auth/user-not-found': '電子郵件或密碼錯誤',
    'auth/email-already-in-use': '此電子郵件已註冊，請直接登入',
    'auth/invalid-email': '電子郵件格式不正確',
    'auth/weak-password': '密碼強度不足（至少 6 個字元）',
    'auth/missing-password': '請輸入密碼',
    'auth/too-many-requests': '嘗試次數過多，請稍後再試',
    'auth/network-request-failed': '網路連線失敗，請確認網路後再試',
    'auth/operation-not-allowed': 'Firebase 尚未啟用「電子郵件／密碼」登入',
    'auth/unauthorized-domain': '此網域尚未加入 Firebase Authentication 的「授權網域」',
    'auth/user-disabled': '此帳號已被停用',
    'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'Firebase apiKey 無效，請檢查 firebase-config.js',
    'auth/invalid-api-key': 'Firebase apiKey 無效，請檢查 firebase-config.js',
    'permission-denied': '權限不足：你沒有存取這筆資料的權限（或安全規則尚未部署）',
    unavailable: '無法連線到雲端資料庫，請確認網路',
    'deadline-exceeded': '雲端資料庫回應逾時，請稍後再試',
    'failed-precondition': '目前無法執行（可能需要網路連線）',
    'resource-exhausted': '已超過 Firebase 免費方案的使用額度，請稍後再試',
    'not-found': '找不到資料（可能已被刪除）',
    'invalid-argument': '資料格式不正確',
    unauthenticated: '登入狀態已失效，請重新登入',
  };
  return map[c] || map[c.replace(/^firestore\//, '')] || (err?.message ? `發生錯誤：${err.message}` : '發生未知錯誤');
}
class AppError extends Error { constructor(msg, extra = {}) { super(msg); this.app = true; Object.assign(this, extra); } }

/* =====================================================================
 * 建立雲端服務
 * hooks: getDb() / render() / toast(msg, cls) / onRemoteActivity(entry)
 * ===================================================================== */
function createCloud(config, hooks) {
  const app = initializeApp(config);
  // 只用電子郵件／密碼登入，不載入 popup/redirect 模組（它需要 http(s)，在 file:// 會卡住）
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  const fs = initializeFirestore(app, {}); // 記憶體快取：共用電腦登出後不會在硬碟留下資料
  const C = {
    state: 'init',          // init | signedOut | noFamily | loading | ready | error
    error: '', notice: '',
    user: null, uid: null, profile: null, familyId: null, myRole: null,
    writing: 0, online: navigator.onLine, fromCache: false, lastSyncAt: 0, lastWriteError: '',
  };
  let userUnsub = null; let memberUnsub = null; let famUnsubs = [];
  const base = {}; const server = {}; const loaded = new Set(); const cacheFlags = {};
  let activityReady = false; let rTimer = null;

  const famRef = () => doc(fs, 'families', C.familyId);
  const sub = (name) => collection(fs, 'families', C.familyId, name);
  const ref = (name, id) => doc(fs, 'families', C.familyId, name, encId(id));
  const scheduleRender = () => { clearTimeout(rTimer); rTimer = setTimeout(() => hooks.render(), 30); };
  const setState = (s, extra = {}) => { Object.assign(C, { state: s }, extra); scheduleRender(); };

  window.addEventListener('online', () => { C.online = true; scheduleRender(); });
  window.addEventListener('offline', () => { C.online = false; scheduleRender(); });

  /* ---------- 監聽：登入狀態 → 使用者文件 → 家庭成員身分 → 家庭資料 ---------- */
  function detachFamily() {
    famUnsubs.forEach((u) => u()); famUnsubs = [];
    if (memberUnsub) { memberUnsub(); memberUnsub = null; }
    loaded.clear(); activityReady = false;
    for (const k of Object.keys(base)) delete base[k];
    for (const k of Object.keys(server)) delete server[k];
    const db = hooks.getDb();
    Object.keys(COLLS).forEach((k) => { if (db[k]) db[k].length = 0; });
    db.activity = []; db.family = { id: '', name: '', code: '', members: [] };
    C.familyId = null; C.myRole = null;
  }
  function detachAll() { detachFamily(); if (userUnsub) { userUnsub(); userUnsub = null; } }

  onAuthStateChanged(auth, (user) => {
    detachAll();
    C.user = user; C.uid = user?.uid || null; C.profile = null;
    if (!user) { setState('signedOut'); return; }
    setState('loading', { error: '' });
    userUnsub = onSnapshot(doc(fs, 'users', user.uid), async (snap) => {
      if (!snap.exists()) {
        if (C.registering) return; // 註冊流程會自行建立個人資料，避免同時寫入兩次
        // 註冊流程中斷（例如網路中斷）時補建個人資料
        try { await createProfile(user, user.displayName || user.email.split('@')[0]); } catch (e) { setState('error', { error: friendly(e) }); }
        return;
      }
      C.profile = snap.data();
      const fid = C.profile.familyId || null;
      if (fid === C.familyId && memberUnsub) return;
      detachFamily();
      if (!fid) { setState('noFamily'); return; }
      watchMembership(fid);
    }, (err) => setState('error', { error: friendly(err) }));
  });

  function watchMembership(fid) {
    C.familyId = fid; setState('loading');
    // 以 Firestore 中的 members/{uid} 判斷是否為家庭成員（不信任前端傳入的 familyId）
    memberUnsub = onSnapshot(doc(fs, 'families', fid, 'members', C.uid), { includeMetadataChanges: true }, (snap) => {
      // 本機尚未經伺服器確認的刪除（可能會被安全規則拒絕並復原）先不處理，等伺服器結果
      if (!snap.exists() && snap.metadata.hasPendingWrites) return;
      if (!snap.exists()) {
        detachFamily();
        setState('noFamily', { notice: '你目前不屬於任何家庭（可能已被管理員移出），請建立或加入家庭。' });
        return;
      }
      C.myRole = snap.data().role;
      if (!famUnsubs.length) attachFamily();
    }, (err) => {
      detachFamily();
      if (err.code === 'permission-denied') setState('noFamily', { notice: '你目前不屬於任何家庭，請建立或加入家庭。' });
      else setState('error', { error: friendly(err) });
    });
  }

  function attachFamily() {
    const G = hooks.getDb;
    const onErr = (what) => (err) => {
      console.error(what, err);
      if (err.code === 'permission-denied') {
        detachFamily();
        setState('noFamily', { notice: `無法讀取${what}（權限不足）：你可能已被移出家庭，或 Firestore 安全規則尚未正確部署。` });
      } else setState('error', { error: `讀取${what}失敗：${friendly(err)}` });
    };
    const markLoaded = (k) => {
      loaded.add(k);
      if (C.state === 'loading' && ['family', 'members', 'activity', ...Object.keys(COLLS)].every((x) => loaded.has(x))) {
        setState('ready', { notice: '' }); C.lastSyncAt = Date.now(); hooks.onReady?.();
      } else scheduleRender();
    };
    const trackMeta = (k, snap) => {
      cacheFlags[k] = snap.metadata.fromCache;
      C.fromCache = Object.values(cacheFlags).some(Boolean);
      if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) C.lastSyncAt = Date.now();
    };

    famUnsubs.push(onSnapshot(famRef(), { includeMetadataChanges: true }, async (snap) => {
      trackMeta('family', snap);
      const d = snap.data() || {};
      Object.assign(G().family, { id: C.familyId, name: d.name || '', code: d.inviteCode || '', ownerId: d.ownerId || '' });
      if (d.inviteCode && C.myRole === 'admin' && G().family._codeFor !== d.inviteCode) {
        G().family._codeFor = d.inviteCode;
        try { const inv = await getDoc(doc(fs, 'invites', d.inviteCode)); G().family.codeExpires = inv.exists() ? inv.data().expiresAt.toMillis() : 0; } catch (e) { G().family.codeExpires = 0; }
      }
      markLoaded('family');
    }, onErr('家庭資料')));

    famUnsubs.push(onSnapshot(sub('members'), { includeMetadataChanges: true }, (snap) => {
      trackMeta('members', snap);
      G().family.members = snap.docs.map((s) => { const m = s.data(); return { id: s.id, name: m.name, email: m.email, phone: m.phone || '', color: m.color, role: m.role === 'admin' ? '管理員' : '成員', joinedAt: toPlain(m.joinedAt) }; })
        .sort((a, b) => (a.role === b.role ? (a.joinedAt || 0) - (b.joinedAt || 0) : a.role === '管理員' ? -1 : 1));
      markLoaded('members');
    }, onErr('家庭成員')));

    famUnsubs.push(onSnapshot(query(sub('activity'), orderBy('ts', 'desc'), limit(80)), { includeMetadataChanges: true }, (snap) => {
      trackMeta('activity', snap);
      const conv = (s) => { const a = s.data({ serverTimestamps: 'estimate' }); return { id: s.id, userId: a.userId, text: a.text, ts: a.ts ? a.ts.toMillis() : Date.now() }; };
      if (activityReady) {
        snap.docChanges().filter((c) => c.type === 'added' && !c.doc.metadata.hasPendingWrites).map((c) => conv(c.doc))
          .filter((a) => a.userId !== C.uid && Date.now() - a.ts < 60000).forEach((a) => hooks.onRemoteActivity?.(a));
      }
      activityReady = true;
      G().activity = snap.docs.map(conv);
      markLoaded('activity');
    }, onErr('家庭動態')));

    for (const [key, coll] of Object.entries(COLLS)) {
      if (!Array.isArray(G()[key])) G()[key] = [];
      famUnsubs.push(onSnapshot(sub(coll), { includeMetadataChanges: true }, (snap) => {
        trackMeta(key, snap);
        const items = snap.docs.map((s) => ({ ...toPlain(s.data({ serverTimestamps: 'estimate' })), id: decId(s.id) }));
        server[key] = items;
        base[key] = new Map(items.map((it) => [String(it.id), stable(userFields(it))]));
        mergeInto(G()[key], items);
        markLoaded(key);
      }, onErr(`資料（${coll}）`)));
    }
  }

  /* ---------- 寫入：比對差異後以 batch 寫入 ---------- */
  function metaCreate() { return { createdBy: C.uid, createdAt: serverTimestamp(), updatedBy: C.uid, updatedAt: serverTimestamp() }; }
  function metaUpdate() { return { updatedBy: C.uid, updatedAt: serverTimestamp() }; }

  function diffOps() {
    const db = hooks.getDb(); const ops = [];
    for (const key of Object.keys(COLLS)) {
      const b = base[key] || new Map(); const seen = new Set();
      for (const it of db[key] || []) {
        if (!it || it.id == null) continue;
        const id = String(it.id); seen.add(id);
        if (DELETE_ONLY.has(key)) continue;
        const f = userFields(it); const s = stable(f);
        if (!b.has(id)) ops.push({ t: 'create', key, id, data: clean(f), s });
        else if (b.get(id) !== s) {
          const prev = JSON.parse(b.get(id)); const ch = {};
          for (const k of Object.keys(f)) if (stable(f[k]) !== stable(prev[k])) ch[k] = clean(f[k]);
          for (const k of Object.keys(prev)) if (!(k in f)) ch[k] = deleteField();
          ops.push({ t: 'update', key, id, data: ch, s });
        }
      }
      for (const id of b.keys()) if (!seen.has(id)) ops.push({ t: 'delete', key, id });
    }
    return ops;
  }

  async function commit(ops) {
    for (let i = 0; i < ops.length; i += MAX_BATCH) {
      const batch = writeBatch(fs);
      for (const op of ops.slice(i, i + MAX_BATCH)) {
        if (op.t === 'create') batch.set(ref(COLLS[op.key], op.id), { ...op.data, ...metaCreate() });
        else if (op.t === 'update') batch.update(ref(COLLS[op.key], op.id), { ...op.data, ...metaUpdate() });
        else if (op.t === 'delete') batch.delete(ref(COLLS[op.key], op.id));
        else if (op.t === 'activity') batch.set(doc(sub('activity')), { userId: C.uid, text: op.text.slice(0, 300), ts: serverTimestamp() });
      }
      await batch.commit();
    }
  }

  /* 寫入包裝：追蹤上傳中數量；離線超過 2.5 秒提示「尚未上傳」 */
  async function tracked(fn) {
    C.writing++; scheduleRender();
    const slow = setTimeout(() => hooks.toast(C.online ? '雲端回應較慢，資料上傳中…' : '目前離線：變更暫存在此分頁，連線後才會上傳雲端（請勿關閉分頁）'), 2500);
    try { const r = await fn(); C.lastWriteError = ''; C.lastSyncAt = Date.now(); return r; }
    catch (e) { if (!e.dup) C.lastWriteError = e.app ? e.message : friendly(e); throw e; }
    finally { clearTimeout(slow); C.writing--; scheduleRender(); }
  }

  /* app.js 的 save() 會呼叫這裡；成功回傳 true，失敗回傳 false 並回復資料 */
  async function sync(activityText) {
    if (C.state !== 'ready') { hooks.toast('尚未連線到雲端資料庫，這次變更沒有儲存'); revert(); return false; }
    const ops = diffOps();
    if (activityText) ops.push({ t: 'activity', text: activityText });
    if (!ops.length) return true;
    // 樂觀更新 base，避免連續儲存時重複送出相同變更
    for (const op of ops) {
      if (op.t === 'create' || op.t === 'update') base[op.key].set(op.id, op.s);
      if (op.t === 'delete') base[op.key].delete(op.id);
    }
    try { await tracked(() => commit(ops)); return true; }
    catch (e) {
      console.error('sync failed', e);
      revert(); hooks.toast(`雲端儲存失敗：${friendly(e)}（變更已復原）`); hooks.render();
      return false;
    }
  }
  function revert() {
    const db = hooks.getDb();
    for (const key of Object.keys(COLLS)) {
      if (!server[key]) continue;
      base[key] = new Map(server[key].map((it) => [String(it.id), stable(userFields(it))]));
      mergeInto(db[key], server[key].map((it) => ({ ...it })));
    }
  }

  async function addActivity(text) {
    try { await setDoc(doc(sub('activity')), { userId: C.uid, text: text.slice(0, 300), ts: serverTimestamp() }); } catch (e) { console.warn('activity', e); }
  }

  /* ---------- 帳號 ---------- */
  async function createProfile(user, name) {
    await setDoc(doc(fs, 'users', user.uid), { displayName: name.slice(0, 30), email: user.email, familyId: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
  async function register(name, email, password) {
    C.registering = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      try { await updateProfile(cred.user, { displayName: name }); } catch (e) { /* 非必要 */ }
      await createProfile(cred.user, name);
      return cred.user;
    } finally { C.registering = false; }
  }
  const login = (email, password) => signInWithEmailAndPassword(auth, email, password);
  const logout = () => signOut(auth);
  const resetPassword = (email) => sendPasswordResetEmail(auth, email);

  /* ---------- 家庭 ---------- */
  const myName = () => (C.profile?.displayName || C.user?.displayName || C.user?.email?.split('@')[0] || '我').slice(0, 30);

  async function createFamily(name) {
    const fRef = doc(collection(fs, 'families'));
    const batch = writeBatch(fs);
    batch.set(fRef, { name: name.slice(0, 40), ownerId: C.uid, inviteCode: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: C.uid });
    batch.set(doc(fs, 'families', fRef.id, 'members', C.uid), { uid: C.uid, name: myName(), email: C.user.email, role: 'admin', color: MEMBER_COLORS[0], phone: '', joinedAt: serverTimestamp() });
    batch.update(doc(fs, 'users', C.uid), { familyId: fRef.id, updatedAt: serverTimestamp() });
    await tracked(() => batch.commit());
    C.familyId = null; // 讓使用者文件監聽重新掛上家庭
    setTimeout(() => setDoc(doc(fs, 'families', fRef.id, 'activity', `founded_${C.uid}`), { userId: C.uid, text: '建立了家庭群組', ts: serverTimestamp() }).catch(() => {}), 800);
    return fRef.id;
  }

  async function joinFamily(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{8}$/.test(code)) throw new AppError('邀請碼格式不正確（8 碼英數字）');
    let inv;
    try { inv = await getDoc(doc(fs, 'invites', code)); } catch (e) { throw new AppError(friendly(e)); }
    if (!inv.exists()) throw new AppError('邀請碼無效或已被停用');
    const d = inv.data();
    if (d.expiresAt.toMillis() < Date.now()) throw new AppError('邀請碼已過期，請向管理員索取新的邀請碼');
    const fid = d.familyId;
    if (fid === C.familyId) throw new AppError('你已經是這個家庭的成員');
    let already = false;
    try { already = (await getDoc(doc(fs, 'families', fid, 'members', C.uid))).exists(); } catch (e) { already = false; }
    const batch = writeBatch(fs);
    if (!already) {
      batch.set(doc(fs, 'families', fid, 'members', C.uid), { uid: C.uid, name: myName(), email: C.user.email, role: 'member', color: MEMBER_COLORS[Math.floor(Math.random() * MEMBER_COLORS.length)], phone: '', joinedAt: serverTimestamp(), inviteCode: code });
    }
    batch.update(doc(fs, 'users', C.uid), { familyId: fid, updatedAt: serverTimestamp() });
    await tracked(() => batch.commit());
    setTimeout(() => setDoc(doc(collection(fs, 'families', fid, 'activity')), { userId: C.uid, text: '透過邀請碼加入了家庭', ts: serverTimestamp() }).catch(() => {}), 800);
    return d.familyName || '';
  }

  async function regenInvite() {
    const old = hooks.getDb().family.code;
    for (let attempt = 0; attempt < 3; attempt++) {
      const code = randomCode(8);
      const batch = writeBatch(fs);
      batch.set(doc(fs, 'invites', code), { familyId: C.familyId, familyName: hooks.getDb().family.name.slice(0, 40), createdBy: C.uid, createdAt: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + INVITE_DAYS * 864e5) });
      batch.update(famRef(), { inviteCode: code, ...metaUpdate() });
      try {
        await tracked(() => batch.commit());
        if (old) deleteInvite(old);
        hooks.getDb().family._codeFor = null;
        return code;
      } catch (e) { if (e.code !== 'permission-denied' || attempt === 2) throw e; } // 代碼碰撞時重試
    }
    return null;
  }
  async function deleteInvite(code) { try { const b = writeBatch(fs); b.delete(doc(fs, 'invites', code)); await b.commit(); } catch (e) { console.warn('invite cleanup', e); } }
  async function revokeInvite() {
    const old = hooks.getDb().family.code;
    await tracked(() => updateDoc(famRef(), { inviteCode: null, ...metaUpdate() }));
    if (old) deleteInvite(old);
  }
  const renameFamily = (name) => tracked(() => updateDoc(famRef(), { name: name.slice(0, 40), ...metaUpdate() }));
  const updateMember = (uid, data) => tracked(() => updateDoc(doc(fs, 'families', C.familyId, 'members', uid), data));
  async function removeMember(uid) {
    const b = writeBatch(fs); b.delete(doc(fs, 'families', C.familyId, 'members', uid));
    await tracked(() => b.commit());
  }
  async function leaveFamily() {
    const fid = C.familyId;
    const b = writeBatch(fs);
    b.delete(doc(fs, 'families', fid, 'members', C.uid));
    b.update(doc(fs, 'users', C.uid), { familyId: null, updatedAt: serverTimestamp() });
    await addActivity('離開了家庭');
    await tracked(() => b.commit());
  }
  async function updateMyName(name) {
    await tracked(() => updateDoc(doc(fs, 'users', C.uid), { displayName: name.slice(0, 30), updatedAt: serverTimestamp() }));
  }

  /* ---------- 用藥紀錄：Transaction 防止同一時段重複完成 ---------- */
  async function recordMedLog(log) {
    const id = log.slotKey ? `${log.planId}_${log.slotKey}` : doc(sub('medicationLogs')).id;
    const r = doc(fs, 'families', C.familyId, 'medicationLogs', id);
    const data = {
      petId: log.petId, planId: log.planId, medName: log.medName.slice(0, 60), slotKey: log.slotKey || null, scheduledAt: log.scheduledAt || null,
      givenAt: log.givenAt, dose: (log.dose || '').slice(0, 60), status: log.status, byUid: C.uid, byName: myName(), note: (log.note || '').slice(0, 300), createdAt: serverTimestamp(),
    };
    if (!C.online) throw new AppError('目前離線：餵藥紀錄需要連線才能確認是否已有家人完成，請連線後再試');
    await tracked(() => runTransaction(fs, async (tx) => {
      if (log.slotKey) {
        const s = await tx.get(r);
        if (s.exists()) { const d = s.data(); throw new AppError(`這個時段已由 ${d.byName} 於 ${String(d.givenAt).replace('T', ' ')} 完成，不會重複記錄`, { dup: true }); }
      }
      tx.set(r, data);
    }));
    addActivity(`${log.status === 'done' ? '完成餵藥' : '略過用藥'}「${log.medName}」（${log.petName}）`);
    return id;
  }

  /* ---------- 本機資料移轉到雲端 ---------- */
  async function migrateLocal(local) {
    const key = `local-${String(local.family?.id || 'unknown').replace(/[^A-Za-z0-9_-]/g, '')}`;
    const pets = local.pets || [];
    const idMap = new Map(pets.map((p) => [p.id, `${key}_${p.id}`.replace(/[^A-Za-z0-9_-]/g, '_')]));
    const remap = (r) => ({ ...r, petId: idMap.get(r.petId) || r.petId, by: C.uid });
    const nid = (id) => `${key}_${id}`.replace(/[^A-Za-z0-9_-]/g, '_');
    const groups = {
      pets: pets.map((p) => ({ ...p, id: idMap.get(p.id) })),
      medical: (local.medical || []).filter((r) => idMap.has(r.petId)).map((r) => ({ ...remap(r), id: nid(r.id) })),
      grooming: (local.grooming || []).filter((r) => idMap.has(r.petId)).map((r) => ({ ...remap(r), id: nid(r.id) })),
      appointments: (local.appointments || []).filter((r) => idMap.has(r.petId)).map((r) => ({ ...remap(r), id: nid(r.id) })),
      reminders: (local.reminders || []).filter((r) => idMap.has(r.petId)).map((r) => { const x = { ...remap(r), id: nid(r.id) }; delete x.by; return x; }),
      medications: (local.medications || []).filter((r) => idMap.has(r.petId)).map((r) => ({ ...remap(r), id: nid(r.id) })),
      favorites: (local.favorites || []).map((f) => ({ ...f })),
    };
    const total = Object.values(groups).reduce((s, a) => s + a.length, 0);
    if (!total) throw new AppError('本機沒有可匯入的資料');
    if (total > 400) throw new AppError(`本機資料共 ${total} 筆，超過單次匯入上限 400 筆`);
    if (pets.length > 15) throw new AppError('本機寵物超過 15 隻，超過單次匯入上限');
    const batch = writeBatch(fs);
    // 匯入紀錄與資料在同一個 batch：若已匯入過，安全規則拒絕整批寫入，不會產生重複資料
    batch.set(doc(fs, 'families', C.familyId, 'imports', key), { createdBy: C.uid, createdAt: serverTimestamp(), count: total });
    for (const [k, arr] of Object.entries(groups)) {
      for (const it of arr) {
        const f = clean(userFields(it));
        if (k === 'pets') { delete f.by; }
        batch.set(ref(COLLS[k], it.id), { ...f, ...metaCreate() });
      }
    }
    try { await tracked(() => batch.commit()); }
    catch (e) {
      if (e.code === 'permission-denied') {
        let dup = false; try { dup = (await getDoc(doc(fs, 'families', C.familyId, 'imports', key))).exists(); } catch (x) { /* ignore */ }
        if (dup) throw new AppError('這份本機資料已經匯入過這個家庭，為避免重複不再匯入');
      }
      throw e;
    }
    addActivity(`從本機匯入了 ${pets.length} 隻寵物與 ${total - pets.length} 筆紀錄`);
    return { key, total, pets: pets.length };
  }

  Object.assign(C, {
    sync, register, login, logout, resetPassword, createFamily, joinFamily, regenInvite, revokeInvite, renameFamily,
    updateMember, removeMember, leaveFamily, updateMyName, recordMedLog, migrateLocal, addActivity, friendly,
    isAdmin: () => C.myRole === 'admin',
    syncStatus() {
      if (C.state !== 'ready') return { cls: 'wait', text: '連線中…' };
      if (C.writing && !C.online) return { cls: 'warn', text: '離線：變更等待上傳' };
      if (C.writing) return { cls: 'wait', text: '上傳中…' };
      if (!C.online || C.fromCache) return { cls: 'warn', text: '離線：顯示暫存資料' };
      if (C.lastWriteError) return { cls: 'err', text: '上次儲存失敗' };
      return { cls: 'ok', text: '已與雲端同步' };
    },
  });
  return C;
}

return { createCloud, randomCode, friendly };
})();
