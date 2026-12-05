/* =====================================================================
 * PetLife+ 智慧寵物生活管理系統 — 網頁示意版
 * ---------------------------------------------------------------------
 * 模組一：寵物健康與美容照護管理（醫療紀錄、美容照護紀錄、線上預約、通知提醒）
 * 模組二：智慧地圖整合服務（地圖查詢、分類篩選、導航與路線規劃）
 *         ・Google Maps JavaScript API + Places API (New) + Directions
 *         ・未設定金鑰時自動改用 OpenStreetMap / Overpass / OSRM
 * 模組三：家庭共同管理（家庭群組綁定、資訊即時同步）
 * 模組四：用藥管理（用藥計畫 + 實際用藥歷史紀錄）
 * 資料層：
 *   ・雲端模式：Firebase Authentication + Cloud Firestore（cloud.js），家人跨裝置即時同步
 *   ・本機示範模式：localStorage（未設定 firebase-config.js 或使用者選擇時），跨分頁同步
 * 通知：瀏覽器 Notification API（模擬 Firebase Cloud Messaging）
 * ===================================================================== */

const CFG = window.PETLIFE_CONFIG || {};
const $ = (s, el = document) => el.querySelector(s);
const uid = () => { const a = new Uint32Array(3); crypto.getRandomValues(a); return Array.from(a, (x) => x.toString(36).padStart(7, '0')).join('').slice(0, 18); };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const store = {
  get(k, s = localStorage) { try { return s.getItem(k); } catch (e) { return null; } },
  set(k, v, s = localStorage) { try { v == null ? s.removeItem(k) : s.setItem(k, v); } catch (e) { /* ignore */ } },
};

/* ---------- 日期工具 ---------- */
const toDate = (s) => (s ? new Date(s.length === 10 ? s + 'T00:00' : s) : null);
const localISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const localDate = (d) => localISO(d).slice(0, 10);
function dOff(days, time = '10:00') { const d = new Date(); d.setDate(d.getDate() + days); return `${localDate(d)}T${time}`; }
const fmtDate = (s) => { const d = toDate(s); return d ? `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}` : '—'; };
const fmtTime = (s) => { const d = toDate(s); return d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : ''; };
const fmtDT = (s) => (s ? `${fmtDate(s)} ${fmtTime(s)}` : '—');
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
function dayDiff(s) { const d = toDate(s); const t = new Date(); t.setHours(0, 0, 0, 0); const x = new Date(d); x.setHours(0, 0, 0, 0); return Math.round((x - t) / 864e5); }
function rel(s) {
  if (!s) return ''; const n = dayDiff(s);
  if (n === 0) return '今天'; if (n === 1) return '明天'; if (n === 2) return '後天'; if (n === -1) return '昨天';
  return n > 0 ? `${n} 天後` : `${-n} 天前`;
}
function relWhen(s) {
  const n = dayDiff(s); const d = toDate(s);
  if (n >= 0 && n <= 2) return `${rel(s)} ${fmtTime(s)}`;
  if (n > 2 && n < 7) return `週${WEEK[d.getDay()]} ${fmtTime(s)}`;
  if (n >= 7 && n < 14) return `下週${WEEK[d.getDay()]} ${fmtTime(s)}`;
  return `${d.getMonth() + 1}/${d.getDate()} ${fmtTime(s)}`;
}
function ago(ts) {
  const m = Math.round((Date.now() - ts) / 6e4);
  if (m < 1) return '剛剛'; if (m < 60) return `${m} 分鐘前`;
  const h = Math.round(m / 60); if (h < 24) return `${h} 小時前`;
  return `${Math.round(h / 24)} 天前`;
}
function age(birthday) {
  const b = toDate(birthday); if (!b) return '';
  const n = new Date(); let months = (n.getFullYear() - b.getFullYear()) * 12 + n.getMonth() - b.getMonth();
  if (n.getDate() < b.getDate()) months--;
  return months >= 12 ? `${Math.floor(months / 12)} 歲 ${months % 12} 個月` : `${Math.max(months, 0)} 個月`;
}
const money = (n) => (n ? `$${Number(n).toLocaleString()}` : '—');
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

/* ---------- 圖示（Lucide 風格線條圖示，ISC 授權；內嵌 SVG，不依賴外部 CDN） ---------- */
const ICONS = {
  home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  map: '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
  bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
  paw: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>',
  stethoscope: '<path d="M11 2v2"/><path d="M5 2v2"/><path d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1"/><path d="M8 15a6 6 0 0 0 12 0v-3"/><circle cx="20" cy="10" r="2"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  calendarCheck: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  siren: '<path d="M7 18v-6a5 5 0 1 1 10 0v6"/><path d="M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z"/><path d="M21 12h1"/><path d="M18.5 4.5 18 5"/><path d="M2 12h1"/><path d="M12 2v1"/><path d="m4.929 4.929.707.707"/><path d="M12 12v6"/>',
  bed: '<path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>',
  utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  trees: '<path d="M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z"/><path d="M7 16v6"/><path d="M13 19v3"/><path d="M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  heartPulse: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  navigation: '<polygon points="3 11 22 2 13 21 11 13 3 11"/>',
  locate: '<line x1="2" x2="5" y1="12" y2="12"/><line x1="19" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="5"/><line x1="12" x2="12" y1="19" y2="22"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  searchX: '<path d="m13.5 8.5-5 5"/><path d="m8.5 8.5 5 5"/><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
  rotate: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  walk: '<path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"/><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"/><path d="M16 17h4"/><path d="M4 13h4"/>',
  bike: '<circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>',
  list: '<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  sort: '<path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="m21 8-4-4-4 4"/><path d="M17 4v16"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  printer: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  syringe: '<path d="m18 2 4 4"/><path d="m17 7 3-3"/><path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"/><path d="m9 11 4 4"/><path d="m5 19-3 3"/><path d="m14 4 6 6"/>',
  pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
  trend: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  alarm: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/><path d="M6.38 18.7 4 21"/><path d="M17.64 18.67 20 21"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  checkSquare: '<path d="M21 10.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12.5"/><path d="m9 11 3 3L22 4"/>',
  square: '<rect width="18" height="18" x="3" y="3" rx="2"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  key: '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
  crown: '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
  note: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  flask: '<path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/>',
  grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  arrowLeft: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  clipboard: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
  loader: '<path d="M21 12a9 9 0 1 1-6.219-8.56"/>',
  door: '<path d="M13 4h3a2 2 0 0 1 2 2v14"/><path d="M2 20h3"/><path d="M13 20h9"/><path d="M10 12v.01"/><path d="M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  bone: '<path d="M17 10c.7-.7 1.69 0 2.5 0a2.5 2.5 0 1 0 0-5 .5.5 0 0 1-.5-.5 2.5 2.5 0 1 0-5 0c0 .81.7 1.8 0 2.5l-7 7c-.7.7-1.69 0-2.5 0a2.5 2.5 0 0 0 0 5c.28 0 .5.22.5.5a2.5 2.5 0 1 0 5 0c0-.81-.7-1.8 0-2.5Z"/>',
  droplet: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
  ruler: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/>',
  dog: '<path d="M11.25 16.25h1.5L12 17z"/><path d="M16 14v.5"/><path d="M4.42 11.247A13.152 13.152 0 0 0 4 14.556C4 18.728 7.582 21 12 21s8-2.272 8-6.444a11.702 11.702 0 0 0-.493-3.309"/><path d="M8 14v.5"/><path d="M8.5 8.5c-.384 1.05-1.083 2.028-2.344 2.5-1.931.722-3.576-.297-3.656-1-.113-.994 1.177-6.53 4-7 1.923-.321 3.651.845 3.651 2.235A7.497 7.497 0 0 1 14 5.277c0-1.39 1.844-2.598 3.767-2.277 2.823.47 4.113 6.006 4 7-.08.703-1.725 1.722-3.656 1-1.261-.472-1.855-1.45-2.239-2.5"/>',
  cat: '<path d="M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7 1.39-.58 4.72.23 6.5 2.23A9.04 9.04 0 0 1 12 5Z"/><path d="M8 14v.5"/><path d="M16 14v.5"/><path d="M11.25 16.25h1.5L12 17l-.75-.75Z"/>',
  rabbit: '<path d="M13 16a3 3 0 0 1 2.24 5"/><path d="M18 12h.01"/><path d="M18 21h-8a4 4 0 0 1-4-4 7 7 0 0 1 7-7h.2L9.6 6.4a1 1 0 1 1 2.8-2.8L15.8 7h.2c3.3 0 6 2.7 6 6v1a2 2 0 0 1-2 2h-1a3 3 0 0 0-3 3"/><path d="M20 8.54V4a2 2 0 1 0-4 0v3"/><path d="M7.612 12.524a3 3 0 1 0-1.6 4.3"/>',
  bird: '<path d="M16 7h.01"/><path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20"/><path d="m20 7 2 .5-2 .5"/><path d="M10 18v3"/><path d="M14 17.75V21"/><path d="M7 18a6 6 0 0 0 3.84-10.61"/>',
  sync: '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>',
  lightbulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
};
/** 回傳內嵌 SVG 圖示；extra 可加 'fill'（實心）或 'spin'（旋轉） */
const ic = (name, size = 18, extra = '') => `<svg class="i ${extra}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ICONS.pin}</svg>`;
/* 舊資料（通知標題、動態）裡可能存有 Emoji，顯示時統一移除 */
const noEmoji = (s) => String(s ?? '').replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}️‍⃣]/gu, '').replace(/^\s+/, '').replace(/\s{2,}/g, ' ');

/* ---------- 常數 ---------- */
const SPECIES = { 狗: 'dog', 貓: 'cat', 兔: 'rabbit', 鳥: 'bird', 鼠: 'paw', 其他: 'paw' };
const PET_COLORS = ['#ffe0b2', '#c8e6c9', '#e1bee7', '#ffcdd2', '#bbdefb', '#fff9c4'];
const MED_TYPES = ['看診', '疫苗', '驅蟲', '健康檢查', '回診追蹤', '手術', '牙科', '用藥', '其他'];
const GROOM_TYPES = ['洗澡', '美容剪毛', '修毛', '剪指甲', '清耳朵', '刷牙', '擠肛門腺', 'SPA', '其他'];
const REPEAT = { none: '不重複', daily: '每天', weekly: '每週', monthly: '每月', yearly: '每年' };
const APPT_STATUS = { pending: ['待確認', 'orange'], confirmed: ['已確認', 'green'], done: ['已完成', ''], cancelled: ['已取消', 'red'] };
const MEMBER_COLORS = ['#ffe0b2', '#c8e6c9', '#e1bee7', '#bbdefb', '#ffcdd2', '#fff9c4'];
// 與智慧地圖分類共用 Pastel 色系：醫療＝珊瑚紅、美容＝奶茶棕、預約＝天空藍、日常照護＝鼠尾草綠
const KIND_COLOR = { med: '#E98282', groom: '#D9A36C', appt: '#76A9D4', rem: '#79B99A' };

const NAV = [
  ['主要功能'],
  ['home', 'home', '首頁'],
  ['map', 'map', '智慧地圖'],
  ['notifications', 'bell', '通知提醒'],
  ['照護管理'],
  ['pets', 'paw', '寵物檔案'],
  ['medical', 'stethoscope', '醫療紀錄'],
  ['meds', 'pill', '用藥管理'],
  ['grooming', 'scissors', '美容照護'],
  ['appointments', 'calendar', '診所預約'],
  ['家庭與帳號'],
  ['family', 'users', '家庭共同管理'],
  ['me', 'user', '我的'],
  ['settings', 'settings', '設定'],
];
const TAB_NAV = [['home', 'home', '首頁'], ['map', 'map', '地圖'], ['notifications', 'bell', '通知'], ['me', 'user', '我的']];
const TITLES = { home: 'PetLife+', map: '智慧地圖', notifications: '通知提醒', pets: '寵物檔案', pet: '寵物檔案', medical: '醫療紀錄', meds: '用藥管理', grooming: '美容照護', appointments: '診所預約', family: '家庭共同管理', me: '我的', settings: '設定' };

/* =====================================================================
 * 資料層（對應 ER Model：User / Pet / Family_Member / Medical_Record /
 *        Grooming_Record / Appointment / Location）
 * ===================================================================== */
const KEY = 'petlife.v2';
const SESSION = 'petlife.session';

/* 執行模式：firebase-config.js 已填入設定 → 雲端模式；否則（或使用者選擇）→ 本機示範模式 */
const FB_CFG = window.PETLIFE_FIREBASE_CONFIG || {};
const FB_CONFIGURED = !!(FB_CFG.apiKey && FB_CFG.appId && FB_CFG.projectId);
const MODE = FB_CONFIGURED && store.get('petlife.mode') !== 'local' ? 'cloud' : 'local';
const isCloud = () => MODE === 'cloud';
let Cloud = null;          // cloud.js 建立的雲端服務
let cloudBootError = '';   // Firebase SDK 載入失敗時的訊息
function emptyDb() {
  return { version: 2, family: { id: '', name: '', code: '', members: [] }, pets: [], medical: [], grooming: [], appointments: [], reminders: [], medications: [], medLogs: [], notifications: [], favorites: [], activity: [], updatedAt: Date.now(), updatedBy: null };
}

function seed() {
  const members = [
    { id: 'm1', name: '媽媽', email: 'mom@petlife.demo', password: '1234', phone: '0912-345-678', role: '管理員', color: MEMBER_COLORS[0] },
    { id: 'm2', name: '爸爸', email: 'dad@petlife.demo', password: '1234', phone: '0922-111-222', role: '成員', color: MEMBER_COLORS[1] },
    { id: 'm3', name: '小雯', email: 'wen@petlife.demo', password: '1234', phone: '0933-555-666', role: '成員', color: MEMBER_COLORS[2] },
  ];
  const now = Date.now();
  const L = (name, type, addr, lat, lng, phone) => ({ placeKey: 'demo:' + name, place: name, placeType: type, addr, lat, lng, phone });
  const vet = L('快樂動物醫院', 'vet', '桃園市龜山區文化一路（示意）', 25.0352, 121.3871, '03-327-0000');
  const salon = L('汪星人美容沙龍', 'grooming', '桃園市龜山區復興一路（示意）', 25.0301, 121.3920, '03-328-0000');
  const cat = L('喵喵貓專科醫院', 'vet', '桃園市林口區文化三路（示意）', 25.0705, 121.3655, '03-397-0000');
  return {
    version: 2,
    family: { id: 'f1', name: '溫馨小家庭', code: genCode(), members },
    pets: [
      { id: 'p1', name: '豆豆', species: '狗', breed: '柴犬', gender: '公', birthday: '2021-03-15', weight: 10.5, chip: '900123456789012', neutered: '是', color: PET_COLORS[0], notes: '對雞肉過敏；散步容易暴衝。' },
      { id: 'p2', name: '咪咪', species: '貓', breed: '米克斯', gender: '母', birthday: '2022-07-01', weight: 4.2, chip: '900987654321098', neutered: '是', color: PET_COLORS[1], notes: '怕吹風機，美容前需先安撫。' },
    ],
    medical: [
      { id: uid(), petId: 'p1', date: dOff(-210).slice(0, 10), type: '疫苗', clinic: vet.place, title: '狂犬病疫苗', detail: '年度施打，無不良反應', medication: '', cost: 400, weight: 9.8, nextDate: dOff(1).slice(0, 10), by: 'm1' },
      { id: uid(), petId: 'p1', date: dOff(-32).slice(0, 10), type: '看診', clinic: vet.place, title: '皮膚炎', detail: '背部紅疹，需保持乾燥', medication: '外用藥膏、口服抗生素 7 天', cost: 1250, weight: 10.3, nextDate: '', by: 'm2' },
      { id: uid(), petId: 'p1', date: dOff(-3).slice(0, 10), type: '回診追蹤', clinic: vet.place, title: '皮膚炎回診', detail: '已改善，停藥觀察', medication: '', cost: 500, weight: 10.5, nextDate: '', by: 'm1' },
      { id: uid(), petId: 'p2', date: dOff(-60).slice(0, 10), type: '健康檢查', clinic: cat.place, title: '年度健檢', detail: '血檢正常，牙結石輕微', medication: '', cost: 2800, weight: 4.0, nextDate: '', by: 'm1' },
      { id: uid(), petId: 'p2', date: dOff(-25).slice(0, 10), type: '驅蟲', clinic: cat.place, title: '體內外驅蟲', detail: '滴劑', medication: '蚤不到滴劑', cost: 650, weight: 4.2, nextDate: dOff(5).slice(0, 10), by: 'm3' },
    ],
    grooming: [
      { id: uid(), petId: 'p1', date: dOff(-14).slice(0, 10), type: '洗澡', shop: salon.place, detail: '洗澡＋修腳底毛', cost: 800, nextDate: dOff(14).slice(0, 10), by: 'm2' },
      { id: uid(), petId: 'p2', date: dOff(-7).slice(0, 10), type: '剪指甲', shop: '在家', detail: '由小雯協助', cost: 0, nextDate: '', by: 'm3' },
      { id: uid(), petId: 'p1', date: dOff(-45).slice(0, 10), type: '美容剪毛', shop: salon.place, detail: '夏季修剪', cost: 1500, nextDate: '', by: 'm1' },
    ],
    appointments: [
      { id: uid(), petId: 'p1', datetime: dOff(1, '10:00'), service: '狂犬病疫苗施打', ...vet, status: 'confirmed', notes: '記得帶疫苗手冊', by: 'm1', online: true },
      { id: uid(), petId: 'p1', datetime: dOff(((9 - new Date().getDay()) % 7) + 7, '14:00'), service: '寵物洗澡與修毛', ...salon, status: 'confirmed', notes: '', by: 'm2', online: true },
      { id: uid(), petId: 'p2', datetime: dOff(10, '10:30'), service: '牙科檢查', ...cat, status: 'pending', notes: '', by: 'm3', online: false },
      { id: uid(), petId: 'p1', datetime: dOff(-3, '16:00'), service: '皮膚炎回診', ...vet, status: 'done', notes: '', by: 'm1', online: true },
    ],
    reminders: [
      { id: uid(), petId: 'p1', title: '餵心絲蟲預防藥', kind: 'med', due: dOff(2, '20:00'), repeat: 'monthly', done: false, notified: false, note: '' },
      { id: uid(), petId: 'p2', title: '清貓砂', kind: 'rem', due: dOff(0, '21:00'), repeat: 'daily', done: false, notified: false, note: '' },
      { id: uid(), petId: 'p1', title: '飯後餵益生菌', kind: 'med', due: localISO(new Date(now - 36e5)), repeat: 'none', done: false, notified: true, note: '' },
    ],
    medications: [
      { id: 'mp1', petId: 'p1', name: '口服抗生素', reason: '皮膚炎', dose: '1 顆', frequency: 'daily2', times: ['08:00', '20:00'], startDate: dOff(-2).slice(0, 10), endDate: dOff(4).slice(0, 10), notes: '飯後給藥', by: 'm1' },
      { id: 'mp2', petId: 'p2', name: '化毛膏', reason: '預防毛球', dose: '2 公分', frequency: 'prn', times: [], startDate: dOff(-30).slice(0, 10), endDate: '', notes: '', by: 'm3' },
    ],
    medLogs: [],
    notifications: [
      { id: uid(), ts: now - 36e5, title: '豆豆：飯後餵益生菌', body: '提醒時間已到', read: false },
      { id: uid(), ts: now - 36e5 * 20, title: '預約成功', body: '汪星人美容沙龍已確認豆豆的洗澡與修毛預約', read: true },
    ],
    favorites: [],
    activity: [
      { id: uid(), ts: now - 36e5 * 3, userId: 'm3', text: '新增了 咪咪 的美容紀錄「剪指甲」' },
      { id: uid(), ts: now - 36e5 * 20, userId: 'm2', text: '線上預約了 汪星人美容沙龍（豆豆）' },
      { id: uid(), ts: now - 36e5 * 26, userId: 'm1', text: '新增了 豆豆 的醫療紀錄「皮膚炎回診」' },
    ],
    updatedAt: now, updatedBy: 'm1',
  };
}
function genCode() { return Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join(''); }
function load() {
  try {
    const d = JSON.parse(store.get(KEY));
    // 舊版資料沒有用藥欄位：只在記憶體補上空陣列，不改動既有資料
    if (d && d.version === 2) { d.medications = d.medications || []; d.medLogs = d.medLogs || []; return d; }
  } catch (e) { /* ignore */ }
  const s = seed(); store.set(KEY, JSON.stringify(s)); return s;
}
// 雲端模式不讀寫 petlife.v2，原本的本機資料完整保留（可在「設定」中移轉到雲端）
let db = isCloud() ? emptyDb() : load();
const notifKey = () => `petlife.notifs.${Cloud?.uid || 'none'}`;
function loadLocalNotifs() { try { return JSON.parse(store.get(notifKey())) || []; } catch (e) { return []; } }

function meId() {
  if (isCloud()) return Cloud && Cloud.state === 'ready' ? Cloud.uid : null;
  const id = store.get(SESSION, sessionStorage) || store.get(SESSION);
  return db.family.members.some((m) => m.id === id) ? id : null;
}
const me = () => member(meId());
const member = (id) => db.family.members.find((m) => m.id === id) || { name: '已離開的成員', color: '#e4e4e4', role: '', gone: true };
const pet = (id) => db.pets.find((p) => p.id === id) || { name: '（已刪除）', species: '其他', color: '#eee' };
const petIcon = (p, size = 16) => ic(SPECIES[p.species] || 'paw', size);
const isAdmin = () => me().role === '管理員';

/* 儲存：回傳 Promise<boolean>，true 代表資料確實已寫入（雲端模式為伺服器確認後）
 * 呼叫端若要顯示「成功」訊息，請用 save(...).then((ok) => ok && toast(...)) */
function save(activityText, rerender = true) {
  db.notifications = (db.notifications || []).slice(0, 100);
  if (isCloud()) {
    if (Cloud?.uid) store.set(notifKey(), JSON.stringify(db.notifications)); // 站內通知紀錄只存在本機
    const p = Cloud ? Cloud.sync(activityText) : Promise.resolve(false);
    if (rerender) render();
    return p;
  }
  if (activityText) db.activity.unshift({ id: uid(), ts: Date.now(), userId: meId(), text: activityText });
  db.activity = db.activity.slice(0, 300);
  db.updatedAt = Date.now(); db.updatedBy = meId();
  let ok = true;
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { ok = false; toast('儲存失敗：' + e.message); }
  if (rerender) render();
  return Promise.resolve(ok);
}

/* 跨分頁即時同步（本機示範模式；雲端模式由 Firestore onSnapshot 即時同步） */
window.addEventListener('storage', (e) => {
  if (isCloud() || e.key !== KEY || !e.newValue) return;
  try {
    db = JSON.parse(e.newValue);
    const latest = db.activity[0];
    if (latest && db.updatedBy !== meId() && Date.now() - latest.ts < 5000) toast(`${member(latest.userId).name}${latest.text}`, 'sync');
    if (!meId()) { render(); return; }
    if (currentRoute() === 'map' && MP) { renderChrome(); renderMapAll(); } else render();
  } catch (err) { /* ignore */ }
});

/* =====================================================================
 * UI 工具
 * ===================================================================== */
function toast(msg, cls = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + cls;
  const icon = { notify: 'bell', sync: 'sync' }[cls] || (/失敗|錯誤|無法|拒絕|不支援/.test(msg) ? 'alert' : /成功|已|歡迎/.test(msg) ? 'check' : 'info');
  t.innerHTML = `${ic(icon, 17)}<span></span>`; t.lastChild.textContent = noEmoji(msg);
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 4800);
}
const avatarHtml = (p, cls = '') => `<div class="avatar pet ${cls}" style="background:${p.color}">${petIcon(p)}</div>`;
// 家庭成員頭像：以稱呼的第一個字呈現（取代 Emoji 頭像）
const memberAvatar = (m, cls = '') => `<div class="avatar member ${cls}" style="background:${m.color}">${m.gone ? ic('user', 16) : esc(String(m.name || '?').trim().slice(0, 1))}</div>`;
const petOptions = () => db.pets.map((p) => [p.id, p.name]);
const starStr = (r) => (r == null ? '' : `${ic('star', 13, 'fill')} ${Number(r).toFixed(1)}`);

/* ---------- 通用表單 Dialog ---------- */
let formHandlers = null;
function fieldHtml(f, v) {
  const val = v ?? f.value ?? '';
  const req = f.required ? 'required' : '';
  let input;
  if (f.type === 'select') {
    input = `<select name="${f.name}" ${req}>${(f.options || []).map((o) => {
      const [ov, ol] = Array.isArray(o) ? o : [o, o];
      return `<option value="${esc(ov)}" ${String(ov) === String(val) ? 'selected' : ''}>${esc(ol)}</option>`;
    }).join('')}</select>`;
  } else if (f.type === 'textarea') {
    input = `<textarea name="${f.name}" placeholder="${esc(f.placeholder || '')}" ${req}>${esc(val)}</textarea>`;
  } else {
    input = `<input name="${f.name}" type="${f.type || 'text'}" value="${esc(val)}" placeholder="${esc(f.placeholder || '')}" ${f.step ? `step="${f.step}"` : ''} ${req}>`;
  }
  return `<div class="f ${f.half ? 'half' : ''}"><label>${esc(f.label)}${f.required ? ' *' : ''}</label>${input}${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ''}</div>`;
}
function openForm({ title, fields, data = {}, submitText = '儲存', onSubmit, onDelete }) {
  const dlg = $('#dlg');
  dlg.innerHTML = `<form class="form" id="dlg-form">
    <header><h3>${esc(title)}</h3><button type="button" class="icon-btn" data-close aria-label="關閉">${ic('x', 20)}</button></header>
    <div class="form-body">${fields.map((f) => fieldHtml(f, data[f.name])).join('')}</div>
    <footer>${onDelete ? `<button type="button" class="btn ghost danger" data-del>${ic('trash', 16)}刪除</button>` : ''}<span class="spacer"></span>
      <button type="button" class="btn ghost" data-close>取消</button><button class="btn primary" type="submit">${esc(submitText)}</button></footer>
  </form>`;
  formHandlers = { fields, onSubmit, onDelete };
  if (!dlg.open) dlg.showModal();
}
document.addEventListener('submit', (e) => {
  if (e.target.id === 'dlg-form') {
    e.preventDefault();
    const fd = new FormData(e.target); const out = {};
    formHandlers.fields.forEach((f) => {
      let v = fd.get(f.name);
      if (f.type === 'number') v = v === '' ? '' : Number(v);
      out[f.name] = typeof v === 'string' ? v.trim() : v;
    });
    if (formHandlers.onSubmit(out) !== false) $('#dlg').close();
  }
  if (e.target.id === 'login-form') { e.preventDefault(); isCloud() ? cloudLogin(e.target) : doLogin(new FormData(e.target)); }
  if (e.target.id === 'register-form') { e.preventDefault(); isCloud() ? cloudRegister(e.target) : doRegister(new FormData(e.target)); }
  if (e.target.id === 'create-family-form') { e.preventDefault(); cloudCreateFamily(e.target); }
  if (e.target.id === 'join-family-form') { e.preventDefault(); cloudJoinFamily(e.target); }
});
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]')) $('#dlg').close();
  if (e.target.closest('[data-del]') && formHandlers?.onDelete) {
    if (confirm('確定要刪除嗎？此動作無法復原。')) { formHandlers.onDelete(); $('#dlg').close(); }
  }
});

/* =====================================================================
 * 登入 / 註冊
 * ===================================================================== */
const authUi = { mode: 'login' };
const authShell = (inner) => `<div class="auth-wrap">
    <div class="auth-hero">
      <div class="row" style="gap:12px"><span class="logo" style="background:rgba(255,255,255,.2);width:52px;height:52px">${ic('paw', 28)}</span><h1>PetLife+</h1></div>
      <p>智慧寵物生活管理系統 —— 以「智慧地圖整合服務」為核心，一個 APP 完成醫療管理、美容照護與生活資訊查詢。</p>
      <div class="feat"><span>${ic('stethoscope', 20)}</span>寵物健康與美容照護管理</div>
      <div class="feat"><span>${ic('map', 20)}</span>智慧地圖：動物醫院、24 小時醫院、美容、友善場所</div>
      <div class="feat"><span>${ic('users', 20)}</span>家庭共同管理，資訊即時同步</div>
    </div>
    <div class="auth-form"><div class="card">${inner}</div></div>
  </div>`;
const modeNote = () => (FB_CONFIGURED
  ? `<div class="mode-note">${ic('database', 15)}<span>目前為<b>本機示範模式</b>：資料只存在此瀏覽器。</span><button class="btn sm" data-act="use-cloud">改用雲端帳號</button></div>`
  : `<div class="mode-note">${ic('database', 15)}<span>尚未設定 Firebase（firebase-config.js），目前為<b>本機示範模式</b>，資料只存在此瀏覽器。</span></div>`);
function viewAuth() {
  if (isCloud()) return viewCloudAuth();
  const isLogin = authUi.mode === 'login';
  return `<div class="auth-wrap">
    <div class="auth-hero">
      <div class="row" style="gap:12px"><span class="logo" style="background:rgba(255,255,255,.2);width:52px;height:52px">${ic('paw', 28)}</span><h1>PetLife+</h1></div>
      <p>智慧寵物生活管理系統 —— 以「智慧地圖整合服務」為核心，一個 APP 完成醫療管理、美容照護與生活資訊查詢。</p>
      <div class="feat"><span>${ic('stethoscope', 20)}</span>寵物健康與美容照護管理</div>
      <div class="feat"><span>${ic('map', 20)}</span>智慧地圖：動物醫院、24 小時醫院、美容、友善場所</div>
      <div class="feat"><span>${ic('users', 20)}</span>家庭共同管理，資訊即時同步</div>
    </div>
    <div class="auth-form">
      <div class="card">
        ${modeNote()}
        <div class="tabs" style="margin-bottom:10px"><button class="${isLogin ? 'on' : ''}" data-act="auth-mode" data-id="login">登入</button><button class="${!isLogin ? 'on' : ''}" data-act="auth-mode" data-id="register">註冊</button></div>
        ${isLogin ? `<form id="login-form">
          <label>電子郵件</label><input class="input" name="email" type="email" required value="mom@petlife.demo" autocomplete="username">
          <label>密碼</label><input class="input" name="password" type="password" required value="1234" autocomplete="current-password">
          <button class="btn primary lg block" style="margin-top:18px">登入</button>
        </form>
        <div class="small muted" style="margin-top:16px">示範帳號（密碼皆為 1234）</div>
        <div class="list">${db.family.members.map((m) => `<button class="dd-item" data-act="quick-login" data-id="${m.id}">${memberAvatar(m)}<span style="flex:1">${esc(m.name)} <span class="muted small">${esc(m.email)}</span></span><span class="tag ${m.role === '管理員' ? 'green' : ''}">${m.role}</span></button>`).join('')}</div>`
        : `<form id="register-form">
          <label>你的稱呼</label><input class="input" name="name" required placeholder="例：奶奶">
          <label>電子郵件</label><input class="input" name="email" type="email" required>
          <label>家庭邀請碼（加入既有家庭）</label><input class="input" name="code" placeholder="示範：${db.family.code}" style="text-transform:uppercase">
          <div class="small muted" style="margin-top:6px">留空則建立一個全新的家庭群組（會清除示範資料）。本機示範模式不設定密碼，之後在登入頁點選成員即可進入；正式帳號請使用雲端模式。</div>
          <button class="btn primary lg block" style="margin-top:18px">註冊並進入</button>
        </form>`}
      </div>
    </div>
  </div>`;
}
function setSession(id) { store.set(SESSION, id); store.set(SESSION, id, sessionStorage); }
function doLogin(fd) {
  const m = db.family.members.find((x) => x.email.toLowerCase() === String(fd.get('email')).toLowerCase() && x.password && x.password === fd.get('password'));
  if (!m) return toast('帳號或密碼錯誤（自行註冊的示範成員請直接點選下方名單）');
  setSession(m.id); toast(`歡迎回來，${m.name}！`); location.hash = '#/home'; render();
}
function doRegister(fd) {
  const name = fd.get('name').trim(), email = fd.get('email').trim(), code = fd.get('code').trim().toUpperCase();
  if (db.family.members.some((x) => x.email.toLowerCase() === email.toLowerCase()) && code) return toast('此電子郵件已註冊');
  if (code) {
    if (code !== db.family.code) return toast('邀請碼錯誤');
    const m = { id: uid(), name, email, phone: '', role: '成員', color: MEMBER_COLORS[db.family.members.length % MEMBER_COLORS.length] };
    db.family.members.push(m); setSession(m.id); save('透過邀請碼加入了家庭', false);
  } else {
    if (!confirm('建立新家庭會清除目前的示範資料，確定嗎？')) return;
    const m = { id: uid(), name, email, phone: '', role: '管理員', color: MEMBER_COLORS[0] };
    db = { ...emptyDb(), family: { id: uid(), name: `${name}的家`, code: genCode(), members: [m] } };
    setSession(m.id); save('建立了家庭群組', false);
  }
  location.hash = db.pets.length ? '#/home' : '#/pets'; render();
  if (!db.pets.length) setTimeout(() => { toast('第一步：建立你的寵物資料'); petForm(); }, 300);
}

/* ---------- 雲端模式：Firebase Authentication ---------- */
const pendingJoinCode = () => store.get('petlife.joinCode', sessionStorage) || '';
function viewCloudAuth() {
  const isLogin = authUi.mode !== 'register';
  const st = Cloud?.state || 'init';
  const foot = `<div class="small muted" style="margin-top:16px">帳號由 <b>Firebase Authentication</b> 驗證，資料儲存在 <b>Cloud Firestore</b>；本系統不會自行保存你的密碼。</div>
    <button class="btn ghost sm block" style="margin-top:8px" data-act="use-local">改用本機示範模式（不需帳號）</button>`;
  if (cloudBootError === 'FILE') {
    return authShell(`<h3 class="ih">${ic('info', 18)}請用網址開啟網站</h3>
      <p class="small">你目前是直接開啟電腦裡的 index.html 檔案（網址以 <code>file://</code> 開頭）。瀏覽器基於安全考量會封鎖這種方式載入 Firebase，因此無法登入雲端帳號。</p>
      <ul class="small" style="padding-left:18px;margin:6px 0">
        <li>線上版：<a href="https://capybara168.github.io/Petlife/">capybara168.github.io/Petlife</a></li>
        <li>本機測試：在專案資料夾的 <b>start-local.ps1</b> 按右鍵 →「用 PowerShell 執行」，再開啟 <code>http://localhost:8080</code></li>
      </ul>
      <div class="row" style="margin-top:10px"><a class="btn primary" href="https://capybara168.github.io/Petlife/">開啟線上版</a><button class="btn" data-act="use-local">改用本機示範模式</button></div>`);
  }
  if (cloudBootError) {
    return authShell(`<h3 class="ih">${ic('alert', 18)}無法連線到 Firebase</h3><p class="small">${esc(cloudBootError)}</p>
      <div class="row"><button class="btn primary" data-act="reload">重新整理</button><button class="btn" data-act="use-local">改用本機示範模式</button></div>`);
  }
  if (st === 'init') return authShell(`<div class="empty">${ic('loader', 20, 'spin')} 正在連線 Firebase…</div>`);
  return authShell(`
    <div class="tabs" style="margin-bottom:10px"><button class="${isLogin ? 'on' : ''}" data-act="auth-mode" data-id="login">登入</button><button class="${!isLogin ? 'on' : ''}" data-act="auth-mode" data-id="register">註冊</button></div>
    ${pendingJoinCode() ? `<div class="mode-note">${ic('key', 15)}<span>你收到家庭邀請碼 <b>${esc(pendingJoinCode())}</b>，登入或註冊後即可加入。</span></div>` : ''}
    ${isLogin ? `<form id="login-form">
        <label>電子郵件</label><input class="input" name="email" type="email" required autocomplete="username">
        <label>密碼</label><input class="input" name="password" type="password" required autocomplete="current-password">
        <button class="btn primary lg block" style="margin-top:18px">登入</button>
      </form>
      <button class="btn ghost sm" style="margin-top:6px" data-act="forgot-pw">忘記密碼？</button>`
    : `<form id="register-form">
        <label>你的稱呼</label><input class="input" name="name" required maxlength="30" placeholder="例：媽媽" autocomplete="nickname">
        <label>電子郵件</label><input class="input" name="email" type="email" required autocomplete="username">
        <label>密碼（至少 6 個字元）</label><input class="input" name="password" type="password" required minlength="6" autocomplete="new-password">
        <label>再次輸入密碼</label><input class="input" name="password2" type="password" required minlength="6" autocomplete="new-password">
        <button class="btn primary lg block" style="margin-top:18px">註冊</button>
      </form>`}
    ${foot}`);
}
function viewOnboard() {
  const name = Cloud?.profile?.displayName || Cloud?.user?.email || '';
  return authShell(`<h3>歡迎，${esc(name)}</h3>
    ${Cloud?.notice ? `<div class="mode-note warn">${ic('alert', 15)}<span>${esc(Cloud.notice)}</span></div>` : ''}
    <div class="small muted">開始使用前，請建立自己的家庭群組，或輸入家人提供的邀請碼加入。</div>
    <form id="create-family-form" style="margin-top:8px">
      <label>建立新家庭（你會成為管理員）</label>
      <input class="input" name="name" required maxlength="40" value="${esc(name.split('@')[0])}的家">
      <button class="btn primary block" style="margin-top:10px">${ic('home', 16)}建立家庭</button>
    </form>
    <div class="or-line"><span>或</span></div>
    <form id="join-family-form">
      <label>以邀請碼加入家庭（8 碼）</label>
      <input class="input" name="code" required maxlength="8" value="${esc(pendingJoinCode())}" placeholder="例：K7M2Q9XA" style="text-transform:uppercase;letter-spacing:3px">
      <button class="btn block" style="margin-top:10px">${ic('key', 16)}加入家庭</button>
    </form>
    <div class="row" style="margin-top:16px"><span class="small muted">${esc(Cloud?.user?.email || '')}</span><span class="spacer"></span><button class="btn sm ghost" data-act="logout">${ic('logout', 15)}登出</button></div>`);
}
function busyForm(form, on) { form?.querySelectorAll('button, input').forEach((x) => { x.disabled = on; }); }
async function cloudLogin(form) {
  const fd = new FormData(form);
  busyForm(form, true);
  try { await Cloud.login(String(fd.get('email')).trim(), fd.get('password')); toast('登入成功'); if (!location.hash.startsWith('#/join')) location.hash = '#/home'; }
  catch (e) { toast('登入失敗：' + Cloud.friendly(e)); busyForm(form, false); }
}
async function cloudRegister(form) {
  const fd = new FormData(form);
  const name = String(fd.get('name')).trim(); const email = String(fd.get('email')).trim(); const pw = fd.get('password');
  if (pw !== fd.get('password2')) return toast('兩次輸入的密碼不一致');
  if (!name) return toast('請輸入稱呼');
  busyForm(form, true);
  try { await Cloud.register(name, email, pw); toast('註冊成功！接著建立或加入家庭'); }
  catch (e) { toast('註冊失敗：' + Cloud.friendly(e)); busyForm(form, false); }
}
async function cloudCreateFamily(form) {
  const name = String(new FormData(form).get('name')).trim(); if (!name) return;
  busyForm(form, true);
  try { await Cloud.createFamily(name); toast(`已建立家庭「${name}」`); location.hash = '#/pets'; }
  catch (e) { toast('建立家庭失敗：' + Cloud.friendly(e)); busyForm(form, false); }
}
async function cloudJoinFamily(form, code) {
  code = code || String(new FormData(form).get('code'));
  busyForm(form, true);
  try {
    const famName = await Cloud.joinFamily(code);
    store.set('petlife.joinCode', null, sessionStorage);
    toast(`已加入家庭${famName ? `「${famName}」` : ''}`); location.hash = '#/home';
    return true;
  } catch (e) { toast('加入失敗：' + (e.app ? e.message : Cloud.friendly(e))); busyForm(form, false); return false; }
}

/* =====================================================================
 * 路由 & 外框
 * ===================================================================== */
const ui = { recPet: 'all', recQ: '', apptFilter: 'upcoming', calMonth: null, calDay: null, remFilter: 'active', actFilter: 'all', medDay: null, medPet: 'all' };
const currentRoute = () => (location.hash.split('/')[1] || 'home');

function renderChrome() {
  const r = currentRoute(); const navKey = r === 'pet' ? 'pets' : r;
  $('#side-nav').innerHTML = NAV.map(([k, i, l]) => (i ? `<a href="#/${k}" class="${navKey === k ? 'active' : ''}"><span class="ico">${ic(i, 19)}</span>${l}</a>` : `<div class="grp">${k}</div>`)).join('');
  const due = dueReminders().length + unreadCount();
  $('#tabbar').innerHTML = TAB_NAV.map(([k, i, l]) => `<a href="#/${k}" class="${navKey === k || (k === 'me' && ['me', 'family', 'settings', 'pets', 'pet'].includes(navKey)) ? 'active' : ''}"><span class="ico">${ic(i, 22)}</span>${l}${k === 'notifications' && due ? `<span class="badge">${due}</span>` : ''}</a>`).join('');
  const m = me();
  $('#me-chip').innerHTML = `${memberAvatar(m)}<span>${esc(m.name)}</span>`;
  const sync = isCloud() && Cloud ? Cloud.syncStatus() : null;
  $('#side-foot').innerHTML = `<div class="row" style="gap:6px">${ic('home', 14)}${esc(db.family.name)}・${db.family.members.length} 位成員</div>`
    + (sync ? `<div class="sync-line ${sync.cls}">${ic('database', 13)}雲端模式・${esc(sync.text)}</div>`
      : `<div>本機示範模式・最後更新：${ago(db.updatedAt)}（${esc(member(db.updatedBy).name)}）</div>`);
  const pill = $('#sync-pill');
  if (pill) { pill.hidden = !sync || sync.cls === 'ok'; if (sync) { pill.className = `sync-pill ${sync.cls}`; pill.textContent = sync.text; } }
  const b = $('#bell-badge'); b.hidden = !due; b.textContent = due;
}

/* 尚未進入主畫面時要顯示的頁面（登入、建立/加入家庭、載入中、錯誤）；可進入主畫面時回傳 null */
function gateView() {
  if (!isCloud()) return meId() ? null : { key: 'local-' + authUi.mode, html: viewAuth() };
  if (cloudBootError) return { key: 'boot-error', html: viewCloudAuth() };
  const s = Cloud?.state || 'init';
  if (s === 'ready') return null;
  if (s === 'signedOut' || s === 'init') return { key: `${s}-${authUi.mode}`, html: viewCloudAuth() };
  if (s === 'noFamily') return { key: 'noFamily-' + (Cloud.notice || ''), html: viewOnboard() };
  if (s === 'error') {
    return { key: 'error-' + Cloud.error, html: authShell(`<h3 class="ih">${ic('alert', 18)}雲端資料讀取失敗</h3><p class="small">${esc(Cloud.error)}</p>
      <div class="small muted">本機資料不受影響。請確認網路連線、Firestore 安全規則是否已部署，再重新整理。</div>
      <div class="row" style="margin-top:12px"><button class="btn primary" data-act="reload">重新整理</button><button class="btn" data-act="logout">登出</button></div>`) };
  }
  return { key: 'loading', html: authShell(`<div class="empty">${ic('loader', 20, 'spin')} 正在從雲端載入家庭資料…</div>`) };
}

function render() {
  const view = $('#view');
  const gate = gateView();
  if (gate) {
    if (MP) { MP.destroy(); MP = null; }
    document.body.classList.add('auth'); view.className = 'view full';
    // 同一個畫面不重繪，避免清掉使用者正在輸入的帳號密碼
    if (view.dataset.gate !== gate.key) { view.innerHTML = gate.html; view.dataset.gate = gate.key; }
    return;
  }
  delete view.dataset.gate;
  document.body.classList.remove('auth');
  const r = currentRoute(); const id = location.hash.split('/')[2];
  $('#page-title').textContent = TITLES[r] || 'PetLife+';
  renderChrome();
  if (r !== 'map' && MP) { MP.destroy(); MP = null; }
  view.className = 'view' + (r === 'map' ? ' full' : '');
  if (r === 'map' && MP) { renderMapAll(); return; }
  if (r === 'map' && mapMounting && $('#map')) return;
  const active = document.activeElement?.id; const caret = document.activeElement?.selectionStart;
  view.innerHTML = (VIEWS[r] || VIEWS.home)(id);
  if (r === 'map') mountMap();
  if (active && document.getElementById(active)) { const el = document.getElementById(active); el.focus(); try { el.setSelectionRange(caret, caret); } catch (e) { /* ignore */ } }
}
window.addEventListener('hashchange', () => { closeDropdowns(); render(); window.scrollTo(0, 0); });

/* =====================================================================
 * 頁面：首頁（家庭群組狀態列、核心功能格、重要通知卡片）
 * ===================================================================== */
const VIEWS = {};
function upcomingNotices(limit = 6) {
  const now = new Date(); const out = [];
  db.appointments.filter((a) => toDate(a.datetime) >= now && ['pending', 'confirmed'].includes(a.status)).forEach((a) => {
    const kind = a.placeType === 'grooming' || /美容|洗澡|修毛|剪/.test(a.service) ? 'groom' : 'med';
    out.push({ when: a.datetime, kind, title: a.service, sub: `${a.place}・${pet(a.petId).name}`, act: 'edit-appt', id: a.id });
  });
  db.reminders.filter((r) => !r.done).forEach((r) => out.push({ when: r.due, kind: r.kind || 'rem', title: r.title, sub: `${pet(r.petId).name}${r.repeat !== 'none' ? '・' + REPEAT[r.repeat] + '重複' : ''}`, act: 'edit-rem', id: r.id, overdue: toDate(r.due) <= now }));
  medSlots(localDate(now)).filter((s) => !s.log).forEach((s) => out.push({ when: s.at, kind: 'med', title: `用藥：${s.plan.name}`, sub: `${pet(s.plan.petId).name}${s.plan.dose ? '・' + s.plan.dose : ''}・尚未完成`, act: 'go-meds', id: '', overdue: toDate(s.at) <= now }));
  return out.sort((a, b) => a.when.localeCompare(b.when)).slice(0, limit);
}
function noticeCard(n) {
  return `<div class="notice" style="--c:${KIND_COLOR[n.kind] || KIND_COLOR.rem}" data-act="${n.act}" data-id="${n.id}">
    <div style="min-width:0"><div class="nt">${esc(n.title)}</div><div class="ns">${esc(n.sub)}</div></div>
    <div class="nw">${n.overdue ? '已到期' : relWhen(n.when)}</div></div>`;
}
VIEWS.home = () => {
  const now = new Date();
  const monthKey = localDate(now).slice(0, 7);
  const monthCost = [...db.medical, ...db.grooming].filter((r) => r.date?.startsWith(monthKey)).reduce((s, r) => s + (Number(r.cost) || 0), 0);
  const upAppts = db.appointments.filter((a) => toDate(a.datetime) >= now && ['pending', 'confirmed'].includes(a.status)).length;
  const notices = upcomingNotices();
  return `<div class="stack">
    <a class="group-bar" href="#/family">
      <div style="flex:1"><div class="gl">目前群組</div><div class="gn">${esc(db.family.name)} 的寵物</div>
        <div class="small muted">${db.pets.length} 隻寵物・${db.family.members.length} 位家人共同照顧</div></div>
      <div class="avatars">${db.family.members.slice(0, 5).map((m) => memberAvatar(m, 'md')).join('')}</div>
    </a>

    <div>
      <div class="sec-title">功能服務</div>
      <div class="tiles">
        <a class="tile" href="#/map" style="--cc:#79B99A"><span class="ti">${ic('map', 26)}</span>智慧地圖<span class="td">醫院・美容・友善場所</span></a>
        <a class="tile" href="#/medical" style="--cc:#E98282"><span class="ti">${ic('stethoscope', 26)}</span>醫療紀錄<span class="td">病歷・疫苗・用藥</span></a>
        <a class="tile" href="#/grooming" style="--cc:#D9A36C"><span class="ti">${ic('scissors', 26)}</span>美容照護<span class="td">洗澡・修毛・日常照護</span></a>
        <a class="tile" href="#/appointments" style="--cc:#76A9D4"><span class="ti">${ic('calendar', 26)}</span>診所預約<span class="td">查看空班・一鍵預約</span></a>
      </div>
    </div>

    <div class="grid g2" style="align-items:start">
      <div>
        <div class="sec-title">近期通知提醒<span class="spacer"></span><a class="small" href="#/notifications">全部${ic('chevronRight', 14)}</a></div>
        ${notices.map(noticeCard).join('') || '<div class="card empty">目前沒有待辦行程</div>'}
        <div class="row small muted" style="margin-top:10px"><span class="dot" style="background:${KIND_COLOR.med}"></span>醫療 <span class="dot" style="background:${KIND_COLOR.groom}"></span>美容 <span class="dot" style="background:${KIND_COLOR.rem}"></span>日常照護</div>
      </div>
      <div class="stack" style="gap:16px">
        <div>
          <div class="sec-title">我的毛孩<span class="spacer"></span><button class="btn sm" data-act="add-pet">${ic('plus', 15)}新增</button></div>
          <div class="stack" style="gap:10px">${db.pets.map(petCard).join('') || '<div class="card empty">還沒有寵物，先新增一隻吧！</div>'}</div>
        </div>
        <div class="grid g3" style="gap:10px">
          <div class="card stat" style="padding:14px"><span class="n">${upAppts}</span><span class="l">待赴預約</span></div>
          <div class="card stat" style="padding:14px"><span class="n">${dueReminders().length}</span><span class="l">到期提醒</span></div>
          <div class="card stat" style="padding:14px"><span class="n" style="font-size:22px">${money(monthCost)}</span><span class="l">本月花費</span></div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-h"><h3 class="ih">${ic('users', 18)}家庭動態</h3><span class="spacer"></span><a href="#/family" class="small">查看全部${ic('chevronRight', 14)}</a></div>
      <div class="list">${db.activity.slice(0, 4).map(activityRow).join('') || '<div class="empty">尚無動態</div>'}</div>
    </div>
  </div>`;
};
function petCard(p) {
  const nextMed = db.medical.filter((r) => r.petId === p.id && r.nextDate && dayDiff(r.nextDate) >= 0).sort((a, b) => a.nextDate.localeCompare(b.nextDate))[0];
  return `<a class="card pet-card" href="#/pet/${p.id}" style="padding:14px">
    ${avatarHtml(p, 'lg')}
    <div style="min-width:0;flex:1">
      <div style="font-weight:700;font-size:17px">${esc(p.name)} ${['公', '母'].includes(p.gender) ? `<span class="tag" style="vertical-align:2px">${p.gender}</span>` : ''}</div>
      <div class="muted small">${esc(p.breed || p.species)}・${age(p.birthday)}・${p.weight || '—'} kg</div>
      ${nextMed ? `<span class="tag red" style="margin-top:4px">下次${esc(nextMed.type)}：${rel(nextMed.nextDate)}</span>` : '<span class="tag green" style="margin-top:4px">近期無待辦醫療</span>'}
    </div></a>`;
}
function reminderRow(r) {
  const overdue = toDate(r.due) <= new Date(); const p = pet(r.petId);
  return `<div class="li">
    <button class="icon-btn check-btn ${r.done ? 'on' : ''}" data-act="rem-done" data-id="${r.id}" title="${r.done ? '重新開啟' : '完成打卡'}" aria-label="${r.done ? '重新開啟' : '完成打卡'}">${ic(r.done ? 'checkSquare' : 'square', 21)}</button>
    <span class="dot" style="background:${KIND_COLOR[r.kind] || KIND_COLOR.rem}"></span>
    <div class="main-txt"><div class="t" style="${r.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(r.title)}</div>
      <div class="s">${esc(p.name)}・${fmtDT(r.due)}${r.repeat !== 'none' ? `<span class="inl">${ic('repeat', 12)}${REPEAT[r.repeat]}</span>` : ''}</div></div>
    ${r.done ? '<span class="tag">已完成</span>' : overdue ? '<span class="tag red">已到期</span>' : `<span class="tag">${rel(r.due)}</span>`}
    <button class="btn sm ghost" data-act="edit-rem" data-id="${r.id}">編輯</button>
  </div>`;
}
function activityRow(a) {
  const m = member(a.userId);
  return `<div class="li">${memberAvatar(m)}<div class="main-txt"><div><b>${esc(m.name)}</b> ${esc(noEmoji(a.text))}</div><div class="s">${ago(a.ts)}</div></div></div>`;
}

/* =====================================================================
 * 頁面：寵物檔案
 * ===================================================================== */
VIEWS.pets = () => `<div class="stack">
  <div class="row"><div class="muted">家庭成員皆可查看與更新寵物資料，修改會即時同步給所有家人。</div><span class="spacer"></span><button class="btn primary" data-act="add-pet">${ic('plus', 15)}新增寵物</button></div>
  <div class="grid g3">${db.pets.map(petCard).join('') || '<div class="card empty">還沒有寵物</div>'}</div>
</div>`;

VIEWS.pet = (id) => {
  const p = db.pets.find((x) => x.id === id);
  if (!p) return '<div class="card empty">找不到這隻寵物。<a href="#/pets">回寵物列表</a></div>';
  const meds = db.medical.filter((r) => r.petId === id);
  const grooms = db.grooming.filter((r) => r.petId === id);
  const appts = db.appointments.filter((r) => r.petId === id);
  const tl = [
    ...meds.map((r) => ({ d: r.date, c: KIND_COLOR.med, icon: 'stethoscope', t: `${r.type}・${r.title}`, s: [r.clinic, r.detail, r.medication && '用藥：' + r.medication].filter(Boolean).join('｜'), act: 'edit-med', id: r.id })),
    ...grooms.map((r) => ({ d: r.date, c: KIND_COLOR.groom, icon: 'scissors', t: r.type, s: [r.shop, r.detail].filter(Boolean).join('｜'), act: 'edit-groom', id: r.id })),
    ...appts.map((r) => ({ d: r.datetime, c: KIND_COLOR.appt, icon: 'calendar', t: `預約・${r.service}`, s: `${r.place}｜${APPT_STATUS[r.status][0]}`, act: 'edit-appt', id: r.id })),
  ].sort((a, b) => b.d.localeCompare(a.d));
  const totalCost = [...meds, ...grooms].reduce((s, r) => s + (Number(r.cost) || 0), 0);
  const weights = meds.filter((r) => r.weight).sort((a, b) => a.date.localeCompare(b.date)).map((r) => ({ d: r.date, w: Number(r.weight) }));
  const vaccines = meds.filter((r) => r.type === '疫苗').sort((a, b) => b.date.localeCompare(a.date));

  return `<div class="stack">
    <a href="#/pets" class="small back-link">${ic('arrowLeft', 15)}返回寵物列表</a>
    <div class="card row" style="gap:18px;align-items:flex-start">
      ${avatarHtml(p, 'xl')}
      <div style="flex:1;min-width:220px">
        <div class="row"><h2>${esc(p.name)}</h2><span class="tag">${esc(p.species)}</span><span class="tag">${esc(p.gender || '—')}</span>${p.neutered === '是' ? '<span class="tag green">已結紮</span>' : ''}</div>
        <div class="grid g2" style="margin-top:10px;gap:4px 18px">
          <div><span class="muted small">品種</span><div>${esc(p.breed || '—')}</div></div>
          <div><span class="muted small">生日 / 年齡</span><div>${fmtDate(p.birthday)}（${age(p.birthday)}）</div></div>
          <div><span class="muted small">體重</span><div>${p.weight || '—'} kg</div></div>
          <div><span class="muted small">晶片號碼</span><div>${esc(p.chip || '—')}</div></div>
        </div>
        ${p.notes ? `<div style="margin-top:10px;white-space:normal" class="tag orange">${ic('note', 13)}${esc(p.notes)}</div>` : ''}
      </div>
      <div class="row"><button class="btn" data-act="print-pet" data-id="${p.id}">${ic('printer', 16)}病史摘要</button><button class="btn" data-act="edit-pet" data-id="${p.id}">${ic('pencil', 16)}編輯</button></div>
    </div>
    <div class="grid g4">
      <div class="card stat"><span class="n">${meds.length}</span><span class="l">醫療紀錄</span></div>
      <div class="card stat"><span class="n">${grooms.length}</span><span class="l">美容照護紀錄</span></div>
      <div class="card stat"><span class="n">${appts.filter((a) => toDate(a.datetime) >= new Date() && ['pending', 'confirmed'].includes(a.status)).length}</span><span class="l">待赴預約</span></div>
      <div class="card stat"><span class="n">${money(totalCost)}</span><span class="l">累計花費</span></div>
    </div>
    <div class="grid g2">
      <div class="card"><div class="card-h"><h3 class="ih">${ic('trend', 18)}體重變化</h3></div>${weightChart(weights)}</div>
      <div class="card"><div class="card-h"><h3 class="ih">${ic('syringe', 18)}疫苗紀錄</h3></div>
        <div class="list">${vaccines.map((v) => `<div class="li"><div class="main-txt"><div class="t">${esc(v.title)}</div><div class="s">${fmtDate(v.date)}・${esc(v.clinic)}</div></div>${v.nextDate ? `<span class="tag ${dayDiff(v.nextDate) <= 7 ? 'red' : ''}">下次 ${fmtDate(v.nextDate)}</span>` : ''}</div>`).join('') || '<div class="empty">尚無疫苗紀錄</div>'}</div>
        <div class="row" style="margin-top:10px">
          <button class="btn sm" data-act="add-med" data-pet="${p.id}">${ic('stethoscope', 15)}醫療</button><button class="btn sm" data-act="add-groom" data-pet="${p.id}">${ic('scissors', 15)}美容</button>
          <button class="btn sm" data-act="add-appt" data-pet="${p.id}">${ic('calendar', 15)}預約</button><button class="btn sm" data-act="add-rem" data-pet="${p.id}">${ic('alarm', 15)}提醒</button>
          <button class="btn sm" data-act="add-medplan" data-pet="${p.id}">${ic('pill', 15)}用藥計畫</button></div>
      </div>
    </div>
    <div class="card">
      <div class="card-h"><h3 class="ih">${ic('pill', 18)}用藥計畫與最近紀錄</h3><span class="spacer"></span><a class="small" href="#/meds">用藥管理${ic('chevronRight', 14)}</a></div>
      <div class="list">${db.medications.filter((pl) => pl.petId === id).map((pl) => {
        const last = db.medLogs.filter((l) => l.planId === pl.id).sort((a, b) => b.givenAt.localeCompare(a.givenAt))[0];
        return `<div class="li"><div class="main-txt"><div class="t">${esc(pl.name)} ${planTag(pl)}</div>
          <div class="s">${esc([pl.dose, MED_FREQ[pl.frequency]?.[0], (pl.times || []).join('、'), pl.reason].filter(Boolean).join('・'))}</div>
          <div class="s">${last ? `最近：${fmtDT(last.givenAt)} ${esc(last.byName)}${LOG_STATUS[last.status]?.[0] || ''}` : '尚無用藥紀錄'}</div></div>
          <button class="btn sm ghost" data-act="edit-medplan" data-id="${pl.id}">編輯</button></div>`;
      }).join('') || '<div class="empty">尚無用藥計畫</div>'}</div>
    </div>
    <div class="card">
      <div class="card-h"><h3 class="ih">${ic('history', 18)}照護時間軸</h3></div>
      ${tl.length ? `<div class="timeline">${tl.map((x) => `<div class="tl-item" style="--c:${x.c}">
        <div class="row" style="gap:6px"><span class="muted small">${fmtDate(x.d)}</span><b class="inl" style="color:var(--text)"><span style="color:${x.c}">${ic(x.icon, 15)}</span>${esc(x.t)}</b>
        <button class="btn sm ghost" data-act="${x.act}" data-id="${x.id}">編輯</button></div>
        <div class="muted small">${esc(x.s)}</div></div>`).join('')}</div>` : '<div class="empty">尚無紀錄</div>'}
    </div>
  </div>`;
};
function weightChart(pts) {
  if (pts.length < 2) return '<div class="empty">至少需要兩筆含體重的醫療紀錄才能繪製趨勢</div>';
  const W = 460, H = 150, P = 28;
  const ws = pts.map((p) => p.w); const min = Math.min(...ws) - 0.3, max = Math.max(...ws) + 0.3;
  const x = (i) => P + (i * (W - P * 2)) / (pts.length - 1);
  const y = (w) => H - P - ((w - min) / (max - min)) * (H - P * 2);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.w)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="體重變化折線圖">
    <path d="${path}" fill="none" stroke="var(--primary)" stroke-width="2.5"/>
    ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.w)}" r="4" fill="var(--primary)"/><text x="${x(i)}" y="${y(p.w) - 9}" text-anchor="middle" font-size="11" fill="var(--text)">${p.w}</text><text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="var(--muted)">${p.d.slice(5)}</text>`).join('')}
  </svg>`;
}

/* =====================================================================
 * 頁面：醫療紀錄 / 美容照護
 * ===================================================================== */
function recordsView(isMed) {
  const rows = (isMed ? db.medical : db.grooming)
    .filter((r) => ui.recPet === 'all' || r.petId === ui.recPet)
    .filter((r) => !ui.recQ || JSON.stringify(r).includes(ui.recQ))
    .sort((a, b) => b.date.localeCompare(a.date));
  const total = rows.reduce((s, r) => s + (Number(r.cost) || 0), 0);
  return `<div class="stack">
    <div class="row">
      <select class="select" id="rec-pet" data-model="recPet"><option value="all">全部寵物</option>${petOptions().map(([v, l]) => `<option value="${v}" ${ui.recPet === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      <input class="input" id="rec-q" data-model="recQ" placeholder="搜尋紀錄內容…" value="${esc(ui.recQ)}" style="flex:1;max-width:300px">
      <span class="muted small">共 ${rows.length} 筆・合計 ${money(total)}</span>
      <span class="spacer"></span>
      <a class="btn" href="#/map">${ic('map', 16)}查詢附近${isMed ? '動物醫院' : '美容店'}</a>
      <button class="btn primary" data-act="${isMed ? 'add-med' : 'add-groom'}">${ic('plus', 16)}新增${isMed ? '醫療' : '照護'}紀錄</button>
    </div>
    <div class="card tbl-wrap" style="padding:6px 12px">
      ${rows.length ? `<table class="tbl"><thead><tr><th>日期</th><th>寵物</th><th>類型</th><th>${isMed ? '診斷 / 醫院' : '地點'}</th><th>${isMed ? '治療・用藥' : '說明'}</th><th>費用</th><th>下次</th><th>紀錄者</th></tr></thead><tbody>
      ${rows.map((r) => { const p = pet(r.petId); return `<tr class="clickable" data-act="${isMed ? 'edit-med' : 'edit-groom'}" data-id="${r.id}">
        <td style="white-space:nowrap">${fmtDate(r.date)}</td><td style="white-space:nowrap">${esc(p.name)}</td><td><span class="tag ${isMed ? 'red' : 'orange'}">${esc(r.type)}</span></td>
        <td>${isMed ? `<b>${esc(r.title)}</b><div class="muted small">${esc(r.clinic)}</div>` : esc(r.shop)}</td>
        <td class="small">${esc(r.detail)}${isMed && r.medication ? `<div class="inl">${ic('pill', 13)}${esc(r.medication)}</div>` : ''}${isMed && r.weight ? `<div class="muted">體重 ${r.weight} kg</div>` : ''}</td>
        <td>${money(r.cost)}</td><td style="white-space:nowrap">${r.nextDate ? `${fmtDate(r.nextDate)}<div class="muted small">${rel(r.nextDate)}</div>` : '—'}</td>
        <td style="white-space:nowrap">${esc(member(r.by).name)}</td></tr>`; }).join('')}
      </tbody></table>` : '<div class="empty">沒有符合條件的紀錄</div>'}
    </div>
  </div>`;
}
VIEWS.medical = () => recordsView(true);
VIEWS.grooming = () => recordsView(false);

/* =====================================================================
 * 頁面：用藥管理（用藥計畫 + 實際用藥歷史紀錄）
 * ---------------------------------------------------------------------
 * ・用藥計畫（db.medications）：藥品、原因、劑量、頻率、時間、起訖日期
 * ・用藥紀錄（db.medLogs）：每次實際餵藥都新增一筆獨立紀錄，不覆蓋計畫狀態
 * ・預定時段的紀錄 ID 固定為「計畫ID_日期-時間」，雲端模式以 Firestore
 *   Transaction 檢查，多位家人同時按下也只會留下第一筆
 * ===================================================================== */
const MED_FREQ = { daily1: ['每日 1 次', ['08:00']], daily2: ['每日 2 次', ['08:00', '20:00']], daily3: ['每日 3 次', ['08:00', '14:00', '20:00']], weekly: ['每週 1 次', ['09:00']], prn: ['需要時使用', []] };
const LOG_STATUS = { done: ['已完成', 'green'], skipped: ['略過', 'orange'] };
const planActiveOn = (pl, ds) => pl.startDate <= ds && (!pl.endDate || ds <= pl.endDate);
function planTag(pl) {
  const today = localDate(new Date());
  if (pl.endDate && pl.endDate < today) return '<span class="tag">已結束</span>';
  if (pl.startDate > today) return '<span class="tag blue">尚未開始</span>';
  return '<span class="tag green">進行中</span>';
}
const slotKeyOf = (ds, t) => `${ds.replace(/-/g, '')}-${t.replace(':', '')}`;
function medSlots(ds) {
  const out = [];
  (db.medications || []).forEach((pl) => {
    if (pl.frequency === 'prn' || !planActiveOn(pl, ds)) return;
    if (pl.frequency === 'weekly' && toDate(ds).getDay() !== toDate(pl.startDate).getDay()) return;
    const times = pl.times?.length ? pl.times : (MED_FREQ[pl.frequency]?.[1] || []);
    times.forEach((t) => {
      const slotKey = slotKeyOf(ds, t);
      out.push({ plan: pl, time: t, at: `${ds}T${t}`, slotKey, log: (db.medLogs || []).find((l) => l.planId === pl.id && l.slotKey === slotKey) });
    });
  });
  return out.sort((a, b) => a.at.localeCompare(b.at));
}
function parseTimes(s, freq) {
  if (freq === 'prn') return [];
  const arr = String(s || '').split(/[,，、\s]+/).filter(Boolean);
  if (!arr.length) return [...MED_FREQ[freq][1]];
  const out = [];
  for (const t of arr) {
    const m = t.match(/^(\d{1,2}):(\d{2})$/);
    if (!m || +m[1] > 23 || +m[2] > 59) return null;
    out.push(`${pad(+m[1])}:${m[2]}`);
  }
  return [...new Set(out)].sort().slice(0, 6);
}
const canUndoLog = (l) => isAdmin() || l.byUid === meId();
function slotRow(s) {
  const p = pet(s.plan.petId); const l = s.log; const late = !l && toDate(s.at) <= new Date();
  return `<div class="li">
    <span class="med-time">${esc(s.time)}</span>
    <div class="main-txt"><div class="t">${esc(s.plan.name)}・${esc(p.name)}</div>
      <div class="s">${esc(s.plan.dose || '')}${l ? `${s.plan.dose ? '・' : ''}${esc(l.byName)} 於 ${fmtTime(l.givenAt)} ${LOG_STATUS[l.status]?.[0] || ''}${l.dose && l.dose !== s.plan.dose ? `（實際劑量 ${esc(l.dose)}）` : ''}` : ''}</div></div>
    ${l ? `<span class="tag ${LOG_STATUS[l.status]?.[1] || ''}">${ic('check', 12)}${LOG_STATUS[l.status]?.[0] || ''}</span>`
      : `${late ? '<span class="tag red">未完成</span>' : ''}<button class="btn sm primary" data-act="med-give" data-id="${s.plan.id}" data-slot="${s.slotKey}" data-at="${s.at}">完成餵藥</button>`}
  </div>`;
}
VIEWS.meds = () => {
  if (!ui.medDay) ui.medDay = localDate(new Date());
  const ds = ui.medDay; const today = localDate(new Date());
  const byPet = (x) => ui.medPet === 'all' || x.petId === ui.medPet;
  const slots = medSlots(ds).filter((s) => byPet(s.plan));
  const plans = (db.medications || []).filter(byPet).sort((a, b) => (b.endDate || '9999').localeCompare(a.endDate || '9999') || a.name.localeCompare(b.name));
  const prn = plans.filter((pl) => pl.frequency === 'prn' && planActiveOn(pl, today));
  const logs = (db.medLogs || []).filter(byPet).sort((a, b) => b.givenAt.localeCompare(a.givenAt));
  const dayLabel = ds === today ? '今天' : `${fmtDate(ds)}（週${WEEK[toDate(ds).getDay()]}）`;
  return `<div class="stack">
    <div class="row">
      <select class="select" id="med-pet" data-model="medPet"><option value="all">全部寵物</option>${petOptions().map(([v, l]) => `<option value="${v}" ${ui.medPet === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      <span class="muted small">${isCloud() ? '用藥計畫與紀錄儲存在雲端，家人即時同步' : '本機示範模式：資料只存在此瀏覽器'}</span>
      <span class="spacer"></span>
      <button class="btn primary" data-act="add-medplan">${ic('plus', 16)}新增用藥計畫</button>
    </div>
    <div class="grid g2" style="align-items:start">
      <div class="card">
        <div class="card-h"><h3 class="ih">${ic('alarm', 18)}用藥時段</h3><span class="spacer"></span>
          <button class="icon-btn" data-act="med-day" data-id="-1" aria-label="前一天">${ic('chevronLeft', 18)}</button>
          <button class="btn sm ghost" data-act="med-day" data-id="0">${esc(dayLabel)}</button>
          <button class="icon-btn" data-act="med-day" data-id="1" aria-label="後一天">${ic('chevronRight', 18)}</button></div>
        <div class="list">${slots.map(slotRow).join('') || '<div class="empty">這一天沒有排定的用藥</div>'}</div>
        ${prn.length ? `<div class="small muted" style="margin-top:10px">需要時使用的藥品</div><div class="row" style="margin-top:4px">${prn.map((pl) => `<button class="btn sm" data-act="med-give" data-id="${pl.id}">${ic('plus', 14)}${esc(pl.name)}・${esc(pet(pl.petId).name)}</button>`).join('')}</div>` : ''}
        <div class="muted small inl" style="margin-top:10px;align-items:flex-start">${ic('lightbulb', 15)}<span>每次餵藥都會新增一筆歷史紀錄並記下執行的家人。同一時段只能完成一次，多位家人同時按下也只會留下第一筆，避免重複餵藥。</span></div>
      </div>
      <div class="card">
        <div class="card-h"><h3 class="ih">${ic('pill', 18)}用藥計畫</h3></div>
        <div class="list">${plans.map((pl) => `<div class="li"><div class="main-txt"><div class="t">${esc(pl.name)}・${esc(pet(pl.petId).name)} ${planTag(pl)}</div>
          <div class="s">${esc([pl.dose, MED_FREQ[pl.frequency]?.[0], (pl.times || []).join('、')].filter(Boolean).join('・'))}</div>
          <div class="s">${fmtDate(pl.startDate)} ～ ${pl.endDate ? fmtDate(pl.endDate) : '持續'}${pl.reason ? `・原因：${esc(pl.reason)}` : ''}${pl.notes ? `・${esc(pl.notes)}` : ''}</div></div>
          <button class="btn sm ghost" data-act="edit-medplan" data-id="${pl.id}">編輯</button></div>`).join('') || '<div class="empty">尚無用藥計畫</div>'}</div>
      </div>
    </div>
    <div class="card tbl-wrap" style="padding:6px 12px">
      <div class="card-h" style="padding-top:8px"><h3 class="ih">${ic('history', 18)}用藥歷史紀錄</h3><span class="spacer"></span><span class="muted small">共 ${logs.length} 筆</span></div>
      ${logs.length ? `<table class="tbl"><thead><tr><th>用藥時間</th><th>寵物</th><th>藥品</th><th>劑量</th><th>狀態</th><th>預定時段</th><th>執行者</th><th>備註</th><th></th></tr></thead><tbody>
        ${logs.slice(0, 200).map((l) => `<tr><td style="white-space:nowrap">${fmtDT(l.givenAt)}</td><td style="white-space:nowrap">${esc(pet(l.petId).name)}</td><td>${esc(l.medName)}</td><td>${esc(l.dose || '—')}</td>
          <td><span class="tag ${LOG_STATUS[l.status]?.[1] || ''}">${LOG_STATUS[l.status]?.[0] || esc(l.status)}</span></td><td style="white-space:nowrap">${l.scheduledAt ? fmtDT(l.scheduledAt) : '需要時'}</td>
          <td style="white-space:nowrap">${esc(l.byName)}</td><td class="small">${esc(l.note || '')}</td>
          <td>${canUndoLog(l) ? `<button class="btn sm ghost danger" data-act="med-undo" data-id="${esc(l.id)}">撤銷</button>` : ''}</td></tr>`).join('')}
      </tbody></table>` : '<div class="empty">尚無用藥紀錄</div>'}
    </div>
  </div>`;
};
function medPlanForm(pl, petId) {
  if (!needPets()) return;
  const isNew = !pl;
  openForm({
    title: isNew ? '新增用藥計畫' : '編輯用藥計畫',
    data: pl ? { ...pl, times: (pl.times || []).join(', ') } : { petId: petId || db.pets[0].id, frequency: 'daily2', startDate: localDate(new Date()), times: '' },
    fields: [
      { name: 'petId', label: '寵物', type: 'select', options: petOptions(), half: true },
      { name: 'name', label: '藥品名稱', required: true, half: true, placeholder: '例：口服抗生素' },
      { name: 'reason', label: '使用原因', half: true, placeholder: '例：皮膚炎' },
      { name: 'dose', label: '劑量', half: true, placeholder: '例：1 顆、0.5 ml' },
      { name: 'frequency', label: '用藥頻率', type: 'select', options: Object.entries(MED_FREQ).map(([k, [l]]) => [k, l]), half: true },
      { name: 'times', label: '用藥時間', half: true, placeholder: '例：08:00, 20:00', hint: '留空則依頻率使用預設時間' },
      { name: 'startDate', label: '開始日期', type: 'date', required: true, half: true },
      { name: 'endDate', label: '結束日期', type: 'date', half: true, hint: '留空表示持續用藥' },
      { name: 'notes', label: '備註', type: 'textarea', placeholder: '例：飯後給藥' },
    ],
    onSubmit: (v) => {
      const times = parseTimes(v.times, v.frequency);
      if (times === null) { toast('用藥時間格式錯誤，請輸入 HH:MM，例如 08:00, 20:00'); return false; }
      if (v.endDate && v.endDate < v.startDate) { toast('結束日期不可早於開始日期'); return false; }
      const data = { ...v, times };
      if (isNew) db.medications.push({ id: uid(), by: meId(), ...data }); else Object.assign(pl, data);
      save(`${isNew ? '新增' : '更新'}了 ${pet(v.petId).name} 的用藥計畫「${v.name}」`).then((ok) => ok && toast(`已儲存用藥計畫「${v.name}」`));
    },
    onDelete: isNew ? null : () => {
      db.medications = db.medications.filter((x) => x.id !== pl.id);
      save(`刪除了用藥計畫「${pl.name}」（歷史紀錄保留）`).then((ok) => ok && toast('已刪除用藥計畫，歷史紀錄仍保留'));
    },
  });
}
function medLogForm(plan, slotKey, at) {
  const p = pet(plan.petId);
  openForm({
    title: `記錄用藥：${plan.name}（${p.name}）`, submitText: '確認記錄',
    data: { givenAt: localISO(new Date()), dose: plan.dose || '', status: 'done', note: '' },
    fields: [
      { name: 'givenAt', label: '實際用藥時間', type: 'datetime-local', required: true, half: true, hint: at ? `預定時段：${fmtDT(at)}` : '需要時使用' },
      { name: 'dose', label: '實際劑量', half: true },
      { name: 'status', label: '狀態', type: 'select', options: [['done', '已完成餵藥'], ['skipped', '略過（未給藥）']], half: true },
      { name: 'note', label: '備註', type: 'textarea', placeholder: '例：混在罐頭裡吃完' },
    ],
    onSubmit: (v) => { recordMedLog({ planId: plan.id, petId: plan.petId, medName: plan.name, petName: p.name, slotKey: slotKey || null, scheduledAt: at || null, ...v }); },
  });
}
const medBusy = new Set();
async function recordMedLog(log) {
  const key = log.slotKey ? `${log.planId}_${log.slotKey}` : null;
  if (key && medBusy.has(key)) return; // 防止連點
  if (key) medBusy.add(key);
  log.givenAt = String(log.givenAt).slice(0, 16);
  const text = `${log.status === 'done' ? '完成餵藥' : '略過用藥'}「${log.medName}」（${log.petName}）`;
  try {
    if (isCloud()) {
      await Cloud.recordMedLog(log);
      toast(`已記錄：${text}`);
    } else {
      const dup = key && db.medLogs.find((l) => l.id === key);
      if (dup) { toast(`這個時段已由 ${dup.byName} 完成，不會重複記錄`); return; }
      db.medLogs.unshift({ id: key || uid(), petId: log.petId, planId: log.planId, medName: log.medName, slotKey: log.slotKey, scheduledAt: log.scheduledAt, givenAt: log.givenAt, dose: log.dose, status: log.status, byUid: meId(), byName: me().name, note: log.note, createdAt: Date.now() });
      if (await save(text)) toast(`已記錄：${text}`);
    }
  } catch (e) {
    toast(e.app ? e.message : `記錄失敗：${Cloud ? Cloud.friendly(e) : e.message}`);
  } finally { if (key) medBusy.delete(key); }
}

/* =====================================================================
 * 頁面：診所預約（清單 + 月曆）
 * ===================================================================== */
VIEWS.appointments = () => {
  if (!ui.calMonth) ui.calMonth = localDate(new Date()).slice(0, 7);
  const now = new Date();
  let list = [...db.appointments];
  if (ui.calDay) list = list.filter((a) => a.datetime.startsWith(ui.calDay));
  else if (ui.apptFilter === 'upcoming') list = list.filter((a) => toDate(a.datetime) >= now && ['pending', 'confirmed'].includes(a.status));
  else if (ui.apptFilter === 'past') list = list.filter((a) => toDate(a.datetime) < now || ['done', 'cancelled'].includes(a.status));
  list.sort((a, b) => (ui.apptFilter === 'past' ? b.datetime.localeCompare(a.datetime) : a.datetime.localeCompare(b.datetime)));
  const favs = db.favorites.filter((f) => ['vet', 'er', 'grooming', 'care'].includes(f.cat));

  return `<div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,330px);align-items:start" id="appt-grid">
    <div class="stack">
      <div class="card row" style="background:var(--primary-2);border-color:transparent">
        <div style="flex:1;min-width:220px"><b class="inl">${ic('calendarCheck', 18)}線上預約合作店家</b><div class="small muted">在智慧地圖上選擇動物醫院或美容店，即可查看空班時段並一鍵完成預約。</div></div>
        <a class="btn primary" href="#/map">${ic('map', 16)}開啟地圖找店家</a>
      </div>
      ${favs.length ? `<div><div class="sec-title" style="font-size:15px">${ic('heart', 17)}從家庭收藏快速預約</div><div class="row">${favs.map((f) => `<button class="btn sm" data-act="book-fav" data-id="${esc(f.id)}"><span style="color:${catOf(f.cat).color}">${ic(catOf(f.cat).icon, 15)}</span>${esc(f.name)}</button>`).join('')}</div></div>` : ''}
      <div class="row">
        <div class="tabs">${[['upcoming', '即將到來'], ['past', '歷史紀錄'], ['all', '全部']].map(([k, l]) => `<button class="${ui.apptFilter === k && !ui.calDay ? 'on' : ''}" data-act="appt-filter" data-id="${k}">${l}</button>`).join('')}</div>
        ${ui.calDay ? `<span class="tag orange">${ic('calendar', 13)}${fmtDate(ui.calDay)} <a href="javascript:void 0" data-act="cal-day" data-id="" aria-label="清除日期" style="display:inline-flex">${ic('x', 13)}</a></span>` : ''}
        <span class="spacer"></span>
        <button class="btn" data-act="add-appt">${ic('plus', 16)}手動新增</button>
      </div>
      <div class="card" style="padding:6px 14px">
        ${list.map((a) => {
          const p = pet(a.petId); const [sl, sc] = APPT_STATUS[a.status];
          const nav = a.lat ? gmapsDir(a.lat, a.lng, 'driving') : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a.place + ' ' + (a.addr || ''))}`;
          return `<div class="li" style="align-items:flex-start">
            ${avatarHtml(p, 'md')}
            <div class="main-txt"><div class="t">${esc(a.service)}・${esc(p.name)} <span class="tag ${sc}">${sl}</span> ${a.online ? '<span class="tag blue">線上預約</span>' : ''}</div>
              <div class="s inl">${ic('clock', 13)}${fmtDT(a.datetime)}（${rel(a.datetime)}）</div>
              <div class="s inl">${ic('pin', 13)}${esc(a.place)}${a.addr ? `・${esc(a.addr)}` : ''}${a.phone ? `・<a href="${telHref(a.phone)}" class="inl">${ic('phone', 12)}${esc(a.phone)}</a>` : ''}</div>
              ${a.notes ? `<div class="s inl">${ic('note', 13)}${esc(a.notes)}</div>` : ''}
              <div class="s">由 ${esc(member(a.by).name)} 建立</div>
            </div>
            <div class="row" style="flex-direction:column;align-items:stretch;gap:4px">
              ${a.status === 'pending' ? `<button class="btn sm" data-act="appt-status" data-id="${a.id}" data-status="confirmed">${ic('check', 15)}確認</button>` : ''}
              ${['pending', 'confirmed'].includes(a.status) ? `<button class="btn sm" data-act="appt-done" data-id="${a.id}">完成並記錄</button>` : ''}
              <a class="btn sm" target="_blank" rel="noopener" href="${nav}">${ic('navigation', 15)}導航</a>
              <button class="btn sm ghost" data-act="edit-appt" data-id="${a.id}">編輯</button>
            </div>
          </div>`;
        }).join('') || '<div class="empty">沒有預約</div>'}
      </div>
    </div>
    <div class="card">${calendar()}</div>
  </div>
  <style>@media (max-width: 900px){ #appt-grid{grid-template-columns:1fr !important} }</style>`;
};
function calendar() {
  const [y, m] = ui.calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const start = new Date(first); start.setDate(1 - first.getDay());
  const todayS = localDate(new Date());
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const ds = localDate(d);
    const nA = db.appointments.filter((a) => a.datetime.startsWith(ds) && a.status !== 'cancelled').length;
    const nR = db.reminders.filter((r) => !r.done && r.due.startsWith(ds)).length;
    cells += `<button class="${d.getMonth() !== m - 1 ? 'other' : ''} ${ds === todayS ? 'today' : ''} ${ui.calDay === ds ? 'sel' : ''}" data-act="cal-day" data-id="${ds}">
      ${d.getDate()}<span class="dots">${'<i></i>'.repeat(Math.min(nA, 3))}${'<i class="r"></i>'.repeat(Math.min(nR, 2))}</span></button>`;
  }
  return `<div class="card-h"><button class="icon-btn" data-act="cal-nav" data-id="-1" aria-label="上個月">${ic('chevronLeft', 20)}</button><h3 style="flex:1;text-align:center">${y} 年 ${m} 月</h3><button class="icon-btn" data-act="cal-nav" data-id="1" aria-label="下個月">${ic('chevronRight', 20)}</button></div>
    <div class="cal">${WEEK.map((w) => `<div class="dow">${w}</div>`).join('')}${cells}</div>
    <div class="row small muted" style="margin-top:10px"><span class="dot" style="background:var(--accent)"></span>預約 <span class="dot" style="background:var(--primary)"></span>提醒</div>`;
}

/* ---------- 線上預約：查看空班時段 ---------- */
let book = null;
function openBooking(place) {
  if (!needPets()) return;
  const isGroom = ['grooming', 'care'].includes(place.cat);
  book = { place, date: localDate(new Date()), slot: null, petId: db.pets[0].id, service: isGroom ? '洗澡' : '一般門診', notes: '', remind: 'both', isGroom };
  renderBooking(); $('#dlg').showModal();
}
function slotsFor(key, dateStr) {
  const out = []; const d = toDate(dateStr); const dow = d.getDay();
  const closed = hash(key) % 7 === dow && dow !== 6; // 每家店一天公休（示意）
  for (let h = 9; h < 20; h++) for (const mm of [0, 30]) {
    if (h === 12 || (h === 13 && mm === 0)) continue; // 午休
    const t = `${pad(h)}:${pad(mm)}`; const dt = `${dateStr}T${t}`;
    const mine = db.appointments.some((a) => a.placeKey === key && a.datetime === dt && a.status !== 'cancelled');
    const busy = closed || hash(key + dt) % 10 < 3;
    out.push({ t, dt, avail: !busy && !mine && toDate(dt) > new Date(), mine });
  }
  return { closed, slots: out };
}
function renderBooking() {
  const b = book; const p = b.place;
  const days = Array.from({ length: 10 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return localDate(d); });
  const { closed, slots } = slotsFor(p.id, b.date);
  const services = b.isGroom ? ['洗澡', '洗澡＋修毛', '全身美容', '剪指甲', 'SPA', '寵物住宿'] : ['一般門診', '疫苗施打', '健康檢查', '回診追蹤', '驅蟲', '牙科檢查', '急診'];
  $('#dlg').innerHTML = `<div class="form">
    <header><h3>線上預約</h3><button type="button" class="icon-btn" data-close aria-label="關閉">${ic('x', 20)}</button></header>
    <div class="form-body" style="display:flex;flex-direction:column;gap:14px">
      <div class="card" style="padding:12px;background:var(--surface-2);box-shadow:none">
        <b class="inl"><span style="color:${catOf(p.cat).color}">${ic(catOf(p.cat).icon, 17)}</span>${esc(p.name)}</b> ${p.rating != null ? `<span class="tag star">${starStr(p.rating)}</span>` : ''}
        <div class="small muted">${esc(p.addr || '')}${p.phone ? '・' + esc(p.phone) : ''}</div>
      </div>
      <div class="grid g2" style="gap:10px">
        <div class="f"><label>寵物</label><select id="bk-pet">${petOptions().map(([v, l]) => `<option value="${v}" ${v === b.petId ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        <div class="f"><label>服務項目</label><select id="bk-svc">${services.map((s) => `<option ${s === b.service ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
      </div>
      <div><label>選擇日期</label><div class="days" style="margin-top:4px">${days.map((d) => { const x = toDate(d); return `<button type="button" class="${d === b.date ? 'on' : ''}" data-act="bk-date" data-id="${d}"><span class="small">${dayDiff(d) === 0 ? '今天' : '週' + WEEK[x.getDay()]}</span><b>${x.getMonth() + 1}/${x.getDate()}</b></button>`; }).join('')}</div></div>
      <div><label>空班時段 <span class="muted small">（灰色為已滿或非營業時間）</span></label>
        ${closed ? '<div class="empty">本日公休，請選擇其他日期</div>' : `<div class="slots" style="margin-top:6px">${slots.map((s) => `<button type="button" ${s.avail ? '' : 'disabled'} class="${b.slot === s.dt ? 'on' : ''}" data-act="bk-slot" data-id="${s.dt}">${s.t}</button>`).join('')}</div>`}
      </div>
      <div class="grid g2" style="gap:10px">
        <div class="f"><label>事前提醒</label><select id="bk-remind"><option value="both" ${b.remind === 'both' ? 'selected' : ''}>1 天前 + 1 小時前</option><option value="1440" ${b.remind === '1440' ? 'selected' : ''}>1 天前</option><option value="60" ${b.remind === '60' ? 'selected' : ''}>1 小時前</option><option value="0" ${b.remind === '0' ? 'selected' : ''}>不提醒</option></select></div>
        <div class="f"><label>備註給店家</label><input id="bk-notes" value="${esc(b.notes)}" placeholder="例：怕生、需要嘴套"></div>
      </div>
    </div>
    <footer><span class="small muted" style="align-self:center">${b.slot ? `已選：${fmtDT(b.slot)}` : '請選擇時段'}</span><span class="spacer"></span>
      <button type="button" class="btn ghost" data-close>取消</button><button type="button" class="btn primary" data-act="bk-confirm" ${b.slot ? '' : 'disabled'}>確認預約</button></footer>
  </div>`;
}
function syncBookingInputs() {
  if (!book || !$('#bk-pet')) return;
  book.petId = $('#bk-pet').value; book.service = $('#bk-svc').value; book.remind = $('#bk-remind').value; book.notes = $('#bk-notes').value;
}
function confirmBooking() {
  syncBookingInputs(); const b = book; const p = b.place;
  const a = { id: uid(), petId: b.petId, datetime: b.slot, service: b.service, placeKey: p.id, place: p.name, placeType: p.cat, addr: p.addr || '', lat: p.lat, lng: p.lng, phone: p.phone || '', status: 'confirmed', notes: b.notes, by: meId(), online: true };
  db.appointments.push(a);
  const t = toDate(a.datetime).getTime(); const kind = b.isGroom ? 'groom' : 'med';
  const mk = (min) => autoReminder(a.petId, `預約：${a.service}＠${a.place}`, localISO(new Date(t - min * 6e4)), '09:00', kind);
  if (b.remind === '60' || b.remind === 'both') mk(60);
  if (b.remind === '1440' || b.remind === 'both') mk(1440);
  addNotification('預約成功',`${p.name} 已確認 ${pet(a.petId).name} 的「${a.service}」，時間 ${fmtDT(a.datetime)}`);
  $('#dlg').close(); book = null;
  save(`線上預約了 ${p.name}「${a.service}」（${pet(a.petId).name}，${fmtDT(a.datetime)}）`, currentRoute() !== 'map')
    .then((ok) => ok && toast(isCloud() ? '預約成功！已同步給所有家人' : '預約成功！'));
  if (currentRoute() === 'map') renderChrome();
}

/* =====================================================================
 * 頁面：通知提醒
 * ===================================================================== */
const unreadCount = () => (db.notifications || []).filter((n) => !n.read).length;
VIEWS.notifications = () => {
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  let list = [...db.reminders];
  if (ui.remFilter === 'active') list = list.filter((r) => !r.done);
  if (ui.remFilter === 'done') list = list.filter((r) => r.done);
  list.sort((a, b) => a.due.localeCompare(b.due));
  const notifs = db.notifications || [];
  return `<div class="stack">
    ${perm !== 'granted' ? `<div class="card row" style="background:var(--accent-2);border-color:transparent">
      <div style="flex:1;min-width:220px"><b class="inl">${ic('bell', 17)}開啟推播通知</b><div class="small muted">${perm === 'unsupported' ? '此瀏覽器不支援系統通知，將以站內通知提醒。' : perm === 'denied' ? '你已封鎖通知，請到瀏覽器網站設定中允許。' : '允許後，提醒時間到時會跳出系統推播（模擬 Firebase Cloud Messaging）。'}</div></div>
      ${perm === 'default' ? '<button class="btn accent" data-act="notif-perm">允許通知</button>' : ''}</div>` : ''}
    <div class="grid g2" style="align-items:start">
      <div class="stack" style="gap:12px">
        <div class="row">
          <div class="tabs">${[['active', '進行中'], ['done', '已完成'], ['all', '全部']].map(([k, l]) => `<button class="${ui.remFilter === k ? 'on' : ''}" data-act="rem-filter" data-id="${k}">${l}</button>`).join('')}</div>
          <span class="spacer"></span><button class="btn primary" data-act="add-rem">${ic('plus', 16)}新增提醒</button>
        </div>
        <div class="card" style="padding:6px 12px"><div class="list">${list.map(reminderRow).join('') || '<div class="empty">沒有提醒</div>'}</div></div>
        <div class="muted small inl" style="align-items:flex-start">${ic('lightbulb', 15)}<span>填寫醫療 / 美容紀錄的「下次日期」或建立預約時，會自動產生提醒；重複提醒完成打卡後自動排入下一次，家人可即時看到誰已完成（避免重複餵藥）。</span></div>
      </div>
      <div class="card">
        <div class="card-h"><h3 class="ih">${ic('inbox', 18)}推播通知紀錄</h3><span class="spacer"></span><button class="btn sm ghost" data-act="test-notif">${ic('flask', 15)}測試</button>${unreadCount() ? '<button class="btn sm" data-act="read-all">全部已讀</button>' : ''}</div>
        <div class="list">${notifs.slice(0, 30).map((n) => `<div class="li"><span class="dot" style="background:${n.read ? 'var(--line)' : 'var(--danger)'}"></span><div class="main-txt"><div class="t">${esc(noEmoji(n.title))}</div><div class="s">${esc(noEmoji(n.body))}・${ago(n.ts)}</div></div></div>`).join('') || '<div class="empty">尚無通知</div>'}</div>
      </div>
    </div>
  </div>`;
};
function dueReminders() { const now = new Date(); return db.reminders.filter((r) => !r.done && toDate(r.due) <= now); }
function addNotification(title, body) { db.notifications = db.notifications || []; db.notifications.unshift({ id: uid(), ts: Date.now(), title, body, read: false }); }
function checkReminders() {
  if (!meId()) return;
  const now = new Date(); let changed = false;
  db.reminders.forEach((r) => {
    if (!r.done && !r.notified && toDate(r.due) <= now) {
      r.notified = true; changed = true;
      const title = `${pet(r.petId).name}：${r.title}`;
      addNotification(title, `提醒時間 ${fmtDT(r.due)}`); pushNotify(title, `提醒時間 ${fmtDT(r.due)}`);
    }
  });
  if (changed) save(null, currentRoute() !== 'map'); else renderChrome();
}
function pushNotify(title, body) {
  toast(`${title}｜${body}`, 'notify');
  if ('Notification' in window && Notification.permission === 'granted') { try { new Notification(title, { body, tag: title }); } catch (e) { /* ignore */ } }
}
function advanceRepeat(r) {
  const d = toDate(r.due);
  const step = { daily: () => d.setDate(d.getDate() + 1), weekly: () => d.setDate(d.getDate() + 7), monthly: () => d.setMonth(d.getMonth() + 1), yearly: () => d.setFullYear(d.getFullYear() + 1) }[r.repeat];
  step(); while (d <= new Date()) step();
  r.due = localISO(d); r.notified = false; r.done = false;
}
function autoReminder(petId, title, dateStr, time = '09:00', kind = 'rem') {
  if (!dateStr) return;
  const due = dateStr.length === 10 ? `${dateStr}T${time}` : dateStr;
  if (db.reminders.some((r) => r.petId === petId && r.title === title && r.due === due)) return;
  db.reminders.push({ id: uid(), petId, title, kind, due, repeat: 'none', done: false, notified: toDate(due) <= new Date(), note: '' });
}

/* =====================================================================
 * 頁面：家庭共同管理
 * ===================================================================== */
VIEWS.family = () => {
  const f = db.family;
  const acts = db.activity.filter((a) => ui.actFilter === 'all' || a.userId === ui.actFilter);
  const link = `${location.href.split('#')[0]}#/join/${f.code}`;
  const codeHtml = `<span style="font-size:30px;font-weight:700;letter-spacing:${isCloud() ? 3 : 6}px;font-family:Consolas,monospace;color:var(--primary-d)">${esc(f.code)}</span>`;
  const inviteCard = !isCloud() ? `
        <div class="muted small">家庭邀請碼</div>
        <div class="row" style="margin:4px 0 10px">${codeHtml}
          <button class="btn sm" data-act="copy" data-text="${esc(link)}">${ic('copy', 15)}複製邀請連結</button>
          ${isAdmin() ? `<button class="btn sm ghost" data-act="regen-code">${ic('refresh', 15)}重新產生</button>` : ''}</div>
        <div class="muted small">家人註冊時輸入邀請碼即可綁定同一個寵物群組，共同查看與更新寵物資料。</div>
        <div class="row" style="margin-top:12px"><button class="btn primary" data-act="join-family">${ic('key', 16)}以邀請碼新增成員</button></div>`
    : isAdmin() ? `
        <div class="muted small">家庭邀請碼（管理員可見）</div>
        ${f.code ? `<div class="row" style="margin:4px 0 6px">${codeHtml}
            <button class="btn sm" data-act="copy" data-text="${esc(link)}">${ic('copy', 15)}複製邀請連結</button></div>
          <div class="small ${f.codeExpires && f.codeExpires < Date.now() ? '' : 'muted'}" style="${f.codeExpires && f.codeExpires < Date.now() ? 'color:var(--danger)' : ''}">${f.codeExpires ? `有效期限：${fmtDT(localISO(new Date(f.codeExpires)))}${f.codeExpires < Date.now() ? '（已過期）' : ''}` : ''}</div>`
          : '<div class="muted" style="margin:6px 0">目前沒有有效的邀請碼</div>'}
        <div class="row" style="margin-top:10px"><button class="btn primary" data-act="regen-code">${ic('refresh', 15)}${f.code ? '重新產生' : '產生邀請碼'}</button>
          ${f.code ? `<button class="btn ghost danger" data-act="revoke-code">停用邀請碼</button>` : ''}</div>
        <div class="muted small" style="margin-top:8px">邀請碼為 8 碼隨機英數字、${7} 天內有效，只能讓家人以「一般成員」身分加入；重新產生或停用後舊代碼立即失效。</div>`
    : `<div class="muted small">要邀請其他家人，請向家庭管理員索取邀請碼。</div>
        <div class="row" style="margin-top:12px"><button class="btn" data-act="join-family">${ic('key', 16)}以邀請碼加入其他家庭</button>
          <button class="btn ghost danger" data-act="leave-family">${ic('logout', 15)}離開這個家庭</button></div>`;
  return `<div class="stack">
    <div class="grid g2">
      <div class="card">
        <div class="card-h"><h3 class="ih">${ic('home', 18)}${esc(f.name)}</h3><span class="spacer"></span>${isAdmin() ? '<button class="btn sm" data-act="edit-family">編輯</button>' : ''}</div>
        ${inviteCard}
      </div>
      <div class="card">
        <div class="card-h"><h3 class="ih">${ic('sync', 18)}資訊即時同步${isCloud() ? '' : '（示範）'}</h3></div>
        ${isCloud() ? `<ol class="small" style="margin:0;padding-left:18px">
          <li>在另一個瀏覽器（或無痕視窗）以另一個帳號登入，並用邀請碼加入此家庭。</li>
          <li>任一方新增寵物、醫療紀錄、完成餵藥或預約，另一方的畫面會<b>即時更新</b>並跳出通知。</li>
          <li>資料存放在 Cloud Firestore，透過 onSnapshot 即時監聽；權限由 Security Rules 依家庭成員身分把關。</li>
        </ol>
        <div class="muted small" style="margin-top:8px">目前狀態：${esc(Cloud?.syncStatus().text || '')}</div>`
        : `<ol class="small" style="margin:0;padding-left:18px">
          <li>在新分頁開啟本網站（<a href="${esc(location.href.split('#')[0])}#/home" target="_blank">點我開新分頁</a>）。</li>
          <li>在新分頁右上角切換成另一位家人。</li>
          <li>任一分頁新增紀錄、完成餵藥打卡或預約，另一分頁會<b>即時同步</b>並跳出通知。</li>
        </ol>
        <div class="muted small" style="margin-top:8px">本機示範模式以瀏覽器儲存事件模擬同步；設定 Firebase 後可使用雲端模式跨裝置同步。</div>`}
      </div>
    </div>
    <div class="card">
      <div class="card-h"><h3>家庭成員（${f.members.length}）</h3></div>
      <div class="list">${f.members.map((m) => `<div class="li">
        ${memberAvatar(m, 'lg')}
        <div class="main-txt"><div class="t">${esc(m.name)} ${m.id === meId() ? '<span class="tag green">你</span>' : ''} ${m.role === '管理員' ? `<span class="tag orange">${ic('crown', 12)}管理員</span>` : ''}</div>
          <div class="s">${esc(m.email || '')}・${db.activity.filter((a) => a.userId === m.id).length} 筆動態</div></div>
        ${m.id !== meId() && !isCloud() ? `<button class="btn sm" data-act="switch-user" data-id="${m.id}">切換身分</button>` : ''}
        ${isAdmin() || m.id === meId() ? `<button class="btn sm ghost" data-act="edit-member" data-id="${m.id}">編輯</button>` : ''}
      </div>`).join('')}</div>
    </div>
    <div class="card">
      <div class="card-h"><h3 class="ih">${ic('history', 18)}共同管理動態</h3><span class="spacer"></span>
        <select class="select" id="act-filter" data-model="actFilter"><option value="all">所有成員</option>${f.members.map((m) => `<option value="${m.id}" ${ui.actFilter === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></div>
      <div class="list">${acts.slice(0, 40).map(activityRow).join('') || '<div class="empty">沒有動態</div>'}</div>
    </div>
  </div>`;
};
VIEWS.join = (code) => { setTimeout(() => { location.hash = '#/family'; actions['join-family'](null, { code: decodeURIComponent(code || '') }); }, 0); return ''; };

/* =====================================================================
 * 頁面：我的 / 設定
 * ===================================================================== */
VIEWS.me = () => {
  const m = me();
  const mine = db.activity.filter((a) => a.userId === m.id).length;
  return `<div class="stack" style="max-width:820px">
    <div class="card row" style="gap:16px">${memberAvatar(m, 'xl')}
      <div style="flex:1"><h2>${esc(m.name)}</h2><div class="muted">${esc(m.email || '')}${m.phone ? '・' + esc(m.phone) : ''}</div>
        <div class="row" style="margin-top:6px"><span class="tag green">${ic('home', 12)}${esc(db.family.name)}</span><span class="tag">${m.role}</span><span class="tag">${mine} 筆動態</span><span class="tag ${isCloud() ? 'blue' : ''}">${ic('database', 12)}${isCloud() ? '雲端帳號' : '本機示範'}</span></div></div>
      <button class="btn" data-act="edit-member" data-id="${m.id}">編輯個人資料</button></div>
    <div class="grid g2">
      <a class="card li clickable me-link" href="#/pets" style="--cc:#D9A36C"><span class="me-i">${ic('paw', 20)}</span><div class="main-txt"><div class="t">寵物檔案</div><div class="s">${db.pets.length} 隻寵物</div></div>${ic('chevronRight', 18)}</a>
      <a class="card li clickable me-link" href="#/family" style="--cc:#A48CC8"><span class="me-i">${ic('users', 20)}</span><div class="main-txt"><div class="t">家庭共同管理</div><div class="s">${db.family.members.length} 位成員・邀請碼 ${db.family.code}</div></div>${ic('chevronRight', 18)}</a>
      <a class="card li clickable me-link" href="#/meds" style="--cc:#E98282"><span class="me-i">${ic('pill', 20)}</span><div class="main-txt"><div class="t">用藥管理</div><div class="s">${medSlots(localDate(new Date())).filter((s) => !s.log).length} 個今日待完成時段</div></div>${ic('chevronRight', 18)}</a>
      <a class="card li clickable me-link" href="#/appointments" style="--cc:#76A9D4"><span class="me-i">${ic('calendar', 20)}</span><div class="main-txt"><div class="t">我的預約</div><div class="s">${db.appointments.filter((a) => ['pending', 'confirmed'].includes(a.status) && toDate(a.datetime) >= new Date()).length} 個即將到來</div></div>${ic('chevronRight', 18)}</a>
      <a class="card li clickable me-link" href="#/map" data-act="open-favs" style="--cc:#E4A6B8"><span class="me-i">${ic('heart', 20)}</span><div class="main-txt"><div class="t">家庭收藏地點</div><div class="s">${db.favorites.length} 個地點</div></div>${ic('chevronRight', 18)}</a>
      <a class="card li clickable me-link" href="#/settings" style="--cc:#79B99A"><span class="me-i">${ic('settings', 20)}</span><div class="main-txt"><div class="t">系統設定</div><div class="s">地圖金鑰、通知、資料備份</div></div>${ic('chevronRight', 18)}</a>
      <button class="card li clickable me-link" data-act="logout" style="--cc:#E98282;text-align:left;font:inherit;color:inherit"><span class="me-i">${ic('logout', 20)}</span><div class="main-txt"><div class="t">登出</div><div class="s">${isCloud() ? esc(Cloud?.user?.email || '') : '切換其他帳號'}</div></div>${ic('chevronRight', 18)}</button>
    </div>
  </div>`;
};
const getKey = () => store.get('petlife.gkey') || CFG.GOOGLE_MAPS_API_KEY || '';
VIEWS.settings = () => {
  const key = getKey(); const fromCfg = !store.get('petlife.gkey') && CFG.GOOGLE_MAPS_API_KEY;
  return `<div class="stack" style="max-width:800px">
  <div class="card">
    <div class="card-h"><h3 class="ih">${ic('map', 18)}地圖服務（Google Maps API）</h3><span class="spacer"></span>${key && !gmFailed ? '<span class="provider g">Google Maps 已啟用</span>' : '<span class="provider o">使用 OpenStreetMap</span>'}</div>
    <div class="small muted" style="margin-bottom:8px">需啟用 <b>Maps JavaScript API</b>、<b>Places API (New)</b>、<b>Directions API</b>、<b>Geocoding API</b>。啟用後可顯示 Google 店家評價、營業時間與路線規劃。${fromCfg ? '目前金鑰來自 config.js。' : ''}</div>
    <div class="row"><input class="input" id="gkey" style="flex:1;font-family:Consolas,monospace" placeholder="AIza..." value="${esc(store.get('petlife.gkey') || '')}">
      <button class="btn primary" data-act="save-key">儲存並套用</button>${store.get('petlife.gkey') ? '<button class="btn ghost danger" data-act="clear-key">清除</button>' : ''}</div>
    ${gmFailed ? '<div class="small" style="color:var(--danger);margin-top:6px">上次載入 Google Maps 失敗（金鑰無效、未啟用 API 或未開帳單），已暫時改用 OpenStreetMap。</div>' : ''}
  </div>
  <div class="card">
    <div class="card-h"><h3 class="ih">${ic('bell', 18)}通知</h3></div>
    <div class="row"><span>系統通知權限：<b>${'Notification' in window ? { granted: '已允許', denied: '已封鎖', default: '尚未設定' }[Notification.permission] : '不支援'}</b></span><span class="spacer"></span>
      <button class="btn" data-act="notif-perm">要求權限</button><button class="btn" data-act="test-notif">測試通知</button></div>
  </div>
  ${accountCard()}
  <div class="card">
    <div class="card-h"><h3 class="ih">${ic('database', 18)}資料儲存位置</h3><span class="spacer"></span><span class="provider ${isCloud() ? 'g' : 'o'}">${isCloud() ? '雲端模式' : '本機示範模式'}</span></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>功能</th><th>儲存位置</th></tr></thead><tbody>
      ${[['寵物檔案、醫療紀錄、美容照護、預約、提醒事項', 1], ['用藥計畫、用藥歷史紀錄', 1], ['家庭群組、成員與角色、共同管理動態、家庭收藏地點', 1]].map(([k]) => `<tr><td>${k}</td><td>${isCloud() ? '<span class="tag blue">Cloud Firestore</span>' : '<span class="tag">此瀏覽器 localStorage</span>'}</td></tr>`).join('')}
      <tr><td>帳號與密碼</td><td>${isCloud() ? '<span class="tag blue">Firebase Authentication</span>（本系統不保存密碼）' : '<span class="tag">示範帳號（無真實密碼）</span>'}</td></tr>
      <tr><td>站內通知紀錄、Google Maps 金鑰、地圖搜尋結果</td><td><span class="tag">此瀏覽器（不上傳）</span></td></tr>
    </tbody></table></div>
  </div>
  ${isCloud() ? migrateCard() : ''}
  <div class="card">
    <div class="card-h"><h3 class="ih">${ic('download', 18)}資料備份</h3></div>
    <div class="row">
      <button class="btn" data-act="export">${ic('download', 16)}匯出 JSON 備份</button>
      ${isCloud() ? '' : `<label class="btn">${ic('upload', 16)}匯入備份<input type="file" accept=".json,application/json" id="import-file" hidden></label>
      <button class="btn danger" data-act="reset">${ic('rotate', 16)}重設為示範資料</button>`}
    </div>
    ${isCloud() ? '<div class="small muted" style="margin-top:6px">匯出目前家庭的雲端資料（JSON）。雲端模式不提供直接覆蓋匯入，以免覆蓋其他家人的資料；本機資料請使用上方的「移轉到雲端」。</div>' : ''}
  </div>
  <div class="card">
    <div class="card-h"><h3 class="ih">${ic('grid', 18)}系統架構對照（專題規格 → 網頁版）</h3></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>專題規格</th><th>網頁版實作</th></tr></thead><tbody>
      <tr><td>前端：Flutter / Android Studio</td><td>HTML + CSS + JavaScript（RWD，手機版底部導覽：首頁／地圖／通知／我的），部署於 GitHub Pages</td></tr>
      <tr><td>後端／資料庫：Firebase</td><td>Firebase Authentication（電子郵件／密碼）＋ Cloud Firestore（家庭為單位的資料隔離、Security Rules 權限控管、onSnapshot 即時同步、Transaction 防止重複餵藥紀錄）；未設定時以 localStorage 本機示範</td></tr>
      <tr><td>地圖服務：Google Maps API</td><td>Maps JavaScript API、Places API (New) 文字搜尋、Directions 路線規劃、Google Maps 導航連結；無金鑰時以 OpenStreetMap 備援</td></tr>
      <tr><td>通知：Firebase Cloud Messaging</td><td>瀏覽器 Notification API + 站內提醒排程（尚未串接 FCM）</td></tr>
      <tr><td>家庭共同管理</td><td>8 碼隨機邀請碼（7 天有效、管理員可停用）、管理員／成員權限、動態紀錄、跨帳號即時同步</td></tr>
    </tbody></table></div>
  </div>
</div>`;
};
function accountCard() {
  if (!isCloud()) {
    return `<div class="card"><div class="card-h"><h3 class="ih">${ic('user', 18)}帳號與雲端</h3></div>
      <div class="small">目前為<b>本機示範模式</b>：資料只存在此瀏覽器的 localStorage，不會上傳。</div>
      ${FB_CONFIGURED ? `<div class="row" style="margin-top:10px"><button class="btn primary" data-act="use-cloud">${ic('database', 16)}切換到雲端模式（Firebase 帳號）</button></div>
        <div class="small muted" style="margin-top:6px">切換不會刪除本機資料；登入雲端並建立家庭後，可在設定頁把本機資料移轉到雲端。</div>`
        : '<div class="small muted" style="margin-top:6px">尚未在 firebase-config.js 填入 Firebase 設定，因此無法使用雲端模式。</div>'}</div>`;
  }
  const s = Cloud.syncStatus();
  return `<div class="card"><div class="card-h"><h3 class="ih">${ic('user', 18)}帳號與雲端</h3><span class="spacer"></span><span class="sync-line ${s.cls}">${esc(s.text)}</span></div>
    <div class="grid g2" style="gap:4px 18px">
      <div><span class="muted small">登入帳號</span><div>${esc(Cloud.user?.email || '')}</div></div>
      <div><span class="muted small">使用者 UID</span><div style="font-family:Consolas,monospace;font-size:13px;word-break:break-all">${esc(Cloud.uid || '')}</div></div>
      <div><span class="muted small">Firebase 專案</span><div>${esc(FB_CFG.projectId)}</div></div>
      <div><span class="muted small">家庭 ID ／ 角色</span><div style="font-family:Consolas,monospace;font-size:13px;word-break:break-all">${esc(db.family.id)}・${isAdmin() ? '管理員' : '成員'}</div></div>
    </div>
    ${Cloud.lastWriteError ? `<div class="small" style="color:var(--danger);margin-top:8px">上次儲存失敗：${esc(Cloud.lastWriteError)}</div>` : ''}
    <div class="row" style="margin-top:10px"><button class="btn" data-act="logout">${ic('logout', 16)}登出</button><button class="btn ghost" data-act="use-local">改用本機示範模式</button></div></div>`;
}
function readLocalData() { try { const d = JSON.parse(store.get(KEY)); return d && d.version === 2 ? d : null; } catch (e) { return null; } }
function migrateCard() {
  const d = readLocalData();
  const n = d ? { pets: d.pets?.length || 0, rec: ['medical', 'grooming', 'appointments', 'reminders', 'medications'].reduce((s, k) => s + (d[k]?.length || 0), 0), fav: d.favorites?.length || 0 } : null;
  return `<div class="card"><div class="card-h"><h3 class="ih">${ic('upload', 18)}將本機資料移轉到雲端</h3></div>
    ${!d ? '<div class="small muted">此瀏覽器沒有本機資料。</div>' : `
      <div class="small">此瀏覽器的本機資料：${esc(d.family?.name || '')}・${n.pets} 隻寵物、${n.rec} 筆紀錄（醫療／美容／預約／提醒／用藥計畫）、${n.fav} 個收藏地點。</div>
      <ul class="small muted" style="margin:6px 0;padding-left:18px">
        <li>資料會<b>新增</b>到目前的家庭「${esc(db.family.name)}」，不會覆蓋家庭中既有的資料。</li>
        <li>同一份本機資料只能匯入同一個家庭一次（伺服器端檢查），不會重複匯入。</li>
        <li>紀錄者會標示為你；本機的示範帳號、密碼、通知紀錄與用藥紀錄不會上傳。</li>
        <li>匯入後本機資料<b>仍保留</b>，不會被清除。</li>
      </ul>
      ${isAdmin() ? `<button class="btn primary" data-act="migrate-local">${ic('upload', 16)}確認並移轉到雲端</button>` : '<div class="small muted">只有家庭管理員可以執行移轉。</div>'}`}
  </div>`;
}

/* =====================================================================
 * 表單定義（CRUD）
 * ===================================================================== */
function petForm(p) {
  const isNew = !p;
  openForm({
    title: isNew ? '建立寵物資料' : `編輯 ${p.name}`,
    data: p || { species: '狗', gender: '公', neutered: '否' },
    fields: [
      { name: 'name', label: '名字', required: true, half: true },
      { name: 'species', label: '物種', type: 'select', options: Object.keys(SPECIES), half: true },
      { name: 'breed', label: '品種', half: true, placeholder: '例：柴犬' },
      { name: 'gender', label: '性別', type: 'select', options: ['公', '母', '不明'], half: true },
      { name: 'birthday', label: '生日', type: 'date', half: true },
      { name: 'weight', label: '體重 (kg)', type: 'number', step: '0.1', half: true },
      { name: 'chip', label: '晶片號碼', half: true },
      { name: 'neutered', label: '結紮', type: 'select', options: ['是', '否'], half: true },
      { name: 'notes', label: '備註（過敏、習性等）', type: 'textarea' },
    ],
    onSubmit: (v) => {
      if (isNew) { db.pets.push({ id: uid(), color: PET_COLORS[db.pets.length % PET_COLORS.length], ...v }); save(`新增了寵物「${v.name}」`); }
      else { Object.assign(p, v); save(`更新了 ${p.name} 的基本資料`); }
    },
    // 刪除寵物會一併刪除其所有紀錄，僅限管理員
    onDelete: isNew || !isAdmin() ? null : () => {
      db.pets = db.pets.filter((x) => x.id !== p.id);
      ['medical', 'grooming', 'appointments', 'reminders', 'medications', 'medLogs'].forEach((k) => { db[k] = (db[k] || []).filter((r) => r.petId !== p.id); });
      save(`移除了寵物「${p.name}」及其所有紀錄`).then((ok) => ok && toast(`已刪除「${p.name}」及相關紀錄`)); location.hash = '#/pets';
    },
  });
}
function needPets() { if (!db.pets.length) { toast('請先建立寵物資料'); petForm(); return false; } return true; }

function medForm(r, preset = {}) {
  if (!needPets()) return;
  const isNew = !r;
  openForm({
    title: isNew ? '新增醫療紀錄' : '編輯醫療紀錄',
    data: r || { petId: preset.petId || db.pets[0].id, date: localDate(new Date()), type: preset.type || '看診', clinic: preset.clinic || '' },
    fields: [
      { name: 'petId', label: '寵物', type: 'select', options: petOptions(), half: true },
      { name: 'date', label: '就診日期', type: 'date', required: true, half: true },
      { name: 'type', label: '類型', type: 'select', options: MED_TYPES, half: true },
      { name: 'title', label: '診斷 / 項目', required: true, half: true, placeholder: '例：狂犬病疫苗、皮膚炎' },
      { name: 'clinic', label: '醫院 / 診所', placeholder: '可從智慧地圖直接建立' },
      { name: 'detail', label: '病況與醫囑', type: 'textarea' },
      { name: 'medication', label: '用藥', placeholder: '例：口服抗生素 7 天' },
      { name: 'cost', label: '費用 (NT$)', type: 'number', half: true },
      { name: 'weight', label: '當次體重 (kg)', type: 'number', step: '0.1', half: true },
      { name: 'nextDate', label: '下次回診 / 施打日期', type: 'date', hint: '填寫後會自動建立推播提醒' },
    ],
    onSubmit: (v) => {
      if (isNew) db.medical.push({ id: uid(), by: meId(), ...v }); else Object.assign(r, v);
      if (v.weight) { const latest = db.medical.filter((m) => m.petId === v.petId && m.weight).sort((a, b) => b.date.localeCompare(a.date))[0]; const pp = db.pets.find((x) => x.id === v.petId); if (latest && pp) pp.weight = latest.weight; }
      autoReminder(v.petId, `${v.type}：${v.title}（回診/施打）`, v.nextDate, '09:00', 'med');
      const onMap = currentRoute() === 'map';
      save(`${isNew ? '新增' : '更新'}了 ${pet(v.petId).name} 的醫療紀錄「${v.title}」`, !onMap).then((ok) => ok && onMap && toast('已新增醫療紀錄'));
      if (onMap) renderChrome();
    },
    onDelete: isNew ? null : () => { db.medical = db.medical.filter((x) => x.id !== r.id); save(`刪除了 ${pet(r.petId).name} 的醫療紀錄「${r.title}」`); },
  });
}
function groomForm(r, preset = {}) {
  if (!needPets()) return;
  const isNew = !r;
  openForm({
    title: isNew ? '新增美容及照護紀錄' : '編輯美容及照護紀錄',
    data: r || { petId: preset.petId || db.pets[0].id, date: localDate(new Date()), type: preset.type || '洗澡', shop: preset.shop || '' },
    fields: [
      { name: 'petId', label: '寵物', type: 'select', options: petOptions(), half: true },
      { name: 'date', label: '日期', type: 'date', required: true, half: true },
      { name: 'type', label: '項目', type: 'select', options: GROOM_TYPES, half: true },
      { name: 'shop', label: '美容店 / 地點', half: true, placeholder: '例：汪星人美容沙龍、在家' },
      { name: 'detail', label: '說明', type: 'textarea' },
      { name: 'cost', label: '費用 (NT$)', type: 'number', half: true },
      { name: 'nextDate', label: '下次預計日期', type: 'date', half: true, hint: '填寫後會自動建立提醒' },
    ],
    onSubmit: (v) => {
      if (isNew) db.grooming.push({ id: uid(), by: meId(), ...v }); else Object.assign(r, v);
      autoReminder(v.petId, `${v.type}（定期照護）`, v.nextDate, '09:00', 'groom');
      const onMap = currentRoute() === 'map';
      save(`${isNew ? '新增' : '更新'}了 ${pet(v.petId).name} 的美容紀錄「${v.type}」`, !onMap).then((ok) => ok && onMap && toast('已新增美容紀錄'));
      if (onMap) renderChrome();
    },
    onDelete: isNew ? null : () => { db.grooming = db.grooming.filter((x) => x.id !== r.id); save(`刪除了 ${pet(r.petId).name} 的美容紀錄「${r.type}」`); },
  });
}
function apptForm(a, preset = {}) {
  if (!needPets()) return;
  const isNew = !a;
  openForm({
    title: isNew ? '手動新增預約' : '編輯預約',
    data: a || { petId: preset.petId || db.pets[0].id, datetime: dOff(1, '10:00'), status: 'pending', remind: 'both' },
    fields: [
      { name: 'petId', label: '寵物', type: 'select', options: petOptions(), half: true },
      { name: 'datetime', label: '日期時間', type: 'datetime-local', required: true, half: true },
      { name: 'service', label: '服務項目', required: true, half: true, placeholder: '例：疫苗施打、洗澡美容' },
      { name: 'status', label: '狀態', type: 'select', options: Object.entries(APPT_STATUS).map(([k, [l]]) => [k, l]), half: true },
      { name: 'place', label: '地點名稱', required: true, placeholder: '非合作店家可手動輸入；合作店家請從地圖線上預約' },
      { name: 'addr', label: '地址', half: true },
      { name: 'phone', label: '電話', half: true },
      ...(isNew ? [{ name: 'remind', label: '事前提醒', type: 'select', options: [['both', '1 天前 + 1 小時前'], ['1440', '1 天前'], ['60', '1 小時前'], ['0', '不提醒']] }] : []),
      { name: 'notes', label: '備註', type: 'textarea' },
    ],
    onSubmit: (v) => {
      const remind = v.remind; delete v.remind;
      if (isNew) {
        db.appointments.push({ id: uid(), by: meId(), lat: null, lng: null, placeKey: 'manual:' + v.place, placeType: /美容|洗澡|修毛/.test(v.service) ? 'grooming' : 'vet', online: false, ...v });
        const t = toDate(v.datetime).getTime(); const kind = /美容|洗澡|修毛/.test(v.service) ? 'groom' : 'med';
        const mk = (min) => autoReminder(v.petId, `預約：${v.service}＠${v.place}`, localISO(new Date(t - min * 6e4)), '09:00', kind);
        if (remind === '60' || remind === 'both') mk(60);
        if (remind === '1440' || remind === 'both') mk(1440);
      } else Object.assign(a, v);
      save(`${isNew ? '建立' : '更新'}了預約「${v.service}」（${pet(v.petId).name}，${fmtDT(v.datetime)}）`);
    },
    onDelete: isNew ? null : () => { db.appointments = db.appointments.filter((x) => x.id !== a.id); save(`刪除了預約「${a.service}」`); },
  });
}
function remForm(r, petId) {
  if (!needPets()) return;
  const isNew = !r;
  openForm({
    title: isNew ? '新增提醒' : '編輯提醒',
    data: r || { petId: petId || db.pets[0].id, due: dOff(0, '20:00'), repeat: 'none', kind: 'rem' },
    fields: [
      { name: 'petId', label: '寵物', type: 'select', options: petOptions(), half: true },
      { name: 'title', label: '提醒內容', required: true, half: true, placeholder: '例：餵藥、疫苗施打' },
      { name: 'kind', label: '分類', type: 'select', options: [['med', '醫療（疫苗、用藥、回診）'], ['groom', '美容'], ['rem', '日常照護']], half: true },
      { name: 'repeat', label: '重複', type: 'select', options: Object.entries(REPEAT), half: true },
      { name: 'due', label: '提醒時間', type: 'datetime-local', required: true },
      { name: 'note', label: '備註', type: 'textarea' },
    ],
    onSubmit: (v) => {
      if (isNew) db.reminders.push({ id: uid(), done: false, notified: false, ...v });
      else { const changedDue = v.due !== r.due; Object.assign(r, v); if (changedDue) r.notified = toDate(v.due) <= new Date(); }
      save(`${isNew ? '新增' : '更新'}了提醒「${v.title}」（${pet(v.petId).name}）`);
    },
    onDelete: isNew ? null : () => { db.reminders = db.reminders.filter((x) => x.id !== r.id); save(`刪除了提醒「${r.title}」`); },
  });
}
/* 雲端模式成員編輯：本人可改稱呼／電話；管理員可調整他人角色或移出家庭（Security Rules 同步把關） */
function cloudMemberForm(m) {
  const self = m.id === meId();
  if (!self && !isAdmin()) return;
  const fail = (e) => toast('儲存失敗：' + Cloud.friendly(e));
  openForm({
    title: self ? '編輯個人資料' : `管理成員：${m.name}`, data: m,
    fields: self
      ? [{ name: 'name', label: '稱呼', required: true, half: true, hint: '頭像會顯示稱呼的第一個字' }, { name: 'phone', label: '電話', half: true }]
      : [{ name: 'role', label: '角色', type: 'select', options: ['管理員', '成員'], hint: '管理員可管理邀請碼、成員角色、刪除寵物與匯入資料' }],
    onSubmit: (v) => {
      if (self) {
        if (!v.name) { toast('請輸入稱呼'); return false; }
        Cloud.updateMember(m.id, { name: v.name.slice(0, 30), phone: (v.phone || '').slice(0, 30) }).then(() => Cloud.updateMyName(v.name)).then(() => toast('已更新個人資料')).catch(fail);
      } else if (v.role !== m.role) {
        Cloud.updateMember(m.id, { role: v.role === '管理員' ? 'admin' : 'member' })
          .then(() => { toast(`已將 ${m.name} 設為${v.role}`); Cloud.addActivity(`將「${m.name}」的角色設為${v.role}`); }).catch(fail);
      }
    },
    onDelete: !self && isAdmin() ? () => {
      Cloud.addActivity(`將「${m.name}」移出家庭`)
        .then(() => Cloud.removeMember(m.id)).then(() => toast(`已將 ${m.name} 移出家庭`)).catch(fail);
    } : null,
  });
}
function memberForm(m) {
  if (isCloud()) return cloudMemberForm(m);
  const admins = db.family.members.filter((x) => x.role === '管理員');
  openForm({
    title: `編輯成員：${m.name}`, data: m,
    fields: [
      { name: 'name', label: '稱呼', required: true, half: true, hint: '頭像會顯示稱呼的第一個字' },
      { name: 'phone', label: '電話', half: true },
      { name: 'email', label: '電子郵件', type: 'email' },
      ...(isAdmin() ? [{ name: 'role', label: '角色', type: 'select', options: ['管理員', '成員'] }] : []),
    ],
    onSubmit: (v) => {
      if (v.role === '成員' && m.role === '管理員' && admins.length === 1) { toast('家庭至少需要一位管理員'); return false; }
      Object.assign(m, v); save(`更新了成員「${m.name}」的資料`);
    },
    onDelete: isAdmin() && m.id !== meId() ? () => { db.family.members = db.family.members.filter((x) => x.id !== m.id); save(`將「${m.name}」移出家庭`); } : null,
  });
}
function printPet(p) {
  const meds = db.medical.filter((r) => r.petId === p.id).sort((a, b) => b.date.localeCompare(a.date));
  const w = window.open('', '_blank'); if (!w) return toast('請允許彈出視窗');
  w.document.write(`<html><head><meta charset="utf-8"><title>${esc(p.name)} 病史摘要</title><style>body{font-family:"Microsoft JhengHei",sans-serif;padding:32px;color:#222}h1{font-size:22px}table{width:100%;border-collapse:collapse;font-size:13px}td,th{border:1px solid #ccc;padding:6px;text-align:left}</style></head><body>
    <h1>${esc(p.name)} 病史摘要</h1><p>${esc(p.species)}・${esc(p.breed || '')}・${esc(p.gender || '')}・生日 ${fmtDate(p.birthday)}（${age(p.birthday)}）・體重 ${p.weight || '—'} kg・晶片 ${esc(p.chip || '—')}</p>
    ${p.notes ? `<p><b>注意事項：</b>${esc(p.notes)}</p>` : ''}
    <table><tr><th>日期</th><th>類型</th><th>診斷 / 項目</th><th>醫院</th><th>病況與醫囑</th><th>用藥</th></tr>
    ${meds.map((r) => `<tr><td>${fmtDate(r.date)}</td><td>${esc(r.type)}</td><td>${esc(r.title)}</td><td>${esc(r.clinic)}</td><td>${esc(r.detail)}</td><td>${esc(r.medication || '')}</td></tr>`).join('')}</table>
    <p style="color:#888;font-size:12px">由 PetLife+ 產生於 ${fmtDT(localISO(new Date()))}</p><script>print()<\/script></body></html>`);
  w.document.close();
}

/* =====================================================================
 * 事件代理
 * ===================================================================== */
const findBy = (k, id) => db[k].find((x) => x.id === id);
const actions = {
  'auth-mode': (el) => { authUi.mode = el.dataset.id; render(); },
  'quick-login': (el) => { setSession(el.dataset.id); toast(`歡迎回來，${member(el.dataset.id).name}！`); location.hash = '#/home'; render(); },
  logout: () => {
    closeDropdowns();
    if (isCloud()) {
      if (!Cloud) return;
      authUi.mode = 'login';
      Cloud.logout().then(() => { db.notifications = []; location.hash = '#/home'; render(); toast('已登出'); }).catch((e) => toast('登出失敗：' + Cloud.friendly(e)));
      return;
    }
    store.set(SESSION, null); store.set(SESSION, null, sessionStorage); render();
  },
  reload: () => location.reload(),
  'use-local': () => { if (isCloud() && !confirm('切換到本機示範模式？雲端資料仍保留在 Firebase，之後可再切回雲端模式登入。')) return; store.set('petlife.mode', 'local'); location.hash = '#/home'; location.reload(); },
  'use-cloud': () => { store.set('petlife.mode', 'cloud'); location.hash = '#/home'; location.reload(); },
  'forgot-pw': () => {
    const email = $('#login-form [name=email]')?.value.trim() || prompt('請輸入註冊時使用的電子郵件：');
    if (!email) return;
    Cloud.resetPassword(email).then(() => toast(`已寄出重設密碼信到 ${email}（若此信箱有註冊）`)).catch((e) => toast('寄送失敗：' + Cloud.friendly(e)));
  },
  'revoke-code': () => {
    if (!confirm('停用後，目前的邀請碼將無法再用來加入家庭。確定停用？')) return;
    Cloud.revokeInvite().then(() => { toast('已停用邀請碼'); Cloud.addActivity('停用了家庭邀請碼'); }).catch((e) => toast('停用失敗：' + Cloud.friendly(e)));
  },
  'leave-family': () => {
    if (!confirm(`確定要離開「${db.family.name}」？離開後將無法查看這個家庭的寵物資料，需要新的邀請碼才能再加入。`)) return;
    Cloud.leaveFamily().then(() => toast('已離開家庭')).catch((e) => toast('離開失敗：' + Cloud.friendly(e)));
  },
  'migrate-local': () => {
    const d = readLocalData(); if (!d) return toast('此瀏覽器沒有本機資料');
    if (!confirm(`將本機的 ${d.pets?.length || 0} 隻寵物與相關紀錄新增到雲端家庭「${db.family.name}」？\n本機資料會保留，不會被刪除。`)) return;
    Cloud.migrateLocal(d).then((r) => toast(`移轉完成：已上傳 ${r.total} 筆資料到雲端`)).catch((e) => toast('移轉失敗：' + (e.app ? e.message : Cloud.friendly(e))));
  },
  'add-medplan': (el) => medPlanForm(null, el?.dataset.pet),
  'edit-medplan': (el) => medPlanForm(findBy('medications', el.dataset.id)),
  'med-give': (el) => { const pl = findBy('medications', el.dataset.id); if (pl) medLogForm(pl, el.dataset.slot, el.dataset.at); },
  'med-undo': (el) => {
    const l = db.medLogs.find((x) => String(x.id) === el.dataset.id); if (!l) return;
    if (!confirm(`撤銷 ${fmtDT(l.givenAt)}「${l.medName}」的用藥紀錄？`)) return;
    db.medLogs = db.medLogs.filter((x) => x !== l);
    save(`撤銷了「${l.medName}」（${pet(l.petId).name}）${fmtDT(l.givenAt)} 的用藥紀錄`).then((ok) => ok && toast('已撤銷用藥紀錄'));
  },
  'med-day': (el) => { const n = Number(el.dataset.id); if (!n) ui.medDay = localDate(new Date()); else { const d = toDate(ui.medDay || localDate(new Date())); d.setDate(d.getDate() + n); ui.medDay = localDate(d); } render(); },
  'go-meds': () => { ui.medDay = localDate(new Date()); location.hash = '#/meds'; },
  'add-pet': () => petForm(),
  'edit-pet': (el) => petForm(findBy('pets', el.dataset.id)),
  'print-pet': (el) => printPet(findBy('pets', el.dataset.id)),
  'add-med': (el) => medForm(null, { petId: el?.dataset.pet }),
  'edit-med': (el) => medForm(findBy('medical', el.dataset.id)),
  'add-groom': (el) => groomForm(null, { petId: el?.dataset.pet }),
  'edit-groom': (el) => groomForm(findBy('grooming', el.dataset.id)),
  'add-appt': (el) => apptForm(null, { petId: el?.dataset.pet }),
  'edit-appt': (el) => apptForm(findBy('appointments', el.dataset.id)),
  'appt-status': (el) => { const a = findBy('appointments', el.dataset.id); a.status = el.dataset.status; save(`將預約「${a.service}」標記為${APPT_STATUS[a.status][0]}`); },
  'appt-done': (el) => {
    const a = findBy('appointments', el.dataset.id); a.status = 'done'; save(`完成了預約「${a.service}」`);
    const isG = a.placeType === 'grooming' || a.placeType === 'care' || /美容|洗澡|修毛/.test(a.service);
    isG ? groomForm(null, { petId: a.petId, shop: a.place }) : medForm(null, { petId: a.petId, clinic: a.place, type: /疫苗/.test(a.service) ? '疫苗' : '看診' });
  },
  'appt-filter': (el) => { ui.apptFilter = el.dataset.id; ui.calDay = null; render(); },
  'cal-day': (el) => { ui.calDay = ui.calDay === el.dataset.id ? null : el.dataset.id || null; if (ui.calDay) ui.calMonth = ui.calDay.slice(0, 7); render(); },
  'cal-nav': (el) => { const [y, m] = ui.calMonth.split('-').map(Number); ui.calMonth = localDate(new Date(y, m - 1 + Number(el.dataset.id), 1)).slice(0, 7); render(); },
  'book-fav': (el) => openBooking(db.favorites.find((f) => f.id === el.dataset.id)),
  'bk-date': (el) => { syncBookingInputs(); book.date = el.dataset.id; book.slot = null; renderBooking(); },
  'bk-slot': (el) => { syncBookingInputs(); book.slot = el.dataset.id; renderBooking(); },
  'bk-confirm': () => confirmBooking(),
  'add-rem': (el) => remForm(null, el?.dataset.pet),
  'edit-rem': (el) => remForm(findBy('reminders', el.dataset.id)),
  'rem-done': (el) => {
    const r = findBy('reminders', el.dataset.id);
    if (!r.done && r.repeat !== 'none') { const t = r.title; advanceRepeat(r); save(`完成打卡「${t}」（${pet(r.petId).name}），下次 ${fmtDT(r.due)}`); }
    else { r.done = !r.done; save(r.done ? `完成打卡「${r.title}」（${pet(r.petId).name}）` : `重新開啟提醒「${r.title}」`); }
  },
  'rem-filter': (el) => { ui.remFilter = el.dataset.id; render(); },
  'read-all': () => { db.notifications.forEach((n) => { n.read = true; }); save(null); },
  'notif-perm': async () => {
    if (!('Notification' in window)) return toast('此瀏覽器不支援系統通知');
    const p = await Notification.requestPermission();
    toast(p === 'granted' ? '已開啟系統通知' : '未取得通知權限'); render();
  },
  'test-notif': () => { addNotification('PetLife+ 測試通知', '通知功能運作正常！'); pushNotify('PetLife+ 測試通知', '通知功能運作正常！'); save(null); },
  'open-favs': () => { mapState.showFav = true; mapState.em = null; },
  'toggle-bell': () => {
    const p = $('#bell-panel'); const open = p.hidden; closeDropdowns(); if (!open) return;
    const due = dueReminders(); const soon = upcomingNotices(4).filter((n) => !n.overdue);
    p.innerHTML = `<div class="dd-title">已到期（${due.length}）</div>${due.map(reminderRow).join('') || '<div class="empty" style="padding:10px">沒有到期事項</div>'}
      <div class="dd-title">即將到來</div><div style="padding:4px">${soon.map(noticeCard).join('') || '<div class="empty" style="padding:10px">—</div>'}</div>
      <a class="dd-item" href="#/notifications" style="justify-content:center">查看所有通知${ic('chevronRight', 16)}</a>`;
    p.hidden = false;
  },
  'switch-menu': () => {
    const p = $('#me-panel'); const open = p.hidden; closeDropdowns(); if (!open) return;
    if (isCloud()) {
      const s = Cloud.syncStatus();
      p.innerHTML = `<div class="dd-title">已登入（雲端帳號）</div><div class="dd-item" style="cursor:default">${memberAvatar(me())}<span style="flex:1">${esc(me().name)}<div class="small muted">${esc(Cloud.user?.email || '')}</div></span><span class="tag">${me().role}</span></div>
        <div class="dd-item" style="cursor:default"><span class="sync-line ${s.cls}">${ic('database', 14)}${esc(s.text)}</span></div>
        <a class="dd-item" href="#/me">${ic('user', 18)}我的</a><a class="dd-item" href="#/settings">${ic('settings', 18)}設定</a><button class="dd-item" data-act="logout">${ic('logout', 18)}登出</button>`;
      p.hidden = false; return;
    }
    p.innerHTML = `<div class="dd-title">切換家庭成員（示範同步用）</div>${db.family.members.map((m) => `<button class="dd-item" data-act="switch-user" data-id="${m.id}">${memberAvatar(m)}<span style="flex:1">${esc(m.name)}<div class="small muted">${m.role}</div></span>${m.id === meId() ? `<span style="color:var(--primary)">${ic('check', 18)}</span>` : ''}</button>`).join('')}
      <a class="dd-item" href="#/me">${ic('user', 18)}我的</a><button class="dd-item" data-act="logout">${ic('logout', 18)}登出</button>`;
    p.hidden = false;
  },
  'switch-user': (el) => { if (isCloud()) return; store.set(SESSION, el.dataset.id, sessionStorage); closeDropdowns(); toast(`已切換為「${member(el.dataset.id).name}」`); render(); },
  'edit-member': (el) => memberForm(db.family.members.find((m) => m.id === el.dataset.id)),
  'edit-family': () => openForm({
    title: '編輯家庭群組', data: db.family, fields: [{ name: 'name', label: '家庭名稱', required: true }],
    onSubmit: (v) => {
      if (!isCloud()) { db.family.name = v.name; save(`將家庭名稱改為「${v.name}」`); return; }
      Cloud.renameFamily(v.name).then(() => { toast('已更新家庭名稱'); Cloud.addActivity(`將家庭名稱改為「${v.name}」`); }).catch((e) => toast('儲存失敗：' + Cloud.friendly(e)));
    },
  }),
  'regen-code': () => {
    if (!isCloud()) { db.family.code = genCode(); save('重新產生了家庭邀請碼'); return; }
    if (!isAdmin()) return toast('只有管理員可以產生邀請碼');
    Cloud.regenInvite().then((c) => { toast(`已產生新的邀請碼 ${c}（7 天內有效）`); Cloud.addActivity('產生了新的家庭邀請碼'); }).catch((e) => toast('產生邀請碼失敗：' + Cloud.friendly(e)));
  },
  'join-family': (el, pre = {}) => (isCloud() ? openForm({
    title: '以邀請碼加入家庭', submitText: '加入', data: { code: pre.code || '' },
    fields: [{ name: 'code', label: '家庭邀請碼', required: true, placeholder: '8 碼英數字', hint: '加入後畫面會切換到新家庭；你在原家庭的成員身分仍會保留。' }],
    onSubmit: (v) => { cloudJoinFamily(null, v.code); },
  }) : openForm({
    title: '以邀請碼加入家庭', submitText: '加入', data: { code: pre.code || '' },
    fields: [
      { name: 'code', label: '家庭邀請碼', required: true, placeholder: '6 碼英數字', hint: `示範用：目前家庭的邀請碼是 ${db.family.code}` },
      { name: 'name', label: '稱呼', required: true, half: true, placeholder: '例：奶奶' },
      { name: 'email', label: '電子郵件', type: 'email', required: true, half: true },
    ],
    onSubmit: (v) => {
      if (v.code.toUpperCase() !== db.family.code) { toast('邀請碼錯誤'); return false; }
      const m = { id: uid(), name: v.name, email: v.email, phone: '', role: '成員', color: MEMBER_COLORS[db.family.members.length % MEMBER_COLORS.length] };
      db.family.members.push(m);
      save(`邀請「${v.name}」加入了家庭`); toast(`已加入！可在登入頁點選「${v.name}」進入（本機示範模式不設密碼）`);
    },
  })),
  copy: (el) => { navigator.clipboard?.writeText(el.dataset.text).then(() => toast('已複製到剪貼簿'), () => prompt('請手動複製：', el.dataset.text)); },
  export: () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `petlife-backup-${localDate(new Date())}.json`; a.click();
  },
  reset: () => { if (isCloud()) return; if (confirm('確定要清除所有資料並還原為示範資料？')) { db = seed(); setSession('m1'); save('重設了示範資料'); toast('已重設'); } },
  'save-key': () => { store.set('petlife.gkey', $('#gkey').value.trim() || null); gmFailed = false; toast('已儲存，重新載入以套用…'); setTimeout(() => location.reload(), 600); },
  'clear-key': () => { store.set('petlife.gkey', null); toast('已清除，重新載入…'); setTimeout(() => location.reload(), 600); },
};
function closeDropdowns() { $('#bell-panel').hidden = true; $('#me-panel').hidden = true; }

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) { if (!e.target.closest('.dropdown')) closeDropdowns(); return; }
  const fn = actions[el.dataset.act];
  if (fn) { if (el.tagName === 'A' && el.getAttribute('href')?.startsWith('javascript')) e.preventDefault(); fn(el); }
});
document.addEventListener('input', (e) => {
  const k = e.target.dataset?.model; if (!k) return;
  ui[k] = e.target.value; render();
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'import-file') {
    const file = e.target.files[0]; if (!file) return;
    if (isCloud()) { toast('雲端模式不支援直接匯入備份檔'); return; }
    file.text().then((t) => { const d = JSON.parse(t); if (d.version !== 2 || !d.family?.members) throw new Error('格式不符'); d.medications = d.medications || []; d.medLogs = d.medLogs || []; db = d; save('匯入了備份資料'); toast('匯入成功'); }).catch((err) => toast('匯入失敗：' + err.message));
  }
});

/* =====================================================================
 * 智慧地圖整合服務
 * ===================================================================== */
/* 分類配色（Pastel）：同一服務類型固定同一顏色，標記、篩選按鈕、清單、資訊卡、圖例共用 */
const CAT_GROUPS = {
  vet:      { label: '動物醫院',     color: '#E98282', ink: '#A94848' },
  groom:    { label: '寵物美容',     color: '#D9A36C', ink: '#8A5A26' },
  shop:     { label: '寵物用品',     color: '#76A9D4', ink: '#366893' },
  friendly: { label: '寵物友善場所', color: '#79B99A', ink: '#357556' },
  stay:     { label: '寵物住宿',     color: '#A48CC8', ink: '#634C8C' },
  other:    { label: '其他服務',     color: '#E4A6B8', ink: '#9C4D68' },
};
/* 內部分類代碼沿用舊版（家庭收藏與預約資料都存有這些代碼，請勿改名） */
const CATS = {
  vet:        { label: '動物醫院',     icon: 'stethoscope', group: 'vet',      gq: '動物醫院' },
  er:         { label: '24H 動物醫院', icon: 'siren',       group: 'vet',      gq: '24小時 動物醫院' },
  grooming:   { label: '寵物美容',     icon: 'scissors',    group: 'groom',    gq: '寵物美容' },
  petshop:    { label: '寵物用品',     icon: 'bag',         group: 'shop',     gq: '寵物用品店' },
  restaurant: { label: '友善餐廳',     icon: 'utensils',    group: 'friendly', gq: '寵物友善餐廳' },
  park:       { label: '友善公園',     icon: 'trees',       group: 'friendly', gq: '寵物公園 狗狗公園' },
  care:       { label: '寵物住宿',     icon: 'bed',         group: 'stay',     gq: '寵物旅館 寵物安親' },
};
Object.values(CATS).forEach((c) => { c.color = CAT_GROUPS[c.group].color; c.ink = CAT_GROUPS[c.group].ink; });
const CAT_OTHER = { label: '其他服務', icon: 'pin', group: 'other', color: CAT_GROUPS.other.color, ink: CAT_GROUPS.other.ink };
const catOf = (k) => CATS[k] || CAT_OTHER;
const catVars = (c) => `--cc:${c.color};--ci:${c.ink}`;
const BOOKABLE = ['vet', 'er', 'grooming', 'care'];
const isMobile = () => window.matchMedia('(max-width: 860px)').matches;
const telHref = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`;

const DEFAULT_CENTER = CFG.DEFAULT_CENTER || [25.0336, 121.3893];
let MP = null;          // 目前使用的地圖轉接器（Google 或 OSM）
let gmFailed = false;   // Google Maps 載入或驗證失敗旗標
let suppressMoveUntil = 0; // 程式自動移動地圖時，不顯示「搜尋此區域」
const mapState = {
  places: [], cats: new Set(), q: '', radius: 'all', minRating: 0, openNow: false, sort: 'dist',
  selected: null, userLoc: null, loading: 0, route: null, showFav: false, center: null, zoom: 14, error: '', searched: false,
  loaded: new Set(), lastBounds: null, lastCenter: null, lastZoom: 14, moved: false, areaId: 0,
  view: 'map', legend: false, em: null, emPet: null,
};
const fmtKm = (km) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`);
const fmtMin = (s) => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} 小時 ${m % 60} 分` : `${m} 分鐘`; };
// Google 店家資訊頁：Google 模式用 Places 回傳的 googleMapsURI；OSM 模式改用「店名＋地址」搜尋
const gPlaceUrl = (p) => p.gmapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name} ${p.addr || ''}`.trim())}`;
const gmapsDir = (lat, lng, mode) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=${mode}`;
function haversine(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad, dLng = (b[1] - a[1]) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
// 距離基準：已定位用使用者位置；未定位時固定用「搜尋當下的地圖中心」，避免點選地點、地圖移動後距離變成 0
const refPoint = () => mapState.userLoc || mapState.em?.ref || mapState.lastCenter || (MP ? MP.center() : DEFAULT_CENTER);
const markerHtml = (p, sel) => { const c = catOf(p.cat); return `<div class="mk ${sel ? 'sel' : ''}" style="${catVars(c)}"><div class="mk-b">${ic(c.icon, 17)}</div>${p.is24 ? '<span class="mk-24">24H</span>' : ''}</div>`; };

/* ---------- 營業時間判斷 ---------- */
function gOpenInfo(roh) {
  const p = roh?.periods; if (!p?.length) return { openNow: null, is24: false };
  const is24 = (p.length === 1 && !p[0].close) || (p.length === 7 && p.every((x) => x.open.hour === 0 && x.open.minute === 0 && x.close && ((x.close.hour === 23 && x.close.minute >= 59) || (x.close.hour === 0 && x.close.minute === 0))));
  if (is24) return { openNow: true, is24 };
  const n = new Date(); const W = 7 * 1440; const w = n.getDay() * 1440 + n.getHours() * 60 + n.getMinutes();
  const openNow = p.some((x) => {
    if (!x.close) return true;
    const o = x.open.day * 1440 + x.open.hour * 60 + x.open.minute; let c = x.close.day * 1440 + x.close.hour * 60 + x.close.minute;
    if (c <= o) c += W;
    return (w >= o && w < c) || (w + W >= o && w + W < c);
  });
  return { openNow, is24 };
}
function osmOpenNow(oh) {
  if (!oh) return null; if (/24\/7/.test(oh)) return true;
  const D = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']; const now = new Date(); const today = D[(now.getDay() + 6) % 7];
  const mins = now.getHours() * 60 + now.getMinutes(); let result = null;
  for (const raw of oh.split(';')) {
    const r = raw.trim(); if (!r || /^(PH|SH)/.test(r)) continue;
    const m = r.match(/^((?:Mo|Tu|We|Th|Fr|Sa|Su)(?:\s*[-,]\s*(?:Mo|Tu|We|Th|Fr|Sa|Su))*)?\s*(.*)$/); if (!m) continue;
    if (m[1]) {
      const set = new Set();
      m[1].replace(/\s/g, '').split(',').forEach((part) => { const [a, b] = part.split('-'); let i = D.indexOf(a); const j = D.indexOf(b || a); if (i < 0 || j < 0) return; for (let k = 0; k < 7; k++) { set.add(D[i]); if (i === j) break; i = (i + 1) % 7; } });
      if (!set.has(today)) continue;
    }
    if (/off|closed/i.test(m[2])) { result = false; continue; }
    const ranges = m[2].match(/\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}/g); if (!ranges) continue;
    result = ranges.some((rg) => { const [s, e] = rg.split('-').map((t) => { const [h, mm] = t.trim().split(':').map(Number); return h * 60 + mm; }); return e > s ? mins >= s && mins < e : mins >= s || mins < e; });
  }
  return result;
}
const OSM_DAY_ZH = { Mo: '週一', Tu: '週二', We: '週三', Th: '週四', Fr: '週五', Sa: '週六', Su: '週日', PH: '國定假日' };
const osmHoursZh = (s) => String(s).replace(/24\/7/g, '24 小時營業').replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (d) => OSM_DAY_ZH[d]).replace(/\b(off|closed)\b/gi, '公休').split(';').map((x) => x.trim()).filter(Boolean);

/* ---------- 共用：OSRM 路線（Google 失敗時的備援 / OSM 模式） ---------- */
async function osrmRoute(from, to, mode) {
  const server = { car: 'routed-car', foot: 'routed-foot', bike: 'routed-bike' }[mode];
  const url = `https://routing.openstreetmap.de/${server}/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson&steps=true`;
  const j = await (await fetch(url)).json();
  if (j.code !== 'Ok' || !j.routes?.length) throw new Error(j.message || '找不到可行路線');
  const r = j.routes[0];
  return { distance: r.distance, duration: r.duration, coords: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]), steps: r.legs[0].steps.map((s) => ({ text: osrmStepText(s), dist: s.distance })), provider: 'OSRM' };
}
function osrmStepText(s) {
  const m = s.maneuver || {};
  const dir = { left: '左轉', right: '右轉', 'slight left': '稍向左', 'slight right': '稍向右', 'sharp left': '向左急轉', 'sharp right': '向右急轉', straight: '直行', uturn: '迴轉' }[m.modifier] || '繼續前進';
  const road = s.name ? `，進入${s.name}` : '';
  switch (m.type) {
    case 'depart': return `出發${s.name ? '，沿' + s.name + '前進' : ''}`;
    case 'arrive': return '抵達目的地';
    case 'roundabout': case 'rotary': return `進入圓環，從第 ${m.exit || 1} 個出口離開${road}`;
    case 'merge': return `併入${s.name || '道路'}`;
    case 'on ramp': return `${dir}駛入匝道${road}`;
    case 'off ramp': return `${dir}駛出匝道${road}`;
    case 'fork': return `於岔路${dir}${road}`;
    case 'end of road': return `道路盡頭${dir}${road}`;
    case 'new name': return `繼續沿${s.name || '道路'}前進`;
    default: return `${dir}${road}`;
  }
}
const ROUTE_COLOR = { car: '#5B8FC7', foot: '#4F9C77', bike: '#C98A4B' };

/* ---------- 轉接器：Google Maps ---------- */
function loadGoogle(key) {
  return new Promise((resolve, reject) => {
    if (window.google?.maps?.importLibrary) return resolve();
    window.__gmReady = () => resolve();
    window.gm_authFailure = () => {
      gmFailed = true; toast('Google Maps 金鑰驗證失敗，已改用 OpenStreetMap');
      if (currentRoute() === 'map') { MP = null; render(); }
    };
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&language=zh-TW&region=TW&loading=async&callback=__gmReady`;
    s.async = true; s.onerror = () => reject(new Error('無法載入 Google Maps 指令碼'));
    document.head.appendChild(s);
    setTimeout(() => reject(new Error('載入逾時')), 15000);
  });
}
const G_FIELDS = ['id', 'displayName', 'formattedAddress', 'location', 'rating', 'userRatingCount', 'regularOpeningHours', 'utcOffsetMinutes', 'nationalPhoneNumber', 'websiteURI', 'googleMapsURI', 'businessStatus', 'types', 'viewport'];
function guessCatG(types = [], name = '') {
  if (types.includes('veterinary_care') || /動物醫院|獸醫|動物診所/.test(name)) return 'vet';
  if (/美容|grooming/i.test(name)) return 'grooming';
  if (/旅館|住宿|安親|寄宿/.test(name)) return 'care';
  if (types.includes('pet_store') || /寵物用品/.test(name)) return 'petshop';
  if (types.includes('dog_park') || (types.includes('park') && /寵物|狗/.test(name))) return 'park';
  if ((types.includes('restaurant') || types.includes('cafe')) && /寵物|狗|毛孩/.test(name)) return 'restaurant';
  return null;
}
function normG(pl, cat) {
  const { openNow, is24 } = gOpenInfo(pl.regularOpeningHours);
  const wd = pl.regularOpeningHours?.weekdayDescriptions || [];
  // 24H 只依 Google 營業時間判定；以「24小時」關鍵字搜到、但營業時間無法確認的醫院一律視為一般動物醫院
  const c = (cat === 'vet' || cat === 'er') ? (is24 ? 'er' : 'vet') : cat;
  return {
    id: 'g:' + pl.id, gid: pl.id, src: 'google', cat: c, name: pl.displayName || '（未命名）', lat: pl.location.lat(), lng: pl.location.lng(),
    addr: (pl.formattedAddress || '').replace(/^\d{3,6}台灣/, '').replace(/^台灣/, ''), phone: pl.nationalPhoneNumber || '',
    rating: pl.rating ?? null, ratingCount: pl.userRatingCount || 0, openNow, is24,
    today: wd[(new Date().getDay() + 6) % 7] || '', hoursText: wd.join('\n'), website: pl.websiteURI || '', gmapsUrl: pl.googleMapsURI || '',
    closedPerm: pl.businessStatus === 'CLOSED_PERMANENTLY',
  };
}
const GoogleAdapter = {
  name: 'google',
  async init(el, center, zoom) {
    await loadGoogle(getKey());
    const { Map } = await google.maps.importLibrary('maps');
    const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
    const { Place } = await google.maps.importLibrary('places');
    this.lib = { AdvancedMarkerElement, Place };
    this.map = new Map(el, { center: { lat: center[0], lng: center[1] }, zoom, mapId: 'DEMO_MAP_ID', mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false, gestureHandling: 'greedy', zoomControl: !isMobile() });
    this.markers = []; this.byId = new Map(); this.sig = '';
    this.map.addListener('idle', () => onMapMoved());
    this.map.addListener('click', () => onMapBlankClick());
    await new Promise((r) => { google.maps.event.addListenerOnce(this.map, 'idle', r); setTimeout(r, 3000); });
  },
  center() { const c = this.map.getCenter(); return [c.lat(), c.lng()]; },
  zoom() { return this.map.getZoom(); },
  bounds() { const b = this.map.getBounds(); if (!b) return null; const ne = b.getNorthEast(), sw = b.getSouthWest(); return { s: sw.lat(), w: sw.lng(), n: ne.lat(), e: ne.lng() }; },
  setView(ll, z) { suppressMoveUntil = Date.now() + 1500; this.map.setCenter({ lat: ll[0], lng: ll[1] }); if (z) this.map.setZoom(z); },
  panBy(x, y) { suppressMoveUntil = Date.now() + 1500; this.map.panBy(x, y); },
  fitBounds(b) { suppressMoveUntil = Date.now() + 1500; this.map.fitBounds({ south: b.s, west: b.w, north: b.n, east: b.e }); },
  setMarkers(places, selId, onClick) {
    const sig = places.map((p) => p.id).join('|');
    if (sig !== this.sig) {
      this.markers.forEach((m) => { m.map = null; });
      this.byId = new Map();
      this.markers = places.map((p) => {
        const d = document.createElement('div'); d.innerHTML = markerHtml(p, false);
        const m = new this.lib.AdvancedMarkerElement({ map: this.map, position: { lat: p.lat, lng: p.lng }, content: d.firstChild, title: p.name });
        m.addListener('click', () => { this.lastMarkerClick = Date.now(); onClick(p.id); });
        this.byId.set(p.id, m); return m;
      });
      this.sig = sig;
    }
    this.byId.forEach((m, id) => { const on = id === selId; m.content.classList.toggle('sel', on); m.zIndex = on ? 999 : null; });
  },
  setUser(ll) {
    if (this.userM) this.userM.map = null;
    const d = document.createElement('div'); d.className = 'user-dot';
    this.userM = new this.lib.AdvancedMarkerElement({ map: this.map, position: { lat: ll[0], lng: ll[1] }, content: d, title: '你的位置', zIndex: 1000 });
  },
  async search(cats, b) {
    const errs = []; const all = new Map();
    await Promise.all(cats.map(async (k) => {
      try {
        const { places } = await this.lib.Place.searchByText({ textQuery: CATS[k].gq, fields: G_FIELDS, locationRestriction: { north: b.n, south: b.s, east: b.e, west: b.w }, maxResultCount: 20, language: 'zh-TW', region: 'tw' });
        places.forEach((pl) => {
          const p = normG(pl, k); if (p.closedPerm) return;
          const ex = all.get(p.id);
          if (!ex || (p.cat === 'er' && ex.cat !== 'er')) all.set(p.id, p);
        });
      } catch (e) { console.warn('[Places]', k, e); errs.push(e); }
    }));
    if (errs.length === cats.length && cats.length) throw new Error('Places API 查詢失敗：' + (errs[0].message || errs[0]));
    return [...all.values()];
  },
  async textSearch(text) {
    const { places } = await this.lib.Place.searchByText({ textQuery: text, fields: G_FIELDS, locationBias: { lat: this.center()[0], lng: this.center()[1] }, maxResultCount: 20, language: 'zh-TW', region: 'tw' });
    const pets = places.map((pl) => ({ pl, cat: guessCatG(pl.types, pl.displayName) })).filter((x) => x.cat);
    if (pets.length) return { places: pets.map((x) => normG(x.pl, x.cat)) };
    if (!places.length) return null;
    const vp = places[0].viewport;
    if (vp) { const ne = vp.getNorthEast(), sw = vp.getSouthWest(); return { bounds: { s: sw.lat(), w: sw.lng(), n: ne.lat(), e: ne.lng() } }; }
    return { center: [places[0].location.lat(), places[0].location.lng()] };
  },
  // 寵物友善欄位屬於 Places 進階資料，只在使用者打開友善場所資訊卡時才查一次
  async petInfo(p) {
    if (!p.gid) return {};
    const place = new this.lib.Place({ id: p.gid });
    await place.fetchFields({ fields: ['allowsDogs', 'hasOutdoorSeating'] });
    return { enter: place.allowsDogs ?? null, outdoor: place.hasOutdoorSeating ?? null };
  },
  async route(from, to, mode) {
    this.clearRoute(); suppressMoveUntil = Date.now() + 2500;
    try {
      const { DirectionsService, DirectionsRenderer } = await google.maps.importLibrary('routes');
      const res = await new DirectionsService().route({ origin: { lat: from[0], lng: from[1] }, destination: { lat: to[0], lng: to[1] }, travelMode: { car: 'DRIVING', foot: 'WALKING', bike: 'BICYCLING' }[mode] });
      suppressMoveUntil = Date.now() + 2500;
      this.renderer = new DirectionsRenderer({ map: this.map, directions: res, suppressMarkers: true, polylineOptions: { strokeColor: ROUTE_COLOR[mode], strokeWeight: 6, strokeOpacity: 0.9 } });
      const leg = res.routes[0].legs[0];
      return { distance: leg.distance.value, duration: leg.duration.value, steps: leg.steps.map((s) => ({ text: s.instructions.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), dist: s.distance.value })), provider: 'Google Directions' };
    } catch (e) {
      console.warn('[Directions] 改用 OSRM', e);
      const r = await osrmRoute(from, to, mode);
      suppressMoveUntil = Date.now() + 2500;
      this.poly = new google.maps.Polyline({ map: this.map, path: r.coords.map(([lat, lng]) => ({ lat, lng })), strokeColor: ROUTE_COLOR[mode], strokeWeight: 6, strokeOpacity: 0.9 });
      const bb = new google.maps.LatLngBounds(); r.coords.forEach(([lat, lng]) => bb.extend({ lat, lng })); this.map.fitBounds(bb, 60);
      r.provider = 'OSRM（Google Directions 未啟用時備援）'; return r;
    }
  },
  clearRoute() { if (this.renderer) { this.renderer.setMap(null); this.renderer = null; } if (this.poly) { this.poly.setMap(null); this.poly = null; } },
  destroy() { this.markers?.forEach((m) => { m.map = null; }); this.clearRoute(); },
};

/* ---------- 轉接器：OpenStreetMap（Leaflet + Overpass + Nominatim + OSRM） ---------- */
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
function classifyOsm(t) {
  const name = t.name || '';
  // 只有 opening_hours 明確標示 24/7 才視為 24 小時動物醫院（不以店名猜測）
  if (t.amenity === 'veterinary') return /24\/7/.test(t.opening_hours || '') ? 'er' : 'vet';
  if (t.shop === 'pet_grooming' || t.amenity === 'animal_grooming') return 'grooming';
  if (t.amenity === 'animal_boarding' || t.amenity === 'animal_shelter') return 'care';
  if (t.shop === 'pet') return /美容/.test(name) ? 'grooming' : 'petshop';
  if (t.leisure === 'dog_park') return 'park';
  if (t.dog || t.pets) return ['restaurant', 'cafe', 'fast_food', 'bar', 'ice_cream'].includes(t.amenity) ? 'restaurant' : 'park';
  return null;
}
function addrOsm(t) {
  if (t['addr:full']) return t['addr:full'];
  return [t['addr:city'], t['addr:district'], t['addr:suburb'], t['addr:street'] || t['addr:place'], t['addr:housenumber'] ? t['addr:housenumber'] + '號' : ''].filter(Boolean).join('');
}
/* OSM 寵物友善標籤 → 介面欄位；沒有對應標籤的一律為 null（顯示「尚無資料」） */
function petInfoOsm(t) {
  const dog = t.dog || t.pets || '';
  const yn = (v) => (v === 'yes' ? true : v === 'no' ? false : null);
  return {
    enter: t.leisure === 'dog_park' || ['yes', 'leashed', 'designated'].includes(dog) ? true : ['no', 'outside'].includes(dog) ? false : null,
    outsideOnly: dog === 'outside',
    floor: null,
    leash: dog === 'leashed' ? true : null,
    food: null,
    outdoor: yn(t.outdoor_seating),
    water: yn(t.drinking_water),
    size: null,
  };
}
const OsmAdapter = {
  name: 'osm',
  async init(el, center, zoom) {
    this.map = L.map(el, { zoomControl: false }).setView(center, zoom);
    L.control.zoom({ position: 'bottomright' }).addTo(this.map);
    const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
    const esri = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Tiles &copy; Esri' });
    // 以 file:// 開啟時沒有 Referer，OSM 官方圖磚會拒絕，改用 Esri 街道圖
    (location.protocol === 'file:' ? esri : osm).addTo(this.map);
    L.control.layers({ 'OpenStreetMap': osm, 'Esri 街道圖': esri }, null, { position: 'bottomright' }).addTo(this.map);
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(this.map);
    this.layer = L.layerGroup().addTo(this.map);
    this.byId = new Map(); this.sig = '';
    this.map.on('moveend', () => onMapMoved());
    this.map.on('click', () => onMapBlankClick());
  },
  center() { const c = this.map.getCenter(); return [c.lat, c.lng]; },
  zoom() { return this.map.getZoom(); },
  bounds() { const b = this.map.getBounds(); return { s: b.getSouth(), w: b.getWest(), n: b.getNorth(), e: b.getEast() }; },
  setView(ll, z) { suppressMoveUntil = Date.now() + 1500; this.map.setView(ll, z || this.map.getZoom()); },
  panBy(x, y) { suppressMoveUntil = Date.now() + 1500; this.map.panBy([x, y]); },
  fitBounds(b) { suppressMoveUntil = Date.now() + 1500; this.map.fitBounds([[b.s, b.w], [b.n, b.e]], { maxZoom: 16 }); },
  setMarkers(places, selId, onClick) {
    const sig = places.map((p) => p.id).join('|');
    if (sig !== this.sig) {
      this.layer.clearLayers(); this.byId = new Map();
      places.forEach((p) => {
        const m = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: 'mk-wrap', iconSize: [34, 42], iconAnchor: [17, 42], html: markerHtml(p, false) }), title: p.name, riseOnHover: true })
          .on('click', () => { this.lastMarkerClick = Date.now(); onClick(p.id); }).addTo(this.layer);
        this.byId.set(p.id, m);
      });
      this.sig = sig;
    }
    this.byId.forEach((m, id) => { const on = id === selId; m.getElement()?.firstElementChild?.classList.toggle('sel', on); m.setZIndexOffset(on ? 1000 : 0); });
  },
  setUser(ll) {
    if (this.userM) this.userM.remove();
    this.userM = L.marker(ll, { icon: L.divIcon({ className: '', iconSize: [18, 18], iconAnchor: [9, 9], html: '<div class="user-dot"></div>' }), zIndexOffset: 2000 }).addTo(this.map).bindTooltip('你的位置');
  },
  async search(cats, b) {
    const bbox = [b.s, b.w, b.n, b.e].map((x) => x.toFixed(5)).join(',');
    const q = `[out:json][timeout:25];(
      nwr["amenity"~"^(veterinary|animal_boarding|animal_grooming)$"](${bbox});
      nwr["shop"~"^(pet|pet_grooming)$"](${bbox});
      nwr["leisure"="dog_park"](${bbox});
      nwr["dog"~"^(yes|leashed|outside|designated)$"]["name"](${bbox});
      nwr["pets"~"^(yes|leashed)$"]["name"](${bbox});
    );out center tags 600;`;
    let data = null, lastErr = null;
    for (const url of OVERPASS) {
      try {
        const res = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        data = await res.json(); break;
      } catch (err) { lastErr = err; }
    }
    if (!data) throw new Error('Overpass 查詢失敗（' + (lastErr?.message || '網路錯誤') + '）');
    const seen = new Set();
    return data.elements.map((el) => {
      const t = el.tags || {}; const cat = classifyOsm(t); if (!cat) return null;
      const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon; if (lat == null) return null;
      const name = t['name:zh'] || t.name || `${CATS[cat].label}（未命名）`;
      const key = name + lat.toFixed(4) + lng.toFixed(4); if (seen.has(key)) return null; seen.add(key);
      return { id: `osm:${el.type}/${el.id}`, src: 'osm', cat, name, lat, lng, addr: addrOsm(t), phone: t.phone || t['contact:phone'] || '', rating: null, ratingCount: 0,
        openNow: osmOpenNow(t.opening_hours), is24: /24\/7/.test(t.opening_hours || ''), today: '', hoursText: t.opening_hours || '', website: t.website || t['contact:website'] || '', gmapsUrl: '',
        pf: ['restaurant', 'park'].includes(cat) ? petInfoOsm(t) : null };
    }).filter(Boolean);
  },
  async textSearch(text) {
    const arr = await (await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=tw&accept-language=zh-TW&q=${encodeURIComponent(text)}`)).json();
    if (!arr.length) return null;
    const r = arr[0];
    if (r.boundingbox) { const [s, n, w, e] = r.boundingbox.map(Number); return { bounds: { s, w, n, e } }; }
    return { center: [+r.lat, +r.lon] };
  },
  async route(from, to, mode) {
    this.clearRoute();
    const r = await osrmRoute(from, to, mode);
    this.routeLayer = L.layerGroup([
      L.polyline(r.coords, { color: '#fff', weight: 10, opacity: 0.9 }),
      L.polyline(r.coords, { color: ROUTE_COLOR[mode], weight: 6, opacity: 0.95, dashArray: mode === 'foot' ? '2 9' : null }),
      L.circleMarker(from, { radius: 6, color: '#fff', weight: 2, fillColor: '#33413a', fillOpacity: 1 }).bindTooltip('起點'),
    ]).addTo(this.map);
    suppressMoveUntil = Date.now() + 1500;
    this.map.fitBounds(L.latLngBounds(r.coords), { padding: [60, 60] });
    return r;
  },
  async reverse(p) {
    const r = await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=zh-TW&lat=${p.lat}&lon=${p.lng}`)).json();
    const a = r.address || {};
    return [a.city || a.county, a.suburb || a.town || a.city_district, a.road, a.house_number ? a.house_number + '號' : ''].filter(Boolean).join('') || r.display_name || '';
  },
  clearRoute() { if (this.routeLayer) { this.routeLayer.remove(); this.routeLayer = null; } },
  destroy() { this.map.remove(); },
};

/* ---------- 地圖頁面 ---------- */
VIEWS.map = () => `<div class="map-layout">
  <div class="map-panel">
    <div class="sec">
      <div class="row" style="gap:6px"><b>搜尋結果</b><span class="provider" id="map-provider"></span><span class="spacer"></span>
        <label class="sort-sel">${ic('sort', 15)}<select class="select" id="map-sort" aria-label="排序"><option value="dist">依距離</option><option value="rating">依評價</option><option value="name">依名稱</option></select></label></div>
      <div class="filters">
        <select class="select" id="map-radius" aria-label="距離"><option value="all">距離不限</option><option value="1">1 km 內</option><option value="3">3 km 內</option><option value="5">5 km 內</option><option value="10">10 km 內</option></select>
        <select class="select" id="map-rating" aria-label="評價"><option value="0">評價不限</option><option value="3.5">3.5 星以上</option><option value="4">4.0 星以上</option><option value="4.5">4.5 星以上</option></select>
        <label class="select check"><input type="checkbox" id="map-open"> 營業中</label>
      </div>
      <div class="map-count" id="map-count"></div>
    </div>
    <div class="place-list" id="map-list"></div>
  </div>
  <div class="map-wrap">
    <div id="map"></div>
    <div class="map-top">
      <div class="map-search">${ic('search', 18)}<input id="map-q" placeholder="搜尋店名或地區，例如：林口區" value="${esc(mapState.q)}" enterkeyhint="search" aria-label="搜尋地點">
        <button class="icon-btn q-clear" id="map-q-clear" data-act="map-clear-q" title="清除搜尋" aria-label="清除搜尋" ${mapState.q ? '' : 'hidden'}>${ic('x', 16)}</button>
        <button class="btn primary sm" data-act="map-go">搜尋</button></div>
      <div class="chips" id="map-chips"></div>
    </div>
    <button class="btn sm map-area-btn" id="map-area-btn" data-act="map-search-area" hidden>${ic('refresh', 15)} 搜尋此區域</button>
    <div class="map-status" id="map-status" hidden></div>
    <button class="map-fab map-loc-btn" data-act="map-locate" title="定位到目前位置" aria-label="定位到目前位置">${ic('locate', 21)}</button>
    <button class="map-fab map-legend-btn" data-act="map-legend" title="圖例" aria-label="圖例">${ic('layers', 19)}<span>圖例</span></button>
    <div class="map-legend" id="map-legend" hidden></div>
    <div class="map-seg" id="map-seg"></div>
    <div id="place-card"></div>
  </div>
</div>`;
actions['map-go'] = () => { const v = $('#map-q').value.trim(); if (v) textSearch(v); };

let mapMounting = false;
async function mountMap() {
  const el = $('#map'); const center = mapState.center || mapState.userLoc || DEFAULT_CENTER;
  const useG = !!getKey() && !gmFailed;
  let adapter = Object.create(useG ? GoogleAdapter : OsmAdapter);
  setStatus(useG ? '載入 Google Maps…' : '', true);
  mapMounting = true;
  try { await adapter.init(el, center, mapState.zoom); }
  catch (e) {
    if (!useG) { mapMounting = false; setStatus('地圖載入失敗：' + e.message); return; }
    gmFailed = true; toast('Google Maps 載入失敗，改用 OpenStreetMap：' + e.message);
    el.innerHTML = ''; adapter = Object.create(OsmAdapter); await adapter.init(el, center, mapState.zoom);
  }
  mapMounting = false;
  if (currentRoute() !== 'map' || !document.body.contains(el)) { try { adapter.destroy(); } catch (e) { /* ignore */ } return; }
  MP = adapter; setStatus('');
  bindMapInputs();
  if (mapState.userLoc) MP.setUser(mapState.userLoc);
  // 換了地圖供應商時，清掉另一來源的結果
  if (mapState.places.length && mapState.places[0].src !== MP.name) { mapState.places = []; mapState.selected = null; mapState.searched = false; mapState.loaded = new Set(); mapState.em = null; }
  mapState.route = null; mapState.moved = false;
  renderMapAll();
  // 展示 / 截圖用網址參數（?demo=route / ?demo=book）：自動查詢動物醫院
  if (/demo=(route|book)/.test(location.search) && !mapState.searched) { mapState.cats.add('vet'); mapState.cats.add('er'); searchArea(); }
}
function bindMapInputs() {
  const q = $('#map-q');
  q.addEventListener('input', () => { mapState.q = q.value; $('#map-q-clear').hidden = !q.value; renderMapList(); });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); actions['map-go'](); } });
  const bind = (id, k, fn) => { const el = $(id); el.value = String(mapState[k]); el.addEventListener('change', () => { mapState[k] = fn(el); renderMapList(); }); };
  bind('#map-sort', 'sort', (el) => el.value);
  bind('#map-radius', 'radius', (el) => el.value);
  bind('#map-rating', 'minRating', (el) => Number(el.value));
  const o = $('#map-open'); o.checked = mapState.openNow; o.addEventListener('change', () => { mapState.openNow = o.checked; renderMapList(); });
}
function setStatus(msg, spin = false) { const s = $('#map-status'); if (!s) return; s.hidden = !msg; s.innerHTML = msg ? `${spin ? ic('loader', 15, 'spin') : ''}<span>${esc(msg)}</span>` : ''; renderAreaBtn(); }
function onMapMoved() {
  if (!MP) return;
  mapState.center = MP.center(); mapState.zoom = MP.zoom();
  if (Date.now() < suppressMoveUntil || !mapState.lastCenter || mapState.em) return;
  const b = MP.bounds(); if (!b) return;
  const span = haversine([b.s, b.w], [b.n, b.e]);
  const show = haversine(mapState.lastCenter, mapState.center) > span * 0.18 || Math.abs(mapState.zoom - mapState.lastZoom) >= 2;
  if (show !== mapState.moved) { mapState.moved = show; renderAreaBtn(); }
}
function onMapBlankClick() {
  if (Date.now() - (MP?.lastMarkerClick || 0) < 400) return;
  let changed = false;
  if (mapState.legend) { mapState.legend = false; changed = true; }
  if (mapState.selected) { mapState.selected = null; clearRoute(); changed = true; }
  if (changed) { renderPlaceCard(); renderMapList(); renderMapChrome(); }
}
function renderAreaBtn() {
  const btn = $('#map-area-btn'); if (!btn) return;
  const statusOn = !$('#map-status')?.hidden;
  btn.hidden = !(mapState.moved && !mapState.loading && !statusOn && mapState.cats.size && !mapState.showFav && !mapState.em);
}
function toggleCat(k) {
  mapState.em = null;
  if (k === 'fav') { mapState.showFav = !mapState.showFav; renderMapAll(); return; }
  mapState.showFav = false;
  const had = mapState.cats.has(k); had ? mapState.cats.delete(k) : mapState.cats.add(k);
  if (!had) {
    // 第一次選分類才開始查詢；Google 模式每個分類需另外查詢 Places，只補查新開啟的分類
    if (!mapState.searched) { searchArea(); return; }
    if (MP?.name === 'google' && !mapState.loaded.has(k) && mapState.lastBounds) { runSearch(mapState.lastBounds, [k], false); return; }
  }
  renderMapAll();
}
function locateUser(fly) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) { if (fly) toast('此瀏覽器不支援定位'); return resolve(false); }
    setStatus('取得目前位置中…', true);
    navigator.geolocation.getCurrentPosition((pos) => {
      mapState.userLoc = [pos.coords.latitude, pos.coords.longitude]; setStatus('');
      if (MP) { MP.setUser(mapState.userLoc); MP.setView(mapState.userLoc, 15); if (fly && mapState.cats.size && !mapState.em) searchArea(); else renderMapList(); }
      resolve(true);
    }, (err) => {
      setStatus('');
      if (fly) toast('無法取得定位：' + (err.code === 1 ? '定位權限被拒絕，請在瀏覽器設定中允許' : err.message));
      resolve(false);
    }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
  });
}
async function searchArea() {
  if (!MP) return;
  if (!mapState.cats.size) { toast('請先選擇要查詢的服務分類'); return; }
  let b = MP.bounds(); if (!b) return;
  if (b.n - b.s > 0.12 || b.e - b.w > 0.12) { const [lat, lng] = MP.center(); b = { s: lat - 0.05, n: lat + 0.05, w: lng - 0.06, e: lng + 0.06 }; toast('範圍較大，僅查詢地圖中心附近約 5 公里'); }
  await runSearch(b, MP.name === 'google' ? [...mapState.cats] : null, true);
}
/* replace=true：查詢新區域（取代結果）；false：同一區域補查分類（合併結果） */
async function runSearch(b, cats, replace) {
  const which = MP.name;
  if (replace) { mapState.areaId++; mapState.lastBounds = b; mapState.lastCenter = MP.center(); mapState.lastZoom = MP.zoom(); mapState.moved = false; }
  const area = mapState.areaId;
  mapState.loading++; mapState.error = ''; mapState.searched = true;
  setStatus(which === 'google' ? '透過 Google Places 查詢中…' : '查詢 OpenStreetMap 地點中…', true); renderMapList();
  try {
    const res = await MP.search(cats, b);
    if (!MP || MP.name !== which || area !== mapState.areaId) return;
    if (replace) { mapState.places = res; mapState.loaded = new Set(cats || Object.keys(CATS)); }
    else {
      res.forEach((p) => { const i = mapState.places.findIndex((x) => x.id === p.id); if (i < 0) mapState.places.push(p); else if (p.cat === 'er') mapState.places[i] = p; });
      cats.forEach((k) => mapState.loaded.add(k));
    }
  } catch (e) { if (area === mapState.areaId) mapState.error = e.message; }
  finally { mapState.loading = Math.max(0, mapState.loading - 1); }
  if (area !== mapState.areaId) return;
  setStatus('');
  renderMapAll();
  if (/demo=route/.test(location.search) && !mapState._demoDone) { // 展示 / 截圖用：自動選取最近的動物醫院並規劃路線
    mapState._demoDone = true;
    const first = filteredPlaces().find((p) => ['vet', 'er'].includes(p.cat));
    if (first) { selectPlace(first.id, false); routeTo('car'); }
  }
  if (/demo=book/.test(location.search) && !mapState._demoBook) {
    mapState._demoBook = true;
    const first = filteredPlaces().find((p) => ['vet', 'er'].includes(p.cat));
    if (first) {
      selectPlace(first.id, false); openBooking(first);
      book.date = localDate(new Date(Date.now() + 864e5)); book.service = '疫苗施打';
      book.slot = slotsFor(first.id, book.date).slots.find((s) => s.avail)?.dt || null; renderBooking();
    }
  }
}
async function textSearch(text) {
  if (!MP) return;
  const local = mapState.places.filter((p) => p.name.includes(text) && mapState.cats.has(p.cat));
  if (local.length) { selectPlace(local[0].id, true); return; }
  setStatus('搜尋中…', true);
  try {
    const r = await MP.textSearch(text);
    setStatus('');
    if (!r) { toast('找不到這個地點，請換個關鍵字試試'); return; }
    if (r.places) {
      r.places.forEach((p) => { if (!mapState.places.some((x) => x.id === p.id)) mapState.places.push(p); mapState.cats.add(p.cat); });
      mapState.searched = true; mapState.q = ''; $('#map-q').value = ''; $('#map-q-clear').hidden = true; mapState.showFav = false; mapState.em = null;
      renderMapChips(); selectPlace(r.places[0].id, true); return;
    }
    if (r.bounds) MP.fitBounds(r.bounds); else MP.setView(r.center, 15);
    mapState.q = ''; $('#map-q').value = ''; $('#map-q-clear').hidden = true;
    if (mapState.cats.size) setTimeout(searchArea, 400);
    else { renderMapList(); toast(`已移動到「${text}」，請選擇要查詢的服務分類`); }
  } catch (e) { setStatus(''); toast('搜尋失敗：' + e.message); }
}
const filtersActive = () => !!(mapState.q || mapState.radius !== 'all' || mapState.minRating || mapState.openNow);
function filteredPlaces() {
  const ref = refPoint();
  let arr = mapState.showFav ? db.favorites.map((f) => ({ ...f })) : mapState.places.filter((p) => mapState.cats.has(p.cat));
  if (mapState.q) arr = arr.filter((p) => (p.name + (p.addr || '')).toLowerCase().includes(mapState.q.toLowerCase()));
  arr.forEach((p) => { p.dist = haversine(ref, [p.lat, p.lng]); });
  if (mapState.radius !== 'all') arr = arr.filter((p) => p.dist <= Number(mapState.radius));
  if (mapState.minRating) arr = arr.filter((p) => p.rating != null && p.rating >= mapState.minRating);
  if (mapState.openNow) arr = arr.filter((p) => p.openNow === true);
  const by = { dist: (a, b) => a.dist - b.dist, rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || a.dist - b.dist, name: (a, b) => a.name.localeCompare(b.name, 'zh-Hant') }[mapState.sort];
  return arr.sort(by);
}
const findPlace = (id) => mapState.places.find((x) => x.id === id) || mapState.em?.all?.find((x) => x.id === id) || db.favorites.find((x) => x.id === id);

function renderMapAll() { renderMapChips(); renderMapList(); renderPlaceCard(); renderMapChrome(); }
function renderMapChips() {
  const el = $('#map-chips'); if (!el) return;
  const counts = {}; mapState.places.forEach((p) => { counts[p.cat] = (counts[p.cat] || 0) + 1; });
  el.innerHTML = `<button class="chip em-chip ${mapState.em ? 'on' : ''}" data-act="map-em">${ic('heartPulse', 16)}緊急醫療</button>` +
    Object.entries(CATS).map(([k, c]) => `<button class="chip ${!mapState.showFav && !mapState.em && mapState.cats.has(k) ? 'on' : ''}" style="${catVars(c)}" data-act="map-cat" data-id="${k}" aria-pressed="${mapState.cats.has(k)}"><span class="chip-i">${ic(c.icon, 13)}</span>${c.label}${counts[k] && mapState.cats.has(k) ? `<span class="cnt">${counts[k]}</span>` : ''}</button>`).join('') +
    `<button class="chip fav-chip ${mapState.showFav ? 'on' : ''}" data-act="map-cat" data-id="fav"><span class="chip-i">${ic('heart', 13, 'fill')}</span>家庭收藏<span class="cnt">${db.favorites.length}</span></button>`;
  const pv = $('#map-provider');
  if (pv && MP) { pv.className = 'provider ' + (MP.name === 'google' ? 'g' : 'o'); pv.textContent = MP.name === 'google' ? 'Google Maps' : 'OpenStreetMap'; }
}
function renderMapChrome() {
  const lay = $('.map-layout'); if (!lay) return;
  lay.classList.toggle('view-list', mapState.view === 'list');
  lay.classList.toggle('em-mode', !!mapState.em);
  $('.map-wrap').classList.toggle('has-card', !!mapState.selected);
  const n = mapState.em ? (mapState.em.all?.length || 0) : (mapState.cats.size || mapState.showFav ? filteredPlaces().length : 0);
  $('#map-seg').innerHTML = `<button class="${mapState.view === 'map' ? 'on' : ''}" data-act="map-view" data-id="map">${ic('map', 16)}地圖</button><button class="${mapState.view === 'list' ? 'on' : ''}" data-act="map-view" data-id="list">${ic('list', 16)}清單${n ? `<span class="cnt">${n}</span>` : ''}</button>`;
  const lg = $('#map-legend'); lg.hidden = !mapState.legend;
  if (mapState.legend) {
    const groups = Object.entries(CAT_GROUPS).filter(([g]) => g !== 'other' || mapState.places.some((p) => !CATS[p.cat]));
    lg.innerHTML = `<div class="lg-h">服務分類圖例<button class="icon-btn" data-act="map-legend" aria-label="關閉圖例">${ic('x', 16)}</button></div>` + groups.map(([g, G]) => {
      const subs = Object.values(CATS).filter((c) => c.group === g);
      return `<div class="lg-row" style="${catVars(G)}"><span class="lg-dot">${ic(subs[0]?.icon || 'pin', 13)}</span><div><b>${G.label}</b>${subs.length > 1 || (subs[0] && subs[0].label !== G.label) ? `<div class="small muted">${subs.map((c) => c.label).join('、')}</div>` : ''}</div></div>`;
    }).join('') + `<div class="lg-row"><span class="lg-dot mk-24-demo">24H</span><div class="small muted">營業時間確認為 24 小時</div></div>`;
  }
  renderAreaBtn();
}
const skeleton = () => Array.from({ length: 4 }, () => '<div class="place skel"><div class="pi"></div><div style="flex:1"><i></i><i style="width:60%"></i></div></div>').join('');
function placeRow(p) {
  const c = catOf(p.cat);
  const status = p.is24 ? '<span class="st open">24 小時營業</span>' : p.openNow === true ? '<span class="st open">營業中</span>' : p.openNow === false ? '<span class="st closed">休息中</span>' : '';
  return `<div class="place ${mapState.selected?.id === p.id ? 'sel' : ''}" style="${catVars(c)}" data-act="map-select" data-id="${esc(p.id)}">
    <div class="pi">${ic(c.icon, 18)}</div>
    <div class="pb"><div class="pn">${esc(p.name)}</div>
      <div class="pm"><span class="pc-cat">${c.label}</span>${p.rating != null ? `<span class="stars">${ic('star', 13, 'fill')}${p.rating.toFixed(1)}</span><span class="muted">(${p.ratingCount})</span>` : ''}${status}</div>
      ${p.addr ? `<div class="pa">${esc(p.addr)}</div>` : ''}</div>
    <div class="pr"><span class="pd">${fmtKm(p.dist)}</span>${p.phone ? `<a class="call-mini" href="${telHref(p.phone)}" data-act="map-call" title="撥打 ${esc(p.phone)}" aria-label="撥打電話">${ic('phone', 15)}</a>` : ''}</div></div>`;
}
function renderMapList() {
  const list = $('#map-list'); if (!list) return;
  const cnt = $('#map-count');
  if (mapState.em) {
    cnt.innerHTML = '';
    list.innerHTML = emergencyHtml();
    const em = mapState.em;
    const marks = em.all ? (em.list24.length ? [...em.list24, ...em.others.slice(0, 10)] : em.others.slice(0, 15)) : [];
    if (MP) MP.setMarkers(marks, mapState.selected?.id, (id) => selectPlace(id, false));
    renderMapChrome(); return;
  }
  const idle = !mapState.cats.size && !mapState.showFav;
  const arr = idle ? [] : filteredPlaces();
  const noRatingHint = mapState.minRating && MP?.name === 'osm' ? `<div class="hint-warn">${ic('info', 14)}OpenStreetMap 沒有評價資料，評價篩選需設定 Google Maps API 金鑰。</div>` : '';
  const reset = filtersActive() ? `<button class="btn sm ghost" data-act="map-reset">${ic('rotate', 14)}重設篩選</button>` : '';
  cnt.innerHTML = idle ? '<span class="muted">尚未選擇服務分類</span>'
    : mapState.loading && !mapState.places.length ? `<span class="muted">${ic('loader', 14, 'spin')} 查詢中…</span>`
    : mapState.error ? `<span class="err">${ic('alert', 14)}${esc(mapState.error)}</span><button class="btn sm" data-act="map-search-area">${ic('refresh', 14)}重試</button>`
    : `<span>符合條件 <b class="n">${arr.length}</b> 個地點<span class="muted small">・距離以${mapState.userLoc ? '你的位置' : '搜尋區域中心'}計算</span></span>${reset}${noRatingHint}`;
  let html;
  if (idle) {
    html = `<div class="empty-state">${ic('map', 34)}<b>選擇想找的服務</b><p>點選分類後，會搜尋目前地圖範圍內的地點。也可以先移動地圖或按定位，再選擇分類。</p>
      <div class="cat-grid">${Object.entries(CATS).map(([k, c]) => `<button style="${catVars(c)}" data-act="map-cat" data-id="${k}"><span class="chip-i">${ic(c.icon, 15)}</span>${c.label}</button>`).join('')}</div>
      <button class="btn em-btn" data-act="map-em">${ic('heartPulse', 17)}寵物不舒服？使用緊急醫療</button></div>`;
  } else if (mapState.loading && !arr.length) html = skeleton();
  else if (arr.length) html = arr.map(placeRow).join('');
  else if (mapState.showFav) html = `<div class="empty-state">${ic('heart', 34)}<b>還沒有收藏的地點</b><p>在地點資訊卡按「收藏」，常去的醫院和美容店就會出現在這裡，全家人都看得到。</p></div>`;
  else if (mapState.error) html = '';
  else html = `<div class="empty-state">${ic('searchX', 34)}<b>沒有符合條件的地點</b><p>可以放寬篩選條件、移動地圖到其他區域，或選擇其他分類。</p>
    <div class="row" style="justify-content:center">${filtersActive() ? `<button class="btn sm" data-act="map-reset">${ic('rotate', 14)}重設篩選</button>` : ''}<button class="btn sm" data-act="map-search-area">${ic('refresh', 14)}搜尋此區域</button></div></div>`;
  list.innerHTML = html;
  if (MP) MP.setMarkers(arr, mapState.selected?.id, (id) => selectPlace(id, false));
  renderMapChrome();
}
function selectPlace(id, fly) {
  const p = findPlace(id);
  if (!p) return;
  if (mapState.selected?.id !== p.id) clearRoute();
  mapState.selected = p; mapState.legend = false;
  if (isMobile() && fly) mapState.view = 'map';
  if (fly && MP) {
    MP.setView([p.lat, p.lng], Math.max(MP.zoom(), 16));
    if (isMobile()) MP.panBy(0, Math.round(($('#map')?.clientHeight || 600) * 0.22)); // 手機版資訊卡在下方，讓標記顯示在上半部
  }
  renderPlaceCard(); renderMapList();
  document.querySelector('.place.sel, .em-item.sel')?.scrollIntoView({ block: 'nearest' });
  if (!p.addr && !p._rev && MP?.reverse) { p._rev = true; MP.reverse(p).then((a) => { p.addr = a; p.addrApprox = true; if (mapState.selected?.id === p.id) renderPlaceCard(); }).catch(() => {}); }
  if (['restaurant', 'park'].includes(p.cat) && !p.pf && !p._pfLoading && p.src === 'google' && MP?.petInfo) {
    p._pfLoading = true;
    MP.petInfo(p).then((pf) => { p.pf = pf; }).catch(() => { p.pf = {}; }).finally(() => { p._pfLoading = false; if (mapState.selected?.id === p.id) renderPlaceCard(); });
  }
}
const PF_ROWS = [
  ['enter', '允許寵物入內', 'door', ['是', '否']],
  ['floor', '允許寵物落地', 'paw', ['是', '否']],
  ['leash', '需要牽繩', 'link', ['需要', '不需要']],
  ['food', '提供寵物餐點', 'bone', ['有', '無']],
  ['outdoor', '戶外座位', 'sun', ['有', '無']],
  ['water', '飲水設施', 'droplet', ['有', '無']],
  ['size', '寵物體型限制', 'ruler', ['有限制', '無限制']],
];
function petFriendlyHtml(p) {
  const pf = p.pf || {};
  return `<div class="pf">
    <div class="pf-h">${ic('paw', 16)}寵物友善資訊</div>
    ${p._pfLoading ? `<div class="small muted">${ic('loader', 14, 'spin')} 讀取中…</div>` : `<div class="pf-grid">${PF_ROWS.map(([k, label, icon, [yes, no]]) => {
      const v = pf[k]; const txt = v === true ? yes : v === false ? (k === 'enter' && pf.outsideOnly ? '僅限戶外區' : no) : '尚無資料';
      return `<div class="pf-item ${v === true ? 'yes' : v === false ? 'no' : 'na'}">${ic(icon, 15)}<span>${label}</span><b>${txt}</b></div>`;
    }).join('')}</div>`}
    <div class="pf-note">「尚無資料」表示目前資料來源未提供此資訊，建議出發前先向店家確認。</div>
  </div>`;
}
function hoursHtml(p) {
  if (p.src === 'google' && p.hoursText) {
    const lines = p.hoursText.split('\n');
    return `<details class="hours"><summary>${esc(p.today || lines[0])}</summary>${lines.map((l) => `<div>${esc(l)}</div>`).join('')}</details>`;
  }
  if (p.hoursText) return osmHoursZh(p.hoursText).map((l) => `<div>${esc(l)}</div>`).join('');
  return '';
}
function renderPlaceCard() {
  const el = $('#place-card'); if (!el) return;
  const p = mapState.selected; if (!p) { el.innerHTML = ''; return; }
  const c = catOf(p.cat);
  const fav = db.favorites.some((f) => f.id === p.id);
  const r = mapState.route?.to === p.id ? mapState.route : null;
  const dist = haversine(refPoint(), [p.lat, p.lng]);
  const status = p.is24 ? '<span class="st open">24 小時營業</span>' : p.openNow === true ? '<span class="st open">營業中</span>' : p.openNow === false ? '<span class="st closed">休息中</span>' : '';
  const hours = hoursHtml(p);
  const bookable = BOOKABLE.includes(p.cat);
  const src = p.src === 'google' ? 'Google Maps' : p.src === 'osm' ? 'OpenStreetMap 貢獻者' : '家庭收藏';
  el.innerHTML = `<div class="place-card" style="${catVars(c)}" role="dialog" aria-label="${esc(p.name)}">
    <div class="pc-grab" aria-hidden="true"></div>
    <div class="pc-head">
      <div class="pc-ico">${ic(c.icon, 22)}</div>
      <div class="pc-title"><h3>${esc(p.name)}</h3>
        <div class="pc-sub"><span class="pc-cat">${c.label}</span>${status}<span class="muted">${fmtKm(dist)}</span></div>
        ${p.rating != null ? `<div class="pc-rating"><span class="stars">${ic('star', 14, 'fill')}${p.rating.toFixed(1)}</span><span class="muted">${p.ratingCount} 則 Google 評論</span></div>` : ''}
      </div>
      <button class="icon-btn" data-act="map-close" title="關閉" aria-label="關閉">${ic('x', 20)}</button>
    </div>
    <div class="pc-actions">
      <button class="pc-act primary" data-act="map-route" data-mode="car">${ic('navigation', 19)}<span>路線</span></button>
      ${p.phone ? `<a class="pc-act" href="${telHref(p.phone)}" data-act="map-call">${ic('phone', 19)}<span>撥打</span></a>` : ''}
      <button class="pc-act ${fav ? 'on' : ''}" data-act="map-fav">${ic('heart', 19, fav ? 'fill' : '')}<span>${fav ? '已收藏' : '收藏'}</span></button>
      ${bookable ? `<button class="pc-act" data-act="map-book">${ic('calendarCheck', 19)}<span>預約</span></button>` : ''}
      <a class="pc-act" target="_blank" rel="noopener" href="${esc(gPlaceUrl(p))}" data-act="map-call">${ic('external', 19)}<span>Google</span></a>
    </div>
    <div class="pc-info">
      <div class="pc-row">${ic('pin', 17)}<div>${p.addr ? esc(p.addr) + (p.addrApprox ? '<span class="muted small">（約略位置）</span>' : '') : '<span class="muted">查詢地址中…</span>'}</div></div>
      ${hours ? `<div class="pc-row">${ic('clock', 17)}<div>${hours}</div></div>` : ''}
      ${p.phone ? `<div class="pc-row">${ic('phone', 17)}<div><a href="${telHref(p.phone)}" data-act="map-call">${esc(p.phone)}</a></div></div>` : ''}
      ${p.website ? `<div class="pc-row">${ic('globe', 17)}<div><a href="${esc(p.website)}" target="_blank" rel="noopener" data-act="map-call">${esc(p.website.replace(/^https?:\/\//, '').slice(0, 40))}</a></div></div>` : ''}
    </div>
    ${['restaurant', 'park'].includes(p.cat) ? petFriendlyHtml(p) : ''}
    ${bookable ? `<button class="pc-link" data-act="map-record">${ic('note', 15)}到店後建立照護紀錄</button>` : ''}
    ${r ? `<div class="route-box">
      <div class="row" style="gap:6px"><b class="small">路線規劃</b><span class="spacer"></span>
        ${[['car', 'car', '開車'], ['foot', 'walk', '步行'], ['bike', 'bike', '單車']].map(([m, i, l]) => `<button class="btn sm ${r.mode === m ? 'primary' : ''}" data-act="map-route" data-mode="${m}" title="${l}" aria-label="${l}">${ic(i, 16)}</button>`).join('')}</div>
      ${r.loading ? `<div class="small muted" style="margin-top:6px">${ic('loader', 14, 'spin')} 規劃路線中…</div>` : ''}
      ${r.error ? `<div class="small err" style="margin-top:6px">${esc(r.error)}</div>` : ''}
      ${r.data ? `<div style="margin-top:6px"><b style="font-size:20px">${fmtMin(r.data.duration)}</b> <span class="muted">・${fmtKm(r.data.distance / 1000)}</span>
        <div class="small muted">${!mapState.userLoc ? '尚未定位，起點為搜尋區域中心（可按定位按鈕）・' : ''}路線資料：${esc(r.data.provider)}</div>
        <a class="btn sm primary" style="margin-top:6px" target="_blank" rel="noopener" data-act="map-call" href="${gmapsDir(p.lat, p.lng, { car: 'driving', foot: 'walking', bike: 'bicycling' }[r.mode])}">${ic('navigation', 15)}在 Google Maps 開始導航</a></div>
        <ol class="route-steps">${r.data.steps.map((s) => `<li>${esc(s.text)}${s.dist > 0 ? ` <span class="muted">${fmtKm(s.dist / 1000)}</span>` : ''}</li>`).join('')}</ol>` : ''}
    </div>` : ''}
    <div class="pc-src">${ic('info', 13)}資料來源：${src}${p.rating == null && p.src === 'osm' ? '・OpenStreetMap 不提供評價資料' : ''}</div>
  </div>`;
}
async function routeTo(mode) {
  const p = mapState.selected; if (!p || !MP) return;
  const from = refPoint();
  mapState.route = { mode, loading: true, to: p.id }; renderPlaceCard();
  try {
    const data = await MP.route(from, [p.lat, p.lng], mode);
    if (mapState.selected?.id !== p.id) return;
    mapState.route = { mode, data, to: p.id };
  } catch (err) { mapState.route = { mode, to: p.id, error: '路線規劃失敗：' + err.message }; }
  renderPlaceCard();
}
function clearRoute() { MP?.clearRoute(); mapState.route = null; }

/* ---------- 緊急醫療模式 ---------- */
async function startEmergency() {
  if (!MP) return;
  mapState.showFav = false; mapState.selected = null; clearRoute(); mapState.legend = false;
  mapState.em = { loading: true, step: '取得你的目前位置…' };
  if (isMobile()) mapState.view = 'list';
  renderMapAll();
  const located = await locateUser(false);
  if (!mapState.em) return;
  const ref = mapState.userLoc && located ? mapState.userLoc : MP.center();
  mapState.em.step = '搜尋附近的動物醫院…'; renderMapList();
  const b = { s: ref[0] - 0.06, n: ref[0] + 0.06, w: ref[1] - 0.07, e: ref[1] + 0.07 }; // 約 6～7 公里
  MP.setView(ref, 13);
  const which = MP.name;
  try {
    const res = await MP.search(which === 'google' ? ['er', 'vet'] : null, b);
    if (!mapState.em || !MP || MP.name !== which) return;
    const vets = res.filter((p) => p.cat === 'vet' || p.cat === 'er').map((p) => ({ ...p, dist: haversine(ref, [p.lat, p.lng]) })).sort((a, c) => a.dist - c.dist);
    const list24 = vets.filter((p) => p.is24);
    mapState.em = { located, ref, src: which, list24, others: vets.filter((p) => !p.is24), all: vets };
  } catch (e) {
    if (!mapState.em) return;
    mapState.em = { located, ref, error: e.message };
  }
  renderMapAll();
}
function emStatus(p, src) {
  const s = src === 'google' ? 'Google' : 'OpenStreetMap';
  if (p.is24) return `<span class="st open">24 小時營業</span><span class="muted small">依 ${s} 營業時間資料</span>`;
  if (p.openNow === true) return '<span class="st open">目前營業中</span><span class="muted small">是否可看急診請先致電</span>';
  if (p.openNow === false) return '<span class="st closed">目前非營業時間</span>';
  return '<span class="st na">營業狀態未知</span><span class="muted small">請先致電確認</span>';
}
function emItem(p, src) {
  return `<div class="em-item ${mapState.selected?.id === p.id ? 'sel' : ''}" data-act="map-select" data-id="${esc(p.id)}">
    <div class="em-top"><b>${esc(p.name)}</b><span class="pd">${fmtKm(p.dist)}</span></div>
    ${p.addr ? `<div class="small muted">${esc(p.addr)}</div>` : ''}
    <div class="em-st">${emStatus(p, src)}</div>
    <div class="em-btns">
      ${p.phone ? `<a class="btn sm call" href="${telHref(p.phone)}" data-act="map-call">${ic('phone', 15)}撥打 ${esc(p.phone)}</a>` : `<a class="btn sm" target="_blank" rel="noopener" href="${esc(gPlaceUrl(p))}" data-act="map-call">${ic('search', 15)}查詢電話</a>`}
      <a class="btn sm" target="_blank" rel="noopener" href="${gmapsDir(p.lat, p.lng, 'driving')}" data-act="map-call">${ic('navigation', 15)}導航</a>
    </div></div>`;
}
function emergencyHtml() {
  const em = mapState.em;
  const head = `<div class="em-head">${ic('heartPulse', 22)}<div style="flex:1"><b>緊急醫療模式</b><div class="small">優先列出附近營業時間確認為 24 小時的動物醫院</div></div><button class="btn sm" data-act="map-em-exit">結束</button></div>`;
  const notice = '<div class="em-notice">24 小時標示依地圖資料的營業時間判斷，不代表醫院目前有值班獸醫或急診床位。出發前請務必先致電確認，並記下寵物的症狀與發生時間。</div>';
  if (em.loading) return head + `<div class="em-loading">${ic('loader', 20, 'spin')}<span>${esc(em.step)}</span></div>` + emMedicalHtml();
  if (em.error) return head + `<div class="empty-state">${ic('alert', 30)}<b>查詢失敗</b><p>${esc(em.error)}</p><button class="btn sm" data-act="map-em">${ic('refresh', 14)}重試</button></div>` + emMedicalHtml();
  let body = em.located ? '' : `<div class="hint-warn">${ic('info', 14)}無法取得定位，距離以地圖中心位置計算。請允許瀏覽器定位以取得較準確的結果。</div>`;
  if (em.list24.length) {
    body += `<div class="em-sec">24 小時動物醫院（${em.list24.length}）</div>${em.list24.map((p) => emItem(p, em.src)).join('')}`;
    if (em.others.length) body += `<div class="em-sec">其他動物醫院<span class="muted small">・非 24 小時，請先致電</span></div>${em.others.slice(0, 10).map((p) => emItem(p, em.src)).join('')}`;
  } else if (em.others.length) {
    body += `<div class="em-warn">${ic('alert', 16)}<div>附近約 6 公里內找不到營業時間確認為 24 小時的動物醫院。以下為一般動物醫院（依距離排序），<b>請先致電確認是否能看急診</b>。</div></div>${em.others.slice(0, 15).map((p) => emItem(p, em.src)).join('')}`;
  } else {
    body += `<div class="empty-state">${ic('searchX', 30)}<b>附近找不到動物醫院資料</b><p>請移動地圖到其他區域後重試，或直接使用 Google 地圖搜尋。</p>
      <div class="row" style="justify-content:center"><button class="btn sm" data-act="map-em">${ic('refresh', 14)}重新搜尋</button><a class="btn sm" target="_blank" rel="noopener" href="https://www.google.com/maps/search/24%E5%B0%8F%E6%99%82+%E5%8B%95%E7%89%A9%E9%86%AB%E9%99%A2">${ic('external', 14)}Google 地圖搜尋</a></div></div>`;
  }
  return head + notice + body + emMedicalHtml();
}
function emMedicalHtml() {
  if (!db.pets.length) return '';
  const pid = db.pets.some((p) => p.id === mapState.emPet) ? mapState.emPet : db.pets[0].id;
  const p = pet(pid);
  const meds = db.medical.filter((r) => r.petId === pid).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  return `<div class="em-med">
    <div class="em-med-h">${ic('clipboard', 17)}<b>毛孩醫療摘要</b><span class="small muted">就醫時可提供給醫師參考</span></div>
    ${db.pets.length > 1 ? `<div class="tabs" style="margin:8px 0">${db.pets.map((x) => `<button class="${x.id === pid ? 'on' : ''}" data-act="map-em-pet" data-id="${x.id}">${esc(x.name)}</button>`).join('')}</div>` : ''}
    <div class="em-pet">${avatarHtml(p, 'md')}<div><b>${esc(p.name)}</b><div class="small muted">${esc(p.species)}${p.breed ? '・' + esc(p.breed) : ''}・${age(p.birthday) || '年齡未填'}・${p.weight || '—'} kg${p.neutered === '是' ? '・已結紮' : ''}</div></div></div>
    ${p.notes ? `<div class="em-note">${ic('alert', 15)}<span>${esc(p.notes)}</span></div>` : ''}
    <div class="small muted" style="margin-top:8px">最近醫療紀錄</div>
    ${meds.map((r) => `<div class="em-rec"><span class="muted">${fmtDate(r.date)}</span><b>${esc(r.type)}・${esc(r.title)}</b>${r.clinic ? `<span class="muted">${esc(r.clinic)}</span>` : ''}${r.medication ? `<span>用藥：${esc(r.medication)}</span>` : ''}</div>`).join('') || '<div class="small muted">尚無醫療紀錄</div>'}
    <div class="row" style="margin-top:8px"><button class="btn sm" data-act="print-pet" data-id="${p.id}">${ic('printer', 15)}列印病史摘要</button><a class="btn sm ghost" href="#/pet/${p.id}">完整寵物檔案</a></div>
  </div>`;
}

/* ---------- 地圖操作 ---------- */
Object.assign(actions, {
  'map-cat': (el) => toggleCat(el.dataset.id),
  'map-locate': () => locateUser(true),
  'map-search-area': () => searchArea(),
  'map-select': (el) => selectPlace(el.dataset.id, true),
  'map-close': () => { mapState.selected = null; clearRoute(); renderMapAll(); },
  'map-route': (el) => routeTo(el.dataset.mode),
  'map-call': () => { /* 讓 tel: / 外部連結照常開啟，且不觸發外層的選取 */ },
  'map-fav': () => {
    const p = mapState.selected; const i = db.favorites.findIndex((f) => f.id === p.id);
    const { dist, _rev, _pfLoading, ...clean } = p;
    if (i >= 0) { db.favorites.splice(i, 1); save(`取消收藏「${p.name}」`, false).then((ok) => ok && toast(`已取消收藏「${p.name}」`)); }
    else { db.favorites.push(clean); save(`收藏了地點「${p.name}」`, false).then((ok) => ok && toast(`已加入家庭收藏「${p.name}」`)); }
    renderChrome(); renderMapAll();
  },
  'map-book': () => openBooking(mapState.selected),
  'map-record': () => { const p = mapState.selected; ['grooming', 'care'].includes(p.cat) ? groomForm(null, { shop: p.name }) : medForm(null, { clinic: p.name }); },
  'map-clear-q': () => { mapState.q = ''; const q = $('#map-q'); if (q) { q.value = ''; q.focus(); } $('#map-q-clear').hidden = true; renderMapList(); },
  'map-reset': () => {
    Object.assign(mapState, { q: '', radius: 'all', minRating: 0, openNow: false, sort: 'dist' });
    if ($('#map-q')) { $('#map-q').value = ''; $('#map-q-clear').hidden = true; $('#map-radius').value = 'all'; $('#map-rating').value = '0'; $('#map-sort').value = 'dist'; $('#map-open').checked = false; }
    renderMapAll();
  },
  'map-view': (el) => { mapState.view = el.dataset.id; renderMapChrome(); },
  'map-legend': () => { mapState.legend = !mapState.legend; renderMapChrome(); },
  'map-em': () => startEmergency(),
  'map-em-exit': () => { mapState.em = null; mapState.selected = null; clearRoute(); renderMapAll(); },
  'map-em-pet': (el) => { mapState.emPet = el.dataset.id; renderMapList(); },
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && currentRoute() === 'map' && mapState.selected && !$('#dlg').open) { mapState.selected = null; clearRoute(); renderMapAll(); }
});

/* =====================================================================
 * 啟動
 * ===================================================================== */
if (!isCloud()) { // 本機示範用：網址加上 ?as=m1 可直接以該成員登入（方便展示 / 截圖）
  const as = new URLSearchParams(location.search).get('as');
  if (as && db.family.members.some((m) => m.id === as)) setSession(as);
}
{ // 邀請連結 #/join/CODE：先記下代碼，登入或註冊後在「建立／加入家庭」畫面自動帶入
  const m = location.hash.match(/^#\/join\/([A-Za-z0-9]+)/);
  if (m) store.set('petlife.joinCode', m[1].toUpperCase(), sessionStorage);
}
/* 雲端模式：載入 cloud.js（Firebase SDK 由 gstatic CDN 以 ES Module 載入，不需建置工具） */
async function bootCloud() {
  // 直接點兩下開啟 index.html（file://）時，瀏覽器會封鎖 JavaScript 模組，Firebase 登入也無法運作
  if (location.protocol === 'file:') { cloudBootError = 'FILE'; render(); return; }
  try {
    const mod = await import('./cloud.js');
    Cloud = mod.createCloud(FB_CFG, {
      getDb: () => db,
      toast,
      render: () => { if (meId() && currentRoute() === 'map' && MP) { renderChrome(); renderMapAll(); } else render(); },
      onRemoteActivity: (a) => toast(`${member(a.userId).name}${a.text}`, 'sync'),
      onReady: () => {
        db.notifications = loadLocalNotifs();
        if (location.hash.startsWith('#/join/')) render();
        checkReminders();
      },
    });
  } catch (e) {
    console.error('Firebase 初始化失敗', e);
    cloudBootError = `Firebase 初始化失敗：${e?.message || e}。請確認網路連線，或檢查 firebase-config.js 設定。`;
  }
  render();
}
if (isCloud()) bootCloud();
render();
checkReminders();
setInterval(checkReminders, 20000);
setInterval(() => { if (meId() && currentRoute() !== 'map') renderChrome(); }, 60000);
