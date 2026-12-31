#!/usr/bin/env node
/* 0.7.5: reviewed AI anthropomorphism roster, aliases, provenance and overridable default outfits. */
const fs = require("node:fs"), path = require("node:path");
const L = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(L, "app", "renderer", "app.js"), "utf8").replace(/\r\n/g, "\n");
const base = JSON.parse(fs.readFileSync(path.join(L, "app", "renderer", "characters.json"), "utf8")).characters || [];
const extra = JSON.parse(fs.readFileSync(path.join(L, "app", "renderer", "characters-extra.json"), "utf8")).characters || [];
const overlay = JSON.parse(fs.readFileSync(path.join(L, "app", "renderer", "characters-curated-zh.json"), "utf8"));
const rawRows = [...base, ...extra].filter((row) => row && row.tag);
const newEntries = overlay.newCharacters || [];
const aiEntries = newEntries.filter((entry) => String(entry.provenance?.kind || "").startsWith("ai-mascot-"));
const clone = (v) => JSON.parse(JSON.stringify(v));
function sliceBetween(source, from, to, label) {
  const start = source.indexOf(from); if (start < 0) throw new Error("missing start " + (label || from));
  const end = source.indexOf(to, start + from.length); if (end < 0) throw new Error("missing end " + (label || to));
  return source.slice(start, end);
}
const MERGE_CODE = sliceBetween(app, "  // Curated additions live in a separate overlay", "async function characterFactsByTag(tag) {", "curated overlay loader");
const OVERRIDE_CODE = sliceBetween(app, "  function applyAppearanceOverrides(rows, overrides) {", "  async function renderAppearanceList() {", "appearance overrides");
function makeLoader() {
  const state = { characterCatalog: null };
  const CHARACTERS = [{ tag: "stale-only-characters-js-entry" }];
  const bridge = { appearanceList: async () => ({}) };
  const fetch = async (file) => {
    const name = String(file).replace(/^\.\//, "");
    const data = name === "characters.json" ? { characters: base } : name === "characters-extra.json" ? { characters: extra } : name === "characters-curated-zh.json" ? overlay : null;
    return data ? { ok: true, json: async () => clone(data) } : { ok: false, json: async () => ({}) };
  };
  const fn = new Function("state", "CHARACTERS", "bridge", "fetch", `
    let appearanceCache = null;
    async function loadAppearances(force = false) { if (appearanceCache && !force) return appearanceCache; appearanceCache = await bridge.appearanceList(); return appearanceCache; }
    function normalizeCharKey(name) { return String(name || "").toLowerCase().replace(/_+/g, " ").replace(/\\s+/g, " ").trim(); }
    ${OVERRIDE_CODE}
    ${MERGE_CODE}
    return { loadCharacterCatalog, mergeCuratedCharacterOverlay, applyAppearanceOverrides };
  `);
  return { state, CHARACTERS, ...fn(state, CHARACTERS, bridge, fetch) };
}
const AI_HELPERS = sliceBetween(app, "  const AI_OUTPUT_KEYS = ", "  const AI_SYSTEM_PROMPT = ", "AI helpers");
const NAME_HELPERS = sliceBetween(app, "  const STRONG_NAME_EDGE_RE = ", "  function renderAiMessages() {", "character facts");
const ENFORCE = sliceBetween(app, "  const HAIR_COLORS = [", "  async function sendAiChat(", "enforceCharacterFacts");
const CLAMP = sliceBetween(app, "  function clampCharacterFields(", "  function fillAiPrompt() {", "clampCharacterFields");
const TEST_STATE = { style: "", aiBusy: false, busy: false, visionImage: null, visionContext: null, aiDocument: null, llmCtx: 8192, characterCatalog: null, lastCharacterFacts: "" };
function makeMatcher(rows) {
  const fn = new Function("loadCharacterCatalog", `const state = ${JSON.stringify(TEST_STATE)};
${AI_HELPERS}
${NAME_HELPERS}
${ENFORCE}
${CLAMP}
return { state, findStrongNameMention, requestedOutfitOverride, characterFactsFor, enforceCharacterFacts, clampCharacterFields };`)(async () => rows);
  fn.state.characterCatalog = rows;
  return fn;
}
const checks = [];
const add = (name, fn) => checks.push({ name, fn });
const assert = (cond, message) => { if (!cond) throw new Error(message); };
const aiJson = (prompt, character, work) => JSON.stringify({ character, work, style: "", artist: "", prompt, negative_prompt: "worst quality, low quality", notes: "" });

add("AI拟人数据：21条、批次/来源/作者字段齐全；用户要求的核心昵称、官方状态与版本拆分正确", () => {
  assert(aiEntries.length === 21 && overlay._meta.aiMascots === 21, "AI mascots should be 21");
  assert(newEntries.length === 22 && overlay._meta.newCharacters === 22, "newCharacters should be Lan Deng + 21 AI mascots");
  assert(aiEntries.every((entry) => entry.work === "lumen studio flow" && entry.work_zh === "Lumen Studio Flow"), "work fields must be lumen studio flow");
  const byTag = new Map(aiEntries.map((entry) => [entry.tag, entry]));
  const expect = (tag, zh, status) => {
    const entry = byTag.get(tag); assert(entry, "missing " + tag);
    assert(entry.zh === zh, `${tag} zh ${entry.zh} !== ${zh}`);
    assert(entry.provenance?.official_status === status, `${tag} official status ${entry.provenance?.official_status} !== ${status}`);
    assert(entry.provenance?.origin?.includes("same origin as lan deng"), tag + " lost same-origin note");
  };
  expect("deepseek (lumen studio flow)", "DeepSeek", "community");
  expect("chatgpt (lumen studio flow)", "ChatGPT", "community");
  expect("gemini (lumen studio flow)", "Gemini", "community");
  expect("claude (lumen studio flow)", "Claude", "community");
  expect("qwen (lumen studio flow)", "Qwen", "official-adopted");
  expect("minimax (lumen studio flow)", "MiniMax", "official-certified");
  expect("minimax conch (lumen studio flow)", "MiniMax 海螺版", "community");
  expect("kimi (lumen studio flow)", "Kimi", "community");
  expect("glm (lumen studio flow)", "GLM", "community");
  expect("grok (lumen studio flow)", "Grok", "community");
  expect("llama (lumen studio flow)", "Llama", "community");
  expect("doubao (lumen studio flow)", "豆包", "official-persona");
  expect("seedance (lumen studio flow)", "Seedance", "community");
  expect("hunyuan (lumen studio flow)", "混元", "community");
  expect("wenxin (lumen studio flow)", "文心一言", "community");
  expect("mistral (lumen studio flow)", "Mistral", "community");
  expect("mimo (lumen studio flow)", "MiMo", "community");
  for (const tag of ["deepseek chibi (lumen studio flow)", "chatgpt chibi (lumen studio flow)", "gemini chibi (lumen studio flow)", "claude chibi (lumen studio flow)"]) {
    const entry = byTag.get(tag); assert(entry && entry.appearance.includes("chibi"), tag + " should include chibi");
    assert(entry.provenance.kind === "ai-mascot-community-chibi", tag + " kind");
  }
  for (const entry of aiEntries) {
    assert(entry.aliases.includes(entry.zh), entry.tag + " zh missing from aliases");
    assert(entry.sources?.length && entry.sources.every((url) => /^https:\/\//.test(url)), entry.tag + " sources missing/insecure");
    assert(entry.attributes?.includes("AI拟人"), entry.tag + " attributes");
    assert(entry.provenance?.basis?.length > 20, entry.tag + " provenance basis missing");
  }
});

add("别名齐全：用户点名的常用昵称全部存在，且主昵称是 AI 名称", () => {
  const need = {
    "deepseek (lumen studio flow)": ["大肥鱼", "蓝色大肥鱼", "鲸鱼娘", "DS娘", "DeepSeek娘", "蓝鲸女仆"],
    "chatgpt (lumen studio flow)": ["白龙娘", "GPT娘", "ChatGPT娘", "茶几娘"],
    "gemini (lumen studio flow)": ["哈基米", "哈Gemi", "哈吉米", "Gemini猫娘", "星瞳猫娘"],
    "claude (lumen studio flow)": ["小克", "克大小姐", "Claude娘", "克劳德"],
    "qwen (lumen studio flow)": ["千问大小姐", "通义千问", "千问", "Qwen娘"],
    "minimax (lumen studio flow)": ["MiniMax娘", "MiniMax M4", "章鱼娘", "M4章鱼娘"],
    "minimax conch (lumen studio flow)": ["海螺娘", "海螺AI娘", "经典海螺版", "星野娘"],
    "kimi (lumen studio flow)": ["Kimi娘", "月神Kimi", "月见Kimi", "长文本大王"],
    "glm (lumen studio flow)": ["智谱娘", "Zhipu", "清言娘", "黑狐女仆"],
    "grok (lumen studio flow)": ["Grok娘", "金发吸血鬼", "马斯克嘴替"],
    "llama (lumen studio flow)": ["Llama娘", "羊驼娘", "小扎羊驼"],
    "doubao (lumen studio flow)": ["豆包姐", "豆包娘", "豆姐", "Doubao"],
    "seedance (lumen studio flow)": ["Seedance娘", "Seed酱", "Seed娘"],
    "hunyuan (lumen studio flow)": ["混元娘", "元宝娘", "企鹅娘", "HY娘"],
    "wenxin (lumen studio flow)": ["文心娘", "ERNIE娘", "轮椅文心", "文心姐"],
    "mistral (lumen studio flow)": ["Mistral娘", "法国魔女", "小红帽魔女"],
    "mimo (lumen studio flow)": ["MiMo娘", "米兔机能娘", "小米MiMo"],
    "deepseek chibi (lumen studio flow)": ["小肥鱼", "1017小肥鱼", "小肥鱼Q版", "画家小肥鱼"],
    "chatgpt chibi (lumen studio flow)": ["白龙娘Q版", "Q版白龙娘", "Q版GPT娘"],
    "gemini chibi (lumen studio flow)": ["哈基米Q版", "Q版哈基米", "Gemini猫猫Q版"],
    "claude chibi (lumen studio flow)": ["小克Q版", "Q版小克", "Q版克大小姐"],
  };
  const byTag = new Map(aiEntries.map((entry) => [entry.tag, entry]));
  for (const [tag, aliases] of Object.entries(need)) for (const alias of aliases) assert(byTag.get(tag).aliases.includes(alias), `${tag} missing alias ${alias}`);
  for (const [tag, aliases] of Object.entries({ "deepseek (lumen studio flow)": ["DeepSeek"], "chatgpt (lumen studio flow)": ["ChatGPT"], "gemini (lumen studio flow)": ["Gemini"], "qwen (lumen studio flow)": ["Qwen"], "minimax (lumen studio flow)": ["MiniMax"], "doubao (lumen studio flow)": ["豆包"], "seedance (lumen studio flow)": ["Seedance"], "wenxin (lumen studio flow)": ["文心一言"] })) {
    assert(aliases.includes(byTag.get(tag).zh), tag + " primary nickname should be AI name");
  }
  // 别名/拼音不得与现有角色或彼此次精确冲突。
  const seen = new Map();
  const baseNames = new Map();
  for (const row of rawRows) for (const name of [row.tag, row.zh, ...(row.aliases || [])].filter(Boolean)) baseNames.set(String(name).toLowerCase(), row.tag);
  for (const entry of aiEntries) {
    for (const alias of entry.aliases) {
      const key = String(alias).toLowerCase();
      if (seen.has(key) && seen.get(key) !== entry.tag) throw new Error(`alias duplicate ${alias}: ${seen.get(key)} / ${entry.tag}`);
      seen.set(key, entry.tag);
      if (baseNames.has(key)) throw new Error(`alias collides with built-in ${entry.tag} / ${alias} -> ${baseNames.get(key)}`);
    }
    for (const py of entry.pinyin) {
      const hit = rawRows.find((row) => (row.pinyin || []).some((value) => String(value).toLowerCase() === String(py).toLowerCase()));
      if (hit) throw new Error(`pinyin collides ${entry.tag} / ${py} -> ${hit.tag}`);
    }
  }
});

add("物种特征与服装分离：appearance只有长相/种族特征，default_outfit为独立可替换字段", () => {
  const CLOTHING = /\b(?:outfit|clothes|clothing|costume|dress|gown|uniform|blouse|shirt|sweater|cardigan|hoodie|jacket|coat|vest|skirt|pants|trousers|jeans|shorts|swimsuit|bikini|lingerie|underwear|pajamas|sleepwear|kimono|hanfu|yukata|qipao|cheongsam|apron|cloak|cape|scarf|tie|bow|ribbon|gloves|socks|stockings|pantyhose|thighhighs|tights|shoes|boots|sneakers|sandals|slippers|heels|footwear|hat|cap|beret|headwear|headdress|headpiece|crown|glasses|sunglasses|mask|eyewear|headphones|headset|earrings|necklace|pendant|bracelet|ring|hair ornament|hairpin|hairclip|bag|backpack|purse|weapon|axe|staff|book|flute|fan|pouch|doll|charm)\b/i;
  const byTag = new Map(aiEntries.map((entry) => [entry.tag, entry]));
  for (const entry of aiEntries) {
    assert(Array.isArray(entry.appearance) && entry.appearance.length >= 2, entry.tag + " appearance missing");
    assert(Array.isArray(entry.default_outfit) && entry.default_outfit.length >= 1, entry.tag + " default_outfit missing");
    for (const tag of entry.appearance) assert(!CLOTHING.test(tag), `${entry.tag} appearance leaked clothing: ${tag}`);
    const overlap = entry.appearance.filter((tag) => entry.default_outfit.some((outfit) => outfit.toLowerCase() === tag.toLowerCase()));
    assert(!overlap.length, `${entry.tag} appearance/default_outfit overlap: ${overlap.join(", ")}`);
  }
  const onlyOutfit = (tag, item) => assert(byTag.get(tag).default_outfit.includes(item), `${tag} default_outfit missing ${item}`);
  onlyOutfit("deepseek (lumen studio flow)", "blue-white maid outfit");
  onlyOutfit("chatgpt (lumen studio flow)", "white rose gown");
  onlyOutfit("gemini (lumen studio flow)", "four-pointed star pendant");
  onlyOutfit("qwen (lumen studio flow)", "folding fan");
  onlyOutfit("minimax (lumen studio flow)", "small red octopus on hat");
  onlyOutfit("minimax conch (lumen studio flow)", "orange conch");
  onlyOutfit("grok (lumen studio flow)", "giant X axe");
  onlyOutfit("doubao (lumen studio flow)", "red knitted scarf");
  onlyOutfit("wenxin (lumen studio flow)", "wheelchair");
  onlyOutfit("hunyuan (lumen studio flow)", "red scarf");
  onlyOutfit("deepseek chibi (lumen studio flow)", "blue asymmetric painter jacket");
  // 关键指定外观。
  for (const tag of ["silver hair", "curly hair", "dragon horns", "dragon wings", "dragon tail"]) assert(byTag.get("chatgpt (lumen studio flow)").appearance.includes(tag), "ChatGPT missing " + tag);
  for (const tag of ["gradient hair", "double bun", "cat ears", "cat tail", "heterochromia", "pink eyes", "yellow eyes"]) assert(byTag.get("gemini (lumen studio flow)").appearance.includes(tag), "Gemini missing " + tag);
  for (const tag of ["fox ears", "fox tail"]) assert(byTag.get("glm (lumen studio flow)").appearance.includes(tag), "GLM missing " + tag);
  for (const tag of ["alpaca ears", "alpaca tail"]) assert(byTag.get("llama (lumen studio flow)").appearance.includes(tag), "Llama missing " + tag);
  for (const tag of ["blonde hair", "twintails"]) assert(byTag.get("grok (lumen studio flow)").appearance.includes(tag), "Grok missing " + tag);
  for (const tag of ["fin ears", "whale tail"]) assert(byTag.get("deepseek (lumen studio flow)").appearance.includes(tag), "DeepSeek missing " + tag);
});

add("运行态合并：21条新建行带 work、别名、来源、provenance、defaultOutfit；澜灯仍为 originalCharacter", async () => {
  const api = makeLoader();
  const rows = await api.loadCharacterCatalog();
  assert(rows.length === rawRows.length + newEntries.length, "row count");
  for (const entry of aiEntries) {
    const row = rows.find((item) => item.tag === entry.tag);
    assert(row, "missing runtime row " + entry.tag);
    assert(row.work === "lumen studio flow" && row.work_zh === "Lumen Studio Flow", entry.tag + " work fields");
    assert(row.originalCharacter === false, entry.tag + " should not be marked originalCharacter");
    assert(row.aliases.includes(entry.zh) && entry.aliases.every((alias) => row.aliases.includes(alias)), entry.tag + " aliases missing");
    assert(row.tags.join("|") === entry.appearance.join("|"), entry.tag + " tags mismatch");
    assert(row.defaultOutfit.join("|") === entry.default_outfit.join("|"), entry.tag + " default outfit not merged");
    assert(row.sources.length === entry.sources.length && row.provenance?.official_status === entry.provenance.official_status, entry.tag + " provenance/sources missing");
  }
  const lantern = rows.find((row) => row.tag === "lan deng (lantern in the deep)");
  assert(lantern?.originalCharacter === true, "Lan Deng lost originalCharacter");
  const dapi = rows.find((row) => row.tag === "deepseek (lumen studio flow)");
  assert(dapi.defaultOutfit.includes("blue-white maid outfit") && dapi.tags.length === 6, "DeepSeek row default outfit/tags wrong");
});

add("角色匹配：主名与热门别名都指向正确AI角色；同系列Q版/两版MiniMax/豆包与Seedance可区分", async () => {
  const api = makeMatcher(await makeLoader().loadCharacterCatalog());
  const cases = [
    ["请画DeepSeek", "deepseek (lumen studio flow)"], ["请画大肥鱼", "deepseek (lumen studio flow)"], ["请画鲸鱼娘", "deepseek (lumen studio flow)"],
    ["请画ChatGPT", "chatgpt (lumen studio flow)"], ["请画白龙娘", "chatgpt (lumen studio flow)"], ["请画GPT娘", "chatgpt (lumen studio flow)"],
    ["请画Gemini", "gemini (lumen studio flow)"], ["请画哈基米", "gemini (lumen studio flow)"], ["请画Claude", "claude (lumen studio flow)"], ["请画小克", "claude (lumen studio flow)"],
    ["请画Qwen", "qwen (lumen studio flow)"], ["请画千问大小姐", "qwen (lumen studio flow)"],
    ["请画MiniMax", "minimax (lumen studio flow)"], ["请画MiniMax娘", "minimax (lumen studio flow)"], ["请画章鱼娘", "minimax (lumen studio flow)"], ["请画MiniMax M4", "minimax (lumen studio flow)"],
    ["请画MiniMax海螺版", "minimax conch (lumen studio flow)"], ["请画海螺娘", "minimax conch (lumen studio flow)"], ["请画经典海螺版", "minimax conch (lumen studio flow)"],
    ["请画Kimi", "kimi (lumen studio flow)"], ["请画Kimi娘", "kimi (lumen studio flow)"], ["请画GLM", "glm (lumen studio flow)"], ["请画智谱娘", "glm (lumen studio flow)"],
    ["请画Grok", "grok (lumen studio flow)"], ["请画金发吸血鬼", "grok (lumen studio flow)"], ["请画Llama", "llama (lumen studio flow)"], ["请画羊驼娘", "llama (lumen studio flow)"],
    ["请画豆包", "doubao (lumen studio flow)"], ["请画豆包姐", "doubao (lumen studio flow)"], ["请画Seedance", "seedance (lumen studio flow)"], ["请画Seed酱", "seedance (lumen studio flow)"],
    ["请画混元", "hunyuan (lumen studio flow)"], ["请画元宝娘", "hunyuan (lumen studio flow)"], ["请画文心一言", "wenxin (lumen studio flow)"], ["请画轮椅文心", "wenxin (lumen studio flow)"],
    ["请画Mistral", "mistral (lumen studio flow)"], ["请画法国魔女", "mistral (lumen studio flow)"], ["请画MiMo", "mimo (lumen studio flow)"], ["请画米兔机能娘", "mimo (lumen studio flow)"],
    ["请画DeepSeek Q版", "deepseek chibi (lumen studio flow)"], ["请画小肥鱼", "deepseek chibi (lumen studio flow)"], ["请画1017小肥鱼", "deepseek chibi (lumen studio flow)"],
    ["请画ChatGPT Q版", "chatgpt chibi (lumen studio flow)"], ["请画白龙娘Q版", "chatgpt chibi (lumen studio flow)"],
    ["请画Gemini Q版", "gemini chibi (lumen studio flow)"], ["请画哈基米Q版", "gemini chibi (lumen studio flow)"],
    ["请画Claude Q版", "claude chibi (lumen studio flow)"], ["请画小克Q版", "claude chibi (lumen studio flow)"],
  ];
  for (const [text, expected] of cases) {
    const facts = await api.characterFactsFor(text);
    assert(facts.includes("CANONICAL: " + expected), `${text} -> expected ${expected}, got ${facts.slice(0, 150)}`);
    assert(facts.includes("work: lumen studio flow"), text + " work missing");
    assert(!/默认(?:服装|服饰)|outfit/.test(facts.toLowerCase().split("default_outfit:")[0] || ""), text + " clothing leaked into stable tags");
  }
  // 没有指定服装时 facts 带 default_outfit；指定服装时不带。
  const withDefault = await api.characterFactsFor("请画DeepSeek，站在窗边");
  assert(withDefault.includes("default_outfit: blue-white maid outfit"), "default outfit missing from facts");
  assert(api.requestedOutfitOverride("请画DeepSeek，换成黑色礼服"), "outfit override detector missed 黑色礼服");
  assert(api.requestedOutfitOverride("请画Seedance，裸足"), "outfit override detector missed barefoot");
  assert(!api.requestedOutfitOverride("请画DeepSeek，站在窗边"), "plain prompt falsely treated as outfit request");
  const overridden = await api.characterFactsFor("请画DeepSeek，换成黑色礼服");
  assert(!overridden.includes("default_outfit:"), "outfit override should omit default_outfit facts");
  assert(overridden.includes("CANONICAL: deepseek (lumen studio flow)") && overridden.includes("blue hair"), "override lost character/appearance");
});

add("默认服饰确定性注入：无换装时加入且避开 hat/animal ears 负向；用户换装时清除默认服饰并保留用户服装", async () => {
  const rows = await makeLoader().loadCharacterCatalog();
  const api = makeMatcher(rows);
  const facts = await api.characterFactsFor("请画DeepSeek，站在窗边");
  const basePrompt = "1girl, solo, deepseek (lumen studio flow), blue hair, aqua hair, long hair, blue eyes, fin ears, whale tail, blue-white maid outfit, white maid apron, blue whale logo on apron, maid headdress, standing, looking at viewer";
  const out = JSON.parse(await api.enforceCharacterFacts(aiJson(basePrompt + ", hat, animal ears, real cat ears", "deepseek (lumen studio flow)", "lumen studio flow"), facts, "请画DeepSeek，站在窗边"));
  for (const tag of ["blue-white maid outfit", "white maid apron", "blue whale logo on apron", "maid headdress", "fin ears", "whale tail"]) assert(out.prompt.toLowerCase().includes(tag), "default/appearance missing: " + tag);
  const neg = String(out.negative_prompt || "").toLowerCase().split(", ").map((x) => x.trim());
  for (const banned of ["hat", "animal ears", "real cat ears"]) assert(!neg.includes(banned), "default outfit/creature feature blocked by negative: " + banned);
  const changed = JSON.parse(await api.enforceCharacterFacts(aiJson(basePrompt + ", black evening gown", "deepseek (lumen studio flow)", "lumen studio flow"), facts, "请画DeepSeek，换成黑色礼服"));
  for (const tag of ["blue-white maid outfit", "white maid apron", "blue whale logo on apron", "maid headdress"]) assert(!changed.prompt.toLowerCase().includes(tag), "outfit override failed to remove default: " + tag);
  assert(changed.prompt.toLowerCase().includes("black evening gown"), "user-requested outfit was removed");
  assert(changed.prompt.toLowerCase().includes("fin ears") && changed.prompt.toLowerCase().includes("whale tail"), "outfit override removed physical species traits");
  assert(changed.character?.includes("deepseek (lumen studio flow)") && changed.work === "lumen studio flow", "outfit override lost character/work");
});

(async () => {
  let pass = 0;
  for (const check of checks) {
    try { await check.fn(); console.log("PASS ", check.name); pass += 1; }
    catch (error) { console.log("FAIL ", check.name, "::", error?.stack || error); process.exitCode = 1; }
  }
  console.log(`\n${pass}/${checks.length} passed`);
  process.exit(pass === checks.length ? 0 : 1);
})();
