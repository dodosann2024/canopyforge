import * as THREE from "three";
import type { VelocityUniforms } from "../three/shaders";

/** Longest streak in pixels at 1x; also the tile size of the velocity search. */
const TILE = 24;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const TILE_MAX = /* glsl */ `
uniform sampler2D tVelocity;
uniform vec2 uSize;
uniform float uGain;
uniform int uTile;
void main() {
  ivec2 origin = ivec2(gl_FragCoord.xy) * uTile;
  ivec2 last = ivec2(uSize) - 1;
  vec2 best = vec2(0.0);
  float most = 0.0;
  for (int y = 0; y < uTile; y += 2) for (int x = 0; x < uTile; x += 2) {
    vec2 v = texelFetch(tVelocity, min(origin + ivec2(x, y), last), 0).xy * uSize * uGain;
    float l = dot(v, v);
    if (l > most) { most = l; best = v; }
  }
  float len = sqrt(most);
  gl_FragColor = vec4(len > float(uTile) ? best * float(uTile) / len : best, 0.0, 1.0);
}
`;

const NEIGHBOUR_MAX = /* glsl */ `
uniform sampler2D tTiles;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  ivec2 last = textureSize(tTiles, 0) - 1;
  vec2 best = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 v = texelFetch(tTiles, clamp(at + ivec2(x, y), ivec2(0), last), 0).xy;
    if (dot(v, v) > dot(best, best)) best = v;
  }
  gl_FragColor = vec4(best, 0.0, 1.0);
}
`;

/** Reconstruction filter after McGuire et al. 2012, "A Reconstruction Filter for Plausible Motion Blur". */
const RESOLVE = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tVelocity;
uniform sampler2D tTiles;
uniform vec2 uSize;
uniform float uGain;
uniform int uTile;
varying vec2 vUv;

vec2 cfClampLength(vec2 v) {
  float l = length(v);
  return l > float(uTile) ? v * float(uTile) / l : v;
}
float cone(float d, float l) { return clamp(1.0 - d / max(l, 1e-3), 0.0, 1.0); }
float cylinder(float d, float l) { return 1.0 - smoothstep(0.95 * l, 1.05 * l + 1e-3, d); }
float closer(float a, float b) { return clamp(1.0 - (a - b) / (0.04 * min(a, b) + 0.05), 0.0, 1.0); }

void main() {
  vec4 color = texture2D(tColor, vUv);
  // Jitter the tile lookup so tile borders dissolve instead of showing as a grid.
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 shift = (vec2(noise, fract(noise * 7.13)) - 0.5) * 0.5;
  ivec2 cell = clamp(ivec2(gl_FragCoord.xy / float(uTile) + shift), ivec2(0), textureSize(tTiles, 0) - 1);
  vec2 dominant = uGain > 0.0 ? texelFetch(tTiles, cell, 0).xy : vec2(0.0);
  if (dot(dominant, dominant) > 0.36) {
    vec3 here = texture2D(tVelocity, vUv).xyz;
    float own = max(0.5, length(cfClampLength(here.xy * uSize * uGain)));
    float depth = here.z;
    float weight = 1.4 / own;
    vec3 sum = color.rgb * weight;
    const int COUNT = 15;
    for (int i = 0; i < COUNT; i++) {
      float t = mix(-0.5, 0.5, (float(i) + noise) / float(COUNT));
      vec2 at = vUv + dominant * t / uSize;
      vec3 there = texture2D(tVelocity, at).xyz;
      float reach = max(0.5, length(cfClampLength(there.xy * uSize * uGain))) * 0.5;
      float d = length(dominant * t);
      float w = closer(there.z, depth) * cone(d, reach) + closer(depth, there.z) * cone(d, own * 0.5) + cylinder(d, reach) * cylinder(d, own * 0.5) * 2.0;
      weight += w;
      sum += texture2D(tColor, at).rgb * w;
    }
    color.rgb = sum / weight;
  }
  gl_FragColor = vec4(color.rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * HDR frame with multisampling and per-object motion blur.
 * Every material drawn through it has to write velocity to colour attachment 1.
 */
export class MotionBlurRenderer {
  readonly view: VelocityUniforms = { cfViewBefore: { value: new THREE.Matrix4() } };
  /** How long the virtual shutter stays open, in seconds. 0 turns blur off. */
  shutter = 1 / 40;

  private readonly frame: THREE.WebGLRenderTarget;
  private readonly tiles: THREE.WebGLRenderTarget;
  private readonly spread: THREE.WebGLRenderTarget;
  private readonly screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly tileMax: THREE.ShaderMaterial;
  private readonly neighbourMax: THREE.ShaderMaterial;
  private readonly resolve: THREE.ShaderMaterial;
  private readonly viewNow = new THREE.Matrix4();
  private tile = TILE;
  private fresh = true;

  constructor(samples: number) {
    this.frame = new THREE.WebGLRenderTarget(1, 1, { count: 2, samples, type: THREE.HalfFloatType });
    this.frame.textures[1].minFilter = THREE.NearestFilter;
    this.frame.textures[1].magFilter = THREE.NearestFilter;
    const small = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false } as const;
    this.tiles = new THREE.WebGLRenderTarget(1, 1, small);
    this.spread = new THREE.WebGLRenderTarget(1, 1, small);
    const size = { value: new THREE.Vector2(1, 1) };
    const gain = { value: 0 };
    const tile = { value: TILE };
    const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader,
        uniforms: { uSize: size, uGain: gain, uTile: tile, ...uniforms },
        depthTest: false,
        depthWrite: false,
      });
    this.tileMax = pass(TILE_MAX, { tVelocity: { value: this.frame.textures[1] } });
    this.neighbourMax = pass(NEIGHBOUR_MAX, { tTiles: { value: this.tiles.texture } });
    this.resolve = pass(RESOLVE, {
      tColor: { value: this.frame.textures[0] },
      tVelocity: { value: this.frame.textures[1] },
      tTiles: { value: this.spread.texture },
    });
    this.screen.frustumCulled = false;
  }

  /** Multisampling per pixel, 0 to 4. */
  set samples(count: number) {
    this.frame.samples = count;
    this.frame.dispose();
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    const w = Math.max(1, Math.floor(width * pixelRatio));
    const h = Math.max(1, Math.floor(height * pixelRatio));
    this.tile = Math.max(8, Math.round((TILE * h) / 720 / 2) * 2);
    this.frame.setSize(w, h);
    this.tiles.setSize(Math.ceil(w / this.tile), Math.ceil(h / this.tile));
    this.spread.setSize(Math.ceil(w / this.tile), Math.ceil(h / this.tile));
    (this.resolve.uniforms.uSize.value as THREE.Vector2).set(w, h);
    this.resolve.uniforms.uTile.value = this.tile;
  }

  /** Record the camera without drawing, for renderers that skip frames. */
  skip(camera: THREE.PerspectiveCamera): void {
    camera.updateMatrixWorld();
    this.view.cfViewBefore.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.fresh = false;
  }

  /** @param dt seconds between the two poses the velocities were measured from */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, dt: number): void {
    camera.updateMatrixWorld();
    this.viewNow.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const before = this.view.cfViewBefore.value;
    if (this.fresh) before.copy(this.viewNow);
    this.fresh = false;
    const gain = dt > 0 ? Math.min(1.5, this.shutter / dt) : 0;
    this.resolve.uniforms.uGain.value = gain;

    renderer.setRenderTarget(this.frame);
    renderer.render(scene, camera);
    if (gain > 0) {
      this.pass(renderer, this.tileMax, this.tiles);
      this.pass(renderer, this.neighbourMax, this.spread);
    }
    this.pass(renderer, this.resolve, null);
    before.copy(this.viewNow);
  }

  private pass(renderer: THREE.WebGLRenderer, material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.screen.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.screen, this.flat);
  }
}
