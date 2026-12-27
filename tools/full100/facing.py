"""Bilingual facing-page booklets (English page, then the Malayalam page of the same questions): keep the cover, the
Malayalam page of every pair and the pages printed once (English / Malayalam language sections). The result is the
Malayalam paper as printed; batch.pairs() uses it for the codes in FACING, so every other tool works unchanged."""
import os, re
import pymupdf as fitz
FACING = {"043-2026", "069-2026", "091-2026", "093-2026", "072-2025", "056-2025", "119-2025", "123-2025", "047-2023", "071-2024", "127-2024", "152-2024", "158-2023", "160-2023", "060-2025", "065-2025", "060-2023", "076-2023", "116-2022", "118-2022", "120-2022", "075-2021", "096-2021", "083-2025", "047-2024", "031-2023", "037-2023", "097-2023", "130-2022", "041-2024", "149-2024", "155-2024", "156-2024", "123-2022"}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "drafts", "facing")
def keep_pages(path):
    from extract import paper_lines
    pg = {}
    for p, y, x, s in paper_lines(path)[0]: pg.setdefault(p, []).append((x, s))
    info = {}
    for p, v in pg.items():
        q = [(x, int(re.match(r"(\d{1,3})\s*\.", s)[1])) for x, s in v if re.match(r"\d{1,3}\s*\.(?!\d)", s)]
        left = min((x for x, _ in q), default=0)
        q = [n for x, n in q if x < left + 20]
        t = " ".join(s for _, s in v)
        info[p] = (len(re.findall("[ഀ-ൿ]", t)) > 150, q[0] if q else None, len(re.findall(r"\w", t)))
    last = max(p for p in info if info[p][2] > 60)          # back cover = instructions in Malayalam
    if (info[last][1] or 1) > 1: last = None                # no back cover printed: that page holds the last questions
    a, b = info[1], info.get(2)                             # no cover: page 1 is already the English twin of page 2
    keep = [] if b and not a[0] and b[0] and a[1] == b[1] == 1 else [1]
    for p in sorted(info):
        mal, q, size = info[p]
        if p == 1 or p == last or size < 60 or q is None: continue
        nxt = info.get(p + 1)
        if not mal and nxt and nxt[0] and nxt[1] == q: continue   # English twin of the next page
        keep.append(p)
    return keep
def split(path):
    out = os.path.join(OUT, os.path.basename(path))
    if not os.path.exists(out):
        os.makedirs(OUT, exist_ok=True); d = fitz.open(path); d.select([p - 1 for p in keep_pages(path)]); d.save(out, garbage=3, deflate=True)
    return out
