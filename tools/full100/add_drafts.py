"""Append every drafts/*.json to the app's Full 100 data (refuses duplicates), validate, move drafts to drafts/added/."""
import json, glob, shutil, os
H = os.path.dirname(os.path.abspath(__file__))
P, Q = os.path.join(H, "../../src/data/fullPapers.json"), os.path.join(H, "../../src/data/fullQuestions.json")
papers = json.load(open(P, encoding="utf-8")); qs = json.load(open(Q, encoding="utf-8"))
have = {p["id"] for p in papers}; added = []
drafts = sorted(glob.glob(os.path.join(H, "drafts", "*.json")))
for f in drafts:
    d = json.load(open(f, encoding="utf-8")); pid = d["paper"]["id"]
    assert pid not in have and not any(q["paperId"] == pid for q in qs), pid + " already in app"
    assert [q["questionNumber"] for q in d["questions"]] == list(range(1, 101)), pid
    papers.append(d["paper"]); qs.extend(d["questions"]); added.append(pid)
for path, data in ((P, papers), (Q, qs)):
    with open(path, "w", encoding="utf-8", newline="\n") as fh: json.dump(data, fh, ensure_ascii=False, indent=2)
p2 = json.load(open(P, encoding="utf-8")); q2 = json.load(open(Q, encoding="utf-8"))
assert len({p["id"] for p in p2}) == len(p2) and len({q["id"] for q in q2}) == len(q2)
os.makedirs(os.path.join(H, "drafts", "added"), exist_ok=True)
for f in drafts: shutil.move(f, os.path.join(H, "drafts", "added", os.path.basename(f)))
print("added:", added); print("papers:", len(p2), "questions:", len(q2))
