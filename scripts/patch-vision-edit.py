"""0.3.23：识图不自动发送，先填入编辑框；描述给中英两版。"""
from pathlib import Path

APP = Path(r"F:\DSH WORKSPACE\lumen-flow\app")
main = APP / "main.cjs"
t = main.read_text(encoding="utf-8")

# main：新增非流式翻译接口
if "async function llmTranslateVision" not in t:
    anchor = 'ipcMain.handle("flow:llm:chat", (_event, payload) => chatLlm(payload));'
    assert anchor in t, "llm chat handler anchor missing"
    fn = '''async function llmTranslateVision(payload) {
  const caption = String(payload?.caption || "").trim();
  const tags = String(payload?.tags || "").trim();
  if (!caption && !tags) return { zhCaption: "", zhSummary: "" };
  const config = readConfig();
  await startLlm();
  const system = [
    "你是画面描述翻译器，只做翻译与归纳，不添加原描述没有的信息。",
    '输出严格 JSON：{"zh_caption":"整段画面描述的中文翻译","zh_summary":"用中文概括：人数、角色外观、服装、动作、场景、光线，一句到两句"}',
    "不要输出 Markdown，不要解释。",
  ].join("");
  const user = `画面描述（英文）：${caption}\\n画面标签：${tags.slice(0, 1200)}`;
  const response = await fetch(`http://127.0.0.1:${LLM_PORT}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "lumen-local",
      messages: withNoThink([
        { role: "system", content: system },
        { role: "user", content: user },
      ], resolveLlmModelPath(config)),
      temperature: 0.2,
      max_tokens: 700,
      stream: false,
      chat_template_kwargs: { enable_thinking: false },
    }),
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) throw new Error(`本地 AI 翻译失败 (${response.status})`);
  const data = await response.json();
  const raw = String(data?.choices?.[0]?.message?.content || "").trim();
  let parsed = {};
  try {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    parsed = { zh_caption: raw, zh_summary: "" };
  }
  return {
    zhCaption: String(parsed.zh_caption || "").trim(),
    zhSummary: String(parsed.zh_summary || "").trim(),
  };
}

'''
    t = t.replace(anchor, fn + 'ipcMain.handle("flow:llm:chat", (_event, payload) => chatLlm(payload));', 1)
    t = t.replace(anchor, anchor + '\nipcMain.handle("flow:llm:translate-vision", (_event, payload) => llmTranslateVision(payload));', 1)
    main.write_text(t, encoding="utf-8")
    print("main: translate-vision added")

# preload
pre = APP / "preload.cjs"
pt = pre.read_text(encoding="utf-8")
if "llmTranslateVision" not in pt:
    anchor2 = '  llmResolveTag: (payload) => ipcRenderer.invoke("flow:llm:resolve-tag", payload),'
    assert anchor2 in pt
    pt = pt.replace(anchor2, anchor2 + '\n  llmTranslateVision: (payload) => ipcRenderer.invoke("flow:llm:translate-vision", payload),', 1)
    pre.write_text(pt, encoding="utf-8")
    print("preload: translate-vision added")

# renderer：重写 applyVisionResult
js = APP / "renderer" / "app.js"
jt = js.read_text(encoding="utf-8")
start = jt.index("  async function applyVisionResult(result, hint) {")
end = jt.index("  async function visionHandleFile(file) {")
new_fn = '''  async function applyVisionResult(result, hint) {
    const caption = String(result?.caption || "").trim();
    const tags = String(result?.tags || "").trim();
    const status = $("#aiVisionStatus");
    if (status) {
      status.classList.remove("busy");
      status.textContent = "识别完成，正在生成中英两版描述…";
    }

    let zhCaption = "";
    let zhSummary = "";
    try {
      const zh = await bridge.llmTranslateVision({ caption, tags });
      zhCaption = zh?.zhCaption || "";
      zhSummary = zh?.zhSummary || "";
    } catch {
      zhCaption = "";
      zhSummary = "";
    }

    const tagCount = tags.split(",").filter(Boolean).length;
    if (status) {
      status.textContent = `识别完成 · 标签 ${tagCount} 个 · 已填入编辑框，确认后发送`;
    }

    const lines = [
      "【中文描述】" + (zhCaption || "（本地 AI 未启动，中文描述略）"),
      zhSummary ? "【中文要素】" + zhSummary : "",
      "【English caption】" + caption,
      "【Tags】" + tags,
      "【我的要求】" + (hint || "（无）"),
      "",
      "请根据以上信息写出可直接使用的 Anima 提示词：质量词、人数、角色、动作、服装、场景、光线、画风。",
      "角色只用【我的要求】里点名的那一个，其他人物只用外观描述，不要编造角色名。",
    ].filter(Boolean);

    const input = $("#aiChatInput");
    if (input) {
      input.value = lines.join("\\n");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
      input.selectionStart = input.value.length;
    }
    state.visionContext = { caption, tags, hint, zhCaption };
    toast("已填入编辑框，确认后再点发送");
  }

'''
jt = jt[:start] + new_fn + jt[end:]
js.write_text(jt, encoding="utf-8")
print("renderer: fill-only + bilingual")
