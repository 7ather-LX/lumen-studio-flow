# Lumen Studio Flow v0.3.36

## 这次失败的直接原因：下载被 308 重定向挡住

日志里是这一行：

```text
throw "Download failed: D:\lumen\...\anima-base-v1.0.safetensors"
```

`hf-mirror.com` 现在对模型文件返回 **308 Permanent Redirect**，而 PowerShell 5.1 的 `Invoke-WebRequest` 不跟随 308，于是三个模型全部下载失败。

验证：

```text
HEAD hf-mirror.com/.../anima-base-v1.0.safetensors → 308 Permanent Redirect
HEAD huggingface.co/.../anima-base-v1.0.safetensors → 200，4.18 GB
```

**改成用 `curl.exe -L` 下载**（Windows 10+ 自带，能跟随 308），并加直连回退：

```text
模型       hf-mirror → huggingface.co
7zr        7-zip.org → GitHub raw
ComfyUI    GitHub → ghproxy.net → gh-proxy.com
本地 AI    hf-mirror → huggingface.co；llama.cpp 包 GitHub → ghproxy
```

## 还修了部署脚本的编码坑

脚本里有中文提示，但保存成了「UTF-8 无 BOM」。Windows PowerShell 5.1 会按 GBK 解析，中文字符把引号截断，脚本直接语法错误。现在统一存成 **UTF-8 with BOM**。

## 路径不再写死：自动发现部署位置

以前配置里只认一个 `comfyDir`，换台电脑就得手改。现在：

```text
1. 启动时按顺序找：配置里的路径 → %APPDATA%\...\runtime → 各固定盘符
   下的 lumen / LumenFlow / ComfyUI_windows_portable 目录
2. 任何目录里有 runtime.json，就读出真实 comfyDir
3. 找到后把路径写回配置（下次直接命中）
4. 启动 ComfyUI 时用检测到的 python（python_embeded / .venv 都认）
```

也就是说：**装在 D:\lumen、E:\游戏\lumen、还是任意盘，软件都能自己找过去**。

## 一键部署现在包含本地 AI

之前「部署完整环境」只装 ComfyUI 和三个模型，本地 AI 还要单独点一次。现在部署完成后自动继续：

```text
下载 Qwen2.5-1.5B-Instruct Q4（约 1 GB）
下载 llama.cpp CPU 版（约 150 MB）
解压、写入 llmBin / llmModel
失败不阻断出图，可在设置里重试
```

选 1.5B 而不是 0.5B，是因为 0.5B 写结构化 JSON 太容易崩；1.5B 在 8GB 内存的机器上也能跑。

实测（本机）：

```text
调用 setupLocalAi → 165 秒完成
模型：%APPDATA%\Lumen Studio Flow\llm\qwen2.5-1.5b-instruct-q4_k_m.gguf
运行时：...\llm\llama-server.exe
```

另外修了一个隐藏 bug：首启部署流程调的是 `bridge.llmSetup()`，但 preload 里实际叫 `setupLocalAi()`，导致自动装 AI 那步永远静默失败。

## 部署前的保护

```text
磁盘空间检查：少于 12 GB 直接提示
  「磁盘空间不足：D:\lumen 所在盘仅剩 X GB，部署约需 12 GB」
目录可写检查：不可写立刻报错，不再跑到一半才失败
下载中断可重试：已完成的文件会跳过
```

## 新设备完整流程

```text
1. 安装 Lumen-Studio-Flow-Setup-0.3.36.exe
2. 首启弹窗 → 点「浏览…」选目录（建议 30GB 空闲）→「开始部署」
3. 看着日志：7zr → ComfyUI → 三个模型 → 本地 AI → 完成
4. 弹窗关闭，直接输入描述 → 生成
```

全程不需要手动填任何路径。

## 安装

运行 `Lumen-Studio-Flow-Setup-0.3.36.exe`。
轻量版同步 v1.0.21。

GitHub：https://github.com/7ather-LX/lumen-studio-flow
