"""Decode Malayalam set in an embedded, ToUnicode-broken Kartika subset.

The PDF gives us glyph ids (page.get_texttrace). We map each embedded glyph to the
installed C:/Windows/Fonts/kartika.ttf glyph with the same outline, and map that glyph to
Unicode using the font's cmap plus its GSUB rules (conjuncts, chillus, sign forms).
Glyphs come in visual order, so pre-base signs are moved behind their consonant cluster.
"""
import io, hashlib, re
import pymupdf as fitz
from fontTools.ttLib import TTFont

FONTS = {"regular": "C:/Windows/Fonts/kartika.ttf", "bold": "C:/Windows/Fonts/kartikab.ttf"}
_cache = {}

def _outline_key(font, gname):
    g = font["glyf"][gname]
    if g.numberOfContours == 0: return None
    g.expand(font["glyf"])
    coords, end, flags = g.getCoordinates(font["glyf"])
    return hashlib.md5(repr((list(coords), list(end))).encode()).hexdigest()

def _fix_doubles(m):
    # geminate glyphs come out as C + "C്" -> C്C  (ള്ള ല്ല വ്വ ...)
    for k, v in m.items():
        m[k] = re.sub(r"([\u0d15-\u0d39])\1\u0d4d$", "\\1\u0d4d\\1", v)
    return m

def _unicode_table(font):
    """installed glyph name -> Unicode string, from cmap + GSUB (to a fixpoint)."""
    m = {}
    for cp, gn in font.getBestCmap().items():
        if gn not in m or cp < 0x2000: m[gn] = chr(cp)
    gsub = font["GSUB"].table
    feat = {}
    for fr in gsub.FeatureList.FeatureRecord:
        for li in fr.Feature.LookupListIndex: feat.setdefault(li, set()).add(fr.FeatureTag)
    SIGN = {"pstf", "pref", "blwf"}
    # sign forms (്യ ്വ ്ര ്ല ...) are written virama-first in Unicode, whatever order the font lists them
    for li, lk in enumerate(gsub.LookupList.Lookup):
        if lk.LookupType != 4 or not (feat.get(li, set()) & SIGN): continue
        for st in lk.SubTable:
            for first, ligs in st.ligatures.items():
                for lig in ligs:
                    comps = [first] + list(lig.Component)
                    if len(comps) == 2 and all(c in m for c in comps):
                        a, b = m[comps[0]], m[comps[1]]
                        m[lig.LigGlyph] = a + b if a == "\u0d4d" else b + a if b == "\u0d4d" else a + b
    for gn in ("breve", "dotaccent"): m[gn] = ""   # ZWNJ / ZWJ glyphs
    m["uni200B"] = " "                             # these PDFs use ZWSP as the word space
    # any glyph reachable as both C+virama and virama+C is a sign form: write it virama-first
    orders = {}
    for lk in gsub.LookupList.Lookup:
        if lk.LookupType != 4: continue
        for st in lk.SubTable:
            for first, ligs in st.ligatures.items():
                for lig in ligs:
                    comps = [first] + list(lig.Component)
                    if len(comps) == 2 and all(c in m for c in comps): orders.setdefault(lig.LigGlyph, set()).add((m[comps[0]], m[comps[1]]))
    for lg, os_ in orders.items():
        vf = [a + b for a, b in os_ if a == "\u0d4d"]
        if vf and any(b == "\u0d4d" for a, b in os_): m[lg] = vf[0]
    for _ in range(6):
        changed = False
        for lk in gsub.LookupList.Lookup:
            for st in lk.SubTable:
                if lk.LookupType == 7: st = st.ExtSubTable
                t = st.LookupType if hasattr(st, "LookupType") else lk.LookupType
                if t == 1:
                    for a, b in st.mapping.items():
                        if a in m and b not in m: m[b] = m[a]; changed = True
                elif t == 4:
                    for first, ligs in st.ligatures.items():
                        for lig in ligs:
                            comps = [first] + list(lig.Component)
                            if lig.LigGlyph not in m and all(c in m for c in comps):
                                m[lig.LigGlyph] = "".join(m[c] for c in comps); changed = True
                elif t == 2:
                    for a, seq in st.mapping.items():
                        pass
        if not changed: break
    return _fix_doubles(m)

def _installed(style):
    if style not in _cache:
        f = TTFont(FONTS[style]); uni = _unicode_table(f)
        by_outline = {}
        for gn in f.getGlyphOrder():
            k = _outline_key(f, gn)
            if k and gn in uni: by_outline.setdefault(k, uni[gn])
        _cache[style] = (f, uni, by_outline)
    return _cache[style]

_emb = {}
def embedded_map(doc, xref, bold):
    """embedded glyph id -> Unicode (None if unknown)"""
    key = (doc.name, len(doc), xref)
    if key in _emb: return _emb[key]
    _, _, _, buf = doc.extract_font(xref)
    out = {}
    if buf:
        ef = TTFont(io.BytesIO(buf)); f, uni, by_outline = _installed("bold" if bold else "regular")
        order = ef.getGlyphOrder()
        for gid, gn in enumerate(order):
            try: k = _outline_key(ef, gn)
            except Exception: k = None
            if k and k in by_outline: out[gid] = by_outline[k]
            elif gn in ("space",): out[gid] = " "
    _emb[key] = out
    return out

PRE = set("\u0d46\u0d47\u0d48")          # െ േ ൈ drawn before the consonant
RA_SIGN = "\u0d4d\u0d30"                 # ്ര drawn before the consonant
def _is_cons(ch): return "\u0d15" <= ch <= "\u0d39" or ch in "\u0d7a\u0d7b\u0d7c\u0d7d\u0d7e\u0d7f"

def reorder(parts):
    """parts: list of Unicode fragments in visual order -> logical Unicode string"""
    out = []; pend = []
    i = 0
    while i < len(parts):
        p = parts[i]
        if p in PRE or p == RA_SIGN:
            pend.append(p); i += 1; continue
        out.append(p)
        if pend and p and _is_cons(p[0]):
            # absorb following sub-joined pieces (virama+consonant, post-base forms) into this cluster
            while i + 1 < len(parts) and parts[i + 1].startswith("\u0d4d") and parts[i + 1] != RA_SIGN:
                i += 1; out.append(parts[i])
            ra = [x for x in pend if x == RA_SIGN]; vs = [x for x in pend if x != RA_SIGN]
            out.extend(ra + vs); pend = []
        i += 1
    out.extend(pend)
    s = "".join(out)
    for a, b in (("\u0d46\u0d3e", "\u0d4a"), ("\u0d47\u0d3e", "\u0d4b"), ("\u0d46\u0d57", "\u0d4c"),
                 ("\u0d48\u0d48", "\u0d48"), ("\u0d46\u0d46", "\u0d48"), ("\u0d4d\u0d4d", "\u0d4d")):
        s = s.replace(a, b)
    s = re.sub(r"(?<=[\u0d15-\u0d39]) +(?=\u0d4d[\u0d15-\u0d39])", "", s)   # word-space glyph before a sign form
    s = s.replace("\u0d46\u0d10", "\u0d10")                              # ഐ drawn with its own െ
    return s

def doc_maps(doc):
    """{'regular': {gid: text}, 'bold': {...}} merged over every embedded Kartika subset"""
    k = ("doc", doc.name, len(doc))
    if k in _emb: return _emb[k]
    maps = {"regular": {}, "bold": {}}; seen = set()
    for pno in range(len(doc)):
        for f in doc.get_page_fonts(pno):
            xref, name = f[0], f[3]
            if "Kartika" in name and xref not in seen:
                seen.add(xref); bold = "Bold" in name
                for g, u in embedded_map(doc, xref, bold).items():
                    maps["bold" if bold else "regular"].setdefault(g, u)
    _emb[k] = maps
    return maps

def decode_span(doc, span):
    """texttrace span -> (Unicode text, list of unknown glyph ids)"""
    m = doc_maps(doc)["bold" if "Bold" in span["font"] else "regular"]
    parts, unk = [], []
    for ch in span["chars"]:
        g = ch[1]
        if g in m: parts.append(m[g])
        elif chr(ch[0]) == " " or ch[0] == 32: parts.append(" ")
        else: parts.append("�"); unk.append(g)
    return reorder(parts), unk

_IMG = None
def image_glyphs(doc, pg, kg):
    """Letters drawn as small soft-masked pictures -> [(x, baseline y, text)]; unknown shapes give U+FFFD."""
    global _IMG
    if _IMG is None:
        import json, os, hashlib
        _IMG = json.load(open(os.path.join(os.path.dirname(__file__), "imgglyphs.json"), encoding="utf-8"))
    import hashlib, pymupdf as fitz
    out = []
    names = {img[7]: img[1] for img in pg.get_images(full=True) if img[1]}
    if not names: return out
    src = b"".join(doc.xref_stream(x) or b"" for x in pg.get_contents()).decode("latin1")
    # every picture is the same 2x2 image, so placements must be read from the content stream
    for m in re.finditer(r"([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) cm\s*/(\S+) Do", src):
        if m.group(7) not in names: continue
        a_, b_, c_, d_, e_, f_ = map(float, m.groups()[:6])
        r = fitz.Rect(e_, f_, e_ + a_, f_ + d_) * pg.transformation_matrix; r.normalize()
        if r.height > 20 or r.width > 40: continue
        h = hashlib.md5(doc.xref_stream(names[m.group(7)])).hexdigest()[:8]
        ys = [k[1] for k in kg if r.y0 < k[1] < r.y1 + 2 and r.x0 - 80 < k[0] < r.x1 + 80]
        y = max(set(ys), key=ys.count) if ys else r.y1 - 3
        out.append((round(r.x0 + 0.5, 2), y, _IMG.get(h, "\ufffd"), r.x1))
    return out
