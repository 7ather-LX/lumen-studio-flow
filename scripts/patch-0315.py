"""0.3.15：随机灵感支持真实角色库 + NSFW 必含标签。"""
from pathlib import Path

p = Path(r"F:\DSH WORKSPACE\lumen-flow\app\renderer\app.js")
text = p.read_text(encoding="utf-8")
start = text.index("  // ---------- 0.3.14：随机灵感抽取 ----------")
end = text.index("  luckInit();", start) + len("  luckInit();")
old_block = text[start:end]

new_block = r'''  // ---------- 0.3.15：随机灵感抽取（角色库 + NSFW 保证） ----------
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
      { zh: "坐着发呆", tag: "sitting on bench" },
      { zh: "靠在窗边站着", tag: "standing by window" },
      { zh: "回过头来", tag: "looking back" },
      { zh: "小跑着", tag: "running" },
      { zh: "撑着伞慢慢走", tag: "holding umbrella, walking" },
      { zh: "低头读着书", tag: "reading book" },
      { zh: "伸了个懒腰", tag: "stretching" },
      { zh: "托着腮", tag: "hand on own cheek" },
      { zh: "抱着一束花", tag: "holding bouquet" },
      { zh: "斜靠在墙边", tag: "leaning against wall" },
      { zh: "蹲下身子", tag: "squatting" },
      { zh: "伸手接住落下的花瓣", tag: "reaching out, catching petals" },
    ],
    actionNsfw: [
      { zh: "侧躺在床上", tag: "lying on bed, on side" },
      { zh: "坐在床边", tag: "sitting on bed" },
      { zh: "靠在浴室墙边", tag: "leaning against wall, bathroom" },
      { zh: "松开了衣领", tag: "undressing, open clothes" },
    ],
    scene: [
      { zh: "樱花树下", tag: "cherry blossoms, bench, park" },
      { zh: "雨夜的街道", tag: "rainy night, city street, wet ground" },
      { zh: "安静的图书馆", tag: "library, bookshelves" },
      { zh: "黄昏的海边", tag: "beach, sunset, ocean" },
      { zh: "雪原", tag: "snowfield, winter, snowfall" },
      { zh: "街角咖啡馆", tag: "cafe, window seat" },
      { zh: "神社的石阶", tag: "shrine, stone stairs, torii" },
      { zh: "城市的屋顶", tag: "rooftop, cityscape" },
      { zh: "夏日的花田", tag: "flower field, summer" },
      { zh: "放学后的教室", tag: "classroom, afternoon" },
      { zh: "森林的小径", tag: "forest, path, sunlight" },
      { zh: "夜晚的天桥", tag: "overpass, night, city lights" },
    ],
    sceneNsfw: [
      { zh: "卧室", tag: "bedroom, bed" },
      { zh: "浴室", tag: "bathroom, bathtub" },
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
      { zh: "眼神迷离", tag: "half-lidded eyes, ahegao" },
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
      { zh: "比基尼泳装", tag: "bikini, swimsuit" },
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
    // NSFW 补充：构图与质感（保证每次至少两条）
    nsfwExtra: [
      { zh: "肌肤质感", tag: "detailed skin, bare shoulders" },
      { zh: "贴身构图", tag: "close-up, upper body, from side" },
      { zh: "湿润质感", tag: "wet, steam" },
      { zh: "室内暖光", tag: "indoor, warm lighting" },
    ],
  };

  const LUCK_STATE = { mode: "sfw", last: null, chars: null, charsLoading: false };

  function luckPick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  async function luckLoadChars() {
    if (LUCK_STATE.chars || LUCK_STATE.charsLoading) return;
    LUCK_STATE.charsLoading = true;
    try {
      const rows = await loadCharacterCatalog();
      LUCK_STATE.chars = rows
        .map((row) => ({
          tag: String(row.tag || row.canonical || "").trim(),
          zh: String(row.zh || row.name || row.canonical || "").trim(),
          series: String(row.work_zh || row.series || row.work || "").trim(),
          tags: Array.isArray(row.tags) ? row.tags : [],
        }))
        .filter((row) => row.tag && row.zh);
    } catch {
      LUCK_STATE.chars = [];
    } finally {
      LUCK_STATE.charsLoading = false;
    }
  }

  function luckPickChar() {
    const list = LUCK_STATE.chars;
    if (!list || !list.length) return null;
    return luckPick(list);
  }

  function luckHairFromTags(tags) {
    const hit = (tags || []).find((t) => /(hair)/i.test(t) && !/ornament|ribbon|clip|band|bun|tie|streak/i.test(t));
    return hit ? { zh: "", tag: hit } : null;
  }

  function luckEyeFromTags(tags) {
    const hit = (tags || []).find((t) => /\beyes?\b/i.test(t));
    return hit ? { zh: "", tag: hit } : null;
  }

  function luckDrawOnce(mode) {
    const nsfw = mode === "nsfw";
    const useChar = Math.random() < (nsfw ? 0.4 : 0.45);
    const char = useChar ? luckPickChar() : null;
    const multi = !nsfw && !char && Math.random() < 0.2;

    const roleEntry = multi ? luckPick(LUCK.roleMulti) : luckPick(LUCK.role);
    const genericHair = luckPick(LUCK.hair);
    const genericEye = luckPick(LUCK.eye);

    // NSFW：必定包含至少 2 条 NSFW 标签（服装 + 表情），动作有 50% 概率也取 NSFW
    const nsfwOutfit = nsfw ? luckPick(LUCK.outfitNsfw) : null;
    const nsfwExpr = nsfw ? luckPick(LUCK.expressionNsfw) : null;
    const nsfwAction = nsfw && Math.random() < 0.5 ? luckPick(LUCK.actionNsfw) : null;
    const nsfwExtra = nsfw ? luckPick(LUCK.nsfwExtra) : null;

    const actionPool = nsfw ? LUCK.action.concat(LUCK.actionNsfw) : LUCK.action;
    const scenePool = nsfw ? LUCK.scene.concat(LUCK.sceneNsfw) : LUCK.scene;
    const exprPool = nsfw ? LUCK.expression.concat(LUCK.expressionNsfw) : LUCK.expression;
    const outfitPool = nsfw ? LUCK.outfit.concat(LUCK.outfitNsfw) : LUCK.outfit;

    const action = nsfwAction || luckPick(actionPool);
    const scene = luckPick(scenePool);
    const expression = nsfwExpr || luckPick(exprPool);
    const outfit = nsfwOutfit || luckPick(outfitPool);
    const style = luckPick(LUCK.style);

    const charHair = char ? luckHairFromTags(char.tags) : null;
    const charEye = char ? luckEyeFromTags(char.tags) : null;
    const hair = charHair || genericHair;
    const eye = charEye || genericEye;

    let subjectZh;
    let subjectTag;
    if (char) {
      subjectZh = char.series ? `${char.zh}（${char.series}）` : char.zh;
      subjectTag = `${nsfw ? "1girl" : "1girl"}, solo, ${char.tag}`;
    } else if (multi) {
      subjectZh = roleEntry.zh;
      subjectTag = roleEntry.tag;
    } else {
      const isBoy = /1boy/.test(roleEntry.tag);
      subjectZh = `${hair.zh}${isBoy ? "" : eye.zh}的${roleEntry.zh}`;
      subjectTag = [roleEntry.tag, hair.tag, eye.tag].filter(Boolean).join(", ");
    }

    const sentence = `${subjectZh}在${scene.zh}${action.zh}，${expression.zh}，穿着${outfit.zh}，${style.zh}`;
    const parts = [
      { label: "角色", text: subjectZh },
      { label: "动作", text: action.zh },
      { label: "场景", text: scene.zh },
      { label: "表情", text: expression.zh, nsfw: Boolean(nsfwExpr) },
      { label: "服装", text: outfit.zh, nsfw: Boolean(nsfwOutfit) },
      { label: "画风", text: style.zh },
    ];
    if (nsfwExtra) parts.push({ label: "质感", text: nsfwExtra.zh, nsfw: true });

    const enTags = [action.tag, scene.tag, expression.tag, outfit.tag, style.tag, nsfwExtra ? nsfwExtra.tag : ""]
      .filter(Boolean)
      .join(", ");

    return {
      mode,
      multi,
      char: char ? char.tag : "",
      sentence,
      tags: [
        subjectTag,
        action.tag,
        scene.tag,
        expression.tag,
        outfit.tag,
        style.tag,
        nsfwExtra ? nsfwExtra.tag : "",
        "masterpiece, best quality",
      ].filter(Boolean).join(", "),
      en: { subject: subjectTag, tags: enTags },
      parts,
      nsfwCount: parts.filter((p) => p.nsfw).length + (addNsfwCount(char, nsfw) ? 0 : 0),
    };
  }

  function addNsfwCount() {
    return false;
  }

  function luckRender() {
    const result = LUCK_STATE.last;
    const chips = $("#luckChips");
    const sentence = $("#luckSentence");
    const box = $("#luckResult");
    if (!result || !chips) return;
    chips.innerHTML = result.parts
      .map(
        (p) =>
          `<span class="luck-chip${p.nsfw ? " luck-chip-nsfw" : ""}"><b>${p.label}</b>${escapeHtml(p.text)}${p.nsfw ? '<i>NSFW</i>' : ""}</span>`,
      )
      .join("");
    sentence.textContent = result.sentence;
    box.classList.remove("hidden");
    const hint = $("#luckHint");
    if (hint) {
      hint.textContent = result.mode === "nsfw"
        ? `NSFW 抽取 · 本次含 ${result.nsfwCount} 条 NSFW 标签`
        : "普通抽取";
    }
  }

  function luckFillPrompt() {
    const result = LUCK_STATE.last;
    if (!result) return;
    const parts = result.parts;
    const get = (label) => (parts.find((p) => p.label === label) || {}).text || "";
    if (state.animaMode) {
      const subject = result.en?.subject || `${result.multi ? "2girls" : "1girl"}, ${get("角色")}`;
      const tags = result.en?.tags || [get("动作"), get("场景"), get("表情"), get("服装"), get("画风")].join(", ");
      const subjectInput = $("#animaSubject");
      const tagsInput = $("#animaTags");
      if (subjectInput) {
        subjectInput.value = subject;
        subjectInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
      if (tagsInput) {
        tagsInput.value = tags;
        tagsInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
      toast("已填入标准提示词（角色 / 普通标签）");
    } else {
      const input = $("#prompt");
      const current = input.value.trim();
      input.value = [current, result.tags].filter(Boolean).join(", ");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      toast("已填入提示词，可再交给 AI 润色");
    }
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
    void luckLoadChars();
    $("#luckDraw")?.addEventListener("click", () => {
      void luckLoadChars();
      LUCK_STATE.last = luckDrawOnce(LUCK_STATE.mode);
      luckRender();
    });
    $("#luckAgain")?.addEventListener("click", () => {
      LUCK_STATE.last = luckDrawOnce(LUCK_STATE.mode);
      luckRender();
    });
    $("#luckFill")?.addEventListener("click", luckFillPrompt);
    $("#luckToAi")?.addEventListener("click", () => void luckToAi());
    document.querySelectorAll("[data-luck-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        LUCK_STATE.mode = button.dataset.luckMode === "nsfw" ? "nsfw" : "sfw";
        document.querySelectorAll("[data-luck-mode]").forEach((node) => {
          node.classList.toggle("active", node === button);
        });
        if (LUCK_STATE.last) {
          LUCK_STATE.last = luckDrawOnce(LUCK_STATE.mode);
          luckRender();
        }
      });
    });
  }

  luckInit();'''

p.write_text(text[:start] + new_block + text[end:], encoding="utf-8")
print("luck module replaced")
