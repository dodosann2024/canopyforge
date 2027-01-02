[English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Español](README.es.md) | [Русский](README.ru.md)

# CanopyForge

[![npm](https://img.shields.io/npm/v/canopyforge)](https://www.npmjs.com/package/canopyforge)

Des arbres procéduraux pour Three.js, qui poussent année après année, plient sous le vent et traversent les saisons, la neige et la pluie.

![Un même arbre au printemps, en été, en automne et en hiver](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/hero.jpg)

**[Ouvrir la démo en ligne](https://dodosann2024.github.io/canopyforge/)** · **[Documentation (en anglais)](https://dodosann2024.github.io/canopyforge/docs/)**

CanopyForge est une bibliothèque JavaScript sous licence MIT. Elle simule la croissance d’un arbre, puis l’affiche sous la forme d’un objet Three.js ordinaire que vous ajoutez à votre propre scène. La simulation de croissance fonctionne aussi sans moteur de rendu, par exemple dans un worker ou dans Node.js. L’éditeur présent dans ce dépôt est une démo construite avec la bibliothèque.

## Fonctionnalités

- **Croissance.** Les bourgeons se disputent la lumière, les branches trop ombragées dépérissent et le bois s’épaissit chaque année. Une même graine et les mêmes paramètres donnent toujours le même arbre. Des préréglages sont fournis pour 16 espèces, du chêne et de l’érable au cerisier, au palmier, à l’épicéa et aux arbustes.
- **Vent.** Le tronc, les charpentières et les branches oscillent sur des ressorts, les rameaux se courbent en arc et chaque feuille tremble autour de son pétiole. Réglez un vent constant ou jouez une suite de rafales sur une ligne de temps.
- **Saisons et cycle de vie des feuilles.** Chaque feuille suit son propre calendrier : elle bourgeonne, se déploie, grandit, vire au jaune, à l’orange ou au rouge, sèche puis tombe. Figez n’importe quel moment de l’année ou laissez l’année défiler. Les espèces à feuillage persistant restent vertes.
- **Chute des feuilles.** Les feuilles se détachent de l’endroit où elles poussaient, tourbillonnent, dérivent avec le vent et se posent au sol. Les fortes rafales les font tomber plus tôt.
- **Neige.** Les flocons dérivent avec le vent. La neige s’accumule sur les branches et les fait ployer jusqu’à ce qu’une rafale la décroche. Au sol, elle forme une couche d’une réelle épaisseur, puis fond lentement.
- **Pluie et flaques.** De la bruine à la pluie battante, l’eau assombrit l’écorce, les feuilles et la terre. Les flaques se forment dans les creux, reflètent l’arbre et le ciel, se rident sous les gouttes, puis s’assèchent.
- **Forêts.** Des centaines d’arbres dans une même scène, dessinés à partir de quelques arbres simulés. Les arbres proches sont des maillages à plusieurs niveaux de détail, les plus lointains de simples images, et le vent, les saisons et la météo agissent sur tous.
- **Interaction avec le jeu.** Personnages, balles, toute sphère ou capsule en mouvement écarte les branches et les feuilles, puis l’arbre revient en place. Un même vent peut animer les arbres, l’herbe, les particules et la physique.
- **Export GLB animé.** Enregistrez un arbre pour Unity, Godot ou Blender avec ses os, une boucle de vent, sa croissance et les quatre saisons.
- **Niveaux de qualité.** `mobile`, `low`, `medium` et `high` modifient la finesse du rendu, jamais la forme de l’arbre.
- **Mobile.** Le niveau `mobile` est destiné aux téléphones, et la démo dispose d’une interface tactile dédiée aux téléphones et aux tablettes.
- **TypeScript et React.** Tous les types et toutes les options sont déclarés et documentés. Les composants React Three Fiber s’importent à part, si vous en avez besoin.

## Galerie

Toutes ces images sont produites par la bibliothèque et la démo de ce dépôt. Les animations sont accélérées ou raccourcies.

| Croissance | Vent |
| --- | --- |
| ![Croissance](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/growth.webp) | ![Vent](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/wind.webp) |
| **Une année de feuillage** | **Chute des feuilles en automne** |
| ![Une année de feuillage](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/year.webp) | ![Chute des feuilles en automne](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/leaves.webp) |
| **La neige s’accumule, puis une rafale la décroche** | **Pluie, flaques et séchage** |
| ![La neige s’accumule, puis une rafale la décroche](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/snow.webp) | ![Pluie, flaques et séchage](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/rain.webp) |

| Platane de 40 ans | Vue du squelette | Tempête à 30 m/s |
| --- | --- | --- |
| ![Platane de 40 ans](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/mature.jpg) | ![Vue du squelette](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/skeleton.jpg) | ![Tempête à 30 m/s](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/storm.jpg) |
| **Éclosion des bourgeons** | **Octobre** | **Neige sur les branches et au sol** |
| ![Éclosion des bourgeons](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/buds.jpg) | ![Octobre](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/october.jpg) | ![Neige sur les branches et au sol](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/winter.jpg) |
| **Pluie battante** | **Reflet de l’arbre dans une flaque** | **La démo sur ordinateur** |
| ![Pluie battante](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/downpour.jpg) | ![Reflet de l’arbre dans une flaque](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/puddles.jpg) | ![La démo sur ordinateur](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/editor.jpg) |

La démo sur un écran de la taille d’un téléphone :

<p>
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone.jpg" width="260" alt="La démo sur téléphone">
  <img src="https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/phone-weather.jpg" width="260" alt="Le panneau météo sur téléphone">
</p>

## Installation

```bash
npm install canopyforge three
```

Vous pouvez aussi installer la dernière version de `main` depuis GitHub ; la bibliothèque est alors compilée pendant l’installation :

```bash
npm install github:dodosann2024/canopyforge three
```

`three` est une dépendance homologue (*peer dependency*), en version 0.160 ou ultérieure ; le développement utilise la version 0.188. Le paquet est fourni uniquement au format ESM, avec ses déclarations TypeScript.

Cette page décrit la version 0.2.0. Si le badge en haut de page affiche encore une version plus ancienne, installez la bibliothèque depuis GitHub. Le [journal des modifications](CHANGELOG.md) (en anglais) indique ce que chaque version a apporté.

## Démarrage rapide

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
tree.setWind({ direction: [1, 0, 0.25], strength: 8 }); // vitesse du vent en m/s
tree.playGrowth(8); // années par seconde
scene.add(tree.object);

let last = 0;
renderer.setAnimationLoop((ms) => {
  const time = ms / 1000;
  tree.update(time - last, time);
  last = time;
  renderer.render(scene, camera);
});
```

`tree.object` est un `THREE.Group` : vous pouvez le déplacer, le tourner ou le redimensionner. Une scène peut contenir plusieurs arbres, chacun avec son propre vent et ses propres feuilles. Appelez `tree.dispose()` lorsque vous n’en avez plus besoin.

### Saisons et météo

Les deux restent désactivées tant que vous ne les utilisez pas. Suite de l’exemple précédent :

```js
import { createWeather } from "canopyforge";

tree.playYear(60); // une année par minute
tree.setYear(0.82); // ou figer un moment : 0 = 1er janvier, 0.82 = fin octobre

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200),
  new THREE.MeshStandardMaterial({ color: 0x6b6152 }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const weather = createWeather({ quality: "medium" });
scene.add(weather.object);
weather.add(tree);
weather.addGround(ground.material); // facultatif : flaques et neige au sol
weather.set({ rain: 0.8 }); // ou { snow: 0.8, temperature: -3 }

// Dans la boucle d’animation :
weather.update(dt, camera);
tree.update(dt, time);
weather.renderReflections(renderer, scene, camera); // facultatif : reflets de la scène dans les flaques
renderer.render(scene, camera);
```

### Espèces

![Les espèces préréglées](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/species.jpg)

Seize préréglages fonctionnent aussi bien dans `createTree` que dans `createForest`, avec le vent, les saisons, la neige et tous les niveaux de détail :

```js
const cherry = createTree({ species: "cherry", quality: "medium" });
scene.add(cherry.object);
cherry.setYear(0.28); // en pleine floraison, vers le 13 avril
```

| `species` | Arbre | À quoi s’attendre |
| --- | --- | --- |
| `"cherry"` | Cerisier | Fleurs roses en avril, avant les feuilles, puis une pluie de pétales. Orange en automne. |
| `"maple"` | Érable | Couronne large et dense. Oranges et rouges vifs en octobre, avec `setYear(0.79)`. |
| `"silverBirch"` | Bouleau verruqueux | Élancé, avec une écorce blanche et de fins rameaux. Jaune en automne. |
| `"weepingWillow"` | Saule pleureur | De longs rameaux qui pendent presque jusqu’au sol et se balancent au vent. |
| `"spruce"` | Épicéa | Conifère à couronne conique jusqu’au sol. Feuillage persistant. |
| `"palm"` | Palmier | Un seul tronc nu coiffé de grandes palmes. Feuillage persistant. |
| `"shrub"` | Arbuste | Buisson peu dense d’environ 2 m de haut. Perd ses feuilles en hiver. |
| `"boxwood"` | Buis | Buisson bas et dense d’environ 1 m de haut. Feuillage persistant. |
| `"grandSakura"` | Grand cerisier | Vieux cerisier monumental, 18 m de haut et 37 m de large. De longues branches sombres s’étendent au ras du sol sous un dôme de fleurs régulier. |
| `"ancientSakura"` | Cerisier ancien | Vieux cerisier volontairement asymétrique : un dôme haut et rond d’un côté, une longue aile de fleurs basse de l’autre. |
| `"worldTree"` | Arbre-monde | Géant de 44 m de haut et 90 m de large, au tronc cannelé, aux racines en contreforts et aux lianes qui se balancent au vent. Feuillage persistant. |
| `"sycamore"`, `"oak"`, `"pine"`, `"birch"`, `"willow"` | Platane, chêne, pin, bouleau, saule | Les cinq premiers préréglages. Ce bouleau et ce saule ont une couronne large ; pour les silhouettes classiques, élancée et pleureuse, utilisez `silverBirch` et `weepingWillow`. |

Certains préréglages, comme l’épicéa et le palmier, suivent leurs propres règles de croissance et ignorent une partie des paramètres. `paramApplies(species, key)` indique lesquels ont un effet.

Les trois géants ont besoin de place : éloignez suffisamment la caméra et, pour l’arbre-monde, réglez `camera.far` sur plusieurs centaines de mètres. À qualité égale, ils ont moins de triangles qu’un platane.

### Forêts

![Une forêt de 500 arbres](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/forest.jpg)

`createForest` fait pousser quelques arbres différents et dessine chacun d’eux de nombreuses fois, avec une taille, une orientation, une teinte et un balancement propres. Suite des exemples précédents :

```js
import { createForest } from "canopyforge";

const forest = createForest({
  count: 500,
  area: 210, // côté d’un carré en mètres ; aussi [largeur, profondeur] ou { radius }
  species: [{ species: "sycamore", weight: 3 }, "birch", "pine"],
  quality: "medium",
});
scene.add(forest.object);
forest.setYear(0.8); // facultatif
weather.add(forest); // facultatif

// Dans la boucle d’animation, après avoir déplacé la caméra :
forest.aimShadow(sun, camera); // facultatif : ombres nettes près de la caméra
forest.update(dt, camera, time);
```

Le détail diminue avec la distance et le nombre de triangles reste plafonné : dessiner 1 000 arbres coûte donc à peu près autant que 200. La simulation des arbres prend quelques secondes. Pour que la page reste réactive, faites pousser dans des workers les arbres que renvoie `forestTrees(options, quality)`, puis passez les résultats à `createForest` dans `results`, dans le même ordre.

### Personnages et vent du jeu

![Une balle traverse un buisson qui se referme derrière elle](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/contact.webp)

Indiquez à un arbre ou à une forêt les objets qui peuvent les toucher, et partagez un même vent dans toute la scène :

```js
import { createWind } from "canopyforge";

const player = { start: new THREE.Vector3(0, 0.35, 0), end: new THREE.Vector3(0, 1.45, 0), radius: 0.35 }; // déplacée par votre jeu
const ball = { center: mesh.position, radius: 0.4 }; // suit le maillage
forest.addColliders([player, ball]);
tree.push([0, 2, 0.5], [0, 0, -40]); // un choc : lieu et impulsion en N·s

const wind = createWind({ direction: [1, 0, 0.3], strength: 5, gustiness: 0.4 });
tree.setWind(wind);
forest.setWind(wind);
wind.gust({ peak: 18, length: 3 }); // à tout moment

// Dans la boucle d’animation :
wind.update(dt); // avant les arbres
const { x, z } = wind.sample(mesh.position); // le vent à cet endroit, en m/s
```

Les buissons et les rameaux cèdent aussitôt, les grosses branches résistent. `wind.sample` renvoie les rafales et les tourbillons qui courbent les arbres à cet endroit, maintenant ou quelques secondes plus tard. `windShader(wind)` fait de même dans un shader, pour l’herbe et les drapeaux. Dans une forêt, seuls réagissent les arbres assez proches pour être dessinés en maillages. Rien n’arrête votre personnage : confiez cela à votre moteur physique. Avec React, utilisez `<Collider>` et `useWind`. Le [guide d’interaction](https://dodosann2024.github.io/canopyforge/docs/guide/interaction) (en anglais) donne les détails.

### Unity, Godot et Blender

![Un même érable exporté une fois par saison, dans Godot](https://raw.githubusercontent.com/dodosann2024/canopyforge/main/docs/preview/godot.jpg)

`canopyforge/glb` écrit dans un seul fichier un arbre avec son squelette et ses clips d’animation :

```js
import { exportTreeGlb, SEASONS } from "canopyforge/glb";

const file = await exportTreeGlb(tree.result, { growth: true, variants: SEASONS }); // Sway, Grow et quatre saisons
```

Le clip de vent `Sway` boucle sans raccord visible, et `Grow` va de la jeune pousse à la taille adulte. Les saisons sont des variantes de matériaux, que Godot ne lit pas : exportez pour lui un fichier par saison avec `year: SEASONS.autumn`. Les fichiers passent le validateur glTF de Khronos et ont été essayés dans Three.js, Godot 4.8 et Blender 5.2, mais pas dans Unity. Le [guide d’export](https://dodosann2024.github.io/canopyforge/docs/guide/export) (en anglais) explique l’importation dans chaque logiciel.

### React Three Fiber

`canopyforge/r3f` fournit des composants pour React Three Fiber 8 et 9. Mises à jour et nettoyage sont automatiques :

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

React et Fiber sont des dépendances homologues facultatives, et la bibliothèque principale ne les utilise pas. Les hooks `useTree`, `useForest` et `useWeather` sont également disponibles. Le [guide React](https://dodosann2024.github.io/canopyforge/docs/guide/react) (en anglais) donne les détails.

### Exemples

De petits projets qui s’exécutent dans le navigateur. Modifiez le code et observez le résultat :

| Exemple | Contenu | Ouvrir |
| --- | --- | --- |
| Un arbre | Espèces, vent, lecture de la croissance | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/basic-tree?file=main.js) · [Code source](examples/basic-tree) |
| Forêt | Espèces mélangées, moment de l’année, ombres | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/forest?file=main.js) · [Code source](examples/forest) |
| Saisons et météo | Une année qui défile, pluie, flaques, neige | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/weather-seasons?file=main.js) · [Code source](examples/weather-seasons) |
| Personnages et vent | Un personnage dans les buissons, herbe et graines dans le même vent, rafales | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/interaction?file=main.js) · [Code source](examples/interaction) |
| GLB animé | Export, saisons, croissance, téléchargement | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/animated-glb?file=main.js) · [Code source](examples/animated-glb) |
| React Three Fiber | Arbre, forêt et météo sous forme de composants | [StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/react-three-fiber?file=App.jsx) · [Code source](examples/react-three-fiber) |

Si StackBlitz reste bloqué sur « Cloning repo from GitHub », rechargez la page.

### Simulation seule

```js
import { growTree, defaultParams } from "canopyforge/core";

const result = growTree({ ...defaultParams("oak"), age: 25, seed: 7 });
console.log(result.height, result.nodeCount);
```

`canopyforge/core` n’importe pas Three.js.

## API

La [référence de l’API](https://dodosann2024.github.io/canopyforge/docs/api/tree) (en anglais) détaille tous les types, options et méthodes. Voici les appels les plus utiles.

### Croissance

| Appel | Rôle |
| --- | --- |
| `growTree(params)` | Fait pousser un arbre. Renvoie le squelette des branches, les pousses feuillées, les hauteurs annuelles et l’encombrement dans des tableaux typés à plat. |
| `sampleGrowth(result, year)` | Positions des nœuds, rayons et hauteur à tout moment de la croissance. `year` peut être fractionnaire. |
| `defaultParams(species)` | Préréglage d’une espèce. `SPECIES_IDS` les énumère toutes. |
| `paramApplies(species, key)` | Indique si un paramètre de croissance a un effet sur une espèce. |

Le modèle de croissance est un modèle de Borchert-Honda étendu, d’après Palubicki et al. (2009). La forme de la couronne, les masses de feuillage et les branches intérieures dénudées résultent de la concurrence pour la lumière, et non d’un contour imposé.

### Arbre

| Appel | Rôle |
| --- | --- |
| `createTree(options)` | Fait pousser un arbre et renvoie un `Tree`. Accepte `species`, `quality`, `bark` et tout paramètre de croissance, comme `age` ou `seed`. |
| `Tree.fromResult(result, options)` | Construit un `Tree` à partir d’un résultat calculé ailleurs, par exemple dans un worker. |
| `tree.object` | Le `THREE.Group` à ajouter à votre scène. |
| `tree.update(dt, time)` | Fait avancer la croissance, le vent et les feuilles. À appeler une fois par image, en secondes. |
| `tree.playGrowth(yearsPerSecond)`<br>`tree.setGrowthTime(year)` | Joue la croissance depuis le début, ou affiche l’arbre à un âge donné. |
| `tree.setWind({ direction, strength, curve, time, enabled })` | Définit la direction du vent et une vitesse constante en m/s, ou joue une courbe de rafales. `defaultWindClip()` renvoie une courbe d’exemple. |
| `tree.setSeason(0..1)`<br>`tree.setLeafFall({ enabled, mode, rate, gustThreshold })` | Automne simplifié, sans calendrier : teinte les feuilles et règle leur chute. `mode` vaut `"occasional"` (chutes isolées) ou `"autumn"` (chute d’automne). |
| `tree.regrowFoliage()`<br>`tree.defoliateToSeason()` | Remet toutes les feuilles, ou en fait tomber d’un coup la part correspondant à la saison en cours. |
| `tree.setDisplay("leafy" \| "skeleton")` | Affiche l’arbre avec ses feuilles ou seulement son squelette. |
| `tree.nodePositions()`<br>`tree.getStats()` | Positions des branches telles que le vent les courbe ; âge, hauteur, nombre de triangles et de feuilles. |
| `tree.ready` | Promesse résolue une fois les images d’écorce chargées. L’arbre peut être affiché avant. |
| `tree.releasePlayback()` | Libère la mémoire qui ne sert qu’à rejouer la croissance. Les âges antérieurs ne peuvent plus être affichés. |
| `tree.dispose()` | Libère les géométries, les matériaux et les textures. |

### Saisons

| Appel | Rôle |
| --- | --- |
| `tree.setYear(0..1)` | Affiche l’arbre à un moment de l’année. `null` quitte ce mode et rétablit le feuillage d’été. |
| `tree.playYear(seconds, { from, loop })`<br>`tree.pauseYear()` | Fait défiler l’année, ou la met en pause. `seconds` est la durée d’une année. |
| `tree.getYear()`<br>`tree.isYearPlaying` | Moment actuel de l’année, et indication de lecture en cours. |
| `seasonWeather(time)`<br>`seasonTemperature(time)` | Pluie, neige et vent typiques d’un moment de l’année, et température en °C. |

Tant qu’un moment de l’année est défini, `setSeason` et `setLeafFall` n’ont aucun effet.

### Météo

| Appel | Rôle |
| --- | --- |
| `createWeather({ quality, rain, snow, temperature, pace })` | Renvoie un `Weather`. Ajoutez `weather.object` à la scène. |
| `weather.add(tree)`<br>`weather.remove(tree)` | Applique la météo à un arbre, ou cesse de l’appliquer. |
| `weather.addGround(material)`<br>`weather.removeGround(material)` | Permet à un matériau Three.js standard d’être mouillé, de former des flaques et de se couvrir de neige. Le sol doit être plat et à la hauteur 0. `weather.removeGround(material)` lui rend son aspect sec. |
| `weather.set({ rain, snow, temperature, pace })` | Pluie et neige de 0 à 1. `temperature`, en °C, règle la fonte ; `pace` accélère l’ensemble. |
| `weather.update(dt, camera)` | Fait avancer la météo. À appeler avant `tree.update`. |
| `weather.renderReflections(renderer, scene, camera)` | Dessine les reflets dans les flaques. À appeler juste avant le rendu de la scène. Sans cet appel, les flaques montrent le ciel et une silhouette approximative des arbres. |
| `weather.state`<br>`weather.light` | État actuel : pluie, neige, humidité, flaques et couche de neige ; couleurs du ciel utilisées pour les reflets et les flocons. |
| `weather.reset(state)` | Passe directement à un état, par exemple `{ snowCover: 0.8 }`. |
| `weather.setQuality(quality)`<br>`weather.dispose()` | Change le nombre de flocons et de gouttes ; libère toutes les ressources. |

La météo évolue progressivement et se désactive d’elle-même une fois que tout est sec et dégagé. Elle ne modifie ni vos lumières ni votre arrière-plan ; servez-vous de `weather.state` pour les assombrir.

### Forêt

| Appel | Rôle |
| --- | --- |
| `createForest(options)` | Renvoie une `Forest`. Accepte `count`, `area`, `spacing`, `species`, `variants`, `scale`, `seed`, `quality`, `height(x, z)` pour un sol accidenté, `keep(x, z)` et `clearings` pour les chemins et les clairières, `placements` pour des positions exactes, et `results`. Chaque élément de `species` peut aussi définir `age`, `variants`, `scale` et `params`. |
| `forest.object`<br>`forest.update(dt, camera, time)` | Le `THREE.Group` à ajouter à la scène. `update` écarte les arbres hors champ, choisit le niveau de détail et fait avancer le vent et les saisons. À appeler une fois par image. |
| `forest.scatter(options)` | Replace les arbres, par exemple avec un autre nombre ou une autre surface. Rien n’est simulé à nouveau, c’est donc rapide. |
| `forest.setWind(options)`<br>`forest.setSeason(0..1)`<br>`forest.setYear(0..1)`<br>`forest.playYear(seconds, { from, loop })` | Fonctionnent comme sur un `Tree`. Les rafales traversent la forêt et chaque arbre a quelques jours d’avance ou de retard. Les feuilles ne tombent que si un moment de l’année est défini. |
| `forest.aimShadow(light, camera)` | Déplace l’ombre d’une lumière directionnelle avec la caméra. Les arbres plus éloignés gardent une ombre douce au sol. À appeler avant `update`. |
| `forest.prepare(renderer)` | Dessine tout de suite les images des arbres lointains, au lieu d’une par image affichée au démarrage. |
| `forestTrees(options, quality)` | Les arbres à faire pousser pour ces options, sous la forme `{ params }`. Également dans `canopyforge/core`. |
| `forest.getStats()`<br>`forest.dispose()` | Arbres visibles, maillages, images, triangles et appels de dessin ; libère toutes les ressources. |

`weather.add(forest)` s’utilise comme pour un arbre et demande un sol plat à la hauteur 0.

### Interaction et export

| Appel | Rôle |
| --- | --- |
| `tree.addColliders(list)`<br>`tree.removeColliders(list)` | Sphères `{ center, radius }` et capsules `{ start, end, radius }` qui écartent branches et feuilles. Elles sont lues à chaque `update`. Existe aussi sur une `Forest`. |
| `tree.push(point, impulse, radius)` | Repousse tout ce qui se trouve près d’un point. `impulse` est en newtons-secondes. Existe aussi sur une `Forest`. |
| `createWind({ direction, strength, gustiness, curve })` | Un seul vent pour toute la scène. Passez-le à `setWind` et appelez `wind.update(dt)` avant les arbres. |
| `wind.set(options)`<br>`wind.gust({ peak, length, delay })` | Modifie la direction, la force et l’irrégularité ; envoie une rafale à travers la scène. |
| `wind.sample(position, time)` | Vitesse du vent en m/s (vecteur) en un lieu et à un instant donnés. `tree.sampleWind` et `forest.sampleWind` font de même pour leur propre vent. |
| `windShader(wind)` | Le même vent en GLSL, pour vos propres matériaux. |
| `exportTreeGlb(result, options)` | Renvoie les octets d’un fichier `.glb` animé. Options : `quality`, `sway`, `growth`, `year`, `variants`, `bones` et `bark`. |

## Niveaux de qualité

Les nombres de triangles et de feuilles correspondent au platane de 40 ans par défaut. Les autres colonnes sont des limites maximales.

| Qualité | Triangles | Feuilles | Feuilles en l’air | Flocons | Gouttes | Taille des reflets | Usage prévu |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `mobile` | 0,76 M | 259 k | 1 000 | 2 600 | 2 200 | 320 px | Téléphones |
| `low` | 1,5 M | 432 k | 3 500 | 6 500 | 5 500 | 448 px | Tablettes et GPU modestes |
| `medium` | 2,8 M | 778 k | 6 800 | 13 000 | 12 000 | 640 px | Ordinateurs (par défaut) |
| `high` | 8,5 M | 1,56 M | 12 000 | 24 000 | 22 000 | 1024 px | Images fixes, gros plans, GPU puissants |

`QUALITY_BUDGET[quality].shadowMap` indique une taille conseillée pour la carte d’ombres. La bibliothèque ne configure ni les lumières ni les ombres à votre place.

Les forêts ont leurs propres limites, dans `FOREST_BUDGET`. Les triangles comptent tous les maillages d’arbres visibles, sans les ombres :

| Qualité | Triangles | Arbres différents | Portée des ombres nettes |
| --- | --- | --- | --- |
| `mobile` | 170 k | 3 | 26 m |
| `low` | 420 k | 4 | 37 m |
| `medium` | 1,2 M | 5 | 48 m |
| `high` | 3 M | 6 | 64 m |

## Démo

La [démo en ligne](https://dodosann2024.github.io/canopyforge/) est un petit éditeur d’arbres : espèces prédéfinies, lecture de la croissance, panneau de paramètres avec recherche, ligne de temps du vent, saisons et météo. L’interface s’ouvre en chinois simplifié et peut passer en anglais.

- Le panneau **Weather** (météo) réunit les quatre saisons, un curseur pour le moment de l’année, la pluie et la neige. Ouvrez-le directement avec [`?panel=weather`](https://dodosann2024.github.io/canopyforge/?panel=weather).
- **Forest** (forêt), le sélecteur au-dessus de l’image, affiche de 50 à 1 000 arbres avec la fréquence d’images, les triangles et les appels de dessin. Accès direct : [`?forest=500`](https://dodosann2024.github.io/canopyforge/?forest=500).
- **Touch** (toucher) fait apparaître une balle à glisser, ou à déplacer avec les touches W, A, S et D, à travers le feuillage. Un clic ou un appui sur une branche la pousse. Le menu Fichier exporte le GLB animé.
- Sur écran tactile, un doigt fait tourner la vue, deux doigts zooment et la déplacent. Les téléphones démarrent en `mobile`, les tablettes en `low` et les autres appareils en `medium`. Pour choisir un autre niveau, ajoutez par exemple `?quality=high` à l’adresse.
- La démo enregistre les réglages dans des fichiers `.canopy` et exporte l’arbre au repos au format GLB. Ces deux fonctions appartiennent à la démo et ne font pas partie de l’API de la bibliothèque.

## Développement

```bash
git clone https://github.com/dodosann2024/canopyforge.git
cd canopyforge
npm install
npm run dev        # lancer la démo en local
npm test           # lancer les tests
npm run build      # compiler la bibliothèque et la démo
npm run pack:check # installer le paquet dans un projet vide
npm run examples:check # compiler les exemples avec la bibliothèque actuelle
npm --prefix website ci && npm run docs:dev # lancer le site de documentation en local
```

Utilisez Node.js 22 ou une version ultérieure. Chaque envoi sur `main` déploie la démo et la documentation sur GitHub Pages.

`node scripts/previews.mjs` régénère les images de `docs/preview`. Chrome, ffmpeg et `playwright-core` sont nécessaires. Les étapes de publication sont décrites dans [docs/publishing.md](docs/publishing.md) (en anglais).

## Licence

[MIT](LICENSE). La texture d’écorce fournie provient de Poly Haven (CC0). Les textures de feuilles sont générées par le code. Voir [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
