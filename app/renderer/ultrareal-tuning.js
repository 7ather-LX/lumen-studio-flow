/*
 * UltraReal-only prompt hygiene.
 *
 * UltraReal is a standalone Anima finetune trained on:
 *   [camera prefix tags] + [natural-language scene] + [era/score suffix]
 * It must keep its own generation path. This module only removes conflicting
 * material borrowed from other presets, turns direct clothing/nudity conflicts
 * into the requested clothing, and adds the missing natural-language
 * face/material/proportion description. It is not a shared style pipeline.
 */
(function attachUltrarealTuning(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LumenUltrarealTuning = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createUltrarealTuning() {
  // Artist/LoRA triggers owned by Fine Texture must never reach UltraReal.
  // The camera triggers beginning with @dslr_photo belong to UltraReal itself.
  const FOREIGN_STYLE_TOKENS = new Set([
    "@anifr", "@semi2realisti", "@skintexturev1", "@skintexturev1_40", "fine-texture",
  ]);

  // These phrases come from Fine Texture's anti-photo negative and directly
  // fight UltraReal's target (a believable realistic face and real skin). They are
  // exact full-tag matches, so unrelated user content is left untouched.
  const ANTI_REAL_NEGATIVE = new Set([
    "real person", "realistic human", "realistic face", "realistic lips",
    "realistic nose", "normal human skin", "real skin texture", "human skin",
  ]);

  const GARMENT_RE = /(?:^|\b)(?:shirt|blouse|dress|skirt|trousers?|pants|jeans|shorts|swimsuit|bikini|swimwear|leotard|bodysuit|uniform|jacket|coat|sweater|cardigan|hoodie|vest|waistcoat|robe|kimono|yukata|armor|gown|lingerie|underwear|bra|panties|stockings?|thigh[-_ ]?highs?|pantyhose|tights|leggings|socks|gloves|apron|cloak|cape|scarf|jumpsuit|overalls|long sleeves?|short sleeves?|sleeveless)(?:\b|$)/i;
  const HUMAN_RE = /\b(?:woman|women|man|men|girl|girls|boy|boys|person|people|female|male|adult|subject|character|portrait|selfie|cosplay|baby|babies|infant|infants|toddler|toddlers|child|children|kid|kids)\b|\([^()]+\)/i;
  const MULTIPLE_RE = /\b(?:2girls|2boys|3girls|3boys|multiple (?:girls|boys|women|men|people)|two (?:women|girls|men|boys|people)|three (?:women|girls|men|boys|people)|crowd|group|couple|duo|trio)\b/i;
  const INFANT_RE = /\b(?:baby|babies|infant|infants|toddler|toddlers)\b|婴儿|幼儿|幼童/i;
  const NO_HUMAN_RE = /\b(?:no (?:people|person|humans?|women|men|girls|boys)|empty (?:room|beach|landscape|scene|street)|without (?:any )?(?:people|person|humans?))\b/i;
  const FULL_BODY_RE = /\b(?:full[- ]?body|fullbody|entire body|head[- ]to[- ]toe|from head to toe|whole body)\b/i;
  const NON_NATURAL_SKIN_RE = /\b(?:jelly[- ]?like skin|slime skin|plastic skin|doll skin|porcelain skin|latex skin|rubber skin|metallic skin|glowing skin)\b/i;
  const BALD_RE = /\b(?:bald|baldness|shaved head|no hair|hairless head)\b/i;
  // UltraReal's finetune tends to adultify every full-body subject. Never apply
  // that bias globally. Preserve an explicitly requested petite build, or the
  // canonical build of the small-framed Blue Archive characters reported by
  // users, while leaving other characters and explicit tall/mature builds alone.
  const PETITE_BUILD_HINTS = [
    /\b(?:takanashi hoshino|hoshino|mari)\s*\(blue archive\)/i,
    /\bhoshino\s*\(swimsuit\)\s*\(blue archive\)/i,
    /伊落玛丽|小鸟游星野/,
  ];
  const EXPLICIT_PETITE_RE = /\b(?:petite|small body|small frame|short stature|short height|small stature|loli|childlike body)\b|娇小|萝莉|小个子|矮小/i;
  const TALL_OR_MATURE_BODY_RE = /\b(?:tall|tall woman|adult woman|adult female|mature woman|mature female|older woman|leggy|long legs|mature body|curvy|hourglass|muscular|amazon|milf|large breasts|huge breasts)\b|高挑|长腿|大胸|丰满|成女|成熟女性/i;
  const NEUTRAL_AGE_OR_BUILD_RE = /\b(?:loli|petite|small body|small frame|short stature|short height|small stature|childlike|baby|babies|infant|infants|toddler|toddlers|child|children|kid|kids|little girl|little boy|teen|teenager|underage|adult woman|adult female|mature woman|mature female|older woman|elderly|milf|tall|tall woman|leggy|long legs|curvy|hourglass|muscular|amazon|large breasts|huge breasts)\b|娇小|萝莉|小个子|矮小|成女|成熟女性|高挑|长腿|大胸|丰满|婴儿|幼儿|幼童|儿童|少女/i;
  const REALISM_MARKER = "natural candid photograph of the requested";
  const FULLBODY_MARKER = "naturally pretty face";
  const HAIR_GUIDANCE = "(realistic cosplay wig worn on the head:1.25), (fine synthetic wig fibers:1.3), (visible individual matte fibers:1.25), (soft sheen on synthetic fibers:1.15), (wispy flyaway fibers:1.25), (loose stray fibers crossing the main locks:1.2), (slightly frizzy wig ends:1.15), (layered cut wig ends:1.15), (subtle variation in fiber thickness:1.1), (realistic wig hairline and part:1.1)";
  const DAYLIGHT_GUIDANCE = "Natural physically plausible daylight with one consistent sun direction, grounded contact shadows and cast shadows aligned to that direction, soft sky and ground bounce light in shaded areas, balanced exposure with unclipped highlights and readable shadow detail, natural color.";
  const LOWLIGHT_GUIDANCE = "Natural physically plausible lighting with one consistent light direction, grounded contact shadows and cast shadows aligned to that source, soft ambient bounce light in shaded skin and hair, balanced exposure with unclipped highlights and readable shadow detail, natural color.";

  function pieces(text) {
    return String(text || "")
      .split(",")
      .map((piece) => piece.trim())
      .filter(Boolean);
  }

  function normalized(piece) {
    return String(piece || "").toLowerCase().replace(/\s+/g, " ").trim();
  }

  function baseKey(piece) {
    return normalized(piece)
      .replace(/^\(+/, "").replace(/\)+$/, "")
      .replace(/:\s*-?\d+(?:\.\d+)?$/, "")
      .trim();
  }

  function joinClean(list) {
    return list.join(", ").replace(/,\s*,/g, ", ").replace(/^,\s*|,\s*$/g, "").replace(/\s{2,}/g, " ").trim();
  }

  function stripForeignStyleTokens(text) {
    return joinClean(pieces(text).filter((piece) => !FOREIGN_STYLE_TOKENS.has(normalized(piece))));
  }

  function cleanPrompt(text) {
    return stripForeignStyleTokens(text);
  }

  // Keep the subject word neutral when the user specifies age/build. "1girl"
  // must not silently become "one woman" (adult) for a loli/child/baby request,
  // and it must not become "one baby" for a loli request. The user's own age/
  // build tags remain the authority; only the generic count word is neutral.
  function usesNeutralSubject(text) {
    const value = String(text || "");
    return NEUTRAL_AGE_OR_BUILD_RE.test(value) || PETITE_BUILD_HINTS.some((re) => re.test(value));
  }

  function usesInfantSubject(text) {
    return INFANT_RE.test(String(text || ""));
  }

  // The finetune's model card asks for a natural-language core description.
  // Keep it non-ethnic and non-age-specific, and do not fight an explicitly
  // requested unusual skin material (jelly/metal/latex) or a child/group scene.
  function addRealismGuidance(text) {
    const original = String(text || "");
    const lower = original.toLowerCase();
    if (lower.includes(REALISM_MARKER)) return original;
    if (lower.includes(FULLBODY_MARKER)) return original;
    if (NO_HUMAN_RE.test(original) || !HUMAN_RE.test(original) || MULTIPLE_RE.test(original)) return original;

    const unusualSkin = NON_NATURAL_SKIN_RE.test(original);
    const fullBody = FULL_BODY_RE.test(original);
    const hasGarment = pieces(original).some((piece) => GARMENT_RE.test(piece));
    const explicitPetite = EXPLICIT_PETITE_RE.test(original);
    const petite = explicitPetite || (PETITE_BUILD_HINTS.some((re) => re.test(original)) && !TALL_OR_MATURE_BODY_RE.test(original));
    const buildTags = petite ? ["petite", "small frame", "short stature", "youthful facial features"] : [];

    // Full-body prompts are especially sensitive to paragraph-length
    // "proportion" prose on Anima: wording such as "head-to-body ratio" or
    // "torso-to-leg proportions" can be read as a character reference sheet and
    // split the figure into two panels. Use compact material tags for the
    // full-body case; reserve the model-card-style natural-language paragraph
    // for medium/close framing, where it cannot trigger a layout chart.
    if (fullBody) {
      const tags = ["naturally pretty face", "balanced harmonious facial features", "clear expressive eyes"];
      if (unusualSkin) tags.push("photographic detail in the requested skin material");
      else tags.push("healthy realistic skin", "fine natural skin texture", "subtle natural pores");
      if (hasGarment) tags.push("realistic fabric texture", "natural fabric folds");
      if (buildTags.length) tags.push(...buildTags);
      return `${joinClean(pieces(original))}, ${tags.join(", ")}`;
    }

    const solo = /\b(?:one|single|1)\s+(?:adult\s+)?(?:woman|man|girl|boy|person|female|male)\b|\b(?:alone|solo female|single person|only one woman)\b/i.test(original);
    const subject = "requested subject";
    const facial = unusualSkin
      ? "naturally pretty face, balanced harmonious facial features, clear expressive eyes, and photographic detail in the explicitly requested skin material"
      : "naturally pretty face, balanced harmonious facial features, clear expressive eyes, and healthy realistic skin with fine natural texture and subtle pores";
    const sentences = [
      `A natural candid photograph of the ${subject}${solo ? ", alone in one continuous scene" : ""}, with ${facial}.`,
    ];
    if (solo) sentences.push("This is a single-subject portrait with one person in frame.");
    if (hasGarment) {
      sentences.push("The clothing keeps its requested design and color, with realistic woven fabric, seams, and natural folds.");
    }
    if (buildTags.length) sentences.push("The subject keeps a petite, small-framed, youthful appearance.");
    sentences.push("Authentic candid photography, natural light, lifelike textures.");
    const clean = joinClean(pieces(original));
    return `${clean}, ${sentences.join(" ")}`.replace(/,\s*,/g, ", ").trim();
  }

  function sanitizeNegative(text) {
    const seen = new Set();
    const kept = [];
    for (const piece of pieces(text)) {
      const key = normalized(piece);
      const base = baseKey(piece);
      if (FOREIGN_STYLE_TOKENS.has(key) || FOREIGN_STYLE_TOKENS.has(base)) continue;
      if (ANTI_REAL_NEGATIVE.has(base)) continue;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      kept.push(piece);
    }
    return joinClean(kept);
  }

  // Append at the main-process tail (after all anchors/defaults) so the hair
  // material description is not diluted by later foot/hand/style tags. Renderer
  // previews intentionally do not call this; the final generation always does.
  function addHairGuidance(text) {
    const original = String(text || "");
    if (!original || NO_HUMAN_RE.test(original) || BALD_RE.test(original) || !HUMAN_RE.test(original) || /fine synthetic wig fibers/i.test(original)) return original;
    return `${original}, ${HAIR_GUIDANCE}`;
  }

  // Match the user's scene instead of forcing studio/daylight everywhere:
  // 3D/CGI images often show flat fill, clipped highlights, or detached shadows.
  // This only adds a physically coherent light description; it does not change
  // the requested time of day, location, or color palette.
  function addLightingGuidance(text) {
    const original = String(text || "");
    if (!original || /physically plausible (?:daylight|lighting)/i.test(original)) return original;
    const lowLight = /\b(?:night|nighttime|moonlight|dim lighting|low[- ]key|bedroom|indoor|candlelight|candle|lamp|neon)\b|夜景|夜晚|月光|室内|卧室|昏暗/i.test(original);
    return `${original}, ${lowLight ? LOWLIGHT_GUIDANCE : DAYLIGHT_GUIDANCE}`;
  }

  return {
    cleanPrompt,
    stripForeignStyleTokens,
    addRealismGuidance,
    addHairGuidance,
    addLightingGuidance,
    sanitizeNegative,
    usesNeutralSubject,
    usesInfantSubject,
  };
});
