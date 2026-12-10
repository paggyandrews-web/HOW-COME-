"""Options where prose sits on a numeric option (a fraction line that leaked from the next question).
Usage: leakopt.py [drafts|live]. Genuine 'none of these'-style options are listed too: check by eye."""
import json, glob, re, sys
NUM = r'[\d\s.,:/%°²³⁰¹–\-−+×÷()]+'
GENUINE = r'^(ഇവയൊന്നുമല്ല|ഇതൊന്നുമല്ല|ഇവയെല്ലാം|എല്ലാം ശരിയാണ്|ഇവ രണ്ടും|മുകളിൽ പറഞ്ഞവയിൽ ഒന്നുമില്ല|മേൽപ്പറഞ്ഞവയൊന്നുമല്ല)$'
src = sys.argv[1] if len(sys.argv) > 1 else "drafts"
Q = json.load(open("../../src/data/fullQuestions.json", encoding="utf-8")) if src == "live" else \
    [q for f in glob.glob("drafts/*.json") for q in json.load(open(f, encoding="utf-8"))["questions"]]
for q in Q:
    o = [q["option" + k] or "" for k in "ABCD"]
    if sum(bool(re.fullmatch(NUM, x)) for x in o) >= 2:
        bad = [x for x in o if re.search(r'[ഀ-ൿ]', x) and not re.match(GENUINE, x.strip())]
        if bad and any(re.match(r'^[\d\s.,/]+\S*\s+\S*[ഀ-ൿ]', x) for x in bad): print(q["id"], o)
# Right-hand label column (A) ... D) of a match-the-following table) swallowed into the options.
for q in Q:
    for k in "ABCD":
        o = q["option" + k] or ""
        if re.search(r"\s[1-4]\)\s", o) or re.search(r"\s[A-D]\)\s.*\s[A-D]\)\s", o): print("LABELS", q["id"], k, o[:70])
