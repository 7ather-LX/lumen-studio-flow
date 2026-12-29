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
const VISION_BLOCK = sliceBetween(app, "  function visionPeopleFromTags(tagsText) {", "  async function applyVisionResult(result, hint) {", "vision fidelity helpers");
const FOOT_GUARD = sliceBetween(main, "const FOOT_CLOSEUP_NEG = ", "function buildWorkflow(", "foot close-up guard");
const api = new Function(`${AI_HELPERS}\n${SPLIT_TAGS}\n${VISION_BLOCK}\nreturn { visionHintWantsNoFinalStyle, visionCaptionConflicts, stripConflictingCaptionSentences, stripStyleForGenericVision, stripUnsupportedVisionFraming, visionSystemRules, visionFootCloseupAnchors, visionPovAnchors, visionPovObjectRoles, normalizeConflictingVisionCounts, aiNormalizeDataObject };`)();
const mainApi = new Function(`${FOOT_GUARD}\nreturn { applyFootCloseupGuard, FOOT_CLOSEUP_NEG };`)();

const checks = [];
const add = (name, fn) => checks.push({ name, fn });
const assert = (cond, message) => { if (!cond) throw new Error(message); };
const HINT = "角色是《崩坏：星穹铁道》的停云（Tingyun），请保留她的角色设定。请先按参考图写出通用提示词，不要在词里锁定某个最终画风，之后我会切换不同画风。";
const CAPTION = "Anime girl holding a phone. The phone is black. The girl has purple nails. The girl has green eyes. The girl has long brown hair. The ears on the girl are black and white. The tongue of the girl is sticking out. The background is blurry. The girl is wearing a tie. The tie is red and orange.";
const TAGS = "1girl, solo, multiple girls, 2girls, long hair, brown hair, holding, green eyes, heart-shaped pupils, purple nails, tongue out, black footwear, high heels, strappy heels, unworn shoes, soles, toes, licking foot, foot focus";
const CAKE_CAPTION = "A cartoon image of a girl in a white dress laying on a bed. There is a white cake in front of the girl on the bed. There are candles on top of the cake.";
const CAKE_TAGS = "1girl, 1boy, 1other, lying, on back, bed, pink hair, blue hair, long hair, blush, open mouth, holding, underwear, panties, sweat, barefoot, solo focus, two-tone hair, drill hair, hairband, ahoge, speech bubble, pillow, pov, pov hands, indoors, on side, holding food, phone, smartphone, holding phone, looking at phone, wide-eyed, surprised, happy birthday, birthday cake, cake, candles, strawberry, fruit, blanket, bed sheet, doorway, open door, door, tissue, used tissue, trembling, !?, spoken interrobang";
const CAKE_HINT = "请先按参考图写出通用提示词，尽量不要锁定最终画风，保留原图的视角、人物关系、动作、构图和场景；没有指定角色名时 character 留空。之后我会选择相近画风生成。";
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
add("新难题：caption 把被单写成白裙、把前景蛋糕写上床上时都产生冲突提醒", () => {
  const got = api.visionCaptionConflicts(CAKE_CAPTION, CAKE_TAGS);
  assert(got.length === 2, `应有2条冲突，实际 ${got.length}: ${got.join(" | ")}`);
  assert(got.some((x) => x.includes("white dress") && x.includes("blanket") && x.includes("不得写 white dress")), "未提醒白裙误读");
  assert(got.some((x) => x.includes("蛋糕") && x.includes("第一人称前景")), "未提醒蛋糕前景归属");
  assert(api.visionCaptionConflicts("A girl in a white dress on a bed.", "1girl, white dress, bed, bed sheet, panties").length === 0, "WD14真有white dress时误报");
});
add("已确认冲突的 caption 句子被清理，不再把 phone 当事实展示给用户/LLM", () => {
  const cleaned = api.stripConflictingCaptionSentences(CAPTION);
  assert(!/phone/i.test(cleaned), `仍含 phone：${cleaned}`);
  for (const keep of ["purple nails", "green eyes", "long brown hair", "red and orange"]) assert(cleaned.includes(keep), `误删其它可见描述：${keep}`);
  const allBad = api.stripConflictingCaptionSentences("A girl is holding a phone. The phone is black.");
  assert(!/phone/i.test(allBad) && allBad.includes("冲突"), `全为冲突句时未安全降级：${allBad}`);
  const clean = "A girl with purple nails.";
  assert(api.stripConflictingCaptionSentences(clean) === clean, "无冲突 caption 被改");
  assert(app.includes("const shownCaption = conflicts.length ? stripConflictingCaptionSentences(caption, conflicts) : caption;") && app.includes("\"【画面描述】\" + shownCaption") && app.includes("caption: shownCaption, rawCaption: caption"), "applyVisionResult 未使用清理后 caption");
});
add("新难题：白被单/前景蛋糕 caption 被改正，其它可见描述不丢", () => {
  const conflicts = api.visionCaptionConflicts(CAKE_CAPTION, CAKE_TAGS);
  const cleaned = api.stripConflictingCaptionSentences(CAKE_CAPTION, conflicts);
  assert(cleaned.includes("under a white blanket"), `未纠正白裙误读：${cleaned}`);
  assert(!/white dress/i.test(cleaned) && !/in front of the girl on the bed/i.test(cleaned), `仍保留错误定位：${cleaned}`);
  assert(cleaned.includes("A white cake is held in the foreground by the viewer.") && cleaned.includes("There are candles on top of the cake."), `蛋糕/蜡烛描述丢失：${cleaned}`);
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
add("WD14 同时给 on back/on side 时后处理只留 on side，不再输出互斥躺姿", () => {
  const raw = makeAi("1girl, lying, on back, on side, blanket, pink hair");
  const data = JSON.parse(api.stripUnsupportedVisionFraming(raw, { hint: CAKE_HINT, caption: "lying on bed", tags: CAKE_TAGS }));
  assert(data.prompt.includes("on side") && data.prompt.includes("lying") && !data.prompt.includes("on back"), `姿势冲突未消：${data.prompt}`);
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
add("POV 关系锚点：前景蛋糕属于观看者，手机属于床上的女孩，不再只靠裸标签猜主语", () => {
  const base = "1girl, solo, pov, pov hands, lucky, cake, birthday cake, candles, strawberry, phone, smartphone, holding phone, looking at phone, door, doorway, open door, speech bubble, !?";
  const got = api.visionPovAnchors({ tags: CAKE_TAGS }, base);
  for (const m of ["pov hands holding a birthday cake in the foreground", "birthday cake held toward viewer", "lit birthday candles", "strawberries on the cake", "the girl on the bed holding a smartphone in the background, looking at phone", "view through an open doorway", "surprised speech bubble"]) assert(got.includes(m), `POV锚点缺 ${m}：${got}`);
  assert(api.visionPovAnchors({ tags: CAKE_TAGS }, "1girl, solo, cake on bed") === "", "提示词已无pov仍套旧context");
  assert(api.visionPovAnchors({ tags: CAKE_TAGS }, `${base}, pov hands holding a birthday cake in the foreground`) !== "", "应仍能补充缺失的手机归属等锚点");
});
add("POV 锚点不误伤普通参考图，也不把观看者手机强行归给女孩", () => {
  assert(api.visionPovAnchors({ tags: TAGS }, "tingyun, 1girl, solo") === "", "非POV参考被套POV锚点");
  const noFood = "1girl, solo, pov, pov hands, phone, smartphone, holding phone, looking at phone";
  assert(api.visionPovAnchors({ tags: "1girl, solo, pov, pov hands, phone, holding phone, looking at phone" }, noFood) === "", "没有独立前景持物时不应乱归手机");
});
add("泛化：普通对桌POV不注入蛋糕专属提示，蛋糕关系只在真实蛋糕证据时启用", () => {
  const eTags = "1girl, solo focus, multiple boys, 2boys, indoor, restaurant, table, food, drink, phone, pov, pov hands";
  const roles = api.visionPovObjectRoles({ tags: eTags });
  assert(roles.isPov && !roles.foregroundCake && !roles.subjectPhone, `非蛋糕POV角色误判：${JSON.stringify(roles)}`);
  const rules = api.visionSystemRules({ hint: CAKE_HINT, characterTag: "", tags: eTags });
  assert(rules.includes("POV 角色-道具归属") && rules.includes("不要为任何 POV 都套同一个道具"), "缺少通用POV归属规则");
  assert(!rules.includes("birthday cake") && !rules.includes("前景蛋糕") && !rules.includes("生日蛋糕"), `普通POV仍被塞蛋糕专属指令：${rules}`);
  const cakeRoles = api.visionPovObjectRoles({ tags: CAKE_TAGS });
  assert(cakeRoles.foregroundCake && cakeRoles.subjectPhone, "真实蛋糕POV关系未启用");
});
add("泛化：多人数字冲突时不保留助手擅自选定的精确数字，改为有证据的泛化人数词", () => {
  const ctx = { hint: CAKE_HINT, tags: "3girls, 4girls, multiple girls, multiple boys, people, blue hair, white hair, city, market stall" };
  const raw = makeAi("masterpiece, 3girls, multiple girls, looking at viewer, blue hair, white hair, city, market stall, smile");
  const data = JSON.parse(api.normalizeConflictingVisionCounts(raw, ctx));
  assert(!/\b3girls\b/.test(data.prompt), `仍保留不可靠精确人数：${data.prompt}`);
  for (const need of ["multiple girls", "multiple boys", "people", "blue hair", "city", "market stall"]) assert(data.prompt.includes(need), `泛化人数/证据被误删 ${need}: ${data.prompt}`);
  assert(data.notes.includes("人数标签互相冲突"), "未记录人数校正");
  const longRaw = makeAi("masterpiece, 3girls, " + Array.from({ length: 74 }, (_, i) => `detail ${i}`).join(", "));
  const normalized = api.aiNormalizeDataObject(JSON.parse(api.normalizeConflictingVisionCounts(longRaw, ctx)));
  assert(!/\b3girls\b/.test(normalized.prompt) && normalized.prompt.includes("multiple boys") && normalized.prompt.includes("people"), `泛化人数词插在末尾时被76截断：${normalized.prompt}`);
  const singleConflict = makeAi("masterpiece, 1girl, solo, tingyun (honkai: star rail), purple nails");
  const ctxOld = { hint: CAKE_HINT, tags: "1girl, solo, multiple girls, 2girls, purple nails" };
  assert(api.normalizeConflictingVisionCounts(singleConflict, ctxOld) === singleConflict, "旧停云单人主体/脚部保护被人数校正误伤");
  const normal = makeAi("masterpiece, 1girl, solo, blue hair");
  assert(api.normalizeConflictingVisionCounts(normal, { hint: CAKE_HINT, tags: "1girl, solo, blue hair" }) === normal, "普通单人提示词被误改");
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
add("接线：两种 compose 出口都追加POV关系锚点，系统规则含POV分工且不再截48标签", () => {
  assert((app.match(/visionPovAnchors\(state\.visionContext, composed\)/g) || []).length === 2, "compose 出口未全部接POV锚点");
  const rules = api.visionSystemRules({ hint: CAKE_HINT, characterTag: "" });
  const cakeRules = api.visionSystemRules({ hint: CAKE_HINT, characterTag: "", tags: CAKE_TAGS });
  assert(cakeRules.includes("POV 角色-道具归属") && cakeRules.includes("girl on bed holding phone in background"), "VISION_MODE缺蛋糕POV归属规则");
  assert(app.includes("const tags = [...structural, ...rest].slice(0, 256).join(\", \");") && !app.includes("const tags = [...structural, ...rest].slice(0, 48).join(\", \");"), "标签预算仍为旧48截断");
  assert((app.match(/normalizeConflictingVisionCounts\(processed, state\.visionContext\)/g) || []).length === 1, "人数冲突校正未接入作答后处理");
});
add("接线：两种 compose 出口都添加视觉脚部锚点，main 在最终提示词上执行保护", () => {
  assert((app.match(/visionFootCloseupAnchors\(state\.visionContext, composed\)/g) || []).length === 2, "compose 出口未全部接锚点");
  assert(main.includes("const footGuard = applyFootCloseupGuard(prompt, negative, styleId);"), "buildWorkflow 未调用 guard");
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
