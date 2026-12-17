/**
 * The bridge to the Rust side, where the Discord bot connection lives. In a
 * plain browser (the website demo, screenshots) there is no Rust side, and
 * every call says so instead of failing.
 */
import type { DiscordEvent } from "./types";

export interface LinkConfig {
  hasToken: boolean;
  guildId: string | null;
  autoConnect: boolean;
}

export function inTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export async function listenDiscord(handler: (e: DiscordEvent) => void): Promise<() => void> {
  if (!inTauri()) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen<DiscordEvent>("discord", (ev) => handler(ev.payload));
}

export const link = {
  config: () => (inTauri() ? invoke<LinkConfig>("discord_config") : Promise.resolve<LinkConfig>({ hasToken: false, guildId: null, autoConnect: false })),
  /** Saves the token (if given) and connects. Errors come back as text. */
  connect: (token: string | null, guildId: string | null) => invoke<void>("discord_connect", { token, guildId }),
  disconnect: () => invoke<void>("discord_disconnect"),
  selectGuild: (guildId: string) => invoke<void>("discord_select_guild", { guildId }),
  forget: () => invoke<void>("discord_forget"),
  openUrl: (url: string) => (inTauri() ? invoke<void>("open_url", { url }) : Promise.resolve(void window.open(url, "_blank"))),
};
