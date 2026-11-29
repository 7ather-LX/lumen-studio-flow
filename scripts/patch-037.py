"""0.3.7：小窗侧栏不再被截断 —— 导航区内部滚动，底部状态常驻，矮窗口自动压缩。"""
from pathlib import Path

APP = Path(r"F:\DSH WORKSPACE\lumen-flow\app")

css = '''

/* ---------- 0.3.7：侧栏小窗适配 ---------- */
.sidebar {
  padding-bottom: 10px;
}

.sidebar .nav {
  flex: 1 1 auto;
  min-height: 96px;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 2px;
  scrollbar-width: thin;
}

.sidebar .nav::-webkit-scrollbar {
  width: 6px;
}

.sidebar .nav::-webkit-scrollbar-thumb {
  background: rgba(220, 255, 225, 0.14);
  border-radius: 3px;
}

.sidebar-section,
.sidebar-footer {
  flex: 0 0 auto;
}

/* 矮窗口：整体压缩，保证 ENGINE / MODEL 可见 */
@media (max-height: 900px) {
  .sidebar {
    padding: 14px 14px 8px;
    gap: 12px;
  }

  .brand {
    gap: 8px;
    padding: 0 4px;
  }

  .brand-mark {
    width: 28px;
    height: 28px;
    border-radius: 8px;
  }

  .brand strong {
    font-size: 14px;
  }

  .brand small {
    font-size: 8px;
  }

  .nav {
    gap: 2px;
  }

  .nav-item {
    padding: 7px 10px;
    gap: 8px;
    font-size: 13px;
  }

  .sidebar-section {
    gap: 6px;
  }

  .engine-card,
  .model-card {
    padding: 8px 10px;
  }

  .engine-card p,
  .model-card > span {
    font-size: 10px;
  }

  .sidebar-footer {
    padding: 0 2px;
  }
}

@media (max-height: 760px) {
  .model-card {
    display: none;
  }

  .nav-item {
    padding: 6px 9px;
  }
}
'''

for name in ("styles.css", "styles-pro.css", "styles-lite.css"):
    p = APP / "renderer" / name
    if not p.exists():
        continue
    text = p.read_text(encoding="utf-8")
    if "0.3.7：侧栏小窗适配" in text:
        continue
    p.write_text(text + css, encoding="utf-8")
    print("css patched:", name)
