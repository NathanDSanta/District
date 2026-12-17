import { describe, expect, it } from "vitest";
import { rng, sameLook } from "../characters/catalog";
import { LocalLooks, lookFor, reroll } from "./looks";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
  };
}

describe("LocalLooks", () => {
  it("keeps a member's look across restarts", () => {
    const storage = memoryStorage();
    const first = lookFor(new LocalLooks(storage), "alice", rng(1));
    const again = lookFor(new LocalLooks(storage), "alice", rng(999));
    expect(sameLook(first, again)).toBe(true);
  });

  it("ignores damaged storage instead of failing", () => {
    const broken = new LocalLooks(memoryStorage({ "district.looks.v1": "{not json" }));
    expect(broken.all()).toEqual([]);
    const partly = new LocalLooks(memoryStorage({ "district.looks.v1": JSON.stringify({ a: { model: "x" }, b: 3 }) }));
    expect(partly.all()).toEqual([]);
  });

  it("reroll always changes the look", () => {
    const store = new LocalLooks(memoryStorage());
    const random = rng(3);
    for (let i = 0; i < 30; i++) {
      const before = lookFor(store, "bob", random);
      const after = reroll(store, "bob", random);
      expect(sameLook(before, after)).toBe(false);
      expect(sameLook(store.get("bob")!, after)).toBe(true);
    }
  });
});
