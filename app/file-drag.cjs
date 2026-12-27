"use strict";
/** Validate original local artwork paths for native OS multi-file drag (CF_HDROP / Electron files[]). */
const fs = require("node:fs");
const path = require("node:path");
function resolveDragFiles(inputs, outputDirectory, limit = 1000) {
  const root = path.resolve(outputDirectory || "");
  const files = [], skipped = [], seen = new Set();
  for (const raw of Array.isArray(inputs) ? inputs.slice(0, limit) : []) {
    const file = path.resolve(String(raw || ""));
    const key = process.platform === "win32" ? file.toLowerCase() : file;
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      const stat = fs.lstatSync(file);
      if (!file.startsWith(root + path.sep) || !stat.isFile() || stat.isSymbolicLink() || !/\.(png|jpe?g|webp)$/i.test(file)) { skipped.push(file); continue; }
      files.push(file);
    } catch { skipped.push(file); }
  }
  return { files, skipped };
}
module.exports = { resolveDragFiles };
