"""Re-convert every live Full 100 paper that came from this tool and diff with the app.
python regress.py          -> show differences
python regress.py --apply  -> also write them into src/data/fullQuestions.json"""
import json, os, re, sys, shutil, subprocess
H = os.path.dirname(os.path.abspath(__file__)); Q = os.path.join(H, "../../src/data/fullQuestions.json")
sys.path.insert(0, H)
from batch import pairs, try_one
FIRST_TOOL_PAPER = 62   # papers before this index were added by hand earlier
P = pairs(); papers = json.load(open(os.path.join(H, "../../src/data/fullPapers.json"), encoding="utf-8"))[FIRST_TOOL_PAPER:]
ids = {p["id"] for p in papers}
qs = json.load(open(Q, encoding="utf-8")); app = {q["id"]: q for q in qs}; ch = 0
for code in P:
    if f"{int(code[:3])}-{code[4:]}-M" not in ids: continue
    r = try_one(code, P[code]); _, new = r["_data"]
    if r["status"] not in ("ok", "low-malayalam"): print("STATUS", code, r["status"], r.get("incomplete"))
    for q in new:
        for k in q:
            if q[k] != app[q["id"]][k]:
                ch += 1; print(q["id"], k, "\n   OLD", repr(app[q["id"]][k])[:150], "\n   NEW", repr(q[k])[:150])
                if "--apply" in sys.argv: app[q["id"]][k] = q[k]
if "--apply" in sys.argv and ch:
    with open(Q, "w", encoding="utf-8", newline="\n") as fh: json.dump(qs, fh, ensure_ascii=False, indent=2)
print("papers", len(ids), "changed fields", ch, "(applied)" if "--apply" in sys.argv else "")
