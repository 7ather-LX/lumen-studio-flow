"""0.3.18：启动画面区分首次启动（部署提示）与常规快速启动。"""
from pathlib import Path

APP = Path(r"F:\DSH WORKSPACE\lumen-flow\app")
main = APP / "main.cjs"
t = main.read_text(encoding="utf-8")

# 1) 首次启动判定 + 传参
old = '''function createSplash() {
  splashWindow = new BrowserWindow({'''
new = '''function firstLaunchMarker() {
  return path.join(dataRoot(), ".first-launch-done");
}

function isFirstLaunch() {
  try {
    return !fs.existsSync(firstLaunchMarker());
  } catch {
    return false;
  }
}

function markLaunched() {
  try {
    fs.writeFileSync(firstLaunchMarker(), new Date().toISOString(), "utf8");
  } catch {}
}

function createSplash(first = false) {
  splashWindow = new BrowserWindow({'''
assert old in t
t = t.replace(old, new, 1)

old_load = '''  splashWindow.loadFile(path.join(__dirname, "splash.html"));
  splashWindow.webContents.on("did-finish-load", () => {
    try { splashWindow.webContents.executeJavaScript(`window.setVersion(${JSON.stringify(app.getVersion())})`); } catch {}
  });'''
new_load = '''  splashWindow.loadFile(path.join(__dirname, "splash.html"), {
    query: { first: first ? "1" : "0" },
  });
  splashWindow.webContents.on("did-finish-load", () => {
    try {
      splashWindow.webContents.executeJavaScript(
        `window.setVersion(${JSON.stringify(app.getVersion())}); window.setFirst(${first ? "true" : "false"});`,
      );
    } catch {}
  });'''
assert old_load in t
t = t.replace(old_load, new_load, 1)

# 2) 首次启动停留更久
old_timing = '''  const splashStartedAt = Date.now();
  mainWindow.once("ready-to-show", () => {
    const elapsed = Date.now() - splashStartedAt;
    const wait = Math.max(0, 1500 - elapsed);'''
new_timing = '''  const splashStartedAt = Date.now();
  mainWindow.once("ready-to-show", () => {
    const elapsed = Date.now() - splashStartedAt;
    const minVisible = isFirstLaunch() ? 3000 : 1000;
    const wait = Math.max(0, minVisible - elapsed);'''
assert old_timing in t
t = t.replace(old_timing, new_timing, 1)

# 3) whenReady 判定并打标记
old_ready = '''  ensureDirs();
  createSplash();
  createWindow();'''
new_ready = '''  ensureDirs();
  const first = isFirstLaunch();
  createSplash(first);
  if (first) markLaunched();
  createWindow();'''
assert old_ready in t
t = t.replace(old_ready, new_ready, 1)
main.write_text(t, encoding="utf-8")
print("main.cjs first-run wired")

# 4) splash.html：首次启动提示与更慢的进度
html = APP / "splash.html"
h = html.read_text(encoding="utf-8")
old_css = '''      body.done .stage { animation: fade 0.32s ease forwards; }'''
new_css = '''      .first-note {
        position: absolute;
        left: 54px;
        bottom: 128px;
        max-width: 520px;
        padding: 10px 14px;
        border-left: 2px solid var(--lime);
        background: rgba(214, 255, 121, 0.06);
        border-radius: 0 8px 8px 0;
        font-size: 12px;
        line-height: 1.7;
        color: #cfe0cf;
        display: none;
        animation: rise 0.9s ease 0.6s both;
      }
      .first-note b {
        color: var(--lime);
        font-weight: 600;
      }
      body.first .first-note { display: block; }
      body.done .stage { animation: fade 0.32s ease forwards; }'''
assert old_css in h
h = h.replace(old_css, new_css, 1)

old_html = '''      <div class="version" id="version">v0.0.0</div>'''
new_html = '''      <div class="first-note" id="firstNote">
        <b>首次启动</b>　正在部署运行引擎与模型，这一步会下载几 GB 文件，
        视网络情况需要几分钟。窗口关闭后进度会中断，请耐心等待完成。
      </div>

      <div class="version" id="version">v0.0.0</div>'''
assert old_html in h
h = h.replace(old_html, new_html, 1)

old_js = '''      window.setVersion = (v) => {'''
new_js = '''      let firstRun = false;
      let barTick = 0;

      window.setFirst = (flag) => {
        firstRun = Boolean(flag);
        document.body.classList.toggle("first", firstRun);
        if (firstRun) {
          tipEl.textContent = "首次启动 · 正在部署引擎";
          tips.length = 0;
          tips.push("检查运行环境", "准备 ComfyUI 引擎", "下载画图模型", "配置工作目录", "即将就绪");
          i = 0;
        }
      };

      window.setVersion = (v) => {'''
assert old_js in h
h = h.replace(old_js, new_js, 1)

old_bar = '''      const barTimer = setInterval(() => {
        progress = Math.min(94, progress + (progress < 55 ? 7 : 3));
        bar.style.width = `${progress}%`;
      }, 130);'''
new_bar = '''      const barTimer = setInterval(() => {
        barTick += 1;
        if (firstRun) {
          progress = Math.min(90, progress + (progress < 60 ? 2 : 1));
          if (barTick % 9 === 0 && i < tips.length - 1) {
            i += 1;
            tipEl.textContent = tips[i];
          }
        } else {
          progress = Math.min(94, progress + (progress < 55 ? 7 : 3));
        }
        bar.style.width = `${progress}%`;
      }, 130);'''
assert old_bar in h
h = h.replace(old_bar, new_bar, 1)

old_finish = '''        bar.style.width = "100%";
        tipEl.textContent = "准备完成";'''
new_finish = '''        bar.style.width = "100%";
        tipEl.textContent = firstRun ? "首次部署完成" : "准备完成";'''
assert old_finish in h
h = h.replace(old_finish, new_finish, 1)

html.write_text(h, encoding="utf-8")
print("splash.html first-run variant ready")
