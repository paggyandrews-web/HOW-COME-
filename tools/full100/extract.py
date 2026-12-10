import sys, re, pymupdf as fitz
from shree2uni import convert, convert_variant, Unknown
SUP=str.maketrans("0123456789+-=()n","⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿ")
def sup(t):
    s=t.strip().replace("–","-").replace("−","-")
    return s.translate(SUP) if all(c in "0123456789+-=()n" for c in s) else "^("+s+")"
def norm(s):
    return s.replace("\u0d46\u0d0e","ഐ").replace("്യ്ര","്ര്യ").replace("ഒാ","ഓ").replace("ഇൗ","ഈ").replace("ഉൗ","ഊ").replace("\u0d46\u0d3e","\u0d4a").replace("\u0d47\u0d3e","\u0d4b").replace("\ufb01","fi").replace("\ufb02","fl").replace("\ufb00","ff").replace("\ufb03","ffi").replace("\ufb04","ffl")
def paper_lines(path):
    doc=fitz.open(path); lines=[]; unknown=set()
    for pno,pg in enumerate(doc):
        for b in pg.get_text("rawdict",sort=True)["blocks"]:
            for l in b.get("lines",[]):
                spans=[sp for sp in l["spans"] if sp["chars"]]
                if not spans: continue
                big=max(sp["size"] for sp in spans)
                base=max(sp["origin"][1] for sp in spans if sp["size"]==big)
                parts=[]
                for sp in spans:
                    txt="".join(c["c"] for c in sp["chars"])
                    fu=sp["font"].upper()
                    if re.search(r"SHREE-?MAL", fu):
                        try: txt=convert_variant(txt, "001" if "-001" in fu else "0501")
                        except Unknown as e: unknown.add(str(e)); txt="⟦?⟧"
                    if txt.strip() and sp["size"]<0.8*big and sp["origin"][1]<base-1.5:
                        txt=sup(txt)
                    parts.append(txt)
                s=norm(re.sub(r"[\x00-\x08\x0b-\x1f]","","".join(parts)).strip())
                if s: lines.append((pno+1,round(l["bbox"][1]),round(l["bbox"][0]),s))
    return lines, unknown
if __name__=="__main__":
    lines,unk=paper_lines(sys.argv[1])
    print("UNKNOWN:",unk)
    for p,y,x,s in lines:
        if p in map(int,sys.argv[2].split(",")): print(p,y,x,s)
