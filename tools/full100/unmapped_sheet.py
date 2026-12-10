"""One sheet of every still-unmapped Shree code, each drawn from a font subset that
really contains an outline for it, plus 2 sample contexts (converted where possible)."""
import io, os, re, sys
from collections import defaultdict
import pymupdf as fitz
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shree2uni import MAP, HI
from batch import pairs

OUT = sys.argv[1]
def mapped(c):
    ch = chr(c)
    return ch in MAP or c in HI or c == 255 or (c < 128 and not ch.isalpha())

cands = defaultdict(list)   # code -> [buf]
ctx = defaultdict(list)     # code -> raw contexts
for code, files in pairs().items():
    doc = fitz.open(files["PAPER"])
    for pg in doc:
        for x in pg.get_fonts(full=True):
            if "MAL" not in x[3].upper(): continue
            try:
                buf = doc.extract_font(x[0])[3]
                tt = TTFont(io.BytesIO(buf))
                gs = tt.getGlyphSet()
                cm = {}
                for t in tt["cmap"].tables: cm.update(t.cmap)
            except Exception:
                continue
            for c, g in cm.items():
                if c == 32 or c >= 0xF000 or mapped(c): continue
                # keep only fonts where the glyph has real outline data
                try:
                    has = tt["glyf"][g].numberOfContours != 0
                except Exception:
                    has = True
                if has and len(cands[c]) < 1:
                    cands[c].append(buf)
        for b in pg.get_text("rawdict")["blocks"]:
            for l in b.get("lines", []):
                for sp in l["spans"]:
                    if "MAL" not in sp["font"].upper(): continue
                    cs = [ch["c"] for ch in sp["chars"]]
                    for i, ch in enumerate(cs):
                        c = ord(ch)
                        if c < 0xF000 and not mapped(c) and len(ctx[c]) < 2:
                            ctx[c].append("".join(cs[max(0, i - 6):i + 6]))

codes = sorted(set(cands) | set(ctx))
L = ImageFont.truetype("arial.ttf", 15)
cols, W, H = 6, 250, 140
sh = Image.new("RGB", (cols * W, ((len(codes) + cols - 1) // cols) * H), "white")
d = ImageDraw.Draw(sh)
for i, c in enumerate(codes):
    x, y = (i % cols) * W, (i // cols) * H
    d.rectangle((x, y, x + W - 1, y + H - 1), outline="#bbb")
    d.text((x + 3, y + 2), f"{c}  used:{len(ctx[c])>0}", fill="blue", font=L)
    if cands[c]:
        p = os.path.join(OUT, f"u{c}.ttf"); open(p, "wb").write(cands[c][0])
        d.text((x + 20, y + 22), chr(c), fill="black", font=ImageFont.truetype(p, 60))
    else:
        d.text((x + 20, y + 40), "(no outline)", fill="gray", font=L)
sh.save(os.path.join(OUT, "unmapped.png"))
for c in codes:
    print(c, "used" if ctx[c] else "unused", [repr(s) for s in ctx[c]])
