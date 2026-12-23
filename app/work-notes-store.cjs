"use strict";

// Local, filename-keyed backup for work detail notes/ratings.
// localStorage remains the fast renderer cache; this file survives Chromium
// profile cleanup and no longer depends on an absolute output path.
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");

const SCHEMA = "lumen-work-notes@1";
const MAX_NOTE_CHARS = 200000;

function createWorkNotesStore(rootDir) {
  const primary = path.join(rootDir, "work-notes.json");
  const backup = path.join(rootDir, "work-notes.backup.json");
  const empty = () => ({ schema: SCHEMA, updatedAt: "", items: {} });
  const valid = (value) => value && typeof value === "object" && value.items && typeof value.items === "object" && !Array.isArray(value.items);
  const nameOf = (value) => {
    const name = path.basename(String(value || ""));
    return /\.(png|jpe?g|webp)$/i.test(name) ? name : "";
  };
  function read() {
    for (const file of [primary, backup]) {
      try {
        const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
        if (valid(parsed)) return { schema: SCHEMA, updatedAt: String(parsed.updatedAt || ""), items: parsed.items };
      } catch {}
    }
    return empty();
  }
  let chain = Promise.resolve();
  async function saveUnlocked(payload) {
    const name = nameOf(payload?.name);
    if (!name) throw new Error("Invalid work-note image name");
    const store = read();
    const items = store.items;
    const next = { ...(items[name] && typeof items[name] === "object" ? items[name] : {}) };
    if (typeof payload.note === "string") {
      if (payload.note.length) next.note = payload.note.slice(0, MAX_NOTE_CHARS);
      else delete next.note;
    }
    if (payload.rating !== undefined) {
      const rating = Math.max(0, Math.min(5, Math.round(Number(payload.rating) || 0)));
      if (rating > 0) next.rating = rating;
      else delete next.rating;
    }
    const now = new Date().toISOString();
    if (next.note === undefined && next.rating === undefined) delete items[name];
    else { next.updatedAt = now; items[name] = next; }
    await fsp.mkdir(rootDir, { recursive: true });
    let previousValid = false;
    try {
      const old = JSON.parse(await fsp.readFile(primary, "utf8"));
      if (valid(old)) { await fsp.copyFile(primary, backup); previousValid = true; }
    } catch {}
    const temp = `${primary}.tmp-${process.pid}-${Date.now()}`;
    await fsp.writeFile(temp, JSON.stringify({ schema: SCHEMA, updatedAt: now, items }, null, 2), "utf8");
    await fsp.rename(temp, primary);
    if (!previousValid) {
      try { await fsp.copyFile(primary, backup); } catch {}
    }
    return { ok: true, count: Object.keys(items).length, name, item: next };
  }
  function save(payload) {
    const job = chain.then(() => saveUnlocked(payload));
    chain = job.catch(() => {});
    return job;
  }
  function load() {
    const store = read();
    return { ok: true, schema: SCHEMA, updatedAt: store.updatedAt, items: store.items };
  }
  return { rootDir, paths: { primary, backup }, read, load, save };
}

module.exports = { createWorkNotesStore, SCHEMA, MAX_NOTE_CHARS };
