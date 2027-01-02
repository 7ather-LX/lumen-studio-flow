/*
 * Photographic realism prompt hygiene for UltraReal and real-simulation.
 *
 * UltraReal is a standalone Anima finetune trained on:
 *   [camera prefix tags] + [natural-language scene] + [era/score suffix]
 * Its direct-conversion path and the real-simulation coser path both remove
 * art-medium/2D/2.5D/3D style wrappers before generation. Semi-real and
 * fine-texture do not use this module. It also resolves clothing conflicts and
 * adds the missing natural-language face/material/proportion description.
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
  // "group/couple/duo/trio" only indicate a cast when they refer to people.
  // Otherwise "a group of old books" in a single-person scene incorrectly
  // triggers the multi-person UltraReal rewrite.
  const MULTIPLE_RE = /\b(?:[2-9]\d*\s*(?:girls?|boys?|women|men|people|characters?)|1[0-9]\d*\s*(?:girls?|boys?|women|men|people|characters?)|multiple\s+(?:girls|boys|women|men|people)|(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:adult\s+)?(?:women|girls|men|boys|people|characters?)|crowd)\b|(?:^|,\s*)(?:group|couple|duo|trio)(?=\s*(?:,|$))|\b(?:group|couple|duo|trio)\s+(?:of\s+)?(?:people|girls|women|men|boys|characters?|friends|students|adults)\b|\b(?:group|couple|duo|trio)\s+(?:photo|shot|portrait)\b/i;
  const FEMALE_MULTI_RE = /\b(?:[2-9](?:girls|women)|1[0-9](?:girls|women)|multiple (?:girls|women)|(?:two|three) (?:adult )?(?:women|girls))\b/i;
  const MALE_MULTI_RE = /\b(?:[2-9](?:boys|men)|1[0-9](?:boys|men)|multiple (?:boys|men)|(?:two|three) (?:adult )?(?:men|boys))\b/i;
  const BODY_TYPE_RE = /^(?:huge breasts|large breasts|medium breasts|small breasts|flat chest)$/i;
  const HAIR_TAG_RE = /^(?:short hair|long hair|very long hair|medium hair|blonde hair|black hair|brown hair|white hair|silver hair|blue hair|pink hair|red hair|purple hair|two-tone hair|twintails|twin braids|ponytail|hair rings|hair ornament)$/i;
  const HOSIERY_TAG_RE = /^(?:(?:white|black|red|blue|pink|grey|gray|beige|brown|nude|sheer|fishnet|lace|striped|multicolored|two-tone|see-through)\s+)*(?:thigh[-_ ]?highs?|pantyhose|stockings?|tights?|fishnets?)$/i;
  const BARE_TAGS = new Set(["barefoot", "bare feet", "bare foot", "barefooted", "no shoes"]);
  const ARM_GESTURE_RE = /^(?:arms crossed(?: over chest)?|arms folded(?: over chest)?|hugging own body|hugging herself|hugging himself|hands clasped(?: together)?(?: near chest)?|hands clasped together near chest)$/i;
  const MULTI_NUMBER_WORDS = { 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 9: "nine", 10: "ten" };
  const INFANT_RE = /\b(?:baby|babies|infant|infants|toddler|toddlers)\b|婴儿|幼儿|幼童/i;
  const NO_HUMAN_RE = /\b(?:no (?:people|person|humans?|women|men|girls|boys)|empty (?:room|beach|landscape|scene|street)|without (?:any )?(?:people|person|humans?))\b/i;
  const FULL_BODY_RE = /\b(?:full[- ]?body|fullbody|entire body|head[- ]to[- ]toe|from head to toe|whole body)\b/i;
  const FOOT_TOPIC_RE = /\b(?:feet?|toes?|soles?|barefoot|footwear|shoes?|boots?|socks?|stockings?|thigh[-_ ]?highs?|pantyhose|tights?|hosiery|legwear)\b|脚|足|裸足|鞋|袜/i;
  const NO_DEFAULT_SHOES_CONTEXT_RE = /\b(?:bed|bedroom|bath|bathroom|shower|pool|swim(?:ming)?|beach|ocean|seaside|sand|yoga|massage|spa)\b|床|卧室|浴室|浴缸|淋浴|泳池|游泳|海滩|海边|沙滩|瑜伽|按摩/i;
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
  const NATURAL_LEAD_MARKER = "A natural single-subject photograph";
  const COSPLAY_WIG_GUIDANCE = "(realistic cosplay wig worn on the head:1.25), (fine synthetic wig fibers:1.3), (visible individual matte fibers:1.25), (soft sheen on synthetic fibers:1.15), (wispy flyaway fibers:1.25), (loose stray fibers crossing the main locks:1.2), (slightly frizzy wig ends:1.15), (layered cut wig ends:1.15), (subtle variation in fiber thickness:1.1), (realistic wig hairline and part:1.1)";
  const NATURAL_HAIR_GUIDANCE = "natural human hair, fine individual hair strands, natural hairline, soft varied highlights, slight flyaways";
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

  // v0.7.12: the two photographic realism routes (UltraReal direct conversion
  // and real-simulation coser) must not pass painting/2D/2.5D/3D/cinematic
  // style wrappers into the positive prompt. These are not character or scene
  // content; they fight the photographic finetune and make named characters
  // slide back toward illustration. Semi-real keeps its legacy cleaner and
  // fine-texture is deliberately untouched.
  const PHOTO_STYLE_PHRASES = [
    "animation key visual", "physically based rendering look", "physically based rendering",
    "soft global illumination", "soft airbrushed shading", "pseudo-3d shading", "3d figure render",
    "glossy specular skin", "subsurface scattering", "ambient occlusion", "volumetric light",
    "studio lighting", "cinematic bokeh", "cinematic composition", "cinematic rendering",
    "cinematic lighting", "cinematic", "rich atmospheric depth", "atmospheric depth",
    "fine art portrait", "fine art", "film still", "detailed background",
    "shallow depth of field", "depth of field", "dynamic composition", "anamorphic",
    "symmetrical composition", "smooth surfaces", "dramatic chiaroscuro", "chiaroscuro",
    "painterly realism", "layered paint texture", "thick brushstrokes", "thick brushstroke",
    "brush strokes", "brushstrokes", "impasto painting", "impasto", "painterly",
    "clean rendering", "clean soft lineart", "clean soft", "bold clean", "sharp outlines",
    "soft gradients", "subtle gradients", "glossy skin", "glossy", "semi-realistic",
    "cel shading", "cel-shaded", "flat colors", "flat shading", "superflat",
    "oil painting", "digital painting", "watercolor", "pencil sketch", "sketch",
    "cartoon", "comic", "manga", "serafuku", "thick paint",
    "2.5d", "2d anime", "3d render", "3d", "2d", "cgi", "anime style", "anime face",
    "anime coloring", "anime eyes", "anime hair", "anime", "professional illustration",
    "illustration", "lineart", "line art",
    "detailed hair strands", "detailed eyes", "detailed hair", "detailed hands",
    "detailed fingers", "detailed skin", "detailed face", "detailed eyelashes",
    "detailed feet", "detailed foot", "detailed toes", "rim light",
  ];
  const PHOTO_STYLE_EXACT_TAGS = new Set(["soft", "delicate", "crisp", "clean", "strands"]);
  const PHOTO_STYLE_PATTERNS = [...new Set(PHOTO_STYLE_PHRASES)]
    .sort((a, b) => b.length - a.length)
    .map((phrase) => new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"));

  function stripPhotoStyleInterference(text) {
    let out = String(text || "");
    // The UltraReal suffix is appended once by the trigger normalizer. Remove
    // both the complete suffix and its orphaned "@2025" fragment here so the
    // quality-tag cleanup cannot leave a stray trigger behind.
    out = out.replace(/(^|,\s*)@2025(?:\s+score_\d+)?(?=\s*(?:,|$))/gi, "$1");
    out = out.replace(/\b(?:masterpiece|best quality|high quality|highres|absurdres|ultra detailed|very aesthetic|score_\d+|safe)\b/gi, " ");
    for (const pattern of PHOTO_STYLE_PATTERNS) out = out.replace(pattern, " ");
    const kept = pieces(out).filter((piece) => !PHOTO_STYLE_EXACT_TAGS.has(baseKey(piece)));
    return joinClean(kept)
      .replace(/\(\s*:\s*-?\d+(?:\.\d+)?\s*\)/g, "")
      .replace(/\(\s*\)/g, "")
      .replace(/,\s*,/g, ", ")
      .replace(/^\s*,|,\s*$/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  function cleanPrompt(text) {
    return stripPhotoStyleInterference(stripForeignStyleTokens(text));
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
  function naturalLead(original) {
    const ageSensitive = EXPLICIT_PETITE_RE.test(original) || usesInfantSubject(original)
      || /\b(?:child|children|kid|kids|teen|teenager|underage|little girl|little boy)\b/i.test(original)
      || (PETITE_BUILD_HINTS.some((re) => re.test(original)) && !TALL_OR_MATURE_BODY_RE.test(original));
    const subject = ageSensitive
      ? "one female character"
      : /\badult woman\b/i.test(original)
        ? "one adult woman"
        : ((/\b(?:one|1|single)\s+(?:adult\s+)?(?:woman|man|girl|boy|person|female character|male character)\b/i.exec(original) || ["one woman"])[0]);
    const actionRe = /^(?:standing|sitting|seated|lying|walking|kneeling|running|leaning|reclining|squatting|crouching|jumping|floating|swimming|dancing)\b/i;
    const subjectRe = /\b(?:one|1|single)\s+(?:adult\s+)?(?:woman|man|girl|boy|person|female character|male character)\b|\badult woman\b|\bone woman\b/i;
    let pose = "";
    for (const piece of pieces(original)) {
      if (actionRe.test(piece)) { pose = piece; break; }
      const match = subjectRe.exec(piece);
      if (!match) continue;
      const tail = piece.slice(match.index + match[0].length).replace(/^[\s,;:]+/, "");
      if (actionRe.test(tail)) { pose = tail; break; }
    }
    pose = pose.slice(0, 180).trim();
    const fullBody = FULL_BODY_RE.test(original);
    const shoeClause = fullBody && !FOOT_TOPIC_RE.test(original) && !NO_DEFAULT_SHOES_CONTEXT_RE.test(original)
      ? ", wearing simple closed-toe shoes with both feet flat on the floor"
      : "";
    return `A natural single-subject photograph of ${subject}${pose ? ` ${pose}` : ""}, alone in one continuous scene${fullBody ? ", full body, entire figure fully visible" : ""}${shoeClause}.`;
  }

  function addRealismGuidance(text) {
    const original = String(text || "");
    if (!original) return original;
    if (NO_HUMAN_RE.test(original) || !HUMAN_RE.test(original) || MULTIPLE_RE.test(original)) return original;
    if (original.includes(NATURAL_LEAD_MARKER)) return original;

    const parts = pieces(original);
    // UltraReal's model card expects camera prefix tags first, then a natural
    // language scene description, then the suffix. Keep the leading @ style
    // prefix intact and put a single-subject scene sentence ahead of the tags.
    let prefix = "";
    if (parts[0] && /^@/.test(parts[0])) prefix = parts.shift();
    const rest = joinClean(parts);
    // A style header such as "RAW photograph of a real human woman" is not a
    // scene sentence. Only skip the generated lead when the early text already
    // names a concrete action (pure natural-language prompts) so the built-in
    // realistic presets still receive a subject + pose sentence.
    const early = rest.slice(0, 320);
    const alreadyNatural = /\b(?:photograph|photo|portrait)\s+of\b/i.test(early)
      && /\b(?:standing|sitting|seated|lying|lying down|walking|kneeling|running|leaning|reclining|squatting|crouching|jumping|floating|swimming|dancing|reading|holding|looking)\b/i.test(early);
    const lead = alreadyNatural ? "" : naturalLead(rest);
    const unusualSkin = NON_NATURAL_SKIN_RE.test(rest);
    const hasGarment = pieces(rest).some((piece) => GARMENT_RE.test(piece));
    const explicitPetite = EXPLICIT_PETITE_RE.test(rest);
    const petite = explicitPetite || (PETITE_BUILD_HINTS.some((re) => re.test(rest)) && !TALL_OR_MATURE_BODY_RE.test(rest));
    const tags = ["naturally pretty face", "balanced harmonious facial features", "clear expressive eyes"];
    if (unusualSkin) tags.push("photographic detail in the requested skin material");
    else tags.push("healthy realistic skin", "fine natural skin texture", "subtle natural pores");
    if (hasGarment) tags.push("realistic fabric texture", "natural fabric folds");
    if (petite) tags.push("petite", "small frame", "short stature", "youthful facial features");
    return joinClean([prefix, lead, rest, ...tags].filter(Boolean));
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

  function requestedMultiCount(text) {
    const numeric = /\b([2-9]|1[0-9]|20)\s*(?:girls?|boys?|women|men|people)\b/i.exec(String(text || ""));
    if (numeric) return Number(numeric[1]);
    if (/\b(?:couple|duo)\b/i.test(String(text || ""))) return 2;
    if (/\btrio\b/i.test(String(text || ""))) return 3;
    return null;
  }

  function gesturePhrase(key) {
    if (/arms (?:crossed|folded)/.test(key)) return "has her arms crossed over her chest";
    if (/hugging/.test(key)) return "holds her arms wrapped around her own body";
    if (/hands clasped/.test(key)) return "has her hands clasped together near her chest";
    return `has ${key}`;
  }

  /** UltraReal-only multi-character hygiene. A tag-list prompt with two people
   * routinely gives the model contradictory body types, several arm poses without
   * a person binding, both legwear colors on every leg, and single-person foot
   * anchors ("two feet total") that are simply false for a group photo. Keep all
   * requested content, but bind conflicts between the first and second person and
   * give the finetune one explicit, anatomically consistent group description. */
  function applyMultiSubjectGuidance(text, negative) {
    const original = String(text || ""), negText = String(negative || "");
    if (!MULTIPLE_RE.test(original)) return { prompt: original, negative: negText };
    const marker = "Each person has their own separate body";
    if (original.includes(marker)) return { prompt: original, negative: negText };

    let parts = pieces(original);
    const count = requestedMultiCount(original);
    const female = FEMALE_MULTI_RE.test(original), male = MALE_MULTI_RE.test(original);
    const noun = female ? "women" : male ? "men" : "people";
    const singular = female ? "woman" : male ? "man" : "person";
    const additions = [], negativeAnchors = [];
    const replaceAlternative = (piece) => {
      const key = baseKey(piece);
      if (key === "eyes closed or looking down") return "looking down";
      if (key === "knees drawn up or legs bent inward") return "knees drawn up";
      return piece;
    };
    parts = parts.map(replaceAlternative);

    const leftBound = /\b(?:woman|girl|person|character) on the left\b/i.test(original);
    const rightBound = /\b(?:woman|girl|person|character) on the right\b/i.test(original);
    const leftHairBound = leftBound && /\b(?:hair|twintails?|braids?)\b/i.test(original);
    const rightHairBound = rightBound && /\b(?:hair|twintails?|braids?)\b/i.test(original);
    const leftLegwearBound = leftBound && /\b(?:barefoot|bare feet|thigh[-_ ]?highs?|pantyhose|stockings?|tights?|fishnets?)\b/i.test(original);
    const rightLegwearBound = rightBound && /\b(?:barefoot|bare feet|thigh[-_ ]?highs?|pantyhose|stockings?|tights?|fishnets?)\b/i.test(original);
    const explicitlyBound = leftBound && rightBound;

    // Two clearly different body types in one unbound tag list are almost always
    // meant for the two different people, not for one impossible torso.
    const bodyTags = [...new Set(parts.map((piece) => baseKey(piece)).filter((key) => BODY_TYPE_RE.test(key)))];
    if (count === 2 && bodyTags.length >= 2) {
      const flat = bodyTags.includes("flat chest") ? "flat chest" : bodyTags[bodyTags.length - 1];
      const other = bodyTags.find((key) => key !== flat) || bodyTags[0];
      parts = parts.filter((piece) => !BODY_TYPE_RE.test(baseKey(piece)));
      additions.push(`The first ${singular} has ${other}, and the second ${singular} has ${flat}; each body type belongs to only one ${singular}.`);
    }

    // Multiple mutually exclusive arm actions became extra/fused arms in practice.
    // Bind at most one gesture to each of the two people instead of piling all of
    // them onto every body.
    const gestures = [];
    for (const piece of parts) {
      const key = baseKey(piece);
      if (ARM_GESTURE_RE.test(key) && !gestures.includes(key)) gestures.push(key);
    }
    if (count === 2 && gestures.length >= 2) {
      const firstGesture = gestures[0], secondGesture = gestures[gestures.length - 1];
      parts = parts.filter((piece) => !ARM_GESTURE_RE.test(baseKey(piece)));
      additions.push(`The first ${singular} ${gesturePhrase(firstGesture)}, and the second ${singular} ${gesturePhrase(secondGesture)}; each ${singular} has only one pair of arms and two hands.`);
    }

    // If both left/right people already have prose hair descriptions, the loose
    // global hair tags are the conflicting leftovers (especially short + long,
    // blonde + white + two-tone). Drop the ambiguous global copies and keep the
    // explicitly bound descriptions.
    if (count === 2 && leftHairBound && rightHairBound) {
      parts = parts.filter((piece) => !HAIR_TAG_RE.test(baseKey(piece)));
    }

    // Keep one specific person's legwear per body. Natural-language left/right
    // bindings are respected and left untouched; pure tag lists are made explicit.
    let anyBare = /\bbarefoot(?:ed)?\b|\bbare\s+(?:feet|foot|toes?)\b/i.test(original);
    const balancedLegwear = count === 2 && !(explicitlyBound && leftLegwearBound && rightLegwearBound);
    if (balancedLegwear && !explicitlyBound) {
      const barePieces = parts.filter((piece) => BARE_TAGS.has(baseKey(piece)));
      const hosiery = [...new Set(parts.map((piece) => baseKey(piece)).filter((key) => HOSIERY_TAG_RE.test(key)))];
      if (barePieces.length && hosiery.length === 1) {
        parts = parts.filter((piece) => !BARE_TAGS.has(baseKey(piece)) && baseKey(piece) !== hosiery[0]);
        additions.push(`The first ${singular} is barefoot with two bare feet and natural toes; the second ${singular} wears ${hosiery[0]} on both legs and feet. Do not put hosiery on the first ${singular}.`);
      } else if (!barePieces.length && hosiery.length === 2) {
        parts = parts.filter((piece) => baseKey(piece) !== hosiery[0] && baseKey(piece) !== hosiery[1]);
        additions.push(`The first ${singular} wears ${hosiery[0]} on both legs and feet; the second ${singular} wears ${hosiery[1]} on both legs and feet. Each ${singular} wears only her assigned legwear.`);
        negativeAnchors.push("(both legwear styles on one woman:1.35)", "(mismatched stockings on one body:1.35)");
      }
    }
    const anyHosiery = /\b(?:white|black|red|blue|pink|grey|gray|beige|brown|nude|sheer|fishnet|lace|striped|multicolored|two-tone|see-through)?\s*(?:thigh[-_ ]?highs?|pantyhose|stockings?|tights?|fishnets?)\b/i.test(original);
    anyBare = /\bbarefoot(?:ed)?\b|\bbare\s+(?:feet|foot|toes?)\b/i.test(original);

    const sentences = [];
    if (count) sentences.push(`This is a single photograph of exactly ${MULTI_NUMBER_WORDS[count] || count} separate ${noun}.`);
    else sentences.push("This is a single photograph of multiple separate people.");
    if (count) {
      const total = count * 2;
      sentences.push(`${marker}, with one head, two arms, two hands, two legs, and two feet. There are ${MULTI_NUMBER_WORDS[total] || total} arms, hands, legs, and feet in total.`);
    } else {
      sentences.push(`${marker}, with one head, two arms, two hands, two legs, and two feet.`);
    }
    sentences.push("Each person's face, hair, clothing, hosiery and limbs stay attached to that same person; do not merge, duplicate, or swap body parts.");
    if (anyBare || anyHosiery) {
      if (count) {
        const totalFeet = count * 2;
        sentences.push(`Each ${singular} has two feet and five toes per foot; there are ${MULTI_NUMBER_WORDS[totalFeet] || totalFeet} feet in total.`);
      }
      if (anyBare && anyHosiery) {
        sentences.push(`The barefoot ${singular} has two bare feet with visible natural toes; the other ${singular} wears hosiery on both legs and feet with five hosiery-covered toes on each foot. Do not put hosiery on the barefoot ${singular}, and do not leave the hosiery-wearing ${singular} barefoot.`);
      } else if (anyHosiery) {
        sentences.push(`Each ${singular} wears her assigned hosiery on both legs and feet; the fabric fully encloses the toes.`);
      }
    }
    sentences.push(`Each ${singular} has a naturally pretty face, balanced harmonious facial features, clear expressive eyes, and healthy realistic skin.`);

    negativeAnchors.push(
      "(extra person:1.35)", "(additional person:1.35)", "(duplicate person:1.3)", "(cloned person:1.3)",
      "(extra head:1.35)", "(extra arm:1.35)", "(extra hand:1.35)", "(extra leg:1.35)", "(extra foot:1.35)",
      "(extra toes:1.35)", "(missing limb:1.3)", "(missing hand:1.3)", "(missing foot:1.3)",
      "(fused bodies:1.4)", "(merged bodies:1.4)", "(conjoined bodies:1.35)", "(shared limbs:1.35)",
      "(overlapping torsos:1.25)", "(polydactyly:1.3)", "(fused toes:1.35)", "(missing toes:1.35)"
    );
    if (anyBare && anyHosiery) {
      negativeAnchors.push(
        "(hosiery on the barefoot woman:1.35)", "(stockings on the barefoot woman:1.35)",
        "(bare feet on the stockinged woman:1.3)", "(both women wearing stockings:1.2)",
        "(mismatched stockings on the same woman:1.3)"
      );
    }
    const cleaned = joinClean(parts);
    return {
      prompt: joinClean([cleaned, ...additions, ...sentences]),
      negative: joinClean([...negativeAnchors, negText]),
    };
  }

  // Append at the main-process tail (after all anchors/defaults) so the hair
  // material description is not diluted by later foot/hand/style tags. Renderer
  // previews intentionally do not call this; the final generation always does.
  function addHairGuidance(text) {
    const original = String(text || "");
    if (!original || NO_HUMAN_RE.test(original) || BALD_RE.test(original) || !HUMAN_RE.test(original)) return original;
    const wantsWig = /\b(?:cosplay wig|synthetic wig|wig)\b|假发/i.test(original);
    const guidance = wantsWig ? COSPLAY_WIG_GUIDANCE : NATURAL_HAIR_GUIDANCE;
    if (original.includes(guidance)) return original;
    return `${original}, ${guidance}`;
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
    applyMultiSubjectGuidance,
    addHairGuidance,
    addLightingGuidance,
    sanitizeNegative,
    usesNeutralSubject,
    usesInfantSubject,
  };
});
