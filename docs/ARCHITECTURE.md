# PetLife+ 系統架構與 Firebase 整合說明

> 本文件供畢業專題發表使用。內容依實際程式碼撰寫；「完成度」一節清楚標示哪些已測試、哪些尚未完成。

## 1. 系統架構圖

```mermaid
flowchart LR
  subgraph Browser["使用者瀏覽器（手機／電腦）"]
    UI["前端介面<br/>index.html・styles.css<br/>app.js（畫面、表單、地圖）"]
    DL["雲端資料層 cloud.js<br/>差異比對寫入・即時監聽<br/>Transaction・錯誤處理"]
    LS[("localStorage<br/>本機示範模式／通知紀錄")]
    UI --> DL
    UI -. 未設定 Firebase .-> LS
  end
  GH["GitHub Pages<br/>靜態網站託管"] -- 下載網頁 --> UI
  CDN["gstatic CDN<br/>Firebase JS SDK 12（ES Module）"] -- 載入 SDK --> DL
  subgraph Firebase["Firebase（Spark 免費方案）"]
    AUTH["Authentication<br/>電子郵件／密碼"]
    RULES{{"Security Rules<br/>依家庭成員身分驗證"}}
    FS[("Cloud Firestore")]
    RULES --> FS
  end
  DL -- "登入／註冊（ID Token）" --> AUTH
  DL -- "讀寫請求 + ID Token" --> RULES
  FS -- "onSnapshot 即時推送變更" --> DL
  UI -- "地圖查詢" --> MAP["Google Maps API／OpenStreetMap"]
```

**文字說明**
- **前端**：原生 HTML / CSS / JavaScript，不需建置工具，部署在 GitHub Pages。
- **身分驗證**：Firebase Authentication（電子郵件／密碼）。密碼只交給 Firebase，本系統不儲存任何密碼。
- **資料庫**：Cloud Firestore。所有寵物資料放在「家庭」底下，家庭就是資料隔離的邊界。
- **權限**：Firestore Security Rules 在伺服器端檢查「這個 UID 是不是這個家庭的成員、是不是管理員」，前端無法偽造。
- **即時同步**：每個家庭成員的瀏覽器用 `onSnapshot` 監聽家庭資料，任何人修改後其他人的畫面立即更新。
- **雙模式**：`firebase-config.js` 未設定時自動使用原本的 localStorage「本機示範模式」，確保網站一定能展示。

## 2. Firestore 資料庫結構

```
users/{uid}                        個人資料（只有本人可讀寫）
invites/{code}                     家庭邀請碼（只能用代碼讀取，不能列舉）
families/{familyId}                家庭群組
  ├─ members/{uid}                 家庭成員與角色
  ├─ pets/{petId}                  寵物基本資料
  ├─ healthRecords/{id}            醫療／健康紀錄（看診、疫苗、驅蟲、健檢…）
  ├─ careRecords/{id}              美容及照護紀錄
  ├─ appointments/{id}             預約紀錄
  ├─ reminders/{id}                提醒事項
  ├─ medications/{planId}          用藥計畫
  ├─ medicationLogs/{logId}        實際用藥紀錄（只能新增）
  ├─ favorites/{placeId}           家庭收藏地點
  ├─ activity/{id}                 共同管理動態（只能新增）
  └─ imports/{key}                 本機資料匯入紀錄（防重複匯入）
```

**為什麼紀錄放在家庭底下、而不是寵物底下？**
Security Rules 以「家庭」判斷權限，放在同一層只要檢查一次成員身分；首頁要列出所有寵物的提醒與預約，平行的子集合各用一個監聽器即可。每筆紀錄都有 `petId` 欄位，且規則會檢查該寵物確實存在於同一個家庭。

### 主要欄位

**共同欄位（由程式自動加入，規則強制驗證）**

| 欄位 | 說明 |
|---|---|
| `createdBy` / `updatedBy` | 建立者／最後修改者 UID，必須等於登入者本人 |
| `createdAt` / `updatedAt` | 伺服器時間戳記（`serverTimestamp()`），無法用用戶端時間偽造 |
| 文件 ID | Firestore 自動產生的亂數 ID，或密碼學亂數 ID |

| 集合 | 欄位 |
|---|---|
| `users` | displayName, email, familyId, createdAt, updatedAt |
| `invites` | familyId, familyName, createdBy, createdAt, expiresAt（7 天） |
| `families` | name, ownerId, inviteCode, createdAt, updatedAt, updatedBy |
| `members` | uid, name, email, role（`admin`／`member`）, color, phone, joinedAt, inviteCode（以邀請碼加入者） |
| `pets` | name, species, breed, gender, birthday, weight, chip, neutered, color, notes |
| `healthRecords` | petId, date, type, title, clinic, detail, medication, cost, weight, nextDate, by |
| `careRecords` | petId, date, type, shop, detail, cost, nextDate, by |
| `appointments` | petId, datetime, service, status, place, addr, phone, lat, lng, placeKey, placeType, online, notes, by |
| `reminders` | petId, title, kind, due, repeat, done, notified, note |
| `medications`（用藥計畫） | petId, name（藥品）, reason（原因）, dose（劑量）, frequency（頻率）, times（時間）, startDate, endDate, notes, by |
| `medicationLogs`（用藥紀錄） | petId, planId, medName, slotKey, scheduledAt（預定時段）, givenAt（實際用藥時間）, dose（實際劑量）, status（`done`／`skipped`）, byUid（執行者 UID）, byName（執行者名稱）, note, createdAt |
| `activity` | userId, text, ts |

## 3. 前端與 Firebase 的資料傳輸流程

### 3.1 登入流程
```mermaid
sequenceDiagram
  participant U as 使用者
  participant A as 前端 app.js / cloud.js
  participant Auth as Firebase Auth
  participant FS as Firestore + Rules
  U->>A: 輸入 email / 密碼
  A->>Auth: signInWithEmailAndPassword
  Auth-->>A: 使用者 UID + ID Token（SDK 自動保存、自動續期）
  A->>FS: 監聽 users/{uid}
  FS-->>A: familyId
  A->>FS: 監聽 families/{familyId}/members/{uid}
  Note over FS: Rules：只有成員才讀得到
  FS-->>A: 成員身分與角色
  A->>FS: 監聽家庭底下所有子集合（onSnapshot）
  FS-->>A: 寵物、紀錄、動態… → 顯示首頁
```

### 3.2 新增／修改資料（例如新增醫療紀錄）
1. 使用者送出表單 → `app.js` 修改記憶體中的資料，呼叫 `save()`。
2. `cloud.js` 的 `sync()` 把目前資料與「上次伺服器資料」比對，找出新增／修改的欄位／刪除的文件。
3. 以 **batch（批次寫入）** 一次送出，自動加上 `createdBy/updatedBy` 與伺服器時間，並同批寫入一筆家庭動態。
4. **Security Rules** 檢查：是否為該家庭成員、欄位格式、建立者是否為本人、寵物是否存在。
5. 成功 → 所有家人的 `onSnapshot` 收到變更，畫面即時更新並跳出通知。
   失敗 → 回復成伺服器資料，顯示「雲端儲存失敗：原因」，**不會顯示儲存成功**。
   離線 → 畫面先顯示，狀態列標示「離線：變更等待上傳」，連線後自動上傳。

### 3.3 完成餵藥（防止重複）
1. 每個預定時段有固定的紀錄 ID：`{計畫ID}_{日期-時間}`，例如 `abc123_20261205-0800`。
2. 按下「完成餵藥」→ 前端先擋連點 → `runTransaction` 讀取該 ID：
   - 已存在 → 顯示「這個時段已由 ○○ 於 08:05 完成」，不寫入。
   - 不存在 → 建立紀錄（執行者 UID、名稱、實際時間、劑量、狀態）。
3. 兩人同時按下時，Transaction 會讓後到者重試並讀到前者的紀錄；即使繞過前端，Rules 也禁止覆寫已存在的用藥紀錄（`allow update: if false`）。
4. 每次餵藥都是**獨立的歷史紀錄**，不會覆蓋用藥計畫。

### 3.4 家庭邀請
1. 管理員按「產生邀請碼」→ 同一批次寫入 `invites/{8碼亂數}`（含 7 天期限）並把 `families.inviteCode` 指向它。
2. 家人輸入邀請碼 → 讀取 `invites/{code}` → 批次建立 `members/{自己UID}`（角色固定為一般成員）並更新 `users.familyId`。
3. Rules 驗證：邀請碼存在、屬於該家庭、未過期、且是家庭**目前**的邀請碼；新成員角色只能是 `member`。
4. 管理員重新產生或停用後，舊代碼立即失效。

## 4. 安全設計重點

| 威脅 | 防護 |
|---|---|
| 未登入讀取資料 | 所有規則都要求 `request.auth != null`，沒有任何 `if true` |
| 讀取別人家庭資料 | 每次讀寫都檢查 `families/{fid}/members/{auth.uid}` 是否存在 |
| 竄改 familyId 加入別人家 | `users.familyId` 只能指向自己**已是成員**的家庭；成為成員只能靠建立家庭或有效邀請碼 |
| 自己升級為管理員 | 以邀請碼加入只能是 `member`；角色只能由**其他**管理員修改；成員只能改自己的稱呼／電話 |
| 偽造建立者或時間 | `createdBy/updatedBy` 必須等於本人 UID；時間必須等於 `request.time` |
| 猜測邀請碼 | 8 碼、32 種字元 ≈ 1.1 兆種組合；7 天過期；邀請碼集合禁止列舉 |
| 竄改歷史紀錄 | 用藥紀錄與家庭動態禁止修改；用藥紀錄只有管理員或本人能撤銷 |
| 管理員全部消失 | 管理員不能移除自己、不能降級自己 |
| 不合法資料 | 各集合限制欄位白名單、型別、字串長度、列舉值 |
| 密碼外洩 | 密碼只由 Firebase Authentication 處理；Firestore 與 localStorage 都不存密碼 |
| 金鑰外洩 | repo 只有公開的 Web 設定；沒有 Service Account 或 Admin 金鑰 |

## 5. 本次修改的檔案清單

| 檔案 | 狀態 | 說明 |
|---|---|---|
| `firebase-config.js` | 新增 | Firebase Web App 設定（需填入 apiKey、appId 等） |
| `cloud.js` | 新增 | 雲端資料層：Auth、即時監聽、差異寫入、Transaction、邀請碼、資料移轉、錯誤訊息 |
| `firestore.rules` | 新增 | Firestore 安全規則（貼到 Console 部署） |
| `app.js` | 修改 | 雙模式切換、雲端登入／註冊／建立加入家庭畫面、用藥管理頁、家庭頁邀請碼與權限、設定頁（儲存位置、資料移轉）、同步狀態、成功訊息改為寫入確認後才顯示、刪除寵物限管理員並連帶刪除用藥資料、本機模式不再儲存使用者輸入的密碼 |
| `index.html` | 修改 | 載入 `firebase-config.js`、新增同步狀態標籤 |
| `styles.css` | 修改 | 新增模式提示、同步狀態、用藥時段樣式（沿用原配色） |
| `docs/*.md` | 新增 | 架構、設定步驟、測試文件 |
| `README.md` | 修改 | 更新功能與 Firebase 說明 |

智慧地圖、Google Maps 設定（`config.js`）未修改。

## 6. 功能完成度

狀態定義：**已完成**＝已實作且通過自動化測試；**待驗證**＝已實作，但需要真實 Firebase 專案才能測（規則、跨帳號）；**未完成**＝尚未實作。

| 功能 | 狀態 | 備註 |
|---|---|---|
| Firebase 初始化、SDK 載入失敗處理 | 已完成 | 需填入 `firebase-config.js` |
| 電子郵件註冊／登入／登出／登入狀態維持 | 已完成（模擬）／待驗證（真實） | |
| 忘記密碼寄信 | 待驗證 | |
| UID 識別、資料依家庭隔離 | 待驗證 | 依賴 Security Rules |
| Security Rules | **待驗證** | 已撰寫，**尚未在 Console 發布與測試**；開發環境無法執行 Emulator |
| 寵物 CRUD（含連帶刪除） | 已完成（模擬）／待驗證（真實） | |
| 醫療、美容、預約、提醒、收藏 雲端化 | 已完成（模擬）／待驗證（真實） | 沿用原表單，自動同步 |
| 用藥計畫 CRUD | 已完成 | 本機與雲端皆可 |
| 用藥紀錄（獨立歷史、執行者、Transaction 防重複） | 已完成（模擬）／待驗證（真實） | |
| 建立家庭、邀請碼（7 天、可停用）、加入家庭 | 已完成（模擬）／待驗證（真實） | |
| 成員清單、角色調整、移除成員、離開家庭 | 已完成（模擬）／待驗證（真實） | |
| 新增者／修改者／時間紀錄、家庭動態 | 已完成（模擬）／待驗證（真實） | |
| 即時同步與遠端變更通知 | 已完成（模擬）／待驗證（真實） | |
| 本機資料移轉到雲端（防重複、不清除本機） | 已完成（模擬）／待驗證（真實） | 上限 400 筆、15 隻寵物（單一批次以確保不重複） |
| 同步狀態顯示、離線提示、寫入失敗復原 | 已完成（模擬） | 真實離線行為待驗證 |
| 首頁儀表板顯示今日待完成用藥 | 已完成 | |
| 推播通知（FCM） | 未完成 | 仍為瀏覽器通知；站內通知紀錄只存本機 |
| 多家庭切換選單 | 未完成 | 加入新家庭會切換過去，原家庭身分保留但介面不提供切回 |
| 刪除整個家庭、刪除帳號 | 未完成 | 規則目前禁止 |
| 離線時重新整理仍保留未上傳的變更 | 未完成 | 使用記憶體快取（共用電腦較安全），離線時請勿關閉分頁 |

## 7. Firebase Console 需要手動設定的項目
詳見 [FIREBASE_SETUP.md](FIREBASE_SETUP.md)：
1. 把 Web App 設定貼到 `firebase-config.js`
2. 確認「電子郵件／密碼」登入已啟用
3. 授權網域加入 `capybara168.github.io`
4. 發布 `firestore.rules`
5. （建議）限制 API 金鑰的 HTTP 參照網址、開啟電子郵件列舉防護

## 8. 簡報用技術架構說明（約 2 分鐘的講稿）

1. **架構（20 秒）**：前端是原生 HTML/CSS/JS，放在 GitHub Pages；後端使用 Firebase 的 Authentication 做登入、Cloud Firestore 當雲端資料庫。不需要自己架伺服器，資料存取的權限由 Firestore Security Rules 在伺服器端把關。
2. **身分驗證（20 秒）**：使用者用電子郵件註冊，密碼只交給 Firebase，系統拿到的是使用者 UID 與 Token。之後每一次讀寫，Firestore 都知道「是誰」在存取。
3. **資料庫結構（30 秒）**：以「家庭」為單位，寵物、醫療、用藥等資料都放在家庭底下。規則檢查這個 UID 是不是家庭成員，所以不同家庭的資料天生隔離；管理員與一般成員的權限也在規則中區分。
4. **資料流程（20 秒）**：新增資料時，前端只把變更的欄位用批次寫入送出，並由伺服器押上建立者與時間；家人的畫面透過即時監聽自動更新。
5. **用藥歷史（20 秒）**：每次餵藥都是一筆獨立紀錄。同一個時段的紀錄 ID 是固定的，用 Transaction 檢查，兩位家人同時按下也只會留下一筆，避免重複餵藥。
6. **展示（建議）**：左右兩個瀏覽器、兩個帳號同一家庭，一邊完成餵藥，另一邊即時出現；再展示另一個家庭的帳號讀不到資料。

## 9. 評審可能的提問與回答

**Q1：apiKey 放在公開的 GitHub，不會被盜用嗎？**
A：Firebase Web 的 apiKey 只是專案識別碼，不是存取權限；任何拿到它的人仍須通過 Authentication 與 Security Rules。我們沒有放任何 Service Account 私鑰。另外可在 Google Cloud 限制金鑰只能從我們的網域使用。

**Q2：前端程式可以被修改，怎麼確保使用者不能讀別人家的資料？**
A：權限不是在前端判斷，而是 Firestore Security Rules 在伺服器端判斷。每個請求都會檢查 `families/{家庭}/members/{你的UID}` 這份文件是否存在；我們不相信前端傳來的 familyId 或角色欄位。

**Q3：邀請碼會不會被猜到？**
A：邀請碼是 8 碼、32 種字元的密碼學亂數，約 1.1 兆種組合，7 天後失效，而且規則禁止列出所有邀請碼，只能用完整代碼查詢。加入時規則還會檢查它必須是該家庭「目前」的邀請碼，管理員停用後立即失效。用邀請碼加入只能成為一般成員。

**Q4：兩個家人同時按「完成餵藥」會怎樣？**
A：同一時段的紀錄 ID 固定，前端用 Firestore Transaction 先讀再寫，後到的人會讀到已存在的紀錄而被拒絕，並看到是誰在幾點完成。就算有人繞過前端，規則也禁止覆寫已存在的用藥紀錄。

**Q5：為什麼不用 Cloud Functions？**
A：Spark 免費方案不能部署 Cloud Functions。我們把需要伺服器信任的邏輯（成員資格、邀請碼驗證、建立者、時間戳記、防覆寫）都寫進 Security Rules，用 batch 與 Transaction 保證一致性。

**Q6：離線時會怎樣？**
A：Firestore SDK 會把寫入暫存在記憶體，畫面先更新，但狀態列會顯示「離線：變更等待上傳」，不會顯示儲存成功；恢復連線後自動上傳。用藥紀錄需要確認其他家人是否已完成，所以離線時不允許記錄。限制是：離線時若關閉分頁，未上傳的變更會遺失（我們選擇記憶體快取，避免在共用電腦留下資料）。

**Q7：時間戳記可以被竄改嗎？**
A：不行。`createdAt`、`updatedAt` 使用 `serverTimestamp()`，規則要求它必須等於伺服器的 `request.time`。

**Q8：為什麼選 Firestore 而不是 Realtime Database 或 MySQL？**
A：Firestore 有文件／子集合結構，適合「家庭 → 寵物 → 紀錄」；規則能讀取其他文件做權限判斷；支援即時監聽、Transaction 與離線暫存；而且不需要自己維護伺服器。原規格中的 MySQL 需要後端主機，不符合 GitHub Pages 純前端部署。

**Q9：資料量變大會不會有問題？**
A：目前打開網站會讀取家庭的全部紀錄一次，之後只讀變更。Spark 方案每天 5 萬次讀取，以展示規模綽綽有餘；正式上線可再加上分頁與依日期查詢（例如用藥紀錄只載入最近 90 天）。

**Q10：原本 localStorage 的資料怎麼辦？**
A：沒有刪除。雲端模式不會讀寫原本的資料；管理員可在「設定」把本機資料移轉到雲端，同一份資料只能匯入同一家庭一次（由規則保證），匯入後本機資料仍保留。

**Q11：刪除寵物時相關紀錄怎麼處理？**
A：只有管理員能刪除寵物，刪除時以同一批次刪除該寵物的醫療、美容、預約、提醒、用藥計畫與用藥紀錄。刪除單一用藥計畫則保留歷史紀錄。

**Q12：怎麼證明有測試？**
A：開發時用無頭瀏覽器跑了 100 項以上的自動化測試（本機模式、雲端冒煙、以模擬 SDK 跑真實程式的整合測試、舊資料相容、斷線）。真實專案的跨帳號與規則測試依照 `docs/TESTING.md` 手動執行並記錄。
