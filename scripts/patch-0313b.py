"""0.3.13 续：删除 repairRegion（会覆盖原图）与废弃裁剪函数。"""
from pathlib import Path

APP = Path(r"F:\DSH WORKSPACE\lumen-flow\app")
main = APP / "main.cjs"
lines = main.read_text(encoding="utf-8").split("\n")


def find(pred, start=0):
    for i in range(start, len(lines)):
        if pred(lines[i]):
            return i
    return -1


# repairRegion 函数：从定义到下一个顶层 async function
start = find(lambda l: l.startswith("async function repairRegion(payload) {"))
if start >= 0:
    end = find(lambda l: l.startswith("async function ") and "repairRegion" not in l and l != lines[start], start + 1)
    if end < 0:
        end = start + 1
    while end > start and lines[end - 1].strip() == "":
        end -= 1
    del lines[start:end]
    print("removed repairRegion")

# cropToPrimarySubject（已无调用方）
start = find(lambda l: l.startswith("function cropToPrimarySubject(config, imagePath) {"))
if start >= 0:
    end = find(lambda l: l.startswith("function "), start + 1)
    if end < 0:
        end = start + 1
    while end > start and lines[end - 1].strip() == "":
        end -= 1
    del lines[start:end]
    print("removed cropToPrimarySubject")

lines = [l for l in lines if '"flow:repair-region"' not in l]
main.write_text("\n".join(lines), encoding="utf-8")

# preload：去掉 repairRegion / repairFeet 导出
pre = APP / "preload.cjs"
plines = [l for l in pre.read_text(encoding="utf-8").split("\n")
          if "repairRegion:" not in l and "repairFeet:" not in l]
pre.write_text("\n".join(plines), encoding="utf-8")
print("preload cleaned")
