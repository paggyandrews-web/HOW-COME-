"""Render given questions of a paper to one PNG, for hand-checking.
python crop_q.py OUT.png CODE:Q,Q,Q [CODE:Q ...]"""
import re, sys, os
import pymupdf as fitz
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from batch import pairs
from parse_paper import parse
from extract import paper_lines

P = pairs()
out, specs = sys.argv[1], sys.argv[2:]
ims = []
L = ImageFont.truetype("arial.ttf", 18)
for spec in specs:
    code, qn = spec.split(":")
    pdf = P[code]["PAPER"]
    qs, _ = parse(pdf)
    lines, _ = paper_lines(pdf)
    doc = fitz.open(pdf)
    for n in map(int, qn.split(",")):
        p = qs[n]["page"]
        st = [(y, x) for pp, y, x, s in lines if pp == p and re.match(rf'^{n}\s*\.', s)]
        y0 = min(st)[0]
        nx = [y for pp, y, x, s in lines if pp == p and re.match(rf'^{n+1}\s*\.', s) and y > y0]
        pg = doc[p - 1]
        y1 = min(nx) if nx else min(y0 + 170, pg.rect.height - 40)
        pix = pg.get_pixmap(dpi=100, clip=fitz.Rect(25, y0 - 6, pg.rect.width - 15, y1 - 2))
        im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        lab = Image.new("RGB", (im.width, 24), "#ffe9a8")
        ImageDraw.Draw(lab).text((6, 2), f"{code}  Q{n}", fill="black", font=L)
        ims += [lab, im]
W = max(i.width for i in ims)
sheet = Image.new("RGB", (W, sum(i.height + 4 for i in ims)), "white")
y = 0
for i in ims:
    sheet.paste(i, (0, y)); y += i.height + 4
sheet.save(out)
print(sheet.size)
