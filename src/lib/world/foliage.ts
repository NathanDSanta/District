/**
 * Soft, painterly trees, bushes and flowers for the garden.
 *
 * The canopies are clusters of spheres whose normals point away from the
 * cluster's centre instead of each sphere's own centre. With toon shading
 * that reads as one fluffy mass with a clean light and shadow side: the
 * look of trees in anime backgrounds.
 */
import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "../characters/catalog";
import { toon } from "./materials";
import type { Footprint } from "./props";

export interface FoliagePiece {
  object: Group;
  footprint: Footprint | null;
}

/** Blobs merged into one mesh, with "cluster" normals and a top-light tint. */
function blobCluster(blobs: { p: Vector3; r: number }[], centre: Vector3, low: Color, high: Color, seed: number): BufferGeometry {
  const random = rng(seed);
  const parts: BufferGeometry[] = [];
  let minY = Infinity;
  let maxY = -Infinity;
  for (const b of blobs) {
    const g = new IcosahedronGeometry(b.r, 3);
    // A little lumpiness so blobs aren't perfect balls.
    const pos = g.attributes.position;
    const v = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = Math.sin(v.x * 7.1 + seed) * Math.sin(v.y * 6.3) * Math.sin(v.z * 5.7 + seed * 0.5);
      v.multiplyScalar(1 + n * 0.06 + (random() - 0.5) * 0.02);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.translate(b.p.x, b.p.y, b.p.z);
    minY = Math.min(minY, b.p.y - b.r);
    maxY = Math.max(maxY, b.p.y + b.r);
    parts.push(g.toNonIndexed());
  }
  const merged = mergeGeometries(parts)!;
  const pos = merged.attributes.position;
  const normals = new Float32Array(pos.count * 3);
  const colors = new Float32Array(pos.count * 3);
  const v = new Vector3();
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).sub(centre);
    // Flatten the bottom a bit so the underside reads as shade, not a ball.
    v.y *= 1.25;
    v.normalize();
    normals.set([v.x, v.y, v.z], i * 3);
    const t = (pos.getY(i) - minY) / Math.max(0.01, maxY - minY);
    c.copy(low).lerp(high, Math.pow(t, 0.8));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  merged.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  merged.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return merged;
}

const LEAVES = [
  { low: "#3f8f5a", high: "#9fdc78" },
  { low: "#4b8c4a", high: "#b9e27c" },
  { low: "#3b7f6b", high: "#8fd6a0" },
  { low: "#b0613f", high: "#f2b45f" }, // autumn
  { low: "#b5577a", high: "#ffc4d6" }, // blossom
];

export function tree(x: number, z: number, size: number, seed: number, palette = 0): FoliagePiece {
  const random = rng(seed);
  const g = new Group();
  const trunkH = 1.6 * size;
  const trunk = new Mesh(new CylinderGeometry(0.12 * size, 0.22 * size, trunkH, 10), toon("#8a5e44"));
  trunk.position.y = trunkH / 2;
  trunk.castShadow = true;
  g.add(trunk);
  const centre = new Vector3(0, trunkH + 0.9 * size, 0);
  const blobs: { p: Vector3; r: number }[] = [{ p: centre.clone(), r: 1.05 * size }];
  const n = 6 + Math.floor(random() * 4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + random() * 0.5;
    const up = random() * 0.9 - 0.2;
    const d = (0.75 + random() * 0.3) * size;
    blobs.push({
      p: new Vector3(Math.cos(a) * d, centre.y + up * size * 0.8, Math.sin(a) * d),
      r: (0.55 + random() * 0.35) * size,
    });
  }
  blobs.push({ p: new Vector3(0, centre.y + 0.85 * size, 0), r: 0.7 * size });
  const leaves = LEAVES[palette % LEAVES.length];
  const geo = blobCluster(blobs, centre, new Color(leaves.low), new Color(leaves.high), seed);
  const canopy = new Mesh(geo, toon("#ffffff", null, { vertexColors: true }));
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  g.add(canopy);
  g.position.set(x, 0, z);
  g.rotation.y = random() * Math.PI * 2;
  const r = 0.35 * size;
  return { object: g, footprint: { x0: x - r, z0: z - r, x1: x + r, z1: z + r } };
}

export function bush(x: number, z: number, size: number, seed: number, flowers: string | null = null): FoliagePiece {
  const random = rng(seed);
  const g = new Group();
  const centre = new Vector3(0, 0.25 * size, 0);
  const blobs: { p: Vector3; r: number }[] = [];
  const n = 3 + Math.floor(random() * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    blobs.push({ p: new Vector3(Math.cos(a) * 0.3 * size, (0.3 + random() * 0.15) * size, Math.sin(a) * 0.3 * size), r: (0.32 + random() * 0.12) * size });
  }
  blobs.push({ p: new Vector3(0, 0.48 * size, 0), r: 0.36 * size });
  // Seeds can be negative (they come from positions), so wrap the index.
  const leaves = LEAVES[((seed % LEAVES.length) + LEAVES.length) % LEAVES.length];
  const mesh = new Mesh(blobCluster(blobs, centre, new Color(leaves.low), new Color(leaves.high), seed), toon("#ffffff", null, { vertexColors: true }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  if (flowers) {
    const petal = toon(flowers);
    const dots: BufferGeometry[] = [];
    for (let i = 0; i < 14; i++) {
      const a = random() * Math.PI * 2;
      const up = 0.3 + random() * 0.7;
      const r = 0.42 * size;
      const d = new IcosahedronGeometry(0.06 * size, 1);
      d.translate(Math.cos(a) * r * Math.sqrt(1 - up * up), 0.3 * size + up * r + 0.1 * size, Math.sin(a) * r * Math.sqrt(1 - up * up));
      dots.push(d);
    }
    g.add(new Mesh(mergeGeometries(dots)!, petal));
  }
  g.position.set(x, 0, z);
  const r = 0.4 * size;
  return { object: g, footprint: { x0: x - r, z0: z - r, x1: x + r, z1: z + r } };
}

/** A row of clipped hedge, from (ax, az) to (bx, bz). */
export function hedge(ax: number, az: number, bx: number, bz: number, seed: number): FoliagePiece {
  const random = rng(seed);
  const len = Math.hypot(bx - ax, bz - az);
  const blobs: { p: Vector3; r: number }[] = [];
  const steps = Math.ceil(len / 0.55);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    blobs.push({ p: new Vector3(t * len - len / 2, 0.5 + random() * 0.08, (random() - 0.5) * 0.1), r: 0.45 + random() * 0.08 });
  }
  const geo = blobCluster(blobs, new Vector3(0, 0.3, 0), new Color("#3f7f4f"), new Color("#93cf72"), seed);
  // Cluster normals along a line: point away from the hedge's spine instead.
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(0, (pos.getY(i) - 0.3) * 1.2, pos.getZ(i)).normalize();
    nrm.setXYZ(i, v.x, v.y, v.z);
  }
  const mesh = new Mesh(geo, toon("#ffffff", null, { vertexColors: true }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const g = new Group();
  g.add(mesh);
  g.position.set((ax + bx) / 2, 0, (az + bz) / 2);
  g.rotation.y = -Math.atan2(bz - az, bx - ax);
  const pad = 0.5;
  return {
    object: g,
    footprint: { x0: Math.min(ax, bx) - pad, z0: Math.min(az, bz) - pad, x1: Math.max(ax, bx) + pad, z1: Math.max(az, bz) + pad },
  };
}

/** Round stepping stones along a line. */
export function steppingStones(ax: number, az: number, bx: number, bz: number, seed: number): FoliagePiece {
  const random = rng(seed);
  const g = new Group();
  const len = Math.hypot(bx - ax, bz - az);
  const n = Math.max(2, Math.round(len / 0.75));
  const mat = toon("#e6dccb");
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const s = new Mesh(new CylinderGeometry(0.34 + random() * 0.06, 0.38, 0.06, 18), mat);
    s.scale.z = 0.8 + random() * 0.2;
    s.position.set(ax + (bx - ax) * t + (random() - 0.5) * 0.16, 0.0, az + (bz - az) * t);
    s.rotation.y = random() * Math.PI;
    s.receiveShadow = true;
    g.add(s);
  }
  return { object: g, footprint: null };
}

/** Darker and lighter patches on the lawn, so it's never one flat colour. */
export function lawnPatches(seed: number, count: number, area: Footprint): FoliagePiece {
  const random = rng(seed);
  const g = new Group();
  const dark = toon("#79b860", null, { transparent: true, opacity: 0.55, depthWrite: false });
  const light = toon("#a8d77c", null, { transparent: true, opacity: 0.5, depthWrite: false });
  for (let i = 0; i < count; i++) {
    const m = new Mesh(new CylinderGeometry(1, 1, 0.01, 24), random() < 0.5 ? dark : light);
    m.scale.set(1 + random() * 2.5, 1, 0.7 + random() * 1.8);
    m.position.set(area.x0 + random() * (area.x1 - area.x0), -0.012, area.z0 + random() * (area.z1 - area.z0));
    m.rotation.y = random() * Math.PI;
    m.receiveShadow = true;
    g.add(m);
  }
  return { object: g, footprint: null };
}
