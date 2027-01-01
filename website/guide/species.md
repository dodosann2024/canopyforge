# Species and parameters

![The species presets](../../docs/preview/species.jpg)

```js
const cherry = createTree({ species: "cherry", seed: 4, age: 20 });
```

| `species` | Tree | Notes |
| --- | --- | --- |
| `"sycamore"` | Sycamore | The default. Broad crown with clear limbs. |
| `"oak"` | Oak | Broad, round crown on a strong trunk. |
| `"birch"`, `"willow"` | Birch, willow | Broad crowns. For the classic slender and weeping shapes use `silverBirch` and `weepingWillow`. |
| `"pine"` | Pine | Conical crown above a bare lower trunk, with long needles. Evergreen. |
| `"cherry"` | Cherry | Pink blossom in April before the leaves come. |
| `"maple"` | Maple | Dense crown, strong orange and red in October. |
| `"silverBirch"` | Silver birch | White bark, yellow in autumn. |
| `"weepingWillow"` | Weeping willow | Shoots hang almost to the ground. |
| `"spruce"` | Spruce | Conical crown down to the ground. Evergreen. |
| `"palm"` | Palm | One bare trunk with fronds. Evergreen. |
| `"shrub"` | Shrub | Loose bush with red stems, about 2 m tall. |
| `"boxwood"` | Boxwood | Dense bush, about 1 m tall. Evergreen. |
| `"grandSakura"` | Grand sakura | Monumental old cherry, 18 m tall and 36 m wide. Long, dark boughs sweep low over the ground below an even dome of blossom. |
| `"ancientSakura"` | Ancient sakura | Old cherry, asymmetric on purpose: a high, round dome toward −x and a long, low wing toward +x. |
| `"worldTree"` | World tree | 44 m tall and 90 m wide, with a fluted trunk, buttress roots, vines and aerial roots. Evergreen. |

`SPECIES_IDS` holds all names, for example for a menu.

## The giants

`grandSakura`, `ancientSakura` and `worldTree` are many times larger than the other species, so give the camera more distance and range:

```js
const tree = createTree({ species: "worldTree", quality: "medium" });
camera.far = 600;
camera.position.set(50, 8, 125);
camera.lookAt(0, tree.result.height * 0.45, 0);
```

- Both cherries bloom at `setYear(0.28)`, drop their petals in the two weeks after that, are green in summer and orange in autumn, and show their dark boughs in winter.
- The vines of the world tree swing like pendulums. Colliders and `push` move them too, and an animated GLB gives the longest ones bones named `Vine1`, `Vine2` and so on.
- `ancientSakura` looks best from +z, the side of the photo it was modelled on. Turn it with `tree.object.rotation.y`. Its crown leans the same way with every seed.
- They have several times more triangles than other trees: the world tree has about 0.5 million at `mobile` and 1.7 million at `medium`. Use one or two in a scene. For more, use [`createForest`](./forests), which spaces them by the width of their crowns.

## Shape a tree

Every growth parameter can be passed to `createTree`. What you leave out comes from the preset. The crown is the outcome of a competition for light, so parameters change how the tree grows, not its outline.

| To get | Change |
| --- | --- |
| Another tree of the same kind | `seed` |
| A younger or older tree | `age` |
| A bigger tree at the same age | `growLength` |
| More upright or more spreading branches | `addAngle`, `addUp`, `turnUp` |
| A straighter main trunk | raise `favorEnd`, lower `addFork` |
| Separate clumps of leaves with gaps | raise `favorBright` |
| A thinner inner crown | raise `shadeArea` |
| Crooked branches | `turnRandom` |
| Hanging limbs | `bendMass` |
| A thicker trunk | raise `thickenJoin` or `thickenDeadwood` |

```js
const windswept = createTree({ species: "oak", age: 45, turnRandom: 14, bendMass: 0.9 });
```

Sensible ranges are in `PARAM_LIMITS`. All parameters are listed in the [API reference](../api/species#TreeParams).

Palms, pines, spruces, silver birches, the two bushes and the three giants follow growth rules of their own and ignore some parameters. `paramApplies(species, key)` tells which ones matter. Three entries have no effect at all in the current engine and only exist for saved files: `leafForm`, `detail` and `favorRising`.

## Your own bark

```js
const tree = createTree({
  bark: { map: barkColour, normalMap: barkNormal },
});
```

The textures stay yours: `tree.dispose()` does not free them.
