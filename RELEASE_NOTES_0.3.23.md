# Lumen Studio Flow v0.3.23

完全免费、为爱发电的本地 AI 绘画工作台。

## 识图改成「先给你看，你确认再发」

以前拖完图就直接替你发给 AI 了，现在不会：

```text
拖入图片 → 本地识别 → 结果填进输入框，光标停在末尾
         → 你改中文、改要求、删不要的标签
         → 自己点发送 → AI 写词
```

不会自动消耗一次生成，也不会把没看过的东西塞进对话。

## 描述一次给中英两版

填充到输入框的内容长这样：

```text
【中文描述】三个动漫女孩躺在一张棕色的沙发上。其中一个女孩穿着白衬衫和红短裤……
【中文要素】三个女孩躺在棕色花纹沙发上，背景简洁，光线均匀。
【English caption】Three anime girls are laying on a couch. The couch is brown……
【Tags】breasts, looking at viewer, blush, smile, simple background, shirt……
【我的要求】角色为碧蓝航线的厌战

请根据以上信息写出可直接使用的 Anima 提示词：质量词、人数、角色、动作、服装、场景、光线、画风。
角色只用【我的要求】里点名的那一个，其他人物只用外观描述，不要编造角色名。
```

中文来自本地 9B 的一次翻译调用，只翻译和归纳，不会添油加醋；AI 没启动时会写「中文描述略」，英文和标签照常给。

## 实测

```text
拖图 → 10 秒（含中文翻译）→ 编辑框填好 → 对话里没有多出任何消息
中文描述 96 字，中文要素 40 字，英文描述 310 字符，标签 71 个
```

## 安装

运行 `Lumen-Studio-Flow-Setup-0.3.23.exe`。
轻量版同步更新到 v1.0.9。

GitHub：https://github.com/7ather-LX/lumen-studio-flow
