# Lumen Studio Flow v0.3.37

## AMD 笔记本「ComfyUI fetch failed」的三个原因

### 1. 启动后立刻查健康，没等 ComfyUI 起来

旧逻辑：

```js
await startComfy();          // 只是把进程拉起来
status = await health();     // 立刻查一次，通常还没监听端口
if (!status.ok) throw ...
```

ComfyUI 冷启动要 10–60 秒（AMD 核显机器更久），第一次必然失败。

**改为轮询等待**：每 2 秒查一次，最多 180 秒（CPU 模式 300 秒），进度条显示「等待 ComfyUI 就绪… 35s」。

### 2. 没有独立显卡时没加 `--cpu`

AMD AI 350 是核显，ComfyUI 默认会尝试 CUDA。现在启动前检测：

```text
有 NVIDIA   → 正常启动
无 NVIDIA   → 追加 --cpu，强制 CPU 推理
```

也可以用环境变量强制：`LUMEN_FORCE_CPU=1`。

### 3. 旧配置里的模型名 / LoRA 在新机器上不存在

比如配置里还是 `Anima-2.9B-preview-v1.safetensors` 和 `25d_anima_v1.safetensors`，
但新部署的 ComfyUI 只有 `anima-base-v1.0.safetensors`、没有 LoRA，提交直接 400。

现在生成前先查 `/object_info`：

```text
模型不存在但只有一个候选 → 自动换用，并在进度条提示
LoRA 不存在            → 自动忽略，不阻断
采样器不存在            → 自动换 euler
部署完成时也会清空 lora / checkpoint，避免旧机器残留
```

## 失败不再「卡在 2%」

以前出错只弹一个 toast，进度条停在 Working 2%。现在：

```text
进度条直接显示「生成失败：<原因>」
原因包含 ComfyUI 返回的完整校验信息
```

## 已用「另一台设备」的方式实测

为了确认不是只在本机能跑，我完整模拟了一次新设备：

```text
1. 下载官方 ComfyUI_windows_portable_nvidia.7z（v0.46.0，2.0 GB）
2. 解压到全新目录（4.5 GB）
3. 只放三个模型文件，不装任何自定义节点
4. 用便携版自带的 python 启动 ComfyUI
5. 把应用配置指向这个全新环境，点生成
```

结果：

```text
应用 → 识别环境 → 提交工作流 → 采样 6 步 → 取回图片
27 秒完成，作品目录新增 1 张，无报错
```

过程中还发现并修掉了一个真实问题：旧配置里的 LoRA 在新环境不存在会导致 400，
现在会自动忽略并继续。

## 还有一点要知道

AMD 核显只能 CPU 推理，速度大约是独显的 1/20：

```text
RTX 4070 SUPER：1280×1280 / 30 步 ≈ 20 秒
AMD 核显 CPU：同参数大约 10–20 分钟
```

建议在 AMD 机器上：

```text
尺寸 768×1024 或更小
步数 10–15
关闭高清放大
数量 1 张
```

进度条会显示「CPU 模式」提示，不会再让你以为卡死。

## 安装

运行 `Lumen-Studio-Flow-Setup-0.3.37.exe`。
轻量版同步 v1.0.22。

GitHub：https://github.com/7ather-LX/lumen-studio-flow
