[English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Español](README.es.md) | [Русский](README.ru.md)

# CanopyForge

[![npm](https://img.shields.io/npm/v/canopyforge)](https://www.npmjs.com/package/canopyforge)

해마다 자라고, 바람에 휘고, 사계절과 눈비를 겪는 Three.js용 절차적 나무.

![한 그루 나무의 봄, 여름, 가을, 겨울](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/hero.jpg)

**[라이브 데모 열기](https://dodosann2024.github.io/canopyforge/)** · **[문서(영어)](https://dodosann2024.github.io/canopyforge/docs/)**

CanopyForge는 MIT 라이선스로 배포되는 JavaScript 라이브러리입니다. 나무가 자라는 과정을 시뮬레이션한 뒤 그 결과를 일반 Three.js 객체로 그려 주므로, 여러분의 장면에 바로 추가할 수 있습니다. 성장 시뮬레이션은 Worker나 Node.js처럼 렌더러가 없는 환경에서도 따로 실행할 수 있습니다. 이 저장소에 있는 편집기는 라이브러리로 만든 데모입니다.

## 주요 기능

- **성장.** 싹눈은 빛을 두고 경쟁하고, 그늘진 가지는 말라 떨어지며, 줄기와 가지는 해마다 굵어집니다. 시드와 매개변수가 같으면 언제나 똑같은 나무가 만들어집니다. 참나무와 단풍나무부터 벚나무, 야자나무, 가문비나무, 관목까지 16가지 프리셋을 제공합니다.
- **바람.** 줄기와 큰 가지, 작은 가지는 스프링으로 흔들리고, 잔가지는 호를 그리며 휘고, 잎은 저마다 잎자루를 축으로 팔랑입니다. 일정한 바람을 설정하거나 여러 돌풍으로 이루어진 타임라인을 재생할 수 있습니다.
- **사계절과 잎의 일생.** 잎마다 고유한 시기가 있어 싹트고, 펼쳐지고, 자라고, 노랑·주황·빨강으로 물든 뒤 말라서 떨어집니다. 한 해의 어느 시점에든 멈춰 둘 수 있고, 한 해를 통째로 재생할 수도 있습니다. 상록수는 일 년 내내 푸릅니다.
- **낙엽.** 잎은 달려 있던 자리에서 떨어져 바람에 나부끼며 흘러가다 땅에 내려앉습니다. 강한 돌풍이 불면 더 일찍 떨어집니다.
- **눈.** 눈송이는 바람을 따라 흩날립니다. 가지에 쌓인 눈은 돌풍에 떨어질 때까지 가지를 짓누르고, 땅에 쌓인 눈은 실제로 두께를 이루었다가 천천히 녹습니다.
- **비와 물웅덩이.** 이슬비부터 폭우까지 조절할 수 있습니다. 비가 오면 나무껍질과 잎, 흙이 짙어지고 움푹한 곳에 물웅덩이가 생깁니다. 물웅덩이는 나무와 하늘을 비추고 잔물결이 일다가, 비가 그치면 말라 갑니다.
- **숲.** 자라난 나무 몇 그루를 바탕으로 한 장면에 수백 그루를 그립니다. 가까운 나무는 여러 단계의 디테일을 가진 메시이고 먼 나무는 평면 이미지이며, 바람과 계절, 날씨가 모든 나무에 적용됩니다.
- **게임 상호작용.** 캐릭터나 공처럼 움직이는 구와 캡슐이 가지와 잎을 밀어내고, 나무는 자연스럽게 되돌아옵니다. 나무, 풀, 파티클, 물리가 같은 바람을 함께 쓸 수 있습니다.
- **애니메이션 GLB 내보내기.** 본, 바람 루프, 성장, 사계절이 담긴 나무를 Unity, Godot, Blender용으로 저장합니다.
- **품질 단계.** `mobile`, `low`, `medium`, `high`는 그리는 세밀함만 바꾸며 나무의 모양은 바꾸지 않습니다.
- **모바일.** `mobile` 단계는 휴대전화용입니다. 데모에는 휴대전화와 태블릿 전용 터치 레이아웃이 있습니다.
- **TypeScript와 React.** 모든 타입과 옵션에 선언과 설명이 있습니다. React Three Fiber 컴포넌트는 필요할 때만 가져오면 됩니다.

## 갤러리

아래 이미지는 모두 이 저장소의 라이브러리와 데모로 그린 것입니다. 애니메이션은 빠르게 돌리거나 짧게 줄였습니다.

| 성장 | 바람 |
| --- | --- |
| ![성장](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/growth.webp) | ![바람](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/wind.webp) |
| **잎의 한 해** | **가을 낙엽** |
| ![잎의 한 해](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/year.webp) | ![가을 낙엽](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/leaves.webp) |
| **쌓이는 눈과 돌풍에 떨어지는 눈** | **비, 물웅덩이, 마르는 과정** |
| ![쌓이는 눈과 돌풍에 떨어지는 눈](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/snow.webp) | ![비, 물웅덩이, 마르는 과정](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/rain.webp) |

| 수령 40년 버즘나무 | 골격 보기 | 초속 30m 폭풍 |
| --- | --- | --- |
| ![수령 40년 버즘나무](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/mature.jpg) | ![골격 보기](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/skeleton.jpg) | ![초속 30m 폭풍](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/storm.jpg) |
| **움트는 새싹** | **10월** | **가지와 땅에 쌓인 눈** |
| ![움트는 새싹](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/buds.jpg) | ![10월](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/october.jpg) | ![가지와 땅에 쌓인 눈](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/winter.jpg) |
| **폭우** | **물웅덩이에 비친 나무** | **데스크톱 데모** |
| ![폭우](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/downpour.jpg) | ![물웅덩이에 비친 나무](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/puddles.jpg) | ![데스크톱 데모](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/editor.jpg) |

휴대전화 화면 크기로 본 데모:

<p>
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone.jpg" width="260" alt="휴대전화에서 본 데모">
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone-weather.jpg" width="260" alt="휴대전화의 날씨 패널">
</p>

## 설치

```bash
npm install canopyforge three
```

GitHub에서 최신 `main`을 설치할 수도 있습니다. 라이브러리는 설치 중에 자동으로 빌드됩니다.

```bash
npm install github:dodosann2024/canopyforge three
```

`three`는 피어 의존성(peer dependency)이며 0.160 이상이 필요합니다. 개발에는 0.188을 사용합니다. ESM 형식만 제공하며 TypeScript 타입 선언이 들어 있습니다.

이 페이지는 0.2.0 버전을 설명합니다. 맨 위 배지에 더 낮은 버전이 표시되면 GitHub에서 설치하세요. 버전별 변경 사항은 [변경 이력](CHANGELOG.md)(영어)에 있습니다.

## 빠른 시작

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
tree.setWind({ direction: [1, 0, 0.25], strength: 8 }); // 풍속(m/s)
tree.playGrowth(8); // 초당 성장 연수
scene.add(tree.object);

let last = 0;
renderer.setAnimationLoop((ms) => {
  const time = ms / 1000;
  tree.update(time - last, time);
  last = time;
  renderer.render(scene, camera);
});
```

`tree.object`는 `THREE.Group`이므로 옮기거나 돌리거나 크기를 바꿀 수 있습니다. 한 장면에 여러 그루를 둘 수 있고, 바람과 잎은 나무마다 따로 움직입니다. 더 이상 필요하지 않으면 `tree.dispose()`를 호출하세요.

### 사계절과 날씨

두 기능 모두 사용하기 전에는 꺼져 있습니다. 위 예제에 이어지는 코드입니다.

```js
import { createWeather } from "canopyforge";

tree.playYear(60); // 1분에 한 해 재생
tree.setYear(0.82); // 또는 한 시점에 고정: 0은 1월 1일, 0.82는 10월 하순

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200),
  new THREE.MeshStandardMaterial({ color: 0x6b6152 }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const weather = createWeather({ quality: "medium" });
scene.add(weather.object);
weather.add(tree);
weather.addGround(ground.material); // 선택 사항: 땅의 물웅덩이와 눈
weather.set({ rain: 0.8 }); // 또는 { snow: 0.8, temperature: -3 }

// 애니메이션 루프 안에서:
weather.update(dt, camera);
tree.update(dt, time);
weather.renderReflections(renderer, scene, camera); // 선택 사항: 물웅덩이에 장면 비추기
renderer.render(scene, camera);
```

### 수종

![수종 프리셋 모음](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/species.jpg)

16가지 프리셋은 `createTree`와 `createForest` 모두에서 쓸 수 있고, 바람, 사계절, 눈, 모든 디테일 단계를 지원합니다.

```js
const cherry = createTree({ species: "cherry", quality: "medium" });
scene.add(cherry.object);
cherry.setYear(0.28); // 만개, 4월 13일 무렵
```

| `species` | 나무 | 특징 |
| --- | --- | --- |
| `"cherry"` | 벚나무 | 4월에 잎보다 먼저 분홍색 꽃이 피고, 이어서 꽃잎이 흩날립니다. 가을에는 주황색으로 물듭니다. |
| `"maple"` | 단풍나무 | 넓고 빽빽한 수관. 10월(`setYear(0.79)`)에 선명한 주황색과 붉은색으로 물듭니다. |
| `"silverBirch"` | 은자작나무 | 하얀 껍질과 가는 잔가지를 지닌 날씬한 나무. 가을에는 노랗게 물듭니다. |
| `"weepingWillow"` | 수양버들 | 긴 가지가 땅 가까이 늘어져 바람에 흔들립니다. |
| `"spruce"` | 가문비나무 | 땅까지 내려오는 원뿔형 수관의 침엽수. 늘 푸릅니다. |
| `"palm"` | 야자나무 | 가지 없는 줄기 하나 끝에 깃꼴 큰 잎이 펼쳐집니다. 늘 푸릅니다. |
| `"shrub"` | 관목 | 높이 약 2m의 성긴 덤불. 겨울에는 잎이 집니다. |
| `"boxwood"` | 회양목 | 높이 약 1m의 낮고 빽빽한 덤불. 늘 푸릅니다. |
| `"grandSakura"` | 거대한 벚나무 | 높이 약 18m, 너비 약 37m의 웅장한 고목. 짙은 색의 긴 가지가 땅 가까이 사방으로 뻗고, 그 위를 고른 꽃 돔이 덮습니다. |
| `"ancientSakura"` | 비대칭 고목 벚나무 | 일부러 비대칭으로 만든 고목. 한쪽은 높고 둥근 꽃 수관, 반대쪽은 땅 가까이 멀리 뻗은 꽃가지입니다. |
| `"worldTree"` | 세계수 | 높이 약 44m, 너비 약 90m의 거목. 깊게 골이 진 줄기와 판근, 바람에 흔들리는 덩굴이 있습니다. 늘 푸릅니다. |
| `"sycamore"`, `"oak"`, `"pine"`, `"birch"`, `"willow"` | 버즘나무, 참나무, 소나무, 자작나무, 버드나무 | 가장 먼저 만든 다섯 가지입니다. 이 자작나무와 버드나무는 수관이 넓으므로, 날씬하거나 늘어지는 전형적인 모양이 필요하면 `silverBirch`와 `weepingWillow`를 쓰세요. |

가문비나무와 야자나무 같은 일부 수종은 고유한 규칙으로 자라며 일부 매개변수를 무시합니다. 어떤 매개변수가 효과가 있는지는 `paramApplies(species, key)`로 확인할 수 있습니다.

세 거목에는 넓은 공간이 필요합니다. 카메라를 충분히 멀리 두고, 세계수를 볼 때는 `camera.far`를 수백 m로 설정하세요. 삼각형 수는 같은 품질의 버즘나무보다 적습니다.

### 숲

![나무 500그루로 이루어진 숲](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/forest.jpg)

`createForest`는 서로 다른 나무 몇 그루를 키운 뒤 각각을 여러 번 그립니다. 나무마다 크기, 방향, 색조, 흔들림이 다릅니다. 위의 예제에 이어지는 코드입니다.

```js
import { createForest } from "canopyforge";

const forest = createForest({
  count: 500,
  area: 210, // 정사각형 한 변의 길이(미터). [너비, 깊이] 또는 { radius }도 가능
  species: [{ species: "sycamore", weight: 3 }, "birch", "pine"],
  quality: "medium",
});
scene.add(forest.object);
forest.setYear(0.8); // 선택 사항
weather.add(forest); // 선택 사항

// 애니메이션 루프에서 카메라를 움직인 뒤:
forest.aimShadow(sun, camera); // 선택 사항: 카메라 근처의 선명한 그림자
forest.update(dt, camera, time);
```

디테일은 거리에 따라 줄어들고 삼각형 수도 한도 안에서 유지되므로, 1,000그루를 그리는 비용은 200그루와 비슷합니다. 나무를 키우는 데는 몇 초가 걸립니다. 페이지가 멈추지 않게 하려면 `forestTrees(options, quality)`가 돌려주는 나무를 Worker에서 키운 다음, 같은 순서로 `results`에 담아 `createForest`에 전달하세요.

### 캐릭터와 게임 바람

![공이 덤불 속을 굴러가고 그 뒤로 가지와 잎이 다시 모이는 모습](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/contact.webp)

나무나 숲에 닿을 물체를 넘기고, 장면 전체가 바람 하나를 함께 쓰게 합니다.

```js
import { createWind } from "canopyforge";

const player = { start: new THREE.Vector3(0, 0.35, 0), end: new THREE.Vector3(0, 1.45, 0), radius: 0.35 }; // 게임에서 움직임
const ball = { center: mesh.position, radius: 0.4 }; // 메시를 따라감
forest.addColliders([player, ball]);
tree.push([0, 2, 0.5], [0, 0, -40]); // 타격: 위치와 충격량(N·s)

const wind = createWind({ direction: [1, 0, 0.3], strength: 5, gustiness: 0.4 });
tree.setWind(wind);
forest.setWind(wind);
wind.gust({ peak: 18, length: 3 }); // 언제든 호출 가능

// 애니메이션 루프에서:
wind.update(dt); // 나무보다 먼저
const { x, z } = wind.sample(mesh.position); // 그 자리의 바람(m/s)
```

덤불과 잔가지는 바로 비켜나고 굵은 가지는 버팁니다. `wind.sample`은 그 자리의 나무를 휘게 하는 것과 똑같은 돌풍과 소용돌이를 현재 또는 몇 초 뒤에 대해 반환합니다. `windShader(wind)`는 같은 바람을 셰이더에서 쓰게 해 주며 풀과 깃발에 알맞습니다. 숲에서는 메시로 그려질 만큼 가까운 나무만 반응합니다. 캐릭터를 막아 주지는 않으므로 그 부분은 물리 엔진에 맡기세요. React에서는 `<Collider>`와 `useWind`를 사용합니다. 자세한 내용은 [상호작용 가이드](https://dodosann2024.github.io/canopyforge/docs/guide/interaction)(영어)를 참고하세요.

### Unity, Godot, Blender

![계절마다 한 번씩 내보낸 같은 단풍나무를 Godot에서 본 모습](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/godot.jpg)

`canopyforge/glb`는 스켈레톤과 애니메이션 클립이 있는 나무를 파일 하나로 저장합니다.

```js
import { exportTreeGlb, SEASONS } from "canopyforge/glb";

const file = await exportTreeGlb(tree.result, { growth: true, variants: SEASONS }); // Sway, Grow, 사계절
```

바람 클립 `Sway`는 이음매 없이 반복되고, `Grow`는 묘목에서 다 자란 나무까지 이어집니다. 사계절은 머티리얼 변형(variant)으로 저장되는데 Godot는 이를 읽지 못하므로, Godot용으로는 `year: SEASONS.autumn`처럼 계절마다 파일을 하나씩 내보내세요. 파일은 Khronos glTF 검사기를 통과했고 Three.js, Godot 4.8, Blender 5.2에서 확인했지만 Unity에서는 직접 확인하지 못했습니다. 프로그램별로 가져오는 방법은 [내보내기 가이드](https://dodosann2024.github.io/canopyforge/docs/guide/export)(영어)에 있습니다.

### React Three Fiber

`canopyforge/r3f`에는 React Three Fiber 8과 9용 컴포넌트가 있습니다. 업데이트와 정리는 자동으로 이루어집니다.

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

React와 Fiber는 선택적 피어 의존성이며 코어 라이브러리는 이를 사용하지 않습니다. `useTree`, `useForest`, `useWeather` 훅도 있습니다. 자세한 내용은 [React 가이드](https://dodosann2024.github.io/canopyforge/docs/guide/react)(영어)를 참고하세요.

### 예제

브라우저에서 바로 실행되는 작은 프로젝트입니다. 코드를 고치고 결과를 확인해 보세요.

| 예제 | 내용 | 열기 |
| --- | --- | --- |
| 나무 한 그루 | 수종, 바람, 성장 재생 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/basic-tree?file=main.js) · [소스](examples/basic-tree) |
| 숲 | 여러 수종 섞기, 한 해의 시점, 그림자 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/forest?file=main.js) · [소스](examples/forest) |
| 사계절과 날씨 | 한 해 재생, 비, 물웅덩이, 눈 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/weather-seasons?file=main.js) · [소스](examples/weather-seasons) |
| 캐릭터와 바람 | 덤불 속 캐릭터, 같은 바람에 흔들리는 풀과 날리는 씨앗, 돌풍 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/interaction?file=main.js) · [소스](examples/interaction) |
| 애니메이션 GLB | 내보내기, 사계절, 성장, 다운로드 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/animated-glb?file=main.js) · [소스](examples/animated-glb) |
| React Three Fiber | 나무, 숲, 날씨를 컴포넌트로 사용 | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/react-three-fiber?file=App.jsx) · [소스](examples/react-three-fiber) |

StackBlitz가 "Cloning repo from GitHub"에서 멈추면 페이지를 새로 고치세요.

### 시뮬레이션만 실행

```js
import { growTree, defaultParams } from "canopyforge/core";

const result = growTree({ ...defaultParams("oak"), age: 25, seed: 7 });
console.log(result.height, result.nodeCount);
```

`canopyforge/core`는 Three.js를 가져오지 않습니다.

## API

모든 타입, 옵션, 메서드는 [API 레퍼런스](https://dodosann2024.github.io/canopyforge/docs/api/tree)(영어)에 있습니다. 아래는 가장 자주 쓰는 호출입니다.

### 성장

| 호출 | 설명 |
| --- | --- |
| `growTree(params)` | 나무를 키우고 가지 골격, 잎이 달린 가지 끝, 연도별 높이, 경계 범위를 평탄한 타입 배열로 반환합니다. |
| `sampleGrowth(result, year)` | 성장 과정 중 원하는 시점의 노드 위치, 반지름, 높이를 반환합니다. `year`는 소수도 됩니다. |
| `defaultParams(species)` | 수종의 프리셋을 반환합니다. 전체 수종은 `SPECIES_IDS`에 있습니다. |
| `paramApplies(species, key)` | 성장 매개변수가 해당 수종에 효과가 있는지 반환합니다. |

성장 모델은 Palubicki 등의 논문(2009)에 기반한 확장 Borchert-Honda 모델입니다. 수관의 모양, 잎 뭉치, 잎이 없는 안쪽 가지는 미리 정한 윤곽이 아니라 빛을 둘러싼 경쟁에서 나옵니다.

### 나무

| 호출 | 설명 |
| --- | --- |
| `createTree(options)` | 나무를 키워 `Tree`를 반환합니다. `species`, `quality`, `bark`와 `age`, `seed` 같은 모든 성장 매개변수를 받습니다. |
| `Tree.fromResult(result, options)` | Worker 등 다른 곳에서 얻은 성장 결과로 `Tree`를 만듭니다. |
| `tree.object` | 장면에 추가할 `THREE.Group`입니다. |
| `tree.update(dt, time)` | 성장, 바람, 잎의 움직임을 진행합니다. 프레임마다 한 번, 초 단위로 호출합니다. |
| `tree.playGrowth(yearsPerSecond)`<br>`tree.setGrowthTime(year)` | 성장을 처음부터 재생하거나 지정한 수령의 모습을 보여 줍니다. |
| `tree.setWind({ direction, strength, curve, time, enabled })` | 풍향과 일정한 풍속(m/s)을 설정하거나 돌풍 곡선을 재생합니다. `defaultWindClip()`은 예시 곡선을 반환합니다. |
| `tree.setSeason(0..1)`<br>`tree.setLeafFall({ enabled, mode, rate, gustThreshold })` | 달력 없이 쓰는 간단한 가을 효과입니다. 잎을 물들이고 떨어지는 방식을 조절합니다. `mode`는 `"occasional"`(이따금 떨어짐) 또는 `"autumn"`(가을 낙엽)입니다. |
| `tree.regrowFoliage()`<br>`tree.defoliateToSeason()` | 모든 잎을 되돌리거나, 현재 계절에 맞는 만큼 잎을 한 번에 떨어뜨립니다. |
| `tree.setDisplay("leafy" \| "skeleton")` | 잎이 달린 모습 또는 골격만 보여 줍니다. |
| `tree.nodePositions()`<br>`tree.getStats()` | 바람에 휜 가지의 현재 위치를 반환합니다. 두 번째 함수는 수령, 높이, 삼각형 수, 잎 수를 반환합니다. |
| `tree.ready` | 나무껍질 이미지를 모두 불러오면 이행되는 Promise입니다. 그 전에도 나무를 그릴 수 있습니다. |
| `tree.releasePlayback()` | 성장 재생에만 필요한 메모리를 해제합니다. 이후에는 더 어린 시절의 모습을 표시할 수 없습니다. |
| `tree.dispose()` | 지오메트리, 머티리얼, 텍스처를 해제합니다. |

### 사계절

| 호출 | 설명 |
| --- | --- |
| `tree.setYear(0..1)` | 한 해 중 특정 시점의 나무를 보여 줍니다. `null`을 넘기면 이 모드를 끄고 여름 잎으로 되돌립니다. |
| `tree.playYear(seconds, { from, loop })`<br>`tree.pauseYear()` | 한 해를 재생하거나 멈춥니다. `seconds`는 한 해의 재생 길이입니다. |
| `tree.getYear()`<br>`tree.isYearPlaying` | 현재 시점과 재생 여부입니다. |
| `seasonWeather(time)`<br>`seasonTemperature(time)` | 해당 시기의 일반적인 비, 눈, 바람 값과 기온(°C)을 반환합니다. |

한 해 중 시점을 설정해 둔 동안에는 `setSeason`과 `setLeafFall`이 적용되지 않습니다.

### 날씨

| 호출 | 설명 |
| --- | --- |
| `createWeather({ quality, rain, snow, temperature, pace })` | `Weather`를 반환합니다. `weather.object`를 장면에 추가하세요. |
| `weather.add(tree)`<br>`weather.remove(tree)` | 나무에 날씨를 적용하거나 적용을 해제합니다. |
| `weather.addGround(material)`<br>`weather.removeGround(material)` | 표준 Three.js 머티리얼이 젖고, 물이 고이고, 눈이 쌓이게 합니다. 땅은 평평하고 높이가 0이어야 합니다. `weather.removeGround(material)`는 마른 모습으로 되돌립니다. |
| `weather.set({ rain, snow, temperature, pace })` | 비와 눈은 0부터 1까지입니다. `temperature`(°C)는 눈 녹는 속도를 정하고, `pace`는 전체 변화를 빠르게 합니다. |
| `weather.update(dt, camera)` | 날씨를 진행합니다. `tree.update`보다 먼저 호출하세요. |
| `weather.renderReflections(renderer, scene, camera)` | 물웅덩이에 비친 모습을 그립니다. 장면을 그리기 직전에 호출하세요. 호출하지 않으면 하늘과 나무의 대략적인 윤곽만 비칩니다. |
| `weather.state`<br>`weather.light` | 현재의 비, 눈, 젖은 정도, 물웅덩이, 쌓인 눈 상태와, 반사와 눈송이에 쓰는 하늘색입니다. |
| `weather.reset(state)` | `{ snowCover: 0.8 }` 같은 상태로 바로 바꿉니다. |
| `weather.setQuality(quality)`<br>`weather.dispose()` | 그리는 눈송이와 빗방울 수를 바꿉니다. 두 번째 함수는 모든 자원을 해제합니다. |

날씨는 서서히 바뀌며, 모두 마르고 맑아지면 스스로 꺼집니다. 조명이나 배경은 바꾸지 않으므로, 어둡게 하려면 `weather.state`를 참고해 직접 조절하세요.

### 숲

| 호출 | 설명 |
| --- | --- |
| `createForest(options)` | `Forest`를 반환합니다. `count`, `area`, `spacing`, `species`, `variants`, `scale`, `seed`, `quality`를 받으며, 고르지 않은 땅에는 `height(x, z)`, 길과 빈터에는 `keep(x, z)`와 `clearings`, 정확한 위치에는 `placements`를 쓰고, `results`도 전달할 수 있습니다. `species`의 각 항목에는 `age`, `variants`, `scale`, `params`도 지정할 수 있습니다. |
| `forest.object`<br>`forest.update(dt, camera, time)` | 장면에 추가할 `THREE.Group`입니다. `update`는 시야 밖의 나무를 걸러 내고 디테일을 고르며 바람과 사계절을 진행합니다. 프레임마다 한 번 호출하세요. |
| `forest.scatter(options)` | 나무 수나 면적을 바꾸는 등 나무를 다시 배치합니다. 나무를 새로 키우지 않으므로 빠릅니다. |
| `forest.setWind(options)`<br>`forest.setSeason(0..1)`<br>`forest.setYear(0..1)`<br>`forest.playYear(seconds, { from, loop })` | `Tree`와 같은 방식으로 동작합니다. 돌풍은 숲을 차례로 지나가고, 나무마다 계절이 며칠씩 이르거나 늦습니다. 잎은 한 해 중의 시점을 설정한 동안에만 떨어집니다. |
| `forest.aimShadow(light, camera)` | 방향성 조명의 그림자가 카메라를 따라 움직이게 합니다. 더 먼 나무 아래에도 부드러운 그림자가 남습니다. `update` 전에 호출하세요. |
| `forest.prepare(renderer)` | 먼 나무에 쓸 이미지를 시작할 때 프레임마다 한 장씩 그리지 않고 바로 모두 그립니다. |
| `forestTrees(options, quality)` | 이 옵션에 필요한 나무를 `{ params }` 형태로 반환합니다. `canopyforge/core`에도 있습니다. |
| `forest.getStats()`<br>`forest.dispose()` | 시야 안의 나무, 메시, 이미지, 삼각형, 드로 콜 수를 반환합니다. 두 번째 함수는 모든 자원을 해제합니다. |

`weather.add(forest)`는 나무 한 그루일 때와 같은 방식으로 동작하며, 땅이 평평하고 높이가 0이어야 합니다.

### 상호작용과 내보내기

| 호출 | 설명 |
| --- | --- |
| `tree.addColliders(list)`<br>`tree.removeColliders(list)` | 가지와 잎을 밀어내는 구 `{ center, radius }`와 캡슐 `{ start, end, radius }`를 등록합니다. `update`마다 값을 읽습니다. `Forest`에도 있습니다. |
| `tree.push(point, impulse, radius)` | 한 지점 가까이에 있는 것을 모두 쳐 냅니다. `impulse`의 단위는 뉴턴초입니다. `Forest`에도 있습니다. |
| `createWind({ direction, strength, gustiness, curve })` | 장면 전체가 함께 쓰는 바람입니다. `setWind`에 넘기고, 나무보다 먼저 `wind.update(dt)`를 호출합니다. |
| `wind.set(options)`<br>`wind.gust({ peak, length, delay })` | 풍향, 세기, 변동 정도를 바꿉니다. 두 번째 함수는 장면을 지나가는 돌풍을 한 번 일으킵니다. |
| `wind.sample(position, time)` | 한 지점과 시각의 풍속 벡터(m/s)를 반환합니다. `tree.sampleWind`와 `forest.sampleWind`는 각자의 바람을 알려 줍니다. |
| `windShader(wind)` | 같은 바람의 GLSL 코드로, 직접 만든 머티리얼에 사용합니다. |
| `exportTreeGlb(result, options)` | 애니메이션 `.glb` 파일의 바이트를 반환합니다. 옵션은 `quality`, `sway`, `growth`, `year`, `variants`, `bones`, `bark`입니다. |

## 품질 단계

삼각형 수와 잎 수는 기본값인 수령 40년 버즘나무 기준입니다. 나머지 열은 상한값입니다.

| 품질 | 삼각형 | 잎 | 공중의 잎 | 눈송이 | 빗방울 | 반사 크기 | 용도 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `mobile` | 76만 | 25.9만 | 1,000 | 2,600 | 2,200 | 320 px | 휴대전화 |
| `low` | 150만 | 43.2만 | 3,500 | 6,500 | 5,500 | 448 px | 태블릿과 성능이 낮은 GPU |
| `medium` | 280만 | 77.8만 | 6,800 | 13,000 | 12,000 | 640 px | 데스크톱(기본값) |
| `high` | 850만 | 156만 | 12,000 | 24,000 | 22,000 | 1024 px | 정지 이미지, 클로즈업, 고성능 GPU |

`QUALITY_BUDGET[quality].shadowMap`은 권장 그림자 맵 크기를 알려 줍니다. 조명과 그림자는 직접 설정해야 합니다.

숲에는 별도의 한도가 있으며 `FOREST_BUDGET`에서 확인할 수 있습니다. 삼각형 수는 시야 안에 있는 모든 나무 메시의 합계이며 그림자는 제외합니다.

| 품질 | 삼각형 | 서로 다른 나무 | 선명한 그림자 범위 |
| --- | --- | --- | --- |
| `mobile` | 17만 | 3 | 26 m |
| `low` | 42만 | 4 | 37 m |
| `medium` | 120만 | 5 | 48 m |
| `high` | 300만 | 6 | 64 m |

## 데모

[라이브 데모](https://dodosann2024.github.io/canopyforge/)는 작은 나무 편집기입니다. 수종 프리셋, 성장 재생, 검색할 수 있는 매개변수 패널, 바람 타임라인, 사계절, 날씨를 갖추고 있습니다. 화면은 중국어 간체로 시작하며 영어로 바꿀 수 있습니다.

- **Weather**(날씨) 패널에는 사계절 버튼, 한 해의 시점을 고르는 슬라이더, 비, 눈이 있습니다. [`?panel=weather`](https://dodosann2024.github.io/canopyforge/?panel=weather)로 바로 열 수 있습니다.
- 화면 위쪽의 **Forest**(숲) 스위치를 누르면 나무 50~1,000그루와 프레임 속도, 삼각형 수, 드로 콜 수를 볼 수 있습니다. [`?forest=500`](https://dodosann2024.github.io/canopyforge/?forest=500)으로 바로 열 수 있습니다.
- **Touch**(만지기)를 켜면 공이 나타나며, 끌거나 W, A, S, D 키로 잎 사이를 지나가게 할 수 있습니다. 가지를 클릭하거나 탭하면 밀립니다. 파일 메뉴에서 애니메이션 GLB를 내보낼 수 있습니다.
- 터치 화면에서는 한 손가락으로 돌리고, 두 손가락으로 확대·축소하고 이동합니다. 기본 품질은 휴대전화가 `mobile`, 태블릿이 `low`, 그 밖의 기기가 `medium`입니다. `?quality=high`처럼 주소에 붙여 직접 지정할 수도 있습니다.
- 데모에서는 설정을 `.canopy` 파일로 저장하고, 정지 상태의 나무를 GLB로 내보낼 수 있습니다. 둘 다 데모의 기능이며 라이브러리 API에는 포함되지 않습니다.

## 개발

```bash
git clone https://github.com/dodosann2024/canopyforge.git
cd canopyforge
npm install
npm run dev        # 로컬에서 데모 실행
npm test           # 테스트 실행
npm run build      # 라이브러리와 데모 빌드
npm run pack:check # 패키지를 빈 프로젝트에 설치해 확인
npm run examples:check # 현재 라이브러리로 예제 빌드
npm --prefix website ci && npm run docs:dev # 로컬에서 문서 사이트 실행
```

Node.js 22 이상을 사용하세요. `main`에 푸시할 때마다 데모와 문서가 GitHub Pages에 배포됩니다.

`node scripts/previews.mjs`를 실행하면 `docs/preview`의 이미지를 다시 만듭니다. Chrome, ffmpeg, `playwright-core`가 필요합니다. 릴리스 절차는 [docs/publishing.md](docs/publishing.md)(영어)에 있습니다.

## 라이선스

[MIT](LICENSE). 함께 제공되는 나무껍질 텍스처는 Poly Haven(CC0)의 것입니다. 잎 텍스처는 코드로 생성합니다. 자세한 내용은 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)를 참고하세요.
