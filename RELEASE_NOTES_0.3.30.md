# Lumen Studio Flow v0.3.30

## 外观标签补完：+111 个角色

网络恢复后立刻接着跑，把上一版空着的外观补上了。

```text
第一轮（≥40% 出现率）     95 个
第二轮（≥30%，含作品名限定）  +6 个
第三轮（人工补系列后缀）      +9 个
合计                     111 / 121
```

剩 10 个确实没有可用数据（ZZZ 的柳/雅、东方三人组、我推的孩子星野爱久爱海、以及两个新角色），下次再补。

**质量说明**：这轮全部来自 Danbooru 实际作品标签统计，不是模型生成。抽检：

```text
neuvillette  → multicolored hair, long hair, white hair, streaked hair, blue hair, gloves
xilonen      → blonde hair, animal ears, tail, green eyes, long hair, jaguar
mavuika      → long hair, multicolored hair, red hair, earrings, jewelry, ahoge
zhongli      → long hair, brown hair, multicolored hair, hair between eyes, jewelry
```

## 当前库规模

```text
条目        15992
带中文名     1251
带外观标签    4903
来源分布     booru 实测 365 · 换装继承 1225 · 首词继承 1208 · 人工核对 1
```

## 中文名：这轮没有再动

上一版用游戏 wiki 反查补了 99 个（明日方舟、原神、星铁），这类查询和 Danbooru 无关，网络状态不影响。目前中文名覆盖到：

```text
赛马娘 114 / 146
明日方舟、原神、星铁、碧蓝航线、蔚蓝档案、Fate 的热门角色基本齐
同名冲突自动去重，厌战、拉菲、雷电将军、铃兰、忍冬、里见光钻各只命中一条
```

## 下一步可以做

```text
1. 把剩下 10 个角色的外观补齐（数据源有限，可能要从立绘描述里手写）
2. kancolle / NIKKE / hololive 这几块中文名缺口最大（213 / 132 / 59）
3. 用 wiki 反查同样方法试 Azur Lane（需要反查方向：中文名 → 页面 → 校验英文）
```

## 安装

运行 `Lumen-Studio-Flow-Setup-0.3.30.exe`。
轻量版同步更新到 v1.0.15。

GitHub：https://github.com/7ather-LX/lumen-studio-flow
