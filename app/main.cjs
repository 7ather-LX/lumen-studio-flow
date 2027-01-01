"use strict";

const { app, BrowserWindow, dialog, ipcMain, shell, nativeImage } = require("electron");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const fsp = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { pathToFileURL } = require("node:url");
const { createWorkNotesStore } = require("./work-notes-store.cjs");
const { createStoryStore } = require("./story-store.cjs");
const { importStoryExtras } = require("./story-extras.cjs");
const { createGalleryOrderStore } = require("./gallery-order-store.cjs");
const StoryCore = require("./renderer/story-core.js");
const { resolveDragFiles } = require("./file-drag.cjs");
const { createCompanionBridge } = require("./companion-server.cjs");
const LumenStyleTuning = require("./renderer/style-tuning.js");
const UltrarealTuning = require("./renderer/ultrareal-tuning.js");

// 产品变体：legacy（默认）/ pro / lite，由构建时写入 package.json
const LUMEN_VARIANT = (() => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "package.json"), "utf8"));
    return String(pkg.lumenVariant || "legacy").toLowerCase();
  } catch {
    return "legacy";
  }
})();
const IS_LITE = LUMEN_VARIANT === "lite";


let mainWindow = null;
let comfyProcess = null;
let comfyLog = null;

const LLM_PORT = Number(process.env.LUMEN_LLM_PORT || 8091);
const LLM_BIN = process.env.LUMEN_LLM_BIN || "";
// Previously selected local uncensored runtime/model (lumen-local-ai). The experimental 435B
// deployment is NOT a Lumen built-in and must never be selected implicitly.
const LLM_MODEL = process.env.LUMEN_LLM_MODEL || "F:\\novel\\lumen-local-ai\\model\\Qwen3.5-9B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf";
let llmProcess = null;
let runtimeProcess = null;
let runtimeCancelled = false;
let stylePackProcess = null;
let llmStartPromise = null;
let llmAbortController = null;

const LLM_RESPONSE_FORMAT = {
  type: "json_schema",
  json_schema: {
    name: "lumen_prompt",
    schema: {
      type: "object",
      properties: {
        character: { type: "string" },
        work: { type: "string" },
        style: { type: "string" },
        artist: { type: "string" },
        prompt: { type: "string" },
        // 0.7.7: allow only the user's explicit exclusions here. The renderer
        // still limits them to 10 tags and deterministically generates all
        // quality/anatomy/style negatives, so the old 250-synonym explosion
        // cannot return. Keeping the enum empty made every "no text / no other
        // people / no orange filter" request impossible to execute.
        negative_prompt: { type: "string", maxLength: 480 },
        notes: { type: "string" },
      },
      required: ["character", "work", "style", "artist", "prompt", "negative_prompt", "notes"],
      additionalProperties: false,
    },
  },
};

// Story Studio has its own task schemas. The legacy prompt-assistant grammar above only allows
// seven keyword fields; reusing it for a multi-page outline makes the model unable to emit pages.
const STORY_OUTLINE_RESPONSE_FORMAT = {
  type: "json_schema",
  json_schema: {
    name: "lumen_story_outline",
    schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        characters: { type: "array", items: { type: "object", properties: { name: { type: "string" }, kind: { type: "string" }, appearance: { type: "array", items: { type: "string" } }, source: { type: "string" } }, required: ["name"], additionalProperties: false } },
        pages: { type: "array", items: { type: "object", properties: { title: { type: "string" }, summary: { type: "string" }, beats: { type: "array", items: { type: "string" } }, cast: { type: "array", items: { type: "object", properties: { name: { type: "string" }, costume: { type: "string" }, state: { type: "string" }, instances: { type: "integer" } }, required: ["name", "costume", "state"], additionalProperties: false } }, setting: { type: "string" }, timeLight: { type: "string" }, mood: { type: "string" }, action: { type: "string" }, expression: { type: "string" }, camera: { type: "string" }, notes: { type: "string" } }, required: ["title", "summary", "beats", "cast", "setting", "timeLight", "mood", "action", "expression", "camera", "notes"], additionalProperties: false } },
      },
      required: ["title", "characters", "pages"], additionalProperties: false,
    },
  },
};
const STORY_KEYWORD_RESPONSE_FORMAT = {
  type: "json_schema",
  json_schema: {
    name: "lumen_story_page_keywords",
    schema: { type: "object", properties: { prompt: { type: "string" }, negative_additions: { type: "array", items: { type: "string" } }, notes: { type: "string" } }, required: ["prompt", "negative_additions", "notes"], additionalProperties: false },
  },
};

const DEFAULT_CONFIG = {
  engine: "local",
  comfyUrl: "http://127.0.0.1:8188",
  comfyDir: "",
  pythonExe: "",
  modelMode: "anima",
  performanceProfile: "auto",
  pixelProfile: "auto",
  lowVram: false,
  reserveVram: 1,
  checkpoint: "",
  unet: "anima-base-v1.0.safetensors",
  clip: "qwen_3_06b_base.safetensors",
  vae: "qwen_image_vae.safetensors",
  lora: "",
  loraStrength: 1,
  refAdapterName: "anima_ref_adapter_v2_r64.safetensors",
  steps: 30,
  cfg: 4,
  sampler: "er_sde",
  scheduler: "simple",
  hires: false,
  upscaleTexture: 1,
  hiresScale: 1.25,
  hiresSteps: 10,
  faceDetail: false,
  faceSteps: 8,
  apiUrl: "https://api.openai.com/v1",
  apiModel: "gpt-image-1",
  apiKey: "",
  nsfwWorkflow: true,
  llmMode: "local",
  llmModel: "",
  llmBin: "",
  llmDevice: "gpu",
  llmCtxSize: 8192,
  llmApiUrl: "https://api.openai.com/v1",
  llmApiKey: "",
  llmApiModel: "gpt-4o-mini",
  outputDir: "",
  referenceDir: "",
};

// ---------- 本机资源自动发现（避免写死路径） ----------
function resolveLlmBin(config) {
  const candidates = [
    config?.llmBin,
    process.env.LUMEN_LLM_BIN,
    path.join(dataRoot(), "models", "llm", "llama-server.exe"),
    path.join(path.dirname(app.getPath("exe")), "models", "llm", "llama-server.exe"),
    "F:\\novel\\llama-cpp\\llama-server.exe",
    "C:\\llama.cpp\\llama-server.exe",
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      if (candidate && fs.existsSync(candidate)) return candidate;
    } catch {}
  }
  return "";
}

// Lite 版默认值：低配档 + 3B 提示词模型
if (IS_LITE) {
  Object.assign(DEFAULT_CONFIG, {
    performanceProfile: "low",
    steps: 20,
    cfg: 4,
    hires: false,
    hiresScale: 1.2,
    hiresSteps: 6,
    unet: "anima-base-v1.0.safetensors",
    llmCtxSize: 4096,
    llmModel: "qwen2.5-coder-3b-instruct-q4_k_m.gguf",
  });
}

function dataRoot() {
  if (process.env.LUMEN_DATA_ROOT) return process.env.LUMEN_DATA_ROOT;
  // 不同产品线使用独立数据目录，避免 Lite 覆盖主线的作品与配置
  const name = IS_LITE ? "Lumen Studio Flow Lite" : "Lumen Studio Flow";
  return path.join(app.getPath("appData"), name);
}

function outputDir() {
  const config = rawConfig();
  return config.outputDir || DEFAULT_CONFIG.outputDir || path.join(dataRoot(), "outputs");
}

function referenceLibraryRoot() {
  const config = readConfig();
  return config.referenceDir || path.join(dataRoot(), "references", "library") || path.join(__dirname, "..", "references", "library");
}

function referenceLibraryIndex() {
  const file = path.join(referenceLibraryRoot(), "library.json");
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return [];
  }
}

function writeReferenceLibrary(items) {
  const root = referenceLibraryRoot();
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, "library.json"), JSON.stringify(items, null, 2), "utf8");
}

function listReferences() {
  return referenceLibraryIndex().map((item) => ({
    ...item,
    url: pathToFileURL(path.join(referenceLibraryRoot(), item.file)).toString(),
  }));
}

async function addReference(payload) {
  const category = String(payload.category || "style");
  const raw = String(payload.dataUrl || "");
  const match = raw.match(/^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/);
  if (!match) throw new Error("Invalid image data");
  const root = referenceLibraryRoot();
  fs.mkdirSync(root, { recursive: true });
  const id = `ref_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ext = String(payload.name || "").toLowerCase().endsWith(".png") ? ".png" : ".jpg";
  const file = `${id}${ext}`;
  fs.writeFileSync(path.join(root, file), Buffer.from(match[1], "base64"));
  const items = referenceLibraryIndex();
  items.unshift({
    id,
    category,
    categoryType: String(payload.categoryType || ""),
    name: String(payload.name || "reference"),
    file,
    note: String(payload.note || ""),
    createdAt: new Date().toISOString(),
  });
  writeReferenceLibrary(items);
  return listReferences();
}

async function readReferenceData(payload) {
  const item = referenceLibraryIndex().find((entry) => entry.id === payload.id);
  if (!item) throw new Error("Reference not found");
  const bytes = fs.readFileSync(path.join(referenceLibraryRoot(), item.file));
  return `data:image/${item.file.endsWith(".png") ? "png" : "jpeg"};base64,${bytes.toString("base64")}`;
}

function trainingRoot() {
  return path.resolve(process.env.LUMEN_TRAINING_DIR || "F:\\DSH WORKSPACE\\lumen-flow\\training");
}

function ingestTrainingBatch(payload) {
  const commonLabels = new Set([
    "flat_cel", "moe_2d", "2_5d_semi", "anatomy_study", "galgame_3d",
    "hand_study", "foot_study", "fabric_study", "character_ref", "style_ref"
  ]);
  const rawLabel = String(payload?.label || "").trim();
  const customLabel = String(payload?.customLabel || "").trim().toLowerCase();
  const label = customLabel || rawLabel;
  if (!/^[a-z0-9][a-z0-9_-]{1,48}$/.test(label)) {
    throw new Error("素材类型只能使用小写字母、数字、下划线或连字符");
  }
  if (!commonLabels.has(label) && !payload?.customLabel) {
    throw new Error("Unknown training style label");
  }
  const items = Array.isArray(payload?.items) ? payload.items : [];
  if (!items.length) throw new Error("No training images");
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const dir = path.join(trainingRoot(), "inbox", label, `batch_${stamp}`);
  fs.mkdirSync(dir, { recursive: true });
  const rows = [];
  items.slice(0, 40).forEach((item, index) => {
    const match = /^data:image\/([a-z0-9.+-]+);base64,(.+)$/i.exec(String(item?.dataUrl || ""));
    if (!match) return;
    const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
    if (!["png", "jpg", "webp"].includes(ext)) return;
    const buffer = Buffer.from(match[2], "base64");
    if (buffer.length > 30 * 1024 * 1024) return;
    const name = String(item?.name || `image-${index}`).replace(/[^\w.-]+/g, "_").slice(0, 60);
    const file = path.join(dir, `${String(index).padStart(3, "0")}_${name}.${ext}`);
    fs.writeFileSync(file, buffer);
    rows.push({ file, label, name, bytes: buffer.length, source: "flow-intake" });
  });
  if (!rows.length) throw new Error("No valid training images");
  const labelMeta = {
    label,
    displayName: String(payload?.displayName || label),
    trigger: String(payload?.trigger || `${label}_style`),
    description: String(payload?.description || ""),
    common: commonLabels.has(label),
    updatedAt: new Date().toISOString(),
  };
  const labelFile = path.join(trainingRoot(), "labels.json");
  let labels = [];
  try { labels = JSON.parse(fs.readFileSync(labelFile, "utf8")); } catch {}
  labels = labels.filter((entry) => entry.label !== label);
  labels.push(labelMeta);
  fs.writeFileSync(labelFile, JSON.stringify(labels, null, 2), "utf8");
  fs.writeFileSync(path.join(dir, "label.json"), JSON.stringify(labelMeta, null, 2), "utf8");
  fs.writeFileSync(path.join(dir, "batch_manifest.jsonl"), rows.map((row) => JSON.stringify(row)).join("\n") + "\n", "utf8");
  return { ok: true, count: rows.length, dir, label: labelMeta };
}

function configPath() {
  return path.join(dataRoot(), "config.json");
}

function ensureDirs() {
  fs.mkdirSync(outputDir(), { recursive: true });
}

function rawConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath(), "utf8"));
  } catch {
    return {};
  }
}

function readConfig() {
  ensureDirs();
  try {
    return { ...DEFAULT_CONFIG, ...rawConfig() };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function writeConfig(patch) {
  ensureDirs();
  const next = { ...readConfig(), ...patch };
  fs.writeFileSync(configPath(), JSON.stringify(next, null, 2), "utf8");
  return next;
}

function send(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

// 默认运行时位置：%APPDATA%\Lumen Studio Flow\runtime（可由用户改）
function defaultRuntimeDir() {
  return path.join(dataRoot(), "runtime");
}

// Other computers may not have an F: drive. Prefer the historical F:\LumenFlow only when it
// exists and is writable; otherwise keep the runtime inside the user's application data.
function recommendedRuntimeRoot() {
  if (process.platform === "win32") {
    try {
      fs.accessSync("F:\\", fs.constants.W_OK);
      return "F:\\LumenFlow";
    } catch {}
  }
  return defaultRuntimeDir();
}

function comfyDirHasComfyUi(dir) {
  try {
    return Boolean(dir)
      && (fs.existsSync(path.join(dir, "ComfyUI", "main.py")) || fs.existsSync(path.join(dir, "main.py")));
  } catch {
    return false;
  }
}

function comfyDirFromRuntimeJson(root) {
  try {
    const metaPath = path.join(root, "runtime.json");
    if (!fs.existsSync(metaPath)) return "";
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    const dir = String(meta.comfyDir || "").trim();
    return comfyDirHasComfyUi(dir) ? dir : "";
  } catch {
    return "";
  }
}

function fixedDrives() {
  const out = [];
  for (const letter of ["C", "D", "E", "F", "G", "H"]) {
    try {
      if (fs.existsSync(`${letter}:\\`)) out.push(`${letter}:\\`);
    } catch {}
  }
  return out;
}

function resolveComfyDir(config) {
  const configured = normalizeComfyDir(config?.comfyDir);
  if (comfyDirHasComfyUi(configured)) return configured;
  const roots = [
    configured,
    defaultRuntimeDir(),
    path.join(defaultRuntimeDir(), "ComfyUI_windows_portable"),
    path.join(defaultRuntimeDir(), "ComfyUI"),
  ].filter(Boolean);
  for (const drive of fixedDrives()) {
    for (const name of ["lumen", "LumenFlow", "Lumen", "lumen-flow", "ComfyUI_windows_portable"]) {
      roots.push(path.join(drive, name));
      roots.push(path.join(drive, name, "ComfyUI_windows_portable"));
    }
  }
  for (const root of roots) {
    if (comfyDirHasComfyUi(root)) return root;
    const found = comfyDirFromRuntimeJson(root);
    if (found) return found;
  }
  return configured || defaultRuntimeDir();
}

function normalizeComfyDir(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const candidates = [raw, path.join(raw, "ComfyUI_windows_portable")];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, "ComfyUI", "main.py"))) return candidate;
    if (fs.existsSync(path.join(candidate, "main.py"))) return candidate;
  }
  return raw;
}

async function comfyFetch(base, route, options = {}, timeout = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(`${base.replace(/\/$/, "")}${route}`, {
      ...options,
      signal: controller.signal,
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`ComfyUI ${response.status}: ${text.slice(0, 500)}`);
    }
    return response;
  } finally {
    clearTimeout(timer);
  }
}

async function health(config) {
  try {
    const response = await comfyFetch(config.comfyUrl, "/system_stats", {}, 5000);
    const data = await response.json();
    return {
      ok: true,
      devices: data.devices || [],
      system: data.system || {},
      url: config.comfyUrl,
    };
  } catch (error) {
    return { ok: false, error: error?.message || String(error), url: config.comfyUrl };
  }
}

let nvidiaDetected = null;

function hasNvidiaGpu() {
  if (nvidiaDetected !== null) return nvidiaDetected;
  if (process.env.LUMEN_FORCE_CPU === "1") return (nvidiaDetected = false);
  try {
    const result = spawnSync("powershell.exe", [
      "-NoProfile", "-Command",
      "(Get-CimInstance Win32_VideoController | Where-Object { $_.Name -match 'NVIDIA' } | Measure-Object).Count",
    ], { windowsHide: true, timeout: 15000, encoding: "utf8" });
    nvidiaDetected = Number(String(result.stdout || "").trim()) > 0;
  } catch {
    nvidiaDetected = false;
  }
  return nvidiaDetected;
}

async function waitForComfy(config, options = {}) {
  const timeoutMs = Number(options.timeoutMs) || 180000;
  const started = Date.now();
  let attempt = 0;
  while (Date.now() - started < timeoutMs) {
    const status = await health(config);
    if (status.ok) return status;
    attempt += 1;
    try { options.onTick?.(attempt, Date.now() - started); } catch {}
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  const tail = comfyLogTail(12);
  throw new Error(`ComfyUI 启动超时（${Math.round(timeoutMs / 1000)} 秒）${tail ? "\n" + tail : ""}`);
}

let comfyCapsCache = { at: 0, value: null };

async function comfyCapabilities(config) {
  if (comfyCapsCache.value && Date.now() - comfyCapsCache.at < 60000) return comfyCapsCache.value;
  const info = await comfyFetch(config.comfyUrl, "/object_info", {}, 30000).then((response) => response.json());
  const requiredNodes = ["UNETLoader", "CLIPLoader", "VAELoader", "EmptyLatentImage", "KSampler", "VAEDecode", "SaveImage"];
  const missingNodes = requiredNodes.filter((node) => !info?.[node]);
  const samplers = info?.KSampler?.input?.required?.sampler_name?.[0] || [];
  const clipTypes = info?.CLIPLoader?.input?.required?.type?.[0] || [];
  const unets = info?.UNETLoader?.input?.required?.unet_name?.[0] || [];
  const clips = info?.CLIPLoader?.input?.required?.clip_name?.[0] || [];
  const vaes = info?.VAELoader?.input?.required?.vae_name?.[0] || [];
  const loras = info?.LoraLoaderModelOnly?.input?.required?.lora_name?.[0] || [];
  const checkpoints = info?.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0] || [];
  const wanted = String(config.unet || "");
  const wantedClip = String(config.clip || "");
  const wantedVae = String(config.vae || "");
  const result = {
    ok: true,
    sampler: samplers.includes(config.sampler) ? config.sampler : (samplers.includes("euler") ? "euler" : samplers[0] || "euler"),
    clipType: clipTypes.includes(config.clipType || "stable_diffusion")
      ? (config.clipType || "stable_diffusion")
      : (clipTypes.includes("qwen_image") ? "qwen_image" : clipTypes[0] || "stable_diffusion"),
    warnings: [],
    missingNodes,
    hasUnet: !wanted || unets.includes(wanted),
    hasClip: !wantedClip || clips.includes(wantedClip),
    hasVae: !wantedVae || vaes.includes(wantedVae),
    unet: unets.includes(wanted) ? wanted : (unets.length === 1 ? unets[0] : ""),
    clip: clips.includes(wantedClip) ? wantedClip : (clips.length === 1 ? clips[0] : ""),
    vae: vaes.includes(wantedVae) ? wantedVae : (vaes.includes("qwen_image_vae.safetensors") ? "qwen_image_vae.safetensors" : ""),
    lora: config.lora && !loras.includes(config.lora) ? "" : (config.lora || ""),
    samplers,
    unets,
    checkpoints,
    loras,
  };
  if (missingNodes.length) {
    result.ok = false;
    result.error = `当前 ComfyUI 缺少节点：${missingNodes.join(", ")}（版本不匹配，请重新部署）`;
  } else if (!result.hasUnet && !result.unet) {
    result.ok = false;
    result.error = `模型目录缺少 ${wanted}。当前可用：${unets.slice(0, 6).join(", ") || "（空）"}。请确认部署已完成。`;
  } else if (!result.hasClip && !result.clip) {
    result.ok = false;
    result.error = `文本编码器缺失 ${wantedClip}。当前可用：${clips.slice(0, 6).join(", ") || "（空）"}。`;
  } else if (!result.hasVae && !result.vae) {
    result.ok = false;
    result.error = `VAE 缺失 ${wantedVae}。当前可用：${vaes.slice(0, 6).join(", ") || "（空）"}。`;
  }
  if (result.ok) {
    if (!result.hasUnet && result.unet) result.warnings.push(`模型 ${wanted} 不存在，已改用 ${result.unet}`);
    if (!result.hasClip && result.clip) result.warnings.push(`文本编码器 ${wantedClip} 不存在，已改用 ${result.clip}`);
    if (!result.hasVae && result.vae) result.warnings.push(`VAE ${wantedVae} 不存在，已改用 ${result.vae}`);
  }
  if (result.ok && result.sampler !== config.sampler) result.warnings.push(`采样器 ${config.sampler} 不可用，已改用 ${result.sampler}`);
  if (result.ok && config.lora && !result.lora && loras.length >= 0) result.warnings.push(`LoRA ${config.lora} 不存在，已忽略`);
  comfyCapsCache = { at: Date.now(), value: result };
  return result;
}

async function listModels() {
  const config = readConfig();
  const info = await comfyFetch(config.comfyUrl, "/object_info", {}, 20000).then((response) => response.json());
  const options = (node, input) => {
    const required = info?.[node]?.input?.required?.[input];
    const first = Array.isArray(required) ? required[0] : null;
    return Array.isArray(first) ? first.filter((value) => typeof value === "string") : [];
  };
  return {
    checkpoints: options("CheckpointLoaderSimple", "ckpt_name"),
    unets: options("UNETLoader", "unet_name"),
    clips: options("CLIPLoader", "clip_name"),
    vaes: options("VAELoader", "vae_name"),
    loras: options("LoraLoaderModelOnly", "lora_name"),
  };
}

function previewWorkflow(payload) {
  const config = readConfig();
  const built = buildWorkflow(config, payload);
  return {
    workflow: built.workflow,
    meta: {
      modelMode: config.modelMode,
      checkpoint: config.checkpoint,
      seed: built.seed,
      width: built.width,
      height: built.height,
    },
  };
}

async function startComfy() {
  let config = readConfig();
  const root = resolveComfyDir(config);
  const pythonCandidates = [
    config.pythonExe,
    path.join(root, "python_embeded", "python.exe"),
    path.join(root, ".venv", "Scripts", "python.exe"),
    path.resolve(root, "..", ".venv", "Scripts", "python.exe"),
    path.resolve(root, "..", "..", ".venv", "Scripts", "python.exe"),
    path.join(root, "venv", "Scripts", "python.exe"),
    path.join(root, "python.exe"),
  ].filter(Boolean);
  const python = pythonCandidates.find((candidate) => fs.existsSync(candidate)) || "";
  const portableScript = path.join(root, "ComfyUI", "main.py");
  const sourceScript = path.join(root, "main.py");
  const script = fs.existsSync(portableScript) ? portableScript : sourceScript;
  if (!fs.existsSync(python) || !fs.existsSync(script)) {
    throw new Error(`Cannot find ComfyUI: ${root}\nSelect the folder containing ComfyUI.`);
  }
  if (String(config.comfyDir || "") !== root) {
    try { config = writeConfig({ comfyDir: root, pythonExe: python }); } catch {}
  }
  if (comfyProcess && comfyProcess.exitCode === null) {
    return { ok: true, running: true, reused: true };
  }
  const logPath = path.join(dataRoot(), "comfyui.log");
  // Logging must never make ComfyUI fail to start. On some Windows profiles
  // opening files under AppData can fail transiently (EPERM); treat logging as best-effort.
  let logFd = null;
  try { logFd = fs.openSync(logPath, "a"); } catch { logFd = null; }
  if (logFd !== null) {
    comfyLog = fs.createWriteStream(null, { fd: logFd, autoClose: true });
    comfyLog.on("error", () => { comfyLog = null; });
    try { comfyLog.write(`\n\n=== ${new Date().toISOString()} start ===\n`); } catch {}
  } else {
    comfyLog = null;
  }
  const args = [
    script,
    "--listen",
    "127.0.0.1",
    "--port",
    new URL(config.comfyUrl).port || "8188",
    "--preview-method",
    "none",
  ];
  if (!hasNvidiaGpu()) args.push("--cpu");
  if (config.lowVram) args.push("--lowvram", "--reserve-vram", String(config.reserveVram || 1));
  const extra = path.join(root, "extra_model_paths.yaml");
  if (fs.existsSync(extra)) args.push("--extra-model-paths-config", extra);
  comfyProcess = spawn(python, args, {
    cwd: root,
    windowsHide: true,
    env: {
      ...process.env,
      HF_ENDPOINT: process.env.LUMEN_HF_ENDPOINT || "https://hf-mirror.com",
      HF_HOME: path.join(dataRoot(), "hf"),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (comfyLog) {
    comfyProcess.stdout.pipe(comfyLog);
    comfyProcess.stderr.pipe(comfyLog);
  } else {
    // No log stream available: keep draining the pipes so the child never blocks.
    comfyProcess.stdout.resume();
    comfyProcess.stderr.resume();
  }
  comfyProcess.on("exit", (code) => {
    comfyLog?.write(`=== exited ${code} ===\n`);
    comfyProcess = null;
  });
  for (let index = 0; index < 90; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const status = await health(config);
    if (status.ok) return { ok: true, running: true, status };
  }
  throw new Error("ComfyUI request failed");
}

// ---------- 角色外观覆盖（用户/策展数据，优先于内置库） ----------
function appearancePath() {
  return path.join(dataRoot(), "character-appearance.json");
}

function readAppearances() {
  try {
    const raw = fs.readFileSync(appearancePath(), "utf8");
    const data = JSON.parse(raw);
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

function writeAppearances(data) {
  try {
    fs.mkdirSync(dataRoot(), { recursive: true });
    fs.writeFileSync(appearancePath(), JSON.stringify(data, null, 2), "utf8");
    return true;
  } catch {
    return false;
  }
}

// key 归一化：小写、去多余空格
function normalizeCharKey(name) {
  return String(name || "").toLowerCase().replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
}

// ---------- 角色特征禁用（主进程兜底，手写提示词也生效） ----------
let traitCatalogCache = null;
function loadTraitCatalog() {
  if (traitCatalogCache) return traitCatalogCache;
  const rows = [];
  for (const name of ["characters.json", "characters-extra.json"]) {
    try {
      const file = path.join(__dirname, "renderer", name);
      const data = JSON.parse(fs.readFileSync(file, "utf8"));
      if (Array.isArray(data?.characters)) rows.push(...data.characters);
    } catch {}
  }
  traitCatalogCache = rows;
  return rows;
}

const TRAIT_TAGS = [
  "animal ears", "cat ears", "fox ears", "wolf ears", "horse ears", "rabbit ears",
  "cat tail", "tail", "kemonomimi", "horns", "heterochromia", "elf ears", "pointy ears",
];

function containsToken(text, needle) {
  const haystack = String(text || "").toLowerCase();
  const word = String(needle || "").toLowerCase().trim();
  if (!word) return false;
  if (/[\u4e00-\u9fa5]/.test(word)) return word.length >= 2 && haystack.includes(word);
  if (word.length < 4) return false;
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(haystack);
}

// 返回：命中的角色行 + 该角色不该出现的特征
function analyzeCharacterTraits(prompt) {
  const rows = loadTraitCatalog();
  if (!rows.length) return { rows: [], forbidden: [] };
  // 应用外观覆盖：覆盖里有的角色，用覆盖标签替换内置标签
  const overrides = readAppearances();
  if (Object.keys(overrides).length) {
    for (const row of rows) {
      const key = normalizeCharKey(row.tag);
      const extra = overrides[key] || overrides[normalizeCharKey(row.zh)];
      if (extra && Array.isArray(extra.tags) && extra.tags.length) {
        row.tags = extra.tags.slice();
      }
    }
  }
  const matched = [];
  for (const row of rows) {
    // 只认规范角色名与中文名：短别名（knight/castle 之类）会造成误匹配
    const names = [row.tag, row.zh].filter(Boolean);
    if (names.some((name) => containsToken(prompt, name))) matched.push(row);
    if (matched.length >= 3) break;
  }
  if (!matched.length) return { rows: [], forbidden: [] };
  // 用「类别」判断，兼容 fake animal ears / horse ears / cat tail 等写法
  const present = {
    ears: false,
    tail: false,
    horns: false,
    heterochromia: false,
  };
  for (const row of matched) {
    for (const tag of Array.isArray(row.tags) ? row.tags : []) {
      const low = String(tag).toLowerCase();
      if (/\b(animal|cat|fox|wolf|horse|rabbit|fake|elf|pointy)\b.*\bears?\b|\bkemonomimi\b/.test(low)) present.ears = true;
      if (/\btail\b/.test(low)) present.tail = true;
      if (/\bhorns?\b/.test(low)) present.horns = true;
      if (/heterochromia/.test(low)) present.heterochromia = true;
    }
  }
  const forbidden = [];
  if (!present.ears) forbidden.push("animal ears", "cat ears", "fox ears", "wolf ears", "horse ears", "kemonomimi");
  if (!present.tail) forbidden.push("cat tail", "tail");
  if (!present.horns) forbidden.push("horns");
  if (!present.heterochromia) forbidden.push("heterochromia");
  return { rows: matched, forbidden, present };
}

// ---------- 提示词清洗：粘进来的 JSON / 负向段 / 人数冲突 ----------
function extractJsonPrompt(text) {
  const raw = String(text || "");
  const first = raw.indexOf("{");
  const last = raw.lastIndexOf("}");
  if (first < 0 || last <= first) return null;
  const slice = raw.slice(first, last + 1);
  try {
    const data = JSON.parse(slice);
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    const prompt = typeof data.prompt === "string" ? data.prompt : "";
    const negative = typeof data.negative_prompt === "string" ? data.negative_prompt : "";
    if (!prompt.trim()) return null;
    return { prompt, negative, character: String(data.character || ""), before: raw.slice(0, first), after: raw.slice(last + 1) };
  } catch {
    return null;
  }
}

// 去掉提示词里的负向段落（"negative:" / "NEGATIVE：" / "negative_prompt" 之后的内容）
function stripInlineNegative(text) {
  let out = String(text || "");
  const markers = [/\bnegative_prompt\b\s*[:：]?/i, /\bnegative\s*[:：]/i, /\bnegative\b\s*[:：]/i, /负面(提示词)?\s*[:：]/];
  for (const marker of markers) {
    const match = marker.exec(out);
    if (match && match.index > 0) {
      out = out.slice(0, match.index);
    }
  }
  return out;
}

// 单人/多人冲突：以明确写法为准，冲突的一方进负面
function reconcileHeadcount(promptTags, negative) {
  const lower = promptTags.map((tag) => tag.toLowerCase());
  const single = lower.some((tag) => tag === "1girl" || tag === "1boy" || tag === "solo");
  const multi = lower.filter((tag) => /^(2girls|3girls|multiple girls|2boys|multiple boys|group)$/.test(tag));
  if (single && multi.length) {
    const keepSolo = !lower.includes("solo") ? [...promptTags, "solo"] : promptTags;
    const cleaned = keepSolo.filter((tag) => !/^(2girls|3girls|multiple girls|2boys|multiple boys)$/i.test(tag));
    for (const tag of multi) {
      if (!new RegExp(`(^|,\\s*)${tag}(,|$)`, "i").test(negative)) negative = `${tag}, ${negative}`;
    }
    return { promptTags: cleaned, negative };
  }
  return { promptTags, negative };
}

// 单人声明下只保留第一个角色，其余角色进负面
function collapseCharacters(promptTags, negative) {
  const lower = promptTags.map((tag) => tag.toLowerCase());
  const single = lower.some((tag) => tag === "1girl" || tag === "1boy" || tag === "solo");
  if (!single) return { promptTags, negative, dropped: [] };
  const charTags = promptTags.filter((tag) => /\([^)]+\)\s*$/.test(tag) && !/^\d+girls?|^\d+boys?/i.test(tag));
  if (charTags.length <= 1) return { promptTags, negative, dropped: [] };
  const keep = charTags[0];
  const dropped = charTags.slice(1);
  const cleaned = promptTags.filter((tag) => tag === keep || !dropped.includes(tag));
  for (const tag of dropped) {
    if (!negative.toLowerCase().includes(tag.toLowerCase())) negative = `${tag} (wrong character), ${negative}`;
  }
  return { promptTags: cleaned, negative, dropped };
}

function sanitizePromptText(prompt, negative) {
  let text = String(prompt || "");
  let neg = String(negative || "");
  const extracted = extractJsonPrompt(text);
  if (extracted) {
    const around = `${extracted.before} ${extracted.after}`.replace(/[{}\[\]"]/g, " ").replace(/\s+/g, " ").trim();
    text = around ? `${extracted.prompt}, ${around}` : extracted.prompt;
    // JSON 里的角色字段只作参考，真正的角色以 prompt 内为准
    if (extracted.negative) {
      neg = neg ? `${neg}, ${extracted.negative}` : extracted.negative;
    }
  }
  // Plain "PROMPT: ... NEGATIVE: ..." pastes (common from external prompt
  // generators) used to lose their negative half entirely. Move that tail into
  // the negative field and drop the wrapper token from the positive prompt.
  let inlineNegative = "";
  const negativeMarker = /\bnegative(?:_prompt)?\s*[:：]|负面(?:提示词)?\s*[:：]/i.exec(text);
  if (negativeMarker && negativeMarker.index > 0) inlineNegative = text.slice(negativeMarker.index + negativeMarker[0].length).trim();
  text = stripInlineNegative(text);
  text = text.replace(/\bPROMPT\s*[:：]\s*/gi, "");
  if (inlineNegative) neg = neg ? `${neg}, ${inlineNegative}` : inlineNegative;
  let tags = text.split(",").map((tag) => tag.trim()).filter(Boolean);
  const reconciled = reconcileHeadcount(tags, neg);
  tags = reconciled.promptTags;
  neg = reconciled.negative;
  const collapsed = collapseCharacters(tags, neg);
  tags = collapsed.promptTags;
  neg = collapsed.negative;
  return { prompt: tags.join(", "), negative: neg, droppedCharacters: collapsed.dropped, extractedJson: Boolean(extracted) };
}

// ---------- 外观注入：角色库的外观标签强制写进提示词 ----------
const APPEARANCE_TAG_RE = /^(?:(?:blonde|brown|black|blue|green|red|pink|purple|silver|white|orange|grey|gray|aqua)\s+hair|(?:long|short|very long|medium|absurdly long)\s+hair|twintails|ponytail|braid|french braid|bun|bob cut|hime cut|drill hair|side ponytail|twin braids|hair intakes|blunt bangs|ahoge|hair between eyes|(?:blue|green|red|purple|golden|yellow|pink|orange|grey|gray|aqua|brown|amber)\s+eyes|small breasts|medium breasts|large breasts|huge breasts|flat chest|cleavage|collarbone|navel|thick thighs|toned|animal ears|cat ears|fox ears|wolf ears|horse ears|rabbit ears|fake animal ears|kemonomimi|horns|cat tail|tail|halo|wings|elf ears|pointy ears|heterochromia)$/i;

const HAIR_COLORS = ["blonde", "brown", "black", "blue", "green", "red", "pink", "purple", "silver", "white", "orange", "grey", "gray", "aqua"];
const EYE_COLORS = ["blue", "green", "red", "purple", "golden", "yellow", "pink", "orange", "grey", "gray", "aqua", "brown", "amber"];

function appearanceTagsOf(tags) {
  return (tags || []).map((tag) => String(tag).trim().toLowerCase()).filter((tag) => APPEARANCE_TAG_RE.test(tag));
}

// 把库里的外观写进提示词：删掉冲突的发色/瞳色，插入正确标签
function injectAppearance(prompt, tags) {
  const appearance = appearanceTagsOf(tags);
  if (!appearance.length) return { prompt, added: [] };
  const wantHair = appearance.filter((tag) => /^(blonde|brown|black|blue|green|red|pink|purple|silver|white|orange|grey|gray|aqua) hair$/.test(tag));
  const wantEyes = appearance.filter((tag) => /^(blue|green|red|purple|golden|yellow|pink|orange|grey|gray|aqua|brown|amber) eyes$/.test(tag));

  let parts = prompt.split(",").map((item) => item.trim()).filter(Boolean);
  const lower = parts.map((item) => item.toLowerCase());

  // 1) 删掉与库冲突的发色（库里有明确发色时）
  if (wantHair.length) {
    parts = parts.filter((item, index) => {
      const low = lower[index];
      const isHairColor = HAIR_COLORS.some((color) => low === `${color} hair`);
      return !isHairColor || wantHair.includes(low);
    });
  }
  // 2) 删掉与库冲突的瞳色
  if (wantEyes.length) {
    parts = parts.filter((item, index) => {
      const low = lower[index];
      const isEyeColor = EYE_COLORS.some((color) => low === `${color} eyes`);
      return !isEyeColor || wantEyes.includes(low);
    });
  }
  // 3) 补进缺失的外观标签（插在角色 tag 之后更靠前的位置）
  const have = new Set(parts.map((item) => item.toLowerCase()));
  const missing = appearance.filter((tag) => !have.has(tag));
  if (missing.length) {
    const insertAt = Math.min(parts.length, 8);
    parts = [...parts.slice(0, insertAt), ...missing, ...parts.slice(insertAt)];
  }
  return { prompt: parts.join(", "), added: missing };
}

// Realism presets share library appearance injection but have two different
// character-conversion contracts:
//   * UltraReal (plugin realism): direct conversion, canonical name stays.
//   * real / semi-real simulation: coser-style look-alike, no IP name; the
//     library supplies the character's distinctive non-outfit features.
// A canonical tag such as "sakura chiyono o (umamusume)" is a strong 2D/3D
// prior, so only coser-style presets strip it. Hair/eyes/ears and the user's
// outfit are always preserved; anime presets and multi-person scenes are not
// touched.
// Character-defining appearance features that the basic appearance injector
// historically skipped. These are not outfit tags: keeping them preserves
// recognisability when the IP name itself has to be removed for realism.
const CHARACTER_SIGNATURE_EXTRA_RE = /^(?:horse tail|cow tail|fox tail|wolf tail|rabbit tail|dragon tail|cat tail|hair flaps|hair flower|hair ornament|hair bow|ear bow|braided ponytail|sidelocks|ringed eyes|spiral eyes|slit pupils|heart-shaped pupils|mole under mouth|mole under eye|freckles|eyeshadow|eyeliner|lipstick|glasses|round eyewear|semi-rimless eyewear|rimless eyewear|earrings|ear piercing|animal ear fluff|fluffy tail|streaked hair|two-tone hair|multicolored hair|gradient hair|colored inner hair)$/i;
// UltraReal is the direct anime-character → realistic-person conversion and
// keeps the canonical name. The cosplay-style presets intentionally do not
// carry IP names; they describe a look-alike cosplayer through appearance tags.
const NAME_STRIPPING_REALISM_STYLES = new Set(["real-simulation", "semi-real-simulation"]);
// UltraReal keeps the canonical name for direct character conversion, but an
// unweighted anime tag overwhelms realistic rendering (tested 0.85/0.70/0.55
// all stayed anime-like; 0.30 and 0.15 returned to photo faces). Keep the
// name in the prompt at a reduced default weight; explicit user weights win.
const ULTRAREAL_NAME_WEIGHT = 0.30;

function prepareRealismCharacterPrompt(prompt, styleId = "") {
  const text = String(prompt || "");
  if (!text || !REALISTIC_STYLE_IDS.has(String(styleId || "")) || hasMultiPersonSubject(text)) return text;
  const matched = analyzeCharacterTraits(text).rows || [];
  if (!matched.length) return text;
  const remove = new Set();
  const add = (value) => {
    const key = normalizeCharKey(value);
    if (key) remove.add(key);
  };
  const stripName = NAME_STRIPPING_REALISM_STYLES.has(String(styleId || ""));
  if (stripName) {
    for (const row of matched) {
      add(row.tag);
      add(row.name);
      add(row.zh);
      add(row.work);
      add(row.work_zh);
    }
    for (const value of ["umamusume", "horse girl", "1girl", "1boy", "solo"]) add(value);
  }
  const kept = stripName ? text.split(",").filter((piece) => !remove.has(normalizeCharKey(piece))) : text.split(",");
  const cleaned = kept.join(", ").replace(/,\s*,/g, ", ").replace(/^,\s*|,\s*$/g, "").trim();
  // Re-state distinctive library features after the identity strip. They are
  // non-clothing markers only, so alternate outfits requested by the user win.
  const present = new Set(cleaned.split(",").map((piece) => normalizeCharKey(piece)));
  const additions = [];
  for (const row of matched) {
    for (const rawTag of Array.isArray(row.tags) ? row.tags : []) {
      const tag = String(rawTag || "").trim();
      if (!tag) continue;
      if (remove.has(normalizeCharKey(tag))) continue;
      if (!APPEARANCE_TAG_RE.test(tag) && !CHARACTER_SIGNATURE_EXTRA_RE.test(tag)) continue;
      if (present.has(normalizeCharKey(tag)) || additions.some((item) => normalizeCharKey(item) === normalizeCharKey(tag))) continue;
      additions.push(tag);
    }
  }
  let result = [cleaned, ...additions].filter(Boolean).join(", ");
  if (!stripName) {
    const names = new Set();
    for (const row of matched) {
      for (const value of [row.tag, row.name, row.zh]) {
        const key = normalizeCharKey(value);
        if (key) names.add(key);
      }
    }
    result = result.split(",").map((piece) => {
      const trimmed = piece.trim();
      if (!names.has(normalizeCharKey(trimmed))) return piece;
      // Already weighted by the user? Do not override an explicit choice.
      if (/^\(.+:\s*\d+(?:\.\d+)?\)$/.test(trimmed)) return piece;
      return `(${trimmed}:${ULTRAREAL_NAME_WEIGHT})`;
    }).join(", ");
  }
  return result;
}

// Legwear semantics (Danbooru): barefoot means the feet are completely uncovered;
// "no shoes" means socks/thighhighs/pantyhose/tights are worn without shoes.
// Barefoot + foot-covering legwear is therefore a real tag contradiction, not a
// request for "stockings with naked toes". Explicit toeless/footless legwear is
// the exception and must be left untouched.
const FOOT_COVERING_LEGWEAR_RE = /\b(?:thigh[-_ ]?highs?|pantyhose|stockings?|tights?|fishnets?|knee[-_ ]?highs?|over[-_ ]?knee\s+socks?|socks?)\b/i;
const LEGWEAR_NOT_WORN_OR_OPEN_RE = /\b(?:toeless|footless|open[- ]?toe(?:d)?|peep[- ]?toe|stirrup|unworn|removed|discarded)\b/i;

function footCoveringLegwearPieces(text) {
  const pieces = String(text || "").replace(/_/g, " ").split(",").map((part) => part.trim()).filter(Boolean);
  if (pieces.some((part) => LEGWEAR_NOT_WORN_OR_OPEN_RE.test(part))) return [];
  return pieces.filter((part) => FOOT_COVERING_LEGWEAR_RE.test(part));
}

// "group/couple/duo/trio" are only multi-person cues when they refer to people.
// A single-person prompt can legitimately contain "group of old books" or
// "a couple of lamps"; treating those as a cast used to bypass the single-body
// hosiery normalization and the ordinary foot guard.
function hasMultiPersonSubject(text) {
  const value = String(text || "");
  return /\b(?:[2-9]\d*\s*(?:girls?|boys?|women|men|people|characters?)|1[0-9]\d*\s*(?:girls?|boys?|women|men|people|characters?)|multiple\s+(?:girls|boys|women|men|people)|(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:adult\s+)?(?:women|girls|men|boys|people|characters?)|crowd)\b/i.test(value)
    || /(?:^|,\s*)(?:group|couple|duo|trio)(?=\s*(?:,|$))/i.test(value)
    || /\b(?:group|couple|duo|trio)\s+(?:of\s+)?(?:people|girls|women|men|boys|characters?|friends|students|adults)\b/i.test(value)
    || /\b(?:group|couple|duo|trio)\s+(?:photo|shot|portrait)\b/i.test(value);
}

function normalizeFootwearLegwearConflict(prompt, negative, styleId = "") {
  const text = String(prompt || "");
  // In a multi-person UltraReal scene one character can be barefoot while
  // another wears hosiery. Do not turn every bare foot into a stockinged foot.
  const multiSubject = hasMultiPersonSubject(text);
  if (multiSubject) return { prompt, negative };
  const covered = footCoveringLegwearPieces(text);
  if (!covered.length) return { prompt, negative };
  const bareClaim = /\b(?:barefooted|barefoot|bare[ -](?:feet|foot|toes?))\b|裸足|赤脚|光脚|赤足|光着脚/i;
  const alreadyNoShoes = /\bno shoes\b/i.test(text);
  if (!bareClaim.test(text) && !alreadyNoShoes) return { prompt, negative };
  let next = text
    .replace(/\bbare\s+(?:feet|foot|toes?)\b/gi, "hosiery-covered feet")
    .replace(/\bbarefooted\b/gi, "no shoes")
    .replace(/\bbarefoot\b/gi, "no shoes")
    .replace(/裸足|赤脚|光脚|赤足|光着脚/g, "不穿鞋");
  if (!/\bno shoes\b/i.test(next)) next += ", no shoes";
  if (bareClaim.test(text)) next += ", hosiery covering both feet and toes, legs and feet fully enclosed in legwear fabric, stocking-covered feet";
  // We explicitly requested no shoes (feet covered by hosiery). A stale "no shoes"
  // in the negative would fight that corrected intent, so remove only that token.
  let nextNeg = String(negative || "").split(",").map((part) => part.trim()).filter((part) => part && !/^(?:no shoes|shoeless|不穿鞋)$/i.test(part)).join(", ");
  if (bareClaim.test(text) && !/\bbarefoot\b/i.test(nextNeg)) nextNeg += `${nextNeg ? ", " : ""}barefoot, bare feet, bare toes, exposed toes, toeless legwear, open-toe hosiery`;
  return { prompt: next, negative: nextNeg };
}

// Counting digits is a weak prompt signal for diffusion models, especially on
// foreshortened soles. Reinforce both the positive structure and weighted negative
// only where feet/hands are prominent (or mismatched legwear is explicitly asked).
// These anchors complement, never replace, the existing foot/hand anatomy guards.
const FOOT_TOE_ANATOMY_POS = "two feet, ten toes, five distinct toes on each foot, one big toe and four smaller toes on each foot, individually separated toes, natural toe gaps, clearly defined toe pads, defined heels and arches, anatomically correct feet, (detailed toes:1.3), (five toes on each foot:1.3), detailed feet, separated toes, slightly spread toes, individual toe shapes";
const FOOT_TOE_ANATOMY_NEG = "(extra toes:1.35), (missing toes:1.35), (fused toes:1.35), (fewer toes:1.3), (more than five toes:1.3), (webbed toes:1.25), (mitten feet:1.25), (featureless soles:1.25), (toe buds:1.2), (merged toes:1.3), (blob toes:1.2), (deformed foot arches:1.2), (twisted feet:1.2), (toes fused together:1.4), (toes without gaps:1.25), (smooth mitten feet:1.3), (amputated toes:1.25), (extra digit:1.25), (missing digit:1.25), (geminated toes:1.2), (toe webs:1.25)";
// A face+foot close-up normally shows ONE raised foot. The generic "two feet,
// ten toes" anchor made realistic models pull a second giant foot into frame.
const SINGLE_FOOT_ANATOMY_POS = "one raised foot near her face, exactly one foot visible in frame, only one foot in this close-up, second foot out of frame, five individually shaped toes on the visible foot, one big toe and four smaller toes, natural toe gaps, natural arch, anatomically correct foot";
const SINGLE_FOOT_ANATOMY_NEG = "(extra feet:1.45), (second foot:1.4), (duplicate foot:1.45), (two feet in frame:1.4), (multiple soles:1.3), (extra toes:1.4), (missing toes:1.4), (fused toes:1.4), (deformed foot:1.35), (toe duplication:1.3), (more than five toes:1.35)";
function promptRequestsSingleFootCloseup(text) {
  const value = String(text || "");
  const closeup = /\b(?:face and foot close-up|foot focus|toe focus|feet focus|foot worship|licking (?:her |his |the )?foot)\b|\btoes? (?:near|at) (?:her |his |the )?mouth\b/i.test(value);
  const plural = /\b(?:both feet|two feet|ten toes|two soles|soles facing (?:the )?viewer|feet together|both soles)\b/i.test(value);
  return closeup && !plural;
}
// Explicit foot-focus / sole-display requests are an intentional anatomy
// study, not an ordinary grounded pose. Keep their toe structure guidance
// even when the rest of the realism pipeline is minimized.
function promptRequestsFootFocus(text) {
  return /\b(?:foot focus|feet focus|toe focus|foot close[- ]?up|feet close[- ]?up|close-up on feet|soles? (?:facing|toward) (?:the )?(?:viewer|camera)|feet raised toward (?:the )?(?:viewer|camera)|plantar view|foot anatomy study)\b/i.test(String(text || ""));
}
const HAND_FINGER_ANATOMY_POS = "anatomically correct hands, five distinct fingers on each visible hand, one thumb and four fingers on each hand, naturally separated fingers, clear knuckles, individual fingers with natural proportions, (detailed hands:1.25), (five fingers on each hand:1.25), well-formed fingers";
const HAND_FINGER_ANATOMY_NEG = "(extra fingers:1.35), (missing fingers:1.35), (fused fingers:1.35), (fewer fingers:1.25), (more than five fingers:1.25), (extra digits:1.25), (missing digits:1.25), (fused digits:1.25), (polydactyly:1.3), (webbed fingers:1.2), (extra thumbs:1.2), (extra hands:1.25), (deformed hands:1.3), (twisted fingers:1.25), (extra finger on one hand:1.2), (monkey hands:1.15)";
const ASYM_HOSIERY_POS = "mismatched stockings, two different stockings, one leg wearing one stocking and the other leg wearing a different stocking, only one stocking on each leg, different colored stockings on each leg, asymmetric hosiery on the two legs";
const ASYM_HOSIERY_WHITE_FISHNET_POS = "mismatched stockings, two different stockings, one leg wearing a white lace thighhigh stocking and the other leg wearing a black fishnet pantyhose stocking, only one white thighhigh, only one black fishnet leg, different colored stockings on each leg, asymmetric hosiery on the two legs";
const ASYM_HOSIERY_NEG = "(matching legwear:1.25), (symmetrical legwear:1.25), (identical stockings on both legs:1.3), (same stockings on both legs:1.3), (layered stockings:1.2), (double legwear:1.2)";
const ASYM_HOSIERY_WHITE_FISHNET_NEG = "(fishnet pattern on both legs:1.2), (white stockings on both legs:1.25), (fishnet over white stockings:1.2)";

function applyDigitAnatomyGuidance(prompt, negative, options = {}) {
  let p = String(prompt || "");
  let n = String(negative || "");
  const hosiery = footCoveringLegwearPieces(p);
  const skipUltraMultiFeet = Boolean(options.multiSubject) && String(options.styleId || "") === "ultrareal";
  const explicitFeet = /\b(?:feet|foot|toes?|soles?|barefoot|footwear|foot\s*focus|toe\s*focus|foot\s*close[- ]?up)\b|脚趾|脚掌|脚底|足部|裸足/i.test(p);
  const explicitHands = /\b(?:hands?|fingers?|thumbs?|palms?|wrists?)\b|手指|手掌|手势/i.test(p) && /\b(?:detailed hands|spread fingers|fingers? (?:spread|interlocked|crossed|visible)|hands? (?:visible|together|clasped|interlocked|on|over|in front|raised|forward)|palms? (?:facing|toward|up|down)|pointing|peace sign|v sign|rock gesture|clenched|holding|gripping|cupping|hands? around|hands? holding)\b|手指|手势|比耶|比心|托腮|握着的?|捧着|拿着|张开.*手指|交叉.*手指/i.test(p);
  if (explicitFeet && !options.skipFeet && !skipUltraMultiFeet) {
    if (options.multiSubject) {
      // Never say "two feet total" for a two-person image. Each person has two
      // feet; the legs/feet stay with their own body. UltraReal adds its fuller
      // group paragraph later, so this branch serves the other styles.
      p += ", each person has two feet with five toes per foot, natural foot anatomy, limbs attached to their own body";
      if (!n.includes("(extra toes:1.35)")) n = "(extra toes:1.35), (missing toes:1.35), (fused toes:1.35), (extra feet:1.35), (extra legs:1.35), (fused limbs:1.3), " + n;
    } else if (options.singleVisibleFoot) {
      if (!p.includes("exactly one foot visible in frame")) {
        p += ", " + SINGLE_FOOT_ANATOMY_POS;
        if (!n.includes("(second foot:1.4)")) n = SINGLE_FOOT_ANATOMY_NEG + ", " + n;
      }
    } else if (!p.includes("five distinct toes on each foot")) {
      p += ", " + FOOT_TOE_ANATOMY_POS + (hosiery.length ? ", hosiery tightly wrapped around each toe" : "");
      if (!n.includes("(extra toes:1.35)")) n = FOOT_TOE_ANATOMY_NEG + ", " + n;
    }
  }
  if (explicitHands && !p.includes("five distinct fingers on each visible hand")) {
    if (!options.skipHands) p += ", " + HAND_FINGER_ANATOMY_POS;
    if (!n.includes("(extra fingers:1.35)")) n = HAND_FINGER_ANATOMY_NEG + ", " + n;
  }
  // Only apply the mismatched-hosiery relation anchors when the prompt explicitly
  // asks for different stockings and at least one foot-covering garment is present.
  const askedMismatch = /\b(?:mismatched|asymmetrical|asymmetric|different|mismatch)\s+(?:legwear|stockings?|hosiery|tights?|thighhighs?|pantyhose)|\b(?:one|left)\s+(?:leg|foot).{0,80}\b(?:other|right)\s+(?:leg|foot)|\b(?:one leg|left leg).{0,50}(?:other leg|right leg)|鸳鸯袜|不同(?:的)?丝袜/i.test(p);
  const explicitPerLegHosiery = /\b(?:on|for|with|to)\s+(?:her |his |the )?(?:left|right)\s+(?:leg|thigh|foot)\b|\b(?:left|right)\s+(?:leg|thigh|foot)\s+(?:wears?|has|with)\b/i.test(p);
  if (hosiery.length && askedMismatch && !explicitPerLegHosiery && !options.multiSubject && !p.includes("asymmetric hosiery on the two legs")) {
    const whiteFishnet = /\bwhite\s+(?:lace\s+)?thighhighs?\b/i.test(p) && /\bfishnet\s+(?:pantyhose|thighhighs?|stockings?|tights)\b/i.test(p);
    p += ", " + (whiteFishnet ? ASYM_HOSIERY_WHITE_FISHNET_POS : ASYM_HOSIERY_POS);
    if (!n.includes("(matching legwear:1.25)")) n = ASYM_HOSIERY_NEG + (whiteFishnet ? ", " + ASYM_HOSIERY_WHITE_FISHNET_NEG : "") + ", " + n;
  }
  return { prompt: p, negative: n };
}

// Realistic models need a different kind of reinforcement than anime models.
// CFG-only was not enough; explicit natural-language anatomy helped ultrareal /
// real-simulation, while semi-real-simulation already duplicated a second woman
// when the long sentence was added. Keep the targeted sets separate.
const REALISM_FOOT_ANATOMY_POS = "Realistic human foot anatomy. Both feet are fully covered by their own separate stockings. Each foot has exactly five individually shaped toes inside the hosiery: one large big toe followed by four progressively smaller toes, with visible toe separations, natural toe pads, a normal heel and a natural arch. There are exactly two feet and two legs in the image, both attached to the same woman.";
const REALISM_FOOT_ANATOMY_NEG = "(fused toes:1.5), (missing toes:1.5), (extra toes:1.5), (webbed toes:1.4), (mitten feet:1.45), (featureless sole:1.4), (smooth featureless foot:1.35), (toes merged together:1.5), (toe buds:1.35), (blob foot:1.35), (malformed feet:1.4), (deformed foot structure:1.4), (cluster of toes:1.35), (extra toe:1.45), (missing toe:1.45), (polydactyly:1.4), (syndactyly:1.4), (duplicate foot:1.4), (extra foot:1.45), (third foot:1.45), (three feet:1.45), (four feet:1.45), (hand-foot:1.2)";
const SEMI_FOOT_WEIGHTS_POS = "(five distinct toes on each foot:1.45), (five visible toes on both feet:1.4), (individually separated toes:1.4), (realistic toes:1.3), (visible toe gaps:1.35), (correct number of toes:1.35), (natural toe proportions:1.3), (each toe clearly defined:1.3)";
const SEMI_FOOT_WEIGHTS_NEG = "(fused toes:1.6), (fused toe:1.55), (extra toes:1.55), (missing toes:1.55), (toe fusion:1.5), (toes merged together:1.55), (mitten feet:1.45), (webbed toes:1.4), (featureless sole:1.4), (toe buds:1.35), (fewer toes:1.45)";
const REALISM_SINGLE_SUBJECT_POS = "one adult woman, only one woman in frame, single person, solo female";
const ULTRAREAL_SINGLE_SUBJECT_POS = "one woman, only one woman in frame, single person, solo female";
const ULTRAREAL_NEUTRAL_SUBJECT_POS = "one female character, only one person in frame, single person, solo female";
const ULTRAREAL_INFANT_NEG = "(two babies:1.45), (two infants:1.45), (two toddlers:1.45), (multiple babies:1.45), (extra baby:1.4), (extra infant:1.4), (extra toddler:1.4)";
const REALISM_SINGLE_SUBJECT_NEG = "(two women:1.45), (two girls:1.45), (multiple women:1.45), (multiple girls:1.45), (duplicate woman:1.4), (cloned woman:1.35), (second woman:1.45), (extra person:1.4), (extra woman:1.4), (same woman shown twice:1.3), (twin women:1.35), (split screen:1.25), (mirrored people:1.25)";
const ULTRAREAL_FULL_BODY_POS = "(single continuous full-body frame:1.4), (one complete figure from head to toe:1.4), (full-length portrait:1.35), (whole body visible:1.3), (centered full-body framing:1.2), one unbroken scene, one complete person";

function promptRequestsSingleHuman(prompt) {
  const text = String(prompt || "");
  return /(^|,|\s)(solo|1girl|1boy)(,|\s|$)/i.test(text)
    || /\b(?:one|1|single)\s+(?:adult\s+)?(?:woman|girl|man|boy|person|female character)\b/i.test(text);
}

function applyRealismFootGuidance(prompt, negative, style, singleSubject = false, options = {}) {
  const id = String(style || "");
  let p = String(prompt || "");
  let n = String(negative || "");
  if (!REALISTIC_STYLE_IDS.has(id)) return { prompt: p, negative: n };
  const skipFootShowcase = options.skipFootShowcase === true;
  const hosiery = footCoveringLegwearPieces(p);
  const explicitFeet = /\b(?:feet|foot|toes?|soles?|barefoot|footwear)\b|脚趾|脚掌|脚底|足部|裸足/i.test(p);
  const multiSubject = hasMultiPersonSubject(p);
  // The renderer replaces 1girl/solo with a subject/alone phrase. For UltraReal
  // the subject may be neutral ("one female character") when age/build tags are
  // present, so a loli/child/baby request is not turned into "one woman".
  // A tail-position natural sentence plus immediately-prefixed weighted negative
  // was the combination that held single-subject on the hard seed.
  if (singleSubject && !options.skipSubjectAnchor && !p.includes("only one woman in frame") && !p.includes("only one person in frame")) {
    const ultraAnchor = UltrarealTuning.usesNeutralSubject(p) ? ULTRAREAL_NEUTRAL_SUBJECT_POS : ULTRAREAL_SINGLE_SUBJECT_POS;
    p += ", " + (id === "ultrareal" ? ultraAnchor : REALISM_SINGLE_SUBJECT_POS);
  }
  const negativePrefixes = [];
  if (hosiery.length && explicitFeet && !multiSubject && !skipFootShowcase) {
    if (id === "semi-real-simulation" && !p.includes("(five visible toes on both feet:1.4)")) {
      p += ", " + SEMI_FOOT_WEIGHTS_POS;
      negativePrefixes.push(SEMI_FOOT_WEIGHTS_NEG);
    } else if (id !== "semi-real-simulation" && !p.includes("Realistic human foot anatomy.")) {
      p += ", " + REALISM_FOOT_ANATOMY_POS;
      negativePrefixes.push(REALISM_FOOT_ANATOMY_NEG);
    }
  }
  if (singleSubject && !n.includes("(two women:1.45)")) {
    negativePrefixes.push(id === "ultrareal" && UltrarealTuning.usesInfantSubject(p)
      ? `${ULTRAREAL_INFANT_NEG}, ${REALISM_SINGLE_SUBJECT_NEG}`
      : REALISM_SINGLE_SUBJECT_NEG);
  }
  if (negativePrefixes.length) n = negativePrefixes.join(", ") + ", " + n;
  return { prompt: p, negative: n };
}

const REALISTIC_STYLE_IDS = new Set(["real-simulation", "semi-real-simulation", "ultrareal"]);
// 0.7.7: fine-texture shares the realistic model family (Anima + skin/material
// LoRAs) and also suffered from the old toe-showcase stack. Keep this set
// separate from REALISTIC_STYLE_IDS so photography-only realism prose, blush
// replacement and single-subject photography anchors are not added to it.
const ORDINARY_FOOT_GUARD_STYLE_IDS = new Set([...REALISTIC_STYLE_IDS, "fine-texture"]);
// UltraReal is a standalone finetune. The old global 25D/手动 LoRA fallback
// contaminated it (and made its metadata lie), so it must never inherit it.
const NO_GLOBAL_LORA_STYLES = new Set(["ultrareal", "real-simulation", "semi-real-simulation"]);
const REAL_ANATOMY_POS = "anatomically correct human body, natural human anatomy, exactly two arms, exactly two legs, exactly two hands, exactly two feet, five fingers per hand, five toes per foot, accurate limb count, coherent joints, natural joint articulation";
const REAL_ANATOMY_NEG = "bad anatomy, bad hands, bad feet, extra fingers, missing fingers, fused fingers, extra toes, missing toes, fused toes, deformed hands, deformed feet, deformed limbs, extra limbs, extra hands, extra arms, extra legs, extra feet, multiple limbs, twisted limbs, fused limbs, missing limbs, malformed hands, malformed feet, polydactyly, duplicate feet, duplicate limbs";

// 现实系画风的风险镜头/姿态人体结构保护。只追加结构约束，不改模型/LoRA/画风词。
function applyRealSimulationSafetyGuard(prompt, negative, style, externalMultiple = false) {
  if (!REALISTIC_STYLE_IDS.has(String(style || ""))) return { prompt, negative };
  let nextPrompt = prompt;
  let nextNegative = negative;
  let scoreTail = "";
  if (String(style || "") === "ultrareal" && nextPrompt.endsWith(", @2025 score_8")) {
    scoreTail = ", @2025 score_8";
    nextPrompt = nextPrompt.slice(0, -scoreTail.length);
  }
  const base = String(nextPrompt || "");
  const coveredLegwear = footCoveringLegwearPieces(base).length > 0;
  const multiplePeople = externalMultiple || /\b(?:2girls|2boys|3girls|3boys|two (?:women|girls|men|boys|people)|three (?:women|girls|men|boys|people)|multiple (?:girls|boys|women|men)|couple|group|duo|trio)\b/i.test(base);
  const unusualCamera = /\b(?:low[- ]angle|high[- ]angle|dutch|tilt(?:ed)?(?: angle)?|fisheye|wide[- ]angle|worm'?s[- ]eye|bird'?s[- ]eye|overhead|top[- ]down|bottom[- ]up|from below|from above|from behind|foreshorten\w*|extreme perspective|extreme angle)\b/i.test(base);
  const acrobaticPose = /\b(?:handstand|backbend|cartwheel|somersault|bridge|squat\w*|crouch\w*|kneel\w*|arched|twisted pose|lying on her back|arms raised|legs raised|legs spread)\b/i.test(base);
  // A face-and-foot close-up is already a complete composition. Treating it as
  // an acrobatic full-body shot created contradictory prompts ("full-body shot"
  // plus "extreme close-up") and made the model invent extra feet/limbs.
  const explicitFaceFootCloseup = /\b(?:face and foot close-up|face focus|foot focus|toe focus|feet focus|close-up on feet|foot worship|licking (?:her |his |the )?foot)\b|\btoes? (?:near|at) (?:her |his |the )?mouth\b/i.test(base);
  const closeUpFramed = /\bclose[- ]?up\b|\b(?:face|foot|toe|feet) focus\b/i.test(base);
  const fullBodyPose = /\b(?:standing|sitting|seated|lying|(?:squat|crouch|kneel)\w*|handstand|bridge|legs? (?:spread|raised|bent)|feet (?:planted|on (?:the )?(?:floor|ground))|full[- ]?body)\b/i.test(base);
  if (unusualCamera || acrobaticPose) {
    // 多人合图时不能强行写“恰好两臂两腿”；只加不涉及数量的通用结构约束。
    // 特写镜头中只要求自然解剖，不强塞“恰好两条腿/两只脚”，否则模型会为了
    // 满足数量提示把镜头拉远并重造全身。
    const exactCounts = !explicitFaceFootCloseup && (!closeUpFramed || acrobaticPose);
    nextPrompt += multiplePeople || !exactCounts
      ? ", anatomically correct human anatomy, natural joint articulation, natural hands and feet"
      : ", " + REAL_ANATOMY_POS;
    nextNegative += multiplePeople
      ? ", bad anatomy, deformed hands, deformed feet, extra fingers, fused fingers, extra toes, fused toes, twisted limbs"
      : ", " + REAL_ANATOMY_NEG;
  }
  // 极端机位 + close-up 与“深蹲/倒立/脚踩地”全身姿态并存时，模型常为满足 close-up
  // 另画一对脚底（出现 4 只脚）。把镜头改为 full-body shot 并明确两脚平放、腿连髋。
  if (unusualCamera && /\bclose[- ]?up\b/i.test(base) && !explicitFaceFootCloseup
      && (acrobaticPose || fullBodyPose)
      && /\b(?:squat\w*|crouch\w*|kneel\w*|handstand|bridge|feet|foot|toes|legs?|knees?|full[- ]body)\b/i.test(base)) {
    nextPrompt = nextPrompt.replace(/\bclose[- ]?up\b/gi, "full-body shot");
    nextPrompt += coveredLegwear
      ? ", full-body shot showing the entire body from head to toe, exactly two hosiery-covered feet resting flat on the floor beneath her, toes enclosed by the stockings, legs naturally attached to her hips"
      : ", full-body shot showing the entire body from head to toe, exactly two bare feet resting flat on the floor beneath her, legs naturally attached to her hips";
    nextNegative += coveredLegwear
      ? ", extra feet, extra legs, soles facing camera, feet lifted toward camera, feet in foreground, barefoot, bare feet, bare toes, exposed toes, toeless legwear"
      : ", extra feet, extra legs, soles facing camera, feet lifted toward camera, feet in foreground";
  }
  return { prompt: nextPrompt + scoreTail, negative: nextNegative };
}

// Reference-image foot close-up guard. Bare foot-focus tags + tongue-out + barefoot
// are ambiguous for Anima: without a layout anchor it tends to draw two huge soles,
// an invented seated pose, or malformed toes. Only this explicit evidence cluster
// is affected; ordinary foot/barefoot prompts are untouched.
const FOOT_CLOSEUP_NEG = "extra toes, missing toes, fused toes, extra feet, extra legs, duplicate feet, overlapping feet, two soles facing viewer, multiple soles, feet filling frame, polydactyly, deformed feet, deformed toes, toe duplication, more than five toes on a foot, club foot, missing toes, only one toe, toes merged into a point, no visible toes";
const FOOT_GUARD_REAL_STYLES = new Set(["real-simulation", "semi-real-simulation", "ultrareal"]);
function applyFootCloseupGuard(prompt, negative, style = "") {
  const text = String(prompt || "");
  const hasFocus = /\b(?:foot focus|toe focus|feet focus|foot worship|licking foot)\b/i.test(text);
  const hasTongue = /\b(?:tongue out|licking)\b/i.test(text);
  const hasBare = /\b(?:barefoot|bare foot|bare feet|soles|toes)\b/i.test(text);
  if (!hasFocus || !hasTongue || !hasBare) return { prompt, negative };
  const realPrompt = FOOT_GUARD_REAL_STYLES.has(String(style || ""));
  let nextPrompt = text;
  let nextNegative = String(negative || "");
  if (!nextPrompt.toLowerCase().includes("face and foot close-up")) {
    const anchors = [];
    // Keep the historical reference-image layout for illustration/2.5D presets.
    // Realistic presets must not overwrite explicit composition or invent props:
    // a face+foot close-up with "holding a hair styling tool" used to receive a
    // second, unrequested high-heeled shoe and a conflicting side-view anchor.
    const detailedComposition = /\bclose[- ]?up\b|\bface focus\b|\bvertical composition\b|\bfrom below\b|\blooking at viewer\b|\btoes? (?:near|at) (?:her |his |the )?mouth\b/i.test(text);
    if (!realPrompt || !detailedComposition) {
      anchors.push(
        "extreme close-up", "face and foot close-up", "from side", "one bare foot raised near her face",
        "sole facing viewer", "all five toes visible", "toes pointing up", "tongue touching the sole of her foot",
      );
    }
    // Never invent a held shoe when the user already assigned the hand(s) to
    // something else, or when footwear was never mentioned.
    const hasShoeEvidence = /\b(?:black footwear|black high heels?|black shoes?|high[- ]?heels?|heels?|shoes?|footwear|strappy heels|unworn shoes)\b/i.test(text);
    const alreadyHolding = /\bholding\b/i.test(text);
    if (realPrompt ? (hasShoeEvidence && !alreadyHolding) : true) {
      anchors.push(/\bblack (?:footwear|high heels|shoes)\b/i.test(text)
        ? "holding a single black high-heeled shoe in her hand"
        : "holding a single high-heeled shoe in her hand");
    }
    if (/\b(?:purple nails|purple nail polish|purple fingernails)\b/i.test(text) && (!realPrompt || !/purple nail polish/i.test(nextPrompt))) anchors.push("purple nail polish");
    if (/\b(?:heart-shaped|symbol-shaped) pupils\b/i.test(text) && (!realPrompt || !/heart-shaped pupils/i.test(nextPrompt))) anchors.push("heart-shaped pupils");
    anchors.push("anatomically correct foot with five naturally separated toes");
    nextPrompt += ", " + anchors.join(", ");
  }
  if (!nextNegative.includes("more than five toes on a foot")) nextNegative = `${FOOT_CLOSEUP_NEG}, ${nextNegative}`;
  return { prompt: nextPrompt, negative: nextNegative };
}

const ULTRA_TRIGGER_TAG_RE = /(^|,\s*)@2025\s+score_8(?=\s*(?:,|$))/gi;
function normalizeUltrarealTrigger(prompt, negative) {
  const strip = (text) => String(text || "")
    .replace(ULTRA_TRIGGER_TAG_RE, "$1")
    .replace(/,\s*,/g, ", ")
    .replace(/^,\s*/, "").replace(/,\s*$/, "")
    .trim();
  const positive = strip(prompt);
  return { prompt: positive ? `${positive}, @2025 score_8` : "@2025 score_8", negative: strip(negative) };
}

// 0.7.4: realistic finetunes and skin-detail LoRAs read "blush" and related
// flushed-face cues as a strong red mass and often render it like a burn. For
// the three realistic styles only, replace bare color tags with a restrained
// natural-language cheek-color description. Emotion/expression tags such as
// shy, embarrassed, bashful, flustered and ahegao are kept (only the explicit
// cheek-redness color tags are replaced), so shyness or any other requested
// expression is not erased. The user's original keywords stay untouched in the
// project; this is final generation guidance only.
const REALISTIC_BLUSH_MARKER = "Healthy natural pink cheek color";
const REALISTIC_BLUSH_TAG_RE = /^(?:light |slight |subtle |soft |faint |heavy |strong |intense |deep |full[- ]face )?(?:blush|blushing|flushed|flushed cheeks|flushed face|rosy cheeks|red cheeks|red face|tomato face|shy blush)$|^(?:微微)?脸红$|^害羞脸红$|^满脸通红$|^羞得满脸通红$|^绯红$|^潮红$/i;
const REALISTIC_BLUSH_NEG = "(sunburn:1.3), (windburn:1.25), (skin rash on face:1.3), (rosacea:1.3), (allergic skin reaction:1.25), (inflamed red skin:1.3), (blotchy red patches:1.3), (redness across the whole face:1.3), (red forehead and chin:1.25), (red ears and nose:1.2), (over-saturated red skin:1.25), (harsh red makeup:1.2), (clown blush:1.2)";
function applyRealisticBlushGuidance(prompt, negative, styleId = "") {
  const id = String(styleId || "");
  const raw = String(prompt || "");
  const neg = String(negative || "");
  if (!REALISTIC_STYLE_IDS.has(id) || !raw || raw.includes(REALISTIC_BLUSH_MARKER)) return { prompt: raw, negative: neg };
  if (!/\b(?:blush(?:ing)?|flushed(?:\s+(?:face|cheeks))?|rosy cheeks|red cheeks|red face|tomato face|shy(?:ness)?|bashful|embarrassed|flustered|ahegao|torogao)\b|脸红|脸颊(?:微微)?泛红|满脸通红|羞红|绯红|害羞|尴尬|慌张|阿黑颜|潮红/i.test(raw)) return { prompt: raw, negative: neg };
  const heavy = /\b(?:heavy|strong|intense|deep|full[- ]face)\s+blush\b|flushed face|red face|tomato face|满脸通红|羞得满脸通红|潮红/i.test(raw);
  const light = /\b(?:light|slight|subtle|soft|faint)\s+blush\b|微微泛红|微微脸红/i.test(raw);
  const kept = raw.split(",").map((part) => part.trim()).filter(Boolean).map((piece) => piece
    .replace(/羞得满脸通红|满脸通红|潮红/g, "双颊自然泛着柔和的淡粉色")
    .replace(/脸颊(?:微微)?泛红|微微脸红|微微泛红|羞红|绯红/g, "双颊带着很淡的自然粉色")
    .replace(/害羞脸红|脸红/g, "双颊泛着柔和自然的淡粉色")).filter((piece) => {
    const key = piece.toLowerCase().replace(/^\(+/, "").replace(/\)+$/, "").replace(/:\s*-?\d+(?:\.\d+)?$/, "").trim();
    return !REALISTIC_BLUSH_TAG_RE.test(key);
  });
  const phrase = heavy
    ? `${REALISTIC_BLUSH_MARKER}: natural rosy-pink cheeks with a clearly visible soft pink cheek tint on both cheeks, a gentle healthy appearance with low saturation and soft blended edges, slightly stronger natural warmth across the cheekbones and the bridge of the nose; the rest of the face keeps normal natural skin tone, never a red burn, rash, or skin irritation.`
    : light
      ? `${REALISTIC_BLUSH_MARKER}: natural rosy-pink cheeks, a very faint warm-pink cheek tint barely visible on both cheeks, gentle healthy appearance with low saturation and soft blended edges; the rest of the face keeps normal natural skin tone, healthy and subtle.`
      : `${REALISTIC_BLUSH_MARKER}: natural rosy-pink cheeks, a soft pink cheek tint clearly visible on both cheeks, gentle healthy appearance with low saturation and soft blended edges; the rest of the face keeps normal natural skin tone, never a red burn, rash, or skin irritation.`;
  return {
    prompt: [...kept, phrase].join(", ").replace(/,\s*,/g, ", ").replace(/^,\s*/, "").trim(),
    negative: neg ? `${REALISTIC_BLUSH_NEG}, ${neg}` : REALISTIC_BLUSH_NEG,
  };
}

// 0.7.4: in ordinary poses the realistic styles were being told to emphasize
// "detailed feet/toes/soles". The model obeyed by lifting a foot to present it
// to the camera. 0.7.7 extends this ordinary-pose guard to fine-texture and
// drops the requirement for an explicit standing/sitting verb: a plain full-body
// request with stockings is still an ordinary pose. Explicit foot focus, soles
// toward the viewer, raised/crossed legs and acrobatic poses remain exempt.
const GROUNDED_FRAME_RE = /\b(?:full[- ]?body|whole body|entire body|head[- ]to[- ]toe|from head to toe|feet?|foot|barefoot|toes?|soles?|footwear|hosiery|thigh[-_ ]?highs?|pantyhose|stockings?|tights?|socks?|shoes?|boots?)\b|脚|足|裸足|鞋|袜/i;
const GROUNDED_EXCEPTION_RE = /\b(?:foot\s*focus|toe\s*focus|feet\s*focus|foot close[- ]?up|feet close[- ]?up|close-up on feet|foot worship|licking (?:her |his |the )?(?:foot|feet|toes)|soles?\s+(?:facing|toward|to|at|visible|shown|presented)|showing (?:the )?soles|presenting (?:her |his )?(?:foot|feet)|(?:raised|lifted|up) (?:leg|legs|foot|feet)|(?:raise|lift)(?:ed|s|ing)? (?:her |his |one |a |both )?(?:leg|legs|foot|feet)|legs? (?:up|raised|lifted|in the air|forward|toward (?:the )?(?:viewer|camera|screen)|bent|folded|tucked|crossed|spread|stretched|extended|straightened|out)|knees? (?:up|drawn|bent|crossed|folded|tucked)|kneel\w*|squat\w*|crouch\w*|handstand|backbend|cartwheel|somersault|bridge pose|acrobatic|yoga(?:\s+pose)?|running|jogging|dancing|swimming|climbing|falling|lying|prone|supine|reclining|reclined|cross-legged|floating|jump\w*|leap\w*|flying|suspended|tiptoe|tiptoes|on one leg|standing on (?:one|her|his|a single) (?:leg|foot)|crossed legs|bare feet? (?:forward|up)|feet? (?:forward|up|raised|lifted|in the air|toward (?:the )?(?:viewer|camera|screen))|toes? (?:toward|at|near) (?:the )?(?:viewer|camera|screen|foreground)|toes? in (?:the )?foreground|kick\w*|ballet)\b/i;
const GROUNDED_EXCEPTION_ZH_RE = /低角度|低机位|仰拍|俯拍|鱼眼|广角|特写|脚底朝|脚掌朝|脚底对|脚尖朝(?:着)?镜头|抬脚|举脚|翘脚|跺脚|展示(?:脚|足)|脚底(?:特写|可见)|单脚站|踮脚|跳跃|蹲|跪/;
const GROUNDED_CAMERA_RE = /\b(?:low[- ]angle|high[- ]angle|dutch(?: angle)?|tilt(?:ed)?(?: angle)?|fisheye|wide[- ]angle|worm'?s[- ]eye|bird'?s[- ]eye|overhead|top[- ]down|bottom[- ]up|from below|from above|from behind|foreshorten\w*|extreme perspective|extreme angle|close[- ]?up)\b/i;
const GROUNDED_NEG = "(feet lifted toward the camera:1.3), (feet raised toward the viewer:1.3), (soles facing the camera:1.3), (soles presented to the viewer:1.25), (foot close-up:1.2), (foot in the foreground:1.25), (leg raised toward the camera:1.2), (floating feet:1.2)";
const GROUNDED_FOOT_TOPIC_RE = /\b(?:feet?|toes?|soles?|barefoot|footwear|shoes?|boots?|socks?|stockings?|thigh[-_ ]?highs?|pantyhose|tights?|hosiery|legwear)\b|脚|足|裸足|鞋|袜/i;
const GROUNDED_NO_DEFAULT_SHOES_RE = /\b(?:bed|bedroom|bath|bathroom|shower|pool|swim(?:ming)?|beach|ocean|seaside|sand|yoga|massage|spa)\b|床|卧室|浴室|浴缸|淋浴|泳池|游泳|海滩|海边|沙滩|瑜伽|按摩/i;
// 0.7.9: lying/sitting/bed scenes that merely include the feet are NOT foot
// close-ups. They still must not receive the old ten-toes/detailed-feet stack,
// but they must not get the "feet planted beneath the body" stance sentence
// either. Suppression and stance are therefore separate decisions.
const FOOT_SHOWCASE_EXCEPTION_RE = /\b(?:foot\s*focus|toe\s*focus|feet\s*focus|foot close[- ]?up|feet close[- ]?up|close-up on feet|foot worship|licking (?:her |his |the )?(?:foot|feet|toes)|soles?\s+(?:facing|toward|to|at|visible|shown|presented)|showing (?:the )?soles|presenting (?:her |his )?(?:foot|feet)|foot in (?:the )?foreground|feet? (?:toward|at|near) (?:the )?(?:viewer|camera|screen)|toes? (?:toward|at|near|in) (?:the )?(?:viewer|camera|screen|foreground))\b/i;
const FOOT_SHOWCASE_EXCEPTION_ZH_RE = /脚趾?特写|足部特写|脚底朝|脚掌朝|脚底对|脚尖朝(?:着)?镜头|展示(?:脚|足)|脚底(?:特写|可见)|脚在(?:前景|最前)/;
function shouldSuppressOrdinaryFootShowcase(prompt, styleId = "") {
  const id = String(styleId || ""), text = String(prompt || "");
  if (!ORDINARY_FOOT_GUARD_STYLE_IDS.has(id) || !text) return false;
  if (hasMultiPersonSubject(text)) return false;
  // Do not inject foot-related prose into a prompt that never mentioned feet,
  // footwear, hosiery or legwear. Doing so primes the model to make feet/soles
  // prominent even when the user asked only for a seated/standing portrait.
  if (!GROUNDED_FOOT_TOPIC_RE.test(text) || !GROUNDED_FRAME_RE.test(text)) return false;
  if (FOOT_SHOWCASE_EXCEPTION_RE.test(text) || FOOT_SHOWCASE_EXCEPTION_ZH_RE.test(text)) return false;
  return true;
}
// When a realistic full-body scene never mentions feet, footwear or hosiery,
// UltraReal/Anima defaults to bare feet and can even put them on furniture.
// A small, early, ordinary-clothing default fixes the observed composition
// without adding any toe/anatomy showcase or overriding explicit foot requests.
function addGroundedShoeDefault(prompt, styleId = "", multiRequested = false) {
  const id = String(styleId || ""), text = String(prompt || "");
  if (multiRequested || !REALISTIC_STYLE_IDS.has(id) || !text) return text;
  if (GROUNDED_FOOT_TOPIC_RE.test(text) || GROUNDED_NO_DEFAULT_SHOES_RE.test(text)) return text;
  if (!/\bfull[- ]?body\b|全身/i.test(text)) return text;
  if (!/\b(?:standing|sitting|seated|walking|stepping|waiting)\b|站立|站着|坐着|坐在|坐着|行走|走路/i.test(text)) return text;
  if (GROUNDED_EXCEPTION_RE.test(text) || GROUNDED_EXCEPTION_ZH_RE.test(text) || GROUNDED_CAMERA_RE.test(text)) return text;
  const subject = /\b(?:one|1)\s+(?:adult\s+)?(?:woman|female character)\b/i;
  if (!subject.test(text)) return text;
  return text.replace(subject, (match) => `${match}, wearing simple closed-toe shoes with both feet flat on the floor,`);
}
function isRealisticGroundedPose(prompt, styleId = "") {
  const id = String(styleId || ""), text = String(prompt || "");
  if (!ORDINARY_FOOT_GUARD_STYLE_IDS.has(id) || !text) return false;
  if (hasMultiPersonSubject(text)) return false;
  if (!GROUNDED_FOOT_TOPIC_RE.test(text) || !GROUNDED_FRAME_RE.test(text)) return false;
  if (GROUNDED_EXCEPTION_RE.test(text) || GROUNDED_EXCEPTION_ZH_RE.test(text) || GROUNDED_CAMERA_RE.test(text)) return false;
  return true;
}
function applyGroundedStanceGuidance(prompt, negative, styleId = "") {
  const raw = String(prompt || ""), neg = String(negative || "");
  if (!isRealisticGroundedPose(raw, styleId) || raw.includes("natural grounded foot placement")) return { prompt: raw, negative: neg };
  // Idempotent even when the positive posture prose is intentionally omitted
  // (minimal realistic path): a second call must not duplicate the negative.
  if (neg.includes("(feet lifted toward the camera:1.3)")) return { prompt: raw, negative: neg };
  // UltraReal's renderer now writes a natural-language scene that already
  // contains the requested grip/foot placement. Do not append another
  // paragraph of posture prose on top of it; keep only the negative guards.
  const realisticMinimal = REALISTIC_STYLE_IDS.has(String(styleId || "")) && !hasMultiPersonSubject(raw);
  const moving = /\b(?:walking|steps?|stepping|striding)\b|行走|走路/i.test(raw);
  const defaultShoes = /wearing simple closed-toe shoes with both feet flat on the floor/i.test(raw);
  const phrase = moving
    ? "natural grounded foot placement for the requested action, feet stay beneath the body in normal stepping contact with the supporting surface and are never lifted toward the camera; no foot is presented sole-first to the viewer."
    : "natural grounded foot placement for the requested pose, both feet rest naturally in their normal position on the supporting surface beneath the body, feet stay down and are never lifted toward the camera; no foot is presented sole-first to the viewer.";
  const fullBody = /\bfull[- ]?body\b|全身/i.test(raw);
  const defaultExtras = defaultShoes
    ? ", (one bare foot:1.4), (single visible bare foot:1.4), (mismatched shoes:1.35), (one shoe missing:1.4), (one foot shod and one foot bare:1.4), (asymmetrical footwear:1.3)"
    : "";
  const frameExtras = fullBody
    ? ", (cropped head:1.45), (cut off head:1.45), (head out of frame:1.4), (face out of frame:1.4), (top of head cropped:1.35), (feet cut off:1.3)"
    : "";
  return {
    prompt: realisticMinimal ? raw : `${raw.replace(/,\s*$/, "")}, ${phrase}`,
    negative: `${GROUNDED_NEG}${defaultShoes ? ", (barefoot:1.45), (bare feet:1.45), (bare toes:1.35), (shoes off:1.3), (removed shoes:1.3), (feet in the foreground:1.4), (soles facing the viewer:1.4), (feet on furniture:1.35), (legs crossed:1.3), (cross-legged:1.3)" : ""}${defaultExtras}${frameExtras}${neg ? ", " + neg : ""}`,
  };
}

function buildWorkflow(config, payload, initImageName = "", characterImageName = "", textureImageName = "") {
  const width = Math.max(256, Math.min(2048, Number(payload.width) || 1024));
  const height = Math.max(256, Math.min(2048, Number(payload.height) || 1024));
  const steps = Math.max(1, Math.min(80, Number(payload.steps) || config.steps || 30));
  const cfg = Math.max(1, Math.min(20, Number(payload.cfg) || config.cfg || 4));
  const batch = Math.max(1, Math.min(10, Number(payload.batch) || 1));
  const hires = Boolean(payload.hires);
  const hiresScale = Math.max(1.1, Math.min(2, Number(payload.hiresScale) || config.hiresScale || 1.5));
  const hiresSteps = Math.max(4, Math.min(30, Number(payload.hiresSteps) || config.hiresSteps || 10));
  const modelMode = String(payload.modelMode || config.modelMode || "anima");
  const checkpoint = String(payload.checkpoint || config.checkpoint || "");
  const useCheckpoint = modelMode === "checkpoint" && checkpoint;
  const styleId = String(payload.style || "").trim();
  const styleTune = LumenStyleTuning.style(styleId);
  const legacyStyle = Boolean(styleTune.legacy);
  const freeformStyle = Boolean(styleTune.freeform);
  const samplerName = String(payload.sampler || (!legacyStyle && styleTune.sampler) || config.sampler || (useCheckpoint ? "euler" : "er_sde"));
  const schedulerName = String(payload.scheduler || (!legacyStyle && styleTune.scheduler) || config.scheduler || "simple");
  const seed = Number.isFinite(Number(payload.seed)) && Number(payload.seed) >= 0
    ? Math.floor(Number(payload.seed))
    : Math.floor(Math.random() * 2 ** 31);
  let prompt = String(payload.prompt || "").trim();
  let negative = String(payload.negative || "worst quality, low quality, blurry, jpeg artifacts").trim();
  const CENSOR_TAGS = ["censored", "mosaic censoring", "bar censor", "pixelated", "pixelation", "censor bar", "mosaic"];
  // 多角色同框：渲染端会传精确人数；超过 6 人的尽力模式也要走多人人数与
  // 外观保护，否则后面的单人外观注入会把第一个角色的特征套到整张图。
  const multiRequested = Math.max(0, Number(payload.multiCharacterCount) || 0) >= 2
    || /\b(?:[2-9]\d*\s*(?:girls?|boys?|women|men|people|characters?)|multiple\s+(?:girls|boys|women|men|people)|(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:adult\s+)?(?:women|girls|men|boys|people|characters?))\b/i.test(prompt)
    || /(?:^|,\s*)(?:group|couple|duo|trio)(?=\s*(?:,|$))/i.test(prompt);
  // Realism single-person policy (0.7.9): trust the natural-language scene
  // instead of piling legacy anchors onto it.
  const realisticMinimal = REALISTIC_STYLE_IDS.has(styleId) && !multiRequested;

// 单人硬约束：声明 solo/1girl 时把「多人」负面前置
  // （负面太长会被编码器截断，放末尾等于没写）
  // 始终不打码：移除 safe 与所有打码相关词，并反向压制模型自带的打码倾向
  prompt = prompt.replace(/(^|,\s*)safe(,|$)/gi, "$1$2").replace(/,\s*,/g, ",").replace(/^,\s*/, "").trim();
  {
    const stripCensor = (text) => {
      let out = String(text || "");
      for (const tag of CENSOR_TAGS) {
        out = out.replace(new RegExp(`(^|,\\s*)${tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(,|$)`, "gi"), "$1$2");
      }
      return out.replace(/,\s*,/g, ",").replace(/^,\s*/, "").replace(/,\s*$/, "").trim();
    };
    prompt = stripCensor(prompt);
    negative = stripCensor(negative);
    if (!/(^|,\s*)uncensored(,|$)/i.test(negative)) {
      negative += ", censored, mosaic censoring, pixelated, censor bar";
    }
  }

  // 人数一致性：多人请求时不注入「多人」负面，并删掉矛盾的 solo / 1girl
  if (multiRequested) {
    prompt = prompt
      .replace(/(^|,\s*)solo(,|$)/gi, "$1$2")
      .replace(/(^|,\s*)1girl(,|$)/gi, "$1$2")
      .replace(/(^|,\s*)1boy(,|$)/gi, "$1$2")
      .replace(/,\s*,/g, ",").replace(/^,\s*/, "").replace(/,\s*$/, "").trim();
    // 反向：负面里如果写了人数限制，删掉，否则模型被要求「不要两个人」
    negative = negative
      .replace(/(^|,\s*)(2girls|2boys|multiple girls|multiple boys|crowd|duplicate)(,|$)/gi, "$1$2")
      .replace(/,\s*,/g, ",").replace(/^,\s*/, "").replace(/,\s*$/, "").trim();
  }
  // ⓪ 清洗：粘进来的 JSON、负向段、人数冲突、多余角色
  try {
    const cleaned = sanitizePromptText(prompt, negative);
    prompt = cleaned.prompt;
    negative = cleaned.negative;
    if (cleaned.extractedJson) {
      try { send("flow:progress", { stage: "已从粘贴的 JSON 中提取提示词", progress: 0.02 }); } catch {}
    }
    if (cleaned.droppedCharacters?.length) {
      try { send("flow:progress", { stage: `单人请求：已移除多余角色 ${cleaned.droppedCharacters.join(", ")}`, progress: 0.03 }); } catch {}
    }
  } catch {}

  // ⓪a A grounded full-body request that says nothing about feet/footwear/hosiery
  // used to get bare feet placed on furniture by the finetune. Default ordinary
  // shoes early (not at the tail) and keep every explicit foot request untouched.
  if (!multiRequested) prompt = addGroundedShoeDefault(prompt, styleId, multiRequested);

  // ⓪b "barefoot + thighhighs/pantyhose/stockings" means no shoes with hosiery-covered
  // toes, never stocking legs ending in naked feet. Normalize before anatomy guards
  // and foot-detail additions (which would otherwise reinforce exposed toes).
  {
    const legwear = normalizeFootwearLegwearConflict(prompt, negative, styleId);
    prompt = legwear.prompt;
    negative = legwear.negative;
  }

  // ① 用角色库里的外观强制纠正提示词（手写也能生效）
  try {
    // 单角色才可以从内置库取第一行并注入外观；多角色直接使用渲染端已
    // 分角色绑定的提示词，否则会把第一个角色的发色/瞳色复制到整张图。
    if (!multiRequested) {
      const matched = analyzeCharacterTraits(prompt).rows || [];
      if (matched.length) {
        const result = injectAppearance(prompt, matched[0].tags);
        prompt = result.prompt;
      }
    }
  } catch {}

  // 角色设定禁止的特征（兽耳/尾巴/异瞳…）：从正向删掉，写进负面
  {
    const fromPayload = Array.isArray(payload.forbiddenTags)
      ? payload.forbiddenTags.map((tag) => String(tag || "").trim().toLowerCase()).filter(Boolean)
      : [];
    let fromCatalog = [];
    try {
      fromCatalog = multiRequested ? [] : analyzeCharacterTraits(prompt).forbidden;
    } catch {
      fromCatalog = [];
    }
    const forbidden = [...new Set([...fromPayload, ...fromCatalog])];
    if (forbidden.length) {
      let cleaned = prompt;
      for (const tag of forbidden) {
        const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        cleaned = cleaned.replace(new RegExp(`(^|,\\s*)${escaped}(,|$)`, "gi"), "$1$2");
      }
      prompt = cleaned.replace(/,\s*,/g, ",").replace(/^,\s*/, "").replace(/,\s*$/, "").trim();
      const missing = forbidden.filter((tag) => !new RegExp(`(^|,\\s*)${tag}(,|$)`, "i").test(negative));
      if (missing.length) negative = `${missing.join(", ")}, ${negative}`;
    }
  }

  if (!multiRequested && /(^|,|\s)(solo|1girl|1boy)(,|\s|$)/i.test(prompt)) {
    // 单人请求：加重反群像权重
    const antiCrowd = ["multiple girls:1.35", "2girls:1.35", "crowd:1.25", "background characters:1.25", "character sheet:1.2"];
    for (const tag of antiCrowd) {
      if (!new RegExp(`(^|,\\s*)${tag.split(":")[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s*:|,|$)`, "i").test(negative)) {
        negative = `${tag}, ${negative}`;
      }
    }
  }

  const soloRequested = !multiRequested && /(^|,|\s)(solo|1girl|1boy)(,|\s|$)/i.test(prompt);
  if (soloRequested) {
    const crowdNegatives = [
      "2girls", "multiple girls", "crowd", "group", "character sheet",
      "multiple views", "duplicate", "extra person", "background characters", "audience",
    ];
    const missing = crowdNegatives.filter((tag) => !new RegExp(`(^|,\\s*)${tag}(,|$)`, "i").test(negative));
    if (missing.length) negative = `${missing.join(", ")}, ${negative}`;
  }
  if (REALISTIC_STYLE_IDS.has(String(payload.style || ""))) {
    const safety = applyRealSimulationSafetyGuard(prompt, negative, String(payload.style || ""), payload.storyStudio === true && (Number(payload.storySubjectCount) > 1 || payload.storyHasNonhuman === true));
    prompt = safety.prompt;
    negative = safety.negative;
  }
  // Normal grounded single-subject realistic poses should not receive the
  // detailed-feet/toes/sole showcase stack below: it made the subject lift a
  // foot toward the camera to satisfy the anchor even though the requested pose
  // was standing/sitting with feet down.
  const singleFootCloseup = REALISTIC_STYLE_IDS.has(String(payload.style || "")) && promptRequestsSingleFootCloseup(prompt);
  const explicitFootFocus = REALISTIC_STYLE_IDS.has(String(payload.style || "")) && promptRequestsFootFocus(prompt);
  const suppressFootShowcase = (realisticMinimal && !singleFootCloseup && !explicitFootFocus) || isRealisticGroundedPose(prompt, styleId) || shouldSuppressOrdinaryFootShowcase(prompt, styleId);
  // A full-body UltraReal prompt such as "full body, barefoot, detailed feet"
  // asks for ordinary feet inside the whole-body composition, not a foot
  // close-up. The legacy multi-hundred-token toe/hand anchor stack used to pull
  // the camera into giant soles (the reported "five-short" / wrong-proportion
  // failure). Keep explicit foot-focus shots untouched and every hand anchor,
  // but replace the weighted toe stack with one short normal-foot anchor.
  const ultrarealIncidentalFeet = String(payload.style || "") === "ultrareal"
    && /\b(?:full[- ]?body|entire body|head[- ]?to[- ]?toe|from head to toe)\b/i.test(prompt)
    && !/\b(?:foot focus|toe focus|feet focus|foot close[- ]?up|feet close[- ]?up|foot worship|licking (?:her |his |the )?foot|soles? (?:facing|toward|visible)|toes? (?:near|at|in) (?:her |his |the )?(?:mouth|foreground)|high[- ]?heels? focus|shoe focus)\b/i.test(prompt);
  if (!singleFootCloseup && /feet|foot|toes|barefoot|footwear|足|脚|丝袜|裸足|thigh[-_ ]?highs?|pantyhose|stockings?|tights?|fishnets?|socks?/i.test(prompt)) {
    // “脚踩地板/站立/深蹲”不该强塞 detailed soles，否则模型可能为了展示脚底另画一对脚。
    // 只有明确要 soles、脚底或“toes in foreground”时才加。
    const soleFocus = /\bsoles?\b|脚底|脚心|脚掌|脚板|plantar|toes? (?:in|near) (?:the )?(?:close |immediate )?foreground/i.test(prompt);
    const coveredHosiery = footCoveringLegwearPieces(prompt);
    const barefootRequested = /\b(?:barefooted|barefoot|bare[ -](?:feet|foot|toes?))\b|裸足|赤脚|光脚|赤足|光着脚/i.test(prompt);
    if (suppressFootShowcase) {
      // Keep light anatomy guards only; no positive detailed feet, soles or
      // toe-count showcase for an ordinary pose. For hosiery, state the covering
      // semantics once and push bare/exposed toes into the negative. The stance
      // guard at the tail keeps ordinary feet down.
      const extraNeg = [];
      const addNeg = (tag) => {
        if (!negative.toLowerCase().includes(tag.toLowerCase()) && !extraNeg.some((item) => item.toLowerCase() === tag.toLowerCase())) extraNeg.push(tag);
      };
      if (coveredHosiery.length) {
        if (!/\bhosiery covering both feet and toes\b/i.test(prompt)) {
          prompt += ", hosiery covering both feet and toes, stocking-covered feet, hosiery fabric fully enclosing the feet, covered toes";
        }
        ["barefoot", "bare feet", "bare toes", "exposed toes", "toeless legwear", "open-toe hosiery"].forEach(addNeg);
      } else {
        if (barefootRequested) prompt += ", natural bare feet, clean foot anatomy";
      }
      // Keep targeted, moderate weighted negatives for toe count/fusion so the
      // model still rejects malformed feet without receiving any positive
      // toe-count/showcase anchor. Style/base
      // negatives already contain unweighted "extra toes"; exact weighted
      // forms are appended once.
      ["(extra toes:1.25)", "(more than five toes:1.2)", "(missing toes:1.15)", "(fused toes:1.25)", "(polydactyly:1.2)", "(deformed feet:1.15)", "(bad feet:1.1)"].forEach(addNeg);
      if (extraNeg.length) negative += `, ${extraNeg.join(", ")}`;
    } else if (multiRequested) {
      // A group can contain both a barefoot woman and a hosiery-wearing woman.
      // Any whole-frame "both feet are covered" or "no bare feet" anchor would
      // be false for at least one of them. Multi-person styles get neutral
      // per-person feet/toe guidance below; UltraReal adds explicit per-person
      // legwear binding in applyMultiSubjectGuidance at the tail.
      if (!coveredHosiery.length && !barefootRequested) {
        prompt += ", detailed toes, five toes per foot, accurate toe count, clean foot anatomy" + (soleFocus ? ", detailed soles" : "");
      }
      negative += ", missing toes, extra toes, fused toes, deformed feet, bad feet";
    } else if (ultrarealIncidentalFeet) {
      // Keep one short foot anchor so the full-body subject does not split into
      // a diptych to satisfy "detailed feet", but avoid the giant weighted toe
      // block that used to pull the camera into a sole close-up.
      if (coveredHosiery.length) {
        prompt += ", natural hosiery-covered feet, five toes per foot, clean foot anatomy";
        negative += ", barefoot, bare feet, bare toes, exposed toes, toeless legwear, missing toes, extra toes, fused toes, deformed feet, bad feet";
      } else {
        prompt += ", natural bare feet, five toes per foot, clean foot anatomy" + (soleFocus ? ", detailed soles" : "");
        negative += ", missing toes, extra toes, fused toes, deformed feet, bad feet";
      }
    } else if (coveredHosiery.length) {
      // Stockings/thighhighs/pantyhose/tights/fishnets/socks cover the feet too.
      // Reinforce fabric-covered feet instead of asking for naked "detailed toes".
      prompt += ", hosiery covering both feet and toes, stocking-covered feet, hosiery fabric fully enclosing the feet, covered toes";
      negative += ", barefoot, bare feet, bare toes, exposed toes, toeless legwear, open-toe hosiery, missing toes, extra toes, fused toes, deformed feet, bad feet";
    } else {
      prompt += ", detailed toes, five toes per foot, accurate toe count, clean foot anatomy" + (soleFocus ? ", detailed soles" : "");
      negative += ", missing toes, extra toes, fused toes, deformed feet, bad feet";
    }
  }
  {
    const digitGuide = applyDigitAnatomyGuidance(prompt, negative, { singleVisibleFoot: singleFootCloseup, skipFeet: ultrarealIncidentalFeet || suppressFootShowcase, skipHands: realisticMinimal, multiSubject: multiRequested, styleId });
    prompt = digitGuide.prompt;
    negative = digitGuide.negative;
  }
  // 场景一致性：室内请求不要出现户外光景（AI 偶尔会自作主张加树影阳光）
  {
    const indoor = /卧室|床上|床|室内|房间|浴室|浴室|客厅|教室|办公室|bedroom|indoor|bed\b|bathroom|room/i.test(prompt);
    if (indoor) {
      const OUTDOOR = [
        "under tree", "tree shade", "tree trunk", "dappled sunlight", "sunlight through leaves",
        "natural sunlight", "outdoors", "forest", "sky", "clouds", "grass field", "beach",
      ];
      let cleaned = prompt;
      for (const tag of OUTDOOR) {
        cleaned = cleaned.replace(new RegExp(`(^|,\\s*)${tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(,|$)`, "gi"), "$1$2");
      }
      const next = cleaned.replace(/,\s*,/g, ",").replace(/^,\s*/, "").replace(/,\s*$/, "").trim();
      if (next !== prompt) {
        prompt = next;
        negative += ", outdoors, tree, sunlight through leaves, dappled sunlight";
      }
    }
  }

  // Style-owned presets remove other styles' technical tags and apply their own finish.
  // Freeform/legacy presets keep the old path below.
  if (!legacyStyle && !freeformStyle) {
    prompt = LumenStyleTuning.applyPrompt(styleId, prompt);
    // A reference image + chibi can make Anima draw a miniature duplicate in the hands.
    // Only guard single-character requests; multi-character chibi must stay allowed.
    if (styleId === "chibi" && soloRequested) {
      negative += ", extra head, duplicate head, severed head, holding a head, tiny duplicate, mini-me, doll-sized duplicate, plush toy, doll, miniature person, second character, extra person";
    }
  }

  // 反水彩/反凌乱：旧版预设保留历史行为；新画风由专属负面词约束，不能把水墨/粉彩/插画误删。
  if (legacyStyle) {
    const askedWatercolor = /水彩|水粉|水墨|watercolo?r|gouache|ink wash|painterly|厚涂/i.test(String(payload.prompt || ""));
    const MESSY_TAGS = [
      "watercolor", "watercolour", "watercolor (medium)", "gouache",
      "painterly", "painterly brushwork", "oil painting", "brush strokes",
      "messy lines", "rough lineart", "sketchy lineart", "rough sketch",
      "soft focus", "hazy", "blurry lines", "muddy colors", "impressionist",
    ];
    if (!askedWatercolor) {
      let cleaned = prompt;
      for (const tag of MESSY_TAGS) {
        cleaned = cleaned.replace(new RegExp(`(^|,\\s*)${tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(,|$)`, "gi"), "$1$2");
      }
      prompt = cleaned.replace(/,\s*,/g, ",").replace(/^,\s*/, "").replace(/,\s*$/, "").trim();
      negative += ", watercolor, painterly, oil painting, brush strokes, messy lines, rough lineart, sketchy, soft focus, hazy, blurry lines, muddy colors, impressionist";
    }
  }

  // 默认补充词：旧版预设保持 0.3.49 原样；新画风已在 applyPrompt 中追加自己的 finish。
  if (legacyStyle) {
    const isFineTexture = String(payload.style || "") === "fine-texture";
    const isRealSimulation = String(payload.style || "") === "real-simulation" || String(payload.style || "") === "semi-real-simulation" || String(payload.style || "") === "ultrareal";
    const wantsSharpAnatomyFocus = isRealSimulation && /\b(?:sharp focus on (?:the )?(?:hands? and feet|hands?|feet|foot)|deep focus|entire body in focus)\b/i.test(prompt);
    let DEFAULT_STYLE = isRealSimulation
      ? (realisticMinimal ? [] : ["film still", "detailed background"])
      : isFineTexture
      ? ["film still", "detailed background", "anamorphic", "professional illustration", "dynamic composition", "depth of field", "detailed eyes"]
      : ["film still", "detailed background", "anamorphic", "anime cel shading", "flat colors", "clean lineart", "2D animation key visual", "professional illustration", "dynamic composition", "depth of field", "detailed eyes"];
    if (wantsSharpAnatomyFocus) DEFAULT_STYLE = DEFAULT_STYLE.filter((tag) => tag !== "shallow depth of field");
    const lowerPrompt = ", " + prompt.toLowerCase() + ", ";
    // Story Studio already includes the chosen style's curated positive/negative set in its
    // final compiler. Injecting the legacy anime-cel defaults here contradicts 2.5D/photo styles
    // (e.g. adds "anime cel shading, flat colors" while their negative forbids cel shading).
    const missing = payload.storyStudio === true ? [] : DEFAULT_STYLE.filter((tag) => !lowerPrompt.includes(", " + tag + ", "));
    if (missing.length) prompt = prompt + ", " + missing.join(", ");
  }

  // 去重：同一标签只保留第一次出现，避免 “2D animation key visual” 之类堆叠导致描边重影
  {
    const seen = new Set();
    prompt = prompt
      .split(",")
      .map((tag) => tag.trim())
      .filter((tag) => {
        if (!tag) return false;
        const key = tag.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .join(", ");
  }

  // 0.3.71 同一角色多实例：上面的全局去重会保留 canonical 一次，使两个人物失去共同的
  // 身份锚点而各自“发明”长相。仅在 renderer 确认原始提示词重复了同一 canonical 时，
  // 在最终去重之后按实例重建：canonical + 库里的稳定外观逐实例重复，衣着标签保持不动。
  {
    const repeat = payload.repeatIdentity;
    const tag = String(repeat?.tag || "").trim();
    const count = Math.max(1, Math.min(6, Number(repeat?.count) || 1));
    if (tag && count >= 2) {
      const allowedIdentity = (Array.isArray(repeat.identity) ? repeat.identity : []).map((x) => String(x || "").trim()).filter(Boolean).slice(0, 18);
      const anchors = ["identical twins", "same face", "same eye color", "same hairstyle"];
      const lower = new Set([tag.toLowerCase(), ...allowedIdentity.map((x) => x.toLowerCase())]);
      let parts = prompt.split(",").map((x) => x.trim()).filter((x) => x && !lower.has(x.toLowerCase()) && !anchors.includes(x.toLowerCase()));
      const countTag = /^(2girls|2boys|3girls|3boys|4girls|4boys|5girls|5boys|6girls|6boys|multiple girls|multiple boys)$/i;
      const at = parts.findIndex((x) => countTag.test(x));
      const group = [];
      for (let i = 0; i < count; i += 1) {
        group.push(tag, ...allowedIdentity);
        if (i === count - 1) group.push(...anchors);
      }
      parts.splice(at >= 0 ? at + 1 : 0, 0, ...group);
      prompt = parts.join(", ");
    }
  }

  {
    const footGuard = applyFootCloseupGuard(prompt, negative, styleId);
    prompt = footGuard.prompt;
    negative = footGuard.negative;
  }
  {
    // Apply at the tail, after DEFAULT_STYLE and tag dedupe, exactly matching the
    // controlled realism candidates. Earlier insertion diluted the single-subject
    // sentence and let ultrareal/semi split back into two women on the same seed.
    const realismSingle = !multiRequested && promptRequestsSingleHuman(prompt);
    const realismGuide = applyRealismFootGuidance(prompt, negative, String(payload.style || ""), realismSingle, { skipFootShowcase: suppressFootShowcase, skipSubjectAnchor: realisticMinimal });
    prompt = realismGuide.prompt;
    negative = realismGuide.negative;
  }
  {
    // 0.7.4: keep ordinary realistic poses grounded and replace literal blush
    // tags with a controlled natural-pink description (not burn-like redness).
    const groundedGuide = applyGroundedStanceGuidance(prompt, negative, styleId);
    prompt = groundedGuide.prompt;
    negative = groundedGuide.negative;
    const blushGuide = applyRealisticBlushGuidance(prompt, negative, styleId);
    prompt = blushGuide.prompt;
    negative = blushGuide.negative;
  }
  // 0.7.10: realistic presets must not receive the anime character identity
  // tag after appearance injection. Keep the generic human appearance/outfit
  // and drop only canonical/work names that force an anime-face prior.
  if (REALISTIC_STYLE_IDS.has(styleId)) prompt = prepareRealismCharacterPrompt(prompt, styleId);
  if (styleId === "ultrareal") {
    // UltraReal keeps its own legacy finetune path. Before the trigger is
    // normalized, remove foreign Fine-Texture triggers, resolve copied
    // clothing/nudity contradictions in favor of the requested outfit, replace
    // Fine Texture's anti-photo negatives with UltraReal-compatible material
    // constraints, and add its missing UltraReal-only face/hair/proportion
    // guidance (compact tags for full-body, prose for medium/close framing).
    // No shared style pipeline, model, or LoRA stack is involved.
    prompt = UltrarealTuning.addRealismGuidance(UltrarealTuning.cleanPrompt(prompt));
    negative = UltrarealTuning.sanitizeNegative(negative, prompt);
    // Multi-character prompts need separate-body, limb-count and per-person
    // legwear/foot guidance. Single-person foot anchors above were deliberately
    // skipped for multi UltraReal; this is the authoritative group guard.
    {
      const multiGuide = UltrarealTuning.applyMultiSubjectGuidance(prompt, negative);
      prompt = multiGuide.prompt;
      negative = multiGuide.negative;
    }
    if (!realisticMinimal && ultrarealIncidentalFeet && promptRequestsSingleHuman(prompt) && !prompt.includes("single continuous full-body frame")) {
      prompt += ", " + ULTRAREAL_FULL_BODY_POS;
    }
    prompt = UltrarealTuning.addHairGuidance(prompt);
    prompt = UltrarealTuning.addLightingGuidance(prompt);
    // Keep the finetune trigger at the very end of POSITIVE. Repair old/custom
    // callers that appended it after an inline NEGATIVE block (it ended up in
    // the negative and silently stopped triggering the finetune).
    const trigger = normalizeUltrarealTrigger(prompt, negative);
    prompt = trigger.prompt;
    negative = trigger.negative;
  }
  if (styleId === "real-simulation" || styleId === "semi-real-simulation") {
    // These two presets now share the UltraReal natural-scene core. The renderer
    // already added it in normal UI flows; keep this tail call idempotent for
    // API/direct callers, then add only the material/hair/light finish. All of
    // the old foot/hand/anchor stacks above are already skipped for single
    // subjects via realisticMinimal (0.7.9).
    prompt = UltrarealTuning.addRealismGuidance(UltrarealTuning.cleanPrompt(prompt));
    prompt = UltrarealTuning.addHairGuidance(prompt);
    prompt = UltrarealTuning.addLightingGuidance(prompt);
  }

  // 反向词：压掉白边/重影/贴纸描边
  negative = `${negative}, white outline, sticker outline, double outline, halo, keyline, duplicate lines, 3d render`;
  if (!prompt) throw new Error("Prompt is empty");

  const workflow = {};
  let modelRef;
  let clipRef;
  let vaeRef;
  if (useCheckpoint) {
    workflow[1] = { class_type: "CheckpointLoaderSimple", inputs: { ckpt_name: checkpoint } };
    modelRef = ["1", 0];
    clipRef = ["1", 1];
    vaeRef = ["1", 2];
  } else {
    workflow[1] = {
      class_type: "UNETLoader",
      inputs: { unet_name: payload.unet || config.unet, weight_dtype: "default" },
    };
    workflow[2] = {
      class_type: "CLIPLoader",
      inputs: { clip_name: config.clip, type: config.clipType || "stable_diffusion", device: "default" },
    };
    workflow[3] = {
      class_type: "VAELoader",
      inputs: { vae_name: config.vae },
    };
    modelRef = ["1", 0];
    clipRef = ["2", 0];
    vaeRef = ["3", 0];
  }
  workflow[4] = {
    class_type: "CLIPTextEncode",
    inputs: { text: prompt, clip: clipRef },
  };
  workflow[5] = {
    class_type: "CLIPTextEncode",
    inputs: { text: negative, clip: clipRef },
  };
  workflow[6] = {
    class_type: "EmptyLatentImage",
    inputs: { width, height, batch_size: batch },
  };
  workflow[7] = {
    class_type: "KSampler",
    inputs: {
      model: modelRef,
      positive: ["4", 0],
      negative: ["5", 0],
      latent_image: ["6", 0],
      seed,
      steps,
      cfg,
      sampler_name: samplerName,
      scheduler: schedulerName,
      denoise: 1,
    },
  };
  workflow[8] = {
    class_type: "VAEDecode",
    inputs: { samples: ["7", 0], vae: vaeRef },
  };
  workflow[9] = {
    class_type: "SaveImage",
    inputs: { images: ["8", 0], filename_prefix: "LumenFlow" },
  };

  if (initImageName && payload.referenceMode === "ref-adapter" && !useCheckpoint) {
    workflow[30] = { class_type: "LoadImage", inputs: { image: initImageName } };
    workflow[33] = {
      class_type: "AnimaRefAdapter",
      inputs: {
        model: modelRef,
        vae: vaeRef,
        image: ["30", 0],
        lora_name: config.refAdapterName || "anima_ref_adapter_v2_r64.safetensors",
        ref_guidance: Math.max(1, Math.min(10, Number(payload.refGuidance) || 4.5)),
        correction: "apg",
        strength: Math.max(0, Math.min(1.5, Number(payload.refStrength) || 1)),
        ref_end: Math.max(0.2, Math.min(1, Number(payload.refEnd) || 0.85)),
        ref_megapixels: 1,
      },
    };
    workflow[7].inputs.model = ["33", 0];
    modelRef = ["33", 0];
  } else if (initImageName) {
    workflow[30] = { class_type: "LoadImage", inputs: { image: initImageName } };
    workflow[31] = {
      class_type: "ImageScale",
      inputs: {
        image: ["30", 0],
        upscale_method: "lanczos",
        width,
        height,
        crop: "center",
      },
    };
    workflow[32] = {
      class_type: "VAEEncode",
      inputs: { pixels: ["31", 0], vae: vaeRef },
    };
    workflow[7].inputs.latent_image = ["32", 0];
    // A single img2img latent otherwise decodes to one image even when batch_size > 1.
    if (batch > 1) {
      workflow[34] = {
        class_type: "RepeatLatentBatch",
        inputs: { samples: ["32", 0], amount: batch },
      };
      workflow[7].inputs.latent_image = ["34", 0];
    }
    // 0.15 = conservative detail repair, 0.97 = deliberate style/near-full rewrite (chibi/Q-style).
    workflow[7].inputs.denoise = Math.max(0.15, Math.min(0.97, Number(payload.denoise) || 0.45));
  }
  let appliedLora = "";
  let appliedLoraStrength = 0;
  const appliedLoraStack = [];
  const loraStack = Array.isArray(payload.loraStack) ? payload.loraStack : [];
  if (loraStack.length) {
    let stackCount = 0;
    for (const entry of loraStack.slice(0, 8)) {
      const name = String(entry?.name || "").trim();
      if (!name) continue;
      const rawStrength = Number(entry?.strength);
      if (!Number.isFinite(rawStrength)) continue;
      const strength = Math.max(0, Math.min(2, rawStrength));
      if (strength <= 0) continue;
      const nodeId = String(70 + stackCount);
      if (useCheckpoint) {
        workflow[nodeId] = { class_type: "LoraLoader", inputs: { model: modelRef, clip: clipRef, lora_name: name, strength_model: strength, strength_clip: strength } };
        modelRef = [nodeId, 0];
        clipRef = [nodeId, 1];
        if (workflow[4]) workflow[4].inputs.clip = clipRef;
        if (workflow[5]) workflow[5].inputs.clip = clipRef;
      } else {
        workflow[nodeId] = { class_type: "LoraLoaderModelOnly", inputs: { model: modelRef, lora_name: name, strength_model: strength } };
        modelRef = [nodeId, 0];
      }
      stackCount += 1;
      appliedLoraStack.push({ name, strength });
    }
    if (stackCount) {
      workflow[7].inputs.model = modelRef;
      appliedLora = appliedLoraStack.map((entry) => entry.name).join(" + ");
      appliedLoraStrength = stackCount === 1
        ? appliedLoraStack[0].strength
        : Math.max(0, Math.min(2, Number.isFinite(Number(payload.loraStrength)) ? Number(payload.loraStrength) : 1));
    }
  } else {
    // Audited presets own their LoRA. UltraReal is a standalone finetune and
    // must never inherit the stale global-config 25D LoRA. Other legacy presets
    // (2.5D thick/soft etc.) keep their historical global fallback.
    const loraPolicy = NO_GLOBAL_LORA_STYLES.has(styleId) ? "none" : (legacyStyle ? "legacy" : (styleTune.loraPolicy || "style"));
    const configFallback = loraPolicy === "legacy" && payload.storyStudio !== true;
    const loraName = loraPolicy === "none" ? "" : String(payload.lora || (configFallback ? config.lora : "") || "").trim();
    if (loraName) {
      const rawStrength = Number(payload.loraStrength ?? (configFallback ? config.loraStrength : 1));
      const strength = Math.max(0, Math.min(2, Number.isFinite(rawStrength) ? rawStrength : 1));
      if (strength > 0) {
        appliedLora = loraName;
        appliedLoraStrength = strength;
      }
      if (strength > 0 && useCheckpoint) {
        workflow[10] = {
          class_type: "LoraLoader",
          inputs: {
            model: modelRef,
            clip: clipRef,
            lora_name: loraName,
            strength_model: strength,
            strength_clip: strength,
          },
        };
        modelRef = ["10", 0];
        clipRef = ["10", 1];
        if (workflow[4]) workflow[4].inputs.clip = clipRef;
        if (workflow[5]) workflow[5].inputs.clip = clipRef;
      } else if (strength > 0) {
        workflow[10] = {
          class_type: "LoraLoaderModelOnly",
          inputs: { model: modelRef, lora_name: loraName, strength_model: strength },
        };
        modelRef = ["10", 0];
      }
      if (strength > 0) workflow[7].inputs.model = modelRef;
    }
  }

  if (characterImageName) {
    workflow[40] = { class_type: "LoadImage", inputs: { image: characterImageName } };
    workflow[41] = {
      class_type: "AnimaRefAdapter",
      inputs: {
        model: modelRef,
        vae: vaeRef,
        image: ["40", 0],
        lora_name: config.refAdapterName || "anima_ref_adapter_v2_r64.safetensors",
        ref_guidance: Math.max(1, Math.min(10, Number(payload.characterGuidance) || 5)),
        correction: "apg",
        strength: Math.max(0, Math.min(1.5, Number(payload.characterStrength) || 1)),
        ref_end: 0.9,
        ref_megapixels: 1,
      },
    };
    modelRef = ["41", 0];
    workflow[7].inputs.model = modelRef;
  }
  if (hires) {
    workflow[20] = {
      class_type: "LatentUpscaleBy",
      inputs: {
        samples: ["7", 0],
        upscale_method: "bicubic",
        scale_by: hiresScale,
      },
    };
    workflow[21] = {
      class_type: "KSampler",
      inputs: {
        model: modelRef,
        positive: ["4", 0],
        negative: ["5", 0],
        latent_image: ["20", 0],
        seed,
        steps: hiresSteps,
        cfg,
        sampler_name: samplerName,
        scheduler: schedulerName,
        denoise: Math.max(0.15, Math.min(0.6, Number(payload.hiresDenoise) || 0.32)),
      },
    };
    workflow[22] = {
      class_type: "VAEDecode",
      inputs: { samples: ["21", 0], vae: vaeRef },
    };
    workflow[9].inputs.images = ["22", 0];
  }
  return {
    workflow,
    seed,
    width: Math.round(width * (hires ? hiresScale : 1)),
    height: Math.round(height * (hires ? hiresScale : 1)),
    prompt,
    negative,
    steps,
    totalSteps: steps + (hires ? hiresSteps : 0),
    hiresSteps: hires ? hiresSteps : 0,
    cfg,
    batch,
    hires,
    lora: appliedLora,
    loraStrength: appliedLoraStrength,
    ...(appliedLoraStack.length ? { loraStack: appliedLoraStack } : {}),
    ...(legacyStyle ? {} : { styleFinish: styleTune.postprocess || "" }),
  };
}

function llmStatus() {
  const config = readConfig();
  return {
    running: Boolean(llmProcess),
    port: LLM_PORT,
    model: config.llmModel || LLM_MODEL,
    bin: resolveLlmBin(config) || LLM_BIN,
    mode: config.llmMode || "local",
    device: config.llmDevice || "gpu",
    ctx: localLlmCtxSize(config),
    label: config.llmMode === "external" ? "外部 API" : ((config.llmDevice || "gpu") === "gpu" ? "本地 GPU 加速 · 生成前暂停 ComfyUI" : "本地 CPU · 不占显存"),
  };
}

function localLlmCtxSize(config) {
  const rawCtx = Number(config?.llmCtxSize) || 8192;
  return Math.max(2048, Math.min(131072, Math.round(rawCtx / 512) * 512));
}

async function llmHealthy() {
  try {
    const response = await fetch(`http://127.0.0.1:${LLM_PORT}/health`, { signal: AbortSignal.timeout(1500) });
    return response.ok;
  } catch {
    return false;
  }
}

async function stopComfyForLlm() {
  if (!comfyProcess?.pid) return;
  try {
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(comfyProcess.pid), "/T", "/F"], { windowsHide: true });
    else comfyProcess.kill("SIGTERM");
  } catch {}
  comfyProcess = null;
  await new Promise((resolve) => setTimeout(resolve, 1500));
}

// 本地模型自动发现：设置里的路径不存在时，回到 models\llm 下找任意 gguf
function resolveLlmModelPath(config) {
  const configured = String(config.llmModel || "").trim();
  if (configured && fs.existsSync(configured)) return configured;
  const dirs = [
    path.join(dataRoot(), "models", "llm"),
    path.join(app.getAppPath(), "..", "models", "llm"),
    path.join(process.resourcesPath || "", "models", "llm"),
  ].filter(Boolean);
  const candidates = [configured, ...(IS_LITE ? dirs : []), LLM_MODEL, ...(IS_LITE ? [] : dirs)].filter(Boolean);
  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const stat = fs.statSync(candidate);
      if (stat.isFile() && /\.gguf$/i.test(candidate)) return candidate;
      if (stat.isDirectory()) {
        const all = fs.readdirSync(candidate).filter((name) => /\.gguf$/i.test(name)).sort();
        if (!all.length) continue;
        // Lite 优先 3B，避免误用 9B
        const preferred = IS_LITE ? all.find((name) => /coder-3b|qwen2\.5-3b/i.test(name)) : "";
        return path.join(candidate, preferred || all[0]);
      }
    } catch {}
  }
  return configured || LLM_MODEL;
}

async function startLlm() {
  const config = readConfig();
  if ((config.llmMode || "local") === "external") return llmStatus();
  if (await llmHealthy()) return llmStatus();
  if (llmStartPromise) return llmStartPromise;
  let bin = resolveLlmBin(config) || LLM_BIN;
  let model = resolveLlmModelPath(config);
  if (/435\s*[bB](?:[-_. ]|$)/.test(path.basename(model))) throw new Error("检测到实验性的435B模型配置。Lumen 故事画室使用此前选定的本地无审查9B GGUF与 llama-server，不加载435B；请到设置选择已选本地AI。");
  if (!fs.existsSync(bin) || !fs.existsSync(model)) {
    sendLlmLog("未检测到本地 AI，开始自动下载（首次约 1–2 GB）…");
    await setupLocalLlm();
    const next = readConfig();
    bin = resolveLlmBin(next) || LLM_BIN;
    model = resolveLlmModelPath(next);
  }
  if (!fs.existsSync(bin)) throw new Error("本地 AI 运行时不存在，自动安装失败，请在设置中手动指定 llama-server");
  if (!fs.existsSync(model)) throw new Error("本地 AI 模型不存在，自动安装失败，请在设置中手动指定 GGUF");
  llmStartPromise = (async () => {
    await stopLlm();
    const useGpu = (config.llmDevice || "gpu") === "gpu";
    if (useGpu) await stopComfyForLlm();
    const cores = Math.max(4, Math.min(16, (os.cpus()?.length || 8) - 2));
    // 上下文长度：默认 8192（4096 在带角色事实/多轮对话时容易截断）；可在设置里调大到 32768
    const ctxSize = localLlmCtxSize(config);
    const qwen4 = /qwen4/i.test(path.basename(model));
    const args = [
      "--model", model,
      "--host", "127.0.0.1",
      "--port", String(LLM_PORT),
      "--ctx-size", String(ctxSize),
      "--n-gpu-layers", useGpu ? "99" : "0",
      "--threads", String(cores),
      "--no-webui",
    ];
    // 显卡模式下开 flash attention：同样显存能容纳更长上下文
    if (useGpu) args.push("--flash-attn", "on");
    if (qwen4) {
      args.push("--reasoning", "off", "--load-mode", "mmap", "--lazy-mode", "auto", "--fit", "off");
      args.push("-ot", "per_layer_token_embd=CPU");
      if (useGpu) {
        const rawOffload = Number(config.llmNcpuMoe);
        const moeOffload = Number.isFinite(rawOffload) && rawOffload >= 0 ? Math.min(39, Math.round(rawOffload)) : 30;
        if (moeOffload > 0) args.push("--n-cpu-moe", String(moeOffload));
      }
    }
    llmProcess = spawn(bin, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    llmProcess.stdout?.on("data", () => {});
    llmProcess.stderr?.on("data", () => {});
    for (let i = 0; i < (qwen4 ? 600 : 240); i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (await llmHealthy()) return llmStatus();
      if (!llmProcess || llmProcess.exitCode !== null) throw new Error("本地 AI 启动失败");
    }
    throw new Error("本地 AI 启动超时");
  })();
  try {
    return await llmStartPromise;
  } finally {
    llmStartPromise = null;
  }
}

async function stopLlm() {
  if (!llmProcess) return;
  try {
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(llmProcess.pid), "/T", "/F"], { windowsHide: true });
    else llmProcess.kill("SIGTERM");
  } catch {}
  llmProcess = null;
}

function runtimePaths() {
  const packaged = app.isPackaged;
  return {
    script: packaged ? path.join(process.resourcesPath, "bootstrap_runtime.ps1") : path.join(__dirname, "bootstrap_runtime.ps1"),
    plugins: packaged ? path.join(process.resourcesPath, "runtime-plugins") : path.join(__dirname, "runtime-plugins"),
  };
}

function runtimeCheck() {
  const config = readConfig();
  const root = resolveComfyDir(config);
  const python = [
    config.pythonExe,
    path.join(root, "python_embeded", "python.exe"),
    path.join(root, ".venv", "Scripts", "python.exe"),
    path.resolve(root, "..", ".venv", "Scripts", "python.exe"),
    path.resolve(root, "..", "..", ".venv", "Scripts", "python.exe"),
    path.join(root, "venv", "Scripts", "python.exe"),
    path.join(root, "python.exe"),
  ].find((candidate) => candidate && fs.existsSync(candidate)) || "";
  const script = [
    path.join(root, "ComfyUI", "main.py"),
    path.join(root, "main.py"),
  ].find((candidate) => fs.existsSync(candidate)) || "";
  return { ready: Boolean(python && script), comfyDir: root, pythonExe: python, script };
}

async function installRuntime(payload, sender) {
  const paths = runtimePaths();
  if (!fs.existsSync(paths.script)) throw new Error("安装脚本缺失，请重新安装应用");
  const root = String(payload?.root || recommendedRuntimeRoot()).trim();
  if (!root) throw new Error("请填写安装目录");

  // 目录可写性检查：提前给出明确错误，而不是让 powershell 静默失败
  try {
    await fsp.mkdir(root, { recursive: true });
    const probe = path.join(root, `.lumen-write-${Date.now()}`);
    await fsp.writeFile(probe, "ok");
    await fsp.unlink(probe);
  } catch (error) {
    throw new Error(`安装目录不可写：${root}\n${error?.message || error}`);
  }

  const sendLine = (line) => {
    try { sender?.send("flow:runtime:log", { line: String(line).slice(0, 400) }); } catch {}
  };

  runtimeCancelled = false;
  const archivePath = String(payload?.archivePath || "").trim();
  await new Promise((resolve, reject) => {
    sendLine(`开始部署到 ${root}`);
    const args = [
      "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", paths.script,
      "-Root", root, "-Plugins", paths.plugins,
    ];
    if (archivePath) args.push("-ArchivePath", archivePath);
    const child = spawn("powershell.exe", args, { windowsHide: true });
    const tail = [];
    const onData = (buffer) => {
      String(buffer).split(/\r?\n/).forEach((raw) => {
        const line = raw.trim();
        if (!line) return;
        tail.push(line);
        if (tail.length > 30) tail.shift();
        sendLine(line);
      });
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    runtimeProcess = child;
    child.on("error", (error) => { runtimeProcess = null; reject(new Error(`无法启动部署脚本：${error?.message || error}`)); });
    child.on("close", (code) => {
      runtimeProcess = null;
      if (runtimeCancelled) reject(new Error("已取消部署"));
      else if (code === 0) resolve();
      else reject(new Error(`部署脚本退出码 ${code}\n${tail.slice(-6).join("\n")}`));
    });
  });

  const metaPath = path.join(root, "runtime.json");
  if (!fs.existsSync(metaPath)) throw new Error("部署脚本结束但没有生成 runtime.json，请重试部署");
  let meta = {};
  try { meta = JSON.parse(fs.readFileSync(metaPath, "utf8")); } catch {}
  const checkComfy = path.join(meta.comfyDir || path.join(root, "ComfyUI_windows_portable"), "ComfyUI");
  const requiredModels = [
    path.join(checkComfy, "models", "diffusion_models", meta.unet || "anima-base-v1.0.safetensors"),
    path.join(checkComfy, "models", "text_encoders", meta.clip || "qwen_3_06b_base.safetensors"),
    path.join(checkComfy, "models", "vae", meta.vae || "qwen_image_vae.safetensors"),
  ];
  const missingModels = requiredModels.filter((file) => !fs.existsSync(file));
  if (missingModels.length) {
    throw new Error(`部署完成但模型缺失：\n${missingModels.map((file) => path.basename(file)).join("\n")}\n请重新部署或检查网络。`);
  }
  const comfyDir = meta.comfyDir || path.join(root, "ComfyUI_windows_portable");
  const pythonExe = meta.pythonExe || path.join(comfyDir, "python_embeded", "python.exe");
  writeConfig({
    comfyDir,
    pythonExe,
    unet: meta.unet || "anima-base-v1.0.safetensors",
    clip: meta.clip || "qwen_3_06b_base.safetensors",
    vae: meta.vae || "qwen_image_vae.safetensors",
    // 新环境不带 LoRA / checkpoint，清掉旧机器留下的路径，避免首次生成立即失败
    lora: "",
    checkpoint: "",
  });
  return { ok: true, comfyDir, pythonExe, meta, runtime: runtimeCheck() };
}

function sendLlmLog(line) {
  try {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("flow:runtime:log", { line: String(line).slice(0, 300) });
  } catch {}
}

async function setupLocalLlm(onLog = sendLlmLog) {
  const { execFile } = require("node:child_process");
  const { promisify } = require("node:util");
  const run = promisify(execFile);
  const dir = path.join(dataRoot(), "llm");
  fs.mkdirSync(dir, { recursive: true });

  const fileSha256 = (file) => new Promise((resolve, reject) => {
    const digest = crypto.createHash("sha256");
    const input = fs.createReadStream(file);
    input.on("data", (chunk) => digest.update(chunk));
    input.on("end", () => resolve(digest.digest("hex")));
    input.on("error", reject);
  });
  const downloadFile = async (urls, dest, expected = {}) => {
    const existingSize = fs.existsSync(dest) ? fs.statSync(dest).size : 0;
    if (existingSize > 1024 * 1024 && (!expected.size || existingSize === expected.size)) {
      if (!expected.sha256 || await fileSha256(dest) === expected.sha256) return true;
      try { fs.unlinkSync(dest); } catch {}
    }
    for (const url of withGithubMirrors(urls)) {
      onLog(`下载 ${url.split("/").pop()} …`);
      try {
        await run("curl.exe", ["-L", "-sS", "--fail", "--retry", "3", "--retry-delay", "3", "--connect-timeout", "20", "--speed-time", "90", "--speed-limit", "1024", "-o", dest, url], {
          windowsHide: true, timeout: 40 * 60 * 1000, maxBuffer: 1024 * 1024,
        });
      } catch {
        try {
          await run("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command",
            `$ProgressPreference='SilentlyContinue'; Invoke-WebRequest -Uri '${url}' -OutFile '${dest.replace(/'/g, "''")}' -UseBasicParsing`],
          { windowsHide: true, timeout: 40 * 60 * 1000 });
        } catch {}
      }
      if (fs.existsSync(dest)) {
        const size = fs.statSync(dest).size;
        const sizeOk = size > 1024 * 1024 && (!expected.size || size === expected.size);
        const hashOk = !expected.sha256 || await fileSha256(dest) === expected.sha256;
        if (sizeOk && hashOk) return true;
        onLog("下载文件大小或校验值不符，删除损坏文件后换下一个线路…");
        try { fs.unlinkSync(dest); } catch {}
      }
    }
    return false;
  };

  // 模型：优先已有 gguf，否则下载 1.5B（比 0.5B 更能稳定产出 JSON）
  let model = "";
  const existing = fs.readdirSync(dir).filter((name) => /\.gguf$/i.test(name));
  if (existing.length) model = path.join(dir, existing[0]);
  if (!model) {
    const dest = path.join(dir, "qwen2.5-1.5b-instruct-q4_k_m.gguf");
    const ok = await downloadFile([
      "https://hf-mirror.com/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf",
      "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf",
    ], dest, {
      size: 1117320736,
      sha256: "6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e",
    });
    if (!ok) throw new Error("本地 AI 模型下载失败，请检查网络后重试");
    model = dest;
  }

  // llama-server：优先已有，否则下载 CPU 版
  let server = "";
  const walkFind = (folder) => {
    const found = [];
    const walk = (current) => {
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.toLowerCase() === "llama-server.exe") found.push(full);
      }
    };
    try { walk(folder); } catch {}
    return found;
  };
  const found = walkFind(dir);
  if (found.length) server = found[0];
  if (!server) {
    const zip = path.join(dir, "llama-cpu.zip");
    const ok = await downloadFile([
      "https://github.com/ggml-org/llama.cpp/releases/download/b12600/llama-b12600-bin-win-cpu-x64.zip",
    ], zip, {
      size: 25012254,
      sha256: "a31a14f1630408422228d02ff2a3fc41c06a6b3b3849d8d2782c37f0f6e30951",
    });
    if (!ok) throw new Error("本地 AI 运行时下载失败，请检查网络后重试");
    onLog("解压本地 AI 运行时 …");
    await run("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command",
      `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${dir.replace(/'/g, "''")}' -Force`],
      { windowsHide: true, timeout: 10 * 60 * 1000 });
    try { fs.unlinkSync(zip); } catch {}
    const found2 = walkFind(dir);
    if (!found2.length) throw new Error("本地 AI 运行时报解压失败");
    server = found2[0];
  }

  onLog("本地 AI 准备完成");
  const next = writeConfig({ llmMode: "local", llmModel: model, llmBin: server });
  return { ...llmStatus(), config: next };
}

function sendLlmToken(token) {
  if (!token) return;
  try {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("flow:llm:token", { token });
  } catch {}
}

async function readLlmStream(response) {
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("text/event-stream") || !response.body) {
    const data = await response.json();
    return data?.choices?.[0]?.message?.content || "";
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let content = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() || "";
    for (const event of events) {
      for (const line of event.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const raw = line.slice(5).trim();
        if (!raw || raw === "[DONE]") continue;
        try {
          const data = JSON.parse(raw);
          const delta = data?.choices?.[0]?.delta?.content || "";
          if (delta) { content += delta; sendLlmToken(delta); }
        } catch {}
      }
    }
  }
  return content;
}

// ---------- 参考图单人裁切 ----------
function tutorialPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "tutorial", "index.html")
    : path.join(__dirname, "..", "docs", "tutorial", "index.html");
}

async function openTutorial(anchor) {
  const file = tutorialPath();
  if (!fs.existsSync(file)) throw new Error("教程文件缺失，请重新安装应用");
  const section = String(anchor || "").trim().replace(/^#/, "").toLowerCase();
  if (section && /^[a-z0-9-]{1,64}$/.test(section)) {
    try {
      await shell.openExternal(`${pathToFileURL(file).href}#${section}`);
      return { ok: true, file, anchor: section };
    } catch {}
  }
  await shell.openPath(file);
  return { ok: true, file };
}

function cropSingleScript() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "crop-single.py")
    : path.join(__dirname, "crop-single.py");
}

async function cropReferenceToSingle(payload) {
  const config = readConfig();
  const id = String(payload?.id || "");
  const items = listReferences();
  const item = items.find((entry) => entry.id === id) || items.find((entry) => entry.file === payload?.file);
  if (!item) throw new Error("找不到这张参考图");

  const script = cropSingleScript();
  if (!fs.existsSync(script)) throw new Error("裁切脚本缺失，请重新安装应用");
  const python = resolvePythonForTools(config);
  if (!python) throw new Error("找不到 Python，无法裁切");

  const source = path.join(referenceLibraryRoot(), item.file);
  if (!fs.existsSync(source)) throw new Error("参考图文件不存在");
  const outPath = path.join(writableTempDir(), `ref-single-${Date.now()}${path.extname(item.file) || ".png"}`);
  const result = spawnSync(python, [script, source, outPath], { encoding: "utf8", timeout: 120000, windowsHide: true });
  const line = String(result.stdout || "").trim().split(/\r?\n/).pop() || "";
  let parsed = {};
  try { parsed = JSON.parse(line); } catch {}
  if (!parsed?.ok) {
    if (parsed?.reason === "single") return { ok: false, reason: "single", people: parsed.people || 1 };
    throw new Error(`裁切失败：${parsed?.reason || String(result.stderr || "").slice(-160)}`);
  }

  // 不覆盖原图：另存为一条新的单人参考（原条目保持原样）
  const root = referenceLibraryRoot();
  const newId = `ref_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const newFile = `${newId}.png`;
  await fsp.copyFile(outPath, path.join(root, newFile));
  try { await fsp.unlink(outPath); } catch {}
  const nextItems = referenceLibraryIndex();
  nextItems.unshift({
    id: newId,
    category: item.category,
    categoryType: item.categoryType || "",
    name: `${item.name || "reference"} · 单人`,
    file: newFile,
    note: `从 ${item.name || item.file} 裁出的单人版（${parsed.people} 人 → 1 人）`,
    createdAt: new Date().toISOString(),
  });
  writeReferenceLibrary(nextItems);
  return { ok: true, people: parsed.people, file: newFile, source: item.file, bbox: parsed.bbox };
}

function LUMEN_ARCHIVE_DIR() {
  return path.join(path.dirname(app.getAppPath()), "_archive");
}

// 运行时探测真正可写的临时目录（Electron 的 temp 与 python 的 TEMP 可能不一致）
function writableTempDir() {
  const candidates = [
    path.join(outputDir(), "_tmp"),   // 与作品同盘，python 一定有写权限（实测 C 盘 temp 不可写）
    outputDir(),
    path.join(dataRoot(), "tmp"),
    app.getPath("temp"),
    os.tmpdir(),
  ];
  for (const dir of candidates) {
    if (!dir) continue;
    try {
      fs.mkdirSync(dir, { recursive: true });
      const probe = path.join(dir, `.lumen-write-probe-${process.pid}-${Date.now()}`);
      fs.writeFileSync(probe, "ok");
      fs.unlinkSync(probe);
      return dir;
    } catch {}
  }
  return os.tmpdir();
}

// 角色名解析：让模型给出最可能的 canonical tag，再由本地库验证是否真实存在
async function resolveCharacterTag(text) {
  const config = readConfig();
  if ((config.llmMode || "local") === "external") return "";
  await startLlm();
  try {
    const response = await fetch(`http://127.0.0.1:${LLM_PORT}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "lumen-local",
        messages: [
          { role: "system", content: "只有用户明确说出了具体角色名或作品角色称号时，才输出它对应的英文 danbooru 角色 tag。只输出 tag 本身，不要引号、不要解释。例：晓美焰→akemi homura (magical girl)；明日香→souryuu asuka langley；艾伦耶格尔→eren yeager；刻晴→keqing (genshin impact)。外貌、服装、动作、场景、职业、泛称（少女、白发女孩、护士、女仆）以及“改动作/改镜头”等修改要求都不是角色名；不要从泛称联想到角色，尤其不要输出 me-tan、d (nikke) 之类的误匹配。不确定就输出空字符串。" },
          { role: "user", content: String(text || "").slice(0, 500) },
        ],
        temperature: 0.0,
        max_tokens: 48,
        stream: false,
        chat_template_kwargs: { enable_thinking: false },
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) return "";
    const data = await response.json();
    const raw = String(data?.choices?.[0]?.message?.content || "").trim();
    return raw.replace(/^["'`]+|["'`]+$/g, "").replace(/\s+/g, " ").toLowerCase().slice(0, 80);
  } catch {
    return "";
  }
}

// Qwen3 系模型默认会「先思考再回答」，白烧一半 token；本地场景直接关掉
function withNoThink(messages, modelPath) {
  const model = String(modelPath || "");
  if (!/qwen/i.test(model) || /qwen4/i.test(model)) return messages;
  return messages.map((msg, index) => (
    index === 0 && msg.role === "system"
      ? { ...msg, content: `${msg.content}\n\n/no_think` }
      : msg
  ));
}

async function chatLlm(payload) {
  const config = readConfig();
  if (payload?.storySchema && String(config.llmMode || "local") !== "local") {
    throw new Error("故事画室采用严格本地模式：检测到本地 AI 被切换为外部 API。请到设置切回本地 AI；本功能的提纲和关键词不会外发或降级到外部模型。");
  }
  const messages = Array.isArray(payload?.messages) ? payload.messages.slice(-12) : [];
  const controller = new AbortController();
  llmAbortController = controller;
  // Story outline/keywords run on CPU in conservative mode and a multi-page structured outline
  // legitimately takes several minutes. Ordinary prompt-assistant calls keep the old 3-minute budget.
  const abortTimer = setTimeout(() => controller.abort(), payload?.storySchema === "outline" ? 480000 : ["keywords", "keywords_plain"].includes(payload?.storySchema) ? 300000 : 180000);
  try {
  if ((config.llmMode || "local") === "external") {
    if (!config.llmApiUrl) throw new Error("请先在设置中填写外部 AI API 地址");
    const base = String(config.llmApiUrl).replace(/\/+$/, "");
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(config.llmApiKey ? { Authorization: `Bearer ${config.llmApiKey}` } : {}),
      },
      body: JSON.stringify({
        model: config.llmApiModel || "gpt-4o-mini",
        messages: withNoThink(messages, resolveLlmModelPath(config)),
        temperature: 0.55,
        max_tokens: 1200,
        stream: true,
        frequency_penalty: 0.35,
        presence_penalty: 0.2,
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`外部 AI 请求失败 (${response.status})`);
    const content = await readLlmStream(response);
    return { content, status: llmStatus() };
  }
  await startLlm();
  const localModelPath = resolveLlmModelPath(config);
  const finalMessages = withNoThink(messages, localModelPath);
  const ctxSize = localLlmCtxSize(config);
  const inputTokens = await llmCountInputTokens(finalMessages);
    if (inputTokens && inputTokens + 2600 + 256 > ctxSize) {
      throw new Error(`参考内容过长：输入约 ${inputTokens} tokens，本地上下文只有 ${ctxSize} tokens（还要为回答预留约 2600）。请到设置 → 本地 AI 把“本地模型上下文”调大，或缩短/移除附加文档。`);
  }
  const qwen4 = /qwen4/i.test(path.basename(localModelPath));
  const response = await fetch(`http://127.0.0.1:${LLM_PORT}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "lumen-local",
      messages: finalMessages,
      temperature: qwen4 ? 0.7 : 0.4,
      top_p: qwen4 ? 0.8 : 0.9,
      stream: true,
      repeat_penalty: qwen4 ? 1.0 : 1.10,
      repeat_last_n: qwen4 ? 512 : 1024,
      ...(qwen4 ? { presence_penalty: 1.5 } : {}),
      chat_template_kwargs: { enable_thinking: false },
      ...(payload?.storySchema === "keywords_plain" ? {} : { response_format: payload?.storySchema === "outline" ? STORY_OUTLINE_RESPONSE_FORMAT : payload?.storySchema === "keywords" ? STORY_KEYWORD_RESPONSE_FORMAT : LLM_RESPONSE_FORMAT }),
      max_tokens: payload?.storySchema === "outline" ? 3200 : payload?.storySchema === "keywords" ? 2600 : payload?.storySchema === "keywords_plain" ? 1800 : 2600,
    }),
    signal: controller.signal,
  });
  if (!response.ok) throw new Error(`本地 AI 请求失败 (${response.status})`);
  const content = await readLlmStream(response);
  return { content, status: llmStatus() };
  } finally {
    clearTimeout(abortTimer);
    if (llmAbortController === controller) llmAbortController = null;
  }
}

async function llmCountInputTokens(messages) {
  try {
    const content = (Array.isArray(messages) ? messages : [])
      .map((msg) => `${msg.role || "user"}: ${msg.content || ""}`)
      .join("\n");
    const response = await fetch(`http://127.0.0.1:${LLM_PORT}/tokenize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    return Array.isArray(data?.tokens) ? data.tokens.length : null;
  } catch {
    return null;
  }
}

// 当前生成任务（用于取消）
const activeJob = { promptId: "", aborted: false };

async function comfyFreeMemory(config, unloadModels = false) {
  try {
    await comfyFetch(
      config.comfyUrl,
      "/free",
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ unload_models: unloadModels, free_memory: true }) },
      8000,
    );
  } catch {}
}

function comfyLogTail(lines = 12) {
  try {
    const logPath = path.join(dataRoot(), "comfyui.log");
    if (!fs.existsSync(logPath)) return "";
    const text = fs.readFileSync(logPath, "utf8");
    return text.split(/\r?\n/).filter((line) => line.trim()).slice(-lines).join("\n");
  } catch {
    return "";
  }
}

async function runComfy(payload) {
  // CPU LLM still holds several GB of RAM; release it while sampling.
  await stopLlm();
  let config = readConfig();
  await comfyFreeMemory(config, false);
  let status = await health(config);
  if (!status.ok) {
    const cpuMode = !hasNvidiaGpu();
    send("flow:progress", {
      stage: cpuMode ? "启动本地引擎（CPU 模式，首次加载较慢）…" : "启动本地引擎…",
      progress: 0,
    });
    await startComfy();
    status = await waitForComfy(config, {
      timeoutMs: cpuMode ? 300000 : 180000,
      onTick: (attempt, elapsed) => send("flow:progress", {
        stage: `等待 ComfyUI 就绪… ${Math.round(elapsed / 1000)}s${cpuMode ? "（CPU 模式）" : ""}`,
        progress: 0,
      }),
    }).catch((error) => ({ ok: false, error: error?.message || String(error) }));
  }
  if (!status.ok) throw new Error(`ComfyUI 未就绪：${status?.error || "无法连接"}${comfyLogTail(6) ? "\n" + comfyLogTail(6) : ""}`);

  // 兼容性预检：节点、模型文件、采样器
  const caps = await comfyCapabilities(config).catch(() => null);
  if (caps && !caps.ok) throw new Error(caps.error);
  if (caps) {
    // 0.3.69：新装环境只有基础模型。缺失的可选风格依赖必须在提交 ComfyUI 前说清楚，
    // 不能把必失败的 LoRA/Checkpoint 节点送进 /prompt 换回晦涩的400。
    const missingLoras = [];
    const rememberMissing = (name) => {
      const value = String(name || "").trim();
      if (value && !missingLoras.includes(value)) missingLoras.push(value);
    };
    const requestedStack = Array.isArray(payload.loraStack) ? payload.loraStack.slice(0, 8) : [];
    for (const entry of requestedStack) {
      const name = String(entry?.name || "").trim();
      if (name && Number.isFinite(Number(entry?.strength)) && Array.isArray(caps.loras) && !caps.loras.includes(name)) rememberMissing(name);
    }
    if (payload.lora && Array.isArray(caps.loras) && !caps.loras.includes(payload.lora)) rememberMissing(payload.lora);
    if (missingLoras.length) {
      throw new Error(`当前画风需要的额外 LoRA 没有安装：\n${missingLoras.join("\n")}\n请改选“Anima 基础 / 平面赛璐珞 / 2.5D 厚涂”等不依赖额外文件的画风；或把缺失文件放入 ComfyUI 的 models\\loras 目录并重启引擎后再选该画风。`);
    }
    if (payload.modelMode === "checkpoint" && payload.checkpoint && Array.isArray(caps.checkpoints) && !caps.checkpoints.includes(payload.checkpoint)) {
      throw new Error(`当前画风需要 Checkpoint：${payload.checkpoint}，但运行环境没有列出这个文件。请改用基础 Anima 画风，或把该 Checkpoint 放入 ComfyUI 的 models\\checkpoints 目录并重启引擎。`);
    }
    const strictStyleUnet = ["ultrareal", "real-simulation", "semi-real-simulation"].includes(String(payload.style || ""));
    if (strictStyleUnet && payload.unet && Array.isArray(caps.unets) && !caps.unets.includes(payload.unet)) {
      throw new Error(`当前画风需要专用底模：${payload.unet}，但运行环境没有列出这个文件。请改用“Anima 基础 / 平面赛璐珞 / 2.5D 厚涂”等基础画风，或先安装该底模并重启引擎。`);
    }
    if (payload.unet && caps.unets && !caps.unets.includes(payload.unet) && caps.unet) {
      send("flow:progress", { stage: `模型 ${payload.unet} 不存在，改用 ${caps.unet}`, progress: 0.005 });
      payload = { ...payload, unet: caps.unet };
    }
    if (caps.warnings?.length) send("flow:progress", { stage: caps.warnings[0], progress: 0.005 });
    config = {
      ...config,
      sampler: caps.sampler,
      clipType: caps.clipType,
      unet: caps.unet || config.unet,
      clip: caps.clip || config.clip,
      vae: caps.vae || config.vae,
      lora: caps.lora ?? config.lora,
    };
  }

  let initImageName = "";
  if (payload.initImage) {
    send("flow:progress", { stage: "Uploading reference...", progress: 0.01 });
    initImageName = await uploadDataUrl(config, payload.initImage);
    try {
      const tempRef = path.join(writableTempDir(), `ref-check-${Date.now()}.png`);
      const base64 = String(payload.initImage).split(",").pop() || "";
      await fsp.writeFile(tempRef, Buffer.from(base64, "base64"));
      const refPeople = countPeople(config, tempRef);
      try { await fsp.unlink(tempRef); } catch {}
      if (refPeople > 1 && /(^|,|\s)(solo|1girl|1boy)(,|\s|$)/i.test(String(payload.prompt || ""))) {
        send("flow:progress", {
          stage: `注意：参考图检测到 ${refPeople} 人，会带到结果里。建议先在参考库点「裁单人」。`,
          progress: 0.015,
        });
      }
    } catch {}
  }
  let characterImageName = "";
  if (payload.characterImage) {
    send("flow:progress", { stage: "Uploading character reference...", progress: 0.015 });
    characterImageName = await uploadDataUrl(config, payload.characterImage);
  }
  let textureImageName = "";
  if (payload.textureImage) {
    send("flow:progress", { stage: "Uploading texture reference...", progress: 0.018 });
    textureImageName = await uploadDataUrl(config, payload.textureImage);
  }
  const built = payload.customWorkflow && typeof payload.customWorkflow === "object"
    ? {
        workflow: payload.customWorkflow,
        seed: Number(payload.seed) || 0,
        width: Number(payload.width) || 1024,
        height: Number(payload.height) || 1024,
      }
    : buildWorkflow(config, payload, initImageName, characterImageName, textureImageName);
  const clientId = `lumen-flow-${Date.now()}`;
  send("flow:progress", { stage: "Working...", progress: 0.02, seed: built.seed });
  const submit = await comfyFetch(
    config.comfyUrl,
    "/prompt",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: built.workflow, client_id: clientId }),
    },
    20000,
  ).then((response) => response.json());
  if (submit?.error) throw new Error(JSON.stringify(submit.error));
  const promptId = submit.prompt_id;
  if (!promptId) throw new Error(`ComfyUI 拒绝了任务：${JSON.stringify(submit).slice(0, 600)}`);
  activeJob.promptId = promptId;
  activeJob.aborted = false;

  let entry = null;
  const started = Date.now();
  const cpuMode = !hasNvidiaGpu();
  const hardLimitMs = (cpuMode ? 120 : 30) * 60 * 1000;
  const idleLimitMs = (cpuMode ? 15 : 6) * 60 * 1000;
  let lastActivity = Date.now();
  let lastProgress = 0.06;
  let samplePhase = 0;
  let lastSampleValue = 0;
  let progressSocket = null;
  try {
    const wsUrl = String(config.comfyUrl).replace(/^http/, "ws") + `/ws?clientId=${encodeURIComponent(clientId)}`;
    progressSocket = new WebSocket(wsUrl);
    progressSocket.addEventListener("message", (event) => {
      let message = null;
      try { message = JSON.parse(String(event.data)); } catch { return; }
      const data = message?.data || {};
      if (message.type === "progress" && data.prompt_id === promptId) {
        lastActivity = Date.now();
        const max = Number(data.max) || 0;
        const value = Number(data.value) || 0;
        const ratio = max ? value / max : 0;
        if (value < lastSampleValue) samplePhase += 1;
        lastSampleValue = value;
        const base = samplePhase === 0 ? 0.08 : 0.85;
        const span = samplePhase === 0 ? 0.75 : 0.12;
        lastProgress = Math.max(lastProgress, base + ratio * span);
        const phaseLabel = samplePhase === 0 ? "" : "（高清）";
        send("flow:progress", {
          stage: `采样 ${value}/${max}${phaseLabel}${cpuMode ? "（CPU 模式，较慢）" : ""}`,
          progress: lastProgress,
        });
      } else if (message.type === "executing" && data.prompt_id === promptId) {
        lastActivity = Date.now();
      } else if (message.type === "execution_error" && data.prompt_id === promptId) {
        send("flow:progress", {
          stage: `ComfyUI 执行出错：${String(data.exception_message || "").slice(0, 120)}`,
          progress: lastProgress,
        });
      }
    });
    progressSocket.addEventListener("error", () => {});
  } catch {}
  try {
    for (let index = 0; index < 100000; index += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const response = await comfyFetch(config.comfyUrl, `/history/${promptId}`, {}, 8000);
      const history = await response.json();
      entry = history?.[promptId];
      if (entry) {
        if (entry.status?.status_str === "error") {
          const detail = JSON.stringify(entry.status?.messages || entry.status).slice(0, 800);
          throw new Error(`ComfyUI 执行报错：${detail}`);
        }
        break;
      }
      if (activeJob.aborted) throw new Error("已取消生成");
      const elapsed = Date.now() - started;
      if (elapsed > hardLimitMs) {
        throw new Error(`生成超时（${Math.round(hardLimitMs / 60000)} 分钟）。CPU 模式请降低尺寸和步数：768×1024 / 12 步。`);
      }
      if (Date.now() - lastActivity > idleLimitMs) {
        throw new Error(`ComfyUI ${Math.round(idleLimitMs / 60000)} 分钟没有任何进度，可能已卡死。请降低尺寸/步数后重试。`);
      }
      if (index % 4 === 0) {
        const minutes = Math.floor(elapsed / 60000);
        send("flow:progress", {
          stage: `生成中… ${minutes} 分钟${cpuMode ? "（CPU 模式）" : ""}`,
          progress: lastProgress,
        });
      }
    }
  } finally {
    try { progressSocket?.close(); } catch {}
  }
  if (!entry) throw new Error(`ComfyUI 没有返回结果${comfyLogTail(8) ? "\n" + comfyLogTail(8) : ""}`);

  const images = [];
  for (const output of Object.values(entry.outputs || {})) {
    for (const image of output.images || []) {
      const query = new URLSearchParams({
        filename: image.filename,
        subfolder: image.subfolder || "",
        type: image.type || "output",
      });
      const response = await comfyFetch(config.comfyUrl, `/view?${query.toString()}`, {}, 30000);
      let buffer = Buffer.from(await response.arrayBuffer());
      const finishMode = String(built.styleFinish || "");
      if (finishMode) {
        send("flow:progress", { stage: `应用画风收尾（${finishMode === "monochrome" ? "黑白" : finishMode}）...`, progress: 0.97 });
        buffer = applyStyleFinish(config, buffer, finishMode);
      }
      let name = `flow-${Date.now()}-${images.length + 1}.png`;
      let dedupe = 1;
      while (fs.existsSync(path.join(outputDir(), name))) {
        dedupe += 1;
        name = `flow-${Date.now()}-${images.length + 1}-${dedupe}.png`;
      }
      const filePath = path.join(outputDir(), name);
      await fsp.writeFile(filePath, buffer);
      const metadata = {
        name,
        prompt: String(built.prompt || payload.prompt || ""),
        originalPrompt: String(payload.originalPrompt || payload.prompt || ""),
        originalNegative: String(payload.originalNegative ?? ""),
        negativePrompt: String(built.negative || payload.negative || ""),
        rawPrompt: String(payload.prompt || ""),
        seed: built.seed,
        steps: built.steps,
        totalSteps: built.totalSteps,
        hires: built.hires,
        hiresSteps: built.hiresSteps,
        cfg: built.cfg,
        batch: built.batch,
        width: built.width,
        height: built.height,
        model: payload.unet || config.unet,
        lora: built.lora !== undefined ? built.lora : (payload.lora || (payload.storyStudio === true ? "" : config.lora) || ""),
        ...(built.loraStrength !== undefined ? { loraStrength: built.loraStrength } : {}),
        ...(Array.isArray(built.loraStack) && built.loraStack.length ? { loraStack: built.loraStack } : {}),
        ...(finishMode ? { styleFinish: finishMode } : {}),
        style: String(payload.style || ""),
        performanceProfile: payload.performanceProfile || "manual",
        pixelProfile: payload.pixelProfile || "manual",
        pixelTier: payload.pixelTier || "",
        ...(payload.storyStudio === true && payload.storyProjectId ? { storyStudio: true, storyProjectId: String(payload.storyProjectId), storyProjectTitle: String(payload.storyProjectTitle || ""), storyPageId: String(payload.storyPageId || ""), storyPageTitle: String(payload.storyPageTitle || ""), storyPageNumber: Number(payload.storyPageNumber) || 0 } : {}),
        createdAt: new Date().toISOString(),
      };
      await fsp.writeFile(filePath.replace(/\.png$/i, ".json"), JSON.stringify(metadata, null, 2), "utf8");
      images.push({
        name,
        path: filePath,
        url: `data:image/png;base64,${buffer.toString("base64")}`,
        ...metadata,
      });
    }
  }
  const repairNote = String(payload.repairNote || "").trim();
  if (payload.autoUpscale && images.length) {
    const factor = Math.max(1, Math.min(4, Number(payload.upscaleFactor) || 2));
    const model = String(payload.upscaleModel || "auto");
    for (let index = 0; index < images.length; index += 1) {
      try {
        send("flow:progress", {
          stage: `Upscaling ${index + 1}/${images.length} (${factor}x)...`,
          progress: 0.985,
        });
        const original = images[index];
        const upgraded = await upscaleImage(config, { name: original.name, factor, model, texture: Number(config.upscaleTexture ?? 1) });
        images[index] = upgraded;
      } catch (error) {
        send("flow:progress", {
          stage: `Upscale skipped (${index + 1}/${images.length}): ${error?.message || error}`,
          progress: 0.99,
        });
      }
    }
  }
  send("flow:progress", { stage: "Working...", progress: 1 });
  activeJob.promptId = "";
  return { images, seed: built.seed, promptId, width: built.width, height: built.height };
}

function enhanceDetailScript() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "enhance-detail.py")
    : path.join(__dirname, "enhance-detail.py");
}

function styleFinishScript() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "style-finish.py")
    : path.join(__dirname, "style-finish.py");
}

// Hard finish for names that promise a visual invariant (manga-black-white/lineart).
// A prompt/negative alone is not sufficient: Anima will still color a requested "blue pool".
function applyStyleFinish(config, buffer, mode) {
  const cleanMode = String(mode || "").trim().toLowerCase();
  if (!cleanMode) return buffer;
  const script = styleFinishScript();
  const python = resolvePythonForTools(config);
  if (!fs.existsSync(script)) throw new Error("画风后处理脚本缺失：style-finish.py");
  if (!python) throw new Error(`画风「${cleanMode}」需要本地图像后处理，但没有找到可用的 Python/Pillow。请先修复 ComfyUI 运行环境。`);
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const input = path.join(writableTempDir(), `style-finish-${token}.png`);
  const output = path.join(writableTempDir(), `style-finish-${token}-out.png`);
  try {
    fs.writeFileSync(input, buffer);
    const result = spawnSync(python, [script, input, output, cleanMode], { encoding: "utf8", timeout: 120000, windowsHide: true });
    if (!fs.existsSync(output)) {
      throw new Error(`画风后处理失败（${cleanMode}）：${String(result?.stderr || result?.stdout || "没有生成输出").slice(-240)}`);
    }
    return fs.readFileSync(output);
  } finally {
    try { fs.unlinkSync(input); } catch {}
    try { fs.unlinkSync(output); } catch {}
  }
}

// 高清化后做一次线条/细节强化，避免放大后糊成一坨
function preserveTextureScript() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "preserve-texture.py")
    : path.join(__dirname, "preserve-texture.py");
}

// copy original fine texture back onto AI result. classic = 二次元高频；photo = 真实模拟照片级微纹理。
function preserveTexture(config, aiPath, sourcePath, strength = 1.0, mode = "classic") {
  const script = preserveTextureScript();
  if (!fs.existsSync(script)) return { ok: false, reason: "script missing" };
  const python = resolvePythonForTools(config);
  if (!python) return { ok: false, reason: "python missing" };
  const tmp = path.join(writableTempDir(), `texture-${Date.now()}${path.extname(aiPath) || ".png"}`);
  const result = spawnSync(python, [script, aiPath, sourcePath, tmp, String(strength), mode], { encoding: "utf8", timeout: 180000, windowsHide: true });
  if (!fs.existsSync(tmp)) {
    return { ok: false, reason: String(result?.stderr || result?.stdout || "").slice(-140) };
  }
  try {
    fs.copyFileSync(tmp, aiPath);
  } finally {
    try { fs.unlinkSync(tmp); } catch {}
  }
  return { ok: true };
}

function enhanceDetail(config, imagePath, strength = 1.0) {
  const script = enhanceDetailScript();
  if (!fs.existsSync(script)) return { ok: false, reason: "script missing" };
  const python = resolvePythonForTools(config);
  if (!python) return { ok: false, reason: "python missing" };
  const tmp = path.join(writableTempDir(), `enhance-${Date.now()}${path.extname(imagePath) || ".png"}`);
  const result = spawnSync(python, [script, imagePath, tmp, String(strength)], { encoding: "utf8", timeout: 180000, windowsHide: true });
  if (!fs.existsSync(tmp)) {
    return { ok: false, reason: String(result?.stderr || result?.stdout || "").slice(-140) };
  }
  try {
    fs.copyFileSync(tmp, imagePath);
  } finally {
    try { fs.unlinkSync(tmp); } catch {}
  }
  return { ok: true };
}

// 仍然检测到多人时，裁到画面主体（只留一个人），保证单人请求不出多余角色

function countPeopleScript() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "count-people.py")
    : path.join(__dirname, "count-people.py");
}

function countPeople(config, imagePath) {
  const script = countPeopleScript();
  if (!fs.existsSync(script)) return -1;
  const python = resolvePythonForTools(config);
  if (!python) return -1;
  try {
    const result = spawnSync(python, [script, imagePath], { encoding: "utf8", timeout: 60000, windowsHide: true });
    const line = String(result.stdout || "").trim().split(/\r?\n/).pop() || "";
    const parsed = JSON.parse(line);
    return Number.isFinite(parsed?.people) ? parsed.people : -1;
  } catch {
    return -1;
  }
}

async function uploadComfyImage(config, filePath) {
  const buffer = await fsp.readFile(filePath);
  const form = new FormData();
  form.append("image", new Blob([buffer], { type: "image/png" }), path.basename(filePath));
  form.append("overwrite", "true");
  const response = await comfyFetch(
    config.comfyUrl,
    "/upload/image",
    { method: "POST", body: form },
    30000,
  );
  const data = await response.json();
  return data.name || data.filename || path.basename(filePath);
}

async function uploadDataUrl(config, dataUrl) {
  const match = /^data:image\/[a-z0-9.+-]+;base64,(.+)$/i.exec(String(dataUrl || ""));
  if (!match) throw new Error("Reference image is not a data URL");
  const buffer = Buffer.from(match[1], "base64");
  const inputDir = path.join(dataRoot(), "inputs");
  fs.mkdirSync(inputDir, { recursive: true });
  const filePath = path.join(inputDir, `reference-${Date.now()}.png`);
  await fsp.writeFile(filePath, buffer);
  return uploadComfyImage(config, filePath);
}

function buildFaceWorkflow(config, imageName, width, height, prompt) {
  const faceWidth = Math.max(128, Math.round(width * 0.55));
  const faceHeight = Math.max(128, Math.round(height * 0.42));
  const x = Math.max(0, Math.round((width - faceWidth) / 2));
  const y = Math.max(0, Math.round(height * 0.04));
  return {
    1: { class_type: "LoadImage", inputs: { image: imageName } },
    2: {
      class_type: "ImageCrop",
      inputs: { image: ["1", 0], width: faceWidth, height: faceHeight, x, y },
    },
    3: {
      class_type: "ImageScale",
      inputs: { image: ["2", 0], upscale_method: "lanczos", width: 512, height: 512, crop: "disabled" },
    },
    4: { class_type: "UNETLoader", inputs: { unet_name: config.unet, weight_dtype: "default" } },
    5: {
      class_type: "CLIPLoader",
      inputs: { clip_name: config.clip, type: "stable_diffusion", device: "default" },
    },
    6: { class_type: "VAELoader", inputs: { vae_name: config.vae } },
    7: {
      class_type: "CLIPTextEncode",
      inputs: { text: `${prompt}, detailed face, symmetrical eyes, sharp eyes`, clip: ["5", 0] },
    },
    8: {
      class_type: "CLIPTextEncode",
      inputs: { text: "blurry face, asymmetric eyes, deformed face, text, watermark", clip: ["5", 0] },
    },
    9: { class_type: "VAEEncode", inputs: { pixels: ["3", 0], vae: ["6", 0] } },
    10: {
      class_type: "KSampler",
      inputs: {
        model: ["4", 0],
        positive: ["7", 0],
        negative: ["8", 0],
        latent_image: ["9", 0],
        seed: Math.floor(Math.random() * 2 ** 31),
        steps: Math.max(4, Math.min(20, Number(config.faceSteps) || 8)),
        cfg: 4,
        sampler_name: "euler",
        scheduler: "simple",
        denoise: 0.35,
      },
    },
    11: { class_type: "VAEDecode", inputs: { samples: ["10", 0], vae: ["6", 0] } },
    14: {
      class_type: "SolidMask",
      inputs: { value: 1, width: 512, height: 512 },
    },
    15: {
      class_type: "FeatherMask",
      inputs: { mask: ["14", 0], left: 32, top: 32, right: 32, bottom: 32 },
    },
    12: {
      class_type: "ImageCompositeMasked",
      inputs: { destination: ["1", 0], source: ["11", 0], x, y, resize_source: false, mask: ["15", 0] },
    },
    13: { class_type: "SaveImage", inputs: { images: ["12", 0], filename_prefix: "LumenFace" } },
    _crop: { width: faceWidth, height: faceHeight, x, y },
  };
}

const detailWorkflow = require("./detail-workflow.cjs");

// 局部精修：按区域裁切 → 放大重绘 → 缩回 → 羽化贴回原图。
// 区域 / 部位由 payload.detailRegion、payload.detailPart 决定（renderer 传）。
function resolvePythonForTools(config) {
  const root = String(config?.comfyDir || "");
  const candidates = [
    config?.pythonExe,
    root && path.join(root, "python_embeded", "python.exe"),
    root && path.join(root, ".venv", "Scripts", "python.exe"),
    root && path.resolve(root, "..", ".venv", "Scripts", "python.exe"),
    root && path.resolve(root, "..", "..", ".venv", "Scripts", "python.exe"),
    root && path.join(root, "venv", "Scripts", "python.exe"),
    root && path.join(root, "python.exe"),
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate)) || "";
}

function detectPartRect(config, imagePath, part) {
  const script = app.isPackaged
    ? path.join(process.resourcesPath, "detect-pose.py")
    : path.join(__dirname, "detect-pose.py");
  if (!fs.existsSync(script)) return null;
  const python = resolvePythonForTools(config);
  if (!python) return null;
  try {
    const result = spawnSync(python, [script, imagePath, part], {
      encoding: "utf8",
      timeout: 90000,
      windowsHide: true,
    });
    const lines = String(result.stdout || "").trim().split(/\r?\n/);
    const last = lines[lines.length - 1] || "";
    const parsed = JSON.parse(last);
    if (!parsed?.ok) {
      send("flow:progress", { stage: `Detect skipped: ${parsed?.reason || "unknown"}`, progress: 0.96 });
      return null;
    }
    return { x: parsed.x, y: parsed.y, width: parsed.w, height: parsed.h, part: parsed.part, conf: parsed.conf };
  } catch (error) {
    send("flow:progress", { stage: `Detect skipped: ${error?.message || error}`, progress: 0.96 });
    return null;
  }
}

async function detailPartLocal(config, options) {
  const imageName = await uploadComfyImage(config, options.path);
  const built = detailWorkflow.buildDetailWorkflow({
    config,
    imageName,
    width: options.width,
    height: options.height,
    prompt: options.prompt,
    negative: options.negative,
    seed: options.seed,
    steps: options.steps,
    cfg: options.cfg,
    denoise: options.denoise,
    region: options.region || "bottom",
    part: options.part || "feet",
    zoom: Number(options.zoom) || 1,
    rect: options.rect || null,
    filenamePrefix: "LumenDetail",
  });
  send("flow:progress", { stage: "Detail pass...", progress: 0.97 });
  const response = await comfyFetch(
    config.comfyUrl,
    "/prompt",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: built.workflow, client_id: `lumen-detail-${Date.now()}` }),
    },
    20000,
  ).then((item) => item.json());
  if (response?.error) throw new Error(JSON.stringify(response.error));
  const promptId = response.prompt_id;
  let entry = null;
  for (let index = 0; index < 300; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const history = await comfyFetch(config.comfyUrl, `/history/${promptId}`, {}, 8000).then((item) => item.json());
    entry = history?.[promptId];
    if (entry) break;
    if (index > 260) throw new Error("Detail pass timeout");
  }
  const output = Object.values(entry?.outputs || {}).flatMap((item) => item.images || [])[0];
  if (!output) throw new Error("Detail pass returned no image");
  const query = new URLSearchParams({
    filename: output.filename,
    subfolder: output.subfolder || "",
    type: output.type || "output",
  });
  const finalResponse = await comfyFetch(config.comfyUrl, `/view?${query.toString()}`, {}, 30000);
  const buffer = Buffer.from(await finalResponse.arrayBuffer());
  const filePath = path.join(outputDir(), `flow-${Date.now()}-detail.png`);
  await fsp.writeFile(filePath, buffer);
  return { name: path.basename(filePath), path: filePath, url: `data:image/png;base64,${buffer.toString("base64")}` };
}

async function detailFace(config, imagePath, width, height, prompt) {
  const imageName = await uploadComfyImage(config, imagePath);
  const built = buildFaceWorkflow(config, imageName, width, height, prompt);
  delete built._crop;
  send("flow:progress", { stage: "Face detailer...", progress: 0.7 });
  const response = await comfyFetch(
    config.comfyUrl,
    "/prompt",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: built, client_id: `lumen-face-${Date.now()}` }),
    },
    20000,
  ).then((item) => item.json());
  if (response?.error) throw new Error(JSON.stringify(response.error));
  const promptId = response.prompt_id;
  let entry = null;
  for (let index = 0; index < 300; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const history = await comfyFetch(config.comfyUrl, `/history/${promptId}`, {}, 8000).then((item) => item.json());
    entry = history?.[promptId];
    if (entry) break;
    if (index > 240) throw new Error("Face detailer timeout");
  }
  const output = Object.values(entry?.outputs || {}).flatMap((item) => item.images || [])[0];
  if (!output) throw new Error("Face detailer returned no image");
  const query = new URLSearchParams({
    filename: output.filename,
    subfolder: output.subfolder || "",
    type: output.type || "output",
  });
  const finalResponse = await comfyFetch(config.comfyUrl, `/view?${query.toString()}`, {}, 30000);
  const buffer = Buffer.from(await finalResponse.arrayBuffer());
  const filePath = path.join(outputDir(), `flow-${Date.now()}-face.png`);
  await fsp.writeFile(filePath, buffer);
  return { name: path.basename(filePath), path: filePath, url: `data:image/png;base64,${buffer.toString("base64")}` };
}

function apiSize(width, height) {
  const ratio = width / height;
  if (ratio > 1.2) return "1792x1024";
  if (ratio < 0.85) return "1024x1792";
  return "1024x1024";
}

async function runApi(payload) {
  const config = readConfig();
  if (!config.apiUrl || !config.apiKey) {
    throw new Error("API mode needs an endpoint and API key in Settings.");
  }
  const width = Math.max(256, Math.min(2048, Number(payload.width) || 1024));
  const height = Math.max(256, Math.min(2048, Number(payload.height) || 1024));
  const batch = Math.max(1, Math.min(10, Number(payload.batch) || 1));
  const prompt = String(payload.prompt || "").trim();
  if (!prompt) throw new Error("Prompt is empty");
  const endpoint = /\/images\/generations$/i.test(config.apiUrl)
    ? config.apiUrl
    : `${config.apiUrl.replace(/\/$/, "")}/images/generations`;
  send("flow:progress", { stage: "Requesting external image API...", progress: 0.1 });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180000);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.apiModel,
        prompt,
        n: batch,
        size: apiSize(width, height),
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`API ${response.status}: ${text.slice(0, 600)}`);
    }
    const data = await response.json();
    const items = Array.isArray(data.data) ? data.data : [];
    if (!items.length) throw new Error("API returned no images");
    const images = [];
    for (const item of items) {
      let buffer;
      if (item.b64_json) {
        buffer = Buffer.from(item.b64_json, "base64");
      } else if (item.url) {
        const imageResponse = await fetch(item.url, { signal: controller.signal });
        if (!imageResponse.ok) throw new Error(`API image download ${imageResponse.status}`);
        buffer = Buffer.from(await imageResponse.arrayBuffer());
      } else {
        continue;
      }
      const name = `api-${Date.now()}-${images.length + 1}.png`;
      const filePath = path.join(outputDir(), name);
      await fsp.writeFile(filePath, buffer);
      const metadata = {
        name,
        prompt: String(payload.prompt || ""),
        originalPrompt: String(payload.originalPrompt ?? payload.prompt ?? ""),
        originalNegative: String(payload.originalNegative ?? ""),
        negativePrompt: String(payload.negative || ""),
        seed: built.seed,
        steps: built.steps,
        cfg: built.cfg,
        width: built.width,
        height: built.height,
        model: payload.unet || config.unet,
        lora: payload.lora || (payload.storyStudio === true ? "" : config.lora) || "",
        performanceProfile: payload.performanceProfile || "manual",
        pixelProfile: payload.pixelProfile || "manual",
        pixelTier: payload.pixelTier || "",
        ...(payload.storyStudio === true && payload.storyProjectId ? { storyStudio: true, storyProjectId: String(payload.storyProjectId), storyProjectTitle: String(payload.storyProjectTitle || ""), storyPageId: String(payload.storyPageId || ""), storyPageTitle: String(payload.storyPageTitle || ""), storyPageNumber: Number(payload.storyPageNumber) || 0 } : {}),
        createdAt: new Date().toISOString(),
      };
      await fsp.writeFile(filePath.replace(/\.png$/i, ".json"), JSON.stringify(metadata, null, 2), "utf8");
      images.push({
        name,
        path: filePath,
        url: `data:image/png;base64,${buffer.toString("base64")}`,
        ...metadata,
      });
    }
    if (!images.length) throw new Error("API returned no usable image data");
    send("flow:progress", { stage: "Done", progress: 1 });
    return { images, seed: 0, width, height, api: true };
  } finally {
    clearTimeout(timer);
  }
}

let splashWindow = null;
let firstLaunchSession = false;

function firstLaunchMarker() {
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
  splashWindow.loadFile(path.join(__dirname, "splash.html"), {
    query: { first: first ? "1" : "0" },
  });
  splashWindow.webContents.on("did-finish-load", () => {
    try {
      splashWindow.webContents.executeJavaScript(
        `window.setVersion(${JSON.stringify(app.getVersion())}); window.setFirst(${first ? "true" : "false"});`,
      );
    } catch {}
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
    autoHideMenuBar: true,
    icon: path.join(__dirname, "renderer", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  mainWindow.loadFile(path.join(__dirname, "renderer", "index.html"));
  const splashStartedAt = Date.now();
  mainWindow.once("ready-to-show", () => {
    const elapsed = Date.now() - splashStartedAt;
    const minVisible = firstLaunchSession ? 3200 : 1000;
    const wait = Math.max(0, minVisible - elapsed);
    setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      mainWindow.show();
      mainWindow.focus();
      closeSplash();
    }, wait);
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  ensureDirs();
  firstLaunchSession = isFirstLaunch();
  createSplash(firstLaunchSession);
  if (firstLaunchSession) markLaunched();
  createWindow();
  // 后台预热：已部署运行环境时提前拉起 ComfyUI，避免首次生成时等启动
  setTimeout(() => {
    try {
      const cfg = readConfig();
      const runtime = runtimeCheck();
      if (!runtime.ready) return;
      if (cfg.lowVram) return; // 低显存模式由用户手动启动，避免开机就占显存
      void (async () => {
        const status = await health(cfg);
        if (status.ok) return;
        await startComfy();
        await waitForComfy(cfg, { timeoutMs: 180000 });
      })().catch(() => {});
    } catch {}
  }, 4000);
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  try { if (runtimeProcess?.pid) spawnSync("taskkill", ["/PID", String(runtimeProcess.pid), "/T", "/F"], { windowsHide: true }); } catch {}
  try { if (llmProcess?.pid) spawnSync("taskkill", ["/PID", String(llmProcess.pid), "/T", "/F"], { windowsHide: true }); } catch {}
  if (comfyProcess && comfyProcess.pid) {
    try {
      if (process.platform === "win32") {
        spawnSync("taskkill", ["/PID", String(comfyProcess.pid), "/T", "/F"], { windowsHide: true });
      } else {
        comfyProcess.kill("SIGTERM");
      }
    } catch {
      // best effort: closing the app must not be blocked by a child process
    }
    comfyProcess = null;
  }
});

async function comfyObjectInfo(config) {
  const response = await comfyFetch(config.comfyUrl, "/object_info", {}, 60000);
  return response.json();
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
  const data = await response.json();
  return data?.name || path.basename(filePath);
}

async function visionTempFromDataUrl(dataUrl, name) {
  const match = String(dataUrl || "").match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/);
  if (!match) throw new Error("图片数据格式不对");
  const ext = match[1] === "jpeg" ? "jpg" : match[1];
  const safe = String(name || "dropped").replace(/[\\/:*?"<>|\s]+/g, "-").slice(0, 40) || "dropped";
  const file = path.join(writableTempDir(), `vision-${Date.now()}-${safe}.${ext}`);
  await fsp.writeFile(file, Buffer.from(match[2], "base64"));
  return file;
}

async function visionDescribe(payload) {
  const config = readConfig();
  let filePath = String(payload?.path || "");
  if (!filePath && payload?.dataUrl) filePath = await visionTempFromDataUrl(payload.dataUrl, payload?.name);
  if (!filePath || !fs.existsSync(filePath)) throw new Error("找不到要识别的图片");
  const hint = String(payload?.hint || "").trim();
  await ensureComfyReady(config);

  const info = await comfyObjectInfo(config);
  const hasFlorence = Object.prototype.hasOwnProperty.call(info, "Florence2Run");
  const hasWd14 = Object.prototype.hasOwnProperty.call(info, "WD14Tagger|pysssss");
  const hasSaveText = Object.prototype.hasOwnProperty.call(info, "SaveText|pysssss");
  if (!hasFlorence || !hasWd14 || !hasSaveText) {
    throw new Error("读图插件未安装：请在软件目录运行 install-vision.ps1（自动装 Florence-2 / WD14 插件与模型），然后重启软件");
  }

  const outDir = comfyOutputDir(config);
  if (!outDir) throw new Error("找不到 ComfyUI 输出目录");
  const stamp = `lumen_vision_${Date.now()}`;
  const capRel = `${stamp}/caption.txt`;
  const tagRel = `${stamp}/tags.txt`;
  try {
    await fsp.mkdir(path.join(outDir, stamp), { recursive: true });
  } catch {}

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

  const queuedResponse = await comfyFetch(
    config.comfyUrl,
    "/prompt",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: workflow, client_id: `lumen-vision-${Date.now()}` }),
    },
    30000,
  );
  const queued = await queuedResponse.json();
  const promptId = queued?.prompt_id;
  if (!promptId) throw new Error("ComfyUI 没有接受识图任务");

  const started = Date.now();
  let caption = "";
  let tags = "";
  while (Date.now() - started < 20 * 60 * 1000) {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    let history = null;
    try {
      const response = await comfyFetch(config.comfyUrl, `/history/${promptId}`, {}, 20000);
      history = await response.json();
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
  try {
    await comfyFetch(
      config.comfyUrl,
      "/free",
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ unload_models: true, free_memory: true }) },
      15000,
    );
  } catch {}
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

ipcMain.handle("flow:version", () => app.getVersion());
ipcMain.handle("flow:config:get", () => readConfig());
ipcMain.handle("flow:config:set", (_event, patch) => writeConfig(patch));
ipcMain.handle("flow:health", () => health(readConfig()));
ipcMain.handle("flow:models", () => listModels());
ipcMain.handle("flow:training:ingest", (_event, payload) => ingestTrainingBatch(payload));
ipcMain.handle("flow:workflow:preview", (_event, payload) => previewWorkflow(payload));
ipcMain.handle("flow:references:list", () => listReferences());
ipcMain.handle("flow:references:add", (_event, payload) => addReference(payload));
ipcMain.handle("flow:references:data", (_event, payload) => readReferenceData(payload));
ipcMain.handle("flow:references:set-category", (_event, payload) => {
  const ids = new Set((payload?.ids || []).map(String));
  const category = String(payload?.category || "custom_uncategorized");
  const categoryType = String(payload?.categoryType || "custom");
  const items = referenceLibraryIndex().map((entry) =>
    ids.has(entry.id) ? { ...entry, category, categoryType } : entry
  );
  writeReferenceLibrary(items);
  return listReferences();
});
ipcMain.handle("flow:references:remove", (_event, payload) => {
  const items = referenceLibraryIndex();
  const item = items.find((entry) => entry.id === payload.id);
  if (item) {
    try { fs.unlinkSync(path.join(referenceLibraryRoot(), item.file)); } catch {}
    writeReferenceLibrary(items.filter((entry) => entry.id !== payload.id));
  }
  return listReferences();
});
ipcMain.handle("flow:references:open", () => shell.openPath(referenceLibraryRoot()));
ipcMain.handle("flow:references:crop-single", (_event, payload) => cropReferenceToSingle(payload));
ipcMain.handle("flow:tutorial:open", (_event, anchor) => openTutorial(anchor));
ipcMain.handle("flow:start", async () => startComfy());
ipcMain.handle("flow:generate", async (_event, payload) => {
  const config = readConfig();
  if (payload?.storyStudio === true && String(config.engine || "local") !== "local") throw new Error("故事画室采用严格本地模式：检测到生图引擎被设为外部 API。请切回本机 ComfyUI；故事画册页面不会提交到外部生图服务。");
  return config.engine === "api" ? runApi(payload) : runComfy(payload);
});

ipcMain.handle("flow:choose-dir", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ["openDirectory"],
    title: "Select ComfyUI folder",
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle("flow:runtime:install", (event, payload) => installRuntime(payload, event.sender));
ipcMain.handle("flow:stylepacks:list", () => stylePackStatus());
ipcMain.handle("flow:stylepacks:install", (event, payload) => installStylePacks(payload, event.sender));
ipcMain.handle("flow:dialog:pick-archive", async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const result = await dialog.showOpenDialog(win, {
    title: "选择已下载的 ComfyUI 压缩包",
    properties: ["openFile"],
    filters: [{ name: "ComfyUI portable", extensions: ["7z"] }],
  });
  return result.canceled ? "" : result.filePaths[0];
});

ipcMain.handle("flow:runtime:use-existing", async (_event, payload) => {
  const dir = String(payload?.comfyDir || "").trim();
  if (!dir) throw new Error("请选择 ComfyUI 所在目录");
  const candidates = [dir, path.join(dir, "ComfyUI_windows_portable")];
  let comfyDir = "";
  let pythonExe = "";
  for (const root of candidates) {
    const script = [path.join(root, "ComfyUI", "main.py"), path.join(root, "main.py")].find((file) => fs.existsSync(file));
    const python = [
      path.join(root, "python_embeded", "python.exe"),
      path.join(root, ".venv", "Scripts", "python.exe"),
      path.join(root, "venv", "Scripts", "python.exe"),
    ].find((file) => fs.existsSync(file));
    if (script && python) { comfyDir = root; pythonExe = python; break; }
  }
  if (!comfyDir) throw new Error("这个目录里没找到 ComfyUI（需要 ComfyUI\\main.py 和 python_embeded\\python.exe）");
  const models = {
    unet: "anima-base-v1.0.safetensors",
    clip: "qwen_3_06b_base.safetensors",
    vae: "qwen_image_vae.safetensors",
  };
  const base = path.join(comfyDir, "ComfyUI", "models");
  const missing = [
    path.join(base, "diffusion_models", models.unet),
    path.join(base, "text_encoders", models.clip),
    path.join(base, "vae", models.vae),
  ].filter((file) => !fs.existsSync(file));
  writeConfig({ comfyDir, pythonExe, unet: models.unet, clip: models.clip, vae: models.vae, lora: "", checkpoint: "" });
  return { ok: true, comfyDir, pythonExe, missingModels: missing.map((file) => path.basename(file)), runtime: runtimeCheck() };
});

ipcMain.handle("flow:runtime:cancel", () => {
  runtimeCancelled = true;
  if (runtimeProcess?.pid) {
    try { spawnSync("taskkill", ["/PID", String(runtimeProcess.pid), "/T", "/F"], { windowsHide: true }); } catch {}
  }
  return { ok: true };
});
ipcMain.handle("flow:dialog:pick-folder", async (event, payload) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const result = await dialog.showOpenDialog(win, {
    title: "选择安装目录",
    properties: ["openDirectory", "createDirectory"],
    defaultPath: String(payload?.defaultPath || "") || undefined,
  });
  return result.canceled ? "" : result.filePaths[0];
});
ipcMain.handle("flow:runtime:check", () => runtimeCheck());
ipcMain.handle("flow:llm:setup", () => setupLocalLlm());
ipcMain.handle("flow:llm:status", () => llmStatus());
ipcMain.handle("flow:llm:start", () => startLlm());
ipcMain.handle("flow:llm:stop", () => stopLlm());
async function llmTranslateVision(payload) {
  const caption = String(payload?.caption || "").trim();
  const tags = String(payload?.tags || "").trim();
  if (!caption && !tags) return { zhCaption: "", zhSummary: "" };
  const config = readConfig();
  await startLlm();
  const system = [
    "你是画面描述翻译器，只做翻译与归纳，不添加原描述没有的信息。",
    '输出严格 JSON：{"zh_caption":"整段画面描述的中文翻译","zh_summary":"用中文概括：人数、角色外观、服装、动作、场景、光线，一句到两句"}',
    "不要输出 Markdown，不要解释。",
  ].join("");
  const user = `画面描述（英文）：${caption}\n画面标签：${tags.slice(0, 1200)}`;
  const response = await fetch(`http://127.0.0.1:${LLM_PORT}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "lumen-local",
      messages: withNoThink([
        { role: "system", content: system },
        { role: "user", content: user },
      ], resolveLlmModelPath(config)),
      temperature: 0.2,
      max_tokens: 700,
      stream: false,
      chat_template_kwargs: { enable_thinking: false },
    }),
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) throw new Error(`本地 AI 翻译失败 (${response.status})`);
  const data = await response.json();
  const raw = String(data?.choices?.[0]?.message?.content || "").trim();
  let parsed = {};
  try {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    parsed = { zh_caption: raw, zh_summary: "" };
  }
  return {
    zhCaption: String(parsed.zh_caption || "").trim(),
    zhSummary: String(parsed.zh_summary || "").trim(),
  };
}

ipcMain.handle("flow:llm:chat", (_event, payload) => chatLlm(payload));
ipcMain.handle("flow:llm:abort", () => {
  const aborted = Boolean(llmAbortController);
  if (llmAbortController) llmAbortController.abort();
  return { ok: true, aborted };
});
ipcMain.handle("flow:llm:translate-vision", (_event, payload) => llmTranslateVision(payload));
ipcMain.handle("flow:llm:resolve-tag", (_event, payload) => resolveCharacterTag(payload?.text));
ipcMain.handle("flow:cancel", async () => {
  activeJob.aborted = true;
  try {
    const config = readConfig();
    await comfyFetch(config.comfyUrl, "/interrupt", { method: "POST", body: "{}", headers: { "Content-Type": "application/json" } }, 5000);
    await comfyFetch(config.comfyUrl, "/queue", { method: "POST", body: JSON.stringify({ clear: true }), headers: { "Content-Type": "application/json" } }, 5000);
  } catch {}
  return { ok: true };
});

ipcMain.handle("flow:character:appearance:list", () => readAppearances());
ipcMain.handle("flow:character:appearance:set", (_event, payload) => {
  const key = normalizeCharKey(payload?.name);
  const tags = Array.isArray(payload?.tags)
    ? payload.tags.map((tag) => String(tag || "").trim()).filter(Boolean)
    : String(payload?.tags || "").split(",").map((tag) => tag.trim()).filter(Boolean);
  if (!key || !tags.length) return { ok: false, reason: "name/tags required" };
  const data = readAppearances();
  data[key] = { tags, updatedAt: new Date().toISOString() };
  const ok = writeAppearances(data);
  return { ok, count: Object.keys(data).length };
});
ipcMain.handle("flow:character:appearance:remove", (_event, payload) => {
  const key = normalizeCharKey(payload?.name);
  const data = readAppearances();
  if (data[key]) delete data[key];
  const ok = writeAppearances(data);
  return { ok, count: Object.keys(data).length };
});

// ---------- 作品笔记 / 评分本机备份 ----------
let workNotesStoreCache = null;
function workNotesStore() {
  const root = dataRoot();
  if (!workNotesStoreCache || workNotesStoreCache.rootDir !== root) workNotesStoreCache = createWorkNotesStore(root);
  return workNotesStoreCache;
}
ipcMain.handle("flow:work-notes:load", () => workNotesStore().load());
ipcMain.handle("flow:work-notes:save", (_event, payload) => workNotesStore().save(payload));

// ---------- Lumen 故事画室 / 无字连环画（本地项目） ----------
let storyStoreCache = null;
function storyStore() {
  const root = dataRoot();
  if (!storyStoreCache || storyStoreCache.rootDir !== root) {
    storyStoreCache = createStoryStore(path.join(root, "story-studio"));
    storyStoreCache.rootDir = root;
  }
  return storyStoreCache;
}
ipcMain.handle("flow:story:list", () => storyStore().list());
ipcMain.handle("flow:story:load", (_event, id) => storyStore().load(id));
ipcMain.handle("flow:story:save", (_event, project) => storyStore().save(project));
ipcMain.handle("flow:story:delete", (_event, id) => storyStore().remove(id));
ipcMain.handle("flow:story:export", (_event, id) => storyStore().exportText(id));
ipcMain.handle("flow:story:import", (_event, text) => storyStore().importText(text));
// External images are copied into <dataRoot>/story-studio/<project>/extras.
// The original outside file is never modified or required again afterwards.
ipcMain.handle("flow:story:pick-extras", async (event, payload) => {
  const project = storyStore().load(String(payload?.projectId || ""));
  if ((project.extras || []).length >= StoryCore.MAX_EXTRAS) throw new Error(`每个故事画册最多插入 ${StoryCore.MAX_EXTRAS} 张外部画面`);
  const owner = BrowserWindow.fromWebContents(event.sender);
  const options = {
    title: "插入作品目录外的画面",
    buttonLabel: "插入到故事画册",
    properties: ["openFile", "multiSelections"],
    filters: [{ name: "图片", extensions: ["png", "jpg", "jpeg", "webp"] }],
  };
  const picked = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options);
  if (picked.canceled || !picked.filePaths?.length) return { canceled: true, project };
  const records = importStoryExtras(storyStore().root, project.id, picked.filePaths);
  if (!records.length) throw new Error("没有可插入的 PNG / JPG / WEBP 图片");
  for (const record of records) {
    try {
      const image = nativeImage.createFromPath(record.path);
      if (!image.isEmpty()) { const size = image.getSize(); record.width = Number(size.width) || 0; record.height = Number(size.height) || 0; }
    } catch {}
  }
  let updated = StoryCore.addExtras(project, records);
  updated = await storyStore().save(updated);
  return { canceled: false, project: updated, addedIds: records.map((record) => record.id) };
});
ipcMain.handle("flow:story:remove-extra", async (_event, payload) => {
  const project = storyStore().load(String(payload?.projectId || ""));
  const updated = StoryCore.removeExtra(project, String(payload?.extraId || ""));
  if (updated === project) return { ok: false, error: "这张外部画面不在画册中", project };
  return { ok: true, project: await storyStore().save(updated) };
});
ipcMain.handle("flow:story:image", (_event, requested) => {
  try {
    const roots = [path.resolve(outputDir()), path.resolve(storyStore().root)];
    const file = path.resolve(String(requested || ""));
    if (!roots.some((root) => file.startsWith(root + path.sep)) || !/\.(png|jpe?g|webp)$/i.test(file)) return "";
    const buf = fs.readFileSync(file); const ext = path.extname(file).toLowerCase();
    return `data:${ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg"};base64,${buf.toString("base64")}`;
  } catch { return ""; }
});
ipcMain.handle("flow:story:image-exists", (_event, requested) => {
  try {
    const roots = [path.resolve(outputDir()), path.resolve(storyStore().root)], file = path.resolve(String(requested || ""));
    return roots.some((root) => file.startsWith(root + path.sep)) && /\.(png|jpe?g|webp)$/i.test(file) && fs.existsSync(file) && fs.statSync(file).isFile();
  } catch { return false; }
});
// Extract a liked frame as an independent illustration. We copy (never move) the original pixels,
// record provenance separately from story grouping so Archive lists it as an ordinary piece.
ipcMain.handle("flow:story:save-illustration", async (_event, payload) => {
  ensureDirs();
  const project = storyStore().load(String(payload?.projectId || ""));
  let page = null, candidate = null;
  for (let i = 0; i < project.pages.length; i += 1) { const pg = project.pages[i], c = (pg.candidates || []).find((x) => x.id === String(payload?.candidateId || "")); if (c) { page = pg; candidate = c; break; } }
  if (!page || !candidate) throw new Error("要收藏的故事画面不存在。");
  const root = path.resolve(outputDir()), src = path.resolve(String(candidate.path || "")), ext = path.extname(src).toLowerCase();
  if (!src.startsWith(root + path.sep) || !/\.(png|jpe?g|webp)$/.test(ext) || !fs.existsSync(src)) throw new Error("这张画面的本地文件已不存在，无法另存为插画。");
  for (const ent of await fsp.readdir(outputDir(), { withFileTypes: true })) {
    if (!ent.isFile() || !/\.json$/i.test(ent.name)) continue;
    try { const meta = JSON.parse(await fsp.readFile(path.join(outputDir(), ent.name), "utf8")), from = meta.savedFromStory; if (from?.projectId === project.id && from?.candidateId === candidate.id && fs.existsSync(path.join(outputDir(), meta.name || ent.name.replace(/\.json$/i, ".png")))) return { ok: true, alreadySaved: true, name: meta.name, path: path.join(outputDir(), meta.name || ""), metadata: meta }; } catch {}
  }
  const name = `illustration-${Date.now()}-${crypto.randomBytes(3).toString("hex")}${ext}`, dest = path.join(outputDir(), name);
  let meta = {}; try { meta = JSON.parse(await fsp.readFile(src.replace(/\.[^.]+$/, ".json"), "utf8")); } catch {}
  const clean = { ...meta, name, createdAt: new Date().toISOString(), savedFromStory: { projectId: project.id, title: project.title, pageId: page.id, pageTitle: page.title, pageNumber: project.pages.indexOf(page) + 1, candidateId: candidate.id, seed: candidate.seed, outdated: StoryCore.candidateIsOutdated(project, page, candidate) } };
  for (const key of ["storyStudio", "storyProjectId", "storyProjectTitle", "storyPageId", "storyPageTitle", "storyPageNumber"]) delete clean[key];
  await fsp.copyFile(src, dest, fs.constants.COPYFILE_EXCL);
  await fsp.writeFile(dest.replace(/\.[^.]+$/, ".json"), JSON.stringify(clean, null, 2), "utf8");
  return { ok: true, alreadySaved: false, name, path: dest, metadata: clean };
});
// Batch deletion inside the story viewer. Only selected candidate files are removed; other
// frames, texts and the project remain. Old/outdated files are intentionally selectable too.
ipcMain.handle("flow:story:delete-candidates", async (_event, payload) => {
  ensureDirs();
  const project = storyStore().load(String(payload?.projectId || "")), ids = new Set((Array.isArray(payload?.candidateIds) ? payload.candidateIds : []).slice(0, 500).map(String));
  if (!ids.size) return { ok: true, project, deletedCandidateIds: [], skipped: [] };
  const root = path.resolve(outputDir()), targets = [], skipped = [];
  for (const page of project.pages) for (const c of page.candidates || []) if (ids.has(c.id)) {
    const file = path.resolve(String(c.path || "")); if (!file.startsWith(root + path.sep) || !/\.(png|jpe?g|webp)$/i.test(file)) { skipped.push(c.id); continue; }
    targets.push({ pageId: page.id, candidateId: c.id, file });
  }
  if (!targets.length) throw new Error("没有可删除的本地故事图片（路径校验未通过）。");
  for (const t of targets) {
    for (const file of [t.file, t.file.replace(/\.[^.]+$/, ".json"), path.join(thumbDir(), path.basename(t.file).replace(/\.[^.]+$/, ".jpg"))]) { try { await fsp.unlink(file); } catch {} }
    try { await setHiddenWorks({ names: [path.basename(t.file)], hidden: false }); } catch {}
  }
  let updated = project;
  for (const t of targets) updated = StoryCore.removeCandidate(updated, t.pageId, t.candidateId);
  updated = await storyStore().save(updated);
  return { ok: true, project: updated, deletedCandidateIds: targets.map((t) => t.candidateId), skipped };
});

// ---------- Lumen Phone Bridge（桌面只读媒体服务器 + 可选 HTTPS 临时隧道） ----------
let companionBridge = null;
function resolveCompanionCloudflared() {
  const candidates = [process.env.LUMEN_CLOUDFLARED, path.join(process.resourcesPath || "", "bin", "cloudflared.exe"), path.join(__dirname, "bin", "cloudflared.exe"), path.join(dataRoot(), "companion", "cloudflared.exe")].filter(Boolean);
  for (const candidate of candidates) { try { if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate; } catch {} }
  return "";
}
function resolveCompanionSsh() {
  for (const candidate of [process.env.LUMEN_SSH, "C:\\Windows\\System32\\OpenSSH\\ssh.exe"]) { try { if (candidate && fs.existsSync(candidate)) return candidate; } catch {} }
  return "";
}
function companion() {
  if (!companionBridge) companionBridge = createCompanionBridge({ staticDir: path.join(__dirname, "companion"), resolveCloudflared: resolveCompanionCloudflared, resolveSsh: resolveCompanionSsh, outputDir, getStoryStore: storyStore, ensureThumb: (file, name) => ensureThumb(file, name), version: (() => { try { return require("./package.json").version; } catch { return ""; } })() });
  return companionBridge;
}
ipcMain.handle("flow:companion:status", () => companion().status());
ipcMain.handle("flow:companion:start", () => companion().start({ tunnel: true }));
ipcMain.handle("flow:companion:retry-tunnel", () => companion().startTunnel());
ipcMain.handle("flow:companion:stop", () => companion().stop());
app.on("before-quit", () => { try { void companionBridge?.stop(); } catch {} });

// ---------- 本机原图拖出（支持多文件，Electron 39 startDrag.files） ----------
let lastDragRequest = { files: [], skipped: [], at: "" };
ipcMain.on("flow:files:start-drag", (event, requested) => {
  const resolved = resolveDragFiles(requested, outputDir());
  lastDragRequest = { files: resolved.files, skipped: resolved.skipped, at: new Date().toISOString() };
  if (!resolved.files.length) return;
  try {
    let icon = nativeImage.createFromPath(resolved.files[0]);
    if (!icon.isEmpty()) icon = icon.resize({ width: 64 });
    else icon = nativeImage.createFromPath(path.join(__dirname, "icon-lite-512.png"));
    if (!icon.isEmpty()) event.sender.startDrag({ files: resolved.files, icon });
  } catch {}
});
ipcMain.handle("flow:files:last-drag", () => lastDragRequest);

// ---------- 隐藏作品 ----------
function hiddenWorksPath() {
  return path.join(dataRoot(), "hidden-works.json");
}

function readHiddenWorks() {
  const file = hiddenWorksPath();
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    return new Set(Array.isArray(raw) ? raw.filter((name) => typeof name === "string") : []);
  } catch (error) {
    // JSON 损坏时尽量抢救：提取所有带图片后缀的字符串，并把损坏文件留档
    try {
      const text = fs.readFileSync(file, "utf8");
      const names = [...text.matchAll(/"([^"\\]+?\.(?:png|jpe?g|webp))"/gi)].map((match) => match[1]);
      if (names.length) {
        try { fs.copyFileSync(file, `${file}.corrupt-${Date.now()}`); } catch {}
        const recovered = [...new Set(names)].sort();
        try { fs.writeFileSync(file, JSON.stringify(recovered, null, 2), "utf8"); } catch {}
        return new Set(recovered);
      }
    } catch {}
    return new Set();
  }
}

let hiddenWriteChain = Promise.resolve();

async function writeHiddenWorks(set) {
  const list = [...set].sort();
  hiddenWriteChain = hiddenWriteChain.then(async () => {
    await fsp.mkdir(dataRoot(), { recursive: true });
    const target = hiddenWorksPath();
    const temp = `${target}.tmp`;
    await fsp.writeFile(temp, JSON.stringify(list, null, 2), "utf8");
    await fsp.rename(temp, target);
  }).catch(() => {});
  await hiddenWriteChain;
  return list;
}

async function setHiddenWorks(payload) {
  const names = (Array.isArray(payload?.names) ? payload.names : [payload?.name])
    .map((name) => path.basename(String(name || "")))
    .filter((name) => /\.(png|jpe?g|webp)$/i.test(name));
  const makeHidden = payload?.hidden !== false;
  const result = { hidden: [] };
  hiddenWriteChain = hiddenWriteChain.then(async () => {
    const hidden = readHiddenWorks();
    for (const name of names) {
      if (makeHidden) hidden.add(name); else hidden.delete(name);
    }
    const list = [...hidden].sort();
    const target = hiddenWorksPath();
    const temp = `${target}.tmp`;
    await fsp.mkdir(dataRoot(), { recursive: true });
    await fsp.writeFile(temp, JSON.stringify(list, null, 2), "utf8");
    await fsp.rename(temp, target);
    result.hidden = list;
  });
  await hiddenWriteChain.catch(() => {});
  return result;
}

// ---------- 作品栏自由排序 ----------
let galleryOrderStoreCache = null;
function galleryOrderStore() {
  const root = dataRoot();
  if (!galleryOrderStoreCache || galleryOrderStoreCache.rootDir !== root) galleryOrderStoreCache = createGalleryOrderStore(root);
  return galleryOrderStoreCache;
}
ipcMain.handle("flow:gallery-order:set", (_event, payload) => {
  try { return { ok: true, ...galleryOrderStore().setManual(payload?.manual === true, { reset: payload?.reset === true }) }; }
  catch (error) { return { ok: false, error: String(error?.message || error) }; }
});
ipcMain.handle("flow:gallery-order:move", (_event, payload) => {
  try { return { ok: true, ...galleryOrderStore().move({ key: payload?.key, beforeKey: payload?.beforeKey, afterKey: payload?.afterKey }) }; }
  catch (error) { return { ok: false, error: String(error?.message || error) }; }
});

// ---------- 放大模型安装（其他设备首次使用时补齐） ----------
// GitHub 加速镜像只作传输，不改变内容；每个文件完成后再校验官方大小与 SHA-256。
// 可通过 LUMEN_GH_PROXY 自定义（分号/逗号分隔的 URL 前缀），内置线路自动回退官方直连。
const GITHUB_MIRROR_PREFIXES = [
  "https://ghproxy.net/",
  "https://gh-proxy.org/",
  "https://gh-proxy.com/",
  "https://gh.gh-proxy.cn/github/",
];
function githubDownloadUrls(url) {
  if (!/^https:\/\/(github\.com|raw\.githubusercontent\.com)\//i.test(url)) return [url];
  const custom = String(process.env.LUMEN_GH_PROXY || "").split(/[;,\r\n]+/).map((item) => item.trim()).filter(Boolean);
  const prefixes = [...custom, ...GITHUB_MIRROR_PREFIXES];
  const candidates = [];
  for (const rawPrefix of prefixes) {
    const prefix = rawPrefix.endsWith("/") ? rawPrefix : `${rawPrefix}/`;
    const candidate = `${prefix}${url}`;
    if (!candidates.includes(candidate)) candidates.push(candidate);
  }
  if (!candidates.includes(url)) candidates.push(url);
  return candidates;
}
function withGithubMirrors(urls) {
  return [...new Set((urls || []).flatMap((url) => githubDownloadUrls(String(url))))];
}

const UPSCALE_MODEL_SOURCES = [
  {
    name: "RealESRGAN_x4plus_anime_6B.pth",
    urls: [
      "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.2.4/RealESRGAN_x4plus_anime_6B.pth",
    ],
    minBytes: 10 * 1024 * 1024,
    size: 17938799,
    sha256: "f872d837d3c90ed2e05227bed711af5671a6fd1c9f7d7e91c911a61f155e99da",
  },
  {
    name: "RealESRGAN_x4plus.pth",
    urls: [
      "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth",
    ],
    minBytes: 40 * 1024 * 1024,
    size: 67040989,
    sha256: "4fa0d38905f75ac06eb49a7951b426670021be3018265fd191d2125df9d682f1",
  },
  {
    name: "RealESRGAN_x2plus.pth",
    urls: [
      "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.1/RealESRGAN_x2plus.pth",
    ],
    minBytes: 40 * 1024 * 1024,
    size: 67061725,
    sha256: "49fafd45f8fd7aa8d31ab2a22d14d91b536c34494a5cfe31eb5d89c2fa266abb",
  },
];

async function downloadTo(url, dest, minBytes = 1024 * 1024, tries = 3, expected = {}) {
  let lastError = null;
  for (let attempt = 1; attempt <= tries; attempt += 1) {
    try {
      // 每次请求有硬超时，避免某个境外线路 SYN 挂住几十分钟；镜像不可用会快速换下一个。
      const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(8 * 60 * 1000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length < minBytes) throw new Error(`文件过小（${buffer.length} 字节）`);
      if (expected.size && buffer.length !== expected.size) throw new Error(`大小不符（${buffer.length} / ${expected.size}）`);
      if (expected.sha256 && crypto.createHash("sha256").update(buffer).digest("hex") !== expected.sha256) throw new Error("SHA-256 校验失败");
      const tmp = `${dest}.download`;
      await fsp.writeFile(tmp, buffer);
      await fsp.rename(tmp, dest);
      return buffer.length;
    } catch (error) {
      lastError = error;
      try { await fsp.unlink(`${dest}.download`); } catch {}
      if (attempt < tries) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
  }
  throw lastError || new Error("下载失败");
}

async function installUpscaleModels() {
  const config = readConfig();
  const dir = upscaleModelDir(config);
  await fsp.mkdir(dir, { recursive: true });
  const existing = listUpscaleModels(config);
  const installed = [];
  const failed = [];
  for (let index = 0; index < UPSCALE_MODEL_SOURCES.length; index += 1) {
    const item = UPSCALE_MODEL_SOURCES[index];
    if (existing.includes(item.name)) {
      let valid = false;
      try {
        const file = path.join(dir, item.name);
        const stat = await fsp.stat(file);
        if (!item.size || stat.size === item.size) {
          const digest = crypto.createHash("sha256").update(await fsp.readFile(file)).digest("hex");
          valid = !item.sha256 || digest === item.sha256;
        }
      } catch {}
      if (valid) {
        installed.push(item.name);
        continue;
      }
      try { await fsp.unlink(path.join(dir, item.name)); } catch {}
    }
    send("flow:progress", {
      stage: `下载放大模型 ${index + 1}/${UPSCALE_MODEL_SOURCES.length}：${item.name}`,
      progress: (index + 1) / (UPSCALE_MODEL_SOURCES.length + 1),
    });
    let done = false;
    for (const url of withGithubMirrors(item.urls)) {
      try {
        await downloadTo(url, path.join(dir, item.name), item.minBytes || 1024 * 1024, 3, item);
        installed.push(item.name);
        done = true;
        break;
      } catch (error) {
        send("flow:progress", {
          stage: `下载失败（换下一个源）：${item.name}`,
          progress: (index + 1) / (UPSCALE_MODEL_SOURCES.length + 1),
        });
      }
    }
    if (!done) failed.push(item.name);
  }
  return { installed, failed, dir };
}

// ---------- 0.3.70 可选画风扩展：分档下载、续传、精确校验、之后可补装 ----------
function stylePackManifest() {
  const override = String(process.env.LUMEN_STYLE_MANIFEST || "").trim();
  return JSON.parse(fs.readFileSync(override || path.join(__dirname, "style-packs.json"), "utf8"));
}
function stylePackModelsRoot(config = readConfig()) {
  const override = String(process.env.LUMEN_STYLE_MODEL_ROOT || "").trim();
  if (override) return override;
  const comfy = resolveComfyDir(config);
  const direct = path.join(comfy, "models");
  const nested = path.join(comfy, "ComfyUI", "models");
  if (fs.existsSync(direct)) return direct;
  if (fs.existsSync(nested)) return nested;
  return /ComfyUI_windows_portable$/i.test(comfy) ? nested : direct;
}
function stylePackStatus() {
  const manifest = stylePackManifest();
  const root = stylePackModelsRoot();
  const seen = new Map();
  const check = (file) => {
    const key = `${file.type}/${file.name}`;
    if (seen.has(key)) return seen.get(key);
    const dest = path.join(root, file.type, file.name);
    let installed = false;
    try { installed = fs.statSync(dest).isFile() && fs.statSync(dest).size === Number(file.size); } catch {}
    // README / license are not model files and are reported separately.
    seen.set(key, installed);
    return installed;
  };
  const packs = manifest.packs.map((pack) => {
    const total = pack.files.length;
    const installedFiles = pack.files.filter(check).length;
    return { id: pack.id, name: pack.name, badge: pack.badge || "", sizeHint: pack.sizeHint || "", description: pack.description || "", totalFiles: total, installedFiles, installed: installedFiles === total };
  });
  return { root, release: manifest.release || "", packs };
}
async function installStylePacks(payload = {}, sender = null) {
  if (stylePackProcess) throw new Error("已有画风扩展正在下载，请等待当前任务结束。");
  const manifest = stylePackManifest();
  const ids = [...new Set((Array.isArray(payload.packs) ? payload.packs : []).map(String).filter((id) => manifest.packs.some((pack) => pack.id === id)))];
  if (!ids.length) throw new Error("请先勾选要安装的画风扩展包。");
  const selected = manifest.packs.filter((pack) => ids.includes(pack.id));
  const root = stylePackModelsRoot();
  await fsp.mkdir(root, { recursive: true });
  const temp = path.join(writableTempDir(), `style-packs-${Date.now()}.json`);
  await fsp.writeFile(temp, JSON.stringify({ ...manifest, packs: selected }, null, 2), "utf8");
  const script = app.isPackaged ? path.join(process.resourcesPath, "style-packs.ps1") : path.join(__dirname, "style-packs.ps1");
  if (!fs.existsSync(script)) throw new Error("画风扩展安装脚本缺失，请重新安装应用。");
  return await new Promise((resolve, reject) => {
    const tail = [];
    const child = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-ManifestPath", temp, "-ModelRoot", root, "-Packs", ids.join(",")], { windowsHide: true });
    stylePackProcess = child;
    const onData = (buffer) => {
      for (const raw of String(buffer).split(/\r?\n/)) {
        const line = raw.trim();
        if (!line) continue;
        tail.push(line);
        if (tail.length > 24) tail.shift();
        try { sender?.send("flow:stylepacks:log", { line: line.slice(0, 500) }); } catch {}
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("error", (error) => { stylePackProcess = null; reject(new Error(`无法启动画风扩展安装：${error?.message || error}`)); });
    child.on("close", async (code) => {
      stylePackProcess = null;
      try { await fsp.unlink(temp); } catch {}
      if (code !== 0) {
        reject(new Error(`画风扩展下载或校验未完成（退出码 ${code}）。已下载部分会保留用于续传。\n${tail.slice(-8).join("\n")}`));
        return;
      }
      comfyCapsCache = { at: 0, value: null };
      const status = stylePackStatus();
      const remaining = status.packs.filter((pack) => ids.includes(pack.id) && !pack.installed);
      if (remaining.length) {
        reject(new Error(`下载结束但以下扩展仍未通过完整检查：${remaining.map((pack) => `${pack.name} (${pack.installedFiles}/${pack.totalFiles})`).join("、")}。请重试续传或检查目录权限。`));
        return;
      }
      resolve({ ok: true, installed: ids, ...status });
    });
  });
}

// ---------- 局部修正（框选：修复 / 擦除） ----------
function regionEraseScript() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "region-erase.py")
    : path.join(__dirname, "region-erase.py");
}


async function readOutputMeta(imagePath) {
  try {
    return JSON.parse(await fsp.readFile(imagePath.replace(/\.[^.]+$/, ".json"), "utf8")) || {};
  } catch {
    return {};
  }
}

// ---------- 高清化（只改分辨率，不经过采样器） ----------
function readImageSize(buffer) {
  try {
    if (buffer.length > 24 && buffer[0] === 0x89 && buffer.toString("ascii", 1, 4) === "PNG") {
      return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
    }
    if (buffer.length > 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
      let offset = 2;
      while (offset + 9 < buffer.length) {
        if (buffer[offset] !== 0xff) { offset += 1; continue; }
        const marker = buffer[offset + 1];
        const length = buffer.readUInt16BE(offset + 2);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { width: buffer.readUInt16BE(offset + 7), height: buffer.readUInt16BE(offset + 5) };
        }
        offset += 2 + length;
      }
    }
    if (buffer.length > 30 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
      if (buffer.toString("ascii", 12, 16) === "VP8X") {
        return { width: 1 + buffer.readUIntLE(24, 3), height: 1 + buffer.readUIntLE(27, 3) };
      }
    }
  } catch {}
  return null;
}

function upscaleModelDir(config) {
  return path.join(resolveComfyDir(config), "models", "upscale_models");
}

function listUpscaleModels(config) {
  try {
    return fs.readdirSync(upscaleModelDir(config)).filter((name) => /\.(pth|safetensors|onnx)$/i.test(name));
  } catch {
    return [];
  }
}

const PHOTO_TEXTURE_STYLE_IDS = new Set(["real-simulation", "semi-real-simulation", "ultrareal", "fine-texture"]);

// 旧作品的元数据不一定写了 style；从实际保存的模型/提示词指纹兼容识别。
// 这些标记来自本应用自己的画风配置，不改用户提示词，也不参与任何生成。
function inferPhotoTextureStyle(meta = {}) {
  if (!meta || typeof meta !== "object") return "";
  const explicit = String(meta.style || "").trim().toLowerCase();
  if (PHOTO_TEXTURE_STYLE_IDS.has(explicit)) return explicit;
  const model = String(meta.model || "").toLowerCase();
  const prompt = [meta.rawPrompt, meta.originalPrompt, meta.prompt].map((part) => String(part || "")).join("\n").toLowerCase();
  if (model.includes("animaultrareal") || /@dslr_photo|@professional_photo/.test(prompt)) return "ultrareal";
  if (/@anifr|@semi2realisti|@skintexture/.test(prompt)) return "fine-texture";
  if (/raw photograph of a real human woman|real human woman, real human, photorealistic/.test(prompt)) {
    return /anima-2\.9b/.test(model) ? "semi-real-simulation" : "real-simulation";
  }
  return "";
}

function pickBestUpscaleModel(config, { style = "", factor = 2 } = {}) {
  const models = listUpscaleModels(config);
  if (!models.length) return "";
  if (PHOTO_TEXTURE_STYLE_IDS.has(style)) {
    // 照片/真实系：优先通用模型，动漫 6B 会把湿润皮肤、水珠和织物勾成线稿。
    const generalX2 = models.find((name) => /^RealESRGAN_x2plus\.pth$/i.test(name)) || models.find((name) => /x2plus/i.test(name) && !/anime/i.test(name));
    const generalX4 = models.find((name) => /^RealESRGAN_x4plus\.pth$/i.test(name)) || models.find((name) => /x4plus/i.test(name) && !/anime/i.test(name));
    const general = models.filter((name) => !/anime/i.test(name));
    if (factor <= 2) return generalX2 || generalX4 || general[0] || models.find((name) => /anime/i.test(name)) || models[0];
    return generalX4 || general.find((name) => /x4/i.test(name)) || general[0] || models.find((name) => /anime/i.test(name)) || models[0];
  }
  return models.find((name) => /anime/i.test(name)) || models.find((name) => /x4/i.test(name)) || models[0];
}

function buildUpscaleWorkflow({ imageName, width, height, factor, model, filenamePrefix }) {
  const targetW = Math.max(64, Math.round((width * factor) / 2) * 2);
  const targetH = Math.max(64, Math.round((height * factor) / 2) * 2);
  const nodes = {
    "1": { class_type: "LoadImage", inputs: { image: imageName } },
    "5": { class_type: "SaveImage", inputs: { images: ["4", 0], filename_prefix: filenamePrefix } },
  };
  if (model) {
    nodes["2"] = { class_type: "UpscaleModelLoader", inputs: { model_name: model } };
    nodes["3"] = { class_type: "ImageUpscaleWithModel", inputs: { upscale_model: ["2", 0], image: ["1", 0] } };
    nodes["4"] = { class_type: "ImageScale", inputs: { image: ["3", 0], upscale_method: "lanczos", width: targetW, height: targetH, crop: "disabled" } };
  } else {
    nodes["4"] = { class_type: "ImageScale", inputs: { image: ["1", 0], upscale_method: "lanczos", width: targetW, height: targetH, crop: "disabled" } };
  }
  return { workflow: nodes, width: targetW, height: targetH };
}

async function ensureComfyReady(config) {
  let status = await health(config);
  if (status.ok) return;
  send("flow:progress", { stage: "Starting ComfyUI...", progress: 0.02 });
  await startComfy();
  status = await health(config);
  // startComfy() returns { reused:true } immediately when another startup
  // (e.g. the post-launch prewarm) is still in progress. In that case the
  // port is not healthy yet; wait for the actual server instead of failing
  // the first vision request with a misleading "ComfyUI request failed".
  if (!status.ok) status = await waitForComfy(config, { timeoutMs: 180000 });
  if (!status.ok) throw new Error("ComfyUI request failed");
}

async function runWorkflowRaw(config, workflow) {
  const clientId = `lumen-raw-${Date.now()}`;
  const submit = await comfyFetch(
    config.comfyUrl,
    "/prompt",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: workflow, client_id: clientId }) },
    20000,
  ).then((response) => response.json());
  if (submit?.error) throw new Error(JSON.stringify(submit.error));
  const promptId = submit.prompt_id;
  if (!promptId) throw new Error("ComfyUI request failed");
  let entry = null;
  const started = Date.now();
  for (let index = 0; index < 600; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    const history = await (await comfyFetch(config.comfyUrl, `/history/${promptId}`, {}, 8000)).json();
    entry = history?.[promptId];
    if (entry) {
      if (entry.status?.status_str === "error") throw new Error("ComfyUI request failed");
      break;
    }
    if (Date.now() - started > 10 * 60 * 1000) throw new Error("ComfyUI request failed");
  }
  if (!entry) throw new Error("ComfyUI request failed");
  const outDir = path.join(writableTempDir(), `lumen-raw-${Date.now()}`);
  await fsp.mkdir(outDir, { recursive: true });
  const files = [];
  for (const output of Object.values(entry.outputs || {})) {
    for (const image of output.images || []) {
      const query = new URLSearchParams({ filename: image.filename, subfolder: image.subfolder || "", type: image.type || "output" });
      const response = await comfyFetch(config.comfyUrl, `/view?${query.toString()}`, {}, 30000);
      const buffer = Buffer.from(await response.arrayBuffer());
      const filePath = path.join(outDir, `hd-${files.length + 1}.png`);
      await fsp.writeFile(filePath, buffer);
      files.push({ path: filePath, buffer });
    }
  }
  return files;
}

async function upscaleImage(config, options) {
  const factor = Math.max(1, Math.min(4, Number(options?.factor) || 2));
  let model = String(options?.model || "");
  let sourcePath = "";
  if (options?.name) {
    const name = path.basename(String(options.name));
    if (!/\.(png|jpe?g|webp)$/i.test(name)) throw new Error("Invalid image name");
    sourcePath = path.join(outputDir(), name);
  } else if (options?.dataUrl) {
    const match = String(options.dataUrl).match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/);
    if (!match) throw new Error("Invalid image data");
    const ext = match[1] === "jpeg" ? "jpg" : match[1];
    const rawName = String(options?.sourceName || "").trim();
    const safeStem = rawName
      ? rawName.replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|\s]+/g, "-").slice(0, 60)
      : `imported-${Date.now()}`;
    sourcePath = path.join(writableTempDir(), `${safeStem}.${ext}`);
    await fsp.writeFile(sourcePath, Buffer.from(match[2], "base64"));
  }
  if (!sourcePath || !fs.existsSync(sourcePath)) throw new Error("找不到要高清化的图片");

  // 继承原图元数据（提示词 / 步数 / CFG / 种子 / 模型等），并据此匹配真实系高清策略。
  let sourceMeta = {};
  try {
    sourceMeta = JSON.parse(await fsp.readFile(sourcePath.replace(/\.[^.]+$/, ".json"), "utf8"));
  } catch {}
  if (!sourceMeta || typeof sourceMeta !== "object" || Array.isArray(sourceMeta)) sourceMeta = {};
  const photoStyle = inferPhotoTextureStyle(sourceMeta);
  const photoFinish = PHOTO_TEXTURE_STYLE_IDS.has(photoStyle);
  if (model === "auto") model = pickBestUpscaleModel(config, { style: photoStyle, factor });

  await ensureComfyReady(config);
  const buffer = await fsp.readFile(sourcePath);
  const size = readImageSize(buffer);
  if (!size?.width || !size?.height) throw new Error("无法读取图片尺寸");

  const tmpIn = path.join(writableTempDir(), `lumen-hd-in-${Date.now()}${path.extname(sourcePath)}`);
  await fsp.writeFile(tmpIn, buffer);
  const imageName = await uploadComfyImage(config, tmpIn);
  const prefix = `LumenHD${Date.now()}`;
  const texture = Math.max(0, Math.min(2, Number(options?.texture ?? config.upscaleTexture ?? 1)));
  const built = buildUpscaleWorkflow({ imageName, width: size.width, height: size.height, factor, model, filenamePrefix: prefix });
  const files = await runWorkflowRaw(config, built.workflow);
  if (!files.length) throw new Error("高清化没有输出结果");

  await fsp.mkdir(outputDir(), { recursive: true });
  const baseName = path.basename(sourcePath).replace(/\.[^.]+$/, "");
  const outName = `${baseName}-hd${factor}x.png`;
  const outPath = path.join(outputDir(), outName);
  await fsp.copyFile(files[0].path, outPath);
  // 放大后处理：二次元仍用经典高频回叠 + 线稿 USM；
  // 真实模拟四种画风改用通用照片超分模型 + 自然照片级保纹理（避免水渍被描成墨线）。
  let textureOk = false;
  let sharpened = false;
  let finish = "raw";
  if (photoFinish) {
    finish = "ai-only";
    if (options?.sharpen !== false && texture > 0) {
      try {
        const result = preserveTexture(config, outPath, sourcePath, texture, "photo");
        textureOk = Boolean(result?.ok);
        sharpened = textureOk;
        finish = textureOk ? "photo-natural-v2" : "ai-only";
      } catch {}
    }
  } else {
    if (texture > 0) {
      try { textureOk = Boolean(preserveTexture(config, outPath, sourcePath, texture, "classic")?.ok); } catch {}
    }
    if (options?.sharpen !== false) {
      try {
        const result = enhanceDetail(config, outPath, Number(options?.sharpenStrength) || 1.0);
        sharpened = Boolean(result?.ok);
      } catch {}
    }
    finish = sharpened ? (textureOk ? "classic-texture+usm" : "classic-usm") : (textureOk ? "classic-texture" : "raw");
  }
  const imported = Boolean(options?.dataUrl);
  const meta = {
    ...sourceMeta,
    name: outName,
    imported,
    ...(imported ? { sourceName: String(options?.sourceName || path.basename(sourcePath)) } : {}),
    prompt: sourceMeta.prompt ?? "",
    negativePrompt: sourceMeta.negativePrompt ?? "",
    seed: sourceMeta.seed ?? null,
    steps: sourceMeta.steps ?? null,
    cfg: sourceMeta.cfg ?? null,
    model: sourceMeta.model ?? "",
    lora: sourceMeta.lora ?? "",
    upscaled: true,
    style: String(sourceMeta.style || photoStyle || ""),
    sharpened,
    texture: textureOk ? texture : 0,
    finish,
    ...(photoStyle ? { upscaleStyle: photoStyle } : {}),
    source: path.basename(sourcePath),
    factor,
    engine: model ? `model:${model}` : "lanczos",
    sourceWidth: sourceMeta.sourceWidth || size.width,
    sourceHeight: sourceMeta.sourceHeight || size.height,
    width: built.width,
    height: built.height,
    createdAt: new Date().toISOString(),
  };
  await fsp.writeFile(outPath.replace(/\.[^.]+$/, ".json"), JSON.stringify(meta, null, 2), "utf8");
  return {
    name: outName,
    path: outPath,
    url: `data:image/png;base64,${(await fsp.readFile(outPath)).toString("base64")}`,
    hidden: readHiddenWorks().has(outName),
    ...meta,
  };
}

// ---------- 缩略图（画廊/结果小窗用，避免大图直接缩放导致颗粒感） ----------
function thumbDir() {
  return path.join(outputDir(), ".thumbs");
}

async function ensureThumb(filePath, name) {
  try {
    const dir = thumbDir();
    await fsp.mkdir(dir, { recursive: true });
    const target = path.join(dir, `${name.replace(/\.[^.]+$/, "")}.jpg`);
    const statSrc = await fsp.stat(filePath);
    let need = true;
    try {
      const statThumb = await fsp.stat(target);
      need = statThumb.mtimeMs < statSrc.mtimeMs;
    } catch {}
    if (need) {
      const image = nativeImage.createFromPath(filePath);
      if (image.isEmpty()) return "";
      const size = image.getSize();
      const width = Math.min(520, size.width || 520);
      const resized = image.resize({ width, quality: "good" });
      await fsp.writeFile(target, resized.toJPEG(90));
    }
    return `file:///${target.replace(/\\/g, "/")}`;
  } catch {
    return "";
  }
}

// Story Studio pages are saved into the normal output directory as immutable files+metadata,
// but belong to one project. The Archive lists each project as one entry instead of flooding it
// with every seed/candidate. Older v0.4.x story images had no metadata IDs; the project store map
// below still finds them, so existing libraries benefit without migration/deleting any file.
function storyGalleryIndex() {
  const groups = new Map(), owners = new Map();
  let manifests = [];
  try { manifests = storyStore().list(); } catch {}
  for (const item of manifests) {
    if (!item?.id || item.error) continue;
    let project;
    try { project = storyStore().load(item.id); } catch { continue; }
    if (!/^[a-zA-Z0-9_-]{4,100}$/.test(project.id)) continue;
    const group = { projectId: project.id, title: project.title, pageCount: project.pages.length, imageCount: 0, extraCount: 0, albumCount: 0, outdatedCount: 0, approved: 0, illustrated: 0, updatedAt: project.updatedAt, mtime: 0, coverName: "", coverPath: "", names: [], outdatedNames: [], dragPaths: [], available: true };
    const entries = StoryCore.albumEntries(project);
    const illustratedPages = new Set(), approvedPages = new Set();
    for (const entry of entries) {
      if (entry.kind === "extra") {
        const extra = entry.extra, filePath = String(extra?.path || ""), name = path.basename(filePath);
        if (!name || !/\.(png|jpe?g|webp)$/i.test(name)) continue;
        try {
          if (!fs.statSync(filePath).isFile()) continue;
        } catch { continue; }
        // The external file lives inside the project folder (not outputDir). It is
        // part of the album and drag-out, but NOT of group.names so "delete works"
        // never tries to delete it through the output-directory API.
        group.extraCount += 1;
        group.mtime = Math.max(group.mtime, fs.statSync(filePath).mtimeMs);
        if (!group.dragPaths.includes(filePath)) group.dragPaths.push(filePath);
        if (!group.coverName) { group.coverName = name; group.coverPath = filePath; }
        continue;
      }
      // Every candidate is its own frame. albumOrder decides the exact sequence,
      // including interleaving current candidates, old versions and external frames.
      if (entry.kind !== "candidate") continue;
      const page = entry.page;
      const c = entry.candidate, filePath = String(c.path || ""), name = path.basename(filePath), outdated = StoryCore.candidateIsOutdated(project, page, c);
      if (!name || !/\.(png|jpe?g|webp)$/i.test(name)) continue;
      let exists = false; try { exists = Boolean(filePath) && fs.statSync(filePath).isFile(); } catch {}
      if (exists) {
        owners.set(name, group.projectId);
        if (!group.names.includes(name)) group.names.push(name);
        if (outdated && !group.outdatedNames.includes(name)) group.outdatedNames.push(name);
        illustratedPages.add(page.id);
        if (page.approved && c.id === page.adoptedCandidateId && !outdated) approvedPages.add(page.id);
        if (outdated) group.outdatedCount += 1;
        if (!group.dragPaths.includes(filePath)) {
          group.dragPaths.push(filePath);
          try { group.mtime = Math.max(group.mtime, fs.statSync(filePath).mtimeMs); } catch {}
        }
        if (!group.coverName) { group.coverName = name; group.coverPath = filePath; }
      }
    }
    group.illustrated = illustratedPages.size;
    group.approved = approvedPages.size;
    group.albumCount = group.extraCount;
    groups.set(group.projectId, group);
  }
  return { groups, owners };
}

ipcMain.handle("flow:list-outputs", async (_event, payload) => {
  ensureDirs();
  const mode = payload?.mode === "hidden" ? "hidden" : (payload?.mode === "all" ? "all" : "visible");
  // 自愈：清掉指向已不存在文件的隐藏记录，避免“隐藏作品”里出现幽灵条目
  try {
    const hidden = readHiddenWorks();
    const stale = [...hidden].filter((name) => !fs.existsSync(path.join(outputDir(), name)));
    if (stale.length) await setHiddenWorks({ names: stale, hidden: false });
  } catch {}
  const offset = Math.max(0, Number(payload?.offset) || 0);
  const limit = Math.min(120, Math.max(12, Number(payload?.limit) || 60));
  const hiddenSet = readHiddenWorks();
  // 按修改时间倒序（新建/高清化/修正的作品才会出现在最上方）
  const allNames = (await fsp.readdir(outputDir(), { withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => /\.(png|jpe?g|webp)$/i.test(name) && !name.startsWith("."));
  const withTime = [];
  const allImageTimes = [];
  const storyIndex = storyGalleryIndex();
  for (const name of allNames) {
    let mtime = 0;
    try { mtime = (await fsp.stat(path.join(outputDir(), name))).mtimeMs; } catch {}
    let metadata = {};
    try { metadata = JSON.parse(await fsp.readFile(path.join(outputDir(), name.replace(/\.[^.]+$/, ".json")), "utf8")); } catch {}
    const storyId = storyIndex.owners.get(name) || (metadata.storyStudio === true ? String(metadata.storyProjectId || "") : "");
    if (storyId) {
      if (mode === "visible" && !hiddenSet.has(name)) {
        let group = storyIndex.groups.get(storyId);
        if (!group) {
          group = { projectId: storyId, title: metadata.storyProjectTitle || "故事画册（项目记录已移除）", pageCount: Math.max(1, Number(metadata.storyPageNumber) || 1), imageCount: 0, extraCount: 0, albumCount: 0, outdatedCount: 0, approved: 0, illustrated: 0, updatedAt: new Date(mtime || Date.now()).toISOString(), mtime: 0, coverName: name, coverPath: path.join(outputDir(), name), names: [], dragPaths: [], available: false };
          storyIndex.groups.set(storyId, group);
        }
        group.imageCount += 1;
        group.mtime = Math.max(Number(group.mtime) || 0, Number(mtime) || 0);
        if (!group.names.includes(name)) group.names.push(name);
        if (!group.dragPaths.includes(path.join(outputDir(), name))) group.dragPaths.push(path.join(outputDir(), name));
        if (!group.coverName) { group.coverName = name; group.coverPath = path.join(outputDir(), name); }
      }
      continue;
    }
    allImageTimes.push({ name, mtime });
    if (mode === "hidden" ? !hiddenSet.has(name) : (mode === "visible" && hiddenSet.has(name))) continue;
    withTime.push({ name, mtime, metadata });
  }
  for (const group of storyIndex.groups.values()) group.albumCount = (Number(group.imageCount) || 0) + (Number(group.extraCount) || 0);
  const storyTime = (group) => Number(group.mtime) || Date.parse(group.updatedAt || "") || 0;
  // Reconcile ONE complete order containing all output images (hidden or not) and
  // all story albums. Filtering and pagination never drop keys from this list.
  const recency = [
    ...[...storyIndex.groups.values()].map((group) => ({ key: `story:${group.projectId}`, time: storyTime(group), kind: 0 })),
    ...allImageTimes.map((item) => ({ key: item.name, time: Number(item.mtime) || 0, kind: 1 })),
  ].sort((a, b) => (b.time - a.time) || (a.kind - b.kind) || a.key.localeCompare(b.key));
  const validKeys = [...allImageTimes.map((item) => item.name), ...[...storyIndex.groups.keys()].map((id) => `story:${id}`)];
  const orderState = galleryOrderStore().reconcile(validKeys, recency.map((item) => item.key));
  const rank = new Map(orderState.order.map((key, index) => [key, index]));
  const storyGroups = mode === "visible" ? [...storyIndex.groups.values()].filter((g) => (Number(g.albumCount) || 0) > 0) : [];
  for (const group of storyIndex.groups.values()) {
    group.galleryKey = `story:${group.projectId}`;
    group.galleryRank = rank.has(group.galleryKey) ? rank.get(group.galleryKey) : -1;
  }
  for (const group of storyGroups) {
    try { group.coverUrl = group.coverName ? await ensureThumb(group.coverPath || path.join(outputDir(), group.coverName), group.coverName) : ""; } catch { group.coverUrl = ""; }
  }
  if (orderState.manual) storyGroups.sort((a, b) => (a.galleryRank - b.galleryRank) || (storyTime(b) - storyTime(a)));
  else storyGroups.sort((a, b) => storyTime(b) - storyTime(a));
  if (payload?.storiesOnly === true && mode === "visible") {
    return { items: [], total: 0, offset: 0, limit, storyGroups, manualOrder: Boolean(orderState.manual) };
  }
  const sorted = orderState.manual
    ? withTime.sort((a, b) => ((rank.get(a.name) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.name) ?? Number.MAX_SAFE_INTEGER)) || (b.mtime - a.mtime) || b.name.localeCompare(a.name))
    : withTime.sort((a, b) => b.mtime - a.mtime || b.name.localeCompare(a.name));
  const total = sorted.length;
  const names = sorted.slice(offset, offset + limit).map((item) => item.name);
  const items = [];
  for (const name of names) {
    const filePath = path.join(outputDir(), name);
    const stat = await fsp.stat(filePath);
    const buffer = await fsp.readFile(filePath);
    const ext = path.extname(name).slice(1);
    let metadata = {};
    try {
      metadata = JSON.parse(await fsp.readFile(filePath.replace(/\.[^.]+$/, ".json"), "utf8"));
    } catch {}
    const thumbUrl = await ensureThumb(filePath, name);
    const derived = Boolean(metadata.upscaled || metadata.faceDetail || metadata.fixed || metadata.source);
    items.push({
      name,
      path: filePath,
      mtime: stat.mtimeMs,
      derived,
      thumbUrl,
      url: `data:image/${ext === "jpg" ? "jpeg" : ext};base64,${buffer.toString("base64")}`,
      hidden: hiddenSet.has(name),
      ...metadata,
      galleryKey: name,
      galleryRank: rank.has(name) ? rank.get(name) : -1,
    });
  }
  return { items, total, offset, limit, storyGroups, manualOrder: Boolean(orderState.manual) };
});

ipcMain.handle("flow:delete-output", async (_event, payload) => {
  const name = path.basename(String(payload?.name || ""));
  if (!name || !/\.(png|jpe?g|webp)$/i.test(name)) throw new Error("Invalid output name");
  const target = path.join(outputDir(), name);
  const resolved = path.resolve(target);
  if (!resolved.startsWith(path.resolve(outputDir()) + path.sep)) throw new Error("Invalid path");
  try { await fsp.unlink(resolved); } catch {}
  try { await fsp.unlink(resolved.replace(/\.[^.]+$/, ".json")); } catch {}
  // 缩略图缓存与隐藏标记一并清理，避免残留占空间
  try { await fsp.unlink(path.join(thumbDir(), name.replace(/\.[^.]+$/, ".jpg"))); } catch {}
  try {
    await setHiddenWorks({ names: [name], hidden: false });
  } catch {}
  return { ok: true };
});

ipcMain.handle("flow:hidden:list", () => ({ hidden: [...readHiddenWorks()] }));
ipcMain.handle("flow:hidden:set", (_event, payload) => setHiddenWorks(payload));
ipcMain.handle("flow:upscale", async (_event, payload) => upscaleImage(readConfig(), payload));
ipcMain.handle("flow:upscale:info", () => ({ models: listUpscaleModels(readConfig()) }));
ipcMain.handle("flow:upscale:install", () => installUpscaleModels());
ipcMain.handle("flow:upscale:open-dir", async () => {
  const dir = upscaleModelDir(readConfig());
  await fsp.mkdir(dir, { recursive: true });
  await shell.openPath(dir);
  return { dir };
});

ipcMain.handle("flow:reveal", async (_event, target) => {
  if (typeof target === "string" && fs.existsSync(target)) shell.showItemInFolder(target);
  return true;
});

ipcMain.handle("flow:open-external", async (_event, url) => {
  if (typeof url === "string" && /^https?:\/\//.test(url)) await shell.openExternal(url);
  return true;
});
