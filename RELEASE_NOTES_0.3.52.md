# Lumen Studio Flow 0.3.52

本版针对 0.3.51 在本机启动时出现的两个问题做修复。

## 启动修复

- **ComfyUI 日志写入失败不再中断启动**：`startComfy()` 现在将 `comfyui.log` 作为 best-effort 日志；AppData 下打不开日志文件时，不再产生 `Unhandled Exception: EPERM ... comfyui.log` 的 Error 弹窗，ComfyUI 仍会正常启动和预热。
- 启动/同步时使用完整 0.3.52 程序与 app.asar，避免之前“0.3.50 exe + 0.3.51 app.asar”的版本/完整性不一致。
- 使用本机已有 `Lumen Studio Dev` 自签名代码证书重新签名 exe 与安装包；签名 Valid，但自签名不能消除 SmartScreen 的发布者声誉提示（需正式 CA 证书）。
- 桌面快捷方式改为经 PowerShell 脚本启动 `Lumen Studio Flow.exe --disable-gpu --no-sandbox`，绕开本机 Electron 沙箱启动崩溃；脚本隐藏在后台，不改变应用窗口。

## 本机验证

- 已安装 exe 与 app.asar 均为 0.3.52；exe Authenticode 为 Valid。
- 通过桌面快捷方式启动后主窗口正常显示，没有 0.3.51 的 `comfyui.log` EPERM Error 弹窗。
- ComfyUI 预热完成后 `http://127.0.0.1:8188/system_stats` 返回 200。

## 兼容性说明

- `--disable-gpu` 只影响 Electron 界面渲染（软件渲染）；本地 llama.cpp/ComfyUI 仍可使用 GPU。
- `--no-sandbox` 是本机 Electron 39 启动所需；会降低 Chromium 界面进程沙箱，但该应用不浏览互联网页面。
- 之前的 0.3.51 提示词编译修复全部保留。
