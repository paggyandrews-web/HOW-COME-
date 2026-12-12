"""Record hand fixes: ov.set(code, n, q=None, A=.., B=..) or ov.sub(code, n, old, new) (applied to the current draft text)."""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__)); F = os.path.join(HERE, "overrides.json")
def _load(): return json.load(open(F, encoding="utf-8"))
def _save(o):
    import time
    for i in range(10):   # Windows can briefly lock the file (antivirus/indexer): retry
        try:
            with open(F, "w", encoding="utf-8", newline="\n") as f: json.dump(o, f, ensure_ascii=False, indent=2)
            return
        except OSError:
            if i == 9: raise
            time.sleep(0.5)
def set(code, n, q=None, **opts):
    o = _load(); e = o.setdefault(code, {}).setdefault(str(n), {})
    if q is not None: e["q"] = q
    if opts: e.setdefault("opts", {}).update(opts)
    _save(o)
def _draft(code):
    num, yr = code.split("-"); pid = next((p for m in "METK" for p in [f"{int(num)}-{yr}-{m}"] if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), "drafts", p + ".json"))), f"{int(num)}-{yr}-M")
    d = json.load(open(os.path.join(HERE, "drafts", pid + ".json"), encoding="utf-8"))
    return {q["questionNumber"]: q for q in (d["questions"] if isinstance(d, dict) else d)}
def sub(code, n, *pairs):
    q = _draft(code)[n]; o = _load(); e = o.setdefault(code, {}).setdefault(str(n), {})
    cur = {"q": e.get("q", q["questionText"])}
    for L in "ABCD": cur[L] = e.get("opts", {}).get(L, q["option" + L])
    for old, new in zip(pairs[::2], pairs[1::2]):
        for k in cur:
            if old in cur[k]:
                cur[k] = cur[k].replace(old, new)
                if k == "q": e["q"] = cur[k]
                else: e.setdefault("opts", {})[k] = cur[k]
    _save(o)
