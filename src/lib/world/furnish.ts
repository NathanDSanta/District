/**
 * What is in each room, and the spots where people like to sit, stand,
 * dance or potter about. Positions are in metres (see layout.ts).
 *
 * Scales: KayKit pieces are chunky and about 1.5x real size, so they use
 * K; Kenney's furniture kit is about half size, so it uses KN.
 */
import type { Placement } from "./props";

const K = 0.68;
const KN = 1.8;

export type Activity = "sit" | "stand" | "use" | "dance" | "kneel" | "look" | "pickUp" | "crouch";

/** Why someone might pick a spot; used to match a person's mood. */
export type Tag = "cozy" | "focus" | "social" | "outside" | "play";

export interface Spot {
  id: string;
  x: number;
  z: number;
  /** Direction faced, degrees; 0 faces +z (south), 90 faces +x (east). */
  face: number;
  kind: Activity;
  /** Raise or lower the person (seat height differences). */
  y?: number;
  tags: Tag[];
  /** Where to stand before sitting, if not just in front of the seat. */
  approach?: { x: number; z: number };
}

const DEG = Math.PI / 180;

/**
 * A seat on a piece of furniture placed at (x, z) turned `rot`: `forward`
 * metres out from the centre towards its front, `side` metres to its right.
 */
function seat(id: string, x: number, z: number, rot: number, forward: number, side: number, y: number, tags: Tag[], kind: Activity = "sit"): Spot {
  const s = Math.sin(rot * DEG);
  const c = Math.cos(rot * DEG);
  return { id, x: x + s * forward - c * side, z: z + c * forward + s * side, face: rot, kind, y, tags };
}

const spot = (id: string, x: number, z: number, face: number, kind: Activity, tags: Tag[]): Spot => ({ id, x, z, face, kind, tags });

const k = (name: string) => `kaykit-furniture/${name}.gltf`;
const kr = (name: string) => `kaykit-restaurant/${name}.gltf`;
const kn = (name: string) => `kenney/${name}.glb`;

export const PLACEMENTS: Placement[] = [];
export const SPOTS: Spot[] = [];

function put(model: string, x: number, z: number, rot = 0, scale = K, extra: Partial<Placement> = {}): void {
  PLACEMENTS.push({ model, x, z, rot, scale, ...extra });
}
const deco = (model: string, x: number, z: number, y: number, rot = 0, scale = K) =>
  put(model, x, z, rot, scale, { y, blocks: false });
const rug = (model: string, x: number, z: number, rot = 0, scale = K) => put(model, x, z, rot, scale, { blocks: false });

// ---------------------------------------------------------------- Living room
// x 0..10, z -2..10. TV on the north wall, sofa facing it, fireplace east.
rug(k("rug_rectangle_stripes_A"), 3.6, 2.2, 0, 1.05);
put(k("couch_pillows"), 3.6, 3.7, 180);
SPOTS.push(
  seat("living-sofa-1", 3.6, 3.7, 180, 0.12, -0.55, -0.05, ["cozy", "social"]),
  seat("living-sofa-2", 3.6, 3.7, 180, 0.12, 0.0, -0.05, ["cozy", "social"]),
  seat("living-sofa-3", 3.6, 3.7, 180, 0.12, 0.55, -0.05, ["cozy", "social"]),
);
put(k("table_low"), 3.6, 1.9, 0, 0.6);
deco(k("book_set"), 3.2, 1.85, 0.34, 20, 0.45);
deco(kr("bowl_small"), 4.1, 1.95, 0.34, 0, 0.35);
put(k("armchair_pillows"), 1.15, 1.6, 90);
SPOTS.push(seat("living-armchair-w", 1.15, 1.6, 90, 0.12, 0, -0.05, ["cozy", "social"]));
put(k("armchair"), 6.1, 1.6, -90);
SPOTS.push(seat("living-armchair-e", 6.1, 1.6, -90, 0.12, 0, -0.05, ["cozy", "social"]));
put(k("cabinet_medium"), 3.6, -1.5, 0, 0.75);
deco(kn("kf-speakerSmall"), 2.75, -1.55, 0.75, 0, KN);
deco(kn("kf-speakerSmall"), 4.45, -1.55, 0.75, 0, KN);
put(k("lamp_standing"), 5.3, 3.9, 0, 0.6);
put(kn("kf-pottedPlant"), 0.5, -1.4, 0, KN);
put(kn("kf-pottedPlant"), 9.4, 9.4, 30, KN);
put(kn("kf-pottedPlant"), 0.5, 9.4, 70, KN);
put(k("cabinet_medium_decorated"), 7.8, 9.55, 180);
put(k("shelf_B_large_decorated"), 0.15, 8.0, 90, 0.6, { y: 1.35, blocks: false });
put(k("pictureframe_large_B"), 1.5, -1.88, 0, 0.6, { y: 1.75, blocks: false });
SPOTS.push(
  spot("living-window", 8.2, 9.0, 0, "look", ["social"]),
  spot("living-fire", 8.2, 0.9, 90, "stand", ["cozy"]),
  spot("living-rug-dance", 3.6, 0.3, 180, "dance", ["play", "social"]),
  spot("living-hall", 5.0, 7.0, 0, "stand", ["social"]),
);

// Christmas corner (December only; see furnishings below).
export const DECEMBER: Placement[] = [
  { model: kn("kh-tree-decorated"), x: 8.6, z: 7.4, rot: 0, scale: 1.0 },
  { model: kn("kh-present-a-cube"), x: 7.8, z: 7.0, rot: 15, scale: 0.7 },
  { model: kn("kh-present-b-round"), x: 9.2, z: 6.7, rot: 0, scale: 0.7 },
  { model: kn("kh-present-a-rectangle"), x: 8.1, z: 8.2, rot: -20, scale: 0.7 },
  { model: kn("kh-wreath"), x: 5, z: 10.16, rot: 0, scale: 0.9, y: 1.45, blocks: false },
  { model: kn("kh-snowman-hat"), x: 9, z: 14.5, rot: -20, scale: 1.3 },
];

// ---------------------------------------------------------------- Dining room
// x -7..0, z -2..10. Long table, pendant lights, sideboard.
rug(k("rug_oval_B"), -3.5, 5.4, 90, 0.95);
put(k("table_medium_long"), -3.5, 5.4, 90, 0.7);
for (const [i, dz] of [-0.55, 0.55].entries()) {
  put(k("chair_A_wood"), -4.55, 5.4 + dz, 90);
  put(k("chair_A_wood"), -2.45, 5.4 + dz, -90);
  SPOTS.push(
    seat(`dining-w${i}`, -4.55, 5.4 + dz, 90, 0.08, 0, 0, ["social"]),
    seat(`dining-e${i}`, -2.45, 5.4 + dz, -90, 0.08, 0, 0, ["social"]),
  );
}
put(k("chair_B_wood"), -3.5, 7.0, 180);
SPOTS.push(seat("dining-head", -3.5, 7.0, 180, 0.08, 0, 0, ["social"]));
deco(kr("plate"), -4.0, 4.85, 0.7, 0, 0.35);
deco(kr("plate"), -3.0, 5.95, 0.7, 0, 0.35);
deco(kr("food_dinner"), -3.5, 5.4, 0.7, 0, 0.4);
deco(kr("jar_C_small"), -3.4, 4.7, 0.7, 0, 0.35);
put(k("cabinet_medium_decorated"), -3.5, 9.55, 180);
put(k("cabinet_small_decorated"), -6.55, 8.4, 90);
put(kn("kf-pottedPlant"), -0.5, 9.4, 0, KN);
put(kn("kf-pottedPlant"), -6.4, -1.4, 0, KN);
put(k("pictureframe_large_A"), -0.12, 8.2, -90, 0.6, { y: 1.75, blocks: false });
SPOTS.push(spot("dining-window", -3.5, 9.0, 0, "look", ["social"]));

// ---------------------------------------------------------------- Kitchen
// x -16..-7, z -2..10. Counters along the west wall, island with stools.
const counterX = -15.42;
const run: [string, number][] = [
  ["fridge_A_decorated", -1.0],
  ["kitchencounter_straight_A", 0.45],
  ["kitchencounter_sink", 1.5],
  ["kitchencounter_straight_B", 2.55],
  ["stove_multi_decorated", 3.6],
  ["kitchencounter_straight_decorated", 4.65],
  ["kitchencounter_straight_A_backsplash", 5.7],
  ["kitchencounter_straight_B", 6.75],
];
for (const [name, z] of run) put(kr(name), counterX, z, 90, name.startsWith("fridge") ? 0.62 : 0.52);
put(kr("extractorhood"), -15.6, 3.6, 90, 0.52, { y: 1.45, blocks: false });
SPOTS.push(
  spot("kitchen-sink", -14.4, 1.5, -90, "use", ["focus"]),
  spot("kitchen-stove", -14.4, 3.6, -90, "use", ["focus"]),
  spot("kitchen-fridge", -14.3, -1.0, -90, "pickUp", ["focus"]),
  spot("kitchen-counter", -14.4, 5.7, -90, "use", ["social"]),
);
put(kr("kitchentable_A_large"), -11.3, 3.4, 90, 0.52);
deco(kr("cuttingboard"), -11.3, 3.0, 0.52, 90, 0.4);
deco(kr("crate_tomatoes"), -11.4, 4.0, 0.52, 0, 0.25);
for (const [i, dz] of [-0.6, 0, 0.6].entries()) {
  put(kr("chair_stool"), -10.25, 3.4 + dz, -90, 0.55);
  SPOTS.push(seat(`kitchen-stool-${i}`, -10.25, 3.4 + dz, -90, -0.05, 0, 0.05, ["social"]));
}
put(kr("table_round_A"), -10.8, 8.0, 0, 0.42);
put(kr("chair_A"), -11.75, 8.0, 90, 0.6);
put(kr("chair_B"), -9.85, 8.0, -90, 0.6);
SPOTS.push(
  seat("kitchen-nook-w", -11.75, 8.0, 90, 0.08, 0, 0, ["cozy", "social"]),
  seat("kitchen-nook-e", -9.85, 8.0, -90, 0.08, 0, 0, ["cozy", "social"]),
);
deco(kr("stew_bowl"), -10.8, 8.0, 0.42, 0, 0.4);
put(kn("kf-pottedPlant"), -7.5, 9.4, 0, KN);
put(kn("kf-trashcan"), -15.5, 8.2, 90, 1.4);
put(kr("crate_potatoes"), -8.0, -1.25, 0, 0.32);
put(kr("crate_onions"), -8.75, -1.25, 0, 0.32);
put(kr("shelf_papertowel_decorated"), -11.5, 9.85, 180, 0.5, { y: 1.9, blocks: false });

// ---------------------------------------------------------------- Bathroom
// x -8..-4, z -10..-2. Bath and vanity are hand-built (see world.ts).
rug(kn("kf-rugRound"), -6.0, -6.2, 0, 1.6);
put(kr("towelrail"), -7.85, -5.0, 90, 0.5, { y: 0.9, blocks: false });
put(kn("kf-plantSmall2"), -7.6, -2.6, 0, 3.0);
put(kn("kf-pottedPlant"), -7.55, -9.5, 0, KN);
SPOTS.push({ id: "bath-mirror", x: -5.1, z: -5.5, face: 90, kind: "look", tags: ["focus"] });

// ---------------------------------------------------------------- Bedroom
// x -16..-8, z -10..-2. Double bed against the north wall.
rug(k("rug_oval_A"), -12.0, -6.6, 0, 0.9);
put(k("bed_double_A"), -12.0, -8.75, 0, 0.66);
deco(kn("kf-bear"), -11.5, -9.3, 0.5, 20, KN);
put(k("cabinet_small_decorated"), -13.55, -9.55, 0, 0.5);
put(k("cabinet_small_decorated"), -10.45, -9.55, 0, 0.5);
deco(k("lamp_table"), -13.55, -9.55, 0.5, 0, 0.32);
SPOTS.push(
  seat("bed-edge-1", -12.0, -8.75, 0, 0.85, -0.4, -0.02, ["cozy"]),
  seat("bed-edge-2", -12.0, -8.75, 0, 0.85, 0.4, -0.02, ["cozy"]),
);
put(k("cabinet_medium_decorated"), -8.6, -6.2, -90);
put(kn("kf-coatRackStanding"), -15.4, -2.6, 0, KN);
put(k("armchair_pillows"), -14.9, -4.5, 60, 0.6);
SPOTS.push(seat("bedroom-armchair", -14.9, -4.5, 60, 0.1, 0, -0.08, ["cozy"]));
put(kn("kf-pottedPlant"), -9.0, -9.4, 0, KN);
put(k("pictureframe_medium"), -12.0, -9.88, 0, 0.7, { y: 1.75, blocks: false });
SPOTS.push(spot("bedroom-window", -15.0, -7.5, -90, "look", ["cozy"]));

// ---------------------------------------------------------------- Library
// x -4..4, z -10..-2. Bookcases, reading chairs, a study desk.
for (const z of [-8.9, -7.2, -5.5]) put(kn("kf-bookcaseClosedWide"), -3.62, z, 90, KN);
put(kn("kf-bookcaseOpen"), -2.35, -9.62, 0, KN);
put(kn("kf-bookcaseOpen"), 2.35, -9.62, 0, KN);
put(kn("kf-bookcaseClosedWide"), 3.2, -2.42, 180, KN);
SPOTS.push(
  spot("library-books-1", -2.75, -8.0, -90, "look", ["focus"]),
  spot("library-books-2", -2.75, -5.8, -90, "pickUp", ["focus"]),
);
rug(k("rug_rectangle_B"), 0.6, -5.6, 90, 0.85);
put(k("armchair_pillows"), -0.2, -4.6, 160, 0.6);
put(k("armchair_pillows"), 1.6, -4.6, -160, 0.6);
put(k("table_small"), 0.7, -5.2, 0, 0.5);
deco(k("book_set"), 0.7, -5.2, 0.5, 30, 0.4);
SPOTS.push(
  seat("library-chair-1", -0.2, -4.6, 160, 0.1, 0, -0.08, ["cozy", "focus"]),
  seat("library-chair-2", 1.6, -4.6, -160, 0.1, 0, -0.08, ["cozy", "focus"]),
);
put(k("lamp_standing"), 2.6, -5.0, 0, 0.6);
put(kn("kf-desk"), 0.0, -9.5, 0, KN);
deco(kn("kf-laptop"), 0.0, -9.55, 0.68, 0, KN);
deco(kn("kf-lampRoundTable"), 0.55, -9.6, 0.68, 0, KN);
put(kn("kf-chairDesk"), 0.0, -8.75, 180, KN);
SPOTS.push(seat("library-desk", 0.0, -8.75, 180, 0.05, 0, -0.04, ["focus"]));
put(kn("kf-pottedPlant"), 3.5, -9.4, 0, KN);
put(kn("kf-pottedPlant"), -3.4, -2.6, 0, KN);

// ---------------------------------------------------------------- Studio
// x 4..10, z -10..-2. Piano, easel, speakers and an open dance floor.
rug(k("rug_rectangle_stripes_B"), 7.0, -5.6, 0, 0.9);
put(kn("kf-speaker"), 4.5, -9.5, 0, KN);
put(kn("kf-speaker"), 9.5, -9.5, 0, KN);
put(k("cabinet_small"), 8.6, -9.55, 0, 0.6);
deco(kn("kf-radio"), 8.6, -9.55, 0.6, 0, KN);
put(k("shelf_B_small_decorated"), 9.88, -7.5, -90, 0.6, { y: 1.4, blocks: false });
put(kn("kf-pottedPlant"), 4.5, -2.6, 0, KN);
SPOTS.push(
  spot("studio-dance-1", 6.4, -5.8, 0, "dance", ["play", "social"]),
  spot("studio-dance-2", 7.6, -5.2, 0, "dance", ["play", "social"]),
  spot("studio-easel", 8.55, -4.2, 90, "use", ["focus", "play"]),
  spot("studio-floor", 6.0, -3.4, 180, "kneel", ["play"]),
);
put(k("pillow_A"), 5.4, -3.1, 20, 1.0, { blocks: false });
put(k("pillow_B"), 6.6, -3.0, -15, 1.0, { blocks: false });

// ---------------------------------------------------------------- Game room
// x 10..16, z -10..-2. Two desks with screens, sofa facing a big TV, arcade.
for (const [i, x] of [11.7, 14.2].entries()) {
  put(kn("kf-desk"), x, -9.5, 0, KN);
  deco(kn("kf-computerScreen"), x, -9.6, 0.68, 0, KN);
  deco(kn("kf-computerKeyboard"), x, -9.25, 0.68, 0, KN);
  put(kn("kf-chairDesk"), x, -8.7, 180, KN);
  SPOTS.push(seat(`games-desk-${i}`, x, -8.7, 180, 0.05, 0, -0.04, ["focus", "play"]));
}
rug(k("rug_rectangle_A"), 13.3, -5.3, 90, 0.8);
put(k("couch_pillows"), 12.2, -5.3, 90, 0.62);
SPOTS.push(
  seat("games-sofa-1", 12.2, -5.3, 90, 0.12, -0.45, -0.06, ["play", "social"]),
  seat("games-sofa-2", 12.2, -5.3, 90, 0.12, 0.45, -0.06, ["play", "social"]),
);
put(k("table_low"), 13.6, -5.3, 90, 0.45);
put(k("cabinet_medium"), 15.6, -5.3, -90, 0.6);
// The piano bench is sat on facing the keys, so it is entered from the side.
SPOTS.push({ id: "studio-piano", x: 5.58, z: -7.0, face: -90, kind: "sit", y: 0.04, tags: ["play", "focus"], approach: { x: 5.65, z: -6.35 } });
SPOTS.push(spot("games-arcade", 14.8, -3.0, 90, "use", ["play"]));
put(kn("kf-pottedPlant"), 10.6, -2.6, 0, KN);

// ---------------------------------------------------------------- Sunroom
// x 10..16, z -2..10. Plants, lounge chairs, a tea table.
put(kn("kf-loungeChairRelax"), 12.0, 7.6, 160, KN);
put(kn("kf-loungeChairRelax"), 14.4, 7.6, -160, KN);
SPOTS.push(
  seat("sun-lounge-1", 12.0, 7.6, 160, 0.15, 0, -0.1, ["cozy", "outside"]),
  seat("sun-lounge-2", 14.4, 7.6, -160, 0.15, 0, -0.1, ["cozy", "outside"]),
);
put(kr("table_round_A_small_decorated"), 13.2, 6.0, 0, 0.42);
put(kr("chair_A"), 13.2, 4.95, 0, 0.6);
SPOTS.push(seat("sun-tea", 13.2, 4.95, 0, 0.08, 0, 0, ["social"]));
put(k("cactus_medium_A"), 15.5, -1.5, 0, 0.7);
put(k("cactus_medium_B"), 15.5, 2.2, 30, 0.7);
put(k("cactus_small_A"), 11.0, 9.5, 0, 0.7);
for (const [x, z, r] of [[10.6, -1.4, 0], [15.5, 9.4, 40], [15.5, 0.4, 80], [10.7, 9.4, 10]] as const) put(kn("kf-pottedPlant"), x, z, r, KN * 1.15);
put(kn("kn-pot_large"), 15.3, 5.2, 0, 2.2);
SPOTS.push(
  spot("sun-plants", 14.6, 5.2, 90, "kneel", ["outside", "cozy"]),
  spot("sun-window", 15.0, 3.0, 90, "look", ["outside"]),
);

// ---------------------------------------------------------------- Garden
// South of the house: trees, hedges and flower beds are hand-built (see
// world.ts); here are the bench and the spots to visit.
put(kg("kg-bench"), 1.2, 14.3, 90, 1.6);
SPOTS.push(seat("garden-bench", 1.2, 14.3, 90, 0.1, 0, -0.04, ["outside", "cozy"]));
SPOTS.push(
  spot("garden-pond", -5.8, 13.25, 0, "crouch", ["outside"]),
  spot("garden-path", 5.6, 15.5, 180, "look", ["outside"]),
);

function kg(name: string): string {
  return `kenney/${name}.glb`;
}
