#!/usr/bin/env node
/* v0.7.6: multi-character prompt planning, 2–6 cast guidance, and wiring checks. */
const fs = require("node:fs"), path = require("node:path");
const L = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(L, file), "utf8");
const app = read("app/renderer/app.js").replace(/\r\n/g, "\n");
const main = read("app/main.cjs").replace(/\r\n/g, "\n");
const markup = read("app/renderer/index.html").replace(/\r\n/g, "\n");
const overlay = JSON.parse(read("app/renderer/characters-curated-zh.json"));
const base = JSON.parse(read("app/renderer/characters.json")).characters || [];
const extra = JSON.parse(read("app/renderer/characters-extra.json")).characters || [];
const multi = require("../app/renderer/multi-character.js");
globalThis.LumenMultiCharacter = multi;

function sliceBetween(source, from, to, label) {
  const start = source.indexOf(from);
  if (start < 0) throw new Error("missing start " + (label || from));
  const end = source.indexOf(to, start + from.length);
  if (end < 0) throw new Error("missing end " + (label || to));
  return source.slice(start, end);
}

const appLines = app.split("\n");
const MERGE_CODE = sliceBetween(app, "  // Curated additions live in a separate overlay", "async function characterFactsByTag(tag) {", "curated overlay loader");
const OVERRIDE_CODE = sliceBetween(app, "  function applyAppearanceOverrides(rows, overrides) {", "  async function renderAppearanceList() {", "appearance overrides");
const AI_HELPERS = sliceBetween(app, "  const AI_OUTPUT_KEYS = ", "  const AI_SYSTEM_PROMPT = ", "AI helpers");
const NAME_HELPERS = sliceBetween(app, "  const STRONG_NAME_EDGE_RE = ", "  function renderAiMessages() {", "character facts + multi plan");
const ENFORCE = sliceBetween(app, "  const HAIR_COLORS = [", "  async function sendAiChat(", "enforceCharacterFacts");
const clamp = () => "";
const clone = (value) => JSON.parse(JSON.stringify(value));

function makeLoader() {
  const state = { characterCatalog: null };
  const CHARACTERS = [];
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
    return { loadCharacterCatalog, mergeCuratedCharacterOverlay };
  `);
  return { state, CHARACTERS, ...fn(state, CHARACTERS, bridge, fetch) };
}

function makeApi(rows) {
  const state = { style: "anime-cel", aiBusy: false, busy: false, visionImage: null, visionContext: null, aiDocument: null, llmCtx: 8192, characterCatalog: rows, lastCharacterFacts: "", multiCharacterPlan: null };
  return new Function("loadCharacterCatalog", "globalThis", `
    const state = ${JSON.stringify(state)};
    ${AI_HELPERS}
    ${NAME_HELPERS}
    ${ENFORCE}
    return { state, characterFactsFor, requestedOutfitOverride, buildDirectMultiCharacterPlan, enforceCharacterFacts };
  `)(async () => rows, globalThis);
}

const checks = [];
const add = (name, fn) => checks.push({ name, fn });
const assert = (cond, message) => { if (!cond) throw new Error(message); };
const aiJson = (prompt, character = "", work = "") => JSON.stringify({ character, work, style: "", artist: "", prompt, negative_prompt: "", notes: "" });

(async () => {
  const loader = makeLoader();
  const rows = await loader.loadCharacterCatalog();
  const ai = makeApi(rows);
  add("性别元数据：21 条 AI 拟人显式 female，用于精确人数标签", () => {
    const entries = (overlay.newCharacters || []).filter((entry) => String(entry.provenance?.kind || "").startsWith("ai-mascot-"));
    assert(entries.length === 21 && entries.every((entry) => entry.gender === "female"), "AI mascot entries must have gender female");
    const deep = rows.find((row) => row.tag === "deepseek (lumen studio flow)");
    assert(deep && deep.gender === "female", "runtime row lost gender");
  });
  for (const [text, count] of [
    ["画DeepSeek、ChatGPT四个人站成一排", 4],
    ["画DeepSeek、ChatGPT、Qwen、Grok六个人站成一排", 6],
    ["21个角色站成一排", 21],
    ["two distinct girls in a cafe", 2],
    ["six characters standing side by side", 6],
  ]) add(`人数解析：${text} → ${count}`, () => assert(multi.parseCharacterCount(text) === count, `${text} -> ${multi.parseCharacterCount(text)}`));
  add("人数解析边界：Q版数量不误当总人数", () => {
    assert(multi.parseCharacterCount("六个角色里有两个Q版角色") === 6, "应保留总人数 6");
    assert(multi.parseCharacterCount("画四个Q版角色") === 4, "四个Q版角色应识别为 4");
    assert(multi.isMultiCharacterPrompt("21个角色站成一排") === false, ">6 不应进入硬优化");
  });
  add("句式：无 second-person 代词、精确人数、无 multiple girls", () => {
    const characters = [
      { name: "DeepSeek", appearance: ["blue hair", "fin ears", "whale tail"], outfit: ["blue-white maid outfit"] },
      { name: "Grok", appearance: ["blonde hair", "twintails", "bat wings"], outfit: ["black-red gothic dress", "giant X axe"] },
    ];
    const d = multi.buildDirective({ count: 2, characters, lineup: true });
    assert(!/\b(?:she|he|her|his|they|their)\b/i.test(d), "directive contains a pronoun: " + d);
    assert((d.match(/\bDeepSeek\b/g) || []).length === 1 && (d.match(/\bGrok\b/g) || []).length === 1, "explicit names missing");
    assert(d.includes("exactly two") && d.includes("On the left side of the image is DeepSeek") && d.includes("On the right side of the image is Grok"), "position + explicit name anchor missing");
    assert(multi.countTagsFor(6, "female") === "6girls" && !multi.countTagsFor(6, "female").includes("multiple"), "exact count tag should not contain multiple girls");
  });
  add("去重契约：stripCountTags 去除冲突人数标签", () => {
    const r = multi.stripCountTags("2girls, solo, multiple girls, 风格词, 天空");
    assert(r.text === "风格词, 天空" && r.removed === 3, JSON.stringify(r));
  });
  add("直填计划：4 个库内角色生成 4girls 与四句显式姓名锚定", async () => {
    const plan = await ai.buildDirectMultiCharacterPlan("画DeepSeek、ChatGPT、Qwen、Grok四个人站成一排");
    assert(plan.optimized && plan.count === 4, JSON.stringify({ reason: plan.reason, count: plan.count }));
    assert(plan.countTags === "4girls" && !plan.promptText.includes("multiple girls") && !plan.promptText.includes("solo"), "count tags invalid");
    assert(plan.names.join("|") === "DeepSeek|ChatGPT|Qwen|Grok", "cast order: " + plan.names.join("|"));
    assert(!/\b(?:she|he|her|his|they|their)\b/i.test(plan.directive), "anchor directive has pronoun");
    for (const name of ["DeepSeek", "ChatGPT", "Qwen", "Grok"]) assert(plan.directive.includes(name), "missing anchor " + name);
    assert(plan.directive.includes("blue-white maid outfit") && plan.directive.includes("white rose gown") && plan.directive.includes("black-red gothic dress"), "default signature outfits missing");
    assert(plan.promptText.includes("站成一排"), "user scene prompt lost");
  });
  add("直填计划：6 个库内角色生成 6girls 与六个锚定句，无泛化人数", async () => {
    const plan = await ai.buildDirectMultiCharacterPlan("画DeepSeek、ChatGPT、Gemini、Qwen、GLM、Grok六个人站成一排");
    assert(plan.optimized && plan.count === 6 && plan.countTags === "6girls", JSON.stringify({ reason: plan.reason, count: plan.count, tags: plan.countTags }));
    for (const name of ["DeepSeek", "ChatGPT", "Gemini", "Qwen", "GLM", "Grok"]) assert(plan.directive.includes(`is ${name} with`) || plan.directive.includes(`is ${name} wearing`), "missing sentence for " + name);
    assert((plan.directive.match(/side of the image|from the left is|In the center/g) || []).length >= 6, "not all six positions present");
    assert(!/\b(?:she|he|her|his|they|their)\b/i.test(plan.directive), "pronoun in 6-person directive");
    assert(!plan.promptText.includes("multiple girls") && !/\bsolo\b/.test(plan.promptText), "generic count leaked");
  });
  add("直填计划：>6 人明确拒绝逐人优化并保留警示", async () => {
    const a = await ai.buildDirectMultiCharacterPlan("21个角色站成一排");
    assert(!a.optimized && a.reason === "over-limit" && a.count === 21, JSON.stringify(a));
    const seven = "画DeepSeek、ChatGPT、Gemini、Qwen、GLM、Grok、Kimi七个人站成一排";
    const b = await ai.buildDirectMultiCharacterPlan(seven);
    assert(!b.optimized && b.reason === "over-limit" && b.count === 7, JSON.stringify({ reason: b.reason, named: b.namedCount, count: b.count }));
  });
  add("直填计划：人数与名单不一致时不乱绑定", async () => {
    const plan = await ai.buildDirectMultiCharacterPlan("画DeepSeek、ChatGPT、Qwen、Grok六个人站成一排");
    assert(!plan.optimized && plan.reason === "count-mismatch" && plan.count === 6 && plan.namedCount === 4, JSON.stringify(plan));
  });
  add("直填计划：2 人默认服饰可被换装覆盖，稳定外观保留", async () => {
    const plan = await ai.buildDirectMultiCharacterPlan("DeepSeek和Grok换成黑色礼服并排站在一起");
    assert(plan.optimized && plan.count === 2 && plan.countTags === "2girls" && plan.outfitOverride, JSON.stringify({ optimized: plan.optimized, count: plan.count, override: plan.outfitOverride }));
    const all = plan.characters.flatMap((c) => [...c.appearance, ...c.outfit]).join(" | ").toLowerCase();
    assert(all.includes("blue hair") && all.includes("fin ears") && all.includes("whale tail") && all.includes("blonde hair") && all.includes("twintails") && all.includes("bat wings"), "stable appearance dropped on outfit override");
    assert(!all.includes("blue-white maid outfit") && !all.includes("whale apron") && !all.includes("black-red gothic dress") && !all.includes("giant x axe"), "default outfit leaked despite override");
    assert(plan.cleanPrompt.includes("黑色礼服"), "user outfit request lost");
  });
  add("AI 写词后处理：多角色保留重复外观并保留两个 canonical", async () => {
    const text = "画DeepSeek和ChatGPT站在一起";
    const facts = await ai.characterFactsFor(text);
    const raw = aiJson(
      "masterpiece, 2girls, deepseek (lumen studio flow), chatgpt (lumen studio flow), DeepSeek, long hair, blue hair, blue eyes, fin ears, whale tail, blue-white maid outfit, ChatGPT, long hair, silver hair, purple eyes, dragon horns, dragon wings, white rose gown",
      "deepseek (lumen studio flow), chatgpt (lumen studio flow)",
      "lumen studio flow",
    );
    const data = JSON.parse(await ai.enforceCharacterFacts(raw, facts, text));
    assert(data.character.includes("deepseek (lumen studio flow)") && data.character.includes("chatgpt (lumen studio flow)"), "multi character canonical lost: " + data.character);
    assert((data.prompt.match(/\blong hair\b/g) || []).length === 2, "multi-character repeated appearance was globally deduped: " + data.prompt);
    assert(data.prompt.includes("2girls"), "multi count missing: " + data.prompt);
  });
  add("接线：直填生成 await 计划并传递 multiCharacterCount；预览不误用", () => {
    const block = sliceBetween(app, "  async function generate() {", "  function populateSelect(selector, values, current) {", "generate");
    assert(block.includes("const multiPlan = await resolveDirectMultiCharacterPlan();"), "generate did not await multi plan");
    assert(block.includes("composeAnimaPrompt(style, { multiCharacter: multiPlan?.optimized ? multiPlan : null })") && block.includes("composeFreePrompt(style, { multiCharacter: multiPlan?.optimized ? multiPlan : null })"), "compose options missing");
    assert(block.includes("multiCharacterCount: Math.max(Number(multiPlan?.count) || 0, Number(multiPlan?.namedCount) || 0)"), "multi count not sent to main");
  });
  add("接线：compose 多角色保留重复 tag；主进程跳过首角色外观注入", () => {
    assert(app.includes("const preserveMultiTags = Boolean(multi) || Boolean(multiApi && multiApi.isMultiCharacterPrompt(freePromptRaw));"), "compose multi preservation missing");
    assert(app.includes("const maxRepeats = (preserveMultiTags || repeatableCharacter) ? 6 : 1;"), "repeat cap missing");
    assert(main.includes("const multiRequested = Math.max(0, Number(payload.multiCharacterCount) || 0) >= 2"), "main did not read multiCharacterCount");
    const inj = sliceBetween(main, "  // ① 用角色库里的外观强制纠正提示词（手写也能生效）", "  // 角色设定禁止的特征（兽耳/尾巴/异瞳…）：从正向删掉，写进负面", "trait injection");
    assert(inj.includes("if (!multiRequested) {") && inj.indexOf("if (!multiRequested) {") < inj.indexOf("const result = injectAppearance(prompt, matched[0].tags)"), "single-character injection still unconditional");
    assert(main.includes("fromCatalog = multiRequested ? [] : analyzeCharacterTraits(prompt).forbidden;"), "forbidden catalog still applies to multi");
    assert(markup.includes('id="multiCharacterHint"') && markup.includes('src="./multi-character.js"'), "multi hint or script missing");
    assert(app.includes("MULTI_CHARACTER_HINT_BASE") && app.includes("未启用逐人精准绑定") && app.includes("多角色同框优化已启用"), "hint renderer missing");
  });
  add("AI 规则：允许 2–6 不同角色、精确人数、强约束不用代词", () => {
    const block = sliceBetween(app, "  const AI_SYSTEM_PROMPT = `", "  const AI_DIRECTION_LIBRARY_RULES = `", "system prompt");
    assert(block.includes("【多角色同框（2–6 个不同角色）】") && block.includes("每个角色句子里不得使用 she / he / her / his / they / their 指代角色"), "system prompt multi guidance missing");
    assert(block.includes("不要同时写 multiple girls") && block.includes("2girls / 3girls / 4girls / 5girls / 6girls"), "exact count system guidance missing");
    assert(block.includes("禁止只写名字让模型猜") && block.includes("总人数最多逐人绑定 6 个"), "multi role limits/name anchor missing");
  });

  let pass = 0;
  for (const item of checks) {
    try { await item.fn(); console.log("PASS  " + item.name); pass += 1; }
    catch (error) { console.log("FAIL  " + item.name + "\n      → " + (error?.message || error)); process.exitCode = 1; }
  }
  console.log(`\n${pass}/${checks.length} passed`);
  process.exit(pass === checks.length ? 0 : 1);
})();
