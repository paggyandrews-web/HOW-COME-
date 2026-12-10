import sys,re,collections
from batch import pairs
from extract import paper_lines
import kartika
bad=re.compile(r'(^|[\s(‘“])[\u0d46-\u0d48\u0d3e-\u0d4c\u0d4d]|\u0d4d[\u0d3e-\u0d4c]|[\u0d3e-\u0d4c]{2}|\ufffd')
for c in sys.argv[1:]:
    lines,unk=paper_lines(pairs()[c]["PAPER"])
    ml=[s for p,y,x,s in lines if re.search(r'[\u0d00-\u0d7f]',s)]
    b=[s for s in ml if bad.search(s)]
    print(c,"ML lines",len(ml),"suspicious",len(b),"unk",unk, "| e.g.", [x[:70] for x in b[:12]])
