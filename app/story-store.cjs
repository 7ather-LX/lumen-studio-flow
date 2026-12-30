"use strict";
/** Durable local-only project storage for Lumen Story Studio. No cloud calls. */
const fs = require("fs"), path = require("path"), os = require("os");
const Core = require("./renderer/story-core.js");
const SAFE_ID = /^[a-zA-Z0-9_-]{4,100}$/;
function createStoryStore(rootDir) {
  const root = path.resolve(rootDir);
  const dirFor = (id) => { id = String(id || ""); if (!SAFE_ID.test(id)) throw new Error("无效项目ID"); return path.join(root, id); };
  const fileFor = (id) => path.join(dirFor(id), "project.json");
  const writeAtomic = (file, data) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, data, "utf8"); fs.renameSync(tmp, file);
  };
  function load(id) { return Core.ensureProject(JSON.parse(fs.readFileSync(fileFor(id), "utf8"))); }
  function list() {
    fs.mkdirSync(root, { recursive: true }); const out = [];
    for (const ent of fs.readdirSync(root, { withFileTypes: true })) {
      if (!ent.isDirectory() || !SAFE_ID.test(ent.name)) continue;
      try { const p = load(ent.name); const adopted = p.pages.map((pg) => pg.candidates.find((c) => c.id === pg.adoptedCandidateId)).filter(Boolean); out.push({ id: p.id, title: p.title, updatedAt: p.updatedAt, createdAt: p.createdAt, status: p.status, styleId: p.styleId, pageCount: p.pages.length, extraCount: (p.extras || []).length, illustrated: adopted.length, approved: p.pages.filter((pg) => pg.approved).length, revision: p.revision }); } catch (e) { out.push({ id: ent.name, title: "无法读取的项目", error: e.message }); }
    }
    return out.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  }
  function save(input) {
    const p = Core.ensureProject(input); const errors = Core.validateProject(p); if (errors.length) throw new Error(errors.join("；"));
    const dir = dirFor(p.id), file = fileFor(p.id); fs.mkdirSync(path.join(dir, "history"), { recursive: true });
    if (fs.existsSync(file)) {
      try {
        const old = JSON.parse(fs.readFileSync(file, "utf8"));
        if (old.revision !== p.revision) {
          const hist = path.join(dir, "history"); const keep = fs.readdirSync(hist).filter((x) => /^rev-\d+\.json$/.test(x)).map((x) => ({ x, n: Number(x.match(/\d+/)[0]) })).sort((a, b) => b.n - a.n);
          if (keep.length >= 30) for (const oldFile of keep.slice(29)) { try { fs.unlinkSync(path.join(hist, oldFile.x)); } catch {} }
          writeAtomic(path.join(hist, `rev-${Number(old.revision) || 0}.json`), JSON.stringify(old, null, 2));
        }
      } catch {}
      try { fs.copyFileSync(file, `${file}.bak`); } catch {}
    }
    writeAtomic(file, JSON.stringify(p, null, 2)); return p;
  }
  function remove(id) { fs.rmSync(dirFor(id), { recursive: true, force: true }); return { ok: true }; }
  function exportText(id) { return JSON.stringify(load(id), null, 2); }
  function importText(text) { const p = Core.ensureProject(JSON.parse(String(text))); if (!SAFE_ID.test(p.id)) p.id = Core.uid("story"); return save(p); }
  return { root, load, list, save, remove, exportText, importText };
}
module.exports = { createStoryStore };
