/**
 * Furniture and garden models: loading, toon-shading and placing them.
 *
 * Models from different packs have different scales and origins, so a
 * placement names where the model's footprint centre goes and the model is
 * moved to fit, whatever its origin.
 */
import {
  Box3,
  Color,
  Group,
  Mesh,
  MeshToonMaterial,
  Object3D,
  Vector3,
  type Material,
  type MeshStandardMaterial,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { toonRamp } from "./materials";

/** A rectangle on the floor that people walk around. */
export interface Footprint {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface Placement {
  /** Model path under assets/, e.g. "kaykit-furniture/couch.gltf". */
  model: string;
  x: number;
  z: number;
  /** Turn in degrees, counter-clockwise seen from above. */
  rot?: number;
  scale?: number;
  /** Height of the model's bottom (for things on tables or walls). */
  y?: number;
  /** False for rugs and things on walls: people walk over or past them. */
  blocks?: boolean;
  /** Tint multiplied into the model's colours. */
  tint?: string;
}

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

export class Props {
  readonly group = new Group();
  readonly footprints: Footprint[] = [];
  private readonly models = new Map<string, Promise<Object3D>>();
  private readonly toonCache = new Map<string, MeshToonMaterial>();

  constructor(private readonly baseUrl: string) {
    this.group.name = "props";
  }

  private load(path: string): Promise<Object3D> {
    let p = this.models.get(path);
    if (!p) {
      p = loader.loadAsync(this.baseUrl + path).then((g) => g.scene);
      this.models.set(path, p);
    }
    return p;
  }

  /** The same model as toon materials, cached per source material and tint. */
  private toonOf(source: Material, tint?: string): MeshToonMaterial {
    const key = `${source.uuid}:${tint ?? ""}`;
    let m = this.toonCache.get(key);
    if (m) return m;
    const s = source as MeshStandardMaterial;
    m = new MeshToonMaterial({
      color: s.color ? s.color.clone() : new Color("#ffffff"),
      map: s.map ?? null,
      gradientMap: toonRamp(),
      vertexColors: s.vertexColors,
      transparent: s.transparent,
      opacity: s.opacity,
      side: s.side,
      emissive: s.emissive ? s.emissive.clone() : new Color("#000000"),
      emissiveMap: s.emissiveMap ?? null,
    });
    if (tint) m.color.multiply(new Color(tint));
    m.name = source.name;
    this.toonCache.set(key, m);
    return m;
  }

  async place(p: Placement): Promise<Object3D> {
    const source = await this.load(p.model);
    const obj = source.clone(true);
    obj.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map((m) => this.toonOf(m, p.tint))
        : this.toonOf(mesh.material, p.tint);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    });
    const holder = new Group();
    holder.add(obj);
    const scale = p.scale ?? 1;
    obj.scale.setScalar(scale);
    holder.rotation.y = ((p.rot ?? 0) * Math.PI) / 180;
    // Centre the footprint on (x, z) and stand the model on y. The box is
    // measured in the holder's rotated frame, so the shift is turned back.
    holder.updateMatrixWorld(true);
    const box = new Box3().setFromObject(holder);
    const centre = box.getCenter(new Vector3());
    const shift = new Vector3(-centre.x, 0, -centre.z).applyAxisAngle(new Vector3(0, 1, 0), -holder.rotation.y);
    obj.position.add(new Vector3(shift.x, -box.min.y, shift.z));
    holder.position.set(p.x, p.y ?? 0, p.z);
    this.group.add(holder);
    if (p.blocks !== false) {
      holder.updateMatrixWorld(true);
      const b = new Box3().setFromObject(holder);
      this.footprints.push({ x0: b.min.x, z0: b.min.z, x1: b.max.x, z1: b.max.z });
    }
    return holder;
  }

  async placeAll(list: readonly Placement[]): Promise<void> {
    await Promise.all(list.map((p) => this.place(p)));
  }
}
