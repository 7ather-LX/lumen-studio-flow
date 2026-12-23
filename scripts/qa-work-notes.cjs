#!/usr/bin/env node
/**
 * 0.3.65: durable local work-note backup + legacy localStorage migration +
 * notes-only gallery discoverability.
 */
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const L = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(L, "app", "renderer", "app.js"), "utf8");
const main = fs.readFileSync(path.join(L, "app", "main.cjs"), "utf8");
const preload = fs.readFileSync(path.join(L, "app", "preload.cjs"), "utf8");
const html = fs.readFileSync(path.join(L, "app", "renderer", "index.html"), "utf8");
const { createWorkNotesStore, SCHEMA } = require(path.join(L, "app", "work-notes-store.cjs"));
const tempRoot = path.join(__dirname, ".qa-work-notes-temp");
const checks = [];
const add = (name, fn) => checks.push({ name, fn });
const assert = (cond, message) => { if (!cond) throw new Error(message); };
fs.rmSync(tempRoot, { recursive: true, force: true });
fs.mkdirSync(tempRoot, { recursive: true });
const fileA = "flow-111-1.png";
const fileB = "屏幕截图-测试-hd2x.png";

add("store: 首次保存写主文件+备份，按文件名键存，note/rating都可保存", async () => {
  const root = path.join(tempRoot, "basic");
  const store = createWorkNotesStore(root);
  const r = await store.save({ name: `F:\\somewhere\\else\\${fileA}`, note: "第一版笔记", rating: 4 });
  assert(r.ok && r.item.note === "第一版笔记" && r.item.rating === 4, "保存返回不对");
  const disk = JSON.parse(fs.readFileSync(store.paths.primary, "utf8"));
  assert(disk.schema === SCHEMA && disk.items[fileA].note === "第一版笔记" && disk.items[fileA].rating === 4, "主文件内容不对");
  assert(fs.existsSync(store.paths.backup), "首次保存未建立备份文件");
});

add("store: 再次保存轮换备份；新store可读；未变字段保留；改评分/清空笔记语义正确", async () => {
  const root = path.join(tempRoot, "basic");
  const store = createWorkNotesStore(root);
  await store.save({ name: fileA, note: "第二版笔记" });
  const backup = JSON.parse(fs.readFileSync(store.paths.backup, "utf8"));
  assert(backup.items[fileA].note === "第一版笔记", "备份不是上一版");
  const loaded = store.load();
  assert(loaded.items[fileA].note === "第二版笔记" && loaded.items[fileA].rating === 4, "更新note不应丢rating");
  await store.save({ name: fileA, note: "" });
  assert(store.load().items[fileA].note === undefined && store.load().items[fileA].rating === 4, "清空note应保留rating");
  await store.save({ name: fileA, note: "", rating: 0 });
  assert(!store.load().items[fileA], "空笔记且无评分应移除条目");
  assert(fs.existsSync(store.paths.backup), "清空后不应删除历史备份");
});

add("store: 主文件损坏自动读备份；无效文件名拒绝；并发保存串行不丢条目", async () => {
  const root = path.join(tempRoot, "recover");
  const store = createWorkNotesStore(root);
  await store.save({ name: fileA, note: "旧备份里的笔记" });
  await store.save({ name: fileB, note: "第二张" });
  fs.writeFileSync(store.paths.primary, "{broken", "utf8");
  assert(store.load().items[fileA].note === "旧备份里的笔记", "主文件损坏未回退备份");
  let rejected = false; try { await store.save({ name: "../not-image.txt", note: "x" }); } catch { rejected = true; }
  assert(rejected, "非法name未被拒绝");
  await store.save({ name: fileB, note: "第二张更新" });
  const fresh = createWorkNotesStore(root);
  await Promise.all([fresh.save({ name: fileA, note: "A again" }), fresh.save({ name: fileB, note: "B again" }), fresh.save({ name: "new-3.png", rating: 3 })]);
  const items = fresh.load().items;
  assert(items[fileA].note === "A again" && items[fileB].note === "B again" && items["new-3.png"].rating === 3, "并发保存丢数据");
});

const helperStart = app.indexOf("  function workNoteName(imageOrPath) {");
const helperEnd = app.indexOf("  function openImageDetail(image) {", helperStart);
assert(helperStart >= 0 && helperEnd > helperStart, "找不到workNote helper");
const helpers = app.slice(helperStart, helperEnd);
function harness(disk, legacy) {
  const calls = [];
  const storage = new Map(Object.entries(legacy || {}));
  const localStorage = { get length() { return storage.size; }, key: (i) => [...storage.keys()][i] ?? null, getItem: (k) => storage.has(k) ? storage.get(k) : null, setItem: (k, v) => storage.set(k, String(v)) };
  const state = { workNotes: {}, workNotesLoaded: false, workNotesLoading: null };
  const bridge = {
    workNotesLoad: async () => ({ items: JSON.parse(JSON.stringify(disk)) }),
    workNotesSave: async (payload) => { calls.push(payload); const prev = disk[payload.name] || {}; const next = { ...prev }; if (payload.note !== undefined) { if (payload.note) next.note = payload.note; else delete next.note; } if (payload.rating !== undefined) { if (payload.rating) next.rating = payload.rating; else delete next.rating; } disk[payload.name] = next; return { ok: true }; },
  };
  const api = new Function("state", "localStorage", "bridge", `${helpers}; return { state, hydrateWorkNotes, hasWorkNote, workNoteName };`)(state, localStorage, bridge);
  return { ...api, calls, disk, storage };
}

add("renderer迁移: 旧版绝对路径lumen-note/rating→按文件名写入新盘，原localStorage保留，不改旧key", async () => {
  const oldNoteKey = "lumen-note:F:\\old-root\\outputs\\" + fileA;
  const oldRatingKey = "lumen-rating:F:\\old-root\\outputs\\" + fileB;
  const h = harness({}, { [oldNoteKey]: "旧版笔记", [oldRatingKey]: "5" });
  const notes = await h.hydrateWorkNotes();
  assert(notes[fileA].note === "旧版笔记" && notes[fileB].rating === 5, "legacy未映射到basename");
  assert(h.calls.length === 2 && h.disk[fileA].note === "旧版笔记" && h.disk[fileB].rating === 5, "未写入备份");
  assert(h.storage.get(oldNoteKey) === "旧版笔记" && h.storage.get(oldRatingKey) === "5", "迁移不应删除旧缓存");
});

add("renderer恢复: localStorage清空后仍从磁盘读回；磁盘较新时不因旧localStorage回退", async () => {
  const disk = { [fileA]: { note: "升级前保存的旧笔记", rating: 4 }, [fileB]: { note: "只有磁盘有" } };
  const fromDisk = harness(disk, {});
  const got = await fromDisk.hydrateWorkNotes();
  assert(got[fileA].note === "升级前保存的旧笔记" && got[fileB].note === "只有磁盘有" && got[fileA].rating === 4, "清空localStorage模拟下未能恢复");
  assert(fromDisk.calls.length === 0, "磁盘已完整时不应该重复迁移");
  const newer = harness({ [fileA]: { note: "磁盘较新" } }, { ["lumen-note:F:\\old\\outputs\\" + fileA]: "缓存较旧" });
  const merged = await newer.hydrateWorkNotes();
  assert(merged[fileA].note === "磁盘较新" && newer.calls.length === 0, "旧缓存覆盖了新盘笔记");
  assert(newer.hasWorkNote({ name: fileA, path: "Z:\\moved\\" + fileA }) && !newer.hasWorkNote({ name: "no-note.png" }), "basename查询/笔记标记判断不对");
});

add("接线/UI: 主进程IPC、preload桥、init hydrate、保存/评分调用备份、有笔记筛选与标识齐全", () => {
  assert(main.includes('require("./work-notes-store.cjs")') && main.includes('ipcMain.handle("flow:work-notes:load"') && main.includes('ipcMain.handle("flow:work-notes:save"'), "主进程IPC缺失");
  assert(preload.includes('workNotesLoad: () => ipcRenderer.invoke("flow:work-notes:load")') && preload.includes('workNotesSave: (payload) => ipcRenderer.invoke("flow:work-notes:save", payload)'), "preload桥缺失");
  assert(html.includes('id="galleryModeNotes"') && app.includes('applyGalleryMode("notes")') && app.includes('state.galleryNotesOnly ? rawImages.filter(hasWorkNote)') && app.includes('✎ 笔记'), "有笔记筛选或徽标缺失");
  assert(app.includes('await hydrateWorkNotes();') && app.includes('toast("笔记已保存，并已写入本机笔记备份。")') && app.includes('bridge.workNotesSave?.({ name, rating })'), "保存/评分未接备份或未等待迁移");
  assert(main.includes('payload?.mode === "all" ? "all"') && main.includes('mode === "visible" && hiddenSet.has(name)'), "后端all模式未包含隐藏作品");
  assert(app.includes('typeof savedNote?.note === "string"'), "openDetail未优先使用磁盘缓存");
});

(async () => {
  let pass = 0;
  try {
    for (const c of checks) { try { await c.fn(); console.log("PASS  " + c.name); pass += 1; } catch (e) { console.log("FAIL  " + c.name + " → " + (e?.stack || e)); } }
  } finally { fs.rmSync(tempRoot, { recursive: true, force: true }); }
  console.log(`\n${pass}/${checks.length} 通过`);
  process.exit(pass === checks.length ? 0 : 1);
})();
