/**
 * Hand-built pieces the asset packs don't have: fireplace, televisions,
 * piano, easel, arcade cabinet, bath, vanity, pendant lamps and a pond.
 * Built from simple rounded shapes with the same toon materials, so they sit
 * naturally next to the packs' furniture.
 */
import {
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PointLight,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  type Material,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { toon } from "./materials";
import type { Footprint } from "./props";

export interface Decor {
  object: Group;
  footprint: Footprint | null;
  /** Lights that turn on in the evening. */
  lamps: PointLight[];
  /** Materials that glow more at night (lamp shades, screens, fire). */
  glow: Material[];
}

function rbox(w: number, h: number, d: number, r = 0.04): RoundedBoxGeometry {
  return new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2));
}

function mesh(geo: Mesh["geometry"], mat: Material, x: number, y: number, z: number): Mesh {
  const m = new Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Turns and places a piece; returns its footprint (axis-aligned). */
function finish(object: Group, x: number, z: number, rot: number, w: number, d: number, blocks = true): Footprint | null {
  object.position.set(x, 0, z);
  object.rotation.y = (rot * Math.PI) / 180;
  if (!blocks) return null;
  const turned = Math.abs(Math.sin(object.rotation.y)) > 0.5;
  const hw = (turned ? d : w) / 2;
  const hd = (turned ? w : d) / 2;
  return { x0: x - hw, z0: z - hd, x1: x + hw, z1: z + hd };
}

function painted(draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w = 512, h = 512): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** A soft gradient "screen" with a few shapes, like a game or show paused. */
function screenTexture(hueA: string, hueB: string): CanvasTexture {
  return painted((g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, hueA);
    grad.addColorStop(1, hueB);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.beginPath();
    g.arc(w * 0.72, h * 0.35, h * 0.12, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(20,30,60,0.35)";
    g.beginPath();
    g.moveTo(0, h * 0.8);
    g.quadraticCurveTo(w * 0.3, h * 0.55, w * 0.55, h * 0.75);
    g.quadraticCurveTo(w * 0.8, h * 0.9, w, h * 0.7);
    g.lineTo(w, h);
    g.lineTo(0, h);
    g.fill();
  }, 512, 288);
}

export function television(x: number, z: number, rot: number, width = 1.6, mounted = 1.0): Decor {
  const g = new Group();
  const h = width * 0.5625;
  const body = toon("#1f2230");
  const screen = new MeshBasicMaterial({ map: screenTexture("#7cc4ff", "#c79bff") });
  g.add(mesh(rbox(width + 0.06, h + 0.06, 0.06, 0.02), body, 0, mounted + h / 2, 0.03));
  const s = mesh(rbox(width - 0.02, h - 0.02, 0.01, 0.005), screen, 0, mounted + h / 2, 0.065);
  s.castShadow = false;
  g.add(s);
  return { object: g, footprint: finish(g, x, z, rot, width, 0.15, false), lamps: [], glow: [screen] };
}

export function fireplace(x: number, z: number, rot: number): Decor {
  const g = new Group();
  const brick = toon("#c98a6b", painted((c, w, h) => {
    c.fillStyle = "#e9d8c4";
    c.fillRect(0, 0, w, h);
    const bh = h / 12;
    for (let r = 0; r < 12; r++) {
      for (let i = -1; i < 8; i++) {
        c.fillStyle = ["#c98a6b", "#b97a5d", "#d39a7a"][(r * 7 + i * 3) % 3];
        c.fillRect(i * (w / 6) + (r % 2) * (w / 12) + 3, r * bh + 3, w / 6 - 6, bh - 6);
      }
    }
  }));
  const stone = toon("#efe6d8");
  g.add(mesh(rbox(1.9, 1.25, 0.5, 0.04), brick, 0, 0.625, 0));
  g.add(mesh(rbox(2.1, 0.12, 0.62, 0.03), stone, 0, 1.3, 0.04));
  g.add(mesh(rbox(2.0, 0.08, 0.7, 0.02), stone, 0, 0.04, 0.1));
  // Firebox opening and glowing logs.
  const dark = toon("#2b1e1a");
  g.add(mesh(rbox(1.0, 0.7, 0.1, 0.02), dark, 0, 0.45, 0.22));
  const fire = new MeshBasicMaterial({ color: "#ffb35c" });
  const flame = mesh(new SphereGeometry(0.16, 16, 12), fire, 0, 0.3, 0.24);
  flame.scale.set(1.6, 1.1, 0.5);
  flame.castShadow = false;
  g.add(flame);
  const log = toon("#6b4330");
  for (const a of [-0.25, 0.25]) {
    const l = mesh(new CylinderGeometry(0.06, 0.06, 0.6, 10), log, 0, 0.2, 0.25);
    l.rotation.z = Math.PI / 2;
    l.rotation.y = a;
    g.add(l);
  }
  const light = new PointLight("#ffa45c", 0, 6, 1.6);
  light.position.set(0, 0.5, 0.6);
  g.add(light);
  return { object: g, footprint: finish(g, x, z, rot, 2.1, 0.75), lamps: [light], glow: [fire] };
}

export function piano(x: number, z: number, rot: number): Decor {
  const g = new Group();
  const black = toon("#24212b");
  g.add(mesh(rbox(1.5, 1.15, 0.5, 0.04), black, 0, 0.575 + 0.05, -0.1));
  const keys = toon("#ffffff", painted((c, w, h) => {
    c.fillStyle = "#fbfbf7";
    c.fillRect(0, 0, w, h);
    const n = 36;
    for (let i = 0; i < n; i++) {
      c.fillStyle = "#c9c6bf";
      c.fillRect((i * w) / n, 0, 2, h);
      if ([0, 1, 3, 4, 5].includes(i % 7) && i < n - 1) {
        c.fillStyle = "#1e1c22";
        c.fillRect(((i + 0.65) * w) / n, 0, (w / n) * 0.7, h * 0.6);
      }
    }
  }, 1024, 128));
  g.add(mesh(rbox(1.4, 0.05, 0.22, 0.01), keys, 0, 0.74, 0.25));
  g.add(mesh(rbox(1.5, 0.08, 0.3, 0.02), black, 0, 0.69, 0.25));
  for (const sx of [-0.68, 0.68]) g.add(mesh(rbox(0.08, 0.7, 0.3, 0.02), black, sx, 0.35, 0.25));
  // Bench.
  const bench = toon("#3a2f3b");
  g.add(mesh(rbox(0.8, 0.08, 0.36, 0.03), toon("#7d3f52"), 0, 0.48, 0.78));
  for (const sx of [-0.33, 0.33]) g.add(mesh(rbox(0.06, 0.44, 0.3, 0.02), bench, sx, 0.22, 0.78));
  return { object: g, footprint: finish(g, x, z, rot, 1.55, 1.25), lamps: [], glow: [] };
}

export function easel(x: number, z: number, rot: number): Decor {
  const g = new Group();
  const wood = toon("#b6875c");
  for (const [sx, tilt] of [[-0.3, 0.12], [0.3, -0.12]] as const) {
    const leg = mesh(rbox(0.05, 1.8, 0.05, 0.02), wood, sx, 0.9, 0);
    leg.rotation.z = tilt;
    g.add(leg);
  }
  const back = mesh(rbox(0.05, 1.7, 0.05, 0.02), wood, 0, 0.85, -0.35);
  back.rotation.x = -0.25;
  g.add(back);
  g.add(mesh(rbox(0.8, 0.05, 0.1, 0.02), wood, 0, 0.75, 0.04));
  const art = toon("#ffffff", painted((c, w, h) => {
    const grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#9fd4ff");
    grad.addColorStop(1, "#ffe2b8");
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#7fb069";
    c.beginPath();
    c.moveTo(0, h * 0.75);
    c.quadraticCurveTo(w * 0.4, h * 0.5, w, h * 0.7);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.fill();
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.arc(w * 0.3, h * 0.3, 40, 0, Math.PI * 2);
    c.fill();
  }, 256, 320));
  g.add(mesh(rbox(0.7, 0.85, 0.03, 0.01), art, 0, 1.22, 0.05));
  return { object: g, footprint: finish(g, x, z, rot, 0.8, 0.6), lamps: [], glow: [] };
}

export function arcade(x: number, z: number, rot: number, color = "#ff6fae"): Decor {
  const g = new Group();
  const body = toon(color);
  const dark = toon("#262338");
  g.add(mesh(rbox(0.7, 1.75, 0.7, 0.04), body, 0, 0.875, 0));
  g.add(mesh(rbox(0.72, 0.15, 0.4, 0.03), dark, 0, 1.0, 0.3));
  const screen = new MeshBasicMaterial({ map: screenTexture("#3b2b7a", "#ff7ad9") });
  const s = mesh(rbox(0.52, 0.42, 0.02, 0.01), screen, 0, 1.38, 0.34);
  s.rotation.x = -0.25;
  s.castShadow = false;
  g.add(s);
  const marquee = new MeshBasicMaterial({ color: "#ffe9a8" });
  g.add(mesh(rbox(0.66, 0.16, 0.05, 0.02), marquee, 0, 1.68, 0.34));
  for (const [bx, c] of [[-0.12, "#ffd166"], [0.0, "#06d6a0"], [0.12, "#ef476f"]] as const) {
    g.add(mesh(new SphereGeometry(0.03, 10, 8), toon(c), bx, 1.09, 0.42));
  }
  return { object: g, footprint: finish(g, x, z, rot, 0.75, 0.8), lamps: [], glow: [screen, marquee] };
}

export function bathtub(x: number, z: number, rot: number): Decor {
  const g = new Group();
  const enamel = toon("#fbfdff");
  g.add(mesh(rbox(1.7, 0.6, 0.85, 0.2), enamel, 0, 0.32, 0));
  const water = toon("#9fdcf0", null, { transparent: true, opacity: 0.85 });
  const w = mesh(rbox(1.45, 0.02, 0.62, 0.01), water, 0, 0.6, 0);
  w.castShadow = false;
  g.add(w);
  const brass = toon("#d8b45c");
  g.add(mesh(new CylinderGeometry(0.025, 0.025, 0.35, 10), brass, -0.75, 0.75, 0));
  // Little rubber duck.
  g.add(mesh(new SphereGeometry(0.06, 12, 10), toon("#ffd23f"), 0.25, 0.65, 0.1));
  return { object: g, footprint: finish(g, x, z, rot, 1.75, 0.9), lamps: [], glow: [] };
}

export function vanity(x: number, z: number, rot: number): Decor {
  const g = new Group();
  g.add(mesh(rbox(1.0, 0.8, 0.5, 0.04), toon("#e9f3f2"), 0, 0.4, 0));
  g.add(mesh(rbox(1.08, 0.06, 0.56, 0.02), toon("#bfa588"), 0, 0.83, 0));
  g.add(mesh(new CylinderGeometry(0.2, 0.16, 0.08, 20), toon("#ffffff"), 0, 0.89, 0.02));
  const frame = mesh(new TorusGeometry(0.36, 0.035, 10, 32), toon("#d8b45c"), 0, 1.6, -0.22);
  g.add(frame);
  const mirror = new MeshBasicMaterial({ color: "#d9eef8" });
  const disc = mesh(new CylinderGeometry(0.35, 0.35, 0.01, 32), mirror, 0, 1.6, -0.235);
  disc.rotation.x = Math.PI / 2;
  disc.castShadow = false;
  g.add(disc);
  return { object: g, footprint: finish(g, x, z, rot, 1.1, 0.6), lamps: [], glow: [] };
}

export function pendant(x: number, z: number, y = 2.15, color = "#ffe1a8"): Decor {
  const g = new Group();
  g.add(mesh(new CylinderGeometry(0.008, 0.008, 3 - y, 6), toon("#3a3030"), 0, y + (3 - y) / 2, 0));
  const shadeMat = new MeshBasicMaterial({ color });
  const shade = mesh(new SphereGeometry(0.22, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon("#f6efe3"), 0, y, 0);
  g.add(shade);
  const bulb = mesh(new SphereGeometry(0.09, 12, 10), shadeMat, 0, y - 0.04, 0);
  bulb.castShadow = false;
  g.add(bulb);
  const light = new PointLight("#ffd29a", 0, 7, 1.5);
  light.position.set(0, y - 0.25, 0);
  g.add(light);
  g.position.set(x, 0, z);
  return { object: g, footprint: null, lamps: [light], glow: [shadeMat] };
}

export function pond(x: number, z: number, radius: number): Decor {
  const g = new Group();
  const rim = toon("#cfc6b4");
  const ring = mesh(new TorusGeometry(radius, 0.18, 10, 40), rim, 0, 0.02, 0);
  ring.rotation.x = Math.PI / 2;
  ring.scale.z = 0.6;
  g.add(ring);
  // Lit like everything else, so the pond darkens at night instead of glowing.
  const water = toon("#7cc9e6", null, { transparent: true, opacity: 0.9 });
  const w = mesh(new CylinderGeometry(radius, radius, 0.02, 40), water, 0, 0.0, 0);
  w.castShadow = false;
  g.add(w);
  // Lily pads.
  const pad = toon("#6fbf73");
  for (const [px, pz, s] of [[0.4, 0.3, 1], [-0.5, -0.2, 0.8], [0.1, -0.55, 0.7]] as const) {
    const p = mesh(new CylinderGeometry(0.16 * s, 0.16 * s, 0.01, 16), pad, px * radius, 0.02, pz * radius);
    p.castShadow = false;
    g.add(p);
  }
  g.position.set(x, 0, z);
  return {
    object: g,
    footprint: { x0: x - radius - 0.2, z0: z - radius - 0.2, x1: x + radius + 0.2, z1: z + radius + 0.2 },
    lamps: [],
    glow: [],
  };
}

export function clock(x: number, y: number, z: number, rot: number): Decor {
  const g = new Group();
  const face = toon("#ffffff", painted((c, w, h) => {
    c.fillStyle = "#fffaf0";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#5a4636";
    c.lineWidth = 10;
    c.beginPath();
    c.arc(w / 2, h / 2, w / 2 - 8, 0, Math.PI * 2);
    c.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      c.fillStyle = "#5a4636";
      c.beginPath();
      c.arc(w / 2 + Math.sin(a) * w * 0.38, h / 2 - Math.cos(a) * h * 0.38, 7, 0, Math.PI * 2);
      c.fill();
    }
  }, 256, 256));
  const disc = mesh(new CylinderGeometry(0.25, 0.25, 0.04, 32), face, 0, 0, 0);
  disc.rotation.x = Math.PI / 2;
  g.add(disc);
  g.position.set(x, y, z);
  g.rotation.y = (rot * Math.PI) / 180;
  return { object: g, footprint: null, lamps: [], glow: [] };
}
