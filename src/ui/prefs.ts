/** Display preferences, saved in the app's local storage. The bot token is never stored here. */

export interface Prefs {
  quality: "high" | "balanced" | "low";
  showOffline: boolean;
  showBots: boolean;
  cutaway: boolean;
  chatLog: boolean;
  /** "auto" follows the clock; otherwise a fixed hour. */
  time: "auto" | "day" | "sunset" | "night";
}

const KEY = "district.prefs.v1";

export const DEFAULT_PREFS: Prefs = {
  quality: "high",
  showOffline: false,
  showBots: false,
  cutaway: true,
  chatLog: true,
  time: "auto",
};

export function loadPrefs(storage: Pick<Storage, "getItem"> | null = globalThis.localStorage ?? null): Prefs {
  try {
    const raw = storage?.getItem(KEY);
    const data = raw ? (JSON.parse(raw) as Partial<Prefs>) : {};
    const out = { ...DEFAULT_PREFS };
    for (const k of Object.keys(DEFAULT_PREFS) as (keyof Prefs)[]) {
      if (typeof data[k] === typeof DEFAULT_PREFS[k]) (out as Record<string, unknown>)[k] = data[k];
    }
    if (!["high", "balanced", "low"].includes(out.quality)) out.quality = "high";
    if (!["auto", "day", "sunset", "night"].includes(out.time)) out.time = "auto";
    return out;
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(p: Prefs, storage: Pick<Storage, "setItem"> | null = globalThis.localStorage ?? null): void {
  try {
    storage?.setItem(KEY, JSON.stringify(p));
  } catch {
    // Nothing to do: prefs then last for this session only.
  }
}

export const HOURS: Record<Exclude<Prefs["time"], "auto">, number> = { day: 11, sunset: 18.6, night: 22 };
