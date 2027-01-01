# Unity, Godot and Blender

`canopyforge/glb` saves a tree as one `.glb` file with a skeleton, a wind loop and, if you like, its growth and the four seasons.

![One maple exported once per season, in Godot](../../docs/preview/godot.jpg)

```js
import { defaultParams, growTree } from "canopyforge/core";
import { exportTreeGlb } from "canopyforge/glb";

const maple = growTree({ ...defaultParams("maple"), age: 30 });
const file = await exportTreeGlb(maple, { quality: "medium", growth: true });

const link = document.createElement("a");
link.href = URL.createObjectURL(new Blob([file], { type: "model/gltf-binary" }));
link.download = "maple.glb";
link.click();
```

`exportTreeGlb(tree.result)` exports a tree that is already on screen. You can also do it without code: in the [live demo](https://dodosann2024.github.io/canopyforge/), open the file menu and choose the animated GLB.

[Open the export example on StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/animated-glb?file=main.js)

## What is in the file

| Part | Name | Notes |
| --- | --- | --- |
| Meshes | `Wood`, `Leaves` | Skinned, four bones per vertex, in metres, y up |
| Bones | `Root`, `Trunk…`, `Limb…`, `Branch…` | 48 to 200, depending on `quality` |
| Clip | `Sway` | Wind, 6 seconds, loops without a seam |
| Clip | `Grow` | From seedling to full size, only with `growth` |
| Morph targets | `FlutterA`, `FlutterB` | Trembling leaves, moved by `Sway` |

Leaves are cards with a picture of a twig, so the file is much lighter than the live tree:

| Quality | Triangles, up to about | Bones |
| --- | --- | --- |
| `mobile` | 7,800 | 48 |
| `low` | 17,600 | 80 |
| `medium` | 43,000 | 128 |
| `high` | 87,000 | 200 |

```js
await exportTreeGlb(maple, {
  sway: { strength: 10, gustiness: 0.5, direction: [0, 1], seconds: 8 },
  growth: { seconds: 12 },
  bones: 64,
});
```

`sway: false` leaves the wind out, and `flutter: false` inside `sway` leaves out the morph targets.

## Seasons {#seasons}

A file shows one time of year, or carries several as material variants (`KHR_materials_variants`):

```js
import { exportTreeGlb, SEASONS } from "canopyforge/glb";

const autumn = await exportTreeGlb(maple, { year: SEASONS.autumn }); // one season
const all = await exportTreeGlb(maple, { variants: SEASONS }); // spring, summer, autumn, winter
```

Unity and Blender read variants, Godot does not. For Godot, export one file per season. The skeleton and the clips are the same in all of them.

## Unity

1. In the Package Manager, choose *Add package by name* and enter `com.unity.cloud.gltfast`, which is Unity's own glTF importer.
2. Drop the `.glb` file into `Assets`. It becomes a prefab, with one more for each season if the file has variants.
3. Expand the file and drag the clip `Sway` onto the tree in your scene. Unity creates an Animator Controller that plays it.

The clips are imported for Mecanim and loop by default. For `Grow`, make a copy of the clip and turn off *Loop Time*. To load files while the game runs, use the legacy animation component that glTFast adds:

```csharp
var gltf = new GLTFast.GltfImport();
await gltf.Load(url);
var instantiator = new GLTFast.GameObjectInstantiator(gltf, transform);
await gltf.InstantiateMainSceneAsync(instantiator);

var tree = instantiator.SceneInstance;
tree.LegacyAnimation.Play("Sway");
await tree.MaterialsVariantsControl.ApplyMaterialsVariantAsync(2); // autumn
```

::: info Not tried in Unity itself
These steps follow the documentation and the source code of glTFast 6.20. The files pass the Khronos validator and were tried in Three.js, Godot 4.8 and Blender 5.2, but not in the Unity editor. Please [open an issue](https://github.com/dodosann2024/canopyforge/issues) if something differs.
:::

## Godot

1. Copy the `.glb` file into the project. Godot imports it as a scene.
2. Double-click it, select `Sway` in the import window, set *Loop Mode* to *Linear*, and choose *Reimport*.
3. Put the scene into yours and play the clip:

```gdscript
var player: AnimationPlayer = $maple.find_child("AnimationPlayer")
player.get_animation("Sway").loop_mode = Animation.LOOP_LINEAR # instead of step 2
player.play("Sway")
player.seek(randf() * 6.0) # so that not all trees move alike
```

To let it grow first, call `player.play("Grow")` and then `player.queue("Sway")`.

## Blender

Choose *File → Import → glTF 2.0*. `Sway` and `Grow` arrive as actions on the armature and as shape keys on the leaves. Pick one in the Action Editor, or unmute its track in the Nonlinear Animation editor. With variants, all seasons come along as materials of the leaves.

## Three.js

```js
const gltf = await new GLTFLoader().loadAsync("maple.glb");
const mixer = new THREE.AnimationMixer(gltf.scene);
mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, "Sway")).play();
gltf.scene.traverse((item) => (item.frustumCulled = false)); // bones move it out of its resting bounds
```

In Three.js you usually want `createTree` instead: it has single leaves, real wind and every time of year.

## Workers and Node.js {#node}

Exporting takes one to five seconds and blocks the page meanwhile. It also runs in a [worker](./performance#grow-in-a-worker).

Node.js has no canvas, so give it one. The bark photo of some species cannot be read there either; without `bark`, their wood has a plain colour:

```js
import { createCanvas } from "@napi-rs/canvas";
import { readFile, writeFile } from "node:fs/promises";

globalThis.OffscreenCanvas = class {
  constructor(width, height) {
    return createCanvas(width, height);
  }
};

const bark = { map: await readFile("bark.jpg") };
await writeFile("maple.glb", new Uint8Array(await exportTreeGlb(maple, { bark })));
```
