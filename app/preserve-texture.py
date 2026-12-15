#!/usr/bin/env python
"""高清化后把原图的细纹理（渔网、网点、发丝）搬回 AI 结果。

用法：python preserve-texture.py <ai.png> <source> <out.png> [strength]
strength 0..2，默认 1.0；0 表示不处理。
原理：把原图 Lanczos 放大后提取高频（原图 - 高斯模糊），再叠加到 AI 结果上。
"""
import json
import sys
from pathlib import Path


def main():
    if len(sys.argv) < 4:
        print(json.dumps({"ok": False, "reason": "usage: preserve-texture.py <ai> <source> <out> [strength]"}))
        return 0
    ai_path, src_path, out_path = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
    strength = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
    if not ai_path.exists() or not src_path.exists():
        print(json.dumps({"ok": False, "reason": "not found"}))
        return 0
    try:
        import numpy as np
        from PIL import Image, ImageFilter
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"ok": False, "reason": f"missing deps: {exc}"}))
        return 0

    ai = Image.open(ai_path).convert("RGB")
    src = Image.open(src_path).convert("RGB")
    if strength <= 0:
        ai.save(out_path)
        print(json.dumps({"ok": True, "strength": 0}))
        return 0

    # 原图按 AI 结果尺寸做 Lanczos 放大
    lz = src.resize(ai.size, Image.LANCZOS)
    radius = max(1.0, min(2.0, ai.width / 1800))
    blur = lz.filter(ImageFilter.GaussianBlur(radius))
    a = np.asarray(ai, dtype=np.float32)
    l = np.asarray(lz, dtype=np.float32)
    b = np.asarray(blur, dtype=np.float32)
    # 只取细高频：限制单像素幅度，避免强边缘产生描边/光晕
    detail = np.clip(l - b, -12.0, 12.0)
    result = np.clip(a + detail * strength, 0, 255).astype(np.uint8)
    Image.fromarray(result).save(out_path)
    print(json.dumps({"ok": True, "strength": strength, "radius": round(radius, 2), "size": ai.size}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
