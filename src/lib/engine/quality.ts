/** Graphics presets. "High" is the default; the others help on laptops or while gaming. */

export interface Quality {
  id: "high" | "balanced" | "low";
  label: string;
  /** Sun shadow map size in pixels; 0 turns shadows off. */
  shadows: number;
  bloom: boolean;
  /** Highest device pixel ratio to render at. */
  pixelRatio: number;
  fps: number;
}

export const QUALITY: Record<Quality["id"], Quality> = {
  high: { id: "high", label: "High", shadows: 4096, bloom: true, pixelRatio: 2, fps: 60 },
  balanced: { id: "balanced", label: "Balanced", shadows: 2048, bloom: true, pixelRatio: 1.25, fps: 45 },
  low: { id: "low", label: "Low", shadows: 1024, bloom: false, pixelRatio: 1, fps: 30 },
};

export function qualityFrom(id: string | null | undefined): Quality {
  return id && id in QUALITY ? QUALITY[id as Quality["id"]] : QUALITY.high;
}
