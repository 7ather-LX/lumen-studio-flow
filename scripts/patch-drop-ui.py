"""0.3.21 前端：拖拽图片到 AI 弹窗即可读图。"""
from pathlib import Path

APP = Path(r"F:\DSH WORKSPACE\lumen-flow\app")
html = APP / "renderer" / "index.html"
js = APP / "renderer" / "app.js"

h = html.read_text(encoding="utf-8")
if "aiDropHint" not in h:
    anchor = '''        <div class="ai-chat-messages" id="aiChatMessages">'''
    assert anchor in h, "messages anchor missing"
    hint = '''        <div class="ai-drop-hint" id="aiDropHint">
          <strong>松手，露米开始读图</strong>
          <span>支持 PNG / JPG / WEBP，读完自动写词</span>
        </div>
'''
    h = h.replace(anchor, hint + anchor, 1)
    html.write_text(h, encoding="utf-8")
    print("html: drop hint added")

t = js.read_text(encoding="utf-8")
if "function visionAcceptDrop" not in t:
    # 1) 抽出「结果 -> 交给 AI」的公共部分
    old_block = t[t.index("      const people = (tags.match("):t.index('      toast("识图完成，已交给本地 AI 写词");')]
    new_block = '''      await applyVisionResult({ caption, tags }, hint);
'''
    t = t.replace(old_block, new_block, 1)

    # 2) 插入公共函数与拖拽处理
    anchor2 = "  function clearVisionImage() {"
    assert anchor2 in t
    helpers = '''  function visionFileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("读不出这张图片"));
      reader.readAsDataURL(file);
    });
  }

  async function applyVisionResult(result, hint) {
    const caption = String(result?.caption || "").trim();
    const tags = String(result?.tags || "").trim();
    const status = $("#aiVisionStatus");
    if (status) {
      status.classList.remove("busy");
      const count = tags.split(",").filter(Boolean).length;
      status.textContent = `识别完成 · 描述 ${caption.length} 字 · 标签 ${count} 个`;
    }
    const people = (tags.match(/\\b([2-9]|10)girls\\b/) || tags.match(/\\b([2-9]|10)boys\\b/) || [null, "1"])[1];
    const lines = [
      "这是图片识别结果，请据此写出可直接使用的 Anima 提示词。",
      caption ? `【画面描述】${caption}` : "",
      tags ? `【画面关键词】${tags}` : "",
      hint ? `【我的补充要求】${hint}` : "",
      "【硬性规则】",
      `1. 人数必须按识别结果：${people} 人，不要改成单人，也不要写成多组人数。`,
      "2. 角色只允许使用【我的补充要求】里点名的那一个；其他人物只用外观与服装描述，绝对不要编造其他角色名。",
      "3. 发色、瞳色、服装、场景、构图以【画面关键词】为准，不要加入关键词里没有的特征。",
      "4. 输出英文标签：质量词, 人数, 角色, 动作, 服装, 场景, 光线, 画风；不要编造图中没有的内容。",
      "5. character 字段只填【我的补充要求】指定的角色 tag；没有指定就留空。",
    ].filter(Boolean);
    const input = $("#aiChatInput");
    if (input) {
      input.value = lines.join("\\n");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    state.visionContext = { caption, tags, hint };
    await sendAiChat();
    toast("识图完成，已交给本地 AI 写词");
  }

  async function visionHandleFile(file) {
    if (!file || !/^image\\//.test(file.type || "")) {
      toast("只支持图片文件");
      return;
    }
    const status = $("#aiVisionStatus");
    const thumb = $("#aiVisionThumb");
    const clear = $("#aiVisionClear");
    const modal = $("#aiPromptModal");
    if (modal?.classList.contains("hidden")) await openAiPrompt();
    if (state.aiBusy || state.busy) {
      toast("等当前任务完成再读图。");
      return;
    }

    let path = "";
    try {
      path = bridge.visionPathForFile?.(file) || "";
    } catch {}
    let dataUrl = "";
    if (!path) {
      try {
        dataUrl = await visionFileToDataUrl(file);
      } catch (error) {
        toast(error?.message || "读不出这张图片");
        return;
      }
    }
    if (thumb) {
      thumb.src = dataUrl || URL.createObjectURL(file);
      thumb.classList.remove("hidden");
    }
    if (clear) clear.classList.remove("hidden");
    if (status) {
      status.classList.add("busy");
      status.textContent = "识别中…首次使用需要下载约 1.5GB 识图模型";
    }
    state.visionImage = { path, name: file.name };
    try {
      const hint = String($("#aiChatInput")?.value || "").trim();
      const result = await bridge.visionDescribe({ path, dataUrl, name: file.name, hint });
      await applyVisionResult(result, hint);
    } catch (error) {
      if (status) {
        status.classList.remove("busy");
        status.textContent = "识图失败，看下方提示";
      }
      toast(error?.message || "识图失败");
    }
  }

  function visionBindDrop() {
    const modal = $("#aiPromptModal");
    const panel = modal?.querySelector(".ai-chat-modal");
    if (!panel) return;
    let depth = 0;
    const show = () => panel.classList.add("drag-ready");
    const hide = () => panel.classList.remove("drag-ready");
    panel.addEventListener("dragenter", (event) => {
      if (!event.dataTransfer?.types?.includes("Files")) return;
      event.preventDefault();
      depth += 1;
      show();
    });
    panel.addEventListener("dragover", (event) => {
      if (!event.dataTransfer?.types?.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    });
    panel.addEventListener("dragleave", () => {
      depth = Math.max(0, depth - 1);
      if (!depth) hide();
    });
    panel.addEventListener("drop", (event) => {
      event.preventDefault();
      depth = 0;
      hide();
      const file = event.dataTransfer?.files?.[0];
      if (file) void visionHandleFile(file);
    });
  }

  function clearVisionImage() {'''
    t = t.replace(anchor2, helpers, 1)

    # 3) 初始化绑定
    anchor3 = '  $("#aiVisionClear")?.addEventListener("click", clearVisionImage);'
    assert anchor3 in t
    t = t.replace(anchor3, anchor3 + "\n  visionBindDrop();", 1)
    js.write_text(t, encoding="utf-8")
    print("js: drop handling added")

css = '''

/* ---------- 0.3.21：拖拽读图 ---------- */
.ai-chat-modal {
  position: relative;
}

.ai-drop-hint {
  position: absolute;
  inset: 8px;
  z-index: 5;
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px dashed rgba(214, 255, 121, 0.55);
  border-radius: 12px;
  background: rgba(8, 12, 9, 0.82);
  backdrop-filter: blur(3px);
  pointer-events: none;
}

.ai-drop-hint strong {
  font-size: 15px;
  color: var(--lime);
}

.ai-drop-hint span {
  font-size: 11px;
  color: var(--muted);
}

.ai-chat-modal.drag-ready .ai-drop-hint {
  display: flex;
}
'''
for name in ("styles.css", "styles-pro.css", "styles-lite.css"):
    p = APP / "renderer" / name
    c = p.read_text(encoding="utf-8")
    if "0.3.21：拖拽读图" in c:
        continue
    p.write_text(c + css, encoding="utf-8")
    print("css", name)
