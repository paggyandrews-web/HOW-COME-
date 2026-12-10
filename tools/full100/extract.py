import sys, re, pymupdf as fitz
from shree2uni import convert, convert_variant, Unknown
SUP=str.maketrans("0123456789+-=()n","⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿ")
def sup(t):
    s=t.strip().replace("–","-").replace("−","-")
    return s.translate(SUP) if all(c in "0123456789+-=()n" for c in s) else "^("+s+")"
SYMBOL={0xf02b:"+",0xf02d:"–",0xf03d:"=",0xf0b4:"×",0xf0b8:"÷",0xf0b1:"±",0xf028:"(",0xf029:")",0xf02f:"/",
        0xf0a3:"≤",0xf0b3:"≥",0xf0b9:"≠",0xf0d6:"√",0xf070:"π",0xf071:"θ",0xf0b0:"°",0xf0ae:"→",0xf0bb:"≈",0xf0a5:"∞",0xf044:"Δ",0xf061:"α",0xf062:"β",0xf067:"γ",0xf06d:"μ",0xf0d7:"·",0xf025:"%",0xf02e:".",0xf02c:","}
def norm(s):
    s=s.translate(SYMBOL)
    return s.replace("\u0d46\u0d0e","ഐ").replace("\u0d46\u0d10","\u0d10").replace("്യ്ര","്ര്യ").replace("ഒാ","ഓ").replace("ഇൗ","ഈ").replace("ഉൗ","ഊ").replace("\u0d46\u0d3e","\u0d4a").replace("\u0d47\u0d3e","\u0d4b").replace("\u00ad","-").replace("\ufb01","fi").replace("\ufb02","fl").replace("\ufb00","ff").replace("\ufb03","ffi").replace("\ufb04","ffl")
def paper_lines(path):
    doc=fitz.open(path); lines=[]; unknown=set(); lastx1=0
    for pno,pg in enumerate(doc):
        kg={}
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
                            else: key=pos+(len(kg),); kg[key]=u
                            prevk=pos; prev_known=False; continue
                        key=pos+(len(kg),)   # several glyphs can share one origin (zero-advance marks)
                        kg[key]=mm.get(ch[1], " " if ch[0]==32 else "\ufffd"); prevk=pos; prev_known=True
        kgi={}; used=set(); ps=len(lines); pbase=[]; pheight=[]; psize=[]
        for k in kg:
            for yy in (round(k[1])-1,round(k[1]),round(k[1])+1): kgi.setdefault(yy,[]).append(k)
        for b in pg.get_text("rawdict",sort=True)["blocks"]:
            for l in b.get("lines",[]):
                spans=[sp for sp in l["spans"] if sp["chars"]]
                if not spans: continue
                big=max(sp["size"] for sp in spans)
                base=max(sp["origin"][1] for sp in spans if sp["size"]==big)
                parts=[]; kbuf=[]; prevx=None
                for si,sp in enumerate(spans):
                    if kg and si+1<len(spans) and not "".join(c["c"] for c in sp["chars"]).strip() \
                       and abs(spans[si+1]["chars"][0]["origin"][0]-sp["chars"][0]["origin"][0])<0.5:
                        continue   # zero-width space glyph laid over the next letter
                    if "KARTIKA" in sp["font"].upper() and kg:
                        # take glyphs straight from the trace: rawdict sometimes drops pre-base signs
                        ys=sp["chars"][0]["origin"][1]; xe=sp["chars"][-1]["origin"][0]+0.05
                        xs=prevx if prevx is not None else sp["chars"][0]["origin"][0]-15
                        for k in sorted(k for k in kgi.get(round(ys),()) if k not in used and abs(k[1]-ys)<0.6 and xs<k[0]<=xe):
                            used.add(k); g=kg[k]
                            if g==" " and any(k2[2]>k[2] and kg[k2].strip() and abs(k2[0]-k[0])<0.3 and abs(k2[1]-k[1])<0.6 for k2 in kgi.get(round(ys),())):
                                # zero-width separator glyph sitting on the next letter: after a virama it keeps
                                # the chandrakkala visible (ZWNJ), elsewhere it is nothing
                                if kbuf and kbuf[-1].endswith("\u0d4d"): kbuf.append("\u200c")
                                continue
                            if g=="\ufffd": unknown.add("kartika glyph")
                            kbuf.append(g)
                        prevx=xe; continue
                    if sp["chars"]: prevx=sp["chars"][-1]["origin"][0]+0.05
                    if kbuf:
                        from kartika import reorder
                        parts.append(reorder(kbuf)); kbuf=[]
                    txt="".join(c["c"] for c in sp["chars"])
                    fu=sp["font"].upper()
                    if re.search(r"SHREE-?MAL", fu):
                        try: txt=convert_variant(txt, "001" if "-001" in fu else "0501")
                        except Unknown as e: unknown.add(str(e)); txt="⟦?⟧"
                    if txt.strip() and sp["size"]<0.8*big and sp["origin"][1]<base-1.5:
                        txt=sup(txt)
                    parts.append(txt)
                if kbuf:
                    from kartika import reorder
                    parts.append(reorder(kbuf)); kbuf=[]
                s=norm(re.sub(r"[\x00-\x08\x0b-\x1f]","","".join(parts)).strip())
                if not s: continue
                LBL=r'^(\(?[A-Da-d]\)|\d{1,3}\s*\.|\([ivxIVX]+\))$'
                if kg and lines and lines[-1][0]==pno+1 and abs(lines[-1][1]-round(l["bbox"][1]))<=3 \
                   and 0<=l["bbox"][0]-lastx1<=25 and not re.match(LBL,s) and not re.match(LBL,lines[-1][3]):
                    # justified Kartika text comes out one word per line: rejoin the row
                    lines[-1]=lines[-1][:3]+(lines[-1][3]+(" " if l["bbox"][0]-lastx1>1.2 else "")+s,); lastx1=l["bbox"][2]; continue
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
