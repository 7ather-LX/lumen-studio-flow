#!/usr/bin/env node
/* 0.7.3: audit style-owned LoRA policies, renderer strength controls and real workflow payload wiring. */
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
const app = read("app/renderer/app.js"), main = read("app/main.cjs"), html = read("app/renderer/index.html");
const tuning = require(path.join(root, "app/renderer/style-tuning.js"));
const styleLoras = JSON.parse(read("app/renderer/style-loras.json"));
const between = (source, from, to) => { const start = source.indexOf(from), end = source.indexOf(to, start + from.length); if (start < 0 || end < 0) throw new Error("missing source block: " + from); return source.slice(start, end); };
const styleSandbox = {}, modelSandbox = {};
vm.runInNewContext(between(app, "  const STYLES = {", "\n  function clean").replace("const STYLES =", "STYLES =") + ";this.S=STYLES", styleSandbox);
vm.runInNewContext(between(app, "  const STYLE_MODELS = {", "  const STYLE_AUTO_PARAMS").replace("const STYLE_MODELS =", "STYLE_MODELS =") + ";this.M=STYLE_MODELS", modelSandbox);
const STYLES = styleSandbox.S, STYLE_MODELS = modelSandbox.M;
function loraApi(config) {
  const sandbox = { STYLES, STYLE_MODELS, STYLE_TUNING: tuning, state: { config, styleLoras } };
  vm.runInNewContext(between(app, "  const NO_GLOBAL_LORA_STYLES =", "  function syncStyleStrengthUI(").replace("const NO_GLOBAL_LORA_STYLES", "NO_GLOBAL_LORA_STYLES") + ";this.info=styleLoraInfo", sandbox);
  return sandbox.info;
}
let pass = 0;
const test = (name, fn) => { try { fn(); pass += 1; console.log("PASS ", name); } catch (error) { console.log("FAIL ", name, "::", error?.stack || error); process.exitCode = 1; } };

test("画风 LoRA 能力矩阵：2.5D 厚涂/柔光可继承全局 LoRA；real/ultra 无 LoRA，semi 保留自己的校准栈", () => {
  const info = loraApi({ lora: "25d_anima_v1.safetensors", loraStrength: 1 });
  const active = Object.keys(STYLES).filter((id) => info(id).usesLora);
  assert.deepEqual(active.sort(), [
    "2.5d-thick", "2.5d-thick-soft", "25d-lora", "bilibili-25d", "bilibili-cel", "bilibili-moe",
    "fine-texture", "gal-3d", "mushroom-moe", "painterly", "ririko-cel",
    "semi-real-simulation", "target-25d",
  ].sort());
  const globalStyles = active.filter((id) => info(id).source === "global").sort();
  assert.deepEqual(globalStyles, ["2.5d-thick", "2.5d-thick-soft"]);
  for (const id of ["follow-prompt", "anima-base", "anime-cel", "ultrareal", "manga-bw", "ink-wash", "retro", "pastel", "lineart", "ukiyo-e", "chibi", "cinematic", "illustration", "cyberpunk"]) {
    assert.equal(info(id).usesLora, false, id + " must not be forced onto a LoRA");
    assert.equal(info(id).defaultStrength, 0, id + " default must stay 0");
  }
  assert.equal(info("anime-cel").globalLora, "", "flat cel is truly LoRA-free and must not inherit the global LoRA");
  assert.equal(info("ultrareal").usesLora, false, "UltraReal stays standalone");
  for (const id of ["2.5d-thick", "2.5d-thick-soft"]) {
    assert.equal(info(id).usesLora, true, id); assert.equal(info(id).source, "global");
    assert.equal(info(id).defaultStrength, 1); assert.equal(info(id).loraName, "25d_anima_v1.safetensors");
  }
  assert.equal(info("painterly").source, "style"); assert.equal(info("painterly").defaultStrength, 0.55);
  assert.equal(info("fine-texture").source, "stack"); assert.equal(info("fine-texture").defaultStrength, 1);
  assert.equal(info("real-simulation").usesLora, false, "real-simulation dropped its old incompatible stack");
  assert.equal(info("semi-real-simulation").source, "stack"); assert.equal(info("semi-real-simulation").defaultStrength, 1);
  const noGlobal = loraApi({ lora: "", loraStrength: 1 });
  assert.equal(noGlobal("2.5d-thick").usesLora, false, "without a configured global LoRA nothing is loaded or adjustable");
  assert.equal(noGlobal("fine-texture").usesLora, true, "explicit stacks remain adjustable");
  assert.equal(noGlobal("gal-3d").usesLora, true, "style-loras.json mapping remains adjustable");
});

test("渲染端：LoRA 解析、强度滑杆与预览/生成 payload 使用同一个强度", () => {
  for (const s of [
    "function styleLoraInfo(styleId)", "function syncStyleStrengthUI(styleId)", "NO_GLOBAL_LORA_STYLES = new Set([\"ultrareal\", \"real-simulation\", \"semi-real-simulation\"])",
    "state.config?.lora", "state.config?.loraStrength", "control.disabled = !info.usesLora",
    'syncStyleStrengthUI(state.style)', "loraStrength: Number($(\"#styleStrength\")?.value",
  ]) assert(app.includes(s), s);
  assert((app.match(/loraStrength: Number\(\$\("#styleStrength"\)\?\.value/g) || []).length >= 2, "both preview and real generation must send the slider value");
  assert(app.includes("if (preset.styleStrength && $(\"#styleStrength\") && !$(\"#styleStrength\").disabled)"));
});

test("主进程：滑杆 0 不加载、非 0 使用用户值、多层 LoRA 0 跳过且在压缩分支不回落全局 LoRA", () => {
  for (const s of [
    "if (strength <= 0) continue;",
    "const strength = Math.max(0, Math.min(2, Number.isFinite(rawStrength) ? rawStrength : 1));",
    "const loraName = loraPolicy === \"none\" ? \"\" : String(payload.lora || (configFallback ? config.lora : \"\") || \"\").trim();",
    "if (strength > 0) {\n        appliedLora = loraName;",
    "lora: appliedLora,\n    loraStrength: appliedLoraStrength,",
  ]) assert(main.includes(s), s);
  assert(!main.includes("legacyStyle ? (rawStrength || 1)"));
  assert(main.includes("if (loraStack.length)") && main.includes("stackCount === 1"));
  assert(main.includes("...(appliedLoraStack.length ? { loraStack: appliedLoraStack } : {})"));
  assert(html.includes('id="styleStrength"') && html.includes("max=\"1\""));
});

console.log(`\n${pass}/3 passed`);
process.exit(pass === 3 ? 0 : 1);
