import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS, loadPrefs, savePrefs } from "./prefs";

describe("prefs", () => {
  it("round-trips through storage", () => {
    const data: Record<string, string> = {};
    const storage = { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
    savePrefs({ ...DEFAULT_PREFS, quality: "low", time: "night", showBots: true }, storage);
    expect(loadPrefs(storage)).toEqual({ ...DEFAULT_PREFS, quality: "low", time: "night", showBots: true });
  });

  it("falls back to defaults for bad values", () => {
    const storage = { getItem: () => JSON.stringify({ quality: "ultra", time: 5, cutaway: "yes", chatLog: false }) };
    expect(loadPrefs(storage)).toEqual({ ...DEFAULT_PREFS, chatLog: false });
    expect(loadPrefs({ getItem: () => "{oops" })).toEqual(DEFAULT_PREFS);
    expect(loadPrefs(null)).toEqual(DEFAULT_PREFS);
  });
});
