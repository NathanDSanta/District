/**
 * Materials and painted textures for the house.
 *
 * Everything uses toon shading with a soft three-step ramp, so the furniture
 * and rooms read as the same hand-painted world as the anime characters.
 * Textures are drawn on canvases at start-up: no image files, and every
 * floor or wall gets its colours from the room palette.
 */
import {
  CanvasTexture,
  Color,
  DataTexture,
  LinearFilter,
  MeshToonMaterial,
  RedFormat,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";
import { rng } from "../characters/catalog";
import type { FloorKind } from "./layout";

let ramp: DataTexture | null = null;

/** Light → shade ramp: deep shade, soft mid, full light, slightly blended. */
export function toonRamp(): DataTexture {
  if (ramp) return ramp;
  const steps = new Uint8Array([120, 120, 165, 205, 235, 250, 255, 255]);
  ramp = new DataTexture(steps, steps.length, 1, RedFormat);
  ramp.magFilter = LinearFilter;
  ramp.minFilter = LinearFilter;
  ramp.needsUpdate = true;
  return ramp;
}

export function toon(color: string | Color, map: Texture | null = null, extra: Partial<MeshToonMaterial> = {}): MeshToonMaterial {
  const m = new MeshToonMaterial({ color, map, gradientMap: toonRamp() });
  Object.assign(m, extra);
  return m;
}

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")!];
}

function finish(c: HTMLCanvasElement, repeat = 1): CanvasTexture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  return t;
}

const shade = (hex: string, amount: number) => {
  const c = new Color(hex);
  c.offsetHSL(0, 0, amount);
  return `#${c.getHexString()}`;
};

function planks(base: string, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(1024);
  const r = rng(seed);
  const rows = 8;
  const h = 1024 / rows;
  for (let row = 0; row < rows; row++) {
    let x = -r() * 400;
    while (x < 1024) {
      const len = 300 + r() * 420;
      g.fillStyle = shade(base, (r() - 0.5) * 0.08);
      g.fillRect(x, row * h, len, h);
      // Soft grain streaks.
      g.globalAlpha = 0.08;
      for (let s = 0; s < 6; s++) {
        g.fillStyle = shade(base, -0.12);
        g.fillRect(x, row * h + r() * h, len, 1 + r() * 2);
      }
      g.globalAlpha = 1;
      g.fillStyle = shade(base, -0.2);
      g.fillRect(x, row * h, 3, h);
      x += len;
    }
    g.fillStyle = shade(base, -0.22);
    g.fillRect(0, row * h, 1024, 3);
  }
  return c;
}

function tiles(a: string, b: string, grout: string, count: number): HTMLCanvasElement {
  const [c, g] = canvas(1024);
  const s = 1024 / count;
  g.fillStyle = grout;
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < count; j++) {
      g.fillStyle = (i + j) % 2 ? a : b;
      g.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
      g.fillStyle = "rgba(255,255,255,0.18)";
      g.fillRect(i * s + 6, j * s + 6, s - 12, 4);
    }
  }
  return c;
}

function flagstones(seed: number): HTMLCanvasElement {
  const [c, g] = canvas(1024);
  const r = rng(seed);
  g.fillStyle = "#b8ad98";
  g.fillRect(0, 0, 1024, 1024);
  const rows = 5;
  const h = 1024 / rows;
  for (let row = 0; row < rows; row++) {
    let x = -r() * 120;
    while (x < 1024) {
      const w = 150 + r() * 160;
      g.fillStyle = shade("#ddd2bc", (r() - 0.5) * 0.1);
      roundRect(g, x + 4, row * h + 4, w - 8, h - 8, 18);
      x += w;
    }
  }
  return c;
}

function carpet(base: string, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(512);
  const r = rng(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = shade(base, (r() - 0.5) * 0.06);
    g.fillRect(r() * 512, r() * 512, 2, 2);
  }
  return c;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rad: number) {
  g.beginPath();
  g.moveTo(x + rad, y);
  g.arcTo(x + w, y, x + w, y + h, rad);
  g.arcTo(x + w, y + h, x, y + h, rad);
  g.arcTo(x, y + h, x, y, rad);
  g.arcTo(x, y, x + w, y, rad);
  g.closePath();
  g.fill();
}

/** Wall paint with a faint printed pattern, so big walls are never flat. */
export function wallpaper(paint: string, seed: number): CanvasTexture {
  const [c, g] = canvas(512);
  const r = rng(seed);
  g.fillStyle = paint;
  g.fillRect(0, 0, 512, 512);
  const style = seed % 3;
  g.fillStyle = shade(paint, -0.035);
  if (style === 0) {
    for (let x = 0; x < 512; x += 64) g.fillRect(x, 0, 18, 512);
  } else if (style === 1) {
    for (let y = 32; y < 512; y += 64)
      for (let x = (y / 64) % 2 ? 32 : 0; x < 512; x += 64) {
        g.beginPath();
        g.arc(x, y, 6 + r() * 2, 0, Math.PI * 2);
        g.fill();
      }
  } else {
    for (let y = 0; y < 512; y += 128)
      for (let x = 0; x < 512; x += 128) {
        g.beginPath();
        g.moveTo(x + 64, y + 20);
        g.lineTo(x + 100, y + 64);
        g.lineTo(x + 64, y + 108);
        g.lineTo(x + 28, y + 64);
        g.closePath();
        g.fill();
      }
  }
  return finish(c);
}

/** Panelled lower wall. */
export function wainscot(color: string): CanvasTexture {
  const [c, g] = canvas(256);
  g.fillStyle = color;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = shade(color, 0.06);
  roundRect(g, 24, 30, 208, 196, 10);
  g.fillStyle = shade(color, -0.05);
  roundRect(g, 34, 40, 188, 176, 8);
  g.fillStyle = shade(color, 0.03);
  roundRect(g, 40, 46, 176, 164, 6);
  return finish(c);
}

const floorCache = new Map<string, CanvasTexture>();

export function floorTexture(kind: FloorKind, tint: string): CanvasTexture {
  const key = `${kind}:${tint}`;
  let t = floorCache.get(key);
  if (t) return t;
  switch (kind) {
    case "oak":
      t = finish(planks("#d6a874", 3));
      break;
    case "walnut":
      t = finish(planks("#8e5f3f", 7));
      break;
    case "tile":
      t = finish(tiles("#f1e6cf", "#e3cfa8", "#cdb790", 6));
      break;
    case "bath":
      t = finish(tiles("#f4fbfb", "#dcefef", "#b9d4d6", 10));
      break;
    case "stone":
      t = finish(flagstones(11));
      break;
    case "carpet":
      t = finish(carpet(tint, 5));
      break;
  }
  floorCache.set(key, t);
  return t;
}

export function grassTexture(): CanvasTexture {
  const [c, g] = canvas(512);
  const r = rng(21);
  g.fillStyle = "#86c46a";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = shade("#86c46a", (r() - 0.45) * 0.12);
    const x = r() * 512;
    const y = r() * 512;
    g.fillRect(x, y, 2, 5 + r() * 6);
  }
  return finish(c, 1);
}
