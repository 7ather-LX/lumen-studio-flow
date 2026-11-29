"""0.3.12：侧边栏整块可滚动，滚动条常驻可见，不再依赖缩放凑高度。"""
from pathlib import Path

APP = Path(r"F:\DSH WORKSPACE\lumen-flow\app")

css = """

/* ---------- 0.3.12：侧边栏可滚动 ---------- */
.sidebar {
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-gutter: stable;
  overscroll-behavior: contain;
}

/* 导航区不再单独滚动，整块侧栏一个滚动容器 */
.sidebar .nav {
  flex: 0 0 auto;
  min-height: 0;
  overflow: visible;
  padding-right: 0;
}

/* 常驻细滚动条 */
.sidebar::-webkit-scrollbar {
  width: 9px;
}

.sidebar::-webkit-scrollbar-track {
  background: transparent;
}

.sidebar::-webkit-scrollbar-thumb {
  background: rgba(220, 255, 225, 0.18);
  border-radius: 5px;
  border: 2px solid transparent;
  background-clip: padding-box;
}

.sidebar:hover::-webkit-scrollbar-thumb {
  background: rgba(220, 255, 225, 0.3);
  background-clip: padding-box;
}

/* 滚动到底时 footer 不被裁 */
.sidebar-footer {
  padding-bottom: 4px;
}
"""

for name in ("styles.css", "styles-pro.css", "styles-lite.css"):
    p = APP / "renderer" / name
    if not p.exists():
        continue
    text = p.read_text(encoding="utf-8")
    if "0.3.12：侧边栏可滚动" in text:
        continue
    p.write_text(text + css, encoding="utf-8")
    print("css patched:", name)
