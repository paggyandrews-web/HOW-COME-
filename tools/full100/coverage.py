"""Every Malayalam word printed in the paper must appear in the draft: catches dropped lines."""
import sys, re, json, collections
from batch import pairs
from extract import paper_lines
for code in sys.argv[1:]:
    num, yr = code.split("-"); pid = f"{int(num)}-{yr}-M"
    d = json.load(open(f"drafts/{pid}.json", encoding="utf-8")); Q = d["questions"] if isinstance(d, dict) else d
    have = collections.Counter(w for q in Q for k in ("questionText","optionA","optionB","optionC","optionD") for w in re.findall(r'[ഀ-ൿ]+', q[k] or ""))
    L, _ = paper_lines(pairs()[code]["PAPER"])
    fifty = next(i for i, l in enumerate(L) if re.match(r'^50\s*\.', l[3]) and l[2] < 75)
    start = max(i for i, l in enumerate(L[:fifty]) if re.match(r'^1\s*\.', l[3]) and l[2] < 75)
    need = collections.Counter(w for p, y, x, s in L[start:] for w in re.findall(r'[ഀ-ൿ]+', s))
    miss = {w: n - have[w] for w, n in need.items() if n > have[w]}
    lines = [(p, s[:70]) for p, y, x, s in L[start:] if any(w in miss for w in re.findall(r'[ഀ-ൿ]+', s))]
    print(code, "missing words", sum(miss.values()), miss if len(miss) < 12 else "", lines[:8] if len(miss) >= 12 else "")
