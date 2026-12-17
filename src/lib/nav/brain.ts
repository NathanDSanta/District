/**
 * What a person does next: walk somewhere, sit, dance, look out of a
 * window, chat... A small state machine per person, driven by their Discord
 * status: online people roam and socialise, idle people settle somewhere
 * cosy for a long time, "do not disturb" people go and focus.
 */
import type { Spot, Tag } from "../world/furnish";
import type { Status } from "../discord/types";
import type { NavGrid, Point } from "./grid";

/** Reservations so two people never pick the same seat. */
export class SpotBook {
  private readonly taken = new Map<string, string>();

  take(spot: Spot, who: string): boolean {
    const holder = this.taken.get(spot.id);
    if (holder && holder !== who) return false;
    this.taken.set(spot.id, who);
    return true;
  }

  release(who: string): void {
    for (const [id, holder] of this.taken) if (holder === who) this.taken.delete(id);
  }

  isFree(spot: Spot, who: string): boolean {
    const holder = this.taken.get(spot.id);
    return !holder || holder === who;
  }
}

/** Where to stand before stepping onto a seat: half a metre in front of it. */
export function approachPoint(spot: Spot): Point {
  if (spot.kind !== "sit") return { x: spot.x, z: spot.z };
  if (spot.approach) return spot.approach;
  const a = (spot.face * Math.PI) / 180;
  return { x: spot.x + Math.sin(a) * 0.6, z: spot.z + Math.cos(a) * 0.6 };
}

/**
 * Finds a place to stand next to a seat. Sofas are reached from the front,
 * but a chair at a table faces the table, so its front is blocked: then try
 * its sides, then behind it. `gap` says how far a point is from walkable
 * floor (0 when it is walkable). The first point within reach wins;
 * otherwise the closest one, or null if every side is shut in.
 */
export function pickApproach(spot: Spot, gap: (p: Point) => number): Point | null {
  const a = (spot.face * Math.PI) / 180;
  const fx = Math.sin(a);
  const fz = Math.cos(a);
  // Forward, right, left, further forward, back: (forward, side) in metres.
  const tries: [number, number][] = [[0.6, 0], [0, 0.65], [0, -0.65], [0.85, 0], [-0.7, 0], [0.45, 0.55], [0.45, -0.55]];
  let best: Point | null = null;
  let bestGap = 0.6;
  for (const [f, sd] of tries) {
    const p = { x: spot.x + fx * f - fz * sd, z: spot.z + fz * f + fx * sd };
    const g = gap(p);
    if (g <= 0.25) return p;
    if (g < bestGap) {
      best = p;
      bestGap = g;
    }
  }
  return best;
}

const PREFERENCES: Record<Status, Partial<Record<Tag, number>>> = {
  online: { social: 3, play: 3, cozy: 1.5, outside: 2, focus: 1 },
  idle: { cozy: 5, outside: 1.5, social: 0.5 },
  dnd: { focus: 6, cozy: 1 },
  offline: { cozy: 4 },
};

/** How long to stay at a spot, in seconds, by status. */
export function stayFor(status: Status, random: () => number): number {
  switch (status) {
    case "idle":
      return 45 + random() * 60;
    case "dnd":
      return 50 + random() * 70;
    case "offline":
      return 120;
    default:
      return 12 + random() * 22;
  }
}

/**
 * Picks a free spot, weighted by how well its tags suit the status. Returns
 * null now and then (about one time in four for online people) to mean
 * "just wander somewhere".
 */
export function chooseSpot(
  spots: readonly Spot[],
  status: Status,
  isFree: (s: Spot) => boolean,
  random: () => number,
  avoid?: string,
): Spot | null {
  if (status === "online" && random() < 0.25) return null;
  const prefs = PREFERENCES[status];
  let total = 0;
  const weights: number[] = [];
  for (const s of spots) {
    let w = 0;
    if (isFree(s) && s.id !== avoid) for (const t of s.tags) w = Math.max(w, prefs[t] ?? 0);
    weights.push(w);
    total += w;
  }
  if (total <= 0) return null;
  let pick = random() * total;
  for (let i = 0; i < spots.length; i++) {
    pick -= weights[i];
    if (pick <= 0 && weights[i] > 0) return spots[i];
  }
  return null;
}

/** A straight-line walk along a path, with speed and turning eased. */
export interface Walk {
  path: Point[];
  index: number;
}

/** Advances a walker along a path; returns the new position and whether it arrived. */
export function stepAlong(pos: Point, walk: Walk, distance: number): { pos: Point; arrived: boolean } {
  let p = { ...pos };
  let left = distance;
  while (left > 0 && walk.index < walk.path.length) {
    const target = walk.path[walk.index];
    const d = Math.hypot(target.x - p.x, target.z - p.z);
    if (d <= left) {
      p = { ...target };
      left -= d;
      walk.index++;
    } else {
      p = { x: p.x + ((target.x - p.x) / d) * left, z: p.z + ((target.z - p.z) / d) * left };
      left = 0;
    }
  }
  return { pos: p, arrived: walk.index >= walk.path.length };
}

/** Shortest signed angle from a to b, radians. */
export function angleTo(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function headingOf(dx: number, dz: number): number {
  return Math.atan2(dx, dz);
}

export type { NavGrid };
