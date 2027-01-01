# 四季与天气

两者在使用之前都处于关闭状态。

## 一年的变化

```js
tree.setYear(0.82); // 停在某个时刻：0 为 1 月 1 日，0.82 为十月下旬
tree.playYear(60); // 或让每分钟过完一年
tree.pauseYear();
tree.setYear(null); // 恢复普通的夏季
```

![叶子的一年](../../../docs/preview/year.webp)

| 一年中的时刻 | 变化 |
| --- | --- |
| 0.28 | 樱花盛开 |
| 0.68 | 第一批叶子开始变色 |
| 0.79 | 枫树最红 |
| 0.94 | 大多数落叶树已经光秃 |

森林也有相同的方法，其中每棵树会早几天或晚几天。松树、云杉、棕榈、黄杨和世界树保持常绿。`yearDate(time)` 把一年中的时刻换算为月和日。

如果只需要秋色而不需要日历，请使用 `tree.setSeason(0..1)` 和 `tree.setLeafFall({ enabled: true })`。设置了一年中的时刻之后，这两者无效。

## 雨和雪

```js
import { createWeather } from "canopyforge";

const weather = createWeather({ quality: "medium" });
scene.add(weather.object);
weather.add(tree); // 也可以是森林
weather.addGround(ground.material); // 可选：地面水洼和积雪
weather.set({ rain: 0.8 });
weather.set({ rain: 0, snow: 0.8, temperature: -3 });

// 在动画循环中：
weather.update(dt, camera); // 在树之前
tree.update(dt);
weather.renderReflections(renderer, scene, camera); // 可选：让水洼倒映场景
renderer.render(scene, camera);
```

[在 StackBlitz 中打开天气示例](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/weather-seasons?file=main.js)

![积雪逐渐增多，随后被阵风抖落](../../../docs/preview/snow.webp)

- 所有变化都是渐进的。用 `pace` 加快，或用 `weather.reset({ snowCover: 0.8 })` 直接跳转。
- 气温高于冰点时雪会融化。`seasonTemperature(time)` 和 `seasonWeather(time)` 返回适合一年中某个时刻的数值。
- 地面应平整并位于高度 0，任何受光照的内置材质都可以使用。`weather.removeGround(material)` 可恢复干燥的外观。

## 光照与天空

本库不会改动你的光源和背景。可以用 `weather.state` 让场景跟随天气，并通过 `weather.light` 告诉天气你的天空颜色：

```js
const { overcast } = weather.state; // 0..1
sun.intensity = 3 * (1 - 0.85 * overcast);
scene.background.lerpColors(blue, grey, overcast);
weather.light.low.copy(scene.background); // 水洼、雨和雪花的颜色
```
