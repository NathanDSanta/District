/**
 * A pretend Discord server, used before you connect a real one and on the
 * website demo. It behaves like the real link: people chat, change status,
 * and now and then someone comes or goes.
 */
import type { DiscordEvent, Member, Status } from "./types";

const NAMES = [
  "Mika", "Juniper", "Toast", "Kaito", "Noor", "Pixel", "Ash", "Rin",
  "Biscuit", "Sora", "Lumen", "Okra", "Nyx", "Tavi",
];

const LINES = [
  "anyone up for a match later?",
  "just made pancakes, come get some",
  "the new patch notes are wild",
  "brb, cat is on my keyboard",
  "good morning everyone ☀",
  "who left the lights on in the studio",
  "I finally beat that boss!!",
  "lol",
  "can someone send me the playlist from yesterday?",
  "movie night on friday?",
  "this house is so cosy",
  "ok who ate my leftovers",
  "gg",
  "studying for exams, wish me luck",
  "the garden looks lovely today",
  "omw",
  "that's hilarious 😂",
  "drawing something new, will share soon",
];

export class DemoServer {
  private timers: number[] = [];
  private members: Member[] = [];
  private random: () => number;

  constructor(
    private readonly emit: (e: DiscordEvent) => void,
    random: () => number = Math.random,
    private readonly size = 10,
  ) {
    this.random = random;
  }

  start(): void {
    const statuses: Status[] = ["online", "online", "online", "online", "idle", "dnd", "online", "idle", "online", "online"];
    this.members = NAMES.slice(0, this.size).map((name, i) => ({
      id: `demo-${i}`,
      name,
      avatarUrl: null,
      status: statuses[i % statuses.length],
      bot: false,
    }));
    // Two extra people stay offline until they "come online" later.
    this.members.push(
      { id: "demo-late-1", name: NAMES[this.size] ?? "Wren", avatarUrl: null, status: "offline", bot: false },
      { id: "demo-late-2", name: NAMES[this.size + 1] ?? "Pip", avatarUrl: null, status: "offline", bot: false },
    );
    this.emit({ type: "state", state: { kind: "demo" } });
    this.emit({ type: "snapshot", members: this.members.map((m) => ({ ...m })) });
    this.every(7000, 13000, () => this.chat());
    this.every(25000, 45000, () => this.changeStatus());
    this.every(40000, 70000, () => this.comeAndGo());
  }

  stop(): void {
    for (const t of this.timers) window.clearTimeout(t);
    this.timers = [];
  }

  private every(min: number, max: number, fn: () => void): void {
    const loop = () => {
      fn();
      this.timers.push(window.setTimeout(loop, min + this.random() * (max - min)));
    };
    this.timers.push(window.setTimeout(loop, min * (0.2 + this.random() * 0.6)));
  }

  private pick(filter: (m: Member) => boolean): Member | undefined {
    const list = this.members.filter(filter);
    return list[Math.floor(this.random() * list.length)];
  }

  chat(): void {
    const m = this.pick((x) => x.status !== "offline");
    if (!m) return;
    const text = LINES[Math.floor(this.random() * LINES.length)];
    this.emit({
      type: "message",
      message: { id: `${Date.now()}`, authorId: m.id, channelName: "general", text, at: Date.now() },
    });
  }

  private changeStatus(): void {
    const m = this.pick((x) => x.status !== "offline");
    if (!m) return;
    const options: Status[] = ["online", "idle", "dnd"].filter((s) => s !== m.status) as Status[];
    m.status = options[Math.floor(this.random() * options.length)];
    this.emit({ type: "presence", id: m.id, status: m.status });
  }

  private comeAndGo(): void {
    const late = this.pick((x) => x.id.startsWith("demo-late"));
    if (!late) return;
    late.status = late.status === "offline" ? "online" : "offline";
    this.emit({ type: "presence", id: late.id, status: late.status });
  }
}
