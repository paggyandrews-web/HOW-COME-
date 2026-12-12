"""Run every automatic check on drafts/*.json and pick one random question per paper for a visual check.
python check_drafts.py [seed]  -> prints a report and the crop_q.py spec for the spot check."""
import json, glob, random, sys, os, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from batch import pairs
from verify_key import key_by_position
P = pairs(); random.seed(int(sys.argv[1]) if len(sys.argv) > 1 else 1)
ok, spec = True, []
for f in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), "drafts", "*.json"))):
    d = json.load(open(f, encoding="utf-8")); p = d["paper"]; qs = d["questions"]
    code = [c for c in P if f"{int(c[:3])}-{c[4:]}" == "-".join(p["id"].split("-")[:2])][0]
    k = key_by_position(P[code]["KEY"]); a = p["alphacode"]
    km = [q["questionNumber"] for q in qs if (q["correctAnswer"] or "X") != k.get(q["questionNumber"], {}).get(a)]
    F = ("questionText", "optionA", "optionB", "optionC", "optionD")
    blob = " ".join(q[x] for q in qs for x in F)
    stray = sorted({c for c in blob if (ord(c) < 32 and c != "\n") or c in "\\" or 0xE000 <= ord(c) <= 0xF8FF})
    stray += sorted(set(m[0] for m in re.finditer(r"[\u0d00-\u0d7f][`~^|{}<>\[\]@$#*=]|[`~^|{}<>\[\]@#][\u0d00-\u0d7f]", blob)))
    if re.search(r"(^|[\s(‘“])[\u0d46-\u0d48\u0d3e-\u0d4c\u0d4d]|[A-Za-z][\u0d3e-\u0d4d]|[ŠŨ]", blob): stray.append("GARBLED")
    if len(re.findall(r"[\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u017f]", blob)) > 20: stray.append("LATIN-GARBLE")
    full = len(qs) == 100 and all(all(q[x].strip() for x in F) for q in qs)
    nums = [q["questionNumber"] for q in qs] == list(range(1, 101))
    leak = [q["questionNumber"] for q in qs for x in F[1:] if re.search(r"\s\d{1,3}\.\s+[\u0d00-\u0d7fA-Za-z‘]", q[x])]
    # page footer/header ("146/2024-M ... A") carried into a question: the paper's own printed code
    _n, _y = code.split("-")
    foot = re.compile(rf"\b0*{int(_n)}\s*/\s*(?:20)?{_y[2:]}\b(?:\s*-\s*[MEKT]\b)?")
    leak += [q["questionNumber"] for q in qs for x in F if foot.search(q[x])]
    cm = d["check"]["cancel_mismatch"] or (None if d["check"]["sheet_medium"] else "NO SHEET ROW")
    good = full and nums and not km and not cm and not stray and not leak
    ok &= good
    print(f"{'OK ' if good else 'BAD'} {p['id']:12} complete {full and nums} | key mismatches {km} | sheet {cm or 'match'} | stray {stray} | leak {leak} | {p['post'][:40]}")
    spec.append(f"{code}:{random.randint(3, 97)}")
print("ALL OK" if ok else "PROBLEMS FOUND")
print("SPOT", " ".join(spec))
