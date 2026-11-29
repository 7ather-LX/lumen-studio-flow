"""0.3.13：移除生成后的自动重跑/裁剪（会覆盖作品），清理废弃精修入口，文件名唯一化。"""
from pathlib import Path

p = Path(r"F:\DSH WORKSPACE\lumen-flow\app\main.cjs")
lines = p.read_text(encoding="utf-8").split("\n")


def find(pred, start=0):
    for i in range(start, len(lines)):
        if pred(lines[i]):
            return i
    raise SystemExit("not found")


# ---------- 1) 删掉生成后的单人校验 + 自动重跑 + 裁剪 ----------
start = find(lambda l: "const soloWanted =" in l)
# 从它上面的注释行开始
while start > 0 and lines[start - 1].strip().startswith("//"):
    start -= 1
# 结束：下一个空行后紧跟 `const repairNote =` 之前
end = find(lambda l: "const repairNote = String(payload.repairNote" in l, start)
del lines[start:end]

# ---------- 2) 删掉 repairFeet（废弃精修，UI 已无入口） ----------
start = find(lambda l: l.startswith("async function repairFeet(payload) {"))
end = find(lambda l: l.startswith("async function detailFace(config, imagePath"), start)
# 保留 detailFace 前的空行
del lines[start:end]

# ---------- 3) 删掉 IPC 注册 ----------
lines = [l for l in lines if '"flow:repair-feet"' not in l]

text = "\n".join(lines)

# ---------- 4) 落盘文件名唯一化，避免同毫秒覆盖 ----------
old = '      const name = `flow-${Date.now()}-${images.length + 1}.png`;'
new = '''      let name = `flow-${Date.now()}-${images.length + 1}.png`;
      let dedupe = 1;
      while (fs.existsSync(path.join(outputDir(), name))) {
        dedupe += 1;
        name = `flow-${Date.now()}-${images.length + 1}-${dedupe}.png`;
      }'''
assert old in text, "name anchor missing"
text = text.replace(old, new, 1)

p.write_text(text, encoding="utf-8")
print("main.cjs: 移除自动重跑/裁剪与废弃精修，文件名唯一化")
