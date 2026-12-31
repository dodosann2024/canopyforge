import * as THREE from "three";
import { LEAF_AIR, LEAF_GROUND, LeafFlight } from "../core/flight";
import type { WeatherState } from "../core/weather";
import { addVelocity, type VelocityUniforms } from "./shaders";

const VERTEX_PARS = /* glsl */ `
attribute float aCurl;
varying vec2 vLeaf;
`;

/** Curl the flat grid: sides roll up, the tip lifts, and the whole blade twists a little. */
const CURL = /* glsl */ `
vec3 cfCurled = position;
vec3 cfCurledNormal = normal;
{
  float c = aCurl;
  float roll = position.x * (0.7 + c * 4.6);
  float width = 0.7 + c * 4.6;
  float rise = position.y * position.y * c * 1.1;
  float twist = position.y * c * 1.3;
  vec3 q = vec3(sin(roll) / width, position.y * (1.0 - c * 0.12), (1.0 - cos(roll)) / width);
  vec3 m = vec3(-sin(roll), -2.0 * position.y * c * 1.1, cos(roll));
  float k = cos(twist);
  float s = sin(twist);
  cfCurled = vec3(q.x * k + q.z * s, q.y, q.z * k - q.x * s + rise);
  cfCurledNormal = normalize(vec3(m.x * k + m.z * s, m.y, m.z * k - m.x * s));
}
`;

const COLOUR = /* glsl */ `
#include <color_fragment>
{
  if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))) * vec3(1.35, 1.25, 1.1), 0.4);
#ifdef CF_LITTER
  // Leaves on the ground rot to brown, soak up rain, and vanish under snow.
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.048, 0.027), uLitter.x * 0.8);
  diffuseColor.rgb *= 1.0 - 0.45 * uLitter.y;
  float buried = smoothstep(0.0, 0.45, uLitter.z * 1.5 - fract(vLeaf.x * 0.37 + vLeaf.y * 0.71) * 0.5);
  if (buried > 0.93) discard;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.93), buried);
#endif
}
`;

const GLOW = /* glsl */ `
#include <lights_physical_pars_fragment>
void cfLooseDirect(const in IncidentLight light, const in vec3 position, const in vec3 nrm, const in vec3 view, const in vec3 clearcoat, const in PhysicalMaterial material, inout ReflectedLight reflected) {
  RE_Direct_Physical(light, position, nrm, view, clearcoat, material, reflected);
  reflected.directDiffuse += light.color * material.diffuseColor * RECIPROCAL_PI * saturate(-dot(nrm, light.direction)) * 1.1;
}
#undef RE_Direct
#define RE_Direct cfLooseDirect
`;

/** Skylight reaches a blade in the air from both sides. */
const TRANSLUCENT = /* glsl */ `
#ifndef CF_LITTER
reflectedLight.indirectDiffuse *= 1.9;
#endif
`;

/** Draws a `LeafFlight`: one mesh for leaves in the air, one for those on the ground. */
export class LooseLeaves {
  readonly object = new THREE.Group();
  readonly flight: LeafFlight;
  private readonly air: THREE.InstancedMesh;
  private readonly ground: THREE.InstancedMesh;
  private readonly airCurl: THREE.InstancedBufferAttribute;
  private readonly groundCurl: THREE.InstancedBufferAttribute;
  private readonly litter = { value: new THREE.Vector3() };
  /** Ground slot of each leaf, and the leaf in each slot. */
  private readonly slotOf: Int32Array;
  private readonly leafIn: Int32Array;
  private readonly owned: { dispose(): void }[] = [];

  constructor(flight: LeafFlight, limits: { air: number; ground: number }, map: THREE.Texture, view: VelocityUniforms | null) {
    this.flight = flight;
    this.object.name = "LooseLeaves";
    this.slotOf = new Int32Array(flight.capacity).fill(-1);
    this.leafIn = new Int32Array(limits.ground);
    const make = (count: number, columns: number, rows: number, litter: boolean): [THREE.InstancedMesh, THREE.InstancedBufferAttribute] => {
      const geometry = new THREE.PlaneGeometry(0.8, 1, columns, rows);
      const curl = new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute("aCurl", curl);
      const material = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7 });
      if (litter) material.defines = { ...material.defines, CF_LITTER: "" };
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uLitter = this.litter;
        shader.vertexShader = shader.vertexShader
          .replace("void main() {", `${VERTEX_PARS}\nvoid main() {\n${CURL}\nvLeaf = instanceMatrix[3].xz * 7.0;`)
          .replace("#include <beginnormal_vertex>", "vec3 objectNormal = cfCurledNormal;")
          .replace("#include <begin_vertex>", "vec3 transformed = cfCurled;");
        shader.fragmentShader = shader.fragmentShader
          .replace("void main() {", "varying vec2 vLeaf;\nuniform vec3 uLitter;\nvoid main() {")
          .replace("#include <color_fragment>", COLOUR)
          .replace("#include <lights_physical_pars_fragment>", GLOW)
          .replace("#include <aomap_fragment>", TRANSLUCENT);
      };
      if (view) addVelocity(material, view);
      material.customProgramCacheKey = () => `cf-loose-${view ? 1 : 0}`;
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.raycast = () => {};
      this.object.add(mesh);
      this.owned.push(geometry, material, mesh);
      return [mesh, curl];
    };
    [this.air, this.airCurl] = make(limits.air, 2, 4, false);
    [this.ground, this.groundCurl] = make(limits.ground, 2, 2, true);
    this.air.name = "LeavesInAir";
    this.ground.name = "LeavesOnGround";
  }

  /** @param rot 0 freshly fallen, 1 rotted to brown */
  sync(rot: number, weather: WeatherState | null): void {
    const { flight, air, ground, slotOf, leafIn } = this;
    this.litter.value.set(rot, weather?.wet ?? 0, weather?.snowCover ?? 0);
    let n = 0;
    if (flight.airborne > 0) {
      for (let i = 0; i < flight.capacity && n < air.instanceMatrix.count; i++) if (flight.state[i] === LEAF_AIR) this.write(air, this.airCurl, n++, i);
      upload(air, this.airCurl, n);
    }
    air.count = n;
    if (flight.touched.size === 0) return;
    let count = ground.count;
    for (const i of flight.touched) {
      const lying = flight.state[i] === LEAF_GROUND;
      if (!lying && slotOf[i] >= 0) {
        // The last leaf moves into the gap.
        const slot = slotOf[i];
        const last = leafIn[--count];
        slotOf[i] = -1;
        if (last !== i) {
          leafIn[slot] = last;
          slotOf[last] = slot;
          this.write(ground, this.groundCurl, slot, last);
        }
      }
    }
    for (const i of flight.touched) {
      if (flight.state[i] !== LEAF_GROUND) continue;
      if (slotOf[i] < 0) {
        if (count >= leafIn.length) continue;
        slotOf[i] = count;
        leafIn[count++] = i;
      }
      this.write(ground, this.groundCurl, slotOf[i], i);
    }
    flight.touched.clear();
    ground.count = count;
    upload(ground, this.groundCurl, count);
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const item of this.owned) item.dispose();
  }

  private write(mesh: THREE.InstancedMesh, curl: THREE.InstancedBufferAttribute, slot: number, i: number): void {
    const { position: P, turn: Q, size, colour } = this.flight;
    const m = mesh.instanceMatrix.array as Float32Array;
    const [x, y, z, w] = [Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]];
    const s = size[i];
    const o = slot * 16;
    m[o] = (1 - 2 * (y * y + z * z)) * s;
    m[o + 1] = 2 * (x * y + w * z) * s;
    m[o + 2] = 2 * (x * z - w * y) * s;
    m[o + 4] = 2 * (x * y - w * z) * s;
    m[o + 5] = (1 - 2 * (x * x + z * z)) * s;
    m[o + 6] = 2 * (y * z + w * x) * s;
    m[o + 8] = 2 * (x * z + w * y) * s;
    m[o + 9] = 2 * (y * z - w * x) * s;
    m[o + 10] = (1 - 2 * (x * x + y * y)) * s;
    m[o + 12] = P[i * 3];
    m[o + 13] = P[i * 3 + 1];
    m[o + 14] = P[i * 3 + 2];
    m[o + 15] = 1;
    (mesh.instanceColor!.array as Float32Array).set(colour.subarray(i * 3, i * 3 + 3), slot * 3);
    curl.array[slot] = this.flight.curl[i];
  }
}

function upload(mesh: THREE.InstancedMesh, curl: THREE.InstancedBufferAttribute, count: number): void {
  for (const attribute of [mesh.instanceMatrix, mesh.instanceColor!, curl]) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, count * attribute.itemSize);
    attribute.needsUpdate = true;
  }
}
