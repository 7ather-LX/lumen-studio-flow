"""0.3.17：启动画面（露米 + 全息看板，带动效）。"""
from pathlib import Path

APP = Path(r"F:\DSH WORKSPACE\lumen-flow\app")
main = APP / "main.cjs"
t = main.read_text(encoding="utf-8")

# 1) 主窗口先隐藏，等启动画面结束再显示
old_win = '''function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 1040,
    minHeight: 700,
    backgroundColor: "#090b0a",
    title: "Lumen Studio Flow",
    autoHideMenuBar: true,'''
new_win = '''let splashWindow = null;

function createSplash() {
  splashWindow = new BrowserWindow({
    width: 960,
    height: 540,
    frame: false,
    resizable: false,
    movable: true,
    show: true,
    center: true,
    skipTaskbar: true,
    backgroundColor: "#06080a",
    title: "Lumen Studio Flow",
    icon: path.join(__dirname, "renderer", "icon.png"),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  splashWindow.loadFile(path.join(__dirname, "splash.html"));
  splashWindow.webContents.on("did-finish-load", () => {
    try { splashWindow.webContents.executeJavaScript(`window.setVersion(${JSON.stringify(app.getVersion())})`); } catch {}
  });
  splashWindow.on("closed", () => {
    splashWindow = null;
  });
  return splashWindow;
}

function closeSplash() {
  if (!splashWindow) return;
  const target = splashWindow;
  splashWindow = null;
  try {
    target.webContents.executeJavaScript("window.finish()");
  } catch {}
  setTimeout(() => {
    try { if (!target.isDestroyed()) target.destroy(); } catch {}
  }, 520);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 1040,
    minHeight: 700,
    backgroundColor: "#090b0a",
    title: "Lumen Studio Flow",
    show: false,
    autoHideMenuBar: true,'''
assert old_win in t, "window anchor missing"
t = t.replace(old_win, new_win, 1)

# 2) 主窗口就绪后关掉启动画面
old_load = '''  mainWindow.loadFile(path.join(__dirname, "renderer", "index.html"));
  mainWindow.on("closed", () => {
    mainWindow = null;
  });'''
new_load = '''  mainWindow.loadFile(path.join(__dirname, "renderer", "index.html"));
  const splashStartedAt = Date.now();
  mainWindow.once("ready-to-show", () => {
    const elapsed = Date.now() - splashStartedAt;
    const wait = Math.max(0, 1500 - elapsed);
    setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      mainWindow.show();
      mainWindow.focus();
      closeSplash();
    }, wait);
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });'''
assert old_load in t, "load anchor missing"
t = t.replace(old_load, new_load, 1)

# 3) whenReady 先开启动画面
old_ready = '''app.whenReady().then(() => {
  ensureDirs();
  createWindow();'''
new_ready = '''app.whenReady().then(() => {
  ensureDirs();
  createSplash();
  createWindow();'''
assert old_ready in t, "ready anchor missing"
t = t.replace(old_ready, new_ready, 1)
main.write_text(t, encoding="utf-8")
print("splash wired into main.cjs")
