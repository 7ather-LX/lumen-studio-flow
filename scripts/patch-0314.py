"""0.3.14：创作页「随机灵感」抽取（普通 / NSFW 两档，带规则约束）。"""
from pathlib import Path

APP = Path(r"F:\DSH WORKSPACE\lumen-flow\app")
HTML = APP / "renderer" / "index.html"
JS = APP / "renderer" / "app.js"

html_block = '''
      <div class="luck-block" id="luckBlock">
        <div class="luck-head">
          <button class="chip luck-draw" id="luckDraw">🎲 随机灵感</button>
          <div class="luck-modes">
            <button class="luck-mode active" data-luck-mode="sfw">普通</button>
            <button class="luck-mode" data-luck-mode="nsfw">NSFW</button>
          </div>
          <span class="hint" id="luckHint">按规则抽：角色 · 动作 · 场景 · 表情 · 服装 · 画风</span>
        </div>
        <div class="luck-result hidden" id="luckResult">
          <div class="luck-chips" id="luckChips"></div>
          <p class="luck-sentence" id="luckSentence"></p>
          <div class="luck-actions">
            <button class="text-button" id="luckFill">填入提示词</button>
            <button class="text-button" id="luckToAi">交给 AI 写词</button>
            <button class="text-button" id="luckAgain">再抽一次</button>
          </div>
        </div>
      </div>
'''

js_block = r'''

// ---------- 0.3.14：随机灵感抽取 ----------
const LUCK = {
  hair: [
    { zh: "银色长发", tag: "silver hair, long hair" },
    { zh: "黑色短发", tag: "black hair, short hair" },
    { zh: "金发双马尾", tag: "blonde hair, twintails" },
    { zh: "红色长发", tag: "red hair, long hair" },
    { zh: "蓝色中长发", tag: "blue hair, medium hair" },
    { zh: "粉色卷发", tag: "pink hair, curly hair" },
    { zh: "棕色马尾", tag: "brown hair, ponytail" },
    { zh: "白色短发", tag: "white hair, short hair" },
    { zh: "亚麻色长直发", tag: "ash blonde hair, straight hair" },
    { zh: "紫色盘发", tag: "purple hair, updo" },
  ],
  eye: [
    { zh: "红瞳", tag: "red eyes" },
    { zh: "蓝瞳", tag: "blue eyes" },
    { zh: "碧瞳", tag: "green eyes" },
    { zh: "金瞳", tag: "golden eyes" },
    { zh: "紫瞳", tag: "purple eyes" },
    { zh: "异色瞳", tag: "heterochromia" },
    { zh: "灰瞳", tag: "grey eyes" },
    { zh: "琥珀色眼睛", tag: "amber eyes" },
  ],
  role: [
    { zh: "少女", tag: "1girl, solo, young woman" },
    { zh: "少年", tag: "1boy, solo, young man" },
    { zh: "女仆", tag: "1girl, solo, maid" },
    { zh: "骑士", tag: "1girl, solo, knight, armor" },
    { zh: "巫女", tag: "1girl, solo, miko" },
    { zh: "魔法师", tag: "1girl, solo, witch, wizard hat" },
    { zh: "精灵", tag: "1girl, solo, elf, pointy ears" },
    { zh: "学生", tag: "1girl, solo, student" },
    { zh: "偶像", tag: "1girl, solo, idol" },
    { zh: "机械少女", tag: "1girl, solo, cyborg, mechanical parts" },
    { zh: "吸血鬼", tag: "1girl, solo, vampire" },
    { zh: "侦探", tag: "1girl, solo, detective, trench coat" },
  ],
  roleMulti: [
    { zh: "两位少女", tag: "2girls, multiple girls" },
    { zh: "双子姐妹", tag: "2girls, twins, multiple girls" },
    { zh: "三位少女", tag: "3girls, multiple girls" },
  ],
  action: [
    { zh: "坐在长椅上", tag: "sitting on bench" },
    { zh: "站在窗边", tag: "standing by window" },
    { zh: "回眸", tag: "looking back" },
    { zh: "在小路上奔跑", tag: "running" },
    { zh: "撑着伞行走", tag: "holding umbrella, walking" },
    { zh: "低头读书", tag: "reading book" },
    { zh: "伸懒腰", tag: "stretching" },
    { zh: "托腮发呆", tag: "hand on own cheek" },
    { zh: "抱着花束", tag: "holding bouquet" },
    { zh: "靠墙站立", tag: "leaning against wall" },
    { zh: "蹲下身", tag: "squatting" },
    { zh: "伸手接花瓣", tag: "reaching out, catching petals" },
  ],
  actionNsfw: [
    { zh: "侧躺在床上", tag: "lying on bed, on side" },
    { zh: "坐在床边", tag: "sitting on bed" },
    { zh: "靠在浴室墙边", tag: "leaning against wall, bathroom" },
    { zh: "解开衣领", tag: "undressing, open clothes" },
  ],
  scene: [
    { zh: "樱花树下的长椅上", tag: "cherry blossoms, bench, park" },
    { zh: "雨夜的街道上", tag: "rainy night, city street, wet ground" },
    { zh: "安静的图书馆里", tag: "library, bookshelves" },
    { zh: "黄昏的海边", tag: "beach, sunset, ocean" },
    { zh: "雪原中", tag: "snowfield, winter, snowfall" },
    { zh: "街角咖啡馆", tag: "cafe, window seat" },
    { zh: "神社石阶上", tag: "shrine, stone stairs, torii" },
    { zh: "城市屋顶", tag: "rooftop, cityscape" },
    { zh: "夏日花田", tag: "flower field, summer" },
    { zh: "放学后的教室", tag: "classroom, afternoon" },
    { zh: "森林小径", tag: "forest, path, sunlight" },
    { zh: "夜晚的天桥", tag: "overpass, night, city lights" },
  ],
  sceneNsfw: [
    { zh: "卧室里", tag: "bedroom, bed" },
    { zh: "浴室里", tag: "bathroom, bathtub" },
  ],
  expression: [
    { zh: "微笑", tag: "smile" },
    { zh: "害羞", tag: "blush, embarrassed" },
    { zh: "惊讶", tag: "surprised, open mouth" },
    { zh: "沉思", tag: "thinking" },
    { zh: "困倦", tag: "sleepy, half-closed eyes" },
    { zh: "调皮", tag: "smug, playful" },
    { zh: "冷淡", tag: "expressionless" },
    { zh: "温柔", tag: "gentle smile" },
    { zh: "委屈", tag: "pout, teary eyes" },
    { zh: "得意", tag: "confident smile" },
  ],
  expressionNsfw: [
    { zh: "娇羞", tag: "flustered, heavy blush" },
    { zh: "眼神迷离", tag: "half-lidded eyes, aroused" },
  ],
  outfit: [
    { zh: "水手服", tag: "sailor uniform" },
    { zh: "和服", tag: "kimono" },
    { zh: "白色连衣裙", tag: "white dress" },
    { zh: "军装", tag: "military uniform" },
    { zh: "旗袍", tag: "china dress" },
    { zh: "白大褂", tag: "lab coat" },
    { zh: "针织毛衣", tag: "sweater" },
    { zh: "洛丽塔", tag: "lolita fashion" },
    { zh: "风衣", tag: "trench coat" },
    { zh: "校服外套", tag: "school uniform, blazer" },
  ],
  outfitNsfw: [
    { zh: "黑色内衣", tag: "black lingerie" },
    { zh: "泳装", tag: "swimsuit" },
    { zh: "黑色丝袜", tag: "black pantyhose" },
    { zh: "浴巾", tag: "towel" },
  ],
  style: [
    { zh: "温暖光线", tag: "warm lighting, soft light" },
    { zh: "赛博霓虹", tag: "neon lights, cyberpunk" },
    { zh: "水彩质感", tag: "watercolor" },
    { zh: "厚涂笔触", tag: "thick painting, painterly" },
    { zh: "逆光", tag: "backlighting, rim light" },
    { zh: "柔光散景", tag: "soft focus, bokeh" },
    { zh: "复古胶片", tag: "film grain, retro" },
    { zh: "吉卜力风格", tag: "ghibli style" },
    { zh: "黄昏暖光", tag: "golden hour" },
    { zh: "冷色调", tag: "cold color palette" },
    { zh: "低饱和", tag: "muted colors" },
    { zh: "电影感构图", tag: "cinematic composition" },
  ],
};

const LUCK_STATE = { mode: "sfw", last: null };

function luckPick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function luckDrawOnce(mode) {
  const nsfw = mode === "nsfw";
  const multi = !nsfw && Math.random() < 0.22;
  const roleEntry = multi ? luckPick(LUCK.roleMulti) : luckPick(LUCK.role);
  const hair = luckPick(LUCK.hair);
  const eye = luckPick(LUCK.eye);
  const actionPool = nsfw ? LUCK.action.concat(LUCK.actionNsfw) : LUCK.action;
  const scenePool = nsfw ? LUCK.scene.concat(LUCK.sceneNsfw) : LUCK.scene;
  const exprPool = nsfw ? LUCK.expression.concat(LUCK.expressionNsfw) : LUCK.expression;
  const outfitPool = nsfw ? LUCK.outfit.concat(LUCK.outfitNsfw) : LUCK.outfit;
  const action = luckPick(actionPool);
  const scene = luckPick(scenePool);
  const expression = luckPick(exprPool);
  const outfit = luckPick(outfitPool);
  const style = luckPick(LUCK.style);
  const isBoy = /1boy/.test(roleEntry.tag);
  const subject = multi
    ? roleEntry.zh
    : `${hair.zh}${isBoy ? "" : eye.zh}的${roleEntry.zh}`;
  const sentence = `${subject}，${action.zh}${scene.zh}，${expression.zh}，穿着${outfit.zh}，${style.zh}`;
  const tags = [
    multi ? roleEntry.tag : roleEntry.tag,
    multi ? "2girls" : "",
    hair.tag,
    eye.tag,
    action.tag,
    scene.tag,
    expression.tag,
    outfit.tag,
    style.tag,
    "masterpiece, best quality",
  ].filter(Boolean).join(", ");
  return { mode, multi, sentence, tags, parts: [
    { label: "角色", text: subject },
    { label: "动作", text: action.zh },
    { label: "场景", text: scene.zh },
    { label: "表情", text: expression.zh },
    { label: "服装", text: outfit.zh },
    { label: "画风", text: style.zh },
  ] };
}

function luckRender() {
  const result = LUCK_STATE.last;
  const chips = $("#luckChips");
  const sentence = $("#luckSentence");
  const box = $("#luckResult");
  if (!result || !chips) return;
  chips.innerHTML = result.parts
    .map((p) => `<span class="luck-chip"><b>${p.label}</b>${escapeHtml(p.text)}</span>`)
    .join("");
  sentence.textContent = result.sentence;
  box.classList.remove("hidden");
  const hint = $("#luckHint");
  if (hint) hint.textContent = result.mode === "nsfw" ? "NSFW 抽取（仅单人）" : "普通抽取";
}

function luckDraw() {
  LUCK_STATE.last = luckDrawOnce(LUCK_STATE.mode);
  luckRender();
}

function luckFillPrompt() {
  const result = LUCK_STATE.last;
  if (!result) return;
  const input = $("#prompt");
  const current = input.value.trim();
  input.value = [current, result.tags].filter(Boolean).join(", ");
  input.dispatchEvent(new Event("input", { bubbles: true }));
  toast("已填入提示词，可再交给 AI 润色");
}

async function luckToAi() {
  const result = LUCK_STATE.last;
  if (!result) return;
  await openAiPrompt();
  const input = $("#aiChatInput");
  if (input) {
    input.value = `请把这段描述整理成标准的 AI 绘画提示词标签，保留角色、动作、场景、表情、服装、画风，不要添加多余内容：${result.sentence}`;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  }
}

function luckInit() {
  $("#luckDraw")?.addEventListener("click", luckDraw);
  $("#luckAgain")?.addEventListener("click", luckDraw);
  $("#luckFill")?.addEventListener("click", luckFillPrompt);
  $("#luckToAi")?.addEventListener("click", () => void luckToAi());
  document.querySelectorAll("[data-luck-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      LUCK_STATE.mode = button.dataset.luckMode === "nsfw" ? "nsfw" : "sfw";
      document.querySelectorAll("[data-luck-mode]").forEach((node) => {
        node.classList.toggle("active", node === button);
      });
      if (LUCK_STATE.last) luckDraw();
    });
  });
}

luckInit();
'''

css_block = '''

/* ---------- 0.3.14：随机灵感 ---------- */
.luck-block {
  margin-top: 12px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.012);
}

.luck-head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.luck-draw {
  border-color: var(--line-strong);
  color: var(--text);
}

.luck-modes {
  display: inline-flex;
  border: 1px solid var(--line);
  border-radius: 8px;
  overflow: hidden;
}

.luck-mode {
  padding: 5px 12px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
}

.luck-mode.active {
  background: rgba(214, 255, 121, 0.12);
  color: var(--lime);
}

.luck-result {
  margin-top: 12px;
  display: grid;
  gap: 10px;
}

.luck-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.luck-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border: 1px solid var(--line);
  border-radius: 999px;
  font-size: 12px;
  color: var(--text);
}

.luck-chip b {
  color: var(--lime-dim);
  font-weight: 500;
  font-size: 10px;
  letter-spacing: 0.08em;
}

.luck-sentence {
  margin: 0;
  padding: 10px 12px;
  border-left: 2px solid var(--lime);
  background: rgba(214, 255, 121, 0.05);
  border-radius: 0 8px 8px 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--text);
}

.luck-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
'''

# 1) HTML
ht = HTML.read_text(encoding="utf-8")
if "luckBlock" not in ht:
    marker = '''        <button class="text-button" id="negativeToggle">负向词 +</button>
      </div>'''
    assert marker in ht, "prompt-actions marker missing"
    ht = ht.replace(marker, marker + "\n" + html_block, 1)
    HTML.write_text(ht, encoding="utf-8")
    print("html: luck block inserted")

# 2) JS
jt = JS.read_text(encoding="utf-8")
if "随机灵感抽取" not in jt:
    JS.write_text(jt + js_block, encoding="utf-8")
    print("js: luck module appended")

# 3) CSS
for name in ("styles.css", "styles-pro.css", "styles-lite.css"):
    p = APP / "renderer" / name
    if not p.exists():
        continue
    c = p.read_text(encoding="utf-8")
    if "0.3.14：随机灵感" in c:
        continue
    p.write_text(c + css_block, encoding="utf-8")
    print("css patched:", name)
