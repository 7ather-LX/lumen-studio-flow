"""0.3.19：生成时露米在进度条旁偶尔说话。"""
from pathlib import Path

APP = Path(r"F:\DSH WORKSPACE\lumen-flow\app")
HTML = APP / "renderer" / "index.html"
JS = APP / "renderer" / "app.js"

# 1) HTML：进度条下方加一行露米
ht = HTML.read_text(encoding="utf-8")
if "lumiSay" not in ht:
    anchor = '''              <div class="progress-label"><span id="progressStage">准备中</span><span id="progressPercent">0%</span></div>'''
    assert anchor in ht, "progress-label anchor missing"
    block = anchor + '''
              <div class="lumi-say" id="lumiSay">
                <img class="lumi-face" src="./lumi-avatar.png" alt="露米" />
                <span class="lumi-text" id="lumiText"></span>
              </div>'''
    ht = ht.replace(anchor, block, 1)
    HTML.write_text(ht, encoding="utf-8")
    print("html: lumiSay added")

# 2) JS：台词库 + 触发逻辑
jt = JS.read_text(encoding="utf-8")
if "LUMI_LINES" not in jt:
    anchor = '''  function updateProgress({ stage, progress }) {
    const percent = Math.round(Math.max(0, Math.min(1, Number(progress) || 0)) * 100);
    $("#progressBar").style.width = `${percent}%`;
    $("#progressPercent").textContent = `${percent}%`;
    $("#progressStage").textContent = stage || "生成中";
  }'''
    assert anchor in jt, "updateProgress anchor missing"
    block = '''  const LUMI_LINES = {
    start: [
      "开始画了，先摆好构图。",
      "提示词读完了，正在铺底稿。",
      "别急着走开，第一张要出来了。",
      "这次的角色设定我已经记住了。",
    ],
    mid: [
      "采样到一半，细节还在长。",
      "这里最容易出问题的是手，我盯着呢。",
      "耐心点，急着看会让你失望的。",
      "背景和人物在对齐，别眨眼。",
      "如果觉得慢，可以点「取消生成」重来。",
    ],
    slow: [
      "这张比较慢，显存有点紧。",
      "还在跑，泡杯水回来正好。",
      "步数多就是这样，忍一下。",
    ],
    upscale: [
      "接下来做高清化，原图我不会动。",
      "放大阶段，会另存一份 -hd 副本。",
    ],
    done: [
      "成了，看看合不合胃口。",
      "不满意就改提示词重来，我不会覆盖旧图。",
      "出图了，喜欢的话记得存。",
    ],
  };

  const lumiState = { at: -1, second: false, timer: 0 };

  function lumiHide() {
    const box = $("#lumiSay");
    if (!box) return;
    box.classList.remove("show");
  }

  function lumiSay(text, holdMs = 5200) {
    const box = $("#lumiSay");
    const label = $("#lumiText");
    if (!box || !label || !text) return;
    label.textContent = text;
    box.classList.add("show");
    clearTimeout(lumiState.timer);
    lumiState.timer = setTimeout(() => lumiHide(), holdMs);
  }

  function lumiPick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function lumiOnProgress(percent, stage) {
    const text = String(stage || "");
    // 高清化阶段单独提示
    if (/Upscal/i.test(text)) {
      if (!lumiState.upscaled) {
        lumiState.upscaled = true;
        if (Math.random() < 0.7) lumiSay(lumiPick(LUMI_LINES.upscale), 4500);
      }
      return;
    }
    if (percent <= 2) {
      lumiState.at = -1;
      lumiState.second = false;
      lumiState.upscaled = false;
      lumiState.startedAt = Date.now();
      if (Math.random() < 0.55) {
        setTimeout(() => lumiSay(lumiPick(LUMI_LINES.start)), 900);
      }
      return;
    }
    if (lumiState.at < 0 && percent >= 25 + Math.random() * 30) {
      lumiState.at = percent;
      lumiSay(lumiPick(LUMI_LINES.mid));
      return;
    }
    const slow = lumiState.startedAt && Date.now() - lumiState.startedAt > 75000;
    if (!lumiState.second && slow && percent >= 75) {
      lumiState.second = true;
      lumiSay(lumiPick(LUMI_LINES.slow));
    }
  }

  function updateProgress({ stage, progress }) {
    const percent = Math.round(Math.max(0, Math.min(1, Number(progress) || 0)) * 100);
    $("#progressBar").style.width = `${percent}%`;
    $("#progressPercent").textContent = `${percent}%`;
    $("#progressStage").textContent = stage || "生成中";
    try {
      lumiOnProgress(percent, stage);
      if (percent >= 100 && Math.random() < 0.6) {
        setTimeout(() => lumiSay(lumiPick(LUMI_LINES.done), 6000), 700);
      }
    } catch {}
  }'''
    jt = jt.replace(anchor, block, 1)
    JS.write_text(jt, encoding="utf-8")
    print("js: lumi lines + trigger added")

# 3) CSS
css = '''

/* ---------- 0.3.19：露米在进度条旁 ---------- */
.lumi-say {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px dashed rgba(220, 255, 225, 0.1);
  opacity: 0;
  transform: translateY(-2px);
  transition: opacity 260ms ease, transform 260ms ease;
  pointer-events: none;
}

.lumi-say.show {
  opacity: 1;
  transform: translateY(0);
}

.lumi-face {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid rgba(214, 255, 121, 0.45);
  box-shadow: 0 0 12px rgba(214, 255, 121, 0.25);
  flex: 0 0 auto;
}

.lumi-text {
  font-size: 11px;
  line-height: 1.5;
  color: var(--lime-dim);
  letter-spacing: 0.01em;
}
'''
for name in ("styles.css", "styles-pro.css", "styles-lite.css"):
    p = APP / "renderer" / name
    if not p.exists():
        continue
    c = p.read_text(encoding="utf-8")
    if "0.3.19：露米在进度条旁" in c:
        continue
    p.write_text(c + css, encoding="utf-8")
    print("css", name)
