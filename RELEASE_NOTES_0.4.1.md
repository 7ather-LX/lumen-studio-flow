# Lumen Studio Flow 0.4.1 · 多画风兼容、皮肤串色修复、资料库接入

本版继续完善本地故事画室。默认所有测试为SFW；NSFW标签库仅手动opt-in，本次未生成成人图像。

## 隐藏 bug

B《澜灯和史莱姆的庭院午后》第4页曾出现澜灯脸与手为蓝色。根因是v0.4.0把AI生物稳定外观（translucent blue jelly body等）拼在人类canonical外观后造成跨主体属性泄漏；另发现故事任务沿用旧global LoRA而非所选style。

## 修复

- 人类权威外观与非人生物描述隔离：生物外观只在末尾独立“separate non-human …”从句；末尾加正常自然人类肤色/正常手/不透明皮肤；负向加blue skin/hands/face/gloves/body paint、human-slime fusion、creature features on human、slime covering human、red slime/red blob、eyes/face on ball、clothes on slime等。
- 同seed303834159对原B第4页：旧版蓝脸色严重；修复版为正常肤色成年女性、双手正常、一个圆形蓝史莱姆独立且红球无眼睛；最终anime-cel回归（正确anima-base且无LoRA）也正常。
- 2.5D清除冲突cel/flat/线稿词、--ar等假参数；写实不喂booru质量词/括号canonical，自然描述发色眼镜异色瞳；权威成年澜灯adult woman，过滤boy/girl/child重龄；缺失衣着的关键词自动拒绝重试。
- 模型分配按原风格规则：列表见README；主进程storyStudio显式空LoRA不回退全局旧LoRA；不追加冲突的动漫默认尾词；真实系复杂场景不硬塞双臂双腿计数。
- 候选张数可在画册审稿直接设置。

## 真实十档对照

测试素材：B第4页同场景，成年澜灯举红球＋蓝史莱姆；Qwen本地CPU写词，ComfyUI GPU 768×1024/24步轻量草稿。不把“能出图”当“每seed完美”，每档保留所有seed择优：

| 画风 | 模型/LoRA（实际metadata） | 结论 |
|---|---|---|
| anime-cel | anima-base，无LoRA | **通过**：正常肤色、成年女性气质、人类双手、一个蓝史莱姆、普通红球 |
| 2.5d-thick | anima-base，无LoRA | **择优可用**：正常肤色，独立蓝史莱姆；另一候选红球误长眼变橘红生物 |
| 2.5d-thick-soft | anima-base，无LoRA | **可用但需审**：肤色正常衣装完整、蓝史莱姆独立；一只手透视夸张，其他候选曾把球变红生物 |
| painterly | 25d_anima_v4@.55 | **改词重抽后通过**：初版变透明史莱姆、二版漏衣裸肩；重新补全衣着并重抽后正常成年女性、完整绿开衫白衫深裙、肤色正常、蓝slime独立；效果偏干净插画 |
| bilibili-25d | bilibili_2_5d_semi_anima_v1@.75 | **通过**：正常肤色、红球、蓝史莱姆独立；也曾有候选红球融合失败 |
| 25d-lora | 25d_anima_v4@.75 | **择优可用**：正常肤色/衣装，蓝史莱姆独立；球质感部分seed不稳 |
| target-25d | 25d_anima_v5 | **择优可用**：肤色正常、三者分离；史莱姆易拉长成高滴/长出肢体 |
| real-simulation | anima-base+3材质栈，无单LoRA | **有条件**：肤色正常但更像CG/3D娃娃，非人易长尾成水形生物；未达稳定照片级 |
| semi-real-simulation | Anima2.9B预览+3材质栈 | **有条件**：成年气质人像较稳，史莱姆常变多触手/章鱼形态，不合固定“无肢体” |
| ultrareal | Anima_UltraReal_v3 | **择优真实**：一个候选是真实成年女性绿开衫自拍风+独立圆蓝胶质；另一候选史莱姆变蓝人形小怪。对复杂非人互动概率性 |

**建议**：整本2.5D故事优先从bilibili-25d、2.5D LoRA、2.5D厚涂择优，所有页需人工选候选；真实三档只建议人类主导镜头或计划多抽/改词；复杂可变生物更多候选重抽。未逐画风整本多页/多seed统计，不能从一张断言P95成功率。

## 资料库接入（真实UI验证）

- 角色库：大纲搜索并添加“刻晴”，档案加入7条外观；可再逐页加入cast；原澜灯11稳定外观仍权威。
- 动作/姿势库：渲染1439个真实条目可搜索；UI选择“蹲姿・手扶膝（正面）”，保存英文prompt（squatting,hands on knees…），仅本页最终词追加并记录参考名。
- 服装库：1747个真实条目（含动漫/历史）；UI选择“藏青水手服”，英文serafuku/blue sailor collar/red neckerchief等仅本页注入。
- NSFW标签库：真实UI默认关闭；确认后启用并勾选脸红→存储tags['blush']，关闭立即enabled:false/tags:[]；含loli/child/underage等故事开启会被核心拒绝；编译只在启用且非未成年时注入所选标签。成人UI测试不触发生图。

## 校验

- `qa-story-core.cjs` **22/22**：原15项+跨主体隔离、2.5D冲突清洗、真实系guard/质量、动作服装库本页范围、角色库增删保护、NSFW opt-in/拒绝未成年、三风格系统消息。
- `qa-duplicate-character`6/6（当前版本断言0.4.1），character-matching51/51，overlay9/9，traits6/6，style-batch8/8，style-packs6/6，help-handbook7/7。
