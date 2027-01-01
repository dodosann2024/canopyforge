import * as THREE from "three";
import type { ForestLayout } from "../core/forest";
import { Rng } from "../core/rng";
import { AUTUMN, autumnPalette, BLOSSOM, foliageShare, isEvergreen, LEAF_YEAR } from "../core/season";
import { SPECIES } from "../core/species";
import type { SpeciesId } from "../core/types";
import type { TreeParts } from "./forestParts";
import { DITHER, type ForestUniforms, type KindUniforms } from "./forestShaders";
import { addVelocity, float, isHardy, replace, rgb, SPECIES_PARS, type Shader, type VelocityUniforms } from "./shaders";

/** Trees around the camera that loose leaves come from. */
const SOURCES = 24;
/** Side of the square below a tree, in crown radii. */
const SPREAD = 2.5;

const PETAL: [number, number, number] = [0.78, 0.5, 0.62];

/** What lies below a species: colour of its leaves, and 0 nothing, 1 leaves of the usual colours, 2 of its own, 3 petals in spring as well. Without a colour of its own, the first number is 1 for evergreens. */
export function litterOf(species: SpeciesId): [number, number, number, number] {
  const green = isEvergreen(species) ? 1 : 0;
  if (isHardy(species)) return [green, 0, 0, 0];
  const { autumn, blossom } = SPECIES[species];
  if (!autumn) return [green, 0, 0, 1];
  const { yellow, orange, red } = autumnPalette(species);
  const t = Math.min(1, Math.max(0, 0.42 + autumn.lean));
  const [a, b, k] = t < 0.5 ? [yellow, orange, t * 2] : [orange, red, t * 2 - 1];
  return [...([0, 1, 2].map((c) => a[c] + (b[c] - a[c]) * k) as [number, number, number]), blossom ? 3 : 2];
}

/**
 * What a tree leaves on the ground: the soft shadow of its crown where no shadow
 * map reaches, and fallen leaves in autumn. One draw for the whole forest.
 */
export class ForestFloor {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>;
  private readonly uniforms = {
    /** Leaves on the ground, snow on the ground, strength of the sun. */
    uFloor: { value: new THREE.Vector3(0, 0, 1) },
    uPetals: { value: 0 },
  };

  constructor(forest: ForestUniforms, view: VelocityUniforms | null) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1], 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    geometry.setIndex([0, 2, 1, 1, 2, 3]);
    const material = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    material.onBeforeCompile = (shader: Shader) => {
      Object.assign(shader.uniforms, forest, this.uniforms);
      shader.vertexShader = replace(
        shader.vertexShader,
        "void main() {",
        /* glsl */ `
        attribute vec4 iFoot;  // foot, half the side of the square
        attribute vec4 iRise;  // ground at the corners, relative to the foot
        attribute vec4 iCrown; // middle, radius and half height of the crown, random number
        attribute vec4 iLitter; // see litterOf
        varying vec4 cfLitter;
        uniform vec3 cfSunward;
        varying vec2 cfSpot;
        varying vec2 cfWorld;
        varying vec4 cfSun_;
        varying float cfOwn;
        void main() {`,
      );
      shader.vertexShader = replace(
        shader.vertexShader,
        "#include <begin_vertex>",
        /* glsl */ `
        vec2 corner = position.xz * 0.5 + 0.5;
        float rise = mix(mix(iRise.x, iRise.y, corner.x), mix(iRise.z, iRise.w, corner.x), corner.y);
        vec3 transformed = iFoot.xyz + vec3(position.x * iFoot.w, rise + 0.03, position.z * iFoot.w);
        cfSpot = position.xz * iFoot.w;
        cfWorld = transformed.xz;
        // The crown is an ellipsoid. Its shadow on level ground is an ellipse, longer the lower the sun.
        float low = max(cfSunward.y, 0.25);
        vec2 slant = cfSunward.xz / low;
        float len = length(slant);
        cfSun_ = vec4(-slant * iCrown.x * 0.75, iCrown.y, sqrt(iCrown.y * iCrown.y + len * len * iCrown.z * iCrown.z));
        cfOwn = iCrown.w;
        cfLitter = iLitter;`,
      );
      shader.fragmentShader = replace(
        shader.fragmentShader,
        "void main() {",
        /* glsl */ `
        uniform vec3 uFloor;
        uniform float uPetals;
        varying vec4 cfLitter;
        uniform vec3 cfShade;
        uniform vec3 cfSunward;
        varying vec2 cfSpot;
        varying vec2 cfWorld;
        varying vec4 cfSun_;
        varying float cfOwn;
        ${DITHER}
        float cfHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float cfSmooth(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(cfHash(i), cfHash(i + vec2(1.0, 0.0)), f.x), mix(cfHash(i + vec2(0.0, 1.0)), cfHash(i + 1.0), f.x), f.y);
        }
        void main() {`,
      );
      shader.fragmentShader = replace(
        shader.fragmentShader,
        "#include <map_fragment>",
        /* glsl */ `
        vec2 along = length(cfSunward.xz) > 1e-3 ? normalize(cfSunward.xz) : vec2(1.0, 0.0);
        vec2 off = cfSpot - cfSun_.xy;
        vec2 e = vec2(dot(off, along) / cfSun_.w, dot(off, vec2(-along.y, along.x)) / cfSun_.z);
        float mapped = cfShade.z > 0.0 ? 1.0 - smoothstep(0.72, 0.96, distance(cfWorld, cfShade.xy) / cfShade.z) : 0.0;
        float edge = max(abs(cfSpot.x), abs(cfSpot.y));
        float shadow = (1.0 - smoothstep(0.35, 1.05, length(e))) * 0.62 * uFloor.z * (1.0 - mapped);
        // Dark, damp ground right below the crown, whatever the sun does.
        float reach = length(cfSpot) / cfSun_.z;
        shadow = max(shadow, (1.0 - smoothstep(0.1, 1.0, reach)) * 0.3) * (1.0 - uFloor.y * 0.6);
        vec3 tint = vec3(0.012, 0.016, 0.012);
        float cover = 0.0;
        float fallen_ = cfLitter.w > 2.5 ? max(uFloor.x, uPetals) : cfLitter.w > 0.5 ? uFloor.x : 0.0;
        if (fallen_ > 0.0) {
          // Leaves far away melt into a carpet.
          float blur = clamp(length(fwidth(cfWorld)) * 9.0, 0.0, 1.0);
          vec2 cell = floor(cfWorld * 7.0);
          float one = cfHash(cell);
          vec2 at = fract(cfWorld * 7.0) - 0.5 - (vec2(cfHash(cell + 7.0), cfHash(cell + 13.0)) - 0.5) * 0.5;
          float turn = one * 6.2832;
          at = vec2(at.x * cos(turn) + at.y * sin(turn), at.y * cos(turn) - at.x * sin(turn));
          float leaf = 1.0 - smoothstep(0.30, 0.36, length(at * vec2(1.0, 1.5)));
          float dense = fallen_ * (1.0 - smoothstep(0.25, 1.15, reach)) * (1.0 - uFloor.y);
          cover = mix(leaf * step(cfHash(cell + 3.0), dense), dense * 0.42, blur);
          float hue = mix(cfHash(cell + 21.0), 0.45, blur) * 0.6 + fract(cfOwn * 3.3) * 0.4;
          vec3 fallen = hue < 0.5 ? mix(${rgb(AUTUMN.yellow)}, ${rgb(AUTUMN.orange)}, hue * 2.0) : mix(${rgb(AUTUMN.orange)}, ${rgb(AUTUMN.brown)}, hue * 2.0 - 1.0);
          if (cfLitter.w > 1.5) fallen = mix(fallen, cfLitter.rgb * (0.65 + 0.7 * hue), 0.75);
          if (uPetals > uFloor.x) fallen = ${rgb(PETAL)};
          tint = mix(tint, fallen * 0.8 * (1.0 - shadow * 0.7), cover);
        }
        float filled = mix(shadow, 1.0, cover);
        if (uFloor.y > 0.0) {
          // Crowns catch snow, above all those with needles. Below them it lies thin, and the ground shows through.
          float green = cfLitter.w < 1.5 ? cfLitter.x : 0.0;
          float ragged = cfSmooth(cfWorld * 0.9) * 0.6 + cfSmooth(cfWorld * 3.1 + 7.0) * 0.4;
          float thin = (1.0 - smoothstep(0.1, mix(0.55, 1.05, green), reach + (ragged - 0.5) * 0.5)) * mix(0.5, 0.95, green) * smoothstep(0.0, 0.2, uFloor.y) * (1.0 - 0.4 * uFloor.y);
          thin *= 0.45 + 0.55 * smoothstep(0.3, 0.75, cfSmooth(cfWorld * 5.3) * 0.5 + ragged * 0.5);
          tint = mix(tint, vec3(0.105, 0.082, 0.06), thin / max(1e-3, thin + filled));
          filled = 1.0 - (1.0 - filled) * (1.0 - thin);
        }
        diffuseColor = vec4(tint, filled * (1.0 - smoothstep(0.92, 1.0, edge / (cfSun_.z * ${float(SPREAD)}))));
        if (diffuseColor.a < 0.004) discard;`,
      );
    };
    material.customProgramCacheKey = () => "cf-forest-floor";
    if (view) {
      addVelocity(material, view);
      // Nothing moves here, and blending would mix the motion of the ground with it.
      const inner = material.onBeforeCompile;
      material.onBeforeCompile = (shader, renderer) => {
        inner.call(material, shader, renderer);
        shader.fragmentShader = shader.fragmentShader.replace(/cfVelocity = [^;]+;/, "cfVelocity = vec4(0.0);");
      };
      material.customProgramCacheKey = () => "cf-forest-floor-1";
    }
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.renderOrder = -1;
    this.mesh.name = "ForestFloor";
  }

  place(layout: ForestLayout, parts: TreeParts[], height: ((x: number, z: number) => number) | undefined, litter: [number, number, number, number][]): void {
    const n = layout.count;
    const foot = new Float32Array(n * 4);
    const rise = new Float32Array(n * 4);
    const crown = new Float32Array(n * 4);
    const fallen = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const [x, y, z] = layout.position.subarray(i * 3, i * 3 + 3);
      const [middle, radius, half] = parts[layout.tree[i]].crown.map((v) => v * layout.scale[i]);
      const side = radius * SPREAD;
      foot.set([x, y, z, side], i * 4);
      if (height) rise.set([height(x - side, z - side), height(x + side, z - side), height(x - side, z + side), height(x + side, z + side)].map((h) => h - y), i * 4);
      crown.set([middle, radius, half, layout.seed[i]], i * 4);
      fallen.set(litter[layout.tree[i]], i * 4);
    }
    const { geometry } = this.mesh;
    // Freeing the old buffers happens with the geometry.
    geometry.dispose();
    geometry.setAttribute("iFoot", new THREE.InstancedBufferAttribute(foot, 4));
    geometry.setAttribute("iRise", new THREE.InstancedBufferAttribute(rise, 4));
    geometry.setAttribute("iCrown", new THREE.InstancedBufferAttribute(crown, 4));
    geometry.setAttribute("iLitter", new THREE.InstancedBufferAttribute(fallen, 4));
    geometry.instanceCount = n;
    this.mesh.visible = n > 0;
  }

  setYear(year: number | null): void {
    // What came down in autumn stays until it rots or the snow covers it.
    const down = year === null ? 0 : year > 0.5 ? 1 - foliageShare(year) : Math.max(0, 1 - year / 0.22) * 0.6;
    this.uniforms.uFloor.value.x = down * 0.85;
    const ramp = (a: number, b: number): number => Math.min(1, Math.max(0, ((year ?? 0) - a) / (b - a)));
    const last = BLOSSOM.fall + BLOSSOM.fallSpread;
    this.uniforms.uPetals.value = 0.9 * ramp(BLOSSOM.fall, last) * (1 - ramp(last + 0.03, last + 0.11));
  }

  setSnow(cover: number, overcast: number): void {
    this.uniforms.uFloor.value.y = Math.min(1, cover * 2);
    this.uniforms.uFloor.value.z = 1 - overcast * 0.9;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}

/** Leaves on their way down from the trees around the camera. They follow a fixed path, so the CPU only names the trees. */
export class FallingLeaves {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>;
  private readonly uniforms = {
    uFrom: { value: Array.from({ length: SOURCES }, () => new THREE.Vector4()) },
    uCrowns: { value: Array.from({ length: SOURCES }, () => new THREE.Vector3(1, 1, 1)) },
    /** Time, wind speed, share of the leaves in the air, size. */
    uAir: { value: new THREE.Vector4() },
    uPetal: { value: 0 },
  };
  private readonly size: number;

  constructor(forest: ForestUniforms, kind: KindUniforms, count: number, size: number, view: VelocityUniforms | null, defines: Record<string, string>) {
    this.size = size;
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0, -0.5, 0, 0, 0.5, 0, 0.5, 0, 0], 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    const rng = new Rng(991);
    geometry.setAttribute("iOwn", new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, () => rng.next()), 4));
    geometry.instanceCount = count;
    const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75 });
    material.defines = { ...material.defines, ...defines };
    material.onBeforeCompile = (shader: Shader) => {
      Object.assign(shader.uniforms, this.uniforms, { cfWind: forest.cfWind, cfHabit: kind.cfHabit });
      let v = replace(
        shader.vertexShader,
        "void main() {",
        /* glsl */ `
        attribute vec4 iOwn;
        uniform vec4 uFrom[${SOURCES}];
        uniform vec3 uCrowns[${SOURCES}];
        uniform vec4 uAir;
        uniform vec3 cfWind;
        uniform vec2 cfHabit;
        varying vec2 cfHue;
        void main() {
          int from = int(iOwn.x * ${float(SOURCES)} * 0.9999);
          vec4 tree = uFrom[from];
          vec3 crown = uCrowns[from];
          float speed = 0.8 + 0.7 * iOwn.y;
          float high = (crown.x + (iOwn.z * 2.0 - 1.0) * crown.z * 0.9);
          float time = (high + 0.6) / speed;
          float since = mod(uAir.x + iOwn.w * 97.0, time + 2.0);
          float lap = floor((uAir.x + iOwn.w * 97.0) / (time + 2.0));
          float dice = fract(iOwn.y * 13.7 + lap * 0.618);
          float shown = tree.w * step(fract(iOwn.z * 7.1 + lap * 0.381), uAir.z) * step(since, time) * smoothstep(0.0, 0.3, since);
          float angle = dice * 6.2832;
          vec3 at = tree.xyz + vec3(cos(angle), 0.0, sin(angle)) * crown.y * sqrt(fract(iOwn.x * 531.0));
          at.y += high - since * speed;
          at += cfWind * uAir.y * 0.42 * since;
          float swing = since * (2.2 + iOwn.y * 1.5) + iOwn.w * 6.2832;
          at.xz += vec2(sin(swing), cos(swing * 0.83)) * 0.35;
          vec3 spin = vec3(swing * 1.7, angle + since, swing * 1.1);
          float ca = cos(spin.x), sa = sin(spin.x), cb = cos(spin.y), sb = sin(spin.y);
          mat3 turn = mat3(cb, 0.0, -sb, sb * sa, ca, cb * sa, sb * ca, -sa, cb * ca);
          cfHue = vec2(clamp(dice * 0.8 + cfHabit.y, 0.0, 1.0), 0.75 + 0.5 * iOwn.z);`,
      );
      v = replace(v, "#include <beginnormal_vertex>", "vec3 objectNormal = turn * normal;");
      shader.vertexShader = replace(v, "#include <begin_vertex>", "vec3 transformed = at + turn * (position * vec3(0.8, 1.0, 1.0)) * uAir.w * shown;");
      shader.fragmentShader = replace(shader.fragmentShader, "void main() {", `${SPECIES_PARS}\nuniform float uPetal;\nvarying vec2 cfHue;\nvoid main() {`);
      shader.fragmentShader = replace(
        shader.fragmentShader,
        "#include <map_fragment>",
        `diffuseColor.rgb = (cfHue.x < 0.5 ? mix(CF_YELLOW, CF_ORANGE, cfHue.x * 2.0) : mix(CF_ORANGE, CF_RED, cfHue.x * 2.0 - 1.0)) * cfHue.y;\nif (uPetal > 0.5) diffuseColor.rgb = ${rgb(PETAL)} * cfHue.y;`,
      );
      if (view) {
        Object.assign(shader.uniforms, view);
        shader.vertexShader = shader.vertexShader.replace("void main() {", "uniform mat4 cfViewBefore;\nvarying vec4 cfClipNow;\nvarying vec4 cfClipBefore;\nvoid main() {").replace(/}\s*$/, "cfClipNow = gl_Position; cfClipBefore = cfViewBefore * modelMatrix * vec4(transformed, 1.0);\n}");
        shader.fragmentShader = shader.fragmentShader
          .replace("void main() {", "layout(location = 1) out highp vec4 cfVelocity;\nvarying vec4 cfClipNow;\nvarying vec4 cfClipBefore;\nvoid main() {")
          .replace(/}\s*$/, "cfVelocity = vec4((cfClipNow.xy / cfClipNow.w - cfClipBefore.xy / cfClipBefore.w) * 0.5, cfClipNow.w, 1.0);\n}");
      }
    };
    material.customProgramCacheKey = () => `cf-forest-leaves-${view ? 1 : 0}`;
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = "ForestLeaves";
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.visible = false;
  }

  /** @param focus middle of the interesting area in the space of the forest */
  step(layout: ForestLayout, parts: TreeParts[], species: SpeciesId[], focus: THREE.Vector3, year: number | null, wind: number, time: number): void {
    const [first, last] = [LEAF_YEAR.turn + LEAF_YEAR.fall, LEAF_YEAR.turn + LEAF_YEAR.turnSpread + LEAF_YEAR.fall + LEAF_YEAR.fallSpread];
    // In spring it is petals that fall, from the trees that had flowers.
    const petals = year !== null && year < 0.5 && species.some((id) => SPECIES[id].blossom);
    const t = year === null ? -1 : petals ? (year - BLOSSOM.fall + 0.01) / (BLOSSOM.fallSpread + 0.02) : (year - first) / (last - first);
    const share = t <= 0 || t >= 1 ? 0 : Math.min(1, Math.sin(t * Math.PI) * 1.2) * Math.min(1, 0.55 + wind * 0.05);
    this.mesh.visible = share > 0.01 && layout.count > 0;
    if (!this.mesh.visible) return;
    const { position, scale, tree } = layout;
    const near: { i: number; d: number }[] = [];
    for (let i = 0; i < layout.count; i++) {
      if (petals ? !SPECIES[species[tree[i]]].blossom : isEvergreen(species[tree[i]])) continue;
      const d = Math.hypot(position[i * 3] - focus.x, position[i * 3 + 2] - focus.z);
      if (near.length === SOURCES && d >= near[SOURCES - 1].d) continue;
      let k = near.length;
      while (k > 0 && near[k - 1].d > d) k--;
      near.splice(k, 0, { i, d });
      near.length = Math.min(near.length, SOURCES);
    }
    // A tree keeps its slot while it stays close, or its leaves would jump to another one.
    const { uFrom, uCrowns, uAir } = this.uniforms;
    const wanted = new Set(near.map(({ i }) => i));
    this.slots = this.slots.map((i) => (wanted.delete(i) ? i : -1));
    const fresh = wanted.values();
    for (let k = 0; k < SOURCES; k++) {
      if (this.slots[k] < 0) this.slots[k] = fresh.next().value ?? -1;
      const i = this.slots[k];
      if (i < 0) {
        uFrom.value[k].w = 0;
        continue;
      }
      uFrom.value[k].set(position[i * 3], position[i * 3 + 1], position[i * 3 + 2], 1);
      const [middle, radius, half] = parts[tree[i]].crown;
      uCrowns.value[k].set(middle, radius, half).multiplyScalar(scale[i]);
    }
    uAir.value.set(time, wind, share, petals ? 0.032 : this.size);
    this.uniforms.uPetal.value = petals ? 1 : 0;
  }

  /** Trees behind the entries of `uFrom`. */
  private slots: number[] = new Array<number>(SOURCES).fill(-1);

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}
