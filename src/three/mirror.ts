import * as THREE from "three";

/** Keeps the cut a little below the ground, so that nothing gets a gap at the waterline. */
const CLIP = 0.02;

/** Draws the scene as seen from below the ground, which is what standing water at height 0 reflects. */
export class GroundMirror {
  readonly matrix = new THREE.Matrix4();
  private readonly target: THREE.WebGLRenderTarget;
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly size: number;

  /** @param size longest side in pixels */
  constructor(size: number) {
    this.size = size;
    this.target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  }

  get texture(): THREE.Texture {
    return this.target.texture;
  }

  /** @returns false when the camera is below the ground and there is nothing to see */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, view: THREE.PerspectiveCamera): boolean {
    view.updateMatrixWorld();
    const from = new THREE.Vector3().setFromMatrixPosition(view.matrixWorld);
    if (from.y <= 0.01) return false;
    const { camera, target } = this;
    const aspect = view.aspect || 1;
    const width = Math.round(aspect >= 1 ? this.size : this.size * aspect);
    const height = Math.round(aspect >= 1 ? this.size / aspect : this.size);
    if (target.width !== width || target.height !== height) target.setSize(width, height);

    const turn = new THREE.Matrix4().extractRotation(view.matrixWorld);
    const ahead = new THREE.Vector3(0, 0, -1).applyMatrix4(turn);
    const up = new THREE.Vector3(0, 1, 0).applyMatrix4(turn);
    camera.position.set(from.x, -from.y, from.z);
    camera.up.set(up.x, -up.y, up.z);
    camera.lookAt(from.x + ahead.x, -from.y - ahead.y, from.z + ahead.z);
    camera.near = view.near;
    camera.far = view.far;
    camera.updateMatrixWorld();
    camera.projectionMatrix.copy(view.projectionMatrix);
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);

    // Move the near plane onto the ground, so that roots below it stay out (Lengyel's oblique clipping).
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), CLIP).applyMatrix4(camera.matrixWorldInverse);
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = camera.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x;
    p[6] = clip.y;
    p[10] = clip.z + 1;
    p[14] = clip.w;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    const before = renderer.getRenderTarget();
    const { autoUpdate, needsUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
    renderer.shadowMap.autoUpdate = autoUpdate;
    renderer.shadowMap.needsUpdate = needsUpdate;
    return true;
  }

  dispose(): void {
    this.target.dispose();
  }
}
