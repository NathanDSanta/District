import { describe, expect, it } from "vitest";
import { nightness, paletteAt } from "./sky";

describe("time of day", () => {
  it("is dark at night and bright at noon", () => {
    expect(nightness(12)).toBe(0);
    expect(nightness(23)).toBe(1);
    expect(nightness(2)).toBe(1);
    expect(nightness(-1)).toBe(1);
    expect(nightness(19)).toBeGreaterThan(0);
    expect(nightness(19)).toBeLessThan(1);
  });

  it("changes smoothly through the day", () => {
    for (let h = 0; h < 24; h += 0.25) {
      const a = paletteAt(h);
      const b = paletteAt(h + 0.25);
      expect(Math.abs(a.sunIntensity - b.sunIntensity)).toBeLessThan(0.5);
    }
  });
});
