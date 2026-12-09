# Lumen Studio Flow v0.3.39

## 隐藏作品全部跑到「作品」里的原因

隐藏记录文件 `%APPDATA%\Lumen Studio Flow\hidden-works.json` 被写坏了。

当时文件末尾长这样：

```json
  "flow-1796735156897-1.png"
]  "flow-1796735156897-1.png"
]
```

多了一段尾巴，JSON 解析直接失败。而读取逻辑是：

```js
try { return new Set(JSON.parse(...)) }
catch { return new Set() }     // ← 解析失败 = 空集合
```

空集合 = 一个隐藏都没有，于是全部作品都进了「作品」页，隐藏页空了。**文件本身一张没删**，只是标记丢了。

## 为什么会写坏

删除隐藏作品时，两个写操作撞在一起：

```text
删除文件 → 清理隐藏标记（写隐藏文件）
同时列表刷新 → 自愈清理（也写隐藏文件）
```

`writeFile` 是「截断 + 写入」，两个并发写就产生了拼接垃圾。

## 修了什么

```text
1. 原子写入：先写 .tmp，再 rename 替换，写到一半断电也不会坏
2. 串行队列：所有隐藏记录的读改写排成一队，不会再交叉
3. 解析宽容：JSON 坏了也能从内容里抢救出所有 .png 名称，
   自动备份损坏文件（.corrupt-时间戳）后重写成合法 JSON
4. 删除逻辑统一走 setHiddenWorks({names, hidden:false})
```

## 你的数据已恢复

```text
从损坏文件里解析出 108 个作品名
108 个文件全部存在
重写后 JSON 有效，隐藏页 108 张
损坏文件已留档：hidden-works.json.corrupt-202612091610xx
```

## 实测

```text
隐藏一张测试图：108 → 109
删除这张隐藏图：109 → 108，JSON 有效
其它 108 条隐藏记录完全没动
```

## 安装

运行 `Lumen-Studio-Flow-Setup-0.3.39.exe`。
轻量版同步 v1.0.24。

GitHub：https://github.com/7ather-LX/lumen-studio-flow
