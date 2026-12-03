# Lumen Studio Flow v0.3.22

完全免费、为爱发电的本地 AI 绘画工作台。

## 一、AI 现在能看图了

「和 AI 一起写关键词」窗口里多了一个 📷 按钮，也可以**直接把图片拖进窗口**：

```text
拖入图片 → 本地识别（描述 + 动漫标签）→ 自动交给本地 9B 写词
```

识别完全在本地，不联网、不限额。

## 二、用了两个开源插件

| 插件 | 作用 |
|---|---|
| **ComfyUI-Florence2**（microsoft/Florence-2-large-ft） | 生成整段自然语言描述：谁、在哪、做什么、穿什么 |
| **ComfyUI-WD14-Tagger**（wd-eva02-large-tagger-v3） | 输出 Danbooru 标签：人数、发色瞳色、服装、姿势、构图 |
| **ComfyUI-Custom-Scripts** | 把识别结果落成文本，交给主程序读取 |

两个结果一起喂给本地 9B，再加上你写的要求，最后输出可直接用的 Anima 标签。

## 三、可以带要求

在输入框里写一句再拖图，例如：

```text
角色为碧蓝航线的厌战
帮我把角色换成碧蓝航线的厌战
```

识别结果会带上这条要求：角色只写你点名的那一个，其他人物只用外观描述，不会瞎编角色名。

## 四、实测（你给的那张三人沙发图）

```text
识别耗时   2.5 秒（模型已加载）
描述       310 字符：三个女孩躺在沙发上，白衬衫、红短裤、粉色蝴蝶结…
标签       71 个：3girls, couch, halo, wings, lying, barefoot, thighhighs…
AI 输出    character = warspite (azur lane)
           prompt = 3girls, warspite (azur lane), azur lane, lying, looking at viewer…
```

## 五、第一次用需要装插件

软件不会自动下 2.8GB 模型，第一次点 📷 如果提示插件缺失，运行：

```powershell
powershell -ExecutionPolicy Bypass -File install-vision.ps1
```

脚本会：克隆三个插件 → 装 timm/matplotlib → 预下载 Florence-2 与 WD14 模型（走 hf-mirror）。完成后重启软件即可。

## 安装

运行 `Lumen-Studio-Flow-Setup-0.3.22.exe`。
轻量版同步更新到 v1.0.8。

GitHub：https://github.com/7ather-LX/lumen-studio-flow
