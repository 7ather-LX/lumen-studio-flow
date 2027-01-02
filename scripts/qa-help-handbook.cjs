#!/usr/bin/env node
/** 0.3.68: exhaustive offline illustrated handbook + rebuilt in-app help quick manual. */
const fs = require("node:fs");
const path = require("node:path");
const L = path.resolve(__dirname, "..");
const tutDir = path.join(L, "docs", "tutorial");
const tut = fs.readFileSync(path.join(tutDir, "index.html"), "utf8");
const main = fs.readFileSync(path.join(L, "app/main.cjs"), "utf8");
const preload = fs.readFileSync(path.join(L, "app/preload.cjs"), "utf8");
const app = fs.readFileSync(path.join(L, "app/renderer/app.js"), "utf8").replace(/\r\n/g, "\n");
const html = fs.readFileSync(path.join(L, "app/renderer/index.html"), "utf8");
const css = fs.readFileSync(path.join(L, "app/renderer/styles.css"), "utf8");
const pkg = JSON.parse(fs.readFileSync(path.join(L, "app/package.json"), "utf8"));
const checks = [];
const add = (name, fn) => checks.push({ name, fn });
const assert = (cond, message) => { if (!cond) throw new Error(message); };
const strip = (s) => s.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
const tutText = strip(tut);
const tutFlat = tutText.replace(/\s+/g, "");
const helpA = html.indexOf('<div class="modal-backdrop hidden" id="helpModal">');
const helpB = html.indexOf('<div class="modal-backdrop hidden" id="referenceModal">', helpA);
const help = html.slice(helpA, helpB);
const helpText = strip(help);
const helpFlat = helpText.replace(/\s+/g, "");

add("版本与结构：v0.7.13；教程≥20章、20张本地图片、21 sections、目录完整且可离线", () => {
  assert(pkg.version === "0.7.13", "package version");
  assert(tut.includes("v0.7.13") && tut.includes("本地 AI 绘画图文手册"), "tutorial title/version");
  assert((tut.match(/<section id=/g) || []).length >= 20, "too few tutorial sections");
  assert((tut.match(/<h2[ >]/g) || []).length >= 20 && (tut.match(/<h3[ >]/g) || []).length >= 35, "heading depth too low");
  assert(tutText.length > 15000, `tutorial text too short ${tutText.length}`);
  assert(tut.includes('id="tocSearch" class="search"') && tut.includes("IntersectionObserver"), "search/scroll TOC feature missing");
  assert(tut.includes("max-width:1020px") && tut.includes("aside{display:none}") && tut.includes("@media print"), "responsive/print CSS missing");
  const imgs = [...tut.matchAll(/<img\s+[^>]*src="([^"]+)"/g)].map((m) => m[1]);
  assert(imgs.length >= 20, `images too few ${imgs.length}`);
  for (const ref of imgs) {
    assert(!/^https?:/i.test(ref), `image not offline: ${ref}`);
    const file = path.join(tutDir, ref);
    assert(fs.existsSync(file), `missing tutorial asset ${ref}`);
    const bytes = fs.readFileSync(file);
    assert(bytes.length > 3000 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG", `invalid PNG ${ref}`);
  }
  assert(!tut.includes('loading="lazy"'), "images should load eagerly for print/offline");
});

add("教程自洽：全部站内锚点有目标、无重复ID、HTML标签闭合、无外部脚本/样式", () => {
  const ids = [...tut.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert(new Set(ids).size === ids.length, "duplicate ids");
  for (const m of tut.matchAll(/href="#([^"]+)"/g)) assert(ids.includes(m[1]), `missing anchor #${m[1]}`);
  const voidTags = new Set(["meta", "link", "img", "br", "hr", "input"]);
  const stack = [];
  for (const m of tut.matchAll(/<\/?([a-zA-Z0-9]+)(?:\s[^<>]*?)?\s*\/?>/g)) {
    const raw = m[0], tag = m[1].toLowerCase();
    if (voidTags.has(tag) || raw.endsWith("/>")) continue;
    if (raw.startsWith("</")) assert(stack.pop() === tag, `unbalanced closing ${tag}`);
    else stack.push(tag);
  }
  assert(stack.length === 0, `unclosed tags: ${stack.slice(-5)}`);
  assert(!/<script[^>]+src=/i.test(tut) && !/<link[^>]+href=/i.test(tut) && !/@import/i.test(tut), "external dependency found");
  assert(!tut.includes("F:\\DSH WORKSPACE") && !tut.includes("C:\\Users\\25576"), "private local path leaked in tutorial");
});

add("内容覆盖：第一次出图、十入口、八画幅双档、28画风、全部主要面板与按钮", () => {
  for (const s of ["拿到就能用：第一次出图", "下载、安装与首次部署", "GitHub 下载与首次部署的可靠性", "创作页全景", "提示词：自由词、结构化与负向词", "28 种画风逐类速查", "标签面板、随机灵感与一句话成词", "八种画幅与高/低像素档", "性能档、预设、步数、CFG、Hires与种子", "三种参考图", "输出区按钮与自动高清化", "作品页：筛选、批量操作、详情每个按钮", "高清化：放大不重绘", "姿势服装、参考库、提示词库与训练素材", "和 AI 一起写关键词", "设置、角色外观库与工作流", "低配电脑与显存不足自救", "真实系与精细质感专题", "手脚、角色与构图稳定", "故障排查", "参数速查、备份与隐私"]) assert(tutText.includes(s), `missing chapter/topic ${s}`);
  for (const s of ["开始部署", "取消部署", "导入已下载的压缩包", "使用已有 ComfyUI", "打开文件位置", "复用种子", "以当前图重绘", "借鉴这张", "刷新来源", "导入本机图片", "开始高清化", "批量再加工", "批量高清化", "隐藏选中", "删除选中", "显示全部", "打开参考库文件夹", "保存提示词", "套用", "编辑", "清空对话", "释放本地 AI", "填入创作区", "刷新默认工作流", "恢复默认", "应用", "保存设置", "批量导入", "导出全部"]) assert(tutText.includes(s), `button missing from handbook: ${s}`);
  for (const s of ["1280×1280", "896×896", "1152×1536", "768×1024", "1024×1536", "768×1152", "896×1600", "576×1024", "1536×1152", "1024×768", "1536×1024", "1152×768", "1600×896", "1024×576", "1792×768", "1344×576"]) assert(tutText.includes(s), `pixel preset missing ${s}`);
  for (const name of ["跟随提示词","Anima 基础","平面赛璐珞","2.5D 厚涂","2.5D 柔光","2.5D 半写实","精细质感","现实模拟","插件现实模拟","半现实模拟","Galgame 3D","清透赛璐珞","柔和萌系","2.5D LoRA","目标2.5D","B站精选赛璐珞","B站精选2.5D","B站精选萌系","黑白日漫","水墨淡彩","复古赛璐珞","柔和粉彩","精细线稿","浮世绘","Q 版","电影光影","日系插画","赛博霓虹"]) assert(tutText.includes(name), `style missing ${name}`);
});

add("新版知识准确：自动像素/Hires10步/真实系自然保纹理/GitHub多线路均在两套文档中", () => {
  for (const s of ["12GB", "低像素", "额外10步", "pixelTier", "RealESRGAN_x2plus", "RealESRGAN_x4plus", "自然照片级", "1.15×", "GPU加速", "GitHub", "SHA-256", "LUMEN_GH_PROXY", "断点续传", "7.8 GB", "work-notes.json"]) assert(tutText.includes(s) || tutFlat.includes(s.replace(/\s+/g, "")), `tutorial lacks current fact ${s}`);
  assert(help.includes("v0.7.13") && helpText.length > 5000, "in-app help too short/outdated");
  assert((help.match(/<details class="guide-details"/g) || []).length === 10, "quick manual should have 10 detail chapters");
  const jumps = [...help.matchAll(/data-guide-anchor="([^"]+)"/g)].map((m) => m[1]);
  assert(jumps.length === 6, "quick jump count");
  const ids = [...tut.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  for (const id of jumps) assert(ids.includes(id), `help jump target missing from tutorial: ${id}`);
  for (const s of ["三分钟上手", "1280×1280", "896×896", "143 个标签", "7 组", "并省去额外 10 步", "RealESRGAN_x2plus", "自然照片级", "断点续传", "多条加速线", "不主动打码", "当前版本生成已取消自动 Face Detailer"]) assert(helpText.includes(s) || helpFlat.includes(s.replace(/\s+/g, "")), `help missing key fact: ${s}`);
  for (const s of ["可选画风扩展", "基础画风扩展 LoRA 包", "约1.20GB", "UltraReal", "半现实模拟包", "Galgame3D", "SHA-256", "画风扩展管理"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing optional-pack guidance: ${s}`);
  for (const s of ["同一角色出现两次（v0.3.71）", "两个澜灯", "逐实例", "左右各自绑定服装", "固定种子"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing duplicate-character guidance: ${s}`);
  for (const s of ["故事画室 · 本地无字连环画（v0.4.0）", "不是聊天框", "拖动节拍", "逐页关键词", "候选池", "满意稿受保护"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing story studio guidance: ${s}`);
  for (const s of ["20.4 故事画室", "候选池", "局部重画", "Blue Slime", "第1页多次重抽仍出现多余史莱姆"]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing story studio guidance: ${s}`);
  for (const s of ["多画风与资料库（v0.4.1）", "正常肤色", "adult woman", "动作/姿势库", "NSFW 标签库"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.4.1 advice: ${s}`);
  for (const s of ["严格本地、长故事与作品聚合（v0.4.2）", "最高120页", "只显示一张带封面的连环画卡片", "没有把NSFW默认开启"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.4.2 advice: ${s}`);
  for (const s of ["实际AI来历、缺图补画、删除作品（v0.4.3）", "不是实验性的435B", "一键重新生成本页", "删除作品", "故事项目、文字大纲和关键词保留"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.4.3 advice: ${s}`);
  for (const s of ["逐张看图与画室大图优化（v0.4.4）", "不再跳到第11号侧边栏", "Home/End", "收起大图并编辑关键词", "上一张/下一张按钮"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.4.4 advice: ${s}`);
  for (const s of ["关键词稳健性·服装库未命中不再终止（v0.4.5）", "未命中是正常情况", "换上泳装跳进泳池", "纯文本英文标签恢复", "一页失败不再终止所有页"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.4.5 advice: ${s}`);
  for (const s of ["收藏插画、批量删除新旧稿（v0.4.6）", "收藏为独立插画", "savedFromStory", "批量删除画面", "含N张旧版本", "不会覆盖旧图"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.4.6 advice: ${s}`);
  for (const s of ["手机互联与高清原图拖出（v0.5.0）", "拖出已选N张高清原图", "拖出全册N张原图", "只读手机画廊服务", "Cloudflare Quick Tunnel", "Pinggy免费SSH隧道", "Android手机伴侣APK", "旋转不重建WebView"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.5.0 advice: ${s}`);
  for (const s of ["画风保真与画集时间混排（v0.6.0）", "25D LoRA", "黑白日式漫画", "RGB通道差为0", "水墨淡彩", "宣纸", "Q版97%", "只看故事画集", "以最新画面时间与散图统一倒序混排"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.6.0 advice: ${s}`);
  for (const s of ["20.12 v0.6.0", "RGB 通道最大差为 0", "水墨淡彩", "只看故事画集", "mtime", "STYLE_TUNING"]) assert(tutText.includes(s) || tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.6.0 advice: ${s}`);
  for (const s of ["真实模拟系列修复（v0.6.1）", "UltraReal", "@2025 score_8 固定在正向末尾", "不再按英文词数丢弃短 tag", "full-body shot", "真实系单脚近景只约束一只可见脚", "实际加载的 LoRA 与元数据一致"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.6.1 advice: ${s}`);
  for (const s of ["20.13 v0.6.1", "UltraReal 不再继承任何全局/手动 25D LoRA", "one visible foot / second foot out of frame", "seed 1651099246", "REPORT-v0.6.1.md", "两脚平放于身下"]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.6.1 advice: ${s}`);
  for (const s of ["年龄/体型语义与去限制化（v0.6.3）", "one female character", "petite", "small frame", "short stature", "youthful facial features", "服装优先", "full clothing", "real person/realistic lips/nose/normal human skin", "mature face/sharp jaw/lipstick/western face/nostrils", "Hoshino"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.6.3 advice: ${s}`);
  for (const s of ["故事顺序编辑、外部画面插入与作品栏自由排序（v0.7.0）", "04 顺序编辑", "albumOrder", "不把页面标记为过期", "插入外部画面", "extras", "移出只取消引用", "外部画面不参与关键词、候选池和生图", "自由排序", "恢复按时间", "gallery-order.json", "拖到末尾区域", "只删输出目录底稿", "运行时 version 接口"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.7.0 advice: ${s}`);
  for (const s of ["故事画册排序逐张包含候选图（v0.7.1）", "当前采用、其他候选、已标记旧版本", "独立画册帧", "与别页候选、空页位置和外部画面自由交错", "不替换采用稿", "不改变满意稿保护", "albumOrder", "按实际可见帧编号", "names / outdatedNames / dragPaths", "拖出全册原图", "新生成/重抽的候选帧默认接在该页候选末尾", "删除某页最后一张候选会恢复空页占位", "旧项目的页面级 albumOrder 打开时自动展开", "跨页交错候选", "qa-story-order.cjs 已扩展到 9 项"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.7.1 advice: ${s}`);
  for (const s of ["已删除/缺失候选不再显示（v0.7.2）", "坏图卡片", "不占可见排序位置", "已隐藏 N 张已删除/缺失图", "相对定位跳过隐藏帧", "缺失 token 仍保留在项目 albumOrder 中", "按原槽位重新出现", "画册第 N 位按可见帧连续编号", "作品栏故事卡封面、names、outdatedNames、dragPaths 和“拖出全册原图”都排除缺失文件", "需要彻底清理可在逐张查看器批量删除候选", "不改变采用稿、满意稿保护、旧版本标记、页面 stale 或关键词", "qa-story-order.cjs 已扩展到 10 项", "顺序编辑由 7 张可见卡片变为 6 张并提示隐藏 1 张", "查看器由 6 帧变为 5 帧", "作品栏封面/名称/拖出路径均不再含缺失文件"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.7.2 advice: ${s}`);
  for (const s of ["UltraReal 多人姿势与画风 LoRA 强度（v0.7.3）", "版本策略：从 v0.7.2 起只递增小版本", "2.5D 厚涂/柔光在有全局 LoRA 时可调", "设为 0 即不加载", "真正无 LoRA 的画风保持 0/禁用", "UltraReal 永不继承全局 LoRA", "LoraLoaderModelOnly", "旧流程把单人“裸足变丝袜包脚”规则", "总计四手四脚", "渲染端不再把英文 barefoot 扩成全局 no shoes, barefoot", "黑色连裤袜显式/混合两张仍可能把裸足女性一起画成黑袜", "不改变其他画风媒介词", "qa-style-lora.cjs（3 项）", "qa-ultrareal-multi.cjs（5 项）", "不含原始性化内容"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.7.3 advice: ${s}`);
  for (const s of ["写实风格脸红颜色与脚着地姿态修复（v0.7.4）", "applyRealisticBlushGuidance", "自然玫瑰粉双颊", "shy、shy smile、embarrassed、bashful、flustered、ahegao", "阿黑颜等强烈表情只做提示词级单元验证，没有生成相关图像", "isRealisticGroundedPose", "natural grounded foot placement", "feet lifted toward the camera", "半现实“站姿、双脚着地”被画成巨大脚底正对镜头", "qa-realism-polish.cjs（7 项）", "不含性化、裸露或幼态化内容", "版本继续按小版本递增"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.7.4 advice: ${s}`);
  for (const s of ["AI 拟人角色库与可替换默认服饰（v0.7.5）", "21 条 AI 拟人角色", "work: lumen studio flow、与澜灯同源", "DeepSeek、ChatGPT、Gemini、Claude、Qwen、MiniMax", "豆包与Seedance拆成两条", "默认服饰与稳定外观分离", "default_outfit", "换成黑色礼服", "故事画室继续按每页costume字段", "qa-ai-mascots.cjs（6项）", "Cursor/Copilot/ComfyUI等工具娘本轮未加入", "不升0.8/1.0"]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.7.5 advice: ${s}`);
  for (const s of ["20.14 v0.6.2", "Anima_UltraReal_finetune_v3", "@anifr/@Semi2realisti", "real person / western face / realistic lips / realistic nose / normal human skin / full clothing", "生成左右两个同一人物", "白衬衫/正常肤色的安全变体", "未生成裸露图片", "REPORT-v0.6.2.md"]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.6.2 advice: ${s}`);
  for (const s of ["20.15 v0.6.3", "无限制但按语义输出", "one female character", "loli", "baby/infant/toddler", "petite / small frame / short stature / youthful facial features", "服装优先", "full clothing", "REPORT-v0.6.3.md"]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.6.3 advice: ${s}`);
  for (const s of ["20.16 v0.7.0", "故事顺序编辑", "04 顺序编辑", "albumOrder", "插入外部画面", "extras", "不会把页面标记为 stale", "移出只取消引用", "外部画面不参与关键词、候选池和生图", "作品栏自由排序", "gallery-order.json", "恢复按时间", "拖到末尾区域", "74 张混排卡片"]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.7.0 advice: ${s}`);
  for (const s of ["20.17 v0.7.1", "故事画册排序逐张包含候选图", "当前采用、候选备选、已标记旧版本", "独立的画册帧", "与别页候选、空页位置和外部画面交错", "排序只改 albumOrder", "不替换采用稿", "按实际可见帧顺序编号", "names / outdatedNames / dragPaths", "拖出全册原图", "该页现有候选帧末尾", "删除某页最后一张候选后", "恢复为空页占位", "保存的页面级 albumOrder 在打开时自动展开", "跨页交错候选", "qa-story-order.cjs 共 9 项"]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.7.1 advice: ${s}`);
  for (const s of ["20.18 v0.7.2", "已删除/缺失候选不再显示", "坏图卡片", "不占可见排序位置", "已隐藏 N 张已删除/缺失图", "names、outdatedNames、dragPaths", "按可见卡片取相邻目标", "使用相对定位", "albumOrder token 仍保留", "按原槽位重新出现", "qa-story-order.cjs 扩展到 10 项", "顺序编辑从 7 张可见卡片变为 6 张", "查看器从 6 帧变为 5 帧", "作品栏 imageCount=4、extraCount=1"]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.7.2 advice: ${s}`);
  for (const s of ["20.19 v0.7.3", "UltraReal 多人姿势与画风 LoRA 强度", "版本策略", "只按小版本递增", "2.5D 厚涂 / 2.5D 柔光在有全局 LoRA 时启用滑杆", "设为 0 即不加载", "真正无 LoRA 的画风仍为 0/禁用", "UltraReal 永不继承全局 LoRA", "LoraLoaderModelOnly", "单人脚部锚点", "总计四手四脚", "裸足女性双侧裸足而另一人袜包五趾", "精细质感两个白袜变体修正为左侧裸足、右侧白袜", "显式/混合黑连裤袜两张仍把裸足女性画成黑袜", "qa-style-lora.cjs", "qa-ultrareal-multi.cjs", "REPORT-v0.7.3.md", "不包含原始性化内容"]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.7.3 advice: ${s}`);
  for (const s of ["20.20 v0.7.4", "写实风格脸红颜色与脚着地姿态修复", "applyRealisticBlushGuidance", "shy、shy smile、embarrassed、bashful、flustered、ahegao", "只替换脸红颜色标签", "light blush 更淡、heavy blush 稍明显", "阿黑颜只做提示词级单元验证，没有生成相关图像", "isRealisticGroundedPose", "natural grounded foot placement", "feet lifted toward the camera", "半现实“站姿、双脚着地”被画成巨大脚底正对镜头", "qa-realism-polish.cjs 7 项", "REPORT-v0.7.4.md", "不升 0.8/1.0"]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.7.4 advice: ${s}`);
  for (const s of ["20.21 v0.7.5", "AI 拟人角色库（同澜灯出处）与可替换默认服饰", "21 条 AI 拟人角色", "work: lumen studio flow", "DeepSeek Q版、ChatGPT Q版、Gemini Q版、Claude Q版", "豆包（官方棕短发+红围巾）与 Seedance", "主昵称使用 AI 名称", "appearance 只记录", "default_outfit", "换成黑色礼服", "故事画室仍按每页 costume 字段走", "qa-ai-mascots.cjs 6 项", "docs/AI_MASCOTS.md", "REPORT-v0.7.5.md", "不升 0.8/1.0"]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.7.5 advice: ${s}`);
  for (const s of ["20.5 v0.4.1", "蓝手套", "1439", "1747", "每seed稳定正确"]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.4.1 advice: ${s}`);
  for (const s of ["4.5 同一角色出现两次", "lan deng (lantern in the deep)", "lan deng (genshin impact)", "seed 424242", "2.5D 柔光"]) assert(tutText.includes(s) || tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing duplicate-character guidance: ${s}`);
  for (const s of ["5.6 v0.3.70", "基础画风扩展 LoRA 包", "约1.20GB", "约15.2GB", "30–35GB", "画风扩展管理"]) assert(tutText.includes(s) || tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing optional-pack guidance: ${s}`);
  assert(css.includes(".help-modal") && css.includes(".guide-details") && css.includes(".guide-jumps"), "new help CSS missing");
  for (const s of ["低于 3.5GB 自动切低显存", "低显存为 512×768、16 steps", "只写入本机 F 盘训练目录", "文件只在本机 F 盘", "首次启动后在“设置”里确认 ComfyUI 目录、Python 路径和 F 盘输出目录"]) { assert(!helpText.includes(s), `old help text still present: ${s}`); assert(!tutText.includes(s), `old tutorial text still present: ${s}`); }
});

add("旧界面文案同步：真实提示合并、目录不再写死F、训练/参考库说明、性能档低显存标签、构图档位", () => {
  assert(html.includes("自由提示词始终参与；开启结构化时合并下方 ANIMA 六段字段"), "prompt mode hint not updated");
  assert(html.includes("例如 D:\\LumenFlow\\ComfyUI_windows_portable；留空自动发现"), "settings dir placeholder still hardcoded");
  assert(html.includes("只写入本机训练目录") && html.includes("保存位置：本机训练目录（入库后显示实际路径）") && !html.includes("保存位置：F:\\DSH WORKSPACE"), "training copy still hardcoded");
  assert(html.includes("文件只在本机；可通过“打开参考库文件夹”") && !html.includes("文件只在本机 F 盘"), "reference copy still hardcoded");
  assert(html.includes("低显存 · 旧 Anima / 无 Hires</option>") && !html.includes("低显存 · 旧 Anima / 无 Hires / 单张") && !html.includes("低显存 · 512×768"), "performance low label still promises 512x768 or forced single");
  assert(!app.includes("1216×688") && !app.includes("1152×1536）· 重绘") && app.includes("实际像素由画幅+像素档决定") && app.includes("实际像素由画面面板决定"), "old composition dimensions still shown or new hint missing");
});

add("Hires界面与真实生效值同步：非自定义档接管/禁用，低像素档关闭，自定义高像素可手控", () => {
  assert(app.includes("hires.disabled = plan.tier === \"low\" || performance.mode !== \"custom\""), "Hires visual lock missing");
  assert(app.includes("if (plan.tier === \"low\") hires.checked = false") && app.includes("else if (performance.mode !== \"custom\") hires.checked = Boolean(performance.hires)"), "Hires effective state not mirrored");
  assert(app.includes("updateFrameHint();\n    return profile;"), "performance change does not refresh Hires UI");
  // Test the live rule model through the same pure profile function by extraction with stubs.
  const st=app.indexOf("  function resolvePerformanceProfile() {");const en=app.indexOf("\n  function applyPerformanceProfile()",st);
  const fn=app.slice(st,en);const make=(value,health)=>new Function("$","state",`${fn}; return resolvePerformanceProfile;`)(()=>({value}),{health})();
  const ok={ok:true,devices:[{name:"cuda:0 NVIDIA RTX 4070",vram_total:12*1024**3,vram_free:10*1024**3}]};
  assert(make("auto",ok).mode==="quality" && make("auto",ok).hires===true, "12GB auto should quality+hires");
  assert(make("auto",{ok:true,devices:[{name:"cpu",vram_total:0,vram_free:0}]}).mode==="low", "CPU auto should low");
  assert(make("fast",ok).hires===false && make("low",ok).hires===false && make("custom",ok).hires===null, "profile hires contract changed");
});

add("教程跳转接线：按钮→preload(anchor)→main校验并打开file://#section；默认按钮仍打开教程", () => {
  assert(main.includes("async function openTutorial(anchor)") && main.includes("pathToFileURL(file).href}#${section}") && main.includes('ipcMain.handle("flow:tutorial:open", (_event, anchor) => openTutorial(anchor))'), "main anchor opener missing");
  assert(main.includes('if (section && /^[a-z0-9-]{1,64}$/.test(section))'), "anchor not sanitized");
  assert(preload.includes("openTutorial: (anchor) => ipcRenderer.invoke(\"flow:tutorial:open\", anchor)"), "preload anchor not passed");
  assert(app.includes('bridge.openTutorial(node.dataset.guideAnchor)') && app.includes('bridge.openTutorial().catch'), "renderer jump/default buttons not wired");
});

add("v0.7.6 多角色同框：帮助与教程写入根因、公开资料、真实 2/4/6 人结果与边界", () => {
  for (const s of [
    "多角色同框优化（v0.7.6）",
    "重做 2–6 个库内角色的直填与 AI 写词提示链路",
    "不写 multiple girls",
    "每个角色独立一句",
    "显式角色名",
    "不用 she/he/her/his/they/their",
    "qa-multi-character.cjs 18 项",
    "Anima 3.8B",
    "RS MultiCharacter Sampler",
    "4 人（21:9/20270402）恰好 4 人但 ChatGPT/Qwen 仍有服装串位",
    "6 人（16:9/20270403）恰好 6 人、单排无粘连",
    "docs/MULTI_CHARACTER.md",
    "REPORT-v0.7.6.md",
  ]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.7.6 advice: ${s}`);
  for (const s of [
    "20.22 v0.7.6",
    "多角色同框优化（2–6 人）",
    "全局逗号去重会删掉后面角色和 Q 版的特征",
    "主进程只取第一个命中的库内角色做外观覆盖/禁用特征追加",
    "不用 she/he/her/his/they/their",
    "ShiroEirin/comfyui-good-anima",
    "MistVVK/XeStrata",
    "astrabrew-labs/tags-select",
    "Anima 3.8B",
    "RS MultiCharacter Sampler",
    "2 人 DeepSeek+Grok（21:9，seed 20270401，2064×880）得到恰好 2 人",
    "4 人 DeepSeek+ChatGPT+Qwen+Grok（21:9，seed 20270402，2064×880）得到恰好 4 人",
    "6 人 DeepSeek+ChatGPT+Gemini+Qwen+GLM+Grok（16:9，seed 20270403，1840×1032）得到恰好 6 人",
    "qa-multi-character.cjs 18 项",
    "ConditioningSetArea",
    "REPORT-v0.7.6.md",
  ]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.7.6 advice: ${s}`);
});

add("v0.7.7 脚趾/袜包脚复发与 AI 要求覆盖：帮助和教程写入根因、实测数字与边界", () => {
  for (const s of [
    "脚趾/袜包脚复发与 AI 关键词要求覆盖（v0.7.7）",
    "v0.7.4 的普通姿势守卫只覆盖现实模拟/半现实/插件现实",
    "76 标签硬截断自 v0.3.71",
    "83 标签/3513 字符/notes 42 字",
    "多趾在本机单 seed 基线未稳定复现",
    "qa-foot-regression.cjs 7 项",
    "qa-ai-requirements.cjs 8 项",
    "docs/AI_KEYWORDS.md",
    "REPORT-v0.7.7.md",
  ]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.7.7 advice: ${s}`);
  for (const s of [
    "20.23 v0.7.7",
    "v0.7.6 没有修改脚部逻辑本体",
    "76 标签硬截断自 v0.3.71",
    "83 标签 / 3513 字符 / notes 42 字",
    "多趾仍可能随 seed/分辨率出现",
    "qa-foot-regression.cjs",
    "qa-ai-requirements.cjs",
    "docs/AI_KEYWORDS.md",
  ]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.7.7 advice: ${s}`);
});

add("v0.7.8 group/couple of objects 误判修复：帮助与教程同步说明旁路、规则和 9 项回归", () => {
  for (const s of [
    "group/couple of objects 误判多人修复（v0.7.8）",
    "group of books 与 couple of lamps 不再误判",
    "qa-foot-regression.cjs 扩到 9 项",
    "RELEASE_NOTES_0.7.8.md",
    "REPORT-v0.7.8.md",
  ]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.7.8 advice: ${s}`);
  for (const s of [
    "20.24 v0.7.8",
    "group of old books 与 a couple of table lamps 不再误判",
    "qa-foot-regression.cjs 扩到 9 项",
    "docs/STYLE_TUNING.md 第 14 节",
    "RELEASE_NOTES_0.7.8.md",
  ]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.7.8 advice: ${s}`);
});

add("v0.7.9 真实系自然语言核心：帮助与教程同步说明删改、底模切换、默认鞋、发丝与安全实测", () => {
  for (const s of [
    "真实系三画风自然语言核心与精简管线（v0.7.9）",
    "A natural single-subject photograph of ...",
    "主进程对真实系单人跳过旧手部/脚部/全身正向堆叠",
    "wearing simple closed-toe shoes with both feet flat on the floor",
    "real-simulation 移除旧三层质感 LoRA（避免 seed 20270923 复制）",
    "semi-real-simulation 保留 _40 三层栈做柔和收尾",
    "natural human hair",
    "20/20",
    "promptRequestsFootFocus",
    "裸足足趾结构未解决",
    "每只脚 6 趾",
    "RELEASE_NOTES_0.7.9.md",
    "REPORT-v0.7.9.md",
  ]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.7.9 advice: ${s}`);
  for (const s of [
    "20.25 v0.7.9",
    "realisticMinimal",
    "Anima_UltraReal_finetune_v3",
    "wearing simple closed-toe shoes with both feet flat on the floor",
    "seed 20270923 复制两个相同女人",
    "20/20",
    "promptRequestsFootFocus",
    "foot_anima_v4",
    "裸足足趾结构未达标、未解决",
    "每只脚均为 6 趾",
    "临时 foot LoRA 试验已回滚",
    "docs/STYLE_TUNING.md 第 15 节",
    "RELEASE_NOTES_0.7.9.md",
    "REPORT-v0.7.9.md",
  ]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.7.9 advice: ${s}`);
});

add("v0.7.10 现实系两套转换：UltraReal 留名降权、现实/半现实 coser 去名补细节", () => {
  for (const s of [
    "现实系两套角色转换与姓名权重（v0.7.10）",
    "prepareRealismCharacterPrompt",
    "UltraReal 保留 canonical 角色名并自动降权到 0.30",
    "未加权/0.85/0.70/0.55 仍是动漫脸，0.30/0.15 回到真实照片",
    "最终 UltraReal Sakura 5/5、Makima 2/2",
    "现实模拟 / 半现实模拟不保留角色姓名、按 coser 逻辑补细节",
    "horse tail / hair flaps / hair flower",
    "ringed eyes / braided ponytail / sidelocks",
    "只给角色名的 4 张 UltraReal 与 2 张 coser 验证",
    "qa-realism-fidelity 扩到 23/23",
    "裸足足趾 6 趾问题仍在",
    "RELEASE_NOTES_0.7.10.md",
    "REPORT-v0.7.10.md",
  ]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.7.10 advice: ${s}`);
  for (const s of [
    "20.26 v0.7.10",
    "UltraReal 留名降权，现实/半现实按 coser 去姓名补细节",
    "prepareRealismCharacterPrompt()",
    "未加权和 0.85/0.70/0.55",
    "0.30/0.15",
    "horse tail / hair flaps / hair flower",
    "ringed eyes / braided ponytail / sidelocks",
    "UltraReal 带 Sakura 姓名（默认 0.30）5/5",
    "UltraReal Makima 2/2",
    "现实模拟只给 Sakura 名字 1/1、半现实模拟只给 Makima 名字 1/1",
    "docs/STYLE_TUNING.md 第 16 节",
    "v0.7.9 的显式裸足足趾问题",
    "RELEASE_NOTES_0.7.10.md",
    "REPORT-v0.7.10.md",
  ]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.7.10 advice: ${s}`);
});

add("v0.7.11 四档画风分路：UltraReal 回滚保留角色名，现实保留 coser，半现实恢复原半写实，精细质感不动", () => {
  for (const s of [
    "四档画风分路（v0.7.11）",
    "回滚到 v0.7.9 直转，保留 sakura chiyono o 姓名",
    "不自动降到 0.30、不套 coser 去名",
    "现实模拟保留 UltraReal 底模、无 LoRA 的 coser 照片路线",
    "半现实模拟恢复原半写实直转，改用 Anima-2.9B-preview-v1 + _40 三层 LoRA",
    "精细质感保持 anima-base 与原三层 LoRA 旧流程",
    "UltraReal/real 无 LoRA",
    "semi 实际加载 _40 三层",
    "fine 加载原三层",
    "qa-realism-fidelity 24/24",
    "历史说明：以下 v0.7.10 旧方案中，UltraReal 留名降权与半现实模拟 coser 去名已在 v0.7.11 回滚",
    "裸足足趾 6 趾仍未解决",
    "RELEASE_NOTES_0.7.11.md",
    "REPORT-v0.7.11.md",
  ]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.7.11 advice: ${s}`);
  for (const s of [
    "20.27 v0.7.11",
    "四档当前合同",
    "回滚到 v0.7.9",
    "保留 sakura chiyono o 姓名，不自动加 0.30 权重、不套 coser 去名",
    "prepareCoserCharacterPrompt() 只在此档删除角色名并补标志特征",
    "Anima-2.9B-preview-v1",
    "恢复 v0.7.8 旧 prompt guard 与旧流程",
    "anima-base-v1.0",
    "semi 实际加载 _40 三层",
    "fine 加载原三层",
    "qa-realism-fidelity.cjs 24/24",
    "20.26 v0.7.10（历史，UltraReal 与半现实部分已由 v0.7.11 回滚）",
    "四档真实画风分路",
    "v0.7.9 的显式裸足足趾 6 趾问题仍在",
    "RELEASE_NOTES_0.7.11.md",
    "REPORT-v0.7.11.md",
  ]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.7.11 advice: ${s}`);
});

add("v0.7.12 摄影路线提示词清洗补全：UltraReal/现实模拟清除残留风格词，原始提示词仍显示原文", () => {
  for (const s of [
    "摄影路线提示词清洗补全（v0.7.12）",
    "long sleeves dramatic chiaroscuro",
    "cinematic composition",
    "fine art portrait",
    "film still",
    "depth of field",
    "现实模拟还漏了 thick brushstrokes、impasto、painterly realism、3D figure render 等",
    "孤儿 @2025",
    "detailed hair strands 会留下孤立 strands",
    "stripPhotoStyleInterference",
    "UltraReal 仍保留角色名、不加 0.30 权重",
    "现实模拟仍走 coser 去名补细节",
    "半现实沿用 legacy guard，精细质感不套用这项清洗",
    "作品详情继续显示用户输入的 originalPrompt 原文",
    "qa-realism-fidelity 26/26",
    "裸足6趾仍未解决",
    "RELEASE_NOTES_0.7.12.md",
    "REPORT-v0.7.12.md",
  ]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.7.12 advice: ${s}`);
  for (const s of [
    "20.28 v0.7.12",
    "stripPhotoStyleInterference()",
    "long sleeves dramatic chiaroscuro",
    "孤儿 @2025",
    "cleanPrompt()",
    "半现实仍走原 legacy guard，精细质感不调用该模块",
    "作品详情使用 originalPrompt 保存用户输入框原文不变",
    "安全成人完整服装变体实测输出 JSON",
    "qa-realism-fidelity.cjs 26/26",
    "不承诺真人照片脸",
    "results/realism-v0712/20270102",
    "RELEASE_NOTES_0.7.12.md",
    "REPORT-v0.7.12.md",
  ]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.7.12 advice: ${s}`);
});

add("v0.7.13 作品详情画风字段：模型改画风中文名，旧作品回退，原数据与画风流程不变", () => {
  for (const s of [
    "作品详情画风字段（v0.7.13）",
    "作品详情原来的“模型”字段改为“画风”",
    "插件现实模拟、现实模拟、半现实模拟、精细质感、平面赛璐珞",
    "不再显示 anima-base-… 文件名",
    "读取生成时保存的 style",
    "本地与外部 API 新图片都会写入 style",
    "高清化产物保留来源或推断的画风",
    "旧作品、导入图或没有 style 的图片显示“—”，不猜测",
    "底模/LoRA 文件名仍保存在 JSON 元数据",
    "qa-gallery-timeline 4/4",
    "GUIDE · v0.7.13",
    "本页是 v0.7.13 的界面速查",
    "RELEASE_NOTES_0.7.13.md",
    "REPORT-v0.7.13.md",
  ]) assert(helpFlat.includes(s.replace(/\s+/g, "")), `help missing v0.7.13 advice: ${s}`);
  for (const s of [
    "20.29 v0.7.13",
    "作品详情右侧的“模型”字段改为“画风”",
    "styleDisplayName()",
    "imageDetailStyle",
    "imageDetailModel",
    "底模与 LoRA 文件名仍保存在作品 JSON 元数据中",
    "v0.7.13 给外部 API 生成的元数据也补写 style",
    "旧作品、导入图或没有 style 记录的图片显示“—”",
    "qa-gallery-timeline.cjs 扩到 4/4",
    "RELEASE_NOTES_0.7.13.md",
    "REPORT-v0.7.13.md",
  ]) assert(tutFlat.includes(s.replace(/\s+/g, "")), `tutorial missing v0.7.13 advice: ${s}`);
});

let pass=0;
for(const item of checks){try{item.fn();pass++;console.log("PASS ",item.name);}catch(error){console.log("FAIL ",item.name,"::",error?.message||error);}}
console.log(`\n${pass}/${checks.length} passed`);
process.exit(pass===checks.length?0:1);
