#!/usr/bin/env python3
"""ينسخ واجهة بؤرة المشتركة (www) إلى apple/Boura/Web. شغّله بعد أي تعديل على www."""
import pathlib, shutil
P = pathlib.Path(__file__).resolve().parents[1]
src, dst = P.parent / "www", P / "Boura" / "Web"
if dst.exists():
    shutil.rmtree(dst)
shutil.copytree(src, dst)
print("Web:", sum(1 for _ in dst.rglob("*") if _.is_file()), "ملفًا")
