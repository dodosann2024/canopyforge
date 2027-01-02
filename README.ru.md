[English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Español](README.es.md) | [Русский](README.ru.md)

# CanopyForge

[![npm](https://img.shields.io/npm/v/canopyforge)](https://www.npmjs.com/package/canopyforge)

Процедурные деревья для Three.js: растут год за годом, гнутся на ветру и встречают смену сезонов, снег и дождь.

![Одно дерево весной, летом, осенью и зимой](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/hero.jpg)

**[Открыть онлайн-демо](https://dodosann2024.github.io/canopyforge/)** · **[Документация (на английском)](https://dodosann2024.github.io/canopyforge/docs/)**

CanopyForge — это библиотека JavaScript с лицензией MIT. Она моделирует рост дерева и выводит результат как обычный объект Three.js, который можно добавить в свою сцену. Моделирование роста работает и без рендерера, например в воркере или в Node.js. Редактор в этом репозитории — демо, построенное на основе библиотеки.

## Возможности

- **Рост.** Почки конкурируют за свет, затенённые ветви отмирают, древесина утолщается с каждым годом. Одинаковые параметры и начальное значение (`seed`) всегда дают одно и то же дерево. Есть готовые наборы параметров для 16 видов: от дуба и клёна до вишни, пальмы, ели и кустарников.
- **Ветер.** Ствол и ветви раскачиваются на пружинах, тонкие веточки изгибаются дугой, а каждый лист трепещет вокруг своего черешка. Можно задать постоянный ветер или воспроизвести временную шкалу с порывами.
- **Времена года и жизнь листа.** У каждого листа свои сроки: он появляется из почки, раскрывается, растёт, желтеет, становится оранжевым или красным, засыхает и опадает. Можно остановить любой момент года или запустить весь год. Вечнозелёные виды остаются зелёными.
- **Листопад.** Листья отрываются там, где росли, кружатся, летят по ветру и ложатся на землю. Сильные порывы срывают их раньше срока.
- **Снег.** Хлопья сносит ветром. Снег копится на ветвях и пригибает их, пока его не стряхнёт порыв. На земле он образует слой настоящей толщины и постепенно тает.
- **Дождь и лужи.** От мороси до ливня: дождь делает кору, листья и почву темнее. Лужи собираются в низинах, отражают дерево и небо, покрываются рябью и затем высыхают.
- **Леса.** Сотни деревьев в одной сцене, нарисованные на основе нескольких выращенных. Ближние деревья — это сетки с несколькими уровнями детализации, дальние — плоские изображения, а ветер, времена года и погода действуют на все.
- **Взаимодействие в играх.** Персонажи, мячи и любые движущиеся сферы и капсулы раздвигают ветки и листья, а дерево пружинит обратно. Один ветер может управлять деревьями, травой, частицами и физикой.
- **Экспорт анимированного GLB.** Сохраните дерево для Unity, Godot или Blender с костями, циклом ветра, ростом и четырьмя временами года.
- **Уровни качества.** `mobile`, `low`, `medium` и `high` меняют детальность отрисовки, но не форму дерева.
- **Мобильные устройства.** Уровень `mobile` рассчитан на телефоны, а у демо есть отдельный сенсорный интерфейс для телефонов и планшетов.
- **TypeScript и React.** Все типы и параметры объявлены и описаны. Компоненты для React Three Fiber подключаются отдельно, если они нужны.

## Галерея

Все изображения получены с помощью библиотеки и демо из этого репозитория. Анимации ускорены или сокращены.

| Рост | Ветер |
| --- | --- |
| ![Рост](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/growth.webp) | ![Ветер](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/wind.webp) |
| **Год из жизни листвы** | **Осенний листопад** |
| ![Год из жизни листвы](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/year.webp) | ![Осенний листопад](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/leaves.webp) |
| **Снег накапливается, затем его стряхивает порыв** | **Дождь, лужи и высыхание** |
| ![Снег накапливается, затем его стряхивает порыв](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/snow.webp) | ![Дождь, лужи и высыхание](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/rain.webp) |

| Платан, 40 лет | Вид скелета | Буря, 30 м/с |
| --- | --- | --- |
| ![Платан, 40 лет](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/mature.jpg) | ![Вид скелета](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/skeleton.jpg) | ![Буря, 30 м/с](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/storm.jpg) |
| **Раскрываются почки** | **Октябрь** | **Снег на ветвях и земле** |
| ![Раскрываются почки](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/buds.jpg) | ![Октябрь](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/october.jpg) | ![Снег на ветвях и земле](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/winter.jpg) |
| **Ливень** | **Отражение дерева в луже** | **Демо на компьютере** |
| ![Ливень](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/downpour.jpg) | ![Отражение дерева в луже](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/puddles.jpg) | ![Демо на компьютере](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/editor.jpg) |

Демо на экране размером с телефон:

<p>
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone.jpg" width="260" alt="Демо на телефоне">
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone-weather.jpg" width="260" alt="Панель погоды на телефоне">
</p>

## Установка

```bash
npm install canopyforge three
```

Можно также установить последнюю версию `main` с GitHub; в этом случае библиотека собирается во время установки:

```bash
npm install github:dodosann2024/canopyforge three
```

`three` — peer-зависимость (peer dependency) версии 0.160 или новее; при разработке используется 0.188. Пакет поставляется только в формате ESM и содержит объявления типов TypeScript.

Эта страница описывает версию 0.2.0. Если на значке вверху всё ещё указана более старая версия, установите библиотеку с GitHub. Что добавлено в каждой версии, перечислено в [журнале изменений](CHANGELOG.md) (на английском).

## Быстрый старт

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
tree.setWind({ direction: [1, 0, 0.25], strength: 8 }); // скорость ветра, м/с
tree.playGrowth(8); // лет в секунду
scene.add(tree.object);

let last = 0;
renderer.setAnimationLoop((ms) => {
  const time = ms / 1000;
  tree.update(time - last, time);
  last = time;
  renderer.render(scene, camera);
});
```

`tree.object` — это `THREE.Group`, поэтому его можно перемещать, вращать и масштабировать. В одной сцене может быть несколько деревьев, у каждого свой ветер и своя листва. Когда дерево больше не нужно, вызовите `tree.dispose()`.

### Времена года и погода

Обе возможности выключены, пока вы их не используете. Продолжение примера выше:

```js
import { createWeather } from "canopyforge";

tree.playYear(60); // один год за минуту
tree.setYear(0.82); // или остановить момент: 0 — 1 января, 0.82 — конец октября

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200),
  new THREE.MeshStandardMaterial({ color: 0x6b6152 }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const weather = createWeather({ quality: "medium" });
scene.add(weather.object);
weather.add(tree);
weather.addGround(ground.material); // необязательно: лужи и снег на земле
weather.set({ rain: 0.8 }); // или { snow: 0.8, temperature: -3 }

// В цикле анимации:
weather.update(dt, camera);
tree.update(dt, time);
weather.renderReflections(renderer, scene, camera); // необязательно: лужи отражают сцену
renderer.render(scene, camera);
```

### Виды деревьев

![Готовые виды деревьев](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/species.jpg)

Шестнадцать готовых наборов работают и в `createTree`, и в `createForest` — с ветром, временами года, снегом и на всех уровнях детализации:

```js
const cherry = createTree({ species: "cherry", quality: "medium" });
scene.add(cherry.object);
cherry.setYear(0.28); // в полном цвету, около 13 апреля
```

| `species` | Дерево | Особенности |
| --- | --- | --- |
| `"cherry"` | Вишня | Розовые цветы в апреле, раньше листьев, затем облетающие лепестки. Осенью оранжевая. |
| `"maple"` | Клён | Широкая густая крона. Яркие оранжевые и красные тона в октябре, `setYear(0.79)`. |
| `"silverBirch"` | Берёза повислая | Стройная, с белой корой и тонкими веточками. Осенью жёлтая. |
| `"weepingWillow"` | Плакучая ива | Длинные побеги свисают почти до земли и качаются на ветру. |
| `"spruce"` | Ель | Хвойное дерево с конической кроной до самой земли. Вечнозелёная. |
| `"palm"` | Пальма | Один голый ствол с кроной из крупных перистых листьев. Вечнозелёная. |
| `"shrub"` | Кустарник | Негустой куст высотой около 2 м. Зимой сбрасывает листья. |
| `"boxwood"` | Самшит | Низкий густой куст высотой около 1 м. Вечнозелёный. |
| `"grandSakura"` | Большая сакура | Монументальная старая вишня высотой 18 м и шириной 37 м. Длинные тёмные ветви стелются низко над землёй под ровным куполом цветов. |
| `"ancientSakura"` | Древняя сакура | Намеренно асимметричная старая вишня: с одной стороны высокий круглый купол, с другой длинное низкое крыло из цветов. |
| `"worldTree"` | Мировое древо | Гигант высотой 44 м и шириной 90 м с ребристым стволом, досковидными корнями и лианами, которые качаются на ветру. Вечнозелёное. |
| `"sycamore"`, `"oak"`, `"pine"`, `"birch"`, `"willow"` | Платан, дуб, сосна, берёза, ива | Пять самых первых наборов. У этих берёзы и ивы кроны широкие; для классических форм, стройной и плакучей, берите `silverBirch` и `weepingWillow`. |

Некоторые виды, например ель и пальма, растут по собственным правилам и не учитывают часть параметров. Какие из них действуют, подскажет `paramApplies(species, key)`.

Трём гигантам нужно место: отодвиньте камеру подальше, а для мирового древа задайте `camera.far` в несколько сотен метров. При одинаковом качестве треугольников у них меньше, чем у платана.

### Леса

![Лес из 500 деревьев](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/forest.jpg)

`createForest` выращивает несколько разных деревьев и рисует каждое много раз — со своим размером, поворотом, оттенком и покачиванием. Продолжение примеров выше:

```js
import { createForest } from "canopyforge";

const forest = createForest({
  count: 500,
  area: 210, // сторона квадрата в метрах; можно также [ширина, глубина] или { radius }
  species: [{ species: "sycamore", weight: 3 }, "birch", "pine"],
  quality: "medium",
});
scene.add(forest.object);
forest.setYear(0.8); // необязательно
weather.add(forest); // необязательно

// В цикле анимации, после перемещения камеры:
forest.aimShadow(sun, camera); // необязательно: чёткие тени рядом с камерой
forest.update(dt, camera, time);
```

Детализация снижается с расстоянием, а число треугольников не превышает заданного предела, поэтому 1000 деревьев рисуются примерно с теми же затратами, что и 200. Выращивание занимает несколько секунд. Чтобы страница не зависала, вырастите в воркерах деревья из списка `forestTrees(options, quality)` и передайте результаты в `createForest` через `results` в том же порядке.

### Персонажи и игровой ветер

![Мяч катится сквозь куст, и ветки смыкаются за ним](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/contact.webp)

Передайте дереву или лесу тела, которые должны их касаться, и задайте один ветер на всю сцену:

```js
import { createWind } from "canopyforge";

const player = { start: new THREE.Vector3(0, 0.35, 0), end: new THREE.Vector3(0, 1.45, 0), radius: 0.35 }; // перемещает ваша игра
const ball = { center: mesh.position, radius: 0.4 }; // следует за сеткой
forest.addColliders([player, ball]);
tree.push([0, 2, 0.5], [0, 0, -40]); // удар: место и импульс в Н·с

const wind = createWind({ direction: [1, 0, 0.3], strength: 5, gustiness: 0.4 });
tree.setWind(wind);
forest.setWind(wind);
wind.gust({ peak: 18, length: 3 }); // в любой момент

// В цикле анимации:
wind.update(dt); // перед обновлением деревьев
const { x, z } = wind.sample(mesh.position); // ветер в этой точке, м/с
```

Кусты и тонкие веточки поддаются сразу, толстые ветви держатся. `wind.sample` возвращает те же порывы и завихрения, которые гнут деревья в этом месте, сейчас или через несколько секунд. `windShader(wind)` делает то же в шейдере, для травы и флагов. В лесу реагируют только деревья, которые достаточно близки, чтобы рисоваться сетками. Персонажа ничто не останавливает: поручите это физическому движку. В React используйте `<Collider>` и `useWind`. Подробности — в [руководстве по взаимодействию](https://dodosann2024.github.io/canopyforge/docs/guide/interaction) (на английском).

### Unity, Godot и Blender

![Один и тот же клён, экспортированный для каждого времени года, в Godot](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/godot.jpg)

`canopyforge/glb` записывает в один файл дерево со скелетом и анимационными клипами:

```js
import { exportTreeGlb, SEASONS } from "canopyforge/glb";

const file = await exportTreeGlb(tree.result, { growth: true, variants: SEASONS }); // Sway, Grow и четыре времени года
```

Клип ветра `Sway` повторяется без стыка, а `Grow` показывает рост от саженца до полного размера. Времена года хранятся как варианты материалов. Godot их не читает, поэтому для него экспортируйте по файлу на каждое время года: `year: SEASONS.autumn`. Файлы проходят валидатор glTF от Khronos и проверены в Three.js, Godot 4.8 и Blender 5.2, но не в самом Unity. Импорт в каждую программу описан в [руководстве по экспорту](https://dodosann2024.github.io/canopyforge/docs/guide/export) (на английском).

### React Three Fiber

В `canopyforge/r3f` есть компоненты для React Three Fiber 8 и 9. Они сами обновляются и освобождают ресурсы:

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

React и Fiber — необязательные peer-зависимости, основная библиотека их не использует. Есть и хуки `useTree`, `useForest` и `useWeather`. Подробности — в [руководстве по React](https://dodosann2024.github.io/canopyforge/docs/guide/react) (на английском).

### Примеры

Небольшие проекты, которые запускаются прямо в браузере. Измените код и посмотрите на результат:

| Пример | Что показывает | Открыть |
| --- | --- | --- |
| Одно дерево | Виды, ветер, воспроизведение роста | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/basic-tree?file=main.js) · [Исходный код](examples/basic-tree) |
| Лес | Смешанные виды, момент года, тени | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/forest?file=main.js) · [Исходный код](examples/forest) |
| Времена года и погода | Смена времён года, дождь, лужи, снег | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/weather-seasons?file=main.js) · [Исходный код](examples/weather-seasons) |
| Персонажи и ветер | Персонаж в кустах, трава и семена на одном ветру, порывы | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/interaction?file=main.js) · [Исходный код](examples/interaction) |
| Анимированный GLB | Экспорт, времена года, рост, скачивание | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/animated-glb?file=main.js) · [Исходный код](examples/animated-glb) |
| React Three Fiber | Дерево, лес и погода в виде компонентов | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/react-three-fiber?file=App.jsx) · [Исходный код](examples/react-three-fiber) |

Если StackBlitz завис на «Cloning repo from GitHub», перезагрузите страницу.

### Только моделирование

```js
import { growTree, defaultParams } from "canopyforge/core";

const result = growTree({ ...defaultParams("oak"), age: 25, seed: 7 });
console.log(result.height, result.nodeCount);
```

`canopyforge/core` не импортирует Three.js.

## API

В [справочнике API](https://dodosann2024.github.io/canopyforge/docs/api/tree) (на английском) описаны все типы, параметры и методы. Ниже — самые нужные вызовы.

### Рост

| Вызов | Что делает |
| --- | --- |
| `growTree(params)` | Выращивает дерево. Возвращает скелет ветвей, облиственные побеги, высоту по годам и габариты в плоских типизированных массивах. |
| `sampleGrowth(result, year)` | Положения узлов, радиусы и высота в любой момент роста. `year` может быть дробным. |
| `defaultParams(species)` | Набор параметров для вида. Все виды перечислены в `SPECIES_IDS`. |
| `paramApplies(species, key)` | Сообщает, влияет ли параметр роста на данный вид. |

Модель роста — расширенная модель Борхерта — Хонды по работе Palubicki и др. (2009). Форма кроны, скопления листвы и голые внутренние ветви возникают из конкуренции за свет, а не из заданного контура.

### Дерево

| Вызов | Что делает |
| --- | --- |
| `createTree(options)` | Выращивает дерево и возвращает `Tree`. Принимает `species`, `quality`, `bark` и любые параметры роста, например `age` или `seed`. |
| `Tree.fromResult(result, options)` | Создаёт `Tree` из результата, полученного в другом месте, например в воркере. |
| `tree.object` | Объект `THREE.Group`, который нужно добавить в сцену. |
| `tree.update(dt, time)` | Обновляет рост, ветер и движение листьев. Вызывайте один раз за кадр, время — в секундах. |
| `tree.playGrowth(yearsPerSecond)`<br>`tree.setGrowthTime(year)` | Воспроизводит рост с начала или показывает дерево в заданном возрасте. |
| `tree.setWind({ direction, strength, curve, time, enabled })` | Задаёт направление ветра и постоянную скорость в м/с или воспроизводит кривую порывов. `defaultWindClip()` возвращает пример такой кривой. |
| `tree.setSeason(0..1)`<br>`tree.setLeafFall({ enabled, mode, rate, gustThreshold })` | Простая осень без календаря: окрашивает листья и управляет их опаданием. `mode` — `"occasional"` (изредка) или `"autumn"` (осенний листопад). |
| `tree.regrowFoliage()`<br>`tree.defoliateToSeason()` | Возвращает все листья или сразу сбрасывает столько, сколько соответствует текущему сезону. |
| `tree.setDisplay("leafy" \| "skeleton")` | Показывает дерево с листвой или только скелет. |
| `tree.nodePositions()`<br>`tree.getStats()` | Положения ветвей с учётом текущего изгиба на ветру; возраст, высота, число треугольников и листьев. |
| `tree.ready` | Promise, который выполняется после загрузки изображений коры. Дерево можно рисовать и до этого. |
| `tree.releasePlayback()` | Освобождает память, нужную только для воспроизведения роста. Более ранний возраст показать уже нельзя. |
| `tree.dispose()` | Освобождает геометрию, материалы и текстуры. |

### Времена года

| Вызов | Что делает |
| --- | --- |
| `tree.setYear(0..1)` | Показывает дерево в заданный момент года. `null` выключает режим и возвращает летнюю листву. |
| `tree.playYear(seconds, { from, loop })`<br>`tree.pauseYear()` | Запускает год или ставит его на паузу. `seconds` — длительность одного года. |
| `tree.getYear()`<br>`tree.isYearPlaying` | Текущий момент года и признак воспроизведения. |
| `seasonWeather(time)`<br>`seasonTemperature(time)` | Типичные для этого момента года дождь, снег и ветер, а также температура в °C. |

Пока задан момент года, `setSeason` и `setLeafFall` не действуют.

### Погода

| Вызов | Что делает |
| --- | --- |
| `createWeather({ quality, rain, snow, temperature, pace })` | Возвращает `Weather`. Добавьте `weather.object` в сцену. |
| `weather.add(tree)`<br>`weather.remove(tree)` | Включает действие погоды на дерево или отключает его. |
| `weather.addGround(material)`<br>`weather.removeGround(material)` | Позволяет стандартному материалу Three.js намокать, собирать лужи и покрываться снегом. Земля должна быть ровной и лежать на высоте 0. `weather.removeGround(material)` возвращает ему сухой вид. |
| `weather.set({ rain, snow, temperature, pace })` | Дождь и снег от 0 до 1. `temperature` в °C управляет таянием, `pace` ускоряет все изменения. |
| `weather.update(dt, camera)` | Обновляет погоду. Вызывайте до `tree.update`. |
| `weather.renderReflections(renderer, scene, camera)` | Рисует отражения в лужах. Вызывайте непосредственно перед отрисовкой сцены. Без этого в лужах видны небо и приблизительные силуэты деревьев. |
| `weather.state`<br>`weather.light` | Текущие дождь, снег, влажность, лужи и снежный покров; цвета неба для отражений и хлопьев. |
| `weather.reset(state)` | Сразу переходит к состоянию, например `{ snowCover: 0.8 }`. |
| `weather.setQuality(quality)`<br>`weather.dispose()` | Меняет количество хлопьев и капель; освобождает все ресурсы. |

Погода меняется постепенно и отключается сама, когда всё высохло и прояснилось. Она не меняет освещение и фон сцены; чтобы приглушить их, используйте `weather.state`.

### Лес

| Вызов | Что делает |
| --- | --- |
| `createForest(options)` | Возвращает `Forest`. Принимает `count`, `area`, `spacing`, `species`, `variants`, `scale`, `seed`, `quality`, `height(x, z)` для неровной земли, `keep(x, z)` и `clearings` для дорожек и полян, `placements` для точных позиций и `results`. Элемент `species` может также задавать `age`, `variants`, `scale` и `params`. |
| `forest.object`<br>`forest.update(dt, camera, time)` | `THREE.Group`, который нужно добавить в сцену. `update` отсекает невидимые деревья, выбирает детализацию и обновляет ветер и времена года. Вызывайте один раз за кадр. |
| `forest.scatter(options)` | Расставляет деревья заново, например с другим количеством или площадью. Ничего не выращивается, поэтому это быстро. |
| `forest.setWind(options)`<br>`forest.setSeason(0..1)`<br>`forest.setYear(0..1)`<br>`forest.playYear(seconds, { from, loop })` | Работают так же, как у `Tree`. Порывы проходят по лесу волной, а каждое дерево на несколько дней опережает календарь или отстаёт от него. Листья опадают, только если задан момент года. |
| `forest.aimShadow(light, camera)` | Перемещает тень направленного источника света вслед за камерой. У дальних деревьев остаётся мягкая тень на земле. Вызывайте перед `update`. |
| `forest.prepare(renderer)` | Сразу рисует изображения для дальних деревьев, а не по одному за кадр в начале. |
| `forestTrees(options, quality)` | Деревья, которые нужно вырастить для этих параметров, в виде `{ params }`. Есть и в `canopyforge/core`. |
| `forest.getStats()`<br>`forest.dispose()` | Видимые деревья, сетки, изображения, треугольники и вызовы отрисовки; освобождает все ресурсы. |

`weather.add(forest)` работает так же, как для одного дерева; земля должна быть ровной и находиться на высоте 0.

### Взаимодействие и экспорт

| Вызов | Что делает |
| --- | --- |
| `tree.addColliders(list)`<br>`tree.removeColliders(list)` | Сферы `{ center, radius }` и капсулы `{ start, end, radius }`, которые раздвигают ветки и листья. Читаются при каждом `update`. Есть и у `Forest`. |
| `tree.push(point, impulse, radius)` | Отбрасывает всё, что находится рядом с точкой. `impulse` задаётся в ньютон-секундах. Есть и у `Forest`. |
| `createWind({ direction, strength, gustiness, curve })` | Один ветер на всю сцену. Передайте его в `setWind` и вызывайте `wind.update(dt)` до обновления деревьев. |
| `wind.set(options)`<br>`wind.gust({ peak, length, delay })` | Меняет направление, силу и порывистость; посылает через сцену один порыв. |
| `wind.sample(position, time)` | Вектор скорости ветра в м/с в заданном месте и в заданный момент. `tree.sampleWind` и `forest.sampleWind` делают то же для собственного ветра. |
| `windShader(wind)` | Тот же ветер в виде GLSL для ваших материалов. |
| `exportTreeGlb(result, options)` | Возвращает байты анимированного файла `.glb`. Параметры: `quality`, `sway`, `growth`, `year`, `variants`, `bones` и `bark`. |

## Уровни качества

Число треугольников и листьев указано для платана возрастом 40 лет, который создаётся по умолчанию. Остальные столбцы — верхние пределы.

| Качество | Треугольники | Листья | Листья в воздухе | Хлопья снега | Капли дождя | Размер отражения | Назначение |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `mobile` | 0,76 млн | 259 тыс. | 1000 | 2600 | 2200 | 320 px | Телефоны |
| `low` | 1,5 млн | 432 тыс. | 3500 | 6500 | 5500 | 448 px | Планшеты и слабые GPU |
| `medium` | 2,8 млн | 778 тыс. | 6800 | 13 000 | 12 000 | 640 px | Компьютеры (по умолчанию) |
| `high` | 8,5 млн | 1,56 млн | 12 000 | 24 000 | 22 000 | 1024 px | Статичные кадры, крупные планы, мощные GPU |

`QUALITY_BUDGET[quality].shadowMap` подсказывает размер карты теней. Свет и тени библиотека за вас не настраивает.

У лесов свои пределы, они заданы в `FOREST_BUDGET`. Треугольники — это сумма по всем видимым сеткам деревьев без теней:

| Качество | Треугольники | Разные деревья | Дальность чётких теней |
| --- | --- | --- | --- |
| `mobile` | 170 тыс. | 3 | 26 м |
| `low` | 420 тыс. | 4 | 37 м |
| `medium` | 1,2 млн | 5 | 48 м |
| `high` | 3 млн | 6 | 64 м |

## Демо

[Онлайн-демо](https://dodosann2024.github.io/canopyforge/) — небольшой редактор деревьев: готовые виды деревьев, воспроизведение роста, панель параметров с поиском, временная шкала ветра, времена года и погода. Интерфейс открывается на упрощённом китайском, его можно переключить на английский.

- На панели **Weather** (погода) собраны четыре времени года, ползунок момента года, дождь и снег. Её можно открыть сразу: [`?panel=weather`](https://dodosann2024.github.io/canopyforge/?panel=weather).
- **Forest** (лес) — переключатель над изображением: показывает от 50 до 1000 деревьев, частоту кадров, число треугольников и вызовов отрисовки. Открыть сразу: [`?forest=500`](https://dodosann2024.github.io/canopyforge/?forest=500).
- **Touch** (касание) добавляет мяч: его можно перетаскивать или водить сквозь листву клавишами W, A, S и D. Щелчок или касание толкает ветку. Анимированный GLB экспортируется из меню файла.
- На сенсорном экране один палец вращает вид, два — масштабируют и сдвигают его. Телефоны начинают с уровня `mobile`, планшеты — с `low`, остальные устройства — с `medium`. Чтобы выбрать другой уровень, добавьте к адресу, например, `?quality=high`.
- Демо сохраняет настройки в файлы `.canopy` и экспортирует дерево в состоянии покоя в GLB. Обе функции относятся к демо и не входят в API библиотеки.

## Разработка

```bash
git clone https://github.com/dodosann2024/canopyforge.git
cd canopyforge
npm install
npm run dev        # запустить демо локально
npm test           # запустить тесты
npm run build      # собрать библиотеку и демо
npm run pack:check # установить собранный пакет в пустой проект
npm run examples:check # собрать примеры с текущей библиотекой
npm --prefix website ci && npm run docs:dev # запустить сайт документации локально
```

Используйте Node.js 22 или новее. При каждом push в `main` демо и документация разворачиваются на GitHub Pages.

`node scripts/previews.mjs` заново создаёт изображения в `docs/preview`. Нужны Chrome, ffmpeg и `playwright-core`. Порядок выпуска описан в [docs/publishing.md](docs/publishing.md) (на английском).

## Лицензия

[MIT](LICENSE). Текстура коры в составе пакета взята с Poly Haven (CC0). Текстуры листьев создаются кодом. См. [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
