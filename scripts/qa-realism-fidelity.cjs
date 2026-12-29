#!/usr/bin/env node
/**
 * 0.6.1: real-simulation prompt fidelity, UltraReal trigger/LoRA isolation and
 * close-up guard correctness. Reproduces the reported Tingyun-style prompt.
 * Usage: node scripts/qa-realism-fidelity.cjs
 */
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const L = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(L, "app", "renderer", "app.js"), "utf8").replace(/\r\n/g, "\n");
const main = fs.readFileSync(path.join(L, "app", "main.cjs"), "utf8").replace(/\r\n/g, "\n");

function sliceBetween(source, from, to, label) {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start + from.length);
  if (start < 0 || end < 0) throw new Error(`missing block: ${label || from}`);
  return source.slice(start, end);
}

const styleSandbox = {};
vm.runInNewContext(
  sliceBetween(app, "  const STYLES = {", "\n  function clean", "STYLES").replace("const STYLES =", "STYLES =") + ";this.S=STYLES",
  styleSandbox,
);
const modelSandbox = {};
vm.runInNewContext(
  sliceBetween(app, "  const STYLE_MODELS = {", "  const STYLE_AUTO_PARAMS", "STYLE_MODELS").replace("const STYLE_MODELS =", "STYLE_MODELS =") + ";this.M=STYLE_MODELS",
  modelSandbox,
);
const STYLES = styleSandbox.S;
const STYLE_MODELS = modelSandbox.M;

const dom = { "#prompt": { value: "" }, "#negative": { value: "" } };
const state = { style: "ultrareal", visionContext: null };
const rendererBlocks = [
  sliceBetween(app, "  function splitPastedPromptSections(text) {", "  function characterCandidates(idea) {", "prompt split/generation negative"),
  sliceBetween(app, "  function styleSuffix(style) {", "  const FOOT_COVERING_LEGWEAR_RE", "styleSuffix"),
  sliceBetween(app, "  const FOOT_COVERING_LEGWEAR_RE", "  function guardRealSimulationPrompt(text) {", "legwear + footwear"),
  sliceBetween(app, "  function guardRealSimulationPrompt(text) {", "  function composeFreePrompt(style) {", "real prompt guards"),
  sliceBetween(app, "  function composeFreePrompt(style) {", "  // 从创作区原始提示词读取", "composeFreePrompt"),
  sliceBetween(app, "  function visionFootCloseupAnchors(context, prompt) {", "  // First-person images need explicit role→object binding", "visionFootCloseupAnchors"),
  sliceBetween(app, "  function visionPovAnchors(context, prompt) {", "  const VISION_GENERIC_STYLE_TAGS", "visionPovAnchors"),
].join("\n");
const renderer = new Function("$", "state", `${rendererBlocks}
return { splitPastedPromptSections, promptSectionsFromInput, generationNegative, guardRealSimulationPrompt, simplifyRealSimulationUserPrompt, cleanUltrarealPrompt, withUltrarealTrigger, composeFreePrompt };`)(
  (selector) => dom[selector],
  state,
);

const mainApi = new Function(`${sliceBetween(main, "const FOOT_COVERING_LEGWEAR_RE", "function buildWorkflow(", "realism helpers")}
return { applyRealSimulationSafetyGuard, applyFootCloseupGuard, applyDigitAnatomyGuidance, promptRequestsSingleFootCloseup, normalizeUltrarealTrigger, NO_GLOBAL_LORA_STYLES };`)();

const USER_INPUT = "masterpiece, best quality, score_7, safe, PROMPT: 1girl, solo, tingyun (honkai: star rail), honkai: star rail, foxian, fox girl, brown hair, medium-length hair, bangs, hair between eyes, brown fox ears, white-tipped fox ears, brown bushy fox tail, green eyes, heart-shaped pupils, blush, tongue out, licking foot, toes near mouth, purple fingernails, light blue collar, red ribbon, bare shoulders, holding black hair styling tool, one hand raised, close-up, face focus, vertical composition, slightly from below, looking at viewer, indoor, blurred bright window background, soft bokeh, soft natural light, backlight, warm ambient glow, 2.5D anime, semi-realistic anime, soft airbrushed shading, glossy skin, detailed eyes, detailed hair, detailed hands, clean soft lineart, cinematic lighting, subtle gradients NEGATIVE: worst quality, low quality, blurry, jpeg artifacts, text, watermark, bad anatomy, wrong character, wrong hair color, wrong eye color, blonde hair, blue eyes, black hair, long hair, ponytail, from below, extreme low angle, 2.5D, 3D anime figure render, smooth surfaces, physically based rendering look";
const CONTENT = ["tingyun (honkai: star rail)", "foxian", "fox girl", "brown hair", "medium-length hair", "heart-shaped pupils", "tongue out", "licking foot", "toes near mouth", "purple fingernails", "light blue collar", "red ribbon", "holding black hair styling tool", "one hand raised", "close-up", "face focus", "vertical composition", "slightly from below", "looking at viewer"];
const STYLE_WRAPPERS = ["masterpiece", "score_7", "soft airbrushed shading", "glossy skin", "clean soft lineart", "cinematic lighting", "subtle gradients", "2.5d anime", "semi-realistic anime"];

let pass = 0;
const test = (name, fn) => {
  try {
    fn();
    pass += 1;
    console.log("PASS ", name);
  } catch (error) {
    console.log("FAIL ", name, "::", error?.stack || error);
    process.exitCode = 1;
  }
};

test("内联 PROMPT/NEGATIVE：负向先拆分，正向保留内容短tag，UltraReal 触发词只在正向末尾", () => {
  state.style = "ultrareal";
  dom["#prompt"].value = USER_INPUT;
  dom["#negative"].value = "bad anatomy, extra fingers";
  const prompt = renderer.composeFreePrompt(STYLES.ultrareal);
  const negative = renderer.generationNegative(STYLES.ultrareal);
  assert.ok(prompt.endsWith("@2025 score_8"), prompt.slice(-80));
  assert.equal((prompt.match(/@2025 score_8/gi) || []).length, 1);
  for (const keep of CONTENT) assert.ok(prompt.toLowerCase().includes(keep), `丢失内容：${keep}`);
  for (const gone of STYLE_WRAPPERS) assert.ok(!prompt.toLowerCase().includes(gone), `残留冲突画风词：${gone}`);
  assert.ok(!/NEGATIVE|PROMPT:|worst quality|wrong character|wrong hair color/i.test(prompt), "负向段漏进正向");
  assert.ok(!prompt.includes("young East Asian woman") && !prompt.includes("naturally beautiful"), "UltraReal 写死泛化人脸");
  assert.ok(negative.includes("worst quality") && negative.includes("wrong character") && negative.includes("wrong eye color"), "用户内联负向丢失");
  assert.ok(negative.includes("bad anatomy, extra fingers") && negative.includes("cartoony"), "UI 负向或画风负向丢失");
  assert.ok(!negative.includes("@2025 score_8"), "触发词被送进负向");
  assert.ok(!negative.includes("foxian"), "正向内容进入负向");
});

test("现实模拟/半现实模拟：同一输入保留身份/服装/动作短tag，只清画风包装", () => {
  for (const id of ["real-simulation", "semi-real-simulation"]) {
    state.style = id;
    dom["#prompt"].value = USER_INPUT;
    dom["#negative"].value = "bad anatomy";
    const prompt = renderer.composeFreePrompt(STYLES[id]);
    for (const keep of CONTENT) assert.ok(prompt.toLowerCase().includes(keep), `${id} 丢失内容：${keep}`);
    for (const gone of STYLE_WRAPPERS) assert.ok(!prompt.toLowerCase().includes(gone), `${id} 残留画风词：${gone}`);
    assert.ok(prompt.includes("RAW photograph of a real human woman"), `${id} 照片介质标签丢失`);
    assert.ok(!/@2025 score_8/i.test(prompt), `${id} 不应获得 UltraReal 触发词`);
    const negative = renderer.generationNegative(STYLES[id]);
    assert.ok(negative.includes("worst quality") && negative.includes("wrong character") && negative.includes("anime"), `${id} 负向合并错误`);
  }
});

test("提示词拆分器仍支持中文负面标记且 UltraReal 触发词幂等", () => {
  const parts = renderer.splitPastedPromptSections("PROMPT: 1girl, solo, red ribbon 负面提示词：worst quality, blurry");
  assert.equal(parts.positive, "1girl, solo, red ribbon");
  assert.equal(parts.negative, "worst quality, blurry");
  const once = renderer.withUltrarealTrigger("one woman, red ribbon");
  const twice = renderer.withUltrarealTrigger(once);
  assert.equal(once, "one woman, red ribbon, @2025 score_8");
  assert.equal(twice, once);
});

test("UltraReal 不再继承全局 25D LoRA，UI 强度为 0，画风触发词保留", () => {
  assert.equal(STYLE_MODELS.ultrareal.unet, "Anima_UltraReal_finetune_v3.safetensors");
  assert.equal(STYLE_MODELS.ultrareal.loraStrength, 0);
  assert.equal(STYLES.ultrareal.loraStrength, 0);
  for (const token of ["@dslr_photo", "@professional_photo", "@sfw", "@candid_photo", "@available_light"]) assert.ok(STYLES.ultrareal.tags.includes(token), token);
  assert.ok(!STYLES.ultrareal.tags.includes("young East Asian woman"));
  assert.ok(main.includes('const NO_GLOBAL_LORA_STYLES = new Set(["ultrareal"]);'));
  assert.ok(main.includes('const loraPolicy = NO_GLOBAL_LORA_STYLES.has(styleId) ? "none"'));
});

test("主进程触发词归一：从负向移出并只追加一次到正向末尾", () => {
  const r = mainApi.normalizeUltrarealTrigger("one woman, red ribbon, @2025 score_8", "worst quality, @2025 score_8, blurry");
  assert.equal(r.prompt, "one woman, red ribbon, @2025 score_8");
  assert.ok(!/score_8/i.test(r.negative), r.negative);
  assert.ok(r.negative.includes("worst quality") && r.negative.includes("blurry"));
  const r2 = mainApi.normalizeUltrarealTrigger("one woman, red ribbon", "worst quality");
  assert.equal(r2.prompt, "one woman, red ribbon, @2025 score_8");
});

test("主进程顺序：脚部/写实约束完成后才把 UltraReal 触发词放到最末", () => {
  const guide = main.indexOf("const realismGuide = applyRealismFootGuidance(prompt, negative");
  const trigger = main.indexOf("const trigger = normalizeUltrarealTrigger(prompt, negative);");
  const outline = main.indexOf("// 反向词：压掉白边/重影/贴纸描边");
  assert.ok(guide > 0 && trigger > guide && outline > trigger, JSON.stringify({ guide, trigger, outline }));
});

test("特写保护：不把脸+脚特写改成全身，不因 slightly from below 强塞全身数量", () => {
  const p = "1girl, solo, tingyun (honkai: star rail), heart-shaped pupils, tongue out, licking foot, toes near mouth, holding black hair styling tool, one hand raised, close-up, face focus, vertical composition, slightly from below, looking at viewer";
  for (const id of ["real-simulation", "semi-real-simulation", "ultrareal"]) {
    const r = mainApi.applyRealSimulationSafetyGuard(p, "worst quality", id);
    assert.ok(!/full-body shot/i.test(r.prompt), `${id} 被误改为全身`);
    assert.ok(!/exactly two (?:arms|legs|hands|feet)/i.test(r.prompt), `${id} 特写被塞精确四肢数量`);
    assert.ok(r.prompt.includes("anatomically correct human anatomy"), `${id} 缺解剖约束`);
    assert.ok(!/feet lifted toward camera|feet in foreground|soles facing camera/.test(r.negative), `${id} 被塞全身负向`);
  }
});

test("真人 squat 全身风险机位仍保持原来的全身/双脚保护", () => {
  const p = "extreme high-angle fisheye close-up, a young adult woman in a deep wide-legged squat, bare feet planted on the floor with toes visible";
  const r = mainApi.applyRealSimulationSafetyGuard(p, "worst quality", "ultrareal");
  assert.ok(!/\bclose[- ]?up\b/i.test(r.prompt));
  assert.ok(r.prompt.includes("full-body shot showing the entire body"));
  assert.ok(r.prompt.includes("exactly two bare feet resting flat on the floor beneath her"));
  assert.ok(r.negative.includes("feet lifted toward camera"));
});

test("脚部特写不吞掉用户手持物、构图和高跟鞋证据", () => {
  const p = "1girl, solo, tingyun (honkai: star rail), heart-shaped pupils, purple fingernails, tongue out, licking foot, toes near mouth, holding black hair styling tool, one hand raised, close-up, face focus, vertical composition, slightly from below, looking at viewer";
  const r = mainApi.applyFootCloseupGuard(p, "worst quality", "ultrareal");
  assert.ok(!/high-heeled shoe|from side|sole facing viewer/i.test(r.prompt), r.prompt);
  assert.ok(r.prompt.includes("holding black hair styling tool"));
  assert.ok(r.prompt.includes("anatomically correct foot with five naturally separated toes"));
  assert.ok(r.negative.startsWith("extra toes") && r.negative.includes("worst quality"));
  const bare = mainApi.applyFootCloseupGuard("1girl, toe focus, tongue out, barefoot", "worst quality", "ultrareal");
  assert.ok(bare.prompt.includes("one bare foot raised near her face"));
  assert.ok(!/high-heeled shoe/i.test(bare.prompt), "无鞋证据时仍凭空添鞋");
  const heels = mainApi.applyFootCloseupGuard("1girl, toe focus, tongue out, barefoot, golden heels", "worst quality", "ultrareal");
  assert.ok(heels.prompt.includes("holding a single high-heeled shoe in her hand"));
  assert.ok(!heels.prompt.includes("black high-heeled"));
});

test("真实系脸部+脚近景只约束一只可见脚，不再强塞双脚十趾", () => {
  const p = "1girl, solo, tingyun (honkai: star rail), tongue out, licking foot, toes near mouth, holding black hair styling tool, one hand raised, close-up, face focus";
  assert.equal(mainApi.promptRequestsSingleFootCloseup(p), true);
  const close = mainApi.applyDigitAnatomyGuidance(`${p}, face and foot close-up`, "worst quality", { singleVisibleFoot: true });
  assert.ok(close.prompt.includes("exactly one foot visible in frame"));
  assert.ok(close.prompt.includes("second foot out of frame"));
  assert.ok(!close.prompt.includes("two feet, ten toes"), "特写仍被强塞两只脚");
  assert.ok(close.prompt.includes("five fingers on each hand"), "手部结构保护丢失");
  assert.ok(close.negative.includes("(second foot:1.4)") && close.negative.includes("worst quality"));
  const general = mainApi.applyDigitAnatomyGuidance("1girl, barefoot, feet visible", "worst quality");
  assert.ok(general.prompt.includes("two feet, ten toes"), "普通双脚场景被误伤");
  assert.equal(mainApi.promptRequestsSingleFootCloseup("1girl, foot focus, tongue out, both feet, two soles"), false);
  assert.ok(main.includes("REALISTIC_STYLE_IDS.has(String(payload.style || \"\")) && promptRequestsSingleFootCloseup(prompt)"));
  assert.ok(main.includes("applyDigitAnatomyGuidance(prompt, negative, { singleVisibleFoot: singleFootCloseup })"));
});

test("渲染器生成入口已用合并负向，真实系不再按词数丢弃短 tag", () => {
  assert.ok(app.includes("negative: generationNegative(style),"));
  assert.ok(app.includes("const negative = generationNegative(style);"));
  assert.ok(app.includes("const rawUserText = promptSectionsFromInput().positive.trim();"));
  assert.ok(app.includes("const freePromptRaw = promptSectionsFromInput().positive;"));
  assert.ok(!app.includes("REAL_SIM_STRUCTURE_RE"));
  assert.ok(main.includes("const footGuard = applyFootCloseupGuard(prompt, negative, styleId);"));
  assert.ok(main.includes("...(built.loraStrength !== undefined ? { loraStrength: built.loraStrength } : {}),"));
  assert.ok(main.includes("...(Array.isArray(built.loraStack) && built.loraStack.length ? { loraStack: built.loraStack } : {}),"));
});

console.log(`\n${pass}/11 passed`);
process.exit(pass === 11 ? 0 : 1);
