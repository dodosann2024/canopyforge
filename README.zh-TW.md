[English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Español](README.es.md) | [Русский](README.ru.md)

# CanopyForge 冠層工坊

[![npm](https://img.shields.io/npm/v/canopyforge)](https://www.npmjs.com/package/canopyforge)

適用於 Three.js 的程序化樹木：逐年生長，隨風彎曲，經歷四季與雨雪。

![同一棵樹的春、夏、秋、冬](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/hero.jpg)

**[開啟線上展示](https://dodosann2024.github.io/canopyforge/)** · **[文件（簡體中文）](https://dodosann2024.github.io/canopyforge/docs/zh/)**

CanopyForge 是採用 MIT 授權的 JavaScript 函式庫。它會先模擬樹木的生長過程，再將結果繪製成一般的 Three.js 物件，讓你加入自己的場景。生長模擬也能脫離算繪器獨立執行，例如在 Worker 或 Node.js 中。本儲存庫裡的編輯器是以這個函式庫製作的展示程式。

## 功能特色

- **生長。** 芽會爭奪光線，被遮蔽的枝條逐漸枯落，枝幹逐年增粗。只要種子與參數相同，長出的樹就完全相同。內建 16 種樹種的預設集，從橡樹、楓樹到櫻花樹、棕櫚、雲杉和灌木。
- **風力。** 主幹、大枝與分枝由彈簧關節帶動搖擺，細枝沿弧線彎曲，每片葉子繞著自己的葉柄抖動。可以設定穩定風速，也能播放由多次陣風組成的時間軸。
- **四季與葉片生命週期。** 每片葉子都有自己的時程：萌芽、展開、長大，轉黃、轉橙或轉紅，然後乾枯、脫落。可以停在一年中的任何時刻，也能連續播放一整年。常綠樹種四季常青。
- **落葉。** 葉片從原本生長的位置脫落，隨風翻飛飄移，最後落到地面。強陣風會讓葉子提早掉落。
- **雪。** 雪花隨風飄移。積雪會壓彎枝條，直到被陣風抖落；地面積雪具有真實的厚度，並會慢慢融化。
- **雨與水窪。** 雨勢可從毛毛雨一路調到暴雨。雨水會讓樹皮、樹葉與泥土的顏色變深，並在低窪處積成水窪。水窪會倒映樹木與天空、泛起漣漪，雨停後逐漸乾涸。
- **森林。** 用少數幾棵長成的樹，在同一場景中繪製數百棵樹。近處的樹是具有多個細節層級的網格，遠處的樹是平面影像，風、四季和天氣對它們全部有效。
- **遊戲互動。** 角色、球或任何移動的球體與膠囊體都能撥開枝葉，隨後樹會彈回。樹木、草、粒子和物理效果可以共用同一個風場。
- **匯出動畫 GLB。** 把樹匯出到 Unity、Godot 或 Blender，檔案包含骨骼、循環播放的風動畫、生長過程和四季。
- **畫質等級。** `mobile`、`low`、`medium`、`high` 只改變繪製的精細程度，不會改變樹的形狀。
- **行動裝置。** `mobile` 等級專為手機設計；展示頁面也為手機與平板提供專屬的觸控版面。
- **TypeScript 與 React。** 所有型別與選項都有宣告和說明。React Three Fiber 元件可視需要匯入。

## 效果展示

以下畫面皆由本儲存庫的函式庫與展示程式繪製。動畫經過加速或剪短。

| 生長 | 風 |
| --- | --- |
| ![生長](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/growth.webp) | ![風](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/wind.webp) |
| **葉片的一年** | **秋日落葉** |
| ![葉片的一年](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/year.webp) | ![秋日落葉](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/leaves.webp) |
| **積雪漸厚，隨後被陣風抖落** | **下雨、水窪與變乾** |
| ![積雪漸厚，隨後被陣風抖落](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/snow.webp) | ![下雨、水窪與變乾](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/rain.webp) |

| 樹齡 40 年的懸鈴木 | 骨架檢視 | 30 m/s 的暴風 |
| --- | --- | --- |
| ![樹齡 40 年的懸鈴木](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/mature.jpg) | ![骨架檢視](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/skeleton.jpg) | ![30 m/s 的暴風](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/storm.jpg) |
| **新芽萌發** | **十月** | **枝頭與地面的積雪** |
| ![新芽萌發](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/buds.jpg) | ![十月](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/october.jpg) | ![枝頭與地面的積雪](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/winter.jpg) |
| **暴雨** | **水窪中的樹影** | **桌面版展示** |
| ![暴雨](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/downpour.jpg) | ![水窪中的樹影](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/puddles.jpg) | ![桌面版展示](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/editor.jpg) |

手機螢幕尺寸下的展示：

<p>
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone.jpg" width="260" alt="手機上的展示">
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone-weather.jpg" width="260" alt="手機上的天氣面板">
</p>

## 安裝

```bash
npm install canopyforge three
```

也可以從 GitHub 安裝 `main` 分支的最新版本，安裝過程會自動建置函式庫：

```bash
npm install github:dodosann2024/canopyforge three
```

`three` 是對等相依套件（peer dependency），需要 0.160 或更新版本，開發時使用 0.188。本套件僅提供 ESM 格式，並附有 TypeScript 型別宣告。

本頁介紹的是 0.3.0 版。如果頁首的徽章仍顯示較舊的版本，請從 GitHub 安裝。各版本的變更請見[更新日誌](CHANGELOG.md)（英文）。

## 快速開始

```js
import * as THREE from "three";
import { createTree } from "canopyforge";

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb4cc);
scene.add(new THREE.HemisphereLight(0xcfe0f5, 0x6b5d48, 1.5));
const sun = new THREE.DirectionalLight(0xfff2dd, 3);
sun.position.set(15, 30, 20);
scene.add(sun);

const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 300);
camera.position.set(0, 7, 42);
camera.lookAt(0, 9.5, 0);

const tree = createTree({ species: "sycamore", quality: "medium" });
tree.setWind({ direction: [1, 0, 0.25], strength: 8 }); // 風速，單位為 m/s
tree.playGrowth(8); // 每秒生長的年數
scene.add(tree.object);

let last = 0;
renderer.setAnimationLoop((ms) => {
  const time = ms / 1000;
  tree.update(time - last, time);
  last = time;
  renderer.render(scene, camera);
});
```

`tree.object` 是 `THREE.Group`，可以移動、旋轉或縮放。同一個場景可以放置多棵樹，每棵樹的風力與葉片互不影響。不再需要時，請呼叫 `tree.dispose()`。

### 四季與天氣

這兩項功能預設為關閉，使用時才會啟用。延續上面的範例：

```js
import { createWeather } from "canopyforge";

tree.playYear(60); // 一分鐘播放一年
tree.setYear(0.82); // 或停在某個時刻：0 是 1 月 1 日，0.82 是 10 月下旬

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200),
  new THREE.MeshStandardMaterial({ color: 0x6b6152 }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const weather = createWeather({ quality: "medium" });
scene.add(weather.object);
weather.add(tree);
weather.addGround(ground.material); // 選用：地面水窪與積雪
weather.set({ rain: 0.8 }); // 或 { snow: 0.8, temperature: -3 }

// 在動畫迴圈中：
weather.update(dt, camera);
tree.update(dt, time);
weather.renderReflections(renderer, scene, camera); // 選用：讓水窪倒映場景
renderer.render(scene, camera);
```

### 樹種

![各樹種的預設集](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/species.jpg)

這 16 種預設集在 `createTree` 和 `createForest` 中都能使用，並支援風、四季、積雪和所有細節層級：

```js
const cherry = createTree({ species: "cherry", quality: "medium" });
scene.add(cherry.object);
cherry.setYear(0.28); // 盛開期，約 4 月 13 日
```

| `species` | 樹種 | 特色 |
| --- | --- | --- |
| `"cherry"` | 櫻花樹 | 四月先開花後長葉，花為粉紅色，隨後花瓣飄落。秋季轉為橙色。 |
| `"maple"` | 楓樹 | 樹冠寬大濃密。十月呈鮮明的橙紅色，可用 `setYear(0.79)` 查看。 |
| `"silverBirch"` | 白樺 | 樹形修長，樹皮潔白，細枝纖柔。秋季轉黃。 |
| `"weepingWillow"` | 垂柳 | 長長的枝條幾乎垂到地面，隨風擺動。 |
| `"spruce"` | 雲杉 | 針葉樹，圓錐形樹冠一直長到地面。四季常綠。 |
| `"palm"` | 棕櫚 | 一根光禿的樹幹，頂端長著羽狀大葉。四季常綠。 |
| `"shrub"` | 灌木 | 鬆散的灌叢，高約 2 公尺。冬季落葉。 |
| `"boxwood"` | 黃楊 | 低矮濃密的灌叢，高約 1 公尺。四季常綠。 |
| `"grandSakura"` | 巨型櫻花樹 | 雄偉的古櫻，高約 18 公尺，冠幅約 37 公尺。深色長枝低低地伸向四方，上方是勻稱的花穹。 |
| `"ancientSakura"` | 不對稱古櫻 | 刻意不對稱的古櫻：一側是高而圓的花冠，另一側是貼近地面、遠遠伸出的花枝。 |
| `"worldTree"` | 世界樹 | 高約 44 公尺、冠幅約 90 公尺的巨樹，有溝壑縱橫的樹幹、板根和隨風擺動的藤蔓。四季常綠。 |
| `"sycamore"`, `"oak"`, `"pine"`, `"birch"`, `"willow"` | 懸鈴木、橡樹、松樹、樺樹、柳樹 | 最早的五種預設集。其中樺樹和柳樹的樹冠較寬；想要修長或垂枝的經典樹形，請用 `silverBirch` 和 `weepingWillow`。 |

雲杉、棕櫚等部分樹種有自己的生長規則，會忽略部分參數。可以用 `paramApplies(species, key)` 查詢某個參數是否有效。

三種巨樹需要足夠的空間：相機要放得夠遠，觀看世界樹時還要把 `camera.far` 設為幾百公尺。在相同畫質下，它們的三角形數量少於懸鈴木。

### 森林

![500 棵樹的森林](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/forest.jpg)

`createForest` 先生成幾棵不同的樹，再把每棵重複繪製多次，每一份都有自己的大小、朝向、色調和擺動。接續上面的範例：

```js
import { createForest } from "canopyforge";

const forest = createForest({
  count: 500,
  area: 210, // 正方形邊長（公尺），也可以是 [寬, 深] 或 { radius }
  species: [{ species: "sycamore", weight: 3 }, "birch", "pine"],
  quality: "medium",
});
scene.add(forest.object);
forest.setYear(0.8); // 選用
weather.add(forest); // 選用

// 在動畫迴圈中，移動相機之後：
forest.aimShadow(sun, camera); // 選用：相機附近的清晰陰影
forest.update(dt, camera, time);
```

細節隨距離降低，三角形數量也會維持在上限之內，因此繪製 1,000 棵樹的負擔與 200 棵相近。生成樹木需要幾秒鐘。若不想讓頁面卡住，可以在 Worker 中生成 `forestTrees(options, quality)` 列出的樹，再依相同順序透過 `results` 傳給 `createForest`。

### 角色互動與風場

![一顆球滾過灌木，枝葉在它身後合攏](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/contact.webp)

把會碰到樹的物體交給樹或森林，並讓場景中的一切共用同一個風場：

```js
import { createWind } from "canopyforge";

const player = { start: new THREE.Vector3(0, 0.35, 0), end: new THREE.Vector3(0, 1.45, 0), radius: 0.35 }; // 由你的遊戲移動
const ball = { center: mesh.position, radius: 0.4 }; // 跟隨網格
forest.addColliders([player, ball]);
tree.push([0, 2, 0.5], [0, 0, -40]); // 撞擊：位置與衝量，單位 N·s

const wind = createWind({ direction: [1, 0, 0.3], strength: 5, gustiness: 0.4 });
tree.setWind(wind);
forest.setWind(wind);
wind.gust({ peak: 18, length: 3 }); // 隨時可以呼叫

// 在動畫迴圈中：
wind.update(dt); // 在樹之前
const { x, z } = wind.sample(mesh.position); // 該處的風，單位 m/s
```

灌木和細枝會立刻讓開，粗枝則幾乎不動。`wind.sample` 傳回的陣風和渦流與吹彎該處樹木的完全相同，可以查詢現在或幾秒之後。`windShader(wind)` 在著色器中提供同樣的風，適合草和旗幟。在森林中，只有近到以網格繪製的樹才有反應。本函式庫不會阻擋你的角色，碰撞請交給物理引擎處理。在 React 中使用 `<Collider>` 和 `useWind`。詳見[互動指南](https://dodosann2024.github.io/canopyforge/docs/zh/guide/interaction)（簡體中文）。

### Unity、Godot 與 Blender

![同一棵楓樹依季節各匯出一次，顯示在 Godot 中](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/godot.jpg)

`canopyforge/glb` 把帶有骨架和動畫片段的樹寫入單一檔案：

```js
import { exportTreeGlb, SEASONS } from "canopyforge/glb";

const file = await exportTreeGlb(tree.result, { growth: true, variants: SEASONS }); // Sway、Grow 與四季
```

風動畫片段 `Sway` 可無縫循環，`Grow` 從幼苗長到完整大小。四季儲存為材質變體，而 Godot 不讀取變體，因此請用 `year: SEASONS.autumn` 為它依季節各匯出一個檔案。匯出的檔案通過了 Khronos glTF 驗證器，並在 Three.js、Godot 4.8 和 Blender 5.2 中實際測試過，但沒有在 Unity 中測試。各軟體的匯入方法見[匯出指南](https://dodosann2024.github.io/canopyforge/docs/zh/guide/export)（簡體中文）。

### React Three Fiber

`canopyforge/r3f` 為 React Three Fiber 8 與 9 提供元件，更新與清理都會自動完成：

```jsx
import { Canvas } from "@react-three/fiber";
import { Forest, Tree, Weather } from "canopyforge/r3f";

<Canvas shadows camera={{ position: [0, 4, 25] }}>
  <hemisphereLight intensity={2} />
  <directionalLight position={[15, 30, 20]} intensity={3} castShadow />
  <Weather snow={0.6} temperature={-3}>
    <Tree species="maple" wind={6} />
    <Forest species={["spruce", "silverBirch"]} count={200} clearings={[{ x: 0, z: 0, radius: 15 }]} />
  </Weather>
</Canvas>
```

React 與 Fiber 是選用的對等相依套件，核心函式庫不使用它們。另有 `useTree`、`useForest` 與 `useWeather` 三個 Hook。詳見 [React 指南](https://dodosann2024.github.io/canopyforge/docs/zh/guide/react)（簡體中文）。

### 範例

可以直接在瀏覽器中執行的小專案，修改程式碼即可看到效果：

| 範例 | 內容 | 開啟 |
| --- | --- | --- |
| 單棵樹 | 樹種、風、生長重播 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/basic-tree?file=main.js) · [原始碼](examples/basic-tree) |
| 森林 | 混合樹種、一年中的時刻、陰影 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/forest?file=main.js) · [原始碼](examples/forest) |
| 四季與天氣 | 播放一年、雨、水窪、雪 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/weather-seasons?file=main.js) · [原始碼](examples/weather-seasons) |
| 角色與風 | 灌木叢中的角色，由同一個風場吹動的草和飄飛的種子，陣風 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/interaction?file=main.js) · [原始碼](examples/interaction) |
| 動畫 GLB | 匯出、四季、生長、下載 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/animated-glb?file=main.js) · [原始碼](examples/animated-glb) |
| React Three Fiber | 以元件形式使用樹、森林與天氣 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/react-three-fiber?file=App.jsx) · [原始碼](examples/react-three-fiber) |

如果 StackBlitz 停在「Cloning repo from GitHub」，請重新整理頁面。

### 只執行模擬

```js
import { growTree, defaultParams } from "canopyforge/core";

const result = growTree({ ...defaultParams("oak"), age: 25, seed: 7 });
console.log(result.height, result.nodeCount);
```

`canopyforge/core` 不會匯入 Three.js。

## API

[API 參考](https://dodosann2024.github.io/canopyforge/docs/zh/api/tree)（簡體中文）列出了全部型別、選項與方法，下面是最常用的呼叫。

### 生長

| 呼叫 | 用途 |
| --- | --- |
| `growTree(params)` | 產生一棵樹，以扁平的型別化陣列傳回枝幹骨架、帶葉枝梢、歷年高度與邊界範圍。 |
| `sampleGrowth(result, year)` | 傳回生長過程中任一時刻的節點位置、半徑與樹高。`year` 可以是小數。 |
| `defaultParams(species)` | 傳回某個樹種的預設集。`SPECIES_IDS` 列出所有樹種。 |
| `paramApplies(species, key)` | 傳回某個生長參數對該樹種是否有效。 |

生長模型是擴充的 Borchert-Honda 模型，參考 Palubicki 等人於 2009 年發表的論文。樹冠形狀、葉叢與光禿的內側枝條都來自對光線的競爭，而不是套用事先設定的輪廓。

### 樹木

| 呼叫 | 用途 |
| --- | --- |
| `createTree(options)` | 產生一棵樹並傳回 `Tree`。可傳入 `species`、`quality`、`bark`，以及 `age`、`seed` 等任何生長參數。 |
| `Tree.fromResult(result, options)` | 以在別處（例如 Worker 中）取得的生長結果建立 `Tree`。 |
| `tree.object` | 要加入場景的 `THREE.Group`。 |
| `tree.update(dt, time)` | 更新生長、風力與葉片動畫。每個影格呼叫一次，單位為秒。 |
| `tree.playGrowth(yearsPerSecond)`<br>`tree.setGrowthTime(year)` | 從頭播放生長過程，或顯示指定樹齡的樣子。 |
| `tree.setWind({ direction, strength, curve, time, enabled })` | 設定風向與穩定風速（m/s），或播放陣風曲線。`defaultWindClip()` 會傳回一條範例曲線。 |
| `tree.setSeason(0..1)`<br>`tree.setLeafFall({ enabled, mode, rate, gustThreshold })` | 不依賴日期的簡易秋季效果：為葉片著色，並控制落葉方式。`mode` 可為 `"occasional"`（零星飄落）或 `"autumn"`（秋季落葉）。 |
| `tree.regrowFoliage()`<br>`tree.defoliateToSeason()` | 恢復所有葉片，或立即落葉到符合目前季節的程度。 |
| `tree.setDisplay("leafy" \| "skeleton")` | 顯示帶葉的樹，或只顯示骨架。 |
| `tree.nodePositions()`<br>`tree.getStats()` | 傳回枝條受風彎曲後的目前位置；傳回樹齡、高度，以及三角形與葉片數量。 |
| `tree.ready` | 樹皮圖片載入完成後便會 resolve 的 Promise。在此之前也能繪製樹木。 |
| `tree.releasePlayback()` | 釋放僅供生長重播使用的記憶體。之後無法再顯示更早的樹齡。 |
| `tree.dispose()` | 釋放幾何體、材質與紋理。 |

### 四季

| 呼叫 | 用途 |
| --- | --- |
| `tree.setYear(0..1)` | 顯示一年中某個時刻的樹。傳入 `null` 會關閉此模式，並恢復夏季的葉片。 |
| `tree.playYear(seconds, { from, loop })`<br>`tree.pauseYear()` | 播放或暫停一年的變化。`seconds` 是一年的播放長度。 |
| `tree.getYear()`<br>`tree.isYearPlaying` | 目前位於一年中的哪個時刻，以及是否正在播放。 |
| `seasonWeather(time)`<br>`seasonTemperature(time)` | 傳回某個時節的典型雨、雪、風數值，以及氣溫（°C）。 |

設定一年中的時刻之後，`setSeason` 與 `setLeafFall` 不會有作用。

### 天氣

| 呼叫 | 用途 |
| --- | --- |
| `createWeather({ quality, rain, snow, temperature, pace })` | 傳回 `Weather`。請將 `weather.object` 加入場景。 |
| `weather.add(tree)`<br>`weather.remove(tree)` | 讓天氣作用於某棵樹，或取消作用。 |
| `weather.addGround(material)`<br>`weather.removeGround(material)` | 讓標準的 Three.js 材質可以變濕、積水與積雪。地面應為水平，且高度為 0。`weather.removeGround(material)` 可恢復乾燥的外觀。 |
| `weather.set({ rain, snow, temperature, pace })` | 雨與雪的值介於 0 到 1。`temperature`（°C）控制融雪速度，`pace` 可加快整體變化。 |
| `weather.update(dt, camera)` | 更新天氣。請在 `tree.update` 之前呼叫。 |
| `weather.renderReflections(renderer, scene, camera)` | 繪製水窪中的倒影，請在繪製場景之前呼叫。若不呼叫，水窪只會顯示天空與樹木的大致輪廓。 |
| `weather.state`<br>`weather.light` | 目前的雨、雪、濕潤度、水窪與積雪狀態；用於倒影與雪花的天空顏色。 |
| `weather.reset(state)` | 直接跳到某個狀態，例如 `{ snowCover: 0.8 }`。 |
| `weather.setQuality(quality)`<br>`weather.dispose()` | 改變雪花與雨滴的繪製數量；釋放所有資源。 |

天氣會逐漸變化，等一切變乾、放晴後便自動關閉。它不會更動你的燈光或背景，你可以依據 `weather.state` 自行調暗。

### 森林

| 呼叫 | 用途 |
| --- | --- |
| `createForest(options)` | 傳回 `Forest`。可傳入 `count`、`area`、`spacing`、`species`、`variants`、`scale`、`seed`、`quality`；用 `height(x, z)` 配合起伏的地面，用 `keep(x, z)` 和 `clearings` 留出道路和空地，用 `placements` 指定準確位置，以及 `results`。`species` 中的每一項還可以設定 `age`、`variants`、`scale` 和 `params`。 |
| `forest.object`<br>`forest.update(dt, camera, time)` | 要加入場景的 `THREE.Group`。`update` 負責剔除視野外的樹、選擇細節層級，並更新風和四季。每個影格呼叫一次。 |
| `forest.scatter(options)` | 重新配置樹木，例如改變數量或面積。不會重新生成樹，所以很快。 |
| `forest.setWind(options)`<br>`forest.setSeason(0..1)`<br>`forest.setYear(0..1)`<br>`forest.playYear(seconds, { from, loop })` | 用法與 `Tree` 相同。陣風會依序吹過森林，每棵樹的時節略有早晚。只有設定了一年中的時刻，樹葉才會飄落。 |
| `forest.aimShadow(light, camera)` | 讓平行光的陰影跟隨相機移動。更遠的樹在地面上仍有柔和的陰影。請在 `update` 之前呼叫。 |
| `forest.prepare(renderer)` | 立即繪製遠處樹木所用的影像，而不是在開始時每個影格繪製一張。 |
| `forestTrees(options, quality)` | 這些選項需要生成的樹，形式為 `{ params }`。`canopyforge/core` 中也有。 |
| `forest.getStats()`<br>`forest.dispose()` | 傳回視野內的樹、網格、影像、三角形和繪製呼叫的數量；釋放全部資源。 |

`weather.add(forest)` 的用法與單棵樹相同，要求地面水平且高度為 0。

### 互動與匯出

| 呼叫 | 用途 |
| --- | --- |
| `tree.addColliders(list)`<br>`tree.removeColliders(list)` | 撥開枝葉的球體 `{ center, radius }` 和膠囊體 `{ start, end, radius }`，每次 `update` 時讀取。`Forest` 也有此方法。 |
| `tree.push(point, impulse, radius)` | 把某處附近的一切撞開。`impulse` 的單位是牛頓·秒。`Forest` 也有此方法。 |
| `createWind({ direction, strength, gustiness, curve })` | 建立供整個場景共用的風場。把它傳給 `setWind`，並在更新樹之前呼叫 `wind.update(dt)`。 |
| `wind.set(options)`<br>`wind.gust({ peak, length, delay })` | 變更風向、強度和陣風程度；觸發一次穿過場景的陣風。 |
| `wind.sample(position, time)` | 傳回某一地點和時刻的風速向量（m/s）。`tree.sampleWind` 和 `forest.sampleWind` 則查詢它們各自的風。 |
| `windShader(wind)` | 同一個風場的 GLSL 程式碼，供你自己的材質使用。 |
| `exportTreeGlb(result, options)` | 傳回動畫 `.glb` 檔案的位元組。選項有 `quality`、`sway`、`growth`、`year`、`variants`、`bones` 和 `bark`。 |

## 畫質等級

三角形與葉片數量以預設的 40 年樹齡懸鈴木為準，其餘各欄為上限。

| 畫質 | 三角形 | 葉片 | 空中落葉 | 雪花 | 雨滴 | 倒影尺寸 | 適用情境 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `mobile` | 76 萬 | 25.9 萬 | 1,000 | 2,600 | 2,200 | 320 px | 手機 |
| `low` | 150 萬 | 43.2 萬 | 3,500 | 6,500 | 5,500 | 448 px | 平板與效能較弱的 GPU |
| `medium` | 280 萬 | 77.8 萬 | 6,800 | 13,000 | 12,000 | 640 px | 桌面裝置（預設） |
| `high` | 850 萬 | 156 萬 | 12,000 | 24,000 | 22,000 | 1024 px | 靜態圖、特寫、高效能 GPU |

`QUALITY_BUDGET[quality].shadowMap` 提供建議的陰影貼圖尺寸。燈光與陰影需由你自行設定。

森林有單獨的上限，見 `FOREST_BUDGET`。三角形數量指視野內所有樹木網格的總和，不含陰影：

| 畫質 | 三角形 | 不同的樹 | 清晰陰影範圍 |
| --- | --- | --- | --- |
| `mobile` | 17 萬 | 3 | 26 m |
| `low` | 42 萬 | 4 | 37 m |
| `medium` | 120 萬 | 5 | 48 m |
| `high` | 300 萬 | 6 | 64 m |

## 展示

[線上展示](https://dodosann2024.github.io/canopyforge/)是一個小型樹木編輯器，提供樹種預設集、生長重播、可搜尋的參數面板、風力時間軸、四季與天氣。介面預設為簡體中文，可切換為英文。

- **天氣**面板包含四季按鈕、用來選擇一年中時刻的滑桿，以及雨與雪。可透過 [`?panel=weather`](https://dodosann2024.github.io/canopyforge/?panel=weather) 直接開啟。
- 畫面上方的**森林**開關可以顯示 50 到 1,000 棵樹，以及影格率、三角形和繪製呼叫數量。可透過 [`?forest=500`](https://dodosann2024.github.io/canopyforge/?forest=500) 直接開啟。
- **觸碰**（Touch）會放入一顆小球，可以拖曳，也可以用 W、A、S、D 鍵讓它穿過枝葉。點擊或點按枝條會推它一下。檔案選單可以匯出動畫 GLB。
- 在觸控螢幕上，單指旋轉，雙指縮放與平移。手機預設使用 `mobile`，平板預設使用 `low`，其他裝置預設使用 `medium`。可在網址後方加上參數來指定，例如 `?quality=high`。
- 展示程式可將設定儲存為 `.canopy` 檔案，並將靜止狀態的樹匯出為 GLB。這兩項功能屬於展示程式，不包含在函式庫的 API 中。

## 開發

```bash
git clone https://github.com/dodosann2024/canopyforge.git
cd canopyforge
npm install
npm run dev        # 在本機啟動展示
npm test           # 執行測試
npm run build      # 建置函式庫與展示
npm run pack:check # 將打包後的函式庫安裝到空專案中驗證
npm run examples:check # 用目前的函式庫建置各個範例
npm --prefix website ci && npm run docs:dev # 在本機啟動文件網站
```

請使用 Node.js 22 或更新版本。每次推送到 `main` 分支，展示與文件都會自動部署到 GitHub Pages。

`node scripts/previews.mjs` 會重新產生 `docs/preview` 中的圖片，需要 Chrome、ffmpeg 與 `playwright-core`。發布步驟請見 [docs/publishing.md](docs/publishing.md)（英文）。

## 授權條款

[MIT](LICENSE)。內建的樹皮紋理來自 Poly Haven（CC0），葉片紋理由程式碼產生。詳見 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
