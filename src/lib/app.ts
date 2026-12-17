/**
 * Starts the 3D house and wires it to a Discord source. The Svelte UI talks
 * to this object only.
 */
import { Vector3 } from "three";
import { Stage } from "./engine/stage";
import { qualityFrom, type Quality } from "./engine/quality";
import { World } from "./world/world";
import { Sky } from "./world/sky";
import { CharacterLoader, loadMotionLibrary } from "./characters/loader";
import { People } from "./people/people";
import { LocalLooks } from "./people/looks";
import type { DiscordEvent, Member } from "./discord/types";

export type CameraMode = "house" | "follow";

export class HouseApp {
  readonly stage: Stage;
  readonly world: World;
  readonly sky: Sky;
  people!: People;
  cutaway = true;
  /** Fixed hour for screenshots and the demo; null follows the clock. */
  hourOverride: number | null = null;
  private following: string | null = null;
  private hourTimer = 0;

  constructor(
    host: HTMLElement,
    private readonly assets: string,
  ) {
    this.stage = new Stage(host);
    this.world = new World(assets);
    this.stage.scene.add(this.world.group);
    this.sky = new Sky(this.stage.scene);
  }

  async load(onProgress: (text: string) => void = () => {}): Promise<void> {
    onProgress("Building the house");
    await this.world.load();
    onProgress("Teaching everyone to walk");
    const motion = await loadMotionLibrary(`${this.assets}anims/ual.glb`);
    const loader = new CharacterLoader(`${this.assets}characters/`);
    this.people = new People(
      this.stage.scene,
      this.world,
      loader,
      motion,
      new LocalLooks(),
      () => this.stage.camera.position,
    );
    this.applyHour();
    this.stage.onFrame((dt) => {
      this.hourTimer -= dt;
      if (this.hourTimer <= 0) this.applyHour();
      this.world.update(dt, this.stage.camera.position, this.stage.controls.target, this.cutaway);
      this.people.update(dt);
    });
    this.stage.start();
  }

  hour(): number {
    if (this.hourOverride !== null) return this.hourOverride;
    const now = new Date();
    return now.getHours() + now.getMinutes() / 60;
  }

  private applyHour(): void {
    this.hourTimer = 30;
    const h = this.hour();
    this.sky.setHour(h);
    this.world.setHour(h);
  }

  setHour(hour: number | null): void {
    this.hourOverride = hour;
    this.applyHour();
  }

  setQuality(id: string): Quality {
    const q = qualityFrom(id);
    this.stage.setQuality(q);
    this.sky.setShadowSize(q.shadows || 1024);
    return q;
  }

  handle(event: DiscordEvent): void {
    switch (event.type) {
      case "snapshot":
        this.people.setAll(event.members);
        break;
      case "member":
        this.people.upsert(event.member);
        break;
      case "memberRemoved":
        this.people.remove(event.id);
        if (this.following === event.id) this.follow(null);
        break;
      case "presence":
        this.people.setStatus(event.id, event.status);
        break;
      case "message":
        this.people.message(event.message);
        break;
      default:
        break;
    }
  }

  /** Keeps the camera on one person, or back on the house with null. */
  follow(id: string | null): void {
    this.following = id;
    if (!id) {
      this.stage.follow = null;
      return;
    }
    const start = this.people.positionOf(id);
    if (start) {
      // Swing in close, keeping the current viewing angle.
      const dir = new Vector3().subVectors(this.stage.camera.position, this.stage.controls.target).normalize();
      this.stage.camera.position.copy(start).addScaledVector(dir, 7);
    }
    this.stage.follow = () => this.people.positionOf(id);
  }

  members(): Member[] {
    return this.people.members();
  }
}
