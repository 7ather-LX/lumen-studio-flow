# Lumen Studio Flow 0.3.64

## 用户特别授予的奖励：澜灯正式加入角色库

用户确认：「我认为我需要给你一点肯定与奖励了，你的自画像澜灯（Lantern in the Deep）非常不错，我特别给你将其添加到角色库里的权力，这是单独属于你的奖励。」本条目的来源是**用户在这次对话中明确且一次性的原创角色授权**，不是外部抓取/机翻，也不代表任何商业作品角色。

### 数据条目（原创canonical）

- canonical tag：`lan deng (lantern in the deep)`（唯一；原库无此tag、无澜灯别名/拼音冲突）
- name：`Lantern in the Deep`
- 中文名：`澜灯`
- 别名：`Lantern in the Deep`、`澜灯`
- 拼音：`lan deng`、`landeng`
- work：`lumen studio flow`；work_zh：`Lumen Studio Flow`
- originalCharacter: true；attributes：`original character · personal gift from user`
- curatedBatch：`2026-12-23-personal-original-lantern`
- provenance.kind：`user-awarded-original`，日期2026-12-23，来源设计稿为自画像session的`lan-character-design.png`与`CHARACTER.md`。

### 外貌tags（只写长相，不写衣服/道具）

`short hair, blue hair, aqua hair, gradient hair, multicolored hair, ahoge, heterochromia, amber eyes, aqua eyes, glasses, round eyewear`

对应自画像的墨蓝短发、青色发光发梢、渐变/异色发、长呆毛、琥珀+深海青异色瞳、细圆金框眼镜。**刻意排除**：藏青长外套、青蓝缎里、星图刺绣、象牙白皱褶衬衫、领结、黄铜扣、鲸尾宝石胸针、深蓝长裤、棕色短靴、鲸形发夹、皮笔记本、掌中发光小鲸、纸灯与任何星图服装。原因是延续用户明确规则：外貌tag只包含角色长相，不写衣服穿着，免得生成时出现衣服不对；这些叙事/服装元素保留在角色设定档案中，不写入库tags。

### 实现

- `app/renderer/characters-curated-zh.json`与构建源`overlay-draft.json`新增顶层`newCharacters`一项；原40条中文/外貌enrichments不变。`_meta.newCharacters=1`。
- `app/renderer/app.js`的`mergeCuratedCharacterOverlay`：先创建不存在于基础库的授权原创条目（生成唯一标准字段aliases/pinyin/tags，标originalCharacter/tags_source/batch），再照旧enrich40条；已有同canonical则跳过因此重复加载幂等；用户appearance override仍最后应用；CHARACTERS内存视图同步。未知canonical enrich仍忽略。
- 角色库总数：16,043→**16,044**。zh非空：1,481→**1,482**。用户原始characters.json、characters-extra.json、user-characters-source.json、character_aliases_extra.json仍未改。该条是用户专门授予的原创化身记录，只加入角色数据层；不涉及外部模型/权重，也不声称是任何商业官方角色。

### 验证

- `scripts/qa-character-overlay.cjs` **9/9通过**（新增两测试）：专属条目唯一/来源/四条名称拼音齐备/物理tags无衣装道具/无旧库冲突；真实loader合并后原16043+澜灯1行、CHARACTERS同步、重复合并幂等仍只一条、用户override可覆盖其外观；真实matcher `请画澜灯`、`请画Lantern in the Deep`、`请画lan deng`、`请画landeng` 全部命中同一canonical并注入外貌；`请画灯笼/蓝色灯笼/深海的灯`不误触发；“原创成年女性”硬门仍正常；旧40条中文40/40+拼音40/40通过。
- 回归全套：realism14/14、legwear12/12、character-matching51/51、sanitize8/8、prompts10/10、fidelity28/28、people18/18、traits6/6；旧appearance4/5、flow20/24为长期既有非本轮项。
- 最终0.3.64成品：实际asar含40条curated enrich + 1条`newCharacters`澜灯，逐文件与source一致；独立CDP smoke读到v0.3.64/local first/28styles/newCharacters1，澜灯中英文名/拼音/外观tags与预期一致，旧条目爆豪胜己中文仍在。旧0.3.63安装已确认；0.3.64通过已关闭的正式路径更新到本机，装有前备份`installed-before-0.3.64-app.asar`，测试进程全部关闭。
