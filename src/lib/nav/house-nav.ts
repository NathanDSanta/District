/**
 * Turns the house plan into a walkable grid. Kept apart from the 3D world so
 * tests can check that every room connects without loading any models.
 */
import { NavGrid, type Rect } from "./grid";
import { WALLS, WALL_THICK, wallDir, wallPieces } from "../world/layout";

/** How far people keep from walls and furniture, in metres (about a shoulder). */
export const CLEARANCE = 0.26;

/** The area people can walk in: the house plus the garden around it. */
export const NAV_BOUNDS: Rect = { x0: -21, z0: -15, x1: 21, z1: 19 };

export function blockWalls(nav: NavGrid, clearance = CLEARANCE): void {
  const h = WALL_THICK / 2;
  for (const wall of WALLS) {
    const [dx, dz] = wallDir(wall);
    for (const p of wallPieces(wall)) {
      if (p.y0 > 0) continue; // above a door: people walk under it
      const ax = wall.ax + dx * p.from;
      const az = wall.az + dz * p.from;
      const bx = wall.ax + dx * p.to;
      const bz = wall.az + dz * p.to;
      nav.blockRect({ x0: Math.min(ax, bx) - h, z0: Math.min(az, bz) - h, x1: Math.max(ax, bx) + h, z1: Math.max(az, bz) + h }, clearance);
    }
  }
}

/** A grid with the walls and the given furniture footprints blocked. */
export function houseNav(footprints: readonly Rect[] = []): NavGrid {
  const nav = new NavGrid(NAV_BOUNDS, 0.2);
  blockWalls(nav);
  for (const f of footprints) nav.blockRect(f, CLEARANCE * 0.8);
  return nav;
}
