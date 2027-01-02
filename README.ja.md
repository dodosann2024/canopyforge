[English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Español](README.es.md) | [Русский](README.ru.md)

# CanopyForge

[![npm](https://img.shields.io/npm/v/canopyforge)](https://www.npmjs.com/package/canopyforge)

Three.js 向けのプロシージャルな樹木。年ごとに成長し、風にしなり、四季や雪、雨を経ていきます。

![1 本の木の春、夏、秋、冬](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/hero.jpg)

**[ライブデモを開く](https://dodosann2024.github.io/canopyforge/)** · **[ドキュメント（英語）](https://dodosann2024.github.io/canopyforge/docs/)**

CanopyForge は MIT ライセンスの JavaScript ライブラリです。樹木の成長をシミュレーションし、その結果を通常の Three.js オブジェクトとして描画するので、自分のシーンにそのまま追加できます。成長シミュレーションは、Worker や Node.js など、レンダラーのない環境でも単独で動作します。このリポジトリのエディターは、ライブラリを使って作られたデモです。

## 特長

- **成長。** 芽が光を奪い合い、日陰の枝は枯れ落ち、幹や枝は年々太くなります。シードとパラメーターが同じなら、必ず同じ木になります。オークやカエデから、サクラ、ヤシ、トウヒ、低木まで、16 種のプリセットを用意しています。
- **風。** 幹、大枝、枝はバネで揺れ、小枝は弧を描いてしなり、葉は一枚ずつ葉柄を軸にはためきます。一定の風を設定することも、突風を並べたタイムラインを再生することもできます。
- **四季と葉の一生。** 葉にはそれぞれ固有の時期があり、芽吹き、開き、育ち、黄・橙・赤に色づき、乾いて落ちます。一年のどの時点でも止められ、一年を通して再生することもできます。常緑樹は一年中緑のままです。
- **落ち葉。** 葉はついていた場所から離れ、風に舞いながら流され、地面に降り積もります。強い突風が吹くと早く散ります。
- **雪。** 雪片は風に流されます。枝に積もった雪は枝をたわませ、突風で振り落とされます。地面の雪は実際に厚みを増し、ゆっくり解けていきます。
- **雨と水たまり。** 霧雨から豪雨まで調整できます。樹皮、葉、土は濡れて暗くなり、くぼみに水たまりができます。水たまりは木と空を映して波紋を広げ、やがて乾きます。
- **森。** 育てた数本の木をもとに、1 つのシーンに数百本を描画します。近くの木は複数の詳細度を持つメッシュ、遠くの木は平面の画像で、風・四季・天気はすべての木に作用します。
- **ゲームでのインタラクション。** キャラクターやボールなど、動く球やカプセルが枝葉を押しのけ、木は自然に元へ戻ります。木、草、パーティクル、物理演算で同じ風を共有できます。
- **アニメーション付き GLB の書き出し。** ボーン、風のループ、成長、四季を含む木を Unity、Godot、Blender 向けに保存できます。
- **品質レベル。** `mobile`、`low`、`medium`、`high` で変わるのは描画の細かさだけで、木の形は変わりません。
- **モバイル。** `mobile` レベルはスマートフォン向けです。デモには、スマートフォンとタブレット専用のタッチ操作レイアウトがあります。
- **TypeScript と React。** すべての型とオプションに定義と説明があります。React Three Fiber 用コンポーネントは、必要なときだけインポートできます。

## ギャラリー

掲載画像はすべて、このリポジトリのライブラリとデモで描画したものです。アニメーションは早送り、または短縮しています。

| 成長 | 風 |
| --- | --- |
| ![成長](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/growth.webp) | ![風](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/wind.webp) |
| **葉の一年** | **秋の落ち葉** |
| ![葉の一年](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/year.webp) | ![秋の落ち葉](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/leaves.webp) |
| **積もる雪と、突風による落雪** | **雨、水たまり、乾燥** |
| ![積もる雪と、突風による落雪](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/snow.webp) | ![雨、水たまり、乾燥](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/rain.webp) |

| 樹齢 40 年のスズカケノキ | 骨格表示 | 風速 30 m/s の嵐 |
| --- | --- | --- |
| ![樹齢 40 年のスズカケノキ](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/mature.jpg) | ![骨格表示](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/skeleton.jpg) | ![風速 30 m/s の嵐](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/storm.jpg) |
| **芽吹き** | **10 月** | **枝と地面の雪** |
| ![芽吹き](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/buds.jpg) | ![10 月](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/october.jpg) | ![枝と地面の雪](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/winter.jpg) |
| **豪雨** | **木を映す水たまり** | **デスクトップ版デモ** |
| ![豪雨](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/downpour.jpg) | ![木を映す水たまり](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/puddles.jpg) | ![デスクトップ版デモ](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/editor.jpg) |

スマートフォンの画面サイズで表示したデモ：

<p>
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone.jpg" width="260" alt="スマートフォンでのデモ">
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone-weather.jpg" width="260" alt="スマートフォンの天気パネル">
</p>

## インストール

```bash
npm install canopyforge three
```

GitHub から最新の `main` をインストールすることもできます。ライブラリはインストール時に自動でビルドされます。

```bash
npm install github:dodosann2024/canopyforge three
```

`three` は peer dependency です（0.160 以降。開発では 0.188 を使用）。ESM 形式のみで、TypeScript の型定義を同梱しています。

このページはバージョン 0.3.0 について説明しています。上部のバッジに古いバージョンが表示されている場合は、GitHub からインストールしてください。各バージョンの変更点は[変更履歴](CHANGELOG.md)（英語）にあります。

## クイックスタート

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
tree.setWind({ direction: [1, 0, 0.25], strength: 8 }); // 風速（m/s）
tree.playGrowth(8); // 1 秒あたりの成長年数
scene.add(tree.object);

let last = 0;
renderer.setAnimationLoop((ms) => {
  const time = ms / 1000;
  tree.update(time - last, time);
  last = time;
  renderer.render(scene, camera);
});
```

`tree.object` は `THREE.Group` なので、移動、回転、拡大縮小ができます。1 つのシーンに複数の木を置くことができ、風と葉の状態は木ごとに独立しています。不要になったら `tree.dispose()` を呼び出してください。

### 四季と天気

どちらも、使うまでは無効です。上の例の続きです。

```js
import { createWeather } from "canopyforge";

tree.playYear(60); // 1 分で 1 年を再生
tree.setYear(0.82); // 時点を固定する場合：0 は 1 月 1 日、0.82 は 10 月下旬

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200),
  new THREE.MeshStandardMaterial({ color: 0x6b6152 }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const weather = createWeather({ quality: "medium" });
scene.add(weather.object);
weather.add(tree);
weather.addGround(ground.material); // 任意：地面の水たまりと積雪
weather.set({ rain: 0.8 }); // または { snow: 0.8, temperature: -3 }

// アニメーションループ内：
weather.update(dt, camera);
tree.update(dt, time);
weather.renderReflections(renderer, scene, camera); // 任意：水たまりにシーンを映す
renderer.render(scene, camera);
```

### 樹種

![樹種プリセットの一覧](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/species.jpg)

16 種類のプリセットは `createTree` でも `createForest` でも使え、風、四季、雪、すべての詳細度に対応しています。

```js
const cherry = createTree({ species: "cherry", quality: "medium" });
scene.add(cherry.object);
cherry.setYear(0.28); // 満開、4 月 13 日ごろ
```

| `species` | 木 | 特徴 |
| --- | --- | --- |
| `"cherry"` | サクラ | 4 月、葉より先にピンクの花が咲き、やがて花びらが散ります。秋はオレンジ色になります。 |
| `"maple"` | カエデ | 広く密な樹冠。10 月（`setYear(0.79)`）には鮮やかなオレンジと赤に染まります。 |
| `"silverBirch"` | シラカバ | 白い樹皮と細い小枝を持つ、ほっそりした木。秋は黄色になります。 |
| `"weepingWillow"` | シダレヤナギ | 長い枝が地面近くまで垂れ、風に揺れます。 |
| `"spruce"` | トウヒ | 地面まで円錐形の樹冠が続く針葉樹。常緑です。 |
| `"palm"` | ヤシ | 枝のない 1 本の幹の先に、羽状の大きな葉が広がります。常緑です。 |
| `"shrub"` | 低木 | 高さ約 2 m のゆったりした茂み。冬は葉を落とします。 |
| `"boxwood"` | ツゲ | 高さ約 1 m の低く密な茂み。常緑です。 |
| `"grandSakura"` | 巨大なサクラ | 高さ約 18 m、幅約 37 m の堂々とした老木。黒い大枝が地面近くを四方へ長く伸び、その上を整った花のドームが覆います。 |
| `"ancientSakura"` | 左右非対称の古桜 | あえて左右非対称にした老木。片側は高く丸い花の樹冠、反対側は地面近くを遠くまで伸びる花の枝です。 |
| `"worldTree"` | 世界樹 | 高さ約 44 m、幅約 90 m の巨木。深い溝のある幹、板根、風に揺れるつるを持ちます。常緑です。 |
| `"sycamore"`, `"oak"`, `"pine"`, `"birch"`, `"willow"` | スズカケノキ、オーク、マツ、カバノキ、ヤナギ | 最初に用意された 5 種です。このカバノキとヤナギは樹冠が横に広いので、ほっそりした樹形や枝垂れる樹形には `silverBirch` と `weepingWillow` を使ってください。 |

トウヒやヤシなど一部の樹種は独自の規則で成長し、一部のパラメーターを無視します。効果があるかどうかは `paramApplies(species, key)` で確認できます。

3 種の巨木には広い空間が必要です。カメラを十分に離し、世界樹では `camera.far` を数百 m に設定してください。三角形の数は、同じ品質のスズカケノキより少なめです。

### 森

![500 本の木からなる森](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/forest.jpg)

`createForest` は数種類の木を育て、それぞれを何度も描画します。1 本ごとに大きさ、向き、色合い、揺れ方が異なります。上の例の続きです。

```js
import { createForest } from "canopyforge";

const forest = createForest({
  count: 500,
  area: 210, // 正方形の一辺（メートル）。[幅, 奥行き] や { radius } も可
  species: [{ species: "sycamore", weight: 3 }, "birch", "pine"],
  quality: "medium",
});
scene.add(forest.object);
forest.setYear(0.8); // 任意
weather.add(forest); // 任意

// アニメーションループ内で、カメラを動かした後に：
forest.aimShadow(sun, camera); // 任意：カメラ付近のくっきりした影
forest.update(dt, camera, time);
```

詳細度は距離に応じて下がり、三角形の数が上限に収まるよう調整されます。そのため 1,000 本でも描画の負荷は 200 本とほぼ同じです。木を育てるには数秒かかります。ページを止めたくない場合は、`forestTrees(options, quality)` が返す木を Worker で育て、結果を同じ順序で `results` として `createForest` に渡してください。

### キャラクターとゲーム内の風

![低木の中をボールが転がり、その後ろで枝葉が閉じる様子](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/contact.webp)

木や森に触れさせたい物体を登録し、シーン全体で 1 つの風を共有します。

```js
import { createWind } from "canopyforge";

const player = { start: new THREE.Vector3(0, 0.35, 0), end: new THREE.Vector3(0, 1.45, 0), radius: 0.35 }; // ゲーム側で動かす
const ball = { center: mesh.position, radius: 0.4 }; // メッシュに追従
forest.addColliders([player, ball]);
tree.push([0, 2, 0.5], [0, 0, -40]); // 打撃：位置と力積（N·s）

const wind = createWind({ direction: [1, 0, 0.3], strength: 5, gustiness: 0.4 });
tree.setWind(wind);
forest.setWind(wind);
wind.gust({ peak: 18, length: 3 }); // いつでも呼び出せます

// アニメーションループ内：
wind.update(dt); // 木より先に
const { x, z } = wind.sample(mesh.position); // その場所の風（m/s）
```

低木や小枝はすぐによけ、太い枝は持ちこたえます。`wind.sample` は、その場所の木を曲げているものと同じ突風と渦を、現在または数秒先について返します。`windShader(wind)` は同じ風をシェーダーで使えるようにし、草や旗に向いています。森では、メッシュとして描かれる近さの木だけが反応します。キャラクターを止める機能はないので、物理エンジンに任せてください。React では `<Collider>` と `useWind` を使います。詳しくは[インタラクションガイド](https://dodosann2024.github.io/canopyforge/docs/guide/interaction)（英語）をご覧ください。

### Unity、Godot、Blender

![季節ごとに書き出した同じカエデを Godot で表示](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/godot.jpg)

`canopyforge/glb` は、スケルトンとアニメーションクリップを持つ木を 1 つのファイルに書き出します。

```js
import { exportTreeGlb, SEASONS } from "canopyforge/glb";

const file = await exportTreeGlb(tree.result, { growth: true, variants: SEASONS }); // Sway、Grow、四季
```

風のクリップ `Sway` は継ぎ目なくループし、`Grow` は苗木から成木まで成長します。四季はマテリアルバリアントとして入りますが、Godot はこれを読み込まないため、Godot 用には `year: SEASONS.autumn` のように季節ごとに 1 ファイルずつ書き出してください。ファイルは Khronos の glTF バリデーターに合格し、Three.js、Godot 4.8、Blender 5.2 で確認していますが、Unity では未確認です。各ソフトでの読み込み方は[書き出しガイド](https://dodosann2024.github.io/canopyforge/docs/guide/export)（英語）にあります。

### React Three Fiber

`canopyforge/r3f` には React Three Fiber 8 と 9 用のコンポーネントがあります。更新と後片付けは自動で行われます。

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

React と Fiber は任意の peer dependency で、コアライブラリでは使用しません。フックの `useTree`、`useForest`、`useWeather` もあります。詳しくは [React ガイド](https://dodosann2024.github.io/canopyforge/docs/guide/react)（英語）をご覧ください。

### サンプル

ブラウザーでそのまま動く小さなプロジェクトです。コードを書き換えて結果を確かめられます。

| サンプル | 内容 | 開く |
| --- | --- | --- |
| 1 本の木 | 樹種、風、成長の再生 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/basic-tree?file=main.js) · [ソース](examples/basic-tree) |
| 森 | 複数の樹種の混在、一年の時点、影 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/forest?file=main.js) · [ソース](examples/forest) |
| 四季と天気 | 一年の再生、雨、水たまり、雪 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/weather-seasons?file=main.js) · [ソース](examples/weather-seasons) |
| キャラクターと風 | 低木の中のキャラクター、同じ風に揺れる草と舞う種子、突風 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/interaction?file=main.js) · [ソース](examples/interaction) |
| アニメーション付き GLB | 書き出し、四季、成長、ダウンロード | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/animated-glb?file=main.js) · [ソース](examples/animated-glb) |
| React Three Fiber | 木、森、天気をコンポーネントで使用 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/react-three-fiber?file=App.jsx) · [ソース](examples/react-three-fiber) |

StackBlitz が「Cloning repo from GitHub」のまま進まない場合は、ページを再読み込みしてください。

### シミュレーションのみ

```js
import { growTree, defaultParams } from "canopyforge/core";

const result = growTree({ ...defaultParams("oak"), age: 25, seed: 7 });
console.log(result.height, result.nodeCount);
```

`canopyforge/core` は Three.js をインポートしません。

## API

すべての型、オプション、メソッドは [API リファレンス](https://dodosann2024.github.io/canopyforge/docs/api/tree)（英語）にあります。ここではよく使うものを紹介します。

### 成長

| 呼び出し | 説明 |
| --- | --- |
| `growTree(params)` | 木を育て、枝の骨格、葉のつく枝先、年ごとの高さ、範囲をフラットな型付き配列で返します。 |
| `sampleGrowth(result, year)` | 成長途中の任意の時点における節点の位置、半径、樹高を返します。`year` には小数も指定できます。 |
| `defaultParams(species)` | 樹種のプリセットを返します。すべての樹種は `SPECIES_IDS` にあります。 |
| `paramApplies(species, key)` | 成長パラメーターがその樹種に効果を持つかどうかを返します。 |

成長モデルは、Palubicki らの論文（2009 年）に基づく拡張 Borchert-Honda モデルです。樹冠の形、葉のかたまり、葉のない内側の枝は、あらかじめ決めた輪郭ではなく、光の奪い合いから生まれます。

### 樹木

| 呼び出し | 説明 |
| --- | --- |
| `createTree(options)` | 木を育てて `Tree` を返します。`species`、`quality`、`bark` のほか、`age` や `seed` などの成長パラメーターを指定できます。 |
| `Tree.fromResult(result, options)` | Worker など別の場所で得た成長結果から `Tree` を作成します。 |
| `tree.object` | シーンに追加する `THREE.Group` です。 |
| `tree.update(dt, time)` | 成長、風、葉の動きを進めます。毎フレーム 1 回、秒単位で呼び出します。 |
| `tree.playGrowth(yearsPerSecond)`<br>`tree.setGrowthTime(year)` | 成長を最初から再生するか、指定した樹齢の姿を表示します。 |
| `tree.setWind({ direction, strength, curve, time, enabled })` | 風向きと一定の風速（m/s）を設定するか、突風のカーブを再生します。`defaultWindClip()` はカーブの例を返します。 |
| `tree.setSeason(0..1)`<br>`tree.setLeafFall({ enabled, mode, rate, gustThreshold })` | 暦を使わない簡易的な秋の表現です。葉の色づきと落ち方を制御します。`mode` は `"occasional"`（ときどき散る）または `"autumn"`（秋の落葉）です。 |
| `tree.regrowFoliage()`<br>`tree.defoliateToSeason()` | すべての葉を元に戻すか、現在の季節に合う量まで一度に葉を落とします。 |
| `tree.setDisplay("leafy" \| "skeleton")` | 葉のある姿、または骨格だけを表示します。 |
| `tree.nodePositions()`<br>`tree.getStats()` | 風で曲がった現在の枝の位置を返します。後者は樹齢、高さ、三角形数、葉の枚数を返します。 |
| `tree.ready` | 樹皮画像の読み込みが終わると解決される Promise です。その前でも木は描画できます。 |
| `tree.releasePlayback()` | 成長の再生だけに必要なメモリを解放します。以後、過去の樹齢は表示できません。 |
| `tree.dispose()` | ジオメトリ、マテリアル、テクスチャを解放します。 |

### 四季

| 呼び出し | 説明 |
| --- | --- |
| `tree.setYear(0..1)` | 一年のある時点の木を表示します。`null` を渡すとこのモードを終了し、夏の葉に戻します。 |
| `tree.playYear(seconds, { from, loop })`<br>`tree.pauseYear()` | 一年を再生、または一時停止します。`seconds` は 1 年の長さです。 |
| `tree.getYear()`<br>`tree.isYearPlaying` | 現在の時点と、再生中かどうかを返します。 |
| `seasonWeather(time)`<br>`seasonTemperature(time)` | その時期の標準的な雨、雪、風と、気温（°C）を返します。 |

一年の時点を設定している間、`setSeason` と `setLeafFall` は効果がありません。

### 天気

| 呼び出し | 説明 |
| --- | --- |
| `createWeather({ quality, rain, snow, temperature, pace })` | `Weather` を返します。`weather.object` をシーンに追加してください。 |
| `weather.add(tree)`<br>`weather.remove(tree)` | 木を天気の影響下に置くか、対象から外します。 |
| `weather.addGround(material)`<br>`weather.removeGround(material)` | 標準の Three.js マテリアルに、濡れ、水たまり、積雪を加えます。地面は水平で、高さが 0 である必要があります。`weather.removeGround(material)` で乾いた見た目に戻ります。 |
| `weather.set({ rain, snow, temperature, pace })` | 雨と雪は 0 から 1 で指定します。`temperature`（°C）は雪解けの速さを決め、`pace` は全体の変化を速めます。 |
| `weather.update(dt, camera)` | 天気を進めます。`tree.update` より先に呼び出してください。 |
| `weather.renderReflections(renderer, scene, camera)` | 水たまりの映り込みを描画します。シーンを描画する直前に呼び出してください。呼び出さない場合は、空と木のおおまかな輪郭だけが映ります。 |
| `weather.state`<br>`weather.light` | 現在の雨、雪、濡れ具合、水たまり、積雪の状態と、映り込みや雪片に使う空の色です。 |
| `weather.reset(state)` | `{ snowCover: 0.8 }` のような状態へ直接切り替えます。 |
| `weather.setQuality(quality)`<br>`weather.dispose()` | 雪片と雨粒の描画数を変更します。後者はすべてのリソースを解放します。 |

天気は徐々に変化し、すべてが乾いて晴れると自動的に停止します。シーンの照明や背景は変更しないため、暗くする場合は `weather.state` を参照して調整してください。

### 森

| 呼び出し | 説明 |
| --- | --- |
| `createForest(options)` | `Forest` を返します。`count`、`area`、`spacing`、`species`、`variants`、`scale`、`seed`、`quality` のほか、起伏のある地面には `height(x, z)`、道や空き地には `keep(x, z)` と `clearings`、正確な位置の指定には `placements`、さらに `results` を渡せます。`species` の各項目には `age`、`variants`、`scale`、`params` も指定できます。 |
| `forest.object`<br>`forest.update(dt, camera, time)` | シーンに追加する `THREE.Group`。`update` は視野外の木を除き、詳細度を選び、風と四季を進めます。毎フレーム 1 回呼び出します。 |
| `forest.scatter(options)` | 本数や広さを変えるなどして、木を配置し直します。木を育て直さないので高速です。 |
| `forest.setWind(options)`<br>`forest.setSeason(0..1)`<br>`forest.setYear(0..1)`<br>`forest.playYear(seconds, { from, loop })` | `Tree` と同じように使えます。突風は森の中を順に通り抜け、季節の進み方は木ごとに数日ずれます。葉が落ちるのは、一年の時点を設定している間だけです。 |
| `forest.aimShadow(light, camera)` | 平行光源の影をカメラに合わせて動かします。遠くの木の下にも柔らかい影が残ります。`update` の前に呼び出してください。 |
| `forest.prepare(renderer)` | 遠くの木に使う画像を、開始時に 1 フレームに 1 枚ずつではなく、すぐに描画します。 |
| `forestTrees(options, quality)` | この設定で育てる必要のある木を `{ params }` の形で返します。`canopyforge/core` にもあります。 |
| `forest.getStats()`<br>`forest.dispose()` | 視野内の木、メッシュ、画像、三角形、ドローコールの数を返します。後者はすべてのリソースを解放します。 |

`weather.add(forest)` は 1 本の木と同じように使えます。地面は水平で、高さ 0 である必要があります。

### インタラクションと書き出し

| 呼び出し | 説明 |
| --- | --- |
| `tree.addColliders(list)`<br>`tree.removeColliders(list)` | 枝葉を押しのける球 `{ center, radius }` とカプセル `{ start, end, radius }` を登録します。`update` のたびに読み取られます。`Forest` にもあります。 |
| `tree.push(point, impulse, radius)` | 指定した場所の近くにあるものをはじきます。`impulse` の単位はニュートン秒です。`Forest` にもあります。 |
| `createWind({ direction, strength, gustiness, curve })` | シーン全体で共有する風です。`setWind` に渡し、木を更新する前に `wind.update(dt)` を呼び出します。 |
| `wind.set(options)`<br>`wind.gust({ peak, length, delay })` | 風向き、強さ、変動の大きさを変更します。後者はシーンを通り抜ける突風を 1 回起こします。 |
| `wind.sample(position, time)` | ある場所と時刻の風速ベクトル（m/s）を返します。`tree.sampleWind` と `forest.sampleWind` は、それぞれ自身の風を返します。 |
| `windShader(wind)` | 同じ風の GLSL コード。独自のマテリアルで使えます。 |
| `exportTreeGlb(result, options)` | アニメーション付き `.glb` ファイルのバイト列を返します。オプションは `quality`、`sway`、`growth`、`year`、`variants`、`bones`、`bark` です。 |

## 品質レベル

三角形数と葉の枚数は、既定の樹齢 40 年のスズカケノキの値です。その他の列は上限を示します。

| 品質 | 三角形 | 葉 | 空中の葉 | 雪片 | 雨粒 | 映り込みのサイズ | 用途 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `mobile` | 76 万 | 25.9 万 | 1,000 | 2,600 | 2,200 | 320 px | スマートフォン |
| `low` | 150 万 | 43.2 万 | 3,500 | 6,500 | 5,500 | 448 px | タブレット、性能が控えめな GPU |
| `medium` | 280 万 | 77.8 万 | 6,800 | 13,000 | 12,000 | 640 px | デスクトップ（既定） |
| `high` | 850 万 | 156 万 | 12,000 | 24,000 | 22,000 | 1024 px | 静止画、クローズアップ、高性能 GPU |

`QUALITY_BUDGET[quality].shadowMap` で推奨シャドウマップサイズを取得できます。照明と影は自分で設定してください。

森には専用の上限があり、`FOREST_BUDGET` で確認できます。三角形数は視野内のすべての木のメッシュの合計で、影は含みません。

| 品質 | 三角形 | 異なる木の数 | くっきりした影の範囲 |
| --- | --- | --- | --- |
| `mobile` | 17 万 | 3 | 26 m |
| `low` | 42 万 | 4 | 37 m |
| `medium` | 120 万 | 5 | 48 m |
| `high` | 300 万 | 6 | 64 m |

## デモ

[ライブデモ](https://dodosann2024.github.io/canopyforge/)は小さな樹木エディターです。樹種プリセット、成長の再生、検索できるパラメーターパネル、風のタイムライン、四季、天気を備えています。画面は簡体字中国語で始まり、英語に切り替えられます。

- **Weather**（天気）パネルには、四季、一年の時点を選ぶスライダー、雨、雪があります。[`?panel=weather`](https://dodosann2024.github.io/canopyforge/?panel=weather) で直接開けます。
- 画面上部の **Forest**（森）スイッチで、50〜1,000 本の木と、フレームレート、三角形数、ドローコール数を表示できます。[`?forest=500`](https://dodosann2024.github.io/canopyforge/?forest=500) で直接開けます。
- **Touch**（触る）を選ぶとボールが現れ、ドラッグするか W、A、S、D キーで葉の中を動かせます。枝をクリックまたはタップすると押せます。ファイルメニューからアニメーション付き GLB を書き出せます。
- タッチ画面では、1 本指で回転、2 本指でズームと平行移動ができます。既定の品質は、スマートフォンが `mobile`、タブレットが `low`、その他の端末が `medium` です。`?quality=high` のように URL で指定することもできます。
- デモでは、設定を `.canopy` ファイルに保存したり、静止状態の木を GLB で書き出したりできます。どちらもデモの機能で、ライブラリの API には含まれません。

## 開発

```bash
git clone https://github.com/dodosann2024/canopyforge.git
cd canopyforge
npm install
npm run dev        # デモをローカルで起動
npm test           # テストを実行
npm run build      # ライブラリとデモをビルド
npm run pack:check # パッケージを空のプロジェクトに入れて確認
npm run examples:check # 現在のライブラリでサンプルをビルド
npm --prefix website ci && npm run docs:dev # ドキュメントサイトをローカルで起動
```

Node.js 22 以降を使用してください。`main` にプッシュするたびに、デモとドキュメントが GitHub Pages へデプロイされます。

`node scripts/previews.mjs` を実行すると、`docs/preview` の画像を再生成できます。Chrome、ffmpeg、`playwright-core` が必要です。リリース手順は [docs/publishing.md](docs/publishing.md)（英語）を参照してください。

## ライセンス

[MIT](LICENSE)。同梱の樹皮テクスチャは Poly Haven（CC0）のものです。葉のテクスチャはコードで生成しています。詳細は [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) を参照してください。
