# Lumen 手机伴侣（Android，v0.1.0）

只读的桌面画册伴侣，不包含图片生成模型。桌面端由 `app/companion-server.cjs` 提供只读 API 与静态 Web UI；APK 是原生 Java + WebView 外壳。

## 安装

从 GitHub Release `v0.5.0` 下载 `Lumen-Phone-0.1.0.apk`，发到安卓手机后用文件管理器点开安装。包名 `com.lumen.phone`，最低 Android 10（API29），target/compile SDK35。当前为本地自签名开发证书，首次旁加载需在澎湃 OS 中允许安装未知来源应用。目标机型为红米 K80 Pro；本次构建环境未连接安卓真机验收。

## 配对与连接

1. 电脑 Lumen Studio Flow v0.5.0 → 左侧“12 手机互联” → “开启手机互联”。
2. 同一 WiFi/热点：桌面启动局域网 HTTP 只读服务，手机可与电脑直连。
3. 异地：桌面主动连接出站临时 HTTPS 隧道（优先 Cloudflare Quick Tunnel，受限/429 自动回退 Pinggy 免费匿名 SSH 隧道）。无需同一 WiFi、公网 IP 或端口映射，电脑必须保持开机与联网。
4. 手机 App 扫码或粘贴 `lumenphone://pair?u=…&t=…&lan=…`；桌面会话随机 256-bit token 存在内存，关闭/重启即失效。接口只读，无生成/编辑/删除。

## 功能

- 首页内置中文说明、连接方案、红米/澎湃适配提示。
- 独立作品网格、故事画册按当前正稿分页展示；原图用 Blob 读取，不拿缩略图充当原图。
- 全屏看图：左右滑动/箭头切换、系统返回逐层关闭。
- 保存完整原图至相册 `Pictures/Lumen`（MediaStore，无压缩）；故事画册可逐张批量保存显示进度。
- 设为壁纸：主屏幕、锁屏、两者（WallpaperManager，自动按需采样超大图）。
- 扫码：Camera1 + ZXing Core；运行时相机权限；也可用系统相机扫深链打开 App。
- 手机页面为桌面服务托管的 `app/companion/`：竖屏/横屏动态网格、安全区、100dvh、横屏紧凑布局。Android manifest `configChanges` 旋转不重建 WebView。

## 源码与重建

- `android/`：AndroidManifest、Java Activity、内置 onboarding 页面、资源。
- `release/Lumen-Phone-0.1.0.apk`：已签名构建产物（按仓库忽略规则不入库，附在 GitHub Release）；也可在任务交付目录找到同一文件。
- 构建使用便携 Android build-tools35（aapt2 compile/link、javac、d8、zipalign、apksigner）与 ZXing core 3.5.3；无需 Gradle/AndroidX。`android/fix_apk_zip.py` 修正 Windows aapt2 asset ZIP 分隔符后加入 classes.dex。
- 签名 keystore 不在公开仓库中；本任务机保存于 `F:\DSH WORKSPACE\tools\llm-bench\ai-lab\mobile-companion-2026-12-27\work\lumen-phone-release.jks`，后续升级需用同一证书以便覆盖安装。
