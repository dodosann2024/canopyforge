[English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Español](README.es.md) | [Русский](README.ru.md)

# CanopyForge

[![npm](https://img.shields.io/npm/v/canopyforge)](https://www.npmjs.com/package/canopyforge)

Árboles procedurales para Three.js que crecen año tras año, se doblan con el viento y viven las estaciones, la nieve y la lluvia.

![Un mismo árbol en primavera, verano, otoño e invierno](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/hero.jpg)

**[Abrir la demo en línea](https://dodosann2024.github.io/canopyforge/)** · **[Documentación (en inglés)](https://dodosann2024.github.io/canopyforge/docs/)**

CanopyForge es una biblioteca de JavaScript con licencia MIT. Simula cómo crece un árbol y dibuja el resultado como un objeto normal de Three.js que puedes añadir a tu propia escena. La simulación del crecimiento también funciona sin renderizador, por ejemplo en un worker o en Node.js. El editor de este repositorio es una demo creada con la biblioteca.

## Características

- **Crecimiento.** Las yemas compiten por la luz, las ramas sombreadas mueren y la madera engrosa cada año. La misma semilla y los mismos parámetros dan siempre el mismo árbol. Incluye ajustes predefinidos para 16 especies, desde el roble y el arce hasta el cerezo, la palmera, la pícea y los arbustos.
- **Viento.** El tronco y las ramas se mecen sobre muelles, las ramitas se curvan en arco y cada hoja se agita alrededor de su peciolo. Puedes fijar un viento constante o reproducir una línea de tiempo con ráfagas.
- **Estaciones y ciclo de vida de las hojas.** Cada hoja tiene sus propias fechas: brota, se despliega, crece, se vuelve amarilla, naranja o roja, se seca y cae. Detente en cualquier momento del año o deja que el año avance. Las especies de hoja perenne se mantienen verdes.
- **Caída de hojas.** Las hojas se desprenden del lugar donde crecían, revolotean, se dejan llevar por el viento y se posan en el suelo. Las ráfagas fuertes las hacen caer antes.
- **Nieve.** Los copos se desplazan con el viento. La nieve se acumula en las ramas y las vence con su peso hasta que una ráfaga la desprende. En el suelo forma una capa con grosor real y se derrite poco a poco.
- **Lluvia y charcos.** Desde llovizna hasta aguacero, la lluvia oscurece la corteza, las hojas y la tierra. Los charcos se forman en las hondonadas, reflejan el árbol y el cielo, se llenan de ondas y vuelven a secarse.
- **Bosques.** Cientos de árboles en una misma escena, dibujados a partir de unos pocos árboles simulados. Los cercanos son mallas con varios niveles de detalle, los lejanos son imágenes planas, y el viento, las estaciones y la meteorología actúan sobre todos.
- **Interacción en juegos.** Personajes, pelotas y cualquier esfera o cápsula en movimiento apartan ramas y hojas, y el árbol vuelve a su sitio. Un mismo viento puede mover árboles, hierba, partículas y física.
- **Exportación a GLB animado.** Guarda un árbol para Unity, Godot o Blender con huesos, un bucle de viento, el crecimiento y las cuatro estaciones.
- **Niveles de calidad.** `mobile`, `low`, `medium` y `high` cambian el detalle con que se dibuja el árbol, nunca su forma.
- **Móvil.** El nivel `mobile` está pensado para teléfonos, y la demo tiene una interfaz táctil propia para teléfonos y tabletas.
- **TypeScript y React.** Todos los tipos y opciones están declarados y documentados. Los componentes de React Three Fiber se importan aparte, solo si los necesitas.

## Galería

Todas las imágenes están generadas con la biblioteca y la demo de este repositorio. Las animaciones están aceleradas o recortadas.

| Crecimiento | Viento |
| --- | --- |
| ![Crecimiento](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/growth.webp) | ![Viento](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/wind.webp) |
| **Un año de hojas** | **Caída de hojas en otoño** |
| ![Un año de hojas](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/year.webp) | ![Caída de hojas en otoño](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/leaves.webp) |
| **La nieve se acumula y una ráfaga la desprende** | **Lluvia, charcos y secado** |
| ![La nieve se acumula y una ráfaga la desprende](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/snow.webp) | ![Lluvia, charcos y secado](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/rain.webp) |

| Plátano de sombra de 40 años | Vista del esqueleto | Tormenta con viento de 30 m/s |
| --- | --- | --- |
| ![Plátano de sombra de 40 años](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/mature.jpg) | ![Vista del esqueleto](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/skeleton.jpg) | ![Tormenta con viento de 30 m/s](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/storm.jpg) |
| **Brotación de las yemas** | **Octubre** | **Nieve en las ramas y el suelo** |
| ![Brotación de las yemas](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/buds.jpg) | ![Octubre](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/october.jpg) | ![Nieve en las ramas y el suelo](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/winter.jpg) |
| **Aguacero** | **El árbol reflejado en un charco** | **La demo en un ordenador** |
| ![Aguacero](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/downpour.jpg) | ![El árbol reflejado en un charco](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/puddles.jpg) | ![La demo en un ordenador](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/editor.jpg) |

La demo en una pantalla del tamaño de un teléfono:

<p>
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone.jpg" width="260" alt="La demo en un teléfono">
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone-weather.jpg" width="260" alt="El panel de meteorología en un teléfono">
</p>

## Instalación

```bash
npm install canopyforge three
```

También puedes instalar la última versión de `main` desde GitHub; en ese caso, la biblioteca se compila durante la instalación:

```bash
npm install github:dodosann2024/canopyforge three
```

`three` es una *peer dependency*, versión 0.160 o posterior; el desarrollo usa la 0.188. El paquete se distribuye solo en formato ESM e incluye declaraciones de TypeScript.

Esta página describe la versión 0.2.0. Si la insignia de arriba muestra todavía una versión anterior, instala la biblioteca desde GitHub. El [registro de cambios](CHANGELOG.md) (en inglés) indica qué añadió cada versión.

## Inicio rápido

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
tree.setWind({ direction: [1, 0, 0.25], strength: 8 }); // velocidad del viento en m/s
tree.playGrowth(8); // años por segundo
scene.add(tree.object);

let last = 0;
renderer.setAnimationLoop((ms) => {
  const time = ms / 1000;
  tree.update(time - last, time);
  last = time;
  renderer.render(scene, camera);
});
```

`tree.object` es un `THREE.Group`, así que puedes moverlo, girarlo o escalarlo. Una escena puede contener varios árboles, cada uno con su propio viento y sus propias hojas. Llama a `tree.dispose()` cuando ya no lo necesites.

### Estaciones y meteorología

Ambas funciones están desactivadas hasta que las uses. Este código continúa el ejemplo anterior:

```js
import { createWeather } from "canopyforge";

tree.playYear(60); // un año por minuto
tree.setYear(0.82); // o fija un momento: 0 es el 1 de enero, 0.82 es finales de octubre

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200),
  new THREE.MeshStandardMaterial({ color: 0x6b6152 }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const weather = createWeather({ quality: "medium" });
scene.add(weather.object);
weather.add(tree);
weather.addGround(ground.material); // opcional: charcos y nieve en el suelo
weather.set({ rain: 0.8 }); // o { snow: 0.8, temperature: -3 }

// En el bucle de animación:
weather.update(dt, camera);
tree.update(dt, time);
weather.renderReflections(renderer, scene, camera); // opcional: los charcos reflejan la escena
renderer.render(scene, camera);
```

### Especies

![Las especies predefinidas](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/species.jpg)

Dieciséis ajustes predefinidos funcionan tanto en `createTree` como en `createForest`, con viento, estaciones, nieve y todos los niveles de detalle:

```js
const cherry = createTree({ species: "cherry", quality: "medium" });
scene.add(cherry.object);
cherry.setYear(0.28); // en plena floración, hacia el 13 de abril
```

| `species` | Árbol | Qué esperar |
| --- | --- | --- |
| `"cherry"` | Cerezo | Flores rosas en abril, antes que las hojas, y luego una lluvia de pétalos. Naranja en otoño. |
| `"maple"` | Arce | Copa ancha y densa. Naranjas y rojos intensos en octubre, con `setYear(0.79)`. |
| `"silverBirch"` | Abedul plateado | Esbelto, de corteza blanca y ramitas finas. Amarillo en otoño. |
| `"weepingWillow"` | Sauce llorón | Ramas largas que cuelgan casi hasta el suelo y se mecen con el viento. |
| `"spruce"` | Pícea | Conífera de copa cónica hasta el suelo. De hoja perenne. |
| `"palm"` | Palmera | Un solo tronco desnudo con una corona de grandes hojas. De hoja perenne. |
| `"shrub"` | Arbusto | Mata poco densa de unos 2 m de altura. Pierde la hoja en invierno. |
| `"boxwood"` | Boj | Mata baja y densa de alrededor de 1 m de altura. De hoja perenne. |
| `"grandSakura"` | Gran cerezo | Viejo cerezo monumental, de 18 m de altura y 37 m de anchura. Largas ramas oscuras se extienden a poca altura bajo una cúpula uniforme de flores. |
| `"ancientSakura"` | Cerezo antiguo | Viejo cerezo asimétrico a propósito: una cúpula alta y redonda a un lado y un ala de flores larga y baja al otro. |
| `"worldTree"` | Árbol del mundo | Gigante de 44 m de altura y 90 m de anchura, con tronco acanalado, raíces tabulares y lianas que se mecen con el viento. De hoja perenne. |
| `"sycamore"`, `"oak"`, `"pine"`, `"birch"`, `"willow"` | Plátano de sombra, roble, pino, abedul, sauce | Los cinco primeros ajustes. Este abedul y este sauce tienen la copa ancha; para las formas clásicas, esbelta y llorona, usa `silverBirch` y `weepingWillow`. |

Algunas especies, como la pícea y la palmera, siguen sus propias reglas de crecimiento e ignoran algunos parámetros. `paramApplies(species, key)` indica cuáles tienen efecto.

Los tres gigantes necesitan espacio: aleja bastante la cámara y, para el árbol del mundo, ajusta `camera.far` a varios cientos de metros. Con la misma calidad tienen menos triángulos que un plátano de sombra.

### Bosques

![Un bosque de 500 árboles](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/forest.jpg)

`createForest` hace crecer unos pocos árboles distintos y dibuja cada uno muchas veces, con su propio tamaño, orientación, tono y balanceo. Continúa los ejemplos anteriores:

```js
import { createForest } from "canopyforge";

const forest = createForest({
  count: 500,
  area: 210, // lado de un cuadrado en metros; también [ancho, fondo] o { radius }
  species: [{ species: "sycamore", weight: 3 }, "birch", "pine"],
  quality: "medium",
});
scene.add(forest.object);
forest.setYear(0.8); // opcional
weather.add(forest); // opcional

// En el bucle de animación, después de mover la cámara:
forest.aimShadow(sun, camera); // opcional: sombras nítidas cerca de la cámara
forest.update(dt, camera, time);
```

El detalle disminuye con la distancia y el número de triángulos no supera un límite, así que dibujar 1000 árboles cuesta más o menos lo mismo que 200. Hacer crecer los árboles lleva unos segundos. Para que la página siga respondiendo, haz crecer en workers los árboles que devuelve `forestTrees(options, quality)` y pasa los resultados a `createForest` en `results`, en el mismo orden.

### Personajes y viento del juego

![Una pelota atraviesa un arbusto, que se cierra tras ella](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/contact.webp)

Indica a un árbol o a un bosque qué objetos pueden tocarlo y comparte un solo viento en toda la escena:

```js
import { createWind } from "canopyforge";

const player = { start: new THREE.Vector3(0, 0.35, 0), end: new THREE.Vector3(0, 1.45, 0), radius: 0.35 }; // la mueve tu juego
const ball = { center: mesh.position, radius: 0.4 }; // sigue a la malla
forest.addColliders([player, ball]);
tree.push([0, 2, 0.5], [0, 0, -40]); // un golpe: lugar e impulso en N·s

const wind = createWind({ direction: [1, 0, 0.3], strength: 5, gustiness: 0.4 });
tree.setWind(wind);
forest.setWind(wind);
wind.gust({ peak: 18, length: 3 }); // en cualquier momento

// En el bucle de animación:
wind.update(dt); // antes que los árboles
const { x, z } = wind.sample(mesh.position); // el viento en ese punto, en m/s
```

Los arbustos y las ramitas ceden al instante; las ramas gruesas aguantan. `wind.sample` devuelve las mismas ráfagas y remolinos que doblan los árboles en ese lugar, ahora o unos segundos después. `windShader(wind)` hace lo mismo en un shader, para hierba y banderas. En un bosque solo reaccionan los árboles lo bastante cercanos como para dibujarse como mallas. Nada detiene a tu personaje: de eso se encarga tu motor de física. En React, usa `<Collider>` y `useWind`. Los detalles están en la [guía de interacción](https://dodosann2024.github.io/canopyforge/docs/guide/interaction) (en inglés).

### Unity, Godot y Blender

![Un mismo arce exportado una vez por estación, en Godot](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/godot.jpg)

`canopyforge/glb` escribe en un solo archivo un árbol con esqueleto y clips de animación:

```js
import { exportTreeGlb, SEASONS } from "canopyforge/glb";

const file = await exportTreeGlb(tree.result, { growth: true, variants: SEASONS }); // Sway, Grow y cuatro estaciones
```

El clip de viento `Sway` se repite sin saltos y `Grow` va de plántula a tamaño completo. Las estaciones son variantes de material, que Godot no lee, así que exporta para él un archivo por estación con `year: SEASONS.autumn`. Los archivos pasan el validador glTF de Khronos y se probaron en Three.js, Godot 4.8 y Blender 5.2, pero no en Unity. La [guía de exportación](https://dodosann2024.github.io/canopyforge/docs/guide/export) (en inglés) explica cómo importarlos en cada programa.

### React Three Fiber

`canopyforge/r3f` ofrece componentes para React Three Fiber 8 y 9. Se actualizan y se limpian solos:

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

React y Fiber son *peer dependencies* opcionales, y la biblioteca principal no las usa. También están los hooks `useTree`, `useForest` y `useWeather`. Los detalles están en la [guía de React](https://dodosann2024.github.io/canopyforge/docs/guide/react) (en inglés).

### Ejemplos

Proyectos pequeños que se ejecutan en el navegador. Cambia el código y mira el resultado:

| Ejemplo | Contenido | Abrir |
| --- | --- | --- |
| Un árbol | Especies, viento, reproducción del crecimiento | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/basic-tree?file=main.js) · [Código](examples/basic-tree) |
| Bosque | Especies mezcladas, momento del año, sombras | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/forest?file=main.js) · [Código](examples/forest) |
| Estaciones y meteorología | Un año en marcha, lluvia, charcos, nieve | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/weather-seasons?file=main.js) · [Código](examples/weather-seasons) |
| Personajes y viento | Un personaje entre arbustos, hierba y semillas con el mismo viento, ráfagas | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/interaction?file=main.js) · [Código](examples/interaction) |
| GLB animado | Exportación, estaciones, crecimiento, descarga | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/animated-glb?file=main.js) · [Código](examples/animated-glb) |
| React Three Fiber | Árbol, bosque y meteorología como componentes | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/react-three-fiber?file=App.jsx) · [Código](examples/react-three-fiber) |

Si StackBlitz se queda en «Cloning repo from GitHub», recarga la página.

### Solo la simulación

```js
import { growTree, defaultParams } from "canopyforge/core";

const result = growTree({ ...defaultParams("oak"), age: 25, seed: 7 });
console.log(result.height, result.nodeCount);
```

`canopyforge/core` no importa Three.js.

## API

La [referencia de la API](https://dodosann2024.github.io/canopyforge/docs/api/tree) (en inglés) recoge todos los tipos, opciones y métodos. Estas son las llamadas más habituales.

### Crecimiento

| Llamada | Qué hace |
| --- | --- |
| `growTree(params)` | Hace crecer un árbol. Devuelve el esqueleto de ramas, los brotes con hojas, las alturas anuales y los límites en arrays tipados planos. |
| `sampleGrowth(result, year)` | Posiciones de los nodos, radios y altura en cualquier momento del crecimiento. `year` puede ser una fracción. |
| `defaultParams(species)` | Ajustes predefinidos de una especie. `SPECIES_IDS` las enumera todas. |
| `paramApplies(species, key)` | Indica si un parámetro de crecimiento tiene efecto en una especie. |

El modelo de crecimiento es un modelo de Borchert-Honda ampliado, basado en Palubicki et al. (2009). La forma de la copa, las masas de follaje y las ramas interiores desnudas surgen de la competencia por la luz, no de un contorno impuesto.

### Árbol

| Llamada | Qué hace |
| --- | --- |
| `createTree(options)` | Hace crecer un árbol y devuelve un `Tree`. Acepta `species`, `quality`, `bark` y cualquier parámetro de crecimiento, como `age` o `seed`. |
| `Tree.fromResult(result, options)` | Crea un `Tree` a partir de un resultado calculado en otro lugar, por ejemplo en un worker. |
| `tree.object` | El `THREE.Group` que se añade a la escena. |
| `tree.update(dt, time)` | Hace avanzar el crecimiento, el viento y las hojas. Llámalo una vez por fotograma, en segundos. |
| `tree.playGrowth(yearsPerSecond)`<br>`tree.setGrowthTime(year)` | Reproduce el crecimiento desde el principio o muestra el árbol a una edad concreta. |
| `tree.setWind({ direction, strength, curve, time, enabled })` | Define la dirección del viento y una velocidad constante en m/s, o reproduce una curva de ráfagas. `defaultWindClip()` devuelve una curva de ejemplo. |
| `tree.setSeason(0..1)`<br>`tree.setLeafFall({ enabled, mode, rate, gustThreshold })` | Otoño sencillo, sin calendario: tiñe las hojas y controla cómo caen. `mode` es `"occasional"` (caídas aisladas) o `"autumn"` (caída otoñal). |
| `tree.regrowFoliage()`<br>`tree.defoliateToSeason()` | Repone todas las hojas, o suelta de golpe las que correspondan a la estación actual. |
| `tree.setDisplay("leafy" \| "skeleton")` | Muestra el árbol con hojas o solo su esqueleto. |
| `tree.nodePositions()`<br>`tree.getStats()` | Posiciones de las ramas tal como las dobla el viento; edad, altura y número de triángulos y hojas. |
| `tree.ready` | Promesa que se resuelve cuando se cargan las imágenes de la corteza. El árbol se puede dibujar antes. |
| `tree.releasePlayback()` | Libera la memoria que solo necesita la reproducción del crecimiento. Las edades anteriores ya no se pueden mostrar. |
| `tree.dispose()` | Libera geometrías, materiales y texturas. |

### Estaciones

| Llamada | Qué hace |
| --- | --- |
| `tree.setYear(0..1)` | Muestra el árbol en un momento del año. `null` desactiva el modo y restaura las hojas de verano. |
| `tree.playYear(seconds, { from, loop })`<br>`tree.pauseYear()` | Deja que el año avance o lo pausa. `seconds` es la duración de un año. |
| `tree.getYear()`<br>`tree.isYearPlaying` | Momento actual del año y si se está reproduciendo. |
| `seasonWeather(time)`<br>`seasonTemperature(time)` | Lluvia, nieve y viento típicos de un momento del año, y temperatura en °C. |

Mientras haya un momento del año definido, `setSeason` y `setLeafFall` no tienen efecto.

### Meteorología

| Llamada | Qué hace |
| --- | --- |
| `createWeather({ quality, rain, snow, temperature, pace })` | Devuelve un `Weather`. Añade `weather.object` a la escena. |
| `weather.add(tree)`<br>`weather.remove(tree)` | Aplica la meteorología a un árbol o deja de aplicarla. |
| `weather.addGround(material)`<br>`weather.removeGround(material)` | Permite que un material estándar de Three.js se moje, forme charcos y acumule nieve. El suelo debe ser llano y estar a altura 0. `weather.removeGround(material)` le devuelve su aspecto seco. |
| `weather.set({ rain, snow, temperature, pace })` | Lluvia y nieve de 0 a 1. `temperature`, en °C, controla el deshielo; `pace` acelera todo el proceso. |
| `weather.update(dt, camera)` | Hace avanzar la meteorología. Llámalo antes de `tree.update`. |
| `weather.renderReflections(renderer, scene, camera)` | Dibuja los reflejos de los charcos. Llámalo justo antes de dibujar la escena. Sin esta llamada, los charcos muestran el cielo y una silueta aproximada de los árboles. |
| `weather.state`<br>`weather.light` | Lluvia, nieve, humedad, charcos y capa de nieve actuales; colores del cielo que se usan para los reflejos y los copos. |
| `weather.reset(state)` | Salta directamente a un estado, por ejemplo `{ snowCover: 0.8 }`. |
| `weather.setQuality(quality)`<br>`weather.dispose()` | Cambia el número de copos y gotas; libera todos los recursos. |

La meteorología cambia de forma gradual y se desactiva por sí sola cuando todo está seco y despejado. No modifica las luces ni el fondo de la escena; usa `weather.state` para atenuarlos.

### Bosque

| Llamada | Qué hace |
| --- | --- |
| `createForest(options)` | Devuelve un `Forest`. Acepta `count`, `area`, `spacing`, `species`, `variants`, `scale`, `seed`, `quality`, `height(x, z)` para terreno irregular, `keep(x, z)` y `clearings` para caminos y claros, `placements` para posiciones exactas, y `results`. Cada elemento de `species` también puede definir `age`, `variants`, `scale` y `params`. |
| `forest.object`<br>`forest.update(dt, camera, time)` | El `THREE.Group` que se añade a la escena. `update` descarta los árboles fuera de la vista, elige el detalle y hace avanzar el viento y las estaciones. Llámalo una vez por fotograma. |
| `forest.scatter(options)` | Vuelve a colocar los árboles, por ejemplo con otra cantidad u otra superficie. No se simula nada de nuevo, así que es rápido. |
| `forest.setWind(options)`<br>`forest.setSeason(0..1)`<br>`forest.setYear(0..1)`<br>`forest.playYear(seconds, { from, loop })` | Funcionan como en un `Tree`. Las ráfagas recorren el bosque y cada árbol va unos días adelantado o atrasado. Las hojas solo caen mientras hay un momento del año definido. |
| `forest.aimShadow(light, camera)` | Mueve la sombra de una luz direccional junto con la cámara. Los árboles más lejanos conservan una sombra suave en el suelo. Llámalo antes de `update`. |
| `forest.prepare(renderer)` | Dibuja de inmediato las imágenes de los árboles lejanos, en lugar de una por fotograma al principio. |
| `forestTrees(options, quality)` | Los árboles que hay que hacer crecer para estas opciones, como `{ params }`. También está en `canopyforge/core`. |
| `forest.getStats()`<br>`forest.dispose()` | Árboles a la vista, mallas, imágenes, triángulos y llamadas de dibujo; libera todos los recursos. |

`weather.add(forest)` funciona igual que con un árbol y necesita un suelo llano a la altura 0.

### Interacción y exportación

| Llamada | Qué hace |
| --- | --- |
| `tree.addColliders(list)`<br>`tree.removeColliders(list)` | Esferas `{ center, radius }` y cápsulas `{ start, end, radius }` que apartan ramas y hojas. Se leen en cada `update`. También en un `Forest`. |
| `tree.push(point, impulse, radius)` | Aparta de un golpe todo lo que hay cerca de un punto. `impulse` se mide en newton-segundo. También en un `Forest`. |
| `createWind({ direction, strength, gustiness, curve })` | Un solo viento para toda la escena. Pásalo a `setWind` y llama a `wind.update(dt)` antes de actualizar los árboles. |
| `wind.set(options)`<br>`wind.gust({ peak, length, delay })` | Cambia la dirección, la fuerza y la irregularidad; envía una ráfaga por la escena. |
| `wind.sample(position, time)` | Velocidad del viento en m/s (vector) en un lugar y un momento. `tree.sampleWind` y `forest.sampleWind` hacen lo mismo con su propio viento. |
| `windShader(wind)` | El mismo viento en GLSL, para tus propios materiales. |
| `exportTreeGlb(result, options)` | Devuelve los bytes de un archivo `.glb` animado. Opciones: `quality`, `sway`, `growth`, `year`, `variants`, `bones` y `bark`. |

## Niveles de calidad

Los triángulos y las hojas corresponden al plátano de sombra de 40 años predeterminado. Las demás columnas son límites máximos.

| Calidad | Triángulos | Hojas | Hojas en el aire | Copos | Gotas | Tamaño del reflejo | Uso previsto |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `mobile` | 0,76 M | 259 mil | 1000 | 2600 | 2200 | 320 px | Teléfonos |
| `low` | 1,5 M | 432 mil | 3500 | 6500 | 5500 | 448 px | Tabletas y GPU modestas |
| `medium` | 2,8 M | 778 mil | 6800 | 13 000 | 12 000 | 640 px | Ordenadores (predeterminado) |
| `high` | 8,5 M | 1,56 M | 12 000 | 24 000 | 22 000 | 1024 px | Imágenes fijas, primeros planos, GPU potentes |

`QUALITY_BUDGET[quality].shadowMap` indica un tamaño recomendado para el mapa de sombras. La biblioteca no configura las luces ni las sombras por ti.

Los bosques tienen sus propios límites, en `FOREST_BUDGET`. Los triángulos son los de todas las mallas de árboles a la vista, sin sombras:

| Calidad | Triángulos | Árboles distintos | Alcance de las sombras nítidas |
| --- | --- | --- | --- |
| `mobile` | 170 mil | 3 | 26 m |
| `low` | 420 mil | 4 | 37 m |
| `medium` | 1,2 M | 5 | 48 m |
| `high` | 3 M | 6 | 64 m |

## Demo

La [demo en línea](https://dodosann2024.github.io/canopyforge/) es un pequeño editor de árboles con especies predefinidas, reproducción del crecimiento, un panel de parámetros con búsqueda, una línea de tiempo del viento, estaciones y meteorología. La interfaz se abre en chino simplificado y se puede cambiar al inglés.

- El panel **Weather** (meteorología) reúne las cuatro estaciones, un control deslizante para el momento del año, lluvia y nieve. Ábrelo directamente con [`?panel=weather`](https://dodosann2024.github.io/canopyforge/?panel=weather).
- **Forest** (bosque), el selector situado sobre la imagen, muestra de 50 a 1000 árboles con los fotogramas por segundo, los triángulos y las llamadas de dibujo. Ábrelo directamente con [`?forest=500`](https://dodosann2024.github.io/canopyforge/?forest=500).
- **Touch** (tocar) añade una pelota que puedes arrastrar, o mover con W, A, S y D, entre las hojas. Un clic o un toque en una rama la empuja. El menú de archivo exporta el GLB animado.
- En pantallas táctiles, un dedo gira la vista y dos dedos la amplían y la desplazan. Los teléfonos empiezan en `mobile`, las tabletas en `low` y los demás dispositivos en `medium`. Para elegir otro nivel, añade a la dirección, por ejemplo, `?quality=high`.
- La demo guarda los ajustes en archivos `.canopy` y exporta el árbol en reposo como GLB. Ambas funciones pertenecen a la demo y no forman parte de la API de la biblioteca.

## Desarrollo

```bash
git clone https://github.com/dodosann2024/canopyforge.git
cd canopyforge
npm install
npm run dev        # iniciar la demo en local
npm test           # ejecutar las pruebas
npm run build      # compilar la biblioteca y la demo
npm run pack:check # instalar el paquete en un proyecto vacío
npm run examples:check # compilar los ejemplos con la biblioteca actual
npm --prefix website ci && npm run docs:dev # iniciar el sitio de documentación en local
```

Usa Node.js 22 o posterior. Cada push a `main` despliega la demo y la documentación en GitHub Pages.

`node scripts/previews.mjs` vuelve a generar las imágenes de `docs/preview`. Necesita Chrome, ffmpeg y `playwright-core`. Los pasos de publicación están en [docs/publishing.md](docs/publishing.md) (en inglés).

## Licencia

[MIT](LICENSE). La textura de corteza incluida procede de Poly Haven (CC0). Las texturas de las hojas se generan por código. Consulta [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
