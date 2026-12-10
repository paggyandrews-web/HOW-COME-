"""Render, per Shree font family, every glyph code used across the paper folder,
next to the current Unicode mapping (red ?? = unmapped). Used to verify/extend MAP/HI."""
import io, os, re, sys
from collections import defaultdict, Counter
import pymupdf as fitz
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shree2uni import MAP, HI
from batch import pairs

OUT = sys.argv[1]
def family(name):
    n = name.split("+")[-1]
    n = re.sub(r'(?i)[-,]?(bold|normal|italic)$', '', n)
    return n.upper()

glyph = defaultdict(dict)      # fam -> code -> (fontbuf, gid-free char)
used = defaultdict(Counter)
for code, files in pairs().items():
    doc = fitz.open(files["PAPER"])
    seen = set()
    for pg in doc:
        for x in pg.get_fonts(full=True):
            xref, name = x[0], x[3]
            if "MAL" not in name.upper() or xref in seen: continue
            seen.add(xref)
            fam = family(name)
            try:
                buf = doc.extract_font(xref)[3]
                tt = TTFont(io.BytesIO(buf))
                cm = {}
                for t in tt["cmap"].tables: cm.update(t.cmap)
            except Exception:
                continue
            for c in cm:
                if c == 32: continue
                used[fam][c] += 1
                if c not in glyph[fam]:
                    glyph[fam][c] = buf

L = ImageFont.truetype("arial.ttf", 16)
NF = [0]
U = ImageFont.truetype("C:/Windows/Fonts/Nirmala.ttc", 30)
for fam, codes in glyph.items():
    cs = sorted(codes)
    cols, W, H = 10, 150, 120
    sh = Image.new("RGB", (cols * W, ((len(cs) + cols - 1) // cols) * H), "white")
    d = ImageDraw.Draw(sh)
    tmp = {}
    for i, c in enumerate(cs):
        x, y = (i % cols) * W, (i // cols) * H
        d.rectangle((x, y, x + W - 1, y + H - 1), outline="#bbb")
        d.text((x + 3, y + 2), str(c), fill="blue", font=L)
        buf = codes[c]
        key = id(buf)
        if key not in tmp:
            NF[0] += 1; p = os.path.join(OUT, f"_f{NF[0]}.ttf"); open(p, "wb").write(buf); tmp[key] = p
        try:
            F = ImageFont.truetype(tmp[key], 50)
            d.text((x + 10, y + 18), chr(c), fill="black", font=F)
        except Exception:
            d.text((x + 10, y + 30), "(font?)", fill="gray", font=L)
        ch = chr(c)
        m = MAP.get(ch) if ch in MAP else HI.get(c)
        if m is None and c < 128 and c not in (ord(k) for k in MAP): m = ch if not ch.isalpha() else None
        if c == 255: m = "◌്◌"
        d.text((x + 80, y + 70), m if m else "??", fill="green" if m else "red", font=U if m else L)
    fn = os.path.join(OUT, f"sheet_{re.sub('[^A-Z0-9]', '_', fam)}.png")
    sh.save(fn)
    print(fam, len(cs), "codes; unmapped:", [c for c in cs if not (chr(c) in MAP or c in HI or c == 255 or (c < 128 and not chr(c).isalpha()))], fn)
