import re, pymupdf as fitz
def parse_key(path):
    toks=re.findall(r'\S+'," ".join(pg.get_text() for pg in fitz.open(path)))
    key={}; i=0
    while i < len(toks)-4:
        if toks[i].isdigit() and all(re.fullmatch(r'[ABCDX]',t) for t in toks[i+1:i+5]):
            key[int(toks[i])]=dict(zip("ABCD",toks[i+1:i+5])); i+=5
        else: i+=1
    return key
def key_meta(path):
    t=fitz.open(path)[0].get_text()
    g=lambda p: (re.search(p,t) or [None,""])[1].strip()
    return {"paperCode":g(r'Question Paper Code\s*:\s*(.+)'),"medium":g(r'Medium\s*:\s*(.+)'),
            "categoryCode":g(r'Category Code\s*:\s*(.+)'),
            "post":g(r'Name Of Post\s*&\s*Department\s*:\s*([\s\S]+?)\n\s*Date'),"date":g(r'Date Of Test\s*:\s*(.+)')}
