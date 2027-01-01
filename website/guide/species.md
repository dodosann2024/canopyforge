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

`SPECIES_IDS` holds all names, for example for a menu.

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

Palms, pines, spruces, silver birches and the two bushes follow growth rules of their own and ignore some parameters. `paramApplies(species, key)` tells which ones matter. Three entries have no effect at all in the current engine and only exist for saved files: `leafForm`, `detail` and `favorRising`.

## Your own bark

```js
const tree = createTree({
  bark: { map: barkColour, normalMap: barkNormal },
});
```

The textures stay yours: `tree.dispose()` does not free them.
