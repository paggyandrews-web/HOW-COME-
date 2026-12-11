import re
import json, sys, re
from parse_paper import parse
from parse_key import parse_key, key_meta
_C = "[\u0d15-\u0d39]"; _V = "[\u0d02\u0d03\u0d3e-\u0d4c]"
def fixorder(s):
    """Some papers emit a conjunct's vowel sign before its second half (ലാ്ല, ഷേ്ഠാ, സ്രി്ട): put it after."""
    s = re.sub("\u0d4d\u0d30(" + _V + ")\u0d4d(" + _C + ")", "\u0d4d\\2\u0d4d\u0d30\\1", s)
    s = re.sub("(" + _V + ")\u0d4d(" + _C + ")", "\u0d4d\\2\\1", s)
    return s.replace("\u0d47\u0d3e", "\u0d4b").replace("\u0d46\u0d3e", "\u0d4a").replace("\u0d46\u0d57", "\u0d4c")
def build(paper_pdf, key_pdf, overrides=None, alpha="A", code=None, date=None):
    qs,unk=parse(paper_pdf); key=parse_key(key_pdf); m=key_meta(key_pdf)
    for n,v in (overrides or {}).items():
        if "q" in v: qs[n]["q"]=v["q"]
        qs.setdefault(n,{"q":"","opts":{},"layout_flag":True})["opts"].update(v.get("opts",{}))
    mm=re.match(r'(\d+)\s*[/-]\s*(\d{4})',m["paperCode"])
    num,yr=mm.groups() if mm else code.split("-")
    med="M" if (m["medium"] or "Malayalam").lower().startswith("mal") else m["medium"][:1].upper()
    if not m["date"] and date:
        import datetime; m["date"]=datetime.date.fromisoformat(date).strftime("%d-%b-%Y")
    pid=f"{int(num)}-{yr}-{med}"
    post=re.sub(r'\s*\d{3}/\d{4}\s*$','',re.sub(r'\s+',' ',m["post"]))
    paper={"id":pid,"paperCode":f"{int(num)}/{yr}/{med}","post":post,"categoryCode":m["categoryCode"],"date":m["date"],
      "medium":med,"year":yr,"alphacode":alpha,"totalQuestions":100,
      "answerKeySource":"Final Answer Key (PSC) — "+key_pdf.replace("\\","/").split("/")[-1],"status":"published"}
    out=[]; incomplete=[]
    missing_key=[n for n in range(1,101) if n not in key]
    if missing_key: raise ValueError(f"key rows missing: {missing_key[:10]}")
    for n in range(1,101):
        q=qs.get(n,{"q":"","opts":{},"layout_flag":True}); a=key[n][alpha]
        if not q["q"] or sorted(k for k,v in q["opts"].items() if v)!=list("ABCD"): incomplete.append(n)
        q["opts"]={k:q["opts"].get(k,"") for k in "ABCD"}
        if n==100:   # the closing rule line of the booklet sticks to the last option
            q["opts"]={k:re.sub(r"(?<=[\u0d00-\u0d7f])\s+[A-Z]$","",re.sub(r"\s+[_—]{8,}(\s+[A-Z])?\s*$","",v)) for k,v in q["opts"].items()}
        q["q"]=fixorder(q["q"]); q["opts"]={k:fixorder(v) for k,v in q["opts"].items()}
        # U+2063 = a zero-width hyphen hint that ended a printed line (extract.py): join the word back
        q["q"]=re.sub("\u2063\\s*","",q["q"]); q["opts"]={k:re.sub("\u2063\\s*","",v) for k,v in q["opts"].items()}
        out.append({"id":f"{pid}-Q{n}","paperId":pid,"questionNumber":n,"questionText":q["q"],
          "optionA":q["opts"]["A"],"optionB":q["opts"]["B"],"optionC":q["opts"]["C"],"optionD":q["opts"]["D"],
          "correctAnswer":None if a=="X" else a,"status":"deleted" if a=="X" else "active"})
    return paper,out,unk,[n for n,q in qs.items() if q["layout_flag"]],incomplete
