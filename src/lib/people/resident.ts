/**
 * A person living in the house: their character plus what they're doing.
 */
import { Vector3 } from "three";
import type { Character } from "../characters/character";
import type { ClipName } from "../characters/motion";
import type { Spot } from "../world/furnish";
import type { Status } from "../discord/types";
import { NavGrid, type Point } from "../nav/grid";
import {
  angleTo,
  approachPoint,
  chooseSpot,
  headingOf,
  stayFor,
  stepAlong,
  type SpotBook,
  type Walk,
} from "../nav/brain";

const WALK_SPEED = 1.1;
/** Speed the walk clip looks right at; the clip is sped up or slowed to match. */
const WALK_CLIP_SPEED = 1.15;
const TURN_SPEED = 7;

type Phase =
  | { kind: "pause"; left: number }
  | { kind: "walk"; walk: Walk; goal: Spot | null; stuck: number }
  | { kind: "enter"; spot: Spot; from: Point; t: number }
  | { kind: "act"; spot: Spot | null; left: number; settle: number }
  | { kind: "leave"; spot: Spot; t: number; length: number }
  | { kind: "exit"; walk: Walk };

export interface World {
  nav: NavGrid;
  spots: readonly Spot[];
  book: SpotBook;
  random: () => number;
  /** Other people, to avoid bumping into them. */
  others: () => Iterable<Resident>;
  /** Where the camera is, so people face it when they talk. */
  camera: () => Vector3;
}

const ACT_CLIP: Record<Spot["kind"], ClipName> = {
  sit: "sit",
  stand: "idle",
  look: "idle",
  use: "interact",
  dance: "dance",
  kneel: "kneel",
  pickUp: "pickUp",
  crouch: "crouch",
};

export class Resident {
  status: Status = "online";
  /** Set when the person left the server; removed once outside. */
  leaving = false;
  gone = false;
  private phase: Phase = { kind: "pause", left: 0.5 };
  private heading = 0;
  private talkLeft = 0;
  private talkClip: ClipName | null = null;

  constructor(
    readonly id: string,
    readonly character: Character,
    private readonly world: World,
  ) {}

  get position(): Vector3 {
    return this.character.root.position;
  }

  private get pos(): Point {
    return { x: this.position.x, z: this.position.z };
  }

  /** Puts the person straight at a spot (used when the app opens). */
  placeAt(spot: Spot | null, fallback: Point): void {
    if (spot && this.world.book.take(spot, this.id)) {
      this.position.set(spot.x, spot.y ?? 0, spot.z);
      this.heading = (spot.face * Math.PI) / 180;
      this.startAct(spot, 0);
    } else {
      this.position.set(fallback.x, 0, fallback.z);
      this.heading = this.world.random() * Math.PI * 2;
      this.phase = { kind: "pause", left: 1 + this.world.random() * 3 };
      this.character.play("idle", 0);
    }
    this.character.root.rotation.y = this.heading;
    this.character.vrm.springBoneManager?.reset();
  }

  setStatus(status: Status): void {
    if (status === this.status) return;
    this.status = status;
    this.character.setStatus(status);
    // A change of mood shortens whatever they were doing.
    if (this.phase.kind === "act") this.phase.left = Math.min(this.phase.left, 2 + this.world.random() * 3);
  }

  /** Shows they're talking: mouth moves, and they turn to the camera if free to. */
  say(text: string): void {
    this.character.talk(text);
    this.talkLeft = Math.min(6, 1.2 + text.length * 0.05);
    const p = this.phase;
    if (p.kind === "act" && p.spot?.kind === "sit") {
      this.talkClip = "sitTalk";
      this.character.play("sitTalk", 0.4);
    } else if (p.kind === "pause" || (p.kind === "act" && (!p.spot || ["stand", "look"].includes(p.spot.kind)))) {
      this.talkClip = "talk";
      this.character.play("talk", 0.35);
    } else if (p.kind === "walk") {
      // Stop for a chat, then carry on.
      this.talkClip = "talk";
      this.phase = { kind: "pause", left: this.talkLeft + 0.5 };
      this.character.play("talk", 0.3);
    }
  }

  /** Walks out of the front door; `gone` becomes true outside. */
  leave(): void {
    this.leaving = true;
    this.world.book.release(this.id);
    const path = this.world.nav.findPath(this.pos, { x: 5, z: 18 });
    if (!path) {
      this.gone = true;
      return;
    }
    this.phase = { kind: "exit", walk: { path, index: 0 } };
    this.character.play("walk", 0.3, WALK_SPEED / WALK_CLIP_SPEED);
  }

  update(dt: number): void {
    this.updateTalk(dt);
    switch (this.phase.kind) {
      case "pause":
        this.phase.left -= dt;
        if (this.phase.left <= 0 && this.talkLeft <= 0) this.decide();
        break;
      case "walk":
        this.updateWalk(dt, this.phase);
        break;
      case "enter":
        this.updateEnter(dt, this.phase);
        break;
      case "act":
        if (this.phase.settle > 0) {
          // Settle into the seated loop as the sit-down clip ends.
          this.phase.settle -= dt;
          if (this.phase.settle <= 0 && !this.talkClip) this.character.play("sit", 0.4);
        }
        if (this.talkLeft <= 0) this.phase.left -= dt;
        if (this.phase.left <= 0) this.finishAct(this.phase.spot);
        break;
      case "leave":
        this.updateLeave(dt, this.phase);
        break;
      case "exit": {
        const { arrived } = this.moveAlong(dt, this.phase.walk);
        if (arrived) this.gone = true;
        break;
      }
    }
    this.character.root.rotation.y = this.heading;
    this.character.update(dt);
  }

  private updateTalk(dt: number): void {
    if (this.talkLeft <= 0) return;
    this.talkLeft -= dt;
    if (this.phase.kind === "pause" || (this.phase.kind === "act" && this.talkClip === "talk")) {
      this.turnTowards(this.world.camera(), dt);
    }
    if (this.talkLeft <= 0 && this.talkClip) {
      this.talkClip = null;
      const p = this.phase;
      if (p.kind === "act") this.character.play(p.spot ? ACT_CLIP[p.spot.kind] : "idle", 0.4);
      else if (p.kind === "pause") this.character.play("idle", 0.4);
    }
  }

  private turnTowards(target: Vector3, dt: number): void {
    const want = headingOf(target.x - this.position.x, target.z - this.position.z);
    this.heading += angleTo(this.heading, want) * Math.min(1, dt * 4);
  }

  private decide(): void {
    if (this.leaving) return;
    const w = this.world;
    w.book.release(this.id);
    const spot = chooseSpot(w.spots, this.status, (s) => w.book.isFree(s, this.id), w.random);
    let target: Point | null;
    if (spot && w.book.take(spot, this.id)) target = approachPoint(spot);
    else target = w.nav.randomFree(w.random, { x0: -15.5, z0: -9.5, x1: 15.5, z1: 15 });
    if (!target) {
      this.phase = { kind: "pause", left: 2 };
      return;
    }
    const path = w.nav.findPath(this.pos, target);
    if (!path) {
      w.book.release(this.id);
      this.phase = { kind: "pause", left: 1 + w.random() * 2 };
      return;
    }
    this.phase = { kind: "walk", walk: { path, index: 0 }, goal: spot, stuck: 0 };
    this.character.play("walk", 0.3, WALK_SPEED / WALK_CLIP_SPEED);
  }

  /** Moves along a walk, turning to face the way; returns whether it arrived. */
  private moveAlong(dt: number, walk: Walk): { arrived: boolean } {
    const next = walk.path[walk.index] ?? walk.path[walk.path.length - 1];
    const want = headingOf(next.x - this.position.x, next.z - this.position.z);
    const turn = angleTo(this.heading, want);
    this.heading += Math.sign(turn) * Math.min(Math.abs(turn), TURN_SPEED * dt);
    // Slow down for sharp turns so people don't moonwalk round corners.
    const speed = WALK_SPEED * (Math.abs(turn) > 1.2 ? 0.3 : 1);
    const { pos, arrived } = stepAlong(this.pos, walk, speed * dt);
    this.position.x = pos.x;
    this.position.z = pos.z;
    return { arrived };
  }

  private blockedAhead(): boolean {
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    for (const o of this.world.others()) {
      if (o === this) continue;
      const dx = o.position.x - this.position.x;
      const dz = o.position.z - this.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.55 && (dx * fx + dz * fz) / (d || 1) > 0.5) return true;
    }
    return false;
  }

  private updateWalk(dt: number, p: Extract<Phase, { kind: "walk" }>): void {
    if (this.blockedAhead()) {
      p.stuck += dt;
      if (this.character.clip !== "idle") this.character.play("idle", 0.25);
      if (p.stuck > 2.5) {
        this.phase = { kind: "pause", left: 0.5 + this.world.random() };
      }
      return;
    }
    if (this.character.clip !== "walk") this.character.play("walk", 0.25, WALK_SPEED / WALK_CLIP_SPEED);
    const { arrived } = this.moveAlong(dt, p.walk);
    if (!arrived) return;
    if (p.goal && p.goal.kind === "sit") {
      this.phase = { kind: "enter", spot: p.goal, from: this.pos, t: 0 };
      this.character.play("idle", 0.25);
    } else if (p.goal) {
      this.startAct(p.goal, 0.35);
    } else {
      this.phase = { kind: "act", spot: null, left: 3 + this.world.random() * 6, settle: 0 };
      this.character.play(this.world.random() < 0.3 ? "talk" : "idle", 0.35);
    }
  }

  /** Turns round and steps back onto the seat, then sits down. */
  private updateEnter(dt: number, p: Extract<Phase, { kind: "enter" }>): void {
    p.t += dt;
    const face = (p.spot.face * Math.PI) / 180;
    this.heading += angleTo(this.heading, face) * Math.min(1, dt * 8);
    const t = Math.min(1, p.t / 0.5);
    const e = t * t * (3 - 2 * t);
    this.position.x = p.from.x + (p.spot.x - p.from.x) * e;
    this.position.z = p.from.z + (p.spot.z - p.from.z) * e;
    this.position.y = (p.spot.y ?? 0) * e;
    if (t >= 1) {
      this.heading = face;
      this.startAct(p.spot, 0.2, true);
    }
  }

  /** Stands up from a seat and steps forward off it as the clip ends. */
  private updateLeave(dt: number, p: Extract<Phase, { kind: "leave" }>): void {
    p.t += dt;
    const a = approachPoint(p.spot);
    const t = Math.min(1, Math.max(0, (p.t - (p.length - 0.5)) / 0.5));
    const e = t * t * (3 - 2 * t);
    this.position.x = p.spot.x + (a.x - p.spot.x) * e;
    this.position.z = p.spot.z + (a.z - p.spot.z) * e;
    this.position.y = (p.spot.y ?? 0) * (1 - e);
    if (p.t >= p.length) {
      this.world.book.release(this.id);
      this.phase = { kind: "pause", left: 0.2 };
      this.character.play("idle", 0.3);
      this.decide();
    }
  }

  private startAct(spot: Spot, fade: number, sitDown = false): void {
    this.phase = { kind: "act", spot, left: stayFor(this.status, this.world.random), settle: 0 };
    if (spot.kind !== "sit") this.heading = (spot.face * Math.PI) / 180;
    if (sitDown) {
      const len = this.character.play("sitDown", fade);
      this.phase.settle = Math.max(0.1, len - 0.4);
    } else {
      this.character.play(ACT_CLIP[spot.kind], fade);
    }
    this.character.setMood(spot.kind === "dance" ? 1 : 0);
  }

  private finishAct(spot: Spot | null): void {
    this.character.setMood(0);
    if (spot?.kind === "sit") {
      const len = this.character.play("standUp", 0.3);
      this.phase = { kind: "leave", spot, t: 0, length: Math.max(0.6, len - 0.2) };
      return;
    }
    if (spot) this.world.book.release(this.id);
    this.phase = { kind: "pause", left: 0.3 + this.world.random() };
    this.character.play("idle", 0.35);
  }
}
