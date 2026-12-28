#!/usr/bin/env python
"""Style-owned finish for outputs whose name requires a hard visual invariant.

Usage: python style-finish.py <in> <out> <mode>
monochrome: true neutral gray RGB (no residual color cast) for manga-black-white / lineart.
"""
import json
import sys
from pathlib import Path


def monochrome(image):
    from PIL import ImageEnhance, ImageOps
    gray = ImageOps.grayscale(image)
    gray = ImageOps.autocontrast(gray, cutoff=0.2)
    gray = ImageEnhance.Contrast(gray).enhance(1.06)
    return gray.convert("RGB")


def main():
    if len(sys.argv) < 4:
        print(json.dumps({"ok": False, "reason": "usage: style-finish.py <in> <out> <mode>"}))
        return 0
    src, dst, mode = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3].lower()
    if not src.exists():
        print(json.dumps({"ok": False, "reason": "input missing"}))
        return 0
    try:
        from PIL import Image
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"ok": False, "reason": f"missing PIL: {exc}"}))
        return 0
    try:
        with Image.open(src) as image:
            image.load()
            if mode == "monochrome":
                result = monochrome(image.convert("RGB"))
            else:
                print(json.dumps({"ok": False, "reason": f"unknown mode: {mode}"}))
                return 0
        dst.parent.mkdir(parents=True, exist_ok=True)
        result.save(dst, format="PNG", optimize=True)
        print(json.dumps({"ok": True, "mode": mode, "width": result.width, "height": result.height}))
        return 0
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"ok": False, "reason": str(exc)}))
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
