# Lumen Studio Flow 0.3.60

## 复杂参考图泛化测试与通用性补丁

0.3.59 后按用户要求，不再只看生日蛋糕单图，而是从公开 Danbooru `rating:general` 选取六张复杂SFW插画，做完整 0.3.59 内置识图→提示词助手，不生成实际图片，仅逐项核对关键词。全部原图、原caption、WD14标签、助手JSON、UI截图在 `tools\llm-bench\ai-lab\generalization-0359-2026-12-22`。

### 泛化结果（0.3.59）

| 图 | 难点 | 做得好的 | 发现的问题 |
|---|---|---|---|
| A `4915780` | 单手高举刀、和伞/花海/复杂和服 | 认出白灰发、红眼、角、红黑和服、花饰、刀/鞘、油纸伞、oni；没有乱套POV或新服装 | 把 `cowboy shot` 写成 `cowgirl shot`；漏了关键 `arm up` / dual_wielding/fighting stance；caption“两把长剑”被WD14“一刀一鞘”修正得较保守 |
| B `2526023` | 祭典市场多人+密集道具/文字招牌 | 两位前景主角色、服装配色、节日旗、街市建筑、食物等大体在；129标签全部有效 | 0.3.59预算120仍丢`crepe/crate/food stand/pennant/storefront/melon bread/menu board/market stall/two-sided skirt` 9个；更严重是助手无视人数冲突输出`3girls`，漏`multiple boys`，原图人数/背景人潮关系不完整，且同时有`looking at viewer/closed eyes`不一致 |
| C `1636361` | 两人前后重叠，后面的人大部分被挡住 | WD14捕获拥抱、背后拥抱、手臂环腰、红挑染、姐妹等，助手保留了这些关系，部分补回caption漏掉的第二人 | 仍有笼统/不确定标签及个别caption新增短语；细节与主题基本可用，属于相对成功 |
| D `5874082` | 同一灰底上的四组连环拥抱/不同人物 + 气泡 | 识别人数5、拥抱、举手放头、腿锁、手机、灰背景、气泡、表情等 | 无法表达“四组分开的拥抱/连环关系”版面，把 `lying` 扩成`lying on ground`，易误成单一大群躺地；`yuri`等推断需保留怀疑 |
| E `5024981` | 餐桌POV，前景物件/酒吧装饰/画外人物 | 保留了POV、坐姿、托腮、黑色高领毛衣、餐桌、蓝色饮料、肉盘等 | caption把飞镖翼/镖盒误认成勺子，0.3.59助手照抄`silver spoons/blue container`；漏arcade/酒吧/飞镖等背景细节与2名背景男性；还收到不适用的蛋糕POV示例文字 |
| F `6956727` | 虚化前景、伸手/强透视、近景情绪 | 认出黑发、红眼、红围巾、毛领白衣、光环、发饰、POV、reaching/reaching toward viewer、虚化背景 | caption虚构`black rimmed glasses`，0.3.59助手照抄成事实；WD14的red gloves/mittens与来源人工tags有差异需保守看待；某些随机输出还会添加无依据soft shadows/暖白日光 |

结论：0.3.59 的 POV/证据保留修正确实可迁移到部分新图（C的遮挡关系、A/F的POV、E的POV保留等），**但泛化并不完美**；特别暴露了标签上限、POV指令硬编码、人数冲突未被后处理强制执行、caption独占小物件误读。

### 0.3.60 补丁（只修能确定、可验证的通用问题）

1. **标签预算120→256**，B图129个全部进入助手输入；WD14极短标签通常几十个，256只作异常保护。
2. **POV指导按证据动态注入**：`visionPovObjectRoles(context)`只在确有`pov+holding food+cake`时启用前景蛋糕/手机归属说明；E/F这类对桌或伸手POV只走通用规则，不携带蛋糕专属措辞。原`visionPovAnchors`仍只在真实前景食物/门/气泡等标签存在时生效。
3. **`normalizeConflictingVisionCounts`后处理**：仅在人数状态=uncertain/conflict且助手实际写出≥2的精确数字时触发，移除该数字，按WD14证据补`multiple girls/multiple boys/people`；notes写软件校正。旧停云冲突标签+`1girl,solo`不被修改，普通一致单人也不动。
4. **caption-only可核查提醒**：重写助手规则要求caption单独提到而WD14无支持的小配饰/服装/餐具/具体物件不写prompt。源代码复测E后不再出现`spoon/silver spoons/blue container`；F仍可能抄`black rimmed glasses`，未声称彻底解决。

### 复测与验证

- QA `qa-vision-fidelity.cjs` **28/28**：新增“普通对桌POV不注入蛋糕专属提示”“人数冲突强制移除3girls并补general people tags”“旧停云单人/foot guard不受人数校正误伤”“普通单人不变”“标签预算256接线”等。
- QA `qa-vision-people.cjs` **18/18**、character51/51、prompts10/10等旧通过；旧flow20/24、appearance4/5仍为既有失败基线。
- 使用修改后的源代码，0.3.59同图B/E/F及历史停云/新蛋糕图再次实际跑识图→助手：B输入129标签，最终无`3girls/4girls`精确数，保留`multiple girls/multiple boys/people`；E去掉误读勺子且不再收到蛋糕专属行；F仍识别出主体/POV等主要特征；原始82标签停云及81标签蛋糕都完整输入，蛋糕仍产生POV/蛋糕/手机关系锚点。完整原始与复测证据分目录保存在 `generalization-0359-2026-12-22\evidence` 和 `generalization-fixlab-2026-12-22\evidence`。
- 最终打包复测又抓到一个细节：最初把泛化人数词追加在prompt末尾，随后`aiNormalizeDataObject`的76标签上限会把它们截掉；已改为在移除错误精确人数的原位置原地替换，补QA长prompt回归，重新构建后在最终0.3.60隔离实测B：129个识图标签全部进入、最终76标签、无`3girls`、同时保留`multiple girls / multiple boys / people`、notes有校正说明。
- 此版是泛化性/一致性小步，不是换模型后全面升级：A的少部分姿态/标签措辞、D的组合版面、E的飞镖/酒吧背景、F的caption眼镜误读仍是已知残余。

### 边界

无模型/LoRA/默认采样参数/metadata更改；未写入用户真实作品或配置；六张网络图仅本地评测，不打包进软件或Release。
