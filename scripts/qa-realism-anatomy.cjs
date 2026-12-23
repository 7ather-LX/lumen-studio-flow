#!/usr/bin/env node
/**
 * 现实模拟系列 · 非常规机位/姿态人体结构保护回归。
 * 用法：node scripts/qa-realism-anatomy.cjs
 */
const fs = require("node:fs");
const path = require("node:path");
const L = path.resolve(__dirname, "..");
const main = fs.readFileSync(path.join(L, "app", "main.cjs"), "utf8").replace(/\r\n/g, "\n");
const app = fs.readFileSync(path.join(L, "app", "renderer", "app.js"), "utf8").replace(/\r\n/g, "\n");

function sliceBetween(source, from, to) {
  const i = source.indexOf(from);
  if (i < 0) throw new Error("missing start: " + from);
  const j = source.indexOf(to, i);
  if (j < 0) throw new Error("missing end: " + to);
  return source.slice(i, j);
}

const mainHelpers = sliceBetween(main, "const FOOT_COVERING_LEGWEAR_RE", "function buildWorkflow(");
const { applyRealSimulationSafetyGuard } = new Function(`${mainHelpers}\nreturn { applyRealSimulationSafetyGuard };`)();

const appHelpers = sliceBetween(app, "  function guardRealSimulationPrompt(text) {", "  function cleanUltrarealPrompt(text) {");
const cleanHelpers = sliceBetween(app, "  function cleanUltrarealPrompt(text) {", "  function composeFreePrompt(style) {");
const { guardRealSimulationPrompt, simplifyRealSimulationUserPrompt, cleanUltrarealPrompt } = new Function(`${appHelpers}\n${cleanHelpers}\nreturn { guardRealSimulationPrompt, simplifyRealSimulationUserPrompt, cleanUltrarealPrompt };`)();

const checks = [];
const add = (name, fn) => checks.push({ name, fn });

add("标准大众 prompt 不触发 anatomy / framing guard（三画风）", () => {
  const p = "a young woman with long brown hair sitting at a wooden table in a cozy sunlit cafe, wearing a cream sweater, holding a ceramic cup with both hands, smiling softly at the camera, upper body, medium close-up, natural window light, shallow depth of field";
  const n = "worst quality, low quality, blurry";
  for (const style of ["real-simulation", "semi-real-simulation", "ultrareal"]) {
    const r = applyRealSimulationSafetyGuard(p, n, style);
    if (r.prompt !== p || r.negative !== n) throw new Error(style + " 不应触发");
  }
});

add("非现实画风不做 anatomy guard", () => {
  const p = "extreme low-angle fisheye close-up, a woman squatting, bare feet planted on the floor";
  const n = "blurry";
  const r = applyRealSimulationSafetyGuard(p, n, "anime-cel");
  if (r.prompt !== p || r.negative !== n) throw new Error("anime-cel 不应被改");
});

add("极端机位 + close-up + 深蹲全身：close-up 改 full-body shot，补两脚/腿连髋", () => {
  const p = "extreme high-angle fisheye close-up, a young adult woman in a deep wide-legged squat looking up at the camera, both knees bent outward, both hands resting on her knees with fingers spread, bare feet planted on the floor with toes visible";
  const r = applyRealSimulationSafetyGuard(p, "blurry", "ultrareal");
  if (/\bclose[- ]?up\b/i.test(r.prompt)) throw new Error("close-up 仍存在");
  if (!r.prompt.includes("full-body shot showing the entire body")) throw new Error("缺 full-body 约束");
  if (!r.prompt.includes("exactly two bare feet resting flat on the floor beneath her")) throw new Error("缺两脚平放");
  if (!r.prompt.includes("legs naturally attached to her hips")) throw new Error("缺腿连髋");
  if (!r.negative.includes("extra feet")) throw new Error("缺 extra feet 负向");
});

add("风险解剖 guard：单人有 exactly two hands/feet 与 bad hands/extra toes", () => {
  const p = "extreme low-angle shot from floor level looking up, bare feet with toes in the close foreground, a young adult woman crouching low over the camera, one hand braced on the floor";
  const r = applyRealSimulationSafetyGuard(p, "blurry", "semi-real-simulation");
  for (const term of ["anatomically correct human body", "exactly two hands", "exactly two feet", "five toes per foot"]) {
    if (!r.prompt.includes(term)) throw new Error("缺 " + term);
  }
  for (const term of ["bad hands", "bad feet", "extra toes", "missing toes", "fused limbs"]) {
    if (!r.negative.includes(term)) throw new Error("缺负向 " + term);
  }
});

add("多人合图不强加 exactly two arms/legs；仍用通用 anatomy 字句", () => {
  const p = "low-angle shot, two women standing together, holding hands";
  const r = applyRealSimulationSafetyGuard(p, "blurry", "real-simulation");
  if (r.prompt.includes("exactly two arms")) throw new Error("多人被强加 two arms");
  if (!r.prompt.includes("anatomically correct human anatomy")) throw new Error("缺多人通用 anatomy");
  if (r.negative.includes("multiple limbs")) throw new Error("多人被强加 multiple limbs 负向");
});

add("UltraReal score_8 保持在追加约束之后", () => {
  const p = "extreme high-angle fisheye close-up, a woman squatting, bare feet planted on the floor, @2025 score_8";
  const r = applyRealSimulationSafetyGuard(p, "blurry", "ultrareal");
  if (!r.prompt.endsWith(", @2025 score_8")) throw new Error("score tail 不在末尾");
  if (r.prompt.indexOf("@2025 score_8") < r.prompt.indexOf("exactly two feet")) throw new Error("约束被追加到 score 后面");
});

add("短结构词召回：wide-angle / worm's-eye / alley / shadows / foreshortened limbs", () => {
  const p = "extreme low-angle shot from floor level looking up, worm's eye perspective, wide-angle lens, bare feet with toes in the close foreground, a young adult woman crouching low over the camera, dark cropped jacket, empty industrial alley, deep shadows, foreshortened limbs, sharp focus on hands and feet";
  const out = simplifyRealSimulationUserPrompt(p);
  for (const term of ["worm's eye perspective", "wide-angle lens", "empty industrial alley", "deep shadows", "foreshortened limbs"]) {
    if (!out.toLowerCase().includes(term)) throw new Error("未召回 " + term);
  }
});

add("角色/发色短 tag 不召回（不把 9BF 真人感拉回动漫）", () => {
  const out = simplifyRealSimulationUserPrompt("solo, short brown hair, empty industrial alley, deep shadows");
  if (out.toLowerCase().includes("short brown hair")) throw new Error("短角色 tag 被召回");
  if (out.toLowerCase().includes("solo")) throw new Error("solo 被召回");
  if (!out.includes("empty industrial alley") || !out.includes("deep shadows")) throw new Error("结构短词未召回");
});

add("现实/半现实简写保留袜子短tag（white lace thighhighs/fishnet pantyhose/garter straps）", () => {
  for (const wear of ["white lace thighhighs", "fishnet pantyhose", "grey thighhighs", "see-through pantyhose", "garter straps"]) {
    const out = simplifyRealSimulationUserPrompt(`masterpiece, 1girl, ${wear}, barefoot, lying on stomach, white background`);
    if (!out.toLowerCase().includes(wear)) throw new Error("袜类短tag被简写丢掉：" + wear + " → " + out);
  }
});

add("真实系特殊镜头+过膝袜：不再强插 exactly two bare feet，而写包脚袜脚", () => {
  const p = "extreme high-angle fisheye close-up, a woman squatting, wearing white lace thighhighs, legs bent, feet on floor";
  const r = applyRealSimulationSafetyGuard(p, "blurry", "ultrareal");
  if (/exactly two bare feet/i.test(r.prompt)) throw new Error("仍强插裸足：" + r.prompt);
  if (!r.prompt.includes("exactly two hosiery-covered feet") || !r.negative.includes("exposed toes")) throw new Error("未改袜脚保护");
});

add("UltraReal 清理 symmetrical composition（该词保留会让单人仰躺变二联画）", () => {
  const out = cleanUltrarealPrompt("overhead bird's-eye view looking straight down, a young adult woman lying on her back, symmetrical composition, sharp focus, @2025 score_8");
  if (/symmetrical composition/i.test(out)) throw new Error("symmetrical composition 未清理");
  if (!out.includes("young adult woman")) throw new Error("正常主体词被误删");
});

let ok = 0;
for (const c of checks) {
  try {
    c.fn();
    console.log("PASS  " + c.name);
    ok += 1;
  } catch (error) {
    console.log("FAIL  " + c.name + "\n      → " + (error && error.message ? error.message : error));
  }
}
console.log(`\n${ok}/${checks.length} 通过`);
if (ok !== checks.length) process.exit(1);
