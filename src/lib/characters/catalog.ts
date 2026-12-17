/**
 * The characters people can be given, and how each person's look is picked.
 */

export interface Model {
  id: string;
  file: string;
  /** Shown in the looks list. */
  label: string;
}

export const MODELS: readonly Model[] = [
  { id: "bibi", file: "bibi.vrm", label: "Bibi" },
  { id: "vita", file: "vita.vrm", label: "Vita" },
  { id: "victoria", file: "victoria.vrm", label: "Victoria" },
  { id: "shibu", file: "shibu.vrm", label: "Shibu" },
  { id: "shibu-dark", file: "shibu-dark.vrm", label: "Shibu (dark)" },
  { id: "shino", file: "shino.vrm", label: "Shino" },
  { id: "fumiriya", file: "fumiriya.vrm", label: "Fumiriya" },
  { id: "hana", file: "hana.vrm", label: "Hana" },
  { id: "haru", file: "haru.vrm", label: "Haru" },
  { id: "base-female", file: "base-female.vrm", label: "Mio" },
  { id: "base-male", file: "base-male.vrm", label: "Ren" },
];

/** Outfit colourways: hue turn in degrees and saturation, for clothes. 0 is the original. */
export const OUTFITS = [
  { hue: 0, sat: 1 },
  { hue: 150, sat: 1 },
  { hue: -100, sat: 1 },
  { hue: 60, sat: 0.9 },
  { hue: 200, sat: 1.1 },
  { hue: 0, sat: 0.25 },
] as const;

/** Hair colourways, same format. */
export const HAIRS = [
  { hue: 0, sat: 1 },
  { hue: 40, sat: 1 },
  { hue: -40, sat: 1 },
  { hue: 180, sat: 0.8 },
  { hue: 100, sat: 0.7 },
  { hue: 0, sat: 0.15 },
] as const;

export interface Look {
  model: string;
  outfit: number;
  hair: number;
}

export function sameLook(a: Look, b: Look): boolean {
  return a.model === b.model && a.outfit === b.outfit && a.hair === b.hair;
}

/** A small, seedable random generator (mulberry32), so tests are repeatable. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable 32-bit hash of a string (FNV-1a). */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Picks a random look for someone new. Models nobody has yet come first, so a
 * small server gets as many different characters as possible; after that the
 * least used model is reused with a colourway nobody has.
 */
export function pickLook(taken: readonly Look[], random: () => number): Look {
  const uses = new Map(MODELS.map((m) => [m.id, 0]));
  for (const t of taken) if (uses.has(t.model)) uses.set(t.model, uses.get(t.model)! + 1);
  const fewest = Math.min(...uses.values());
  const candidates = MODELS.filter((m) => uses.get(m.id) === fewest);
  const model = candidates[Math.floor(random() * candidates.length)].id;

  if (fewest === 0) return { model, outfit: 0, hair: 0 };
  const free: Look[] = [];
  for (let outfit = 0; outfit < OUTFITS.length; outfit++) {
    for (let hair = 0; hair < HAIRS.length; hair++) {
      const look = { model, outfit, hair };
      if (!taken.some((t) => sameLook(t, look))) free.push(look);
    }
  }
  if (free.length === 0) {
    return {
      model,
      outfit: Math.floor(random() * OUTFITS.length),
      hair: Math.floor(random() * HAIRS.length),
    };
  }
  return free[Math.floor(random() * free.length)];
}

export function isValidLook(look: unknown): look is Look {
  const l = look as Look;
  return (
    !!l &&
    typeof l.model === "string" &&
    MODELS.some((m) => m.id === l.model) &&
    Number.isInteger(l.outfit) &&
    l.outfit >= 0 &&
    l.outfit < OUTFITS.length &&
    Number.isInteger(l.hair) &&
    l.hair >= 0 &&
    l.hair < HAIRS.length
  );
}
