# PetLife+ 智慧寵物生活管理系統

資訊管理學系專題 第 B02 組

以「智慧地圖整合服務」為核心，整合寵物醫療紀錄、用藥管理、美容照護、線上預約、通知提醒與家庭共同管理。

- 線上展示：https://capybara168.github.io/Petlife/
- 前端：HTML + CSS + JavaScript（GitHub Pages）
- 後端：Firebase Authentication + Cloud Firestore（Security Rules 權限控管、即時同步）

## 兩種執行模式

| 模式 | 條件 | 資料存放 |
|---|---|---|
| **雲端模式** | `firebase-config.js` 已填入 apiKey 與 appId | Firebase Authentication 帳號；資料存於 Cloud Firestore，家人跨裝置即時同步 |
| **本機示範模式** | 未設定 Firebase，或在登入頁選擇「本機示範模式」 | 瀏覽器 localStorage；示範帳號 `mom@petlife.demo`／`1234` |

## 功能
- 寵物健康與美容照護管理：醫療紀錄、美容照護紀錄、線上預約（空班時段）、通知提醒
- **用藥管理**：用藥計畫（藥品、原因、劑量、頻率、時間、起訖日期）與實際用藥歷史紀錄（執行者、時間、劑量、狀態）；同一時段防止重複完成
- 智慧地圖整合服務：動物醫院／24 小時動物醫院／美容／住宿／寵物用品／友善場所查詢、距離・評價・營業時間篩選與排序、導航與路線規劃、一鍵撥打電話、家庭收藏
  - 緊急醫療模式：定位後優先列出營業時間確認為 24 小時的動物醫院，並可快速查看毛孩醫療摘要
  - 寵物友善資訊：允許入內、牽繩、戶外座位等標籤（資料來源未提供時顯示「尚無資料」）
  - 統一 Pastel 分類配色與線條圖示、地圖圖例、手機版地圖／清單切換與底部資訊卡
- 家庭共同管理：8 碼邀請碼（7 天有效、管理員可停用）、管理員／成員權限、共同管理動態、跨帳號即時同步

## 檔案

| 檔案 | 說明 |
|---|---|
| `index.html`、`styles.css`、`app.js` | 前端介面與功能 |
| `cloud.js` | Firebase 雲端資料層（Auth、Firestore 即時監聽、寫入、Transaction） |
| `firebase-config.js` | Firebase Web App 設定（公開識別碼） |
| `firestore.rules` | Firestore Security Rules（請貼到 Firebase Console 發布） |
| `config.js` | Google Maps API 金鑰設定 |
| `start-local.ps1` | 本機測試用網頁伺服器（Windows，不需安裝任何軟體） |
| `docs/FIREBASE_SETUP.md` | Firebase Console 設定步驟 |
| `docs/ARCHITECTURE.md` | 系統架構、資料庫結構、資料流程、完成度、評審 Q&A |
| `docs/TESTING.md` | 測試紀錄與手動測試流程 |

## 在本機測試
請勿直接點兩下開啟 `index.html`（`file://` 會被瀏覽器封鎖 JavaScript 模組，Firebase 無法登入）。
在 `start-local.ps1` 按右鍵 →「用 PowerShell 執行」，會自動開啟 `http://localhost:8080`；關閉視窗即停止。

## Firebase 設定
請依照 [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md)：填入 `firebase-config.js`、發布 `firestore.rules`、在 Authentication 授權網域加入 `capybara168.github.io`。

> ⚠️ 請勿把 Service Account 私密金鑰或 Admin SDK 憑證放進此 Repository。`firebase-config.js` 中的 Web 設定為公開識別碼，可以公開。

## Google Maps API
在 `config.js` 填入 `GOOGLE_MAPS_API_KEY`，或於網站「設定」頁貼上金鑰（只存在自己的瀏覽器）。
未設定時自動使用 OpenStreetMap / Overpass / OSRM。

> ⚠️ 若把金鑰寫進 `config.js` 並推上公開 repo，請在 Google Cloud 將金鑰限制為 HTTP 參照網址 `https://capybara168.github.io/*`。
