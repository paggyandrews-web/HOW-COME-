import re, json, sys
from extract import paper_lines
NOISE=[r'^-\s*\d+\s*-$', r'^\[?\s*P\.?\s*T\.?\s*O\.?\s*\]?$', r'^[A-D]$', r'^\d{1,3}\s*/\s*\d{2,4}\s*[-–]?\s*[A-Z]?$',
       r'(?i)^space for rough work', r'^[—_\-–\s]{4,}$']
HDR=re.compile(r'(?i)^(directions?\s*(\(|:|q\b|for\b|\d)|instructions?\s*(for\b|:)|(qns?|questions?)\.?\s*(nos?\.?\s*)?\d+\s*(to|-|–)\s*\d+|read the (following |given )?passage|നിർദ്ദേശ(ം|ങ്ങൾ)(\s|:|$))')
SUB=re.compile(r'^(\d+\s*[.)]|\(\d+\)|\(?[ivxIVX]+\s*[.)]|\([a-d]\)|[a-d]\s*[.)]|[PQRS]\s*[.)-])(\s|$)')
def parse(path, qx_max=None):
    lines,unk=paper_lines(path)
    if qx_max is None:   # questions sit at the leftmost x among lines starting with "N."
        xs=sorted(x for p,y,x,s in lines if p>1 and re.match(r'^\d{1,3}\s*\.\s*\S',s))
        qx_max=(xs[0]+20) if xs else 75
    COVER=r'(?i)നിർദ്ദേശങ്ങൾ|instructions to (the )?candidates'
    cover={pp for pp in {l[0] for l in lines} if pp<=2 and any(re.search(COVER,s) for q,y,x,s in lines if q==pp)}
    qs={}; cur=None; field=None; nxt=1; hdr=None; hdr_open=False
    ylo,yhi={},{}
    for p,y,x,s in lines:
        ylo[p]=min(ylo.get(p,y),y); yhi[p]=max(yhi.get(p,y),y)
    prevl=None
    for p,y,x,s in lines:
        pl=prevl; prevl=(p,y,s)
        # a bare number or letter right after an option label on the same row is that option's value
        after_label = pl and pl[0]==p and abs(pl[1]-y)<=3 and re.fullmatch(r'\(?[A-D]\)',pl[2].strip())
        if any(re.match(r,s) for r in NOISE) and not (after_label and re.fullmatch(r'[A-D]',s)): continue
        if re.fullmatch(r'\d{1,3}',s) and not after_label and (y<=ylo[p]+3 or y>=yhi[p]-3
                or (int(s) in (p,p-1,p-2) and (y>=yhi[p]-80 or y<=ylo[p]+40))
                or (y>=yhi[p]-20 and 200<x<400)): continue   # page number
        if p in cover: continue
        m=re.match(r'^(\d{1,3})\s*\.\s*(.*)$',s)
        if not m and x<qx_max and cur and len(cur["opts"])==4:   # misprinted numbers: ". 7. text" and "29 text"
            m=re.match(r'^\.\s*(\d{1,3})\s*\.\s*(.*)$',s) or re.match(r'^(\d{1,3})\s+([ഀ-ൿ].{15,})$',s)
        if m and int(m[1])==1 and x<qx_max and qs and not any(q["opts"] for q in qs.values()):
            qs={}; nxt=1; cur=None   # what we had were numbered instructions, not questions
        is_q = bool(m and int(m[1])==nxt and x<qx_max)
        if not is_q and HDR.match(s):   # group instruction / passage for following questions
            r=re.search(r'(\d{1,3})\s*(?:to|-|–|&|and)\s*(\d{1,3})',s)
            hdr={"text":s.strip(),"lo":int(r[1]) if r else nxt,"hi":int(r[2]) if r else nxt,"norange":not r}; hdr_open=True; continue
        if hdr_open and not is_q:
            hdr["text"]+=("\n" if SUB.match(s) else " ")+s.strip(); continue
        if is_q:
            hdr_open=False
            pre=hdr["text"]+"\n" if hdr and hdr["lo"]<=nxt<=hdr["hi"] else ""
            cur={"q":pre+m[2].strip(),"opts":{}, "page":p, "ys":[(p,y)], "last":p, "lasty":y}; qs[nxt]=cur; field="q"
            if pre and hdr["norange"]: cur["frag"]=True   # range unknown: check which questions it covers
            nxt+=1; continue
        if cur is None: continue
        cur["ys"].append((p,y))
        # split a line that may hold several options
        parts=re.split(r'\s+(?=\(?[B-D]\)\s*)', s) if re.match(r'^\(?[A-D]\)',s) else [s]
        if len(parts)==1 and field in ("A","B","C"):
            # the next option's label in the middle of a line that carries on the current option
            nl=chr(ord(field)+1); sp=re.split(r'\s+(?=\('+nl+r'\)(\s|$))', s, maxsplit=1)[::2]
            if len(sp)==2: parts=sp
        for part in parts:
            mo=re.match(r'^\(?([A-D])\)\s*(.*)$',part)
            if mo and mo[1] not in cur["opts"] and (field=="q" or field<mo[1] or (len(parts)>1 and part is not parts[0])):
                cur["opts"][mo[1]]=mo[2].strip(); field=mo[1]; continue
            if re.fullmatch(r'[\d\s.,+\-×÷=/()²³]{1,6}',part): cur["frag"]=True
            if re.search(r'[\ue000-\uf8ff]',part): cur["frag"]=True
            if field=="q":
                same_row = cur.get("last")==p and abs(y-cur.get("lasty",-99))<=3
                sep="    " if same_row else ("\n" if SUB.match(part) else " ")
                cur["last"],cur["lasty"]=p,y
                cur["q"]=(cur["q"]+sep+part).strip()
            else:
                cur["opts"][field]=(cur["opts"][field]+" "+part).strip()
    gaps=[]
    for q in qs.values():
        ys=sorted(set(q["ys"]))
        gaps+= [b[1]-a[1] for a,b in zip(ys,ys[1:]) if a[0]==b[0] and b[1]-a[1]>4]
    gaps.sort(); med=gaps[len(gaps)//2] if gaps else 18
    for q in qs.values():
        q.pop("last",None); q.pop("lasty",None)
        ys=sorted(set(q.pop("ys")))
        tight=any(a[0]==b[0] and 4<b[1]-a[1]<0.6*med for a,b in zip(ys,ys[1:]))
        frag=bool(q.pop("frag",False))
        q["layout_flag"]=tight or frag
    return qs,unk
if __name__=="__main__":
    qs,unk=parse(sys.argv[1])
    print("unknown:",unk,"questions:",len(qs))
    bad=[n for n,q in qs.items() if sorted(q["opts"])!=list("ABCD") or not q["q"] or any(not v for v in q["opts"].values())]
    print("incomplete:",bad); print("layout flags:",[n for n,q in qs.items() if q["layout_flag"]])
    json.dump({n:q for n,q in qs.items()},open(sys.argv[2],"w",encoding="utf-8"),ensure_ascii=False,indent=1)
