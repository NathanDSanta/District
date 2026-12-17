/**
 * Turns a measured MotionClip into an AnimationClip for one VRM character.
 */
import {
  AnimationClip,
  Object3D,
  Quaternion,
  QuaternionKeyframeTrack,
  VectorKeyframeTrack,
  type KeyframeTrack,
} from "three";
import type { VRMHumanBoneName, VRMHumanoid } from "@pixiv/three-vrm";
import type { MotionClip, MotionLibrary } from "./motion";

/** The parts of a VRM the retargeter needs (kept small so tests can fake it). */
export interface RetargetTarget {
  humanoid: Pick<VRMHumanoid, "getNormalizedBoneNode" | "normalizedRestPose">;
  /** VRM 0.x models face -Z; three-vrm turns them round, so axes flip. */
  isVrm0: boolean;
}

const ALL_BONES: VRMHumanBoneName[] = [
  "hips", "spine", "chest", "upperChest", "neck", "head",
  "leftShoulder", "leftUpperArm", "leftLowerArm", "leftHand",
  "rightShoulder", "rightUpperArm", "rightLowerArm", "rightHand",
  "leftUpperLeg", "leftLowerLeg", "leftFoot", "leftToes",
  "rightUpperLeg", "rightLowerLeg", "rightFoot", "rightToes",
  "leftThumbMetacarpal", "leftThumbProximal", "leftThumbDistal",
  "leftIndexProximal", "leftIndexIntermediate", "leftIndexDistal",
  "leftMiddleProximal", "leftMiddleIntermediate", "leftMiddleDistal",
  "leftRingProximal", "leftRingIntermediate", "leftRingDistal",
  "leftLittleProximal", "leftLittleIntermediate", "leftLittleDistal",
  "rightThumbMetacarpal", "rightThumbProximal", "rightThumbDistal",
  "rightIndexProximal", "rightIndexIntermediate", "rightIndexDistal",
  "rightMiddleProximal", "rightMiddleIntermediate", "rightMiddleDistal",
  "rightRingProximal", "rightRingIntermediate", "rightRingDistal",
  "rightLittleProximal", "rightLittleIntermediate", "rightLittleDistal",
];

/**
 * For each bone the clip moves, the nearest ancestor bone that the clip also
 * moves. Bones in between stay at their rest pose (identity), so skipping
 * them is exact.
 */
export function animatedParents(
  target: RetargetTarget,
  animated: ReadonlySet<VRMHumanBoneName>,
): Map<VRMHumanBoneName, VRMHumanBoneName | null> {
  const nodeToBone = new Map<Object3D, VRMHumanBoneName>();
  for (const bone of ALL_BONES) {
    const node = target.humanoid.getNormalizedBoneNode(bone);
    if (node) nodeToBone.set(node, bone);
  }
  const out = new Map<VRMHumanBoneName, VRMHumanBoneName | null>();
  for (const bone of animated) {
    const node = target.humanoid.getNormalizedBoneNode(bone);
    if (!node) continue;
    let parent: VRMHumanBoneName | null = null;
    for (let p = node.parent; p; p = p.parent) {
      const b = nodeToBone.get(p);
      if (b && animated.has(b)) {
        parent = b;
        break;
      }
    }
    out.set(bone, parent);
  }
  return out;
}

export function retarget(target: RetargetTarget, lib: MotionLibrary, motion: MotionClip): AnimationClip {
  const animated = new Set(motion.deltas.keys());
  const parents = animatedParents(target, animated);
  const flip = target.isVrm0 ? -1 : 1;
  const tracks: KeyframeTrack[] = [];
  const frames = motion.times.length;
  const qa = new Quaternion();
  const qb = new Quaternion();

  for (const [bone, parent] of parents) {
    const node = target.humanoid.getNormalizedBoneNode(bone)!;
    const own = motion.deltas.get(bone)!;
    const up = parent ? motion.deltas.get(parent)! : null;
    const values = new Float32Array(frames * 4);
    for (let f = 0; f < frames; f++) {
      qa.fromArray(own, f * 4);
      if (up) qb.fromArray(up, f * 4).invert().multiply(qa);
      else qb.copy(qa);
      values.set([qb.x * flip, qb.y, qb.z * flip, qb.w], f * 4);
    }
    tracks.push(new QuaternionKeyframeTrack(`${node.name}.quaternion`, motion.times, values));
  }

  const hipsNode = target.humanoid.getNormalizedBoneNode("hips");
  const rest = target.humanoid.normalizedRestPose.hips?.position;
  if (hipsNode && rest) {
    const scale = rest[1] / lib.hipsHeight;
    const values = new Float32Array(frames * 3);
    for (let f = 0; f < frames; f++) {
      values[f * 3] = rest[0] + motion.hips[f * 3] * scale * flip;
      values[f * 3 + 1] = rest[1] + motion.hips[f * 3 + 1] * scale;
      values[f * 3 + 2] = rest[2] + motion.hips[f * 3 + 2] * scale * flip;
    }
    tracks.push(new VectorKeyframeTrack(`${hipsNode.name}.position`, motion.times, values));
  }
  return new AnimationClip(motion.name, motion.times[frames - 1], tracks);
}
