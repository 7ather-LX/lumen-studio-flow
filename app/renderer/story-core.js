/* LUMEN STORY CORE · pure, offline project rules for wordless picture stories.
 * Loaded as a classic renderer script and also require()-able by Node QA/main.
 * No network, DOM, model or filesystem access in this file. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.LumenStoryCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const SCHEMA_VERSION = 1;
  const MAX_PAGES = 24;
  const MAX_CHARACTERS = 12;
  const MAX_BEATS = 16;
  const uid = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  const now = () => new Date().toISOString();
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const txt = (v, max = 600) => String(v == null ? "" : v).replace(/\r\n?/g, "\n").replace(/\u0000/g, "").trim().slice(0, max);
  const clampInt = (v, min, max, fallback = min) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  };
  const listTags = (v) => {
    const source = Array.isArray(v) ? v : String(v || "").split(/[,，\n]+/);
    const seen = new Set(), out = [];
    for (const raw of source) {
      const tag = txt(raw, 140).replace(/\s+/g, " ");
      const key = tag.toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key); out.push(tag);
    }
    return out.slice(0, 28);
  };
  const tagKey = (v) => String(v || "").toLowerCase().replace(/_/g, " ").replace(/\s+/g, " ").trim();
  const uniqueTags = (v) => {
    const seen = new Set(), out = [];
    for (const raw of (Array.isArray(v) ? v : String(v || "").split(/[,，\n]+/))) {
      const t = txt(raw, 160).replace(/\s+/g, " "); const k = tagKey(t);
      if (!k || seen.has(k)) continue; seen.add(k); out.push(t);
    }
    return out;
  };

  function createProject(input = {}) {
    const stamp = now();
    return {
      schemaVersion: SCHEMA_VERSION,
      id: uid("story"),
      title: txt(input.title || "未命名故事画册", 100),
      brief: txt(input.brief, 5000),
      styleId: txt(input.styleId || "anime-cel", 80),
      aspect: txt(input.aspect || "3:4", 12),
      createdAt: stamp, updatedAt: stamp, revision: 1,
      settings: { pageCountHint: input.pageCountHint ? clampInt(input.pageCountHint, 1, MAX_PAGES, 5) : null, readingDirection: "ltr", titleSource: input.title ? "user" : "ai" },
      render: { preset: input.preset === "draft" ? "draft" : "standard", candidateCount: clampInt(input.candidateCount || 1, 1, 4, 1), lastSeed: null },
      characters: (Array.isArray(input.characters) ? input.characters : []).slice(0, MAX_CHARACTERS).map(normalizeCharacter),
      pages: [], status: "idea",
    };
  }

  function normalizeCharacter(c) {
    return {
      id: txt(c.id || uid("char"), 80), name: txt(c.name || c.zh || c.canonical || "未命名角色", 100),
      canonical: txt(c.canonical || c.tag || "", 140), work: txt(c.work || "", 140), zh: txt(c.zh || c.name || "", 100),
      kind: ["creature", "object"].includes(c.kind) ? c.kind : (c.kind && c.kind !== "character" ? "creature" : "character"),
      appearance: listTags(c.appearance || c.tags || []), aliases: Array.from(new Set([c.name, c.zh, c.canonical, ...(c.aliases || [])].map((x) => txt(x, 140)).filter(Boolean))),
      source: ["catalog", "ai", "user"].includes(c.source) ? c.source : "user",
      locked: c.locked !== false, needsReview: Boolean(c.needsReview),
    };
  }

  function createPage(ordinal = 1) {
    return {
      id: uid("page"), title: `第 ${ordinal} 页`, summary: "", beats: [],
      cast: [], setting: "", timeLight: "", mood: "", action: "", expression: "", camera: "full body, from front", notes: "",
      locked: false, stale: false,
      keywords: { status: "empty", draft: "", prompt: "", negative: "", notes: "", manual: false, updatedAt: null, revision: 0 },
      generation: { status: "idle", error: "", updatedAt: null },
      candidates: [], adoptedCandidateId: null, approved: false,
    };
  }

  function normalizeBeat(v) {
    if (v && typeof v === "object") return { id: txt(v.id || uid("beat"), 80), text: txt(v.text || v.summary || v.beat, 320) };
    return { id: uid("beat"), text: txt(v, 320) };
  }
  function normalizeCast(v, characters) {
    const name = txt(v?.name || v?.character || v?.characterId || "", 140);
    const ch = characters.find((x) => [x.id, x.name, x.zh, x.canonical, ...(x.aliases || [])].some((a) => a && a.toLowerCase() === name.toLowerCase()));
    return { characterId: ch ? ch.id : "", costume: txt(v?.costume || v?.outfit || "", 500), state: txt(v?.state || v?.condition || "", 300), instances: clampInt(v?.instances || 1, 1, 6, 1) };
  }

  /** Validate and normalize an AI/repaired outline. Authoritative catalog characters win. */
  function normalizeOutline(raw, project) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.pages)) throw new Error("大纲缺少 pages 数组");
    const next = clone(project); const warnings = [];
    if (raw.title && next.settings.titleSource !== "user") next.title = txt(raw.title, 100) || next.title;
    // 只接受用户故事里确实出现的“新实体”。本地小模型常把“泳镜、毛巾、夏日穿搭”
    // 误列为角色；它们不是人，也不是新的生物角色，绝不能进入 cast 被注入成第二个人。
    // 非角色库人物/生物必须由用户在 brief 中明确提出名字（如“史莱姆”），且不能是道具类 object。
    for (const incoming of (Array.isArray(raw.characters) ? raw.characters : []).slice(0, MAX_CHARACTERS)) {
      const name = txt(incoming.name || incoming.zh || incoming.canonical, 100); if (!name) continue;
      if (next.characters.some((c) => [c.name, c.zh, c.canonical, ...(c.aliases || [])].some((a) => a && a.toLowerCase() === name.toLowerCase()))) continue;
      const kind = String(incoming.kind || "character").toLowerCase();
      const briefLower = String(next.brief || "").toLowerCase();
      // 小模型常把“史莱姆”这类中文生物名换成英文 Blue Slime。只对明确的非人生物做
      // 常见跨语言同义识别；衣服、道具(object)和未在故事里出现的路人/人形仍一律拒绝。
      const creatureAliases = [["slime", ["史莱姆", "黏液怪"]], ["dragon", ["龙"]], ["cat", ["猫"]], ["dog", ["狗"]], ["fox", ["狐狸"]], ["rabbit", ["兔"]], ["bird", ["鸟"]], ["robot", ["机器人"]], ["fairy", ["妖精", "精灵"]], ["ghost", ["幽灵", "鬼魂"]], ["whale", ["鲸鱼", "鲸"]]];
      const translatedCreature = kind !== "character" && kind !== "object" && name.length <= 40 && creatureAliases.some(([en, zh]) => name.toLowerCase().includes(en) && zh.some((word) => briefLower.includes(word)));
      if (kind === "object" || !(briefLower.includes(name.toLowerCase()) || translatedCreature)) { warnings.push(`已忽略模型拟造的角色/道具条目：${name}`); continue; }
      if (!next.characters.some((c) => c.name.toLowerCase() === name.toLowerCase())) next.characters.push(normalizeCharacter({ ...incoming, name, kind, source: "ai", needsReview: true }));
    }
    const pages = raw.pages.slice(0, MAX_PAGES).map((p, pi) => {
      const page = createPage(pi + 1);
      page.title = txt(p.title, 120) || `第 ${pi + 1} 页`;
      page.summary = txt(p.summary || p.plot, 900);
      page.beats = (Array.isArray(p.beats) ? p.beats : String(p.beats || "").split(/\n+/).filter(Boolean)).slice(0, MAX_BEATS).map(normalizeBeat).filter((b) => b.text);
      page.cast = (Array.isArray(p.cast) ? p.cast : []).slice(0, 10).map((c) => normalizeCast(c, next.characters)).filter((c) => c.characterId);
      const seenCast = new Set();
      page.cast = page.cast.filter((c) => { if (seenCast.has(c.characterId)) return false; seenCast.add(c.characterId); return true; });
      page.setting = txt(p.setting, 500); page.timeLight = txt(p.timeLight, 300); page.mood = txt(p.mood, 200);
      page.action = txt(p.action, 500); page.expression = txt(p.expression, 300);
      page.camera = txt(p.camera || "full body, from front", 300); page.notes = txt(p.notes || p.imageIdea, 500);
      return page;
    });
    if (!pages.length) throw new Error("AI 没有给出任何页面");
    if (Array.isArray(raw.pages) && raw.pages.length > MAX_PAGES) warnings.push(`页数超过上限，仅保留前 ${MAX_PAGES} 页`);
    next.pages = pages; next.status = "outlined"; next.updatedAt = now(); next.revision += 1;
    for (const c of next.characters) if (c.source !== "catalog") c.needsReview = true;
    for (const page of next.pages) if (!page.cast.length) warnings.push(`第 ${next.pages.indexOf(page) + 1} 页没有绑定角色`);
    return { project: next, warnings };
  }

  /** Validate persisted project and fill missing fields from older drafts. */
  function ensureProject(input) {
    if (!input || typeof input !== "object") throw new Error("无效的故事项目");
    const p = clone(input);
    p.schemaVersion = clampInt(p.schemaVersion, 1, SCHEMA_VERSION, 1);
    p.id = txt(p.id, 80) || uid("story"); p.title = txt(p.title, 100) || "未命名故事画册"; p.brief = txt(p.brief, 5000);
    p.styleId = txt(p.styleId || "anime-cel", 80); p.aspect = txt(p.aspect || "3:4", 12);
    p.characters = (Array.isArray(p.characters) ? p.characters : []).slice(0, MAX_CHARACTERS).map(normalizeCharacter);
    p.settings = { pageCountHint: clampInt(p.settings?.pageCountHint || 5, 1, MAX_PAGES, 5), readingDirection: "ltr", titleSource: "ai", ...(p.settings || {}) };
    p.render = { preset: p.render?.preset === "draft" ? "draft" : "standard", candidateCount: clampInt(p.render?.candidateCount || 1, 1, 4, 1), lastSeed: p.render?.lastSeed ?? null };
    p.pages = (Array.isArray(p.pages) ? p.pages : []).slice(0, MAX_PAGES).map((raw, i) => {
      const page = { ...createPage(i + 1), ...raw };
      page.id = txt(page.id, 80) || uid("page"); page.title = txt(page.title, 120);
      page.beats = (Array.isArray(page.beats) ? page.beats : []).map(normalizeBeat).filter((b) => b.text);
      page.cast = (Array.isArray(page.cast) ? page.cast : []).map((c) => ({ characterId: txt(c.characterId, 80), costume: txt(c.costume, 500), state: txt(c.state, 300), instances: clampInt(c.instances || 1, 1, 6, 1) })).filter((c) => p.characters.some((ch) => ch.id === c.characterId));
      page.keywords = { status: "empty", draft: "", prompt: "", negative: "", notes: "", manual: false, updatedAt: null, revision: 0, ...(raw.keywords || {}) };
      page.generation = { status: "idle", error: "", updatedAt: null, ...(raw.generation || {}) };
      page.candidates = Array.isArray(raw.candidates) ? raw.candidates : []; page.adoptedCandidateId = raw.adoptedCandidateId || null; page.approved = Boolean(raw.approved); page.stale = Boolean(raw.stale);
      return page;
    });
    p.status = p.pages.length ? (p.pages.every((pg) => pg.candidates.length) ? "illustrated" : p.pages.some((pg) => pg.keywords.prompt) ? "keywords" : "outlined") : "idea";
    return p;
  }

  function validateProject(p) {
    const errors = [];
    if (!p || typeof p !== "object") return ["项目不是对象"];
    if (p.schemaVersion !== SCHEMA_VERSION) errors.push("schemaVersion 不匹配");
    // 空页面数组允许作为“刚创建、还没生成大纲”的本机草稿持久化；生成大纲时另有非空校验。
    if (!Array.isArray(p.pages)) errors.push("pages 必须是数组");
    if ((p.pages || []).length > MAX_PAGES) errors.push("页数超过上限");
    const pageIds = new Set(), charIds = new Set(p.characters.map((c) => c.id));
    for (const [i, pg] of (p.pages || []).entries()) {
      if (!pg.id || pageIds.has(pg.id)) errors.push(`第${i + 1}页ID缺失或重复`); pageIds.add(pg.id);
      for (const c of pg.cast) if (!charIds.has(c.characterId)) errors.push(`第${i + 1}页引用了未知角色`);
      if (pg.adoptedCandidateId && !pg.candidates.some((c) => c.id === pg.adoptedCandidateId)) errors.push(`第${i + 1}页采用版本不存在`);
    }
    for (const c of p.characters) if (c.source === "catalog" && !c.canonical) errors.push(`角色 ${c.name} 缺少 canonical`);
    return errors;
  }

  function commit(project, reason = "") {
    const p = clone(project); p.updatedAt = now(); p.revision = (Number(p.revision) || 0) + 1; p.lastEditReason = reason; return p;
  }

  /** Conservative invalidation: keep every old image, but mark it and affected downstream work outdated. */
  function markStale(project, { pageId = "", from = 0, mode = "downstream" } = {}) {
    const p = clone(project); let start = clampInt(from, 0, Math.max(0, p.pages.length - 1), 0);
    if (pageId) { const i = p.pages.findIndex((x) => x.id === pageId); if (i < 0) return p; start = mode === "page" ? i : i; }
    else if (mode === "page") return p;
    p.pages.forEach((pg, i) => {
      if (i < start || (mode === "page" && pg.id !== pageId)) return;
      // stale 专指“已有候选图片与当前上游不一致”。尚未出图的页只需 keywords=stale，
      // 不应显示“画面待更新”。旧图即使已满意也保留，只加过期标记。
      if (pg.candidates.length) pg.stale = true;
      if (pg.keywords.status === "ready" || pg.keywords.status === "edited") pg.keywords.status = "stale";
    });
    return commit(p, "invalidate");
  }

  function updatePageField(project, pageId, field, value, mode = "continuity") {
    const p = clone(project), pg = p.pages.find((x) => x.id === pageId); if (!pg) return p;
    if (pg.locked) return p;
    const allowed = ["title", "summary", "setting", "timeLight", "mood", "action", "expression", "camera", "notes"];
    if (!allowed.includes(field)) return p; pg[field] = txt(value, 900); p.pages = p.pages; // snapshot old state for downstream marking
    return markStale(p, { pageId, mode: mode === "page" ? "page" : "downstream" });
  }

  function addBeat(project, pageId, text = "", index = -1) {
    const p = clone(project), pg = p.pages.find((x) => x.id === pageId); if (!pg || pg.locked || pg.beats.length >= MAX_BEATS) return p;
    const beat = normalizeBeat(text || "新的情节节拍"); if (index >= 0 && index <= pg.beats.length) pg.beats.splice(index, 0, beat); else pg.beats.push(beat);
    return markStale(p, { pageId });
  }
  function updateBeat(project, pageId, beatId, text) {
    const p = clone(project), pg = p.pages.find((x) => x.id === pageId); if (!pg || pg.locked) return p;
    const b = pg.beats.find((x) => x.id === beatId); if (!b) return p; b.text = txt(text, 320); return markStale(p, { pageId });
  }
  function removeBeat(project, pageId, beatId) {
    const p = clone(project), pg = p.pages.find((x) => x.id === pageId); if (!pg || pg.locked) return p;
    pg.beats = pg.beats.filter((x) => x.id !== beatId); return markStale(p, { pageId });
  }
  function moveBeat(project, fromPageId, beatId, toPageId, index = -1) {
    const p = clone(project), from = p.pages.findIndex((x) => x.id === fromPageId), to = p.pages.findIndex((x) => x.id === toPageId);
    if (from < 0 || to < 0 || p.pages[from].locked || p.pages[to].locked) return p;
    const b = p.pages[from].beats.find((x) => x.id === beatId); if (!b) return p;
    if (from !== to && p.pages[to].beats.length >= MAX_BEATS) return p;
    p.pages[from].beats = p.pages[from].beats.filter((x) => x.id !== beatId);
    const arr = p.pages[to].beats; if (index >= 0 && index <= arr.length) arr.splice(index, 0, b); else arr.push(b);
    p.pages = markStale(p, { from: Math.min(from, to) === Math.min(from, to) && from < to ? from : Math.min(from, to) }).pages;
    p.pages.forEach((pg, i) => { if (i >= Math.min(from, to)) { if (pg.candidates.length) pg.stale = true; if (["ready", "edited"].includes(pg.keywords.status)) pg.keywords.status = "stale"; } });
    return commit(p, "move-beat");
  }
  function movePage(project, pageId, toIndex) {
    const p = clone(project), from = p.pages.findIndex((x) => x.id === pageId); if (from < 0) return p;
    toIndex = clampInt(toIndex, 0, p.pages.length - 1, from); if (from === toIndex) return p;
    const [pg] = p.pages.splice(from, 1); p.pages.splice(toIndex, 0, pg); p.pages.forEach((x, i) => { x.title = x.title || `第 ${i + 1} 页`; });
    p.pages.forEach((x, i) => { if (i >= Math.min(from, toIndex)) { x.stale = true; if (["ready", "edited"].includes(x.keywords.status)) x.keywords.status = "stale"; } });
    return commit(p, "move-page");
  }
  function addPage(project, afterPageId = "") {
    const p = clone(project); if (p.pages.length >= MAX_PAGES) return p;
    const at = p.pages.findIndex((x) => x.id === afterPageId); const pg = createPage((at >= 0 ? at + 2 : p.pages.length + 1));
    if (at >= 0) p.pages.splice(at + 1, 0, pg); else p.pages.push(pg);
    return commit(p, "add-page");
  }
  function deletePage(project, pageId) {
    const p = clone(project); if (p.pages.length <= 1) return p; p.pages = p.pages.filter((x) => x.id !== pageId); return commit(p, "delete-page");
  }
  function setCharacter(project, characterId, patch) {
    const p = clone(project), c = p.characters.find((x) => x.id === characterId); if (!c) return p;
    for (const key of ["name", "canonical", "work", "kind"]) if (typeof patch[key] === "string") c[key] = txt(patch[key], 160);
    if (patch.appearance) c.appearance = listTags(patch.appearance);
    if (patch.locked != null) c.locked = Boolean(patch.locked); c.needsReview = false;
    // 角色是全项目共享身份：任何改动都使所有页面待重审。
    p.pages.forEach((pg) => { if (pg.candidates.length) pg.stale = true; if (["ready", "edited"].includes(pg.keywords.status)) pg.keywords.status = "stale"; });
    return commit(p, "character");
  }
  function setCast(project, pageId, characterId, patch = {}) {
    const p = clone(project), pg = p.pages.find((x) => x.id === pageId); if (!pg || pg.locked) return p;
    let item = pg.cast.find((x) => x.characterId === characterId);
    if (!item) { if (!p.characters.some((x) => x.id === characterId)) return p; item = { characterId, costume: "", state: "", instances: 1 }; pg.cast.push(item); }
    for (const key of ["costume", "state"]) if (typeof patch[key] === "string") item[key] = txt(patch[key], 500);
    if (patch.instances != null) item.instances = clampInt(patch.instances, 1, 6, 1);
    if (patch.remove) pg.cast = pg.cast.filter((x) => x.characterId !== characterId);
    return markStale(p, { pageId });
  }
  function setPageLock(project, pageId, locked) {
    const p = clone(project), pg = p.pages.find((x) => x.id === pageId); if (pg) pg.locked = Boolean(locked); return commit(p, "lock");
  }

  const BASE_NEGATIVE = ["worst quality", "low quality", "blurry", "jpeg artifacts", "text", "watermark", "signature", "logo", "speech bubble", "comic panel", "border", "bad anatomy", "bad hands", "extra fingers", "missing fingers", "fused fingers", "deformed face", "asymmetrical eyes", "extra limbs", "extra legs", "fused limbs", "wrong hair color", "wrong eye color"];

  function castBlocks(project, page) {
    return page.cast.map((entry) => {
      const ch = project.characters.find((c) => c.id === entry.characterId); if (!ch) return null;
      return { character: ch, entry, identity: ch.canonical ? [ch.canonical, ...ch.appearance] : [...ch.appearance] };
    }).filter(Boolean);
  }

  /** Compose saved AI keyword draft with project-lock identity and style. Only renderer's pure data. */
  function compileKeywords(project, page, draft, styleSpec = null) {
    const base = uniqueTags(draft?.prompt || "").filter((x) => !/[\u3400-\u9fff]/.test(x));
    const styleTags = uniqueTags(styleSpec?.tags || "");
    const blocks = castBlocks(project, page);
    const controlled = new Set(blocks.flatMap((b) => b.identity.map(tagKey)));
    const rest = base.filter((x) => !controlled.has(tagKey(x)));
    const quality = ["masterpiece", "best quality", "very aesthetic", "absurdres", "ultra detailed"];
    const out = [...quality, ...styleTags];
    for (const block of blocks) {
      const n = clampInt(block.entry.instances, 1, 6, 1);
      for (let i = 0; i < n; i += 1) out.push(...block.identity);
      if (block.character.canonical && n >= 2) out.push("identical twins", "same face", "same eye color", "same hairstyle");
    }
    out.push(...rest);
    // Remove only ordinary duplicate tags; preserve intentional repeat groups of the SAME canonical/appearance.
    const repeatKeys = new Set(blocks.filter((b) => b.character.canonical && b.entry.instances >= 2).flatMap((b) => b.identity.map(tagKey)));
    const counts = new Map(), finalTags = [];
    for (const t of out) { const k = tagKey(t); const c = counts.get(k) || 0; if (c && !repeatKeys.has(k)) continue; if (c >= 6) continue; counts.set(k, c + 1); finalTags.push(t); }
    const neg = uniqueTags([...(styleSpec?.negative ? [styleSpec.negative] : []), ...BASE_NEGATIVE, ...(Array.isArray(draft?.negative_additions) ? draft.negative_additions : String(draft?.negative_additions || "").split(","))].join(", "));
    let repeatIdentity = null;
    const canonicalBlocks = blocks.filter((b) => b.character.canonical);
    if (canonicalBlocks.length === 1 && canonicalBlocks[0].entry.instances >= 2) {
      repeatIdentity = { tag: canonicalBlocks[0].character.canonical, count: clampInt(canonicalBlocks[0].entry.instances, 2, 6, 2), identity: canonicalBlocks[0].character.appearance.slice(0, 18) };
    }
    return { prompt: finalTags.join(", "), negative: neg.join(", "), repeatIdentity };
  }

  function saveAiKeywords(project, pageId, draft, styleSpec = null) {
    const p = clone(project), pg = p.pages.find((x) => x.id === pageId); if (!pg) throw new Error("页不存在");
    const d = { prompt: txt(draft?.prompt || draft?.positive || "", 9000), negative_additions: listTags(draft?.negative_additions || draft?.negative || []), notes: txt(draft?.notes, 600) };
    const composed = compileKeywords(p, pg, d, styleSpec);
    pg.keywords = { status: "ready", draft: d.prompt, negativeAdditions: d.negative_additions, prompt: composed.prompt, negative: composed.negative, notes: d.notes, manual: false, updatedAt: now(), revision: (Number(pg.keywords?.revision) || 0) + 1 };
    if (pg.candidates.length) pg.stale = true;
    return { project: commit(p, "keywords-ai"), compiled: composed };
  }
  function saveManualKeywords(project, pageId, prompt, negative = "") {
    const p = clone(project), pg = p.pages.find((x) => x.id === pageId); if (!pg) throw new Error("页不存在");
    const value = txt(prompt, 12000); if (!value) throw new Error("关键词不能为空");
    pg.keywords = { ...pg.keywords, status: "edited", prompt: value, negative: txt(negative, 8000), manual: true, updatedAt: now(), revision: (Number(pg.keywords?.revision) || 0) + 1 };
    // 已生成图片不会删除，但改词后旧图必须标为待重画，避免误以为还是新提示词的结果。
    if (pg.candidates.length) pg.stale = true;
    return commit(p, "keywords-manual");
  }
  function keywordsStale(project, pageId) { const p = project.pages.find((x) => x.id === pageId); return !p || !p.keywords.prompt || p.keywords.status === "stale" || p.stale; }

  function addCandidate(project, pageId, returnedImage, request = {}) {
    const p = clone(project), pg = p.pages.find((x) => x.id === pageId); if (!pg) throw new Error("页不存在");
    const returned = Array.isArray(returnedImage) ? returnedImage : [returnedImage];
    for (const im of returned) {
      if (!im?.name) continue;
      const candidate = { id: uid("cand"), name: txt(im.name, 200), path: txt(im.path, 1000), seed: im.seed ?? request.seed ?? null, createdAt: now(), width: im.width || null, height: im.height || null, prompt: txt(im.prompt || request.prompt || "", 20000), negative: txt(im.negativePrompt || im.negative || request.negative || "", 12000), metadata: { model: im.model || "", lora: im.lora || "", steps: im.steps || null, cfg: im.cfg || null, totalSteps: im.totalSteps || null, style: im.style || p.styleId, preset: request.preset || p.render.preset } };
      pg.candidates.push(candidate);
      if (!pg.adoptedCandidateId) pg.adoptedCandidateId = candidate.id;
    }
    pg.generation = { status: "done", error: "", updatedAt: now() }; pg.stale = false;
    p.status = p.pages.every((x) => x.candidates.length) ? "illustrated" : p.status;
    return commit(p, "generated");
  }
  function setGenerationStatus(project, pageId, status, error = "") {
    const p = clone(project), pg = p.pages.find((x) => x.id === pageId); if (!pg) return p; pg.generation = { status, error: txt(error, 1000), updatedAt: now() }; return commit(p, "generation-status");
  }
  function adoptCandidate(project, pageId, candidateId, approve = false) {
    const p = clone(project), pg = p.pages.find((x) => x.id === pageId); if (!pg || !pg.candidates.some((x) => x.id === candidateId)) return p;
    pg.adoptedCandidateId = candidateId; if (approve) pg.approved = true; p.status = p.pages.every((x) => x.candidates.length) ? "illustrated" : p.status; return commit(p, "adopt-candidate");
  }
  function setApproved(project, pageId, approved) {
    const p = clone(project), pg = p.pages.find((x) => x.id === pageId); if (!pg) return p; pg.approved = Boolean(approved); return commit(p, approved ? "approved" : "unapproved");
  }
  function removeCandidate(project, pageId, candidateId) {
    const p = clone(project), pg = p.pages.find((x) => x.id === pageId); if (!pg) return p;
    pg.candidates = pg.candidates.filter((x) => x.id !== candidateId);
    if (pg.adoptedCandidateId === candidateId) { pg.adoptedCandidateId = pg.candidates[pg.candidates.length - 1]?.id || null; pg.approved = false; }
    return commit(p, "remove-candidate");
  }

  function extractJson(text) {
    const source = String(text || "").replace(/^\uFEFF/, "").trim();
    const objects = [];
    for (let i = 0; i < source.length; i += 1) {
      if (source[i] !== "{") continue;
      let depth = 0, inString = false, escaped = false, end = -1;
      for (let j = i; j < source.length; j += 1) {
        const ch = source[j];
        if (inString) { if (escaped) escaped = false; else if (ch === "\\") escaped = true; else if (ch === '"') inString = false; continue; }
        if (ch === '"') inString = true; else if (ch === "{") depth += 1; else if (ch === "}") { depth -= 1; if (depth === 0) { end = j; break; } }
      }
      if (end < 0) break;
      try { const obj = JSON.parse(source.slice(i, end + 1)); if (obj && typeof obj === "object" && !Array.isArray(obj)) { objects.push(obj); i = end; } } catch {}
    }
    if (!objects.length) throw new Error("AI 返回中没有可解析的 JSON 对象");
    return objects[objects.length - 1];
  }

  function characterPrompt(project) {
    if (!project.characters.length) return "（未提供角色档案；不得凭空指定已有作品角色）";
    return project.characters.map((c) => `- id=${c.id} 名称=${c.name}${c.kind !== "character" ? ` 类型=${c.kind}` : ""}${c.canonical ? ` CANONICAL=${c.canonical} work=${c.work}` : " 非角色库原创/生物"}；稳定外观：${c.appearance.join(", ") || "未填写（提醒用户补充）"}`).join("\n");
  }
  function buildOutlineMessages(project) {
    const sys = [
      "你是 Lumen Studio Flow 的本地连环画编剧。只输出一个合法 JSON 对象，不要 Markdown，不要解释。",
      "作品形式：无字连环画，一页=一张完整单幅插画。不做漫画分格，不要求任何气泡、对白、旁白、拟声词、字幕或图中文字。",
      "任务：根据用户故事写有起承转合的分页大纲。每页只表现一个清晰时刻，避免同一页塞入前后两幕。保持事件因果、时间、地点、服装和临时状态（湿发、毛巾、史莱姆形态等）跨页延续。",
      "角色库给出的 CANONICAL 和稳定外观是权威，不得改发色瞳色、不得把原创角色猜成其他作品。服装/临时状态不能覆盖稳定外观。非人生物要固定其颜色、形状、材质等外观，后续按剧情变化。",
      "字段要求：title 中文标题；summary 中文本页剧情；beats 中文短句数组（可在不同页间移动的小事件）；cast 为出场实体数组，name 必须用角色名，costume 是中文本页衣着，state 是中文本页可见的临时状态（没有则空），instances 是实例数默认1；setting/timeLight/mood/action/expression/camera/notes 都用简洁中文（camera 可含 full body, from front 等英文景别）。",
      "characters 只列出大纲中需要的实体。已有角色请原样照抄姓名，不要另造 id。新生物/新原创才给 name, kind=creature|object|character, appearance（稳定的英文外观标签数组，例如 round blue slime, translucent jelly body, glossy surface, big simple eyes），source=ai。",
      "请直接按用户要求的页数完成整个故事，不要输出第2个JSON。JSON 结构：",
      JSON.stringify({ title: "标题", characters: [{ name: "新实体名（已有角色可省略）", kind: "creature", appearance: ["stable english appearance tags"] }], pages: [{ title: "本页标题", summary: "本页发生什么", beats: ["小事件1", "小事件2"], cast: [{ name: "角色名", costume: "本页衣着", state: "本页临时状态", instances: 1 }], setting: "地点", timeLight: "时间与光线", mood: "氛围", action: "动作", expression: "表情", camera: "full body, from front", notes: "这一页怎么画，不要写任何需出现在图上的文字" }] }),
    ].join("\n");
    const user = [`【故事原始想法】\n${project.brief || "（空）"}`, `【页数】${project.settings.pageCountHint || "由你根据情节决定，建议3到8页，不要超过12页"}页`, `【项目角色事实（权威）】\n${characterPrompt(project)}`, "请现在编写完整大纲。仅在角色表确有必要时添加新实体；普通衣物、道具不要误列为角色。"];
    return [{ role: "system", content: sys }, { role: "user", content: user.join("\n\n") }];
  }

  function buildKeywordMessages(project, pageId) {
    const idx = project.pages.findIndex((x) => x.id === pageId), page = project.pages[idx]; if (!page) throw new Error("页不存在");
    const previous = project.pages[idx - 1], next = project.pages[idx + 1];
    const sys = [
      "你是本地 Anima 生图提示词改编员。只输出一个 JSON：{\"prompt\":\"英文逗号标签\",\"negative_additions\":[\"少量英文补充负面词\"],\"notes\":\"中文简短说明\"}。不要 Markdown，不要解释 JSON 外的文字。",
      "这一页最终只画一张单幅完整画面，不是拼图、漫画格或角色设定表。禁止任何可见文字：no text, no speech bubble, no caption, no letters, no watermark。",
      "只输出当前页当刻，不要把上一页/下一页的动作、服装、地点混进同一张图。相邻页仅用于理解衔接，不是让当前页画多场景。",
      "角色稳定外观由程序权威注入；你的 prompt 必须明确写出本页每个实体的当前衣着、动作、表情、互动、地点、时间光线、镜头、构图。衣着随页可不同，但绝不能改稳定发色、瞳色、种族、年龄或换画师/画风。用户大纲写头发湿了、披毛巾、史莱姆变形等临时状态必须服从；已换掉的衣服不能再写回来。",
      "角色名请写对应 canonical（若由程序给出）；非人生物用固定英文外观描述其本页当前形态和颜色、材质。双人/互动画面要明确左右位置和谁接触谁，便于正确绑定。",
      "prompt 用约35–75个不重复英文boooru风格标签（自然短语可以），涵盖：镜头景别、角色及衣着/动作/表情/互动、道具、背景、天气/光照、氛围。不要写任何中文、Markdown、括号说明、画面文字。negative_additions 最多8项，只写当前页特有风险（如多余触手/融合肢体）；通用质量与画风负面由程序生成。",
    ].join("\n");
    const cast = castBlocks(project, page).map((b) => `- ${b.character.name}${b.character.canonical ? ` = ${b.character.canonical}` : " (AI创作实体)"}。稳定身份：${b.character.appearance.join(", ") || "未提供"}；本页衣着：${b.entry.costume || "大纲未指定，选适合场景的简洁衣着"}；本页临时状态：${b.entry.state || "无"}；本页实例数：${b.entry.instances}`).join("\n");
    const user = [`【全册锁定画风】${project.styleId}（不要在页面级换风格）`, `【项目角色档案】\n${characterPrompt(project)}`, `【当前是第 ${idx + 1}/${project.pages.length} 页｜${page.title}】`, `剧情摘要：${page.summary || "（未填）"}`, `情节节拍：${page.beats.map((b) => b.text).join("；") || "（无）"}`, `本页出场与状态：\n${cast || "（没有绑定角色，只画环境/空镜，不新增角色）"}`, `地点：${page.setting || "（未指定）"}；时间光线：${page.timeLight || "（未指定）"}；氛围：${page.mood || "（未指定）"}`, `动作：${page.action || "按摘要"}; 表情：${page.expression || "自然"}；镜头：${page.camera || "full body, from front"}；画面建议：${page.notes || "无"}`, previous ? `【仅参考衔接，禁止画进当前图】上一页梗概：${previous.summary}` : "【本页是第1页】", next ? `【仅参考衔接，禁止画进当前图】下一页目标：${next.summary}` : "【本页是最后一页】", "现在只输出当前页这一张图的 JSON 提示词。"];
    return [{ role: "system", content: sys }, { role: "user", content: user.join("\n\n") }];
  }
  function buildKeywordRepairRequest(project,pageId,issue){ return [{role:"system",content:"上一轮不符合格式。只输出一个合法 JSON：{\"prompt\":\"英文逗号标签\",\"negative_additions\":[\"英文标签\"],\"notes\":\"中文短说明\"}。prompt 必须为纯英文标签，40到80项，且只描绘当前页单一画面。"},{role:"user",content:`问题：${issue}\n\n${buildKeywordMessages(project,pageId)[1].content}`}]; }
  function buildKeywordPolishMessages(project,pageId) {
    const base = buildKeywordMessages(project,pageId), page = project.pages.find((x) => x.id === pageId), current = page?.keywords?.prompt || "";
    base[1].content += `\n\n【现有提示词（优化，不是重新猜故事）】\n${current}\n保留大纲已确定的本页主体、衣着、状态、动作与场景；改善标签顺序、构图可读性、手部/互动可画性和一致性，删除矛盾或不属于当前页的旧衣服。返回完整新 JSON。`;
    return base;
  }

  return { SCHEMA_VERSION, MAX_PAGES, MAX_BEATS, uid, txt, clone, now, listTags, uniqueTags, tagKey, createProject, normalizeCharacter, createPage, normalizeOutline, ensureProject, validateProject, commit, markStale, updatePageField, addBeat, updateBeat, removeBeat, moveBeat, movePage, addPage, deletePage, setCharacter, setCast, setPageLock, castBlocks, compileKeywords, saveAiKeywords, saveManualKeywords, keywordsStale, addCandidate, setGenerationStatus, adoptCandidate, setApproved, removeCandidate, extractJson, characterPrompt, buildOutlineMessages, buildKeywordMessages, buildKeywordRepairRequest, buildKeywordPolishMessages, BASE_NEGATIVE };
});
