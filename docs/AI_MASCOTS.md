# Lumen Studio Flow AI 拟人角色库（v0.7.5）

本文件记录 2026-12-31 经用户审核后加入角色库的 AI 拟人（AI 娘）条目。所有条目 `work: lumen studio flow`、`work_zh: Lumen Studio Flow`，并与澜灯（lantern in the deep）同源。主昵称使用对应 AI 名称，流行昵称作为别名。

## 收录清单

| 主昵称 | canonical tag | 官方状态 | 设定版本 |
| --- | --- | --- | --- |
| DeepSeek | `deepseek (lumen studio flow)` | community | 大肥鱼/鲸鱼娘，蓝白女仆装 |
| ChatGPT | `chatgpt (lumen studio flow)` | community | 白龙基础版；不收 Astra |
| Gemini | `gemini (lumen studio flow)` | community | 指定蓝紫粉渐变、双小丸子、猫耳猫尾、粉金异色瞳、四芒星猫娘款 |
| Claude | `claude (lumen studio flow)` | community | Claude 大小姐/小克 |
| Qwen | `qwen (lumen studio flow)` | official-adopted | 官方千问大小姐，仅官方版 |
| MiniMax | `minimax (lumen studio flow)` | official-certified（依据社区桌宠资料及官方账号公开互动） | M4 章鱼风衣/章鱼娘 |
| MiniMax 海螺版 | `minimax conch (lumen studio flow)` | community | 经典海螺/制片装 |
| Kimi | `kimi (lumen studio flow)` | community | 银白微卷、星月长裙、长笛 |
| GLM | `glm (lumen studio flow)` | community | 黑狐女仆（固定狐耳/狐尾） |
| Grok | `grok (lumen studio flow)` | community | 金发吸血鬼（固定蝙蝠发饰/皇冠、X巨斧）；不收官方 Ani |
| Llama | `llama (lumen studio flow)` | community | 羊驼娘（固定羊驼耳/尾） |
| 豆包 | `doubao (lumen studio flow)` | official-persona | 官方棕短发+红围巾；默认补黑色高领上衣、棕色工牌（豆包工作 LOGO 搭配） |
| Seedance | `seedance (lumen studio flow)` | community | 紫蓝高马尾、蓝白科技装、SEED工牌；与豆包拆分 |
| 混元 | `hunyuan (lumen studio flow)` | community | 企鹅红围巾版 |
| 文心一言 | `wenxin (lumen studio flow)` | community | 轮椅面罩版；白蓝裙、白披肩、呼吸面罩、轮椅、古籍 |
| Mistral | `mistral (lumen studio flow)` | community | 法国魔女 |
| MiMo | `mimo (lumen studio flow)` | community | 银白双马尾兔系 |
| DeepSeek Q版 | `deepseek chibi (lumen studio flow)` | community-chibi | 1017小肥鱼/画家装 |
| ChatGPT Q版 | `chatgpt chibi (lumen studio flow)` | community-chibi | 白龙娘Q版 |
| Gemini Q版 | `gemini chibi (lumen studio flow)` | community-chibi | 哈基米猫猫表情包 |
| Claude Q版 | `claude chibi (lumen studio flow)` | community-chibi | 小克Q版 |

## 字段约定

- `appearance`：只记录长相/种族特征（发色、瞳色、发型、兽耳、尾、角、翼、Q版比例等），不写入服装或道具。
- `default_outfit`：可被用户服装覆盖的标志性默认服饰与配件。普通 AI 写词在用户未提出服装要求时自动注入；用户提出换装/服饰/配件/裸足等要求时不注入，并从继承的旧事实中清除。故事画室按每页 `costume` 字段走，不自动注入。
- `aliases` / `pinyin`：主昵称、流行昵称、中英文写法与拼音，确保不会写角色名也能检索。
- `sources` / `provenance` / `official_status`：记录官方/社区状态、视觉来源与证据链接；同人二创不冒充官方。
- `gender`：v0.7.6 起 21 条 AI 拟人均显式记录为 `female`；多人同框计划用它生成精确的 `2girls`–`6girls` 人数标签，主版本与 Q 版都包含在内。它只用于人数 tag 和逐人计划，不改变角色外形标签。

## 21 角色 21:9 合影压测

- 2026-12-31 实测：用新增的全部 21 条角色构成 21:9 单排站姿提示词，平面赛璐珞、高像素、质量档、32+10 Hires 步、CFG 4.5，实际出图 2064×880。3 次均正常出图，约 79 秒/张。
- 第 1 次 13 人（较干净）；第 3 次 14 人（选用）；第 2 次用分号绕过逗号去重并更强强调 21 人后，画面人数变多但严重粘连、重影、杂色，判定失败。没有一次画出全部 21 个指定角色；面孔、发色、服装也无法逐一对号入座。
- 画面保留并列全身、完整着装、轮椅、兽耳/角翼等特征，但轮椅角色不是蓝发文心。说明“能出图”与“按 21 个名册准确出图”是两回事。
- 额外发现：直填提示词的 `composeAnimaPrompt` 会按逗号做全局精确去重，后面条目中与前面相同的 `long hair`、`blue eyes`、`dragon wings` 等标签会被删，4 个 Q 版损失多项特征描述。该行为是通用逻辑，本轮不改，记录为后续多角色专项。
- 证据：任务目录 `results/ai-mascots-v075/20261231/group-lineup-21x9/`（`attempt-01`～`attempt-03`、`selected-manifest.json`、最终提示词）与 `REPORT-v0.7.5.md`。

## 来源索引

- AI 娘视觉图鉴（14 位基础人物与变体）：https://github.com/Tests4gptplay/ai-gijinka-art-world/blob/main/CHARACTER_ATLAS.md
- AI 娘造型与素材增补（含 1017 小肥鱼/画家装）：https://github.com/Tests4gptplay/ai-gijinka-art-world/blob/main/research/2026-11-22/VISUAL_ADDENDUM.md
- Hakimify 36 款 AI 娘图鉴：https://github.com/rockypresents/hakimify
- 新华网：千问大小姐正式入驻千问APP：https://www.news.cn/tech/20261211/b5826a6fbdb14fdca3cf470728747e3d/c.html
- 千问大小姐百科：https://baike.baidu.com/item/%E5%8D%83%E9%97%AE%E5%A4%A7%E5%B0%8F%E5%A7%90/69889665
- 百度百科：大肥鱼：https://baike.baidu.com/item/%E5%A4%A7%E8%82%A5%E9%B1%BC/69656957
- 豆包头像更新报道：https://www.ithome.com/1/042/460.htm
- MiniMax 桌面宠（经典海螺版与 M4 章鱼娘）：https://github.com/Ancientandmodern/minimax-desktop-pet
- MiniMax 官方认领讨论：https://github.com/pianVei/rice-bowl/issues/310
- Seedance 档案：https://github.com/shuaizenge/ai-girls/blob/0e4d101171fa1ee6034288748343346131cff62c/characters/seed/README.md
- 白龙娘 ChatGPT Pets：https://github.com/PsycheraStrom/bailong-chatgpt-pet
- Gemini 猫猫表情包：https://github.com/Pixel-fish-123/gemini-catgirl-stickers
- Claude 大小姐：https://github.com/nevery52/claude-ojousama
- DeepSeek 大肥鱼桌面宠：https://github.com/Alps-Link/deepseek-whale-Desktop-pet
