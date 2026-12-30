/* LUMEN STORY CORE · pure, offline project rules for wordless picture stories.
 * Loaded as a classic renderer script and also require()-able by Node QA/main.
 * No network, DOM, model or filesystem access in this file. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.LumenStoryCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const STYLE_TUNING = (() => {
    try {
      if (typeof module === "object" && module.exports && typeof require === "function") return require("./style-tuning.js");
      return typeof globalThis !== "undefined" ? globalThis.LumenStyleTuning : null;
    } catch {
      return null;
    }
  })();
  const SCHEMA_VERSION = 1;
  const MAX_PAGES = 120;
  const MAX_EXTRAS = 120;
  const MAX_CHARACTERS = 12;
  const MAX_BEATS = 16;
  const IMAGE_EXT = /\.(png|jpe?g|webp)$/i;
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

  // Concrete clothing words used only for continuity hints (never as a rejection list).
  // Longest/most recent mention wins, e.g. “先脱掉外套，后来换上泳装” → swimsuit.
  const WARDROBE_LEXICON = [
    ["泳装", "swimsuit"], ["泳衣", "swimsuit"], ["比基尼", "bikini"], ["潜水服", "wetsuit"], ["水手服", "serafuku"],
    ["校服", "school uniform"], ["制服", "uniform"], ["和服", "kimono"], ["汉服", "hanfu"], ["旗袍", "cheongsam"],
    ["婚纱", "wedding dress"], ["婚服", "wedding attire"], ["晚礼服", "evening gown"], ["连衣裙", "dress"], ["百褶裙", "pleated skirt"],
    ["长裙", "long skirt"], ["短裙", "skirt"], ["半身裙", "skirt"], ["睡裙", "nightgown"], ["睡衣", "pajamas"], ["浴袍", "bathrobe"],
    ["浴巾", "bath towel"], ["围裙", "apron"], ["女仆装", "maid outfit"], ["护士服", "nurse uniform"], ["宇航服", "spacesuit"],
    ["运动服", "tracksuit"], ["篮球服", "basketball jersey"], ["足球服", "football kit"], ["运动裤", "sweatpants"], ["长袍", "robe"],
    ["魔法袍", "wizard robe"], ["披风", "cloak"], ["斗篷", "cape"], ["雨衣", "raincoat"], ["风衣", "trench coat"], ["夹克", "jacket"],
    ["开衫", "cardigan"], ["毛衣", "sweater"], ["卫衣", "hoodie"], ["外套", "coat"], ["大衣", "overcoat"], ["白大褂", "lab coat"],
    ["衬衫", "shirt"], ["T恤", "t-shirt"], ["背心", "tank top"], ["吊带", "camisole"], ["披肩", "shawl"], ["围巾", "scarf"],
    ["领带", "necktie"], ["领结", "bow tie"], ["长筒袜", "stockings"], ["连裤袜", "tights"], ["短袜", "socks"], ["袜子", "socks"],
    ["牛仔裤", "jeans"], ["长裤", "trousers"], ["短裤", "shorts"], ["打底裤", "leggings"], ["手套", "gloves"], ["头盔", "helmet"],
    ["盔甲", "armor"], ["铠甲", "armor"], ["高跟鞋", "high heels"], ["运动鞋", "sneakers"], ["凉鞋", "sandals"], ["拖鞋", "slippers"],
    ["靴子", "boots"], ["帽子", "hat"], ["上衣", "top"], ["赤脚", "barefoot"], ["赤足", "barefoot"],
  ];
  function wardrobeMentions(text) {
    const source = String(text || "").normalize("NFKC"); const found = [];
    for (const [zh, en] of WARDROBE_LEXICON) { const at = source.lastIndexOf(zh); if (at >= 0) found.push({ zh, en, at, end: at + zh.length, length: zh.length }); }
    return found.sort((a, b) => a.end - b.end || a.at - b.at || b.length - a.length);
  }
  function costumeNorm(value) { return String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""); }
  function costumeLibraryAliases(entry) {
    const name = String(entry?.name || ""), parts = name.split(/\s+·\s+/); // history catalogue uses “category · outfit”; modern uses ・ inside one name
    return [...new Set([name, ...(parts.length > 1 ? [parts.slice(1).join(" · ")] : [])].map(costumeNorm).filter((x) => x.length >= 2))];
  }
  function matchCostumeLibrary(costume, catalog) {
    const q = costumeNorm(costume); if (q.length < 2 || !Array.isArray(catalog) || !catalog.length) return null;
    let best = null;
    for (const entry of catalog) {
      const aliases = costumeLibraryAliases(entry);
      // Exact name/alias, or the user wrote the full catalogue name with extra polite words around it.
      const exact = aliases.some((name) => q === name), containsFullName = aliases.some((name) => name.length >= 3 && q.includes(name));
      if (exact || containsFullName) { const score = aliases.reduce((n, a) => Math.max(n, a.length), 0); if (!best || score > best.score) best = { entry, score }; }
    }
    if (!best) return null;
    const english = String(best.entry.keywords || best.entry.prompt || "").split(/[,，]+/).map((x) => x.trim()).filter((x) => x && !/[\u3400-\u9fff]/.test(x)).join(", ").slice(0, 1200);
    return english ? { id: best.entry.id || "", name: best.entry.name, english, matchedBy: "exact-name" } : null;
  }
  function pageWardrobeText(page) { return [page?.summary, page?.action, page?.expression, page?.notes, ...(page?.beats || []).map((b) => b.text || b)].filter(Boolean).join("。"); }
  /**
   * Resolve every cast member's wardrobe for one page. Local costume catalogue hits are only
   * hints; misses are normal and carry an explicit translate/infer instruction to the model.
   */
  function resolveCostumeGuide(project, page, styleInfo = {}) {
    const idx = project.pages.findIndex((x) => x.id === page.id), catalog = Array.isArray(styleInfo?.costumeCatalog) ? styleInfo.costumeCatalog : [];
    const currentText = pageWardrobeText(page), currentMention = wardrobeMentions(currentText).pop() || null;
    const guideFor = (block) => {
      const original = txt(block.entry.costume || "", 500), manual = page.refs?.costume?.name || "";
      if (original) {
        const hit = matchCostumeLibrary(original, catalog);
        if (hit) return { characterId: block.character.id, characterName: block.character.name, characterKind: block.character.kind, original, source: "library-hit", libraryId: hit.id, libraryName: hit.name, english: hit.english, manualReference: manual, guidance: `衣着原文「${original}」。本地服装库命中「${hit.name}」，英文参考：${hit.english}。只采纳与原文相符的部件与颜色，不可添加无关配件或覆盖角色稳定外观。` };
        return { characterId: block.character.id, characterName: block.character.name, characterKind: block.character.kind, original, source: "explicit-unmatched", manualReference: manual, guidance: `衣着原文「${original}」。本地服装库未收录此服装——这是正常情况，不是错误，绝不能停止、拒绝或省略。请直接把原文忠实翻译/意译为英文提示词，保留颜色、款式、材质、层叠、配饰及未着衣物的原意；禁止擅自换成无关库服装或添加原文没有的衣物。` };
      }
      if (currentMention) {
        const at = currentText.lastIndexOf(currentMention.zh), from = currentText.slice(Math.max(0, at - 28), Math.min(currentText.length, currentMention.end + 24));
        return { characterId: block.character.id, characterName: block.character.name, characterKind: block.character.kind, original: "", source: "plot-inferred", inferredEnglish: currentMention.en, inferredCue: currentMention.zh, manualReference: manual, guidance: `本页未单列服装，但当前情节明确出现衣装线索「${currentMention.zh}」（上下文：…${from}…），据此推断英文为 ${currentMention.en}。请把该衣着自然写入 prompt，若原文同时描述多件衣物则保留相关部件。` };
      }
      let inherited = null;
      for (let j = idx - 1; j >= 0 && !inherited; j -= 1) {
        const prior = project.pages[j], priorEntry = (prior.cast || []).find((c) => c.characterId === block.character.id);
        if (priorEntry?.costume?.trim()) { inherited = { fromPage: j + 1, kind: "previous-costume", original: priorEntry.costume.trim(), english: "" }; break; }
        const mention = wardrobeMentions(pageWardrobeText(prior)).pop();
        if (mention) inherited = { fromPage: j + 1, kind: "previous-plot", original: mention.zh, english: mention.en };
      }
      if (inherited) {
        const hit = inherited.kind === "previous-costume" ? matchCostumeLibrary(inherited.original, catalog) : null;
        const english = inherited.english || hit?.english || "";
        return { characterId: block.character.id, characterName: block.character.name, characterKind: block.character.kind, original: "", source: "continuity-inferred", inheritedFromPage: inherited.fromPage, inheritedOriginal: inherited.original, inferredEnglish: english, manualReference: manual, guidance: `本页未填写衣着。连续性推断：沿用第 ${inherited.fromPage} 页的${inherited.kind === "previous-costume" ? "衣着" : "情节衣装线索"}「${inherited.original}」${english ? `，参考英文：${english}` : ""}。除非本页摘要/节拍/动作明确写了换装或脱衣，否则本页必须以此为基础继续，不能忘记衣服；如果本页明确换装，则以本页情节的新衣着为准。` };
      }
      return { characterId: block.character.id, characterName: block.character.name, characterKind: block.character.kind, original: "", source: "unspecified", manualReference: manual, guidance: "本页未写服装且前文没有可靠线索。请结合季节、地点、动作和剧情推断一套合理、完整的衣着并明确写进 prompt，不要留空、不要拒绝；不确定的细节选简洁稳妥的款式。" };
    };
    return castBlocks(project, page).map(guideFor);
  }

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
      settings: { pageCountHint: input.pageCountHint ? clampInt(input.pageCountHint, 1, MAX_PAGES, 5) : null, readingDirection: "ltr", titleSource: input.title ? "user" : "ai", adult: { enabled: false, tags: [] } },
      render: { preset: input.preset === "draft" ? "draft" : "standard", candidateCount: clampInt(input.candidateCount || 1, 1, 4, 1), lastSeed: null },
      characters: (Array.isArray(input.characters) ? input.characters : []).slice(0, MAX_CHARACTERS).map(normalizeCharacter),
      pages: [], extras: [], albumOrder: [], status: "idea",
    };
  }

  function normalizeCharacter(c) {
    const originalLantern = String(c.canonical || c.tag || "").toLowerCase() === "lan deng (lantern in the deep)";
    return {
      id: txt(c.id || uid("char"), 80), name: txt(c.name || c.zh || c.canonical || "未命名角色", 100),
      canonical: txt(c.canonical || c.tag || "", 140), work: txt(c.work || "", 140), zh: txt(c.zh || c.name || "", 100),
      kind: ["creature", "object"].includes(c.kind) ? c.kind : (c.kind && c.kind !== "character" ? "creature" : "character"),
      appearance: listTags(c.appearance || c.tags || []), aliases: Array.from(new Set([c.name, c.zh, c.canonical, ...(c.aliases || [])].map((x) => txt(x, 140)).filter(Boolean))),
      source: ["catalog", "ai", "user"].includes(c.source) ? c.source : "user",
      locked: c.locked !== false, needsReview: Boolean(c.needsReview),
      // Lumen's own adult persona is depicted as an adult woman in photoreal reinterpretations.
      // Never let a language model re-age the character into a child because of a short bob/androgynous look.
      adultPresentation: originalLantern || c.adultPresentation === true, presentation: originalLantern ? "adult woman" : txt(c.presentation || "", 80),
    };
  }

  function createPage(ordinal = 1) {
    return {
      id: uid("page"), title: `第 ${ordinal} 页`, summary: "", beats: [],
      cast: [], setting: "", timeLight: "", mood: "", action: "", expression: "", camera: "full body, from front", notes: "",
      locked: false, stale: false, refs: { pose: null, costume: null },
      keywords: { status: "empty", draft: "", prompt: "", negative: "", notes: "", manual: false, updatedAt: null, revision: 0 },
      generation: { status: "idle", error: "", updatedAt: null },
      candidates: [], adoptedCandidateId: null, approved: false,
    };
  }

  function normalizeExtra(raw) {
    if (!raw || typeof raw !== "object") return null;
    const path = txt(raw.path, 2000);
    const name = txt(raw.name || path.split(/[\\/]/).pop() || "", 240);
    if (!path || !name || !IMAGE_EXT.test(name)) return null;
    return {
      id: txt(raw.id || uid("extra"), 80),
      title: txt(raw.title || name.replace(/\.[^.]+$/, "") || "外部画面", 160),
      name,
      path,
      width: clampInt(raw.width || 0, 0, 20000, 0),
      height: clampInt(raw.height || 0, 0, 20000, 0),
      addedAt: txt(raw.addedAt || now(), 40),
    };
  }

  /** Candidate images are individually orderable album frames. A page with candidates
   * has one token per candidate; an empty page keeps a placeholder page token. */
  function candidateFrameToken(pageId, candidateId) { return `candidate:${pageId}:${candidateId}`; }

  function candidateFrameMap(project) {
    const frames = new Map(), byPage = new Map();
    for (const page of (project?.pages || [])) {
      const candidates = (Array.isArray(page?.candidates) ? page.candidates : []).filter((c) => c && c.id);
      const current = candidates.filter((c) => !candidateIsOutdated(project, page, c));
      const old = candidates.filter((c) => candidateIsOutdated(project, page, c));
      const ordered = [...current.filter((c) => c.id === page.adoptedCandidateId), ...current.filter((c) => c.id !== page.adoptedCandidateId), ...old];
      const tokens = ordered.map((candidate) => candidateFrameToken(page.id, candidate.id));
      byPage.set(page.id, tokens);
      tokens.forEach((token, index) => frames.set(token, { page, candidate: ordered[index] }));
    }
    return { frames, byPage };
  }

  /** The visual album order is independent of the narrative page order. It expands
   * old page-level albumOrder entries into individual candidate frames, preserves
   * free frame ordering, ignores invalid tokens, and appends missing frames deterministically. */
  function orderedAlbumIds(project) {
    const pages = new Map((project?.pages || []).map((pg) => [pg.id, pg]));
    const extras = new Map((project?.extras || []).map((x) => [x.id, x]));
    const { frames, byPage } = candidateFrameMap(project);
    const raw = (Array.isArray(project?.albumOrder) ? project.albumOrder : []).map((id) => txt(id, 300));
    const rawFrames = new Set(raw.filter((id) => frames.has(id)));
    const pagesWithRawFrames = new Set([...rawFrames].map((id) => frames.get(id).page.id));
    const out = [], seen = new Set();
    const push = (id) => { if (!id || seen.has(id)) return; seen.add(id); out.push(id); };
    for (const id of raw) {
      if (frames.has(id)) { push(id); continue; }
      if (extras.has(id)) { push(id); continue; }
      if (!pages.has(id)) continue;
      const tokens = byPage.get(id) || [];
      if (!tokens.length) { push(id); continue; }
      // A legacy page token expands to all candidate frames at that exact slot.
      // If explicit candidate tokens for this page already exist, the legacy page
      // token is redundant and must not duplicate those frames.
      if (!pagesWithRawFrames.has(id)) tokens.forEach(push);
    }
    const pageOwned = (id) => frames.has(id) || pages.has(id);
    const insertAfterLastPageOwned = (values) => {
      let at = -1;
      for (let i = 0; i < out.length; i += 1) if (pageOwned(out[i])) at = i;
      if (at < 0) out.push(...values); else out.splice(at + 1, 0, ...values);
    };
    for (const page of (project?.pages || [])) {
      const tokens = byPage.get(page.id) || [];
      if (!tokens.length) {
        if (!seen.has(page.id)) { insertAfterLastPageOwned([page.id]); seen.add(page.id); }
        continue;
      }
      const missing = tokens.filter((token) => !seen.has(token));
      if (!missing.length) continue;
      let after = -1;
      for (let i = 0; i < out.length; i += 1) if (tokens.includes(out[i])) after = i;
      if (after < 0) insertAfterLastPageOwned(missing);
      else out.splice(after + 1, 0, ...missing);
      missing.forEach((token) => seen.add(token));
    }
    for (const id of extras.keys()) if (!seen.has(id)) push(id);
    return out;
  }

  function albumEntries(project) {
    const pages = new Map((project?.pages || []).map((pg) => [pg.id, pg]));
    const extras = new Map((project?.extras || []).map((x) => [x.id, x]));
    const { frames } = candidateFrameMap(project);
    return orderedAlbumIds(project).map((id, index) => {
      if (frames.has(id)) {
        const frame = frames.get(id);
        return { kind: "candidate", id, index, page: frame.page, pageId: frame.page.id, candidate: frame.candidate, candidateId: frame.candidate.id };
      }
      if (pages.has(id)) return { kind: "page", id, index, page: pages.get(id) };
      if (extras.has(id)) return { kind: "extra", id, index, extra: extras.get(id) };
      return null;
    }).filter(Boolean);
  }

  /** Re-assign contiguous page-frame blocks to the (possibly reordered) narrative pages.
   * Extras keep their visual slots. If the user has interleaved candidate frames across
   * pages, the custom candidate order wins and narrative page moves leave it untouched. */
  function syncAlbumPageSlots(p) {
    const extras = new Set((p.extras || []).map((x) => x.id));
    const { frames } = candidateFrameMap(p);
    const pageOfToken = (id) => frames.get(id)?.page.id || (p.pages.some((pg) => pg.id === id) ? id : "");
    const blocks = [];
    for (const id of orderedAlbumIds(p)) {
      if (extras.has(id)) { blocks.push({ type: "extra", token: id }); continue; }
      const pageId = pageOfToken(id); if (!pageId) continue;
      const last = blocks[blocks.length - 1];
      if (last && last.type === "page" && last.pageId === pageId) last.tokens.push(id);
      else blocks.push({ type: "page", pageId, tokens: [id] });
    }
    const pageBlocks = blocks.filter((block) => block.type === "page");
    const pageIds = (p.pages || []).map((pg) => pg.id);
    if (pageBlocks.length !== pageIds.length || new Set(pageBlocks.map((block) => block.pageId)).size !== pageIds.length) return p;
    const byId = new Map(pageBlocks.map((block) => [block.pageId, block])); let pi = 0; const next = [];
    for (const block of blocks) {
      if (block.type === "extra") next.push(block.token);
      else next.push(...(byId.get(pageIds[pi++])?.tokens || []));
    }
    p.albumOrder = orderedAlbumIds({ ...p, albumOrder: next });
    return p;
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
  function normalizeOutline(raw, project, options = {}) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.pages)) throw new Error("大纲缺少 pages 数组");
    const next = clone(project); const warnings = [];
    const startIndex = Math.max(0, Math.min(MAX_PAGES, Number(options.startIndex) || 0));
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
    const remaining = Math.max(0, MAX_PAGES - startIndex);
    const pages = raw.pages.slice(0, remaining).map((p, pi) => {
      const ordinal = startIndex + pi + 1;
      const page = createPage(ordinal);
      page.title = txt(p.title, 120) || `第 ${ordinal} 页`;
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
    if (Array.isArray(raw.pages) && raw.pages.length > remaining) warnings.push(`本次页数超过可容纳上限，仅保留到第 ${MAX_PAGES} 页`);
    next.pages = startIndex > 0 ? [...(next.pages || []), ...pages] : pages;
    if (next.pages.length > MAX_PAGES) next.pages = next.pages.slice(0, MAX_PAGES);
    next.extras = Array.isArray(next.extras) ? next.extras : [];
    // A full AI re-outline replaces every old page, so old pages no longer hold visual
    // slots. Keep inserted external frames and show the new pages in narrative order.
    // Incremental continuation preserves the user's custom album order instead.
    next.albumOrder = startIndex > 0
      ? orderedAlbumIds(next)
      : [...next.pages.map((pg) => pg.id), ...next.extras.map((x) => x.id)];
    next.status = "outlined"; next.updatedAt = now(); next.revision += 1;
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
    p.settings.adult = { enabled: p.settings.adult?.enabled === true, tags: uniqueTags(p.settings.adult?.tags || []) };
    p.render = { preset: p.render?.preset === "draft" ? "draft" : "standard", candidateCount: clampInt(p.render?.candidateCount || 1, 1, 4, 1), lastSeed: p.render?.lastSeed ?? null };
    p.pages = (Array.isArray(p.pages) ? p.pages : []).slice(0, MAX_PAGES).map((raw, i) => {
      const page = { ...createPage(i + 1), ...raw };
      page.id = txt(page.id, 80) || uid("page"); page.title = txt(page.title, 120);
      page.beats = (Array.isArray(page.beats) ? page.beats : []).map(normalizeBeat).filter((b) => b.text);
      page.cast = (Array.isArray(page.cast) ? page.cast : []).map((c) => ({ characterId: txt(c.characterId, 80), costume: txt(c.costume, 500), state: txt(c.state, 300), instances: clampInt(c.instances || 1, 1, 6, 1) })).filter((c) => p.characters.some((ch) => ch.id === c.characterId));
      page.keywords = { status: "empty", draft: "", prompt: "", negative: "", notes: "", manual: false, updatedAt: null, revision: 0, ...(raw.keywords || {}) };
      page.generation = { status: "idle", error: "", updatedAt: null, ...(raw.generation || {}) };
      page.refs = { pose: raw.refs?.pose ? { id: txt(raw.refs.pose.id, 120), name: txt(raw.refs.pose.name, 240), promptEnglish: txt(raw.refs.pose.promptEnglish, 1800) } : null, costume: raw.refs?.costume ? { id: txt(raw.refs.costume.id, 120), name: txt(raw.refs.costume.name, 300), promptEnglish: txt(raw.refs.costume.promptEnglish, 2400) } : null };
      page.candidates = Array.isArray(raw.candidates) ? raw.candidates : []; page.adoptedCandidateId = raw.adoptedCandidateId || null; page.approved = Boolean(raw.approved); page.stale = Boolean(raw.stale);
      return page;
    });
    p.extras = [];
    const extraIds = new Set();
    for (const raw of (Array.isArray(input.extras) ? input.extras : []).slice(0, MAX_EXTRAS * 2)) {
      const extra = normalizeExtra(raw);
      if (!extra || extraIds.has(extra.id) || p.pages.some((pg) => pg.id === extra.id)) continue;
      extraIds.add(extra.id); p.extras.push(extra);
      if (p.extras.length >= MAX_EXTRAS) break;
    }
    p.albumOrder = orderedAlbumIds({ ...p, albumOrder: Array.isArray(input.albumOrder) ? input.albumOrder : [] });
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
    if (!Array.isArray(p.extras)) errors.push("extras 必须是数组");
    if (p.extras && p.extras.length > MAX_EXTRAS) errors.push("外部画面超过上限");
    const extraIds = new Set();
    for (const [i, extra] of (p.extras || []).entries()) {
      if (!extra.id || extraIds.has(extra.id) || pageIds.has(extra.id)) errors.push(`第${i + 1}张外部画面ID缺失或重复`);
      extraIds.add(extra.id);
      if (!extra.path || !IMAGE_EXT.test(extra.name || "")) errors.push(`第${i + 1}张外部画面路径无效`);
    }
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
    syncAlbumPageSlots(p);
    p.pages.forEach((x, i) => { if (i >= Math.min(from, toIndex)) { x.stale = true; if (["ready", "edited"].includes(x.keywords.status)) x.keywords.status = "stale"; } });
    return commit(p, "move-page");
  }
  function addPage(project, afterPageId = "") {
    const p = clone(project); if (p.pages.length >= MAX_PAGES) return p;
    const at = p.pages.findIndex((x) => x.id === afterPageId); const pg = createPage((at >= 0 ? at + 2 : p.pages.length + 1));
    if (at >= 0) p.pages.splice(at + 1, 0, pg); else p.pages.push(pg);
    const order = orderedAlbumIds(p).filter((id) => id !== pg.id);
    const { frames } = candidateFrameMap(p);
    const pageOf = (id) => frames.get(id)?.page.id || (p.pages.some((x) => x.id === id) ? id : "");
    const lastSlotOfPage = (pageId) => { for (let i = order.length - 1; i >= 0; i -= 1) if (pageOf(order[i]) === pageId) return i; return -1; };
    if (at >= 0) {
      const anchor = lastSlotOfPage(afterPageId);
      if (anchor >= 0) order.splice(anchor + 1, 0, pg.id);
      else order.push(pg.id);
    } else {
      const lastPage = p.pages[p.pages.length - 2]?.id || "";
      const slot = lastPage ? lastSlotOfPage(lastPage) : -1;
      if (slot >= 0) order.splice(slot + 1, 0, pg.id); else order.push(pg.id);
    }
    p.albumOrder = orderedAlbumIds({ ...p, albumOrder: order });
    return commit(p, "add-page");
  }
  function deletePage(project, pageId) {
    const p = clone(project); if (p.pages.length <= 1) return p; p.pages = p.pages.filter((x) => x.id !== pageId);
    p.albumOrder = orderedAlbumIds(p);
    return commit(p, "delete-page");
  }

  /** Insert external images (already copied into the project folder by main) into the album.
   * These frames have no keywords/generation state and never mark story pages stale. */
  function addExtras(project, records) {
    const p = clone(project);
    p.extras = Array.isArray(p.extras) ? p.extras : [];
    const have = new Set(p.extras.map((x) => x.id));
    let changed = false;
    for (const raw of (Array.isArray(records) ? records : [records]).slice(0, MAX_EXTRAS)) {
      const extra = normalizeExtra(raw);
      if (!extra || have.has(extra.id) || p.pages.some((pg) => pg.id === extra.id)) continue;
      if (p.extras.length >= MAX_EXTRAS) break;
      have.add(extra.id); p.extras.push(extra); changed = true;
    }
    if (!changed) return p;
    p.albumOrder = orderedAlbumIds(p);
    return commit(p, "add-extras");
  }

  /** Remove an external frame from the album. The copied local file is intentionally kept
   * as an undo/history-safe orphan; deleting the story removes the whole project folder. */
  function removeExtra(project, extraId) {
    const p = clone(project); const id = txt(extraId, 80);
    if (!Array.isArray(p.extras) || !p.extras.some((x) => x.id === id)) return p;
    p.extras = p.extras.filter((x) => x.id !== id);
    p.albumOrder = orderedAlbumIds(p).filter((x) => x !== id);
    return commit(p, "remove-extra");
  }

  function setExtraTitle(project, extraId, title) {
    const p = clone(project); const extra = (p.extras || []).find((x) => x.id === extraId);
    if (!extra) return p;
    const next = txt(title, 160) || extra.name.replace(/\.[^.]+$/, "") || "外部画面";
    if (next === extra.title) return p;
    extra.title = next; return commit(p, "extra-title");
  }

  /** Free album sorting. This is presentation-only: it does not touch page content,
   * keywords, candidate files, stale flags, or the narrative pages array. */
  function reorderAlbum(project, itemId, toIndex) {
    const p = clone(project); const id = txt(itemId, 300), order = orderedAlbumIds(p);
    const from = order.indexOf(id); if (from < 0) return p;
    const target = clampInt(toIndex, 0, order.length - 1, from);
    if (from === target) return p;
    order.splice(from, 1); order.splice(target, 0, id);
    p.albumOrder = order;
    return commit(p, "reorder-album");
  }

  /** Place one album frame immediately before/after another visible frame.
   * Used by the order editor when deleted/missing frames are hidden from the UI:
   * hidden tokens keep their stored positions, but do not affect up/down neighbors. */
  function moveAlbumRelative(project, itemId, targetId, after = false) {
    const p = clone(project), id = txt(itemId, 300), target = txt(targetId, 300), order = orderedAlbumIds(p);
    if (!id || !target || id === target) return p;
    if (!order.includes(id) || !order.includes(target)) return p;
    order.splice(order.indexOf(id), 1);
    const at = order.indexOf(target); if (at < 0) return p;
    order.splice(at + (after ? 1 : 0), 0, id);
    p.albumOrder = order;
    return commit(p, "reorder-album");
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
  function setPageReference(project, pageId, kind, entry) {
    const p = clone(project), pg = p.pages.find((x) => x.id === pageId); if (!pg || pg.locked || !["pose", "costume"].includes(kind)) return p;
    pg.refs = { pose: null, costume: null, ...(pg.refs || {}) };
    pg.refs[kind] = entry ? { id: txt(entry.id, 120), name: txt(entry.name, 300), promptEnglish: txt(entry.promptEnglish, 2400) } : null;
    return markStale(p, { pageId });
  }
  function addCharacter(project, incoming) {
    const p = clone(project), c = normalizeCharacter({ ...incoming, source: "catalog", needsReview: false }); if (!c.canonical) return p;
    if (p.characters.some((x) => x.canonical.toLowerCase() === c.canonical.toLowerCase())) return p;
    if (p.characters.length >= MAX_CHARACTERS) return p;
    p.characters.push(c); return commit(p, "add-character");
  }
  function removeCharacter(project, characterId) {
    const p = clone(project); if (p.pages.some((pg) => pg.cast.some((c) => c?.characterId === characterId))) return p;
    p.characters = p.characters.filter((c) => c.id !== characterId); return commit(p, "remove-character");
  }
  const ADULT_MINOR_RE = /(萝莉|loli|幼女|幼童|小女孩|女童|儿童|小学生|正太|shota|未成年|underage|child| toddler|kid|teen\s*age|teens?\b)/i;
  function setAdultMode(project, enabled) {
    const p = clone(project); if (enabled && ADULT_MINOR_RE.test([p.brief, p.title, ...p.pages.flatMap((pg) => [pg.summary, pg.action, ...pg.beats.map((b) => b.text), ...pg.cast.map((c) => c.costume + " " + c.state)]), ...p.characters.map((c) => c.name + " " + c.appearance.join(" "))].join(" "))) throw new Error("故事或角色含未成年相关词，成人标签库已锁定关闭");
    p.settings.adult = { enabled: Boolean(enabled), tags: enabled ? (p.settings.adult?.tags || []) : [] }; return commit(p, "adult-mode");
  }
  function toggleAdultTag(project, tag) {
    const p = clone(project); if (!p.settings.adult?.enabled) return p; const t = txt(tag, 160); if (!t) return p;
    const set = new Set(p.settings.adult.tags || []); if (set.has(t)) set.delete(t); else set.add(t); p.settings.adult.tags = [...set].slice(0, 24); return commit(p, "adult-tag");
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
    const styleId = String(styleSpec?.id || project.styleId || "");
    const realFamily = ["real-simulation", "semi-real-simulation", "ultrareal"].includes(styleId);
    const soft25 = /^(?:2\.5d-|painterly$|bilibili-25d$|25d-lora$|target-25d$|gal-3d$)/.test(styleId);
    const styleTags = uniqueTags(styleSpec?.tags || "");
    const blocks = castBlocks(project, page);
    const controlled = new Set(blocks.flatMap((b) => b.identity.map(tagKey)));
    const CEL_CONFLICTS = /^(?:anime cel shading|two-tone shading|crisp cel shadows|flat colors|clean lineart|2D animation key visual|cel shading|flat shading|lineart only)$/i;
    const slimeWearingClothes = (tag) => /\b(?:clothing|clothes|dressed|wearing|outfit)\b[^,]{0,35}\bslime\b|\bslime\b[^,]{0,35}\b(?:clothing|clothes|dressed|wearing|outfit)\b/i.test(tag);
    let rest = base.filter((x) => !controlled.has(tagKey(x)) && !((blocks.some((b) => !b.character.canonical)) && slimeWearingClothes(x)) && !(realFamily && /^(?:masterpiece|best quality|highres|absurdres|very aesthetic|ultra detailed|anime cel shading|two-tone shading|crisp cel shadows|flat colors|clean lineart|2D animation key visual|anime-cel style|anime cel style|japanese anime key visual|professional illustration)$/i.test(x)) && !(soft25 && (CEL_CONFLICTS.test(x) || /(?:--ar\s|--v\s|--q\s|octane render|unreal engine|8k resolution|\b8k\b|isometric perspective)/i.test(x))));
    // 写实家族不能带二次元 booru 质量词；2.5D 保留通用细节质量词但剔除平涂赛璐珞冲突项。
    const quality = realFamily ? [] : ["masterpiece", "best quality", "very aesthetic", "absurdres", "ultra detailed"];
    const canonical = blocks.filter((b) => b.character.canonical);
    const creatures = blocks.filter((b) => !b.character.canonical);
    const out = [...quality, ...styleTags];
    // 只有角色库中的人类/既有角色把稳定外观放在全局身份区。AI 生物的外观绝不紧跟
    // 在人类外观后面平铺，否则 blue jelly body / blue skin 会泄漏到女孩皮肤和手。
    const protectAdult = canonical.length > 0 && canonical.every((b) => b.character.adultPresentation === true);
    if (protectAdult) {
      // Language models occasionally turn this short-haired androgynous persona into "young boy" or
      // "female child". Age/gender authority belongs to the project, not to a style-specific guess.
      rest = rest.map((tag) => tag.replace(/\b(?:a\s+)?(?:young\s+)?(?:boy|girl|man|woman)\b|\bfemale child\b|\bmale child\b|\byoung appearance\b|\b(?:little|small)\s+(?:girl|boy)\b|\bchild\b|\bkid\b|\bloli\b|\bshota\b/gi, "adult woman").replace(/\bhis\b/gi, "her").replace(/\bhe\b/gi, "she"));
      rest = rest.map((tag) => tag.replace(/\bno\s*$/i, "").trim()).filter(Boolean);
    }
    for (const block of canonical) {
      const n = clampInt(block.entry.instances, 1, 6, 1);
      for (let i = 0; i < n; i += 1) {
        if (realFamily) {
          if (protectAdult) out.push("adult woman");
          // Photo models respond to natural appearance phrases, not a booru character tag that may trigger anime priors.
          out.push(...block.character.appearance.filter((t) => !/^(?:glasses|round eyewear|gradient hair|multicolored hair|aqua hair)$/i.test(t)), "round glasses", "heterochromia with warm amber and aqua eyes", "blue gradient short hair with aqua tips");
        } else out.push(...block.identity);
        if (soft25 && protectAdult) out.push("adult woman");
      }
      if (n >= 2) out.push("identical twins", "same face", "same eye color", "same hairstyle");
    }
    if (project.settings?.adult?.enabled && !ADULT_MINOR_RE.test(project.brief || "")) out.push(...uniqueTags(project.settings.adult.tags || []));
    out.push(...rest);
    const selectedReferences = [];
    for (const kind of ["pose", "costume"]) {
      const ref = page.refs?.[kind]; if (!ref?.promptEnglish) continue; selectedReferences.push(ref.name);
      // 用户在本页明确选择的本地参考库条目才进入最终词；只取英文参考标签，不让中文说明污染生图。
      out.push(...uniqueTags(ref.promptEnglish).filter((x) => !/[\u3400-\u9fff]/.test(x)));
    }
    for (const block of creatures) {
      const n = clampInt(block.entry.instances, 1, 6, 1);
      for (let i = 0; i < n; i += 1) out.push(`the separate non-human ${block.character.kind} ${block.character.name}: ${block.identity.join(", ")}`);
    }
    const restText = rest.join(", ");
    const hasRedBall = /\bred(?:\s+\w+){0,3}\s+ball\b|\btoy ball\b|\brubber ball\b/i.test(restText);
    const isSlime = creatures.some((b) => /slime|史莱姆/i.test(`${b.character.name} ${b.identity.join(" ")}`));
    if (isSlime && creatures.length === 1) out.push("exactly one slime creature only, the slime is blue and not red");
    if (creatures.length && hasRedBall) out.push(`the red ball is an ordinary inanimate toy ball with no eyes and no face, the ${isSlime ? "blue slime" : "non-human creature"} is separate from the red ball`);
    // Keep the human's skin/hand ownership at the END too: painterly/2.5D attention otherwise lets
    // the last blue translucent creature tokens dominate the entire picture. Only add the
    // natural-skin sentence when a real human coexists with a nonhuman; it is not a style claim.
    if (creatures.length && canonical.length) out.push("normal natural human skin tone, normal human hands, solid opaque human skin, the human character is not made of slime and not blue");
    // Remove only ordinary duplicate tags; preserve intentional repeat groups of the SAME canonical/appearance.
    const repeatKeys = new Set(canonical.filter((b) => b.entry.instances >= 2).flatMap((b) => b.identity.map(tagKey)));
    const counts = new Map(), finalTags = [];
    for (const t of out) { const k = tagKey(t); const c = counts.get(k) || 0; if (c && !repeatKeys.has(k)) continue; if (c >= 6) continue; counts.set(k, c + 1); finalTags.push(t); }
    const extraNeg = [...BASE_NEGATIVE, ...(Array.isArray(draft?.negative_additions) ? draft.negative_additions : String(draft?.negative_additions || "").split(","))];
    if (creatures.length && canonical.length) {
      const colors = [...new Set(creatures.flatMap((b) => b.identity.join(" ").toLowerCase().match(/\b(?:blue|aqua|green|pink|purple|red|orange|yellow|cyan)\b/g) || []))];
      for (const color of colors) extraNeg.push(`${color} skin`, `(${color} skin:1.5)`, `${color} hands`, `(${color} hands:1.45)`, `${color} human face`, `${color} gloves`, `${color} body paint`);
      extraNeg.push("human-slime fusion", "fused bodies", "creature features on human", "slime covering human", "muddy colors");
    }
    if (isSlime && hasRedBall) extraNeg.push("red slime", "red blob", "red jelly creature", "eyes on ball", "face on ball", "living ball", "ball with eyes");
    if (creatures.length) extraNeg.push("clothes on slime", "slime wearing clothes", "dressed creature");
    const neg = uniqueTags([...(styleSpec?.negative ? [styleSpec.negative] : []), ...extraNeg].join(", "));
    let repeatIdentity = null;
    if (canonical.length === 1 && canonical[0].entry.instances >= 2) {
      repeatIdentity = { tag: canonical[0].character.canonical, count: clampInt(canonical[0].entry.instances, 2, 6, 2), identity: canonical[0].character.appearance.slice(0, 18) };
    }
    let prompt = finalTags.join(", ");
    if (typeof styleSpec?.guard === "function") prompt = styleSpec.guard(prompt, styleId);
    if (STYLE_TUNING) prompt = STYLE_TUNING.applyPrompt(styleId, prompt);
    return { prompt, negative: neg.join(", "), repeatIdentity, selectedReferences, family: realFamily ? "real" : soft25 ? "2.5d" : "illustration" };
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

  /** Is this candidate from an older prompt/story version? Old files stay visible and specially marked. */
  function candidateIsOutdated(project, page, candidate) {
    if (!candidate) return false;
    if (candidate.outdated === true || candidate.supersededAt) return true;
    if (page?.stale === true) return true;
    const revision = Number(page?.keywords?.revision) || 0;
    if (candidate.sourceRevision !== undefined && candidate.sourceRevision !== null) return Number(candidate.sourceRevision) !== revision;
    return false;
  }
  function addCandidate(project, pageId, returnedImage, request = {}) {
    const p = clone(project), pg = p.pages.find((x) => x.id === pageId); if (!pg) throw new Error("页不存在");
    const returned = Array.isArray(returnedImage) ? returnedImage : [returnedImage];
    const valid = returned.filter((im) => im?.name); if (!valid.length) return p;
    const revision = Number(pg.keywords?.revision) || 0;
    const newVersion = pg.candidates.length > 0 && (pg.stale === true || pg.candidates.some((c) => c.sourceRevision !== undefined && c.sourceRevision !== null && Number(c.sourceRevision) !== revision));
    if (newVersion) for (const old of pg.candidates) if (!old.outdated && !old.supersededAt) { old.outdated = true; old.supersededAt = now(); }
    const added = [];
    for (const im of valid) {
      const candidate = { id: uid("cand"), name: txt(im.name, 200), path: txt(im.path, 1000), seed: im.seed ?? request.seed ?? null, createdAt: now(), width: im.width || null, height: im.height || null, prompt: txt(im.prompt || request.prompt || "", 20000), negative: txt(im.negativePrompt || im.negative || request.negative || "", 12000), sourceRevision: revision, outdated: false, metadata: { model: im.model || "", lora: im.lora || "", steps: im.steps || null, cfg: im.cfg || null, totalSteps: im.totalSteps || null, style: im.style || p.styleId, preset: request.preset || p.render.preset, provider: request.provider || "local-comfyui" } };
      pg.candidates.push(candidate); added.push(candidate);
    }
    // A regenerated prompt/story version becomes the current candidate; older files stay visibly archived as outdated.
    if (newVersion || !pg.adoptedCandidateId || !pg.candidates.some((c) => c.id === pg.adoptedCandidateId)) { pg.adoptedCandidateId = added[0].id; if (newVersion) pg.approved = false; }
    pg.generation = { status: "done", error: "", updatedAt: now() }; pg.stale = false;
    // New frames join the album next to their page's existing frames. If this was the
    // page's first candidate, the empty-page placeholder is replaced at the same slot.
    p.albumOrder = orderedAlbumIds(p);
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
    const orderBefore = orderedAlbumIds(p);
    const removedToken = candidateFrameToken(pageId, candidateId);
    const removedAt = orderBefore.indexOf(removedToken);
    pg.candidates = pg.candidates.filter((x) => x.id !== candidateId);
    if (pg.adoptedCandidateId === candidateId) { const current = [...pg.candidates].reverse().find((c) => !candidateIsOutdated(p, pg, c)); pg.adoptedCandidateId = current?.id || pg.candidates[pg.candidates.length - 1]?.id || null; pg.approved = false; }
    if (pg.candidates.length && pg.candidates.every((c) => candidateIsOutdated(p, pg, c))) { pg.adoptedCandidateId = pg.adoptedCandidateId || pg.candidates[pg.candidates.length - 1].id; pg.stale = true; }
    if (!pg.candidates.length) { pg.adoptedCandidateId = null; pg.approved = false; pg.stale = false; pg.generation = { status: "idle", error: "", updatedAt: now() }; }
    const remainingOrder = orderBefore.filter((id) => id !== removedToken);
    if (!pg.candidates.length && removedAt >= 0 && !remainingOrder.includes(pg.id)) {
      // Keep an empty page at the exact slot of the frame that was removed.
      remainingOrder.splice(Math.min(removedAt, remainingOrder.length), 0, pg.id);
    }
    p.albumOrder = orderedAlbumIds({ ...p, albumOrder: remainingOrder });
    return commit(p, "remove-candidate");
  }

  function repairJsonCandidate(value) {
    let s = String(value || "").trim().replace(/^```(?:json|JSON)?\s*/i, "").replace(/```\s*$/i, "").trim();
    // Escape raw newlines/tabs/control characters inside JSON strings; local 9B models often put a literal newline in prompt/notes.
    let escaped = "", inString = false, slash = false;
    for (const ch of s) {
      if (inString) {
        if (slash) { escaped += ch; slash = false; continue; }
        if (ch === "\\") { escaped += ch; slash = true; continue; }
        if (ch === '"') { inString = false; escaped += ch; continue; }
        if (ch === "\n") { escaped += "\\n"; continue; } if (ch === "\r") continue; if (ch === "\t") { escaped += "\\t"; continue; }
        if (ch.charCodeAt(0) < 32) { escaped += " "; continue; }
        escaped += ch;
      } else { if (ch === '"') inString = true; escaped += ch; }
    }
    s = escaped.replace(/,\s*([}\]])/g, "$1");
    // Complete a response cut off mid-string/mid-array. This is only a best-effort repair; semantic validation still runs.
    if (inString) s += '"';
    let stack = [], q = false, esc = false;
    for (const ch of s) { if (q) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') q = false; continue; } if (ch === '"') q = true; else if (ch === "{" || ch === "[") stack.push(ch); else if (ch === "}" || ch === "]") stack.pop(); }
    s = s.replace(/,\s*$/, "");
    for (let i = stack.length - 1; i >= 0; i -= 1) s += stack[i] === "{" ? "}" : "]";
    return s;
  }
  function extractJson(text) {
    const source = String(text || "").replace(/^\uFEFF/, "").trim().replace(/^```(?:json|JSON)?\s*/i, "").replace(/```\s*$/i, "");
    try { const direct = JSON.parse(source); if (direct && typeof direct === "object" && !Array.isArray(direct)) return direct; } catch {}
    const objects = [];
    for (let i = 0; i < source.length; i += 1) {
      if (source[i] !== "{") continue;
      let depth = 0, inString = false, escaped = false, end = -1;
      for (let j = i; j < source.length; j += 1) {
        const ch = source[j];
        if (inString) { if (escaped) escaped = false; else if (ch === "\\") escaped = true; else if (ch === '"') inString = false; continue; }
        if (ch === '"') inString = true; else if (ch === "{") depth += 1; else if (ch === "}") { depth -= 1; if (depth === 0) { end = j; break; } }
      }
      if (end >= 0) {
        const slice = source.slice(i, end + 1); let obj = null;
        try { obj = JSON.parse(slice); } catch { try { obj = JSON.parse(repairJsonCandidate(slice)); } catch {} }
        if (obj && typeof obj === "object" && !Array.isArray(obj)) { objects.push(obj); i = end; }
      }
    }
    if (!objects.length) {
      const start = source.indexOf("{");
      if (start >= 0) { try { const obj = JSON.parse(repairJsonCandidate(source.slice(start))); if (obj && typeof obj === "object" && !Array.isArray(obj)) objects.push(obj); } catch {} }
    }
    if (!objects.length) throw new Error(rawOutputDiagnosis(source).message);
    return objects[objects.length - 1];
  }
  function rawOutputDiagnosis(text) {
    const source = String(text || "").trim();
    if (!source) return { code: "empty", message: "本地 AI 返回为空（模型可能仍在加载、上下文过长或被中止）" };
    if (/^```/.test(source) && !source.replace(/```/g, "").trim()) return { code: "empty-fence", message: "本地 AI 只返回了空代码围栏，没有实际 JSON" };
    if (/^[\u3400-\u9fff]/.test(source)) return { code: "prose", message: "本地 AI 返回了纯文本说明而不是 JSON 对象；可用英文标签文本恢复" };
    if (source.includes("{") && !/["']?prompt["']?\s*[:：]/.test(source)) return { code: "truncated-or-garbled", message: "本地 AI 的 JSON 被截断/缺少 prompt 字段，无法组成完整对象" };
    return { code: "no-json", message: "本地 AI 返回中没有可解析的 JSON 对象" };
  }
  /** Recover a keyword draft from non-JSON/prose/fenced/truncated model output. Never invents plot content. */
  function salvageKeywordDraft(raw) {
    const source = String(raw || "").replace(/^\uFEFF/, "").trim(); if (!source) return null;
    try { const obj = extractJson(source); if (obj && (obj.prompt || obj.positive)) return { prompt: String(obj.prompt || obj.positive || ""), negative_additions: obj.negative_additions || obj.negative || [], notes: String(obj.notes || "模型输出非标准/被截断；已自动修复 JSON 并恢复提示词，请审阅后使用。") }; } catch {}
    // Partial JSON: take the prompt string even if the enclosing object/array was cut off or used a raw newline.
    let m = source.match(/["']prompt["']\s*[:：]\s*["']([\s\S]*?)(?:["']\s*(?:,|\}|$)|$)/i);
    if (m) {
      let prompt = m[1].replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\t/g, " ").replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
      prompt = prompt.replace(/[\r\n]+/g, ", ").replace(/\s+$/, ""); if (!prompt.trim()) return null;
      const negMatch = source.match(/["']negative_additions["']\s*[:：]\s*\[([\s\S]*?)(?:\]|$)/i);
      const neg = negMatch ? [...negMatch[1].matchAll(/["']([^"'\r\n]+)["']/g)].map((x) => x[1]) : [];
      return { prompt: prompt.trim().replace(/,$/, ""), negative_additions: neg, notes: "模型 JSON 不完整；已从部分内容恢复英文提示词，请审阅后采用。" };
    }
    // Plain text rescue: strip fences, labels/prose, negative/notes headings and Chinese commentary.
    let text = source.replace(/```(?:json|text|markdown)?/gi, "").replace(/```/g, "").trim();
    const labeled = text.match(/(?:^|\n)\s*(?:prompt|positive|提示词|正向提示词|英文提示词)\s*[:：]\s*([\s\S]+)/i); if (labeled) text = labeled[1];
    text = text.split(/\n\s*(?:negative_additions|negative\s+prompt|negative|负面(?:提示词)?|notes|备注)\s*[:：][\s\S]*$/i)[0];
    text = text.replace(/^(?:here(?:'s| is| are)\s+(?:the\s+)?(?:english\s+)?(?:prompt|tags?)[^:：\n]*[:：]?)\s*/i, "");
    const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).filter((line) => {
      const cjk = (line.match(/[\u3400-\u9fff]/g) || []).length; return cjk === 0 || cjk / line.length < 0.08;
    });
    let prompt = lines.join(", ").replace(/^["'{}\[\]]+|[{}"']+$/g, "").replace(/["']\s*:\s*/g, " ").replace(/[\r\n]+/g, ", ").replace(/\s+/g, " ").trim();
    prompt = prompt.replace(/^[,;\s]+|[,;\s]+$/g, "").replace(/,(?:\s*,)+/g, ",");
    if (!prompt || prompt.length < 15 || /^\{/.test(prompt)) return null;
    // If a sentence was cut mid-word, trim only its final incomplete comma-token rather than dropping all prior labels.
    if (!/[,.]$/.test(prompt) && /(?:^|[\s,])[a-z]{1,4}$/i.test(prompt)) { const parts = prompt.split(","); const tail = parts[parts.length - 1].trim(); if (tail.split(/\s+/).length <= 2) prompt = parts.slice(0, -1).join(",").trim(); }
    return { prompt, negative_additions: [], notes: "模型没有返回规范 JSON；已从纯文本英文提示词恢复，请审阅后使用。" };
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

  /** One bounded planning call. Long stories (30–120 pages) are written batch by batch with rolling recap. */
  function buildOutlineChunkMessages(project, options = {}) {
    const totalPages = clampInt(options.totalPages || project.settings.pageCountHint || 5, 1, MAX_PAGES, 5);
    const startIndex = clampInt(options.startIndex || 0, 0, Math.max(0, totalPages - 1), 0);
    const count = clampInt(options.count || 6, 1, Math.min(8, totalPages - startIndex), 6);
    const endPage = startIndex + count, batchNumber = Math.floor(startIndex / 6) + 1;
    const base = buildOutlineMessages(project);
    base[0].content = base[0].content.replace("请直接按用户要求的页数完成整个故事，不要输出第2个JSON。JSON 结构：", "【分批模式】整体故事由多批顺序续写，你只完成本批指定范围；不要提前写完后续批次，也不要改动已完成页。JSON 结构：");
    const range = startIndex === 0 ? "这是首批：同时建立片名、故事基调和角色表，但只写开篇的局部；不要在首批草率完结整个故事。" : "这是续写批：延续既有故事，不要重讲或改写前面已经发生的页码事件。";
    base[0].content += `\n\n【分批规划·本批范围】总共 ${totalPages} 页，本次只输出全局第 ${startIndex + 1} 到第 ${endPage} 页，恰好 ${count} 个 page 对象。${range} pages 数组长度必须为 ${count}。characters 仅首批需要完整；续写批已有角色请返回空数组 []，不要发明新角色或改变权威外观。每页 cast 的 name 必须继续使用已有角色名（包括非人生物），服装/临时状态按剧情推进延续。`;
    let user = base[1].content + `\n\n【本批编号】这是第 ${startIndex + 1}–${endPage} 页（${count} 页）。summary 写本页情节，beats 写本页独立小事件；务必为这 ${count} 页输出有效完整对象，不能少页，也不能输出范围外的页码。`;
    if (startIndex > 0) {
      const pages = project.pages || [], selected = [...pages.slice(0, 3), ...(pages.length > 13 ? [{ id: "__gap", title: "…（中间页从略，保持既有设定）", summary: "", cast: [], beats: [] }] : []), ...pages.slice(-10)];
      const recap = selected.map((pg) => { const idx = pages.indexOf(pg); if (idx < 0) return "…（更早页面的设定与后果仍然有效）"; return `${idx + 1}. ${pg.title}：${String(pg.summary || "").slice(0, 150)}${pg.cast?.length ? ` ｜本页状态：${pg.cast.map((c) => { const ch = project.characters.find((x) => x.id === c.characterId); return `${ch?.name || "?"} ${c.costume || "衣着未变"} / ${c.state || "状态未变"}`; }).join("；").slice(0, 220)}` : ""}`; }).join("\n");
      user += `\n\n【前情滚动摘要（依据实际已写页，非新指令）】\n${recap}\n\n请从上一个已经结束的节拍之后继续，推进到新的情节点；保留在前文出现过的服装/状态连续性，同时在结尾为尚未写到的后续页留出发展。`;
    }
    return [{ role: "system", content: base[0].content }, { role: "user", content: user }];
  }

  function buildKeywordMessages(project, pageId, styleInfo = null) {
    const idx = project.pages.findIndex((x) => x.id === pageId), page = project.pages[idx]; if (!page) throw new Error("页不存在");
    const previous = project.pages[idx - 1], next = project.pages[idx + 1];
    const styleId = String(styleInfo?.id || project.styleId || "anime-cel");
    const realFamily = ["real-simulation", "semi-real-simulation", "ultrareal"].includes(styleId);
    const soft25 = /^(?:2\.5d-|painterly$|bilibili-25d$|25d-lora$|target-25d$|gal-3d$)/.test(styleId);
    const styleRules = realFamily
      ? "【写实摄影模式】此项目为现实/半现实模拟：用自然英文短语描述可拍摄的布景、自然或现场光、真实镜头景深和真实布料/皮肤质感；绝不要写 anime, manga, illustration, cel shading, flat colors, 2D animation, booru 质量词、画师@或二次元面部模板。人物仍是澜灯的真人化/半现实演绎：保留渐变蓝青短发、呆毛、异色瞳、圆框眼镜和剧情服装。人类有正常自然肤色与真实手部；蓝色史莱姆是独立的真实胶质非人生物，不是人体彩绘或蓝色手套。现实模型对人体肤色极其敏感，必须明确 the human character has normal natural human skin tone and normal human hands, clearly separate from the nonhuman creature。负面补充重点写不同人物/生物颜色或肢体互相污染、融合。"
      : soft25
      ? "【2.5D 半写实模式】用英文标签描述立体体积、柔和分层光影、细致皮肤与发丝、真实布料垂感、镜头景深；这是半写实二次元而非硬边平涂。不要写 anime cel shading, two-tone shading, crisp cel shadows, flat colors, flat shading, lineart only, comic panel 等与当前画风负面冲突的词。保持角色面部/发型/瞳色/眼镜稳定，少量自然句可解释主体关系，但避免长篇散文导致截断。"
      : "【动漫插画模式】使用精炼英文 booru 风格标签（可少量自然短语），只描述人物、服装、动作、镜头、场景、光线等内容；画风媒介由当前选定的画风预设统一注入，不要混入其他画风技术词。人物、非人生物用独立明确措辞，不要把非人生物的颜色与身体材质写在人类稳定外观同一串里。";
    const styleGuide = STYLE_TUNING?.guide(styleId) || "";
    const effectiveStyleRules = [styleRules, styleGuide ? `【当前画风媒介强制要求（最高优先级）】${styleGuide}` : ""].filter(Boolean).join("\n");
    const sys = [
      `你是本地故事画册的单页生图提示词改编员（当前锁定画风 ${styleId}）。只输出一个 JSON：{"prompt":"英文逗号标签","negative_additions":["少量英文补充负面词"],"notes":"中文简短说明"}。不要 Markdown，不要解释 JSON 外的文字。`,
      effectiveStyleRules,
      "这一页最终只画一张单幅完整画面，不是拼图、漫画格或角色设定表。禁止任何可见文字：no text, no speech bubble, no caption, no letters, no watermark。",
      "只输出当前页当刻，不要把上一页/下一页的动作、服装、地点混进同一张图。相邻页仅用于理解衔接，不是让当前页画多场景。",
      "角色稳定外观由程序权威注入；你的 prompt 必须明确写出本页每个实体的当前衣着、动作、表情、互动、地点、时间光线、镜头、构图。衣着随页可不同，但绝不能改稳定发色、瞳色、种族、年龄或换画师/画风。用户大纲写头发湿了、披毛巾、史莱姆变形等临时状态必须服从；已换掉的衣服不能再写回来。",
      "角色名请写对应 canonical（若由程序给出）；非人生物用固定英文外观描述其本页当前形态和颜色、材质。双人/互动画面要明确左右位置和谁接触谁，便于正确绑定。",
      "【服装解析·必须遵守】程序已先查询本地服装库并在下方给出每个角色的解析。库命中时可参考英文部件；未命中是正常情况，必须忠实翻译原服装，绝不因未收录而拒绝、停止、留空或换成无关库服装。若本页未写服装，按下方连续性提示沿用上页或从情节推断（例如前页换泳装后在泳池游泳，下一页未见重述也延续泳装）；如本页明确换装则以本页为准。着装状态必须明确写出：原文有衣物不得遗漏；原文明确未着衣物、浴巾包裹或仅穿某件衣服，就如实表达该状态，不擅自补衣或改写。",
      "prompt 用约35–70项完整英文短语/标签，涵盖：镜头景别、角色及衣着/动作/表情/互动、道具、背景、天气/光照、氛围。不要写任何中文、Markdown、括号说明、画面文字，不要写成小说，最后一项必须完整。negative_additions 最多8项，只写当前页特有风险；通用质量与画风负面由程序生成。",
    ].join("\n");
    const castGuide = resolveCostumeGuide(project, page, styleInfo);
    const cast = castGuide.map((g) => { const b = castBlocks(project, page).find((x) => x.character.id === g.characterId), ch = b.character; return `- ${ch.name}${ch.canonical ? ` = ${ch.canonical}` : " (AI创作实体)"}。稳定身份：${ch.appearance.join(", ") || "未提供"}；${g.guidance}；本页临时状态：${b.entry.state || "无"}；本页实例数：${b.entry.instances}`; }).join("\n");
    const user = [`【全册锁定画风】${styleId} / ${styleInfo?.label || ""}（不要在页面级换风格）`, `【项目角色档案】\n${characterPrompt(project)}`, `【当前是第 ${idx + 1}/${project.pages.length} 页｜${page.title}】`, `剧情摘要：${page.summary || "（未填）"}`, `情节节拍：${page.beats.map((b) => b.text).join("；") || "（无）"}`, `本页出场与状态：\n${cast || "（没有绑定角色，只画环境/空镜，不新增角色）"}`, `地点：${page.setting || "（未指定）"}；时间光线：${page.timeLight || "（未指定）"}；氛围：${page.mood || "（未指定）"}`, `动作：${page.action || "按摘要"}; 表情：${page.expression || "自然"}；镜头：${page.camera || "full body, from front"}；画面建议：${page.notes || "无"}`, previous ? `【仅参考衔接，禁止画进当前图】上一页梗概：${previous.summary}` : "【本页是第1页】", next ? `【仅参考衔接，禁止画进当前图】下一页目标：${next.summary}` : "【本页是最后一页】", page.refs?.pose ? `【用户为本页选择的动作/姿势库参考，优先融合到本页动作，不要照搬无关场景】${page.refs.pose.name}: ${page.refs.pose.promptEnglish}` : "", page.refs?.costume ? `【用户为本页选择的服装库参考，作为本页衣着细节依据，不可以覆盖角色稳定外观】${page.refs.costume.name}: ${page.refs.costume.promptEnglish}` : "", project.settings?.adult?.enabled && project.settings.adult.tags?.length ? `【本地 NSFW 标签库：用户明确选择的标签（仅成人虚构用途，保留已有剧情场景，不扩大尺度；必须逐项纳入）】${project.settings.adult.tags.join(", ")}` : "", "现在只输出当前页这一张图的 JSON 提示词。"].filter(Boolean);
    return [{ role: "system", content: sys }, { role: "user", content: user.join("\n\n") }];
  }
  function buildKeywordRepairRequest(project,pageId,issue,styleInfo=null){ return [{role:"system",content:"上一轮不符合格式。只输出一个合法 JSON：{\"prompt\":\"完整英文短语/标签\",\"negative_additions\":[\"英文标签\"],\"notes\":\"中文短说明\"}。prompt 必须为纯英文，40到70项完整短语，且只描绘当前页单一画面；保留指定的画风家族，不要写截断的半句话。"},{role:"user",content:`问题：${issue}\n\n${buildKeywordMessages(project,pageId,styleInfo)[1].content}`}]; }
  function buildKeywordPlainRescueMessages(project, pageId, styleInfo = null, issue = "") {
    const base = buildKeywordMessages(project, pageId, styleInfo), styleId = String(styleInfo?.id || project.styleId || "anime-cel");
    const styleHint = /^(?:real-simulation|semi-real-simulation|ultrareal)$/.test(styleId) ? "写实摄影：自然英文短语、真实布料与光感，不要anime/manga/cel/booru质量词。" : /^(?:2\.5d-|painterly$|bilibili-25d$|25d-lora$|target-25d$|gal-3d$)/.test(styleId) ? "2.5D半写实：立体光影与细致布料，不要anime cel shading/flat colors等冲突词。" : "动漫插画：精炼英文booru风格标签与清晰线稿/光影。";
    const sys = `你是本地故事画册的英文生图标签翻译员。现在是纯文本恢复模式：上一次结构化输出失败（${issue || "输出不符合格式"}）。不要输出 JSON、花括号、Markdown、解释、编号或中文说明。只输出一行用英文逗号分隔的完整生图标签（约35–70项），从镜头/主体开始，依次写清每个角色的当前衣着、动作、表情、互动、场景、光线、构图。${styleHint}${STYLE_TUNING?.guide(styleId) ? " " + STYLE_TUNING.guide(styleId) : ""} 衣着原文在下方，即使本地服装库未收录也必须忠实翻译，不得停止、拒绝、省略或换成无关服装；未写服装按连续性提示推断。只描写这一页此刻的一张画面。`;
    return [{ role: "system", content: sys }, { role: "user", content: base[1].content + `\n\n【本次只输出英文标签文本】不要JSON，不要negative字段，不要notes。哪怕本地服装库未命中某个衣着，也照常翻译并完成整页。` }];
  }
  function buildKeywordPolishMessages(project,pageId,styleInfo=null) {
    const base = buildKeywordMessages(project,pageId,styleInfo), page = project.pages.find((x) => x.id === pageId), current = page?.keywords?.prompt || "";
    base[1].content += `\n\n【现有提示词（优化，不是重新猜故事）】\n${current}\n保留大纲已确定的本页主体、衣着、状态、动作与场景；改善标签顺序、构图可读性、手部/互动可画性和一致性，删除矛盾或不属于当前页的旧衣服。返回完整新 JSON。`;
    return base;
  }

  return { SCHEMA_VERSION, MAX_PAGES, MAX_EXTRAS, MAX_BEATS, ADULT_MINOR_RE, uid, txt, clone, now, listTags, uniqueTags, tagKey, createProject, normalizeCharacter, createPage, normalizeExtra, normalizeOutline, ensureProject, validateProject, candidateFrameToken, orderedAlbumIds, albumEntries, commit, markStale, updatePageField, addBeat, updateBeat, removeBeat, moveBeat, movePage, addPage, deletePage, addExtras, removeExtra, setExtraTitle, reorderAlbum, moveAlbumRelative, setCharacter, setCast, setPageLock, setPageReference, addCharacter, removeCharacter, setAdultMode, toggleAdultTag, castBlocks, compileKeywords, saveAiKeywords, saveManualKeywords, keywordsStale, candidateIsOutdated, addCandidate, setGenerationStatus, adoptCandidate, setApproved, removeCandidate, resolveCostumeGuide, matchCostumeLibrary, wardrobeMentions, repairJsonCandidate, rawOutputDiagnosis, salvageKeywordDraft, extractJson, characterPrompt, buildOutlineMessages, buildOutlineChunkMessages, buildKeywordMessages, buildKeywordRepairRequest, buildKeywordPlainRescueMessages, buildKeywordPolishMessages, BASE_NEGATIVE };
});
