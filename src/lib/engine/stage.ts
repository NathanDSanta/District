/**
 * The renderer, camera and post-processing, plus the frame loop.
 *
 * The loop stops while the window is hidden and can cap the frame rate, so
 * the app stays light in the background next to Discord and games.
 */
import {
  ACESFilmicToneMapping,
  HalfFloatType,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Timer,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { QUALITY, type Quality } from "./quality";

/**
 * Replaces broken pixels (NaN or infinite, which some drivers produce on
 * rare edge cases in skin shading) before bloom. Bloom blurs across the
 * screen, so a single bad pixel would otherwise spread into a black blot.
 */
const SANITIZE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      bool bad = any(isnan(c)) || any(isinf(c));
      gl_FragColor = bad ? vec4(0.0, 0.0, 0.0, 1.0) : min(c, vec4(32.0));
    }`,
};

export type FrameFn = (dt: number, elapsed: number) => void;

export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(38, 1, 0.1, 500);
  readonly renderer: WebGLRenderer;
  readonly labels = new CSS2DRenderer();
  readonly controls: OrbitControls;
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly timer = new Timer();
  private readonly frames: FrameFn[] = [];
  private running = false;
  private raf = 0;
  private quality: Quality = QUALITY.high;
  private lastFrame = 0;
  /** Where the camera eases its target to (a followed person, or null). */
  follow: (() => Vector3 | null) | null = null;
  /** Set by resetView: the camera glides back to the whole-house view. */
  private homing: { position: Vector3; target: Vector3 } | null = null;
  private static readonly HOME = { position: new Vector3(6, 22, 30), target: new Vector3(0, 0, 1) };

  constructor(private readonly host: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.localClippingEnabled = true;
    host.appendChild(this.renderer.domElement);

    this.labels.domElement.className = "labels";
    host.appendChild(this.labels.domElement);

    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new ShaderPass(SANITIZE));
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0.12, 0.5, 0.97);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.camera.position.copy(Stage.HOME.position);
    this.controls = new OrbitControls(this.camera, this.labels.domElement);
    this.controls.target.copy(Stage.HOME.target);
    // Any drag by the user cancels a running glide home.
    this.controls.addEventListener("start", () => (this.homing = null));
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 48;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = 1.2;
    this.controls.screenSpacePanning = false;
    this.controls.update();

    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    document.addEventListener("visibilitychange", () => this.onVisibility());
    this.timer.connect(document);
  }

  setQuality(q: Quality): void {
    this.quality = q;
    this.renderer.shadowMap.enabled = q.shadows > 0;
    this.bloom.enabled = q.bloom;
    this.resize();
  }

  get qualitySettings(): Quality {
    return this.quality;
  }

  /** Glides the camera back to the view that shows the whole house. */
  resetView(): void {
    this.follow = null;
    this.homing = { position: Stage.HOME.position.clone(), target: Stage.HOME.target.clone() };
  }

  onFrame(fn: FrameFn): void {
    this.frames.push(fn);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.timer.reset();
    const tick = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(tick);
      const minGap = 1000 / this.quality.fps - 2;
      if (now - this.lastFrame < minGap) return;
      this.lastFrame = now;
      this.timer.update(now);
      // Clamp long gaps (after a stall) so people don't teleport.
      const dt = Math.min(this.timer.getDelta(), 0.1);
      this.renderOnce(dt, this.timer.getElapsed());
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Runs one frame: game logic, then drawing. Exposed for screenshots. */
  renderOnce(dt: number, elapsed: number): void {
    for (const f of this.frames) f(dt, elapsed);
    const focus = this.follow?.();
    if (focus) {
      const t = this.controls.target;
      const step = new Vector3().subVectors(focus, t).multiplyScalar(Math.min(1, dt * 3));
      t.add(step);
      this.camera.position.add(step);
    } else if (this.homing) {
      const k = Math.min(1, dt * 4);
      this.controls.target.lerp(this.homing.target, k);
      this.camera.position.lerp(this.homing.position, k);
      if (this.camera.position.distanceTo(this.homing.position) < 0.05) this.homing = null;
    }
    this.clampTarget();
    this.controls.update(dt);
    this.composer.render(dt);
    this.labels.render(this.scene, this.camera);
  }

  /** Keeps the camera looking at the house and garden, never at the void. */
  private clampTarget(): void {
    const t = this.controls.target;
    const before = t.clone();
    t.x = Math.max(-20, Math.min(20, t.x));
    t.z = Math.max(-13, Math.min(17, t.z));
    t.y = Math.max(0, Math.min(2, t.y));
    this.camera.position.add(t.clone().sub(before));
  }

  private onVisibility(): void {
    if (document.hidden) this.stop();
    else this.start();
  }

  private resize(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.labels.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}
