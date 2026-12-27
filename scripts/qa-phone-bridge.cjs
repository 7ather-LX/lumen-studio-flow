#!/usr/bin/env node
/* Pure offline tests for original-file drag validation, read-only Phone Bridge, and mobile source invariants. */
const assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const root = path.resolve(__dirname, "..");
const Core = require(path.join(root, "app/renderer/story-core.js"));
const { createStoryStore } = require(path.join(root, "app/story-store.cjs"));
const { resolveDragFiles } = require(path.join(root, "app/file-drag.cjs"));
const { createCompanionBridge } = require(path.join(root, "app/companion-server.cjs"));
let pass = 0; const test = async (name, fn) => { try { await fn(); pass++; console.log("PASS ", name); } catch (e) { console.log("FAIL ", name, e.stack); process.exitCode = 1; } };
(async () => {
  await test("原图拖拽校验：只接受输出目录下真实普通图片；去重、拒绝路径穿越/JSON/外目录/不存在；最多1000个", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lumen-drag-")); const out = path.join(dir, "outputs"); fs.mkdirSync(out);
    const a = path.join(out, "a.png"), b = path.join(out, "b.jpg"), bad = path.join(out, "x.json"), outside = path.join(dir, "outside.png");
    for (const f of [a, b, bad, outside]) fs.writeFileSync(f, "x");
    let r = resolveDragFiles([a, a.toUpperCase(), b, bad, path.join(out, "..", "outside.png"), path.join(out, "missing.png"), "C:\\Windows\\win.ini"], out);
    assert.equal(r.files.length, 2); assert.equal(r.skipped.length, 4); assert(r.files.includes(a) && r.files.includes(b));
    r = resolveDragFiles(Array.from({ length: 1100 }, () => a), out); assert.equal(r.files.length, 1);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "lumen-phone-qa-")), out = path.join(temp, "outputs"), data = path.join(temp, "data");
  fs.mkdirSync(out); fs.mkdirSync(data);
  const pngA = fs.readFileSync(path.join(root, "app/icon.png")), pngB = Buffer.from(pngA); pngB[0] = 0x89;
  fs.writeFileSync(path.join(out, "plain-original.png"), pngA); fs.writeFileSync(path.join(out, "plain-original.json"), JSON.stringify({ name: "plain-original.png", width: 256, height: 256, model: "unit" }));
  const store = createStoryStore(path.join(data, "story-studio")); const known = { id: "ch-lan", name: "澜灯", canonical: "lan deng (lantern in the deep)", appearance: ["blue hair"], locked: true };
  let project = Core.createProject({ title: "手机桥测试画册", characters: [known] }); project.id = "story-phone-qa"; let raw = { pages: [{ title: "第一页", summary: "测试", cast: [{ name: "澜灯", costume: "开衫", state: "" }] }, { title: "第二页", summary: "测试二", cast: [{ name: "澜灯", costume: "泳装", state: "" }] }] };
  project = Core.ensureProject(Core.normalizeOutline(raw, project).project); const storyFile = path.join(out, "story-frame.png"); fs.writeFileSync(storyFile, pngB);
  for (const pg of project.pages) { let c = { id: "cand-" + pg.id, name: "story-frame.png", path: storyFile, prompt: "test", seed: 1, createdAt: new Date().toISOString(), sourceRevision: pg.keywords.revision, outdated: false }; pg.candidates = [c]; pg.adoptedCandidateId = c.id; } project = store.save(project);
  const bridge = createCompanionBridge({ staticDir: path.join(root, "app/companion"), outputDir: () => out, getStoryStore: () => store, ensureThumb: null, resolveCloudflared: () => "", resolveSsh: () => "", version: "0.5.0" });
  let status, base;
  await test("Bridge只读 API：默认关闭；每次开启随机令牌；无/错令牌拒绝；静态配对页可读", async () => {
    assert.equal(bridge.status().running, false); status = await bridge.start({ tunnel: false }); base = `http://127.0.0.1:${status.port}`; assert.equal(status.running, true); assert(status.token.length >= 32); assert.equal((await fetch(base + "/api/health")).status, 200); assert.equal((await fetch(base + "/api/library")).status, 401); assert.equal((await fetch(base + "/api/library", { headers: { Authorization: "Bearer wrong" } })).status, 401); assert.equal((await fetch(base + "/")).status, 200); const js = await fetch(base + "/mobile.js"); assert.equal(js.status, 200); assert((await js.text()).includes("saveCurrentImage"));
  });
  await test("移动端库：故事独立成册、只给每页当前正稿；普通散图单独列出；原始与缩略端点需令牌且字节一致", async () => {
    const r = await fetch(base + "/api/library", { headers: { Authorization: `Bearer ${status.token}` } }), d = await r.json(); assert.equal(r.status, 200); assert.equal(d.protocol, 1); assert.equal(d.server.version, "0.5.0"); assert.equal(d.works.length, 1); assert.equal(d.works[0].name, "plain-original.png"); assert.equal(d.stories.length, 1); assert.equal(d.stories[0].title, "手机桥测试画册"); assert.equal(d.stories[0].images.length, 2); assert.equal(d.stories[0].images[0].outdated, false);
    assert.equal((await fetch(base + "/api/media/plain-original.png?v=full")).status, 403);
    const full = await fetch(base + "/api/media/plain-original.png?v=full", { headers: { Authorization: `Bearer ${status.token}` } }); assert.equal(full.status, 200); assert.deepEqual(Buffer.from(await full.arrayBuffer()), pngA);
    const thumb = await fetch(base + `/api/media/${encodeURIComponent("story-frame.png")}?v=thumb`, { headers: { Authorization: `Bearer ${status.token}` } }); assert.equal(thumb.status, 200); assert.equal((await thumb.arrayBuffer()).byteLength > 0, true);
    const traversal = await fetch(base + "/api/media/..%2Foutside.png?v=full", { headers: { Authorization: `Bearer ${status.token}` } }); assert.equal(traversal.status, 404); const post = await fetch(base + "/api/library", { method: "POST", headers: { Authorization: `Bearer ${status.token}` } }); assert.equal(post.status, 405);
  });
  await test("停止即失效，重开令牌轮换；无隧道程序时 remoteState=error 不假称远程可用", async () => { const old = status.token; await bridge.stop(); assert.equal(bridge.status().running, false); await assert.rejects(fetch(base + "/api/health")); status = await bridge.start({ tunnel: false }); assert.notEqual(status.token, old); assert.equal(status.remoteState, "off"); const s2 = bridge.startTunnel(); assert(["error", "unavailable"].includes(s2.remoteState)); });
  await test("移动页面/安卓外壳关键约束：内置中文说明、竖横屏动态视口安全区，configChanges不重建，原图保存/WallpaperManager/相机权限/ZXing扫码桥", () => {
    const html = fs.readFileSync(path.join(root, "app/companion/index.html"), "utf8"), css = fs.readFileSync(path.join(root, "app/companion/mobile.css"), "utf8"), js = fs.readFileSync(path.join(root, "app/companion/mobile.js"), "utf8");
    for (const s of ["手机伴侣使用说明", "红米 K80 Pro", "故事画册", "保存原图到相册", "设为壁纸", "Cloudflare", "异地", "viewport-fit=cover"]) assert(html.includes(s), s);
    for (const s of ["100dvh", "@media (orientation:landscape)", "env(safe-area-inset-bottom)", "grid-template-columns:repeat(4", ".lb-arrow:active{transform:translateY(-50%)"]) assert(css.includes(s), s);
    for (const s of ["window.LumenNative", "saveToGallery", "setWallpaper", "switchToLan", "disconnect", "__lumenBack", "Authorization", "IntersectionObserver", "saveAlbum"]) assert(js.includes(s), s);
    const mobile = path.join(root, "mobile/android/src/com/lumen/phone");
    if (fs.existsSync(mobile)) { const main = fs.readFileSync(path.join(mobile, "MainActivity.java"), "utf8"), scan = fs.readFileSync(path.join(mobile, "ScanActivity.java"), "utf8"), manifest = fs.readFileSync(path.join(root, "mobile/android/AndroidManifest.xml"), "utf8"); for (const s of ["MediaStore", "WallpaperManager", "setBitmap", "checkSelfPermission", "scanQr", "pasteLink", "lumen_asset/www/index.html".replace("lumen_asset", "android_asset"), "onBackPressed"]) assert(main.includes(s), s); assert(scan.includes("MultiFormatReader") && scan.includes("Camera.open")); for (const s of ["lumenphone", "android.permission.CAMERA", "android.permission.INTERNET", "orientation|screenSize", "usesCleartextTraffic"]) assert(manifest.includes(s), s); }
  });
  await bridge.stop(); fs.rmSync(temp, { recursive: true, force: true });
  console.log(`\n${pass}/5 passed`); if (pass !== 5) process.exitCode = 1; process.exit(process.exitCode || 0);
})().catch((e) => { console.error(e); process.exit(1); });
