/** What the app knows about the Discord server. Shared by the real link and the demo. */

export type Status = "online" | "idle" | "dnd" | "offline";

export interface Member {
  id: string;
  /** Server nickname, else global display name, else username. */
  name: string;
  avatarUrl: string | null;
  status: Status;
  bot: boolean;
}

export interface ChatMessage {
  id: string;
  authorId: string;
  channelName: string;
  /** Plain text, already cleaned up (mentions resolved, markdown removed). */
  text: string;
  /** Unix milliseconds. */
  at: number;
}

export type LinkState =
  | { kind: "demo" }
  | { kind: "disconnected"; reason?: string }
  | { kind: "connecting" }
  | { kind: "connected"; guildName: string; guildId: string };

/** Events from a Discord source, in the order they happen. */
export type DiscordEvent =
  | { type: "state"; state: LinkState }
  | { type: "snapshot"; members: Member[] }
  | { type: "member"; member: Member }
  | { type: "memberRemoved"; id: string }
  | { type: "presence"; id: string; status: Status }
  | { type: "message"; message: ChatMessage }
  | { type: "guilds"; guilds: { id: string; name: string }[] };

export const STATUS_LABEL: Record<Status, string> = {
  online: "Online",
  idle: "Idle",
  dnd: "Do not disturb",
  offline: "Offline",
};
