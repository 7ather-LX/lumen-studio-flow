# Lumen Studio Flow · 本地 AI 绘画工作台

完全免费、本地优先的 AI 动漫绘画软件。基于 Electron + ComfyUI + Anima，**所有生成都在你自己的电脑上完成，图片和素材不上传任何服务器**。

## 0.6.3 主要更新 · UltraReal 年龄/体型语义与去限制化修正

- **删除 v0.6.2 的越界限制**：移除 UltraReal 的“服装优先/删除 naked body”规则、`full clothing` 负向特判，以及额外堆叠的分屏/双联/多格/重复人物负向。用户的正向服装/裸露内容与负向偏好不再被软件按安全倾向改写；只保留 v0.6.1 原有单主体负向和必要单画面正向锚点。
- **删除全局成人化措辞**：v0.6.2 为纠正“五短”加入的 `adult figure / long graceful legs / one adult subject` 等词全部移除，不再把所有角色拉成高个成女。全身材质提示与负向也压缩：去掉 `shortened legs / oversized head / disproportionate limbs` 等会反向压制娇小角色的词。
- **年龄/体型语义分开**：当用户明确写 `loli / petite / small frame / short stature / baby / infant / toddler / adult woman / mature woman / tall / long legs` 等年龄或体型词时，UltraReal 不再把 `1girl` 擅自改成 `one woman`，而用中性的 `one female character` 作为人数主体词，保留用户自己的年龄/体型标签；主进程单人锚点同步中性。明确写萝莉时保留 loli 与娇小/青春体型词，不生成婴儿词；明确写婴儿/幼儿时不会附加 loli/petite，且追加多婴儿/多幼儿的结构性反群像负向；明确写成女/高挑/成熟时不会附加娇小/青春词。
- **官方角色体型提示**：对用户报告的蔚蓝档案娇小角色星野（`hoshino / takanashi hoshino (blue archive)`）与玛丽（`mari (blue archive)`）追加 `petite / small frame / short stature / youthful facial features`，并在单主体措辞中使用中性 `one female character`；用户显式写 `tall / mature / adult woman / large breasts` 等相反体型时不以角色提示覆盖用户请求。普通角色不会被全局缩小。
- **保留有用的 v0.6.2 修复**：跨画风触发词清理（@anifr/@Semi2realisti/fine-texture）、全身脚趾锚点缩短、手部保护、材质/五官引导、全身单画面锚点及真实系单脚/特写保护都保留；CFG 6、30 步、无 LoRA 的独立 UltraReal 路径不变。
- **负向清理只剔除直接反照片词**：只删 `real person / realistic human / realistic face / realistic lips / realistic nose / normal human skin / real skin texture / human skin` 等与 UltraReal 目标直接矛盾的完整标签；`western face / mature face / sharp jaw / heavy makeup / lipstick / nostrils` 等用户年龄/五官偏好不再被删除。仍保留有效的 anti-plastic 负向并做精确去重。
- **头发材质精细优化（目标：真人 cosplay 假发）**：按用户参考，头发目标改为戴在头上的真实 cosplay 假发——细合成纤维、哑光纤维、柔和光泽、可见单根纤维、边缘飞丝、跨越主发束散落纤维、略毛躁发梢、分层修剪发尾、纤维粗细微差、自然假发发际线/分缝。在 UltraReal 最终正向最末追加该专用发丝块；删除会压制自然分缕的 `clumped hair`，并删除与参考目标相反的反假发负向 `wig-like hair / synthetic wig`；只保留 `anime hair / cel-shaded hair / smooth ribbon-like hair / flat hair sheets / solid hair chunks / helmet hair / solid hair mass / hard plastic shine / overly glossy hair` 等针对整片动漫发束与硬亮塑料感的权重负向。结果发侧和发尾出现更多细纤维、飞丝与分层，原本整片平滑的“动漫丝带”感减弱；但 UltraReal 底模的长发轮廓仍比真人摄影更风格化，仅靠提示词不能完全消除，若继续深入需要另加发丝专用 LoRA/模型，本轮没有为此破坏独立无 LoRA 流程。
- **采样对照**：发丝实验对比 CFG 5 / 5.5 / 6、beta 调度器、dpmpp_2m、euler_a 和本地 `Anima_Detail_Tweaker` 0.5。CFG 对发丝几乎不变；beta/euler_a 把头发变成更平的整片；dpmpp 无发丝增益；Detail LoRA 有少量细节但未带来明显发质跨越且不属于 UltraReal 独立无 LoRA 依赖。因此最终仍保持 `er_sde + simple`、30 步、CFG 6、无 LoRA，只保留提示词侧的假发细纤维/飞丝优化。
- **物理可信光影**：在 UltraReal 最终正向尾部追加与场景匹配的光照描述——白天使用一个一致太阳方向、接地接触影与投影方向对齐、天空/地面反弹补光、曝光高光不过溢且暗部可读、自然色；夜景/室内/昏暗场景使用“一个一致光源方向 + 接地阴影/环境反弹光”低光版本，绝不把日光强加给夜景。保持用户指定时间、地点和色调；负向仅追加与物理曝光/投影直接相关的轻量权重 `(overexposed:1.35) / (blown-out highlights:1.35) / (clipped white highlights:1.3) / (washed-out skin:1.25) / (inconsistent shadows:1.3) / (floating shadow:1.25) / (flat lighting:1.25)`，不改变场景内容。
- **大众审美与防畸形（不按种族/肤色排序）**：UltraReal 正向增加 `naturally pretty face / balanced harmonious facial features / clear expressive eyes`，负向增加 `(ugly face:1.25) / (deformed face:1.3) / (grotesque facial distortion:1.25) / (cross-eyed:1.25) / (uncanny valley face:1.2) / (bad teeth:1.2)`，用于减少丑陋、五官畸变、歪眼、怪笑和烂牙等失败图；所有肤色/族裔按同一套美观与健康肤质规则处理，不写肤色等级、不写种族贬称、不把肤色当美丑标准。用户可在正向用正常、尊重的肤色/族裔外观词指定角色。
- **验证**：Hoshino 原用户 seed `907105307`、批量 3 张，v0.6.1 旧安装版生成的三张为成人化/脚部抢镜/肢体缠绕；v0.6.3 同 seed 批量 3 张均为完整单人站立、四肢正常、娇小身材、无巨脚/无分屏。Mari 同 seed 也由高个成人变为娇小体型。显式 loli/baby/adult 的字符串语义回归通过。证据见任务报告 `REPORT-v0.6.3.md`。

## 0.6.2 主要更新 · 插件现实模拟（UltraReal）材质、比例与构图定向优化

- **继续独立流程**：插件现实模拟仍是 `Anima_UltraReal_finetune_v3` 专用微调底模、无 LoRA 的 legacy 路径；不并入 `style-tuning.js` 的共享非 legacy 管线，精细质感、现实模拟、半现实模拟及全部其他画风流程不变。新增的 UltraReal 专用净化/材质规则独立放在 `app/renderer/ultrareal-tuning.js`。
- **清除跨画风污染**：UltraReal 不再继承 `@anifr`、`@Semi2realisti`、`@skintextureV1`、`fine-texture` 等精细质感触发词；若复制来的负向包含 Fine Texture 的反照片约束（`real person / western face / realistic lips / realistic nose / normal human skin` 等），只对 UltraReal 剔除这些直接冲突词并去重，保留用户的有效负向。
- **脸部、发丝、皮肤与服装材质**：UltraReal 增加专用自然材质约束，负向加入塑料皮肤、瓷蜡/玩偶皮、塑料发/假发感、头盔发、硬亮胶质发、变形脸与不自然比例等；正向强调自然对称五官、真实皮肤细纹/毛孔、独立柔软发丝与自然发丝光泽、布料织纹/褶皱及服装原色。全身使用较短材质标签，避免长段“比例表”术语触发双联参考图；中近景使用自然语言核心描述。
- **比例与构图**：全身边框不再叠加旧版数百 token 的巨型脚趾/脚背权重锚点，改为一条短的普通脚部结构提示，保留手部保护；同时保留单人/连续全身画面锚点。只清除“服装 + 裸体”并列时的裸体冲突（保留服装），不改变其他独立内容约束；显式果冻/金属等特殊皮肤创意不被自然皮肤标签覆盖。
- **验证**：用户三组提示词、同 seed、低像素与质量档实出对照；第一组从旧版低像素巨脚/比例异常恢复完整单人全身，第二组白泳衣/蓝开衫/蓝长发稳定，第三组安全变体（去掉裸露要求、改为白衬衫）恢复自然肤色、白色长袖、马耳/棕发与正常脸部，不再出现旧版蓝皮怪异脸。第三组不复测裸体版本。完整结论、对照图、哈希与发布附件见 v0.6.2 报告。

## 0.6.1 主要更新 · 真实模拟系列修复

- **UltraReal 隔离**：`插件现实模拟`（UltraReal 微调底模）不再继承设置里的旧 `25d_anima_v1` 等全局/手动 LoRA；风格强度滑杆禁用并显示 0，元数据真实记录实际加载的 LoRA。另修复粘贴 `PROMPT: ... NEGATIVE: ...` 时 `@2025 score_8` 追加到负向段、随后被拆分进 negative 的问题；现在触发词只在正向末尾出现一次。
- **保留真实系内容**：现实模拟/半现实不再按“英文至少 4 词”丢弃短 tag，`light blue collar`、`red ribbon`、`heart-shaped pupils`、`purple fingernails`、`holding black hair styling tool` 等内容全部保留，只清除 2.5D/赛璐珞/柔光/油光等冲突画风包装。
- **脸部+脚部近景不再被改写全身**：真实系人体保护遇到明确特写构图时不再把 `close-up` 替换为 `full-body shot`、不再强塞“恰好两臂两腿”；脚部保护不再凭空添加高跟鞋、覆盖已有 `from side`/手持物。真实系单脚近景改用单只可见脚的解剖锚点与第二只脚负向，不再追加 `two feet, ten toes`；普通双脚与全身 squat 场景仍保留原保护。非真实系插画/2.5D 继续使用原锚点。
- **元数据修正**：现实/半现实/精细质感的多 LoRA 栈与 UltraReal 的空 LoRA 现在如实写入作品 JSON；不再把配置里存在但实际未加载的 25D LoRA 记进去。
- **验证**：使用用户提供的 Tingyun 提示词与 seed `1651099246`，在相同本地工作流下对照修复前后：896×896 低像素三画风及 1472×1472 质量档（1280 + Hires 1.15、30+10 步）。修复后现实模拟恢复蓝领/红结/心形瞳/紫甲与手持工具；UltraReal 的 LoRA 为空、触发词位于正向最末且负向无触发词。残余脚趾/服饰细节仍随模型与 seed 波动，详见任务报告。
- **文档/QA**：`docs/STYLE_TUNING.md` 新增第 6 节；新增 `qa-realism-fidelity.cjs`，并更新真实系、袜类、视觉脚部保护与帮助手册回归。完整结果、哈希与发布附件见 v0.6.1 报告。

## 0.6.0 主要更新 · 画风保真重构 + 画集时间混排

- **根因修复**：旧普通出图会强制追加赛璐珞默认词；没有专属 LoRA 的画风会继承设置里的旧 `25d_anima_v1`（强度 0 还会被 `||1` 变成 1）；提示词编译器与故事草稿也可能残留旧画风词；文生图的 KSampler 实际固定 `denoise=1.0`，重绘仅参考图生效。0.6.0 将新画风改为专属调参与专属收尾，不再继承手动 25D LoRA；相关规则集中在 `app/renderer/style-tuning.js`，完整参数表见 [docs/STYLE_TUNING.md](docs/STYLE_TUNING.md)。
- **黑白/线稿是真正黑白**：`manga-bw`、`lineart` 清除彩色/水墨/赛璐珞冲突词并追加黑白墨线、网点/排线 finish；出图后由 `app/style-finish.py` 做本地强制灰度收尾（实测最大通道差=0），不再出现黑白画风输出蓝/橙彩图。`app/style-finish.py` 已随安装包 extraResources 交付。
- **水墨改名“水墨淡彩”并重做介质**：权重前置做 `sumi-e`/传统水墨，加入湿笔晕染、枯笔、墨滴、宣纸纹理、留白与少量矿物淡彩；场景实测为山岚水墨，人物实测为墨线衣纹+湿墨飞溅+淡彩，名称不再对应赛璐珞或线稿。重绘范围扩至 15%–97%，强媒介画风参考图重绘 82%–97%，Q版 97%；纯文生图不受重绘滑杆影响（界面已明确标注）。
- **全画风审计**：28 个画风全部实出对照。修正 `anima-base`/`anime-cel` 输出写实照片（补回大眼日漫脸与柔和/平涂赛璐珞）、`cyberpunk` 皮肤整片品红（改自然肤色+霓虹轮廓）、`ririko-cel` 的 `detailed toes` 引起足部特写（删除并禁止 2.5D 油光）；`mushroom-moe`/`bilibili-cel`/`bilibili-moe` 增加专属收尾、负面与 Anima 基础底模+原 LoRA，分别稳定为圆润萌系、平涂赛璐珞、2D 萌系；`retro`、`pastel`、`lineart`、`ukiyo-e`、`chibi`、`cinematic`、`illustration` 与各自演示图对齐。2.5D 厚涂/柔光/现实模拟系列等 11 个已知稳定画风保持旧流程并做基线回归。
- **AI/故事链路**：本地提示词编译器不再硬编码“每张默认赛璐珞/film still”，按当前锁定画风注入 `CURRENT_STYLE_GUIDE`；渲染器 AI 清洗、故事关键词编译、主进程生成前清洗三层均调用同一调参表。历史脏提示词里混入的其他画风词会在生成前净化，内容/角色/重复身份不被破坏。
- **故事画集不再永远置顶**：作品栏故事卡与散图按最新画面 mtime 统一倒序混排（分页再排），新增“只看故事画集”按钮；只看模式下隐藏散图专属批处理，批量全选只选故事，故事卡点击/逐张查看/整册原图拖出/删除均保留。主进程给故事组返回 `mtime`，`storiesOnly` 时不读取散图大文件。
- **验证**：新增 `qa-style-fidelity.cjs` 5/5、`qa-gallery-timeline.cjs` 3/3；真实桌面 UI 输出 app→磁盘 JSON 实证 28 个画风；黑白图像通道差=0、水墨场景/人物、赛璐珞/赛博/四个 LoRA 画风参照与修正前后对照见任务报告。参考图重绘实测 82%–97% 梯度；纯文生图与故事主线使用固定 seed 对照。

## 0.5.0 主要更新 · 高清原图多选拖出 + Lumen 手机伴侣（Android）

- **拖出的都是原图**：新增`app/file-drag.cjs`仅接受outputDir内真实图片、去重，`flow:files:start-drag`调用Electron39 `event.sender.startDrag({files,icon})`原生多文件拖拽。普通作品卡：未勾选拖自身原文件；已勾选拖当前选中集合，不再使用显示用的520px缩略图。归档新增`galleryDragBar`“拖出已选N张高清原图”，可混合选散图和故事画册。故事卡新增`⣿拖出全册N张原图`，无需点详情，一次发送所有候选/旧版/当前稿的原始文件。逐张查看器：大图可拖；页脚可拖当前/整册；批量管理选中后出现“拖出已选原图(N张)”。主进程记录最后drag路径供诊断。
- **Phone Bridge桌面服务**：新增第12项“手机互联”、`companion-server.cjs`只读HTTP（绑定随机端口，仅GET列表/媒体/静态页；256位随机Bearer令牌，无编辑/生成/删除）。默认关闭；关闭/重启即作废。二维码是`lumenphone://pair?...`，内含当前首选地址、令牌、局域网备用；桌面显示地址/复制App链接/浏览器备用链接。
- **跨网络方案**：本地WiFi直连＋电脑主动出站HTTPS临时隧道。优先Cloudflare Quick Tunnel（官方cloudflared 2026.12.2 Windows amd64，SHA256核验后作为extraResource随安装包）。若Cloudflare临时返回429/不可用，自动回退Windows内置OpenSSH到Pinggy免费匿名HTTPS隧道（约60分钟）。不依赖手机和电脑同WiFi、无需公网IP/端口转发；依赖电脑能访问隧道服务，关闭即失效。构建环境实测Cloudflare429→自动切Pinggy并拿到公网URL，但该环境出站代理未能完成对公网URL的回访，因此不宣称已做真实异地手机端到端测速；方案/代码/隧道就绪状态均已实现，用户网络需实际验收。
- **Android APK**：新增`mobile/android`原生Java项目（无AndroidX依赖），产物`Lumen-Phone-0.1.0.apk` minSdk29 target35/version0.1.0（APK与桌面安装包一并附在 GitHub Release v0.5.0）。WebView只读外壳：内置中文说明、扫码（Camera1+ZXing核心，运行时相机权限、支持系统扫描lumenphone深链）、粘贴配对、重试/局域网回退；MediaStore原图保存Pictures/Lumen、整册逐张进度；WallpaperManager设主屏/锁屏/两者；原生Back处理帮助/看图/相册层。红米K80 Pro/澎湃：configChanges旋转不重建、竖横屏动态视口/安全区/独立紧凑布局、大图contain与箭头保持可点。
- **真实验证**：真实UI拖拽按钮选择计数：普通2→已选2张；再选B画册12张→已选14张；main group dragPaths12均真实PNG。查看器图片draggable true，整册12/已选2chips正确。CDP合成鼠标拖拽曾触发原生drag并阻塞主进程，说明原生通道被调用，但自动化不能代替实体鼠标完成微信投递。手机Web用Edge竖412×915/横915×412实测：独立作品3、故事13、画册6正稿、缩略图/原图768×1024解码、下一张、帮助977字、错误令牌401提示；无横向溢出，landscape图框[342,51,573,359]在head底47/foot顶363间。修复了两处实测发现：手机箭头:active变换覆盖translateY(-50%)导致点不中；管理态选帧不更新主图/loading残留。APK用真实Android SDK aapt2/javac/d8/zipalign/apksigner构建签名并通过verify/对齐检查；没有连接真机，因此相机扫码、MediaStore、WallpaperManager与澎湃实际安装未冒充真机验收。
- QA：`qa-phone-bridge.cjs` 5/5（拖拽路径安全、只读鉴权、API原图字节、令牌轮换、移动/安卓约束）；原有core36/36、local11/11等全部保持。

## 0.4.6 主要更新 · 收藏单张为独立插画 + 批量删除 + 旧新版本并列标记

- **收藏为独立插画**：作品栏逐张查看器顶部`☆ 收藏为独立插画`，主进程把当前有效候选复制成新`illustration-*`文件，写独立JSON：像素字节完全一致、`savedFromStory`记来源项目/页/候选/seed/是否旧版，移除`storyStudio/storyProjectId`等分组字段。关闭查看器后作品栏多一张普通散图“独立插画 · 故事 · 第N页”，说明区显示FROM STORY。同候选去重，重复点返回alreadySaved；原故事文件保留，删除副本不伤源，删除源故事不伤副本。
- **故事画册批量删除画面**：查看器`批量删除画面`进入管理态，点击大图或底部缩略画面勾选多张（当前稿/备选/旧版均可），`删除已选(N)`二次确认后永久删所选PNG、JSON、缩略图、隐藏记录并更新项目候选池；故事文字与其他画面保留。删采用稿回退到其他当前稿；当前全删只剩旧版则标待更新。独立插画副本不受影响。
- **作品栏批量删除**：故事卡新增复选框，与普通散图复选框统一计数、可全选混选；“删除选中”一次删除选中普通文件及选中故事的全部作品文件，故事项目文字仍保留。单个故事卡删除、普通散图详情/批量删除、独立插画单独删除均保留。
- **旧版不覆盖不隐藏，并列显示并特别标记**：每候选取`sourceRevision`、`outdated/supersededAt`。编辑提示词/故事逻辑后旧图显示旧版；下次成功生图时旧候选保留并标旧版，新批次自动成为采用稿（非旧版），封面/选图优先新稿，旧版不误当当前稿。Archive查看条/版本徽章/故事候选池/film黄色虚线均标旧版本；卡片标“含N张旧版本（已标记，仍保留）”。未改词的同版本重抽仍是并列备选，不误标旧版。旧版实体确实占空间，现可管理态批量删除释放。
- 回归：core新增版本标记/回退清理/同版本重抽3项→**36/36**；story-local扩到**11/11**。真实UI：保存副本字节一致、去重；修改提示词→真实本地ComfyUI新生2张，旧稿保留标旧版、新稿自动采用、卡片3张含1旧版；查看器排列新稿当前→备选→旧稿；管理态选旧+备选2张删除后仅采用新稿存留，旧文件实际unlink；Archive混选1故事+1独立插画批删后文件消失项目保留、原故事12图仍在。详见报告。

## 0.4.5 主要更新 · 服装未收录不再中断关键词 + JSON/纯文本容错

- **真实走本地服装库**：每页`resolveCostumeGuide`对每个cast先查1747条本地服装目录：正式名/历史“分类·名”精确命中时，把对应英文作为参考。未命中是正常情况，把原文与“忠实翻译、保留颜色/款式/材质/层叠/配饰，不停止不省略不换无关条目”指导交给模型，不中断。旧版固定英文服装词表硬校验（误拒未知服装译法）已移除；明确未着衣物/浴巾等如实表达不强制补衣。
- **连续性/情节推断**：本页未写服装先看当前情节衣装线索（“换上泳装跳进泳池”→swimsuit）；否则回看最近前页的同角色真实衣着或情节线索（如之前换泳装，下一话没重提仍沿用）。前页未收录的定制衣装也保留原文延续；明确新换装优先；完全无线索请模型按季节/地点/动作合理推断，不再终止。
- **关键词JSON稳健性**：统一4次尝试，同时重试语法与语义问题；extractJson自动去围栏/说明、修复尾逗号/原始换行/截断字符串/括号；保留旧稿。若始终没有JSON，最后调用`keywords_plain`（不启用JSON grammar，仅要求英文逗号标签）并从纯文本/部分JSON恢复，本地包成draft标“[容错恢复]”；仍严格本地且模型不变。
- **批量不中断**：一页失败记录原因继续后续页，成功页即时保存；最后提示成功/失败页，失败页可单独重跑。重试/恢复不覆盖既有好结果。
- QA：core新增服装库、未知服装、情节/前页连续、JSON修复、部分/纯文本恢复、容错提示共6组→33/33；local扩至10/10。真实本地HauhauCS 9B实测与发布信息见报告。

## 0.4.4 主要更新 · 作品栏就地逐张看图 + 故事画室大图审稿

- **作品页不再被迫跳转**：点击连环画卡直接在Archive打开全屏偏宽的大图查看层，单屏一张，标题/当前第X/N张/页码/当前采用或候选号/seed可见。左右大按钮、键盘←/→、Home/End手动切张，首尾禁用；底部编号条一眼看全12张底稿，可点击实现任意跳转（如第2页候选）。点“编辑第N页”才进Story Studio并定位同页。
- **Story Studio大图模式**：从作品查看层进入的画册审稿默认wide，收起右侧关键词栏，胶片条变单行紧凑缩略条并自动滚到当前审稿主图；顶部新增“⛶大图逐张查看”“收起大图并编辑关键词”“‹上一页/下一页›”，大图模式←/→可逐页手动切换。大图查看按钮也复用同一逐张查看层并定位当前页；退出wide恢复原关键词编辑栏。按钮只改变查看/选择，不触发生成。
- **普通单图详情**：在已加载普通散图列表内增加上一张/下一张、计数、键盘←/→与Esc；输入备注、选择控件时不抢方向键。查看范围不混入连环画底稿。
- **缩放自适应**：实测应用fontScale1.2（body zoom）下用`--ui-vw/vh`修正查看层逻辑尺寸，卡片/图片/左右箭头均落在视口内；修复了查看层溢出、下一张按钮在屏外的问题。真实UI实测按钮/键盘/Home-End/编号跳转/进入目标页/宽屏切换/普通详情全通过，0 page errors。
- QA：qa-story-local扩为9/9；核心27/27、其余回归保持。详情/截图/发布信息见任务报告。

## 0.4.3 主要更新 · 已选本地无审查AI、缺图补画、删除作品

- **没有切到千问435B**：实机主线配置为此前选定的 `F:\novel\lumen-local-ai\model\Qwen3.5-9B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf`（约5.2GB）＋`F:\novel\lumen-local-ai\runtime\llama-server.exe`，通过本机llama.cpp推理；仓库/程序没有435B权重、下载或加载路径。v0.4.3把空的硬编码回退从旧heretic路径改为该已选无审查9B，并在启动前显式拒绝文件名带435B的配置；故事画室顶部动态读取`llmStatus`显示真实模型/runtime。不会覆盖用户已有配置或擅自换模型。
- **成册审稿缺图**：新增`flow:story:image-exists`轻量stat；主审阅图/胶片/候选池/待办/页数只算真实存在的文件。PNG被外部删除后，旧候选记录自动忽略，显示“图片已被删除或找不到”，无空img/空候选；缺失满意稿取消保护；点“一键重新生成本页”或顶部补画待办可本地重生成并自动采用新图。修复并发读取缓存导致生成回来的第一张偶发不显示；真实本地ComfyUI补画2候选成功。
- **删除作品**：故事聚合卡右上角“删除作品”，确认后永久删除该项目名下全部PNG/JSON/缩略图（含旧缺失记录），故事项目、大纲、关键词保留可重开补画；普通散图详情/批量删除保留。实测确认后仍可`storyLoad`项目，但归档不再出现；缺图页/已删页能被正确统计。
- QA：新增来历/缺图/删除静态契约，`qa-story-local`扩为8项；其他回归保持。

## 0.4.2 主要更新 · 严格本地、长故事与作品栏故事聚合

- **作品栏不再刷屏**：同一故事项目的全部页面和所有候选（含失败/重抽保留底稿）在“作品”只显示一张封面卡片：`连环画 · 多页合一`，标页数、合并底稿数、有图页/满意页。点卡片直接进入该故事画室「画册审稿」；原有单张图照常逐张显示/批量选择。输出文件不删除不搬走，新增写盘metadata `storyProjectId/storyProjectTitle/storyPageId/storyPageTitle/storyPageNumber`；旧v0.4.x故事输出由项目store索引识别归组，不要求用户先迁移或重生成。实测隔离库中B的12张底稿合并一项，普通散图0；点开正确进入6页画册审稿。
- **严格本地硬校验**：故事大纲/关键词每次调用前确认`llmMode=local`，main进程在external分支前硬拒绝`storySchema`调用；故事生图仅允许local ComfyUI，external API引擎在`flow:generate`入口被拒绝，提纲/关键词/页面不会外发或降级外部。UI常驻“严格本地·文本与图片均不外发”徽标；候选metadata记`provider=local-comfyui`。普通创作页自己的外部配置不受影响。
- **最长120页（原24）**：新建页数选项3–120或大纲自定义；>6页自动分批，每批≤6页。首批建立标题/角色/开篇，后续带滚动前情摘要（最早3页+最近10页摘要/衣着/临时状态）和角色事实，只写本批范围。逐批自动保存，单批失败保留已完成页，可继续编排从未完成处续跑。多页（>8）默认折叠，只展开需编辑页；关键词/审稿支持长列表，逐页关键词/生图本就持久化可暂停续跑。`MAX_PAGES=120`不是质量保证，50页CPU文本规划需较长时间，推荐GPU并分卷。
- **创意与安全边界**：未移除未成年保护、未默认启用NSFW标签、未降低年龄确认；减少失败的办法是分批、断点续跑、合理输出预算与可恢复重试，而不是放宽这些边界。正常SFW角色（包括《蔚蓝档案》）仍可创作；仅成人标签用于未成年相关故事时拒绝。
- **QA**：qa-story-core扩至**27/27**（120页上限、≤6分批、续批稳定ID/前情与状态、50/120页序列与重开、local provider）；新增qa-story-local **5/5**（严格本地静态契约、Archive聚合/打开入口、长故事续跑/折叠、安全边界仍在）。真实隔离UI：50页折叠夹具打开29ms、50 collapsed/0 expanded→展开后49 collapsed/1 expanded、关键词/画册50卡；external LLM与API generate被main硬拒绝；真实7页两批生成结果见任务报告。

## 0.4.1 主要更新 · 故事画室多画风、串色修复与资料库

- **修复隐藏串色 bug**：v0.4.0把史莱姆的`translucent blue jelly body / glossy / big eyes / no limbs`平铺进澜灯全局身份，实际B第4页澜灯脸手变蓝。v0.4.1将AI生物外观移出人类身份块，只在末段独立非人从句出现；末尾重申正常人类肤色/实心不透皮肤/正常手部，并注入蓝皮肤蓝手蓝脸蓝手套body paint、人史融合、红史莱姆/球长眼睛/史莱姆穿衣服等负面。同seed303834159原蓝色失败图与修复后正常肤色图并存对照。
- **多画风真实适配**：发现故事草稿错误继承旧全局配置LoRA25d_v1及2.9B预览。按普通创作规则显式传递风格自带UNet/LoRA/栈：anime-cel/2.5D普通用anima-base，painterly用25d_v4@.55，bilibili-25d专用LoRA，25d-lora v4，target25d v5，real-sim base+3栈，semi-real 2.9B预览+3栈，ultrareal UltraReal_v3；主进程故事任务不再回退旧config.lora且跳过会与2.5D/真实系冲突的旧动漫默认尾词。真实系用自然外观短语/成年女性权限，防止模型把澜灯改年龄/性别；2.5D删赛璐珞冲突、Midjourney伪参数。新服饰要求校验减少漏画衣物。
- **真实10档出图验收**：用最难B第4页（成年澜灯举红球+蓝史莱姆），每档保留全部候选并择优。anime-cel通过；2.5D六档多数可用：厚涂择优正常、柔光手部透视需审、painterly改词重抽后正常着装肤色、bilibili-25D通过、25d-lora/target25d候选择优可用但有时红球异变或史莱姆肢体漂移。真实模拟更像3D/CG且史莱姆常长尾/触手/人形，UltraReal择优是真实成年女性+圆蓝胶质但另一seed变人形小怪；写实三档对非人复杂互动仅属有条件支持，不能保证每seed正确。未把这些限制藏起来。
- **资料库接入**：大纲页搜索角色库加入档案；每页动作/姿势库1439条、服装库1747条可搜索选择，仅所选条目注入本页关键词并保留英文参考；NSFW标签库默认关闭，需确认成年人虚构手动勾选，含未成年词拒绝开启，取消即清空。画册审稿直接调候选张数。
- 核心QA增至22/22；所有旧测试保持通过。详见 `RELEASE_NOTES_0.4.1.md`。

## 0.4.0 主要更新 · 故事画室（本地无字连环画）

- 新增一级入口「故事画室」与独立模块（story-core / storybook / story-store），不挤进聊天框。本地、无云调用，项目保存在应用数据 `story-studio/<id>/project.json`，自动保存+历史版本备份，可导出/导入项目 JSON，不修改真实用户原有作品库。
- **结构化大纲**：本地 Qwen 使用与关键词助手分离的 `storySchema=outline` JSON grammar（旧grammar只允许七字段，导致模型根本不能输出pages）。依据用户原创角色事实（澜灯 canonical+渐变蓝青短发/呆毛/异色瞳/圆框眼镜）生成分页情节、节拍、服装/临时状态、场景/光线/动作/表情/镜头；AI 误列为角色的服装道具会被过滤，用户故事明确提到的非人生物（中文史莱姆→Blue Slime）保留。页卡逐字段可编辑、节拍拖拽换页/←→移动、页面增删/排序/锁定、撤销重做、标题保留用户手写。
- **连续性与过期传播**：权威角色事实全册共享；上游改动使该页及后续关键词标待更新，已有候选图仅标过期而不删除，满意稿不自动重画。每页最终提示词可手改/优化预览；角色外观+画风锁定注入；截断关键词拒绝重试。
- **成册与局部返工**：逐页真实ComfyUI生成；每页独立候选池、采用、设为/取消满意稿保护；换种子/沿用上次种子只重画选中页，1–4张候选批量返回；旧候选永不覆盖。暂停在当前页完成后生效，可继续未完成页；失败可重试；只读用户满意稿。
- **真实本地验收**：A 澜灯游泳5页全部生成，衣着/湿发/黄昏连续；第4页改词重抽2张，选更自然候选并保护旧候选。B 澜灯和史莱姆6页全部生成且每页双主体绑定；初稿第5页肢体融合，手改关键词明确分离双主体后重抽2张明显改善、采用较自然候选；第1页重复史莱姆仍无法靠提示稳定修复，如实保留为模型局限。纯逻辑 QA `scripts/qa-story-core.cjs` 15/15、手册 QA7/7与既有回归通过。

## 0.3.71 主要更新

- **修复“同一角色的两个不同衣着版本被画成两个人”**。真实本地 AI 复现发现三层原因：①“画两个澜灯”的数量词前缀不被强名称识别，角色事实为空，小模型把原创澜灯误猜成 `lan deng (genshin impact)`，编造白发双马尾紫瞳；②服装描述“水手服/红领结”又被额外 resolver 当成角色线索猜成另一作品角色，进一步污染外观；③即使输出同角色重复，AI 后处理/最终工作流去重也会把 canonical 与稳定外观压成一次，扩散模型便把两套服装分给两张不同的脸。
- 修复：中文/英文数量词前缀纳入强名称语境；显式实例数写入 `INSTANCE_COUNT/SAME_CHARACTER_REPEAT`；已识别角色和服装长句不再交给小模型猜名。AI 系统提示新增同角色多实例规则、左右服装绑定与自检；后处理按实例重复 canonical+全部稳定外观，并剔除虚构角色变体；最终主进程在全局去重后依据 `repeatIdentity` 重建逐实例锚点，普通标签仍去重、衣着标签不被改写。仅当原始提示词重复同一带括号 canonical 时生效，不影响普通单人/多角色。
- 真实验证：旧 AI 输出→白长发紫瞳水手服少女，完全不符原创；修复后真实 AI 返回 `lan deng (lantern in the deep)`×2、work=lumen studio flow、两套服装分组，最终 built prompt含 canonical×2 与 11 个稳定外观×2。实际 Anima 基础两张 seed（424242/424243）都是蓝青短发的澜灯形象、圆框眼镜、异色瞳，左白水手服右黑哥特裙；2.5D柔光 seed515151 也保持蓝发/眼镜/异色瞳与左右衣着。模型仍有随机性，不能承诺像素级复刻。新增 `scripts/qa-duplicate-character.cjs` **6/6**；旧 character-matching51/51、overlay9/9、traits6/6、style-batch8/8、style-packs6/6。
- 图文教程新增4.5节，内置帮助同步；v0.3.70可选扩展、v0.3.69预检/数量、v0.3.67像素、v0.3.66高清化保留。

## 0.3.70 主要更新

- **画风扩展可按需随部署安装，也可之后补装**：核心仍约7.8GB、15种基础画风。部署窗口新增可选分档（推荐基础LoRA约1.20GB默认勾选；UltraReal底模约4.18GB、半现实Anima2.9B+40层LoRA包约6.28GB、Galgame MeinaMix包约3.55GB默认不勾），也可从设置→画风扩展管理…对已装环境补装。全选新增约15.2GB，磁盘建议预留30–35GB；CPU设备明确提示大底模很慢、不建议默认选择。
- **可靠下载**：复用流式curl多源/断点续传/90秒无速度换线；官方HF大文件走hf-mirror→huggingface；项目自训与经许可的小LoRA由Release资产提供。每文件固定字节大小+SHA-256；已完整文件跳过、坏文件重下/换源、失败保留部分可续传；扩展失败不回滚已就绪核心。成功后自动重读模型清单，缺依赖标记消失解锁对应画风。权重未内嵌安装包，安装按需流式下载。
- 新增 `qa-style-packs.cjs` **6/6**：四档尺寸/共享文件/解锁数、每文件SHA-256/HTTPS/来源；主进程IPC/preload/extraResource/两入口默认值/失败续传文案。模型来源、校验和与下载地址均在 app/style-packs.json，解释见教程5.6、内置帮助与发布说明。

## 0.3.69 主要更新

- **修复全新部署选择“精细质感”等画风直接报 ComfyUI 400**：新装只下载基础 Anima 底模、Qwen 与 VAE；28画风中15种可直接用，另外13种需要可选 LoRA、专用底模或 Checkpoint。现在界面读取运行中的 ComfyUI 实际模型清单，给缺失依赖的胶囊标金色“缺依赖”；点它不会切换画风或提交生成，而是保持原安全画风并在画风下方/提示中列出缺失文件。旧状态或自动识别若指向不可用画风，会明确告知并回退到可用画风。主进程在提交前再次校验 loraStack、单 LoRA、Checkpoint、专用底模，返回中文可读错误，绝不把必失败工作流送进采样器。
- **修复显式数量被性能档静默改成1张**：删除低显存档对 batch 的覆盖；自动/快速/质量/低显存/自定义都只影响各自底模/Hires回退，数量1–10始终按用户滑杆取整限幅并透传。低显存档选项和性能提示不再写“单张”，改为“数量仍按滑杆”。例如 CPU 自动落到低显存、数量设3，会实际返回3张（更慢，但不再偷减）。原 v0.3.68 文档中“非自定义固定单张/接管批量”的描述同步纠正。
- 新增 `scripts/qa-style-batch.cjs` **8/8**：依赖解析覆盖28画风实际覆盖、新装15可用/13缺依赖、完整模型库28可用、未知/API不误报、UI主进程双防线、性能档不含batch、1–10数量保留与文案信号。真实隔离验证：CPU伪装代理只暴露基础三件套时13枚胶囊被标注、点击精细质感不切换且列出三LoRA、四种非法 payload 被主进程预检拦截且 `/prompt` 收到0次、切回 Anima基础 后自动低显存档请求 batch=3 实际输出3张768×1024 PNG且每份元数据 batch=3；完整本地运行环境仍正确显示28种可用。图文教程新增该实拍提示图与依赖表，内置使用说明/教程/README/发布说明全部同步为 v0.3.69。

## 0.3.68 主要更新

- **内置使用说明全面重写为可折叠速查手册**：原“9条旧说明”改为10个专题、6个教程专项直达按钮；覆盖三分钟上手、安装部署每个按钮、提示词/28画风/标签、画幅与高低像素表、性能档与Hires10步、三种参考图、输出/作品/详情批量操作、高清化引擎与自然保纹理、参考/提示词/训练工具、AI写词、设置、低配/真实系/手脚稳定和故障排查。界面同步加宽到900px并重新排版。
- **图文教程重做为20章离线图文手册**：从旧321行升级到完整单页手册（21个section、20+章、19张本地图、22,000+字可见正文）。新增实拍界面截图：创作页/提示词/标签/画面/参考/输出/作品/详情/高清化/四工具拼图/AI/设置/工作流，以及真实系水渍保纹理新版对照图；保留步数/CFG/重绘历史对照图。带目录实时筛选、滚动高亮、快速路线卡、响应式手机布局与打印样式；内置说明的“低配电脑路线/真实系/高清化/下载与部署”等按钮可直达对应章节（校验并打开 file://#section）。
- **清理过时文案与误导**：修正 F盘硬编码默认、旧性能档阈值与“512×768/16 steps”、“参考/训练文件只在本机F盘”、构图档位旧尺寸、自由提示词vs结构化说明；新增“旧版局部修正已取消、精修下拉不代表自动修复”的边界说明。生成时Hires复选框现在与真实生效值同步：自动质量档显示已勾选并灰显，快速/低显存档灰显关闭，低像素档强制关闭，自定义且高像素时才可手控；实际生成逻辑与0.3.67一致。
- 新增 `scripts/qa-help-handbook.cjs` **7/7**：HTML标签闭合/无重复ID/锚点全有目标、19张PNG存在且有效、全部28画风与按钮/尺寸覆盖、两套文档含像素档+Hires10步+高清/下载新知识、旧文案清除、Hires真实状态规则、教程锚点桥接接线。Edge headless真实渲染：19/19图片加载成功、零页面错误、目录筛选“像素”正确只剩高/低像素章节、#upscale滚动到正确位置、430px手机无横向溢出。

## 0.3.67 主要更新

- **同一画幅可选高/低像素，默认按电脑性能自动选择**：画面面板在画幅下方新增“像素档”。八种画幅各有高低两档且都保持画幅、尺寸为64倍数；低像素面积约为高档的41%–56%（例如3:4：高1152×1536、低768×1024）。实测在线12GB RTX4070 SUPER默认自动判为高像素；8GB及以下笔记本/NVIDIA、CPU或引擎离线自动走低像素。可随时手动高/低覆盖，选择会写入配置。
- **低像素档是真正的降载路径**：自动关闭 `Hires` 放大并省略其额外10步，不再仅缩小底图却继续跑高分辨率重采样。隔离实测（同一模型/8基础步/3:4，各生成一张相近的单人眼镜肖像）：低档输出768×1024、总步数8、Hires关闭、`pixelTier=low`；当前机器默认自动高档输出1328×1768、总步数18（8+10）、`pixelTier=high`，证明高像素路径保持而低档确实省去那10步。作品详情显示高/低像素与“低像素档免 Hires 10 步”，新元数据保存 `pixelProfile/pixelTier`。
- **其他电脑下载/部署加固**：部署目录不再默认硬写 `F:\LumenFlow`——留空时有可写F盘才用，否则回落 `%APPDATA%\Lumen Studio Flow\runtime`。ComfyUI GitHub 下载从单一直连升级为多条 GitHub 加速线路自动回退官方直连，支持断点续传、90秒无速度自动换线；运行时/模型/放大模型/本地AI全部固定官方大小与SHA-256，代理返回错误页、短文件或同长度坏数据会拒绝而不是误判完成。下载失败提示会保留“重试续传/导入压缩包”指引，不再与显卡性能或高像素不足混为一谈。可用 `LUMEN_GH_PROXY` 添加私有前缀。
- 新增 `scripts/qa-resolution-deploy.cjs` **6/6**：覆盖八画幅像素表/面积与比例、CPU/离线/4–8GB/12GB+自动档、低档Hires/10步/元数据/持久化接线、Node与PowerShell多线路与固定校验值、PowerShell5.1解析。独立本地HTTP回归6项全过：已有完整文件复用、HTTP500换线、同长度错SHA拒绝、半文件Range续传、全坏源抛错、自定义代理顺序。详见[下载与首次部署指南](docs/DOWNLOAD_AND_DEPLOY.md)。

## 0.3.66 主要更新

- **真实模拟系列高清化不再把水渍、湿润皮肤和织物反光勾成硬线**。旧流程默认优先动漫专用超分，随后在 RGB 上对称回叠原图高频并做全图线稿 USM，容易把水珠变成黑边空心线或过亮小刺；新版针对 `real-simulation`、`semi-real-simulation`、`ultrareal`、`fine-texture` 自动匹配通用超分模型（2x → `RealESRGAN_x2plus`，3x/4x → `RealESRGAN_x4plus`）与新的自然照片级保纹理。
- **自然照片级保纹理**：`app/preserve-texture.py` 新增 `photo` 模式——混回原图 35% 的低频与自然色彩，只从原图亮度域恢复水珠/湿润皮肤/发丝亮斑；降低暗边权重，取消 `EDGE_ENHANCE_MORE` 与经典锐化，仅保留限幅的轻量亮度 USM。旧 `classic` 路径保持，动漫/2.5D等其他画风不受影响。
- **自动与旧作品兼容**：高清化页的放大引擎默认改为“自动（写实作品用通用模型，二次元用动漫模型）”；生成元数据新增 `style`，旧作品没有该字段时从模型/提示词指纹识别四种真实系。高清副本元数据记录 `engine`、`finish: photo-natural-v2` 与 `upscaleStyle`，界面结果栏显示模型与“照片级自然保纹理”。`scripts/qa-photo-upscale.cjs` **6/6**通过；隔离实跑泳池样张默认2x输出2656×3536，逐像素等于选定候选，独立三类真实系验证也显示过锐与伪暗边显著低于旧版。详见[0.3.66发布说明](RELEASE_NOTES_0.3.66.md)。

## 0.3.65 主要更新

- **作品详情笔记/评分不再只靠浏览器缓存，并增加“有笔记”查找入口**。用户反馈升级后找不到几个版本前的笔记。只读审计当前正式profile：`Lumen Studio Flow\Local Storage\leveldb\000100.log`仍保存**11条笔记、1条评分**，对应图片全部存在；没有发现升级删除。以前只在画廊首60条/隐藏作品里翻找，5条在隐藏作品，另外的老作品要靠“加载更多”，非常不显眼。
- **本机持久备份**：新增`app/work-notes-store.cjs`，以图片文件名（不再依赖绝对路径）为key，以`lumen-work-notes@1`存到数据根目录`work-notes.json`；原子temp+rename写入并保留上一版`work-notes.backup.json`，主文件损坏可回退备份。主进程新增`flow:work-notes:load/save`、preload桥`workNotesLoad/workNotesSave`；笔记保存与星级评分同时写旧localStorage兼容缓存和新本机备份。
- **无痛迁移与恢复**：`hydrateWorkNotes()`在新版首次启动读取磁盘，扫描旧`lumen-note:<absolute path>`/`lumen-rating:<absolute path>`迁移为basename key；旧localStorage不删除，磁盘已有较新内容不回退。之后即使Chromium localStorage清空，详情页仍能从磁盘显示笔记/评分；移机/改输出目录后同名图片也能对上。清空笔记只去掉note字段，仍保留评分；清空两者才从本盘索引删条目但保留历史备份。
- **找得到旧笔记**：画廊新增`✎ 有笔记`筛选，跨“作品/隐藏作品”自动逐页扫描直到找到带笔记或已评分的图；普通画廊里对应缩略图右下角也显示金色`✎ 笔记`标识。保存成功toast提示已写入本机备份。详情仍只在本机处理，笔记内容不上传、不打印、不进入日志。
- 新增`scripts/qa-work-notes.cjs` **6/6**：首次保存/备份、轮换备份、更新note保留rating、清空语义、坏主文件回退、非法名拒绝、并发保存不丢条目、旧localStorage绝对路径迁移、localStorage清空从盘恢复、磁盘较新不回退、IPC/桥/初始化/筛选徽标接线检查。原有全套QA保持；最终成品用复制profile在隔离数据目录实测迁移/恢复/12条笔记筛选，再正式安装0.3.65并把真实profile的11条笔记+1条评分原样备份落盘（11/11、1/1一致），未改旧缓存笔记内容、无测试进程残留。

## 0.3.64 主要更新

- **用户的专属奖励：原创自画像角色「澜灯 Lantern in the Deep」正式加入角色库**。她在独立overlay的`newCharacters`中作为**唯一新增原创canonical**创建，不覆盖任何已有角色、不改用户自定义源；`tag = lan deng (lantern in the deep)`，中文名`澜灯`，英文名`Lantern in the Deep`，拼音`lan deng / landeng`，归属`work = lumen studio flow`。
- **澜灯外貌只写长相**：`short hair, blue hair, aqua hair, gradient hair, multicolored hair, ahoge, heterochromia, amber eyes, aqua eyes, glasses, round eyewear`。象征她的藏青星图长外套、衬衫、胸针、短靴、皮笔记本、鲸形发饰和发光小鲸均**不写入外貌tags**，以免以后生成时强塞衣服或道具；只靠墨蓝渐变青短发、长呆毛、琥珀/青蓝异色瞳与圆眼镜保持辨识。原创条目带`originalCharacter:true`、`curatedBatch:2026-12-23-personal-original-lantern`及用户授权来源记录，不参与普通词/灯笼等泛词匹配。
- 运行时加载：overlay的`newCharacters`仅在canonical不存在时创建，重复加载幂等；新增原创同样先合并再受用户appearance override最终管辖，并同步进`CHARACTERS`候选/幸运抽选视图。`qa-character-overlay.cjs`扩至**9/9**：验证她唯一、四条名称/读音真实facts均指向同一canonical、facts只有外貌无服装/道具、灯笼等泛词不误触发、原创硬门/旧40条/用户override均保持。
- 接续0.3.63：用户关闭应用后，已备份旧asar并把0.3.63安装到正式目录（SHA256 `83f9d61…950fe`，installed UI smoke v0.3.63/local first/28styles/40条overlay成功，无测试进程残留）。0.3.64在此基础上只增加澜灯的原创条目，真实系优化与既有数据保持。

## 0.3.63 主要更新

- **真实模拟系列专项：脚趾/脚底结构 + 单人多角色/额外肢体回归**
  - 0.3.62 同seed（2026122304）高难“仰躺分腿、双脚底向镜头、一腿白蕾丝过膝袜一腿黑渔网袜”实跑发现真实系的新问题：`ultrareal`脚底成团/白袜脚无分趾且疑似多出裸脚；`semi-real-simulation`直接生成**两个女人、每人一条腿一只脚**；`real-simulation`能维持单人但脚趾仍偏少/融合。
  - 根因之一：真实系渲染层把 `1girl/solo` 转成 `one woman/alone` 后，真实/半现实简写会漏掉 `one woman`，主进程反群像只认旧词，导致低权重真实模型裂成两位角色。现在真实系简写保留 `one woman/single adult person/alone`；主进程 `promptRequestsSingleHuman`识别显式单人词并前置加权 `two women/two girls/multiple women/duplicate woman...` 等防重复负向。
  - 真实/半现实/插件现实**画风默认CFG 4.5→6**（仅选择这些画风时由UI写入，仍可手动微调，不改用户手动设置、不修改采样器/模型/LoRA/步数/种子）。
  - 真实系脚部专项：仅在进行包脚袜类且明确脚/脚底等时，`ultrareal`与`real-simulation`追加自然语言真实足部结构句（每只脚五趾：一拇+四小、趾缝、趾垫、脚跟足弓、恰好两脚且都属于同一个人），负向最前加权融合趾/mitten feet/extra toes/third foot等；`semi-real-simulation`改用短加权 `(five distinct toes on each foot:1.45)...`，不塞长句，避免长句反而诱发双人。其它画风不做变动，普通不含脚部/包脚袜的提示不注入足部措辞。
  - **最终0.3.63构建实测**（同seed2026122304；有效提示确认CFG6，实际success/耗时约61s、62s、86s）：`ultrareal`从基线单女但白袜脚呈无分趾手套团块+疑似多出裸脚，变为单女、双脚趾垫更分明可辨；`real-simulation`单女、白袜脚由融合块变为可见趾垫和趾间隙；`semi-real-simulation`从基线**两个女人各露一只脚**恢复为**单一女性、同一人两条腿分别白蕾丝/黑渔网**，白袜与黑袜各见成排趾垫。确切五趾仍不是每张都能严谨数清，属于明显改善而非根治。
  - 额外压力种子`2026122305`：`semi-real-simulation`与`ultrareal`仍各为单一女性，没有再裂出第二人；但`ultrareal`该种子脚趾拉长、比例仍不自然，证明**防裂成双人已跨两seed成立，脚趾解剖质量仍依seed**。这些残余不隐藏；真实系手部本次只用通用weighted锚点，未单独宣称手部根治。

- **角色库首批40条独立中文/外貌overlay（按热度、可追溯来源）**
  - 新增 `app/renderer/characters-curated-zh.json`：不直接改 `characters.json`、`characters-extra.json`、旧`characters.js`生成源、`user-characters-source.json`及`character_aliases_extra.json`。运行时在读取基础库后合并、用户外观override最后生效；未知tag忽略，已有中文不覆盖，重复加载幂等。同步更新内存中的`CHARACTERS`视图，让候选/灵感与动态facts使用同一份库。
  - **40条**：各补中文名、经人工确认的中文别名、全拼/连拼（至少2种）、以及**仅长相的外貌tag**；外貌均来自原条目的已有物理tag再人工剔除服装/制服/配饰/手持物/角色身份/姿态词（如去掉shirt、jacket、uniform、gloves、ribbon、hat、scarf、stockings、weapon等，并去掉互相冲突的胸围等体态词）。保留发色/发型/瞳色/肤色/兽耳尾巴角牙痣等脸和身体特征；不再向生成注入这些角色的衣服描述。
  - 选角：按库内`pop`从高到低审计，跳过已被其它中文条目覆盖的同人重复项、已存在同名中文（如舰C版加贺/赤城/长门/爱宕/翔鹤与碧蓝航线同名、Fate贞德Alter等）及无法可靠确认译名的候选；首批只收中文精确冲突=0的40位，模糊同名留待后续专门消歧，不硬塞。
  - 来源：逐条`source_checked=2026-12-23`，39条中文名页来自萌娘百科（含重定向/命名空间页），1条华生·阿米莉亚来自中文维基条目；原始来源URL保存在overlay每条`sources`，不引入机翻批量。详细名单、校验状态和排除理由见内部`character-library-project-2026-12-23/BATCH-01.md`。
  - 覆盖提升：16,043条里中文`zh` **1,441→1,481（约9.0%→9.23%）**；新增40条有拼音与精选外貌。自动匹配新增中文全名40/40、连拼40/40通过；经冲突审计的短中文别名（如智乃、绘里、真姬、海未、奈叶）也可在完整句子强边界命中，原有白露误读、角色同名候选、原创硬门等回归保持。
  - 新增`scripts/qa-character-overlay.cjs` **7/7**：schema/来源/40条原库存在、仅物理外貌、别名与拼音无碰撞、真实加载/同步、用户override最终胜出、40中文全名+40拼音compact实际facts、短别名/泛词边界/旧库共存。`qa-realism-anatomy`扩至14/14；其它旧QA保持。

## 0.3.62 主要更新

- **脚趾/手指数量的结构强化**：按用户高难场景（躺在床、双腿叉开脚底朝镜头、两脚分别白蕾丝过膝袜/黑渔网袜）在0.3.61实跑复现：姿势基本对，但两只脚像没分趾的“手套状脚掌”，脚趾数量不可数，且两条腿都混入白蕾丝和渔网，异色异材质分工失败。
- **按证据启用、加权的足部/手部锚点**：新增 `applyDigitAnatomyGuidance`。脚部可见时追加明确五趾/大趾+四小趾/自然趾缝/趾垫/足弓脚跟/袜料包住每趾等正向描述，特别是 `(detailed toes:1.3) / (five toes on each foot:1.3)`；负向前置加权 `extra toes/missing toes/fused toes/mitten feet/featureless soles/webbed toes…`。手部出现且是可见/姿势焦点（张开手指、托腮、持物等）时才追加五指/拇指和四指/自然分开等描述及加权多指/缺指/融合指/多拇指负向。普通无手足提示不塞锚点，裸足不写“袜包脚趾”，重复调用幂等。
- **鸳鸯袜/异材质袜分工**：当提示明确 `mismatched/asymmetrical/different legwear` 或一边一种袜，追加“一条腿一种袜、另一条腿另一种袜”的关系锚点及 `matching legwear / identical stockings on both legs / layered stockings / double legwear` 负向。仅当确实点名白过膝袜+黑渔网时才用该组合的专属描述，红/灰等其它搭配用通用关系，不写死白黑。
- 实测同seed fine-texture基线→五种候选：仅加脚趾锚点可让趾垫更可辨但异袜仍错；仅加鸳鸯袜锚点可让一白一黑分开但脚仍成团；二者合并+加权后两腿异袜明确、脚趾从光滑团块变为多个独立趾垫，明显精进但**仍非每次都能精确数清五趾/完全自然解剖**。最终采用v4式加权标签锚点，不采用会过度放大脚底构图的长自然语言方案作默认。
- 0.3.61的袜类语义、NSFW服装扩展、POV/角色/脚部特写保护保留；未新增模型/权重，未改采样参数或metadata。

## 0.3.61 主要更新

- **修正“袜腿+裸足/裸露脚趾”的语义冲突**：Danbooru 定义 `barefoot` 是脚完全裸露；穿着袜子/过膝袜/连裤袜但不穿鞋应写 `no shoes`。0.3.60 遇到 `barefoot + white lace thighhighs` 时两个词都留在正向，且足部规则追加 `detailed toes / five toes`、现实系镜头保护追加 `bare feet`，导致白丝包腿但脚趾/脚掌裸露。0.3.61 在预览与最终提交前统一归一：有包脚袜类证据时把 `barefoot` 换为 `no shoes`，追加 `hosiery covering both feet and toes / stocking-covered feet / hosiery fabric fully enclosing the feet` 等包脚锚点，并把 `barefoot, bare feet, bare toes, exposed toes, toeless legwear` 放入负向；正常裸足单用、`toeless/footless/unworn` 明确露趾/未穿例外不改。
- **跨画风统一**：预览阶段28画风均检查。`real-simulation` / `semi-real-simulation` 的短词保留规则补上袜类，不再把 `white lace thighhighs / fishnet pantyhose / garter straps`等短tag简写掉而只剩 barefoot。现实系特殊镜头保护遇到包脚袜类时强制的脚部描述由 `exactly two bare feet...` 改为 `exactly two hosiery-covered feet...`；普通全裸足场景保持原样。
- **扩展异色/异类袜理解**：内置中文提示词映射新增灰丝、灰色过膝袜、肉色丝袜、渔网袜/渔网过膝袜、白色蕾丝过膝袜、蕾丝连裤袜、透肉/条纹/彩色/双色/红蓝紫粉绿黄橙棕丝袜；英文常用 `tights/stockings/fishnets/kneehighs/socks` 及彩色 `pantyhose/thighhighs` 也由统一规则处理。肉色使用Danbooru可核实的 `brown pantyhose, see-through pantyhose`（有透明感不会写成不透明棕袜）。
- **NSFW 标签设置 → 服装栏新增23个袜类选项**：白色/灰色连裤袜、黑色/灰色过膝袜、肉色丝袜、渔网袜/渔网过膝袜、白色蕾丝过膝袜、蕾丝/透肉/条纹/彩色/双色连裤袜及红蓝紫粉绿黄橙棕丝袜；保留原有黑丝/白丝/过膝袜/吊带袜/丝袜，无重复tag值。可搜索“灰”“肉色”“渔网”“蕾丝”等。
- **顺带修复 PROMPT/NEGATIVE 粘贴包装**：复现用户原串时发现应用只把 `NEGATIVE:` 之后从正向截掉，却未写入负向；NEGATIVE段被静默丢弃，`PROMPT:` 还残留在正向。现在界面对这种普通粘贴自动拆入正/负两栏，主进程也兜底析出负向和去掉PROMPT标记。若已将 `no shoes` 写在负向，而正向归一后语义是袜脚不穿鞋，会配对移除该冲突负向词。
- 0.3.57–0.3.60的识图/角色/解剖/脚部特写guard均保留；未改模型/LoRA/采样参数/metadata。

## 0.3.60 主要更新

- **泛化测试后收紧通用规则**：用6张网上公开SFW动漫插画（战斗姿态、祭典人潮、遮挡拥抱、多人连环拥抱、餐桌POV、虚化伸手近景）实际跑通0.3.59识图与写词；发现并修正了“120标签预算仍截129标签图”的残余、POV提示文字对蛋糕场景的硬编码泄漏、以及多人标签冲突时助手仍擅自输出精确人数的问题。
- **标签预算256**：B图WD14返回129个标签，120仍会丢9个；现在防御上限256（Qwen上下文充足）完整保留，普通图不增加开销。
- **POV提示动态化**：只有原始WD14确实有 `pov + holding food + cake` 时才注入“前景蛋糕归观看者/手机归主体”的专属关系说明；普通餐桌、伸手等POV只收到通用“观看者双手 vs 主体、只用实际标签”的规则，不再带蛋糕专属措辞。POV锚点仍只在真证据存在时追加。
- **人数冲突的确定性兜底**：当WD14同时含多个冲突数字（如3girls+4girls）且助手仍写成 `3girls` 时，后处理移除不可靠的精确多人数，保留/补回WD14支持的 `multiple girls / multiple boys / people` 并在notes标出软件校正；不改普通一致单人结果，也不动停云等已点名单角色的历史提示词。
- **更强caption-only警告**：明确caption单独提到但WD14无支持的小配饰/服装/餐具/物件不能写成prompt，只能notes标未确认。复测中餐桌图的“silver spoons/蓝盒勺子”误读被成功去掉；虚化近景图的“black rimmed glasses”仍可能被助手当成事实，已记作残余。
- 0.3.57–0.3.59的脚部guard、POV锚点、caption交叉纠错等保留；无新模型、LoRA或默认参数改动。

## 0.3.59 主要更新

- **复杂参考图不再截断关键识图证据**：WD14 可返回 80+ 标签，旧流程在结构重排后只留前48个，第一视角图的 `cake / candle / strawberry / happy birthday / pov hands / door / doorway / wide-eyed / tissue / blanket` 等重要尾部证据会被丢掉。现在保留最多120个完整去重标签（不再用48硬截），并把 POV、前景手持物、事件/动作/表情、门口/房间/床铺等叙事证据列为优先保留项。
- **第一人称 POV 与前景人物关系**：WD14 的 `pov + pov hands + solo focus + 1boy/1other` 不再被普通“1girl vs 1boy人数冲突”误判。新增 POV 状态：保留 `pov / pov hands` 和主焦点，说明前景双手/持物属于观看者，不把 1boy/1other 直接扩写成双人同床；提示词助手会明确“前景观看者端蛋糕、床上女孩拿手机”的角色-道具归属。
- **第一视角版面锚点**：当识图证据确有 POV 且前景持蛋糕时，最终提示词追加 `pov hands holding a birthday cake in the foreground`、`birthday cake held toward viewer`、点亮蜡烛/草莓等由已有标签派生的关系描述；手机证据只在已有独立前景蛋糕时归给 “the girl on the bed holding a smartphone in the background, looking at phone”，并补充通过打开门口观看的构图及惊讶气泡。只影响 POV 参考图，普通参考/写词不动。
- **纠错 caption 的白裙误读与蛋糕位置**：若 caption 写 white dress 但 WD14 有 `blanket / bed sheet + underwear/panties` 且没有 dress/skirt/gown，会提醒并改为 under a white blanket；若 caption 把蛋糕写床上但 WD14 有 `pov / pov hands / holding food / cake`，会改为 “A white cake is held in the foreground by the viewer.”，不再把错误服装/位置当真。
- **冲突躺姿归一**：认识证据同时含 `on back` 和 `on side` 时，避免把互斥标签一起交给模型；通用参考模式保留更具体的 `on side`。
- 0.3.57/0.3.58 的足部特写 guard、启动等待、通用不锁画风后处理、角色强匹配/原创硬门/人数规则全部保留；未改模型、LoRA、默认参数或 metadata。

---

## 产品线：标准版 / 轻量版

| | 标准版 Lumen Studio Flow | 轻量版 Lumen Studio Flow Lite |
|---|---|---|
| 适合谁 | 8 GB+ 显存，想要最好的提示词质量 | 4–6 GB 显存、核显、轻薄本 |
| 提示词模型 | 9B（5.2 GB，约 5.6 秒/次） | **3B（2.0 GB，约 2–4 秒/次）** |
| 默认档位 | 自动（按显存） | **低显存 512×768** |
| 默认步数 / 张数 | 30 / 3 | **20 / 1** |
| 首次部署体积 | 约 9 GB | **约 6 GB** |
| 数据目录 | `%APPDATA%\Lumen Studio Flow` | `%APPDATA%\Lumen Studio Flow Lite` |
| 下载 | [最新 Release](https://github.com/7ather-LX/lumen-studio-flow/releases/latest) 里的 `Lumen-Studio-Flow-Setup-*.exe` | `Lumen-Studio-Flow-Lite-Setup-*.exe` |

两条线功能一致、数据互相独立，可以同时安装。轻量版的本地提示词模型按需下载：

```powershell
powershell -ExecutionPolicy Bypass -File bootstrap_models.ps1 -LlmModel coder-3b
```

## 一、下载

到 [Releases](https://github.com/7ather-LX/lumen-studio-flow/releases/latest) 页面，按需要选一个：

| 文件 | 适合谁 | 说明 |
|---|---|---|
| `Lumen-Studio-Flow-Setup-x.y.z.exe` | **推荐**，绝大多数人 | 安装版，可选安装路径，自动建桌面快捷方式，可卸载 |
| `Lumen-Studio-Flow-x.y.z.exe` | 想放 U 盘 / 不想安装 | 免安装单文件版，双击即用 |
| `character-appearance-template.csv` | 想补角色外观的人 | 649 个热门角色待填表，填好后在软件内批量导入 |

> 只下载**最新一个 Release**。旧版本不需要保留，覆盖安装即可升级。

> 另一台电脑打不开 GitHub 时，可换网络或给 Release 文件使用可用的 GitHub 加速前缀；项目同时发布 `SHA256SUMS_<版本>.txt` 供下载后校验。首次运行环境部署的多线路、断点续传、完整性校验与手动导入见[下载与首次部署指南](docs/DOWNLOAD_AND_DEPLOY.md)。

---

## 二、系统要求

| 项目 | 最低 | 推荐 |
|---|---|---|
| 系统 | Windows 10 64 位 | Windows 11 64 位 |
| 显卡 | 无独显也能跑（CPU，很慢） | NVIDIA RTX 3060 12GB 及以上 |
| 显存 | 无独显可 CPU 模式（慢） | 12GB+ 自动高像素；8GB 及以下自动低像素 |
| 内存 | 16 GB | 32 GB |
| 磁盘 | 20 GB 可用空间 | 40 GB（含模型与作品） |
| 网络 | 首次启动需要联网下载运行时 | — |

**显卡说明**

- **NVIDIA**：开箱即用，自动安装 CUDA 版运行时。
- **AMD / Intel 核显 / 无独显**：安装程序会自动改装 CPU 版 PyTorch，软件能跑，但一张图可能要几分钟到十几分钟。界面右上角会显示 `CPU 模式`。
- **苹果 / Linux**：目前只提供 Windows x64 安装包。

---

## 三、安装步骤（标准流程）

### 1. 运行安装程序

双击 `Lumen-Studio-Flow-Setup-x.y.z.exe`。

- 若出现「Windows 已保护你的电脑」：点 **更多信息 → 仍要运行**（安装包未做付费代码签名）。
- 安装界面可以**自定义安装路径**（默认 `C:\Users\<你>\AppData\Local\Programs\Lumen Studio Flow`）。
  建议路径只用英文、不要放在 C 盘根目录或需要管理员权限的目录。

### 2. 完成安装

安装程序会自动：

- 创建**桌面快捷方式** `Lumen Studio Flow`
- 创建开始菜单项
- 不修改系统 PATH，不写注册表启动项

### 3. 首次启动

双击桌面图标。首次启动若提示缺少运行环境，在部署窗口点“开始部署”（只有第一次需要）：

```
下载 ComfyUI 便携版（约 2.0 GB；GitHub 多线路自动回退、断点续传、固定 SHA-256）
下载 Anima 模型 / 文本编码器 / VAE（约 5.6 GB，优先 hf-mirror，固定大小与 SHA-256）
安装 Python 依赖（CPU 机器会额外安装 CPU 版 PyTorch）
```

进度会显示在界面左下角。**中途不要关闭软件**，网络慢时可能需要 10–30 分钟。
部署失败可以重试，已下载的部分会保留并续传；也可导入浏览器预先下载的官方 ComfyUI 压缩包。下载/校验失败不是显卡性能不足，详见[下载与首次部署指南](docs/DOWNLOAD_AND_DEPLOY.md)。

### 4. 确认可用

启动后看左侧「ENGINE」卡片：

- 显示 **在线** + 显卡型号 → 正常
- 显示 **CPU 模式** → 也能用，只是慢
- 显示 **离线** → 点「启动本地引擎」，或看下文 FAQ

然后到「创作」页：输入提示词 → 设 3:4、3 张 → 点生成。出图即安装成功。

---

## 四、文件都放在哪（不会乱放）

| 内容 | 位置 |
|---|---|
| 程序本体 | 你选择的安装目录（默认 `%LOCALAPPDATA%\Programs\Lumen Studio Flow`） |
| 配置、作品、角色外观、参考库、日志 | `%APPDATA%\Lumen Studio Flow\` |
| 运行时（ComfyUI + 模型） | 默认在 `%APPDATA%\Lumen Studio Flow\runtime`（可在设置里改到其他盘） |

安装包**只写这两个目录**：安装目录 + `%APPDATA%\Lumen Studio Flow`。
不在桌面、文档、C 盘根目录散落文件；卸载时只删安装目录，**作品数据默认保留**。

卸载：设置 → 应用 → Lumen Studio Flow → 卸载，或运行安装目录里的 `Uninstall Lumen Studio Flow.exe`。

---

## 五、免安装版

`Lumen-Studio-Flow-x.y.z.exe` 双击即用，不安装、不建快捷方式。
数据同样写到 `%APPDATA%\Lumen Studio Flow\`，删掉这个 exe 就算移除程序，作品还在。

---

## 六、低配置 / 无独显怎么调

设置页 → 性能档：

| 档位 | 适用 |
|---|---|
| 快速档 | 老显卡（GTX 10 系）、想快点出图 |
| 低显存 | 6GB 及以下显存 |
| 质量档 | 8GB+ 显存 |
| 自定义 | 手动控制步数/CFG/高清修复 |

再配合：

- 画面比例选 1:1 或 3:4，别用更高分辨率起步
- 张数设 1
- 关闭「高清修复」「面部精修」
- 无独显机器：只建议出 512×768、1 张，单张数分钟属正常

---

## 七、常见问题

**Q：模型/运行时下载失败**
GitHub 资源会自动尝试多条加速线路并回退直连，模型优先 `hf-mirror.com`；大文件支持断点续传并校验固定 SHA-256。失败时保留已下载部分，可直接重试，或在部署窗口导入预先下载的 `ComfyUI_windows_portable_nvidia.7z`。目录留空会自动选择可写位置，不再要求 F 盘；详见[下载与首次部署指南](docs/DOWNLOAD_AND_DEPLOY.md)。

**Q：ComfyUI 一直离线**
1. 看 `%APPDATA%\Lumen Studio Flow\comfyui.log` 末尾报错
2. 检查端口 8188 是否被占用：`netstat -ano | findstr 8188`
3. 杀毒软件可能拦截 python 子进程，加信任

**Q：生成很慢 / 一张要很久**
先看右上角是「在线」还是「CPU 模式」。CPU 模式属正常现象；NVIDIA 显卡请确认驱动已更新，并在设置里选「质量档」。

**Q：提示 `PortAudio` / `onnxruntime` 缺失**
自动部位检测会退回预设区域，不影响主流程。想要精确检测可在运行时里 `pip install onnxruntime`。

**Q：安装路径能不能放在中文目录**
可以，但更推荐纯英文路径，避免个别 Python 依赖解析异常。

**Q：一张图都生成不出来，提示显存不足**
换「低显存」档、分辨率降到 512×768、张数 1，或在设置里开启显存保留。

---

## 八、升级

下新版本安装包 → 直接覆盖安装。作品、配置、角色外观库都在 `%APPDATA%`，不会被覆盖。
GitHub 上只保留最新一个 Release，旧版不需要留。

---

## 九、隐私

- 生成、放大、修复全部在本机完成
- 不收集数据、不上传图片
- 只有「AI 写提示词」可选用本地 llama.cpp 或你自己的 OpenAI 兼容 API（默认本地）

---

## 十、反馈

- 问题 / 建议：[Issues](https://github.com/7ather-LX/lumen-studio-flow/issues)
- 角色外观缺失或写错：在软件「设置 → 角色外观库」改，或提 Issue 附角色名

## 给其他 AI 的调用手册

如果要用脚本/其他 AI 调用本软件出图，先读 [docs/AI_USAGE.md](docs/AI_USAGE.md)：
里面有 HTTP 工作流模板、安全边界、清理清单，以及可运行的 `docs/ai-generate-example.ps1`。
