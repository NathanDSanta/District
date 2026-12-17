/**
 * Builds the house from the floor plan: floors, painted walls, trims,
 * windows with curtains, door frames, and the dollhouse cutaway that lowers
 * the walls between the camera and the rooms.
 */
import {
  BoxGeometry,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshToonMaterial,
  Plane,
  PlaneGeometry,
  Vector3,
  type Material,
} from "three";
import {
  DOOR_HEIGHT,
  ROOMS,
  SILL,
  WALL_HEIGHT,
  WALL_THICK,
  WALLS,
  WINDOW_TOP,
  roomAt,
  wallDir,
  wallLength,
  wallPieces,
  type Wall,
} from "./layout";
import { floorTexture, toon, wainscot, wallpaper } from "./materials";

const WAINSCOT_TOP = 1.0;
/** How tall a cut-away wall stays, so the floor plan is still readable. */
export const LOW_WALL = 0.42;

/** Box with UVs in metres (divided by `unit`), so textures never stretch. */
export function box(w: number, h: number, d: number, unit = 1): BoxGeometry {
  const g = new BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // Faces: +x, -x, +y, -y, +z, -z; 4 vertices each.
  const sizes: [number, number][] = [
    [d, h], [d, h], [w, d], [w, d], [w, h], [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, (uv.getX(i) * sizes[f][0]) / unit, (uv.getY(i) * sizes[f][1]) / unit);
    }
  }
  return g;
}

interface WallView {
  wall: Wall;
  group: Group;
  /** Unit normal pointing out of the house (exterior) or along +x/+z. */
  normal: Vector3;
  center: Vector3;
  plane: Plane;
  cap: Group;
  height: number;
  /** Things that only make sense at full height (window frames, curtains). */
  tall: Group;
}

export class House {
  readonly group = new Group();
  private readonly views: WallView[] = [];
  private readonly materialCache = new Map<string, MeshToonMaterial>();
  private readonly clipCache = new Map<Plane, Map<Material, Material>>();

  constructor() {
    this.group.name = "house";
    this.buildFloors();
    for (const wall of WALLS) this.views.push(this.buildWall(wall));
  }

  private mat(key: string, make: () => MeshToonMaterial): MeshToonMaterial {
    let m = this.materialCache.get(key);
    if (!m) {
      m = make();
      this.materialCache.set(key, m);
    }
    return m;
  }

  private buildFloors(): void {
    for (const r of ROOMS) {
      const w = r.x1 - r.x0;
      const d = r.z1 - r.z0;
      const g = new PlaneGeometry(w, d);
      g.rotateX(-Math.PI / 2);
      const unit = r.floor === "carpet" ? 3 : r.floor === "tile" || r.floor === "bath" ? 2.4 : 3.2;
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / unit, (uv.getY(i) * d) / unit);
      const tint = r.id === "games" ? "#5d5f93" : "#d9a9b4";
      const floor = new Mesh(g, toon("#ffffff", floorTexture(r.floor, tint)));
      floor.position.set((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2);
      floor.receiveShadow = true;
      floor.name = `floor:${r.id}`;
      this.group.add(floor);
    }
    // Stone plinth under the whole house, visible from outside.
    const plinth = new Mesh(box(32.6, 0.3, 20.6, 1), toon("#b9ae9b"));
    plinth.position.set(0, -0.16, 0);
    plinth.receiveShadow = true;
    this.group.add(plinth);
  }

  /** Material for one side of a wall, lower band or upper band. */
  private sideMaterial(side: { x: number; z: number }, lower: boolean, plane: Plane): Material {
    const room = roomAt(side.x, side.z);
    let base: MeshToonMaterial;
    if (!room) {
      base = lower
        ? this.mat("facade-low", () => toon("#c8bba4", wainscot("#c8bba4")))
        : this.mat("facade", () => toon("#fbf5ea", wallpaper("#fbf5ea", 4)));
    } else {
      const seed = ROOMS.indexOf(room);
      base = lower
        ? this.mat(`wain:${room.id}`, () => toon("#ffffff", wainscot(room.wainscot)))
        : this.mat(`paint:${room.id}`, () => toon("#ffffff", wallpaper(room.paint, seed)));
    }
    return this.clipped(base, plane);
  }

  /** A per-wall copy of a material, cut by that wall's cutaway plane. */
  private clipped(base: Material, plane: Plane): Material {
    let perPlane = this.clipCache.get(plane);
    if (!perPlane) {
      perPlane = new Map();
      this.clipCache.set(plane, perPlane);
    }
    const known = perPlane.get(base);
    if (known) return known;
    const m = base.clone();
    perPlane.set(base, m);
    m.clippingPlanes = [plane];
    // Walls keep casting their full shadow even when cut away, so the light
    // in the rooms doesn't jump when the camera turns.
    m.clipShadows = false;
    return m;
  }

  private buildWall(wall: Wall): WallView {
    const [dx, dz] = wallDir(wall);
    const len = wallLength(wall);
    const alongX = Math.abs(dx) > 0.5;
    const group = new Group();
    const tall = new Group();
    const cap = new Group();
    group.add(tall, cap);
    const plane = new Plane(new Vector3(0, -1, 0), WALL_HEIGHT + 0.01);
    // Side normals: for walls along x the big faces look ±z, else ±x.
    const nPos = alongX ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
    const mid = new Vector3(wall.ax + (dx * len) / 2, 0, wall.az + (dz * len) / 2);
    const probe = (sign: number) => ({ x: mid.x + nPos.x * sign * 0.4, z: mid.z + nPos.z * sign * 0.4 });

    const trim = this.clipped(this.mat("trim", () => toon("#f2e9da")), plane);
    const baseboard = this.clipped(this.mat("baseboard", () => toon("#7a5a44")), plane);

    for (const piece of wallPieces(wall)) {
      const bands: [number, number, boolean][] = [];
      if (piece.y0 < WAINSCOT_TOP && piece.y1 > WAINSCOT_TOP) {
        bands.push([piece.y0, WAINSCOT_TOP, true], [WAINSCOT_TOP, piece.y1, false]);
      } else bands.push([piece.y0, piece.y1, piece.y1 <= WAINSCOT_TOP]);
      const length = piece.to - piece.from;
      const centre = (piece.from + piece.to) / 2;
      const cx = wall.ax + dx * centre;
      const cz = wall.az + dz * centre;
      for (const [y0, y1, lower] of bands) {
        const h = y1 - y0;
        // Overlap the ends slightly so corners have no gaps.
        const geo = alongX ? box(length + WALL_THICK, h, WALL_THICK) : box(WALL_THICK, h, length + WALL_THICK);
        const plus = this.sideMaterial(probe(1), lower, plane);
        const minus = this.sideMaterial(probe(-1), lower, plane);
        const edge = trim;
        // Material order follows the box faces: +x, -x, +y, -y, +z, -z.
        const mats = alongX ? [edge, edge, edge, edge, plus, minus] : [plus, minus, edge, edge, edge, edge];
        const mesh = new Mesh(geo, mats);
        mesh.position.set(cx, y0 + h / 2, cz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      if (piece.y0 === 0) {
        const bb = alongX ? box(length + WALL_THICK, 0.14, WALL_THICK + 0.05) : box(WALL_THICK + 0.05, 0.14, length + WALL_THICK);
        const m = new Mesh(bb, baseboard);
        m.position.set(cx, 0.07, cz);
        group.add(m);
        if (piece.y1 > WAINSCOT_TOP) {
          const rail = alongX ? box(length + WALL_THICK, 0.06, WALL_THICK + 0.05) : box(WALL_THICK + 0.05, 0.06, length + WALL_THICK);
          const r = new Mesh(rail, trim);
          r.position.set(cx, WAINSCOT_TOP, cz);
          group.add(r);
        }
        // The cap that shows when the wall is cut down.
        const capGeo = alongX ? box(length + WALL_THICK, 0.05, WALL_THICK + 0.03) : box(WALL_THICK + 0.03, 0.05, length + WALL_THICK);
        const c = new Mesh(capGeo, this.mat("cap", () => toon("#f2e9da")));
        c.position.set(cx, 0, cz);
        cap.add(c);
      }
    }

    for (const o of wall.openings) {
      const cx = wall.ax + dx * o.at;
      const cz = wall.az + dz * o.at;
      if (o.kind === "window") this.addWindow(tall, wall, cx, cz, o.width, alongX, plane);
      else this.addDoorFrame(tall, cx, cz, o.width, o.kind === "arch" ? 2.6 : DOOR_HEIGHT, alongX, plane);
    }

    this.group.add(group);
    const normal = nPos.clone();
    if (wall.exterior) {
      // Point the normal out of the house.
      if (normal.dot(mid) < 0) normal.negate();
    }
    cap.visible = false;
    return { wall, group, normal, center: mid, plane, cap, tall, height: WALL_HEIGHT };
  }

  private addWindow(parent: Group, wall: Wall, cx: number, cz: number, width: number, alongX: boolean, plane: Plane): void {
    const frameMat = this.clipped(this.mat("frame", () => toon("#f4ece0")), plane);
    const glassMat = this.clipped(
      this.mat("glass", () =>
        toon("#bfe6ff", null, { transparent: true, opacity: 0.22, depthWrite: false }),
      ),
      plane,
    );
    const h = WINDOW_TOP - SILL;
    const t = WALL_THICK + 0.06;
    const bar = 0.07;
    const pieces: [number, number, number, number, number, number][] = [
      // [along, y, across, sizeAlong, sizeY, sizeAcross]
      [0, SILL, 0, width + 0.16, 0.08, t + 0.08], // sill
      [0, WINDOW_TOP, 0, width + 0.1, bar, t],
      [-width / 2, SILL + h / 2, 0, bar, h, t],
      [width / 2, SILL + h / 2, 0, bar, h, t],
      [0, SILL + h / 2, 0, 0.045, h, 0.06], // mullion
      [0, SILL + h * 0.62, 0, width, 0.045, 0.06], // transom
    ];
    for (const [a, y, , sa, sy, sc] of pieces) {
      const g = alongX ? box(sa, sy, sc) : box(sc, sy, sa);
      const m = new Mesh(g, frameMat);
      m.position.set(cx + (alongX ? a : 0), y, cz + (alongX ? 0 : a));
      m.castShadow = true;
      parent.add(m);
    }
    const glass = new Mesh(alongX ? new PlaneGeometry(width, h) : new PlaneGeometry(width, h).rotateY(Math.PI / 2), glassMat);
    glass.position.set(cx, SILL + h / 2, cz);
    parent.add(glass);

    // Curtains on the room side, gathered at both ends.
    const inside = alongX ? new Vector3(0, 0, cz > 0 ? -1 : 1) : new Vector3(cx > 0 ? -1 : 1, 0, 0);
    const room = roomAt(cx + inside.x * 0.5, cz + inside.z * 0.5);
    if (!room || !wall.exterior) return;
    const cloth = this.clipped(
      this.mat(`curtain:${room.id}`, () => toon(room.wainscot, null, { side: DoubleSide })),
      plane,
    );
    for (const side of [-1, 1]) {
      const g = curtainGeometry(0.42, WINDOW_TOP - 0.25 + 0.2);
      if (!alongX) g.rotateY(Math.PI / 2);
      const m = new Mesh(g, cloth);
      const along = side * (width / 2 + 0.05);
      m.position.set(
        cx + (alongX ? along : 0) + inside.x * 0.17,
        0.25,
        cz + (alongX ? 0 : along) + inside.z * 0.17,
      );
      m.castShadow = true;
      parent.add(m);
    }
    const rod = new Mesh(
      alongX ? box(width + 1.1, 0.05, 0.05) : box(0.05, 0.05, width + 1.1),
      this.clipped(this.mat("rod", () => toon("#6b4b36")), plane),
    );
    rod.position.set(cx + inside.x * 0.17, WINDOW_TOP + 0.2, cz + inside.z * 0.17);
    parent.add(rod);
  }

  private addDoorFrame(parent: Group, cx: number, cz: number, width: number, height: number, alongX: boolean, plane: Plane): void {
    const mat = this.clipped(this.mat("doorframe", () => toon("#f2e9da")), plane);
    const t = WALL_THICK + 0.08;
    const parts: [number, number, number, number][] = [
      [-width / 2 - 0.04, height / 2, 0.08, height],
      [width / 2 + 0.04, height / 2, 0.08, height],
      [0, height + 0.04, width + 0.16, 0.08],
    ];
    for (const [a, y, sa, sy] of parts) {
      const g = alongX ? box(sa, sy, t) : box(t, sy, sa);
      const m = new Mesh(g, mat);
      m.position.set(cx + (alongX ? a : 0), y, cz + (alongX ? 0 : a));
      parent.add(m);
    }
  }

  /**
   * Lowers the walls that stand between the camera and the rooms. Called
   * every frame; heights ease so walls slide rather than pop.
   */
  update(dt: number, camera: Vector3, target: Vector3, cutaway: boolean): void {
    const view = new Vector3(camera.x - target.x, 0, camera.z - target.z);
    if (view.lengthSq() < 1e-6) view.set(0, 0, 1);
    view.normalize();
    for (const v of this.views) {
      const facing = v.normal.dot(view);
      let low = false;
      if (cutaway) low = v.wall.exterior ? facing > 0.15 : Math.abs(facing) > 0.5;
      const goal = low ? LOW_WALL : WALL_HEIGHT + 0.01;
      const k = Math.min(1, dt * 7);
      v.height += (goal - v.height) * k;
      if (Math.abs(goal - v.height) < 0.002) v.height = goal;
      v.plane.constant = v.height;
      v.tall.visible = v.height > WINDOW_TOP - 0.05;
      v.cap.visible = v.height < SILL;
      v.cap.position.y = v.height;
    }
  }

  /** Nearest cutaway height for tests and debugging. */
  wallHeights(): number[] {
    return this.views.map((v) => v.height);
  }
}

/** A hanging curtain: a tall strip with soft vertical folds. */
function curtainGeometry(width: number, height: number): BufferGeometry {
  const g = new PlaneGeometry(width, height, 12, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, Math.sin((x / width) * Math.PI * 6) * 0.035);
  }
  g.translate(0, height / 2, 0);
  g.computeVertexNormals();
  return g;
}

