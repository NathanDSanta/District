import { describe, expect, it } from "vitest";
import { HOUSE, ROOMS, WALLS, WALL_HEIGHT, passages, roomAt, wallLength, wallPieces } from "./layout";
import { houseNav } from "../nav/house-nav";

describe("house plan", () => {
  it("rooms tile the house with no gaps or overlaps", () => {
    let area = 0;
    for (const r of ROOMS) area += (r.x1 - r.x0) * (r.z1 - r.z0);
    expect(area).toBe((HOUSE.x1 - HOUSE.x0) * (HOUSE.z1 - HOUSE.z0));
    for (let x = HOUSE.x0 + 0.25; x < HOUSE.x1; x += 0.5)
      for (let z = HOUSE.z0 + 0.25; z < HOUSE.z1; z += 0.5) expect(roomAt(x, z), `${x},${z}`).toBeDefined();
  });

  it("openings fit inside their walls and never overlap", () => {
    for (const w of WALLS) {
      const len = wallLength(w);
      const ops = [...w.openings].sort((a, b) => a.at - b.at);
      let end = 0;
      for (const o of ops) {
        expect(o.at - o.width / 2).toBeGreaterThanOrEqual(end);
        end = o.at + o.width / 2;
        expect(end).toBeLessThanOrEqual(len);
      }
    }
  });

  it("wall pieces are solid boxes within the wall", () => {
    for (const w of WALLS) {
      for (const p of wallPieces(w)) {
        expect(p.to).toBeGreaterThan(p.from);
        expect(p.y1).toBeGreaterThan(p.y0);
        expect(p.y1).toBeLessThanOrEqual(WALL_HEIGHT);
      }
    }
  });

  it("every room can be reached from the front garden", () => {
    const nav = houseNav();
    const garden = { x: 5, z: 13 };
    for (const r of ROOMS) {
      const centre = nav.nearestFree({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 })!;
      expect(roomAt(centre.x, centre.z)?.id).toBe(r.id);
      expect(nav.findPath(garden, centre), r.id).not.toBeNull();
    }
  });

  it("every doorway is wide enough to walk through", () => {
    for (const p of passages()) expect(p.width).toBeGreaterThanOrEqual(1);
  });
});
