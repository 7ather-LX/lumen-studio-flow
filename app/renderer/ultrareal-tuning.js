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
  // fight UltraReal's target (a believable adult face and real skin). They are
  // exact full-tag matches, so unrelated user content is left untouched.
  const ANTI_REAL_NEGATIVE = new Set([
    "real person", "realistic human", "realistic face", "realistic lips", "lipstick",
    "realistic nose", "nostrils", "sharp nose", "western face", "mature face",
    "heavy makeup", "sharp jaw", "normal human skin", "real skin texture", "human skin",
  ]);

  const GARMENT_RE = /(?:^|\b)(?:shirt|blouse|dress|skirt|trousers?|pants|jeans|shorts|swimsuit|bikini|swimwear|leotard|bodysuit|uniform|jacket|coat|sweater|cardigan|hoodie|vest|waistcoat|robe|kimono|yukata|armor|gown|lingerie|underwear|bra|panties|stockings?|thigh[-_ ]?highs?|pantyhose|tights|leggings|socks|gloves|apron|cloak|cape|scarf|jumpsuit|overalls|long sleeves?|short sleeves?|sleeveless)(?:\b|$)/i;
  const NUDITY_RE = /(?:^|\b)(?:naked body|naked woman|naked girl|naked man|fully naked|nude|topless|bottomless|clothingless|clothesless|undressed|without clothes|no clothes)(?:\b|$)/i;
  const HUMAN_RE = /\b(?:woman|women|man|men|girl|girls|boy|boys|person|people|female|male|adult|subject|character|portrait|selfie|cosplay)\b|\([^()]+\)/i;
  const MULTIPLE_RE = /\b(?:2girls|2boys|3girls|3boys|multiple (?:girls|boys|women|men|people)|two (?:women|girls|men|boys|people)|three (?:women|girls|men|boys|people)|crowd|group|couple|duo|trio)\b/i;
  const CHILD_RE = /\b(?:child|children|kid|kids|little girl|little boy|teen|teenager|underage)\b/i;
  const NO_HUMAN_RE = /\b(?:no (?:people|person|humans?|women|men|girls|boys)|empty (?:room|beach|landscape|scene|street)|without (?:any )?(?:people|person|humans?))\b/i;
  const FULL_BODY_RE = /\b(?:full[- ]?body|fullbody|entire body|head[- ]to[- ]toe|from head to toe|whole body)\b/i;
  const NON_NATURAL_SKIN_RE = /\b(?:jelly[- ]?like skin|slime skin|plastic skin|doll skin|porcelain skin|latex skin|rubber skin|metallic skin|glowing skin)\b/i;
  const BALD_RE = /\b(?:bald|baldness|shaved head|no hair|hairless head)\b/i;
  const MULTI_FABRIC_RE = /\b(?:none|no clothes|nude|naked|topless|bottomless|clothingless|clothesless|sleeveless)\b/i;
  const REALISM_MARKER = "natural candid photograph of the requested";
  const FULLBODY_MARKER = "natural balanced facial harmony";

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

  // If the prompt asks for an outfit and also contains a copied "naked body /
  // nude" tag, "long sleeves + naked body" is a direct contradiction. Keep the
  // requested clothing rather than letting the model erase the outfit.
  function resolveClothingConflict(text) {
    const list = pieces(text);
    const hasGarment = list.some((piece) => GARMENT_RE.test(piece) && !MULTI_FABRIC_RE.test(piece));
    if (!hasGarment) return joinClean(list);
    return joinClean(list.filter((piece) => !NUDITY_RE.test(piece)));
  }

  function cleanPrompt(text) {
    return resolveClothingConflict(stripForeignStyleTokens(text));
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

    const child = CHILD_RE.test(original);
    const unusualSkin = NON_NATURAL_SKIN_RE.test(original);
    const fullBody = !child && FULL_BODY_RE.test(original);
    const hasGarment = pieces(original).some((piece) => GARMENT_RE.test(piece) && !MULTI_FABRIC_RE.test(piece));

    // Full-body prompts are especially sensitive to paragraph-length
    // "proportion" prose on Anima: wording such as "head-to-body ratio" or
    // "torso-to-leg proportions" can be read as a character reference sheet and
    // split the figure into two panels. Use compact material tags for the
    // full-body case; reserve the model-card-style natural-language paragraph
    // for medium/close framing, where it cannot trigger a layout chart.
    if (fullBody) {
      const tags = ["natural balanced facial harmony", "clear expressive eyes"];
      if (unusualSkin) tags.push("photographic detail in the requested skin material");
      else tags.push("healthy realistic skin", "fine natural skin texture", "subtle natural pores");
      if (!BALD_RE.test(original)) tags.push("individual soft hair strands", "fine flyaway hairs", "gentle natural hair sheen");
      if (hasGarment) tags.push("requested clothing colors preserved", "realistic woven fabric texture", "natural fabric folds");
      tags.push("naturally balanced adult figure", "long graceful legs");
      return `${joinClean(pieces(original))}, ${tags.join(", ")}`;
    }

    const solo = !child && /\b(?:one|single|1)\s+(?:adult\s+)?(?:woman|man|girl|boy|person|female|male)\b|\b(?:alone|solo female|single person|only one woman)\b/i.test(original);
    const subject = child ? "requested subject" : "requested adult subject";
    const facial = child
      ? "balanced natural facial features and clear expressive eyes"
      : unusualSkin
      ? "balanced harmonious facial features, clear expressive eyes, and photographic detail in the explicitly requested skin material"
      : "balanced harmonious facial features, clear expressive eyes, and healthy realistic skin with fine natural texture and subtle pores";
    const sentences = [
      `A natural candid photograph of the ${subject}${solo ? ", alone in one continuous scene" : ""}, with ${facial}.`,
    ];
    if (solo) sentences.push("This is a single-subject portrait with one person in frame.");
    if (!BALD_RE.test(original)) {
      sentences.push("The hair is rendered as individual soft strands with natural density, fine flyaway wisps, and a gentle non-plastic sheen.");
    }
    if (hasGarment) {
      sentences.push("The clothing keeps its requested design, color, and coverage, with realistic woven fabric, seams, and natural folds.");
    }
    sentences.push("Authentic candid photography, natural light, lifelike textures.");
    const clean = joinClean(pieces(original));
    return `${clean}, ${sentences.join(" ")}`.replace(/,\s*,/g, ", ").trim();
  }

  function sanitizeNegative(text, positive = "") {
    const positiveText = String(positive || "");
    const keepClothing = pieces(positiveText).some((piece) => GARMENT_RE.test(piece) && !MULTI_FABRIC_RE.test(piece));
    const seen = new Set();
    const kept = [];
    for (const piece of pieces(text)) {
      const key = normalized(piece);
      const base = baseKey(piece);
      if (FOREIGN_STYLE_TOKENS.has(key) || FOREIGN_STYLE_TOKENS.has(base)) continue;
      if (ANTI_REAL_NEGATIVE.has(base)) continue;
      if (keepClothing && base === "full clothing") continue;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      kept.push(piece);
    }
    return joinClean(kept);
  }

  return {
    cleanPrompt,
    stripForeignStyleTokens,
    resolveClothingConflict,
    addRealismGuidance,
    sanitizeNegative,
  };
});
