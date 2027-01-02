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
const UltrarealTuning = require(path.join(L, "app", "renderer", "ultrareal-tuning.js"));
globalThis.LumenUltrarealTuning = UltrarealTuning;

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
  sliceBetween(app, "  function hasMultiPersonSubject(text) {", "  function translateChinesePrompt(text, options = {}) {", "multi-person subject helper"),
  sliceBetween(app, "  function splitPastedPromptSections(text) {", "  function characterCandidates(idea) {", "prompt split/generation negative"),
  sliceBetween(app, "  function styleSuffix(style) {", "  const FOOT_COVERING_LEGWEAR_RE", "styleSuffix"),
  sliceBetween(app, "  const FOOT_COVERING_LEGWEAR_RE", "  function guardRealSimulationPrompt(text, ageAware = false) {", "legwear + footwear"),
  sliceBetween(app, "  function guardRealSimulationPrompt(text, ageAware = false) {", "  function composeFreePrompt(style, options = {}) {", "real prompt guards"),
  sliceBetween(app, "  function composeFreePrompt(style, options = {}) {", "  // 从创作区原始提示词读取", "composeFreePrompt"),
  sliceBetween(app, "  function visionFootCloseupAnchors(context, prompt) {", "  // First-person images need explicit role→object binding", "visionFootCloseupAnchors"),
  sliceBetween(app, "  function visionPovAnchors(context, prompt) {", "  const VISION_GENERIC_STYLE_TAGS", "visionPovAnchors"),
].join("\n");
const renderer = new Function("$", "state", `${rendererBlocks}
return { splitPastedPromptSections, promptSectionsFromInput, generationNegative, guardRealSimulationPrompt, guardUltrarealPrompt, guardLegacySemiPrompt, simplifyRealSimulationUserPrompt, cleanUltrarealPrompt, withUltrarealTrigger, composeFreePrompt };`)(
  (selector) => dom[selector],
  state,
);

const mainApi = new Function(`${sliceBetween(main, "const FOOT_COVERING_LEGWEAR_RE", "function buildWorkflow(", "realism helpers")}
return { applyRealSimulationSafetyGuard, applyFootCloseupGuard, applyDigitAnatomyGuidance, promptRequestsSingleFootCloseup, normalizeUltrarealTrigger, NO_GLOBAL_LORA_STYLES };`)();

const appearanceTagLine = main.split("\n").find((line) => line.startsWith("const APPEARANCE_TAG_RE ="));
const signatureExtraLine = main.split("\n").find((line) => line.startsWith("const CHARACTER_SIGNATURE_EXTRA_RE ="));
assert.ok(appearanceTagLine && signatureExtraLine, "appearance signature constants missing");
const sakuraRow = { tag: "sakura chiyono o (umamusume)", name: "sakura chiyono o (umamusume)", zh: "樱花千代王", work: "umamusume", work_zh: "赛马娘", tags: ["1girl", "horse girl", "horse ears", "horse tail", "blue eyes", "hair between eyes", "medium hair", "brown hair", "hair flaps", "hair flower", "medium breasts", "detached sleeves"] };
const makimaRow = { tag: "makima (chainsaw man)", name: "makima (chainsaw man)", zh: "玛奇玛", work: "chainsaw man", work_zh: "", tags: ["1girl", "ringed eyes", "yellow eyes", "red hair", "long hair", "medium hair", "braided ponytail", "sidelocks", "medium breasts", "white shirt", "collared shirt", "black necktie", "long sleeves", "formal"] };
const identityStrip = new Function(
  "analyzeCharacterTraits", "hasMultiPersonSubject", "normalizeCharKey",
  `${appearanceTagLine}
${signatureExtraLine}
${sliceBetween(main, "function prepareCoserCharacterPrompt", "// Legwear semantics (Danbooru)", "coser character prompt")}
return prepareCoserCharacterPrompt;`,
)(
  (text) => ({ rows: /makima/i.test(String(text || "")) ? [makimaRow] : [sakuraRow] }),
  (text) => /\b(?:2girls|2boys|three women|group of women)\b/i.test(String(text || "")),
  (text) => String(text || "").toLowerCase().replace(/_+/g, " ").replace(/\s+/g, " ").trim(),
);

const USER_INPUT = "masterpiece, best quality, score_7, safe, PROMPT: 1girl, solo, tingyun (honkai: star rail), honkai: star rail, foxian, fox girl, brown hair, medium-length hair, bangs, hair between eyes, brown fox ears, white-tipped fox ears, brown bushy fox tail, green eyes, heart-shaped pupils, blush, tongue out, licking foot, toes near mouth, purple fingernails, light blue collar, red ribbon, bare shoulders, holding black hair styling tool, one hand raised, close-up, face focus, vertical composition, slightly from below, looking at viewer, indoor, blurred bright window background, soft bokeh, soft natural light, backlight, warm ambient glow, 2.5D anime, semi-realistic anime, soft airbrushed shading, glossy skin, detailed eyes, detailed hair, detailed hands, clean soft lineart, cinematic lighting, subtle gradients NEGATIVE: worst quality, low quality, blurry, jpeg artifacts, text, watermark, bad anatomy, wrong character, wrong hair color, wrong eye color, blonde hair, blue eyes, black hair, long hair, ponytail, from below, extreme low angle, 2.5D, 3D anime figure render, smooth surfaces, physically based rendering look";
const CONTENT = ["tingyun (honkai: star rail)", "foxian", "fox girl", "brown hair", "medium-length hair", "heart-shaped pupils", "tongue out", "licking foot", "toes near mouth", "purple fingernails", "light blue collar", "red ribbon", "holding black hair styling tool", "one hand raised", "close-up", "face focus", "vertical composition", "slightly from below", "looking at viewer"];
const STYLE_WRAPPERS = ["masterpiece", "score_7", "soft airbrushed shading", "glossy skin", "clean soft lineart", "cinematic lighting", "subtle gradients", "2.5d anime", "semi-realistic anime"];
const HEAVY_STYLE_INPUT = [
  "@dslr_photo @professional_photo @sfw @candid_photo @available_light, young East Asian woman, fair skin, delicate soft facial features, small nose, soft lips, natural makeup, naturally beautiful, one woman, masterpiece, best quality, score_7, safe, ultra detailed, very aesthetic, highres, absurdres,",
  "1girl, solo, sakura chiyono o (umamusume), umamusume, horse girl,",
  "reddish-brown hair, short hair, bob cut, hair tips flipping outward in four directions, blue eyes, pink light in eyes, cherry blossom petals reflected in eyes,",
  "horse ears, horse tail, white ear covers, sakura hair ornament on right ear, multicolored hair, hair bun, outdoors, day, tree, cream cable-knit sweater, long navy skirt, standing, arms relaxed at sides, looking at viewer, vertical composition, from front, long bangs, long sleeves dramatic chiaroscuro, realistic skin texture, subtle facial blush, detailed hair strands, thick brushstrokes, impasto painting, layered paint texture, painterly realism, cinematic composition, rich atmospheric depth, fine art portrait, cinematic rendering, semi-realistic, soft, clean rendering, delicate, soft gradients, glossy skin, detailed skin, 2.5D, film still, detailed background, anamorphic, bold clean, crisp, sharp outlines, animation key visual, dynamic composition, depth of field, detailed eyes, 3D figure render, pseudo-3D shading, soft global illumination, ambient occlusion, subsurface scattering, glossy specular skin, volumetric light, rim light, studio lighting, cinematic bokeh, smooth surfaces, physically based rendering look, clean, @2025 score_8, shallow depth of field",
].join("\n");
const HEAVY_STYLE_TERMS = [
  "masterpiece", "best quality", "score_7", "safe", "ultra detailed", "very aesthetic", "highres", "absurdres",
  "thick brushstrokes", "impasto painting", "layered paint texture", "painterly realism", "painterly",
  "cinematic", "rich atmospheric depth", "fine art portrait", "film still", "semi-realistic", "clean rendering",
  "soft gradients", "glossy skin", "detailed skin", "2.5d", "detailed background", "anamorphic", "bold clean",
  "sharp outlines", "animation key visual", "dynamic composition", "depth of field", "detailed eyes",
  "3d figure render", "pseudo-3d shading", "soft global illumination", "ambient occlusion",
  "subsurface scattering", "glossy specular skin", "volumetric light", "rim light", "studio lighting",
  "cinematic bokeh", "smooth surfaces", "physically based rendering look", "shallow depth of field",
  "chiaroscuro", "atmospheric depth", "3d", "2d", "anime",
];
const HEAVY_STYLE_EXACT_TOKENS = ["soft", "delicate", "crisp", "clean", "strands", "@2025"];
function assertPhotoPromptClean(text, label) {
  const lower = String(text || "").toLowerCase();
  const tokens = lower.split(",").map((piece) => piece.trim());
  for (const term of HEAVY_STYLE_TERMS) assert.ok(!lower.includes(term.toLowerCase()), `${label} 残留画风干扰词：${term}`);
  for (const term of HEAVY_STYLE_EXACT_TOKENS) assert.ok(!tokens.includes(term), `${label} 残留画风孤词：${term}`);
}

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

test("UltraReal 专用净化：只清跨画风触发词，不改写用户的服装/裸露内容", () => {
  state.style = "ultrareal";
  dom["#prompt"].value = "masterpiece, @anifr, @Semi2realisti, fine-texture, 1girl, solo, satono diamond (umamusume), horse ears, long sleeves, white shirt, very long brown hair, naked body, semi-transparent jelly-like skin texture, bedroom, night, medium shot";
  dom["#negative"].value = "bad anatomy";
  const prompt = renderer.composeFreePrompt(STYLES.ultrareal);
  for (const junk of ["@anifr", "@Semi2realisti", "fine-texture"]) assert.ok(!prompt.toLowerCase().includes(junk.toLowerCase()), `残留外部画风触发词：${junk}`);
  assert.ok(prompt.includes("long sleeves") && prompt.includes("white shirt"), "请求的服装丢失");
  assert.ok(prompt.includes("naked body"), "本地无限制模式不应擅自删除用户正向内容");
  assert.ok(prompt.includes("semi-transparent jelly-like skin texture"), "非裸露的明确材质创意被误删");
  assert.ok(prompt.endsWith("@2025 score_8") && (prompt.match(/@2025 score_8/gi) || []).length === 1, "触发词位置/次数错误");
});

test("UltraReal 专用负向：剔除跨画风反照片词、去重，不按服装偏好改写用户负向", () => {
  state.style = "ultrareal";
  dom["#prompt"].value = "one woman, long sleeves, white shirt, portrait";
  dom["#negative"].value = "worst quality, blurry, worst quality, @anifr, fine-texture, real person, western face, realistic lips, realistic nose, nostrils, sharp nose, mature face, heavy makeup, sharp jaw, lipstick, normal human skin, full clothing, plastic, extra fingers";
  const negative = renderer.generationNegative(STYLES.ultrareal, dom["#prompt"].value);
  for (const bad of ["real person", "realistic lips", "realistic nose", "normal human skin", "@anifr", "fine-texture"]) assert.ok(!negative.toLowerCase().includes(bad), `仍含 UltraReal 直接反照片负向：${bad}`);
  for (const keep of ["western face", "nostrils", "sharp nose", "mature face", "heavy makeup", "sharp jaw", "lipstick"]) assert.ok(negative.includes(keep), `不应擅自删除用户的年龄/五官偏好负向：${keep}`);
  assert.ok(negative.includes("full clothing"), "不应为了强制穿衣删除用户负向");
  assert.equal((negative.match(/\bworst quality\b/gi) || []).length, 1, "重复负向未去重");
  assert.ok(negative.includes("plastic") && negative.includes("extra fingers") && negative.includes("plastic skin"), "有效材质/结构负向丢失");
  assert.ok(negative.includes("anime hair") && negative.includes("cel-shaded hair") && negative.includes("helmet hair"), "头发材质负向缺失");
  assert.ok(!negative.includes("clumped hair"), "不应禁止自然头发分缕");
  assert.ok(!negative.includes("wig-like hair") && !negative.includes("synthetic wig"), "真实 cosplay 假发目标不应被反假发负向压制");
  const noGarment = UltrarealTuning.sanitizeNegative("portrait, bad anatomy", "one woman, close-up");
  assert.ok(noGarment.includes("portrait"), "多词负向标签被误删");
});

test("UltraReal 引导：自然单主体句 + 紧凑材质标签，保留动作/材质且不全局成人化", () => {
  const full = UltrarealTuning.addRealismGuidance("one woman, long hair, white shirt, full body, beach");
  assert.ok(full.startsWith("A natural single-subject photograph of one woman, alone in one continuous scene, full body, entire figure fully visible."), "全身缺自然单主体主句：" + full.slice(0, 180));
  assert.ok(full.includes("naturally pretty face") && full.includes("balanced harmonious facial features") && full.includes("clear expressive eyes"), "全身缺美观/协调面部引导");
  assert.ok(full.includes("healthy realistic skin") && full.includes("fine natural skin texture") && full.includes("subtle natural pores"), "全身缺皮肤真实材质");
  assert.ok(full.includes("realistic fabric texture") && full.includes("natural fabric folds") && full.includes("white shirt"), "全身缺服装布料描述");
  assert.ok(!/adult figure|long graceful legs|long legs/i.test(full), "不应全局强制成人化/长腿体型");
  assert.ok(!/head-to-body ratio|torso-to-leg proportions/i.test(full), "全身使用易触发双联参考图的比例表术语");
  assert.equal(UltrarealTuning.addRealismGuidance(full), full, "全身引导不幂等");
  assert.ok(full.length < 700, "全身引导过长，易稀释主体约束");
  const medium = UltrarealTuning.addRealismGuidance("one woman, white shirt, medium shot, bedroom");
  assert.ok(medium.startsWith("A natural single-subject photograph of one woman,"), "中近景缺自然单主体主句");
  assert.ok(medium.includes("healthy realistic skin") && medium.includes("naturally pretty face"), "中近景缺自然材质/面部标签");
  assert.ok(!medium.includes("naturally long legs") && !medium.includes("long graceful legs"), "中景被强塞腿长");
  assert.equal(UltrarealTuning.addRealismGuidance(medium), medium, "中近景引导不幂等");
  const jelly = UltrarealTuning.addRealismGuidance("one woman, white shirt, full body, semi-transparent jelly-like skin texture");
  assert.ok(jelly.includes("photographic detail in the requested skin material") && !jelly.includes("healthy realistic skin"), "明确果冻皮肤被自然皮肤引导覆盖");
  assert.equal(UltrarealTuning.addRealismGuidance("empty beach, blue sky, no people"), "empty beach, blue sky, no people", "无人场景被注入人物");
  assert.ok(UltrarealTuning.addRealismGuidance("one woman").length > "one woman".length, "未识别单人居中引导");
  assert.ok(!UltrarealTuning.addRealismGuidance("2girls, white shirts, full body").includes("naturally long legs"), "多人场景被写成单数人物");
});

test("娇小角色保留：玛丽/星野用娇小体型词，其他角色不全局缩小", () => {
  for (const name of ["mari (blue archive)", "takanashi hoshino (blue archive)", "hoshino (blue archive)"]) {
    const out = UltrarealTuning.addRealismGuidance(`one woman, ${name}, white shirt, full body`);
    assert.ok(out.includes("petite") && out.includes("small frame") && out.includes("short stature"), `${name} 缺娇小体型保持`);
    assert.ok(!/one adult woman|adult figure|long graceful legs/i.test(out), `${name} 仍被成人化/拉长腿`);
  }
  assert.ok(!/petite|short stature/i.test(UltrarealTuning.addRealismGuidance("one woman, original character, white shirt, full body")), "普通角色被全局缩小");
  assert.ok(!/petite|short stature/i.test(UltrarealTuning.addRealismGuidance("one woman, takanashi hoshino (blue archive), tall woman, white shirt, full body")), "用户明确高挑时仍强加娇小");
});

test("UltraReal 发丝真实化：默认走自然发丝，显式假发才用 cosplay wig 引导，幂等且跳过光头/无人", () => {
  const base = "one female character, takanashi hoshino (blue archive), pink hair, very long hair, white shirt, full body";
  const hair = UltrarealTuning.addHairGuidance(base);
  for (const key of ["natural human hair", "fine individual hair strands", "natural hairline", "soft varied highlights", "slight flyaways"]) assert.ok(hair.includes(key), `自然发丝细节缺失：${key}`);
  assert.ok(!hair.includes("cosplay wig"), "未请求假发却被强加假发材质");
  const wig = UltrarealTuning.addHairGuidance(base + ", cosplay wig");
  for (const key of ["(realistic cosplay wig worn on the head:1.25)", "(fine synthetic wig fibers:1.3)", "wispy flyaway fibers", "loose stray fibers crossing the main locks", "slightly frizzy wig ends", "layered cut wig ends", "realistic wig hairline and part"]) assert.ok(wig.includes(key), `显式假发细节缺失：${key}`);
  assert.equal(UltrarealTuning.addHairGuidance(hair), hair, "头发引导不幂等");
  assert.equal(UltrarealTuning.addHairGuidance("one woman, bald, short beard, white shirt"), "one woman, bald, short beard, white shirt", "光头被强加头丝");
  assert.equal(UltrarealTuning.addHairGuidance("empty beach, blue sky, no people"), "empty beach, blue sky, no people", "无人场景被强加头发");
  assert.ok(main.includes("prompt = UltrarealTuning.addHairGuidance(prompt);"), "主进程未在尾端追加头发引导");
});

test("UltraReal 物理光影：日光/夜景按场景分开，投影/接触影/过曝控制，幂等", () => {
  const day = UltrarealTuning.addLightingGuidance("one woman, white bikini, beach, bright sunlight, sand");
  for (const key of ["physically plausible daylight", "one consistent sun direction", "grounded contact shadows", "unclipped highlights", "natural color"]) assert.ok(day.includes(key), `日光引导缺失：${key}`);
  assert.equal(UltrarealTuning.addLightingGuidance(day), day, "日光引导不幂等");
  const night = UltrarealTuning.addLightingGuidance("one woman, white shirt, bedroom, night, moonlight, dim lighting");
  assert.ok(night.includes("physically plausible lighting") && night.includes("one consistent light direction") && !night.includes("sun direction"), "夜景被强加日光/太阳方向");
  assert.equal(UltrarealTuning.addLightingGuidance(night), night, "夜景引导不幂等");
  assert.ok(main.includes("prompt = UltrarealTuning.addLightingGuidance(prompt);"), "主进程未追加光影引导");
});

test("年龄/体型语义分开：loli 不擅自变成女或婴儿，婴儿不被加 loli/娇小词", () => {
  state.style = "ultrareal";
  dom["#negative"].value = "";
  dom["#prompt"].value = "1girl, solo, loli, pink hair, white shirt, pleated skirt, full body";
  const loli = renderer.composeFreePrompt(STYLES.ultrareal);
  assert.ok(loli.includes("one female character") && !/one (?:adult )?woman/i.test(loli), "loli 被 1girl 规则改写成成女");
  assert.ok(loli.includes("loli") && loli.includes("petite") && loli.includes("small frame") && loli.includes("short stature"), "loli 体型语义丢失");
  assert.ok(!/\b(?:baby|infant|toddler)\b/i.test(loli), "loli 被擅自改成婴儿");
  dom["#prompt"].value = "1girl, solo, baby, pink hair, white shirt, full body";
  const baby = renderer.composeFreePrompt(STYLES.ultrareal);
  assert.ok(baby.includes("one female character") && baby.includes("baby") && !/one (?:adult )?woman/i.test(baby), "baby 被成人化");
  assert.ok(!/\b(?:loli|petite|small frame|short stature|youthful)\b/i.test(baby), "baby 被加上 loli/娇小/青春词");
  dom["#prompt"].value = "1girl, solo, adult woman, white shirt, full body";
  const adult = renderer.composeFreePrompt(STYLES.ultrareal);
  assert.ok(adult.includes("one female character") && adult.includes("adult woman") && !/\b(?:loli|petite|short stature|youthful)\b/i.test(adult), "成女被幼态化");
  dom["#prompt"].value = "1girl, solo, white shirt, full body";
  const ordinary = renderer.composeFreePrompt(STYLES.ultrareal);
  assert.ok(ordinary.includes("one woman") && !/petite|short stature|youthful/i.test(ordinary), "普通请求被擅自改变年龄/体型");
});

test("UltraReal 全身不再叠加巨型脚趾锚点；主进程仍走独立 legacy 路径", () => {
  assert.ok(main.includes("const ultrarealIncidentalFeet = String(payload.style || \"\") === \"ultrareal\""));
  assert.ok(main.includes("skipFeet: ultrarealIncidentalFeet"));
  assert.ok(main.includes("ULTRAREAL_FULL_BODY_POS") && main.includes("(single continuous full-body frame:1.4)"));
  assert.ok(main.includes('const ULTRAREAL_SINGLE_SUBJECT_POS = "one woman, only one woman in frame, single person, solo female"'));
  assert.ok(main.includes("prompt = UltrarealTuning.addRealismGuidance(UltrarealTuning.cleanPrompt(prompt));"));
  assert.ok(main.includes("negative = UltrarealTuning.sanitizeNegative(negative, prompt);"));
  assert.ok(main.includes('if (styleId === "ultrareal")'));
  assert.ok(main.includes("const trigger = normalizeUltrarealTrigger(prompt, negative);"));
  assert.ok(main.includes("const loraPolicy = NO_GLOBAL_LORA_STYLES.has(styleId) ? \"none\""));
  assert.ok(app.includes("prepareUltrarealPrompt(base)") && app.includes("prepareUltrarealPrompt(normalizedPrompt)"));
  assert.ok(app.includes('<script src="./ultrareal-tuning.js"></script>') === false, "脚本在 index.html，不在 app.js");
  const html = fs.readFileSync(path.join(L, "app", "renderer", "index.html"), "utf8");
  assert.ok(html.includes('<script src="./ultrareal-tuning.js"></script>'));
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

test("现实系分路：ultra/real 用 UltraReal 底模，semi 恢复 Anima-2.9B + _40，fine 保留 anima-base + 旧栈，且都不继承全局 LoRA", () => {
  assert.equal(STYLE_MODELS.ultrareal.unet, "Anima_UltraReal_finetune_v3.safetensors");
  assert.equal(STYLE_MODELS["real-simulation"].unet, "Anima_UltraReal_finetune_v3.safetensors");
  assert.equal(STYLE_MODELS["semi-real-simulation"].unet, "Anima-2.9B-preview-v1.safetensors");
  assert.equal(STYLE_MODELS["fine-texture"].unet, "anima-base-v1.0.safetensors");
  assert.equal(STYLE_MODELS.ultrareal.loraStrength, 0);
  assert.equal(STYLES.ultrareal.loraStrength, 0);
  assert.equal(STYLES["real-simulation"].loraStack.length, 0);
  assert.equal(STYLE_MODELS["real-simulation"].loraStrength, 0);
  assert.equal(STYLES["semi-real-simulation"].loraStack.length, 3);
  assert.deepEqual(Array.from(STYLES["semi-real-simulation"].loraStack, (x) => x.name), ["anima_context_detailer_base10_40.safetensors", "anima-base-1-light-concepts-v31_40.safetensors", "@skintextureV1_40.safetensors"]);
  assert.equal(STYLE_MODELS["semi-real-simulation"].loraStrength, 1);
  assert.equal(STYLES["fine-texture"].loraStack.length, 3);
  assert.equal(STYLES["fine-texture"].loraStrength, 1);
  for (const token of ["@dslr_photo", "@professional_photo", "@sfw", "@candid_photo", "@available_light"]) assert.ok(STYLES.ultrareal.tags.includes(token), token);
  assert.ok(!STYLES.ultrareal.tags.includes("young East Asian woman"));
  assert.ok(main.includes('const NO_GLOBAL_LORA_STYLES = new Set(["ultrareal", "real-simulation", "semi-real-simulation"]);'));
  assert.ok(app.includes('const NO_GLOBAL_LORA_STYLES = new Set(["ultrareal", "real-simulation", "semi-real-simulation"]);'));
  assert.ok(main.includes('const loraPolicy = NO_GLOBAL_LORA_STYLES.has(styleId) ? "none"'));
  assert.ok(main.includes('const strictStyleUnet = ["ultrareal", "real-simulation", "semi-real-simulation"].includes(String(payload.style || ""));'));
  assert.ok(app.includes("function prepareRealSimulationPrompt(text)") && app.includes("prepareRealSimulationPrompt(base)") && app.includes("prepareRealSimulationPrompt(normalizedPrompt)"));
  assert.ok(app.includes("function guardLegacySemiPrompt(text)") && app.includes('state.style === "semi-real-simulation" ? guardLegacySemiPrompt(base)'));
  assert.ok(main.includes('if (styleId === "real-simulation") prompt = prepareCoserCharacterPrompt(prompt, styleId);'));
  assert.ok(!main.includes('styleId === "real-simulation" || styleId === "semi-real-simulation") prompt = prepareCoserCharacterPrompt'));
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
  assert.ok(main.includes("applyDigitAnatomyGuidance(prompt, negative, { singleVisibleFoot: singleFootCloseup, skipFeet: ultrarealIncidentalFeet || suppressFootShowcase, skipHands: realisticMinimal, multiSubject: multiRequested, styleId })"));
});

test("渲染器生成入口已用合并负向，真实系不再按词数丢弃短 tag", () => {
  assert.ok(app.includes("negative: generationNegative(style, prompt),"));
  assert.ok(app.includes("const negative = generationNegative(style, prompt);"));
  assert.ok(app.includes("const rawUserText = promptSectionsFromInput().positive.trim();"));
  assert.ok(app.includes("const rawFreePrompt = promptSectionsFromInput().positive;") && app.includes("const freePromptRaw = multi ? String(multi.promptText || \"\").trim() : rawFreePrompt;"));
  assert.ok(!app.includes("REAL_SIM_STRUCTURE_RE"));
  assert.ok(main.includes("const footGuard = applyFootCloseupGuard(prompt, negative, styleId);"));
  assert.ok(main.includes("...(built.loraStrength !== undefined ? { loraStrength: built.loraStrength } : {}),"));
  assert.ok(main.includes("...(Array.isArray(built.loraStack) && built.loraStack.length ? { loraStack: built.loraStack } : {}),"));
});

test("真实系自然场景句：保留动作、单主体与全身，默认平底鞋只在无脚/鞋/袜且非床浴等场景注入", () => {
  const lead = UltrarealTuning.addRealismGuidance("one adult woman sitting upright on a wooden chair reading an open red book, full body, navy cardigan");
  assert.ok(lead.startsWith("A natural single-subject photograph of one adult woman sitting upright on a wooden chair reading an open red book, alone in one continuous scene, full body, entire figure fully visible, wearing simple closed-toe shoes with both feet flat on the floor."), lead.slice(0, 280));
  const bed = UltrarealTuning.addRealismGuidance("one adult woman lying on a white bed, white lace thighhighs, full body");
  assert.ok(bed.includes("lying on a white bed") && !bed.includes("wearing simple closed-toe shoes"), "有床/袜类上下文仍被默认平底鞋覆盖");
  const socks = UltrarealTuning.addRealismGuidance("one adult woman sitting on a chair, white thighhighs, full body");
  assert.ok(!socks.includes("wearing simple closed-toe shoes"), "显式袜类请求被默认鞋覆盖");
});

test("真实系单主体精简管线接线：跳过大段正向手/脚/全身锚点与旧默认风格词，保留负向和材质收尾", () => {
  assert.ok(main.includes('const realisticMinimal = (styleId === "ultrareal" || styleId === "real-simulation") && !multiRequested;'));
  assert.ok(main.includes('const modernRealism = ["ultrareal", "real-simulation"].includes(String(styleId || ""));'));
  assert.ok(main.includes("skipHands: realisticMinimal"));
  assert.ok(main.includes("skipSubjectAnchor: realisticMinimal"));
  assert.ok(main.includes('? (realisticMinimal ? [] : ["film still", "detailed background"])'));
  assert.ok(main.includes("if (!realisticMinimal && ultrarealIncidentalFeet"));
  assert.ok(main.includes('if (styleId === "real-simulation") {'));
  assert.ok(!main.includes('if (styleId === "real-simulation" || styleId === "semi-real-simulation") {'), "半现实模拟不应再共用现实模拟的写实收尾块");
  assert.ok(main.includes("promptRequestsFootFocus(prompt)") && main.includes("!explicitFootFocus"));
});

test("角色转换契约：UltraReal 不套 coser 去名/加权；现实/半现实按 coser 去姓名并补标志特征；动漫/多人不变", () => {
  const source = "one adult woman, sakura chiyono o (umamusume), umamusume, horse girl, reddish-brown hair, blue eyes, horse ears, cream sweater, looking at viewer";
  const coser = identityStrip(source, "real-simulation");
  assert.ok(!coser.toLowerCase().includes("sakura chiyono") && !coser.toLowerCase().includes("umamusume"), "coser 路线残留 IP 名：" + coser);
  assert.ok(coser.includes("reddish-brown hair") && coser.includes("blue eyes") && coser.includes("horse ears") && coser.includes("cream sweater"), "外观/服装被误删：" + coser);
  const ultra = identityStrip(source, "ultrareal");
  assert.equal(ultra, source, "UltraReal 不应进入 coser 去名/加权函数：" + ultra);
  const semi = identityStrip(source, "semi-real-simulation");
  assert.equal(semi, source, "半现实模拟是保留角色名的半写实直转，不应进入 coser 去名函数：" + semi);
  assert.equal(identityStrip(source, "anime-cel"), source, "非现实画风不应改角色身份");
  const multi = "2girls, sakura chiyono o (umamusume), white shirt, blue sky";
  assert.equal(identityStrip(multi, "real-simulation"), multi, "多人场景应保留逐人身份绑定");
  // Name-only request: coser gets library signature features but not default
  // clothing and not IP names.
  const coserOnly = identityStrip("one adult woman, sakura chiyono o (umamusume), cream sweater", "real-simulation");
  for (const key of ["horse ears", "horse tail", "blue eyes", "brown hair", "hair flaps", "hair flower"]) assert.ok(coserOnly.includes(key), "coser 可识别特征缺失：" + key + " / " + coserOnly);
  assert.ok(!coserOnly.includes("detached sleeves") && coserOnly.includes("cream sweater"), "用户换装被原设服装覆盖：" + coserOnly);
  const makima = identityStrip("one adult woman, makima (chainsaw man), grey coat", "real-simulation");
  for (const key of ["ringed eyes", "yellow eyes", "red hair", "braided ponytail", "sidelocks"]) assert.ok(makima.includes(key), "Makima 可识别特征缺失：" + key + " / " + makima);
  assert.ok(!/makima|chainsaw man|white shirt|black necktie/i.test(makima), "coser IP 名或原设服装残留：" + makima);
  assert.ok(main.includes('if (styleId === "real-simulation") prompt = prepareCoserCharacterPrompt(prompt, styleId);'));
  assert.ok(!main.includes('if (styleId === "real-simulation" || styleId === "semi-real-simulation") prompt = prepareCoserCharacterPrompt'));
  assert.ok(!main.includes("ULTRAREAL_NAME_WEIGHT") && !main.includes("prepareRealismCharacterPrompt"), "v0.7.10 的 UltraReal 去名/降权代码应已移除");
});

test("现实系清洗：coser 保留 canonical 供角色库匹配；UltraReal 回滚为 v0.7.9 的角色名清洗", () => {
  const guarded = renderer.guardRealSimulationPrompt("1girl, solo, sakura chiyono o (umamusume), umamusume, horse girl, blue eyes", true);
  assert.ok(guarded.includes("sakura chiyono o (umamusume)"), "canonical tag was broken before library matching: " + guarded);
  assert.ok(!/(^|,)\s*umamusume\s*(,|$)/i.test(guarded), "standalone work tag remained: " + guarded);
  assert.ok(!/horse girl/i.test(guarded), "horse girl anime tag remained: " + guarded);
  assert.ok(guarded.includes("a real young woman with real horse ears"));
  const ultra = renderer.guardUltrarealPrompt("1girl, solo, sakura chiyono o (umamusume), umamusume, horse girl, detailed eyes, blue eyes");
  assert.ok(ultra.includes("sakura chiyono o") && !ultra.includes("umamusume"), "UltraReal v0.7.9 name behavior missing: " + ultra);
  assert.ok(!ultra.includes("detailed eyes") && !ultra.includes("horse girl"), "v0.7.9 anime-word cleanup missing: " + ultra);
  const semi = renderer.guardLegacySemiPrompt("1girl, solo, sakura chiyono o (umamusume), umamusume, horse girl, detailed eyes, blue eyes");
  assert.ok(semi.includes("sakura chiyono o") && !semi.includes("umamusume"), "semi v0.7.8 name behavior missing: " + semi);
  assert.ok(semi.includes("detailed eyes") && !semi.includes("horse girl"), "semi v0.7.8 detailed/old cleanup mismatch: " + semi);
});

test("UltraReal 回滚到 v0.7.9：保留角色名、无 0.30 权重、无 coser 去名逻辑", () => {
  state.style = "ultrareal";
  dom["#negative"].value = "";
  dom["#prompt"].value = "1girl, solo, sakura chiyono o (umamusume), umamusume, horse girl, reddish-brown hair, blue eyes, horse ears, cream cable-knit sweater, standing outdoors";
  const prompt = renderer.composeFreePrompt(STYLES.ultrareal);
  assert.ok(prompt.includes("sakura chiyono o"), "UltraReal character name was removed: " + prompt.slice(0, 400));
  assert.ok(!prompt.includes("(sakura chiyono o (umamusume):0.3)") && !prompt.includes(":0.3)"), "UltraReal name weighting was not rolled back: " + prompt.slice(0, 400));
  assert.ok(!prompt.includes("umamusume"), "UltraReal old work-tag cleanup missing");
  assert.ok(prompt.includes("horse ears"), "UltraReal character traits were lost");
});

test("v0.7.12 UltraReal 流程内风格清洗：完整干扰词块删除、角色名与内容/原始提示保留", () => {
  const raw = HEAVY_STYLE_INPUT;
  assert.ok(raw.includes("2.5D") && raw.includes("painterly realism") && raw.includes("long sleeves dramatic chiaroscuro"));
  state.style = "ultrareal";
  dom["#prompt"].value = raw;
  dom["#negative"].value = "";
  const prompt = renderer.composeFreePrompt(STYLES.ultrareal);
  assertPhotoPromptClean(prompt, "UltraReal final");
  assert.ok(prompt.includes("sakura chiyono o"), "UltraReal 直接转换的角色名被误删：" + prompt.slice(0, 500));
  for (const keep of ["reddish-brown hair", "blue eyes", "horse ears", "horse tail", "white ear covers", "long sleeves", "realistic skin texture", "subtle facial blush"]) {
    assert.ok(prompt.includes(keep), "UltraReal 角色/画面内容被误删：" + keep);
  }
  assert.ok(!prompt.includes(":0.3)"), "UltraReal 不应重新引入姓名降权：" + prompt.slice(0, 500));
  const tokens = prompt.split(",").map((piece) => piece.trim());
  assert.equal(tokens.filter((piece) => piece === "@2025 score_8").length, 1, "UltraReal 触发词应恰好一次");
  assert.equal((prompt.match(/@2025/g) || []).length, 1, "UltraReal 残留孤儿 @2025：" + prompt.slice(-160));
  assert.ok(!/,(\s*,)+/.test(prompt), "UltraReal 提示词残留空标签");
  assert.equal(dom["#prompt"].value, raw, "生成前改写了用户原始输入框内容");

  const moduleCleaned = UltrarealTuning.cleanPrompt(raw);
  assertPhotoPromptClean(moduleCleaned, "UltraReal main cleanPrompt");
  assert.ok(moduleCleaned.includes("sakura chiyono o (umamusume)") && moduleCleaned.includes("reddish-brown hair"));
  assert.ok(app.includes('originalPrompt: String($("#prompt").value || "").trim() || prompt,'));
  assert.ok(main.includes('originalPrompt: String(payload.originalPrompt || payload.prompt || "")'));
});

test("v0.7.12 分路：现实模拟同样清掉摄影干扰并走 coser；半现实/精细质感不套摄影清洁", () => {
  const realGuarded = renderer.guardRealSimulationPrompt(HEAVY_STYLE_INPUT, true);
  assertPhotoPromptClean(realGuarded, "现实模拟 guard");
  assert.ok(realGuarded.includes("sakura chiyono o (umamusume)"), "现实模拟须先保留 canonical 供角色库匹配：" + realGuarded.slice(0, 400));
  const coser = identityStrip(realGuarded, "real-simulation");
  assert.ok(!/sakura chiyono|umamusume/i.test(coser), "现实模拟 coser 残留角色名：" + coser.slice(0, 400));
  for (const key of ["horse ears", "horse tail", "blue eyes", "brown hair", "hair flaps", "hair flower"]) {
    assert.ok(coser.includes(key), "现实模拟 coser 特征缺失：" + key);
  }

  const semi = renderer.guardLegacySemiPrompt(HEAVY_STYLE_INPUT);
  assert.ok(semi.includes("sakura chiyono o") && semi.includes("detailed eyes"), "半现实 legacy 角色名/细节处理被改变");
  assert.ok(semi.includes("thick brushstrokes") && semi.includes("3D figure render") && semi.includes("painterly realism"), "半现实不应套用摄影风格清洗");

  state.style = "fine-texture";
  dom["#prompt"].value = HEAVY_STYLE_INPUT;
  const fine = renderer.composeFreePrompt(STYLES["fine-texture"]);
  assert.ok(fine.includes("sakura chiyono o (umamusume)") && fine.includes("2.5D") && fine.includes("thick brushstrokes"), "精细质感画风被摄影清洗误伤");
});

console.log(`\n${pass}/26 passed`);
process.exit(pass === 26 ? 0 : 1);
