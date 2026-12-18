# 登月小艇・月面降落模擬

車城國小南十字天文台的登月教具。控制推進器，把登月艙放上著陸區；右側是仿阿波羅登月艙的儀表板（FDAI、雷達高度、X-Pointer、DSKY），「儀表介紹」會逐一說明。

- 網址：https://cces026.github.io/lunar-lander/
- 三種難度：訓練、標準、阿波羅（姿態有慣性）
- 學生用 Google 登入，取一個「太空人代號」上排行榜（排行榜只顯示代號，不顯示姓名或 Email）

## 檔案

| 檔案 | 內容 |
|---|---|
| `index.html` | 遊戲本體（單一檔案，沒有 Firebase 也能玩） |
| `leaderboard.js` | Google 登入、取代號、上傳成績、排行榜 |
| `firebase-config.js` | Firebase 網頁設定（專案 `checheng-lander`） |
| `firestore.rules` | Firestore 安全規則（已貼到 Firebase 主控台） |

## 資料結構（Firestore，asia-east1）

- `users/{uid}`：`{ nick }`，只有本人讀寫
- `boards/{easy|std|apollo}/scores/{uid}`：每人每個難度一筆，存最佳分數、飛行次數、成功次數；所有人可讀，只有本人可寫

## 共用平板注意

- 登入只記在這個分頁，關掉瀏覽器就會登出；每次登入都會讓學生選帳號。
- 換人玩之前請按「登出」。

## 改規則時

改完 `firestore.rules` 要貼到 Firebase 主控台 → Firestore → 規則 → 發布。
