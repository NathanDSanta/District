"""Cut the Quaternius Universal Animation Library down to the clips we use.

Input: the glTF + bin of UAL1 "Standard" (CC0). Output: one small GLB with the
skeleton nodes and the chosen animations only (no mesh, skin or materials).
The app retargets these clips onto each VRM character when it loads.

Usage: python3 -I tools/anims-pack.py <AnimationLibrary_Godot_Standard.gltf> <out.glb>
"""

import json
import os
import struct
import sys

# Source clip names. A_TPose is the reference pose for retargeting.
KEEP = [
    "A_TPose",
    "Idle_Loop",
    "Idle_Talking_Loop",
    "Walk_Loop",
    "Walk_Formal_Loop",
    "Jog_Fwd_Loop",
    "Sitting_Enter",
    "Sitting_Idle_Loop",
    "Sitting_Talking_Loop",
    "Sitting_Exit",
    "Dance_Loop",
    "Interact",
    "PickUp_Table",
    "Fixing_Kneeling",
    "Crouch_Idle_Loop",
]


def pad4(raw, fill=b"\0"):
    return raw + fill * ((4 - len(raw) % 4) % 4)


def main():
    src, dst = sys.argv[1], sys.argv[2]
    doc = json.load(open(src))
    folder = os.path.dirname(src)
    buffers = [open(os.path.join(folder, b["uri"]), "rb").read() for b in doc["buffers"]]

    by_name = {a["name"]: a for a in doc["animations"]}
    missing = [n for n in KEEP if n not in by_name]
    if missing:
        raise SystemExit(f"missing clips: {missing}")
    animations = [by_name[n] for n in KEEP]

    # Copy only the accessors the kept clips use, each into its own view.
    out, views, accessors, remap = bytearray(), [], [], {}

    def copy_accessor(index):
        if index in remap:
            return remap[index]
        acc = dict(doc["accessors"][index])
        view = doc["bufferViews"][acc.pop("bufferView")]
        if view.get("byteStride"):
            raise SystemExit("strided animation data is not supported")
        start = view.get("byteOffset", 0) + acc.pop("byteOffset", 0)
        comps = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[acc["type"]]
        if acc["componentType"] != 5126:
            raise SystemExit("only float animation data is supported")
        length = acc["count"] * comps * 4
        raw = buffers[view["buffer"]][start : start + length]
        out.extend(b"\0" * ((4 - len(out) % 4) % 4))
        views.append({"buffer": 0, "byteOffset": len(out), "byteLength": len(raw)})
        out.extend(raw)
        acc["bufferView"] = len(views) - 1
        accessors.append(acc)
        remap[index] = len(accessors) - 1
        return remap[index]

    for anim in animations:
        for sampler in anim["samplers"]:
            sampler["input"] = copy_accessor(sampler["input"])
            sampler["output"] = copy_accessor(sampler["output"])

    nodes = []
    for node in doc["nodes"]:
        node = {k: v for k, v in node.items() if k not in ("mesh", "skin")}
        nodes.append(node)

    result = {
        "asset": {"version": "2.0", "generator": "District anims-pack"},
        "scene": 0,
        "scenes": doc["scenes"],
        "nodes": nodes,
        "animations": animations,
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(out)}],
    }
    js = pad4(json.dumps(result, separators=(",", ":")).encode(), b" ")
    binary = pad4(bytes(out))
    with open(dst, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binary)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
        f.write(struct.pack("<II", len(binary), 0x004E4942) + binary)
    print(f"{len(animations)} clips, {len(binary) // 1024} KB")


if __name__ == "__main__":
    main()
