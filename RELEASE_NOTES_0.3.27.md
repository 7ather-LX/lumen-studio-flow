# Lumen Studio Flow v0.3.27

## 生成报「ComfyUI request failed」的原因

日志对上了：那次生成并不是模型坏了，是**显存被识图占住**。

```text
Florence-2 识图后模型一直留在显存里（keep_model_loaded: true，约 1.7 GB）
ComfyUI 还缓存着上一轮的中间结果
再跑 Anima 2.9B + 高清修复 → 12 GB 显存被撑满
采样退化成 22 秒/步，高清阶段 142 秒/步
跑到第 7 步进程直接退出 → 应用只收到一句 ComfyUI request failed
```

日志里的证据：

```text
3/31 ... 22.38s/it
1/10 ... 112.79s/it
7/10 ... 142.26s/it   === exited 1 ===
```

正常情况应该是 1–2 秒/步，所以不是配置问题，是显存压力下的降级。

## 修了什么

```text
识图用完立即卸载 Florence-2（keep_model_loaded: false）
识图结束主动调 /free，卸载模型并清空显存缓存
每次生成开始前再调一次 /free 刷新缓存
报错信息不再只有一句失败：
  ComfyUI 未就绪 / 拒绝了任务 / 执行报错 / 15 分钟超时，各自带日志尾部或错误详情
```

## 验证

先识图、再生成，同一台机器：

```text
识图 2.5 秒 → 生成 12 步 1:1，57 秒完成（含首次模型加载）
显存占用从满载回到 845 MB
没有再出现进程退出
```

## 如果你还遇到极慢

那多半是尺寸 + 高清修复一起吃显存。可以按这个顺序减：

```text
1. 关掉「自动高清化」
2. 尺寸从 1152×1536 降到 1024×1024
3. 步数 30 → 20
4. 设置里打开「低显存模式」（会加 --lowvram --reserve-vram）
```

## 安装

运行 `Lumen-Studio-Flow-Setup-0.3.27.exe`。
轻量版同步更新到 v1.0.12。

GitHub：https://github.com/7ather-LX/lumen-studio-flow
