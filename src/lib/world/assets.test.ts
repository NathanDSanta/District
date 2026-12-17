/**
 * Every model the house places must exist, and every asset folder must be
 * credited. Run in CI so a missing file or credit never reaches a release.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DECEMBER, PLACEMENTS } from "./furnish";
import { MODELS } from "../characters/catalog";

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const ASSETS = join(ROOT, "public/assets");

describe("assets", () => {
  it("every placed model exists", () => {
    const missing = [...PLACEMENTS, ...DECEMBER].map((p) => p.model).filter((m) => !existsSync(join(ASSETS, m)));
    expect(missing).toEqual([]);
  });

  it("every character model exists", () => {
    for (const m of MODELS) expect(existsSync(join(ASSETS, "characters", m.file)), m.file).toBe(true);
    expect(existsSync(join(ASSETS, "anims/ual.glb"))).toBe(true);
  });

  it("every asset folder is credited", () => {
    const credits = readFileSync(join(ROOT, "CREDITS.md"), "utf8");
    for (const dir of readdirSync(ASSETS)) expect(credits, `public/assets/${dir}`).toContain(`public/assets/${dir}`);
  });
});
