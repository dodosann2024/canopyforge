import * as THREE from "three";
import type { SpeciesId, SpeciesLook } from "../core/types";
import { SPECIES } from "../core/species";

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
      let n = fbm(u * 6, v * 18, species.length * 3);
      if (species === "birch") {
        const band = Math.abs(Math.sin(v * 40 + fbm(u * 3, v * 8, 2) * 4));
        n = band > 0.92 ? 0.15 : 0.82 + n * 0.12;
      } else if (species === "sycamore") {
        const flake = fbm(u * 4, v * 5, 8);
        n = flake > 0.55 ? 0.72 + n * 0.2 : 0.38 + n * 0.25;
      } else if (species === "pine") {
        n = 0.35 + Math.abs(Math.sin(u * 28 + n * 4)) * 0.25 + n * 0.2;
      } else {
        n = 0.28 + n * 0.45 + Math.abs(Math.sin(u * 22)) * 0.08;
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
  tex.anisotropy = 4;
  return tex;
}

function drawLeafShape(ctx: CanvasRenderingContext2D, look: SpeciesLook, species: SpeciesId): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w * 0.5, h * 0.92);
  const col = look.leaf;
  ctx.fillStyle = `rgb(${Math.round(col[0] * 255)},${Math.round(col[1] * 255)},${Math.round(col[2] * 255)})`;
  ctx.strokeStyle = `rgba(30,40,16,0.35)`;
  ctx.lineWidth = 2;

  if (species === "pine" || look.needle) {
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 7, 0);
      ctx.quadraticCurveTo(i * 10, -h * 0.45, i * 4, -h * 0.88);
      ctx.quadraticCurveTo(i * 2, -h * 0.45, i * 7 - 3, 0);
      ctx.fill();
    }
  } else if (species === "willow") {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(w * 0.16, -h * 0.4, 0, -h * 0.86);
    ctx.quadraticCurveTo(-w * 0.16, -h * 0.4, 0, 0);
    ctx.fill();
  } else if (species === "oak") {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const y = -t * h * 0.84;
      const lobe = Math.sin(t * Math.PI * 5) * w * 0.08;
      const width = Math.sin(t * Math.PI) * w * 0.28 + lobe;
      ctx.lineTo(width, y);
    }
    for (let i = 10; i >= 0; i--) {
      const t = i / 10;
      const y = -t * h * 0.84;
      const lobe = Math.sin(t * Math.PI * 5) * w * 0.08;
      const width = Math.sin(t * Math.PI) * w * 0.28 + lobe;
      ctx.lineTo(-width, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (species === "birch") {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(w * 0.28, -h * 0.35, w * 0.08, -h * 0.7);
    ctx.quadraticCurveTo(0, -h * 0.9, -w * 0.08, -h * 0.7);
    ctx.quadraticCurveTo(-w * 0.28, -h * 0.35, 0, 0);
    ctx.fill();
  } else {
    // palmate sycamore leaf
    ctx.beginPath();
    ctx.moveTo(0, 0);
    const tips = [
      [-0.34, -0.42],
      [-0.22, -0.7],
      [0, -0.88],
      [0.22, -0.7],
      [0.34, -0.42],
    ];
    ctx.lineTo(-w * 0.08, -h * 0.18);
    for (const [tx, ty] of tips) {
      ctx.quadraticCurveTo(tx * w * 0.7, ty * h * 0.7, tx * w, ty * h);
      ctx.quadraticCurveTo(tx * w * 0.45, ty * h * 0.55, tx * w * 0.12, -h * 0.28);
    }
    ctx.lineTo(w * 0.08, -h * 0.18);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = "rgba(255,255,220,0.18)";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -h * 0.8);
  ctx.stroke();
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
      const n = fbm(x / 48, y / 48, outdoor ? 3 : 9);
      const i = (y * size + x) * 4;
      if (outdoor) {
        img.data[i] = Math.round(150 + n * 40);
        img.data[i + 1] = Math.round(132 + n * 32);
        img.data[i + 2] = Math.round(96 + n * 22);
      } else {
        const g = Math.round(28 + n * 10);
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
  tex.repeat.set(18, 18);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeHumanTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 128, 256);
  ctx.fillStyle = "rgba(92,92,92,0.95)";
  ctx.beginPath();
  ctx.arc(64, 36, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(50, 54, 28, 78);
  ctx.fillRect(38, 62, 14, 62);
  ctx.fillRect(76, 62, 14, 62);
  ctx.fillRect(50, 130, 12, 90);
  ctx.fillRect(66, 130, 12, 90);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
