#!/usr/bin/env node
/** 0.7.7: AI keyword assistant must compile explicit requirements, not pad tags or dump them into notes. */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
const app = read("app/renderer/app.js");
const main = read("app/main.cjs");

const start = app.indexOf("  const AI_OUTPUT_KEYS =");
const end = app.indexOf("  function aiRetryInstruction(issue)", start);
assert(start > 0 && end > start, "AI output helper block not found");
const api = new Function(`${app.slice(start, end)}\nreturn {
  aiNormalizeDataObject,
  aiAnswerIssue,
  aiCompactNotes,
  recoverAiFieldLeaks,
  AI_NOTES_MAX_CHARS,
  AI_SINGLE_PROMPT_MAX_TAGS,
  AI_MULTI_PROMPT_MAX_TAGS,
  AI_REPEAT_PROMPT_MAX_TAGS
};`)();

let pass = 0;
const test = (name, fn) => {
  try { fn(); pass += 1; console.log("PASS ", name); }
  catch (error) { console.log("FAIL ", name, "::", error?.stack || error); process.exitCode = 1; }
};
const tags = (prefix, count) => Array.from({ length: count }, (_, i) => `${prefix} ${i + 1}`).join(", ");

test("长输入不再被旧 76 标签截断：120 个明确细节完整保留，notes 压到硬上限内", () => {
  const input = {
    character: "", work: "", style: "", artist: "",
    prompt: tags("explicit requested visual detail", 120),
    negative_prompt: "text, watermark, other people",
    notes: "识别依据：".repeat(400),
  };
  const out = api.aiNormalizeDataObject(input);
  assert.equal(out.prompt.split(", ").length, 120);
  assert.equal(out.prompt, input.prompt);
  assert(out.notes.length <= api.AI_NOTES_MAX_CHARS, "notes still exceeds hard cap");
  assert(out.negative_prompt.includes("text") && out.negative_prompt.includes("other people"));
  assert.equal(api.aiAnswerIssue(JSON.stringify(out)), "", "120 tags must not trigger retry");
});

test("长度预算由要求数量决定但仍有上限：181 个单人标签触发重写，不再固定 45-60", () => {
  assert.equal(api.AI_SINGLE_PROMPT_MAX_TAGS, 180);
  assert.equal(api.AI_MULTI_PROMPT_MAX_TAGS, 240);
  assert.equal(api.AI_REPEAT_PROMPT_MAX_TAGS, 160);
  const data = { character: "", work: "", style: "", artist: "", prompt: tags("distinct tag", 181), negative_prompt: "", notes: "无" };
  assert.equal(api.aiAnswerIssue(JSON.stringify(data)), "prompt_duplicate_or_too_long");
});

test("模型把 negative_prompt/notes 字段误写进 prompt 时，确定性拆回排除项并截断脏尾", () => {
  const recovered = api.recoverAiFieldLeaks(
    "1girl, solo, standing by window, negative_prompt: text, other people, strong orange filter, notes: [未确认",
    ""
  );
  assert.equal(recovered.prompt, "1girl, solo, standing by window");
  assert.equal(recovered.negative, "text, other people, strong orange filter");
  assert(!recovered.prompt.includes("negative_prompt") && !recovered.prompt.includes("notes"));
});

test("冲突景别收口：用户要全身时，助手误加的 medium shot / 混乱组合不会留下", () => {
  const out = api.aiNormalizeDataObject({
    character: "", work: "", style: "", artist: "",
    prompt: "1girl, solo, upper body shot, full body, standing by window, medium shot focus, upper-body full-body shot, soft light",
    negative_prompt: "", notes: "无",
  });
  assert(out.prompt.includes("full body"));
  assert(!/medium shot|upper[- ]?body/i.test(out.prompt));
});

test("系统规则要求每个明确要求转成英文关键词，notes 只保留未确认/未收录，不再有固定标签目标", () => {
  assert(!app.includes("45–60"));
  assert(app.includes("明确要求必须转成可执行关键词（最高优先级）"));
  assert(app.includes("输入越长、明确要求越多，prompt 就可以越长"));
  assert(app.includes("notes 不是画面执行通道"));
  assert(app.includes("notes：中文，最多 2 条、总长不超过 120 字"));
  assert(app.includes("用户没有明确排除项时，negative_prompt 必须是空字符串"));
  assert(app.includes("字符串内部不得再出现"));
});

test("硬约束已同步：后处理保留 180/240/160 标签，notes 160 字硬上限，用户排除项最多 10 个", () => {
  assert(app.includes("AI_SINGLE_PROMPT_MAX_TAGS = 180"));
  assert(app.includes("AI_MULTI_PROMPT_MAX_TAGS = 240"));
  assert(app.includes("AI_REPEAT_PROMPT_MAX_TAGS = 160"));
  assert(app.includes("const AI_NOTES_MAX_CHARS = 120;"));
  assert(!app.includes(".slice(0, 76)") && !app.includes(".slice(0, 92)") && !app.includes("out.notes.slice(0, 1200)"));
  assert(app.includes("if (extra >= 10) break;"));
  assert(app.includes("data.prompt = finalPromptTags.slice(0, AI_REPEAT_PROMPT_MAX_TAGS)"));
  assert(app.includes("data.prompt = finalPromptTags.slice(0, AI_MULTI_PROMPT_MAX_TAGS)"));
  assert(app.includes("data.prompt = aiUniqueTagList(finalPromptTags.join(\", \")).slice(0, AI_SINGLE_PROMPT_MAX_TAGS)"));
});

test("本地 LLM schema 允许用户明确排除项，不再用 enum 强制 negative_prompt 为空", () => {
  const at = main.indexOf("negative_prompt: { type: \"string\"");
  assert(at > 0, "negative_prompt schema missing");
  const line = main.slice(at, main.indexOf("\n", at));
  assert(!line.includes("enum"), "schema still locks negative_prompt to empty");
  assert(line.includes("maxLength: 480"), "negative_prompt should have a safe cap");
  assert(main.includes("allow only the user's explicit exclusions here"));
});

test("反向前置：no/without/not 开头的助手标签会移入负面；Danbooru 正向 no shoes 保留", () => {
  assert(app.includes("const match = exact.match(/^(?:no|without|not)\\s+(.+)$/i);"));
  assert(app.includes("if (/^no shoes$/i.test(exact)) return true;"));
  const source = app.slice(app.indexOf("function enforceCharacterFacts("), app.indexOf("function fillAiPrompt("));
  assert(source.includes("negativeTags.push(...inlineNegatives)"));
});

console.log(`\n${pass}/8 passed`);
process.exit(pass === 8 ? 0 : 1);
