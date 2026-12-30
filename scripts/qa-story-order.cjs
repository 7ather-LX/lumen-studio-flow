#!/usr/bin/env node
/* Story album free ordering, external frame insertion, and Archive free sorting. */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");

process.env.TEMP = process.env.TEMP || path.join(__dirname, "..", ".qa-temp");
process.env.TMP = process.env.TMP || process.env.TEMP;
fs.mkdirSync(process.env.TEMP, { recursive: true });

const root = path.resolve(__dirname, "..");
const C = require("../app/renderer/story-core.js");
const { importStoryExtras, projectExtrasDir } = require("../app/story-extras.cjs");
const { createGalleryOrderStore } = require("../app/gallery-order-store.cjs");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
const main = read("app/main.cjs"), preload = read("app/preload.cjs");
const storyUi = read("app/renderer/storybook.js"), storyCss = read("app/renderer/storybook.css");
const app = read("app/renderer/app.js"), html = read("app/renderer/index.html"), css = read("app/renderer/styles.css");
let pass = 0;
const test = (name, fn) => { try { fn(); pass += 1; console.log("PASS ", name); } catch (error) { console.log("FAIL ", name, "::", error?.stack || error); process.exitCode = 1; } };
const make = () => C.normalizeOutline({
  pages: [{ title: "到达", summary: "a" }, { title: "相遇", summary: "b" }, { title: "离开", summary: "c" }],
}, C.createProject({ brief: "album order", title: "测试画册" })).project;
const extra = (id, name = id + ".png") => ({ id, name, title: id, path: "/tmp/" + name, width: 768, height: 1024 });

test("数据模型：项目创建含 albumOrder/extras，旧项目迁移补齐；validate 接受外部画面", () => {
  const p = C.createProject({});
  assert.deepEqual(p.extras, []); assert.deepEqual(p.albumOrder, []);
  const q = make();
  q.extras = [extra("extra-a")]; q.albumOrder = ["bogus", q.pages[1].id, "extra-a", q.pages[1].id];
  const n = C.ensureProject(q);
  assert.equal(n.pages.length, 3); assert.equal(n.extras.length, 1);
  assert.equal(n.albumOrder[0], q.pages[1].id); assert(n.albumOrder.includes("extra-a"));
  assert(!n.albumOrder.includes("bogus")); assert.equal(new Set(n.albumOrder).size, 4);
  assert.equal(C.validateProject(n).length, 0);
});

test("画册排序：只改 albumOrder 不改 pages/关键词/旧图，不标记过期；上移下移可往返", () => {
  let p = make();
  p = C.setPageLock(p, p.pages[1].id, true);
  p = C.addCandidate(p, p.pages[0].id, { name: "c1.png", path: "/tmp/c1.png", seed: 1 }, {});
  p.pages[0].keywords.status = "ready"; p.pages[0].keywords.prompt = "ready";
  const before = C.clone(p), id = p.pages[2].id;
  const moved = C.reorderAlbum(p, id, 0);
  assert.equal(moved.pages.map((x) => x.id).join(","), before.pages.map((x) => x.id).join(","));
  assert.equal(C.albumEntries(moved)[0].id, id);
  assert.deepEqual(moved.pages.map((x) => x.stale), before.pages.map((x) => x.stale));
  assert.deepEqual(moved.pages.map((x) => x.keywords), before.pages.map((x) => x.keywords));
  assert.equal(C.reorderAlbum(moved, id, 2).albumOrder.join(","), before.albumOrder.join(","));
  assert.deepEqual(C.reorderAlbum(p, "missing", 0), p);
});

test("外部画面：插入末尾、标题可改、可重排、可移出；新增/移动/删除故事页保留外插图且校验通过", () => {
  let p = C.addExtras(make(), [extra("keep")]);
  assert.equal(C.albumEntries(p).at(-1).kind, "extra");
  assert.equal(p.pages.every((x) => x.stale === false), true);
  p = C.reorderAlbum(p, "keep", 1);
  assert.equal(C.albumEntries(p)[1].kind, "extra");
  p = C.setExtraTitle(p, "keep", "插入的标题");
  assert.equal(p.extras[0].title, "插入的标题");
  p = C.addExtras(p, [extra("keep")]); assert.equal(p.extras.length, 1, "duplicate id skipped");
  const raw = C.createProject({}); raw.pages = C.clone(p.pages); raw.albumOrder = []; raw.extras = [];
  let n = C.normalizeOutline({ pages: [{ title: "新开篇", summary: "new" }] }, C.addExtras(make(), [extra("keep")]));
  assert.equal(n.project.extras.length, 1, "full re-outline preserves inserted frames");
  assert.equal(n.project.albumOrder.includes("keep"), true);
  assert.equal(n.project.albumOrder[0], n.project.pages[0].id, "new pages lead the re-outlined album");
  let m = C.movePage(p, p.pages[2].id, 0);
  assert.equal(C.albumEntries(m).length, 4);
  m = C.addPage(m, m.pages[1].id); assert.equal(C.albumEntries(m).length, 5);
  m = C.deletePage(m, m.pages[2].id); assert.equal(C.albumEntries(m).length, 4);
  assert.equal(C.albumEntries(m).some((x) => x.kind === "extra"), true);
  assert.equal(C.validateProject(m).length, 0);
  const removed = C.removeExtra(m, "keep");
  assert.equal(removed.extras.length, 0); assert.equal(removed.albumOrder.includes("keep"), false);
});

test("候选图逐张排序：每张候选成为独立画册帧；旧项目页级顺序自动展开；新增/删除候选维护画册位置", () => {
  let p = C.addExtras(make(), [extra("outside")]);
  const pageId = p.pages[0].id;
  p = C.addCandidate(p, pageId, [{ name: "a1.png", path: "/tmp/a1.png", seed: 11 }, { name: "a2.png", path: "/tmp/a2.png", seed: 12 }], {});
  const page = p.pages.find((x) => x.id === pageId);
  const a1 = page.candidates.find((x) => x.name === "a1.png"), a2 = page.candidates.find((x) => x.name === "a2.png");
  let entries = C.albumEntries(p);
  assert.equal(entries.filter((entry) => entry.kind === "candidate" && entry.pageId === pageId).length, 2);
  assert.equal(p.albumOrder.includes(pageId), false, "page token expands into candidate frames");
  assert.equal(p.albumOrder.includes(C.candidateFrameToken(pageId, a1.id)), true);
  assert.equal(entries.filter((entry) => entry.kind === "candidate").length, 2);
  const beforeOrder = p.albumOrder.slice(), a2Token = C.candidateFrameToken(pageId, a2.id);
  let moved = C.reorderAlbum(p, a2Token, entries.length - 1);
  entries = C.albumEntries(moved);
  assert.equal(entries.at(-1).candidate.id, a2.id, "candidate can move after an external frame");
  assert.equal(moved.pages.map((x) => x.id).join(","), p.pages.map((x) => x.id).join(","));
  assert.equal(moved.pages.every((x) => x.stale === false), true);
  assert.equal(moved.pages.find((x) => x.id === pageId).adoptedCandidateId, page.adoptedCandidateId);
  const interleaved = C.movePage(moved, moved.pages[2].id, 0);
  assert.equal(interleaved.albumOrder.join(","), moved.albumOrder.join(","), "narrative page move must not overwrite an interleaved candidate layout");
  const added = C.addCandidate(moved, pageId, { name: "a3.png", path: "/tmp/a3.png", seed: 13 }, {});
  const pageAfter = added.pages.find((x) => x.id === pageId), a3 = pageAfter.candidates.find((x) => x.name === "a3.png");
  const movedEntries = C.albumEntries(added), a2Index = movedEntries.findIndex((entry) => entry.id === a2Token), a3Index = movedEntries.findIndex((entry) => entry.id === C.candidateFrameToken(pageId, a3.id));
  assert.equal(a3Index, a2Index + 1, "new candidates join immediately after their page's last frame");
  assert.equal(beforeOrder.includes(C.candidateFrameToken(pageId, a1.id)) && beforeOrder.includes(a2Token), true);
  let emptied = added;
  for (const candidate of [...pageAfter.candidates]) emptied = C.removeCandidate(emptied, pageId, candidate.id);
  const emptiedEntry = C.albumEntries(emptied).find((entry) => entry.id === pageId);
  assert(emptiedEntry && emptiedEntry.kind === "page", "removing the last candidate restores the page placeholder slot");
  assert.equal(emptied.pages.find((x) => x.id === pageId).adoptedCandidateId, null);
  // v0.7.0 and older projects stored page IDs; opening them must expand page tokens
  // into candidate frames without changing their visual page order.
  const legacy = C.ensureProject({ ...C.clone(p), albumOrder: p.pages.map((pg) => pg.id) });
  const legacyEntries = C.albumEntries(legacy);
  assert.equal(legacyEntries.filter((entry) => entry.kind === "candidate").length, 2);
  assert.equal(legacyEntries[0].kind, "candidate");
  assert.equal(legacyEntries[0].pageId, pageId);
  assert.equal(legacy.albumOrder.includes(pageId), false);
});

test("已删除/缺失候选：排序器隐藏且不占可见位置；相对移动跳过缺失帧并保留缺失 token", () => {
  let p = C.addExtras(make(), [extra("outside")]);
  p = C.addCandidate(p, p.pages[0].id, [{ name: "a1.png", path: "/tmp/a1.png", seed: 1 }, { name: "a2.png", path: "/tmp/a2.png", seed: 2 }], {});
  const page = p.pages[0], a1 = page.candidates[0], a2 = page.candidates[1];
  const a1Token = C.candidateFrameToken(page.id, a1.id), a2Token = C.candidateFrameToken(page.id, a2.id);
  const moved = C.moveAlbumRelative(p, "outside", a2Token, false);
  assert.deepEqual(moved.albumOrder.slice(0, 3), [a1Token, "outside", a2Token], "moving before the previous visible frame leaves the hidden frame token untouched");
  assert.equal(moved.pages.every((x) => x.stale === false), true);
  assert.deepEqual(C.moveAlbumRelative(moved, "missing", a2Token), moved);
  // The UI filters missing candidates out of the visible list; the project still
  // keeps their candidate record and token until actually deleted/regenerated.
  assert.equal(C.albumEntries(moved).filter((entry) => entry.kind === "candidate").length, 2);
});

test("外部图片复制：只接受 PNG/JPG/WEBP，复制进项目 extras，原文件不变，去重且拒绝路径穿越", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lumen-extra-"));
  try {
    const source = path.join(dir, "外部原图.png"); fs.writeFileSync(source, Buffer.from("source-pixels"));
    const text = path.join(dir, "note.txt"); fs.writeFileSync(text, "no");
    const rec = importStoryExtras(dir, "story-demo", [source, source, text, path.join(dir, "missing.webp")]);
    assert.equal(rec.length, 1);
    assert.notEqual(path.resolve(rec[0].path), path.resolve(source));
    assert(rec[0].path.startsWith(path.join(dir, "story-demo", "extras") + path.sep));
    assert.equal(rec[0].title, "外部原图");
    assert.equal(fs.readFileSync(source, "utf8"), "source-pixels");
    assert.equal(fs.readFileSync(rec[0].path, "utf8"), "source-pixels");
    assert.throws(() => projectExtrasDir(dir, "../outside"), /无效项目ID/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("作品栏排序存储：完整键含隐藏散图与故事，支持前插/后插/末尾/新作品置顶/恢复时间/损坏备份回退", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lumen-gallery-order-"));
  try {
    const store = createGalleryOrderStore(dir);
    let state = store.reconcile(["a.png", "b.png", "story:story-aa"], ["b.png", "a.png", "story:story-aa"]);
    assert.equal(state.manual, false); assert.deepEqual(state.order, ["b.png", "a.png", "story:story-aa"]);
    state = store.setManual(true); assert.equal(state.manual, true);
    state = store.move({ key: "a.png", beforeKey: "b.png" }); assert.deepEqual(state.order, ["a.png", "b.png", "story:story-aa"]);
    state = store.move({ key: "a.png", afterKey: "story:story-aa" }); assert.deepEqual(state.order, ["b.png", "story:story-aa", "a.png"]);
    state = store.move({ key: "b.png", beforeKey: null }); assert.deepEqual(state.order, ["story:story-aa", "a.png", "b.png"]);
    state = store.reconcile(["a.png", "b.png", "story:story-aa", "new.png"], ["new.png", "a.png", "b.png", "story:story-aa"]);
    assert.equal(state.order[0], "new.png"); assert.equal(store.read().manual, true);
    state = store.setManual(false, { reset: true }); assert.equal(state.manual, false); assert.equal(state.order.length, 0);
    fs.writeFileSync(path.join(dir, "gallery-order.json"), "{broken", "utf8");
    state = store.reconcile(["a.png"], ["a.png"]); assert.deepEqual(state.order, ["a.png"]);
    assert.throws(() => store.move({ key: "../evil.png", beforeKey: null }), /无效/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("主进程/桥接：外部画面复制与单独移出 IPC、故事图像允许 story root、排序 IPC 与列表 manualOrder 接线", () => {
  for (const s of [
    'flow:story:pick-extras', 'flow:story:remove-extra', 'flow:gallery-order:set', 'flow:gallery-order:move',
    'const roots = [path.resolve(outputDir()), path.resolve(storyStore().root)]',
    'importStoryExtras(storyStore().root, project.id, picked.filePaths)', 'StoryCore.addExtras(project, records)',
    'StoryCore.removeExtra(project, String(payload?.extraId || ""))', 'createGalleryOrderStore(root)',
    'galleryOrderStore().reconcile(validKeys, recency.map((item) => item.key))',
    'manualOrder: Boolean(orderState.manual)',
    'const entries = StoryCore.albumEntries(project);', 'if (entry.kind !== "candidate") continue', 'owners.set(name, group.projectId)',
  ]) assert(main.includes(s), s);
  for (const s of [
    'storyPickExtras: (projectId) => ipcRenderer.invoke("flow:story:pick-extras", { projectId })',
    'storyRemoveExtra: (payload) => ipcRenderer.invoke("flow:story:remove-extra", payload)',
    'galleryOrderSet: (payload) => ipcRenderer.invoke("flow:gallery-order:set", payload)',
    'galleryOrderMove: (payload) => ipcRenderer.invoke("flow:gallery-order:move", payload)',
  ]) assert(preload.includes(s), s);
});

test("故事栏与查看器：候选图/外部画面逐帧顺序编辑、动态版本、缩略图与收藏禁用、查看器按 albumOrder 展开", () => {
  for (const s of [
    'S.appVersion', 'await bridge.version()', 'LOCAL STORY WORKSPACE${S.appVersion',
    'data-stage="order"', 'function renderOrder()', 'Core.albumEntries(p)',
    'data-action="order-add-extras"', 'storyPickExtras(p.id)', 'storyRemoveExtra({ projectId: p.id, extraId })',
    'data-album-handle', 'Core.setExtraTitle',
    'application/x-lumen-album', 'data-src-path="${esc(extra.path)}"',
    'entry.kind === "candidate"', 'data-album-kind="candidate"', 'Core.candidateIsOutdated(p, pg, candidate)',
    '候选图', '故事页 ${pageNumber} · ${esc(label)}',
    'const entries = allEntries.filter((entry) => entry.kind !== "candidate" || !S.missingPaths[entry.candidate.path])',
    '已隐藏 ${hiddenMissing} 张已删除/缺失图', 'Core.moveAlbumRelative(p, el.dataset.albumId, target.id',
    'Core.moveAlbumRelative(S.project, id, targetId, after)',
  ]) assert(storyUi.includes(s), s);
  for (const s of [
    'const entries = globalThis.LumenStoryCore?.albumEntries?.(project)', 'kind: "extra", extra: true',
    'albumPosition: items.length + 1', 'entry.kind === "candidate"', 'mapped.filter((x) => x.c.id === entry.candidate.id)',
    'current.kind === "extra" ? "进入顺序编辑 ↗"',
    '外部画面不可收藏', 'storyRemoveExtra({ projectId, extraId: item.extraId || item.id })',
    'storyRemoveExtra', '画册第 ${current.albumPosition} 位', 'data-story-frame="${i}"',
  ]) assert(app.includes(s), s);
  assert(app.includes("exists = await bridge.storyImageExists(c.path)"));
  assert(main.includes('if (exists) {\n        owners.set(name, group.projectId);'));
  assert(storyCss.includes(".sx-order-grid") && storyCss.includes(".sx-order-handle.dragging") === false);
});

test("作品栏自由排序：主按钮/恢复按钮/把手、手动排序与 mtime 回退、跨类型混排、原生拖出保留", () => {
  assert(html.includes('id="galleryManualSort"') && html.includes('id="galleryResetOrder"') && html.includes('id="galleryOrderEnd"'));
  for (const s of [
    'galleryManual: false', 'syncGalleryManualButtons', 'bridge.galleryOrderSet({ manual: Boolean(enabled), reset: !enabled })',
    'bridge.galleryOrderMove(payload)', 'data-gallery-order-handle', 'application/x-lumen-gallery',
    'if (state.galleryManual) entries.sort((a, b) => (a.order - b.order)', 'else entries.sort((a, b) => (b.mtime - a.mtime)',
    'startOriginalDrag(state.selectedPaths.has(image.path)', 'galleryOriginalDragPaths()',
  ]) assert(app.includes(s), s);
  for (const s of ['.gallery-order-handle', '.gallery-order-end', '.gallery-sort-over']) assert(css.includes(s), s);
  assert(main.includes('group.extraCount += 1') && main.includes('group.extraCount ?') === false);
  assert(main.includes('coverName: "", coverPath: "", names: [], outdatedNames: [], dragPaths: []') || main.includes('names: [], outdatedNames: [], dragPaths: []'));
});

console.log(`\n${pass}/10 passed`);
process.exit(pass === 10 ? 0 : 1);
