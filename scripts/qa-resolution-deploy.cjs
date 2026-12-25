#!/usr/bin/env node
/**
 * 0.3.67: aspect-specific low/high pixel presets + VRAM auto tier + skip Hires 10 steps
 * on low tier + resilient GitHub/runtime downloads with pinned integrity metadata.
 */
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const L = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(L, "app/renderer/app.js"), "utf8").replace(/\r\n/g, "\n");
const html = fs.readFileSync(path.join(L, "app/renderer/index.html"), "utf8");
const css = fs.readFileSync(path.join(L, "app/renderer/styles.css"), "utf8");
const main = fs.readFileSync(path.join(L, "app/main.cjs"), "utf8");
const ps = fs.readFileSync(path.join(L, "app/bootstrap_runtime.ps1"), "utf8");
const lib = fs.readFileSync(path.join(L, "app/runtime-download.ps1"), "utf8");
const builder = fs.readFileSync(path.join(L, "app/electron-builder.yml"), "utf8");
const checks = [];
const add = (name, fn) => checks.push({ name, fn });
const assert = (cond, message) => { if (!cond) throw new Error(message); };

const a0 = app.indexOf("  const ASPECTS = {");
const a1 = app.indexOf("  const STYLE_MODELS = {", a0);
assert(a0 >= 0 && a1 > a0, "ASPECTS not found");
const aspects = new Function(`${app.slice(a0, a1)}; return ASPECTS;`)();
const tierStart = app.indexOf("  function recommendPixelTier(health) {");
const tierEnd = app.indexOf("\n  function resolvePixelPlan()", tierStart);
assert(tierStart >= 0 && tierEnd > tierStart, "recommendPixelTier not found");
const recommendPixelTier = new Function(`${app.slice(tierStart, tierEnd)}; return recommendPixelTier;`)();

add("八种画幅都有高/低两个合法像素档：低档同画幅、64倍数、面积约为高档41%–57%", () => {
  const expected = {
    "1:1": [1280, 1280, 896, 896], "3:4": [1152, 1536, 768, 1024],
    "2:3": [1024, 1536, 768, 1152], "9:16": [896, 1600, 576, 1024],
    "4:3": [1536, 1152, 1024, 768], "3:2": [1536, 1024, 1152, 768],
    "16:9": [1600, 896, 1024, 576], "21:9": [1792, 768, 1344, 576],
  };
  assert(Object.keys(aspects).length === 8, "aspect count changed");
  for (const [key, [w, h, lw, lh]] of Object.entries(expected)) {
    const a = aspects[key];
    assert(a && a.width === w && a.height === h && a.lowWidth === lw && a.lowHeight === lh, `${key} pixel presets mismatch`);
    assert([lw, lh].every((n) => n >= 256 && n % 64 === 0), `${key} low dims not valid multiple of 64`);
    const ratio = (lw * lh) / (w * h);
    assert(ratio > 0.40 && ratio < 0.57, `${key} low area ratio unexpected ${ratio}`);
    const target = Number(key.split(":")[0]) / Number(key.split(":")[1]);
    assert(Math.abs(lw / lh - target) / target < 0.005, `${key} low aspect drifts`);
  }
});

add("硬件自动分档：CPU/离线/4–8GB→低像素；12GB+（本机档）→高像素；手动高/低不被硬件改写", () => {
  assert(recommendPixelTier(undefined).tier === "low", "unknown health should be conservative low");
  assert(recommendPixelTier({ ok: false }).tier === "low", "offline should be low");
  assert(recommendPixelTier({ ok: true, devices: [{ name: "cpu", vram_total: 0 }] }).tier === "low", "CPU should be low");
  for (const gb of [4, 6, 8, 10]) assert(recommendPixelTier({ ok: true, devices: [{ name: "cuda:0 NVIDIA laptop", vram_total: gb * 1024 ** 3 }] }).tier === "low", `${gb}GB should use low`);
  for (const gb of [12, 16, 24]) assert(recommendPixelTier({ ok: true, devices: [{ name: "cuda:0 NVIDIA", vram_total: gb * 1024 ** 3 }] }).tier === "high", `${gb}GB should use high`);
  assert(app.includes('const tier = policy === "auto" ? detected.tier : policy;'), "manual policy should override detected tier");
  assert(app.includes("(!name || /(^|:)cpu($|:)/i.test(name) || total <= 0 || total < 6 * 1024 ** 3"), "auto performance profile not conservative for CPU/small VRAM");
});

add("生成接线：低像素档强制 hires=false/scale=1、hiresSteps=0，高像素与配置保存保留", () => {
  assert(html.includes('id="pixelProfile"') && html.includes('value="auto" selected'), "pixel selector missing/default not auto");
  assert(html.includes('id="pixelHint"') && app.includes("function updateFrameHint()"), "pixel live hint missing");
  assert(app.includes("updateFrameHint();") && app.includes("hires.disabled = plan.tier === \"low\""), "low tier does not reflect disabled hires in UI");
  assert(app.includes('if (pixelPlan.tier === "low") {\n      hires = false;\n      hiresScale = 1;\n    }'), "generate does not disable hires for low tier");
  assert(app.includes('hiresSteps: pixelPlan.tier === "low" ? 0 : 10'), "hiresSteps not skipped for low tier");
  assert(app.includes("width: outputWidth,\n        height: outputHeight,"), "resolved pixel dims not sent");
  assert(app.includes("pixelProfile: pixelPlan.policy,\n        pixelTier: pixelPlan.tier,"), "generation does not send pixel tier");
  assert(app.includes('pixelProfile: $("#pixelProfile").value,'), "pixel choice not saved");
  assert(app.includes('state.config = await bridge.setConfig({ pixelProfile: state.pixelProfile })'), "pixel change not persisted immediately");
  assert(app.includes('${image.pixelTier === "low" && !image.hires ? "（低像素档免 Hires 10 步）" : ""}'), "detail does not explain skipped steps");
  assert(main.includes('pixelProfile: payload.pixelProfile || "manual"') && main.includes('pixelTier: payload.pixelTier || ""'), "metadata missing pixel tier");
  assert(main.includes("pixelProfile: \"auto\""), "DEFAULT_CONFIG missing pixel profile");
  assert(css.includes(".pixel-profile-hint") && css.includes(".pixel-profile-control"), "pixel stylesheet missing");
});

add("下载线路：Node侧读取自定义 LUMEN_GH_PROXY，官方直连兜底；文件哈希/大小已固定", () => {
  const s = main.indexOf("const GITHUB_MIRROR_PREFIXES = [");
  const e = main.indexOf("const UPSCALE_MODEL_SOURCES", s);
  assert(s >= 0 && e > s, "main download helpers missing");
  const fakeProcess = { env: { LUMEN_GH_PROXY: "https://my.mirror/;https://second.mirror/x/" } };
  const api = new Function("process", `${main.slice(s, e)}; return { githubDownloadUrls, withGithubMirrors };`)(fakeProcess);
  const src = "https://github.com/org/repo/releases/download/v1/asset.bin";
  const urls = api.githubDownloadUrls(src);
  assert(urls[0] === `https://my.mirror/${src}` && urls[1] === `https://second.mirror/x/${src}`, "custom proxies not first");
  assert(urls.includes(`https://ghproxy.net/${src}`) && urls.at(-1) === src, "built-in fallback/direct tail missing");
  assert(new Set(urls).size === urls.length, "duplicate candidate URLs");
  for (const hash of ["f872d837d3c90ed2e05227bed711af5671a6fd1c9f7d7e91c911a61f155e99da", "4fa0d38905f75ac06eb49a7951b426670021be3018265fd191d2125df9d682f1", "49fafd45f8fd7aa8d31ab2a22d14d91b536c34494a5cfe31eb5d89c2fa266abb", "a31a14f1630408422228d02ff2a3fc41c06a6b3b3849d8d2782c37f0f6e30951", "6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e"]) assert(main.includes(hash), `missing pinned SHA ${hash.slice(0, 8)}`);
  assert(main.includes("SHA-256 校验失败") && main.includes("await fsp.rename(tmp, dest)"), "download checksum/atomic rename missing");
  assert(main.includes("withGithubMirrors(item.urls)") && main.includes("withGithubMirrors(urls)"), "downloaders not using fallback mirrors");
});

add("bootstrap：新下载器随包、所有大文件固定大小+SHA256、默认目录不再写死F盘", () => {
  assert(builder.includes("from: runtime-download.ps1"), "runtime-download.ps1 missing extraResources");
  assert(ps.includes('. (Join-Path $PSScriptRoot "runtime-download.ps1")'), "bootstrap does not load downloader library");
  assert(!/Download @\(/.test(ps) && !ps.includes('$Root = "F:'), "old downloader/default F still present in bootstrap");
  assert(ps.includes("Comfy-Org/ComfyUI/releases/download/v0.46.0") && ps.includes("-ExpectedSize 2085169944"), "Comfy archive not canonical/verified");
  for (const hash of ["256feca8e274e5da655e2a284fabafd9f554365eb164862089dacd4e8276d282", "6a5255c7ec01fdc54bdbd8e4507073cf6acda2fbeea74ae1829a50681af5fac6", "bd43b7cffe1ed1153d9c41e7beb2f18cb1273eafbaa3af3edd6a173dc90a006e", "cd2a512003e2f9f3cd3c32a9c3573f820bb28c940f73c57b1ddaa983d9223eba", "a70580f0213e67967ee9c95f05bb400e8fb08307e017a924bf3441223e023d1f"]) assert(ps.includes(hash), `bootstrap missing pinned SHA ${hash.slice(0, 8)}`);
  assert(lib.includes("Get-GitHubDownloadUrls") && lib.includes("Test-FileIntegrity") && lib.includes('"--speed-time", "90"'), "runtime downloader lacks mirrors/integrity/speed guard");
  assert(main.includes('fs.accessSync("F:\\\\", fs.constants.W_OK)') && main.includes("return defaultRuntimeDir()"), "recommendedRuntimeRoot not fallback-capable");
  assert(/<input id="runtimeRoot"[^>]*value=""/.test(html), "runtime root input still defaults to hardcoded F path");
  assert(app.includes('const root = String(rootInput?.value || "").trim();'), "renderer still forces F fallback");
  assert(app.includes("下载或校验未完成") && app.includes("已下载的部分会保留"), "network failure UX not actionable");
});

add("Windows PowerShell 5.1 可解析新版下载器与 bootstrap（行为由独立本地HTTP回归验证）", () => {
  const parseCode = [
    "$errs=$null",
    `[System.Management.Automation.Language.Parser]::ParseFile('${path.join(L, "app", "runtime-download.ps1")}',[ref]$null,[ref]$errs) > $null`,
    "if($errs){$errs | ForEach-Object { Write-Output $_.Message }; exit 1}",
    `[System.Management.Automation.Language.Parser]::ParseFile('${path.join(L, "app", "bootstrap_runtime.ps1")}',[ref]$null,[ref]$errs) > $null`,
    "if($errs){$errs | ForEach-Object { Write-Output $_.Message }; exit 1}",
    'Write-Output "PS_PARSE_OK"',
  ].join("; ");
  const r = spawnSync("powershell.exe", ["-NoProfile", "-Command", parseCode], { encoding: "utf8", timeout: 30000 });
  assert(r.status === 0 && String(r.stdout).includes("PS_PARSE_OK"), `PowerShell parse failed: ${r.stderr || r.stdout}`);
});

let pass = 0;
for (const item of checks) {
  try { item.fn(); pass += 1; console.log("PASS ", item.name); }
  catch (error) { console.log("FAIL ", item.name, "::", error?.message || error); }
}
console.log(`\n${pass}/${checks.length} passed`);
process.exit(pass === checks.length ? 0 : 1);
