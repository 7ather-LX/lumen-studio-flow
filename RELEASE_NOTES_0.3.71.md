# Lumen Studio Flow 0.3.71 · 同一角色多实例修复

## 用户问题

让 AI 关键词助手描述“两个澜灯，同一个角色但衣着不同”，实际生成两个不同角色/货不对板，多画风都不同程度出现。使用项目原创角色“澜灯（lantern in the deep）”完成真实本地 AI 与真实生成复现。

## 根因（三层叠加）

1. **角色没被认出**：`画两个澜灯` 的数量词前缀不满足原强名称左边界，CHARACTER_FACTS 为空；本地 Qwen 将原创角色猜成“澜灯∈原神”，实际原始输出 `character=""`、prompt=`lan deng (genshin impact), genshin impact, long hair, twin tails, purple eyes, white hair...`。
2. **服装长句被误认成角色**：已识别角色后，额外小模型 resolver 仍把“白色水手服/红领结”等长散文片段拿去猜名，带入了 Asuka 的橙发、蓝眼、长发标签，污染了澜灯的稳定外观。
3. **身份锚点被当重复标签删掉**：即便同一 canonical 和稳定外观写了两次，AI后处理与主进程最终去重都会压成一次；两套服装仍全局存在，模型便把不同衣服分配给不同长相。

## 修复

- 数量词前缀（一个/两个/三个/两/three等）＋角色名成为强指称，仍要求完整名字而非任意子串。
- 输出权威 `INSTANCE_COUNT` / `SAME_CHARACTER_REPEAT`，显式写入总人数；已识别角色、带服装/动作/版本文意的长句不再交给小模型猜名。
- AI 系统提示增加同角色多实例最高优先级规则：2girls而非solo；character与prompt逐实例重复同一 canonical；稳定外观成组随每个实例；服装按 left girl / right girl 各自绑定；不同衣服不得改发色、瞳色、年龄或画风。
- 后处理：同一 canonical 重复时保留逐实例组，注入完整稳定外观与 identical twins/same face/same eye color/same hairstyle；清掉模型偶尔编造的虚构 canonical 变体与误当角色的作品名；放宽仅用于该结构化重复的重复数校验；普通提示词仍严格去重。
- 结构化合成器保留重复的带括号 canonical；主进程在最终全局去重后按 `repeatIdentity` 再重建两组，因此真正提交 ComfyUI 的文本而不是仅界面预览带修复。

## 真实对照（隔离环境，自有数据目录，不触真实用户作品）

- Anima 基础、CPU-friendly低像素/低显存档、24步、3:4、seed424242：
  - 旧AI输出：两名白长发紫瞳水手少女，服装也几乎相同，身份完全不是澜灯。
  - 修复后AI最终输出：canonical `lan deng (lantern in the deep)` ×2，library work×1；11个稳定外观×2；无genshin/无虚构变体。成片样张：两名蓝青短发、圆框眼镜、异色瞳的澜灯形象，左白水手服＋蓝领巾，右黑色褶边哥特裙。
- seed424243仍为同样蓝青短发、眼镜、异色瞳、左右衣着对应；不同seed的发长/异色分布仍有生成随机性。
- 第二画风 2.5D柔光、seed515151：两人蓝发、眼镜、异瞳与左右白水手服/黑裙保持，builtPrompt canonical×2，证明修复在渲染后处理与主进程公共路径，不绑定某一画风。
- 说明：这是生成概率改善，不是像素级角色克隆；更严格复刻可用固定seed多抽择优/角色参考。v0.3.70可选扩展、v0.3.69预检/数量、v0.3.67像素等不回归。

## 测试与交付

- 新增 `scripts/qa-duplicate-character.cjs` **6/6**；旧character QA保持。教程4.5节、内置帮助、README同步；升版本0.3.71并构建发布/更新本机安装。
