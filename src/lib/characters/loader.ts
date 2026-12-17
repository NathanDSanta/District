/**
 * Loads VRM characters and the motion library.
 *
 * Each person needs their own copy of a model (own skeleton, spring bones and
 * expressions), but copies of the same model share its textures: a VRoid
 * model's textures take about 60 MB of video memory, which would add up fast.
 */
import { Texture, type Material, type Mesh } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils, type VRM } from "@pixiv/three-vrm";
import { measureLibrary, type MotionLibrary } from "./motion";

const TEXTURE_SLOTS = [
  "map",
  "normalMap",
  "emissiveMap",
  "shadeMultiplyTexture",
  "shadingShiftTexture",
  "matcapTexture",
  "rimMultiplyTexture",
  "outlineWidthMultiplyTexture",
  "uvAnimationMaskTexture",
] as const;

export class CharacterLoader {
  private readonly files = new Map<string, Promise<ArrayBuffer>>();
  private readonly textures = new Map<string, Texture>();
  private readonly loader = new GLTFLoader();

  constructor(private readonly baseUrl: string) {
    this.loader.register((parser) => new VRMLoaderPlugin(parser));
  }

  private file(name: string): Promise<ArrayBuffer> {
    let p = this.files.get(name);
    if (!p) {
      p = fetch(this.baseUrl + name).then((r) => {
        if (!r.ok) throw new Error(`could not load ${name}: ${r.status}`);
        return r.arrayBuffer();
      });
      // A failed download may be retried later.
      p.catch(() => this.files.delete(name));
      this.files.set(name, p);
    }
    return p;
  }

  async load(name: string): Promise<VRM> {
    const data = await this.file(name);
    const gltf: GLTF = await this.loader.parseAsync(data, "");
    const vrm = gltf.userData.vrm as VRM | undefined;
    if (!vrm) throw new Error(`${name} is not a VRM model`);
    this.shareTextures(name, gltf);
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons(gltf.scene);
    VRMUtils.rotateVRM0(vrm);
    return vrm;
  }

  /** Swaps each texture for the first copy loaded from the same file. */
  private shareTextures(name: string, gltf: GLTF): void {
    const assoc = gltf.parser.associations;
    gltf.scene.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as Material[];
      for (const m of mats) {
        const slots = m as unknown as Record<string, Texture | null | undefined>;
        for (const slot of TEXTURE_SLOTS) {
          const tex = slots[slot];
          if (!tex || !(tex as Texture).isTexture) continue;
          const index = assoc.get(tex)?.textures;
          if (index === undefined) continue;
          const key = `${name}#${index}`;
          const shared = this.textures.get(key);
          if (!shared) this.textures.set(key, tex);
          else if (shared !== tex) {
            slots[slot] = shared;
            tex.dispose();
          }
        }
      }
    });
  }

  dispose(): void {
    for (const t of this.textures.values()) t.dispose();
    this.textures.clear();
    this.files.clear();
  }
}

export async function loadMotionLibrary(url: string): Promise<MotionLibrary> {
  const gltf = await new GLTFLoader().loadAsync(url);
  return measureLibrary(gltf.scene, gltf.animations);
}
