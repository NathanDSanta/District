/**
 * Motion library: the Quaternius animation clips, measured once in world
 * space so they can be put on any VRM character.
 *
 * Why world space: the source rig and the VRoid rigs have different bone
 * axes and rest poses. Measuring each bone's rotation relative to the T-pose
 * in world space gives a rig-independent "delta" that maps directly onto
 * three-vrm's normalized bones, whose rest pose is a T-pose with identity
 * rotations.
 */
import { AnimationClip, AnimationMixer, Object3D, PropertyBinding, Quaternion, Vector3 } from "three";
import type { VRMHumanBoneName } from "@pixiv/three-vrm";

/** Source (Rigify DEF-) bone → VRM humanoid bone. */
export const SOURCE_TO_VRM: Readonly<Record<string, VRMHumanBoneName>> = {
  "DEF-hips": "hips",
  "DEF-spine.001": "spine",
  "DEF-spine.002": "chest",
  "DEF-spine.003": "upperChest",
  "DEF-neck": "neck",
  "DEF-head": "head",
  ...sided("L", "left"),
  ...sided("R", "right"),
};

function sided(src: "L" | "R", dst: "left" | "right"): Record<string, VRMHumanBoneName> {
  const out: Record<string, string> = {
    [`DEF-shoulder.${src}`]: `${dst}Shoulder`,
    [`DEF-upper_arm.${src}`]: `${dst}UpperArm`,
    [`DEF-forearm.${src}`]: `${dst}LowerArm`,
    [`DEF-hand.${src}`]: `${dst}Hand`,
    [`DEF-thigh.${src}`]: `${dst}UpperLeg`,
    [`DEF-shin.${src}`]: `${dst}LowerLeg`,
    [`DEF-foot.${src}`]: `${dst}Foot`,
    [`DEF-toe.${src}`]: `${dst}Toes`,
    [`DEF-thumb.01.${src}`]: `${dst}ThumbMetacarpal`,
    [`DEF-thumb.02.${src}`]: `${dst}ThumbProximal`,
    [`DEF-thumb.03.${src}`]: `${dst}ThumbDistal`,
  };
  for (const finger of ["index", "middle", "ring", "little"] as const) {
    const name = finger === "little" ? "pinky" : finger;
    const cap = finger[0].toUpperCase() + finger.slice(1);
    out[`DEF-f_${name}.01.${src}`] = `${dst}${cap}Proximal`;
    out[`DEF-f_${name}.02.${src}`] = `${dst}${cap}Intermediate`;
    out[`DEF-f_${name}.03.${src}`] = `${dst}${cap}Distal`;
  }
  return out as Record<string, VRMHumanBoneName>;
}

/** Our clip name → source clip name, and whether it loops. */
export const CLIPS = {
  idle: { source: "Idle_Loop", loop: true },
  talk: { source: "Idle_Talking_Loop", loop: true },
  walk: { source: "Walk_Loop", loop: true },
  stroll: { source: "Walk_Formal_Loop", loop: true },
  jog: { source: "Jog_Fwd_Loop", loop: true },
  sitDown: { source: "Sitting_Enter", loop: false },
  sit: { source: "Sitting_Idle_Loop", loop: true },
  sitTalk: { source: "Sitting_Talking_Loop", loop: true },
  standUp: { source: "Sitting_Exit", loop: false },
  dance: { source: "Dance_Loop", loop: true },
  interact: { source: "Interact", loop: false },
  pickUp: { source: "PickUp_Table", loop: false },
  kneel: { source: "Fixing_Kneeling", loop: true },
  crouch: { source: "Crouch_Idle_Loop", loop: true },
} as const;

export type ClipName = keyof typeof CLIPS;

export const FPS = 30;

/** One clip measured in world space. */
export interface MotionClip {
  name: ClipName;
  loop: boolean;
  times: Float32Array;
  /** Per VRM bone: xyzw per frame, rotation relative to the T-pose in world space. */
  deltas: Map<VRMHumanBoneName, Float32Array>;
  /** Hips offset from its T-pose position, xyz per frame, in source metres. */
  hips: Float32Array;
}

export interface MotionLibrary {
  /** Hips height of the source rig in its T-pose, to scale to each character. */
  hipsHeight: number;
  clips: Map<ClipName, MotionClip>;
}

/**
 * Removes the steady drift of an in-place loop (so walk cycles don't slide
 * the character away from its root) while keeping the side-to-side sway.
 */
export function removeDrift(xyz: Float32Array, axes: readonly number[] = [0, 2]): void {
  const frames = xyz.length / 3;
  if (frames < 2) return;
  for (const axis of axes) {
    const start = xyz[axis];
    const end = xyz[(frames - 1) * 3 + axis];
    for (let f = 0; f < frames; f++) {
      xyz[f * 3 + axis] -= start + ((end - start) * f) / (frames - 1);
    }
  }
}

/** Samples every clip of the source scene into a MotionLibrary. */
export function measureLibrary(root: Object3D, sourceClips: AnimationClip[]): MotionLibrary {
  const byName = new Map(sourceClips.map((c) => [c.name, c]));
  const tpose = byName.get("A_TPose");
  if (!tpose) throw new Error("motion library: no A_TPose clip");

  // GLTFLoader strips dots from node names ("DEF-spine.001" → "DEF-spine001").
  const nodes = new Map<string, Object3D>();
  root.traverse((o) => nodes.set(o.name, o));
  const lookup = new Map<string, Object3D>();
  for (const src of Object.keys(SOURCE_TO_VRM)) {
    const node = nodes.get(src) ?? nodes.get(PropertyBinding.sanitizeNodeName(src));
    if (node) lookup.set(src, node);
  }
  const bones = Object.entries(SOURCE_TO_VRM).filter(([src]) => lookup.has(src));
  if (!lookup.has("DEF-hips")) throw new Error("motion library: no hips bone");
  if (bones.length < 40) throw new Error(`motion library: only ${bones.length} bones matched`);

  // Every node's local transform at T-pose, used to reset between clips so a
  // bone a clip does not animate never keeps the previous clip's pose.
  const mixer = new AnimationMixer(root);
  const pose = (clip: AnimationClip, time: number) => {
    mixer.stopAllAction();
    mixer.uncacheRoot(root);
    for (const [node, rest] of restLocal) {
      node.position.copy(rest.p);
      node.quaternion.copy(rest.q);
      node.scale.copy(rest.s);
    }
    const action = mixer.clipAction(clip);
    action.play();
    mixer.setTime(time);
    root.updateMatrixWorld(true);
  };
  const restLocal = new Map<Object3D, { p: Vector3; q: Quaternion; s: Vector3 }>();
  root.traverse((o) =>
    restLocal.set(o, { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() }),
  );

  pose(tpose, 0);
  const restInverse = new Map<string, Quaternion>();
  for (const [src] of bones) {
    restInverse.set(src, lookup.get(src)!.getWorldQuaternion(new Quaternion()).invert());
  }
  const hipsRest = lookup.get("DEF-hips")!.getWorldPosition(new Vector3());
  // Later resets go back to the T-pose, not the file's bind pose.
  root.traverse((o) => {
    const r = restLocal.get(o)!;
    r.p.copy(o.position);
    r.q.copy(o.quaternion);
    r.s.copy(o.scale);
  });

  const clips = new Map<ClipName, MotionClip>();
  const q = new Quaternion();
  const p = new Vector3();
  for (const [name, def] of Object.entries(CLIPS) as [ClipName, (typeof CLIPS)[ClipName]][]) {
    const clip = byName.get(def.source);
    if (!clip) throw new Error(`motion library: missing clip ${def.source}`);
    const frames = Math.max(2, Math.round(clip.duration * FPS) + 1);
    const times = new Float32Array(frames);
    const deltas = new Map<VRMHumanBoneName, Float32Array>();
    for (const [, vrm] of bones) deltas.set(vrm, new Float32Array(frames * 4));
    const hips = new Float32Array(frames * 3);
    for (let f = 0; f < frames; f++) {
      const t = Math.min(clip.duration, f / FPS);
      times[f] = t;
      pose(clip, t);
      for (const [src, vrm] of bones) {
        lookup.get(src)!.getWorldQuaternion(q).multiply(restInverse.get(src)!);
        deltas.get(vrm)!.set([q.x, q.y, q.z, q.w], f * 4);
      }
      lookup.get("DEF-hips")!.getWorldPosition(p).sub(hipsRest);
      hips.set([p.x, p.y, p.z], f * 3);
    }
    // Keep quaternions on one hemisphere so interpolation never spins round.
    for (const track of deltas.values()) makeContinuous(track);
    if (def.loop) removeDrift(hips);
    clips.set(name, { name, loop: def.loop, times, deltas, hips });
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(root);
  return { hipsHeight: hipsRest.y, clips };
}

/** Flips quaternions that would make interpolation take the long way round. */
export function makeContinuous(track: Float32Array): void {
  for (let i = 4; i < track.length; i += 4) {
    const dot =
      track[i] * track[i - 4] +
      track[i + 1] * track[i - 3] +
      track[i + 2] * track[i - 2] +
      track[i + 3] * track[i - 1];
    if (dot < 0) for (let k = 0; k < 4; k++) track[i + k] = -track[i + k];
  }
}
