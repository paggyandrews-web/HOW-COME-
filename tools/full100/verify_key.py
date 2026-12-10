"""Independent answer check: re-read a key PDF by cell position and compare with a draft."""
import re, pymupdf as fitz
def key_by_position(path):
    out={}
    for pg in fitz.open(path):
        words=pg.get_text("words"); rows={}
        for w in words: rows.setdefault(round(w[1]),[]).append(w)
        heads=None
        for y in sorted(rows):
            t=sorted([w for w in rows[y] if w[4] in ("A","B","C","D")],key=lambda w:w[0])
            if [w[4] for w in t][:4]==list("ABCD"): heads=t; hy=y; break
        if not heads: continue
        cols=[((w[0]+w[2])/2,w[4]) for w in heads]
        for y,ws in rows.items():
            if y<=hy+2: continue
            nums=[w for w in ws if re.fullmatch(r"\d{1,3}",w[4])]
            lets=[w for w in ws if w[4] in ("A","B","C","D","X")]
            for n in nums:
                nx=[m[0] for m in nums if m[0]>n[0]]; lim=min(nx) if nx else 1e9
                for c in [w for w in lets if n[2]<w[0]<lim]:
                    cx=(c[0]+c[2])/2
                    cand=[(abs(cx-x),name) for x,name in cols if n[2]<x<lim]
                    if cand: out.setdefault(int(n[4]),{})[min(cand)[1]]=c[4]
    return out
