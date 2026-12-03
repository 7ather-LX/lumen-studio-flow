"""0.3.21：读图支持拖拽（拖进窗口即可）。"""
from pathlib import Path

APP = Path(r"F:\DSH WORKSPACE\lumen-flow\app")

# ---------- preload：拿到真实文件路径 ----------
pre = APP / "preload.cjs"
pt = pre.read_text(encoding="utf-8")
if "visionPathForFile" not in pt:
    if "webUtils" not in pt:
        pt = pt.replace('const { contextBridge, ipcRenderer } = require("electron");',
                        'const { contextBridge, ipcRenderer, webUtils } = require("electron");', 1)
    anchor = '  visionDescribe: (payload) => ipcRenderer.invoke("flow:vision:describe", payload),'
    assert anchor in pt, "preload anchor missing"
    pt = pt.replace(anchor, anchor + '''
  visionPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file) || "";
    } catch {
      return "";
    }
  },''', 1)
    pre.write_text(pt, encoding="utf-8")
    print("preload: webUtils pathForFile added")

# ---------- main：支持 dataUrl 兜底 ----------
main = APP / "main.cjs"
mt = main.read_text(encoding="utf-8")
if "visionTempFromDataUrl" not in mt:
    old = '''async function visionDescribe(payload) {
  const config = readConfig();
  const filePath = String(payload?.path || "");
  if (!filePath || !fs.existsSync(filePath)) throw new Error("找不到要识别的图片");'''
    new = '''async function visionTempFromDataUrl(dataUrl, name) {
  const match = String(dataUrl || "").match(/^data:image\\/(png|jpe?g|webp);base64,(.+)$/);
  if (!match) throw new Error("图片数据格式不对");
  const ext = match[1] === "jpeg" ? "jpg" : match[1];
  const safe = String(name || "dropped").replace(/[\\\\/:*?"<>|\\s]+/g, "-").slice(0, 40) || "dropped";
  const file = path.join(writableTempDir(), `vision-${Date.now()}-${safe}.${ext}`);
  await fsp.writeFile(file, Buffer.from(match[2], "base64"));
  return file;
}

async function visionDescribe(payload) {
  const config = readConfig();
  let filePath = String(payload?.path || "");
  if (!filePath && payload?.dataUrl) filePath = await visionTempFromDataUrl(payload.dataUrl, payload?.name);
  if (!filePath || !fs.existsSync(filePath)) throw new Error("找不到要识别的图片");'''
    assert old in mt, "visionDescribe anchor missing"
    mt = mt.replace(old, new, 1)
    main.write_text(mt, encoding="utf-8")
    print("main: dataUrl fallback added")
