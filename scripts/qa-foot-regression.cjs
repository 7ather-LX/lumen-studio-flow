#!/usr/bin/env node
/** 0.7.7: ordinary realistic/fine-texture feet must not get the old toe-showcase stack; hosiery must cover toes. */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
const main = read("app/main.cjs");
const app = read("app/renderer/app.js");
const UltrarealTuning = require(path.join(root, "app/renderer/ultrareal-tuning.js"));
const start = main.indexOf("const FOOT_COVERING_LEGWEAR_RE");
const end = main.indexOf("function buildWorkflow(", start);
assert(start > 0 && end > start, "foot helper block not found");
const api = new Function("UltrarealTuning", `${main.slice(start, end)}
return {
  normalizeFootwearLegwearConflict,
  isRealisticGroundedPose,
  applyGroundedStanceGuidance,
  applyDigitAnatomyGuidance,
  applyRealismFootGuidance,
  hasMultiPersonSubject,
  promptRequestsFootFocus,
  FOOT_TOE_ANATOMY_POS
};`)(UltrarealTuning);

let pass = 0;
const test = (name, fn) => {
  try { fn(); pass += 1; console.log("PASS ", name); }
  catch (error) { console.log("FAIL ", name, "::", error?.stack || error); process.exitCode = 1; }
};
const ordinary = "1girl, solo, adult woman, full body, facing viewer, arms at sides, white thighhighs, barefoot, soft daylight";
const styles = ["real-simulation", "semi-real-simulation", "ultrareal", "fine-texture"];

test("普通全身仍识别为脚部守卫对象：UltraReal/现实模拟只加负向守护，半现实/精细质感保留旧正向", () => {
  for (const style of styles) {
    assert.equal(api.isRealisticGroundedPose(ordinary, style), true, style + " ordinary full body was not recognized");
    const out = api.applyGroundedStanceGuidance(ordinary, "blurry", style);
    assert(out.negative.includes("(soles facing the camera:1.3)"));
    if (style === "fine-texture" || style === "semi-real-simulation") {
      // v0.7.11: semi-real-simulation is back on its old direct semi-real
      // flow; its legacy grounded posture sentence applies again.
      assert(out.prompt.includes("natural grounded foot placement"));
    } else {
      // UltraReal / real-simulation keep the v0.7.9 natural-language core;
      // appending another prose paragraph made UltraReal duplicate.
      assert.equal(out.prompt, ordinary, style + " unexpectedly got extra posture prose");
    }
  }
});

test("显式脚部特写/脚底朝镜头/抬腿/低机位/多人仍豁免，不被 stance 守卫误改", () => {
  const cases = [
    "1girl, solo, adult woman, full body, standing, feet close-up",
    "1girl, solo, adult woman, full body, soles facing viewer",
    "1girl, solo, adult woman, full body, standing, one leg raised",
    "1girl, solo, adult woman, full body, standing, low-angle shot",
    "1girl, solo, adult woman, full body, lying on a bed, barefoot",
    "1girl, solo, adult woman, full body, running, barefoot",
    "1girl, solo, adult woman, full body, floating, barefoot",
    "1girl, solo, adult woman, full body, dancing, barefoot",
    "2girls, full body, standing, feet on the floor",
  ];
  for (const prompt of cases) assert.equal(api.isRealisticGroundedPose(prompt, "fine-texture"), false, prompt);
  assert.equal(api.isRealisticGroundedPose(ordinary, "anime-cel"), false);
});

test("裸足+包脚袜类归一：去掉裸足，改成不穿鞋+袜包脚，并把裸露脚趾放入负面", () => {
  const out = api.normalizeFootwearLegwearConflict("1girl, white thighhighs, barefoot, looking at viewer", "blurry, no shoes");
  assert(!/barefoot/i.test(out.prompt), "barefoot contradiction remained");
  assert(out.prompt.includes("no shoes") && out.prompt.includes("hosiery covering both feet and toes"));
  assert(out.prompt.includes("stocking-covered feet"));
  assert(out.negative.includes("barefoot") && out.negative.includes("exposed toes") && out.negative.includes("toeless legwear"));
  assert(!/(^|, )no shoes(,|$)/i.test(out.negative), "stale no shoes still fights covered feet");
});

test("单人场景里的 group/couple of objects 不再误判多人，不会绕过袜包脚归一或普通脚部守卫", () => {
  const books = "1girl, solo, adult woman, white thighhighs, barefoot, full body, group of old books on the shelves, soft daylight";
  assert.equal(api.hasMultiPersonSubject(books), false, "group of books was treated as a cast");
  const normalized = api.normalizeFootwearLegwearConflict(books, "blurry", "fine-texture");
  assert(!/barefoot/i.test(normalized.prompt), "single-body hosiery normalization was bypassed");
  assert(normalized.prompt.includes("no shoes") && normalized.prompt.includes("hosiery covering both feet and toes"));
  assert.equal(api.isRealisticGroundedPose(books, "fine-texture"), true, "ordinary foot guard was bypassed");
  const lamps = "1girl, solo, white thighhighs, barefoot, full body, a couple of table lamps";
  assert.equal(api.hasMultiPersonSubject(lamps), false);
  assert.equal(api.hasMultiPersonSubject("2girls, group, white thighhighs, barefoot"), true);
  assert.equal(api.hasMultiPersonSubject("a group of women, white thighhighs, barefoot"), true);
  assert.equal(api.hasMultiPersonSubject("group photo, barefoot"), true);
});

test("渲染端同样修正过度多人检测；UltraReal 也不再把 group of books 当多人净化", () => {
  const helperStart = app.indexOf("  function hasMultiPersonSubject(text) {");
  const helperEnd = app.indexOf("  function translateChinesePrompt(", helperStart);
  assert(helperStart > 0 && helperEnd > helperStart, "renderer multi-person helper missing");
  const helper = new Function(`${app.slice(helperStart, helperEnd)}\nreturn hasMultiPersonSubject;`)();
  assert.equal(helper("1girl, solo, group of old books, white thighhighs, barefoot"), false);
  assert.equal(helper("2girls, group, white thighhighs, barefoot"), true);
  assert.equal(helper("a couple of adults, barefoot"), true);
  const unchanged = UltrarealTuning.applyMultiSubjectGuidance("1girl, solo, adult woman, cream sweater, group of old books on a shelf", "blurry");
  assert.equal(unchanged.prompt, "1girl, solo, adult woman, cream sweater, group of old books on a shelf");
  assert.equal(unchanged.negative, "blurry");
});

test("普通场景跳过高权重多趾正向堆叠，只保留轻量结构/覆盖约束", () => {
  const out = api.applyDigitAnatomyGuidance("1girl, white thighhighs, hosiery covering both feet and toes", "blurry", { skipFeet: true, styleId: "fine-texture" });
  assert.equal(out.prompt, "1girl, white thighhighs, hosiery covering both feet and toes");
  assert(!out.prompt.includes(api.FOOT_TOE_ANATOMY_POS));
  assert.equal(out.negative, "blurry");
});

test("显式脚部请求仍保留原有脚趾结构保护，不误删旧能力", () => {
  const out = api.applyDigitAnatomyGuidance("1girl, solo, foot focus, toes", "blurry", { styleId: "fine-texture" });
  assert(out.prompt.includes(api.FOOT_TOE_ANATOMY_POS));
  assert(out.negative.includes("(extra toes:1.35)"));
});

test("精细质感仍不走摄影专属长句，避免改变二次元脸/画风；只新增ordinary脚部守卫", () => {
  const out = api.applyRealismFootGuidance("one adult woman, white thighhighs, barefoot, full body", "blurry", "fine-texture", true);
  assert.equal(out.prompt, "one adult woman, white thighhighs, barefoot, full body");
  assert.equal(out.negative, "blurry");
});

test("接线：精细质感加入守卫集合；普通分支不出现 detailed toes/two feet/ten toes/FOOT_TOE_ANATOMY_POS", () => {
  assert(main.includes('const ORDINARY_FOOT_GUARD_STYLE_IDS = new Set([...REALISTIC_STYLE_IDS, "fine-texture"]);'));
  assert(main.includes('const realisticMinimal = (styleId === "ultrareal" || styleId === "real-simulation") && !multiRequested;'));
  assert(main.includes('const suppressFootShowcase = (realisticMinimal && !singleFootCloseup && !explicitFootFocus) || isRealisticGroundedPose(prompt, styleId) || (modernRealism && shouldSuppressOrdinaryFootShowcase(prompt, styleId));'));
  assert(main.includes("const explicitFootFocus = REALISTIC_STYLE_IDS.has(String(payload.style || \"\")) && promptRequestsFootFocus(prompt);"));
  assert(main.includes("skipFeet: ultrarealIncidentalFeet || suppressFootShowcase"));
  assert(main.includes("skipHands: realisticMinimal"));
  const branchStart = main.indexOf("    if (suppressFootShowcase) {");
  const branchEnd = main.indexOf("    } else if (multiRequested) {", branchStart);
  assert(branchStart > 0 && branchEnd > branchStart, "ordinary suppression branch missing");
  const branch = main.slice(branchStart, branchEnd);
  assert(branch.includes("hosiery covering both feet and toes"));
  assert(branch.includes("natural bare feet, clean foot anatomy"));
  assert(branch.includes("(extra toes:1.25)") && branch.includes("(fused toes:1.25)"));
  assert(!branch.includes("detailed toes") && !branch.includes("FOOT_TOE_ANATOMY_POS") && !branch.includes("two feet, ten toes"));
});

test("UltraReal 单主体精简：skipHands 只保留手指负向，不再追加手部大段正向", () => {
  const p = "one adult woman, both hands holding an open book, full body";
  const out = api.applyDigitAnatomyGuidance(p, "blurry", { skipHands: true, styleId: "ultrareal" });
  assert.equal(out.prompt, p);
  assert(!out.prompt.includes("five distinct fingers on each visible hand"));
  assert(out.negative.includes("(extra fingers:1.35)"));
});

test("显式脚底/脚趾朝镜头特写被识别，不再被单主体精简误抑制专项结构提示", () => {
  const focus = "one adult woman, bare feet, foot focus, soles facing the viewer, both feet raised toward the camera";
  assert.equal(api.promptRequestsFootFocus(focus), true);
  assert.equal(api.promptRequestsFootFocus("one adult woman, standing, full body, white thighhighs"), false);
  assert(main.includes('if (styleId === "ultrareal") {'));
});

console.log(`\n${pass}/11 passed`);
process.exit(pass === 11 ? 0 : 1);
