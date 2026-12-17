/**
 * One person in the house: their VRM model, animations, face and status ring.
 */
import {
  AnimationAction,
  AnimationMixer,
  Group,
  LoopOnce,
  LoopRepeat,
  Mesh,
  Object3D,
  Vector3,
  type Material,
} from "three";
import type { VRM } from "@pixiv/three-vrm";
import { CLIPS, type ClipName, type MotionLibrary } from "./motion";
import { retarget } from "./retarget";
import { addHueShift, isMToon, materialPart } from "./hue";
import { HAIRS, OUTFITS, type Look } from "./catalog";
import { StatusRing } from "./ring";
import type { Status } from "../discord/types";

const DEG = Math.PI / 180;

const HEAD = new Vector3();

export class Character {
  /** Moved and turned by the roaming brain; the model sits inside it. */
  readonly root = new Group();
  /** Where the speech bubble and name hang, just above the head. */
  readonly anchor = new Object3D();
  readonly ring = new StatusRing();
  readonly height: number;

  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<ClipName, AnimationAction>();
  private current: AnimationAction | null = null;
  private currentName: ClipName | null = null;
  private blinkIn = 2 + Math.random() * 3;
  private blinkT = -1;
  private talkLeft = 0;
  private talkPhase = Math.random() * 10;
  private mood = 0;
  private moodTarget = 0;
  private readonly lookTarget = new Object3D();

  constructor(
    readonly vrm: VRM,
    lib: MotionLibrary,
    look: Look,
  ) {
    this.root.add(vrm.scene);
    this.root.add(this.ring.mesh);
    this.root.add(this.lookTarget);
    vrm.scene.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // Skinned meshes move outside their rest bounds; culling them pops.
      mesh.frustumCulled = false;
    });
    this.applyLook(look);

    const isVrm0 = vrm.meta?.metaVersion === "0";
    this.mixer = new AnimationMixer(vrm.scene);
    for (const [name, motion] of lib.clips) {
      const clip = retarget({ humanoid: vrm.humanoid, isVrm0 }, lib, motion);
      const action = this.mixer.clipAction(clip);
      if (CLIPS[name].loop) action.setLoop(LoopRepeat, Infinity);
      else {
        action.setLoop(LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      this.actions.set(name, action);
    }

    this.root.updateMatrixWorld(true);
    const head = vrm.humanoid.getNormalizedBoneNode("head");
    const box = new Vector3();
    head?.getWorldPosition(box);
    this.height = Math.max(1.2, box.y + 0.25);
    this.anchor.position.set(0, this.height + 0.12, 0);
    this.root.add(this.anchor);

    if (vrm.lookAt) vrm.lookAt.target = this.lookTarget;
    this.lookTarget.position.set(0, this.height - 0.1, 2);
    this.play("idle", 0);
  }

  /** Tints hair and clothes. Safe to call again with a new look. */
  applyLook(look: Look): void {
    const outfit = OUTFITS[look.outfit] ?? OUTFITS[0];
    const hair = HAIRS[look.hair] ?? HAIRS[0];
    this.vrm.scene.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as Material[];
      for (const m of mats) {
        if (!isMToon(m)) continue;
        const part = materialPart(m.name.replace(/ \(Outline\)$/, ""));
        if (part === "hair") addHueShift(m, hair.hue * DEG, hair.sat);
        else if (part === "cloth") addHueShift(m, outfit.hue * DEG, outfit.sat);
      }
    });
  }

  get clip(): ClipName | null {
    return this.currentName;
  }

  /** Cross-fades to a clip. Returns its length in seconds. */
  play(name: ClipName, fade = 0.35, speed = 1): number {
    const next = this.actions.get(name);
    if (!next) return 0;
    if (next === this.current) {
      next.timeScale = speed;
      return next.getClip().duration / speed;
    }
    next.reset();
    next.timeScale = speed;
    next.enabled = true;
    next.setEffectiveWeight(1);
    if (this.current && fade > 0) next.crossFadeFrom(this.current, fade, true);
    else this.current?.stop();
    next.play();
    this.current = next;
    this.currentName = name;
    return next.getClip().duration / speed;
  }

  /** Moves the mouth for a while, roughly as long as reading the text takes. */
  talk(text: string): void {
    this.talkLeft = Math.min(6, 0.8 + text.length * 0.055);
  }

  /** 1 is happy, 0 is neutral. Eased over time. */
  setMood(value: number): void {
    this.moodTarget = value;
  }

  setStatus(status: Status): void {
    this.ring.setStatus(status);
  }

  /** Points the eyes at a world position (or straight ahead with null). */
  lookAt(world: Vector3 | null): void {
    if (world) {
      this.lookTarget.position.copy(this.root.worldToLocal(world.clone()));
    } else {
      this.lookTarget.position.set(0, this.height - 0.1, 2);
    }
  }

  update(dt: number): void {
    this.mixer.update(dt);
    this.updateFace(dt);
    this.vrm.update(dt);
    this.ring.update(dt);
    this.followHead(dt);
  }

  /**
   * Keeps the name tag and bubble just above the head, which drops by half a
   * metre when someone sits or kneels. Eased so the tag doesn't bob with
   * every step.
   */
  private followHead(dt: number): void {
    const head = this.vrm.humanoid.getRawBoneNode("head");
    if (!head) return;
    head.getWorldPosition(HEAD);
    this.root.worldToLocal(HEAD);
    const k = Math.min(1, dt * 6);
    const a = this.anchor.position;
    a.x += (HEAD.x - a.x) * k;
    a.y += (HEAD.y + 0.37 - a.y) * k;
    a.z += (HEAD.z - a.z) * k;
  }

  private updateFace(dt: number): void {
    const em = this.vrm.expressionManager;
    if (!em) return;
    // Blink: a quick close and open every few seconds.
    this.blinkIn -= dt;
    if (this.blinkIn <= 0 && this.blinkT < 0) {
      this.blinkT = 0;
      this.blinkIn = 2 + Math.random() * 4;
    }
    let blink = 0;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const t = this.blinkT / 0.16;
      blink = t < 0.5 ? t * 2 : Math.max(0, 2 - t * 2);
      if (t >= 1) this.blinkT = -1;
    }
    this.mood += (this.moodTarget - this.mood) * Math.min(1, dt * 3);
    em.setValue("happy", this.mood * 0.8);
    // A happy face already narrows the eyes; don't overdo the blink on top.
    em.setValue("blink", blink * (1 - this.mood * 0.6));

    let aa = 0;
    let oh = 0;
    if (this.talkLeft > 0) {
      this.talkLeft -= dt;
      this.talkPhase += dt * 11;
      const open = Math.max(0, Math.sin(this.talkPhase) * 0.5 + Math.sin(this.talkPhase * 1.7) * 0.4);
      aa = open * 0.7;
      oh = Math.max(0, Math.sin(this.talkPhase * 0.6)) * open * 0.4;
    }
    em.setValue("aa", aa);
    em.setValue("oh", oh);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.root.removeFromParent();
    this.ring.dispose();
    this.vrm.scene.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      // Textures are shared between people with the same model, so they are
      // disposed by the loader cache, not here.
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as Material[];
      for (const m of mats) m.dispose();
    });
  }
}
