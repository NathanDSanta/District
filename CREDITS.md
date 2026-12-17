# Credits

District is built on free assets made by generous people. Every file listed
here may be shared, changed and used commercially under its licence. When an
asset is added, it gets a line here in the same change; a test
(`src/lib/world/assets.test.ts`) fails if an asset folder has no entry.

## Characters: `public/assets/characters`

Anime-style 3D characters from the **VRoid Project** (pixiv Inc.), collected on
OpenGameArt as [VroidStudio CC0 models](https://opengameart.org/content/vroid-studio-cc0-models).
Textures were resized and re-encoded (WebP) by `tools/vrm-pack.py`; the models
and their licence data are otherwise unchanged. Colourways are applied at run
time by a shader, not by editing the files.

| File | Character | Licence written in the file |
| --- | --- | --- |
| `base-female.vrm` | Base_Female | CC0 |
| `base-male.vrm` | Base_Male | CC0 |
| `hana.vrm` | HairSample_Female | CC0 |
| `haru.vrm` | HairSample_Male | CC0 |
| `shibu-dark.vrm` | AvatarSample_D | CC0 |
| `bibi.vrm` | Bibi (ビビ) | VRoid Hub licence: redistribution, modification and commercial use allowed; credit not required |
| `fumiriya.vrm` | Sakurada Fumiriya (桜田 史利矢) | same VRoid Hub licence |
| `shibu.vrm` | Sendagaya Shibu (千駄ヶ谷渋) | same VRoid Hub licence |
| `shino.vrm` | Sendagaya Shino (千駄ヶ谷篠) | same VRoid Hub licence |
| `victoria.vrm` | Victoria Rubin (ヴィクトリア・ルービン) | same VRoid Hub licence |
| `vita.vrm` | Vita (ヴィータ) | same VRoid Hub licence |

The VRoid Hub licence terms are linked inside each file (`otherLicenseUrl`):
everyone may use them, with corporate and personal commercial use, modification
and redistribution allowed, and no credit required. We credit them anyway.

## Animations: `public/assets/anims`

`ual.glb` holds 15 clips from **Universal Animation Library** (Standard) by
[Quaternius](https://quaternius.com), CC0, taken from the
[glTF mirror by J-Ponzo](https://github.com/J-Ponzo/gltf-universal-animation-library).
`tools/anims-pack.py` keeps only the clips District uses and drops the
preview meshes. They are retargeted onto the VRoid skeletons at run time.

## Furniture: `public/assets/kaykit-furniture`, `public/assets/kaykit-restaurant`

**KayKit: Furniture Bits** and **KayKit: Restaurant Bits** by
[Kay Lousberg](https://www.kaylousberg.com), CC0. The original licence files
are kept next to the models. Colours are toon-shaded at run time.

## Small props: `public/assets/kenney`

By [Kenney](https://kenney.nl), CC0. File names start with a prefix for the kit:

| Prefix | Kit |
| --- | --- |
| `kf-` | [Furniture Kit](https://kenney.nl/assets/furniture-kit) |
| `kh-` | [Holiday Kit](https://kenney.nl/assets/holiday-kit) |
| `kn-` | [Nature Kit](https://kenney.nl/assets/nature-kit) |
| `kg-` | [Graveyard Kit](https://kenney.nl/assets/graveyard-kit) |

## Made for District

The house, walls, windows, curtains, sky, trees, bushes, hedges, television,
fireplace, piano, easel, arcade machine, bathtub, pendant lamps, pond, clock,
icons and all procedural textures are drawn in code in this repository
(MIT, like the rest of the code).

## Code libraries

[three.js](https://threejs.org) (MIT), [@pixiv/three-vrm](https://github.com/pixiv/three-vrm) (MIT),
[Svelte](https://svelte.dev) (MIT), [Tauri](https://tauri.app) (MIT/Apache-2.0),
[Twilight](https://twilight.rs) (ISC) and their dependencies.
