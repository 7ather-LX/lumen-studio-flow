/* LUMEN STYLE TUNING v1 — shared by Electron main and the renderer.
 * Keeps style-owned prompt cleanup, finish tags, LoRA ownership and rendering
 * choices in one place. Excluded 2.5D/realism presets stay on the legacy path. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.LumenStyleTuning = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const GROUPS = {
    legacyCel: [
      "anime cel shading", "two-tone shading", "crisp cel shadows", "flat colors", "flat color",
      "bold clean lineart", "clean lineart", "crisp lineart", "sharp outlines", "2d animation key visual",
      "cel shading", "flat shading", "cel-shaded", "film still", "anamorphic", "detailed background",
      "dynamic composition", "depth of field", "detailed eyes", "professional illustration",
      "clean soft lineart", "soft cel shading", "soft gradients", "detailed shading", "ambient occlusion",
      "rim light", "japanese anime key visual", "limited palette", "bright clean colors",
    ],
    soft25: [
      "2.5d", "2.5d anime", "semi-realistic anime", "3d anime figure render", "pseudo-3d shading",
      "soft global illumination", "subsurface scattering", "glossy specular skin", "glossy skin",
      "glossy soft skin", "translucent skin", "soft airbrushed shading", "thick painting",
      "painterly brushwork", "studio lighting", "cinematic bokeh", "smooth surfaces",
      "physically based rendering look", "soft-edged specular", "gentle skin sheen", "semi-matte skin",
      "smooth diffuse shading", "detailed skin", "rich skin tones", "polished illustration",
      "soft broad highlights", "cinematic lighting", "volumetric light", "dramatic shadows",
    ],
    photo: [
      "raw photograph of a real human woman", "real human woman", "real human", "photorealistic",
      "documentary photo", "35mm film", "candid photo", "natural skin texture", "visible pores",
      "realistic eyelashes", "real eyes", "individual hair strands", "realistic fabric texture",
      "woven cloth", "real interior", "neutral white balance", "unretouched photo", "cgi",
      "photographic", "photograph", "dslr photo",
    ],
    painterly: [
      "painterly", "painterly brushwork", "thick painting", "oil painting", "brush strokes", "watercolor",
      "watercolour", "light watercolor texture", "soft painterly rendering", "impasto", "canvas texture",
      "gouache", "impressionist", "brushwork",
    ],
    ink: [
      "ink wash painting", "ink-wash painting", "sumi-e", "flowing brush strokes", "negative space",
      "muted paper texture", "japanese ink", "ink wash", "traditional ink wash painting",
      "traditional chinese ink wash painting", "rice paper grain", "rice paper texture", "wet ink wash",
      "dry brush texture", "ink bleeding", "handcrafted brushwork", "expressive black ink brushstrokes",
      "mineral pigment accents", "muted indigo and ochre", "atmospheric mist",
    ],
    mono: [
      "black and white manga", "screentone", "high contrast ink", "panel composition", "monochrome",
      "screentones", "screentone shading", "greyscale", "grayscale", "bold black ink lineart", "halftone dots", "cross-hatching",
      "inked shadows", "manga illustration", "black ink on white paper", "fine lineart", "detailed ink illustration",
      "hatching", "clean contours", "delicate pen drawing", "intricate linework", "single illustration",
    ],
    chibi: [
      "chibi", "super deformed", "moe anime", "cute stylized proportions", "simple shapes", "thick outlines",
      "large head", "small body", "3 heads tall", "large expressive eyes", "minimal shading",
    ],
    woodblock: [
      "ukiyo-e", "woodblock print", "flat perspective", "wave patterns", "traditional japanese colors",
      "bold outlines", "edo period", "washi paper grain", "flat color blocks", "black key lines",
      "decorative clouds", "screenprint grain",
    ],
    retro: [
      "1990s anime", "retro cel", "vintage animation", "hand-painted background", "vintage cel animation",
      "bold saturated colors", "film grain", "muted colors", "old anime", "retro anime",
    ],
    pastel: [
      "soft pastel colors", "airy lighting", "dreamy atmosphere", "pastel palette", "soft pastel palette",
      "gentle bloom", "luminous", "low contrast", "delicate lineart", "soft bloom",
    ],
    cinematic: [
      "cinematic lighting", "dramatic shadows", "volumetric light", "cinematic bokeh", "anamorphic",
      "shallow depth of field", "cinematic composition", "atmospheric haze", "rich color grading",
      "strong rim light", "low-key lighting", "film still", "cinematic film still",
    ],
    cyber: [
      "chromatic aberration", "neon color palette", "flat vector illustration", "graphic illustration",
      "saturated cyan and magenta palette", "hard neon shadows", "wet street reflections",
    ],
  };
  const ALL_GROUPS = Object.keys(GROUPS);

  const FINISH = {
    "anima-base": [
      "anime illustration", "anime style", "anime face", "2D anime", "large anime eyes",
      "2D anime facial features", "soft cel shading", "clean lineart", "vibrant anime colors",
      "detailed anime eyes", "detailed hair", "detailed fabric", "detailed folds", "detailed background",
      "anime key visual",
    ],
    "follow-prompt": [],
    "anime-cel": [
      "anime cel shading", "two-tone shading", "crisp cel shadows", "detailed shading", "ambient occlusion",
      "rim light", "detailed eyes", "detailed hair", "detailed fabric", "detailed folds",
      "soft cinematic lighting", "japanese anime key visual", "film still", "detailed background",
      "anamorphic", "flat colors", "clean lineart", "2D animation key visual", "professional illustration",
      "dynamic composition", "depth of field",
      "anime illustration", "anime face", "2D anime", "large anime eyes", "2D anime facial features",
      "clean color fills", "limited palette", "bold clean lineart",
    ],
    "ririko-cel": [
      "ririko_cel_style", "anime illustration", "anime face", "2D anime", "large anime eyes",
      "anime cel shading", "crisp cel shading", "flat colors", "clean lineart", "crisp shadow edges",
      "bright clean colors", "clean color fills", "limited palette", "2D animation key visual",
      "polished cel-shaded anime illustration",
    ],
    "mushroom-moe": [
      "mushroom_moe_style", "moe anime", "cute stylized proportions", "soft rounded face",
      "big sparkling eyes", "soft colorful shading", "glossy highlights", "pastel palette",
      "clean anime rendering", "adorable anime illustration", "youthful adult woman", "soft cheerful lighting",
    ],
    "bilibili-cel": [
      "bilibili_flat_cel_style", "anime illustration", "anime face", "2D anime", "large anime eyes",
      "anime cel shading", "flat colors", "clean lineart", "crisp shadow edges", "bright clean colors",
      "clean color fills", "detailed fabric", "2D animation key visual", "high quality cel-shaded anime",
    ],
    "bilibili-moe": [
      "bilibili_moe_2d_style", "moe anime", "cute rounded face", "large expressive eyes", "soft colorful shading",
      "glossy highlights", "clean anime rendering", "vivid clean colors", "2D anime", "anime illustration",
      "youthful adult woman", "soft cheerful lighting",
    ],
    "manga-bw": [
      "black and white manga", "monochrome", "greyscale", "bold black ink lineart", "high contrast ink",
      "screentone", "screentone shading", "halftone dots", "cross-hatching", "inked shadows",
      "manga illustration", "single illustration", "black ink on white paper",
    ],
    "ink-wash": [
      "(traditional ink wash painting:1.35)", "(sumi-e:1.3)", "(expressive black ink brushstrokes:1.3)",
      "wet ink wash", "dry brush texture", "ink bleeding", "ink splashes", "rice paper grain",
      "mineral pigment accents", "muted indigo and ochre", "generous negative space", "atmospheric mist",
      "handcrafted brushwork", "flowing brush strokes", "negative space", "muted paper texture", "japanese ink",
      "xieyi figure painting", "loose expressive ink brushwork", "calligraphic black brush lines",
      "ink-wash shapes for clothing", "off-white rice paper background", "visible paper fiber", "minimal color wash",
    ],
    retro: [
      "1990s anime", "retro cel", "vintage animation", "hand-painted background", "bold saturated colors",
      "flat color blocks", "film grain", "born from cel animation", "bold black outlines",
      "clean lineart", "vintage anime aesthetic", "retro anime illustration",
    ],
    pastel: [
      "soft pastel colors", "airy lighting", "delicate lineart", "dreamy atmosphere", "light watercolor texture",
      "soft cel shading", "low contrast", "pastel palette", "gentle bloom", "luminous",
      "anime illustration", "soft sunlight", "pastel color harmony",
    ],
    lineart: [
      "fine lineart", "monochrome", "detailed ink illustration", "hatching", "cross-hatching",
      "clean contours", "black ink on white paper", "delicate pen drawing", "intricate linework",
      "concept art", "fine pen and ink", "white paper",
    ],
    "ukiyo-e": [
      "(ukiyo-e:1.35)", "(woodblock print:1.35)", "flat perspective", "wave patterns", "traditional japanese colors",
      "bold outlines", "flat color blocks", "visible washi paper grain", "decorative clouds",
      "black key lines", "edo period", "japanese woodblock print", "limited mineral palette",
    ],
    chibi: [
      "chibi", "super deformed", "cute", "simple shapes", "thick outlines", "pastel palette",
      "clean lineart", "flat colors", "large head", "small body", "3 heads tall", "large expressive eyes",
      "minimal shading", "chibi illustration",
    ],
    cinematic: [
      "cinematic lighting", "dramatic shadows", "volumetric light", "film still", "detailed background",
      "anamorphic", "shallow depth of field", "atmospheric haze", "rich color grading", "strong rim light",
      "realistic light", "cinematic composition", "wide dynamic range",
    ],
    illustration: [
      "Japanese illustration", "soft painterly rendering", "detailed eyes", "elegant composition", "rich colors",
      "delicate fine lineart", "clean contours", "luminous skin", "flowing hair", "ornate details",
      "soft gradients", "polished anime illustration", "detailed background", "anime illustration",
    ],
    cyberpunk: [
      "cyberpunk", "neon lights", "high contrast", "futuristic city", "chromatic aberration", "night scene",
      "anime cel shading", "flat colors", "bold clean lineart", "saturated cyan and magenta palette",
      "hard shadows", "wet street reflections", "graphic illustration", "2D animation key visual",
      "natural human skin tone", "normal skin shading", "skin retains natural color",
      "selective cyan and magenta neon signs", "neon rim light", "anime character illustration",
    ],
  };

  const LLM = {
    "follow-prompt": "自由提示词模式：只写用户要求/参考图证据里的内容，不添加任何媒介、画风、渲染或质量套话；完全由用户提示词决定画风。",
    "anima-base": "Anima 基础模式：只写人物/物件/服装/动作/镜头/场景/光线等内容标签。不要写任何媒介或画风词（anime cel shading、flat colors、bold clean lineart、2D animation key visual、film still、anamorphic、2.5D、glossy skin、photorealistic、watercolor、ink wash 等全部不要写）；让基础模型按自身原生质感出图。",
    "anime-cel": "当前锁定平面赛璐珞：允许并只使用动画赛璐珞技术词（flat colors、clean lineart、cel shading、crisp shadow edges、limited palette、2D animation key visual）；不要写 2.5D、3D、glossy skin、subsurface、photorealistic、watercolor、oil paint、ink wash、monochrome 等冲突词。内容标签写清人物、服装、动作、构图、场景与光源。",
    "ririko-cel": "当前锁定清透赛璐珞（ririko_cel_style）：明亮干净的赛璐珞平涂、清晰线稿与外轮廓、明确阴影边缘、有限色板；2D动漫大眼与干净色块。不要写 2.5D、semi-realistic anime、glossy skin、subsurface scattering、3D/CGI、照片、厚涂、水彩。不要主动添加 detailed toes 或足部特写；内容只写人物、服装、动作、镜头、场景和光线。",
    "mushroom-moe": "当前锁定柔和萌系（mushroom_moe_style）：柔和萌系圆润脸、大而明亮的眼睛、可爱比例、柔和彩色光影与干净动漫渲染；人物保持明确成年设定而呈现可爱萌系。不要写成熟凌厉长脸、写实比例、3D/CGI、照片、厚涂、2.5D油光皮肤、暗黑恐怖。内容只写人物、服装、动作、镜头、场景、光线、道具。",
    "bilibili-cel": "当前锁定B站精选赛璐珞（bilibili_flat_cel_style）：2D动漫大眼、清晰赛璐珞平涂色块、干净外轮廓、明确阴影边缘、明亮干净发色与衣褶。不要写 2.5D、semi-realistic anime、subsurface scattering、glossy skin、3D/CGI、照片、厚涂、水彩、水墨。只写内容与光源、构图。",
    "bilibili-moe": "当前锁定B站精选萌系（bilibili_moe_2d_style）：圆润可爱的2D动漫脸、大眼、柔和彩色上色、清透高光、干净动漫渲染；保持成年角色的可爱萌系表达。不要写成熟凌厉长脸、写实比例、2.5D、semi-realistic anime、subsurface scattering、3D/CGI、照片、厚涂、水彩、暗黑。只写内容与光源、构图。",
    "manga-bw": "当前锁定黑白日式漫画：必须表现黑白漫画的墨线、黑白对比、网点/排线；严禁任何彩色、色相、饱和度、彩墨、赛璐珞上色、2.5D、写实照片或水彩词，也不要写服饰的彩色词（blue/orange/vivid 等），只写服装结构与明暗。画面是单幅漫画插画，不要多分格、对话框、拟声字。可以写人物、动作、镜头、场景、光源。",
    "ink-wash": "当前锁定水墨淡彩：必须使用传统水墨语言：墨色浓淡、湿笔晕染、枯笔飞白、可见笔触、宣纸纹理、留白、雾气、矿物颜料淡彩；严禁 anime、cartoon、cel shading、flat colors、hard clean outlines、vector art、glossy、3D、photorealistic、digital airbrush、neon、塑料质感等。内容要适合水墨：写清主体、构图、空间层次、留白位置、淡彩点色，可有人物/建筑/山水。不要把它写成线稿或赛璐珞。",
    retro: "当前锁定1990年代复古赛璐珞：使用1990年代手绘动画赛璐珞语言，粗黑外轮廓、鲜明大色块、赛璐珞平涂、手绘背景、胶片颗粒与旧动画扫描质感。不要写现代2.5D、3D、glossy skin、photorealistic、soft airbrush、水彩或低饱和莫兰迪色。写内容与90年代动画镜头。",
    pastel: "当前锁定柔和粉彩：低对比、空气感、柔和粉彩色、轻水彩与细线稿，光影轻盈，无硬黑阴影、无高饱和霓虹、无赛璐珞重阴影、无2.5D/3D/写实照片；内容写明人物、服装、动作、场景、柔和光线和留白。",
    lineart: "当前锁定精细线稿：只能以黑墨线、排线、交叉排线、细密轮廓在白纸上表现；必须单色黑白、精细钢笔/墨线、无填色、无大面积黑块、无彩色、无水墨晕染、无赛璐珞平涂、无3D/照片/水彩/厚涂；内容写清机械/人物/建筑结构、线条方向、疏密、留白。",
    "ukiyo-e": "当前锁定浮世绘木版画：江户浮世绘/木版画语言、平视构图、粗黑主版线、平涂色块、和纸纹理、传统蓝/赭/朱/米色、装饰云纹与波纹；严禁现代动画赛璐珞、2.5D、3D、照片、水彩晕染、喷枪渐变、粗厚油彩。内容可有人物、和服、歌舞伎、风景、波浪、花鸟，写清平面装饰构图。",
    chibi: "当前锁定Q版：超级变形的大头小身、约2–3头身、大眼小嘴、短四肢、圆润简化轮廓、粗净线、平涂柔和色块；严禁正常成人比例、写实解剖、写实皮肤、2.5D、3D、照片、厚涂、复杂光影。内容写可爱动作、表情、服装和简化道具。",
    cinematic: "当前锁定电影光影：自然语言加电影镜头术语，强调体积光、戏剧性明暗、强轮廓光、空气雾、浅景深、宽银幕构图与电影调色，画面要有真实电影摄影质感；严禁 anime cel shading、flat colors、bold clean lineart、2D animation key visual、粗描边、扁平动画色块。内容可写人物、场景、时间、光源、镜头焦段、机位。不要自相矛盾地要求卡通平涂。",
    illustration: "当前锁定日系插画：精致日系动画插画，细腻线稿、通透光感、丰富层次、细致眼睛与发丝、柔和渐变、华丽构图与精致背景；不要2.5D厚涂塑胶皮肤、不要3D/CGI/照片、不要黑白/素描/水墨/复古颗粒、不要粗犷涂鸦。内容写清人物、服装、姿势、镜头、场景、光线与装饰元素。",
    cyberpunk: "当前锁定赛博霓虹：高饱和青蓝/品红霓虹、硬边高对比、未来都市、雨夜湿地反光、色差、平面动画/图形插画感；人物保留正常自然肤色与自然布料颜色，霓虹只作环境光/轮廓光，不要把皮肤染成整片品红或青色。严禁写实照片、3D/CGI、2.5D半写实、厚涂、水彩、柔和粉彩、低饱和。内容写清人物/机械/建筑/招牌/雨夜光线与强透视。",
  };

  function make(id, fields, legacy = false) {
    if (legacy) return { legacy: true };
    return {
      legacy: false,
      finish: FINISH[id] || [],
      stripGroups: id === "follow-prompt" ? [] : ALL_GROUPS,
      loraPolicy: id === "follow-prompt" || id === "anima-base" ? "none" : "style",
      allowPainterly: ["ink-wash", "pastel", "illustration"].includes(id),
      sampler: "er_sde",
      scheduler: "simple",
      finishFirst: false,
      postprocess: id === "manga-bw" || id === "lineart" ? "monochrome" : "",
      llm: LLM[id] || "",
      ...fields,
    };
  }

  const styles = {
    "follow-prompt": make("follow-prompt", { freeform: true }),
    "anima-base": make("anima-base", {}),
    "anime-cel": make("anime-cel", {}),
    "2.5d-thick": make("2.5d-thick", {}, true),
    "2.5d-thick-soft": make("2.5d-thick-soft", {}, true),
    painterly: make("painterly", {}, true),
    "fine-texture": make("fine-texture", {}, true),
    "real-simulation": make("real-simulation", {}, true),
    "semi-real-simulation": make("semi-real-simulation", {}, true),
    ultrareal: make("ultrareal", {}, true),
    "gal-3d": make("gal-3d", {}, true),
    "ririko-cel": make("ririko-cel", {}),
    "mushroom-moe": make("mushroom-moe", {}),
    "bilibili-cel": make("bilibili-cel", {}),
    "bilibili-25d": make("bilibili-25d", {}, true),
    "bilibili-moe": make("bilibili-moe", {}),
    "25d-lora": make("25d-lora", {}, true),
    "target-25d": make("target-25d", {}, true),
    "manga-bw": make("manga-bw", {}),
    "ink-wash": make("ink-wash", { finishFirst: true }),
    retro: make("retro", {}),
    pastel: make("pastel", {}),
    lineart: make("lineart", {}),
    "ukiyo-e": make("ukiyo-e", { finishFirst: true }),
    chibi: make("chibi", {}),
    cinematic: make("cinematic", { stripGroups: ALL_GROUPS.filter((name) => name !== "photo") }),
    illustration: make("illustration", {}),
    cyberpunk: make("cyberpunk", {}),
  };

  function tagKey(value) {
    let key = String(value == null ? "" : value).trim().toLowerCase().replace(/_/g, " ").replace(/\s+/g, " ");
    const weight = /^\(\s*(.+?)\s*(?::\s*[\d.]+)?\)$/.exec(key);
    if (weight) key = weight[1].trim();
    return key;
  }
  function splitTags(value) {
    return String(value == null ? "" : value).split(",").map((part) => part.trim()).filter(Boolean);
  }
  function uniqueTags(tags) {
    const seen = new Set(), out = [];
    for (const tag of tags) {
      const key = tagKey(tag);
      if (!key || seen.has(key)) continue;
      seen.add(key); out.push(tag);
    }
    return out;
  }
  function style(id) { return styles[String(id || "")] || { legacy: true }; }
  function blockedTags(id) {
    const tune = style(id);
    if (tune.legacy || tune.freeform) return new Set();
    const set = new Set();
    for (const group of tune.stripGroups || []) for (const tag of GROUPS[group] || []) set.add(tag);
    return set;
  }
  /** Remove technical tags that belong to other styles. Does not add the finish. */
  function stripPrompt(id, prompt) {
    const tune = style(id);
    if (tune.legacy || tune.freeform) return String(prompt || "");
    const banned = blockedTags(id);
    return splitTags(prompt).filter((tag) => !banned.has(tagKey(tag))).join(", ");
  }
  /** Canonical prompt for a style-owned preset: strip cross-style technique and add this style's finish. */
  function applyPrompt(id, prompt) {
    const tune = style(id);
    if (tune.legacy || tune.freeform) return String(prompt || "");
    const parts = splitTags(stripPrompt(id, prompt));
    const present = new Set(parts.map(tagKey));
    const added = [];
    for (const tag of tune.finish || []) {
      const key = tagKey(tag);
      if (present.has(key)) continue;
      present.add(key); added.push(tag);
    }
    return (tune.finishFirst ? [...added, ...parts] : [...parts, ...added]).join(", ");
  }
  /** Tags to add in main for prompts produced before this tuning existed (idempotent). */
  function finishTags(id) { const tune = style(id); return tune.legacy || tune.freeform ? [] : [...(tune.finish || [])]; }
  function guide(id) { const tune = style(id); return tune.legacy ? "" : String(tune.llm || ""); }
  function autoParams(id) { return style(id).autoParams || null; }

  return { version: 1, groups: GROUPS, styles, finishTags, style, blockedTags, stripPrompt, applyPrompt, guide, autoParams, tagKey, splitTags, uniqueTags };
});
