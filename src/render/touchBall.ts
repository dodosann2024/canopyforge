import * as THREE from "three";

const KEYS: Record<string, [number, number, number]> = {
  KeyW: [0, 0, 1],
  ArrowUp: [0, 0, 1],
  KeyS: [0, 0, -1],
  ArrowDown: [0, 0, -1],
  KeyA: [-1, 0, 0],
  ArrowLeft: [-1, 0, 0],
  KeyD: [1, 0, 0],
  ArrowRight: [1, 0, 0],
  KeyE: [0, 1, 0],
  KeyQ: [0, -1, 0],
};
/** A press that moves less than this many pixels is a tap. */
const TAP = 6;

export interface TouchBallHost {
  canvas: HTMLCanvasElement;
  camera: THREE.Camera;
  /** The ball is being dragged, so the camera has to hold still. */
  dragging: (on: boolean) => void;
  /** A tap next to the ball. */
  tap: (ray: THREE.Ray) => void;
}

/** A ball to walk or drag through the trees. It serves as the collider: `center` and `radius` are its own. */
export class TouchBall {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  readonly center: THREE.Vector3;
  radius = 0.5;
  private readonly held = new Set<string>();
  private readonly speed = new THREE.Vector3();
  private drag: { id: number; plane: THREE.Plane; offset: THREE.Vector3; to: THREE.Vector3 } | null = null;
  private press: { id: number; x: number; y: number } | null = null;
  private readonly release = new AbortController();

  constructor(private readonly host: TouchBallHost) {
    const material = new THREE.MeshStandardMaterial({ color: 0xc8622c, roughness: 0.42 });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
    this.mesh.name = "TouchBall";
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.center = this.mesh.position;
    const { canvas } = host;
    const { signal } = this.release;
    // Before the orbit controls, which listen on the same element.
    canvas.addEventListener("pointerdown", (ev) => this.down(ev), { capture: true, signal });
    canvas.addEventListener("pointermove", (ev) => this.move(ev), { signal });
    for (const end of ["pointerup", "pointercancel"] as const) canvas.addEventListener(end, (ev) => this.up(ev), { signal });
    window.addEventListener("keydown", (ev) => this.key(ev, true), { signal });
    window.addEventListener("keyup", (ev) => this.key(ev, false), { signal });
    window.addEventListener("blur", () => this.held.clear(), { signal });
  }

  /** Put it somewhere at rest. */
  place(x: number, y: number, z: number, radius: number): void {
    this.radius = radius;
    this.mesh.scale.setScalar(radius);
    this.center.set(x, Math.max(radius, y), z);
    this.speed.set(0, 0, 0);
    this.drop();
  }

  get dragged(): boolean {
    return this.drag !== null;
  }

  step(dt: number): void {
    if (dt <= 0) return;
    const { center, radius, speed, drag } = this;
    if (drag) {
      const before = center.clone();
      // It trails the pointer a little, so a fast flick still sweeps through the leaves.
      center.lerp(drag.to, 1 - Math.exp(-dt * 14));
      const way = center.clone().sub(before);
      center.copy(before).add(way.clampLength(0, dt * 14));
      speed.copy(way).divideScalar(dt).clampLength(0, 4);
    } else {
      const wish = new THREE.Vector3();
      for (const code of this.held) wish.add(new THREE.Vector3(...KEYS[code]));
      const ahead = this.host.camera.getWorldDirection(new THREE.Vector3()).setY(0);
      if (ahead.lengthSq() < 1e-6) ahead.set(0, 0, -1);
      ahead.normalize();
      const right = new THREE.Vector3(-ahead.z, 0, ahead.x);
      const pace = 2.2 + radius * 2;
      const want = new THREE.Vector3().addScaledVector(ahead, wish.z).addScaledVector(right, wish.x).setY(wish.y).clampLength(0, 1).multiplyScalar(pace);
      speed.lerp(want, 1 - Math.exp(-dt * 7));
      center.addScaledVector(speed, dt);
    }
    if (center.y < radius) {
      center.y = radius;
      speed.y = Math.max(0, speed.y);
    }
    // Roll along the ground.
    const flat = new THREE.Vector3(speed.z, 0, -speed.x);
    if (flat.lengthSq() > 1e-6) this.mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(flat.clone().normalize(), (flat.length() * dt) / radius));
  }

  dispose(): void {
    this.drop();
    this.release.abort();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  private drop(): void {
    if (this.drag) this.host.dragging(false);
    this.drag = null;
  }

  private key(ev: KeyboardEvent, on: boolean): void {
    if (!(ev.code in KEYS)) return;
    if (!on) {
      this.held.delete(ev.code);
      return;
    }
    if (ev.ctrlKey || ev.metaKey || ev.altKey || (ev.target as HTMLElement).closest?.("input, select")) return;
    this.held.add(ev.code);
    ev.preventDefault();
  }

  private ray(ev: PointerEvent): THREE.Ray {
    const { canvas, camera } = this.host;
    const r = canvas.getBoundingClientRect();
    const at = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, 1 - ((ev.clientY - r.top) / r.height) * 2);
    const caster = new THREE.Raycaster();
    caster.setFromCamera(at, camera);
    return caster.ray;
  }

  private down(ev: PointerEvent): void {
    if (ev.button !== 0 || this.drag) return;
    const { camera } = this.host;
    const ray = this.ray(ev);
    // Fingers are less exact than a mouse.
    const slack = ev.pointerType === "mouse" ? 1.15 : 1.9;
    if (ray.distanceToPoint(this.center) > this.radius * slack) {
      this.press = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
      return;
    }
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), this.center);
    const hit = ray.intersectPlane(plane, new THREE.Vector3());
    if (!hit) return;
    this.press = null;
    this.drag = { id: ev.pointerId, plane, offset: this.center.clone().sub(hit), to: this.center.clone() };
    this.host.dragging(true);
    this.host.canvas.setPointerCapture(ev.pointerId);
  }

  private move(ev: PointerEvent): void {
    const { drag } = this;
    if (!drag || ev.pointerId !== drag.id) {
      if (ev.pointerType === "mouse" && ev.buttons === 0) this.host.canvas.style.cursor = this.ray(ev).distanceToPoint(this.center) < this.radius * 1.15 ? "grab" : "";
      return;
    }
    this.host.canvas.style.cursor = "grabbing";
    const hit = this.ray(ev).intersectPlane(drag.plane, new THREE.Vector3());
    if (hit) drag.to.copy(hit).add(drag.offset).setY(Math.max(this.radius, hit.y + drag.offset.y));
  }

  private up(ev: PointerEvent): void {
    if (this.drag?.id === ev.pointerId) {
      this.host.canvas.style.cursor = "";
      this.drop();
      return;
    }
    const { press } = this;
    if (!press || press.id !== ev.pointerId) return;
    this.press = null;
    if (ev.type === "pointerup" && Math.hypot(ev.clientX - press.x, ev.clientY - press.y) < TAP) this.host.tap(this.ray(ev));
  }
}
