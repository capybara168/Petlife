# Firebase Console 設定步驟（PetLife+）

專案：**B02Petlife**（Project ID：`b02petlife`），Spark 免費方案。
以下全部在 [Firebase Console](https://console.firebase.google.com/) 操作，不需要安裝任何工具。

---

## 1. 填入 Web App 設定（必要）

1. Console →「專案設定」（左上齒輪）→「一般」→ 下方「你的應用程式」→ 選擇已註冊的 Web App。
2. 「SDK 設定和配置」選 **設定 (Config)**，會看到：
   ```js
   const firebaseConfig = {
     apiKey: "AIza....",
     authDomain: "b02petlife.firebaseapp.com",
     projectId: "b02petlife",
     storageBucket: "b02petlife.firebasestorage.app",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abcdef..."
   };
   ```
3. 把這些值貼到 repo 根目錄的 **`firebase-config.js`** 對應欄位。
4. `apiKey` 與 `appId` 都填好後，網站會自動切換為「雲端模式」；留空則維持「本機示範模式」。

> **這些值可以公開。** Web App 的 apiKey 是「專案識別碼」，不是密碼，Firebase 官方設計就是放在前端。資料安全由 Security Rules 與 Authentication 保護。
> **絕對不要上傳**：Service Account 私密金鑰（含 `"private_key"` 的 JSON 檔）、Admin SDK 憑證。本專案不需要這些檔案。

## 2. 確認 Authentication 設定

1. Console →「Authentication」→「Sign-in method」：確認 **電子郵件／密碼** 為「已啟用」（不需要開「電子郵件連結（無密碼登入）」）。
2. 「Authentication」→「設定」→「授權網域」：確認清單包含
   - `localhost`（預設已有）
   - `capybara168.github.io`（**請手動新增**）
3. （建議）「設定」→「使用者動作」→ 開啟「電子郵件列舉防護」（Email enumeration protection），避免他人探測哪些信箱已註冊。

## 3. 部署 Firestore Security Rules（必要）

正式模式（production mode）預設拒絕所有讀寫，**沒部署規則前網站會顯示「權限不足」**。

1. Console →「Firestore Database」→ 上方「規則」分頁。
2. 把編輯器內容**全部刪除**，貼上 repo 中 **`firestore.rules`** 的完整內容。
3. 按「發布」。若有語法錯誤，編輯器會標紅並無法發布（請把錯誤訊息截圖回報）。
4. 發布後約 1 分鐘內生效。

### 用「規則測試區（Rules Playground）」快速驗證

規則頁右側有「規則測試區」，可模擬請求（不會真的寫入資料）。建議至少試以下幾項：

| 模擬類型 | 路徑 | 驗證 | 預期 |
|---|---|---|---|
| get | `families/任意ID` | 未驗證 | **拒絕** |
| get | `users/abc` | 已驗證，UID = `xyz` | **拒絕**（不能讀別人的個人資料） |
| get | `users/xyz` | 已驗證，UID = `xyz` | 允許（文件不存在也算允許） |
| list | `invites` | 已驗證 | **拒絕**（邀請碼不能列舉） |
| create | `families/F1/members/xyz`，內容 `{"uid":"xyz","role":"admin",...}` | 已驗證，UID = `xyz` | **拒絕**（家庭已存在時不能自己升為管理員） |

完整的雙帳號測試請見 [TESTING.md](TESTING.md)。

## 4. 索引

目前所有查詢都只用單一欄位排序（`activity` 依 `ts` 排序），Firestore 會自動建立，**不需要手動建立索引**。

## 5. （建議）限制 API 金鑰

Google Cloud Console →「API 和服務」→「憑證」→ 找到 Firebase 自動建立的「Browser key」：
- 「應用程式限制」→「網站」→ 加入 `https://capybara168.github.io/*` 與 `http://localhost:*/*`。

這不是必要的（安全靠 Rules），但能避免金鑰被拿去別的網站消耗你的免費額度。

## 6. Spark 免費方案額度（參考）

Cloud Firestore 每日：讀取 50,000 次、寫入 20,000 次、刪除 20,000 次；儲存 1 GiB。
畢業專題展示量遠低於此。每次打開網站會讀取該家庭的所有文件一次（之後只讀取變更），寵物與紀錄數量在數百筆內都沒有問題。

## 7. 本專案沒有使用的服務

- **Cloud Functions**：Spark 方案無法部署，因此邀請碼、權限、防重複全部以 Security Rules + Transaction 實作。
- **Firebase Cloud Messaging（推播）**：尚未串接，目前提醒仍為瀏覽器 Notification API。
- **Firebase Hosting**：網站仍部署在 GitHub Pages。
