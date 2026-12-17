/**
 * The soft circle under someone's feet that shows their Discord status.
 * Kept subtle: a thin ring with a faint glow that breathes slowly.
 */
import { AdditiveBlending, Color, Mesh, PlaneGeometry, ShaderMaterial } from "three";
import type { Status } from "../discord/types";

export const STATUS_COLOR: Record<Status, string> = {
  online: "#4ade80",
  idle: "#fbbf24",
  dnd: "#f87171",
  offline: "#94a3b8",
};

const geometry = new PlaneGeometry(0.95, 0.95);
geometry.rotateX(-Math.PI / 2);

export class StatusRing {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;
  private t = Math.random() * 10;

  constructor() {
    this.material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        color: { value: new Color(STATUS_COLOR.online) },
        strength: { value: 0.32 },
        time: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 color;
        uniform float strength;
        uniform float time;
        varying vec2 vUv;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          float ring = smoothstep(0.82, 0.87, r) * (1.0 - smoothstep(0.90, 0.95, r));
          float glow = smoothstep(0.45, 0.88, r) * (1.0 - smoothstep(0.88, 1.0, r)) * 0.25;
          float breathe = 0.85 + 0.15 * sin(time * 1.6);
          float a = (ring + glow) * strength * breathe;
          gl_FragColor = vec4(color, a);
        }`,
    });
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.position.y = 0.015;
    this.mesh.renderOrder = 2;
    this.mesh.name = "status-ring";
  }

  setStatus(status: Status): void {
    this.material.uniforms.color.value.set(STATUS_COLOR[status]);
    // Offline people get the faintest ring of all.
    this.material.uniforms.strength.value = status === "offline" ? 0.15 : 0.32;
  }

  update(dt: number): void {
    this.t += dt;
    this.material.uniforms.time.value = this.t;
  }

  dispose(): void {
    this.material.dispose();
  }
}
