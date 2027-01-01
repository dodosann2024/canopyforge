/** Growable typed-array store used while the tree grows. */
export class NodeStore {
  count = 0;
  cap = 1 << 14;
  parent = new Int32Array(this.cap);
  next = new Int32Array(this.cap).fill(-1);
  /** Lateral child, -1 none. A node carries at most one. */
  side = new Int32Array(this.cap).fill(-1);
  order = new Uint8Array(this.cap);
  pos = new Float32Array(this.cap * 3);
  dir = new Float32Array(this.cap * 3);
  birth = new Float32Array(this.cap);
  death = new Float32Array(this.cap);
  azimuth = new Float32Array(this.cap);
  /** Lateral bud: 1 dormant, 0 used or dead. */
  bud = new Uint8Array(this.cap);
  /** Relative size of the leaves at a node, 0 for none. Negative: it had leaves once, but not on the finished tree. */
  leaf = new Float32Array(this.cap).fill(1);

  add(parent: number, order: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, birth: number, azimuth: number): number {
    if (this.count === this.cap) this.enlarge();
    const i = this.count++;
    this.parent[i] = parent;
    this.next[i] = -1;
    this.side[i] = -1;
    this.order[i] = Math.min(255, order);
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.dir[i * 3] = dx;
    this.dir[i * 3 + 1] = dy;
    this.dir[i * 3 + 2] = dz;
    this.birth[i] = birth;
    this.death[i] = Infinity;
    this.azimuth[i] = azimuth;
    this.bud[i] = 1;
    return i;
  }

  private enlarge(): void {
    const old = this.cap;
    this.cap *= 2;
    const wide = <T extends Int32Array | Float32Array | Uint8Array>(a: T): T => {
      const b = new (a.constructor as new (n: number) => T)(a.length * 2);
      b.set(a as never);
      return b;
    };
    this.parent = wide(this.parent);
    this.next = wide(this.next).fill(-1, old);
    this.side = wide(this.side).fill(-1, old);
    this.order = wide(this.order);
    this.pos = wide(this.pos);
    this.dir = wide(this.dir);
    this.birth = wide(this.birth);
    this.death = wide(this.death);
    this.azimuth = wide(this.azimuth);
    this.bud = wide(this.bud);
    this.leaf = wide(this.leaf).fill(1, old);
  }
}
