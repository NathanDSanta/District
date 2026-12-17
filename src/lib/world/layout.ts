/**
 * The floor plan of the house, as plain data.
 *
 * Coordinates are metres; +x is east, +z is south (towards the front
 * garden). Everything here is pure so the plan can be checked in tests:
 * rooms tile the house exactly, doors line up with walls, and so on.
 */

export const WALL_HEIGHT = 3;
export const WALL_THICK = 0.2;
export const DOOR_HEIGHT = 2.3;
export const SILL = 0.9;
export const WINDOW_TOP = 2.45;

/** The house footprint. */
export const HOUSE = { x0: -16, x1: 16, z0: -10, z1: 10 } as const;

export type FloorKind = "oak" | "walnut" | "tile" | "stone" | "carpet" | "bath";

export interface Room {
  id: string;
  name: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  floor: FloorKind;
  /** Wall paint (lower part has wainscoting in a darker tone). */
  paint: string;
  wainscot: string;
}

export const ROOMS: readonly Room[] = [
  { id: "bedroom", name: "Bedroom", x0: -16, x1: -8, z0: -10, z1: -2, floor: "carpet", paint: "#f3e6ea", wainscot: "#c99aa8" },
  { id: "bath", name: "Bathroom", x0: -8, x1: -4, z0: -10, z1: -2, floor: "bath", paint: "#e4f1f2", wainscot: "#8fbfc4" },
  { id: "library", name: "Library", x0: -4, x1: 4, z0: -10, z1: -2, floor: "walnut", paint: "#efe3cf", wainscot: "#8a5f43" },
  { id: "studio", name: "Studio", x0: 4, x1: 10, z0: -10, z1: -2, floor: "oak", paint: "#e8eedf", wainscot: "#93a87c" },
  { id: "games", name: "Game room", x0: 10, x1: 16, z0: -10, z1: -2, floor: "carpet", paint: "#e3e3f3", wainscot: "#6e6fa6" },
  { id: "kitchen", name: "Kitchen", x0: -16, x1: -7, z0: -2, z1: 10, floor: "tile", paint: "#f6efe0", wainscot: "#d9b77c" },
  { id: "dining", name: "Dining room", x0: -7, x1: 0, z0: -2, z1: 10, floor: "oak", paint: "#f4ead9", wainscot: "#a77b55" },
  { id: "living", name: "Living room", x0: 0, x1: 10, z0: -2, z1: 10, floor: "oak", paint: "#f5ecdc", wainscot: "#7f9cb3" },
  { id: "sunroom", name: "Sunroom", x0: 10, x1: 16, z0: -2, z1: 10, floor: "stone", paint: "#f1f4e9", wainscot: "#a3b88f" },
];

export type OpeningKind = "door" | "arch" | "window" | "front";

export interface Opening {
  /** Distance of the opening's centre from the wall's start point. */
  at: number;
  width: number;
  kind: OpeningKind;
}

export interface Wall {
  /** Start and end; walls are axis-aligned. */
  ax: number;
  az: number;
  bx: number;
  bz: number;
  exterior: boolean;
  openings: Opening[];
}

const door = (at: number, width = 1.2): Opening => ({ at, width, kind: "door" });
const arch = (at: number, width: number): Opening => ({ at, width, kind: "arch" });
const win = (at: number, width = 1.6): Opening => ({ at, width, kind: "window" });

export const WALLS: readonly Wall[] = [
  // Outside walls, clockwise from the north-west corner.
  { ax: -16, az: -10, bx: 16, bz: -10, exterior: true, openings: [win(4), win(10, 1.2), win(16, 2.4), win(23), win(29)] },
  { ax: 16, az: -10, bx: 16, bz: 10, exterior: true, openings: [win(4), win(10, 2.4), win(14, 2.4), win(17.5, 2)] },
  {
    ax: 16, az: 10, bx: -16, bz: 10, exterior: true,
    openings: [win(1.8, 2.2), win(4.4, 2.2), win(8), { at: 11, width: 1.6, kind: "front" }, win(14.5, 2.2), win(19.5), win(25), win(29)],
  },
  { ax: -16, az: 10, bx: -16, bz: -10, exterior: true, openings: [win(3.5), win(8.5), win(14), win(17.5)] },
  // Between the back rooms and the front rooms.
  { ax: -16, az: -2, bx: 16, bz: -2, exterior: false, openings: [door(4.5), door(10), arch(13.5, 2.4), door(23), door(29)] },
  // Back row partitions.
  { ax: -8, az: -10, bx: -8, bz: -2, exterior: false, openings: [] },
  { ax: -4, az: -10, bx: -4, bz: -2, exterior: false, openings: [] },
  { ax: 4, az: -10, bx: 4, bz: -2, exterior: false, openings: [door(5)] },
  { ax: 10, az: -10, bx: 10, bz: -2, exterior: false, openings: [door(5)] },
  // Front row partitions: wide openings keep the ground floor open-plan.
  { ax: -7, az: -2, bx: -7, bz: 10, exterior: false, openings: [arch(5, 3)] },
  { ax: 0, az: -2, bx: 0, bz: 10, exterior: false, openings: [arch(6, 4)] },
  { ax: 10, az: -2, bx: 10, bz: 10, exterior: false, openings: [arch(6, 3.2)] },
];

export function wallLength(w: Wall): number {
  return Math.hypot(w.bx - w.ax, w.bz - w.az);
}

/** Unit direction from start to end. */
export function wallDir(w: Wall): [number, number] {
  const len = wallLength(w);
  return [(w.bx - w.ax) / len, (w.bz - w.az) / len];
}

/** A solid box of wall: from `from` to `to` along the wall, `y0` to `y1` high. */
export interface WallPiece {
  from: number;
  to: number;
  y0: number;
  y1: number;
}

/** Splits a wall into solid pieces around its openings. */
export function wallPieces(w: Wall): WallPiece[] {
  const len = wallLength(w);
  const ops = [...w.openings].sort((a, b) => a.at - b.at);
  const pieces: WallPiece[] = [];
  let cursor = 0;
  for (const o of ops) {
    const a = o.at - o.width / 2;
    const b = o.at + o.width / 2;
    if (a > cursor) pieces.push({ from: cursor, to: a, y0: 0, y1: WALL_HEIGHT });
    if (o.kind === "window") {
      pieces.push({ from: a, to: b, y0: 0, y1: SILL });
      pieces.push({ from: a, to: b, y0: WINDOW_TOP, y1: WALL_HEIGHT });
    } else {
      const top = o.kind === "arch" ? 2.6 : DOOR_HEIGHT;
      pieces.push({ from: a, to: b, y0: top, y1: WALL_HEIGHT });
    }
    cursor = b;
  }
  if (cursor < len) pieces.push({ from: cursor, to: len, y0: 0, y1: WALL_HEIGHT });
  return pieces;
}

/** Openings people can walk through, as world points (centre) and width. */
export function passages(): { x: number; z: number; width: number; wall: Wall }[] {
  const out: { x: number; z: number; width: number; wall: Wall }[] = [];
  for (const w of WALLS) {
    const [dx, dz] = wallDir(w);
    for (const o of w.openings) {
      if (o.kind === "window") continue;
      out.push({ x: w.ax + dx * o.at, z: w.az + dz * o.at, width: o.width, wall: w });
    }
  }
  return out;
}

export function roomAt(x: number, z: number): Room | undefined {
  return ROOMS.find((r) => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1);
}
