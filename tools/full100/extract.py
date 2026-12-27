import sys, re, pymupdf as fitz
from shree2uni import convert, convert_variant, Unknown
SUP=str.maketrans("0123456789+-=()n","⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿ")
def sup(t):
    s=t.strip().replace("–","-").replace("−","-")
    # raised ordinal suffix (15th, 1st): the app can't render ^(th), so keep it as plain text
    if re.fullmatch(r"(?i)st|nd|rd|th", s): return s
    return s.translate(SUP) if all(c in "0123456789+-=()n" for c in s) else "^("+s+")"
SYMBOL={0xf02b:"+",0xf02d:"–",0xf03d:"=",0xf0b4:"×",0xf0b8:"÷",0xf0b1:"±",0xf028:"(",0xf029:")",0xf02f:"/",
        0xf0a3:"≤",0xf0b3:"≥",0xf0b9:"≠",0xf0d6:"√",0xf070:"π",0xf071:"θ",0xf0b0:"°",0xf0ae:"→",0xf0bb:"≈",0xf0a5:"∞",0xf044:"Δ",0xf061:"α",0xf062:"β",0xf067:"γ",0xf06d:"μ",0xf0d7:"·",0xf025:"%",0xf02e:".",0xf02c:","}
# Helvetica advance widths of the capitals (regular, bold) that differ from their small letter
CAPW={"a":(.667,.722),"b":(.667,.722),"c":(.722,.722),"d":(.722,.722),"e":(.667,.667),"f":(.611,.611),"g":(.778,.778),"h":(.722,.722),
      "j":(.5,.556),"k":(.667,.722),"l":(.556,.611),"m":(None,.833),"n":(.722,.722),"o":(.778,.778),"p":(.667,.667),"q":(.778,.778),
      "r":(.722,.722),"s":(.667,.667),"t":(.611,.611),"u":(.722,.722),"v":(.667,.667),"w":(.944,.944),"x":(.667,.667),"y":(.667,.667),"z":(.611,.611)}
def fix_caps(pg,RL):
    """Some Helvetica subsets (2025-26 papers) map capitals to small letters. The width of the glyph tells them apart;
    a regular M is as wide as m, so it is told as glyph 1 of the subset whose glyph 2 is D."""
    hel=lambda f: "HELVETICA" in f.upper()
    cap=lambda sp,c: c["c"] in CAPW and (CAPW[c["c"]]["BOLD" in sp["font"].upper()] or 9) and abs((c["bbox"][2]-c["bbox"][0])/sp["size"]-(CAPW[c["c"]]["BOLD" in sp["font"].upper()] or 9))<0.012
    H=[(sp,c) for l in RL for sp in l["spans"] if hel(sp["font"]) for c in sp["chars"]]
    if not any(c["c"]=="d" and cap(sp,c) for sp,c in H): return
    ms={(round(ch[2][0],1),round(ch[2][1],1)) for t in pg.get_texttrace() if hel(t["font"]) for ch in t["chars"] if ch[0]==109 and ch[1]==1}
    for sp,c in H:
        if cap(sp,c) or (c["c"]=="m" and "BOLD" not in sp["font"].upper() and (round(c["origin"][0],1),round(c["origin"][1],1)) in ms): c["c"]=c["c"].upper()
def norm(s):
    s=s.translate(SYMBOL)
    return s.replace("\u0d46\u0d0e","ഐ").replace("\u0d46\u0d10","\u0d10").replace("്യ്ര","്ര്യ").replace("ഒാ","ഓ").replace("ഇൗ","ഈ").replace("ഒൗ","ഔ").replace("ഉൗ","ഊ").replace("\u0d46\u0d3e","\u0d4a").replace("\u0d47\u0d3e","\u0d4b").replace("\u00ad","-").replace("\ufb01","fi").replace("\ufb02","fl").replace("\ufb00","ff").replace("\ufb03","ffi").replace("\ufb04","ffl")
SHREE0501=("025-2024 PAPER", "060-2025 PAPER", "084-2025 PAPER")
def main_base(spans):
    """baseline of the span with the most visible characters (a lone oversized placeholder glyph
    must not set the baseline of the line)"""
    return max(spans,key=lambda s:(sum(1 for c in s["chars"] if c["c"].strip()),s["size"]))["origin"][1]
def rows(RL):
    """Kartika pages: lines sharing a baseline form one row, read left to right; a row keeps the place
    of its earliest line (rawdict sometimes puts the end of a row before the question number)."""
    def bl(l):
        sp=[s for s in l["spans"] if s["chars"]]
        if not sp: return None
        return main_base(sp)
    B=[bl(l) for l in RL]
    # only lines with Kartika text are regrouped; others (fraction digits, symbols) keep their place
    idx=[i for i in range(len(RL)) if B[i] is not None]
    rs=[]
    for i in sorted(idx,key=lambda i:B[i]):
        if rs and abs(B[i]-B[rs[-1][-1]])<1.0: rs[-1].append(i)
        else: rs.append([i])
    rs.sort(key=min)
    return [RL[i] for r in rs for i in sorted(r,key=lambda i:RL[i]["bbox"][0])]
def paper_lines(path):
    doc=fitz.open(path); lines=[]; unknown=set(); lastx1=0; pmeta=None
    for pno,pg in enumerate(doc):
        kg={}; imgk=set(); kx1={}
        if any("Kartika" in f[3] for f in doc.get_page_fonts(pno)):
            from kartika import doc_maps
            km=doc_maps(doc)
            for sp in pg.get_texttrace():
                if "Kartika" in sp["font"]:
                    mm=km["bold" if "Bold" in sp["font"] else "regular"]
                    prevk=None; prev_known=False
                    for ch in sp["chars"]:
                        pos=(round(ch[2][0],2),round(ch[2][1],2))
                        if ch[1]==-1:
                            # no glyph id: a simple-encoded subset, its ToUnicode text is right.
                            # same position as a decoded glyph -> just that glyph's extra code points
                            if pos==prevk and prev_known: continue
                            u=chr(ch[0])
                            if u in "\u200c\u200d": u=""
                            if pos==prevk and not prev_known: kg[key]+=u
                            else: key=pos+(len(kg),); kg[key]=u; kx1[key]=ch[3][2]
                            prevk=pos; prev_known=False; continue
                        key=pos+(len(kg),)   # several glyphs can share one origin (zero-advance marks)
                        kg[key]=mm.get(ch[1], " " if ch[0]==32 else "\ufffd"); kx1[key]=ch[3][2]; prevk=pos; prev_known=True
            from kartika import image_glyphs
            for x,y,u,x1 in image_glyphs(doc,pg,kg):
                for j,g in enumerate(u.split("|")):
                    key=(round(x+0.01*j,2),y,len(kg)); kg[key]=g; kx1[key]=x1; imgk.add(key)
        kgi={}; used=set(); ps=len(lines); pbase=[]; pheight=[]; psize=[]
        for k in kg:
            for yy in (round(k[1])-1,round(k[1]),round(k[1])+1): kgi.setdefault(yy,[]).append(k)
        RL=[l for b in pg.get_text("rawdict",sort=True)["blocks"] for l in b.get("lines",[])]
        fix_caps(pg,RL)
        if imgk: RL=rows(RL)   # only pages with pictured letters (their rows come out of order)
        if True:
            for li,l in enumerate(RL):
                spans=[sp for sp in l["spans"] if sp["chars"]]
                if not spans: continue
                big=max(sp["size"] for sp in spans)
                base=max(sp["origin"][1] for sp in spans if sp["size"]==big)
                if imgk: base=main_base(spans)
                parts=[]; kbuf=[]; prevx=None; lk=[]; kstart=None; kend=False; strand=[]
                for si,sp in enumerate(spans):
                    if kg and si+1<len(spans) and not "".join(c["c"] for c in sp["chars"]).strip() \
                       and abs(spans[si+1]["chars"][0]["origin"][0]-sp["chars"][0]["origin"][0])<0.5:
                        continue   # zero-width space glyph laid over the next letter
                    if "KARTIKA" in sp["font"].upper() and kg:
                        # take glyphs straight from the trace: rawdict sometimes drops pre-base signs
                        ys=sp["chars"][0]["origin"][1]; xe=sp["chars"][-1]["origin"][0]+0.05
                        xs=prevx if prevx is not None else sp["chars"][0]["origin"][0]-15
                        for k in sorted(k for k in kgi.get(round(ys),()) if k not in used and abs(k[1]-ys)<0.6 and xs<k[0]<=xe):
                            used.add(k); g=kg[k]; lk.append((k,g==" "))
                            if kstart is None: kstart=not parts
                            if g==" " and any(k2[2]>k[2] and kg[k2].strip() and abs(k2[0]-k[0])<0.3 and abs(k2[1]-k[1])<0.6 for k2 in kgi.get(round(ys),())):
                                # zero-width separator glyph sitting on the next letter: after a virama it keeps
                                # the chandrakkala visible (ZWNJ), elsewhere it is nothing
                                if kbuf and kbuf[-1].endswith("\u0d4d"): kbuf.append("\u200c")
                                continue
                            if g=="\ufffd": unknown.add("kartika glyph")
                            kbuf.append(g)
                        prevx=xe; kend=True; continue
                    if sp["chars"]: prevx=sp["chars"][-1]["origin"][0]+0.05
                    kend=False
                    if kbuf:
                        from kartika import reorder
                        parts.append(reorder(kbuf)); kbuf=[]
                    txt="".join(c["c"] for c in sp["chars"])
                    fu=sp["font"].upper()
                    if re.search(r"SHREE-?MAL", fu):
                        # zero-width "-": a line-break hint some papers put between syllables
                        cs=sp["chars"]
                        # (also at a line end or beside a space: ഉണ്ടാ- കുന്നത്, ലോക- വ്യാപാര; a digit or dash beside it keeps it)
                        txt="".join(c["c"] for i,c in enumerate(cs) if not (c["c"]=="-" and c["bbox"][2]-c["bbox"][0]<0.5
                                    and not (i>0 and re.match(r"[\d\-–]",cs[i-1]["c"])) and not (i<len(cs)-1 and re.match(r"[\d\-–]",cs[i+1]["c"]))
                                    and any(i+d<len(cs) and i+d>=0 and not cs[i+d]["c"].isspace() for d in (-1,1))))
                        # a hint ending the printed line splits a word: mark it so build.py joins the halves
                        t0="".join(c["c"] for c in cs).rstrip(); j=len(t0)-1
                        wrap=(si==len(spans)-1 and j>0 and t0[j]=="-" and cs[j]["bbox"][2]-cs[j]["bbox"][0]<0.5
                              and not re.match(r"[\s\d\-–]",t0[j-1]))
                        # some Kartika papers use Shree only as Word's fallback font: named -001, encoded 0501
                        try: txt=convert_variant(txt, "X" if "MALX" in fu else "001" if "-001" in fu and not any(c in path for c in SHREE0501) else "0501")
                        except Unknown as e: unknown.add(str(e)); txt="⟦?⟧"
                        if wrap: txt=txt.rstrip()+"\u2063"
                    if txt.strip() and sp["size"]<0.8*big and sp["origin"][1]<base-1.5:
                        txt=sup(txt)
                    parts.append(txt)
                if kg and kend and prevx is not None:
                    # trace glyphs just past the last Kartika span (rawdict can drop a final sign), and
                    # pictured letters a little further out
                    nx=next((r for r in RL[li+1:li+2] if r["spans"] and r["spans"][0]["chars"]
                             and abs(r["spans"][0]["origin"][1]-base)<1 and r["bbox"][0]>l["bbox"][0]),None)
                    lim=nx["bbox"][0]-0.5 if nx else l["bbox"][2]+15
                    for k in sorted(k for k in kgi.get(round(base),()) if k not in used and abs(k[1]-base)<0.6
                                    and prevx<k[0]<lim and (k in imgk or (re.search(r"[\u0d00-\u0d7f]",kg[k]) and kg[k] not in ("\u0d46","\u0d47","\u0d48","\u0d4d\u0d30")))):
                        used.add(k); kbuf.append(kg[k]); lk.append((k,False)); kend=True
                if kbuf:
                    from kartika import reorder
                    while kbuf and len(strand)<len(kbuf) and kbuf[-1-len(strand)] in ("\u0d46","\u0d47","\u0d48","\u0d4d\u0d30"):
                        strand.insert(0,kbuf[-1-len(strand)])
                    parts.append(reorder(kbuf)); kbuf=[]
                s=norm(re.sub(r"[\x00-\x08\x0b-\x1f]","","".join(parts)).strip())
                if not s: continue
                LBL=r'^(\(?[A-Da-d]\)|\d{1,3}\s*\.|\([ivxIVX]+\))$'
                if kg and lines and lines[-1][0]==pno+1 and abs(lines[-1][1]-round(l["bbox"][1]))<=3 \
                   and 0<=l["bbox"][0]-lastx1<=25 and not re.match(LBL,s) and not re.match(LBL,lines[-1][3]):
                    # justified Kartika text comes out one word per line: rejoin the row
                    prev=lines[-1][3]; sep=" " if l["bbox"][0]-lastx1>1.2 else ""
                    if pmeta and lk and kstart and pmeta[2] and lk[0][0][2]==pmeta[0][2]+1 and not pmeta[1] and not lk[0][1] \
                       and lk[0][0][0]-kx1.get(pmeta[0],-99)<1.5:
                        # the next glyph in the trace: one word split across two rawdict lines
                        sep=""
                        ps_=pmeta[3]; m=re.match(r"[\u0d15-\u0d39](\u0d4d[\u0d15-\u0d39])*",s)
                        if ps_ and m and prev.endswith("".join(ps_)):
                            sg=[x for x in ps_ if x=="\u0d4d\u0d30"]+[x for x in ps_ if x!="\u0d4d\u0d30"]
                            prev=prev[:-len("".join(ps_))]; s=norm(m.group(0)+"".join(sg)+s[m.end():])
                    lines[-1]=lines[-1][:3]+(prev+sep+s,); lastx1=l["bbox"][2]
                    if lk: pmeta=(lk[-1][0],lk[-1][1],kend,strand)
                    continue
                pmeta=(lk[-1][0],lk[-1][1],kend,strand) if lk else None
                lines.append((pno+1,round(l["bbox"][1]),round(l["bbox"][0]),s)); lastx1=l["bbox"][2]; pbase.append(base); pheight.append(l['bbox'][3]-l['bbox'][1]); psize.append(big)
        if kg and len(pbase)==len(lines)-ps:
            # a line holding a raised fraction numerator has its top edge far above its text: rawdict
            # then sorts it before the question number. Move only such lines, keyed by their baseline.
            seg=lines[ps:]; tall=[i for i in range(len(seg)) if pheight[i]>1.5*psize[i]]
            for i in sorted(tall,reverse=True):
                ln=seg.pop(i); key=pbase[i]-0.6*psize[i]
                j=next((k for k in range(len(seg)) if seg[k][1]>key),len(seg)); seg.insert(j,ln)
            lines[ps:]=seg
    return lines, unknown
if __name__=="__main__":
    lines,unk=paper_lines(sys.argv[1])
    print("UNKNOWN:",unk)
    for p,y,x,s in lines:
        if p in map(int,sys.argv[2].split(",")): print(p,y,x,s)
