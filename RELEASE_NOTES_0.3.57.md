# Lumen Studio Flow 0.3.57

## 复跑停云参考图后的识图 → AI 写词 → 多画风保真修正

在 0.3.56 上用同一张停云参考图、同一 hint、同一 seed 复跑：识图→内置 AI 提示词→6 种画风各 1 张。0.3.56 的 P0 人数修正生效了（冲突人数不再硬写“必须 2”），角色也正确；但复跑再次暴露了参考图链路的问题。本版针对软件可控的部分做修正，模型/LoRA 权重与画风参数没有改动。

### 修复

1. **参考图提示词冲突和默认画风串入**
   - Florence-2 的 caption 把黑色高跟写成 phone，WD14 标签则明确有 `high heels, strappy heels, unworn shoes` 且没有 phone。现在输入会带 `CAPTION_CONFLICT` 提醒：以具体标签为准，不把手机写进 prompt。
   - 旧 `VISION_MODE` 只约束角色，AI 最终仍写入 `2D animation key visual, film still, anamorphic, bold clean lineart` 等最终画风词，违反用户“先写通用、不锁画风”。现在参考图模式规则放在最后、优先于通用默认画风条款；明确通用/不锁画风时，后处理把 `style` 清空并移除最终画风词，切画风后不再带着旧动漫渲染指令。
   - 实测同一 hint：修复前 AI 57 标签且夹带 `sitting, leaning back, upper body, 2D animation key visual, film still...`；修复后 43 标签，`style=""`、无上述套路姿势和画风词，保留 `tingyun (honkai: star rail)`, `heart-shaped pupils`, `purple nails`, `high heels`, `strappy heels`, `barefoot`, `tongue out` 等。

2. **参考图模式的套路补全**
   - 通用系统里原本强制 45–60 标签、固定写画风/默认 cel，VISION_MODE 只有角色一句。现在明确要求：只写画面描述/画面标签/我的要求里有依据的动作、服装、场景、光线；不得自行加 sitting/standing/leaning back/torso tilted/arms resting on thigh/from front/upper body/full body/dynamic pose/implied motion/hair flowing in the wind 等。
   - 保留了对辨识重要的证据标签，不把用户要求的参考图写成另一张棚拍。

3. **足部特写参考图的版面与解剖保护**
   - 复跑 0.3.56：AI 文本已改成通用词后，Anima 仍把 `toe focus + tongue out + barefoot` 解释成坐姿/两只巨大脚底，精细质感/现实/半现实/Ultra 出现多趾、脚趾融合、两脚叠在一起等真实缺陷。
   - 新增确定性 guard：仅当提示词/识图证据同时有脚/趾焦点、舌头/舔、裸足/脚底时，在最终正向词追加由已有视觉标签派生的版面锚点（extreme close-up、face and foot close-up、from side、单脚抬近脸、脚底朝向、五趾可见、脚趾朝上、舌头接触脚底、手拿单只高跟鞋、anatomically correct foot with five naturally separated toes）；紫甲/心形瞳/黑色鞋只在标签支持时追加。非黑色鞋保持通用 high-heeled shoe，不硬改配色。
   - 同时前置更具体的负面约束：extra feet, duplicate feet, overlapping feet, two soles facing viewer, multiple soles, feet filling frame, extra/fused/missing toes, polydactyly, deformed feet, toe duplication, more than five toes on a foot 等。普通裸足、沙滩/浴室等没有此证据组合的提示词不触发。

4. **首次识图 ComfyUI 启动竞态**
   - 启动后台预热与用户第一次识图可能同时触发 `startComfy`；后者看到已有进程就立即返回，但端口尚未 healthy，旧代码马上报 `ComfyUI request failed`。现在 `ensureComfyReady` 在未健康时等待 `waitForComfy`（180s），不再把启动中当失败。

### 验证

- 新增 `scripts/qa-vision-fidelity.cjs` **17/17**：caption/标签冲突识别（真 phone 不误报）、通用不锁画风判定、VISION_MODE 优先级、后处理只清通用模式下未要求的画风词、脚部锚点只在证据簇命中时添加且不重复/不误改鞋颜色、main guard 不伤普通裸足提示词、启动等待接线；并覆盖现实/半现实过滤掉 `tongue out` 后仍必须凭原始识图证据触发锚点的回归。
- 既有 QA：`qa-vision-people` 17/17、`qa-character-matching` 51/51、`qa-prompts` 10/10、`qa-sanitize` 6/6、`qa-traits` 6/6、`qa-realism-anatomy` 9/9；`qa-flow` 20/24、`qa-appearance` 4/5 为与 0.3.55/0.3.56 相同的既有失败，无新增回归。
- 实测：真实 0.3.56 六画风基线、补丁源代码实测，以及同源 ComfyUI 对六画风的 close-up guard 受控 A/B。正负面追加后的 `real-simulation` 从“双巨大脚底贴脸、脚趾融合”改善为“脸部近景+单脚抬近脸+单手持黑色高跟、心形瞳、紫甲”；fine-texture 不再混合默认 cel 词。仍有模型能力/参考保真边界，详见交接报告，不把单 seed 定性说成稳定治愈率。

### 已知边界

- 本轮修的是参考图提示词的 instruction conflict、默认画风串入、启动竞态和足部特写版面/解剖 guard。Florence-2 仍可能误认物件，WD14 仍是多标签噪声源；guard 只在特定证据组合触发，不保证所有姿势/所有 seed 解剖完美。
- 2.5D 厚涂/UltraReal 的脚部比例、角色服装与背景仍可能与参考差异较大；Uncensored 9B 的成人向动作克制、Florence 原始 caption 精度、真实模拟有意短词过滤导致的配饰损失等属于后续独立专项。
- 未改模型、LoRA 强度、画风默认参数、metadata、caption UI 编辑或安全边界。
