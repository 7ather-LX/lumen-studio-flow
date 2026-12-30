"use strict";

/** Persistent free-sort order for Archive images and story albums.
 * Keys: image filename (no path), or "story:<projectId>". The array covers every
 * known item, including hidden ones, so filters/pagination never destroy ordering. */
const fs = require("node:fs");
const path = require("node:path");

const SCHEMA = "lumen-gallery-order@1";
const STORY_KEY = /^story:[a-zA-Z0-9_-]{4,100}$/;
const IMAGE_KEY = /\.(png|jpe?g|webp)$/i;

function validKey(value) {
  const key = String(value || "");
  return STORY_KEY.test(key) || (IMAGE_KEY.test(key) && path.basename(key) === key);
}

function createGalleryOrderStore(rootDir) {
  const root = path.resolve(rootDir);
  const primary = path.join(root, "gallery-order.json");
  const backup = path.join(root, "gallery-order.backup.json");
  const empty = () => ({ schema: SCHEMA, manual: false, order: [], updatedAt: "" });
  const normalize = (value) => {
    if (!value || typeof value !== "object") return null;
    const out = [], seen = new Set();
    for (const raw of Array.isArray(value.order) ? value.order : []) {
      const key = String(raw || "");
      if (!validKey(key) || seen.has(key)) continue;
      seen.add(key); out.push(key);
    }
    return { schema: SCHEMA, manual: value.manual === true, order: out, updatedAt: String(value.updatedAt || "") };
  };
  function read() {
    for (const file of [primary, backup]) {
      try {
        const parsed = normalize(JSON.parse(fs.readFileSync(file, "utf8")));
        if (parsed) return parsed;
      } catch {}
    }
    return empty();
  }
  function write(state) {
    const next = normalize({ ...state, updatedAt: new Date().toISOString() }) || empty();
    fs.mkdirSync(root, { recursive: true });
    const data = JSON.stringify(next, null, 2);
    for (const [file, temp] of [[primary, `${primary}.tmp`], [backup, `${backup}.tmp`]]) {
      fs.writeFileSync(temp, data, "utf8");
      fs.renameSync(temp, file);
    }
    return next;
  }

  /** Rebuild a complete order: keep user-arranged survivors, insert newly appearing
   * items at the top in their default newest-first order, and drop vanished files. */
  function reconcile(validKeys, defaultKeys = []) {
    const state = read(), valid = new Set((validKeys || []).filter(validKey));
    const kept = [], seen = new Set();
    for (const key of state.order) {
      if (!valid.has(key) || seen.has(key)) continue;
      seen.add(key); kept.push(key);
    }
    const fresh = [];
    for (const key of defaultKeys) {
      if (!valid.has(key) || seen.has(key)) continue;
      seen.add(key); fresh.push(key);
    }
    for (const key of validKeys || []) {
      if (!valid.has(key) || seen.has(key)) continue;
      seen.add(key); fresh.push(key);
    }
    const order = [...fresh, ...kept];
    const changed = order.length !== state.order.length || order.some((key, index) => key !== state.order[index]);
    const next = { ...state, order };
    return changed || !state.updatedAt ? write(next) : next;
  }

  function setManual(enabled, { reset = false } = {}) {
    const state = read();
    return write({ ...state, manual: Boolean(enabled), order: reset ? [] : state.order });
  }

  /** Move one key before/after another already-visible key, or to the end with
   * beforeKey:null. Mutates the complete persisted order, not just the current page. */
  function move({ key, beforeKey, afterKey } = {}) {
    if (!validKey(key)) throw new Error("无效的作品排序键");
    const state = read(), order = [...state.order];
    let from = order.indexOf(key);
    if (from < 0) { order.push(key); from = order.length - 1; }
    order.splice(from, 1);
    if (beforeKey === null) {
      // Explicit null means end of the complete list.
      order.push(key);
    } else if (typeof beforeKey === "string" && beforeKey) {
      const at = order.indexOf(beforeKey);
      if (at < 0) throw new Error("目标作品已不在列表中，请刷新后重试");
      order.splice(at, 0, key);
    } else if (typeof afterKey === "string" && afterKey) {
      const at = order.indexOf(afterKey);
      if (at < 0) throw new Error("目标作品已不在列表中，请刷新后重试");
      order.splice(at + 1, 0, key);
    } else if (afterKey === null) {
      // Explicit null afterKey is also the end.
      order.push(key);
    } else {
      throw new Error("缺少排序目标");
    }
    return write({ ...state, manual: true, order });
  }

  return { rootDir: root, read, snapshot: read, reconcile, setManual, move, validKey };
}

module.exports = { createGalleryOrderStore, validKey, SCHEMA };
