#!/usr/bin/env node
/* 0.7.4: realistic-style blush wording and grounded-foot pose guard. */
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
const main = read("app/main.cjs");
const UltrarealTuning = require(path.join(root, "app/renderer/ultrareal-tuning.js"));
const start = main.indexOf("const FOOT_COVERING_LEGWEAR_RE");
const end = main.indexOf("function buildWorkflow(", start);
assert(start > 0 && end > start, "helper block not found");
const api = new Function("UltrarealTuning", `${main.slice(start, end)}\nreturn { applyRealisticBlushGuidance, applyGroundedStanceGuidance, isRealisticGroundedPose, applyRealismFootGuidance, REALISTIC_BLUSH_MARKER, GROUNDED_NEG };`)(UltrarealTuning);
let pass = 0;
const test = (name, fn) => { try { fn(); pass += 1; console.log("PASS ", name); } catch (error) { console.log("FAIL ", name, "::", error?.stack || error); process.exitCode = 1; } };
const styles = ["real-simulation", "semi-real-simulation", "ultrareal"];
const blushInput = "1girl, solo, adult woman, cream cable-knit sweater, gentle shy smile, blush, flushed cheeks, flustered, looking at viewer";
const groundedInput = "1girl, solo, adult woman, cream cable-knit sweater, long plaid skirt, barefoot, standing naturally, both feet flat on the floor, feet on the floor, arms relaxed at sides, full body, looking at viewer, eye-level shot, bedroom";

test("现实系三种画风：脸红颜色标签被替换为可见但自然的红晕，保留害羞/慌张等表情词，并加防灼烧负向", () => {
  for (const style of styles) {
    const out = api.applyRealisticBlushGuidance(blushInput, "blurry, low quality", style);
    assert(out.prompt.includes(api.REALISTIC_BLUSH_MARKER), style + " missing marker");
    const beforeMarker = out.prompt.split(api.REALISTIC_BLUSH_MARKER)[0];
    assert(!/\b(?:blush|blushing|flushed)\b/i.test(beforeMarker), style + " raw blush color tag remains: " + beforeMarker);
    assert(out.prompt.includes("flustered"), style + " expressive flustered tag was erased");
    assert(out.prompt.includes("natural rosy-pink cheeks"), style + " missing natural rosy cheek wording");
    assert(out.prompt.includes("soft pink cheek tint clearly visible on both cheeks"), style + " missing clearly visible soft cheek tint");
    assert(out.prompt.includes("rest of the face keeps normal natural skin tone"), style + " missing normal skin outside cheeks");
    for (const term of ["(sunburn:1.3)", "(skin rash on face:1.3)", "(rosacea:1.3)", "(inflamed red skin:1.3)", "(blotchy red patches:1.3)", "(redness across the whole face:1.3)", "(harsh red makeup:1.2)"]) assert(out.negative.includes(term), style + " missing negative " + term);
    assert(out.prompt.includes("cream cable-knit sweater") && out.prompt.includes("looking at viewer"), style + " unrelated content lost");
    assert(out.negative.endsWith("blurry, low quality"), style + " original negative lost");
  }
});

test("blush 级别保留：light 很淡、heavy 稍强；去掉颜色标签后仍保留 shy/flustered 表情", () => {
  const light = api.applyRealisticBlushGuidance("1girl, adult woman, light blush, shy smile", "blurry", "ultrareal");
  const heavy = api.applyRealisticBlushGuidance("1girl, adult woman, heavy blush, flustered", "blurry", "real-simulation");
  assert(light.prompt.includes("very faint warm-pink cheek tint barely visible on both cheeks"));
  assert(light.prompt.includes("shy smile"), "light prompt lost shy smile tag");
  assert(!/\b(?:light|heavy)\s+blush\b/i.test(light.prompt.split(api.REALISTIC_BLUSH_MARKER)[0]));
  assert(heavy.prompt.includes("clearly visible soft pink cheek tint on both cheeks"));
  assert(heavy.prompt.includes("slightly stronger natural warmth"));
  assert(heavy.prompt.includes("flustered"), "heavy prompt lost flustered expression");
  assert(!/\bheavy blush\b/i.test(heavy.prompt.split(api.REALISTIC_BLUSH_MARKER)[0]));
  const chinese = api.applyRealisticBlushGuidance("1girl, 微微脸红, 微笑", "blurry", "semi-real-simulation");
  assert(!chinese.prompt.includes("微微脸红") && chinese.prompt.includes(api.REALISTIC_BLUSH_MARKER), "Chinese blush tag not replaced");
  const prose = api.applyRealisticBlushGuidance("1girl, 她害羞地脸红, 微笑", "blurry", "real-simulation");
  assert(!prose.prompt.includes("脸红") && prose.prompt.includes("柔和自然的淡粉色"), "Chinese blush prose not softened");
});

test("害羞/尴尬/慌张/阿黑颜等表情：保留表情词本身，也套用自然脸颊颜色与防灼烧负向", () => {
  const cases = [
    ["shy, looking at viewer", "ultrareal", "shy"],
    ["shy expression, embarrassed, looking at viewer", "semi-real-simulation", "shy expression"],
    ["bashful, flustered, looking at viewer", "real-simulation", "flustered"],
    ["ahegao, looking at viewer", "ultrareal", "ahegao"],
    ["阿黑颜, 害羞, 微笑", "semi-real-simulation", "阿黑颜"],
  ];
  for (const [expression, style, keep] of cases) {
    const out = api.applyRealisticBlushGuidance(`1girl, adult woman, ${expression}`, "blurry", style);
    assert(out.prompt.includes(keep), `${style} lost expression tag ${keep}`);
    assert(out.prompt.includes(api.REALISTIC_BLUSH_MARKER), `${style} did not add cheek color control for ${keep}`);
    assert(out.negative.includes("(sunburn:1.3)") && out.negative.includes("(harsh red makeup:1.2)"), `${style} missing burn-like redness negative for ${keep}`);
  }
  const both = api.applyRealisticBlushGuidance("1girl, adult woman, ahegao, blush, flushed cheeks, heavy blush, looking at viewer", "blurry", "ultrareal");
  assert(both.prompt.includes("ahegao"), "ahegao expression should remain");
  assert(!/\b(?:blush|flushed|heavy blush)\b/i.test(both.prompt.split(api.REALISTIC_BLUSH_MARKER)[0]), "explicit red-color tags should be replaced beside ahegao");
  assert(both.prompt.includes(api.REALISTIC_BLUSH_MARKER));
});

test("非脸红提示与非现实画风完全不变；重复调用幂等", () => {
  const plain = "1girl, adult woman, cream sweater, smile, looking at viewer";
  for (const style of styles) {
    const same = api.applyRealisticBlushGuidance(plain, "blurry", style);
    assert.equal(same.prompt, plain);
    assert.equal(same.negative, "blurry");
  }
  const anime = api.applyRealisticBlushGuidance("1girl, blush, heavy blush, looking at viewer", "blurry", "anime-cel");
  assert.equal(anime.prompt, "1girl, blush, heavy blush, looking at viewer");
  assert.equal(anime.negative, "blurry");
  const once = api.applyRealisticBlushGuidance(blushInput, "blurry", "ultrareal");
  const twice = api.applyRealisticBlushGuidance(once.prompt, once.negative, "ultrareal");
  assert.equal(twice.prompt, once.prompt);
  assert.equal(twice.negative, once.negative);
});

test("正常脚着地现实系单人：UltraReal/现实模拟自然句承担姿态，半现实/精细质感仍用旧姿态句", () => {
  for (const style of styles) {
    assert.equal(api.isRealisticGroundedPose(groundedInput, style), true, style + " should be recognized as grounded");
    const out = api.applyGroundedStanceGuidance(groundedInput, "blurry", style);
    if (style === "semi-real-simulation") {
      // v0.7.11: semi-real-simulation is restored to its old semi-real flow,
      // which uses the legacy grounded posture sentence.
      assert(out.prompt.includes("natural grounded foot placement for the requested pose"), style + " legacy posture prose missing");
    } else {
      assert.equal(out.prompt, groundedInput, style + " gained duplicate posture prose");
    }
    for (const term of ["(feet lifted toward the camera:1.3)", "(feet raised toward the viewer:1.3)", "(soles facing the camera:1.3)", "(soles presented to the viewer:1.25)", "(foot close-up:1.2)", "(foot in the foreground:1.25)", "(leg raised toward the camera:1.2)", "(floating feet:1.2)"]) assert(out.negative.includes(term), style + " missing " + term);
    const twice = api.applyGroundedStanceGuidance(out.prompt, out.negative, style);
    assert.equal(twice.prompt, out.prompt);
    assert.equal(twice.negative, out.negative);
  }
  // Fine Texture still uses the legacy stance prose (not a realistic photo preset).
  const walking = api.applyGroundedStanceGuidance("1girl, solo, adult woman, walking, feet on the floor, full body", "blurry", "fine-texture");
  assert(walking.prompt.includes("natural grounded foot placement for the requested action"));
  assert(walking.prompt.includes("normal stepping contact with the supporting surface"));
});

test("显式抬脚/脚部特写/低机位/多人/非现实画风不被地面守卫误改", () => {
  const exceptions = [
    "1girl, solo, adult woman, standing, one leg raised, foot focus",
    "1girl, solo, adult woman, standing, soles facing viewer",
    "1girl, solo, adult woman, standing, barefoot, low-angle shot, from below",
    "1girl, solo, adult woman, sitting, legs crossed, feet on the floor",
    "1girl, solo, adult woman, squatting, feet on the floor",
    "2girls, standing, feet on the floor, full body",
  ];
  for (const prompt of exceptions) {
    assert.equal(api.isRealisticGroundedPose(prompt, "ultrareal"), false, prompt);
    const out = api.applyGroundedStanceGuidance(prompt, "blurry", "ultrareal");
    assert.equal(out.prompt, prompt);
    assert.equal(out.negative, "blurry");
  }
  assert.equal(api.isRealisticGroundedPose(groundedInput, "anime-cel"), false);
  assert.equal(api.isRealisticGroundedPose("1girl, adult woman, upper body portrait, smiling", "ultrareal"), false);
  // Explicit hosiery + raised soles still gets the old foot anatomy unless the
  // normal-grounded suppression flag is passed by the main workflow.
  const footRequest = "one adult woman, alone, white lace thighhighs, barefoot, soles facing viewer";
  const allowed = api.applyRealismFootGuidance(footRequest, "blurry", "ultrareal", true);
  assert(allowed.prompt.includes("Realistic human foot anatomy."));
  const suppressed = api.applyRealismFootGuidance(footRequest, "blurry", "ultrareal", true, { skipFootShowcase: true });
  assert(!suppressed.prompt.includes("Realistic human foot anatomy."));
  assert(suppressed.prompt.includes("only one woman in frame") || suppressed.prompt.includes("only one person in frame"), "subject anchor should remain when foot showcase is suppressed");
});

test("接线：普通地面现实系姿势跳过展示型脚部锚点，并在 UltraReal 尾部/触发词之前接入 blush 与 grounded 守卫", () => {
  assert(main.includes('const realisticMinimal = (styleId === "ultrareal" || styleId === "real-simulation") && !multiRequested;'));
  assert(main.includes('const suppressFootShowcase = (realisticMinimal && !singleFootCloseup && !explicitFootFocus) || isRealisticGroundedPose(prompt, styleId) || (modernRealism && shouldSuppressOrdinaryFootShowcase(prompt, styleId));'));
  assert(main.includes("const explicitFootFocus = REALISTIC_STYLE_IDS.has(String(payload.style || \"\")) && promptRequestsFootFocus(prompt);"));
  assert(main.includes("if (suppressFootShowcase) {"));
  assert(main.includes("skipFeet: ultrarealIncidentalFeet || suppressFootShowcase"));
  assert(main.includes('applyRealismFootGuidance(prompt, negative, String(payload.style || ""), realismSingle, { skipFootShowcase: suppressFootShowcase, skipSubjectAnchor: realisticMinimal })'));
  assert(main.includes("const groundedGuide = applyGroundedStanceGuidance(prompt, negative, styleId);"));
  assert(main.includes("const blushGuide = applyRealisticBlushGuidance(prompt, negative, styleId);"));
  const groundedCall = main.indexOf("const groundedGuide = applyGroundedStanceGuidance");
  const blushCall = main.indexOf("const blushGuide = applyRealisticBlushGuidance");
  const ultraBlock = main.indexOf('if (styleId === "ultrareal") {', blushCall);
  assert(groundedCall > 0 && blushCall > groundedCall && ultraBlock > blushCall, "guard call order wrong");
});

test("默认平底鞋全身：追加单脚裸足/鞋不一致/裁头负向，且不再追加正向姿态长句", () => {
  const p = "one adult woman, wearing simple closed-toe shoes with both feet flat on the floor, full body, standing, feet on the floor, looking at viewer";
  const out = api.applyGroundedStanceGuidance(p, "blurry", "ultrareal");
  assert.equal(out.prompt, p);
  for (const term of ["(one bare foot:1.4)", "(single visible bare foot:1.4)", "(mismatched shoes:1.35)", "(one foot shod and one foot bare:1.4)"]) assert(out.negative.includes(term), "missing " + term);
  for (const term of ["(cropped head:1.45)", "(cut off head:1.45)", "(head out of frame:1.4)", "(face out of frame:1.4)"]) assert(out.negative.includes(term), "missing " + term);
});

console.log(`\n${pass}/8 passed`);
process.exit(pass === 8 ? 0 : 1);
