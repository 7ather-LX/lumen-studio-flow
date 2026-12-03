# Lumen Studio Flow v0.3.25

## 先回答问题：为什么加了中文之后变笨了

我用同一张图跑了四次对照，结论是三个原因叠加，不是识别插件退化：

**① 中文和英文是同一份内容，塞了两遍**

0.3.23 把「中文描述 + 中文要素 + 英文描述 + 标签」一起给模型，输入从约 900 字涨到 1400+ 字。9B 的注意力被中文叙述带走，而中文叙述里写的是「另外两个女孩穿白衬衫红短裤」——模型把这句安到了被点名的厌战身上。证据：0.3.23 输出里厌战穿了 `white shirt, red shorts`，那是画面里另一个人的衣服。

**② 硬规则在改版时丢了**

0.3.22 那段里有 5 条约束（人数以标签为准、角色只能用点名的、特征必须有标签依据）。0.3.23 换成中文块时只剩两句泛泛的要求，模型自然开始自由发挥。

**③ 我后来的「修法」也踩坑了**

把 70 个标签全丢进去、还写「所有特征必须有标签依据」，模型开始逐条抄标签，最后滚进 `bolero jacket, bolero coat, bolero vest…` 无限重复。这条已回退。

## 现在的做法

```text
去掉中文翻译，只给英文描述 + 标签
标签按重要性排序：人数/多人/姿势/构图优先，再补细节，最多 48 个
规则恢复为 5 条硬约束
```

同一张图的最终结果：

```text
character  warspite (azur lane)          ← 只点名角色，没有多余角色
prompt     3girls, warspite (azur lane), blonde hair, long hair, purple eyes,
           flat chest, lying on back, smiling, looking at viewer, blush,
           full body, brown couch, simple background, soft shadows…
```

人数对了、没有把别人的衣服安到她身上、没有重复崩坏。

## 顺带发现：紫色瞳孔不是识图的锅

角色库里 `warspite (azur lane)` 的条目写着：

```json
"tags": ["1girl", "blonde hair", "long hair", "purple eyes", "flat chest"]
"tags_source": "curated-appearance"
```

这条是当初人工补的外观，厌战实际是蓝瞳。模型只是忠实引用了库里的错误数据。要不要我把这条和同批 `curated-appearance` 的可疑条目一起校一遍？

## 安装

运行 `Lumen-Studio-Flow-Setup-0.3.25.exe`。
轻量版同步更新到 v1.0.10。

GitHub：https://github.com/7ather-LX/lumen-studio-flow
