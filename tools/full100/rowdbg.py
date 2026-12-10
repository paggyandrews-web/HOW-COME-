"""rowdbg.py CODE PAGEINDEX Y0 Y1 : rawdict lines and Kartika trace glyphs in a band (converter debugging)"""
import sys, pymupdf as fitz
from batch import pairs
import kartika
code, pi, y0, y1 = sys.argv[1], int(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4])
d = fitz.open(pairs()[code]["PAPER"]); pg = d[pi]; m = kartika.doc_maps(d)
for b in pg.get_text("rawdict", sort=True)["blocks"]:
    for l in b.get("lines", []):
        if y0 < l["bbox"][3] and l["bbox"][1] < y1:
            print("LINE", [round(v, 1) for v in l["bbox"]], [(s["font"][:10], round(s["chars"][0]["origin"][0], 1), round(s["chars"][-1]["origin"][0], 1), round(s["origin"][1], 1)) for s in l["spans"] if s["chars"]])
for sp in pg.get_texttrace():
    if "Kartika" in sp["font"] and sp["chars"] and y0 < sp["chars"][0][2][1] < y1:
        mm = m["bold" if "Bold" in sp["font"] else "regular"]
        print("TRACE", round(sp["chars"][0][2][1], 1), [(round(c[2][0], 1), mm.get(c[1], chr(c[0]) if c[1] == -1 else "?")) for c in sp["chars"]])
print("IMG", [(x, round(y, 1), u) for x, y, u, _ in kartika.image_glyphs(d, pg, {}) if y0 < y < y1 + 5])
