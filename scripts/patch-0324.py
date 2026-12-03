"""0.3.24：去掉中文翻译，恢复强约束，标签前置，减少噪声。"""
from pathlib import Path

APP = Path(r"F:\DSH WORKSPACE\lumen-flow\app")
js = APP / "renderer" / "app.js"
t = js.read_text(encoding="utf-8")

start = t.index("  async function applyVisionResult(result, hint) {")
end = t.index("  async function visionHandleFile(file) {")
new_fn = '''  async function applyVisionResult(result, hint) {
    const caption = String(result?.caption || "").trim();
    const rawTags = String(result?.tags || "")
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);
    const tags = rawTags.slice(0, 70).join(", ");
    const status = $("#aiVisionStatus");
    if (status) {
      status.classList.remove("busy");
      status.textContent = `识别完成 · 标签 ${rawTags.length} 个 · 已填入编辑框，确认后发送`;
    }

    const people = tags.match(/\\b([2-9]|10)girls\\b/)?.[1] || tags.match(/\\b([2-9]|10)boys\\b/)?.[1] || "1";
    const lines = [
      "根据图片识别结果写 Anima 提示词。",
      "",
      "【画面标签（唯一可信来源）】",
      tags,
      "",
      "【画面描述】",
      caption,
      "",
      "【我的要求】",
      hint || "（无，角色留空）",
      "",
      "【硬性规则】",
      `1. 人数固定 ${people}，不要改单人，也不要叠加其他人数写法。`,
      "2. character 只填【我的要求】点名的角色；没点名就留空，绝对不要添加其他角色名。",
      "3. 只有【我的要求】点名的那一个角色可以用角色 tag；其他人物只写【画面标签】里出现的外观与服装，不得把他们的衣服、发型、配饰安到点名角色身上。",
      "4. 所有特征必须能在【画面标签】里找到依据，标签里没有的发色、瞳色、服装一律不写。",
      "5. 不要写 arms relaxed、legs extended、hair flowing naturally 这类空泛短语，只写 danbooru 风格的具体标签。",
      "6. 输出顺序：质量词、人数、角色 tag、动作、服装、场景、光线、画风。",
    ];
    const input = $("#aiChatInput");
    if (input) {
      input.value = lines.join("\\n");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
      input.selectionStart = input.value.length;
    }
    state.visionContext = { caption, tags, hint, people };
    toast("已填入编辑框，确认后再点发送");
  }

'''
js.write_text(t[:start] + new_fn + t[end:], encoding="utf-8")
print("applyVisionResult rewritten")

# 系统提示同步：去掉中文相关，强调标签为唯一来源
main = APP / "main.cjs"
mt = main.read_text(encoding="utf-8")
# 保留 translate 接口但不再调用；不改动
print("main untouched")
