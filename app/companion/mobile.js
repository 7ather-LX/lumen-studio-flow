(function () {
  "use strict";
  const $ = (s, root = document) => root.querySelector(s), $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const native = window.LumenNative || null;
  const state = { token: "", data: null, tab: "works", story: null, items: [], index: 0, cardItems: [], thumbUrls: new Map(), fullUrls: new Map(), loadingToken: 0, progressOpen: false };
  const pendingNative = new Map();
  let toastTimer = 0, thumbObserver = null;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function toast(text, ms = 2800) { const el = $("#toast"); el.textContent = text; el.classList.remove("hidden"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.add("hidden"), ms); }
  function tokenFromLocation() { const m = String(location.hash || "").match(/[#&?]t=([^&]+)/); return m ? decodeURIComponent(m[1]) : ""; }
  function originalUrl(name) { return `${location.origin}/api/media/${encodeURIComponent(name)}?v=full&token=${encodeURIComponent(state.token)}`; }
  function apiHeaders() { return { Authorization: `Bearer ${state.token}` }; }
  function nativeAvailable(method) { return Boolean(native && typeof native[method] === "function"); }
  window.__lumenNativeResult = function (id, payload) { const p = pendingNative.get(id); if (!p) return; pendingNative.delete(id); clearTimeout(p.timer); let data = payload; if (typeof data === "string") { try { data = JSON.parse(data); } catch { data = { ok: false, message: data }; } } if (data && data.ok === false) p.reject(new Error(data.message || "手机端操作失败")); else p.resolve(data || {}); };
  function nativeCall(method, ...args) { return new Promise((resolve, reject) => { if (!nativeAvailable(method)) { reject(new Error("此功能请使用 Lumen 手机伴侣 App")); return; } const id = `n${Date.now()}${Math.random().toString(36).slice(2, 8)}`; const timer = setTimeout(() => { if (pendingNative.delete(id)) reject(new Error("手机端操作超时")); }, 180000); pendingNative.set(id, { resolve, reject, timer }); try { native[method](id, ...args); } catch (e) { pendingNative.delete(id); clearTimeout(timer); reject(e); } }); }
  function fileSize(n) { if (!Number.isFinite(Number(n))) return ""; return Number(n) > 1048576 ? `${(Number(n) / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(Number(n) / 1024))} KB`; }
  function dims(item) { return item.width && item.height ? `${item.width} × ${item.height}` : ""; }
  async function loadLibrary(soft = false) {
    if (!state.token) { showFailed(new Error("配对链接中缺少令牌。请返回扫码或粘贴电脑上的完整配对链接。")); return; }
    if (!soft) { $("#loading").classList.remove("hidden"); $("#failed").classList.add("hidden"); $("#main").classList.add("hidden"); }
    try {
      const response = await fetch("/api/library", { headers: apiHeaders(), cache: "no-store" });
      let body = null; try { body = await response.json(); } catch {}
      if (!response.ok) { const e = new Error(body?.error || `电脑返回 HTTP ${response.status}`); e.status = response.status; throw e; }
      state.data = body; $("#serverName").textContent = `${body.server?.name || "电脑"} · Lumen ${body.server?.version || ""}`; $("#loading").classList.add("hidden"); $("#failed").classList.add("hidden"); $("#main").classList.remove("hidden");
      renderStats(); renderGallery();
    } catch (error) { if (soft) { toast("刷新失败：电脑可能已关闭手机互联"); return; } showFailed(error); }
  }
  function showFailed(error) {
    $("#loading").classList.add("hidden"); $("#main").classList.add("hidden"); $("#failed").classList.remove("hidden");
    let msg = error?.status === 401 ? "这次配对已失效（电脑重启或关闭了手机互联）。请回电脑手机互联页重新开启，再重新扫码。" : /Failed to fetch|NetworkError|Load failed/i.test(String(error?.message)) ? "网络不通或电脑当前无法访问。若手机和电脑在同一 WiFi，可试试局域网直连；异地请确认电脑互联页显示远程隧道已就绪。" : String(error?.message || error);
    $("#failedText").textContent = msg;
    const lan = nativeAvailable("getLanUrl") ? String(native.getLanUrl() || "") : "";
    $("#tryLanBtn").classList.toggle("hidden", !lan || !nativeAvailable("switchToLan"));
    $("#backPair").classList.toggle("hidden", !native);
  }
  function renderStats() {
    const c = state.data?.server?.counts || {}; $("#stats").innerHTML = `<div class="stat"><b>${c.works ?? state.data?.works.length ?? 0}</b><small>独立作品</small></div><div class="stat"><b>${c.stories ?? state.data?.stories.length ?? 0}</b><small>故事画册</small></div><div class="stat"><b>${c.storyPages ?? 0}</b><small>画册正稿页</small></div>`;
    $("#worksCount").textContent = state.data?.works.length || 0; $("#storiesCount").textContent = state.data?.stories.length || 0;
  }
  function setTab(tab) { state.tab = tab; $$("#tabs [data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab)); renderGallery(); }
  function renderGallery() {
    const g = $("#gallery"); if (!state.data) return;
    if (thumbObserver) { thumbObserver.disconnect(); thumbObserver = null; }
    if (state.tab === "works") {
      state.cardItems = state.data.works.map((w) => ({ ...w, subtitle: [w.fromStory ? "从故事收藏" : "本机生成", dims(w), fileSize(w.size)].filter(Boolean).join(" · ") }));
      g.innerHTML = state.cardItems.length ? state.cardItems.map((w, i) => `<article class="card work-card" data-index="${i}" tabindex="0"><div class="thumb"><span class="placeholder">LUMEN</span><img data-thumb="${esc(w.name)}" alt="${esc(w.title)}" decoding="async"></div><div class="meta"><b>${esc(w.title)}</b><small>${w.fromStory ? '<span class="tag gold">独立插画</span>' : ""}<span class="tag">${esc(dims(w))}</span><span>${esc(fileSize(w.size))}</span></small></div></article>`).join("") : `<div class="empty">电脑作品栏里还没有普通作品。可从故事逐张查看中收藏喜欢的画面，就会出现在这里。</div>`;
    } else {
      state.cardItems = [];
      g.innerHTML = state.data.stories.length ? state.data.stories.map((s) => `<article class="card story-card" data-story="${esc(s.id)}" tabindex="0"><div class="thumb"><span class="placeholder">STORY BOOK</span><img data-thumb="${esc(s.cover)}" alt="${esc(s.title)}" decoding="async"><span class="overlay-count">${s.images.length} 页正稿${s.outdatedCandidateFiles ? ` · ${s.outdatedCandidateFiles} 张旧版在电脑` : ""}</span></div><div class="meta"><b>${esc(s.title)}</b><small><span class="tag gold">故事画册</span><span>${esc(s.styleId)}</span></small></div></article>`).join("") : `<div class="empty">电脑上还没有带画面的故事画册。</div>`;
    }
    hydrateThumbs(g);
  }
  async function thumbUrl(name) {
    if (state.thumbUrls.has(name)) return state.thumbUrls.get(name);
    const r = await fetch(`/api/media/${encodeURIComponent(name)}?v=thumb`, { headers: apiHeaders() }); if (!r.ok) throw new Error(`缩略图 ${r.status}`);
    const url = URL.createObjectURL(await r.blob()); state.thumbUrls.set(name, url); return url;
  }
  function hydrateThumbs(root) {
    const imgs = $$("img[data-thumb]", root); if (!imgs.length) return;
    if (!("IntersectionObserver" in window)) { imgs.forEach(loadThumb); return; }
    thumbObserver = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) { thumbObserver.unobserve(e.target); loadThumb(e.target); } }, { rootMargin: "300px 40px" });
    imgs.forEach((img) => thumbObserver.observe(img));
  }
  async function loadThumb(img) {
    try { const url = await thumbUrl(img.dataset.thumb); const shown = () => { img.classList.add("loaded"); if (img.previousElementSibling) img.previousElementSibling.classList.add("hidden"); }; img.addEventListener("load", shown, { once: true }); img.addEventListener("error", () => { img.classList.remove("loaded"); }, { once: true }); img.src = url; if (img.complete && img.naturalWidth > 0) shown(); }
    catch (e) { const ph = img.previousElementSibling; if (ph) ph.textContent = "预览读取失败"; }
  }
  function openStory(id) {
    const s = state.data.stories.find((x) => x.id === id); if (!s) return; state.story = s;
    state.items = s.images.map((im) => ({ ...im, subtitle: `原始高清 · ${dims(im)}${im.outdated ? " · 旧版备选" : ""} · ${fileSize(im.size)}` })); state.cardItems = state.items;
    $("#albumTitle").textContent = s.title; $("#albumMeta").textContent = `${s.images.length} 页正稿 · 电脑上保留 ${s.totalCandidateFiles} 张底稿${s.outdatedCandidateFiles ? `，其中 ${s.outdatedCandidateFiles} 张旧版` : ""}`;
    $("#albumGrid").innerHTML = state.items.map((im, i) => `<article class="card work-card" data-album-index="${i}" tabindex="0"><div class="thumb"><span class="placeholder">PAGE ${String(i + 1).padStart(2, "0")}</span><img data-thumb="${esc(im.name)}" alt="${esc(im.title)}" decoding="async"></div><div class="meta"><b>${esc(im.title)}</b><small>${dims(im) ? `<span class="tag">${esc(dims(im))}</span>` : ""}<span>${esc(fileSize(im.size))}</span>${im.outdated ? '<span class="tag gold">旧版</span>' : ""}</small></div></article>`).join("");
    hydrateThumbs($("#albumGrid")); $("#album").classList.remove("hidden"); window.scrollTo({ top: 0 });
  }
  function closeStory() { $("#album").classList.add("hidden"); state.story = null; }
  function openLightbox(index) { state.index = Math.max(0, Math.min(state.items.length - 1, index)); $("#lightbox").classList.remove("hidden"); document.body.style.overflow = "hidden"; renderLightbox(); void loadFullImage(); }
  function closeLightbox() { state.loadingToken += 1; $("#lightbox").classList.add("hidden"); document.body.style.overflow = ""; $("#lbImage").removeAttribute("src"); }
  function renderLightbox() {
    const it = state.items[state.index]; if (!it) return; $("#lbTitle").textContent = it.title || it.name; $("#lbMeta").textContent = [state.story?.title, it.subtitle || dims(it), it.outdated ? "旧版画面（电脑仍保留）" : "电脑当前稿", `seed ${it.seed ?? "—"}`].filter(Boolean).join(" · ");
    $("#lbCounter").textContent = `第 ${state.index + 1} / ${state.items.length} 张`; $("#lbPrev").disabled = state.index <= 0; $("#lbNext").disabled = state.index >= state.items.length - 1; $("#lbOriginalBadge").textContent = it.outdated ? "旧版原始文件" : "原始高清文件";
  }
  async function loadFullImage() {
    const it = state.items[state.index]; if (!it) return; const token = ++state.loadingToken, img = $("#lbImage"); img.classList.add("waiting"); img.removeAttribute("src"); $("#lbSpinner").classList.remove("hidden");
    try {
      let url = state.fullUrls.get(it.name);
      if (!url) { const r = await fetch(`/api/media/${encodeURIComponent(it.name)}?v=full`, { headers: apiHeaders() }); if (!r.ok) throw new Error(`原图读取失败 HTTP ${r.status}`); url = URL.createObjectURL(await r.blob()); state.fullUrls.set(it.name, url); if (state.fullUrls.size > 6) { const old = state.fullUrls.keys().next().value; URL.revokeObjectURL(state.fullUrls.get(old)); state.fullUrls.delete(old); } }
      if (token !== state.loadingToken) return; await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = () => reject(new Error("这张图片格式无法解码")); img.src = url; }); if (token === state.loadingToken) { img.classList.remove("waiting"); $("#lbSpinner").classList.add("hidden"); }
    } catch (e) { if (token === state.loadingToken) { $("#lbSpinner").innerHTML = `<small>${esc(e.message || "原图读取失败")}</small>`; toast(e.message || "原图读取失败"); } }
  }
  function stepLightbox(delta) { const next = state.index + delta; if (next < 0 || next >= state.items.length) return; state.index = next; renderLightbox(); void loadFullImage(); }
  async function saveCurrentImage() {
    const it = state.items[state.index]; if (!it) return; if (!nativeAvailable("saveToGallery")) { try { const r = await fetch(`/api/media/${encodeURIComponent(it.name)}?v=full`, { headers: apiHeaders() }); if (!r.ok) throw new Error(`HTTP ${r.status}`); const url = URL.createObjectURL(await r.blob()), a = document.createElement("a"); a.href = url; a.download = it.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); toast("已提交原图下载。若浏览器未自动保存，请使用 Lumen 手机伴侣 App。"); } catch (e) { toast(`保存失败：${e.message || e}`); } return; }
    const btn = $("#saveImageBtn"); btn.disabled = true; btn.textContent = "正在保存原图…";
    try { const res = await nativeCall("saveToGallery", originalUrl(it.name), it.name); toast(res.message || "原始大图已保存到系统相册 Pictures/Lumen"); }
    catch (e) { toast(`保存失败：${e.message || e}`, 4200); } finally { btn.disabled = false; btn.textContent = "保存原图到相册"; }
  }
  async function saveAlbum() {
    if (!state.story || state.progressOpen) return; const items = state.items, btn = $("#saveAlbum");
    if (!nativeAvailable("saveToGallery")) { toast("批量保存整册请使用 Lumen 手机伴侣 App；浏览器版可逐张点开保存。", 4000); return; }
    state.progressOpen = true; $("#progressTitle").textContent = "正在保存整册到手机相册…"; $("#progressText").textContent = `0 / ${items.length} · 原始文件逐张保存，请保持本页在前台`; $("#progressBar").style.width = "0%"; $("#progress").classList.remove("hidden"); btn.disabled = true;
    let ok = 0; const failed = [];
    for (let i = 0; i < items.length; i += 1) {
      try { await nativeCall("saveToGallery", originalUrl(items[i].name), items[i].name); ok += 1; } catch { failed.push(i + 1); }
      $("#progressText").textContent = `${i + 1} / ${items.length} · 已保存 ${ok} 张${failed.length ? `，失败 ${failed.length} 张` : ""}`; $("#progressBar").style.width = `${Math.round(((i + 1) / items.length) * 100)}%`;
    }
    $("#progress").classList.add("hidden"); state.progressOpen = false; btn.disabled = false; toast(failed.length ? `整册保存结束：成功 ${ok}/${items.length} 张；失败页码 ${failed.join("、")}，可单独点开重试。` : `整册已保存：${ok} 张原始大图已写入系统相册 Pictures/Lumen。`, 4800);
  }
  function openHelp() { $("#helpSheet").classList.remove("hidden"); }
  function closeHelp() { $("#helpSheet").classList.add("hidden"); }
  function openWallpaper() { if (!nativeAvailable("setWallpaper")) { toast("设为壁纸请使用 Lumen 手机伴侣 App；浏览器版可先保存原图到相册再设置。", 3800); return; } $("#wallpaperSheet").classList.remove("hidden"); }
  async function setWallpaper(target) {
    const it = state.items[state.index]; if (!it) return; $("#wallpaperSheet").classList.add("hidden"); const label = target === "system" ? "主屏幕" : target === "lock" ? "锁屏" : "主屏幕和锁屏";
    toast(`正在把原始大图设为${label}壁纸…`, 3600);
    try { const res = await nativeCall("setWallpaper", originalUrl(it.name), it.name, target); toast(res.message || `已设为${label}壁纸。`); }
    catch (e) { toast(`设置壁纸失败：${e.message || e}`, 4200); }
  }
  $("#tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { setTab(b.dataset.tab); return; } if (e.target.closest("#aboutBtn")) openHelp(); });
  $("#gallery").addEventListener("click", (e) => { const card = e.target.closest(".card"); if (!card) return; if (card.dataset.story) { openStory(card.dataset.story); return; } const i = Number(card.dataset.index); if (Number.isFinite(i)) openLightbox(i); });
  $("#albumGrid").addEventListener("click", (e) => { const card = e.target.closest("[data-album-index]"); if (card) openLightbox(Number(card.dataset.albumIndex)); });
  $("#albumBack").addEventListener("click", closeStory); $("#saveAlbum").addEventListener("click", () => void saveAlbum()); $("#lbBack").addEventListener("click", closeLightbox); $("#lbPrev").addEventListener("click", () => stepLightbox(-1)); $("#lbNext").addEventListener("click", () => stepLightbox(1)); $("#saveImageBtn").addEventListener("click", () => void saveCurrentImage()); $("#wallpaperBtn").addEventListener("click", openWallpaper);
  $("#wallpaperCancel").addEventListener("click", () => $("#wallpaperSheet").classList.add("hidden")); $$("#wallpaperSheet [data-wallpaper]").forEach((b) => b.addEventListener("click", () => void setWallpaper(b.dataset.wallpaper)));
  $("#helpBtn").addEventListener("click", openHelp); $("#lbHelp").addEventListener("click", openHelp); $("#helpClose").addEventListener("click", closeHelp); $("#helpSheet").addEventListener("click", (e) => { if (e.target.id === "helpSheet") closeHelp(); });
  $("#refreshBtn").addEventListener("click", () => void loadLibrary(true)); $("#retryConnect").addEventListener("click", () => void loadLibrary()); $("#tryLanBtn").addEventListener("click", () => { try { native.switchToLan(); } catch { toast("切换局域网失败"); } }); $("#backPair").addEventListener("click", () => { if (nativeAvailable("disconnect")) native.disconnect(); else location.reload(); });
  const stage = $(".lb-image-wrap"); let swipe = null;
  stage.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; swipe = { x: e.clientX, y: e.clientY }; });
  stage.addEventListener("pointerup", (e) => { if (!swipe) return; const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y; swipe = null; if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.15) stepLightbox(dx < 0 ? 1 : -1); });
  stage.addEventListener("pointercancel", () => { swipe = null; });
  document.addEventListener("keydown", (e) => { if (!$("#lightbox").classList.contains("hidden")) { if (e.key === "Escape") closeLightbox(); else if (e.key === "ArrowLeft") stepLightbox(-1); else if (e.key === "ArrowRight") stepLightbox(1); } else if (e.key === "Escape") { closeHelp(); $("#wallpaperSheet").classList.add("hidden"); } });
  window.__lumenBack = function () { if (!$("#progress").classList.contains("hidden")) return true; if (!$("#wallpaperSheet").classList.contains("hidden")) { $("#wallpaperSheet").classList.add("hidden"); return true; } if (!$("#helpSheet").classList.contains("hidden")) { closeHelp(); return true; } if (!$("#lightbox").classList.contains("hidden")) { closeLightbox(); return true; } if (!$("#album").classList.contains("hidden")) { closeStory(); return true; } return false; };
  window.addEventListener("online", () => { $("#netPill").textContent = "只读浏览"; }); window.addEventListener("offline", () => { $("#netPill").textContent = "手机离线"; });
  state.token = tokenFromLocation(); void loadLibrary();
})();
