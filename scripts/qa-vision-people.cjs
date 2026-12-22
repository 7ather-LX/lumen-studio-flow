#!/usr/bin/env node
/**
 * 0.3.56 回归：WD14 单人/多人标签冲突不再硬判人数，直接检查生成的 #aiChatInput。
 * 用法：node scripts/qa-vision-people.cjs
 */
const fs = require("node:fs");
const path = require("node:path");

const L = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(L, "app", "renderer", "app.js"), "utf8").replace(/\r\n/g, "\n");

function sliceBetween(source, from, to, label) {
  const start = source.indexOf(from);
  if (start < 0) throw new Error(`missing start marker: ${label || from}`);
  const end = source.indexOf(to, start + from.length);
  if (end < 0) throw new Error(`missing end marker: ${label || to}`);
  return source.slice(start, end);
}

const VISION_BLOCK = sliceBetween(app, "  function visionPeopleFromTags(", "  async function visionHandleFile(file) {", "vision people + applyVisionResult");
const state = {};
const elements = {
  "#aiVisionStatus": { classList: { remove() {} }, textContent: "" },
  "#aiChatInput": { value: "", dispatchEvent() {}, focus() {}, selectionStart: 0 },
};
const fake$ = (selector) => elements[selector];
function FakeEvent(type) { this.type = type; }
const applyVisionResult = new Function("$", "state", "toast", "Event", `${VISION_BLOCK}\nreturn applyVisionResult;`)(fake$, state, () => {}, FakeEvent);

const checks = [];
const add = (name, fn) => checks.push({ name, fn });
const assert = (cond, message) => { if (!cond) throw new Error(message); };
const cases = [
  {
    name: "干净单人 1girl,solo → single/people=1，保留1girl+solo",
    tags: "1girl, solo, long hair, smile",
    status: "single", people: "1", subject: "1girl",
    include: [/保留 1girl 与 solo/], exclude: [/多人证据.*保留/],
  },
  {
    name: "只有 1girl → single/1girl，不凭空要求solo",
    tags: "1girl, blush, long hair",
    status: "single", people: "1", subject: "1girl",
    include: [/保留 1girl，不要写多人标签/], exclude: [/1girl 与 solo/],
  },
  {
    name: "只有 solo → single/solo，不把 solo 当 1girl 写",
    tags: "solo, long hair, smile",
    status: "single", people: "1", subject: "solo",
    include: [/保留 solo/], exclude: [/1girl|1boy|solo 与/],
  },
  {
    name: "只有 1boy → single/1boy",
    tags: "1boy, short hair",
    status: "single", people: "1", subject: "1boy",
    include: [/保留 1boy，不要写多人标签/], exclude: [/保留 1girl/],
  },
  {
    name: "干净 2girls → multi/2",
    tags: "2girls, long hair, smile",
    status: "multi", people: "2", subject: "2girls",
    include: [/人数证据一致为多人：保留 2girls/], exclude: [/证据相互冲突/],
  },
  {
    name: "2girls+multiple girls → multi/2，保留两者",
    tags: "2girls, multiple girls, smile",
    status: "multi", people: "2", subject: "2girls",
    include: [/保留 2girls，并保留 multiple girls/], exclude: [/人数不确定/],
  },
  {
    name: "2boys → multi/2",
    tags: "2boys, short hair",
    status: "multi", people: "2", subject: "2boys",
    include: [/保留 2boys/], exclude: [/证据相互冲突/],
  },
  {
    name: "solo+2girls 冲突 → uncertain/people空，无“必须2”",
    tags: "solo, long hair, 2girls",
    status: "uncertain", people: "", subject: "",
    include: [/相互冲突，人数不确定/, /不要写任何人数标签/], exclude: [/人数必须写|保留 2girls|保留 1girl/],
  },
  {
    name: "solo+multiple girls 冲突 → uncertain",
    tags: "solo, multiple girls, smile",
    status: "uncertain", people: "", subject: "",
    include: [/相互冲突，人数不确定/], exclude: [/人数必须写|保留 1girl|保留 solo/],
  },
  {
    name: "1girl+multiple girls 冲突 → uncertain",
    tags: "1girl, multiple girls, smile",
    status: "uncertain", people: "", subject: "",
    include: [/相互冲突，人数不确定/], exclude: [/人数必须写|保留 1girl/],
  },
  {
    name: "只有 multiple girls 无人数字 → uncertain，不默认单人",
    tags: "multiple girls, long hair",
    status: "uncertain", people: "", subject: "",
    include: [/没有明确人数，不要自行假定为单人/], exclude: [/人数必须写|保留 multiple girls/],
  },
  {
    name: "空 tags → uncertain",
    tags: "",
    status: "uncertain", people: "", subject: "",
    include: [/不要自行假定为单人/], exclude: [/人数必须写|保留 1girl/],
  },
  {
    name: "1girl+1boy 双人数证据 → uncertain",
    tags: "1girl, 1boy, smile",
    status: "uncertain", people: "", subject: "",
    include: [/相互冲突，人数不确定/], exclude: [/人数必须写/],
  },
  {
    name: "2girls+2boys 两种多人数字 → uncertain",
    tags: "2girls, 2boys, smile",
    status: "uncertain", people: "", subject: "",
    include: [/相互冲突，人数不确定/], exclude: [/人数必须写/],
  },
  {
    name: "本次真实 WD14 原样例 → uncertain，规则文本不再写必须2",
    tags: "1girl, solo, long hair, blush, smile, open mouth, multiple girls, brown hair, holding, animal ears, hair between eyes, 2girls, jewelry, bare shoulders, green eyes, ahoge, heart, necktie, shoes, barefoot, tongue, indoors, tongue out, black footwear, nail polish, yuri, feet, high heels, animal ear fluff, symbol-shaped pupils, eyelashes, fox ears, toes, blurry background, soles, heart-shaped pupils, fox girl, skin fang, toenails, blue nails, licking, toenail polish, purple nails, foot focus, unworn shoes, strappy heels, licking foot, foot worship",
    status: "uncertain", people: "", subject: "",
    include: [/相互冲突，人数不确定/], exclude: [/人数必须写|如果标签里有 multiple girls 也要保留|保留 2girls|保留 1girl/],
  },
  {
    name: "新难题 81标签第一视角 → pov，pov/蛋糕/门口等尾部证据不被48截掉",
    tags: "1girl, 1boy, lying, on back, bed, long hair, breasts, blush, open mouth, holding, medium breasts, underwear, blue hair, panties, pink hair, ahoge, multicolored hair, sweat, hairband, food, barefoot, solo focus, virtual youtuber, indoors, bag, two-tone hair, speech bubble, legs, pillow, pov, pussy juice, fruit, on bed, bed sheet, phone, on side, drill hair, holding food, trembling, cellphone, 1other, ^^^, box, surprised, sex toy, colored inner hair, smartphone, holding phone, after sex, masturbation, happy birthday, cake, wide-eyed, female masturbation, !?, strawberry, door, panties around one leg, blanket, pov hands, candle, orgasm, bedroom, photo \\(object\\), constricted pupils, open door, tissue box, pussy juice stain, spoken interrobang, doorway, cellphone photo, looking at phone, walk-in, birthday cake, caught, tissue, used tissue, opening door, implied yuri, implied masturbation, after masturbation",
    status: "pov", people: "", subject: "solo focus",
    include: [/第一人称主观视角（pov、pov hands）/, /前景中伸入的观看者双手或手持物不是第二个主角/, /POV 第一视角证据与分工/],
    exclude: [/人数必须写|相互冲突，人数不确定|保留 2girls/],
    requiredTags: ["pov", "pov hands", "1boy", "1other", "cake", "birthday cake", "candle", "strawberry", "doorway", "open door", "wide-eyed", "tissue", "spoken interrobang", "blanket"],
  },
];

for (const item of cases) {
  add(item.name, async () => {
    await applyVisionResult({ caption: "test caption", tags: item.tags }, "测试要求");
    const text = elements["#aiChatInput"].value;
    assert(state.visionContext && state.visionContext.peopleStatus === item.status, `peopleStatus=${state.visionContext?.peopleStatus}，期望 ${item.status}`);
    assert(state.visionContext.people === item.people, `people="${state.visionContext.people}"，期望 "${item.people}"`);
    assert(state.visionContext.peopleSubject === item.subject, `peopleSubject="${state.visionContext.peopleSubject}"，期望 "${item.subject}"`);
    for (const re of item.include) assert(re.test(text), `规则文本缺少 ${re}`);
    for (const re of item.exclude) assert(!re.test(text), `规则文本不应含 ${re}：${text.split("\n").find((l) => l.startsWith("1."))}`);
    assert(/^1\. .+/.test(text.split("\n").find((line) => line.startsWith("1. ")) || ""), "必须生成第1条人数规则");
    assert(text.includes("【画面标签】" + state.visionContext.tags), "应仍填入识别标签");
    for (const tag of item.requiredTags || []) assert(state.visionContext.tags.split(",").map((x) => x.trim()).includes(tag), `关键尾部标签被截掉：${tag}`);
  });
}

add("源码：旧的 2girls 正则硬取数已移除，模板使用统一规则函数", () => {
  const block = sliceBetween(app, "  async function applyVisionResult(result, hint) {", "  async function visionHandleFile(file) {", "applyVisionResult");
  assert(!block.includes("tags.match(/\\b([2-9]|10)girls\\b/)"), "旧正则仍在");
  assert(block.includes("const peopleInfo = visionPeopleFromTags(tags);") && block.includes("`1. ${visionPeopleRule(peopleInfo)}`"), "未接入新 resolver");
  assert(block.includes("people: peopleInfo.people, peopleStatus: peopleInfo.status, peopleSubject: peopleInfo.subject"), "visionContext 未同步记录状态");
  assert(!block.includes("人数必须写 ${people}"), "旧强制人数模板仍在");
});
add("规则：冲突/不足文案不出现强制数字；单人多人都明确", () => {
  for (const tags of ["solo, 2girls", "multiple girls", "", "1girl,1boy"]) {
    const info = new Function(`${VISION_BLOCK}\nreturn visionPeopleFromTags;`)()(tags);
    const rule = new Function("info", `${VISION_BLOCK}\nreturn visionPeopleRule(info);`)(info);
    assert(!/[0-9]/.test(rule), `不确定规则不应带数字：${rule}`);
    assert(!/必须/.test(rule), `不确定规则不应强制：${rule}`);
  }
});

(async () => {
  let pass = 0;
  for (const item of checks) {
    try {
      await item.fn();
      pass += 1;
      console.log("PASS  " + item.name);
    } catch (error) {
      console.log("FAIL  " + item.name + "\n      → " + (error?.message || error));
    }
  }
  console.log(`\n${pass}/${checks.length} 通过`);
  process.exit(pass === checks.length ? 0 : 1);
})();
