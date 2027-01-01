#!/usr/bin/env node
/**
 * 丝袜/袜类语义回归：barefoot 与包脚袜类冲突、异色/异类袜、真实画风与UI设置。
 * 用法：node scripts/qa-legwear.cjs
 */
const fs = require("node:fs");
const path = require("node:path");
const L = path.resolve(__dirname, "..");
const main = fs.readFileSync(path.join(L, "app", "main.cjs"), "utf8").replace(/\r\n/g, "\n");
const renderer = fs.readFileSync(path.join(L, "app", "renderer", "app.js"), "utf8").replace(/\r\n/g, "\n");
const nsfw = JSON.parse(fs.readFileSync(path.join(L, "app", "renderer", "nsfw-tags.json"), "utf8"));
function sliceBetween(source, from, to, label) {
  const i = source.indexOf(from);
  const j = source.indexOf(to, i + from.length);
  if (i < 0 || j < 0) throw new Error(`missing block ${label || from}`);
  return source.slice(i, j);
}
const mainCode = sliceBetween(main, "const FOOT_COVERING_LEGWEAR_RE", "function applyFootCloseupGuard(", "main legwear");
const mainApi = new Function(`${mainCode}\nreturn { normalizeFootwearLegwearConflict, footCoveringLegwearPieces, applyRealSimulationSafetyGuard, applyDigitAnatomyGuidance };`)();
const rendererCode = sliceBetween(renderer, "  function hasMultiPersonSubject(text) {", "  function translateChinesePrompt(", "renderer multi helper")
  + "\n" + sliceBetween(renderer, "const FOOT_COVERING_LEGWEAR_RE", "function guardRealSimulationPrompt(", "renderer legwear");
const rendererApi = new Function(`${rendererCode}\nreturn { normalizeFootwearInPrompt };`)();
const splitCode = sliceBetween(renderer, "  function splitPastedPromptSections(text) {", "  function characterCandidates(idea) {", "paste wrapper split");
const splitPaste = new Function(`${splitCode}\nreturn splitPastedPromptSections;`)();
const checks = [];
const add = (name, fn) => checks.push({ name, fn });
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const bare = /\bbarefoot(?:ed)?\b|\bbare[ -](?:feet|foot|toes?)\b/i;

add("用户原文关键冲突：white lace thighhighs + barefoot → no shoes，袜子保留，负向no shoes去除", () => {
  const p = "masterpiece, 1girl, white lace thighhighs, garter straps, barefoot, lying on stomach, one leg raised, white background";
  const r = mainApi.normalizeFootwearLegwearConflict(p, "worst quality, no shoes, blurry, blue hair");
  assert(!bare.test(r.prompt) && !/裸足|赤脚|光脚/.test(r.prompt), `仍保留裸足词：${r.prompt}`);
  assert(r.prompt.includes("white lace thighhighs") && r.prompt.includes("no shoes"), `未保留袜类/补no shoes：${r.prompt}`);
  assert(r.prompt.includes("hosiery covering both feet and toes") && r.prompt.includes("stocking-covered feet"), "缺包脚袜锚点");
  assert(!/(^|,\s*)no shoes(,|$)/i.test(r.negative) && r.negative.includes("worst quality") && r.negative.includes("blue hair"), `负向清理不当：${r.negative}`);
  const pre = "1girl, white thighhighs, no shoes, hosiery covering both feet and toes";
  const r2 = mainApi.normalizeFootwearLegwearConflict(pre, "blurry, no shoes, blue hair");
  assert(r2.prompt === pre, "渲染器已归一的no shoes不应再被改坏");
  assert(!/(^|,\s*)no shoes(,|$)/i.test(r2.negative) && r2.negative.includes("blue hair"), "已归一no shoes时未清掉负向冲突no shoes");
});

add("黑丝/白丝/灰丝/肉色/渔网/蕾丝/透肉/条纹及彩色过膝袜与连裤袜全部走同一规则", () => {
  const terms = ["black pantyhose", "white thighhighs", "grey pantyhose", "grey thighhighs", "brown pantyhose", "see-through pantyhose", "fishnet pantyhose", "fishnet thighhighs", "lace-trimmed thighhighs", "lace pantyhose", "see-through thighhighs", "striped pantyhose", "striped thighhighs", "red pantyhose", "blue pantyhose", "purple pantyhose", "pink pantyhose", "multicolored pantyhose", "two-tone pantyhose", "black thighhighs", "white pantyhose", "stockings", "tights", "socks", "white_thighhighs"];
  for (const t of terms) {
    const p = `masterpiece, 1girl, ${t}, barefoot, full body`;
    const r = mainApi.normalizeFootwearLegwearConflict(p, "blurry");
    assert(!bare.test(r.prompt) && r.prompt.includes("no shoes") && r.prompt.includes(t), `${t} 未修复：${r.prompt}`);
    assert(r.prompt.includes("hosiery covering both feet") && r.negative.includes("barefoot"), `${t} 缺包脚约束/负向：${r.prompt} || ${r.negative}`);
  }
});

add("裸足/普通袜类单用不误改；toeless/footless/未穿/已脱袜保留原意", () => {
  for (const p of ["1girl, solo, barefoot, sitting on bed", "1girl, solo, white thighhighs, standing", "1girl, solo, black pantyhose, from below"]) {
    const n = "worst quality, no shoes";
    const r = mainApi.normalizeFootwearLegwearConflict(p, n);
    assert(r.prompt === p && r.negative === n, `不应改：${p} → ${r.prompt}`);
  }
  for (const p of ["1girl, toeless thighhighs, barefoot, sitting", "1girl, footless tights, barefoot, standing", "1girl, barefoot, unworn white thighhighs on bed", "1girl, barefoot, black open-toed stockings"]) {
    const r = mainApi.normalizeFootwearLegwearConflict(p, "blurry");
    assert(r.prompt === p, `例外被误伤：${p} → ${r.prompt}`);
  }
});

add("bare feet/bare toes及中文裸足也能与袜类冲突归一，barefooted 不残留", () => {
  const r = mainApi.normalizeFootwearLegwearConflict("1girl, barefooted, grey thighhighs, bare feet resting on floor, 肉色丝袜, 裸足", "blurry, no shoes");
  assert(!/barefoot|bare feet|裸足|赤脚|光脚/i.test(r.prompt), `残留裸足：${r.prompt}`);
  assert(r.prompt.includes("no shoes") && r.prompt.includes("不穿鞋") && r.prompt.includes("hosiery-covered feet"), `未对应替换：${r.prompt}`);
  assert(r.prompt.includes("grey thighhighs") && r.prompt.includes("肉色丝袜"), "袜类原文被误删");
  assert(!/(^|,\s*)no shoes(,|$)/i.test(r.negative), "负向no shoes未移除");
});

add("rendering预览管线同样归一：不再先显示 barefoot+thighhighs 冲突", () => {
  const p = "masterpiece, 1girl, white lace thighhighs, barefoot, lying on stomach";
  const r = rendererApi.normalizeFootwearInPrompt(p);
  assert(!bare.test(r) && r.includes("white lace thighhighs") && r.includes("no shoes") && r.includes("hosiery covering both feet"), `渲染归一失败：${r}`);
  assert(renderer.includes("composed = normalizeFootwearInPrompt(composed);") && (renderer.match(/composed = normalizeFootwearInPrompt\(composed\)/g) || []).length === 2, "Free/Anima两个compose出口未全接袜类归一");
});

add("现实模拟特殊镜头安全保护不再强插 bare feet，改包脚袜脚；普通裸足路径保持", () => {
  const p = "extreme high-angle fisheye close-up, a young adult woman squatting, wearing white thighhighs, legs bent, feet on floor";
  const covered = mainApi.applyRealSimulationSafetyGuard(p, "blurry", "ultrareal");
  assert(!/exactly two bare feet/i.test(covered.prompt), `仍强插裸足：${covered.prompt}`);
  assert(covered.prompt.includes("exactly two hosiery-covered feet") && covered.prompt.includes("toes enclosed by the stockings"), `缺包脚脚部锚点：${covered.prompt}`);
  assert(/barefoot, bare feet, bare toes/.test(covered.negative), "缺反向裸足抑制");
  const bareP = "extreme high-angle fisheye close-up, a young adult woman squatting, bare feet planted on the floor";
  const bareN = mainApi.applyRealSimulationSafetyGuard(bareP, "blurry", "ultrareal");
  assert(bareN.prompt.includes("exactly two bare feet resting flat"), "普通真实裸足场景误改");
});

add("真实/半现实保留角色、服装与袜子短tag，只清除画风包装", () => {
  const gs = renderer.indexOf("  function guardRealSimulationPrompt(text, ageAware = false) {");
const fe = renderer.indexOf("  function composeFreePrompt(style, options = {}) {", gs);
  assert(gs >= 0 && fe > gs, "真实系短tag清理函数缺失");
  const realFns = new Function(`${renderer.slice(gs, fe)}\nreturn { guardRealSimulationPrompt, simplifyRealSimulationUserPrompt, cleanUltrarealPrompt, withUltrarealTrigger };`)();
  const out = realFns.simplifyRealSimulationUserPrompt("masterpiece, 1girl, white lace thighhighs, red ribbon, light blue collar, barefoot, 2.5D anime, glossy skin, lying on stomach, white background");
  for (const keep of ["white lace thighhighs", "red ribbon", "light blue collar", "barefoot", "one woman", "lying on stomach", "white background"]) assert(out.toLowerCase().includes(keep), `短tag被误删：${keep} → ${out}`);
  for (const gone of ["masterpiece", "2.5D anime", "glossy skin"]) assert(!new RegExp(`(^|,\\s*)${gone}(?=,|$)`, "i").test(out), `画风包装未清除：${gone} → ${out}`);
});

add("NSFW服装栏已添加异色/异类袜选项，标签不重复且原选项保留", () => {
  const g = nsfw.groups.find((x) => x.name === "服装");
  assert(g && Array.isArray(g.items), "找不到NSFW服装组");
  const need = ["白色连裤袜", "灰色连裤袜", "灰色过膝袜", "肉色丝袜", "渔网袜", "渔网过膝袜", "白色蕾丝过膝袜", "蕾丝连裤袜", "透肉连裤袜", "条纹连裤袜", "彩色连裤袜", "红色丝袜", "蓝色丝袜", "紫色丝袜", "粉色丝袜", "绿色丝袜", "黄色丝袜", "橙色丝袜", "棕色丝袜"];
  const labels = g.items.map((x) => x.zh); const tags = g.items.map((x) => x.tag.toLowerCase());
  for (const n of need) assert(labels.includes(n), `UI缺选项：${n}`);
  for (const t of ["black pantyhose", "white thighhighs", "pantyhose", "garter belt, thighhighs", "brown pantyhose, see-through pantyhose", "fishnet pantyhose", "grey thighhighs"]) assert(tags.includes(t), `UI缺tag：${t}`);
  for (const old of ["丝袜", "黑丝", "白丝", "过膝袜", "吊带袜"]) assert(labels.includes(old), `误删旧选项：${old}`);
  assert(new Set(tags).size === tags.length, "服装items存在重复tag值，会让点击状态异常");
});

add("中文袜类扩展映射覆盖灰/肉色/渔网/蕾丝/透肉/条纹/彩色，不误伤粉丝", () => {
  for (const needle of ["灰色丝袜", "灰色过膝袜", "肉色丝袜", "渔网袜", "渔网过膝袜", "白色蕾丝过膝袜", "蕾丝连裤袜", "透肉丝袜", "条纹丝袜", "彩色丝袜", "红色丝袜", "粉色丝袜"]) assert(renderer.includes(needle), `缺少中文映射：${needle}`);
  assert(!renderer.includes("/粉色丝袜|粉丝|pink pantyhose/"), "粉丝误匹配仍在");
});

add("粘贴 PROMPT/NEGATIVE 包装在UI层可拆成两栏，负向不再被静默丢弃", () => {
  const p = splitPaste("masterpiece, PROMPT: 1girl, white lace thighhighs, barefoot. NEGATIVE: worst quality, no shoes, blue hair");
  assert(!/PROMPT\s*:|NEGATIVE\s*:/.test(p.positive) && p.positive.includes("white lace thighhighs") && p.positive.includes("barefoot"), `正向拆错：${p.positive}`);
  assert(p.negative === "worst quality, no shoes, blue hair", `负向拆错：${p.negative}`);
  assert(renderer.includes('addEventListener("paste", (event) => {') && renderer.includes("splitPastedPromptSections(text)") && renderer.includes('$("#negative").value = sections.negative'), "UI粘贴接线缺失");
});

add("高难足底袜场景：加权脚趾结构正负锚点，双足异袜关系不写死成白黑", () => {
  const toe = mainApi.applyDigitAnatomyGuidance("1girl, left leg white lace thighhighs, right leg black fishnet pantyhose, mismatched legwear, barefoot, lying on bed, soles facing viewer, both feet toward camera", "worst quality, no shoes");
  for (const key of ["five distinct toes on each foot", "(five toes on each foot:1.3)", "hosiery tightly wrapped around each toe", "asymmetric hosiery on the two legs", "one leg wearing a white lace thighhigh"]) assert(toe.prompt.includes(key), "缺脚趾/异袜正向锚点：" + key);
  for (const key of ["(extra toes:1.35)", "(missing toes:1.35)", "(fused toes:1.35)", "(mitten feet:1.25)", "(matching legwear:1.25)", "(fishnet pattern on both legs:1.2)"]) assert(toe.negative.includes(key), "缺加权脚趾/异袜负向：" + key);
  assert(toe.negative.indexOf("(extra toes:1.35)") < toe.negative.indexOf("worst quality"), "脚趾负向未前置于关键位置");
  const generic = mainApi.applyDigitAnatomyGuidance("1girl, red thighhighs on one leg and grey pantyhose on the other leg, mismatched legwear, feet, soles facing viewer", "blurry");
  assert(generic.prompt.includes("one leg wearing one stocking and the other leg wearing a different stocking"), "非白黑异袜未用通用关系锚点");
  assert(!generic.prompt.includes("white lace thighhigh") && !generic.prompt.includes("black fishnet"), `非白黑异袜被写死白黑：${generic.prompt}`);
});

add("手指与脚趾锚点按证据启用：裸足不写袜包脚趾，普通无手场景不塞手部，手臂/手部提示才加强", () => {
  const bare = mainApi.applyDigitAnatomyGuidance("1girl, barefoot, standing on wooden floor, toes visible", "blurry");
  assert(bare.prompt.includes("five distinct toes on each foot") && bare.prompt.includes("(detailed toes:1.3)") && bare.negative.includes("(extra toes:1.35)"), "裸足场景缺脚趾结构锚点");
  assert(!bare.prompt.includes("hosiery tightly wrapped around each toe"), "裸足误加袜包脚趾");
  const plain = mainApi.applyDigitAnatomyGuidance("1girl, solo, long pink hair, standing in bedroom, smiling", "blurry");
  assert(plain.prompt === "1girl, solo, long pink hair, standing in bedroom, smiling" && plain.negative === "blurry", "无手无脚提示词被塞解剖锚点");
  for (const handPrompt of ["1girl, both hands raised in front of chest, palms facing viewer, fingers spread wide, detailed hands", "1girl, hand on cheek, looking at viewer", "1girl, holding a porcelain teacup with both hands"]) {
    const hand = mainApi.applyDigitAnatomyGuidance(handPrompt, "blurry");
    for (const key of ["five distinct fingers on each visible hand", "(five fingers on each hand:1.25)", "(extra fingers:1.35)", "(missing fingers:1.35)", "(fused fingers:1.35)", "(extra thumbs:1.2)"]) assert(hand.prompt.includes(key) || hand.negative.includes(key), "手部场景缺 " + key);
    assert(hand.negative.indexOf("(extra fingers:1.35)") === 0, "手部加权负向未前置");
  }
  const once = mainApi.applyDigitAnatomyGuidance("1girl, barefoot, soles facing viewer, fingers spread", "blurry");
  const twice = mainApi.applyDigitAnatomyGuidance(once.prompt, once.negative);
  assert(twice.prompt === once.prompt && twice.negative === once.negative, "重复调用解剖锚点不幂等");
});

(async () => {
  let pass = 0;
  for (const item of checks) {
    try { await item.fn(); pass += 1; console.log("PASS  " + item.name); }
    catch (error) { console.log("FAIL  " + item.name + "\n      → " + (error?.message || error)); }
  }
  console.log(`\n${pass}/${checks.length} 通过`);
  process.exit(pass === checks.length ? 0 : 1);
})();
