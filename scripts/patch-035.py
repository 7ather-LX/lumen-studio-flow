"""0.3.5：8 种尺寸 + 更高原始分辨率 + 侧边栏独立滚动。"""
from pathlib import Path

L = Path(r"F:\DSH WORKSPACE\lumen-flow")
APP = L / "app"

# ---------- 1) 8 种尺寸，分辨率整体上调 ----------
ap = APP / "renderer" / "app.js"
t = ap.read_text(encoding="utf-8")
old = '''  const ASPECTS = {
    "1:1": { width: 1024, height: 1024, label: "1024 × 1024" },
    "3:4": { width: 896, height: 1152, label: "896 × 1152" },
    "2:3": { width: 832, height: 1216, label: "832 × 1216" },
    "16:9": { width: 1344, height: 768, label: "1344 × 768" },
  };'''
new = '''  const ASPECTS = {
    "1:1": { width: 1280, height: 1280, label: "1280 × 1280" },
    "3:4": { width: 1152, height: 1536, label: "1152 × 1536" },
    "2:3": { width: 1024, height: 1536, label: "1024 × 1536" },
    "9:16": { width: 896, height: 1600, label: "896 × 1600" },
    "4:3": { width: 1536, height: 1152, label: "1536 × 1152" },
    "3:2": { width: 1536, height: 1024, label: "1536 × 1024" },
    "16:9": { width: 1600, height: 896, label: "1600 × 896" },
    "21:9": { width: 1792, height: 768, label: "1792 × 768" },
  };'''
assert old in t, "ASPECTS anchor missing"
t = t.replace(old, new, 1)
ap.write_text(t, encoding="utf-8")
print("aspects: 8 entries, higher res")

# ---------- 2) HTML：补 4 个尺寸按钮 ----------
hp = APP / "renderer" / "index.html"
ht = hp.read_text(encoding="utf-8")
old_btn = '''        <button class="aspect" data-aspect="16:9"><span class="aspect-shape wide"></span><strong>16:9</strong><small>场景</small></button>'''
if old_btn not in ht:
    idx = ht.find('data-aspect="16:9"')
    assert idx > 0, "16:9 button missing"
    line_start = ht.rfind("<button", 0, idx)
    line_end = ht.find("</button>", idx) + len("</button>")
    old_btn = ht[line_start:line_end]
new_btns = old_btn + '''
        <button class="aspect" data-aspect="9:16"><span class="aspect-shape phone"></span><strong>9:16</strong><small>竖屏</small></button>
        <button class="aspect" data-aspect="4:3"><span class="aspect-shape classic"></span><strong>4:3</strong><small>横图</small></button>
        <button class="aspect" data-aspect="3:2"><span class="aspect-shape photo"></span><strong>3:2</strong><small>照片</small></button>
        <button class="aspect" data-aspect="21:9"><span class="aspect-shape cinema"></span><strong>21:9</strong><small>宽银幕</small></button>'''
ht = ht.replace(old_btn, new_btns, 1)
ht = ht.replace('<span class="hint" id="sizeHint">896 × 1152</span>', '<span class="hint" id="sizeHint">1152 × 1536</span>', 1)
hp.write_text(ht, encoding="utf-8")
print("html: +4 aspect buttons")

# ---------- 3) CSS：尺寸网格自适应 + 新形状 + 侧边栏独立滚动 ----------
css_append = '''

/* ---------- 0.3.5：尺寸网格支持 8 种 ---------- */
.aspect-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-auto-rows: auto;
  gap: 10px;
}

.aspect-shape.phone { aspect-ratio: 9 / 16; }
.aspect-shape.classic { aspect-ratio: 4 / 3; }
.aspect-shape.photo { aspect-ratio: 3 / 2; }
.aspect-shape.cinema { aspect-ratio: 21 / 9; }

/* ---------- 0.3.5：侧边栏固定，主区独立滚动 ---------- */
html,
body {
  height: 100%;
  overflow: hidden;
}

.app-shell {
  height: 100vh;
  overflow: hidden;
}

.sidebar {
  position: static;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: thin;
}

.sidebar::-webkit-scrollbar {
  width: 8px;
}

.sidebar::-webkit-scrollbar-thumb {
  background: rgba(220, 255, 225, 0.14);
  border-radius: 4px;
}

.main {
  height: 100vh;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: thin;
}

.main::-webkit-scrollbar {
  width: 10px;
}

.main::-webkit-scrollbar-thumb {
  background: rgba(220, 255, 225, 0.16);
  border-radius: 5px;
}
'''

for name in ("styles.css", "styles-pro.css", "styles-lite.css"):
    p = APP / "renderer" / name
    if not p.exists():
        continue
    text = p.read_text(encoding="utf-8")
    if "0.3.5：侧边栏固定" in text:
        continue
    p.write_text(text + css_append, encoding="utf-8")
    print("css patched:", name)
