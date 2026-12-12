"""Find underlined words the converter missed (it does not detect underlines).
python underlines.py              -> every draft in drafts/
python underlines.py CODE...      -> those papers (draft if there is one, else the live app data)

An underline is a thin drawn line/rect under words. Fraction bars and table rules are drawn the
same way, so a hit is reported only when the question mentions underlining (underline/അടിവര) or
the marked words are plain English words. Check each hit on the page image (crop_q.py), then mark
it as __word__ with ov.sub(code, n, "word", "__word__"). Malayalam words come out in Shree code
here: read them from the image.
Also lists questions that mention underlining but have no __mark__ and no line was found."""
import json, os, re, sys, glob
import pymupdf
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
from batch import pairs

F = ("questionText", "optionA", "optionB", "optionC", "optionD")
MENTION = re.compile(r"(?i)underlin|അടിവര")
SKIP = re.compile(r"(?i)(column|list|sl\. ?no\.?|[a-d]|i+v?|v|[ivx]+\. .*|[a-d]\. .*)")


def marks(pdf):
    """[(question number, underlined text)] for every thin line with words just above it."""
    out = []
    for pg in pymupdf.open(pdf):
        words = pg.get_text("words"); lines = []
        for dr in pg.get_drawings():
            for it in dr["items"]:
                if it[0] == "l":
                    a, b = it[1], it[2]
                    if abs(a.y - b.y) < 1 and 6 < abs(a.x - b.x) < 300: lines.append((min(a.x, b.x), max(a.x, b.x), a.y))
                elif it[0] == "re":
                    r = it[1]
                    if r.height < 1.6 and 6 < r.width < 300: lines.append((r.x0, r.x1, r.y1))
        qpos = sorted((w[1], int(w[4][:-1])) for w in words if re.fullmatch(r"\d{1,3}\.", w[4]) and w[0] < 90)
        for x0, x1, y in lines:
            ws = [w[4] for w in words if (w[1] + w[3]) / 2 < y <= w[3] + 3 and x0 - 1 <= (w[0] + w[2]) / 2 <= x1 + 1]
            qn = [n for yy, n in qpos if yy <= y + 2]
            if ws and qn: out.append((qn[-1], " ".join(ws)))
    return out


def questions(code):
    num, yr = code.split("-")
    for m in "METK":
        f = os.path.join(H, "drafts", f"{int(num)}-{yr}-{m}.json")
        if os.path.exists(f):
            d = json.load(open(f, encoding="utf-8")); return "draft", {q["questionNumber"]: q for q in d["questions"]}
    qs = json.load(open(os.path.join(H, "../../src/data/fullQuestions.json"), encoding="utf-8"))
    pid = next((q["paperId"] for q in qs if re.fullmatch(rf"0*{int(num)}-{yr}-[METK]", q["paperId"])), None)
    return "live", {q["questionNumber"]: q for q in qs if q["paperId"] == pid}


P = pairs()
codes = sys.argv[1:] or sorted({f"{int(m[1]):03d}-{m[2]}" for f in glob.glob(os.path.join(H, "drafts", "*.json"))
                                for m in [re.match(r"(\d+)-(\d{4})-[METK]\.json$", os.path.basename(f))] if m})
for code in codes:
    src, Q = questions(code)
    if not Q: print(code, "no questions found"); continue
    hits = {}
    for n, w in marks(P[code]["PAPER"]):
        q = Q.get(n)
        if not q: continue
        blob = " ".join(q[k] or "" for k in F)
        toks = re.findall(r"[A-Za-z]+", w)
        eng = (re.fullmatch(r"[A-Za-z][A-Za-z ,.!?'’-]{2,}", w) and not SKIP.fullmatch(w.strip())
               and not any(re.search(r"[a-z][A-Z]", t) for t in toks)          # Shree-coded Malayalam (yzLpU)
               and any(len(t) >= 3 and re.search(r"[aeiouy]", t) for t in toks))  # maths fragments (y d)
        if (MENTION.search(blob) or eng) and f"__{w.strip(' .,:')}__" not in blob and "__" not in blob:
            hits.setdefault(n, []).append(w)
    lost = [n for n, q in Q.items() if n not in hits and MENTION.search(" ".join(q[k] or "" for k in F))
            and "__" not in " ".join(q[k] or "" for k in F)]
    print(f"{code} ({src}) underlined, not marked: {hits or 'none'} | mentions underline, nothing found: {lost or 'none'}")
