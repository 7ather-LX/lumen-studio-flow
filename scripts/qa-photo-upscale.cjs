#!/usr/bin/env node
/**
 * 0.3.66: 真实模拟系列（real-simulation / semi-real-simulation / ultrareal /
 * fine-texture）的高清化适配：按画风自动选通用超分模型，使用自然照片级保纹理，
 * 亮度域回叠 + 限制暗边 + 不做全图线稿 USM；传统二次元高频保纹理保持原路径。
 */
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const L = path.resolve(__dirname, "..");
const main = fs.readFileSync(path.join(L, "app", "main.cjs"), "utf8").replace(/\r\n/g, "\n");
const renderer = fs.readFileSync(path.join(L, "app", "renderer", "app.js"), "utf8").replace(/\r\n/g, "\n");
const html = fs.readFileSync(path.join(L, "app", "renderer", "index.html"), "utf8");
const script = path.join(L, "app", "preserve-texture.py");
const tempRoot = path.join(__dirname, ".qa-photo-upscale-temp");
const checks = [];
const add = (name, fn) => checks.push({ name, fn });
const assert = (cond, message) => { if (!cond) throw new Error(message); };
fs.rmSync(tempRoot, { recursive: true, force: true });
fs.mkdirSync(tempRoot, { recursive: true });

// Execute the two pure helpers straight from main.cjs, with a stubbed model listing.
const helperStart = main.indexOf("const PHOTO_TEXTURE_STYLE_IDS");
const helperEnd = main.indexOf("function buildUpscaleWorkflow", helperStart);
assert(helperStart >= 0 && helperEnd > helperStart, "找不到照片级保纹理 helper");
const helpers = main.slice(helperStart, helperEnd);
const helpersApi = new Function("listUpscaleModels", `${helpers}\nreturn { PHOTO_TEXTURE_STYLE_IDS, inferPhotoTextureStyle, pickBestUpscaleModel };`);

add("显式四种画风都进入照片级保纹理，其他画风保持经典路径", () => {
  for (const style of ["real-simulation", "semi-real-simulation", "ultrareal", "fine-texture"]) {
    const api = helpersApi(() => ["RealESRGAN_x4plus_anime_6B.pth", "RealESRGAN_x2plus.pth", "RealESRGAN_x4plus.pth"]);
    assert(api.inferPhotoTextureStyle({ style }) === style, `显式 ${style} 识别失败`);
    assert(api.PHOTO_TEXTURE_STYLE_IDS.has(style), `${style} 不在照片策略`);
  }
  const api = helpersApi(() => []);
  for (const style of ["anime-cel", "2.5d-thick-soft", "painterly", "fine-textureer", ""]) {
    assert(!api.inferPhotoTextureStyle({ style }).includes("fine-texture") || style === "fine-texture", `${style} 被误判为照片策略`);
    assert(!api.PHOTO_TEXTURE_STYLE_IDS.has(api.inferPhotoTextureStyle({ style })), `${style} 应走经典路径`);
  }
});

add("旧作品无 style 字段时从模型/提示词指纹识别四种真实系（含用户泳池样张）", () => {
  const api = helpersApi(() => []);
  const pool = { model: "anima-base-v1.0.safetensors", rawPrompt: "masterpiece, best quality, score_7, safe, @anifr, @Semi2realisti, 1girl, solo" };
  assert(api.inferPhotoTextureStyle(pool) === "fine-texture", "fine-texture 旧元数据未识别");
  const ultra = { model: "Anima_UltraReal_finetune_v3.safetensors", rawPrompt: "@dslr_photo @professional_photo, realistic portrait" };
  assert(api.inferPhotoTextureStyle(ultra) === "ultrareal", "ultrareal 旧元数据未识别");
  const real = { model: "anima-base-v1.0.safetensors", rawPrompt: "RAW photograph of a real human woman, real human, photorealistic" };
  assert(api.inferPhotoTextureStyle(real) === "real-simulation", "real-simulation 旧元数据未识别");
  const semi = { model: "Anima-2.9B-preview-v1.safetensors", prompt: "RAW photograph of a real human woman, real human woman, photorealistic" };
  assert(api.inferPhotoTextureStyle(semi) === "semi-real-simulation", "semi-real-simulation 旧元数据未识别");
  assert(api.inferPhotoTextureStyle({ model: "anima-base-v1.0.safetensors", prompt: "1girl, anime cel shading, lineart" }) === "", "普通二次元被误判");
});

add("自动模型选择：真实系 2x 用通用 x2plus，3x/4x 用通用 x4plus；动漫仍用 anime6B", () => {
  const all = ["RealESRGAN_x4plus_anime_6B.pth", "RealESRGAN_x2plus.pth", "RealESRGAN_x4plus.pth"];
  const api = helpersApi(() => all);
  for (const style of ["real-simulation", "semi-real-simulation", "ultrareal", "fine-texture"]) {
    assert(api.pickBestUpscaleModel({}, { style, factor: 2 }) === "RealESRGAN_x2plus.pth", `${style} 2x 未选通用 x2plus`);
    assert(api.pickBestUpscaleModel({}, { style, factor: 4 }) === "RealESRGAN_x4plus.pth", `${style} 4x 未选通用 x4plus`);
  }
  assert(api.pickBestUpscaleModel({}, { style: "anime-cel", factor: 2 }) === "RealESRGAN_x4plus_anime_6B.pth", "二次元不再优先 anime6B");
  assert(api.pickBestUpscaleModel({}, { style: "", factor: 2 }) === "RealESRGAN_x4plus_anime_6B.pth", "未知画风默认行为改变");
  const onlyAnime = helpersApi(() => ["RealESRGAN_x4plus_anime_6B.pth"]);
  assert(onlyAnime.pickBestUpscaleModel({}, { style: "ultrareal", factor: 2 }) === "RealESRGAN_x4plus_anime_6B.pth", "应兼容仅装动漫模型的旧环境");
  const noX2 = helpersApi(() => ["RealESRGAN_x4plus_anime_6B.pth", "RealESRGAN_x4plus.pth"]);
  assert(noX2.pickBestUpscaleModel({}, { style: "fine-texture", factor: 2 }) === "RealESRGAN_x4plus.pth", "缺 x2plus 时应回退通用 x4plus");
});

add("主进程接入：真实系走 photo 模式且跳过经典 USM；经典路径和自动/手动引擎语义保留", () => {
  assert(main.includes('preserveTexture(config, outPath, sourcePath, texture, "photo")'), "未调用 photo 模式");
  assert(main.includes('finish = textureOk ? "photo-natural-v2" : "ai-only"'), "未记录 photo finish");
  assert(main.includes('if (model === "auto") model = pickBestUpscaleModel(config, { style: photoStyle, factor })'), "主进程未解析 auto 引擎");
  assert(main.includes('preserveTexture(config, outPath, sourcePath, texture, "classic")'), "经典路径丢失");
  assert(main.includes('const model = String(payload.upscaleModel || "auto")'), "自动高清化默认不是按画风选模型");
  assert(main.includes('style: String(payload.style || "")'), "生成元数据未保存 style 指纹");
  assert(main.includes('finish,'), "高清元数据未记录 finish");
});

add("界面接入：默认自动引擎，强/标准仍走同一保纹理开关，导入与批量不丢 auto", () => {
  assert(html.includes('<option value="auto">自动（按画风匹配引擎与保纹理）</option>'), "自动高清化下拉未更新");
  assert(renderer.includes('<option value="auto">自动（写实作品用通用模型，二次元用动漫模型）</option>'), "高清化页缺自动选项");
  assert(renderer.includes('select.value = "auto"'), "高清化页默认不再是自动");
  assert(renderer.includes('return { factor, model: engine, texture };'), "手动高清设置仍把 auto 丢弃");
  assert(renderer.includes('const model = engine;'), "导入/手动入口仍把 auto 转成旧语义");
  assert(renderer.includes('upscaleModel: String($("#autoUpscaleEngine")?.value || "auto")'), "自动高清化 payload 仍丢 auto");
  assert(renderer.includes("照片级自然保纹理"), "完成信息未显示照片级保纹理");
});

const python = [process.env.LUMEN_QA_PYTHON, path.join(L, "..", ".venv", "Scripts", "python.exe"), path.join(L, "comfy", ".venv", "Scripts", "python.exe")].filter(Boolean).find((p) => fs.existsSync(p));

add("Python 实测：photo 模式可运行、强度单调、0 不改 AI、classic 仍可用", () => {
  assert(python, "找不到带 Pillow/numpy/scipy 的 QA Python");
  const probe = [
    "import sys, json, subprocess",
    "from pathlib import Path",
    "import numpy as np",
    "from PIL import Image",
    "root=Path(sys.argv[1]); script=sys.argv[2]; py=sys.executable",
    "h,w=128,192",
    "yy,xx=np.mgrid[0:h,0:w].astype(np.float32)",
    "src=np.empty((h,w,3),np.float32)",
    "src[:,:,0]=172+12*np.sin(xx/9)+6*np.cos(yy/7)",
    "src[:,:,1]=122+9*np.sin(xx/8)+5*np.cos(yy/6)",
    "src[:,:,2]=111+7*np.sin(xx/7)+4*np.cos(yy/5)",
    "for cx,cy,r,amp in [(42,31,2.4,30),(105,65,3.2,38),(151,39,1.8,25),(75,99,2.6,24)]:",
    " g=np.exp(-((xx-cx)**2+(yy-cy)**2)/(2*r*r)); src+=g[:,:,None]*amp",
    "src=np.clip(src,0,255).astype(np.uint8)",
    "raw=np.clip(src.astype(np.float32)*0.975+3.5,0,255).astype(np.uint8)",
    "sp=root/'src.png'; rp=root/'raw.png'; Image.fromarray(src).save(sp); Image.fromarray(raw).save(rp)",
    "def run(dst,strength,mode):",
    " p=subprocess.run([py,script,str(rp),str(sp),str(root/dst),str(strength),mode],capture_output=True,text=True,check=True)",
    " return json.loads(p.stdout.strip().splitlines()[-1])",
    "m0=run('p0.png',0,'photo'); m1=run('p1.png',1,'photo'); m1b=run('p15.png',1.5,'photo'); mc=run('classic.png',1,'classic')",
    "a=np.asarray(Image.open(root/'p0.png'),dtype=np.int16); r=np.asarray(Image.open(rp),dtype=np.int16); o1=np.asarray(Image.open(root/'p1.png'),dtype=np.int16); o15=np.asarray(Image.open(root/'p15.png'),dtype=np.int16)",
    "print(json.dumps({'m0':m0,'m1':m1,'m15':m1b,'mc':mc,'zeroSame':bool(np.array_equal(a,r)),'d1':float(np.abs(o1-r).mean()),'d15':float(np.abs(o15-r).mean()),'shape':list(o1.shape),'finite':bool(np.isfinite(o1.astype(float)).all())}))",
  ].join("\n");
  const r = spawnSync(python, ["-c", probe, tempRoot, script], { encoding: "utf8", timeout: 60000 });
  assert(r.status === 0, `Python 实测失败: ${String(r.stderr || r.stdout).slice(-500)}`);
  const out = JSON.parse(String(r.stdout).trim().split(/\r?\n/).pop());
  assert(out.m0.ok && out.m0.strength === 0, "photo 0 模式返回异常");
  assert(out.zeroSame, "保纹理关闭应原样输出 AI 图");
  assert(out.m1.ok && out.m1.mode === "photo" && out.m1.aiWeight === 0.65 && out.m1.sourceWeight === 0.35, `photo 标准返回异常 ${JSON.stringify(out.m1)}`);
  assert(out.m15.ok && out.m15.mode === "photo" && out.m15.finishUsm > out.m1.finishUsm, "强保纹理未提升自然细节强度");
  assert(out.d1 > 0 && out.d15 > out.d1 && out.d15 < 7000, "photo 强度应随档位增加且不炸图");
  assert(out.mc.ok && out.mc.mode === "classic", "classic 保纹理回归异常");
  assert(out.shape.join("x") === "128x192x3" && out.finite, "photo 输出尺寸/像素异常");
});

let pass = 0;
(async () => {
  for (const item of checks) {
    try { await item.fn(); pass += 1; console.log("PASS ", item.name); }
    catch (error) { console.log("FAIL ", item.name, "::", error?.message || error); }
  }
  fs.rmSync(tempRoot, { recursive: true, force: true });
  console.log(`\n${pass}/${checks.length} passed`);
  process.exit(pass === checks.length ? 0 : 1);
})();
