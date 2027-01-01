# Lumen Studio Flow 0.7.8 · 修正“group/couple of objects”被误判为多人

v0.7.7 已发布脚部去数趾堆叠、精细质感守卫与 AI 关键词要求覆盖。发布后最终复核发现一个仍会绕过这些修复的旁路：多处“是否多人”判断把任意 `group / couple / duo / trio` 都当成多人。

## 1. 问题

- 单人提示只要出现 “a group of old books / a couple of lamps” 等普通场景短语，`multiSubject` 就会被置为 true。
- 后果一：单人“白袜 + 裸足”绕过 `normalizeFootwearLegwearConflict`，保留矛盾词，表现回“丝袜穿着但脚不包住”一类错误。
- 后果二：`isRealisticGroundedPose`、`applyRealismFootGuidance` 与 UltraReal `MULTIPLE_RE` 也跳过普通脚部守卫，精细质感/真实模拟重新落入旧脚部堆叠。这正是 v0.7.7 修复后仍需收口的复发旁路。
- 这些正则过于宽泛：`group`、`couple` 可以指物件，`duo/trio` 也不一定是人。

## 2. 修复

- 新增共享语义的多人检测规则（主进程与渲染端各自实现同规则）：
  - `2girls`、`2girls1boy`、`multiple girls/women/...`、`two/three/... women/girls/men/boys/people/characters`、`crowd` 仍判多人；
  - `group/couple/duo/trio` 只有作为独立标签，或后接 people/girls/women/men/boys/characters/friends/students/adults，或用于 group/couple photo/shot/portrait 时才算多人；
  - `group of old books`、`a couple of lamps` 不再判多人。
- 主进程用于裸足/袜类归一、普通脚部守卫、写实脚步引导；渲染端用于中文翻译里的 barefoot 注入与 `normalizeFootwearInPrompt`；UltraReal 的 `MULTIPLE_RE` 同步收窄。
- 保留真正的多人保护：`2girls`、`multiple girls`、明确“group of women”、独立 `group` 标签等仍不做单人全局改写。
- 不改变 AI 助手、画风、LoRA 或采样参数；版本继续按 v0.7.x 递增。

## 3. 验证

- `scripts/qa-foot-regression.cjs` 扩到 9 项：新增“group of old books / a couple of table lamps 不判多人，仍执行白袜裸足归一并进入普通脚部守卫”“渲染端 helper 与 UltraReal 对 group of books 不触发多人净化”。
- 仍通过：`qa-ultrareal-multi.cjs` 5/5、`qa-legwear.cjs` 12/12、`qa-realism-polish.cjs` 7/7、`qa-realism-anatomy.cjs` 16/16。
- 保留 v0.7.7 的全部修复与证据；全量 QA、构建、发布和本机安装核验见 `REPORT-v0.7.8.md`。
