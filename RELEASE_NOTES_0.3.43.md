# Lumen Studio Flow v0.3.43

## 结论：动作对，但我查出了真正的原因

你怀疑是生成流程被改坏了。我做了控制变量实验（同 seed 2106732302、同尺寸 1328×1768、同 30 步），结果是：

```text
带你的完整提示词（含重复风格词）      白边 + 双线重影
同一提示词去掉重复的描边词            干净，线条清晰
关掉高清修复，其余不变                白边依旧 → 不是高清修复的锅
换 seed / 换尺寸                      白边随提示词走
```

所以问题在**提示词**，不在采样流程。

## 为什么会白边、重影

你的 prompt 里这些词出现了两次以上：

```text
clean lineart
bold clean lineart
crisp lineart
sharp outlines
2D animation key visual × 3
```

而程序还会再补一遍「默认画面风格」（0.2.77 就有，不是这版新加的）：

```text
film still, detailed background, anamorphic, anime cel shading,
flat colors, bold clean lineart, crisp lineart, sharp outlines, 2D animation key visual
```

2.9B 模型对「粗描边 + 赛璐珞」的重复强调非常敏感，会画出一圈**白色贴纸边**和错位的第二层线稿，看起来就是重影、线条糊。

## 修了什么

```text
1. 提示词去重：同一标签（不区分大小写）只保留第一次
2. 默认风格减负：去掉 bold clean lineart / crisp lineart / sharp outlines，
   只保留一次 clean lineart
3. 反向词加料：white outline, sticker outline, double outline, halo,
   keyline, duplicate lines, 3d render
```

修完后同一 seed、同尺寸、同提示词重跑：白边消失，线条干净（用时 96 秒）。

## 关于「变慢」：查过了，不是代码退化

本机日志确认：

```text
Device: cuda:0 NVIDIA GeForce RTX 4070 SUPER     ← 没有掉到 CPU
```

实测耗时（1328×1768）：

```text
30 步，无高清        96 秒
30 步 + 高清 10 步   154 秒
```

你日志里的 196 / 202 秒就是这个组合；563 秒那几次是更大尺寸或带批量/额外处理。

之所以觉得旧版快，通常是这几项叠加：

```text
1. 尺寸从 1152×1536 变成 1328×1768（像素多 33%）
2. 开了高清修复（多 10 步，而且在高分辨率上跑）
3. 开了自动放大 hd2x（再跑一遍超分）
4. 一次生成多张
```

想快可以这样：

```text
尺寸 1152×1536，步数 20–25，关闭高清，数量 1
```

## 安装

运行 `Lumen-Studio-Flow-Setup-0.3.43.exe`。
轻量版同步 v1.0.28。

GitHub：https://github.com/7ather-LX/lumen-studio-flow
