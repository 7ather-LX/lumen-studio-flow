"""0.3.15：随机灵感（角色库 + NSFW 保证），插到 IIFE 末尾的干净位置。"""
from pathlib import Path

p = Path(r"F:\DSH WORKSPACE\lumen-flow\app\renderer\app.js")
prev = Path(r"F:\DSH WORKSPACE\lumen-flow\scripts\patch-0315.py").read_text(encoding="utf-8")
new_block = prev.split('new_block = r\'\'\'')[1].split("\"\"\"")[0]
new_block = new_block.replace("// ---------- 0.3.15：随机灵感抽取（角色库 + NSFW 保证） ----------",
                              "// ---------- 0.3.15：随机灵感抽取（角色库 + NSFW 保证） ----------")

text = p.read_text(encoding="utf-8")
marker = "\n})();"
idx = text.rindex(marker)
p.write_text(text[:idx] + "\n" + new_block + "\n})();\n", encoding="utf-8")
print("inserted before final IIFE close")
