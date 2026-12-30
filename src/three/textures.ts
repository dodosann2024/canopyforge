import * as THREE from "three";
import { SPECIES } from "../core/species";
import type { SpeciesId, SpeciesLook } from "../core/types";

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2d context unavailable");
  return [c, ctx];
}

function hash(x: number, y: number, s: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function noise2(x: number, y: number, s: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, s);
  const b = hash(x0 + 1, y0, s);
  const c = hash(x0, y0 + 1, s);
  const d = hash(x0 + 1, y0 + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, s: number): number {
  let v = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < 5; i++) {
    v += noise2(x * f, y * f, s + i * 19) * a;
    a *= 0.5;
    f *= 2;
  }
  return v;
}

export function makeBarkTexture(species: SpeciesId): THREE.CanvasTexture {
  const look = SPECIES[species].look;
  const size = 512;
  const [c, ctx] = canvas(size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      let n = fbm(u * 5, v * 16, species.length * 3);
      if (species === "birch") {
        const band = Math.abs(Math.sin(v * 46 + fbm(u * 3, v * 8, 2) * 5));
        const fleck = fbm(u * 18, v * 30, 4);
        n = band > 0.9 ? 0.12 : 0.78 + n * 0.16 - (fleck > 0.72 ? 0.25 : 0);
      } else if (species === "sycamore") {
        const plate = fbm(u * 2.4, v * 3.1, 8);
        const flake = fbm(u * 7.5, v * 9.2, 11);
        const crack = Math.abs(Math.sin(u * 14 + fbm(u * 2, v * 5, 3) * 4));
        n = plate > 0.5 ? 0.86 + flake * 0.14 : 0.28 + flake * 0.2;
        if (crack > 0.88) n *= 0.55;
        n = Math.min(1, n + (plate > 0.72 ? 0.1 : 0));
      } else if (species === "pine") {
        const plate = Math.abs(Math.sin(u * 18 + n * 6));
        const fissure = fbm(u * 4, v * 14, 6);
        n = 0.22 + plate * 0.32 + fissure * 0.2;
      } else {
        const ridge = Math.abs(Math.sin(u * 22 + fbm(u * 2, v * 3, 5) * 5));
        const furrow = fbm(u * 3.5, v * 11, 7);
        n = 0.18 + furrow * 0.35 + ridge * 0.22;
      }
      const i = (y * size + x) * 4;
      const dark = look.barkDark;
      const lite = look.bark;
      img.data[i] = Math.round((dark[0] + (lite[0] - dark[0]) * n) * 255);
      img.data[i + 1] = Math.round((dark[1] + (lite[1] - dark[1]) * n) * 255);
      img.data[i + 2] = Math.round((dark[2] + (lite[2] - dark[2]) * n) * 255);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function leafRgb(look: SpeciesLook, shade: number, warm = 0): [number, number, number] {
  const lift = 0.82 + shade * 0.38;
  return [
    Math.min(255, Math.round(look.leaf[0] * 255 * lift + warm * 18)),
    Math.min(255, Math.round(look.leaf[1] * 255 * lift + warm * 8)),
    Math.min(255, Math.round(look.leaf[2] * 255 * (lift * 0.92))),
  ];
}

function fillLeafGradient(
  ctx: CanvasRenderingContext2D,
  look: SpeciesLook,
  path: () => void,
): void {
  const h = ctx.canvas.height;
  const g = ctx.createLinearGradient(0, 0, 0, -h);
  const base = leafRgb(look, 0.35);
  const mid = leafRgb(look, 0.7, 0.15);
  const tip = leafRgb(look, 0.95, 0.35);
  g.addColorStop(0, `rgb(${base[0]},${base[1]},${base[2]})`);
  g.addColorStop(0.45, `rgb(${mid[0]},${mid[1]},${mid[2]})`);
  g.addColorStop(1, `rgb(${tip[0]},${tip[1]},${tip[2]})`);
  ctx.fillStyle = g;
  ctx.beginPath();
  path();
  ctx.fill();
}

function drawVeins(ctx: CanvasRenderingContext2D, w: number, h: number, lobes: number): void {
  ctx.strokeStyle = "rgba(236, 232, 170, 0.42)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.quadraticCurveTo(1.2, -h * 0.4, 0, -h * 0.86);
  ctx.stroke();
  ctx.strokeStyle = "rgba(48, 62, 22, 0.28)";
  ctx.lineWidth = 1;
  for (let i = 1; i <= lobes; i++) {
    const t = i / (lobes + 1);
    const y = -h * (0.16 + t * 0.62);
    const reach = w * (0.12 + Math.sin(t * Math.PI) * 0.16);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(reach * 0.45, y - h * 0.03, reach, y - h * 0.07);
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(-reach * 0.45, y - h * 0.03, -reach, y - h * 0.07);
    ctx.stroke();
  }
}

function drawLeafShape(ctx: CanvasRenderingContext2D, look: SpeciesLook, species: SpeciesId): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w * 0.5, h * 0.96);

  if (species === "pine" || look.needle) {
    for (let i = -7; i <= 7; i++) {
      const shade = 0.38 + ((i + 7) % 3) * 0.14;
      const rgb = leafRgb(look, shade);
      ctx.strokeStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(i * 1.15, -2);
      ctx.quadraticCurveTo(i * 4.6, -h * 0.46, i * 2.8, -h * 0.92);
      ctx.stroke();
    }
  } else if (species === "willow") {
    fillLeafGradient(ctx, look, () => {
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(w * 0.11, -h * 0.22, w * 0.1, -h * 0.62, 0, -h * 0.92);
      ctx.bezierCurveTo(-w * 0.1, -h * 0.62, -w * 0.11, -h * 0.22, 0, 0);
    });
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(w * 0.11, -h * 0.22, w * 0.1, -h * 0.62, 0, -h * 0.92);
    ctx.bezierCurveTo(-w * 0.1, -h * 0.62, -w * 0.11, -h * 0.22, 0, 0);
    ctx.clip();
    drawVeins(ctx, w * 0.45, h, 6);
    ctx.restore();
  } else if (species === "oak") {
    fillLeafGradient(ctx, look, () => {
      ctx.moveTo(0, -2);
      const steps = 48;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = -t * h * 0.9;
        const lobe = Math.pow(Math.max(0, Math.sin(t * Math.PI * 4.2)), 1.4) * w * 0.09;
        const width = Math.sin(Math.pow(t, 0.85) * Math.PI) * w * 0.28 + lobe;
        ctx.lineTo(width, y);
      }
      for (let i = steps; i >= 0; i--) {
        const t = i / steps;
        const y = -t * h * 0.9;
        const lobe = Math.pow(Math.max(0, Math.sin(t * Math.PI * 4.2)), 1.4) * w * 0.09;
        const width = Math.sin(Math.pow(t, 0.85) * Math.PI) * w * 0.28 + lobe;
        ctx.lineTo(-width, y);
      }
      ctx.closePath();
    });
    drawVeins(ctx, w, h, 6);
  } else if (species === "birch") {
    fillLeafGradient(ctx, look, () => {
      ctx.moveTo(0, 0);
      const steps = 36;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = -t * h * 0.9;
        const serr = (i % 2 === 0 ? 1 : 0.86) * Math.sin(t * Math.PI) * w * 0.3;
        ctx.lineTo(serr, y);
      }
      ctx.lineTo(0, -h * 0.94);
      for (let i = steps; i >= 0; i--) {
        const t = i / steps;
        const y = -t * h * 0.9;
        const serr = (i % 2 === 0 ? 1 : 0.86) * Math.sin(t * Math.PI) * w * 0.3;
        ctx.lineTo(-serr, y);
      }
      ctx.closePath();
    });
    drawVeins(ctx, w, h, 5);
  } else {
    // Sycamore / plane: five palmate lobes with a cordate base.
    fillLeafGradient(ctx, look, () => {
      ctx.moveTo(0, -h * 0.04);
      ctx.bezierCurveTo(-w * 0.08, -h * 0.02, -w * 0.16, -h * 0.1, -w * 0.2, -h * 0.2);
      ctx.quadraticCurveTo(-w * 0.42, -h * 0.28, -w * 0.4, -h * 0.46);
      ctx.quadraticCurveTo(-w * 0.34, -h * 0.4, -w * 0.22, -h * 0.42);
      ctx.quadraticCurveTo(-w * 0.34, -h * 0.62, -w * 0.22, -h * 0.78);
      ctx.quadraticCurveTo(-w * 0.12, -h * 0.66, -w * 0.06, -h * 0.58);
      ctx.quadraticCurveTo(-w * 0.04, -h * 0.82, 0, -h * 0.94);
      ctx.quadraticCurveTo(w * 0.04, -h * 0.82, w * 0.06, -h * 0.58);
      ctx.quadraticCurveTo(w * 0.12, -h * 0.66, w * 0.22, -h * 0.78);
      ctx.quadraticCurveTo(w * 0.34, -h * 0.62, w * 0.22, -h * 0.42);
      ctx.quadraticCurveTo(w * 0.34, -h * 0.4, w * 0.4, -h * 0.46);
      ctx.quadraticCurveTo(w * 0.42, -h * 0.28, w * 0.2, -h * 0.2);
      ctx.bezierCurveTo(w * 0.16, -h * 0.1, w * 0.08, -h * 0.02, 0, -h * 0.04);
    });
    ctx.strokeStyle = "rgba(236, 232, 170, 0.4)";
    ctx.lineWidth = 1.5;
    const ribs = [
      [0, -0.9],
      [-0.22, -0.74],
      [0.22, -0.74],
      [-0.36, -0.44],
      [0.36, -0.44],
    ];
    for (const [tx, ty] of ribs) {
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.16);
      ctx.quadraticCurveTo(tx * w * 0.4, ty * h * 0.45, tx * w, ty * h);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function stampSpray(species: SpeciesId, look: SpeciesLook): HTMLCanvasElement {
  const single = document.createElement("canvas");
  single.width = 512;
  single.height = 512;
  const sctx = single.getContext("2d");
  if (!sctx) throw new Error("2d context unavailable");
  drawLeafShape(sctx, look, species);
  const spray = document.createElement("canvas");
  spray.width = 1024;
  spray.height = 1024;
  const ctx = spray.getContext("2d");
  if (!ctx) throw new Error("2d context unavailable");
  ctx.clearRect(0, 0, 1024, 1024);
  const pine = species === "pine" || look.needle;
  if (pine) {
    for (let i = 0; i < 42; i++) {
      const shade = 0.35 + (i % 5) * 0.1;
      const rgb = leafRgb(look, shade);
      const x = 180 + (i % 7) * 110 + ((i * 17) % 40);
      const y = 860 - Math.floor(i / 7) * 110;
      ctx.strokeStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(512 + (i - 21) * 4, 980);
      ctx.quadraticCurveTo(x, y + 80, x + ((i % 2) * 30 - 15), y);
      ctx.stroke();
    }
    return spray;
  }
  const count = species === "willow" ? 22 : 26;
  for (let i = 0; i < count; i++) {
    const ang = i * 2.399963;
    const reach = 30 + (i % 6) * 58;
    const x = 512 + Math.cos(ang) * reach;
    const y = 540 + Math.sin(ang) * reach * 0.78;
    const scale = species === "willow" ? 0.42 + (i % 3) * 0.05 : 0.40 + (i % 4) * 0.035;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(species === "willow" ? ang * 0.15 + 1.2 : ang * 0.45);
    ctx.globalAlpha = 0.96;
    const w = 512 * scale * (species === "willow" ? 0.7 : 1);
    const h = 512 * scale * (species === "willow" ? 1.35 : 1);
    ctx.drawImage(single, -w * 0.5, -h * 0.55, w, h);
    ctx.restore();
  }
  return spray;
}

export function makeLeafTexture(species: SpeciesId): THREE.CanvasTexture {
  const look = SPECIES[species].look;
  const c = stampSpray(species, look);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.premultiplyAlpha = false;
  tex.needsUpdate = true;
  return tex;
}

export function makeGroundTexture(outdoor: boolean): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = canvas(size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(x / 42, y / 42, outdoor ? 3 : 9);
      const grit = fbm(x / 9, y / 9, 11);
      const i = (y * size + x) * 4;
      if (outdoor) {
        img.data[i] = Math.round(142 + n * 36 + grit * 10);
        img.data[i + 1] = Math.round(124 + n * 28 + grit * 8);
        img.data[i + 2] = Math.round(88 + n * 18 + grit * 6);
      } else {
        const g = Math.round(26 + n * 12 + grit * 4);
        img.data[i] = g;
        img.data[i + 1] = g;
        img.data[i + 2] = g + 2;
      }
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeHumanTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 128, 256);
  ctx.fillStyle = "rgba(78,78,78,0.96)";
  ctx.beginPath();
  ctx.arc(64, 34, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(46, 54);
  ctx.lineTo(82, 54);
  ctx.lineTo(78, 128);
  ctx.lineTo(50, 128);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(34, 60, 12, 58);
  ctx.fillRect(82, 60, 12, 58);
  ctx.fillRect(50, 126, 12, 96);
  ctx.fillRect(66, 126, 12, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
