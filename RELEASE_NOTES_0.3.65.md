# Lumen Studio Flow 0.3.65

## 修复“更新后找不到已保存笔记”的问题，并给笔记加独立本机备份

### 调查结论：笔记没有在升级中消失

- 当前正式profile `C:\Users\25576\AppData\Roaming\Lumen Studio Flow\Local Storage\leveldb\` → `000100.log`仍能读出**11条 `lumen-note:*`、1条 `lumen-rating:*`**；逐个路径检查，11张对应作品图片全部仍在`F:\DSH WORKSPACE\lumen-flow\outputs\`。没有发现任何升级步骤删除localStorage或作品文件。真实profile只读检查，原始notes未改。
- 为什么“找不到”：当前共434张输出，226张隐藏、208张在作品页；普通作品页按时间每页60张，旧笔记所在作品排在第60、64、80、92等位置。11条中**5条属于隐藏作品**，需要切到“隐藏作品”并在对应分页查找；其余分散在作品页第一页底部及后续“加载更多”。原来画廊没有笔记标识/筛选，确实很难找到。
- 原有设计脆弱点：笔记/评分只存在Chromium localStorage，key是绝对路径`lumen-note:<image.path>`。本次升级没有丢，但清浏览器数据/重装/移动输出目录或app路径会真的找不到。本版一并加固。

### 新实现

1. **文件名keyed的磁盘备份** `app/work-notes-store.cjs`
   - 数据文件：`dataRoot()\work-notes.json`，schema `lumen-work-notes@1`，`items[图片文件名] = { note?, rating?, updatedAt? }`。
   - 写入：串行队列→原子temp+rename；保留上一版`work-notes.backup.json`。主文件损坏/缺失自动读备份。note上限200000字符，rating仅1–5或清0，禁止非图片文件名/路径穿越。
   - 不写日志/不上传；旧localStorage继续保留用于退回旧版与即时展示。
2. **运行时迁移**
   - `main.cjs` IPC `flow:work-notes:load` / `flow:work-notes:save`；`preload.cjs`暴露`workNotesLoad` / `workNotesSave`。
   - `hydrateWorkNotes()`（启动预加载+loadGallery等待）读盘，同时扫描旧`lumen-note:*`和`lumen-rating:*`。无盘记录才迁移并把basename条目写盘；磁盘已有较新note时不回退、不覆盖。旧缓存不删除。
   - `openImageDetail`优先读取按文件名索引的磁盘缓存，缺失再回退旧绝对路径localStorage。localStorage清空后同样能读回盘内笔记；移动/更换outputDir后同名图片仍匹配。
   - 点“保存笔记”/点星级：同步旧localStorage兼容缓存、更新内存缓存、await写入磁盘。保存成功提示“笔记已保存，并已写入本机笔记备份”；备份失败明确提示而非假称成功。清空笔记保留评分；清空笔记和评分才移除条目，历史备份仍保留。
3. **可发现性**
   - 作品页/隐藏作品每个存在笔记或评分的缩略图右下角显示金色`✎ 笔记`。
   - 新增画廊模式`✎ 有笔记`：后端`flow:list-outputs`接受`mode:"all"`（同时包含隐藏+可见），前端在该模式自动逐页扫描过滤`hasWorkNote`；找到后分页“加载更多”继续有效，计数显示有笔记张数+扫描进度；无结果给出明确文案。旧的可见/隐藏模式和批量操作保持。

### 验证

- `scripts/qa-work-notes.cjs` **6/6通过**：磁盘保存字段/首次备份；轮换备份/未改rating保留/清空语义；坏主文件回退备份、非法文件名拒绝、三路并发不丢；旧绝对path笔记和评分迁移basename并写盘、原缓存保留；localStorage清空后磁盘恢复、磁盘较新不被旧缓存回退、basename错路径可匹配/无笔记不误徽标；IPC/preload/init/保存评分调用/筛选标识接线。
- 成品隔离实测：用真实profile的**复制副本**启动0.3.65，确认11条笔记/1条评分可迁移到隔离数据根`work-notes.json`并生成备份，逐条比对note/rating全部一致；新增测试笔记能真实保存、入盘、清空，备份文件存在；点击`✎ 有笔记`自动翻页到`已扫描434/434`，显示**12张**（11条笔记所属作品+1条仅评分作品，包含隐藏项）且详情内容与磁盘一致；普通可见画廊首屏60张显示3个`✎ 笔记`徽标。随后**清空复制profile的全部localStorage**、重新加载0.3.65，`有笔记`仍恢复同样12张、隐藏笔记内容与清空前/磁盘完全一致，而localStorage笔记键为0——证明真正从磁盘恢复成功。真实用户profile/notes不被测试写入；正式profile的首次迁移在安装后的正式启动自动进行。
- 全套旧QA保持：realism14/14、legwear12/12、character-overlay9/9、character-matching51/51、sanitize8/8、prompts10/10、fidelity28/28、people18/18、traits6/6；旧appearance4/5、flow20/24为历史基线。最终构建源/成品/安装状态见下。
