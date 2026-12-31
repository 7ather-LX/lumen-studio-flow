#!/usr/bin/env node
/* 0.7.3: UltraReal-only multi-character prompt hygiene; shared multi-person legwear/foot correctness. */
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
const app = read("app/renderer/app.js"), main = read("app/main.cjs");
const ultraSource = read("app/renderer/ultrareal-tuning.js");
const UltrarealTuning = require(path.join(root, "app/renderer/ultrareal-tuning.js"));
let pass = 0;
const test = (name, fn) => { try { fn(); pass += 1; console.log("PASS ", name); } catch (error) { console.log("FAIL ", name, "::", error?.stack || error); process.exitCode = 1; } };
const sliceBetween = (source, from, to) => { const start = source.indexOf(from), end = source.indexOf(to, start + from.length); if (start < 0 || end < 0) throw new Error("missing block: " + from); return source.slice(start, end); };

const SAFE_POSE = "2girls, multiple girls, two adult women, fully clothed, the woman on the left has short dark hair and wears a cream cable-knit sweater with a long plaid skirt, she lies on her stomach on the bed propped on her elbows with her head turned to the side, she is barefoot with both bare feet visible, the woman on the right has long blonde hair in twin braids and wears a white blouse with a navy cardigan and a pleated skirt, she sits beside the left woman's hip on the bed with her knees folded to one side and leans forward resting one hand on the mattress near the left woman's shoulder, the woman on the right wears white thighhighs on both legs with hosiery-covered feet visible, bedroom, bed, window light, soft shadows, warm ambient light";
const SAFE_MIXED = "long hair, short hair, blonde hair, white hair, two-tone hair, twintails, twin braids, huge breasts, flat chest, thick thighs, arms crossed over chest, hugging own body, hands clasped together near chest, knees drawn up, eyes closed or looking down, shy expression, fox ears, fox tails, " + SAFE_POSE;

test("非多人提示词完全不变；UltraReal 多人提示词获得独立身体、总肢体数和每人双脚说明", () => {
  const single = "2.5D, long hair, 1girl, portrait";
  const unchanged = UltrarealTuning.applyMultiSubjectGuidance(single, "blurry");
  assert.equal(unchanged.prompt, single); assert.equal(unchanged.negative, "blurry");
  const out = UltrarealTuning.applyMultiSubjectGuidance(SAFE_POSE, "blurry");
  assert(out.prompt.includes("two adult women") && out.prompt.includes("the woman on the left") && out.prompt.includes("barefoot"));
  assert(out.prompt.includes("the woman on the right") && out.prompt.includes("white thighhighs"));
  assert(out.prompt.includes("Each person has their own separate body"));
  assert(out.prompt.includes("There are four arms, hands, legs, and feet in total"));
  assert(out.prompt.includes("Each woman has two feet and five toes per foot; there are four feet in total"));
  assert(out.prompt.includes("Do not put hosiery on the barefoot woman"));
  assert(out.negative.includes("(extra person:1.35)") && out.negative.includes("(hosiery on the barefoot woman:1.35)") && out.negative.includes("(bare feet on the stockinged woman:1.3)"));
  assert(!out.prompt.includes("two feet and two legs in the image, both attached to the same woman"));
});

test("多人冲突词净化：体型/手臂动作不再全部堆到每具身体；有左右发型描述时移除全局冲突发型词", () => {
  const out = UltrarealTuning.applyMultiSubjectGuidance(SAFE_MIXED, "blurry");
  assert(out.prompt.includes("The first woman has huge breasts, and the second woman has flat chest"));
  assert(out.prompt.includes("The first woman has her arms crossed over her chest"));
  assert(out.prompt.includes("the second woman has her hands clasped together near her chest"));
  assert(!out.prompt.includes("hugging own body"));
  assert(!out.prompt.includes("eyes closed or looking down"));
  assert(out.prompt.includes("looking down"));
  assert(!/,\s*(?:short hair|long hair|blonde hair|white hair|two-tone hair|twintails|twin braids)\s*,/i.test(out.prompt));
  assert(out.prompt.includes("each woman has only one pair of arms"));
});

test("纯标签列表：裸足+一种袜子与黑白两种袜子都分开绑定到不同人物", () => {
  const bare = UltrarealTuning.applyMultiSubjectGuidance("2girls, multiple girls, barefoot, white thighhighs, long hair", "blurry").prompt;
  assert(bare.includes("The first woman is barefoot with two bare feet") && bare.includes("the second woman wears white thighhighs"));
  assert(bare.includes("Do not put hosiery on the first woman"));
  const two = UltrarealTuning.applyMultiSubjectGuidance("2girls, multiple girls, white thighhighs, black pantyhose, long hair", "blurry");
  assert(two.prompt.includes("The first woman wears white thighhighs") && two.prompt.includes("the second woman wears black pantyhose"));
  assert(two.negative.includes("both legwear styles on one woman"));
  const repeated = UltrarealTuning.applyMultiSubjectGuidance(two.prompt, two.negative);
  assert.equal(repeated.prompt, two.prompt); assert.equal(repeated.negative, two.negative, "second pass must be idempotent");
});

test("主进程只对多人跳过单人丝袜矛盾改写和单人脚部锚点；单人冲突仍按原逻辑纠正", () => {
  const block = sliceBetween(main, "const FOOT_COVERING_LEGWEAR_RE", "const REAL_ANATOMY_POS =");
  const api = new Function("UltrarealTuning", `${block}\nreturn { normalizeFootwearLegwearConflict, applyDigitAnatomyGuidance, applyRealismFootGuidance };`)(UltrarealTuning);
  const multi = api.normalizeFootwearLegwearConflict(SAFE_POSE, "blurry", "ultrareal");
  assert.equal(multi.prompt, SAFE_POSE, "multi barefoot + hosiery must stay distinct");
  assert.equal(multi.negative, "blurry");
  const single = api.normalizeFootwearLegwearConflict("1girl, barefoot, white thighhighs", "blurry", "ultrareal");
  assert(single.prompt.includes("no shoes") && single.prompt.includes("hosiery covering both feet and toes"));
  const ultraDigits = api.applyDigitAnatomyGuidance(SAFE_POSE, "blurry", { multiSubject: true, styleId: "ultrareal" });
  assert(!ultraDigits.prompt.includes("two feet, ten toes") && !ultraDigits.prompt.includes("hosiery tightly wrapped around each toe"));
  const fineDigits = api.applyDigitAnatomyGuidance(SAFE_POSE, "blurry", { multiSubject: true, styleId: "fine-texture" });
  assert(fineDigits.prompt.includes("each person has two feet with five toes per foot"));
  assert(!fineDigits.prompt.includes("two feet, ten toes"));
  const realFoot = api.applyRealismFootGuidance(SAFE_POSE, "blurry", "ultrareal", false);
  assert(!realFoot.prompt.includes("There are exactly two feet and two legs in the image, both attached to the same woman"));
  assert(!realFoot.negative.includes("(four feet:1.45)"));
});

test("接线：UltraReal 尾部接入多人净化；渲染端多人裸足/丝袜不再被单人规则改写", () => {
  assert(main.includes("UltrarealTuning.applyMultiSubjectGuidance(prompt, negative)"));
  assert(main.includes("if (multiSubject) return { prompt, negative };"));
  assert(main.includes("multiSubject: multiRequested, styleId"));
  assert(app.includes("if (multiSubject) return text;"));
  assert(app.includes("A multi-person scene may legitimately have one barefoot woman"));
  assert(ultraSource.includes("Each person's face, hair, clothing, hosiery and limbs stay attached to that same person"));
  // 0.7.3 follow-up: multi groups must not get a whole-frame hosiery claim,
  // a "no bare feet" negative, or a global barefoot tag from CJK translation.
  assert(main.includes("const barefootRequested ="));
  assert(main.includes("if (multiRequested) {") && main.includes("if (!coveredHosiery.length && !barefootRequested) {"));
  assert(app.includes('if (multiSubject && entry.tags.includes("barefoot")) continue;'));
});

console.log(`\n${pass}/5 passed`);
process.exit(pass === 5 ? 0 : 1);
