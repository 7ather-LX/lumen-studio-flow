# Lumen Studio Flow 0.3.59

## 复杂第一视角参考图的识图证据与角色-道具关系改进

在 0.3.58 用用户新给的“第一人称端生日蛋糕进门、床上粉蓝发女孩受惊、杂乱水渍卧室”复测后，发现场景和动作明显不对；本版针对已定位的软件侧根因做修复。没有更换模型或LoRA、没有改默认参数。

### 修复

1. **停止 48 标签硬截断**
   - 0.3.58 识图得到81个WD14标签，但结构重排后只显示/传给助手48个。结果直接丢掉 `cake, birthday cake, candle, strawberry, happy birthday, wide-eyed, caught, open door, door, doorway, blanket, pov hands, tissue, used tissue, 水渍相关` 等大量关键尾部证据。
   - 0.3.59 标签预算扩大到120（防异常上限；典型81全保留），并明确指示助手优先保留第一视角、前景手持物、事件/动作/表情、门口/房间/床铺等叙事项，不能为凑装饰词丢掉它们。

2. **POV 第一人称不再被普通人数规则误判，前景/主体分工**
   - `pov / pov hands / solo focus / 1boy / 1other` 组合现在识别为 POV：主焦点是床上1girl，前景伸入的观看者双手/持物不是第二主角；避免仅输出普通 `1girl, solo` 把第一视角删掉，也不把1boy/1other硬扩写为双人同床。
   - 提示词助手增加POV角色-道具分工规则：观看者的前景手拿蛋糕，画面内女孩自己的手机归女孩举着/看着，不能把手机也分给观看者。

3. **POV 版面关系锚点**
   - 当原始识图tag有POV且holding food/cake证据时，给最终正向词补充短关系锚点：`pov hands holding a birthday cake in the foreground`, `birthday cake held toward viewer`, 点亮蜡烛/草莓（仅从已有标签派生）。
   - 只有当前景已有蛋糕、另有looking at phone/holding phone证据时，才补 `the girl on the bed holding a smartphone in the background, looking at phone`；不会把没有前景持物的普通POV手机硬归给女孩。
   - 有门/门口/打开门证据时补 `view through an open doorway`, `open door`, `doorway`；有speech bubble+!/?证据时补`surprised speech bubble`。

4. **caption 服装/物件位置交叉纠错**
   - 新难题caption把被单误读为 white dress、把前景蛋糕说成床上女孩面前；WD14标签给出 blanket/bed sheet/underwear/panties、无dress/skirt/gown，且有pov/pov hands/holding food/cake。
   - 现在会生成冲突提醒并将传给助手的caption改写为 “under a white blanket” 与 “A white cake is held in the foreground by the viewer.”；其它可见描述保留，原始caption仍留内部排查。
   - 同时有 on back + on side 时参考图通用模式只留更具体的 on side，避免互斥躺姿。

### 验证

- `scripts/qa-vision-fidelity.cjs` **26/26**：新增白裙/蛋糕位置冲突、caption纠错、冲突躺姿归并、POV关系锚点（认蛋糕给观看者、手机给女孩、无独立持物不乱分）、不误伤普通参考图、标签预算120接线等；旧caption phone纠错、脚部guard、启动等待等全保留。
- `scripts/qa-vision-people.cjs` **18/18**：新增新难题81标签POV案例，验证status=pov、主焦点solo focus、前景观看者说明、尾部蛋糕/烛/门/水渍纸巾标签全部保留。
- 旧 `qa-character-matching`51/51、`qa-prompts`10/10、`qa-sanitize`6/6、`qa-traits`6/6、`qa-realism-anatomy`9/9；`qa-flow`20/24、`qa-appearance`4/5 为既有基线失败。
- 同一0.3.58基线：**fine-texture、3:2、seed2026122201** 出的是明亮白裙女孩坐床看手机+一箱水果，无蛋糕/POV/门口。补丁源代码同图同seed同画风重建：**通过打开的门框第一人称视角，前景两只手端草莓蜡烛生日蛋糕、Happy Birthday牌，床上粉蓝钻卷发女孩受惊拿手机、!?气泡、纸巾盒/杂乱床铺/水痕**。场景与动作主关系已明显接近，不再只是普通手机人像。仍然不是逐像素复刻（比如发色分区、光照、服装/水痕程度/姿势细节仍与参考不同），按用户“精益求精不必完美、高还原用参考图”的定位验收。
- 最终0.3.59安装包同源实测（独立profile/data、官方win-unpacked、fine-texture、3:2、seed2026122201、batch1、约70s success）：画面为门框第一人称视角、底部双手端大号草莓蜡烛生日蛋糕（Happy Birthday牌清楚），床上粉蓝钻发女孩脸红受惊、旁边有纸巾盒/纸团/杂乱床单/水痕/手机与惊呀气泡。对比0.3.58的“白裙坐床看手机+水果箱”是根本变化；仍有残余：手机画成放在床面而非她手里、发色分区/光照/服装细节与参考不完全一致、身体姿势仍有风格化夸张。原图/0.3.58/0.3.59并排见 `tools\llm-bench\ai-lab\hardref-cake-2026-12-22\comparison-0.3.58-vs-0.3.59.jpg`。

### 边界

- 仍使用 Florence-2+WD14+Qwen3.5-9B；新增的是证据保留、角色-道具关系规则、冲突纠错和确定性POV锚点，不是换大模型。模型/LoRA权重/默认参数/metadata未改。
- 复杂参考图的精细构图无法保证100%复现；POV锚点只在原始识图证据确实包含POV和前景食物时触发。直接拖参考图仍是最高还原方式。
