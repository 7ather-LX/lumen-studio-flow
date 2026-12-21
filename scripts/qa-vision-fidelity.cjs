#!/usr/bin/env node
/**
 * 0.3.57 回归：参考图模式的提示词冲突提醒、通用不锁画风和后处理清洗。
 * 用法：node scripts/qa-vision-fidelity.cjs
 */
const fs = require("node:fs");
const path = require("node:path");

const L = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(L, "app", "renderer", "app.js"), "utf8").replace(/\r\n/g, "\n");
const main = fs.readFileSync(path.join(L, "app", "main.cjs"), "utf8").replace(/\r\n/g, "\n");

function sliceBetween(source, from, to, label) {
  const start = source.indexOf(from);
  if (start < 0) throw new Error(`missing start marker: ${label || from}`);
  const end = source.indexOf(to, start + from.length);
  if (end < 0) throw new Error(`missing end marker: ${label || to}`);
  return source.slice(start, end);
}

const AI_HELPERS = sliceBetween(app, "  const AI_OUTPUT_KEYS = ", "  const AI_SYSTEM_PROMPT = ", "AI helpers");
const SPLIT_TAGS = sliceBetween(app, "  function splitTags(value) {", "  function cleanTagValue(value) {", "splitTags");
const VISION_BLOCK = sliceBetween(app, "  function visionHintWantsNoFinalStyle(hint) {", "  async function applyVisionResult(result, hint) {", "vision fidelity helpers");
const FOOT_GUARD = sliceBetween(main, "const FOOT_CLOSEUP_NEG = ", "function buildWorkflow(", "foot close-up guard");
const api = new Function(`${AI_HELPERS}\n${SPLIT_TAGS}\n${VISION_BLOCK}\nreturn { visionHintWantsNoFinalStyle, visionCaptionConflicts, stripConflictingCaptionSentences, stripStyleForGenericVision, stripUnsupportedVisionFraming, visionSystemRules, visionFootCloseupAnchors };`)();
const mainApi = new Function(`${FOOT_GUARD}\nreturn { applyFootCloseupGuard, FOOT_CLOSEUP_NEG };`)();

const checks = [];
const add = (name, fn) => checks.push({ name, fn });
const assert = (cond, message) => { if (!cond) throw new Error(message); };
const HINT = "角色是《崩坏：星穹铁道》的停云（Tingyun），请保留她的角色设定。请先按参考图写出通用提示词，不要在词里锁定某个最终画风，之后我会切换不同画风。";
const CAPTION = "Anime girl holding a phone. The phone is black. The girl has purple nails. The girl has green eyes. The girl has long brown hair. The ears on the girl are black and white. The tongue of the girl is sticking out. The background is blurry. The girl is wearing a tie. The tie is red and orange.";
const TAGS = "1girl, solo, multiple girls, 2girls, long hair, brown hair, holding, green eyes, heart-shaped pupils, purple nails, tongue out, black footwear, high heels, strappy heels, unworn shoes, soles, toes, licking foot, foot focus";
const makeAi = (prompt, style = "") => JSON.stringify({ character: "tingyun (honkai: star rail)", work: "honkai: star rail", style, artist: "", prompt, negative_prompt: "", notes: "" });

add("明确通用/不锁最终画风的正例均识别", () => {
  for (const h of [HINT, "请写通用提示词，不含最终画风", "不要锁风格，稍后我再选", "请给中性 prompt，画风之后再定"]) assert(api.visionHintWantsNoFinalStyle(h), `应识别：${h}`);
});
add("指定画风或普通角色要求不误判为通用提示词", () => {
  for (const h of ["画精细质感画风", "角色是停云，请保留她的角色设定", "用赛璐珞风格画", "画一个自然日光的场景"]) assert(!api.visionHintWantsNoFinalStyle(h), `不应识别：${h}`);
});
add("caption 把高跟误认成 phone 时产生 object 冲突提醒", () => {
  const got = api.visionCaptionConflicts(CAPTION, TAGS);
  assert(got.length === 1 && got[0].includes("CAPTION_CONFLICT") && got[0].includes("phone") && got[0].includes("high heels"), `未生成提醒：${got.join(" ")}`);
});
add("WD14 有 phone 标签或没有鞋类冲突时不乱报", () => {
  assert(api.visionCaptionConflicts(CAPTION, `${TAGS}, phone, holding phone`).length === 0, "有 phone 标签还报错");
  assert(api.visionCaptionConflicts("A girl holding a black phone.", "1girl, solo, phone").length === 0, "普通手机图误报");
  assert(api.visionCaptionConflicts("A girl with purple nails.", "1girl, purple nails, high heels").length === 0, "无 phone caption 误报");
});
add("已确认冲突的 caption 句子被清理，不再把 phone 当事实展示给用户/LLM", () => {
  const cleaned = api.stripConflictingCaptionSentences(CAPTION);
  assert(!/phone/i.test(cleaned), `仍含 phone：${cleaned}`);
  for (const keep of ["purple nails", "green eyes", "long brown hair", "red and orange"]) assert(cleaned.includes(keep), `误删其它可见描述：${keep}`);
  const allBad = api.stripConflictingCaptionSentences("A girl is holding a phone. The phone is black.");
  assert(!/phone/i.test(allBad) && allBad.includes("冲突"), `全为冲突句时未安全降级：${allBad}`);
  const clean = "A girl with purple nails.";
  assert(api.stripConflictingCaptionSentences(clean) === clean, "无冲突 caption 被改");
  assert(app.includes("const shownCaption = conflicts.length ? stripConflictingCaptionSentences(caption) : caption;") && app.includes("\"【画面描述】\" + shownCaption") && app.includes("caption: shownCaption, rawCaption: caption"), "applyVisionResult 未使用清理后 caption");
});
add("VISION_MODE 最后覆盖默认画风，要求 style空并禁止套路姿势", () => {
  const rules = api.visionSystemRules({ hint: HINT, characterTag: "tingyun (honkai: star rail)" });
  for (const marker of ["VISION_MODE", "style 必须为空字符串", "bold clean lineart", "sitting", "heart-shaped pupils", "purple nails"]) assert(rules.includes(marker), `规则缺 ${marker}`);
  assert(rules.includes("tingyun (honkai: star rail)"), "未带入允许的 canonical");
  assert(rules.includes("优先于上面所有通用默认画风"), "未声明优先级");
});
add("非通用请求的 VISION_MODE 不强制清空用户指定画风", () => {
  const rules = api.visionSystemRules({ hint: "画精细质感画风，角色停云", characterTag: "tingyun (honkai: star rail)" });
  assert(!rules.includes("style 必须为空字符串"), "非通用请求被强制清空画风");
  assert(rules.includes("不要自行补参考没有依据的姿势"), "仍应禁止无依据补姿");
});
add("通用模式后处理清掉 AI 擅自带入的最终画风词", () => {
  const raw = makeAi("masterpiece, best quality, 1girl, solo, tingyun (honkai: star rail), heart-shaped pupils, purple nails, black footwear, tongue out, licking foot, foot focus, anime cel shading, flat colors, bold clean lineart, crisp lineart, 2D animation key visual, film still, anamorphic, detailed background, shallow depth of field, realistic interior", "anime cel shading");
  const data = JSON.parse(api.stripStyleForGenericVision(raw, HINT));
  assert(data.style === "", `style 未清空：${data.style}`);
  for (const keep of ["tingyun (honkai: star rail)", "heart-shaped pupils", "purple nails", "licking foot", "foot focus"]) assert(data.prompt.includes(keep), `误删证据 ${keep}`);
  for (const drop of ["anime cel shading", "flat colors", "bold clean lineart", "crisp lineart", "2D animation key visual", "film still", "anamorphic", "detailed background", "shallow depth of field", "realistic interior"]) assert(!data.prompt.toLowerCase().includes(drop.toLowerCase()), `仍残留 ${drop}`);
});
add("用户明确指定画风时后处理原样保留", () => {
  const raw = makeAi("masterpiece, 1girl, solo, anime cel shading, bold clean lineart, tingyun (honkai: star rail)", "anime cel shading");
  const data = JSON.parse(api.stripStyleForGenericVision(raw, "请用平面赛璐珞画风，角色停云"));
  assert(data.style === "anime cel shading" && data.prompt.includes("bold clean lineart"), "指定画风被误清");
});
add("参考图 AI 自加的冲突机位/姿势被清掉（upper body/from side/sitting），证据里的保留", () => {
  const raw = makeAi("masterpiece, 1girl, solo, tingyun (honkai: star rail), from side, upper body, sitting, leaning back, looking at viewer, implied motion, heart-shaped pupils, tongue out, licking foot, purple nails, barefoot, toe focus");
  const data = JSON.parse(api.stripUnsupportedVisionFraming(raw, { hint: HINT, caption: CAPTION, tags: TAGS }));
  for (const gone of ["from side", "upper body", "sitting", "leaning back", "looking at viewer", "implied motion"]) assert(!data.prompt.toLowerCase().includes(gone), `冲突 tag 未清：${gone}`);
  for (const kept of ["tingyun (honkai: star rail)", "heart-shaped pupils", "tongue out", "licking foot", "purple nails", "barefoot", "toe focus"]) assert(data.prompt.includes(kept), `证据 tag 被误删：${kept}`);
});
add("原始识图证据确实有坐姿/机位时不清，普通非参考模式不动", () => {
  const raw = makeAi("1girl, solo, sitting, from side, upper body, smile");
  const kept = JSON.parse(api.stripUnsupportedVisionFraming(raw, { hint: HINT, caption: "A girl is sitting, side view, upper body portrait.", tags: "1girl, solo, sitting" }));
  assert(kept.prompt.includes("sitting") && kept.prompt.includes("from side") && kept.prompt.includes("upper body"), "证据支持的姿势/机位被误删");
  const untouched = JSON.parse(api.stripUnsupportedVisionFraming(raw, { hint: "请画坐姿，全身", caption: "", tags: "" }));
  assert(untouched.prompt.includes("sitting") && untouched.prompt.includes("upper body"), "非通用/有用户姿势要求时不应过滤");
});
add("参考图脚部特写锚点由 WD14 证据派生，含单脚/五趾/单鞋/紫甲/心形瞳", () => {
  const prompt = "1girl, solo, tingyun (honkai: star rail), heart-shaped pupils, purple nails, black footwear, tongue out, toe focus, barefoot";
  const got = api.visionFootCloseupAnchors({ tags: TAGS }, prompt);
  const expected = "extreme close-up, face and foot close-up, from side, one bare foot raised near her face, sole facing viewer, all five toes visible, toes pointing up, tongue touching the sole of her foot, holding a single black high-heeled shoe in her hand, purple nail polish, heart-shaped pupils, anatomically correct foot with five naturally separated toes";
  assert(got === expected, `锚点不一致：${got}`);
});
add("脚部锚点不污染普通参考/已替换成非脚部主题的提示词", () => {
  assert(api.visionFootCloseupAnchors({ tags: "1girl, fox ears, green eyes, smile, indoors" }, "1girl, solo, tingyun, fox ears, green eyes, smile") === "", "无脚部证据仍加锚点");
  assert(api.visionFootCloseupAnchors({ tags: TAGS }, "1girl, solo, tingyun, fox ears, green eyes, smile") === "", "提示词已无脚部主题仍套旧 context");
  const once = api.visionFootCloseupAnchors({ tags: TAGS }, `1girl, toe focus, tongue out, barefoot, face and foot close-up`);
  assert(once === "", "已有锚点仍重复添加");
});
add("现实/半现实过滤掉 tongue out 后仍凭 tags 证据触发锚点（抓到的真回归）", () => {
  const realComposed = "RAW photograph, tingyun (honkai: star rail), barefoot, purple nails, toe focus, upper body, no shoes";
  const got = api.visionFootCloseupAnchors({ tags: TAGS }, realComposed);
  assert(got.includes("face and foot close-up") && got.includes("holding a single black high-heeled shoe in her hand") && got.includes("purple nail polish") && got.includes("heart-shaped pupils"), `现实系锚点丢失：${got}`);
  assert(api.visionFootCloseupAnchors({ tags: "1girl, solo, toe focus, barefoot" }, realComposed) === "", "没有舌头证据的普通足部提示词误触发");
});
add("main 脚部保护只命中 foot/toe focus + tongue + barefoot 组合", () => {
  const plain = mainApi.applyFootCloseupGuard("1girl, solo, barefoot, standing on the beach", "worst quality");
  assert(plain.prompt === "1girl, solo, barefoot, standing on the beach" && plain.negative === "worst quality", "普通场景被脚部 guard 误伤");
  const hit = mainApi.applyFootCloseupGuard("1girl, toe focus, tongue out, barefoot", "worst quality");
  for (const item of ["one bare foot raised near her face", "sole facing viewer", "all five toes visible", "five naturally separated toes"]) assert(hit.prompt.includes(item), `正向缺 ${item}`);
  for (const item of ["more than five toes on a foot", "polydactyly", "deformed feet", "two soles facing viewer"]) assert(hit.negative.includes(item), `负向缺 ${item}`);
  assert(hit.negative.includes("worst quality") && hit.negative.startsWith("extra toes"), "原始负面丢失或未前置约束");
});
add("main guard 接收已带锚点的参考提示词时不重复正向，只补负向", () => {
  const base = "1girl, toe focus, tongue out, barefoot, extreme close-up, face and foot close-up, all five toes visible";
  const once = mainApi.applyFootCloseupGuard(base, "worst quality");
  assert(once.prompt === base, "重复追加正向锚点");
  const twice = mainApi.applyFootCloseupGuard(once.prompt, once.negative);
  assert(twice.prompt === once.prompt && twice.negative === once.negative, "重复调用不幂等");
});
add("main guard 保留非黑色的通用鞋描述，不把其它配色强行写成黑色", () => {
  const hit = mainApi.applyFootCloseupGuard("1girl, toe focus, tongue out, barefoot, golden heels", "worst quality");
  assert(hit.prompt.includes("holding a single high-heeled shoe in her hand") && !hit.prompt.includes("black high-heeled"), "非黑鞋被误改颜色");
});
add("接线：参考图规则放在通用系统规则末尾，且作答后执行通用画风与冲突构图的清洗", () => {
  assert(app.includes("visionSystemRules(state.visionContext),") && app.includes("processed = stripStyleForGenericVision(processed, state.visionContext.hint);") && app.includes("processed = stripUnsupportedVisionFraming(processed, state.visionContext);"), "sendAiChat 未接 VISION_MODE 或后处理");
});
add("接线：两种 compose 出口都添加视觉脚部锚点，main 在最终提示词上执行保护", () => {
  assert((app.match(/visionFootCloseupAnchors\(state\.visionContext, composed\)/g) || []).length === 2, "compose 出口未全部接锚点");
  assert(main.includes("const footGuard = applyFootCloseupGuard(prompt, negative);"), "buildWorkflow 未调用 guard");
});
add("接线：ensureComfyReady 遇到另一路启动中会等待健康，而不是立即报失败", () => {
  const block = sliceBetween(main, "async function ensureComfyReady(config) {", "async function runWorkflowRaw", "ensureComfyReady");
  assert(block.includes("await startComfy();") && block.includes("if (!status.ok) status = await waitForComfy(config, { timeoutMs: 180000 });"), "未等待已启动中的 ComfyUI");
});

let pass = 0;
for (const item of checks) {
  try { item.fn(); pass += 1; console.log("PASS  " + item.name); }
  catch (error) { console.log("FAIL  " + item.name + "\n      → " + (error?.message || error)); }
}
console.log(`\n${pass}/${checks.length} 通过`);
process.exit(pass === checks.length ? 0 : 1);
