"""0.3.20：读图写词（Florence-2 + WD14 插件，本地识别图片内容）。"""
from pathlib import Path

APP = Path(r"F:\DSH WORKSPACE\lumen-flow\app")
main = APP / "main.cjs"
t = main.read_text(encoding="utf-8")

# ---------- main.cjs：识图流水线 ----------
anchor = 'ipcMain.handle("flow:version", () => app.getVersion());'
assert anchor in t, "version handler anchor missing"
block = '''async function comfyObjectInfo(config) {
  return comfyFetch(config.comfyUrl, "/object_info", {}, 30000);
}

function comfyOutputDir(config) {
  try {
    const dir = resolveComfyDir(config);
    if (dir) return path.join(dir, "output");
  } catch {}
  return "";
}

async function visionUpload(config, filePath) {
  const buffer = await fsp.readFile(filePath);
  const form = new FormData();
  form.append("image", new Blob([buffer], { type: "image/png" }), path.basename(filePath));
  form.append("overwrite", "true");
  const response = await comfyFetch(config.comfyUrl, "/upload/image", { method: "POST", body: form }, 60000);
  return response?.name || path.basename(filePath);
}

async function visionDescribe(payload) {
  const config = readConfig();
  const filePath = String(payload?.path || "");
  if (!filePath || !fs.existsSync(filePath)) throw new Error("找不到要识别的图片");
  const hint = String(payload?.hint || "").trim();
  await ensureComfyReady(config);

  const info = await comfyObjectInfo(config);
  const hasFlorence = Object.prototype.hasOwnProperty.call(info, "Florence2Run");
  const hasWd14 = Object.prototype.hasOwnProperty.call(info, "WD14Tagger|pysssss");
  const hasSaveText = Object.prototype.hasOwnProperty.call(info, "SaveText|pysssss");
  if (!hasFlorence || !hasWd14 || !hasSaveText) {
    throw new Error("读图插件未安装：需要 ComfyUI-Florence2、ComfyUI-WD14-Tagger、ComfyUI-Custom-Scripts");
  }

  const outDir = comfyOutputDir(config);
  if (!outDir) throw new Error("找不到 ComfyUI 输出目录");
  const stamp = `lumen_vision_${Date.now()}`;
  const capRel = `${stamp}/caption.txt`;
  const tagRel = `${stamp}/tags.txt`;

  const imageName = await visionUpload(config, filePath);
  const workflow = {
    "1": { class_type: "LoadImage", inputs: { image: imageName } },
    "2": {
      class_type: "DownloadAndLoadFlorence2Model",
      inputs: { model: "microsoft/Florence-2-large-ft", precision: "fp16" },
    },
    "3": {
      class_type: "Florence2Run",
      inputs: {
        image: ["1", 0],
        florence2_model: ["2", 0],
        text_input: "",
        task: "more_detailed_caption",
        fill_mask: false,
        keep_model_loaded: true,
        max_new_tokens: 512,
        num_beams: 3,
        do_sample: false,
        seed: 1,
      },
    },
    "4": {
      class_type: "SaveText|pysssss",
      inputs: { root_dir: "output", file: capRel, append: "false", insert: true, text: ["3", 2] },
    },
    "5": {
      class_type: "WD14Tagger|pysssss",
      inputs: {
        image: ["1", 0],
        model: "wd-eva02-large-tagger-v3",
        threshold: 0.35,
        character_threshold: 0.7,
        replace_underscore: true,
        trailing_comma: false,
        exclude_tags: "",
      },
    },
    "6": {
      class_type: "SaveText|pysssss",
      inputs: { root_dir: "output", file: tagRel, append: "false", insert: true, text: ["5", 0] },
    },
  };

  const queued = await comfyFetch(
    config.comfyUrl,
    "/prompt",
    { method: "POST", body: JSON.stringify({ prompt: workflow, client_id: `lumen-vision-${Date.now()}` }) },
    30000,
  );
  const promptId = queued?.prompt_id;
  if (!promptId) throw new Error("ComfyUI 没有接受识图任务");

  const started = Date.now();
  let caption = "";
  let tags = "";
  while (Date.now() - started < 20 * 60 * 1000) {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    let history = null;
    try {
      history = await comfyFetch(config.comfyUrl, `/history/${promptId}`, {}, 15000);
    } catch {}
    if (history && history[promptId]) {
      try {
        const capFile = path.join(outDir, capRel);
        const tagFile = path.join(outDir, tagRel);
        if (fs.existsSync(capFile)) caption = await fsp.readFile(capFile, "utf8");
        if (fs.existsSync(tagFile)) tags = await fsp.readFile(tagFile, "utf8");
      } catch {}
      break;
    }
  }
  caption = String(caption || "").trim();
  tags = String(tags || "").trim();
  if (!caption && !tags) throw new Error("识图没有返回结果，检查 ComfyUI 控制台");
  return {
    caption,
    tags,
    hint,
    ms: Date.now() - started,
    source: path.basename(filePath),
  };
}

ipcMain.handle("flow:vision:pick", async () => {
  const result = await dialog.showOpenDialog({
    title: "选择要识别的图片",
    properties: ["openFile"],
    filters: [{ name: "图片", extensions: ["png", "jpg", "jpeg", "webp"] }],
  });
  if (result.canceled || !result.filePaths?.length) return null;
  const file = result.filePaths[0];
  const buffer = await fsp.readFile(file);
  const ext = path.extname(file).replace(".", "").toLowerCase();
  const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "webp" ? "image/webp" : "image/png";
  return { path: file, name: path.basename(file), dataUrl: `data:${mime};base64,${buffer.toString("base64")}` };
});

ipcMain.handle("flow:vision:describe", (_event, payload) => visionDescribe(payload));

'''
t = t.replace(anchor, block + anchor, 1)
main.write_text(t, encoding="utf-8")
print("main.cjs vision ipc added")

# ---------- preload ----------
pre = APP / "preload.cjs"
pt = pre.read_text(encoding="utf-8")
if "visionPick" not in pt:
    anchor2 = '  version: () => ipcRenderer.invoke("flow:version"),'
    assert anchor2 in pt, "preload anchor missing"
    pt = pt.replace(anchor2, anchor2 + '\n  visionPick: () => ipcRenderer.invoke("flow:vision:pick"),\n  visionDescribe: (payload) => ipcRenderer.invoke("flow:vision:describe", payload),', 1)
    pre.write_text(pt, encoding="utf-8")
    print("preload vision api added")

# ---------- html：AI 弹窗加读图条 ----------
html = APP / "renderer" / "index.html"
h = html.read_text(encoding="utf-8")
if "aiVisionBar" not in h:
    anchor3 = '''              <div class="ai-chat-compose">'''
    assert anchor3 in h, "compose anchor missing"
    bar = '''              <div class="ai-vision-bar" id="aiVisionBar">
                <button class="mini-button" id="aiVisionPick">📷 读图写词</button>
                <img class="ai-vision-thumb hidden" id="aiVisionThumb" alt="参考图" />
                <span class="ai-vision-status" id="aiVisionStatus">选一张图，露米读完会自动写词</span>
                <button class="text-button hidden" id="aiVisionClear">移除</button>
              </div>
'''
    h = h.replace(anchor3, bar + anchor3, 1)
    html.write_text(h, encoding="utf-8")
    print("html vision bar added")
