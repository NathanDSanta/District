/**
 * Puts the whole place together: house, furniture, hand-built pieces,
 * garden, lights, and the walkable grid people find their way on.
 */
import { Group, Mesh, PlaneGeometry, type Material, type PointLight, type Vector3 } from "three";
import { House } from "./house";
import { Props, type Footprint } from "./props";
import { DECEMBER, PLACEMENTS, SPOTS, type Spot } from "./furnish";
import * as decor from "./decor";
import * as foliage from "./foliage";
import { grassTexture, toon } from "./materials";
import { NavGrid } from "../nav/grid";
import { CLEARANCE, NAV_BOUNDS, blockWalls } from "../nav/house-nav";
import { nightness } from "./sky";
import { pickApproach } from "../nav/brain";

export class World {
  readonly group = new Group();
  readonly house = new House();
  readonly props: Props;
  readonly nav = new NavGrid(NAV_BOUNDS, 0.2);
  // Copies, so working out approach points never changes the shared list.
  readonly spots: Spot[] = SPOTS.map((s) => ({ ...s }));
  private readonly lamps: { light: PointLight; power: number }[] = [];
  private readonly glow: Material[] = [];

  constructor(assetsUrl: string) {
    this.props = new Props(assetsUrl);
    this.group.add(this.house.group, this.props.group);
    this.addGround();
  }

  async load(today = new Date()): Promise<void> {
    const list = [...PLACEMENTS];
    if (today.getMonth() === 11) list.push(...DECEMBER);
    await this.props.placeAll(list);
    const footprints: Footprint[] = [...this.props.footprints];
    for (const d of this.handBuilt()) {
      this.group.add(d.object);
      if (d.footprint) footprints.push(d.footprint);
      for (const l of d.lamps) this.lamps.push({ light: l, power: (l.userData.power as number | undefined) ?? 2.2 });
      this.glow.push(...d.glow);
    }
    for (const f of this.garden()) {
      this.group.add(f.object);
      if (f.footprint) footprints.push(f.footprint);
    }
    this.buildNav(footprints);
    this.resolveApproaches();
  }

  private garden(): foliage.FoliagePiece[] {
    const out: foliage.FoliagePiece[] = [];
    const trees: [number, number, number, number][] = [
      [-12, 15.6, 1.5, 0], [14.5, 15.8, 1.55, 4], [-18.6, 11, 1.7, 1], [19, 12.5, 1.5, 2],
      [-19.5, -3, 1.8, 0], [19.6, -6, 1.7, 1], [-10, -13.2, 1.6, 3], [8, -13.6, 1.7, 0],
      [0, -13.4, 1.4, 4], [-19, -12, 1.5, 2], [19, -12.5, 1.6, 0], [-17.5, 17.2, 1.3, 1],
      [18.2, 17.5, 1.3, 0], [-19.8, 4, 1.4, 2], [20, 3.5, 1.5, 3],
    ];
    trees.forEach(([x, z, s, p], i) => out.push(foliage.tree(x, z, s, 11 + i * 7, p)));
    const beds: [number, string | null][] = [
      [-14.5, "#ff9ec0"], [-12, null], [-9.5, "#fff07a"], [-6.5, null], [-2.5, "#b9a0ff"],
      [0.8, "#ff9ec0"], [2.6, null], [7.4, null], [9.2, "#fff07a"], [12, "#ff9ec0"], [14.5, null],
    ];
    beds.forEach(([x, flower], i) => out.push(foliage.bush(x, 11.0, 1.05 + (i % 3) * 0.12, 5 + i * 3, flower)));
    out.push(foliage.hedge(-18, 18.2, 3.9, 18.2, 3), foliage.hedge(6.1, 18.2, 18, 18.2, 4));
    out.push(foliage.hedge(-20.3, 12, -20.3, 18, 5), foliage.hedge(20.3, 12, 20.3, 18, 6));
    out.push(foliage.steppingStones(5, 10.5, 5, 18.4, 9));
    out.push(foliage.lawnPatches(2, 26, { x0: -22, z0: -15, x1: 22, z1: 19 }));
    for (const [x, z, fl] of [[-1.5, 16.2, "#ffd36e"], [10.5, 16.4, "#ff9ec0"], [-15, 14, "#b9a0ff"]] as const) {
      out.push(foliage.bush(x, z, 0.9, Math.round(x * 13), fl));
    }
    // A bush in the sunroom's big pot.
    const potted = foliage.bush(15.3, 5.2, 1.0, 77, "#ffffff");
    potted.object.position.y = 0.35;
    potted.footprint = null;
    out.push(potted);
    return out;
  }

  private handBuilt(): decor.Decor[] {
    const glowLight = (x: number, y: number, z: number, power = 2.2) => {
      const d = decor.pendant(x, z, y);
      d.object.visible = true;
      // Only the light; the lamp itself is a model.
      d.object.children.slice(0, 3).forEach((c) => (c.visible = false));
      d.lamps.forEach((l) => (l.userData.power = power));
      return d;
    };
    return [
      decor.fireplace(9.65, 0.6, -90),
      decor.television(3.6, -1.86, 0, 1.7, 1.0),
      decor.clock(2.4, 2.25, 9.88, 180),
      decor.pendant(-3.5, 5.0, 2.05),
      decor.pendant(-3.5, 5.9, 2.05),
      decor.pendant(-11.3, 3.4, 2.15),
      glowLight(5.3, 1.6, 3.9),
      glowLight(2.6, 1.5, -5.0),
      glowLight(-13.55, 1.0, -9.4, 1.4),
      decor.piano(4.8, -7.0, 90),
      decor.easel(9.3, -4.2, -90),
      decor.television(15.88, -5.3, -90, 2.0, 0.9),
      decor.arcade(15.55, -3.0, -90),
      decor.arcade(15.55, -9.4, -90, "#6fb7ff"),
      decor.bathtub(-6.0, -9.45, 0),
      decor.vanity(-4.45, -5.5, -90),
      decor.pendant(-6.0, -6.0, 2.2),
      decor.pendant(13.2, 6.0, 2.3, "#fff1c9"),
      decor.pond(-5.8, 14.9, 1.3),
      decor.clock(-15.88, 2.3, 4.0, 90),
    ];
  }

  private addGround(): void {
    const tex = grassTexture();
    tex.repeat.set(30, 26);
    const ground = new Mesh(new PlaneGeometry(90, 78).rotateX(-Math.PI / 2), toon("#ffffff", tex));
    ground.position.set(0, -0.02, 2);
    ground.receiveShadow = true;
    ground.name = "ground";
    this.group.add(ground);
  }

  /** Gives each seat a free place to step onto it from, now that furniture is known. */
  private resolveApproaches(): void {
    for (const s of this.spots) {
      if (s.kind !== "sit" || s.approach) continue;
      const p = pickApproach(s, (q) => {
        const near = this.nav.nearestFree(q, 4);
        return near ? Math.hypot(near.x - q.x, near.z - q.z) : Infinity;
      });
      if (p) s.approach = p;
      else console.warn(`No free place to sit down on ${s.id}`);
    }
  }

  private buildNav(footprints: Footprint[]): void {
    blockWalls(this.nav);
    for (const f of footprints) this.nav.blockRect(f, CLEARANCE * 0.8);
  }


  /** Lamps and screens come on as it gets dark. */
  setHour(hour: number): void {
    const n = nightness(hour);
    for (const { light, power } of this.lamps) {
      // A little light by day keeps rooms warm; full glow at night.
      light.intensity = power * (0.15 + n * 0.85);
      light.visible = light.intensity > 0.05;
    }
  }

  update(dt: number, camera: Vector3, target: Vector3, cutaway: boolean): void {
    this.house.update(dt, camera, target, cutaway);
  }
}
