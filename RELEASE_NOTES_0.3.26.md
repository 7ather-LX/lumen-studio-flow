# Lumen Studio Flow v0.3.26

## 一、角色库核对与扩容

这次动了数据，先说清楚做了什么、依据是什么。

**核对范围**

```text
main 角色表 2452 条 → 合并重复后 2435 条
extra 角色表 13538 条
合计 15973 条，重复 tag 已降到 1 条
```

**外观标签来源改为 Danbooru 实测**

之前的 `curated-appearance`（人工猜）34 条全部重做，另外给 220 个「完全没有外观标签」的热门角色补了标签。方法：抓该角色在 Danbooru 的高频作品标签，只保留出现率 ≥40% 的外观词（发色、瞳色、耳朵、尾巴、角、光环、服饰、配饰），每个角色最多 12 个。

```text
旧：ganyu → blue hair, long hair, purple eyes, large breasts
新：ganyu → blue hair, horns, long hair, purple eyes, goat horns, ahoge, detached sleeves, gloves
旧：belfast → 1girl, white hair, long hair, blue eyes, large breasts
新：belfast → maid headdress, long hair, white hair, braid, maid, purple eyes, thighhighs, apron, gloves
```

顺手去掉了 `breasts / large breasts / flat chest` 这类体型词（223 条），避免把体型判断也写进提示词。

## 二、你测的铃兰与忍冬

**忍冬之前根本没有条目**，所以中文一搜就落到别的角色身上——这就是「角色错误」的原因。

现在补上了：

```json
"tag": "vulpisfoglia (arknights)",
"zh": "忍冬",
"aliases": ["忍冬", "vulpisfoglia", "铃兰妈"],
"tags": ["1girl", "fox ears", "fox tail", "animal ear fluff", "blonde hair",
         "long hair", "orange eyes", "hair between eyes", "mature female",
         "red dress", "black gloves"],
"tags_source": "curated-verified"
```

依据：[萌娘百科·忍冬](https://zh.moegirl.org.cn/%e5%bf%8d%e5%86%ac)（金发、橙瞳、狐耳，代号 Vulpisfoglia，铃兰的母亲）与 [Danbooru wiki](https://danbooru.donmai.us/wiki_pages/vulpisfoglia_%28arknights%29)。

铃兰原本有标签，但中文名缺失；现在 `suzuran (arknights)` 的 `zh` 是「铃兰」，一条命中。

## 三、中文名映射

补了 60 个常用中文名（明日方舟 30、碧蓝航线 17、原神/崩铁 9、蔚蓝档案 3 等），并处理了同名冲突：

```text
厌战      → warspite (azur lane)     （不再命中舰C同名角色）
贝尔法斯特 → belfast (azur lane)
拉菲      → laffey (azur lane)
雷电将军   → raiden shogun
铃兰 / 忍冬 / 柴郡 / 甘雨 各只命中一条
```

同名条目合并时保留标签更全的一条，其余条目去掉中文名，避免一次检索注入两个角色。

## 四、仍然存在的局限

```text
Danbooru 标签来自同人作品统计，少量角色会混入二创服饰
声优/画师信息没有动
extra 里还有一批 inherit-* 推断标签，暂未逐条核对
```

如果需要，我可以按「明日方舟 / 碧蓝航线 / 原神」逐系列过一遍，把每个角色的默认立绘标签对齐到官方设定。

## 安装

运行 `Lumen-Studio-Flow-Setup-0.3.26.exe`。
轻量版同步更新到 v1.0.11。

GitHub：https://github.com/7ather-LX/lumen-studio-flow

## 五、顺手修的角色误匹配

测试「忍冬」时发现结果里多出 `d (nikke)`、`work: touhou` 这类无关角色。原因两条：

```text
1. 库里存在单字符别名（D、W），任何含该字母的词都能命中
2. 模型自由发挥时会把没匹配到的角色名写进 character / work
```

处理：

```text
删掉单字母别名，短于 3 个字母的名字必须整段精确匹配
输出后按「用户原文里出现的角色」夹一遍：不在原文里的角色名清空，work 改回库里的作品
```

复测同一句「画明日方舟的忍冬，穿红裙，站在神社前」：

```json
"character": "vulpisfoglia (arknights)",
"work": "arknights"
```

