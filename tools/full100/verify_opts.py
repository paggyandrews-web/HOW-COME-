"""Check that ASCII options sit next to their own (A)/(B)/(C)/(D) label in the PDF.
Catches options extracted in the wrong order (seen with maths fonts).
python verify_opts.py drafts            -> check drafts/*.json
python verify_opts.py app               -> check live papers made by this tool"""
import json, glob, os, re, sys
import pymupdf as fitz
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
from batch import pairs
LAB = re.compile(r'^\(?([A-D])\)$')
def squash(s): return re.sub(r'[\s–\-−]', '', s).lower()
def labelled(pdf):
    """per page: list of (label, y, text to the right of the label on that line)"""
    out = []
    for pno, pg in enumerate(fitz.open(pdf), 1):
        ws = pg.get_text("words")
        rows = {}
        for w in ws: rows.setdefault(round((w[1] + w[3]) / 2 / 3), []).append(w)
        for key, r in rows.items():
            r.sort(key=lambda w: w[0])
            labs = [i for i, w in enumerate(r) if LAB.match(w[4])]
            for j, i in enumerate(labs):
                end = labs[j + 1] if j + 1 < len(labs) else len(r)
                out.append((pno, LAB.match(r[i][4])[1], r[i][1], " ".join(w[4] for w in r[i + 1:end])))
    return out
def check(code, qs):
    L = labelled(pairs()[code]["PAPER"]); bad = []
    for q in qs:
        for k in "ABCD":
            v = q["option" + k]
            if not v or not re.fullmatch(r'[\x20-\x7e×÷√²³–—’‘]+', v) or len(squash(v)) < 1: continue
            hits = [lab for p, lab, y, t in L if squash(t) == squash(v)]
            if hits and k not in hits: bad.append((q["questionNumber"], k, v, sorted(set(hits))))
    return bad
if __name__ == "__main__":
    P = pairs()
    if sys.argv[1] == "drafts":
        items = [(json.load(open(f, encoding="utf-8"))) for f in sorted(glob.glob(os.path.join(H, "drafts", "*.json")))]
        items = [(d["paper"]["id"], d["questions"]) for d in items]
    else:
        papers = json.load(open(os.path.join(H, "../../src/data/fullPapers.json"), encoding="utf-8"))[62:]
        allq = json.load(open(os.path.join(H, "../../src/data/fullQuestions.json"), encoding="utf-8"))
        items = [(p["id"], [q for q in allq if q["paperId"] == p["id"]]) for p in papers]
    for pid, qs in items:
        code = [c for c in P if f"{int(c[:3])}-{c[4:]}" == "-".join(pid.split("-")[:2])][0]
        b = check(code, qs); print(pid, "suspect:", b[:8] if b else "none")
