"""Questions whose page area holds small vector strokes (fraction bars, radicals) -> symbols the text layer lacks."""
import sys, re, json, pymupdf as fitz
from batch import pairs
from extract import paper_lines
ov = json.load(open("overrides.json", encoding="utf-8"))
for code in sys.argv[1:]:
    pdf = pairs()[code]["PAPER"]; L, _ = paper_lines(pdf); d = fitz.open(pdf)
    starts = []; nxt = 1
    for p, y, x, s in L:
        m = re.match(r'^(\d{1,3})\s*\.', s)
        if m and int(m[1]) == nxt and x < 75: starts.append((nxt, p, y)); nxt += 1
    marks = {}
    for pno in range(len(d)):
        for dr in d[pno].get_drawings():
            r = dr["rect"]
            if r.width < 120 and r.height < 25 and r.x0 > 70 and not (r.width < 1 and r.height < 1):
                marks.setdefault(pno + 1, []).append(r.y0)
    hits = []
    for i, (n, p, y) in enumerate(starts):
        p2, y2 = (starts[i + 1][1], starts[i + 1][2]) if i + 1 < len(starts) else (p, 9999)
        ys = [yy for yy in marks.get(p, []) if y - 4 <= yy < (y2 - 4 if p2 == p else 9999)]
        if p2 != p: ys += [yy for yy in marks.get(p2, []) if yy < y2 - 4]
        if ys and str(n) not in ov.get(code, {}): hits.append(n)
    print(code, "starts", len(starts), hits)
