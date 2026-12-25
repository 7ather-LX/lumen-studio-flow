#!/usr/bin/env python
"""高清化后保纹理：classic 用于二次元细线/网点；photo 用于真实现实系的水渍/湿皮肤。

用法：python preserve-texture.py <ai.png> <source> <out.png> [strength] [classic|photo]
strength 0..2，默认 1.0；0 表示不处理。
classic：把原图 Lanczos 高频（原图 - 高斯模糊）加回 AI，适合渔网/网点/赛璐璐线稿。
photo：真实模拟系列走自然照片级保纹理——只恢复原图亮度域的微对比，限制暗边，
       保留 AI 的几何细节并与原图低频混合，再以很轻的亮度域 USM 收尾；不做强线稿锐化。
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

    mode = sys.argv[5].strip().lower() if len(sys.argv) > 5 else "classic"
    strength = max(0.0, min(2.0, strength))
    ai = Image.open(ai_path).convert("RGB")
    src = Image.open(src_path).convert("RGB")
    if strength <= 0:
        ai.save(out_path)
        print(json.dumps({"ok": True, "strength": 0}))
        return 0

    if mode == "photo":
        try:
            from scipy.ndimage import gaussian_filter
        except Exception as exc:  # noqa: BLE001
            print(json.dumps({"ok": False, "reason": f"missing scipy: {exc}"}))
            return 0
        a = np.asarray(ai, dtype=np.float32)
        lz_img = src.resize(ai.size, Image.LANCZOS)
        lz = np.asarray(lz_img, dtype=np.float32)
        # 1) AI 几何/锐度 + 原图的自然低频/颜色。真实系不让 AI 的结果一家独大。
        base = a * 0.65 + lz * 0.35
        lum_w = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
        lum_lz = np.sum(lz * lum_w, axis=2)
        # 2) 只在亮度域恢复原图的微小细节。亮斑（水珠/湿润高光）正常加强；
        #    暗边只少量回落，避免旧算法把细小高光勾成深色"墨线"。
        detail = lum_lz - gaussian_filter(lum_lz, sigma=1.25, mode="reflect")
        micro = np.clip(detail, 0.0, 9.0) + np.clip(detail, -9.0, 0.0) * 0.45
        result = base + (micro * (1.1 * strength))[..., None]
        # 3) 极轻的亮度域 USM 收尾；限幅、不加粗黑边，不做全图 EDGE_ENHANCE_MORE。
        y = np.sum(result * lum_w, axis=2)
        fine = y - gaussian_filter(y, sigma=1.3, mode="reflect")
        result += (np.clip(fine, -5.0, 5.0) * (0.12 * min(1.5, strength)))[..., None]
        Image.fromarray(np.clip(result, 0, 255).round().astype(np.uint8)).save(out_path)
        print(json.dumps({"ok": True, "mode": "photo", "strength": strength, "aiWeight": 0.65, "sourceWeight": 0.35, "detailSigma": 1.25, "negativeScale": 0.45, "finishUsm": round(0.12 * min(1.5, strength), 3), "size": ai.size}))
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
    print(json.dumps({"ok": True, "mode": "classic", "strength": strength, "radius": round(radius, 2), "size": ai.size}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
