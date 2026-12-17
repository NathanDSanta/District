import { describe, expect, it } from "vitest";
import { rng } from "../characters/catalog";
import { NavGrid } from "./grid";

describe("NavGrid", () => {
  it("finds a way around a wall with one gap", () => {
    const nav = new NavGrid({ x0: 0, z0: 0, x1: 10, z1: 10 }, 0.2);
    nav.blockRect({ x0: 4.9, z0: 0, x1: 5.1, z1: 8 });
    const path = nav.findPath({ x: 2, z: 2 }, { x: 8, z: 2 });
    expect(path).not.toBeNull();
    for (const p of path!) expect(nav.isFree(p)).toBe(true);
    // Every straight piece of the smoothed path is walkable.
    let prev = { x: 2, z: 2 };
    for (const p of path!) {
      expect(nav.clearLine(prev, p)).toBe(true);
      prev = p;
    }
    expect(path!.some((p) => p.z > 8)).toBe(true);
  });

  it("reports no path into a closed box", () => {
    const nav = new NavGrid({ x0: 0, z0: 0, x1: 10, z1: 10 }, 0.2);
    for (const r of [{ x0: 6, z0: 6, x1: 9, z1: 6.2 }, { x0: 6, z0: 8.8, x1: 9, z1: 9 }, { x0: 6, z0: 6, x1: 6.2, z1: 9 }, { x0: 8.8, z0: 6, x1: 9, z1: 9 }]) nav.blockRect(r);
    expect(nav.findPath({ x: 1, z: 1 }, { x: 7.5, z: 7.5 })).toBeNull();
  });

  it("does not cut corners diagonally", () => {
    const nav = new NavGrid({ x0: 0, z0: 0, x1: 2, z1: 2 }, 1);
    nav.blockRect({ x0: 1.1, z0: 0.1, x1: 1.9, z1: 0.9 });
    nav.blockRect({ x0: 0.1, z0: 1.1, x1: 0.9, z1: 1.9 });
    expect(nav.findPath({ x: 0.5, z: 0.5 }, { x: 1.5, z: 1.5 })).toBeNull();
  });

  it("randomFree only returns free points", () => {
    const nav = new NavGrid({ x0: 0, z0: 0, x1: 4, z1: 4 }, 0.2);
    nav.blockRect({ x0: 0, z0: 0, x1: 4, z1: 3 });
    const random = rng(2);
    for (let i = 0; i < 50; i++) {
      const p = nav.randomFree(random);
      expect(p && nav.isFree(p)).toBe(true);
    }
  });
});
