"""Shrink VRoid VRM files for the app.

VRoid exports 2048 px PNG textures, which makes each model 14-21 MB. The app
shows characters at most a few hundred pixels tall, so 1024 px is plenty.
This rewrites only the images inside the GLB (resized, saved as WebP, which
three.js decodes from the image's MIME type); every other part of the
file (meshes, skin, spring bones, expressions, MToon settings) is copied as is.

Usage: python3 -I tools/vrm-pack.py <input.vrm> <output.vrm> [max_px]
"""

import io
import json
import struct
import sys

from PIL import Image

GLB_MAGIC = 0x46546C67
CHUNK_JSON = 0x4E4F534A
CHUNK_BIN = 0x004E4942


def read_glb(path):
    data = open(path, "rb").read()
    magic, version, _length = struct.unpack_from("<III", data, 0)
    if magic != GLB_MAGIC or version != 2:
        raise ValueError(f"{path} is not a glTF 2 binary")
    offset, doc, binary = 12, None, b""
    while offset < len(data):
        size, kind = struct.unpack_from("<II", data, offset)
        chunk = data[offset + 8 : offset + 8 + size]
        if kind == CHUNK_JSON:
            doc = json.loads(chunk)
        elif kind == CHUNK_BIN:
            binary = chunk
        offset += 8 + size
    return doc, binary


def pad4(raw, fill=b"\0"):
    return raw + fill * ((4 - len(raw) % 4) % 4)


def write_glb(path, doc, binary):
    js = pad4(json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode(), b" ")
    binary = pad4(binary)
    total = 12 + 8 + len(js) + 8 + len(binary)
    with open(path, "wb") as out:
        out.write(struct.pack("<III", GLB_MAGIC, 2, total))
        out.write(struct.pack("<II", len(js), CHUNK_JSON) + js)
        out.write(struct.pack("<II", len(binary), CHUNK_BIN) + binary)


def shrink(raw, max_px, is_thumb):
    """Return (bytes, mime). Large textures become WebP, which keeps alpha."""
    img = Image.open(io.BytesIO(raw))
    limit = 256 if is_thumb else max_px
    if max(img.size) > limit:
        scale = limit / max(img.size)
        size = (max(1, round(img.width * scale)), max(1, round(img.height * scale)))
        img = img.resize(size, Image.LANCZOS)
    if max(img.size) <= 64:
        return raw, "image/png"  # tiny lookup textures: keep them exact
    buf = io.BytesIO()
    # Full-quality alpha keeps hair and eyelash cut-outs crisp.
    img.save(buf, "WEBP", quality=92, alpha_quality=100, method=6)
    return buf.getvalue(), "image/webp"


def main():
    src, dst = sys.argv[1], sys.argv[2]
    max_px = int(sys.argv[3]) if len(sys.argv) > 3 else 1024
    doc, binary = read_glb(src)
    if len(doc.get("buffers", [])) != 1:
        raise ValueError("expected exactly one buffer")
    thumb = doc.get("extensions", {}).get("VRM", {}).get("meta", {}).get("texture", -1)
    thumb_images = set()
    if thumb is not None and thumb >= 0:
        thumb_images.add(doc["textures"][thumb]["source"])

    replaced = {}
    for index, image in enumerate(doc.get("images", [])):
        view = doc["bufferViews"][image["bufferView"]]
        start = view.get("byteOffset", 0)
        raw = binary[start : start + view["byteLength"]]
        replaced[image["bufferView"]], image["mimeType"] = shrink(raw, max_px, index in thumb_images)

    # Rebuild the binary chunk view by view, keeping 4-byte alignment.
    out = bytearray()
    for index, view in enumerate(doc["bufferViews"]):
        start = view.get("byteOffset", 0)
        raw = replaced.get(index, binary[start : start + view["byteLength"]])
        out += b"\0" * ((4 - len(out) % 4) % 4)
        view["byteOffset"] = len(out)
        view["byteLength"] = len(raw)
        out += raw
    doc["buffers"][0]["byteLength"] = len(out)
    write_glb(dst, doc, bytes(out))
    print(f"{src}: {len(binary) // 1024} KB -> {len(out) // 1024} KB")


if __name__ == "__main__":
    main()
