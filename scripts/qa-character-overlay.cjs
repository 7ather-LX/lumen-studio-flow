#!/usr/bin/env node
/**
 * 0.3.63: curated Chinese/appearance overlay contract + real matcher integration.
 * Usage: node scripts/qa-character-overlay.cjs
 */
const fs = require("node:fs");
const path = require("node:path");
const L = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(L, "app", "renderer", "app.js"), "utf8").replace(/\r\n/g, "\n");
const base = JSON.parse(fs.readFileSync(path.join(L, "app", "renderer", "characters.json"), "utf8")).characters || [];
const extra = JSON.parse(fs.readFileSync(path.join(L, "app", "renderer", "characters-extra.json"), "utf8")).characters || [];
const rawRows = [...base, ...extra].filter((row) => row && row.tag);
const overlay = JSON.parse(fs.readFileSync(path.join(L, "app", "renderer", "characters-curated-zh.json"), "utf8"));
const entries = overlay.characters || [];
const newEntries = overlay.newCharacters || [];
const checks = [];
const add = (name, fn) => checks.push({ name, fn });
const assert = (cond, message) => { if (!cond) throw new Error(message); };
function sliceBetween(from, to, label) {
  const start = app.indexOf(from); if (start < 0) throw new Error("missing " + label);
  const end = app.indexOf(to, start + from.length); if (end < 0) throw new Error("missing end " + label);
  return app.slice(start, end);
}

// Load the real merge code from app.js against mock fetch/bridge, not a reimplementation.
const MERGE_CODE = sliceBetween("  // Curated additions live in a separate overlay", "async function characterFactsByTag(tag) {", "curated overlay loader");
const OVERRIDE_CODE = sliceBetween("  function applyAppearanceOverrides(rows, overrides) {", "  async function renderAppearanceList() {", "appearance overrides");
function makeLoader(overrides = {}) {
  const state = { characterCatalog: null };
  const CHARACTERS = [{ tag: "stale-only-characters-js-entry" }];
  const bridge = { appearanceList: async () => overrides };
  const fetch = async (file) => {
    const name = String(file).replace(/^\.\//, "");
    const data = name === "characters.json" ? { characters: base } : name === "characters-extra.json" ? { characters: extra } : name === "characters-curated-zh.json" ? overlay : null;
    return data ? { ok: true, json: async () => JSON.parse(JSON.stringify(data)) } : { ok: false, json: async () => ({}) };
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
const AI_HELPERS = sliceBetween("  const AI_OUTPUT_KEYS = ", "  const AI_SYSTEM_PROMPT = ", "AI helpers");
const NAME_HELPERS = sliceBetween("  const STRONG_NAME_EDGE_RE = ", "  function renderAiMessages() {", "name helpers");
function makeMatcher(rows) {
  const TEST_STATE = { style: "", aiBusy: false, busy: false, visionImage: null, visionContext: null, aiDocument: null, llmCtx: 8192, characterCatalog: rows, lastCharacterFacts: "" };
  return new Function("loadCharacterCatalog", `const state = ${JSON.stringify(TEST_STATE)};
${AI_HELPERS}
${NAME_HELPERS}
return { state, findStrongNameMention, characterFactsFor };`)(async () => rows);
}

add("overlay schema: 40条小批、字段/来源齐全、tag唯一且均存在原库", () => {
  assert(entries.length >= 30 && entries.length <= 50, "首批应在30–50条之间");
  assert(overlay._meta?.schema === "lumen-character-overlay@1" && overlay._meta.count === entries.length, "meta/count不对");
  assert(new Set(entries.map((e) => e.tag)).size === entries.length, "tag重复");
  const sourceHosts = new Set();
  for (const e of entries) {
    const original = rawRows.find((r) => r.tag === e.tag);
    assert(original, "unknown tag " + e.tag);
    assert(!String(original.zh || "").trim(), "本批只填原先缺中文的目标：" + e.tag);
    assert(e.zh && /[\u4e00-\u9fff]/.test(e.zh), "zh缺失 " + e.tag);
    assert(Array.isArray(e.aliases) && e.aliases.includes(e.zh), "中文别名未包含主名 " + e.tag);
    assert(Array.isArray(e.pinyin) && e.pinyin.length >= 2, "拼音不足 " + e.tag);
    assert(e.sources?.length && e.sources.every((u) => /^https:\/\//.test(u)), "缺来源 " + e.tag);
    for (const u of e.sources) sourceHosts.add(new URL(u).hostname);
    for (const py of e.pinyin) assert(/^[a-z0-9 ··\-]+$/i.test(py), "拼音格式异常 " + e.tag + ": " + py);
  }
  assert(sourceHosts.has("zh.moegirl.org.cn") && sourceHosts.has("zh.wikipedia.org"), "来源类型不全");
});

const BANNED_CLOTHES = /\b(?:shirt|jacket|coat|dress|skirt|uniform|serafuku|kimono|clothes|clothing|gloves?|mittens?|pantyhose|thighhighs?|stockings?|socks?|boots?|shoes?|hat|headgear|headpiece|hairband|hairclip|hair ornament|hair ribbon|hair bow|hair scrunchie|hair tubes?|hair stick|hair rings?|ribbon|bowtie|suspenders|bracelet|necklace|earrings?|jewelry|crown|mask|armor|shawl|cape|sleeves?|pockets?|shackles|tabard|bandages?|belt|bra|underwear|panties|leotard|swimsuit|bikini|collar|scarf|tie|cravat|apron|buttons?|fasteners?|zipper)\b|服装|衣服|裙子|衬衫|外套|领带|袜子|鞋子|手套|帽子|发饰|首饰/i;
add("外貌只写长相：40条全部是原row已有tags的子集，显式剔除服装/配饰/角色身份/持有物", () => {
  for (const e of entries) {
    const row = rawRows.find((r) => r.tag === e.tag);
    const original = new Set(row.tags || []);
    assert(Array.isArray(e.appearance) && e.appearance.length >= 2, "外貌太少 " + e.tag);
    assert(new Set(e.appearance).size === e.appearance.length, "外貌重复 " + e.tag);
    for (const t of e.appearance) {
      assert(original.has(t), "非原库已有tags: " + e.tag + " / " + t);
      assert(!BANNED_CLOTHES.test(t), "发现服装/配饰 tag: " + e.tag + " / " + t);
    }
    assert(!e.appearance.includes("1girl") && !e.appearance.includes("magical girl") && !e.appearance.includes("virtual youtuber"), "角色身份误做外貌");
  }
});

add("别名/拼音不与现有其它条目精确冲突；模糊同名未硬塞", () => {
  for (const e of [...entries, ...newEntries]) {
    for (const kind of ["aliases", "pinyin"]) {
      for (const v of e[kind]) {
        for (const r of rawRows) {
          if (r.tag === e.tag) continue;
          const vals = kind === "aliases" ? [r.zh, ...(r.aliases || [])] : (r.pinyin || []);
          assert(!vals.some((x) => String(x || "").toLowerCase() === v.toLowerCase()), `冲突 ${e.tag} ${kind} ${v} ↔ ${r.tag}`);
        }
      }
    }
  }
  // These high-popularity candidates were deliberately deferred because an existing
  // different-work character already owns the same Chinese name.
  for (const tag of ["kaga (kancolle)", "akagi (kancolle)", "nagato (kancolle)", "atago (kancolle)", "shoukaku (kancolle)", "chun-li", "konpaku youmu", "gojo satoru"]) {
    assert(!entries.some((e) => e.tag === tag), "同名/重复目标不应进入首批: " + tag);
  }
});

add("专属奖励条目：澜灯保留为用户授权原创canonical，中文/英文/拼音齐全，只写长相不写衣装道具", () => {
  assert(newEntries.length >= 2 && overlay._meta.newCharacters === newEntries.length, "应保留澜灯并包含新增 AI 拟人条目");
  const e = newEntries.find((entry) => entry.tag === "lan deng (lantern in the deep)");
  assert(e, "澜灯条目缺失");
  const expectedTag = "lan deng (lantern in the deep)";
  assert(e.tag === expectedTag && e.name === "Lantern in the Deep", "canonical/name不符");
  assert(e.zh === "澜灯" && e.aliases.includes("澜灯") && e.aliases.includes("Lantern in the Deep"), "中文/英文别名缺失");
  assert(e.pinyin.includes("lan deng") && e.pinyin.includes("landeng"), "全拼/连拼缺失");
  assert(e.work === "lumen studio flow" && e.work_zh === "Lumen Studio Flow", "来源设定不符");
  assert(e.provenance?.kind === "user-awarded-original" && e.provenance?.date === "2026-12-23", "用户授权来源缺失");
  for (const physical of ["short hair", "blue hair", "aqua hair", "gradient hair", "multicolored hair", "ahoge", "heterochromia", "amber eyes", "aqua eyes", "glasses", "round eyewear"]) assert(e.appearance.includes(physical), "长相tag漏 " + physical);
  assert(!e.appearance.some((t) => BANNED_CLOTHES.test(t)), "衣装/配饰混入澜灯外貌");
  assert(!/\b(?:hairpin|brooch|notebook|whale|lantern|coat|blouse|trousers|boots|ribbon|jabot)\b/i.test(e.appearance.join(", ")), "道具/衣装不应进入外貌tags");
  assert(!rawRows.some((r) => r.tag === e.tag || r.zh === "澜灯" || (r.aliases || []).includes("澜灯") || (r.pinyin || []).includes("landeng")), "澜灯标签与旧库冲突");
});

add("真实加载：40条enrich + 全部newCharacters创建，pinyin/zh进入运行态，CHARACTERS旧视图同步，非目标行未改", async () => {
  const api = makeLoader();
  const rows = await api.loadCharacterCatalog();
  assert(rows.length === rawRows.length + newEntries.length, "行数应为原库行数 + newCharacters 数量");
  assert(api.CHARACTERS.length === rawRows.length + newEntries.length && api.CHARACTERS.includes(rows.find((r) => r.tag === "bakugou katsuki")) && api.CHARACTERS.includes(rows.find((r) => r.tag === "lan deng (lantern in the deep)")), "旧CHARACTERS视图未同步");
  for (const e of entries) {
    const r = rows.find((x) => x.tag === e.tag);
    assert(r.zh === e.zh && r.tags.length === e.appearance.length && r.tags.join("|") === e.appearance.join("|"), "merge字段不符 " + e.tag);
    assert(r.tags_source === "curated-appearance-overlay" && r.curatedBatch === overlay._meta.batch, "未标curated来源 " + e.tag);
    assert(e.aliases.every((a) => r.aliases.includes(a)) && e.pinyin.every((p) => r.pinyin.includes(p)), "别名或拼音未merge " + e.tag);
  }
  const mine = rows.find((r) => r.tag === "lan deng (lantern in the deep)");
  assert(mine && mine.zh === "澜灯" && mine.originalCharacter === true && mine.work === "lumen studio flow" && mine.work_zh === "Lumen Studio Flow", "澜灯原创行未创建");
  assert(mine.aliases.includes("Lantern in the Deep") && mine.aliases.includes("澜灯") && mine.pinyin.includes("lan deng") && mine.pinyin.includes("landeng"), "澜灯别名/拼音未注入");
  assert(mine.tags.join("|") === newEntries[0].appearance.join("|") && mine.tags_source === "curated-appearance-overlay" && mine.curatedBatch === newEntries[0].batch, "澜灯长相tag/source/batch不符");
  assert(mine.tags.every((t) => !BANNED_CLOTHES.test(t)) && !/hairpin|brooch|notebook|whale|lantern|coat|blouse|trousers|boots/i.test(mine.tags.join(",")), "澜灯衣服/道具写入了外貌tags");
  const untouchedBefore = rawRows.find((r) => r.tag === "hakurei reimu");
  const untouchedAfter = rows.find((r) => r.tag === "hakurei reimu");
  assert(JSON.stringify(untouchedBefore) === JSON.stringify(untouchedAfter), "非目标行被改动");
});

add("幂等、未知tag忽略、已有中文不覆盖、用户外观覆盖最终优先", async () => {
  const plain = JSON.parse(JSON.stringify(rawRows));
  const baseApi = makeLoader();
  const merged = baseApi.mergeCuratedCharacterOverlay(plain, overlay);
  assert(merged.changed === entries.length + newEntries.length, "changed数不对");
  const snapshot = JSON.stringify(plain);
  const again = baseApi.mergeCuratedCharacterOverlay(plain, overlay);
  assert(again.changed === entries.length && JSON.stringify(plain) === snapshot, "重复merge不幂等/重复创建澜灯");
  const ghost = { tag: "ghost not in builtin", zh: "幽灵", aliases: ["幽灵"], pinyin: ["youling"], appearance: ["red eyes"] };
  const extraBefore = plain.length;
  baseApi.mergeCuratedCharacterOverlay(plain, { characters: [ghost] });
  assert(plain.length === extraBefore && !plain.some((r) => r.tag === ghost.tag), "未知tag不应创建行");
  const keep = JSON.parse(JSON.stringify(rawRows));
  const existing = keep.find((r) => r.tag === "bakugou katsuki"); existing.zh = "用户已有中文";
  baseApi.mergeCuratedCharacterOverlay(keep, overlay);
  assert(existing.zh === "用户已有中文", "覆盖了已有zh");
  const lanternKeep = keep.find((r) => r.tag === "lan deng (lantern in the deep)");
  baseApi.mergeCuratedCharacterOverlay(keep, overlay);
  assert(keep.filter((r) => r.tag === "lan deng (lantern in the deep)").length === 1 && lanternKeep.originalCharacter === true, "重复overlay创建了第二条澜灯");
  const api = makeLoader({ "爆豪胜己": { tags: ["用户自定义外貌"] } });
  const userRows = await api.loadCharacterCatalog();
  const target = userRows.find((r) => r.tag === "bakugou katsuki");
  assert(target.tags.length === 1 && target.tags[0] === "用户自定义外貌" && target.tags_source === "appearance-override", "用户外观override未最终胜出");
});

add("匹配器真实命中：40条中文全名、40条拼音compact都有对应CANONICAL，注入facts无服装", async () => {
  const rows = (await makeLoader().loadCharacterCatalog());
  const api = makeMatcher(rows);
  for (const e of entries) {
    const byZh = await api.characterFactsFor("请画" + e.zh);
    assert(byZh.includes("CANONICAL: " + e.tag), "中文全名未命中 " + e.zh + " → " + byZh.slice(0, 120));
    const py = e.pinyin.find((p) => !p.includes(" ")) || e.pinyin[0];
    const byPy = await api.characterFactsFor("请画" + py);
    assert(byPy.includes("CANONICAL: " + e.tag), "拼音未命中 " + py + " → " + byPy.slice(0, 120));
    assert(byZh.includes("zh: " + e.zh), "zh未进入facts " + e.tag);
    assert(e.appearance.every((t) => byZh.includes(t)), "外貌未进入facts " + e.tag);
    assert(!/\b(?:shirt|jacket|sakuragaoka high school uniform|white dress|purple kimono)\b/.test(byZh.split("tags:")[1] || ""), "服装混入facts " + e.tag + " → " + byZh);
  }
});

add("澜灯专属匹配：中文/英文名/全拼/连拼均命中同一canonical，facts只有外观无服装", async () => {
  const rows = (await makeLoader().loadCharacterCatalog());
  const api = makeMatcher(rows);
  for (const phrase of ["请画澜灯", "请画Lantern in the Deep", "请画lan deng", "请画landeng"]) {
    const facts = await api.characterFactsFor(phrase);
    assert(facts.includes("CANONICAL: lan deng (lantern in the deep)"), "澜灯未命中：" + phrase + " → " + facts.slice(0, 120));
    assert(facts.includes("zh: 澜灯") && facts.includes("work: lumen studio flow"), "澜灯zh/work未进facts：" + facts);
    for (const tag of ["blue hair", "aqua hair", "gradient hair", "ahoge", "heterochromia", "amber eyes", "aqua eyes", "glasses", "round eyewear"]) assert(facts.includes(tag), "澜灯外貌未进facts：" + tag);
    assert(!/coat|blouse|ribbon|brooch|notebook|hairpin|trousers|boots|whale|lantern/i.test((facts.split("tags:")[1] || "").split("|")[0]), "澜灯facts服装/道具泄漏：" + facts);
  }
  for (const miss of ["请画灯笼", "画一盏蓝色灯笼", "请画深海的灯"]) {
    const facts = await api.characterFactsFor(miss);
    assert(!facts.includes("lan deng (lantern in the deep)"), "泛词误触发澜灯：" + miss);
  }
  assert((await api.characterFactsFor("画一位原创成年女性，不属于任何已有作品")) === "", "新增原创条目不应破坏原创硬门");
});

add("中文别名/带作品约束/泛词边界与旧角色共存", async () => {
  const rows = (await makeLoader().loadCharacterCatalog());
  const api = makeMatcher(rows);
  for (const [text, tag] of [["巴巴托斯，站在风里", "venti (genshin impact)"], ["请画大淀，戴眼镜", "ooyodo (kancolle)"], ["请画非洲山猫", "serval (kemono friends)"], ["请画姬海棠", "himekaidou hatate"], ["请画华生·艾米莉亚", "watson amelia"], ["画智乃", "kafuu chino"]]) {
    const facts = await api.characterFactsFor(text);
    assert(facts.includes("CANONICAL: " + tag), `中文别名未命中 ${text} → ${facts.slice(0, 120)}`);
  }
  assert(!api.findStrongNameMention("像婚纱一样洁白", "阿梅"), "泛词误命中");
  assert(!api.findStrongNameMention("不要在画里爆豪赌", "爆豪"), "非边界子串误命中");
  const existing = await api.characterFactsFor("请画博丽灵梦"); assert(existing.includes("CANONICAL: hakurei reimu"), "旧中文匹配退化");
  const ambiguous = await api.characterFactsFor("请画加贺"); assert(ambiguous.includes("CANONICAL: kaga (azur lane)") && !ambiguous.includes("kaga (kancolle)"), "本批未写入的同名目标不应被误匹配");
  const original = await api.characterFactsFor("画一位原创成年女性，不属于任何已有作品"); assert(original === "", "原创硬门退化");
});

(async () => {
  let pass = 0;
  for (const c of checks) {
    try { await c.fn(); console.log("PASS  " + c.name); pass += 1; }
    catch (e) { console.log("FAIL  " + c.name + " → " + (e?.stack || e)); }
  }
  console.log(`\n${pass}/${checks.length} 通过`);
  process.exit(pass === checks.length ? 0 : 1);
})();
