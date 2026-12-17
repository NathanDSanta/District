/**
 * Sky dome, sun and ambient light, following the local time of day:
 * a bright anime sky by day, warm gold at sunset, deep blue at night.
 */
import {
  BackSide,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Scene,
} from "three";

interface Palette {
  top: string;
  horizon: string;
  sun: string;
  sunIntensity: number;
  sky: string;
  ground: string;
  hemi: number;
  fog: string;
}

/** Key moments of the day; colours blend between neighbours. Hours 0-24. */
export const KEYS: [number, Palette][] = [
  [0, { top: "#0d1838", horizon: "#2b3a6b", sun: "#8fa8ff", sunIntensity: 0.35, sky: "#56679e", ground: "#2a2433", hemi: 1.05, fog: "#24305a" }],
  [6, { top: "#6f88c9", horizon: "#f5b98f", sun: "#ffc48a", sunIntensity: 1.6, sky: "#c9d6f2", ground: "#8b7a6a", hemi: 1.3, fog: "#e9c4b0" }],
  [9, { top: "#4aa3f0", horizon: "#cfeaff", sun: "#fff3dc", sunIntensity: 2.6, sky: "#d9ecff", ground: "#a89c86", hemi: 1.55, fog: "#cfe6fb" }],
  [16, { top: "#3f97ea", horizon: "#d6ecff", sun: "#fff0d6", sunIntensity: 2.5, sky: "#d6eaff", ground: "#a89c86", hemi: 1.5, fog: "#d2e8fb" }],
  [18.5, { top: "#5b6fc0", horizon: "#ffb27a", sun: "#ffad6b", sunIntensity: 1.7, sky: "#f2c9b0", ground: "#8a6f62", hemi: 1.3, fog: "#f0b996" }],
  [20.5, { top: "#1b2550", horizon: "#4b4f86", sun: "#9aa8ff", sunIntensity: 0.45, sky: "#6a6fa6", ground: "#33283a", hemi: 1.1, fog: "#3a3d6e" }],
  [24, { top: "#0d1838", horizon: "#2b3a6b", sun: "#8fa8ff", sunIntensity: 0.35, sky: "#56679e", ground: "#2a2433", hemi: 1.05, fog: "#24305a" }],
];

/** Blends the palette for an hour of the day (0-24). */
export function paletteAt(hour: number): Palette {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++;
  const [h0, a] = KEYS[i];
  const [h1, b] = KEYS[i + 1];
  const t = (h - h0) / (h1 - h0);
  const mix = (x: string, y: string) => `#${new Color(x).lerp(new Color(y), t).getHexString()}`;
  const lerp = (x: number, y: number) => x + (y - x) * t;
  return {
    top: mix(a.top, b.top),
    horizon: mix(a.horizon, b.horizon),
    sun: mix(a.sun, b.sun),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity),
    sky: mix(a.sky, b.sky),
    ground: mix(a.ground, b.ground),
    hemi: lerp(a.hemi, b.hemi),
    fog: mix(a.fog, b.fog),
  };
}

/** How dark it is: 0 at midday, 1 at night. Drives lamps and window glow. */
export function nightness(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 7.5 && h <= 17.5) return 0;
  if (h >= 21 || h <= 5) return 1;
  if (h < 7.5) return 1 - (h - 5) / 2.5;
  return (h - 17.5) / 3.5;
}

export class Sky {
  readonly sun = new DirectionalLight("#ffffff", 2);
  readonly hemi = new HemisphereLight("#ffffff", "#888888", 1.4);
  private readonly dome: Mesh;
  private readonly material: ShaderMaterial;

  constructor(private readonly scene: Scene) {
    this.material = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new Color() },
        horizon: { value: new Color() },
        sunDir: { value: new Vector3(0, 1, 0) },
        sunColor: { value: new Color() },
        night: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = vec4(p.xy, p.w * 0.99999, p.w);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 top;
        uniform vec3 horizon;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        uniform float night;
        varying vec3 vDir;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(horizon, top, pow(h, 0.55));
          // Soft painted clouds: a few octaves of noise, thresholded.
          vec2 uv = d.xz / (d.y + 0.25) * 1.6;
          float n = noise(uv) * 0.55 + noise(uv * 2.1 + 3.0) * 0.3 + noise(uv * 4.3 + 7.0) * 0.15;
          float cloud = smoothstep(0.55, 0.75, n) * smoothstep(0.02, 0.25, d.y);
          vec3 cloudCol = mix(vec3(1.0), horizon, 0.35) * mix(1.0, 0.35, night);
          col = mix(col, cloudCol, cloud * 0.85);
          // Sun glow.
          float s = max(dot(d, normalize(sunDir)), 0.0);
          col += sunColor * (pow(s, 600.0) * 2.0 + pow(s, 12.0) * 0.18) * (1.0 - night * 0.7);
          // Stars at night.
          vec2 st = floor(d.xz / (d.y + 0.3) * 120.0);
          float star = step(0.9975, hash(st)) * night * smoothstep(0.1, 0.4, d.y);
          col += vec3(star);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.dome = new Mesh(new SphereGeometry(400, 32, 16), this.material);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1;
    scene.add(this.dome, this.sun, this.sun.target, this.hemi);
    scene.fog = new Fog("#cfe6fb", 60, 160);

    this.sun.castShadow = true;
    const cam = this.sun.shadow.camera;
    cam.left = -26;
    cam.right = 26;
    cam.top = 22;
    cam.bottom = -22;
    cam.near = 1;
    cam.far = 120;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
  }

  setShadowSize(size: number): void {
    if (this.sun.shadow.mapSize.x === size) return;
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
  }

  /** Sets colours and the sun for an hour of the day (0-24). */
  setHour(hour: number): void {
    const p = paletteAt(hour);
    const night = nightness(hour);
    this.material.uniforms.top.value.set(p.top);
    this.material.uniforms.horizon.value.set(p.horizon);
    this.material.uniforms.sunColor.value.set(p.sun);
    this.material.uniforms.night.value = night;
    // The sun swings from east to west; at night the "sun" is the moon,
    // high in the south, so rooms keep soft shadows.
    const day = Math.min(1, Math.max(0, (hour - 6) / 13));
    const angle = night > 0.5 ? Math.PI * 0.35 : Math.PI * (0.1 + day * 0.8);
    const dir = new Vector3(-Math.cos(angle) * 30, Math.sin(angle) * 32 + 12, 22).normalize();
    this.sun.position.copy(dir).multiplyScalar(60);
    this.sun.target.position.set(0, 0, 0);
    this.material.uniforms.sunDir.value.copy(dir);
    this.sun.color.set(p.sun);
    this.sun.intensity = p.sunIntensity;
    this.hemi.color.set(p.sky);
    this.hemi.groundColor.set(p.ground);
    this.hemi.intensity = p.hemi;
    (this.scene.fog as Fog).color.set(p.fog);
  }
}
