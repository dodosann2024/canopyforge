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
        const flake = fbm(u * 3.2, v * 4.4, 8);
        const crack = Math.abs(Math.sin(u * 18 + fbm(u * 2, v * 6, 3) * 3));
        n = flake > 0.48 ? 0.86 + n * 0.12 : 0.48 + n * 0.2;
        if (crack > 0.94) n *= 0.7;
      } else if (species === "pine") {
        const plate = Math.abs(Math.sin(u * 22 + n * 5));
        n = 0.28 + plate * 0.28 + n * 0.22;
      } else {
        const ridge = Math.abs(Math.sin(u * 26 + fbm(u * 2, v * 3, 5) * 4));
        n = 0.22 + n * 0.4 + ridge * 0.16;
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

function leafFill(look: SpeciesLook, shade: number): string {
  const lift = 1.02 + shade * 0.22;
  return `rgb(${Math.round(Math.min(255, look.leaf[0] * 255 * lift))},${Math.round(Math.min(255, look.leaf[1] * 255 * lift))},${Math.round(Math.min(255, look.leaf[2] * 255 * lift))})`;
}

function drawLeafShape(ctx: CanvasRenderingContext2D, look: SpeciesLook, species: SpeciesId): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w * 0.5, h * 0.94);

  if (species === "pine" || look.needle) {
    for (let i = -4; i <= 4; i++) {
      ctx.fillStyle = leafFill(look, 0.35 + (i + 4) * 0.06);
      ctx.beginPath();
      ctx.moveTo(i * 6, 0);
      ctx.quadraticCurveTo(i * 9, -h * 0.48, i * 3.2, -h * 0.9);
      ctx.quadraticCurveTo(i * 1.4, -h * 0.46, i * 6 - 2.4, 0);
      ctx.fill();
    }
  } else if (species === "willow") {
    ctx.fillStyle = leafFill(look, 0.55);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(w * 0.14, -h * 0.42, 0, -h * 0.88);
    ctx.quadraticCurveTo(-w * 0.14, -h * 0.42, 0, 0);
    ctx.fill();
  } else if (species === "oak") {
    ctx.fillStyle = leafFill(look, 0.5);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const y = -t * h * 0.86;
      const lobe = Math.sin(t * Math.PI * 5) * w * 0.07;
      const width = Math.sin(t * Math.PI) * w * 0.3 + lobe;
      ctx.lineTo(width, y);
    }
    for (let i = 12; i >= 0; i--) {
      const t = i / 12;
      const y = -t * h * 0.86;
      const lobe = Math.sin(t * Math.PI * 5) * w * 0.07;
      const width = Math.sin(t * Math.PI) * w * 0.3 + lobe;
      ctx.lineTo(-width, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (species === "birch") {
    ctx.fillStyle = leafFill(look, 0.6);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(w * 0.3, -h * 0.32, w * 0.1, -h * 0.68);
    ctx.quadraticCurveTo(0, -h * 0.92, -w * 0.1, -h * 0.68);
    ctx.quadraticCurveTo(-w * 0.3, -h * 0.32, 0, 0);
    ctx.fill();
  } else {
    ctx.fillStyle = leafFill(look, 0.48);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    const tips = [
      [-0.36, -0.4],
      [-0.24, -0.68],
      [0, -0.9],
      [0.24, -0.68],
      [0.36, -0.4],
    ];
    ctx.lineTo(-w * 0.07, -h * 0.16);
    for (const [tx, ty] of tips) {
      ctx.quadraticCurveTo(tx * w * 0.62, ty * h * 0.62, tx * w, ty * h);
      ctx.quadraticCurveTo(tx * w * 0.4, ty * h * 0.5, tx * w * 0.1, -h * 0.26);
    }
    ctx.lineTo(w * 0.07, -h * 0.16);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = "rgba(255, 244, 190, 0.28)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.lineTo(0, -h * 0.78);
  ctx.stroke();
  ctx.strokeStyle = "rgba(40, 52, 18, 0.22)";
  ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i++) {
    const y = -h * (0.18 + i * 0.12);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w * 0.16, y - h * 0.06);
    ctx.moveTo(0, y);
    ctx.lineTo(-w * 0.16, y - h * 0.06);
    ctx.stroke();
  }
  ctx.restore();
}

export function makeLeafTexture(species: SpeciesId): THREE.CanvasTexture {
  const look = SPECIES[species].look;
  const [c, ctx] = canvas(256);
  drawLeafShape(ctx, look, species);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.premultiplyAlpha = false;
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
