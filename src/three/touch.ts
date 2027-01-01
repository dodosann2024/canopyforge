import * as THREE from "three";
import { DEFAULT_FORCE, MAX_PARTED, PART, place, TOUCH_GRID, type Body, type Collider, type TouchField } from "../core/contact";

/** A collider that jumps farther than this between two frames was moved by hand, and does not sweep what lies between. */
const JUMP = 4;

export interface BodyUniforms {
  /** Ends of each body and its radius: first ends, second ends, then both one frame earlier. */
  cfBodies: THREE.IUniform<Float32Array>;
  cfBodyCount: THREE.IUniform<number>;
}

export const bodyUniforms = (): BodyUniforms => ({ cfBodies: { value: new Float32Array(MAX_PARTED * 16) }, cfBodyCount: { value: 0 } });

const f = (x: number): string => x.toFixed(5);

/** Mirrors partLeaves in core/contact.ts. */
export const PART_PARS = /* glsl */ `
#ifdef CF_TOUCH
uniform vec4 cfBodies[${MAX_PARTED * 4}];
uniform int cfBodyCount;
void cfPart(bool before, float free, inout vec3 p) {
  int from = before ? ${MAX_PARTED * 2} : 0;
  for (int i = 0; i < ${MAX_PARTED}; i++) {
    if (i >= cfBodyCount) break;
    vec4 a = cfBodies[from + i];
    vec3 run = cfBodies[from + i + ${MAX_PARTED}].xyz - a.xyz;
    vec3 away = p - a.xyz;
    away -= run * clamp(dot(away, run) / max(dot(run, run), 1e-9), 0.0, 1.0);
    float l = length(away);
    float reach = a.w * ${f(PART.reach)};
    if (l < reach) p += away * (min(${f(PART.most)}, a.w - l * a.w / reach) * free / max(l, 1e-4));
  }
}
#endif
`;

export interface FieldUniforms {
  /** Cells of a `TouchField`, now and one frame earlier. */
  cfField: THREE.IUniform<THREE.Texture | null>;
  cfFieldBefore: THREE.IUniform<THREE.Texture | null>;
  /** Corners of the box that holds all movement. */
  cfFieldLow: THREE.IUniform<THREE.Vector3>;
  cfFieldHigh: THREE.IUniform<THREE.Vector3>;
}

const { size: GRID, cell: CELL, texture: WIDTH } = TOUCH_GRID;

/** Mirrors TouchField.at in core/contact.ts. */
export const FIELD_PARS = /* glsl */ `
#ifdef CF_TOUCH
uniform highp sampler2D cfField;
uniform highp sampler2D cfFieldBefore;
uniform vec3 cfFieldLow;
uniform vec3 cfFieldHigh;
vec4 cfCellAt(bool before, ivec3 c) {
  int i = (c.x & ${GRID[0] - 1}) + (c.z & ${GRID[2] - 1}) * ${GRID[0]} + (c.y & ${GRID[1] - 1}) * ${GRID[0] * GRID[2]};
  ivec2 at = ivec2(i % ${WIDTH}, i / ${WIDTH});
  vec4 v = before ? texelFetch(cfFieldBefore, at, 0) : texelFetch(cfField, at, 0);
  int owner = ((c.x >> 5) & 127) + ((c.z >> 5) & 127) * 128 + ((c.y >> 4) & 15) * 16384 + 1;
  return abs(v.w - float(owner)) < 0.5 ? v : vec4(0.0);
}
vec3 cfFieldAt(bool before, vec3 p) {
  if (any(lessThan(p, cfFieldLow)) || any(greaterThan(p, cfFieldHigh))) return vec3(0.0);
  vec3 q = p / ${f(CELL)} - 0.5;
  ivec3 low = ivec3(floor(q));
  vec3 t = q - vec3(low);
  vec3 sum = vec3(0.0);
  for (int k = 0; k < 8; k++) {
    ivec3 o = ivec3(k & 1, (k >> 1) & 1, k >> 2);
    vec3 w = mix(1.0 - t, t, vec3(o));
    sum += cfCellAt(before, low + o).xyz * (w.x * w.y * w.z);
  }
  return sum;
}
#endif
`;

/** The cells of a `TouchField` on the graphics card. Two textures take turns, so last frame needs no second upload. */
export class FieldTexture {
  private readonly textures: [THREE.DataTexture, THREE.DataTexture];
  private slot = 0;
  private stale = 0;

  constructor(
    private readonly field: TouchField,
    private readonly uniforms: FieldUniforms,
  ) {
    const make = (): THREE.DataTexture => {
      const texture = new THREE.DataTexture(new Float32Array(WIDTH * WIDTH * 4), WIDTH, WIDTH, THREE.RGBAFormat, THREE.FloatType);
      texture.needsUpdate = true;
      return texture;
    };
    this.textures = [make(), make()];
    [uniforms.cfField.value, uniforms.cfFieldBefore.value] = this.textures;
  }

  upload(): void {
    // After everything has come to rest both textures have to learn about it once.
    this.stale = this.field.still ? this.stale - 1 : 2;
    if (this.stale < 0) return;
    const { uniforms, field } = this;
    uniforms.cfFieldBefore.value = this.textures[this.slot];
    this.slot = 1 - this.slot;
    const texture = this.textures[this.slot];
    (texture.image.data as unknown as Float32Array).set(field.data);
    texture.needsUpdate = true;
    uniforms.cfField.value = texture;
    uniforms.cfFieldLow.value.fromArray(field.low);
    uniforms.cfFieldHigh.value.fromArray(field.high);
  }

  dispose(): void {
    for (const texture of this.textures) texture.dispose();
  }
}

/** The colliders of a tree or a forest, and where they are in its space. */
export class Bodies {
  /** Those within reach, nearest first. */
  near: Body[] = [];
  private readonly all = new Map<Collider, Body | null>();

  constructor(readonly uniforms: BodyUniforms) {}

  add(colliders: Iterable<Collider>): void {
    for (const collider of colliders) if (!this.all.has(collider)) this.all.set(collider, null);
  }

  remove(colliders: Iterable<Collider> = [...this.all.keys()]): void {
    for (const collider of colliders) this.all.delete(collider);
  }

  /**
   * Read where the colliders are now.
   * @param distance how far a body is away; above 0 it is left out
   */
  update(object: THREE.Object3D, distance: (body: Body) => number): void {
    this.near = [];
    const { value } = this.uniforms.cfBodies;
    if (this.all.size === 0) {
      this.uniforms.cfBodyCount.value = 0;
      return;
    }
    const inverse = object.matrixWorld.clone().invert();
    const shrink = inverse.getMaxScaleOnAxis();
    const p = new THREE.Vector3();
    const away = new Map<Body, number>();
    for (const [collider, known] of this.all) {
      const body = known ?? { now: new Float64Array(6), before: new Float64Array(6), radius: 0, force: 0 };
      const ends = "center" in collider ? [collider.center, collider.center] : [collider.start, collider.end];
      body.before.set(body.now);
      ends.forEach((end, i) => body.now.set(p.set(...place(end)).applyMatrix4(inverse).toArray(), i * 3));
      const jump = Math.hypot(body.now[0] - body.before[0], body.now[1] - body.before[1], body.now[2] - body.before[2]);
      if (!known || jump > JUMP * shrink) body.before.set(body.now);
      body.radius = Math.max(0, collider.radius) * shrink;
      body.force = Math.max(0, collider.force ?? DEFAULT_FORCE);
      if (!known) this.all.set(collider, body);
      const d = body.radius > 0 ? distance(body) : Infinity;
      if (!(d <= 0)) continue;
      away.set(body, d);
      this.near.push(body);
    }
    this.near.sort((a, b) => away.get(a)! - away.get(b)!);
    const count = Math.min(MAX_PARTED, this.near.length);
    this.uniforms.cfBodyCount.value = count;
    for (let i = 0; i < count; i++) {
      const { now, before, radius } = this.near[i];
      [now, before].forEach((ends, k) => {
        const from = (i + k * MAX_PARTED * 2) * 4;
        value.set([ends[0], ends[1], ends[2], radius], from);
        value.set([ends[3], ends[4], ends[5], radius], from + MAX_PARTED * 4);
      });
    }
  }
}
