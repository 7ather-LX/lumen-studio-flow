"use strict";

/** Copy user-selected images into a Story Studio project folder.
 * The source files are never modified or referenced in place, so later edits or
 * deletion of the original outside image cannot break the story album. */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Core = require("./renderer/story-core.js");

const IMAGE_EXT = /\.(png|jpe?g|webp)$/i;
const EXTRAS_DIR = "extras";

function projectExtrasDir(storeRoot, projectId) {
  const root = path.resolve(String(storeRoot || ""));
  const id = String(projectId || "");
  if (!/^[a-zA-Z0-9_-]{4,100}$/.test(id)) throw new Error("无效项目ID");
  const dir = path.resolve(path.join(root, id, EXTRAS_DIR));
  if (!dir.startsWith(root + path.sep)) throw new Error("无效的外部图片目录");
  return dir;
}

function importStoryExtras(storeRoot, projectId, sourcePaths) {
  const dir = projectExtrasDir(storeRoot, projectId);
  fs.mkdirSync(dir, { recursive: true });
  const records = [], seen = new Set();
  for (const requested of Array.isArray(sourcePaths) ? sourcePaths : []) {
    const source = path.resolve(String(requested || ""));
    if (!source || seen.has(source) || !IMAGE_EXT.test(source)) continue;
    let stat;
    try { stat = fs.statSync(source); } catch { continue; }
    if (!stat.isFile() || stat.size <= 0) continue;
    seen.add(source);
    const ext = path.extname(source).toLowerCase();
    const stamp = Date.now().toString(36);
    const suffix = crypto.randomBytes(5).toString("hex");
    const name = `external-${stamp}-${suffix}${ext}`;
    const destination = path.join(dir, name);
    fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
    records.push({
      id: Core.uid("extra"),
      title: path.basename(source, path.extname(source)) || "外部画面",
      name,
      path: destination,
      width: 0,
      height: 0,
      addedAt: new Date().toISOString(),
    });
  }
  return records;
}

module.exports = { importStoryExtras, projectExtrasDir, IMAGE_EXT, EXTRAS_DIR };
