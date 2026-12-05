/*
 * PetLife+ Firebase 設定
 * ---------------------------------------------------------------
 * 請到 Firebase Console → 專案設定（齒輪）→「一般」→ 你的應用程式 → Web App
 * →「SDK 設定和配置」選「設定 (Config)」，把 firebaseConfig 的值貼到下方。
 *
 * 說明：Web App 的 apiKey 等欄位是「公開識別碼」，本來就會出現在前端網頁中，
 * 可以放進公開的 GitHub Repository；資料安全由 Firestore Security Rules
 * 與 Firebase Authentication 保護（見 firestore.rules）。
 *
 * 切勿把以下內容放進本 Repository：
 *   - Service Account 私密金鑰（JSON 檔，含 "private_key"）
 *   - Firebase Admin SDK 憑證
 *
 * apiKey 或 appId 留空時，網站會自動維持「本機示範模式」（資料存在瀏覽器 localStorage）。
 */
window.PETLIFE_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAMn9KnBiK3nqZWeMfjJ2_p4LgKoF_Y0NU',
  authDomain: 'b02petlife.firebaseapp.com',
  projectId: 'b02petlife',
  storageBucket: 'b02petlife.firebasestorage.app',
  messagingSenderId: '900209828935',
  appId: '1:900209828935:web:af5ca796097b271e1ebd62',
  measurementId: 'G-43RLNDMQV2', // 未使用（未載入 Analytics）
};
