# Seasons and weather

Both are off until you use them.

## The year

```js
tree.setYear(0.82); // hold a moment: 0 is 1 January, 0.82 is late October
tree.playYear(60); // or let a year pass every minute
tree.pauseYear();
tree.setYear(null); // back to plain summer
```

![A year of leaves](../../docs/preview/year.webp)

| Time of year | What happens |
| --- | --- |
| 0.28 | Cherries are in full bloom |
| 0.68 | The first leaves turn |
| 0.79 | Maples are at their reddest |
| 0.94 | Most deciduous trees are bare |

The same calls work on a forest. There, each tree is a few days early or late. Pines, spruces, palms, boxwood and the world tree stay green. `yearDate(time)` turns a time of year into month and day.

For autumn colour without a calendar, use `tree.setSeason(0..1)` and `tree.setLeafFall({ enabled: true })`. Both have no effect while a time of year is set.

## Rain and snow

```js
import { createWeather } from "canopyforge";

const weather = createWeather({ quality: "medium" });
scene.add(weather.object);
weather.add(tree); // also takes a forest
weather.addGround(ground.material); // optional: puddles and lying snow
weather.set({ rain: 0.8 });
weather.set({ rain: 0, snow: 0.8, temperature: -3 });

// In the animation loop:
weather.update(dt, camera); // before the trees
tree.update(dt);
weather.renderReflections(renderer, scene, camera); // optional: puddles mirror the scene
renderer.render(scene, camera);
```

[Open the weather example on StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/weather-seasons?file=main.js)

![Snow building up, then shaken off by a gust](../../docs/preview/snow.webp)

- Everything follows gradually. Use `pace` to speed it up, or `weather.reset({ snowCover: 0.8 })` to jump.
- Snow melts above freezing. `seasonTemperature(time)` and `seasonWeather(time)` return values that suit a time of year.
- The ground should be level and at height 0. Any lit built-in material works. `weather.removeGround(material)` gives it its dry look back.

## Light and sky

The library does not touch your lights or background. Follow the weather with `weather.state`, and tell the weather about your sky with `weather.light`:

```js
const { overcast } = weather.state; // 0..1
sun.intensity = 3 * (1 - 0.85 * overcast);
scene.background.lerpColors(blue, grey, overcast);
weather.light.low.copy(scene.background); // colour of puddles, rain and flakes
```
