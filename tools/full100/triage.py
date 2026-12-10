"""List flagged questions in drafts whose text looks like broken maths (to render), and count the rest."""
import json, glob, re
M = re.compile(r'\d\s{2,}[\d=+×÷–−]|[=+×÷]\s{3,}|\s{4}[=+×÷–−]\s{4}|\^|[-]|^\s*[=+×÷–−:]|(^|\s)\d \d \d|\b\d \d{1,2}$')
for f in sorted(glob.glob("drafts/*.json")):
    d = json.load(open(f, encoding="utf-8")); qs = d["questions"]; show = []
    for n in d["flags"]:
        q = qs[n-1]; o = [q["option" + k] for k in "ABCD"]
        if M.search(q["questionText"]) or any(M.search(x) for x in o) or len(set(o)) < 4: show.append(n)
    print(d["paper"]["id"], "render:", show, "| plain flags:", [n for n in d["flags"] if n not in show])
