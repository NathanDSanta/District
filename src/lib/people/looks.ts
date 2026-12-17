/**
 * Which character each Discord member has. Picked at random the first time
 * someone shows up, then saved on this computer so it never changes by
 * itself (it can be re-rolled from Settings).
 */
import { isValidLook, pickLook, type Look } from "../characters/catalog";

const KEY = "district.looks.v1";

export interface LookStore {
  get(id: string): Look | undefined;
  set(id: string, look: Look): void;
  all(): Look[];
}

export class LocalLooks implements LookStore {
  private readonly looks = new Map<string, Look>();

  constructor(private readonly storage: Pick<Storage, "getItem" | "setItem"> | null = globalThis.localStorage ?? null) {
    try {
      const raw = storage?.getItem(KEY);
      const data = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      for (const [id, look] of Object.entries(data)) if (isValidLook(look)) this.looks.set(id, look);
    } catch {
      // A damaged file just means everyone gets a fresh look.
    }
  }

  get(id: string): Look | undefined {
    return this.looks.get(id);
  }

  set(id: string, look: Look): void {
    this.looks.set(id, look);
    try {
      this.storage?.setItem(KEY, JSON.stringify(Object.fromEntries(this.looks)));
    } catch {
      // Storage full or unavailable: keep the look for this session only.
    }
  }

  all(): Look[] {
    return [...this.looks.values()];
  }
}

/** The look for someone, picking and saving a new one if they have none. */
export function lookFor(store: LookStore, id: string, random: () => number): Look {
  const known = store.get(id);
  if (known) return known;
  const look = pickLook(store.all(), random);
  store.set(id, look);
  return look;
}

/** Gives someone a different random look than the one they have. */
export function reroll(store: LookStore, id: string, random: () => number): Look {
  const current = store.get(id);
  const others = store.all().filter((l) => l !== current);
  let look = pickLook(others, random);
  for (let i = 0; i < 5 && current && look.model === current.model && look.outfit === current.outfit && look.hair === current.hair; i++) {
    look = pickLook([...others, current], random);
  }
  store.set(id, look);
  return look;
}
