"""0.3.16：随机灵感升级 —— 关键词更长、规则互斥、角色库修复。"""
from pathlib import Path

MODULE = r'''  // ---------- 0.3.16：随机灵感抽取（长关键词 + 规则互斥 + 角色库） ----------
  const LUCK = {
    hair: [
      { zh: "银色长发", tag: "silver hair, long hair" },
      { zh: "黑色及腰长直发", tag: "black hair, long hair, straight hair" },
      { zh: "金色双马尾", tag: "blonde hair, twintails" },
      { zh: "酒红色微卷长发", tag: "red hair, long hair, wavy hair" },
      { zh: "深蓝色中长发", tag: "blue hair, medium hair" },
      { zh: "粉色波浪卷发", tag: "pink hair, curly hair, wavy hair" },
      { zh: "棕色高马尾", tag: "brown hair, ponytail, high ponytail" },
      { zh: "白色短发", tag: "white hair, short hair" },
      { zh: "亚麻色长直发", tag: "ash blonde hair, straight hair, long hair" },
      { zh: "紫色盘发", tag: "purple hair, updo, hair bun" },
      { zh: "银灰挑染短发", tag: "grey hair, short hair, streaked hair" },
      { zh: "浅栗色双麻花辫", tag: "light brown hair, twin braids" },
    ],
    eye: [
      { zh: "红瞳", tag: "red eyes" },
      { zh: "冰蓝瞳", tag: "blue eyes" },
      { zh: "碧绿瞳", tag: "green eyes" },
      { zh: "金色瞳", tag: "golden eyes" },
      { zh: "紫水晶瞳", tag: "purple eyes" },
      { zh: "灰蓝瞳", tag: "grey eyes" },
      { zh: "琥珀色眼睛", tag: "amber eyes" },
      { zh: "异色瞳", tag: "heterochromia" },
    ],
    role: [
      { zh: "少女", tag: "1girl, solo" },
      { zh: "少年", tag: "1boy, solo" },
      { zh: "女仆", tag: "1girl, solo, maid" },
      { zh: "骑士", tag: "1girl, solo, knight" },
      { zh: "巫女", tag: "1girl, solo, miko" },
      { zh: "魔法师", tag: "1girl, solo, witch" },
      { zh: "精灵", tag: "1girl, solo, elf" },
      { zh: "学生", tag: "1girl, solo, student" },
      { zh: "偶像", tag: "1girl, solo, idol" },
      { zh: "机械少女", tag: "1girl, solo, cyborg" },
      { zh: "吸血鬼", tag: "1girl, solo, vampire" },
      { zh: "侦探", tag: "1girl, solo, detective" },
    ],
    roleMulti: [
      { zh: "两位少女", tag: "2girls, multiple girls" },
      { zh: "双子姐妹", tag: "2girls, twins, multiple girls" },
      { zh: "三位少女", tag: "3girls, multiple girls" },
    ],
    // 场景：where 决定可搭配的姿势与光线
    scene: [
      { zh: "樱花纷飞的公园", tag: "cherry blossoms, park, petals", where: "outdoor" },
      { zh: "雨夜的旧街道", tag: "rainy night, old street, wet ground, puddle", where: "outdoor" },
      { zh: "安静的旧图书馆", tag: "library, bookshelves, old books", where: "indoor" },
      { zh: "黄昏的海边", tag: "beach, sunset, ocean, waves", where: "outdoor" },
      { zh: "落雪的松林", tag: "snowy forest, snowfall, pine trees", where: "outdoor" },
      { zh: "街角咖啡馆的窗边", tag: "cafe, window seat, coffee cup", where: "indoor" },
      { zh: "神社的石阶", tag: "shrine, stone stairs, torii", where: "outdoor" },
      { zh: "城市高楼的屋顶", tag: "rooftop, cityscape, railing", where: "outdoor" },
      { zh: "夏日向日葵花田", tag: "sunflower field, summer, blue sky", where: "outdoor" },
      { zh: "放学后的空教室", tag: "classroom, empty classroom, desk", where: "indoor" },
      { zh: "苔藓覆盖的森林小径", tag: "forest, path, moss, sunlight through leaves", where: "outdoor" },
      { zh: "夜晚的天桥", tag: "overpass, night, city lights", where: "outdoor" },
      { zh: "铺着地毯的卧室", tag: "bedroom, bed, carpet", where: "indoor" },
      { zh: "雾气弥漫的浴室", tag: "bathroom, bathtub, steam", where: "indoor" },
    ],
    // 姿势：where 必须与场景兼容
    pose: [
      { zh: "安静地坐着", tag: "sitting", where: ["indoor", "outdoor"], posture: "sit" },
      { zh: "靠着窗边站着", tag: "standing, leaning against wall", where: ["indoor"], posture: "stand" },
      { zh: "回过头来看向镜头", tag: "looking back", where: ["indoor", "outdoor"], posture: "stand" },
      { zh: "沿着小路慢慢走着", tag: "walking", where: ["outdoor"], posture: "walk" },
      { zh: "撑着透明雨伞", tag: "holding umbrella", where: ["outdoor"], posture: "stand" },
      { zh: "低头翻着书页", tag: "reading book", where: ["indoor"], posture: "sit" },
      { zh: "伸着懒腰", tag: "stretching", where: ["indoor", "outdoor"], posture: "stand" },
      { zh: "单手托着腮", tag: "hand on own cheek", where: ["indoor"], posture: "sit" },
      { zh: "抱着一束鲜花", tag: "holding bouquet", where: ["indoor", "outdoor"], posture: "stand" },
      { zh: "斜靠在墙边", tag: "leaning against wall", where: ["indoor", "outdoor"], posture: "stand" },
      { zh: "蹲下来看着前方", tag: "squatting", where: ["indoor", "outdoor"], posture: "crouch" },
      { zh: "伸手接住落下的花瓣", tag: "reaching out, catching petals", where: ["outdoor"], posture: "stand" },
      { zh: "坐在草地上", tag: "sitting on grass", where: ["outdoor"], posture: "sit" },
      { zh: "趴在桌面上", tag: "lying on desk, head down", where: ["indoor"], posture: "lie" },
      { zh: "并肩站在栏杆前", tag: "standing, railing", where: ["outdoor"], posture: "stand", multiOnly: true },
      { zh: "互相靠着肩膀", tag: "leaning on shoulder", where: ["indoor", "outdoor"], posture: "sit", multiOnly: true },
    ],
    poseNsfw: [
      { zh: "侧躺在床上", tag: "lying on bed, on side", where: ["indoor"], posture: "lie" },
      { zh: "坐在床沿", tag: "sitting on bed", where: ["indoor"], posture: "sit" },
      { zh: "靠在浴室瓷砖墙上", tag: "leaning against wall, tiles", where: ["indoor"], posture: "stand" },
      { zh: "半跪在地毯上", tag: "kneeling, on floor", where: ["indoor"], posture: "kneel" },
    ],
    expression: [
      { zh: "露出温柔的微笑", tag: "gentle smile" },
      { zh: "脸颊微微泛红", tag: "blush" },
      { zh: "有些惊讶地睁大眼睛", tag: "surprised, wide eyes" },
      { zh: "若有所思", tag: "thinking" },
      { zh: "带着困意半眯着眼", tag: "sleepy, half-closed eyes" },
      { zh: "露出调皮的坏笑", tag: "smug, playful smile" },
      { zh: "神情冷淡", tag: "expressionless" },
      { zh: "委屈地抿着嘴", tag: "pout" },
      { zh: "自信地笑着", tag: "confident smile" },
      { zh: "安静地垂着眼", tag: "looking down, calm" },
    ],
    expressionNsfw: [
      { zh: "羞得满脸通红", tag: "flustered, heavy blush" },
      { zh: "眼神迷离", tag: "half-lidded eyes, aroused" },
      { zh: "咬着下唇", tag: "biting own lip" },
    ],
    outfitDress: [
      { zh: "白色连衣裙", tag: "white dress", kind: "dress" },
      { zh: "黑色吊带长裙", tag: "black dress, slit dress", kind: "dress" },
      { zh: "浅蓝色旗袍", tag: "china dress, blue dress", kind: "dress" },
      { zh: "深红色和服", tag: "kimono, red kimono", kind: "dress" },
      { zh: "洛丽塔洋装", tag: "lolita fashion, frilled dress", kind: "dress" },
    ],
    outfitTop: [
      { zh: "水手服上衣", tag: "sailor uniform, serafuku", kind: "top" },
      { zh: "白色衬衫", tag: "white shirt, collared shirt", kind: "top" },
      { zh: "针织毛衣", tag: "sweater, knitwear", kind: "top" },
      { zh: "黑色军装外套", tag: "military uniform, epaulettes", kind: "top" },
      { zh: "白色实验袍", tag: "lab coat", kind: "top" },
      { zh: "短款连帽卫衣", tag: "hoodie, cropped hoodie", kind: "top" },
      { zh: "米色风衣", tag: "trench coat, beige coat", kind: "top" },
    ],
    outfitBottom: [
      { zh: "百褶短裙", tag: "pleated skirt", kind: "bottom" },
      { zh: "深色牛仔裤", tag: "jeans", kind: "bottom" },
      { zh: "黑色短裤", tag: "shorts", kind: "bottom" },
      { zh: "格纹长裙", tag: "plaid skirt, long skirt", kind: "bottom" },
      { zh: "运动短裤", tag: "sport shorts", kind: "bottom" },
    ],
    legwear: [
      { zh: "黑色过膝袜", tag: "black thighhighs" },
      { zh: "白色连裤袜", tag: "white pantyhose" },
      { zh: "格纹短袜", tag: "socks, plaid socks" },
      { zh: "黑色长靴", tag: "black boots" },
    ],
    accessory: [
      { zh: "头上系着蝴蝶结", tag: "hair ribbon, bow" },
      { zh: "戴着细框眼镜", tag: "glasses, round eyewear" },
      { zh: "脖子上戴着黑色颈圈", tag: "black choker" },
      { zh: "耳边垂着细长耳饰", tag: "earrings, dangle earrings" },
      { zh: "发间别着小花", tag: "hair flower" },
      { zh: "肩上披着薄披肩", tag: "shawl, cardigan" },
    ],
    gaze: [
      { zh: "视线落在镜头里", tag: "looking at viewer" },
      { zh: "望向画面之外", tag: "looking away" },
      { zh: "抬眼看向斜上方", tag: "looking up" },
      { zh: "微微低头看着手边", tag: "looking down" },
    ],
    lighting: [
      { zh: "温暖柔和的自然光", tag: "warm lighting, soft light", where: "outdoor" },
      { zh: "黄昏的金色逆光", tag: "golden hour, backlighting", where: "outdoor" },
      { zh: "雨夜的霓虹灯影", tag: "neon lights, reflections", where: "outdoor" },
      { zh: "林间斑驳的树影光", tag: "dappled sunlight, light rays", where: "outdoor" },
      { zh: "清晨的冷调薄雾", tag: "morning mist, cold tones", where: "outdoor" },
      { zh: "室内暖黄的灯光", tag: "indoor lighting, warm lamp light", where: "indoor" },
      { zh: "窗外斜射进来的光", tag: "window light, side lighting", where: "indoor" },
      { zh: "柔和的散射光", tag: "diffused light, soft shadows", where: "any" },
    ],
    camera: [
      { zh: "半身构图", tag: "upper body, portrait" },
      { zh: "膝盖以上的构图", tag: "cowboy shot" },
      { zh: "全身入镜", tag: "full body" },
      { zh: "略微仰视的角度", tag: "from below, low angle" },
      { zh: "轻微的俯视角度", tag: "from above, high angle" },
      { zh: "浅景深特写", tag: "close-up, depth of field, bokeh" },
    ],
    detail: [
      { zh: "发丝与衣褶刻画细致", tag: "detailed hair, detailed clothes" },
      { zh: "眼睛高光清晰", tag: "detailed eyes, eye highlights" },
      { zh: "皮肤质感细腻", tag: "detailed skin" },
      { zh: "背景元素丰富", tag: "detailed background" },
      { zh: "光影层次分明", tag: "dramatic lighting, strong shadows" },
    ],
    mood: [
      { zh: "安静的气氛", tag: "calm atmosphere" },
      { zh: "温暖的日常感", tag: "warm slice of life" },
      { zh: "淡淡的忧郁", tag: "melancholic mood" },
      { zh: "轻快的夏日感", tag: "summer vibe, lively" },
      { zh: "梦幻的童话感", tag: "dreamy, fairytale atmosphere" },
    ],
    style: [
      { zh: "细腻的赛璐璐上色", tag: "anime cel shading, flat colors" },
      { zh: "厚涂笔触", tag: "thick painting, painterly" },
      { zh: "水彩质感", tag: "watercolor" },
      { zh: "柔光散景", tag: "soft focus, bokeh" },
      { zh: "复古胶片色调", tag: "film grain, retro tones" },
      { zh: "电影感构图", tag: "cinematic composition" },
      { zh: "低饱和的冷色调", tag: "muted colors, cold palette" },
      { zh: "明亮的日系插画", tag: "japanese illustration, bright colors" },
    ],
    // NSFW 服装：替代上下装
    outfitNsfw: [
      { zh: "黑色蕾丝内衣", tag: "black lingerie, lace", kind: "nsfw" },
      { zh: "白色比基尼", tag: "white bikini, swimsuit", kind: "nsfw" },
      { zh: "黑色连体泳装", tag: "black one-piece swimsuit", kind: "nsfw" },
      { zh: "裹着一条浴巾", tag: "towel, bare shoulders", kind: "nsfw" },
      { zh: "半褪的衬衫", tag: "open shirt, undressing", kind: "nsfw" },
    ],
    nsfwDetail: [
      { zh: "锁骨与肩线分明", tag: "collarbone, bare shoulders" },
      { zh: "肌肤泛着水汽", tag: "wet skin, steam" },
      { zh: "黑色丝袜贴着小腿", tag: "black pantyhose" },
      { zh: "胸口微微起伏", tag: "breathing, cleavage" },
    ],
    // 角色库拉不到时的兜底
    fallbackChars: [
      { zh: "贝尔法斯特", tag: "belfast (azur lane)", series: "碧蓝航线" },
      { zh: "柴郡", tag: "cheshire (azur lane)", series: "碧蓝航线" },
      { zh: "厌战", tag: "warspite (azur lane)", series: "碧蓝航线" },
      { zh: "拉菲", tag: "laffey (azur lane)", series: "碧蓝航线" },
      { zh: "雷电将军", tag: "raiden shogun (genshin impact)", series: "原神" },
      { zh: "流萤", tag: "firefly (honkai star rail)", series: "崩坏：星穹铁道" },
      { zh: "阿米娅", tag: "amiya (arknights)", series: "明日方舟" },
      { zh: "玛修", tag: "mash kyrielight (fate)", series: "Fate/Grand Order" },
    ],
  };

  const LUCK_STATE = { mode: "sfw", last: null, chars: null, loading: false };

  const luckPick = (list) => list[Math.floor(Math.random() * list.length)];
  const luckPickMany = (list, n) => {
    const pool = [...list];
    const out = [];
    while (pool.length && out.length < n) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return out;
  };

  function luckWhereOk(item, where) {
    if (!item.where) return true;
    if (Array.isArray(item.where)) return item.where.includes(where);
    return item.where === "any" || item.where === where;
  }

  async function luckLoadChars() {
    if (LUCK_STATE.chars || LUCK_STATE.loading) return;
    LUCK_STATE.loading = true;
    try {
      const rows = await loadCharacterCatalog();
      const cleanName = (row) => {
        const zh = String(row.zh || "").trim();
        if (zh && /[\u4e00-\u9fa5]/.test(zh)) return zh;
        const canon = String(row.tag || row.canonical || "")
          .replace(/\s*\([^)]*\)/g, "")
          .replace(/_/g, " ")
          .trim();
        if (!canon || !/[a-z]/i.test(canon)) return "";
        return canon.replace(/\b[a-z]/g, (c) => c.toUpperCase());
      };
      const list = rows
        .map((row) => ({
          tag: String(row.tag || row.canonical || "").trim(),
          zh: cleanName(row),
          cjk: /[\u4e00-\u9fa5]/.test(cleanName(row)),
          series: String(row.work_zh || row.series || "").trim(),
        }))
        .filter((row) => row.tag && row.zh.length >= 2);
      LUCK_STATE.chars = list.length ? list : LUCK.fallbackChars;
    } catch {
      LUCK_STATE.chars = LUCK.fallbackChars;
    } finally {
      LUCK_STATE.loading = false;
    }
  }

  function luckPickChar() {
    const list = LUCK_STATE.chars && LUCK_STATE.chars.length ? LUCK_STATE.chars : LUCK.fallbackChars;
    if (Math.random() < 0.6) {
      const cjk = list.filter((row) => row.cjk);
      if (cjk.length) return luckPick(cjk);
    }
    return luckPick(list);
  }

  function luckDrawOnce(mode) {
    const nsfw = mode === "nsfw";
    const useChar = Math.random() < 0.5;
    const char = useChar ? luckPickChar() : null;
    const multi = !nsfw && !char && Math.random() < 0.15;

    const scene = luckPick(LUCK.scene);
    if (nsfw && scene.where !== "indoor") {
      const indoor = LUCK.scene.filter((s) => s.where === "indoor");
      return luckDrawOnceWithScene(mode, char, multi, luckPick(indoor));
    }
    return luckDrawOnceWithScene(mode, char, multi, scene);
  }

  function luckDrawOnceWithScene(mode, char, multi, scene) {
    const nsfw = mode === "nsfw";
    const where = scene.where;

    const posePool = (nsfw ? LUCK.pose.concat(LUCK.poseNsfw) : LUCK.pose)
      .filter((p) => luckWhereOk(p, where) && (multi ? p.multiOnly !== false || p.multiOnly : !p.multiOnly || true))
      .filter((p) => !multi || p.multiOnly === true || !p.multiOnly);
    const pose = luckPick(posePool.length ? posePool : LUCK.pose);

    const expressionPool = nsfw ? LUCK.expression.concat(LUCK.expressionNsfw) : LUCK.expression;
    const expression = nsfw ? luckPick(LUCK.expressionNsfw) : luckPick(expressionPool);

    // 服装：裙装 / 上下装 二选一，NSFW 用专属服装替代
    let outfitItems = [];
    if (nsfw && Math.random() < 0.75) {
      outfitItems = [luckPick(LUCK.outfitNsfw)];
      if (Math.random() < 0.6) outfitItems.push(luckPick(LUCK.nsfwDetail));
    } else if (Math.random() < 0.45) {
      outfitItems = [luckPick(LUCK.outfitDress)];
      if (Math.random() < 0.6) outfitItems.push(luckPick(LUCK.legwear));
    } else {
      outfitItems = [luckPick(LUCK.outfitTop), luckPick(LUCK.outfitBottom)];
      if (Math.random() < 0.7) outfitItems.push(luckPick(LUCK.legwear));
    }

    const accessory = Math.random() < 0.55 ? luckPick(LUCK.accessory) : null;
    const gaze = Math.random() < 0.7 ? luckPick(LUCK.gaze) : null;
    const lightPool = LUCK.lighting.filter((l) => luckWhereOk(l, where));
    const lighting = luckPick(lightPool.length ? lightPool : LUCK.lighting);
    const camera = luckPick(LUCK.camera);
    const detail = luckPick(LUCK.detail);
    const mood = Math.random() < 0.6 ? luckPick(LUCK.mood) : null;
    const style = luckPick(LUCK.style);

    const roleEntry = multi ? luckPick(LUCK.roleMulti) : luckPick(LUCK.role);
    const hair = luckPick(LUCK.hair);
    const eye = luckPick(LUCK.eye);

    let subjectZh;
    let subjectTag;
    if (char) {
      const seriesZh = char.series && !char.series.includes(char.zh) ? char.series : "";
      subjectZh = seriesZh ? `${char.zh}（${seriesZh}）` : char.zh;
      subjectTag = `${nsfw ? "1girl" : "1girl"}, solo, ${char.tag}`;
    } else if (multi) {
      subjectZh = roleEntry.zh;
      subjectTag = roleEntry.tag;
    } else {
      const isBoy = /1boy/.test(roleEntry.tag);
      subjectZh = `${hair.zh}${isBoy ? "" : eye.zh}的${roleEntry.zh}`;
      subjectTag = [roleEntry.tag, hair.tag, eye.tag].filter(Boolean).join(", ");
    }

    const outfitZh = outfitItems.map((o) => o.zh).join("、");
    const clauses = [
      `${subjectZh}在${scene.zh}${pose.zh}`,
      expression.zh,
      `穿着${outfitZh}`,
      gaze ? gaze.zh : "",
      lighting.zh,
      camera.zh,
      mood ? mood.zh : "",
    ].filter(Boolean);
    const sentence = `${clauses.join("，")}，${detail.zh}，${style.zh}`;

    const parts = [
      { label: "角色", text: subjectZh },
      { label: "动作", text: pose.zh },
      { label: "场景", text: scene.zh },
      { label: "表情", text: expression.zh, nsfw: nsfw },
      { label: "服装", text: outfitZh, nsfw: nsfw && outfitItems.some((o) => o.kind === "nsfw") },
      { label: "细节", text: [accessory ? accessory.zh : "", gaze ? gaze.zh : "", lighting.zh, camera.zh].filter(Boolean).join("、") },
      { label: "画风", text: style.zh },
    ];

    const tags = [
      subjectTag,
      pose.tag,
      scene.tag,
      expression.tag,
      ...outfitItems.map((o) => o.tag),
      accessory ? accessory.tag : "",
      gaze ? gaze.tag : "",
      lighting.tag,
      camera.tag,
      detail.tag,
      mood ? mood.tag : "",
      style.tag,
      "masterpiece, best quality, highres",
    ].filter(Boolean).join(", ");

    const enTags = [
      pose.tag, scene.tag, expression.tag,
      ...outfitItems.map((o) => o.tag),
      accessory ? accessory.tag : "",
      gaze ? gaze.tag : "",
      lighting.tag, camera.tag, detail.tag, mood ? mood.tag : "", style.tag,
    ].filter(Boolean).join(", ");

    return {
      mode,
      multi,
      char: char ? char.tag : "",
      sentence,
      tags,
      en: { subject: subjectTag, tags: enTags },
      parts,
      nsfwCount: parts.filter((p) => p.nsfw).length,
    };
  }

  function luckRender() {
    const result = LUCK_STATE.last;
    const chips = $("#luckChips");
    const sentence = $("#luckSentence");
    const box = $("#luckResult");
    if (!result || !chips) return;
    chips.innerHTML = result.parts
      .map((p) => `<span class="luck-chip${p.nsfw ? " luck-chip-nsfw" : ""}"><b>${p.label}</b>${escapeHtml(p.text)}${p.nsfw ? "<i>NSFW</i>" : ""}</span>`)
      .join("");
    sentence.textContent = result.sentence;
    box.classList.remove("hidden");
    const hint = $("#luckHint");
    if (hint) {
      hint.textContent = result.mode === "nsfw"
        ? `NSFW 抽取 · 含 ${result.nsfwCount} 条 NSFW 标签`
        : "普通抽取 · 关键词已按规则互斥";
    }
  }

  async function luckDraw() {
    await luckLoadChars();
    LUCK_STATE.last = luckDrawOnce(LUCK_STATE.mode);
    luckRender();
  }

  function luckFillPrompt() {
    const result = LUCK_STATE.last;
    if (!result) return;
    if (state.animaMode) {
      const subjectInput = $("#animaSubject");
      const tagsInput = $("#animaTags");
      if (subjectInput) {
        subjectInput.value = result.en.subject;
        subjectInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
      if (tagsInput) {
        tagsInput.value = result.en.tags;
        tagsInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
      toast("已填入标准提示词（角色 / 普通标签）");
    } else {
      const input = $("#prompt");
      input.value = [input.value.trim(), result.tags].filter(Boolean).join(", ");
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
      input.value = `请把这段描述整理成标准的 AI 绘画提示词标签，保留角色、动作、场景、表情、服装、光线、画风，不要添加原文没有的内容：${result.sentence}`;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
    }
  }

  function luckInit() {
    void luckLoadChars();
    $("#luckDraw")?.addEventListener("click", () => void luckDraw());
    $("#luckAgain")?.addEventListener("click", () => void luckDraw());
    $("#luckFill")?.addEventListener("click", luckFillPrompt);
    $("#luckToAi")?.addEventListener("click", () => void luckToAi());
    document.querySelectorAll("[data-luck-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        LUCK_STATE.mode = button.dataset.luckMode === "nsfw" ? "nsfw" : "sfw";
        document.querySelectorAll("[data-luck-mode]").forEach((node) => node.classList.toggle("active", node === button));
        if (LUCK_STATE.last) void luckDraw();
      });
    });
  }

  luckInit();'''

p = Path(r"F:\DSH WORKSPACE\lumen-flow\app\renderer\app.js")
text = p.read_text(encoding="utf-8")
start = text.index("  // ---------- 0.3.15：随机灵感抽取")
end = text.index("\n})();", start)
p.write_text(text[:start] + MODULE + "\n})();\n" + text[end + len("\n})();\n"):], encoding="utf-8")
print("module replaced")
