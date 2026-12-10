import json,glob,re,sys
pat=re.compile(r'[\d=×÷+−\-()]\s{3,}[\d=×÷+−\-()]|^[)=×÷+]|\(\s*$|[\uf000-\uf8ff]|\s[×÷=+−]\s*$|\d\s+\d\s+\d')
def bad(v):
    v=v or ""
    return pat.search(v) or v.count("(")!=v.count(")")
out={}
for f in sorted(glob.glob("drafts/*.json")):
    d=json.load(open(f,encoding="utf-8")); Q=d["questions"] if isinstance(d,dict) else d
    pid=f.split("\\")[-1].split("/")[-1][:-5]
    out[pid]=[q["questionNumber"] for q in Q if any(bad(q[k]) for k in ("questionText","optionA","optionB","optionC","optionD"))]
    print(pid,out[pid])
