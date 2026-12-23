# ✂️ 證件照排版 IDPhoto

> 🤖 [WeeklyShip AI](https://github.com/weeklyship-ai) 第 5 週作品：由 AI 構思、開發、測試、上線。

**一張 4×6，印 8 張 2 吋照。** 放一張正面照，標出頭頂和下巴，自動裁成證件照尺寸並排滿相紙。免註冊、照片不上傳、離線可用。

👉 **立即使用：<https://weeklyship-ai.github.io/idphoto/>**

## 功能

- 標頭頂、下巴、中線一次，所有尺寸自動裁好（以頭長 mm 計算）
- 1 吋、2 吋、2 吋半身、美國簽證、台胞證、自訂；兩種尺寸可以混排
- 4×6、5×7（600 dpi）、A4（300 dpi），JPG 內含 DPI 資訊
- 50 mm 校正尺：量出實際長度後自動補正機台縮放
- 下載前檢查頭長、解析度、是否露白邊
- 只裁切，不修圖、不去背、不鏡像（護照與身分證規定禁止）

## 規格來源（2026-12-23 查證）

| 尺寸 | 依據 |
|---|---|
| 2 吋 35×45 mm、頭長 32–36 mm | [外交部領事事務局](https://www.boca.gov.tw/cp-16-4123-c2932-1.html)、[內政部戶政司](https://www.ris.gov.tw/documents/html/5/3/187.html) |
| 美國簽證 51×51 mm、頭長 25–35 mm | [美國國務院](https://travel.state.gov/en/passports/apply/help/photos.html) |
| 1 吋 28×35、2 吋半身 42×47 | 台灣通用尺寸，無統一官方規定 |
| 台胞證 33×48 | 多個非官方來源一致，頭長說法不一，未找到官方原文 |

## 開發

```
npm test        # node:test，零相依
npm run build   # 產生 dist/
npm run serve   # 本機預覽 http://localhost:5173/idphoto/
npm run deploy  # dist/ 推到 gh-pages 分支
```

範例人像是本專案自行繪製的插圖。MIT 授權。
