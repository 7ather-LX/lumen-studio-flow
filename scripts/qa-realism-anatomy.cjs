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
const UltrarealTuning = require(path.join(L, "app", "renderer", "ultrareal-tuning.js"));
globalThis.LumenUltrarealTuning = UltrarealTuning;

function sliceBetween(source, from, to) {
  const i = source.indexOf(from);
  if (i < 0) throw new Error("missing start: " + from);
  const j = source.indexOf(to, i);
  if (j < 0) throw new Error("missing end: " + to);
  return source.slice(i, j);
}

const mainHelpers = sliceBetween(main, "const FOOT_COVERING_LEGWEAR_RE", "function buildWorkflow(");
const { applyRealSimulationSafetyGuard, applyRealismFootGuidance, promptRequestsSingleHuman, applyFootCloseupGuard } = new Function("UltrarealTuning", `${mainHelpers}\nreturn { applyRealSimulationSafetyGuard, applyRealismFootGuidance, promptRequestsSingleHuman, applyFootCloseupGuard };`)(UltrarealTuning);

const appHelpers = sliceBetween(app, "  function guardRealSimulationPrompt(text, ageAware = false) {", "  function cleanUltrarealPrompt(text) {");
const cleanHelpers = sliceBetween(app, "  function cleanUltrarealPrompt(text) {", "  function composeFreePrompt(style, options = {}) {");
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

add("真实/半现实只去画风包装，保留角色/服装/表情/构图短tag", () => {
  const raw = "masterpiece, 1girl, solo, 2.5D anime, semi-realistic anime, soft airbrushed shading, glossy skin, cinematic lighting, subtle gradients, tingyun (honkai: star rail), foxian, fox girl, brown hair, medium-length hair, heart-shaped pupils, purple fingernails, light blue collar, red ribbon, holding black hair styling tool, one hand raised, close-up, face focus, vertical composition, slightly from below, looking at viewer, tongue out, licking foot, toes near mouth";
  const out = simplifyRealSimulationUserPrompt(raw);
  for (const keep of ["tingyun (honkai: star rail)", "foxian", "fox girl", "brown hair", "medium-length hair", "heart-shaped pupils", "purple fingernails", "light blue collar", "red ribbon", "holding black hair styling tool", "close-up", "face focus", "vertical composition", "slightly from below", "looking at viewer", "tongue out", "licking foot", "toes near mouth"]) {
    if (!out.toLowerCase().includes(keep.toLowerCase())) throw new Error("内容短 tag 被误删：" + keep + " → " + out);
  }
  for (const gone of ["2.5d", "semi-realistic", "soft airbrushed shading", "glossy skin", "cinematic lighting", "subtle gradients", "masterpiece", "solo"]) {
    if (new RegExp(`(^|,\\s*)${gone.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=,|$)`, "i").test(out)) throw new Error("画风包装未清除：" + gone);
  }
  if (!out.toLowerCase().includes("one woman")) throw new Error("1girl 未转写为 one woman");
});

add("脸部/脚部特写不误改全身，不强塞恰好两臂两腿", () => {
  const p = "1girl, solo, tingyun (honkai: star rail), heart-shaped pupils, tongue out, licking foot, toes near mouth, holding black hair styling tool, one hand raised, close-up, face focus, vertical composition, slightly from below, looking at viewer";
  const r = applyRealSimulationSafetyGuard(p, "blurry", "ultrareal");
  if (/\bfull-body shot\b/i.test(r.prompt)) throw new Error("特写被误改为全身：" + r.prompt);
  if (/exactly two (?:arms|legs|hands|feet)/i.test(r.prompt)) throw new Error("特写被强塞精确肢体数量");
  if (!r.prompt.includes("anatomically correct human anatomy")) throw new Error("缺通用解剖约束");
  if (/feet lifted toward camera|feet in foreground|soles facing camera/.test(r.negative)) throw new Error("特写被塞全身脚底负向");
});

add("脚部特写不抢走用户手持物，不覆盖明确构图，也不凭空添加鞋", () => {
  const p = "1girl, solo, tingyun (honkai: star rail), heart-shaped pupils, purple fingernails, tongue out, licking foot, toes near mouth, holding black hair styling tool, one hand raised, close-up, face focus, vertical composition, slightly from below, looking at viewer";
  const r = applyFootCloseupGuard(p, "worst quality", "ultrareal");
  if (/\b(?:high-heeled shoe|from side|sole facing viewer)\b/i.test(r.prompt)) throw new Error("覆盖用户构图/凭空添加鞋：" + r.prompt);
  if (!r.prompt.includes("holding black hair styling tool")) throw new Error("原手持物丢失");
  if (!r.prompt.includes("anatomically correct foot with five naturally separated toes")) throw new Error("缺脚趾解剖锚点");
  const simple = applyFootCloseupGuard("1girl, toe focus, tongue out, barefoot", "worst quality", "ultrareal");
  if (!simple.prompt.includes("one bare foot raised near her face") || /high-heeled shoe/i.test(simple.prompt)) throw new Error("无构图基础提示的词未得到版面锚点，或凭空添鞋");
  const heels = applyFootCloseupGuard("1girl, toe focus, tongue out, barefoot, golden heels", "worst quality", "ultrareal");
  if (!heels.prompt.includes("holding a single high-heeled shoe in her hand") || heels.prompt.includes("black high-heeled")) throw new Error("有鞋证据时未保留通用高跟锚点/误写黑色");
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

add("真实系默认参数：真实/半真实/插件现实 CFG 4.5→6（手动微调仍由用户控制）", () => {
  for (const style of ["real-simulation", "semi-real-simulation", "ultrareal"]) {
    const m = new RegExp(`"${style}":\\{"steps":30,"cfg":6,"denoise":[0-9.]+\\}`).exec(app);
    if (!m) throw new Error("style cfg 未升到6：" + style);
  }
  if (!app.includes('if ($("#cfg")) { $("#cfg").value = String(autoParams.cfg);')) throw new Error("applyStyle未把新CFG写入控件");
});

add("真实系单人识别：one woman/alone/one adult person均视作单人，two women不算", () => {
  for (const p of ["one woman, alone", "one adult woman, only one woman in frame", "single woman, a portrait", "1girl, solo", "solo female"]) if (!promptRequestsSingleHuman(p)) throw new Error("应识别单人：" + p);
  for (const p of ["two women, sitting together", "multiple girls, crowd", "one of two women", "a group of women"]) if (promptRequestsSingleHuman(p)) throw new Error("不应识别单人：" + p);
});

add("真实/半现实简写保留 one woman/alone，主进程可恢复反群像负向；真实系两位候选文案分工正确", () => {
  const simple = simplifyRealSimulationUserPrompt("masterpiece, 1girl, solo, one woman, alone, long hair, white thighhighs, barefoot, looking at viewer");
  for (const key of ["one woman", "alone", "white thighhighs"]) if (!simple.toLowerCase().includes(key)) throw new Error("简写漏关键主体词：" + simple);
  for (const style of ["real-simulation", "ultrareal"]) {
    const p = "one adult woman, alone, white lace thighhighs, barefoot, soles facing viewer";
    const r = applyRealismFootGuidance(p, "blurry", style);
    if (!r.prompt.includes("Realistic human foot anatomy.") || !r.prompt.includes("Each foot has exactly five individually shaped toes")) throw new Error(style + "缺自然语言脚趾结构锚点");
    if (!r.negative.startsWith("(fused toes:1.5)") || !r.negative.includes("(third foot:1.45)")) throw new Error(style + "缺加强脚趾负向");
    const again = applyRealismFootGuidance(r.prompt, r.negative, style);
    if (again.prompt !== r.prompt || again.negative !== r.negative) throw new Error(style + "重复调用不幂等");
  }
  const s = applyRealismFootGuidance("one adult woman, white lace thighhighs, barefoot, soles facing viewer", "blurry", "semi-real-simulation");
  if (!s.prompt.includes("(five visible toes on both feet:1.4)") || s.prompt.includes("Realistic human foot anatomy.")) throw new Error("半现实应使用短加权而不是长句");
  if (!s.negative.startsWith("(fused toes:1.6)")) throw new Error("半现实缺加权脚趾负向");
  const plain = applyRealismFootGuidance("one adult woman, black sweater, portrait", "blurry", "ultrareal");
  if (plain.prompt !== "one adult woman, black sweater, portrait" || plain.negative !== "blurry") throw new Error("普通不计脚部的人像被注入足部锚点");
  const tailGuard = main.indexOf("const realismSingle = !multiRequested && promptRequestsSingleHuman(prompt);");
  const tailCall = main.indexOf('const realismGuide = applyRealismFootGuidance(prompt, negative, String(payload.style || ""), realismSingle, { skipFootShowcase: suppressFootShowcase, skipSubjectAnchor: realisticMinimal });');
  const footGuardAt = main.indexOf("const footGuard = applyFootCloseupGuard(prompt, negative, styleId);");
  const styleAppendAt = main.indexOf("if (missing.length) prompt = prompt + \", \" + missing.join(\", \");");
  if (!(tailGuard > 0 && tailCall > tailGuard && footGuardAt > styleAppendAt && tailCall > footGuardAt)) throw new Error("真实系最终锚点必须在样例/去重/footGuard之后注入");
  // 最终尾部顺序与成功候选一致：正向 single sentence → foot anatomy；负向 foot neg → single neg → base neg。
  const single = applyRealismFootGuidance("one adult woman, alone, white thighhighs, barefoot, soles facing viewer", "base neg", "ultrareal", true);
  if (!single.prompt.endsWith("solo female, Realistic human foot anatomy. Both feet are fully covered by their own separate stockings. Each foot has exactly five individually shaped toes inside the hosiery: one large big toe followed by four progressively smaller toes, with visible toe separations, natural toe pads, a normal heel and a natural arch. There are exactly two feet and two legs in the image, both attached to the same woman.")) throw new Error("真实系单句/足部自然句顺序错误");
  const negOk = single.negative.startsWith("(fused toes:1.5)") && single.negative.indexOf("(two women:1.45)") > 0 && single.negative.indexOf("(two women:1.45)") < single.negative.indexOf("base neg") && single.negative.endsWith("base neg") && single.negative.includes("(third foot:1.45)") && single.negative.includes("(hand-foot:1.2), (two women:1.45)");
  if (!negOk) throw new Error("真实系负向未按足部→单人→原负向前置：" + JSON.stringify({ start: single.negative.slice(0, 30), third: single.negative.includes("(third foot:1.45)"), boundary: single.negative.indexOf("(hand-foot:1.2), (two women:1.45)"), end: single.negative.slice(-30) }));
  const singleAgain = applyRealismFootGuidance(single.prompt, single.negative, "ultrareal", true);
  if (singleAgain.prompt !== single.prompt || singleAgain.negative !== single.negative) throw new Error("真实系单句+足部组合不幂等");
  const semiSingle = applyRealismFootGuidance("one adult woman, alone, white thighhighs, barefoot, soles facing viewer", "base neg", "semi-real-simulation", true);
  if (!semiSingle.prompt.includes("solo female, (five distinct toes on each foot:1.45)") || !semiSingle.negative.startsWith("(fused toes:1.6)") || semiSingle.negative.indexOf("(two women:1.45)") < 0 || semiSingle.negative.indexOf("(two women:1.45)") > semiSingle.negative.indexOf("base neg")) throw new Error("半现实单人/短权重顺序错误：" + JSON.stringify({ promptTail: semiSingle.prompt.slice(-230), negHead: semiSingle.negative.slice(0, 80), negTail: semiSingle.negative.slice(-80) }));
  const oldStyle = applyRealismFootGuidance("1girl, solo, white thighhighs, barefoot", "base neg", "fine-texture", true);
  if (oldStyle.prompt !== "1girl, solo, white thighhighs, barefoot" || oldStyle.negative !== "base neg") throw new Error("非真实系不应注入真实系尾部规则");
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
