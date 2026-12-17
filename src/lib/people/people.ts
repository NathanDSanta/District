/**
 * Keeps the residents of the house in step with the Discord members:
 * someone comes online, a character walks in; a message arrives, a speech
 * bubble pops up over their head.
 */
import { Vector3, type Scene } from "three";
import { CSS2DObject } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { Character } from "../characters/character";
import { MODELS } from "../characters/catalog";
import type { CharacterLoader } from "../characters/loader";
import type { MotionLibrary } from "../characters/motion";
import type { ChatMessage, Member, Status } from "../discord/types";
import { SpotBook } from "../nav/brain";
import type { World as House } from "../world/world";
import { lookFor, reroll, type LookStore } from "./looks";
import { Resident, type World } from "./resident";
import { bubbleLife, cleanForBubble } from "./bubble";

export interface PeopleOptions {
  showOffline: boolean;
  showBots: boolean;
  /** Most characters at once, to keep the frame rate up. */
  limit: number;
}

interface Entry {
  member: Member;
  resident: Resident | null;
  loading: boolean;
  tag: CSS2DObject | null;
  bubbleTimer: number;
  bubble: HTMLElement | null;
  name: HTMLElement | null;
}

export class People {
  private readonly entries = new Map<string, Entry>();
  private readonly book = new SpotBook();
  private readonly world: World;
  private queue: Promise<void> = Promise.resolve();
  private firstBatch = true;
  options: PeopleOptions = { showOffline: false, showBots: false, limit: 40 };
  /** Called when someone's speech bubble shows (for the chat log). */
  onSay: ((member: Member, text: string) => void) | null = null;

  constructor(
    private readonly scene: Scene,
    house: House,
    private readonly loader: CharacterLoader,
    private readonly motion: MotionLibrary,
    private readonly looks: LookStore,
    camera: () => Vector3,
    private readonly random: () => number = Math.random,
  ) {
    this.world = {
      nav: house.nav,
      spots: house.spots,
      book: this.book,
      random,
      others: () => this.residents(),
      camera,
    };
  }

  *residents(): Iterable<Resident> {
    for (const e of this.entries.values()) if (e.resident) yield e.resident;
  }

  members(): Member[] {
    return [...this.entries.values()].map((e) => e.member);
  }

  positionOf(id: string): Vector3 | null {
    const r = this.entries.get(id)?.resident;
    return r ? r.position.clone().setY(1.1) : null;
  }

  private wanted(m: Member): boolean {
    if (m.bot && !this.options.showBots) return false;
    if (m.status === "offline" && !this.options.showOffline) return false;
    return true;
  }

  /** Replaces everyone with this list (first connection or reconnect). */
  setAll(members: Member[]): void {
    const ids = new Set(members.map((m) => m.id));
    for (const id of [...this.entries.keys()]) if (!ids.has(id)) this.remove(id, false);
    for (const m of members) this.upsert(m);
    this.firstBatch = false;
  }

  upsert(member: Member): void {
    let e = this.entries.get(member.id);
    if (!e) {
      e = { member, resident: null, loading: false, tag: null, bubbleTimer: 0, bubble: null, name: null };
      this.entries.set(member.id, e);
    }
    e.member = member;
    if (e.name) this.renderName(e);
    e.resident?.setStatus(member.status);
    this.sync(e);
  }

  setStatus(id: string, status: Status): void {
    const e = this.entries.get(id);
    if (!e) return;
    this.upsert({ ...e.member, status });
  }

  remove(id: string, walkOut = true): void {
    const e = this.entries.get(id);
    if (!e) return;
    this.entries.delete(id);
    if (e.resident && walkOut) {
      e.resident.leave();
      // Keep updating until they're out of the door.
      this.leavers.push(e);
    } else this.dispose(e);
  }

  private readonly leavers: Entry[] = [];

  /** Re-applies the show-offline / show-bots options. */
  refresh(): void {
    for (const e of this.entries.values()) this.sync(e);
  }

  /** Gives someone a new random look and swaps their character. */
  rerollLook(id: string): void {
    reroll(this.looks, id, this.random);
    const e = this.entries.get(id);
    if (!e?.resident) return;
    this.despawn(e);
    this.sync(e);
  }

  message(msg: ChatMessage): void {
    const e = this.entries.get(msg.authorId);
    const text = cleanForBubble(msg.text);
    if (!e || !text) return;
    this.onSay?.(e.member, text);
    if (!e.resident || !e.bubble || !e.tag) return;
    e.bubble.textContent = text;
    e.bubble.classList.add("show");
    e.bubbleTimer = bubbleLife(text);
    e.resident.say(text);
  }

  private sync(e: Entry): void {
    const want = this.wanted(e.member);
    if (want && !e.resident && !e.loading) {
      if (this.count() >= this.options.limit) return;
      e.loading = true;
      const arrive = !this.firstBatch;
      this.queue = this.queue.then(() => this.spawn(e, arrive)).catch((err) => console.error("could not add", e.member.name, err));
    } else if (!want && e.resident) {
      this.despawn(e);
    }
  }

  private count(): number {
    let n = 0;
    for (const e of this.entries.values()) if (e.resident || e.loading) n++;
    return n;
  }

  private async spawn(e: Entry, arrive: boolean): Promise<void> {
    try {
      if (this.entries.get(e.member.id) !== e || !this.wanted(e.member)) return;
      const look = lookFor(this.looks, e.member.id, this.random);
      const model = MODELS.find((m) => m.id === look.model) ?? MODELS[0];
      const vrm = await this.loader.load(model.file);
      // They may have left while the model was loading.
      if (this.entries.get(e.member.id) !== e || !this.wanted(e.member)) {
        vrm.scene.traverse((o) => (o as { geometry?: { dispose(): void } }).geometry?.dispose());
        return;
      }
      const character = new Character(vrm, this.motion, look);
      character.setStatus(e.member.status);
      const resident = new Resident(e.member.id, character, this.world);
      resident.status = e.member.status;
      if (arrive) {
        // New arrivals come in through the front door.
        resident.placeAt(null, { x: 5, z: 12.5 });
      } else {
        const spots = this.world.spots.filter((s) => this.book.isFree(s, e.member.id));
        const spot = spots.length && this.random() < 0.7 ? spots[Math.floor(this.random() * spots.length)] : null;
        resident.placeAt(spot, this.world.nav.randomFree(this.random, { x0: -15, z0: -9.5, x1: 15, z1: 9.5 }) ?? { x: 5, z: 7 });
      }
      this.scene.add(character.root);
      this.attachTag(e, character);
      e.resident = resident;
    } finally {
      e.loading = false;
    }
  }

  private attachTag(e: Entry, character: Character): void {
    const root = document.createElement("div");
    root.className = "person-tag";
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    const name = document.createElement("div");
    name.className = "name";
    root.append(bubble, name);
    const tag = new CSS2DObject(root);
    tag.center.set(0.5, 1);
    character.anchor.add(tag);
    e.tag = tag;
    e.bubble = bubble;
    e.name = name;
    this.renderName(e);
  }

  private renderName(e: Entry): void {
    if (!e.name) return;
    e.name.textContent = e.member.name;
    e.name.dataset.status = e.member.status;
  }

  private despawn(e: Entry): void {
    if (!e.resident) return;
    this.book.release(e.member.id);
    e.tag?.removeFromParent();
    e.tag?.element.remove();
    e.resident.character.dispose();
    e.resident = null;
    e.tag = null;
    e.bubble = null;
    e.name = null;
  }

  private dispose(e: Entry): void {
    this.despawn(e);
  }

  update(dt: number): void {
    for (const e of this.entries.values()) {
      if (!e.resident) continue;
      e.resident.update(dt);
      if (e.bubbleTimer > 0) {
        e.bubbleTimer -= dt;
        if (e.bubbleTimer <= 0) e.bubble?.classList.remove("show");
      }
    }
    for (let i = this.leavers.length - 1; i >= 0; i--) {
      const e = this.leavers[i];
      e.resident?.update(dt);
      if (!e.resident || e.resident.gone) {
        this.dispose(e);
        this.leavers.splice(i, 1);
      }
    }
  }
}
