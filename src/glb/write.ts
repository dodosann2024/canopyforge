/** The parts of glTF 2.0 that an animated tree needs, written without any dependency. */

export const FLOAT = 5126;
export const UBYTE = 5121;
export const USHORT = 5123;
export const UINT = 5125;

const SIZE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
type Numbers = Float32Array | Uint8Array | Uint16Array | Uint32Array;
type Json = Record<string, unknown>;

const padded = (n: number): number => (n + 3) & ~3;

/** Collects binary data and hands out the indices that the JSON part refers to. */
export class GlbWriter {
  readonly json: Json;
  private readonly chunks: Uint8Array[] = [];
  private length = 0;
  private readonly views: Json[] = [];
  private readonly accessors: Json[] = [];
  private readonly images: Json[] = [];
  private readonly textures: Json[] = [];

  constructor(json: Json) {
    this.json = json;
  }

  private view(bytes: Uint8Array, target?: number): number {
    this.chunks.push(bytes);
    this.views.push({ buffer: 0, byteOffset: this.length, byteLength: bytes.byteLength, ...(target ? { target } : {}) });
    this.length += padded(bytes.byteLength);
    return this.views.length - 1;
  }

  /** @param use what the numbers are for; only vertex data and indices say so in the file */
  accessor(data: Numbers, type: string, use?: "vertex" | "index" | "time", normalized = false): number {
    const componentType = data instanceof Float32Array ? FLOAT : data instanceof Uint32Array ? UINT : data instanceof Uint16Array ? USHORT : UBYTE;
    const size = SIZE[type];
    const accessor: Json = {
      bufferView: this.view(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), use === "vertex" ? 34962 : use === "index" ? 34963 : undefined),
      componentType,
      count: data.length / size,
      type,
      ...(normalized ? { normalized } : {}),
    };
    // Required for positions and key times, and cheap enough to have on all vectors of three.
    if (use === "time" || (use === "vertex" && type === "VEC3")) {
      const min = new Array<number>(size).fill(Infinity);
      const max = new Array<number>(size).fill(-Infinity);
      for (let i = 0; i < data.length; i++) {
        min[i % size] = Math.min(min[i % size], data[i]);
        max[i % size] = Math.max(max[i % size], data[i]);
      }
      Object.assign(accessor, { min, max });
    }
    this.accessors.push(accessor);
    return this.accessors.length - 1;
  }

  /** @param repeat whether it tiles */
  texture(image: Uint8Array, name: string, repeat: boolean): number {
    this.images.push({ bufferView: this.view(image), mimeType: image[0] === 0xff ? "image/jpeg" : "image/png", name });
    this.textures.push({ source: this.images.length - 1, sampler: repeat ? 0 : 1, name });
    return this.textures.length - 1;
  }

  finish(): ArrayBuffer {
    const { json } = this;
    json.buffers = [{ byteLength: this.length }];
    json.bufferViews = this.views;
    json.accessors = this.accessors;
    if (this.images.length > 0) {
      json.images = this.images;
      json.textures = this.textures;
      const filter = { magFilter: 9729, minFilter: 9987 };
      json.samplers = [{ ...filter, wrapS: 10497, wrapT: 10497 }, { ...filter, wrapS: 33071, wrapT: 33071 }];
      // Every sampler has to be used.
      const used = new Set(this.textures.map((t) => t.sampler as number));
      if (used.size === 1) {
        const [only] = used;
        json.samplers = [(json.samplers as Json[])[only]];
        for (const t of this.textures) t.sampler = 0;
      }
    }
    const text = new TextEncoder().encode(JSON.stringify(json));
    const head = padded(text.length);
    const out = new ArrayBuffer(12 + 8 + head + 8 + this.length);
    const to = new DataView(out);
    const bytes = new Uint8Array(out);
    // "glTF", version 2
    [0x46546c67, 2, out.byteLength, head, 0x4e4f534a].forEach((v, i) => to.setUint32(i * 4, v, true));
    bytes.fill(0x20, 20, 20 + head).set(text, 20);
    to.setUint32(20 + head, this.length, true);
    to.setUint32(24 + head, 0x004e4942, true);
    let at = 28 + head;
    for (const chunk of this.chunks) {
      bytes.set(chunk, at);
      at += padded(chunk.byteLength);
    }
    return out;
  }
}

let crcTable: Uint32Array | null = null;
function crc(bytes: Uint8Array): number {
  crcTable ??= Uint32Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** PNG of 8-bit RGBA pixels, first row on top. Works in pages, workers and Node. */
export async function encodePng(pixels: Uint8Array, width: number, height: number, alpha: boolean): Promise<Uint8Array> {
  const step = alpha ? 4 : 3;
  const stride = width * step;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (stride + 1);
    // Each byte minus the one a pixel to its left, which packs better than plain colours.
    raw[row] = 1;
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < step; c++) {
        const at = (y * width + x) * 4 + c;
        raw[row + 1 + x * step + c] = pixels[at] - (x > 0 ? pixels[at - 4] : 0);
      }
    }
  }
  const packed = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const head = new Uint8Array(13);
  const size = new DataView(head.buffer);
  size.setUint32(0, width);
  size.setUint32(4, height);
  head.set([8, alpha ? 6 : 2, 0, 0, 0], 8);
  const parts: [string, Uint8Array][] = [["IHDR", head], ["IDAT", packed], ["IEND", new Uint8Array(0)]];
  const out = new Uint8Array(8 + parts.reduce((sum, [, body]) => sum + 12 + body.length, 0));
  out.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(out.buffer);
  let at = 8;
  for (const [name, body] of parts) {
    view.setUint32(at, body.length);
    for (let i = 0; i < 4; i++) out[at + 4 + i] = name.charCodeAt(i);
    out.set(body, at + 8);
    view.setUint32(at + 8 + body.length, crc(out.subarray(at + 4, at + 8 + body.length)));
    at += 12 + body.length;
  }
  return out;
}
