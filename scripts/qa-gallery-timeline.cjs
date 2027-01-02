#!/usr/bin/env node
/** 0.6.0: story albums enter the normal newest-first archive timeline and can be isolated with a filter. */
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
const main = read("app/main.cjs"), app = read("app/renderer/app.js"), html = read("app/renderer/index.html"), css = read("app/renderer/styles.css");
function sliceBetween(source, from, to, label) {
  const start = source.indexOf(from), end = source.indexOf(to, start + from.length);
  if (start < 0 || end < 0) throw new Error(`missing block: ${label || from}`);
  return source.slice(start, end);
}
let pass = 0;
const test = (name, fn) => { try { fn(); pass += 1; console.log("PASS ", name); } catch (error) { console.log("FAIL ", name, "::", error?.stack || error); process.exitCode = 1; } };

test("主进程：故事册记录最新画面 mtime；列表按时间混排数据；只看故事时跳过大图读取", () => {
  assert(main.includes('updatedAt: project.updatedAt, mtime: 0, coverName: ""'));
  assert(main.includes("group.mtime = Math.max(group.mtime, fs.statSync(filePath).mtimeMs)"));
  assert(main.includes("group.mtime = Math.max(Number(group.mtime) || 0, Number(mtime) || 0)"));
  assert(main.includes("const storyTime = (group) => Number(group.mtime) || Date.parse(group.updatedAt || \"\") || 0;"));
  assert(main.includes("storyGroups.sort((a, b) => storyTime(b) - storyTime(a));"));
  assert(main.includes("if (payload?.storiesOnly === true && mode === \"visible\")"));
  assert(main.includes("return { items: [], total: 0, offset: 0, limit, storyGroups, manualOrder: Boolean(orderState.manual) };"));
  const early = main.indexOf("if (payload?.storiesOnly === true && mode === \"visible\")");
  const readImages = main.indexOf("const names = sorted.slice(offset, offset + limit)", early);
  assert(early > 0 && readImages > early, "stories-only must return before reading/encoding ordinary images");
});

test("渲染端：故事卡与散图统一按 mtime 倒序；加载更多后全量重排；点击/删除绑定仍未丢失", () => {
  assert(app.includes("storiesOnly: state.galleryStoriesOnly"));
  assert(app.includes('const storyCards = (state.storyGroups || []).map((group) => ({ kind: "story", mtime: Number(group.mtime) || Date.parse(group.updatedAt || "") || 0, html:'));
  assert(app.includes('return { kind: "image", mtime: Number(image.mtime) || 0, html:'));
  assert(app.includes("const entries = [...storyCards, ...imageCards];"));
  assert(app.includes("entries.sort((a, b) => (b.mtime - a.mtime) || (a.kind === b.kind ? 0 : (a.kind === \"story\" ? -1 : 1)));"));
  assert(app.includes("grid.innerHTML = entries.map((entry) => entry.html).join(\"\");"));
  assert(!app.includes("const groupHtml = storyGroups.map") && !app.includes("if (append) grid.insertAdjacentHTML(\"beforeend\", html);"));
  assert(app.includes("(state.storyGroups || []).find((x) => x.projectId === projectId)"));
  assert(app.includes("(state.images || []).find((entry) => entry.path === node.dataset.path)"));
  assert(app.includes("const storyCount = (state.storyGroups || []).length;"));
  assert(app.includes("if (moreBtn) moreBtn.classList.toggle(\"hidden\", state.galleryStoriesOnly || state.galleryOffset >= state.galleryTotal);"));
});

test("只看故事画集：独立模式按钮、互斥高亮、隐藏散图专属批处理、全选仅选故事、空状态与拖动保留", () => {
  assert(html.includes('id="galleryModeStories"') && html.includes("只看故事画集"));
  assert(app.includes("galleryStoriesOnly: false"));
  assert(app.includes('state.galleryStoriesOnly = mode === "stories";'));
  assert(app.includes('$("#galleryModeVisible")?.classList.toggle("active", state.hiddenMode === "visible" && !state.galleryNotesOnly && !state.galleryStoriesOnly);'));
  assert(app.includes('$("#galleryModeNotes")?.classList.toggle("active", state.galleryNotesOnly);'));
  assert(app.includes('$("#galleryModeStories")?.classList.toggle("active", state.galleryStoriesOnly);'));
  assert(app.includes('["galleryFavorite", "galleryBatchRefine", "galleryBatchUpscale"].forEach') || app.includes('for (const id of ["galleryFavorite", "galleryBatchRefine", "galleryBatchUpscale"])'));
  assert(app.includes('state.galleryNotesOnly || state.galleryStoriesOnly'));
  assert(app.includes("state.selectedPaths = state.galleryStoriesOnly ? new Set() : new Set((state.images || []).map((image) => image.path));"));
  assert(app.includes('"只看故事画集 · ${storyCount} 册"') || app.includes("只看故事画集 · ${storyCount} 册"));
  assert(app.includes("还没有故事画集。"));
  assert(app.includes("state.galleryStoriesOnly ? [] : (state.images || [])"));
  assert(app.includes('$("#galleryModeStories")?.addEventListener("click", () => applyGalleryMode("stories"));'));
  assert(css.includes(".gallery-modes {\n  display: flex;\n  flex-wrap: wrap;"));
});

test("作品详情：模型字段换为画风中文名；旧作品缺画风回退“—”；本地与 API 元数据都存 style", () => {
  assert(html.includes('<div><span>画风</span><b id="imageDetailStyle">—</b></div>'));
  assert(!html.includes("imageDetailModel") && !app.includes("imageDetailModel"), "旧的模型详情字段应已移除");
  assert(app.includes('$("#imageDetailStyle").textContent = styleDisplayName(image.style);'));
  const styleSandbox = {};
  vm.runInNewContext(sliceBetween(app, "  const STYLES = {", "\n  function clean", "STYLES").replace("const STYLES =", "STYLES =") + ";this.S=STYLES", styleSandbox);
  const helper = sliceBetween(app, "  function styleDisplayName(style) {", "  function openImageDetail(image) {", "styleDisplayName");
  const label = new Function("STYLES", `${helper}; return styleDisplayName;`)(styleSandbox.S);
  assert.equal(label("ultrareal"), "插件现实模拟");
  assert.equal(label("real-simulation"), "现实模拟");
  assert.equal(label("semi-real-simulation"), "半现实模拟");
  assert.equal(label("fine-texture"), "精细质感");
  assert.equal(label("anime-cel"), "平面赛璐珞");
  assert.equal(label(""), "—");
  assert.equal(label("unknown-style"), "unknown-style");
  assert((main.match(/style: String\(payload\.style \|\| ""\)/g) || []).length >= 2, "本地与 API 生成元数据都应保存 style");
});

console.log(`\n${pass}/4 passed`);
process.exit(pass === 4 ? 0 : 1);
