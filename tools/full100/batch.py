"""Dry-run the Full 100 converter over the PSC paper folder.

python batch.py survey            -> one line per pending paper (status, flags)
python batch.py draft CODE [...]  -> write drafts/<id>.json for the given codes (e.g. 003-2020)
"""
import os, re, sys, json, traceback
from collections import Counter
import pymupdf as fitz

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from build import build
from parse_key import parse_key
from facing import FACING, split

FOLDER = r"C:/CORNER STONE/COMBINED PDF/QUESTIONS AND FINAL ANSWER KEY MALAYALAM"
APP = os.path.join(HERE, "..", "..", "src", "data")
DRAFTS = os.path.join(HERE, "drafts")
PAT = re.compile(r'^(\d{4}-\d\d-\d\d) (\d{3}-\d{4}) (PAPER|KEY)\.pdf$')


def pairs():
    d = {}
    for f in os.listdir(FOLDER):
        m = PAT.match(f)
        if m:
            d.setdefault(m[2], {})[m[3]] = os.path.join(FOLDER, f)
            if m[3] == "PAPER" and m[2] in FACING: d[m[2]]["PAPER"] = split(os.path.join(FOLDER, f))
    return {k: v for k, v in sorted(d.items(), key=lambda kv: kv[0][-4:] + kv[0][:3]) if len(v) == 2}


def in_app():
    papers = json.load(open(os.path.join(APP, "fullPapers.json"), encoding="utf-8"))
    return {re.sub(r'^0+', '', p["id"].split("-")[0]) + "-" + p["id"].split("-")[1] for p in papers}


_META = None
def sheet_meta(code):
    """Row from 'Full Papers List.xlsx' for a code like '036-2023'."""
    global _META
    if _META is None:
        import openpyxl
        _META = {}
        wb = openpyxl.load_workbook(os.path.join(FOLDER, "Full Papers List.xlsx"), read_only=True)
        rows = list(wb["Full Papers List"].iter_rows(values_only=True))
        hdr = rows[3]
        for r in rows[4:]:
            if not r or not r[1]: continue
            d = dict(zip(hdr, r))
            m = re.match(r'(\d+)\s*/\s*(\d{4})', str(d["Paper Code"]))
            if m: _META.setdefault(f"{int(m[1])}-{m[2]}", []).append(d)
    n, y = code.split("-")
    return _META.get(f"{int(n)}-{y}", [])


def mal_fonts(pdf):
    s = set()
    for pg in fitz.open(pdf):
        for x in pg.get_fonts():
            n = x[3].split("+")[-1]
            if "mal" in n.lower():
                s.add(n)
    return sorted(s)


def alphacode(pdf):
    """Alphacode printed alone near the bottom-left of pages 2-4."""
    c = Counter()
    doc = fitz.open(pdf)
    for pg in list(doc)[1:4]:
        for b in pg.get_text("dict")["blocks"]:
            for l in b.get("lines", []):
                t = "".join(s["text"] for s in l["spans"]).strip()
                if re.fullmatch(r'[A-D]', t) and l["bbox"][1] > pg.rect.height * 0.85:
                    c[t] += 1
    return c.most_common(1)[0][0] if c else None


def try_one(code, files):
    r = {"code": code}
    try:
        r["fonts"] = mal_fonts(files["PAPER"])
        alpha = alphacode(files["PAPER"])
        sm = sheet_meta(code)
        sm = [s for s in sm if "English pages" not in str(s["Paper Code"])] or sm
        r["sheet"] = [(s["Paper Code"], s["Medium"], s["Alpha Code"]) for s in sm]
        if len(sm) == 1 and sm[0]["Alpha Code"] in list("ABCD"):
            if alpha and alpha != sm[0]["Alpha Code"]:
                r["alpha_conflict"] = (alpha, sm[0]["Alpha Code"])
            alpha = sm[0]["Alpha Code"]
        r["alpha"] = alpha
        date = os.path.basename(files["PAPER"])[:10]
        ov = json.load(open(os.path.join(HERE, "overrides.json"), encoding="utf-8")).get(code, {})
        ov = {int(k): v for k, v in ov.items()}
        paper, qs, unk, flags, inc = build(files["PAPER"], files["KEY"], overrides=ov, alpha=alpha or "A", code=code, date=date)
        flags = [n for n in flags if n not in ov]
        r["overridden"] = sorted(ov)
        r["incomplete"] = inc
        if len(sm) == 1:
            s0 = sm[0]
            if not paper["post"] and s0["Post"]: paper["post"] = s0["Post"]
            if not paper["categoryCode"] and s0["Category Code"]: paper["categoryCode"] = str(s0["Category Code"])
            med = {"Malayalam": "M", "English": "E", "Tamil": "T", "Kannada": "K"}.get(s0["Medium"])
            r["sheet_medium"] = s0["Medium"]
            # key PDF gave no/other medium, the sheet says English and there is no Malayalam at all
            # (English papers with a Malayalam section, e.g. 161-2023, 120-2025, stay -M as they went live)
            if med == "E" and paper["medium"] != "E" and not any(re.search(r"[ഀ-ൿ]", q["questionText"]) for q in qs):
                old = paper["id"]; new = old.rsplit("-", 1)[0] + "-E"
                paper.update(id=new, medium="E", paperCode=paper["paperCode"].rsplit("/", 1)[0] + "/E")
                for q in qs: q["paperId"] = new; q["id"] = q["id"].replace(old + "-Q", new + "-Q")
            canc = sorted(int(x) for x in re.findall(r"\d+", str(s0["Cancelled Qs"] or "")))
            mine = sorted(q["questionNumber"] for q in qs if q["status"] == "deleted")
            if canc != mine: r["cancel_mismatch"] = (canc, mine)
        r.update(id=paper["id"], unknown=sorted(unk), flags=flags, post=paper["post"][:50],
                 deleted=sum(q["status"] == "deleted" for q in qs))
        r["status"] = "unknown-glyphs" if unk else ("incomplete" if inc else "ok")
        ml = sum(1 for q in qs if re.search(r"[\u0d00-\u0d7f]", q["questionText"]))
        r["malayalam_qs"] = ml
        if r["status"] == "ok" and r.get("sheet_medium") == "Malayalam" and ml < 40:
            r["status"] = "low-malayalam"
        r["_data"] = (paper, qs)
    except Exception as e:
        r["status"] = "error"
        r["error"] = f"{type(e).__name__}: {e}"[:160]
    return r


if __name__ == "__main__":
    cmd = sys.argv[1]
    have = in_app()
    todo = {k: v for k, v in pairs().items()
            if re.sub(r'^0+', '', k.split("-")[0]) + "-" + k.split("-")[1] not in have}
    if cmd == "survey":
        for code, files in todo.items():
            r = try_one(code, files)
            r.pop("_data", None)
            print(json.dumps(r, ensure_ascii=False))
    elif cmd == "draft":
        os.makedirs(DRAFTS, exist_ok=True)
        for code in [a for a in sys.argv[2:] if not a.startswith("--")]:
            r = try_one(code, pairs()[code] if "--redo" in sys.argv else todo[code])
            if r["status"] != "ok" and not (r["status"] == "low-malayalam" and "--allow-english" in sys.argv):
                print(code, r["status"], r.get("error") or r.get("unknown") or r.get("incomplete"))
                continue
            paper, qs = r["_data"]
            json.dump({"paper": paper, "questions": qs, "flags": r["flags"], "check": {k: r.get(k) for k in ("sheet", "alpha", "cancel_mismatch", "alpha_conflict", "sheet_medium")}},
                      open(os.path.join(DRAFTS, paper["id"] + ".json"), "w", encoding="utf-8"),
                      ensure_ascii=False, indent=2)
            print(code, "->", paper["id"], "flags", r["flags"], "deleted", r["deleted"], "alpha", r["alpha"])
