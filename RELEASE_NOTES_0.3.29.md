# Lumen Studio Flow v0.3.29

## 一、中文名继续补：+99 个（用游戏 wiki 反查）

上一版是手工映射，这版改成「用英文名在游戏 wiki 里搜，再校验页面确实提到该英文名」的方式，可信度更高。

```text
明日方舟  铃兰、史尔特尔、银灰、泥岩、温蒂、能天使、德克萨斯、陈、斯卡蒂、凯尔希、
          莫斯提马、迷迭香、W、艾雅法拉、伊芙利特、临光、白面鸮、闪灵、夜莺、
          白金、蓝毒、灰烬、菲亚梅塔、风笛、塞雷娅、星熊、山、棘刺…
原神      甘雨、胡桃、雷电将军、纳西妲、芙宁娜、刻晴、莫娜、可莉、菲谢尔…
星铁      卡芙卡、流萤、三月七…
```

做法：

```text
1. 取条目英文名（去掉括号后缀）
2. 在 wiki.biligame.com 对应游戏里搜索
3. 只接受纯中文标题（2–10 字、不含子页面斜杠）
4. 抓页面正文，确认正文里出现过该英文名，才写入 zh
```

现在全库 15992 条，**1251 条带中文名**（上一版 1157）。同名冲突每轮都会自动去重，厌战、拉菲、雷电将军、铃兰、忍冬、里见光钻各只命中一条。

## 二、外观标签：这次补不了，原因是网络

想给 115 个缺外观的角色抓标签，试了四个源，全部不可达：

```text
danbooru.donmai.us    连接超时 / 拒绝
azurlane.fandom.com   连不上
genshin-impact.fandom 连不上
yande.re / konachan / gelbooru  全部拒绝
zh.moegirl.org.cn     403
```

上一版我用本地 9B 生成过一版外观，抽查发现它在编（蓝砚写成 blonde hair、白厄出现 white dress + black dress 这种组合），已经全部清空。

**这版仍然保持「宁可空缺，不写错数据」**。空缺不影响识别——角色 tag 本身是最准的锚点，模型认识这些角色，只是少了库里的确定性兜底。

等网络恢复我会补跑，脚本已经写好，跑起来大概十几分钟。

## 三、构建环境写进 WORK_RULES

这次打包踩了两个坑，已记入 `WORK_RULES.md` 第 9 节：

```text
1. 系统 Node 目录被清理，DSH 自带 node 没有 npm，electron-builder 起不来
   → 用 F:\DSH WORKSPACE\tools\node22\node-v22.14.0-win-x64（含 npm 10.9.2）

2. 系统 Temp 报 EPERM mkdtemp，打包中途失败
   → 构建前把 TEMP/TMP 指到 F:\DSH WORKSPACE\tools\temp

3. PATH 顺序：node22 → lumen-flow\bin → 工作区 node_modules\.bin
```

连带把 Lite 变体的构建说明也写进去了。

## 安装

运行 `Lumen-Studio-Flow-Setup-0.3.29.exe`。
轻量版同步更新到 v1.0.14。

GitHub：https://github.com/7ather-LX/lumen-studio-flow
