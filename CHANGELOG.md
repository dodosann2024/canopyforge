# Changelog

Versions follow [semantic versioning](https://semver.org). Before 1.0, a new minor version may change existing behaviour. Such changes are listed under "When you upgrade".

## Unreleased

### When you upgrade

- **Sycamores grow differently.** The same seed gives another tree than before. While they grow, sycamores fill thin sides of the crown, so the top no longer opens into a missing chunk, including in a strong wind. They stay broad and leafy.

### Fixed

- The default sycamore no longer has a recessed split at the top of the crown.

## [0.3.0] - 2027-01-02

### When you upgrade

- **`SpeciesId` has 16 members instead of 13.** TypeScript code that handles every species, such as a `Record<SpeciesId, …>`, needs the new ones.

### Added

- **Three monumental trees.** `grandSakura` is a wide, even old cherry. `ancientSakura` is an old cherry with a high dome on one side and a long, low wing on the other. `worldTree` is a 44 m giant with a fluted trunk, buttress roots, hanging vines and aerial roots that swing in the wind. They work with everything the other species do: growth, seasons, snow and rain, contact, forests, animated GLB files and React.
- **Demo.** The camera frames the giants from below with a person at their roots, and both old cherries open in bloom.

The other 13 species grow and look exactly as in 0.2.0.

## 0.2.0 — 2027-01-02

### When you upgrade

- **Install `three` yourself.** It is now an optional peer dependency, so npm no longer adds it for you: `npm install canopyforge three`. ([#11](https://github.com/dodosann2024/canopyforge/pull/11))
- **Five species look fuller.** Sycamore, oak, pine, birch and willow lost most of their leaves in small windows and at a distance. That is fixed, and oak, birch and willow are visibly fuller at full size too. ([#13](https://github.com/dodosann2024/canopyforge/pull/13))
- **Oak, birch, willow and pine grow differently.** The same seed gives another tree than before. Oaks, birches and willows fill thin sides of their crown while they grow, so they no longer have bald or one-sided crowns. Old oaks are narrower, and their limbs no longer reach the ground. The pine has a cone-shaped crown above a bare trunk. A 40-year-old birch has about half as many leaves again as before. Sycamores grow exactly as in 0.1. ([#15](https://github.com/dodosann2024/canopyforge/pull/15))
- **`applySpecies` can change the age.** A new species starts at its own usual age, for example 24 years for a cherry, unless the age differs from the preset of the old species. Switching between the five species of 0.1 works as before. ([#10](https://github.com/dodosann2024/canopyforge/pull/10))
- **`weather.dispose()` restores ground materials.** They get their dry look back and can be added to another `Weather`. ([#11](https://github.com/dodosann2024/canopyforge/pull/11))
- **`SpeciesId` has 13 members instead of 5.** TypeScript code that handles every species, such as a `Record<SpeciesId, …>`, needs the new ones.

No export of 0.1.1 was removed.

### Added

- **Forests.** `createForest` draws hundreds of trees from a few grown ones. Near trees are meshes with three levels of detail, far ones are pictures, and a triangle limit per quality level keeps the cost in check. Wind, seasons, snow and rain work on all of them. `forestTrees` lists the trees to grow, so that workers can do it. ([#9](https://github.com/dodosann2024/canopyforge/pull/9))
- **Eight species**, 13 in total: `cherry`, `maple`, `silverBirch`, `weepingWillow`, `spruce`, `palm`, `shrub` and `boxwood`. `paramApplies(species, key)` tells whether a growth parameter has an effect on a species. ([#10](https://github.com/dodosann2024/canopyforge/pull/10))
- **Contact.** `addColliders` lets spheres and capsules push branches and leaves of a tree or forest aside, and `push` hits them once. ([#12](https://github.com/dodosann2024/canopyforge/pull/12))
- **One wind for the scene.** `createWind` drives trees and forests through `setWind(wind)`. `wind.sample` returns the same wind at any place, up to 20 seconds ahead, and `windShader` provides it in GLSL for grass and flags. ([#12](https://github.com/dodosann2024/canopyforge/pull/12))
- **Animated GLB export.** `exportTreeGlb` from `canopyforge/glb` writes a tree with bones, a wind loop, and optionally growth and seasons. The files were tried in Three.js, Godot 4.8 and Blender 5.2, but not in Unity itself. ([#12](https://github.com/dodosann2024/canopyforge/pull/12))
- **React Three Fiber.** `canopyforge/r3f` has `<Tree>`, `<Forest>`, `<Weather>` and `<Collider>`, and the hooks `useTree`, `useForest`, `useWeather` and `useWind`, for Fiber 8 and 9. React is optional and not part of the other entries. ([#11](https://github.com/dodosann2024/canopyforge/pull/11), [#12](https://github.com/dodosann2024/canopyforge/pull/12))
- **TypeScript.** Every public type, option and method has a description in the declarations. They now also work with `nodenext` module resolution. ([#11](https://github.com/dodosann2024/canopyforge/pull/11))
- **`weather.removeGround(material)`** takes a ground out of the weather. ([#11](https://github.com/dodosann2024/canopyforge/pull/11))
- **Documentation site** in English and Simplified Chinese, with guides and an [API reference](https://dodosann2024.github.io/canopyforge/docs/api/tree). ([#11](https://github.com/dodosann2024/canopyforge/pull/11))
- **Six examples** that open on StackBlitz. ([#11](https://github.com/dodosann2024/canopyforge/pull/11), [#12](https://github.com/dodosann2024/canopyforge/pull/12))
- **Demo.** A Forest mode, the new species, a Touch mode with a ball, and the animated export.

### Changed

- Spruce and pine have single needles with some volume, shrubs have red stems, young silver birches have more limbs, and sycamore bark is darker. Snow covers the ground in drifts, and distant puddles are darker. ([#15](https://github.com/dodosann2024/canopyforge/pull/15))

### Fixed

- Leaves smaller than about 4 pixels no longer vanish on sycamore, oak, pine, birch and willow. ([#13](https://github.com/dodosann2024/canopyforge/pull/13))
- The "中文" button of the desktop demo stays on one line.
- The README translations and the Chinese documentation were revised.

## 0.1.1 (2026-12-31)

- New README in eight languages. The library is the same as in 0.1.0. ([#8](https://github.com/dodosann2024/canopyforge/pull/8))

## 0.1.0 (2026-12-31)

First version on npm.

- Trees that grow year by year through competition for light, with five species: sycamore, oak, pine, birch and willow. `canopyforge/core` runs the growth without Three.js. ([#4](https://github.com/dodosann2024/canopyforge/pull/4))
- Wind with springs in the branches, gust curves, and leaves that flutter on their stalks. ([#4](https://github.com/dodosann2024/canopyforge/pull/4))
- The quality levels `mobile`, `low`, `medium` and `high`. ([#4](https://github.com/dodosann2024/canopyforge/pull/4), [#5](https://github.com/dodosann2024/canopyforge/pull/5))
- Seasons with budding, autumn colour and falling leaves, and weather with snow, rain and puddles. ([#6](https://github.com/dodosann2024/canopyforge/pull/6), [#7](https://github.com/dodosann2024/canopyforge/pull/7))
