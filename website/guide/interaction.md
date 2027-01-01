# Characters and game wind

Branches and leaves give way to moving bodies and swing back. One wind can drive everything in a scene, from the trees to the dust in the air.

![A ball rolls through a bush, which closes behind it](../../docs/preview/contact.webp)

[Open the interaction example on StackBlitz](https://stackblitz.com/github/dodosann2024/canopyforge/tree/main/examples/interaction?file=main.js)

## Push branches aside

Give a tree or a forest the spheres and capsules that should touch it. They are read on every `update`, so you only have to move them:

```js
const body = {
  start: new THREE.Vector3(0, 0.35, 0), // middle of the lower ball
  end: new THREE.Vector3(0, 1.45, 0), // middle of the upper ball
  radius: 0.35,
};
const ball = { center: mesh.position, radius: 0.4 };

forest.addColliders([body, ball]);
tree.addColliders([ball]);

// In the animation loop, before the update of the trees:
body.start.copy(player.position).setY(0.35);
body.end.copy(player.position).setY(1.45);
```

`THREE.Sphere` and the `Capsule` from `three/addons/math/Capsule.js` can be passed as they are. `removeColliders(list)` takes some away, `removeColliders()` takes all.

- Bushes and thin twigs yield at once. Thick limbs hold against a push of up to `force` newtons, 250 unless you set it, and trunks barely move.
- Nothing stops your character. Use your physics engine for that; `forest.placement` has the position of every trunk.
- In a forest, only trees near enough to be drawn as meshes react. Far ones are flat pictures.
- Up to 8 bodies part the leaves of a tree at the same moment. Branches feel all of them.
- The first collider takes a short moment to prepare. Call `addColliders([])` behind a loading screen to get that done early.

## Hit a tree

```js
tree.push(hit.point, new THREE.Vector3(0, 0, -40));
forest.push([12, 1, 5], [60, 0, 0], 1.5);
```

The impulse is in newton seconds: a thrown ball has about 10, a tackle about 300. The last value is how far around the point it acts, in metres. Everything there is knocked aside once and swings back.

## One wind for the scene {#one-wind}

```js
import { createWind } from "canopyforge";

const wind = createWind({ direction: [1, 0, 0.3], strength: 5, gustiness: 0.4 });
tree.setWind(wind);
forest.setWind(wind);

wind.set({ strength: 12 }); // at any time
wind.gust({ peak: 20, length: 3 }); // one gust through the scene

// In the animation loop:
wind.update(dt); // before the trees
tree.update(dt);
forest.update(dt, camera);
```

Gusts come in at `origin` and cross the scene at `gustSpeed`. To play a fixed sequence, pass a `curve`, as in `tree.setWind`.

## Ask for the wind anywhere {#sample}

`wind.sample(position, time)` returns the velocity in m/s at a place in world space. It is the same wind that bends the trees there, gusts and eddies included:

```js
const air = new THREE.Vector3();

for (const leaf of leaves) {
  wind.sample(leaf.position, wind.time, air); // the third argument avoids a new object
  leaf.velocity.lerp(air, 1 - Math.exp(-3 * dt));
}

const soon = wind.sample(flag.position, wind.time + 2); // a forecast
```

The time is in seconds of `wind.time`, from 30 seconds ago to 20 seconds ahead. A forecast holds until somebody changes the wind. It uses no random numbers, so clients of a multiplayer game that set the same options and the same gusts at the same `wind.time` get the same wind.

Without a shared wind, `tree.sampleWind(position)` and `forest.sampleWind(position)` tell what their own wind does right now.

## The same wind in a shader {#shader}

For thousands of blades of grass, let the graphics card do it:

```js
import { windShader } from "canopyforge";

const breeze = windShader(wind);
grass.material.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, breeze.uniforms);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\n${breeze.glsl}`)
    .replace("#include <project_vertex>", `
      vec4 spot = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
      spot.xyz += windAt(spot.xyz, 0.0) * 0.2 * position.y * position.y;
      vec4 mvPosition = viewMatrix * spot;
      gl_Position = projectionMatrix * mvPosition;`);
};

breeze.update(); // once per frame, after wind.update
```

`windAt(position, ground)` returns the velocity in world space; `ground` is the height of the ground below. This example is for an `InstancedMesh`.

## In React

`<Collider>` goes inside whatever moves, and `useWind` makes the shared wind. See the [React guide](./react#touch-and-wind).
