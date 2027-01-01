#!/usr/bin/env node
/** 0.3.69: fresh-runtime style dependency matrix + never silently override requested batch. */
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const L = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(L, "app/renderer/app.js"), "utf8").replace(/\r\n/g, "\n");
const main = fs.readFileSync(path.join(L, "app/main.cjs"), "utf8").replace(/\r\n/g, "\n");
const html = fs.readFileSync(path.join(L, "app/renderer/index.html"), "utf8");
const css = fs.readFileSync(path.join(L, "app/renderer/styles.css"), "utf8");
const availability = require(path.join(L, "app/renderer/style-availability.js"));
const styleLoras = JSON.parse(fs.readFileSync(path.join(L, "app/renderer/style-loras.json"), "utf8"));
const checks = [];
const test = (name, fn) => checks.push({ name, fn });

// Execute only literal catalog declarations from the renderer; no DOM or Electron needed.
const stylesSandbox = {};
const styleStart = app.indexOf("  const STYLES = {");
const styleEnd = app.indexOf("\n  function clean", styleStart);
assert(styleStart > 0 && styleEnd > styleStart, "cannot locate STYLES literal");
vm.runInNewContext(app.slice(styleStart, styleEnd).replace("const STYLES =", "STYLES =") + ";this.S=STYLES", stylesSandbox);
const STYLES = stylesSandbox.S;
const modelSandbox = {};
const modelStart = app.indexOf("  const STYLE_MODELS = {");
const modelEnd = app.indexOf("  const STYLE_AUTO_PARAMS", modelStart);
vm.runInNewContext(app.slice(modelStart, modelEnd).replace("const STYLE_MODELS =", "STYLE_MODELS =") + ";this.M=STYLE_MODELS", modelSandbox);
const STYLE_MODELS = modelSandbox.M;
const opts = (models, known = true, config = {}) => ({ styleModels: STYLE_MODELS, styles: STYLES, styleLoras, config, models, known });
const fresh = { checkpoints: [], unets: ["anima-base-v1.0.safetensors"], loras: [] };

test("28 画风目录：依赖解析同时考虑 STYLE_MODELS 覆盖、style-loras 映射与 loraStack", () => {
  assert.equal(Object.keys(STYLES).length, 28);
  assert.deepEqual(availability.resolveRequirements("painterly", opts(fresh)).map((x) => x.name), ["anima-base-v1.0.safetensors", "25d_anima_v4.safetensors"]);
  assert.deepEqual(availability.resolveRequirements("fine-texture", opts(fresh)).map((x) => x.name), ["anima-base-v1.0.safetensors", "anima_context_detailer_base10.safetensors", "anima-base-1-light-concepts-v31.safetensors", "@skintextureV1.safetensors"]);
  assert.deepEqual(availability.resolveRequirements("gal-3d", opts(fresh)).map((x) => x.name), ["MeinaMix-V10.safetensors", "make25d_type2_v100.safetensors"]);
  assert.deepEqual(availability.resolveRequirements("ultrareal", opts(fresh)).map((x) => x.name), ["Anima_UltraReal_finetune_v3.safetensors"]);
  assert.deepEqual(availability.resolveRequirements("semi-real-simulation", opts(fresh)).map((x) => x.name), ["Anima_UltraReal_finetune_v3.safetensors", "anima_context_detailer_base10_40.safetensors", "anima-base-1-light-concepts-v31_40.safetensors", "@skintextureV1_40.safetensors"]);
  assert.deepEqual(availability.resolveRequirements("real-simulation", opts(fresh)).map((x) => x.name), ["Anima_UltraReal_finetune_v3.safetensors"]);
  assert.deepEqual(availability.resolveRequirements("anima-base", opts(fresh)).map((x) => x.name), ["anima-base-v1.0.safetensors"]);
  assert.deepEqual(availability.resolveRequirements("anime-cel", opts(fresh)), []);
});

test("全新部署实测模型集：15/28 可用，13 个额外画风准确列出缺失文件", () => {
  const summary = availability.summarize(opts(fresh));
  assert.equal(summary.total, 28);
  assert.equal(summary.available, 15);
  assert.deepEqual(summary.unavailable.map((x) => x.id).sort(), ["25d-lora", "bilibili-25d", "bilibili-cel", "bilibili-moe", "fine-texture", "gal-3d", "mushroom-moe", "painterly", "real-simulation", "ririko-cel", "semi-real-simulation", "target-25d", "ultrareal"].sort());
  for (const id of ["anima-base", "follow-prompt", "anime-cel", "2.5d-thick", "2.5d-thick-soft", "manga-bw", "ink-wash", "retro", "pastel", "lineart", "ukiyo-e", "chibi", "cinematic", "illustration", "cyberpunk"]) assert.equal(availability.evaluate(id, opts(fresh)).available, true, id);
  const fine = availability.evaluate("fine-texture", opts(fresh));
  assert.equal(fine.available, false);
  assert.deepEqual(fine.missing.map((x) => x.type), ["lora", "lora", "lora"]);
  assert.deepEqual(fine.missing.map((x) => x.name), ["anima_context_detailer_base10.safetensors", "anima-base-1-light-concepts-v31.safetensors", "@skintextureV1.safetensors"]);
  const gal = availability.evaluate("gal-3d", opts(fresh));
  assert.deepEqual(gal.missing.map((x) => x.label), ["Checkpoint", "LoRA"]);
});

test("已有完整模型/自定义环境：依赖齐全全部可用；未知清单或API模式不误报", () => {
  const all = { checkpoints: [], unets: [], loras: [] };
  for (const id of Object.keys(STYLES)) for (const req of availability.resolveRequirements(id, opts(fresh))) {
    if (req.type === "lora" && req.name) all.loras.push(req.name);
    if (req.type === "unet" && req.name) all.unets.push(req.name);
    if (req.type === "checkpoint" && req.name) all.checkpoints.push(req.name);
  }
  assert.equal(availability.summarize(opts(all)).available, 28);
  const unknown = availability.evaluate("fine-texture", opts({}, false));
  assert.equal(unknown.known, false);
  assert.equal(unknown.available, true);
  assert.deepEqual(unknown.missing, []);
  const missingCheckpoint = availability.evaluate("anime-cel", opts({ checkpoints: [], unets: [], loras: [] }, true, { modelMode: "checkpoint" }));
  assert.equal(missingCheckpoint.available, false);
  assert.equal(missingCheckpoint.missing[0].type, "checkpoint");
  assert.equal(missingCheckpoint.missing[0].name, "");
});

test("主界面接入：先加载共享依赖库；查询实际模型清单；标记缺依赖并阻止提交", () => {
  const depScript = html.indexOf('src="./style-availability.js"');
  assert(depScript > 0 && depScript < html.indexOf('src="./app.js"'), "style dependency library must load before renderer");
  assert(app.includes('const health = await bridge.health();') && app.includes("await refreshModelInventory()") && app.includes("const models = await bridge.models();"));
  assert(app.includes("state.modelsReady = true;") && app.includes('chip.classList.toggle("style-unavailable", !info.available)'));
  assert(app.includes('if (availability.known && !availability.available && !options.allowUnavailable)') && app.includes("画风没有切换。"));
  assert(app.includes('kind: "blocked"') && app.includes('kind: "fallback"') && app.includes("已自动改用"));
  assert(app.includes("if (!state.modelsReady || Date.now() - state.modelsAt > 5000) await refreshModelInventory();") && app.includes("已改用「${STYLES[fallback]?.label || fallback}」"));
  assert(css.includes(".chip.style-unavailable::after") && css.includes('content: " · 缺依赖";') && css.includes(".style-availability.warn"));
  assert(html.includes('id="styleAvailability"') && html.includes('aria-live="polite"'));
});

test("主进程最后防线：发送前校验 loraStack/单LoRA/Checkpoint/专用底模，返回可读错误而非400", () => {
  assert(main.includes("const checkpoints = info?.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0] || [];") && main.includes("    checkpoints,\n    loras,"));
  assert(main.includes("const requestedStack = Array.isArray(payload.loraStack) ? payload.loraStack.slice(0, 8) : [];"));
  assert(main.includes("当前画风需要的额外 LoRA 没有安装："));
  assert(main.includes("const strictStyleUnet = [\"ultrareal\", \"real-simulation\", \"semi-real-simulation\"].includes(String(payload.style || \"\"));"));
  assert(main.includes("当前画风需要 Checkpoint：") && main.includes("当前画风需要专用底模："));
  assert(!main.includes("LoRA ${payload.lora} 不存在，已忽略"));
  const guard = main.indexOf("当前画风需要的额外 LoRA 没有安装：");
  const call = main.indexOf("const built = payload.customWorkflow", guard);
  assert(guard > 0 && call > guard, "missing-LoRA guard must run before buildWorkflow/submit");
});

test("性能档不再拥有 batch 权威：快速/低显存/质量/自动都不返回或写入张数", () => {
  const start = app.indexOf("  function resolvePerformanceProfile() {");
  const end = app.indexOf("\n  function applyPerformanceProfile()", start);
  const fn = app.slice(start, end);
  assert(!/\bbatch\s*:/.test(fn), "performance profile still declares batch");
  const make = (value, health) => new Function("$", "state", `${fn}; return resolvePerformanceProfile;`)(() => ({ value }), { health })();
  const gpu = { ok: true, devices: [{ name: "cuda:0 NVIDIA RTX", vram_total: 12 * 1024 ** 3, vram_free: 10 * 1024 ** 3 }] };
  const cpu = { ok: true, devices: [{ name: "cpu", vram_total: 0, vram_free: 0 }] };
  for (const p of [make("auto", gpu), make("auto", cpu), make("fast", cpu), make("low", cpu), make("quality", gpu), make("custom", cpu)]) {
    assert(!Object.prototype.hasOwnProperty.call(p, "batch"), `${p.mode} leaked batch`);
  }
  assert.equal(make("auto", cpu).mode, "low");
  assert.equal(make("auto", gpu).mode, "quality");
});

test("生成请求保留用户数量：1–10取整限幅，传给 main 的始终是滑杆值", () => {
  const start = app.indexOf("  async function generate() {");
  const end = app.indexOf("      const res = await bridge.generate({", start);
  const body = app.slice(start, end);
  assert(body.includes('const requestedBatch = Number($("#batch").value);'));
  assert(body.includes("const batch = Math.max(1, Math.min(10, Math.round(Number.isFinite(requestedBatch) ? requestedBatch : 1)));"));
  assert(!/batch\s*=\s*performance/.test(app) && !app.includes('performance.mode === "low" ? 1'));
  assert(app.includes("        batch,\n        seed,"), "payload no longer forwards the clamped slider batch");
  // All old automatic reductions by mode are gone; only the const clamp assignment remains.
  assert.equal((body.match(/\bbatch\s*=/g) || []).length, 1);
});

test("界面与说明信号：低显存档标签不再写单张，提示明确数量按滑杆", () => {
  assert(!html.includes("旧 Anima / 无 Hires / 单张"));
  assert(html.includes("低显存 · 旧 Anima / 无 Hires</option>"));
  assert(html.includes('title="数量始终按此滑杆生成；性能档不会覆盖"'));
  assert(app.includes("数量仍按滑杆") && app.includes("数量始终尊重用户滑杆，绝不静默减量"));
});

let pass = 0;
for (const item of checks) {
  try { item.fn(); pass += 1; console.log("PASS ", item.name); }
  catch (error) { console.log("FAIL ", item.name, "::", error?.message || error); }
}
console.log(`\n${pass}/${checks.length} passed`);
process.exit(pass === checks.length ? 0 : 1);
