import * as THREE from "three";

/** Float node buffer sampled by the wood and leaf shaders. RGB = position, A = radius. */
export class NodeTexture {
  readonly texture: THREE.DataTexture;
  readonly data: Float32Array;
  readonly width: number;
  readonly height: number;

  constructor(count: number) {
    this.width = 256;
    this.height = Math.max(1, Math.ceil(Math.max(1, count) / this.width));
    this.data = new Float32Array(this.width * this.height * 4);
    this.texture = new THREE.DataTexture(this.data, this.width, this.height, THREE.RGBAFormat, THREE.FloatType);
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.needsUpdate = true;
  }

  write(positions: Float32Array, radii: Float32Array, count: number): void {
    const data = this.data;
    for (let i = 0; i < count; i++) {
      const o = i * 4;
      data[o] = positions[i * 3];
      data[o + 1] = positions[i * 3 + 1];
      data[o + 2] = positions[i * 3 + 2];
      data[o + 3] = radii[i];
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

export const NODE_SAMPLE_GLSL = /* glsl */ `
uniform sampler2D uNodes;
uniform vec2 uNodeTexSize;
vec4 sampleNode(float index) {
  float x = mod(index, uNodeTexSize.x);
  float y = floor(index / uNodeTexSize.x);
  vec2 uv = (vec2(x, y) + 0.5) / uNodeTexSize;
  return texture2D(uNodes, uv);
}
vec3 rotateFromTo(vec3 v, vec3 a, vec3 b) {
  float c = clamp(dot(a, b), -1.0, 1.0);
  vec3 axis = cross(a, b);
  float s = length(axis);
  if (s < 1e-4) return c > 0.0 ? v : -v;
  axis /= s;
  return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
}
`;
