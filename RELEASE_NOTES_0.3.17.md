# Lumen Studio Flow v0.3.17

完全免费、为爱发电的本地 AI 绘画工作台。

## 一、启动画面：露米在看板前

启动软件时会先出现一张全屏启动图：露米站在全息看板前，手里转着数位笔。

画面不是静态的，动效有这些：

```text
全息光带从左扫到右           3.4 秒循环
整张图缓慢推近（Ken Burns）   6 秒
漂浮光点                      18 个，随机延迟
底部进度条                    一边加载一边推进
状态文案                      检查本地引擎 → 载入模型清单 → 准备工作目录 → 读取角色库 → 即将就绪
```

主窗口准备就绪后，启动图淡出、主界面弹出，整个过程大约 1.5–2 秒。

素材是用软件自己生成的：1:1 直出改为 16:9 1600×896，30 步，Anima 2.9B 预览模型，4 张候选里挑了露米站在看板右侧那张。

## 二、修了一个打包漏文件的 bug

排查启动图不显示时发现：`electron-builder.yml` 的 `files` 白名单只写了 `main.cjs / preload.cjs / renderer/**`，于是这些文件**从来没被打进安装包**：

```text
enhance-detail.py   高清化后的线条锐化
count-people.py     单人校验
crop-single.py      主体裁剪
region-erase.py     区域擦除
detect-pose.py      姿势检测
splash-art.png      本次新增
```

也就是说，之前安装版里「高清化锐化」这类功能一直静默失败（源码模式正常，装完就失效）。现在改成打包全部文件，已确认 asar 里有 95 个条目，这些脚本全部就位。

## 安装

运行 `Lumen-Studio-Flow-Setup-0.3.17.exe`。
轻量版同步更新到 v1.0.4。

GitHub：https://github.com/7ather-LX/lumen-studio-flow
