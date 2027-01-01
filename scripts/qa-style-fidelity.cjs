#!/usr/bin/env node
/** 0.6.0: style-name fidelity, cross-style prompt containment, style-owned LoRA and hard monochrome finish. */
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
const app = read("app/renderer/app.js"), main = read("app/main.cjs"), html = read("app/renderer/index.html");
const story = read("app/renderer/story-core.js"), builder = read("app/electron-builder.yml"), finish = read("app/style-finish.py");
const tuning = require(path.join(root, "app/renderer/style-tuning.js"));
const sandbox = {};
const start = app.indexOf("  const STYLES = {"), end = app.indexOf("\n  function clean", start);
assert(start > 0 && end > start, "STYLES literal not found");
vm.runInNewContext(app.slice(start, end).replace("const STYLES =", "STYLES =") + ";this.S=STYLES", sandbox);
const STYLES = sandbox.S;
let pass = 0;
const test = (name, fn) => { try { fn(); pass += 1; console.log("PASS ", name); } catch (error) { console.log("FAIL ", name, "::", error?.stack || error); process.exitCode = 1; } };

test("28个画风全部在调参表中；17个通过专属调参，11个已知稳定的2.5D/现实系列保留旧流程", () => {
  assert.equal(Object.keys(STYLES).length, 28);
  assert.equal(Object.keys(tuning.styles).length, 28);
  const modern = Object.keys(tuning.styles).filter((id) => !tuning.styles[id].legacy);
  const legacy = Object.keys(tuning.styles).filter((id) => tuning.styles[id].legacy);
  assert.equal(modern.length, 17);
  assert.equal(legacy.length, 11);
  for (const id of ["manga-bw", "ink-wash", "anime-cel", "anima-base", "cyberpunk", "ririko-cel", "mushroom-moe", "bilibili-cel", "bilibili-moe"]) assert(modern.includes(id), id);
  for (const id of ["2.5d-thick", "2.5d-thick-soft", "painterly", "fine-texture", "real-simulation", "semi-real-simulation", "ultrareal", "gal-3d", "bilibili-25d", "25d-lora", "target-25d"]) assert(legacy.includes(id), id);
  for (const id of modern) assert(tuning.guide(id).length > 10, `missing LLM style guide: ${id}`);
});

test("风格隔离：清除其他画风技术词，注入本画风介质；保留内容重复；自由/旧版不改写", () => {
  const polluted = "masterpiece, best quality, 1girl, solo, (anime cel shading:1.2), flat colors, bold clean lineart, glossy skin, 2.5D, photorealistic, watercolor, ink wash painting, film still, detailed background, 1girl, solo";
  const manga = tuning.applyPrompt("manga-bw", polluted);
  assert(!/anime cel shading|glossy skin|photorealistic|watercolor|2\.5D|film still|detailed background/i.test(manga));
  for (const tag of ["black and white manga", "monochrome", "bold black ink lineart", "screentone", "halftone dots"]) assert(manga.includes(tag), tag);
  assert.equal((manga.match(/1girl/g) || []).length, 2, "intentional repeat identity was collapsed");
  const ink = tuning.applyPrompt("ink-wash", polluted);
  assert(ink.startsWith("(traditional ink wash painting:1.35)"), "ink finish should lead");
  assert(!/anime cel shading|photorealistic|flat colors|glossy skin/i.test(ink));
  for (const tag of ["sumi-e", "wet ink wash", "dry brush texture", "ink bleeding", "rice paper grain", "xieyi figure painting"]) assert(ink.includes(tag), tag);
  const cyber = tuning.applyPrompt("cyberpunk", polluted);
  for (const tag of ["natural human skin tone", "normal skin shading", "neon rim light", "anime character illustration"]) assert(cyber.includes(tag), tag);
  assert(!/2\.5D|semi-realistic anime|photorealistic/i.test(cyber));
  assert.equal(tuning.applyPrompt("2.5d-thick", polluted), polluted);
  assert.equal(tuning.applyPrompt("follow-prompt", polluted), polluted);
  const bag = (value) => tuning.splitTags(value).map(tuning.tagKey).sort().join("|");
  for (const id of ["manga-bw", "ink-wash", "anime-cel", "anima-base", "cyberpunk", "ririko-cel", "mushroom-moe", "bilibili-cel", "bilibili-moe"]) assert.equal(bag(tuning.applyPrompt(id, tuning.applyPrompt(id, polluted))), bag(tuning.applyPrompt(id, polluted)), `re-applying changed tag multiset: ${id}`);
});

test("名称—效果硬约束写在画风数据：黑白/线稿有反彩色负面与强制灰度收尾；水墨改名淡彩；赛博保留自然肤色", () => {
  assert.equal(STYLES["manga-bw"].label, "黑白日式漫画");
  for (const word of ["color", "colored", "colorful", "full color"]) assert(STYLES["manga-bw"].negative.includes(word), word);
  for (const id of ["manga-bw", "lineart"]) assert.equal(tuning.style(id).postprocess, "monochrome", id);
  for (const id of ["ink-wash", "retro", "pastel", "ukiyo-e", "chibi", "anime-cel", "anima-base", "illustration", "cyberpunk"]) assert.equal(tuning.style(id).postprocess, "", id);
  assert.equal(STYLES["lineart"].label, "精细线稿");
  assert(STYLES["lineart"].negative.includes("color"));
  assert.equal(STYLES["ink-wash"].label, "水墨淡彩");
  assert(STYLES["ink-wash"].tags.includes("sumi-e") && STYLES["ink-wash"].tags.includes("xieyi figure painting"));
  assert(STYLES["ink-wash"].negative.includes("lineart") && STYLES["ink-wash"].negative.includes("cel shading"));
  assert(STYLES["anima-base"].tags.includes("anime face") && STYLES["anima-base"].negative.includes("photorealistic"));
  assert(STYLES["anime-cel"].tags.includes("anime face") && STYLES["anime-cel"].negative.includes("2.5D"));
  assert(STYLES["cyberpunk"].tags.includes("natural human skin tone") && STYLES["cyberpunk"].negative.includes("magenta skin"));
  assert(!STYLES["ririko-cel"].tags.includes("detailed toes") && STYLES["ririko-cel"].negative.includes("semi-realistic anime"));
  for (const id of ["mushroom-moe", "bilibili-cel", "bilibili-moe"]) assert(STYLES[id].negative.includes("mature face") || STYLES[id].negative.includes("semi-realistic anime"), id);
});

test("主进程接线：新画风在构建前净化提示词并追加专属收尾；不再继承配置里的25D LoRA；黑白执行真实灰度", () => {
  assert(main.includes('const LumenStyleTuning = require("./renderer/style-tuning.js");'));
  assert(main.includes("prompt = LumenStyleTuning.applyPrompt(styleId, prompt);"));
  assert(main.includes("if (legacyStyle) {\n    const askedWatercolor") || main.includes("if (legacyStyle) {"));
  assert(main.includes('const configFallback = loraPolicy === "legacy" && payload.storyStudio !== true;'));
  assert(main.includes('const loraName = loraPolicy === "none" ? "" : String(payload.lora || (configFallback ? config.lora : "") || "").trim();'));
  assert(main.includes('const NO_GLOBAL_LORA_STYLES = new Set(["ultrareal", "real-simulation", "semi-real-simulation"]);'));
  assert(main.includes('const loraPolicy = NO_GLOBAL_LORA_STYLES.has(styleId) ? "none"'));
  assert(main.includes("if (strength > 0) {\n        appliedLora = loraName;") && main.includes("lora: appliedLora,\n    loraStrength: appliedLoraStrength,"));
  assert(main.includes('if (styleId === "chibi" && soloRequested)') && main.includes("extra head, duplicate head"));
  assert(main.includes("Math.min(0.97, Number(payload.denoise)") && html.includes('max="0.97"'));
  assert(main.includes("if (finishMode) {") && main.includes("buffer = applyStyleFinish(config, buffer, finishMode);"));
  assert(main.includes("const built = payload.customWorkflow") && main.indexOf("prompt = LumenStyleTuning.applyPrompt") < main.indexOf("const built = payload.customWorkflow"));
  assert.equal(tuning.style("anime-cel").loraPolicy, "style");
  assert.equal(tuning.style("follow-prompt").loraPolicy, "none");
  assert.equal(tuning.style("2.5d-thick").legacy, true);
  for (const word of ["ImageOps.grayscale", 'gray.convert("RGB")', 'format="PNG"']) assert(finish.includes(word), word);
  assert(builder.includes("from: style-finish.py") && builder.includes("to: style-finish.py"));
});

test("从生成入口到故事/提示词生成器都接入画风调参；旧版默认赛璐珞覆盖规则已移除", () => {
  assert(html.includes('src="./style-tuning.js"') && html.indexOf('src="./style-tuning.js"') < html.indexOf('src="./app.js"'));
  assert(app.includes("CURRENT_STYLE_GUIDE"));
  assert(app.includes("promptTags = splitTags(runtimeStyleTuning.stripPrompt(state.style, promptTags.join(\", \")));"));
  assert(app.includes("runtimeStyleTuning?.style(state.style)?.allowPainterly"));
  assert(story.includes('require("./style-tuning.js")') && story.includes("STYLE_TUNING.applyPrompt(styleId, prompt)"));
  assert(story.includes("CURRENT_STYLE") || story.includes("当前画风媒介强制要求"));
  assert(!app.includes("【默认画面风格（每张都带，除非用户明确反对）】"));
  assert(!app.includes("必须：bold clean lineart, crisp lineart, sharp outlines, flat colors, clean color fills"));
  assert(html.includes("此滑杆不会改变纯文生图结果") && app.includes("control.disabled = !info.usesLora") && app.includes("function styleLoraInfo("));
  assert(app.includes("styleUsesLora = Boolean("));
});

console.log(`\n${pass}/5 passed`);
process.exit(pass === 5 ? 0 : 1);
