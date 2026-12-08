# Lumen Studio Flow v0.3.34

## 新设备卡在「部署完整运行环境」的原因

两个问题，都是代码层面的。

### 1. 「开始部署」按钮根本没接事件

```js
function installRuntimeFlow() { ... }     // 函数写好了
// 但全文没有：$("#startRuntimeInstall").addEventListener(...)
```

所以点击毫无反应，连报错都没有——不是下载慢，也不是目录问题。

### 2. 安装目录只能手打，没有选择器

输入框是纯文本，没有接 `dialog.showOpenDialog`，所以只能自己敲路径，敲错了也看不出来。

## 修了什么

```text
✓ 绑定「开始部署」（首启弹窗 + 设置页两个入口）
✓ 新增「浏览…」按钮，直接选磁盘目录
✓ 部署前检查目录可写，不可写立刻报「安装目录不可写：<路径>」
✓ 实时日志：弹窗里滚动显示当前在下载什么、解压到哪一步
✓ 计时提示：正在部署… 已用 N 秒，请勿关闭窗口
✓ 失败信息写进弹窗，不再只弹一个容易被忽略的 toast
```

## 部署脚本也加固了

```text
7zr.exe       主源 7-zip.org，失败自动换镜像
ComfyUI 包    GitHub 主源，失败依次换 ghproxy.net / gh-proxy.com
模型三个文件  继续走 hf-mirror
所有 Write-Host 改成 Write-Output，保证日志能被主进程捕获
解压完自动删 2.5GB 的压缩包，省空间
```

## 实测

```text
点「开始部署」→ 弹窗立即显示：
  开始部署到 F:\...\runtime-test
  == Lumen runtime bootstrap ==
  Downloading https://www.7-zip.org/a/7zr.exe
  Done: 0.6 MB
  Downloading .../ComfyUI_windows_portable_nvidia.7z

耗时提示正常累加（19 秒时显示「已用 19 秒」）
输入不可写路径 Z:\... → 立刻提示「安装目录不可写」，按钮恢复可点
```

## 新设备上的建议流程

```text
1. 打开软件，首启会弹「部署完整运行环境」
2. 点「浏览…」选一个空间足够的目录（建议 30GB 以上空闲）
3. 点「开始部署」，看着日志走完（5–30 分钟，取决于网络）
4. 完成后会自动写入配置并关闭弹窗
```

如果中途网络断了，重新点一次即可：脚本会跳过已下载完的文件。

## 安装

运行 `Lumen-Studio-Flow-Setup-0.3.34.exe`。
轻量版同步 v1.0.19。

GitHub：https://github.com/7ather-LX/lumen-studio-flow
