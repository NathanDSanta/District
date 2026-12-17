import { describe, expect, it } from "vitest";
import { HAIRS, MODELS, OUTFITS, hash, isValidLook, pickLook, rng, sameLook, type Look } from "./catalog";

describe("rng", () => {
  it("repeats for the same seed and stays in [0, 1)", () => {
    const a = rng(42);
    const b = rng(42);
    for (let i = 0; i < 1000; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe("hash", () => {
  it("is stable and spreads ids", () => {
    expect(hash("123456789012345678")).toBe(hash("123456789012345678"));
    const seen = new Set(Array.from({ length: 500 }, (_, i) => hash(`member-${i}`)));
    expect(seen.size).toBe(500);
  });
});

describe("pickLook", () => {
  it("gives every model out once before reusing any", () => {
    const random = rng(1);
    const taken: Look[] = [];
    for (let i = 0; i < MODELS.length; i++) taken.push(pickLook(taken, random));
    expect(new Set(taken.map((l) => l.model)).size).toBe(MODELS.length);
  });

  it("never repeats a look while free ones remain", () => {
    const random = rng(7);
    const taken: Look[] = [];
    const total = MODELS.length * OUTFITS.length * HAIRS.length;
    for (let i = 0; i < total; i++) {
      const look = pickLook(taken, random);
      expect(isValidLook(look)).toBe(true);
      expect(taken.some((t) => sameLook(t, look))).toBe(false);
      taken.push(look);
    }
    // Past every combination it still returns a valid look.
    expect(isValidLook(pickLook(taken, random))).toBe(true);
  });
});

describe("isValidLook", () => {
  it("rejects damaged saved data", () => {
    expect(isValidLook(null)).toBe(false);
    expect(isValidLook({ model: "nobody", outfit: 0, hair: 0 })).toBe(false);
    expect(isValidLook({ model: MODELS[0].id, outfit: OUTFITS.length, hair: 0 })).toBe(false);
    expect(isValidLook({ model: MODELS[0].id, outfit: 0.5, hair: 0 })).toBe(false);
    expect(isValidLook({ model: MODELS[0].id, outfit: 0, hair: 0 })).toBe(true);
  });
});
