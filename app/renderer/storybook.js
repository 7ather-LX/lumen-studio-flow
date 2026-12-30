/* LUMEN STORY STUDIO · dedicated structured editor, local AI planner and per-page render queue */
(() => {
  "use strict";
  const bridge = window.flow, Core = window.LumenStoryCore, HOST = window.LumenStoryHost, $ = (s) => document.querySelector(s);
  if (!bridge || !Core || !HOST) return;
  const STYLES = HOST.getStyles(), ASPECTS = ["3:4", "2:3", "1:1", "4:3", "3:2", "16:9"];
  const S = { list: [], project: null, stage: "outline", selectedPageId: null, wideReview: false, history: [], future: [], busy: "", notice: "", error: "", saveTimer: null, saving: null, dirty: false, urls: {}, missingPaths: {}, pendingUrls: new Map(), pendingPolish: null, queueRunning: false, queuePaused: false, queueStopped: false, catalog: null, nsfwLib: null, charSearchResults: [], collapsedPages: new Set(), llmInfo: null, appVersion: "" };
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const opt = (v, label, current) => `<option value="${esc(v)}"${String(v) === String(current) ? " selected" : ""}>${esc(label)}</option>`;
  const styleNow = (p = S.project) => {
    const base = STYLES.find((s) => s.id === p?.styleId) || STYLES[0] || { id: "anime-cel", tags: "", negative: "" };
    return { ...base, guard: (text, id) => HOST.sanitizeStoryPrompt(id, text) };
  };
  const pageNow = () => S.project?.pages.find((p) => p.id === S.selectedPageId) || S.project?.pages[0] || null;
  const statusLabel = { empty: "未生成", ready: "已生成", edited: "手改稿", stale: "待更新" };
  const busyText = () => ({ outline: "本地 AI 正在编排分页大纲…", keyword: "本地 AI 正在编写当前页关键词…", polish: "本地 AI 正在优化当前页关键词…", generate: "正在逐页生图…", extras: "正在选择并复制外部画面…", save: "正在保存…" }[S.busy] || "");

  function notice(text, bad = false) { S.notice = bad ? "" : text; S.error = bad ? text : ""; }
  function renderNotice() { return `${S.notice ? `<div class="sx-notice ok">${esc(S.notice)}</div>` : ""}${S.error ? `<div class="sx-notice bad">${esc(S.error)}</div>` : ""}`; }
  async function refreshList() { try { S.list = await bridge.storyList(); } catch (e) { S.error = `读取项目列表失败：${e.message || e}`; } }
  async function loadLibraries() {
    try { S.llmInfo = await bridge.llmStatus(); } catch {}
    try { S.appVersion = String((await bridge.version()) || ""); } catch {}
    try { const r = await fetch("./reference-catalog.json"); if (r.ok) { const d = await r.json(); S.catalog = { pose: (d.entries || []).filter((x) => x.kind === "pose"), costume: (d.entries || []).filter((x) => String(x.kind || "").startsWith("costume")) }; } } catch {}
    try { const r = await fetch("./nsfw-tags.json"); if (r.ok) S.nsfwLib = await r.json(); } catch {}
  }
  function render() {
    const scroller = $(".main"), top = scroller?.scrollTop || 0;
    $("#storyApp").innerHTML = `${rail()}${S.project ? renderWorkspace() : renderNewForm()}`;
    if (scroller) scroller.scrollTop = top;
    void hydrateImages();
  }

  function rail() {
    return `<aside class="sx-rail"><div class="sx-rail-head"><span class="eyebrow">LOCAL STORY WORKSPACE${S.appVersion ? ` · v${esc(S.appVersion)}` : ""}</span><h2>故事画册</h2><p>全部本机处理 · 不上传故事与图片</p></div>
      <div class="sx-rail-actions"><button type="button" class="sx-btn primary" data-action="new-project">＋ 新建画册</button><button type="button" class="sx-btn" data-action="import-project">导入项目</button></div>
      <div class="sx-project-list">${S.list.length ? S.list.map((x) => { const active = S.project?.id === x.id, illustrated = active ? S.project.pages.filter((pg) => usableCandidates(pg).length).length : (x.illustrated || 0), approved = active ? S.project.pages.filter((pg) => pg.approved && usableCandidates(pg).length).length : (x.approved || 0), extras = active ? (S.project.extras || []).length : (x.extraCount || 0); return `<button type="button" class="sx-project-item${active ? " active" : ""}" data-action="open-project" data-id="${esc(x.id)}"><strong>${esc(x.title)}</strong><span>${x.pageCount || "?"} 页${extras ? ` + ${extras} 张外部画面` : ""} · ${approved} 页满意 · ${illustrated} 页有图</span></button>`; }).join("") : `<div class="sx-rail-empty">还没有画册。新建一个，或导入之前的项目备份。</div>`}</div>
      <div class="sx-rail-foot"><span>无字连环画</span><small>每页一张完整插画 · 不生成图中文字</small></div></aside>`;
  }

  function renderNewForm() {
    return `<section class="sx-content"><div class="sx-hero"><span class="eyebrow">01 / IDEA</span><h2>把一个故事，变成可以翻阅的画册</h2><p>先写想法，本地 AI 会安排分页情节。你可以在结构化大纲里逐页修改、移动节拍，再逐页生成与重画。一页 = 一张无字完整插画。</p></div>
      <form id="storyNewForm" class="sx-form"><label class="sx-field"><span>故事标题（可留空，让 AI 起名）</span><input id="storyNewTitle" maxlength="100" placeholder="例如：澜灯的夏日泳池" /></label>
      <label class="sx-field"><span>故事想法 <b>越具体，随机性越低：主人公、想去哪里、发生什么、如何收尾</b></span><textarea id="storyNewBrief" rows="8" required placeholder="例如：以澜灯为主角，做一本 5 页的无字连环画。夏天她去游泳池游泳：从来到泳池、更衣、准备下水、在水中畅游，到傍晚上岸休息。需要清楚表现衣着变化和上岸后湿发未干，整体是轻松清凉的日常氛围。"></textarea></label>
      <div class="sx-form-grid"><label class="sx-field"><span>期望页数</span><select id="storyNewPages">${opt("", "自动（短篇建议 3–8 页）", "")}${[3,4,5,6,8,10,12,16,20,24,30,40,50,60,80,100,120].map((n) => opt(n, `${n} 页${n >= 30 ? " · 长故事分批" : ""}`, "")).join("")}</select></label>
      <label class="sx-field"><span>全册锁定画风</span><select id="storyNewStyle">${STYLES.map((s) => opt(s.id, s.label, "anime-cel")).join("")}</select></label>
      <label class="sx-field"><span>画幅</span><select id="storyNewAspect">${ASPECTS.map((a) => opt(a, a, "3:4")).join("")}</select></label>
      <label class="sx-field"><span>生成档位</span><select id="storyNewPreset">${opt("draft", "轻量草稿 · 768 档 · 更快", "draft")}${opt("standard", "标准成稿 · 高像素 / Hires", "draft")}</select></label></div>
      <div class="sx-callout"><b>接下来：</b>AI 只生成可编辑大纲，不会直接烧显卡。你确认情节与服装连续性后，再按页出关键词、逐页出图。角色名若已在角色库（例如“澜灯”），会自动绑定真实外观。</div>
      <button class="sx-btn primary big" type="submit" ${S.busy ? "disabled" : ""}>创建故事画册 → 编排大纲</button>${renderNotice()}</form></section>`;
  }

  function localAiLabel() {
    const info = S.llmInfo || {}, file = String(info.model || "").split(/[\\/]/).pop(), bin = String(info.bin || "").split(/[\\/]/).pop();
    if ((info.mode || "local") !== "local") return "检测到外部AI配置 · 故事画室会拒绝发送";
    const model = /HauhauCS/i.test(file) ? "HauhauCS Uncensored 9B" : (file || "已配置的本地 GGUF");
    return `严格本地 · ${model}${bin ? " / " + bin : ""} · 不外发`;
  }
  function renderWorkspace() {
    const p = S.project;
    return `<section class="sx-content"><header class="sx-project-head"><div class="sx-title-row"><span class="eyebrow">STORY PROJECT · ${esc(p.id)}</span><input class="sx-title-input" data-project-field="title" maxlength="100" value="${esc(p.title)}" title="点击编辑标题" /></div><div class="sx-badges"><span class="sx-pill lime">${esc(styleNow().label)}</span><span class="sx-pill">${esc(p.aspect)}</span><span class="sx-pill">${p.pages.length} 页</span><span class="sx-pill">${p.pages.filter((x) => usableCandidates(x).length).length} 页有图</span><span class="sx-pill mint">${p.pages.filter((x) => x.approved && usableCandidates(x).length).length} 页满意</span></div>
      <div class="sx-toolbar"><span class="sx-pill lime" title="实际使用设置中的本地GGUF与llama-server；不加载435B实验模型、不回退外部API；图片仅本机ComfyUI">${esc(localAiLabel())}</span><button type="button" class="sx-btn" data-action="undo" ${S.history.length ? "" : "disabled"}>↶ 撤销</button><button type="button" class="sx-btn" data-action="redo" ${S.future.length ? "" : "disabled"}>↷ 重做</button><button type="button" class="sx-btn" data-action="save-now">${S.dirty ? "保存待写入…" : "已自动保存"}</button><span class="sx-spacer"></span><button type="button" class="sx-btn" data-action="export-project">导出项目</button><button type="button" class="sx-btn danger" data-action="delete-project">删除项目</button></div>
      <nav class="sx-stages" aria-label="画册制作阶段"><button type="button" data-action="stage" data-stage="outline" class="${S.stage === "outline" ? "active" : ""}"><i>01</i><span>故事与分页大纲<small>编辑剧情 · 角色事实 · 连续性</small></span></button><button type="button" data-action="stage" data-stage="keywords" class="${S.stage === "keywords" ? "active" : ""}"><i>02</i><span>逐页关键词<small>可查看 · 可手改 · 可单页优化</small></span></button><button type="button" data-action="stage" data-stage="album" class="${S.stage === "album" ? "active" : ""}"><i>03</i><span>画册审稿<small>连续出图 · 候选比较 · 局部重画</small></span></button><button type="button" data-action="stage" data-stage="order" class="${S.stage === "order" ? "active" : ""}"><i>04</i><span>顺序编辑<small>自由排序 · 插入外部画面</small></span></button></nav>
      ${S.busy ? `<div class="sx-busy"><span class="sx-spinner"></span>${esc(busyText())}${S.queueRunning ? `<button class="sx-btn" data-action="queue-pause">${S.queuePaused ? "继续出图" : "完成当前页后暂停"}</button><button class="sx-btn danger" data-action="queue-stop">停止当前生成</button>` : ""}</div>` : ""}${renderNotice()}${S.stage === "outline" ? renderOutline() : S.stage === "keywords" ? renderKeywords() : S.stage === "order" ? renderOrder() : renderAlbum()}</section>`;
  }

  function renderOutline() {
    const p = S.project, st = styleNow();
    return `<div class="sx-section-head"><div><span class="eyebrow">OUTLINE / EDITABLE</span><h3>分页大纲</h3><p>这里是主编辑器，不是聊天窗口。每个字段都归你修改；拖动节拍可换页。</p></div><button type="button" class="sx-btn primary" data-action="outline-generate" ${S.busy ? "disabled" : ""}>${p.pages.length ? "AI 重新编排（覆盖当前页）" : "让本地 AI 编排大纲"}</button></div>
      <div class="sx-brief-grid"><label class="sx-field"><span>故事原始想法</span><textarea rows="4" data-project-field="brief" placeholder="修改后可点“AI 重新编排”">${esc(p.brief)}</textarea></label><div class="sx-project-controls"><label class="sx-field"><span>页数意愿</span><input type="number" min="1" max="120" data-project-field="pageCountHint" value="${esc(p.settings.pageCountHint || 5)}" /></label><label class="sx-field"><span>全册画风（锁定）</span><select data-project-field="styleId">${STYLES.map((s) => opt(s.id, s.label, p.styleId)).join("")}</select></label><label class="sx-field"><span>画幅</span><select data-project-field="aspect">${ASPECTS.map((a) => opt(a, a, p.aspect)).join("")}</select></label><label class="sx-field"><span>生成档位</span><select data-project-field="preset">${opt("draft", "轻量草稿", p.render.preset)}${opt("standard", "标准成稿", p.render.preset)}</select></label><label class="sx-field"><span>每页候选张数</span><select data-project-field="candidateCount">${[1, 2, 3, 4].map((n) => opt(n, `${n} 张${n > 1 ? "（逐页批量返回，供挑选）" : ""}`, p.render.candidateCount)).join("")}</select></label></div></div>
      <div class="sx-style-lock"><b>画风锁定：${esc(st.label)}</b><span>${esc(st.hint || "所有页面使用同一套质量、画风与负面规则，镜头和情节可以变化。")}</span></div>
      <div class="sx-char-head"><div><span class="eyebrow">AUTHORITATIVE CAST</span><h4>角色与稳定外观</h4></div><small>姓名、canonical 与稳定外观是全册真相；服装和临时状态在每页单独写。</small></div>
      <div class="sx-character-grid">${p.characters.map(characterCard).join("") || `<div class="sx-empty">尚未识别到具名角色。AI 生成大纲后会列出新实体，你可以在生成前补充角色名。原生角色库中已有的名字会自动带入。</div>`}</div>
      <div class="sx-char-add"><input id="sxCharacterSearch" placeholder="搜索角色库并添加：中文名 / 英文名 / 作品名" value="${esc(S.charQuery || "")}" /><button type="button" class="sx-btn" data-action="character-search">搜索角色库</button></div>
      ${S.charSearchResults.length ? `<div class="sx-char-results">${S.charSearchResults.map((c, i) => `<div><b>${esc(c.name)}</b><span>${esc(c.canonical)} · ${esc(c.work)}</span><button type="button" class="sx-btn tiny" data-action="character-add" data-index="${i}">＋ 加入档案</button></div>`).join("")}</div>` : ""}
      ${adultPanel(p)}
      ${datalists()}
      <div class="sx-pages-head"><div><span class="eyebrow">PAGES / BEATS</span><h4>${p.pages.length} 个页面 · ${p.pages.reduce((n, x) => n + x.beats.length, 0)} 个情节节拍</h4></div><button type="button" class="sx-btn" data-action="page-add" data-after="${esc(p.pages[p.pages.length - 1]?.id || "")}" ${p.pages.length >= Core.MAX_PAGES ? "disabled" : ""}>＋ 添加空白页</button></div>
      ${p.pages.length ? `<div class="sx-pages">${p.pages.map((pg, i) => renderPageCard(pg, i)).join("")}</div>` : `<div class="sx-empty big"><b>还没有分页大纲</b><span>填写故事想法后，点击右上角“让本地 AI 编排大纲”。也可以创建空页面手动编写。</span></div>`}`;
  }

  function datalists() {
    if (!S.catalog) return "";
    return `<datalist id="sxPoseList">${S.catalog.pose.map((x) => `<option value="${esc(x.name)}">${esc(x.category || "")} · ${esc(String(x.prompt || "").slice(0, 100))}</option>`).join("")}</datalist><datalist id="sxCostumeList">${S.catalog.costume.map((x) => `<option value="${esc(x.name)}">${esc(x.category || "")} · ${esc(String(x.keywords || x.prompt || "").slice(0, 100))}</option>`).join("")}</datalist>`;
  }
  function adultPanel(p) {
    const a = p.settings.adult || { enabled: false, tags: [] };
    if (!a.enabled) return `<details class="sx-library-box"><summary>NSFW 标签库 · 默认关闭</summary><p>本地成人向参考标签，默认绝不注入。仅在故事与全部角色均为成年人虚构创作时，由你明确开启并手工选择；不会自动升级尺度。开启后标签按项目级应用到全册，请只选适合全册的项，具体页动作/场景仍写在页卡。</p><button type="button" class="sx-btn" data-action="adult-enable">我已确认，开启标签库</button></details>`;
    const groups = S.nsfwLib?.groups || [];
    return `<details class="sx-library-box adult-on" open><summary>NSFW 标签库 · 已开启（项目级，手动选择 ${a.tags.length} 项）</summary><p>只把明确勾选的标签原样注入关键词；取消勾选立即失效。系统仍拒绝含未成年相关词的故事开启此模式。</p><button type="button" class="sx-btn danger tiny" data-action="adult-disable">关闭并清空成人标签</button>${groups.map((g) => `<div class="sx-nsfw-group"><b>${esc(g.name)}</b><div>${g.items.map((it) => `<label class="sx-nsfw-chip${a.tags.includes(it.tag) ? " active" : ""}"><input type="checkbox" data-adult-tag="${esc(it.tag)}" ${a.tags.includes(it.tag) ? "checked" : ""}/>${esc(it.zh)}<small>${esc(it.tag)}</small></label>`).join("")}</div></div>`).join("")}</details>`;
  }

  function characterCard(c) {
    return `<article class="sx-character${c.needsReview ? " review" : ""}" data-character="${esc(c.id)}"><div class="sx-character-top"><b>${esc(c.name)}</b><span class="sx-pill ${c.source === "catalog" ? "lime" : "warn"}">${c.source === "catalog" ? "角色库权威" : "AI 草拟 · 请核对"}</span></div><label class="sx-field"><span>显示名</span><input data-char-field="name" data-char="${esc(c.id)}" value="${esc(c.name)}" /></label>${c.canonical ? `<label class="sx-field"><span>Canonical tag</span><input data-char-field="canonical" data-char="${esc(c.id)}" value="${esc(c.canonical)}" /></label>` : `<div class="sx-char-note">非角色库实体：下面填固定的英文外观标签。史莱姆等生物的颜色、材质与基础形状要一致；每页的临时变化写在该页状态里。</div>`}<label class="sx-field"><span>稳定外观标签（英文逗号分隔，不写会换的衣服）</span><textarea rows="3" data-char-field="appearance" data-char="${esc(c.id)}">${esc(c.appearance.join(", "))}</textarea></label></article>`;
  }

  function renderPageCard(pg, i) {
    const p = S.project;
    const missing = pg.cast.length ? "" : "未绑定角色";
    if (S.collapsedPages?.has(pg.id)) {
      return `<article class="sx-page collapsed${pg.locked ? " locked" : ""}${pg.stale ? " stale" : ""}" data-page-card="${esc(pg.id)}"><header class="sx-page-head"><span class="sx-page-no">${String(i + 1).padStart(2, "0")}</span><b class="sx-collapsed-title">${esc(pg.title)}</b><span class="sx-pill">${pg.keywords.status === "empty" ? "关键词待生成" : statusLabel[pg.keywords.status] || pg.keywords.status}</span>${pg.approved ? `<span class="sx-pill mint">满意稿</span>` : ""}${pg.stale ? `<span class="sx-pill warn">待更新</span>` : ""}${pg.locked ? `<span class="sx-pill">已锁定</span>` : ""}<span class="sx-spacer"></span><button type="button" class="sx-btn tiny" data-action="page-expand" data-page="${esc(pg.id)}">展开编辑 ▾</button></header><div class="sx-collapsed-body"><p>${esc(pg.summary || "（还没有摘要）")}</p><small>${pg.cast.map((c) => { const ch = p.characters.find((x) => x.id === c.characterId); return `${ch?.name || "?"}：${c.costume || "未指定衣着"}${c.state ? " / " + c.state : ""}`; }).join(" ｜ ") || "未绑定角色"} · ${pg.beats.length} 个节拍</small></div></article>`;
    }
    return `<article class="sx-page${pg.locked ? " locked" : ""}${pg.stale ? " stale" : ""}" data-page-card="${esc(pg.id)}"><header class="sx-page-head"><span class="sx-page-no">${String(i + 1).padStart(2, "0")}</span><input class="sx-page-title" data-page="${esc(pg.id)}" data-page-field="title" value="${esc(pg.title)}" ${pg.locked ? "disabled" : ""} /><span class="sx-pill">${pg.keywords.status === "empty" ? "关键词待生成" : statusLabel[pg.keywords.status] || pg.keywords.status}</span>${pg.approved ? `<span class="sx-pill mint">满意稿 · 已保护</span>` : ""}${pg.stale ? `<span class="sx-pill warn">已修改 · 待更新</span>` : ""}<span class="sx-spacer"></span><label class="sx-check"><input type="checkbox" data-action="page-lock" data-page="${esc(pg.id)}" ${pg.locked ? "checked" : ""}/> 锁定本页</label><button type="button" class="sx-icon" title="上移页面" data-action="page-up" data-page="${esc(pg.id)}" ${i === 0 ? "disabled" : ""}>↑</button><button type="button" class="sx-icon" title="下移页面" data-action="page-down" data-page="${esc(pg.id)}" ${i === p.pages.length - 1 ? "disabled" : ""}>↓</button><button type="button" class="sx-icon danger" title="删除本页" data-action="page-delete" data-page="${esc(pg.id)}" ${p.pages.length <= 1 ? "disabled" : ""}>×</button></header>
      ${pg.locked ? `<div class="sx-lock-note">本页已锁定，字段与节拍只读；解锁后可编辑。</div>` : ""}<div class="sx-page-grid"><label class="sx-field span3"><span>本页剧情摘要</span><textarea rows="2" data-page="${esc(pg.id)}" data-page-field="summary" ${pg.locked ? "disabled" : ""}>${esc(pg.summary)}</textarea></label>
      <div class="sx-field span3"><span>情节节拍 <small>拖动左侧把手到别的页；也可用 ← → 移动。改动会影响这一页及后续页。</small></span><div class="sx-beats">${pg.beats.map((b, bi) => `<div class="sx-beat" draggable="${!pg.locked}" data-beat-page="${esc(pg.id)}" data-beat-id="${esc(b.id)}"><span class="sx-beat-handle" title="拖动到其他页">⠿</span><input data-beat-page="${esc(pg.id)}" data-beat-id="${esc(b.id)}" data-beat-field="text" value="${esc(b.text)}" ${pg.locked ? "disabled" : ""}/><button type="button" class="sx-icon" data-action="beat-left" data-beat-page="${esc(pg.id)}" data-beat-id="${esc(b.id)}" title="移到上一页" ${i === 0 || pg.locked ? "disabled" : ""}>←</button><button type="button" class="sx-icon" data-action="beat-right" data-beat-page="${esc(pg.id)}" data-beat-id="${esc(b.id)}" title="移到下一页" ${i === p.pages.length - 1 || pg.locked ? "disabled" : ""}>→</button><button type="button" class="sx-icon danger" data-action="beat-delete" data-beat-page="${esc(pg.id)}" data-beat-id="${esc(b.id)}" ${pg.locked ? "disabled" : ""}>×</button></div>`).join("") || `<span class="sx-muted">还没有节拍。</span>`}</div><button type="button" class="sx-btn tiny" data-action="beat-add" data-page="${esc(pg.id)}" ${pg.locked ? "disabled" : ""}>＋ 添加节拍</button></div>
      <div class="sx-field span3"><span>本页出场角色、衣着与临时状态 <small>${esc(missing)}</small></span><div class="sx-casts">${pg.cast.map((c) => castRow(pg, c)).join("") || `<div class="sx-empty">这一页还没绑定角色。</div>`}</div><div class="sx-add-cast"><select data-add-cast-select="${esc(pg.id)}">${p.characters.filter((ch) => !pg.cast.some((c) => c.characterId === ch.id)).map((ch) => opt(ch.id, `＋ 添加：${ch.name}`, "")).join("") || `<option value="">所有角色已在本页</option>`}</select><button type="button" class="sx-btn tiny" data-action="cast-add" data-page="${esc(pg.id)}" ${pg.locked || !p.characters.some((ch) => !pg.cast.some((c) => c.characterId === ch.id)) ? "disabled" : ""}>加入本页</button></div></div>
      <label class="sx-field"><span>地点</span><input data-page="${esc(pg.id)}" data-page-field="setting" value="${esc(pg.setting)}" ${pg.locked ? "disabled" : ""} placeholder="例如：室内游泳池边" /></label><label class="sx-field"><span>时间与光线</span><input data-page="${esc(pg.id)}" data-page-field="timeLight" value="${esc(pg.timeLight)}" ${pg.locked ? "disabled" : ""} placeholder="例如：午后，明亮自然光" /></label><label class="sx-field"><span>情绪氛围</span><input data-page="${esc(pg.id)}" data-page-field="mood" value="${esc(pg.mood)}" ${pg.locked ? "disabled" : ""} placeholder="例如：清凉、放松、期待" /></label>
      <label class="sx-field"><span>动作</span><input data-page="${esc(pg.id)}" data-page-field="action" value="${esc(pg.action)}" ${pg.locked ? "disabled" : ""} placeholder="一个清晰瞬间的主要动作" /></label><label class="sx-field"><span>表情</span><input data-page="${esc(pg.id)}" data-page-field="expression" value="${esc(pg.expression)}" ${pg.locked ? "disabled" : ""} placeholder="例如：轻松微笑，看向水面" /></label><label class="sx-field"><span>镜头 / 构图</span><input data-page="${esc(pg.id)}" data-page-field="camera" value="${esc(pg.camera)}" ${pg.locked ? "disabled" : ""} placeholder="例如：全身，正面略侧" /></label>
      <label class="sx-field span3"><span>画面建议 <small>只写怎么画，不要要求图中出现文字</small></span><textarea rows="2" data-page="${esc(pg.id)}" data-page-field="notes" ${pg.locked ? "disabled" : ""}>${esc(pg.notes)}</textarea></label><div class="sx-field span3"><span>本页本地参考库 <small>可搜索动作/姿势与服装；只影响本页关键词，稳定角色外观仍优先</small></span><div class="sx-page-refs">${referencePicker(pg, "pose", "动作 / 姿势", "搜索动作库：游泳、蹲下、伸手、抬头…")}${referencePicker(pg, "costume", "服装参考", "搜索服装库：水手服、连衣裙、礼服、毛衣…")}</div></div></div><footer class="sx-page-foot"><span>连续性：改动本页会保守地标记本页及后续页的旧关键词/旧图片过期，绝不会删除旧图。</span><button type="button" class="sx-btn tiny" data-action="page-add" data-after="${esc(pg.id)}" ${p.pages.length >= Core.MAX_PAGES ? "disabled" : ""}>＋ 在此页后插入一页</button></footer></article>`;
  }
  function referencePicker(pg, kind, label, placeholder) {
    const ref = pg.refs?.[kind];
    return `<label class="sx-field"><span>${label}</span><div class="sx-ref-row"><input list="${kind === "pose" ? "sxPoseList" : "sxCostumeList"}" data-page-ref-search="${kind}" data-page="${esc(pg.id)}" value="${esc(ref?.name || "")}" placeholder="${esc(placeholder)}" ${pg.locked ? "disabled" : ""}/><button type="button" class="sx-btn tiny" data-action="ref-clear" data-page="${esc(pg.id)}" data-ref-kind="${kind}" ${!ref || pg.locked ? "disabled" : ""}>清除</button></div>${ref?.promptEnglish ? `<small class="sx-ref-hint">${esc(ref.name)} → ${esc(ref.promptEnglish.slice(0, 170))}${ref.promptEnglish.length > 170 ? "…" : ""}</small>` : `<small class="sx-ref-hint muted">未选参考条目；可从 ${S.catalog ? (kind === "pose" ? S.catalog.pose.length : S.catalog.costume.length) : "…"} 条本地${label}中搜索选择。</small>`}</label>`;
  }
  function castRow(pg, c) {
    const ch = S.project.characters.find((x) => x.id === c.characterId) || { name: c.characterId };
    return `<div class="sx-cast"><div class="sx-cast-name"><b>${esc(ch.name)}</b><small>${ch.canonical ? "稳定外观自动注入" : "AI 创作实体"}</small></div><label class="sx-field"><span>本页衣着（如：白色水手服，蓝色领巾）</span><input data-cast-page="${esc(pg.id)}" data-cast-id="${esc(c.characterId)}" data-cast-field="costume" value="${esc(c.costume)}" ${pg.locked ? "disabled" : ""} placeholder="只写衣服，不改五官/发色" /></label><label class="sx-field"><span>本页临时状态（湿发、披毛巾、史莱姆变色…）</span><input data-cast-page="${esc(pg.id)}" data-cast-id="${esc(c.characterId)}" data-cast-field="state" value="${esc(c.state)}" ${pg.locked ? "disabled" : ""} placeholder="没有可留空；写明本页此刻状态" /></label><label class="sx-field narrow"><span>实例数</span><input type="number" min="1" max="6" data-cast-page="${esc(pg.id)}" data-cast-id="${esc(c.characterId)}" data-cast-field="instances" value="${c.instances}" ${pg.locked ? "disabled" : ""}/></label><button type="button" class="sx-icon danger" data-action="cast-remove" data-page="${esc(pg.id)}" data-cast-id="${esc(c.characterId)}" ${pg.locked ? "disabled" : ""} title="移出本页">×</button></div>`;
  }

  function renderKeywords() {
    const p = S.project, pg = pageNow(); if (!pg) return `<div class="sx-empty big">先创建分页大纲。</div>`;
    if (!S.selectedPageId) S.selectedPageId = pg.id;
    const ready = p.pages.filter((x) => ["ready", "edited"].includes(x.keywords.status) && x.keywords.prompt).length;
    return `<div class="sx-section-head"><div><span class="eyebrow">KEYWORDS / PER PAGE</span><h3>逐页最终关键词</h3><p>可逐页审阅、手改或让 AI 只优化当前页。${ready}/${p.pages.length} 页关键词就绪。锁定的角色外观和画风由程序注入，不让模型自由改。</p></div><button type="button" class="sx-btn primary" data-action="keywords-generate-pending" ${S.busy ? "disabled" : ""}>AI 生成待办页关键词</button></div>
      <div class="sx-two-col"><nav class="sx-page-nav">${p.pages.map((x, i) => `<button type="button" class="${x.id === pg.id ? "active" : ""}" data-action="select-page" data-page="${esc(x.id)}"><i>${i + 1}</i><span><b>${esc(x.title)}</b><small>${statusLabel[x.keywords.status] || x.keywords.status}${x.stale ? " · 画面待更新" : ""}</small></span></button>`).join("")}</nav><div class="sx-key-panel"><div class="sx-key-head"><div><span class="eyebrow">PAGE ${String(p.pages.indexOf(pg) + 1).padStart(2, "0")}</span><h4>${esc(pg.title)}</h4></div><span class="sx-pill ${pg.keywords.status === "ready" || pg.keywords.status === "edited" ? "mint" : "warn"}">${statusLabel[pg.keywords.status] || pg.keywords.status}</span></div>
      ${pg.keywords.status === "stale" ? `<div class="sx-warning">大纲或角色在关键词生成后有修改，这份关键词可能还是旧版服装/状态。请重新生成或检查后再用。</div>` : ""}
      <div class="sx-context"><div><small>本页当前状态（唯一允许进画面的时刻）</small>${pg.cast.map((c) => { const ch = p.characters.find((x) => x.id === c.characterId); return `<p><b>${esc(ch?.name || c.characterId)}</b> · ${esc(c.costume || "未指定衣着")} · ${esc(c.state || "无临时状态")}</p>`; }).join("") || "<p>无绑定角色</p>"}<span>${esc([pg.setting, pg.timeLight, pg.mood].filter(Boolean).join(" / "))}</span></div><div class="sx-neighbor"><small>相邻页只用于衔接，不会一起画进本页</small><p>上一页：${esc(p.pages[p.pages.indexOf(pg) - 1]?.summary || "无（本页是第一页）")}</p><p>下一页：${esc(p.pages[p.pages.indexOf(pg) + 1]?.summary || "无（本页是最后一页）")}</p></div></div>
      <div class="sx-key-actions"><button type="button" class="sx-btn primary" data-action="keyword-page-ai" data-page="${esc(pg.id)}" ${S.busy ? "disabled" : ""}>${pg.keywords.prompt ? "AI 重生成本页" : "AI 生成本页关键词"}</button><button type="button" class="sx-btn" data-action="keyword-polish" data-page="${esc(pg.id)}" ${S.busy || !pg.keywords.prompt ? "disabled" : ""}>AI 优化本页（先看建议）</button><button type="button" class="sx-btn" data-action="keyword-save" data-page="${esc(pg.id)}" ${S.busy ? "disabled" : ""}>保存手改关键词</button><button type="button" class="sx-btn" data-action="stage" data-stage="album">去画册审稿 →</button></div>
      <label class="sx-field"><span>最终正向关键词 <small>实际提交内容；手改后标为“手改稿”，程序不会偷偷重写。修改后已有图会标记过期但保留。</small></span><textarea id="sxKeywordPrompt" rows="10" spellcheck="false" data-keyword-editor="prompt">${esc(pg.keywords.prompt)}</textarea></label>
      <label class="sx-field"><span>最终负向关键词</span><textarea id="sxKeywordNegative" rows="3" spellcheck="false" data-keyword-editor="negative">${esc(pg.keywords.negative)}</textarea></label>
      ${pg.keywords.notes ? `<div class="sx-notes"><b>AI 备注：</b>${esc(pg.keywords.notes)}</div>` : ""}
      ${S.pendingPolish?.pageId === pg.id ? polishPreview(pg) : ""}</div></div>`;
  }
  function polishPreview(pg) {
    const d = S.pendingPolish;
    return `<div class="sx-polish"><div class="sx-polish-head"><b>AI 优化建议（尚未采用）</b><span>旧稿 / 新建议独立保留；只有你点采用才会替换。</span></div><div class="sx-polish-grid"><div><small>当前已保存</small><pre>${esc(pg.keywords.prompt)}</pre></div><div><small>优化后建议</small><pre>${esc(d.composed.prompt)}</pre></div></div><div class="sx-actions"><button type="button" class="sx-btn primary" data-action="polish-adopt">采用建议</button><button type="button" class="sx-btn" data-action="polish-cancel">放弃建议</button></div></div>`;
  }

  function usableCandidates(pg) { return (pg.candidates || []).filter((c) => !S.missingPaths[c.path]); }
  function candidateView(pg) {
    const cid = S.viewCandidate?.[pg.id], list = usableCandidates(pg);
    return list.find((c) => c.id === cid) || list.find((c) => c.id === pg.adoptedCandidateId) || list[list.length - 1] || null;
  }
  function renderAlbum() {
    const p = S.project, pg = pageNow(); if (!pg) return `<div class="sx-empty big">先创建分页大纲与关键词。</div>`;
    if (!S.selectedPageId) S.selectedPageId = pg.id;
    const pending = pendingPages();
    const viewed = candidateView(pg), usable = usableCandidates(pg), missingCount = pg.candidates.length - usable.length, approvedCount = p.pages.filter((x) => x.approved).length, outdatedCount = usable.filter((c) => Core.candidateIsOutdated(p, pg, c)).length;
    const pageIndex = p.pages.indexOf(pg), prevPage = p.pages[pageIndex - 1], nextPage = p.pages[pageIndex + 1];
    return `<div class="sx-section-head"><div><span class="eyebrow">STORYBOOK / REVIEW & REPAIR</span><h3>成册审稿</h3><p>按顺序逐页生成；选中任意一页可看候选、改词或只重画这一页。满意稿默认受保护，旧候选始终保留。</p></div><div class="sx-actions"><label class="sx-inline-setting">每页候选<select data-project-field="candidateCount" ${S.busy ? "disabled" : ""}>${[1, 2, 3, 4].map((n) => opt(n, `${n} 张`, p.render.candidateCount)).join("")}</select></label><button type="button" class="sx-btn primary" data-action="queue-start" ${S.busy || !pending.length ? "disabled" : ""}>${S.busy && S.queueRunning ? "逐页生成中…" : `开始 / 继续生成待办（${pending.length} 页）`}</button><button type="button" class="sx-btn" data-action="queue-pause" ${!S.busy || !S.queueRunning ? "disabled" : ""}>${S.queuePaused ? "继续出图" : "完成当前页后暂停"}</button><button type="button" class="sx-btn danger" data-action="queue-stop" ${!S.busy || !S.queueRunning ? "disabled" : ""}>停止当前生成</button></div></div>
      <div class="sx-progress"><span style="width:${Math.round((p.pages.filter((x) => usableCandidates(x).length).length / p.pages.length) * 100)}%"></span></div><div class="sx-filmstrip${S.wideReview ? " compact" : ""}">${p.pages.map((x, i) => { const cs = usableCandidates(x), c = cs.find((z) => z.id === x.adoptedCandidateId) || cs[cs.length - 1], lost = x.candidates.length > 0 && !cs.length; return `<button type="button" class="sx-film-card${x.id === pg.id ? " active" : ""} ${x.approved ? "approved" : ""}${c && Core.candidateIsOutdated(p, x, c) ? " outdated" : ""}" data-action="select-page" data-page="${esc(x.id)}"><div class="sx-thumb">${c ? `<img data-src-path="${esc(c.path)}" alt="第${i + 1}页缩略图" />` : `<span>${lost ? "图片已删除 · 可补画" : x.generation.status === "running" ? "生成中…" : x.keywords.prompt ? "待生成" : "先写关键词"}</span>`}</div><b>${String(i + 1).padStart(2, "0")} · ${esc(x.title)}</b><small>${lost ? "无图 · 可一键补画" : x.approved ? "★ 满意稿" : x.stale ? "已变更 · 待更新" : x.generation.status === "failed" ? "失败 · 可重试" : x.candidates.length ? `${x.candidates.length} 个候选` : x.generation.status === "running" ? "正在画…" : "待生成"}</small></button>`; }).join("")}</div>
      <div class="sx-review-grid${S.wideReview ? " wide" : ""}"><div class="sx-stage-view"><div class="sx-stage-head"><div><span class="eyebrow">PAGE ${String(pageIndex + 1).padStart(2, "0")} / ${p.pages.length}</span><h4>${esc(pg.title)}</h4></div><div class="sx-actions sx-frame-actions"><button type="button" class="sx-btn tiny" data-action="open-frame-viewer" data-page="${esc(pg.id)}">⛶ 大图逐张查看</button><button type="button" class="sx-btn tiny" data-action="toggle-wide" title="收起右侧关键词栏，让主画面更大；需要改词时可随时退出">${S.wideReview ? "收起大图并编辑关键词" : "大图模式 · 收起侧栏"}</button><button type="button" class="sx-btn tiny" data-action="page-prev" data-page="${esc(pg.id)}" ${prevPage ? "" : "disabled"} title="上一页（不影响生成）">‹ 上一页</button><button type="button" class="sx-btn tiny" data-action="page-next" data-page="${esc(pg.id)}" ${nextPage ? "" : "disabled"} title="下一页（不影响生成）">下一页 ›</button>${pg.approved ? `<span class="sx-pill mint">★ 满意稿，受保护</span><button type="button" class="sx-btn tiny" data-action="unapprove" data-page="${esc(pg.id)}">取消保护</button>` : `<button type="button" class="sx-btn tiny" data-action="approve-viewed" data-page="${esc(pg.id)}" ${!viewed ? "disabled" : ""}>设为满意稿</button>`}<button type="button" class="sx-btn tiny" data-action="adopt-viewed" data-page="${esc(pg.id)}" ${!viewed || viewed.id === pg.adoptedCandidateId ? "disabled" : ""}>采用正在看的候选</button></div></div>
      <div class="sx-stage-image">${viewed ? `<img data-src-path="${esc(viewed.path)}" alt="第${p.pages.indexOf(pg) + 1}页正在审阅的候选" />` : pg.candidates.length && !usable.length ? `<div class="sx-empty big sx-missing-image"><b>这一页的图片已被删除或找不到</b><span>${pg.candidates.length} 条旧图片记录已失效，不再显示为空候选；本页按“没有图片”处理，无需手动清理记录。</span><button type="button" class="sx-btn primary" data-action="regen-missing" data-page="${esc(pg.id)}" ${S.busy || !pg.keywords.prompt ? "disabled" : ""}>一键重新生成本页</button>${pg.generation.error ? `<small>${esc(pg.generation.error)}</small>` : ""}</div>` : `<div class="sx-empty big"><b>${pg.generation.status === "running" ? "正在画这一页…" : pg.generation.status === "failed" ? "这一页生成失败" : pg.keywords.prompt ? "这一页还没有图" : "先为这一页准备关键词"}</b><span>${esc(pg.generation.error || "无需一次成功：先出候选，再局部重抽，满意后设为满意稿。")}</span></div>`}</div>
      ${pg.stale ? `<div class="sx-warning">本页上游内容在成图后有修改，当前图片可能仍画着旧衣服/旧状态。旧图保留；请先更新关键词，再重画本页。</div>` : ""}${pg.generation.error ? `<div class="sx-warning bad">上次生成失败：${esc(pg.generation.error)}</div>` : ""}
      <div class="sx-actions regen-actions"><button type="button" class="sx-btn primary" data-action="regen-random" data-page="${esc(pg.id)}" ${S.busy || !pg.keywords.prompt ? "disabled" : ""}>重画本页 · 换新种子</button><button type="button" class="sx-btn" data-action="regen-fixed" data-page="${esc(pg.id)}" ${S.busy || !pg.keywords.prompt || !pg.candidates.length ? "disabled" : ""}>重画本页 · 沿用上次种子</button><span>只影响本页；预计生成 ${p.render.candidateCount} 张候选</span></div>
      ${usable.length ? `<div class="sx-candidates"><div class="sx-subhead"><b>候选池 · ${usable.length} 张${outdatedCount ? `（含 ${outdatedCount} 张旧版本）` : ""}</b><span>新版本优先作为采用稿；旧版本不删除、不覆盖，醒目标记并保留，可在作品栏逐张查看时批量删除。${missingCount ? `另有 ${missingCount} 条已删除/缺失的图片记录已忽略。` : ""}</span></div><div class="sx-candidate-grid">${usable.map((c, i) => { const old = Core.candidateIsOutdated(p, pg, c); return `<button type="button" class="sx-candidate${viewed?.id === c.id ? " active" : ""}${old ? " outdated" : ""}" data-action="view-candidate" data-page="${esc(pg.id)}" data-candidate="${esc(c.id)}"><img data-src-path="${esc(c.path)}" alt="候选${i + 1}" />${old ? `<em class="sx-old-flag">旧版本</em>` : ""}<span>${old ? "已被新版本替代 · 仍保留" : c.id === pg.adoptedCandidateId ? "当前采用" : "候选 " + (i + 1)} · seed ${esc(c.seed)}</span></button>`; }).join("")}</div></div>` : ""}
      <div class="sx-metadata">${viewed ? `<div><small>实际种子</small><b>${esc(viewed.seed)}</b></div><div><small>尺寸</small><b>${esc(viewed.width)} × ${esc(viewed.height)}</b></div><div><small>模型 / 步数</small><b>${esc(viewed.metadata.model || "—")} · ${esc(viewed.metadata.totalSteps || viewed.metadata.steps || "—")} 步</b></div><div><small>生成时间</small><b>${esc(String(viewed.createdAt).replace("T", " ").slice(0, 19))}</b></div>` : ""}</div></div>
      <aside class="sx-key-panel review-side"><span class="eyebrow">REPAIR THIS PAGE</span><h4>本页关键词与状态</h4><div class="sx-context compact"><div><small>当前必须画出的状态</small>${pg.cast.map((c) => { const ch = p.characters.find((x) => x.id === c.characterId); return `<p><b>${esc(ch?.name || c.characterId)}</b> · ${esc(c.costume || "未指定衣着")} · ${esc(c.state || "无临时状态")}</p>`; }).join("") || "<p>无绑定角色</p>"}</div></div><label class="sx-field"><span>最终正向关键词（可手改后只重画本页）</span><textarea id="sxKeywordPrompt" rows="12" spellcheck="false" data-keyword-editor="prompt">${esc(pg.keywords.prompt)}</textarea></label><label class="sx-field"><span>负向关键词</span><textarea rows="3" spellcheck="false" data-keyword-editor="negative">${esc(pg.keywords.negative)}</textarea></label><div class="sx-actions"><button type="button" class="sx-btn primary" data-action="keyword-save" data-page="${esc(pg.id)}" ${S.busy ? "disabled" : ""}>保存本页关键词</button><button type="button" class="sx-btn" data-action="keyword-polish" data-page="${esc(pg.id)}" ${S.busy || !pg.keywords.prompt ? "disabled" : ""}>AI 优化本页（先看建议）</button><button type="button" class="sx-btn" data-action="stage" data-stage="keywords">在大纲/关键词页检查</button></div>${S.pendingPolish?.pageId === pg.id ? polishPreview(pg) : ""}<div class="sx-note-small">手臂/手指/接触姿势不理想时：可以直接重抽本页换候选；要修衣着或动作，先改关键词或回大纲更新，再重画。不要满意就保留旧图，不会自动覆盖。</div></aside></div>`;
  }

  function renderOrder() {
    const p = S.project, allEntries = Core.albumEntries(p);
    const entries = allEntries.filter((entry) => entry.kind !== "candidate" || !S.missingPaths[entry.candidate.path]);
    const hiddenMissing = allEntries.filter((entry) => entry.kind === "candidate" && S.missingPaths[entry.candidate.path]).length;
    const extraCount = entries.filter((entry) => entry.kind === "extra").length;
    const candidateCount = entries.filter((entry) => entry.kind === "candidate").length;
    const placeholderCount = entries.filter((entry) => entry.kind === "page").length;
    const cards = entries.map((entry, index) => {
      if (entry.kind === "candidate") {
        const pg = entry.page, candidate = entry.candidate, pageNumber = p.pages.indexOf(pg) + 1;
        const raw = Array.isArray(pg.candidates) ? pg.candidates : [], candidateNumber = Math.max(1, raw.findIndex((x) => x.id === candidate.id) + 1);
        const old = Core.candidateIsOutdated(p, pg, candidate), adopted = candidate.id === pg.adoptedCandidateId;
        const label = old ? "旧版本" : adopted ? (pg.approved ? "当前采用 · 满意稿" : "当前采用") : `候选 ${candidateNumber}`;
        const seed = candidate.seed ?? "—";
        return `<article class="sx-order-card candidate${old ? " outdated" : ""}" data-album-id="${esc(entry.id)}" data-album-kind="candidate">
          <span class="sx-order-handle" draggable="true" data-album-handle="${esc(entry.id)}" title="按住把手拖动排序">⠿</span>
          <div class="sx-order-no">${String(index + 1).padStart(2, "0")}</div>
          <div class="sx-order-thumb candidate"><img data-src-path="${esc(candidate.path)}" alt="${esc(pg.title)} · ${esc(label)}" /></div>
          <div class="sx-order-body"><span class="sx-pill ${old ? "warn" : adopted ? "mint" : ""}">故事页 ${pageNumber} · ${esc(label)}</span><b>${esc(pg.title)}</b><small>${old ? `已标记旧版本，仍保留在本机 · seed ${esc(seed)}` : `候选 ${candidateNumber}/${raw.length} · seed ${esc(seed)}${adopted ? " · 当前采用稿" : ""}`}</small></div>
          <div class="sx-order-actions"><button type="button" class="sx-icon" data-action="order-up" data-album-id="${esc(entry.id)}" title="前移" ${index === 0 ? "disabled" : ""}>↑</button><button type="button" class="sx-icon" data-action="order-down" data-album-id="${esc(entry.id)}" title="后移" ${index === entries.length - 1 ? "disabled" : ""}>↓</button><button type="button" class="sx-btn tiny" data-action="order-open-page" data-page="${esc(pg.id)}" data-candidate="${esc(candidate.id)}">审稿 ↗</button></div>
        </article>`;
      }
      if (entry.kind === "page") {
        const pg = entry.page;
        const pageNumber = p.pages.indexOf(pg) + 1;
        return `<article class="sx-order-card placeholder" data-album-id="${esc(entry.id)}" data-album-kind="page">
          <span class="sx-order-handle" draggable="true" data-album-handle="${esc(entry.id)}" title="按住把手拖动排序">⠿</span>
          <div class="sx-order-no">${String(index + 1).padStart(2, "0")}</div>
          <div class="sx-order-thumb"><span>${pg.keywords.prompt ? "待生成" : "无图"}</span></div>
          <div class="sx-order-body"><span class="sx-pill lime">故事页 ${pageNumber} · 尚无候选图</span><b>${esc(pg.title)}</b><small>这个页面当前没有候选图，先保留为空白位置；生成后会替换为逐张候选卡片。</small></div>
          <div class="sx-order-actions"><button type="button" class="sx-icon" data-action="order-up" data-album-id="${esc(entry.id)}" title="前移" ${index === 0 ? "disabled" : ""}>↑</button><button type="button" class="sx-icon" data-action="order-down" data-album-id="${esc(entry.id)}" title="后移" ${index === entries.length - 1 ? "disabled" : ""}>↓</button><button type="button" class="sx-btn tiny" data-action="order-open-page" data-page="${esc(pg.id)}">审稿 ↗</button></div>
        </article>`;
      }
      const extra = entry.extra;
      return `<article class="sx-order-card extra" data-album-id="${esc(entry.id)}" data-album-kind="extra">
        <span class="sx-order-handle" draggable="true" data-album-handle="${esc(entry.id)}" title="按住把手拖动排序">⠿</span>
        <div class="sx-order-no">${String(index + 1).padStart(2, "0")}</div>
        <div class="sx-order-thumb extra"><img data-src-path="${esc(extra.path)}" alt="${esc(extra.title)}" /></div>
        <div class="sx-order-body"><span class="sx-pill mint">外部画面</span><input class="sx-order-title" data-extra-title="${esc(entry.id)}" maxlength="160" value="${esc(extra.title)}" title="可修改画册内标题；不会改原文件名" /><small>${esc(extra.name)}${extra.width ? ` · ${extra.width} × ${extra.height}` : ""} · 已复制到本项目</small></div>
        <div class="sx-order-actions"><button type="button" class="sx-icon" data-action="order-up" data-album-id="${esc(entry.id)}" title="前移" ${index === 0 ? "disabled" : ""}>↑</button><button type="button" class="sx-icon" data-action="order-down" data-album-id="${esc(entry.id)}" title="后移" ${index === entries.length - 1 ? "disabled" : ""}>↓</button><button type="button" class="sx-btn tiny danger" data-action="order-remove-extra" data-album-id="${esc(entry.id)}" title="从画册移出这张外部画面">移出</button></div>
      </article>`;
    }).join("");
    return `<div class="sx-section-head"><div><span class="eyebrow">ALBUM / ORDER &amp; INSERTS</span><h3>顺序编辑</h3><p>故事页的每一张候选图（当前采用、其他候选、已标记旧版本）和外部画面都能单独排序。顺序只影响画册浏览、逐张查看和作品栏；不改剧情、关键词、候选状态与旧图，也不会把页面标记为待更新。</p></div><button type="button" class="sx-btn primary" data-action="order-add-extras" ${S.busy || (p.extras || []).length >= Core.MAX_EXTRAS ? "disabled" : ""}>＋ 插入外部画面</button></div>
      <div class="sx-order-note"><b>排序范围：</b>同一故事页的全部候选图会逐张列出；拖动卡片左侧 ⠿ 把手，或使用 ↑ / ↓ 按钮，可以把候选图放到任意位置，包括与别的故事页、外部画面交错。只改展示顺序，不删除、不替换、不重抽候选，也不改变“当前采用”和“满意稿”状态；旧版本仍带旧版标记保留。<br><b>插入说明：</b>外部图片会复制到项目目录，原文件不改动；移出只取消引用，不删除原文件或项目内复制件，项目删除时才清除复制件。</div>
      <div class="sx-order-summary"><span class="sx-pill">画册顺序 ${entries.length} 项</span><span class="sx-pill lime">${p.pages.length} 页故事 · ${candidateCount} 张候选图</span>${placeholderCount ? `<span class="sx-pill warn">${placeholderCount} 个空页位置</span>` : ""}<span class="sx-pill mint">${extraCount} 张外部画面</span>${hiddenMissing ? `<span class="sx-pill warn">已隐藏 ${hiddenMissing} 张已删除/缺失图</span>` : ""}<span class="sx-note-small">拖动卡片左侧 ⠿ 把手，或使用 ↑ / ↓ 按钮；排序后自动保存。</span></div>
      ${entries.length ? `<div class="sx-order-grid" data-order-list>${cards}</div>` : hiddenMissing ? `<div class="sx-empty big"><b>当前没有可显示的候选图或外部画面</b><span>已删除或找不到文件的图片记录会自动隐藏，不占排序位置，也不会出现在逐张查看器里。可以回到“画册审稿”重画缺图页，或插入外部画面。</span></div>` : `<div class="sx-empty big"><b>画册里还没有画面</b><span>可以先插入外部画面，或回到“故事与分页大纲”创建页面并出图。</span></div>`}`;
  }

  async function hydrateImages() {
    const nodes = [...document.querySelectorAll("#storyApp img[data-src-path]")];
    if (!nodes.length) return;
    let becameMissing = false;
    await Promise.all(nodes.map(async (img) => {
      const path = img.dataset.srcPath;
      if (!path || S.missingPaths[path]) return;
      let task = S.pendingUrls.get(path);
      if (!task) {
        task = (async () => {
          try {
            if (!(await bridge.storyImageExists(path))) { S.urls[path] = ""; return { missing: true }; }
            if (!S.urls[path]) S.urls[path] = (await bridge.storyImage(path)) || "";
            return S.urls[path] ? { url: S.urls[path] } : { missing: true };
          } catch { return { missing: true }; }
        })();
        S.pendingUrls.set(path, task);
        task.finally(() => { if (S.pendingUrls.get(path) === task) S.pendingUrls.delete(path); }).catch(() => {});
      }
      const result = await task;
      if (result.missing) {
        becameMissing = true;
        // Missing files are not candidates; never leave an empty image frame or protect a vanished artwork.
        const pg = S.project?.pages.find((x) => x.approved && x.candidates.some((c) => c.path === path));
        if (pg) { S.project = Core.setApproved(S.project, pg.id, false); S.dirty = true; }
        if (!S.missingPaths[path]) S.missingPaths[path] = true;
      } else if (result.url && img.isConnected) img.src = result.url;
    }));
    if (becameMissing) { S.dirty = true; await flushSave(); render(); }
  }

  function stopTyping() { return Boolean(S.busy); }
  function apply(next, { history = true, reason = "" } = {}) {
    if (!next || next === S.project) return;
    if (history) { S.history.push(Core.clone(S.project)); if (S.history.length > 30) S.history.shift(); S.future = []; }
    S.project = next; S.dirty = true; scheduleSave(); render();
  }
  function scheduleSave(delay = 350) {
    clearTimeout(S.saveTimer); S.dirty = true;
    S.saveTimer = setTimeout(() => { S.saveTimer = null; void flushSave(); }, delay);
  }
  async function flushSave() {
    if (S.saveTimer) { clearTimeout(S.saveTimer); S.saveTimer = null; }
    if (!S.project) return;
    if (S.saving) { await S.saving.catch(() => {}); }
    if (!S.dirty) return;
    const snapshot = Core.clone(S.project); S.dirty = false;
    S.saving = bridge.storySave(snapshot).then(async (saved) => { if (S.project?.id === saved.id && !S.dirty) S.project = saved; await refreshList(); }).catch((e) => { S.error = `保存失败：${e.message || e}`; S.dirty = true; }).finally(() => { S.saving = null; });
    await S.saving;
  }

  async function createFromForm() {
    if (S.busy) return;
    const brief = $("#storyNewBrief")?.value.trim() || ""; if (!brief) { notice("先写下你的故事想法。", true); render(); return; }
    const title = $("#storyNewTitle")?.value.trim() || "";
    const styleId = $("#storyNewStyle")?.value || "anime-cel", aspect = $("#storyNewAspect")?.value || "3:4", preset = $("#storyNewPreset")?.value || "draft";
    const hint = Number($("#storyNewPages")?.value) || null;
    S.busy = "outline"; notice("正在识别故事里的角色…"); render();
    try {
      const chars = await HOST.resolveCharacters(brief);
      let p = Core.createProject({ title: title || brief.replace(/\s+/g, "").slice(0, 16) + "…", brief, styleId, aspect, pageCountHint: hint, preset, characters: chars });
      p = await bridge.storySave(p); S.project = p; S.history = []; S.future = []; S.stage = "outline"; S.selectedPageId = null; S.dirty = false;
      await refreshList(); S.busy = ""; render();
      await generateOutline();
    } catch (e) { S.busy = ""; notice(`创建失败：${e.message || e}`, true); render(); }
  }

  async function llmJson(messages, retryFactory = null, storySchema = "keywords") {
    const runtimeConfig = await bridge.getConfig();
    if (String(runtimeConfig?.llmMode || "local") !== "local") throw new Error("严格本地模式：大纲与关键词仅使用本机 AI。请到设置把 AI 模式切回本地；故事画室不会将文本发送到外部 API。");
    let lastError;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const res = await bridge.llmChat({ messages: attempt && retryFactory ? retryFactory(lastError?.message || "格式错误") : messages, storySchema });
      const raw = String(res?.content || ""); if (!raw.trim()) { lastError = new Error("本地 AI 没有返回内容"); continue; }
      try { return { data: Core.extractJson(raw), raw }; } catch (e) { lastError = e; }
    }
    throw lastError || new Error("本地 AI 输出无法解析");
  }
  async function generateOutline() {
    if (S.busy || !S.project) return;
    const originalProject = S.project, totalPages = Math.min(Core.MAX_PAGES, Math.max(1, Number(originalProject.settings.pageCountHint) || 5)), existing = originalProject.pages.length;
    const resuming = existing > 0 && existing < totalPages;
    if (existing && !resuming && !confirm("重新让 AI 编排会覆盖当前的分页、手改内容及页面对应关系。旧项目版本仍保存在本机历史中。继续吗？")) return;
    await flushSave(); S.busy = "outline"; S.error = ""; S.history.push(Core.clone(originalProject)); if (S.history.length > 30) S.history.shift(); S.future = [];
    const BATCH = 6; let start = resuming ? existing : 0, current = originalProject, lastWarnings = [];
    S.notice = totalPages > BATCH ? `长故事分批规划：共 ${totalPages} 页，每批最多 ${BATCH} 页，逐批保存可断点续跑。` : "本地 AI 正在编排故事，请保持软件运行。"; render();
    try {
      while (start < totalPages && S.project?.id === originalProject.id) {
        const count = Math.min(BATCH, totalPages - start);
        S.notice = totalPages > BATCH ? `本地 AI 正在规划第 ${start + 1}–${start + count} 页，共 ${totalPages} 页（已完成 ${start}/${totalPages}，逐批自动保存）。` : "本地 AI 正在编排故事，请保持软件运行。"; render();
        const opts = { startIndex: start, count, totalPages };
        const messages = Core.buildOutlineChunkMessages(current, opts);
        const storyKey = (pg) => String(pg.summary || "").replace(/[\s，。,.!！?？:：;；]/g, "").toLowerCase();
        const earlierKeys = new Set(current.pages.slice(0, start).map(storyKey).filter((x) => x.length >= 8));
        let next = null, warnings = [], repeated = null;
        for (let attempt = 0; attempt < 3 && !next; attempt += 1) {
          const requestMessages = attempt ? [...messages, { role: "user", content: `上一回复不合格：它重复了已经写过的页「${repeated?.title || "已有页"}」：${String(repeated?.summary || "").slice(0, 140)}。绝不能重写、复制或换标题复述已有事件。现在必须写全新的第 ${start + 1}–${start + count} 页，从第 ${start} 页之后继续推进新地点/新动作/新结果；每页 summary/title 必须与所有前文不同，不要提前跳到结局，也不要删除已有页。只输出合法 JSON。` }] : messages;
          const { data } = await llmJson(requestMessages, (why) => [...requestMessages.slice(0, 1), { role: "user", content: `上一次输出无法解析（${why}）。请严格只重新输出这一批 ${count} 页的合法 JSON：顶层 {title,characters,pages}，pages 恰好 ${count} 项，不能重复前文。不要 Markdown。` }], "outline");
          const candidate = Core.normalizeOutline(data, current, { startIndex: start });
          const fresh = candidate.project.pages.slice(start), seen = new Set();
          const duplicate = fresh.find((pg) => { const key = storyKey(pg); if (key.length < 8) return false; if (earlierKeys.has(key) || seen.has(key)) return true; seen.add(key); return false; });
          if (duplicate) { repeated = duplicate; S.notice = `检测到续写重复前文「${duplicate.title}」，正在要求本地 AI 继续下一段（第 ${attempt + 1}/3 次）…`; render(); continue; }
          next = candidate.project; warnings = candidate.warnings;
        }
        if (!next) throw new Error(`续写批连续返回了与前文重复的页面「${repeated?.title || ""}」，为避免伪剧情已拒绝追加；已完成的前 ${start} 页保留，可稍后点继续重试`);
        const added = next.pages.length - start; if (added <= 0) throw new Error("本批没有返回任何新页面");
        current = next; S.project = current; S.dirty = true; S.stage = "outline"; S.selectedPageId = current.pages[start]?.id || current.pages[0]?.id; lastWarnings = warnings;
        start += added; await flushSave(); render();
      }
      if (S.project?.id !== originalProject.id) return;
      S.busy = ""; S.collapsedPages = new Set(current.pages.length > 8 ? current.pages.map((pg) => pg.id) : []); S.notice = `大纲已生成：${current.pages.length} 页。${totalPages > BATCH ? `分 ${Math.ceil(current.pages.length / BATCH)} 批完成并已保存；` : ""}${current.pages.length > 8 ? "为避免长故事编辑卡顿，多页已折叠，点“展开编辑”即可修改；" : ""}之后可逐页审阅衣装/状态与角色，再生成关键词。${lastWarnings.length ? " 提醒：" + lastWarnings.join("；") : ""}`; await flushSave(); render();
    } catch (e) { S.busy = ""; S.project = current; S.dirty = false; const done = current.pages.length; notice(`大纲生成在第 ${done}/${totalPages} 页中断：${e.message || e}。${done ? `已完成 ${done} 页并保留，可点“继续编排剩余页”断点续跑，不会丢掉已完成页。` : "现有内容没有被改动。"}`, true); render(); }
  }

  function parseKeywordDraft(data) {
    const prompt = String(data?.prompt || data?.positive || "").trim(); if (!prompt) throw new Error("缺少 prompt");
    if (/[\u3400-\u9fff]/.test(prompt)) throw new Error("prompt 混入中文，必须改为英文标签");
    if (prompt.length < 30) throw new Error("prompt 太短，未给出足够画面标签");
    const tail = prompt.split(/[,，]/).pop().trim();
    if (/^[a-z]$/i.test(tail) || /(?:^|\s)[a-z]$/i.test(tail)) throw new Error("prompt 最后一项像是被截断的半句话，未完整写完");
    if (/(?:^|,\s*)(?:lumen studio flow|lumen studio)(?:\s*,|$)/i.test(prompt)) throw new Error("prompt 混入作品/软件名，不是本页画面标签");
    let neg = data.negative_additions; if (Array.isArray(neg)) neg = neg.join(", "); neg = String(neg || "").split(/[,，\n]+/).map((x) => x.trim()).filter((x) => x && !/[\u3400-\u9fff]/.test(x));
    return { prompt, negative_additions: neg, notes: String(data.notes || "").slice(0, 600) };
  }
  async function keywordForPage(pageId, polish = false, preview = false) {
    if (S.busy || !S.project) return;
    const page = S.project.pages.find((x) => x.id === pageId); if (!page) return;
    if (!polish && ["ready", "edited"].includes(page.keywords.status) && !page.stale && !confirm("这一页已有保存的关键词。重新生成会替换当前关键词（若已手改也会被覆盖），旧项目版本仍可恢复。继续吗？")) return;
    await flushSave(); S.busy = polish ? "polish" : "keyword"; S.error = ""; S.notice = polish ? "正在比较并优化当前页关键词…" : `正在为第 ${S.project.pages.indexOf(page) + 1} 页编写关键词…`; render();
    try {
      const p = S.project, styleSpec = { ...styleNow(p), costumeCatalog: S.catalog?.costume || [] };
      const messages = polish ? Core.buildKeywordPolishMessages(p, pageId, styleSpec) : Core.buildKeywordMessages(p, pageId, styleSpec);
      const guide = Core.resolveCostumeGuide(p, page, styleSpec), guideCounts = { library: guide.filter((g) => g.source === "library-hit").length, translated: guide.filter((g) => g.source === "explicit-unmatched").length, inferred: guide.filter((g) => g.source === "plot-inferred" || g.source === "continuity-inferred").length };
      let draft = null, issue = "", transportFailures = 0, transportBlocked = false, recovered = false;
      // One unified retry loop covers BOTH invalid JSON and valid JSON with unusable fields.
      for (let attempt = 0; attempt < 4 && !draft; attempt += 1) {
        let request = messages;
        if (attempt) {
          request = Core.buildKeywordRepairRequest(p, pageId, issue, styleSpec);
          if (attempt >= 2) request.push({ role: "user", content: `这是第 ${attempt + 1} 次尝试，请勿重复上次错误（${issue}）。只输出一个完整合法JSON对象，键只能是 prompt(string), negative_additions(string数组), notes(string)。prompt 必须是完整英文逗号标签；未收录的服装照常翻译，未写服装按连续性提示推断，不得拒绝或留空。` });
        }
        let res;
        try { res = await bridge.llmChat({ messages: request, storySchema: "keywords" }); }
        catch (e) { issue = `本地AI调用失败：${String(e?.message || e).slice(0, 240)}`; transportFailures += 1; if (transportFailures >= 2) { transportBlocked = true; break; } continue; }
        const raw = String(res?.content || "");
        if (!raw.trim()) { issue = "本地AI返回为空（可能仍在思考、输出被中止或上下文不足）"; continue; }
        try {
          const obj = Core.extractJson(raw);
          draft = parseKeywordDraft(obj); break;
        } catch (e) {
          issue = String(e?.message || e);
          const salvaged = Core.salvageKeywordDraft(raw);
          if (salvaged) { try { draft = parseKeywordDraft(salvaged); recovered = true; break; } catch (again) { issue = String(again?.message || again); } }
        }
      }
      if (!draft && !transportBlocked) {
        // Last resort: constrain only the transport format, not the creative content. Plain English tags are wrapped locally.
        S.notice = `第 ${p.pages.indexOf(page) + 1} 页的结构化输出暂未合格，正在用纯文本标签恢复（不会覆盖旧稿）…`; render();
        try {
          const res = await bridge.llmChat({ messages: Core.buildKeywordPlainRescueMessages(p, pageId, styleSpec, issue), storySchema: "keywords_plain" });
          const salvaged = Core.salvageKeywordDraft(String(res?.content || ""));
          if (salvaged) { draft = parseKeywordDraft(salvaged); recovered = true; }
        } catch (e) { issue = `${issue}；纯文本恢复调用失败：${String(e?.message || e).slice(0, 180)}`; }
      }
      if (!draft) throw new Error(`${issue || "本地模型未给出可用关键词"}。旧关键词没有被覆盖；重试本页时会重新请求，不会丢掉其他已完成页`);
      if (recovered) { draft.notes = `[容错恢复] ${draft.notes || "模型未返回完整JSON，已从英文标签/部分输出恢复；请审阅衣着与场景后再生成。"}`.slice(0, 600); }
      if (S.project.id !== p.id) return;
      if (polish || preview) { const composed = Core.compileKeywords(p, page, draft, styleNow(p)); S.busy = ""; S.notice = ""; S.pendingPolish = { pageId, draft, composed }; render(); return; }
      const result = Core.saveAiKeywords(p, pageId, draft, styleSpec); S.busy = ""; S.notice = `第 ${p.pages.indexOf(page) + 1} 页关键词已生成，角色外观与画风已注入。${recovered ? "本次触发自动容错恢复，建议优先审阅。" : ""} 服装解析：库命中 ${guideCounts.library} 项${guideCounts.translated ? `；未收录按原文翻译 ${guideCounts.translated} 项` : ""}${guideCounts.inferred ? `；按前情/情节推断 ${guideCounts.inferred} 项` : ""}。`; S.selectedPageId = pageId; apply(result.project, { reason: "keyword-ai" }); await flushSave(); return { ok: true };
    } catch (e) { S.busy = ""; notice(`关键词生成失败：${e.message || e}。原有关键词没有被覆盖。`, true); render(); return { ok: false, error: String(e.message || e) }; }
  }
  async function generatePendingKeywords() {
    if (S.busy) return;
    const ids = S.project.pages.filter((x) => !x.locked && (!x.keywords.prompt || x.keywords.status === "stale" || x.keywords.status === "empty")).map((x) => x.id);
    if (!ids.length) { notice("所有未锁定页面都有最新关键词。可直接手改或做单页优化。"); render(); return; }
    let completed = 0; const failed = [];
    for (let order = 0; order < ids.length; order += 1) {
      const id = ids[order]; if (S.busy) break; const pg = S.project.pages.find((x) => x.id === id); if (!pg) continue;
      const label = `第${S.project.pages.indexOf(pg) + 1}页「${pg.title}」`;
      const result = await keywordForPage(id, false, false);
      if (result?.ok) completed += 1; else failed.push(label);
    }
    if (failed.length) { notice(`本批关键词已保存成功 ${completed}/${ids.length} 页；失败：${failed.join("、")}。失败页原内容保留，可在左侧单独重试；不会再因一页失败而中止其余页。`, true); render(); }
    else { S.notice = `待办页关键词处理完成：${completed}/${ids.length} 页成功，请在左侧逐页审阅。`; S.error = ""; render(); }
  }
  function saveManual(pageId) {
    const prompt = $("#sxKeywordPrompt")?.value || "", negative = $("#sxKeywordNegative")?.value || "";
    try { const p = Core.saveManualKeywords(S.project, pageId, prompt, negative); notice("已保存手改关键词；若本页已有成图，它们会被标记为待更新但不会删除。"); apply(p, { reason: "keywords-manual" }); void flushSave(); } catch (e) { notice(e.message, true); render(); }
  }

  function pendingPages() {
    return (S.project?.pages || []).filter((x) => { if (!["ready", "edited"].includes(x.keywords.status) || !x.keywords.prompt) return false; const usable = usableCandidates(x); return !(x.approved && usable.length) && (!usable.length || x.stale); }).map((x) => x.id);
  }
  async function ensureEngine() {
    let h; try { h = await bridge.health(); } catch {}
    if (!h?.ok) { notice("引擎当前离线，正在启动本地引擎…"); render(); await bridge.start(); for (let i = 0; i < 30; i += 1) { await new Promise((r) => setTimeout(r, 1000)); try { h = await bridge.health(); if (h?.ok) break; } catch {} } if (!h?.ok) throw new Error("本地 ComfyUI 未就绪，请到侧栏检查引擎状态"); }
  }
  async function generatePages(ids, { seedMode = "random" } = {}) {
    if (S.busy || !ids.length) return;
    S.queueRunning = true; S.queuePaused = false; S.queueStopped = false; S.busy = "generate"; S.error = ""; S.notice = "正在准备本地引擎…";
    const runtimeConfig = await bridge.getConfig();
    if (String(runtimeConfig?.engine || "local") !== "local") { S.queueRunning = false; S.busy = ""; notice("严格本地模式：本机生图引擎当前被设为外部 API。请到设置切回本机 ComfyUI，故事画室不会将页面提交到外部服务。", true); render(); return; }
    render();
    try {
      await ensureEngine();
      for (const id of ids) {
        if (!S.queueRunning) break;
        if (S.queuePaused) break;
        const p = S.project, pg = p.pages.find((x) => x.id === id); if (!pg) continue;
        if (!pg.keywords.prompt || pg.keywords.status === "stale") continue;
        if (pg.approved && usableCandidates(pg).length) continue;
        S.notice = `正在画第 ${p.pages.indexOf(pg) + 1}/${p.pages.length} 页：${pg.title} · ${p.render.candidateCount} 张候选`; render();
        let next = Core.setGenerationStatus(p, id, "running"); S.project = next; S.dirty = true; render(); await bridge.storySave(next);
        try {
          const rp = HOST.renderPreset(p.render.preset, p.aspect, p.styleId);
          const lastSeed = pg.candidates[pg.candidates.length - 1]?.seed ?? pg.generation.lastSeed;
          const seed = seedMode === "fixed" && Number.isFinite(Number(lastSeed)) && Number(lastSeed) >= 0 ? Number(lastSeed) : Math.floor(Math.random() * 2147483000);
          const subjectCount = pg.cast.reduce((n, c) => n + Math.max(1, Number(c.instances) || 1), 0);
          const storyHasNonhuman = pg.cast.some((c) => { const ch = p.characters.find((x) => x.id === c.characterId); return ch && !ch.canonical; });
          const payload = { ...rp, prompt: pg.keywords.prompt, originalPrompt: pg.keywords.prompt, negative: pg.keywords.negative, originalNegative: pg.keywords.negative, batch: p.render.candidateCount, seed, performanceProfile: rp.performanceProfile, pixelProfile: rp.pixelProfile, autoCorrect: false, faceDetail: false, repairNote: "", storyStudio: true, storyProjectId: p.id, storyProjectTitle: p.title, storyPageId: id, storyPageTitle: pg.title, storyPageNumber: p.pages.indexOf(pg) + 1, storySubjectCount: subjectCount, storyHasNonhuman, repeatIdentity: Core.compileKeywords(p, pg, { prompt: pg.keywords.draft || "", negative_additions: [] }, styleNow(p)).repeatIdentity };
          const res = await bridge.generate(payload);
          if (!res?.images?.length) throw new Error("生成器没有返回图片");
          for (const im of res.images) if (im.url && im.path) S.urls[im.path] = im.url;
          if (S.queueStopped) { notice("当前页已停止。已完成的其他页与旧候选都保留。"); break; }
          let updated = Core.addCandidate(S.project, id, res.images, { prompt: pg.keywords.prompt, negative: pg.keywords.negative, seed, preset: p.render.preset, provider: "local-comfyui" });
          let pp = updated.pages.find((x) => x.id === id);
          if (!pp.candidates.some((c) => c.id === pp.adoptedCandidateId && !S.missingPaths[c.path])) { const replacement = pp.candidates.find((c) => !S.missingPaths[c.path]); if (replacement) { updated = Core.adoptCandidate(updated, id, replacement.id, false); pp = updated.pages.find((x) => x.id === id); } }
          pp.generation.lastSeed = seed; updated.render.lastSeed = seed;
          S.project = updated; S.dirty = true; S.notice = `第 ${p.pages.indexOf(pg) + 1} 页已返回 ${res.images.length} 张候选。可点开比较、采用或设为满意稿。`; render(); await flushSave();
        } catch (e) {
          if (!S.queueStopped && S.project) { S.project = Core.setGenerationStatus(S.project, id, "failed", String(e?.message || e).slice(0, 900)); S.dirty = true; await flushSave(); }
          if (S.queueStopped) { notice("已停止当前生成；旧图与已完成页保持原样。", true); break; }
          S.notice = `第 ${p.pages.indexOf(pg) + 1} 页失败：${String(e?.message || e).slice(0, 160)}。旧候选仍保留，可稍后重试。`; break;
        }
      }
      if (S.queuePaused && S.queueRunning) { S.notice = "已在当前页完成后暂停。点击“开始 / 继续生成待办”可续跑未完成页。"; S.queuePaused = false; }
    } catch (e) { S.error = `无法开始出图：${e.message || e}`; }
    S.queueRunning = false; S.queueStopped = false; S.busy = ""; render(); await flushSave();
  }

  async function openProject(id, preferredStage = "outline", preferredPageId = "") {
    if (S.busy) return; await flushSave();
    try { const p = await bridge.storyLoad(id); S.project = Core.ensureProject(p); S.history = []; S.future = []; S.stage = ["album", "keywords", "order"].includes(preferredStage) ? preferredStage : "outline"; S.wideReview = preferredStage === "album"; S.selectedPageId = S.project.pages.find((pg) => pg.id === preferredPageId)?.id || S.project.pages[0]?.id || null; S.pendingPolish = null; S.viewCandidate = {}; S.collapsedPages = new Set(S.project.pages.length > 8 ? S.project.pages.map((pg) => pg.id) : []); S.notice = preferredStage === "album" ? "已打开该页审稿：当前为收起侧栏的大图模式，可用上方按钮逐页切换或打开“大图逐张查看”；需要改关键词时点“退出大图并编辑”。" : ""; S.error = ""; S.dirty = false; render(); if (preferredStage === "album") setTimeout(() => document.querySelector(".sx-stage-view")?.scrollIntoView({ block: "start" }), 0); } catch (e) { notice(`打开失败：${e.message || e}`, true); render(); }
  }
  async function handleAction(action, el) {
    const p = S.project, pageId = el.dataset.page || "";
    if (action === "new-project") { if (S.busy) return; await flushSave(); S.project = null; S.stage = "outline"; S.notice = ""; S.error = ""; S.pendingPolish = null; render(); return; }
    if (action === "open-project") { await openProject(el.dataset.id); return; }
    if (action === "stage") { S.stage = el.dataset.stage; S.pendingPolish = null; if (!S.selectedPageId) S.selectedPageId = p?.pages[0]?.id; render(); return; }
    if (!p) return;
    if (action === "undo") { if (!S.history.length || S.busy) return; S.future.push(Core.clone(p)); S.project = S.history.pop(); S.dirty = true; scheduleSave(); render(); return; }
    if (action === "redo") { if (!S.future.length || S.busy) return; S.history.push(Core.clone(p)); S.project = S.future.pop(); S.dirty = true; scheduleSave(); render(); return; }
    if (action === "save-now") { await flushSave(); notice("项目已保存到本机。"); render(); return; }
    if (action === "character-search") { const q = $("#sxCharacterSearch")?.value.trim() || ""; if (!q) { S.charSearchResults = []; render(); return; } S.charQuery = q; try { S.charSearchResults = await HOST.searchCharacters(q, 24); if (!S.charSearchResults.length) notice("角色库未找到匹配项。可试试中文名、英文名或作品名。"); render(); } catch (e) { notice(e.message, true); render(); } return; }
    if (action === "character-add") { const c = S.charSearchResults[Number(el.dataset.index)]; if (!c) return; const before = p.characters.length, next = Core.addCharacter(p, c); S.charSearchResults = []; S.charQuery = ""; if (next.characters.length === before) { notice("该角色已在档案中。"); render(); } else { notice(`已从角色库加入 ${c.name}，请到对应页的“加入本页”选择登场。`); apply(next); } return; }
    if (action === "ref-clear") { const next = Core.setPageReference(p, pageId, el.dataset.refKind, null); notice("已清除本页参考库条目，相关关键词标待更新。"); apply(next); return; }
    if (action === "adult-enable") { if (!confirm("成人向标签仅限成年人虚构创作。确认故事与全部角色均为成年人，并自行选择需要的本地标签？默认关闭时绝不生效。")) return; try { const next = Core.setAdultMode(p, true); notice("已开启本地 NSFW 标签选择。只注入你明确勾选的标签。"); apply(next); await flushSave(); } catch (e) { notice(e.message, true); render(); } return; }
    if (action === "adult-disable") { S.notice = "已关闭并清空成人标签。"; apply(Core.setAdultMode(p, false), { reason: "adult-disable" }); return; }
    if (action === "delete-project") { if (S.busy) return; if (!confirm(`删除《${p.title}》？故事项目记录将从本机移除（普通作品库里的图片不会自动删除）。`)) return; await bridge.storyDelete(p.id); S.project = null; S.history = []; S.future = []; await refreshList(); render(); return; }
    if (action === "export-project") { await flushSave(); try { const text = await bridge.storyExport(p.id); const blob = new Blob([text], { type: "application/json" }), a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${p.title || "storybook"}.lumen-story.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); notice("项目备份已导出。"); render(); } catch (e) { notice(e.message, true); render(); } return; }
    if (action === "import-project") { $("#storyImportFile").value = ""; $("#storyImportFile").click(); return; }
    if (action === "outline-generate") { await generateOutline(); return; }
    if (action === "page-expand") { S.collapsedPages.delete(pageId); render(); return; }
    if (action === "page-collapse") { S.collapsedPages.add(pageId); render(); return; }
    if (action === "page-add") { const n = Core.addPage(p, el.dataset.after); apply(n); return; }
    if (action === "page-delete") { if (!confirm("删除这一页？已有的节拍将随页面移除，旧版本可在项目历史中恢复。")) return; apply(Core.deletePage(p, pageId)); return; }
    if (action === "page-up" || action === "page-down") { const i = p.pages.findIndex((x) => x.id === pageId); apply(Core.movePage(p, pageId, i + (action === "page-up" ? -1 : 1))); return; }
    if (action === "order-add-extras") {
      if (S.busy) return;
      if ((p.extras || []).length >= Core.MAX_EXTRAS) { notice(`每个故事画册最多插入 ${Core.MAX_EXTRAS} 张外部画面。`, true); render(); return; }
      S.busy = "extras"; S.error = ""; render();
      try {
        const res = await bridge.storyPickExtras(p.id);
        S.busy = "";
        if (!res || res.canceled) { render(); return; }
        const added = Array.isArray(res.addedIds) ? res.addedIds.length : 0;
        if (!res.project || !added) { notice("没有插入新的外部画面。", true); render(); return; }
        S.history.push(Core.clone(p)); if (S.history.length > 30) S.history.shift(); S.future = [];
        S.project = Core.ensureProject(res.project); S.dirty = false; S.urls = {}; S.missingPaths = {}; S.pendingUrls = new Map();
        S.stage = "order"; notice(`已复制并插入 ${added} 张外部画面。可拖动排序，或随时点“移出”取消引用；原文件未改动。`); await refreshList(); render();
      } catch (e) { S.busy = ""; notice(`插入外部画面失败：${e.message || e}`, true); render(); }
      return;
    }
    if (action === "order-up" || action === "order-down") {
      const entries = Core.albumEntries(p).filter((entry) => entry.kind !== "candidate" || !S.missingPaths[entry.candidate.path]);
      const from = entries.findIndex((entry) => entry.id === el.dataset.albumId);
      if (from < 0) return;
      const target = entries[from + (action === "order-up" ? -1 : 1)];
      if (!target) return;
      const next = Core.moveAlbumRelative(p, el.dataset.albumId, target.id, action === "order-down");
      if (next === p) return;
      notice("已调整画册顺序。只改变展示排序，不改剧情、关键词和旧图，也不会标记页面过期。");
      apply(next); return;
    }
    if (action === "order-remove-extra") {
      const extraId = el.dataset.albumId, extra = (p.extras || []).find((x) => x.id === extraId); if (!extra) return;
      if (!confirm(`从画册移出外部画面「${extra.title}」？\n\n只取消这张图在故事中的引用，不修改也不删除你原来的外部文件；项目中的复制件保留供历史安全回退，故事项目删除时会一并清除。`)) return;
      try {
        const res = await bridge.storyRemoveExtra({ projectId: p.id, extraId });
        if (!res?.ok) { notice(res?.error || "移出失败。", true); render(); return; }
        S.history.push(Core.clone(p)); if (S.history.length > 30) S.history.shift(); S.future = [];
        S.project = Core.ensureProject(res.project); S.dirty = false; S.urls = {}; S.missingPaths = {}; S.pendingUrls = new Map();
        notice("已从画册移出这张外部画面；原文件与项目内复制件均保留。"); await refreshList(); render();
      } catch (e) { notice(`移出外部画面失败：${e.message || e}`, true); render(); }
      return;
    }
    if (action === "order-open-page") {
      if (el.dataset.candidate && pageId) S.viewCandidate = { ...(S.viewCandidate || {}), [pageId]: el.dataset.candidate };
      S.selectedPageId = pageId || S.selectedPageId; S.pendingPolish = null; S.stage = "album"; render(); return;
    }
    if (action === "beat-add") { apply(Core.addBeat(p, pageId, "新的情节节拍")); return; }
    if (action === "beat-delete") { apply(Core.removeBeat(p, el.dataset.beatPage, el.dataset.beatId)); return; }
    if (action === "beat-left" || action === "beat-right") {
      const i = p.pages.findIndex((x) => x.id === el.dataset.beatPage), dest = p.pages[i + (action === "beat-left" ? -1 : 1)]; if (!dest) return; apply(Core.moveBeat(p, el.dataset.beatPage, el.dataset.beatId, dest.id)); return;
    }
    if (action === "cast-add") { const sel = document.querySelector(`[data-add-cast-select="${CSS.escape(pageId)}"]`); if (!sel?.value) return; apply(Core.setCast(p, pageId, sel.value, {})); S.notice = "已加入本页，请填写这一页的衣着与临时状态。"; render(); return; }
    if (action === "cast-remove") { apply(Core.setCast(p, pageId, el.dataset.castId, { remove: true })); return; }
    if (action === "select-page") { S.selectedPageId = pageId; S.pendingPolish = null; render(); return; }
    if (action === "page-prev" || action === "page-next") { const index = p.pages.findIndex((x) => x.id === pageId), target = p.pages[index + (action === "page-prev" ? -1 : 1)]; if (target) { S.selectedPageId = target.id; S.pendingPolish = null; render(); } return; }
    if (action === "toggle-wide") { S.wideReview = !S.wideReview; render(); if (S.wideReview) setTimeout(() => document.querySelector(".sx-stage-view")?.scrollIntoView({ block: "start" }), 0); return; }
    if (action === "open-frame-viewer") { window.dispatchEvent(new CustomEvent("lumen-open-frame-viewer", { detail: { projectId: p.id, pageId } })); return; }
    if (action === "keyword-page-ai") { await keywordForPage(pageId, false, false); return; }
    if (action === "keywords-generate-pending") { await generatePendingKeywords(); return; }
    if (action === "keyword-polish") { await keywordForPage(pageId, true, true); return; }
    if (action === "keyword-save") { saveManual(pageId); return; }
    if (action === "polish-adopt") { if (!S.pendingPolish) return; const { pageId: id, draft } = S.pendingPolish; try { const r = Core.saveAiKeywords(p, id, draft, styleNow(p)); S.pendingPolish = null; notice("已采用 AI 优化建议。旧项目版本仍可撤销恢复；本页已有成图需要重画才会更新。"); apply(r.project, { reason: "keywords-polished" }); await flushSave(); } catch (e) { notice(e.message, true); render(); } return; }
    if (action === "polish-cancel") { S.pendingPolish = null; notice("已放弃优化建议，原关键词不变。"); render(); return; }
    if (action === "view-candidate") { S.viewCandidate = { ...(S.viewCandidate || {}), [pageId]: el.dataset.candidate }; render(); return; }
    if (action === "adopt-viewed") { const pg = p.pages.find((x) => x.id === pageId), c = pg && candidateView(pg); if (c) { notice("已采用所选候选；候选池中的其他图仍保留。"); apply(Core.adoptCandidate(p, pageId, c.id, false)); } return; }
    if (action === "approve-viewed") { const pg = p.pages.find((x) => x.id === pageId), c = pg && candidateView(pg); if (c) { let next = Core.adoptCandidate(p, pageId, c.id, true); S.notice = "已设为满意稿。后续自动生成会跳过本页，直到你明确取消保护或重画。"; apply(next); } return; }
    if (action === "unapprove") { notice("已取消本页满意稿保护。"); apply(Core.setApproved(p, pageId, false)); return; }
    if (action === "regen-random") { if (!S.busy) await generatePages([pageId], { seedMode: "random" }); return; }
    if (action === "regen-missing") { if (!S.busy) await generatePages([pageId], { seedMode: "random" }); return; }
    if (action === "regen-fixed") { if (!S.busy) await generatePages([pageId], { seedMode: "fixed" }); return; }
    if (action === "queue-start") { await generatePages(pendingPages(), { seedMode: "random" }); return; }
    if (action === "queue-pause") { if (!S.queueRunning) return; S.queuePaused = !S.queuePaused; S.notice = S.queuePaused ? "将在当前这一页完成后暂停；当前 ComfyUI 任务不会被打断。" : "已取消暂停，继续逐页生成。"; render(); return; }
    if (action === "queue-stop") { S.queueStopped = true; S.queueRunning = false; S.notice = "正在停止当前生成并保留已完成页…"; render(); try { await bridge.cancel(); } catch {} return; }
  }

  async function handleChange(el) {
    const p = S.project; if (!p) return;
    if (el.id === "storyNewPreset") return;
    if (el.dataset.extraTitle) { apply(Core.setExtraTitle(p, el.dataset.extraTitle, el.value)); return; }
    if (el.dataset.adultTag) { apply(Core.toggleAdultTag(p, el.dataset.adultTag), { reason: "adult-tags" }); return; }
    if (el.dataset.pageRefSearch) {
      const kind = el.dataset.pageRefSearch, pg = p.pages.find((x) => x.id === el.dataset.page); if (!pg) return;
      const value = el.value.trim(); if (!value) { if (pg.refs?.[kind]) apply(Core.setPageReference(p, pg.id, kind, null)); return; }
      const entry = S.catalog?.[kind]?.find((x) => x.name === value) || S.catalog?.[kind]?.find((x) => x.id === value); if (!entry) { notice("请从本地参考库候选中选择一个完整条目名称。", true); render(); return; }
      const raw = kind === "pose" ? entry.prompt : (entry.keywords || entry.prompt);
      const english = String(raw || "").split(/[,，；;]+/).map((x) => x.trim()).filter((x) => x && !/[\u3400-\u9fff]/.test(x)).join(", ");
      if (!english) { notice("该参考条目没有可用的英文标签，请换一条。", true); render(); return; }
      const next = Core.setPageReference(p, pg.id, kind, { id: entry.id, name: entry.name, promptEnglish: english });
      notice(`已选用${kind === "pose" ? "动作/姿势" : "服装"}参考：${entry.name}。只影响本页，相关关键词标待更新。`); apply(next); return;
    }
    if (el.dataset.projectField) {
      const f = el.dataset.projectField; let next = Core.clone(p);
      if (f === "title") { next.title = el.value.trim() || next.title; next.settings.titleSource = "user"; }
      else if (f === "brief") { next.brief = el.value; }
      else if (f === "pageCountHint") { next.settings.pageCountHint = Math.max(1, Math.min(Core.MAX_PAGES, Number(el.value) || 5)); }
      else if (f === "styleId") { next.styleId = el.value; next = Core.markStale(next, { from: 0 }); }
      else if (f === "aspect" || f === "preset") { if (f === "aspect") next.aspect = el.value; else next.render.preset = el.value; next.pages.forEach((pg) => { if (pg.candidates.length) pg.stale = true; }); }
      else if (f === "candidateCount") next.render.candidateCount = Math.max(1, Math.min(4, Number(el.value) || 1));
      apply(Core.commit(next, f)); return;
    }
    if (el.dataset.charField) {
      const id = el.dataset.char, f = el.dataset.charField; const world = Core.clone(p), c = world.characters.find((x) => x.id === id); if (!c) return;
      if (f === "appearance") { const before = c.appearance.join(", "); if (before === el.value.trim()) return; c.appearance = Core.listTags(el.value); c.needsReview = false; world.pages.forEach((pg) => { if (pg.candidates.length) pg.stale = true; if (["ready", "edited"].includes(pg.keywords.status)) pg.keywords.status = "stale"; }); apply(Core.commit(world, "character-appearance")); return; }
      apply(Core.setCharacter(p, id, { [f]: el.value })); return;
    }
    if (el.dataset.action === "page-lock") { apply(Core.setPageLock(p, el.dataset.page, el.checked)); return; }
    if (el.dataset.pageField) {
      const f = el.dataset.pageField, pg = p.pages.find((x) => x.id === el.dataset.page); if (!pg || pg.locked) return;
      if (String(pg[f] || "") === el.value) return;
      if (f === "title") { const world = Core.clone(p), t = world.pages.find((x) => x.id === pg.id); t.title = Core.txt(el.value, 120); apply(Core.commit(world, "page-title")); }
      else apply(Core.updatePageField(p, pg.id, f, el.value));
      return;
    }
    if (el.dataset.beatField === "text") { apply(Core.updateBeat(p, el.dataset.beatPage, el.dataset.beatId, el.value)); return; }
    if (el.dataset.castField) {
      const f = el.dataset.castField; const value = f === "instances" ? Math.max(1, Math.min(6, Number(el.value) || 1)) : el.value;
      const pg = p.pages.find((x) => x.id === el.dataset.castPage), c = pg?.cast.find((x) => x.characterId === el.dataset.castId); if (!c || String(c[f]) === String(value)) return;
      apply(Core.setCast(p, el.dataset.castPage, el.dataset.castId, { [f]: value })); return;
    }
  }

  const app = $("#storyApp");
  app.addEventListener("click", (ev) => { const node = ev.target.closest("[data-action]"); if (!node || node.disabled) return; ev.preventDefault(); void handleAction(node.dataset.action, node).catch((e) => { S.busy = ""; notice(`操作失败：${e.message || e}`, true); render(); }); });
  app.addEventListener("change", (ev) => { if (ev.target.matches("textarea[data-keyword-editor],textarea[data-page],input[data-beat-field],input[data-page],input[data-cast-field],textarea[data-char-field],input[data-char-field],input[data-extra-title],input[data-project-field],textarea[data-project-field],select[data-project-field],select[data-page-field],input[data-page-field],input[data-page-ref-search],input[data-adult-tag]")) void handleChange(ev.target).catch((e) => { notice(e.message, true); render(); }); });
  app.addEventListener("submit", (ev) => { if (ev.target.id === "storyNewForm") { ev.preventDefault(); void createFromForm(); } });
  app.addEventListener("dragstart", (ev) => {
    const album = ev.target.closest?.(".sx-order-handle");
    if (album && album.getAttribute("draggable") === "true") {
      ev.dataTransfer.effectAllowed = "move";
      ev.dataTransfer.setData("application/x-lumen-album", album.dataset.albumHandle);
      ev.dataTransfer.setData("text/plain", JSON.stringify({ album: album.dataset.albumHandle }));
      album.closest(".sx-order-card")?.classList.add("dragging"); return;
    }
    const b = ev.target.closest?.(".sx-beat"); if (!b || b.getAttribute("draggable") !== "true") return;
    ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", JSON.stringify({ page: b.dataset.beatPage, beat: b.dataset.beatId })); b.classList.add("dragging");
  });
  app.addEventListener("dragend", (ev) => { ev.target.closest?.(".sx-beat")?.classList.remove("dragging"); ev.target.closest?.(".sx-order-card")?.classList.remove("dragging"); document.querySelectorAll(".sx-page.dragover,.sx-order-card.dragover").forEach((x) => x.classList.remove("dragover")); });
  app.addEventListener("dragover", (ev) => {
    if (Array.from(ev.dataTransfer?.types || []).includes("application/x-lumen-album")) {
      if (!ev.target.closest?.(".sx-order-grid")) return;
      ev.preventDefault(); ev.dataTransfer.dropEffect = "move";
      const card = ev.target.closest?.(".sx-order-card");
      document.querySelectorAll(".sx-order-card.dragover").forEach((x) => { if (x !== card) x.classList.remove("dragover"); });
      card?.classList.add("dragover"); return;
    }
    const pg = ev.target.closest?.(".sx-page"); if (!pg) return; ev.preventDefault(); ev.dataTransfer.dropEffect = "move"; pg.classList.add("dragover");
  });
  app.addEventListener("dragleave", (ev) => {
    const order = ev.target.closest?.(".sx-order-card"); if (order && !order.contains(ev.relatedTarget)) order.classList.remove("dragover");
    const pg = ev.target.closest?.(".sx-page"); if (pg && !pg.contains(ev.relatedTarget)) pg.classList.remove("dragover");
  });
  app.addEventListener("drop", (ev) => {
    if (Array.from(ev.dataTransfer?.types || []).includes("application/x-lumen-album")) {
      const list = ev.target.closest?.(".sx-order-grid"); if (!list || !S.project) return;
      ev.preventDefault(); document.querySelectorAll(".sx-order-card.dragover,.sx-order-card.dragging").forEach((x) => x.classList.remove("dragover", "dragging"));
      try {
        const id = ev.dataTransfer.getData("application/x-lumen-album"); if (!id) return;
        const entries = Core.albumEntries(S.project).filter((entry) => entry.kind !== "candidate" || !S.missingPaths[entry.candidate.path]);
        if (!entries.some((entry) => entry.id === id)) return;
        const card = ev.target.closest?.(".sx-order-card");
        let next = S.project;
        if (card) {
          const targetId = card.dataset.albumId;
          if (targetId === id || !entries.some((entry) => entry.id === targetId)) return;
          const rect = card.getBoundingClientRect(); const after = ev.clientY > rect.top + rect.height / 2;
          next = Core.moveAlbumRelative(S.project, id, targetId, after);
        } else {
          const last = entries[entries.length - 1];
          if (!last || last.id === id) return;
          next = Core.moveAlbumRelative(S.project, id, last.id, true);
        }
        if (next === S.project) return;
        notice("已拖动调整画册顺序。只改变展示排序，不改剧情、关键词和旧图，也不会标记页面过期。"); apply(next);
      } catch (e) { notice(e.message, true); render(); }
      return;
    }
    const pg = ev.target.closest?.(".sx-page"); if (!pg || !S.project) return; ev.preventDefault(); pg.classList.remove("dragover"); try { const d = JSON.parse(ev.dataTransfer.getData("text/plain")); if (!d.page || !d.beat) return; const next = Core.moveBeat(S.project, d.page, d.beat, pg.dataset.pageCard); if (next === S.project) return; notice("已移动节拍。来源页、目标页及后续页的旧关键词/旧图已标为待更新，旧图未删除。"); apply(next); } catch (e) { notice(e.message, true); render(); } });
  $("#storyImportFile")?.addEventListener("change", async (ev) => { const file = ev.target.files?.[0]; if (!file || !S.project && !$("#storyNewForm")) { /* no project required */ } if (!file) return; try { const text = await file.text(); const p = await bridge.storyImport(text); await refreshList(); await openProject(p.id); notice("已导入故事项目备份。"); render(); } catch (e) { notice(`导入失败：${e.message || e}`, true); render(); } });
  window.addEventListener("lumen-view", (ev) => { if (ev.detail === "story") { void (async () => { await refreshList(); render(); })(); } });
  window.addEventListener("lumen-open-story", (ev) => { const id = ev.detail?.projectId; if (id) void openProject(id, ev.detail?.stage || "outline", ev.detail?.pageId || ""); });
  window.addEventListener("lumen-story-project-updated", (ev) => {
    const detail = ev.detail; if (!S.project || detail?.projectId !== S.project.id || !detail?.project || S.busy) return;
    S.project = Core.ensureProject(detail.project); S.dirty = false; S.history = []; S.future = []; S.urls = {}; S.missingPaths = {}; S.pendingUrls = new Map();
    if (!S.project.pages.some((pg) => pg.id === S.selectedPageId)) S.selectedPageId = S.project.pages[0]?.id || null;
    render();
  });
  window.addEventListener("keydown", (ev) => {
    if (ev.defaultPrevented || !S.project || S.stage !== "album" || !S.wideReview || S.busy) return;
    if (!document.querySelector('[data-view="story"]')?.classList.contains("active")) return;
    if (ev.target?.matches?.("input, textarea, select, [contenteditable=true]")) return;
    if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
    const index = S.project.pages.findIndex((x) => x.id === S.selectedPageId), target = S.project.pages[index + (ev.key === "ArrowLeft" ? -1 : 1)];
    if (target) { ev.preventDefault(); S.selectedPageId = target.id; S.pendingPolish = null; render(); }
  });
  window.addEventListener("beforeunload", () => { if (S.dirty && S.project) { try { bridge.storySave(S.project); } catch {} } });
  // Initial project list is ready before first navigation; keep create view untouched until clicked.
  void Promise.all([refreshList(), loadLibraries()]).then(render);
})();
