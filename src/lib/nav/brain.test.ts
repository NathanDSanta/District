import { describe, expect, it } from "vitest";
import { rng } from "../characters/catalog";
import type { Spot } from "../world/furnish";
import { SpotBook, angleTo, approachPoint, chooseSpot, pickApproach, stepAlong } from "./brain";

const spot = (id: string, tags: Spot["tags"], kind: Spot["kind"] = "stand"): Spot => ({ id, x: 0, z: 0, face: 0, kind, tags });

describe("SpotBook", () => {
  it("lets only one person hold a spot", () => {
    const book = new SpotBook();
    const s = spot("sofa", ["cozy"]);
    expect(book.take(s, "a")).toBe(true);
    expect(book.take(s, "b")).toBe(false);
    expect(book.isFree(s, "a")).toBe(true);
    book.release("a");
    expect(book.take(s, "b")).toBe(true);
  });
});

describe("chooseSpot", () => {
  it("sends focused people to focus spots", () => {
    const spots = [spot("desk", ["focus"]), spot("dance", ["play"])];
    const random = rng(5);
    for (let i = 0; i < 200; i++) expect(chooseSpot(spots, "dnd", () => true, random)?.id).toBe("desk");
  });

  it("skips taken spots and the one just left", () => {
    const spots = [spot("a", ["cozy"]), spot("b", ["cozy"]), spot("c", ["cozy"])];
    const random = rng(9);
    for (let i = 0; i < 200; i++) {
      const s = chooseSpot(spots, "idle", (x) => x.id !== "b", random, "a");
      expect(s?.id).toBe("c");
    }
  });

  it("returns null when nothing fits", () => {
    expect(chooseSpot([spot("desk", ["focus"])], "offline", () => true, rng(1))).toBeNull();
  });
});

describe("approachPoint", () => {
  it("stands in front of a seat, facing it", () => {
    const p = approachPoint({ ...spot("s", ["cozy"], "sit"), x: 1, z: 1, face: 90 });
    expect(p.x).toBeCloseTo(1.6);
    expect(p.z).toBeCloseTo(1);
  });
});

describe("stepAlong", () => {
  it("walks across corners without losing distance", () => {
    const walk = { path: [{ x: 1, z: 0 }, { x: 1, z: 1 }], index: 0 };
    const a = stepAlong({ x: 0, z: 0 }, walk, 1.5);
    expect(a.pos.x).toBeCloseTo(1);
    expect(a.pos.z).toBeCloseTo(0.5);
    expect(a.arrived).toBe(false);
    const b = stepAlong(a.pos, walk, 10);
    expect(b.pos).toEqual({ x: 1, z: 1 });
    expect(b.arrived).toBe(true);
  });
});

describe("angleTo", () => {
  it("takes the short way round", () => {
    expect(angleTo(0.1, -0.1)).toBeCloseTo(-0.2);
    expect(angleTo(3, -3)).toBeCloseTo(2 * Math.PI - 6);
    expect(Math.abs(angleTo(0, 7 * Math.PI))).toBeCloseTo(Math.PI);
  });
});

describe("pickApproach", () => {
  const chair: Spot = { id: "chair", x: 0, z: 0, face: 0, kind: "sit", tags: ["social"] };
  it("uses the front when it is free", () => {
    const p = pickApproach(chair, () => 0)!;
    expect(p.x).toBeCloseTo(0);
    expect(p.z).toBeCloseTo(0.6);
  });
  it("steps in from the side when a table is in front", () => {
    const table = (p: { x: number; z: number }) => (p.z > 0.3 && Math.abs(p.x) < 1 ? 1 : 0);
    const p = pickApproach(chair, table)!;
    expect(Math.abs(p.x)).toBeCloseTo(0.65);
    expect(p.z).toBeCloseTo(0);
  });
  it("gives up when boxed in", () => {
    expect(pickApproach(chair, () => Infinity)).toBeNull();
  });
});
