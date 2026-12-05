"""Makes assets/img/creature/neck_rope.webp from the approved neck texture (OFTR_assets_v1).

The texture is wrapped along the creature's neck when a head strikes (scene: creature.js). Changes to the art itself:
none. The script only prepares it for that use:
  - the lower 62 % of the texture (the smaller scales and the gold belly plates), so the scales stay large enough to
    read on a neck about one third of a cell wide;
  - 1024x512, a power-of-two size so it can repeat along the neck and use mipmaps on every WebGL device
    (creature.js keeps the original proportions when it maps the texture, so the scales are not squashed);
  - darker towards both long edges, so the flat strip reads as a round neck;
  - soft transparent edges instead of a hard cut.

    python3 frontend/tools/make_neck_rope.py
"""
import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "assets", "img", "creature", "neck_texture.webp")
OUT = os.path.join(HERE, "..", "assets", "img", "creature", "neck_rope.webp")


def smoothstep(edge0, edge1, x):
    t = np.clip((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def main():
    src = Image.open(SRC).convert("RGB")
    top = round(src.height * 0.38)
    img = src.crop((0, top, src.width, src.height)).resize((1024, 512), Image.LANCZOS)
    rgb = np.asarray(img).astype(np.float32)
    v = (np.arange(512, dtype=np.float32) + 0.5) / 512  # across the neck: 0 = back (scales), 1 = belly
    shade = 0.42 + 0.58 * np.sin(np.pi * v) ** 0.55
    alpha = smoothstep(0.0, 0.07, v) * smoothstep(0.0, 0.05, 1.0 - v)
    rgb *= shade[:, None, None]
    out = np.dstack([np.clip(rgb, 0, 255), np.repeat((alpha * 255)[:, None], 1024, axis=1)]).astype(np.uint8)
    Image.fromarray(out, "RGBA").save(OUT, "WEBP", quality=88, method=6)
    print(OUT, os.path.getsize(OUT), "bytes")


if __name__ == "__main__":
    main()
