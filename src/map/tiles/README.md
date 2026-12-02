# src/map/tiles — 256 m 分塊串流（v24.43 起用於無人機遠景）

- `grid.ts`：256 m × 256 m 格網、座標換算。
- `lod.ts`：三層 LOD（近 0–500 m、中 500 m–2 km、遠 >2 km），含遲滯避免閃爍；v24.43 起可指定「最遠距離」，超過就不載入。
- `manager.ts`：`TileManager`，依一個位置載入／卸載，由近到遠、每次更新有載入上限，支援非同步載入。v24.43 加了 `single`（只用一種 LOD，移動時不因跨過 LOD 距離重蓋）和 `reload(tx, tz)`（把一塊卸掉，下次更新重蓋）。
- `mid.ts`：中／遠層幾何產生器。`midFootprints`（v24.43）依真實輪廓拉高：沿每一邊立牆、屋頂照輪廓切三角形、每棟一種顏色；`midBuildings` 是舊的外框方塊版。
- `height.ts`（v24.43）：遠景建築的高度，照近景（`map/district.ts`）的規則。

地圖資料 © OpenStreetMap contributors（ODbL）；出處需列在設定／關於頁（`src/ui/`）。

## 接線狀態

**v24.43 接上了遠景，近景沒有換。** `map/skyline.ts` 只在 FPV 無人機飛行時使用 `TileManager`：以無人機的位置為中心，把霧的範圍內（桌機 900 m、手機 650 m）每塊 256 m 圖塊裡的建築，合併成一個沒有碰撞、沒有陰影、不能互動的網格。資料是現有的 `public/data/district/*.json`（加上 `District.extra` 的街廓補建），用 `legacy.ts` 的 `legacyKeys` 找出重疊的 200 m 圖塊；近景 `District` 已經畫出（或正在載入）的 200 m 圖塊整塊跳過，核心地圖的建築也跳過，一棟建築只由它中心所在的那塊 256 m 圖塊畫一次；飛行中近景圖塊載入或卸載時，每半秒檢查一次並重蓋受影響的遠景圖塊。無人機降落就全部卸載。`?maptiles=0` 關掉（無人機畫面回到舊的街景霧、沒有遠景），可以拿來對照。

街景鏡頭只看得到周圍約 50 m，所以平常走路時這套分塊完全不跑。

近景仍由 `District` 和 `RoadTiles` 負責。要讓這套 256 m 分塊取代近景，`ADAPTER.md` 列的問題（碰撞與尋路登記的可復原性、存檔鍵、切換與失敗回退）都還沒解決；遠景沒有碰撞和互動物件，所以不受那些問題影響。

`grid-lod.check.ts`、`manager.check.ts`、`mid.check.ts` 是獨立模組檢查（`node scripts/checks/modules.mjs` 會跑）；遊戲裡的行為由 `scripts/checks/v2443skyline.mjs` 檢查。
