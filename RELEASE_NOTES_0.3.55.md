# Lumen Studio Flow 0.3.55

## 现实模拟系列：非常规机位 / 姿态的人体结构保护

本版改进了「现实模拟」「半现实模拟」「插件现实模拟」在低角度仰拍、俯拍、鱼眼、倒立、深蹲等非常规镜头与姿态下的生成逻辑。保留原有模型、LoRA、风格词与默认参数，不改动画质基础。

### 问题与实测

- 俯拍仰躺（手臂过头、一腿侧伸）：UltraReal 在 4 个测试 seed 中均生成左右两个人物的二联画；普通现实/半现实为单人。原因是 UltraReal 清理保留了 `symmetrical composition`。
- 鱼眼高机位深蹲（双脚应在下方）：UltraReal 在 4 个 seed 中均多画出一对脚底（共 4 只脚）；半现实模拟个别 seed 也出现两只大脚底朝镜头。
- 低角度脚趾前景：现实/半现实的“只保留 4 词以上片段”过滤删掉了 `wide-angle lens / worm's eye perspective / foreshortened limbs / deep shadows / streetlight / alley` 等短镜头、灯光与环境词，导致非常规机位丢失、背景被风格默认词拉回白天室内。

### 本次生成逻辑调整

1. **结构短词召回**（现实模拟 / 半现实模拟）
   - 仅召回镜头、姿态、解剖、布景/灯光类的短词（如 `worm's eye perspective`、`wide-angle lens`、`foreshortened limbs`、`squat`、`bare feet`、`deep shadows`、`alley`）。
   - 角色、服装、发色与画质短 tag 仍按原来的 4 词规则过滤，不改变“完全真人”的质感基础。

2. **风险镜头 / 姿态的解剖保护**
   - 检测极端机位（low/high-angle、fisheye、wide-angle、overhead、dutch、foreshortened 等）与高难姿态（handstand、bridge、squat、crouch、kneel、backbend 等）。
   - 单人场景追加：`anatomically correct human body, natural human anatomy, exactly two arms, exactly two legs, exactly two hands, exactly two feet, five fingers per hand, five toes per foot, accurate limb count, coherent joints, natural joint articulation` 及对应负向（坏手、坏脚、多指/缺指、多趾/缺趾、多肢、扭曲肢体等）。
   - 多人场景只加不涉及数量的通用解剖约束，不会强行写“两臂两腿”。

3. **镜头与全身姿态的冲突归一**
   - 当 `extreme ... close-up / fisheye / wide-angle` 与深蹲、倒立、脚踩地等全身姿态并存时，把 `close-up` 改为 `full-body shot`，并追加“全身从头到脚、两脚平放于身下、腿自然连在髋部”的说明与 foot 负向。
   - 修复为满足近景而另画一对脚底/脚的典型多肢来源。

4. **脚部默认词按需**
   - 不再一提到 feet 就追加 `detailed soles`；只有 prompt 明确要 soles、脚底或脚趾在近前景时才追加。`detailed toes / five toes per foot / accurate toe count / clean foot anatomy` 仍保留。

5. **对焦冲突**
   - 用户明确要求 `sharp focus on hands and feet` 等时，不再追加 `shallow depth of field`，避免脚趾被景深糊成不可数。

6. **插件现实模拟（UltraReal）单人化**
   - 清理 `symmetrical composition`；该构图词会让单人仰躺/对称动作生成左右两个人物的二联画。

### 回归结果

- 同一提示词、同 seed、同尺寸、同模型的 A/B：聚焦题的 **4/4 baseline 多脚 → 4/4 无多脚**；**4/4 baseline 双人二联画 → 4/4 单人**。
- 4 题 × 3 画风 × 2 seed 的 guarded 批次均完成；低角度场景的工业小巷、街灯、阴影、广角与前缩词恢复。
- 标准咖啡厅半身 prompt 的旧/新版本对照（3 画风，同 seed）保持写实质感与正常手部；UltraReal 文本完全不变。
- 新增 `scripts/qa-realism-anatomy.cjs` 回归：9/9 通过。

### 说明

- 极端 acrobatic 动作（如单手倒立）仍受底模能力约束：结构保护明显降低多肢/多指/多脚，但不能保证每次姿势服从都完美。
- 未改模型、LoRA、风格词、步数 / CFG / 重绘默认值。
