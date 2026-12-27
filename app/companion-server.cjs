"use strict";
/**
 * Lumen Phone Bridge. Desktop-hosted, read-only mobile companion server.
 * - LAN: direct HTTP on the local network
 * - Anywhere: optional Cloudflare Quick Tunnel (outbound only, no router port forwarding)
 * - All library/media APIs require a per-session random bearer token.
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const StoryCore = require("./renderer/story-core.js");

const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
const isImage = (name) => /\.(png|jpe?g|webp)$/i.test(name);
const baseName = (value) => path.basename(String(value || ""));
const tokenEqual = (a, b) => { const x = Buffer.from(String(a || "")), y = Buffer.from(String(b || "")); return x.length === y.length && crypto.timingSafeEqual(x, y); };

function createCompanionBridge(options) {
  const { staticDir, resolveCloudflared, resolveSsh } = options;
  let server = null, tunnel = null, tunnelLog = "", stoppingTunnel = false, remoteTimer = null;
  let token = "", port = 0, startedAt = "";
  let remoteState = "off", remoteUrl = "", remoteError = "", remoteProvider = "";
  function lanUrls() {
    const list = [];
    for (const entries of Object.values(os.networkInterfaces())) for (const item of entries || []) if (item.family === "IPv4" && !item.internal) list.push(`http://${item.address}:${port}`);
    return list;
  }
  function status() {
    return { running: Boolean(server), port, token, startedAt, lanUrls: lanUrls(), remoteState, remoteUrl, remoteError, remoteProvider, remoteAvailable: Boolean(resolveCloudflared && resolveCloudflared()) || Boolean(resolveSsh && resolveSsh()), clientGuideVersion: 1 };
  }
  function stopTunnel() {
    stoppingTunnel = true; if (remoteTimer) clearTimeout(remoteTimer); remoteTimer = null;
    if (tunnel) { try { tunnel.kill(); } catch {} tunnel = null; }
    remoteState = "off"; remoteUrl = ""; remoteError = ""; remoteProvider = "";
  }
  function startPinggyTunnel(reason = "") {
    if (stoppingTunnel) return; remoteProvider = "pinggy"; remoteState = "connecting"; remoteUrl = ""; remoteError = "";
    const ssh = resolveSsh && resolveSsh();
    if (!ssh || !fs.existsSync(ssh)) { remoteState = "error"; remoteError = `${reason ? reason + "；" : ""}Cloudflare 临时隧道不可用，也未找到 Windows OpenSSH（ssh.exe）。同一 WiFi 仍可直连。`.slice(0, 480); return; }
    let log = "";
    try {
      tunnel = spawn(ssh, ["-T", "-p", "443", "-o", "StrictHostKeyChecking=no", "-o", "UserKnownHostsFile=NUL", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "ServerAliveInterval=30", "-o", "ExitOnForwardFailure=yes", "-R", `0:localhost:${port}`, "a.pinggy.io"], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
      const consume = (chunk) => {
        log = (log + chunk.toString()).slice(-20000);
        const plain = log.replace(/\x1b\[[0-?]*[ -\/]*[@-~]/g, "").replace(/\x1b\][^\x07]*(?:\x07|\x1b\\)/g, "");
        const match = plain.match(/https:\/\/[a-z0-9-]+\.free\.pinggy\.net/i);
        if (match && !remoteUrl && remoteProvider === "pinggy") { remoteUrl = match[0]; remoteState = "ready"; remoteError = ""; if (remoteTimer) clearTimeout(remoteTimer); remoteTimer = null; }
      };
      tunnel.stdout.on("data", consume); tunnel.stderr.on("data", consume);
      tunnel.on("error", (error) => { if (!stoppingTunnel) { remoteState = "error"; remoteError = `${reason ? reason + "；" : ""}备用 Pinggy 隧道启动失败：${error.message}`.slice(0, 480); } });
      tunnel.on("exit", (code) => { tunnel = null; if (!stoppingTunnel) { remoteState = "error"; remoteError = remoteState === "ready" ? "免费远程隧道已过期或断开；重新开启手机互联可获得新地址。" : `${reason ? reason + "；" : ""}备用 Pinggy 隧道提前退出 (${code})。请检查外网后重试。`.slice(0, 480); } });
      remoteTimer = setTimeout(() => { if (remoteState === "connecting" && !remoteUrl) { remoteState = "error"; remoteError = `${reason ? reason + "；" : ""}备用 Pinggy 隧道连接超时。`.slice(0, 480); try { tunnel?.kill(); } catch {} } }, 30000);
    } catch (error) { remoteState = "error"; remoteError = `远程隧道不可用：${error.message}`; }
  }
  function startTunnel() {
    stopTunnel(); stoppingTunnel = false; tunnelLog = "";
    const exe = resolveCloudflared && resolveCloudflared();
    if (!exe || !fs.existsSync(exe)) { startPinggyTunnel("未找到随应用提供的 cloudflared.exe"); return; }
    remoteState = "connecting"; remoteError = ""; remoteProvider = "cloudflare";
    try {
      tunnel = spawn(exe, ["tunnel", "--url", `http://127.0.0.1:${port}`, "--no-autoupdate"], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
      const consume = (chunk) => {
        tunnelLog = (tunnelLog + chunk.toString()).slice(-16000);
        const match = tunnelLog.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
        if (match && !remoteUrl) { remoteUrl = match[0]; remoteState = "ready"; if (remoteTimer) clearTimeout(remoteTimer); remoteTimer = null; }
      };
      tunnel.stdout.on("data", consume); tunnel.stderr.on("data", consume);
      tunnel.on("error", (error) => { if (!stoppingTunnel) { remoteState = "error"; remoteError = `Cloudflare Tunnel 启动失败：${error.message}`; } });
      tunnel.on("exit", (code) => { tunnel = null; if (stoppingTunnel || remoteProvider !== "cloudflare") return; const detail = tunnelLog.replace(/\x1b\[[0-?]*[ -\/]*[@-~]/g, "").split(/\r?\n/).filter(Boolean).slice(-4).join(" "); if (remoteState === "ready") { remoteState = "error"; remoteError = "Cloudflare 远程隧道已断开；重新开启手机互联可获取新地址。"; } else startPinggyTunnel(`Cloudflare Tunnel 提前退出 (${code})${detail ? "：" + detail.slice(-190) : ""}`); });
      remoteTimer = setTimeout(() => { if (remoteState === "connecting" && !remoteUrl && remoteProvider === "cloudflare") { try { tunnel?.kill(); } catch { startPinggyTunnel("连接 Cloudflare 临时隧道超时"); } } }, 30000);
    } catch (error) { remoteState = "error"; remoteError = `Cloudflare Tunnel 无法启动：${error.message}`; }
  }
  function buildLibrary() {
    ensureOutput();
    const store = options.getStoryStore();
    const owners = new Set(), stories = [], allowed = new Set(), ordinaryNames = new Set();
    let projects = [];
    try { projects = store.list(); } catch {}
    for (const item of projects) {
      if (!item?.id || item.error) continue;
      let project; try { project = store.load(item.id); } catch { continue; }
      const finalImages = [], candidateNames = new Set(), allCandidates = [];
      for (let i = 0; i < project.pages.length; i += 1) {
        const pg = project.pages[i], raw = Array.isArray(pg.candidates) ? pg.candidates : [], mapped = [];
        for (const c of raw) {
          const file = path.resolve(String(c.path || "")), name = baseName(file);
          if (!name || !isImage(name) || !file.startsWith(path.resolve(options.outputDir()) + path.sep)) continue;
          let stat = null, exists = false; try { stat = fs.statSync(file); exists = stat.isFile(); } catch {}
          owners.add(name); candidateNames.add(name); if (exists) allowed.add(name);
          mapped.push({ c, name, exists, mtime: stat?.mtimeMs || 0, size: stat?.size || 0, outdated: StoryCore.candidateIsOutdated(project, pg, c) });
        }
        allCandidates.push(...mapped);
        const valid = mapped.filter((x) => x.exists), current = valid.filter((x) => !x.outdated);
        const chosen = current.find((x) => x.c.id === pg.adoptedCandidateId) || [...current].reverse()[0] || valid.find((x) => x.c.id === pg.adoptedCandidateId) || [...valid].reverse()[0];
        if (chosen) finalImages.push({ id: chosen.c.id, name: chosen.name, title: `第 ${i + 1} 页 · ${pg.title || "未命名"}`, pageNumber: i + 1, width: chosen.c.width || null, height: chosen.c.height || null, createdAt: chosen.c.createdAt || "", outdated: chosen.outdated, adopted: Boolean(chosen.c.id === pg.adoptedCandidateId), mtime: Math.round(chosen.mtime), size: chosen.size });
      }
      if (!finalImages.length) continue;
      stories.push({ id: project.id, title: project.title || "未命名故事", styleId: project.styleId || "", pageCount: project.pages.length, images: finalImages, cover: finalImages[0].name, updatedAt: project.updatedAt || "", totalCandidateFiles: allCandidates.filter((x) => x.exists).length, outdatedCandidateFiles: allCandidates.filter((x) => x.exists && x.outdated).length });
    }
    const ordinary = [];
    for (const ent of fs.readdirSync(options.outputDir(), { withFileTypes: true })) {
      if (!ent.isFile() || !isImage(ent.name) || owners.has(ent.name) || ent.name.startsWith(".")) continue;
      const file = path.join(options.outputDir(), ent.name); let stat, meta = {};
      try { stat = fs.statSync(file); meta = JSON.parse(fs.readFileSync(file.replace(/\.[^.]+$/, ".json"), "utf8")); } catch {}
      if (!stat) continue;
      allowed.add(ent.name); ordinaryNames.add(ent.name);
      const from = meta.savedFromStory;
      ordinary.push({ id: ent.name, name: ent.name, title: from ? `独立插画 · ${from.title || "故事"} · 第 ${from.pageNumber || "?"} 页` : ent.name, kind: "illustration", width: meta.width || null, height: meta.height || null, createdAt: meta.createdAt || stat.mtime.toISOString(), mtime: Math.round(stat.mtimeMs), size: stat.size, fromStory: Boolean(from), model: meta.model || "", seed: meta.seed ?? null });
    }
    ordinary.sort((a, b) => b.mtime - a.mtime);
    stories.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    return { works: ordinary, stories, allowed };
  }
  let cache = null, cacheAt = 0;
  function library() { const now = Date.now(); if (!cache || now - cacheAt > 1200) { cache = buildLibrary(); cacheAt = now; } return cache; }
  function ensureOutput() { if (!fs.existsSync(options.outputDir())) fs.mkdirSync(options.outputDir(), { recursive: true }); }
  function json(res, statusCode, value) { res.writeHead(statusCode, { "Content-Type": MIME[".json"], "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }); res.end(JSON.stringify(value)); }
  function serveStatic(req, res, pathname) {
    let name = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, ""); if (!/^[a-zA-Z0-9_.-]+$/.test(name)) return false;
    const file = path.join(staticDir, name); if (!file.startsWith(path.resolve(staticDir) + path.sep)) return false;
    try { const data = fs.readFileSync(file), ext = path.extname(name).toLowerCase(); res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": name === "index.html" ? "no-cache" : "public, max-age=300", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" }); res.end(data); return true; } catch { return false; }
  }
  async function handle(req, res) {
    try {
      const url = new URL(req.url, "http://localhost"); if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error: "read-only" });
      if (url.pathname === "/api/health") return json(res, 200, { ok: true, app: "lumen-phone", protocol: 1 });
      if (url.pathname === "/api/library") {
        const supplied = (req.headers.authorization || "").replace(/^Bearer\s+/i, "") || url.searchParams.get("token") || "";
        if (!supplied || !tokenEqual(supplied, token)) return json(res, 401, { error: "需要有效的配对令牌，请在电脑端重新显示二维码。" });
        const lib = library();
        return json(res, 200, { ok: true, protocol: 1, server: { name: os.hostname(), version: options.version || "0.4.6", generatedAt: new Date().toISOString(), counts: { works: lib.works.length, stories: lib.stories.length, storyPages: lib.stories.reduce((n, s) => n + s.images.length, 0) } }, works: lib.works, stories: lib.stories });
      }
      if (url.pathname.startsWith("/api/media/")) {
        const supplied = (req.headers.authorization || "").replace(/^Bearer\s+/i, "") || url.searchParams.get("token") || "";
        if (!supplied || !tokenEqual(supplied, token)) return json(res, 403, { error: "forbidden" });
        const name = baseName(decodeURIComponent(url.pathname.slice("/api/media/".length))), lib = library();
        if (!lib.allowed.has(name)) return json(res, 404, { error: "not in current library" });
        const full = path.join(options.outputDir(), name), variant = url.searchParams.get("v") || "full";
        if (variant === "thumb") {
          try { if (options.ensureThumb) await options.ensureThumb(full, name); } catch {}
          const cached = path.join(options.outputDir(), ".thumbs", name.replace(/\.[^.]+$/, ".jpg"));
          if (fs.existsSync(cached)) { const stat = fs.statSync(cached); res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": stat.size, "Cache-Control": "private, max-age=120", "X-Content-Type-Options": "nosniff" }); if (req.method === "HEAD") return res.end(); return fs.createReadStream(cached).pipe(res); }
        }
        if (!fs.existsSync(full)) return json(res, 404, { error: "original missing" });
        const stat = fs.statSync(full), ext = path.extname(name).toLowerCase();
        res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Content-Length": stat.size, "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(name)}`, "Cache-Control": "private, max-age=60", "Accept-Ranges": "none", "X-Content-Type-Options": "nosniff" });
        if (req.method === "HEAD") return res.end(); return fs.createReadStream(full).pipe(res);
      }
      if (req.method === "HEAD") { res.writeHead(404); return res.end(); }
      if (!serveStatic(req, res, url.pathname)) json(res, 404, { error: "not found" });
    } catch (error) { if (!res.headersSent) json(res, 500, { error: String(error?.message || error) }); else try { res.end(); } catch {} }
  }
  async function start({ tunnel: useTunnel = true } = {}) {
    if (server) { if (useTunnel && remoteState === "off") startTunnel(); return status(); }
    ensureOutput(); token = crypto.randomBytes(32).toString("base64url"); startedAt = new Date().toISOString(); remoteUrl = ""; remoteError = "";
    server = http.createServer((req, res) => { void handle(req, res); });
    await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "0.0.0.0", resolve); });
    port = server.address().port;
    if (useTunnel) startTunnel(); else { remoteState = "off"; }
    return status();
  }
  async function stop() {
    stopTunnel(); cache = null;
    const current = server; server = null; port = 0; token = ""; startedAt = "";
    if (current) await new Promise((resolve) => current.close(() => resolve()));
    return status();
  }
  return { start, stop, status, startTunnel: () => { if (server) { startTunnel(); return status(); } } };
}
module.exports = { createCompanionBridge };
