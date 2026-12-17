/**
 * Recolours a character's hair or clothes in the shader, so every outfit
 * colour shares the same textures and costs no extra memory.
 */
import type { Material, ShaderMaterial } from "three";

/** Hue rotation in YIQ space: cheap, and keeps brightness. */
const HUE_GLSL = /* glsl */ `
uniform float districtHue;
uniform float districtSat;
vec3 districtShift( vec3 c ) {
  if ( districtHue == 0.0 && districtSat == 1.0 ) return c;
  const mat3 toYIQ = mat3( 0.299, 0.595716, 0.211456, 0.587, -0.274453, -0.522591, 0.114, -0.321263, 0.311135 );
  const mat3 toRGB = mat3( 1.0, 1.0, 1.0, 0.9563, -0.2721, -1.1070, 0.6210, -0.6474, 1.7046 );
  vec3 yiq = toYIQ * c;
  float s = sin( districtHue ), k = cos( districtHue );
  yiq.yz = mat2( k, s, -s, k ) * yiq.yz * districtSat;
  return max( toRGB * yiq, vec3( 0.0 ) );
}
`;

const LIT = "material.diffuseColor = diffuseColor.rgb;";
const SHADE = "material.shadingShift = shadingShiftFactor;";
const COMMON = "#include <common>";

export function isMToon(m: Material): m is ShaderMaterial {
  return (m as { isMToonMaterial?: boolean }).isMToonMaterial === true;
}

/**
 * Adds the hue uniforms to an MToon material. Returns false (and leaves the
 * material untouched) if three-vrm's shader no longer has the lines we hook,
 * so a library update can never break the characters, only their tints.
 */
export function addHueShift(m: ShaderMaterial, hueRadians: number, saturation = 1): boolean {
  const src = m.fragmentShader;
  if (!src.includes(LIT) || !src.includes(SHADE) || !src.includes(COMMON)) return false;
  if (!src.includes("districtShift")) {
    m.fragmentShader = src
      .replace(COMMON, `${COMMON}\n${HUE_GLSL}`)
      .replace(LIT, "material.diffuseColor = districtShift( diffuseColor.rgb );")
      .replace(SHADE, `material.shadeColor = districtShift( material.shadeColor );\n  ${SHADE}`);
    m.uniforms.districtHue = { value: 0 };
    m.uniforms.districtSat = { value: 1 };
    m.needsUpdate = true;
  }
  m.uniforms.districtHue.value = hueRadians;
  m.uniforms.districtSat.value = saturation;
  return true;
}

/** Which part of a VRoid model a material belongs to, from its name. */
export function materialPart(name: string): "hair" | "cloth" | "skin" | "face" | "eye" | "other" {
  const n = name.toUpperCase();
  // Eyebrows follow the hair colour.
  if (n.includes("_HAIR") || n.includes("FACEBROW")) return "hair";
  if (n.includes("_CLOTH")) return "cloth";
  if (n.includes("_SKIN")) return "skin";
  if (n.includes("_FACE")) return "face";
  if (n.includes("_EYE")) return "eye";
  return "other";
}
