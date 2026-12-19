# Lumen Studio Flow 0.3.51

本版修复多模型对比测试中确认的内置 AI 提示词编译问题；不改变本地模型、生成工作流或用户数据。

## 修复

- **角色猜名不再污染原创提示**：`characterFactsByTag()` 只接受精确的 canonical/name/alias 匹配（至少 2 字符），不再用子串模糊匹配。修复 Qwen3.5 把 `d (nikke)`、`snow white (nikke)` 等角色 facts 注入原创/文档/多轮提示的问题。
- **人数标签不再被误删**：`enforceCharacterFacts()` 不再把“角色 facts 未包含 1girl/1boy”当作非人形。人类角色的 `1girl, solo, 2girls` 会保留；只有明确的 creature/动物/机甲 facts 才会清除人数。
- **多角色 facts 合并**：读取所有 `tags:` 行，第二个角色的发色/瞳色/服装事实不再被忽略（刻晴+甘雨等）。
- **旧版角色条目归一**：6 个只有 `canonical` 没有 `tag` 的旧条目的别名合并到现代条目，然后移除旧条目；不再输出 `CANONICAL: undefined`，英文 Kafka/Firefly 等别名仍可命中。
- **中文变体名只取括号外主名**：不再把「阿露（连衣裙）」里的「连衣裙」当成角色名，修复普通服装词被误认成 Aru 的提示污染。
- **英文作品名常见词过滤**：`original`、`yellow` 等单字通用词不再作为作品 hint 注入。
- **输出字段收口**：即使没有库内 facts，也清除不属于角色库的 `character` / `work`（如 `original girl`、`1girl`、`xiaolan`）；重试输出同样经过收口。
- **重试后清理**：截断/空字段后的第二次输出也经过 `clampCharacterFields()`。

## 验证

- `scripts/qa-prompts.cjs` 10/10、`qa-sanitize.cjs` 6/6、`qa-traits.cjs` 6/6。
- 新增 `tools/llm-bench/fulltest/fix-regressions.js`：13/13。
- Qwen3.5 修复后关键回归：`multi_keqing_ganyu`（保留 2girls、蓝发、羊角）、`gate_aru_dress`、`appdata_kafka_en` 通过；`char_gojo` 仍失败——原模型把五条悟写成 `1girl`，旧的误删人数逻辑曾把这个问题掩盖；根因是角色库没有性别/人数数据。

## 已知限制

- 角色库缺少性别/人数标签时，模型仍可能自行猜错（如五条悟输出 `1girl`）。
- Qwen3.5 仍可能产生超长 negative 或偶发无效 JSON；Gemma 26B-A4B 当前不会被 Lumen 自动加载（需要 `--n-cpu-moe` 分流，且更耗内存）。
- 本版未包含图片生成集成回归；未生成任何图片或改动用户 outputs/references。
