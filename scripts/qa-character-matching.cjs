#!/usr/bin/env node
/**
 * 0.3.56 回归：中文角色强匹配 + 原创角色硬门。
 * 用法：node scripts/qa-character-matching.cjs
 */
const fs = require("node:fs");
const path = require("node:path");

const L = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(L, "app", "renderer", "app.js"), "utf8").replace(/\r\n/g, "\n");
const base = JSON.parse(fs.readFileSync(path.join(L, "app", "renderer", "characters.json"), "utf8")).characters || [];
const extra = JSON.parse(fs.readFileSync(path.join(L, "app", "renderer", "characters-extra.json"), "utf8")).characters || [];
const rows = [...base, ...extra];

function sliceBetween(source, from, to, label) {
  const start = source.indexOf(from);
  if (start < 0) throw new Error(`missing start marker: ${label || from}`);
  const end = source.indexOf(to, start + from.length);
  if (end < 0) throw new Error(`missing end marker: ${label || to}`);
  return source.slice(start, end);
}

const AI_HELPERS = sliceBetween(app, "  const AI_OUTPUT_KEYS = ", "  const AI_SYSTEM_PROMPT = ", "AI helpers");
const NAME_HELPERS = sliceBetween(app, "  const STRONG_NAME_EDGE_RE = ", "  function renderAiMessages() {", "strong-name helpers + characterFactsFor");
const ENFORCE = sliceBetween(app, "  const HAIR_COLORS = [", "  async function sendAiChat(", "enforceCharacterFacts");
const CLAMP = sliceBetween(app, "  function clampCharacterFields(", "  function fillAiPrompt() {", "clampCharacterFields");
const TEST_STATE = { style: "", aiBusy: false, busy: false, visionImage: null, visionContext: null, aiDocument: null, llmCtx: 8192, characterCatalog: null, lastCharacterFacts: "" };
const api = new Function("loadCharacterCatalog", `const state = ${JSON.stringify(TEST_STATE)};
${AI_HELPERS}
${NAME_HELPERS}
${ENFORCE}
${CLAMP}
return { state, findStrongNameMention, isOriginalCharacterRequest, characterFactsFor, enforceCharacterFacts, clampCharacterFields };`)(async () => rows);
api.state.characterCatalog = rows;

const checks = [];
const add = (name, fn) => checks.push({ name, fn });
const assert = (cond, message) => { if (!cond) throw new Error(message); };
const makeAi = (prompt, character = "", work = "") => JSON.stringify({
  character, work, style: "", artist: "", prompt, negative_prompt: "worst quality, low quality", notes: "",
});

for (const text of ["象牙白露肩斗篷式上衣", "象牙色的露肩", "白露色", "纯白露肩", "白露为霜", "画白露肩女孩"]) {
  add(`负例不把「白露」当角色：${text}`, () => assert(!api.findStrongNameMention(text, "白露"), "findStrongNameMention 误命中"));
}
for (const text of ["画白露穿着白色连衣裙", "请画白露", "白露，穿白色衣服", "白露", "画一位白露", "用白露来画"]) {
  add(`正例仍强命中白露：${text}`, () => assert(api.findStrongNameMention(text, "白露"), "正例漏命中"));
}
add("英文/拼音使用真实词边界", () => {
  assert(!api.findStrongNameMention("kneeling woman", "elin"), "elin 不应命中 kneeling");
  assert(api.findStrongNameMention("draw elin standing", "elin"), "独立 elin 应命中");
  assert(!api.findStrongNameMention("keqingfanart", "keqing"), "keqingfanart 不应命中");
  assert(api.findStrongNameMention("请画keqing", "keqing"), "请画keqing 应命中");
});

for (const text of [
  "原创成年女性",
  "画一位原创的成年女性，不属于任何已有作品；character 和 work 字段必须留空",
  "原创角色",
  "原创人物，不要套用任何已有角色",
  "角色留空，不要任何现有角色",
  "character 和 work 字段必须留空",
]) {
  add(`ORIGINAL 语义正例：${text.slice(0, 28)}`, () => assert(api.isOriginalCharacterRequest(text), "应识别为原创硬门"));
}
for (const text of ["原创服装的白露", "画白露，衣服原创", "原创外形", "原创设定", "原创剧情", "不要原创角色，画白露", "并非原创人物"]) {
  add(`ORIGINAL 语义非触发：${text}`, () => assert(!api.isOriginalCharacterRequest(text), "不应触发原创硬门"));
}

add("characterFactsFor：象牙白露肩整句不注入任何角色", async () => {
  const facts = await api.characterFactsFor("象牙白露肩斗篷式上衣，象牙色的露肩，白露色，纯白露肩，白露为霜");
  assert(facts === "", `不应注入 facts，实际：${facts.slice(0, 120)}`);
});
add("characterFactsFor：画白露穿白色连衣裙仍命中 Bailu", async () => {
  const facts = await api.characterFactsFor("画白露穿着白色连衣裙");
  assert(facts.includes("CANONICAL: bailu (honkai: star rail)"), "未命中 Bailu");
});
add("characterFactsFor：白露，… 仍命中 Bailu", async () => {
  const facts = await api.characterFactsFor("白露，穿白色衣服，站在窗边");
  assert(facts.includes("CANONICAL: bailu (honkai: star rail)"), "未命中 Bailu");
});
add("characterFactsFor：画碧蓝航线的贝尔法斯特仍命中", async () => {
  const facts = await api.characterFactsFor("请画碧蓝航线的贝尔法斯特");
  assert(facts.includes("CANONICAL: belfast (azur lane)") && facts.includes("WORK_HINT: azur lane"), "未命中 Belfast/Azur Lane");
});
add("characterFactsFor：原神里的刻晴仍命中", async () => {
  const facts = await api.characterFactsFor("原神里的刻晴");
  assert(facts.includes("CANONICAL: keqing (genshin impact)") && facts.includes("WORK_HINT: genshin impact"), "未命中 Keqing/Genshin");
});
add("characterFactsFor：画一个停云仍命中 Tingyun", async () => {
  const facts = await api.characterFactsFor("画一个停云");
  assert(facts.includes("CANONICAL: tingyun (honkai: star rail)"), "未命中 Tingyun");
});
add("characterFactsFor：VISION 本次正向 hint 仍命中停云", async () => {
  const facts = await api.characterFactsFor("角色是《崩坏：星穹铁道》的停云（Tingyun），请保留她的角色设定。请先按参考图写出通用提示词，不要在词里锁定某个最终画风。");
  assert(facts.includes("CANONICAL: tingyun (honkai: star rail)"), "VISION hint 未命中 Tingyun");
});
add("characterFactsFor：原创服装的白露仍命中（原创不是裸词硬门）", async () => {
  const facts = await api.characterFactsFor("原创服装的白露");
  assert(facts.includes("CANONICAL: bailu (honkai: star rail)"), "原创服装误挡正例");
});
add("characterFactsFor：画白露，衣服原创 仍命中", async () => {
  const facts = await api.characterFactsFor("画白露，衣服原创");
  assert(facts.includes("CANONICAL: bailu (honkai: star rail)"), "正例漏命中");
});
for (const text of ["原创成年女性", "原创的成年女性，不属于任何已有作品；character 和 work 字段必须留空", "原创角色，画白露", "原创人物，不要套用任何已有角色"]) {
  add(`characterFactsFor：原创硬门不注入：${text.slice(0, 22)}`, async () => {
    const facts = await api.characterFactsFor(text);
    assert(facts === "", `原创模式仍注入：${facts.slice(0, 120)}`);
  });
}
add("不要原创角色，画白露：仍作普通角色正例，且无 WORK_HINT original", async () => {
  const facts = await api.characterFactsFor("不要原创角色，画白露");
  assert(facts.includes("CANONICAL: bailu (honkai: star rail)"), "应命中 Bailu");
  assert(!/WORK_HINT:\s*original/i.test(facts), "不应把原创桶当作品");
});

add("enforce ORIGINAL_MODE：旧 Bailu facts/模型回填均被清空", async () => {
  const stale = await api.characterFactsFor("画白露穿着白色连衣裙");
  const raw = makeAi("masterpiece, 1girl, solo, bailu (honkai: star rail), blue hair, dragon horns, smile", "bailu (honkai: star rail)", "honkai: star rail");
  const out = await api.enforceCharacterFacts(raw, stale, "改为原创成年女性，不属于任何已有作品；character 和 work 必须留空");
  const data = JSON.parse(out);
  assert(data.character === "" && data.work === "", `应清空 character/work，实际=${data.character}/${data.work}`);
  assert(!/bailu \(honkai: star rail\)/i.test(data.prompt), "已知角色 canonical 应被移除");
});
add("enforce：原创服装的白露仍可回填 Bailu", async () => {
  const facts = await api.characterFactsFor("原创服装的白露");
  const out = await api.enforceCharacterFacts(makeAi("masterpiece, 1girl, solo, smile"), facts, "原创服装的白露");
  const data = JSON.parse(out);
  assert(data.character === "bailu (honkai: star rail)", `应回填 Bailu，实际=${data.character}`);
  assert(/honkai: star rail/i.test(data.work), `应填作品，实际=${data.work}`);
});
add("clamp：ORIGINAL_MODE 不接受旧 facts/模型 character", () => {
  const stale = "CANONICAL: bailu (honkai: star rail) | work: honkai: star rail";
  const out = api.clampCharacterFields(makeAi("smile", "bailu (honkai: star rail)", "honkai: star rail"), stale, "原创角色，character和work留空");
  const data = JSON.parse(out);
  assert(data.character === "" && data.work === "", `clamp 未清空：${data.character}/${data.work}`);
});
add("clamp：无强命中时，模型幻觉 Bailu 被清空", () => {
  const out = api.clampCharacterFields(makeAi("smile", "bailu (honkai: star rail)", "honkai: star rail"), "", "象牙白露肩斗篷式上衣");
  const data = JSON.parse(out);
  assert(data.character === "" && data.work === "", `clamp 仍放行 Bailu：${data.character}/${data.work}`);
});
add("无 facts 负例：模型幻觉 Bailu 的 canonical tag 也从 prompt 剔除", async () => {
  const user = "象牙白露肩斗篷式上衣";
  let out = await api.enforceCharacterFacts(makeAi("masterpiece, 1girl, solo, bailu (honkai: star rail), blue hair, smile", "bailu (honkai: star rail)", "honkai: star rail"), "", user);
  out = api.clampCharacterFields(out, "", user);
  const data = JSON.parse(out);
  assert(data.character === "" && data.work === "", `后处理未清空：${data.character}/${data.work}`);
  assert(!/bailu \(honkai: star rail\)/i.test(data.prompt), `prompt 仍含 Bailu canonical：${data.prompt}`);
});
add("clamp：VISION 明确点名停云的正例保留", () => {
  const hint = "角色是《崩坏：星穹铁道》的停云（Tingyun）";
  const out = api.clampCharacterFields(makeAi("smile", "tingyun (honkai: star rail)", "honkai: star rail"), "", hint);
  const data = JSON.parse(out);
  assert(data.character === "tingyun (honkai: star rail)", `clamp 误删停云：${data.character}`);
});

add("接线：characterFactsFor 不再使用裸 includes(zhFull) / includes(zhParts)", () => {
  assert(!app.includes("haystack.includes(zhFull)") && !app.includes("haystack.includes(part)"), "仍存在裸中文子串匹配");
});
add("接线：已有自由提示词时 ensureRandomCharacter 不偷偷随机角色", () => {
  const block = sliceBetween(app, "  function ensureRandomCharacter() {", "  async function generate() {", "ensureRandomCharacter");
  assert(block.includes("const freePrompt = String($(\"#prompt\")?.value || \"\").trim();") && block.includes("if (freePrompt) return false;"), "自由提示词仍可能落入随机角色分支");
});
add("接线：characterCandidates 的 alias/pinyin 强匹配 + 原创门", () => {
  const block = sliceBetween(app, "  function characterCandidates(idea) {", "  function renderCharacterChoices(", "characterCandidates");
  assert(block.includes("if (isOriginalCharacterRequest(idea)) return [];") && block.includes("findStrongNameMention(value, alias)") && block.includes("findStrongNameMention(value, raw)") && !block.includes("compactValue.includes"), "候选匹配接线不完整");
});
add("接线：translateChinesePrompt 强匹配 + 原创门", () => {
  const block = sliceBetween(app, "  function translateChinesePrompt(text, options = {}) {", "  function characterCandidates(idea) {", "translateChinesePrompt");
  assert(block.includes("const originalOnly = isOriginalCharacterRequest(value);") && block.includes("!findStrongNameMention(value, matched)"), "translateChinesePrompt 接线不完整");
});
add("接线：sendAiChat 原创门覆盖 facts、继承、lastFacts、回填与 VISION", () => {
  const block = sliceBetween(app, "  async function sendAiChat(options) {", "  function clampCharacterFields(", "sendAiChat");
  for (const marker of [
    "const originalCharacterOnly = isOriginalCharacterRequest(text);",
    "if (originalCharacterOnly && previousDraft) {",
    "originalCharacterOnly ? \"\" : await characterFactsFor(factSource)",
    "if (!originalCharacterOnly && !characterFacts && previousDraft && !state.visionContext)",
    "state.lastCharacterFacts = originalCharacterOnly ? \"\" : (characterFacts || \"\");",
    "if (originalCharacterOnly || state.visionContext || previousDraft || !characterFacts)",
    "ORIGINAL_MODE:",
    "!originalCharacterOnly && characterFacts ? `CHARACTER_FACTS",
  ]) assert(block.includes(marker), `sendAiChat 原创门缺少：${marker}`);
});

(async () => {
  let pass = 0;
  for (const item of checks) {
    try {
      await item.fn();
      pass += 1;
      console.log("PASS  " + item.name);
    } catch (error) {
      console.log("FAIL  " + item.name + "\n      → " + (error?.message || error));
    }
  }
  console.log(`\n${pass}/${checks.length} 通过`);
  process.exit(pass === checks.length ? 0 : 1);
})();
