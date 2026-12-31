/* Lumen multi-character prompt helpers.
 * Community prompt guidance for Anima:
 * - exact count tag (2girls / 3girls ...), no generic "multiple girls" when count is known
 * - one natural-language anchor per character: position + explicit name + key features
 * - features joined with "and"; no she/he/her pronouns in multi-character anchors
 * - fewer details when the cast is larger
 * Pure helpers only: matching the character catalog stays in app.js.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.LumenMultiCharacter = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const MAX_CHARACTERS = 6;
  const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
    "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty", "twenty-one"];
  const ORDINAL_POSITIONS = ["", "second", "third", "fourth", "fifth", "sixth"];
  const EN_ONES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  const EN_TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const EN_NUMBER_TOKEN = "(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty(?:[\\s-](?:one|two|three|four|five|six|seven|eight|nine))?|thirty(?:[\\s-](?:one|two|three|four|five|six|seven|eight|nine))?|forty(?:[\\s-](?:one|two|three|four|five|six|seven|eight|nine))?|fifty(?:[\\s-](?:one|two|three|four|five|six|seven|eight|nine))?|sixty(?:[\\s-](?:one|two|three|four|five|six|seven|eight|nine))?|seventy(?:[\\s-](?:one|two|three|four|five|six|seven|eight|nine))?|eighty(?:[\\s-](?:one|two|three|four|five|six|seven|eight|nine))?|ninety(?:[\\s-](?:one|two|three|four|five|six|seven|eight|nine))?)";
  const CN_DIGITS = { "零": 0, "〇": 0, "一": 1, "二": 2, "两": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9 };
  const COUNT_TAG_RE = /^(?:solo|1girl|1boy|[2-9]\d*(?:girls?|boys?)|multiple (?:girls|boys)|group|crowd)$/i;

  function wordNumber(n) { return WORDS[n] || String(n); }
  function cleanName(value) {
    return String(value || "").replace(/[,;|]+/g, " ").replace(/\s+/g, " ").trim();
  }
  function cleanFeature(value) {
    return String(value || "").replace(/[,;]+/g, " ").replace(/\s+/g, " ").trim();
  }
  function parseEnglishNumber(token) {
    const t = String(token || "").toLowerCase().trim().replace(/-/g, " ");
    if (EN_ONES[t]) return EN_ONES[t];
    const parts = t.split(/\s+/);
    if (parts.length === 2 && EN_TENS[parts[0]] && EN_ONES[parts[1]] && EN_ONES[parts[1]] < 10) {
      return EN_TENS[parts[0]] + EN_ONES[parts[1]];
    }
    return null;
  }
  function parseChineseNumber(token) {
    const text = String(token || "").trim();
    if (!text) return null;
    if (/^\d+$/.test(text)) return Number(text);
    let section = 0, number = 0, seen = false;
    for (const ch of text) {
      if (Object.prototype.hasOwnProperty.call(CN_DIGITS, ch)) {
        number = CN_DIGITS[ch];
        seen = true;
      } else if (ch === "十") {
        section += (number || 1) * 10;
        number = 0;
        seen = true;
      } else if (ch === "百") {
        section += (number || 1) * 100;
        number = 0;
        seen = true;
      } else {
        return null;
      }
    }
    return seen ? section + number : null;
  }

  /** Parse an explicitly requested character count from natural language or a count tag. */
  function parseCharacterCount(text) {
    const raw = String(text || "");
    if (!raw.trim()) return null;
    const found = [];
    const add = (token) => {
      const n = parseChineseNumber(token);
      if (Number.isFinite(n) && n > 0) found.push(n);
    };
    // 6girls / 2boys / 12girls
    for (const m of raw.matchAll(/\b([2-9]|[1-9]\d+)\s*(?:girls?|boys?)\b/gi)) add(m[1]);
    // six characters / two separate girls / 6 people
    const enNoun = new RegExp(`\\b(${EN_NUMBER_TOKEN}|\\d+)\\s+(?:(?:distinct|different|separate|female|male|anime|adult|cute|chibi)\\s+){0,3}(?:girls?|boys?|characters?|people|persons?|figures?|women|men)\\b`, "gi");
    for (const m of raw.matchAll(enNoun)) {
      const n = /^\d+$/.test(m[1]) ? Number(m[1]) : parseEnglishNumber(m[1]);
      if (Number.isFinite(n) && n > 0) found.push(n);
    }
    // Chinese: 六个角色 / 六个人 / 六位少女 / 六人同框 / 六个人物
    const cn = /(\d+|[零〇一二两三四五六七八九十百]+)\s*(?:(?:个|位|名)\s*(?:不同的?|各自不同的?)?\s*(?:Q版|q版|chibi)?\s*(?:角色|人物|女孩|少女|女生|男生|男孩|男孩子)|(?:个|位|名)?\s*(?:人|角色|人物|女孩|少女|女生|男生|男孩|男孩子))/g;
    for (const m of raw.matchAll(cn)) add(m[1]);
    return found.length ? Math.max(...found) : null;
  }

  function exactCountTagCount(text) {
    const vals = [];
    for (const m of String(text || "").matchAll(/\b([2-9]\d*)\s*(?:girls?|boys?)\b/gi)) vals.push(Number(m[1]));
    return vals.length ? Math.max(...vals) : null;
  }

  function lineupRequested(text) {
    return /排成一排|排一排|站成一排|并排|一字排开|排成一行|同框|合影|大合照|站在一起|一起站|站一排|同屏|lineup|line-up|side by side|in (?:a|one) straight (?:horizontal )?row|group (?:photo|shot|picture)/i.test(String(text || ""));
  }

  /** True when the prompt is an explicit multi-character request in the optimized range. */
  function isMultiCharacterPrompt(text) {
    const raw = String(text || "");
    if (!raw.trim()) return false;
    if (/(^|,|\s)(?:solo|1girl|1boy)(?=,|\s|$)/i.test(raw)) {
      const count = parseCharacterCount(raw);
      if (!(count >= 2)) return false;
    }
    const count = parseCharacterCount(raw);
    if (count != null) return count >= 2 && count <= MAX_CHARACTERS;
    const tagCount = exactCountTagCount(raw);
    if (tagCount != null) return tagCount >= 2 && tagCount <= MAX_CHARACTERS;
    if (/\b(?:multiple (?:girls|boys|people|characters)|crowd|group shot|ensemble|couple|duo|trio)\b/i.test(raw)) return true;
    return false;
  }

  function countTagsFor(count, gender) {
    if (!(count >= 2)) return "";
    if (gender === "female") return `${count}girls`;
    if (gender === "male") return `${count}boys`;
    return "";
  }

  function stripCountTags(prompt) {
    let removed = 0;
    const kept = [];
    for (const raw of String(prompt || "").split(",")) {
      const part = raw.trim();
      if (!part) continue;
      if (COUNT_TAG_RE.test(part)) { removed += 1; continue; }
      kept.push(part);
    }
    return { text: kept.join(", "), removed };
  }

  function positionFor(index, count) {
    if (count === 2) return index === 0 ? "On the left side of the image" : "On the right side of the image";
    if (index === 0) return "On the far left side of the image";
    if (index === count - 1) return "On the far right side of the image";
    if (count % 2 === 1 && index === (count - 1) / 2) return "In the center of the image";
    return `${ORDINAL_POSITIONS[index] ? ORDINAL_POSITIONS[index][0].toUpperCase() + ORDINAL_POSITIONS[index].slice(1) : `Position ${index + 1}`} from the left is`;
  }

  function anchorSentence(character, index, count) {
    const name = cleanName(character.name || character.zh || character.canonical || "character");
    const look = (character.appearance || character.look || []).map(cleanFeature).filter(Boolean);
    const outfit = (character.outfit || []).map(cleanFeature).filter(Boolean);
    let desc = "";
    if (look.length && outfit.length) desc = ` with ${look.join(" and ")} and wearing ${outfit.join(" and ")}`;
    else if (look.length) desc = ` with ${look.join(" and ")}`;
    else if (outfit.length) desc = ` wearing ${outfit.join(" and ")}`;
    let position = positionFor(index, count);
    // positionFor returns a leading verb form for middle positions ("Second from the left is").
    if (/ from the left is$/.test(position)) {
      return `${position} ${name}${desc}.`;
    }
    return `${position} is ${name}${desc}.`;
  }

  /**
   * Build comma-free natural-language anchors plus a short grouping directive.
   * The caller prepends countTags separately. No pronouns are emitted.
   */
  function buildDirective({ count, characters = [], lineup = false, hasWheelchair = false, countTags = "" } = {}) {
    const total = Number(count) || characters.length;
    if (!(total >= 2)) return "";
    const cw = wordNumber(total);
    const parts = [];
    if (lineup) {
      const posture = hasWheelchair ? "lined up" : "standing";
      parts.push(`The image shows exactly ${cw} separate characters ${posture} side by side in one straight horizontal row.`);
      parts.push(total === 2 ? "Both characters are visible from head to toe and clearly separated." : `All ${cw} characters are visible from head to toe and clearly separated.`);
    } else {
      parts.push(`The image shows exactly ${cw} separate characters together in one scene.`);
    }
    for (let i = 0; i < characters.length; i += 1) parts.push(anchorSentence(characters[i], i, total));
    parts.push(`The ${cw} characters are separate people and each character has a distinct outfit and distinct features.`);
    parts.push(`No other characters appear.`);
    return parts.join(" ");
  }

  /**
   * Helper for regression tests and deep-link diagnostics: returns the
   * text-only contract that callers should satisfy.
   */
  function previewOptimizedPrompt({ count, characters, gender, lineup = false, hasWheelchair = false, originalPrompt = "" } = {}) {
    const countTags = countTagsFor(count, gender);
    const stripped = stripCountTags(originalPrompt);
    const directive = buildDirective({ count, characters, lineup, hasWheelchair, countTags });
    return {
      countTags,
      cleanedPrompt: countTags ? stripped.text : String(originalPrompt || "").trim(),
      directive,
      text: [countTags, countTags ? stripped.text : String(originalPrompt || "").trim(), directive].filter(Boolean).join(", "),
    };
  }

  return {
    MAX_CHARACTERS,
    wordNumber,
    cleanName,
    cleanFeature,
    parseEnglishNumber,
    parseChineseNumber,
    parseCharacterCount,
    exactCountTagCount,
    lineupRequested,
    isMultiCharacterPrompt,
    countTagsFor,
    stripCountTags,
    positionFor,
    anchorSentence,
    buildDirective,
    previewOptimizedPrompt,
  };
});
